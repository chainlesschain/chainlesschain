import assert from "node:assert/strict";
import test from "node:test";
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  LK_BROKER,
  createLkDiagnosticBroker,
  lkDiagnosticBody,
  lkDiagnosticJsonUsage,
  lkDiagnosticPolicy,
  lkDiagnosticStreamUsage,
} from "../scripts/verify01-lk-diagnostic-broker.mjs";
import {
  nativeEnvironment,
  nativeTaskPrompt,
} from "../scripts/verify01-native-task-campaign.mjs";
import { nativeRequestReader } from "../src/lib/native-request-budget.js";
import {
  LK_RECOVERABLE_RUN_BUDGETS,
  LK_LINUX_JETBRAINS_RETRY_BUDGETS,
  LK_LINUX_JETBRAINS_RETRY_SAMPLE,
  LK_SOL61_MODEL,
  LK_SOL61_RUN_BUDGETS,
  lkFollowupBudgets,
  lkFollowupGuidance,
} from "../scripts/verify01-lk-followup.mjs";

const usage = { prompt_tokens: 9, completion_tokens: 3, total_tokens: 12 };
const request = {
  model: LK_BROKER.model,
  messages: [{ role: "user", content: "Read the fixture." }],
  tools: [{ type: "function", function: { name: "read_file" } }],
};

test("LK is evaluated as a custom runtime with a local-only capability", (t) => {
  const root = mkdtempSync(join(tmpdir(), "cc-lk-native-env-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const environment = nativeEnvironment(
    root,
    join(root, "home"),
    join(root, "cfg"),
    ["fixture.js"],
    "test-capability",
    "lk",
  );
  assert.equal(environment.CC_FORMAL_QUALITY_EVAL_PROVIDER, "custom");
  assert.equal(environment.CC_API_KEY, "test-capability");
  assert.equal(environment.OPENAI_API_KEY, undefined);
  assert.equal(environment.VOLCENGINE_API_KEY, undefined);
  assert.equal(
    lkDiagnosticBody({ ...request, stream: true, max_tokens: 2 }).max_tokens,
    2,
  );
  assert.deepEqual(
    lkDiagnosticBody({ ...request, stream: true }).stream_options,
    { include_usage: true },
  );
  assert.throws(
    () => lkDiagnosticBody({ ...request, model: "arbitrary" }),
    /MODEL_MISMATCH/,
  );
  assert.throws(
    () =>
      lkDiagnosticBody({
        ...request,
        tools: [{ type: "function", function: { name: "run_shell" } }],
      }),
    /FILE_TOOLS_REQUIRED/,
  );
});

test("LK validates stream completion, tool names and usage", () => {
  const event = (json) => "data: " + JSON.stringify(json) + "\n\n";
  const start = {
    model: LK_BROKER.model,
    choices: [
      {
        index: 0,
        delta: { tool_calls: [{ index: 0, function: { name: "read_" } }] },
      },
    ],
  };
  const more = {
    model: LK_BROKER.model,
    choices: [
      {
        index: 0,
        delta: {
          tool_calls: [{ index: 0, type: null, function: { name: "file" } }],
        },
        finish_reason: "tool_calls",
      },
    ],
  };
  const terminal = { model: LK_BROKER.model, choices: [], usage };
  const stream = event(start) + event(more) + event(terminal);
  assert.throws(
    () => lkDiagnosticStreamUsage(stream, { max_tokens: 5 }),
    /INCOMPLETE_STREAM/,
  );
  assert.deepEqual(
    lkDiagnosticStreamUsage(stream + "data: [DONE]\n\n", { max_tokens: 5 }),
    { usage, finish: "tool_calls" },
  );
  assert.throws(
    () =>
      lkDiagnosticStreamUsage(
        stream.replace("read_", "unlisted_") + "data: [DONE]\n\n",
        { max_tokens: 5 },
      ),
    /OUTPUT_TOOL_FORBIDDEN/,
  );
  assert.throws(
    () =>
      lkDiagnosticStreamUsage(
        event(more) + event(terminal) + "data: [DONE]\n\n",
        { max_tokens: 5 },
      ),
    /TOOL_DELTA_INVALID/,
  );
});

test("the staged LK checkpoint saves time for readback and reserves the final request for text", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "cc-lk-staged-checkpoint-"));
  const outputDir = join(root, "broker");
  const task = "verify-19";
  const bodies = [];
  const broker = await createLkDiagnosticBroker({
    outputDir,
    key: "offline-fixture-provider-key",
    allowedTaskIds: [task],
    maximumRequestsPerTask: 7,
    budgetCheckpoint: true,
    stagedBudgetCheckpoint: true,
    async requestImpl(body) {
      bodies.push(body);
      return {
        status: 200,
        raw: Buffer.from(
          JSON.stringify({
            model: LK_BROKER.model,
            choices: [
              {
                index: 0,
                finish_reason: "stop",
                message: { role: "assistant", content: "saved" },
              },
            ],
            usage,
          }),
        ),
      };
    },
  });
  t.after(async () => {
    await broker.close();
    rmSync(root, { recursive: true, force: true });
  });
  broker.beginTask(task);
  for (let i = 0; i < 7; i += 1) {
    const response = await fetch(`${broker.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${broker.childKey}` },
      body: JSON.stringify(request),
    });
    assert.equal(response.status, 200);
    await response.text();
  }
  assert.deepEqual(bodies[0].messages, request.messages);
  assert.match(
    bodies[1].messages.at(-1).content,
    /6 physical provider requests/u,
  );
  assert.deepEqual(
    bodies.slice(0, 6).map((body) => body.tools),
    Array(6).fill(request.tools),
  );
  assert.match(bodies[6].messages.at(-1).content, /final provider request/u);
  assert.equal(bodies[6].tools, undefined);
  const receipt = JSON.parse(
    readFileSync(join(outputDir, "request-7.receipt.json"), "utf8"),
  );
  assert.equal(receipt.budgetCheckpoint.finalResponseOnly, true);
  assert.equal(broker.taskStatus(task).usageCompleteRequests, 7);
});

