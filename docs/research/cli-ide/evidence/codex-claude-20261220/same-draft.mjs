// Read previously captured Actions artifacts only. Never run a submitted file.
// Usage: node same-draft.mjs [directory containing verify01-errata21-* folders]
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deliveredPreflightStatus } from "../../../../../packages/cli/scripts/verify01-native-candidate-preflight.mjs";

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const local = resolve(process.argv[2] ?? join(root, ".tmp"));
const ledger = JSON.parse(
  readFileSync(
    join(
      root,
      "docs/research/cli/evidence/release192-public/verify01-verdicts.json",
    ),
  ),
);
const hash = (file) =>
  "sha256:" + createHash("sha256").update(readFileSync(file)).digest("hex");
const manifest = join(
  root,
  "docs/research/cli/verify01-package-sets/2026-12-18-lk-candidate191-errata21-v8.json",
);
assert.equal(hash(manifest), ledger.packageSetDigest);
const policy = JSON.parse(readFileSync(manifest)).nativeDeliveryRecovery;
const summaries = (name) => {
  const dir = join(local, "verify01-errata21-" + name);
  return existsSync(dir)
    ? readdirSync(dir)
        .map((d) => join(dir, d))
        .filter((d) => existsSync(join(d, "summary.json")))
    : [];
};
const load = (dir) => JSON.parse(readFileSync(join(dir, "summary.json")));
const result = {
  source: ledger.source,
  project: ledger.projectCommit,
  taskReview: ledger.specsDigest,
  packageSet: ledger.packageSetDigest,
  policy,
  run: ledger.runUrl,
  newExecutions: 0,
  historicalPreflightDurationMs: null,
  rounds: {},
};
for (const [round, deliveryDirs, acceptance] of [
  ["firstPass", ["focused-first-deliveries"], "first-acceptance"],
  ["firstCorrection", ["repair-deliveries"], "repair-acceptance"],
  [
    "secondCorrection",
    ["second-fail-deliveries", "second-passed-deliveries"],
    "second-acceptance",
  ],
]) {
  const deliveries = new Map();
  for (const dir of deliveryDirs.flatMap(summaries)) {
    const summary = load(dir);
    assert.equal(summary.samples.length, 1);
    const [sample] = summary.samples;
    assert(!deliveries.has(sample.sampleId));
    deliveries.set(sample.sampleId, { dir, summary, sample });
  }
  const checks = new Map(
    summaries(acceptance).map((dir) => {
      const summary = load(dir);
      return [summary.samples[0].sampleId, { dir, summary }];
    }),
  );
  const rows = [];
  for (const { sampleId, checkReceiptDigest, outcome } of ledger[round]
    .verdicts) {
    if (!deliveries.has(sampleId)) continue;
    const { dir, summary, sample } = deliveries.get(sampleId);
    const verified = checks.get(sampleId);
    assert(verified);
    assert.equal(
      verified.summary.sourceSummaryDigest,
      hash(join(dir, "summary.json")),
    );
    for (const item of [summary, verified.summary]) {
      assert.equal(item.executionSourceCommit, ledger.source);
      assert.equal(item.projectCommit, ledger.projectCommit);
      assert.equal(item.packageSetDigest, ledger.packageSetDigest);
      assert.equal(item.projectRevision.taskReviewDigest, ledger.specsDigest);
    }
    assert.equal(sample.recoveryPolicy, policy);
    const [accept] = verified.summary.samples;
    assert.equal(checkReceiptDigest, accept.check.receiptDigest);
    assert.match(
      accept.check.receiptPath,
      /^pack\/acceptance-evidence\/verify-\d+-check-[a-f0-9-]+\.json$/u,
    );
    assert.equal(
      checkReceiptDigest,
      hash(join(verified.dir, accept.check.receiptPath)),
    );
    assert.equal(accept.check.pass, outcome === "passed");
    assert(sample.candidates.length > 0);
    assert.deepEqual(
      sample.candidates.map((c) => [c.file, c.digest]),
      accept.candidateDelivery.files.map((f) => [f.file, f.candidateDigest]),
    );
    for (const file of sample.candidates) {
      assert.equal(file.path, sampleId + "/candidate/" + file.file);
      assert.match(
        file.file,
        /^(?:[\w.-]+\/)*[\w.-]+\.(?:test|spec)\.[cm]?js$/u,
      );
      assert(!file.file.split("/").includes(".."));
      assert.equal(file.digest, hash(join(dir, file.path)));
    }
    const preflight = sample.candidatePreflight;
    const status = deliveredPreflightStatus(preflight, sample.candidates);
    assert.equal(status, preflight.deliveryStatus ?? "unchecked");
    rows.push({
      sampleId,
      platform: sample.actualPlatform,
      entry: sample.actualEntry,
      candidateDigests: sample.candidates.map((c) => c.digest),
      sourceSummaryDigest: verified.summary.sourceSummaryDigest,
      checkReceiptDigest,
      historicalPreflight: status,
      ...(status === "unchecked" ? { reason: preflight.status } : {}),
      outcome,
    });
  }
  const checked = rows.filter((r) =>
    ["passed", "candidate-failed"].includes(r.historicalPreflight),
  );
  const failed = checked.filter((r) => r.outcome === "failed");
  const passed = checked.filter((r) => r.outcome === "passed");
  result.rounds[round] = {
    slots: ledger[round].verdicts.length,
    missingDelivery: ledger[round].verdicts
      .filter((r) => !deliveries.has(r.sampleId))
      .map((r) => r.sampleId),
    available: rows.length,
    unchecked: rows.length - checked.length,
    paired: checked.length,
    knownFailures: failed.length,
    detected: failed.filter((r) => r.historicalPreflight === "candidate-failed")
      .length,
    knownPasses: passed.length,
    falseRejections: passed.filter(
      (r) => r.historicalPreflight === "candidate-failed",
    ).length,
    rows,
  };
}
console.log(JSON.stringify(result, null, 2));
