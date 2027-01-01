import { safeContextEvidence } from "./context-evidence.js";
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
    const evidence = safeContextEvidence(data.contextEvidence);
    if (evidence) row.contextEvidence = evidence;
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

export function requestPage(events, page) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 999999)
    throw new Error("Request page must be between 1 and 999999");
  const { requests, unknown, firstWriteAfter, compactionsAfter, retries } =
    requestUsage(events);
  const size = 10,
    start = (page - 1) * size;
  const items = requests.slice(start, start + size).map((row) => ({
    ...row,
    retries: retries.filter((r) => r.request === row.ordinal).length,
    compactions: compactionsAfter.filter((n) => n === row.ordinal).length,
  }));
  return {
    page,
    total: requests.length,
    unknown,
    firstWriteAfter,
    items,
    nextPage: start + size < requests.length ? page + 1 : null,
  };
}
export function formatRequestPage({
  page,
  total,
  unknown,
  firstWriteAfter,
  items,
  nextPage,
}) {
  return [
    "Requests " +
      total +
      " | page " +
      page +
      " | unknown " +
      unknown +
      " | first write after " +
      (firstWriteAfter ?? "none"),
    ...items.map(
      (r) =>
        "#" +
        r.ordinal +
        " " +
        r.source +
        " " +
        r.state +
        " in/out " +
        (r.inputTokens ?? "?") +
        "/" +
        (r.outputTokens ?? "?") +
        " cache read/write " +
        (r.cacheReadTokens ?? "?") +
        "/" +
        (r.cacheWriteTokens ?? "?") +
        " retries " +
        r.retries +
        " compactions " +
        r.compactions,
    ),
    ...(nextPage ? ["Next: /requests " + nextPage] : []),
  ].join("\n");
}
