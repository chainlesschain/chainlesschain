/**
 * Map the CLI's stream-json NDJSON events onto the small message vocabulary
 * the chat webview renders. Pure + stateful-per-turn (the reducer tracks
 * whether text deltas streamed this turn so the final `result` text is not
 * rendered twice). No `vscode`, fully unit-testable.
 *
 * UI message kinds:
 *   init       { model, provider, sessionId }
 *   delta      { text }                    streaming assistant text
 *   thinking   { text }                    streaming extended-thinking reasoning
 *   tool       { tool, summary }           a tool call started
 *   tool_done  { tool, isError }           …finished
 *   info       { text }                    compaction / misc one-liners
 *   turn_end   { isError, text|null, usage } text only when nothing streamed
 *   error      { text }                    session-level failure
 *   session_error { text }                agent child process failed to start
 */

const {
  CC_AGENT_STREAM_EVENT_TYPES,
} = require("../vendor/agent-sdk/generated/app-protocol.js");
const {
  budgetRecovery,
  candidateCheckNotice,
  errorDiagnostic,
  unverifiedDelivery,
} = require("./agent-diagnostics");

const KNOWN_AGENT_STREAM_EVENT_TYPES = new Set(CC_AGENT_STREAM_EVENT_TYPES);
const GOAL_STATUS = {
  goal_started: "running",
  goal_evaluated: "checking",
  goal_completed: "completed",
  goal_exhausted: "incomplete",
};

/** One-line argument summary for the tool trace (mirrors the CLI's trace). */
function summarizeToolArgs(args, tool) {
  if (!args || typeof args !== "object") return "";
  const s =
    args.path ||
    args.command ||
    args.pattern ||
    args.query ||
    args.url ||
    args.code ||
    "";
  const str = String(s);
  const summary = str.length > 80 ? str.slice(0, 80) + "…" : str;
  if (tool === "web_fetch" && args.query && args.snapshotId)
    return `${String(args.query).slice(0, 80)} (saved-page search)`;
  if (tool === "search_files" && args.path)
    return `${summary} (search: ${String(args.pattern || "").slice(0, 80)})`;
  if (tool === "read_file") {
    const positive = (value) => {
      const n = Number.parseInt(value, 10);
      return Number.isSafeInteger(n) && n > 0 ? n : null;
    };
    const offset = positive(args.offset);
    const limit = positive(args.limit);
    const column = positive(args.column);
    if (offset || limit || column) {
      const start = offset || 1;
      return `${summary} (lines ${start}${limit ? `-${start + limit - 1}` : "+"}${column ? `, column ${column}` : ""})`;
    }
  }
  if (
    tool === "web_fetch" &&
    (args.snapshotId || args.offset != null || args.maxChars != null)
  ) {
    const offset =
      Number.isSafeInteger(args.offset) && args.offset >= 0 ? args.offset : 0;
    const limit =
      Number.isSafeInteger(args.maxChars) && args.maxChars > 0
        ? args.maxChars
        : 20000;
    return `${summary} (chars ${offset}-${offset + limit - 1}${args.snapshotId ? ", saved page" : ""})`;
  }
  return summary;
}

function createTurnState() {
  return { sawDelta: false };
}

function permissionDecision(evt) {
  const value =
    evt?.permission_decision && typeof evt.permission_decision === "object"
      ? evt.permission_decision
      : null;
  if (!value) return null;
  return {
    id: typeof value.id === "string" ? value.id : null,
    decision:
      typeof value.decision === "string" ? value.decision.slice(0, 32) : null,
    via: typeof value.via === "string" ? value.via.slice(0, 120) : null,
    rule: typeof value.rule === "string" ? value.rule.slice(0, 256) : null,
    reason:
      typeof value.reason === "string" ? value.reason.slice(0, 512) : null,
  };
}

