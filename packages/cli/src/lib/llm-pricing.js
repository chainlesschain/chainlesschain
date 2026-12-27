/**
 * llm-pricing — turn token counts into estimated $ cost.
 *
 * Layers a price table on top of the token roll-ups produced by
 * `session-usage.js`, so `cc cost` can show spend per provider/model.
 *
 * IMPORTANT: these rates are ESTIMATES of public list prices (USD per 1M
 * tokens) and drift over time. Local providers (ollama / local) are free.
 * An unmatched model is reported as `matched:false` with zero cost rather
 * than guessed — the caller surfaces it as "unpriced" so the number is never
 * silently wrong. Override or extend PRICE_TABLE below as prices change.
 *
 * Rate shape: { in: <USD per 1M input tokens>, out: <USD per 1M output> }.
 * Matching is provider-scoped, longest-pattern-first, case-insensitive
 * substring against the model id.
 */

import {
  DOCUMENTED_OPENAI_MODELS,
  DOCUMENTED_ANTHROPIC_MODELS,
  GPT6_PRICING_TERMS,
} from "./model-context-catalog.js";
import { pricingBucketsForThreshold } from "./usage-pricing-context.js";

/** Providers whose models run locally and cost nothing to call. */
export const FREE_PROVIDERS = Object.freeze([
  "ollama",
  "local",
  "llamacpp",
  "mediapipe",
]);

/**
 * Per-provider model price patterns. Each entry: { match, in, out }.
 * Order within a provider matters — more specific patterns first so
 * "gpt-4o-mini" is not shadowed by "gpt-4o".
 */
