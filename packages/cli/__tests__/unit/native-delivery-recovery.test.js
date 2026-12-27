import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  agentLoop,
  runAgentHeadless,
  withTestEvolutionIngress,
} from "../helpers/test-model-egress.js";
import { runAgentHeadlessStream } from "../../src/runtime/headless-stream.js";
import { verifyAgentTerminal } from "../../src/lib/eval/stream-terminal.js";
import { inspectModelTrace } from "../../scripts/verify01-volcengine-task-diagnostic.mjs";
import { isFormalQualityHermeticRuntime } from "../../src/lib/formal-quality-eval-runtime.js";
import {
  NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY,
  NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY,
  NATIVE_DELIVERY_FINAL_DRAFT_PREFLIGHT_POLICY,
  NATIVE_DELIVERY_FIRST_PASS_POLICY,
  NATIVE_DELIVERY_RECOVERY_POLICY,
  NATIVE_DELIVERY_SAVED_TEST_PREFLIGHT_POLICY,
  NATIVE_DELIVERY_STATIC_PREFLIGHT_POLICY,
  createNativeDeliveryRecovery,
} from "../../src/lib/native-delivery-recovery.js";
import { IterationBudget } from "../../src/lib/iteration-budget.js";
import { ReadFileLoopGuard } from "../../src/lib/read-file-loop-guard.js";
import { TaskProgressTracker } from "../../src/lib/task-progress-tracker.js";
import { messagesToContextItems } from "../../src/lib/context-memory-kernel/message-adapter.js";
import exitCodes from "../../src/lib/exit-codes.cjs";

let workspace;
let requests;
let replies;
const loopbackFetch = globalThis.fetch;
beforeEach(() => {
  const temporaryWorkspace = fs.mkdtempSync(
    path.join(os.tmpdir(), "cc-native-recovery-"),
  );
  workspace = fs.realpathSync(temporaryWorkspace);
  fs.writeFileSync(path.join(workspace, "test.js"), "// placeholder\n");
  vi.stubEnv("CC_FORMAL_QUALITY_EVAL_HERMETIC", "1");
  // Keep the launcher's temp path spelling for admission. macOS realpath
  // can map /var to /private/var, which is correct for the file tool cwd.
  vi.stubEnv(
    "CHAINLESSCHAIN_HOME",
    path.join(temporaryWorkspace, "isolated-home"),
  );
  expect(isFormalQualityHermeticRuntime(process.env)).toBe(true);
  vi.stubEnv("CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES", '["test.js"]');
  vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", NATIVE_DELIVERY_RECOVERY_POLICY);
  vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", "cli");
  vi.stubEnv("CC_VERIFY01_DELIVERY_RECEIPTS", "1");
  requests = [];
  replies = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, init) => {
      expect(new URL(url).hostname).toBe("native-recovery.invalid");
      requests.push(JSON.parse(init.body));
      const nextReply = replies.shift();
      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: (typeof nextReply === "function"
                ? nextReply(requests.at(-1))
                : nextReply) || {
                role: "assistant",
                content: "Done.",
              },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
        }),
      };
    }),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  expect(path.dirname(workspace)).toBe(fs.realpathSync(os.tmpdir()));
  expect(path.basename(workspace)).toMatch(/^cc-native-recovery-/u);
  fs.rmSync(workspace, { recursive: true, force: true });
});
const write = (file = "test.js", content = "// independent candidate\n") => ({
  role: "assistant",
  content: "",
  tool_calls: [
    {
      id: "write-1",
      type: "function",
      function: {
        name: "write_file",
        arguments: JSON.stringify({
          path: file,
          content,
        }),
      },
    },
  ],
});
async function drive(maxIterations = 4, priorTurns = 0) {
  const iterationBudget = new IterationBudget({ limit: maxIterations });
  for (let turn = 0; turn < priorTurns; turn++) iterationBudget.consume();
  const messages = [{ role: "user", content: "Write independent tests." }];
  const events = [];
  for await (const event of agentLoop(messages, {
    provider: "deepseek",
    model: "deepseek-chat",
    apiKey: "fixture",
    baseUrl: "https://native-recovery.invalid/v1",
    cwd: workspace,
    promptCaching: false,
    contextMemoryRecall: false,
    contextMemorySkipPlanning: true,
    autoCompact: false,
    runnableProviderFallback: false,
    iterationBudget,
  }))
    events.push(event);
  return { events, messages };
}

it.each(["cli", "vscode", "jetbrains"])(
  "stops %s before a physical overrun even with unbounded model turns",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "native-delivery-recovery-v8");
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const { publish } = await installMeter(2);
    replies.push(
      () => {
        publish(1);
        return { role: "assistant", content: "I will finish shortly." };
      },
      () => {
        publish(2);
        return { role: "assistant", content: "Done." };
      },
    );
    await expect(drive(Infinity)).rejects.toMatchObject({
      code: "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED",
    });
    expect(requests).toHaveLength(2);
    expect(requests[0].messages.at(-1).content).toContain("test.js");
    expect(requests[1].messages.at(-1).content).toContain("final");
    expect(requests[0].tools.map((t) => t.function.name)).toContain(
      "search_files",
    );
    expect(requests[1].tools ?? []).toHaveLength(0);
    await expect(drive(Infinity)).rejects.toMatchObject({
      code: "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED",
    });
    expect(requests).toHaveLength(2);
  },
);

it.each([
  ["cli", "const { test } = require('vitest');\n", "vitest-commonjs-require"],
  ["vscode", "it('works', () => missingHelper());\n", "unbound-identifier"],
  ["jetbrains", "it('works', () => { await run(); });\n", "javascript-syntax"],
])(
  "rechecks the edited test after a static warning and a read on %s",
  async (entry, invalid, code) => {
    const file = "sample.test.js";
    fs.writeFileSync(path.join(workspace, file), "// placeholder\n");
    vi.stubEnv("CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES", JSON.stringify([file]));
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "native-delivery-recovery-v8");
    vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
    const { publish } = await installMeter(12);
    const box = fs.mkdtempSync(path.join(workspace, "operator-"));
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", box);
    const updated = 'it("works", () => expect(1).toBe(2));\n';
    const digest =
      "sha256:" + createHash("sha256").update(updated).digest("hex");
    const checks = [];
    const timer = setInterval(() => {
      const pending = path.join(box, "request.json");
      const response = path.join(box, "response.json");
      if (!fs.existsSync(pending) || fs.existsSync(response)) return;
      const request = JSON.parse(fs.readFileSync(pending, "utf8"));
      checks.push([requests.length, request.files]);
      fs.writeFileSync(
        response,
        JSON.stringify({
          id: request.id,
          status: "candidate-failed",
          code: "CANDIDATE_ASSERTION_FAILED",
          path: file,
          line: 1,
        }),
      );
    }, 10);
    const read = {
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id: "read-after-save",
          type: "function",
          function: {
            name: "read_file",
            arguments: JSON.stringify({ path: file }),
          },
        },
      ],
    };
    const done = {
      role: "assistant",
      content: "Reported the unresolved check.",
    };
    replies = [
      write(file, invalid),
      read,
      write(file, updated),
      done,
      done,
    ].map((reply, i) => () => {
      publish(i + 1);
      return reply;
    });
    try {
      const { events } = await drive(Infinity);
      const warnings = events.filter(
        (e) => e.kind === "candidate-static-preflight-checkpoint",
      );
      expect(warnings).toHaveLength(1);
      expect(warnings[0].issues[0].code).toBe(code);
      expect(checks).toEqual([[3, [{ path: file, digest }]]]);
      expect(
        events
          .filter((e) => e.kind?.endsWith("-continuation"))
          .map((e) => e.kind),
      ).toEqual(["candidate-execution-preflight-continuation"]);
      expect(JSON.stringify(requests[3])).toContain(
        "CANDIDATE_ASSERTION_FAILED",
      );
      expect(requests.length).toBeLessThanOrEqual(5);
    } finally {
      clearInterval(timer);
    }
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "checks declared ESM imports and explains unsupported references in the %s recovery entry",
  async (entry) => {
    const file = "sample.test.js";
    fs.writeFileSync(path.join(workspace, file), "// placeholder\n");
    fs.writeFileSync(
      path.join(workspace, "lib.mjs"),
      "throw Error('do not run'); export const start=1;\n",
    );
    vi.stubEnv("CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES", JSON.stringify([file]));
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "native-delivery-recovery-v8");
    const { publish } = await installMeter(12);
    replies = [
      write(file, "import {create} from './lib.mjs';import('./other.js');\n"),
      write(file, "import {start} from './lib.mjs';\n"),
      { role: "assistant", content: "Done." },
    ].map((reply, i) => () => {
      publish(i + 1);
      return reply;
    });
    const { output, run } = await driveNativeDelivery(
      entry,
      ["read_file", "write_file"],
      12,
      [file],
    );
    expect(run.exitCode).toBe(0);
    const events = output
      .join("")
      .trim()
      .split("\n")
      .map((row) => JSON.parse(row));
    const warnings = events.filter(
      (e) => e.kind === "candidate-static-preflight-checkpoint",
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0].issues).toEqual([
      {
        path: file,
        code: "missing-named-export",
        name: "create",
        dependency: "lib.mjs",
        line: 1,
      },
    ]);
    const checks = events.filter((e) => e.kind === "candidate-import-coverage");
    expect(checks[0].importCoverage).toContainEqual(
      expect.objectContaining({ reason: "dynamic-import" }),
    );
    expect(checks.at(-1).importCoverage).toEqual([
      expect.objectContaining({ status: "checked", dependency: "lib.mjs" }),
    ]);
    expect(JSON.stringify(requests[1])).toContain("missing-named-export");
    expect(JSON.stringify(requests[2])).not.toContain("missing-named-export");
    expect(JSON.stringify(requests)).not.toContain("do not run");
  },
);

it("retains a terminal static warning after interim reads of an invalid draft", async () => {
  const file = "example.spec.js";
  const absolute = path.join(workspace, file);
  fs.writeFileSync(absolute, "// placeholder\n");
  vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "native-delivery-recovery-v8");
  const box = fs.mkdtempSync(path.join(workspace, "operator-"));
  vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", box);
  vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
  const meter = await installMeter(12);
  const recovery = await createNativeDeliveryRecovery({
    cwd: workspace,
    hermeticExecution: true,
    exactToolNames: true,
    fileMutationScope: { allowedPaths: [file] },
  });
  fs.writeFileSync(absolute, "it('example', () => absent());\n");
  meter.publish(1);
  expect(await recovery.checkpoint(Infinity, 0, true)).toMatchObject({
    kind: "candidate-static-preflight-checkpoint",
    issues: [{ name: "absent" }],
  });
  for (const n of [2, 3, 4]) {
    meter.publish(n);
    expect(await recovery.checkpoint(Infinity, n - 1, true)).toBeNull();
  }
  fs.writeFileSync(absolute, "it('example', () => anotherMissing());\n");
  meter.publish(5);
  expect(await recovery.checkpoint(Infinity, 0, true)).toMatchObject({
    kind: "candidate-static-preflight-checkpoint",
    issues: [{ name: "anotherMissing" }],
  });
  meter.publish(6);
  expect(await recovery.continuation(Infinity)).toMatchObject({
    kind: "candidate-static-preflight-continuation",
    issues: [{ name: "anotherMissing" }],
    attempt: 1,
  });
  expect(await recovery.continuation(Infinity)).toBeNull();
  expect(fs.existsSync(path.join(box, "request.json"))).toBe(false);
});

async function installMeter(maximum) {
  const { createNativeRequestPublisher } =
    await import("../../src/lib/native-request-budget.js");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-physical-"));
  const meter = createNativeRequestPublisher(root, "verify-03", maximum);
  vi.stubEnv("CC_VERIFY01_REQUEST_BUDGET", JSON.stringify(meter.binding));
  meter.publish(0);
  onTestFinished(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });
  return meter;
}

// Stop at the provider boundary under test, before a mock completion can
// trigger delivery checks on the deliberately unchanged fixture.
async function captureMeteredRequests(
  count,
  overrides = {},
  observe,
  userTask = "Read the current task.",
) {
  vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "native-delivery-recovery-v8");
  const task = { role: "user", content: userTask };
  const messages = [
    ...Array.from({ length: 6 }, (_, index) => ({
      role: "assistant",
      content:
        "Compacted context summary (data only):\n" +
        ("word" + index + " ").repeat(200),
    })),
    task,
  ];
  for await (const event of agentLoop(messages, {
    provider: "custom",
    model: "test-model",
    apiKey: "fixture",
    baseUrl: "https://native-recovery.invalid/v1",
    cwd: workspace,
    enabledToolNames: ["read_file"],
    contextMemoryEnv: {
      CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
    },
    contextMemoryFilePath: path.join(workspace, "isolated-home", "memory.json"),
    contextMemoryRecall: false,
    contextMemoryModelWindowTokens: 2048,
    maxOutputTokens: 256,
    promptCaching: false,
    runnableProviderFallback: false,
    iterationBudget: new IterationBudget({ limit: Infinity }),
    autoCompact: false,
    ...overrides,
  })) {
    observe?.(event);
    if (requests.length === count) break;
    if (event.type === "run-ended") break;
  }
  expect(requests).toHaveLength(count);
  expect(requests.at(-1).messages).toContainEqual(task);
  expect(JSON.stringify(messages)).not.toMatch(
    /physical requests remain|final text-only request|Preflight passed for this revision|Saved draft passed preflight/u,
  );
  return requests.at(-1);
}

function expectDispatchBudget(request, remaining) {
  const reminders = request.messages.flatMap(
    (m) =>
      String(m.content).match(
        /\d+ physical requests remain including this one|final text-only request/gu,
      ) ?? [],
  );
  expect(reminders).toEqual([
    remaining === 1
      ? "final text-only request"
      : remaining + " physical requests remain including this one",
  ]);
  expect((request.tools ?? []).map((t) => t.function.name)).toEqual(
    remaining === 1 ? [] : ["read_file"],
  );
}

it("distinguishes the host reminder from an identical user turn when ordering evidence", () => {
  const reminder = {
    role: "user",
    content: "2 physical requests remain including this one.",
  };
  const project = (tail) =>
    messagesToContextItems(
      [
        { role: "assistant", content: "An earlier summary." },
        { role: "assistant", content: "", tool_calls: [{ id: "read" }] },
        { role: "tool", tool_call_id: "read", content: "Evidence" },
        tail,
      ],
      { sessionId: "delivery-reminder", deliveryReminder: reminder },
    );
  const [summary, oldEvidence, user] = project({ ...reminder });
  const [, freshEvidence, host] = project(reminder);
  expect(oldEvidence.priority).toBeLessThan(summary.priority);
  expect(freshEvidence.priority).toBeGreaterThan(summary.priority);
  for (const item of [user, host])
    expect(item).toMatchObject({
      kind: "task-state",
      trust: "user",
      binding: { requiredForRecovery: true },
    });
  for (const item of [oldEvidence, freshEvidence])
    expect(item).toMatchObject({ kind: "tool-evidence", trust: "external" });
});

it.each([7, 6, 2, 1])(
  "keeps the just-completed read ahead of old summaries with %i physical requests remaining",
  async (remaining) => {
    const { publish } = await installMeter(remaining + 1);
    const call = {
      id: "latest",
      type: "function",
      function: {
        name: "read_file",
        arguments: '{"path":"test.js","offset":1,"limit":12}',
      },
    };
    replies.push(
      () => {
        publish(1);
        return { role: "assistant", content: "", tool_calls: [call] };
      },
      () => {
        publish(2);
        return { role: "assistant", content: "Stop." };
      },
    );
    const request = await captureMeteredRequests(2, {
      getTaskWorklogContext: () => "old read ".repeat(1350),
    });
    const group = request.messages.findIndex(
      (m) => m.tool_calls?.[0]?.id === call.id,
    );
    expect(group).toBeGreaterThanOrEqual(0);
    const result = request.messages[group + 1];
    expect(result).toMatchObject({ role: "tool", tool_call_id: call.id });
    expect(JSON.parse(result.content).content).toContain("// placeholder");
    expect(result.content).not.toContain("old read ");
    expectDispatchBudget(request, remaining);
  },
);

