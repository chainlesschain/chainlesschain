/**
 * Status bar indicator for the IDE bridge — a always-visible item in the
 * bottom-right showing running state + port + tool-call count, briefly flashing
 * the active tool on each call. Clicking runs `commandId` (the dashboard).
 */
function createStatusBar(vscode, commandId) {
  const item = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100,
  );
  item.command = commandId;
  let revertTimer = null;

  function render(state) {
    if (state && state.port > 0) {
      const n = state.toolCount || 0;
      item.text =
        `$(plug) IDE :${state.port}` + (n ? ` $(arrow-right)${n}` : "");
      item.tooltip = vscode.l10n.t(
        'ChainlessChain IDE bridge\n127.0.0.1:{0} (MCP server "ide")\n{1} tool calls · click to open the dashboard',
        String(state.port),
        String(n),
      );
    } else {
      item.text = "$(debug-disconnect) IDE off";
      item.tooltip = vscode.l10n.t(
        "ChainlessChain IDE bridge stopped · click to open the dashboard",
      );
    }
    item.show();
  }

  /** Briefly show the active tool, then revert to the steady state. */
  function flash(toolName, state) {
    item.text = `$(sync~spin) IDE ${toolName}`;
    item.show();
    if (revertTimer) clearTimeout(revertTimer);
    revertTimer = setTimeout(() => {
      revertTimer = null;
      render(state);
    }, 1200);
  }

  return { item, render, flash };
}

/**
 * Status-bar indicator for the chat's per-conversation approval mode — makes
 * auto-accept / bypass visible (they are otherwise invisible once set via
 * /auto · /bypass or Shift+Tab). The normal "default" mode shows a quiet shield;
 * bypass is highlighted with the warning background so the risky state can't be
 * missed. Sits just left of the bridge item.
 */
function createModeStatusBar(vscode, commandId) {
  const item = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    99,
  );
  if (commandId) item.command = commandId;
  const warnBg = vscode.ThemeColor
    ? new vscode.ThemeColor("statusBarItem.warningBackground")
    : undefined;

  function render(mode) {
    const state = mode && typeof mode === "object" ? mode : null;
    if (state && state.status !== "effective") {
      item.text =
        state.status === "failed"
          ? "$(error) approval mode failed"
          : "$(clock) approval mode unconfirmed";
      item.tooltip = `Requested: ${state.requested}\nLast confirmed: ${state.effective || "none"}\n${state.reason || "Waiting for the CLI to confirm its effective policy"}`;
      item.backgroundColor =
        state.status === "failed" || state.effective === "bypassPermissions"
          ? warnBg
          : undefined;
      item.show();
      return;
    }
    if (state) mode = state.effective;
    item.backgroundColor = mode === "bypassPermissions" ? warnBg : undefined;
    if (mode === "bypassPermissions") {
      item.text = "$(unlock) bypass approvals";
      item.tooltip = vscode.l10n.t(
        "ChainlessChain chat: skip all approvals (dangerous) · /normal to restore",
      );
    } else if (mode === "acceptEdits") {
      item.text = "$(check) auto-accept edits";
      item.tooltip = vscode.l10n.t(
        "ChainlessChain chat: auto-accept edits · /normal to restore",
      );
    } else if (mode === "plan") {
      item.text = `$(list-ordered) ${vscode.l10n.t("plan mode")}`;
      item.tooltip = vscode.l10n.t(
        "ChainlessChain chat: plan mode · write tools are blocked",
      );
    } else if (mode === "auto") {
      item.text = `$(check) ${vscode.l10n.t("automatic approvals")}`;
      item.tooltip = vscode.l10n.t(
        "ChainlessChain chat: the automatic approval policy evaluates tool requests",
      );
    } else if (mode === "dontAsk") {
      item.text = `$(shield) ${vscode.l10n.t("approvals without prompts")}`;
      item.tooltip = vscode.l10n.t(
        "ChainlessChain chat: requests that require approval are denied without prompting",
      );
    } else {
      item.text = "$(shield) approvals";
      item.tooltip = vscode.l10n.t(
        "ChainlessChain chat: normal approvals (confirm each step) · /auto · /bypass",
      );
    }
    if (state) {
      item.tooltip += `\n${vscode.l10n.t("Requested: {0}", state.requested)}\n${vscode.l10n.t("Effective: {0}", state.effective)}\n${vscode.l10n.t("Policy revision: {0}", state.policyRevision)}`;
    }
    item.show();
  }

  return { item, render };
}

module.exports = { createStatusBar, createModeStatusBar };
