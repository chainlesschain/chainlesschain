/** Provider-independent, digest-checked acceptance aggregation; no model calls. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  artifactFile,
  nativeMavenDnsEvidence,
} from "./verify01-native-task-checker.mjs";
import { loadNativePackageSet } from "./verify01-native-task-campaign.mjs";
import { verifiedLkOutputEvidence } from "./verify01-lk-output-interruption.mjs";
import { DIAGNOSTIC } from "./verify01-volcengine-task-diagnostic.mjs";
import {
  assertNativeTaskEditionPair,
  loadNativeProjectRevision,
} from "./verify01-project-revision.mjs";
import { nativeProviderCells } from "./verify01-native-round-matrix.mjs";
import {
  assertNativeMacosSubstitutePackageSet,
  assertNativePrereleaseProject,
} from "./verify01-native-provider-profile.mjs";
import { prereleasePackageBinding } from "./verify01-prerelease-package-set.mjs";
import {
  isDistributionNetworkFailure,
  isGradlePreparationRateLimit,
} from "../../../scripts/lib/verify01-gradle-bootstrap.mjs";
import { outcomeDigest } from "../src/lib/eval/outcomes.js";
import { NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY } from "../src/lib/native-delivery-recovery.js";
import {
  canContinueRejectedDraft,
  readAcceptanceReceipt,
  repairableCandidate,
} from "./verify01-native-verified-repair.mjs";

const digest = (bytes) =>
  "sha256:" + createHash("sha256").update(bytes).digest("hex");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const INSTALL_INTERRUPTION_CODES = new Set([
  "npm-tarball-http-404",
  "npm-network-read-timeout",
]);

function assertThirdCorrectionProfile(packages) {
  const manifest = JSON.parse(packages.bytes?.toString("utf8") ?? "{}");
  assert.equal(
    manifest.lkFollowup?.maxCandidateCorrections,
    3,
    "third correction requires a three-round profile",
  );
}

function isExternalProviderFailure(broker) {
  if (!broker) return false;
  if (
    [
      "DIAGNOSTIC_LK_INCOMPLETE_STREAM",
      "DIAGNOSTIC_LK_PROVIDER_ERROR",
    ].includes(broker.poisoned)
  )
    return (
      broker.passed === false &&
      Number.isSafeInteger(broker.usageCompleteRequests) &&
      broker.usageCompleteRequests >= 0 &&
      Number.isSafeInteger(broker.physicalRequestsStarted) &&
      broker.usageCompleteRequests < broker.physicalRequestsStarted
    );
  const code = broker.poisoned ?? broker.errorCode;
  const http = broker.failedHttpStatus;
  return (
    code === "DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN" ||
    [402, 408, 429].includes(http) ||
    (http >= 500 && http <= 599)
  );
}

function roundOutcome(row, stage, providerInterrupted, rejectedDraft) {
  if (row.passed) return "passed";
  if (
    [row.setup, row.check].some(
      (phase) =>
        phase?.failure?.code === "RUNBOOK_CHECKER_INTERRUPTED" &&
        phase.failure.stage === "infrastructure",
    )
  )
    return "external";
  if (
    (stage === "host_preparation" &&
      (row.gradlePreparation ||
        row.host.failureCode === "gradle-classpath-http-429" ||
        INSTALL_INTERRUPTION_CODES.has(row.host.failureCode))) ||
    (stage === "provider_request" && providerInterrupted)
  )
    return "external";
  if (rejectedDraft) return "failed";
  if (
    row.host?.passed &&
    row.brokerStatus?.passed &&
    (row.candidateDelivery?.passed === false || row.unexpectedChanges?.length)
  )
    return "failed";
  return "unresolved";
}

function scoreRound(samples) {
  const count = (outcome) =>
    samples.filter((s) => s.outcome === outcome).length;
  const passed = count("passed"),
    failed = count("failed");
  const scored = passed + failed,
    external = count("external");
  return {
    passed,
    failed,
    scored,
    external,
    pending: samples.length - scored - external,
    rate: scored ? passed / scored : null,
  };
}

// These observations never authorize a correction or override an independent
// verdict. In particular, a missing delivery receipt is not evidence of no write.
function deliveryObservation(row) {
  const events = row.model?.recovery;
  if (!Array.isArray(events)) return null;
  const policy = events.find(
    (event) =>
      event.kind === "policy-configured" &&
      event.policy === NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY,
  );
  if (!policy) return null;
  const requests = row.brokerStatus?.physicalRequestsStarted;
  const matches = (event) =>
    event.taskId === row.sampleId &&
    Number.isSafeInteger(requests) &&
    Number.isSafeInteger(event.physicalRequestsStarted) &&
    event.physicalRequestsStarted >= 0 &&
    event.physicalRequestsStarted <= requests;
  const first = events.find(
    (event) =>
      event.kind === "first-verified-write" &&
      matches(event) &&
      event.requestsBeforeWrite === event.physicalRequestsStarted &&
      event.files?.some(
        (file) =>
          file.status === "changed" &&
          /^sha256:[a-f0-9]{64}$/u.test(file.digest),
      ),
  );
  const exhausted = events.find(
    (event) =>
      event.kind === "physical-budget-exhausted" &&
      matches(event) &&
      event.physicalRequestsStarted === requests &&
      event.remainingPhysicalRequests === 0,
  );
  return {
    initialRemainingPhysicalRequests:
      policy.requestBudget &&
      matches(policy.requestBudget) &&
      Number.isSafeInteger(policy.requestBudget.remainingPhysicalRequests) &&
      policy.requestBudget.remainingPhysicalRequests >= 0
        ? policy.requestBudget.remainingPhysicalRequests
        : null,
    requestsBeforeWrite: first?.requestsBeforeWrite ?? null,
    delivered: row.candidateDelivery?.passed ?? null,
    exhaustionReason: exhausted?.reason ?? null,
  };
}

// Rebuild the approved 45-cell matrix from the bound project, never from
// host declarations in the acceptance artifacts.
export function substitutedCampaignCells(packages, plan, revisionBinding) {
  const manifest = JSON.parse(packages.bytes);
  const candidate = prereleasePackageBinding(manifest);
  assert.ok(
    candidate && manifest.lkFollowup && manifest.cohort?.provider === "lk",
  );
  assert.equal(plan.samples.length, 45);
  const project = {
    provider: "lk",
    projectCommit: plan.commitSha,
    planDigest: outcomeDigest(plan),
    revisionBinding,
  };
  assertNativeTaskEditionPair(manifest, revisionBinding);
  assertNativePrereleaseProject(candidate, project);
  assertNativeMacosSubstitutePackageSet(candidate, manifest, project);
  const rows = ["win32", "linux", "darwin"].flatMap((platform) =>
    ["cli", "vscode", "jetbrains"].map((entry) => ({
      group: `${platform}-${entry}`,
      entry,
    })),
  );
  const cells = nativeProviderCells(rows, plan, undefined, "lk", {
    isolateAllSamples: true,
    replaceMacosInFullCampaign: true,
  });
  return new Map(cells.map((cell) => [cell.sample_ids, cell]));
}

function assertGradleInterruption(directory) {
  const bootstrap = read(artifactFile(directory, "bootstrap-result.json"));
  assert.equal(bootstrap.passed, false);
  const last = (bootstrap.configurationAttempts ?? bootstrap.attempts).at(-1);
  assert.ok(
    last?.retryable && last.code !== 0 && last.error === bootstrap.error,
  );
  const log = fs.readFileSync(artifactFile(directory, last.logFile));
  assert.equal(digest(log), "sha256:" + last.logSha256);
  assert.ok(
    bootstrap.configurationAttempts
      ? isGradlePreparationRateLimit(log.toString("utf8"), {
          includeKotlinCompiler: true,
        })
      : isDistributionNetworkFailure(
          log.toString("utf8"),
          bootstrap.distributionUrl,
        ),
    "Gradle failure is not a verified network interruption",
  );
}

// A full-campaign retry must use the same failed draft and the same correction
// ordinal. The generator separately verifies its raw delivery in testedDraft.
export function assertInterruptedSubstituteRepair({
  directory,
  source,
  runId,
  repository,
  sampleId,
  group,
  round,
  packages,
  project,
}) {
  const run = read(artifactFile(directory, "run.json"));
  assert.equal(String(run.id), runId);
  assert.equal(run.head_repository.full_name, repository);
  assert.equal(run.head_sha, source);
  assert.equal(run.path, ".github/workflows/verify01-native-task-campaign.yml");
  assert.equal(run.event, "workflow_dispatch");
  assert.equal(run.status, "completed");
  assert.equal(run.conclusion, "failure");
  assert.ok([1, 2, 3].includes(round));
  const { plan, revisionBinding } = project;
  const cells = substitutedCampaignCells(packages, plan, revisionBinding);
  const cell = cells.get(sampleId);
  assert.ok(cell?.substitute_platform && cell.group === group);
  const report = read(artifactFile(directory, "campaign/results.json"));
  assert.deepEqual(report.substitutionRun, {
    id: runId,
    attempt: run.run_attempt,
  });
  assert.equal(report.source, source);
  assert.equal(report.packageSetDigest, packages.packageSetDigest);
  assert.equal(report.projectCommit, project.projectCommit);
  assert.equal(report.planDigest, project.planDigest);
  assert.deepEqual(
    report.samples.map((row) => row.sampleId),
    plan.samples.map((sample) => sample.id),
  );
  const attempts = [
    report.samples,
    report.verifiedRepair.repairs,
    report.verifiedRepair.secondRepairs,
    report.verifiedRepair.thirdRepairs,
  ].map((rows) => rows?.find((row) => row.sampleId === sampleId));
  const [first, firstRepair] = attempts;
  const prior = attempts[round - 1];
  const interrupted = attempts[round];
  assert.ok(
    first.outcome === "failed" && prior?.outcome === "failed" && interrupted,
  );
  assert.ok(attempts.slice(round + 1).every((attempt) => !attempt));
  if (round > 1)
    assert.equal(prior.firstPassCheckReceiptDigest, first.checkReceiptDigest);
  if (round === 3)
    assert.equal(
      prior.precedingCheckReceiptDigest,
      firstRepair?.checkReceiptDigest,
    );
  const inputDir = path.join(directory, "acceptance");
  const original = collectNativeAcceptance({
    inputDir,
    source,
    packages,
    plan,
    revisionBinding,
    sampleIds: [sampleId],
    assisted: round > 1,
    ...(round > 1 ? { repairRound: round - 1 } : {}),
    substituteMacos: true,
  });
  assert.deepEqual(original.samples[0], prior);
  assert.ok(
    canContinueRejectedDraft(
      inputDir,
      read(artifactFile(inputDir, "summary.json")),
      round,
    ),
  );
  if (interrupted.missing) {
    assert.equal(cell.entry, "jetbrains");
    assertGradleInterruption(path.join(directory, "gradle"));
  } else {
    assert.equal(interrupted.group, group);
    assert.equal(interrupted.plannedPlatform, "darwin");
    assert.equal(interrupted.outcome, "external");
    if (interrupted.firstPassCheckReceiptDigest)
      assert.equal(
        interrupted.firstPassCheckReceiptDigest,
        first.checkReceiptDigest,
      );
    if (round > 1 && interrupted.precedingCheckReceiptDigest)
      assert.equal(
        interrupted.precedingCheckReceiptDigest,
        prior.checkReceiptDigest,
      );
  }
}

export function collectNativeAcceptance({
  inputDir,
  source,
  deliverySource = source,
  packages,
  plan,
  sampleIds,
  revisionBinding = null,
  assisted = false,
  repairRound = 1,
  substituteMacos = false,
}) {
  assert.match(source, /^[a-f0-9]{40}$/u);
  assert.match(deliverySource, /^[a-f0-9]{40}$/u);
  if (repairRound === 3) {
    assert.ok(assisted);
    assertThirdCorrectionProfile(packages);
  }
  const cells = substituteMacos
    ? substitutedCampaignCells(packages, plan, revisionBinding)
    : null;
  const selected =
    sampleIds === undefined
      ? plan.samples
      : plan.samples.filter((s) => sampleIds.includes(s.id));
  assert.ok(selected.length > 0);
  if (sampleIds)
    assert.deepEqual(
      selected.map((s) => s.id).sort(),
      [...new Set(sampleIds)].sort(),
    );
  const expected = new Map(selected.map((s) => [s.id, s]));
  const rows = new Map(),
    artifacts = [];
  const artifactsByName = fs.existsSync(path.join(inputDir, "summary.json"))
    ? [[path.basename(inputDir), inputDir]]
    : fs
        .readdirSync(inputDir)
        .sort()
        .map((name) => [name, path.join(inputDir, name)]);
  for (const [name, root] of artifactsByName) {
    assert.ok(
      !fs.lstatSync(root).isSymbolicLink(),
      "linked acceptance artifact",
    );
    if (
      !fs.statSync(root).isDirectory() ||
      !fs.existsSync(path.join(root, "summary.json"))
    )
      continue;
    const bytes = fs.readFileSync(artifactFile(root, "summary.json"));
    const summary = JSON.parse(bytes);
    assert.equal(
      summary.schema,
      "chainlesschain.verify01-native-task-acceptance/v1",
    );
    assert.equal(
      Boolean(summary.verifiedRepair),
      assisted,
      "acceptance attempt mismatch",
    );
    assert.equal(summary.executionSourceCommit, source);
    if (assisted)
      assert.equal(
        summary.repairRound ?? 1,
        repairRound,
        "unexpected correction round",
      );
    assert.equal(
      summary.deliverySourceCommit,
      deliverySource,
      "acceptance belongs to another delivery source",
    );
    assert.equal(summary.projectCommit, plan.commitSha);
    assert.equal(summary.planDigest, outcomeDigest(plan));
    assert.deepEqual(summary.projectRevision ?? null, revisionBinding);
    if (revisionBinding?.taskEdition) {
      assert.equal(summary.taskEdition, revisionBinding.taskEdition);
      assert.equal(summary.specsDigest, revisionBinding.taskReviewDigest);
    }
    assert.equal(summary.packageSetDigest, packages.packageSetDigest);
    assert.deepEqual(summary.versions, packages.versions);
    assert.equal(summary.acceptanceHost, "linux-docker");
    assert.deepEqual(
      summary.samples.map((r) => r.sampleId).sort(),
      [...summary.selectedSampleIds].sort(),
    );
    artifacts.push({
      name,
      summaryDigest: digest(bytes),
      finishedAt: summary.finishedAt ?? null,
    });
    for (const row of summary.samples) {
      assert.ok(expected.has(row.sampleId), "unexpected sample in acceptance");
      assert.ok(!rows.has(row.sampleId), "duplicate acceptance sample");
      const sample = expected.get(row.sampleId);
      assert.equal(row.taskId, sample.taskId);
      const plannedGroup = sample.stratum.replace(/-volcengine$/u, "");
      if (cells) {
        const cell = cells.get(row.sampleId);
        assert.deepEqual(summary.selectedSampleIds, [row.sampleId]);
        assert.equal(summary.selectionScope, "operator-subset");
        assert.equal(
          summary.plannedPlatform,
          cell.substitute_platform ? "darwin" : undefined,
        );
        assert.equal(summary.group, cell.group);
        assert.equal(summary.actualGenerationHost?.entry, cell.entry);
        assert.equal(
          summary.actualGenerationHost?.platform,
          cell.group.split("-")[0],
        );
      }
      if (summary.plannedPlatform === "darwin") {
        const { platform, entry } = summary.actualGenerationHost ?? {};
        assert.ok(
          (sampleIds || cells) && summary.selectionScope === "operator-subset",
        );
        assert.ok(["linux", "win32"].includes(platform));
        assert.equal(plannedGroup, `darwin-${entry}`);
        assert.equal(summary.group, `${platform}-${entry}`);
      } else {
        assert.equal(summary.group, plannedGroup);
      }
      assert.deepEqual(
        read(artifactFile(root, `${row.sampleId}/result.json`)),
        row,
      );
      assert.equal(row.packageSetDigest, packages.packageSetDigest);
      assert.deepEqual(row.versions, packages.versions);
      assert.equal(
        row.passed,
        row.generationPassed === true && row.candidateAcceptancePassed === true,
      );
      let checkReceipt;
      for (const stage of ["setup", "check"]) {
        if (!row[stage]) continue;
        const receipt = readAcceptanceReceipt(root, row, stage);
        if (stage === "check") checkReceipt = receipt;
      }
      if (row.candidateAcceptancePassed === true) {
        assert.equal(row.setup?.pass, true);
        assert.equal(row.check?.pass, true);
      }
      const hostStage = row.host?.failureStage;
      if (row.gradlePreparation) {
        assert.ok(summary.group.endsWith("-jetbrains"));
        assert.deepEqual(
          row.gradlePreparation,
          nativeMavenDnsEvidence(
            root,
            row,
            summary.actualGenerationHost?.entry,
          ),
          "invalid Gradle preparation evidence",
        );
      }
      const terminal = row.model?.final;
      const lkOutputInterruption = verifiedLkOutputEvidence(
        summary,
        row,
        packages,
      );
      const providerInterrupted =
        Boolean(lkOutputInterruption) ||
        isExternalProviderFailure(row.brokerStatus);
      const observation = deliveryObservation(row);
      const allowanceExhausted =
        ((row.brokerStatus?.passed === false &&
          row.brokerStatus.errorCode ===
            "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED") ||
          (row.brokerStatus?.passed === true &&
            ["delivery-unverified", "final-response-missing"].includes(
              observation?.exhaustionReason,
            ))) &&
        !row.brokerStatus.poisoned &&
        !row.generationPassed &&
        (!hostStage || hostStage === "task_execution") &&
        (!row.host?.failureCode ||
          row.host.failureCode === "budget-exhausted-without-checkpoint");
      const failureStage = allowanceExhausted
        ? "diagnostic_budget"
        : hostStage === "task_execution" &&
            !row.host.failureCode &&
            row.brokerStatus?.passed === false &&
            row.generationPassed === false &&
            terminal?.type === "result" &&
            terminal.is_error === true &&
            terminal.failure?.stage === "provider_request" &&
            providerInterrupted
          ? "provider_request"
          : (hostStage ?? terminal?.failure?.stage);
      const brokerFailure =
        failureStage === "provider_request" || allowanceExhausted
          ? (row.brokerStatus?.poisoned ?? row.brokerStatus?.errorCode)
          : undefined;
      const rejectedDraft =
        checkReceipt?.pass === false &&
        repairableCandidate(row, checkReceipt, summary);
      const outcome = roundOutcome(
        row,
        failureStage,
        providerInterrupted,
        rejectedDraft,
      );
      rows.set(row.sampleId, {
        sampleId: row.sampleId,
        taskId: row.taskId,
        group: summary.group,
        ...(summary.plannedPlatform === "darwin"
          ? {
              plannedPlatform: "darwin",
              actualGenerationHost: summary.actualGenerationHost,
            }
          : {}),
        generationPassed: row.generationPassed,
        candidateAcceptancePassed: row.candidateAcceptancePassed,
        passed: row.passed,
        outcome,
        // A scope or delivery failure can be scored even when its checker
        // receipt is a pass or does not identify a repairable candidate.
        ...(outcome === "failed" && checkReceipt && !rejectedDraft
          ? { correctionEligible: false }
          : {}),
        generationFailure:
          row.gradlePreparation?.failureCode ||
          (row.host?.failureStage === "host_preparation" &&
            row.host.failureCode) ||
          brokerFailure ||
          (allowanceExhausted && "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED") ||
          row.model?.failureCategory ||
          null,
        ...(observation ? { deliveryObservation: observation } : {}),
        ...(failureStage ? { generationFailureStage: failureStage } : {}),
        ...(row.gradlePreparation
          ? { gradlePreparation: row.gradlePreparation }
          : {}),
        ...(lkOutputInterruption ? { lkOutputInterruption } : {}),
        ...(allowanceExhausted || row.gradlePreparation || lkOutputInterruption
          ? {
              physicalRequestsStarted: row.brokerStatus.physicalRequestsStarted,
              usageCompleteRequests: row.brokerStatus.usageCompleteRequests,
            }
          : {}),
        failure: row.failure ?? row.check?.detail ?? null,
        diagnostics: row.check?.failure ?? null,
        ...(INSTALL_INTERRUPTION_CODES.has(row.host?.failureCode)
          ? { installFailure: row.host.failure }
          : {}),
        setupReceiptDigest: row.setup?.receiptDigest ?? null,
        checkReceiptDigest: row.check?.receiptDigest ?? null,
        ...(assisted
          ? {
              firstPassCheckReceiptDigest:
                repairRound > 1
                  ? row.verifiedRepair?.firstPassCheckReceiptDigest
                  : row.verifiedRepair?.checkReceiptDigest,
              ...(repairRound > 1
                ? {
                    precedingCheckReceiptDigest:
                      row.verifiedRepair?.checkReceiptDigest,
                  }
                : {}),
            }
          : {}),
        finishedAt: row.finishedAt ?? null,
      });
    }
  }
  const samples = selected.map(
    (s) => rows.get(s.id) ?? { sampleId: s.id, passed: false, missing: true },
  );
  const missing = samples.filter((s) => s.missing).map((s) => s.sampleId);
  const observations = samples.flatMap((s) => s.deliveryObservation ?? []);
  const complete =
    missing.length === 0 &&
    samples.every((s) => s.finishedAt) &&
    artifacts.every((a) => a.finishedAt);
  return {
    schema: "chainlesschain.native-acceptance-report/v1",
    ...(revisionBinding?.taskEdition
      ? {
          taskEdition: revisionBinding.taskEdition,
          specsDigest: revisionBinding.taskReviewDigest,
          planDigest: outcomeDigest(plan),
        }
      : {}),
    source,
    ...(deliverySource === source ? {} : { deliverySource }),
    projectCommit: plan.commitSha,
    packageSetDigest: packages.packageSetDigest,
    evidenceScope:
      "Independent acceptance artifacts and bound receipts; original delivery archives are not revalidated here",
    formalSample: false,
    historicalScoresUnchanged: true,
    status: complete ? "COMPLETE" : "INSUFFICIENT_EVIDENCE",
    complete,
    total: selected.length,
    observed: rows.size,
    passed: samples.filter((s) => s.passed).length,
    scoring: scoreRound(samples),
    ...(observations.length
      ? {
          deliveryObservations: {
            observed: observations.length,
            unknownInitialBudget: observations.filter(
              (o) => o.initialRemainingPhysicalRequests === null,
            ).length,
            noDelivery: observations.filter((o) => o.delivered === false)
              .length,
            unknownDelivery: observations.filter((o) => o.delivered === null)
              .length,
            requestsBeforeWrite: observations.flatMap(
              (o) => o.requestsBeforeWrite ?? [],
            ),
          },
        }
      : {}),
    generationPassed: samples.filter((s) => s.generationPassed).length,
    candidateAcceptancePassed: samples.filter(
      (s) => s.candidateAcceptancePassed,
    ).length,
    missing,
    artifacts,
    samples,
  };
}

export function verifiedRepairOutcome(
  firstPass,
  corrections,
  secondCorrections,
  thirdCorrections,
) {
  // Only an entirely pre-scoring receipt chain can omit outcome. A partial
  // modern report must never infer candidate failure from a receipt alone.
  assert.ok(
    !thirdCorrections || secondCorrections,
    "missing second correction report",
  );
  const legacy =
    !thirdCorrections &&
    ![firstPass, corrections, secondCorrections].some(
      (report) =>
        report?.scoring ||
        report?.samples.some((row) => Object.hasOwn(row, "outcome")),
    );
  const rejected = (prior) =>
    prior?.passed === false &&
    !prior.missing &&
    prior.checkReceiptDigest &&
    prior.correctionEligible !== false &&
    (legacy || prior.outcome === "failed");
  const original = new Map(firstPass.samples.map((row) => [row.sampleId, row]));
  const latest = new Map(original);
  const corrected = [];
  for (const row of corrections.samples) {
    if (row.missing) continue;
    const prior = original.get(row.sampleId);
    assert.ok(rejected(prior), "unexpected repair attempt");
    // A host may fail before the seed was loaded. Keep that failed attempt in
    // the report while requiring a bound first-pass receipt for any credit.
    if (
      !row.firstPassCheckReceiptDigest &&
      row.generationPassed === false &&
      !row.passed
    )
      continue;
    assert.equal(
      row.firstPassCheckReceiptDigest,
      prior.checkReceiptDigest,
      "correction belongs to another draft",
    );
    if (row.passed) corrected.push(row.sampleId);
    if (row.outcome === "passed" || row.outcome === "failed")
      latest.set(row.sampleId, row);
  }
  const result = {
    total: firstPass.total,
    firstPassPassed: firstPass.passed,
    corrected,
    passedAfterRepair: firstPass.passed + corrected.length,
    repairsComplete: corrections.complete,
    repairs: corrections.samples,
  };
  result.firstCorrectionScoring = scoreRound(corrections.samples);
  result.afterFirstCorrectionScoring = scoreRound([...latest.values()]);
  let previousRound = corrections;
  for (const [ordinal, priorOrdinal, currentRound] of [
    ["second", "First", secondCorrections],
    ["third", "Second", thirdCorrections],
  ]) {
    if (!currentRound) continue;
    const previous = new Map(
      previousRound.samples.map((row) => [row.sampleId, row]),
    );
    const passed = [];
    for (const row of currentRound.samples) {
      if (row.missing) continue;
      const prior = previous.get(row.sampleId);
      assert.ok(
        rejected(prior) &&
          prior.firstPassCheckReceiptDigest ===
            original.get(row.sampleId)?.checkReceiptDigest,
        `unexpected ${ordinal} correction`,
      );
      if (
        !row.precedingCheckReceiptDigest &&
        row.generationPassed === false &&
        !row.passed
      )
        continue;
      assert.equal(
        row.precedingCheckReceiptDigest,
        prior.checkReceiptDigest,
        `${ordinal} correction belongs to another draft`,
      );
      assert.equal(
        row.firstPassCheckReceiptDigest,
        original.get(row.sampleId).checkReceiptDigest,
      );
      if (row.passed) passed.push(row.sampleId);
      if (row.outcome === "passed" || row.outcome === "failed")
        latest.set(row.sampleId, row);
    }
    const capitalized = ordinal === "second" ? "Second" : "Third";
    result[`passedAfter${priorOrdinal}Correction`] = result.passedAfterRepair;
    result[`${ordinal}Corrected`] = passed;
    result[`${ordinal}Repairs`] = currentRound.samples;
    result[`${ordinal}CorrectionScoring`] = scoreRound(currentRound.samples);
    result[`after${capitalized}CorrectionScoring`] = scoreRound([
      ...latest.values(),
    ]);
    result.passedAfterRepair += passed.length;
    result.repairsComplete &&= currentRound.complete;
    previousRound = currentRound;
  }
  return result;
}

export function hasCompleteNativePass(report) {
  const corrections = report.verifiedRepair;
  const score =
    corrections?.afterThirdCorrectionScoring ??
    corrections?.afterSecondCorrectionScoring ??
    corrections?.afterFirstCorrectionScoring ??
    report.scoring;
  return (
    report.complete &&
    corrections?.repairsComplete !== false &&
    report.total === 45 &&
    report.observed === 45 &&
    score.passed === 45 &&
    score.scored === 45 &&
    score.failed === 0 &&
    score.external === 0 &&
    score.pending === 0
  );
}

export function loadAcceptanceProject(revisionFile) {
  const baseDir = new URL(
    "../../../docs/research/cli/verify01-plan-2026-10-13-volcengine/",
    import.meta.url,
  );
  return loadNativeProjectRevision({
    revisionFile,
    plan: read(new URL("plan.json", baseDir)),
    catalog: read(new URL("tasks.json", baseDir)),
    bindings: read(new URL("comparison-bindings.json", baseDir)),
    baseProjectCommit: DIAGNOSTIC.projectCommit,
    basePlanDigest: DIAGNOSTIC.planDigest,
  });
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { values } = parseArgs({
    options: {
      "input-dir": { type: "string" },
      source: { type: "string" },
      "delivery-source": { type: "string" },
      "package-set-file": { type: "string" },
      "output-dir": { type: "string" },
      "sample-ids": { type: "string" },
      "repair-dir": { type: "string" },
      "repair-ids": { type: "string" },
      "second-repair-dir": { type: "string" },
      "second-repair-ids": { type: "string" },
      "third-repair-dir": { type: "string" },
      "third-repair-ids": { type: "string" },
      "project-revision-file": { type: "string" },
      "require-complete-pass": { type: "boolean" },
      "substitute-macos": { type: "boolean" },
    },
  });
  const { plan, revisionBinding } = loadAcceptanceProject(
    values["project-revision-file"] || undefined,
  );
  if (values["substitute-macos"]) {
    assert.ok(
      values["require-complete-pass"] &&
        !values["sample-ids"] &&
        !values["delivery-source"],
      "macOS campaign substitution requires a fresh full candidate check",
    );
  }
  const options = {
    inputDir: values["input-dir"],
    source: values.source,
    deliverySource: values["delivery-source"],
    packages: loadNativePackageSet(values["package-set-file"]),
    plan,
    revisionBinding,
    sampleIds: values["sample-ids"]?.split(","),
    substituteMacos: values["substitute-macos"],
  };
  const report = collectNativeAcceptance(options);
  if (values["substitute-macos"] && process.env.GITHUB_RUN_ID) {
    report.substitutionRun = {
      id: process.env.GITHUB_RUN_ID,
      attempt: Number(process.env.GITHUB_RUN_ATTEMPT),
    };
  }
  if (values["third-repair-dir"]) {
    assert.ok(
      values["repair-dir"] && values["second-repair-dir"],
      "third correction requires the two preceding correction reports",
    );
    assertThirdCorrectionProfile(options.packages);
  }
  if (values["repair-dir"]) {
    function collectRound(prefix, repairRound) {
      const sampleIds =
        values[`${prefix}-ids`]?.split(",").filter(Boolean) ?? [];
      return sampleIds.length
        ? collectNativeAcceptance({
            ...options,
            inputDir: values[`${prefix}-dir`],
            deliverySource: values.source,
            sampleIds,
            assisted: true,
            repairRound,
          })
        : { samples: [], complete: true };
    }
    report.verifiedRepair = verifiedRepairOutcome(
      report,
      collectRound("repair", 1),
      values["second-repair-dir"]
        ? collectRound("second-repair", 2)
        : undefined,
      values["third-repair-dir"] ? collectRound("third-repair", 3) : undefined,
    );
  }
  fs.mkdirSync(values["output-dir"], { recursive: true });
  fs.writeFileSync(
    path.join(values["output-dir"], "results.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  const formatScore = ({ passed, scored, external, pending }) =>
    `${scored ? `${passed}/${scored}` : "no scored outcomes"} (${external} externally blocked, ${pending} pending)`;
  const message = `${report.status}: ${formatScore(report.scoring)}. Planned ${report.total}, generation ${report.generationPassed}, candidate acceptance ${report.candidateAcceptancePassed}.\n`;
  const repairMessage = report.verifiedRepair
    ? `After first correction: ${formatScore(report.verifiedRepair.afterFirstCorrectionScoring)}.\n` +
      (report.verifiedRepair.secondRepairs
        ? `After second correction: ${formatScore(report.verifiedRepair.afterSecondCorrectionScoring)}.\n`
        : "") +
      (report.verifiedRepair.thirdRepairs
        ? `After third correction: ${formatScore(report.verifiedRepair.afterThirdCorrectionScoring)}.\n`
        : "") +
      `Correction evidence complete: ${report.verifiedRepair.repairsComplete}.\n`
    : "";
  console.log((message + repairMessage).trim());
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + repairMessage);
  process.exitCode =
    report.complete && report.verifiedRepair?.repairsComplete !== false ? 0 : 2;
  if (values["require-complete-pass"] && !hasCompleteNativePass(report)) {
    console.error(
      "The candidate requires independent passes for all 45 slots.",
    );
    process.exitCode = 2;
  }
}
