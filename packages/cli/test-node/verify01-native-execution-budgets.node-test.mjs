import {
  LK_ALIGNED_OUTPUT_ID,
  LK_EXTENDED_OUTPUT_ID,
  LK_WIDER_CONTEXT_ID,
  LK_CONTEXT_65536_ID,
  LK_PROVIDER_CONTEXT_ID,
  LK_LONG_RUN_ID,
  LK_RECOVERABLE_RUN_ID,
  LK_UNATTENDED_RUN_ID,
  usesLkProviderContext,
} from "../scripts/verify01-lk-followup.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  DEFAULT_NATIVE_BUDGETS,
  VOLCENGINE_BUDGET_BASELINE,
  VOLCENGINE_ZERO_REQUEST_ROOT,
  VOLCENGINE_OUTPUT_HISTORY,
  nativeExecutionBudgets,
  loadVolcengineBudgetRetry,
} from "../scripts/verify01-native-execution-budgets.mjs";
import { nativeProviderCells } from "../scripts/verify01-native-round-matrix.mjs";
import {
  BROKER,
  diagnosticJsonUsage,
  createVolcengineDiagnosticBroker,
  volcengineBudgetRetryPolicy,
} from "../scripts/verify01-volcengine-diagnostic-broker.mjs";
import {
  nativeTaskPrompt,
  nativeCliAdapterSource,
  nativeTaskCliArgs,
} from "../scripts/verify01-native-task-campaign.mjs";
import { adapterArgv } from "../../jetbrains-plugin/scripts/verify01-native-task-adapter.mjs";
import {
  nativeProviderProfile,
  assertNativeProviderIdentity,
} from "../scripts/verify01-native-provider-profile.mjs";
import { assertFreshVolcengineBudgetRetry } from "../scripts/verify01-volcengine-fresh-round.mjs";