function requestedApprovalPermissions(evt) {
  if (!Array.isArray(evt?.requested_permissions)) return [];
  return evt.requested_permissions
    .filter(
      (permission) =>
        permission &&
        typeof permission === "object" &&
        !Array.isArray(permission) &&
        typeof permission.capability === "string" &&
        permission.capability.length > 0 &&
        permission.capability.length <= 128 &&
        typeof permission.scope === "string" &&
        permission.scope.length > 0 &&
        permission.scope.length <= 1024 &&
        (permission.expiresAt == null ||
          (typeof permission.expiresAt === "string" &&
            !Number.isNaN(Date.parse(permission.expiresAt)))),
    )
    .slice(0, 64)
    .map((permission) => ({
      capability: permission.capability,
      scope: permission.scope,
      ...(permission.expiresAt ? { expiresAt: permission.expiresAt } : {}),
    }));
}

/**
 * @param {object} evt    one parsed NDJSON event from the agent child
 * @param {object} state  per-conversation state from createTurnState()
 * @returns {object|null} a UI message, or null when the event is UI-silent
 */
function savedTaskStatus(evt) {
  if (evt.saved_mcp_tasks === null)
    return { savedTasks: "Saved MCP tasks unavailable. Retry /mcp-tasks." };
  if (!Array.isArray(evt.saved_mcp_tasks)) return {};
  const rows = evt.saved_mcp_tasks
    .slice(-25)
    .filter(
      (row) =>
        typeof row === "string" &&
        /^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12} (working|input_required|completed|failed|cancelled|unknown|delivered|result_saved|cancellation_unknown|cancellation_requested)$/.test(
          row,
        ),
    );
  return rows.length
    ? {
        savedTasks: ["Saved MCP tasks (last 25, local only)", ...rows].join(
          "\n",
        ),
      }
    : {};
}
function mapAgentEvent(evt, state) {
  if (
    evt?.type === "thinking_selection" &&
    evt.version === 1 &&
    [
      "adaptive",
      "enabled",
      "unsupported-provider",
      "unsupported-model",
    ].includes(evt.mode)
  ) {
    const budget =
      evt.mode === "enabled" &&
      Number.isSafeInteger(evt.budget) &&
      evt.budget > 0
        ? " · budget " + evt.budget
        : "";
    const effort =
      evt.mode === "adaptive" &&
      ["low", "medium", "high", "max", "xhigh"].includes(evt.effort)
        ? " · effort " + evt.effort
        : "";
    return {
      kind: "info",
      text: "Thinking request · " + evt.mode + budget + effort,
    };
  }
  if (
    evt?.type === "mcp_tool_progress" &&
    evt.version === 1 &&
    Number.isSafeInteger(evt.call) &&
    evt.call > 0 &&
    Number.isInteger(evt.percent) &&
    evt.percent >= 0 &&
    evt.percent <= 100 &&
    typeof evt.done === "boolean"
  ) {
    if (state?.mcpSession && evt.session_id !== state.mcpSession) return null;
    if (
      evt.sequence !== undefined &&
      (!Number.isSafeInteger(evt.sequence) ||
        evt.sequence <= (state?.mcpSequence || 0))
    )
      return null;
    if (state) {
      state.mcpCalls ||= new Map();
      const previous = state.mcpCalls.get(evt.call);
      if (previous?.done || (!evt.done && previous?.percent >= evt.percent))
        return null;
      if (evt.sequence !== undefined) state.mcpSequence = evt.sequence;
      state.mcpCalls.set(evt.call, { percent: evt.percent, done: evt.done });
      if (state.mcpCalls.size > 512)
        state.mcpCalls.delete(state.mcpCalls.keys().next().value);
    }
    return {
      kind: "mcp_progress",
      call: evt.call,
      percent: evt.percent,
      done: evt.done,
    };
  }
  if (
    evt?.type === "native_delivery_recovery" ||
    evt?.type === "saved_test_check"
  )
    return candidateCheckNotice(evt);
  if (evt && Object.hasOwn(GOAL_STATUS, evt.type)) {
    const status = GOAL_STATUS[evt.type];
    const reason =
      typeof evt.reason === "string" ? evt.reason.slice(0, 1000) : "";
    const label =
      evt.type === "goal_evaluated"
        ? evt.met === true
          ? "Goal check passed"
          : "Goal check pending"
        : status === "completed"
          ? "Goal completed"
          : status === "incomplete"
            ? "Goal incomplete: budget exhausted"
            : "Goal started";
    return {
      kind: "info",
      text: reason ? `${label}: ${reason}` : label,
      goalStatus: status,
      verificationPassed:
        evt.type === "goal_evaluated"
          ? evt.met === true
          : evt.type === "goal_completed",
    };
  }
  if (
    !evt ||
    typeof evt !== "object" ||
    typeof evt.type !== "string" ||
    !KNOWN_AGENT_STREAM_EVENT_TYPES.has(evt.type)
  ) {
    return null;
  }
  switch (evt.type) {
    case "system":
      if (evt.subtype === "init") {
        if (state) {
          state.mcpSession = evt.session_id || "";
          state.mcpSequence = 0;
          state.mcpCalls?.clear();
        }
        return {
          kind: "init",
          ...savedTaskStatus(evt),
          ...runtimeStatus(evt.runtime_capabilities),
          ...(["on", "think", "hard", "ultra"].includes(
            evt.thinking_plan?.requested,
          ) &&
          [
            "unsupported-provider",
            "unsupported-model",
            "adaptive",
            "enabled",
            "disabled",
            "unavailable",
          ].includes(evt.thinking_plan.mode)
            ? {
                thinkingPlan:
                  "Thinking " +
                  evt.thinking_plan.requested +
                  " · plan: " +
                  evt.thinking_plan.mode,
              }
            : {}),
          model: evt.model || "",
          provider: evt.provider || "",
          sessionId: evt.session_id || "",
        };
      }
      return null;
    case "stream_event": {
      const delta = evt.event?.delta;
      if (delta?.type === "text_delta" && typeof delta.text === "string") {
        state.sawDelta = true;
        return { kind: "delta", text: delta.text };
      }
      // Extended-thinking reasoning (Anthropic, when /think is on) — rendered
      // as a dimmed/collapsed block, separate from the answer text.
      if (
        delta?.type === "thinking_delta" &&
        typeof delta.thinking === "string"
      ) {
        return { kind: "thinking", text: delta.thinking };
      }
      return null;
    }
    case "tool_use":
      return {
        kind: "tool",
        tool: evt.tool || "?",
        summary: summarizeToolArgs(evt.args, evt.tool),
        ...(typeof evt.id === "string" ? { toolCallId: evt.id } : {}),
      };
    case "tool_result": {
      // `ask_user_question` normally round-trips through the in-panel question
      // card (question_request below; the panel always opts in via
      // CC_INTERACTIVE_QUESTIONS=1). An old `cc` that ignores the env var — or a
      // question the user never answers — degrades gracefully instead: the
      // handler returns {error:"user_not_reachable"} (or "user_timeout") and the
      // model proceeds autonomously. That is NOT a tool failure — don't paint a
      // scary red "✗ … failed"; surface a quiet note.
      const errText =
        typeof evt.error === "string"
          ? evt.error
          : evt.result && typeof evt.result.error === "string"
            ? evt.result.error
            : evt.error?.message || evt.result?.error?.message || null;
      const benign =
        errText === "user_not_reachable" || errText === "user_timeout";
      const shellPollFailed =
        evt.tool === "check_shell" && evt.result?.status === "failed";
      const partialSearch =
        evt.tool === "search_files" &&
        evt.result?.code === "ERR_SEARCH_INCOMPLETE" &&
        evt.result.truncated === true;
      const isError =
        !benign && (evt.is_error === true || shellPollFailed || partialSearch);
      const commandFailure =
        shellPollFailed && Number.isInteger(evt.result?.exitCode)
          ? `Background command exited with code ${evt.result.exitCode}`
          : null;
      let error =
        typeof errText === "string" && errText ? errText : commandFailure;
      if (partialSearch) {
        const { matches, undecodableFiles, hasMore, nextOffset } = evt.result;
        error ||= "Search incomplete.";
        if (Array.isArray(matches))
          error += " Matches on this page: " + matches.length + ".";
        if (Number.isSafeInteger(undecodableFiles) && undecodableFiles > 0)
          error += " Undecodable files: " + undecodableFiles + ".";
        if (
          hasMore === true &&
          Number.isSafeInteger(nextOffset) &&
          nextOffset > 0
        )
          error += " Next offset: " + nextOffset + ".";
      }
      const output =
        isError && ["run_shell", "check_shell"].includes(evt.tool)
          ? [
              evt.result?.stdout_diagnostics || evt.result?.stdout,
              evt.result?.stderr_diagnostics || evt.result?.stderr,
            ]
              .filter((v) => typeof v === "string" && v.trim())
              .map((v) => v.trim().slice(-600))
              .join("\n")
          : "";
      return {
        kind: "tool_done",
        ...(!isError &&
        !benign &&
        (evt.is_error !== false ||
          evt.result?.status === "unknown" ||
          evt.result?.outcomeUnknown === true)
          ? { outcomeUnknown: true }
          : {}),
        ...(typeof evt.event_id === "string" &&
        /^[A-Za-z0-9._:-]{1,96}$/.test(evt.event_id) &&
        Number.isSafeInteger(evt.seq) &&
        evt.seq > 0
          ? { eventId: evt.event_id, sequence: evt.seq }
          : {}),
        tool: evt.tool || "?",
        isError,
        ...(isError && error ? { error: error.slice(0, 1200) } : {}),
        ...(isError && typeof evt.result?.code === "string"
          ? { errorCode: evt.result.code.slice(0, 120) }
          : {}),
        ...(isError && typeof evt.result?.hint === "string"
          ? { hint: evt.result.hint.slice(0, 1200) }
          : {}),
        ...(output ? { commandOutput: output } : {}),
        note: benign
          ? evt.tool === "ask_user_question"
            ? "couldn't ask interactively in the panel — proceeding autonomously"
            : "skipped — proceeding"
          : !isError && evt.tool === "read_file"
            ? readNote(evt.result)
            : null,
        permissionDecision: permissionDecision(evt),
      };
    }
    case "compaction":
      return {
        kind: "info",
        text: `compacted: saved ${evt.stats?.saved ?? "?"} tokens`,
      };
    case "slash_command_result": {
      const command = String(evt.command || "").replace(/^\/+/, "");
      const fallback = command ? `/${command}` : "session command";
      if (evt.ok === true) {
        return {
          kind: "pre",
          text: String(evt.text || `${fallback}: (no output)`),
        };
      }
      const error =
        evt.error && typeof evt.error === "object"
          ? evt.error.message
          : evt.error;
      return {
        kind: "error",
        text: String(error || evt.text || `${fallback} failed`),
      };
    }
    case "result": {
      const sawDelta = state.sawDelta;
      state.sawDelta = false; // reset for the next turn
      if (
        evt.subtype === "input_already_accepted" ||
        evt.subtype === "error_input_receipt"
      ) {
        const duplicate = evt.subtype === "input_already_accepted";
        return {
          kind: "turn_end",
          terminalNotice: true,
          isError: !duplicate,
          usage: null,
          text: duplicate
            ? "Already accepted. Nothing ran again. Check /task-history for the original outcome."
            : evt.acceptance === "unknown"
              ? "Input acceptance unknown. Check /task-history before retrying."
              : "Input rejected. Check the message identifier and session.",
        };
      }
      if (evt.subtype === "interrupted" || evt.interrupted === true) {
        return {
          kind: "turn_end",
          isError: false,
          terminalNotice: true,
          text: "⏹ interrupted",
          usage: null,
        };
      }
      // Keep the partial assistant reply separate from the stop diagnostic.
      if (
        evt.subtype === "error_max_turns" ||
        evt.subtype === "error_max_budget"
      ) {
        const budgetStatus =
          evt.subtype === "error_max_turns"
            ? "turn budget exhausted"
            : "cost budget exhausted";
        const stopText = `⏹ stopped: ${budgetStatus}`;
        const recovery = budgetRecovery(evt);
        const deliveryNotice = recovery?.files.length
          ? `Saved deliverables: ${recovery.files.join(", ")}`
          : "Review the workspace for work saved before the stop.";
        const diagnosticText = recovery
          ? `${stopText}\n${deliveryNotice}`
          : stopText;
        const finalText = typeof evt.result === "string" ? evt.result : null;
        return {
          kind: "turn_end",
          isError: true,
          budgetStatus,
          ...(finalText !== null ? { finalText } : {}),
          ...(recovery ? { budgetRecovery: recovery } : {}),
          text:
            !sawDelta && finalText
              ? `${finalText}\n${diagnosticText}`
              : diagnosticText,
          diagnosticText,
          usage: evt.usage || null,
        };
      }
      return {
        kind: "turn_end",
        isError: evt.is_error === true,
        // If text streamed via deltas, the final result repeats it — drop it.
        ...(evt.is_error === true
          ? (unverifiedDelivery(evt) ?? errorDiagnostic(evt))
          : { text: sawDelta ? null : evt.result || null }),
        usage: evt.usage || null,
      };
    }
    case "approval_request":
      return {
        kind: "approval",
        id: evt.id,
        tool: evt.tool || null,
        command: evt.command || null,
        risk: evt.risk || null,
        rule: evt.rule || null,
        reason: evt.reason || null,
        // Echo the CLI's exact-call binding with the verdict. Newer CLIs use
        // it to reject stale or cross-tool approvals; older CLIs ignore it.
        binding: typeof evt.binding === "string" ? evt.binding : null,
        // CLI 0.166.3 provides the exact grant that can be retained for the
        // turn/session. Keep a bounded host-side copy; the Webview never gets
        // to invent a wider capability or scope.
        permissions: requestedApprovalPermissions(evt),
      };
    case "approval_resolved":
      return {
        kind: "approval_done",
        id: evt.id,
        approved: evt.approved === true,
        ...(typeof evt.decision?.kind === "string"
          ? { decisionKind: evt.decision.kind.slice(0, 32) }
          : {}),
        via: evt.via || null,
      };
    case "question_request": {
      // ask_user_question round-trip (CC_INTERACTIVE_QUESTIONS). Blocking
      // questions pause the tool; deferred preference/information questions
      // remain answerable while the agent continues independent work.
      const question = {
        kind: "question",
        id: evt.id,
        question: evt.question || "",
        options: Array.isArray(evt.options) ? evt.options : null,
        multiSelect: evt.multiSelect === true,
        ...(evt.mode === "deferred" || evt.mode === "blocking"
          ? { mode: evt.mode }
          : {}),
        ...(typeof evt.blocking === "boolean"
          ? { blocking: evt.blocking }
          : {}),
        ...(typeof evt.purpose === "string" && evt.purpose
          ? { purpose: evt.purpose }
          : {}),
        ...(Number.isSafeInteger(evt.context_revision)
          ? { contextRevision: evt.context_revision }
          : {}),
        ...(evt.binding && typeof evt.binding === "object"
          ? { binding: evt.binding }
          : {}),
      };
      if (evt.metadata && typeof evt.metadata === "object") {
        question.metadata = evt.metadata;
        question.elicitation = evt.metadata.kind === "mcp_elicitation";
        question.requestedSchema =
          evt.metadata.requestedSchema || evt.requestedSchema || null;
        question.server = evt.metadata.server || null;
        question.mode = evt.metadata.mode || "form";
        question.elicitationId = evt.metadata.elicitationId || null;
        question.url = evt.metadata.url || null;
        question.urlHost = evt.metadata.urlHost || null;
      }
      return question;
    }
    case "question_resolved":
      return {
        kind: "info",
        text:
          evt.via === "user-answer"
            ? "✓ answered"
            : "ask_user_question: no answer — proceeding",
      };
    case "plan_update":
      return {
        kind: "plan",
        active: evt.active === true,
        state: evt.state || null,
        plan_id: evt.plan_id || null,
        plan_version: evt.plan_version || null,
        previous_plan_id: evt.previous_plan_id || null,
        items: Array.isArray(evt.items) ? evt.items : [],
        risk: evt.risk || null,
        execution_lock: evt.execution_lock || null,
        note: evt.note || null,
      };
    case "session_error":
      return {
        kind: "error",
        ...errorDiagnostic({
          ...evt,
          error: evt.error || "agent session error",
        }),
      };
    case "token_usage":
      // Per-LLM-call usage mid-turn — the webview accumulates these into a live
      // token counter on the status line (turn_end still carries the
      // authoritative turn total from the result envelope).
      return evt.usage && typeof evt.usage === "object"
        ? { kind: "usage", usage: evt.usage }
        : null;
    case "iteration_warning":
      return {
        kind: "info",
        text: "⚠ " + (evt.message || "approaching the iteration limit"),
      };
    case "stream_retry":
      // Transient API connection drop mid-stream — without this line the
      // reconnect loop is an unexplained "thinking…" stall.
      return {
        kind: "info",
        text:
          "⚠ " +
          (evt.message || "API connection dropped — retrying") +
          (Number.isFinite(evt.attempt) ? ` (attempt ${evt.attempt})` : ""),
      };
    case "iteration_budget_exhausted":
      return {
        kind: "info",
        text:
          "⏹ turn budget exhausted" +
          (Number.isFinite(evt.budget)
            ? ` (${evt.budget} turns)`
            : typeof evt.budget === "string"
              ? ` (${evt.budget.slice(0, 240)})`
              : ""),
      };
    case "cost_budget_exhausted": {
      const spent = Number.isFinite(evt.spent_usd)
        ? `$${Number(evt.spent_usd).toFixed(2)}`
        : null;
      const limit = Number.isFinite(evt.limit_usd)
        ? `$${Number(evt.limit_usd).toFixed(2)}`
        : null;
      return {
        kind: "info",
        text:
          "⏹ cost budget exhausted" +
          (spent && limit ? ` (${spent} of ${limit})` : ""),
      };
    }
    case "checkpoint":
      // Auto-snapshot taken before a mutating tool (git shadow-commit). A terse
      // trace so `/rewind` has a visible anchor; the tool gives it context.
      return {
        kind: "info",
        text:
          "📸 snapshot" +
          (typeof evt.tool === "string" && evt.tool
            ? ` before ${evt.tool}`
            : ""),
      };
    case "raw":
      return { kind: "info", text: evt.text };
    default:
      return null; // unknown/UI-silent event types
  }
}

