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

import { randomUUID } from "node:crypto";
import { spawn as nodeSpawn, spawnSync } from "node:child_process";
import type { ChildProcess, SpawnOptions } from "node:child_process";

import { createNdjsonDecoder, encodeNdjson } from "./ndjson.js";
import {
  isApprovalDecision,
  type ApprovalDecision,
} from "./generated/app-protocol.js";
import {
  type AgentInputEvent,
  type AgentStreamEvent,
  type ApprovalRequestEvent,
  type InputAcceptedEvent,
  type ApprovalResolvedEvent,
  type ElicitationCompleteEvent,
  type ElicitationDeferredEvent,
  type LlmHint,
  type QuestionRequestEvent,
  type ResultEvent,
  type SystemInitEvent,
  contentDelta,
  isAgentEvent,
  isApprovalRequest,
  isMcpElicitationRequest,
  isQuestionRequest,
  isResult,
  isSystemInit,
} from "./protocol.js";
import type { TaskRuntimeStore, TaskEventType } from "./task-runtime.js";

export type PermissionMode =
  "default" | "plan" | "acceptEdits" | "bypassPermissions" | "auto";

export type ApprovalVerdict = ApprovalDecision | boolean;

function normalizeApprovalVerdict(
  verdict: unknown,
  invalidReason = "Invalid approval callback decision",
): ApprovalDecision {
  if (verdict === true) return { kind: "acceptOnce" };
  if (verdict === false) return { kind: "decline" };
  if (isApprovalDecision(verdict)) return verdict;
  return { kind: "decline", reason: invalidReason };
}

function approvalBoolean(decision: ApprovalDecision): boolean {
  return ["acceptOnce", "acceptForTurn", "acceptForSession"].includes(
    decision.kind,
  );
}

export interface AgentSessionEvents {
  /** Every protocol event, before specialized dispatch. */
  event: (event: AgentStreamEvent) => void;
  init: (event: SystemInitEvent) => void;
  text: (delta: string) => void;
  thinking: (delta: string) => void;
  tool_use: (event: Extract<AgentStreamEvent, { type: "tool_use" }>) => void;
  tool_result: (
    event: Extract<AgentStreamEvent, { type: "tool_result" }>,
  ) => void;
  approval_request: (event: ApprovalRequestEvent) => void;
  question_request: (event: QuestionRequestEvent) => void;
  elicitation_request: (event: QuestionRequestEvent) => void;
  elicitation_deferred: (event: ElicitationDeferredEvent) => void;
  elicitation_complete: (event: ElicitationCompleteEvent) => void;
  result: (event: ResultEvent) => void;
  stderr: (chunk: string) => void;
  /** Child exited. Fires exactly once. */
  exit: (code: number | null) => void;
  runtime_error: (error: Error) => void;
  error: (error: Error) => void;
}

