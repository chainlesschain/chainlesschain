// Compatibility catalog: these legacy values are retained verbatim. They are
// planning assumptions, not recently verified provider capability guarantees.
export const CONTEXT_WINDOWS = Object.freeze({
  "qwen2.5:7b": 32768,
  "qwen2.5:14b": 32768,
  "qwen2.5-coder:14b": 32768,
  "qwen2:7b": 32768,
  "llama3:8b": 8192,
  "mistral:7b": 32768,
  "codellama:7b": 16384,
  "gpt-4o": 128000,
  "gpt-4o-mini": 128000,
  "gpt-4-turbo": 128000,
  "gpt-3.5-turbo": 16385,
  o1: 200000,
  "claude-opus-4-6": 200000,
  "claude-sonnet-4-6": 200000,
  "claude-haiku-4-5-20251001": 200000,
  "deepseek-chat": 64000,
  "deepseek-coder": 64000,
  "deepseek-reasoner": 64000,
  "qwen-turbo": 131072,
  "qwen-plus": 131072,
  "qwen-max": 32768,
  "gemini-2.0-flash": 1048576,
  "gemini-2.0-pro": 1048576,
  "gemini-1.5-flash": 1048576,
  "moonshot-v1-auto": 131072,
  "moonshot-v1-8k": 8192,
  "moonshot-v1-32k": 32768,
  "moonshot-v1-128k": 131072,
  "doubao-seed-1-6-251015": 32768,
  "doubao-seed-2-1-pro-260628": 32768,
  _provider_defaults: Object.freeze({
    ollama: 32768,
    openai: 128000,
    anthropic: 200000,
    deepseek: 64000,
    dashscope: 131072,
    gemini: 1048576,
    kimi: 131072,
    volcengine: 32768,
    minimax: 32768,
    mistral: 32768,
  }),
});

export const MODEL_CAPABILITY_CATALOG_VERSION = "2026-10-29";

// Explicit ownership prevents a model name served by an unrelated provider
// from silently inheriting another provider's catalog window.
export const LEGACY_MODEL_PROVIDERS = Object.freeze({
  "qwen2.5:7b": "ollama",
  "qwen2.5:14b": "ollama",
  "qwen2.5-coder:14b": "ollama",
  "qwen2:7b": "ollama",
  "llama3:8b": "ollama",
  "mistral:7b": "ollama",
  "codellama:7b": "ollama",
  "gpt-4o": "openai",
  "gpt-4o-mini": "openai",
  "gpt-4-turbo": "openai",
  "gpt-3.5-turbo": "openai",
  o1: "openai",
  "claude-opus-4-6": "anthropic",
  "claude-sonnet-4-6": "anthropic",
  "claude-haiku-4-5-20251001": "anthropic",
  "deepseek-chat": "deepseek",
  "deepseek-coder": "deepseek",
  "deepseek-reasoner": "deepseek",
  "qwen-turbo": "dashscope",
  "qwen-plus": "dashscope",
  "qwen-max": "dashscope",
  "gemini-2.0-flash": "gemini",
  "gemini-2.0-pro": "gemini",
  "gemini-1.5-flash": "gemini",
  "moonshot-v1-auto": "kimi",
  "moonshot-v1-8k": "kimi",
  "moonshot-v1-32k": "kimi",
  "moonshot-v1-128k": "kimi",
  "doubao-seed-1-6-251015": "volcengine",
  "doubao-seed-2-1-pro-260628": "volcengine",
});

