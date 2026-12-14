import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  nativeExecutionBudgets,
  DEFAULT_NATIVE_BUDGETS,
} from "../scripts/verify01-native-execution-budgets.mjs";
import {
  LK_CANDIDATE_PREFLIGHT_POLICY,
  LK_EXTENDED_OUTPUT_BUDGETS,
  LK_EXTENDED_OUTPUT_ID,
  LK_ALIGNED_OUTPUT_ID,
  LK_FIXTURE_READBACK_POLICY,
  LK_FOLLOWUP_BUDGETS,
  LK_PUBLIC_ASSERTION_POLICY,
  LK_SOURCE_FIXTURE_POLICY,
  LK_DELIVERY_FIXTURE_POLICY,
  LK_BEHAVIOR_REPLAY_POLICY,
  LK_BEHAVIOR_CONTRAST_POLICY,
  LK_WIDER_CONTEXT_BUDGETS,
  LK_WIDER_CONTEXT_ID,
  LK_CONTEXT_65536_BUDGETS,
  LK_CONTEXT_65536_ID,
  LK_PROVIDER_CONTEXT_BUDGETS,
  LK_PROVIDER_CONTEXT_ID,
  LK_RECOVERABLE_RUN_BUDGETS,
  LK_SOL61_RUN_BUDGETS,
  lkFollowupGuidance,
  lkPlanningContextWindow,
} from "../scripts/verify01-lk-followup.mjs";
import {
  assertNativeProviderIdentity,
  nativeProviderProfile,
} from "../scripts/verify01-native-provider-profile.mjs";
import {
  createLkDiagnosticBroker,
  LK_BROKER,
  lkDiagnosticPolicy,
} from "../scripts/verify01-lk-diagnostic-broker.mjs";
import { nativeTaskPrompt } from "../scripts/verify01-native-task-campaign.mjs";
import { nativeProviderCells } from "../scripts/verify01-native-round-matrix.mjs";

const manifest = JSON.parse(
  fs.readFileSync(
    new URL(
      "../../../docs/research/cli/verify01-package-sets/2026-11-30-lk-public167-recovery.json",
      import.meta.url,
    ),
  ),
);

test("unattended cohort has no agent turn cap and retains broker request accounting", () => {
  const profile = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../../docs/research/cli/verify01-package-sets/2026-12-14-lk-public185-task-edition-2-errata-8.json",
        import.meta.url,
      ),
    ),
  );
  const budgets = nativeExecutionBudgets(profile, "lk");
  assert.equal(budgets.modelTurns, 0);
  assert.equal(budgets.contextPolicy, "provider");
  const broker = lkDiagnosticPolicy(budgets);
  assert.equal(broker.maximumRequestsPerTask, budgets.physicalRequests);
  assert.equal(broker.retries, 1);
  assert.equal(broker.incompleteStreamReplay, true);
  assert.throws(() =>
    lkDiagnosticPolicy({ ...budgets, physicalRequests: 1000 }),
  );
});

test("Sol 6.1 selection binds the manifest, native model and provider context", () => {
  const original = validateCandidateManifest("2026-12-10-lk-candidate184.json");
  const alternate = validateCandidateManifest(
    "2026-12-10-lk-candidate184-sol61.json",
  );
  const originalBudgets = nativeExecutionBudgets(original, "lk");
  const alternateBudgets = nativeExecutionBudgets(alternate, "lk");
  assert.equal(originalBudgets, LK_RECOVERABLE_RUN_BUDGETS);
  assert.equal(alternateBudgets, LK_SOL61_RUN_BUDGETS);
  const originalProfile = nativeProviderProfile("lk", {
    budgets: originalBudgets,
  });
  const alternateProfile = nativeProviderProfile("lk", {
    budgets: alternateBudgets,
  });
  assert.equal(originalProfile.model, "gpt-6.2-sol");
  assert.equal(alternateProfile.model, "gpt-6.1-sol");
  assert.deepEqual(alternateProfile.policy, {
    ...originalProfile.policy,
    model: alternateProfile.model,
  });
  assert.deepEqual(alternate.prepublication, original.prepublication);
  assert.deepEqual(alternate.diagnosticExecution, {
    contextPolicy: "provider",
  });
  alternate.cohort.model = originalProfile.model;
  assert.throws(() => nativeExecutionBudgets(alternate, "lk"));

  function validateCandidateManifest(name) {
    return JSON.parse(
      fs.readFileSync(
        new URL(
          `../../../docs/research/cli/verify01-package-sets/${name}`,
          import.meta.url,
        ),
      ),
    );
  }
});

