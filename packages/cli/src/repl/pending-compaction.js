import {
  estimateMessagesTokens,
  estimateTokens,
} from "../harness/prompt-compressor.js";

// Count the selected definitions, never the contents of unavailable tools.
// The model's soft limit already leaves room for a response. An explicit
// output cap can reduce that input limit further, but never increase it.
export function planPendingCompaction(
  messages,
  pending,
  compressor,
  options = {},
) {
  if (!pending || pending.role !== "user") return "none";
  const { tools, maxOutputTokens, contextWindow } = options;
  const toolTokens = tools?.length ? estimateTokens(JSON.stringify(tools)) : 0;
  const inputLimit = Math.min(
    compressor.maxTokens ?? Infinity,
    Number.isSafeInteger(contextWindow) &&
      contextWindow > 0 &&
      Number.isSafeInteger(maxOutputTokens) &&
      maxOutputTokens > 0
      ? Math.max(0, contextWindow - maxOutputTokens)
      : Infinity,
  );
  const exceeds = (rows) =>
    compressor.shouldAutoCompact(rows) ||
    estimateMessagesTokens(rows) + toolTokens > inputLimit;
  if (exceeds([pending])) return "split";
  const current = [...messages, pending];
  if (!exceeds(current)) return "none";
  const lastUser = messages.findLastIndex((m) => m.role === "user");
  const retained = messages.filter(
    (m, i) => m.role === "system" || (lastUser >= 0 && i >= lastUser),
  );
  if (
    messages.length <= 3 ||
    retained.length === messages.length ||
    exceeds([...retained, pending])
  )
    return "split";
  return "compact";
}
