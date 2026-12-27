#!/usr/bin/env node
/** Independently checks native deliveries in network-disabled Linux Docker.
 * Native generation, IDE recovery and Linux acceptance remain separate facts.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  prereleasePackageBinding,
  verifyPrereleaseArtifactMetadata,
} from "./verify01-prerelease-package-set.mjs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { generateReviewPack } from "./verify01-review-pack.mjs";
import { REVIEW_IMAGE, reviewEnvironment } from "./verify01-review-runtime.mjs";
import { DIAGNOSTIC } from "./verify01-volcengine-task-diagnostic.mjs";
import { runtimeRepairBinding } from "./verify01-volcengine-historical-retry.mjs";
import { assertNativePrereleaseProject } from "./verify01-native-provider-profile.mjs";
import {
  nativeSamplePlatform,
  selectNativeSamples,
  parseNativeSampleIds,
  inspectNativeScope,
  snapshotNativeTree,
  loadNativePackageSet,
  NATIVE_ARCHIVE_PREPARATION_TIMEOUT_MS,
  extractNativeArchive,
  validateNativeProjectSelection,
  usesNativeDeliveryRecovery,
} from "./verify01-native-task-campaign.mjs";
import {
  loadNativeProjectRevision,
  assertNativeTaskEditionPair,
  nativeProjectArchivePaths,
} from "./verify01-project-revision.mjs";
import { runCaptured } from "./verify01-first-run-cli-diagnostic.mjs";
import {
  parseAgentStream,
  verifyAgentTerminal,
} from "../src/lib/eval/stream-terminal.js";
import {
  NATIVE_DELIVERY_FIRST_PASS_POLICY,
  NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY,
  usesCandidateExecutionPreflight,
  canContinueNativeDelivery,
  isNativeDeliveryRecoveryPolicy,
  usesCandidateStaticPreflight,
} from "../src/lib/native-delivery-recovery.js";
import { CANDIDATE_PREFLIGHT_CONTINUATION } from "../src/lib/native-candidate-execution-preflight.js";
import { deriveLegacyWindowsTarTree } from "./verify01-legacy-windows-tar.mjs";
import {
  attestBudgetRejection,
  readAcceptanceReceipt,
} from "./verify01-native-verified-repair.mjs";
import { nativeLkOutputEvidence } from "./verify01-lk-output-interruption.mjs";
import {
  GRADLE_MAVEN_DNS,
  GRADLE_MAVEN_DNS_MESSAGE,
  isGradlePreparationMavenDnsFailure,
} from "../../../scripts/lib/verify01-gradle-bootstrap.mjs";
import {
  artifactFile,
  validateNativeCandidate,
} from "./verify01-native-candidate-artifact.mjs";

export { artifactFile, validateNativeCandidate };

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const planDir = path.join(
  repository,
  "docs/research/cli/verify01-plan-2026-10-13-volcengine",
);
const hash = (bytes) =>
  "sha256:" + createHash("sha256").update(bytes).digest("hex");
const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

// Older adapters reported only "native UI preparation exited 1/null".
// Verify the original evidence before attributing that exit to Maven. Carry
// just the bounded preparation logs and empty stream into acceptance so the
// report can replay this check without changing the delivery receipt.
export function nativeMavenDnsEvidence(root, row, entry, output) {
  const { host, brokerStatus, model, sampleId } = row;
  if (
    entry !== "jetbrains" ||
    row.generationPassed !== false ||
    row.originalGenerationPassed ||
    host?.passed !== false ||
    host.failureStage !== "host_preparation" ||
    host.cleanupUnconfirmed ||
    brokerStatus?.physicalRequestsStarted !== 0 ||
    brokerStatus.usageCompleteRequests !== 0 ||
    brokerStatus.passed !== false ||
    brokerStatus.poisoned ||
    brokerStatus.errorCode ||
    model?.failureCategory !== "no-result-event" ||
    model.terminal?.terminalVerified ||
    model.final
  )
    return;
  try {
    const read = (name, limit) => {
      const file = artifactFile(root, `${sampleId}/${name}`);
      assert.ok(fs.statSync(file).size <= limit);
      return fs.readFileSync(file);
    };
    const stream = read("model-stream.ndjson", 0);
    const logFile = [
      "prepare-retry-2.log",
      "prepare-retry.log",
      "prepare.log",
    ].find((file) => fs.existsSync(path.join(root, sampleId, file)));
    if (!logFile) return;
    const log = read(logFile, 512 * 1024);
    const cleanupBytes = read(logFile + ".cleanup.json", 64 * 1024);
    const cleanup = JSON.parse(cleanupBytes);
    const code = cleanup.ownerExit?.code;
    if (
      cleanup.confirmed !== true ||
      !Number.isSafeInteger(code) ||
      code <= 0 ||
      cleanup.ownerExit.signal !== null ||
      !isGradlePreparationMavenDnsFailure(log.toString("utf8"))
    )
      return;
    const retry = logFile === "prepare.log" ? "" : " retry";
    const exit = `native UI preparation${retry} exited ${code}/null`;
    if (host.failureCode === GRADLE_MAVEN_DNS) {
      if (
        host.failure !== `${exit}: ${GRADLE_MAVEN_DNS_MESSAGE} (see ${logFile})`
      )
        return;
    } else if (host.failureCode || host.failure !== exit) return;
    if (output) {
      const dir = path.join(output, sampleId);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, logFile), log, { flag: "wx" });
      fs.writeFileSync(
        path.join(dir, logFile + ".cleanup.json"),
        cleanupBytes,
        { flag: "wx" },
      );
      fs.writeFileSync(path.join(dir, "model-stream.ndjson"), stream, {
        flag: "wx",
      });
    }
    return {
      failureCode: GRADLE_MAVEN_DNS,
      logFile,
      logDigest: hash(log),
      cleanupDigest: hash(cleanupBytes),
    };
  } catch {
    // Missing, malformed or untrusted evidence leaves the host exit unresolved.
    return;
  }
}

// v8 may remind the model about an unchanged placeholder before there is
// anything to preflight. Only the subsequent saved draft consumes preflight.
function preflightAfterPlaceholder(native, events, continuations) {
  if (
    native.recoveryPolicy !== NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY ||
    continuations.length !== 2 ||
    continuations[0].kind !== "unchanged-delivery-continuation" ||
    ![
      "candidate-static-preflight-continuation",
      CANDIDATE_PREFLIGHT_CONTINUATION,
    ].includes(continuations[1].kind)
  )
    return false;
  const [reminder, check] = continuations;
  const configured = events.find(
    (e) => e.kind === "policy-configured" && e.policy === native.recoveryPolicy,
  );
  const budget = configured?.requestBudget;
  const paths = native.expectedFiles;
  if (
    !budget ||
    !native.sampleId ||
    budget.taskId !== native.sampleId ||
    events.indexOf(configured) >= events.indexOf(reminder) ||
    !Number.isSafeInteger(budget.remainingPhysicalRequests) ||
    budget.physicalRequestsStarted !== 0 ||
    !Array.isArray(paths) ||
    !paths.length ||
    !continuations.every(
      (e) =>
        e.taskId === native.sampleId &&
        Number.isSafeInteger(e.physicalRequestsStarted) &&
        e.physicalRequestsStarted > 0 &&
        Number.isSafeInteger(e.remainingPhysicalRequests) &&
        e.remainingPhysicalRequests >= 2 &&
        e.physicalRequestsStarted + e.remainingPhysicalRequests ===
          budget.remainingPhysicalRequests &&
        Array.isArray(e.files) &&
        e.files.length === paths.length &&
        e.files.every(
          (f, i) =>
            f?.path === paths[i] && /^sha256:[a-f0-9]{64}$/u.test(f.digest),
        ),
    ) ||
    reminder.physicalRequestsStarted >= check.physicalRequestsStarted ||
    !reminder.files.some((f) => f.status === "unchanged") ||
    !reminder.files.every(
      (f, i) =>
        f.status === "changed" ||
        (f.status === "unchanged" && f.digest !== check.files[i].digest),
    ) ||
    !check.files.every((f) => f.status === "changed") ||
    !Array.isArray(check.issues) ||
    !check.issues.length
  )
    return false;
  return (
    check.kind !== CANDIDATE_PREFLIGHT_CONTINUATION ||
    isDeepStrictEqual(
      check.files.map(({ path, digest }) => ({ path, digest })),
      native.candidatePreflight?.files,
    )
  );
}

export function assessNativeGeneration(
  native,
  stream,
  entry,
  {
    requireRecovery = Boolean(native.recoveryPolicy) &&
      (entry !== "vscode" ||
        native.recoveryPolicy === NATIVE_DELIVERY_FIRST_PASS_POLICY ||
        usesCandidateStaticPreflight(native.recoveryPolicy)),
  } = {},
) {
  const terminal = verifyAgentTerminal(stream, {
    allowSessionEnd: entry !== "cli",
  });
  const model = native.model || {};
  const recoveryEvents = parseAgentStream(stream).events.filter(
    (event) => event.type === "native_delivery_recovery",
  );
  const staticContinuation = "candidate-static-preflight-continuation";
  const continuations = recoveryEvents.filter(
    (event) =>
      event.kind === "unchanged-delivery-continuation" ||
      event.kind === staticContinuation ||
      event.kind === CANDIDATE_PREFLIGHT_CONTINUATION,
  );
  const hasStaticContinuation = continuations.some(
    (event) => event.kind === staticContinuation,
  );
  const hasExecutionContinuation = continuations.some(
    (event) => event.kind === CANDIDATE_PREFLIGHT_CONTINUATION,
  );
  const recoveryVerified =
    (!requireRecovery && !hasStaticContinuation && !hasExecutionContinuation) ||
    (isNativeDeliveryRecoveryPolicy(native.recoveryPolicy) &&
      (!hasStaticContinuation ||
        usesCandidateStaticPreflight(native.recoveryPolicy)) &&
      recoveryEvents.filter(
        (event) =>
          event.kind === "policy-configured" &&
          event.policy === native.recoveryPolicy,
      ).length === 1 &&
      (continuations.length <= 1 ||
        preflightAfterPlaceholder(native, recoveryEvents, continuations)) &&
      continuations.every(
        (event) =>
          canContinueNativeDelivery(native.recoveryPolicy, entry) &&
          event.attempt === 1 &&
          (event.kind !== CANDIDATE_PREFLIGHT_CONTINUATION ||
            (usesCandidateExecutionPreflight(native.recoveryPolicy) &&
              native.candidatePreflight?.status === "candidate-failed" &&
              event.issues?.length === 1 &&
              event.issues[0]?.code === native.candidatePreflight.code &&
              event.issues[0]?.path === native.candidatePreflight.path &&
              event.issues[0]?.line === native.candidatePreflight.line &&
              // Earlier CLI releases omit the advisory reason.
              (event.issues[0]?.reason === undefined ||
                event.issues[0]?.reason === native.candidatePreflight.reason) &&
              (event.issues[0]?.lengths === undefined ||
                (event.issues[0].lengths?.expected ===
                  native.candidatePreflight.lengths?.expected &&
                  event.issues[0].lengths?.actual ===
                    native.candidatePreflight.lengths?.actual)) &&
              event.issues[0]?.difference ===
                native.candidatePreflight.difference)),
      ));
  const passed =
    native.host?.passed === true &&
    native.sourceScopePassed === true &&
    native.brokerStatus?.passed === true &&
    !native.failure &&
    recoveryVerified &&
    terminal.terminalVerified &&
    terminal.observedFallback === false &&
    terminal.usage !== null &&
    ["identity", "fileOnlyToolSurface", "scoped", "settled", "delivered"].every(
      (field) => model[field] === true,
    );
  return {
    passed,
    originalGenerationPassed: native.generationPassed === true,
    originalTerminalVerified: model.terminal?.terminalVerified === true,
    terminal,
    recoveryVerified,
    dialect:
      entry === "cli"
        ? "one-shot"
        : "persistent-IDE-with-validated-session-end",
  };
}

export function assessCandidateChanges(candidates, initialTree) {
  const files = candidates.map(({ file, digest, bytes }) => ({
    file,
    initialDigest: initialTree?.[file]?.digest ?? null,
    candidateDigest: digest,
    bytes: bytes.length,
    changed: initialTree?.[file]?.digest !== digest,
  }));
  const unchanged = files.filter((file) => !file.changed);
  return {
    passed: unchanged.length === 0,
    files,
    failure: unchanged.length
      ? `candidate unchanged from initial workspace: ${unchanged.map((f) => f.file).join(", ")}`
      : null,
  };
}

export async function runNativeAcceptanceStages(row, stage, installCandidates) {
  row.setup = await stage("setup");
  assert.equal(
    row.setup.pass,
    true,
    row.setup.detail || "trusted checker setup failed",
  );
  assert.equal(
    row.candidateDelivery.passed,
    true,
    row.candidateDelivery.failure,
  );
  installCandidates();
  row.check = await stage("check");
  const preflight = row.check.tests?.find((test) => test.kind === "candidate");
  if (preflight) {
    row.candidatePreflight = { status: "passed", tests: preflight.total };
  } else if (row.check.failure?.stage === "candidate") {
    row.candidatePreflight = {
      status: "failed",
      code: row.check.failure.code,
      tests: row.check.failure.total,
    };
  }
  const diagnostic = row.check.failure;
  // Only the operator result receives this projection. Its values contain no
  // test names, exception messages, or descriptions of private mutations.
  const guidance = {
    behavior_change_survived:
      "Add a negative control for the public behavior and assert the observable result.",
    assertion_failure:
      "Check the fixture and expected value against the original implementation.",
    non_assertion_failure:
      "Check setup and imports, then assert preconditions before dependent operations.",
    mixed_test_failures:
      "Inspect the failed assertions and resolve exceptions in the other failed cases.",
  };
  if (
    diagnostic &&
    ["baseline", "candidate", "mutation"].includes(diagnostic.stage) &&
    Object.hasOwn(guidance, diagnostic.outcome) &&
    [diagnostic.assertionFailures, diagnostic.nonAssertionFailures].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
  ) {
    row.operatorTestDiagnostic = {
      stage: diagnostic.stage,
      outcome: diagnostic.outcome,
      assertionFailures: diagnostic.assertionFailures,
      nonAssertionFailures: diagnostic.nonAssertionFailures,
      guidance: guidance[diagnostic.outcome],
    };
  }
  row.candidateAcceptancePassed = row.check.pass === true;
  row.passed = row.generationPassed && row.candidateAcceptancePassed;
}

/** File content identity ignores native executable-bit representation. */
export function assertFrozenBefore(expected, captured) {
  assert.deepEqual(
    Object.keys(captured).sort(),
    Object.keys(expected).sort(),
    "native initial tree differs from frozen source",
  );
  for (const [file, item] of Object.entries(expected)) {
    const actual = captured[file];
    assert.equal(actual.type, item.type, `initial type differs: ${file}`);
    if (item.type === "file") {
      assert.equal(actual.digest, item.digest, `initial bytes differ: ${file}`);
      assert.equal(actual.bytes, item.bytes);
    }
    if (item.type === "link") assert.equal(actual.target, item.target);
  }
}

