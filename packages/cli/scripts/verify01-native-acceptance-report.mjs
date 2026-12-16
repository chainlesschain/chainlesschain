/** Provider-independent, digest-checked acceptance aggregation; no model calls. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { artifactFile } from "./verify01-native-task-checker.mjs";
import { loadNativePackageSet } from "./verify01-native-task-campaign.mjs";
import { DIAGNOSTIC } from "./verify01-volcengine-task-diagnostic.mjs";
import { loadNativeProjectRevision } from "./verify01-project-revision.mjs";
import { outcomeDigest } from "../src/lib/eval/outcomes.js";
import { NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY } from "../src/lib/native-delivery-recovery.js";
import {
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

function roundOutcome(row, stage, providerInterrupted, checkReceipt, summary) {
  if (row.passed) return "passed";
  if (
    row.check?.failure?.code === "RUNBOOK_CHECKER_INTERRUPTED" &&
    row.check.failure.stage === "infrastructure"
  )
    return "external";
  if (
    (stage === "host_preparation" &&
      (row.host.failureCode === "gradle-classpath-http-429" ||
        INSTALL_INTERRUPTION_CODES.has(row.host.failureCode))) ||
    (stage === "provider_request" && providerInterrupted)
  )
    return "external";
  if (repairableCandidate(row, checkReceipt, summary)) return "failed";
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
}) {
  assert.match(source, /^[a-f0-9]{40}$/u);
  assert.match(deliverySource, /^[a-f0-9]{40}$/u);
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
      if (summary.plannedPlatform === "darwin") {
        const { platform, entry } = summary.actualGenerationHost ?? {};
        assert.ok(sampleIds && summary.selectionScope === "operator-subset");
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
      const terminal = row.model?.final;
      const providerInterrupted = isExternalProviderFailure(row.brokerStatus);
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
      rows.set(row.sampleId, {
        sampleId: row.sampleId,
        taskId: row.taskId,
        group: summary.group,
        generationPassed: row.generationPassed,
        candidateAcceptancePassed: row.candidateAcceptancePassed,
        passed: row.passed,
        outcome: roundOutcome(
          row,
          failureStage,
          providerInterrupted,
          checkReceipt,
          summary,
        ),
        generationFailure:
          (row.host?.failureStage === "host_preparation" &&
            row.host.failureCode) ||
          brokerFailure ||
          (allowanceExhausted && "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED") ||
          row.model?.failureCategory ||
          null,
        ...(observation ? { deliveryObservation: observation } : {}),
        ...(failureStage ? { generationFailureStage: failureStage } : {}),
        ...(allowanceExhausted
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
                repairRound === 2
                  ? row.verifiedRepair?.firstPassCheckReceiptDigest
                  : row.verifiedRepair?.checkReceiptDigest,
              ...(repairRound === 2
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
) {
  const original = new Map(firstPass.samples.map((row) => [row.sampleId, row]));
  const latest = new Map(original);
  const corrected = [];
  for (const row of corrections.samples) {
    if (row.missing) continue;
    const prior = original.get(row.sampleId);
    assert.ok(
      prior && !prior.passed && prior.checkReceiptDigest,
      "unexpected repair attempt",
    );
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
  if (secondCorrections) {
    const previous = new Map(
      corrections.samples.map((row) => [row.sampleId, row]),
    );
    const secondPassed = [];
    for (const row of secondCorrections.samples) {
      if (row.missing) continue;
      const prior = previous.get(row.sampleId);
      assert.ok(
        prior?.checkReceiptDigest && !prior.passed,
        "unexpected second correction",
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
        "second correction belongs to another draft",
      );
      assert.equal(
        row.firstPassCheckReceiptDigest,
        original.get(row.sampleId).checkReceiptDigest,
      );
      if (row.passed) secondPassed.push(row.sampleId);
      if (row.outcome === "passed" || row.outcome === "failed")
        latest.set(row.sampleId, row);
    }
    result.passedAfterFirstCorrection = result.passedAfterRepair;
    result.secondCorrected = secondPassed;
    result.secondRepairs = secondCorrections.samples;
    result.secondCorrectionScoring = scoreRound(secondCorrections.samples);
    result.afterSecondCorrectionScoring = scoreRound([...latest.values()]);
    result.passedAfterRepair += secondPassed.length;
    result.repairsComplete &&= secondCorrections.complete;
  }
  return result;
}

export function hasCompleteNativePass(report) {
  const corrections = report.verifiedRepair;
  const score =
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
      "project-revision-file": { type: "string" },
      "require-complete-pass": { type: "boolean" },
    },
  });
  const baseDir = new URL(
    "../../../docs/research/cli/verify01-plan-2026-10-13-volcengine/",
    import.meta.url,
  );
  const { plan, revisionBinding } = loadNativeProjectRevision({
    revisionFile: values["project-revision-file"] || undefined,
    plan: read(new URL("plan.json", baseDir)),
    catalog: read(new URL("tasks.json", baseDir)),
    bindings: read(new URL("comparison-bindings.json", baseDir)),
    baseProjectCommit: DIAGNOSTIC.projectCommit,
    basePlanDigest: DIAGNOSTIC.planDigest,
  });
  const options = {
    inputDir: values["input-dir"],
    source: values.source,
    deliverySource: values["delivery-source"],
    packages: loadNativePackageSet(values["package-set-file"]),
    plan,
    revisionBinding,
    sampleIds: values["sample-ids"]?.split(","),
  };
  const report = collectNativeAcceptance(options);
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