// Official pages reviewed on each entry's review date. These describe the
// named models, not endpoint access, account entitlement, or a live CLI run.
export const DOCUMENTED_OPENAI_MODELS = Object.freeze({
  ...Object.fromEntries(
    [
      ["gpt-6.2-sol", 2, 10],
      ["gpt-6.3-astra", 8, 40],
    ].map(([model, input, output]) => [
      model,
      Object.freeze({
        catalogVersion: "2026-12-13",
        reviewedAt: "2026-12-13",
        contextWindowTokens: 1050000,
        advertisedMaxInputTokens: 922000,
        advertisedMaxOutputTokens: 128000,
        requiresResponsesForTools: true,
        reasoningEfforts: Object.freeze([
          "low",
          "medium",
          "high",
          "xhigh",
          "max",
        ]),
        serviceTiers: Object.freeze(["standard", "default", "auto", "fast"]),
        serviceMultipliers: Object.freeze({
          standard: 1,
          default: 1,
          auto: 1,
          batch: 0.5,
          fast: 2,
        }),
        pricing: Object.freeze({ in: input, out: output }),
        cacheReadMultiplier: 0.05,
        sources: Object.freeze([
          `https://developers.openai.com/api/docs/models/${model}`,
        ]),
      }),
    ]),
  ),
  "gpt-6.1-terra": Object.freeze({
    reviewedAt: "2026-10-29",
    serviceTiers: Object.freeze([
      "standard",
      "default",
      "auto",
      "fast",
      "priority",
      "flex",
    ]),
    serviceMultipliers: Object.freeze({
      standard: 1,
      default: 1,
      auto: 1,
      batch: 0.5,
      flex: 0.5,
      fast: 2,
      priority: 2,
    }),
    contextWindowTokens: 1050000,
    advertisedMaxInputTokens: 922000,
    advertisedMaxOutputTokens: 128000,
    requiresResponsesForTools: true,
    reasoningEfforts: Object.freeze([
      "none",
      "low",
      "medium",
      "high",
      "xhigh",
      "max",
    ]),
    defaultReasoningEffort: "medium",
    pricing: Object.freeze({ in: 1, out: 5 }),
    cacheReadMultiplier: 0.05,
    sources: Object.freeze([
      "https://developers.openai.com/api/docs/models/gpt-6.1-terra",
      "https://developers.openai.com/api/docs/guides/latest-model",
      "https://developers.openai.com/api/docs/pricing",
      "https://developers.openai.com/api/docs/guides/prompt-caching",
    ]),
  }),
  "gpt-6.1-sol": Object.freeze({
    reviewedAt: "2026-10-15",
    serviceTiers: Object.freeze([
      "standard",
      "default",
      "auto",
      "fast",
      "priority",
      "flex",
      "ultrafast",
    ]),
    serviceMultipliers: Object.freeze({
      standard: 1,
      default: 1,
      auto: 1,
      batch: 0.5,
      flex: 0.5,
      fast: 2,
      priority: 2,
      ultrafast: 6,
    }),
    contextWindowTokens: 1050000,
    advertisedMaxOutputTokens: 128000,
    requiresResponsesForTools: true,
    reasoningEfforts: Object.freeze(["low", "medium", "high", "xhigh", "max"]),
    pricing: Object.freeze({ in: 2, out: 10 }),
    // This generation has a 5% cache-read rate, unlike GPT-6 Sol's 10%.
    cacheReadMultiplier: 0.05,
    sources: Object.freeze([
      "https://developers.openai.com/api/docs/models/gpt-6.1-sol",
    ]),
  }),
  "gpt-4o": Object.freeze({
    contextWindowTokens: 128000,
    advertisedMaxOutputTokens: 16384,
    requiresResponsesForTools: false,
    sources: Object.freeze([
      "https://developers.openai.com/api/docs/models/gpt-4o",
    ]),
  }),
  "gpt-6-astra": Object.freeze({
    reviewedAt: "2026-10-15",
    serviceTiers: Object.freeze([
      "standard",
      "default",
      "auto",
      "fast",
      "priority",
      "flex",
      "ultrafast",
    ]),
    serviceMultipliers: Object.freeze({
      standard: 1,
      default: 1,
      auto: 1,
      batch: 0.5,
      flex: 0.5,
      fast: 2,
      priority: 2,
      ultrafast: 6,
    }),
    contextWindowTokens: 1050000,
    advertisedMaxOutputTokens: 128000,
    requiresResponsesForTools: true,
    reasoningEfforts: Object.freeze(["low", "medium", "high", "xhigh", "max"]),
    pricing: Object.freeze({ in: 10, out: 50 }),
    sources: Object.freeze([
      "https://developers.openai.com/api/docs/models/gpt-6-astra",
      "https://developers.openai.com/api/docs/guides/migrate-to-responses",
    ]),
  }),
  ...Object.fromEntries(
    [
      ["gpt-6-sol", 2, 10],
      ["gpt-6-luna", 0.1, 0.5],
    ].map(([model, input, output]) => [
      model,
      Object.freeze({
        contextWindowTokens: 1050000,
        advertisedMaxOutputTokens: 128000,
        requiresResponsesForTools: true,
        reasoningEfforts: Object.freeze([
          "none",
          "low",
          "medium",
          "high",
          "xhigh",
          "max",
        ]),
        pricing: Object.freeze({ in: input, out: output }),
        sources: Object.freeze([
          `https://developers.openai.com/api/docs/models/${model}`,
        ]),
      }),
    ]),
  ),
});