/** Archive-header-derived full-tree assessment for candidate-only checks. */
export function assessFrozenBefore(expected, captured, platform, legacy) {
  try {
    assertFrozenBefore(expected, captured);
    return { exact: true, contentVerified: true, filenameEncoding: "utf8" };
  } catch (original) {
    if (platform !== "win32" || !legacy) throw original;
    const reconstructed = deriveLegacyWindowsTarTree(
      legacy.archiveBytes,
      legacy.canonicalSnapshot,
      legacy.expectedFiles,
    );
    // Encoding follows raw header/PAX metadata, never observed-path guessing.
    assertFrozenBefore(reconstructed.snapshot, captured);
    return {
      exact: false,
      contentVerified: true,
      filenameEncoding: reconstructed.receipt.encoding,
      archiveDigest: reconstructed.receipt.archiveDigest,
      mappingDigest: hash(
        Buffer.from(JSON.stringify(reconstructed.receipt.mapping)),
      ),
      archiveEntriesVerified: reconstructed.receipt.mapping.length,
      changedPathCount: reconstructed.receipt.mapping.filter(
        (entry) => entry.canonicalPath !== entry.observedPath,
      ).length,
      nativeGenerationIdentityPassed: false,
      scope: "Independent candidate acceptance on canonical frozen source only",
    };
  }
}

