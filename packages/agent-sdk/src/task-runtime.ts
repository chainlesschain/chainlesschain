import { randomUUID } from "node:crypto";

export const TASK_STATES = [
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
] as const;

export type TaskState = (typeof TASK_STATES)[number];

export const TASK_EVENT_TYPES = [
  "task.created",
  "plan.ready",
  "model.started",
  "model.usage",
  "tool.failed",
  "turn.started",
  "tool.requested",
  "approval.required",
  "approval.sent",
  "approval.resolved",
  "input.sent",
  "input.accepted",
  "input.duplicate",
  "input.unknown",
  "input.rejected",
  "tool.completed",
  "message.delta",
  "verification.started",
  "verification.result",
  "task.paused",
  "task.blocked_external",
  "task.failed",
  "task.completed",
  "task.cancelled",
] as const;

export type TaskEventType = (typeof TASK_EVENT_TYPES)[number];

export interface TaskEvent<TPayload = Record<string, unknown>> {
  eventId: string;
  taskId: string;
  seq: number;
  type: TaskEventType;
  occurredAt: string;
  source: string;
  idempotencyKey?: string;
  payload: TPayload;
}

export interface TaskUsage {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadInputTokens?: number;
  cacheCreationInputTokens?: number;
  estimatedCost?: number;
  currency?: string;
}

export interface TaskEvidence {
  model?: string;
  provider?: string;
  /** Last observation. Only explicitly incremental observations contribute to totalUsage. */
  usage: TaskUsage;
  totalUsage?: TaskUsage;
  tools: Array<{
    name: string;
    runId?: string;
    toolCallId?: string;
    startedAt?: string;
    completedAt?: string;
    ok: boolean;
    error?: string;
    idempotencyKey?: string;
  }>;
  verifications: Array<{
    verifier: string;
    passed: boolean;
    startedAt?: string;
    completedAt?: string;
    summary?: string;
  }>;
  externalInterruptions: Array<{
    stage: string;
    reason: string;
    occurredAt: string;
  }>;
}

export interface TaskRecord {
  taskId: string;
  state: TaskState;
  createdAt: string;
  updatedAt: string;
  revision: number;
  nextSeq: number;
  input: Record<string, unknown>;
  events: TaskEvent[];
  evidence: TaskEvidence;
}

export interface TaskPersistence {
  readonly readOnly?: boolean;
  /** Adapter guarantees it will neither mutate nor retain a reference to the input. */
  readonly immutableInput?: boolean;
  load(taskId: string): Promise<TaskRecord | null>;
  save(record: TaskRecord, expectedRevision?: number): Promise<void>;
}

export interface TaskRuntimeOptions {
  source?: string;
  now?: () => string;
  idFactory?: () => string;
  persistence?: TaskPersistence;
}

export interface EventCursorPage {
  taskId: string;
  cursor: number;
  nextCursor: number;
  hasMore: boolean;
  events: TaskEvent[];
  highWatermark: number;
  generation: string;
  invalidCursor?: "ahead" | "generation" | "gap";
}

const transitions: Record<TaskState, readonly TaskState[]> = {
  queued: ["blocked_external", "planning", "paused", "failed", "cancelled"],
  planning: [
    "completed",
    "cancelled",
    "blocked_external",
    "waiting_approval",
    "running_tool",
    "verifying",
    "paused",
    "failed",
  ],
  waiting_approval: [
    "planning",
    "completed",
    "blocked_external",
    "running_tool",
    "paused",
    "failed",
    "cancelled",
  ],
  running_tool: [
    "planning",
    "blocked_external",
    "cancelled",
    "waiting_approval",
    "verifying",
    "paused",
    "failed",
    "completed",
  ],
  verifying: [
    "planning",
    "blocked_external",
    "cancelled",
    "running_tool",
    "completed",
    "paused",
    "failed",
  ],
  paused: [
    "planning",
    "waiting_approval",
    "running_tool",
    "verifying",
    "failed",
    "cancelled",
  ],
  blocked_external: ["cancelled", "planning", "paused", "failed"],
  failed: ["planning", "cancelled"],
  completed: [],
  cancelled: [],
};

function clone<T>(value: T): T {
  return structuredClone(value);
}

function secretKey(key: string): boolean {
  return /(?:api[_-]?key|authorization|password|secret|token|private[_-]?key|credential)/i.test(
    key,
  );
}

