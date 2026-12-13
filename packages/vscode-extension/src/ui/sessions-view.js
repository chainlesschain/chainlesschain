/**
 * Existing Sessions Workbench webview over the CLI-owned canonical session
 * projection. The IDE never joins state/index files or reads transport tokens;
 * every mutation is revision-gated and routed through a CLI command.
 */
const { execFile } = require("child_process");
const fs = require("node:fs");
const { hardenedEnv } = require("../hardened-env");
const { escapeCmdArgs } = require("../win-shell");
const { backgroundResumeFailure } = require("../background-agents.js");
const {
  hostDomTokensEqual,
  normalizeHostDomToken,
} = require("../chat/host-dom-relay");
const {
  buildWorkbenchArgs,
  parseSessionProjection,
  canRunProjectionAction,
  recheckProjectionAction,
  materializeActionPreview,
  filterRows,
  focusRows,
  buildSessionGroupMutationArgs,
  SESSION_GROUP_TARGET_UNGROUPED,
  renderWorkbenchHtml,
} = require("../sessions-workbench.js");
const {
  ACTION_LABELS: DELIVERY_ACTION_LABELS,
  DeliveryWorkflowController,
  renderDeliveryHtml,
} = require("../delivery-workflow.js");

const REFRESH_MS = 15000;
// Session/agent ids come back through webview messages — keep them argv-safe
let _panel = null;
let _timer = null;
let _refreshState = null;
let _rows = [];
let _errors = [];
let _query = "";
let _focusOnly = false;
let _hooks = {};
let _deliveryController = null;
let _deliveryError = "";
let _hostDomToken = null;
let _hostDomReady = false;
const _hostDomPending = new Map();
const _workflowNotices = new Map();
let _snapshot = {
  connected: false,
  revision: null,
  groups: { connected: false, revision: null, items: [] },
  rows: [],
  error: "not loaded",
};

function cliCommand(vscode) {
  const { getResolvedCli } = require("../cli-binary");
  return (
    getResolvedCli() ||
    vscode.workspace.getConfiguration("chainlesschain.cli").get("path") ||
    "cc"
  );
}

/** Run a `cc …` command, resolve {ok, json|raw, error}. Never rejects. */
function runCliJson(vscode, args, { timeoutMs = 15000 } = {}) {
  const useShell = process.platform === "win32"; // cc is a .cmd shim on Windows
  return new Promise((resolve) => {
    execFile(
      cliCommand(vscode),
      // Under the Windows shell, free-form argv (rename titles, continue
      // prompts) must be cmd-escaped or `&`/`|`/`^` inject a second command.
      useShell ? escapeCmdArgs(args) : args,
      {
        timeout: timeoutMs,
        windowsHide: true,
        shell: useShell,
        env: hardenedEnv(process.env),
        maxBuffer: 4 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        if (error) {
          resolve({
            ok: false,
            error:
              backgroundResumeFailure(args, stdout) ||
              String(stderr || error.message || "")
                .trim()
                .slice(0, 400),
          });
          return;
        }
        let json = null;
        try {
          json = JSON.parse(String(stdout || "").trim());
        } catch {
          /* non-JSON success output is fine for some commands */
        }
        resolve({ ok: true, json, raw: String(stdout || "") });
      },
    );
  });
}

function post(message) {
  if (_panel) _panel.webview.postMessage(message);
}

function postRows() {
  const focusedRows = _focusOnly ? focusRows(_rows) : _rows;
  const visibleRows = filterRows(focusedRows, _query);
  post({
    type: "rows",
    html: renderWorkbenchHtml(visibleRows, {
      now: Date.now(),
      errors: _errors,
    }),
    visible: visibleRows.length,
    total: _rows.length,
    focusOnly: _focusOnly,
    groups: _snapshot.groups || {
      connected: false,
      revision: null,
      items: [],
    },
  });
}

function projectionArgs(vscode) {
  const cwd = vscode.workspace.workspaceFolders?.[0]?.uri?.fsPath || null;
  return buildWorkbenchArgs({ cwd }).sessionProjection;
}

function recoveryPlanArgs(vscode) {
  const cwd = vscode.workspace.workspaceFolders?.[0]?.uri?.fsPath || null;
  const args = ["cowork", "workflow", "runtime-recovery-plan", "--json"];
  if (cwd) args.push("--cwd", cwd);
  return args;
}