it.each([7, 6, 3, 2, 1])(
  "refreshes the physical request count and tool availability after compaction starts one of %i requests",
  async (maximum) => {
    const { publish } = await installMeter(maximum);
    const compress = vi.fn(async (messages) => {
      publish(1);
      return { messages, stats: {} };
    });
    replies.push(() => {
      publish(2);
      return { role: "assistant", content: "Stop." };
    });
    const dispatch = captureMeteredRequests(1, {
      autoCompact: true,
      autoMicroCompact: false,
      _autoCompactor: { shouldAutoCompact: () => true, compress },
    });
    if (maximum === 1) {
      await expect(dispatch).rejects.toMatchObject({
        code: "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED",
      });
      expect(requests).toHaveLength(0);
    } else {
      expectDispatchBudget(await dispatch, maximum - 1);
    }
    expect(compress).toHaveBeenCalledTimes(1);
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "reports the current preflight pass once on %s without forcing completion",
  async (entry) => {
    const { publish } = await installMeter(12);
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
    const box = fs.mkdtempSync(path.join(workspace, "operator-"));
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", box);
    let observed;
    const timer = setInterval(() => {
      const req = path.join(box, "request.json");
      if (observed || !fs.existsSync(req)) return;
      observed = JSON.parse(fs.readFileSync(req, "utf8"));
      fs.writeFileSync(
        path.join(box, "response.json"),
        JSON.stringify({ id: observed.id, status: "passed" }),
      );
    }, 10);
    const draft = 'it("checks", () => expect(2).toBe(2));\n';
    try {
      replies.push(
        () => {
          publish(1);
          return write("test.js", draft);
        },
        () => {
          publish(2);
          return {
            role: "assistant",
            tool_calls: [
              {
                id: "check-saved",
                type: "function",
                function: {
                  name: "read_file",
                  arguments: '{"path":"test.js"}',
                },
              },
            ],
          };
        },
        () => {
          publish(3);
          return { role: "assistant", content: "Reviewed." };
        },
      );
      await captureMeteredRequests(3, {
        enabledToolNames: ["write_file", "read_file"],
        contextMemoryModelWindowTokens: 16384,
      });
      expect(observed.files[0].digest).toBe(
        "sha256:" + createHash("sha256").update(draft).digest("hex"),
      );
      const pass = "Saved draft passed preflight.";
      expect(
        requests.map((r) => r.messages.some((m) => m.content?.includes(pass))),
      ).toEqual([false, true, false]);
      expect(
        requests[1].messages.find((m) => m.content?.includes(pass)).content,
      ).toContain("Independent acceptance is pending");
      expect(requests[1].tools.map((t) => t.function.name)).toContain(
        "write_file",
      );
    } finally {
      clearInterval(timer);
    }
  },
);

// Exercise the real mailbox and signed physical counter. Skip intervening
// exploration requests without ever running the synthetic drafts.
async function replaySavedDrafts(entry, steps, verdicts, observe, userTask) {
  const { publish } = await installMeter(72);
  vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
  vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
  const box = fs.mkdtempSync(path.join(workspace, "operator-"));
  vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", box);
  const checks = [];
  const slots = ["", "correction", "final-1", "final-2", "final-3"];
  for (const slot of slots.slice(1)) fs.mkdirSync(path.join(box, slot));
  const timer = setInterval(() => {
    for (const slot of slots) {
      const req = path.join(box, slot, "request.json");
      const res = path.join(box, slot, "response.json");
      if (!fs.existsSync(req) || fs.existsSync(res)) continue;
      const { id, files } = JSON.parse(fs.readFileSync(req, "utf8"));
      checks.push([slot, steps[requests.length - 1][0], files[0].digest]);
      fs.writeFileSync(
        res,
        JSON.stringify({ id, status: "unavailable", ...verdicts[slot] }),
      );
    }
  }, 10);
  replies = steps.map(([n, draft]) => () => {
    publish(n);
    if (draft) return write("test.js", draft);
    if (n === 72 || draft === null)
      return { role: "assistant", content: "Reported." };
    return {
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id: "read-" + n,
          type: "function",
          function: {
            name: "read_file",
            arguments: JSON.stringify({ path: "test.js", offset: n, limit: 1 }),
          },
        },
      ],
    };
  });
  try {
    await captureMeteredRequests(
      steps.length,
      {
        enabledToolNames: ["read_file", "search_files", "write_file"],
        contextMemoryModelWindowTokens: 32768,
      },
      observe,
      userTask,
    );
    expect(requests.at(-1).tools ?? []).toHaveLength(0);
    return checks;
  } finally {
    clearInterval(timer);
  }
}

const draftDigest = (text) =>
  "sha256:" + createHash("sha256").update(text).digest("hex");
const draftHint = (index) =>
  requests
    .at(index)
    .messages.filter((m) => m.role === "user" || m.role === "system")
    .map((m) => m.content)
    .join("\n");
const failedDraft = {
  status: "candidate-failed",
  code: "CANDIDATE_EXECUTION_FAILED",
  reason: "read-only-property",
  path: "test.js",
  line: 7,
  stdout: "private operator detail",
};

