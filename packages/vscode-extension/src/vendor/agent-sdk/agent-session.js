"use strict";
/**
 * AgentSession — duplex client for `cc agent` over stream-json stdio.
 *
 * Spawns the CLI once per session and speaks the NDJSON protocol from
 * ./protocol.ts both directions. This replaces per-consumer argv assembly
 * (VS Code agent-session.js / JetBrains AgentChatSession.java) with one
 * typed transport:
 *
 *   const session = new AgentSession({ onApproval: async (req) => ... });
 *   const ready = new Promise((resolve) => session.on("init", resolve));
 *   session.start();
 *   await ready;
 *   session.on("text", (t) => render(t));
 *   session.send("refactor foo.ts");
 *
 * Approval callback contract: providing `onApproval` implies
 * --interactive-approvals; the SDK answers each approval_request with the
 * callback's verdict and fails CLOSED (deny) if the callback throws.
 * Question callback contract: providing `onQuestion` sets
 * CC_INTERACTIVE_QUESTIONS=1; a null return cancels the question.
 * Session resume contract: pass `resume` to continue a transcript; the
 * live session id (new or resumed) always arrives via the "init" event
 * and `sessionId`.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentSession = void 0;
exports.buildSpawnCommand = buildSpawnCommand;
exports.buildAgentArgs = buildAgentArgs;
const node_crypto_1 = require("node:crypto");
const node_child_process_1 = require("node:child_process");
const ndjson_js_1 = require("./ndjson.js");
const app_protocol_js_1 = require("./generated/app-protocol.js");
const protocol_js_1 = require("./protocol.js");
function normalizeApprovalVerdict(verdict, invalidReason = "Invalid approval callback decision") {
    if (verdict === true)
        return { kind: "acceptOnce" };
    if (verdict === false)
        return { kind: "decline" };
    if ((0, app_protocol_js_1.isApprovalDecision)(verdict))
        return verdict;
    return { kind: "decline", reason: invalidReason };
}
function approvalBoolean(decision) {
    return ["acceptOnce", "acceptForTurn", "acceptForSession"].includes(decision.kind);
}
/**
 * On Windows `cc` is an npm `.cmd` shim, so the child must go through
 * `cmd.exe /c`. NoDefaultCurrentDirectoryInExePath stops cmd.exe from
 * executing a repo-local `cc.bat` planted in the workspace — the same
 * P0 fix both IDE plugins ship (VS Code hardened-env.js / JetBrains
 * CliLauncher.augmentPath).
 */
