/** Keep parse diagnostics bounded without discarding valid events or usage. */
export function parseAgentStream(output) {
  const events = [];
  const noise = { count: 0, bytes: 0, samples: [] };
  for (const [index, line] of String(output).split(/\r?\n/u).entries()) {
    if (!line.trim()) continue;
    try {
      const event = JSON.parse(line);
      if (!event || typeof event !== "object" || Array.isArray(event))
        throw new Error("event object required");
      events.push(event);
    } catch {
      const bytes = Buffer.byteLength(line);
      noise.count++;
      noise.bytes += bytes;
      if (noise.samples.length < 3)
        noise.samples.push({ line: index + 1, bytes, text: line.slice(0, 80) });
    }
  }
  return { events, noise };
}

/** Parse raw agent NDJSON. A declaration of success is never terminal evidence. */
export function verifyAgentTerminal(output, { allowSessionEnd = false } = {}) {
  const { events, noise } = parseAgentStream(output);
  const results = events.filter((event) => event?.type === "result");
  const terminal = results[0];
  const last = events.at(-1);
  const init = events.find(
    (event) => event?.type === "system" && event.subtype === "init",
  );
  const sessionEnded =
    allowSessionEnd &&
    events.at(-2) === terminal &&
    last?.type === "system" &&
    last.subtype === "end" &&
    typeof terminal?.session_id === "string" &&
    terminal.session_id.length > 0 &&
    last.session_id === terminal.session_id &&
    init?.session_id === terminal.session_id &&
    typeof terminal.trace_id === "string" &&
    terminal.trace_id.length > 0 &&
    last.trace_id === terminal.trace_id &&
    Number.isSafeInteger(terminal.seq) &&
    terminal.seq > 0 &&
    last.seq === terminal.seq + 1 &&
    Number.isSafeInteger(terminal.turn) &&
    terminal.turn > 0 &&
    last.turns === terminal.turn &&
    events.filter(
      (event) => event?.type === "system" && event.subtype === "end",
    ).length === 1;
  const usage = terminal?.usage;
  const normalizedUsage =
    usage &&
    [
      usage.input_tokens,
      usage.output_tokens,
      usage.cache_read_input_tokens,
      usage.cache_creation_input_tokens,
    ].every((value) => Number.isSafeInteger(value) && value >= 0)
      ? {
          inputTokens: usage.input_tokens,
          outputTokens: usage.output_tokens,
          cacheReadInputTokens: usage.cache_read_input_tokens,
          cacheCreationInputTokens: usage.cache_creation_input_tokens,
        }
      : null;
  const failureCodes = [];
  if (noise.count) failureCodes.push("stdout-not-ndjson");
  if (!results.length) failureCodes.push("no-result-event");
  if (results.length > 1) failureCodes.push("multiple-result-events");
  if (terminal && last !== terminal && !sessionEnded)
    failureCodes.push("result-not-last");
  if (
    terminal &&
    (terminal.subtype !== "success" || terminal.is_error !== false)
  )
    failureCodes.push("result-is-error");
  if (events.some((event) => event?.type === "error"))
    failureCodes.push("error-event");
  return {
    terminalVerified: failureCodes.length === 0,
    failureCode: failureCodes[0] ?? null,
    failureCodes,
    stdoutNoise: noise,
    observedFallback: events.some((event) =>
      ["provider_fallback", "model_fallback"].includes(event?.subtype),
    ),
    usage: normalizedUsage,
    totalCostUsd:
      Number.isFinite(terminal?.total_cost_usd) && terminal.total_cost_usd >= 0
        ? terminal.total_cost_usd
        : null,
  };
}
