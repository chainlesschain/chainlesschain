// The reconnect view is local only. Never resolve a server, retry tools,
// deliver a result, reveal task arguments, or imply that polling cancels work.
export function taskSummary(records) {
  const states = new Set([
    "working",
    "input_required",
    "completed",
    "failed",
    "cancelled",
  ]);
  const lines = [];
  for (const r of records.slice(-25)) {
    if (
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        r.localId,
      )
    )
      continue;
    let status = states.has(r.remoteStatus) ? r.remoteStatus : "unknown";
    if (r.delivered) status = "delivered";
    else if (r.resultSaved) status = "result_saved";
    else if (!["cancelled", "completed", "failed"].includes(status)) {
      if (r.cancelUnknown) status = "cancellation_unknown";
      else if (r.cancelRequested) status = "cancellation_requested";
    }
    lines.push(r.localId + " " + status);
  }
  return lines;
}
