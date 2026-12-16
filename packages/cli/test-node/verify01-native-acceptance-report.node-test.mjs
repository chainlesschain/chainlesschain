import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import {
  collectNativeAcceptance,
  hasCompleteNativePass,
  verifiedRepairOutcome,
} from "../scripts/verify01-native-acceptance-report.mjs";
import { outcomeDigest } from "../src/lib/eval/outcomes.js";
import { nativeInstallFailure } from "../scripts/verify01-native-task-campaign.mjs";

function fixture(t, id = "verify-01") {
  const inputDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "cc-acceptance-report-"),
  );
  t.after(() => fs.rmSync(inputDir, { recursive: true, force: true }));
  const root = path.join(inputDir, "artifact"),
    source = "a".repeat(40);
  const packages = {
    versions: { cli: "0.166.167" },
    packageSetDigest: `sha256:${"b".repeat(64)}`,
  };
  const sample = {
    id,
    taskId: id,
    stratum:
      id === "verify-34" ? "darwin-cli-volcengine" : "win32-cli-volcengine",
  };
  const plan = { commitSha: "c".repeat(40), samples: [sample] };
  fs.mkdirSync(path.join(root, id), { recursive: true });
  fs.mkdirSync(path.join(root, "pack"));
  const stage = (name) => {
    const bytes = JSON.stringify({
      taskId: sample.id,
      stage: name,
      pass: true,
    });
    const receiptPath = `pack/${name}.json`;
    fs.writeFileSync(path.join(root, receiptPath), bytes);
    return {
      pass: true,
      receiptPath,
      receiptDigest:
        "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    };
  };
  const row = {
    sampleId: sample.id,
    taskId: sample.taskId,
    ...packages,
    generationPassed: true,
    candidateAcceptancePassed: true,
    passed: true,
    setup: stage("setup"),
    check: stage("check"),
    finishedAt: "2026-11-30T00:00:00Z",
  };
  const summary = {
    schema: "chainlesschain.verify01-native-task-acceptance/v1",
    executionSourceCommit: source,
    deliverySourceCommit: source,
    projectCommit: plan.commitSha,
    planDigest: outcomeDigest(plan),
    ...packages,
    acceptanceHost: "linux-docker",
    group: sample.stratum.replace(/-volcengine$/u, ""),
    selectedSampleIds: [sample.id],
    samples: [row],
    finishedAt: row.finishedAt,
  };
  const save = () => {
    fs.writeFileSync(path.join(root, "summary.json"), JSON.stringify(summary));
    fs.writeFileSync(path.join(root, id, "result.json"), JSON.stringify(row));
  };
  save();
  return {
    inputDir,
    root,
    row,
    summary,
    save,
    options: { inputDir, source, packages, plan },
  };
}

test("complete report binds samples, source, package identities and receipt bytes", (t) => {
  const f = fixture(t),
    report = collectNativeAcceptance(f.options);
  assert.equal(report.complete, true);
  assert.equal(report.passed, 1);
  assert.deepEqual(report.scoring, {
    passed: 1,
    failed: 0,
    scored: 1,
    external: 0,
    pending: 0,
    rate: 1,
  });
  assert.equal(report.total, 1);
  assert.equal(report.formalSample, false);
  assert.deepEqual(
    collectNativeAcceptance({ ...f.options, inputDir: f.root }),
    report,
  );
  fs.appendFileSync(path.join(f.root, "pack/check.json"), " ");
  assert.throws(
    () => collectNativeAcceptance(f.options),
    /receipt digest mismatch/,
  );
});

