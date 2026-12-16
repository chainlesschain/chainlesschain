import { runAgentHeadless } from "../helpers/test-model-egress.js";
/**
 * Unit tests for the streaming-input headless runner (--input-format stream-json).
 * The agent loop, bootstrap, approval gate, and stdin are all injected, so the
 * multi-turn orchestration is tested without a real model, DB, or pipe.
 */

import { describe, it, expect, vi } from "vitest";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import {
  parseInputEvent,
  readJsonLines,
  runAgentHeadlessStream,
} from "../../src/runtime/headless-stream.js";
import { TurnBindingLog } from "../../src/lib/turn-binding.js";
import { TURN_BINDING_EVENT } from "../../src/lib/turn-binding-store.js";
import { currentHostHooksV2WorkspaceRoot } from "../../src/lib/hooks-v2-workspace-context.js";
import { HostResourceBudget } from "../../src/lib/host-resource-budget.js";
import { createPermissionRulesProvider } from "../../src/lib/permission-authority.js";
import { PlanModeManager } from "../../src/lib/plan-mode.js";
import { prepareCanonicalProviderContext } from "../../src/lib/context-memory-kernel/provider-context.js";
import { SideEffectLedger } from "../../src/lib/side-effect-ledger.js";
import { verifyAgentTerminal } from "../../src/lib/eval/stream-terminal.js";
import {
  inputSubmissionDigest,
  appendSessionInputWithReceipt,
  readSessionInputReceipt,
} from "../../src/lib/session-input-receipt.js";
import { settledSkillInvocationReceipt } from "../helpers/skill-invocation-receipt.js";
import {
  withModelInputDiagnostics,
  recordLogicalModelInput,
  recordModelInputBody,
} from "../../src/lib/model-input-diagnostics.js";

function verifiedResume(messages, sessionId) {
  return {
    snapshot: {
      schema: "chainlesschain.session-host-snapshot/v1",
      schemaVersion: 1,
      sessionId,
      verified: true,
      revision: `sha256:${"a".repeat(64)}`,
    },
    messages,
    recovery: {
      sessionId,
      records: [],
      unsettled: [],
      incidents: [],
      adjudications: [],
      replayDenied: [],
      verified: true,
      headHash: "b".repeat(64),
      recoveryDigest: `sha256:${"c".repeat(64)}`,
      remediation: null,
    },
  };
}

describe("parseInputEvent", () => {
  it("returns null for blank lines", () => {
    expect(parseInputEvent("")).toBeNull();
    expect(parseInputEvent("   ")).toBeNull();
  });

  it("flags invalid JSON", () => {
    const r = parseInputEvent("{not json");
    expect(r.error).toMatch(/invalid JSON/);
  });

  it("parses {type:user, message:{content:'..'}}", () => {
    expect(
      parseInputEvent('{"type":"user","message":{"content":"hi"}}'),
    ).toEqual({
      text: "hi",
    });
  });

  it("parses content blocks array", () => {
    const line =
      '{"type":"user","message":{"content":[{"type":"text","text":"a"},{"type":"text","text":"b"}]}}';
    expect(parseInputEvent(line)).toEqual({ text: "ab" });
  });

  it("parses shorthand {text} and {prompt} and {role,content}", () => {
    expect(parseInputEvent('{"text":"x"}')).toEqual({ text: "x" });
    expect(parseInputEvent('{"prompt":"y"}')).toEqual({ text: "y" });
    expect(parseInputEvent('{"role":"user","content":"z"}')).toEqual({
      text: "z",
    });
  });

  it("returns null when content is empty/whitespace", () => {
    expect(parseInputEvent('{"text":"   "}')).toBeNull();
  });

  it("validates client IDs on text and image-only inputs", () => {
    expect(
      parseInputEvent(
        JSON.stringify({ text: "hi", client_message_id: "client-1" }),
      ),
    ).toMatchObject({ clientMessageId: "client-1" });
    expect(
      parseInputEvent(
        JSON.stringify({
          images: ["/tmp/image.png"],
          client_message_id: "image_1",
        }),
      ),
    ).toMatchObject({ clientMessageId: "image_1", images: ["/tmp/image.png"] });
    for (const id of [null, 1, "", "../bad", "x".repeat(81)]) {
      expect(
        parseInputEvent(JSON.stringify({ text: "hi", client_message_id: id }))
          .error,
      ).toMatch(/client_message_id/);
    }
  });
});

describe("readJsonLines", () => {
  async function* src(...chunks) {
    for (const c of chunks) yield c;
  }
  it("splits a single chunk on newlines", async () => {
    const out = [];
    for await (const l of readJsonLines(src("a\nb\nc\n"))) out.push(l);
    expect(out).toEqual(["a", "b", "c"]);
  });
  it("reassembles lines spanning chunk boundaries", async () => {
    const out = [];
    for await (const l of readJsonLines(src("he", "llo\nwor", "ld\n")))
      out.push(l);
    expect(out).toEqual(["hello", "world"]);
  });
  it("flushes a trailing line with no final newline", async () => {
    const out = [];
    for await (const l of readJsonLines(src("a\nb"))) out.push(l);
    expect(out).toEqual(["a", "b"]);
  });
  it("reassembles a multi-byte UTF-8 char split across Buffer chunks (no mojibake)", async () => {
    // process.stdin yields Buffers; a 3-byte Chinese char split at a chunk
    // boundary must not corrupt into U+FFFD. `你` = bytes 9..11 of this line;
    // cut=10 splits it mid-character.
    const line = Buffer.from('{"text":"你好"}\n', "utf-8");
    const a = line.subarray(0, 10);
    const b = line.subarray(10);
    const out = [];
    for await (const l of readJsonLines(src(a, b))) out.push(l);
    expect(out).toEqual(['{"text":"你好"}']);
  });

  it("caps an over-long unterminated line instead of buffering it without bound", async () => {
    // A producer that streams a huge line with no newline must NOT accumulate
    // the whole thing in memory (OOM). With a tiny cap, the monster line is
    // truncated to a short head (surfaced as an invalid-JSON error by the
    // caller), not the full multi-chunk payload.
    const huge = "x".repeat(50);
    const out = [];
    for await (const l of readJsonLines(src(huge, huge, huge), {
      maxLineLength: 10,
    })) {
      out.push(l);
    }
    // Only the 200-char head is ever materialized (here ≤ the 150 chars sent).
    expect(out).toHaveLength(1);
    expect(out[0].length).toBeLessThanOrEqual(200);
    expect(out[0]).toMatch(/^x+$/);
  });

  it("resyncs to the next well-formed line after an over-long line is dropped", async () => {
    // First chunk is an UNTERMINATED monster line → triggers overflow + head
    // emission. The newline that ends it (plus the next clean line) arrive in a
    // later chunk: the overflow tail is discarded up to that newline and the
    // follow-up line is parsed normally — the stream is not permanently wedged.
    const out = [];
    for await (const l of readJsonLines(
      src("x".repeat(50), 'tail-of-monster\n{"text":"ok"}\n'),
      { maxLineLength: 10 },
    )) {
      out.push(l);
    }
    // head of the monster line, then the clean follow-up line (its discarded
    // tail "tail-of-monster" never surfaces).
    expect(out).toHaveLength(2);
    expect(out[0]).toMatch(/^x+$/);
    expect(out[1]).toBe('{"text":"ok"}');
  });

  it("does not emit a dangling over-long line when the stream ends mid-overflow", async () => {
    const out = [];
    for await (const l of readJsonLines(src("x".repeat(50)), {
      maxLineLength: 10,
    })) {
      out.push(l);
    }
    // The 200-char head is emitted once; no second (final-flush) emission of the
    // unterminated remainder.
    expect(out).toHaveLength(1);
  });

  it("honors CC_MAX_INPUT_LINE_BYTES env when no explicit cap is given", async () => {
    const prev = process.env.CC_MAX_INPUT_LINE_BYTES;
    process.env.CC_MAX_INPUT_LINE_BYTES = "10";
    try {
      const out = [];
      for await (const l of readJsonLines(src("y".repeat(40)))) out.push(l);
      expect(out).toHaveLength(1);
      expect(out[0].length).toBeLessThanOrEqual(200);
    } finally {
      if (prev === undefined) delete process.env.CC_MAX_INPUT_LINE_BYTES;
      else process.env.CC_MAX_INPUT_LINE_BYTES = prev;
    }
  });
});

