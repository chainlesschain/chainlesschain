import { describe, it, expect } from "vitest";
import {
  lookupRate,
  estimateCost,
  priceRollup,
  mergePricing,
  FREE_PROVIDERS,
  PRICE_TABLE,
  normalizePricingTerms,
} from "../../src/lib/llm-pricing.js";

describe("llm-pricing — pricing term validation", () => {
  it("accepts every built-in model's request pricing terms", () => {
    for (const entries of Object.values(PRICE_TABLE)) {
      for (const entry of entries) {
        if (entry.terms) {
          expect(normalizePricingTerms(entry.terms)).toEqual(entry.terms);
        }
      }
    }
  });

  it("still rejects unknown tiers and invalid paid-tier multipliers", () => {
    for (const serviceMultipliers of [
      { unknown: 1 },
      { priority: -1 },
      { ultrafast: Infinity },
      { ultrafast: "6" },
    ]) {
      expect(() => normalizePricingTerms({ serviceMultipliers })).toThrow(
        /Invalid pricing terms/,
      );
    }
  });
});

describe("llm-pricing — lookupRate", () => {
  it("treats local providers as free", () => {
    for (const p of FREE_PROVIDERS) {
      expect(lookupRate(p, "anything")).toEqual({
        in: 0,
        out: 0,
        pattern: "free",
      });
    }
  });

  it("matches the most specific pattern first (gpt-4o-mini before gpt-4o)", () => {
    expect(lookupRate("openai", "gpt-4o-mini-2024").pattern).toBe(
      "gpt-4o-mini",
    );
    expect(lookupRate("openai", "gpt-4o-2024").pattern).toBe("gpt-4o");
  });

  it("is case-insensitive on provider and model", () => {
    expect(lookupRate("Anthropic", "Claude-3-OPUS").pattern).toBe("opus");
  });

  it("resolves the GPT-5 family without shadowing (5.5 not caught by 5)", () => {
    expect(lookupRate("openai", "gpt-5.5-pro").pattern).toBe("gpt-5.5-pro");
    expect(lookupRate("openai", "gpt-5.5-instant").pattern).toBe("gpt-5.5");
    expect(lookupRate("openai", "gpt-5.5-2026-04-23")).toMatchObject({
      in: 5,
      out: 30,
    });
    expect(lookupRate("openai", "gpt-5-mini").pattern).toBe("gpt-5-mini");
    expect(lookupRate("openai", "gpt-5-nano")).toMatchObject({
      in: 0.05,
      out: 0.4,
    });
    expect(lookupRate("openai", "gpt-5")).toMatchObject({ in: 1.25, out: 10 });
  });

  it("does not apply an older GPT-5 price to an unknown minor generation", () => {
    for (const model of ["gpt-5.99", "openai/gpt-5.50-2026-12-01"]) {
      expect(lookupRate("openai", model)).toBeNull();
    }
    expect(lookupRate("openai", "gpt-5.2-2025-12-11")).toMatchObject({
      in: 1.75,
      out: 14,
    });
    expect(lookupRate("openai", "gpt-5.6-terra")).toMatchObject({
      in: 2,
      out: 12,
    });
    const custom = mergePricing({
      openai: [{ match: "gpt-5.99", in: 2, out: 3 }],
    });
    expect(lookupRate("openai", "gpt-5.99", custom)).toMatchObject({
      in: 2,
      out: 3,
    });
  });

  it("uses current Opus pricing ($5/$25) and prices Fable 5 / Opus 4.x snapshots", () => {
    // The Opus tier dropped to $5/$25 with Opus 4.5 — the table must NOT bill
    // the old $15/$75 for current Opus, or cc cost / /cost overcounts 3x.
    expect(lookupRate("anthropic", "claude-opus-4-8")).toMatchObject({
      in: 5,
      out: 25,
    });
    expect(lookupRate("anthropic", "claude-opus-4-7")).toMatchObject({
      in: 5,
      out: 25,
    });
    expect(lookupRate("anthropic", "claude-opus-4-6")).toMatchObject({
      in: 5,
      out: 25,
    });
    expect(lookupRate("anthropic", "claude-opus-4-5-20251101")).toMatchObject({
      in: 5,
      out: 25,
    });
    // bare "opus" defaults to the current price, not the retired $15/$75
    expect(lookupRate("anthropic", "claude-opus")).toMatchObject({
      in: 5,
      out: 25,
    });
    // the one deprecated-but-live $15/$75 snapshot keeps its real rate
    expect(lookupRate("anthropic", "claude-opus-4-1-20250805")).toMatchObject({
      in: 15,
      out: 75,
    });
    // Fable 5 ($10/$50) was previously unpriced
    expect(lookupRate("anthropic", "claude-fable-5")).toMatchObject({
      in: 10,
      out: 50,
    });
    // Sonnet / Haiku unchanged
    expect(lookupRate("anthropic", "claude-sonnet-4-6")).toMatchObject({
      in: 3,
      out: 15,
    });
    expect(lookupRate("anthropic", "claude-haiku-4-5")).toMatchObject({
      in: 1,
      out: 5,
    });
  });

  it.each([
    "claude-opus-4-80",
    "claude-opus-4-99",
    "claude-opus-4-10-20251001",
    "anthropic/claude-opus-4.99",
    "us.anthropic.claude-opus-9-0-20251001-v1:0",
    "us.anthropic.claude-sonnet-9-0-20251001-v1:0",
    "us.anthropic.claude-haiku-9-0-20251001-v1:0",
    "anthropic/claude-sonnet-9-0",
    "claude-99-sonnet",
    "claude-88-opus",
    "claude-88-haiku",
    "anthropic/claude-88-4-opus",
    "us.anthropic.claude-88-5-sonnet-20241022-v2:0",
    "Claude-88.5-Haiku-20241022",
  ])("requires a price for the full Anthropic version %s", (model) => {
    const provider = "anthropic";
    expect(lookupRate(provider, model)).toBeNull();
    expect(
      estimateCost({ provider, model, inputTokens: 1000, outputTokens: 1000 }),
    ).toMatchObject({ matched: false, free: false, rate: null });
    const table = mergePricing({
      anthropic: [{ match: model, exact: true, in: 2, out: 7 }],
    });
    expect(lookupRate(provider, model, table)).toMatchObject({ in: 2, out: 7 });
  });

  it("honors explicit rates for version-first Anthropic names", () => {
    const model = "claude-88-sonnet";
    const table = mergePricing({
      anthropic: [
        { match: model, exact: true, in: 2, out: 7 },
        { match: "sonnet", in: 3, out: 9 },
      ],
    });
    expect(lookupRate("anthropic", model, table)).toEqual({
      pattern: model,
      in: 2,
      out: 7,
    });
    expect(lookupRate("anthropic", model + "-20241022", table)).toEqual({
      pattern: "sonnet",
      in: 3,
      out: 9,
    });
  });

  it("keeps exact Anthropic prices separate from legacy and dated aliases", () => {
    for (const [model, pattern, input, output] of [
      ["claude-opus-5-5", "claude-opus-5-5", 4, 20],
      ["claude-haiku-5-5", "claude-haiku-5-5", 0.1, 0.5],
      ["claude-haiku-4-5-20251001", "haiku", 1, 5],
      ["claude-opus", "opus", 5, 25],
      ["claude-opus-4-20250514", "opus", 5, 25],
      ["us.anthropic.claude-opus-4-1-20250805-v1:0", "opus-4-1", 15, 75],
      ["anthropic/claude-opus-4-8", "opus-4-8", 5, 25],
      ["anthropic/claude-opus-4.8", "opus-4-8", 5, 25],
      ["us.anthropic.claude-sonnet-4-5-20250929-v1:0", "sonnet", 3, 15],
      ["claude-3-opus-20240229", "opus", 5, 25],
      ["claude-3-5-sonnet-20241022", "sonnet", 3, 15],
      ["us.anthropic.claude-3-5-haiku-20241022-v1:0", "haiku", 1, 5],
    ]) {
      expect(lookupRate("anthropic", model)).toMatchObject({
        pattern,
        in: input,
        out: output,
      });
    }
  });

  it("leaves unknown Haiku 4 minors unpriced for reporting and budget lookup", () => {
    const provider = "anthropic";
    const model = "claude-haiku-4-9";
    for (const known of ["claude-haiku-4-5", "claude-haiku-4-5-20251001"]) {
      expect(lookupRate(provider, known)).toMatchObject({ in: 1, out: 5 });
    }
    for (const unknown of [
      model,
      "us.anthropic.claude-haiku-4-9-20251001-v1:0",
    ]) {
      expect(lookupRate(provider, unknown)).toBeNull();
      expect(
        estimateCost({
          provider,
          model: unknown,
          inputTokens: 1000,
          outputTokens: 1000,
        }),
      ).toMatchObject({ matched: false, free: false, rate: null });
    }
    const table = mergePricing({
      anthropic: [{ match: "haiku", in: 2, out: 7 }],
    });
    expect(lookupRate(provider, model, table)).toMatchObject({ in: 2, out: 7 });
  });

  it("does not charge the legacy Sonnet rate for an unlisted 4.x minor", () => {
    const provider = "anthropic";
    for (const model of [
      "claude-sonnet-4-20250514",
      "claude-sonnet-4-5-20250929",
      "claude-sonnet-4-6",
    ]) {
      expect(lookupRate(provider, model)).toMatchObject({ in: 3, out: 15 });
    }
    const model = "claude-sonnet-4-7";
    for (const variant of [
      model,
      "us.anthropic.claude-sonnet-4-7-20251001-v1:0",
    ]) {
      expect(lookupRate(provider, variant)).toBeNull();
      expect(
        estimateCost({ provider, model: variant, inputTokens: 1000 }),
      ).toMatchObject({ matched: false, rate: null });
    }
    const table = mergePricing({
      anthropic: [{ match: model, in: 2, out: 9 }],
    });
    expect(lookupRate(provider, model, table)).toMatchObject({ in: 2, out: 9 });
    expect(lookupRate("openai", "gpt-5.2")).toMatchObject({
      in: 1.75,
      out: 14,
    });
  });

  it("prices Doubao Seed 2.0 above the generic seed fallback", () => {
    // doubao-seed-2-0-lite-260215 must hit the 2.0 lite rate (out 0.5), not the
    // generic "seed" 0.28 that underprices 2.0 output by ~2x.
    expect(
      lookupRate("volcengine", "doubao-seed-2-0-lite-260215"),
    ).toMatchObject({ in: 0.08, out: 0.5 });
    expect(
      lookupRate("volcengine", "doubao-seed-2-0-mini-260215"),
    ).toMatchObject({ in: 0.03, out: 0.3 });
    expect(
      lookupRate("volcengine", "doubao-seed-2-0-pro-260215"),
    ).toMatchObject({ in: 0.5, out: 2.5 });
    // older 1.6 vision id still resolves to its own rate
    expect(
      lookupRate("volcengine", "doubao-seed-1-6-vision-250815").pattern,
    ).toBe("seed-1-6");
  });

  it("leaves unknown Seed generations unpriced while honoring explicit overrides", () => {
    const model = "doubao-seed-3-0-pro-260215";
    expect(lookupRate("volcengine", model)).toBeNull();
    expect(lookupRate("volcengine", "doubao-seed-2-1-pro")).toBeNull();
    expect(lookupRate("volcengine", "doubao-seed-1-60-pro")).toBeNull();
    expect(
      estimateCost({
        provider: "volcengine",
        model,
        inputTokens: 1e6,
        outputTokens: 1e6,
      }),
    ).toMatchObject({ matched: false, totalCost: 0, rate: null });
    const rolled = priceRollup({
      byModel: [
        {
          provider: "volcengine",
          model: "doubao-seed-2-0-pro-260215",
          inputTokens: 1e6,
          outputTokens: 0,
          totalTokens: 1e6,
          calls: 1,
        },
        {
          provider: "volcengine",
          model,
          inputTokens: 1e6,
          outputTokens: 0,
          totalTokens: 1e6,
          calls: 1,
        },
      ],
    });
    expect(rolled.cost).toMatchObject({ totalCost: 0.5, unpricedCount: 1 });
    const overrides = mergePricing({
      volcengine: [{ match: "seed", in: 1, out: 2 }],
    });
    expect(lookupRate("volcengine", model, overrides)).toMatchObject({
      in: 1,
      out: 2,
    });
  });

  it("prices the DeepSeek V4 models used by protected quality evals", () => {
    expect(
      lookupRate("volcengine", "deepseek-v4-flash-ga-260731"),
    ).toMatchObject({
      pattern: "deepseek-v4-flash",
      in: 0.14,
      out: 0.28,
    });
    expect(lookupRate("volcengine", "deepseek-v4-pro-260425")).toMatchObject({
      pattern: "deepseek-v4-pro",
      in: 0.435,
      out: 0.87,
    });
    expect(lookupRate("deepseek", "deepseek-v4-flash")).toMatchObject({
      pattern: "deepseek-v4-flash",
      in: 0.14,
      out: 0.28,
    });
  });

  it("keeps Ark third-party IDs out of built-in Doubao rates", () => {
    for (const model of [
      "deepseek-v5-pro",
      "deepseek-v5-lite",
      "other-v2-pro",
      "other-seed",
    ]) {
      expect(lookupRate("volcengine", model)).toBeNull();
    }
    for (const provider of ["deepseek", "volcengine"]) {
      expect(
        lookupRate(provider, "DeepSeek/DeepSeek-V4-Pro-260425")?.pattern,
      ).toBe("deepseek-v4-pro");
      expect(lookupRate(provider, "deepseek-v4-prototype")).toBeNull();
      expect(lookupRate(provider, "deepseek-v5-chat")).toBeNull();
    }
    expect(lookupRate("volcengine", "pro-32k")?.pattern).toBe("pro");
    expect(
      lookupRate("volcengine", "doubao-seed-2-0-lite-260215")?.pattern,
    ).toBe("seed-2-0-lite");
    const overrides = mergePricing({
      volcengine: [{ match: "deepseek-v5-pro", in: 1, out: 2 }],
    });
    expect(
      lookupRate("volcengine", "deepseek-v5-pro", overrides),
    ).toMatchObject({ in: 1, out: 2 });
    const usage = {
      provider: "volcengine",
      model: "deepseek-v5-pro",
      inputTokens: 1e6,
      outputTokens: 1e6,
      totalTokens: 2e6,
    };
    const report = priceRollup({ byModel: [usage] });
    expect(report.cost).toMatchObject({ totalCost: 0, unpricedCount: 1 });
    expect(report.unpriced).toMatchObject([
      { model: usage.model, totalTokens: 2e6 },
    ]);
  });

  it("returns null for an unknown provider or model", () => {
    expect(lookupRate("mystery", "x")).toBeNull();
    expect(lookupRate("openai", "totally-unknown")).toBeNull();
  });
});