function notifyWorkflowRecoveryRisks(vscode) {
  const now = Date.now();
  const active = new Set();
  for (const row of _rows) {
    const policy = row.workflow?.recoveryPolicy;
    const key = policy?.notification?.key;
    if (!key || policy.risk === "none") continue;
    active.add(key);
    const prior = _workflowNotices.get(key) || { attempt: 0, nextAt: 0 };
    if (now < prior.nextAt) continue;
    const schedule = Array.isArray(policy.notification.backoffMs)
      ? policy.notification.backoffMs
      : [60_000];
    const delay = Number(
      schedule[Math.min(prior.attempt, schedule.length - 1)],
    );
    _workflowNotices.set(key, {
      attempt: prior.attempt + 1,
      nextAt: now + (Number.isFinite(delay) && delay > 0 ? delay : 60_000),
    });
    const show =
      policy.severity === "critical"
        ? vscode.window.showErrorMessage
        : vscode.window.showWarningMessage;
    Promise.resolve(
      show.call(
        vscode.window,
        `Dynamic workflow ${row.sourceId}: ${policy.risk}; recommended action ${policy.recommendedAction}. No unattended mutation was performed.`,
        "Review Workbench",
      ),
    ).then(
      (choice) => {
        if (choice === "Review Workbench" && _panel) _panel.reveal();
      },
      () => {},
    );
  }
  for (const key of _workflowNotices.keys()) {
    if (!active.has(key)) _workflowNotices.delete(key);
  }
}

async function readProjection(vscode) {
  if (typeof _hooks.readSessionProjection === "function") {
    return _hooks.readSessionProjection();
  }
  const result = await runCliJson(vscode, projectionArgs(vscode));
  return result.ok
    ? parseSessionProjection(result.raw)
    : {
        connected: false,
        revision: null,
        groups: { connected: false, revision: null, items: [] },
        rows: [],
        error: result.error || "cc session projection unavailable",
      };
}

function postDelivery() {
  post({
    type: "delivery",
    html: renderDeliveryHtml(_deliveryController?.projection, {
      statePath: _deliveryController?.statePath || "",
      error: _deliveryError,
    }),
  });
}

function ensureDeliveryController(vscode) {
  if (_deliveryController) return _deliveryController;
  _deliveryController = new DeliveryWorkflowController({
    runCli:
      typeof _hooks.runDeliveryCli === "function"
        ? _hooks.runDeliveryCli
        : (args) => runCliJson(vscode, args, { timeoutMs: 30000 }),
    readResultFile:
      typeof _hooks.readDeliveryResultFile === "function"
        ? _hooks.readDeliveryResultFile
        : (file) => fs.promises.readFile(file, "utf8"),
  });
  return _deliveryController;
}

async function loadDelivery(vscode, statePath) {
  try {
    await ensureDeliveryController(vscode).load(statePath);
    _deliveryError = "";
  } catch (error) {
    _deliveryError = `Delivery flow unavailable: ${error.message || error}`;
  }
  postDelivery();
}

async function selectDeliveryState(vscode) {
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    openLabel: "Load delivery flow",
    title: "Select a CLI delivery-flow state snapshot",
    filters: { "Delivery state": ["json"], "All files": ["*"] },
  });
  const statePath = picked?.[0]?.fsPath;
  if (statePath) await loadDelivery(vscode, statePath);
}

async function requestDeliveryAction(vscode, action) {
  const controller = ensureDeliveryController(vscode);
  try {
    const token = controller.previewRequest(String(action || ""));
    const label = DELIVERY_ACTION_LABELS[token.action] || token.action;
    const confirmed = await vscode.window.showWarningMessage(
      `Request “${label}” for ${token.flowId} at revision ${token.expectedRevision}? This records a pending coordinator effect only; it does not run PR, CI, merge, or archive operations.`,
      { modal: true },
      "Request effect",
    );
    if (confirmed !== "Request effect") return;
    const next = await controller.confirmRequest(token);
    _deliveryError = "";
    post({
      type: "info",
      text: `Pending delivery request recorded: ${next.pendingEffect.action}. Supply an exact effect-bound result JSON to settle it.`,
    });
  } catch (error) {
    _deliveryError = `Delivery request rejected: ${error.message || error}`;
  }
  postDelivery();
}

async function settleDeliveryAction(vscode) {
  const controller = ensureDeliveryController(vscode);
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    openLabel: "Preview result envelope",
    title: "Select an effect-bound delivery action result JSON",
    filters: { "Delivery result": ["json"], "All files": ["*"] },
  });
  const resultPath = picked?.[0]?.fsPath;
  if (!resultPath) return;
  try {
    const token = await controller.previewSettlement(resultPath);
    const confirmed = await vscode.window.showWarningMessage(
      `Settle the pending ${token.action} request at revision ${token.expectedRevision} with effect ${token.expectedEffectId}? The CLI will re-check the state, effect ID, and unchanged result file before settling.`,
      { modal: true },
      "Settle exact effect",
    );
    if (confirmed !== "Settle exact effect") return;
    const next = await controller.confirmSettlement(token);
    _deliveryError = "";
    post({
      type: "info",
      text: `Delivery effect settled by the CLI; flow is now ${next.status}/${next.phase}.`,
    });
  } catch (error) {
    _deliveryError = `Delivery settlement rejected: ${error.message || error}`;
  }
  postDelivery();
}

