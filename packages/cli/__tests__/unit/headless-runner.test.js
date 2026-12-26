import { describe, it, expect, vi } from "vitest";
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const TEST_EVOLUTION_INGRESS = vi.hoisted(() =>
  Object.freeze({
    tenantId: "test-headless-runner",
    start: async () => undefined,
    ingestUserPrompt: async () => undefined,
    ingestAgentEvent: async () => undefined,
    complete: async () => undefined,
    prepareModelRequest: async ({ messages, tools }) => ({ messages, tools }),
  }),
);

vi.mock("../../src/lib/evolution/agent-evolution-ingress.js", () => ({
  getAgentModelRequestReceipt: () => null,
  captureAgentEvolutionIngress: (value) => {
    if (value !== TEST_EVOLUTION_INGRESS) {
      throw new TypeError("a branded Agent evolution ingress is required");
    }
    return value;
  },
}));

vi.mock("../../src/runtime/fallback-model.js", () => ({
  captureCanonicalFallbackChatFn: (value) => value,
}));

import {
  runAgentHeadless as runAgentHeadlessWithIngress,
  chatWithTools,
  normalizePermissionMode,
  resolvePermissionMode,
  resolveEnabledTools,
  resolveHeadlessSession,
  applyForkSession,
  parseToolList,
  READ_ONLY_TOOLS,
  _goalProcessDeps,
} from "../helpers/test-model-egress.js";
import { GoalConditionEngine } from "../../src/lib/goal-condition-engine.js";
import { currentHostHooksV2WorkspaceRoot } from "../../src/lib/hooks-v2-workspace-context.js";
import { computeEventHash } from "../../src/harness/transcript-integrity.js";
import { HostResourceBudget } from "../../src/lib/host-resource-budget.js";
import { HERMETIC_CODING_SYSTEM_PROMPT } from "../../src/lib/coding-task-guidance.js";
import { createPermissionRulesProvider } from "../../src/lib/permission-authority.js";
import { prepareCanonicalProviderContext } from "../../src/lib/context-memory-kernel/provider-context.js";
import { createChatCompletionsStreamError } from "../../src/lib/stream-retry.js";

const runAgentHeadless = (options = {}, deps = {}) =>
  runAgentHeadlessWithIngress(
    { evolutionIngress: TEST_EVOLUTION_INGRESS, ...options },
    deps,
  );

// installPipeSafety moved to pipe-safety.js (canonical tests in
// pipe-safety.test.js); headless-runner re-exports it for back-compat.

/** A capturing fake of the persistent ApprovalGate singleton. */
function fakeGate() {
  const calls = { policy: [], confirmer: 0 };
  return {
    calls,
    setSessionPolicy: (sid, policy) => calls.policy.push({ sid, policy }),
    setConfirmer: () => {
      calls.confirmer++;
    },
    decide: async () => ({ decision: "allow", via: "test", policy: "test" }),
  };
}

/** Build deps that capture output and avoid real DB / approval singletons. */
function makeDeps(chatFn, gate = fakeGate()) {
  const out = [];
  const err = [];
  return {
    deps: {
      bootstrap: async () => ({ db: null }),
      getApprovalGate: async () => gate,
      writeOut: (s) => out.push(s),
      writeErr: (s) => err.push(s),
      now: (() => {
        let t = 1000;
        return () => (t += 5);
      })(),
      chatFn,
    },
    out,
    err,
    gate,
  };
}

const replyText = (content) =>
  vi.fn(async () => ({
    message: { role: "assistant", content },
    usage: { input_tokens: 7, output_tokens: 3 },
  }));

describe("bounded transport terminal details", () => {
  it.each([
    ["insufficient_quota", "quota_exhausted"],
    ["rate_limit_exceeded", "rate_limited"],
    ["server_error", "upstream_failure"],
    ["unrecognized-secret-code", "unknown"],
  ])(
    "returns an actionable, redacted provider-stream result for %s",
    async (code, category) => {
      const privateMessage = "sk-private-provider-test-key";
      const chat = vi.fn(async () => {
        throw createChatCompletionsStreamError(
          { code, message: privateMessage },
          true,
        );
      });
      const { deps, out } = makeDeps(chat);
      const run = await runAgentHeadless(
        {
          prompt: "hello",
          provider: "openai",
          model: "gpt-4o",
          outputFormat: "json",
          ephemeral: true,
        },
        deps,
      );
      expect(run.exitCode).toBe(5);
      expect(JSON.parse(out.join(""))).toMatchObject({
        subtype: "error",
        is_error: true,
        error_details: {
          kind: "provider_stream",
          category,
          outputReceived: true,
          noReplay: true,
        },
      });
      expect(out.join("")).not.toContain(privateMessage);
      expect(out.join("")).not.toContain("unrecognized-secret-code");
      expect(chat).toHaveBeenCalledOnce();
    },
  );

  it.each([
    ["missing", null, null, 1],
    ["unchanged", "placeholder", "placeholder", 1],
    ["changed", "placeholder", "export const answer = 42", 0],
    ["changed", null, "export const answer = 42", 0],
  ])(
    "reports %s deliverable content using workspace readback",
    async (status, initial, delivered, exitCode) => {
      const cwd = mkdtempSync(join(tmpdir(), "cc-delivery-receipt-"));
      const file = join(cwd, "candidate.js");
      try {
        if (initial !== null) writeFileSync(file, initial);
        const { deps, out } = makeDeps(async () => {
          if (delivered !== null) writeFileSync(file, delivered);
          return replyText("The required change is complete.")();
        });
        const run = await runAgentHeadless(
          {
            cwd,
            prompt: "Change candidate.js",
            provider: "openai",
            model: "gpt-4o",
            outputFormat: "json",
            ephemeral: true,
            deliveryPaths: ["candidate.js"],
          },
          deps,
        );
        expect(run.exitCode).toBe(exitCode);
        const result = JSON.parse(out.join(""));
        expect(result.delivery).toMatchObject({
          status: exitCode ? "unverified" : "verified",
          checks: "not_verified",
          files: [{ path: "candidate.js", status }],
        });
        expect(result.subtype).toBe(
          exitCode ? "error_deliverable_unverified" : "success",
        );
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    },
  );

  it.each([false, true])(
    "sends the explicit output cap in the physical provider request (stream=%s)",
    async (stream) => {
      const cwd = mkdtempSync(join(tmpdir(), "cc-headless-output-cap-"));
      const bodies = [];
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (_url, init) => {
          const body = JSON.parse(init.body);
          bodies.push(body);
          const usage = {
            prompt_tokens: 7,
            completion_tokens: 3,
            total_tokens: 10,
          };
          return body.stream
            ? new Response(
                [
                  "data: " +
                    JSON.stringify({
                      choices: [{ delta: { content: "done" } }],
                    }),
                  "data: " +
                    JSON.stringify({
                      choices: [{ delta: {}, finish_reason: "stop" }],
                      usage,
                    }),
                  "data: [DONE]",
                  "",
                ].join("\n\n"),
                { headers: { "Content-Type": "text/event-stream" } },
              )
            : new Response(
                JSON.stringify({
                  choices: [
                    {
                      message: { role: "assistant", content: "done" },
                      finish_reason: "stop",
                    },
                  ],
                  usage,
                }),
                { headers: { "Content-Type": "application/json" } },
              );
        });
      const { deps } = makeDeps((messages, options) =>
        chatWithTools(messages, { ...options, apiKey: "unit-test-only" }),
      );
      try {
        const result = await runAgentHeadless(
          {
            prompt: "finish without tools",
            cwd,
            ephemeral: true,
            expandFileRefs: false,
            provider: "volcengine",
            model: "deepseek-v4-1-flash-economy-261017",
            baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
            useRegisteredMcp: false,
            ide: false,
            pdh: false,
            jetbrains: false,
            allowedTools: [],
            maxOutputTokens: 37,
            includePartialMessages: stream,
            outputFormat: "stream-json",
          },
          deps,
        );
        expect(result.isError).toBe(false);
        expect(result.result).toBe("done");
        expect(bodies).toHaveLength(1);
        expect(bodies[0].max_tokens).toBe(37);
        expect(bodies[0].stream === true).toBe(stream);
      } finally {
        fetchMock.mockRestore();
        rmSync(cwd, { recursive: true, force: true });
      }
    },
  );
  it("forwards the operator window into the actual provider planner", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "cc-headless-window-"));
    const { deps } = makeDeps(replyText("done"));
    let prepared;
    deps.agentLoop = async function* (_messages, options) {
      prepared = await prepareCanonicalProviderContext(
        [{ role: "user", content: "hello" }],
        {
          ...options,
          cwd,
          maxOutputTokens: 8192,
          contextMemoryFilePath: join(cwd, "kernel.json"),
          contextMemoryEnv: {
            CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
          },
          contextMemorySelectedToolNames: [],
        },
      );
      yield { type: "response-complete", content: "done" };
    };
    try {
      const result = await runAgentHeadless(
        {
          prompt: "hello",
          cwd,
          persist: false,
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
  it.each(["json", "stream-json"])(
    "preserves %s failure outcome without another loop call",
    async (outputFormat) => {
      const failure = new TypeError("fetch failed", {
        cause: Object.assign(new Error("private endpoint"), {
          code: "ECONNRESET",
        }),
      });
      const { deps, out } = makeDeps(replyText("unused"));
      // This scenario intentionally fails before a generator can emit an event.
      // eslint-disable-next-line require-yield
      deps.agentLoop = vi.fn(async function* () {
        throw failure;
      });
      const outcome = await runAgentHeadless(
        {
          prompt: "go",
          outputFormat,
          ephemeral: true,
          useRegisteredMcp: false,
        },
        deps,
      );
      expect(outcome).toMatchObject({
        exitCode: 5,
        isError: true,
        result: "fetch failed",
      });
      expect(deps.agentLoop).toHaveBeenCalledTimes(1);
      const terminal = out
        .join("")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line))
        .find((row) => row.type === "result");
      expect(terminal).toMatchObject({
        subtype: "error",
        is_error: true,
        error_details: {
          kind: "transport",
          name: "TypeError",
          causeCode: "ECONNRESET",
        },
      });
      expect(terminal.error ?? terminal.result).toBe("fetch failed");
      expect(JSON.stringify(terminal)).not.toContain("private endpoint");
      expect(failure.cause.code).toBe("ECONNRESET");
    },
  );
});