test("LK reports an upstream error after the incomplete-stream trailer", () => {
  const frame = (value) => `data: ${JSON.stringify(value)}\n\n`;
  const model = LK_BROKER.model;
  const partial = frame({ model, choices: [{ index: 0, delta: {} }] });
  const usageFrame = frame({ model, choices: [], usage });
  const trailer = frame({ model, choices: null, usage: null });
  const upstream = frame({ error: { type: "new_api_error" } });
  const done = "data: [DONE]\n\n";
  const read = (stream) => lkDiagnosticStreamUsage(stream, { max_tokens: 5 });

  assert.throws(
    () => read(partial + usageFrame + trailer + upstream),
    /PROVIDER_ERROR/,
  );
  for (const suffix of [
    "",
    done,
    frame({ model, choices: [{ index: 0, finish_reason: "stop" }] }) + done,
  ]) {
    assert.throws(
      () => read(partial + usageFrame + trailer + suffix),
      /CHOICES_INVALID/,
    );
  }
  assert.throws(() => read(partial + trailer + upstream), /CHOICES_INVALID/);
  assert.throws(
    () =>
      read(
        frame({
          error: { type: "upstream_error", code: "insufficient_quota" },
        }),
      ),
    (error) =>
      error.message === "DIAGNOSTIC_LK_PROVIDER_ERROR" &&
      !error.providerStreamType,
  );
});

test("v8 uses an authenticated per-sample allowance, includes a retry and preserves the text-only request", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "cc-lk-physical-"));
  const task = "first-run-win32-jetbrains";
  const bodies = [];
  const broker = await createLkDiagnosticBroker({
    outputDir: join(root, "broker"),
    key: "offline-fixture-provider-key",
    allowedTaskIds: [task],
    maximumRequestsPerTask: 4,
    executionBudgets: LK_RECOVERABLE_RUN_BUDGETS,
    budgetCheckpoint: true,
    stagedBudgetCheckpoint: true,
    requestBudgetDirectory: root,
    async waitBeforeRetry() {},
    async requestImpl(body) {
      bodies.push(body);
      if (bodies.length === 1)
        throw new Error("DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN");
      return {
        status: 200,
        raw: Buffer.from(
          JSON.stringify({
            model: LK_BROKER.model,
            choices: [
              {
                index: 0,
                finish_reason: "stop",
                message: { role: "assistant", content: "ok" },
              },
            ],
            usage,
          }),
        ),
      };
    },
  });
  t.after(async () => {
    await broker.close();
    rmSync(root, { recursive: true, force: true });
  });
  broker.beginTask(task);
  const binding = broker.requestBudgetBinding;
  const env = { CC_VERIFY01_REQUEST_BUDGET: JSON.stringify(binding) };
  const read = nativeRequestReader(process.cwd(), env);
  assert.equal(nativeRequestReader(root, env), null);
  const original = readFileSync(binding.file, "utf8");
  assert.equal(read().remainingPhysicalRequests, 4);
  const send = async () => {
    const response = await fetch(broker.baseUrl + "/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + broker.childKey },
      body: JSON.stringify(request),
    });
    assert.equal(response.status, 200);
    await response.text();
  };
  await send();
  assert.equal(bodies.length, 2);
  assert.equal(read().remainingPhysicalRequests, 2);
  const last = readFileSync(binding.file, "utf8");
  writeFileSync(binding.file, original);
  assert.equal(read(), null);
  writeFileSync(
    binding.file,
    JSON.stringify({ ...JSON.parse(last), started: 4 }),
  );
  assert.equal(read(), null);
  writeFileSync(
    binding.file,
    JSON.stringify({ ...JSON.parse(last), taskId: "verify-02" }),
  );
  assert.equal(read(), null);
  writeFileSync(binding.file, last);
  await send();
  assert.equal(read().remainingPhysicalRequests, 1);
  await send();
  assert.deepEqual(read(), {
    taskId: task,
    physicalRequestsStarted: 4,
    remainingPhysicalRequests: 0,
  });
  assert.equal(bodies.at(-1).tools, undefined);
  assert.ok(!JSON.stringify(bodies).includes(binding.publicKey));
  assert.deepEqual(Object.keys(binding).sort(), [
    "file",
    "maximum",
    "publicKey",
    "taskId",
  ]);
  assert.equal(broker.taskStatus(task).recoveredRequests, 1);
  writeFileSync(binding.file, original);
  assert.equal(read().remainingPhysicalRequests, 0);
});

