const { EventEmitter } = require("events");
const path = require("path");
const { logger } = require("../../utils/logger.js");
const { CodingAgentBridge } = require("./coding-agent-bridge.js");
const {
  CODING_AGENT_EVENT_CHANNEL,
  CODING_AGENT_EVENT_VERSION,
  CODING_AGENT_EVENT_TYPES,
  CodingAgentSequenceTracker,
  createCodingAgentEvent,
  projectAgentStreamMessage,
} = require("./coding-agent-events.js");
const { CodingAgentToolAdapter } = require("./coding-agent-tool-adapter.js");
const { CodingAgentToolBroker } = require("./coding-agent-tool-broker.js");
const {
  CodingAgentPermissionGate,
} = require("./coding-agent-permission-gate.js");
const {
  compileElicitationSchema,
  prepareElicitationSubmission,
} = require("../../../../../packages/elicitation-schema");

const MAX_SESSION_EVENTS = 200;
const MAX_AGENT_STREAM_TRACE_SESSIONS = 256;
const QUESTION_REQUEST_EVENT_TYPES = new Set([
  "question",
  "question_request",
  "question.requested",
]);
const QUESTION_RESOLVED_EVENT_TYPES = new Set([
  "question_resolved",
  "question.resolved",
]);

const LEGACY_APPROVAL_DECISIONS = Object.freeze({
  granted: Object.freeze({ kind: "acceptOnce" }),
  approved: Object.freeze({ kind: "acceptOnce" }),
  approve: Object.freeze({ kind: "acceptOnce" }),
  confirm: Object.freeze({ kind: "acceptOnce" }),
  denied: Object.freeze({ kind: "decline" }),
  rejected: Object.freeze({ kind: "decline" }),
  reject: Object.freeze({ kind: "decline" }),
  cancel: Object.freeze({ kind: "cancel" }),
});

let agentProtocolPromise = null;

function getAgentProtocol() {
  agentProtocolPromise ||= import("@chainlesschain/agent-protocol");
  return agentProtocolPromise;
}

async function normalizeApprovalDecision(payload = {}) {
  const candidate = firstDefined(
    payload.decision,
    payload.status,
    payload.action,
  );
  const decision =
    typeof candidate === "string"
      ? LEGACY_APPROVAL_DECISIONS[candidate.toLowerCase()]
      : candidate;

  if (!decision) {
    throw new Error("Approval response requires a decision.");
  }

  const { validateApprovalDecision } = await getAgentProtocol();
  const validation = validateApprovalDecision(decision);
  if (!validation.ok) {
    const details = validation.errors
      .map((error) => `${error.path} ${error.message}`)
      .join("; ");
    throw new Error(`Invalid ApprovalDecision: ${details}`);
  }

  return decision;
}

function normalizeRequestedPermissions(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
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

function samePermission(left, right) {
  return (
    left?.capability === right?.capability &&
    left?.scope === right?.scope &&
    (left?.expiresAt || null) === (right?.expiresAt || null)
  );
}

function firstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null) ?? null;
}

function normalizeCorrelationId(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  return String(value);
}

// Phase 5: parallel service-envelope emission over a dedicated IPC channel.
// Renderer listeners for the legacy `coding-agent:event` channel are untouched;
// Phase 5 subscribers opt in by listening on `coding-agent:envelope`.
const CODING_AGENT_ENVELOPE_CHANNEL = "coding-agent:envelope";

// Map coding-agent unified (dot-case) event types onto Phase 5 canonical types.
// Only events with a clean 1:1 mapping are forwarded — renderer-specific
// types (worktree.*, plan.*, slot.filling, etc.) stay on the legacy channel.
const CODING_AGENT_TO_ENVELOPE_TYPE = Object.freeze({
  "session.started": "session.created",
  "session.resumed": "session.updated",
  "session.interrupted": "session.updated",
  "session.completed": "session.updated",
  "session.closed": "session.closed",
  "assistant.delta": "run.token",
  "assistant.message": "run.message",
  "assistant.final": "run.message",
  "tool.call.started": "run.tool_call",
  "tool.call.completed": "run.tool_result",
  "tool.call.failed": "run.error",
  error: "run.error",
});

let _cachedCreateEnvelope = null;
function _getCreateEnvelope() {
  if (_cachedCreateEnvelope !== null) {
    return _cachedCreateEnvelope;
  }
  try {
    const mod = require("@chainlesschain/session-core");
    _cachedCreateEnvelope =
      typeof mod.createEnvelope === "function" ? mod.createEnvelope : false;
  } catch (_e) {
    _cachedCreateEnvelope = false;
  }
  return _cachedCreateEnvelope;
}

function mergeWorktreeRecord(existingWorktree, incomingWorktree, options = {}) {
  const current = existingWorktree || null;
  const next = incomingWorktree || null;
  if (!current && !next) {
    return null;
  }

  const merged = {
    ...(current || {}),
    ...(next || {}),
  };

  merged.branch = next?.branch || current?.branch || null;
  merged.path = next?.path || current?.path || null;
  merged.baseBranch = next?.baseBranch || current?.baseBranch || null;
  merged.hasChanges =
    typeof options.hasChanges === "boolean"
      ? options.hasChanges
      : typeof next?.hasChanges === "boolean"
        ? next.hasChanges
        : typeof current?.hasChanges === "boolean"
          ? current.hasChanges
          : null;
  merged.summary = next?.summary || current?.summary || null;
  merged.conflicts = Array.isArray(next?.conflicts)
    ? next.conflicts
    : Array.isArray(current?.conflicts)
      ? current.conflicts
      : [];
  merged.previewEntrypoints = Array.isArray(next?.previewEntrypoints)
    ? next.previewEntrypoints
    : Array.isArray(current?.previewEntrypoints)
      ? current.previewEntrypoints
      : [];
  merged.meta = {
    ...(current?.meta || {}),
    ...(next?.meta || {}),
  };

  return merged;
}

class CodingAgentSessionService extends EventEmitter {
  constructor(options = {}) {
    super();
    this.mainWindow = options.mainWindow || null;
    this.repoRoot =
      options.repoRoot || path.resolve(__dirname, "../../../../../");
    this.projectRoot = options.projectRoot || this.repoRoot;
    this.bridge =
      options.bridge ||
      new CodingAgentBridge({
        cwd: this.repoRoot,
        projectRoot: this.projectRoot,
      });
    this.toolManager = options.toolManager || null;
    this.mcpManager = options.mcpManager || null;
    this.mcpSecurityPolicy = options.mcpSecurityPolicy || null;
    this.sessionCore = options.sessionCore || null;
    this.memoryStore = options.memoryStore || null;
    this.toolAdapter =
      options.toolAdapter ||
      new CodingAgentToolAdapter({
        toolManager: this.toolManager,
        mcpManager: this.mcpManager,
        allowedManagedToolNames: options.allowedManagedToolNames,
        allowedMcpServerNames: options.allowedMcpServerNames,
        allowHighRiskMcpServers: options.allowHighRiskMcpServers,
        mcpServerRegistry: options.mcpServerRegistry,
      });
    this.toolBroker =
      options.toolBroker ||
      new CodingAgentToolBroker({
        toolManager: this.toolManager,
        mcpManager: this.mcpManager,
        mcpSecurityPolicy: this.mcpSecurityPolicy,
      });
    this.permissionGate =
      options.permissionGate ||
      new CodingAgentPermissionGate({
        toolAdapter: this.toolAdapter,
      });
    // Session-core ApprovalGate — shared with CLI via file-backed singletons.
    // Lazy-loaded so this module remains test-friendly without Electron.
    // Managed Agents parity Phase H.
    this.approvalGate = options.approvalGate || null;
    this._requiresSessionCoreApprovalGate =
      options.useSessionCoreApprovalGate !== false;
    this._approvalGateLoadError = null;
    if (!this.approvalGate && this._requiresSessionCoreApprovalGate) {
      try {
        const getApprovalGate =
          options.approvalGateLoader ||
          require("../../session/session-core-singletons.js").getApprovalGate;
        // Thunk so construction doesn't await here; resolved on first
        // evaluateToolCall that opts into the gate.
        this._approvalGateLoader = getApprovalGate;
      } catch (e) {
        this._approvalGateLoadError = e;
        logger.warn(
          "[CodingAgentSessionService] session-core ApprovalGate unavailable:",
          e.message,
        );
      }
    }

    this.sessions = new Map();
    this.requestSessionMap = new Map();
    // Canonical stream events after system/init may omit session_id. Retain a
    // bounded trace→session correlation so concurrent tool branches and their
    // terminal result stay attached to the correct Desktop session.
    this.agentStreamTraceSessions = new Map();
    // Pending human questions are keyed by both session and request. Keeping
    // this binding in the trusted main process prevents a renderer from
    // answering a stale card or a request that belongs to another session.
    this.pendingQuestions = new Map();
    // Tool approval requests are distinct from ordinary questions. The
    // trusted main process retains the binding and exact reusable permission
    // set; renderer responses may choose a lifetime but cannot replace either.
    this.pendingApprovals = new Map();
    this.globalEventSequence = 0;
    // Per-instance tracker so monotonic sequences are scoped to this service
    // instead of leaking through the process-global defaultSequenceTracker.
    // Sequence values are typically overwritten by _prepareEventEnvelope, but
    // having a private tracker prevents tests/instances from polluting each
    // other when they share the same Node process.
    this._sequenceTracker = new CodingAgentSequenceTracker();

    // Phase 5: opt-in parallel service-envelope emission to
    // `coding-agent:envelope`. Off by default so legacy tests that count
    // webContents.send invocations stay green.
    this.enablePhase5Envelopes = options.enablePhase5Envelopes === true;

    this._attachBridge();
  }

  /**
   * Build a unified Coding Agent event envelope using this service's
   * per-instance sequence tracker. All session-service emission sites should
   * funnel through this helper instead of calling createCodingAgentEvent
   * directly so the tracker stays scoped.
   */
  _createEvent(type, payload = {}, context = {}) {
    return createCodingAgentEvent(type, payload, {
      ...context,
      tracker: context.tracker || this._sequenceTracker,
    });
  }

