import { normalizeProviderBaseUrl } from "../provider-protocol.js";
import { estimateLogicalInputTokens } from "./provider-context.js";

function nonnegativeInteger(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${name} must be a nonnegative safe integer`);
  }
  return value;
}

export function observedInputTokens(usage) {
  if (!usage || typeof usage !== "object" || Array.isArray(usage)) {
    throw new TypeError("usage must be a provider response usage object");
  }
  const hasPrompt = Object.hasOwn(usage, "prompt_tokens");
  const hasInput = Object.hasOwn(usage, "input_tokens");
  if (hasPrompt === hasInput) {
    throw new TypeError("usage needs exactly one input token field");
  }
  if (hasPrompt) {
    return nonnegativeInteger(usage.prompt_tokens, "prompt_tokens");
  }
  const input = nonnegativeInteger(usage.input_tokens, "input_tokens");
  // Anthropic reports cache creation/read separately from input_tokens.
  const creation = Object.hasOwn(usage, "cache_creation_input_tokens")
    ? nonnegativeInteger(
        usage.cache_creation_input_tokens,
        "cache_creation_input_tokens",
      )
    : 0;
  const read = Object.hasOwn(usage, "cache_read_input_tokens")
    ? nonnegativeInteger(
        usage.cache_read_input_tokens,
        "cache_read_input_tokens",
      )
    : 0;
  const total = input + creation + read;
  if (!Number.isSafeInteger(total)) {
    throw new RangeError("observed input token sum exceeds a safe integer");
  }
  return total;
}

/** Short-lived estimates only. Two distinct settled rounds must support a margin. */
export function createContextWindowObservations({
  provider,
  model,
  baseUrl,
  contextMemoryModelWindowTokens: window,
}) {
  if (
    provider !== "custom" ||
    !model ||
    !baseUrl ||
    !Number.isSafeInteger(window) ||
    window < 1024
  )
    return null;
  const endpoint = normalizeProviderBaseUrl(baseUrl);
  const gaps = [];
  const matches = (target) =>
    target.provider === provider &&
    target.model === model &&
    normalizeProviderBaseUrl(target.baseUrl) === endpoint;
  return {
    marginFor(target) {
      if (
        !matches(target) ||
        target.contextMemoryModelWindowTokens !== window ||
        gaps.length < 2
      )
        return 0;
      // A single outlier cannot determine the reserve. Require corroborating
      // estimation uncertainty and never reserve more than an actual shortfall.
      const corroboratedError = gaps.map(Math.abs).sort((a, b) => b - a)[1];
      return Math.min(
        Math.floor(window / 4),
        Math.max(0, ...gaps),
        corroboratedError,
      );
    },
    begin() {
      let completed;
      let estimate;
      return {
        estimate(target, messages, tools) {
          if (!matches(target)) return null;
          try {
            return estimateLogicalInputTokens(messages, tools, {
              sessionId: "context-window-observation",
              sink: "provider.custom",
            });
          } catch {
            // An unrepresentable logical envelope provides no calibration evidence.
            return null;
          }
        },
        complete(result, tokens) {
          completed = result;
          estimate = tokens;
        },
        settle(result) {
          const output =
            result?.usage?.output_tokens ?? result?.usage?.completion_tokens;
          if (
            !Number.isSafeInteger(output) ||
            output < 0 ||
            !result ||
            result !== completed ||
            !Number.isSafeInteger(estimate) ||
            estimate < 1 ||
            !["stop", "tool_calls"].includes(result.finishReason) ||
            result.providerTerminationComplete !== true
          )
            return;
          completed = null;
          let input;
          try {
            input = observedInputTokens(result.usage);
          } catch {
            return;
          }
          gaps.push(input - estimate);
          if (gaps.length > 4) gaps.shift();
        },
      };
    },
  };
}
