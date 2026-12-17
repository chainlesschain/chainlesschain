// Receipt validation also runs in a source-only checkout before installation.
// Keep the network probe and provider capability resolution out of this module.
import { estimateCost } from "./llm-pricing.js";
import { projectUsagePricingContext } from "./usage-pricing-context.js";

export const LLM_PROBE_SCHEMA = "chainlesschain.llm-connection-probe/v1";

const count = (value) => Number.isSafeInteger(value) && value >= 0;

export function priceLlmProbeUsage(target, usage) {
  if (
    !usage ||
    ![
      usage.input_tokens,
      usage.output_tokens,
      usage.cache_read_input_tokens,
      usage.cache_creation_input_tokens,
    ].every(count)
  )
    return null;
  const context = projectUsagePricingContext(usage);
  const estimate = estimateCost({
    provider: target.provider,
    model: target.model,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens,
    cacheCreationTokens: usage.cache_creation_input_tokens,
    ...context,
    serviceTier: context.service_tier ?? "standard",
    regionalProcessing: context.regional_processing === true,
  });
  return estimate.matched && Number.isFinite(estimate.totalCost)
    ? estimate.totalCost
    : null;
}

export function llmProbeReceipt(
  target,
  { ok = false, reply = null, usage = null } = {},
) {
  const normalizedUsage =
    usage === null
      ? null
      : {
          input_tokens: usage.input_tokens,
          output_tokens: usage.output_tokens,
          cache_read_input_tokens: usage.cache_read_input_tokens,
          cache_creation_input_tokens: usage.cache_creation_input_tokens,
          ...projectUsagePricingContext(usage),
        };
  return {
    schema: LLM_PROBE_SCHEMA,
    ok,
    provider: target.provider,
    model: target.model,
    reply:
      target.apiKey && typeof reply === "string"
        ? reply.replaceAll(target.apiKey, "[REDACTED]")
        : reply,
    usage: normalizedUsage,
    totalCostUsd: priceLlmProbeUsage(target, normalizedUsage),
    currency: "USD",
    costBasis: "token-estimate",
    billingVerified: false,
  };
}
