import {
  captureSessionExecutionScope,
  matchesSessionWorkspace,
  normalizeSessionExecutionScope,
} from "./session-execution-scope.js";

const states = new Set([
  "working",
  "input_required",
  "completed",
  "failed",
  "cancelled",
]);
const phases = new Set([
  "prepared",
  "accepted",
  "observed",
  "result_saved",
  "cancel_requested",
  "cancel_unknown",
]);
const notices = new Set([
  "approval.requested",
  "approval.granted",
  "approval.denied",
  "approval.timeout",
  "turn.completed",
  "turn.failed",
  "turn.interrupted",
]);
const resolutions = new Set([
  "user",
  "user-approve",
  "user-deny",
  "turn-interrupted",
  "timeout",
  "stdin-closed",
  "cancelled",
  "session-grant-persistence-failed",
]);
export function approvalSource(event) {
  return event.type === "approval_resolved" && resolutions.has(event.via)
    ? event.via
    : null;
}
const integer = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : null);

// Never persist user content, paths, tool arguments, credentials or model responses.
export function taskNotice(event) {
  switch (event.type) {
    case "result":
      if (
        event.subtype === "error_input_receipt" ||
        event.subtype === "input_already_accepted"
      )
        return null;
      if (event.subtype === "interrupted") return "turn.interrupted";
      if (event.subtype === "success" && event.is_error === false)
        return "turn.completed";
      return event.is_error === true ? "turn.failed" : null;
    case "approval_request":
      return "approval.requested";
    case "approval_resolved":
      if (typeof event.approved !== "boolean") return null;
      return event.approved === true
        ? "approval.granted"
        : event.via === "timeout"
          ? "approval.timeout"
          : "approval.denied";
  }
  return null;
}

function describe(type, d) {
  switch (type) {
    case "user_message":
      return d.clientMessageId ? "input.accepted" : "input.saved";
    case "task_notice":
      return notices.has(d.notice)
        ? d.notice + (resolutions.has(d.via) ? " via " + d.via : "")
        : null;
    case "tool_call_started":
      return "tool.started";
    case "tool_call":
      return d.is_error === true
        ? "tool.failed"
        : d.is_error === false
          ? "tool.completed"
          : "tool.unknown";
    case "token_usage": {
      const u = d.usage ?? d;
      return (
        "model.usage in/out " +
        (integer(u.input_tokens ?? u.prompt_tokens) ?? "?") +
        "/" +
        (integer(u.output_tokens ?? u.completion_tokens) ?? "?") +
        " cache read/write " +
        (integer(u.cache_read_input_tokens ?? u.cache_read_tokens) ?? "?") +
        "/" +
        (integer(u.cache_creation_input_tokens ?? u.cache_creation_tokens) ??
          "?")
      );
    }
    case "compact":
      return "context.compacted";
    case "llm_retry":
      return "model.retry";
    case "mcp_task_delivery":
      return "mcp.delivered";
    case "mcp_task_ledger": {
      if (!phases.has(d.phase)) return null;
      const status = states.has(d.task?.status) ? " " + d.task.status : "";
      return "mcp." + d.phase + status;
    }
    default:
      return null;
  }
}

// readVerifiedProjection verifies the entire chain, retaining only this bounded page.
// Forward order keeps page boundaries stable when events are appended.
export function createTaskHistoryPage(
  page,
  cwd = process.cwd(),
  includeIdentity = false,
) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 999999)
    throw Error("Invalid task history page");
  const size = 20,
    start = (page - 1) * size,
    items = [];
  const current = captureSessionExecutionScope({ cwd });
  let scope = null,
    total = 0,
    position = 0,
    header = false;
  return {
    accept(event) {
      position++;
      if (event.type === "session_start" && !header) {
        header = true;
        scope = normalizeSessionExecutionScope(
          event.data?.sessionExecutionScope,
        );
      }
      const detail = describe(event.type, event.data ?? {});
      if (!detail) return;
      total++;
      if (total > start && items.length < size)
        items.push({
          ...(includeIdentity
            ? {
                sequence: position,
                eventId:
                  typeof event.hash === "string" &&
                  /^(?:sha256:)?[a-f0-9]{64}$/.test(event.hash)
                    ? event.hash
                    : null,
              }
            : {}),
          position,
          detail,
          at:
            Number.isSafeInteger(event.timestamp) &&
            event.timestamp > 0 &&
            event.timestamp <= 8640000000000000
              ? new Date(event.timestamp).toISOString()
              : null,
        });
    },
    finish() {
      if (!matchesSessionWorkspace(scope, current))
        throw Error(
          "Open the original workspace to read verified task history. Legacy sessions without a workspace cannot be projected.",
        );
      return {
        page,
        total,
        items,
        highWatermark: position,
        nextPage: total > start + size ? page + 1 : null,
      };
    },
  };
}

export function formatTaskHistory({
  page,
  total,
  items,
  highWatermark,
  nextPage,
}) {
  return [
    "Verified task history | local read-only | page " +
      page +
      " | " +
      total +
      " observations | through event " +
      highWatermark,
    ...items.map(
      ({ position, detail, at }) =>
        "#" + position + " " + (at ?? "unknown time") + " " + detail,
    ),
    ...(nextPage ? ["Next: /task-history " + nextPage] : []),
    "Acceptance does not confirm execution. Check the original result before retrying. Use /mcp-tasks for saved MCP states.",
  ].join("\n");
}
