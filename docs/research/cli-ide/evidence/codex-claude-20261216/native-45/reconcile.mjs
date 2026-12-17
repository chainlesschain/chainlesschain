// Recompute this round from extracted acceptance artifacts, without model calls.
// Paths under the supplied root are <run>/verified-round-<round>/<artifact>/.
// The hosted publication checks remain separate.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  collectNativeAcceptance,
  loadAcceptanceProject,
  verifiedRepairOutcome,
} from "../../../../../../packages/cli/scripts/verify01-native-acceptance-report.mjs";
import { loadNativePackageSet } from "../../../../../../packages/cli/scripts/verify01-native-task-campaign.mjs";

const here = fileURLToPath(new URL("./", import.meta.url));
const json = (name) => JSON.parse(readFileSync(join(here, name), "utf8"));
const initial = json("results.json");
const interruptions = json("interruptions.json");
const review = json("recheck-16999910724.json");
const recheck = json("recheck-16995092146.json");
const { plan, revisionBinding } = loadAcceptanceProject(
  initial.projectRevision,
);
const packages = loadNativePackageSet(initial.packageSet);
assert.equal(
  JSON.parse(packages.bytes).prepublication.sourceCommit,
  initial.packageSource,
);
assert.equal(interruptions.packageSet, initial.packageSet);
assert.equal(plan.samples.length, 45);

// A revised checker can establish a separate verdict on an existing draft.
// It cannot add a delivery or a passing slot to the original campaign.
function recheckExisting(root, original, row) {
  assert.equal(row.round, 0);
  assert.equal(row.originalRun, original.run);
  assert.equal(row.originalAcceptanceArtifact, original.acceptanceArtifact);
  assert.equal(row.originalCheckerReceipt, original.checkerReceipt);
  for (const key of [
    "deliverySource",
    "deliveryArtifact",
    "deliveryDigest",
    "sourceSummary",
    "packageSetDigest",
    "files",
    "plannedPlatform",
    "host",
    "usage",
  ])
    assert.deepEqual(row[key], original[key]);
  const inputDir = join(
    root,
    String(row.run),
    "verified-round-0",
    String(row.acceptanceArtifact),
  );
  const bytes = readFileSync(join(inputDir, "summary.json"));
  assert.equal(
    "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    row.acceptanceSummary,
  );
  assert.equal(JSON.parse(bytes).sourceSummaryDigest, original.sourceSummary);
  const report = collectNativeAcceptance({
    inputDir,
    source: row.executionSource,
    deliverySource: original.deliverySource,
    packages,
    plan,
    revisionBinding,
    sampleIds: [row.sampleId],
    substituteMacos: true,
  });
  assert.ok(report.complete);
  const [verified] = report.samples;
  assert.equal(verified.checkReceiptDigest, row.checkerReceipt);
  assert.equal(verified.passed, row.passed);
  return {
    sampleId: row.sampleId,
    original: original.acceptanceArtifact,
    recheck: row.acceptanceArtifact,
    passed: verified.passed,
  };
}