export const PRICE_TABLE = Object.freeze({
  anthropic: [
    ...Object.entries(DOCUMENTED_ANTHROPIC_MODELS).map(([match, model]) => ({
      match,
      ...model.pricing,
      exact: true,
      ...(model.pricingTerms ? { terms: model.pricingTerms } : {}),
    })),
    // Current Anthropic list prices (USD per 1M tokens), verified 2026-06-21
    // against the claude-api reference. The Opus tier dropped to $5/$25 with
    // Opus 4.5 (Nov 2025) — the old $15/$75 applies only to the retired
    // Opus 4 / 4.1. Longest-pattern-first matching (see matchRate) resolves
    // dated ids to the specific rate; bare "opus" defaults to the current price.
    { match: "fable-5", in: 10, out: 50 },
    { match: "mythos-5", in: 10, out: 50 },
    { match: "opus-4-8", in: 5, out: 25 },
    { match: "opus-4-7", in: 5, out: 25 },
    { match: "opus-4-6", in: 5, out: 25 },
    { match: "opus-4-5", in: 5, out: 25 },
    { match: "opus-4-1", in: 15, out: 75 },
    { match: "opus", in: 5, out: 25 },
    { match: "sonnet", in: 3, out: 15 },
    { match: "haiku", in: 1, out: 5 },
  ],
  openai: [
    ...Object.entries(DOCUMENTED_OPENAI_MODELS)
      .filter(([, model]) => model.pricing)
      .map(([match, model]) => ({
        match,
        ...model.pricing,
        exact: true,
        terms: Object.freeze({
          ...GPT6_PRICING_TERMS,
          ...(model.serviceMultipliers
            ? { serviceMultipliers: model.serviceMultipliers }
            : {}),
          ...(model.cacheReadMultiplier == null
            ? {}
            : { cacheReadMultiplier: model.cacheReadMultiplier }),
        }),
      })),
    // GPT-5 rates from the OpenAI model pages and API pricing table.
    // Dated IDs retain their generation's price.
    { match: "gpt-5.6-sol", in: 5, out: 30 },
    { match: "gpt-5.6-terra", in: 2, out: 12 },
    { match: "gpt-5.6-luna", in: 0.2, out: 1.2 },
    { match: "gpt-5.5-pro", in: 30, out: 180 },
    { match: "gpt-5.5", in: 5, out: 30 },
    { match: "gpt-5.4", in: 2.5, out: 15 },
    { match: "gpt-5.3-codex", in: 1.75, out: 14 },
    { match: "gpt-5.3-chat", in: 1.75, out: 14 },
    { match: "gpt-5.2", in: 1.75, out: 14 },
    { match: "gpt-5.1", in: 1.25, out: 10 },
    { match: "gpt-5-mini", in: 0.25, out: 2 },
    { match: "gpt-5-nano", in: 0.05, out: 0.4 },
    { match: "gpt-5", in: 1.25, out: 10 },
    { match: "gpt-4o-mini", in: 0.15, out: 0.6 },
    { match: "gpt-4o", in: 2.5, out: 10 },
    { match: "gpt-4-turbo", in: 10, out: 30 },
    { match: "gpt-4", in: 30, out: 60 },
    { match: "gpt-3.5", in: 0.5, out: 1.5 },
    { match: "o1-mini", in: 1.1, out: 4.4 },
    { match: "o1", in: 15, out: 60 },
  ],
  dashscope: [
    { match: "qwen-turbo", in: 0.3, out: 0.6 },
    { match: "qwen-plus", in: 0.8, out: 2 },
  ],
  deepseek: [
    // DeepSeek V4 launch-list rates for the versioned 2026-04 model ids.
    // Keep these ahead of the legacy aliases so formal budget gates never
    // treat the current V4 models as unpriced remote usage.
    { match: "deepseek-v4-pro", in: 0.435, out: 0.87 },
    { match: "deepseek-v4-flash", in: 0.14, out: 0.28 },
    { match: "reasoner", in: 0.55, out: 2.19 },
    { match: "chat", in: 0.27, out: 1.1 },
  ],
  // Volcengine Doubao — rough USD conversion of public RMB list pricing.
  volcengine: [
    // Third-party DeepSeek V4 ids exposed by Ark use the same token-accounting
    // shape. Pricing them explicitly is required by USD-capped Agent/Team runs;
    // unlisted third-party IDs must never inherit a Doubao tier's price.
    { match: "deepseek-v4-pro", in: 0.435, out: 0.87 },
    { match: "deepseek-v4-flash", in: 0.14, out: 0.28 },
    // Doubao Seed 2.0 family (2026, e.g. doubao-seed-2-0-lite-260215) is
    // natively multimodal. Rates ≈ official CNY ÷ ~7.2 (lite ≤32k is 0.6/3.6
    // CNY → $0.08/$0.50); the generic "seed" rate below underprices 2.0 output.
    { match: "seed-2-0-pro", in: 0.5, out: 2.5 },
    { match: "seed-2-0-lite", in: 0.08, out: 0.5 },
    { match: "seed-2-0-mini", in: 0.03, out: 0.3 },
    { match: "seed-1-6", in: 0.11, out: 0.28 },
    { match: "seed", in: 0.11, out: 0.28 },
    { match: "pro", in: 0.11, out: 0.28 },
    { match: "lite", in: 0.04, out: 0.08 },
    { match: "doubao", in: 0.11, out: 0.28 },
  ],
});

/**
 * Merge user-supplied price overrides (typically `config.llm.pricing`) onto the
 * built-in table. Override shape mirrors PRICE_TABLE:
 *   { "<provider>": [ { match: "<model>", in: <num>, out: <num>, exact?, terms? }, ... ] }
 *
 * Per provider, a user entry whose `match` equals a built-in pattern REPLACES
 * it; brand-new patterns are prepended so they win ties; unknown providers are
 * added. Malformed entries (missing match / non-numeric / negative / Infinity
 * rate) are skipped so a bad config line can't crash cost reporting or produce a
 * negative cost that undercounts spend. Returns a new table; never mutates
 * PRICE_TABLE or the input. Explicit terms replace (rather than partly inherit)
 * the matched terms. Invalid terms throw: silently ignoring a requested tier
 * or cache policy can materially misstate a hard budget.
 *
 * @param {object} [overrides]
 * @param {object} [base=PRICE_TABLE]
 * @returns {object} merged price table
 */