function buildSpawnCommand(cliPath, args, platform = process.platform) {
    // A .js entrypoint (e.g. a repo checkout's bin/chainlesschain.js) is not
    // directly spawnable — run it through the current Node.
    if (/\.(m?js|cjs)$/i.test(cliPath)) {
        return { command: process.execPath, args: [cliPath, ...args] };
    }
    if (platform === "win32") {
        return { command: "cmd.exe", args: ["/c", cliPath, ...args] };
    }
    return { command: cliPath, args };
}
function buildAgentArgs(options) {
    const args = [
        "agent",
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
    ];
    if (options.includePartialMessages !== false) {
        args.push("--include-partial-messages");
    }
    if (options.onApproval)
        args.push("--interactive-approvals");
    if (options.resume)
        args.push("--resume", options.resume);
    else if (options.sessionId)
        args.push("--session", options.sessionId);
    if (options.forkSession)
        args.push("--fork-session");
    if (options.permissionMode && options.permissionMode !== "default") {
        args.push("--permission-mode", options.permissionMode);
    }
    if (options.model)
        args.push("--model", options.model);
    if (options.provider)
        args.push("--provider", options.provider);
    if (options.extraArgs?.length)
        args.push(...options.extraArgs);
    return args;
}
class AgentSession {
    options;
    child = null;
    listeners = new Map();
    exited = false;
    inputFailed = false;
    _sessionId = null;
    runtimeTaskId = null;
    runtimeQueue = Promise.resolve();
    runtimeTerminal = false;
    receiptOnly = false;
    legacyRunId;
    runtimeRunId;
    constructor(options = {}) {
        this.options = options;
        this.legacyRunId = options.runtimeRunId || (0, node_crypto_1.randomUUID)();
        this.runtimeRunId = this.legacyRunId;
    }
    /** Live session id — set once the system/init event arrives. */
    get sessionId() {
        return this._sessionId;
    }
    /** Shared task id when runtime projection is enabled. */
    get taskId() {
        return this.runtimeTaskId;
    }
    get running() {
        return this.child !== null && !this.exited;
    }
    on(event, listener) {
        let set = this.listeners.get(event);
        if (!set) {
            set = new Set();
            this.listeners.set(event, set);
        }
        set.add(listener);
        return this;
    }
    off(event, listener) {
        this.listeners.get(event)?.delete(listener);
        return this;
    }
    emit(event, ...args) {
        const set = this.listeners.get(event);
        if (!set)
            return;
        for (const listener of set) {
            try {
                listener(...args);
            }
            catch {
                // A misbehaving listener must never break the protocol pump.
            }
        }
    }
    /** Spawn the CLI child. Listen for `init` before sending the first turn. */
    start() {
        if (this.child)
            throw new Error("AgentSession already started");
        const cliPath = this.options.cliPath || "cc";
        const runtime = this.options.runtime;
        const taskId = this.options.taskId ?? (runtime ? (0, node_crypto_1.randomUUID)() : null);
        this.runtimeTaskId = taskId;
        if (runtime && taskId) {
            this.enqueueRuntime(async () => {
                if (this.options.resume && (await runtime.getTask(taskId))) {
                    // Reopening a completed conversation to inspect a receipt is not a new turn.
                    return;
                }
                await runtime.createTask({ entry: "agent-session", model: this.options.model }, { taskId });
            });
        }
        const args = buildAgentArgs(this.options);
        const { command, args: fullArgs } = buildSpawnCommand(cliPath, args);
        const env = {
            ...process.env,
            ...this.options.env,
            ...(taskId ? { CC_AGENT_TASK_ID: taskId } : {}),
        };
        if (process.platform === "win32") {
            env.NoDefaultCurrentDirectoryInExePath = "1";
        }
        if (this.options.onQuestion)
            env.CC_INTERACTIVE_QUESTIONS = "1";
        const spawnImpl = this.options.spawn ?? node_child_process_1.spawn;
        const spawnOptions = {
            cwd: this.options.cwd,
            env,
            stdio: ["pipe", "pipe", "pipe"],
        };
        const child = spawnImpl(command, fullArgs, spawnOptions);
        this.child = child;
        child.stdin?.on("error", (error) => {
            // Pipe errors arrive asynchronously, outside write()'s try/catch.
            // Keep draining stdout: the final receipt/result may still be buffered.
            this.inputFailed = true;
            this.emit("error", error);
        });
        const decode = (0, ndjson_js_1.createNdjsonDecoder)((message) => this.dispatch(message), { onError: () => { } });
        child.stdout?.on("data", (chunk) => decode(chunk));
        const stderrDecoder = new TextDecoder("utf-8");
        child.stderr?.on("data", (chunk) => {
            const text = stderrDecoder.decode(chunk, { stream: true });
            if (text)
                this.emit("stderr", text);
        });
        child.stderr?.on("end", () => {
            const text = stderrDecoder.decode();
            if (text)
                this.emit("stderr", text);
        });
        child.on("error", (error) => this.emit("error", error));
        child.on("exit", () => {
            this.exited = true;
        });
        let drained = false;
        child.on("close", (code) => {
            if (drained)
                return;
            drained = true;
            this.exited = true;
            // A final unterminated line (error output often lacks the trailing
            // \n) must not be dropped silently. Node can emit exit before stdout
            // is drained, so finalize the decoder only after stdio closes.
            try {
                decode.flush();
            }
            catch {
                /* flush is best-effort */
            }
            if (!this.runtimeTerminal) {
                this.runtimeTransition(code === 0 || this.receiptOnly ? "paused" : "failed", {
                    exitCode: code,
                });
            }
            this.emit("exit", code);
        });
    }
    dispatch(message) {
        if (!(0, protocol_js_1.isAgentEvent)(message))
            return;
        const event = message;
        if (this._sessionId &&
            "session_id" in event &&
            event.session_id &&
            event.session_id !== this._sessionId) {
            // Foreign receipts and verdicts must never settle this session's requests.
            return;
        }
        if (typeof event.trace_id === "string" && event.trace_id)
            this.runtimeRunId = event.trace_id;
        this.emit("event", event);
        if (event.type === "approval_resolved" &&
            typeof event.id === "string" &&
            typeof event.approved === "boolean") {
            this.runtimeEvent("approval.resolved", {
                approvalId: event.id,
                approved: event.approved,
                via: event.via,
                decision: event.decision?.kind,
            }, event.id);
            return;
        }
        if (event.type === "system" && event.subtype === "input_accepted") {
            const r = event.receipt;
            if (r &&
                r.sessionId === this._sessionId &&
                r.sessionId === event.session_id &&
                r.clientMessageId === event.client_message_id &&
                /^[a-f0-9]{64}$/.test(r.eventHash) &&
                /^[a-f0-9]{64}$/.test(r.inputDigest) &&
                typeof r.duplicate === "boolean") {
                this.runtimeEvent("input.accepted", {
                    clientMessageId: r.clientMessageId,
                    duplicate: r.duplicate,
                    eventHash: r.eventHash,
                }, r.clientMessageId);
                const runtime = this.options.runtime, taskId = this.runtimeTaskId;
                if (!r.duplicate && runtime && taskId) {
                    this.enqueueRuntime(() => runtime.startTurn(taskId));
                }
            }
            return;
        }
        if ((0, protocol_js_1.isSystemInit)(event)) {
            this._sessionId = event.session_id;
            this.runtimeTransition("planning", {
                sessionId: event.session_id,
                model: event.model,
                provider: event.provider,
            });
            this.emit("init", event);
            return;
        }
        const delta = (0, protocol_js_1.contentDelta)(event);
        if (delta) {
            this.emit(delta.kind === "thinking" ? "thinking" : "text", delta.text);
            return;
        }
        if (event.type === "tool_use") {
            if (!this.runtimeTerminal)
                this.runtimeTransition("running_tool", {
                    tool: event.tool,
                    toolCallId: event.id,
                    planItemId: event.plan_item_id,
                }, typeof event.id === "string" ? event.id : undefined);
            this.emit("tool_use", event);
            return;
        }
        if (event.type === "tool_result") {
            void this.runtimeRecordTool(event);
            this.emit("tool_result", event);
            return;
        }
        if ((0, protocol_js_1.isApprovalRequest)(event)) {
            if (!this.runtimeTerminal)
                this.runtimeTransition("waiting_approval", { approvalId: event.id, binding: event.binding }, event.id);
            this.emit("approval_request", event);
            this.autoRespondApproval(event);
            return;
        }
        if ((0, protocol_js_1.isMcpElicitationRequest)(event)) {
            this.emit("elicitation_request", event);
            this.autoRespondElicitation(event);
            return;
        }
        if (event.type === "elicitation_deferred") {
            this.emit("elicitation_deferred", event);
            return;
        }
        if (event.type === "elicitation_complete") {
            this.emit("elicitation_complete", event);
            return;
        }
        if ((0, protocol_js_1.isQuestionRequest)(event)) {
            this.emit("question_request", event);
            this.autoRespondQuestion(event);
            return;
        }
        if ((0, protocol_js_1.isResult)(event)) {
            const frameKey = Number.isSafeInteger(event.seq)
                ? JSON.stringify([this.runtimeRunId, event.seq])
                : undefined;
            if (event.subtype === "input_already_accepted" ||
                event.subtype === "error_input_receipt") {
                this.receiptOnly = true;
                const duplicate = event.subtype === "input_already_accepted";
                this.runtimeEvent(duplicate
                    ? "input.duplicate"
                    : event.acceptance === "unknown"
                        ? "input.unknown"
                        : "input.rejected", {
                    clientMessageId: event.client_message_id,
                    executionStatus: duplicate ? "not-reexecuted" : undefined,
                }, event.client_message_id ?? frameKey);
                this.emit("result", event);
                return;
            }
            // A delayed result after cancellation cannot open another turn.
            // The public stream still forwards each received frame.
            if (this.runtimeTerminal) {
                this.emit("result", event);
                return;
            }
            this.runtimeTerminal = true;
            const usage = event.usage;
            if (usage) {
                void this.enqueueRuntime(async () => {
                    if (!this.options.runtime || !this.runtimeTaskId)
                        return;
                    await this.options.runtime.recordUsage(this.runtimeTaskId, {
                        inputTokens: usage.input_tokens,
                        outputTokens: usage.output_tokens,
                        cacheReadInputTokens: usage.cache_read_input_tokens,
                        cacheCreationInputTokens: usage.cache_creation_input_tokens,
                    }, {
                        scope: event.usage_scope,
                        idempotencyKey: frameKey && "usage:" + frameKey,
                    });
                });
            }
            this.runtimeTransition(event.subtype === "interrupted"
                ? "cancelled"
                : event.is_error || event.subtype !== "success"
                    ? "failed"
                    : "completed", {
                subtype: event.subtype,
                isError: event.is_error,
            }, frameKey);
            this.emit("result", event);
            return;
        }
    }
    runtimeEvent(type, payload, id) {
        const runId = this.runtimeRunId;
        this.enqueueRuntime(async () => {
            if (!this.options.runtime || !this.runtimeTaskId)
                return;
            await this.options.runtime.recordEvent(this.runtimeTaskId, type, { runId, ...payload }, {
                idempotencyKey: id ? JSON.stringify([runId, type, id]) : undefined,
            });
        });
    }
    runtimeTransition(state, payload, id) {
        const runId = this.runtimeRunId;
        void this.enqueueRuntime(async () => {
            const runtime = this.options.runtime, taskId = this.runtimeTaskId;
            if (!runtime || !taskId)
                return;
            if (this.options.resume && state === "planning") {
                const current = await runtime.getTask(taskId);
                if (current &&
                    ["completed", "failed", "cancelled"].includes(current.state))
                    return;
            }
            await runtime.transition(taskId, state, { runId, ...payload }, {
                idempotencyKey: id ? JSON.stringify([runId, state, id]) : undefined,
                startNewTurn: state !== "planning" && !("exitCode" in payload),
                preserveTerminal: "exitCode" in payload,
            });
        });
    }
    runtimeRecordTool(event) {
        const runId = this.runtimeRunId;
        return this.enqueueRuntime(async () => {
            if (!this.options.runtime || !this.runtimeTaskId)
                return;
            await this.options.runtime.recordTool(this.runtimeTaskId, {
                name: event.tool,
                ok: !event.is_error,
                runId,
                toolCallId: event.id,
                idempotencyKey: event.id
                    ? JSON.stringify([runId, event.id])
                    : undefined,
            });
        });
    }
    enqueueRuntime(operation) {
        if (!this.options.runtime || this.runtimeFailure)
            return this.runtimeQueue;
        this.runtimeQueue = this.runtimeQueue
            .then(async () => {
            if (!this.runtimeFailure)
                await operation();
        })
            .catch((error) => {
            this.runtimeFailure =
                error instanceof Error ? error : new Error(String(error));
            this.emit("runtime_error", this.runtimeFailure);
        });
        return this.runtimeQueue;
    }
    runtimeFailure;
    /** Wait until the evidence for previously received events is durable. */
    async flushRuntime() {
        await this.runtimeQueue;
        if (this.runtimeFailure)
            throw this.runtimeFailure;
    }
    autoRespondApproval(request) {
        const callback = this.options.onApproval;
        if (!callback)
            return;
        void (async () => {
            let decision = {
                kind: "decline",
                reason: "Approval callback failed",
            };
            try {
                decision = normalizeApprovalVerdict(await callback(request));
            }
            catch {
                // Fail closed, mirroring the CLI's own timeout path.
            }
            this.respondApproval(request.id, decision, request.binding);
        })();
    }
    autoRespondQuestion(request) {
        const callback = this.options.onQuestion;
        if (!callback)
            return;
        void (async () => {
            let answer = null;
            try {
                answer = await callback(request);
            }
            catch {
                answer = null; // cancel — the CLI resolves it as user_timeout
            }
            this.answerQuestion(request.id, answer, request.binding);
        })();
    }
    autoRespondElicitation(request) {
        const callback = this.options.onElicitation;
        if (!callback)
            return;
        void (async () => {
            try {
                const response = await callback(request);
                if (response?.action === "accept") {
                    this.answerQuestion(request.id, response.content ?? {}, request.binding);
                }
                else {
                    this.answerQuestion(request.id, null, request.binding);
                }
            }
            catch {
                this.answerQuestion(request.id, null, request.binding);
            }
        })();
    }
    /**
     * Queue one protocol input event. A true return means the local pipe queued
     * it, including under backpressure; durable acceptance requires a receipt.
     */
    write(event) {
        const stdin = this.child?.stdin;
        if (!this.running ||
            this.inputFailed ||
            !stdin ||
            stdin.destroyed ||
            stdin.writableEnded ||
            stdin.writable === false)
            return false;
        let frame;
        try {
            frame = (0, ndjson_js_1.encodeNdjson)(event);
        }
        catch {
            return false;
        }
        try {
            // false from Writable.write means queued but backpressured, not rejected.
            stdin.write(frame);
            const runtime = this.options.runtime;
            const taskId = this.runtimeTaskId;
            if (runtime && taskId && event.type === "approval") {
                this.runtimeEvent("approval.sent", { approvalId: event.id }, event.id);
            }
            if (runtime && taskId && event.type === "user") {
                // Sending is not evidence of execution or acceptance.
                this.runtimeTerminal = false;
                this.receiptOnly = false;
                if (event.client_message_id)
                    this.runtimeEvent("input.sent", {
                        clientMessageId: event.client_message_id,
                    });
            }
            return true;
        }
        catch {
            this.inputFailed = true;
            return false;
        }
    }
    /** Queue one user turn. */
    send(text, options = {}) {
        const event = { type: "user", text };
        if (options.images?.length)
            event.images = options.images;
        if (options.llm)
            event.llm = options.llm;
        if (options.delivery)
            event.delivery = options.delivery;
        if (options.clientMessageId !== undefined) {
            if (typeof options.clientMessageId !== "string" ||
                !/^[a-zA-Z0-9_-]{1,80}$/u.test(options.clientMessageId))
                return false;
            event.client_message_id = options.clientMessageId;
        }
        return this.write(event);
    }
    /** Abort the in-flight turn without ending the session. */
    interrupt() {
        return this.write({ type: "interrupt" });
    }
    /** Trim conversation history in place between turns. */
    compact() {
        return this.write({ type: "compact" });
    }
    respondApproval(id, verdict, binding) {
        // Preserve the N-1 public method contract exactly. A boolean response must
        // remain a legacy wire event; turning it into a structured decision would
        // make a new CLI require a binding that old callers never received/passed.
        if (typeof verdict === "boolean") {
            return this.write({
                type: "approval",
                id,
                approve: verdict,
                ...(binding ? { binding } : {}),
            });
        }
        const decision = normalizeApprovalVerdict(verdict, "Invalid approval response");
        return this.write({
            type: "approval",
            id,
            decision,
            approve: approvalBoolean(decision),
            ...(binding ? { binding } : {}),
        });
    }
    answerQuestion(id, answer, binding) {
        return this.write({
            type: "answer",
            id,
            answer,
            ...(binding ? { binding } : {}),
        });
    }
    planControl(action) {
        return this.write({ type: "plan", action });
    }
    /**
     * Resolves with the next result event — convenience for
     * send-one-prompt / await-one-turn usage.
     */
    nextResult() {
        return new Promise((resolve, reject) => {
            const onResult = (event) => {
                cleanup();
                resolve(event);
            };
            const onExit = (code) => {
                cleanup();
                reject(new Error(`agent exited (code ${code}) before a result`));
            };
            const cleanup = () => {
                this.off("result", onResult);
                this.off("exit", onExit);
            };
            this.on("result", onResult);
            this.on("exit", onExit);
        });
    }
    /** Graceful shutdown: close stdin so the CLI ends after the current turn. */
    end() {
        this.inputFailed = true;
        try {
            this.child?.stdin?.end();
        }
        catch {
            /* already closed */
        }
    }
    /** Hard kill of the child process tree. */
    kill() {
        const child = this.child;
        if (!child || this.exited)
            return;
        this.inputFailed = true;
        try {
            if (process.platform === "win32" && child.pid) {
                // taskkill /T reaps the cmd.exe → node grandchild, which a plain
                // child.kill() would orphan (same fix as both IDE plugins).
                (0, node_child_process_1.spawnSync)("taskkill", ["/PID", String(child.pid), "/T", "/F"]);
            }
            else {
                child.kill("SIGKILL");
            }
        }
        catch {
            /* process already gone */
        }
    }
}
exports.AgentSession = AgentSession;