/** Load the one CLI-owned projection; any failure clears stale actions. */
async function loadData(vscode) {
  const state = _refreshState;
  if (!state) return;
  const readSequence = ++state.readSequence;
  state.refreshAfterAction = false;
  post({ type: "loading" });
  state.readsInFlight++;
  let snapshot;
  try {
    snapshot = await readProjection(vscode);
  } finally {
    state.readsInFlight--;
  }
  if (_refreshState !== state || readSequence !== state.readSequence) return;
  _snapshot = snapshot;
  _rows = _snapshot.connected ? _snapshot.rows : [];
  _errors = [];
  if (!_snapshot.connected) {
    _errors.push({
      source: "cc session projection",
      message: _snapshot.error || "disconnected",
    });
  } else {
    for (const [source, status] of Object.entries(_snapshot.sources || {})) {
      if (status?.ok === false) {
        _errors.push({
          source,
          message: status.error || "source unavailable",
        });
      }
    }
  }
  postRows();
  notifyWorkflowRecoveryRisks(vscode);
}

async function showWorkflowRecoveryPlan(vscode) {
  const result = await runCliJson(vscode, recoveryPlanArgs(vscode), {
    timeoutMs: 30_000,
  });
  await showCliOutput(vscode, "Dynamic workflow recovery dry-run", result);
}