const currentPass = "Preflight passed for this revision.";
it.each(["cli", "vscode", "jetbrains"])(
  "checks an edit made after a completion reminder on %s",
  async (entry) => {
    const first = "// first draft\n";
    const revised = "// corrected fixture\n";
    const final = "// corrected result\n";
    const checks = await replaySavedDrafts(
      entry,
      [
        [1, null],
        [34, first],
        [36, null],
        [44, revised],
        [45, null],
        [71, final],
        [72],
      ],
      {
        "": { ...failedDraft, line: 101 },
        correction: { ...failedDraft, line: 112 },
        "final-1": { status: "passed" },
      },
    );
    expect(checks).toEqual([
      ["", 34, draftDigest(first)],
      ["correction", 45, draftDigest(revised)],
      ["final-1", 71, draftDigest(final)],
    ]);
    expect(draftHint(1)).toContain("Check the current tool definitions");
    expect(draftHint(5)).toContain('"line":112');
    expect(draftHint(-1)).not.toContain('"line":112');
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "refreshes a changed failing draft during long reviews on %s",
  async (entry) => {
    const saves = ["initial", "revision", "fresh", "updated"].map(
      (s) => "// " + s + "\n",
    );
    const checks = await replaySavedDrafts(
      entry,
      [
        [8, saves[0]],
        [12, saves[1]],
        [13],
        [14],
        [15, saves[2]],
        [16],
        [17],
        [25, saves[3]],
        [26],
        [27],
        [66],
        [71],
        [72],
      ],
      {
        "": failedDraft,
        correction: failedDraft,
        "final-1": { ...failedDraft, line: 91 },
        "final-2": { ...failedDraft, line: 94 },
      },
    );
    expect(checks).toEqual([
      ["", 8, draftDigest(saves[0])],
      ["correction", 14, draftDigest(saves[1])],
      ["final-1", 17, draftDigest(saves[2])],
      ["final-2", 27, draftDigest(saves[3])],
    ]);
    expect(draftHint(10)).toContain('"line":94');
    expect(draftHint(10)).not.toContain('"line":91');
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "preflights the first saved draft after an unchanged delivery on %s",
  async (entry) => {
    const first = "// saved after reminder\n";
    const second = "// revised\n";
    const last = "// last edit\n";
    const events = [];
    const checks = await replaySavedDrafts(
      entry,
      [[42, null], [43, first], [66], [69, second], [70], [71, last], [72]],
      {
        "": { status: "passed" },
        "final-1": failedDraft,
        "final-2": { status: "passed" },
      },
      (event) => events.push(event),
    );
    expect(checks).toEqual([
      ["", 43, draftDigest(first)],
      ["final-1", 69, draftDigest(second)],
      ["final-2", 71, draftDigest(last)],
    ]);
    expect(
      events.filter((e) => e.kind === "unchanged-delivery-continuation"),
    ).toHaveLength(1);
    expect(draftHint(2)).toContain("Saved draft passed preflight.");
    expect(draftHint(-2)).toContain("CANDIDATE_EXECUTION_FAILED");
    expect(draftHint(-1)).toContain("Saved draft passed preflight.");
    expect(draftHint(-1)).not.toContain("CANDIDATE_EXECUTION_FAILED");
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "rechecks a changed rejected draft before the last edit on %s",
  async (entry) => {
    const saves = ["initial", "revision", "fresh", "fixture", "last"].map(
      (s) => "// " + s + "\n",
    );
    const checks = await replaySavedDrafts(
      entry,
      [
        [29, saves[0]],
        [32, saves[1]],
        [33],
        [34],
        [39, saves[2]],
        [40],
        [41],
        [43, saves[3]],
        [44],
        [45],
        [66],
        [67, saves[4]],
        [68],
        [70],
        [71],
        [72],
      ],
      {
        "": failedDraft,
        correction: {
          status: "candidate-failed",
          code: "CANDIDATE_BEHAVIOR_NOT_DETECTED",
          path: "test.js",
          detail: "private operator detail",
        },
        "final-1": { ...failedDraft, line: 46 },
        "final-2": { ...failedDraft, line: 65 },
        "final-3": { status: "passed" },
      },
    );
    expect(checks).toEqual([
      ["", 29, draftDigest(saves[0])],
      ["correction", 34, draftDigest(saves[1])],
      ["final-1", 41, draftDigest(saves[2])],
      ["final-2", 66, draftDigest(saves[3])],
      ["final-3", 67, draftDigest(saves[4])],
    ]);
    expect(draftHint(4)).toContain("proves it reached the intended behavior");
    expect(draftHint(4)).toContain(
      "fallback, early return or a different rejection path",
    );
    expect(draftHint(4)).not.toContain("private operator detail");
    expect(draftHint(7)).toContain('"line":46');
    expect(draftHint(11)).toContain('"line":65');
    expect(draftHint(11)).not.toContain('"line":46');
    expect(requests[11].tools.map((t) => t.function.name)).toContain(
      "write_file",
    );
    expect(draftHint(12)).toContain("Saved draft passed preflight.");
    expect(draftHint(-1)).toContain("Preflight passed for this revision.");
    expect(draftHint(-1)).not.toContain("CANDIDATE_EXECUTION_FAILED");
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "reports verify-06's changed rejected draft on the next editable request on %s",
  async (entry) => {
    const drafts = ["initial", "retry", "changed", "fixed"].map(
      (name) => "// " + name + "\n",
    );
    const checks = await replaySavedDrafts(
      entry,
      [
        [7, drafts[0]],
        [20, drafts[1]],
        [21],
        [22],
        [66],
        [67],
        [68, drafts[2]],
        [69],
        [70],
        [71, drafts[3]],
        [72],
      ],
      {
        "": { ...failedDraft, line: 41 },
        correction: { ...failedDraft, line: 41 },
        "final-1": { ...failedDraft, line: 53 },
        "final-2": { status: "passed" },
      },
    );
    expect(checks).toEqual([
      ["", 7, draftDigest(drafts[0])],
      ["correction", 22, draftDigest(drafts[1])],
      ["final-1", 68, draftDigest(drafts[2])],
      ["final-2", 71, draftDigest(drafts[3])],
    ]);
    expect(draftHint(7)).toContain('"line":53');
    expect(requests[7].tools.map((t) => t.function.name)).toContain(
      "write_file",
    );
    expect(draftHint(-1)).toContain("Saved draft passed preflight.");
    expect(draftHint(-1)).not.toContain('"line":53');
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "checks a late edit to a passed draft while multiple edits remain on %s",
  async (entry) => {
    const saved = "// first checked draft\n";
    const revised = "// changed fixture\n";
    const fixed = "// another edit\n";
    const last = "// corrected fixture\n";
    const checks = await replaySavedDrafts(
      entry,
      [
        [22, saved],
        [61, "// interim\n"],
        [66],
        [67, revised],
        [68],
        [69, fixed],
        [70],
        [71, last],
        [72],
      ],
      {
        "": { status: "passed" },
        "final-1": { ...failedDraft, line: 46 },
        "final-2": { ...failedDraft, line: 65 },
        "final-3": { status: "passed" },
      },
    );
    expect(checks).toEqual([
      ["", 22, draftDigest(saved)],
      ["final-1", 67, draftDigest(revised)],
      ["final-2", 70, draftDigest(fixed)],
      ["final-3", 71, draftDigest(last)],
    ]);
    expect(draftHint(4)).toContain('"line":46');
    expect(draftHint(4)).not.toContain("passed preflight");
    expect(requests[4].tools.map((t) => t.function.name)).toContain(
      "write_file",
    );
    expect(draftHint(-2)).toContain('"line":65');
    expect(draftHint(-2)).not.toContain('"line":46');
    expect(draftHint(-1)).toContain("Saved draft passed preflight.");
    expect(draftHint(-1)).not.toContain("CANDIDATE_EXECUTION_FAILED");
  },
);

it.each([67, 69])(
  "checks a first save at request %i without waiting until request 71",
  async (n) => {
    const saved = "// late first save\n";
    const checks = await replaySavedDrafts(
      "cli",
      [[66], [n, saved], [70], [71], [72]],
      { "": failedDraft },
    );
    expect(checks).toEqual([["", n, draftDigest(saved)]]);
    expect(draftHint(2)).toContain("CANDIDATE_EXECUTION_FAILED");
  },
);

it.each([false, true])(
  "preflights the first draft on the last tool turn (placeholder reminder: %s)",
  async (reminded) => {
    const draft = "// last possible save\n";
    const checks = await replaySavedDrafts(
      "jetbrains",
      [...(reminded ? [[42, null]] : []), [70], [71, draft], [72]],
      { "": failedDraft },
    );
    expect(checks).toEqual([["", 71, draftDigest(draft)]]);
    expect(draftHint(-1)).toContain("Report the unresolved failure");
    expect(draftHint(-1)).toContain("CANDIDATE_EXECUTION_FAILED");
    expect(draftHint(-1)).not.toContain("Save a confirmed repair");
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "keeps the verified revision distinct from pinned earlier failures on %s",
  async (entry) => {
    const first = "// saved revision\n".repeat(80);
    const next = first + "// later edit\n";
    const userTask =
      "Review the old draft. Its check reported an assertion failure.";
    const checks = await replaySavedDrafts(
      entry,
      [
        [11, first],
        ...Array.from({ length: 15 }, (_, i) => [12 + i]),
        [27, next],
        [28],
        [70],
        [71],
        [72],
      ],
      { "": { status: "passed" }, "final-1": failedDraft },
      undefined,
      userTask,
    );
    expect(checks).toEqual([
      ["", 11, draftDigest(first)],
      ["final-1", 70, draftDigest(next)],
    ]);
    expect(
      requests.flatMap((r, i) =>
        r.messages.some((m) =>
          m.content?.includes("Saved draft passed preflight."),
        )
          ? [i]
          : [],
      ),
    ).toEqual([1]);
    for (const [i, r] of requests.entries()) {
      expect(draftHint(i)).toContain(userTask);
      const current = r.messages.filter((m) =>
        m.content?.includes(currentPass),
      );
      const applicable = i >= 2 && i <= 16;
      expect(current).toHaveLength(applicable ? 1 : 0);
      if (!applicable) continue;
      expect(current[0].role).toBe("system");
      const requestNumber = 11 + i;
      expect(current[0].content).toContain(
        73 - requestNumber + " physical requests remain",
      );
      expect(current[0].content).toContain("Earlier draft feedback");
      expect(current[0].content).toContain("Independent acceptance is pending");
      expect(r.tools.map((t) => t.function.name)).toContain("write_file");
    }
    expect(draftHint(-1)).toContain("Report the unresolved failure");
  },
);

it("revokes the checked status when an IDE replaces the draft during a checkpoint", async () => {
  const saved = "// checked\n".repeat(80);
  const file = path.join(workspace, "test.js");
  let changed = false;
  const checks = await replaySavedDrafts(
    "jetbrains",
    [[11, saved], [12], [66], [67], [70], [71], [72]],
    { "": { status: "passed" } },
    (e) => {
      if (
        e.kind === "physical-delivery-checkpoint" &&
        e.remainingPhysicalRequests === 6
      ) {
        fs.writeFileSync(file, "// external version\n");
        changed = true;
      }
      if (e.type === "tool-result" && e.tool_use_id === "read-67")
        fs.writeFileSync(file, saved);
    },
  );
  expect(changed).toBe(true);
  expect(checks).toEqual([["", 11, draftDigest(saved)]]);
  expect(draftHint(2)).toContain(currentPass);
  for (let i = 3; i < requests.length; i++)
    expect(draftHint(i)).not.toContain(currentPass);
});

it("keeps a checked correction visible when the final request reuses its verdict", async () => {
  const checks = await replaySavedDrafts(
    "vscode",
    [
      [8, "// first\n"],
      [20, "// fixed\n".repeat(80)],
      [21],
      [22],
      [66],
      [70],
      [71],
      [72],
    ],
    { "": failedDraft, correction: { status: "passed" } },
  );
  expect(checks.map(([slot]) => slot)).toEqual(["", "correction"]);
  expect(draftHint(4)).toContain("Saved draft passed preflight.");
  for (const i of [5, 6, 7]) {
    expect(draftHint(i)).toContain(currentPass);
    expect(draftHint(i)).not.toContain("Saved draft passed preflight.");
  }
});

it.each(["cli", "vscode", "jetbrains"])(
  "checks revisions after a pass before the last edit and report on %s",
  async (entry) => {
    const drafts = Array.from({ length: 6 }, (_, n) => "// draft " + n + "\n");
    const checks = await replaySavedDrafts(
      entry,
      [
        [8, drafts[0]],
        [20, drafts[1]],
        [34, drafts[2]],
        [42, drafts[3]],
        [64, drafts[4]],
        [70],
        [71, drafts[5]],
        [72],
      ],
      {
        "": { status: "passed" },
        "final-1": { ...failedDraft, line: 3 },
        "final-2": failedDraft,
      },
    );
    expect(checks).toEqual([
      ["", 8, draftDigest(drafts[0])],
      ["final-1", 70, draftDigest(drafts[4])],
      ["final-2", 71, draftDigest(drafts[5])],
    ]);
    expect(draftHint(1)).toContain("Saved draft passed preflight.");
    expect(draftHint(1)).toContain(
      "Check the saved work against each requirement.",
    );
    expect(draftHint(1)).toContain("64 physical requests remain");
    for (const request of requests.slice(1))
      expect(JSON.stringify(request.messages)).not.toContain(
        "Save a usable draft early",
      );
    expect(draftHint(-2)).toContain("getter-only property");
    expect(draftHint(-2)).toContain('"line":3');
    expect(requests.at(-2).tools.map((t) => t.function.name)).toContain(
      "write_file",
    );
    expect(draftHint(-1)).toContain("final text-only request");
    expect(draftHint(-1)).toContain("Report the unresolved failure");
    expect(draftHint(-1)).toContain('"line":7');
    expect(draftHint(-1)).not.toMatch(
      /"line":3|passed preflight|save a confirmed repair/iu,
    );
    expect(JSON.stringify(requests)).not.toContain("private operator detail");
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "focuses unchanged failed drafts after read-only turns without removing tools on %s",
  async (entry) => {
    const draft = "// observation\n".repeat(80);
    const checks = await replaySavedDrafts(
      entry,
      [[7, draft], [60], [66], [68], [70], [71], [72]],
      {
        "": {
          status: "candidate-failed",
          code: "CANDIDATE_BEHAVIOR_NOT_DETECTED",
          path: "test.js",
          detail: "private operator detail",
        },
      },
    );
    expect(checks).toEqual([["", 7, draftDigest(draft)]]);
    expect(JSON.stringify(requests)).not.toContain("private operator detail");
    for (const [index, remaining] of [
      [3, 6],
      [5, 2],
    ]) {
      const hint = draftHint(index);
      expect(hint).toContain(remaining + " physical requests remain");
      expect(hint).toContain("Use the retained evidence to repair");
      expect(hint).not.toContain("Read back the draft");
      expect(hint.match(/CANDIDATE_BEHAVIOR_NOT_DETECTED/gu)).toHaveLength(1);
      expect(requests[index].tools.map((t) => t.function.name)).toEqual(
        expect.arrayContaining(["write_file", "read_file", "search_files"]),
      );
    }
    expect(draftHint(-1)).toContain("Report the unresolved failure");
    expect(draftHint(-1)).not.toContain("Use the retained evidence to repair");
  },
);

it.each(["passed", "candidate-failed", "unavailable", "stale", "replaced"])(
  "binds post-pass feedback to current bytes and avoids duplicate checks (%s)",
  async (mode) => {
    const first = "// original\n";
    const last = "// revised\n";
    const checks = await replaySavedDrafts(
      "cli",
      [[8, first], [70, last], [71, last], [72]],
      {
        "": { status: "passed" },
        "final-1":
          mode === "candidate-failed" || mode === "replaced"
            ? failedDraft
            : mode === "stale"
              ? { status: "passed", id: "old" }
              : { status: mode },
      },
      (event) => {
        if (mode === "replaced" && event.kind === "physical-final-status")
          fs.writeFileSync(
            path.join(workspace, "test.js"),
            "// external save\n",
          );
      },
    );
    expect(checks).toEqual([
      ["", 8, draftDigest(first)],
      ["final-1", 70, draftDigest(last)],
    ]);
    expect(draftHint(-2).includes("Saved draft passed preflight.")).toBe(
      mode === "passed",
    );
    expect(draftHint(-1)).not.toContain("Saved draft passed preflight.");
    expect(draftHint(-1).includes('"line":7')).toBe(
      mode === "candidate-failed",
    );
    if (mode === "unavailable" || mode === "stale")
      expect(draftHint(-1)).toContain(
        "Preflight could not verify the current draft",
      );
  },
);

it("checks a late edit to a passed correction even when retries skip the last tool checkpoint", async () => {
  const first = "// original\n";
  const correction = "// first repair\n";
  const last = "// revised again\n";
  const checks = await replaySavedDrafts(
    "cli",
    [[8, first], [20, correction], [21], [22], [71, last], [72]],
    {
      "": { ...failedDraft, line: 13 },
      correction: { status: "passed" },
      "final-1": failedDraft,
    },
  );
  expect(checks).toEqual([
    ["", 8, draftDigest(first)],
    ["correction", 22, draftDigest(correction)],
    ["final-1", 71, draftDigest(last)],
  ]);
  expect(draftHint(-2)).toContain("Saved draft passed preflight.");
  expect(draftHint(-1)).toContain('"line":7');
  expect(draftHint(-1)).not.toMatch(/"line":13|passed preflight/u);
});

it("uses a single early recheck for a changed pass and keeps the final check", async () => {
  const first = "// original\n";
  const edit = "// second version\n";
  const last = "// third version\n";
  const checks = await replaySavedDrafts(
    "cli",
    [[8, first], [66], [67, first], [68, edit], [69, last], [70], [71], [72]],
    {
      "": { status: "passed" },
      "final-1": { status: "passed" },
      "final-2": failedDraft,
    },
  );
  expect(checks).toEqual([
    ["", 8, draftDigest(first)],
    ["final-1", 68, draftDigest(edit)],
    ["final-2", 70, draftDigest(last)],
  ]);
  expect(draftHint(-1)).toContain("CANDIDATE_EXECUTION_FAILED");
  expect(draftHint(-1)).not.toContain("passed preflight");
});

it("keeps a late failure visible when the model tries to finish before repair", async () => {
  const first = "// original\n";
  const edit = "// changed\n";
  const last = "// repair\n";
  const checks = await replaySavedDrafts(
    "jetbrains",
    [[8, first], [66], [67, edit], [68, null], [69, last], [70], [71], [72]],
    {
      "": { status: "passed" },
      "final-1": failedDraft,
      "final-2": { status: "passed" },
    },
  );
  expect(checks).toEqual([
    ["", 8, draftDigest(first)],
    ["final-1", 67, draftDigest(edit)],
    ["final-2", 70, draftDigest(last)],
  ]);
  expect(draftHint(4)).toContain("CANDIDATE_EXECUTION_FAILED");
  expect(draftHint(-1)).not.toContain("CANDIDATE_EXECUTION_FAILED");
});

it("does not push repairs or request another check for an unchanged pass", async () => {
  const draft = "// observation\n".repeat(80);
  const checks = await replaySavedDrafts(
    "cli",
    [[8, draft], [60], [66], [68], [70], [71], [72]],
    { "": { status: "passed" } },
  );
  expect(checks).toEqual([["", 8, draftDigest(draft)]]);
  for (const index of [3, 5, 6])
    expect(draftHint(index)).not.toMatch(
      /Use the retained evidence to repair|Read back the draft|passed preflight/u,
    );
});

it.each(["candidate-failed", "passed", "unchanged", "replaced", "stale-pass"])(
  "binds signed feedback to the saved digest and reports only current failures on the text-only turn (%s)",
  async (outcome) => {
    const { publish } = await installMeter(5);
    vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
    const box = fs.mkdtempSync(path.join(workspace, "operator-"));
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", box);
    const correction = path.join(box, "correction");
    fs.mkdirSync(correction);
    const observed = [];
    const timer = setInterval(() => {
      for (const dir of [box, correction]) {
        const req = path.join(dir, "request.json");
        const res = path.join(dir, "response.json");
        if (!fs.existsSync(req) || fs.existsSync(res)) continue;
        const { id, files } = JSON.parse(fs.readFileSync(req, "utf8"));
        observed.push(files[0].digest);
        fs.writeFileSync(
          res,
          JSON.stringify({
            id,
            status:
              dir === correction && ["passed", "stale-pass"].includes(outcome)
                ? "passed"
                : "candidate-failed",
            code: "CANDIDATE_ASSERTION_FAILED",
            path: "test.js",
            line: dir === box ? 46 : 35,
          }),
        );
      }
    }, 10);
    try {
      const draft = 'it("checks the total", () => expect(3).toBe(1));\n';
      replies.push(
        () => {
          publish(1);
          return write("test.js", draft);
        },
        () => {
          publish(3); // A physical retry leaves two requests for edit and report.
          return {
            role: "assistant",
            content: "",
            tool_calls: [
              {
                id: "read-draft",
                type: "function",
                function: {
                  name: "read_file",
                  arguments: '{"path":"test.js","offset":1,"limit":12}',
                },
              },
            ],
          };
        },
        () => {
          publish(4);
          return write(
            "test.js",
            outcome === "unchanged"
              ? draft
              : draft.replace("toBe(1)", "toBe(2)"),
          );
        },
        () => {
          publish(5);
          return { role: "assistant", content: "Unresolved." };
        },
      );
      let replaced = false;
      const final = await captureMeteredRequests(
        4,
        {
          enabledToolNames: ["read_file", "write_file"],
          contextMemoryModelWindowTokens: 16384,
        },
        (event) => {
          if (
            (outcome === "replaced" &&
              event.kind === "candidate-correction-failed") ||
            (outcome === "stale-pass" && event.kind === "physical-final-status")
          ) {
            fs.writeFileSync(
              path.join(workspace, "test.js"),
              draft.replace("toBe(1)", "toBe(3)"),
            );
            replaced = true;
          }
        },
      );
      expect(replaced).toBe(["replaced", "stale-pass"].includes(outcome));
      expect(new Set(observed).size).toBe(outcome === "unchanged" ? 1 : 2);
      const content = (request) =>
        request.messages.map((m) => m.content).join("\n");
      expect(content(requests[1])).toContain('"line":46');
      expect(content(requests[1])).toContain(
        "edit the current draft incrementally",
      );
      expect(content(requests[1])).not.toContain(
        "fix confirmed test issues once",
      );
      expect(content(requests[2]).match(/"line":46/gu)).toHaveLength(1);
      expect(content(final).includes('"line":35')).toBe(
        outcome === "candidate-failed",
      );
      expect(content(final).includes('"line":46')).toBe(
        outcome === "unchanged",
      );
      expect(content(final)).not.toContain(
        "Use the updated diagnostic for a confirmed repair",
      );
      expect(content(final).includes("Report the unresolved failure")).toBe(
        ["candidate-failed", "unchanged"].includes(outcome),
      );
      expect(content(final).includes("Saved draft passed preflight.")).toBe(
        outcome === "passed",
      );
      expect(content(final).match(/final text-only request/gu)).toHaveLength(1);
      expect(content(final)).not.toContain("fix confirmed test issues once");
      expect(final.tools ?? []).toHaveLength(0);
    } finally {
      clearInterval(timer);
    }
  },
);

it("distinguishes the last tool opportunity from the final report after prolonged exploration", async () => {
  const { publish } = await installMeter(3);
  const taskProgressTracker = new TaskProgressTracker();
  for (let i = 0; i < 300; i++)
    taskProgressTracker.record(
      "search_files",
      { matches: [], count: 0 },
      { pattern: String(i) },
    );
  expect(taskProgressTracker.intervention.recovery).toBe(true);
  for (const i of [1, 2])
    replies.push(() => {
      publish(i);
      return {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            id: "search-" + i,
            type: "function",
            function: {
              name: "search_files",
              arguments: JSON.stringify({
                path: "test.js",
                pattern: "fact" + i,
              }),
            },
          },
        ],
      };
    });
  replies.push(() => {
    publish(3);
    return { role: "assistant", content: "Incomplete." };
  });
  await captureMeteredRequests(3, {
    enabledToolNames: ["search_files", "read_file", "write_file"],
    taskProgressTracker,
    contextMemoryModelWindowTokens: 16384,
  });
  const hints = (request) =>
    request.messages
      .filter((m) => m.role === "system" || m.role === "user")
      .map((m) => m.content)
      .join("\n");
  expect(hints(requests[0])).toContain("Task progress:");
  expect(hints(requests[1])).toContain("last opportunity to use tools");
  expect(hints(requests[1])).not.toContain(
    "use a focused search or the next authorized page",
  );
  expect(requests[1].tools.map((t) => t.function.name)).toEqual(
    expect.arrayContaining(["search_files", "write_file"]),
  );
  expect(hints(requests[2])).toContain("final text-only request");
  expect(hints(requests[2])).not.toContain("Task progress:");
  expect(requests[2].tools ?? []).toHaveLength(0);
});

it("checks the six and two request boundaries, observes the saved digest once and accepts a final summary", async () => {
  vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "native-delivery-recovery-v8");
  const { publish } = await installMeter(6);
  replies.push(
    () => {
      publish(2); // A transport replay was also billed against the allowance.
      return write();
    },
    () => {
      publish(4);
      return {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            id: "read-draft",
            type: "function",
            function: { name: "read_file", arguments: '{"path":"test.js"}' },
          },
        ],
      };
    },
    () => {
      publish(5);
      return {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            id: "read-final",
            type: "function",
            function: { name: "read_file", arguments: '{"path":"test.js"}' },
          },
        ],
      };
    },
    () => {
      publish(6);
      return {
        role: "assistant",
        content: "Saved. Independent verification still pending.",
      };
    },
  );
  const { events, messages } = await drive(Infinity);
  expect(
    events.find((e) => e.kind === "policy-configured")?.requestBudget,
  ).toEqual({
    taskId: "verify-03",
    physicalRequestsStarted: 0,
    remainingPhysicalRequests: 6,
    remainingModelTurns: null,
  });
  const checkpoints = events.filter(
    (e) => e.kind === "physical-delivery-checkpoint",
  );
  expect(checkpoints.map((e) => e.remainingPhysicalRequests)).toEqual([6, 2]);
  expect(checkpoints[0].files[0].status).toBe("unchanged");
  expect(checkpoints[1].files[0].status).toBe("changed");
  expect(events.filter((e) => e.kind === "first-verified-write")).toEqual([
    expect.objectContaining({
      requestsBeforeWrite: 2,
      remainingModelTurns: null,
      files: [
        expect.objectContaining({
          path: "test.js",
          digest: expect.stringMatching(/^sha256:/u),
        }),
      ],
    }),
  ]);
  expect(
    events.find((e) => e.kind === "physical-budget-exhausted")?.reason,
  ).toBe("saved-pending-acceptance");
  expect(events.at(-1).reason).toBe("complete");
  expect(requests).toHaveLength(4);
  const reminders = requests.map(({ messages }) =>
    messages.flatMap(
      ({ content }) =>
        String(content).match(
          /\d+ physical requests remain including this one/gu,
        ) ?? [],
    ),
  );
  expect(reminders).toEqual([
    ["6 physical requests remain including this one"],
    ["4 physical requests remain including this one"],
    ["2 physical requests remain including this one"],
    [],
  ]);
  expect(JSON.stringify(requests[1].messages)).not.toContain(
    "Files without verified changes",
  );
  expect(JSON.stringify(messages)).not.toMatch(
    /physical requests remain|final text-only request/u,
  );
});

it("does not invent a zero balance when request metering is unavailable", async () => {
  vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "native-delivery-recovery-v8");
  vi.stubEnv("CC_VERIFY01_REQUEST_BUDGET", "unavailable");
  replies.push(write());
  const { events } = await drive(Infinity);
  expect(
    events.find((e) => e.kind === "first-verified-write")?.requestsBeforeWrite,
  ).toBeNull();
  expect(events.at(-1).reason).toBe("complete");
  expect(requests).toHaveLength(2);
});

