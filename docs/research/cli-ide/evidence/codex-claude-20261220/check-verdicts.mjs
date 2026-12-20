// node check-verdicts.mjs [directory | verdicts.json [usage.csv]]
// Checks the two public exports for consistency. Original ZIP contents and
// checker signatures cannot be verified from these aggregate records alone.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const target = process.argv[2] ?? import.meta.dirname;
const file = statSync(target).isDirectory()
  ? join(target, "verify01-verdicts.json")
  : target;
const read = (p) => readFileSync(p, "utf8").replace(/^\uFEFF/u, "");
const v = JSON.parse(read(file));
const csv = read(
  process.argv[3] ?? join(dirname(file), "verify01-usage.csv"),
).replace(/\r\n/gu, "\n");
assert.equal(
  "sha256:" + createHash("sha256").update(csv).digest("hex"),
  v.requests.lfDigest,
);
const [header, ...lines] = csv.trimEnd().split("\n");
assert.equal(
  header,
  "run,sample,round,request,retryOf,mode,http,error,elapsedMs,inputTokens,completionTokens,totalTokens",
);
assert.equal(lines.length, v.requests.rows);
const same = assert.deepEqual;
const digest = (value) => assert.match(value, /^sha256:[a-f0-9]{64}$/u);
const key = (a) => [a.run, a.id, a.round].join("/");
const scored = (a) => a?.outcome === "passed" || a?.outcome === "failed";
const tally = (list, field) =>
  Object.fromEntries(
    [...Map.groupBy(list, field)].map(([k, g]) => [k, g.length]),
  );
const sum = (list, field) => list.reduce((n, a) => n + a[field], 0);
const warnings = new Set();
const integer = (s) => {
  assert.match(s, /^\d+$/u);
  assert(Number.isSafeInteger(Number(s)));
  return Number(s);
};
const limitCode = "DIAGNOSTIC_LK_OUTPUT_LIMIT_EXCEEDED";
const ledger = new Map();
for (const line of lines) {
  const cells = line.split(",");
  assert.equal(cells.length, 12);
  const [run, id, round, n, retry, mode, http, error, ms, ...tokens] = cells;
  const k = key({ run, id, round });
  const list = ledger.get(k) ?? [];
  assert.equal(integer(n), list.length + 1, k);
  if (retry) assert(integer(retry) > 0 && Number(retry) < Number(n), k);
  if (ms) integer(ms);
  if (http) integer(http);
  assert(["sse", "json"].includes(mode), k);
  const known = tokens.some(Boolean);
  const [input, completion, total] = known ? tokens.map(integer) : [0, 0, 0];
  // A provider may include additional reasoning tokens in total_tokens.
  assert(input + completion <= total, k);
  list.push({
    request: Number(n),
    retry,
    error,
    known,
    input,
    completion,
    total,
  });
  ledger.set(k, list);
}
const requests = new Map();
const seen = new Set();
const all = [...v.attempts, ...v.interrupted];
for (const a of all) {
  const k = key(a);
  assert(!seen.has(k) && v.rounds[a.round]?.round === a.round, k);
  seen.add(k);
  if (a.missingDelivery) {
    assert(
      a.stage && a.code && !ledger.has(k) && !a.delivery && !a.acceptance,
      k,
    );
    if (a.retryRun)
      assert(
        all.some(
          (x) =>
            x.run === a.retryRun &&
            x.id === a.id &&
            x.round === a.round &&
            x.entry === a.entry &&
            x.platform === a.platform,
        ),
        k,
      );
    continue;
  }
  const { usage: u, acceptance: c, delivery: d, providerProof: proof } = a;
  digest(d.summaryDigest);
  digest(d.digest);
  assert(v.runs[a.run], k);
  assert(
    d.readyMs == null || (Number.isFinite(d.readyMs) && d.readyMs >= 0),
    k,
  );
  if (c) {
    digest(c.summaryDigest);
    digest(c.digest);
    if (c.check) digest(c.check);
    if (c.eligible) assert(a.outcome === "failed" && c.check, k);
    if (c.independentOutcome !== a.outcome && a.outcome !== "pending")
      assert(
        c.independentOutcome === "unresolved" &&
          a.outcome === "external" &&
          proof,
        k,
      );
  }
  if (scored(a)) {
    assert.equal(c?.independentOutcome, a.outcome, k);
    digest(c.check);
  }
  const rows = ledger.get(k) ?? [];
  ledger.delete(k);
  requests.set(a, rows);
  assert.equal(rows.length, u.physical ?? 0, k);
  assert.equal(rows.filter((q) => q.known).length, u.verifiedUsage, k);
  assert.equal(sum(rows, "total"), u.verifiedKnownTokens, k);
  same(
    rows.filter((q) => !q.known).map((q) => q.request),
    u.unknownUsageIds,
    k,
  );
  if (proof || a.code === limitCode) {
    const q = rows.find((x) => x.error === limitCode);
    assert(q?.known && a.code === limitCode, k);
    if (proof?.bindingDigest) {
      digest(proof.bindingDigest);
      digest(proof.responseDigest);
      assert(
        Number.isSafeInteger(proof.requested) &&
          proof.requested > 0 &&
          proof.excess > 0,
        k,
      );
      same(
        [proof.request, proof.effective, proof.excess],
        [
          q.request,
          Math.min(proof.requested, v.executionBudgets.outputTokens),
          q.total - q.input - proof.effective,
        ],
        k,
      );
    } else if (c) warnings.add("No per-request limit fields in this export");
  }
}
assert.equal(ledger.size, 0, "CSV rows with no delivery");