test("v8 measures first changed drafts and exhausted attempts separately from scoring", (t) => {
  const f = fixture(t);
  const policy = {
    kind: "policy-configured",
    policy: "native-delivery-recovery-v8",
  };
  const first = {
    kind: "first-verified-write",
    taskId: f.row.sampleId,
    requestsBeforeWrite: 3,
    physicalRequestsStarted: 3,
    files: [{ status: "changed", digest: "sha256:" + "a".repeat(64) }],
  };
  f.row.model = { recovery: [policy, first] };
  f.row.brokerStatus = {
    passed: true,
    physicalRequestsStarted: 6,
    usageCompleteRequests: 6,
  };
  f.row.candidateDelivery = { passed: true };
  f.save();
  const saved = collectNativeAcceptance(f.options);
  assert.equal(saved.scoring.rate, 1);
  assert.deepEqual(saved.deliveryObservations.requestsBeforeWrite, [3]);
  assert.equal(saved.deliveryObservations.unknownInitialBudget, 1);
  policy.requestBudget = {
    taskId: f.row.sampleId,
    remainingPhysicalRequests: 6,
    physicalRequestsStarted: 0,
  };
  f.row.model.recovery.push({
    kind: "physical-budget-exhausted",
    taskId: f.row.sampleId,
    physicalRequestsStarted: 6,
    remainingPhysicalRequests: 0,
    reason: "delivery-unverified",
  });
  first.taskId = "verify-02";
  f.row.passed =
    f.row.candidateAcceptancePassed =
    f.row.generationPassed =
      false;
  f.row.candidateDelivery = { passed: false };
  f.save();
  const exhausted = collectNativeAcceptance(f.options);
  assert.equal(exhausted.deliveryObservations.unknownInitialBudget, 0);
  assert.equal(
    exhausted.samples[0].deliveryObservation.initialRemainingPhysicalRequests,
    6,
  );
  assert.equal(exhausted.scoring.scored, 0);
  assert.equal(exhausted.scoring.pending, 1);
  assert.equal(exhausted.deliveryObservations.noDelivery, 1);
  assert.deepEqual(exhausted.deliveryObservations.requestsBeforeWrite, []);
  assert.equal(
    exhausted.samples[0].generationFailureStage,
    "diagnostic_budget",
  );
  assert.equal(
    exhausted.samples[0].generationFailure,
    "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED",
  );
});

test("an acceptance-only recheck binds the original delivery and updated checker commits", (t) => {
  const fixtureResult = fixture(t, "verify-34");
  const deliverySource = fixtureResult.options.source;
  const checkerSource = "d".repeat(40);
  fixtureResult.summary.executionSourceCommit = checkerSource;
  fixtureResult.save();
  const options = { ...fixtureResult.options, source: checkerSource };
  assert.throws(
    () => collectNativeAcceptance(options),
    /another delivery source/,
  );
  const report = collectNativeAcceptance({ ...options, deliverySource });
  assert.equal(report.source, checkerSource);
  assert.equal(report.deliverySource, deliverySource);
  assert.equal(report.scoring.passed, 1);
  assert.throws(() =>
    collectNativeAcceptance({
      ...options,
      source: deliverySource,
      deliverySource,
    }),
  );
});

test("missing evidence remains planned and outside the scored denominator", (t) => {
  const f = fixture(t);
  fs.renameSync(
    path.join(f.root, "summary.json"),
    path.join(f.root, "summary.missing"),
  );
  const missing = collectNativeAcceptance(f.options);
  assert.equal(missing.total, 1);
  assert.equal(missing.passed, 0);
  assert.equal(missing.scoring.rate, null);
  assert.equal(missing.scoring.pending, 1);
  assert.equal(missing.status, "INSUFFICIENT_EVIDENCE");
  assert.deepEqual(missing.missing, ["verify-01"]);
  f.row.generationPassed = false;
  f.save();
  assert.throws(() => collectNativeAcceptance(f.options));
});