const plan = JSON.parse(
  fs.readFileSync(
    new URL(
      "../../../docs/research/cli/verify01-plan-2026-10-13-volcengine/plan.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
function fixture(t, outputTokens = 8192) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-native-budget-"));
  assert.ok(root.startsWith(path.resolve(os.tmpdir()) + path.sep));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const rows = plan.samples.map((row) => ({
    sampleId: row.id,
    accepted: true,
    generationPassed: true,
  }));
  Object.assign(
    rows.find((row) => row.sampleId === "verify-06"),
    {
      accepted: false,
      generationPassed: false,
      modelFailure: "iteration-budget-exhausted",
    },
  );
  Object.assign(
    rows.find((row) => row.sampleId === "verify-07"),
    {
      accepted: false,
      generationPassed: false,
      modelError:
        "Independent change review requires at least two remaining model requests; only 1 remain.",
    },
  );
  Object.assign(
    rows.find((row) => row.sampleId === "verify-04"),
    {
      accepted: false,
      generationPassed: false,
      broker: { errorCode: "DIAGNOSTIC_OUTPUT_TRUNCATED" },
    },
  );
  const baseline = {
    runId: 41563424430,
    executionSource: "e7788a09316abb6f637932ae09254a441168742e",
    provider: "volcengine",
    model: BROKER.model,
    completeEvidence: true,
    samples: rows,
  };
  const bytes = Buffer.from(JSON.stringify(baseline));
  const file = path.join(root, VOLCENGINE_BUDGET_BASELINE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
  const manifest = {
    volcengineBudgetRetry: {
      id: "volcengine-public139-budget40-20261103",
      baselineRunId: baseline.runId,
      baselineSource: baseline.executionSource,
      baselineResultsPath: VOLCENGINE_BUDGET_BASELINE,
      baselineResultsDigest:
        "sha256:" + createHash("sha256").update(bytes).digest("hex"),
      modelTurns: 40,
      physicalRequests: 48,
      outputTokens,
      reviewChanges: true,
      selectedSampleIds:
        outputTokens === 8192
          ? ["verify-06", "verify-07"]
          : ["verify-04", "verify-06", "verify-07"],
    },
  };
  return { root, manifest, baseline };
}

test("expanded budget selection binds the original results and excludes accepted and unrelated failures", (t) => {
  for (const outputTokens of [8192, 16384]) {
    const { root, manifest } = fixture(t, outputTokens);
    const selected = loadVolcengineBudgetRetry(manifest, {
      repositoryRoot: root,
      plan,
    });
    assert.equal(selected.budgets.modelTurns, 40);
    assert.equal(selected.budgets.physicalRequests, 48);
    assert.equal(
      selected.selectedSampleIds.length,
      outputTokens === 8192 ? 2 : 3,
    );
    const rows = [
      ["win32", "windows-latest"],
      ["linux", "ubuntu-24.04"],
      ["darwin", "macos-15"],
    ].flatMap(([platform, os]) =>
      ["cli", "vscode", "jetbrains"].map((entry) => ({
        group: `${platform}-${entry}`,
        os,
        entry,
      })),
    );
    const cells = nativeProviderCells(rows, plan, undefined, "volcengine", {
      isolateAllSamples: true,
      sampleIdsByGroup: selected.sampleIdsByGroup,
    });
    assert.deepEqual(
      cells.map((row) => row.sample_ids).sort(),
      selected.selectedSampleIds,
    );
    assert.ok(cells.every((row) => row.sample_count === 1));
    const extra = structuredClone(manifest);
    extra.volcengineBudgetRetry.selectedSampleIds.push("verify-01");
    assert.throws(() =>
      loadVolcengineBudgetRetry(extra, { repositoryRoot: root, plan }),
    );
    const wrong = structuredClone(manifest);
    wrong.volcengineBudgetRetry.baselineResultsDigest =
      "sha256:" + "0".repeat(64);
    assert.throws(() =>
      loadVolcengineBudgetRetry(wrong, { repositoryRoot: root, plan }),
    );
  }
  assert.equal(nativeExecutionBudgets(null), DEFAULT_NATIVE_BUDGETS);
  const { manifest } = fixture(t);
  assert.throws(() => nativeExecutionBudgets(manifest, "openai"));
  manifest.volcengineBudgetRetry.modelTurns = 41;
  assert.throws(() => nativeExecutionBudgets(manifest));
});

test("retry dispatch retains review, public package proof, and a source-bound failed-sample selection", (t) => {
  const { root, manifest } = fixture(t);
  const original = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../../docs/research/cli/verify01-package-sets/2026-11-03-volcengine-139.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const declared = { ...original, ...manifest };
  delete declared.freshVolcengineRound;
  const proofBytes = fs.readFileSync(
    new URL("../../../" + original.publicGeneratorProof.path, import.meta.url),
  );
  const proofFile = path.join(root, original.publicGeneratorProof.path);
  fs.mkdirSync(path.dirname(proofFile), { recursive: true });
  fs.writeFileSync(proofFile, proofBytes);
  declared.publicGeneratorProof.digest =
    "sha256:" + createHash("sha256").update(proofBytes).digest("hex");
  const options = {
    provider: "volcengine",
    packageSet: "latest",
    packageBinding: {
      bytes: Buffer.from(JSON.stringify(declared)),
      versions: declared.versions,
    },
    hosts: "all",
    entries: "all",
    sampleIds: undefined,
    revisionBinding: null,
    runAttempt: 1,
    credentialPresent: true,
    repositoryRoot: root,
    reviewChanges: true,
  };
  assert.equal(
    assertFreshVolcengineBudgetRetry(options, plan).selectedSampleIds.length,
    2,
  );
  for (const changed of [
    { reviewChanges: false },
    { runAttempt: 2 },
    { credentialPresent: false },
    { sampleIds: ["verify-01"] },
  ]) {
    assert.throws(() =>
      assertFreshVolcengineBudgetRetry({ ...options, ...changed }, plan),
    );
  }
});

test("host recovery selects only the source-bound zero-request failure and rejects paid or altered evidence", (t) => {
  const { root, manifest } = fixture(t);
  const broker = {
    physicalRequestsStarted: 0,
    usageCompleteRequests: 0,
    tasks: [{ taskId: "verify-06", requests: 0 }],
  };
  const prior = {
    executionSourceCommit: "98bf47be5a72442cc7e2655dfbf3aebb7770d409",
    executionBudgets: nativeExecutionBudgets(manifest),
    modelTransport: { provider: "volcengine", model: BROKER.model },
    samples: [
      {
        sampleId: "verify-06",
        generationPassed: false,
        failure: "UI deadline rejected",
        broker,
      },
    ],
  };
  const recovery = (manifest.volcengineBudgetRetry.zeroRequestRecovery = {
    runId: 41574308573,
    source: prior.executionSourceCommit,
    summaryPath: VOLCENGINE_ZERO_REQUEST_ROOT + "/summary.json",
    brokerSummaryPath: VOLCENGINE_ZERO_REQUEST_ROOT + "/broker-summary.json",
  });
  const save = () => {
    for (const [name, value] of [
      ["summary", prior],
      ["brokerSummary", broker],
    ]) {
      const bytes = Buffer.from(JSON.stringify(value));
      const file = path.join(root, recovery[name + "Path"]);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes);
      recovery[name + "Digest"] =
        "sha256:" + createHash("sha256").update(bytes).digest("hex");
    }
  };
  save();
  manifest.volcengineBudgetRetry.selectedSampleIds = ["verify-06"];
  const load = () =>
    loadVolcengineBudgetRetry(manifest, { repositoryRoot: root, plan });
  assert.deepEqual(load().selectedSampleIds, ["verify-06"]);
  broker.physicalRequestsStarted = 1;
  save();
  assert.throws(load, /Never repeat paid inference/u);
  broker.physicalRequestsStarted = 0;
  save();
  prior.executionSourceCommit = "a".repeat(40);
  save();
  assert.throws(load);
  prior.executionSourceCommit = recovery.source;
  save();
  fs.appendFileSync(path.join(root, recovery.summaryPath), " ");
  assert.throws(load);
});

test("model maximum output retry binds catalog and latest outcomes, excluding the wrong-path failure", (t) => {
  const { root, manifest, baseline } = fixture(t);
  const retry = manifest.volcengineBudgetRetry;
  Object.assign(retry, {
    id: "volcengine-public139-model-output-20261103",
    outputPolicy: "model-maximum",
    outputTokens: 393216,
    selectedSampleIds: ["verify-04", "verify-07"],
  });
  function save(file, value) {
    const bytes = Buffer.from(JSON.stringify(value));
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    return "sha256:" + createHash("sha256").update(bytes).digest("hex");
  }
  const metadataPath =
    "docs/research/cli/verify01-volcengine-139-20261103/provider-output/model-catalog.json";
  retry.modelMetadata = {
    path: metadataPath,
    digest: save(metadataPath, {
      id: BROKER.model,
      token_limits: { max_output_token_length: 393216 },
    }),
  };
  const priorRows = [
    baseline.samples,
    [
      {
        sampleId: "verify-06",
        generationPassed: false,
        accepted: false,
        broker: null,
      },
      {
        sampleId: "verify-07",
        generationPassed: false,
        accepted: false,
        broker: { errorCode: "DIAGNOSTIC_OUTPUT_TRUNCATED" },
      },
    ],
    [
      {
        sampleId: "verify-06",
        generationPassed: false,
        accepted: false,
        modelFailure: "tool-scope-unverified",
        broker: { errorCode: null },
      },
    ],
  ];
  retry.outputHistory = VOLCENGINE_OUTPUT_HISTORY.map((expected, index) => ({
    runId: expected.runId,
    source: expected.source,
    path: expected.path,
    digest: save(expected.path, {
      runId: expected.runId,
      executionSource: expected.source,
      provider: "volcengine",
      model: BROKER.model,
      completeEvidence: true,
      samples: priorRows[index],
    }),
  }));
  const load = () =>
    loadVolcengineBudgetRetry(manifest, { repositoryRoot: root, plan });
  assert.deepEqual(load().selectedSampleIds, ["verify-04", "verify-07"]);
  assert.equal(load().budgets.outputTokens, 393216);
  retry.selectedSampleIds.push("verify-06");
  assert.throws(load, /observed budget-limited failures/u);
  retry.selectedSampleIds.pop();
  fs.appendFileSync(path.join(root, metadataPath), " ");
  assert.throws(load);
});

test("real broker sends the model maximum and accepts complete output above both old test caps", async (t) => {
  const { root } = fixture(t);
  const budgets = {
    modelTurns: 40,
    physicalRequests: 48,
    outputTokens: 393216,
  };
  const raw = JSON.stringify({
    id: "offline-model-maximum",
    model: BROKER.model,
    service_tier: "default",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: "offline" },
        finish_reason: "stop",
      },
    ],
    usage: {
      prompt_tokens: 100,
      completion_tokens: 20000,
      total_tokens: 20100,
      prompt_tokens_details: { cached_tokens: 0 },
      completion_tokens_details: { reasoning_tokens: 0 },
    },
  });
  assert.throws(() => diagnosticJsonUsage(raw), /OUTPUT_LIMIT/u);
  const broker = await createVolcengineDiagnosticBroker({
    outputDir: path.join(root, "model-maximum-broker"),
    key: "offline-not-a-real-key",
    executionBudgets: budgets,
    maximumRequestsPerTask: 48,
    allowedTaskIds: ["verify-04"],
    allowTextOnlyRequests: true,
    requestImpl: async (body) => {
      assert.equal(body.max_tokens, 393216);
      return { status: 200, raw: Buffer.from(raw) };
    },
  });
  try {
    broker.beginTask("verify-04");
    const response = await fetch(broker.baseUrl + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + broker.childKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: BROKER.model,
        messages: [{ role: "user", content: "offline" }],
        max_tokens: 8192,
      }),
    });
    assert.equal(response.status, 200);
    await response.text();
    assert.equal(broker.taskStatus("verify-04").usageCompleteRequests, 1);
    assert.equal(broker.taskStatus("verify-04").errorCode, null);
    assert.equal(
      BROKER.maximumAnswerTokens,
      8192,
      "Historical default is immutable",
    );
  } finally {
    await broker.close();
  }
});