it("does not report a repeated early text-only answer as successful delivery", async () => {
  vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "native-delivery-recovery-v8");
  const box = fs.mkdtempSync(path.join(workspace, "operator-"));
  vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", box);
  vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
  const { publish } = await installMeter(72);
  replies.push(
    () => publish(1),
    () => publish(2),
  );
  await expect(drive(Infinity)).rejects.toMatchObject({
    code: "CC_DELIVERABLE_UNVERIFIED",
    files: [expect.objectContaining({ status: "unchanged" })],
  });
  expect(requests).toHaveLength(2);
  expect(fs.readdirSync(box)).toEqual([]);
});

it("keeps v7 unaware of an exhausted v8 meter", async () => {
  vi.stubEnv(
    "CC_VERIFY01_RECOVERY_POLICY",
    NATIVE_DELIVERY_FINAL_DRAFT_PREFLIGHT_POLICY,
  );
  const { publish } = await installMeter(1);
  publish(1);
  replies.push(write());
  const { events } = await drive(Infinity);
  expect(events.some((e) => e.kind === "first-verified-write")).toBe(false);
  expect(events.at(-1).reason).toBe("complete");
  expect(requests).toHaveLength(2);
});

it("does not send a 73rd request after an unchanged delivery on the real loopback broker", async () => {
  const { createLkDiagnosticBroker, LK_BROKER } =
    await import("../../scripts/verify01-lk-diagnostic-broker.mjs");
  const { LK_UNATTENDED_RUN_BUDGETS } =
    await import("../../scripts/verify01-lk-followup.mjs");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-physical-end-"));
  const sample = "first-run-win32-jetbrains";
  const broker = await createLkDiagnosticBroker({
    outputDir: path.join(root, "broker"),
    requestBudgetDirectory: root,
    maximumRequestsPerTask: 72,
    executionBudgets: LK_UNATTENDED_RUN_BUDGETS,
    key: "fixture-upstream",
    allowedTaskIds: [sample],
    budgetCheckpoint: true,
    stagedBudgetCheckpoint: true,
    allowTextOnlyRequests: true,
    async requestImpl(body) {
      requests.push(body);
      return {
        status: 200,
        raw: Buffer.from(
          JSON.stringify({
            model: LK_BROKER.model,
            choices: [
              {
                index: 0,
                finish_reason: "stop",
                message: { role: "assistant", content: "Done." },
              },
            ],
            usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
          }),
        ),
      };
    },
  });
  onTestFinished(async () => {
    await broker.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  broker.beginTask(sample);
  vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "native-delivery-recovery-v8");
  vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", "jetbrains");
  vi.stubEnv(
    "CC_VERIFY01_REQUEST_BUDGET",
    JSON.stringify(broker.requestBudgetBinding),
  );
  const post = (messages, tools) =>
    loopbackFetch(broker.baseUrl + "/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + broker.childKey },
      body: JSON.stringify({ model: LK_BROKER.model, messages, tools }),
    });
  // Reproduce the budget boundary, not the historical model's answers.
  for (let i = 0; i < 71; i++) {
    const response = await post([{ role: "user", content: "probe" }]);
    expect(response.status).toBe(200);
    await response.text();
  }
  const relay = vi.fn(async (_url, init) => {
    const body = JSON.parse(init.body);
    return post(body.messages, body.tools);
  });
  vi.stubGlobal("fetch", relay);
  await expect(drive(Infinity)).rejects.toMatchObject({
    code: "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED",
  });
  expect(relay).toHaveBeenCalledTimes(1);
  expect(requests).toHaveLength(72);
  expect(requests.at(-1).tools).toBeUndefined();
  expect(broker.taskStatus(sample)).toMatchObject({
    physicalRequestsStarted: 72,
    usageCompleteRequests: 72,
    errorCode: null,
  });
});

async function driveNativeDelivery(
  entry,
  allowedTools,
  maxTurns,
  deliveryPaths = ["test.js"],
) {
  const output = [];
  const options = {
    cwd: workspace,
    provider: "deepseek",
    model: "deepseek-chat",
    apiKey: "fixture",
    baseUrl: "https://native-recovery.invalid/v1",
    prompt: "Write independent tests.",
    permissionMode: "acceptEdits",
    hermeticExecution: true,
    exactToolNames: true,
    allowedTools,
    deliveryPaths,
    persist: false,
    ephemeral: true,
    outputFormat: "stream-json",
    stream: false,
    maxTurns,
    expandFileRefs: false,
    slashMacros: false,
    useRegisteredMcp: false,
    projectMemory: false,
  };
  const deps = {
    bootstrap: async () => ({ db: null }),
    getApprovalGate: async () => null,
    writeOut: (value) => output.push(value),
    writeErr: () => {},
  };
  async function* input() {
    yield JSON.stringify({ text: options.prompt }) + "\n";
  }
  const run =
    entry === "cli"
      ? await runAgentHeadless(options, deps)
      : await runAgentHeadlessStream(withTestEvolutionIngress(options), {
          ...deps,
          input: input(),
          agentLoop,
        });
  return { run, output, options };
}

it.each([
  ["cli", 42, "native-delivery-recovery-v8", 43],
  ["jetbrains", 66, "native-delivery-recovery-v8", 67],
  ["vscode", 42, "native-delivery-recovery-v8", 43],
  ["jetbrains", 42, NATIVE_DELIVERY_FINAL_DRAFT_PREFLIGHT_POLICY, null],
])(
  "checks a saved draft before immediate completion after an unchanged delivery on %s at %i (%s)",
  async (entry, start, policy, checkedAt) => {
    const { publish } = await installMeter(72);
    const box = fs.mkdtempSync(path.join(workspace, "operator-"));
    vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", policy);
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", box);
    const checks = [];
    const timer = setInterval(() => {
      const req = path.join(box, "request.json");
      if (checks.length || !fs.existsSync(req)) return;
      const { id, files } = JSON.parse(fs.readFileSync(req, "utf8"));
      checks.push([start + requests.length - 1, files[0].digest]);
      fs.writeFileSync(
        path.join(box, "response.json"),
        JSON.stringify({ id, status: "passed" }),
      );
    }, 10);
    const done = { role: "assistant", content: "Reported." };
    const draft = "// saved after reminder\n";
    replies = [done, write("test.js", draft), done].map((reply, i) => () => {
      publish(start + i);
      return reply;
    });
    try {
      const { run } = await driveNativeDelivery(entry, ["write_file"], 20);
      expect(run.exitCode).toBe(0);
      expect(requests).toHaveLength(3);
      expect(checks).toEqual(
        checkedAt === null ? [] : [[checkedAt, draftDigest(draft)]],
      );
    } finally {
      clearInterval(timer);
    }
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "nudges %s delivery after mixed searches without restricting useful reads or edits",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    fs.writeFileSync(
      path.join(workspace, "source.txt"),
      "anchor\none\ntwo\nthree\n",
    );
    const lookup = (turn, term) => ({
      id: `search-${turn}-${term}`,
      type: "function",
      function: {
        name: "search_files",
        arguments: JSON.stringify({ path: "source.txt", pattern: term }),
      },
    });
    replies = [null, "one", "two", "three"].map((term, turn) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        lookup(turn, "anchor"),
        ...(term ? [lookup(turn, term)] : []),
      ],
    }));
    replies.push(write(), { role: "assistant", content: "Written." });
    const { run, output, options } = await driveNativeDelivery(
      entry,
      ["read_file", "search_files", "write_file"],
      30,
    );
    expect(run.exitCode).toBe(0);
    const nudged = (request) =>
      request.messages.some(
        (message) =>
          message.role === "system" && message.content.includes("reviewable"),
      );
    expect(requests.slice(0, 4).some(nudged)).toBe(false);
    expect(nudged(requests[4])).toBe(true);
    expect(requests[4].tools.map((tool) => tool.function.name)).toEqual(
      expect.arrayContaining(["read_file", "search_files", "write_file"]),
    );
    expect(nudged(requests[5])).toBe(false);
    expect(fs.readFileSync(path.join(workspace, "test.js"), "utf8")).toBe(
      "// independent candidate\n",
    );
    const trace = inspectModelTrace(output.join(""), ["test.js"], workspace, {
      expectedProvider: options.provider,
      expectedModel: options.model,
      allowSessionEnd: entry !== "cli",
    });
    expect(trace).toMatchObject({
      pass: true,
      settled: true,
      scoped: true,
      delivered: true,
    });
  },
);

