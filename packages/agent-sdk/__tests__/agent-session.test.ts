import { EventEmitter } from "node:events";
import { Writable } from "node:stream";
import { describe, expect, it, vi } from "vitest";

import {
  AgentSession,
  buildAgentArgs,
  buildSpawnCommand,
} from "../src/agent-session.js";
import type { AgentSessionOptions } from "../src/agent-session.js";
import type { ResultEvent } from "../src/protocol.js";
import { TaskRuntimeStore } from "../src/task-runtime.js";

class FakeStdin extends EventEmitter {
  destroyed = false;
  written: string[] = [];
  write(chunk: string): boolean {
    this.written.push(chunk);
    return true;
  }
  end(): void {
    this.destroyed = true;
  }
}

class FakeChild extends EventEmitter {
  stdin = new FakeStdin();
  stdout = new EventEmitter();
  stderr = new EventEmitter();
  pid = 4242;
  killed = false;
  kill(): boolean {
    this.killed = true;
    return true;
  }
}

function startSession(options: AgentSessionOptions = {}, stdin?: Writable) {
  const child = new FakeChild();
  if (stdin) Object.assign(child, { stdin });
  const spawn = vi.fn(() => child);
  const session = new AgentSession({
    ...options,
    spawn: spawn as unknown as AgentSessionOptions["spawn"],
  });
  session.start();
  const push = (event: unknown) =>
    child.stdout.emit(
      "data",
      Buffer.from(`${JSON.stringify(event)}\n`, "utf8"),
    );
  const writtenEvents = () =>
    child.stdin.written.map((line) => JSON.parse(line));
  return { session, child, spawn, push, writtenEvents };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("buildAgentArgs", () => {
  it("builds the stream-json duplex argv by default", () => {
    expect(buildAgentArgs({})).toEqual([
      "agent",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--include-partial-messages",
    ]);
  });

  it("maps options to flags; default permission mode adds no flag", () => {
    const args = buildAgentArgs({
      onApproval: () => true,
      resume: "s-9",
      forkSession: true,
      permissionMode: "acceptEdits",
      model: "m1",
      provider: "p1",
      includePartialMessages: false,
      extraArgs: ["--otlp"],
    });
    expect(args).toEqual([
      "agent",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--interactive-approvals",
      "--resume",
      "s-9",
      "--fork-session",
      "--permission-mode",
      "acceptEdits",
      "--model",
      "m1",
      "--provider",
      "p1",
      "--otlp",
    ]);
    expect(buildAgentArgs({ permissionMode: "default" })).not.toContain(
      "--permission-mode",
    );
  });

  it("passes --session for a declared new session; --resume wins over it", () => {
    expect(buildAgentArgs({ sessionId: "s-new" })).toEqual(
      expect.arrayContaining(["--session", "s-new"]),
    );
    const both = buildAgentArgs({ sessionId: "s-new", resume: "s-old" });
    expect(both).toEqual(expect.arrayContaining(["--resume", "s-old"]));
    expect(both).not.toContain("--session");
  });
});

describe("buildSpawnCommand", () => {
  it("wraps .cmd shims in cmd.exe /c on Windows", () => {
    expect(buildSpawnCommand("cc", ["agent"], "win32")).toEqual({
      command: "cmd.exe",
      args: ["/c", "cc", "agent"],
    });
  });

  it("runs POSIX binaries directly and .js entrypoints through Node", () => {
    expect(buildSpawnCommand("/opt/bin/cc", ["agent"], "linux")).toEqual({
      command: "/opt/bin/cc",
      args: ["agent"],
    });
    // A .js path is not directly spawnable (especially on Windows) — it must
    // go through the current Node executable.
    expect(
      buildSpawnCommand("C:\\cli\\bin\\chainlesschain.js", ["agent"], "win32"),
    ).toEqual({
      command: process.execPath,
      args: ["C:\\cli\\bin\\chainlesschain.js", "agent"],
    });
    expect(
      buildSpawnCommand("/repo/bin/chainlesschain.js", ["agent"], "linux"),
    ).toEqual({
      command: process.execPath,
      args: ["/repo/bin/chainlesschain.js", "agent"],
    });
  });
});

describe("AgentSession", () => {
  it("projects stream events into the shared task runtime", async () => {
    const runtime = new TaskRuntimeStore({
      now: () => "2026-12-29T00:00:00.000Z",
      idFactory: (() => {
        let index = 0;
        return () => `runtime-${++index}`;
      })(),
    });
    const { session, push } = startSession({ runtime, taskId: "projected-1" });
    push({
      type: "system",
      subtype: "init",
      session_id: "s-runtime",
      model: "m",
    });
    push({ type: "tool_use", tool: "read_file", id: "tool-1" });
    push({
      type: "tool_result",
      tool: "read_file",
      id: "tool-1",
      is_error: false,
    });
    push({
      type: "result",
      subtype: "success",
      is_error: false,
      result: "ok",
      session_id: "s-runtime",
    });
    await flush();
    await session.flushRuntime();
    const task = await runtime.getTask("projected-1");
    expect(
      task?.events.filter((e) => e.type === "tool.requested"),
    ).toHaveLength(1);
    expect(task?.state).toBe("completed");
    expect(task?.events.some((event) => event.type === "tool.completed")).toBe(
      true,
    );
    expect(task?.events.some((event) => event.type === "task.completed")).toBe(
      true,
    );
    session.kill();
  });

  it("finishes text-only turns and preserves usage without storing the answer", async () => {
    const runtime = new TaskRuntimeStore();
    const { session, push } = startSession({ runtime, taskId: "text-turns" });
    push({ type: "system", subtype: "init", session_id: "s", model: "test" });
    for (let i = 0; i < 2; i++) {
      session.send("ask");
      push({
        type: "result",
        subtype: "success",
        is_error: false,
        result: "private answer",
        usage: { input_tokens: 3, output_tokens: 5 },
      });
      await session.flushRuntime();
      const record = await runtime.getTask("text-turns");
      expect(record?.state).toBe("completed");
      expect(record?.evidence.usage.inputTokens).toBe(3);
      expect(
        record?.events.filter((e) => e.type === "task.completed"),
      ).toHaveLength(i + 1);
      expect(JSON.stringify(record)).not.toContain("private answer");
    }
  });
  it("dispatches typed events and captures the session id", async () => {
    const { session, push } = startSession();
    const init = vi.fn();
    const text = vi.fn();
    const thinking = vi.fn();
    const toolUse = vi.fn();
    const result = vi.fn();
    session.on("init", init);
    session.on("text", text);
    session.on("thinking", thinking);
    session.on("tool_use", toolUse);
    session.on("result", result);

    push({ type: "system", subtype: "init", session_id: "s-1", model: "m" });
    push({
      type: "stream_event",
      event: {
        type: "content_block_delta",
        delta: { type: "text_delta", text: "he" },
      },
    });
    push({
      type: "stream_event",
      event: {
        type: "content_block_delta",
        delta: { type: "thinking_delta", thinking: "…" },
      },
    });
    push({ type: "tool_use", tool: "read_file", args: { path: "a" } });
    const terminal: ResultEvent = {
      type: "result",
      subtype: "success",
      is_error: false,
      result: "ok",
      session_id: "s-1",
      transcript_refs: {
        schema: "chainlesschain.session-transcript-references/v1",
        sessionId: "s-1",
        userEventId: "a".repeat(64),
        assistantEventId: "b".repeat(64),
        clientMessageId: "client-1",
      },
    };
    push(terminal);
    await flush();

    expect(session.sessionId).toBe("s-1");
    expect(init).toHaveBeenCalledTimes(1);
    expect(text).toHaveBeenCalledWith("he");
    expect(thinking).toHaveBeenCalledWith("…");
    expect(toolUse).toHaveBeenCalledWith(
      expect.objectContaining({ tool: "read_file" }),
    );
    expect(result).toHaveBeenCalledWith(terminal);
  });

  it("reassembles a protocol line split across stdout chunks", async () => {
    const { session, child } = startSession();
    const events = vi.fn();
    session.on("event", events);
    const line = `${JSON.stringify({ type: "tool_use", tool: "grep" })}\n`;
    child.stdout.emit("data", Buffer.from(line.slice(0, 9), "utf8"));
    child.stdout.emit("data", Buffer.from(line.slice(9), "utf8"));
    await flush();
    expect(events).toHaveBeenCalledWith(
      expect.objectContaining({ type: "tool_use", tool: "grep" }),
    );
  });

  it("waits for stdout to drain after process exit before finalizing the line", async () => {
    const { session, child } = startSession();
    const events = vi.fn();
    const exit = vi.fn();
    session.on("event", events);
    session.on("exit", exit);
    const line = `${JSON.stringify({ type: "tool_use", tool: "read_file" })}\n`;
    child.stdout.emit("data", Buffer.from(line.slice(0, 12), "utf8"));
    child.emit("exit", 0);
    expect(session.running).toBe(false);
    expect(exit).not.toHaveBeenCalled();
    child.stdout.emit("data", Buffer.from(line.slice(12), "utf8"));
    child.emit("close", 0);
    expect(events).toHaveBeenCalledWith(
      expect.objectContaining({ type: "tool_use", tool: "read_file" }),
    );
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("preserves UTF-8 characters split across stdout and stderr chunks", async () => {
    const { session, child } = startSession();
    const events = vi.fn();
    const stderr = vi.fn();
    session.on("event", events);
    session.on("stderr", stderr);
    const line = Buffer.from(
      `${JSON.stringify({ type: "tool_use", tool: "读取🙂" })}\n`,
      "utf8",
    );
    const split = line.indexOf(Buffer.from("读", "utf8")) + 1;
    child.stdout.emit("data", line.subarray(0, split));
    child.stdout.emit("data", line.subarray(split));
    const diagnostic = Buffer.from("诊断🙂", "utf8");
    child.stderr.emit("data", diagnostic.subarray(0, 1));
    child.stderr.emit("data", diagnostic.subarray(1));
    child.stderr.emit("end");
    await flush();
    expect(events).toHaveBeenCalledWith(
      expect.objectContaining({ type: "tool_use", tool: "读取🙂" }),
    );
    expect(stderr.mock.calls.map(([text]) => text).join("")).toBe("诊断🙂");
  });

  it("writes protocol input events for send/interrupt/compact", () => {
    const { session, writtenEvents } = startSession();
    session.send("hello", { images: ["/tmp/a.png"] });
    session.interrupt();
    session.compact();
    session.planControl("approve");
    expect(writtenEvents()).toEqual([
      { type: "user", text: "hello", images: ["/tmp/a.png"] },
      { type: "interrupt" },
      { type: "compact" },
      { type: "plan", action: "approve" },
    ]);
  });

  it("reports a backpressured input as queued without duplicating the turn", async () => {
    const frames: string[] = [];
    const stdin = new Writable({
      highWaterMark: 1,
      write(chunk, _encoding, callback) {
        frames.push(String(chunk));
        setImmediate(callback);
      },
    });
    const { session } = startSession({}, stdin);
    try {
      expect(session.send("中文🙂", { clientMessageId: "queued-1" })).toBe(
        true,
      );
      expect(stdin.writableNeedDrain).toBe(true);
      await flush();
      expect(frames.map((frame) => JSON.parse(frame))).toEqual([
        { type: "user", text: "中文🙂", client_message_id: "queued-1" },
      ]);
    } finally {
      stdin.destroy();
    }
  });

  it("surfaces a broken input pipe, blocks further sends and drains the final result", async () => {
    const { session, child, push, writtenEvents } = startSession();
    const errors = vi.fn();
    session.on("error", errors);
    const result = session.nextResult();
    expect(session.send("first", { clientMessageId: "in-flight" })).toBe(true);
    const failure = Object.assign(new Error("broken input pipe"), {
      code: "EPIPE",
    });
    expect(() => child.stdin.emit("error", failure)).not.toThrow();
    expect(errors).toHaveBeenCalledWith(failure);
    expect(session.send("must not be queued")).toBe(false);
    child.emit("exit", 1);
    push({ type: "result", subtype: "success", is_error: false });
    child.emit("close", 1);
    await expect(result).resolves.toEqual(
      expect.objectContaining({ subtype: "success" }),
    );
    expect(writtenEvents()).toEqual([
      { type: "user", text: "first", client_message_id: "in-flight" },
    ]);
  });

  it("refuses new input after process exit while stdout is still draining", () => {
    const { session, child, writtenEvents } = startSession();
    child.emit("exit", 0);
    expect(session.send("too late")).toBe(false);
    expect(writtenEvents()).toEqual([]);
  });

  it("keeps direct boolean approval responses on the N-1 wire", () => {
    const { session, writtenEvents } = startSession();
    session.respondApproval("appr-legacy", true);
    expect(writtenEvents()).toEqual([
      { type: "approval", id: "appr-legacy", approve: true },
    ]);
  });

  it("preserves an opt-in durable input ID and rejects invalid IDs before writing", () => {
    const { session, writtenEvents } = startSession();
    session.send("question", { clientMessageId: "client-1" });
    expect(session.send("invalid", { clientMessageId: "../bad" })).toBe(false);
    expect(writtenEvents()).toEqual([
      { type: "user", text: "question", client_message_id: "client-1" },
    ]);
  });

  it("auto-answers approval requests via the callback", async () => {
    const onApproval = vi.fn(async () => true);
    const { session, push, writtenEvents } = startSession({ onApproval });
    const seen = vi.fn();
    session.on("approval_request", seen);
    push({
      type: "approval_request",
      id: "appr-1",
      tool: "shell",
      command: "npm test",
      risk: "medium",
      rule: null,
      reason: null,
      binding: "sha256:bound-approval",
    });
    await flush();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(onApproval).toHaveBeenCalledWith(
      expect.objectContaining({ id: "appr-1", tool: "shell" }),
    );
    expect(writtenEvents()).toEqual([
      {
        type: "approval",
        id: "appr-1",
        decision: { kind: "acceptOnce" },
        approve: true,
        binding: "sha256:bound-approval",
      },
    ]);
  });

  it("preserves a canonical scoped approval decision", async () => {
    const decision = {
      kind: "acceptForTurn" as const,
      permissions: [{ capability: "tool:run_shell", scope: "npm test" }],
    };
    const { push, writtenEvents } = startSession({
      onApproval: async () => decision,
    });
    push({
      type: "approval_request",
      id: "appr-scoped",
      tool: "run_shell",
      command: "npm test",
      risk: "medium",
      rule: null,
      reason: null,
      binding: "sha256:scoped",
    });
    await flush();
    expect(writtenEvents()).toEqual([
      {
        type: "approval",
        id: "appr-scoped",
        decision,
        approve: true,
        binding: "sha256:scoped",
      },
    ]);
  });

  it("fails closed when a JavaScript callback returns an invalid decision", async () => {
    const { push, writtenEvents } = startSession({
      onApproval: (() => ({ kind: "allowEverything" })) as never,
    });
    push({
      type: "approval_request",
      id: "appr-invalid",
      tool: "run_shell",
      command: "npm test",
      risk: "medium",
      rule: null,
      reason: null,
      binding: "sha256:invalid",
    });
    await flush();
    expect(writtenEvents()).toEqual([
      {
        type: "approval",
        id: "appr-invalid",
        decision: {
          kind: "decline",
          reason: "Invalid approval callback decision",
        },
        approve: false,
        binding: "sha256:invalid",
      },
    ]);
  });

  it("fails closed (deny) when the approval callback throws", async () => {
    const onApproval = vi.fn(async () => {
      throw new Error("ui crashed");
    });
    const { push, writtenEvents } = startSession({ onApproval });
    push({
      type: "approval_request",
      id: "appr-2",
      tool: null,
      command: null,
      risk: null,
      rule: null,
      reason: null,
    });
    await flush();
    expect(writtenEvents()).toEqual([
      {
        type: "approval",
        id: "appr-2",
        decision: { kind: "decline", reason: "Approval callback failed" },
        approve: false,
      },
    ]);
  });

  it("auto-answers question requests; a thrown callback cancels with null", async () => {
    const onQuestion = vi.fn(async () => "option-a");
    const first = startSession({ onQuestion });
    const binding = {
      backgroundAgentId: null,
      sessionId: "session-1",
      turnId: "turn-1",
      toolUseId: "tool-1",
      sequence: 1,
    };
    first.push({
      type: "question_request",
      id: "q-1",
      question: "pick",
      binding,
    });
    await flush();
    expect(first.writtenEvents()).toEqual([
      { type: "answer", id: "q-1", answer: "option-a", binding },
    ]);

    const second = startSession({
      onQuestion: async () => {
        throw new Error("nope");
      },
    });
    second.push({ type: "question_request", id: "q-2", question: "pick" });
    await flush();
    expect(second.writtenEvents()).toEqual([
      { type: "answer", id: "q-2", answer: null },
    ]);
  });

  it("routes MCP elicitation questions to the typed callback", async () => {
    const onElicitation = vi.fn(async () => ({
      action: "accept" as const,
      content: { approved: true },
    }));
    const { session, push, writtenEvents } = startSession({ onElicitation });
    const seen = vi.fn();
    session.on("elicitation_request", seen);
    push({
      type: "question_request",
      id: "mcp-1",
      question: "Confirm MCP action",
      metadata: {
        kind: "mcp_elicitation",
        server: "demo",
        requestedSchema: { type: "object" },
      },
    });
    await flush();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(onElicitation).toHaveBeenCalledWith(
      expect.objectContaining({ id: "mcp-1" }),
    );
    expect(writtenEvents()).toEqual([
      { type: "answer", id: "mcp-1", answer: { approved: true } },
    ]);
  });

  it("surfaces headless defer and URL completion as typed events", async () => {
    const { session, push } = startSession();
    const deferred = vi.fn();
    const completed = vi.fn();
    session.on("elicitation_deferred", deferred);
    session.on("elicitation_complete", completed);

    push({
      type: "elicitation_deferred",
      server: "demo",
      request_id: "r-1",
      mode: "url",
      message: "Authorize",
      elicitation_id: "flow-1",
      url: "https://example.com/setup",
      url_host: "example.com",
      reason: "no_interactive_host",
      wire_action: "decline",
    });
    push({
      type: "elicitation_complete",
      server: "demo",
      elicitation_id: "flow-1",
    });
    await flush();

    expect(deferred).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "url", elicitation_id: "flow-1" }),
    );
    expect(completed).toHaveBeenCalledWith(
      expect.objectContaining({ elicitation_id: "flow-1" }),
    );
  });

  it("nextResult resolves on result and rejects on exit", async () => {
    const { session, push } = startSession();
    const pending = session.nextResult();
    push({ type: "result", subtype: "success", is_error: false });
    await expect(pending).resolves.toEqual(
      expect.objectContaining({ subtype: "success" }),
    );

    const again = startSession();
    const rejected = again.session.nextResult();
    again.child.emit("exit", 1);
    again.child.emit("close", 1);
    await expect(rejected).rejects.toThrow("agent exited");
  });

  it("emits stderr chunks and a single exit event", async () => {
    const { session, child } = startSession();
    const stderr = vi.fn();
    const exit = vi.fn();
    session.on("stderr", stderr);
    session.on("exit", exit);
    child.stderr.emit("data", Buffer.from("trace line\n", "utf8"));
    child.emit("exit", 0);
    child.emit("close", 0);
    child.emit("close", 0);
    await flush();
    expect(stderr).toHaveBeenCalledWith("trace line\n");
    expect(exit).toHaveBeenCalledTimes(1);
    expect(session.running).toBe(false);
  });

  it("ignores unknown and non-protocol messages without breaking the pump", async () => {
    const { session, push } = startSession();
    const events = vi.fn();
    session.on("event", events);
    push({ type: "future_event", data: 1 });
    push({ noType: true });
    push({ type: "tool_result", tool: "x", is_error: false });
    await flush();
    expect(events).toHaveBeenCalledTimes(2); // future_event + tool_result
  });
});