test("provider-default tool batching is forwarded intact and gives the declared connection grace without changing legacy policy", async (t) => {
  const { root } = fixture(t);
  const budgets = {
    modelTurns: 40,
    physicalRequests: 48,
    outputTokens: 393216,
    connectionAttemptTimeoutMs: 10000,
    parallelToolCalls: null,
  };
  const policy = volcengineBudgetRetryPolicy(budgets);
  assert.equal(policy.connectionAttemptTimeoutMs, 10000);
  assert.equal(BROKER.connectionAttemptTimeoutMs, 2000);
  const toolCalls = ["a", "b"].map((id) => ({
    id,
    type: "function",
    function: {
      name: "read_file",
      arguments: JSON.stringify({ path: id + ".txt" }),
    },
  }));
  const raw = JSON.stringify({
    id: "offline-batch",
    model: BROKER.model,
    service_tier: "default",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: null, tool_calls: toolCalls },
        finish_reason: "tool_calls",
      },
    ],
    usage: {
      prompt_tokens: 100,
      completion_tokens: 50,
      total_tokens: 150,
      prompt_tokens_details: { cached_tokens: 0 },
      completion_tokens_details: { reasoning_tokens: 0 },
    },
  });
  const broker = await createVolcengineDiagnosticBroker({
    outputDir: path.join(root, "batch-default-broker"),
    key: "offline-not-real",
    executionBudgets: budgets,
    maximumRequestsPerTask: 48,
    allowedTaskIds: ["verify-07"],
    allowTextOnlyRequests: true,
    requestImpl: async (body) => {
      assert.equal(Object.hasOwn(body, "parallel_tool_calls"), false);
      assert.equal(body.max_tokens, 393216);
      return { status: 200, raw: Buffer.from(raw) };
    },
  });
  try {
    broker.beginTask("verify-07");
    const response = await fetch(broker.baseUrl + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + broker.childKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: BROKER.model,
        messages: [{ role: "user", content: "offline" }],
      }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(
      (await response.json()).choices[0].message.tool_calls,
      toolCalls,
    );
    assert.equal(broker.taskStatus("verify-07").usageCompleteRequests, 1);
  } finally {
    await broker.close();
  }
  assert.throws(() =>
    volcengineBudgetRetryPolicy({ ...budgets, connectionAttemptTimeoutMs: 0 }),
  );
});