test("LK follow-up is explicit, source-bound and does not change legacy budgets", () => {
  assert.deepEqual(nativeExecutionBudgets(manifest, "lk"), LK_FOLLOWUP_BUDGETS);
  assert.equal(nativeExecutionBudgets({}, "lk"), DEFAULT_NATIVE_BUDGETS);
  assert.equal(
    nativeExecutionBudgets({}, "volcengine"),
    DEFAULT_NATIVE_BUDGETS,
  );
  assert.throws(
    () => nativeExecutionBudgets(manifest, "volcengine"),
    /LK-only/,
  );
  for (const field of [
    "id",
    "baselineRunId",
    "baselineSource",
    "promptPolicy",
    "budgets",
  ]) {
    const changed = structuredClone(manifest);
    changed.lkFollowup[field] = null;
    assert.throws(() => nativeExecutionBudgets(changed, "lk"));
  }
  assert.equal(nativeProviderProfile("lk").policy.maximumRequestsPerTask, 24);
  assert.equal(
    nativeProviderProfile("lk", { budgets: LK_FOLLOWUP_BUDGETS }).policy
      .maximumRequestsPerTask,
    48,
  );
});

test("guidance fixes read scope and behavioral coverage without revealing mutation source", () => {
  assert.equal(lkFollowupGuidance({}, "lk", "verify-01"), "");
  for (const id of [
    "verify-01",
    "verify-07",
    "verify-10",
    "verify-13",
    "verify-19",
    "verify-30",
  ]) {
    const guidance = lkFollowupGuidance(manifest, "lk", id);
    const prompt = nativeTaskPrompt(
      {
        prompt: "original task",
        sourcePaths: ["source.js"],
        expectedFiles: ["test.js"],
      },
      { baselineTests: [] },
      { id, stratum: "linux-cli", kind: "task" },
      { modelTurns: 40, followupGuidance: guidance },
    );
    assert.match(prompt, /not a read allowlist/);
    assert.match(prompt, /40 model turns/);
    assert.match(prompt, /readback/);
    assert.ok(
      !/skip-after-cursor-first-row|pending\.resolve|find:|replace:/u.test(
        prompt,
      ),
    );
  }
});

test("next LK guidance adds a source readback without changing historical prompts or budgets", () => {
  const historical = lkFollowupGuidance(manifest, "lk", "verify-10");
  assert.equal(
    lkFollowupGuidance(manifest, "lk", "verify-10", "first-run"),
    historical,
  );
  assert.doesNotMatch(historical, /Candidate readback before delivery/);

  const next = structuredClone(manifest);
  next.lkFollowup.promptPolicy = LK_CANDIDATE_PREFLIGHT_POLICY;
  assert.deepEqual(nativeExecutionBudgets(next, "lk"), LK_FOLLOWUP_BUDGETS);
  const ordinary = lkFollowupGuidance(next, "lk", "verify-10", "task");
  assert.ok(ordinary.startsWith(historical));
  assert.match(ordinary, /structured error field/);
  assert.match(ordinary, /explicit catalog or registry/);
  assert.match(ordinary, /assert a file or record exists/i);
  const firstRun = lkFollowupGuidance(next, "lk", "verify-10", "first-run");
  assert.ok(firstRun.startsWith(ordinary));
  assert.match(firstRun, /independent first run/);
  assert.doesNotMatch(
    firstRun,
    /failedMutation|find:|replace:|\bunlinkSync\b/u,
  );
  assert.doesNotMatch(ordinary, /immutable identity fields/);

  next.lkFollowup.promptPolicy = LK_FIXTURE_READBACK_POLICY;
  assert.deepEqual(nativeExecutionBudgets(next, "lk"), LK_FOLLOWUP_BUDGETS);
  const fixture = lkFollowupGuidance(next, "lk", "verify-10", "task");
  assert.ok(fixture.startsWith(ordinary));
  assert.match(fixture, /authoritative API/);
  assert.match(fixture, /immutable identity fields/);
  assert.doesNotMatch(fixture, /failedMutation|find:|replace:|\bstartedAt\b/u);
});

