// A projection of the existing ledger. Never emit raw IDs, paths, transcript
// data, exception text or approximate missing provider counters as zero.
const count = (value) =>
  Number.isSafeInteger(value) && value >= 0 ? value : null;
export function requestUsage(events) {
  const requests = [];
  const pending = new Map();
  const byCall = new Map();
  const retries = [];
  const compactions = [];
  let firstWriteAfter = null;
  function start(data) {
    const row = {
      ordinal: requests.length + 1,
      state: "unsettled",
      source: ["model", "semantic-compaction", "subagent"].includes(data.source)
        ? data.source
        : "other",
      inputTokens: null,
      outputTokens: null,
      cacheReadTokens: null,
      cacheWriteTokens: null,
    };
    requests.push(row);
    if (data.callId) {
      byCall.set(data.callId, byCall.has(data.callId) ? null : row.ordinal);
      pending.set(data.callId, row);
    }
    return row;
  }
  for (const event of events) {
    const data = event?.data || {};
    switch (event?.type) {
      case "model_usage_started":
        start(data);
        break;
      case "model_usage_unknown":
      case "token_usage": {
        const row = (data.callId && pending.get(data.callId)) || start(data);
        pending.delete(data.callId);
        if (event.type === "model_usage_unknown") {
          row.state = [
            "provider_call_failed",
            "provider_usage_missing",
            "provider_transport_outcome_unknown",
          ].includes(data.code)
            ? data.code
            : "unknown";
          break;
        }
        const usage = data.usage || data;
        row.inputTokens = count(usage.input_tokens ?? usage.prompt_tokens);
        row.outputTokens = count(
          usage.output_tokens ?? usage.completion_tokens,
        );
        row.cacheReadTokens = count(
          usage.cache_read_input_tokens ?? usage.cache_read_tokens,
        );
        row.cacheWriteTokens = count(
          usage.cache_creation_input_tokens ?? usage.cache_creation_tokens,
        );
        row.state =
          row.inputTokens !== null && row.outputTokens !== null
            ? "reported"
            : "unknown";
        break;
      }
      case "llm_retry":
        retries.push({
          call: data.call_id,
          after: requests.length,
          attempt: count(data.attempt),
        });
        break;
      case "compact":
        compactions.push(requests.length);
        break;
      case "tool_call":
        if (
          data.is_error === false &&
          ["write_file", "edit_file", "edit_file_hashed"].includes(data.tool)
        )
          firstWriteAfter ??= requests.length;
        break;
    }
  }
  return {
    requests,
    unknown: requests.filter((row) => row.state !== "reported").length,
    firstWriteAfter,
    compactionsAfter: compactions,
    retries: retries.map(({ call, after, attempt }) => ({
      request: byCall.get(call) ?? null,
      after,
      attempt,
    })),
  };
}