describe("runAgentHeadlessStream", () => {
  const baseDeps = (over = {}) => {
    const lines = [];
    return {
      bootstrap: async () => ({ db: null }),
      getApprovalGate: async () => null,
      writeOut: (s) => lines.push(s),
      writeErr: () => {},
      _lines: lines,
      ...over,
    };
  };

  async function* input(...jsonObjs) {
    yield jsonObjs.map((o) => JSON.stringify(o)).join("\n") + "\n";
  }

  it("validates images before prompt hooks and cancels during a hook without leaking the attachment to the next turn", async () => {
    const { PNG_BYTES } = await import("../helpers/image-file-fixtures.js");
    const cwd = mkdtempSync(path.join(tmpdir(), "cc-stream-attachments-"));
    const image = path.join(cwd, "private-file.png");
    const invalid = path.join(cwd, "invalid.png");
    const stream = new PassThrough();
    const hooks = (await import("../../src/lib/hooks-v2-runtime.js")).default;
    const actual = hooks.executeHooks.bind(hooks);
    const seen = [],
      model = [];
    const spy = vi
      .spyOn(hooks, "executeHooks")
      .mockImplementation(async (event, context, ...rest) => {
        if (event !== "UserPromptSubmit")
          return actual(event, context, ...rest);
        seen.push(context);
        if (context.prompt === "cancel") {
          stream.end('{"type":"interrupt"}\n{"text":"plain"}\n');
          await new Promise((resolve) => setImmediate(resolve));
        }
        return { blocked: false, decision: "continue", results: [] };
      });
    try {
      writeFileSync(image, PNG_BYTES);
      writeFileSync(invalid, "not an image");
      const deps = baseDeps({
        input: stream,
        agentLoop: async function* (history) {
          model.push(history.at(-1).content);
          yield { type: "response-complete", content: "ok" };
          yield { type: "run-ended", reason: "complete" };
        },
      });
      stream.write(
        JSON.stringify({ text: "invalid", images: [invalid] }) + "\n",
      );
      stream.write(JSON.stringify({ text: "cancel", images: [image] }) + "\n");
      await runAgentHeadlessStream(
        {
          cwd,
          persist: false,
          settingsHooks: {},
          useRegisteredMcp: false,
          expandFileRefs: false,
        },
        deps,
      );
      expect(seen.map((c) => c.prompt)).toEqual(["cancel", "plain"]);
      expect(seen[0].attachments).toEqual([
        { mediaType: "image/png", sizeBytes: PNG_BYTES.length },
      ]);
      expect(JSON.stringify(seen)).not.toContain("private-file.png");
      expect(JSON.stringify(seen)).not.toContain(PNG_BYTES.toString("base64"));
      expect(seen[1]).not.toHaveProperty("attachments");
      expect(model).toEqual(["plain"]);
      expect(deps._lines.join("")).toContain("image attach failed");
      expect(deps._lines.join("")).toContain('"interrupted":true');
    } finally {
      stream.destroy();
      spy.mockRestore();
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("reports unverifiable delivery on the declared IDE turn without carrying the request to later turns", async () => {
    const cwd = mkdtempSync(path.join(tmpdir(), "cc-stream-delivery-"));
    try {
      writeFileSync(path.join(cwd, "candidate.js"), "placeholder");
      const deps = baseDeps({
        input: input(
          { text: "Change candidate.js" },
          { text: "Follow-up question" },
        ),
        agentLoop: async function* () {
          yield { type: "response-complete", content: "The file was changed." };
          yield { type: "run-ended", reason: "complete" };
        },
      });
      const run = await runAgentHeadlessStream(
        {
          cwd,
          persist: false,
          expandFileRefs: false,
          useRegisteredMcp: false,
          deliveryPaths: ["candidate.js"],
        },
        deps,
      );
      const results = deps._lines
        .map(JSON.parse)
        .filter((event) => event.type === "result");
      expect(run.exitCode).toBe(1);
      expect(results[0]).toMatchObject({
        is_error: true,
        code: "CC_DELIVERABLE_UNVERIFIED",
        delivery: {
          turn_id: expect.stringMatching(/^tr-.+:1$/),
          checks: "not_verified",
          files: [{ path: "candidate.js", status: "unchanged" }],
        },
      });
      expect(results[1]).toMatchObject({ is_error: false, subtype: "success" });
      expect(results[1]).not.toHaveProperty("delivery");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("retains the output cap for every queued IDE input turn", async () => {
    const caps = [];
    const deps = baseDeps({
      input: input({ text: "first" }, { text: "second" }),
      agentLoop: async function* (_messages, options) {
        caps.push(options.maxOutputTokens);
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      },
    });
    const result = await runAgentHeadlessStream(
      {
        persist: false,
        expandFileRefs: false,
        useRegisteredMcp: false,
        maxOutputTokens: 1024,
      },
      deps,
    );
    expect(result.exitCode).toBe(0);
    expect(caps).toEqual([1024, 1024]);
  });

  it("persists logical and physical input diagnostics for every IDE stream turn", async () => {
    const writes = [];
    const observed = [];
    const physicalBodies = [];
    const deps = baseDeps({
      input: input({ text: "first" }, { text: "second" }),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: () => {},
      appendAssistantMessage: () => {},
      appendEvent: (id, type, data) => {
        writes.push({ id, type, data });
      },
      readEvents: () => [],
      loadSideEffectLedger: () => null,
      agentLoop: async function* (messages, options) {
        const body = JSON.stringify({ messages, max_tokens: 37 });
        await withModelInputDiagnostics(options, async () => {
          await recordLogicalModelInput({ messages, tools: [] });
          await recordModelInputBody(body, "fetch-body");
          physicalBodies.push(body);
        });
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      },
    });
    const result = await runAgentHeadlessStream(
      {
        sessionId: "stream-model-inputs",
        expandFileRefs: false,
        useRegisteredMcp: false,
        onModelInputDiagnostic: (e) => observed.push(e),
      },
      deps,
    );
    expect(result.exitCode).toBe(0);
    const diagnostics = writes.filter(
      (x) => x.type === "model_input_diagnostic",
    );
    expect(diagnostics).toHaveLength(4);
    expect(diagnostics.map((x) => x.data.phase)).toEqual([
      "logical-input",
      "body-prepared",
      "logical-input",
      "body-prepared",
    ]);
    expect(observed).toEqual(diagnostics.map((x) => x.data));
    expect(new Set(observed.map((x) => x.requestId)).size).toBe(2);
    const { createHash } = await import("node:crypto");
    expect(
      observed
        .filter((x) => x.phase === "body-prepared")
        .map((x) => x.bodyDigest),
    ).toEqual(
      physicalBodies.map((b) => createHash("sha256").update(b).digest("hex")),
    );
    expect(diagnostics.every((x) => x.id === "stream-model-inputs")).toBe(true);
    expect(JSON.stringify(observed)).not.toContain('"content":"first"');
  });

  it("keeps anonymous diagnostics caller-owned without durable writes", async () => {
    const observer = vi.fn();
    const appendEvent = vi.fn();
    const deps = baseDeps({
      input: input({ text: "anonymous" }),
      appendEvent,
      agentLoop: async function* (messages, options) {
        expect(options.onModelInputDiagnostic).toBe(observer);
        await withModelInputDiagnostics(options, () =>
          recordLogicalModelInput({ messages, tools: [] }),
        );
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      },
    });
    const result = await runAgentHeadlessStream(
      {
        persist: false,
        expandFileRefs: false,
        useRegisteredMcp: false,
        onModelInputDiagnostic: observer,
      },
      deps,
    );
    expect(result.exitCode).toBe(0);
    expect(observer).toHaveBeenCalledTimes(1);
    expect(appendEvent).not.toHaveBeenCalled();
  });

  it.each(["throw", "reject"])(
    "blocks physical dispatch after diagnostic persistence %s",
    async (failure) => {
      const dispatched = vi.fn();
      const deps = baseDeps({
        input: input({ text: "first" }, { text: "second" }),
        sessionExists: () => false,
        startSession: () => {},
        appendUserMessage: () => {},
        appendAssistantMessage: () => {},
        appendEvent: (_id, type) => {
          if (type === "model_input_diagnostic") {
            if (failure === "reject") return false;
            throw new Error("private-diagnostic-path");
          }
        },
        readEvents: () => [],
        loadSideEffectLedger: () => null,
        agentLoop: async function* (messages, options) {
          await withModelInputDiagnostics(options, async () => {
            await recordLogicalModelInput({ messages, tools: [] });
            dispatched();
          });
          yield { type: "response-complete", content: "must not happen" };
        },
      });
      const result = await runAgentHeadlessStream(
        {
          sessionId: "stream-diagnostic-failure",
          expandFileRefs: false,
          useRegisteredMcp: false,
        },
        deps,
      );
      expect(result.exitCode).toBe(1);
      expect(result.turns).toBe(1);
      expect(dispatched).not.toHaveBeenCalled();
      const output = deps._lines.join("");
      expect(output).toContain("CC_RUNTIME_LEDGER_PERSISTENCE_FAILED");
      expect(output).not.toContain("private-diagnostic-path");
    },
  );

  it("preserves stream-input failure and adds only safe transport details", async () => {
    // This scenario intentionally fails before a generator can emit an event.
    // eslint-disable-next-line require-yield
    const agentLoop = vi.fn(async function* () {
      const failure = new TypeError("fetch failed", {
        cause: Object.assign(new Error("private endpoint"), {
          code: "ECONNREFUSED",
        }),
      });
      failure.code = "UNRECOGNIZED_PRIVATE_PROVIDER_CODE";
      throw failure;
    });
    const deps = baseDeps({ input: input({ text: "go" }), agentLoop });
    const outcome = await runAgentHeadlessStream(
      { expandFileRefs: false, useRegisteredMcp: false },
      deps,
    );
    expect(outcome).toEqual({ exitCode: 1, turns: 1 });
    expect(agentLoop).toHaveBeenCalledTimes(1);
    const rows = parseEmitted(deps._lines);
    const terminal = rows.find((row) => row.type === "result" && row.is_error);
    expect(terminal).toMatchObject({
      subtype: "error",
      error: "fetch failed",
      turn: 1,
      session_id: rows.find((row) => row.subtype === "init").session_id,
      error_details: {
        kind: "transport",
        name: "TypeError",
        causeCode: "ECONNREFUSED",
      },
    });
    expect(terminal).not.toHaveProperty("code");
    expect(JSON.stringify(terminal)).not.toContain("private endpoint");
  });

  it("binds a failed IDE delivery to its session without masking exhausted requests as a trailing event", async () => {
    const code = "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED";
    const deps = baseDeps({
      input: input({ text: "Save the draft." }),
      agentLoop: async function* () {
        yield {
          type: "native-delivery-recovery",
          kind: "physical-budget-exhausted",
          remainingPhysicalRequests: 0,
          reason: "delivery-unverified",
        };
        throw Object.assign(new Error("Delivery incomplete."), { code });
      },
    });
    const run = await runAgentHeadlessStream(
      { persist: false, expandFileRefs: false, useRegisteredMcp: false },
      deps,
    );
    expect(run).toMatchObject({ exitCode: 1, turns: 1 });
    const rows = parseEmitted(deps._lines);
    const init = rows.find((row) => row.subtype === "init");
    expect(rows).toContainEqual(
      expect.objectContaining({
        type: "native_delivery_recovery",
        kind: "physical-budget-exhausted",
        reason: "delivery-unverified",
      }),
    );
    expect(rows.at(-2)).toMatchObject({
      type: "result",
      subtype: "error",
      is_error: true,
      code,
      error: "Delivery incomplete.",
      session_id: init.session_id,
    });
    expect(rows.at(-1)).toMatchObject({
      type: "system",
      subtype: "end",
      session_id: init.session_id,
    });
    expect(
      verifyAgentTerminal(deps._lines.join(""), { allowSessionEnd: true }),
    ).toMatchObject({
      terminalVerified: false,
      failureCodes: ["result-is-error"],
    });
  });

  it.each(["json", "stream-json", "IDE stream"])(
    "preserves the repeated-read stop code in %s output",
    async (format) => {
      const code = "CC_AGENT_REPEATED_FILE_READ";
      const deps = baseDeps({
        input: input({ text: "write a candidate test" }),
        resolveAgentMcp: async () => null,
        agentLoop: async function* () {
          yield { type: "run-started", runId: "read-stall" };
          throw Object.assign(
            new Error("Repeated file reads made no progress."),
            { code },
          );
        },
      });
      const options = {
        persist: false,
        hermeticExecution: true,
        expandFileRefs: false,
        useRegisteredMcp: false,
      };
      const outcome =
        format === "IDE stream"
          ? await runAgentHeadlessStream(options, deps)
          : await runAgentHeadless(
              {
                ...options,
                prompt: "write a candidate test",
                outputFormat: format,
              },
              deps,
            );
      expect(outcome.exitCode).toBe(1);
      const result = parseEmitted(deps._lines).find(
        (row) => row.type === "result",
      );
      expect(result).toMatchObject({ subtype: "error", is_error: true, code });
      expect(result).not.toHaveProperty("failure");
    },
  );

  it("carries the operator window through IDE stream input into the planner", async () => {
    const cwd = mkdtempSync(path.join(tmpdir(), "cc-stream-window-"));
    let prepared;
    const deps = baseDeps({
      input: input({ text: "hello" }),
      agentLoop: async function* (_messages, options) {
        prepared = await prepareCanonicalProviderContext(
          [{ role: "user", content: "hello" }],
          {
            ...options,
            cwd,
            maxOutputTokens: 8192,
            contextMemoryFilePath: path.join(cwd, "kernel.json"),
            contextMemoryEnv: {
              CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
            },
            contextMemorySelectedToolNames: [],
          },
        );
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      },
    });
    try {
      const result = await runAgentHeadlessStream(
        {
          cwd,
          persist: false,
          expandFileRefs: false,
          useRegisteredMcp: false,
          provider: "openai",
          model: "gpt-6.1-sol",
          contextMemoryModelWindowTokens: 32768,
        },
        deps,
      );
      expect(result.exitCode).toBe(0);
      expect(prepared.modelCapabilities.contextWindowTokens).toBe(32768);
      expect(prepared.plan.inputBudget).toBe(22938);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("seeds initial rules from the injected branded permission provider", async () => {
    let captured;
    const provider = createPermissionRulesProvider({
      env: {},
      baseRules: { allow: [], ask: [], deny: ["Bash"] },
    });
    const deps = baseDeps({
      input: input({ text: "inspect" }),
      agentLoop: async function* (_messages, options) {
        captured = options;
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      },
    });
    await runAgentHeadlessStream(
      {
        permissionRulesProvider: provider,
        reviewChanges: true,
        expandFileRefs: false,
        useRegisteredMcp: false,
      },
      deps,
    );
    expect(captured.permissionRules.deny).toContain("Bash");
    expect(captured.permissionRulesProvider).toBe(provider);
    expect(captured.reviewChanges).toBe(true);
  });

  const parseEmitted = (lines) =>
    lines
      .join("")
      .trimEnd()
      .split("\n")
      .map((l) => JSON.parse(l));

  function receiptDeps(over = {}) {
    const receipts = new Map();
    const deps = baseDeps({
      input: input({ text: "go", client_message_id: "client-1" }),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: vi.fn(),
      appendAssistantMessage: () => {},
      appendEvent: () => {},
      readEvents: () => [],
      loadSideEffectLedger: () => null,
      readInputReceipt: vi.fn((_sessionId, id) => ({
        accepted: receipts.has(id),
        receipt: receipts.get(id) || null,
      })),
      appendInputWithReceipt: vi.fn(
        (sessionId, _content, clientMessageId, submission) => {
          const receipt = {
            sessionId,
            clientMessageId,
            inputDigest: inputSubmissionDigest(submission),
            eventHash: "a".repeat(64),
            duplicate: false,
          };
          receipts.set(clientMessageId, receipt);
          return receipt;
        },
      ),
      agentLoop: vi.fn(async function* () {
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      }),
      ...over,
    });
    return deps;
  }
  const receiptOptions = {
    sessionId: "stream-receipt",
    expandFileRefs: false,
    useRegisteredMcp: false,
  };

  it("associates the terminal answer with its exact user receipt and assistant event", async () => {
    const deps = receiptDeps({
      appendAssistantMessage: vi.fn(() => ({
        commitState: "committed",
        hash: "b".repeat(64),
      })),
    });
    await runAgentHeadlessStream(receiptOptions, deps);
    const result = parseEmitted(deps._lines).find(
      (event) => event.type === "result",
    );
    expect(result.transcript_refs).toEqual({
      schema: "chainlesschain.session-transcript-references/v1",
      sessionId: receiptOptions.sessionId,
      userEventId: "a".repeat(64),
      assistantEventId: "b".repeat(64),
      clientMessageId: "client-1",
    });
    expect(deps.appendAssistantMessage).toHaveBeenCalledWith(
      receiptOptions.sessionId,
      "done",
    );
  });

  it.each([
    "missing",
    "bad-hash",
    "unknown",
    "not-committed",
    "failed",
    "async",
  ])(
    "does not claim a transcript reference for a %s assistant append",
    async (kind) => {
      const deps = receiptDeps({
        appendAssistantMessage: () => {
          if (kind === "failed")
            throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
          if (kind === "missing") return;
          if (kind === "async")
            return Promise.resolve({
              commitState: "committed",
              hash: "b".repeat(64),
            });
          return {
            commitState:
              kind === "unknown" || kind === "not-committed"
                ? kind
                : "committed",
            hash: kind === "bad-hash" ? ["b".repeat(64)] : "b".repeat(64),
          };
        },
      });
      await runAgentHeadlessStream(receiptOptions, deps);
      const result = parseEmitted(deps._lines).find(
        (event) => event.type === "result",
      );
      expect(result.transcript_refs).toBeUndefined();
      if (kind === "failed")
        expect(result).toMatchObject({
          subtype: "error_persistence",
          is_error: true,
        });
    },
  );

  it("does not attach a transcript reference to duplicate input acknowledgements", async () => {
    const deps = receiptDeps({
      input: input(
        { text: "go", client_message_id: "client-1" },
        { text: "go", client_message_id: "client-1" },
      ),
      appendAssistantMessage: () => ({
        commitState: "committed",
        hash: "b".repeat(64),
      }),
    });
    await runAgentHeadlessStream(receiptOptions, deps);
    const results = parseEmitted(deps._lines).filter(
      (event) => event.type === "result",
    );
    expect(results[0].transcript_refs.assistantEventId).toBe("b".repeat(64));
    expect(
      results.find((event) => event.subtype === "input_already_accepted")
        .transcript_refs,
    ).toBeUndefined();
  });

  it("resolves identical live answers to distinct verified rows in real canonical storage", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "cc-stream-transcript-ref-"));
    vi.stubEnv("CHAINLESSCHAIN_HOME", path.join(root, "home"));
    vi.stubEnv(
      "CHAINLESSCHAIN_SECURITY_ANCHOR_HOME",
      path.join(root, "security"),
    );
    const store = await import("../../src/harness/jsonl-session-store.js");
    const { readSessionTranscriptHistory } =
      await import("../../src/lib/session-transcript-history.js");
    const id = "real-transcript-references";
    try {
      const deps = receiptDeps({
        input: input(
          { text: "same", client_message_id: "first" },
          { text: "same", client_message_id: "second" },
          { text: "same" },
        ),
        sessionExists: store.sessionExists,
        startSession: store.startSession,
        appendUserMessage: store.appendUserMessage,
        appendAssistantMessage: store.appendAssistantMessage,
        appendEvent: store.appendEvent,
        appendAuthorityEvent: store.appendAuthorityEvent,
        readEvents: store.readVerifiedEvents,
        readVerifiedEvents: store.readVerifiedEvents,
        readVerifiedProjection: store.readVerifiedProjection,
        appendInputWithReceipt: appendSessionInputWithReceipt,
        readInputReceipt: readSessionInputReceipt,
      });
      const outcome = await runAgentHeadlessStream(
        { ...receiptOptions, sessionId: id },
        deps,
      );
      expect(outcome).toMatchObject({ exitCode: 0, turns: 3 });
      const results = parseEmitted(deps._lines).filter(
        (event) => event.type === "result",
      );
      expect(results).toHaveLength(3);
      const history = readSessionTranscriptHistory(id);
      expect(history.messages).toHaveLength(6);
      expect(
        new Set(results.map((event) => event.transcript_refs.assistantEventId))
          .size,
      ).toBe(3);
      results.forEach((result, index) => {
        const ref = result.transcript_refs;
        expect(ref.sessionId).toBe(id);
        expect(ref.clientMessageId).toBe(["first", "second", undefined][index]);
        expect(history.messages[index * 2]).toMatchObject({
          role: "user",
          eventId: ref.userEventId,
          id: `${id}:${ref.userEventId}:0`,
        });
        expect(history.messages[index * 2 + 1]).toMatchObject({
          role: "assistant",
          eventId: ref.assistantEventId,
          id: `${id}:${ref.assistantEventId}:0`,
          text: "done",
        });
      });
      const firstReceipt = readSessionInputReceipt(id, "first");
      expect(firstReceipt.receipt.eventHash).toBe(
        results[0].transcript_refs.userEventId,
      );
    } finally {
      vi.unstubAllEnvs();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("acknowledges durable input after append and before model dispatch", async () => {
    const deps = receiptDeps();
    deps.agentLoop = vi.fn(async function* () {
      expect(deps.appendInputWithReceipt).toHaveBeenCalledOnce();
      expect(
        parseEmitted(deps._lines).filter((e) => e.subtype === "input_accepted"),
      ).toHaveLength(1);
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    });
    const outcome = await runAgentHeadlessStream(receiptOptions, deps);
    expect(outcome).toMatchObject({ exitCode: 0, turns: 1 });
    expect(
      parseEmitted(deps._lines).find((e) => e.subtype === "init")
        .input_receipts,
    ).toEqual({ version: 1 });
    expect(
      parseEmitted(deps._lines).find((e) => e.subtype === "input_accepted"),
    ).toMatchObject({
      client_message_id: "client-1",
      receipt: { duplicate: false },
    });
    expect(deps.appendUserMessage).not.toHaveBeenCalled();
  });

  it("terminates a duplicate request without a second model call or turn", async () => {
    const deps = receiptDeps({
      input: input(
        { text: "go", client_message_id: "client-1" },
        { text: "go", client_message_id: "client-1" },
      ),
    });
    const outcome = await runAgentHeadlessStream(receiptOptions, deps);
    expect(outcome).toMatchObject({ exitCode: 0, turns: 1 });
    expect(deps.agentLoop).toHaveBeenCalledOnce();
    expect(deps.appendInputWithReceipt).toHaveBeenCalledOnce();
    const events = parseEmitted(deps._lines);
    expect(events.filter((e) => e.subtype === "input_accepted")).toHaveLength(
      2,
    );
    expect(
      events.find((e) => e.subtype === "input_already_accepted"),
    ).toMatchObject({
      execution_status: "not-reexecuted",
      client_message_id: "client-1",
    });
  });

  it("refuses conflicting ID reuse before another append or model call", async () => {
    const deps = receiptDeps({
      input: input(
        { text: "go", client_message_id: "client-1" },
        { text: "different", client_message_id: "client-1" },
      ),
    });
    const outcome = await runAgentHeadlessStream(receiptOptions, deps);
    expect(outcome.exitCode).toBe(1);
    expect(deps.agentLoop).toHaveBeenCalledOnce();
    expect(deps.appendInputWithReceipt).toHaveBeenCalledOnce();
    expect(
      parseEmitted(deps._lines).find(
        (e) => e.subtype === "error_input_receipt",
      ),
    ).toMatchObject({ acceptance: "unknown" });
  });

  it("refuses an unverified receipt read without append or model execution", async () => {
    const deps = receiptDeps({
      readInputReceipt: () => {
        throw new Error("tampered");
      },
    });
    await runAgentHeadlessStream(receiptOptions, deps);
    expect(deps.appendInputWithReceipt).not.toHaveBeenCalled();
    expect(deps.agentLoop).not.toHaveBeenCalled();
    expect(
      parseEmitted(deps._lines).some((e) => e.subtype === "input_accepted"),
    ).toBe(false);
  });

  it.each(["EROFS", "ENOSPC"])(
    "does not acknowledge or dispatch when durable input append fails with %s",
    async (code) => {
      const deps = receiptDeps({
        appendInputWithReceipt: () => {
          throw Object.assign(new Error("private path"), { code });
        },
      });
      const outcome = await runAgentHeadlessStream(receiptOptions, deps);
      expect(outcome.exitCode).toBe(1);
      expect(deps.agentLoop).not.toHaveBeenCalled();
      expect(
        parseEmitted(deps._lines).some((e) => e.subtype === "input_accepted"),
      ).toBe(false);
      expect(
        parseEmitted(deps._lines).some(
          (e) => e.subtype === "error_persistence",
        ),
      ).toBe(true);
    },
  );

  it("rejects receipt requests when persistence is disabled", async () => {
    const deps = receiptDeps();
    await runAgentHeadlessStream(
      { expandFileRefs: false, useRegisteredMcp: false },
      deps,
    );
    expect(deps.agentLoop).not.toHaveBeenCalled();
    expect(deps.appendInputWithReceipt).not.toHaveBeenCalled();
    expect(
      parseEmitted(deps._lines).find((e) => e.subtype === "init")
        .input_receipts,
    ).toEqual({ version: 0 });
    expect(
      parseEmitted(deps._lines).find(
        (e) => e.subtype === "error_input_receipt",
      ),
    ).toMatchObject({ acceptance: "rejected" });
  });

  it.each(["throw", "invalid", "async"])(
    "fails closed on %s receipt append results",
    async (mode) => {
      const deps = receiptDeps({
        appendInputWithReceipt: () => {
          if (mode === "throw")
            throw new Error("private chain verification error");
          if (mode === "async") return Promise.resolve({});
          return { eventHash: "a".repeat(64), duplicate: false };
        },
      });
      const outcome = await runAgentHeadlessStream(receiptOptions, deps);
      expect(outcome.exitCode).toBe(1);
      expect(deps.agentLoop).not.toHaveBeenCalled();
      expect(
        parseEmitted(deps._lines).some((e) => e.subtype === "input_accepted"),
      ).toBe(false);
      expect(
        parseEmitted(deps._lines).find(
          (e) => e.subtype === "error_input_receipt",
        ),
      ).toMatchObject({ acceptance: "unknown" });
    },
  );

  it("correlates IDE mode confirmation with the actual runtime policy", async () => {
    vi.stubEnv("CC_IDE_MODE_REQUEST_ID", "mode-request-123");
    vi.stubEnv("CC_IDE_REQUESTED_MODE", "bypassPermissions");
    try {
      const deps = baseDeps({
        input: input(),
        agentLoop: async function* () {},
      });
      await runAgentHeadlessStream(
        { permissionMode: "default", useRegisteredMcp: false },
        deps,
      );
      const init = parseEmitted(deps._lines).find((e) => e.subtype === "init");
      expect(init.permission_mode_state).toEqual({
        correlation_id: "mode-request-123",
        requested: "bypassPermissions",
        effective: "default",
        policy_revision: init.policy_digest,
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("wakes idle input and disconnects MCP after EPIPE", async () => {
    const previousExitCode = process.exitCode;
    const disconnectAll = vi.fn(async () => {});
    const disposePipeSafety = vi.fn();
    let closePipe;
    const liveInput = new PassThrough();
    liveInput.write(`${JSON.stringify({ type: "user", text: "go" })}\n`);
    const agentLoop = async function* () {
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
      queueMicrotask(closePipe);
    };
    const deps = baseDeps({
      agentLoop,
      input: liveInput,
      installPipeSafety: vi.fn((_streams, onEpipe) => {
        closePipe = onEpipe;
        return disposePipeSafety;
      }),
      resolveAgentMcp: async () => ({
        mcpClient: { callTool: vi.fn(), disconnectAll },
        connected: [],
        extraToolDefinitions: [],
        externalToolExecutors: {},
        externalToolDescriptors: {},
      }),
    });

    try {
      const outcome = await runAgentHeadlessStream(
        { expandFileRefs: false, settingsHooks: {} },
        deps,
      );

      expect(outcome).toEqual({ exitCode: 0, turns: 1 });
      expect(disconnectAll).toHaveBeenCalledOnce();
      expect(disposePipeSafety).toHaveBeenCalledOnce();
      expect(liveInput.destroyed).toBe(true);
      expect(parseEmitted(deps._lines).at(-1)).not.toMatchObject({
        type: "system",
        subtype: "end",
      });
    } finally {
      process.exitCode = previousExitCode;
    }
  }, 45_000);

  it("runs top-level cleanup when MCP post-connect setup throws", async () => {
    const liveInput = new PassThrough();
    const disconnectAll = vi.fn(async () => {
      throw new Error("disconnect also failed");
    });
    const runObserveHooks = vi.fn();
    const flush = vi.fn();
    const deps = baseDeps({
      input: liveInput,
      runObserveHooks,
      streamCoalescer: { emit: vi.fn(), flush },
      resolveAgentMcp: async () => ({
        mcpClient: {
          callTool: vi.fn(),
          disconnectAll,
          on: vi.fn(),
          setElicitationHandler() {
            throw new Error("elicitation setup failed");
          },
        },
        connected: [],
        extraToolDefinitions: [],
        externalToolExecutors: {},
        externalToolDescriptors: {},
      }),
    });

    await expect(
      runAgentHeadlessStream(
        {
          expandFileRefs: false,
          interactiveQuestions: true,
          settingsHooks: {},
        },
        deps,
      ),
    ).rejects.toThrow("elicitation setup failed");

    expect(liveInput.destroyed).toBe(true);
    expect(flush).toHaveBeenCalledOnce();
    expect(disconnectAll).toHaveBeenCalledOnce();
    expect(runObserveHooks).toHaveBeenCalledWith(
      {},
      "SessionEnd",
      expect.objectContaining({ reason: "error" }),
      expect.any(Object),
    );
  }, 15_000);

  it("bounds a hung cleanup step and still starts later disposers", async () => {
    const runObserveHooks = vi.fn();
    const cleanupReports = [];
    const disconnectAll = vi.fn(() => new Promise(() => {}));
    const deps = baseDeps({
      input: input(),
      cleanupDeadlineMs: 20,
      onCleanupReport: (report) => cleanupReports.push(report),
      runObserveHooks,
      resolveAgentMcp: async () => ({
        mcpClient: { callTool: vi.fn(), disconnectAll },
        connected: [],
        extraToolDefinitions: [],
        externalToolExecutors: {},
        externalToolDescriptors: {},
      }),
    });

    await expect(
      runAgentHeadlessStream(
        { expandFileRefs: false, settingsHooks: {} },
        deps,
      ),
    ).rejects.toMatchObject({
      code: "CC_CLEANUP_DEADLINE_EXCEEDED",
      timeoutMs: 20,
      timedOutSteps: expect.arrayContaining(["mcp"]),
    });

    expect(disconnectAll).toHaveBeenCalledOnce();
    expect(runObserveHooks).toHaveBeenCalledWith(
      {},
      "SessionEnd",
      expect.objectContaining({ reason: "stdin_closed" }),
      expect.any(Object),
    );
    expect(cleanupReports).toHaveLength(1);
    expect(cleanupReports[0]).toMatchObject({
      label: "headless-stream-cleanup",
      timeoutMs: 20,
      timedOut: true,
    });
  });

  it("keeps a primary setup failure when cleanup also times out", async () => {
    const cleanupReports = [];
    const deps = baseDeps({
      input: input(),
      cleanupDeadlineMs: 15,
      onCleanupReport: (report) => cleanupReports.push(report),
      resolveAgentMcp: async () => ({
        mcpClient: {
          callTool: vi.fn(),
          disconnectAll: vi.fn(() => new Promise(() => {})),
          on: vi.fn(),
          setElicitationHandler() {
            throw new Error("primary elicitation failure");
          },
        },
        connected: [],
        extraToolDefinitions: [],
        externalToolExecutors: {},
        externalToolDescriptors: {},
      }),
    });

    await expect(
      runAgentHeadlessStream(
        { expandFileRefs: false, interactiveQuestions: true },
        deps,
      ),
    ).rejects.toThrow("primary elicitation failure");
    expect(cleanupReports).toHaveLength(1);
    expect(cleanupReports[0].timedOut).toBe(true);
  });

  it("retains remote approval ownership when pairing output throws", async () => {
    const close = vi.fn(async () => {});
    const emitted = [];
    const approvalGate = {
      setSessionPolicy: vi.fn(),
      setConfirmer: vi.fn(),
      setAuthorizationConsumer: vi.fn(),
      consumeAuthorization: vi.fn(async () => true),
    };
    const deps = baseDeps({
      input: input(),
      getApprovalGate: async () => approvalGate,
      resolveAgentMcp: async () => null,
      startHeadlessRemoteApproval: vi.fn(async () => ({
        pairing: {
          uri: "cc://pair/test",
          remoteSessionId: "remote-1",
          expiresAt: 123,
        },
        confirmer: vi.fn(),
        consumeAuthorization: vi.fn(async () => true),
        close,
      })),
      writeOut(line) {
        const event = JSON.parse(line);
        if (event.type === "remote_control" && event.subtype === "pairing") {
          throw new Error("pairing sink failed");
        }
        emitted.push(event);
      },
    });

    const outcome = await runAgentHeadlessStream(
      {
        expandFileRefs: false,
        remoteControl: true,
        remoteControlAllowLan: true,
        settingsHooks: {},
      },
      deps,
    );

    expect(outcome).toEqual({ exitCode: 0, turns: 0 });
    expect(close).toHaveBeenCalledOnce();
    expect(deps.startHeadlessRemoteApproval).toHaveBeenCalledWith(
      expect.objectContaining({
        allowLan: true,
      }),
    );
    expect(emitted).toContainEqual(
      expect.objectContaining({
        type: "remote_control",
        subtype: "unavailable",
        error: "pairing sink failed",
      }),
    );
  }, 35_000);

  it("binds lifecycle hooks to the streaming CLI host cwd", async () => {
    const trustedRoot = realpathSync.native(
      mkdtempSync(path.join(tmpdir(), "stream-host-workspace-")),
    );
    const observedRoots = [];
    const agentLoop = async function* () {
      await Promise.resolve();
      observedRoots.push(currentHostHooksV2WorkspaceRoot());
      yield { type: "response-complete", content: "ok" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
      executeHooksV2Event: vi.fn(async () => {
        await Promise.resolve();
        observedRoots.push(currentHostHooksV2WorkspaceRoot());
        return {
          success: true,
          blocked: false,
          decision: "continue",
          results: [],
        };
      }),
    });

    try {
      const outcome = await runAgentHeadlessStream(
        { cwd: trustedRoot, expandFileRefs: false },
        deps,
      );

      expect(outcome).toEqual({ exitCode: 0, turns: 1 });
      expect(observedRoots.length).toBeGreaterThan(1);
      expect(new Set(observedRoots)).toEqual(new Set([trustedRoot]));
      expect(currentHostHooksV2WorkspaceRoot()).toBeNull();
    } finally {
      rmSync(trustedRoot, { recursive: true, force: true });
    }
  }, 30_000);

  it("runs one turn per event, emitting init + per-turn result + end", async () => {
    const seen = [];
    const observedHostBudgets = [];
    const hostResourceBudget = new HostResourceBudget();
    const agentLoop = async function* (messages, loopOptions) {
      seen.push(messages.map((m) => m.role));
      observedHostBudgets.push(loopOptions.hostResourceBudget);
      const lastUser = [...messages].reverse().find((m) => m.role === "user");
      yield { type: "response-complete", content: "reply:" + lastUser.content };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input(
        { type: "user", message: { content: "first" } },
        { type: "user", text: "second" },
      ),
    });

    const outcome = await runAgentHeadlessStream(
      { expandFileRefs: false, hostResourceBudget },
      deps,
    );

    const events = parseEmitted(deps._lines);
    expect(events[0]).toMatchObject({
      type: "system",
      subtype: "init",
      input_format: "stream-json",
    });
    const results = events.filter((e) => e.type === "result");
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      turn: 1,
      subtype: "success",
      result: "reply:first",
    });
    expect(results[1]).toMatchObject({
      turn: 2,
      subtype: "success",
      result: "reply:second",
    });
    expect(events.at(-1)).toMatchObject({
      type: "system",
      subtype: "end",
      turns: 2,
    });
    expect(outcome).toEqual({ exitCode: 0, turns: 2 });
    expect(observedHostBudgets).toHaveLength(2);
    expect(observedHostBudgets[0]).toBe(hostResourceBudget);
    expect(observedHostBudgets[1]).toBe(hostResourceBudget);
  }, 30_000);

  it("fails closed on a queued-input event backlog and releases every host slot", async () => {
    const secret = "stream-input-user-secret";
    const hostResourceBudget = new HostResourceBudget({
      maxEventBacklog: 1,
    });
    let releaseFlood;
    const firstTurnStarted = new Promise((resolve) => {
      releaseFlood = resolve;
    });
    async function* floodInput() {
      yield `${JSON.stringify({ type: "user", text: "first" })}\n`;
      await firstTurnStarted;
      yield [
        JSON.stringify({ type: "user", text: secret }),
        JSON.stringify({ type: "user", text: `${secret}-second` }),
      ].join("\n") + "\n";
    }
    // This cancellation-only fixture aborts before producing any agent event.
    // eslint-disable-next-line require-yield
    const agentLoop = vi.fn(async function* (_messages, loopOptions) {
      releaseFlood();
      await new Promise((resolve) => {
        if (loopOptions.signal.aborted) {
          resolve();
          return;
        }
        loopOptions.signal.addEventListener("abort", resolve, { once: true });
      });
      const aborted = new Error("test turn aborted");
      aborted.name = "AbortError";
      throw aborted;
    });
    const deps = baseDeps({ agentLoop, input: floodInput() });

    const outcome = await runAgentHeadlessStream(
      {
        expandFileRefs: false,
        hostResourceBudget,
        settingsHooks: {},
      },
      deps,
    );

    expect(outcome).toEqual({ exitCode: 1, turns: 1 });
    expect(agentLoop).toHaveBeenCalledTimes(1);
    const events = parseEmitted(deps._lines);
    const failure = events.find(
      (event) => event.code === "CC_HOST_EVENT_BACKLOG_EXHAUSTED",
    );
    expect(failure).toMatchObject({
      type: "result",
      subtype: "error_host_resource_budget",
      is_error: true,
      code: "CC_HOST_EVENT_BACKLOG_EXHAUSTED",
      error: "CC_HOST_EVENT_BACKLOG_EXHAUSTED: event backlog limit reached",
    });
    expect(JSON.stringify(events)).not.toContain(secret);
    expect(hostResourceBudget.status().backlog.event).toEqual({
      active: 0,
      max: 1,
    });
    const reusableSlot = hostResourceBudget.admitEvent();
    expect(reusableSlot.release()).toBe(true);
  }, 30_000);

  it("fails before the model when a persisted user turn hits EROFS", async () => {
    const agentLoop = vi.fn(async function* () {
      yield { type: "response-complete", content: "must not run" };
      yield { type: "run-ended", reason: "complete" };
    });
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: () => {
        throw Object.assign(new Error("private path"), { code: "EROFS" });
      },
      appendAssistantMessage: () => {},
      appendEvent: () => {},
      readEvents: () => [],
      loadSideEffectLedger: () => null,
    });

    const outcome = await runAgentHeadlessStream(
      { sessionId: "stream-disk-erofs", expandFileRefs: false },
      deps,
    );

    expect(agentLoop).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({
      exitCode: 1,
      turns: 1,
      persistence: {
        fs_code: "EROFS",
        phase: "before-model",
        commit_state: "not-committed",
        retryable: false,
      },
    });
    const failure = parseEmitted(deps._lines).find(
      (event) => event.subtype === "error_persistence",
    );
    expect(failure).toMatchObject({
      is_error: true,
      persistence: {
        code: "CC_SESSION_PERSISTENCE_FAILED",
        fs_code: "EROFS",
        commit_state: "not-committed",
      },
    });
    expect(JSON.stringify(failure)).not.toContain("private path");
  });

  it("reports unknown durability when assistant persistence hits ENOSPC", async () => {
    const agentLoop = vi.fn(async function* () {
      yield { type: "response-complete", content: "answer survives" };
      yield { type: "run-ended", reason: "complete" };
    });
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: () => {},
      appendAssistantMessage: () => {
        throw Object.assign(new Error("private path"), { code: "ENOSPC" });
      },
      appendEvent: () => {},
      readEvents: () => [],
      loadSideEffectLedger: () => null,
    });

    const outcome = await runAgentHeadlessStream(
      { sessionId: "stream-disk-full", expandFileRefs: false },
      deps,
    );

    expect(outcome).toMatchObject({
      exitCode: 1,
      turns: 1,
      persistence: {
        fs_code: "ENOSPC",
        phase: "after-model",
        commit_state: "unknown",
        retryable: false,
      },
    });
    const failure = parseEmitted(deps._lines).find(
      (event) => event.subtype === "error_persistence",
    );
    expect(failure).toMatchObject({
      is_error: true,
      result: "answer survives",
      persistence: {
        code: "CC_SESSION_PERSISTENCE_FAILED",
        fs_code: "ENOSPC",
        commit_state: "unknown",
        retryable: false,
      },
    });
    expect(JSON.stringify(failure)).not.toContain("private path");
  });

  it("terminates the stream when a call-ledger append fails", async () => {
    let calls = 0;
    const agentLoop = async function* () {
      calls += 1;
      yield {
        type: "model-usage-started",
        callId: `call-${calls}`,
        provider: "openai",
        model: "gpt-4o",
        source: "model",
      };
      yield { type: "response-complete", content: "must not continue" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ text: "first" }, { text: "second" }),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: () => {},
      appendAssistantMessage: () => {},
      appendEvent: (_id, type) => {
        if (type === "model_usage_started") {
          throw Object.assign(new Error("private path"), { code: "ENOSPC" });
        }
      },
      readEvents: () => [],
      loadSideEffectLedger: () => null,
    });

    const outcome = await runAgentHeadlessStream(
      { sessionId: "stream-ledger-full", expandFileRefs: false },
      deps,
    );

    expect(calls).toBe(1);
    expect(outcome).toMatchObject({
      exitCode: 1,
      turns: 1,
      persistence: { fs_code: "ENOSPC", phase: "after-model" },
    });
    const failure = parseEmitted(deps._lines).find(
      (event) => event.subtype === "error_persistence",
    );
    expect(JSON.stringify(failure)).not.toContain("private path");
  });

  it("persists child settlements synchronously and does not replay their writes", async () => {
    const usageWrites = [];
    const eventWrites = [];
    const agentLoop = async function* (_messages, options) {
      const known = {
        type: "token-usage",
        callId: "stream-child-known-1",
        contextWindow: 128000,
        provider: "openai",
        model: "gpt-4o-mini",
        source: "subagent",
        usage: { input_tokens: 13, output_tokens: 5 },
        attribution: { origin: "subagent", subagentId: "sub-stream-1" },
      };
      const unknown = {
        type: "model-usage-unknown",
        callId: "stream-child-unknown-1",
        provider: "openai",
        model: "gpt-4o-mini",
        source: "subagent",
        code: "provider_usage_missing",
      };
      options.onUsageSettlement(known);
      yield { ...known, ledgerPersisted: true };
      options.onUsageSettlement(unknown);
      yield { ...unknown, ledgerPersisted: true };
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: () => {},
      appendAssistantMessage: () => {},
      appendTokenUsage: (...args) => usageWrites.push(args),
      appendEvent: (...args) => eventWrites.push(args),
      readEvents: () => [],
      loadSideEffectLedger: () => null,
    });

    const outcome = await runAgentHeadlessStream(
      { sessionId: "stream-child-settlement", expandFileRefs: false },
      deps,
    );

    expect(outcome).toEqual({ exitCode: 0, turns: 1 });
    expect(usageWrites).toEqual([
      [
        "stream-child-settlement",
        expect.objectContaining({ callId: "stream-child-known-1" }),
      ],
    ]);
    expect(
      eventWrites.filter(([, type]) => type === "model_usage_unknown"),
    ).toEqual([
      [
        "stream-child-settlement",
        "model_usage_unknown",
        expect.objectContaining({
          callId: "stream-child-unknown-1",
          code: "provider_usage_missing",
        }),
      ],
    ]);
    expect(
      parseEmitted(deps._lines).filter((event) => event.type === "token_usage"),
    ).toHaveLength(1);
    expect(
      parseEmitted(deps._lines).find((event) => event.type === "token_usage"),
    ).toMatchObject({
      contextWindow: 128000,
      attribution: { origin: "subagent", subagentId: "sub-stream-1" },
    });
  });

  it("threads autoCheckpoint into the loop options, keyed by sessionId", async () => {
    const captured = [];
    const agentLoop = async function* (_messages, loopOptions) {
      captured.push(loopOptions);
      yield { type: "response-complete", content: "ok" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
    });
    await runAgentHeadlessStream(
      {
        expandFileRefs: false,
        autoCheckpoint: true,
        sessionId: "sess-x",
        ephemeral: true,
      },
      deps,
    );
    expect(captured[0].autoCheckpoint).toBe(true);
    // agent-core falls back to sessionId, so the panel can `cc checkpoint
    // list -s <sessionId>` to find these snapshots.
    expect(captured[0].checkpointSession).toBe("sess-x");
  });

  it("auto-checkpoint stays OFF when not requested (no behavior change)", async () => {
    const captured = [];
    const agentLoop = async function* (_messages, loopOptions) {
      captured.push(loopOptions);
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
    });
    await runAgentHeadlessStream({ expandFileRefs: false }, deps);
    expect(captured[0].autoCheckpoint).toBe(false);
  });

  it("carries conversation history across turns", async () => {
    const seen = [];
    const agentLoop = async function* (messages) {
      seen.push(messages.map((m) => m.role));
      yield { type: "response-complete", content: "ok" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ text: "one" }, { text: "two" }),
    });
    await runAgentHeadlessStream({ expandFileRefs: false }, deps);

    // Turn 1: [system, user]. Turn 2: prior assistant + new user appended.
    expect(seen[0]).toEqual(["system", "user"]);
    expect(seen[1]).toEqual(["system", "user", "assistant", "user"]);
  });

  it("persists plugin/version attribution for extension-tier tool results", async () => {
    const compactCalls = [];
    const agentLoop = async function* () {
      yield {
        type: "tool-executing",
        tool: "custom_plugin_tool",
        args: { value: "x" },
      };
      yield {
        type: "tool-result",
        tool: "custom_plugin_tool",
        result: {
          ok: true,
          toolAttribution: {
            source: "plugin:review-suite",
            version: "1.4.0",
          },
        },
      };
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ text: "go" }),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: () => {},
      appendAssistantMessage: () => {},
      appendToolCallCompact: (_sessionId, record) => compactCalls.push(record),
      appendEvent: () => {},
      readEvents: () => [],
      rebuildMessages: () => [],
      loadSideEffectLedger: () => null,
    });

    await runAgentHeadlessStream(
      {
        sessionId: "stream-plugin-attribution",
        expandFileRefs: false,
      },
      deps,
    );

    expect(compactCalls).toEqual([
      expect.objectContaining({
        tool: "custom_plugin_tool",
        isError: false,
        plugin: "review-suite",
        pluginVersion: "1.4.0",
        durationMs: expect.any(Number),
      }),
    ]);
  });

  it("emits an error result for an invalid JSON line and keeps going", async () => {
    const agentLoop = async function* () {
      yield { type: "response-complete", content: "ok" };
      yield { type: "run-ended", reason: "complete" };
    };
    async function* rawInput() {
      yield '{bad json\n{"text":"good"}\n';
    }
    const deps = baseDeps({ agentLoop, input: rawInput() });
    const outcome = await runAgentHeadlessStream(
      { expandFileRefs: false },
      deps,
    );

    const events = parseEmitted(deps._lines);
    const errors = events.filter((e) => e.type === "result" && e.is_error);
    expect(errors).toHaveLength(1);
    expect(errors[0].error).toMatch(/invalid JSON/);
    // the good line still produced a successful turn
    expect(
      events.some((e) => e.type === "result" && e.subtype === "success"),
    ).toBe(true);
    expect(outcome.exitCode).toBe(1); // a parse error → non-zero exit
  });

  it("reports max_turns when a turn exhausts its iteration budget", async () => {
    const agentLoop = async function* () {
      yield { type: "iteration-budget-exhausted", budget: 1 };
      yield { type: "run-ended", reason: "budget-exhausted" };
    };
    const deps = baseDeps({ agentLoop, input: input({ text: "go" }) });
    const outcome = await runAgentHeadlessStream(
      { expandFileRefs: false, maxTurns: 1 },
      deps,
    );
    const events = parseEmitted(deps._lines);
    const result = events.find((e) => e.type === "result");
    expect(result).toMatchObject({
      subtype: "error_max_turns",
      is_error: true,
    });
    expect(outcome.exitCode).toBe(1);
  });

  it("expands @file refs in a streamed user event when enabled", async () => {
    const agentLoop = async function* (messages) {
      const lastUser = [...messages].reverse().find((m) => m.role === "user");
      yield { type: "response-complete", content: lastUser.content };
      yield { type: "run-ended", reason: "complete" };
    };
    const expandFileRefs = vi.fn(() => ({
      prompt: "look @x.js\n<file>injected</file>",
      refs: [{ rel: "x.js" }],
      warnings: [],
    }));
    const deps = baseDeps({
      agentLoop,
      expandFileRefs,
      input: input({ text: "look @x.js" }),
    });
    await runAgentHeadlessStream({}, deps);
    expect(expandFileRefs).toHaveBeenCalledOnce();
    const events = parseEmitted(deps._lines);
    const result = events.find((e) => e.type === "result");
    expect(result.result).toContain("injected");
  });
});

