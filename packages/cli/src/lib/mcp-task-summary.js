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

// Keep protocol snapshots (taskSummary) stable. Only the interactive local
// inspector adds times and next actions; never include remote status text.
export function taskStatusDetails(records) {
  return records.slice(-25).flatMap((record) => {
    const line = taskSummary([record])[0];
    if (!line) return [];
    const [id, state] = line.split(" ");
    const updated = Date.parse(record.updatedAt);
    const when = Number.isFinite(updated)
      ? new Date(updated).toISOString()
      : "unknown";
    const advice = {
      delivered: "Delivered. Review the saved session.",
      result_saved: "Saved locally. Verify delivery before continuing.",
      completed: "Remote completion only. Verify the saved result.",
      failed: "Inspect the saved failure before retrying.",
      cancellation_unknown:
        "Cancellation unconfirmed. Check remote status before retrying.",
      cancellation_requested: "Await cancellation confirmation.",
      cancelled: "Remote cancellation confirmed. Check any prior effects.",
      input_required: "Input required. Review the original task.",
    };
    return [
      id +
        " updated " +
        when +
        " · " +
        (advice[state] ?? "Refresh status. Do not resubmit the tool."),
    ];
  });
}