function metrics(group) {
  const attempted = group.filter((x) => !x.missingDelivery);
  const rows = attempted.flatMap((a) => requests.get(a));
  const external = group.filter(
    (a) => a.missingDelivery || a.outcome === "external",
  );
  return {
    attempts: group.length,
    deliveries: attempted.length,
    receipts: attempted.filter((a) => a.acceptance).length,
    scoredAttempts: attempted.filter(scored).length,
    failureCodes: tally(
      attempted.filter((a) => a.outcome === "failed"),
      (a) => a.code ?? a.stage ?? "unknown",
    ),
    externalAttempts: external.length,
    interruptions: tally(external, (a) => a.code ?? a.stage ?? "unknown"),
    requests: rows.length,
    knownUsage: rows.filter((x) => x.known).length,
    unknownUsage: rows.filter((x) => !x.known).length,
    unknownPhysical: attempted.filter((a) => a.usage.physical == null).length,
    retries: rows.filter((x) => x.retry).length,
    requestErrors: tally(
      rows.filter((x) => x.error),
      (x) => x.error,
    ),
    inputTokens: sum(rows, "input"),
    completionTokens: sum(rows, "completion"),
    knownTokens: sum(rows, "total"),
    additionalTokens:
      sum(rows, "total") - sum(rows, "input") - sum(rows, "completion"),
  };
}
function score(group, planned = group.length) {
  const {
    passed = 0,
    failed = 0,
    external = 0,
  } = tally(group, (x) => x.outcome);
  const scored = passed + failed;
  return {
    passed,
    failed,
    scored,
    external,
    pending: planned - scored - external,
    rate: scored ? passed / scored : null,
  };
}
function timing(group) {
  const ms = group
    .filter(scored)
    .map((a) => a.delivery.readyMs)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const ready = ms.length;
  return {
    ready,
    medianReadyMs: ready ? (ms[(ready - 1) >> 1] + ms[ready >> 1]) / 2 : null,
  };
}
function groups(group) {
  const by = (field) =>
    Object.fromEntries(
      [...Map.groupBy(group, field)].map(([k, g]) => [
        k,
        { planned: g.length, ...score(g), ...timing(g) },
      ]),
    );
  return {
    platform: by((a) => a.platform),
    entry: by((a) => a.entry),
    sample: by((a) =>
      a.id.startsWith("first-run-") ? "firstInstall" : "maintenance",
    ),
  };
}
function preflights(group, expected) {
  const checked = group.filter((a) => a.preflight.checkedFinal);
  const rejected = checked.filter(
    (a) => a.preflight.delivered === "candidate-failed",
  );
  const pass = (list) => list.filter((a) => a.outcome === "passed").length;
  const complete = group.every((a) => typeof a.eligibleTest === "boolean");
  if (!complete) warnings.add("No eligibleTest field in this export");
  same(
    {
      eligible: complete
        ? group.filter((a) => a.eligibleTest).length
        : expected.eligible,
      checked: checked.length,
      pairedPass: pass(checked),
      pairedFail: checked.length - pass(checked),
      falseRejections: pass(rejected),
      detected: rejected.length - pass(rejected),
      uncheckedReasons: tally(
        group.filter((a) => !a.preflight.checkedFinal),
        (a) => a.preflight.reason || "not-recorded",
      ),
    },
    expected,
  );
}

// A retry fills its own slot. Only attributable corrections replace the
// previous result in cumulative scores, even when a later attempt is blocked.
const first = new Map(),
  latest = new Map(),
  rounds = [];