export function redactSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      secretKey(key) &&
      !(
        typeof child === "number" &&
        /^(?:input|output|cacheReadInput|cacheCreationInput)Tokens$/.test(key)
      )
        ? "[REDACTED]"
        : redactSecrets(child),
    ]),
  );
}

export class TaskRuntimeStore {
  private readonly records = new Map<string, TaskRecord>();
  private readonly source: string;
  private readonly now: () => string;
  private readonly idFactory: () => string;
  private readonly persistence?: TaskPersistence;

  constructor(options: TaskRuntimeOptions = {}) {
    this.source = options.source ?? "agent-runtime";
    this.now = options.now ?? (() => new Date().toISOString());
    this.idFactory = options.idFactory ?? randomUUID;
    this.persistence = options.persistence;
  }

  private readonly pending = new Map<string, Promise<void>>();

  private async serialize<T>(
    taskId: string,
    write: () => Promise<T>,
  ): Promise<T> {
    const result = (this.pending.get(taskId) ?? Promise.resolve()).then(write);
    const tail = result.then(
      () => {},
      () => {},
    );
    this.pending.set(taskId, tail);
    try {
      return await result;
    } finally {
      if (this.pending.get(taskId) === tail) this.pending.delete(taskId);
    }
  }

  async createTask(
    input: Record<string, unknown>,
    options: { taskId?: string; idempotencyKey?: string } = {},
  ): Promise<TaskRecord> {
    const taskId = options.taskId ?? this.idFactory();
    return this.serialize(taskId, async () => {
      const existing = await this.getTask(taskId);
      if (existing) {
        if (
          options.idempotencyKey &&
          existing.events[0]?.idempotencyKey === options.idempotencyKey
        ) {
          return clone(existing);
        }
        throw new Error(`Task already exists: ${taskId}`);
      }

      const timestamp = this.now();
      const record: TaskRecord = {
        taskId,
        state: "queued",
        createdAt: timestamp,
        updatedAt: timestamp,
        revision: 0,
        nextSeq: 1,
        input: clone(redactSecrets(input) as Record<string, unknown>),
        events: [],
        evidence: {
          usage: {},
          tools: [],
          verifications: [],
          externalInterruptions: [],
        },
      };
      this.appendEvent(
        record,
        "task.created",
        { input: record.input },
        options.idempotencyKey,
      );
      await this.save(record);
      return clone(record);
    });
  }

  async getTask(taskId: string): Promise<TaskRecord | null> {
    if (this.persistence?.readOnly) {
      const current = await this.persistence.load(taskId);
      if (current && current.taskId !== taskId)
        throw new Error("Task identity mismatch");
      return current;
    }
    const inMemory = this.records.get(taskId);
    if (inMemory) return clone(inMemory);
    const persisted = await this.persistence?.load(taskId);
    if (!persisted) return null;
    if (this.records.has(taskId)) return clone(this.records.get(taskId)!);
    if (persisted.taskId !== taskId) throw new Error("Task identity mismatch");
    this.records.set(taskId, clone(persisted));
    return clone(persisted);
  }

  /** Explicitly discard a stale cached snapshot before a reviewed takeover. */
  async refresh(taskId: string): Promise<TaskRecord | null> {
    if (!this.persistence) return this.getTask(taskId);
    return this.serialize(taskId, async () => {
      const latest = await this.persistence!.load(taskId);
      if (latest && latest.taskId !== taskId)
        throw Error("Task identity mismatch");
      if (latest) this.records.set(taskId, clone(latest));
      else this.records.delete(taskId);
      return latest;
    });
  }

  async transition(
    taskId: string,
    nextState: TaskState,
    payload: Record<string, unknown> = {},
    options: {
      idempotencyKey?: string;
      eventType?: TaskEventType;
      startNewTurn?: boolean;
      preserveTerminal?: boolean;
    } = {},
  ): Promise<TaskRecord> {
    return this.serialize(taskId, async () => {
      const record = await this.requireTask(taskId);
      const duplicate = this.findByIdempotencyKey(
        record,
        options.idempotencyKey,
      );
      if (duplicate) return clone(record);
      if (["completed", "failed", "cancelled"].includes(record.state)) {
        if (options.preserveTerminal) return record;
        if (options.startNewTurn) {
          record.state = "planning";
          this.appendEvent(record, "turn.started", { runId: payload.runId });
        }
      }
      if (
        record.state !== nextState &&
        !transitions[record.state].includes(nextState)
      ) {
        throw new Error(
          `Invalid task transition ${record.state} -> ${nextState}`,
        );
      }
      if (nextState === "blocked_external") {
        const { stage, reason } = payload;
        if (typeof stage !== "string" || typeof reason !== "string")
          throw new Error("External interruption needs stage and reason");
        record.evidence.externalInterruptions.push({
          stage,
          reason,
          occurredAt: this.now(),
        });
      }
      if (nextState === "planning") {
        if (typeof payload.model === "string")
          record.evidence.model = payload.model;
        if (typeof payload.provider === "string")
          record.evidence.provider = payload.provider;
      }
      record.state = nextState;
      this.appendEvent(
        record,
        options.eventType ?? stateEventType(nextState),
        payload,
        options.idempotencyKey,
      );
      await this.save(record);
      return clone(record);
    });
  }