test("only v8 code prompts request a public contract with visible call sites", () => {
  const task = {
    prompt: "Write tests.",
    sourcePaths: ["public.js"],
    expectedFiles: ["sample.test.js"],
  };
  const sample = {
    id: "verify-01",
    kind: "ordinary",
    stratum: "win32-cli-volcengine",
  };
  const prompt = (version, doc = false) =>
    nativeTaskPrompt(task, { baselineTests: ["base.js"], doc }, sample, {
      recoveryPolicy: "native-delivery-recovery-v" + version,
    });
  assert.doesNotMatch(prompt(7), /visible export/u);
  assert.doesNotMatch(prompt(8, true), /visible export/u);
  assert.match(
    prompt(8),
    /visible export, a real call site, the source of the expected value/u,
  );
});

test("LK delivers a sanitized in-stream failure after writing evidence and blocks replay", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "cc-lk-stream-failure-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const outputDir = join(root, "broker");
  const code = "DIAGNOSTIC_LK_PROVIDER_ERROR";
  const key = "offline-fixture-provider-secret";
  const frame = (payload) => `data: ${JSON.stringify(payload)}\n\n`;
  let calls = 0;
  const broker = await createLkDiagnosticBroker({
    outputDir,
    key,
    allowedTaskIds: ["verify-17"],
    requestImpl: async () => {
      calls++;
      return {
        status: 200,
        raw: Buffer.from(
          frame({
            model: LK_BROKER.model,
            choices: [{ index: 0, delta: { content: key } }],
          }) + frame({ error: { type: "upstream_error", message: key } }),
        ),
      };
    },
  });
  try {
    broker.beginTask("verify-17");
    const send = () =>
      fetch(`${broker.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${broker.childKey}`,
        },
        body: JSON.stringify({ ...request, stream: true }),
      });
    const first = await send();
    assert.equal(first.status, 200);
    assert.match(first.headers.get("content-type"), /^text\/event-stream/u);
    assert.equal(
      await first.text(),
      frame({ error: { type: "upstream_error" } }),
    );
    const receipt = JSON.parse(
      readFileSync(join(outputDir, "request-1.receipt.json"), "utf8"),
    );
    assert.equal(receipt.errorCode, code);
    assert.equal(receipt.response.status, 200);
    assert.equal(receipt.providerStreamError, "upstream_error");
    assert.equal(receipt.usage, null);
    assert.equal(broker.taskStatus("verify-17").passed, false);
    const second = await send();
    assert.equal(second.status, 403);
    assert.deepEqual(await second.json(), { error: { message: code } });
    assert.equal(calls, 1);
  } finally {
    await broker.close();
  }
});

test("the Sol 6.1 broker validates its own request and response model", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "cc-lk-sol61-"));
  const task = "verify-02";
  const bodies = [];
  const broker = await createLkDiagnosticBroker({
    outputDir: join(root, "broker"),
    key: "offline-fixture-provider-key",
    allowedTaskIds: [task],
    executionBudgets: LK_SOL61_RUN_BUDGETS,
    async requestImpl(body) {
      bodies.push(body);
      const model = bodies.length === 3 ? LK_BROKER.model : LK_SOL61_MODEL;
      const choice = { index: 0, finish_reason: "stop" };
      const raw = body.stream
        ? `data: ${JSON.stringify({ model, choices: [{ ...choice, delta: { content: "done" } }], usage })}\n\ndata: [DONE]\n\n`
        : JSON.stringify({
            model,
            choices: [
              { ...choice, message: { role: "assistant", content: "done" } },
            ],
            usage,
          });
      return { status: 200, raw: Buffer.from(raw) };
    },
  });
  t.after(async () => {
    await broker.close();
    rmSync(root, { recursive: true, force: true });
  });
  broker.beginTask(task);
  const send = (model, stream) =>
    fetch(`${broker.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${broker.childKey}` },
      body: JSON.stringify({ ...request, model, stream }),
    });
  for (const stream of [false, true])
    assert.match(await (await send(LK_SOL61_MODEL, stream)).text(), /done/);
  assert.match(
    await (await send(LK_SOL61_MODEL, true)).text(),
    /RESPONSE_MODEL_UNKNOWN/,
  );
  assert.deepEqual(
    bodies.map(({ model }) => model),
    Array(3).fill(LK_SOL61_MODEL),
  );
  assert.equal(broker.taskStatus(task).usageCompleteRequests, 2);
  assert.throws(
    () =>
      lkDiagnosticBody(
        request,
        undefined,
        LK_SOL61_RUN_BUDGETS.outputTokens,
        LK_SOL61_MODEL,
      ),
    /MODEL_MISMATCH/,
  );
});