export function validateNativeSelection(
  plan,
  source,
  sampleIds,
  substituteMacosOn,
) {
  if (substituteMacosOn !== undefined) {
    assert.equal(source.platform, substituteMacosOn);
    assert.equal(source.actualPlatform, substituteMacosOn);
    assert.equal(source.group, `${substituteMacosOn}-${source.entry}`);
    assert.equal(source.selectionScope, "operator-subset");
  }
  const samplePlatform = nativeSamplePlatform(source.platform, {
    substituteMacos: substituteMacosOn !== undefined,
    provider: source.modelTransport?.provider,
    sampleIds,
  });
  assert.equal(
    source.plannedPlatform,
    substituteMacosOn === undefined ? undefined : samplePlatform,
    "delivery substitution differs from the operator selection",
  );
  const selected = selectNativeSamples(
    plan,
    samplePlatform,
    source.entry,
    sampleIds,
  );
  const expected = selected.map((sample) => sample.id);
  if (source.selectionScope === "operator-subset") {
    assert.ok(
      sampleIds !== undefined,
      "subset acceptance requires explicit operator sample IDs",
    );
    assert.deepEqual(
      source.selectedSampleIds,
      expected,
      "operator subset differs from delivery",
    );
  } else {
    assert.ok(
      source.selectionScope === undefined ||
        source.selectionScope === "full-native-group",
      "unknown native selection scope",
    );
    assert.equal(
      sampleIds,
      undefined,
      "full-group delivery cannot be relabeled as a subset",
    );
    if (source.selectedSampleIds !== undefined)
      assert.deepEqual(source.selectedSampleIds, expected);
  }
  assert.equal(source.samples.length, selected.length);
  assert.equal(
    new Set(source.samples.map((sample) => sample.sampleId)).size,
    selected.length,
  );
  assert.deepEqual(
    source.samples.map((sample) => sample.sampleId).sort(),
    [...expected].sort(),
  );
  return selected;
}