  /**
   * Plan Mode × ApprovalGate 合一评估 — single entry point callers should use
   * when they need to know whether to surface a confirmation dialog.
   *
   * Managed Agents parity Phase H: avoids dual approval by deferring to the
   * session-core ApprovalGate policy. Returns the merged evaluation.
   */
  async evaluateToolCall(opts = {}) {
    let approvalGate = this.approvalGate;
    if (!approvalGate && this._approvalGateLoader) {
      try {
        approvalGate = await this._approvalGateLoader();
        this.approvalGate = approvalGate;
        this._approvalGateLoadError = null;
      } catch (e) {
        this._approvalGateLoadError = e;
        logger.warn(
          "[CodingAgentSessionService] failed to load ApprovalGate:",
          e.message,
        );
      }
    }
    if (!approvalGate && this._requiresSessionCoreApprovalGate) {
      const evaluation = this.permissionGate.evaluateToolCall(opts);
      return {
        ...evaluation,
        decision: "deny",
        allowed: false,
        requiresConfirmation: false,
        denyReason: "ApprovalGate denied (policy-store-error)",
        approvalGate: {
          decision: "deny",
          via: "policy-store-error",
          policy: null,
          riskLevel: evaluation.riskLevel,
          errorCode:
            this._approvalGateLoadError?.code ||
            "APPROVAL_POLICY_STORE_UNAVAILABLE",
        },
      };
    }
    if (!approvalGate) {
      return this.permissionGate.evaluateToolCall(opts);
    }
    return this.permissionGate.evaluateToolCallWithApprovalGate({
      ...opts,
      approvalGate,
    });
  }

  _attachBridge() {
    this.bridge.on("server-starting", (payload) => {
      this._emitEvent(
        this._createEvent(CODING_AGENT_EVENT_TYPES.SERVER_STARTING, payload),
      );
    });

    this.bridge.on("server-ready", (payload) => {
      this._emitEvent(
        this._createEvent(CODING_AGENT_EVENT_TYPES.SERVER_READY, payload),
      );
    });

    this.bridge.on("server-stopped", (payload) => {
      this._emitEvent(
        this._createEvent(CODING_AGENT_EVENT_TYPES.SERVER_STOPPED, payload),
      );
    });

    this.bridge.on("error", (payload) => {
      this._emitEvent(
        this._createEvent(CODING_AGENT_EVENT_TYPES.ERROR, payload),
      );
    });

    this.bridge.on("message", (message) => {
      this._handleBridgeMessage(message);
    });
  }

  setMainWindow(mainWindow) {
    this.mainWindow = mainWindow;
  }

  async ensureReady() {
    return this.bridge.ensureReady();
  }

  async createSession(options = {}) {
    const response = await this.bridge.createSession({
      sessionType: "agent",
      provider: options.provider,
      model: options.model,
      apiKey: options.apiKey,
      baseUrl: options.baseUrl,
      projectRoot: options.projectRoot || this.projectRoot,
      worktreeIsolation: options.worktreeIsolation === true,
    });

    const sessionId = response.sessionId;
    const existing = this.sessions.get(sessionId) || {};
    const session = {
      ...existing,
      sessionId,
      status: "ready",
      provider: options.provider || null,
      model: options.model || null,
      projectRoot:
        response.record?.projectRoot || options.projectRoot || this.projectRoot,
      baseProjectRoot:
        response.record?.baseProjectRoot ||
        options.projectRoot ||
        this.projectRoot,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      history: existing.history || [],
      events: existing.events || [],
      pendingRequests: existing.pendingRequests || [],
      lastPlanSummary: null,
      lastPlanItems: [],
      planModeState: "inactive",
      requiresHighRiskConfirmation: false,
      highRiskConfirmationGranted: false,
      highRiskToolNames: [],
      approvalGrants: existing.approvalGrants || [],
      worktree: response.record?.worktree || existing.worktree || null,
      worktreeIsolation:
        response.record?.worktreeIsolation === true ||
        options.worktreeIsolation === true,
    };
    this.sessions.set(sessionId, session);
    await this._syncSessionPolicy(session);
    await this._refreshApprovalGrants(session).catch(() => undefined);

    return {
      success: true,
      sessionId,
      session,
      record: response.record || null,
    };
  }

  async resumeSession(sessionId) {
    const response = await this.bridge.resumeSession(sessionId);
    const history = Array.isArray(response.history) ? response.history : [];
    const existing = this.sessions.get(sessionId) || {};
    const session = {
      ...existing,
      sessionId,
      createdAt: new Date().toISOString(),
      events: existing.events || [],
      pendingRequests: existing.pendingRequests || [],
      lastPlanItems: existing.lastPlanItems || [],
      planModeState: existing.planModeState || "inactive",
      requiresHighRiskConfirmation:
        existing.requiresHighRiskConfirmation === true,
      highRiskConfirmationGranted:
        existing.highRiskConfirmationGranted === true,
      highRiskToolNames: existing.highRiskToolNames || [],
      approvalGrants: existing.approvalGrants || [],
      projectRoot:
        response.record?.projectRoot ||
        existing.projectRoot ||
        this.projectRoot,
      baseProjectRoot:
        response.record?.baseProjectRoot ||
        existing.baseProjectRoot ||
        this.projectRoot,
      worktree: response.record?.worktree || existing.worktree || null,
      worktreeIsolation:
        response.record?.worktreeIsolation === true ||
        existing.worktreeIsolation === true,
    };

    session.status = "ready";
    session.updatedAt = new Date().toISOString();
    session.history = history;
    session.record = response.record || null;
    this.sessions.set(sessionId, session);
    await this._syncSessionPolicy(session);
    await this._refreshApprovalGrants(session).catch(() => undefined);

    return {
      success: true,
      sessionId,
      history,
      record: response.record || null,
    };
  }

  async listSessions() {
    const response = await this.bridge.listSessions();
    return {
      success: true,
      sessions: response.sessions || [],
    };
  }

  async getPermissionRules() {
    await this.ensureReady();
    return this.bridge.getPermissionRules();
  }

  async setPermissionRule(payload = {}) {
    await this.ensureReady();
    return this.bridge.setPermissionRule(payload);
  }

  async _refreshApprovalGrants(sessionOrId) {
    const session =
      typeof sessionOrId === "string"
        ? this.sessions.get(sessionOrId)
        : sessionOrId;
    if (!session) {
      throw new Error("Coding agent session not found");
    }
    if (typeof this.bridge.listApprovalGrants !== "function") {
      session.approvalGrants ||= [];
      return session.approvalGrants;
    }
    const response = await this.bridge.listApprovalGrants(session.sessionId);
    session.approvalGrants = Array.isArray(response?.grants)
      ? response.grants
      : [];
    session.updatedAt = new Date().toISOString();
    return session.approvalGrants;
  }

  async listApprovalGrants(sessionId) {
    const session = this._requireSession(sessionId);
    const grants = await this._refreshApprovalGrants(session);
    return { success: true, sessionId, grants };
  }

  async revokeApprovalGrant(sessionId, grantId) {
    const session = this._requireSession(sessionId);
    if (typeof this.bridge.revokeApprovalGrant !== "function") {
      throw new Error("Approval grant authority is unavailable");
    }
    const response = await this.bridge.revokeApprovalGrant(sessionId, grantId);
    session.approvalGrants = Array.isArray(response?.grants)
      ? response.grants
      : [];
    session.updatedAt = new Date().toISOString();
    this._storeEvent(
      sessionId,
      this._createEvent(
        CODING_AGENT_EVENT_TYPES.APPROVAL_DENIED,
        {
          source: "approval-grant-revocation",
          grantId,
          revoked: response?.revoked || null,
        },
        { sessionId },
      ),
    );
    return {
      success: true,
      sessionId,
      revoked: response?.revoked || null,
      grants: session.approvalGrants,
    };
  }

  async createRemoteSession(sessionId, options = {}) {
    this._requireSession(sessionId);
    const response = await this.bridge.createRemoteSession(sessionId, options);
    return { success: true, ...response };
  }

  async refreshRemoteSessionPairing(remoteSessionId, scopes) {
    const response = await this.bridge.refreshRemoteSessionPairing(
      remoteSessionId,
      scopes,
    );
    return { success: true, ...response };
  }

  async listRemoteSessionDevices(remoteSessionId) {
    const response =
      await this.bridge.listRemoteSessionDevices(remoteSessionId);
    return { success: true, ...response };
  }

  async revokeRemoteSessionDevice(remoteSessionId, clientId) {
    const response = await this.bridge.revokeRemoteSessionDevice(
      remoteSessionId,
      clientId,
    );
    return { success: true, ...response };
  }

  async getRemoteSessionAudit(remoteSessionId, limit) {
    const response = await this.bridge.getRemoteSessionAudit(
      remoteSessionId,
      limit,
    );
    return { success: true, ...response };
  }

  async getRemoteSessionPolicy() {
    const response = await this.bridge.getRemoteSessionPolicy();
    return { success: true, ...response };
  }

  async closeRemoteSession(remoteSessionId) {
    const response = await this.bridge.closeRemoteSession(remoteSessionId);
    return { success: true, ...response };
  }

  async closeSession(sessionId, options = {}) {
    const response = await this.bridge.closeSession(sessionId);
    let consolidation = null;

    const session = this.sessions.get(sessionId);
    if (session) {
      session.status = "closed";
      session.updatedAt = new Date().toISOString();
      session.planModeState = "inactive";
      session.lastPlanSummary = null;
      session.lastPlanItems = [];
      session.requiresHighRiskConfirmation = false;
      session.highRiskConfirmationGranted = false;
      session.highRiskToolNames = [];
      this._removePendingRequestsForSession(session);
      this._removePendingApprovalsForSession(sessionId);
      for (const [traceId, boundSessionId] of this.agentStreamTraceSessions) {
        if (boundSessionId === sessionId) {
          this.agentStreamTraceSessions.delete(traceId);
        }
      }

      this._storeEvent(
        sessionId,
        this._createEvent(
          CODING_AGENT_EVENT_TYPES.SESSION_CLOSED,
          { sessionId },
          { sessionId, requestId: response.id || null },
        ),
      );

      // Phase J: auto-consolidate session memory on close. Await the pipeline so
      // callers can rely on close -> trace -> memory ordering. A consolidation
      // failure is reported but does not turn a successful runtime close into a
      // failed close.
      if (options.consolidate !== false) {
        try {
          consolidation = await this._autoConsolidate(sessionId, session);
        } catch (e) {
          logger.warn(
            `[CodingAgentSessionService] auto-consolidate failed for ${sessionId}: ${e.message}`,
          );
          consolidation = { success: false, error: e.message };
        }
      }
    }

    return {
      success: response.success !== false,
      sessionId,
      consolidation,
    };
  }