it.each(["repeated searches", "repeated reads mixed with new searches"])(
  "interrupts %s during task recovery and resumes discovery after an edit",
  async (scenario) => {
    const search = (batch, count) => ({
      role: "assistant",
      content: "",
      tool_calls: Array.from({ length: count }, (_, index) => ({
        id: `search-${batch}-${index}`,
        type: "function",
        function: {
          name:
            scenario.startsWith("repeated reads") && index === 7
              ? "read_file"
              : "search_files",
          arguments: JSON.stringify({
            path: "test.js",
            ...(scenario.startsWith("repeated reads") && index === 7
              ? {}
              : {
                  pattern:
                    scenario === "repeated searches"
                      ? "placeholder"
                      : `fact-${batch}-${index}`,
                }),
          }),
        },
      })),
    });
    replies = [search(0, 8), search(1, 8), search(2, 8), search(3, 1), write()];
    const { events } = await drive(40);
    const toolsAt = (index) =>
      requests[index].tools.map((tool) => tool.function.name);
    expect(toolsAt(2)).toContain("search_files");
    expect(toolsAt(3)).not.toContain("search_files");
    if (scenario === "repeated searches")
      expect(toolsAt(3)).toContain("read_file");
    else expect(toolsAt(3)).not.toContain("read_file");
    expect(toolsAt(3)).toContain("write_file");
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "tool-pre-execution-denied",
        tool_use_id: "search-3-0",
      }),
    );
    expect(toolsAt(5)).toContain("search_files");
    expect(events.at(-1)).toMatchObject({
      type: "run-ended",
      reason: "complete",
    });
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "offers the missing saved lines once when a %s recovery read is clipped",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const source = path.join(workspace, "test.js");
    const text = Array.from({ length: 79 }, (_, i) =>
      ("// row " + (i + 1)).padEnd(50, "."),
    ).join("\n");
    // Recreate earlier provider selections and the smaller result budget
    // at the boundary of the first authorized read. Tool access, the saved
    // version, recovery admission and the next page all use the agent loop.
    const original = ReadFileLoopGuard.prototype.read;
    vi.spyOn(ReadFileLoopGuard.prototype, "read").mockImplementationOnce(
      function (args, info, readPage, advance) {
        for (const [offset, limit] of [
          [1, 80],
          [1, 80],
          [1, 40],
          [41, 40],
        ]) {
          const page = original.call(
            this,
            { ...args, offset, limit },
            info,
            readPage,
            advance,
          );
          this.observeVisibleMessages([{ role: "tool", content: page }]);
          this.observeVisibleMessages([]);
        }
        return original.call(
          this,
          args,
          info,
          (request) => readPage(request, 2048 + 2 + 74 * 52),
          advance,
        );
      },
    );
    const call = (id, name, args) => ({
      id,
      type: "function",
      function: { name, arguments: JSON.stringify(args) },
    });
    const batch = (...tool_calls) => ({
      role: "assistant",
      content: "",
      tool_calls,
    });
    const read = (id, offset, limit) =>
      call(id, "read_file", { path: source, offset, limit });
    const search = (id) =>
      batch(call(id, "search_files", { path: "test.js", pattern: "row 1" }));
    replies = [
      write("test.js", text),
      batch(read("clip", 1, 80)),
      search("s1"),
      search("s2"),
      search("s3"),
      batch(
        read("too-long", 75, 10),
        read("finish", 75, 5),
        read("spent", 75, 5),
      ),
    ];
    const { events } = await drive(30);
    const result = (id) =>
      events.find((e) => e.type === "tool-result" && e.tool_use_id === id)
        ?.result;
    expect(result("clip")).toMatchObject({
      range: { endLine: 74 },
      nextRead: { offset: 75, limit: 5 },
    });
    expect(result("too-long")).toMatchObject({
      code: "CC_TOOL_RECOVERY_PAUSED",
      nextReads: [result("clip").nextRead],
    });
    expect(result("finish")).toMatchObject({
      range: { startLine: 75, endLine: 79 },
      content: text.split("\n").slice(74).join("\n"),
    });
    expect(result("spent")).toMatchObject({ code: "CC_TOOL_RECOVERY_PAUSED" });
    expect(fs.readFileSync(source, "utf8")).toBe(text);
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "reports the intervening unread lines without consuming the next %s page",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const file = "messages.js";
    const lines = Array.from({ length: 44 }, (_, i) => "// message " + (i + 1));
    fs.writeFileSync(path.join(workspace, file), lines.join("\n"));
    const read = (id, offset, limit) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id,
          type: "function",
          function: {
            name: "read_file",
            arguments: JSON.stringify({ path: file, offset, limit }),
          },
        },
      ],
    });
    const output = (req, id) =>
      JSON.parse(req.messages.find((m) => m.tool_call_id === id).content);
    replies = [
      read("start", 1, 10),
      read("later", 21, 10),
      read("missing", 11, 10),
    ];
    await drive(15);
    const later = output(requests[2], "later");
    expect(later.readProgress.unreadRange).toEqual({
      startLine: 11,
      endLine: 20,
    });
    expect(later.nextRead.offset).toBe(31);
    expect(later.content).toBe(lines.slice(20, 30).join("\n"));
    const missing = output(requests[3], "missing");
    expect(missing.content).toBe(lines.slice(10, 20).join("\n"));
    expect(missing.readProgress.unreadRange).toBeUndefined();
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "offers a complete saved statement to %s only through an explicit new read",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const lines = [
      "// before",
      "const data = {",
      '  "id": 1,',
      '  "ok": true,',
      "};",
      "// after",
    ];
    const file = "test.js";
    const original = ReadFileLoopGuard.prototype.read;
    vi.spyOn(ReadFileLoopGuard.prototype, "read").mockImplementationOnce(
      function (args, info, readPage, advance) {
        for (const [offset, limit] of [
          [1, 6],
          [1, 1],
          [6, 1],
          [2, 4],
        ]) {
          const result = original.call(
            this,
            { ...args, offset, limit },
            info,
            readPage,
            advance,
          );
          this.observeVisibleMessages([{ role: "tool", content: result }]);
          this.observeVisibleMessages([]);
        }
        return original.call(this, args, info, readPage, advance);
      },
    );
    const read = (id, args) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id,
          type: "function",
          function: { name: "read_file", arguments: JSON.stringify(args) },
        },
      ],
    });
    const output = (req, id) =>
      JSON.parse(req.messages.find((m) => m.tool_call_id === id).content);
    replies = [
      write(file, lines.join("\n")),
      read("cut-statement", { path: file, offset: 2, limit: 3 }),
      (req) => {
        const cut = output(req, "cut-statement");
        expect(cut.content).toBeUndefined();
        expect(cut.recoveryRead).toMatchObject({
          path: file,
          offset: 2,
          limit: 4,
          fileVersion: expect.any(String),
        });
        return read("exact-statement", cut.recoveryRead);
      },
    ];
    await drive(15);
    const complete = output(requests[3], "exact-statement");
    expect(complete.content).toBe(lines.slice(1, 5).join("\n"));
    expect(complete.readProgress.newContent).toBe(false);
    expect(fs.readFileSync(path.join(workspace, file), "utf8")).toBe(
      lines.join("\n"),
    );
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "finishes a previously clipped section after %s context loss without granting another review",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const file = "pricing.js";
    const source = Array.from({ length: 145 }, (_, i) =>
      ("// row " + (i + 1)).padEnd(40, "."),
    ).join("\n");
    fs.writeFileSync(path.join(workspace, file), source);
    const original = ReadFileLoopGuard.prototype.read;
    // Seed earlier reviews with the approved reader, including the smaller
    // page the provider saw and then evicted. The current calls go through
    // the agent, real file permissions and model projection.
    vi.spyOn(ReadFileLoopGuard.prototype, "read").mockImplementationOnce(
      function (args, info, readPage, advance) {
        for (const [offset, limit, budget] of [
          [1, 145],
          [5, 20],
          [30, 19],
          [60, 65, 4096],
        ]) {
          const result = original.call(
            this,
            { ...args, offset, limit },
            info,
            (r) => readPage(r, budget),
            advance,
          );
          if (budget) expect(result.truncated).toBe(true);
          this.observeVisibleMessages([{ role: "tool", content: result }]);
          this.observeVisibleMessages([]);
        }
        return original.call(this, args, info, readPage, advance);
      },
    );
    const read = (id) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id,
          type: "function",
          function: {
            name: "read_file",
            arguments: JSON.stringify({ path: file, offset: 60, limit: 65 }),
          },
        },
      ],
    });
    replies = [read("finish-section"), read("repeat-section")];
    const { events } = await drive(12);
    const result = (id) =>
      events.find((e) => e.type === "tool-result" && e.tool_use_id === id)
        ?.result;
    expect(result("finish-section")).toMatchObject({
      range: { startLine: 60, endLine: 124 },
      readRecovery: { action: "context-restore" },
      readProgress: { newContent: false },
    });
    const visible = requests[1].messages.find(
      (m) => m.tool_call_id === "finish-section",
    );
    expect(JSON.parse(visible.content).content).toBe(
      source.split("\n").slice(59, 124).join("\n"),
    );
    expect(result("repeat-section")).toMatchObject({
      contentOmitted: true,
      visibleRange: { startLine: 60, endLine: 124 },
    });
    expect(result("repeat-section").recoveryRead).toBeUndefined();
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "delivers complete JSON records to %s across two authorized pages",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const file = "inventory.json";
    const source = JSON.stringify(
      {
        items: Array.from({ length: 50 }, (_, i) => ({
          id: i,
          label: "record " + i,
        })),
      },
      null,
      2,
    );
    fs.writeFileSync(path.join(workspace, file), source);
    const read = (id, args) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id,
          type: "function",
          function: { name: "read_file", arguments: JSON.stringify(args) },
        },
      ],
    });
    let page;
    replies = [
      read("page1", { path: file, offset: 1, limit: 12 }),
      (request) => {
        page = JSON.parse(
          request.messages.find((m) => m.tool_call_id === "page1").content,
        );
        expect(page.sourceRecovery.action).toBe("complete-json-records");
        expect(page.content).toBe(
          source.slice(page.readSpan.start, page.readSpan.end),
        );
        expect(page.content).toContain("record 0");
        expect(page.contentOmitted).toBeUndefined();
        return read("page2", page.nextRead);
      },
      (request) => {
        const next = JSON.parse(
          request.messages.find((m) => m.tool_call_id === "page2").content,
        );
        expect(next.fileVersion).toBe(page.fileVersion);
        expect(next.readSpan.start).toBe(page.readSpan.end);
        expect(next.content).toContain("record 2");
        expect(next.contentOmitted).toBeUndefined();
        return write();
      },
    ];
    const { events } = await drive(15);
    expect(events.at(-1)).toMatchObject({
      type: "run-ended",
      reason: "complete",
    });
    expect(
      events.filter((e) => e.type === "tool-result" && e.tool === "read_file"),
    ).toHaveLength(2);
    expect(fs.readFileSync(path.join(workspace, file), "utf8")).toBe(source);
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "does not keep recommending an omitted excerpt on %s",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const file = "repeated.js";
    const text =
      'const values = [\n  {"value": 1, "value": 2}\n];\nconst ready = true;\nuse(ready);';
    fs.writeFileSync(path.join(workspace, file), text);
    const get = (id, offset, limit) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id,
          type: "function",
          function: {
            name: "read_file",
            arguments: JSON.stringify({ path: file, offset, limit }),
          },
        },
      ],
    });
    replies = [
      get("first", 1, 3),
      get("other", 4, 1),
      get("repeat", 1, 3),
      (request) => {
        const result = (id) =>
          JSON.parse(
            request.messages.find((m) => m.tool_call_id === id).content,
          );
        expect(result("first").nextRead.offset).toBe(1);
        expect(result("other").content).toContain("ready");
        expect(result("repeat").contentOmitted).toBe(true);
        expect(result("repeat").nextRead).toBeUndefined();
        expect(result("repeat").hint).toContain("search_files");
        return write();
      },
    ];
    const { events } = await drive(15);
    expect(events.at(-1)).toMatchObject({
      type: "run-ended",
      reason: "complete",
    });
    expect(fs.readFileSync(path.join(workspace, file), "utf8")).toBe(text);
    expect(fs.readFileSync(path.join(workspace, "test.js"), "utf8")).toBe(
      "// independent candidate\n",
    );
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "honors a visible unfinished page during %s delivery recovery without admitting a different range",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const source = path.join(workspace, "continuation.txt");
    fs.writeFileSync(
      source,
      Array.from({ length: 600 }, (_, i) => "row-" + (i + 1) + "\n").join(""),
    );
    const call = (id, name, args) => ({
      id,
      type: "function",
      function: { name, arguments: JSON.stringify(args) },
    });
    const batch = (...tool_calls) => ({
      role: "assistant",
      content: "",
      tool_calls,
    });
    const search = (id) =>
      batch(
        call(id, "search_files", { path: "test.js", pattern: "placeholder" }),
      );
    let cursor;
    replies = [
      batch(
        call("read-start", "read_file", {
          path: source,
          offset: 1,
          limit: 100,
        }),
      ),
      search("search-start"),
      search("repeat-1"),
      search("repeat-2"),
      (request) => {
        const page = JSON.parse(
          request.messages.find((m) => m.tool_call_id === "read-start").content,
        );
        cursor = page.nextRead;
        expect(cursor).toMatchObject({
          offset: 101,
          limit: 100,
          fileVersion: expect.any(String),
        });
        const tools = request.tools.map((t) => t.function.name);
        expect(tools).toContain("read_file");
        expect(tools).not.toContain("search_files");
        return batch(
          call("review-visible", "read_file", {
            path: source,
            offset: 64,
            limit: 16,
          }),
          call("changed-cursor", "read_file", { ...cursor, offset: 102 }),
          // Omitted UTF-8 must identify the same page and consume the same slot.
          call("continue-page", "read_file", {
            ...cursor,
            encoding: undefined,
          }),
          call("already-used", "read_file", cursor),
        );
      },
      write(),
    ];
    const { events } = await drive(30);
    const result = (id) =>
      events.find((e) => e.type === "tool-result" && e.tool_use_id === id)
        ?.result;
    expect(result("review-visible")).toMatchObject({
      code: "CC_TOOL_RECOVERY_PAUSED",
      error: expect.stringContaining("lines 1-100"),
      visibleRange: { startLine: 1, endLine: 100 },
      nextReads: [cursor],
    });
    expect(result("review-visible")).not.toHaveProperty("content");
    expect(result("changed-cursor")).not.toHaveProperty("visibleRange");
    expect(result("changed-cursor")).toMatchObject({
      code: "CC_TOOL_RECOVERY_PAUSED",
      nextReads: [cursor],
    });
    expect(result("continue-page")).toMatchObject({
      content: expect.stringContaining("row-101"),
      fileVersion: cursor.fileVersion,
    });
    expect(result("already-used")).toMatchObject({
      code: "CC_TOOL_RECOVERY_PAUSED",
    });
    expect(events.at(-1)).toMatchObject({
      type: "run-ended",
      reason: "complete",
    });
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "honors the exact bounded recoveryRead presented during %s hard recovery",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const file = "test.js";
    const rows = Array.from(
      { length: 32 },
      (_, i) => `const row${i} = { 'kind': true, };`,
    );
    const source = rows.join("\n");
    const original = ReadFileLoopGuard.prototype.read;
    vi.spyOn(ReadFileLoopGuard.prototype, "read").mockImplementationOnce(
      function (args, info, readPage, advance) {
        // Recreate the two delivered versions of the same range before the
        // provider evicts them. The next read is the actual authorized tool.
        for (const request of [
          { ...args, offset: undefined, limit: undefined },
          args,
        ]) {
          const page = original.call(this, request, info, readPage, advance);
          this.observeVisibleMessages([{ role: "tool", content: page }]);
          this.observeVisibleMessages([]);
        }
        this.repeatedBatches = 1;
        return original.call(this, args, info, readPage, advance);
      },
    );
    const call = (id, args) => ({
      id,
      type: "function",
      function: { name: "read_file", arguments: JSON.stringify(args) },
    });
    const batch = (...tool_calls) => ({
      role: "assistant",
      content: "",
      tool_calls,
    });
    let cursor;
    replies = [
      write(file, source),
      batch(call("offer", { path: file, offset: 1, limit: 80 })),
      (request) => {
        const offer = JSON.parse(
          request.messages.find((m) => m.tool_call_id === "offer").content,
        );
        cursor = offer.recoveryRead;
        expect(cursor).toMatchObject({
          offset: 1,
          limit: 16,
          fileVersion: expect.any(String),
        });
        expect(request.tools.map((tool) => tool.function.name)).toContain(
          "read_file",
        );
        return batch(
          call("changed-bound", { ...cursor, limit: 17 }),
          call("follow-bound", { ...cursor, path: file, encoding: undefined }),
          call("used-bound", cursor),
        );
      },
    ];
    const { events } = await drive(15);
    const result = (id) =>
      events.find(
        (event) => event.type === "tool-result" && event.tool_use_id === id,
      )?.result;
    expect(result("changed-bound")).toMatchObject({
      code: "CC_TOOL_RECOVERY_PAUSED",
      nextReads: [cursor],
    });
    expect(result("follow-bound").content).toBe(rows.slice(0, 16).join("\n"));
    expect(result("used-bound")).toMatchObject({
      code: "CC_TOOL_RECOVERY_PAUSED",
    });
    expect(result("used-bound").content).toBeUndefined();
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "leaves a long %s draft untouched and offers one authorized read on a missing literal",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const file = "test.js";
    const lines = Array.from({ length: 128 }, (_, i) => "// item " + i);
    lines[53] = "  deliveryQuantity: actual,";
    lines[92] = "  await checkValue(";
    lines[93] = "    currentItem,";
    const content = lines.join("\n");
    const call = (id, name, args) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        },
      ],
    });
    const reject = (id, old_string) =>
      call(id, "edit_file", { path: file, old_string, new_string: "wrong" });
    const inspect = (id, line) => (request) => {
      const result = JSON.parse(
        request.messages.find((m) => m.tool_call_id === id).content,
      );
      expect(result.error).toMatch(/old_string not found/u);
      expect(result.contextLine).toBe(line);
      expect(result).not.toHaveProperty("content");
      expect(result.recoveryRead.offset).toBe(line - 10);
      return call("inspect-" + id, "read_file", result.recoveryRead);
    };
    const save = write(file, content);
    save.tool_calls[0].id = "second-save";
    replies = [
      write(file, content + "\n"),
      reject("field", "deliveryQuantity: previous,"),
      inspect("field", 54),
      save,
      reject("block", ["// changed", lines[92], lines[93]].join("\n")),
      inspect("block", 93),
      call("prior-edit", "edit_file", {
        path: file,
        old_string: lines[21],
        new_string: "// renamed",
      }),
      reject("indent", "await checkValue(\n  currentItem,"),
      (request) => {
        const result = JSON.parse(
          request.messages.find((m) => m.tool_call_id === "indent").content,
        );
        expect(result.hint).toMatch(
          /indentation.*line 93.*2 spaces.*0 spaces/i,
        );
        return inspect("indent", 93)(request);
      },
    ];
    const { events } = await drive(24);
    for (const id of ["field", "block", "indent"]) {
      const result = events.find(
        (e) => e.type === "tool-result" && e.tool_use_id === "inspect-" + id,
      )?.result;
      expect(result).toMatchObject({
        readRecovery: { action: "edit-anchor-refresh" },
        content: expect.stringContaining(
          id === "field" ? lines[53] : lines[92],
        ),
      });
    }
    expect(fs.readFileSync(path.join(workspace, file), "utf8")).toBe(
      content.replace(lines[21], "// renamed"),
    );
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "recovers stale and ambiguous literal edits without applying guesses on %s",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const file = "test.js";
    const before = Array.from({ length: 160 }, (_, i) =>
      i === 29 || i === 45
        ? "duplicate"
        : i === 92
          ? "prior"
          : "line-" + (i + 1),
    ).join("\n");
    const batch = (id, name, args) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        },
      ],
    });
    const edit = (id, old_string, new_string) =>
      batch(id, "edit_file", { path: file, old_string, new_string });
    const readBack = (id, from, expected) => (request) => {
      const reply = JSON.parse(
        request.messages.find((m) => m.tool_call_id === from).content,
      );
      expect(reply).toMatchObject({
        ...expected,
        recoveryRead: { limit: 80, fileVersion: expect.any(String) },
      });
      expect(reply).not.toHaveProperty("content");
      return batch(id, "read_file", reply.recoveryRead);
    };
    replies = [
      write(file, before),
      edit("double", "duplicate", "wrong"),
      readBack("both", "double", { occurrences: 2, matchLines: [30, 46] }),
      edit("apply", "prior", "updated"),
      edit("stale", "prior", "wrong"),
      readBack("latest", "stale", { lastEditLine: 93 }),
      { role: "assistant", content: "Done." },
    ];
    const { events } = await drive(30);
    for (const [id, word] of [
      ["both", "duplicate"],
      ["latest", "updated"],
    ]) {
      const result = events.find(
        (e) => e.type === "tool-result" && e.tool_use_id === id,
      )?.result;
      expect(result).toMatchObject({
        content: expect.stringContaining(word),
        readRecovery: { action: "edit-anchor-refresh" },
      });
    }
    expect(fs.readFileSync(path.join(workspace, file), "utf8")).toBe(
      before.replace("prior", "updated"),
    );
    expect(requests).toHaveLength(7);
  },
);

it("gives the provider the exact source read it can use during file delivery recovery", async () => {
  const source = path.join(workspace, "source.txt");
  fs.writeFileSync(source, `${"a".repeat(20000)}needle${"b".repeat(20000)}\n`);
  const call = (id, name, arguments_) => ({
    id,
    type: "function",
    function: { name, arguments: JSON.stringify(arguments_) },
  });
  const batch = (...tool_calls) => ({
    role: "assistant",
    content: "",
    tool_calls,
  });
  const search = (id) =>
    batch(
      call(id, "search_files", {
        path: source,
        pattern: "needle",
        contextChars: 30000,
      }),
    );
  const recoveryHeader = "[Retained search continuation cursors]\n";
  let allowed;
  replies = [
    search("initial-search"),
    search("repeated-search-1"),
    search("repeated-search-2"),
    (request) => {
      expect(request.tools.map((tool) => tool.function.name)).toContain(
        "read_file",
      );
      expect(request.tools.map((tool) => tool.function.name)).not.toContain(
        "search_files",
      );
      expect(
        request.messages.some(
          (message) =>
            message.role === "system" &&
            message.content.includes("read_file only accepts an exact cursor"),
        ),
      ).toBe(true);
      const recovery = request.messages
        .filter((message) => message.role === "tool")
        .flatMap(
          (message) => JSON.parse(message.content).retainedReadContext || [],
        )
        .find((hint) => hint.startsWith(recoveryHeader));
      [allowed] = JSON.parse(recovery.slice(recoveryHeader.length));
      expect(allowed).toMatchObject({ path: source, raw: true });
      return batch(
        call("unbound-read", "read_file", {
          ...allowed,
          limit: allowed.limit + 1,
        }),
        call("bound-read", "read_file", allowed),
      );
    },
    write(),
  ];
  const { events } = await drive(30);
  const result = (id) =>
    events.find(
      (event) => event.type === "tool-result" && event.tool_use_id === id,
    )?.result;
  expect(result("unbound-read")).toMatchObject({
    code: "CC_TOOL_RECOVERY_PAUSED",
    nextReads: [allowed],
  });
  expect(result("bound-read")).toMatchObject({
    path: source,
    content: expect.any(String),
  });
  expect(events.at(-1)).toMatchObject({
    type: "run-ended",
    reason: "complete",
  });
});

it.each([false, true])(
  "checks real file changes before an early checkpoint (already saved=%s)",
  async (saved) => {
    const read = ["test.js", "notes.md", "outline.md"].map((file, index) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id: `read-${index}`,
          type: "function",
          function: {
            name: "read_file",
            arguments: JSON.stringify({ path: file }),
          },
        },
      ],
    }));
    replies = saved ? [write(), ...read] : [...read, write()];
    const { events } = await drive(9);
    expect(requests).toHaveLength(5);
    const checkpoints = events.filter(
      (event) => event.kind === "budget-checkpoint-requested",
    );
    expect(checkpoints).toHaveLength(saved ? 0 : 1);
    if (!saved) {
      expect(checkpoints[0].remainingModelTurns).toBe(6);
      expect(
        requests[3].messages.some((message) =>
          message.content?.includes("budget is nearly exhausted"),
        ),
      ).toBe(true);
    }
  },
);