// This revision only updates static limits. Request caps still come from
// provider-options and resolveAgentOutputBudget.
const CLAUDE_DECEMBER_LIMITS = Object.freeze({
  catalogVersion: "2026-12-20",
  reviewedAt: "2026-12-20",
  contextWindowTokens: 1000000,
  advertisedMaxOutputTokens: 128000,
});
const CLAUDE_OVERVIEW = "https://platform.claude.com/docs/en/models/overview";

const CLAUDE_56 = Object.freeze({
  ...CLAUDE_DECEMBER_LIMITS,
  catalogVersion: "2026-12-22",
  reviewedAt: "2026-12-22",
  pricingTerms: Object.freeze({
    cacheReadMultiplier: 0.05,
    cacheWriteMultiplier: 1.25,
    cacheWrite1hMultiplier: 2,
  }),
  sources: Object.freeze([
    CLAUDE_OVERVIEW,
    "https://platform.claude.com/docs/en/about-claude/pricing",
    "https://github.com/anthropics/claude-code/releases/tag/v2.1.354",
  ]),
});

export const DOCUMENTED_ANTHROPIC_MODELS = Object.freeze({
  "claude-opus-5-6": Object.freeze({
    ...CLAUDE_56,
    pricing: Object.freeze({ in: 4, out: 20 }),
  }),
  "claude-sonnet-5-6": Object.freeze({
    ...CLAUDE_56,
    pricing: Object.freeze({ in: 2, out: 10 }),
  }),
  "claude-fable-5-2": Object.freeze({
    ...CLAUDE_DECEMBER_LIMITS,
    pricing: Object.freeze({ in: 8, out: 40 }),
    pricingTerms: Object.freeze({
      cacheReadMultiplier: 0.025,
      cacheWriteMultiplier: 1.25,
      cacheWrite1hMultiplier: 2,
    }),
    sources: Object.freeze([
      CLAUDE_OVERVIEW,
      "https://platform.claude.com/docs/en/about-claude/pricing",
    ]),
  }),
  "claude-haiku-5-5": Object.freeze({
    ...CLAUDE_DECEMBER_LIMITS,
    reasoningEfforts: Object.freeze(["low", "medium", "high", "xhigh", "max"]),
    defaultReasoningEffort: "medium",
    adaptiveThinkingDefault: true,
    pricing: Object.freeze({ in: 0.1, out: 0.5 }),
    pricingTerms: Object.freeze({
      cacheReadMultiplier: 0.1,
      cacheWriteMultiplier: 1.25,
      cacheWrite1hMultiplier: 2,
      longContext: Object.freeze({
        threshold: 100000,
        inputMultiplier: 5,
        outputMultiplier: 5,
      }),
      serviceMultipliers: Object.freeze({ standard: 1, default: 1 }),
    }),
    sources: Object.freeze([
      CLAUDE_OVERVIEW,
      "https://platform.claude.com/docs/en/models/haiku-5-5/overview",
      "https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide",
      "https://platform.claude.com/docs/en/about-claude/pricing",
    ]),
  }),
  "claude-sonnet-5-5": Object.freeze({
    ...CLAUDE_DECEMBER_LIMITS,
    pricing: Object.freeze({ in: 2, out: 10 }),
    pricingTerms: Object.freeze({ cacheReadMultiplier: 0.05 }),
    sources: Object.freeze([
      CLAUDE_OVERVIEW,
      "https://code.claude.com/docs/en/changelog#2-1-284",
      "https://platform.claude.com/docs/en/about-claude/pricing",
    ]),
  }),
  "claude-opus-5-5": Object.freeze({
    ...CLAUDE_DECEMBER_LIMITS,
    pricing: Object.freeze({ in: 4, out: 20 }),
    pricingTerms: Object.freeze({ cacheReadMultiplier: 0.05 }),
    sources: Object.freeze([
      CLAUDE_OVERVIEW,
      "https://code.claude.com/docs/en/changelog#2-1-280",
    ]),
  }),
});

// Request-level pricing terms shared by cost reporting and hard budget gates.
// Never apply these tiers to a sum of multiple requests.
export const GPT6_PRICING_TERMS = Object.freeze({
  cacheReadMultiplier: 0.1,
  cacheWriteMultiplier: 1.25,
  cacheWrite12hMultiplier: 2.5,
  longContext: Object.freeze({
    threshold: 272000,
    inputMultiplier: 2,
    outputMultiplier: 1.5,
  }),
  serviceMultipliers: Object.freeze({
    standard: 1,
    default: 1,
    auto: 1,
    batch: 0.5,
    flex: 0.5,
    fast: 2,
  }),
});