export function mergePricing(overrides, base = PRICE_TABLE) {
  const merged = {};
  for (const [p, entries] of Object.entries(base)) {
    merged[p] = entries.map((e) => ({ ...e }));
  }
  if (!overrides || typeof overrides !== "object") return merged;

  for (const [provider, rawEntries] of Object.entries(overrides)) {
    if (!Array.isArray(rawEntries)) continue;
    // lookupRate() always lowercases the provider, and built-in keys are
    // lowercase, so an override under a mixed-case key (e.g. "Anthropic")
    // would land on an unreachable key and be silently ignored. Normalize.
    const providerKey = String(provider).toLowerCase();
    const valid = rawEntries
      .filter(
        (e) =>
          e &&
          typeof e.match === "string" &&
          e.match.trim() &&
          // Rates must be finite AND non-negative — a negative price would
          // produce a negative cost that undercounts spend (and could keep a
          // CostBudget under its cap). `>= 0` also rejects NaN (NaN >= 0 is
          // false); isFinite additionally rejects Infinity.
          Number.isFinite(Number(e.in)) &&
          Number(e.in) >= 0 &&
          Number.isFinite(Number(e.out)) &&
          Number(e.out) >= 0,
      )
      .map((e) => ({
        ...(base[providerKey]?.find(
          (entry) => entry.match === e.match.toLowerCase(),
        ) || {}),
        match: e.match.toLowerCase(),
        in: Number(e.in),
        out: Number(e.out),
        ...(Object.hasOwn(e, "exact")
          ? { exact: validateExactMatch(e.exact) }
          : {}),
        ...(Object.hasOwn(e, "terms")
          ? { terms: normalizePricingTerms(e.terms) }
          : {}),
        explicitOverride: true,
      }));
    if (valid.length === 0) continue;
    const overridden = new Set(valid.map((v) => v.match));
    const kept = (merged[providerKey] || []).filter(
      (e) => !overridden.has(e.match.toLowerCase()),
    );
    merged[providerKey] = [...valid, ...kept];
  }
  return merged;
}

function validateExactMatch(value) {
  if (typeof value !== "boolean")
    throw new TypeError("pricing exact must be a boolean");
  return value;
}

/** Validate and copy the documented request-level override schema. */
export function normalizePricingTerms(value) {
  const object = (v) =>
    v !== null &&
    typeof v === "object" &&
    (Object.getPrototypeOf(v) === Object.prototype ||
      Object.getPrototypeOf(v) === null);
  const finite = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
  const fail = () => {
    throw new TypeError(
      "Invalid pricing terms: expected finite non-negative multipliers and a positive long-context threshold",
    );
  };
  const allowed = new Set([
    "cacheReadMultiplier",
    "cacheWriteMultiplier",
    "cacheWrite1hMultiplier",
    "cacheWrite12hMultiplier",
    "longContext",
    "serviceMultipliers",
  ]);
  if (!object(value) || Reflect.ownKeys(value).some((key) => !allowed.has(key)))
    fail();
  const result = {};
  for (const key of [
    "cacheReadMultiplier",
    "cacheWriteMultiplier",
    "cacheWrite1hMultiplier",
    "cacheWrite12hMultiplier",
  ]) {
    if (!Object.hasOwn(value, key)) continue;
    if (!finite(value[key])) fail();
    result[key] = value[key];
  }
  if (Object.hasOwn(value, "longContext")) {
    const tier = value.longContext;
    if (
      !object(tier) ||
      Reflect.ownKeys(tier).some(
        (key) =>
          !["threshold", "inputMultiplier", "outputMultiplier"].includes(key),
      ) ||
      !Number.isSafeInteger(tier.threshold) ||
      tier.threshold <= 0 ||
      !finite(tier.inputMultiplier) ||
      !finite(tier.outputMultiplier)
    )
      fail();
    result.longContext = Object.freeze({
      threshold: tier.threshold,
      inputMultiplier: tier.inputMultiplier,
      outputMultiplier: tier.outputMultiplier,
    });
  }
  if (Object.hasOwn(value, "serviceMultipliers")) {
    const tiers = value.serviceMultipliers;
    if (
      !object(tiers) ||
      Reflect.ownKeys(tiers).length === 0 ||
      Reflect.ownKeys(tiers).some(
        (key) =>
          ![
            "standard",
            "default",
            "auto",
            "batch",
            "flex",
            "fast",
            "priority",
            "ultrafast",
          ].includes(key) || !finite(tiers[key]),
      )
    )
      fail();
    result.serviceMultipliers = Object.freeze(
      Object.fromEntries(Object.entries(tiers)),
    );
  }
  return Object.freeze(result);
}