test("independent acceptance binds the expanded broker policy and rejects a substituted turn allowance", (t) => {
  const { manifest } = fixture(t, 16384);
  manifest.versions = {
    cli: "0.166.139",
    vscode: "0.37.175",
    jetbrains: "0.4.192",
    vscodeHost: "1.132.0",
    jetbrainsHost: "2025.2",
  };
  const hash = (value) =>
    "sha256:" + createHash("sha256").update(value).digest("hex");
  const bytes = Buffer.from(JSON.stringify(manifest));
  const packages = {
    bytes,
    versions: manifest.versions,
    packageSetDigest: hash(bytes),
  };
  const budgets = nativeExecutionBudgets(manifest);
  const profile = nativeProviderProfile("volcengine", { budgets });
  const sourceSha = "a".repeat(40);
  const project = {
    revisionBinding: null,
    projectCommit: plan.commitSha,
    planDigest: "sha256:" + "b".repeat(64),
  };
  const summary = {
    executionSourceCommit: sourceSha,
    cohortKind: "volcengine-native-diagnostic",
    projectCommit: project.projectCommit,
    planDigest: project.planDigest,
    versions: packages.versions,
    packageSetDigest: packages.packageSetDigest,
    executionBudgets: budgets,
    modelTransport: {
      provider: "volcengine",
      model: BROKER.model,
      endpoint: profile.policy.endpoint,
      policyDigest: hash(JSON.stringify(profile.policy)),
      defaultThinkingPreserved: false,
      formalSample: false,
    },
  };
  summary.executionIdentityDigest = hash(
    JSON.stringify({
      sourceSha,
      taskPlanDigest: summary.planDigest,
      versions: summary.versions,
      packageSetDigest: summary.packageSetDigest,
      modelTransport: summary.modelTransport,
    }),
  );
  assertNativeProviderIdentity(
    summary,
    "volcengine",
    sourceSha,
    packages,
    project,
  );
  assert.throws(() =>
    assertNativeProviderIdentity(
      { ...summary, executionBudgets: { ...budgets, modelTurns: 20 } },
      "volcengine",
      sourceSha,
      packages,
      project,
    ),
  );
  assert.throws(() =>
    assertNativeProviderIdentity(
      {
        ...summary,
        modelTransport: {
          ...summary.modelTransport,
          policyDigest: hash(JSON.stringify(BROKER)),
        },
      },
      "volcengine",
      sourceSha,
      packages,
      project,
    ),
  );
});

