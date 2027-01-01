/**
 * Chat panel glue — the WebviewViewProvider that wires the webview UI to an
 * AgentChatSession. The ONLY file in src/chat/ that touches `vscode`.
 *
 * Lazy lifecycle: the cc child is spawned on the FIRST message (not on view
 * open), restarted automatically by the next message after an exit, and
 * killed on dispose. The child env carries this window's bridge port/token
 * (via getBridgeEnv) so the agent gets selection context, diagnostics
 * feedback, and native diff reviews against THIS editor.
 */
const crypto = require("crypto");
const { validSessionModel, parseSessionModel } = require("./session-model");
const { DraftStore } = require("./draft-store");
const { QuestionDrafts } = require("./question-drafts");
const {
  modeState,
  acceptModeAcknowledgement,
} = require("./permission-mode-state");
const {
  acceptTranscriptInputReceipt,
  acceptTranscriptToolRoundReceipt,
  appendTranscript,
  loadTranscriptPage,
} = require("./transcript-cache");
const {
  loadTranscriptChanges,
  mergeTranscript,
  resultTranscriptReferences,
} = require("./transcript-sync");
const { AgentChatSession } = require("./agent-session");
const {
  boundedErrorCode,
  isSessionReviewResult,
  isProviderStreamUsageUnknownResult,
  errorDiagnostic,
} = require("./agent-diagnostics");
const {
  mapAgentEvent,
  createTurnState,
  buildSessionArgs,
  buildIdeToolAdmission,
  resolveChatLlm,
} = require("./chat-events");
const { buildChatHtml, CHAT_UI_PROTOCOL_VERSION } = require("./chat-html");
const {
  hostDomTokensEqual,
  validateHostDomRequest,
} = require("./host-dom-relay");

function historyFailureMessage(error) {
  const message = error?.message;
  if (typeof message !== "string" || !message.trim())
    return "unknown history error";
  const compact = message.replace(/[\r\n]+/gu, " ").trim();
  return compact.length <= 240 ? compact : compact.slice(0, 240) + "…";
}
const {
  ConversationManager,
  deriveTabTitle,
  isDefaultTitle,
} = require("./conversation-manager");
const {
  looksLikeLlmConfigError,
  withLlmErrorGuidance,
  hasUnsafeShellChars,
} = require("../llm-config.js");
const {
  buildPlanReviewRecord,
  buildPersistedPlanReview,
  findPersistedPlanReview,
  formatPlanReviewMarkdown,
  mergePlanRevisionDiff,
  mergePlanReviewProgress,
  sanitizePlanSnapshot,
  upsertPersistedPlanReview,
} = require("./plan-review.js");
const { upsertIdeSessionRecord } = require("./ide-session-index.js");
const {
  COMMAND_DEFS,
  resolveSlashCommandPrefix,
  routeSlashCommand,
  splitSlashArgs,
} = require("./slash-commands.js");
const {
  WorkspaceMentionIndex,
  relativeToRoots,
} = require("./workspace-mention-index.js");
const { buildApprovalResponse } = require("./approval-response.js");
const {
  configuredVscodeContextMemoryAuthority,
} = require("../context-memory-authority.js");

const PLAN_REVIEW_STATES_KEY = "chainlesschain.chat.planReviewStates.v1";
// A cold signed macOS Webview can take longer than one second to start its
// renderer. Keep version-mismatch messages fail-fast, but do not tear down a
// valid first load merely because its ready/protocol message is still in
// flight on a busy host.
const WEBVIEW_PROTOCOL_TIMEOUT_MS = 5_000;
const HOST_DOM_RESPONSE_TIMEOUT_MS = 10_000;
// The diagnostic uses 64 real animation frames plus production Markdown work.
// This is a bounded collection deadline, never a performance SLO.
const HOST_DOM_STREAM_PROFILE_TIMEOUT_MS = 90_000;
// A first persisted `cc agent --resume` can bootstrap/migrate its store and
// run SessionStart hooks before emitting system/init. Keep the draft pending
// through a cold start; a failed child still rejects its waiter immediately.
const AGENT_INIT_TIMEOUT_MS = 120_000;

function agentInitFailure(event) {
  const reason = String(event?.error || event?.result || "");
  if (event?.type === "session_error") {
    return /input delivery failed|\bEPIPE\b/i.test(reason)
      ? "Agent failed to initialize: process input closed; input was not dispatched"
      : "Agent failed to initialize: process could not start; check the CLI installation and Doctor. Input was not dispatched";
  }
  if (looksLikeLlmConfigError(reason)) {
    return "Agent failed to initialize: provider credentials were rejected; check provider settings. Input was not dispatched";
  }
  if (
    /(?:endpoint|model).*(?:unsupported|not supported|not found)|unsupported.*(?:endpoint|model)|\bHTTP\s*404\b/i.test(
      reason,
    )
  ) {
    return "Agent failed to initialize: provider endpoint or model is unavailable; check the configured endpoint and model. Input was not dispatched";
  }
  return "Agent failed to initialize; input was not dispatched";
}

function projectWebviewMessage(message) {
  if (message?.kind !== "approval") return message;
  const { permissions, ...publicMessage } = message;
  return {
    ...publicMessage,
    hasScopedPermissions: Array.isArray(permissions) && permissions.length > 0,
  };
}

class ChatViewProvider {
  /**
   * @param {*} vscode
   * @param {object} opts { getBridgeEnv: () => object, log?: (s)=>void,
   *                        state?: vscode Memento (workspaceState) for
   *                        per-workspace session resume }
   */
  constructor(vscode, opts = {}) {
    this.vscode = vscode;
    this.opts = opts;
    this._draftStore =
      opts.deps?.draftStore ||
      (opts.storagePath
        ? new DraftStore(
            require("path").join(opts.storagePath, "chat-drafts-v1"),
          )
        : null);
    this.view = null;
    // Multi-tab model: N conversations, each owning its own agent child +
    // resume id + per-turn reducer state. One is bootstrapped on demand so
    // single-tab behavior (and every existing flow) is preserved.
    this._convs = new ConversationManager({ createTurnState });
    this._questions = new QuestionDrafts({
      store: this._draftStore,
      getConversation: (id) => this._convs.get(id),
      post: (message) => this._post(message),
      refresh: (conv) => this._restoreDraft(conv, { composer: false }),
    });
    // Injectable for tests: returns a STARTED session for the given config.
    this._createSession =
      opts.deps?.createSession || ((cfg) => new AgentChatSession(cfg).start());
    // Injectable for tests (the default reads ~/.chainlesschain/config.json).
    this._resolveChatLlm = opts.deps?.resolveChatLlm || resolveChatLlm;
    this._upsertIdeSessionRecord =
      opts.deps?.upsertIdeSessionRecord || upsertIdeSessionRecord;
    this._enableSessionIndex = opts.enableSessionIndex === true;
    // "Insert File Reference" (Cmd/Ctrl+Alt+K): text queued here until the
    // webview signals it is live, then flushed into the input.
    this._pendingInsert = "";
    this._webviewReady = false;
    this._draftWebviewInstance = null;
    this._draftWebviewNonce = null;
    this._draftWebviewPages = new Set();
    // VS Code can keep the Webview DOM alive while its Extension Host restarts.
    // Guard resolved views with an explicit protocol handshake so an old UI
    // cannot keep applying stale client-side slash-command routing.
    this._webviewProtocolGuard = false;
    this._webviewProtocolConfirmed = false;
    this._webviewProtocolReloads = 0;
    this._webviewProtocolTimer = null;
    // Keyboard actions that may fire before the webview is live (reveal races
    // the "ready" message) — queued here and flushed in _onWebviewReady.
    this._pendingNewTab = false; // Cmd/Ctrl+Shift+Esc
    this._pendingReopen = null; // Cmd/Ctrl+Shift+T → { sessionId }
    // Most recently closed tab (for reopen-closed), captured on closeTab.
    this._lastClosed = null;
    // Context-indicator fast path: the LAST LLM call's usage per conversation
    // (token_usage events) + the model's context-window size learned from ONE
    // `cc context --json` probe. Together they let the per-turn indicator be
    // computed locally instead of cold-spawning the CLI after EVERY turn
    // (seconds per spawn on Windows). Cache is keyed by the panel's raw
    // provider/model settings and dropped on any LLM reconfigure.
    this._lastCallUsage = new Map(); // convId → usage of the latest LLM call
    this._ctxWindowCache = null; // { key, window } from the last CLI probe
    this._planReviews = new Map(); // convId -> { document, lastText, lastPlan }
    this._persistedPlanReviewStates = Array.isArray(
      opts.state?.get?.(PLAN_REVIEW_STATES_KEY),
    )
      ? opts.state.get(PLAN_REVIEW_STATES_KEY)
      : [];
    this._loopTimers = new Map(); // convId -> { timer, intervalMs, prompt }
    this._hostDomToken = this.opts.hostDomToken || null;
    this._hostDomPending = new Map();
    this._hostDomRevealRequested = false;
    this._mentionIndex = null;
    this._mentionWorkspaceKey = "";
    this._mentionDisposables = [];
  }

  /** The active conversation, creating the first one (lazily) if none exist. */
  _activeConv() {
    if (this._convs.count() === 0) this._restoreTabs();
    return this._convs.active();
  }

  /**
   * Rebuild the tab set saved by _persistTabs, so a window reload restores
   * ALL conversations (title / resume id / mode / thinking) instead of
   * collapsing N tabs into one. Children spawn lazily per tab on its first
   * message, resuming that tab's own session — same as the single-tab path.
   * Falls back to the legacy single-session key when nothing was saved.
   */
  _restoreTabs() {
    const saved = this.opts.state?.get?.("chainlesschain.chat.tabs");
    // Sanity bound only — persist saves every tab, and a restored tab is just a
    // cheap record (its child spawns lazily on the first message), so this is
    // high enough that realistic tab counts are never silently dropped.
    const RESTORE_CAP = 24;
    const tabs = Array.isArray(saved?.tabs)
      ? saved.tabs
          .filter((t) => t && (t.sessionId || t.title))
          .slice(0, RESTORE_CAP)
      : [];
    if (tabs.length === 0) {
      const conv = this._convs.create({ sessionId: this._storedSessionId() });
      this._restorePlanReviewState(conv);
      return;
    }
    const created = tabs.map((t) => {
      const conv = this._convs.create({
        title: typeof t.title === "string" ? t.title : "",
        sessionId: typeof t.sessionId === "string" ? t.sessionId : null,
        activate: false,
      });
      if (typeof t.draftKey === "string" && /^[a-f0-9-]{36}$/.test(t.draftKey))
        conv.draftKey = t.draftKey;
      if (t.mode) this._convs.setMode(conv.id, String(t.mode));
      if (t.thinking) this._convs.setThinking(conv.id, String(t.thinking));
      if (validSessionModel(t.modelOverride))
        conv.modelOverride = t.modelOverride;
      conv.worklogSource =
        typeof t.worklogSource === "string" ? t.worklogSource : null;
      if (t.goalCondition)
        this._convs.setGoalCondition(conv.id, String(t.goalCondition));
      this._restorePlanReviewState(conv);
      return conv;
    });
    const idx =
      Number.isInteger(saved.activeIndex) && created[saved.activeIndex]
        ? saved.activeIndex
        : 0;
    this._convs.switchTo(created[idx].id);
  }

  /** Snapshot every tab's restore-relevant state into workspaceState. Called
   * on any tab mutation (create/close/switch/rename/mode/session-id). */
  _persistTabs() {
    if (!this.opts.state?.update) return;
    const list = this._convs.list();
    const tabs = list.map((t) => {
      const c = this._convs.get(t.id);
      return {
        draftKey: this._draftKey(c),
        sessionId: c.sessionId || null,
        title: c.title,
        ...(c.explicitMode ? { mode: c.mode } : {}),
        thinking: c.thinking || "off",
        modelOverride: c.modelOverride || "",
        goalCondition: c.goalCondition || "",
        ...(c.worklogSource ? { worklogSource: c.worklogSource } : {}),
      };
    });
    const activeIndex = Math.max(
      0,
      list.findIndex((t) => t.active),
    );
    return this.opts.state.update("chainlesschain.chat.tabs", {
      tabs,
      activeIndex,
    });
  }

  _draftKey(conv) {
    if (!conv.draftKey) conv.draftKey = crypto.randomUUID();
    return conv.draftKey;
  }

  async _restoreDraft(
    conv,
    { composer = true, reconcile = false, clientMessageId } = {},
  ) {
    if (!this._draftStore || !conv) return;
    const key = this._draftKey(conv);
    const token = this._asyncToken(conv);
    try {
      if (reconcile) {
        // Show the composer before potentially slow CLI lookups. Receipt reads
        // update only submission status, never overwrite new composer edits.
        await this._restoreDraft(conv, { composer, reconcile: false });
        composer = false;
        const current = await this._draftStore.view(key, {
          includeComposer: false,
        });
        for (const p of current.pending) {
          if (clientMessageId !== undefined && p.id !== clientMessageId)
            continue;
          if (
            this._convs.get(conv.id) !== conv ||
            conv.draftKey !== key ||
            conv._asyncToken !== token
          )
            return;
          if (p.status === "prepared" && !conv.preparingSubmission)
            await this._draftStore.settle(key, p.id, "rejected");
          if (p.status !== "unknown") continue;
          try {
            const receipt = await this._readInputReceipt(p.sessionId, p.id);
            if (
              this._convs.get(conv.id) !== conv ||
              conv.draftKey !== key ||
              conv._asyncToken !== token
            )
              return;
            if (receipt.accepted)
              await this._draftStore.settle(
                key,
                p.id,
                "accepted",
                receipt.receipt,
              );
            else
              this._postFrom(
                conv.id,
                {
                  kind: "info",
                  text: "No acceptance receipt was found for a saved input. It remains unconfirmed; check any running task before sending it again.",
                },
                token,
              );
          } catch {
            this._postFrom(
              conv.id,
              {
                kind: "info",
                text: "Saved input acceptance could not be verified. The input remains available; nothing was resent.",
              },
              token,
            );
          }
        }
      }
      const saved = await this._draftStore.view(key, {
        includeComposer: composer,
      });
      if (
        this._convs.get(conv.id) !== conv ||
        conv.draftKey !== key ||
        conv._asyncToken !== token
      )
        return;
      // Draft messages are explicitly addressed; background tabs retain them too.
      this._post({
        kind: "draftSnapshot",
        convId: conv.id,
        draftKey: key,
        ...(composer ? { composer: saved.composer } : {}),
        pending: saved.pending,
        questions: saved.questions.map(({ id, title, text }) => ({
          id,
          title,
          text,
        })),
      });
    } catch (error) {
      if (composer) {
        if (
          this._convs.get(conv.id) !== conv ||
          conv.draftKey !== key ||
          conv._asyncToken !== token
        )
          return;
        this._post({
          kind: "draftLoadError",
          convId: conv.id,
          draftKey: key,
          text: error.message,
        });
        return;
      }
      this._postFrom(
        conv.id,
        { kind: "error", text: `Draft recovery failed: ${error.message}` },
        token,
      );
    }
  }

  async _readInputReceipt(sessionId, clientId) {
    if (this.opts.deps?.readInputReceipt)
      return this.opts.deps.readInputReceipt(sessionId, clientId);
    if (
      !/^[\w.:-]{1,256}$/.test(sessionId) ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(clientId)
    )
      throw new Error("Invalid receipt identity");
    const { runCliResult } = require("./introspect-commands");
    const command = this._cliCommand();
    if (hasUnsafeShellChars(command)) throw new Error("Invalid CLI path");
    const result = await runCliResult({
      command,
      args: [
        "session",
        "show",
        "--json",
        "--input-receipt",
        clientId,
        "--",
        sessionId,
      ],
      maxBufferBytes: 16384,
      cwd: this._workspaceFolders()[0] || process.cwd(),
      env: { ...process.env, ...(this.opts.getBridgeEnv?.() || {}) },
      timeoutMs: 15000,
    });
    if (!result.ok) throw new Error("Input receipt could not be verified");
    const receipt = JSON.parse(result.stdout);
    if (
      receipt.schema !== "chainlesschain.input-receipt/v1" ||
      receipt.sessionId !== sessionId ||
      receipt.clientMessageId !== clientId ||
      typeof receipt.accepted !== "boolean"
    )
      throw new Error("Invalid receipt response");
    return receipt;
  }

  _waitForInputCapability(conv, session) {
    if (conv.inputInitError) return Promise.reject(conv.inputInitError);
    if (conv.inputReceiptVersion !== undefined)
      return Promise.resolve(conv.inputReceiptVersion);
    const sessionToken = conv._sessionToken;
    return new Promise((resolve, reject) => {
      const pending = {
        resolve: (version) => {
          clearTimeout(timer);
          conv.inputInitWaiters?.delete(pending);
          resolve(version);
        },
        reject: (error) => {
          clearTimeout(timer);
          conv.inputInitWaiters?.delete(pending);
          reject(error);
        },
      };
      const timer = setTimeout(() => {
        pending.reject(
          new Error("Agent initialization timed out; input was not dispatched"),
        );
        // A timed-out child may stay alive forever. Detach it before the next
        // explicit send so that a retry cannot wait on the same stalled init.
        // The session identity check protects a replacement child from a late
        // timer belonging to the old one. The saved draft is never resent.
        if (
          this._convs.get(conv.id) === conv &&
          conv.session === session &&
          conv._sessionToken === sessionToken &&
          session?.running
        ) {
          this._stopSession(conv, { requireConfirmation: true });
        }
      }, AGENT_INIT_TIMEOUT_MS);
      if (!session?.running) {
        clearTimeout(timer);
        reject(new Error("Agent is not running; input was not dispatched"));
        return;
      }
      if (!conv.inputInitWaiters) conv.inputInitWaiters = new Set();
      conv.inputInitWaiters.add(pending);
    });
  }

  async _sendDurableMessage(message, conv) {
    if (conv.preparingSubmission) {
      this._post({
        kind: "submissionFailed",
        convId: conv.id,
        draftKey: conv.draftKey,
        clientMessageId: message.clientMessageId,
        stored: false,
        text: "Previous input is still being prepared; this input has not been sent",
      });
      return false;
    }
    conv.preparingSubmission = true;
    const key = this._draftKey(conv);
    const token = this._asyncToken(conv);
    const id = /^[a-zA-Z0-9_-]{1,80}$/.test(message.clientMessageId || "")
      ? message.clientMessageId
      : crypto.randomUUID();
    let inputCancelRevision = conv.inputCancelRevision || 0;
    const assertInputNotCancelled = () => {
      if (
        message.loopToken &&
        this._loopTimers.get(conv.id) !== message.loopToken
      ) {
        throw new Error("Recurring input was paused; input was not dispatched");
      }
      if ((conv.inputCancelRevision || 0) !== inputCancelRevision) {
        throw new Error(
          "Input preparation was stopped; input was not dispatched",
        );
      }
    };
    let prepared = false;
    let dispatched = false;
    try {
      if (
        (conv.stoppingSession?.status === "failed" &&
          conv.stoppingSession.session.stopAndWait) ||
        (conv.session?.running &&
          ((conv.inputInitError && conv.inputInitErrorReported) ||
            (!conv.turnActive &&
              !this._convs.pendingInteractions(conv.id).length &&
              (conv.modelOverride || "") !==
                (conv.appliedModelOverride || ""))))
      ) {
        this._stopSession(conv, { requireConfirmation: true });
        this._lastCallUsage.delete(conv.id);
        inputCancelRevision = conv.inputCancelRevision || 0;
      }
      if (conv.stoppingSession) {
        await conv.stoppingSession?.completion;
        assertInputNotCancelled();
        if (conv.stoppingSession)
          throw new Error(
            "The previous agent has not confirmed termination; input was not dispatched",
          );
      }
      if (!conv.sessionId) conv.sessionId = `panel-${crypto.randomUUID()}`;
      await this._persistTabs();
      const input = await this._draftStore.prepare(key, conv.sessionId, id, {
        text: String(message.text || ""),
        images: message.images || [],
      });
      prepared = true;
      this._post({
        kind: "submissionStored",
        convId: conv.id,
        draftKey: key,
        clientMessageId: id,
      });
      assertInputNotCancelled();
      if (
        this._convs.get(conv.id) !== conv ||
        conv.draftKey !== key ||
        conv._asyncToken !== token
      )
        throw new Error("Conversation changed; input was not dispatched");
      const session = this._ensureSession(conv);
      const sessionToken = conv._sessionToken;
      const version = await this._waitForInputCapability(conv, session);
      assertInputNotCancelled();
      if (
        this._convs.get(conv.id) !== conv ||
        conv.draftKey !== key ||
        conv._asyncToken !== token ||
        conv.sessionId !== input.sessionId ||
        conv._sessionToken !== sessionToken ||
        !session.running
      )
        throw new Error("Agent changed; input was not dispatched");
      // Persist UNKNOWN before entering the ambiguous pipe-write boundary.
      await this._draftStore.settle(key, id, "unknown");
      assertInputNotCancelled();
      if (
        conv.draftKey !== key ||
        conv._sessionToken !== sessionToken ||
        conv._asyncToken !== token
      )
        throw new Error("Conversation changed; input was not dispatched");
      dispatched = true;
      const sent = this._sendMessage(message, input.paths, conv, {
        id,
        version,
        session,
      });
      await this._restoreDraft(conv, { composer: false });
      return sent;
    } catch (error) {
      if (error === conv.inputInitError) conv.inputInitErrorReported = true;
      if (dispatched) this._pauseLoopForSessionReview(conv.id);
      if (prepared && !dispatched)
        await this._draftStore.settle(key, id, "rejected").catch(() => {});
      this._post({
        kind: "submissionFailed",
        convId: conv.id,
        draftKey: key,
        clientMessageId: id,
        stored: prepared,
        acceptanceUnknown: dispatched,
        text: error.message,
      });
      if (conv.draftKey === key)
        await this._restoreDraft(conv, { composer: false });
      return false;
    } finally {
      conv.preparingSubmission = false;
    }
  }

