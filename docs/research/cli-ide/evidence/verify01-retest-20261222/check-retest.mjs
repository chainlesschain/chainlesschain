// Cross-check the public extraction. No network, archive evaluation or model requests.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
const read = (file) =>
  fs
    .readFileSync(new URL(file, import.meta.url), "utf8")
    .replaceAll("\r\n", "\n");
const hash = (s) => "sha256:" + createHash("sha256").update(s).digest("hex");
const v = JSON.parse(read("./verify01-verdicts.json"));
const old = JSON.parse(read("../codex-claude-20261222/verify01-verdicts.json"));
const source = new Map(
  old.attempts
    .filter((x) => !x.round && x.outcome === "failed")
    .map((x) => [x.id, x]),
);
assert.equal(source.size, 22);
assert.deepEqual([...source.keys()].sort(), [...v.selection.ids].sort());
for (const k of [
  "projectCommit",
  "planDigest",
  "taskEdition",
  "revisionDigest",
  "executionBudgets",
])
  assert.deepEqual(v[k], old[k], k);
assert.equal(v.executionBudgets.contextPolicy, "provider");
const manifest = read(
  "../../../cli/verify01-package-sets/2026-12-22-lk-candidate196-recovery-038279a.json",
);
assert.equal(hash(manifest), v.packageSetDigest);
assert.deepEqual(JSON.parse(manifest).versions, v.versions);
const csv = read("./verify01-usage.csv");
assert.equal(hash(csv), v.requests.lfDigest);
const [header, ...rows] = csv.trimEnd().split("\n");
assert.equal(
  header,
  "run,sample,round,request,retryOf,mode,http,error,elapsedMs,inputTokens,completionTokens,totalTokens",
);
assert.equal(rows.length, v.requests.rows);
const usage = new Map();
for (const line of rows) {
  const [run, id, round, n, retry, , , , , input, output, total] =
    line.split(",");
  const key = [run, id, round].join("/");
  const group = usage.get(key) ?? {
    physical: 0,
    verifiedUsage: 0,
    verifiedKnownTokens: 0,
    unknownUsageIds: [],
  };
  assert.equal(+n, ++group.physical, key);
  if (retry) assert.ok(+retry > 0 && +retry < +n);
  if (total !== "") {
    assert.ok(
      Number.isSafeInteger(+total) &&
        +total >= 0 &&
        input !== "" &&
        output !== "",
    );
    group.verifiedUsage++;
    group.verifiedKnownTokens += +total;
  } else group.unknownUsageIds.push(+n);
  usage.set(key, group);
}
const last = new Map();
const first = new Map();
const seen = new Set();
const stat = (rows, score) => {
  const passed = rows.filter((x) => x.outcome === "passed").length;
  const failed = rows.filter((x) => x.outcome === "failed").length;
  assert.equal(score.passed, passed);
  assert.equal(score.failed, failed);
  assert.equal(score.scored, passed + failed);
  assert.equal(score.rate, score.scored ? passed / score.scored : null);
};
assert.deepEqual(
  v.rounds.map((r) => r.round),
  [0, 1, 2, 3],
);
for (const r of v.rounds) {
  const samples = v.attempts.filter((x) => x.round === r.round);
  const planned = r.round
    ? [...last.values()].filter(
        (x) =>
          x.round === r.round - 1 &&
          x.outcome === "failed" &&
          x.acceptance.eligible,
      ).length
    : source.size;
  assert.equal(r.planned, planned);
  for (const item of samples) {
    const {
      id,
      run,
      round,
      entry,
      platform,
      task,
      delivery: d,
      acceptance: a,
      outcome,
    } = item;
    assert.ok(v.runs[run] && source.has(id));
    const ref = source.get(id);
    assert.deepEqual([task, entry], [ref.task, ref.entry]);
    assert.equal(item.plannedPlatform ?? platform, ref.platform);
    if (item.plannedPlatform) {
      assert.equal(item.plannedPlatform, "darwin");
      assert.ok(["linux", "win32"].includes(platform));
      const replaced = v.interrupted.find(
        (i) =>
          i.id === id &&
          i.retryRun === run &&
          i.round === round &&
          i.retryPlatform === platform,
      );
      const inherited =
        round &&
        last.get(id)?.plannedPlatform === "darwin" &&
        last.get(id)?.platform === platform;
      assert.ok(replaced || inherited, "unbound substitute native platform");
    }
    const key = [run, id, round].join("/");
    assert.deepEqual(item.usage, usage.get(key), key);
    usage.delete(key);
    assert.ok(item.usage.physical <= v.executionBudgets.physicalRequests);
    if (round) {
      const previous = last.get(id);
      const f = d.feedback;
      assert.equal(previous.round, round - 1);
      assert.equal(previous.outcome, "failed");
      assert.equal(previous.acceptance.eligible, true);
      assert.equal(f.policy, "public-failure-callsites-v4");
      assert.equal(f.previousDelivery, previous.delivery.id);
      assert.equal(f.previousAcceptance, previous.acceptance.id);
      assert.equal(f.check, previous.acceptance.check);
      if (previous.platform !== item.platform) {
        assert.equal(previous.platform, "darwin");
        assert.equal(item.plannedPlatform, "darwin");
        assert.equal(f.sourceGroup, `darwin-${entry}`);
      }
      if (a?.check) {
        assert.equal(a.previousCheck, f.check);
        assert.equal(a.previousSource, previous.delivery.summaryDigest);
        if (round > 1)
          assert.equal(a.firstPassCheck, first.get(id).acceptance.check);
      }
    }
    if (!["passed", "failed"].includes(outcome)) continue;
    assert.equal(a.independentOutcome, outcome);
    assert.equal(a.deliverySummary, d.summaryDigest);
    assert.deepEqual(a.checkedFiles, d.files);
    assert.ok(v.runs[a.run]);
    assert.ok(!seen.has(id + "/" + round));
    seen.add(id + "/" + round);
    last.set(id, item);
    if (!round) first.set(id, item);
  }
  stat(samples, r.scoring);
  stat([...last.values()], r.cumulative);
  assert.equal(
    r.requests,
    samples.reduce((n, x) => n + x.usage.physical, 0),
  );
  assert.equal(
    r.knownUsage,
    samples.reduce((n, x) => n + x.usage.verifiedUsage, 0),
  );
  assert.equal(
    r.externalAttempts,
    samples.filter((x) => x.outcome === "external").length +
      v.interrupted.filter((x) => x.round === r.round).length,
  );
  console.log(
    "round",
    r.round,
    r.scoring.passed + "/" + r.scoring.scored,
    "cumulative",
    r.cumulative.passed + "/" + r.cumulative.scored,
    "pending",
    r.scoring.pending,
  );
}
assert.equal(usage.size, 0);
const pending = new Map();
for (const item of v.pendingAttempts ?? []) {
  const key = [item.run, item.id, item.round].join("/");
  assert.ok(!pending.has(key), "duplicate pending attempt");
  assert.ok(v.runs[item.run] && item.job && item.stage);
  assert.ok(
    ["queued", "in_progress", "waiting", "pending"].includes(item.status),
  );
  assert.ok(
    !v.attempts.some(
      (x) => x.id === item.id && x.round === item.round && x.run === item.run,
    ),
  );
  pending.set(key, item);
}
for (const i of v.interrupted) {
  assert.ok(v.runs[i.run] && i.stage && i.job && i.code);
  assert.ok(
    !v.attempts.some(
      (x) => x.id === i.id && x.run === i.run && x.round === i.round,
    ),
  );
  if (i.retryRun) {
    assert.ok(v.runs[i.retryRun]);
    const sameSlot = (x) =>
      x.id === i.id && x.run === i.retryRun && x.round === i.round;
    const resumed = v.attempts.filter(sameSlot);
    const blockedAgain = v.interrupted.filter(sameSlot);
    const key = [i.retryRun, i.id, i.round].join("/");
    const waiting = pending.get(key);
    assert.equal(
      resumed.length + blockedAgain.length + Number(Boolean(waiting)),
      1,
      "retry must refer to a single attempt",
    );
    for (const next of [...resumed, ...blockedAgain]) {
      assert.equal(next.entry, i.entry);
      assert.equal(next.platform, i.retryPlatform ?? i.platform);
    }
    if (waiting) {
      assert.deepEqual(
        [waiting.platform, waiting.entry],
        [i.retryPlatform ?? i.platform, i.entry],
      );
      if (i.round) {
        assert.equal(waiting.previousDelivery, i.previousDelivery);
        assert.equal(waiting.previousAcceptance, i.previousAcceptance);
      }
      pending.delete(key);
    }
    if (i.round && resumed.length) {
      const feedback = resumed[0].delivery.feedback;
      assert.equal(feedback.previousAcceptance, i.previousAcceptance);
      assert.equal(feedback.previousDelivery, i.previousDelivery);
    }
  }
}
const plannedCorrections = new Set();
const retriedExternal = new Set();
for (const i of v.externalRetries ?? []) {
  const original = v.attempts.find(
    (x) => x.run === i.run && x.id === i.id && x.round === i.round,
  );
  assert.ok(original && original.outcome === "external" && original.acceptance);
  assert.deepEqual(
    [
      original.entry,
      original.platform,
      original.stage,
      original.code,
      original.delivery.id,
      original.acceptance.id,
    ],
    [i.entry, i.platform, i.stage, i.code, i.delivery, i.acceptance],
  );
  assert.ok(
    v.runs[i.retryRun] && i.retryRun !== i.run && !retriedExternal.has(i.run),
  );
  retriedExternal.add(i.run);
  const sameSlot = (x) =>
    x.run === i.retryRun && x.id === i.id && x.round === i.round;
  const retry = v.attempts.find(sameSlot);
  const waiting = pending.get([i.retryRun, i.id, i.round].join("/"));
  const interrupted = v.interrupted.find(sameSlot);
  const replacement = retry ?? waiting ?? interrupted;
  assert.ok(
    replacement && [retry, waiting, interrupted].filter(Boolean).length === 1,
  );
  assert.deepEqual(
    [replacement.entry, replacement.platform],
    [original.entry, original.platform],
  );
  if (retry) {
    assert.equal(
      retry.delivery.feedback.previousAcceptance,
      original.delivery.feedback.previousAcceptance,
    );
    assert.equal(
      retry.delivery.feedback.previousDelivery,
      original.delivery.feedback.previousDelivery,
    );
  } else if (waiting) {
    assert.equal(
      waiting.previousAcceptance,
      original.delivery.feedback.previousAcceptance,
    );
    assert.equal(
      waiting.previousDelivery,
      original.delivery.feedback.previousDelivery,
    );
  }
}
for (const item of pending.values()) {
  const previous = last.get(item.id);
  assert.ok(item.round > 0 && previous && previous.round === item.round - 1);
  assert.equal(previous.outcome, "failed");
  assert.equal(previous.acceptance.eligible, true);
  assert.equal(item.previousDelivery, previous.delivery.id);
  assert.equal(item.previousAcceptance, previous.acceptance.id);
  assert.deepEqual(
    [item.entry, item.platform, item.plannedPlatform],
    [previous.entry, previous.platform, previous.plannedPlatform],
  );
  assert.ok(!plannedCorrections.has(item.id + "/" + item.round));
  plannedCorrections.add(item.id + "/" + item.round);
}
console.log(rows.length, "physical requests,", v.attempts.length, "deliveries");