function terminalToken(value) {
  const text = String(value || "");
  if (process.platform === "win32") {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return `'${text.replace(/'/g, `'"'"'`)}'`;
}

function openPreviewTerminal(vscode, args) {
  if (
    !Array.isArray(args) ||
    args.length === 0 ||
    args.length > 32 ||
    args.some(
      (value) =>
        typeof value !== "string" ||
        value.includes("\0") ||
        /[\r\n]/.test(value),
    )
  ) {
    return false;
  }
  const term = vscode.window.createTerminal("ChainlessChain Session");
  term.show();
  term.sendText(
    [terminalToken(cliCommand(vscode)), ...args.map(terminalToken)].join(" "),
  );
  return true;
}

async function showCliOutput(vscode, title, result) {
  if (!result.ok) {
    post({ type: "info", text: `${title} failed: ${result.error}` });
    return;
  }
  const doc = await vscode.workspace.openTextDocument({
    content: result.raw || JSON.stringify(result.json || {}, null, 2),
    language: "json",
  });
  await vscode.window.showTextDocument(doc, { preview: true });
}

async function runAction(vscode, msg) {
  const state = _refreshState;
  if (!state) return;
  state.activeActions++;
  // A pre-action read must not arrive after the action's canonical refresh.
  if (state.readsInFlight > 0) state.refreshAfterAction = true;
  state.readSequence++;
  try {
    await performAction(vscode, msg, state);
  } finally {
    state.activeActions--;
    if (
      _refreshState === state &&
      state.activeActions === 0 &&
      state.refreshAfterAction
    ) {
      await loadData(vscode);
    }
  }
}

async function performAction(vscode, msg, state) {
  const renderedSnapshot = _snapshot;
  const request = {
    id: String(msg.id || ""),
    action: String(msg.act || ""),
    revision: String(msg.revision || ""),
    itemRevision: String(msg.itemRevision || ""),
  };
  if (!canRunProjectionAction(renderedSnapshot, request)) {
    post({
      type: "info",
      text: "Session data is disconnected or stale; action was not sent.",
    });
    await loadData(vscode);
    return;
  }
  const currentSnapshot = await readProjection(vscode);
  if (_refreshState !== state) return;
  const checked = recheckProjectionAction(
    renderedSnapshot,
    currentSnapshot,
    request,
  );
  if (!checked.ok) {
    post({
      type: "info",
      text: `${checked.error}; refresh before retrying.`,
    });
    await loadData(vscode);
    return;
  }
  const route = materializeActionPreview(checked.preview, {
    prompt: msg.text,
  });
  if (!route) {
    post({ type: "info", text: "Action input is missing or invalid." });
    return;
  }
  if (checked.row.kind === "dynamic_workflow" && route.mutates) {
    const confirmed = await vscode.window.showWarningMessage(
      `${request.action} dynamic workflow ${checked.row.sourceId}? The CLI will re-check runtime revision ${checked.row.workflow?.runtimeRevision ?? "unknown"} before changing durable state.`,
      { modal: true },
      "Run exact action",
    );
    if (_refreshState !== state || confirmed !== "Run exact action") return;
  }

  if (route.executor === "host") {
    if (
      request.action === "dispatch" &&
      checked.row.kind === "local" &&
      typeof _hooks.resumeChatSession === "function"
    ) {
      _hooks.resumeChatSession(checked.row.sourceId);
      post({
        type: "info",
        text: `resuming ${checked.row.sourceId} in the chat panel`,
      });
      return;
    }
    if (!openPreviewTerminal(vscode, route.argv)) {
      post({ type: "info", text: "Host action preview was rejected." });
    }
    return;
  }

  if (route.executor === "terminal") {
    if (!openPreviewTerminal(vscode, route.argv)) {
      post({ type: "info", text: "Terminal action preview was rejected." });
    }
    return;
  }

  const result = await runCliJson(vscode, route.argv);
  if (_refreshState !== state) return;
  if (request.action === "peek") {
    await showCliOutput(vscode, "peek", result);
    return;
  }
  if (!result.ok) {
    post({
      type: "info",
      text: `${request.action} failed: ${result.error}`,
    });
  }
  if (route.mutates) {
    await loadData(vscode);
  }
}

function groupById(groupId) {
  return (_snapshot.groups?.items || []).find((group) => group.id === groupId);
}

function selectedCanonicalIds(msg) {
  if (
    !Array.isArray(msg?.ids) ||
    msg.ids.length === 0 ||
    msg.ids.length > 256
  ) {
    return [];
  }
  const visible = new Set(_rows.map((row) => row.id));
  return [...new Set(msg.ids.map((id) => String(id || "")))].filter(
    (id) => id.length <= 512 && visible.has(id),
  );
}

async function runGroupMutation(vscode, msg, input = {}) {
  const groups = _snapshot.groups;
  if (
    !groups?.connected ||
    typeof groups.revision !== "string" ||
    msg.groupRevision !== groups.revision
  ) {
    post({
      type: "info",
      text: "Session groups changed in another window; refresh before retrying.",
    });
    await loadData(vscode);
    return;
  }
  const args = buildSessionGroupMutationArgs({
    action: msg.groupAction,
    expectedRevision: groups.revision,
    groupId: input.groupId ?? msg.groupId,
    name: input.name,
    order: input.order,
    sessionIds: input.sessionIds,
  });
  if (!args) {
    post({ type: "info", text: "Session group request is invalid." });
    return;
  }
  const result = await runCliJson(vscode, args);
  if (!result.ok) {
    post({
      type: "info",
      text: `Session group ${msg.groupAction} failed: ${result.error}`,
    });
  }
  await loadData(vscode);
}

async function handleGroupCommand(vscode, msg) {
  if (msg.groupAction === "create") {
    const name = await vscode.window.showInputBox({
      title: "Create session group",
      prompt: "Group name",
      validateInput: (value) =>
        value.trim() && value.trim().length <= 80
          ? null
          : "Use 1-80 characters.",
    });
    if (name) await runGroupMutation(vscode, msg, { name });
    return;
  }
  const group = groupById(String(msg.groupId || ""));
  if (["rename", "delete", "order"].includes(msg.groupAction) && !group) {
    post({ type: "info", text: "Select a current session group first." });
    return;
  }
  if (msg.groupAction === "rename") {
    const name = await vscode.window.showInputBox({
      title: `Rename ${group.name}`,
      value: group.name,
      validateInput: (value) =>
        value.trim() && value.trim().length <= 80
          ? null
          : "Use 1-80 characters.",
    });
    if (name && name.trim() !== group.name) {
      await runGroupMutation(vscode, msg, { name });
    }
    return;
  }
  if (msg.groupAction === "delete") {
    const confirmed = await vscode.window.showWarningMessage(
      `Delete session group “${group.name}”? Its sessions become ungrouped.`,
      { modal: true },
      "Delete group",
    );
    if (confirmed === "Delete group") await runGroupMutation(vscode, msg);
    return;
  }
  if (msg.groupAction === "move") {
    const sessionIds = selectedCanonicalIds(msg);
    if (sessionIds.length === 0) {
      post({ type: "info", text: "Select one or more sessions to move." });
      return;
    }
    const target =
      msg.groupId === SESSION_GROUP_TARGET_UNGROUPED
        ? SESSION_GROUP_TARGET_UNGROUPED
        : groupById(String(msg.groupId || ""))?.id;
    if (!target) {
      post({ type: "info", text: "Select a current target group." });
      return;
    }
    await runGroupMutation(vscode, msg, { groupId: target, sessionIds });
  }
}

async function handleMessage(vscode, msg) {
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "hostWorkbenchDomReady") {
    if (_hostDomToken && hostDomTokensEqual(_hostDomToken, msg.token)) {
      _hostDomReady = true;
    }
    return;
  }
  if (msg.type === "hostWorkbenchDomResult") {
    if (
      !_hostDomToken ||
      !hostDomTokensEqual(_hostDomToken, msg.token) ||
      typeof msg.requestId !== "string"
    ) {
      return;
    }
    const pending = _hostDomPending.get(msg.requestId);
    if (!pending) return;
    _hostDomPending.delete(msg.requestId);
    clearTimeout(pending.timer);
    if (msg.error) pending.reject(new Error(String(msg.error)));
    else pending.resolve(msg.result);
    return;
  }
  switch (msg.command) {
    case "ready":
      postRows();
      postDelivery();
      return;
    case "refresh":
      await loadData(vscode);
      return;
    case "filter":
      _query = String(msg.query || "");
      postRows();
      return;
    case "focus":
      _focusOnly = msg.enabled === true;
      postRows();
      return;
    case "group":
      await handleGroupCommand(vscode, msg);
      return;
    case "workflow-recovery-plan":
      await showWorkflowRecoveryPlan(vscode);
      return;
    case "action":
      await runAction(vscode, msg);
      return;
    case "delivery-select":
      await selectDeliveryState(vscode);
      return;
    case "delivery-refresh":
      if (_deliveryController?.statePath) {
        await loadDelivery(vscode, _deliveryController.statePath);
      }
      return;
    case "delivery-request":
      await requestDeliveryAction(vscode, msg.action);
      return;
    case "delivery-settle":
      await settleDeliveryAction(vscode);
      return;
    default:
  }
}

