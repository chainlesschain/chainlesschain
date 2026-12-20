// node check-subsets.mjs [directory | verdicts.json [usage.csv]]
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
// An interrupted checker ran again on the existing draft. It has no extra
// generation, token use or candidate score.
if (v.subset) {
  assert.equal(
    v.acceptanceRetries.length,
    v.subset.batch === "twelve" && !v.subset.snapshot ? 1 : 0,
  );
  for (const retry of v.acceptanceRetries) {
    const match = v.attempts.filter((a) => key(a) === key(retry));
    assert.equal(match.length, 1);
    const [draft] = match;
    same(
      [retry.run, retry.id, retry.round, retry.platform, retry.entry],
      [
        50589484988,
        "first-run-win32-jetbrains",
        1,
        draft.platform,
        draft.entry,
      ],
    );
    assert.equal(retry.deliverySummary, draft.delivery.summaryDigest);
    const { interrupted: stopped, resumed } = retry;
    same(
      [stopped.job, stopped.id, resumed.job, resumed.id],
      [156116792164, 17353491422, 156119617312, 17353473127],
    );
    same(
      [stopped.stage, stopped.detail],
      ["setup", "locked SQLite native prebuild installation failed"],
    );
    for (const value of [stopped.digest, stopped.summaryDigest, stopped.setup])
      digest(value);
    for (const field of ["id", "digest", "summaryDigest"])
      assert.equal(resumed[field], draft.acceptance[field]);
    assert.equal(draft.acceptance.deliverySummary, retry.deliverySummary);
    assert(scored(draft));
  }
}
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
            x.platform === (a.retryPlatform ?? a.platform),
        ) ||
          (v.subset?.snapshot &&
            v.subset.slots.some(
              (x) =>
                x.id === a.id &&
                x.run === a.retryRun &&
                x.platform === a.retryPlatform &&
                x.entry === a.entry,
            )),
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
    ...(v.subset
      ? { plannedPlatform: by((a) => a.plannedPlatform ?? a.platform) }
      : {}),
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
// Selected samples do not produce the aggregate 36+9 workflow report.
if (v.subset) {
  const { slots, source, snapshot } = v.subset;
  assert(!v.mainReport && Array.isArray(slots));
  assert.equal(typeof snapshot, "boolean");
  assert.match(source, /^[0-9a-f]{40}$/u);
  for (const d of [
    v.planDigest,
    v.packageSetDigest,
    v.taskReviewDigest,
    v.revisionDigest,
  ])
    digest(d);
  assert.equal(v.formalSample, false);
  assert.equal(v.rounds.length, 4);
  if (snapshot)
    warnings.add("Partial download. Pending slots may still receive receipts.");
  if (v.subset.batch === "single") {
    same(v.interrupted, []);
    assert.equal(source, "c75cbe6ad1867622cd5b6df1e4a7c0975800083a");
    assert.equal(v.taskErrata, "native-maintenance-36plus9/v2-errata-23");
    assert.equal(
      v.packageSetDigest,
      "sha256:c8f02997c081c88dd702428d87005f44066d6bade625f57ceb615b59dce9d29a",
    );
    same(slots, [
      {
        id: "first-run-linux-cli",
        run: "50587270351",
        task: "verify-04",
        entry: "cli",
        platform: "linux",
      },
    ]);
  }
  if (v.subset.batch === "twelve") {
    assert.equal(source, "48852e19b53b9a051264a4d47b5dd900204135b3");
    assert.equal(v.taskErrata, "native-maintenance-36plus9/v2-errata-24");
    assert.equal(
      v.packageSetDigest,
      "sha256:dd19f6b40fe8ee51db226efd7d9f5f132922236b52cf999daefc52ea4eb88608",
    );
    const runs = [
      ["50589462016", "darwin", "vscode", "verify-08", true],
      ["50589473091", "linux", "jetbrains", "verify-06", true],
      ["50589484988", "win32", "jetbrains", "verify-03", true],
      ["50589503725", "win32", "vscode", "verify-02", true],
      ["50589517144", "linux", "cli", "verify-04"],
      ["50589537592", "darwin", "cli", "verify-07"],
      ["50591626397", "linux", "jetbrains", "verify-27"],
      ["50589562560", "win32", "cli", "verify-28"],
    ];
    same(
      slots,
      runs.flatMap(([run, platform, entry, task, firstRun]) => {
        const ids = firstRun
          ? ["first-run-" + platform + "-" + entry, task]
          : [task];
        return ids.map((id) => ({
          id,
          run,
          task,
          entry,
          platform,
          ...(id === "verify-27"
            ? { plannedPlatform: "darwin", originalRun: "50589550564" }
            : {}),
        }));
      }),
    );
    assert.equal(v.interrupted.length, 1);
    const [stopped] = v.interrupted;
    const { queuedDigest, cancelledDigest, ...details } = stopped;
    digest(queuedDigest);
    digest(cancelledDigest);
    assert.notEqual(queuedDigest, cancelledDigest);
    same(details, {
      round: 0,
      id: "verify-27",
      task: "verify-27",
      entry: "jetbrains",
      platform: "darwin",
      source,
      run: "50589550564",
      job: 156103016178,
      jobUrl:
        "https://github.com/longfa/chainlesschain/actions/runs/50589550564/job/156103016178",
      runnerAssigned: false,
      steps: 0,
      labels: ["macos-15"],
      status: "completed",
      conclusion: "cancelled",
      createdAt: "2026-12-20T06:19:11Z",
      completedAt: "2026-12-20T06:32:03Z",
      stage: "runner_assignment",
      code: "MACOS_RUNNER_UNASSIGNED",
      missingDelivery: true,
      retryRun: "50591626397",
      retryPlatform: "linux",
    });
  }
  assert.equal(slots.length, v.rounds[0].planned);
  const selection = new Map(slots.map((slot) => [slot.id, slot]));
  assert.equal(selection.size, slots.length);
  const artifacts = new Set();
  for (const slot of slots) {
    assert.match(slot.run, /^[1-9][0-9]+$/u);
    if (!snapshot) {
      assert.equal(v.runs[slot.run].status, "completed");
      assert(first.has(slot.id));
    }
  }
  for (const [run, info] of Object.entries(v.runs)) {
    assert(slots.some((s) => s.run === run));
    assert.equal(info.source, source);
    assert.equal(
      info.url,
      "https://github.com/longfa/chainlesschain/actions/runs/" + run,
    );
  }
  if (!snapshot) for (const r of rounds) assert.equal(r.receipts, r.planned);
  for (const a of v.attempts) {
    const { id, run, task, entry, platform, delivery: d, acceptance: c } = a;
    const slot = selection.get(id);
    same(
      slot,
      {
        id,
        run,
        task,
        entry,
        platform,
        ...(a.plannedPlatform
          ? {
              plannedPlatform: a.plannedPlatform,
              originalRun: v.interrupted.find((x) => x.id === id)?.run,
            }
          : {}),
      },
      key(a),
    );
    assert.equal(
      a.plannedGroup,
      (slot.plannedPlatform ?? platform) + "-" + entry,
    );
    assert(!a.missingDelivery);
    for (const artifact of [d, c].filter(Boolean)) {
      assert(Number.isSafeInteger(artifact.id) && !artifacts.has(artifact.id));
      artifacts.add(artifact.id);
    }
    d.files.forEach(digest);
    if (c) {
      assert.equal(c.run, run);
      assert.equal(c.deliverySummary, d.summaryDigest);
      if (c.checkedFiles || a.outcome === "passed")
        same(c.checkedFiles, d.files, key(a));
    } else assert(snapshot);
    if (a.round && d.predecessor) {
      const prev = all.find((x) => x.id === id && x.round === a.round - 1);
      assert(prev?.acceptance?.eligible);
      const p = d.predecessor;
      same(p.files, prev.delivery.files, key(a));
      assert.equal(p.source, prev.delivery.summaryDigest);
      assert.equal(p.check, prev.acceptance.check);
      if (a.round > 1)
        assert.equal(p.firstCheck, first.get(id).acceptance.check);
      digest(p.feedback);
    } else if (a.round) assert(!scored(a));
    else assert(!d.predecessor);
    if (a.outcome === "passed") {
      assert(
        d.files.length &&
          d.filesVerified &&
          d.changed &&
          d.scopeVerified &&
          d.streamVerified,
      );
    }
  }
} else {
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
      checkerRetries: v.acceptanceRetries?.length ?? 0,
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
