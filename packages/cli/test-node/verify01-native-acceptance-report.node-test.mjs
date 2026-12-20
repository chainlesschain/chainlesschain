import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  assertInterruptedSubstituteRepair,
  collectNativeAcceptance,
  hasCompleteNativePass,
  loadAcceptanceProject,
  verifiedRepairOutcome,
} from "../scripts/verify01-native-acceptance-report.mjs";
import { outcomeDigest } from "../src/lib/eval/outcomes.js";
import { nativeMavenDnsEvidence } from "../scripts/verify01-native-task-checker.mjs";
import { nativeLkOutputEvidence } from "../scripts/verify01-lk-output-interruption.mjs";
import { lkDiagnosticPolicy } from "../scripts/verify01-lk-diagnostic-broker.mjs";
import { lkFollowupBudgets } from "../scripts/verify01-lk-followup.mjs";
import {
  loadNativePackageSet,
  nativeInstallFailure,
} from "../scripts/verify01-native-task-campaign.mjs";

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

test("third-round acceptance requires the selected profile and binds both predecessor receipts", (t) => {
  const f = fixture(t);
  f.summary.verifiedRepair = true;
  f.summary.repairRound = 3;
  f.row.verifiedRepair = {
    repairRound: 3,
    checkReceiptDigest: "second correction receipt",
    firstPassCheckReceiptDigest: "first pass receipt",
  };
  f.save();
  const options = { ...f.options, assisted: true, repairRound: 3 };
  const profile = (maximum) =>
    Buffer.from(
      JSON.stringify({ lkFollowup: { maxCandidateCorrections: maximum } }),
    );
  options.packages.bytes = profile(2);
  assert.throws(() => collectNativeAcceptance(options), /three-round profile/);
  options.packages.bytes = profile(3);
  const [row] = collectNativeAcceptance(options).samples;
  assert.equal(row.precedingCheckReceiptDigest, "second correction receipt");
  assert.equal(row.firstPassCheckReceiptDigest, "first pass receipt");
  assert.equal(row.outcome, "passed");
  assert.throws(
    () => collectNativeAcceptance({ ...options, repairRound: 2 }),
    /unexpected correction round/,
  );
});