function openSessionsWorkbench(vscode, hooks = {}) {
  _hooks = hooks || {};
  _hostDomToken = normalizeHostDomToken(_hooks.hostDomToken);
  if (_panel) {
    _panel.reveal();
    loadData(vscode);
    return _panel;
  }
  _panel = vscode.window.createWebviewPanel(
    "chainlesschainSessionsWorkbench",
    "ChainlessChain · Sessions Workbench",
    vscode.ViewColumn.Active,
    { enableScripts: true, retainContextWhenHidden: true },
  );
  _refreshState = {
    activeActions: 0,
    readSequence: 0,
    readsInFlight: 0,
    refreshAfterAction: false,
  };
  _panel.webview.html = renderPageHtml(_hostDomToken);
  ensureDeliveryController(vscode);
  _panel.webview.onDidReceiveMessage((msg) => handleMessage(vscode, msg));
  _panel.onDidDispose(() => {
    _refreshState = null;
    if (_timer) {
      clearInterval(_timer);
      _timer = null;
    }
    _panel = null;
    _rows = [];
    _errors = [];
    _query = "";
    _focusOnly = false;
    _deliveryController = null;
    _deliveryError = "";
    _hostDomToken = null;
    _hostDomReady = false;
    for (const pending of _hostDomPending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error("Sessions Workbench DOM relay was disposed"));
    }
    _hostDomPending.clear();
    _snapshot = {
      connected: false,
      revision: null,
      groups: { connected: false, revision: null, items: [] },
      rows: [],
      error: "disposed",
    };
    _workflowNotices.clear();
  });
  loadData(vscode);
  postDelivery();
  _timer = setInterval(() => {
    if (!_panel || !_panel.visible) return;
    const state = _refreshState;
    if (!state) return;
    if (state.activeActions > 0) {
      if (state.readsInFlight === 0) state.refreshAfterAction = true;
      return;
    }
    loadData(vscode);
  }, REFRESH_MS);
  return _panel;
}

async function waitForHostDomReady(timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (_panel && _hostDomReady) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Sessions Workbench DOM relay did not become ready");
}

