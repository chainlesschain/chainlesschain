// Reconcile the directed receipts in this directory. Never emits a release verdict.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const here = new URL("./", import.meta.url);
const repo = new URL("../../../../../", here);
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const outcome = (row) => row.interruption?.adjudicatedAs ?? row.outcome;
const isScored = (row) => ["passed", "failed"].includes(outcome(row));
const slotKey = (row) => [row.packageSetDigest, row.sampleId].join("/");
const count = (rows, verdict) =>
  rows.filter((row) => outcome(row) === verdict).length;
function totals(rows) {
  const passed = count(rows, "passed"),
    failed = count(rows, "failed");
  return {
    passed,
    failed,
    scored: passed + failed,
    external: count(rows, "external"),
    unresolved: count(rows, "unresolved"),
  };
}

export function tally(ledgers) {
  const receipts = new Map(),
    slots = new Map(),
    packages = new Map();
  for (const { packageSource, samples } of ledgers) {
    for (const row of samples) {
      const key = [row.acceptanceArtifact, row.sampleId].join("/");
      if (receipts.has(key)) {
        assert.deepEqual(
          row,
          receipts.get(key),
          "conflicting copies of " + key,
        );
        continue;
      }
      assert.ok(
        ["passed", "failed", "unresolved", "external"].includes(outcome(row)),
      );
      assert.ok([0, 1, 2].includes(row.round));
      assert.equal(row.passed, outcome(row) === "passed");
      assert.ok(Number.isFinite(Date.parse(row.finishedAt)));
      receipts.set(key, row);
      if (!packages.has(row.packageSetDigest))
        packages.set(row.packageSetDigest, packageSource);
      assert.equal(packages.get(row.packageSetDigest), packageSource);
      const slot = slotKey(row);
      if (!slots.has(slot)) slots.set(slot, []);
      slots.get(slot).push(row);
    }
  }
  const rows = [...receipts.values()].sort(
    (a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt),
  );
  const failures = new Set(),
    restored = new Set(),
    corrected = new Set();
  const latest = [];
  for (const attempts of slots.values()) {
    let previous;
    for (const row of attempts.sort(
      (a, b) =>
        a.round - b.round ||
        Number(isScored(a)) - Number(isScored(b)) ||
        a.run - b.run,
    )) {
      if (row.round > 0) {
        assert.equal(previous?.round, row.round - 1);
        assert.equal(previous.outcome, "failed");
        assert.ok(previous.checkerReceipt);
        assert.equal(row.previousReceipt, previous.checkerReceipt);
        assert.deepEqual(row.host, previous.host);
      } else assert.equal(previous, undefined);
      if (isScored(row)) previous = row;
    }
    latest.push(previous ?? attempts.at(-1));
  }
  for (const row of rows) {
    if (outcome(row) === "failed") failures.add(row.sampleId);
    if (row.passed && failures.has(row.sampleId)) restored.add(row.sampleId);
    if (row.passed && row.round > 0) corrected.add(row.sampleId);
  }
  return {
    attempts: totals(rows),
    rounds: [0, 1, 2].map((round) =>
      totals(rows.filter((row) => row.round === round)),
    ),
    passedAfterFailure: [...restored].sort(),
    correctedInSamePackage: [...corrected].sort(),
    candidates: [...packages].map(([digest, source]) => {
      const results = latest.filter((r) => r.packageSetDigest === digest);
      return {
        source: source.slice(0, 10),
        observedSlots: results.length,
        ...totals(results),
      };
    }),
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const ledgers = readdirSync(here)
    .filter((f) => /-v[78]\.json$/u.test(f))
    .map((f) => {
      const ledger = json(new URL(f, here));
      assert.equal(
        json(new URL(ledger.packageSet, repo)).prepublication.sourceCommit,
        ledger.packageSource,
      );
      return ledger;
    });
  console.log(JSON.stringify(tally(ledgers), null, 2));
}
