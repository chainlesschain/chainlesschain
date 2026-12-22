// Shared agentLoop input for WS forwarding, Web and desktop consumers.
export const replayOrders = ["SEF", "ESF", "ESEF", "SFE", "SEFS", "EFS"];

export function replayToolEvents(order, end = {}) {
  const identity = { tool: "read_file", turn_id: "turn", tool_use_id: "call" };
  const events = {
    S: { ...identity, type: "tool-executing", args: { path: "a" } },
    E: { ...identity, type: "tool-result", result: "A", ...end },
    F: { type: "response-complete", content: "finished" },
  };
  return [...order].map((key) => events[key]);
}

export function parallelToolEvents(reverse = false) {
  const start = (path) => ({
    type: "tool-executing",
    tool: "read_file",
    turn_id: "t1",
    tool_use_id: path,
    args: { path },
  });
  const end = (path, result) => ({
    type: "tool-result",
    tool: "read_file",
    turn_id: "t1",
    tool_use_id: path,
    result,
  });
  const results = [end("a", "A"), end("b", "B")];
  return [
    start("a"),
    start("b"),
    ...(reverse ? results.reverse() : results),
    start("c"),
    { ...end("c", null), error: "read failed" },
    start("d"),
    end("d", false),
    start("e"),
    end("e", 0),
    start("f"),
    { ...end("f", null), permission_decision: { decision: "deny" } },
    start("g"),
    end("g", { error: "cancelled" }),
  ];
}