for (const failure of [
  "timeout",
  "upstream",
  "proxy-upstream",
  "upstream-unavailable",
]) {
  test(`the new LK cohort accounts for each physical attempt after ${failure}`, async (t) => {
    const root = mkdtempSync(join(tmpdir(), "cc-lk-replay-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const outputDir = join(root, "broker");
    const read = (file) =>
      JSON.parse(readFileSync(join(outputDir, file), "utf8"));
    const frame = (payload) => `data: ${JSON.stringify(payload)}\n\n`;
    const task = "verify-01";
    const bad = frame({ error: { type: "upstream_error" } });
    const providerError =
      failure === "upstream-unavailable"
        ? frame({
            error: { type: "new_api_error", code: "upstream_unavailable" },
          })
        : failure === "proxy-upstream"
          ? frame({
              model: LK_BROKER.model,
              choices: [{ index: 0, delta: { content: "Unsettled partial" } }],
            }) +
            frame({
              type: "proxy.upstream_error",
              req_id: "provider-private-id",
              message: "provider-private-message",
            })
          : bad;
    const upstreamResponse =
      providerError +
      frame({ model: "", choices: [], usage }) +
      "data: [DONE]\n\n";
    const good =
      frame({
        model: LK_BROKER.model,
        choices: [
          { index: 0, delta: { content: "Recovered" }, finish_reason: "stop" },
        ],
        usage,
      }) + "data: [DONE]\n\n";
    const responses = [];
    const broker = await createLkDiagnosticBroker({
      outputDir,
      key: "offline-lk-fixture-key",
      allowedTaskIds: [task],
      executionBudgets:
        failure === "upstream-unavailable"
          ? { ...LK_RECOVERABLE_RUN_BUDGETS, incompleteStreamReplay: true }
          : LK_RECOVERABLE_RUN_BUDGETS,
      async waitBeforeRetry(ms) {
        assert.equal(ms, 20_000);
        const first = read("request-1.receipt.json");
        assert.equal(first.usage, null);
        assert.deepEqual(
          first.providerReportedUsage,
          failure === "timeout" ? undefined : usage,
        );
        assert.match(
          first.errorCode,
          /^DIAGNOSTIC_(?:TIMEOUT|LK_PROVIDER_ERROR)/,
        );
      },
      async requestImpl(body, _key, { timeoutMs }) {
        assert.equal(timeoutMs, responses.length === 1 ? 90_000 : 180_000);
        responses.push(structuredClone(body));
        if (responses.length === 1 && failure === "timeout") {
          throw Object.assign(new Error("DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN"), {
            captured: { status: 200, raw: Buffer.from(": waiting\n\n") },
          });
        }
        return {
          status: 200,
          raw: Buffer.from(responses.length === 2 ? good : upstreamResponse),
        };
      },
    });
    try {
      broker.beginTask(task);
      const send = () =>
        fetch(`${broker.baseUrl}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${broker.childKey}` },
          body: JSON.stringify({ ...request, stream: true }),
        });
      assert.equal(await (await send()).text(), good);
      assert.equal(responses.length, 2);
      assert.deepEqual(responses[0], responses[1]);
      assert.equal(read("request-2.dispatch.json").retryOf, 1);
      assert.deepEqual(read("request-2.receipt.json").usage, usage);
      assert.deepEqual(broker.taskStatus(task), {
        physicalRequestsStarted: 2,
        usageCompleteRequests: 1,
        passed: true,
        poisoned: null,
        errorCode: null,
        recoveredRequests: 1,
      });
      assert.equal(await (await send()).text(), bad);
      assert.equal(responses.length, 3);
      assert.equal(broker.taskStatus(task).passed, false);
      assert.equal((await send()).status, 403);
    } finally {
      const summary = await broker.close();
      assert.equal(summary.physicalRequestsStarted, 3);
      assert.equal(summary.usageCompleteRequests, 1);
      assert.equal(summary.tokenOnlyEstimateUsd, null);
    }
  });
}