test("CLI and both IDE launch paths carry the explicitly expanded turn count while old defaults remain", (t) => {
  const { root } = fixture(t);
  const cli = path.join(root, "offline-cli.cjs");
  fs.writeFileSync(cli, "console.log(JSON.stringify(process.argv.slice(2)))");
  for (const [name, source, expected] of [
    ["vscode40", nativeCliAdapterSource(cli, { maxTurns: 40 }), "40"],
    ["jetbrains40", adapterArgv(cli, undefined, { maxTurns: 40 }), "40"],
    ["jetbrains20", adapterArgv(cli), "20"],
  ]) {
    const launcher = path.join(root, name + ".cjs");
    fs.writeFileSync(launcher, source);
    const result = spawnSync(
      process.execPath,
      [launcher, "agent", "--max-turns", "20"],
      { encoding: "utf8", windowsHide: true },
    );
    assert.equal(result.status, 0, result.stderr);
    const args = JSON.parse(result.stdout);
    assert.equal(args[args.lastIndexOf("--max-turns") + 1], expected);
    assert.ok(args.includes("--no-mcp"));
  }
  const task = {
    prompt: "offline",
    sourcePaths: [],
    expectedFiles: ["test.js"],
  };
  assert.match(
    nativeTaskPrompt(
      task,
      { baselineTests: [] },
      { id: "verify-06", kind: "task", stratum: "linux-jetbrains-volcengine" },
      { modelTurns: 40 },
    ),
    /You have 40 model turns/u,
  );
});