it("allows the search result's exact read cursor during recovery and still denies an unrelated broad read", async () => {
  const batch = (prefix, calls) => ({
    role: "assistant",
    tool_calls: calls.map(([name, args], index) => ({
      id: `${prefix}-${index}`,
      type: "function",
      function: { name, arguments: JSON.stringify(args) },
    })),
  });
  const searches = Array.from({ length: 8 }, () => [
    "search_files",
    { path: "test.js", pattern: "placeholder" },
  ]);
  replies = [
    ...[0, 1, 2].map((i) => batch("search" + i, searches)),
    (request) => {
      const hit = request.messages
        .filter(({ role }) => role === "tool")
        .flatMap(({ content }) => JSON.parse(content).matches ?? [])[0];
      expect(hit.nextRead).toMatchObject({
        path: "test.js",
        offset: 1,
        column: 1,
        limit: 5,
        raw: true,
        encoding: "utf8",
        fileVersion: expect.any(String),
      });
      return batch("follow", [
        ["read_file", hit.nextRead],
        ["read_file", { path: "test.js" }],
      ]);
    },
    write(),
  ];
  const { events } = await drive(40);
  expect(events).toContainEqual(
    expect.objectContaining({
      type: "tool-executing",
      tool_use_id: "follow-0",
    }),
  );
  expect(events).toContainEqual(
    expect.objectContaining({
      type: "tool-pre-execution-denied",
      tool_use_id: "follow-1",
    }),
  );
});

it.each([false, true])(
  "checks again at the final reminder window (saved after the early checkpoint=%s)",
  async (saved) => {
    const reads = Array.from({ length: 7 }, (_, index) => ({
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id: `explore-${index}`,
          type: "function",
          function: {
            name: "read_file",
            arguments: JSON.stringify({ path: `notes-${index}.md` }),
          },
        },
      ],
    }));
    replies = [...reads];
    replies.splice(saved ? 3 : 7, 0, write());
    replies.push({ role: "assistant", content: "Saved the candidate." });
    const { events } = await drive(9);
    const reminders = events.filter(
      (event) => event.kind === "budget-checkpoint-requested",
    );
    expect(reminders.map((event) => event.remainingModelTurns)).toEqual(
      saved ? [6] : [6, 2],
    );
    expect(requests).toHaveLength(9);
    expect(fs.readFileSync(path.join(workspace, "test.js"), "utf8")).toContain(
      "independent candidate",
    );
  },
);

it.each([false, true])(
  "uses the last turn to summarize an existing deliverable after prolonged reading (tool returned=%s)",
  async (requestedTool) => {
    replies = [write()];
    for (let index = 0; index < 7; index++) {
      replies.push({
        role: "assistant",
        tool_calls: [
          {
            id: `continued-read-${index}`,
            type: "function",
            function: {
              name: "read_file",
              arguments: JSON.stringify({ path: `notes-${index}.md` }),
            },
          },
        ],
      });
    }
    replies.push((body) => {
      expect(body.tools ?? []).toEqual([]);
      expect(
        body.messages.some((message) =>
          message.content?.includes("final delivery summary"),
        ),
      ).toBe(true);
      return requestedTool
        ? write()
        : {
            role: "assistant",
            content: "Saved the candidate. Checks remain unverified.",
          };
    });
    const { events } = await drive(9);
    expect(requests).toHaveLength(9);
    expect(
      events.filter(
        (event) =>
          event.type === "tool-executing" && event.tool === "write_file",
      ),
    ).toHaveLength(1);
    expect(
      events.some((event) => event.type === "iteration-budget-exhausted"),
    ).toBe(requestedTool);
    const final = events.find((event) => event.type === "response-complete");
    if (requestedTool)
      expect(final?.content).toContain("Iteration budget exhausted");
    else
      expect(final?.content).toBe(
        "Saved the candidate. Checks remain unverified.",
      );
  },
);

it("reports an ordinary built-in write at the budget boundary without declaring delivery complete", async () => {
  vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "");
  replies = [write()];
  const output = [];
  const run = await runAgentHeadless(
    {
      prompt: "Write independent tests.",
      cwd: workspace,
      provider: "deepseek",
      model: "deepseek-chat",
      apiKey: "fixture",
      baseUrl: "https://native-recovery.invalid/v1",
      outputFormat: "stream-json",
      stream: false,
      ephemeral: true,
      hermeticExecution: true,
      exactToolNames: true,
      allowedTools: ["write_file"],
      maxTurns: 1,
      expandFileRefs: false,
      slashMacros: false,
      projectMemory: false,
    },
    {
      bootstrap: async () => ({ db: null }),
      getApprovalGate: async () => null,
      writeOut: (value) => output.push(value),
      writeErr: () => {},
    },
  );
  const result = output.join("").trim().split("\n").map(JSON.parse).at(-1);
  expect(run.exitCode).toBe(exitCodes.HEADLESS_EXIT_CODES.MAX_TURNS);
  expect(requests).toHaveLength(1);
  expect(result).toMatchObject({
    type: "result",
    subtype: "error_max_turns",
    is_error: true,
    budget_recovery: {
      reason: "turn_budget_exhausted",
      can_resume: false,
      saved_files: [
        {
          path: "test.js",
          digest: expect.stringMatching(/^sha256:[a-f0-9]{64}$/u),
        },
      ],
    },
  });
});

it("continues an unchanged delivery once in the same conversation and accounts for each request", async () => {
  replies = [
    { role: "assistant", content: "I have not written the test yet." },
    write(),
    { role: "assistant", content: "Written." },
  ];
  const { events, messages } = await drive();
  expect(requests).toHaveLength(3);
  expect(
    requests[1].messages.some((message) =>
      message.content?.includes("unchanged placeholder"),
    ),
  ).toBe(true);
  expect(messages[0].content).toBe("Write independent tests.");
  expect(
    events.filter((event) => event.kind === "unchanged-delivery-continuation"),
  ).toHaveLength(1);
  expect(events.filter((event) => event.type === "token-usage")).toHaveLength(
    3,
  );
  expect(
    events.filter((event) => event.type === "response-complete"),
  ).toHaveLength(1);
  expect(fs.readFileSync(path.join(workspace, "test.js"), "utf8")).toBe(
    "// independent candidate\n",
  );
});

it("never loops on repeated refusal or extends a spent turn budget", async () => {
  const first = await drive();
  expect(requests).toHaveLength(2);
  expect(
    first.events.filter(
      (event) => event.kind === "unchanged-delivery-continuation",
    ),
  ).toHaveLength(1);
  requests.length = 0;
  const second = await drive(1);
  expect(requests).toHaveLength(1);
  expect(
    second.events.some(
      (event) => event.kind === "unchanged-delivery-continuation",
    ),
  ).toBe(false);
  expect(fs.readFileSync(path.join(workspace, "test.js"), "utf8")).toBe(
    "// placeholder\n",
  );
});

it.each(["cli", "vscode", "jetbrains"])(
  "%s can finish an unchanged delivery in the same budgeted attempt",
  async (entry) => {
    vi.stubEnv(
      "CC_VERIFY01_RECOVERY_POLICY",
      NATIVE_DELIVERY_FIRST_PASS_POLICY,
    );
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    replies = [
      { role: "assistant", content: "I have not written the test yet." },
      write(),
      { role: "assistant", content: "Written." },
    ];
    const { events } = await drive(3);
    expect(requests).toHaveLength(3);
    expect(
      events.find((event) => event.kind === "policy-configured")?.policy,
    ).toBe(NATIVE_DELIVERY_FIRST_PASS_POLICY);
    expect(
      events.filter(
        (event) => event.kind === "unchanged-delivery-continuation",
      ),
    ).toEqual([
      expect.objectContaining({
        attempt: 1,
        remainingModelTurns: 2,
        files: [
          expect.objectContaining({ path: "test.js", status: "unchanged" }),
        ],
      }),
    ]);
    expect(fs.readFileSync(path.join(workspace, "test.js"), "utf8")).toBe(
      "// independent candidate\n",
    );
  },
);

it("keeps the original file scope when a first-pass target is missing", async () => {
  vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", NATIVE_DELIVERY_FIRST_PASS_POLICY);
  fs.unlinkSync(path.join(workspace, "test.js"));
  await expect(drive()).rejects.toThrow(
    "mutation scope target must already exist",
  );
  expect(requests).toHaveLength(0);
});

it.each(["cli", "vscode", "jetbrains"])(
  "%s reports a missing test import once inside the original turn budget",
  async (entry) => {
    const file = "candidate.test.js";
    vi.stubEnv(
      "CC_VERIFY01_RECOVERY_POLICY",
      NATIVE_DELIVERY_STATIC_PREFLIGHT_POLICY,
    );
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    vi.stubEnv("CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES", JSON.stringify([file]));
    fs.writeFileSync(path.join(workspace, file), "// placeholder\n");
    const original =
      'it("does not execute this test in the agent", () => { unlinkSync("sentinel"); });\n';
    const repaired = 'import { unlinkSync } from "node:fs";\n' + original;
    replies = [
      write(file, original),
      { role: "assistant", content: "Candidate ready." },
      write(file, repaired),
      { role: "assistant", content: "Added the import." },
    ];
    const { events } = await drive(4);
    expect(requests).toHaveLength(4);
    const preflights = events.filter(
      ({ kind }) => kind === "candidate-static-preflight-continuation",
    );
    expect(preflights).toEqual([
      expect.objectContaining({
        attempt: 1,
        remainingModelTurns: 2,
        issues: [
          {
            path: file,
            code: "unbound-identifier",
            name: "unlinkSync",
            line: 1,
          },
        ],
      }),
    ]);
    expect(
      requests[2].messages.some(({ content }) =>
        content?.includes('"name":"unlinkSync"'),
      ),
    ).toBe(true);
    expect(fs.readFileSync(path.join(workspace, file), "utf8")).toBe(repaired);
  },
);

it.each(["cli", "vscode", "jetbrains"])(
  "correlates a pathless edit refusal before a successful %s delivery",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    const id = "pathless-edit";
    const tool = "edit_file";
    const marker = "rejected replacement";
    replies = [
      {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            id,
            type: "function",
            function: {
              name: tool,
              arguments: JSON.stringify({
                old_string: "placeholder",
                new_string: marker,
              }),
            },
          },
        ],
      },
      (request) => {
        expect(fs.readFileSync(path.join(workspace, "test.js"), "utf8")).toBe(
          "// placeholder\n",
        );
        const refusal = request.messages.find((m) => m.tool_call_id === id);
        expect(JSON.parse(refusal.content).policy).toEqual({
          decision: "deny",
          via: "exact-file-mutation-scope",
          reason: "invalid-path",
        });
        return write();
      },
      { role: "assistant", content: "Written." },
    ];
    const { run, output, options } = await driveNativeDelivery(
      entry,
      ["edit_file", "write_file"],
      6,
    );
    expect(run.exitCode).toBe(0);
    expect(requests).toHaveLength(3);
    expect(fs.readFileSync(path.join(workspace, "test.js"), "utf8")).toBe(
      "// independent candidate\n",
    );
    const stream = output.join("");
    const pair = stream
      .trim()
      .split("\n")
      .map(JSON.parse)
      .filter((e) => e.id === id);
    expect(pair.map((e) => e.type)).toEqual(["tool_use", "tool_result"]);
    expect(JSON.stringify(pair)).not.toContain(marker);
    for (const row of pair) {
      expect(row).toMatchObject({
        tool,
        preExecutionDenied: true,
        execution_started: false,
      });
      expect(row).not.toHaveProperty("plan_item_id");
    }
    expect(pair[0].args).toEqual({});
    expect(pair[1].is_error).toBe(true);
    const trace = inspectModelTrace(stream, ["test.js"], workspace, {
      expectedProvider: options.provider,
      expectedModel: options.model,
      allowSessionEnd: entry !== "cli",
    });
    expect(trace).toMatchObject({
      pass: true,
      settled: true,
      scoped: true,
      delivered: true,
      preExecutionDenials: [
        { id, tool, reason: "invalid-path", executionStarted: false },
      ],
    });
  },
);

it("retains exact write scope during continuation", async () => {
  replies = [{ role: "assistant", content: "No change." }, write("source.js")];
  const { events } = await drive();
  expect(fs.existsSync(path.join(workspace, "source.js"))).toBe(false);
  expect(
    events.find((event) => event.type === "tool-result").result.policy,
  ).toMatchObject({ decision: "deny", via: "exact-file-mutation-scope" });
  expect(
    events.filter((event) => event.kind === "unchanged-delivery-continuation"),
  ).toHaveLength(1);
});

it("requests one repair for a CommonJS Vitest import and accepts an ESM import", async () => {
  const file = "candidate.test.js";
  vi.stubEnv(
    "CC_VERIFY01_RECOVERY_POLICY",
    NATIVE_DELIVERY_STATIC_PREFLIGHT_POLICY,
  );
  vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", "vscode");
  vi.stubEnv("CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES", JSON.stringify([file]));
  fs.writeFileSync(path.join(workspace, file), "// placeholder\n");
  const body = `const ownRequire = (require) => require("vitest");
const fs = require("node:fs");
it("loads", () => expect(fs.readFileSync).toBeDefined());
`;
  const repaired = 'import { expect, it } from "vitest";\n' + body;
  replies = [
    write(file, 'const { expect, it } = require("vitest");\n' + body),
    { role: "assistant", content: "Candidate ready." },
    write(file, repaired),
    { role: "assistant", content: "Fixed the test runner import." },
  ];
  const { events } = await drive(4);
  expect(requests).toHaveLength(4);
  expect(
    events.filter(
      ({ kind }) => kind === "candidate-static-preflight-continuation",
    ),
  ).toEqual([
    expect.objectContaining({
      attempt: 1,
      remainingModelTurns: 2,
      issues: [{ path: file, code: "vitest-commonjs-require", line: 1 }],
    }),
  ]);
  expect(
    requests[2].messages.some(({ content }) =>
      content?.includes("use an ESM import or dynamic import of Vitest"),
    ),
  ).toBe(true);
  expect(fs.readFileSync(path.join(workspace, file), "utf8")).toBe(repaired);

  requests.length = 0;
  replies = [
    write(file, repaired + "// Independently delivered ESM candidate.\n"),
    { role: "assistant", content: "Candidate ready." },
  ];
  const esmDelivery = await drive(4);
  expect(requests).toHaveLength(2);
  expect(
    esmDelivery.events.some(
      ({ kind }) => kind === "candidate-static-preflight-continuation",
    ),
  ).toBe(false);
});

it("does not continue a changed delivery or opt in a historical execution", async () => {
  replies = [write()];
  const first = await drive();
  expect(
    first.events.some(
      (event) => event.kind === "unchanged-delivery-continuation",
    ),
  ).toBe(false);
  vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", "");
  requests.length = 0;
  const old = await drive();
  expect(requests).toHaveLength(1);
  expect(
    old.events.some((event) => event.type === "native-delivery-recovery"),
  ).toBe(false);
});

it.each([2, 4])(
  "reports a saved syntax error with %i turns left without an execution mailbox",
  async (remaining) => {
    vi.stubEnv(
      "CC_VERIFY01_RECOVERY_POLICY",
      NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY,
    );
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", "vscode");
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", "");
    const file = "candidate.test.js";
    vi.stubEnv("CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES", JSON.stringify([file]));
    fs.writeFileSync(path.join(workspace, file), "// placeholder\n");
    const broken = "it('probe', () => {\n";
    replies = [
      ...(remaining === 2
        ? [write(file, "// placeholder\n"), write(file, "// placeholder\n")]
        : []),
      write(file, broken),
      write(file, broken),
      { role: "assistant", content: "Incomplete." },
    ];
    const { events } = await drive(5);
    expect(requests).toHaveLength(remaining === 2 ? 5 : 3);
    expect(
      events.filter(({ kind }) => kind?.endsWith("-continuation")),
    ).toEqual([
      expect.objectContaining({
        kind: "candidate-static-preflight-continuation",
        remainingModelTurns: remaining,
      }),
    ]);
    expect(JSON.stringify(requests.at(-1))).not.toContain(
      "Stop exploration and summarize",
    );
  },
);

