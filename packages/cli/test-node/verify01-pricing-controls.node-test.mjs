import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { applyReviewMutation } from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_15,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";
import { estimateCost, priceRollup } from "../src/lib/llm-pricing.js";
import {
  DOCUMENTED_ANTHROPIC_MODELS,
  DOCUMENTED_OPENAI_MODELS,
  GPT6_PRICING_TERMS,
} from "../src/lib/model-context-catalog.js";
import { aggregateUsage } from "../src/lib/session-usage.js";
import { mergeUsagePricingBucket } from "../src/lib/usage-pricing-context.js";

const spec = reviewSpecsForTaskEdition(
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_15,
).find(({ taskId }) => taskId === "verify-04");
const identity = { provider: "openai", model: "gpt-6-sol" };
const { pricing } = DOCUMENTED_OPENAI_MODELS[identity.model];
const { longContext } = GPT6_PRICING_TERMS;
const { threshold } = longContext;

// Apply each registered mutation independently to trusted repository source.
// The in-memory module resolves the same catalog on Windows and POSIX.
async function changedMerge(name) {
  const owner = new URL("../src/lib/usage-pricing-context.js", import.meta.url);
  const source = readFileSync(owner, "utf8").replaceAll("\r\n", "\n");
  const mutant = spec.mutants.find((item) => item.name === name);
  assert.ok(mutant, name);
  const changed = applyReviewMutation(source, mutant).replace(
    '"./model-context-catalog.js"',
    JSON.stringify(new URL("./model-context-catalog.js", owner).href),
  );
  const module = await import(
    "data:text/javascript;base64," + Buffer.from(changed).toString("base64")
  );
  return module.mergeUsagePricingBucket;
}

function request(inputTokens, reads = 0, shortWrites = 0, longWrites = 0) {
  return {
    inputTokens,
    outputTokens: 1000,
    cacheReadTokens: reads,
    cacheCreationTokens: shortWrites + longWrites,
    cacheCreation30mTokens: shortWrites,
    cacheCreation12hTokens: longWrites,
  };
}

// Independent standard-tier arithmetic for one request, before aggregation.
function expectedCost(usage) {
  const {
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheCreationTokens,
    cacheCreation30mTokens = 0,
    cacheCreation12hTokens = 0,
  } = usage;
  assert.equal(
    cacheCreation30mTokens + cacheCreation12hTokens,
    cacheCreationTokens,
  );
  const long = inputTokens + cacheReadTokens + cacheCreationTokens > threshold;
  const billedInput =
    inputTokens +
    cacheReadTokens * GPT6_PRICING_TERMS.cacheReadMultiplier +
    cacheCreation30mTokens * GPT6_PRICING_TERMS.cacheWriteMultiplier +
    cacheCreation12hTokens * GPT6_PRICING_TERMS.cacheWrite12hMultiplier;
  return (
    (billedInput * pricing.in * (long ? longContext.inputMultiplier : 1) +
      outputTokens * pricing.out * (long ? longContext.outputMultiplier : 1)) /
    1e6
  );
}

function aggregate(requests) {
  return aggregateUsage(
    requests.map((usage) => ({
      type: "token_usage",
      data: { ...identity, usage },
    })),
  );
}

function cost(rollup) {
  const priced = priceRollup(rollup);
  assert.equal(priced.byModel.length, 1);
  assert.equal(priced.byModel[0].matched, true);
  assert.equal(priced.cost.unpricedCount, 0);
  return priced.cost.totalCost;
}

function mergedRollup(merge, requests) {
  // Preserve all aggregate fields, rebuilding just the buckets under test.
  const rollup = aggregate(requests);
  const [row] = rollup.byModel;
  delete row.pricingBuckets;
  for (const usage of requests) merge(row, usage);
  assert.ok(row.pricingBuckets?.length);
  return rollup;
}

function mergedCost(merge, requests) {
  return cost(mergedRollup(merge, requests));
}

function verifyOriginal(requests) {
  const expected = requests.reduce(
    (total, row) => total + expectedCost(row),
    0,
  );
  const actual = cost(aggregate(requests));
  assert.ok(Math.abs(actual - expected) < 1e-12);
  assert.equal(mergedCost(mergeUsagePricingBucket, requests), actual);
  return actual;
}

test("a precomputed request total masks the cache threshold control", async () => {
  const changed = await changedMerge(
    "drop-cache-tokens-from-request-threshold",
  );
  const at = request(threshold);
  const short = verifyOriginal([at]);
  assert.equal(mergedCost(changed, [at]), short);
  for (const over of [
    request(threshold, 1),
    request(threshold, 0, 1),
    request(threshold, 0, 0, 1),
  ]) {
    const long = verifyOriginal([over]);
    assert.ok(long > short);
    assert.ok(mergedCost(changed, [over]) < long);
    const precomputed = { ...over, requestInputTokens: threshold + 1 };
    assert.equal(mergedCost(mergeUsagePricingBucket, [precomputed]), long);
    assert.equal(mergedCost(changed, [precomputed]), long);
  }
});

