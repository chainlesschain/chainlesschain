import { createHash } from "node:crypto";
import { JsonRpcError, JSON_RPC_ERROR } from "./protocol.js";

const aliases = new Map([
  ["thread.started", "thread.created"],
  ["item.delta", "turn.progress"],
  ["tool.result", "tool.progress"],
  ["rollout.compacted", "turn.compacted"],
]);
const digest = (value) =>
  createHash("sha256")
    .update(JSON.stringify(value ?? null))
    .digest("hex");

// The verified rollout hash identifies the same event across all readers.
// Never send stored prompts, tool arguments or results in this projection.
export function readRuntimePage(
  store,
  threadId,
  { afterEventSeq = 0, limit = 100, cursor } = {},
) {
  if (cursor !== undefined) {
    if (
      cursor?.threadId !== threadId ||
      !Number.isSafeInteger(cursor.sequence) ||
      cursor.sequence < 1 ||
      !/^sha256:[0-9a-f]{64}$/.test(cursor.eventId) ||
      (afterEventSeq !== 0 && afterEventSeq !== cursor.sequence)
    )
      throw new JsonRpcError(
        JSON_RPC_ERROR.INVALID_PARAMS,
        "Invalid runtime cursor",
      );
    afterEventSeq = cursor.sequence;
  }
  if (
    !Number.isSafeInteger(afterEventSeq) ||
    afterEventSeq < 0 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 1000
  )
    throw new JsonRpcError(
      JSON_RPC_ERROR.INVALID_PARAMS,
      "Invalid runtime page",
    );
  // The durable adapters verify the entire chain. Read the revision and
  // rows in one snapshot to avoid racing concurrent writers or hashing twice.
  const range = { afterSeq: Math.max(0, afterEventSeq - 1), limit: limit + 1 };
  const snapshot = store.readSnapshot?.(threadId, range);
  const thread = snapshot ? snapshot.thread : store.resume(threadId);
  if (!thread || afterEventSeq > thread.revision)
    throw new JsonRpcError(
      JSON_RPC_ERROR.CONFLICT,
      "Runtime cursor exceeds thread revision",
    );
  const rows = (snapshot ? snapshot.rows : store.read(threadId, range)).slice();
  const anchor = afterEventSeq ? rows.shift() : null;
  if (
    afterEventSeq &&
    (anchor?.event_seq !== afterEventSeq ||
      (cursor && cursor.eventId !== anchor.hash))
  )
    throw new JsonRpcError(
      JSON_RPC_ERROR.CONFLICT,
      "Runtime cursor no longer matches",
    );
  let previous = anchor?.hash ?? null;
  const events = rows
    .slice(0, Math.min(limit, thread.revision - afterEventSeq))
    .map((r, i) => {
      if (
        r.thread_id !== threadId ||
        r.event_seq !== afterEventSeq + i + 1 ||
        r.prev_hash !== previous
      )
        throw new JsonRpcError(JSON_RPC_ERROR.CONFLICT, "Runtime event gap");
      previous = r.hash;
      const binding = r.payload?.request?.binding ?? r.payload?.binding;
      return {
        eventId: r.hash,
        threadId,
        turnId: r.turn_id,
        sessionId: thread.metadata?.sessionId ?? null,
        taskId: thread.metadata?.taskId ?? null,
        parentEventId: r.prev_hash,
        sequence: r.event_seq,
        emittedAt: r.timestamp,
        source: "app-server",
        authority: "rollout-store",
        payloadHash: digest(r.payload),
        type: aliases.get(r.event_type) ?? r.event_type,
        ...(r.event_type === "tool.result"
          ? {
              outcome:
                r.payload?.isError === true
                  ? "failed"
                  : r.payload?.isError !== false ||
                      r.payload?.outcomeUnknown === true ||
                      r.payload?.result?.status === "unknown" ||
                      r.payload?.result?.outcomeUnknown === true
                    ? "unknown"
                    : "completed",
            }
          : {}),
        toolUseId: r.tool_use_id,
        approvalId: r.approval_id,
        bindingHash: binding ? digest(binding) : null,
      };
    });
  const sequence = afterEventSeq + events.length;
  if (!events.length && sequence < thread.revision)
    throw new JsonRpcError(JSON_RPC_ERROR.CONFLICT, "Missing runtime events");
  return {
    schema: "runtime.v1",
    threadId,
    events,
    cursor: sequence ? { threadId, sequence, eventId: previous } : null,
    hasMore: sequence < thread.revision,
  };
}