export function reconcile(root) {
  const attempts = [
    initial,
    ...readdirSync(here)
      .filter((f) => /^recovery-\d+\.json$/u.test(f))
      .map(json),
  ].sort((a, b) => a.nativeRun - b.nativeRun);
  const rounds = [new Map(), new Map(), new Map()];
  const seen = new Set(),
    replacements = [],
    corrections = [];
  const blocked = new Map(
    interruptions.attempts.map((i) => [i.deliveryArtifact, i]),
  );
  let reviewed = 0;
  for (const batch of attempts) {
    assert.equal(batch.packageSource, initial.packageSource);
    assert.equal(batch.packageSet, initial.packageSet);
    assert.equal(batch.projectRevision, initial.projectRevision);
    for (const row of batch.samples) {
      const {
        sampleId,
        round,
        acceptanceArtifact: artifact,
        run,
        executionSource: source,
      } = row;
      assert.equal(run, batch.nativeRun);
      assert.ok([0, 1, 2].includes(round));
      assert.ok([run, artifact].every(Number.isSafeInteger));
      assert.ok(!seen.has(artifact));
      seen.add(artifact);
      assert.equal(source, row.deliverySource);
      // A separate operator revision could re-open only this bound second correction.
      if (run === review.secondCorrectionRun) {
        assert.equal(source, review.reviewerCommit);
        assert.equal(sampleId, review.sampleId);
        assert.equal(round, 2);
        assert.equal(row.previousReceipt, review.checkerReceipt);
      } else assert.equal(source, interruptions.source);
      const inputDir = join(
        root,
        String(run),
        "verified-round-" + round,
        String(artifact),
      );
      const bytes = readFileSync(join(inputDir, "summary.json"));
      assert.equal(
        "sha256:" + createHash("sha256").update(bytes).digest("hex"),
        row.acceptanceSummary,
      );
      const summary = JSON.parse(bytes);
      assert.deepEqual(summary.actualGenerationHost, row.host);
      assert.equal(summary.sourceSummaryDigest, row.sourceSummary);
      assert.equal(
        summary.plannedPlatform ?? row.host.platform,
        row.plannedPlatform,
      );
      assert.equal(summary.packageSetDigest, row.packageSetDigest);
      const report = collectNativeAcceptance({
        inputDir,
        source,
        packages,
        plan,
        revisionBinding,
        sampleIds: [sampleId],
        substituteMacos: true,
        assisted: round > 0,
        repairRound: round || 1,
      });
      assert.ok(report.complete);
      const [verified] = report.samples;
      assert.equal(verified.sampleId, sampleId);
      assert.equal(verified.checkReceiptDigest, row.checkerReceipt ?? null);
      assert.equal(verified.passed, row.passed);
      if (artifact === review.acceptanceArtifact) {
        assert.equal(row.outcome, "unresolved");
        assert.equal(verified.outcome, "failed");
        assert.equal(row.checkerReceipt, review.checkerReceipt);
        assert.equal(row.files[0].candidateDigest, review.draftDigest);
        reviewed++;
      } else assert.equal(verified.outcome, row.outcome);
      if (round) {
        const previous = rounds[round - 1].get(sampleId);
        assert.equal(previous?.verified.outcome, "failed");
        assert.deepEqual(previous.row.host, row.host);
        assert.equal(previous.row.checkerReceipt, row.previousReceipt);
        corrections.push({
          sampleId,
          round,
          artifact,
          passed: verified.passed,
        });
      }
      const prior = rounds[round].get(sampleId);
      if (prior) {
        assert.equal(prior.verified.outcome, "external");
        const interrupted = blocked.get(prior.row.deliveryArtifact);
        assert.equal(interrupted?.originalSampleId, sampleId);
        assert.equal(interrupted.deliveryDigest, prior.row.deliveryDigest);
        assert.equal(interrupted.round, round);
        assert.deepEqual(prior.row.host, row.host);
        assert.equal(prior.row.plannedPlatform, row.plannedPlatform);
        replacements.push({
          sampleId,
          round,
          original: prior.row.acceptanceArtifact,
          replacement: artifact,
        });
        blocked.delete(prior.row.deliveryArtifact);
      } else if (round === 0) assert.equal(run, initial.nativeRun);
      rounds[round].set(sampleId, { row, verified });
    }
  }
  assert.equal(reviewed, 1);
  assert.equal(blocked.size, 0);
  assert.equal(rounds[0].size, 45);
  const reports = rounds.map((m) => {
    const samples = Array.from(m.values(), (v) => v.verified);
    return {
      samples,
      complete: true,
      total: samples.length,
      passed: samples.filter((s) => s.passed).length,
    };
  });
  const score = verifiedRepairOutcome(...reports);
  const firstPass = verifiedRepairOutcome(reports[0], {
    samples: [],
    complete: true,
  }).afterFirstCorrectionScoring;
  const remaining = reports[0].samples
    .filter(
      (s) =>
        !s.passed &&
        !score.corrected.includes(s.sampleId) &&
        !score.secondCorrected.includes(s.sampleId),
    )
    .map((s) => s.sampleId);
  assert.equal(
    remaining.length,
    45 - score.afterSecondCorrectionScoring.passed,
  );
  return {
    source: initial.packageSource,
    receiptCount: seen.size,
    firstPass,
    one: score.firstCorrectionScoring,
    two: score.secondCorrectionScoring,
    current: score.afterSecondCorrectionScoring,
    remaining,
    replacements,
    corrections,
    independentRechecks: recheck.samples.map((row) => {
      assert.ok(!seen.has(row.acceptanceArtifact));
      return recheckExisting(root, rounds[0].get(row.sampleId).row, row);
    }),
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  assert.ok(
    process.argv[2],
    "Provide the local directory containing the extracted run artifacts",
  );
  console.log(JSON.stringify(reconcile(resolve(process.argv[2])), null, 2));
}