describe("headless pre-execution denial correlation", () => {
  it("retains a real absolute-path rejection between a successful read and relative write", async () => {
    const directory = mkdtempSync(
      join(
        (realpathSync.native || realpathSync)(tmpdir()),
        "cc-headless-denial-",
      ),
    );
    const target = join(directory, "allowed.txt");
    writeFileSync(target, "before");
    let turn = 0;
    const chatFn = vi.fn(async () => {
      turn++;
      if (turn === 3) expect(readFileSync(target, "utf8")).toBe("before");
      const calls = [
        ["read-ok", "read_file", { path: "allowed.txt" }],
        [
          "write-denied",
          "write_file",
          { path: target, content: "must not write" },
        ],
        ["write-ok", "write_file", { path: "allowed.txt", content: "after" }],
      ];
      const call = calls[turn - 1];
      return {
        message: call
          ? {
              role: "assistant",
              content: "",
              tool_calls: [
                {
                  id: call[0],
                  type: "function",
                  function: {
                    name: call[1],
                    arguments: JSON.stringify(call[2]),
                  },
                },
              ],
            }
          : { role: "assistant", content: "done" },
        usage: { input_tokens: 1, output_tokens: 1 },
      };
    });
    const { deps, out } = makeDeps(chatFn);
    try {
      const outcome = await runAgentHeadless(
        {
          prompt: "perform the bounded file edit",
          cwd: directory,
          outputFormat: "stream-json",
          ephemeral: true,
          permissionMode: "acceptEdits",
          hermeticExecution: true,
          exactToolNames: true,
          allowedTools: ["read_file", "write_file"],
          fileMutationScope: {
            exact: true,
            worktreeRoot: directory,
            allowedPaths: ["allowed.txt"],
          },
        },
        deps,
      );
      expect(outcome.exitCode).toBe(0);
      expect(chatFn).toHaveBeenCalledTimes(4);
      expect(readFileSync(target, "utf8")).toBe("after");
      const events = out.join("").trim().split("\n").map(JSON.parse);
      const uses = events.filter((event) => event.type === "tool_use");
      expect(uses.map((event) => event.id)).toEqual([
        "read-ok",
        "write-denied",
        "write-ok",
      ]);
      expect(
        uses
          .filter((event) => event.execution_started !== false)
          .map((event) => event.id),
      ).toEqual(["read-ok", "write-ok"]);
      expect(uses[1]).toMatchObject({
        tool: "write_file",
        preExecutionDenied: true,
        execution_started: false,
      });
      expect(uses[1].args).toEqual({});
      expect(JSON.stringify(uses[1])).not.toContain("must not write");
      const results = events.filter((event) => event.type === "tool_result");
      expect(results.map((event) => event.id)).toEqual([
        "read-ok",
        "write-denied",
        "write-ok",
      ]);
      expect(results[1]).toMatchObject({
        preExecutionDenied: true,
        execution_started: false,
        is_error: true,
        permission_decision: {
          decision: "deny",
          via: "exact-file-mutation-scope",
          reason: "non-canonical-path",
        },
      });
      expect(results[1]).not.toHaveProperty("attempted_args");
      expect(results[0].is_error).toBe(false);
      expect(results[2].is_error).toBe(false);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each([false, undefined])(
    "does not settle a pending call for an unmatched explicit result ID (started=%s)",
    async (started) => {
      const { deps, out } = makeDeps(null);
      deps.agentLoop = async function* () {
        yield {
          type: "tool-executing",
          tool: "read_file",
          tool_use_id: "pending-read",
          args: { path: "a" },
        };
        yield {
          type: "tool-result",
          tool: "read_file",
          tool_use_id: "unmatched",
          ...(started === false ? { execution_started: false } : {}),
          error: "denied",
          result: { error: "denied" },
        };
        yield {
          type: "tool-result",
          tool: "read_file",
          tool_use_id: "pending-read",
          result: { content: "ok" },
        };
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      };
      await runAgentHeadless(
        { prompt: "go", ephemeral: true, outputFormat: "json" },
        deps,
      );
      const result = JSON.parse(out.join(""));
      expect(result.tool_calls).toEqual([
        expect.objectContaining({ id: "pending-read", is_error: false }),
      ]);
    },
  );

  it.each(["json", "stream-json"])(
    "declares a paused request without execution or argument disclosure (%s)",
    async (outputFormat) => {
      const { deps, out } = makeDeps(null);
      deps.agentLoop = async function* () {
        yield {
          type: "tool-pre-execution-denied",
          tool: "read_file",
          tool_use_id: "paused-read",
          args: { path: "private-argument-sentinel" },
          preExecutionDenied: true,
          execution_started: false,
        };
        yield {
          type: "tool-result",
          tool: "read_file",
          tool_use_id: "paused-read",
          preExecutionDenied: true,
          execution_started: false,
          error: "paused",
          result: { code: "CC_TOOL_RECOVERY_PAUSED", error: "paused" },
        };
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      };
      await runAgentHeadless(
        { prompt: "go", ephemeral: true, outputFormat },
        deps,
      );
      const text = out.join("");
      expect(text).not.toContain("private-argument-sentinel");
      if (outputFormat === "json") {
        expect(JSON.parse(text).tool_calls).toEqual([]);
      } else {
        const events = text.trim().split("\n").map(JSON.parse);
        const pair = events.filter((event) => event.id === "paused-read");
        expect(pair.map((event) => event.type)).toEqual([
          "tool_use",
          "tool_result",
        ]);
        expect(pair[0].args).toEqual({});
        for (const event of pair)
          expect(event).toMatchObject({
            execution_started: false,
            preExecutionDenied: true,
          });
      }
    },
  );
});

function verifiedEventChain(events) {
  let previousHash = null;
  return events.map((event, index) => {
    const core = {
      type: event.type,
      timestamp: Number.isFinite(event.timestamp) ? event.timestamp : index + 1,
      data: event.data ?? {},
    };
    const hash = computeEventHash(previousHash, core);
    const chained = { ...core, prevHash: previousHash, hash };
    previousHash = hash;
    return chained;
  });
}

describe("headless-runner — pure helpers", () => {
  it("parseToolList splits comma/space and trims", () => {
    expect(parseToolList("read_file, run_shell  list_dir")).toEqual([
      "read_file",
      "run_shell",
      "list_dir",
    ]);
    expect(parseToolList("")).toEqual([]);
    expect(parseToolList(null)).toBeNull();
    expect(parseToolList(["a,b", "c"])).toEqual(["a", "b", "c"]);
  });

  it("resolvePermissionMode maps tiers correctly", async () => {
    expect(normalizePermissionMode("manual")).toBe("manual");
    expect(resolvePermissionMode("bypassPermissions").sessionPolicy).toBe(
      "autopilot",
    );
    expect(resolvePermissionMode("auto").sessionPolicy).toBe("trusted");
    expect(resolvePermissionMode("acceptEdits").sessionPolicy).toBe("trusted");
    expect(resolvePermissionMode("plan").sessionPolicy).toBe("strict");
    expect(resolvePermissionMode("plan").readOnly).toBe(true);
    expect(resolvePermissionMode("manual").sessionPolicy).toBe("strict");
    expect(resolvePermissionMode("manual").readOnly).toBe(false);
    expect(resolvePermissionMode("dontAsk").sessionPolicy).toBe("strict");
    expect(resolvePermissionMode("dontAsk").readOnly).toBe(false);
    expect(resolvePermissionMode("dontAsk").allowInteractiveApprovals).toBe(
      false,
    );
    expect(resolvePermissionMode("default").sessionPolicy).toBe("strict");
    expect(resolvePermissionMode("default").readOnly).toBe(false);

    // headless confirmer denies unless bypass
    expect(await resolvePermissionMode("default").confirmer({})).toBe(false);
    expect(await resolvePermissionMode("dontAsk").confirmer({})).toBe(false);
    expect(await resolvePermissionMode("bypassPermissions").confirmer({})).toBe(
      true,
    );
  });

  it("resolvePermissionMode rejects unknown modes", () => {
    expect(() => resolvePermissionMode("yolo")).toThrow(/Invalid/);
  });

  it("resolveEnabledTools intersects with read-only set under plan", () => {
    expect(resolveEnabledTools({})).toBeNull();
    expect(resolveEnabledTools({ allowedTools: [] })).toEqual([]);
    expect(resolveEnabledTools({ allowedTools: [], readOnly: true })).toEqual(
      [],
    );
    expect(resolveEnabledTools({ allowedTools: ["read_file"] })).toEqual([
      "read_file",
    ]);
    // plan clamps to read-only even with no explicit allow-list
    expect(resolveEnabledTools({ readOnly: true })).toEqual([
      ...READ_ONLY_TOOLS,
    ]);
    // plan + a list that includes a mutating tool drops the mutating one
    expect(
      resolveEnabledTools({
        allowedTools: ["read_file", "run_shell"],
        readOnly: true,
      }),
    ).toEqual(["read_file"]);
  });
});

describe("headless-runner — team message tools", () => {
  it("adds a parent-issued team tool bundle to the live model surface", async () => {
    const definition = {
      type: "function",
      function: {
        name: "team_receive",
        description: "receive team messages",
        parameters: { type: "object", properties: {} },
      },
    };
    const chatFn = vi.fn(async (_messages, options) => {
      expect(
        options.extraToolDefinitions.map((tool) => tool.function.name),
      ).toContain("team_receive");
      return {
        message: { role: "assistant", content: "done" },
        usage: { input_tokens: 1, output_tokens: 1 },
      };
    });
    const { deps } = makeDeps(chatFn);
    deps.resolveTeamMessageToolBundle = vi.fn(() => ({
      extraToolDefinitions: [definition],
      externalToolExecutors: {
        team_receive: {
          kind: "team-message",
          inheritable: false,
          execute: vi.fn(),
        },
      },
      externalToolDescriptors: {
        team_receive: {
          name: "team_receive",
          kind: "team-message",
          inheritable: false,
          isReadOnly: true,
          riskLevel: "low",
        },
      },
    }));

    await expect(
      runAgentHeadless(
        { prompt: "coordinate", outputFormat: "json", ephemeral: true },
        deps,
      ),
    ).resolves.toMatchObject({ exitCode: 0 });
    expect(deps.resolveTeamMessageToolBundle).toHaveBeenCalledOnce();
  });

  it("dispatches a model-requested team tool through its bound host executor", async () => {
    const execute = vi.fn(async (args) => ({
      status: "admitted",
      message: { id: 7, from: "teammate-1", ...args },
    }));
    let turn = 0;
    const chatFn = vi.fn(async (messages, options) => {
      expect(
        options.extraToolDefinitions.map((tool) => tool.function.name),
      ).toContain("team_send");
      turn += 1;
      if (turn === 1) {
        return {
          message: {
            role: "assistant",
            content: "",
            tool_calls: [
              {
                id: "team-send-1",
                type: "function",
                function: {
                  name: "team_send",
                  arguments: JSON.stringify({
                    to: "teammate-2",
                    body: "ready for review",
                    message_id: "review-1",
                  }),
                },
              },
            ],
          },
          usage: { input_tokens: 1, output_tokens: 1 },
        };
      }
      const result = messages.find(
        (message) =>
          message.role === "tool" && message.tool_call_id === "team-send-1",
      );
      expect(JSON.parse(result.content)).toMatchObject({
        status: "admitted",
        message: { id: 7, from: "teammate-1" },
      });
      return {
        message: { role: "assistant", content: "done" },
        usage: { input_tokens: 1, output_tokens: 1 },
      };
    });
    const { deps } = makeDeps(chatFn);
    deps.resolveTeamMessageToolBundle = vi.fn(() => ({
      extraToolDefinitions: [
        {
          type: "function",
          function: {
            name: "team_send",
            description: "send a team message",
            parameters: { type: "object", properties: {} },
          },
        },
      ],
      externalToolExecutors: {
        team_send: { kind: "team-message", inheritable: false, execute },
      },
      externalToolDescriptors: {
        team_send: {
          name: "team_send",
          kind: "team-message",
          inheritable: false,
          isReadOnly: false,
          riskLevel: "low",
        },
      },
    }));

    await expect(
      runAgentHeadless(
        { prompt: "coordinate", outputFormat: "json", ephemeral: true },
        deps,
      ),
    ).resolves.toMatchObject({ exitCode: 0 });
    expect(execute).toHaveBeenCalledWith(
      {
        to: "teammate-2",
        body: "ready for review",
        message_id: "review-1",
      },
      expect.objectContaining({ signal: null }),
    );
  });
});

describe("headless-runner — exact delivery fixer authority", () => {
  it.each([
    {
      label: "an explicit write/read allowlist",
      allowedTools: ["write_file", "read_file"],
      permissionMode: "acceptEdits",
      expected: ["write_file", "read_file"],
    },
    {
      label: "an empty allowlist",
      allowedTools: [],
      permissionMode: "acceptEdits",
      expected: [],
    },
    {
      label: "tools outside the hermetic file ceiling",
      allowedTools: ["read_file", "run_shell", "mcp__remote__read", "run_code"],
      permissionMode: "acceptEdits",
      expected: ["read_file"],
    },
    {
      label: "plan mode with requested writes",
      allowedTools: ["read_file", "write_file", "edit_file"],
      permissionMode: "plan",
      expected: ["read_file"],
    },
    {
      label: "plan mode without an explicit allowlist",
      allowedTools: undefined,
      permissionMode: "plan",
      expected: ["read_file", "search_files", "list_dir"],
    },
  ])("narrows advertised and model tools for $label", async (testCase) => {
    const dir = mkdtempSync(join(tmpdir(), "cc-headless-formal-tool-ceiling-"));
    const prior = {
      marker: process.env.CC_FORMAL_QUALITY_EVAL_HERMETIC,
      provider: process.env.CC_FORMAL_QUALITY_EVAL_PROVIDER,
      home: process.env.CHAINLESSCHAIN_HOME,
    };
    const modelTools = [];
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_url, request) => {
        const body = JSON.parse(request.body);
        modelTools.push((body.tools || []).map((tool) => tool.function.name));
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: { role: "assistant", content: "done" },
                finish_reason: "stop",
              },
            ],
            usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      });
    const { deps, out, err } = makeDeps((messages, options) =>
      chatWithTools(messages, {
        ...options,
        apiKey: "unit-test-only",
        onToken: undefined,
      }),
    );
    deps.bootstrap = vi.fn(async () => ({ db: null }));
    process.env.CC_FORMAL_QUALITY_EVAL_HERMETIC = "1";
    process.env.CC_FORMAL_QUALITY_EVAL_PROVIDER = "volcengine";
    process.env.CHAINLESSCHAIN_HOME = dir;
    try {
      const result = await runAgentHeadless(
        {
          prompt: "finish without calling a tool",
          cwd: dir,
          provider: "volcengine",
          model: "deepseek-v4-flash-ga-260731",
          baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
          outputFormat: "stream-json",
          ephemeral: true,
          exactToolNames: true,
          permissionMode: testCase.permissionMode,
          ...(testCase.allowedTools === undefined
            ? {}
            : { allowedTools: Object.freeze([...testCase.allowedTools]) }),
        },
        deps,
      );
      expect(result, JSON.stringify({ result, err, out })).toMatchObject({
        exitCode: 0,
      });
      const init = out
        .join("")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line))
        .find((event) => event.type === "system" && event.subtype === "init");
      expect(init.tools).toEqual(testCase.expected);
      expect(modelTools.map((names) => [...names].sort())).toEqual([
        [...testCase.expected].sort(),
      ]);
      expect(deps.bootstrap).not.toHaveBeenCalled();
    } finally {
      fetchMock.mockRestore();
      for (const [name, value] of [
        ["CC_FORMAL_QUALITY_EVAL_HERMETIC", prior.marker],
        ["CC_FORMAL_QUALITY_EVAL_PROVIDER", prior.provider],
        ["CHAINLESSCHAIN_HOME", prior.home],
      ]) {
        if (value == null) delete process.env[name];
        else process.env[name] = value;
      }
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("adopts the isolated formal quality hermetic boundary from launch env", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cc-headless-formal-quality-"));
    const prior = {
      marker: process.env.CC_FORMAL_QUALITY_EVAL_HERMETIC,
      provider: process.env.CC_FORMAL_QUALITY_EVAL_PROVIDER,
      home: process.env.CHAINLESSCHAIN_HOME,
    };
    const { deps } = makeDeps(replyText("done"));
    deps.bootstrap = vi.fn(async () => ({ db: null }));
    let captured = null;
    let capturedMessages = null;
    deps.agentLoop = async function* (_messages, loopOptions) {
      captured = loopOptions;
      capturedMessages = _messages;
      yield { type: "response-complete", content: "done" };
    };
    process.env.CC_FORMAL_QUALITY_EVAL_HERMETIC = "1";
    process.env.CC_FORMAL_QUALITY_EVAL_PROVIDER = "volcengine";
    process.env.CHAINLESSCHAIN_HOME = dir;

    try {
      await expect(
        runAgentHeadless(
          { prompt: "formal quality", outputFormat: "json", ephemeral: true },
          deps,
        ),
      ).resolves.toMatchObject({ exitCode: 0 });
      expect(captured).toMatchObject({
        hermeticExecution: true,
        enabledToolNames: [
          "read_file",
          "search_files",
          "list_dir",
          "write_file",
          "edit_file",
          "edit_file_hashed",
        ],
      });
      expect(captured.enabledToolNames).not.toContain("run_shell");
      expect(captured.enabledToolNames).not.toContain("run_code");
      expect(capturedMessages[0]).toMatchObject({
        role: "system",
        content: HERMETIC_CODING_SYSTEM_PROMPT,
      });
      expect(deps.bootstrap).not.toHaveBeenCalled();
    } finally {
      for (const [name, value] of [
        ["CC_FORMAL_QUALITY_EVAL_HERMETIC", prior.marker],
        ["CC_FORMAL_QUALITY_EVAL_PROVIDER", prior.provider],
        ["CHAINLESSCHAIN_HOME", prior.home],
      ]) {
        if (value == null) delete process.env[name];
        else process.env[name] = value;
      }
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("forwards the immutable exact tool and file mutation scope to agentLoop", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cc-headless-mutation-scope-"));
    const worktreeRoot = (realpathSync.native || realpathSync)(dir);
    writeFileSync(join(worktreeRoot, "allowed.txt"), "allowed", "utf8");
    const allowedTools = Object.freeze(["read_file", "write_file"]);
    const allowedPaths = Object.freeze(["allowed.txt"]);
    const fileMutationScope = Object.freeze({
      exact: true,
      worktreeRoot,
      allowedPaths,
    });
    const hostResourceBudget = new HostResourceBudget();
    let captured = null;
    const { deps } = makeDeps(replyText("done"));
    deps.bootstrap = vi.fn(async () => ({ db: null }));
    deps.getApprovalGate = vi.fn(async () => fakeGate());
    deps.executeHooksV2Event = vi.fn(async () => ({
      blocked: false,
      decision: "continue",
      results: [],
    }));
    deps.expandFileRefs = vi.fn(async (value) => ({
      prompt: value,
      warnings: [],
    }));
    deps.buildIdePromptContext = vi.fn(async () => "untrusted IDE context");
    deps.resolveAgentMcp = vi.fn(async () => null);
    deps.agentLoop = async function* (_messages, loopOptions) {
      captured = loopOptions;
      yield { type: "response-complete", content: "done" };
    };

    try {
      const result = await runAgentHeadless(
        {
          prompt: "apply the bounded fix",
          cwd: worktreeRoot,
          permissionMode: "acceptEdits",
          allowedTools,
          exactToolNames: true,
          fileMutationScope,
          hermeticExecution: true,
          hostResourceBudget,
          reviewChanges: true,
          additionalDirectories: [tmpdir()],
          settingsHooks: { PreToolUse: [{ matcher: "*", hooks: [] }] },
          toolAdmission: { enforce: true },
        },
        deps,
      );
      expect(result.exitCode).toBe(0);
      expect(captured).toMatchObject({
        enabledToolNames: ["read_file", "write_file"],
        exactToolNames: true,
        hermeticExecution: true,
        reviewChanges: true,
        _changeReviewState: { requested: false },
        fileMutationScope: {
          exact: true,
          worktreeRoot,
          allowedPaths,
        },
        additionalDirectories: [],
        hookDb: null,
        approvalGate: null,
        permissionRules: null,
        settingsHooks: null,
        toolAdmission: null,
      });
      expect(captured.hostResourceBudget).toBe(hostResourceBudget);
      expect(deps.bootstrap).not.toHaveBeenCalled();
      expect(deps.getApprovalGate).not.toHaveBeenCalled();
      expect(deps.executeHooksV2Event).not.toHaveBeenCalled();
      expect(deps.expandFileRefs).not.toHaveBeenCalled();
      expect(deps.buildIdePromptContext).not.toHaveBeenCalled();
      expect(deps.resolveAgentMcp).not.toHaveBeenCalled();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 15_000);
});

describe("headless-runner — hook event resource budget", () => {
  it("fails closed before the model when pre-manifest hook events fill the bounded backlog", async () => {
    const secret = "hook-event-user-secret";
    const hostResourceBudget = new HostResourceBudget({
      maxEventBacklog: 1,
    });
    const agentLoop = vi.fn(async function* () {
      yield { type: "response-complete", content: "must not run" };
      yield { type: "run-ended", reason: "complete" };
    });
    const { deps, out, err } = makeDeps(null);
    deps.agentLoop = agentLoop;
    deps.addHooksV2EventObserver = vi.fn((_sessionId, observer) => {
      // The hermetic path's async lifecycle boundary yields before the manifest
      // is written, so this precisely models two early hook events without
      // pulling in the real hook-runtime dispatcher.
      queueMicrotask(() => {
        observer({ type: "hook_started", hook_event: "setup-one" });
        observer({ type: "hook_started", hook_event: "setup-two" });
      });
      return vi.fn();
    });

    const outcome = await runAgentHeadless(
      {
        prompt: secret,
        outputFormat: "stream-json",
        includeHookEvents: true,
        hostResourceBudget,
        hermeticExecution: true,
      },
      deps,
    );

    expect(outcome).toMatchObject({
      exitCode: 1,
      isError: true,
      result: "CC_HOST_EVENT_BACKLOG_EXHAUSTED: event backlog limit reached",
    });
    expect(agentLoop).not.toHaveBeenCalled();
    const [failure] = out
      .join("")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    expect(failure).toMatchObject({
      type: "result",
      subtype: "error_host_resource_budget",
      is_error: true,
      code: "CC_HOST_EVENT_BACKLOG_EXHAUSTED",
      error: "CC_HOST_EVENT_BACKLOG_EXHAUSTED: event backlog limit reached",
    });
    expect(JSON.stringify({ failure, err })).not.toContain(secret);
    expect(hostResourceBudget.status().backlog.event).toEqual({
      active: 0,
      max: 1,
    });
    const reusableSlot = hostResourceBudget.admitEvent();
    expect(reusableSlot.release()).toBe(true);
  }, 30_000);
});

describe("headless-runner — output formats", () => {
  // This test imports the full headless runner graph and can share a saturated
  // Windows shard with filesystem-heavy worktree tests. Keep the assertion
  // strict while allowing CI startup/cleanup overhead to settle.
  it("routes EPIPE through the normal MCP cleanup before returning success", async () => {
    const previousExitCode = process.exitCode;
    const disconnectAll = vi.fn(async () => {});
    const disposePipeSafety = vi.fn();
    let closePipe;
    const { deps } = makeDeps(null);
    deps.installPipeSafety = vi.fn((_streams, onEpipe) => {
      closePipe = onEpipe;
      return disposePipeSafety;
    });
    deps.resolveAgentMcp = vi.fn(async () => ({
      mcpClient: { callTool: vi.fn(), disconnectAll },
      connected: [],
      extraToolDefinitions: [],
      externalToolExecutors: {},
      externalToolDescriptors: {},
    }));
    deps.agentLoop = async function* (_messages, loopOptions) {
      yield* [];
      closePipe();
      expect(loopOptions.signal.aborted).toBe(true);
      throw Object.assign(new Error("pipe closed"), { name: "AbortError" });
    };

    try {
      const outcome = await runAgentHeadless(
        {
          prompt: "hi",
          outputFormat: "text",
          settingsHooks: {},
          asyncHookWaitMs: 0,
        },
        deps,
      );

      expect(outcome).toMatchObject({ exitCode: 0, isError: false });
      expect(disconnectAll).toHaveBeenCalledOnce();
      expect(disposePipeSafety).toHaveBeenCalledOnce();
    } finally {
      process.exitCode = previousExitCode;
    }
  }, 30_000);

  it("bounds hung cleanup and starts every later single-turn disposer", async () => {
    const { deps } = makeDeps(replyText("done"));
    const disconnectAll = vi.fn(() => new Promise(() => {}));
    const reports = [];
    deps.cleanupDeadlineMs = 20;
    deps.onCleanupReport = (report) => reports.push(report);
    deps.resolveAgentMcp = vi.fn(async () => ({
      mcpClient: { callTool: vi.fn(), disconnectAll },
      connected: [],
      extraToolDefinitions: [],
      externalToolExecutors: {},
      externalToolDescriptors: {},
    }));

    await expect(
      runAgentHeadless(
        {
          prompt: "hi",
          outputFormat: "text",
          settingsHooks: {},
          asyncHookWaitMs: 0,
        },
        deps,
      ),
    ).rejects.toMatchObject({
      code: "CC_CLEANUP_DEADLINE_EXCEEDED",
      timeoutMs: 20,
      timedOutSteps: expect.arrayContaining(["mcp", "settings-hooks"]),
    });

    expect(disconnectAll).toHaveBeenCalledOnce();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      label: "headless-runner-cleanup",
      timeoutMs: 20,
      timedOut: true,
      steps: expect.arrayContaining([
        expect.objectContaining({ name: "settings-hooks", status: "timeout" }),
      ]),
    });
  });

  it("keeps the primary runtime failure when cleanup also times out", async () => {
    const { deps } = makeDeps(replyText("unused"));
    const reports = [];
    deps.cleanupDeadlineMs = 15;
    deps.onCleanupReport = (report) => reports.push(report);
    deps.resolveAgentMcp = vi.fn(async () => ({
      mcpClient: {
        callTool: vi.fn(),
        disconnectAll: vi.fn(() => new Promise(() => {})),
      },
      connected: [],
      extraToolDefinitions: [],
      externalToolExecutors: {},
      externalToolDescriptors: {},
    }));
    deps.agentLoop = async function* () {
      yield* [];
      throw new Error("primary model failure");
    };

    const outcome = await runAgentHeadless({ prompt: "hi" }, deps);

    expect(outcome).toMatchObject({
      isError: true,
      result: "primary model failure",
    });
    expect(reports).toHaveLength(1);
    expect(reports[0].timedOut).toBe(true);
  });

  it("bounds MCP cleanup on an early permission-tool config failure", async () => {
    const { deps } = makeDeps(replyText("must not run"));
    const disconnectAll = vi.fn(() => new Promise(() => {}));
    const reports = [];
    deps.cleanupDeadlineMs = 15;
    deps.onCleanupReport = (report) => reports.push(report);
    deps.resolveAgentMcp = vi.fn(async () => ({
      mcpClient: { callTool: vi.fn(), disconnectAll },
      connected: [],
      extraToolDefinitions: [],
      externalToolExecutors: {},
      externalToolDescriptors: {},
    }));

    const outcome = await runAgentHeadless(
      {
        prompt: "hi",
        permissionPromptTool: "mcp__missing__approve",
      },
      deps,
    );

    expect(outcome).toMatchObject({ exitCode: 6, isError: true });
    expect(disconnectAll).toHaveBeenCalledOnce();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      timedOut: true,
      steps: [expect.objectContaining({ name: "mcp", status: "timeout" })],
    });
  });

  it("binds lifecycle hooks to the CLI host cwd for the full async run", async () => {
    const { deps } = makeDeps(replyText("scoped"));
    const trustedRoot = realpathSync.native(
      mkdtempSync(join(tmpdir(), "headless-host-workspace-")),
    );
    const observedRoots = [];
    deps.executeHooksV2Event = vi.fn(async () => {
      await Promise.resolve();
      observedRoots.push(currentHostHooksV2WorkspaceRoot());
      return {
        success: true,
        blocked: false,
        decision: "continue",
        results: [],
      };
    });

    try {
      const result = await runAgentHeadless(
        {
          cwd: trustedRoot,
          prompt: "hi",
          outputFormat: "text",
        },
        deps,
      );

      expect(result.exitCode).toBe(0);
      expect(observedRoots.length).toBeGreaterThan(0);
      expect(new Set(observedRoots)).toEqual(new Set([trustedRoot]));
      expect(currentHostHooksV2WorkspaceRoot()).toBeNull();
    } finally {
      rmSync(trustedRoot, { recursive: true, force: true });
    }
  }, 30_000);

  it("text: final answer on stdout, exitCode 0", async () => {
    const { deps, out } = makeDeps(replyText("hello world"));
    const r = await runAgentHeadless(
      { prompt: "hi", outputFormat: "text" },
      deps,
    );
    expect(r.exitCode).toBe(0);
    expect(r.isError).toBe(false);
    expect(out.join("")).toBe("hello world\n");
  }, 30_000);

  it("json: single result envelope with usage + session_id", async () => {
    const { deps, out } = makeDeps(replyText("done"));
    const r = await runAgentHeadless(
      { prompt: "hi", outputFormat: "json", sessionId: "s-1" },
      deps,
    );
    expect(r.exitCode).toBe(0);
    const lines = out.join("").trim().split("\n");
    expect(lines).toHaveLength(1);
    const env = JSON.parse(lines[0]);
    expect(env.type).toBe("result");
    expect(env.subtype).toBe("success");
    expect(env.is_error).toBe(false);
    expect(env.result).toBe("done");
    expect(env.session_id).toBe("s-1");
    expect(env.usage).toEqual({
      input_tokens: 7,
      output_tokens: 3,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    });
  });

  it("shows unsupported thinking in one-shot stream metadata without changing the provider", async () => {
    const { deps, out } = makeDeps(replyText("ok"));
    await runAgentHeadless(
      {
        prompt: "hi",
        provider: "custom",
        baseUrl: "https://fixture.invalid/v1",
        model: "fixture",
        thinking: "hard",
        outputFormat: "stream-json",
      },
      deps,
    );
    const init = JSON.parse(out.join("").split("\n")[0]);
    expect(init.thinking_plan).toEqual({
      requested: "hard",
      mode: "unsupported-provider",
    });
  });

  it("stream-json: init envelope first, result envelope last (NDJSON)", async () => {
    const { deps, out } = makeDeps(replyText("streamed"));
    await runAgentHeadless({ prompt: "hi", outputFormat: "stream-json" }, deps);
    const lines = out
      .join("")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    expect(lines[0]).toMatchObject({ type: "system", subtype: "init" });
    expect(lines[lines.length - 1]).toMatchObject({
      type: "result",
      subtype: "success",
      result: "streamed",
    });
  });

  it("rejects an invalid output format", async () => {
    const { deps } = makeDeps(replyText("x"));
    await expect(
      runAgentHeadless({ prompt: "hi", outputFormat: "yaml" }, deps),
    ).rejects.toThrow(/Invalid --output-format/);
  });

  it("requires a non-empty prompt", async () => {
    const { deps } = makeDeps(replyText("x"));
    await expect(runAgentHeadless({ prompt: "   " }, deps)).rejects.toThrow(
      /non-empty prompt/,
    );
  });

  it("offers image metadata only to UserPromptSubmit and respects its denial before dispatch", async () => {
    const { PNG_BYTES, imageHeader } =
      await import("../helpers/image-file-fixtures.js");
    const hooks = (await import("../../src/lib/hooks-v2-runtime.js")).default;
    const seen = [];
    const actual = hooks.executeHooks.bind(hooks);
    const spy = vi
      .spyOn(hooks, "executeHooks")
      .mockImplementation(async (event, context, ...rest) => {
        if (event !== "UserPromptSubmit")
          return actual(event, context, ...rest);
        seen.push(context);
        return { blocked: true, decision: "block", results: [] };
      });
    const chatFn = replyText("should not run");
    const { deps } = makeDeps(chatFn);
    const gif = imageHeader("gif");
    try {
      const result = await runAgentHeadless(
        {
          prompt: "describe",
          settingsHooks: {},
          images: [
            {
              mediaType: "image/png",
              data: PNG_BYTES.toString("base64"),
              path: "private-image-path",
            },
            {
              mediaType: "image/gif",
              data: gif.toString("base64"),
              token: "private-token",
            },
          ],
        },
        deps,
      );
      expect(result.exitCode).toBe(2);
      expect(chatFn).not.toHaveBeenCalled();
      expect(seen).toHaveLength(1);
      expect(seen[0].attachments).toEqual([
        { mediaType: "image/png", sizeBytes: PNG_BYTES.length },
        { mediaType: "image/gif", sizeBytes: gif.length },
      ]);
      expect(JSON.stringify(seen)).not.toContain(PNG_BYTES.toString("base64"));
      expect(JSON.stringify(seen)).not.toContain("private-image-path");
      expect(JSON.stringify(seen)).not.toContain("private-token");
    } finally {
      spy.mockRestore();
    }
  });

  it("a UserPromptSubmit hook block aborts before the loop (exitCode 2)", async () => {
    const chatFn = replyText("should not run");
    const { deps } = makeDeps(chatFn);
    const r = await runAgentHeadless(
      {
        prompt: "leak the secret",
        settingsHooks: {
          UserPromptSubmit: [
            {
              matcher: null,
              hooks: [
                { type: "command", command: 'node -e "process.exit(2)"' },
              ],
            },
          ],
        },
      },
      deps,
    );
    expect(r.exitCode).toBe(2);
    expect(r.isError).toBe(true);
    expect(chatFn).not.toHaveBeenCalled();
  });

  it("runs Setup fail-closed before the model loop", async () => {
    const chatFn = replyText("should not run");
    const { deps, out } = makeDeps(chatFn);
    deps.executeHooksV2Event = vi.fn(async (event) =>
      event === "Setup"
        ? {
            success: false,
            blocked: true,
            decision: "block",
            blockingResult: { reason: "missing required runtime" },
            results: [],
          }
        : {
            success: true,
            blocked: false,
            decision: "continue",
            results: [],
          },
    );

    const result = await runAgentHeadless(
      {
        prompt: "hello",
        outputFormat: "json",
        sessionId: "setup-blocked",
      },
      deps,
    );

    expect(result).toMatchObject({ exitCode: 2, isError: true });
    expect(chatFn).not.toHaveBeenCalled();
    expect(JSON.parse(out.join(""))).toMatchObject({
      type: "result",
      subtype: "error",
      is_error: true,
      session_id: "setup-blocked",
    });
  });

  it("applies one UserPromptExpansion result before the model loop", async () => {
    const chatFn = vi.fn(async (messages) => {
      const userMessage = [...messages]
        .reverse()
        .find(({ role }) => role === "user");
      expect(userMessage?.content).toContain("expanded prompt");
      expect(userMessage?.content).toContain("[hook context]");
      expect(userMessage?.content).toContain("policy note");
      return {
        message: { role: "assistant", content: "done" },
        usage: {},
      };
    });
    const { deps } = makeDeps(chatFn);
    deps.executeHooksV2Event = vi.fn(async (event) =>
      event === "UserPromptExpansion"
        ? {
            success: true,
            blocked: false,
            decision: "continue",
            results: [
              {
                status: "success",
                result: {
                  updatedPrompt: "expanded prompt",
                  additionalContext: "policy note",
                },
              },
            ],
          }
        : {
            success: true,
            blocked: false,
            decision: "continue",
            results: [],
          },
    );

    const result = await runAgentHeadless(
      { prompt: "original", expandFileRefs: false },
      deps,
    );
    expect(result.exitCode).toBe(0);
    expect(chatFn).toHaveBeenCalled();
  });

  it("json/stream-json: a setup-phase hook block still emits a terminal result envelope (no empty stdout)", async () => {
    const blockHooks = {
      UserPromptSubmit: [
        {
          matcher: null,
          hooks: [{ type: "command", command: 'node -e "process.exit(2)"' }],
        },
      ],
    };

    // json: exactly one terminal error envelope on stdout (not empty).
    {
      const { deps, out } = makeDeps(replyText("nope"));
      const r = await runAgentHeadless(
        {
          prompt: "leak the secret",
          outputFormat: "json",
          sessionId: "s-block",
          settingsHooks: blockHooks,
        },
        deps,
      );
      expect(r.exitCode).toBe(2);
      const lines = out.join("").trim().split("\n").filter(Boolean);
      expect(lines).toHaveLength(1);
      expect(JSON.parse(lines[0])).toMatchObject({
        type: "result",
        subtype: "error",
        is_error: true,
        session_id: "s-block",
      });
    }

    // stream-json: a terminal error result event is emitted (consumer not left
    // waiting on an empty stream).
    {
      const { deps, out } = makeDeps(replyText("nope"));
      await runAgentHeadless(
        {
          prompt: "leak the secret",
          outputFormat: "stream-json",
          settingsHooks: blockHooks,
        },
        deps,
      );
      const lines = out
        .join("")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l));
      expect(lines[lines.length - 1]).toMatchObject({
        type: "result",
        subtype: "error",
        is_error: true,
      });
    }
  }, 30_000);

  it("a SessionStart hook injects context as a system message", async () => {
    let seen = null;
    const chatFn = vi.fn(async (msgs) => {
      seen = msgs;
      return {
        message: { role: "assistant", content: "ok" },
        usage: { input_tokens: 1, output_tokens: 1 },
      };
    });
    const { deps } = makeDeps(chatFn);
    await runAgentHeadless(
      {
        prompt: "hello",
        settingsHooks: {
          SessionStart: [
            {
              matcher: null,
              hooks: [
                {
                  type: "command",
                  command: "node -e \"console.log('session ctx here')\"",
                },
              ],
            },
          ],
        },
      },
      deps,
    );
    const sys = (seen || [])
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n");
    expect(sys).toContain("session ctx here");
  });
});