test("the report command scores each of three corrections without changing the first-pass score", (t) => {
  const repository = fileURLToPath(new URL("../../../", import.meta.url));
  const packageFile =
    "docs/research/cli/verify01-package-sets/2026-12-19-lk-public192-errata23-v8-three-corrections.json";
  const packages = loadNativePackageSet(path.join(repository, packageFile));
  const revisionFile = JSON.parse(packages.bytes).cohort.projectSelection;
  const { plan, planDigest, revisionBinding } =
    loadAcceptanceProject(revisionFile);
  const sampleId = "verify-28";
  const attempts = Array.from({ length: 4 }, () => fixture(t, sampleId));
  const { source } = attempts[0].options;
  let firstReceipt;
  let priorReceipt;
  for (const [round, f] of attempts.entries()) {
    Object.assign(f.summary, {
      projectCommit: plan.commitSha,
      planDigest,
      projectRevision: revisionBinding,
      taskEdition: revisionBinding.taskEdition,
      specsDigest: revisionBinding.taskReviewDigest,
      versions: packages.versions,
      packageSetDigest: packages.packageSetDigest,
    });
    Object.assign(f.row, {
      versions: packages.versions,
      packageSetDigest: packages.packageSetDigest,
      sourceScopePassed: true,
    });
    if (round) {
      f.summary.verifiedRepair = true;
      if (round > 1) f.summary.repairRound = round;
      f.row.verifiedRepair = {
        checkReceiptDigest: priorReceipt,
        ...(round > 1
          ? { repairRound: round, firstPassCheckReceiptDigest: firstReceipt }
          : {}),
      };
    }
    const pass = round === 3;
    const failure = { stage: "candidate", code: "CANDIDATE_REGRESSION" };
    const bytes = JSON.stringify({
      taskId: sampleId,
      stage: "check",
      round,
      pass,
      ...(!pass ? { failure } : {}),
    });
    fs.writeFileSync(path.join(f.root, f.row.check.receiptPath), bytes);
    priorReceipt = "sha256:" + createHash("sha256").update(bytes).digest("hex");
    if (!round) firstReceipt = priorReceipt;
    Object.assign(f.row.check, {
      pass,
      receiptDigest: priorReceipt,
      ...(!pass ? { failure } : {}),
    });
    f.row.passed = f.row.candidateAcceptancePassed = pass;
    f.save();
  }
  const output = path.join(attempts[0].inputDir, "results");
  const result = spawnSync(
    process.execPath,
    [
      "packages/cli/scripts/verify01-native-acceptance-report.mjs",
      "--input-dir",
      attempts[0].root,
      "--source",
      source,
      "--project-revision-file",
      revisionFile,
      "--package-set-file",
      packageFile,
      "--sample-ids",
      sampleId,
      "--output-dir",
      output,
      "--repair-dir",
      attempts[1].root,
      "--repair-ids",
      sampleId,
      "--second-repair-dir",
      attempts[2].root,
      "--second-repair-ids",
      sampleId,
      "--third-repair-dir",
      attempts[3].root,
      "--third-repair-ids",
      sampleId,
    ],
    { cwd: repository, encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /After third correction: 1\/1/u);
  const report = JSON.parse(
    fs.readFileSync(path.join(output, "results.json"), "utf8"),
  );
  assert.equal(report.scoring.passed, 0);
  assert.equal(report.verifiedRepair.afterFirstCorrectionScoring.passed, 0);
  assert.equal(report.verifiedRepair.afterSecondCorrectionScoring.passed, 0);
  assert.equal(report.verifiedRepair.afterThirdCorrectionScoring.passed, 1);
  assert.deepEqual(report.verifiedRepair.thirdCorrected, [sampleId]);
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

test("full LK workflow requires explicit substitution and binds all 45 slots to their approved hosts", (t) => {
  const repository = fileURLToPath(new URL("../../../", import.meta.url));
  const packagesFile =
    "docs/research/cli/verify01-package-sets/2026-12-16-lk-candidate189-errata11-product-fixes.json";
  const packages = loadNativePackageSet(path.join(repository, packagesFile));
  const { bytes, versions, packageSetDigest } = packages;
  const revisionFile = JSON.parse(bytes).cohort.projectSelection;
  const project = loadAcceptanceProject(revisionFile);
  const { plan, revisionBinding, planDigest } = project;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-lk-full-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = "a".repeat(40);
  const input = path.join(root, "native-acceptance-artifacts");
  const finishedAt = "2026-12-16T00:00:00Z";
  const attempts = [
    input,
    path.join(root, "native-repair-artifacts"),
    path.join(root, "native-second-repair-artifacts"),
  ];
  function save(
    sample,
    outcome = "passed",
    round = 0,
    first,
    previous = first,
  ) {
    const [planned, entry] = sample.stratum.split("-");
    const platform =
      planned === "darwin"
        ? entry === "jetbrains"
          ? "win32"
          : "linux"
        : planned;
    const dir = path.join(attempts[round], sample.id);
    const passed = outcome === "passed";
    const external = outcome === "external";
    fs.mkdirSync(path.join(dir, sample.id), { recursive: true });
    const receipt = (stage) => {
      const result =
        stage === "check" && !passed
          ? {
              pass: false,
              failure: { stage: "candidate", code: "CANDIDATE_REGRESSION" },
            }
          : { pass: true };
      const data = JSON.stringify({
        taskId: sample.taskId,
        stage,
        round,
        ...result,
      });
      const receiptPath = stage + ".json";
      fs.writeFileSync(path.join(dir, receiptPath), data);
      return {
        ...result,
        receiptPath,
        receiptDigest:
          "sha256:" + createHash("sha256").update(data).digest("hex"),
      };
    };
    const row = {
      sampleId: sample.id,
      taskId: sample.taskId,
      packageSetDigest,
      versions,
      generationPassed: !external,
      candidateAcceptancePassed: passed,
      passed,
      ...(round
        ? {
            verifiedRepair: {
              sourceSummaryDigest: "sha256:" + "c".repeat(64),
              checkReceiptDigest: previous,
              firstPassCheckReceiptDigest: first,
            },
          }
        : {}),
      ...(external
        ? {
            host: {
              failureStage: "host_preparation",
              failureCode: "npm-network-read-timeout",
            },
          }
        : {
            sourceScopePassed: true,
            setup: receipt("setup"),
            check: receipt("check"),
          }),
      finishedAt,
    };
    const summary = {
      schema: "chainlesschain.verify01-native-task-acceptance/v1",
      ...(round ? { verifiedRepair: true, repairRound: round } : {}),
      executionSourceCommit: source,
      deliverySourceCommit: source,
      projectCommit: plan.commitSha,
      projectRevision: revisionBinding,
      planDigest,
      taskEdition: revisionBinding.taskEdition,
      specsDigest: revisionBinding.taskReviewDigest,
      versions,
      packageSetDigest,
      acceptanceHost: "linux-docker",
      selectionScope: "operator-subset",
      selectedSampleIds: [sample.id],
      ...(planned === "darwin" ? { plannedPlatform: planned } : {}),
      actualGenerationHost: { platform, entry },
      group: platform + "-" + entry,
      samples: [row],
      finishedAt,
    };
    fs.writeFileSync(path.join(dir, "summary.json"), JSON.stringify(summary));
    fs.writeFileSync(
      path.join(dir, sample.id, "result.json"),
      JSON.stringify(row),
    );
    return row.check?.receiptDigest;
  }
  for (const sample of plan.samples) save(sample);
  const workflow = fs.readFileSync(
    path.join(
      repository,
      ".github/workflows/verify01-native-task-campaign.yml",
    ),
    "utf8",
  );
  const step = workflow
    .split("- name: Aggregate all 45 samples")[1]
    .split("- uses: actions/upload-artifact")[0];
  const script = step
    .split("run: |")[1]
    .replace(/\$\{\{ github\.sha \}\}/gu, source);
  const run = (substitute, perfect = true, repairs = "", second = "") =>
    spawnSync("bash", ["-eo", "pipefail", "-c", script], {
      cwd: repository,
      encoding: "utf8",
      env: {
        ...process.env,
        RUNNER_TEMP: root.replaceAll("\\", "/"),
        GITHUB_STEP_SUMMARY: "",
        NATIVE_PACKAGE_SET_FILE: packagesFile,
        NATIVE_PROJECT_REVISION_FILE: revisionFile,
        GITHUB_RUN_ID: "777",
        GITHUB_RUN_ATTEMPT: "1",
        VERIFIED_REPAIR: "true",
        REPAIR_PLAN_RESULT: "success",
        REPAIR_IDS: repairs,
        SECOND_REPAIR: "true",
        SECOND_REPAIR_IDS: second,
        SECOND_PLAN_RESULT: "success",
        REQUIRE_PERFECT: String(perfect),
        SUBSTITUTE_MACOS: String(substitute),
      },
    });
  const result = run(true);
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  assert.match(
    step,
    /SUBSTITUTE_MACOS: \$\{\{ inputs\.substitute_macos && 'true' \|\| 'false' \}\}/u,
  );
  const reportFile = path.join(root, "native-acceptance-report/results.json");
  const report = JSON.parse(fs.readFileSync(reportFile));
  assert.ok(hasCompleteNativePass(report));
  assert.equal(
    report.samples.filter((row) => row.plannedPlatform === "darwin").length,
    15,
  );
  assert.notEqual(run(false).status, 0);
  assert.notEqual(run(true, false).status, 0);
  const target = path.join(input, "first-run-darwin-cli", "summary.json");
  const summary = JSON.parse(fs.readFileSync(target));
  summary.group = "win32-cli";
  summary.actualGenerationHost.platform = "win32";
  fs.writeFileSync(target, JSON.stringify(summary));
  assert.notEqual(run(true).status, 0);

  const cli = plan.samples.find((s) => s.id === "first-run-darwin-cli");
  const ide = plan.samples.find((s) => s.id === "first-run-darwin-jetbrains");
  const initial = save(cli, "failed");
  const rejected = save(cli, "failed", 1, initial);
  save(cli, "external", 2, initial, rejected);
  const pending = save(ide, "failed");
  const recovery = path.join(root, "tested-draft");
  fs.mkdirSync(path.join(recovery, "campaign"), { recursive: true });
  fs.writeFileSync(
    path.join(recovery, "run.json"),
    JSON.stringify({
      id: 777,
      run_attempt: 1,
      head_repository: { full_name: "longfa/chainlesschain" },
      head_sha: source,
      path: ".github/workflows/verify01-native-task-campaign.yml",
      event: "workflow_dispatch",
      status: "completed",
      conclusion: "failure",
    }),
  );
  const repairs = [cli.id, ide.id].join(",");
  const aggregate = (expected) => {
    const result = run(true, true, repairs, cli.id);
    assert.equal(result.status, expected, result.stderr);
    fs.copyFileSync(reportFile, path.join(recovery, "campaign/results.json"));
  };
  aggregate(2);
  const restore = (overrides = {}) =>
    assertInterruptedSubstituteRepair({
      directory: recovery,
      source,
      runId: "777",
      repository: "longfa/chainlesschain",
      project,
      packages,
      sampleId: cli.id,
      group: "linux-cli",
      round: 2,
      ...overrides,
    });
  const prior = path.join(recovery, "acceptance");
  fs.cpSync(path.join(attempts[1], cli.id), prior, { recursive: true });
  restore();
  for (const change of [
    { source: "b".repeat(40) },
    { group: "win32-cli" },
    { runId: "778" },
    { round: 1 },
    { round: 3 },
    { packages: { ...packages, packageSetDigest: "sha256:" + "b".repeat(64) } },
  ])
    assert.throws(() => restore(change));
  fs.appendFileSync(path.join(prior, "check.json"), " ");
  assert.throws(() => restore(), /receipt digest mismatch/);
  fs.cpSync(path.join(input, ide.id), prior, { recursive: true });
  const ideResume = { sampleId: ide.id, group: "win32-jetbrains", round: 1 };
  assert.throws(() => restore(ideResume));
  const gradle = path.join(recovery, "gradle");
  fs.mkdirSync(gradle);
  const log =
    "A problem occurred configuring root project\nCould not resolve all artifacts for configuration ':classpath'\n> Could not GET 'https://repo.maven.apache.org/maven2/kotlin.jar'. Received status code 429 from server: Too Many Requests";
  fs.writeFileSync(path.join(gradle, "last.log"), log);
  fs.writeFileSync(
    path.join(gradle, "bootstrap-result.json"),
    JSON.stringify({
      passed: false,
      error: "Gradle exited 1/null",
      configurationAttempts: [
        {
          retryable: true,
          code: 1,
          error: "Gradle exited 1/null",
          logFile: "last.log",
          logSha256: createHash("sha256").update(log).digest("hex"),
        },
      ],
    }),
  );
  restore(ideResume);
  fs.appendFileSync(path.join(gradle, "last.log"), " ");
  assert.throws(() => restore(ideResume));
  save(ide, "passed", 1, pending);
  save(cli, "passed", 2, initial, rejected);
  aggregate(0);
  assert.throws(() => restore(ideResume));
  const final = JSON.parse(fs.readFileSync(reportFile));
  assert.equal(final.scoring.passed, 43);
  assert.equal(final.verifiedRepair.afterFirstCorrectionScoring.passed, 44);
  assert.ok(hasCompleteNativePass(final));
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

test("JetBrains Maven DNS is external only with a replayable pre-model dependency failure", (t) => {
  const id = "first-run-darwin-jetbrains";
  const f = fixture(t, id);
  f.options.plan.samples[0].stratum = "darwin-jetbrains-volcengine";
  f.summary.group = "darwin-jetbrains";
  f.summary.actualGenerationHost = { platform: "darwin", entry: "jetbrains" };
  f.summary.planDigest = outcomeDigest(f.options.plan);
  delete f.row.setup;
  delete f.row.check;
  const exit = "native UI preparation exited 1/null";
  Object.assign(f.row, {
    generationPassed: false,
    candidateAcceptancePassed: false,
    passed: false,
    host: { passed: false, failure: exit, failureStage: "host_preparation" },
    brokerStatus: {
      passed: false,
      physicalRequestsStarted: 0,
      usageCompleteRequests: 0,
    },
    model: { failureCategory: "no-result-event", final: null },
  });
  // 49705549844 / delivery-16960191066. Gradle only printed the DNS
  // reason for Gson. The JUnit branch ended in the bare repository name.
  const dependency = (group, name, version) => {
    const url = `https://repo.maven.apache.org/maven2/${group.replaceAll(".", "/")}/${name}/${version}/${name}-${version}.pom`;
    return [
      `   > Could not resolve ${group}:${name}:${version}.`,
      "     Required by:",
      "         project :",
      `      > Could not resolve ${group}:${name}:${version}.`,
      `         > Could not get resource '${url}'.`,
      `            > Could not GET '${url}'.`,
      "               > repo.maven.apache.org",
    ].join("\r\n");
  };
  const cause = ": nodename nor servname provided, or not known";
  const log = [
    "> Task :compileUiTestJava FAILED",
    "",
    "FAILURE: Build failed with an exception.",
    "",
    "* What went wrong:",
    "Execution failed for task ':compileUiTestJava'.",
    "> Could not resolve all files for configuration ':uiTestCompileClasspath'.",
    dependency("org.junit.jupiter", "junit-jupiter", "5.10.2"),
    dependency("com.google.code.gson", "gson", "2.10.1") + cause,
    "",
    "* Try:",
    "BUILD FAILED in 5m 29s",
  ].join("\r\n");
  const delivery = path.join(f.inputDir, "delivery");
  fs.mkdirSync(path.join(delivery, id), { recursive: true });
  const write = (name, bytes) =>
    fs.writeFileSync(path.join(delivery, id, name), bytes);
  const cleanup = { confirmed: true, ownerExit: { code: 1, signal: null } };
  const prove = (row = f.row, entry = "jetbrains") =>
    nativeMavenDnsEvidence(delivery, row, entry);
  const code = "gradle-classpath-maven-dns";
  const typed = {
    ...f.row,
    host: {
      ...f.row.host,
      failureCode: code,
      failure: exit + ": Maven Central DNS lookup failed (see prepare.log)",
    },
  };
  write("model-stream.ndjson", "");
  write("prepare.log", log);
  assert.equal(prove(), undefined);
  for (const bad of [
    { ...cleanup, confirmed: false },
    { ...cleanup, ownerExit: { code: 1, signal: "SIGKILL" } },
    { ...cleanup, ownerExit: { code: 0, signal: null } },
    { ...cleanup, ownerExit: { code: 2, signal: null } },
  ]) {
    write("prepare.log.cleanup.json", JSON.stringify(bad));
    assert.equal(prove(), undefined);
  }
  write("prepare.log.cleanup.json", JSON.stringify(cleanup));
  for (const bad of [
    cause,
    log.replace(cause, ""),
    log.replace("repo.maven.apache.org", "example.org"),
    log.replace("junit-jupiter-5.10.2.pom", "another.pom"),
    log.replace("org\r\n", "org: certificate verification failed\r\n"),
    log + "\n> Could not GET 'https://example.org'. Received status code 404",
    log.replace("compileUiTestJava", "compileJava"),
    log + " ".repeat(512 * 1024),
  ]) {
    write("prepare.log", bad);
    assert.equal(prove(), undefined);
  }
  write("prepare.log", log);
  write("model-stream.ndjson", "{}\n");
  assert.equal(prove(), undefined);
  write("model-stream.ndjson", "");
  assert.equal(prove(f.row, "cli"), undefined);
  for (const bad of [
    { host: { ...f.row.host, failureStage: "task_execution" } },
    { host: { ...f.row.host, failure: "host_failed" } },
    { host: { ...f.row.host, failure: exit + cause } },
    { host: { ...f.row.host, cleanupUnconfirmed: true } },
    { brokerStatus: { ...f.row.brokerStatus, physicalRequestsStarted: 1 } },
    { brokerStatus: { ...f.row.brokerStatus, usageCompleteRequests: 1 } },
    { brokerStatus: { ...f.row.brokerStatus, errorCode: "host_failed" } },
    { model: { ...f.row.model, final: { type: "result" } } },
  ])
    assert.equal(prove({ ...f.row, ...bad }), undefined);
  // A typed message alone cannot change the denominator.
  f.row.host = typed.host;
  f.save();
  assert.equal(collectNativeAcceptance(f.options).scoring.pending, 1);
  assert.equal(prove().failureCode, code);
  f.row.host = {
    passed: false,
    failure: exit,
    failureStage: "host_preparation",
  };
  f.row.gradlePreparation = nativeMavenDnsEvidence(
    delivery,
    f.row,
    "jetbrains",
    f.root,
  );
  f.save();
  const report = collectNativeAcceptance(f.options);
  assert.deepEqual(report.scoring, {
    passed: 0,
    failed: 0,
    scored: 0,
    external: 1,
    pending: 0,
    rate: null,
  });
  const [sample] = report.samples;
  assert.equal(sample.generationFailure, code);
  assert.equal(sample.generationFailureStage, "host_preparation");
  assert.equal(sample.physicalRequestsStarted, 0);
  assert.equal(
    sample.gradlePreparation.logDigest,
    "sha256:" + createHash("sha256").update(log).digest("hex"),
  );
  fs.appendFileSync(path.join(f.root, id, "prepare.log"), "\n");
  assert.throws(
    () => collectNativeAcceptance(f.options),
    /invalid Gradle preparation evidence/,
  );

  // Only the final attempt can establish the cause of the interruption.
  write("prepare-retry.log.cleanup.json", JSON.stringify(cleanup));
  write("prepare-retry.log", "Compilation error");
  assert.equal(prove(), undefined);
  write("prepare-retry.log", log);
  assert.equal(prove(), undefined);
  typed.host.failure =
    "native UI preparation retry exited 1/null: Maven Central DNS lookup failed (see prepare-retry.log)";
  assert.equal(prove(typed).logFile, "prepare-retry.log");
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

// Reproduce the fifth response with complete usage from verify-13 without
// storing the actual workspace, model output or provider credentials.
function lkOutputFixture(t) {
  const f = fixture(t, "verify-13");
  const { row, summary, options } = f;
  options.packages = loadNativePackageSet(
    new URL(
      "../../../docs/research/cli/verify01-package-sets/2026-12-19-lk-public192-errata23-v8-three-corrections.json",
      import.meta.url,
    ),
  );
  const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
  const { versions, packageSetDigest, bytes } = options.packages;
  const manifest = JSON.parse(bytes);
  Object.assign(summary, {
    versions,
    packageSetDigest,
    actualGenerationHost: { entry: "cli", platform: "win32" },
  });
  const executionBudgets = lkFollowupBudgets(manifest, "lk");
  const policy = lkDiagnosticPolicy(executionBudgets);
  const code = "DIAGNOSTIC_LK_OUTPUT_LIMIT_EXCEEDED";
  const failure = "candidate unchanged from initial workspace: test.js";
  const final = {
    type: "result",
    subtype: "error",
    is_error: true,
    error: `custom API error: HTTP 403 — ${code}.`,
    failure: { stage: "provider_request", request_state: "response_received" },
  };
  delete row.check;
  Object.assign(row, {
    versions,
    packageSetDigest,
    passed: false,
    originalGenerationPassed: false,
    generationPassed: false,
    candidateAcceptancePassed: false,
    sourceScopePassed: true,
    unexpectedChanges: [],
    candidateDelivery: { passed: false, failure },
    failure: failure + "\n\nfalse !== true\n",
    generationAssessment: { recoveryVerified: true },
    host: { passed: false, failure: null },
    model: {
      final,
      failureCategory: "agent-error",
      identity: true,
      fileOnlyToolSurface: true,
      scoped: true,
      settled: true,
      preExecutionDenials: [],
    },
    brokerStatus: {
      passed: false,
      poisoned: code,
      errorCode: null,
      recoveredRequests: 0,
      physicalRequestsStarted: 5,
      usageCompleteRequests: 5,
    },
  });
  const { sampleId, taskId, host, model, brokerStatus } = row;
  const delivery = path.join(f.root, "delivery");
  const brokerDir = path.join(delivery, sampleId, "broker");
  fs.mkdirSync(brokerDir, { recursive: true });
  const broker = {
    poisoned: code,
    physicalRequestsStarted: 5,
    usageCompleteRequests: 5,
    tasks: [{ taskId, requests: 5, errorCode: null }],
  };
  const native = {
    sampleId,
    taskId,
    actualEntry: "cli",
    host,
    model,
    brokerStatus,
    broker,
    generationPassed: false,
    sourceScopePassed: true,
    install: { passed: true },
    configure: { passed: true },
  };
  const source = {
    group: summary.group,
    packageSetDigest: summary.packageSetDigest,
    entry: "cli",
    executionSourceCommit: summary.deliverySourceCommit,
    samples: [native],
    executionBudgets,
    modelTransport: {
      model: policy.model,
      provider: "lk",
      policyDigest: "sha256:" + hash(JSON.stringify(policy)),
    },
  };
  const original = {
    model: policy.model,
    messages: [{ role: "user", content: "private prompt" }],
    max_tokens: 10240,
  };
  const effective = { ...original, stream: false };
  const response = {
    model: policy.model,
    choices: [
      {
        index: 0,
        finish_reason: "tool_calls",
        message: {
          role: "assistant",
          tool_calls: [
            {
              type: "function",
              id: "one",
              function: { name: "read_file", arguments: "{}" },
            },
          ],
        },
      },
    ],
    usage: {
      prompt_tokens: 72728,
      completion_tokens: 10538,
      total_tokens: 83266,
      completion_tokens_details: { reasoning_tokens: 3677 },
    },
  };
  const dispatch = {
    taskId,
    startedAt: row.finishedAt,
    responseMode: "json",
    errorCode: null,
    usage: null,
  };
  const write = (file, value) =>
    fs.writeFileSync(path.join(brokerDir, file), JSON.stringify(value));
  function saveRequest(id, reply, editReceipt) {
    const bytes = JSON.stringify(reply);
    const receipt = {
      ...dispatch,
      id,
      errorCode: id === 5 ? code : null,
      usage: structuredClone(reply.usage),
      finish: reply.choices[0].finish_reason,
      response: {
        status: 200,
        sensitiveValueRedacted: false,
        originalBytes: Buffer.byteLength(bytes),
        storedBytes: Buffer.byteLength(bytes),
        originalSha256: hash(bytes),
        storedSha256: hash(bytes),
      },
    };
    editReceipt?.(receipt);
    write(`request-${id}.original.json`, original);
    write(`request-${id}.effective.json`, effective);
    write(`request-${id}.dispatch.json`, { ...dispatch, id });
    write(`request-${id}.receipt.json`, receipt);
    write(`response-${id}.json`, reply);
  }
  for (let id = 1; id < 5; id++) {
    saveRequest(id, {
      ...response,
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    });
  }
  const evidence = () =>
    nativeLkOutputEvidence(delivery, summary, row, manifest);
  function replay(editReceipt) {
    summary.sourceSummaryDigest = "sha256:" + hash(JSON.stringify(source));
    fs.writeFileSync(
      path.join(delivery, "summary.json"),
      JSON.stringify(source),
    );
    fs.writeFileSync(
      path.join(delivery, sampleId, "summary.json"),
      JSON.stringify(native),
    );
    fs.writeFileSync(
      path.join(delivery, sampleId, "model-stream.ndjson"),
      JSON.stringify(final),
    );
    write("summary.json", broker);
    write("policy.json", {
      ...policy,
      allowTextOnlyRequests: true,
      allowedTaskIds: [sampleId],
    });
    saveRequest(5, response, editReceipt);
    return evidence();
  }
  return {
    ...f,
    replay,
    evidence,
    brokerDir,
    response,
    original,
    effective,
    source,
  };
}

test("only a verified LK output interruption changes pending to external, with no scored attempt", (t) => {
  const f = lkOutputFixture(t);
  const proof = f.replay();
  f.save();
  const original = collectNativeAcceptance(f.options);
  assert.equal(original.scoring.pending, 1);
  assert.equal(original.samples[0].outcome, "unresolved");
  assert.equal(original.samples[0].lkOutputInterruption, undefined);
  assert.equal(
    proof.schema,
    "chainlesschain.verify01-lk-output-interruption/v1",
  );
  assert.equal(proof.requestId, 5);
  assert.equal(proof.effectiveMaxTokens, 10240);
  assert.equal(proof.outputTokens, 10538);
  assert.equal(proof.reasoningTokens, 3677);
  assert.equal(proof.excessTokens, 298);
  f.row.lkOutputInterruption = proof;
  f.save();
  const report = collectNativeAcceptance(f.options);
  const [sample] = report.samples;
  assert.deepEqual(report.scoring, {
    passed: 0,
    failed: 0,
    scored: 0,
    external: 1,
    pending: 0,
    rate: null,
  });
  assert.equal(sample.outcome, "external");
  assert.equal(sample.generationFailureStage, "provider_request");
  assert.equal(sample.physicalRequestsStarted, 5);
  assert.equal(sample.usageCompleteRequests, 5);
  assert.equal(sample.checkReceiptDigest, null);
  assert.deepEqual(sample.lkOutputInterruption, proof);
  assert.doesNotMatch(JSON.stringify(report), /private prompt/);
  delete f.row.lkOutputInterruption;
  f.save();
  assert.deepEqual(collectNativeAcceptance(f.options), original);
});

test("LK output replay honors the effective cap and sums separate reasoning only once", (t) => {
  const f = lkOutputFixture(t);
  f.response.usage.completion_tokens = 10538 - 3677;
  f.original.max_tokens = 16384;
  assert.equal(f.replay().excessTokens, 298);
  f.effective.max_tokens = 9000;
  assert.equal(f.replay(), undefined);
  f.original.max_tokens = 9000;
  assert.equal(f.replay().excessTokens, 1538);
  f.response.usage.total_tokens = 72728 + 9000;
  f.response.usage.completion_tokens = 9000;
  f.response.choices[0].finish_reason = "length";
  assert.equal(f.replay(), undefined);
  f.response.usage.total_tokens++;
  assert.equal(f.replay(), undefined);
});

test("LK output replay requires the original receipt, response, aggregate, and a sole terminal failure", (t) => {
  const f = lkOutputFixture(t);
  assert.ok(f.replay());
  for (const edit of [
    (r) => (r.response.originalSha256 = "0".repeat(64)),
    (r) => r.response.storedBytes++,
    (r) => (r.response.sensitiveValueRedacted = true),
    (r) => (r.response.status = 403),
    (r) => r.usage.total_tokens++,
    (r) => (r.errorCode = null),
    (r) => (r.retryOf = 4),
    (r) => (r.taskId = "verify-12"),
  ])
    assert.equal(f.replay(edit), undefined);
  for (const [object, key, value] of [
    [f.row.model, "preExecutionDenials", [{ id: "one" }]],
    [f.row.host, "failureCode", "permission-denied"],
    [f.row.host, "restartRequired", true],
    [f.row.host, "failureStage", "host_preparation"],
    [f.row.model.final, "error", "HTTP 403"],
    [f.row.model.final.failure, "request_state", "not_sent"],
    [f.row.brokerStatus, "recoveredRequests", 1],
    [f.row.brokerStatus, "usageCompleteRequests", 4],
    [f.source.samples[0].broker, "physicalRequestsStarted", 6],
    [f.source.modelTransport, "provider", "volcengine"],
    [f.response, "error", { code: 401 }],
    [f.row, "check", { pass: false }],
  ]) {
    const previous = object[key];
    object[key] = value;
    assert.equal(f.replay(), undefined, key);
    if (previous === undefined) delete object[key];
    else object[key] = previous;
  }
  assert.ok(f.replay());
  fs.appendFileSync(path.join(f.brokerDir, "response-5.json"), " ");
  assert.equal(f.evidence(), undefined);
  const earlier = path.join(f.brokerDir, "response-4.json");
  const earlierBytes = fs.readFileSync(earlier);
  f.replay();
  fs.appendFileSync(earlier, " ");
  assert.equal(f.evidence(), undefined);
  fs.writeFileSync(earlier, earlierBytes);
  assert.ok(f.evidence());
  f.replay();
  fs.writeFileSync(
    path.join(f.brokerDir, "../model-stream.ndjson"),
    JSON.stringify({ ...f.row.model.final, type: "error" }),
  );
  assert.equal(f.evidence(), undefined);
  f.replay();
  fs.writeFileSync(path.join(f.brokerDir, "request-6.dispatch.json"), "{}");
  assert.equal(f.evidence(), undefined);
});

test("acceptance refuses modified, unversioned or transplanted LK proofs", (t) => {
  const f = lkOutputFixture(t);
  const proof = f.replay();
  for (const edits of [
    { schema: undefined },
    { requestId: 4 },
    { excessTokens: 299 },
    { responseDigest: "sha256:" + "a".repeat(64) },
    { extra: "untrusted" },
  ]) {
    f.row.lkOutputInterruption = { ...proof, ...edits };
    f.save();
    assert.throws(
      () => collectNativeAcceptance(f.options),
      /invalid LK output/,
    );
  }
  f.row.lkOutputInterruption = proof;
  f.summary.sourceSummaryDigest = "sha256:" + "f".repeat(64);
  f.save();
  assert.throws(() => collectNativeAcceptance(f.options), /invalid LK output/);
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

test("neither correction can turn an interrupted or unclassified predecessor into a pass", () => {
  const sampleId = "verify-34";
  const draft = {
    sampleId,
    passed: false,
    outcome: "failed",
    checkReceiptDigest: "draft",
  };
  const repair = {
    ...draft,
    firstPassCheckReceiptDigest: "draft",
    checkReceiptDigest: "repair",
  };
  const pass = {
    sampleId,
    passed: true,
    outcome: "passed",
    firstPassCheckReceiptDigest: "draft",
  };
  const first = {
    total: 45,
    observed: 45,
    complete: true,
    passed: 44,
    samples: [
      draft,
      ...Array.from({ length: 44 }, (_, index) => ({
        sampleId: "other-" + index,
        passed: true,
        outcome: "passed",
      })),
    ],
  };
  const round = (row) => ({ complete: true, samples: [row] });
  const last = round({ ...pass, precedingCheckReceiptDigest: "repair" });
  for (const outcome of [
    "external",
    "unresolved",
    "pending",
    null,
    undefined,
  ]) {
    draft.outcome = outcome;
    assert.throws(
      () => verifiedRepairOutcome(first, round(pass)),
      /unexpected repair attempt/,
    );
    draft.outcome = "failed";
    assert.throws(
      () => verifiedRepairOutcome(first, round({ ...repair, outcome }), last),
      /unexpected second correction/,
    );
  }
  assert.throws(
    () =>
      verifiedRepairOutcome(
        first,
        round({
          ...repair,
          generationPassed: false,
          firstPassCheckReceiptDigest: undefined,
        }),
        last,
      ),
    /unexpected second correction/,
  );
  const verifiedRepair = verifiedRepairOutcome(first, round(repair), last);
  assert.ok(hasCompleteNativePass({ ...first, verifiedRepair }));
  const second = {
    ...repair,
    checkReceiptDigest: "second-repair",
    precedingCheckReceiptDigest: "repair",
  };
  const third = round({
    ...pass,
    precedingCheckReceiptDigest: "second-repair",
  });
  const three = verifiedRepairOutcome(
    first,
    round(repair),
    round(second),
    third,
  );
  assert.equal(three.firstPassPassed, 44);
  assert.equal(three.afterFirstCorrectionScoring.passed, 44);
  assert.equal(three.afterSecondCorrectionScoring.passed, 44);
  assert.equal(three.thirdCorrectionScoring.passed, 1);
  assert.equal(three.afterThirdCorrectionScoring.passed, 45);
  assert.equal(three.passedAfterRepair, 45);
  assert.ok(hasCompleteNativePass({ ...first, verifiedRepair: three }));
  assert.throws(
    () => verifiedRepairOutcome(first, round(repair), round(second), last),
    /third correction belongs to another draft/,
  );
  assert.throws(
    () => verifiedRepairOutcome(first, round(repair), undefined, third),
    /missing second correction report/,
  );
  for (const ineligible of [
    { ...second, passed: true, outcome: "passed" },
    { ...second, outcome: "external" },
    { ...second, outcome: "unresolved" },
    { ...second, correctionEligible: false },
  ])
    assert.throws(
      () =>
        verifiedRepairOutcome(first, round(repair), round(ineligible), third),
      /unexpected third correction/,
    );
});

test("a scored delivery failure with no independent rejection cannot seed a correction", (t) => {
  const f = fixture(t);
  Object.assign(f.row, {
    generationPassed: false,
    candidateAcceptancePassed: true,
    passed: false,
    host: { passed: true },
    brokerStatus: { passed: true },
    unexpectedChanges: ["extra.txt"],
  });
  f.save();
  const initial = collectNativeAcceptance(f.options);
  assert.equal(initial.scoring.failed, 1);
  const correction = {
    complete: true,
    samples: [
      {
        sampleId: f.row.sampleId,
        passed: true,
        outcome: "passed",
        firstPassCheckReceiptDigest: f.row.check.receiptDigest,
      },
    ],
  };
  assert.throws(
    () => verifiedRepairOutcome(initial, correction),
    /unexpected repair attempt/,
  );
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
