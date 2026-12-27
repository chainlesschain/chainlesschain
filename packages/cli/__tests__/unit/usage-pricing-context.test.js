import { describe, expect, it, vi } from "vitest";
import {
  estimateCost,
  mergePricing,
  priceRollup,
} from "../../src/lib/llm-pricing.js";
import {
  _deps,
  aggregateUsage,
  allSessionsUsage,
} from "../../src/lib/session-usage.js";
import {
  addUsage,
  newCostStore,
  renderSessionCost,
} from "../../src/repl/session-cost.js";
import { mergeUsagePricingBucket } from "../../src/lib/usage-pricing-context.js";
import { analyzeSession } from "../../src/lib/session-insights.js";

// Engineering regression coverage added after reviewing the unsuccessful
// VERIFY-04 diagnostic. This is not the original model candidate or evidence.
const identity = { provider: "openai", model: "gpt-6-astra" };
const tokenFields = [
  "inputTokens",
  "outputTokens",
  "cacheReadTokens",
  "cacheCreationTokens",
  "totalTokens",
];

function request(values) {
  const usage = {
    inputTokens: 0,
    outputTokens: 1000,
    cacheReadTokens: 0,
    cacheCreationTokens: 0,
    ...values,
  };
  usage.totalTokens =
    usage.inputTokens +
    usage.outputTokens +
    usage.cacheReadTokens +
    usage.cacheCreationTokens;
  // These controlled samples write only the default 30-minute cache.
  if (usage.cacheCreationTokens) {
    usage.cacheCreation30mTokens = usage.cacheCreationTokens;
    usage.cacheCreation12hTokens = 0;
  }
  return usage;
}

function aggregate(requests) {
  const row = {
    ...identity,
    ...Object.fromEntries(tokenFields.map((field) => [field, 0])),
    calls: 0,
  };
  for (const usage of requests) {
    for (const field of tokenFields) row[field] += usage[field];
    row.calls++;
    mergeUsagePricingBucket(row, usage);
  }
  return row;
}

function price(row) {
  return priceRollup({ byModel: [row] });
}

describe("VERIFY-04 custom tier selected after aggregation", () => {
  const model = "gpt-6.1-sol";
  const pricingOverrides = {
    openai: [
      {
        match: model,
        in: 2,
        out: 8,
        terms: {
          cacheReadMultiplier: 0.05,
          longContext: {
            threshold: 100,
            inputMultiplier: 2,
            outputMultiplier: 3,
          },
        },
      },
    ],
  };
  const table = mergePricing(pricingOverrides, {});
  const event = (input) => ({
    type: "token_usage",
    data: {
      provider: "openai",
      model,
      usage: {
        input_tokens: input,
        output_tokens: 10,
        cache_read_input_tokens: 60,
      },
    },
  });
  it.each([
    [[39, 41], 0.00058],
    [[41, 39], 0.00058],
    [[40, 40], 0.000332],
    [[39, 41, 41], 0.000996],
  ])(
    "prices cached prompts %j using the override boundary",
    (inputs, expected) => {
      const events = inputs.map(event);
      const agg = aggregateUsage(events);
      const result = priceRollup(agg, { table });
      expect(result.byModel[0].matched).toBe(true);
      expect(result.cost.totalCost).toBeCloseTo(expected, 12);
      const store = addUsage(
        newCostStore(),
        events.map((e) => e.data),
      );
      expect(renderSessionCost(store, { pricingOverrides })).toContain(
        "$" + expected.toFixed(6),
      );
    },
  );
  it("merges prompt lengths across multiple JSONL sessions", () => {
    const list = vi
      .spyOn(_deps, "listJsonlSessions")
      .mockReturnValue([{ id: "a" }, { id: "b" }]);
    const read = vi
      .spyOn(_deps, "readEvents")
      .mockImplementation((id) =>
        id === "a" ? [event(39), event(41)] : [event(41)],
      );
    try {
      expect(
        priceRollup(allSessionsUsage(), { table }).cost.totalCost,
      ).toBeCloseTo(0.000996, 12);
    } finally {
      list.mockRestore();
      read.mockRestore();
    }
  });
  it("keeps a known tier boundary for large sessions and insights", () => {
    const events = Array.from({ length: 200 }, (_, i) => event(i + 1));
    // Prompts 61..100 use the base rate. Prompts 101..260 are long.
    const expected =
      (820 * 2 + 40 * (6 + 80) + 19280 * 4 + 160 * (12 + 240)) / 1e6;
    for (const agg of [
      aggregateUsage(events, { table }),
      analyzeSession(events, "large", { table }).usage,
    ]) {
      expect(agg.byModel[0].pricingBuckets).toHaveLength(2);
      expect(priceRollup(agg, { table }).cost.totalCost).toBeCloseTo(
        expected,
        12,
      );
    }
  });
  it("leaves an ambiguous custom tier unpriced when size detail is lost", () => {
    const restored = JSON.parse(
      JSON.stringify(aggregateUsage([event(39), event(41)])),
    );
    const large = aggregateUsage(
      Array.from({ length: 100 }, (_, i) => event(i + 1)),
    );
    for (const agg of [restored, large]) {
      expect(priceRollup(agg, { table }).cost).toMatchObject({
        totalCost: 0,
        unpricedCount: 1,
      });
      expect(priceRollup(agg).byModel[0].matched).toBe(true);
    }
    const allLong = aggregateUsage(
      Array.from({ length: 100 }, (_, i) => event(i + 101)),
    );
    expect(priceRollup(allLong, { table }).byModel[0].matched).toBe(true);
  });
  it("keeps malformed live pricing evidence unpriced after later valid calls", () => {
    const bad = event(39).data;
    bad.usage.service_tier = "batch";
    bad.usage.serviceTier = "standard";
    const store = addUsage(newCostStore(), [
      event(40).data,
      bad,
      event(41).data,
    ]);
    expect(renderSessionCost(store, { pricingOverrides })).toContain(
      "unpriced",
    );
  });
});