for (const [failure, optIn, willReplay] of [
  ["early EOF", true, true],
  ["usage with no finish reason", true, true],
  ["early EOF on a historical profile", false, false],
  ["missing terminator after a finish reason", true, false],
]) {
  test(`LK gates incomplete response replay for ${failure}`, async (t) => {
    const root = mkdtempSync(join(tmpdir(), "cc-lk-incomplete-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const outputDir = join(root, "broker");
    const task = "verify-01";
    const model = LK_BROKER.model;
    const frame = (payload) => `data: ${JSON.stringify(payload)}\n\n`;
    const partial = frame({
      model,
      choices: [{ index: 0, delta: { content: "Unconfirmed partial" } }],
    });
    const usageOnly = failure === "usage with no finish reason";
    const missingTerminator =
      failure === "missing terminator after a finish reason";
    const full = frame({
      model,
      choices: [
        { index: 0, delta: { content: "Completed" }, finish_reason: "stop" },
      ],
      usage,
    });
    const done = "data: [DONE]\n\n";
    const initial = missingTerminator
      ? full
      : partial +
        (usageOnly ? frame({ model, choices: [], usage }) + done : "");
    let calls = 0;
    const broker = await createLkDiagnosticBroker({
      outputDir,
      key: "offline-lk-incomplete",
      allowedTaskIds: [task],
      executionBudgets: optIn
        ? { ...LK_RECOVERABLE_RUN_BUDGETS, incompleteStreamReplay: true }
        : LK_RECOVERABLE_RUN_BUDGETS,
      async waitBeforeRetry(ms) {
        assert.equal(ms, 20_000);
      },
      async requestImpl() {
        calls++;
        return {
          status: 200,
          raw: Buffer.from(calls === 1 ? initial : full + done),
        };
      },
    });
    try {
      broker.beginTask(task);
      const response = await fetch(`${broker.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${broker.childKey}` },
        body: JSON.stringify({ ...request, stream: true }),
      });
      const text = await response.text();
      assert.equal(calls, willReplay ? 2 : 1);
      if (willReplay) {
        assert.equal(text, full + done);
        const replay = JSON.parse(
          readFileSync(join(outputDir, "request-2.dispatch.json")),
        );
        assert.equal(replay.retryOf, 1);
      } else {
        assert.equal(response.status, 403);
        assert.match(text, /DIAGNOSTIC_LK_INCOMPLETE_STREAM/);
      }
      const original = JSON.parse(
        readFileSync(join(outputDir, "request-1.receipt.json")),
      );
      assert.equal(original.errorCode, "DIAGNOSTIC_LK_INCOMPLETE_STREAM");
      assert.equal(original.usage, null);
      assert.deepEqual(
        original.providerReportedUsage,
        usageOnly ? usage : undefined,
      );
      assert.equal(
        broker.taskStatus(task).recoveredRequests,
        willReplay ? 1 : 0,
      );
    } finally {
      await broker.close();
    }
  });
}

for (const [limit, upstreamStatus] of [
  [1, 200],
  [2, 401],
]) {
  test(`LK does not replay a timed-out ${upstreamStatus} response with a physical allowance of ${limit}`, async (t) => {
    const root = mkdtempSync(join(tmpdir(), "cc-lk-last-slot-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    let dispatched = 0;
    const task = "verify-01";
    const broker = await createLkDiagnosticBroker({
      outputDir: join(root, "broker"),
      key: "offline-lk-fixture-key",
      allowedTaskIds: [task],
      maximumRequestsPerTask: limit,
      executionBudgets: LK_RECOVERABLE_RUN_BUDGETS,
      async requestImpl() {
        dispatched++;
        throw Object.assign(new Error("DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN"), {
          captured: { status: upstreamStatus, raw: Buffer.alloc(0) },
        });
      },
      async waitBeforeRetry() {
        assert.fail(
          "an explicit HTTP failure or an exhausted budget prevents replay",
        );
      },
    });
    try {
      broker.beginTask(task);
      const response = await fetch(`${broker.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${broker.childKey}` },
        body: JSON.stringify({ ...request, stream: true }),
      });
      assert.equal(response.status, 403);
      assert.equal(dispatched, 1);
      assert.equal(broker.taskStatus(task).recoveredRequests, 0);
      assert.equal(broker.taskStatus(task).passed, false);
    } finally {
      await broker.close();
    }
  });
}

test("the recoverable campaign uses an explicit broker and guidance profile", () => {
  const readManifest = (suffix) =>
    JSON.parse(
      readFileSync(
        new URL(
          `../../../docs/research/cli/verify01-package-sets/2026-12-10-lk-public183${suffix}.json`,
          import.meta.url,
        ),
        "utf8",
      ),
    );
  const historical = readManifest("");
  const recoverable = readManifest("-recovery");
  assert.equal(lkFollowupBudgets(historical, "lk").providerRetries, undefined);
  assert.deepEqual(
    lkFollowupBudgets(recoverable, "lk"),
    LK_RECOVERABLE_RUN_BUDGETS,
  );
  const needle = /actual property the restore branch reads/;
  assert.doesNotMatch(
    lkFollowupGuidance(historical, "lk", "verify-28", "task"),
    needle,
  );
  assert.match(
    lkFollowupGuidance(recoverable, "lk", "verify-28", "task"),
    needle,
  );
});