  _workspaceFolders() {
    return (this.vscode.workspace.workspaceFolders || [])
      .map((f) => f?.uri?.fsPath)
      .filter(Boolean);
  }

  _indexConversation(conv, status) {
    if (!this._enableSessionIndex || !conv?.sessionId) return;
    try {
      this._upsertIdeSessionRecord({
        id: conv.sessionId,
        title: conv.title || "",
        ide: "vscode",
        conversationId: conv.id || "",
        workspaceFolders: this._workspaceFolders(),
        status,
        mode: conv.mode || "default",
        updatedAt: new Date().toISOString(),
      });
    } catch {
      /* best-effort: index failures must never break chat */
    }
  }

  /** Back-compat accessor: the active conversation's live session (or null). */
  get session() {
    return this._convs.active()?.session || null;
  }

  /** Back-compat setter: drops/sets the active conversation's session handle. */
  set session(handle) {
    const c = this._convs.active();
    if (c) this._convs.setSession(c.id, handle);
  }

  /**
   * Insert an `@<file>` reference into the chat input. Reveals the panel first;
   * if the webview is not live yet (lazy), the text is queued and flushed when
   * the webview posts "ready" (avoids a postMessage race on first open).
   */
  insertReference(text) {
    if (!text) return;
    this.vscode.commands.executeCommand("chainlesschainIdeChat.focus");
    if (this._webviewReady && this.view) {
      this._post({ kind: "insertText", text });
    } else {
      this._pendingInsert += text;
    }
  }

  /**
   * Seed the chat input with prompt text (e.g. a "Fix with ChainlessChain"
   * request) and reveal the panel — same reveal + queue/flush path as
   * insertReference, named for intent. The user reviews/edits, then hits Send.
   */
  seedInput(text) {
    return this.insertReference(text);
  }

  /**
   * Ask every live foreground chat child to re-scan plugin components. New
   * sessions always discover the current runtime state; this closes the
   * lifecycle seam for sessions that were already running when a plugin was
   * upgraded, enabled, disabled, trusted, or rolled back.
   */
  reloadPluginRuntimes() {
    let requested = 0;
    for (const session of this._convs.allSessions()) {
      try {
        if (session.send("/reload-plugins")) requested += 1;
      } catch {
        /* one stale child must not block the other live tabs */
      }
    }
    return requested;
  }

  /** Webview script is live — flush any action queued before it loaded. */
  _onWebviewReady() {
    this._webviewReady = true;
    if (this._pendingInsert) {
      const t = this._pendingInsert;
      this._pendingInsert = "";
      this._post({ kind: "insertText", text: t });
    }
    if (this._pendingReopen) {
      const { sessionId, draftKey, modelOverride } = this._pendingReopen;
      this._pendingReopen = null;
      this._pendingNewTab = false; // reopen subsumes a plain new tab
      this._reopenInto(sessionId, draftKey, modelOverride);
    } else if (this._pendingNewTab) {
      this._pendingNewTab = false;
      this._openNewTab();
    }
  }

  _storedSessionId() {
    return this.opts.state?.get?.("chainlesschain.chat.sessionId") || null;
  }

  /** Current CLI session identity for CLI-owned auxiliary viewers. */
  activeSessionId() {
    return this._convs.active()?.sessionId || this._storedSessionId();
  }

  /** Read-only observation of the active child; never creates or starts a tab. */
  runtimeDiagnostics() {
    const conv = this._convs.active();
    if (!conv)
      return {
        state: "not-started",
        inputReceipts: null,
        permissionMode: null,
      };
    const running = !!conv.session?.running;
    return {
      state: !running
        ? "not-started"
        : conv.inputInitError
          ? "failed"
          : conv.inputReceiptVersion === undefined
            ? "initializing"
            : "running",
      inputReceipts:
        running && conv.inputReceiptVersion !== undefined
          ? conv.inputReceiptVersion === 1
          : null,
      permissionMode: modeState(conv),
    };
  }

  _rememberSessionId(id) {
    this.opts.state?.update?.("chainlesschain.chat.sessionId", id || null);
  }

  _post(msg) {
    if (msg && this.view) {
      this.view.webview
        .postMessage(projectWebviewMessage(msg))
        .then(undefined, () => {});
    }
  }

  _clearWebviewProtocolTimer() {
    if (this._webviewProtocolTimer) {
      clearTimeout(this._webviewProtocolTimer);
      this._webviewProtocolTimer = null;
    }
  }

  _buildChatHtml(view) {
    const nonce = crypto.randomBytes(16).toString("hex");
    this._draftWebviewNonce = nonce;
    this._draftWebviewInstance = null;
    this._draftWebviewPages.clear();
    return buildChatHtml({
      cspSource: view.webview.cspSource,
      nonce,
      hostDomToken: this._hostDomToken,
      // Localized in the host (the webview can't call vscode.l10n.t) and
      // injected as CC_L10N.
      l10n: {
        setupFailed: this.vscode.l10n.t(
          "LLM connection failed: {0} — configure the model first",
        ),
        setupNoConfig: this.vscode.l10n.t(
          "No model configured yet — a one-minute guide gets you chatting (written to config.json, shared by the CLI and the panel)",
        ),
        configureLlmBtn: this.vscode.l10n.t("Configure LLM"),
        send: this.vscode.l10n.t("Send"),
        queueMessage: this.vscode.l10n.t("Queue message"),
        steerTurn: this.vscode.l10n.t("Steer current turn"),
        stopTurn: this.vscode.l10n.t("Stop"),
      },
    });
  }

  endCapturedSession(id) {
    if (!this._hostDomToken) throw new Error("host capture is disabled");
    const conversation = this._convs.get(id);
    if (!conversation?.session?.running)
      throw new Error("captured session is not running");
    if (conversation.turnActive)
      throw new Error("captured turn is still running");
    conversation.session.end();
    return { ending: true, sessionId: conversation.sessionId };
  }