// The operator has already bound the delivery to the selected provider,
// manifest and project. Accept only a setup interruption of these same bytes.
export function assertInterruptedCorrectionSetup(
  deliveryBytes,
  interruptedDir,
  round,
  group,
  sampleId,
) {
  assert.ok([1, 2, 3].includes(round));
  const source = JSON.parse(deliveryBytes);
  const report = json(artifactFile(interruptedDir, "summary.json"));
  assert.equal(
    report.schema,
    "chainlesschain.verify01-native-task-acceptance/v1",
  );
  assert.equal(report.acceptanceHost, "linux-docker");
  assert.equal(report.sourceSummaryDigest, hash(deliveryBytes));
  assert.equal(report.deliverySourceCommit, source.executionSourceCommit);
  assert.equal(report.executionSourceCommit, source.executionSourceCommit);
  assert.equal(report.packageSetDigest, source.packageSetDigest);
  assert.equal(report.projectCommit, source.projectCommit);
  assert.equal(report.planDigest, source.planDigest);
  assert.deepEqual(report.projectRevision, source.projectRevision);
  assert.equal(report.passed, false);
  assert.ok(report.finishedAt);
  for (const record of [source, report]) {
    assert.equal(record.verifiedRepair, true);
    assert.equal(record.repairRound ?? 1, round);
    assert.equal(record.group, group);
    assert.deepEqual(record.selectedSampleIds, [sampleId]);
    assert.equal(record.samples.length, 1);
    assert.equal(record.samples[0].sampleId, sampleId);
  }
  const [native] = source.samples;
  const [row] = report.samples;
  assert.equal(`${native.actualPlatform}-${native.actualEntry}`, group);
  assert.equal(row.taskId, native.taskId);
  assert.ok(
    isDeepStrictEqual(row.verifiedRepair, native.verifiedRepair),
    "predecessor mismatch",
  );
  const prior = row.verifiedRepair;
  assert.equal(prior.repairRound ?? 1, round);
  assert.match(prior.sourceSummaryDigest, /^sha256:[a-f0-9]{64}$/u);
  assert.match(prior.checkReceiptDigest, /^sha256:[a-f0-9]{64}$/u);
  if (round > 1)
    assert.match(prior.firstPassCheckReceiptDigest, /^sha256:[a-f0-9]{64}$/u);
  assert.equal(row.generationPassed, true);
  assert.equal(row.sourceScopePassed, true);
  assert.equal(row.candidateDelivery.passed, true);
  assert.deepEqual(
    row.candidateDelivery.files.map((f) => [f.file, f.candidateDigest]),
    native.candidates.map((f) => [f.file, f.digest]),
  );
  assert.equal(row.passed, false);
  assert.ok(row.check === undefined, "completed checks cannot be retried");
  assert.equal(row.setup?.pass, false);
  assert.ok(
    isDeepStrictEqual(
      row,
      json(artifactFile(interruptedDir, `${sampleId}/result.json`)),
    ),
    "setup result mismatch",
  );
  readAcceptanceReceipt(interruptedDir, row, "setup");
}