test("LK checks separately reported reasoning against the total and output limit", () => {
  // Terminal usage from the first Linux VS Code journey in Actions run 45363579053.
  const usage = {
    prompt_tokens: 21933,
    completion_tokens: 310,
    total_tokens: 22268,
    completion_tokens_details: { reasoning_tokens: 25 },
  };
  const response = { model: LK_BROKER.model, usage };
  const json = (usage) =>
    JSON.stringify({
      ...response,
      usage,
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: { role: "assistant", content: "fixture" },
        },
      ],
    });
  const stream = (usage) =>
    `data: ${JSON.stringify({ model: response.model, choices: [{ index: 0, finish_reason: "stop" }] })}\n\n` +
    `data: ${JSON.stringify({ ...response, choices: [], usage })}\n\ndata: [DONE]\n\n`;
  for (const [read, encode] of [
    [lkDiagnosticJsonUsage, json],
    [lkDiagnosticStreamUsage, stream],
  ]) {
    assert.deepEqual(read(encode(usage), { max_tokens: 335 }), {
      usage,
      finish: "stop",
    });
    assert.throws(
      () => read(encode(usage), { max_tokens: 334 }),
      /OUTPUT_LIMIT_EXCEEDED/,
    );
    for (const invalid of [
      { ...usage, total_tokens: 22269 },
      { ...usage, completion_tokens_details: undefined },
      { ...usage, completion_tokens_details: { reasoning_tokens: -25 } },
    ]) {
      assert.throws(
        () => read(encode(invalid), { max_tokens: 335 }),
        /USAGE_INCONSISTENT/,
      );
    }
    const inclusive = { ...usage, completion_tokens: 335 };
    assert.equal(
      read(encode(inclusive), { max_tokens: 335 }).usage.completion_tokens,
      335,
    );
  }
});

test("LK isolates local connections and records provider usage with unknown billing", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "cc-lk-native-broker-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const outputDir = join(root, "receipts");
  const realKey = "fixture-provider-key";
  const broker = await createLkDiagnosticBroker({
    outputDir,
    key: realKey,
    allowedTaskIds: ["verify-01"],
    requestImpl: async (body, key) => {
      assert.equal(body.model, LK_BROKER.model);
      assert.equal(key, realKey);
      return {
        status: 200,
        raw: Buffer.from(
          JSON.stringify({
            model: LK_BROKER.model,
            choices: [
              {
                index: 0,
                message: { role: "assistant", content: "fixture" },
                finish_reason: "stop",
              },
            ],
            usage,
          }),
        ),
      };
    },
  });
  let summary;
  try {
    broker.beginTask("verify-01");
    for (let index = 0; index < 2; index += 1) {
      const response = await fetch(broker.baseUrl + "/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + broker.childKey,
        },
        body: JSON.stringify(request),
      });
      await response.text();
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("connection"), "close");
    }
    assert.equal(broker.taskStatus("verify-01").passed, true);
  } finally {
    summary = await broker.close();
  }
  assert.equal(summary.physicalRequestsStarted, 2);
  assert.equal(summary.usageCompleteRequests, 2);
  assert.equal(summary.actualBilledCostUsd, null);
  assert.equal(summary.tokenOnlyEstimateUsd, null);
  assert.equal(summary.knownTokenOnlyEstimateUsd, null);
  const receipt = readFileSync(
    join(outputDir, "request-1.receipt.json"),
    "utf8",
  );
  assert.equal(receipt.includes(realKey), false);
  assert.equal(receipt.includes(broker.childKey), false);
});