  runHostDomCommand(request) {
    if (!this._hostDomToken) {
      return Promise.reject(new Error("host DOM relay is disabled"));
    }
    if (!this.view || !this._webviewReady || !this._webviewProtocolConfirmed) {
      if (this.view && !this._hostDomRevealRequested) {
        this._hostDomRevealRequested = true;
        try {
          // Webview scripts are suspended while their view is hidden. The
          // token-gated host journey may run in a background macOS window, and
          // merely revealing with preserveFocus=true leaves that renderer
          // suspended there. Give the real production view focus for this
          // isolated test launch and let the next bounded retry prove readiness.
          this.view.show(false);
        } catch {
          /* readiness diagnostics below remain fail closed */
        }
      }
      return Promise.reject(
        new Error(
          `chat webview DOM is not ready (view=${Boolean(this.view)}, ` +
            `visible=${Boolean(this.view?.visible)}, ready=${this._webviewReady}, ` +
            `protocol=${this._webviewProtocolConfirmed})`,
        ),
      );
    }
    const command = validateHostDomRequest(request);
    if (command.action === "streamProfile") this.view.show(false);
    const requestId = crypto.randomBytes(16).toString("hex");
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => {
          const pending = this._hostDomPending.get(requestId);
          this._cancelHostDomProfile(requestId, pending);
          this._hostDomPending.delete(requestId);
          reject(
            new Error(
              `host DOM command timed out: ${command.action}` +
                (pending?.progress
                  ? `; progress=${JSON.stringify(pending.progress)}`
                  : ""),
            ),
          );
        },
        command.action === "streamProfile"
          ? HOST_DOM_STREAM_PROFILE_TIMEOUT_MS
          : HOST_DOM_RESPONSE_TIMEOUT_MS,
      );
      timer.unref?.();
      this._hostDomPending.set(requestId, { resolve, reject, timer, command });
      Promise.resolve(
        this.view.webview.postMessage({
          kind: "hostDomCommand",
          token: this._hostDomToken,
          requestId,
          command,
        }),
      ).then(
        (accepted) => {
          if (accepted !== false) return;
          const pending = this._hostDomPending.get(requestId);
          if (!pending) return;
          this._hostDomPending.delete(requestId);
          clearTimeout(pending.timer);
          pending.reject(
            new Error("chat webview rejected the host DOM command"),
          );
        },
        (error) => {
          const pending = this._hostDomPending.get(requestId);
          if (!pending) return;
          this._hostDomPending.delete(requestId);
          clearTimeout(pending.timer);
          pending.reject(error);
        },
      );
    });
  }

  _acceptHostDomResult(message) {
    if (
      !this._hostDomToken ||
      !hostDomTokensEqual(this._hostDomToken, message.token) ||
      typeof message.requestId !== "string"
    ) {
      return false;
    }
    const pending = this._hostDomPending.get(message.requestId);
    if (!pending) return false;
    if (message.type === "hostDomProgress") {
      const p = message.progress;
      if (
        pending.command.action !== "streamProfile" ||
        !p ||
        p.chars !== pending.command.chars ||
        ![
          "waiting-visible",
          "visible",
          "sampling",
          "finalizing",
          "completed",
          "failed",
        ].includes(p.stage) ||
        !Number.isInteger(p.completedFrames) ||
        p.completedFrames < 0 ||
        p.completedFrames > 64 ||
        !["visible", "hidden"].includes(p.visibilityState) ||
        typeof p.visible !== "boolean" ||
        !Number.isFinite(p.elapsedMs) ||
        p.elapsedMs < 0
      )
        return false;
      pending.progress = {
        chars: p.chars,
        stage: p.stage,
        completedFrames: p.completedFrames,
        visibilityState: p.visibilityState,
        visible: p.visible,
        elapsedMs: p.elapsedMs,
      };
      this.opts.log?.(
        `streamProfile progress: ${JSON.stringify(pending.progress)}`,
      );
      return true;
    }
    this._hostDomPending.delete(message.requestId);
    clearTimeout(pending.timer);
    if (message.ok === true) pending.resolve(message.result);
    else
      pending.reject(
        new Error(
          String(message.error || "host DOM command failed") +
            (pending.progress
              ? `; progress=${JSON.stringify(pending.progress)}`
              : ""),
        ),
      );
    return true;
  }

  _cancelHostDomProfile(requestId, pending) {
    if (pending?.command.action !== "streamProfile") return;
    try {
      Promise.resolve(
        this.view?.webview.postMessage({
          kind: "hostDomCancel",
          token: this._hostDomToken,
          requestId,
        }),
      ).catch(() => {});
    } catch {
      // Disposal can synchronously reject postMessage; the renderer itself is
      // then gone, but its pending host promise must still be rejected below.
    }
  }

  _rejectHostDomPending(reason) {
    for (const [requestId, pending] of this._hostDomPending) {
      this._cancelHostDomProfile(requestId, pending);
      clearTimeout(pending.timer);
      pending.reject(new Error(reason));
    }
    this._hostDomPending.clear();
  }

  /**
   * Ask the currently-live DOM which UI protocol it implements. This matters
   * after an Extension Host restart: retainContextWhenHidden can preserve the
   * old script even though this provider instance is new.
   */
  _armWebviewProtocolCheck(view) {
    this._clearWebviewProtocolTimer();
    try {
      Promise.resolve(
        view.webview.postMessage({
          kind: "protocolProbe",
          uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION,
        }),
      ).catch(() => {});
    } catch {
      /* a disposed/not-yet-live webview is handled by the timeout */
    }
    // Every token-gated host journey uses a fresh profile and a fresh Webview,
    // so there cannot be a retained legacy DOM to repair. Reloading a cold
    // signed macOS Webview while its renderer/service worker is still starting
    // can permanently strand that test view. Keep protocol mismatch messages
    // fail-fast, but let the journey's 45-second relay deadline own the
    // no-message case without rewriting the HTML underneath it.
    if (this._hostDomToken) return;
    this._webviewProtocolTimer = setTimeout(() => {
      this._webviewProtocolTimer = null;
      if (
        this.view !== view ||
        !this._webviewProtocolGuard ||
        this._webviewProtocolConfirmed
      ) {
        return;
      }
      this._reloadStaleWebview(view, "protocol probe timed out");
    }, WEBVIEW_PROTOCOL_TIMEOUT_MS);
    this._webviewProtocolTimer.unref?.();
  }

  _renderChatWebview(view) {
    if (!view || this.view !== view) return false;
    this._clearWebviewProtocolTimer();
    this._webviewReady = false;
    this._webviewProtocolConfirmed = false;
    view.webview.html = this._buildChatHtml(view);
    this._armWebviewProtocolCheck(view);
    return true;
  }

  /**
   * Rebuild at most once per resolved view. A missing/mismatched protocol is a
   * stale retained DOM in normal operation; the cap prevents an invalid local
   * CSP/script from causing an endless reload loop.
   */
  _reloadStaleWebview(view, reason) {
    if (
      !this._webviewProtocolGuard ||
      this.view !== view ||
      this._webviewProtocolReloads >= 1
    ) {
      return false;
    }
    this._webviewProtocolReloads += 1;
    this.opts.log?.(
      `chat: rebuilding webview (${reason}; expected UI protocol ${CHAT_UI_PROTOCOL_VERSION})`,
    );
    return this._renderChatWebview(view);
  }

  _acceptWebviewProtocol(m) {
    if (!this._webviewProtocolGuard) return true;
    if (m.uiProtocolVersion === CHAT_UI_PROTOCOL_VERSION) {
      this._clearWebviewProtocolTimer();
      this._webviewProtocolConfirmed = true;
      return true;
    }
    // Ignore a late legacy message once the replacement UI has already
    // completed its handshake.
    if (this._webviewProtocolConfirmed) return false;
    this._reloadStaleWebview(
      this.view,
      m.uiProtocolVersion == null
        ? "retained UI did not report a protocol"
        : `retained UI protocol ${m.uiProtocolVersion} does not match`,
    );
    return false;
  }

  _cliCommand() {
    // An explicit non-default `cli.path` wins; otherwise use the binary resolved
    // at activation (cc → chainlesschain → clc → clchain), so a `cc` shadowed by
    // the C compiler doesn't break the panel spawn.
    const configured = this.vscode.workspace
      .getConfiguration("chainlesschain.cli")
      .get("path");
    return require("../cli-binary").getResolvedCli(configured);
  }

  /** Stable token for host-side async work that belongs to the current
   * transcript generation. `/new` and resume keep the tab id, so convId alone
   * cannot stop an old CLI result from appearing in the replacement chat. */
  _asyncToken(conv) {
    if (!conv._asyncToken) conv._asyncToken = {};
    return conv._asyncToken;
  }

  _invalidateAsync(conv) {
    if (conv) conv._asyncToken = {};
  }

  /** Post a webview message only when it belongs to the ACTIVE tab and, when
   * supplied, the same transcript generation. */
  _postFrom(convId, msg, asyncToken = null, transcriptMessage = msg) {
    const conv = this._convs.get(convId);
    if (!conv) return;
    if (asyncToken && conv._asyncToken !== asyncToken) return;
    const row = appendTranscript(conv, transcriptMessage, conv._sessionToken);
    const diagnostic =
      msg?.kind === "turn_end" &&
      (msg.isError || msg.terminalNotice) &&
      conv.transcript?.at(-1)?.role === (msg.isError ? "error" : "info")
        ? conv.transcript.at(-1)
        : null;
    if (
      this._convs.activeId() === convId &&
      (!conv.transcriptBrowsingOlder ||
        !["delta", "tool", "turn_end", "thinking"].includes(msg?.kind))
    )
      this._post(
        msg
          ? {
              ...msg,
              ...(row
                ? {
                    transcriptRow: {
                      viewId: row.viewId,
                      ...(msg.kind === "turn_end" ? { text: row.text } : {}),
                    },
                  }
                : {}),
              ...(diagnostic
                ? { diagnosticRow: { viewId: diagnostic.viewId } }
                : {}),
            }
          : msg,
      );
  }

  /** Rehydrate display data only. Saved approvals/tools are never dispatched. */
  async _restoreTranscript(conv, cursor = null, { syncOnly = false } = {}) {
    if (!conv || this._disposed) return;
    let leavingOlder = !syncOnly && conv.transcriptBrowsingOlder && !cursor;
    if (!syncOnly) conv.transcriptBrowsingOlder = !!cursor;
    if (!syncOnly && !cursor && conv.transcript?.length) {
      this._postFromTranscript(conv, {
        ...conv.transcriptPageMetadata,
        messages: conv.transcript,
        live: true,
        replaceView: leavingOlder,
      });
      leavingOlder = false;
    }
    if (!conv.sessionId) return;
    if (conv.turnActive) {
      conv.transcriptAwaiting = true;
      return;
    }
    const token = this._asyncToken(conv);
    const sessionId = conv.sessionId;
    const childToken = conv._sessionToken;
    let revision = conv.transcriptRevision || 0;
    const request = {};
    conv.transcriptRequest = request;
    try {
      const command = this._cliCommand();
      if (hasUnsafeShellChars(command)) throw new Error("Invalid CLI path");
      const options = {
        command,
        sessionId,
        cwd: this._workspaceFolders()[0] || process.cwd(),
        env: { ...process.env, ...(this.opts.getBridgeEnv?.() || {}) },
      };
      const current = () =>
        !(
          this._disposed ||
          this._convs.get(conv.id) !== conv ||
          conv._asyncToken !== token ||
          conv._sessionToken !== childToken ||
          conv.sessionId !== sessionId ||
          conv.transcriptRequest !== request
        );
      // Bound one refresh to 400 rows. The stored cursor remains immediately
      // after the applied batch; Latest continues without skipping unseen rows.
      for (let batch = 0; batch < 8; batch++) {
        let page;
        let baseline = cursor || !conv.transcriptSyncCursor;
        try {
          page = baseline
            ? await (this.opts.deps?.loadTranscriptPage || loadTranscriptPage)({
                ...options,
                cursor,
              })
            : await (
                this.opts.deps?.loadTranscriptChanges || loadTranscriptChanges
              )({ ...options, cursor: conv.transcriptSyncCursor });
        } catch (error) {
          if (!current()) return;
          if (error.code !== "SESSION_TRANSCRIPT_CURSOR_STALE" || cursor)
            throw error;
          // Only explicit cursor expiration permits a new baseline. Integrity,
          // process and parser errors retain the current rows and sync cursor.
          page = await (
            this.opts.deps?.loadTranscriptPage || loadTranscriptPage
          )({ ...options, cursor: null });
          baseline = true;
        }
        if (!current()) return;
        if (conv.turnActive || (conv.transcriptRevision || 0) !== revision) {
          conv.transcriptAwaiting = true;
          return;
        }
        conv.transcriptAwaiting = false;
        if (cursor) {
          this._postFromTranscript(conv, {
            ...page,
            earlier: true,
            replaceView: true,
          });
          return;
        }
        if (
          baseline &&
          page.coverage?.kind === "snapshot-boundary" &&
          conv.transcript?.some(
            (row) =>
              !row.id &&
              !row.eventRef &&
              ["assistant", "tool"].includes(row.role),
          )
        ) {
          // Older hosts cannot associate snapshot items with live output.
          // Keep that output and its diagnostics; never guess by matching text
          // or append an entire replacement snapshot after a process exit.
          if (syncOnly) {
            if (conv.transcriptSnapshotGeneration !== page.generation) {
              conv.transcriptSnapshotGeneration = page.generation;
              this._postFrom(conv.id, {
                kind: "info",
                text: "Saved conversation context changed. Select Latest messages to view the saved snapshot.",
              });
            }
          } else {
            conv.transcriptBrowsingOlder = true;
            this._postFromTranscript(conv, {
              ...page,
              savedSnapshot: true,
              replaceView: true,
            });
          }
          return;
        }
        mergeTranscript(conv, page, { baseline: !!baseline });
        revision = conv.transcriptRevision;
        if (!conv.transcriptBrowsingOlder)
          this._postFromTranscript(conv, {
            ...conv.transcriptPageMetadata,
            messages: conv.transcript,
            replaceView: !!leavingOlder && batch === 0,
          });
        if (baseline || !page.hasMore) return;
      }
      this._postFrom(conv.id, {
        kind: "info",
        text: "More saved messages are available. Select Latest messages to continue loading.",
      });
    } catch (error) {
      if (
        this._disposed ||
        this._convs.get(conv.id) !== conv ||
        conv._asyncToken !== token ||
        conv._sessionToken !== childToken ||
        conv.sessionId !== sessionId ||
        conv.transcriptRequest !== request ||
        (conv.transcriptRevision || 0) !== revision
      )
        return;
      this._postFrom(conv.id, {
        kind: "info",
        text:
          "Saved conversation could not be loaded: " +
          historyFailureMessage(error) +
          ([
            "SESSION_TRANSCRIPT_HISTORY_LIMIT",
            "SESSION_TRANSCRIPT_UNAVAILABLE",
          ].includes(error?.code)
            ? "."
            : ". Select Latest messages to retry."),
      });
    }
  }

  _postFromTranscript(conv, page) {
    if (this._convs.activeId() !== conv.id) return;
    this._post({ kind: "transcript", convId: conv.id, ...page });
    for (const pending of this._convs.pendingInteractions(conv.id))
      this._post(pending);
  }

  /** Stop and forget one conversation's recurring /loop, if any. */
  _stopLoop(convId) {
    const state = this._loopTimers.get(convId);
    if (state) clearInterval(state.timer);
    this._loopTimers.delete(convId);
    return !!state;
  }

  _pauseLoopForSessionReview(convId) {
    if (!this._stopLoop(convId)) return;
    this._postFrom(convId, {
      kind: "error",
      text: "/loop paused: agent state needs review. Inspect the saved session and input acceptance before restarting /loop. Nothing was resent.",
    });
  }

  /**
   * Detach a child before stopping it. The token invalidates late stdout/exit
   * callbacks from the old process so they cannot alter a newly spawned child
   * or bleed stale output into a reset conversation.
   */
  _stopSession(conv, { requireConfirmation = false } = {}) {
    if (!conv) return false;
    this._cancelPendingInput(conv);
    if (!conv.session && conv.stoppingSession?.status === "pending")
      return true;
    appendTranscript(conv, { kind: "exited" });
    this._questions.archiveConversation(conv);
    for (const waiter of conv.inputInitWaiters || [])
      waiter.reject(new Error("Agent stopped; input was not dispatched"));
    conv.inputReceiptVersion = undefined;
    conv.userDeliverySupported = false;
    conv.inputInitError = null;
    conv.inputInitErrorReported = false;
    if (conv.worklogHandoff) {
      clearTimeout(conv.worklogHandoff.timer);
      conv.worklogHandoff = null;
    }
    this._clearInterruptTimer(conv);
    const session = conv.session || conv.stoppingSession?.session;
    const pendingInteractions = this._convs.pendingInteractions(conv.id);
    conv._sessionToken = null;
    conv.worklogSupported = false;
    conv.worklogSourceSent = false;
    conv.sessionSlashCommands = null;
    conv.unconfirmedSessionSlashCommands = [];
    conv.turnActive = false;
    const clearedApproval = this._convs.clearApproval(conv.id);
    conv.plan = null;
    conv.planReviewTurn = 0;
    this._planReviews.delete(conv.id);
    this._convs.setSession(conv.id, null);
    if (session?.stopAndWait) {
      const stopping = { session, status: "pending" };
      conv.stoppingSession = stopping;
      conv.modeStatus = "pending";
      conv.modeError = "";
      const onStopped = () => {
        if (conv.stoppingSession !== stopping) return;
        conv.stoppingSession = null;
        conv.effectiveMode = null;
        conv.policyRevision = null;
        conv.modeStatus = "pending";
        conv.modeError = "";
        this._updateModeStatus();
      };
      // Reserve the barrier before invoking stop: a child can close synchronously.
      try {
        const wait = session.stopAndWait();
        // A wait deadline does not invalidate confirmation from the old child.
        session.stopConfirmation?.then(onStopped, () => {});
        stopping.completion = Promise.resolve(wait).then(onStopped, (error) => {
          if (conv.stoppingSession !== stopping) return;
          stopping.status = "failed";
          conv.modeStatus = "failed";
          conv.modeError = String(error.message || error);
          this._updateModeStatus();
          this._postFrom(conv.id, { kind: "error", text: conv.modeError });
        });
      } catch (error) {
        stopping.status = "failed";
        conv.modeStatus = "failed";
        conv.modeError = String(error.message || error);
      }
    } else {
      session?.stop?.();
      if (session && requireConfirmation) {
        conv.stoppingSession = { session, status: "failed" };
        conv.modeStatus = "failed";
        conv.modeError =
          "The old agent did not provide termination confirmation";
      } else {
        conv.effectiveMode = null;
        conv.policyRevision = null;
        conv.modeStatus = "pending";
      }
    }
    for (const pendingApproval of pendingInteractions) {
      if (pendingApproval?.kind === "approval" && pendingApproval.id) {
        this._postFrom(conv.id, {
          kind: "approval_done",
          id: pendingApproval.id,
          approved: false,
          via: "session-stopped",
        });
      }
    }
    if (clearedApproval) this._postTabs();
    if (session) this._indexConversation(conv, "stopped");
    return !!session;
  }

  /** Clear state that belongs to a particular resumed session, not the tab. */
  _clearSessionState(conv, { clearGoal = false } = {}) {
    if (!conv) return;
    this._questions.archiveConversation(conv);
    conv.draftKey = crypto.randomUUID();
    this._invalidateAsync(conv);
    conv.transcript = [];
    conv.transcriptPageMetadata = null;
    conv.transcriptSyncCursor = null;
    conv.transcriptBrowsingOlder = false;
    conv.transcriptRevision = (conv.transcriptRevision || 0) + 1;
    conv.transcriptRequest = null;
    conv.transcriptAwaiting = false;
    conv.transcriptSnapshotGeneration = null;
    this._stopLoop(conv.id);
    this._lastCallUsage.delete(conv.id);
    this._convs.resetTurnState(conv.id);
    this._convs.clearApproval(conv.id);
    conv.unread = false;
    conv.plan = null;
    conv.planReviewTurn = 0;
    conv.turnActive = false;
    this._planReviews.delete(conv.id);
    if (clearGoal) this._convs.setGoalCondition(conv.id, "");
  }

  /** Push the current tab set to the webview (the tab bar renders from this). */
  _postTabs() {
    this._post({
      kind: "tabs",
      tabs: this._convs.list().map((tab) => ({
        ...tab,
        draftKey: this._draftKey(this._convs.get(tab.id)),
        draftStorage: !!this._draftStore,
      })),
      activeId: this._convs.activeId(),
    });
    this._updateModeStatus(); // the active tab (hence its mode) may have changed
    this._postUserDelivery(this._activeConv());
    this._persistTabs(); // every tab mutation flows through here
  }

  _postUserDelivery(conv) {
    if (!conv || this._convs.activeId() !== conv.id) return;
    this._post({
      kind: "userDelivery",
      supported: conv.userDeliverySupported === true,
      active: conv.turnActive === true,
    });
  }

  /** Event handler bound to one conversation: routes to ITS reducer state and
   * only surfaces when that conversation is the active tab. */
  _makeOnEvent(convId, sessionToken = null) {
    return (evt) => {
      const conv = this._convs.get(convId);
      if (!conv) return;
      if (sessionToken && conv._sessionToken !== sessionToken) return;
      if (
        evt?.type === "result" &&
        evt.session_id &&
        conv.sessionId &&
        evt.session_id !== conv.sessionId
      )
        return;
      acceptTranscriptInputReceipt(conv, evt, sessionToken);
      acceptTranscriptToolRoundReceipt(conv, evt, sessionToken);
      if (
        evt?.type === "session_error" ||
        isSessionReviewResult(evt) ||
        isProviderStreamUsageUnknownResult(evt) ||
        (evt?.type === "result" &&
          (evt.subtype === "error_max_turns" ||
            evt.acceptance === "unknown" ||
            (evt.failure?.stage === "request_transport" &&
              evt.failure.request_state === "unknown")))
      ) {
        this._pauseLoopForSessionReview(convId);
      }
      if (
        conv.inputReceiptVersion === undefined &&
        (evt?.type === "session_error" ||
          (evt?.type === "result" && evt.is_error))
      ) {
        conv.inputInitError = new Error(agentInitFailure(evt));
        conv.inputInitErrorReported = false;
        for (const waiter of conv.inputInitWaiters || [])
          waiter.reject(conv.inputInitError);
      }
      if (evt?.type === "system" && evt.subtype === "init") {
        conv.inputReceiptVersion = evt.input_receipts?.version === 1 ? 1 : 0;
        conv.userDeliverySupported =
          Boolean(this._draftStore) && evt.user_delivery?.version === 1;
        this._postUserDelivery(conv);
        for (const waiter of conv.inputInitWaiters || [])
          waiter.resolve(conv.inputReceiptVersion);
      }
      if (
        ((evt?.type === "system" && evt.subtype === "input_accepted") ||
          (evt?.type === "result" &&
            evt.subtype === "error_input_receipt" &&
            evt.acceptance === "rejected")) &&
        this._draftStore &&
        sessionToken &&
        evt.session_id === conv.sessionId
      ) {
        const key = this._draftKey(conv);
        this._draftStore
          .settle(
            key,
            evt.client_message_id,
            evt.type === "system" ? "accepted" : "rejected",
            evt.receipt,
          )
          .then(() => {
            if (conv.draftKey === key)
              this._restoreDraft(conv, { composer: false });
          })
          .catch((error) =>
            this._postFrom(convId, {
              kind: "error",
              text: `Input acceptance could not be saved: ${error.message}`,
            }),
          );
      }
      if (evt?.type === "worklog_saved") {
        const pending = conv.worklogHandoff;
        if (!pending || pending.requestId !== evt.request_id) return;
        clearTimeout(pending.timer);
        conv.worklogHandoff = null;
        if (!evt.ok || evt.session_id !== conv.sessionId) {
          this._postFrom(convId, {
            kind: "error",
            text: `History was not saved: ${evt.error || "session mismatch"}`,
          });
          return;
        }
        this._stopLoop(convId);
        this._stopSession(conv);
        this._openNewTab();
        const next = this._activeConv();
        next.worklogSource = evt.session_id;
        this._persistTabs();
        this._post({
          kind: "info",
          text: "Fresh session ready. Historical task notes will be loaded with your next message.",
        });
        this.seedInput(
          "Read the historical task worklog, verify the current files, and continue the unfinished task from its next step.",
        );
        return;
      }
      if (evt?.type === "worklog_loaded") {
        conv.worklogSource = null;
        conv.worklogSourceSent = false;
        this._persistTabs();
      }
      if (evt?.subtype === "error_worklog") conv.worklogSourceSent = false;
      // Turn flags can drift after plan acknowledgements or rejected sends.
      // Actual activity from the current process is stronger evidence.
      if (["stream_event", "tool_use"].includes(evt?.type)) {
        const wasActive = conv.turnActive;
        conv.turnActive = true;
        if (!wasActive) this._postUserDelivery(conv);
      }
      if (evt?.type === "system" && evt.subtype === "init") {
        acceptModeAcknowledgement(conv, evt);
        this._updateModeStatus();
        conv.worklogSupported = evt.task_worklog?.version === 1;
        conv.sessionSlashCommands = Array.isArray(evt.slash_commands)
          ? evt.slash_commands.map((name) => String(name))
          : [];
        const pending = Array.isArray(conv.unconfirmedSessionSlashCommands)
          ? conv.unconfirmedSessionSlashCommands
          : [];
        const unsupported = [
          ...new Set(
            pending.filter(
              (name) => !conv.sessionSlashCommands.includes(String(name)),
            ),
          ),
        ];
        conv.unconfirmedSessionSlashCommands = [];
        if (unsupported.length) {
          this._postFrom(convId, {
            kind: "error",
            text:
              `${unsupported.map((name) => `/${name}`).join(", ")} requires ` +
              "a newer cc CLI. Upgrade the CLI, then retry.",
          });
        }
        if (evt.session_id) {
          this._convs.setSessionId(convId, evt.session_id);
          if (this._convs.activeId() === convId) {
            this._rememberSessionId(evt.session_id);
          }
          this._persistTabs(); // resume id changed without a tab-bar repost
          this._indexConversation(conv, "running");
        }
        const sessionState = evt.session_state;
        const restoredSummary =
          sessionState?.version === 1 &&
          sessionState.source === "verified-transcript" &&
          typeof sessionState.summary === "string" &&
          sessionState.summary.length <= 500
            ? sessionState.summary
            : null;
        if (restoredSummary || evt.resumed_messages > 0) {
          this._postFrom(convId, {
            kind: "info",
            text:
              restoredSummary ||
              `resumed previous conversation (${evt.resumed_messages} messages)`,
          });
        }
      }
      if (
        evt?.type === "session_error" ||
        (evt?.type === "result" &&
          evt.is_error &&
          conv.modeStatus === "pending")
      ) {
        conv.modeStatus = "failed";
        conv.modeError = String(
          isSessionReviewResult(evt)
            ? errorDiagnostic(evt).text
            : evt.error || evt.result || "Agent startup failed",
        ).slice(0, 500);
        this._updateModeStatus();
      }
      // An LLM connection failure ("nothing configured / server down") OR an
      // auth failure (wrong/expired key, bare 401/403/unauthorized) usually
      // means setup is needed — surface the guided-setup card instead of a bare
      // error. The auth half mirrors the JetBrains panel's hint so a bare
      // "Anthropic error: 401" (no "api key" text) still triggers the card.
      if (
        evt?.type === "result" &&
        evt.is_error &&
        !isSessionReviewResult(evt)
      ) {
        const reason = String(evt.error || evt.result || "");
        if (
          /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT/i.test(reason) ||
          looksLikeLlmConfigError(reason)
        ) {
          this._postFrom(convId, {
            kind: "setup",
            reason: withLlmErrorGuidance(reason),
          });
        }
      }
      // Remember the latest per-call usage — the context indicator derives the
      // live context size from it without spawning `cc context` (see
      // _refreshContextStatus). result events follow the turn's token_usage
      // events, so by refresh time this is the turn's final call.
      if (
        evt?.type === "token_usage" &&
        !evt.attribution &&
        (!evt.source || evt.source === "model") &&
        evt.usage &&
        typeof evt.usage === "object"
      ) {
        this._lastCallUsage.set(convId, {
          ...evt.usage,
          contextWindow: evt.contextWindow,
          windowSource: evt.windowSource,
        });
      }
      if (
        evt?.type === "result" &&
        Number.isInteger(evt.turn) &&
        evt.turn > 0
      ) {
        conv.planReviewTurn = evt.turn;
      }
      // approve/revise/regenerate can optimistically mark a continuation turn
      // active before the CLI evaluates the plan. A plan_update with a note is
      // the CLI's terminal no-op/error acknowledgement, so no result event will
      // follow to clear the flag.
      if (evt?.type === "plan_update" && evt.note) {
        conv.turnActive = false;
      }
      let ui = mapAgentEvent(evt, conv.turnState);
      if (
        ui?.kind === "info" &&
        ["saved_test_check", "native_delivery_recovery"].includes(evt.type)
      ) {
        ui = { ...ui, draftCheck: true };
      }
      if (ui?.kind === "question") {
        this._draftKey(conv);
        try {
          ui = this._questions.register(conv, ui);
        } catch (error) {
          this._postFrom(convId, { kind: "error", text: error.message });
          return;
        }
      }
      this._postFrom(
        convId,
        ui,
        null,
        ui?.kind === "turn_end" && typeof evt.result === "string"
          ? {
              ...ui,
              ...(!evt.is_error ||
              resultTranscriptReferences(evt, conv.sessionId)
                ? { finalText: evt.result }
                : {}),
              refs: sessionToken
                ? resultTranscriptReferences(evt, conv.sessionId)
                : null,
            }
          : ui,
      );
      if (
        evt?.type === "result" &&
        !evt.is_error &&
        evt.delivery?.status === "verified" &&
        evt.delivery.checks === "not_verified"
      ) {
        this._postFrom(convId, {
          kind: "info",
          text: "Delivery files verified. Checks are unverified.",
        });
      }
      if (
        evt?.type === "result" &&
        evt.subtype === "error_max_turns" &&
        !ui?.budgetRecovery
      ) {
        this._postFrom(convId, {
          kind: "info",
          text:
            'The model-call limit was reached. Send "continue" to resume this conversation. ' +
            "Adjust chainlesschain.chat.maxTurns (0 uses the CLI's interactive default). " +
            "If it still stops at 50, update the CLI or check CC_ITERATION_BUDGET. " +
            "This limit is separate from context-window usage.",
        });
      }
      if (ui?.kind === "plan") {
        conv.plan = ui;
        this._syncPlanReviewEditor(convId, ui).catch(() => {});
      }
      // Pending-approval signal: an approval landed in a tab you are NOT looking
      // at — the agent is BLOCKED on you. Flag it (a distinct dot from the green
      // "done" one) and remember the card so switching to the tab re-surfaces it.
      if (ui?.kind === "approval") {
        this._convs.setPendingApproval(convId, ui);
        this._indexConversation(conv, "waiting_approval");
        if (this._convs.markNeedsApproval(convId)) {
          this._postTabs();
          this._notifyApprovalPending(conv);
        }
      } else if (ui?.kind === "approval_done") {
        const changed = this._convs.clearApproval(convId, ui.id);
        this._indexConversation(
          conv,
          this._convs
            .pendingInteractions(convId)
            .some(
              (entry) =>
                entry?.kind === "approval" || entry?.blocking !== false,
            )
            ? "waiting_approval"
            : "running",
        );
        if (changed) this._postTabs();
      } else if (ui?.kind === "question") {
        // The question renders as an IN-PANEL card (chat-html) with clickable options
        // / a text input — reliable + visible, unlike a native QuickPick which
        // can fail to surface when the webview has focus. The card was already
        // posted to the webview by _postFrom above IF this is the active tab; the
        // answer returns as a {type:"answer"} message (handled below).
        //
        // Retain active and background questions alike. Active questions need
        // rehydration if VS Code recreates the Webview; blocking background
        // questions additionally get a tab dot and notification.
        this._convs.setPendingApproval(convId, ui);
        if (ui.blocking !== false) {
          if (this._convs.markNeedsApproval(convId)) {
            this._postTabs();
            this._notifyApprovalPending(conv);
          }
          this._indexConversation(conv, "waiting_approval");
        } else {
          this._indexConversation(conv, "running");
        }
      }
      if (evt?.type === "question_resolved" && evt.id) {
        this._questions.archiveConversation(conv, {
          id: evt.id,
          reason:
            evt.via === "user-answer"
              ? "Answered — confirmed by agent"
              : "Question closed: " + (evt.via || "resolved"),
        });
        const changed = this._convs.clearApproval(convId, evt.id);
        this._indexConversation(
          conv,
          this._convs
            .pendingInteractions(convId)
            .some(
              (entry) =>
                entry?.kind === "approval" || entry?.blocking !== false,
            )
            ? "waiting_approval"
            : "running",
        );
        if (changed) this._postTabs();
      }
      if (evt?.type === "question_response_rejected" && evt.id)
        this._questions.rejected(conv, evt.id, evt.reason);
      if (evt?.type === "result") {
        this._clearInterruptTimer(conv);
        this._questions.archiveConversation(conv, { blockingOnly: true });
        if (this._convs.clearBlockingInteractions(convId)) this._postTabs();
        conv.turnActive = false;
        this._indexConversation(conv, evt.is_error ? "errored" : "completed");
        // Only this message's images were consumed. Later messages may still
        // be queued in the CLI while their temporary files await reading.
        const imageTurns = this._imgTurns?.get(convId);
        const consumedImages = imageTurns?.shift() || [];
        this._cleanupImageTemps(convId, consumedImages);
        if (imageTurns?.length === 0) this._imgTurns.delete(convId);
        this._postUserDelivery(conv);
        // Refresh the persistent context-window indicator for the active tab
        // (best-effort; reuses the CLI's authoritative window math).
        if (this._convs.activeId() === convId)
          this._refreshContextStatus(convId);
        // Background-tab completion signal: a turn just finished in a tab you are
        // NOT looking at (its stream was gated out of the visible transcript).
        // Flag it so the tab bar shows a dot, and offer a jump-to toast.
        else if (this._convs.markUnread(convId)) {
          this._postTabs();
          this._notifyBackgroundDone(conv);
        }
        if (
          conv.transcriptSyncCursor ||
          conv.transcriptAwaiting ||
          evt.transcript_refs
        )
          this._restoreTranscript(conv, null, { syncOnly: true });
      }
    };
  }

  /**
   * Best-effort toast when a background tab's turn completes; the "Show" action
   * reveals the panel and switches to that tab. `window.showInformationMessage`
   * is read off the live host (and may be absent in tests) so this never throws.
   */
  _notifyBackgroundDone(conv) {
    const win = this.vscode && this.vscode.window;
    const show = win && win.showInformationMessage;
    if (typeof show !== "function") return;
    const title = (conv && conv.title) || "Chat";
    try {
      const p = show.call(win, `ChainlessChain · "${title}" finished`, "Show");
      if (p && typeof p.then === "function") {
        p.then(
          (pick) => {
            if (pick === "Show") this._revealConversation(conv && conv.id);
          },
          () => {},
        );
      }
    } catch {
      /* notification is best-effort — never break the agent loop over a toast */
    }
  }

  /** Toast for an approval awaiting the user in a background tab (agent blocked). */
  _notifyApprovalPending(conv) {
    const win = this.vscode && this.vscode.window;
    const show = win && win.showWarningMessage;
    if (typeof show !== "function") return;
    const title = (conv && conv.title) || "Chat";
    try {
      const p = show.call(
        win,
        `ChainlessChain · "${title}" needs your approval`,
        "Show",
      );
      if (p && typeof p.then === "function") {
        p.then(
          (pick) => {
            if (pick === "Show") this._revealConversation(conv && conv.id);
          },
          () => {},
        );
      }
    } catch {
      /* best-effort — never break the agent loop over a toast */
    }
  }

  /** Switch to a conversation and reveal the panel (used by the "Show" toast). */
  _revealConversation(id) {
    const conv = this._convs.switchTo(String(id || ""));
    if (!conv) return;
    this._rememberSessionId(conv.sessionId);
    try {
      this.vscode.commands.executeCommand("chainlesschainIdeChat.focus");
    } catch {
      /* focus is best-effort */
    }
    this._postTabs();
    this._restoreTranscript(conv);
  }

  _planReviewTargetFromDocument(doc) {
    if (!doc?.uri) return null;
    const key = String(doc.uri.toString ? doc.uri.toString() : doc.uri);
    for (const [convId, review] of this._planReviews.entries()) {
      const uri = review?.document?.uri;
      const reviewKey = uri && String(uri.toString ? uri.toString() : uri);
      if (reviewKey === key) {
        const conv = this._convs.get(convId);
        if (conv) return { convId, conv, review };
      }
    }
    return null;
  }

  _planReviewTargetFromEditor() {
    return this._planReviewTargetFromDocument(
      this.vscode.window?.activeTextEditor?.document,
    );
  }

  updatePlanReviewContext() {
    const active = !!this._planReviewTargetFromEditor();
    try {
      this.vscode.commands
        ?.executeCommand?.(
          "setContext",
          "chainlesschainPlanReviewActive",
          active,
        )
        ?.then?.(undefined, () => {});
    } catch {
      /* context key is best-effort */
    }
  }

  _activePlanReviewTarget() {
    const fromEditor = this._planReviewTargetFromEditor();
    if (fromEditor) return fromEditor;
    const conv = this._activeConv();
    return {
      convId: conv.id,
      conv,
      review: this._planReviews.get(conv.id) || null,
    };
  }

  async _replacePlanReviewDocument(document, text) {
    const ws = this.vscode.workspace;
    if (
      !document ||
      !ws?.applyEdit ||
      !this.vscode.WorkspaceEdit ||
      !this.vscode.Range ||
      !this.vscode.Position
    ) {
      return false;
    }
    let end;
    try {
      end = document.lineAt(Math.max(0, document.lineCount - 1)).range.end;
    } catch {
      end = new this.vscode.Position(0, 0);
    }
    const edit = new this.vscode.WorkspaceEdit();
    edit.replace(
      document.uri,
      new this.vscode.Range(new this.vscode.Position(0, 0), end),
      text,
    );
    return ws.applyEdit(edit);
  }

  async _syncPlanReviewEditor(convId, plan) {
    const conv = this._convs.get(convId);
    if (!conv || !plan) return;
    const terminalState = ["rejected", "completed", "failed"].includes(
      plan.state,
    );
    if (!plan.active || terminalState) {
      const review = this._planReviews.get(convId);
      const currentText =
        review?.document?.getText?.() || review?.lastText || "";
      const mergedText = mergePlanReviewProgress(currentText, plan);
      if (review?.document && mergedText !== currentText) {
        await this._replacePlanReviewDocument(review.document, mergedText);
        review.lastText = mergedText;
      }
      const previous = findPersistedPlanReview(
        this._persistedPlanReviewStates,
        { sessionId: conv.sessionId, conversationId: conv.id },
      );
      const status = terminalState
        ? plan.state
        : previous?.action === "reject"
          ? "rejected"
          : "ended";
      this._persistPlanReviewState(conv, mergedText, plan, {
        status,
        action: previous?.action || plan.state || "ended",
      });
      return;
    }
    // Only steal focus for the tab the user is looking at. Background tabs keep
    // their plan snapshot, and the editor opens when that tab becomes active.
    if (this._convs.activeId() !== convId) return;
    const ws = this.vscode.workspace;
    const win = this.vscode.window;
    if (!ws?.openTextDocument || !win?.showTextDocument) return;

    const existing = this._planReviews.get(convId);
    const previousPlan = existing?.lastPlan;
    if (
      existing &&
      !existing.revisionBase &&
      plan.previous_plan_id &&
      (previousPlan?.plan_id || previousPlan?.planId) === plan.previous_plan_id
    ) {
      existing.revisionBase = sanitizePlanSnapshot(previousPlan);
    }
    let text = formatPlanReviewMarkdown(plan, {
      conversationTitle: conv.title,
      sessionId: conv.sessionId,
      updatedAt: new Date(),
    });
    if (existing?.revisionBase) {
      text = mergePlanRevisionDiff(text, existing.revisionBase, plan);
    }
    if (!existing?.document) {
      const initialText = existing?.lastText || text;
      const document = await ws.openTextDocument({
        content: initialText,
        language: "markdown",
      });
      await win.showTextDocument(document, {
        preview: false,
        viewColumn: this.vscode.ViewColumn?.Beside,
      });
      this._planReviews.set(convId, {
        document,
        lastText: initialText,
        lastPlan: plan,
        revisionBase: existing?.revisionBase || null,
        hasReviewerEdits: existing?.hasReviewerEdits === true,
      });
      this._persistPlanReviewState(conv, initialText, plan, {
        status: ["approved", "executing"].includes(plan.state)
          ? "executing"
          : "draft",
      });
      this.updatePlanReviewContext();
      this._post({
        kind: "info",
        text: "opened plan review editor tab",
      });
      return;
    }

    const currentText =
      typeof existing.document.getText === "function"
        ? existing.document.getText()
        : existing.lastText;
    if (currentText !== existing.lastText) {
      // Preserve reviewer edits/inline notes; do not overwrite a dirty review.
      existing.hasReviewerEdits = true;
    }
    if (existing.hasReviewerEdits) {
      let merged = mergePlanReviewProgress(currentText, plan);
      if (existing.revisionBase) {
        merged = mergePlanRevisionDiff(merged, existing.revisionBase, plan);
      }
      let persistedText = merged;
      if (merged !== currentText) {
        const ok = await this._replacePlanReviewDocument(
          existing.document,
          merged,
        );
        if (!ok) {
          existing.pendingText = merged;
          persistedText = currentText;
        }
      }
      existing.lastText = persistedText;
      this._persistPlanReviewState(conv, persistedText, plan, {
        status: ["approved", "executing"].includes(plan.state)
          ? "executing"
          : "draft",
      });
      existing.lastPlan = plan;
      return;
    }
    if (existing.lastText !== text) {
      const ok = await this._replacePlanReviewDocument(existing.document, text);
      if (ok) existing.lastText = text;
      else existing.pendingText = text;
    }
    this._persistPlanReviewState(conv, existing.lastText || currentText, plan, {
      status: ["approved", "executing"].includes(plan.state)
        ? "executing"
        : "draft",
    });
    existing.lastPlan = plan;
  }

  _persistPlanReviewState(
    conv,
    documentText,
    plan,
    { status = "draft", action = "" } = {},
  ) {
    if (!conv) return null;
    const previous = findPersistedPlanReview(this._persistedPlanReviewStates, {
      sessionId: conv.sessionId,
      conversationId: conv.id,
    });
    const next = buildPersistedPlanReview({
      documentText,
      conversationId: conv.id,
      conversationTitle: conv.title,
      sessionId: conv.sessionId,
      plan,
      status,
      action,
      previous,
      turn: conv.planReviewTurn,
    });
    if (!next) return null;
    this._persistedPlanReviewStates = upsertPersistedPlanReview(
      this._persistedPlanReviewStates,
      next,
    );
    this.opts.state?.update?.(
      PLAN_REVIEW_STATES_KEY,
      this._persistedPlanReviewStates,
    );
    return next;
  }

  _restorePlanReviewState(conv) {
    if (!conv) return null;
    const state = findPersistedPlanReview(this._persistedPlanReviewStates, {
      sessionId: conv.sessionId,
      conversationId: conv.id,
    });
    if (!state) return null;
    conv.planReviewTurn = Math.max(
      Number(conv.planReviewTurn) || 0,
      ...(state.comments || []).map((comment) => Number(comment.turn) || 0),
    );
    const terminal = [
      "approved",
      "rejected",
      "completed",
      "failed",
      "ended",
    ].includes(state.status);
    conv.plan = {
      kind: "plan",
      ...state.plan,
      active: terminal ? false : state.plan.active,
      state: terminal ? state.status : state.plan.state,
      persistedRevision: state.revision,
    };
    if (!terminal && conv.plan.active) {
      this._planReviews.set(conv.id, {
        document: null,
        lastText: state.snapshot,
        lastPlan: conv.plan,
        persistedState: state,
        hasReviewerEdits: state.comments?.length > 0,
      });
    }
    return state;
  }

  _flushPlanReviewDrafts() {
    for (const [convId, review] of this._planReviews.entries()) {
      const conv = this._convs.get(convId);
      if (!conv) continue;
      const text = review?.document?.getText?.() || review?.lastText || "";
      const plan = conv.plan || review?.lastPlan;
      const terminal = ["rejected", "completed", "failed"].includes(
        plan?.state,
      );
      const previous = findPersistedPlanReview(
        this._persistedPlanReviewStates,
        {
          sessionId: conv.sessionId,
          conversationId: conv.id,
        },
      );
      const submitted = !terminal && previous?.status === "decision_submitted";
      this._persistPlanReviewState(conv, text, plan, {
        status: terminal
          ? plan.state
          : submitted
            ? "decision_submitted"
            : ["approved", "executing"].includes(plan?.state)
              ? "executing"
              : "draft",
        action: terminal ? plan.state : submitted ? previous.action : "",
      });
    }
  }

  _recordPlanReview(record) {
    const KEY = "chainlesschain.chat.planReviews";
    const cur = this.opts.state?.get?.(KEY);
    const list = Array.isArray(cur) ? cur.slice(-19) : [];
    list.push(record);
    this.opts.state?.update?.(KEY, list);
  }

  async reviewPlan(action) {
    const normalized = String(action || "").trim();
    if (
      !["approve", "reject", "requestChanges", "regenerate"].includes(
        normalized,
      )
    ) {
      this._post({
        kind: "info",
        text: `unknown plan review action "${action}"`,
      });
      return false;
    }
    const target = this._activePlanReviewTarget();
    const { conv, review } = target;
    const session = conv?.session;
    if (!session?.running) {
      this._post({
        kind: "error",
        text: "plan review needs a running agent session",
      });
      return false;
    }
    const document = review?.document;
    const documentText =
      (document && typeof document.getText === "function"
        ? document.getText()
        : review?.lastText) ||
      formatPlanReviewMarkdown(conv.plan || {}, {
        conversationTitle: conv.title,
        sessionId: conv.sessionId,
      });
    const record = buildPlanReviewRecord({
      action: normalized,
      documentText,
      conversationId: conv.id,
      conversationTitle: conv.title,
      sessionId: conv.sessionId,
      plan: conv.plan || review?.lastPlan,
      turn: conv.planReviewTurn,
      permissionMode: conv.mode || "default",
      revision: this._persistPlanReviewState(
        conv,
        documentText,
        conv.plan || review?.lastPlan,
        {
          status:
            normalized === "approve" || normalized === "reject"
              ? "decision_submitted"
              : "changes_requested",
          action: normalized,
        },
      )?.revision,
    });
    this._recordPlanReview(record);

    if (normalized === "approve" || normalized === "reject") {
      const ok = session.sendEvent({
        type: "plan",
        action: normalized,
        review: record,
      });
      this._post({
        kind: ok ? "info" : "error",
        text: ok
          ? `plan ${normalized === "approve" ? "approved" : "rejected"} from review editor`
          : "could not send plan review decision",
      });
      if (ok) {
        if (normalized === "approve") conv.turnActive = true;
        this._indexConversation(
          conv,
          normalized === "reject" ? "stopped" : "running",
        );
      }
      return ok;
    }

    if (review) {
      review.revisionBase = sanitizePlanSnapshot(conv.plan || review.lastPlan);
    }
    const ok = session.sendEvent({
      type: "plan",
      action: normalized === "requestChanges" ? "revise" : "regenerate",
      review: record,
    });
    this._post({
      kind: ok ? "info" : "error",
      text: ok
        ? normalized === "regenerate"
          ? "requested a regenerated plan from review editor"
          : "sent plan review comments to the agent"
        : "could not send plan review comments",
    });
    if (ok) {
      conv.turnActive = true;
      this._indexConversation(conv, "running");
    }
    return ok;
  }

  /**
   * /handoff — hand this tab's conversation off to a DETACHED background
   * agent (`cc agent --bg --resume <id>`), so it keeps running without the
   * IDE and can be continued from the web panel's Background Agents view
   * (browser/phone), `cc attach <id>`, or either IDE's Background Agents
   * panel. The live panel child is stopped first — the background worker
   * becomes the session's single writer.
   */
  async _handoffSession() {
    const conv = this._activeConv();
    if (!conv.sessionId) {
      this._post({
        kind: "info",
        text: "nothing to hand off yet — send a message first",
      });
      return;
    }
    const raw = await this.vscode.window.showInputBox({
      prompt: "Task for the background agent to continue with",
      value: "Continue the current task.",
    });
    const prompt = typeof raw === "string" ? raw.trim() : "";
    if (!prompt) return;
    // A recurring /loop would otherwise restart the foreground child after
    // handoff and create two writers for the same resumed session.
    this._stopLoop(conv.id);
    if (conv.session?.running) {
      this._stopSession(conv);
    }
    this._post({ kind: "info", text: "handing off to a background agent…" });
    const { runHandoff, formatHandoffNote } =
      this.opts.deps?.remoteHandoff || require("./remote-handoff");
    const folders = this.vscode.workspace.workspaceFolders || [];
    const res = await runHandoff({
      command: this._cliCommand(),
      sessionId: conv.sessionId,
      prompt,
      cwd: folders[0]?.uri?.fsPath,
    });
    if (!res.ok) {
      this._post({ kind: "error", text: `handoff failed: ${res.error}` });
      return;
    }
    // The session is running again — as a background agent.
    this._indexConversation(conv, "running");
    this._post({ kind: "info", text: formatHandoffNote(res.state) });
  }

  /**
   * A `chainlesschain.chat.model` / `.provider` setting, sanitized before it is
   * interpolated into a Windows shell argv (the .cmd shims force `shell:true`,
   * where metacharacters can't be quoted). These settings are `window`-scoped,
   * so a workspace `.vscode/settings.json` — shared or from a cloned repo — can
   * set them; a value like `x & calc` would otherwise run `calc`, and the
   * context-status refresh fires after every turn. Legitimate model/provider ids
   * never contain shell metacharacters, so an unsafe value is dropped (the CLI
   * then falls back to the configured default) and the user is warned once.
   */
  _safeLlmSetting(kind, value) {
    const v = value == null ? "" : String(value);
    if (!v) return v;
    if (hasUnsafeShellChars(v)) {
      if (!this._warnedUnsafeLlm) {
        this._warnedUnsafeLlm = new Set();
      }
      if (!this._warnedUnsafeLlm.has(kind)) {
        this._warnedUnsafeLlm.add(kind);
        try {
          this.vscode.window?.showWarningMessage?.(
            `ChainlessChain: ignoring unsafe chainlesschain.chat.${kind} setting ` +
              `("${v}") — it contains shell metacharacters. Using the cc config default.`,
          );
        } catch {
          /* best-effort */
        }
      }
      return "";
    }
    return v;
  }

  /** Ensure the ACTIVE conversation has a running agent child; spawn one
   * (resuming its own session id) if not. Returns the live session. */
  _ensureSession(conv = this._activeConv()) {
    if (conv.stoppingSession) {
      this._postFrom(conv.id, {
        kind: "error",
        text: "The previous agent has not confirmed termination. Your message was not sent; retry after it stops.",
      });
      return { running: false, send: () => false, sendEvent: () => false };
    }
    const chatCfg = this.vscode.workspace.getConfiguration(
      "chainlesschain.chat",
    );
    const configuredMaxTurns = chatCfg.get("maxTurns");
    const maxTurns =
      Number.isSafeInteger(configuredMaxTurns) && configuredMaxTurns > 0
        ? configuredMaxTurns
        : null;
    if (conv.session?.running) {
      // An initialization error can arrive while the child remains alive.
      // A retry must retire that child before starting a fresh initialization.
      if (conv.inputInitError && conv.inputInitErrorReported) {
        this._stopSession(conv, { requireConfirmation: true });
        return { running: false, send: () => false, sendEvent: () => false };
      }
      // Apply a changed cap on the next idle turn, preserving the resume id.
      // A setting edit must never interrupt work or a pending approval.
      if (
        conv.turnActive ||
        ((conv.appliedModelOverride || "") !== (conv.modelOverride || "") &&
          (conv.preparingSubmission ||
            this._convs.pendingInteractions(conv.id).length)) ||
        (conv.maxTurns === maxTurns &&
          (conv.appliedModelOverride || "") === (conv.modelOverride || ""))
      )
        return conv.session;
      this._stopSession(conv);
      this._lastCallUsage.delete(conv.id);
      if (conv.stoppingSession)
        return { running: false, send: () => false, sendEvent: () => false };
    }
    const folders = this.vscode.workspace.workspaceFolders || [];
    const cwd = folders[0]?.uri?.fsPath || process.cwd();
    const bridgeEnv =
      typeof this.opts.getBridgeEnv === "function"
        ? this.opts.getBridgeEnv()
        : {};
    this._convs.resetTurnState(conv.id);
    // Pin the effective provider/model (panel override, else the user's
    // cc config) so the panel deterministically uses the SAME LLM as the
    // terminal `cc` — never drifts to a stale ambient default.
    const llm = this._resolveChatLlm({
      provider: this._safeLlmSetting("provider", chatCfg.get("provider")),
      model:
        conv.modelOverride ||
        this._safeLlmSetting("model", chatCfg.get("model")),
    });
    if ((conv.appliedModelOverride || "") !== (conv.modelOverride || "")) {
      this._lastCallUsage.delete(conv.id);
    }
    // Declare the session id UP FRONT: anonymous stream sessions are
    // persistence-free by CLI design, so a first conversation spawned
    // without an id was never written — an IDE reload's --resume of the id
    // captured from system/init then silently started EMPTY, losing all
    // pre-reload context. --resume with a fresh id creates + persists it.
    if (!conv.sessionId) {
      conv.sessionId = `panel-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
      this._persistTabs();
      this._indexConversation(conv, "running");
    }
    const sessionToken = {};
    conv._sessionToken = sessionToken;
    conv.inputReceiptVersion = undefined;
    conv.userDeliverySupported = false;
    conv.inputInitError = null;
    conv.inputInitErrorReported = false;
    conv.modeRequestId = crypto.randomUUID();
    conv.modeStatus = "pending";
    conv.modeError = "";
    this._updateModeStatus();
    conv.sessionSlashCommands = null;
    conv.unconfirmedSessionSlashCommands = [];
    let session;
    let exited = false;
    let reportedSessionStop = false;
    const onEvent = this._makeOnEvent(conv.id, sessionToken);
    try {
      session = this._createSession({
        taskId: conv.id,
        command: this._cliCommand(),
        args: [
          ...buildSessionArgs({
            ...llm,
            maxTurns,
            // Continue THIS tab's conversation across child restarts; the id is
            // panel-generated on first spawn (created + persisted by the CLI).
            resume: conv.sessionId,
            // Approval mode (/auto, /bypass, /normal) — flag is spawn-time, so a
            // mode change stops the child and the next turn respawns with it.
            mode: conv.mode,
            // Extended thinking (/think, /ultrathink) — same spawn-time story;
            // "off" adds nothing, Anthropic-only (other providers ignore it).
            think: conv.thinking,
            goalCondition: conv.goalCondition,
          }),
          // Confirm-tier approvals become Approve/Deny cards in the panel
          // instead of failing closed (needs cc >= 0.162.45).
          "--interactive-approvals",
        ],
        cwd,
        // CC_INTERACTIVE_QUESTIONS opts the child into the ask_user_question
        // round-trip (QuickPick); an old `cc` simply ignores the env var.
        // The plugin deliberately injects no credentials into argv or the child
        // environment. The CLI resolves them from its secure config store (while
        // still honoring any ambient provider env vars the user supplied).
        env: {
          ...process.env,
          ...bridgeEnv,
          ...configuredVscodeContextMemoryAuthority(this.vscode).cliEnvironment,
          CC_INTERACTIVE_QUESTIONS: "1",
          CC_IDE_MODE_REQUEST_ID: conv.modeRequestId,
          CC_IDE_REQUESTED_MODE: conv.mode || "default",
          CC_IDE_DEFAULT_PERMISSION_MODE: conv.explicitMode ? "" : "1",
          CC_TASK_WORKLOG: "1",
          CC_IDE_MCP_PROGRESS: "1",
          CC_IDE_THINKING_STATUS: "1",
          CC_TOOL_ADMISSION: JSON.stringify(
            buildIdeToolAdmission("vscode-extension"),
          ),
          // Lean context (chainlesschain.chat.leanContext, default on): trim the
          // auto-loaded project memory injected into the system prompt on EVERY
          // turn. "lean" keeps the primary ENTRY instruction file (cc.md/CLAUDE.md)
          // but sheds the heavy companions — CLAUDE.local.md (gitignored personal
          // status), .claude/rules/*.md, and .chainlesschain/rules.md — which in a
          // doc-heavy monorepo re-cost ~8k+ tokens/message on a paid provider. The
          // agent can still READ any of those with its tools when a task needs
          // them. Delivered via the CC_PROJECT_MEMORY env var (not a CLI flag) so
          // an older `cc` that predates lean mode simply falls back to FULL memory
          // (safe: no crash, just no savings) instead of erroring on an unknown
          // flag. Scoped to the panel child only — terminal `cc` is untouched.
          ...(chatCfg.get("leanContext") !== false
            ? { CC_PROJECT_MEMORY: "lean" }
            : {}),
        },
        onEvent: (event) => {
          if (
            event?.type === "result" &&
            event.session_id &&
            event.session_id !== conv.sessionId
          )
            return;
          // Only a terminal result from this child can explain its exit. Any
          // subsequent activity invalidates that explanation.
          if (event?.type === "result") {
            reportedSessionStop = isSessionReviewResult(event);
          } else if (
            ["user", "assistant", "stream_event", "tool_use"].includes(
              event?.type,
            )
          ) {
            reportedSessionStop = false;
          }
          onEvent(event);
        },
        onStderr: (line) => {
          if (conv._sessionToken === sessionToken) {
            this._postFrom(conv.id, { kind: "stderr", text: line });
          }
        },
        onExit: ({ code, signal }) => {
          exited = true;
          const current = this._convs.get(conv.id);
          if (!current || current._sessionToken !== sessionToken) {
            return;
          }
          if (code !== 0 || signal || current.turnActive) {
            this._pauseLoopForSessionReview(conv.id);
            if (!(
              reportedSessionStop &&
              code === 1 &&
              !signal &&
              !current.turnActive
            )) {
              const safeSignal = boundedErrorCode(signal);
              const exitCode = Number.isSafeInteger(code) ? code : "unknown";
              this._postFrom(conv.id, {
                kind: "error",
                code: "CC_AGENT_PROCESS_EXITED",
                ...(safeSignal ? { signal: safeSignal } : {}),
                text: `Agent exited [CC_AGENT_PROCESS_EXITED] (exit: ${exitCode}${safeSignal ? `, signal: ${safeSignal}` : ""}). Inspect the saved session before continuing.`,
              });
            }
          }
          this._questions.archiveConversation(current, {
            reason: "Agent exited; saved answer text remains editable",
          });
          for (const pending of this._convs.pendingInteractions(current.id))
            if (pending.kind === "question")
              this._convs.clearApproval(current.id, pending.id);
          this._postTabs();
          for (const waiter of current.inputInitWaiters || [])
            waiter.reject(new Error("Agent exited; input was not dispatched"));
          current.inputReceiptVersion = undefined;
          current.userDeliverySupported = false;
          current.inputInitError = null;
          current._sessionToken = null;
          current.sessionSlashCommands = null;
          current.unconfirmedSessionSlashCommands = [];
          current.turnActive = false;
          this._postUserDelivery(current);
          current.effectiveMode = null;
          current.policyRevision = null;
          current.modeStatus = code === 0 ? "pending" : "failed";
          current.modeError =
            code === 0
              ? ""
              : "Agent exited before the requested mode could remain active";
          this._updateModeStatus();
          this._clearInterruptTimer(current);
          this._convs.setSession(conv.id, null);
          this._indexConversation(current, "stopped");
          this._postFrom(conv.id, { kind: "exited", code });
          if (current.transcriptSyncCursor || current.transcriptAwaiting)
            this._restoreTranscript(current, null, { syncOnly: true });
        },
      });
    } catch (error) {
      conv._sessionToken = null;
      conv.modeStatus = "failed";
      conv.modeError = String(error.message || error);
      this._updateModeStatus();
      this._postFrom(conv.id, {
        kind: "error",
        text: `Agent could not start: ${conv.modeError}`,
      });
      return { running: false, send: () => false, sendEvent: () => false };
    }
    if (exited || conv._sessionToken !== sessionToken) return session;
    conv.maxTurns = maxTurns;
    conv.appliedModelOverride = conv.modelOverride || "";
    conv.sessionLlm = llm;
    this._convs.setSession(conv.id, session);
    this._indexConversation(conv, "running");
    if (typeof this.opts.log === "function") {
      this.opts.log(`chat: spawned ${this._cliCommand()} agent (cwd ${cwd})`);
    }
    return session;
  }

  /**
   * /sessions — native QuickPick over `cc session list` merged with the shared
   * IDE index, then a second action pick: resume (default), rename or delete.
   * Status + workspace ride along in the rows so cross-workspace sessions are
   * searchable (matchOnDescription/matchOnDetail cover them).
   */
  async _pickSession() {
    const { listSessions } = require("./session-list");
    const folders = this.vscode.workspace.workspaceFolders || [];
    const items = await listSessions({
      command: this._cliCommand(),
      cwd: folders[0]?.uri?.fsPath,
      includeIdeIndex: true,
    });
    if (!items.length) {
      this._post({ kind: "info", text: "no saved sessions found" });
      return;
    }
    const pick = await this.vscode.window.showQuickPick(
      items.map((s) => ({
        label: s.id,
        description:
          s.store +
          (s.status ? " · " + s.status : "") +
          (s.updatedAt ? " · " + s.updatedAt : ""),
        detail: [s.title, s.workspace].filter(Boolean).join(" · ") || undefined,
        session: s,
      })),
      {
        placeHolder: "Pick a session to resume, rename or delete",
        // The label is only the session id; let the user also search by title/
        // workspace (detail) and store/status/date (description), not just the
        // opaque id.
        matchOnDetail: true,
        matchOnDescription: true,
      },
    );
    if (!pick) return;
    const action = await this.vscode.window.showQuickPick(
      [
        {
          label: "$(debug-continue) Resume in this tab",
          action: "resume",
          description: "next message continues " + pick.label,
        },
        { label: "$(edit) Rename", action: "rename" },
        { label: "$(trash) Delete", action: "delete" },
      ],
      { placeHolder: pick.label },
    );
    if (!action) return;
    if (action.action === "rename") return this._renameSession(pick.session);
    if (action.action === "delete") return this._deleteSession(pick.session);
    this.resumeSessionId(pick.label);
  }

  /**
   * Arm the ACTIVE conversation to resume `sessionId` on its next message
   * (shared by the /sessions picker and the deep-link handler). Stops any live
   * child, repoints the tab's session id, persists it (so a reload before the
   * next message keeps the pick), and resets the transcript view.
   */
  resumeSessionId(sessionId) {
    const id = String(sessionId || "").trim();
    if (!id) return;
    const conv = this._activeConv();
    this._flushPlanReviewDrafts();
    this._stopSession(conv);
    this._clearSessionState(conv, { clearGoal: true });
    this._convs.setSessionId(conv.id, id);
    this._rememberSessionId(id);
    this._indexConversation(conv, "stopped");
    // Persist the picked resume id: the tabs blob (written on every mutation) is
    // preferred over the legacy single-session key on restore, so without this a
    // window reload before the next message would restore the tab's OLD id and
    // the pick would silently vanish.
    this._postTabs();
    this._post({ kind: "reset" });
    this._restoreTranscript(conv);
    this._restoreDraft(conv);
    this._post({
      kind: "info",
      text: `will resume ${id} — send a message to continue it`,
    });
  }

  /**
   * Open `file` (resolved against the workspace when relative) and, when given,
   * reveal 1-based `line`. Deep-link entry point; tolerant of a missing file.
   */
  async openFileAtLine(file, line) {
    const raw = String(file || "").trim();
    if (!raw) return;
    const ws = this.vscode.workspace;
    const win = this.vscode.window;
    if (!ws?.openTextDocument || !win?.showTextDocument) return;
    // Deep links are untrusted input (any web page can mint one): contain the
    // target to the open workspace folders, same boundary as the MCP tools.
    // Without this, `vscode://…/open?file=C:\Users\me\.ssh\id_rsa` opens any
    // readable file in the editor. Rejects UNC/device paths and `..` escapes.
    const { validateIdeToolPath } = require("../ide-path-guard");
    const folders = (ws.workspaceFolders || [])
      .map((f) => f?.uri?.fsPath)
      .filter(Boolean);
    const v = validateIdeToolPath(raw, folders);
    if (!v.ok) {
      this._post?.({
        kind: "error",
        text: `deep link file rejected (outside the open workspace): ${raw}`,
      });
      return;
    }
    const abs = v.resolved;
    try {
      const doc = await ws.openTextDocument(abs);
      const opts = { preview: false };
      if (Number.isInteger(line) && line >= 1) {
        const pos = new this.vscode.Position(line - 1, 0);
        opts.selection = new this.vscode.Range(pos, pos);
      }
      await win.showTextDocument(doc, opts);
    } catch (err) {
      this._post?.({
        kind: "error",
        text: `deep link could not open ${abs}: ${err.message}`,
      });
    }
  }

  /** Public wrapper for the deep-link handler: apply a (pre-vetted) approval
   *  mode to the active conversation. */
  applyApprovalMode(mode) {
    this._setMode(String(mode || "default"));
  }

  /**
   * Rename a picked session. The title lives in the shared IDE index as an
   * overlay — the picker merge prefers it, so this also "renames" sessions
   * that only exist in the CLI store (which has no rename command).
   */
  async _renameSession(s) {
    const raw = await this.vscode.window.showInputBox({
      prompt: `New title for ${s.id}`,
      value: s.title || "",
    });
    const title = typeof raw === "string" ? raw.trim() : "";
    if (!title) return;
    try {
      const { renameIdeSessionRecord } = require("./ide-session-index");
      renameIdeSessionRecord(s.id, title);
      this._post({ kind: "info", text: `renamed ${s.id} → "${title}"` });
    } catch (err) {
      this._post({ kind: "error", text: `rename failed: ${err.message}` });
    }
  }

  /**
   * Delete a picked session: `cc session delete --force` removes the CLI
   * transcript, and the shared IDE index entry is pruned so the other IDE's
   * picker stops offering it. Tabs pointing at the id lose their resume id
   * (otherwise the next message would --resume a deleted session).
   */
  async _deleteSession(s) {
    const proceed = await this.vscode.window.showWarningMessage(
      `Delete session ${s.id}? Its saved transcript is removed. This cannot be undone.`,
      { modal: true },
      "Delete",
    );
    if (proceed !== "Delete") return;
    const { deleteCliSession } = require("./session-list");
    const { removeIdeSessionRecord } = require("./ide-session-index");
    const folders = this.vscode.workspace.workspaceFolders || [];
    const cliDeleted = await deleteCliSession({
      command: this._cliCommand(),
      id: s.id,
      cwd: folders[0]?.uri?.fsPath,
    });
    let indexDeleted = false;
    try {
      indexDeleted = removeIdeSessionRecord(s.id);
    } catch {
      /* index prune is best-effort */
    }
    for (const conv of this._convs.list()) {
      if (conv.sessionId === s.id) this._convs.setSessionId(conv.id, null);
    }
    this._persistTabs();
    this._post({
      kind: "info",
      text:
        cliDeleted || indexDeleted
          ? `deleted session ${s.id}`
          : `could not delete ${s.id} (not found in CLI store or IDE index)`,
    });
  }

  /**
   * /auto · /bypass · /normal — switch the ACTIVE conversation's approval mode
   * (Claude-Code auto-accept/bypass parity). The `--permission-mode` flag is
   * spawn-time, so a live child is stopped here; the next message respawns it
   * with the new mode, resuming this conversation's session id so context
   * carries over. Unknown modes are reported and ignored (no flag = default).
   */
  _setMode(mode) {
    const LABELS = {
      default: "normal approvals",
      acceptEdits: "auto-accept edits",
      bypassPermissions: "bypass all approvals",
    };
    if (!Object.prototype.hasOwnProperty.call(LABELS, mode)) {
      this._post({ kind: "info", text: `unknown mode "${mode}"` });
      return;
    }
    const conv = this._activeConv();
    this._convs.setMode(conv.id, mode);
    conv.modeRequestId = null; // invalidate any late ACK from the old child
    conv.modeStatus = "pending";
    conv.modeError = "";
    const restarted = !!conv.session?.running || !!conv.stoppingSession;
    if (restarted) {
      this._stopSession(conv, { requireConfirmation: true });
    }
    this._updateModeStatus();
    this._post({
      kind: "info",
      text: `approval mode requested → ${LABELS[mode]} (waiting for CLI confirmation on your next message)`,
    });
    this._persistTabs();
  }

  /**
   * /think · /ultrathink · /think-off — toggle Anthropic extended thinking for
   * the ACTIVE conversation. Like the approval mode, the flag is spawn-time, so
   * a live child is stopped and the next message respawns with it (session id
   * preserved). Non-Anthropic providers ignore the flag.
   */
  _setThinking(level) {
    const LABELS = {
      off: "off",
      on: "on",
      ultra: "ultra (max budget)",
    };
    if (!Object.prototype.hasOwnProperty.call(LABELS, level)) {
      this._post({ kind: "info", text: `unknown thinking level "${level}"` });
      return;
    }
    const conv = this._activeConv();
    this._convs.setThinking(conv.id, level);
    const restarted = !!conv.session?.running;
    if (restarted) {
      this._stopSession(conv);
    }
    this._post({
      kind: "info",
      text:
        `extended thinking → ${LABELS[level]}` +
        (restarted ? " (applies on your next message)" : ""),
    });
    this._persistTabs();
  }

  _setSessionModel(spec) {
    const conv = this._activeConv();
    let model;
    try {
      model = parseSessionModel(spec);
    } catch (error) {
      this._postFrom(conv.id, { kind: "error", text: error.message });
      return;
    }
    if (model === null) {
      this._postFrom(conv.id, {
        kind: "info",
        text: `Conversation model: ${conv.modelOverride || "connection default"}. Use /model <model-id> or /model --default. Global provider, endpoint and credentials are retained.`,
      });
      return;
    }
    conv.modelOverride = model;
    this._persistTabs();
    this._postFrom(conv.id, {
      kind: "info",
      text: `Conversation model → ${model || "connection default"}; applies to the next idle input. Running work continues with its current model. Other conversations are unaffected.`,
    });
  }

  _conversationLlm(conv, chatCfg) {
    // While a switch is pending, context inspection must describe the child
    // that is actually running rather than its next requested model.
    if (conv.session?.running && conv.sessionLlm) return conv.sessionLlm;
    return this._resolveChatLlm({
      provider: this._safeLlmSetting("provider", chatCfg.get("provider")),
      model:
        conv.modelOverride ||
        this._safeLlmSetting("model", chatCfg.get("model")),
    });
  }

  _setGoalCondition(spec) {
    const conv = this._activeConv();
    const value = String(spec || "").trim();
    if (!value) {
      this._post({
        kind: "info",
        text: conv.goalCondition
          ? `session goal: ${conv.goalCondition}`
          : "no session goal; use /goal <condition>",
      });
      return;
    }
    if (/^(clear|off|none)$/i.test(value)) {
      this._convs.setGoalCondition(conv.id, "");
      if (conv.session?.running) this._stopSession(conv);
      this._persistTabs();
      this._post({ kind: "info", text: "session goal cleared" });
      return;
    }
    this._convs.setGoalCondition(conv.id, value);
    if (conv.session?.running) {
      this._stopSession(conv);
    }
    this._persistTabs();
    this._post({
      kind: "info",
      text: `session goal set: ${value} (applies on the next message; /goal clear to drop)`,
    });
  }

  _setLoop(spec) {
    const conv = this._activeConv();
    const value = String(spec || "").trim();
    const old = this._loopTimers.get(conv.id);
    if (/^(stop|clear|off)$/i.test(value)) {
      this._stopLoop(conv.id);
      this._post({ kind: "info", text: "/loop stopped" });
      return;
    }
    const m = /^(?:(\d+(?:\.\d+)?)(s|m|h)\s+)?(.+)$/i.exec(value);
    if (!m || !m[3].trim()) {
      this._post({
        kind: "info",
        text: "usage: /loop [30s|5m|1h] <prompt> · /loop stop",
      });
      return;
    }
    const intervalMs = Math.min(
      24 * 60 * 60 * 1000,
      Math.max(
        1000,
        Number(m[1] || 300) *
          { s: 1000, m: 60000, h: 3600000 }[m[2]?.toLowerCase() || "s"],
      ),
    );
    const prompt = m[3].trim();
    if (old) this._stopLoop(conv.id);
    const loop = { timer: null, intervalMs, prompt };
    const submit = () =>
      this._handleMessage({
        type: "send",
        convId: conv.id,
        text: prompt,
        loopToken: loop,
      });
    loop.timer = setInterval(() => {
      if (!this._convs.has(conv.id) || this._loopTimers.get(conv.id) !== loop)
        return;
      this._handleMessage({ type: "switchTab", id: conv.id });
      submit();
    }, intervalMs);
    this._loopTimers.set(conv.id, loop);
    this._post({
      kind: "info",
      text: `/loop started: every ${m[1] || 300}${m[2] || "s"} · /loop stop to stop`,
    });
    submit();
  }

  /**
   * Reload after a Configure-LLM change. The LLM config is GLOBAL
   * (~/.chainlesschain/config.json), so EVERY spawned child holds the stale
   * provider/model/key until it respawns — a child started with bad config
   * keeps erroring even after you fix it (the "配置完还没用 / a new conversation
   * works" symptom). Stop all running children so each conversation's next
   * message respawns with the new config (session id preserved → context kept).
   */
  _reloadLlmConfig() {
    this._llmConfigProbe = null;
    // The model (hence its context-window size) may have changed — drop the
    // cached window so the next indicator refresh re-probes the CLI.
    this._ctxWindowCache = null;
    let affectedConversations = 0;
    for (const summary of this._convs.list()) {
      const conv = this._convs.get(summary.id);
      if (!conv) continue;
      this._invalidateAsync(conv);
      this._lastCallUsage.delete(conv.id);
      if (conv.session && conv.session.running) {
        this._stopSession(conv);
        affectedConversations++;
      }
    }
    this._post({
      kind: "info",
      text:
        "LLM config updated" +
        (affectedConversations
          ? ` — requested stop for ${affectedConversations} running conversation${affectedConversations === 1 ? "" : "s"}; the new connection applies to their next messages`
          : " — applies to new agent sessions"),
    });
  }

  /** Open a fresh conversation tab (becomes active); its child spawns on the
   * first message. `sessionId` resumes an existing session (reopen-closed);
   * null starts blank. No "reset" is posted, so other tabs stay buffered. */
  _openNewTab(sessionId = null, draftKey = null, modelOverride = "") {
    this._activeConv(); // ensure at least the bootstrap exists first
    const created = this._convs.create({ sessionId: sessionId || null });
    if (validSessionModel(modelOverride)) created.modelOverride = modelOverride;
    if (draftKey) created.draftKey = draftKey;
    this._rememberSessionId(sessionId || null);
    this._fileCache = null; // pick up files created since the last scan
    this._postTabs();
    this._restoreDraft(this._convs.active());
    if (sessionId) this._restoreTranscript(this._convs.active());
  }

  /** Reopen the most recently closed chat as a new tab, resuming its session. */
  _reopenInto(sessionId, draftKey = null, modelOverride = "") {
    this._openNewTab(sessionId, draftKey, modelOverride);
    this._post({
      kind: "info",
      text: sessionId
        ? `reopened closed chat — send a message to continue ${sessionId}`
        : "reopened a fresh chat",
    });
  }

  /** Cmd/Ctrl+Shift+Esc — reveal the panel and open a fresh conversation tab.
   * If the webview is not live yet (reveal races "ready"), the action is
   * queued and flushed in _onWebviewReady. */
  newConversation() {
    this.vscode.commands.executeCommand("chainlesschainIdeChat.focus");
    if (this._webviewReady && this.view) this._openNewTab();
    else this._pendingNewTab = true;
  }

  /** Open a persisted conversation while keeping the source tab live. */
  openSessionInNewTab(sessionId) {
    this._openNewTab(sessionId);
    this.vscode.commands.executeCommand("chainlesschainIdeChat.focus");
  }

  /** Save at a completed tool boundary before opening a fresh task context. */
  continueInNewConversation() {
    const conv = this._activeConv();
    if (conv.worklogHandoff) return;
    if (!conv.session?.running || !conv.worklogSupported) {
      this._post({
        kind: "error",
        text: "Continue with history needs a running session and a CLI supporting task worklogs. Send a message with the updated CLI first.",
      });
      return;
    }
    const requestId = `worklog-${crypto.randomUUID()}`;
    const timer = setTimeout(() => {
      if (conv.worklogHandoff?.requestId !== requestId) return;
      conv.worklogHandoff = null;
      this._postFrom(conv.id, {
        kind: "error",
        text: "Still waiting for the current tool/approval and saved task notes. Resolve the pending action, then retry the handoff.",
      });
    }, 60000);
    timer.unref?.();
    conv.worklogHandoff = { requestId, timer };
    if (!conv.session.sendEvent({ type: "worklog", request_id: requestId })) {
      clearTimeout(timer);
      conv.worklogHandoff = null;
      this._post({
        kind: "error",
        text: "Could not request saved task notes. The original conversation is retained.",
      });
    }
  }

  /** Cmd/Ctrl+Shift+T — reveal the panel and reopen the most recently closed
   * chat (resuming its session). No-op with a hint when none was closed. */
  reopenClosedSession() {
    if (!this._lastClosed) {
      this.vscode.window.showInformationMessage?.(
        "ChainlessChain: no recently-closed chat to reopen.",
      );
      return;
    }
    const sessionId = this._lastClosed.sessionId || null;
    const draftKey = this._lastClosed.draftKey || null;
    const modelOverride = this._lastClosed.modelOverride || "";
    this._lastClosed = null;
    this.vscode.commands.executeCommand("chainlesschainIdeChat.focus");
    if (this._webviewReady && this.view)
      this._reopenInto(sessionId, draftKey, modelOverride);
    else
      this._pendingReopen = {
        sessionId,
        ...(draftKey ? { draftKey } : {}),
        ...(modelOverride ? { modelOverride } : {}),
      };
  }

  /**
   * Pasted images arrive from the webview as data URLs; the CLI's stream
   * protocol takes file PATHS (same pipeline as `cc agent --image`), so each
   * one is validated in a worker and written asynchronously. Any rejected
   * attachment rejects the send, with no silently omitted images.
   */
  async _writeImageTemps(images, options) {
    return require("./image-attachments").writeImageTemps(images, options);
  }

  async _prepareImagesAndSend(message, conv) {
    const token = this._asyncToken(conv);
    const inputCancelRevision = conv.inputCancelRevision || 0;
    const pending = {};
    this._imagePreparation = pending;
    conv.preparingImages = true;
    const controller = new AbortController();
    conv.imagePreparationAbort = controller;
    let files = [];
    try {
      files = await this._writeImageTemps(message.images, {
        signal: controller.signal,
      });
      if ((conv.inputCancelRevision || 0) !== inputCancelRevision) {
        await Promise.allSettled(
          files.map((file) => require("fs/promises").unlink(file)),
        );
        throw new Error(
          "Input preparation was stopped; input was not dispatched",
        );
      }
      if (
        this._disposed ||
        this._convs.get(conv.id) !== conv ||
        conv._asyncToken !== token
      ) {
        await Promise.allSettled(
          files.map((file) => require("fs/promises").unlink(file)),
        );
        return false;
      }
      return this._sendMessage(message, files, conv);
    } catch (error) {
      this._postFrom(
        conv.id,
        { kind: "error", text: `Message not sent: ${error.message}` },
        token,
      );
      this._postFrom(
        conv.id,
        {
          kind: "sendRejected",
          convId: conv.id,
          text: message.text || "",
          images: message.images,
        },
        token,
      );
      return false;
    } finally {
      if (this._imagePreparation === pending) this._imagePreparation = null;
      conv.preparingImages = false;
      if (conv.imagePreparationAbort === controller)
        conv.imagePreparationAbort = null;
    }
  }

  _sendMessage(m, images, sendingConv, dispatch = null) {
    if (m.loopToken && this._loopTimers.get(sendingConv.id) !== m.loopToken)
      return false;
    const session = dispatch?.session || this._ensureSession(sendingConv);
    const auto = deriveTabTitle(m.text);
    if (auto && isDefaultTitle(sendingConv.title)) {
      this._convs.setTitle(sendingConv.id, auto);
      this._postTabs();
    }
    const id = sendingConv.id;
    if (images.length && !dispatch) {
      if (!this._imgTemps) this._imgTemps = new Map();
      this._imgTemps.set(id, (this._imgTemps.get(id) || []).concat(images));
    }
    const history =
      sendingConv.worklogSource && !sendingConv.worklogSourceSent
        ? sendingConv.worklogSource
        : null;
    const queuedBehindTurn = sendingConv.turnActive;
    const delivery =
      dispatch &&
      sendingConv.userDeliverySupported &&
      ["queue", "steer"].includes(m.delivery)
        ? m.delivery
        : null;
    const ok =
      images.length || history || dispatch || delivery
        ? session.sendEvent({
            type: "user",
            text: String(m.text || ""),
            images,
            ...(dispatch?.version === 1
              ? { client_message_id: dispatch.id }
              : {}),
            ...(history ? { worklog_session_id: history } : {}),
            ...(delivery ? { delivery } : {}),
          })
        : session.send(m.text);
    if (ok === true) {
      appendTranscript(
        sendingConv,
        {
          kind: "user",
          text: String(m.text || ""),
          clientMessageId: dispatch?.id || m.clientMessageId || null,
        },
        sendingConv._sessionToken,
      );
      if (!dispatch) this._postFrom(id, { kind: "sendAccepted" });
      else
        this._post({
          kind: "submissionDispatched",
          convId: id,
          draftKey: sendingConv.draftKey,
          clientMessageId: dispatch.id,
          receiptSupported: dispatch.version === 1,
          queuedBehindTurn,
          delivery,
        });
      if (history) sendingConv.worklogSourceSent = true;
      sendingConv.turnActive = true;
      this._postUserDelivery(sendingConv);
      if (!this._imgTurns) this._imgTurns = new Map();
      const turns = this._imgTurns.get(id) || [];
      turns.push(dispatch ? [] : images);
      this._imgTurns.set(id, turns);
    } else {
      this._pauseLoopForSessionReview(id);
      if (dispatch) {
        this._postFrom(id, {
          kind: "error",
          text: "Input delivery is unknown. Your saved input remains available; check acceptance before sending it again.",
        });
        return false;
      }
      this._postFrom(id, {
        kind: "error",
        text: "could not reach the agent process — is the `cc` CLI installed? (npm i -g chainlesschain — requires Node.js >= 22.12.0, or set chainlesschain.cli.path)",
      });
      this._postFrom(id, {
        kind: "sendRejected",
        convId: id,
        text: m.text || "",
        images: m.images || [],
      });
      if (images.length) this._cleanupImageTemps(id, images);
    }
    return ok === true;
  }

  /**
   * Delete the temp image files recorded for a conversation (or all of them
   * when convId is omitted, e.g. on dispose). Best-effort — a file the CLI
   * still holds open on Windows just stays until the next cleanup.
   */
  _cleanupImageTemps(convId, files) {
    const map = this._imgTemps;
    if (!map || map.size === 0) return;
    const fs = require("fs");
    const keys = convId != null ? [convId] : [...map.keys()];
    for (const k of keys) {
      const tracked = map.get(k) || [];
      const selected = files
        ? tracked.filter((file) => files.includes(file))
        : tracked;
      for (const file of selected) {
        try {
          fs.unlinkSync(file);
        } catch {
          /* already gone / still locked — best-effort */
        }
      }
      const remaining = tracked.filter((file) => !selected.includes(file));
      if (remaining.length) map.set(k, remaining);
      else map.delete(k);
    }
    if (files === undefined) {
      if (convId == null) this._imgTurns?.clear();
      else this._imgTurns?.delete(convId);
    }
  }

  _workspaceMentionRoots() {
    return (this.vscode.workspace?.workspaceFolders || [])
      .map((folder) => folder?.uri?.fsPath || "")
      .filter(Boolean);
  }

  _disposeMentionDisposables() {
    for (const disposable of this._mentionDisposables.splice(0)) {
      try {
        disposable?.dispose?.();
      } catch {
        // Best effort during extension-host shutdown.
      }
    }
  }

  /** Create the metadata-only index and subscribe to incremental VFS events. */
  _workspaceMentionIndex() {
    const roots = this._workspaceMentionRoots();
    const trusted = this.vscode.workspace?.isTrusted !== false;
    const key = JSON.stringify({ roots, trusted });
    if (this._mentionIndex && key === this._mentionWorkspaceKey) {
      return this._mentionIndex;
    }
    this._disposeMentionDisposables();
    this._mentionWorkspaceKey = key;
    this._mentionIndex = new WorkspaceMentionIndex({ roots, trusted });
    this._fileCache = null;
    const workspace = this.vscode.workspace || {};
    if (trusted && typeof workspace.createFileSystemWatcher === "function") {
      const watcher = workspace.createFileSystemWatcher("**/*");
      const apply = (uri, remove) => {
        const absolutePath = uri?.fsPath || "";
        if (!absolutePath) return;
        if (remove) this._mentionIndex?.removePath(absolutePath);
        else if (!this._mentionIndex?.upsertPath(absolutePath))
          this._mentionIndex?.touchWorkspace();
      };
      this._mentionDisposables.push(
        watcher,
        watcher.onDidCreate?.((uri) => apply(uri, false)),
        watcher.onDidChange?.((uri) => apply(uri, false)),
        watcher.onDidDelete?.((uri) => apply(uri, true)),
      );
    }
    if (typeof workspace.onDidChangeWorkspaceFolders === "function") {
      this._mentionDisposables.push(
        workspace.onDidChangeWorkspaceFolders(() => {
          this._mentionWorkspaceKey = "";
          this._fileCache = null;
          this._mentionIndex?.cancelActive();
        }),
      );
    }
    if (typeof workspace.onDidGrantWorkspaceTrust === "function") {
      this._mentionDisposables.push(
        workspace.onDidGrantWorkspaceTrust(() => {
          this._mentionWorkspaceKey = "";
          this._fileCache = null;
        }),
      );
    }
    return this._mentionIndex;
  }

  async _primeWorkspaceFileIndex(index, ticket) {
    const TTL_MS = 30_000;
    if (this._fileCache && Date.now() - (this._fileCacheAt || 0) > TTL_MS) {
      this._fileCache = null;
      this._fileCacheApplied = null;
    }
    if (!this._fileCache) {
      this._fileCacheAt = Date.now();
      this._fileCache = Promise.resolve()
        .then(() => {
          if (this.vscode.workspace?.isTrusted === false) return [];
          return this.vscode.workspace.findFiles(
            "**/*",
            "**/{node_modules,.git,dist,build,out,coverage}/**",
            100_000,
          );
        })
        .then((uris) => (uris || []).map((uri) => uri?.fsPath || ""))
        .catch(() => []);
    }
    const paths = await this._fileCache;
    if (!ticket || index.isCurrent(ticket)) {
      if (this._fileCacheApplied !== this._fileCache) {
        index.replacePaths(paths);
        this._fileCacheApplied = this._fileCache;
      }
      if (ticket) index.refreshTicket(ticket);
    }
  }

  async _fetchWorkspaceSymbols(prefix) {
    const query = String(prefix || "").trim();
    if (query.length < 2 || this.vscode.workspace?.isTrusted === false)
      return [];
    try {
      return (
        (await this.vscode.commands.executeCommand(
          "vscode.executeWorkspaceSymbolProvider",
          query,
        )) || []
      );
    } catch {
      return [];
    }
  }

  /** Compatibility helper used by focused tests and non-webview callers. */
  async _listWorkspaceFiles(prefix) {
    const index = this._workspaceMentionIndex();
    const ticket = index.beginQuery();
    await this._primeWorkspaceFileIndex(index, ticket);
    if (!index.isCurrent(ticket)) return [];
    return index.queryFiles(prefix, 20);
  }

  /** Compatibility helper: safely format only symbols inside trusted roots. */
  async _listWorkspaceSymbols(prefix) {
    const symbols = await this._fetchWorkspaceSymbols(prefix);
    const roots = this._workspaceMentionRoots();
    const { symbolKindLabel } = require("./symbol-mentions");
    const out = [];
    for (const symbol of symbols) {
      const relative = relativeToRoots(
        symbol?.location?.uri?.fsPath || "",
        roots,
      );
      if (!relative || !symbol?.name) continue;
      out.push({
        label: `${symbolKindLabel(symbol.kind)} ${symbol.name} · ${relative}`,
        value: relative,
      });
      if (out.length >= 8) break;
    }
    return out;
  }

  /**
   * One versioned query across file + symbol metadata. A newer query cancels
   * the prior generation; a workspace mutation invalidates the captured
   * revision. Only commit()'s current ticket is allowed to reach the webview.
   */
  async _queryWorkspaceMentions(prefix) {
    const index = this._workspaceMentionIndex();
    const ticket = index.beginQuery();
    await this._primeWorkspaceFileIndex(index, ticket);
    if (!index.isCurrent(ticket)) return null;
    const symbols = await this._fetchWorkspaceSymbols(prefix);
    if (!index.isCurrent(ticket)) return null;
    const { symbolKindLabel } = require("./symbol-mentions");
    if (
      !index.replaceSymbols(
        ticket,
        symbols.map((symbol) => ({
          ...symbol,
          kindLabel: symbolKindLabel(symbol?.kind),
        })),
      )
    ) {
      return null;
    }
    const result = index.query(ticket, prefix, 200);
    return index.commit(ticket, result) ? result : null;
  }

  /**
   * `/cost` + `/context` — run the CLI introspection command for THIS panel's
   * session and render its text (mirrors `/sessions` deferring to the CLI;
   * avoids duplicating pricing / context-window math in the webview). Needs a
   * persisted session id, so it's a no-op with a hint before the first turn.
   */
  async _runIntrospect(kind, page = "") {
    const conv = this._activeConv();
    const convId = conv.id;
    const asyncToken = this._asyncToken(conv);
    const sessionToken = conv._sessionToken;
    const current = () =>
      this._convs.get(convId) === conv && conv._sessionToken === sessionToken;
    const id = conv.sessionId;
    if (!id) {
      this._postFrom(
        convId,
        {
          kind: "info",
          text: `/${kind}: send a message first — no session yet.`,
        },
        asyncToken,
      );
      return;
    }
    const introspect = require("./introspect-commands");
    const folders = this.vscode.workspace.workspaceFolders || [];
    const cwd = folders[0]?.uri?.fsPath || process.cwd();
    const chatCfg = this.vscode.workspace.getConfiguration(
      "chainlesschain.chat",
    );
    const bridgeEnv =
      typeof this.opts.getBridgeEnv === "function"
        ? this.opts.getBridgeEnv()
        : {};
    if (
      (kind === "requests" ||
        kind === "task-history" ||
        kind === "agent-center") &&
      !/^[1-9]\d{0,5}$/.test(page || "1")
    ) {
      this._postFrom(
        convId,
        { kind: "info", text: "Use /" + kind + " 1 to 999999." },
        asyncToken,
      );
      return;
    }
    const statusQuery =
      kind === "task-history" ||
      kind === "agent-center" ||
      kind === "mcp-tasks";
    const lastSync = () => {
      const stamp = conv._statusSync?.[kind];
      return statusQuery
        ? " · last successful local read " +
            (stamp?.session === id ? stamp.time : "unknown")
        : "";
    };
    const args =
      kind === "mcp-tasks"
        ? ["mcp", "tasks", "list", "--session", id, "--summary"]
        : kind === "requests" ||
            kind === "task-history" ||
            kind === "agent-center"
          ? [
              "context",
              id,
              kind === "requests"
                ? "--request-page"
                : kind === "agent-center"
                  ? "--agent-center"
                  : "--task-page",
              String(page || 1),
            ]
          : introspect.buildIntrospectArgs(
              kind,
              id,
              this._conversationLlm(conv, chatCfg),
            );
    try {
      const options = {
        command: this._cliCommand(),
        args,
        cwd,
        env: {
          ...process.env,
          ...bridgeEnv,
          ...configuredVscodeContextMemoryAuthority(this.vscode).cliEnvironment,
        },
      };
      let result;
      if (typeof this.opts.deps?.runCliResult === "function") {
        result = await this.opts.deps.runCliResult(options);
      } else if (typeof this.opts.deps?.runCliText === "function") {
        const text = await this.opts.deps.runCliText(options);
        result = { ok: true, text: String(text || "") };
      } else {
        result = await introspect.runCliResult(options);
      }
      if (!current()) return;
      if (result?.ok === true) {
        if (statusQuery && result.text) {
          conv._statusSync ??= {};
          conv._statusSync[kind] = {
            session: id,
            time: new Date().toISOString(),
          };
        }
        this._postFrom(
          convId,
          {
            kind: "pre",
            text: result.text || `/${kind}: (no output)`,
          },
          asyncToken,
        );
        return;
      }
      const detail = result?.timedOut
        ? `/${kind} timed out`
        : result?.text || result?.error || `/${kind} failed`;
      this._postFrom(
        convId,
        { kind: "error", text: String(detail) + lastSync() },
        asyncToken,
      );
    } catch (err) {
      if (!current()) return;
      this._postFrom(
        convId,
        {
          kind: "error",
          text: `/${kind} failed: ${err?.message || err}` + lastSync(),
        },
        asyncToken,
      );
    }
  }

  _validateCliSlashArgs(command, args) {
    if (command === "changelog") return null;
    if (command === "init") {
      const templates = new Set([
        "code-project",
        "data-science",
        "devops",
        "medical-triage",
        "agriculture-expert",
        "general-assistant",
        "ai-media-creator",
        "ai-doc-creator",
        "empty",
      ]);
      const flags = new Set(["--force", "--memory", "--yes", "-y", "--bare"]);
      for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (flags.has(arg)) continue;
        const inlineTemplate = /^--template=(.+)$/.exec(arg);
        if (inlineTemplate) {
          if (!templates.has(inlineTemplate[1])) {
            return `unknown /init template "${inlineTemplate[1]}"`;
          }
          continue;
        }
        if (arg === "--template" || arg === "-t") {
          const template = args[i + 1];
          if (!templates.has(template)) {
            return `unknown /init template "${template || ""}"`;
          }
          i += 1;
          continue;
        }
        return (
          `unsupported /init argument "${arg}". ` +
          "Use --force, --memory, --yes, --bare, or --template <name>."
        );
      }
      return null;
    }
    if (command === "plugin") {
      if (args.length === 0) return null;
      const defaultListFlags = new Set(["--enabled", "--json"]);
      if (args[0].startsWith("-")) {
        return args.every((arg) => defaultListFlags.has(arg))
          ? null
          : "/plugin list only accepts --enabled and --json in chat.";
      }
      const [subcommand, ...rest] = args;
      const onlyFlags = (allowed) => rest.every((arg) => allowed.has(arg));
      const onePositionalAndJson = () => {
        let positional = 0;
        for (const arg of rest) {
          if (arg === "--json") continue;
          if (arg.startsWith("-")) return false;
          positional += 1;
        }
        return positional === 1;
      };
      if (subcommand === "list") {
        return onlyFlags(defaultListFlags)
          ? null
          : "/plugin list only accepts --enabled and --json in chat.";
      }
      if (["registry", "summary", "installed"].includes(subcommand)) {
        return onlyFlags(new Set(["--json"]))
          ? null
          : `/plugin ${subcommand} only accepts --json in chat.`;
      }
      if (["info", "search"].includes(subcommand)) {
        return onePositionalAndJson()
          ? null
          : `/plugin ${subcommand} requires one name/query and optional --json.`;
      }
      if (subcommand === "options") {
        return onePositionalAndJson()
          ? null
          : "/plugin options is read-only in chat: use one plugin name and optional --json; run --set/--scope in a terminal.";
      }
      if (subcommand === "monitors") {
        return onlyFlags(new Set(["--json"]))
          ? null
          : "/plugin monitors is list-only in chat: --run/--seconds must be run explicitly in a terminal.";
      }
      if (subcommand === "browse") {
        let queryCount = 0;
        let registryCount = 0;
        for (let i = 0; i < rest.length; i += 1) {
          const arg = rest[i];
          if (arg === "--json") continue;
          if (arg === "--registry") {
            const value = rest[i + 1];
            if (!value || value.startsWith("-")) {
              return "/plugin browse requires --registry <url>.";
            }
            registryCount += 1;
            i += 1;
            continue;
          }
          if (/^--registry=.+/.test(arg)) {
            registryCount += 1;
            continue;
          }
          if (arg.startsWith("-")) {
            return "/plugin browse only accepts an optional query, --registry <url>, and --json in chat; use tokens or insecure registries explicitly in a terminal.";
          }
          queryCount += 1;
        }
        return registryCount === 1 && queryCount <= 1
          ? null
          : "/plugin browse requires exactly one --registry <url> and at most one query.";
      }
      return (
        `/${command} "${subcommand}" changes local plugin state and is not ` +
        "available from chat; run it explicitly in a terminal."
      );
    }
    return `unsupported panel CLI command: ${command}`;
  }

  async _runCliCommand(command, rawArgs = "") {
    const conv = this._activeConv();
    const convId = conv.id;
    const asyncToken = this._asyncToken(conv);
    const name = String(command || "").trim();
    const def = COMMAND_DEFS.find(
      (item) => item.route === "cli" && item.command === name,
    );
    if (!def) {
      this._postFrom(convId, {
        kind: "error",
        text: `unsupported panel CLI command: ${name || "(empty)"}`,
      });
      return false;
    }
    if (typeof rawArgs === "string" && rawArgs.length > 8192) {
      this._postFrom(convId, {
        kind: "error",
        text: `/${name}: arguments are too long`,
      });
      return false;
    }
    const parsed = Array.isArray(rawArgs)
      ? { args: rawArgs.map((arg) => String(arg)), error: null }
      : splitSlashArgs(rawArgs);
    if (parsed.error || parsed.args.length > 64) {
      this._postFrom(convId, {
        kind: "error",
        text: `/${name}: ${parsed.error || "too many arguments"}`,
      });
      return false;
    }
    const validationError = this._validateCliSlashArgs(name, parsed.args);
    if (validationError) {
      this._postFrom(convId, { kind: "error", text: validationError });
      return false;
    }

    const introspect = require("./introspect-commands");
    const folders = this.vscode.workspace.workspaceFolders || [];
    const cwd = folders[0]?.uri?.fsPath || process.cwd();
    const bridgeEnv =
      typeof this.opts.getBridgeEnv === "function"
        ? this.opts.getBridgeEnv()
        : {};
    const options = {
      command: this._cliCommand(),
      args: [name, ...parsed.args],
      cwd,
      env: {
        ...process.env,
        ...bridgeEnv,
        ...configuredVscodeContextMemoryAuthority(this.vscode).cliEnvironment,
      },
    };
    try {
      let result;
      if (typeof this.opts.deps?.runCliResult === "function") {
        result = await this.opts.deps.runCliResult(options);
      } else if (typeof this.opts.deps?.runCliText === "function") {
        const text = await this.opts.deps.runCliText(options);
        result = { ok: true, text: String(text || "") };
      } else {
        result = await introspect.runCliResult(options);
      }
      if (result?.ok === true) {
        this._postFrom(
          convId,
          {
            kind: "pre",
            text: result.text || `/${name}: (no output)`,
          },
          asyncToken,
        );
        return true;
      }
      const detail = result?.timedOut
        ? `/${name} timed out`
        : result?.text || result?.error || `/${name} failed`;
      this._postFrom(
        convId,
        { kind: "error", text: String(detail) },
        asyncToken,
      );
      return false;
    } catch (err) {
      this._postFrom(
        convId,
        {
          kind: "error",
          text: `/${name} failed: ${err?.message || err}`,
        },
        asyncToken,
      );
      return false;
    }
  }

  _runSessionSlashCommand(command, rawArgs = "") {
    const conv = this._activeConv();
    const name = String(command || "")
      .trim()
      .replace(/^\/+/, "");
    const def = COMMAND_DEFS.find(
      (item) => item.route === "session" && item.command === name,
    );
    if (!def) {
      this._postFrom(conv.id, {
        kind: "error",
        text: `unsupported session command: /${name || "(empty)"}`,
      });
      return false;
    }
    const args = String(rawArgs || "").trim();
    if (args.length > 4096) {
      this._postFrom(conv.id, {
        kind: "error",
        text: `/${name}: arguments are too long`,
      });
      return false;
    }
    let session;
    try {
      session = this._ensureSession();
    } catch (err) {
      this._postFrom(conv.id, {
        kind: "error",
        text: `/${name}: could not start the agent session: ${err?.message || err}`,
      });
      return false;
    }
    if (!Array.isArray(conv.sessionSlashCommands)) {
      if (!Array.isArray(conv.unconfirmedSessionSlashCommands)) {
        conv.unconfirmedSessionSlashCommands = [];
      }
      conv.unconfirmedSessionSlashCommands.push(name);
    } else if (!conv.sessionSlashCommands.includes(name)) {
      this._postFrom(conv.id, {
        kind: "error",
        text:
          `/${name} is not supported by the installed cc CLI. ` +
          "Upgrade the CLI and retry.",
      });
      return false;
    }
    const requestId = `slash-${
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : crypto.randomBytes(12).toString("hex")
    }`;
    let ok = false;
    try {
      ok = session.sendEvent({
        type: "slash_command",
        request_id: requestId,
        command: name,
        args,
      });
    } catch {
      ok = false;
    }
    if (!ok) {
      const pending = conv.unconfirmedSessionSlashCommands;
      const index = Array.isArray(pending) ? pending.lastIndexOf(name) : -1;
      if (index >= 0) pending.splice(index, 1);
      this._postFrom(conv.id, {
        kind: "error",
        text: `/${name}: could not reach the agent session`,
      });
    }
    return ok;
  }

  /**
   * Refresh the persistent context-window indicator for a conversation.
   *
   * Fast path (no process spawn): the live context size IS the last LLM
   * call's usage (recorded from token_usage events in _makeOnEvent), so once
   * the model's window size is known the status is computed locally. The old
   * behavior — cold-spawning `cc context <id> --json` after EVERY turn — cost
   * seconds per turn on Windows for numbers the stream already carries.
   *
   * Slow path (first turn per model, or no usage events from this provider):
   * ask the CLI as before and cache the window it reports, keyed by the
   * panel's provider/model settings (dropped on any LLM reconfigure).
   *
   * Best-effort: never throws, silently skips when there's no session id, when
   * disabled via `chainlesschain.chat.contextIndicator`, or when the
   * conversation stops being the active tab before the result lands.
   */
  _refreshContextStatus(convId) {
    const conv = this._convs.get(convId);
    if (!conv) return;
    const asyncToken = this._asyncToken(conv);
    const sessionToken = conv._sessionToken;
    const id = conv?.sessionId;
    if (!id) return;
    const chatCfg = this.vscode.workspace.getConfiguration(
      "chainlesschain.chat",
    );
    if (chatCfg.get("contextIndicator") === false) return;
    const contextUsageThreshold = Math.max(
      0,
      Math.min(100, Number(chatCfg.get("contextUsageThreshold")) || 0),
    );
    const introspect = require("./introspect-commands");
    const { model, provider, baseUrl } = this._conversationLlm(conv, chatCfg);
    const cacheKey = JSON.stringify([provider, model, baseUrl]);
    const usage = this._lastCallUsage.get(convId);
    const requestStatus = introspect.contextStatusFromUsage(
      usage,
      usage?.contextWindow,
    );
    const visible = (status) =>
      status && Number(status.pct) >= contextUsageThreshold;
    if (visible(requestStatus)) {
      this._postFrom(
        convId,
        {
          kind: "ctxStatus",
          ...requestStatus,
          source: "provider",
          windowSource: usage.windowSource,
        },
        asyncToken,
      );
      return;
    }
    if (usage && this._ctxWindowCache?.key === cacheKey) {
      const status = introspect.contextStatusFromUsage(
        usage,
        this._ctxWindowCache.window,
      );
      if (visible(status)) {
        this._postFrom(
          convId,
          { kind: "ctxStatus", ...status, source: "provider" },
          asyncToken,
        );
        return;
      }
    }
    const runText = this.opts.deps?.runCliText || introspect.runCliText;
    const folders = this.vscode.workspace.workspaceFolders || [];
    const cwd = folders[0]?.uri?.fsPath || process.cwd();
    const bridgeEnv =
      typeof this.opts.getBridgeEnv === "function"
        ? this.opts.getBridgeEnv()
        : {};
    const args = introspect.buildIntrospectArgs("context", id, {
      model,
      provider,
      json: true,
    });
    Promise.resolve(
      runText({
        command: this._cliCommand(),
        args,
        cwd,
        env: {
          ...process.env,
          ...bridgeEnv,
          ...configuredVscodeContextMemoryAuthority(this.vscode).cliEnvironment,
        },
        timeoutMs: 10000,
      }),
    ).then(
      (text) => {
        const status = introspect.parseContextStatus(text);
        if (!status) return;
        if (
          this._convs.get(convId)?._asyncToken !== asyncToken ||
          conv._sessionToken !== sessionToken
        )
          return;
        // Remember the window so later turns derive the status locally.
        this._ctxWindowCache = { key: cacheKey, window: status.window };
        const live = introspect.contextStatusFromUsage(
          this._lastCallUsage.get(convId),
          status.window,
        );
        if (!visible(live || status)) return;
        this._postFrom(
          convId,
          {
            kind: "ctxStatus",
            ...(live || status),
            source: live ? "provider" : "estimate",
          },
          asyncToken,
        );
      },
      () => {},
    );
  }

  /**
   * `/rewind` — list this session's auto-checkpoints (the agent snapshots the
   * work tree before each mutating tool, cc >= 0.162.70), let the user pick one
   * in a native QuickPick, and `cc checkpoint restore` it (current state is
   * auto-snapshotted first). Scoped to the panel's session id so it only offers
   * THIS conversation's checkpoints. No-op with a hint before the first turn.
   */
  async _rewind() {
    const conv = this._activeConv();
    const id = conv?.sessionId || this._storedSessionId();
    if (!id) {
      this._post({
        kind: "info",
        text: "/rewind: send a message first — no session yet.",
      });
      return;
    }
    if (conv?.turnActive) {
      this._post({
        kind: "info",
        text: "/rewind: stop the active turn before opening the checkpoint timeline.",
      });
      return;
    }
    const rewind = this.opts.deps?.rewind || require("./rewind-commands");
    const folders = this.vscode.workspace.workspaceFolders || [];
    const cwd = folders[0]?.uri?.fsPath || process.cwd();
    const bridgeEnv =
      typeof this.opts.getBridgeEnv === "function"
        ? this.opts.getBridgeEnv()
        : {};
    const env = { ...process.env, ...bridgeEnv };
    const command = this._cliCommand();
    const projected = await rewind.runCliJson({
      command,
      args: rewind.buildTimelineArgs(id),
      cwd,
      env,
    });
    const timeline = projected.ok
      ? rewind.parseTimelineProjection(projected.data)
      : null;
    if (timeline) {
      await this._runCheckpointTimeline({
        conv,
        id,
        timeline,
        rewind,
        command,
        cwd,
        env,
      });
      return;
    }

    // Compatibility for an older installed CLI that predates `checkpoint
    // timeline`. The canonical path above is always used when advertised.
    const listed = await rewind.runCliJson({
      command,
      args: rewind.buildListArgs(id),
      cwd,
      env,
    });
    if (!listed.ok || !Array.isArray(listed.data) || listed.data.length === 0) {
      this._post({
        kind: "info",
        text:
          "/rewind: no checkpoints for this session yet — they're created " +
          "automatically before file edits (needs cc >= 0.162.70).",
      });
      return;
    }
    const pick = await this.vscode.window.showQuickPick(
      listed.data.map(rewind.toQuickPickItem),
      {
        placeHolder:
          "Rewind the work tree to which checkpoint? (a diff preview opens before you confirm)",
      },
    );
    if (!pick) return;
    const cpId = pick.id || pick.label;
    // Preview the diff BEFORE restoring — the old flow restored on pick with no
    // way to see what would change. Show `checkpoint show --diff` in a
    // read-only editor tab, then confirm in a modal (Cancel = no write).
    const shown = await rewind.runCliJson({
      command,
      args: rewind.buildShowDiffArgs(id, cpId),
      cwd,
      env,
    });
    const previewText = shown.ok ? rewind.formatDiffPreview(shown.data) : "";
    if (previewText) {
      try {
        const doc = await this.vscode.workspace.openTextDocument({
          content:
            `# Restore preview — ${cpId}\n` +
            `# (changes that would be reverted; nothing written until you confirm)\n\n` +
            previewText,
          language: "diff",
        });
        await this.vscode.window.showTextDocument(doc, { preview: true });
      } catch {
        /* preview is best-effort — the confirm modal still gates the write */
      }
    }
    const proceed = await this.vscode.window.showWarningMessage(
      `Restore the work tree to ${cpId}? Your current state is snapshotted first, so this is undoable.`,
      { modal: true },
      "Restore",
    );
    if (proceed !== "Restore") {
      this._post({
        kind: "info",
        text: `/rewind: cancelled — nothing restored`,
      });
      return;
    }
    const restored = await rewind.runCliJson({
      command,
      args: rewind.buildRestoreArgs(id, cpId),
      cwd,
      env,
    });
    if (restored.ok) {
      const n = rewind.restoredCount(restored.data);
      this._post({
        kind: "info",
        text:
          `↩ rewound to ${pick.label}` +
          (typeof n === "number" ? ` — ${n} file(s) restored` : ""),
      });
    } else {
      this._post({
        kind: "error",
        text: `/rewind failed: ${restored.error || "unknown error"}`,
      });
    }
  }

  async _runCheckpointTimeline({
    conv,
    id,
    timeline,
    rewind,
    command,
    cwd,
    env,
  }) {
    if (!timeline.entries.length) {
      this._post({
        kind: "info",
        text: "/rewind: this session has no persisted timeline entries yet.",
      });
      return;
    }
    const generation = this._asyncToken(conv);
    const pickedTurn = await this.vscode.window.showQuickPick(
      timeline.entries.map(rewind.toTimelineQuickPickItem),
      {
        placeHolder:
          "Checkpoint timeline — choose a turn (coverage and irreversible effects are shown)",
      },
    );
    if (!pickedTurn) return;
    const entry = timeline.entries.find(
      (candidate) => candidate.turnId === pickedTurn.turnId,
    );
    if (!entry) return;
    const pickedAction = await this.vscode.window.showQuickPick(
      rewind.timelineActionItems(entry),
      { placeHolder: `Action at ${entry.turnId}` },
    );
    if (!pickedAction?.submission) return;

    const previewed = await rewind.runCliJson({
      command,
      args: rewind.buildTimelineActionArgs(pickedAction.submission, {
        preview: true,
        confirm: false,
      }),
      cwd,
      env,
    });
    const preview = previewed.ok
      ? rewind.parseTimelineActionResult(previewed.data)
      : null;
    if (!preview || !preview.ok) {
      this._post({
        kind: "error",
        text: `/rewind preview failed: ${preview?.code || previewed.error || "unsupported response"}`,
      });
      return;
    }
    const confirmationSubmission = preview.confirmationSubmission;
    const previewText = rewind.formatTimelinePreview(preview);
    if (previewText) {
      try {
        const doc = await this.vscode.workspace.openTextDocument({
          content: previewText,
          language: "markdown",
        });
        await this.vscode.window.showTextDocument(doc, { preview: true });
      } catch {
        /* the confirmation picker below still gates the CLI write */
      }
    }
    const excludedPaths = preview.excludedPaths || [];
    const irreversibleSideEffects = preview.irreversibleSideEffects || [];
    const riskDetails = [
      excludedPaths.length
        ? ` Excluded paths: ${excludedPaths.join(", ")}.`
        : "",
      irreversibleSideEffects.length
        ? ` Irreversible side effects: ${irreversibleSideEffects.join(", ")}.`
        : "",
    ].join("");
    const confirmationDetail =
      riskDetails.trim() || "No additional risks reported.";
    const proceed = await this.vscode.window.showQuickPick(
      [
        {
          label: "Confirm action",
          description: `${pickedAction.label} at ${entry.turnId}`,
          detail: confirmationDetail,
          confirmed: true,
        },
        {
          label: "Cancel",
          description: "No changes will be made",
          confirmed: false,
        },
      ],
      {
        title: `Confirm ${pickedAction.label} at ${entry.turnId}`,
        placeHolder: confirmationDetail,
        ignoreFocusOut: true,
      },
    );
    if (proceed?.confirmed !== true) {
      this._post({
        kind: "info",
        text: "/rewind: cancelled — no changes made",
      });
      return;
    }

    // The preview belongs to one tab/session generation. A switch, restart or
    // new turn invalidates it before CLI confirmation even gets a chance to do
    // its own revision CAS.
    if (
      this._convs.get(conv.id) !== conv ||
      conv.sessionId !== id ||
      conv._asyncToken !== generation ||
      conv.turnActive
    ) {
      this._post({
        kind: "error",
        text: "/rewind: timeline became stale in the panel; reopen it.",
      });
      return;
    }
    this._stopSession(conv);
    const executed = await rewind.runCliJson({
      command,
      args: rewind.buildTimelineActionArgs(confirmationSubmission, {
        preview: false,
        confirm: true,
      }),
      cwd,
      env,
      timeoutMs: 60000,
    });
    const result = executed.ok
      ? rewind.parseTimelineActionResult(executed.data)
      : null;
    if (!result || !result.ok) {
      this._post({
        kind: "error",
        text: `/rewind failed: ${result?.code || executed.error || "unsupported response"}`,
      });
      return;
    }

    const branchId = result.result?.branch?.branchSessionId;
    const changesConversation = [
      "restore-conversation",
      "restore-both",
      "summary-from",
      "summary-to",
    ].includes(result.action);
    if (branchId) this.resumeSessionId(branchId);
    else if (changesConversation) this.resumeSessionId(id);
    this._post({
      kind: "info",
      text:
        `✓ ${pickedAction.label} completed at ${entry.turnId}` +
        (branchId ? ` — branch ${branchId} is ready` : ""),
    });
  }

  /**
   * "Insert at Cursor" from a chat code block: splice the snippet into the
   * active editor at the caret, replacing a non-empty selection. The webview
   * has focus when the button is clicked, but `activeTextEditor` keeps
   * pointing at the last-focused text editor; fall back to the first visible
   * one. Best-effort with a panel hint when there is nowhere to insert.
   */
  _insertCodeAtCursor(code) {
    if (!code) return;
    const win = this.vscode.window || {};
    const editor = win.activeTextEditor || (win.visibleTextEditors || [])[0];
    if (!editor) {
      this._post({
        kind: "info",
        text: "insert: no editor open — open a file first, then click Insert again",
      });
      return;
    }
    const fail = () =>
      this._post({
        kind: "info",
        text: "insert failed — the editor rejected the edit (read-only file?)",
      });
    Promise.resolve(
      editor.edit((eb) => {
        const sel = editor.selection;
        if (sel && !sel.isEmpty) eb.replace(sel, code);
        else if (sel) eb.insert(sel.active, code);
      }),
    ).then((ok) => {
      if (!ok) fail();
    }, fail);
  }

  /**
   * Called after the Configure-LLM wizard. The LLM config is GLOBAL, so EVERY
   * tab's running child holds the stale provider/model/key — delegate to
   * _reloadLlmConfig, which stops ALL of them (not just the active tab, whose
   * child was the only one the old code restarted, leaving background tabs
   * erroring on the old config).
   */
  onLlmConfigured() {
    this._reloadLlmConfig();
  }

  async _probeLlmConfiguration(view) {
    const token = {};
    this._llmConfigProbe = token;
    const current = () => this.view === view && this._llmConfigProbe === token;
    let state;
    try {
      const deps = this.opts.deps || {};
      if (deps.getLlmConfigurationState) {
        state = await deps.getLlmConfigurationState({
          command: this._cliCommand(),
        });
      } else if (deps.getConfiguredProvider) {
        // Preserve the existing embedding/test seam; production uses the
        // explicit three-state contract below.
        const provider = await deps.getConfiguredProvider({
          command: this._cliCommand(),
        });
        state = { status: provider ? "configured" : "unconfigured" };
      } else {
        state = await require("../llm-config").getLlmConfigurationState({
          command: this._cliCommand(),
        });
      }
    } catch {
      state = { status: "unavailable" };
    }
    if (!current()) return;
    try {
      if (state?.status === "unconfigured") {
        this._post({ kind: "setup", reason: "" });
      } else if (state?.status !== "configured") {
        this._post({
          kind: "info",
          text: "LLM configuration could not be read. Check CLI diagnostics and the configuration file before changing saved settings or re-entering the API key.",
        });
      }
    } catch {
      // The host may dispose the webview before its close callback runs.
      // This advisory probe must not reject panel initialization.
    }
  }

  resolveWebviewView(view) {
    this.view = view;
    this._hostDomRevealRequested = false;
    this._webviewReady = false;
    this._webviewProtocolGuard = true;
    this._webviewProtocolConfirmed = false;
    this._webviewProtocolReloads = 0;
    view.webview.options = { enableScripts: true };
    // Subscribe before assigning HTML: the new script posts `ready` as soon as
    // it executes, and fast Webview hosts must not win that race.
    view.webview.onDidReceiveMessage((m) => this._handleMessage(m));
    this._renderChatWebview(view);
    void this._probeLlmConfiguration(view);
    // Approval-mode indicator in the status bar (auto-accept / bypass are
    // otherwise invisible once set). Guarded: the unit-test vscode mock has no
    // window.createStatusBarItem, so this stays inert there.
    if (!this._modeStatus && this.vscode.window?.createStatusBarItem) {
      const { createModeStatusBar } = require("../ui/status-bar");
      this._modeStatus = createModeStatusBar(this.vscode);
    }
    this._updateModeStatus();
    view.onDidDispose(() => {
      this._draftWebviewInstance = null;
      this._rejectHostDomPending("chat webview was disposed");
      this._clearWebviewProtocolTimer();
      this._flushPlanReviewDrafts();
      for (const summary of this._convs.list()) {
        this._stopLoop(summary.id);
        this._stopSession(this._convs.get(summary.id));
      }
      this._cleanupImageTemps();
      this._modeStatus?.item.dispose();
      this._modeStatus = null;
      this.view = null;
      this._hostDomRevealRequested = false;
      this._webviewReady = false;
      this._webviewProtocolGuard = false;
      this._webviewProtocolConfirmed = false;
      this._webviewProtocolReloads = 0;
    });
  }

  _sendApprovalDecision(message, conversation = this._convs.active()) {
    if (!conversation?.session) return false;
    const pending = this._convs.beginApprovalSettlement(
      conversation.id,
      message?.id,
      "responding",
    );
    if (!pending) {
      this.vscode.window.showWarningMessage(
        "This approval request is no longer pending.",
      );
      return false;
    }
    try {
      const sent = conversation.session.sendEvent(
        buildApprovalResponse(message, pending),
      );
      if (!sent) {
        throw new Error("agent session did not accept the response");
      }
      return true;
    } catch (error) {
      this._convs.rollbackApprovalSettlement(
        conversation.id,
        pending.id,
        "responding",
      );
      this._postFrom(conversation.id, {
        kind: "approval_retry",
        id: pending.id,
      });
      this.vscode.window.showWarningMessage(
        `Approval was not sent: ${error.message}`,
      );
      return false;
    }
  }

  async _showApprovalOptions(message) {
    const conversation = this._convs.active();
    const pending = conversation
      ? this._convs
          .pendingInteractions(conversation.id)
          .find(
            (entry) =>
              entry?.kind === "approval" &&
              String(entry.id || "") === String(message?.id || "") &&
              (entry.settlementStatus || "pending") === "pending",
          )
      : null;
    if (!pending || !conversation?.session) {
      this.vscode.window.showWarningMessage(
        "This approval request is no longer pending.",
      );
      return;
    }
    if (
      message?.binding &&
      pending.binding &&
      message.binding !== pending.binding
    ) {
      this.vscode.window.showWarningMessage(
        "Approval binding changed; review the new request instead.",
      );
      return;
    }

    const capabilities = [
      ...new Set(
        (pending.permissions || [])
          .map((permission) => permission.capability)
          .filter(Boolean),
      ),
    ];
    const scopeDescription = capabilities.length
      ? capabilities.join(", ").slice(0, 180)
      : "No reusable permission was supplied by the CLI";
    const choices = [
      {
        label: "$(check) Approve once",
        description: "Authorize only this exact operation",
        decisionKind: "acceptOnce",
      },
      ...(capabilities.length
        ? [
            {
              label: "$(history) Approve for this turn",
              description: scopeDescription,
              detail:
                "Reuse only the exact CLI-issued capability and scope until this turn ends.",
              decisionKind: "acceptForTurn",
            },
            {
              label: "$(shield) Approve for this session",
              description: scopeDescription,
              detail:
                "Persist only the exact CLI-issued capability and scope for this chat session.",
              decisionKind: "acceptForSession",
            },
          ]
        : []),
      {
        label: "$(close) Deny",
        description: "Reject this operation",
        decisionKind: "decline",
      },
      {
        label: "$(circle-slash) Cancel request",
        description: "Cancel this approval interaction",
        decisionKind: "cancel",
      },
    ];
    const picked = await this.vscode.window.showQuickPick(choices, {
      title: `Approval options: ${pending.tool || "tool"}`,
      placeHolder:
        "Choose the narrowest authorization that matches your intent",
      ignoreFocusOut: true,
    });
    if (!picked) return;
    this._sendApprovalDecision(
      {
        id: pending.id,
        binding: pending.binding,
        decisionKind: picked.decisionKind,
      },
      conversation,
    );
  }

  _clearInterruptTimer(conversation) {
    if (conversation?._interruptTimer) {
      clearTimeout(conversation._interruptTimer);
      conversation._interruptTimer = null;
    }
  }

  _forceStopConversation(conversation, reason) {
    this._stopLoop(conversation.id);
    this._stopSession(conversation);
    this._convs.resetTurnState(conversation.id);
    this._postFrom(conversation.id, {
      kind: "turn_end",
      isError: false,
      text: `⏹ stopped — ${reason}`,
      usage: null,
    });
    return true;
  }

  _cancelPendingInput(conversation) {
    if (!conversation) return false;
    conversation.imagePreparationAbort?.abort();
    const pending = Boolean(
      conversation.preparingSubmission || conversation.preparingImages,
    );
    conversation.inputCancelRevision =
      (conversation.inputCancelRevision || 0) + 1;
    for (const waiter of conversation.inputInitWaiters || [])
      waiter.reject(
        new Error("Input preparation was stopped; input was not dispatched"),
      );
    return pending;
  }

  _interruptConversation(conversation = this._activeConv()) {
    const cancelledInput = this._cancelPendingInput(conversation);
    // A stale UI flag must never veto the user's explicit Stop. The CLI can
    // decide whether a turn is active; a live but wedged session has a bounded
    // hard-stop fallback below.
    if (!conversation?.session?.running) {
      this._post({
        kind: "info",
        text: cancelledInput
          ? "/stop: input preparation stopped"
          : "/stop: no active turn",
      });
      return cancelledInput;
    }
    if (conversation._interruptTimer) {
      return this._forceStopConversation(conversation, "Stop pressed again");
    }
    this._stopLoop(conversation.id);
    const session = conversation.session;

    const reserved = this._convs
      .pendingInteractions(conversation.id)
      .filter((entry) => entry?.kind === "approval")
      .map((entry) =>
        this._convs.beginApprovalSettlement(
          conversation.id,
          entry.id,
          "interrupting",
        ),
      )
      .filter(Boolean);
    let sent = false;
    try {
      sent = conversation.session.sendEvent({ type: "interrupt" }) === true;
    } catch {
      sent = false;
    }
    if (!sent) {
      for (const approval of reserved) {
        this._convs.rollbackApprovalSettlement(
          conversation.id,
          approval.id,
          "interrupting",
        );
      }
      return this._forceStopConversation(
        conversation,
        "interrupt pipe unavailable",
      );
    }

    let cleared = false;
    for (const approval of reserved) {
      cleared =
        Boolean(this._convs.clearApproval(conversation.id, approval.id)) ||
        cleared;
      this._postFrom(conversation.id, {
        kind: "approval_done",
        id: approval.id,
        approved: false,
        via: "session-interrupted",
      });
    }
    if (cleared) this._postTabs();
    this._postFrom(conversation.id, {
      kind: "info",
      text: "/stop: interrupt requested; press Stop again to terminate the session",
    });
    conversation._interruptTimer = setTimeout(() => {
      // Completion, closing a tab, and replacing a child all clear the timer.
      // Also bind the fallback to this exact session so it cannot kill a new one.
      if (conversation.session !== session) return;
      this._forceStopConversation(
        conversation,
        "agent did not acknowledge interrupt within 5 seconds",
      );
    }, 5000);
    conversation._interruptTimer.unref?.();
    return true;
  }

  /** Reflect the ACTIVE conversation's approval mode in the status bar. */
  _updateModeStatus() {
    if (!this._modeStatus) return;
    this._modeStatus.render(modeState(this._activeConv()));
  }

  /**
   * Handle one inbound webview message (send / tabs / plan / approval / …).
   * Extracted from resolveWebviewView so the whole message flow is unit-testable
   * without a live webview host.
   */
  _handleSlashCommandFallback(m) {
    const resolved = resolveSlashCommandPrefix(m.command);
    const submitted =
      resolved.name || String(m.command == null ? "" : m.command).trim() || "/";

    if (resolved.status === "ambiguous") {
      this._post({
        kind: "error",
        text: `ambiguous command ${submitted} — matches ${resolved.matches.join(
          ", ",
        )}`,
      });
      return false;
    }
    if (resolved.status !== "resolved") {
      this._post({
        kind: "error",
        text: `unknown command ${submitted} — try /help`,
      });
      return false;
    }

    const route = routeSlashCommand(resolved.command, m.args);
    if (!route || route.kind !== "message") {
      this._post({
        kind: "error",
        text:
          `command ${resolved.matchedName || resolved.command} is handled ` +
          "inside the panel — type it in full or choose it from suggestions",
      });
      return false;
    }

    this._post({ kind: "info", text: resolved.command });
    this._handleMessage(route.message);
    return true;
  }

  _handleMessage(m) {
    if (!m || typeof m !== "object") return;
    if (
      (m.type === "ready" || m.type === "protocol") &&
      this._draftWebviewNonce
    ) {
      const page = m.webviewInstance;
      const current = page === this._draftWebviewInstance;
      // Late traffic from a retired page cannot replace or reload a live page.
      if (
        !current &&
        (this._draftWebviewPages.has(page) ||
          (m.type === "protocol" && this._draftWebviewInstance))
      )
        return false;
      if (
        m.webviewNonce !== this._draftWebviewNonce ||
        typeof page !== "string" ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
          page,
        ) ||
        (!current && this._draftWebviewPages.size >= 128)
      ) {
        this._reloadStaleWebview(this.view, "draft page handshake mismatch");
        return false;
      }
      this._draftWebviewPages.add(page);
      this._draftWebviewInstance = page;
    }
    if (m.type === "hostDomResult" || m.type === "hostDomProgress") {
      this._acceptHostDomResult(m);
      return;
    }
    if (this._webviewProtocolGuard) {
      if (m.type === "ready" || m.type === "protocol") {
        const wasReady = this._webviewReady;
        if (!this._acceptWebviewProtocol(m)) return;
        // A retained same-version DOM answers the Host probe but does not rerun
        // its startup `ready` post. Treat that acknowledgement as readiness so
        // queued actions and the tab bar are restored after an EH restart.
        if (m.type === "protocol") {
          if (wasReady) return;
          m = { ...m, type: "ready" };
        }
      } else if (!this._webviewProtocolConfirmed) {
        // Do not accept commands from a DOM whose routing contract has not
        // been verified; replace it immediately instead of waiting for timeout.
        this._reloadStaleWebview(
          this.view,
          `message "${String(m.type || "unknown")}" arrived before handshake`,
        );
        return;
      }
    }
    if (m.type === "questionDraftLoad") return this._questions.restore(m);
    if (m.type === "questionDraftUpdate") {
      return this._questions.save(m).catch((error) => {
        const request = this._questions.match(m);
        if (request)
          this._questions.message(request, "questionDraftError", {
            text: error.message,
          });
      });
    }
    if (m.type === "questionDraftCopy" || m.type === "questionDraftDiscard") {
      const conv = this._convs.get(m.convId);
      if (!this._draftStore || !conv || conv.draftKey !== m.draftKey) return;
      return (async () => {
        try {
          if (m.type === "questionDraftDiscard") {
            await this._draftStore.discardQuestion(m.draftKey, m.questionId);
            return this._restoreDraft(conv, { composer: false });
          }
          const saved = await this._draftStore.view(m.draftKey, {
            includeComposer: false,
          });
          const q = saved.questions.find((q) => q.id === m.questionId);
          if (
            q &&
            this._convs.get(m.convId) === conv &&
            conv.draftKey === m.draftKey
          )
            this._post({
              kind: "draftCopy",
              convId: conv.id,
              draftKey: m.draftKey,
              composer: { text: q.text, images: [] },
            });
        } catch (error) {
          this._postFrom(conv.id, { kind: "error", text: error.message });
        }
      })();
    }
    if (m.type === "draftBrowse" && this._draftStore) {
      return (async () => {
        const drafts = await this._draftStore.list();
        const selected = await this.vscode.window.showQuickPick(drafts, {
          title: "Recover saved chat drafts",
          placeHolder: "Open a saved draft without sending it",
        });
        if (!selected) return;
        let conv = this._convs
          .list()
          .map((t) => this._convs.get(t.id))
          .find((c) => c.draftKey === selected.key);
        if (conv) this._convs.switchTo(conv.id);
        else {
          conv = this._convs.create({ sessionId: selected.sessionId });
          conv.draftKey = selected.key;
        }
        this._postTabs();
        this._restoreTranscript(conv);
        await this._restoreDraft(conv, { reconcile: true });
      })().catch((error) =>
        this._post({
          kind: "error",
          text: `Draft recovery failed: ${error.message}`,
        }),
      );
    } else if (m.type === "slashCommandFallback") {
      this._handleSlashCommandFallback(m);
    } else if (
      [
        "draftUpdate",
        "draftReload",
        "draftRecover",
        "draftReconcile",
        "draftDiscard",
      ].includes(m.type)
    ) {
      const conv = this._convs.get(m.convId);
      if (!conv || m.draftKey !== this._draftKey(conv)) return false;
      if (!this._draftStore) {
        if (
          m.type !== "draftUpdate" ||
          !Array.isArray(m.images) ||
          !m.webviewInstance ||
          m.webviewInstance !== this._draftWebviewInstance ||
          !Number.isSafeInteger(m.revision) ||
          m.revision < 1
        )
          return false;
        const receipt = {
          kind: "draftImagesChecked",
          webviewInstance: m.webviewInstance,
          convId: conv.id,
          draftKey: conv.draftKey,
          revision: m.revision,
        };
        try {
          require("./image-attachments").validateImageBatch(m.images);
        } catch (error) {
          this._post({ ...receipt, ok: false, text: error.message });
          return false;
        }
        this._post({ ...receipt, ok: true });
        return true;
      }
      const key = conv.draftKey;
      const operation = async () => {
        const assertCurrent = () => {
          if (
            !m.webviewInstance ||
            m.webviewInstance !== this._draftWebviewInstance
          )
            throw new Error("Draft belongs to an inactive editor page");
        };
        assertCurrent();
        if (m.type === "draftUpdate") {
          await this._persistTabs();
          assertCurrent();
          await this._draftStore.save(
            key,
            {
              text: String(m.text || ""),
              sessionId: conv.sessionId || null,
              ...(m.images !== undefined ? { images: m.images } : {}),
            },
            { assertCurrent },
          );
          this._post({
            kind: "draftSaved",
            webviewInstance: m.webviewInstance,
            convId: conv.id,
            draftKey: key,
            revision: m.revision,
            imagesChanged: m.images !== undefined,
          });
        } else if (m.type === "draftRecover") {
          const draft = await this._draftStore.recover(key, m.clientMessageId);
          if (conv.draftKey === key)
            this._post({
              kind: "draftCopy",
              convId: conv.id,
              draftKey: key,
              composer: draft,
            });
        } else {
          if (m.type === "draftDiscard") {
            const assertDiscardable = () => {
              assertCurrent();
              if (this._convs.get(conv.id) !== conv || conv.draftKey !== key)
                throw new Error(
                  "Saved input belongs to an inactive conversation",
                );
              // A failed pipe write may still have delivered the image paths.
              // Only confirmed termination proves no live child can read them.
              if (
                conv.preparingSubmission ||
                conv.session?.running ||
                conv.stoppingSession
              )
                throw new Error(
                  "Stop the agent and wait for it to finish stopping before discarding saved input; it may still be reading attachments",
                );
            };
            await this._draftStore.discard(key, m.clientMessageId, {
              assertCurrent: assertDiscardable,
            });
          }
          await this._restoreDraft(conv, {
            composer: m.type === "draftReload",
            reconcile: m.type === "draftReconcile",
            clientMessageId: m.clientMessageId,
          });
        }
      };
      return operation().catch((error) =>
        this._post({
          kind: "draftSaveError",
          webviewInstance: m.webviewInstance,
          convId: conv.id,
          draftKey: key,
          revision: m.revision,
          imagesChanged: m.images !== undefined,
          text: error.message,
        }),
      );
    } else if (m.type === "send") {
      const sendingConv = m.convId
        ? this._convs.get(m.convId)
        : this._activeConv();
      if (
        !sendingConv ||
        (m.draftKey && m.draftKey !== this._draftKey(sendingConv))
      )
        return false;
      if (this._draftStore) return this._sendDurableMessage(m, sendingConv);
      if (
        sendingConv.preparingImages ||
        (m.images?.length && this._imagePreparation)
      ) {
        this._postFrom(sendingConv.id, {
          kind: "error",
          text: "Images are still being prepared. Wait before sending again.",
        });
        this._postFrom(sendingConv.id, {
          kind: "sendRejected",
          convId: sendingConv.id,
          text: m.text || "",
          images: m.images || [],
        });
        return false;
      }
      if (Array.isArray(m.images) && m.images.length)
        return this._prepareImagesAndSend(m, sendingConv);
      return this._sendMessage(m, [], sendingConv);
    } else if (m.type === "plan") {
      // Plan controls ride the same stdin protocol; entering plan mode may
      // need to spawn the child first (e.g. Plan clicked before any turn).
      const action = String(m.action || "");
      if (action === "enter") {
        const ok = this._ensureSession().sendEvent({ type: "plan", action });
        if (!ok) {
          this._post({ kind: "error", text: "could not enter plan mode" });
        }
      } else {
        const conv = this._activeConv();
        if (!conv.plan?.active) {
          this._post({
            kind: "info",
            text: `/${action}: there is no active plan`,
          });
        } else if (!conv.session?.running) {
          this._post({
            kind: "error",
            text: `/${action}: the agent session is not running`,
          });
        } else if (!conv.session.sendEvent({ type: "plan", action })) {
          this._post({
            kind: "error",
            text: `/${action}: could not reach the agent session`,
          });
        } else if (["approve", "revise", "regenerate"].includes(action)) {
          // These controls can fall through into a model continuation turn.
          // Mark it active immediately so /stop can interrupt before the first
          // streamed token arrives. A no-op plan_update note clears the flag.
          conv.turnActive = true;
        }
      }
    } else if (m.type === "planReviewAction") {
      this.reviewPlan(m.action).catch(() => {});
    } else if (m.type === "files") {
      const prefix = String(m.prefix || "");
      const clientGeneration = Number(m.generation) || 0;
      this._queryWorkspaceMentions(prefix).then(
        (result) => {
          if (result) {
            this._post({
              kind: "files",
              prefix,
              generation: clientGeneration,
              workspaceRevision: result.workspaceRevision,
              items: result.items,
            });
          }
        },
        () => {},
      );
    } else if (m.type === "insertCode") {
      // A code block's "Insert" button: splice the snippet into the editor at
      // the caret (Copilot-Chat "Insert at Cursor" parity).
      this._insertCodeAtCursor(String(m.code || ""));
    } else if (m.type === "pickSession") {
      this._pickSession().catch(() => {});
    } else if (m.type === "handoff") {
      this._handoffSession().catch(() => {});
    } else if (
      m.type === "cost" ||
      m.type === "context" ||
      m.type === "agent-center" ||
      m.type === "task-history" ||
      m.type === "mcp-tasks" ||
      m.type === "requests"
    ) {
      this._runIntrospect(
        m.type,
        typeof m.page === "string" ? m.page : "",
      ).catch(() => {});
    } else if (m.type === "rewind") {
      this._rewind().catch(() => {});
    } else if (m.type === "mode") {
      this._setMode(String(m.mode || "default"));
    } else if (m.type === "think") {
      this._setThinking(String(m.level || "off"));
    } else if (m.type === "sessionModel") {
      this._setSessionModel(m.spec);
    } else if (m.type === "goal") {
      this._setGoalCondition(m.spec);
    } else if (m.type === "loop") {
      this._setLoop(m.spec);
    } else if (m.type === "cliCommand") {
      this._runCliCommand(String(m.command || ""), m.args).catch(() => {});
    } else if (m.type === "sessionSlashCommand") {
      this._runSessionSlashCommand(String(m.command || ""), m.args);
    } else if (m.type === "configureLlm") {
      // After the wizard writes config (cc config set), every ALREADY-RUNNING
      // child still holds the OLD provider/model/key — so a child spawned with
      // bad/empty LLM config keeps erroring until it respawns. Restart running
      // children once the wizard closes so the next message picks up the new
      // config (without the user having to open a fresh conversation).
      Promise.resolve(
        this.vscode.commands.executeCommand("chainlesschain.llm.configure"),
      ).then(
        () => this._reloadLlmConfig(),
        () => this._reloadLlmConfig(),
      );
    } else if (m.type === "approval") {
      // The Webview owns only the one-shot binary controls. Drop any injected
      // decisionKind so reusable grants remain gated by the native QuickPick.
      this._sendApprovalDecision({
        id: m.id,
        binding: m.binding,
        approve: m.approve === true,
      });
    } else if (m.type === "approvalOptions") {
      this._showApprovalOptions(m).catch((error) => {
        this.vscode.window.showWarningMessage(
          `Approval options could not be opened: ${error.message}`,
        );
      });
    } else if (m.type === "answer") {
      return this._questions.answer(m);
    } else if (m.type === "openElicitationUrl") {
      return this._questions.answer(m, (url) =>
        this.vscode.env.openExternal(this.vscode.Uri.parse(url)),
      );
    } else if (m.type === "interrupt") {
      // Abort the in-flight turn only — the conversation/child stays alive.
      this._interruptConversation(this._activeConv());
    } else if (m.type === "compact") {
      // Manual /compact (Claude-Code IDE parity): ask the child to trim its
      // live history between turns. The CLI answers with a `compaction`
      // event rendered like any other status line.
      const conv = this._activeConv();
      if (!conv.session?.running) {
        this._post({
          kind: "info",
          text: "/compact: send a message first — no live session",
        });
      } else if (!conv.session.sendEvent({ type: "compact" })) {
        this._post({
          kind: "error",
          text: "/compact: could not reach the agent session",
        });
      }
    } else if (m.type === "stop") {
      const conv = this._activeConv();
      this._stopSession(conv);
      this._indexConversation(conv, "stopped");
    } else if (m.type === "ready") {
      this._onWebviewReady();
      // Show the tab bar from the first paint (bootstraps one conversation
      // record — no child spawn until the first message).
      const conv = this._activeConv();
      this._postTabs();
      this._restoreTranscript(conv);
      this._restoreDraft(conv, { reconcile: true });
      // A Webview can be recreated while the long-lived CLI child is blocked
      // on an approval/question. Rehydrate every unresolved card immediately;
      // the renderer deduplicates cards when VS Code retained the old DOM.
      for (const pending of this._convs.pendingInteractions(conv.id)) {
        this._post(pending);
      }
      if (conv.plan?.active) {
        this._syncPlanReviewEditor(conv.id, conv.plan).catch(() => {});
      }
    } else if (m.type === "new") {
      // New chat: reset the ACTIVE conversation — drop its child AND resume
      // id so the next message spawns fresh. Webview clears on "reset".
      const conv = this._activeConv();
      this._flushPlanReviewDrafts();
      this._stopSession(conv);
      this._clearSessionState(conv, { clearGoal: true });
      this._indexConversation(conv, "stopped");
      this._convs.setSessionId(conv.id, null);
      // Reset the title back to its default ("Chat N") so the fresh
      // conversation re-derives its name from its OWN first message — otherwise
      // it keeps the previous conversation's auto-title forever (isDefaultTitle
      // is false, so auto-rename never fires again). The id is `conv-N`, whose
      // N is exactly the default title's number.
      this._convs.setTitle(conv.id, conv.id.replace(/^conv-/, "Chat "));
      this._rememberSessionId(null);
      this._postTabs(); // refresh the tab bar with the reset title (also persists)
      this._fileCache = null; // pick up files created since the last scan
      this._post({ kind: "reset" });
      this._restoreDraft(conv);
    } else if (m.type === "continueWithHistory") {
      this.continueInNewConversation();
    } else if (m.type === "newTab") {
      // Open a fresh conversation tab (becomes active). Its child spawns on
      // the first message. `tabs` tells the webview to swap to the new
      // (empty) tab — no `reset`, so the previous tab's transcript is kept
      // buffered for when the user switches back.
      this._openNewTab();
    } else if (m.type === "switchTab") {
      // Switch the visible conversation; the webview restores that tab's
      // buffered transcript on the `tabs` message (no reset).
      const conv = this._convs.switchTo(String(m.id || ""));
      if (conv) {
        this._rememberSessionId(conv.sessionId);
        this._postTabs();
        this._restoreTranscript(conv);
        this._restoreDraft(conv);
        // Re-post every unresolved interaction that was gated out while this
        // tab was backgrounded. They remain host-owned until a resolved event,
        // so a later Webview recreation can recover them again.
        for (const pending of this._convs.pendingInteractions(conv.id)) {
          this._post(pending);
        }
        if (conv.plan) {
          this._syncPlanReviewEditor(conv.id, conv.plan).catch(() => {});
        }
      }
    } else if (m.type === "transcriptPage") {
      if (m.live === true) {
        const conv = this._activeConv();
        conv.transcriptBrowsingOlder = false;
        this._postFromTranscript(conv, {
          ...conv.transcriptPageMetadata,
          messages: conv.transcript || [],
          replaceView: true,
        });
        return;
      }
      this._restoreTranscript(
        this._activeConv(),
        typeof m.cursor === "string" ? m.cursor : null,
      );
    } else if (m.type === "closeTab") {
      this._flushPlanReviewDrafts();
      const closingId = String(m.id || "");
      const closing = this._convs.get(closingId);
      this._stopLoop(closingId);
      this._lastCallUsage.delete(closingId);
      this._planReviews.delete(closingId);
      this._stopSession(closing);
      const res = this._convs.close(closingId);
      if (res.closed) {
        // Remember it so Cmd/Ctrl+Shift+T can reopen+resume the last close.
        if (res.conv) {
          this._lastClosed = {
            sessionId: res.conv.sessionId || null,
            draftKey: res.conv.draftKey || null,
            title: res.conv.title,
            modelOverride: res.conv.modelOverride || "",
          };
          this._indexConversation(res.conv, "stopped");
        }
        if (this._convs.count() === 0) this._convs.create({}); // never empty
        this._rememberSessionId(this._convs.active()?.sessionId || null);
        this._postTabs();
        this._restoreTranscript(this._convs.active());
        this._restoreDraft(this._convs.active());
      }
    }
  }

  dispose() {
    this._draftWebviewInstance = null;
    this._disposed = true;
    this._clearWebviewProtocolTimer();
    this._webviewProtocolGuard = false;
    this._webviewProtocolConfirmed = false;
    this._flushPlanReviewDrafts();
    for (const summary of this._convs.list()) {
      this._cancelPendingInput(this._convs.get(summary.id));
      this._stopLoop(summary.id);
      this._stopSession(this._convs.get(summary.id));
    }
    this._cleanupImageTemps();
    this._mentionIndex?.cancelActive();
    this._disposeMentionDisposables();
    this._modeStatus?.item.dispose();
    this._modeStatus = null;
  }
}

module.exports = { ChatViewProvider };
