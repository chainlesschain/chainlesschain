// Compare the same native tasks. Keep scoring in the independent receipt ledger.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import assert from "node:assert/strict";
import { reviewSpecsForTaskEdition } from "../../../../../packages/cli/scripts/verify01-review-specs.mjs";

function load(directory) {
  const read = (name) => readFileSync(join(directory, name), "utf8");
  const verdicts = JSON.parse(read("verify01-verdicts.json"));
  const usage = read("verify01-usage.csv")
    .replace(/^\uFEFF/u, "")
    .replace(/\r\n/gu, "\n");
  assert.equal(
    "sha256:" + createHash("sha256").update(usage).digest("hex"),
    verdicts.requests.lfDigest,
  );
  const rows = new Map();
  for (const line of usage.trimEnd().split("\n").slice(1)) {
    const [run, sample, round, , , , , , , input, output, total] =
      line.split(",");
    const key = [run, sample, round].join("/");
    const row = rows.get(key) ?? {
      input: 0,
      output: 0,
      total: 0,
      physical: 0,
      unknown: 0,
    };
    row.physical++;
    if (!total) row.unknown++;
    else {
      assert.ok(input && output);
      assert.ok(Number(input) + Number(output) <= Number(total));
      row.total += Number(total);
      row.input += Number(input);
      row.output += Number(output);
    }
    rows.set(key, row);
  }
  const slots = new Map();
  for (const a of verdicts.attempts) {
    if (!["passed", "failed"].includes(a.outcome)) continue;
    const key = [a.run, a.id, a.round].join("/");
    const cost = rows.get(key) ?? {
      input: 0,
      output: 0,
      total: 0,
      physical: 0,
      unknown: 0,
    };
    assert.equal(cost.physical, a.usage.physical);
    assert.equal(cost.total, a.usage.verifiedKnownTokens);
    const slot = slots.get(a.id) ?? [];
    assert.equal(slot.length, a.round);
    if (a.round) assert.equal(slot.at(-1).outcome, "failed");
    slot.push({ ...a, cost });
    slots.set(a.id, slot);
  }
  return { slots, verdicts };
}
const previous = load(
  process.argv[2] || join(import.meta.dirname, "../codex-claude-20261220"),
);
const current = load(process.argv[3] || import.meta.dirname);
const before = previous.verdicts,
  after = current.verdicts;
assert.equal(before.projectCommit, after.projectCommit);
// Errata are part of the projected plan. Verify each plan against the
// archived package set and revision before matching the unchanged slots.
function boundPlan(data, manifestName) {
  function checkedFile(file, expectedDigest) {
    const raw = readFileSync(file, "utf8").replace(/\r\n/gu, "\n");
    assert.equal(
      "sha256:" + createHash("sha256").update(raw).digest("hex"),
      expectedDigest,
    );
    return JSON.parse(raw);
  }
  const set = checkedFile(
    join(
      import.meta.dirname,
      "../../../cli/verify01-package-sets",
      manifestName,
    ),
    data.packageSetDigest,
  );
  const { cohort, prepublication, versions } = set;
  assert.deepEqual(versions, data.versions);
  assert.deepEqual(prepublication.comparisonProject, {
    commit: data.projectCommit,
    planDigest: data.planDigest,
  });
  const revision = checkedFile(
    join(import.meta.dirname, "../../../../..", cohort.projectSelection),
    data.revisionDigest,
  );
  for (const key of [
    "taskEdition",
    "taskErrata",
    "taskReviewDigest",
    "projectCommit",
  ]) {
    assert.equal(revision[key], data[key]);
    assert.equal(cohort[key], data[key]);
  }
  const samples = [
    ...new Set([...data.attempts, ...data.interrupted].map((a) => a.id)),
  ].sort();
  assert.equal(samples.length, 45);
  assert.deepEqual(samples, [...revision.selectedSampleIds].sort());
  return {
    samples,
    parent: revision.parentPlanDigest,
    provider: cohort.provider,
    model: cohort.model,
    endpoint: cohort.endpoint,
  };
}
assert.deepEqual(
  boundPlan(
    before,
    "2026-12-20-lk-candidate194-errata23-v8-three-corrections.json",
  ),
  boundPlan(
    after,
    "2026-12-22-lk-candidate196-errata25-v8-three-corrections.json",
  ),
);
assert.deepEqual(before.executionBudgets, after.executionBudgets);
assert.equal(before.taskEdition, after.taskEdition);
const specs = (data) =>
  reviewSpecsForTaskEdition(data.taskEdition, data.taskErrata);
const lookup = new Map(specs(before).map((s) => [s.taskId, JSON.stringify(s)]));
const revised = specs(after)
  .filter((s) => JSON.stringify(s) !== lookup.get(s.taskId))
  .map((s) => s.taskId);
const base = new Set(
  [before, after].flatMap((v) =>
    [...v.attempts, ...v.interrupted].map((a) => a.id),
  ),
);
const paired = [],
  unpaired = [],
  changed = [];
for (const id of [...base].sort()) {
  const old = previous.slots.get(id),
    cur = current.slots.get(id);
  if (revised.includes((old || cur)?.[0]?.task)) {
    changed.push(id);
    continue;
  }
  if (
    !old ||
    !cur ||
    ["entry", "platform", "task"].some((k) => old[0][k] !== cur[0][k])
  ) {
    unpaired.push(id);
    continue;
  }
  paired.push(id);
}
function median(values) {
  const a = values.filter(Number.isFinite).sort((a, b) => a - b);
  return a.length
    ? (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2
    : null;
}
function metrics(list, data) {
  const series = list.map((id) => data.slots.get(id));
  const first = series.map((rows) => rows[0]),
    all = series.flat();
  const costs = (rows) => ({
    physical: rows.reduce((n, r) => n + r.cost.physical, 0),
    knownInput: rows.reduce((n, r) => n + r.cost.input, 0),
    knownOutput: rows.reduce((n, r) => n + r.cost.output, 0),
    knownTotal: rows.reduce((n, r) => n + r.cost.total, 0),
    unknown: rows.reduce((n, r) => n + r.cost.unknown, 0),
  });
  return {
    n: first.length,
    firstPass: first.filter((r) => r.outcome === "passed").length,
    finalPass: series.filter((s) => s.at(-1).outcome === "passed").length,
    corrections: all.length - first.length,
    firstCost: costs(first),
    allCost: costs(all),
    medianFirstReadyMs: median(first.map((r) => r.delivery.readyMs)),
    medianRequestsToWrite: median(
      first.map((r) => r.delivery.requestsBeforeWrite),
    ),
    medianFirstInput: median(
      first.filter((r) => !r.cost.unknown).map((r) => r.cost.input),
    ),
  };
}
function compare(ids) {
  const switched = (from) =>
    ids.filter(
      (id) =>
        previous.slots.get(id)[0].outcome === from &&
        current.slots.get(id)[0].outcome !== from,
    );
  return {
    before: metrics(ids, previous),
    after: metrics(ids, current),
    gained: switched("failed"),
    lost: switched("passed"),
  };
}
const groups = Object.fromEntries(
  ["cli", "vscode", "jetbrains", "maintenance", "first-run"].map((group) => [
    group,
    compare(
      paired.filter((id) =>
        group === "first-run"
          ? id.startsWith("first-run-")
          : group === "maintenance"
            ? id.startsWith("verify-")
            : current.slots.get(id)[0].entry === group,
      ),
    ),
  ]),
);
console.log(
  JSON.stringify(
    { revised, changed, unpaired, paired: compare(paired), groups },
    null,
    2,
  ),
);