test("equal component totals preserve distinct per-request price tiers", async () => {
  const changed = await changedMerge(
    "merge-short-and-long-request-price-buckets",
  );
  const event = (delta) => request(threshold - 60 + delta, 20, 30, 10);
  const at = [event(0), event(0)];
  const split = [event(-100), event(100)];
  assert.deepEqual(aggregate(at).total, aggregate(split).total);
  const short = verifyOriginal(at);
  const mixed = verifyOriginal(split);
  assert.ok(mixed > short);
  assert.equal(mergedCost(changed, at), short);
  assert.equal(mergedCost(changed, split), short);
});

test("an individual price estimate cannot verify cache handling by the aggregator", async () => {
  const changed = await changedMerge(
    "drop-cache-tokens-from-request-threshold",
  );
  const at = request(threshold);
  const over = request(threshold, 1);
  const original = verifyOriginal([over]);
  const direct = estimateCost({ ...identity, ...over });
  assert.equal(direct.matched, true);
  assert.equal(direct.totalCost, original);
  assert.equal(mergedCost(changed, [at]), verifyOriginal([at]));
  assert.ok(mergedCost(changed, [over]) < original);
});

test("the aggregation path honors equivalent regional evidence for models that require it", () => {
  const model = "claude-haiku-5-5";
  const { threshold } =
    DOCUMENTED_ANTHROPIC_MODELS[model].pricingTerms.longContext;
  const raw = {
    inputTokens: threshold,
    cacheReadTokens: 1,
    outputTokens: 1000,
  };
  const identity = { model, provider: "anthropic" };
  const rollup = (extra) =>
    aggregateUsage([
      {
        type: "token_usage",
        data: { ...identity, usage: { ...raw, ...extra } },
      },
    ]);
  const direct = estimateCost({ ...identity, ...raw });
  assert.equal(direct.matched, true);
  assert.equal(priceRollup(rollup({})).cost.unpricedCount, 1);
  for (const evidence of [
    { regional_processing: false },
    { regionalProcessing: false },
    { inference_geo: "global" },
  ]) {
    assert.equal(cost(rollup(evidence)), direct.totalCost);
  }
});

test("omitted zero cache-write durations can mask a price-tier merge", async () => {
  const changed = await changedMerge(
    "merge-short-and-long-request-price-buckets",
  );
  const noWrites = (inputTokens, reads = 0) => ({
    inputTokens,
    outputTokens: 1000,
    cacheReadTokens: reads,
    cacheCreationTokens: 0,
  });
  const mixed = [request(threshold - 200, 0, 100), noWrites(threshold + 100)];
  const short = [request(threshold - 100, 0, 100), noWrites(threshold)];
  const evidence = (rollup) =>
    rollup.byModel[0].pricingBuckets.map((bucket) => bucket.cacheEvidence);
  assert.deepEqual(aggregate(mixed).total, aggregate(short).total);
  const mixedCost = verifyOriginal(mixed);
  const shortCost = verifyOriginal(short);
  assert.ok(mixedCost > shortCost);

  // The absent duration fields still separate both rows when the price-tier
  // comparison is removed. Neither the equal totals nor the read-only
  // threshold probe below can detect this mutation on their own.
  for (const [rows, expected] of [
    [mixed, mixedCost],
    [short, shortCost],
  ]) {
    const mutated = mergedRollup(changed, rows);
    assert.deepEqual(evidence(mutated), ["openai-split", "missing"]);
    assert.equal(cost(mutated), expected);
  }
  const readOnly = [noWrites(threshold, 1)];
  const readCost = verifyOriginal(readOnly);
  assert.equal(mergedCost(changed, readOnly), readCost);
  const ignoreCache = await changedMerge(
    "drop-cache-tokens-from-request-threshold",
  );
  assert.ok(mergedCost(ignoreCache, readOnly) < readCost);

  // Keep the token counts, write durations and order fixed. Explicit zeroes
  // leave the pricing tier as the sole difference between the two buckets.
  const withZeroes = ([writes, other]) => [
    writes,
    { ...other, cacheCreation30mTokens: 0, cacheCreation12hTokens: 0 },
  ];
  const alignedMixed = withZeroes(mixed);
  const alignedShort = withZeroes(short);
  assert.deepEqual(aggregate(alignedMixed).total, aggregate(mixed).total);
  assert.deepEqual(aggregate(alignedShort).total, aggregate(short).total);
  const split = verifyOriginal(alignedMixed);
  const at = verifyOriginal(alignedShort);
  assert.ok(Math.abs(split - mixedCost) < 1e-12);
  assert.ok(Math.abs(at - shortCost) < 1e-12);
  assert.deepEqual(evidence(aggregate(alignedMixed)), [
    "openai-split",
    "openai-split",
  ]);
  const merged = mergedRollup(changed, alignedMixed);
  assert.deepEqual(evidence(merged), ["openai-split"]);
  assert.equal(cost(merged), at);
  assert.equal(mergedCost(changed, alignedShort), at);
});