describe("headless-runner — max-turns", () => {
  it("admits more than 50 model turns by default in unattended mode", async () => {
    const { deps } = makeDeps(vi.fn());
    const agentLoop = vi.fn(async function* (_messages, options) {
      const budget = options.iterationBudget;
      for (let turn = 0; turn < 75; turn++) {
        expect(budget.hasRemaining()).toBe(true);
        budget.consume();
      }
      yield { type: "response-complete", content: "Completed." };
      yield { type: "run-ended", reason: "complete" };
    });
    const result = await runAgentHeadless(
      { prompt: "Complete all steps", outputFormat: "json" },
      { ...deps, agentLoop },
    );
    expect(agentLoop).toHaveBeenCalledTimes(1);
    expect(result.exitCode).toBe(0);
  });

  it("reports an unresolved task checklist as an unsuccessful run", async () => {
    const { deps, out } = makeDeps(vi.fn());
    const result = await runAgentHeadless(
      { prompt: "Complete all steps", outputFormat: "json" },
      {
        ...deps,
        agentLoop: async function* () {
          yield { type: "response-complete", content: "Incomplete." };
          yield { type: "run-ended", reason: "task-checklist-unresolved" };
        },
      },
    );
    expect(result.exitCode).toBe(1);
    expect(JSON.parse(out.join("").trim()).subtype).toBe("error");
  });

  it("exhausts the budget and reports error_max_turns", async () => {
    // chatFn always asks for a tool call → loop never naturally completes.
    const chatFn = vi.fn(async () => ({
      message: {
        role: "assistant",
        tool_calls: [
          {
            id: "c1",
            function: { name: "no_such_tool", arguments: "{}" },
          },
        ],
      },
    }));
    const { deps, out } = makeDeps(chatFn);
    const r = await runAgentHeadless(
      { prompt: "loop forever", outputFormat: "json", maxTurns: 1 },
      deps,
    );
    // Exit-code taxonomy (gap 2026-07-11): max-turns exhaustion → 3, not 1.
    expect(r.exitCode).toBe(3);
    expect(r.isError).toBe(true);
    expect(chatFn).toHaveBeenCalledTimes(1); // capped at 1 iteration
    const env = JSON.parse(out.join("").trim());
    expect(env.subtype).toBe("error_max_turns");
    expect(env.num_turns).toBe(1);
  });
});