/** Token-gated, fixed-semantics relay for signed macOS real-host journeys. */
async function runSessionsWorkbenchHostDomCommand(request) {
  if (!_panel || !_hostDomToken) {
    throw new Error("Sessions Workbench DOM relay is unavailable");
  }
  await waitForHostDomReady();
  const requestId = require("node:crypto").randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      _hostDomPending.delete(requestId);
      reject(new Error("Sessions Workbench DOM relay timed out"));
    }, 15_000);
    timer.unref?.();
    _hostDomPending.set(requestId, { resolve, reject, timer });
    Promise.resolve(
      _panel.webview.postMessage({
        kind: "hostWorkbenchDomCommand",
        token: _hostDomToken,
        requestId,
        request,
      }),
    ).then(
      (posted) => {
        if (posted !== false) return;
        const pending = _hostDomPending.get(requestId);
        if (!pending) return;
        _hostDomPending.delete(requestId);
        clearTimeout(timer);
        reject(
          new Error("Sessions Workbench DOM relay message was not posted"),
        );
      },
      (error) => {
        const pending = _hostDomPending.get(requestId);
        if (!pending) return;
        _hostDomPending.delete(requestId);
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function isSessionsWorkbenchOpen() {
  return Boolean(_panel);
}

function nonce() {
  return require("crypto").randomBytes(16).toString("hex");
}

function renderPageHtml(hostDomToken = null) {
  const n = nonce();
  const relayToken = normalizeHostDomToken(hostDomToken);
  const csp = `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${n}';`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 14px; font-size: 13px; }
  h1 { font-size: 16px; margin: 0 0 10px; }
  .bar { display:flex; gap:8px; margin-bottom:12px; align-items:center; }
  .bar input, .bar select { flex:1; max-width:340px; background: var(--vscode-input-background); color: var(--vscode-input-foreground);
               border:1px solid var(--vscode-input-border, transparent); border-radius:4px; padding:5px 8px; }
  .group-bar { display:flex; flex-wrap:wrap; gap:6px; margin:-4px 0 12px; align-items:center; }
  .group-bar select { min-width:180px; background:var(--vscode-dropdown-background); color:var(--vscode-dropdown-foreground); }
  table { width:100%; border-collapse:collapse; }
  th, td { text-align:left; padding:4px 8px; border-bottom:1px solid var(--vscode-widget-border,#333); vertical-align:top; }
  th { opacity:.6; font-weight:500; font-size:11px; }
  .st { font-weight:600; } .st.running { color: var(--vscode-charts-blue,#3794ff); }
  .st.completed { color:#3fb950; } .st.failed, .st.lost, .st.errored, .st.invalid { color: var(--vscode-errorForeground,#f85149); }
  .st.stopped, .st.stale, .st.waiting_approval { color: var(--vscode-editorWarning-foreground, orange); }
  .badge { background: var(--vscode-editorWarning-foreground, orange); color:#1e1e1e; border-radius:8px;
           padding:1px 7px; font-size:10px; font-weight:600; }
  .badge.alt { background: var(--vscode-charts-blue,#3794ff); color:#fff; }
  .kind { opacity:.7; font-size:10px; text-transform:uppercase; letter-spacing:.05em; border:1px solid
          var(--vscode-widget-border,#555); border-radius:3px; padding:0 4px; }
  .muted { opacity:.55; }
  .details { margin-top:3px; font-size:11px; color:var(--vscode-descriptionForeground); }
  .warn { color: var(--vscode-editorWarning-foreground, orange); margin-bottom:6px; }
  #delivery { border:1px solid var(--vscode-widget-border,#555); border-radius:5px; padding:10px; margin:0 0 12px; }
  .delivery-head { display:flex; align-items:center; justify-content:space-between; gap:8px; }
  .delivery-controls, .delivery-actions { display:flex; flex-wrap:wrap; gap:4px; margin-top:6px; }
  .delivery-path { overflow-wrap:anywhere; margin:3px 0 7px; }
  .delivery-stages { display:flex; flex-wrap:wrap; gap:5px; margin:8px 0; }
  .delivery-stage { border:1px solid var(--vscode-widget-border,#555); border-radius:10px; padding:1px 7px; font-size:11px; }
  .delivery-stage.done { color:#3fb950; }
  .delivery-stage.current { color:var(--vscode-charts-blue,#3794ff); }
  .delivery-stage.blocked { color:var(--vscode-errorForeground,#f85149); }
  #delivery details { margin:7px 0; }
  #delivery ul { margin:4px 0; padding-left:22px; }
  #delivery code { overflow-wrap:anywhere; }
  button { background: var(--vscode-button-background); color: var(--vscode-button-foreground);
           border:none; padding:3px 10px; border-radius:4px; cursor:pointer; margin:0 4px 3px 0; }
  button:hover { background: var(--vscode-button-hoverBackground); }
  button:focus-visible, input:focus-visible, select:focus-visible { outline:2px solid var(--vscode-focusBorder,#007fd4); outline-offset:2px; }
  button.sec { background: var(--vscode-button-secondaryBackground, #3a3d41); color: var(--vscode-button-secondaryForeground, #ccc); }
  #info { min-height:16px; font-size:11px; opacity:.7; margin:6px 0; }
  .sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
</style>
</head>
<body>
  <h1>Sessions Workbench</h1>
  <div class="bar">
    <label class="sr-only" for="q">Filter sessions</label>
    <input id="q" aria-label="Filter sessions" placeholder="Filter by title / workspace / id" />
    <button id="refresh" class="sec" type="button">Refresh</button>
    <button id="focus" class="sec" type="button" aria-pressed="false">Focus View</button>
    <button id="workflow-recovery-plan" class="sec" type="button">Recovery dry-run</button>
  </div>
  <div class="group-bar" role="group" aria-label="Session groups">
    <label for="group-target">Group</label>
    <select id="group-target" aria-label="Session group target"><option value="ungrouped">Ungrouped</option></select>
    <button id="group-move" type="button">Move selected</button>
    <button id="group-create" class="sec" type="button">Create</button>
    <button id="group-rename" class="sec" type="button">Rename</button>
    <button id="group-delete" class="sec" type="button">Delete</button>
  </div>
  <div id="info" role="status" aria-live="polite" aria-atomic="true"></div>
  <section id="delivery" role="region" aria-label="Delivery flow">${renderDeliveryHtml(null)}</section>
  <div id="list" role="region" aria-label="Sessions" aria-busy="true"><p class="muted" role="status">Loading…</p></div>
<script nonce="${n}">
  const vscode = acquireVsCodeApi();
  const hostDomToken = ${JSON.stringify(relayToken)};
  let groupRevision = null;
  const selectedSessionIds = () => [...document.querySelectorAll('#list input[data-session-select]:checked')]
    .map((input)=>input.value).filter(Boolean).slice(0,256);
  const sendGroup = (groupAction) => vscode.postMessage({
    command:'group', groupAction,
    groupId:document.getElementById('group-target').value,
    groupRevision, ids:selectedSessionIds()
  });
  document.getElementById('refresh').addEventListener('click', ()=>{
    document.getElementById('list').setAttribute('aria-busy','true');
    vscode.postMessage({command:'refresh'});
  });
  document.getElementById('workflow-recovery-plan').addEventListener('click', ()=>{
    vscode.postMessage({command:'workflow-recovery-plan'});
  });
  document.getElementById('focus').addEventListener('click', (event)=>{
    const enabled=event.currentTarget.getAttribute('aria-pressed')!=='true';
    event.currentTarget.setAttribute('aria-pressed',String(enabled));
    vscode.postMessage({command:'focus',enabled});
  });
  document.getElementById('group-create').addEventListener('click',()=>sendGroup('create'));
  document.getElementById('group-rename').addEventListener('click',()=>sendGroup('rename'));
  document.getElementById('group-delete').addEventListener('click',()=>sendGroup('delete'));
  document.getElementById('group-move').addEventListener('click',()=>sendGroup('move'));
  document.getElementById('group-target').addEventListener('change',(event)=>{
    const grouped=event.target.value!=='ungrouped';
    document.getElementById('group-rename').disabled=!grouped || !groupRevision;
    document.getElementById('group-delete').disabled=!grouped || !groupRevision;
  });
  document.getElementById('q').addEventListener('input', (e)=>vscode.postMessage({command:'filter', query: e.target.value}));
  document.getElementById('list').addEventListener('click', (e)=>{
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const msg = { command:'action', act: b.getAttribute('data-act'), id: b.getAttribute('data-id'),
                  kind: b.getAttribute('data-kind'), sessionId: b.getAttribute('data-session'),
                  port: b.getAttribute('data-port'), revision: b.getAttribute('data-revision'),
                  itemRevision: b.getAttribute('data-item-revision') };
    if ((msg.act==='dispatch' || msg.act==='reply') && msg.kind==='background'){
      const label=msg.act==='reply' ? 'Reply to this waiting session' : 'Prompt to dispatch this finished session with';
      const t=prompt(label); if(!t) return; msg.text=t;
    }
    vscode.postMessage(msg);
  });
  document.getElementById('list').addEventListener('keydown',(event)=>{
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='a') {
      const boxes=[...document.querySelectorAll('#list input[data-session-select]')];
      if (boxes.length) { event.preventDefault(); boxes.forEach((box)=>{box.checked=true;}); }
    } else if (event.altKey && event.key.toLowerCase()==='m') {
      event.preventDefault(); document.getElementById('group-move').click();
    }
  });
  document.getElementById('delivery').addEventListener('click', (e)=>{
    const action = e.target.closest('button[data-delivery-action]');
    if (action) {
      vscode.postMessage({command:'delivery-request', action:action.getAttribute('data-delivery-action')});
      return;
    }
    const button = e.target.closest('button[data-delivery-command]');
    if (!button) return;
    const command = button.getAttribute('data-delivery-command');
    if (command==='select') vscode.postMessage({command:'delivery-select'});
    else if (command==='refresh') vscode.postMessage({command:'delivery-refresh'});
    else if (command==='settle') vscode.postMessage({command:'delivery-settle'});
  });
  window.addEventListener('message', (ev)=>{
    const m = ev.data || {};
    if (hostDomToken && m.kind==='hostWorkbenchDomCommand' && m.token===hostDomToken && typeof m.requestId==='string') {
      const request=m.request || {};
      try {
        let result;
        if (request.action==='snapshot') {
          const rows=[...document.querySelectorAll('#list tbody tr')];
          const background=rows.find((row)=>row.querySelector('[data-source-id="ui-workbench-background"]')) || null;
          const kinds=[...new Set(rows.map((row)=>row.querySelector('.kind')?.textContent?.trim()).filter(Boolean))];
          result={
            text:document.body?.innerText || '',
            rowCount:rows.length,
            kinds,
            backgroundState:background?.querySelector('.st')?.textContent?.trim() || null,
            dispatchEnabled:Boolean(background?.querySelector('button[data-act="dispatch"]')),
            replyEnabled:Boolean(background?.querySelector('button[data-act="reply"]')),
            artifactVisible:Boolean(background && (background.textContent || '').includes('workbench-result.md')),
            prVisible:Boolean(background && (background.textContent || '').includes('PR #88 merged')),
          };
        } else if (request.action==='click' && (request.target==='dispatch' || request.target==='reply')) {
          const button=document.querySelector('#list button[data-source-id="ui-workbench-background"][data-act="'+request.target+'"]');
          if (!button) throw new Error('requested workbench action is unavailable: '+request.target);
          const originalPrompt=window.prompt;
          window.prompt=()=>String(request.text || '');
          try { button.click(); } finally { window.prompt=originalPrompt; }
          result={clicked:request.target};
        } else if (request.action==='refresh') {
          document.getElementById('refresh').click();
          result={refreshed:true};
        } else {
          throw new Error('unsupported Sessions Workbench host DOM action');
        }
        vscode.postMessage({type:'hostWorkbenchDomResult',token:hostDomToken,requestId:m.requestId,result});
      } catch (error) {
        vscode.postMessage({type:'hostWorkbenchDomResult',token:hostDomToken,requestId:m.requestId,error:String(error && error.message || error)});
      }
      return;
    }
    if (m.type==='rows') {
      const list=document.getElementById('list');
      list.innerHTML=m.html;
      list.setAttribute('aria-busy','false');
      const focus=document.getElementById('focus');
      focus.setAttribute('aria-pressed',String(m.focusOnly===true));
      const groups=m.groups || {};
      groupRevision=groups.connected===true && typeof groups.revision==='string' ? groups.revision : null;
      const select=document.getElementById('group-target');
      const prior=select.value;
      select.replaceChildren();
      const ungrouped=document.createElement('option'); ungrouped.value='ungrouped'; ungrouped.textContent='Ungrouped'; select.appendChild(ungrouped);
      for (const group of Array.isArray(groups.items) ? groups.items : []) {
        const option=document.createElement('option'); option.value=group.id; option.textContent=group.name; select.appendChild(option);
      }
      if ([...select.options].some((option)=>option.value===prior)) select.value=prior;
      const grouped=select.value!=='ungrouped';
      document.getElementById('group-move').disabled=!groupRevision;
      document.getElementById('group-create').disabled=!groupRevision;
      document.getElementById('group-rename').disabled=!groupRevision || !grouped;
      document.getElementById('group-delete').disabled=!groupRevision || !grouped;
      document.getElementById('info').textContent=String(m.visible ?? 0)+' of '+String(m.total ?? 0)+' sessions'+(m.focusOnly ? ' in Focus View' : '');
    }
    else if (m.type==='loading') document.getElementById('list').setAttribute('aria-busy','true');
    else if (m.type==='delivery') document.getElementById('delivery').innerHTML = m.html;
    else if (m.type==='info') document.getElementById('info').textContent = m.text || '';
  });
  if (hostDomToken) vscode.postMessage({type:'hostWorkbenchDomReady',token:hostDomToken});
  vscode.postMessage({command:'ready'});
</script>
</body>
</html>`;
}

module.exports = {
  openSessionsWorkbench,
  isSessionsWorkbenchOpen,
  runSessionsWorkbenchHostDomCommand,
  renderPageHtml,
};