  async recordEvent(
    taskId: string,
    type: TaskEventType,
    payload: Record<string, unknown> = {},
    options: { idempotencyKey?: string } = {},
  ): Promise<TaskEvent> {
    return this.serialize(taskId, async () => {
      // appendEvent mutates only the outer record and event array. Previous
      // events stay private and immutable until save commits the new snapshot.
      const cached = this.persistence?.readOnly
        ? undefined
        : this.records.get(taskId);
      const record = cached
        ? { ...cached, events: cached.events.slice() }
        : await this.requireTask(taskId);
      const duplicate = this.findByIdempotencyKey(
        record,
        options.idempotencyKey,
      );
      if (duplicate) return clone(duplicate);
      const event = this.appendEvent(
        record,
        type,
        payload,
        options.idempotencyKey,
      );
      await this.save(record);
      return clone(event);
    });
  }

  async readSince(
    taskId: string,
    cursor = 0,
    limit = 100,
    expectedGeneration?: string,
  ): Promise<EventCursorPage> {
    // Take a stable reference. Writes replace whole records and never mutate this snapshot.
    const record = this.persistence?.readOnly
      ? await this.requireTask(taskId)
      : (this.records.get(taskId) ?? (await this.requireTask(taskId)));
    const safeCursor = Number.isInteger(cursor) && cursor >= 0 ? cursor : 0;
    const safeLimit = Math.max(1, Math.min(1000, Math.floor(limit) || 100));
    const highWatermark = record.nextSeq - 1;
    const generation = record.events[0]?.eventId ?? "";
    const events = record.events.slice(safeCursor, safeCursor + safeLimit);
    const invalidCursor =
      expectedGeneration !== undefined && expectedGeneration !== generation
        ? "generation"
        : safeCursor > highWatermark
          ? "ahead"
          : !generation ||
              record.events.length !== highWatermark ||
              events.some((event, i) => event.seq !== safeCursor + i + 1)
            ? "gap"
            : undefined;
    if (invalidCursor)
      return {
        taskId,
        cursor: safeCursor,
        nextCursor: safeCursor,
        hasMore: false,
        events: [],
        highWatermark,
        generation,
        invalidCursor,
      };
    const nextCursor = events.length
      ? events[events.length - 1].seq
      : safeCursor;
    return {
      taskId,
      cursor: safeCursor,
      nextCursor,
      hasMore: nextCursor < highWatermark,
      highWatermark,
      generation,
      events: clone(events),
    };
  }

  /** Verify a complete snapshot before the caller replaces an existing export. */
  async exportHistory(
    taskId: string,
    generation?: string,
  ): Promise<TaskEvent[]> {
    const record = await this.requireTask(taskId);
    if (generation !== undefined && generation !== record.events[0]?.eventId)
      throw Error("Task generation changed");
    if (
      !record.events.length ||
      record.events.length !== record.nextSeq - 1 ||
      record.events.some(
        (event, index) => event.taskId !== taskId || event.seq !== index + 1,
      )
    )
      throw Error("Incomplete task history");
    return record.events;
  }

  /** A duplex session may start another turn after a terminal result. */
  async startTurn(taskId: string): Promise<void> {
    await this.serialize(taskId, async () => {
      const record = await this.requireTask(taskId);
      if (!["completed", "failed", "cancelled"].includes(record.state)) return;
      record.state = "planning";
      this.appendEvent(record, "turn.started", {});
      await this.save(record);
    });
  }