export interface AgentSessionOptions {
  /** CLI binary; default "cc". A user-configured path always wins. */
  cliPath?: string;
  cwd?: string;
  env?: Record<string, string | undefined>;
  /** Session id to resume (`--resume <id>`). */
  resume?: string;
  /**
   * Explicit session id for a NEW session (`--session <id>`). IMPORTANT:
   * anonymous stream sessions are persistence-free by CLI design — without
   * an explicit id (this or `resume`) the transcript is never written and a
   * later `resume` of the id reported by system/init silently starts empty.
   * Pass one whenever the session should be resumable.
   */
  sessionId?: string;
  /** Fork the resumed session instead of appending (`--fork-session`). */
  forkSession?: boolean;
  permissionMode?: PermissionMode;
  model?: string;
  provider?: string;
  /** Emit text/thinking deltas (default true). */
  includePartialMessages?: boolean;
  /** Extra raw argv appended after the SDK-owned flags. */
  extraArgs?: string[];
  /**
   * Approval callback — resolves each approval_request. Implies
   * --interactive-approvals. Throwing or rejecting denies (fail closed).
   */
  onApproval?: (
    request: ApprovalRequestEvent,
  ) => Promise<ApprovalVerdict> | ApprovalVerdict;
  /**
   * Question callback for ask_user_question round-trips. Implies
   * CC_INTERACTIVE_QUESTIONS=1. Return null to cancel.
   */
  onQuestion?: (
    request: QuestionRequestEvent,
  ) => Promise<string | string[] | null> | string | string[] | null;
  /** MCP elicitation callback. Returning `{ action: "accept", content }` accepts; anything else cancels. */
  onElicitation?: (
    request: QuestionRequestEvent,
  ) =>
    | Promise<{ action: "accept" | "decline" | "cancel"; content?: unknown }>
    | { action: "accept" | "decline" | "cancel"; content?: unknown };
  /** DI seam for tests. */
  spawn?: typeof nodeSpawn;
  /** Optional shared task runtime for durable state and evidence. */
  runtime?: TaskRuntimeStore;
  /** Stable task id to use when the session is projected into the runtime. */
  taskId?: string;
  /** Reuse only when replaying the exact same legacy stream without trace_id. */
  runtimeRunId?: string;
}

export interface SendOptions {
  images?: string[];
  llm?: LlmHint;
  /** Requires init.user_delivery.version === 1 for distinct interactive delivery. */
  delivery?: "queue" | "steer";
  /** Opt-in durable acceptance; requires init.input_receipts.version === 1. */
  clientMessageId?: string;
}

type Listener = (...args: never[]) => void;

/**
 * On Windows `cc` is an npm `.cmd` shim, so the child must go through
 * `cmd.exe /c`. NoDefaultCurrentDirectoryInExePath stops cmd.exe from
 * executing a repo-local `cc.bat` planted in the workspace — the same
 * P0 fix both IDE plugins ship (VS Code hardened-env.js / JetBrains
 * CliLauncher.augmentPath).
 */