describe("request-level pricing aggregation", () => {
  it("charges different prices for equal token totals distributed across different request lengths", () => {
    const short = aggregate([
      request({ inputTokens: 200000, outputTokens: 10000 }),
      request({ inputTokens: 200000, outputTokens: 10000 }),
    ]);
    const mixed = aggregate([
      request({ inputTokens: 100000, outputTokens: 10000 }),
      request({ inputTokens: 300000, outputTokens: 10000 }),
    ]);
    expect(short.totalTokens).toBe(420000);
    for (const field of [...tokenFields, "calls"])
      expect(short[field]).toBe(mixed[field]);
    // $10/M input and $50/M output; long requests cost 2x input, 1.5x output.
    expect(price(short).cost.totalCost).toBeCloseTo(5, 10);
    expect(price(mixed).cost.totalCost).toBeCloseTo(8.25, 10);
    expect(short.pricingBuckets).toHaveLength(1);
    expect(mixed.pricingBuckets).toHaveLength(2);
  });

  it.each([
    {
      label: "uncached input",
      exact: { inputTokens: 272000 },
      beyond: { inputTokens: 272001 },
      exactCost: 2.77,
      beyondCost: 5.51502,
    },
    {
      label: "cache reads",
      exact: { inputTokens: 100000, cacheReadTokens: 172000 },
      beyond: { inputTokens: 100000, cacheReadTokens: 172001 },
      exactCost: 1.222,
      beyondCost: 2.419002,
    },
    {
      label: "cache creation",
      exact: { inputTokens: 100000, cacheCreationTokens: 172000 },
      beyond: { inputTokens: 100000, cacheCreationTokens: 172001 },
      exactCost: 3.2,
      beyondCost: 6.375025,
    },
  ])(
    "counts $label at the inclusive 272000-token standard boundary",
    ({ exact, beyond, exactCost, beyondCost }) => {
      const requests = [request(exact), request(beyond)];
      expect(price(aggregate([requests[0]])).cost.totalCost).toBeCloseTo(
        exactCost,
        10,
      );
      expect(price(aggregate([requests[1]])).cost.totalCost).toBeCloseTo(
        beyondCost,
        10,
      );
      const row = aggregate(requests);
      expect(
        row.pricingBuckets.map((bucket) => bucket.requestInputTokens),
      ).toEqual([272000, 272001]);
      expect(price(row).cost.totalCost).toBeCloseTo(exactCost + beyondCost, 10);
    },
  );

  it.each(["forward", "reverse"])(
    "preserves the sum of every per-request cost component in %s order",
    (order) => {
      const requests = [
        request({ inputTokens: 150000, cacheReadTokens: 10000 }),
        request({ inputTokens: 150000, cacheCreationTokens: 10000 }),
        request({
          inputTokens: 200000,
          cacheReadTokens: 70000,
          cacheCreationTokens: 2001,
        }),
        request({
          inputTokens: 300000,
          cacheReadTokens: 10000,
          cacheCreationTokens: 5000,
        }),
        request({ inputTokens: 100000, serviceTier: "batch" }),
        request({ inputTokens: 100000, regionalProcessing: true }),
      ];
      if (order === "reverse") requests.reverse();
      const row = aggregate(requests);
      const result = price(row);
      const individual = requests.map((usage) =>
        estimateCost({ ...identity, ...usage }),
      );
      expect(row.pricingBuckets).toHaveLength(5);
      expect(result.byModel[0].matched).toBe(true);
      for (const field of [
        "inputCost",
        "outputCost",
        "cacheReadCost",
        "cacheCreationCost",
      ]) {
        expect(result.byModel[0][field]).toBeCloseTo(
          individual.reduce((sum, cost) => sum + cost[field], 0),
          10,
        );
      }
      expect(result.cost.totalCost).toBeCloseTo(
        individual.reduce((sum, cost) => sum + cost.totalCost, 0),
        10,
      );
    },
  );
});