/**
 * Permission modes the panel can pass through to `cc agent --permission-mode`
 * (the panel's auto-accept / bypass selector — Claude-Code parity). "default"
 * (and anything unknown) emits NO flag, so the agent keeps its normal approval
 * flow. `plan` is accepted here for completeness, but the panel drives plan
 * mode live over the stdin protocol (the `plan` event), not at spawn time.
 */
const PERMISSION_MODES = new Set(["plan", "acceptEdits", "bypassPermissions"]);

/**
 * Extra CLI args for the chat child from user settings + stored session.
 * Empty/missing values fall through to the CLI's own config defaults
 * (pure; vscode-free). `resume` is the workspace's last chat session id —
 * passing it makes the CLI rebuild that conversation and keep appending to
 * it, so the panel survives restarts/reloads with full context. `mode` is the
 * conversation's approval mode (acceptEdits / bypassPermissions); "default"
 * or unset adds nothing. `think` toggles Anthropic extended thinking:
 * "on" → --think, "ultra" → --ultrathink (ignored by non-Anthropic providers);
 * "off"/unset adds nothing.
 */
/** Read the user's cc LLM config — the `llm` block of ~/.chainlesschain/config.json. */
function readCcLlmConfig() {
  try {
    const fs = require("fs");
    const os = require("os");
    const path = require("path");
    const p = path.join(os.homedir(), ".chainlesschain", "config.json");
    return (JSON.parse(fs.readFileSync(p, "utf8")) || {}).llm || {};
  } catch {
    return {}; // no/unreadable config → let the CLI resolve on its own
  }
}