export function buildSpawnCommand(
  cliPath: string,
  args: string[],
  platform: NodeJS.Platform = process.platform,
): { command: string; args: string[] } {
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

export function buildAgentArgs(options: AgentSessionOptions): string[] {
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
  if (options.onApproval) args.push("--interactive-approvals");
  if (options.resume) args.push("--resume", options.resume);
  else if (options.sessionId) args.push("--session", options.sessionId);
  if (options.forkSession) args.push("--fork-session");
  if (options.permissionMode && options.permissionMode !== "default") {
    args.push("--permission-mode", options.permissionMode);
  }
  if (options.model) args.push("--model", options.model);
  if (options.provider) args.push("--provider", options.provider);
  if (options.extraArgs?.length) args.push(...options.extraArgs);
  return args;
}

export class AgentSession {
  readonly options: AgentSessionOptions;
  private child: ChildProcess | null = null;
  private listeners = new Map<keyof AgentSessionEvents, Set<Listener>>();
  private exited = false;
  private inputFailed = false;
  private _sessionId: string | null = null;
  private runtimeTaskId: string | null = null;

  private runtimeQueue: Promise<void> = Promise.resolve();
  private runtimeTerminal = false;
  private receiptOnly = false;
  private readonly legacyRunId: string;
  private runtimeRunId: string;

  constructor(options: AgentSessionOptions = {}) {
    this.options = options;
    this.legacyRunId = options.runtimeRunId || randomUUID();
    this.runtimeRunId = this.legacyRunId;
  }

  /** Live session id — set once the system/init event arrives. */
  get sessionId(): string | null {
    return this._sessionId;
  }

  /** Shared task id when runtime projection is enabled. */
  get taskId(): string | null {
    return this.runtimeTaskId;
  }

  get running(): boolean {
    return this.child !== null && !this.exited;
  }

  on<K extends keyof AgentSessionEvents>(
    event: K,
    listener: AgentSessionEvents[K],
  ): this {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener);
    return this;
  }

  off<K extends keyof AgentSessionEvents>(
    event: K,
    listener: AgentSessionEvents[K],
  ): this {
    this.listeners.get(event)?.delete(listener as Listener);
    return this;
  }

  private emit<K extends keyof AgentSessionEvents>(
    event: K,
    ...args: Parameters<AgentSessionEvents[K]>
  ): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      try {
        (listener as (...a: unknown[]) => void)(...args);
      } catch {
        // A misbehaving listener must never break the protocol pump.
      }
    }
  }

  /** Spawn the CLI child. Listen for `init` before sending the first turn. */
  start(): void {
    if (this.child) throw new Error("AgentSession already started");
    const cliPath = this.options.cliPath || "cc";
    const runtime = this.options.runtime;
    const taskId = this.options.taskId ?? (runtime ? randomUUID() : null);
    this.runtimeTaskId = taskId;
    if (runtime && taskId) {
      this.enqueueRuntime(async () => {
        if (this.options.resume && (await runtime.getTask(taskId))) {
          // Reopening a completed conversation to inspect a receipt is not a new turn.
          return;
        }
        await runtime.createTask(
          { entry: "agent-session", model: this.options.model },
          { taskId },
        );
      });
    }
    const args = buildAgentArgs(this.options);
    const { command, args: fullArgs } = buildSpawnCommand(cliPath, args);
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...this.options.env,
      ...(taskId ? { CC_AGENT_TASK_ID: taskId } : {}),
    };
    if (process.platform === "win32") {
      env.NoDefaultCurrentDirectoryInExePath = "1";
    }
    if (this.options.onQuestion) env.CC_INTERACTIVE_QUESTIONS = "1";

    const spawnImpl = this.options.spawn ?? nodeSpawn;
    const spawnOptions: SpawnOptions = {
      cwd: this.options.cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    };
    const child = spawnImpl(command, fullArgs, spawnOptions);
    this.child = child;
    child.stdin?.on("error", (error: Error) => {
      // Pipe errors arrive asynchronously, outside write()'s try/catch.
      // Keep draining stdout: the final receipt/result may still be buffered.
      this.inputFailed = true;
      this.emit("error", error);
    });

    const decode = createNdjsonDecoder<unknown>(
      (message) => this.dispatch(message),
      { onError: () => {} },
    );
    child.stdout?.on("data", (chunk: Buffer) => decode(chunk));
    const stderrDecoder = new TextDecoder("utf-8");
    child.stderr?.on("data", (chunk: Buffer) => {
      const text = stderrDecoder.decode(chunk, { stream: true });
      if (text) this.emit("stderr", text);
    });
    child.stderr?.on("end", () => {
      const text = stderrDecoder.decode();
      if (text) this.emit("stderr", text);
    });
    child.on("error", (error) => this.emit("error", error));
    child.on("exit", () => {
      this.exited = true;
    });
    let drained = false;
    child.on("close", (code) => {
      if (drained) return;
      drained = true;
      this.exited = true;
      // A final unterminated line (error output often lacks the trailing
      // \n) must not be dropped silently. Node can emit exit before stdout
      // is drained, so finalize the decoder only after stdio closes.
      try {
        decode.flush();
      } catch {
        /* flush is best-effort */
      }
      if (!this.runtimeTerminal) {
        this.runtimeTransition(
          code === 0 || this.receiptOnly ? "paused" : "failed",
          {
            exitCode: code,
          },
        );
      }
      this.emit("exit", code);
    });
  }

  private dispatch(message: unknown): void {
    if (!isAgentEvent(message)) return;
    const event = message;
    if (
      this._sessionId &&
      "session_id" in event &&
      event.session_id &&
      event.session_id !== this._sessionId
    ) {
      // Foreign receipts and verdicts must never settle this session's requests.
      return;
    }
    if (typeof event.trace_id === "string" && event.trace_id)
      this.runtimeRunId = event.trace_id;
    this.emit("event", event);
    if (
      event.type === "approval_resolved" &&
      typeof event.id === "string" &&
      typeof event.approved === "boolean"
    ) {
      this.runtimeEvent(
        "approval.resolved",
        {
          approvalId: event.id,
          approved: event.approved,
          via: event.via,
          decision: (event as ApprovalResolvedEvent).decision?.kind,
        },
        event.id,
      );
      return;
    }
    if (event.type === "system" && event.subtype === "input_accepted") {
      const r = (event as InputAcceptedEvent).receipt;
      if (
        r &&
        r.sessionId === this._sessionId &&
        r.sessionId === event.session_id &&
        r.clientMessageId === event.client_message_id &&
        /^[a-f0-9]{64}$/.test(r.eventHash) &&
        /^[a-f0-9]{64}$/.test(r.inputDigest) &&
        typeof r.duplicate === "boolean"
      ) {
        this.runtimeEvent(
          "input.accepted",
          {
            clientMessageId: r.clientMessageId,
            duplicate: r.duplicate,
            eventHash: r.eventHash,
          },
          r.clientMessageId,
        );
        const runtime = this.options.runtime,
          taskId = this.runtimeTaskId;
        if (!r.duplicate && runtime && taskId) {
          this.enqueueRuntime(() => runtime.startTurn(taskId));
        }
      }
      return;
    }

    if (isSystemInit(event)) {
      this._sessionId = event.session_id;
      this.runtimeTransition("planning", {
        sessionId: event.session_id,
        model: event.model,
        provider: event.provider,
      });
      this.emit("init", event);
      return;
    }
    const delta = contentDelta(event);
    if (delta) {
      this.emit(delta.kind === "thinking" ? "thinking" : "text", delta.text);
      return;
    }
    if (event.type === "tool_use") {
      if (!this.runtimeTerminal)
        this.runtimeTransition(
          "running_tool",
          {
            tool: event.tool,
            toolCallId: event.id,
            planItemId: event.plan_item_id,
          },
          typeof event.id === "string" ? event.id : undefined,
        );

      this.emit(
        "tool_use",
        event as Extract<AgentStreamEvent, { type: "tool_use" }>,
      );
      return;
    }
    if (event.type === "tool_result") {
      void this.runtimeRecordTool(
        event as Extract<AgentStreamEvent, { type: "tool_result" }>,
      );
      this.emit(
        "tool_result",
        event as Extract<AgentStreamEvent, { type: "tool_result" }>,
      );
      return;
    }
    if (isApprovalRequest(event)) {
      if (!this.runtimeTerminal)
        this.runtimeTransition(
          "waiting_approval",
          { approvalId: event.id, binding: event.binding },
          event.id,
        );
      this.emit("approval_request", event);
      this.autoRespondApproval(event);
      return;
    }
    if (isMcpElicitationRequest(event)) {
      this.emit("elicitation_request", event);
      this.autoRespondElicitation(event);
      return;
    }
    if (event.type === "elicitation_deferred") {
      this.emit("elicitation_deferred", event as ElicitationDeferredEvent);
      return;
    }
    if (event.type === "elicitation_complete") {
      this.emit("elicitation_complete", event as ElicitationCompleteEvent);
      return;
    }
    if (isQuestionRequest(event)) {
      this.emit("question_request", event);
      this.autoRespondQuestion(event);
      return;
    }
    if (isResult(event)) {
      const frameKey = Number.isSafeInteger(event.seq)
        ? JSON.stringify([this.runtimeRunId, event.seq])
        : undefined;
      if (
        event.subtype === "input_already_accepted" ||
        event.subtype === "error_input_receipt"
      ) {
        this.receiptOnly = true;
        const duplicate = event.subtype === "input_already_accepted";
        this.runtimeEvent(
          duplicate
            ? "input.duplicate"
            : event.acceptance === "unknown"
              ? "input.unknown"
              : "input.rejected",
          {
            clientMessageId: event.client_message_id,
            executionStatus: duplicate ? "not-reexecuted" : undefined,
          },
          event.client_message_id ?? frameKey,
        );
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
          if (!this.options.runtime || !this.runtimeTaskId) return;
          await this.options.runtime.recordUsage(
            this.runtimeTaskId,
            {
              inputTokens: usage.input_tokens,
              outputTokens: usage.output_tokens,
              cacheReadInputTokens: usage.cache_read_input_tokens,
              cacheCreationInputTokens: usage.cache_creation_input_tokens,
            },
            {
              scope: event.usage_scope,
              idempotencyKey: frameKey && "usage:" + frameKey,
            },
          );
        });
      }
      this.runtimeTransition(
        event.subtype === "interrupted"
          ? "cancelled"
          : event.is_error || event.subtype !== "success"
            ? "failed"
            : "completed",
        {
          subtype: event.subtype,
          isError: event.is_error,
        },
        frameKey,
      );
      this.emit("result", event);
      return;
    }
  }

  private runtimeEvent(
    type: TaskEventType,
    payload: Record<string, unknown>,
    id?: string,
  ): void {
    const runId = this.runtimeRunId;
    this.enqueueRuntime(async () => {
      if (!this.options.runtime || !this.runtimeTaskId) return;
      await this.options.runtime.recordEvent(
        this.runtimeTaskId,
        type,
        { runId, ...payload },
        {
          idempotencyKey: id ? JSON.stringify([runId, type, id]) : undefined,
        },
      );
    });
  }

  private runtimeTransition(
    state: Parameters<TaskRuntimeStore["transition"]>[1],
    payload: Record<string, unknown>,
    id?: string,
  ): void {
    const runId = this.runtimeRunId;
    void this.enqueueRuntime(async () => {
      const runtime = this.options.runtime,
        taskId = this.runtimeTaskId;
      if (!runtime || !taskId) return;
      if (this.options.resume && state === "planning") {
        const current = await runtime.getTask(taskId);
        if (
          current &&
          ["completed", "failed", "cancelled"].includes(current.state)
        )
          return;
      }
      await runtime.transition(
        taskId,
        state,
        { runId, ...payload },
        {
          idempotencyKey: id ? JSON.stringify([runId, state, id]) : undefined,
          startNewTurn: state !== "planning" && !("exitCode" in payload),
          preserveTerminal: "exitCode" in payload,
        },
      );
    });
  }

  private runtimeRecordTool(
    event: Extract<AgentStreamEvent, { type: "tool_result" }>,
  ): Promise<void> {
    const runId = this.runtimeRunId;
    return this.enqueueRuntime(async () => {
      if (!this.options.runtime || !this.runtimeTaskId) return;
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

  private enqueueRuntime(operation: () => Promise<void>): Promise<void> {
    if (!this.options.runtime || this.runtimeFailure) return this.runtimeQueue;
    this.runtimeQueue = this.runtimeQueue
      .then(async () => {
        if (!this.runtimeFailure) await operation();
      })
      .catch((error) => {
        this.runtimeFailure =
          error instanceof Error ? error : new Error(String(error));
        this.emit("runtime_error", this.runtimeFailure);
      });
    return this.runtimeQueue;
  }

  private runtimeFailure?: Error;
  /** Wait until the evidence for previously received events is durable. */
  async flushRuntime(): Promise<void> {
    await this.runtimeQueue;
    if (this.runtimeFailure) throw this.runtimeFailure;
  }

  private autoRespondApproval(request: ApprovalRequestEvent): void {
    const callback = this.options.onApproval;
    if (!callback) return;
    void (async () => {
      let decision: ApprovalDecision = {
        kind: "decline",
        reason: "Approval callback failed",
      };
      try {
        decision = normalizeApprovalVerdict(await callback(request));
      } catch {
        // Fail closed, mirroring the CLI's own timeout path.
      }
      this.respondApproval(request.id, decision, request.binding);
    })();
  }

  private autoRespondQuestion(request: QuestionRequestEvent): void {
    const callback = this.options.onQuestion;
    if (!callback) return;
    void (async () => {
      let answer: string | string[] | null = null;
      try {
        answer = await callback(request);
      } catch {
        answer = null; // cancel — the CLI resolves it as user_timeout
      }
      this.answerQuestion(request.id, answer, request.binding);
    })();
  }

  private autoRespondElicitation(request: QuestionRequestEvent): void {
    const callback = this.options.onElicitation;
    if (!callback) return;
    void (async () => {
      try {
        const response = await callback(request);
        if (response?.action === "accept") {
          this.answerQuestion(
            request.id,
            response.content ?? {},
            request.binding,
          );
        } else {
          this.answerQuestion(request.id, null, request.binding);
        }
      } catch {
        this.answerQuestion(request.id, null, request.binding);
      }
    })();
  }

  /**
   * Queue one protocol input event. A true return means the local pipe queued
   * it, including under backpressure; durable acceptance requires a receipt.
   */
  write(event: AgentInputEvent): boolean {
    const stdin = this.child?.stdin;
    if (
      !this.running ||
      this.inputFailed ||
      !stdin ||
      stdin.destroyed ||
      stdin.writableEnded ||
      stdin.writable === false
    )
      return false;
    let frame: string;
    try {
      frame = encodeNdjson(event);
    } catch {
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
    } catch {
      this.inputFailed = true;
      return false;
    }
  }

  /** Queue one user turn. */
  send(text: string, options: SendOptions = {}): boolean {
    const event: AgentInputEvent = { type: "user", text };
    if (options.images?.length) event.images = options.images;
    if (options.llm) event.llm = options.llm;
    if (options.delivery) event.delivery = options.delivery;
    if (options.clientMessageId !== undefined) {
      if (
        typeof options.clientMessageId !== "string" ||
        !/^[a-zA-Z0-9_-]{1,80}$/u.test(options.clientMessageId)
      )
        return false;
      event.client_message_id = options.clientMessageId;
    }
    return this.write(event);
  }

  /** Abort the in-flight turn without ending the session. */
  interrupt(): boolean {
    return this.write({ type: "interrupt" });
  }

  /** Trim conversation history in place between turns. */
  compact(): boolean {
    return this.write({ type: "compact" });
  }

  respondApproval(
    id: string,
    verdict: ApprovalVerdict,
    binding?: string,
  ): boolean {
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
    const decision = normalizeApprovalVerdict(
      verdict,
      "Invalid approval response",
    );
    return this.write({
      type: "approval",
      id,
      decision,
      approve: approvalBoolean(decision),
      ...(binding ? { binding } : {}),
    });
  }

  answerQuestion(
    id: string,
    answer: unknown,
    binding?: QuestionRequestEvent["binding"],
  ): boolean {
    return this.write({
      type: "answer",
      id,
      answer,
      ...(binding ? { binding } : {}),
    });
  }

  planControl(action: "enter" | "approve" | "reject"): boolean {
    return this.write({ type: "plan", action });
  }

  /**
   * Resolves with the next result event — convenience for
   * send-one-prompt / await-one-turn usage.
   */
  nextResult(): Promise<ResultEvent> {
    return new Promise((resolve, reject) => {
      const onResult = (event: ResultEvent) => {
        cleanup();
        resolve(event);
      };
      const onExit = (code: number | null) => {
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
  end(): void {
    this.inputFailed = true;
    try {
      this.child?.stdin?.end();
    } catch {
      /* already closed */
    }
  }

  /** Hard kill of the child process tree. */
  kill(): void {
    const child = this.child;
    if (!child || this.exited) return;
    this.inputFailed = true;
    try {
      if (process.platform === "win32" && child.pid) {
        // taskkill /T reaps the cmd.exe → node grandchild, which a plain
        // child.kill() would orphan (same fix as both IDE plugins).
        spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"]);
      } else {
        child.kill("SIGKILL");
      }
    } catch {
      /* process already gone */
    }
  }
}