describe("runAgentHeadlessStream — custom slash-command macros (panel parity)", () => {
  const baseDeps = (over = {}) => {
    const lines = [];
    return {
      bootstrap: async () => ({ db: null }),
      getApprovalGate: async () => null,
      writeOut: (s) => lines.push(s),
      writeErr: () => {},
      _lines: lines,
      ...over,
    };
  };
  async function* input(...objs) {
    yield objs.map((o) => JSON.stringify(o)).join("\n") + "\n";
  }
  const captureUser = () => {
    const seen = [];
    const opts = [];
    return {
      seen,
      opts,
      agentLoop: async function* (messages, options) {
        seen.push(
          [...messages].reverse().find((m) => m.role === "user").content,
        );
        opts.push(options);
        yield { type: "response-complete", content: "ok" };
        yield { type: "run-ended", reason: "complete" };
      },
    };
  };
  const matchedMacro = (over = {}) => ({
    matched: true,
    promptText: "command body",
    warnings: [],
    name: "c",
    scope: "project",
    model: null,
    allowedTools: null,
    ...over,
  });

  it("expands a resolved /name macro and skips the @file pass for that turn", async () => {
    const { seen, agentLoop } = captureUser();
    const resolveSlashMacro = vi.fn(async () => ({
      matched: true,
      promptText: "EXPANDED: review the diff",
      warnings: [],
      name: "git:review",
      scope: "project",
    }));
    const expandFileRefs = vi.fn(async (p) => ({
      prompt: p + " [@]",
      warnings: [],
    }));
    const deps = baseDeps({
      agentLoop,
      resolveSlashMacro,
      expandFileRefs,
      input: input({ type: "user", text: "/git:review HEAD" }),
    });
    await runAgentHeadlessStream({}, deps);
    expect(resolveSlashMacro).toHaveBeenCalledOnce();
    expect(seen[0]).toBe("EXPANDED: review the diff"); // expanded, no @file suffix
    expect(expandFileRefs).not.toHaveBeenCalled();
  });

  it("leaves a non-slash turn untouched and still runs @file expansion", async () => {
    const { seen, agentLoop } = captureUser();
    const resolveSlashMacro = vi.fn();
    const expandFileRefs = vi.fn(async (p) => ({
      prompt: p + " [@]",
      warnings: [],
    }));
    const deps = baseDeps({
      agentLoop,
      resolveSlashMacro,
      expandFileRefs,
      input: input({ type: "user", text: "plain question" }),
    });
    await runAgentHeadlessStream({}, deps);
    expect(resolveSlashMacro).not.toHaveBeenCalled(); // not a /token
    expect(seen[0]).toBe("plain question [@]");
  });

  it("slashMacros:false disables expansion (literal /name reaches the loop)", async () => {
    const { seen, agentLoop } = captureUser();
    const resolveSlashMacro = vi.fn();
    const deps = baseDeps({
      agentLoop,
      resolveSlashMacro,
      expandFileRefs: async (p) => ({ prompt: p, warnings: [] }),
      input: input({ type: "user", text: "/git:review" }),
    });
    await runAgentHeadlessStream({ slashMacros: false }, deps);
    expect(resolveSlashMacro).not.toHaveBeenCalled();
    expect(seen[0]).toBe("/git:review");
  });

  it("an unmatched /token falls through to @file expansion", async () => {
    const { seen, agentLoop } = captureUser();
    const deps = baseDeps({
      agentLoop,
      resolveSlashMacro: async () => ({
        matched: false,
        promptText: "/etc/hosts",
        warnings: [],
      }),
      expandFileRefs: async (p) => ({ prompt: p + " [@]", warnings: [] }),
      input: input({ type: "user", text: "/etc/hosts is broken" }),
    });
    await runAgentHeadlessStream({}, deps);
    expect(seen[0]).toBe("/etc/hosts is broken [@]");
  });

  it("applies a command's model: frontmatter to that turn's loopOptions", async () => {
    const { opts, agentLoop } = captureUser();
    const deps = baseDeps({
      agentLoop,
      resolveSlashMacro: async () => matchedMacro({ model: "claude-opus-4-8" }),
      input: input({ type: "user", text: "/deploy" }),
    });
    await runAgentHeadlessStream({}, deps);
    expect(opts[0].model).toBe("claude-opus-4-8");
  });

  it("applies a command's allowed-tools: frontmatter to that turn's loopOptions", async () => {
    const { opts, agentLoop } = captureUser();
    const deps = baseDeps({
      agentLoop,
      resolveSlashMacro: async () =>
        matchedMacro({ allowedTools: "read_file, search_files" }),
      input: input({ type: "user", text: "/audit" }),
    });
    await runAgentHeadlessStream({}, deps);
    expect(opts[0].enabledToolNames).toEqual(["read_file", "search_files"]);
  });

  it("a non-frontmatter turn keeps the base model/tools (no override)", async () => {
    const { opts, agentLoop } = captureUser();
    const deps = baseDeps({
      agentLoop,
      resolveSlashMacro: async () => matchedMacro(), // matched, no model/tools
      input: input({ type: "user", text: "/plain" }),
    });
    await runAgentHeadlessStream({ model: "base-model" }, deps);
    expect(opts[0].model).toBe("base-model"); // unchanged
    expect(opts[0].enabledToolNames).toBeNull(); // base (no allow-list)
  });

  // ── Additive protocol-v1 stream fields (PROTOCOL.md §1.2.1) ───────────────

  const parseEmitted = (lines) =>
    lines
      .join("")
      .trimEnd()
      .split("\n")
      .map((l) => JSON.parse(l));

  it("stamps every output line with a strictly monotonic 1-based seq", async () => {
    const agentLoop = async function* () {
      yield { type: "tool-executing", tool: "read_file", args: { path: "a" } };
      yield { type: "tool-result", tool: "read_file", result: { ok: true } };
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
    });
    await runAgentHeadlessStream({ expandFileRefs: false }, deps);

    const events = parseEmitted(deps._lines);
    // init … tool_use / tool_result / result … system end — EVERY line.
    expect(events.length).toBeGreaterThanOrEqual(5);
    expect(events.map((e) => e.seq)).toEqual(
      events.map((_, i) => i + 1), // 1, 2, 3, … with no gaps or repeats
    );
  });

  it("stamps a caller-supplied trace_id (sanitized) on every output line", async () => {
    const agentLoop = async function* () {
      yield { type: "tool-executing", tool: "read_file", args: { path: "a" } };
      yield { type: "tool-result", tool: "read_file", result: { ok: true } };
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
    });
    // An IDE threads its own correlation id; an unsafe char is sanitized so the
    // NDJSON stays one token per line.
    await runAgentHeadlessStream(
      { expandFileRefs: false, traceId: "ide run\n42" },
      deps,
    );
    const events = parseEmitted(deps._lines);
    expect(events.length).toBeGreaterThanOrEqual(5);
    const ids = new Set(events.map((e) => e.trace_id));
    expect(ids).toEqual(new Set(["iderun42"])); // one id, whole run
  });

  it("mints a per-run trace_id when none is supplied (uniform, tr- prefix)", async () => {
    const agentLoop = async function* () {
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
    });
    await runAgentHeadlessStream({ expandFileRefs: false }, deps);
    const events = parseEmitted(deps._lines);
    const ids = new Set(events.map((e) => e.trace_id));
    expect(ids.size).toBe(1); // same id on every line
    expect([...ids][0]).toMatch(/^tr-/);
  });

  it("pairs tool_use and tool_result with the same session-unique tu-<n> id", async () => {
    const agentLoop = async function* (messages) {
      const turn = messages.filter((m) => m.role === "user").length;
      yield {
        type: "tool-executing",
        tool: "read_file",
        args: { path: `f${turn}` },
      };
      yield { type: "tool-result", tool: "read_file", result: { ok: turn } };
      yield {
        type: "tool-executing",
        tool: "run_shell",
        args: { command: "ls" },
      };
      yield {
        type: "tool-result",
        tool: "run_shell",
        error: "exit 1",
        result: null,
      };
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input(
        { type: "user", text: "one" },
        { type: "user", text: "two" },
      ),
    });
    await runAgentHeadlessStream({ expandFileRefs: false }, deps);

    const events = parseEmitted(deps._lines);
    const uses = events.filter((e) => e.type === "tool_use");
    const dones = events.filter((e) => e.type === "tool_result");
    expect(uses).toHaveLength(4); // 2 tools × 2 turns
    expect(dones).toHaveLength(4);
    // Each result carries the id of the tool_use it settles…
    expect(uses.map((u) => u.id)).toEqual(dones.map((d) => d.id));
    // …and ids are session-unique across turns (counter never resets).
    expect(uses.map((u) => u.id)).toEqual(["tu-1", "tu-2", "tu-3", "tu-4"]);
  });

  it("preserves provider tool_use_id instead of synthesizing a stream id", async () => {
    const agentLoop = async function* () {
      yield {
        type: "tool-executing",
        tool: "read_file",
        args: { path: "a" },
        tool_use_id: "provider-call-9",
      };
      yield {
        type: "tool-result",
        tool: "read_file",
        result: { ok: true },
        tool_use_id: "provider-call-9",
      };
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
    });
    await runAgentHeadlessStream({ expandFileRefs: false }, deps);

    const events = parseEmitted(deps._lines);
    expect(events.find((event) => event.type === "tool_use")?.id).toBe(
      "provider-call-9",
    );
    expect(events.find((event) => event.type === "tool_result")?.id).toBe(
      "provider-call-9",
    );
  });

  it.each([
    { started: false, pending: false },
    { started: undefined, pending: false },
    { started: false, pending: true },
    { started: undefined, pending: true },
  ])(
    "does not attribute an unmatched explicit result to another call (started=$started, pending=$pending)",
    async ({ started, pending }) => {
      const compactCalls = [];
      const ledgerEvents = [];
      const effectSnapshots = [];
      const effects = new SideEffectLedger();
      const manager = new PlanModeManager();
      const startPlan = vi
        .spyOn(manager, "startPlanItemForTool")
        .mockImplementation((_tool, context) => ({
          id: `plan-${context.toolUseId}`,
          turn: 1,
        }));
      const settlePlan = vi
        .spyOn(manager, "settlePlanItem")
        .mockReturnValue({ turn: 1 });
      const agentLoop = async function* () {
        const writeStart = {
          type: "tool-executing",
          tool: "write_file",
          tool_use_id: "write-next",
          args: { path: "b", content: "after" },
        };
        yield {
          type: "tool-executing",
          tool: "read_file",
          tool_use_id: "read-ok",
          args: { path: "a" },
        };
        yield {
          type: "tool-result",
          tool: "read_file",
          tool_use_id: "read-ok",
          result: { content: "before" },
        };
        if (pending) yield writeStart;
        if (started === false)
          yield {
            type: "tool-pre-execution-denied",
            tool: "write_file",
            tool_use_id: "write-denied",
            args: { content: "private-paused-argument-sentinel" },
            preExecutionDenied: true,
            execution_started: false,
          };
        yield {
          type: "tool-result",
          tool: "write_file",
          tool_use_id: "write-denied",
          ...(started === false
            ? { execution_started: false, preExecutionDenied: true }
            : {}),
          error: "blocked",
          result: { error: "blocked" },
        };
        if (!pending) yield writeStart;
        yield {
          type: "tool-result",
          tool: "write_file",
          tool_use_id: "write-next",
          result: { content: "after" },
        };
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      };
      const deps = baseDeps({
        planManager: manager,
        agentLoop,
        input: input({ type: "user", text: "go" }),
        sessionExists: () => false,
        startSession: () => {},
        appendUserMessage: () => {},
        appendAssistantMessage: () => {},
        appendToolCallCompact: (_sessionId, record) =>
          compactCalls.push(record),
        appendEvent: (_sessionId, type, data) =>
          ledgerEvents.push({ type, data }),
        readEvents: () => [],
        rebuildMessages: () => [],
        loadSideEffectLedger: () => effects,
        persistSideEffectLedger: (_sessionId, ledger) =>
          effectSnapshots.push(structuredClone(ledger.toJSON())),
      });
      try {
        await runAgentHeadlessStream(
          { sessionId: "stream-denied-correlation", expandFileRefs: false },
          deps,
        );
        const events = parseEmitted(deps._lines);
        expect(
          events
            .filter((event) => event.type === "tool_use")
            .map((event) => event.id),
        ).toEqual(
          started === false
            ? pending
              ? ["read-ok", "write-next", "write-denied"]
              : ["read-ok", "write-denied", "write-next"]
            : ["read-ok", "write-next"],
        );
        const results = events.filter((event) => event.type === "tool_result");
        expect(results.map((event) => event.id)).toEqual([
          "read-ok",
          "write-denied",
          "write-next",
        ]);
        expect(results[1]).not.toHaveProperty("plan_item_id");
        if (started === false) {
          expect(results[1]).toMatchObject({
            execution_started: false,
            preExecutionDenied: true,
          });
          const declaration = events.find(
            (event) => event.type === "tool_use" && event.id === "write-denied",
          );
          expect(declaration).toMatchObject({
            args: {},
            execution_started: false,
            preExecutionDenied: true,
          });
          expect(events.indexOf(declaration)).toBeLessThan(
            events.indexOf(results[1]),
          );
          expect(JSON.stringify(events)).not.toContain(
            "private-paused-argument-sentinel",
          );
        }
        expect(compactCalls).toEqual([
          expect.objectContaining({ id: "read-ok", isError: false }),
          expect.objectContaining({ id: "write-next", isError: false }),
        ]);
        expect(
          ledgerEvents
            .filter((event) => event.type === "tool_call_started")
            .map((event) => event.data.id),
        ).toEqual(["read-ok", "write-next"]);
        expect(
          settlePlan.mock.calls.map(([id, outcome]) => [id, outcome.success]),
        ).toEqual([
          ["plan-read-ok", true],
          ["plan-write-next", true],
        ]);
        expect(
          effectSnapshots.map((snapshot) => snapshot.ops.map((op) => op.state)),
        ).toEqual([["started"], ["committed"]]);
      } finally {
        startPlan.mockRestore();
        settlePlan.mockRestore();
      }
    },
  );

  it("persists the settled run_skill invocation receipt", async () => {
    const compactCalls = [];
    const receipt = settledSkillInvocationReceipt();
    const agentLoop = async function* () {
      yield {
        type: "tool-executing",
        tool_use_id: "skill-call",
        tool: "run_skill",
        args: { skill_name: "csv-clean", input: "x" },
      };
      yield {
        type: "tool-result",
        tool_use_id: "skill-call",
        tool: "run_skill",
        result: { ok: true, invocationReceipt: receipt },
      };
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: () => {},
      appendAssistantMessage: () => {},
      appendToolCallCompact: (_sessionId, record) => compactCalls.push(record),
      appendEvent: () => {},
      readEvents: () => [],
      rebuildMessages: () => [],
      loadSideEffectLedger: () => null,
    });

    await runAgentHeadlessStream(
      { sessionId: "stream-skill-receipt", expandFileRefs: false },
      deps,
    );

    expect(compactCalls).toEqual([
      expect.objectContaining({
        id: "skill-call",
        tool: "run_skill",
        skill: "csv-clean",
        invocationReceipt: receipt,
      }),
    ]);
  });

  it("pairs interleaved tool latency by provider id", async () => {
    const compactCalls = [];
    const ticks = [0, 10, 20, 50, 80];
    const agentLoop = async function* () {
      yield {
        type: "tool-executing",
        tool_use_id: "parallel-a",
        tool: "read_file",
        args: { path: "a" },
      };
      yield {
        type: "tool-executing",
        tool_use_id: "parallel-b",
        tool: "list_dir",
        args: { path: "." },
      };
      yield {
        type: "tool-result",
        tool_use_id: "parallel-a",
        tool: "read_file",
        result: { ok: true },
      };
      yield {
        type: "tool-result",
        tool_use_id: "parallel-b",
        tool: "list_dir",
        result: { ok: true },
      };
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input({ type: "user", text: "go" }),
      now: () => ticks.shift(),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: () => {},
      appendAssistantMessage: () => {},
      appendToolCallCompact: (_sessionId, record) => compactCalls.push(record),
      appendEvent: () => {},
      readEvents: () => [],
      rebuildMessages: () => [],
      loadSideEffectLedger: () => null,
    });

    await runAgentHeadlessStream(
      { sessionId: "stream-parallel-tools", expandFileRefs: false },
      deps,
    );

    expect(compactCalls).toEqual([
      expect.objectContaining({
        id: "parallel-a",
        tool: "read_file",
        durationMs: 40,
      }),
      expect.objectContaining({
        id: "parallel-b",
        tool: "list_dir",
        durationMs: 60,
      }),
    ]);
  });

  it("persists stream turn bindings with provider ids and tool-free coverage", async () => {
    const snapshots = [];
    let turn = 0;
    const agentLoop = async function* () {
      turn += 1;
      if (turn === 1) {
        yield {
          type: "tool-executing",
          tool: "read_file",
          args: { path: "a" },
          tool_use_id: "provider-stream-call-1",
        };
        yield {
          type: "tool-result",
          tool: "read_file",
          result: { ok: true },
          tool_use_id: "provider-stream-call-1",
        };
      }
      yield { type: "response-complete", content: `done-${turn}` };
      yield { type: "run-ended", reason: "complete" };
    };
    const deps = baseDeps({
      agentLoop,
      input: input(
        { type: "user", text: "one" },
        { type: "user", text: "two" },
      ),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: () => {},
      appendAssistantMessage: () => {},
      rebuildMessages: () => [],
      readEvents: () => [],
      appendEvent: (sessionId, type, data) =>
        snapshots.push({ sessionId, type, data }),
      loadSideEffectLedger: () => null,
    });

    await runAgentHeadlessStream(
      {
        sessionId: "stream-binding-session",
        expandFileRefs: false,
      },
      deps,
    );

    const turnBindingSnapshots = snapshots.filter(
      (entry) => entry.type === TURN_BINDING_EVENT,
    );
    expect(turnBindingSnapshots).toHaveLength(2);
    expect(
      turnBindingSnapshots.every((entry) => entry.type === TURN_BINDING_EVENT),
    ).toBe(true);
    const turns = TurnBindingLog.fromJSON(
      turnBindingSnapshots.at(-1).data,
    ).list();
    expect(turns).toHaveLength(2);
    expect(turns[0].toolCallIds).toEqual(["provider-stream-call-1"]);
    expect(turns[1].toolCallIds).toEqual([]);
    expect(turns[1].coverage).toBe("full");
  });

  it("stops the stream when a critical turn-binding snapshot cannot persist", async () => {
    const deps = baseDeps({
      agentLoop: async function* () {
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      },
      input: input({ type: "user", text: "one" }),
      sessionExists: () => false,
      startSession: () => {},
      appendUserMessage: () => {},
      appendAssistantMessage: () => {},
      rebuildMessages: () => [],
      readEvents: () => [],
      appendEvent: (_sessionId, type) => {
        if (type === TURN_BINDING_EVENT) {
          throw new Error("binding lock unavailable");
        }
      },
      loadSideEffectLedger: () => null,
    });

    const outcome = await runAgentHeadlessStream(
      {
        sessionId: "stream-binding-session",
        expandFileRefs: false,
      },
      deps,
    );

    expect(outcome.exitCode).toBe(1);
    const events = parseEmitted(deps._lines);
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "recovery_degraded",
          component: "turn_binding",
          error: expect.stringMatching(/binding lock unavailable/),
        }),
        expect.objectContaining({
          type: "result",
          subtype: "error",
          is_error: true,
          error: expect.stringMatching(/binding lock unavailable/),
        }),
      ]),
    );
  });

  it("does not start a turn when persisted turn bindings cannot be read", async () => {
    let loopStarted = false;
    const deps = baseDeps({
      agentLoop: async function* () {
        loopStarted = true;
        yield { type: "response-complete", content: "must-not-run" };
      },
      input: input({ type: "user", text: "one" }),
      sessionExists: () => true,
      readSessionHostResumeState: () =>
        verifiedResume([], "stream-binding-session"),
      readEvents: () => {
        throw new Error("binding transcript unreadable");
      },
      loadSideEffectLedger: () => null,
    });

    const outcome = await runAgentHeadlessStream(
      {
        sessionId: "stream-binding-session",
        expandFileRefs: false,
      },
      deps,
    );

    expect(outcome.exitCode).toBe(1);
    expect(loopStarted).toBe(false);
    expect(
      parseEmitted(deps._lines).find(
        (event) =>
          event.type === "recovery_degraded" &&
          event.component === "turn_binding",
      )?.error,
    ).toMatch(/binding transcript unreadable/);
  });
});