/**
 * Resolve the panel's EFFECTIVE provider/model. A non-empty panel override
 * (`chainlesschain.chat.provider`/`.model`) always wins; when empty, fall back
 * to the user's cc config (~/.chainlesschain/config.json) and return it so the
 * caller can pass it EXPLICITLY as `--provider/--model`.
 *
 * Why explicit instead of letting the empty case fall through to the CLI's own
 * config resolution: the panel spawns `cc` with the IDE's full environment and
 * working directory, and a stale/ambient state there could otherwise make the
 * child resolve a different provider than the terminal — surfacing as a
 * spurious "Anthropic error: 401" when the user actually configured, say,
 * volcengine. Pinning the config value makes the panel deterministically match
 * `cc config`. `readConfig` is injectable for tests.
 */
function resolveChatLlm(
  { provider, model } = {},
  readConfig = readCcLlmConfig,
) {
  const llm = readConfig() || {};
  let p = typeof provider === "string" ? provider.trim() : "";
  let m = typeof model === "string" ? model.trim() : "";
  let baseUrl = "";
  if (!p && llm.provider) {
    p = String(llm.provider);
    if (!m && llm.model) m = String(llm.model);
  }
  // Carry the non-secret endpoint/model when the effective provider matches
  // the configured one. The CLI backfills credentials from its own resolved
  // config for a matching explicit provider. Never read or surface apiKey here:
  // secure configs store an opaque secret reference in config.json, and secrets
  // must not be copied into argv, the child environment, or extension logs.
  if (p && llm.provider && p === String(llm.provider)) {
    if (!m && llm.model) m = String(llm.model);
    if (llm.baseUrl) baseUrl = String(llm.baseUrl);
  }
  return { provider: p, model: m, baseUrl, apiKey: "" };
}