/**
 * Look up the rate for a provider/model, or null if unpriced.
 * @param {string} provider
 * @param {string} model
 * @param {object} [table=PRICE_TABLE] merged table from mergePricing()
 * @returns {{ in:number, out:number, pattern:string }|null}
 */
export function lookupRate(provider, model, table = PRICE_TABLE) {
  const p = String(provider || "").toLowerCase();
  const requested = String(model || "").toLowerCase();
  if (FREE_PROVIDERS.includes(p)) {
    return { in: 0, out: 0, pattern: "free" };
  }
  const entries = (table || PRICE_TABLE)[p];
  if (!entries) return null;
  const modelId = requested.slice(requested.lastIndexOf("/") + 1);
  const deepSeekVersioned =
    (p === "volcengine" || p === "deepseek") && /^deepseek-v\d/u.test(modelId);
  const doubaoFamily = /^(?:doubao|seed|pro|lite)(?:-|$)/u;
  const openAiMinorGeneration =
    p === "openai" ? /gpt-5\.\d+/u.exec(requested)?.[0] : undefined;
  const anthropicVersion =
    p === "anthropic"
      ? /(?:^|[.:/])(?:claude-)?(opus|sonnet|haiku)-(\d+)(?:[.-](\d+))?(?=[.:-]|$)/u.exec(
          requested,
        )
      : null;
  const [, family, major, revision] = anthropicVersion || [];
  // In older IDs such as claude-3-5-sonnet-20241022 the major precedes
  // the family. The trailing date must not be read as a new generation.
  const versionFirstMajor =
    p === "anthropic" && !anthropicVersion
      ? /(?:^|[.:/])claude-(\d+)(?:[.-]\d+)?-(?:opus|sonnet|haiku)(?=[.:-]|$)/u.exec(
          requested,
        )?.[1]
      : undefined;
  const datedSnapshot = /^\d{8}$/u.test(revision);
  // Normalize the version separator only for built-in alias matching.
  const alias =
    family === "opus" && major === "4"
      ? requested.replace("opus-4.", "opus-4-")
      : requested;
  // Longest pattern first so specific beats generic regardless of table order.
  const sorted = [...entries].sort((a, b) => b.match.length - a.match.length);
  for (const e of sorted) {
    const m = e.exact || e.explicitOverride ? requested : alias;
    if (e.exact ? m === e.match : m.includes(e.match)) {
      // An unrecognized new generation must not inherit an older family price.
      // Explicit operator overrides remain authoritative.
      if (!e.explicitOverride) {
        // Preserve the historical Fable 5 / 5.1 rate without silently
        // assigning it to a custom alias or a future minor generation.
        if (
          p === "anthropic" &&
          e.match === "fable-5" &&
          /fable-5[.-]\d/u.test(m) &&
          !/fable-5[.-]1$/u.test(m)
        )
          continue;
        if (
          deepSeekVersioned &&
          (!e.match.startsWith("deepseek-v") ||
            !(modelId === e.match || modelId.startsWith(e.match + "-")))
        )
          continue;
        if (
          p === "volcengine" &&
          doubaoFamily.test(e.match) &&
          !doubaoFamily.test(modelId)
        )
          continue;
      }
      if (
        openAiMinorGeneration &&
        !e.exact &&
        !e.explicitOverride &&
        e.match !== openAiMinorGeneration &&
        !e.match.startsWith(`${openAiMinorGeneration}-`)
      )
        continue;
      if (
        p === "volcengine" &&
        /(?:^|[-./])seed-\d/u.test(m) &&
        !e.explicitOverride &&
        (!/^seed-\d/u.test(e.match) ||
          !(m.endsWith(e.match) || m.includes(e.match + "-")))
      )
        continue;
      if (major === "4" && revision && !e.explicitOverride && !e.exact) {
        if (family === "haiku" && e.match === "haiku" && revision !== "5")
          continue;
        if (
          family === "sonnet" &&
          e.match === "sonnet" &&
          !datedSnapshot &&
          !["0", "5", "6"].includes(revision)
        )
          continue;
        // A numeric Opus minor must match its entire billing key. In
        // particular, 4-80 cannot use either 4-8 or the bare family price.
        if (family === "opus" && e.match.startsWith("opus")) {
          const key =
            datedSnapshot || revision === "0" ? "opus" : `opus-4-${revision}`;
          if (e.match !== key) continue;
        }
      }
      if (
        ["opus", "sonnet", "haiku"].includes(e.match) &&
        Number(major ?? versionFirstMajor) >= 5 &&
        !e.explicitOverride
      )
        continue;
      return {
        in: e.in,
        out: e.out,
        pattern: e.match,
        ...(e.terms ? { terms: e.terms } : {}),
      };
    }
  }
  return null;
}

