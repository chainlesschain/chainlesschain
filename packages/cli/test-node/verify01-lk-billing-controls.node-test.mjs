import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { applyReviewMutation } from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_15,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";
import { normalizeLkAccountPart } from "../src/lib/lk-account-api.cjs";
import { lookupRate, priceRollup } from "../src/lib/llm-pricing.js";
import { aggregateUsage } from "../src/lib/session-usage.js";

const specs = reviewSpecsForTaskEdition(
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_15,
);
const source = readFileSync(
  new URL("../src/lib/lk-account-api.cjs", import.meta.url),
  "utf8",
);
const { models } = JSON.parse(
  readFileSync(
    new URL("../src/lib/lk-model-catalog.json", import.meta.url),
    "utf8",
  ),
);
const model = "gpt-6-sol";
const other = "gpt-6.1-sol";
for (const id of [model, other])
  assert.ok(
    models.some((row) => row.id === id),
    id,
  );

// Each isolated change runs on the same trusted, dependency-free CommonJS source.
function changedNormalizer(taskId, name) {
  const spec = specs.find((item) => item.taskId === taskId);
  const mutant = spec.mutants.find((item) => item.name === name);
  assert.ok(mutant, name);
  assert.equal(mutant.sourcePath, "packages/cli/src/lib/lk-account-api.cjs");
  const module = { exports: {} };
  runInNewContext(applyReviewMutation(source, mutant), { module });
  return (kind, data) =>
    structuredClone(module.exports.normalizeLkAccountPart(kind, data));
}

// Only the model identifiers are from LK. All amounts and volumes are synthetic.
const tokens = { inputTokens: 80_000, outputTokens: 20_000 };
const pricing = {
  name: model,
  available_for_this_key: true,
  channel_groups: [
    {
      group_name: "fixture",
      billing_method: "按token",
      is_active: true,
      in_key_whitelist: true,
      excluded_for_this_key: false,
      input_token_price: 6,
      output_token_price: 13,
      current_time_discount: 0.5,
    },
  ],
};

function quote({ groups: [group], tokenDivisor }) {
  return (
    (tokens.inputTokens * group.inputPerMillion +
      tokens.outputTokens * group.outputPerMillion) /
    tokenDivisor
  );
}

test("LK preserves the group's already discounted prices and per-million divisor", () => {
  const actual = normalizeLkAccountPart("pricing", pricing);
  assert.deepEqual(actual, {
    model,
    available: true,
    unit: "算力",
    tokenDivisor: 1_000_000,
    groups: [
      {
        name: "fixture",
        active: true,
        allowed: true,
        billingMethod: "按token",
        basePrice: null,
        inputPerMillion: 6,
        outputPerMillion: 13,
        discount: 0.5,
      },
    ],
  });
  assert.equal(quote(actual), 0.74);

  const twice = changedNormalizer("verify-03", "apply-lk-discount-twice")(
    "pricing",
    pricing,
  );
  assert.deepEqual(twice, {
    ...actual,
    groups: [{ ...actual.groups[0], inputPerMillion: 3 }],
  });
  assert.equal(quote(twice), 0.5);
  const scaled = changedNormalizer("verify-03", "change-lk-price-divisor")(
    "pricing",
    pricing,
  );
  assert.deepEqual(scaled, { ...actual, tokenDivisor: 1_000 });
  assert.equal(quote(scaled), 740);
});

test("LK grand total is already net of refunds and model rows retain their own amounts", () => {
  const changed = changedNormalizer("verify-04", "subtract-lk-refund-twice");
  for (const refund of [0, 3]) {
    const counts = (cost, refunded_cost = 0) => ({
      cost,
      count: 2,
      success_count: 1,
      failed_count: 1,
      refunded_count: refunded_cost ? 1 : 0,
      refunded_cost,
    });
    const input = {
      unit: "算力",
      scope: "key",
      grand_total: {
        ...counts(17, refund),
        count: 4,
        success_count: 2,
        failed_count: 2,
      },
      by_model: [
        { model, model_type: "chat", ...counts(9, refund) },
        { model: other, model_type: "chat", ...counts(8) },
      ],
    };
    const usage = normalizeLkAccountPart("usage", input);
    assert.equal(usage.unit, "算力");
    assert.deepEqual(usage.total, input.grand_total);
    assert.deepEqual(usage.models, [
      { model, type: "chat", ...counts(9, refund) },
      { model: other, type: "chat", ...counts(8) },
    ]);
    assert.deepEqual(changed("usage", input), {
      ...usage,
      total: { ...usage.total, cost: 17 - refund },
    });
  }
});

test("the same catalog model keeps its OpenAI USD estimate separate from LK account units", () => {
  const rollup = (provider) =>
    priceRollup(
      aggregateUsage([
        { type: "token_usage", data: { provider, model, usage: tokens } },
      ]),
    );
  const rate = lookupRate("openai", model);
  assert.equal(rate.pattern, model);
  const usd = rollup("openai");
  assert.equal(usd.byModel[0].matched, true);
  assert.equal(usd.cost.currency, "USD");
  assert.equal(
    usd.cost.totalCost,
    (tokens.inputTokens * rate.in + tokens.outputTokens * rate.out) / 1_000_000,
  );
  const lk = normalizeLkAccountPart("pricing", pricing);
  assert.equal(lk.model, usd.byModel[0].model);
  assert.equal(lk.unit, "算力");
  assert.notEqual(quote(lk), usd.cost.totalCost);
  assert.equal(lookupRate("lk", model), null);
  const unpriced = rollup("lk");
  assert.equal(unpriced.byModel[0].matched, false);
  assert.equal(unpriced.cost.unpricedCount, 1);
});