test("the aligned LK cohorts forward their broker budgets through every agent entry", (t) => {
  const { root } = fixture(t);
  const cliPath = path.join(root, "echo-agent-argv.cjs");
  fs.writeFileSync(
    cliPath,
    "console.log(JSON.stringify(process.argv.slice(2)))",
  );
  const settings = {
    cliPath,
    reviewChanges: false,
    maxTurns: 40,
    provider: "custom",
    model: "fixture",
    baseUrl: "http://localhost",
    prompt: "fixture",
  };
  for (const [lkProfileId, window, maxTurns = 40] of [
    [undefined, null],
    [LK_EXTENDED_OUTPUT_ID, null],
    [LK_ALIGNED_OUTPUT_ID, "32768"],
    [LK_WIDER_CONTEXT_ID, "40960"],
    [LK_CONTEXT_65536_ID, "65536"],
    [LK_PROVIDER_CONTEXT_ID, null],
    [LK_LONG_RUN_ID, null, 60],
    [LK_RECOVERABLE_RUN_ID, null, 60],
    [LK_UNATTENDED_RUN_ID, null, 0],
  ]) {
    const options = { ...settings, lkProfileId, maxTurns };
    const check = (args) => {
      for (const [flag, expected] of [
        ["--context-window", window],
        [
          "--max-output-tokens",
          (window || usesLkProviderContext(lkProfileId)) && "10240",
        ],
      ]) {
        const keys = args.filter((arg) => arg === flag);
        assert.equal(keys.length, expected ? 1 : 0);
        if (keys.length) assert.equal(args[args.indexOf(flag) + 1], expected);
      }
      assert.equal(args[args.indexOf("--max-turns") + 1], String(maxTurns));
    };
    check(nativeTaskCliArgs(options));
    for (const [name, source] of [
      ["vscode", nativeCliAdapterSource(cliPath, options)],
      ["jetbrains", adapterArgv(cliPath, undefined, options)],
      [
        "jetbrains-capture",
        adapterArgv(
          cliPath,
          { captureDir: path.join(root, "capture") },
          options,
        ),
      ],
    ]) {
      const adapter = path.join(root, name + ".cjs");
      fs.writeFileSync(adapter, source);
      for (const args of [
        ["agent", "--probe"],
        ["config", "list"],
        ["--version"],
      ]) {
        const child = spawnSync(process.execPath, [adapter, ...args], {
          encoding: "utf8",
          timeout: 10000,
        });
        assert.equal(child.status, 0, child.stderr);
        const actual = JSON.parse(child.stdout);
        if (args[0] === "agent") check(actual);
        else assert.deepEqual(actual, args);
      }
    }
  }
});

test("the expanded broker admits 48 bounded requests and validates increased output without changing the default cap", async (t) => {
  const { root, manifest } = fixture(t, 16384);
  const budgets = nativeExecutionBudgets(manifest);
  const response = JSON.stringify({
    id: "offline-budget-response",
    model: BROKER.model,
    service_tier: "default",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: "offline" },
        finish_reason: "stop",
      },
    ],
    usage: {
      prompt_tokens: 100,
      completion_tokens: 9000,
      total_tokens: 9100,
      prompt_tokens_details: { cached_tokens: 0 },
      completion_tokens_details: { reasoning_tokens: 0 },
    },
  });
  assert.throws(() => diagnosticJsonUsage(response), /OUTPUT_LIMIT/u);
  assert.equal(
    diagnosticJsonUsage(response, { maximumAnswerTokens: 16384 }).usage
      .completion_tokens,
    9000,
  );
  const broker = await createVolcengineDiagnosticBroker({
    outputDir: path.join(root, "broker"),
    key: "offline-not-a-real-key",
    executionBudgets: budgets,
    allowedTaskIds: ["verify-06"],
    maximumRequestsPerTask: 48,
    allowTextOnlyRequests: true,
    requestImpl: async (body) => {
      assert.equal(body.max_tokens, 16384);
      return { status: 200, raw: Buffer.from(response) };
    },
  });
  try {
    broker.beginTask("verify-06");
    const reply = await fetch(broker.baseUrl + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + broker.childKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: BROKER.model,
        messages: [{ role: "user", content: "offline" }],
        stream: false,
      }),
    });
    assert.equal(reply.status, 200);
    await reply.text();
    assert.equal(broker.taskStatus("verify-06").usageCompleteRequests, 1);
    assert.equal(BROKER.maximumAnswerTokens, 8192);
    await assert.rejects(
      createVolcengineDiagnosticBroker({
        outputDir: path.join(root, "default-too-large"),
        key: "offline",
        allowedTaskIds: ["verify-06"],
        maximumRequestsPerTask: 48,
      }),
      /TASK_POLICY/u,
    );
  } finally {
    await broker.close();
  }
});