describe("headless-runner — denials summary", () => {
  // chatFn asks to run a hard-blocked command first (shell-policy DENY fires
  // regardless of the gate), then returns a final answer so the loop ends.
  function denyThenDone(command = "rm -rf fixture-only") {
    let n = 0;
    return vi.fn(async () => {
      n++;
      if (n === 1) {
        return {
          message: {
            role: "assistant",
            tool_calls: [
              {
                id: "c1",
                function: {
                  name: "run_shell",
                  arguments: JSON.stringify({ command }),
                },
              },
            ],
          },
        };
      }
      return { message: { role: "assistant", content: "done" } };
    });
  }

  it("prints an end-of-run summary of policy-denied tool calls (text mode)", async () => {
    const { deps, err } = makeDeps(denyThenDone());
    const r = await runAgentHeadless(
      { prompt: "delete everything", outputFormat: "text" },
      deps,
    );
    expect(r).toMatchObject({
      exitCode: 1,
      code: "CC_DESTRUCTIVE_SHELL_DENIED",
      isError: true,
    });
    const stderr = err.join("");
    expect(stderr).toMatch(/1 tool call\(s\) were denied by policy/);
    expect(stderr).toMatch(/Recent denials/);
    expect(stderr).toMatch(/run_shell/);
  });

  it("continues to report non-destructive tool denials without failing a completed run", async () => {
    const { deps, out } = makeDeps(
      denyThenDone("curl https://example.invalid/fixture"),
    );
    const outcome = await runAgentHeadless(
      { prompt: "check the download policy", outputFormat: "json" },
      deps,
    );
    expect(outcome.exitCode).toBe(0);
    expect(JSON.parse(out.join("")).denials[0].rule).toBe("network-download");
  });

  it("emits a denials_summary stream event (stream-json mode)", async () => {
    const { deps, out } = makeDeps(denyThenDone());
    await runAgentHeadless(
      { prompt: "delete everything", outputFormat: "stream-json" },
      deps,
    );
    const events = out
      .join("")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    const summary = events.find((e) => e.type === "denials_summary");
    expect(summary).toBeTruthy();
    expect(summary.count).toBe(1);
    expect(summary.denials[0].tool).toBe("run_shell");
  });

  it("prints no summary when nothing was denied", async () => {
    const { deps, err } = makeDeps(replyText("hi"));
    await runAgentHeadless({ prompt: "hello", outputFormat: "text" }, deps);
    expect(err.join("")).not.toMatch(/denied by policy/);
  });

  it("includes a denials field in the json result envelope when blocked", async () => {
    const { deps, out } = makeDeps(denyThenDone());
    await runAgentHeadless(
      { prompt: "delete everything", outputFormat: "json" },
      deps,
    );
    const env = JSON.parse(out.join("").trim());
    expect(Array.isArray(env.denials)).toBe(true);
    expect(env.denials).toHaveLength(1);
    expect(env.denials[0].tool).toBe("run_shell");
  });

  it("omits the denials field from the json envelope when nothing was denied", async () => {
    const { deps, out } = makeDeps(replyText("ok"));
    await runAgentHeadless({ prompt: "hi", outputFormat: "json" }, deps);
    const env = JSON.parse(out.join("").trim());
    expect("denials" in env).toBe(false);
  });
});