describe("llm-pricing — estimateCost", () => {
  it("computes input/output cost from MTok rates", () => {
    // sonnet = in 3 / out 15 per 1M
    const c = estimateCost({
      provider: "anthropic",
      model: "claude-3-5-sonnet",
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
    });
    expect(c.matched).toBe(true);
    expect(c.inputCost).toBeCloseTo(3, 6);
    expect(c.outputCost).toBeCloseTo(15, 6);
    expect(c.totalCost).toBeCloseTo(18, 6);
    expect(c.currency).toBe("USD");
  });

  it("preserves sub-microdollar charges for hard budget decisions", () => {
    const c = estimateCost({
      provider: "openai",
      model: "gpt-5-nano",
      inputTokens: 1,
      outputTokens: 0,
    });
    expect(c.matched).toBe(true);
    expect(c.free).toBe(false);
    expect(c.inputCost).toBe(5e-8);
    expect(c.totalCost).toBe(5e-8);
  });

  it("local model costs nothing but is matched+free", () => {
    const c = estimateCost({
      provider: "ollama",
      model: "qwen2.5:7b",
      inputTokens: 5000,
      outputTokens: 5000,
    });
    expect(c.matched).toBe(true);
    expect(c.free).toBe(true);
    expect(c.totalCost).toBe(0);
  });

  it("unknown model → unmatched, zero cost (never guessed)", () => {
    const c = estimateCost({
      provider: "openai",
      model: "ghost-model",
      inputTokens: 1000,
      outputTokens: 1000,
    });
    expect(c.matched).toBe(false);
    expect(c.totalCost).toBe(0);
    expect(c.rate).toBeNull();
  });
});

