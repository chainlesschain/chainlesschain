import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { applyReviewMutation } from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_15,
  NATIVE_TASK_ERRATA_16,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";
import { normalizeLkAccountPart } from "../src/lib/lk-account-api.cjs";
import { lookupRate, priceRollup } from "../src/lib/llm-pricing.js";
import { aggregateUsage } from "../src/lib/session-usage.js";

const specs = reviewSpecsForTaskEdition(
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_16,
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

test("each LK control catches one omission without changing the other reported values", () => {
  const usage = {
    unit: "算力",
    grand_total: { cost: 17, refunded_cost: 3 },
    by_model: [{ model, cost: 17, refunded_cost: 3 }],
  };
  const fields = {
    "verify-03": {
      kind: "pricing",
      input: pricing,
      read: (result) => ({
        model: result.model,
        unit: result.unit,
        divisor: result.tokenDivisor,
        input: result.groups[0].inputPerMillion,
        output: result.groups[0].outputPerMillion,
      }),
      expected: {
        model,
        unit: "算力",
        divisor: 1_000_000,
        input: 6,
        output: 13,
      },
      changes: {
        "apply-lk-discount-twice": "input",
        "change-lk-price-divisor": "divisor",
        "reuse-lk-input-rate-for-output": "output",
        "truncate-lk-pricing-model": "model",
        "report-lk-pricing-in-usd": "unit",
      },
    },
    "verify-04": {
      kind: "usage",
      input: usage,
      read: (result) => ({
        model: result.models[0].model,
        unit: result.unit,
        cost: result.total.cost,
        refund: result.total.refunded_cost,
      }),
      expected: { model, unit: "算力", cost: 17, refund: 3 },
      changes: {
        "subtract-lk-refund-twice": "cost",
        "omit-lk-usage-refund": "refund",
        "truncate-lk-usage-model": "model",
        "report-lk-usage-in-usd": "unit",
      },
    },
  };
  const previous = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_15,
  );
  for (const [id, { kind, input, read, expected, changes }] of Object.entries(
    fields,
  )) {
    const before = previous.find((spec) => spec.taskId === id).mutants;
    const current = specs.find((spec) => spec.taskId === id).mutants;
    assert.deepEqual(current.slice(0, before.length), before);
    assert.equal(current.length, before.length + 3);
    const original = normalizeLkAccountPart(kind, input);
    assert.deepEqual(read(original), expected);
    for (const [name, field] of Object.entries(changes)) {
      const changed = changedNormalizer(id, name);
      const result = changed(kind, input);
      const actual = read(result);
      // Ignoring just the affected field makes this fault invisible.
      assert.notEqual(actual[field], expected[field], name);
      assert.deepEqual({ ...actual, [field]: expected[field] }, expected, name);
      const otherKind = kind === "pricing" ? "usage" : "pricing";
      const otherInput = kind === "pricing" ? usage : pricing;
      assert.deepEqual(
        changed(otherKind, otherInput),
        normalizeLkAccountPart(otherKind, otherInput),
        name,
      );
    }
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