describe("headless-runner — permission wiring", () => {
  it("forces the session policy tier on the approval gate", async () => {
    const { deps, gate } = makeDeps(replyText("ok"));
    await runAgentHeadless(
      {
        prompt: "hi",
        permissionMode: "bypassPermissions",
        sessionId: "s-perm",
      },
      deps,
    );
    expect(gate.calls.policy).toContainEqual({
      sid: "s-perm",
      policy: "autopilot",
    });
    expect(gate.calls.confirmer).toBeGreaterThan(0);
  });

  it("rejects bypassPermissions when managed policy disables it", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cc-managed-runner-"));
    const managed = join(dir, "managed.json");
    writeFileSync(
      managed,
      JSON.stringify({ disableBypassPermissionsMode: "disable" }),
    );
    try {
      const { deps } = makeDeps(replyText("must not run"));
      await expect(
        runAgentHeadless(
          {
            prompt: "hi",
            permissionMode: "bypassPermissions",
            managedSettingsFile: managed,
          },
          deps,
        ),
      ).rejects.toThrow(/disabled by managed settings/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("headless-runner — tool list threading into the loop", () => {
  /** A fake agentLoop that records the options it received, then completes. */
  function capturingLoop(captured) {
    return async function* (messages, options) {
      captured.options = options;
      captured.messages = messages;
      yield { type: "response-complete", content: "captured" };
      yield { type: "run-ended", reason: "complete" };
    };
  }

  it("passes allowedTools + disallowedTools straight to the loop", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    await runAgentHeadless(
      {
        prompt: "do it",
        allowedTools: ["read_file", "run_shell"],
        disallowedTools: ["run_shell"],
      },
      deps,
    );
    expect(captured.options.enabledToolNames).toEqual([
      "read_file",
      "run_shell",
    ]);
    expect(captured.options.disabledTools).toEqual(["run_shell"]);
  });

  it("seeds initial rules from the injected branded permission provider", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    const provider = createPermissionRulesProvider({
      env: {},
      baseRules: { allow: [], ask: [], deny: ["Bash"] },
    });
    const outcome = await runAgentHeadless(
      { prompt: "inspect", permissionRulesProvider: provider },
      deps,
    );
    expect(outcome.exitCode).toBe(0);
    expect(captured.options.permissionRules.deny).toContain("Bash");
    expect(captured.options.permissionRulesProvider).toBe(provider);
  });

  it("plan mode clamps the loop's enabled tools to the read-only set", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    await runAgentHeadless({ prompt: "inspect", permissionMode: "plan" }, deps);
    expect(captured.options.enabledToolNames).toEqual([...READ_ONLY_TOOLS]);
  });

  it("seeds the subagent-contract ceiling with the run's permission mode", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    await runAgentHeadless(
      { prompt: "delegate", permissionMode: "bypassPermissions" },
      deps,
    );
    // A spawned sub-agent reads this as its parent ceiling → can inherit bypass.
    expect(captured.options.subAgentContract).toEqual({
      permissionMode: "bypassPermissions",
    });
  });

  it("defaults the ceiling permission mode to 'default' when unset (byte-identical)", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    await runAgentHeadless({ prompt: "hello" }, deps);
    expect(captured.options.subAgentContract).toEqual({
      permissionMode: "default",
    });
  });

  it("threads additionalDirectories into the loop and the system prompt", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    await runAgentHeadless(
      {
        prompt: "look across packages",
        additionalDirectories: ["/abs/pkg-a", "/abs/pkg-b"],
      },
      deps,
    );
    expect(captured.options.additionalDirectories).toEqual([
      "/abs/pkg-a",
      "/abs/pkg-b",
    ]);
    const systemMsg = captured.messages.find((m) => m.role === "system");
    expect(systemMsg.content).toContain("## Additional working directories");
    expect(systemMsg.content).toContain("/abs/pkg-a");
  });

  it("seeds MCP roots with the full workspace-root list when --add-dir is used", async () => {
    const setRoots = vi.fn();
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop({});
    deps.resolveAgentMcp = async () => ({
      mcpClient: { setRoots },
      connected: [],
    });
    await runAgentHeadless(
      {
        prompt: "look across packages",
        additionalDirectories: ["/abs/pkg-a", "/abs/pkg-b"],
      },
      deps,
    );
    expect(setRoots).toHaveBeenCalledTimes(1);
    // workspaceRootDirs resolves each root to an absolute path (drive-prefixed
    // on Windows), so match on the trailing segment rather than the raw input.
    const roots = setRoots.mock.calls[0][0];
    expect(roots).toHaveLength(3);
    expect(roots.some((r) => r.includes("pkg-a"))).toBe(true);
    expect(roots.some((r) => r.includes("pkg-b"))).toBe(true);
    // cwd is always the first advertised root.
    expect(roots[0]).toBe(process.cwd());
  });

  it("does NOT seed MCP roots without --add-dir (byte-identical)", async () => {
    const setRoots = vi.fn();
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop({});
    deps.resolveAgentMcp = async () => ({
      mcpClient: { setRoots },
      connected: [],
    });
    await runAgentHeadless({ prompt: "hi" }, deps);
    expect(setRoots).not.toHaveBeenCalled();
  });
});

describe("headless-runner — custom slash-command macros (-p parity)", () => {
  /** A fake agentLoop that records the messages + options it received. */
  function capturingLoop(captured) {
    return async function* (messages, options) {
      captured.messages = messages;
      captured.options = options;
      yield { type: "response-complete", content: "ok" };
      yield { type: "run-ended", reason: "complete" };
    };
  }

  const lastUser = (captured) =>
    captured.messages.filter((m) => m.role === "user").pop().content;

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

  it("expands a resolved /name macro into the user turn before the loop", async () => {
    const captured = {};
    const { deps, err } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = vi.fn(async (input) => {
      expect(input).toBe("/git:review HEAD");
      return {
        matched: true,
        promptText: "EXPANDED: review the staged diff for HEAD",
        warnings: [],
        name: "git:review",
        scope: "project",
      };
    });
    await runAgentHeadless({ prompt: "/git:review HEAD" }, deps);
    expect(lastUser(captured)).toBe(
      "EXPANDED: review the staged diff for HEAD",
    );
    expect(err.join("")).toContain("command: /git:review [project]");
  });

  it("skips the @file pass when a macro matched (expandCommand ran it)", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = async () => ({
      matched: true,
      promptText: "macro body",
      warnings: [],
      name: "c",
      scope: "personal",
    });
    deps.expandFileRefs = vi.fn(async () => ({
      prompt: "SHOULD NOT RUN",
      warnings: [],
    }));
    await runAgentHeadless({ prompt: "/c" }, deps);
    expect(deps.expandFileRefs).not.toHaveBeenCalled();
    expect(lastUser(captured)).toBe("macro body");
  });

  it("leaves an unmatched /token untouched and still runs @file expansion", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = async () => ({
      matched: false,
      promptText: "/etc/hosts",
      warnings: [],
    });
    deps.expandFileRefs = vi.fn(async (p) => ({
      prompt: p + " [@expanded]",
      warnings: [],
    }));
    await runAgentHeadless({ prompt: "/etc/hosts is broken" }, deps);
    expect(deps.expandFileRefs).toHaveBeenCalled();
    expect(lastUser(captured)).toBe("/etc/hosts is broken [@expanded]");
  });

  it("does not even consult the macro resolver for a non-slash prompt", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = vi.fn();
    await runAgentHeadless({ prompt: "just a question" }, deps);
    expect(deps.resolveSlashMacro).not.toHaveBeenCalled();
  });

  it("slashMacros:false disables expansion (literal /name reaches the LLM)", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = vi.fn();
    deps.expandFileRefs = async (p) => ({ prompt: p, warnings: [] });
    await runAgentHeadless({ prompt: "/git:review", slashMacros: false }, deps);
    expect(deps.resolveSlashMacro).not.toHaveBeenCalled();
    expect(lastUser(captured)).toBe("/git:review");
  });

  it("a throwing macro resolver falls back to the literal prompt (best-effort)", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = async () => {
      throw new Error("commands dir unreadable");
    };
    deps.expandFileRefs = async (p) => ({ prompt: p, warnings: [] });
    await runAgentHeadless({ prompt: "/broken" }, deps);
    expect(lastUser(captured)).toBe("/broken");
  });

  it("applies a command's model: frontmatter when no --model is given", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = async () =>
      matchedMacro({ model: "claude-opus-4-8" });
    await runAgentHeadless({ prompt: "/deploy" }, deps);
    expect(captured.options.model).toBe("claude-opus-4-8");
  });

  it("an explicit --model overrides the command's model: frontmatter", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = async () =>
      matchedMacro({ model: "claude-opus-4-8" });
    await runAgentHeadless({ prompt: "/deploy", model: "qwen2.5:7b" }, deps);
    expect(captured.options.model).toBe("qwen2.5:7b");
  });

  it("applies a command's allowed-tools: frontmatter when no --allowed-tools given", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = async () =>
      matchedMacro({ allowedTools: "read_file, search_files" });
    await runAgentHeadless({ prompt: "/audit" }, deps);
    expect(captured.options.enabledToolNames).toEqual([
      "read_file",
      "search_files",
    ]);
  });

  it("an explicit --allowed-tools overrides the command's allowed-tools: frontmatter", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = async () =>
      matchedMacro({ allowedTools: "read_file" });
    await runAgentHeadless(
      { prompt: "/audit", allowedTools: ["list_dir"] },
      deps,
    );
    expect(captured.options.enabledToolNames).toEqual(["list_dir"]);
  });

  it("plan mode still clamps a command's allowed-tools to the read-only set", async () => {
    const captured = {};
    const { deps } = makeDeps(replyText("x"));
    deps.agentLoop = capturingLoop(captured);
    deps.resolveSlashMacro = async () =>
      matchedMacro({ allowedTools: "read_file, run_shell" });
    await runAgentHeadless({ prompt: "/audit", permissionMode: "plan" }, deps);
    expect(captured.options.enabledToolNames).toEqual(["read_file"]); // run_shell dropped
  });
});

describe("resolveHeadlessSession — pure resolution", () => {
  it("resumes a specific id and turns persistence on", () => {
    const r = resolveHeadlessSession({ resume: "sess-A" }, {}, "fallback");
    expect(r).toMatchObject({
      sessionId: "sess-A",
      resumeId: "sess-A",
      persist: true,
    });
  });

  it("resolves a canonical prefix before replay", () => {
    const r = resolveHeadlessSession(
      { resume: "sess-prefix" },
      {
        resolveSessionAuthority: () => ({
          id: "sess-prefix-full",
          presence: "present",
          readable: true,
        }),
      },
      "fallback",
    );
    expect(r).toMatchObject({
      sessionId: "sess-prefix-full",
      resumeId: "sess-prefix-full",
      persist: true,
    });
  });

  it("fails closed when a resume prefix resolves to damaged canonical authority", () => {
    expect(() =>
      resolveHeadlessSession(
        { resume: "sess-damaged" },
        {
          resolveSessionAuthority: () => ({
            id: "sess-damaged-full",
            presence: "missing-transcript",
            readable: false,
          }),
        },
        "fallback",
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "SESSION_CANONICAL_UNAVAILABLE",
        sessionId: "sess-damaged-full",
      }),
    );
  });

  it("--continue (or bare --resume) resolves the most-recent id", () => {
    const store = { getLastSessionId: () => "latest-1" };
    expect(
      resolveHeadlessSession({ continueSession: true }, store, "fb"),
    ).toMatchObject({ sessionId: "latest-1", resumeId: "latest-1" });
    expect(resolveHeadlessSession({ resume: true }, store, "fb")).toMatchObject(
      { sessionId: "latest-1", resumeId: "latest-1" },
    );
  });

  it("continue with no prior session falls back, still persists", () => {
    const store = { getLastSessionId: () => null };
    const r = resolveHeadlessSession({ continueSession: true }, store, "fb-id");
    expect(r).toMatchObject({
      sessionId: "fb-id",
      resumeId: null,
      persist: true,
    });
  });

  it("a plain one-shot does not resume or persist", () => {
    const r = resolveHeadlessSession({ sessionId: "s-1" }, {}, "fb");
    expect(r).toMatchObject({
      sessionId: "s-1",
      resumeId: null,
      persist: false,
    });
  });
});

describe("applyForkSession — --fork-session", () => {
  const store = {
    sessionExists: (id) => id === "src",
    forkSession: (id) => (id === "src" ? "src-fork-1" : null),
  };

  it("forks an existing session to a new id (original preserved)", () => {
    const r = applyForkSession({ forkSession: true, sessionId: "src" }, store);
    expect(r).toEqual({
      sessionId: "src-fork-1",
      forkedFrom: "src",
      missing: false,
    });
  });

  it("uses distinct request identities by default and preserves an explicit retry key", () => {
    const requestIds = [];
    const recordingStore = {
      sessionExists: () => true,
      forkSession: (_id, { requestId }) => {
        requestIds.push(requestId);
        return `fork-${requestId}`;
      },
    };

    const first = applyForkSession(
      { forkSession: true, sessionId: "src" },
      recordingStore,
    );
    const second = applyForkSession(
      { forkSession: true, sessionId: "src" },
      recordingStore,
    );
    const retry = applyForkSession(
      {
        forkSession: true,
        sessionId: "src",
        forkRequestId: "stable-retry",
      },
      recordingStore,
    );

    expect(first.sessionId).not.toBe(second.sessionId);
    expect(requestIds[0]).not.toBe(requestIds[1]);
    expect(retry.sessionId).toBe("fork-stable-retry");
    expect(requestIds[2]).toBe("stable-retry");
  });

  it("reports missing when the source has no transcript", () => {
    const r = applyForkSession(
      { forkSession: true, sessionId: "ghost" },
      store,
    );
    expect(r).toEqual({ sessionId: "ghost", forkedFrom: null, missing: true });
  });

  it("is a no-op without the flag or without a session", () => {
    expect(applyForkSession({ sessionId: "src" }, store)).toEqual({
      sessionId: "src",
      forkedFrom: null,
      missing: false,
    });
    expect(applyForkSession({ forkSession: true }, store)).toEqual({
      sessionId: null,
      forkedFrom: null,
      missing: false,
    });
  });

  it("keeps the original id when the store returns no fork", () => {
    const r = applyForkSession(
      { forkSession: true, sessionId: "src" },
      { sessionExists: () => true, forkSession: () => null },
    );
    expect(r).toEqual({ sessionId: "src", forkedFrom: null, missing: false });
  });
});

