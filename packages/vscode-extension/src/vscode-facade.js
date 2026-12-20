/**
 * Adapts the live VS Code API to the small `editor` facade that ide-tools.js
 * consumes. Isolating the `vscode` surface here keeps the tool logic testable
 * with a fake facade. This file only runs inside the extension host.
 */
const fs = require("fs");
const nodePath = require("path");
const {
  checkApplySafety,
  checkReviewPayload,
  MAX_REVIEW_FILE_BYTES,
  REASON_DISK_DRIFTED,
} = require("./diff-apply-guard");
const { buildIdeContextV2 } = require("./ide-context-v2");
const {
  DiagnosticsSnapshotScheduler,
  formatDiagnosticsSnapshotForContext,
} = require("./diagnostics-scheduler");

const SEVERITY = ["error", "warning", "information", "hint"];
const IDE_QUALITY_SCHEMA = "cc-ide-quality/v1";
const MAX_TEST_ITEMS = 500;
const MAX_TEST_MESSAGES = 8;
const MAX_COVERAGE_FILES = 500;
const MAX_BREAKPOINTS = 200;
const MAX_CONTEXT_SOURCE_BYTES = 64 * 1024;
const MAX_MEMORY_FILES = 20;

function readBoundedWorkspaceFile(root, file) {
  try {
    const realRoot = fs.realpathSync(root);
    const realFile = fs.realpathSync(file);
    const relative = nodePath.relative(realRoot, realFile);
    if (
      !relative ||
      relative.startsWith("..") ||
      nodePath.isAbsolute(relative)
    ) {
      return null;
    }
    const stat = fs.statSync(realFile);
    if (!stat.isFile()) return null;
    const handle = fs.openSync(realFile, "r");
    try {
      const buffer = Buffer.alloc(
        Math.min(MAX_CONTEXT_SOURCE_BYTES, Math.max(0, stat.size)),
      );
      const bytes = fs.readSync(handle, buffer, 0, buffer.length, 0);
      return {
        file: realFile,
        relative: relative.replace(/\\/g, "/"),
        content: buffer.subarray(0, bytes).toString("utf8"),
        truncated: stat.size > bytes,
      };
    } finally {
      fs.closeSync(handle);
    }
  } catch {
    return null;
  }
}

function workspaceMemoryFiles(root) {
  const requested = [
    "cc.md",
    "CLAUDE.md",
    "AGENTS.md",
    ".chainlesschain/rules.md",
  ];
  try {
    const rules = nodePath.join(root, ".claude", "rules");
    for (const entry of fs.readdirSync(rules, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        requested.push(nodePath.join(".claude", "rules", entry.name));
      }
    }
  } catch {
    // Optional path-scoped rules directory is absent or unreadable.
  }
  return requested
    .sort()
    .slice(0, MAX_MEMORY_FILES)
    .map((relative) =>
      readBoundedWorkspaceFile(root, nodePath.join(root, relative)),
    )
    .filter(Boolean);
}

function boundedText(value, limit = 2000) {
  if (value === null || value === undefined) return null;
  const text =
    typeof value === "string"
      ? value
      : typeof value?.value === "string"
        ? value.value
        : String(value);
  return text.slice(0, limit);
}

function isoTimestamp(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  try {
    return new Date(n).toISOString();
  } catch {
    return null;
  }
}

function testStateName(value) {
  const numberStates = [
    "unknown",
    "queued",
    "running",
    "passed",
    "failed",
    "skipped",
    "errored",
  ];
  if (Number.isInteger(Number(value))) {
    return numberStates[Number(value)] || "unknown";
  }
  const state = String(value || "").toLowerCase();
  return [
    "queued",
    "running",
    "passed",
    "failed",
    "skipped",
    "errored",
  ].includes(state)
    ? state
    : "unknown";
}

function rangeShape(range) {
  if (!range?.start) return null;
  return {
    start: {
      line: Number(range.start.line) || 0,
      character: Number(range.start.character) || 0,
    },
    end: {
      line: Number(range.end?.line ?? range.start.line) || 0,
      character: Number(range.end?.character ?? range.start.character) || 0,
    },
  };
}

function coverageCount(value) {
  if (!value || typeof value !== "object") return null;
  const covered = Number(value.covered);
  const total = Number(value.total);
  if (!Number.isFinite(covered) || !Number.isFinite(total)) return null;
  return {
    covered: Math.max(0, covered),
    total: Math.max(0, total),
    percent: total > 0 ? Math.round((covered / total) * 10000) / 100 : null,
  };
}

function uriText(uri) {
  if (!uri || typeof uri.toString !== "function") return null;
  const value = String(uri.toString());
  return value && value !== "[object Object]" ? value : null;
}

function readVscodeTestResults(vscode) {
  try {
    const results = vscode?.tests?.testResults;
    return Array.isArray(results) ? results : null;
  } catch {
    // `tests.testResults` is still guarded by VS Code's `testObserver`
    // proposal on stable hosts. Merely reading that property throws when a
    // Marketplace extension has not opted into proposed APIs, so feature
    // detection must fail closed instead of aborting extension activation.
    return null;
  }
}