  async recordUsage(
    taskId: string,
    usage: TaskUsage,
    options: {
      scope?: "delta" | "cumulative" | "unknown";
      idempotencyKey?: string;
    } = {},
  ): Promise<TaskRecord> {
    return this.serialize(taskId, async () => {
      const record = await this.requireTask(taskId);
      if (this.findByIdempotencyKey(record, options.idempotencyKey))
        return record;
      const fields = [
        "inputTokens",
        "outputTokens",
        "cacheReadInputTokens",
        "cacheCreationInputTokens",
      ] as const;
      const observed: TaskUsage = {};
      for (const key of fields) {
        const value = usage[key];
        if (
          typeof value === "number" &&
          Number.isSafeInteger(value) &&
          value >= 0
        )
          observed[key] = value;
      }
      if (
        typeof usage.estimatedCost === "number" &&
        Number.isFinite(usage.estimatedCost) &&
        usage.estimatedCost >= 0
      )
        observed.estimatedCost = usage.estimatedCost;
      if (
        typeof usage.currency === "string" &&
        /^[A-Z]{3}$/.test(usage.currency)
      )
        observed.currency = usage.currency;
      const scope = options.scope ?? "unknown";
      if (scope === "delta") {
        const totals = record.evidence.totalUsage ?? {};
        for (const key of fields)
          if (observed[key] !== undefined)
            totals[key] = (totals[key] ?? 0) + observed[key]!;
        record.evidence.totalUsage = totals;
      }
      record.evidence.usage = observed;
      this.appendEvent(
        record,
        "model.usage",
        { usage: observed, scope },
        options.idempotencyKey,
      );
      await this.save(record);
      return clone(record);
    });
  }

  async recordTool(
    taskId: string,
    tool: TaskEvidence["tools"][number],
  ): Promise<TaskRecord> {
    return this.serialize(taskId, async () => {
      const record = await this.requireTask(taskId);
      if (
        tool.idempotencyKey &&
        record.evidence.tools.some(
          (t) => t.idempotencyKey === tool.idempotencyKey,
        )
      )
        return record;
      record.evidence.tools.push(
        clone(redactSecrets(tool) as TaskEvidence["tools"][number]),
      );
      this.appendEvent(record, tool.ok ? "tool.completed" : "tool.failed", {
        tool: redactSecrets(tool),
      });
      await this.save(record);
      return clone(record);
    });
  }

  async recordVerification(
    taskId: string,
    verification: TaskEvidence["verifications"][number],
  ): Promise<TaskRecord> {
    return this.serialize(taskId, async () => {
      const record = await this.requireTask(taskId);
      record.evidence.verifications.push(
        clone(
          redactSecrets(verification) as TaskEvidence["verifications"][number],
        ),
      );
      this.appendEvent(record, "verification.result", {
        verification: redactSecrets(verification),
      });
      await this.save(record);
      return clone(record);
    });
  }

  private appendEvent(
    record: TaskRecord,
    type: TaskEventType,
    payload: Record<string, unknown>,
    idempotencyKey?: string,
  ): TaskEvent {
    const event: TaskEvent = {
      eventId: this.idFactory(),
      taskId: record.taskId,
      seq: record.nextSeq++,
      type,
      occurredAt: this.now(),
      source: this.source,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      payload: clone(redactSecrets(payload) as Record<string, unknown>),
    };
    record.events.push(event);
    record.revision += 1;
    record.updatedAt = event.occurredAt;
    return event;
  }

  private async save(record: TaskRecord): Promise<void> {
    await this.persistence?.save(
      this.persistence.immutableInput ? record : clone(record),
      this.records.get(record.taskId)?.revision ?? 0,
    );
    this.records.set(record.taskId, record);
  }

  private async requireTask(taskId: string): Promise<TaskRecord> {
    const record = await this.getTask(taskId);
    if (!record) throw new Error(`Unknown task: ${taskId}`);
    return record;
  }

  private findByIdempotencyKey(
    record: TaskRecord,
    key?: string,
  ): TaskEvent | undefined {
    return key
      ? record.events.find((event) => event.idempotencyKey === key)
      : undefined;
  }
}

function stateEventType(state: TaskState): TaskEventType {
  if (state === "verifying") return "verification.started";
  if (state === "paused") return "task.paused";
  if (state === "blocked_external") return "task.blocked_external";
  if (state === "failed") return "task.failed";
  if (state === "completed") return "task.completed";
  if (state === "cancelled") return "task.cancelled";
  if (state === "waiting_approval") return "approval.required";
  return state === "running_tool" ? "tool.requested" : "plan.ready";
}