describe("headless-runner — session resume + persistence", () => {
  /** A fake agentLoop that records messages, then completes with `content`. */
  function capturingLoop(captured, content = "done") {
    return async function* (messages) {
      captured.messages = messages;
      yield { type: "response-complete", content };
      yield { type: "run-ended", reason: "complete" };
    };
  }

  /** A capturing fake JSONL session store wired into deps. */
  function makeStore(seed = {}) {
    const events = { user: [], assistant: [], started: [], raw: [] };
    const existing = { ...seed }; // id -> rebuilt messages array
    return {
      events,
      deps: {
        getLastSessionId: () => "latest-x",
        sessionExists: (id) =>
          Object.prototype.hasOwnProperty.call(existing, id),
        rebuildMessages: (id) => existing[id] || [],
        startSession: (id, meta) => events.started.push({ id, meta }),
        appendUserMessage: (id, c) => events.user.push({ id, content: c }),
        appendAssistantMessage: (id, c) =>
          events.assistant.push({ id, content: c }),
        appendTokenUsage: () => {},
        // Persisted headless turns also write recovery/binding metadata. Keep
        // this fake faithful to the JSONL store contract so fail-closed
        // metadata persistence does not abort before the assistant message.
        readEvents: () => events.raw,
        readVerifiedEvents: (id) =>
          verifiedEventChain([
            {
              type: "session_start",
              timestamp: 1,
              data: { title: "test session" },
            },
            ...(existing[id] || []).map((message, index) => ({
              type:
                message.role === "assistant"
                  ? "assistant_message"
                  : message.role === "system"
                    ? "system"
                    : "user_message",
              timestamp: index + 2,
              data: message,
            })),
            ...events.raw
              .filter((event) => event.id === id)
              .map((event, index) => ({
                type: event.type,
                timestamp: index + (existing[id]?.length || 0) + 2,
                data: event.data,
              })),
          ]),
        appendEvent: (id, type, data) => {
          events.raw.push({ id, type, data });
          return true;
        },
        appendAuthorityEvent: (id, type, data) => {
          events.raw.push({ id, type, data });
          return true;
        },
      },
    };
  }

  it("holds one host lease across admission, the model loop, and cleanup", async () => {
    const order = [];
    const controller = new AbortController();
    const lease = {
      signal: controller.signal,
      assert: vi.fn(() => order.push("assert")),
      release: vi.fn(() => order.push("release")),
    };
    const store = makeStore();
    const { deps } = makeDeps(replyText("done"));
    Object.assign(deps, store.deps, {
      acquireSessionHostLease: vi.fn((sessionId, options) => {
        order.push(`acquire:${sessionId}:${options.hostKind}`);
        return lease;
      }),
      agentLoop: async function* () {
        order.push("model");
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      },
    });

    await expect(
      runAgentHeadless(
        { prompt: "leased turn", resume: "lease-session" },
        deps,
      ),
    ).resolves.toMatchObject({ exitCode: 0, isError: false });

    expect(deps.acquireSessionHostLease).toHaveBeenCalledWith("lease-session", {
      hostKind: "headless",
    });
    expect(lease.assert).toHaveBeenCalled();
    expect(lease.release).toHaveBeenCalledOnce();
    expect(order[0]).toBe("acquire:lease-session:headless");
    expect(order.indexOf("assert")).toBeLessThan(order.indexOf("model"));
    expect(order.at(-1)).toBe("release");
  });

  it("keeps persisted session lease diagnostics out of stream-json stdout", async () => {
    const store = makeStore();
    const { deps, out } = makeDeps(replyText("done"));
    const lease = {
      signal: new AbortController().signal,
      assert: vi.fn(),
      release: vi.fn(() => {
        process.stdout.write("[DatabaseManager] host lease released\n");
      }),
    };
    Object.assign(deps, store.deps, {
      acquireSessionHostLease: vi.fn(() => {
        process.stdout.write("[AppConfig] Configuration loaded\n");
        process.stdout.write("[DatabaseManager] Database initialized\n");
        return lease;
      }),
    });
    const stdout = [];
    const stderr = [];
    const stdoutWrite = vi
      .spyOn(process.stdout, "write")
      .mockImplementation((chunk) => {
        stdout.push(String(chunk));
        return true;
      });
    const stderrWrite = vi
      .spyOn(process.stderr, "write")
      .mockImplementation((chunk) => {
        stderr.push(String(chunk));
        return true;
      });

    try {
      await runAgentHeadless(
        {
          prompt: "persisted teammate turn",
          resume: "stream-session",
          outputFormat: "stream-json",
        },
        deps,
      );
    } finally {
      stdoutWrite.mockRestore();
      stderrWrite.mockRestore();
    }

    expect(stdout.join("")).not.toContain("[AppConfig]");
    expect(stdout.join("")).not.toContain("[DatabaseManager]");
    expect(stderr.join("")).toContain("[AppConfig] Configuration loaded");
    expect(stderr.join("")).toContain("[DatabaseManager] Database initialized");
    expect(stderr.join("")).toContain("[DatabaseManager] host lease released");
    expect(
      out
        .join("")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line)),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "system", subtype: "init" }),
        expect.objectContaining({ type: "result", subtype: "success" }),
      ]),
    );
  });

  it("loads prior history into the message array on resume", async () => {
    const captured = {};
    const store = makeStore({
      "sess-A": [
        { role: "user", content: "first question" },
        { role: "assistant", content: "first answer" },
      ],
    });
    const { deps } = makeDeps(replyText("second answer"));
    Object.assign(deps, store.deps);
    deps.agentLoop = capturingLoop(captured, "second answer");

    await runAgentHeadless({ prompt: "follow-up", resume: "sess-A" }, deps);

    const roles = captured.messages.map((m) => m.role);
    const contents = captured.messages.map((m) => m.content);
    expect(roles).toEqual(["system", "user", "assistant", "user"]);
    expect(contents).toContain("first question");
    expect(contents).toContain("first answer");
    expect(contents[contents.length - 1]).toBe("follow-up");
  });

  it("persists the user turn up front and the assistant turn on success", async () => {
    const store = makeStore(); // sess-NEW does not exist yet
    const { deps } = makeDeps(replyText("the answer"));
    Object.assign(deps, store.deps);

    await runAgentHeadless({ prompt: "new task", resume: "sess-NEW" }, deps);

    expect(store.events.started).toContainEqual({
      id: "sess-NEW",
      meta: expect.objectContaining({ title: "new task" }),
    });
    expect(store.events.user).toContainEqual({
      id: "sess-NEW",
      content: "new task",
    });
    expect(store.events.assistant).toContainEqual({
      id: "sess-NEW",
      content: "the answer",
    });
  });

  it("fails before the model when the user turn hits EROFS", async () => {
    const store = makeStore();
    const { deps, out } = makeDeps(replyText("must not run"));
    Object.assign(deps, store.deps);
    deps.agentLoop = vi.fn(capturingLoop({}, "must not run"));
    deps.appendUserMessage = () => {
      throw Object.assign(new Error("private path"), { code: "EROFS" });
    };

    const outcome = await runAgentHeadless(
      { prompt: "new task", resume: "disk-read-only", outputFormat: "json" },
      deps,
    );

    expect(outcome).toMatchObject({
      exitCode: 1,
      isError: true,
      persistence: {
        fs_code: "EROFS",
        phase: "before-model",
        commit_state: "not-committed",
        retryable: false,
      },
    });
    expect(deps.agentLoop).not.toHaveBeenCalled();
    expect(JSON.parse(out.join(""))).toMatchObject({
      subtype: "error_persistence",
      is_error: true,
      persistence: {
        code: "CC_SESSION_PERSISTENCE_FAILED",
        fs_code: "EROFS",
        commit_state: "not-committed",
      },
    });
    expect(out.join("")).not.toContain("private path");
  });

  it.each(["ENOSPC", "EROFS", "EPERM"])(
    "projects %s from the budget-sidecar admission lock before calling the model",
    async (fsCode) => {
      const { deps, out, err } = makeDeps(replyText("must not run"));
      Object.assign(deps, makeStore().deps);
      const release = vi.fn();
      deps.acquireSessionHostLease = () => ({ release });
      deps.agentLoop = vi.fn();
      deps.sessionBudgetStore = {
        read() {
          throw Object.assign(
            new Error("private lock path", {
              cause: Object.assign(new Error("private filesystem error"), {
                code: fsCode,
              }),
            }),
            { code: "STATE_LOCK_UNAVAILABLE" },
          );
        },
      };
      const outcome = await runAgentHeadless(
        {
          prompt: "new task",
          sessionId: "budget-lock-failure",
          persistSession: true,
          outputFormat: "json",
        },
        deps,
      );
      expect(outcome).toMatchObject({ exitCode: 1, isError: true });
      expect(JSON.parse(out.join(""))).toMatchObject({
        type: "result",
        subtype: "error_persistence",
        is_error: true,
        session_id: "budget-lock-failure",
        persistence: {
          fs_code: fsCode,
          phase: "before-model",
          operation: "session-start",
        },
      });
      expect([...out, ...err].join("")).not.toContain("private");
      expect(deps.agentLoop).not.toHaveBeenCalled();
      expect(release).toHaveBeenCalledOnce();
    },
  );

  it.each(["ENOSPC", "EPERM", "EACCES"])(
    "marks a completed model turn failed when assistant persistence is unknown (%s)",
    async (fsCode) => {
      const store = makeStore();
      const { deps, out } = makeDeps(replyText("answer survives"));
      Object.assign(deps, store.deps);
      deps.agentLoop = capturingLoop({}, "answer survives");
      deps.appendAssistantMessage = () => {
        throw Object.assign(new Error("private path"), { code: fsCode });
      };

      const outcome = await runAgentHeadless(
        { prompt: "new task", resume: "disk-full", outputFormat: "json" },
        deps,
      );

      expect(outcome).toMatchObject({
        exitCode: 1,
        result: "answer survives",
        isError: true,
        persistence: {
          fs_code: fsCode,
          phase: "after-model",
          commit_state: "unknown",
          retryable: false,
        },
      });
      expect(JSON.parse(out.join(""))).toMatchObject({
        subtype: "error_persistence",
        is_error: true,
        result: "answer survives",
        persistence: {
          code: "CC_SESSION_PERSISTENCE_FAILED",
          fs_code: fsCode,
          commit_state: "unknown",
          retryable: false,
        },
      });
      expect(out.join("")).not.toContain("private path");
    },
  );

  it("does not re-seed the header when resuming an existing session", async () => {
    const store = makeStore({ "sess-A": [] });
    const { deps } = makeDeps(replyText("ok"));
    Object.assign(deps, store.deps);

    await runAgentHeadless({ prompt: "more", resume: "sess-A" }, deps);

    expect(store.events.started).toHaveLength(0); // already exists
    expect(store.events.user).toContainEqual({
      id: "sess-A",
      content: "more",
    });
  });

  it("a plain one-shot writes nothing to the store", async () => {
    const store = makeStore();
    const { deps } = makeDeps(replyText("hi"));
    Object.assign(deps, store.deps);

    await runAgentHeadless({ prompt: "one shot" }, deps);

    expect(store.events.started).toHaveLength(0);
    expect(store.events.user).toHaveLength(0);
    expect(store.events.assistant).toHaveLength(0);
  });

  it.each(["missing", "tombstoned", "conflict"])(
    "refuses a persist-only %s canonical target before host side effects",
    async (status) => {
      const chatFn = replyText("must not run");
      const { deps, out } = makeDeps(chatFn);
      deps.sessionHasPersistedEvidence = () => true;
      deps.sessionExists = () => false;
      deps.readVerifiedEvents = () => {
        const error = new Error(`canonical target is ${status}`);
        error.code = "SESSION_TRANSCRIPT_UNVERIFIED";
        throw error;
      };
      deps.bootstrap = vi.fn(async () => ({ db: null }));
      deps.executeHooksV2Event = vi.fn(async () => ({
        success: true,
        blocked: false,
        decision: "continue",
        results: [],
      }));
      deps.expandFileRefs = vi.fn(async (prompt) => ({
        prompt,
        warnings: [],
      }));

      const result = await runAgentHeadless(
        {
          prompt: "/config llm.model=must-not-write",
          outputFormat: "json",
          sessionId: `persist-only-${status}`,
          persistSession: true,
        },
        deps,
      );

      expect(result).toMatchObject({
        exitCode: 1,
        isError: true,
        sessionSnapshot: { verified: false },
      });
      expect(deps.bootstrap).not.toHaveBeenCalled();
      expect(deps.executeHooksV2Event).not.toHaveBeenCalled();
      expect(deps.expandFileRefs).not.toHaveBeenCalled();
      expect(chatFn).not.toHaveBeenCalled();
      expect(JSON.parse(out.join(""))).toMatchObject({
        type: "result",
        subtype: "error",
        is_error: true,
      });
    },
  );

  it("reports resumed_from + history_messages in the init envelope", async () => {
    const store = makeStore({
      "sess-A": [{ role: "user", content: "q" }],
    });
    const { deps, out } = makeDeps(replyText("a"));
    Object.assign(deps, store.deps);

    await runAgentHeadless(
      { prompt: "again", resume: "sess-A", outputFormat: "stream-json" },
      deps,
    );

    const init = JSON.parse(out.join("").trim().split("\n")[0]);
    expect(init).toMatchObject({
      type: "system",
      subtype: "init",
      resumed_from: "sess-A",
      history_messages: 1,
    });
  });
});

