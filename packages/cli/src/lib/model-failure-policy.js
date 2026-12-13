import { isAbortError } from "./abort-utils.js";
import { isFormalBudgetError } from "./formal-budget-errors.js";

export function isEvolutionIngressFailure(error) {
  const visited = new Set();
  for (let current = error; current; current = current.cause) {
    if (visited.has(current) || visited.size >= 32) return true;
    visited.add(current);
    if (current.code === "CC_AGENT_EVOLUTION_INGRESS_FAILED") return true;
  }
  return false;
}

// Every outer provider or model fallback must honor the transport's replay
// boundary as well as admission failures, even with a retryable status.
export function isTerminalModelFailure(error) {
  const visited = new Set();
  for (let current = error; current; current = current.cause) {
    if (visited.has(current) || visited.size >= 32) return true;
    visited.add(current);
    if (
      current.code === "CC_AGENT_EVOLUTION_INGRESS_FAILED" ||
      current.runtimeLedgerPersistence === true ||
      current.workflowEffectOutcomeUnknown === true ||
      current.noReplay === true ||
      current.streamOutputVisible === true ||
      current.isOutputBackpressureFailure === true ||
      isFormalBudgetError(current) ||
      /^(?:CC|ERR)_SESSION_BUDGET_/u.test(current.code || "") ||
      isAbortError(current)
    ) {
      return true;
    }
  }
  return false;
}