  /**
   * Phase J: auto-consolidate session trace into MemoryStore on close.
   * Uses session-core MemoryConsolidator with the session's stored events.
   * Returns the real MemoryConsolidator result for close-pipeline evidence.
   */
  async _autoConsolidate(sessionId, session) {
    const sc = this.sessionCore || require("@chainlesschain/session-core");
    const {
      getMemoryStore,
    } = require("../../session/session-core-singletons.js");
    if (
      !sc.MemoryConsolidator ||
      !sc.TraceStore ||
      typeof getMemoryStore !== "function"
    ) {
      return;
    }

    const memoryStore = this.memoryStore || (await getMemoryStore());
    const traceStore = new sc.TraceStore();

    // Feed session events into trace store
    const events = session?.events || [];
    if (events.length === 0) {
      return;
    }
    for (const evt of events) {
      const traceType = this._mapEventToTraceType(evt);
      if (traceType) {
        traceStore.record({
          sessionId,
          type: traceType.type,
          ts: traceType.ts,
          payload: traceType.payload,
        });
      }
    }

    const consolidator = new sc.MemoryConsolidator({
      memoryStore,
      traceStore,
    });
    const sessionHandle = {
      sessionId,
      agentId: session?.agentId || null,
      runtimeMs: session?.runtimeMs || 0,
    };
    const result = await consolidator.consolidate(sessionHandle, {
      scope: "session",
    });

    logger.info(
      `[CodingAgentSessionService] auto-consolidated ${events.length} events for session ${sessionId}`,
      result,
    );
    return result;
  }

  /**
   * Map a coding-agent event to a session-core TraceEvent type stub.
   * Returns null for events that don't map to trace types.
   */
  _mapEventToTraceType(evt) {
    if (!evt || !evt.type) {
      return null;
    }
    const type = evt.type;
    const payload = evt.payload || evt;

    const timestamp = payload.timestamp || evt.timestamp || null;
    const parsedTimestamp = timestamp ? Date.parse(timestamp) : NaN;
    const ts = Number.isFinite(parsedTimestamp) ? parsedTimestamp : undefined;

    if (type === "request.accepted") {
      return {
        type: "message",
        payload: {
          role: "user",
          content: payload.content || payload.text || "",
        },
        ts,
      };
    }
    if (
      type.includes("assistant.message") ||
      type.includes("assistant.final")
    ) {
      return {
        type: "message",
        payload: {
          role: "assistant",
          content: payload.content || payload.text || "",
        },
        ts,
      };
    }
    if (type.includes("tool.call.started")) {
      return {
        type: "tool_call",
        payload: {
          tool: payload.toolName || payload.name || "",
          args: payload.args || payload.toolArgs || {},
        },
        ts,
      };
    }
    if (type.includes("tool.call.completed")) {
      return {
        type: "tool_result",
        payload: {
          ok: payload.success !== false && payload.isError !== true,
          tool: payload.toolName || payload.name || "",
          result: payload.result || payload.content || "",
          summary:
            payload.summary ||
            (typeof payload.result === "string" ? payload.result : ""),
        },
        ts,
      };
    }
    if (type === "error" || type.includes("tool.call.failed")) {
      return {
        type: "error",
        payload: {
          error: payload.error || payload.message || "",
        },
        ts,
      };
    }
    return null;
  }

  async interruptSession(sessionId) {
    const session = this._requireSession(sessionId);
    const response = await this.bridge.interruptSession(sessionId);

    session.status = "ready";
    session.updatedAt = new Date().toISOString();
    this._removePendingRequestsForSession(session);

    return {
      success: response?.interrupted !== false,
      sessionId,
      interrupted: response?.interrupted !== false,
      wasProcessing: response?.wasProcessing === true,
      interruptedRequestId: response?.interruptedRequestId || null,
    };
  }

  async listWorktrees() {
    const response = await this.bridge.listWorktrees();
    this._emitEvent(
      this._createEvent(
        CODING_AGENT_EVENT_TYPES.WORKTREE_LIST,
        {
          worktrees: Array.isArray(response.worktrees)
            ? response.worktrees
            : [],
        },
        { requestId: response.id || null },
      ),
    );

    return {
      success: true,
      worktrees: Array.isArray(response.worktrees) ? response.worktrees : [],
    };
  }

  async getWorktreeDiff(sessionId, options = {}) {
    const session = this._requireSession(sessionId);
    const branch = options.branch || session.worktree?.branch || null;
    if (!branch) {
      throw new Error(
        `Worktree branch not found for coding agent session: ${sessionId}`,
      );
    }

    const response = await this.bridge.diffWorktree(branch, {
      baseBranch: options.baseBranch || null,
      filePath: options.filePath || null,
    });

    const event = this._createEvent(
      CODING_AGENT_EVENT_TYPES.WORKTREE_DIFF,
      {
        branch,
        filePath: response.filePath || options.filePath || null,
        files: response.files || [],
        summary: response.summary || null,
        diff: response.diff || null,
        record: response.record || null,
      },
      { sessionId, requestId: response.id || null },
    );

    this._storeEvent(sessionId, event);
    this._applySessionMutation(sessionId, event);

    return {
      success: true,
      sessionId,
      branch,
      filePath: response.filePath || options.filePath || null,
      files: response.files || [],
      summary: response.summary || null,
      diff: response.diff || null,
      record: response.record || null,
    };
  }

  async mergeWorktree(sessionId, options = {}) {
    const session = this._requireSession(sessionId);
    const branch = options.branch || session.worktree?.branch || null;
    if (!branch) {
      throw new Error(
        `Worktree branch not found for coding agent session: ${sessionId}`,
      );
    }

    const response = await this.bridge.mergeWorktree(branch, {
      strategy: options.strategy || "merge",
      commitMessage: options.commitMessage || null,
    });

    const event = this._createEvent(
      CODING_AGENT_EVENT_TYPES.WORKTREE_MERGED,
      {
        branch,
        success: response.success !== false,
        strategy: response.strategy || options.strategy || "merge",
        message: response.message || null,
        summary: response.summary || null,
        conflicts: response.conflicts || [],
        suggestions: response.suggestions || [],
        previewEntrypoints: response.previewEntrypoints || [],
        record: response.record || null,
      },
      { sessionId, requestId: response.id || null },
    );

    this._storeEvent(sessionId, event);
    this._applySessionMutation(sessionId, event);

    return {
      success: response.success !== false,
      sessionId,
      branch,
      strategy: response.strategy || options.strategy || "merge",
      message: response.message || null,
      summary: response.summary || null,
      conflicts: response.conflicts || [],
      suggestions: response.suggestions || [],
      previewEntrypoints: response.previewEntrypoints || [],
      record: response.record || null,
    };
  }

  async previewWorktreeMerge(sessionId, options = {}) {
    const session = this._requireSession(sessionId);
    const branch = options.branch || session.worktree?.branch || null;
    if (!branch) {
      throw new Error(
        `Worktree branch not found for coding agent session: ${sessionId}`,
      );
    }

    const response = await this.bridge.previewWorktreeMerge(branch, {
      baseBranch: options.baseBranch || session.worktree?.baseBranch || null,
      strategy: options.strategy || "merge",
    });

    const event = this._createEvent(
      CODING_AGENT_EVENT_TYPES.WORKTREE_MERGE_PREVIEW,
      {
        branch,
        baseBranch:
          response.baseBranch ||
          options.baseBranch ||
          session.worktree?.baseBranch ||
          null,
        success: response.success !== false,
        previewOnly: true,
        strategy: response.strategy || options.strategy || "merge",
        message: response.message || null,
        summary: response.summary || null,
        conflicts: response.conflicts || [],
        suggestions: response.suggestions || [],
        previewEntrypoints: response.previewEntrypoints || [],
        record: response.record || null,
      },
      { sessionId, requestId: response.id || null },
    );

    this._storeEvent(sessionId, event);
    this._applySessionMutation(sessionId, event);

    return {
      success: response.success !== false,
      previewOnly: true,
      sessionId,
      branch,
      baseBranch:
        response.baseBranch ||
        options.baseBranch ||
        session.worktree?.baseBranch ||
        null,
      strategy: response.strategy || options.strategy || "merge",
      message: response.message || null,
      summary: response.summary || null,
      conflicts: response.conflicts || [],
      suggestions: response.suggestions || [],
      previewEntrypoints: response.previewEntrypoints || [],
      record: response.record || null,
    };
  }

  async applyWorktreeAutomationCandidate(sessionId, options = {}) {
    const session = this._requireSession(sessionId);
    const branch = options.branch || session.worktree?.branch || null;
    if (!branch) {
      throw new Error(
        `Worktree branch not found for coding agent session: ${sessionId}`,
      );
    }
    if (!options.filePath || !options.candidateId) {
      throw new Error(
        "Applying a worktree automation candidate requires filePath and candidateId.",
      );
    }

    const response = await this.bridge.applyWorktreeAutomationCandidate(
      branch,
      {
        baseBranch: options.baseBranch || session.worktree?.baseBranch || null,
        filePath: options.filePath,
        candidateId: options.candidateId,
        conflictType: options.conflictType || null,
      },
    );

    const event = this._createEvent(
      CODING_AGENT_EVENT_TYPES.WORKTREE_AUTOMATION_APPLIED,
      {
        branch,
        baseBranch:
          response.baseBranch ||
          options.baseBranch ||
          session.worktree?.baseBranch ||
          null,
        filePath: response.filePath || options.filePath,
        candidateId: response.candidateId || options.candidateId,
        message: response.message || null,
        files: response.files || [],
        summary: response.summary || null,
        diff: response.diff || null,
        record: response.record || null,
      },
      { sessionId, requestId: response.id || null },
    );

    this._storeEvent(sessionId, event);
    this._applySessionMutation(sessionId, event);

    return {
      success: true,
      sessionId,
      branch,
      baseBranch:
        response.baseBranch ||
        options.baseBranch ||
        session.worktree?.baseBranch ||
        null,
      filePath: response.filePath || options.filePath,
      candidateId: response.candidateId || options.candidateId,
      message: response.message || null,
      files: response.files || [],
      summary: response.summary || null,
      diff: response.diff || null,
      record: response.record || null,
    };
  }