it.each(
  [
    "passed",
    "candidate-failed",
    "unavailable",
    "stale",
    "unchanged",
    "changed-after-check",
    "changed-after-failed-check",
  ].flatMap((verdict) => [
    [NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY, verdict],
    [NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY, verdict],
  ]),
)(
  "%s preserves the final repair turn unless corrected bytes pass (%s)",
  async (policy, verdict) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", policy);
    const early = policy === NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY;
    const mailbox = fs.mkdtempSync(path.join(workspace, "operator-"));
    const correction = path.join(mailbox, "correction");
    fs.mkdirSync(correction);
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", mailbox);
    const file = "candidate.test.js";
    vi.stubEnv("CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES", JSON.stringify([file]));
    fs.writeFileSync(path.join(workspace, file), "// placeholder\n");
    const candidate = 'it("checks the value", () => expect(3).toBe(2));\n';
    const repaired = candidate.replace("toBe(2)", "toBe(3)");
    const read = {
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id: "read",
          type: "function",
          function: {
            name: "read_file",
            arguments: JSON.stringify({ path: file }),
          },
        },
      ],
    };
    const seen = new Map();
    const timer = setInterval(() => {
      for (const dir of [mailbox, correction]) {
        const req = path.join(dir, "request.json");
        if (seen.has(dir) || !fs.existsSync(req)) continue;
        const request = JSON.parse(fs.readFileSync(req, "utf8"));
        seen.set(dir, request);
        if (
          dir === correction &&
          ["changed-after-check", "changed-after-failed-check"].includes(
            verdict,
          )
        )
          fs.writeFileSync(path.join(workspace, file), candidate);
        const failed =
          dir === mailbox ||
          ["candidate-failed", "changed-after-failed-check"].includes(verdict);
        fs.writeFileSync(
          path.join(dir, "response.json"),
          JSON.stringify({
            id:
              dir === correction && verdict === "stale" ? "stale" : request.id,
            ...(failed
              ? {
                  status: "candidate-failed",
                  code: "CANDIDATE_ASSERTION_FAILED",
                  path: file,
                  line: dir === mailbox ? 121 : 107,
                }
              : {
                  status: verdict === "unavailable" ? "unavailable" : "passed",
                }),
          }),
        );
      }
    }, 10);
    replies = [
      write(file, candidate),
      ...(early ? [read, read] : []),
      read,
      write(file, repaired + "// interim\n"),
      write(file, verdict === "unchanged" ? candidate : repaired),
      (request) =>
        request.tools?.length
          ? read
          : { role: "assistant", content: "Saved the correction." },
    ];
    try {
      const { events } = await drive(40, early ? 33 : 35);
      expect(requests).toHaveLength(early ? 7 : 5);
      if (verdict === "unchanged") expect(seen.has(correction)).toBe(false);
      else
        expect(seen.get(correction)?.files).toEqual([
          {
            path: file,
            digest:
              "sha256:" + createHash("sha256").update(repaired).digest("hex"),
          },
        ]);
      expect(
        events.filter(
          (e) => e.kind === "candidate-execution-preflight-continuation",
        ),
      ).toEqual([
        expect.objectContaining({ remainingModelTurns: early ? 6 : 4 }),
      ]);
      expect(Boolean(requests.at(-1).tools?.length)).toBe(verdict !== "passed");
      const finalPrompt = requests
        .at(-1)
        .messages.filter((message) => message.role === "system")
        .map((message) => message.content)
        .join("\n");
      if (verdict === "candidate-failed") {
        expect(finalPrompt).toContain('"line":107');
        expect(events).toContainEqual(
          expect.objectContaining({
            kind: "candidate-correction-failed",
            issues: [
              { code: "CANDIDATE_ASSERTION_FAILED", path: file, line: 107 },
            ],
          }),
        );
      } else {
        expect(finalPrompt).not.toContain('"line":107');
        expect(
          events.some((e) => e.kind === "candidate-correction-failed"),
        ).toBe(false);
      }
      if (verdict === "passed")
        expect(events).toContainEqual(
          expect.objectContaining({ type: "run-ended", reason: "complete" }),
        );
    } finally {
      clearInterval(timer);
    }
  },
);

it.each(["candidate-failed", "passed"])(
  "checks revised v5 bytes with four turns left after two read-only rounds (%s)",
  async (correctionStatus) => {
    vi.stubEnv(
      "CC_VERIFY01_RECOVERY_POLICY",
      NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY,
    );
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", "vscode");
    const mailbox = fs.mkdtempSync(path.join(workspace, "operator-"));
    const correction = path.join(mailbox, "correction");
    fs.mkdirSync(correction);
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", mailbox);
    const file = "test.js";
    const draft = 'it("checks a value", () => expect(3).toBe(1));\n';
    const revision = draft.replace("toBe(1)", "toBe(2)");
    const repaired = draft.replace("toBe(1)", "toBe(3)");
    const read = {
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id: "read",
          type: "function",
          function: {
            name: "read_file",
            arguments: JSON.stringify({ path: file }),
          },
        },
      ],
    };
    const final = {
      role: "assistant",
      content: "Saved. Independent acceptance is pending.",
    };
    const seen = [];
    const timer = setInterval(() => {
      for (const dir of [mailbox, correction]) {
        const req = path.join(dir, "request.json");
        if (!fs.existsSync(req) || seen.includes(dir)) continue;
        const { id } = JSON.parse(fs.readFileSync(req, "utf8"));
        seen.push(dir);
        fs.writeFileSync(
          path.join(dir, "response.json"),
          JSON.stringify({
            id,
            status: dir === mailbox ? "candidate-failed" : correctionStatus,
            code: "CANDIDATE_ASSERTION_FAILED",
            path: file,
            line: dir === mailbox ? 121 : 107,
          }),
        );
      }
    }, 10);
    const failed = correctionStatus === "candidate-failed";
    // The first terminal attempt triggers the initial diagnostic. On a pass
    // the model may still change the checked bytes. The last turn must then
    // retain tools, because the positive verdict no longer covers the file.
    replies = [
      write(file, draft),
      final,
      write(file, revision),
      read,
      read,
      write(file, repaired),
      ...(failed ? [] : [read, read]),
      final,
    ];
    try {
      const { events, messages } = await drive(9);
      expect(seen).toEqual([mailbox, correction]);
      expect(requests).toHaveLength(failed ? 7 : 9);
      const correctionPrompt = requests[5].messages.find((message) =>
        message.content?.includes?.('"line":107'),
      );
      if (failed) {
        expect(correctionPrompt?.role).toBe("system");
        expect(events).toContainEqual(
          expect.objectContaining({
            kind: "candidate-correction-failed",
            remainingModelTurns: 4,
          }),
        );
      } else expect(correctionPrompt).toBeUndefined();
      expect(
        messages.some((message) => message.content?.includes?.('"line":107')),
      ).toBe(false);
      expect(requests.at(-1).tools?.length).toBeGreaterThan(0);
      expect(events.at(-1)).toMatchObject({
        type: "run-ended",
        reason: "complete",
      });
      expect(fs.readFileSync(path.join(workspace, file), "utf8")).toBe(
        repaired,
      );
    } finally {
      clearInterval(timer);
    }
  },
);

it.each([
  { code: "CANDIDATE_ASSERTION_FAILED" },
  { code: "CANDIDATE_EXECUTION_FAILED", reason: "spy-target-missing" },
])("rechecks the changed draft at completion ($code)", async (issue) => {
  vi.stubEnv(
    "CC_VERIFY01_RECOVERY_POLICY",
    NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY,
  );
  vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
  const box = fs.mkdtempSync(path.join(workspace, "operator-"));
  vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", box);
  const final = { role: "assistant", content: "Candidate saved." };
  const drafts = [
    "// derived charge\n",
    "// edited charge\n",
    "// corrected charge\n",
  ];
  const folders = [box, path.join(box, "final-1"), path.join(box, "final-2")];
  for (const dir of folders.slice(1)) fs.mkdirSync(dir);
  const hashes = [];
  const timer = setInterval(() => {
    for (const [index, dir] of folders.entries()) {
      const req = path.join(dir, "request.json"),
        res = path.join(dir, "response.json");
      if (fs.existsSync(res) || !fs.existsSync(req)) continue;
      const { id, files } = JSON.parse(fs.readFileSync(req, "utf8"));
      hashes.push(files[0].digest);
      const verdict =
        index === 1
          ? {
              status: "candidate-failed",
              ...issue,
              path: "test.js",
              line: 3,
              stdout: "untrusted target from fixture",
            }
          : { status: "passed" };
      fs.writeFileSync(res, JSON.stringify({ id, ...verdict }));
    }
  }, 10);
  try {
    replies = [
      write("test.js", drafts[0]),
      write("test.js", drafts[1]),
      final,
      write("test.js", drafts[2]),
      final,
    ];
    const { events } = await drive(20);
    expect(hashes).toEqual(
      drafts.map(
        (text) => "sha256:" + createHash("sha256").update(text).digest("hex"),
      ),
    );
    const failures = events.filter(
      (e) => e.kind === "candidate-unresolved-at-completion",
    );
    expect(failures).toHaveLength(1);
    expect(failures[0].files[0].digest).toBe(hashes[1]);
    expect(failures[0].issues).toEqual([
      { ...issue, path: "test.js", line: 3 },
    ]);
    if (issue.reason) {
      expect(JSON.stringify(requests[3].messages)).toContain(issue.reason);
      expect(JSON.stringify(requests[3].messages)).toContain(
        "tried to install a spy",
      );
    }
    expect(JSON.stringify(requests)).not.toContain(
      "untrusted target from fixture",
    );
    expect(fs.readFileSync(path.join(workspace, "test.js"), "utf8")).toBe(
      drafts[2],
    );
  } finally {
    clearInterval(timer);
  }
});

it.each([
  "passed",
  "same failed bytes",
  "same passed bytes",
  "unavailable",
  "stale",
  "v6",
])(
  "checks verify-26's last two saved drafts within the original budget (%s)",
  async (mode) => {
    const legacy = mode === "v6";
    vi.stubEnv(
      "CC_VERIFY01_RECOVERY_POLICY",
      legacy
        ? NATIVE_DELIVERY_SAVED_TEST_PREFLIGHT_POLICY
        : NATIVE_DELIVERY_FINAL_DRAFT_PREFLIGHT_POLICY,
    );
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", "vscode");
    vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
    const box = fs.mkdtempSync(path.join(workspace, "operator-"));
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", box);
    const folders = [
      box,
      ...["correction", "final-1", "final-2"].map((name) =>
        path.join(box, name),
      ),
    ];
    for (const dir of folders.slice(1)) fs.mkdirSync(dir);
    const file = "test.js";
    const draft = 'it("field", () => expect(field.type).toBe("text"));\n';
    const corrected = draft.replace('"text"', '"select"');
    const drafts = [
      "// load failure\n" + draft,
      draft,
      "// added enum choices\n" +
        (mode === "same passed bytes" ? corrected : draft),
      corrected,
    ];
    const seen = [];
    const timer = setInterval(() => {
      for (const [index, dir] of folders.entries()) {
        const req = path.join(dir, "request.json"),
          res = path.join(dir, "response.json");
        if (fs.existsSync(res) || !fs.existsSync(req)) continue;
        const { id, files } = JSON.parse(fs.readFileSync(req, "utf8"));
        seen.push([index, requests.length, files[0].digest]);
        if (index === 3 && mode === "stale")
          fs.writeFileSync(path.join(workspace, file), drafts[1]);
        const status =
          index === 3
            ? mode === "unavailable"
              ? "unavailable"
              : "passed"
            : index === 2 && mode === "same passed bytes"
              ? "passed"
              : "candidate-failed";
        fs.writeFileSync(
          res,
          JSON.stringify({
            id,
            status,
            path: file,
            code:
              index === 0 ? "TEST_LOAD_FAILED" : "CANDIDATE_ASSERTION_FAILED",
            line: [10, 30, 58][index],
          }),
        );
      }
    }, 10);
    const read = {
      role: "assistant",
      tool_calls: [
        {
          id: "read",
          type: "function",
          function: { name: "read_file", arguments: '{"path":"test.js"}' },
        },
      ],
    };
    // Compress the earlier exploration into 52 consumed turns. With v6 the
    // first valid edit can arrive on request 60, leaving no summary turn.
    replies = [
      write(file, drafts[0]),
      write(file, drafts[1]),
      read,
      read,
      read,
      write(file, drafts[2]),
      (request) =>
        request.messages.some(
          (m) => m.role === "system" && m.content.includes('"line":58'),
        ) && mode !== "same failed bytes"
          ? write(file, drafts[3])
          : read,
      (request) =>
        request.tools?.length
          ? write(file, drafts[3])
          : {
              role: "assistant",
              content: "Saved. Independent acceptance pending.",
            },
    ];
    try {
      const { events } = await drive(60, 52);
      expect(requests).toHaveLength(8);
      const count = legacy ? 2 : mode.startsWith("same") ? 3 : 4;
      expect(seen).toEqual(
        drafts
          .slice(0, count)
          .map((text, index) => [
            index,
            [1, 4, 6, 7][index],
            "sha256:" + createHash("sha256").update(text).digest("hex"),
          ]),
      );
      const passed = mode === "passed" || mode === "same passed bytes";
      expect(Boolean(requests.at(-1).tools?.length)).toBe(!passed);
      expect(events.at(-1)).toMatchObject({
        type: "run-ended",
        reason: passed ? "complete" : "budget-exhausted",
      });
      expect(
        events
          .filter((e) => e.kind === "candidate-correction-failed")
          .map((e) => [e.remainingModelTurns, e.issues[0].line]),
      ).toEqual([
        [4, 30],
        ...(legacy || mode === "same passed bytes" ? [] : [[2, 58]]),
        ...(mode === "same failed bytes" ? [[1, 58]] : []),
      ]);
    } finally {
      clearInterval(timer);
    }
  },
);

it.each([
  ["settled revision", NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY, 1],
  ["terminal revision", NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY, 1],
  ["unmodified rejection", NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY, 1],
  ["settled revision", NATIVE_DELIVERY_SAVED_TEST_PREFLIGHT_POLICY, 2],
])(
  "gives saved-draft feedback with budget remaining for %s under %s",
  async (mode, policy, expectedReminders) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", policy);
    vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
    const box = fs.mkdtempSync(path.join(workspace, "operator-"));
    const revised = path.join(box, "correction");
    fs.mkdirSync(revised);
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", box);
    const timer = setInterval(() => {
      for (const dir of [box, revised]) {
        const req = path.join(dir, "request.json"),
          res = path.join(dir, "response.json");
        if (fs.existsSync(res) || !fs.existsSync(req)) continue;
        const { id } = JSON.parse(fs.readFileSync(req, "utf8"));
        fs.writeFileSync(
          res,
          JSON.stringify({
            id,
            status: "candidate-failed",
            path: "test.js",
            ...(dir === box
              ? { code: "CANDIDATE_ASSERTION_FAILED" }
              : {
                  code: "CANDIDATE_EXECUTION_FAILED",
                  reason:
                    mode === "settled revision"
                      ? "spy-required"
                      : "read-only-property",
                  stdout: "untrusted candidate error message",
                }),
            line: dir === box ? 44 : 42,
          }),
        );
      }
    }, 10);
    const read = {
      role: "assistant",
      tool_calls: [
        {
          id: "read",
          type: "function",
          function: { name: "read_file", arguments: '{"path":"test.js"}' },
        },
      ],
    };
    const final = { role: "assistant", content: "Candidate saved." };
    replies = [
      write(),
      ...(mode === "unmodified rejection"
        ? []
        : [write("test.js", "// revised\n")]),
      ...(mode === "settled revision" ? [read, read] : []),
      final,
      final,
    ];
    try {
      const { events } = await drive(20);
      const reminders = events.filter((e) =>
        [
          "candidate-correction-failed",
          "candidate-unresolved-at-completion",
        ].includes(e.kind),
      );
      expect(reminders).toHaveLength(expectedReminders);
      if (expectedReminders === 2) {
        expect(reminders[1]).toMatchObject({
          kind: "candidate-unresolved-at-completion",
          issues: reminders[0].issues,
        });
        expect(requests).toHaveLength(6);
      }
      expect(reminders[0].remainingModelTurns).toBeGreaterThan(4);
      expect(reminders[0].issues[0].line).toBe(
        mode === "unmodified rejection" ? 44 : 42,
      );
      if (mode !== "unmodified rejection") {
        const reason =
          mode === "settled revision" ? "spy-required" : "read-only-property";
        expect(reminders[0].issues[0].reason).toBe(reason);
        expect(JSON.stringify(requests.at(-1).messages)).toContain(reason);
        expect(JSON.stringify(requests)).not.toContain(
          "untrusted candidate error message",
        );
      }
      expect(fs.existsSync(path.join(revised, "request.json"))).toBe(
        mode !== "unmodified rejection",
      );
    } finally {
      clearInterval(timer);
    }
  },
);

