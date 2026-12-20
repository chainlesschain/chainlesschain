// Web and Electron supply tool rows from a single session.
// An event ID identifies a frame, not a tool invocation.
export function pairToolEvent(
  rows,
  event,
  requestId = event.requestId ?? null,
) {
  const data = event.payload ?? event;
  const tool = data.tool || data.toolName || "unknown";
  const turnId = data.turn_id || data.turnId || null;
  const toolUseId =
    data.tool_use_id ||
    data.toolUseId ||
    data.tool_call_id ||
    data.toolCallId ||
    (["tool_use", "tool_result"].includes(data.type) && data.id) ||
    null;
  const eventId = event.eventId || null;
  const started = ["tool-executing", "tool.call.started"].includes(event.type);
  const candidates = rows.filter(
    (row) =>
      row.requestId === requestId &&
      row.tool === tool &&
      (!turnId || row.turnId === turnId) &&
      (!toolUseId || row.toolUseId === toolUseId),
  );
  if (
    eventId &&
    candidates.some(
      (row) => row.startEventId === eventId || row.resultEventId === eventId,
    )
  )
    return null;
  const identity = { requestId, tool, turnId, toolUseId };
  if (started) {
    if (toolUseId && candidates.some((row) => row.turnId === turnId))
      return null;
    return {
      fields: { ...identity, startEventId: eventId, status: "running" },
      input: data.input ?? data.args ?? null,
    };
  }
  const pending = candidates.filter(
    (row) =>
      !row.resultReceived &&
      ["running", "pending", "interrupted"].includes(row.status),
  );
  // A replayed result may have a fresh frame ID. A known call settles once.
  if (toolUseId && candidates.length && !pending.length) return null;
  const result = data.result ?? data.output ?? null;
  const denied = data.permission_decision?.decision === "deny";
  const skipped = ["tool.call.skipped", "tool-skipped"].includes(event.type);
  const failed =
    ["tool.call.failed", "tool-blocked", "tool-error"].includes(event.type) ||
    data.is_error ||
    result?.success === false ||
    denied;
  const error =
    data.error ||
    result?.error ||
    (failed || skipped
      ? data.reason ||
        data.message ||
        (denied
          ? "Permission denied"
          : skipped
            ? "Tool skipped"
            : "Tool failed")
      : null);
  const fields = {
    resultEventId: eventId,
    resultReceived: true,
    result,
    error,
    status: skipped ? "interrupted" : error ? "failed" : "completed",
  };
  if (pending.length === 1) return { row: pending[0], fields };
  // A legacy result without a call ID can be assigned only to a unique
  // outstanding invocation. Keep ambiguous evidence as a separate row.
  for (const row of pending) row.status = "pending";
  return {
    fields: {
      ...identity,
      ...fields,
      unpaired: true,
      status: error ? fields.status : "pending",
    },
  };
}

export function finishToolRows(rows, interrupted = false) {
  for (const row of rows) {
    if (row.status === "running")
      row.status = interrupted ? "interrupted" : "pending";
  }
}