  async sendMessage(sessionId, content) {
    const session = this._requireSession(sessionId);
    this._assertHighRiskExecutionConfirmed(session);
    const requestId = `session-message-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    this.requestSessionMap.set(requestId, sessionId);
    session.pendingRequests.push(requestId);
    session.status = "running";
    session.updatedAt = new Date().toISOString();
    session.history.push({ role: "user", content });

    this.bridge.send({
      id: requestId,
      type: "session-message",
      sessionId,
      content,
    });

    this._storeEvent(
      sessionId,
      this._createEvent(
        CODING_AGENT_EVENT_TYPES.REQUEST_ACCEPTED,
        { content },
        { sessionId, requestId },
      ),
    );

    return {
      success: true,
      sessionId,
      requestId,
    };
  }

  /**
   * Respond to a question forwarded by the CLI WS bridge. MCP elicitation and
   * AskUserQuestion deliberately share the same `session-answer` wire
   * protocol; the only difference is how the renderer presents the payload.
   */
  async respondQuestion(sessionId, payload = {}) {
    const session = this._requireSession(sessionId);
    const requestId = normalizeCorrelationId(payload.requestId);
    if (!requestId) {
      throw new Error("Question requestId is required");
    }

    const questionKey = this._questionKey(session.sessionId, requestId);
    const pending = this.pendingQuestions.get(questionKey);
    if (!pending) {
      const belongsToAnotherSession = [...this.pendingQuestions.values()].some(
        (entry) =>
          entry.requestId === requestId &&
          entry.sessionId !== session.sessionId,
      );
      if (belongsToAnotherSession) {
        throw new Error(
          `Question request ${requestId} belongs to a different session`,
        );
      }
      throw new Error(`Question request is no longer pending: ${requestId}`);
    }
    if (pending.expiresAt && Date.now() >= pending.expiresAt) {
      this.pendingQuestions.delete(questionKey);
      if (session.status === "waiting_input") {
        session.status = "running";
      }
      throw new Error(`Question request is no longer pending: ${requestId}`);
    }

    this._assertQuestionBinding(pending, payload);

    const action = ["accept", "decline", "cancel"].includes(payload.action)
      ? payload.action
      : payload.answer == null
        ? "cancel"
        : "accept";
    let acceptedAnswer = payload.answer ?? null;
    if (
      action === "accept" &&
      pending.metadataKind === "mcp_elicitation" &&
      pending.requestedSchema
    ) {
      const model = compileElicitationSchema(pending.requestedSchema);
      // Unsupported schemas stay on the explicit raw-JSON fallback path. For
      // the MCP restricted vocabulary, however, the trusted main process
      // validates and sanitizes the renderer response before it reaches CLI.
      if (model.supported) {
        const submission = prepareElicitationSubmission(model, acceptedAnswer);
        if (!submission.valid) {
          throw new Error(
            `MCP elicitation answer is invalid: ${submission.errors
              .slice(0, 3)
              .map((error) => error.message)
              .join("; ")}`,
          );
        }
        acceptedAnswer = submission.value;
      }
    }

    const answerPayload = {
      sessionId: session.sessionId,
      requestId: pending.requestId,
      answer: action === "accept" ? acceptedAnswer : null,
      ...(pending.turnId
        ? { turnId: pending.turnId, turn_id: pending.turnId }
        : {}),
      ...(pending.toolUseId
        ? {
            toolUseId: pending.toolUseId,
            tool_use_id: pending.toolUseId,
          }
        : {}),
      ...(pending.binding !== null ? { binding: pending.binding } : {}),
    };
    let transportRequestId = null;
    if (typeof this.bridge.request === "function") {
      const response = await this.bridge.request(
        "session-answer",
        answerPayload,
        ["command.response", "result"],
      );
      transportRequestId = response?.id || response?.requestId || null;
    } else {
      transportRequestId = `session-answer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      this.bridge.send({
        id: transportRequestId,
        type: "session-answer",
        ...answerPayload,
      });
    }

    this.pendingQuestions.delete(questionKey);
    session.status = "running";
    session.updatedAt = new Date().toISOString();

    this._storeEvent(
      session.sessionId,
      this._createEvent(
        "question_resolved",
        {
          requestId: pending.requestId,
          action,
          via: action === "accept" ? "user-answer" : "user-cancel",
          turnId: pending.turnId,
          toolUseId: pending.toolUseId,
        },
        {
          sessionId: session.sessionId,
          requestId: pending.requestId,
        },
      ),
    );