test("source-verified fixture guidance is opt-in and keeps the prior prompts", () => {
  const next = structuredClone(manifest);
  next.lkFollowup.id = next.cohort.id = LK_WIDER_CONTEXT_ID;
  next.lkFollowup.budgets = LK_EXTENDED_OUTPUT_BUDGETS;
  next.diagnosticExecution = { contextWindowTokens: 40960 };
  next.lkFollowup.promptPolicy = LK_SOURCE_FIXTURE_POLICY;
  assert.throws(() => nativeExecutionBudgets(next, "lk"), /prompt policy/);

  next.lkFollowup.id = next.cohort.id = LK_CONTEXT_65536_ID;
  next.diagnosticExecution.contextWindowTokens = 65536;
  assert.deepEqual(
    nativeExecutionBudgets(next, "lk"),
    LK_CONTEXT_65536_BUDGETS,
  );
  const sourceVerified = lkFollowupGuidance(next, "lk", "verify-12", "task");
  assert.match(sourceVerified, /declared option arity/);
  assert.match(sourceVerified, /option-owned empty and spaced values survive/);
  assert.match(sourceVerified, /map each public acceptance requirement/);
  const pricing = lkFollowupGuidance(next, "lk", "verify-03", "task");
  assert.match(pricing, /the rate for that exact generation/);
  assert.match(pricing, /explicit release rows, aliases, and normalized forms/);
  assert.match(
    lkFollowupGuidance(next, "lk", "verify-09", "task"),
    /public history-prefix builder/,
  );
  assert.match(
    lkFollowupGuidance(next, "lk", "verify-16", "task"),
    /actual source-verification decision/,
  );
  assert.match(
    lkFollowupGuidance(next, "lk", "verify-26", "task"),
    /unsupported-schema JSON fallback/,
  );
  const providerContext = structuredClone(next);
  providerContext.lkFollowup.id = providerContext.cohort.id =
    LK_PROVIDER_CONTEXT_ID;
  providerContext.diagnosticExecution = { contextPolicy: "provider" };
  assert.deepEqual(
    nativeExecutionBudgets(providerContext, "lk"),
    LK_PROVIDER_CONTEXT_BUDGETS,
  );
  assert.match(
    lkFollowupGuidance(providerContext, "lk", "verify-12", "task"),
    /declared option arity/,
  );
  assert.doesNotMatch(
    lkFollowupGuidance(next, "lk", "verify-13", "task"),
    /declared option arity/,
  );

  next.lkFollowup.promptPolicy = LK_PUBLIC_ASSERTION_POLICY;
  assert.doesNotMatch(
    lkFollowupGuidance(next, "lk", "verify-03", "task"),
    /the rate for that exact generation/,
  );
  assert.doesNotMatch(
    lkFollowupGuidance(next, "lk", "verify-12", "task"),
    /declared option arity/,
  );
});

