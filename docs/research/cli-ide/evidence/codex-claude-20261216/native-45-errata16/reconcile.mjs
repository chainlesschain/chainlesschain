// Recompute the 45 slots from the exported independent receipts. No live model calls.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const original = read("results.json");
const extra = read("recoveries.json");
const { attempts } = read("external.json");
assert.equal(original.packageSet, extra.packageSet);
assert.equal(original.packageSource, extra.packageSource);
const all = [...original.samples, ...extra.samples];
const references = new Set();
const originals = original.samples.filter((x) => x.round === 0);
const failed = (x) => x.outcome === "failed";
const attributable = (x) => failed(x) || x.outcome === "passed";
const key = (x) => x.sampleId + "/" + x.round;
const graded = new Map();
assert.equal(new Set(originals.map((x) => x.sampleId)).size, 45);
assert.equal(originals.length, 45);
for (const record of all) {
  const first = originals.find((s) => s.sampleId === record.sampleId);
  assert.ok(first);
  assert.equal(record.packageSetDigest, originals[0].packageSetDigest);
  assert.equal(record.project, originals[0].project);
  assert.deepEqual(record.host, first.host);
  assert.equal(record.plannedPlatform, first.plannedPlatform);
  assert.ok(record.round >= 0 && record.round <= 2);
  assert.ok(!references.has(record.acceptanceArtifact));
  references.add(record.acceptanceArtifact);
  assert.equal(record.passed, record.outcome === "passed");
  if (record.passed) assert.equal(record.checked, true);
  for (const digest of [
    record.deliveryDigest,
    record.acceptanceDigest,
    record.acceptanceSummary,
  ]) {
    assert.match(digest, /^sha256:[a-f0-9]{64}$/u);
  }
  if (record.outcome === "external") {
    const item = attempts.find(
      (x) => x.deliveryArtifact === record.deliveryArtifact,
    );
    assert.equal(item.originalSampleId, record.sampleId);
    assert.equal(item.platform, record.host.platform);
    assert.equal(item.entry, record.host.entry);
    assert.equal(item.round, record.round);
    assert.equal(item.reason, record.generationFailure);
    assert.equal(item.deliveryDigest, record.deliveryDigest);
    assert.equal(item.requests, record.broker.physical);
    assert.equal(item.complete, record.broker.complete);
    if (item.replacementAcceptanceArtifact) {
      const retry = extra.samples.find(
        (x) => x.acceptanceArtifact === item.replacementAcceptanceArtifact,
      );
      assert.equal(retry.run, item.replacementRun);
      assert.equal(retry.sampleId, item.replacementSampleId);
      assert.equal(retry.deliveryArtifact, item.replacementDeliveryArtifact);
      assert.equal(key(retry), key(record));
      assert.equal(retry.previousReceipt, record.previousReceipt);
    }
  }
  if (attributable(record)) {
    assert.ok(!graded.has(key(record)), "double score for " + key(record));
    assert.ok(record.checkerReceipt);
    graded.set(key(record), record);
  }
}
assert.equal(
  attempts.length,
  all.filter((x) => x.outcome === "external").length,
);
for (const row of all.filter((x) => x.round > 0)) {
  const previous = graded.get(key({ ...row, round: row.round - 1 }));
  assert.ok(previous && failed(previous));
  assert.equal(row.previousReceipt, previous.checkerReceipt);
}
function tally(records) {
  const passed = records.filter((x) => x.passed).length;
  const scored = records.filter(attributable).length;
  const external = records.filter((x) => x.outcome === "external").length;
  return {
    passed,
    failed: scored - passed,
    scored,
    external,
    pending: records.length - scored - external,
    rate: scored ? passed / scored : null,
  };
}
function cumulative(records) {
  const states = new Map();
  for (const row of records.toSorted((a, b) => a.round - b.round)) {
    if (!states.has(row.sampleId) || attributable(row))
      states.set(row.sampleId, row);
  }
  return [...states.values()];
}
for (const [i, expected] of [
  original.firstPass,
  original.firstCorrectionScoring,
  original.secondCorrectionScoring,
].entries()) {
  assert.deepEqual(
    tally(original.samples.filter((x) => x.round === i)),
    expected,
  );
}
assert.deepEqual(
  tally(cumulative(original.samples)),
  original.afterSecondCorrectionScoring,
);
const complete = cumulative(all);
const groups = [0, 1, 2].map((i) => tally(all.filter((x) => x.round === i)));
console.log(
  JSON.stringify(
    {
      receipts: all.length,
      rounds: groups,
      totals: tally(complete),
      firstRun: tally(
        complete.filter((x) => x.sampleId.startsWith("first-run-")),
      ),
      maintenance: tally(
        complete.filter((x) => x.sampleId.startsWith("verify-")),
      ),
      open: complete
        .filter((x) => !x.passed)
        .map((x) => [x.sampleId, x.round, x.outcome]),
      interruptions: attempts.length,
    },
    null,
    2,
  ),
);