    return {
      success: true,
      sessionId: session.sessionId,
      requestId: pending.requestId,
      turnId: pending.turnId,
      toolUseId: pending.toolUseId,
      transportRequestId,
      action,
    };
  }

  /** Backward-compatible renderer/Main API name for MCP callers. */
  async respondElicitation(sessionId, payload = {}) {
    return this.respondQuestion(sessionId, payload);
  }

  async enterPlanMode(sessionId) {
    return this._sendSlashCommand(sessionId, "/plan");
  }

  async showPlan(sessionId) {
    return this._sendSlashCommand(sessionId, "/plan show");
  }

  async approvePlan(sessionId) {
    return this._sendSlashCommand(sessionId, "/plan approve");
  }

  async confirmHighRiskExecution(sessionId) {
    const session = this._requireSession(sessionId);

    session.highRiskConfirmationGranted = true;
    session.updatedAt = new Date().toISOString();

    this._storeEvent(
      sessionId,
      this._createEvent(
        CODING_AGENT_EVENT_TYPES.HIGH_RISK_CONFIRMED,
        {
          sessionId,
          tools: session.highRiskToolNames || [],
        },
        { sessionId },
      ),
    );

    await this._syncSessionPolicy(session);

    return {
      success: true,
      sessionId,
      highRiskConfirmationGranted: true,
      tools: session.highRiskToolNames || [],
    };
  }

  async respondApproval(sessionId, payload = {}) {
    const session = this._requireSession(sessionId);
    const decision = await normalizeApprovalDecision(payload);
    const approvalType =
      payload.approvalType || this._inferApprovalType(session);

    if (payload.requestId || approvalType === "tool") {
      return this._respondToolApproval(session, payload, decision);
    }

    if (
      decision.kind === "acceptForTurn" ||
      decision.kind === "acceptForSession"
    ) {
      throw new Error(
        "Persistent grants require an exact pending tool approval request.",
      );
    }

    if (decision.kind === "acceptOnce") {
      if (approvalType === "high-risk") {
        const result = await this.confirmHighRiskExecution(sessionId);
        this._storeEvent(
          sessionId,
          this._createEvent(
            CODING_AGENT_EVENT_TYPES.APPROVAL_GRANTED,
            {
              sessionId,
              approvalType,
              decision,
              tools: session.highRiskToolNames || [],
            },
            { sessionId },
          ),
        );
        return {
          ...result,
          approvalType,
          decision,
          status: "granted",
        };
      }

      const result = await this.approvePlan(sessionId);
      return {
        ...result,
        approvalType: "plan",
        decision,
        status: "granted",
      };
    }

    if (decision.kind === "decline" || decision.kind === "cancel") {
      if (approvalType === "high-risk") {
        session.highRiskConfirmationGranted = false;
        session.updatedAt = new Date().toISOString();
        this._storeEvent(
          sessionId,
          this._createEvent(
            CODING_AGENT_EVENT_TYPES.APPROVAL_DENIED,
            {
              sessionId,
              approvalType,
              decision,
              tools: session.highRiskToolNames || [],
            },
            { sessionId },
          ),
        );
        await this._syncSessionPolicy(session);
        return {
          success: true,
          sessionId,
          approvalType,
          decision,
          status: "denied",
          highRiskConfirmationGranted: false,
          tools: session.highRiskToolNames || [],
        };
      }

      const result = await this.rejectPlan(sessionId);
      return {
        ...result,
        approvalType: "plan",
        decision,
        status: "denied",
      };
    }

    throw new Error(`Unsupported approval decision: ${decision.kind}`);
  }

  async _respondToolApproval(session, payload, decision) {
    const requestId = normalizeCorrelationId(payload.requestId);
    if (!requestId) {
      throw new Error("Tool approval requestId is required");
    }
    const approvalKey = this._approvalKey(session.sessionId, requestId);
    const pending = this.pendingApprovals.get(approvalKey);
    if (!pending) {
      const belongsToAnotherSession = [...this.pendingApprovals.values()].some(
        (approval) =>
          approval.requestId === requestId &&
          approval.sessionId !== String(session.sessionId),
      );
      if (belongsToAnotherSession) {
        throw new Error(
          `Approval request ${requestId} belongs to a different session`,
        );
      }
      throw new Error(`Approval request is no longer pending: ${requestId}`);
    }
    if (pending.status !== "pending") {
      throw new Error(`Approval request is already settling: ${requestId}`);
    }
    if (
      payload.binding &&
      (!pending.binding || payload.binding !== pending.binding)
    ) {
      throw new Error(`Approval binding does not match request ${requestId}`);
    }

    let approved = ["acceptOnce", "acceptForTurn", "acceptForSession"].includes(
      decision.kind,
    );
    if (approved && !pending.binding) {
      throw new Error(`Approval request binding is required: ${requestId}`);
    }

    let boundDecision = decision;
    if (
      decision.kind === "acceptForTurn" ||
      decision.kind === "acceptForSession"
    ) {
      if (pending.requestedPermissions.length === 0) {
        throw new Error(
          `Approval request has no reusable permission: ${requestId}`,
        );
      }
      if (
        Array.isArray(decision.permissions) &&
        decision.permissions.some(
          (permission) =>
            !pending.requestedPermissions.some((trusted) =>
              samePermission(permission, trusted),
            ),
        )
      ) {
        throw new Error(`Approval permissions exceed request ${requestId}`);
      }
      boundDecision = {
        kind: decision.kind,
        permissions: pending.requestedPermissions.map((permission) => ({
          ...permission,
        })),
      };
      const { validateApprovalDecision } = await getAgentProtocol();
      const validation = validateApprovalDecision(boundDecision);
      if (!validation.ok) {
        throw new Error(`Invalid bound ApprovalDecision for ${requestId}`);
      }
    }

    pending.status = "settling";
    const answerPayload = {
      sessionId: session.sessionId,
      requestId,
      answer: { decision: boundDecision },
      binding: pending.binding,
    };
    try {
      if (typeof this.bridge.request === "function") {
        const response = await this.bridge.request(
          "session-answer",
          answerPayload,
          ["command.response", "result"],
        );
        if (response?.success === false || response?.settled === false) {
          throw new Error(
            `Approval request lost the settlement race: ${requestId}`,
          );
        }
        if (
          approved &&
          (response?.approved === false ||
            response?.reason === "binding_mismatch_denied")
        ) {
          approved = false;
          boundDecision = { kind: "decline" };
        } else if (approved && response?.decisionKind === "acceptOnce") {
          // Persistence may have failed. Never report a reusable grant when
          // the host only approved the current operation.
          boundDecision = { kind: "acceptOnce" };
        }
      } else {
        this.bridge.send({
          id: `approval-answer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          type: "session-answer",
          ...answerPayload,
        });
      }
    } catch (error) {
      pending.status = "pending";
      throw error;
    }

    this.pendingApprovals.delete(approvalKey);
    session.status = "running";
    session.updatedAt = new Date().toISOString();
    this._storeEvent(
      session.sessionId,
      this._createEvent(
        approved
          ? CODING_AGENT_EVENT_TYPES.APPROVAL_GRANTED
          : CODING_AGENT_EVENT_TYPES.APPROVAL_DENIED,
        {
          source: "desktop-tool-approval",
          approvalType: "tool",
          requestId,
          decision: boundDecision,
          tool: pending.tool,
          risk: pending.risk,
          binding: pending.binding,
          requestedPermissions: pending.requestedPermissions,
        },
        { sessionId: session.sessionId, requestId },
      ),
    );
    if (
      decision.kind === "acceptForTurn" ||
      decision.kind === "acceptForSession"
    ) {
      await this._refreshApprovalGrants(session);
    }
    return {
      success: true,
      sessionId: session.sessionId,
      requestId,
      approvalType: "tool",
      decision: boundDecision,
      status: approved ? "granted" : "denied",
      grants: session.approvalGrants || [],
    };
  }

  async rejectPlan(sessionId) {
    return this._sendSlashCommand(sessionId, "/plan reject");
  }

  async cancelSession(sessionId) {
    return this.closeSession(sessionId);
  }

  getSessionState(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return { success: false, error: `Session not found: ${sessionId}` };
    }

    // Return shallow copies of the mutable arrays so renderer-side consumers
    // (or test assertions) cannot mutate internal session state by accident.
    return {
      success: true,
      session: {
        sessionId: session.sessionId,
        status: session.status,
        provider: session.provider || null,
        model: session.model || null,
        projectRoot: session.projectRoot || null,
        baseProjectRoot: session.baseProjectRoot || null,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        history: Array.isArray(session.history) ? [...session.history] : [],
        pendingRequests: Array.isArray(session.pendingRequests)
          ? [...session.pendingRequests]
          : [],
        pendingQuestions: [...this.pendingQuestions.values()]
          .filter((question) => question.sessionId === String(sessionId))
          .map((question) => ({ ...question })),
        pendingApprovals: [...this.pendingApprovals.values()]
          .filter((approval) => approval.sessionId === String(sessionId))
          .map((approval) => ({
            ...approval,
            requestedPermissions: approval.requestedPermissions.map(
              (permission) => ({ ...permission }),
            ),
          })),
        approvalGrants: Array.isArray(session.approvalGrants)
          ? session.approvalGrants.map((grant) => ({
              ...grant,
              permission: grant.permission
                ? { ...grant.permission }
                : grant.permission,
            }))
          : [],
        lastPlanSummary: session.lastPlanSummary || null,
        lastPlanItems: Array.isArray(session.lastPlanItems)
          ? [...session.lastPlanItems]
          : [],
        planModeState: session.planModeState || "inactive",
        requiresHighRiskConfirmation:
          session.requiresHighRiskConfirmation === true,
        highRiskConfirmationGranted:
          session.highRiskConfirmationGranted === true,
        highRiskToolNames: Array.isArray(session.highRiskToolNames)
          ? [...session.highRiskToolNames]
          : [],
        worktreeIsolation: session.worktreeIsolation === true,
        worktree: session.worktree || null,
      },
    };
  }

  getSessionEvents(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return { success: false, error: `Session not found: ${sessionId}` };
    }

    return {
      success: true,
      events: Array.isArray(session.events) ? [...session.events] : [],
    };
  }

  async listBackgroundTasks(options = {}) {
    const response = await this.bridge.listBackgroundTasks();
    let tasks = Array.isArray(response.tasks) ? response.tasks : [];

    if (options.status) {
      tasks = tasks.filter((task) => task?.status === options.status);
    }

    return {
      success: true,
      tasks,
    };
  }

  async getBackgroundTask(taskId) {
    const response = await this.bridge.getBackgroundTask(taskId);
    return {
      success: true,
      task: response.task || null,
    };
  }

  async getBackgroundTaskHistory(taskId, options = {}) {
    const response = await this.bridge.getBackgroundTaskHistory(
      taskId,
      options,
    );
    return {
      success: true,
      taskId,
      history: response.history || [],
    };
  }

  async stopBackgroundTask(taskId) {
    const response = await this.bridge.stopBackgroundTask(taskId);
    return {
      success:
        response?.taskId === taskId || response?.type === "tasks-stopped",
      taskId: response?.taskId || taskId,
    };
  }

  /**
   * List sub-agents scoped to a parent session (or global if none given).
   *
   * Sub-agents are spawned from inside the CLI runtime via the
   * `spawn_sub_agent` tool; this IPC surface lets the renderer show the
   * child-agent roster alongside the normal session list without having to
   * subscribe to every lifecycle event.
   */
  async listSubAgents(sessionId) {
    const response = await this.bridge.listSubAgents(sessionId);
    return {
      success: true,
      sessionId: sessionId || null,
      active: Array.isArray(response.active) ? response.active : [],
      history: Array.isArray(response.history) ? response.history : [],
      stats: response.stats || null,
    };
  }

  async getSubAgent(subAgentId, sessionId) {
    const response = await this.bridge.getSubAgent(subAgentId, sessionId);
    return {
      success: true,
      subAgent: response.subAgent || null,
    };
  }

  /**
   * Enter review mode on a session. Subsequent sendMessage calls are
   * rejected with REVIEW_BLOCKING by the CLI runtime until the review
   * is resolved via `resolveReview`.
   */
  async enterReview(sessionId, options = {}) {
    const response = await this.bridge.enterReview(sessionId, options);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      reviewState: response.reviewState || null,
    };
  }

  /**
   * Append a comment and/or toggle a checklist item on the active review.
   */
  async submitReviewComment(sessionId, update = {}) {
    const response = await this.bridge.submitReviewComment(sessionId, update);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      reviewState: response.reviewState || null,
    };
  }

  /**
   * Resolve the current review with approved/rejected and unblock the
   * session message gate.
   */
  async resolveReview(sessionId, payload = {}) {
    const response = await this.bridge.resolveReview(sessionId, payload);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      reviewState: response.reviewState || null,
    };
  }

  /**
   * Fetch the current review snapshot (null if no review is active).
   */
  async getReviewState(sessionId) {
    const response = await this.bridge.getReviewState(sessionId);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      reviewState: response.reviewState || null,
    };
  }

  /**
   * Propose a patch (batch of file edits) for user preview. The patch is
   * stored on the CLI session's pendingPatches map and surfaced to the
   * renderer via the patch.proposed event envelope.
   */
  async proposePatch(sessionId, payload = {}) {
    const response = await this.bridge.proposePatch(sessionId, payload);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      patch: response.patch || null,
    };
  }

  /**
   * Apply a previously-proposed patch. Note: physical file writes are the
   * caller's responsibility — this method only records the decision on the
   * session state.
   */
  async applyPatch(sessionId, patchId, options = {}) {
    const response = await this.bridge.applyPatch(sessionId, patchId, options);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      patch: response.patch || null,
    };
  }

  /**
   * Reject/discard a previously-proposed patch.
   */
  async rejectPatch(sessionId, patchId, options = {}) {
    const response = await this.bridge.rejectPatch(sessionId, patchId, options);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      patch: response.patch || null,
    };
  }

  /**
   * Fetch the patch summary for a session.
   */
  async getPatchSummary(sessionId) {
    const response = await this.bridge.getPatchSummary(sessionId);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      summary: response.summary || null,
    };
  }

  /**
   * Create a session-scoped task graph. Each node has { id, title,
   * dependsOn[], metadata }. The graph is persisted to session metadata.
   */
  async createTaskGraph(sessionId, payload = {}) {
    const response = await this.bridge.createTaskGraph(sessionId, payload);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      graph: response.graph || null,
    };
  }

  async addTaskNode(sessionId, node) {
    const response = await this.bridge.addTaskNode(sessionId, node);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      graph: response.graph || null,
      nodeId: response.nodeId || (node && node.id) || null,
    };
  }

  async updateTaskNode(sessionId, nodeId, updates = {}) {
    const response = await this.bridge.updateTaskNode(
      sessionId,
      nodeId,
      updates,
    );
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      graph: response.graph || null,
      nodeId: response.nodeId || nodeId,
    };
  }

  async advanceTaskGraph(sessionId) {
    const response = await this.bridge.advanceTaskGraph(sessionId);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      graph: response.graph || null,
      becameReady: Array.isArray(response.becameReady)
        ? response.becameReady
        : [],
    };
  }

  async getTaskGraph(sessionId) {
    const response = await this.bridge.getTaskGraph(sessionId);
    return {
      success: true,
      sessionId: response.sessionId || sessionId,
      graph: response.graph || null,
    };
  }

  async getStatus() {
    const tools = await this.toolAdapter.listAvailableTools();
    const harness = await this.getHarnessStatus();
    return {
      success: true,
      server: {
        connected: this.bridge.connected,
        host: this.bridge.host,
        port: this.bridge.port,
      },
      sessionCount: this.sessions.size,
      tools,
      toolSummary: this.toolAdapter.summarizeTools(tools),
      permissionPolicy: this.permissionGate.getPolicySummary({ tools }),
      harness: harness.harness,
    };
  }

  async getHarnessStatus() {
    const tasksResult = await this.listBackgroundTasks().catch(() => ({
      success: false,
      tasks: [],
    }));
    const tasks = Array.isArray(tasksResult.tasks) ? tasksResult.tasks : [];
    const sessions = [...this.sessions.values()];

    return {
      success: true,
      harness: {
        sessions: {
          total: sessions.length,
          running: sessions.filter((session) => session.status === "running")
            .length,
          waitingApproval: sessions.filter(
            (session) => session.status === "waiting_approval",
          ).length,
          active: sessions.filter((session) => session.status !== "closed")
            .length,
        },
        worktrees: {
          tracked: sessions.filter((session) => session.worktree).length,
          isolated: sessions.filter(
            (session) => session.worktreeIsolation === true,
          ).length,
          dirty: sessions.filter(
            (session) => session.worktree?.hasChanges === true,
          ).length,
        },
        backgroundTasks: this._summarizeBackgroundTasks(tasks),
      },
    };
  }

  async shutdown() {
    await this.bridge.shutdown();
  }

  async _sendSlashCommand(sessionId, command) {
    const session = this._requireSession(sessionId);
    const requestId = `slash-command-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    this.requestSessionMap.set(requestId, sessionId);
    session.pendingRequests.push(requestId);
    session.updatedAt = new Date().toISOString();

    this.bridge.send({
      id: requestId,
      type: "slash-command",
      sessionId,
      command,
    });

    return {
      success: true,
      sessionId,
      requestId,
      command,
    };
  }

  _requireSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Coding agent session not found: ${sessionId}`);
    }
    return session;
  }

  _assertHighRiskExecutionConfirmed(session) {
    if (
      !session?.requiresHighRiskConfirmation ||
      session.highRiskConfirmationGranted === true
    ) {
      return;
    }

    this._storeEvent(
      session.sessionId,
      this._createEvent(
        CODING_AGENT_EVENT_TYPES.HIGH_RISK_CONFIRMATION_REQUIRED,
        {
          tools: session.highRiskToolNames || [],
          items: (session.highRiskToolNames || []).map((toolName) => ({
            toolName,
            riskLevel: "high",
            title: toolName,
          })),
          reason:
            "High-risk execution confirmation is still required before the agent can continue.",
        },
        { sessionId: session.sessionId },
      ),
    );

    throw new Error(
      session.highRiskToolNames?.length
        ? `High-risk confirmation required before continuing: ${session.highRiskToolNames.join(", ")}`
        : "High-risk confirmation required before continuing.",
    );
  }

  _handleBridgeMessage(message) {
    if (message?.type === "host-tool-call") {
      this._handleHostToolCall(message).catch((error) => {
        logger.warn(
          `[CodingAgentSessionService] Failed to execute hosted tool ${message?.toolName || "unknown"}: ${error.message}`,
        );
      });
      return;
    }

    const messagePayload =
      message?.payload && typeof message.payload === "object"
        ? message.payload
        : null;
    const explicitSessionId =
      message.sessionId ||
      message.session_id ||
      messagePayload?.sessionId ||
      messagePayload?.session_id ||
      (message.id ? this.requestSessionMap.get(message.id) : null) ||
      null;
    const traceId =
      typeof (message.trace_id || messagePayload?.trace_id) === "string"
        ? message.trace_id || messagePayload.trace_id
        : null;
    const sessionId =
      explicitSessionId ||
      (traceId ? this.agentStreamTraceSessions.get(traceId) : null) ||
      null;

    if (traceId && explicitSessionId) {
      if (
        !this.agentStreamTraceSessions.has(traceId) &&
        this.agentStreamTraceSessions.size >= MAX_AGENT_STREAM_TRACE_SESSIONS
      ) {
        const oldestTraceId = this.agentStreamTraceSessions.keys().next().value;
        this.agentStreamTraceSessions.delete(oldestTraceId);
      }
      this.agentStreamTraceSessions.delete(traceId);
      this.agentStreamTraceSessions.set(traceId, explicitSessionId);
    }

    if (sessionId && !this.sessions.has(sessionId)) {
      if (!this._isExpectedSessionBootstrapMessage(message)) {
        // We only see this when the CLI emits a session-bound event before the
        // host has registered the session locally (e.g. resume race, or events
        // arriving after a process restart). Log it so anomalies are visible
        // instead of silently materializing ghost sessions.
        logger.warn(
          `[CodingAgentSessionService] Materializing previously-unknown session ${sessionId} from bridge message type=${message.type || "unknown"}`,
        );
      }
      this.sessions.set(sessionId, {
        sessionId,
        status: "ready",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        history: [],
        events: [],
        pendingRequests: [],
        lastPlanSummary: null,
        planModeState: "inactive",
        lastPlanItems: [],
        requiresHighRiskConfirmation: false,
        highRiskConfirmationGranted: false,
        highRiskToolNames: [],
        approvalGrants: [],
      });
    }

    const normalized = this._normalizeMessage(message, sessionId);
    if (sessionId) {
      if (QUESTION_REQUEST_EVENT_TYPES.has(normalized.type)) {
        if (
          normalized.payload?.approval &&
          typeof normalized.payload.approval === "object"
        ) {
          this._trackPendingApproval(sessionId, normalized);
        } else {
          this._trackPendingQuestion(sessionId, normalized);
        }
      } else if (QUESTION_RESOLVED_EVENT_TYPES.has(normalized.type)) {
        this._resolvePendingQuestionFromEvent(sessionId, normalized);
      }
      this._storeEvent(sessionId, normalized);
      const policyChanged = this._applySessionMutation(sessionId, normalized);
      if (policyChanged) {
        this._syncSessionPolicy(sessionId).catch((error) => {
          logger.warn(
            `[CodingAgentSessionService] Failed to sync session policy for ${sessionId}: ${error.message}`,
          );
        });
      }
      this._emitDerivedEvents(sessionId, normalized);
    } else {
      this._emitEvent(normalized);
    }
  }

  _isExpectedSessionBootstrapMessage(message) {
    return (
      message?.type === "session-created" ||
      message?.type === "session-resumed" ||
      (message?.type === "system" && message?.subtype === "init")
    );
  }

  _normalizeMessage(message, sessionId) {
    // Always prefer the resolved sessionId (from requestSessionMap) over the
    // raw message.sessionId, which the CLI sometimes omits on response messages.
    const resolvedSessionId =
      sessionId ||
      message.sessionId ||
      message.session_id ||
      message.payload?.sessionId ||
      message.payload?.session_id ||
      null;

    if (QUESTION_REQUEST_EVENT_TYPES.has(message?.type)) {
      return this._normalizeQuestionMessage(message, resolvedSessionId);
    }

    // Canonical Agent stream events are projected into the existing Desktop
    // Coding Agent envelope only when a real semantic equivalent exists. The
    // complete original event remains in payload, including exact approval
    // bindings and additive fields needed by causal conformance tooling.
    const agentStreamProjection = projectAgentStreamMessage(message);
    if (agentStreamProjection) {
      return this._createEvent(
        agentStreamProjection.type,
        agentStreamProjection.payload,
        {
          sessionId: resolvedSessionId,
          requestId: message.id,
          sequence: Number.isInteger(message.seq) ? message.seq : undefined,
          ...(typeof message.event_id === "string" &&
          /^[A-Za-z0-9._:-]{1,96}$/.test(message.event_id) &&
          Number.isSafeInteger(message.seq) &&
          message.seq > 0
            ? { eventId: message.event_id }
            : {}),
          meta: {
            agentStreamType: message.type,
            ...(typeof message.agent_task_id === "string" &&
            /^[A-Za-z0-9._:-]{1,160}$/.test(message.agent_task_id)
              ? { taskId: message.agent_task_id }
              : {}),
            ...(typeof message.trace_id === "string"
              ? { traceId: message.trace_id }
              : {}),
          },
        },
      );
    }

    // CLI runtime now emits unified envelopes natively (source: "cli-runtime").
    // Detect them by the v1.0 envelope shape and pass through unchanged so we
    // do not double-wrap. Augment with the resolved sessionId if missing.
    if (
      message &&
      message.version === "1.0" &&
      typeof message.type === "string" &&
      message.payload &&
      typeof message.payload === "object" &&
      Object.prototype.hasOwnProperty.call(message, "eventId")
    ) {
      if (!message.sessionId && resolvedSessionId) {
        return { ...message, sessionId: resolvedSessionId };
      }
      return message;
    }

    // Legacy kebab-case raw messages still arrive from the request/response
    // path (session-protocol.js) — wrap them via mapLegacyType so the same
    // unified envelope shape flows downstream regardless of source path.
    return this._createEvent(message.type || "unknown", message, {
      sessionId: resolvedSessionId,
      requestId: message.id,
    });
  }

  _normalizeQuestionMessage(message, sessionId) {
    const isEnvelope =
      message &&
      message.version === "1.0" &&
      message.payload &&
      typeof message.payload === "object" &&
      Object.prototype.hasOwnProperty.call(message, "eventId");
    const source = isEnvelope ? message.payload : message;
    const requestId = this._questionRequestId(message);
    const metadata =
      source?.metadata && typeof source.metadata === "object"
        ? source.metadata
        : {};
    const bindingObject =
      source?.binding && typeof source.binding === "object"
        ? source.binding
        : null;
    const turnId = normalizeCorrelationId(
      firstDefined(
        source?.turnId,
        source?.turn_id,
        metadata.turnId,
        metadata.turn_id,
        bindingObject?.turnId,
        bindingObject?.turn_id,
      ),
    );
    const toolUseId = normalizeCorrelationId(
      firstDefined(
        source?.toolUseId,
        source?.tool_use_id,
        source?.toolCallId,
        source?.tool_call_id,
        metadata.toolUseId,
        metadata.tool_use_id,
        metadata.toolCallId,
        metadata.tool_call_id,
        bindingObject?.toolUseId,
        bindingObject?.tool_use_id,
        bindingObject?.toolCallId,
        bindingObject?.tool_call_id,
      ),
    );
    const payload = {
      ...source,
      requestId,
      sessionId,
      ...(turnId ? { turnId, turn_id: turnId } : {}),
      ...(toolUseId ? { toolUseId, tool_use_id: toolUseId } : {}),
    };

    if (isEnvelope) {
      return {
        ...message,
        sessionId,
        requestId,
        payload,
      };
    }

    return this._createEvent(message.type, payload, {
      sessionId,
      requestId,
    });
  }

  _questionRequestId(message) {
    const source =
      message?.payload && typeof message.payload === "object"
        ? message.payload
        : message;
    const requestId =
      message?.type === "question_request"
        ? firstDefined(
            source?.id,
            source?.requestId,
            message?.requestId,
            message?.id,
          )
        : firstDefined(
            source?.requestId,
            source?.id,
            message?.requestId,
            message?.id,
          );
    return normalizeCorrelationId(requestId);
  }

  _questionKey(sessionId, requestId) {
    return `${String(sessionId)}\u0000${String(requestId)}`;
  }

  _approvalKey(sessionId, requestId) {
    return `${String(sessionId)}\u0000${String(requestId)}`;
  }

  _trackPendingApproval(sessionId, event) {
    const session = this.sessions.get(sessionId);
    const requestId = this._questionRequestId(event);
    const payload = event.payload || {};
    const approval = payload.approval || {};
    if (!session || !requestId) {
      logger.warn(
        `[CodingAgentSessionService] Ignoring approval without session/request binding session=${sessionId || "-"} request=${requestId || "-"}`,
      );
      return;
    }
    const binding =
      typeof payload.binding === "string" && payload.binding
        ? payload.binding
        : null;
    const requestedPermissions = normalizeRequestedPermissions(
      firstDefined(
        approval.requestedPermissions,
        approval.requested_permissions,
        payload.requestedPermissions,
        payload.requested_permissions,
      ),
    );
    const pending = {
      sessionId: String(sessionId),
      requestId,
      binding,
      tool: typeof approval.tool === "string" ? approval.tool : null,
      command: typeof approval.command === "string" ? approval.command : null,
      risk: typeof approval.risk === "string" ? approval.risk : null,
      rule: typeof approval.rule === "string" ? approval.rule : null,
      question: typeof payload.question === "string" ? payload.question : null,
      requestedPermissions,
      receivedAt: event.timestamp || new Date().toISOString(),
      status: "pending",
    };
    this.pendingApprovals.set(this._approvalKey(sessionId, requestId), pending);
    session.status = "waiting_approval";
    session.updatedAt = pending.receivedAt;
  }

  _trackPendingQuestion(sessionId, event) {
    const session = this.sessions.get(sessionId);
    const requestId = this._questionRequestId(event);
    if (!session || !requestId) {
      logger.warn(
        `[CodingAgentSessionService] Ignoring question without session/request binding session=${sessionId || "-"} request=${requestId || "-"}`,
      );
      return;
    }

    const payload = event.payload || {};
    const metadata =
      payload.metadata && typeof payload.metadata === "object"
        ? payload.metadata
        : {};
    const timeoutMs = Number(
      firstDefined(payload.timeoutMs, payload.metadata?.timeoutMs),
    );
    const binding =
      payload.binding === undefined || payload.binding === null
        ? null
        : payload.binding;
    const pending = {
      sessionId: String(sessionId),
      requestId,
      turnId: normalizeCorrelationId(
        firstDefined(payload.turnId, payload.turn_id),
      ),
      toolUseId: normalizeCorrelationId(
        firstDefined(
          payload.toolUseId,
          payload.tool_use_id,
          payload.toolCallId,
          payload.tool_call_id,
        ),
      ),
      binding,
      metadataKind: typeof metadata.kind === "string" ? metadata.kind : null,
      requestedSchema: firstDefined(
        payload.requestedSchema,
        metadata.requestedSchema,
      ),
      receivedAt: event.timestamp || new Date().toISOString(),
      expiresAt:
        Number.isFinite(timeoutMs) && timeoutMs > 0
          ? Date.now() + timeoutMs
          : null,
    };

    this.pendingQuestions.set(this._questionKey(sessionId, requestId), pending);
    session.status = "waiting_input";
    session.updatedAt = pending.receivedAt;
  }

  _resolvePendingQuestionFromEvent(sessionId, event) {
    const requestId = this._questionRequestId(event);
    if (!requestId) {
      return;
    }
    this.pendingQuestions.delete(this._questionKey(sessionId, requestId));
    const session = this.sessions.get(sessionId);
    if (session && session.status === "waiting_input") {
      session.status = "running";
      session.updatedAt = event.timestamp || new Date().toISOString();
    }
  }

  _assertQuestionBinding(pending, payload) {
    const suppliedTurnId = normalizeCorrelationId(
      firstDefined(payload.turnId, payload.turn_id),
    );
    const suppliedToolUseId = normalizeCorrelationId(
      firstDefined(
        payload.toolUseId,
        payload.tool_use_id,
        payload.toolCallId,
        payload.tool_call_id,
      ),
    );

    for (const [label, expected, actual] of [
      ["turnId", pending.turnId, suppliedTurnId],
      ["toolUseId", pending.toolUseId, suppliedToolUseId],
    ]) {
      if (expected && !actual) {
        throw new Error(
          `Question response ${label} is required for request ${pending.requestId}`,
        );
      }
      if (expected && actual !== expected) {
        throw new Error(
          `Question response ${label} does not match request ${pending.requestId}`,
        );
      }
    }
  }

  _applySessionMutation(sessionId, event) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return false;
    }

    session.updatedAt = event.timestamp;
    let policyChanged = false;

    switch (event.type) {
      case CODING_AGENT_EVENT_TYPES.SESSION_STARTED:
      case CODING_AGENT_EVENT_TYPES.SESSION_RESUMED:
        this._removePendingQuestionsForSession(sessionId);
        this._removePendingApprovalsForSession(sessionId);
        session.status = "ready";
        session.planModeState = "inactive";
        session.lastPlanItems = [];
        session.requiresHighRiskConfirmation = false;
        session.highRiskConfirmationGranted = false;
        session.highRiskToolNames = [];
        if (event.payload.record?.provider) {
          session.provider = event.payload.record.provider;
        }
        if (event.payload.record?.model) {
          session.model = event.payload.record.model;
        }
        if (event.payload.record?.projectRoot) {
          session.projectRoot = event.payload.record.projectRoot;
        }
        if (event.payload.record?.baseProjectRoot) {
          session.baseProjectRoot = event.payload.record.baseProjectRoot;
        }
        if (
          Object.prototype.hasOwnProperty.call(
            event.payload.record || {},
            "worktree",
          )
        ) {
          session.worktree = event.payload.record?.worktree || null;
        }
        if (
          Object.prototype.hasOwnProperty.call(
            event.payload.record || {},
            "worktreeIsolation",
          )
        ) {
          session.worktreeIsolation =
            event.payload.record?.worktreeIsolation === true;
        }
        if (Array.isArray(event.payload.history)) {
          session.history = event.payload.history;
        }
        break;
      case CODING_AGENT_EVENT_TYPES.REQUEST_ACCEPTED:
      case CODING_AGENT_EVENT_TYPES.REQUEST_REJECTED:
        if (
          event.meta?.agentStreamType === "result" &&
          event.payload.receiptStatus
        ) {
          this._completePendingRequest(session, event.requestId);
          session.lastInputReceipt = {
            status: event.payload.receiptStatus,
            message: event.payload.message,
          };
          if (!session.pendingRequests?.length) {
            session.status = "ready";
          }
        }
        break;
      case CODING_AGENT_EVENT_TYPES.ASSISTANT_FINAL:
        this._removePendingQuestionsForSession(sessionId);
        this._removePendingApprovalsForSession(sessionId);
        session.status = "ready";
        if (event.payload.content) {
          session.history.push({
            role: "assistant",
            content: event.payload.content,
          });
        }
        this._completePendingRequest(session, event.requestId);
        break;
      case CODING_AGENT_EVENT_TYPES.SESSION_INTERRUPTED:
        session.status = "ready";
        this._removePendingRequestsForSession(session);
        break;
      case CODING_AGENT_EVENT_TYPES.PLAN_APPROVAL_REQUIRED:
        session.status = "waiting_approval";
        session.lastPlanSummary = event.payload.summary || null;
        session.lastPlanItems = Array.isArray(event.payload.items)
          ? event.payload.items
          : [];
        session.planModeState = "plan_ready";
        session.highRiskToolNames = this.permissionGate
          .getHighRiskToolsFromPlanItems(session.lastPlanItems)
          .map((item) => item.toolName);
        session.requiresHighRiskConfirmation =
          session.highRiskToolNames.length > 0;
        session.highRiskConfirmationGranted = false;
        this._completePendingRequest(session, event.requestId);
        policyChanged = true;
        break;
      case CODING_AGENT_EVENT_TYPES.COMMAND_RESPONSE:
        if (event.payload.result?.state === "analyzing") {
          session.status = "planning";
          session.planModeState = "analyzing";
          policyChanged = true;
        } else if (event.payload.result?.state === "approved") {
          session.status = "ready";
          session.planModeState = "approved";
          policyChanged = true;
        } else if (
          event.payload.result?.state === "rejected" ||
          event.payload.result?.state === "inactive"
        ) {
          session.status = "ready";
          session.planModeState = "inactive";
          session.lastPlanSummary = null;
          session.lastPlanItems = [];
          session.requiresHighRiskConfirmation = false;
          session.highRiskConfirmationGranted = false;
          session.highRiskToolNames = [];
          policyChanged = true;
        } else if (event.payload.result?.error) {
          session.status = "ready";
        }
        this._completePendingRequest(session, event.requestId);
        break;
      case CODING_AGENT_EVENT_TYPES.ERROR:
        this._removePendingQuestionsForSession(sessionId);
        this._removePendingApprovalsForSession(sessionId);
        session.status = "failed";
        this._completePendingRequest(session, event.requestId);
        break;
      case CODING_AGENT_EVENT_TYPES.WORKTREE_DIFF:
        session.worktree = mergeWorktreeRecord(
          session.worktree,
          event.payload.record,
          { hasChanges: true },
        );
        break;
      case CODING_AGENT_EVENT_TYPES.WORKTREE_MERGE_PREVIEW:
        session.worktree = mergeWorktreeRecord(
          session.worktree,
          event.payload.record,
          { hasChanges: true },
        );
        break;
      case CODING_AGENT_EVENT_TYPES.WORKTREE_MERGED:
        session.worktree = mergeWorktreeRecord(
          session.worktree,
          event.payload.record,
          { hasChanges: event.payload.success === true ? false : true },
        );
        break;
      case CODING_AGENT_EVENT_TYPES.WORKTREE_AUTOMATION_APPLIED:
        session.worktree = mergeWorktreeRecord(
          session.worktree,
          event.payload.record,
          {
            hasChanges: (event.payload.summary?.filesChanged || 0) > 0,
          },
        );
        break;
      default:
        break;
    }

    return policyChanged;
  }

  async _buildHostManagedToolPolicy(session) {
    const currentSession =
      typeof session === "string" ? this.sessions.get(session) : session;
    if (!currentSession) {
      return null;
    }

    const availableTools = await this.toolAdapter.listAvailableTools();
    const tools = {};
    for (const tool of availableTools) {
      // Phase J: route through evaluateToolCall() so ApprovalGate policy
      // influences the policy snapshot sent to the CLI sub-process.
      const evaluation = await this.evaluateToolCall({
        toolName: tool.name,
        session: currentSession,
        sessionId: currentSession.sessionId,
        confirmed: currentSession.highRiskConfirmationGranted === true,
        toolDescriptor: tool,
      });

      tools[tool.name] = {
        allowed: evaluation.allowed,
        decision: evaluation.decision,
        reason: evaluation.reason,
        riskLevel: evaluation.riskLevel,
        category: evaluation.category,
        planModeBehavior: evaluation.planModeBehavior || null,
        readOnlySubcommands: evaluation.readOnlySubcommands || [],
        requiresPlanApproval: evaluation.requiresPlanApproval,
        requiresConfirmation: evaluation.requiresConfirmation,
      };
    }

    return {
      source: "desktop-host",
      sessionId: currentSession.sessionId,
      syncedAt: new Date().toISOString(),
      planModeState: currentSession.planModeState || "inactive",
      toolDefinitions:
        this.toolAdapter.buildFunctionToolDefinitions(availableTools),
      tools,
    };
  }

  async _syncSessionPolicy(session) {
    const currentSession =
      typeof session === "string" ? this.sessions.get(session) : session;
    if (!currentSession || currentSession.status === "closed") {
      return { success: false, skipped: true };
    }

    if (!this.bridge || typeof this.bridge.updateSessionPolicy !== "function") {
      return { success: false, skipped: true };
    }

    const hostManagedToolPolicy =
      await this._buildHostManagedToolPolicy(currentSession);

    return this.bridge.updateSessionPolicy(
      currentSession.sessionId,
      hostManagedToolPolicy,
    );
  }

  _emitDerivedEvents(sessionId, event) {
    if (!sessionId) {
      return;
    }

    const session = this.sessions.get(sessionId) || null;

    if (event.type === CODING_AGENT_EVENT_TYPES.PLAN_APPROVAL_REQUIRED) {
      const highRiskTools = this.permissionGate.getHighRiskToolsFromPlanItems(
        event.payload.items || [],
      );

      this._storeEvent(
        sessionId,
        this._createEvent(
          CODING_AGENT_EVENT_TYPES.PLAN_UPDATED,
          {
            summary: event.payload.summary || null,
            items: event.payload.items || [],
          },
          { sessionId, requestId: event.requestId },
        ),
      );

      this._storeEvent(
        sessionId,
        this._createEvent(
          CODING_AGENT_EVENT_TYPES.APPROVAL_REQUESTED,
          {
            summary: event.payload.summary || null,
            items: event.payload.items || [],
            permissionPolicy: this.permissionGate.getPolicySummary(),
          },
          { sessionId, requestId: event.requestId },
        ),
      );

      if (highRiskTools.length > 0) {
        this._storeEvent(
          sessionId,
          this._createEvent(
            CODING_AGENT_EVENT_TYPES.HIGH_RISK_CONFIRMATION_REQUIRED,
            {
              tools: highRiskTools.map((item) => item.toolName),
              items: highRiskTools,
            },
            { sessionId, requestId: event.requestId },
          ),
        );
      }
      return;
    }

    if (event.type !== CODING_AGENT_EVENT_TYPES.TOOL_CALL_COMPLETED) {
      return;
    }

    const assessment = this.permissionGate.getToolResultAssessment(
      event.payload,
      session,
    );

    if (!assessment?.blocked) {
      return;
    }

    this._storeEvent(
      sessionId,
      this._createEvent(CODING_AGENT_EVENT_TYPES.TOOL_CALL_FAILED, assessment, {
        sessionId,
        requestId: event.requestId,
      }),
    );
  }

  async _handleHostToolCall(message = {}) {
    const sessionId = message.sessionId || null;
    const requestId = message.requestId || null;
    const toolName = message.toolName || null;
    const args = message.args || {};

    try {
      const result = await this._executeHostedTool(sessionId, toolName, args);
      this.bridge.send({
        id: `host-tool-result-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: "host-tool-result",
        sessionId,
        requestId,
        toolName,
        success: true,
        result,
      });
    } catch (error) {
      this.bridge.send({
        id: `host-tool-result-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: "host-tool-result",
        sessionId,
        requestId,
        toolName,
        success: false,
        error: error.message,
      });
    }
  }

  async _executeHostedTool(sessionId, toolName, args = {}) {
    if (!toolName) {
      throw new Error("Hosted tool execution requires a tool name.");
    }

    let descriptor = this.toolAdapter.getToolDescriptorSync(toolName);
    if (!descriptor) {
      await this.toolAdapter.listAvailableTools();
      descriptor = this.toolAdapter.getToolDescriptorSync(toolName);
    }

    if (!descriptor) {
      throw new Error(`Hosted tool is not available: ${toolName}`);
    }

    // Permission gate: never trust the CLI to enforce host-side risk policy.
    // Even if the CLI requests a high-risk tool, the host must verify the
    // session has gone through plan approval and (for high-risk) the second
    // confirmation step before actually executing.
    //
    // Phase J: route through evaluateToolCall() (async) so ApprovalGate policy
    // is honoured — previously used the synchronous permissionGate.evaluateToolCall
    // which bypassed session-core ApprovalGate entirely.
    const session = sessionId ? this.sessions.get(sessionId) : null;
    const evaluation = await this.evaluateToolCall({
      toolName,
      session,
      sessionId,
      confirmed: session?.highRiskConfirmationGranted === true,
      toolDescriptor: descriptor,
      toolArgs: args,
    });
    if (!evaluation.allowed) {
      // Phase J+: when ApprovalGate (not Plan Mode) is the source of the deny,
      // emit a structured `approval.denied` event so the renderer can surface
      // a notification with policy context — instead of relying on the CLI to
      // round-trip a generic `tool.call.failed` back through the bridge.
      if (evaluation.approvalGate?.decision === "deny") {
        this._storeEvent(
          sessionId,
          this._createEvent(
            CODING_AGENT_EVENT_TYPES.APPROVAL_DENIED,
            {
              toolName,
              reason: evaluation.denyReason || evaluation.reason || null,
              policy: evaluation.approvalGate.policy || null,
              via: evaluation.approvalGate.via || null,
              riskLevel:
                evaluation.approvalGate.riskLevel ||
                evaluation.riskLevel ||
                null,
              source: "approval-gate",
            },
            { sessionId },
          ),
        );
      }
      throw new Error(
        `[Host Policy] Tool "${toolName}" is blocked: ${evaluation.reason}`,
      );
    }

    return this.toolBroker.execute(descriptor, args, {
      sessionId,
      agentId: session?.agentId || null,
      workspace: this.projectRoot,
      authorization: evaluation,
    });
  }

  _completePendingRequest(session, requestId) {
    if (!requestId) {
      return;
    }
    session.pendingRequests = (session.pendingRequests || []).filter(
      (value) => value !== requestId,
    );
    this.requestSessionMap.delete(requestId);
  }

  _removePendingRequestsForSession(session) {
    const pendingRequests = Array.isArray(session.pendingRequests)
      ? [...session.pendingRequests]
      : [];

    for (const requestId of pendingRequests) {
      this.requestSessionMap.delete(requestId);
    }

    session.pendingRequests = [];
    this._removePendingQuestionsForSession(session.sessionId);
    this._removePendingApprovalsForSession(session.sessionId);
  }

  _removePendingQuestionsForSession(sessionId) {
    for (const [questionKey, question] of this.pendingQuestions.entries()) {
      if (question.sessionId === String(sessionId)) {
        this.pendingQuestions.delete(questionKey);
      }
    }
  }

  _removePendingApprovalsForSession(sessionId) {
    for (const [approvalKey, approval] of this.pendingApprovals.entries()) {
      if (approval.sessionId === String(sessionId)) {
        this.pendingApprovals.delete(approvalKey);
      }
    }
  }

  _inferApprovalType(session) {
    if (session?.planModeState === "plan_ready") {
      return "plan";
    }
    if (session?.requiresHighRiskConfirmation) {
      return "high-risk";
    }
    return "plan";
  }

  _summarizeBackgroundTasks(tasks = []) {
    const summary = {
      total: tasks.length,
      pending: 0,
      running: 0,
      completed: 0,
      failed: 0,
      timeout: 0,
    };

    for (const task of tasks) {
      const status = String(task?.status || "").toLowerCase();
      if (Object.prototype.hasOwnProperty.call(summary, status)) {
        summary[status] += 1;
      }
    }

    return summary;
  }

  _prepareEventEnvelope(event) {
    if (!event || typeof event !== "object") {
      return event;
    }

    if (event.meta?.__prepared === true) {
      return event;
    }

    const session =
      event.sessionId && this.sessions.has(event.sessionId)
        ? this.sessions.get(event.sessionId)
        : null;
    const nextSequence = session
      ? (session.eventSequence || 0) + 1
      : this.globalEventSequence + 1;

    if (session) {
      session.eventSequence = nextSequence;
    } else {
      this.globalEventSequence = nextSequence;
    }

    return {
      ...event,
      version: event.version || CODING_AGENT_EVENT_VERSION,
      eventId: event.eventId || event.id || `evt_${Date.now()}`,
      id: event.id || event.eventId || `evt_${Date.now()}`,
      source: event.source || "desktop-main",
      sequence:
        typeof event.sequence === "number" ? event.sequence : nextSequence,
      meta: {
        ...(event.meta || {}),
        __prepared: true,
      },
    };
  }

  _storeEvent(sessionId, event) {
    const preparedEvent = this._prepareEventEnvelope(event);
    const session = this.sessions.get(sessionId);
    if (!session) {
      this._emitEvent(preparedEvent);
      return;
    }

    session.events.push(preparedEvent);
    if (session.events.length > MAX_SESSION_EVENTS) {
      session.events.splice(0, session.events.length - MAX_SESSION_EVENTS);
    }

    this._emitEvent(preparedEvent);
  }

  _emitEvent(event) {
    const preparedEvent = this._prepareEventEnvelope(event);
    this.emit("event", preparedEvent);

    if (
      this.mainWindow &&
      this.mainWindow.webContents &&
      !this.mainWindow.isDestroyed()
    ) {
      this.mainWindow.webContents.send(
        CODING_AGENT_EVENT_CHANNEL,
        preparedEvent,
      );
      this._sendPhase5Envelope(preparedEvent);
    }

    logger.info(
      `[CodingAgentSessionService] ${preparedEvent.type} session=${preparedEvent.sessionId || "-"} request=${preparedEvent.requestId || "-"}`,
    );
  }

  _sendPhase5Envelope(preparedEvent) {
    if (!this.enablePhase5Envelopes) {
      return;
    }
    const envType = CODING_AGENT_TO_ENVELOPE_TYPE[preparedEvent.type];
    if (!envType) {
      return;
    }
    const createEnvelope = _getCreateEnvelope();
    if (!createEnvelope) {
      return;
    }
    try {
      const payload =
        preparedEvent.payload && typeof preparedEvent.payload === "object"
          ? preparedEvent.payload
          : {};
      const env = createEnvelope({
        type: envType,
        sessionId: preparedEvent.sessionId || null,
        runId: payload.runId || null,
        requestId: preparedEvent.requestId || null,
        payload: { ...payload },
      });
      this.mainWindow.webContents.send(CODING_AGENT_ENVELOPE_CHANNEL, env);
    } catch (_e) {
      // Phase 5 is additive — never break the legacy path on envelope failure.
    }
  }
}

module.exports = {
  CodingAgentSessionService,
  CODING_AGENT_ENVELOPE_CHANNEL,
};