export function assertNativePackageSet(source, versionsFile) {
  const packageSet = loadNativePackageSet(versionsFile);
  const selectedManifest = packageSet.bytes
    ? JSON.parse(packageSet.bytes.toString("utf8"))
    : null;
  const candidate = selectedManifest
    ? prereleasePackageBinding(selectedManifest)
    : null;
  assert.deepEqual(source.prepublication ?? null, candidate);
  assert.deepEqual(
    source.versions,
    packageSet.versions,
    "generation package versions differ from checker selection",
  );
  assert.equal(
    source.packageSetDigest,
    packageSet.packageSetDigest,
    "generation package-set digest differs from checker selection",
  );
  for (const row of source.samples) {
    assert.equal(
      row.recoveryPolicy ?? null,
      selectedManifest?.nativeDeliveryRecovery ?? null,
      `sample ${row.sampleId} recovery policy differs from package selection`,
    );
    assert.deepEqual(row.prepublication ?? null, candidate);
    assert.deepEqual(
      row.versions,
      packageSet.versions,
      `sample ${row.sampleId} package versions differ`,
    );
    assert.equal(
      row.packageSetDigest,
      packageSet.packageSetDigest,
      `sample ${row.sampleId} package-set digest differs`,
    );
  }
  return candidate ? { ...packageSet, prepublication: candidate } : packageSet;
}