it.each(["cli", "jetbrains", "vscode"])(
  "checks saved test imports early on %s without an execution mailbox",
  async (entry) => {
    const file = "probe.test.js";
    const absolute = path.join(workspace, file);
    fs.writeFileSync(absolute, "// placeholder\n");
    const recovery = await createNativeDeliveryRecovery(
      {
        cwd: workspace,
        hermeticExecution: true,
        exactToolNames: true,
        fileMutationScope: { allowedPaths: [file] },
      },
      {
        CC_VERIFY01_RECOVERY_ENTRY: entry,
        CC_VERIFY01_RECOVERY_POLICY:
          NATIVE_DELIVERY_SAVED_TEST_PREFLIGHT_POLICY,
      },
    );
    const broken = `import { join } from "node:path";\nit("reads", () => dirname(join("a", "b")));\n`;
    fs.writeFileSync(absolute, broken);
    expect(await recovery.checkpoint(41, 0, true)).toMatchObject({
      kind: "candidate-static-preflight-checkpoint",
      remainingModelTurns: 41,
      files: [
        {
          digest: "sha256:" + createHash("sha256").update(broken).digest("hex"),
        },
      ],
      issues: [
        { path: file, code: "unbound-identifier", name: "dirname", line: 2 },
      ],
    });
    expect(await recovery.checkpoint(40, 0, true)).toBeNull();
    fs.writeFileSync(
      absolute,
      "firstMissing(); secondMissing(); firstMissing();\n",
    );
    expect(await recovery.checkpoint(40, 0, true)).toMatchObject({
      issues: [
        { name: "firstMissing", line: 1, column: 1 },
        { name: "secondMissing", line: 1, column: 17 },
      ],
    });
    fs.writeFileSync(absolute, broken.replace("{ join }", "{ dirname, join }"));
    expect(await recovery.checkpoint(39, 0, true)).toBeNull();
    expect(await recovery.continuation(38)).toBeNull();
  },
);

it.each([
  [NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY, true],
  [NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY, false],
  [NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY, true],
])(
  "%s focuses the diagnosed file after two read-only turns (%s)",
  async (policy, twoReadOnlyTurns) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", "vscode");
    vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", policy);
    const early = policy === NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY;
    const mailbox = fs.mkdtempSync(path.join(workspace, "operator-"));
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", mailbox);
    const file = "candidate.test.js";
    vi.stubEnv("CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES", JSON.stringify([file]));
    fs.writeFileSync(path.join(workspace, file), "// placeholder\n");
    const candidate = 'it("checks dispatch", () => expect(3).toBe(2));\n';
    const read = {
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id: "read",
          type: "function",
          function: {
            name: "read_file",
            arguments: JSON.stringify({ path: file }),
          },
        },
      ],
    };
    const timer = setInterval(() => {
      const request = path.join(mailbox, "request.json"),
        reply = path.join(mailbox, "response.json");
      if (!fs.existsSync(request) || fs.existsSync(reply)) return;
      fs.writeFileSync(
        reply,
        JSON.stringify({
          id: JSON.parse(fs.readFileSync(request, "utf8")).id,
          status: "candidate-failed",
          path: file,
          line: 62,
          code: "CANDIDATE_EXECUTION_FAILED",
          reason: "authenticated-dispatch-required",
        }),
      );
    }, 10);
    replies = [
      write(file, candidate),
      twoReadOnlyTurns ? read : write(file, candidate),
      read,
      write(file, early ? candidate : candidate.replace("toBe(2)", "toBe(3)")),
      early ? read : { role: "assistant", content: "Saved." },
    ];
    try {
      const { events } = await drive(40, 35);
      const tools = requests[3].tools.map((tool) => tool.function.name);
      expect(tools).toEqual(
        expect.arrayContaining(["write_file", "edit_file", "edit_file_hashed"]),
      );
      expect(tools.includes("read_file")).toBe(!early);
      expect(tools.includes("search_files")).toBe(!twoReadOnlyTurns);
      expect(tools.includes("list_dir")).toBe(!twoReadOnlyTurns);
      const focus = early
        ? "candidate-repair-before-final"
        : "candidate-repair-focus";
      expect(
        events
          .filter((e) => e.kind === focus)
          .map((e) => e.remainingModelTurns),
      ).toEqual(twoReadOnlyTurns ? [2] : []);
      if (early) {
        expect(events.at(-1)).toMatchObject({
          type: "run-ended",
          reason: "budget-exhausted",
        });
      }
      expect(
        events.filter((e) => e.kind?.endsWith("-continuation")),
      ).toHaveLength(1);
      expect(requests).toHaveLength(5);
    } finally {
      clearInterval(timer);
    }
  },
);

it.each([
  ["cli", NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY, 4],
  ["vscode", NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY, 4],
  ["jetbrains", NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY, 4],
  ["cli", NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY, 2],
  ["vscode", NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY, 4],
  ["jetbrains", NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY, 6],
  ...["cli", "vscode", "jetbrains"].map((entry) => [
    entry,
    NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY,
    15,
  ]),
])(
  "%s receives its %s execution diagnostic with %i turns left",
  async (entry, policy, remaining) => {
    if (remaining === 15) vi.stubEnv("CC_VERIFY01_CHECK_SAVED_DRAFT", "1");
    const file = "candidate.test.js";
    const mailbox = fs.mkdtempSync(path.join(workspace, "operator-"));
    vi.stubEnv("CC_VERIFY01_RECOVERY_POLICY", policy);
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", mailbox);
    vi.stubEnv("CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES", JSON.stringify([file]));
    fs.writeFileSync(path.join(workspace, file), "// placeholder\n");
    const candidate = 'it("checks the value", () => expect(3).toBe(2));\n';
    const repaired = candidate.replace("toBe(2)", "toBe(3)");
    let request;
    const response = {
      status: "candidate-failed",
      path: file,
      code: "CANDIDATE_ASSERTION_FAILED",
      line: 1,
      difference: "expected 3 to be 2",
      stdout: "untrusted output must not reach the conversation",
    };
    const timer = setInterval(() => {
      const requestFile = path.join(mailbox, "request.json");
      if (request || !fs.existsSync(requestFile)) return;
      request = JSON.parse(fs.readFileSync(requestFile, "utf8"));
      fs.writeFileSync(
        path.join(mailbox, "response.json"),
        JSON.stringify({ ...response, id: request.id }),
      );
    }, 10);
    replies = [
      write(file, candidate),
      write(file, repaired),
      { role: "assistant", content: "Repaired." },
    ];
    try {
      const { events } = await drive(40, 39 - remaining);
      expect(request.files).toEqual([
        {
          path: file,
          digest:
            "sha256:" + createHash("sha256").update(candidate).digest("hex"),
        },
      ]);
      expect(requests).toHaveLength(3);
      expect(
        events.filter(({ kind }) => kind?.endsWith("-continuation")),
      ).toEqual([
        expect.objectContaining({
          kind: "candidate-execution-preflight-continuation",
          remainingModelTurns: remaining,
          attempt: 1,
          issues: [
            {
              code: response.code,
              path: file,
              line: 1,
              difference: response.difference,
            },
          ],
        }),
      ]);
      expect(JSON.stringify(requests[1])).not.toContain(response.stdout);
      expect(JSON.stringify(requests[2])).not.toContain(
        "Stop exploration and summarize",
      );
      expect(fs.readFileSync(path.join(workspace, file), "utf8")).toBe(
        repaired,
      );
    } finally {
      clearInterval(timer);
    }
  },
);

it("reports a late syntax error after an earlier isolated test passed", async () => {
  const file = "candidate.test.js";
  const mailbox = fs.mkdtempSync(path.join(workspace, "operator-"));
  vi.stubEnv(
    "CC_VERIFY01_RECOVERY_POLICY",
    NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY,
  );
  vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", "vscode");
  vi.stubEnv("CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR", mailbox);
  vi.stubEnv("CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES", JSON.stringify([file]));
  fs.writeFileSync(path.join(workspace, file), "// placeholder\n");
  const valid = 'it("checks the value", () => expect(3).toBe(3));\n';
  const invalid =
    'it("checks the value", () => { await Promise.resolve(); });\n';
  const requestPath = path.join(mailbox, "request.json");
  let request;
  const timer = setInterval(() => {
    if (request || !fs.existsSync(requestPath)) return;
    request = JSON.parse(fs.readFileSync(requestPath, "utf8"));
    fs.writeFileSync(
      path.join(mailbox, "response.json"),
      JSON.stringify({ id: request.id, status: "passed" }),
    );
  }, 10);
  replies = [
    write(file, valid),
    write(file, invalid),
    write(file, invalid),
    write(file, valid),
    { role: "assistant", content: "Repaired." },
  ];
  try {
    const { events } = await drive(5);
    expect(request.files).toEqual([
      {
        path: file,
        digest: `sha256:${createHash("sha256").update(valid).digest("hex")}`,
      },
    ]);
    expect(JSON.parse(fs.readFileSync(requestPath, "utf8"))).toEqual(request);
    expect(requests).toHaveLength(5);
    expect(
      events.filter(({ kind }) => kind?.endsWith("-continuation")),
    ).toEqual([
      expect.objectContaining({
        kind: "candidate-static-preflight-continuation",
        remainingModelTurns: 2,
      }),
    ]);
    expect(JSON.stringify(requests[3])).toContain("Use an async function");
    expect(JSON.stringify(requests.at(-1))).not.toContain(
      "Stop exploration and summarize",
    );
  } finally {
    clearInterval(timer);
  }
});

it.each(["cli", "jetbrains", "vscode"])(
  "requests one %s checkpoint before the last two turns",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    replies = [write(), { role: "assistant", content: "Written." }];
    const { events } = await drive(3);
    expect(requests).toHaveLength(2);
    expect(
      requests[1].messages.some((message) =>
        message.content?.includes("budget is nearly exhausted"),
      ),
    ).toBe(true);
    expect(
      events.filter((event) => event.kind === "budget-checkpoint-requested"),
    ).toHaveLength(1);
    expect(
      events.some((event) => event.kind === "unchanged-delivery-continuation"),
    ).toBe(false);
  },
);

it.each(["cli", "jetbrains", "vscode"])(
  "cannot turn a failed %s checkpoint into success or an extra model request",
  async (entry) => {
    vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", entry);
    replies = [
      write(),
      { ...write(), tool_calls: [{ ...write().tool_calls[0], id: "write-2" }] },
    ];
    const { events } = await drive(2);
    expect(requests).toHaveLength(2);
    expect(
      events.filter((event) => event.kind === "budget-checkpoint-requested"),
    ).toHaveLength(1);
    expect(
      events.some((event) => event.type === "iteration-budget-exhausted"),
    ).toBe(true);
    expect(events.at(-1)).toMatchObject({
      type: "run-ended",
      reason: "budget-exhausted",
    });
    const measured = events
      .filter((event) => event.type === "model-response-summary")
      .at(-1);
    expect(measured).toMatchObject({
      round: 2,
      characters: 0,
      bytes: 0,
      toolCallCount: 1,
    });
    expect(measured.toolArgumentBytes).toBeGreaterThan(0);
    expect(JSON.stringify(measured)).not.toContain("independent candidate");
  },
);

it("emits actual Unicode model text sizes through persistent IDE NDJSON without exposing text", async () => {
  vi.stubEnv("CC_VERIFY01_RECOVERY_ENTRY", "jetbrains");
  replies = [{ role: "assistant", content: "完成😀" }];
  const output = [];
  async function* input() {
    yield JSON.stringify({ text: "Inspect this task." }) + "\n";
  }
  const run = await runAgentHeadlessStream(
    withTestEvolutionIngress({
      cwd: workspace,
      provider: "deepseek",
      model: "deepseek-chat",
      apiKey: "fixture",
      baseUrl: "https://native-recovery.invalid/v1",
      persist: false,
      expandFileRefs: false,
      slashMacros: false,
      useRegisteredMcp: false,
      projectMemory: false,
      allowedTools: ["read_file"],
      maxTurns: 4,
    }),
    {
      input: input(),
      bootstrap: async () => ({ db: null }),
      getApprovalGate: async () => null,
      writeOut: (value) => output.push(value),
      writeErr: () => {},
      agentLoop,
    },
  );
  expect(run.exitCode).toBe(0);
  const rows = output.join("").trim().split("\n").map(JSON.parse);
  const measured = rows.filter(
    (event) => event.type === "model_response_summary",
  );
  expect(measured).toHaveLength(1);
  expect(measured[0]).toMatchObject({
    round: 1,
    characters: 3,
    bytes: 10,
    toolCallCount: 0,
    toolArgumentBytes: 0,
  });
  expect(JSON.stringify(measured)).not.toContain("完成");
  expect(
    verifyAgentTerminal(output.join(""), { allowSessionEnd: true })
      .terminalVerified,
  ).toBe(true);
});

it("finalizes an already-written CLI delivery before spending its last two turns", async () => {
  const finishOrRead = (request) => {
    const closing = request.messages.some((message) =>
      message.content?.includes("budget is nearly exhausted"),
    );
    return closing
      ? { role: "assistant", content: "Written; tests were not run." }
      : {
          role: "assistant",
          content: "",
          tool_calls: [
            {
              id: `read-${requests.length}`,
              type: "function",
              function: {
                name: "read_file",
                arguments: JSON.stringify({ path: "test.js" }),
              },
            },
          ],
        };
  };
  replies = [write(), finishOrRead, finishOrRead];
  const output = [];
  const run = await runAgentHeadless(
    {
      prompt: "Write independent tests and finish within the existing budget.",
      cwd: workspace,
      provider: "deepseek",
      model: "deepseek-chat",
      apiKey: "fixture",
      baseUrl: "https://native-recovery.invalid/v1",
      outputFormat: "stream-json",
      stream: false,
      ephemeral: true,
      hermeticExecution: true,
      exactToolNames: true,
      allowedTools: ["read_file", "write_file"],
      deliveryPaths: ["test.js"],
      maxTurns: 3,
      expandFileRefs: false,
      slashMacros: false,
      projectMemory: false,
    },
    {
      bootstrap: async () => ({ db: null }),
      getApprovalGate: async () => null,
      writeOut: (value) => output.push(value),
      writeErr: () => {},
    },
  );
  const rows = output.join("").trim().split("\n").map(JSON.parse);
  expect(run.exitCode).toBe(0);
  expect(requests).toHaveLength(2);
  expect(rows.filter((event) => event.type === "result")).toHaveLength(1);
  expect(rows.at(-1)).toMatchObject({ subtype: "success", is_error: false });
  expect(rows.at(-1).delivery.files[0].status).toBe("changed");
  expect(
    rows.filter(
      (event) =>
        event.type === "native_delivery_recovery" &&
        event.kind === "budget-checkpoint-requested",
    ),
  ).toHaveLength(1);
  expect(
    rows.some((event) => event.kind === "unchanged-delivery-continuation"),
  ).toBe(false);
  expect(verifyAgentTerminal(output.join("")).terminalVerified).toBe(true);
});

it.each([true, false])(
  "headless result retains recovery evidence and verifies actual changed bytes (delivered=%s)",
  async (delivered) => {
    replies = [
      { role: "assistant", content: "No change yet." },
      ...(delivered ? [write()] : []),
    ];
    const output = [];
    const run = await runAgentHeadless(
      {
        prompt: "Write independent tests.",
        cwd: workspace,
        provider: "deepseek",
        model: "deepseek-chat",
        apiKey: "fixture",
        baseUrl: "https://native-recovery.invalid/v1",
        outputFormat: "stream-json",
        stream: false,
        ephemeral: true,
        hermeticExecution: true,
        exactToolNames: true,
        allowedTools: ["read_file", "write_file"],
        deliveryPaths: ["test.js"],
        maxTurns: 4,
        expandFileRefs: false,
        slashMacros: false,
        projectMemory: false,
      },
      {
        bootstrap: async () => ({ db: null }),
        getApprovalGate: async () => null,
        writeOut: (value) => output.push(value),
        writeErr: () => {},
      },
    );
    const rows = output.join("").trim().split("\n").map(JSON.parse);
    expect(
      rows.filter((event) => event.type === "model_response_summary"),
    ).toHaveLength(delivered ? 3 : 2);
    expect(
      rows.filter(
        (event) =>
          event.type === "native_delivery_recovery" &&
          event.kind === "unchanged-delivery-continuation",
      ),
    ).toHaveLength(1);
    expect(rows.filter((event) => event.type === "result")).toHaveLength(1);
    expect(rows.at(-1).delivery.files[0].status).toBe(
      delivered ? "changed" : "unchanged",
    );
    expect(run.exitCode).toBe(delivered ? 0 : 1);
    expect(verifyAgentTerminal(output.join("")).terminalVerified).toBe(
      delivered,
    );
  },
);