test("delivery fixture guidance keeps the provider window and historical prompts", () => {
  const current = structuredClone(manifest);
  current.lkFollowup.id = current.cohort.id = LK_PROVIDER_CONTEXT_ID;
  current.lkFollowup.budgets = LK_EXTENDED_OUTPUT_BUDGETS;
  current.diagnosticExecution = { contextPolicy: "provider" };
  current.lkFollowup.promptPolicy = LK_SOURCE_FIXTURE_POLICY;

  const next = structuredClone(current);
  next.lkFollowup.promptPolicy = LK_DELIVERY_FIXTURE_POLICY;
  assert.deepEqual(
    nativeExecutionBudgets(next, "lk"),
    LK_PROVIDER_CONTEXT_BUDGETS,
  );
  for (const [id, assertion] of [
    ["verify-10", /explicit create path/],
    ["verify-28", /same serialized keys/],
    ["verify-29", /last trusted effective mode/],
    ["verify-33", /working single-attachment control/],
  ]) {
    const historical = lkFollowupGuidance(current, "lk", id, "first-run");
    const changed = lkFollowupGuidance(next, "lk", id, "first-run");
    assert.doesNotMatch(historical, assertion);
    assert.match(changed, assertion);
    assert.match(changed, /independent first run/);
  }

  next.lkFollowup.id = next.cohort.id = LK_CONTEXT_65536_ID;
  next.diagnosticExecution = { contextWindowTokens: 65536 };
  assert.throws(() => nativeExecutionBudgets(next, "lk"), /prompt policy/);
});

test("replay guidance targets observed coverage gaps without changing frozen prompts or provider context", () => {
  const historical = structuredClone(manifest);
  historical.lkFollowup.id = historical.cohort.id = LK_PROVIDER_CONTEXT_ID;
  historical.lkFollowup.budgets = LK_EXTENDED_OUTPUT_BUDGETS;
  historical.diagnosticExecution = { contextPolicy: "provider" };
  historical.lkFollowup.promptPolicy = LK_DELIVERY_FIXTURE_POLICY;
  const next = structuredClone(historical);
  next.lkFollowup.promptPolicy = LK_BEHAVIOR_REPLAY_POLICY;

  for (const [taskId, expectation] of [
    ["verify-03", /actual pricing result shape/],
    ["verify-04", /public usage aggregator/],
    ["verify-06", /real task decomposition/],
    ["verify-08", /alternate existing parent/],
    ["verify-09", /metadata of individual items/],
    ["verify-11", /same persisted question snapshot/],
    ["verify-25", /appears in the directory/],
    ["verify-28", /draftFields descriptors/],
    ["verify-30", /image inspection succeeds/],
    ["verify-33", /at least two attachments/],
    ["verify-35", /terminal bad-request condition/],
  ]) {
    assert.doesNotMatch(
      lkFollowupGuidance(historical, "lk", taskId, "task"),
      expectation,
    );
    assert.match(lkFollowupGuidance(next, "lk", taskId, "task"), expectation);
  }
  assert.deepEqual(
    nativeExecutionBudgets(next, "lk"),
    LK_PROVIDER_CONTEXT_BUDGETS,
  );
  assert.equal(lkPlanningContextWindow(next.lkFollowup.id), undefined);
});

test("v8 adds fixture acceptance and swapped-outcome checks only on opt-in", () => {
  const previous = structuredClone(manifest);
  previous.lkFollowup.id = previous.cohort.id = LK_PROVIDER_CONTEXT_ID;
  previous.lkFollowup.budgets = LK_EXTENDED_OUTPUT_BUDGETS;
  previous.diagnosticExecution = { contextPolicy: "provider" };
  previous.lkFollowup.promptPolicy = LK_BEHAVIOR_REPLAY_POLICY;
  const next = structuredClone(previous);
  next.lkFollowup.promptPolicy = LK_BEHAVIOR_CONTRAST_POLICY;
  assert.deepEqual(
    nativeExecutionBudgets(next, "lk"),
    LK_PROVIDER_CONTEXT_BUDGETS,
  );
  for (const kind of ["task", "first-run"]) {
    const oldPrompt = lkFollowupGuidance(previous, "lk", "verify-03", kind);
    const newPrompt = lkFollowupGuidance(next, "lk", "verify-03", kind);
    const added = newPrompt.match(/\nFor candidate tests,[^\n]+/u)?.[0];
    assert.match(added, /public API accepts the setup/u);
    assert.match(added, /outcomes swapped/u);
    assert.match(added, /same fallback returned for both/u);
    assert.equal(newPrompt.replace(added, ""), oldPrompt);
  }
});