function buildSessionArgs({
  model,
  provider,
  baseUrl,
  resume,
  mode,
  think,
  goalCondition,
  maxTurns,
} = {}) {
  const args = [];
  if (Number.isSafeInteger(maxTurns) && maxTurns > 0) {
    args.push("--max-turns", String(maxTurns));
  }
  if (typeof provider === "string" && provider.trim()) {
    args.push("--provider", provider.trim());
  }
  if (typeof model === "string" && model.trim()) {
    args.push("--model", model.trim());
  }
  // The endpoint is non-secret and can be pinned. The CLI resolves credentials
  // from secure config; API keys must never be placed in process arguments.
  if (typeof baseUrl === "string" && baseUrl.trim()) {
    args.push("--base-url", baseUrl.trim());
  }
  if (typeof resume === "string" && resume.trim()) {
    args.push("--resume", resume.trim());
  }
  if (typeof mode === "string" && PERMISSION_MODES.has(mode.trim())) {
    args.push("--permission-mode", mode.trim());
  }
  const t = typeof think === "string" ? think.trim() : "";
  if (t === "ultra") args.push("--ultrathink");
  else if (t === "on") args.push("--think");
  if (typeof goalCondition === "string" && goalCondition.trim()) {
    args.push("--goal-condition", goalCondition.trim());
  }
  return args;
}