function createVscodeEditorFacade(vscode, opts = {}) {
  const hostPlatform = opts.platform || process.platform;
  const now = typeof opts.now === "function" ? opts.now : () => Date.now();
  const hasTestResultObserver = readVscodeTestResults(vscode) !== null;
  // Optional provider for the App Preview controller (created lazily by the
  // preview.start command) — getPreviewState reads through it so the tool
  // reports "not running" before the first start instead of being absent.
  const getPreview =
    typeof opts.getPreview === "function" ? opts.getPreview : () => null;
  // Terminal-context capture (Claude-Code "terminal output in prompts" parity).
  // Feature-detected: shell-integration execution events are stable since VS
  // Code 1.93; on older hosts (engines is ^1.85) the buffer just stays empty.
  const { TerminalCapture } = require("./terminal-capture");
  const _terminalCapture = new TerminalCapture();
  const _terminalDisposables = [];
  const _diagnosticDisposables = [];
  const diagnosticsScheduler = new DiagnosticsSnapshotScheduler({
    ...(opts.diagnosticsScheduler || {}),
  });

  const diagnosticDocument = (uri) =>
    (vscode.workspace?.textDocuments || []).find(
      (document) => document?.uri?.toString?.() === uri?.toString?.(),
    ) || null;
  const diagnosticUpdate = (uri, initialDiagnostics) => {
    const document = diagnosticDocument(uri);
    return {
      uri: uriText(uri),
      file: uri?.fsPath || "",
      documentVersion:
        document && Number.isFinite(Number(document.version))
          ? Number(document.version)
          : null,
      isDirty: document ? Boolean(document.isDirty) : null,
      read: () => {
        if (initialDiagnostics !== undefined) return initialDiagnostics;
        return vscode.languages?.getDiagnostics?.(uri) || [];
      },
      normalize: (diagnostic, context) => ({
        file: context.file,
        documentUri: context.uri,
        documentVersion: context.documentVersion,
        isDirty: context.isDirty,
        severity:
          SEVERITY[diagnostic?.severity] ?? String(diagnostic?.severity),
        message: String(diagnostic?.message || "").slice(
          0,
          context.maxMessageChars,
        ),
        line: diagnostic?.range?.start?.line,
        character: diagnostic?.range?.start?.character,
        source: diagnostic?.source,
        code:
          diagnostic?.code && typeof diagnostic.code === "object"
            ? diagnostic.code.value
            : diagnostic?.code,
      }),
    };
  };
  const bootstrapDiagnostics = () => {
    if (typeof vscode.languages?.getDiagnostics !== "function") return;
    let entries = [];
    try {
      entries = vscode.languages.getDiagnostics() || [];
    } catch {
      return;
    }
    diagnosticsScheduler.schedule(
      entries.map(([uri, diagnostics]) =>
        diagnosticUpdate(uri, diagnostics || []),
      ),
      { replaceAll: true },
    );
  };
  bootstrapDiagnostics();
  if (typeof vscode.languages?.onDidChangeDiagnostics === "function") {
    _diagnosticDisposables.push(
      vscode.languages.onDidChangeDiagnostics((event) => {
        const uris = Array.isArray(event?.uris) ? event.uris : [];
        diagnosticsScheduler.schedule(uris.map((uri) => diagnosticUpdate(uri)));
      }),
    );
  }
  if (
    vscode.window.onDidStartTerminalShellExecution &&
    vscode.window.onDidEndTerminalShellExecution
  ) {
    const reading = new Map(); // execution -> { command, terminal, output }
    const MAX_READ = 16000; // hard read cap before TerminalCapture re-caps
    _terminalDisposables.push(
      vscode.window.onDidStartTerminalShellExecution(async (e) => {
        const exec = e?.execution;
        if (!exec || typeof exec.read !== "function") return;
        const entry = {
          command: exec.commandLine?.value || "",
          terminal: e.terminal?.name || "",
          output: "",
        };
        reading.set(exec, entry);
        try {
          for await (const chunk of exec.read()) {
            entry.output += chunk;
            if (entry.output.length > MAX_READ) {
              entry.output = entry.output.slice(-MAX_READ);
            }
          }
        } catch {
          /* best-effort: a terminal that won't stream just yields no output */
        }
      }),
    );
    _terminalDisposables.push(
      vscode.window.onDidEndTerminalShellExecution((e) => {
        const exec = e?.execution;
        const entry = reading.get(exec);
        reading.delete(exec);
        if (entry) {
          _terminalCapture.record({
            command: entry.command,
            exitCode: typeof e.exitCode === "number" ? e.exitCode : null,
            output: entry.output,
            terminal: entry.terminal,
            endedAt: Date.now(),
          });
        }
      }),
    );
    if (vscode.window.onDidCloseTerminal) {
      _terminalDisposables.push(
        vscode.window.onDidCloseTerminal((term) => {
          // A terminal killed WITHOUT an end event would otherwise leave its
          // in-flight reading entry (up to MAX_READ of buffered output) in the
          // Map for the extension's lifetime. Drop any entries for it.
          const name = term?.name || "";
          for (const [exec, entry] of reading) {
            if (entry.terminal === name) reading.delete(exec);
          }
        }),
      );
    }
  }

  // The diff reviews currently blocking openDiff/openMultiDiff, so a
  // keybinding-driven command (Accept / Reject) can settle one without
  // reaching for a notification button. A stack, not a single slot: two chat
  // tabs can each block on a review at once. Bound requests require their
  // own tab to be focused. Unbound reviews can use the most recent entry. The
  // `chainlesschainDiffActive` context key stays on while ANY review is open.
  const activeReviews = [];
  const removeReview = (review) => {
    const i = activeReviews.indexOf(review);
    if (i >= 0) activeReviews.splice(i, 1);
    setDiffContext(activeReviews.length > 0);
  };
  const pickReview = () => {
    if (activeReviews.length === 0) return null;
    try {
      const tab = vscode.window.tabGroups?.activeTabGroup?.activeTab;
      if (tab) {
        for (let i = activeReviews.length - 1; i >= 0; i--) {
          if (activeReviews[i].matchesTab?.(tab)) return activeReviews[i];
        }
      }
    } catch {
      /* An unbound review can still be selected on older hosts. */
    }
    const latest = activeReviews[activeReviews.length - 1];
    return latest.requiresFocusedTab ? null : latest;
  };
  const setDiffContext = (on) => {
    try {
      vscode.commands.executeCommand(
        "setContext",
        "chainlesschainDiffActive",
        !!on,
      );
    } catch {
      /* best-effort — a missing setContext just leaves the keybindings idle */
    }
  };

  const facade = {
    async getContextMetadata({ file, tool } = {}) {
      const documents = vscode.workspace.textDocuments || [];
      const activeDocument = vscode.window.activeTextEditor?.document || null;
      const notebookDocuments = vscode.workspace.notebookDocuments || [];
      const activeNotebook =
        vscode.window.activeNotebookEditor?.notebook || null;
      const document = file
        ? documents.find((doc) => doc?.uri?.fsPath === file) ||
          notebookDocuments.find((doc) => doc?.uri?.fsPath === file) ||
          null
        : tool === "getSelection" || tool === "getActiveFile"
          ? activeDocument
          : tool === "executeCode"
            ? activeNotebook
            : null;
      const uri =
        document?.uri ||
        (file && vscode.Uri && typeof vscode.Uri.file === "function"
          ? vscode.Uri.file(file)
          : null);
      return buildIdeContextV2({
        workspaceRoots: (vscode.workspace.workspaceFolders || [])
          .map((folder) => folder?.uri?.fsPath)
          .filter(Boolean),
        documentUri: uriText(uri),
        documentVersion:
          document && Number.isFinite(Number(document.version))
            ? Number(document.version)
            : null,
        isDirty: document ? Boolean(document.isDirty) : null,
        permissionSource:
          vscode.workspace.isTrusted === false
            ? "workspace-trust:restricted"
            : vscode.workspace.isTrusted === true
              ? "workspace-trust:trusted"
              : "workspace-trust:unknown",
        freshnessState: document ? "live-buffer" : "live-host",
        capturedAtMs: now(),
      });
    },

    async getSelection() {
      const ed = vscode.window.activeTextEditor;
      if (!ed) return null;
      const sel = ed.selection;
      return {
        file: ed.document.uri.fsPath,
        languageId: ed.document.languageId,
        selection: {
          start: { line: sel.start.line, character: sel.start.character },
          end: { line: sel.end.line, character: sel.end.character },
        },
        text: ed.document.getText(sel),
      };
    },

    async getActiveFile() {
      const ed = vscode.window.activeTextEditor;
      if (!ed) return null;
      const pos = ed.selection?.active || ed.selection?.start;
      return {
        file: ed.document.uri.fsPath,
        languageId: ed.document.languageId,
        isDirty: Boolean(ed.document.isDirty),
        cursor: pos ? { line: pos.line, character: pos.character } : null,
      };
    },

    async getDiagnostics({ path } = {}) {
      const snapshot = await diagnosticsScheduler.flushNow();
      return snapshot.diagnostics.filter(
        (diagnostic) => !path || diagnostic.file === path,
      );
    },

    /** Complete, immutable diagnostics state; never exposes an in-flight burst. */
    async getDiagnosticsSnapshot() {
      return diagnosticsScheduler.flushNow();
    },

    async getOpenEditors() {
      const active = vscode.window.activeTextEditor?.document?.uri?.fsPath;
      const seen = new Set();
      const out = [];
      const push = (uri, doc) => {
        const f = uri?.fsPath;
        if (!f || seen.has(f)) return;
        seen.add(f);
        out.push({
          file: f,
          documentUri: uriText(uri),
          documentVersion:
            doc && Number.isFinite(Number(doc.version))
              ? Number(doc.version)
              : null,
          active: f === active,
          languageId: doc ? doc.languageId : undefined,
          // Unsaved-buffer flag so the agent knows the on-disk copy is stale
          // before it reads the file (Claude-Code IDE exposes checkDocumentDirty
          // for the same reason). Always a boolean for older/fake hosts.
          isDirty: Boolean(doc && doc.isDirty),
        });
      };
      // Prefer ALL open tabs (including background ones, not just the split-
      // visible editors) — matches the JetBrains panel's getOpenFiles and
      // Claude-Code IDE. tabGroups landed in VS Code 1.67; older hosts fall back
      // to the visible editors. A tab only carries its uri, so look the document
      // up in workspace.textDocuments for languageId + dirty state.
      const groups = vscode.window.tabGroups?.all;
      if (Array.isArray(groups)) {
        const docByUri = new Map();
        for (const d of vscode.workspace.textDocuments || []) {
          docByUri.set(d.uri.toString(), d);
        }
        for (const group of groups) {
          for (const tab of group.tabs || []) {
            // Text tabs expose input.uri; diff / webview / image tabs do not.
            const uri = tab?.input?.uri;
            if (!uri) continue;
            push(uri, docByUri.get(uri.toString()));
          }
        }
      } else {
        for (const ed of vscode.window.visibleTextEditors || []) {
          push(ed.document.uri, ed.document);
        }
      }
      return out;
    },

    async openDiff({
      path,
      modifiedText,
      originalText,
      title,
      operation = "modify",
      targetPath = null,
      requireFreshBaseline = false,
    }) {
      const lifecycleOperation =
        operation === "delete" || operation === "rename";
      if (!["modify", "create", "delete", "rename"].includes(operation)) {
        return {
          outcome: "rejected",
          path,
          operation,
          reason: "unsupported diff operation",
        };
      }
      if (operation === "rename" && !targetPath) {
        return {
          outcome: "rejected",
          path,
          operation,
          reason: "rename target missing",
        };
      }
      // Binary guard: the whole diff pipeline is UTF-8 text — reviewing (and
      // on accept, rewriting) a binary file through it corrupts the bytes.
      // Short-circuit before any UI opens; nothing is written.
      const currentProbe =
        typeof originalText === "string" ? null : safeReadFileProbe(path);
      const reviewPayload = checkReviewPayload({
        modifiedText,
        originalText,
        currentBytes: currentProbe?.bytes,
        currentSizeBytes: currentProbe?.sizeBytes,
      });
      if (!reviewPayload.reviewable) {
        return {
          outcome: "rejected",
          path,
          operation,
          ...(targetPath ? { targetPath } : {}),
          reason: reviewPayload.reason,
          degradation: reviewPayload,
        };
      }
      const auditBaselineText =
        typeof originalText === "string"
          ? originalText
          : currentTextForDrift(vscode, path);
      const mayApplyReview = () =>
        requireFreshBaseline
          ? singleDiffBaselineIsCurrent(
              vscode,
              path,
              auditBaselineText,
              operation,
            )
          : confirmDriftOverwrite(vscode, path, originalText);
      const withAuditBaseline = (decision) => ({
        ...decision,
        operation,
        ...(targetPath ? { targetPath } : {}),
        _auditBaselineText: auditBaselineText,
      });
      const fileUri = vscode.Uri.file(path);
      const applyReviewedText = (text) =>
        applyTextToFile(
          vscode,
          fileUri,
          text,
          requireFreshBaseline
            ? { baseline: auditBaselineText, operation }
            : null,
        );
      let leftUri;
      if (typeof originalText === "string") {
        const leftDoc = await vscode.workspace.openTextDocument({
          content: originalText,
        });
        leftUri = leftDoc.uri;
      } else {
        leftUri = fileUri; // diff against the file on disk
      }
      // The right pane is a real (editable) document, so the user can tweak the
      // proposal before accepting — we read its final text back on accept.
      const rightDoc = await vscode.workspace.openTextDocument({
        content: modifiedText,
      });
      await vscode.commands.executeCommand(
        "vscode.diff",
        leftUri,
        rightDoc.uri,
        title || `Review: ${path}`,
        { preview: false },
      );

      // Phase 2: block the tool call until the user decides. Dismissing the
      // prompt (undefined) is treated as Reject — fail-safe, never auto-apply.
      // Closing the diff tab IS the decision for most reviewers — race the
      // buttons against a tab-close watcher so the agent unblocks immediately
      // instead of waiting for someone to also dismiss the lingering toast.
      const CLOSED = Symbol("diff-tab-closed");
      const choice = await new Promise((resolve) => {
        let settled = false;
        let sub = null;
        const settle = (v) => {
          if (settled) return;
          settled = true;
          removeReview(review); // a keybinding can no longer resolve this review
          try {
            sub?.dispose();
          } catch {
            /* best-effort */
          }
          resolve(v);
        };
        const rightKey = rightDoc.uri.toString();
        // Expose this review to the Accept/Reject keybinding commands.
        const review = {
          settle,
          accept: "Accept",
          reject: "Reject",
          requiresFocusedTab: requireFreshBaseline,
          matchesTab: (tab) => tab?.input?.modified?.toString() === rightKey,
        };
        activeReviews.push(review);
        setDiffContext(true);
        // tabGroups landed in VS Code 1.67 — older hosts just keep the
        // button-only behavior (undefined → reject stays the fail-safe).
        if (vscode.window.tabGroups?.onDidChangeTabs) {
          sub = vscode.window.tabGroups.onDidChangeTabs((e) => {
            for (const tab of e?.closed || []) {
              const modified = tab?.input?.modified;
              if (modified && modified.toString() === rightKey) {
                settle(CLOSED);
                return;
              }
            }
          });
        }
        vscode.window
          .showInformationMessage(
            diffReviewPrompt(operation, path, targetPath),
            { modal: false },
            "Accept",
            "Request changes…",
            ...(!lifecycleOperation ? ["Pick hunks…"] : []),
            "Reject",
          )
          .then(settle, () => settle(undefined));
      });
      if (choice === CLOSED) {
        // The reviewer closed the diff tab themselves — it is already gone.
        return withAuditBaseline({
          outcome: "rejected",
          path,
          closedDiff: true,
        });
      }
      // Close the (now-stale) diff tab once a BUTTON decision is fully handled.
      // Accept / Pick hunks / Request changes otherwise leave the tab open, so
      // diff tabs pile up across a multi-edit session (Claude-Code ships
      // closeAllDiffTabs for exactly this). The `finally` runs AFTER each path
      // has read rightDoc.getText(), so no in-pane user edit is lost to the close.
      const closeDiffTab = async () => {
        const groups = vscode.window.tabGroups;
        if (!groups?.all || typeof groups.close !== "function") return;
        const rightKey = rightDoc.uri.toString();
        try {
          for (const group of groups.all) {
            for (const tab of group.tabs || []) {
              const modified = tab?.input?.modified;
              if (modified && modified.toString() === rightKey) {
                await groups.close(tab);
                return;
              }
            }
          }
        } catch {
          /* best-effort — never block the decision on tab cleanup */
        }
      };
      try {
        if (choice === "Request changes…") {
          // Inline review (Claude-Code parity): the reviewer annotates the diff
          // with revision notes instead of accept/reject. Nothing is written —
          // the notes ride back to the agent so it revises and re-proposes.
          const comments = await collectReviewComments(vscode, rightDoc);
          if (!comments || comments.length === 0) {
            return withAuditBaseline({ outcome: "rejected", path }); // no actionable feedback
          }
          return withAuditBaseline({
            outcome: "changes-requested",
            path,
            comments,
            reviewedText: rightDoc.getText(),
          });
        }
        if (choice === "Accept") {
          const finalText = rightDoc.getText(); // includes any user edits
          // Optimistic-concurrency gate: the review was decided against
          // `originalText` — if the disk moved meanwhile, don't blind-write.
          if (!(await mayApplyReview())) {
            return withAuditBaseline({
              outcome: "rejected",
              path,
              reason: REASON_DISK_DRIFTED,
            });
          }
          try {
            if (operation === "delete") {
              deleteReviewedFile(path);
              return withAuditBaseline({ outcome: "accepted", path });
            }
            if (operation === "rename") {
              await renameReviewedFile(
                vscode,
                path,
                targetPath,
                finalText,
                auditBaselineText,
              );
              return withAuditBaseline({
                outcome: "accepted",
                path,
                targetPath,
                finalText,
              });
            }
            const saved = await applyReviewedText(finalText);
            return withAuditBaseline({
              outcome: "accepted",
              path,
              finalText: saved,
            });
          } catch (error) {
            return withAuditBaseline({
              outcome: "rejected",
              path,
              reason:
                error?.code === REASON_DISK_DRIFTED
                  ? REASON_DISK_DRIFTED
                  : `apply failed: ${String(error?.message || error).slice(0, 240)}`,
            });
          }
        }
        if (choice === "Pick hunks…") {
          // Hunk-level partial accept: diff the (possibly user-edited) right
          // pane against the original and let the reviewer pick blocks with a
          // native multi-select QuickPick. Unpicked blocks keep the original.
          const { computeHunks, applyHunks } = require("./diff-hunks");
          const baseline =
            typeof originalText === "string"
              ? originalText
              : safeReadFile(path);
          const hunks = computeHunks(baseline, rightDoc.getText());
          if (hunks.length === 0) {
            return withAuditBaseline({ outcome: "rejected", path }); // nothing to apply
          }
          const picks = await vscode.window.showQuickPick(
            hunks.map((h) => ({
              label: `Hunk ${h.index + 1}/${hunks.length} · ${h.header}`,
              description: h.preview,
              picked: true,
              hunk: h,
            })),
            {
              canPickMany: true,
              // Reviewers alt-tab to compare things mid-pick (or screenshot the
              // list) — focus loss must NOT silently cancel the review. Only an
              // explicit OK or Esc ends it. (Found live: a WeChat screenshot
              // killed the pick three demos in a row.)
              ignoreFocusOut: true,
              placeHolder: vscode.l10n.t(
                "Check the change blocks to apply (unchecked = keep the original); Esc to cancel = apply nothing",
              ),
            },
          );
          // Esc / empty selection → fail-safe: nothing is written.
          if (!picks || picks.length === 0) {
            return withAuditBaseline({ outcome: "rejected", path });
          }
          const finalText = applyHunks(
            baseline,
            hunks,
            picks.map((p) => p.hunk.index),
          );
          // Same drift gate as Accept: hunks were computed against the agent's
          // baseline, so a moved disk would be clobbered by this write too.
          if (!(await mayApplyReview())) {
            return withAuditBaseline({
              outcome: "rejected",
              path,
              reason: REASON_DISK_DRIFTED,
            });
          }
          try {
            const saved = await applyReviewedText(finalText);
            return withAuditBaseline({
              outcome: "accepted",
              path,
              finalText: saved,
              appliedHunks: picks.length,
              totalHunks: hunks.length,
              selectedHunks: picks.map((pick) => pick.hunk.index),
            });
          } catch (error) {
            return withAuditBaseline({
              outcome: "rejected",
              path,
              reason:
                error?.code === REASON_DISK_DRIFTED
                  ? REASON_DISK_DRIFTED
                  : `apply failed: ${String(error?.message || error).slice(0, 240)}`,
            });
          }
        }
        return withAuditBaseline({ outcome: "rejected", path });
      } finally {
        await closeDiffTab();
      }
    },

    // Keybinding-driven decisions for the diff review blocking openDiff (the
    // command glue in extension.js binds Cmd/Ctrl+Enter → accept, a key → reject,
    // both scoped to the `chainlesschainDiffActive` context). No-op when no
    // review is open. Returns whether a review was actually settled.
    acceptActiveDiff() {
      const review = pickReview();
      if (!review) return false;
      review.settle(review.accept);
      return true;
    },
    rejectActiveDiff() {
      const review = pickReview();
      if (!review) return false;
      review.settle(review.reject);
      return true;
    },

    // Batch review of a whole changeset (openMultiDiff): open VS Code's native
    // multi-file diff for several proposed changes at once, then BLOCK on a
    // decision (Accept all / Pick files… / Reject). Unlike openDiff the panes
    // are read-only — this is accept/reject of the proposal set, not in-place
    // editing — so on accept we write the proposed text for the chosen files.
    async openMultiDiff({ files, title }) {
      const {
        normalizeMultiDiffFiles,
        changesetSummary,
        fileLabel,
        selectWrites,
        planMultiDiffReview,
        normalizeFileMode,
      } = require("./multi-diff");
      const norm = normalizeMultiDiffFiles(files);
      // Binary guard (same as openDiff): a binary file must never round-trip
      // the UTF-8 text pipeline — drop it from the reviewable set up front.
      const reviewPlan = planMultiDiffReview(norm, {
        readCurrentBytes: safeReadFileProbe,
        supportsModeChange: hostPlatform !== "win32",
      });
      const skippedBinary = reviewPlan.skipped
        .filter((entry) => entry.kind === "binary")
        .map((entry) => entry.path);
      const skippedLarge = reviewPlan.skipped
        .filter(
          (entry) =>
            entry.kind === "large-file" || entry.kind === "changeset-limit",
        )
        .map((entry) => entry.path);
      const skippedUnsupported = reviewPlan.skipped
        .filter((entry) => entry.kind === "unsupported-operation")
        .map((entry) => entry.path);
      const changed = reviewPlan.reviewable;
      const withDegradation = (result) => {
        if (!reviewPlan.degraded) return result;
        return {
          ...result,
          degraded: true,
          degradation: {
            requested: norm.length,
            reviewable: changed.length,
            skipped: reviewPlan.skipped,
            limits: reviewPlan.limits,
          },
          ...(skippedBinary.length > 0 ? { skippedBinary } : {}),
          ...(skippedLarge.length > 0 ? { skippedLarge } : {}),
          ...(skippedUnsupported.length > 0 ? { skippedUnsupported } : {}),
        };
      };
      if (changed.length === 0) {
        return withDegradation({
          outcome: "rejected",
          reason: reviewPlan.skipped[0]?.reason || "no changes",
        });
      }
      // The left pane can be the live document when the caller omitted the
      // baseline. Freeze what it showed before waiting for the user's choice.
      const baselineByPath = new Map(
        changed.map((f) => [
          f.path,
          f.originalText ??
            (f.operation === "modify"
              ? currentTextForDrift(vscode, f.path)
              : null),
        ]),
      );
      // Write the chosen files, skipping any whose disk drifted from the
      // reviewed baseline and whose overwrite the user declined.
      const applyWritesGuarded = async (writes) => {
        const written = [];
        const skippedConflicts = [];
        const failedOperations = [];
        const appliedOperations = [];
        for (const w of writes) {
          const baseline = baselineByPath.get(w.path);
          try {
            // An overwrite confirms only the revision seen at the prompt.
            // Recheck both buffer and disk after openTextDocument resolves.
            const state =
              w.operation === "modify"
                ? captureReviewState(vscode, w.path)
                : null;
            const ok = await confirmDriftOverwrite(
              vscode,
              w.path,
              baseline,
              state,
            );
            if (!ok) {
              skippedConflicts.push(w.path);
              continue;
            }
            let writtenPath = w.path;
            const operation = multiDiffOperationRecord(w);
            if (w.operation === "delete") {
              deleteReviewedFile(w.path);
            } else if (w.operation === "rename") {
              await renameReviewedFile(
                vscode,
                w.path,
                w.targetPath,
                w.modifiedText,
                baseline,
              );
              writtenPath = w.targetPath;
            } else if (w.operation === "create") {
              createReviewedFile(w.path, w.modifiedText);
            } else if (w.operation === "mode-change") {
              assertLifecycleSource(w.path);
              fs.chmodSync(w.path, normalizeFileMode(w.newMode));
            } else {
              const saved = await applyTextToFile(
                vscode,
                vscode.Uri.file(w.path),
                w.modifiedText,
                { operation: w.operation, state },
              );
              if (saved !== w.modifiedText) operation.changedOnSave = true;
            }
            written.push(writtenPath);
            appliedOperations.push(operation);
          } catch (error) {
            failedOperations.push({
              ...multiDiffOperationRecord(w),
              reason: String(error?.message || error).slice(0, 240),
            });
          }
        }
        return {
          written,
          skippedConflicts,
          appliedOperations,
          failedOperations,
        };
      };
      // Shape a decision result: identical to the historical shape unless a
      // guard actually skipped something (then the extra keys ride along).
      const decisionResult = (
        written,
        skippedConflicts,
        appliedOperations,
        failedOperations,
        extra = {},
      ) => {
        const out = {
          outcome: "accepted",
          selected:
            written.length + skippedConflicts.length + failedOperations.length,
          applied: written.length,
          total: changed.length,
          appliedOperations,
          ...extra,
        };
        if (skippedConflicts.length > 0) {
          out.skippedConflicts = skippedConflicts;
        }
        if (failedOperations.length > 0) {
          out.failedOperations = failedOperations;
        }
        if (
          written.length === 0 &&
          (skippedConflicts.length > 0 || failedOperations.length > 0)
        ) {
          out.outcome = "rejected";
          out.reason =
            failedOperations.length > 0
              ? "changeset apply failed"
              : REASON_DISK_DRIFTED;
        } else if (written.length > 0 && failedOperations.length > 0) {
          out.outcome = "partial";
        }
        return withDegradation(out);
      };
      // Build the [resourceUri, leftUri, rightUri] list for vscode.changes.
      const resources = [];
      for (const f of changed) {
        const fileUri = vscode.Uri.file(f.path);
        let leftUri;
        if (typeof f.originalText === "string") {
          const leftDoc = await vscode.workspace.openTextDocument({
            content: f.originalText,
          });
          leftUri = leftDoc.uri;
        } else {
          leftUri = fileUri; // diff against the file on disk
        }
        const rightDoc = await vscode.workspace.openTextDocument({
          content: f.modifiedText,
        });
        resources.push([fileUri, leftUri, rightDoc.uri]);
      }
      try {
        await vscode.commands.executeCommand(
          "vscode.changes",
          title || `Review ${changed.length} changes`,
          resources,
        );
      } catch {
        // Multi-diff command unavailable (older host) — still prompt to decide.
      }
      // The multi-diff editor that just opened, captured by reference so closing
      // it can mean "reject" (parity with openDiff). Reference equality avoids
      // parsing the less-standard multi-diff tab input type.
      const multiTab =
        vscode.window.tabGroups?.activeTabGroup?.activeTab || null;
      const summary = changesetSummary(changed);
      const operationCounts = new Map();
      for (const f of changed) {
        operationCounts.set(
          f.operation,
          (operationCounts.get(f.operation) || 0) + 1,
        );
      }
      const operationSummary = [...operationCounts]
        .map(([operation, count]) => `${operation} ${count}`)
        .join(", ");
      const lifecycleFiles = summary.files.filter(
        (file) => file.operation !== "modify",
      );
      const lifecycleSummary =
        lifecycleFiles.length === 0
          ? ""
          : `; lifecycle: ${lifecycleFiles
              .slice(0, 6)
              .map(fileLabel)
              .join("; ")}${
              lifecycleFiles.length > 6
                ? `; +${lifecycleFiles.length - 6} more`
                : ""
            }`;
      // Block on the decision, also resolvable by the Accept/Reject keybindings
      // (same chainlesschainDiffActive handle as openDiff — keyboard Accept maps
      // to "Accept all", keyboard Reject to "Reject") or by closing the tab.
      const CLOSED = Symbol("multi-diff-closed");
      const choice = await new Promise((resolve) => {
        let settled = false;
        let sub = null;
        const settle = (v) => {
          if (settled) return;
          settled = true;
          removeReview(review);
          try {
            sub?.dispose();
          } catch {
            /* best-effort */
          }
          resolve(v);
        };
        const review = {
          settle,
          accept: "Accept all",
          reject: "Reject",
          matchesTab: (tab) => multiTab != null && tab === multiTab,
        };
        activeReviews.push(review);
        setDiffContext(true);
        // Closing the multi-diff tab is a reject — unblock the agent immediately
        // instead of waiting for the notification to also be dismissed.
        if (multiTab && vscode.window.tabGroups?.onDidChangeTabs) {
          sub = vscode.window.tabGroups.onDidChangeTabs((e) => {
            if ((e?.closed || []).includes(multiTab)) settle(CLOSED);
          });
        }
        vscode.window
          .showInformationMessage(
            `Apply ${summary.count} proposed change(s)? (+${summary.totalAdded} -${summary.totalRemoved}; ${operationSummary})${lifecycleSummary}${
              reviewPlan.skipped.length > 0
                ? `; ${reviewPlan.skipped.length} skipped by safety limits`
                : ""
            }`,
            { modal: false },
            "Accept all",
            "Pick files…",
            "Reject",
          )
          .then(settle, () => settle(undefined));
      });

      // Close the multi-diff editor after a button decision (parity with
      // openDiff's closeDiffTab) so a multi-edit session doesn't pile up review
      // tabs. CLOSED means the user already closed it.
      if (choice !== CLOSED && multiTab && vscode.window.tabGroups?.close) {
        try {
          await vscode.window.tabGroups.close(multiTab);
        } catch {
          /* best-effort — never block the decision on tab cleanup */
        }
      }

      if (choice === CLOSED) {
        return withDegradation({ outcome: "rejected", closedDiff: true });
      }
      if (choice === "Accept all") {
        const writes = selectWrites(changed, null);
        const result = await applyWritesGuarded(writes);
        return decisionResult(
          result.written,
          result.skippedConflicts,
          result.appliedOperations,
          result.failedOperations,
        );
      }
      if (choice === "Pick files…") {
        const picks = await vscode.window.showQuickPick(
          summary.files
            .filter((s) => !s.unchanged)
            .map((s) => ({ label: fileLabel(s), picked: true, path: s.path })),
          {
            canPickMany: true,
            ignoreFocusOut: true,
            placeHolder: vscode.l10n.t(
              "Check the files to apply (unchecked = keep as-is); Esc to cancel = apply nothing",
            ),
          },
        );
        if (!picks || picks.length === 0) {
          return withDegradation({ outcome: "rejected" });
        }
        const writes = selectWrites(
          changed,
          picks.map((p) => p.path),
        );
        const result = await applyWritesGuarded(writes);
        return decisionResult(
          result.written,
          result.skippedConflicts,
          result.appliedOperations,
          result.failedOperations,
          { files: result.written },
        );
      }
      return withDegradation({ outcome: "rejected" });
    },

    // Notebook code execution via the Jupyter extension's Kernel API
    // (https://github.com/microsoft/vscode-jupyter/wiki/Kernel-API). The API
    // may require one-time user consent for third-party extensions; every
    // failure mode surfaces as a clear error the agent can act on.
    async executeCode({ code, timeoutMs }) {
      const jupyter = vscode.extensions.getExtension("ms-toolsai.jupyter");
      if (!jupyter) {
        throw new Error(
          "Jupyter extension (ms-toolsai.jupyter) is not installed",
        );
      }
      const api = jupyter.isActive ? jupyter.exports : await jupyter.activate();
      const notebook = vscode.window.activeNotebookEditor?.notebook;
      if (!notebook) {
        throw new Error(
          "No active notebook — open a notebook and start its kernel first",
        );
      }
      if (typeof api?.kernels?.getKernel !== "function") {
        throw new Error(
          "This Jupyter extension version does not expose the Kernel API",
        );
      }
      const kernel = await api.kernels.getKernel(notebook.uri);
      if (!kernel) {
        throw new Error(
          "No running kernel for the active notebook (start it, and grant " +
            "kernel access to this extension if prompted)",
        );
      }
      const tokenSource = new vscode.CancellationTokenSource();
      const budget = timeoutMs > 0 ? timeoutMs : 120000;
      const timer = setTimeout(() => tokenSource.cancel(), budget);
      const outputs = [];
      const decoder = new TextDecoder();
      try {
        for await (const items of kernel.executeCode(code, tokenSource.token)) {
          for (const item of items) {
            // OutputItem = { mime, data: Uint8Array }. Inline text-ish mimes;
            // anything else (images, widgets) is reported by mime only.
            const mime = item.mime || "unknown";
            const textual =
              mime.startsWith("text/") ||
              mime.includes("stdout") ||
              mime.includes("stderr") ||
              mime.includes("error") ||
              mime === "application/json";
            outputs.push({
              mime,
              text: textual
                ? decoder.decode(item.data).slice(0, 10000)
                : `(${item.data?.length ?? 0} bytes)`,
            });
          }
        }
      } finally {
        clearTimeout(timer);
        tokenSource.dispose();
      }
      const cancelled = tokenSource.token.isCancellationRequested;
      return {
        success: !cancelled,
        cancelled,
        outputs,
        notebookUri: uriText(notebook.uri),
        notebookType: boundedText(notebook.notebookType, 96),
        _contextFile:
          typeof notebook.uri?.fsPath === "string" ? notebook.uri.fsPath : null,
      };
    },

    // VS Code Test API snapshots. The API is intentionally read-only here:
    // the agent can inspect recent verification without triggering tests or
    // duplicating a test runner in the extension host.
    ...(hasTestResultObserver
      ? {
          async getTestResults({ limit } = {}) {
            const testResults = readVscodeTestResults(vscode) || [];
            const maxRuns = Math.max(
              1,
              Math.min(20, Number.isFinite(Number(limit)) ? Number(limit) : 5),
            );
            const runs = [];
            const totals = {
              passed: 0,
              failed: 0,
              skipped: 0,
              errored: 0,
              running: 0,
              queued: 0,
              unknown: 0,
            };
            let remaining = MAX_TEST_ITEMS;
            for (const [runIndex, run] of testResults
              .slice(0, maxRuns)
              .entries()) {
              const items = [];
              const visit = (snapshot, parentId = null) => {
                if (!snapshot || remaining <= 0) return;
                const taskStates = Array.isArray(snapshot.taskStates)
                  ? snapshot.taskStates
                  : [];
                const latest = taskStates[taskStates.length - 1] || {};
                const state = testStateName(latest.state);
                const messages = (
                  Array.isArray(latest.messages) ? latest.messages : []
                )
                  .slice(0, MAX_TEST_MESSAGES)
                  .map((message) => boundedText(message?.message ?? message))
                  .filter(Boolean);
                const uri = snapshot.uri || snapshot.item?.uri;
                const range = snapshot.range || snapshot.item?.range;
                const id = boundedText(
                  snapshot.id || snapshot.item?.id || `item-${items.length}`,
                  256,
                );
                items.push({
                  id,
                  parentId,
                  label: boundedText(
                    snapshot.label ||
                      snapshot.item?.label ||
                      snapshot.item?.id ||
                      id,
                    512,
                  ),
                  state,
                  durationMs: Number.isFinite(Number(latest.duration))
                    ? Math.max(0, Number(latest.duration))
                    : null,
                  uri: uriText(uri),
                  range: rangeShape(range),
                  messages,
                });
                totals[state] = (totals[state] || 0) + 1;
                remaining--;
                const children = snapshot.children;
                if (
                  children &&
                  typeof children[Symbol.iterator] === "function"
                ) {
                  for (const child of children) visit(child, id);
                }
              };
              const roots = Array.isArray(run?.results) ? run.results : [];
              for (const root of roots) visit(root);
              runs.push({
                id: boundedText(run?.id || `run-${runIndex}`, 256),
                name: boundedText(run?.name || `Test run ${runIndex + 1}`, 512),
                completedAt: isoTimestamp(run?.completedAt),
                items,
                truncated: remaining <= 0,
              });
              if (remaining <= 0) break;
            }
            return {
              schema: IDE_QUALITY_SCHEMA,
              kind: "test-results",
              available: true,
              source: "vscode-test-api",
              runs,
              summary: totals,
              truncated: remaining <= 0,
            };
          },

          async getCoverage({ path } = {}) {
            const testResults = readVscodeTestResults(vscode) || [];
            // VS Code versions expose coverage on the TestRunResult
            // incrementally. Feature-detect all known public/additive shapes
            // and return an explicit unavailable reason when no provider has
            // published coverage instead of inventing zero coverage.
            let coverage = null;
            let completedAt = null;
            for (const run of testResults) {
              const candidate = run?.coverage || run?.fileCoverage;
              if (
                Array.isArray(candidate) ||
                (candidate && typeof candidate[Symbol.iterator] === "function")
              ) {
                coverage = [...candidate];
                completedAt = isoTimestamp(run?.completedAt);
                break;
              }
            }
            if (!coverage) {
              return {
                schema: IDE_QUALITY_SCHEMA,
                kind: "coverage",
                available: false,
                source: "vscode-test-api",
                reason: "no-published-coverage",
                files: [],
              };
            }
            const files = [];
            for (const entry of coverage) {
              if (files.length >= MAX_COVERAGE_FILES) break;
              const uri = entry?.uri || entry?.file?.uri;
              const filePath = uri?.fsPath || null;
              if (path && filePath !== path) continue;
              files.push({
                uri: uriText(uri),
                statements: coverageCount(
                  entry?.statementCoverage || entry?.statements,
                ),
                branches: coverageCount(
                  entry?.branchCoverage || entry?.branches,
                ),
                functions: coverageCount(
                  entry?.declarationCoverage ||
                    entry?.functionCoverage ||
                    entry?.functions,
                ),
              });
            }
            return {
              schema: IDE_QUALITY_SCHEMA,
              kind: "coverage",
              available: true,
              source: "vscode-test-api",
              completedAt,
              files,
              truncated: coverage.length > MAX_COVERAGE_FILES,
            };
          },
        }
      : {}),

    ...(vscode.debug
      ? {
          async getDebugState() {
            const active = vscode.debug.activeDebugSession || null;
            const configuration = active?.configuration || {};
            const safeConfiguration = {};
            for (const key of ["type", "request", "name", "noDebug"]) {
              const value = configuration[key];
              if (
                typeof value === "string" ||
                typeof value === "boolean" ||
                typeof value === "number"
              ) {
                safeConfiguration[key] =
                  typeof value === "string" ? boundedText(value, 256) : value;
              }
            }
            const breakpoints = [];
            for (const breakpoint of (vscode.debug.breakpoints || []).slice(
              0,
              MAX_BREAKPOINTS,
            )) {
              const location = breakpoint.location;
              const uri = location?.uri;
              const range = location?.range;
              const record = {
                kind: location
                  ? "source"
                  : breakpoint.functionName
                    ? "function"
                    : "other",
                enabled: breakpoint.enabled !== false,
              };
              if (uri) record.uri = uriText(uri);
              if (range) record.range = rangeShape(range);
              if (breakpoint.functionName) {
                record.functionName = boundedText(breakpoint.functionName, 256);
              }
              breakpoints.push(record);
            }
            return {
              schema: IDE_QUALITY_SCHEMA,
              kind: "debug-state",
              available: true,
              source: "vscode-debug-api",
              session: active
                ? {
                    id: boundedText(active.id, 256),
                    name: boundedText(active.name, 256),
                    type: boundedText(active.type, 96),
                    workspaceFolderUri: uriText(active.workspaceFolder?.uri),
                    configuration: safeConfiguration,
                    state: "active",
                  }
                : null,
              breakpoints,
              truncated:
                (vscode.debug.breakpoints || []).length > MAX_BREAKPOINTS,
            };
          },
        }
      : {}),

    // Recent terminal commands + their output (shell integration). Lets the
    // agent see what you just ran and how it failed — Claude-Code parity for
    // "include terminal output in prompts". Empty on hosts without shell
    // integration (older VS Code) or before any command has run.
    async getTerminalOutput({ limit } = {}) {
      const n = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 3;
      return { terminals: _terminalCapture.recent(n) };
    },

    // App Preview state (server-side): whether the dev server runs, its URL,
    // the npm script and the recent server output tail — the agent reads
    // build/runtime errors and the preview URL from here. Page-side state
    // (DOM/console/network/screenshot) needs a real browser connector and is
    // intentionally NOT faked here.
    async getPreviewState() {
      const controller = getPreview();
      if (controller && typeof controller.state === "function") {
        return controller.state();
      }
      return {
        running: false,
        url: null,
        script: null,
        exitCode: null,
        output: "",
      };
    },

    /**
     * Gather the host-owned sources consumed by cc-context-center/v1. Each
     * source is independently best-effort; the deterministic projection owns
     * the global token budget and content trimming.
     */
    async getContextCandidates() {
      const capturedAt = new Date(now()).toISOString();
      const candidates = [];
      const add = (
        kind,
        label,
        source,
        identity,
        content,
        { range = null, state = "live-host", autoReason = "" } = {},
      ) => {
        candidates.push({
          kind,
          label,
          source,
          identity,
          content: String(content || ""),
          range,
          freshness: { state, capturedAt },
          autoReason,
          refreshable: true,
        });
      };
      const safe = async (reader) => {
        try {
          return await reader();
        } catch {
          return null;
        }
      };

      const selection = await safe(() => facade.getSelection());
      if (selection?.text) {
        add(
          "selection",
          "Editor selection",
          "vscode.selection",
          `${selection.file || ""}:${JSON.stringify(selection.selection || null)}`,
          selection.text,
          {
            range: selection.selection || null,
            state: "live-buffer",
            autoReason: "explicit editor selection",
          },
        );
      }

      const active = await safe(() => facade.getActiveFile());
      if (active?.file) {
        add(
          "active-file",
          "Active file",
          "vscode.active-editor",
          active.file,
          [
            active.file,
            active.languageId ? `language=${active.languageId}` : "",
            `dirty=${Boolean(active.isDirty)}`,
            active.cursor ? `cursor=${JSON.stringify(active.cursor)}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
          {
            range: active.cursor ? { cursor: active.cursor } : null,
            state: "live-buffer",
            autoReason: "active editor",
          },
        );
      }

      const editors = await safe(() => facade.getOpenEditors());
      if (Array.isArray(editors) && editors.length) {
        add(
          "open-tabs",
          "Open tabs",
          "vscode.tab-groups",
          "workspace-open-tabs",
          editors
            .map(
              (editor) =>
                `${editor.active ? "* " : ""}${editor.file || editor.documentUri || "unknown"}${editor.isDirty ? " [dirty]" : ""}`,
            )
            .join("\n"),
          { autoReason: "open editor inventory" },
        );
      }

      const diagnosticsSnapshot = await safe(() =>
        facade.getDiagnosticsSnapshot(),
      );
      if (
        diagnosticsSnapshot?.stable === true &&
        diagnosticsSnapshot.summary?.total > 0
      ) {
        const diagnosticsContent =
          formatDiagnosticsSnapshotForContext(diagnosticsSnapshot);
        if (diagnosticsContent) {
          add(
            "diagnostics",
            "Diagnostics",
            "vscode.languages.onDidChangeDiagnostics",
            "workspace-diagnostics",
            diagnosticsContent,
            {
              state: "stable-snapshot",
              autoReason: "stable diagnostics snapshot is available",
            },
          );
        }
      }

      const terminal = await safe(() => facade.getTerminalOutput({ limit: 3 }));
      if (Array.isArray(terminal?.terminals) && terminal.terminals.length) {
        add(
          "terminal-selection",
          "Recent terminal output",
          "vscode.shell-integration",
          "recent-terminals",
          terminal.terminals
            .map(
              (item) =>
                `${item.terminal || "terminal"}${item.command ? ` $ ${item.command}` : ""}\n${item.output || ""}`,
            )
            .join("\n\n"),
          { autoReason: "recent integrated-terminal evidence" },
        );
      }

      if (typeof facade.getTestResults === "function") {
        const tests = await safe(() => facade.getTestResults({ limit: 5 }));
        if (tests?.available || tests?.runs?.length) {
          add(
            "test-debug",
            "Recent test results",
            tests.source || "vscode-test-api",
            "recent-tests",
            JSON.stringify(tests),
            { autoReason: "recent IDE test evidence" },
          );
        }
      }

      if (typeof facade.getDebugState === "function") {
        const debug = await safe(() => facade.getDebugState());
        if (debug?.session || debug?.breakpoints?.length) {
          add(
            "test-debug",
            "Debugger state",
            debug.source || "vscode-debug-api",
            "debug-state",
            JSON.stringify(debug),
            { autoReason: "active debugger or breakpoint evidence" },
          );
        }
      }

      const preview = await safe(() => facade.getPreviewState());
      if (preview?.running || preview?.url || preview?.output) {
        add(
          "preview-evidence",
          "Preview evidence",
          "vscode-app-preview",
          "app-preview",
          JSON.stringify(preview),
          { autoReason: "active preview or recent preview output" },
        );
      }

      const gitRepositories = await safe(async () => {
        const extension = vscode.extensions?.getExtension?.("vscode.git");
        if (!extension) return [];
        const exports = extension.isActive
          ? extension.exports
          : await extension.activate();
        const api = exports?.getAPI?.(1);
        return Array.isArray(api?.repositories) ? api.repositories : [];
      });
      for (const repository of (gitRepositories || [])
        .slice(0, 8)
        .sort((a, b) =>
          String(a?.rootUri?.fsPath || "").localeCompare(
            String(b?.rootUri?.fsPath || ""),
          ),
        )) {
        const root = repository?.rootUri?.fsPath;
        const patch = await safe(() => repository.diffWithHEAD());
        const untracked = (repository?.state?.untrackedChanges || [])
          .slice(0, 50)
          .map((change) => change?.uri?.fsPath || change?.uri?.path)
          .filter(Boolean);
        const content = [
          boundedText(patch, MAX_CONTEXT_SOURCE_BYTES),
          untracked.length ? `Untracked files:\n${untracked.join("\n")}` : "",
        ]
          .filter(Boolean)
          .join("\n\n");
        if (root && content) {
          add(
            "git-diff",
            `Git diff: ${nodePath.basename(root)}`,
            "vscode.git",
            root,
            content,
            {
              state: "live-vcs",
              autoReason: "uncommitted version-control changes",
            },
          );
        }
      }

      for (const folder of vscode.workspace.workspaceFolders || []) {
        const root = folder?.uri?.fsPath;
        if (!root) continue;
        for (const memory of workspaceMemoryFiles(root)) {
          add(
            "memory",
            `Project memory: ${memory.relative}`,
            "project-memory",
            memory.file,
            memory.content + (memory.truncated ? "\n…(file truncated)" : ""),
            {
              state: "disk",
              autoReason: "project instructions loaded by the agent",
            },
          );
        }
      }
      const externalCandidates = await safe(() =>
        opts.getExternalContextCandidates?.(),
      );
      if (Array.isArray(externalCandidates)) {
        candidates.push(...externalCandidates.slice(0, 20));
      }
      return candidates;
    },

    async getContextCenterPreferences() {
      if (typeof opts.getContextCenterPreferences !== "function") return {};
      const value = await opts.getContextCenterPreferences();
      return value && typeof value === "object" ? value : {};
    },

    // Semantic navigation capability (gap #7): raw language-server queries
    // via VS Code's built-in `vscode.execute…Provider` commands. This is a
    // thin adapter — all validation / shaping / caps live in the pure
    // semantic-tools.js module, which receives this object injected. Every
    // position here is 0-based (the VS Code convention); semantic-tools owns
    // the 1-based↔0-based conversion for tool callers.
    lsp: {
      async hover({ path, line, character }) {
        const doc = await vscode.workspace.openTextDocument(
          vscode.Uri.file(path),
        );
        return vscode.commands.executeCommand(
          "vscode.executeHoverProvider",
          doc.uri,
          new vscode.Position(line, character),
        );
      },
      async definition({ path, line, character }) {
        const doc = await vscode.workspace.openTextDocument(
          vscode.Uri.file(path),
        );
        return vscode.commands.executeCommand(
          "vscode.executeDefinitionProvider",
          doc.uri,
          new vscode.Position(line, character),
        );
      },
      async references({ path, line, character }) {
        const doc = await vscode.workspace.openTextDocument(
          vscode.Uri.file(path),
        );
        return vscode.commands.executeCommand(
          "vscode.executeReferenceProvider",
          doc.uri,
          new vscode.Position(line, character),
        );
      },
      async prepareCallHierarchy({ path, line, character }) {
        const doc = await vscode.workspace.openTextDocument(
          vscode.Uri.file(path),
        );
        return vscode.commands.executeCommand(
          "vscode.prepareCallHierarchy",
          doc.uri,
          new vscode.Position(line, character),
        );
      },
      // The hierarchy item must be the very instance prepareCallHierarchy
      // returned (VS Code resolves the provider through it), so these take
      // the item, not a path/position.
      async incomingCalls(item) {
        return vscode.commands.executeCommand(
          "vscode.provideIncomingCalls",
          item,
        );
      },
      async outgoingCalls(item) {
        return vscode.commands.executeCommand(
          "vscode.provideOutgoingCalls",
          item,
        );
      },
      async documentSymbols({ path }) {
        const doc = await vscode.workspace.openTextDocument(
          vscode.Uri.file(path),
        );
        return vscode.commands.executeCommand(
          "vscode.executeDocumentSymbolProvider",
          doc.uri,
        );
      },
      async workspaceRoots() {
        return (vscode.workspace.workspaceFolders || []).map((f) => ({
          name: f.name,
          path: f.uri.fsPath,
        }));
      },
      async openEditorLanguages() {
        return (vscode.workspace.textDocuments || [])
          .filter((d) => d?.uri?.scheme === "file")
          .map((d) => ({ file: d.uri.fsPath, languageId: d.languageId }));
      },
      async listFiles({ max } = {}) {
        const cap = Number.isFinite(max) && max > 0 ? Math.floor(max) : 5000;
        const uris = await vscode.workspace.findFiles(
          "**/*",
          "**/{node_modules,.git,dist,out,build,.vscode-test}/**",
          cap,
        );
        return (uris || []).map((u) => u.fsPath);
      },
    },

    /** Dispose the shell-integration subscriptions (called on deactivate). */
    disposeTerminalCapture() {
      for (const d of _terminalDisposables) {
        try {
          d.dispose?.();
        } catch {
          /* best-effort */
        }
      }
      _terminalDisposables.length = 0;
      for (const disposable of _diagnosticDisposables) {
        try {
          disposable?.dispose?.();
        } catch {
          /* best-effort */
        }
      }
      _diagnosticDisposables.length = 0;
      diagnosticsScheduler.dispose();
    },
  };
  return facade;
}

/**
 * Collect line-anchored review comments for a "Request changes…" verdict.
 * Each note is anchored to the reviewer's current selection in the modified
 * (right) pane when available, so the agent learns WHICH lines to revise. An
 * empty input ends the review. Bounded loop so a stuck reviewer can't spin.
 * Returns `[{ line?, endLine?, lineText?, note }]` with 0-based editor lines.
 */
async function collectReviewComments(vscode, rightDoc) {
  const comments = [];
  const rightKey = rightDoc.uri.toString();
  for (let i = 0; i < 50; i++) {
    // Best-effort anchor: the visible right-pane editor's current selection.
    let anchor = {};
    try {
      const ed = (vscode.window.visibleTextEditors || []).find(
        (e) => e?.document?.uri?.toString() === rightKey,
      );
      if (ed && ed.selection) {
        const s = ed.selection;
        anchor = {
          line: s.start.line,
          endLine: s.end.line,
          lineText: ed.document.lineAt(s.start.line).text,
        };
      }
    } catch {
      /* anchor is optional — a general comment is still useful */
    }
    const where = Number.isInteger(anchor.line)
      ? anchor.endLine != null && anchor.endLine !== anchor.line
        ? vscode.l10n.t(
            "lines {0}-{1}",
            String(anchor.line + 1),
            String(anchor.endLine + 1),
          )
        : vscode.l10n.t("line {0}", String(anchor.line + 1))
      : vscode.l10n.t("whole file");
    const note = await vscode.window.showInputBox({
      prompt: vscode.l10n.t(
        "Review comment #{0} (anchored to {1}; blank to finish the review)",
        String(comments.length + 1),
        where,
      ),
      placeHolder: vscode.l10n.t(
        "Describe how you want the agent to change this edit…",
      ),
      // Reviewers alt-tab to inspect the diff while typing — focus loss must
      // not silently end the review (same lesson as the hunk-pick QuickPick).
      ignoreFocusOut: true,
    });
    if (!note || !note.trim()) break;
    comments.push({ ...anchor, note: note.trim() });
  }
  return comments;
}

function diffReviewPrompt(operation, path, targetPath) {
  if (operation === "delete") return `Delete ${path}?`;
  if (operation === "rename") return `Rename ${path} to ${targetPath}?`;
  if (operation === "create") return `Create ${path}?`;
  return `Apply proposed changes to ${path}?`;
}

function assertLifecycleSource(path) {
  const stat = fs.lstatSync(path);
  if (!stat.isFile()) {
    throw new Error(`Diff lifecycle operations only support files: ${path}`);
  }
}

function deleteReviewedFile(path) {
  assertLifecycleSource(path);
  fs.unlinkSync(path);
}

function createReviewedFile(path, text) {
  const parent = nodePath.dirname(path);
  if (!fs.existsSync(parent) || !fs.lstatSync(parent).isDirectory()) {
    throw new Error(`Create target directory not found: ${parent}`);
  }
  fs.writeFileSync(path, text, { encoding: "utf8", flag: "wx" });
}

async function renameReviewedFile(
  vscode,
  sourcePath,
  targetPath,
  finalText,
  baselineText,
) {
  assertLifecycleSource(sourcePath);
  if (fs.existsSync(targetPath)) {
    throw new Error(`Rename target already exists: ${targetPath}`);
  }
  const targetParent = nodePath.dirname(targetPath);
  if (
    !fs.existsSync(targetParent) ||
    !fs.lstatSync(targetParent).isDirectory()
  ) {
    throw new Error(`Rename target directory not found: ${targetParent}`);
  }
  moveFileNoOverwrite(sourcePath, targetPath);
  if (finalText === baselineText) return;
  try {
    await applyTextToFile(vscode, vscode.Uri.file(targetPath), finalText);
  } catch (error) {
    try {
      if (!fs.existsSync(sourcePath) && fs.existsSync(targetPath)) {
        moveFileNoOverwrite(targetPath, sourcePath);
      }
    } catch {
      /* best-effort rollback; preserve the original apply error */
    }
    throw error;
  }
}

function moveFileNoOverwrite(sourcePath, targetPath) {
  let targetLinked = false;
  try {
    fs.linkSync(sourcePath, targetPath);
    targetLinked = true;
    fs.unlinkSync(sourcePath);
    return;
  } catch (error) {
    if (targetLinked) {
      try {
        fs.unlinkSync(targetPath);
      } catch {
        /* best-effort rollback; preserve the original unlink failure */
      }
      throw error;
    }
    if (!["EXDEV", "EPERM", "EACCES", "ENOTSUP"].includes(error?.code)) {
      throw error;
    }
  }
  fs.copyFileSync(sourcePath, targetPath, fs.constants.COPYFILE_EXCL);
  try {
    fs.unlinkSync(sourcePath);
  } catch (error) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      /* best-effort rollback; preserve the original unlink failure */
    }
    throw error;
  }
}

function multiDiffOperationRecord(change) {
  return {
    path: change.path,
    operation: change.operation,
    ...(change.targetPath ? { targetPath: change.targetPath } : {}),
    ...(change.oldMode != null ? { oldMode: change.oldMode } : {}),
    ...(change.newMode != null ? { newMode: change.newMode } : {}),
  };
}

/** Best-effort disk read for the hunk baseline (new files → empty). */
function safeReadFile(path) {
  try {
    return fs.readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

/** Like safeReadFile but distinguishes "missing/unreadable" (null) from "". */
function safeReadFileOrNull(path) {
  try {
    return fs.readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

/**
 * Read only a small binary probe while preserving the full on-disk byte size.
 * Capacity rejection therefore happens without materializing a huge file.
 */
function safeReadFileProbe(path) {
  let fd = null;
  try {
    const stat = fs.statSync(path);
    if (!stat.isFile()) return null;
    const length = Math.min(stat.size, 8192, MAX_REVIEW_FILE_BYTES);
    const bytes = Buffer.alloc(length);
    if (length > 0) {
      fd = fs.openSync(path, "r");
      const read = fs.readSync(fd, bytes, 0, length, 0);
      return { bytes: bytes.subarray(0, read), sizeBytes: stat.size };
    }
    return { bytes, sizeBytes: stat.size };
  } catch {
    return null;
  } finally {
    if (fd != null) {
      try {
        fs.closeSync(fd);
      } catch {
        /* best-effort */
      }
    }
  }
}

/**
 * The file's current content for the drift gate — the LIVE editor buffer when
 * the file is open (so unsaved edits count), else the on-disk text. Reading
 * only disk (the old behavior) missed a whole failure class: a file open in
 * another tab with unsaved edits leaves the disk untouched, so the gate saw no
 * drift and the accept blind-wrote the buffer, silently destroying those edits
 * (applyTextToFile replaces the whole document). The JetBrains twin already
 * reads the in-memory Document; this brings VS Code to parity. null = the file
 * is neither open nor readable → nothing to clobber.
 */
function getOpenFileDocument(vscode, path) {
  try {
    const docs = (vscode.workspace && vscode.workspace.textDocuments) || [];
    for (const d of docs) {
      const uri = d && d.uri;
      if (
        uri?.scheme === "file" &&
        nodePath.relative(uri.fsPath, path) === ""
      ) {
        return d;
      }
    }
  } catch {
    /* no open-document API / read failed — fall back to disk */
  }
  return null;
}

function currentTextForDrift(vscode, path) {
  return (
    getOpenFileDocument(vscode, path)?.getText() ?? safeReadFileOrNull(path)
  );
}

function singleDiffBaselineIsCurrent(vscode, path, baseline, operation) {
  const document = getOpenFileDocument(vscode, path);
  try {
    const stat = fs.statSync(path);
    if (
      operation === "create" ||
      !stat.isFile() ||
      typeof baseline !== "string" ||
      stat.size > MAX_REVIEW_FILE_BYTES
    )
      return false;
    return (
      (!document ||
        document.isDirty === false ||
        document.getText() === baseline) &&
      safeReadFileOrNull(path) === baseline
    );
  } catch (error) {
    return operation === "create" && error.code === "ENOENT" && !document;
  }
}

/**
 * Optimistic-concurrency gate for a diff apply: the reviewer decided against
 * `baselineText` (openDiff's originalText), so if the file changed during the
 * review — saved to disk OR edited in an open editor buffer — a blind
 * whole-file write would destroy those concurrent edits. Drift → explicit
 * modal confirm, and dismissing it (Esc) cancels — fail-safe, never
 * auto-overwrite. Returns true when the write may proceed.
 *
 * Byte-identical legacy path: no baseline (older callers diff against the
 * live file) or a missing/unreadable file that isn't open (nothing to
 * clobber) → true, and no prompt is ever shown.
 */
async function confirmDriftOverwrite(vscode, path, baselineText, state = null) {
  if (typeof baselineText !== "string") return true;
  const current = state ? state.buffer : currentTextForDrift(vscode, path);
  if (current === null) return true; // new/deleted file — nothing to clobber
  const verdict = checkApplySafety({ baselineText, currentDiskText: current });
  if (verdict.safe && (!state || state.disk === baselineText)) return true;
  const overwrite = vscode.l10n.t("Overwrite");
  let pick;
  try {
    pick = await vscode.window.showWarningMessage(
      vscode.l10n.t(
        "{0} was modified during the review (unsaved editor edits or on disk). Overwrite those changes?",
        path,
      ),
      { modal: true },
      overwrite,
    );
  } catch {
    pick = undefined; // an unshowable prompt must never mean "overwrite"
  }
  return pick === overwrite;
}

function captureReviewState(vscode, path) {
  const stat = fs.statSync(path);
  if (!stat.isFile() || stat.size > MAX_REVIEW_FILE_BYTES)
    throw new Error("The reviewed file is unavailable or too large");
  const disk = fs.readFileSync(path, "utf8");
  const buffer =
    getOpenFileDocument(vscode, path)?.getText() ??
    disk.replace(/^\uFEFF/u, "");
  return { disk, buffer };
}

/**
 * Replace a file's whole content with `text` and save. Prefers a WorkspaceEdit
 * (keeps VS Code's undo history); falls back to a direct write for files VS
 * Code can't open as a text document (e.g. a brand-new path).
 */
async function applyTextToFile(vscode, fileUri, text, review = null) {
  if (review?.operation === "create") {
    try {
      fs.writeFileSync(fileUri.fsPath, text, { encoding: "utf8", flag: "wx" });
      return text;
    } catch (error) {
      if (error.code === "EEXIST") error.code = REASON_DISK_DRIFTED;
      throw error;
    }
  }
  let doc;
  try {
    doc = await vscode.workspace.openTextDocument(fileUri);
    if (
      review &&
      (review.state
        ? doc.getText() !== review.state.buffer ||
          safeReadFileOrNull(fileUri.fsPath) !== review.state.disk
        : !singleDiffBaselineIsCurrent(
            vscode,
            fileUri.fsPath,
            review.baseline,
            review.operation,
          ))
    ) {
      throw Object.assign(new Error("The review baseline changed"), {
        code: REASON_DISK_DRIFTED,
      });
    }
    const edit = new vscode.WorkspaceEdit();
    const fullRange = new vscode.Range(
      doc.positionAt(0),
      doc.positionAt(doc.getText().length),
    );
    edit.replace(fileUri, fullRange, text);
    // applyEdit resolves false (no throw) when the edit is rejected — e.g. a
    // read-only document. Saving then would report "accepted" upstream while
    // the disk never changed, so force the fs fallback instead.
    const applied = await vscode.workspace.applyEdit(edit);
    if (!applied) throw new Error("applyEdit rejected");
  } catch (error) {
    if (review) throw error;
    fs.writeFileSync(fileUri.fsPath, text, "utf8");
    return text;
  }
  // Once the edit landed in the editor, never bypass a failed/cancelled
  // save by overwriting disk. Keep the user's dirty document for recovery.
  const saved = await doc.save();
  if (saved === false || doc.isDirty)
    throw new Error("The IDE could not save the reviewed file");
  if (review) {
    const disk = saved === true ? safeReadFileOrNull(fileUri.fsPath) : null;
    if (disk === null)
      throw new Error("The IDE could not save the reviewed file");
    if (disk.replace(/^\uFEFF/u, "") !== doc.getText())
      throw new Error("The saved file differs from the IDE document");
    return disk;
  }
  return text;
}

module.exports = { createVscodeEditorFacade };
