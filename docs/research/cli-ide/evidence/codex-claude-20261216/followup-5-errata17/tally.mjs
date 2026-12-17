// Recompute one package at a time from independently collected receipts.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const file = new URL(process.argv[2] ?? "results.json", import.meta.url);
const ledger = JSON.parse(readFileSync(file));
const bytes = readFileSync(
  new URL("../../../../../../" + ledger.packageSet, import.meta.url),
);
const digest = "sha256:" + createHash("sha256").update(bytes).digest("hex");
assert.equal(
  JSON.parse(bytes).prepublication.sourceCommit,
  ledger.packageSource,
);
const original = ledger.samples.filter((x) => x.round === 0);
const slots = new Map(original.map((x) => [x.sampleId, x]));
const checked = new Map();
const artifacts = new Set();
const rounds = [0, 1, 2].map(() => []);
const latest = new Map();
const scored = (x) => ["passed", "failed"].includes(x.outcome);

for (const row of ledger.samples.toSorted((a, b) => a.round - b.round)) {
  const first = slots.get(row.sampleId);
  assert.ok(first);
  assert.equal(row.project, original[0].project);
  assert.equal(row.packageSetDigest, digest);
  assert.equal(row.plannedPlatform, first.plannedPlatform);
  assert.deepEqual(row.host, first.host);
  assert.equal(
    row.host.entry,
    row.sampleId === "verify-09" ? "jetbrains" : "cli",
  );
  assert.equal(
    row.plannedPlatform,
    row.sampleId === "verify-04" ? "linux" : "darwin",
  );
  assert.equal(row.passed, row.outcome === "passed");
  assert.equal(row.usage.length, row.broker.complete);
  assert.ok(
    row.broker.complete <= row.broker.physical && row.broker.physical <= 72,
  );
  assert.ok(!artifacts.has(row.acceptanceArtifact));
  artifacts.add(row.acceptanceArtifact);
  for (const value of [
    row.deliveryDigest,
    row.acceptanceDigest,
    row.acceptanceSummary,
  ]) {
    assert.match(value, /^sha256:[a-f0-9]{64}$/);
  }
  if (row.round > 0) {
    const prior = checked.get(row.sampleId + "/" + (row.round - 1));
    assert.equal(prior?.outcome, "failed");
    assert.equal(row.previousReceipt, prior.checkerReceipt);
  }
  rounds[row.round].push(row);
  if (scored(row)) {
    const key = row.sampleId + "/" + row.round;
    assert.ok(!checked.has(key), "Duplicate score " + key);
    assert.match(row.checkerReceipt, /^sha256:[a-f0-9]{64}$/);
    assert.equal(row.checked, row.passed);
    checked.set(key, row);
    latest.set(row.sampleId, row);
  } else if (!latest.has(row.sampleId)) latest.set(row.sampleId, row);
}

function count(rows) {
  const passed = rows.filter((x) => x.passed).length;
  const n = rows.filter(scored).length;
  const external = rows.filter((x) => x.outcome === "external").length;
  return {
    passed,
    failed: n - passed,
    scored: n,
    rate: n ? passed / n : null,
    external,
    pending: rows.length - n - external,
  };
}
const result = [...latest.values()];
console.log(
  JSON.stringify(
    {
      packageSource: ledger.packageSource,
      receipts: artifacts.size,
      rounds: rounds.map(count),
      total: count(result),
      slots: slots.size,
      unresolved: result
        .filter((x) => !x.passed)
        .map((x) => [x.sampleId, x.round, x.outcome]),
    },
    null,
    2,
  ),
);