function buildIdeToolAdmission(source = "vscode-extension") {
  return {
    enforce: true,
    source,
    capabilityGranted: true,
    policyAllowed: true,
    permissionGranted: true,
    budgetOk: true,
    uiSupported: true,
    tools: {
      publish_artifact: { policyAllowed: false },
      notify: { policyAllowed: false },
    },
  };
}

module.exports = {
  mapAgentEvent,
  createTurnState,
  summarizeToolArgs,
  buildSessionArgs,
  buildIdeToolAdmission,
  resolveChatLlm,
  readCcLlmConfig,
  PERMISSION_MODES,
};

function readNote(result) {
  const paused = result?.readProgress?.nextReadPaused === true;
  const range = paused
    ? result.recoveryBlockedRange
    : result?.readProgress?.unreadRange;
  const lines =
    Number.isSafeInteger(range?.startLine) &&
    range.startLine > 0 &&
    Number.isSafeInteger(range.endLine) &&
    range.endLine >= range.startLine
      ? "Lines " + range.startLine + "-" + range.endLine + " not returned. "
      : "";
  if (paused)
    return lines + "Continuation paused. Search for a specific symbol.";
  if (lines) return lines.trim();
  return Number.isSafeInteger(result?.nextRead?.offset) &&
    result.nextRead.offset > 0
    ? "More available from line " + result.nextRead.offset + "."
    : null;
}

function runtimeStatus(value) {
  if (value == null) return {};
  if (
    value.schema !== "chainlesschain.runtime-capabilities/v1" ||
    value.schema_version !== 1
  )
    return { runtimeStatus: "Runtime capabilities: unsupported manifest" };
  if (!Array.isArray(value.disabled_features)) return {};
  const reasons = value.disabled_features
    .slice(0, 20)
    .filter((s) => typeof s === "string" && /^[a-zA-Z0-9_.:-]{1,120}$/.test(s));
  return reasons.length
    ? { runtimeStatus: "Disabled: " + reasons.join(", ") }
    : {};
}