test("the extended-turn LK profile keeps provider context and reserves 72 metered requests", async (t) => {
  const {
    LK_LONG_RUN_ID,
    LK_LONG_RUN_BUDGETS,
    LK_BEHAVIOR_CONTRAST_POLICY,
    lkAgentPlanningFlags,
    lkFollowupBudgets,
  } = await import("../scripts/verify01-lk-followup.mjs");
  const { lkDiagnosticPolicy } =
    await import("../scripts/verify01-lk-diagnostic-broker.mjs");
  const policy = lkDiagnosticPolicy(LK_LONG_RUN_BUDGETS);
  assert.equal(policy.maximumRequestsPerTask, 72);
  assert.equal(policy.maximumAnswerTokens, 10240);
  assert.equal(policy.contextWindowTokens, undefined);
  const { contextPolicy, ...budgets } = LK_LONG_RUN_BUDGETS;
  assert.equal(
    lkFollowupBudgets(
      {
        lkFollowup: {
          id: LK_LONG_RUN_ID,
          budgets,
          baselineRunId: 46228995428,
          baselineSource: "f23fe0c07e06866d93b1f9f89c92987c0f27040f",
          promptPolicy: LK_BEHAVIOR_CONTRAST_POLICY,
        },
        diagnosticExecution: { contextPolicy },
        cohort: {
          id: LK_LONG_RUN_ID,
          provider: "lk",
          model: LK_BROKER.model,
          historicalScoresUnchanged: true,
        },
      },
      "lk",
    ),
    LK_LONG_RUN_BUDGETS,
  );
  assert.deepEqual(lkAgentPlanningFlags(LK_LONG_RUN_ID), [
    "--max-output-tokens",
    "10240",
  ]);
  assert.throws(() =>
    lkDiagnosticPolicy({ ...LK_LONG_RUN_BUDGETS, physicalRequests: 73 }),
  );
  const root = mkdtempSync(join(tmpdir(), "verify01-lk-extended-turn-"));
  const outputDir = join(root, "evidence");
  let broker;
  t.after(async () => {
    try {
      await broker?.close();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  broker = await createLkDiagnosticBroker({
    key: "local-fake-key",
    outputDir,
    executionBudgets: LK_LONG_RUN_BUDGETS,
  });
  const storedPolicy = JSON.parse(readFileSync(join(outputDir, "policy.json")));
  assert.equal(storedPolicy.maximumRequestsPerTask, 72);
});

test("the saved Linux JetBrains exhaustion retry meters 96 requests for one slot", async (t) => {
  const manifest = JSON.parse(
    readFileSync(
      new URL(
        "../../../docs/research/cli/verify01-package-sets/2026-12-15-lk-candidate189-retry-verify06-errata-11.json",
        import.meta.url,
      ),
    ),
  );
  const budgets = lkFollowupBudgets(manifest, "lk");
  assert.deepEqual(budgets, {
    ...LK_LINUX_JETBRAINS_RETRY_BUDGETS,
    incompleteStreamReplay: true,
  });
  assert.equal(lkDiagnosticPolicy(budgets).maximumRequestsPerTask, 96);
  assert.match(
    lkFollowupGuidance(manifest, "lk", "verify-06", "first-run"),
    /_llmOptions.callWrapper/u,
  );
  const root = mkdtempSync(join(tmpdir(), "verify01-linux-jetbrains-retry-"));
  const options = {
    key: "local-fake-key",
    outputDir: join(root, "evidence"),
    executionBudgets: budgets,
  };
  let broker;
  t.after(async () => {
    try {
      await broker?.close();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  await assert.rejects(
    createLkDiagnosticBroker({ ...options, allowedTaskIds: ["verify-06"] }),
  );
  broker = await createLkDiagnosticBroker({
    ...options,
    allowedTaskIds: [LK_LINUX_JETBRAINS_RETRY_SAMPLE],
  });
  const policy = JSON.parse(
    readFileSync(join(options.outputDir, "policy.json")),
  );
  assert.equal(policy.maximumRequestsPerTask, 96);
  assert.equal(policy.contextWindowTokens, undefined);
});

test("verify-13 preserves real usage and applies the selected LK cohort ceiling", async (t) => {
  const {
    LK_FOLLOWUP_BUDGETS,
    LK_EXTENDED_OUTPUT_BUDGETS,
    LK_EXTENDED_OUTPUT_ID,
    LK_FOLLOWUP_ID,
    LK_WIDER_CONTEXT_ID,
    LK_CONTEXT_65536_ID,
    LK_PROVIDER_CONTEXT_ID,
    lkPlanningContextWindow,
    lkFollowupBudgets,
  } = await import("../scripts/verify01-lk-followup.mjs");
  const providerUsage = {
    prompt_tokens: 21124,
    completion_tokens: 8787,
    total_tokens: 29911,
    completion_tokens_details: { reasoning_tokens: 7819 },
  };
  const tool = {
    id: "call-1",
    type: "function",
    function: { name: "write_file", arguments: "{}" },
  };
  for (const [id, budgets, explicitLimit, usage, errorCode, stream] of [
    [
      LK_FOLLOWUP_ID,
      LK_FOLLOWUP_BUDGETS,
      undefined,
      providerUsage,
      "DIAGNOSTIC_LK_OUTPUT_LIMIT_EXCEEDED",
    ],
    [
      LK_EXTENDED_OUTPUT_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      undefined,
      providerUsage,
      null,
    ],
    [
      LK_PROVIDER_CONTEXT_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      undefined,
      { ...providerUsage, prompt_tokens: 120000, total_tokens: 128787 },
      null,
      true,
    ],
    [
      LK_EXTENDED_OUTPUT_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      8192,
      providerUsage,
      "DIAGNOSTIC_LK_OUTPUT_LIMIT_EXCEEDED",
    ],
    [
      LK_EXTENDED_OUTPUT_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      undefined,
      { ...providerUsage, total_tokens: 29912 },
      "DIAGNOSTIC_LK_USAGE_INCONSISTENT",
    ],
    [
      LK_EXTENDED_OUTPUT_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      undefined,
      { ...providerUsage, prompt_tokens: 24000, total_tokens: 32787 },
      "DIAGNOSTIC_LK_CONTEXT_LIMIT_EXCEEDED",
    ],
    [
      LK_WIDER_CONTEXT_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      undefined,
      { ...providerUsage, prompt_tokens: 32173, total_tokens: 40960 },
      null,
    ],
    [
      LK_WIDER_CONTEXT_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      undefined,
      { ...providerUsage, prompt_tokens: 32174, total_tokens: 40961 },
      "DIAGNOSTIC_LK_CONTEXT_LIMIT_EXCEEDED",
    ],
    [
      LK_WIDER_CONTEXT_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      undefined,
      { ...providerUsage, completion_tokens: 10241, total_tokens: 31365 },
      "DIAGNOSTIC_LK_OUTPUT_LIMIT_EXCEEDED",
    ],
    [
      LK_CONTEXT_65536_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      undefined,
      { ...providerUsage, prompt_tokens: 56749, total_tokens: 65536 },
      null,
    ],
    [
      LK_CONTEXT_65536_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      undefined,
      { ...providerUsage, prompt_tokens: 56750, total_tokens: 65537 },
      "DIAGNOSTIC_LK_CONTEXT_LIMIT_EXCEEDED",
    ],
    [
      LK_PROVIDER_CONTEXT_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      undefined,
      { ...providerUsage, prompt_tokens: 120000, total_tokens: 128787 },
      null,
    ],
    [
      LK_PROVIDER_CONTEXT_ID,
      LK_EXTENDED_OUTPUT_BUDGETS,
      8192,
      { ...providerUsage, prompt_tokens: 120000, total_tokens: 128787 },
      "DIAGNOSTIC_LK_OUTPUT_LIMIT_EXCEEDED",
    ],
  ]) {
    const manifest = {
      lkFollowup: {
        id,
        budgets,
        baselineRunId: 46228995428,
        baselineSource: "f23fe0c07e06866d93b1f9f89c92987c0f27040f",
        promptPolicy: "source-verified-behavioral-controls-v3",
      },
      diagnosticExecution:
        id === LK_PROVIDER_CONTEXT_ID
          ? { contextPolicy: "provider" }
          : { contextWindowTokens: lkPlanningContextWindow(id) ?? 32768 },
      cohort: {
        id,
        provider: "lk",
        model: LK_BROKER.model,
        historicalScoresUnchanged: true,
      },
    };
    assert.throws(() =>
      lkFollowupBudgets(
        {
          ...manifest,
          lkFollowup: {
            ...manifest.lkFollowup,
            budgets: { ...budgets, physicalRequests: 49 },
          },
        },
        "lk",
      ),
    );
    const temporaryRoot = realpathSync(tmpdir());
    const root = mkdtempSync(join(temporaryRoot, "cc-lk-cap-replay-"));
    assert.equal(dirname(root), temporaryRoot);
    const outputDir = join(root, "receipts");
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const broker = await createLkDiagnosticBroker({
      outputDir,
      key: "local-fixture",
      allowedTaskIds: ["verify-13"],
      executionBudgets: lkFollowupBudgets(manifest, "lk"),
      requestImpl: async (body) => {
        assert.equal(body.max_tokens, explicitLimit ?? budgets.outputTokens);
        if (stream) {
          const frame = (fields) =>
            `data: ${JSON.stringify({ model: LK_BROKER.model, ...fields })}\n\n`;
          return {
            status: 200,
            raw: Buffer.from(
              frame({
                choices: [
                  {
                    index: 0,
                    delta: { content: "fixture" },
                    finish_reason: "stop",
                  },
                ],
              }) +
                frame({ choices: [], usage }) +
                "data: [DONE]\n\n",
            ),
          };
        }
        return {
          status: 200,
          raw: Buffer.from(
            JSON.stringify({
              model: LK_BROKER.model,
              usage,
              choices: [
                {
                  index: 0,
                  finish_reason: "tool_calls",
                  message: {
                    role: "assistant",
                    content: null,
                    tool_calls: [tool],
                  },
                },
              ],
            }),
          ),
        };
      },
    });
    let summary;
    try {
      broker.beginTask("verify-13");
      const reply = await fetch(broker.baseUrl + "/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + broker.childKey,
        },
        body: JSON.stringify({
          ...request,
          max_tokens: explicitLimit,
          stream,
          tools: [{ type: "function", function: { name: "write_file" } }],
        }),
      });
      assert.equal(reply.status, errorCode ? 403 : 200);
      if (stream) {
        assert.match(reply.headers.get("content-type"), /^text\/event-stream/u);
        assert.match(await reply.text(), /"total_tokens":128787/u);
      } else {
        const payload = await reply.json();
        if (errorCode)
          assert.deepEqual(payload, { error: { message: errorCode } });
        else assert.deepEqual(payload.choices[0].message.tool_calls, [tool]);
      }
      assert.equal(broker.taskStatus("verify-13").passed, !errorCode);
    } finally {
      summary = await broker.close();
    }
    const known = errorCode !== "DIAGNOSTIC_LK_USAGE_INCONSISTENT";
    const receipt = JSON.parse(
      readFileSync(join(outputDir, "request-1.receipt.json")),
    );
    assert.deepEqual(receipt.usage, known ? usage : null);
    assert.equal(receipt.errorCode, errorCode);
    assert.equal(summary.poisoned, errorCode);
    assert.equal(summary.usageCompleteRequests, known ? 1 : 0);
    assert.equal(summary.physicalRequestsStarted, 1);
    assert.equal(summary.actualBilledCostUsd, null);
  }
});