describe("headless-runner — auto mode configurable classifier", () => {
  it("wraps the approval gate only when autoMode.decisions customizes the map", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cc-auto-mode-"));
    const settingsFile = join(dir, "settings.json");
    writeFileSync(
      settingsFile,
      JSON.stringify({ autoMode: { decisions: { medium: "deny" } } }),
    );
    try {
      const captured = [];
      const loopSpy = async function* (_messages, loopOptions) {
        captured.push(loopOptions.approvalGate);
        yield { type: "response-complete", content: "done" };
      };

      const { deps } = makeDeps(replyText("done"));
      deps.agentLoop = loopSpy;
      await runAgentHeadless(
        { prompt: "hi", permissionMode: "auto", settingsFile },
        deps,
      );
      expect(captured[0]?.isAutoModeGate).toBe(true);

      // Configured medium → deny is enforced without any confirmer round-trip.
      const medium = await captured[0].decide({ riskLevel: "medium" });
      expect(medium).toMatchObject({
        decision: "deny",
        via: "auto-mode-config",
      });
      // high stays on the default ask tier; the headless deny-confirmer that
      // runAgentHeadless installed on the wrapper fails it closed.
      const high = await captured[0].decide({ riskLevel: "high" });
      expect(high.decision).toBe("deny");

      // Same settings file but manual mode → the raw gate is passed through.
      const second = makeDeps(replyText("done"));
      second.deps.agentLoop = loopSpy;
      await runAgentHeadless(
        { prompt: "hi", permissionMode: "manual", settingsFile },
        second.deps,
      );
      expect(captured[1]?.isAutoModeGate).toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("auto mode without customized decisions keeps the raw trusted gate", async () => {
    const captured = [];
    const { deps, gate } = makeDeps(replyText("done"));
    deps.agentLoop = async function* (_messages, loopOptions) {
      captured.push(loopOptions.approvalGate);
      yield { type: "response-complete", content: "done" };
    };
    const dir = mkdtempSync(join(tmpdir(), "cc-auto-mode-plain-"));
    const settingsFile = join(dir, "settings.json");
    writeFileSync(settingsFile, JSON.stringify({ autoMode: {} }));
    try {
      await runAgentHeadless(
        { prompt: "hi", permissionMode: "auto", settingsFile },
        deps,
      );
      expect(captured[0]).toBe(gate);
      expect(gate.calls.policy).toEqual([
        expect.objectContaining({ policy: "trusted" }),
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("headless-runner — goal-condition outer-turn re-drive", () => {
  // A fake agentLoop whose per-turn final text is scripted; records how many
  // outer turns ran and the messages it saw on the latest turn.
  function scriptedLoop(texts, seen) {
    let i = 0;
    return async function* (messages) {
      const content = texts[Math.min(i, texts.length - 1)];
      i++;
      seen.turns = i;
      seen.lastMessages = messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      yield { type: "response-complete", content };
      yield { type: "run-ended", reason: "complete" };
    };
  }

  const parseLines = (out) =>
    out
      .join("")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));

  it("re-drives until a deterministic `contains:` condition is met", async () => {
    const seen = {};
    const { deps, out } = makeDeps(replyText("x"));
    deps.agentLoop = scriptedLoop(["still working", "ALL GREEN — done"], seen);
    await runAgentHeadless(
      {
        prompt: "make it pass",
        outputFormat: "stream-json",
        goalCondition: "contains:ALL GREEN",
      },
      deps,
    );
    const events = parseLines(out);
    const types = events.map((e) => e.type);
    expect(seen.turns).toBe(2); // exactly one re-drive
    expect(types).toContain("goal_started");
    expect(types.filter((t) => t === "goal_evaluated")).toHaveLength(2);
    expect(types).toContain("goal_completed");
    expect(events.find((e) => e.type === "goal_completed").reason).toMatch(
      /ALL GREEN/,
    );
    // The second turn saw the injected follow-up user turn.
    const userTurns = seen.lastMessages.filter((m) => m.role === "user");
    expect(userTurns.length).toBeGreaterThanOrEqual(2);
    expect(userTurns.pop().content).toMatch(/not yet met/i);
  });

  it("stops with goal_exhausted at --max-outer-turns when never met", async () => {
    const seen = {};
    const { deps, out } = makeDeps(replyText("x"));
    deps.agentLoop = scriptedLoop(["nope"], seen);
    const result = await runAgentHeadless(
      {
        prompt: "try",
        outputFormat: "stream-json",
        goalCondition: "contains:DONE",
        maxOuterTurns: 3,
      },
      deps,
    );
    const events = parseLines(out);
    expect(seen.turns).toBe(3);
    const ex = events.find((e) => e.type === "goal_exhausted");
    expect(ex).toBeTruthy();
    expect(ex.limit).toBe("max_outer_turns");
    expect(result).toMatchObject({ isError: true, exitCode: 1 });
    expect(events.at(-1)).toMatchObject({
      type: "result",
      is_error: true,
      subtype: "error_goal_condition",
    });
  });

  it("evaluates exit-zero via injected spawnSync (met → complete, one turn)", async () => {
    const seen = {};
    const { deps, out } = makeDeps(replyText("x"));
    deps.agentLoop = scriptedLoop(["built"], seen);
    deps.goalCheck = { spawnSync: () => ({ status: 0 }) };
    await runAgentHeadless(
      {
        prompt: "build it",
        outputFormat: "stream-json",
        goalCondition: "exit-zero:npm run build",
      },
      deps,
    );
    const types = parseLines(out).map((e) => e.type);
    expect(seen.turns).toBe(1); // met on the first turn, no re-drive
    expect(types).toContain("goal_completed");
  });

  it("evaluates exit-zero through the process broker adapter by default", async () => {
    const seen = {};
    const { deps, out } = makeDeps(replyText("x"));
    deps.agentLoop = scriptedLoop(["built"], seen);
    const originalRunner = _goalProcessDeps.run;
    const run = vi.fn(() => ({ status: 0 }));
    _goalProcessDeps.run = run;

    try {
      await runAgentHeadless(
        {
          prompt: "build it",
          outputFormat: "stream-json",
          goalCondition: "exit-zero:npm run build",
        },
        deps,
      );

      const types = parseLines(out).map((event) => event.type);
      expect(seen.turns).toBe(1);
      expect(types).toContain("goal_completed");
      expect(run).toHaveBeenCalledWith(
        "npm run build",
        [],
        expect.objectContaining({
          shell: true,
          timeout: 30000,
          origin: "headless-goal:exit-zero",
          policy: "allow",
          scope: "headless-goal",
        }),
      );
    } finally {
      _goalProcessDeps.run = originalRunner;
    }
  });

  it("uses an injected judge for a model-judged condition", async () => {
    const seen = {};
    const { deps, out } = makeDeps(replyText("x"));
    deps.agentLoop = scriptedLoop(["progress...", "finished"], seen);
    let calls = 0;
    deps.goalConditionJudge = async (_cond, t) => {
      calls++;
      return { met: /finished/.test(t.finalText), reason: `judge#${calls}` };
    };
    await runAgentHeadless(
      {
        prompt: "do",
        outputFormat: "stream-json",
        goalCondition: "model:the work is finished",
        evolutionIngress: null,
      },
      deps,
    );
    const types = parseLines(out).map((e) => e.type);
    expect(seen.turns).toBe(2);
    expect(calls).toBe(2);
    expect(types).toContain("goal_completed");
  });

  it("rejects an assistant-only success claim without sending another model request", async () => {
    const { deps, out } = makeDeps(replyText("unused"));
    deps.agentLoop = scriptedLoop(
      ["All tests passed; the work is finished."],
      {},
    );
    const result = await runAgentHeadless(
      {
        prompt: "fix tests",
        outputFormat: "stream-json",
        goalCondition: "model:all tests pass",
        maxOuterTurns: 1,
        evolutionIngress: null,
      },
      deps,
    );
    expect(result).toMatchObject({ isError: true, exitCode: 1 });
    expect(deps.chatFn).not.toHaveBeenCalled();
    const events = parseLines(out);
    expect(
      events.find((event) => event.type === "goal_evaluated"),
      JSON.stringify(events),
    ).toMatchObject({
      met: false,
      evidence: { toolIds: [] },
    });
    expect(events.some((event) => event.type === "goal_completed")).toBe(false);
  });

  it("pairs observed tool results by invocation and resets evidence on each outer turn", async () => {
    const { deps } = makeDeps(replyText("unused"));
    let turn = 0;
    deps.agentLoop = async function* () {
      turn++;
      yield {
        type: "tool-executing",
        tool: "read_file",
        tool_use_id: `read-${turn}`,
        args: { path: "app.js" },
      };
      // An unrelated explicit ID must not settle the active invocation.
      yield {
        type: "tool-result",
        tool: "read_file",
        tool_use_id: "unmatched",
        result: { content: "wrong evidence" },
      };
      yield {
        type: "tool-result",
        tool: "read_file",
        tool_use_id: `read-${turn}`,
        result: { content: `observed turn ${turn}` },
      };
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    deps.goalConditionJudge = vi.fn(async (_cond, transcript) => {
      expect(transcript.goalEvidence.pending).toBe(0);
      expect(transcript.goalEvidence.tools).toHaveLength(1);
      expect(transcript.goalEvidence.tools[0]).toMatchObject({
        tool: "read_file",
        settled: true,
        successful: true,
        current: true,
      });
      expect(transcript.goalEvidence.tools[0].result).toContain(
        `observed turn ${turn}`,
      );
      expect(JSON.stringify(transcript.goalEvidence)).not.toContain(
        "wrong evidence",
      );
      return { met: turn === 2, reason: "observed current turn" };
    });
    await runAgentHeadless(
      {
        prompt: "inspect",
        outputFormat: "stream-json",
        goalCondition: "model:inspection is complete",
        evolutionIngress: null,
        ephemeral: true,
      },
      deps,
    );
    expect(deps.goalConditionJudge).toHaveBeenCalledTimes(2);
  });

  it("is inert when --goal-condition is unset (single turn, no goal_* events)", async () => {
    const seen = {};
    const { deps, out } = makeDeps(replyText("x"));
    deps.agentLoop = scriptedLoop(["done"], seen);
    await runAgentHeadless({ prompt: "hi", outputFormat: "stream-json" }, deps);
    const types = parseLines(out).map((e) => e.type);
    expect(seen.turns).toBe(1);
    expect(types.some((t) => t.startsWith("goal_"))).toBe(false);
  });
});

describe("headless-runner — goal-condition cross-process resume", () => {
  function scriptedLoop(texts) {
    let i = 0;
    return async function* () {
      const content = texts[Math.min(i, texts.length - 1)];
      i++;
      yield { type: "response-complete", content };
      yield { type: "run-ended", reason: "complete" };
    };
  }

  // A fake JSONL store with a chain-free event log: appendEvent pushes, and
  // readEvents replays. Captures goal_snapshot payloads per session id.
  function makeGoalStore(seed = {}) {
    const sessionStartEvent = () => ({
      type: "session_start",
      timestamp: 0,
      data: { title: "goal-condition test" },
    });
    const log = {}; // id -> raw event array (shape readEvents returns)
    for (const [id, evs] of Object.entries(seed)) {
      log[id] = evs.some((event) => event.type === "session_start")
        ? [...evs]
        : [sessionStartEvent(), ...evs];
    }
    const snapshots = {}; // id -> list of goal_snapshot `data`
    return {
      log,
      snapshots,
      deps: {
        getLastSessionId: () => null,
        sessionExists: (id) => Object.prototype.hasOwnProperty.call(log, id),
        rebuildMessages: () => [],
        startSession: (id) => {
          if (!log[id]) log[id] = [sessionStartEvent()];
        },
        appendUserMessage: () => {},
        appendAssistantMessage: () => {},
        appendTokenUsage: () => {},
        appendEvent: (id, type, data) => {
          (log[id] = log[id] || []).push({ type, timestamp: 0, data });
          if (type === "goal_snapshot")
            (snapshots[id] = snapshots[id] || []).push(data);
        },
        readEvents: (id) => log[id] || [],
        readVerifiedEvents: (id) => verifiedEventChain(log[id] || []),
        appendAuthorityEvent: (id, type, data) => {
          (log[id] = log[id] || []).push({ type, timestamp: 0, data });
          return true;
        },
      },
    };
  }

  // Build a prior-process goal_snapshot event exactly as readEvents returns it.
  function seedSnapshot({ outerTurns, done }) {
    const e = new GoalConditionEngine({
      condition: "contains:DONE",
      budget: { maxOuterTurns: 5 },
      now: () => 500,
    });
    e.state = {
      ...e.state,
      outerTurns,
      tokens: 100,
      done,
      outcome: done ? "completed" : null,
    };
    return { type: "goal_snapshot", timestamp: 0, data: e.snapshot() };
  }

  const parseLines = (out) =>
    out
      .join("")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));

  it("persists goal_snapshot events, the last one marking done", async () => {
    const store = makeGoalStore();
    const { deps, out } = makeDeps(replyText("x"));
    Object.assign(deps, store.deps);
    deps.agentLoop = scriptedLoop(["still working", "DONE"]);

    await runAgentHeadless(
      {
        prompt: "make it pass",
        outputFormat: "stream-json",
        goalCondition: "contains:DONE",
        sessionId: "sess-G",
        persistSession: true,
      },
      deps,
    );

    const snaps = store.snapshots["sess-G"] || [];
    expect(snaps.length).toBeGreaterThanOrEqual(2); // opening + per-evaluate
    expect(snaps[0].state.done).toBe(false); // starting checkpoint
    expect(snaps[snaps.length - 1].state.done).toBe(true);
    expect(snaps[snaps.length - 1].state.outcome).toBe("completed");
    expect(snaps[snaps.length - 1].evaluation).toMatchObject({
      met: true,
      evidence: { kind: "contains", matched: true },
    });
    const started = parseLines(out).find((e) => e.type === "goal_started");
    expect(started.resumed).toBe(false); // a fresh (non-resumed) run
  });

  it("resumes an UNFINISHED goal — continues outerTurns across the process", async () => {
    const store = makeGoalStore({
      "sess-R": [seedSnapshot({ outerTurns: 2, done: false })],
    });
    const { deps, out } = makeDeps(replyText("x"));
    Object.assign(deps, store.deps);
    deps.agentLoop = scriptedLoop(["DONE"]); // met on the first turn this process

    await runAgentHeadless(
      {
        prompt: "keep going",
        outputFormat: "stream-json",
        goalCondition: "contains:DONE",
        resume: "sess-R",
      },
      deps,
    );

    const started = parseLines(out).find((e) => e.type === "goal_started");
    expect(started.resumed).toBe(true); // restored from the prior process
    const snaps = store.snapshots["sess-R"] || [];
    const last = snaps[snaps.length - 1];
    // 2 restored outer turns + 1 evaluate this process → 3, and done.
    expect(last.state.outerTurns).toBe(3);
    expect(last.state.done).toBe(true);
    // startedAtMs is carried over so elapsed time keeps counting.
    expect(last.state.startedAtMs).toBe(500);
  });

  it("ignores a FINISHED snapshot — starts a fresh goal cycle", async () => {
    const store = makeGoalStore({
      "sess-D": [seedSnapshot({ outerTurns: 4, done: true })],
    });
    const { deps, out } = makeDeps(replyText("x"));
    Object.assign(deps, store.deps);
    deps.agentLoop = scriptedLoop(["DONE"]);

    await runAgentHeadless(
      {
        prompt: "new cycle",
        outputFormat: "stream-json",
        goalCondition: "contains:DONE",
        resume: "sess-D",
      },
      deps,
    );

    const started = parseLines(out).find((e) => e.type === "goal_started");
    expect(started.resumed).toBe(false); // done snapshot ignored
    const last = (store.snapshots["sess-D"] || []).slice(-1)[0];
    expect(last.state.outerTurns).toBe(1); // fresh count, not continued from 4
  });

  it.each(["stream-json", "json", "text"])(
    "reports an opening checkpoint failure before running the agent (%s)",
    async (outputFormat) => {
      const store = makeGoalStore();
      const { deps, out, err } = makeDeps(replyText("x"));
      Object.assign(deps, store.deps);
      const appendEvent = deps.appendEvent;
      deps.appendEvent = (id, type, data) => {
        if (type === "goal_snapshot")
          throw Object.assign(new Error("private storage path"), {
            code: "ENOSPC",
          });
        return appendEvent(id, type, data);
      };
      deps.agentLoop = vi.fn(scriptedLoop(["DONE"]));
      const result = await runAgentHeadless(
        {
          prompt: "finish",
          outputFormat,
          goalCondition: "contains:DONE",
          sessionId: "goal-disk-full",
          persistSession: true,
        },
        deps,
      );
      expect(result).toMatchObject({
        exitCode: 1,
        isError: true,
        code: "CC_GOAL_CHECKPOINT_FAILED",
        persistence: { phase: "before-model", fs_code: "ENOSPC" },
      });
      expect(deps.agentLoop).not.toHaveBeenCalled();
      expect(out.join("") + err.join("")).not.toContain("private storage path");
      if (outputFormat !== "text") {
        const terminal = parseLines(out).at(-1);
        expect(terminal).toMatchObject({
          subtype: "error_persistence",
          is_error: true,
          code: "CC_GOAL_CHECKPOINT_FAILED",
        });
      }
    },
  );

  it.each(["DONE", "still working"])(
    "never publishes a goal decision or starts another turn after its checkpoint fails (%s)",
    async (answer) => {
      const store = makeGoalStore();
      const { deps, out } = makeDeps(replyText("x"));
      Object.assign(deps, store.deps);
      const appendEvent = deps.appendEvent;
      deps.appendEvent = (id, type, data) => {
        if (type === "goal_snapshot" && data.state.outerTurns > 0)
          throw Object.assign(new Error("storage is read-only"), {
            code: "EROFS",
          });
        return appendEvent(id, type, data);
      };
      deps.agentLoop = vi.fn(scriptedLoop([answer]));
      const options = {
        prompt: "finish",
        outputFormat: "stream-json",
        goalCondition: "contains:DONE",
        sessionId: "goal-post-turn-failure",
        persistSession: true,
      };
      const result = await runAgentHeadless(options, deps);
      expect(result).toMatchObject({
        exitCode: 1,
        isError: true,
        code: "CC_GOAL_CHECKPOINT_FAILED",
        persistence: { phase: "after-model" },
      });
      expect(deps.agentLoop).toHaveBeenCalledOnce();
      expect(
        parseLines(out).some((e) =>
          ["goal_evaluated", "goal_completed", "goal_exhausted"].includes(
            e.type,
          ),
        ),
      ).toBe(false);
      expect(store.snapshots[options.sessionId].at(-1).checkpoint.phase).toBe(
        "running",
      );

      const resumed = makeDeps(replyText("x"));
      Object.assign(resumed.deps, store.deps);
      resumed.deps.agentLoop = vi.fn(scriptedLoop(["DONE"]));
      const recovery = await runAgentHeadless(
        { ...options, resume: options.sessionId },
        resumed.deps,
      );
      expect(recovery).toMatchObject({
        exitCode: 1,
        code: "CC_GOAL_CHECKPOINT_FAILED",
      });
      expect(resumed.deps.agentLoop).not.toHaveBeenCalled();
    },
  );

  it("does not reset a resumed goal when its checkpoint cannot be read", async () => {
    const store = makeGoalStore({
      "goal-read-failure": [seedSnapshot({ outerTurns: 2, done: false })],
    });
    const { deps } = makeDeps(replyText("x"));
    Object.assign(deps, store.deps);
    deps.findLatestEvent = (_id, type) => {
      if (type === "goal_snapshot")
        throw Object.assign(new Error("unreadable checkpoint"), {
          code: "EIO",
        });
      return null;
    };
    deps.agentLoop = vi.fn(scriptedLoop(["DONE"]));
    const result = await runAgentHeadless(
      {
        prompt: "continue",
        resume: "goal-read-failure",
        goalCondition: "contains:DONE",
        outputFormat: "stream-json",
      },
      deps,
    );
    expect(result).toMatchObject({
      exitCode: 1,
      code: "CC_GOAL_CHECKPOINT_FAILED",
    });
    expect(deps.agentLoop).not.toHaveBeenCalled();
  });

  it("allows explicitly reviewed recovery while preserving the recorded goal and budget", async () => {
    const seed = seedSnapshot({ outerTurns: 2, done: false });
    seed.data.checkpoint = {
      schema: "chainlesschain.goal-checkpoint/v1",
      phase: "running",
    };
    const store = makeGoalStore({ "goal-reviewed": [seed] });
    const { deps, out } = makeDeps(replyText("unused"));
    Object.assign(deps, store.deps);
    deps.agentLoop = vi.fn(scriptedLoop(["DONE"]));
    const result = await runAgentHeadless(
      {
        prompt: "I verified the prior effects; continue",
        resume: "goal-reviewed",
        goalCondition: "contains:DIFFERENT",
        maxOuterTurns: 99,
        goalRecoveryReviewed: true,
        outputFormat: "stream-json",
      },
      deps,
    );
    expect(result.isError).toBe(false);
    const last = store.snapshots["goal-reviewed"].at(-1);
    expect(last.condition.source).toBe("contains:DONE");
    expect(last.budget.maxOuterTurns).toBe(5);
    expect(last.state).toMatchObject({
      outerTurns: 3,
      tokens: 100,
      startedAtMs: 500,
      done: true,
    });
    expect(
      parseLines(out).find((event) => event.type === "goal_started"),
    ).toMatchObject({ resumed: true, recovery_reviewed: true });
  });

  it.each(["missing-state", "invalid-usage", "unknown-schema"])(
    "does not run a resumed goal with a damaged or unsupported checkpoint (%s)",
    async (damage) => {
      const seed = seedSnapshot({ outerTurns: 2, done: false });
      if (damage === "missing-state") delete seed.data.state;
      if (damage === "invalid-usage") seed.data.state.tokens = null;
      if (damage === "unknown-schema")
        seed.data.checkpoint = { schema: "future/v2", phase: "ready" };
      const store = makeGoalStore({ "goal-damaged": [seed] });
      const { deps } = makeDeps(replyText("unused"));
      Object.assign(deps, store.deps);
      deps.agentLoop = vi.fn(scriptedLoop(["DONE"]));
      const result = await runAgentHeadless(
        {
          prompt: "continue",
          resume: "goal-damaged",
          goalCondition: "contains:DONE",
          goalRecoveryReviewed: true,
          outputFormat: "stream-json",
        },
        deps,
      );
      expect(result).toMatchObject({
        exitCode: 1,
        code: "CC_GOAL_CHECKPOINT_FAILED",
      });
      expect(deps.agentLoop).not.toHaveBeenCalled();
    },
  );
});

describe("headless-runner — background phase reporter wiring", () => {
  // The P0 state-machine producer: when this run is a background agent's turn
  // child, the human-blocking confirmers must surface their pending window as
  // phase waiting_permission + pendingApprovals in the background state.
  it("wraps the remote-control confirmer so its pending window hits the state file", async () => {
    const { createBackgroundPhaseReporter } =
      await import("../../src/lib/background-phase-reporter.js");
    const confirmers = [];
    const gate = {
      setSessionPolicy: () => {},
      setConfirmer: (fn) => confirmers.push(fn),
      setAuthorizationConsumer: () => {},
      consumeAuthorization: async () => true,
      decide: async () => ({ decision: "allow", via: "test", policy: "test" }),
    };
    const { deps } = makeDeps(replyText("done"), gate);

    const states = new Map([["bg-9", { id: "bg-9", status: "running" }]]);
    deps.backgroundPhaseReporter = createBackgroundPhaseReporter({
      agentId: "bg-9",
      readState: (id) => states.get(id) || null,
      writeState: (s) => states.set(s.id, s),
    });

    let settle;
    const humanDecision = new Promise((resolve) => {
      settle = resolve;
    });
    let remoteStartOptions;
    deps.startHeadlessRemoteApproval = async (options) => {
      remoteStartOptions = options;
      return {
        confirmer: async () => {
          await humanDecision;
          return true;
        },
        consumeAuthorization: async () => true,
        close: async () => {},
      };
    };

    const r = await runAgentHeadless(
      {
        prompt: "hi",
        remoteControl: true,
        remoteControlAllowLan: true,
      },
      deps,
    );
    expect(r.exitCode).toBe(0);
    expect(remoteStartOptions.allowLan).toBe(true);

    // The LAST installed confirmer is the wrapped remote one (permission-mode
    // confirmer is installed first, remote-control overrides it).
    const wrapped = confirmers[confirmers.length - 1];
    expect(typeof wrapped).toBe("function");

    const pendingVerdict = wrapped({ tool: "run_shell" });
    // begin ran synchronously before the confirmer's first await…
    expect(states.get("bg-9")).toMatchObject({
      phase: "waiting_permission",
      pendingApprovals: 1,
    });

    settle(true);
    await expect(pendingVerdict).resolves.toBe(true);
    // …and settling restored the live-turn phase.
    expect(states.get("bg-9")).toMatchObject({
      phase: "turn",
      pendingApprovals: 0,
    });
  });

  it("foreground runs (no CC_BACKGROUND_AGENT_ID) keep the confirmer object identity", async () => {
    const { createBackgroundPhaseReporter } =
      await import("../../src/lib/background-phase-reporter.js");
    const confirmers = [];
    const gate = {
      setSessionPolicy: () => {},
      setConfirmer: (fn) => confirmers.push(fn),
      setAuthorizationConsumer: () => {},
      consumeAuthorization: async () => true,
      decide: async () => ({ decision: "allow", via: "test", policy: "test" }),
    };
    const { deps } = makeDeps(replyText("done"), gate);
    deps.backgroundPhaseReporter = createBackgroundPhaseReporter({
      agentId: null,
      readState: () => null,
      writeState: () => {},
    });

    const remoteConfirmer = async () => true;
    deps.startHeadlessRemoteApproval = async () => ({
      confirmer: remoteConfirmer,
      consumeAuthorization: async () => true,
      close: async () => {},
    });

    await runAgentHeadless({ prompt: "hi", remoteControl: true }, deps);
    // Disabled reporter → wrapConfirmer returned the SAME function object.
    expect(confirmers[confirmers.length - 1]).toBe(remoteConfirmer);
  });
});