let previous = new Map();
for (const [round, r] of v.rounds.entries()) {
  assert.equal(r.round, round);
  const group = all.filter((a) => a.round === round);
  const planned = round
    ? [...previous.values()].filter((a) => a.acceptance?.eligible)
    : [];
  if (round) assert.equal(planned.length, r.planned);
  const slots = new Map(
    planned.map((a) => [a.id, { ...a, outcome: null, acceptance: null }]),
  );
  for (const a of group) {
    const { id, acceptance: c } = a;
    if (round) {
      const prior = previous.get(id);
      assert(prior?.outcome === "failed" && prior.acceptance?.eligible, key(a));
      same([a.entry, a.platform], [prior.entry, prior.platform], key(a));
      if (!a.missingDelivery) assert.equal(a.task, prior.task);
      if (scored(a) || c?.previousSource) {
        assert.equal(c.previousSource, prior.delivery.summaryDigest, key(a));
        assert.equal(c.previousCheck, prior.acceptance.check, key(a));
        if (round > 1)
          assert.equal(
            c.firstPassCheck,
            first.get(id).acceptance.check,
            key(a),
          );
      }
    }
    if (!slots.has(id))
      slots.set(id, { ...a, outcome: null, acceptance: null });
    if (!c || a.outcome === "pending") continue;
    assert(
      !(scored(slots.get(id)) && scored(a)),
      "duplicate scored slot " + key(a),
    );
    if (!scored(slots.get(id))) slots.set(id, a);
  }
  assert(slots.size <= r.planned);
  for (const [id, a] of slots) {
    if (!round) first.set(id, a);
    if (!round || scored(a)) latest.set(id, a);
  }
  const sample = [...slots.values()],
    cumulative = [...latest.values()];
  same(score(sample, r.planned), r.scoring);
  same(score(cumulative, v.rounds[0].planned), r.cumulative);
  for (const state of ["failed", "unresolved"])
    same(
      sample
        .filter((a) => a.outcome === state)
        .map((a) => a.id)
        .sort(),
      [...r[state]].sort(),
    );
  const stats = { ...metrics(group), ...timing(sample) };
  for (const k of [
    "requests",
    "knownUsage",
    "externalAttempts",
    "ready",
    "medianReadyMs",
  ])
    assert.equal(stats[k], r[k], "round " + round + " " + k);
  preflights(sample.filter(scored), r.scoredPreflights);
  rounds.push({
    round,
    planned: r.planned,
    scoring: r.scoring,
    cumulative: r.cumulative,
    ...stats,
    groups: groups(sample),
    cumulativeGroups: groups(cumulative),
  });
  previous = slots;
}
// Check the unmerged workflow independently of retries and later attribution.
const main = v.mainReport;
assert(v.runs[main.run]);
digest(main.artifactDigest);
digest(main.reportDigest);
const original = new Map();
for (const [round, summary] of [
  main.scoring,
  main.afterFirstCorrectionScoring,
  main.afterSecondCorrectionScoring,
  main.afterThirdCorrectionScoring,
].entries()) {
  for (const a of v.attempts) {
    if (a.round !== round || a.acceptance?.run !== main.run) continue;
    const outcome = a.acceptance.independentOutcome;
    if (!round || scored({ outcome })) original.set(a.id, { outcome });
  }
  if (!round) {
    assert.equal(original.size, main.observed);
    same(
      [...first.keys()].filter((id) => !original.has(id)).sort(),
      [...main.missing].sort(),
    );
  }
  same(score([...original.values()], v.rounds[0].planned), summary);
}
// Include every scored draft of a slot, excluding queue time and interruptions.
const histories = [...Map.groupBy(all.filter(scored), (a) => a.id).values()];
const durations = histories
  .map((drafts) => drafts.map((d) => d.delivery.readyMs))
  .filter((times) => times.every(Number.isFinite))
  .map((times) => times.reduce((sum, ms) => sum + ms, 0))
  .sort((a, b) => a - b);
const count = durations.length;
const corrections = histories.reduce((n, drafts) => n + drafts.length - 1, 0);
console.log(
  JSON.stringify(
    {
      totals: metrics(all),
      final: rounds.at(-1).cumulative,
      finalTiming: timing([...latest.values()]),
      perScoredSample: {
        samples: histories.length,
        corrections,
        averageCorrections: histories.length
          ? corrections / histories.length
          : null,
        correctionCounts: tally(histories, (drafts) => drafts.length - 1),
        passedAfterCorrection: rounds.slice(1).map(({ round }) => ({
          round,
          samples: all
            .filter(
              (a) => a.round === round && scored(a) && a.outcome === "passed",
            )
            .map((a) => a.id)
            .sort(),
        })),
        timed: count,
        medianGenerationMs: count
          ? (durations[(count - 1) >> 1] + durations[count >> 1]) / 2
          : null,
      },
      rounds,
      warnings: [...warnings],
    },
    null,
    2,
  ),
);