describe("durable protocol outcomes", () => {
  const init = {
    type: "system",
    subtype: "init",
    session_id: "s",
    model: "test",
  };
  const done = { type: "result", subtype: "success", is_error: false };
  it.each([true, false])(
    "only CLI verdicts settle approvals (approved=%s)",
    async (approved) => {
      const runtime = new TaskRuntimeStore();
      const { session, push } = startSession({ runtime, taskId: "approval" });
      push(init);
      push({ type: "approval_request", id: "p", tool: "example", args: {} });
      session.write({ type: "approval", id: "p", approve: true });
      await session.flushRuntime();
      const events = async () => (await runtime.getTask("approval"))!.events;
      expect((await events()).map((e) => e.type)).toContain("approval.sent");
      expect(
        (await events()).filter((e) => e.type === "approval.resolved"),
      ).toHaveLength(0);
      for (const verdict of [approved, !approved])
        push({
          type: "approval_resolved",
          id: "p",
          approved: verdict,
          via: verdict ? "user" : "timeout",
        });
      await session.flushRuntime();
      expect(
        (await events())
          .filter((e) => e.type === "approval.resolved")
          .map((e) => e.payload),
      ).toEqual([
        expect.objectContaining({
          approvalId: "p",
          approved,
          via: approved ? "user" : "timeout",
        }),
      ]);
    },
  );
  it.each([true, false])(
    "scopes reused tool IDs to a run (trace=%s)",
    async (traced) => {
      const runtime = new TaskRuntimeStore();
      for (const tool of ["read_file", "list_dir"]) {
        const { session, push } = startSession({
          runtime,
          taskId: "restart",
          resume: "s",
        });
        const meta = traced ? { trace_id: tool } : {};
        push({ ...init, ...meta });
        session.send("go");
        for (let i = 0; i < 2; i++) {
          push({ type: "tool_use", id: "tu-1", tool, ...meta });
          push({
            type: "tool_result",
            id: "tu-1",
            tool,
            is_error: false,
            ...meta,
          });
        }
        push(done);
        await session.flushRuntime();
      }
      const r = (await runtime.getTask("restart"))!;
      expect(r.evidence.tools.map((t) => t.name)).toEqual([
        "read_file",
        "list_dir",
      ]);
      expect(r.events.filter((e) => e.type === "tool.requested")).toHaveLength(
        2,
      );
    },
  );
  it("retains the original outcome on duplicate and unknown receipt instead of re-executing", async () => {
    const runtime = new TaskRuntimeStore();
    const a = startSession({ runtime, taskId: "retry" });
    a.push(init);
    a.session.send("text", { clientMessageId: "m" });
    a.push(done);
    await a.session.flushRuntime();
    const b = startSession({ runtime, taskId: "retry", resume: "s" });
    b.push(init);
    for (const id of ["m", "unknown"]) {
      b.session.send("text", { clientMessageId: id });
      if (id === "m")
        b.push({
          type: "system",
          subtype: "input_accepted",
          session_id: "s",
          client_message_id: id,
          receipt: {
            sessionId: "s",
            clientMessageId: id,
            duplicate: true,
            eventHash: "a".repeat(64),
            inputDigest: "b".repeat(64),
          },
        });
      b.push(
        id === "m"
          ? {
              type: "result",
              subtype: "input_already_accepted",
              is_error: false,
              execution_status: "not-reexecuted",
              client_message_id: id,
            }
          : {
              type: "result",
              subtype: "error_input_receipt",
              acceptance: "unknown",
              is_error: true,
              client_message_id: id,
            },
      );
    }
    await b.session.flushRuntime();
    const r = (await runtime.getTask("retry"))!;
    expect(r.state).toBe("completed");
    expect(r.events.map((e) => e.type)).toEqual(
      expect.arrayContaining([
        "input.accepted",
        "input.duplicate",
        "input.unknown",
      ]),
    );
    expect(
      r.events.filter((e) => e.type.startsWith("task.")).map((e) => e.type),
    ).toEqual(["task.created", "task.completed"]);
  });
  it("keeps cancellation after a late success and ignores a foreign verdict", async () => {
    const runtime = new TaskRuntimeStore();
    const { session, push } = startSession({ runtime, taskId: "cancel" });
    push(init);
    session.send("go");
    push({ type: "approval_request", id: "p", tool: "test", args: {} });
    session.write({ type: "approval", id: "p", approve: true });
    push({
      type: "approval_resolved",
      session_id: "foreign",
      approved: true,
      id: "p",
    });
    push({ ...done, subtype: "interrupted", seq: 20 });
    push({
      ...done,
      seq: 21,
      usage_scope: "delta",
      usage: { input_tokens: 5 },
    });
    await session.flushRuntime();
    const r = (await runtime.getTask("cancel"))!;
    expect(r.state).toBe("cancelled");
    expect(r.events.map((e) => e.type)).not.toContain("approval.resolved");
    expect(r.evidence.totalUsage).toBeUndefined();
  });
  it.each(["before", "after", "unknown"])(
    "keeps disconnected input pending (%s receipt)",
    async (stage) => {
      const runtime = new TaskRuntimeStore();
      const { session, push, child } = startSession({
        runtime,
        taskId: "pending",
      });
      push(init);
      session.send("private", { clientMessageId: "m" });
      if (stage === "after")
        push({
          type: "system",
          subtype: "input_accepted",
          session_id: "s",
          client_message_id: "m",
          receipt: {
            sessionId: "s",
            clientMessageId: "m",
            eventHash: "a".repeat(64),
            inputDigest: "b".repeat(64),
            duplicate: false,
          },
        });
      if (stage === "unknown")
        push({
          type: "result",
          subtype: "error_input_receipt",
          acceptance: "unknown",
          client_message_id: "m",
          is_error: true,
        });
      child.emit("close", stage === "unknown" ? 1 : 0);
      await session.flushRuntime();
      const r = (await runtime.getTask("pending"))!;
      expect(r.state).toBe("paused");
      expect(
        r.events.filter((e) => e.type.startsWith("input.")).map((e) => e.type),
      ).toEqual([
        "input.sent",
        ...(stage === "before"
          ? []
          : [stage === "after" ? "input.accepted" : "input.unknown"]),
      ]);
      expect(JSON.stringify(r)).not.toContain("private");
    },
  );
  it("omits absent usage and deduplicates sequenced turn deltas", async () => {
    const runtime = new TaskRuntimeStore();
    const { session, push } = startSession({ runtime, taskId: "usage" });
    push(init);
    for (const seq of [1, 1, 2]) {
      session.send("next");
      push({
        ...done,
        seq,
        trace_id: "run",
        usage_scope: "delta",
        usage: { input_tokens: seq, output_tokens: 3 },
      });
    }
    await session.flushRuntime();
    const r = (await runtime.getTask("usage"))!;
    expect(r.evidence.usage).toEqual({ inputTokens: 2, outputTokens: 3 });
    expect(r.evidence.totalUsage).toEqual({ inputTokens: 3, outputTokens: 6 });
    expect(r.events.filter((e) => e.type === "model.usage")).toHaveLength(2);
  });
});
