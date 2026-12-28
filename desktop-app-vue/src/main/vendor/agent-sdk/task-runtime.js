"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaskRuntimeStore = exports.TASK_EVENT_TYPES = exports.TASK_STATES = void 0;
exports.redactSecrets = redactSecrets;
const node_crypto_1 = require("node:crypto");
exports.TASK_STATES = [
    "queued",
    "planning",
    "waiting_approval",
    "running_tool",
    "verifying",
    "paused",
    "blocked_external",
    "failed",
    "completed",
    "cancelled",
];
exports.TASK_EVENT_TYPES = [
    "task.created",
    "plan.ready",
    "model.started",
    "tool.requested",
    "approval.required",
    "approval.resolved",
    "tool.completed",
    "message.delta",
    "verification.started",
    "verification.result",
    "task.paused",
    "task.blocked_external",
    "task.failed",
    "task.completed",
    "task.cancelled",
];
const transitions = {
    queued: ["planning", "paused", "failed", "cancelled"],
    planning: ["waiting_approval", "running_tool", "verifying", "paused", "failed"],
    waiting_approval: ["running_tool", "paused", "failed", "cancelled"],
    running_tool: ["waiting_approval", "verifying", "paused", "failed", "completed"],
    verifying: ["running_tool", "completed", "paused", "failed"],
    paused: ["planning", "waiting_approval", "running_tool", "verifying", "failed", "cancelled"],
    blocked_external: ["planning", "paused", "failed"],
    failed: ["planning", "cancelled"],
    completed: [],
    cancelled: [],
};
function clone(value) {
    return structuredClone(value);
}
function secretKey(key) {
    return /(?:api[_-]?key|authorization|password|secret|token|private[_-]?key|credential)/i.test(key);
}
function redactSecrets(value) {
    if (Array.isArray(value))
        return value.map(redactSecrets);
    if (!value || typeof value !== "object")
        return value;
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [
        key,
        secretKey(key) ? "[REDACTED]" : redactSecrets(child),
    ]));
}
class TaskRuntimeStore {
    records = new Map();
    source;
    now;
    idFactory;
    persistence;
    constructor(options = {}) {
        this.source = options.source ?? "agent-runtime";
        this.now = options.now ?? (() => new Date().toISOString());
        this.idFactory = options.idFactory ?? node_crypto_1.randomUUID;
        this.persistence = options.persistence;
    }
    async createTask(input, options = {}) {
        const taskId = options.taskId ?? this.idFactory();
        const existing = await this.getTask(taskId);
        if (existing) {
            if (options.idempotencyKey && existing.events.some((event) => event.idempotencyKey === options.idempotencyKey)) {
                return clone(existing);
            }
            throw new Error(`Task already exists: ${taskId}`);
        }
        const timestamp = this.now();
        const record = {
            taskId,
            state: "queued",
            createdAt: timestamp,
            updatedAt: timestamp,
            revision: 0,
            nextSeq: 1,
            input: clone(redactSecrets(input)),
            events: [],
            evidence: { usage: {}, tools: [], verifications: [], externalInterruptions: [] },
        };
        this.appendEvent(record, "task.created", { input: record.input }, options.idempotencyKey);
        await this.save(record);
        return clone(record);
    }
    async getTask(taskId) {
        const inMemory = this.records.get(taskId);
        if (inMemory)
            return clone(inMemory);
        const persisted = await this.persistence?.load(taskId);
        if (!persisted)
            return null;
        this.records.set(taskId, clone(persisted));
        return clone(persisted);
    }
    async transition(taskId, nextState, payload = {}, options = {}) {
        const record = await this.requireTask(taskId);
        const duplicate = this.findByIdempotencyKey(record, options.idempotencyKey);
        if (duplicate)
            return clone(record);
        if (record.state !== nextState && !transitions[record.state].includes(nextState)) {
            throw new Error(`Invalid task transition ${record.state} -> ${nextState}`);
        }
        record.state = nextState;
        this.appendEvent(record, options.eventType ?? stateEventType(nextState), payload, options.idempotencyKey);
        await this.save(record);
        return clone(record);
    }
    async recordEvent(taskId, type, payload = {}, options = {}) {
        const record = await this.requireTask(taskId);
        const duplicate = this.findByIdempotencyKey(record, options.idempotencyKey);
        if (duplicate)
            return clone(duplicate);
        const event = this.appendEvent(record, type, payload, options.idempotencyKey);
        await this.save(record);
        return clone(event);
    }
    async readSince(taskId, cursor = 0, limit = 100) {
        const record = await this.requireTask(taskId);
        const safeCursor = Number.isInteger(cursor) && cursor >= 0 ? cursor : 0;
        const safeLimit = Math.max(1, Math.min(1000, Math.floor(limit) || 100));
        const events = record.events.filter((event) => event.seq > safeCursor).slice(0, safeLimit);
        const nextCursor = events.length ? events[events.length - 1].seq : safeCursor;
        return {
            taskId,
            cursor: safeCursor,
            nextCursor,
            hasMore: record.events.some((event) => event.seq > nextCursor),
            events: clone(events),
        };
    }
    async recordUsage(taskId, usage) {
        const record = await this.requireTask(taskId);
        record.evidence.usage = { ...record.evidence.usage, ...redactSecrets(usage) };
        this.appendEvent(record, "model.started", { usage: record.evidence.usage });
        await this.save(record);
        return clone(record);
    }
    async recordTool(taskId, tool) {
        const record = await this.requireTask(taskId);
        record.evidence.tools.push(clone(redactSecrets(tool)));
        this.appendEvent(record, tool.ok ? "tool.completed" : "task.failed", { tool: redactSecrets(tool) });
        await this.save(record);
        return clone(record);
    }
    async recordVerification(taskId, verification) {
        const record = await this.requireTask(taskId);
        record.evidence.verifications.push(clone(redactSecrets(verification)));
        this.appendEvent(record, "verification.result", { verification: redactSecrets(verification) });
        await this.save(record);
        return clone(record);
    }
    appendEvent(record, type, payload, idempotencyKey) {
        const event = {
            eventId: this.idFactory(),
            taskId: record.taskId,
            seq: record.nextSeq++,
            type,
            occurredAt: this.now(),
            source: this.source,
            ...(idempotencyKey ? { idempotencyKey } : {}),
            payload: clone(redactSecrets(payload)),
        };
        record.events.push(event);
        record.revision += 1;
        record.updatedAt = event.occurredAt;
        this.records.set(record.taskId, record);
        return event;
    }
    async save(record) {
        this.records.set(record.taskId, record);
        await this.persistence?.save(clone(record));
    }
    async requireTask(taskId) {
        const record = await this.getTask(taskId);
        if (!record)
            throw new Error(`Unknown task: ${taskId}`);
        return record;
    }
    findByIdempotencyKey(record, key) {
        return key ? record.events.find((event) => event.idempotencyKey === key) : undefined;
    }
}
exports.TaskRuntimeStore = TaskRuntimeStore;
function stateEventType(state) {
    if (state === "paused")
        return "task.paused";
    if (state === "blocked_external")
        return "task.blocked_external";
    if (state === "failed")
        return "task.failed";
    if (state === "completed")
        return "task.completed";
    if (state === "cancelled")
        return "task.cancelled";
    if (state === "waiting_approval")
        return "approval.required";
    return state === "running_tool" ? "tool.requested" : "plan.ready";
}