describe("llm-pricing — priceRollup", () => {
  it("sums priced rows and lists unpriced ones separately", () => {
    const aggregate = {
      total: { inputTokens: 0, outputTokens: 0, totalTokens: 0, calls: 0 },
      byModel: [
        {
          provider: "anthropic",
          model: "claude-3-5-sonnet",
          inputTokens: 1_000_000,
          outputTokens: 0,
          totalTokens: 1_000_000,
          calls: 1,
        },
        {
          provider: "openai",
          model: "ghost-model",
          inputTokens: 500,
          outputTokens: 500,
          totalTokens: 1000,
          calls: 1,
        },
      ],
    };
    const r = priceRollup(aggregate);
    expect(r.cost.totalCost).toBeCloseTo(3, 6); // only the sonnet row
    expect(r.cost.unpricedCount).toBe(1);
    expect(r.unpriced).toEqual([
      { provider: "openai", model: "ghost-model", totalTokens: 1000 },
    ]);
    // does not mutate input
    expect(aggregate.byModel[0].cost).toBeUndefined();
  });

  it("handles an empty aggregate", () => {
    const r = priceRollup({ total: {}, byModel: [] });
    expect(r.cost.totalCost).toBe(0);
    expect(r.byModel).toEqual([]);
    expect(r.unpriced).toEqual([]);
  });

  it("threads a custom table through priceRollup", () => {
    const table = mergePricing({ mystery: [{ match: "x", in: 10, out: 0 }] });
    const r = priceRollup(
      {
        total: {},
        byModel: [
          {
            provider: "mystery",
            model: "x-1",
            inputTokens: 1_000_000,
            outputTokens: 0,
            totalTokens: 1_000_000,
            calls: 1,
          },
        ],
      },
      { table },
    );
    expect(r.cost.totalCost).toBeCloseTo(10, 6);
    expect(r.cost.unpricedCount).toBe(0);
  });
});