/**
 * Estimate cost for a single usage record.
 * @returns {{ inputCost:number, outputCost:number, totalCost:number,
 *             currency:string, matched:boolean, free:boolean, rate:object|null }}
 */
// Prompt-cache price multipliers relative to the input rate. A cache WRITE
// (Anthropic 5-minute / OpenAI 30-minute) bills at 125%; longer TTLs have
// separate rates and require usage evidence. Cache READ pricing differs — Anthropic
// ~10%, OpenAI ~50%, DeepSeek ~25% of the input rate — so the default below is
// overridden per provider. Applied only when cache token counts are present, so
// non-caching usage is priced exactly as before. Public list-price estimates
// that drift; override the table via config.llm.pricing for the base rates.
export const CACHE_READ_MULTIPLIER = 0.1;
export const CACHE_WRITE_MULTIPLIER = 1.25;
export const CACHE_READ_MULTIPLIER_BY_PROVIDER = Object.freeze({
  anthropic: 0.1,
  openai: 0.5,
  deepseek: 0.25,
});

function cacheReadMultiplier(provider) {
  const p = String(provider || "").toLowerCase();
  return CACHE_READ_MULTIPLIER_BY_PROVIDER[p] ?? CACHE_READ_MULTIPLIER;
}

export function estimateCost({
  provider,
  model,
  inputTokens = 0,
  outputTokens = 0,
  cacheReadTokens = 0,
  cacheCreationTokens = 0,
  cacheCreation5mTokens,
  cacheCreation1hTokens,
  cacheCreation30mTokens,
  cacheCreation12hTokens,
  cacheCreationInvalid = false,
  pricingContextInvalid = false,
  requestInputTokens,
  serviceTier = "standard",
  regionalProcessing = false,
  table,
} = {}) {
  const rate = lookupRate(provider, model, table);
  const splitPresent =
    cacheCreation5mTokens != null || cacheCreation1hTokens != null;
  const splitValid =
    splitPresent &&
    Number.isSafeInteger(cacheCreation5mTokens) &&
    cacheCreation5mTokens >= 0 &&
    Number.isSafeInteger(cacheCreation1hTokens) &&
    cacheCreation1hTokens >= 0 &&
    cacheCreation5mTokens + cacheCreation1hTokens === cacheCreationTokens;
  const openaiSplitPresent =
    cacheCreation30mTokens != null || cacheCreation12hTokens != null;
  const openaiSplitValid =
    openaiSplitPresent &&
    Number.isSafeInteger(cacheCreation30mTokens) &&
    cacheCreation30mTokens >= 0 &&
    Number.isSafeInteger(cacheCreation12hTokens) &&
    cacheCreation12hTokens >= 0 &&
    cacheCreation30mTokens + cacheCreation12hTokens === cacheCreationTokens;
  const missingCacheEvidence =
    cacheCreationInvalid ||
    (splitPresent && !splitValid) ||
    (openaiSplitPresent && !openaiSplitValid) ||
    (openaiSplitPresent && splitPresent) ||
    (openaiSplitPresent && rate?.terms?.cacheWrite12hMultiplier == null) ||
    (splitPresent && rate?.terms?.cacheWrite12hMultiplier != null) ||
    (rate?.terms?.cacheWrite12hMultiplier != null &&
      cacheCreationTokens > 0 &&
      !openaiSplitValid) ||
    (rate?.terms?.cacheWrite1hMultiplier != null &&
      cacheCreationTokens > 0 &&
      !splitValid);
  const tierMultiplier = rate?.terms?.serviceMultipliers
    ? Object.hasOwn(rate.terms.serviceMultipliers, serviceTier)
      ? rate.terms.serviceMultipliers[serviceTier]
      : null
    : ["standard", "default"].includes(serviceTier)
      ? 1
      : null;
  if (
    !rate ||
    tierMultiplier == null ||
    missingCacheEvidence ||
    pricingContextInvalid
  ) {
    return {
      inputCost: 0,
      outputCost: 0,
      cacheReadCost: 0,
      cacheCreationCost: 0,
      totalCost: 0,
      currency: "USD",
      matched: false,
      free: false,
      rate: null,
    };
  }
  const promptTokens =
    requestInputTokens ??
    Number(inputTokens) + Number(cacheReadTokens) + Number(cacheCreationTokens);
  const longContext = rate.terms?.longContext;
  const longPrompt = longContext && promptTokens > longContext.threshold;
  const inputMultiplier = longPrompt ? longContext.inputMultiplier : 1;
  const outputMultiplier = longPrompt ? longContext.outputMultiplier : 1;
  const multiplier = tierMultiplier * (regionalProcessing ? 1.1 : 1);
  // Keep full IEEE-754 precision throughout authority and budget arithmetic.
  // Rounding each component to six decimals lets a real sub-microdollar call
  // become zero and can make a hard `maxUsd` gate pass incorrectly. Display
  // surfaces may format these values, but safety decisions consume the raw sum.
  const inputCost =
    (Number(inputTokens) / 1e6) * rate.in * inputMultiplier * multiplier;
  const outputCost =
    (Number(outputTokens) / 1e6) * rate.out * outputMultiplier * multiplier;
  const cacheReadCost =
    (Number(cacheReadTokens) / 1e6) *
    rate.in *
    (rate.terms?.cacheReadMultiplier ?? cacheReadMultiplier(provider)) *
    inputMultiplier *
    multiplier;
  const cacheCreationCost =
    ((openaiSplitValid
      ? cacheCreation30mTokens *
          (rate.terms.cacheWriteMultiplier ?? CACHE_WRITE_MULTIPLIER) +
        cacheCreation12hTokens * rate.terms.cacheWrite12hMultiplier
      : splitValid
        ? cacheCreation5mTokens *
            (rate.terms?.cacheWriteMultiplier ?? CACHE_WRITE_MULTIPLIER) +
          cacheCreation1hTokens * (rate.terms?.cacheWrite1hMultiplier ?? 2)
        : Number(cacheCreationTokens) *
          (rate.terms?.cacheWriteMultiplier ?? CACHE_WRITE_MULTIPLIER)) /
      1e6) *
    rate.in *
    inputMultiplier *
    multiplier;
  return {
    inputCost,
    outputCost,
    cacheReadCost,
    cacheCreationCost,
    totalCost: inputCost + outputCost + cacheReadCost + cacheCreationCost,
    currency: "USD",
    matched: true,
    free: rate.pattern === "free",
    rate: { in: rate.in, out: rate.out, pattern: rate.pattern },
  };
}