test("opt-in LK assertions exercise each public operation and verify unknown fixture membership", () => {
  const next = structuredClone(manifest);
  next.lkFollowup.promptPolicy = LK_PUBLIC_ASSERTION_POLICY;
  assert.throws(() => nativeExecutionBudgets(next, "lk"), /prompt policy/);

  next.lkFollowup.id = LK_EXTENDED_OUTPUT_ID;
  next.cohort.id = LK_EXTENDED_OUTPUT_ID;
  next.lkFollowup.budgets = LK_EXTENDED_OUTPUT_BUDGETS;
  next.diagnosticExecution = { contextWindowTokens: 32768 };
  assert.deepEqual(
    nativeExecutionBudgets(next, "lk"),
    LK_EXTENDED_OUTPUT_BUDGETS,
  );
  const aligned = structuredClone(next);
  aligned.lkFollowup.id = aligned.cohort.id = LK_ALIGNED_OUTPUT_ID;
  assert.deepEqual(
    nativeExecutionBudgets(aligned, "lk"),
    LK_EXTENDED_OUTPUT_BUDGETS,
  );
  aligned.diagnosticExecution.contextWindowTokens = 65536;
  assert.throws(() => nativeExecutionBudgets(aligned, "lk"));
  const wider = structuredClone(next);
  wider.lkFollowup.id = wider.cohort.id = LK_WIDER_CONTEXT_ID;
  wider.diagnosticExecution.contextWindowTokens = 40960;
  assert.deepEqual(
    nativeExecutionBudgets(wider, "lk"),
    LK_WIDER_CONTEXT_BUDGETS,
  );
  assert.equal(
    nativeProviderProfile("lk", {
      budgets: nativeExecutionBudgets(wider, "lk"),
    }).policy.contextWindowTokens,
    40960,
  );
  wider.diagnosticExecution.contextWindowTokens = 32768;
  assert.throws(() => nativeExecutionBudgets(wider, "lk"));
  const larger = structuredClone(next);
  larger.lkFollowup.id = larger.cohort.id = LK_CONTEXT_65536_ID;
  larger.diagnosticExecution.contextWindowTokens = 65536;
  const largerBudgets = nativeExecutionBudgets(larger, "lk");
  assert.deepEqual(largerBudgets, LK_CONTEXT_65536_BUDGETS);
  assert.equal(
    nativeProviderProfile("lk", { budgets: largerBudgets }).policy
      .contextWindowTokens,
    65536,
  );
  larger.diagnosticExecution.contextWindowTokens = 40960;
  assert.throws(() => nativeExecutionBudgets(larger, "lk"));
  next.diagnosticExecution.contextWindowTokens = 40960;
  assert.throws(() => nativeExecutionBudgets(next, "lk"));
  next.diagnosticExecution.contextWindowTokens = 32768;
  const prompt = lkFollowupGuidance(next, "lk", "verify-03", "first-run");
  assert.match(
    prompt,
    /map each public acceptance requirement to the public operation and observable assertion/,
  );
  assert.match(prompt, /locate each call and assertion in the saved candidate/);
  assert.match(
    prompt,
    /calculate and assert the total of the assembled fixture/,
  );
  assert.match(
    prompt,
    /unknown key is absent under the catalog's actual lookup and normalization/,
  );
  assert.match(prompt, /authoritative API/);
  assert.match(prompt, /independent first run/);
  assert.doesNotMatch(
    prompt,
    /failedMutation|recover-same-question-from-other-session|find:|replace:/u,
  );

  next.lkFollowup.promptPolicy = LK_FIXTURE_READBACK_POLICY;
  assert.deepEqual(
    nativeExecutionBudgets(next, "lk"),
    LK_EXTENDED_OUTPUT_BUDGETS,
  );
  assert.doesNotMatch(
    lkFollowupGuidance(next, "lk", "verify-03", "first-run"),
    /map each public acceptance requirement/,
  );
});