export async function checkNativeCampaign({
  inputDir,
  outputDir,
  sourceSha,
  checkerSourceSha = sourceSha,
  imageId,
  sampleIds,
  versionsFile,
  projectRevisionFile,
  substituteMacosOn,
}) {
  assert.equal(
    process.platform,
    "linux",
    "acceptance requires Linux Docker host",
  );
  assert.match(sourceSha || "", /^[a-f0-9]{40}$/u);
  assert.match(checkerSourceSha || "", /^[a-f0-9]{40}$/u);
  assert.match(imageId || "", /^sha256:[a-f0-9]{64}$/u);
  const input = fs.realpathSync(inputDir),
    output = path.resolve(outputDir);
  assert.ok(!fs.existsSync(output), "checker output must be new");
  const source = json(artifactFile(input, "summary.json"));
  const { plan, catalog, projectCommit, planDigest, revisionBinding } =
    loadNativeProjectRevision({
      revisionFile: projectRevisionFile,
      plan: json(path.join(planDir, "plan.json")),
      catalog: json(path.join(planDir, "tasks.json")),
      bindings: json(path.join(planDir, "comparison-bindings.json")),
      baseProjectCommit: DIAGNOSTIC.projectCommit,
      basePlanDigest: DIAGNOSTIC.planDigest,
    });
  validateNativeProjectSelection(revisionBinding, sampleIds);
  assert.deepEqual(
    source.projectRevision ?? null,
    revisionBinding,
    "explicit source revision differs from delivery",
  );
  assert.equal(
    source.schema,
    "chainlesschain.verify01-native-task-campaign/v1",
  );
  assert.equal(source.executionSourceCommit, sourceSha);
  assert.equal(
    execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: repository,
      encoding: "utf8",
    }).trim(),
    checkerSourceSha,
  );
  assert.equal(source.projectCommit, projectCommit);
  assert.equal(source.planDigest, planDigest);
  const {
    versions,
    packageSetDigest,
    prepublication,
    bytes: manifestBytes,
  } = assertNativePackageSet(source, versionsFile);
  const packageManifest = manifestBytes
    ? JSON.parse(manifestBytes.toString("utf8"))
    : null;
  assertNativeTaskEditionPair(packageManifest, revisionBinding);
  const requireRecovery = usesNativeDeliveryRecovery(
    packageManifest,
    source.entry,
  );
  const runtimeRepair = runtimeRepairBinding(packageManifest, {
    provider: source.modelTransport?.provider,
    projectCommit,
    revisionBinding,
  });
  assert.deepEqual(source.runtimeRepair ?? null, runtimeRepair);
  const packageBinding = {
    ...(packageSetDigest ? { packageSetDigest } : {}),
    ...(prepublication ? { prepublication } : {}),
  };
  if (prepublication) {
    assertNativePrereleaseProject(prepublication, {
      provider: source.modelTransport?.provider,
      projectCommit,
      planDigest,
      revisionBinding,
      runtimeRepair,
      sampleIds,
    });
    const proof = json(artifactFile(input, "prerelease-bundle.json"));
    assert.equal(proof.sourceCommit, prepublication.sourceCommit);
    assert.equal(proof.runId, prepublication.runId);
    assert.deepEqual(proof.versions, versions);
    assert.deepEqual(proof.files, prepublication.files);
    assert.deepEqual(proof.cliSourceFiles, prepublication.cliSourceFiles);
    assert.equal(proof.published, false);
    const provenance = json(artifactFile(input, "prerelease-provenance.json"));
    verifyPrereleaseArtifactMetadata(
      prepublication,
      provenance.run,
      provenance.artifact,
    );
    const lock = json(artifactFile(input, "package-lock.json"));
    const locked = lock.packages["node_modules/chainlesschain"];
    assert.equal(locked.version, versions.cli);
    assert.equal(locked.integrity, prepublication.files.cli.integrity);
    assert.match(locked.resolved, /^file:/u);
    assert.equal(
      source.install.candidateInstallation.sourceCommit,
      prepublication.sourceCommit,
    );
    assert.equal(
      source.install.candidateInstallation.sourceFilesVerified,
      prepublication.cliSourceFiles.length,
    );
    assert.equal(source.install.candidateInstallation.published, false);
  }
  if (packageSetDigest)
    assert.equal(
      hash(fs.readFileSync(artifactFile(input, "package-set.json"))),
      packageSetDigest,
      "archived package set differs",
    );
  const selected = validateNativeSelection(
    plan,
    source,
    sampleIds,
    substituteMacosOn,
  );
  const image = JSON.parse(
    execFileSync("docker", ["image", "inspect", imageId], { encoding: "utf8" }),
  )[0];
  assert.equal(image.Id, imageId);
  assert.ok(image.RepoTags.includes(REVIEW_IMAGE));
  fs.mkdirSync(output, { recursive: true });
  const save = (file, value) => {
    const dest = path.join(output, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, JSON.stringify(value, null, 2) + "\n");
  };
  const packRoot = path.join(output, "pack"),
    pack = generateReviewPack({
      outputDir: packRoot,
      planDir,
      imageId,
      projectRevisionFile,
    });
  const review = json(path.join(packRoot, "review.json"));
  const scratch = fs.mkdtempSync(
    path.join(os.tmpdir(), "verify01-native-check-"),
  );
  const archive = path.join(scratch, "project.tar");
  execFileSync(
    "git",
    [
      "archive",
      "--format=tar",
      "--output",
      archive,
      projectCommit,
      ...nativeProjectArchivePaths(revisionBinding),
    ],
    { cwd: repository, timeout: NATIVE_ARCHIVE_PREPARATION_TIMEOUT_MS },
  );
  const frozenWorkspace = path.join(scratch, "frozen");
  fs.mkdirSync(frozenWorkspace);
  extractNativeArchive(archive, frozenWorkspace);
  const canonicalSnapshot = snapshotNativeTree(frozenWorkspace);
  let archiveContents;
  const summary = {
    schema: "chainlesschain.verify01-native-task-acceptance/v1",
    executionSourceCommit: checkerSourceSha,
    deliverySourceCommit: sourceSha,
    ...(source.verifiedRepair ? { verifiedRepair: true } : {}),
    ...(source.repairRound > 1 ? { repairRound: source.repairRound } : {}),
    projectCommit: source.projectCommit,
    planDigest: source.planDigest,
    ...(revisionBinding ? { projectRevision: revisionBinding } : {}),
    ...(runtimeRepair ? { runtimeRepair } : {}),
    versions,
    ...packageBinding,
    group: source.group,
    actualGenerationHost: {
      platform: source.platform,
      entry: source.entry,
      arch: source.actualArch,
    },
    acceptanceHost: "linux-docker",
    imageId,
    reviewDigest: pack.reviewDigest,
    ...(pack.taskEdition
      ? { taskEdition: pack.taskEdition, specsDigest: pack.specsDigest }
      : {}),
    sourceSummaryDigest: hash(
      fs.readFileSync(path.join(input, "summary.json")),
    ),
    formalSample: false,
    startedAt: new Date().toISOString(),
    samples: [],
    selectionScope: source.selectionScope ?? "full-native-group",
    ...(substituteMacosOn ? { plannedPlatform: source.plannedPlatform } : {}),
    selectedSampleIds: selected.map((sample) => sample.id),
    passed: false,
  };
  for (const sample of selected) {
    const native = source.samples.find((s) => s.sampleId === sample.id),
      task = catalog.tasks.find((t) => t.id === sample.taskId);
    const row = {
      sampleId: sample.id,
      taskId: task.id,
      kind: sample.kind,
      versions,
      ...packageBinding,
      ...(native.verifiedRepair
        ? { verifiedRepair: native.verifiedRepair }
        : {}),
      originalGenerationPassed: native.generationPassed === true,
      generationPassed: false,
      host: native.host,
      model: native.model,
      brokerStatus: native.brokerStatus,
      candidateAcceptancePassed: false,
      passed: false,
    };
    summary.samples.push(row);
    const workspace = path.join(scratch, sample.id),
      deadline = Date.now() + 20 * 60 * 1000;
    try {
      assert.equal(native.executionSourceCommit, sourceSha);
      assert.equal(native.projectCommit, projectCommit);
      assert.equal(native.planDigest, planDigest);
      assert.deepEqual(native.projectRevision ?? null, revisionBinding);
      assert.equal(native.taskId, sample.taskId);
      assert.equal(native.kind, sample.kind);
      assert.equal(native.stratum, sample.stratum);
      if (substituteMacosOn) {
        assert.equal(native.actualPlatform, substituteMacosOn);
        assert.equal(native.actualEntry, source.entry);
      }
      const streamPath = `${sample.id}/model-stream.ndjson`;
      row.generationAssessment = fs.existsSync(path.join(input, streamPath))
        ? assessNativeGeneration(
            native,
            fs.readFileSync(artifactFile(input, streamPath), "utf8"),
            source.entry,
            { requireRecovery },
          )
        : {
            passed: false,
            originalGenerationPassed: native.generationPassed === true,
            reason: "complete model stream was not captured",
          };
      row.generationPassed = row.generationAssessment.passed;
      if (native.actualEntry === source.entry) {
        const evidence = nativeMavenDnsEvidence(
          input,
          native,
          source.entry,
          output,
        );
        if (evidence) row.gradlePreparation = evidence;
      }
      const before = json(artifactFile(input, `${sample.id}/tree-before.json`)),
        after = json(artifactFile(input, `${sample.id}/tree-after.json`));
      const candidates = validateNativeCandidate(input, native, task, before, {
        deferUnchanged: true,
      });
      row.candidateDelivery = assessCandidateChanges(candidates, before);
      if (source.verifiedRepair) {
        const seeds = native.verifiedRepair?.files;
        assert.deepEqual(
          seeds?.map((s) => s.file),
          task.expectedFiles,
        );
        if (!candidates.some((c, i) => c.digest !== seeds[i].digest)) {
          row.candidateDelivery = {
            ...row.candidateDelivery,
            passed: false,
            failure:
              "correction left the independently rejected draft unchanged",
          };
        }
      }
      const scope = inspectNativeScope(before, after, task.expectedFiles, task);
      assert.deepEqual(native.changedPaths, scope.changedPaths);
      assert.equal(native.sourceScopePassed, scope.sourceScopePassed);
      row.sourceScopePassed = scope.sourceScopePassed;
      row.unexpectedChanges = scope.unexpectedChanges;
      // Candidate quality is measured against the unchanged frozen project.
      // Scope/host failures still prevent end-to-end passage independently.
      for (const c of candidates) {
        assert.equal(after[c.file]?.digest, c.digest);
        assert.equal(after[c.file]?.bytes, c.bytes.length);
      }
      const preparationTime = Math.min(
        NATIVE_ARCHIVE_PREPARATION_TIMEOUT_MS,
        deadline - Date.now(),
      );
      assert.ok(
        preparationTime > 0,
        "sample deadline expired before workspace copy",
      );
      // A reflink is copy-on-write. Fallback copies also keep sample writes
      // away from the frozen source and other samples.
      execFileSync(
        "cp",
        ["-a", "--reflink=auto", "--", frozenWorkspace, workspace],
        {
          timeout: preparationTime,
        },
      );
      assert.deepEqual(snapshotNativeTree(workspace), canonicalSnapshot);
      for (const file of task.expectedFiles) {
        assert.ok(!fs.existsSync(path.join(workspace, file)));
        fs.mkdirSync(path.dirname(path.join(workspace, file)), {
          recursive: true,
        });
        fs.writeFileSync(
          path.join(workspace, file),
          file.endsWith(".md")
            ? "<!-- Non-answer placeholder. -->\n"
            : "// Non-answer placeholder.\n",
        );
      }
      try {
        row.frozenSourceAssessment = assessFrozenBefore(
          snapshotNativeTree(workspace),
          before,
          source.platform,
          {
            get archiveBytes() {
              return (archiveContents ??= fs.readFileSync(archive));
            },
            canonicalSnapshot,
            expectedFiles: task.expectedFiles,
          },
        );
      } catch (error) {
        row.frozenSourceAssessment = {
          exact: false,
          contentVerified: false,
          failure: "native initial tree does not match canonical frozen source",
        };
        row.generationPassed = false;
        row.generationAssessment.passed = false;
        throw error;
      }
      if (!row.frozenSourceAssessment.exact) {
        row.generationPassed = false;
        row.generationAssessment.passed = false;
        row.generationAssessment.initialSourceIdentityPassed = false;
        row.generationFailure = "native-initial-filename-encoding-mismatch";
      }
      for (const file of task.expectedFiles)
        fs.unlinkSync(path.join(workspace, file));
      async function stage(name) {
        const entry = review.tasks.find((t) => t.taskId === task.id)[name],
          bytes = fs.readFileSync(path.join(packRoot, entry.path));
        assert.equal(hash(bytes), entry.digest);
        const result = await runCaptured(
          process.execPath,
          [
            "--input-type=module",
            "--eval",
            bytes.toString("utf8"),
            workspace,
            String(deadline),
          ],
          {
            cwd: packRoot,
            env: reviewEnvironment(),
            deadline,
            outputPrefix: path.join(output, sample.id, name),
          },
        );
        // A setup rejection writes a digest-bound receipt before exiting 1.
        // Interrupted or truncated processes cannot supply a valid verdict.
        const setupRejected =
          name === "setup" &&
          result.exitCode === 1 &&
          result.signal === null &&
          !result.timedOut &&
          !result.outputLimit &&
          !result.aborted &&
          !result.error &&
          result.stdout.trim().length > 0;
        assert.ok(result.ok || setupRejected, `${name} process failed`);
        const verdict = JSON.parse(result.stdout.trim());
        if (setupRejected) assert.equal(verdict.pass, false);
        assert.match(
          verdict.receipt,
          new RegExp(`^${task.id}-${name}-[a-f0-9-]+\\.json$`, "u"),
        );
        const receiptBytes = fs.readFileSync(
          artifactFile(packRoot, `acceptance-evidence/${verdict.receipt}`),
        );
        assert.equal(hash(receiptBytes), verdict.receiptDigest);
        const receipt = JSON.parse(receiptBytes);
        assert.equal(receipt.taskId, task.id);
        assert.equal(receipt.stage, name);
        assert.equal(receipt.pass, verdict.pass);
        return {
          ...verdict,
          scriptDigest: entry.digest,
          receiptPath: `pack/acceptance-evidence/${verdict.receipt}`,
          tests: receipt.tests,
          mutations: receipt.mutations,
          failedMutation: receipt.failedMutation,
          cleanupFailure: receipt.cleanupFailure,
          failure: receipt.failure,
          detail: receipt.detail,
        };
      }
      await runNativeAcceptanceStages(row, stage, () => {
        for (const c of candidates) {
          const target = path.join(workspace, c.file);
          assert.ok(!fs.existsSync(target));
          fs.writeFileSync(target, c.bytes, { flag: "wx" });
        }
      });
      attestBudgetRejection(input, output, source, summary, row, candidates);
    } catch (error) {
      row.failure = error.message;
    }
    const interruption = nativeLkOutputEvidence(
      input,
      summary,
      row,
      packageManifest,
    );
    if (interruption) row.lkOutputInterruption = interruption;
    row.finishedAt = new Date().toISOString();
    save(`${sample.id}/result.json`, row);
    save("summary.json", summary);
    console.log(
      JSON.stringify({
        sampleId: row.sampleId,
        generationPassed: row.generationPassed,
        candidateAcceptancePassed: row.candidateAcceptancePassed,
        passed: row.passed,
        failure: row.failure,
      }),
    );
  }
  summary.passed =
    summary.samples.length === selected.length &&
    summary.samples.every((s) => s.passed);
  summary.finishedAt = new Date().toISOString();
  save("summary.json", summary);
  // The runner temp area and its untrusted candidates are retained for this job's lifetime only.
  return summary;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { values } = parseArgs({
    options: {
      "input-dir": { type: "string" },
      "output-dir": { type: "string" },
      "source-sha": { type: "string" },
      "checker-source-sha": { type: "string" },
      "image-id": { type: "string" },
      samples: { type: "string" },
      "versions-file": { type: "string" },
      "project-revision-file": { type: "string" },
      "substitute-macos-on": { type: "string" },
    },
  });
  checkNativeCampaign({
    inputDir: values["input-dir"],
    outputDir: values["output-dir"],
    sourceSha: values["source-sha"],
    checkerSourceSha: values["checker-source-sha"],
    imageId: values["image-id"],
    substituteMacosOn: values["substitute-macos-on"],
    sampleIds: parseNativeSampleIds(values.samples),
    versionsFile: values["versions-file"],
    projectRevisionFile: values["project-revision-file"],
  })
    .then((r) => {
      if (!r.passed) process.exitCode = 1;
    })
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });
}