test("scoring separates an attributable runbook rejection, an interrupted probe and inconclusive semantics", (t) => {
  const f = fixture(t, "verify-34");
  Object.assign(f.row, {
    passed: false,
    candidateAcceptancePassed: false,
    sourceScopePassed: true,
  });
  for (const [stage, code, outcome, score] of [
    ["document", "RUNBOOK_REQUIREMENTS_MISSING", "document_rejected", "failed"],
    ["infrastructure", "RUNBOOK_CHECKER_INTERRUPTED", "external", "external"],
    [
      "document_review",
      "RUNBOOK_INTERPRETATION_UNRESOLVED",
      "requires_review",
      "unresolved",
    ],
    ["checker", "RUNBOOK_SCRIPT_CONTRACT_CHANGED", "unresolved", "unresolved"],
  ]) {
    const failure = { stage, code, outcome };
    const bytes = JSON.stringify({
      taskId: "verify-34",
      stage: "check",
      pass: false,
      failure,
    });
    fs.writeFileSync(path.join(f.root, f.row.check.receiptPath), bytes);
    Object.assign(f.row.check, {
      pass: false,
      failure,
      receiptDigest:
        "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    });
    f.save();
    const report = collectNativeAcceptance(f.options);
    assert.equal(report.samples[0].outcome, score);
    assert.equal(report.scoring.scored, score === "failed" ? 1 : 0);
  }
});

test("edition reports require the matching independent review specification", (t) => {
  const f = fixture(t);
  const revisionBinding = {
    taskEdition: "native-maintenance-36plus9/v2",
    taskReviewDigest: `sha256:${"e".repeat(64)}`,
  };
  f.summary.projectRevision = revisionBinding;
  f.summary.taskEdition = revisionBinding.taskEdition;
  const options = { ...f.options, revisionBinding };
  f.save();
  assert.throws(() => collectNativeAcceptance(options));
  f.summary.specsDigest = revisionBinding.taskReviewDigest;
  f.save();
  assert.equal(
    collectNativeAcceptance(options).specsDigest,
    revisionBinding.taskReviewDigest,
  );
});

test("an exhausted model budget scores a bound draft rejected in candidate execution", (t) => {
  const f = fixture(t, "verify-06");
  const file = "packages/cli/__tests__/verify-followup-06.test.js";
  const digest = `sha256:${"a".repeat(64)}`;
  const failure = {
    stage: "candidate",
    code: "CANDIDATE_REGRESSION",
    outcome: "non_assertion_failure",
  };
  Object.assign(f.row, {
    generationPassed: false,
    candidateAcceptancePassed: false,
    passed: false,
    sourceScopePassed: true,
    brokerStatus: { passed: true },
    host: {
      failureStage: "task_execution",
      failureCode: "budget-exhausted-without-checkpoint",
      candidateCheckpoint: { files: [{ file, digest, bytes: 2195 }] },
    },
    candidateDelivery: {
      passed: true,
      files: [{ file, candidateDigest: digest, bytes: 2195 }],
    },
  });
  function score(executions) {
    const receipt = JSON.stringify({
      taskId: f.row.taskId,
      stage: "check",
      pass: false,
      failure,
      executions,
    });
    fs.writeFileSync(path.join(f.root, f.row.check.receiptPath), receipt);
    Object.assign(f.row.check, {
      pass: false,
      failure,
      receiptDigest:
        "sha256:" + createHash("sha256").update(receipt).digest("hex"),
    });
    f.save();
    return collectNativeAcceptance(f.options).samples[0].outcome;
  }
  const execution = (name) => ({
    setup: false,
    exitCode: 1,
    stdout: JSON.stringify({ testResults: [{ name, status: "failed" }] }),
  });
  const rejected = [execution(`/workspace/${file}`)];
  assert.equal(score(rejected), "failed");
  assert.equal(score([]), "unresolved");
  assert.equal(score([execution("/workspace/baseline.test.js")]), "unresolved");
  f.row.host.candidateCheckpoint.files[0].digest = `sha256:${"b".repeat(64)}`;
  assert.equal(score(rejected), "unresolved");
  f.row.host.failureCode = "gradle-classpath-http-429";
  f.row.host.failureStage = "host_preparation";
  assert.equal(score(rejected), "external");
});

test("an explicit macOS substitute binds the original task and actual host", (t) => {
  const f = fixture(t);
  f.options.plan.samples[0].stratum = "darwin-cli-volcengine";
  f.options.sampleIds = [f.row.sampleId];
  f.summary.planDigest = outcomeDigest(f.options.plan);
  f.summary.selectionScope = "operator-subset";
  f.summary.plannedPlatform = "darwin";
  f.summary.actualGenerationHost = { platform: "win32", entry: "cli" };
  f.save();
  assert.equal(
    collectNativeAcceptance(f.options).samples[0].group,
    "win32-cli",
  );
  assert.throws(() =>
    collectNativeAcceptance({ ...f.options, sampleIds: undefined }),
  );
  f.summary.actualGenerationHost.platform = "linux";
  f.save();
  assert.throws(() => collectNativeAcceptance(f.options));
});

test("pre-model host failure survives an empty model trace in the report", (t) => {
  const f = fixture(t);
  Object.assign(f.row, {
    generationPassed: false,
    candidateAcceptancePassed: false,
    passed: false,
    host: {
      passed: false,
      failureCode: "gradle-classpath-http-429",
      failureStage: "host_preparation",
    },
    model: { failureCategory: "no-result-event" },
  });
  f.save();
  const [sample] = collectNativeAcceptance(f.options).samples;
  assert.equal(sample.passed, false);
  assert.equal(sample.outcome, "external");
  assert.equal(sample.generationFailure, "gradle-classpath-http-429");
  assert.equal(sample.generationFailureStage, "host_preparation");

  delete f.row.host.failureCode;
  delete f.row.host.failureStage;
  f.save();
  const [olderSample] = collectNativeAcceptance(f.options).samples;
  assert.equal(olderSample.generationFailure, "no-result-event");
  assert.equal(olderSample.outcome, "unresolved");
  assert.equal(olderSample.generationFailureStage, undefined);
});

test("provider request timeout keeps the broker error and recorded stage", (t) => {
  const f = fixture(t);
  Object.assign(f.row, {
    generationPassed: false,
    candidateAcceptancePassed: false,
    passed: false,
    model: {
      failureCategory: "agent-error",
      final: { failure: { stage: "provider_request" } },
    },
    brokerStatus: { poisoned: "DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN" },
  });
  f.save();
  const [sample] = collectNativeAcceptance(f.options).samples;
  assert.equal(sample.generationFailure, "DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN");
  assert.equal(sample.generationFailureStage, "provider_request");
  assert.equal(sample.outcome, "external");
  f.row.brokerStatus = {
    poisoned: "DIAGNOSTIC_NON_200_NO_RETRY",
    failedHttpStatus: 402,
  };
  f.save();
  assert.equal(collectNativeAcceptance(f.options).scoring.external, 1);
  f.row.brokerStatus.failedHttpStatus = 400;
  f.save();
  assert.equal(collectNativeAcceptance(f.options).scoring.pending, 1);

  delete f.row.brokerStatus;
  f.save();
  const [olderSample] = collectNativeAcceptance(f.options).samples;
  assert.equal(olderSample.generationFailure, "agent-error");
  assert.equal(olderSample.generationFailureStage, "provider_request");
});

test("registry tarball 404 during install is external, an unrecognized install error remains pending", (t) => {
  const f = fixture(t, "verify-32");
  const url = "https://registry.npmjs.org/netmask/-/netmask-2.1.3.tgz";
  const stderr = `npm error code E404\nnpm error 404 Not Found - GET ${url} - Not found\n`;
  Object.assign(f.row, {
    host: nativeInstallFailure(stderr),
    generationPassed: false,
    passed: false,
    candidateAcceptancePassed: false,
  });
  f.save();
  const [sample] = collectNativeAcceptance(f.options).samples;
  assert.equal(sample.generationFailureStage, "host_preparation");
  assert.equal(sample.installFailure, `npm E404 GET ${url}`);
  assert.equal(sample.outcome, "external");
  f.row.host = nativeInstallFailure(
    "npm error code ETIMEDOUT\nnpm error network read ETIMEDOUT\n",
  );
  f.save();
  const timeout = collectNativeAcceptance(f.options);
  assert.equal(
    timeout.samples[0].generationFailure,
    "npm-network-read-timeout",
  );
  assert.equal(timeout.scoring.external, 1);
  assert.equal(timeout.scoring.scored, 0);
  f.row.host = nativeInstallFailure(
    stderr.replace("registry.npmjs.org", "example.com"),
  );
  f.save();
  assert.equal(
    collectNativeAcceptance(f.options).samples[0].outcome,
    "unresolved",
  );
});

test("local allowance refusal preserves completed usage and stays pending", (t) => {
  const f = fixture(t, "verify-19");
  Object.assign(f.row, {
    passed: false,
    generationPassed: false,
    host: { passed: false },
    brokerStatus: {
      passed: false,
      poisoned: null,
      physicalRequestsStarted: 72,
      usageCompleteRequests: 72,
      errorCode: "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED",
    },
    model: {
      failureCategory: "agent-error",
      final: { failure: { stage: "provider_request" } },
    },
  });
  f.save();
  const [sample] = collectNativeAcceptance(f.options).samples;
  assert.equal(sample.generationFailureStage, "diagnostic_budget");
  assert.equal(sample.physicalRequestsStarted, 72);
  assert.equal(sample.usageCompleteRequests, 72);
  assert.equal(sample.generationFailure, f.row.brokerStatus.errorCode);
  assert.equal(sample.outcome, "unresolved");
  f.row.host.failureStage = "task_execution";
  f.row.host.failureCode = "budget-exhausted-without-checkpoint";
  f.save();
  const [wrapped] = collectNativeAcceptance(f.options).samples;
  assert.equal(wrapped.generationFailureStage, "diagnostic_budget");
  assert.equal(wrapped.generationFailure, f.row.brokerStatus.errorCode);
});

test("a poisoned LK stream is external when the IDE wraps provider failure as task execution", (t) => {
  const f = fixture(t, "verify-21");
  const code = "DIAGNOSTIC_LK_INCOMPLETE_STREAM";
  f.options.plan.samples[0].stratum = "win32-jetbrains-volcengine";
  f.summary.group = "win32-jetbrains";
  f.summary.planDigest = outcomeDigest(f.options.plan);
  delete f.row.check;
  delete f.row.setup;
  Object.assign(f.row, {
    generationPassed: false,
    candidateAcceptancePassed: false,
    passed: false,
    host: {
      passed: false,
      restartRequired: true,
      failureStage: "task_execution",
    },
    model: {
      failureCategory: "agent-error",
      final: {
        type: "result",
        subtype: "error",
        is_error: true,
        error: "custom API error: HTTP 403 — DIAGNOSTIC_LK_INCOMPLETE_STREAM.",
        failure: {
          stage: "provider_request",
          request_state: "response_received",
        },
      },
    },
    brokerStatus: {
      physicalRequestsStarted: 26,
      usageCompleteRequests: 25,
      passed: false,
      poisoned: code,
      errorCode: null,
      recoveredRequests: 0,
    },
    candidateDelivery: { passed: false },
  });
  const collect = () => {
    f.save();
    return collectNativeAcceptance(f.options);
  };
  const report = collect(),
    [sample] = report.samples;
  assert.equal(sample.generationFailureStage, "provider_request");
  assert.equal(sample.generationFailure, code);
  assert.equal(sample.outcome, "external");
  assert.equal(sample.candidateAcceptancePassed, false);
  assert.equal(sample.checkReceiptDigest, null);
  assert.equal(report.scoring.scored, 0);
  assert.equal(report.scoring.external, 1);
  assert.equal(report.scoring.rate, null);
  assert.equal(f.row.brokerStatus.usageCompleteRequests, 25);
  f.row.brokerStatus.poisoned = "DIAGNOSTIC_LK_PROVIDER_ERROR";
  f.row.model.final.error =
    "custom API error: HTTP 403 — DIAGNOSTIC_LK_PROVIDER_ERROR.";
  const upstream = collect();
  assert.equal(upstream.samples[0].generationFailureStage, "provider_request");
  assert.equal(
    upstream.samples[0].generationFailure,
    f.row.brokerStatus.poisoned,
  );
  assert.equal(upstream.scoring.scored, 0);
  assert.equal(upstream.scoring.external, 1);
  f.row.host.failureStage = "host_preparation";
  f.row.host.failureCode = "gradle-bootstrap-failed";
  const [preparation] = collect().samples;
  assert.equal(preparation.generationFailureStage, "host_preparation");
  assert.equal(preparation.outcome, "unresolved");
  f.row.host.failureStage = "task_execution";
  delete f.row.host.failureCode;
  f.row.model.final.failure.stage = "tool_execution";
  assert.equal(collect().samples[0].outcome, "unresolved");
  f.row.model.final.failure.stage = "provider_request";
  f.row.brokerStatus.usageCompleteRequests = 26;
  assert.equal(collect().samples[0].outcome, "unresolved");
  f.row.brokerStatus = {
    passed: false,
    poisoned: "DIAGNOSTIC_NON_200_NO_RETRY",
    failedHttpStatus: 403,
  };
  const [ordinary] = collect().samples;
  assert.equal(ordinary.generationFailureStage, "task_execution");
  assert.equal(ordinary.outcome, "unresolved");
  delete f.row.brokerStatus;
  assert.equal(collect().samples[0].outcome, "unresolved");
});

test("a blocked correction preserves the scored first round and a retry scores the slot once", () => {
  const prior = {
    sampleId: "original",
    passed: false,
    outcome: "failed",
    checkReceiptDigest: "receipt",
  };
  const first = {
    total: 2,
    passed: 1,
    samples: [prior, { sampleId: "other", passed: true, outcome: "passed" }],
  };
  const repair = {
    sampleId: prior.sampleId,
    generationPassed: false,
    passed: false,
    outcome: "external",
  };
  const interrupted = verifiedRepairOutcome(first, {
    complete: true,
    samples: [repair],
  });
  assert.deepEqual(interrupted.afterFirstCorrectionScoring, {
    passed: 1,
    failed: 1,
    scored: 2,
    external: 0,
    pending: 0,
    rate: 0.5,
  });
  assert.equal(interrupted.firstCorrectionScoring.rate, null);
  assert.equal(interrupted.firstCorrectionScoring.external, 1);
  assert.equal(first.samples[0].outcome, "failed");
  Object.assign(repair, {
    generationPassed: true,
    passed: true,
    outcome: "passed",
    firstPassCheckReceiptDigest: "receipt",
  });
  const resumed = verifiedRepairOutcome(first, {
    complete: true,
    samples: [repair],
  });
  assert.equal(resumed.afterFirstCorrectionScoring.scored, 2);
  assert.equal(resumed.afterFirstCorrectionScoring.passed, 2);
});

test("substituted identities, unexpected samples and duplicates are rejected", (t) => {
  const f = fixture(t);
  f.summary.deliverySourceCommit = "d".repeat(40);
  f.save();
  assert.throws(() => collectNativeAcceptance(f.options));
  f.summary.deliverySourceCommit = f.options.source;
  f.save();
  assert.throws(() =>
    collectNativeAcceptance({
      ...f.options,
      revisionBinding: { schema: "other" },
    }),
  );
  fs.cpSync(f.root, path.join(f.inputDir, "duplicate"), { recursive: true });
  assert.throws(
    () => collectNativeAcceptance(f.options),
    /duplicate acceptance sample/,
  );
});

test("a complete candidate requires all 45 scored passes after attributable corrections", () => {
  const passing = {
    passed: 45,
    scored: 45,
    failed: 0,
    external: 0,
    pending: 0,
  };
  const first = { complete: true, total: 45, observed: 45, scoring: passing };
  assert.equal(hasCompleteNativePass(first), true);
  assert.equal(
    hasCompleteNativePass({ ...first, total: 44, observed: 44 }),
    false,
  );
  assert.equal(hasCompleteNativePass({ ...first, complete: false }), false);
  assert.equal(
    hasCompleteNativePass({
      ...first,
      scoring: { ...passing, passed: 44, scored: 44, external: 1 },
    }),
    false,
  );
  const corrected = {
    ...first,
    scoring: { ...passing, passed: 43, failed: 2 },
    verifiedRepair: {
      repairsComplete: true,
      afterFirstCorrectionScoring: { ...passing, passed: 44, failed: 1 },
      afterSecondCorrectionScoring: passing,
    },
  };
  assert.equal(hasCompleteNativePass(corrected), true);
  assert.equal(
    hasCompleteNativePass({
      ...corrected,
      verifiedRepair: { ...corrected.verifiedRepair, repairsComplete: false },
    }),
    false,
  );
});