test("independent acceptance binds the wider LK policy to its package manifest", () => {
  const next = structuredClone(manifest);
  next.lkFollowup.id = next.cohort.id = LK_WIDER_CONTEXT_ID;
  next.lkFollowup.budgets = LK_EXTENDED_OUTPUT_BUDGETS;
  next.diagnosticExecution = { contextWindowTokens: 40960 };
  const hash = (value) =>
    `sha256:${createHash("sha256").update(value).digest("hex")}`;
  const bytes = Buffer.from(JSON.stringify(next));
  const packages = {
    bytes,
    versions: next.versions,
    packageSetDigest: hash(bytes),
  };
  const budgets = nativeExecutionBudgets(next, "lk");
  const profile = nativeProviderProfile("lk", { budgets });
  const legacy = nativeProviderProfile("lk", {
    budgets: LK_EXTENDED_OUTPUT_BUDGETS,
  });
  const sourceSha = "b".repeat(40);
  const planDigest = hash("frozen plan");
  const delivery = (policy) => {
    const modelTransport = {
      provider: "lk",
      runtimeProvider: "custom",
      model: profile.model,
      endpoint: policy.endpoint,
      policyDigest: hash(JSON.stringify(policy)),
      defaultThinkingPreserved: true,
      formalSample: false,
    };
    const identity = {
      sourceSha,
      taskPlanDigest: planDigest,
      versions: packages.versions,
      packageSetDigest: packages.packageSetDigest,
      modelTransport,
    };
    return {
      executionSourceCommit: sourceSha,
      planDigest,
      cohortKind: profile.cohortKind,
      versions: packages.versions,
      packageSetDigest: packages.packageSetDigest,
      modelTransport,
      executionBudgets: budgets,
      executionIdentityDigest: hash(JSON.stringify(identity)),
    };
  };
  assert.doesNotThrow(() =>
    assertNativeProviderIdentity(
      delivery(profile.policy),
      "lk",
      sourceSha,
      packages,
    ),
  );
  assert.throws(
    () =>
      assertNativeProviderIdentity(
        delivery(legacy.policy),
        "lk",
        sourceSha,
        packages,
      ),
    /policyDigest/u,
  );
});

test("expanded LK round isolates every sample within the per-job deadline", () => {
  const plan = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../../docs/research/cli/verify01-plan-2026-10-13-volcengine/plan.json",
        import.meta.url,
      ),
    ),
  );
  const rows = ["win32", "linux", "darwin"].flatMap((platform) =>
    ["cli", "vscode", "jetbrains"].map((entry) => ({
      group: `${platform}-${entry}`,
      entry,
    })),
  );
  const cells = nativeProviderCells(rows, plan, undefined, "lk", {
    isolateAllSamples: true,
  });
  assert.equal(cells.length, 45);
  assert.equal(new Set(cells.map((cell) => cell.sample_ids)).size, 45);
  assert.ok(cells.every((cell) => cell.sample_count === 1));
  assert.equal(nativeProviderCells(rows, plan, undefined, "lk").length, 21);
});

test("real LK broker permits the expanded physical allowance and fences request 49", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-lk-budget48-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  let called = 0;
  const broker = await createLkDiagnosticBroker({
    outputDir: path.join(root, "broker"),
    key: "offline-fixture-key",
    allowedTaskIds: ["verify-33"],
    executionBudgets: LK_FOLLOWUP_BUDGETS,
    maximumRequestsPerTask: 48,
    requestImpl: async () => {
      called++;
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
            usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
          }),
        ),
      };
    },
  });
  try {
    broker.beginTask("verify-33");
    for (let n = 0; n < 49; n++) {
      const response = await fetch(broker.baseUrl + "/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + broker.childKey,
        },
        body: JSON.stringify({
          model: LK_BROKER.model,
          messages: [{ role: "user", content: "fixture" }],
          tools: [{ type: "function", function: { name: "read_file" } }],
        }),
      });
      await response.text();
      if (n < 48) assert.equal(response.status, 200);
      else assert.notEqual(response.status, 200);
    }
    assert.equal(called, 48);
    assert.equal(broker.taskStatus("verify-33").physicalRequestsStarted, 48);
  } finally {
    await broker.close();
  }
});
