import { resolveAgentOutputBudget } from "../lib/model-capabilities.js";
import { _anthropicThinkingParams } from "./agent-core.js";
// A pre-dispatch plan, never an assertion that the provider honored it.
export function initialThinkingPlan(provider, model, options) {
  const requested = ["think", "hard", "ultra"].includes(options.thinking)
    ? options.thinking
    : "on";
  if (provider !== "anthropic")
    return { requested, mode: "unsupported-provider" };
  try {
    const effective = model || "claude-sonnet-4-6";
    const budget = resolveAgentOutputBudget({
      provider,
      model: effective,
      maxOutputTokens: options.maxOutputTokens,
    });
    const params = _anthropicThinkingParams(
      effective,
      options,
      budget.requestMaxOutputTokens,
    );
    return { requested, mode: params?.thinking?.type || "unsupported-model" };
  } catch {
    return { requested, mode: "unavailable" };
  }
}

export function thinkingReporter(options, sessionId, emit) {
  let lastThinkingSelection = "";
  return function onThinkingSelection({ mode, budget, effort }) {
    if (!options.thinking || process.env.CC_IDE_THINKING_STATUS !== "1") return;
    const selection = {
      mode,
      ...(Number.isSafeInteger(budget) && budget > 0 ? { budget } : {}),
      ...(["low", "medium", "high", "max", "xhigh"].includes(effort)
        ? { effort }
        : {}),
    };
    const key = JSON.stringify(selection);
    if (lastThinkingSelection === key) return;
    lastThinkingSelection = key;
    emit({
      type: "thinking_selection",
      version: 1,
      session_id: sessionId,
      ...selection,
    });
  };
}
