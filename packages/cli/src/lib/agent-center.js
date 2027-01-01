import { createTaskHistoryPage, formatTaskHistory } from "./task-history.js";
import { safeContextEvidence } from "./context-evidence.js";
import { getDefaultHookAuditStore } from "./hook-audit-store.js";

const label = (value) =>
  typeof value === "string" && /^[a-zA-Z0-9._:-]{1,96}$/.test(value)
    ? value
    : null;

// Only read the Hook ledger after verifying the complete session and workspace.
export function createAgentCenterPage(
  sessionId,
  page,
  readHooks = () => getDefaultHookAuditStore().trace(sessionId, { page }),
) {
  const history = createTaskHistoryPage(page, process.cwd(), true);
  let header = null,
    context = null,
    compactions = 0,
    turns = 0;
  return {
    accept(event) {
      history.accept(event);
      const d = event.data || {};
      if (event.type === "session_start" && !header)
        header = {
          model: label(d.model),
          provider: label(d.provider),
          profile: label(d.profile),
          effort: label(d.reasoningEffort),
          permission: label(d.permissionMode),
          sandbox: label(d.sandboxProfile),
        };
      if (event.type === "user_message") turns++;
      if (event.type === "compact") compactions++;
      if (event.type === "model_usage_started")
        context = safeContextEvidence(d.contextEvidence);
    },
    finish() {
      const tasks = history.finish();
      let hooks = null;
      try {
        hooks = readHooks();
      } catch {
        /* missing or unverified audit data stays unknown */
      }
      return {
        schema: "agent-center.v1",
        readOnly: true,
        session: header,
        inputs: turns,
        compactions,
        context,
        hooks,
        tasks,
        nextPage: tasks.nextPage ?? hooks?.nextPage ?? null,
      };
    },
  };
}
export function formatAgentCenter(report) {
  const { session, inputs, compactions, context, hooks, tasks, nextPage } =
    report;
  const sources = context?.sources
    .map((s) => s.sourceType + " x" + s.included)
    .join(", ");
  return [
    "Agent Center | local read-only | session start",
    Object.entries(session)
      .map(([key, value]) => key + "=" + (value ?? "unknown"))
      .join(" | "),
    "Inputs " +
      inputs +
      " | compactions " +
      compactions +
      " | latest adapter input: " +
      (sources || "unknown"),
    "Recorded hooks: " + (hooks?.total ?? "unknown"),
    ...(hooks?.items || []).map(
      (row) =>
        "Hook " +
        (row.hookId ?? "?") +
        " " +
        row.status +
        " " +
        (row.decision ?? "unknown") +
        " " +
        (row.durationMs ?? "?") +
        " ms",
    ),
    formatTaskHistory({
      ...tasks,
      nextPage: null,
      items: tasks.items.map((item) => ({
        ...item,
        detail: item.detail + " | event " + (item.eventId ?? "unknown"),
      })),
    }),
    ...(nextPage ? ["Next: /agent-center " + nextPage] : []),
  ].join("\n");
}