/**
 * Augment a session-usage aggregate ({ total, byModel:[...] }) with cost.
 * Returns a new object — does not mutate the input.
 *
 * Each byModel row gains: cost, currency, matched. The returned `cost`
 * top-level sums priced rows; `unpriced` lists provider/model rows that had
 * usage but no matching rate (their tokens are excluded from `cost.totalCost`).
 */
export function priceRollup(aggregate, { table } = {}) {
  const byModel = (aggregate?.byModel || []).map((row) => {
    let est = estimateCost({
      provider: row.provider,
      model: row.model,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      cacheReadTokens: row.cacheReadTokens,
      cacheCreationTokens: row.cacheCreationTokens,
      cacheCreation5mTokens: row.cacheCreation5mTokens,
      cacheCreation1hTokens: row.cacheCreation1hTokens,
      cacheCreation30mTokens: row.cacheCreation30mTokens,
      cacheCreation12hTokens: row.cacheCreation12hTokens,
      cacheCreationInvalid: row.cacheCreationInvalid,
      pricingContextInvalid:
        row.pricingContextInvalid === true ||
        (String(row.provider).toLowerCase() === "anthropic" &&
          String(row.model).toLowerCase() === "claude-haiku-5-5" &&
          row.regionalProcessing == null &&
          row.regional_processing == null),
      serviceTier: row.serviceTier ?? row.service_tier ?? "standard",
      regionalProcessing:
        row.regionalProcessing ?? row.regional_processing ?? false,
      table,
    });
    const terms = lookupRate(row.provider, row.model, table)?.terms;
    const buckets = Array.isArray(row.pricingBuckets)
      ? pricingBucketsForThreshold(row, terms?.longContext?.threshold)
      : undefined;
    if (buckets?.length) {
      const estimates = buckets.map((bucket) =>
        estimateCost({
          provider: row.provider,
          model: row.model,
          ...bucket,
          table,
        }),
      );
      est = { ...est, matched: estimates.every((entry) => entry.matched) };
      for (const field of [
        "inputCost",
        "outputCost",
        "cacheReadCost",
        "cacheCreationCost",
        "totalCost",
      ]) {
        est[field] = estimates.reduce((sum, entry) => sum + entry[field], 0);
      }
    } else if (
      buckets === null ||
      ((terms?.longContext || terms?.serviceMultipliers) && row.calls > 1)
    ) {
      // Legacy or incomplete evidence cannot establish the active tiers.
      est = {
        ...est,
        matched: false,
        inputCost: 0,
        outputCost: 0,
        cacheReadCost: 0,
        cacheCreationCost: 0,
        totalCost: 0,
      };
    }
    return {
      ...row,
      cost: est.totalCost,
      inputCost: est.inputCost,
      outputCost: est.outputCost,
      cacheReadCost: est.cacheReadCost,
      cacheCreationCost: est.cacheCreationCost,
      currency: est.currency,
      matched: est.matched,
      free: est.free,
    };
  });

  let totalCost = 0;
  const unpriced = [];
  for (const row of byModel) {
    if (row.matched) {
      totalCost += row.cost;
    } else if (
      row.totalTokens > 0 ||
      row.cacheReadTokens > 0 ||
      row.cacheCreationTokens > 0
    ) {
      unpriced.push({
        provider: row.provider,
        model: row.model,
        totalTokens: row.totalTokens,
      });
    }
  }

  return {
    ...aggregate,
    byModel,
    cost: {
      totalCost,
      currency: "USD",
      unpricedCount: unpriced.length,
    },
    unpriced,
  };
}