describe("llm-pricing — mergePricing (config overrides)", () => {
  it("adds a brand-new provider rate usable by lookupRate", () => {
    const table = mergePricing({
      myprovider: [{ match: "custom", in: 2, out: 8 }],
    });
    expect(lookupRate("myprovider", "custom-v1", table)).toEqual({
      in: 2,
      out: 8,
      pattern: "custom",
    });
    // built-in providers still present
    expect(lookupRate("openai", "gpt-4o", table).pattern).toBe("gpt-4o");
  });

  it("normalizes a mixed-case provider key so the override applies", () => {
    // lookupRate lowercases the provider; an override under "Anthropic"
    // must merge into the lowercase "anthropic" table, not a dead key.
    const table = mergePricing({
      Anthropic: [{ match: "claude-opus", in: 4, out: 20 }],
    });
    expect(lookupRate("anthropic", "claude-opus-4", table)).toMatchObject({
      in: 4,
      out: 20,
    });
    // and the original built-in table is untouched
    expect(lookupRate("anthropic", "claude-opus-4")).not.toMatchObject({
      in: 4,
      out: 20,
    });
  });

  it("a user entry replaces a built-in pattern of the same match", () => {
    const before = lookupRate("openai", "gpt-4o");
    expect(before).toMatchObject({ in: 2.5, out: 10 });
    const table = mergePricing({
      openai: [{ match: "gpt-4o", in: 99, out: 1 }],
    });
    expect(lookupRate("openai", "gpt-4o", table)).toMatchObject({
      in: 99,
      out: 1,
    });
    // does not mutate the built-in table (default lookup unchanged)
    expect(lookupRate("openai", "gpt-4o")).toMatchObject({ in: 2.5, out: 10 });
  });

  it("skips malformed override entries without throwing", () => {
    const table = mergePricing({
      openai: [
        { match: "", in: 1, out: 1 }, // empty match
        { match: "good", in: 5, out: 6 },
        { match: "bad", in: "NaN", out: 2 }, // non-numeric
        null,
      ],
    });
    expect(lookupRate("openai", "good-1", table)).toMatchObject({
      in: 5,
      out: 6,
    });
    expect(lookupRate("openai", "bad-1", table)).toBeNull();
  });

  it("rejects negative and Infinity rates (a price can't be < 0 or unbounded)", () => {
    const table = mergePricing({
      anthropic: [
        { match: "haiku", in: -5, out: 10 }, // negative input rate
        { match: "neg-out", in: 2, out: -1 }, // negative output rate
        { match: "inf", in: Infinity, out: 1 }, // unbounded
        { match: "ok", in: 4, out: 8 }, // valid → kept
      ],
    });
    // The negative haiku override is dropped → the built-in haiku rate stands.
    expect(lookupRate("anthropic", "claude-haiku", table)).toMatchObject({
      in: 1,
      out: 5,
    });
    // Other invalid entries never enter the table…
    expect(lookupRate("anthropic", "neg-out-x", table)).toBeNull();
    expect(lookupRate("anthropic", "inf-x", table)).toBeNull();
    // …and the one valid override does apply.
    expect(lookupRate("anthropic", "ok-x", table)).toMatchObject({
      in: 4,
      out: 8,
    });
  });

  it("returns the base table untouched when overrides are absent/invalid", () => {
    expect(lookupRate("openai", "gpt-4o", mergePricing()).pattern).toBe(
      "gpt-4o",
    );
    expect(lookupRate("openai", "gpt-4o", mergePricing("nope")).pattern).toBe(
      "gpt-4o",
    );
  });
});
