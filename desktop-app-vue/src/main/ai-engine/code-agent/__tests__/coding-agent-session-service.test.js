import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventEmitter } from "events";
import { readFileSync } from "node:fs";
import path from "node:path";

vi.mock("crypto", () => ({
  randomUUID: () => "event-id",
}));

vi.mock("../../../utils/logger.js", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

const {
  CODING_AGENT_EVENT_CHANNEL,
  CodingAgentEventType,
  defaultSequenceTracker,
  validateCodingAgentEvent,
} = require("../coding-agent-events.js");
const {
  CodingAgentSessionService,
} = require("../coding-agent-session-service.js");

class MockBridge extends EventEmitter {
  constructor() {
    super();
    this.connected = true;
    this.host = "127.0.0.1";
    this.port = 4317;
    this.sentMessages = [];
    this.updatedPolicies = [];
  }

  async ensureReady() {
    return { host: this.host, port: this.port };
  }

  async createSession(options = {}) {
    const message = {
      id: "create-request",
      type: "session-created",
      sessionId: "session-1",
      record: {
        provider: options.provider || "openai",
        model: options.model || "gpt-4o-mini",
        projectRoot:
          options.worktreeIsolation === true
            ? "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1"
            : "C:\\code\\chainlesschain",
        baseProjectRoot: "C:\\code\\chainlesschain",
        worktreeIsolation: options.worktreeIsolation === true,
        worktree:
          options.worktreeIsolation === true
            ? {
                branch: "coding-agent/session-1",
                path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
                meta: { requested: true },
              }
            : null,
      },
    };
    this.emit("message", message);
    return message;
  }

  async resumeSession(sessionId) {
    const message = {
      id: "resume-request",
      type: "session-resumed",
      sessionId,
      history: [{ role: "assistant", content: "restored" }],
      record: {
        provider: "openai",
        model: "gpt-4o-mini",
      },
    };
    this.emit("message", message);
    return message;
  }

  async listSessions() {
    return {
      sessions: [{ id: "session-1", provider: "openai", model: "gpt-4o-mini" }],
    };
  }

  async listBackgroundTasks() {
    return {
      tasks: [
        {
          id: "task-1",
          status: "running",
          description: "Run verification",
        },
        {
          id: "task-2",
          status: "completed",
          description: "Build summary",
        },
      ],
    };
  }

  async getBackgroundTask(taskId) {
    return {
      task: {
        id: taskId,
        status: "running",
        description: "Run verification",
      },
    };
  }

  async getBackgroundTaskHistory(taskId) {
    return {
      taskId,
      history: {
        items: [{ event: "started" }, { event: "heartbeat" }],
        total: 2,
      },
    };
  }

  async stopBackgroundTask(taskId) {
    return {
      type: "tasks-stopped",
      taskId,
    };
  }

  async closeSession(sessionId) {
    return { id: "close-request", success: true, sessionId };
  }

  async interruptSession(sessionId) {
    const message = {
      id: "interrupt-request",
      type: "session.interrupted",
      sessionId,
      interrupted: true,
      wasProcessing: true,
      interruptedRequestId: "session-message-1",
    };
    this.emit("message", message);
    return message;
  }

  async listWorktrees() {
    return {
      id: "worktree-list-request",
      worktrees: [
        {
          path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
          branch: "coding-agent/session-1",
        },
      ],
    };
  }

  async diffWorktree(branch, options = {}) {
    return {
      id: "worktree-diff-request",
      filePath: options.filePath || null,
      files: [
        { path: options.filePath || "README.md", insertions: 2, deletions: 1 },
      ],
      summary: { filesChanged: 1, insertions: 2, deletions: 1 },
      diff: `diff --git a/${options.filePath || "README.md"} b/${options.filePath || "README.md"}\n+updated\n`,
      record: {
        branch,
        path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
        baseBranch: options.baseBranch || "HEAD",
        summary: { filesChanged: 1, insertions: 2, deletions: 1 },
      },
    };
  }

  async mergeWorktree(branch, options = {}) {
    return {
      id: "worktree-merge-request",
      success: true,
      strategy: options.strategy || "merge",
      message: "Merged successfully",
      summary: { conflictedFiles: 0 },
      conflicts: [],
      suggestions: [],
      previewEntrypoints: [],
      record: {
        branch,
        path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
        summary: { conflictedFiles: 0 },
        meta: {
          strategy: options.strategy || "merge",
          success: true,
        },
      },
    };
  }

  async previewWorktreeMerge(branch, options = {}) {
    return {
      id: "worktree-merge-preview-request",
      success: false,
      previewOnly: true,
      strategy: options.strategy || "merge",
      baseBranch: options.baseBranch || "main",
      message: "Merge preview detected conflicts - review before merging",
      summary: {
        conflictedFiles: 1,
        bothModified: 1,
        bothAdded: 0,
        deleteModify: 0,
      },
      conflicts: [
        {
          path: "README.md",
          type: "both_modified",
          suggestion:
            "Review both sides in README.md and resolve conflict markers manually.",
          automationCandidates: [
            {
              id: "accept-current",
              label: "Keep current branch",
              executable: true,
            },
          ],
          diffPreview: {
            route: {
              type: "worktree-diff",
              branch,
              filePath: "README.md",
            },
          },
        },
      ],
      suggestions: ["Resolve 1 conflicted file(s), then rerun the merge."],
      previewEntrypoints: [
        {
          type: "worktree-diff",
          branch,
          filePath: "README.md",
        },
      ],
      record: {
        branch,
        path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
        baseBranch: options.baseBranch || "main",
        hasChanges: true,
        summary: {
          conflictedFiles: 1,
          bothModified: 1,
          bothAdded: 0,
          deleteModify: 0,
        },
        conflicts: [
          {
            path: "README.md",
            type: "both_modified",
          },
        ],
        previewEntrypoints: [
          {
            type: "worktree-diff",
            branch,
            filePath: "README.md",
          },
        ],
        meta: {
          strategy: options.strategy || "merge",
          success: false,
          previewOnly: true,
        },
      },
    };
  }

  async applyWorktreeAutomationCandidate(branch, options = {}) {
    return {
      id: "worktree-automation-request",
      branch,
      baseBranch: options.baseBranch || "HEAD",
      filePath: options.filePath,
      candidateId: options.candidateId,
      message: `Applied ${options.candidateId} to ${options.filePath}`,
      files: [],
      summary: { filesChanged: 0, insertions: 0, deletions: 0 },
      diff: "",
      record: {
        branch,
        path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
        baseBranch: options.baseBranch || "HEAD",
        hasChanges: false,
        summary: { filesChanged: 0, insertions: 0, deletions: 0 },
        conflicts: [],
        previewEntrypoints: [],
        meta: {
          candidateId: options.candidateId,
          filePath: options.filePath,
          success: true,
        },
      },
    };
  }

  async updateSessionPolicy(sessionId, hostManagedToolPolicy) {
    this.updatedPolicies.push({ sessionId, hostManagedToolPolicy });
    return {
      id: "policy-request",
      type: "session-policy-updated",
      success: true,
      sessionId,
    };
  }

  send(message) {
    this.sentMessages.push(message);
  }

  async shutdown() {
    return undefined;
  }
}

describe("CodingAgentSessionService", () => {
  it("preserves the tool event identity and never marks an uncertain result completed", () => {
    const wire = {
      type: "tool_result",
      tool: "write_file",
      event_id: "evt-77",
      seq: 77,
      is_error: false,
      result: { status: "unknown" },
    };
    expect(service._normalizeMessage(wire, "s")).toMatchObject({
      type: "tool.call.unknown",
      eventId: "evt-77",
      sequence: 77,
    });
    expect(service._normalizeMessage({ ...wire, result: {} }, "s").type).toBe(
      "tool.call.completed",
    );
  });
  let bridge;
  let mainWindow;
  let service;

  beforeEach(() => {
    // Reset the process-global sequence tracker so each test sees fresh
    // counters — until the SessionService gets its own per-instance tracker.
    defaultSequenceTracker.reset();
    bridge = new MockBridge();
    mainWindow = {
      webContents: {
        send: vi.fn(),
      },
      isDestroyed: vi.fn(() => false),
    };
    service = new CodingAgentSessionService({
      bridge,
      mainWindow,
      repoRoot: "C:\\code\\chainlesschain",
      projectRoot: "C:\\code\\chainlesschain",
      useSessionCoreApprovalGate: false,
    });
  });

  it("creates a session and exposes normalized session state", async () => {
    const result = await service.createSession({
      provider: "openai",
      model: "gpt-4o-mini",
    });

    expect(result.success).toBe(true);
    expect(result.sessionId).toBe("session-1");

    const state = service.getSessionState("session-1");
    expect(state.success).toBe(true);
    expect(state.session?.status).toBe("ready");
    expect(state.session?.planModeState).toBe("inactive");
    expect(mainWindow.webContents.send).toHaveBeenCalledWith(
      CODING_AGENT_EVENT_CHANNEL,
      expect.objectContaining({
        type: CodingAgentEventType.SESSION_CREATED,
        sessionId: "session-1",
      }),
    );
    expect(bridge.updatedPolicies.at(-1)).toMatchObject({
      sessionId: "session-1",
      hostManagedToolPolicy: expect.objectContaining({
        tools: expect.objectContaining({
          read_file: expect.objectContaining({ allowed: true }),
          write_file: expect.objectContaining({ allowed: false }),
          run_shell: expect.objectContaining({ allowed: false }),
        }),
      }),
    });
  });

  it("emits events using the normalized coding-agent event envelope", async () => {
    await service.createSession({
      provider: "openai",
      model: "gpt-4o-mini",
    });

    const event = service.getSessionEvents("session-1").events.at(0);
    expect(event).toMatchObject({
      version: "1.0",
      source: "desktop-main",
      sequence: 1,
      sessionId: "session-1",
      meta: expect.objectContaining({
        __prepared: true,
      }),
    });
    expect(event.eventId).toEqual(expect.any(String));
    expect(event.id).toBe(event.eventId);
  });

  it("consumes the shared canonical approval fixture with exact binding", () => {
    const [request, resolved] = readFileSync(
      path.resolve(
        __dirname,
        "../../../../../../packages/agent-sdk/__fixtures__/protocol/interaction.ndjson",
      ),
      "utf8",
    )
      .split(/\r?\n/u)
      .filter(Boolean)
      .slice(0, 2)
      .map((line) => JSON.parse(line));

    bridge.emit("message", { ...request, agent_task_id: "desktop-1" });
    bridge.emit("message", resolved);

    const events = service.getSessionEvents("sess-fx-1").events;
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      type: CodingAgentEventType.APPROVAL_REQUESTED,
      sessionId: "sess-fx-1",
      requestId: "appr-1",
      sequence: 10,
      payload: {
        binding: "ab_0123456789abcdef0123456789abcdef",
      },
      meta: { agentStreamType: "approval_request", taskId: "desktop-1" },
    });
    expect(events[1]).toMatchObject({
      type: CodingAgentEventType.APPROVAL_GRANTED,
      sessionId: "sess-fx-1",
      requestId: "appr-1",
      sequence: 11,
      meta: { agentStreamType: "approval_resolved" },
    });
  });

  it("keeps canonical causal interleavings on one Desktop session", () => {
    const fixture = JSON.parse(
      readFileSync(
        path.resolve(
          __dirname,
          "../../../../../../packages/agent-sdk/__fixtures__/protocol/causal-conformance.json",
        ),
        "utf8",
      ),
    );
    let baseline = null;

    for (const fixtureCase of fixture.cases) {
      const caseBridge = new MockBridge();
      const caseService = new CodingAgentSessionService({
        bridge: caseBridge,
        mainWindow,
        repoRoot: "C:\\code\\chainlesschain",
        projectRoot: "C:\\code\\chainlesschain",
        useSessionCoreApprovalGate: false,
      });
      for (const event of fixtureCase.events) {
        caseBridge.emit("message", event);
      }

      const events = caseService.getSessionEvents("sess-causal-1").events;
      expect(events, fixtureCase.name).toHaveLength(fixtureCase.events.length);
      for (const event of events) {
        expect(validateCodingAgentEvent(event), event.type).toEqual({
          valid: true,
          errors: [],
        });
      }
      const normalized = events
        .map((event) => ({
          type: event.type,
          streamType: event.meta.agentStreamType,
          id: event.payload.id || null,
          tool: event.payload.tool || null,
          binding: event.payload.binding || null,
          content: event.payload.content || null,
          isError: event.payload.isError === true,
        }))
        .map((event) => JSON.stringify(event))
        .sort();
      baseline ??= normalized;
      expect(normalized, fixtureCase.name).toEqual(baseline);

      const approval = events.find(
        (event) => event.type === CodingAgentEventType.APPROVAL_REQUESTED,
      );
      expect(approval.payload.binding).toBe(
        fixture.expected.approvalBinding.binding,
      );
      const terminal = events.find(
        (event) => event.type === CodingAgentEventType.RESPONSE_COMPLETE,
      );
      expect(terminal.payload).toMatchObject({
        content: fixture.expected.terminal.result,
        isError: fixture.expected.terminal.isError,
      });
    }
  });

  it("preserves worktree session metadata when isolation is requested", async () => {
    const result = await service.createSession({
      provider: "openai",
      model: "gpt-4o-mini",
      worktreeIsolation: true,
    });

    expect(result.success).toBe(true);
    expect(
      bridge.updatedPolicies.at(-1)?.hostManagedToolPolicy?.sessionId,
    ).toBe("session-1");

    const state = service.getSessionState("session-1");
    expect(state.success).toBe(true);
    expect(state.session).toMatchObject({
      projectRoot:
        "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
      baseProjectRoot: "C:\\code\\chainlesschain",
      worktreeIsolation: true,
      worktree: {
        branch: "coding-agent/session-1",
        path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
      },
    });
  });

  it("lists worktrees and emits a worktree-list event", async () => {
    const result = await service.listWorktrees();

    expect(result).toEqual({
      success: true,
      worktrees: [
        {
          path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
          branch: "coding-agent/session-1",
        },
      ],
    });
    expect(mainWindow.webContents.send).toHaveBeenCalledWith(
      CODING_AGENT_EVENT_CHANNEL,
      expect.objectContaining({
        type: CodingAgentEventType.WORKTREE_LIST,
      }),
    );
  });

  it("exposes background task data through the harness service methods", async () => {
    const listResult = await service.listBackgroundTasks();
    const detailResult = await service.getBackgroundTask("task-1");
    const historyResult = await service.getBackgroundTaskHistory("task-1");
    const stopResult = await service.stopBackgroundTask("task-1");

    expect(listResult).toMatchObject({
      success: true,
      tasks: [
        expect.objectContaining({ id: "task-1", status: "running" }),
        expect.objectContaining({ id: "task-2", status: "completed" }),
      ],
    });
    expect(detailResult).toMatchObject({
      success: true,
      task: expect.objectContaining({ id: "task-1" }),
    });
    expect(historyResult).toMatchObject({
      success: true,
      taskId: "task-1",
      history: expect.objectContaining({
        items: expect.any(Array),
        total: 2,
      }),
    });
    expect(stopResult).toEqual({
      success: true,
      taskId: "task-1",
    });
  });

  it("aggregates harness status from sessions, worktrees, and background tasks", async () => {
    await service.createSession({
      worktreeIsolation: true,
    });
    bridge.emit("message", {
      id: "worktree-dirty",
      type: "worktree-diff",
      sessionId: "session-1",
      record: {
        branch: "coding-agent/session-1",
        path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
        hasChanges: true,
      },
    });

    const result = await service.getHarnessStatus();

    expect(result).toEqual({
      success: true,
      harness: {
        sessions: {
          total: 1,
          running: 0,
          waitingApproval: 0,
          active: 1,
        },
        worktrees: {
          tracked: 1,
          isolated: 1,
          dirty: 1,
        },
        backgroundTasks: {
          total: 2,
          pending: 0,
          running: 1,
          completed: 1,
          failed: 0,
          timeout: 0,
        },
      },
    });
  });

  it("tracks plan mode transitions across enter, show, and approve", async () => {
    await service.createSession();

    const enterResult = await service.enterPlanMode("session-1");
    expect(enterResult.success).toBe(true);
    expect(bridge.sentMessages.at(-1)).toMatchObject({
      id: enterResult.requestId,
      type: "slash-command",
      sessionId: "session-1",
      command: "/plan",
    });

    bridge.emit("message", {
      id: enterResult.requestId,
      type: "command-response",
      sessionId: "session-1",
      command: "/plan",
      result: { state: "analyzing" },
    });

    expect(service.getSessionState("session-1").session?.planModeState).toBe(
      "analyzing",
    );

    const showResult = await service.showPlan("session-1");
    expect(bridge.sentMessages.at(-1)).toMatchObject({
      id: showResult.requestId,
      type: "slash-command",
      sessionId: "session-1",
      command: "/plan show",
    });

    bridge.emit("message", {
      id: showResult.requestId,
      type: "plan-ready",
      sessionId: "session-1",
      summary: "1. Edit the target file\n2. Run the related test",
      items: [
        { id: "item-1", title: "Edit file", tool: "edit_file" },
        { id: "item-2", title: "Run test", tool: "run_shell" },
      ],
    });

    let state = service.getSessionState("session-1");
    expect(state.session?.status).toBe("waiting_approval");
    expect(state.session?.planModeState).toBe("plan_ready");
    expect(state.session?.lastPlanSummary).toContain("Edit the target file");
    expect(state.session?.requiresHighRiskConfirmation).toBe(true);
    expect(state.session?.highRiskConfirmationGranted).toBe(false);
    expect(state.session?.highRiskToolNames).toEqual(["run_shell"]);

    // After unifying the event protocol, plan/approval events use the
    // canonical dot-case names from CODING_AGENT_EVENT_TYPES instead of
    // the legacy kebab-case wire format. See coding-agent-events.cjs.
    const planEvents = service
      .getSessionEvents("session-1")
      .events.filter((event) =>
        [
          "plan.approval_required",
          "plan.updated",
          "approval.requested",
          "approval.high-risk.requested",
        ].includes(event.type),
      );
    expect(planEvents.map((event) => event.type)).toEqual([
      "plan.approval_required",
      "plan.updated",
      "approval.requested",
      "approval.high-risk.requested",
    ]);

    const approveResult = await service.approvePlan("session-1");
    expect(bridge.sentMessages.at(-1)).toMatchObject({
      id: approveResult.requestId,
      type: "slash-command",
      sessionId: "session-1",
      command: "/plan approve",
    });

    bridge.emit("message", {
      id: approveResult.requestId,
      type: "command-response",
      sessionId: "session-1",
      command: "/plan approve",
      result: { state: "approved" },
    });

    state = service.getSessionState("session-1");
    expect(state.session?.status).toBe("ready");
    expect(state.session?.planModeState).toBe("approved");
  });

  it("marks a high-risk plan as confirmed after explicit approval", async () => {
    await service.createSession();

    bridge.emit("message", {
      id: "plan-1",
      type: "plan-ready",
      sessionId: "session-1",
      summary: "Run a verification command",
      items: [{ id: "item-1", title: "Run test", tool: "run_shell" }],
    });

    const result = await service.confirmHighRiskExecution("session-1");
    expect(result).toMatchObject({
      success: true,
      sessionId: "session-1",
      highRiskConfirmationGranted: true,
      tools: ["run_shell"],
    });

    const state = service.getSessionState("session-1");
    expect(state.session?.requiresHighRiskConfirmation).toBe(true);
    expect(state.session?.highRiskConfirmationGranted).toBe(true);

    expect(
      service
        .getSessionEvents("session-1")
        .events.some(
          (event) => event.type === CodingAgentEventType.HIGH_RISK_CONFIRMED,
        ),
    ).toBe(true);
    expect(bridge.updatedPolicies.at(-1)).toMatchObject({
      sessionId: "session-1",
      hostManagedToolPolicy: expect.objectContaining({
        tools: expect.objectContaining({
          run_shell: expect.objectContaining({ allowed: false }),
        }),
      }),
    });
  });

  it("accepts canonical approval responses for high-risk confirmation", async () => {
    await service.createSession();

    bridge.emit("message", {
      id: "plan-1",
      type: "plan-ready",
      sessionId: "session-1",
      summary: "Run a verification command",
      items: [{ id: "item-1", title: "Run test", tool: "run_shell" }],
    });

    const result = await service.respondApproval("session-1", {
      approvalType: "high-risk",
      decision: { kind: "acceptOnce" },
    });

    expect(result).toMatchObject({
      success: true,
      sessionId: "session-1",
      approvalType: "high-risk",
      decision: { kind: "acceptOnce" },
      status: "granted",
      highRiskConfirmationGranted: true,
    });
    expect(
      service
        .getSessionEvents("session-1")
        .events.some(
          (event) => event.type === CodingAgentEventType.APPROVAL_GRANTED,
        ),
    ).toBe(true);
  });

  it("keeps legacy approval strings as an N-1 boundary adapter", async () => {
    await service.createSession();

    const result = await service.respondApproval("session-1", {
      approvalType: "plan",
      decision: "denied",
    });

    expect(result).toMatchObject({
      success: true,
      decision: { kind: "decline" },
      status: "denied",
    });
  });

  it("rejects invalid decisions and persistent grants without an exact tool request", async () => {
    await service.createSession();

    await expect(
      service.respondApproval("session-1", {
        approvalType: "high-risk",
        decision: { kind: "acceptOnce", unexpected: true },
      }),
    ).rejects.toThrow("Invalid ApprovalDecision");

    await expect(
      service.respondApproval("session-1", {
        approvalType: "high-risk",
        decision: { kind: "acceptForSession" },
      }),
    ).rejects.toThrow("exact pending tool approval request");
  });

  it("binds Desktop tool grants to the trusted request permission and binding", async () => {
    await service.createSession();
    bridge.emit("message", {
      type: "question",
      sessionId: "session-1",
      requestId: "approval-1",
      binding: "ab_0123456789abcdef0123456789abcdef",
      question: "Approve run_shell?",
      approval: {
        tool: "run_shell",
        command: "npm test",
        risk: "high",
        requestedPermissions: [
          {
            capability: "tool:run_shell",
            scope: '{"args":{"command":"npm test"},"cwd":"C:/repo"}',
          },
        ],
      },
    });

    expect(
      service.getSessionState("session-1").session?.pendingApprovals,
    ).toMatchObject([
      {
        requestId: "approval-1",
        tool: "run_shell",
        status: "pending",
      },
    ]);

    const result = await service.respondApproval("session-1", {
      approvalType: "tool",
      requestId: "approval-1",
      decision: { kind: "acceptForSession" },
    });

    expect(result).toMatchObject({
      success: true,
      approvalType: "tool",
      status: "granted",
      decision: {
        kind: "acceptForSession",
        permissions: [
          expect.objectContaining({ capability: "tool:run_shell" }),
        ],
      },
    });
    expect(bridge.sentMessages.at(-1)).toMatchObject({
      type: "session-answer",
      sessionId: "session-1",
      requestId: "approval-1",
      binding: "ab_0123456789abcdef0123456789abcdef",
      answer: {
        decision: {
          kind: "acceptForSession",
          permissions: [
            expect.objectContaining({ capability: "tool:run_shell" }),
          ],
        },
      },
    });
    expect(
      service.getSessionState("session-1").session?.pendingApprovals,
    ).toEqual([]);
  });

  it("rejects stale, cross-session and widened Desktop tool approvals", async () => {
    await service.createSession();
    bridge.emit("message", {
      type: "question",
      sessionId: "session-1",
      requestId: "approval-bound",
      binding: "ab_bound",
      approval: {
        tool: "run_shell",
        requestedPermissions: [
          { capability: "tool:run_shell", scope: "exact" },
        ],
      },
    });

    await expect(
      service.respondApproval("session-1", {
        approvalType: "tool",
        requestId: "approval-bound",
        binding: "ab_tampered",
        decision: { kind: "acceptOnce" },
      }),
    ).rejects.toThrow("binding does not match");

    await expect(
      service.respondApproval("session-1", {
        approvalType: "tool",
        requestId: "approval-bound",
        decision: {
          kind: "acceptForSession",
          permissions: [{ capability: "tool:run_shell", scope: "broader" }],
        },
      }),
    ).rejects.toThrow("permissions exceed");

    await service.respondApproval("session-1", {
      approvalType: "tool",
      requestId: "approval-bound",
      decision: { kind: "decline" },
    });
    await expect(
      service.respondApproval("session-1", {
        approvalType: "tool",
        requestId: "approval-bound",
        decision: { kind: "acceptOnce" },
      }),
    ).rejects.toThrow("no longer pending");
  });

  it.each([
    { settled: true, success: true, reason: "binding_mismatch_denied" },
    { settled: true, success: true, reason: "resolved", approved: false },
  ])(
    "records a settled denial even when Desktop requested approval %j",
    async (response) => {
      await service.createSession();
      bridge.request = vi.fn().mockResolvedValue(response);
      bridge.emit("message", {
        type: "question",
        sessionId: "session-1",
        requestId: "bound",
        binding: "ab_bound",
        approval: { tool: "read_file" },
      });
      const result = await service.respondApproval("session-1", {
        approvalType: "tool",
        requestId: "bound",
        decision: { kind: "acceptOnce" },
      });
      expect(result).toMatchObject({
        status: "denied",
        decision: { kind: "decline" },
      });
      expect(
        service.getSessionState("session-1").session.pendingApprovals,
      ).toEqual([]);
      expect(service.getSessionEvents("session-1").events.at(-1)).toMatchObject(
        {
          type: CodingAgentEventType.APPROVAL_DENIED,
          payload: { decision: { kind: "decline" } },
        },
      );
    },
  );

  it("records an accepted operation only once if a reusable grant was not persisted", async () => {
    await service.createSession();
    bridge.request = vi.fn().mockResolvedValue({
      success: true,
      settled: true,
      approved: true,
      decisionKind: "acceptOnce",
    });
    bridge.emit("message", {
      type: "question",
      sessionId: "session-1",
      requestId: "volatile",
      binding: "ab_bound",
      approval: {
        tool: "read_file",
        requestedPermissions: [
          { capability: "tool:read_file", scope: "demo.txt" },
        ],
      },
    });
    const result = await service.respondApproval("session-1", {
      approvalType: "tool",
      requestId: "volatile",
      decision: { kind: "acceptForSession" },
    });
    expect(result.decision).toEqual({ kind: "acceptOnce" });
    const event = service.getSessionEvents("session-1").events.at(-1);
    expect(event.type).toBe(CodingAgentEventType.APPROVAL_GRANTED);
    expect(event.payload.decision).toEqual(result.decision);
  });

  it("does not report approval success after interrupt wins settlement", async () => {
    await service.createSession();
    bridge.request = vi.fn().mockResolvedValue({
      success: false,
      settled: false,
      reason: "not_pending",
    });
    bridge.emit("message", {
      type: "question",
      sessionId: "session-1",
      requestId: "approval-race",
      binding: "ab_race",
      approval: {
        tool: "run_shell",
        requestedPermissions: [
          { capability: "tool:run_shell", scope: "exact-race" },
        ],
      },
    });

    await expect(
      service.respondApproval("session-1", {
        approvalType: "tool",
        requestId: "approval-race",
        decision: { kind: "acceptOnce" },
      }),
    ).rejects.toThrow("lost the settlement race");
    expect(
      service.getSessionState("session-1").session.pendingApprovals,
    ).toHaveLength(1);

    bridge.emit("message", {
      type: CodingAgentEventType.SESSION_INTERRUPTED,
      sessionId: "session-1",
      requestId: "interrupt-winner",
    });
    expect(
      service.getSessionState("session-1").session.pendingApprovals,
    ).toEqual([]);
  });

  it("discards pre-restart approval cards and rejects their stale response", async () => {
    await service.createSession();
    bridge.emit("message", {
      type: "question",
      sessionId: "session-1",
      requestId: "approval-before-restart",
      binding: "ab_restart",
      approval: {
        tool: "run_shell",
        requestedPermissions: [
          { capability: "tool:run_shell", scope: "exact-restart" },
        ],
      },
    });

    await service.resumeSession("session-1");

    expect(
      service.getSessionState("session-1").session.pendingApprovals,
    ).toEqual([]);
    await expect(
      service.respondApproval("session-1", {
        approvalType: "tool",
        requestId: "approval-before-restart",
        decision: { kind: "acceptOnce" },
      }),
    ).rejects.toThrow("no longer pending");
  });

  it("settles Desktop approvals against the shared HumanTask conformance fixture", async () => {
    const fixture = JSON.parse(
      readFileSync(
        path.resolve(
          __dirname,
          "../../../../../../packages/agent-protocol/test/fixtures/human-task-settlement-conformance.json",
        ),
        "utf8",
      ),
    );

    for (const scenario of fixture.scenarios.filter(({ surfaces }) =>
      surfaces.includes("desktop"),
    )) {
      const scenarioBridge = new MockBridge();
      scenarioBridge.request = vi.fn().mockResolvedValue({
        success: true,
        settled: true,
      });
      const scenarioWindow = {
        webContents: { send: vi.fn() },
        isDestroyed: vi.fn(() => false),
      };
      const scenarioService = new CodingAgentSessionService({
        bridge: scenarioBridge,
        mainWindow: scenarioWindow,
        repoRoot: "C:\\code\\chainlesschain",
        projectRoot: "C:\\code\\chainlesschain",
        useSessionCoreApprovalGate: false,
      });
      const requestId = `approval-${scenario.name}`;
      const binding = `ab_${scenario.name}`;
      let rejectedResponses = 0;

      await scenarioService.createSession();
      scenarioBridge.emit("message", {
        type: "question",
        sessionId: "session-1",
        requestId,
        binding,
        approval: {
          tool: "run_shell",
          requestedPermissions: [
            {
              capability: "tool:run_shell",
              scope: `exact:${scenario.name}`,
            },
          ],
        },
      });

      for (const step of scenario.steps) {
        if (step.action === "cancel") {
          await scenarioService.interruptSession("session-1");
          expect(step.expect.desktop, scenario.name).toBe("settled");
          continue;
        }
        if (step.action === "restart") {
          await scenarioService.resumeSession("session-1");
          expect(step.expect.desktop, scenario.name).toBe("settled");
          continue;
        }
        if (step.action !== "approve" && step.action !== "decline") {
          throw new Error(
            `Unsupported Desktop fixture action ${step.action} in ${scenario.name}`,
          );
        }

        const response = scenarioService.respondApproval("session-1", {
          approvalType: "tool",
          requestId,
          binding,
          decision:
            step.action === "approve"
              ? { kind: "acceptOnce" }
              : { kind: "decline", reason: "fixture-declined" },
        });
        if (step.expect.desktop === "settled") {
          await expect(response, scenario.name).resolves.toMatchObject({
            success: true,
            requestId,
          });
        } else {
          await expect(response, scenario.name).rejects.toThrow(
            "no longer pending",
          );
          rejectedResponses += 1;
        }
      }

      const state = scenarioService.getSessionState("session-1");
      const events = scenarioService.getSessionEvents("session-1").events;
      expect(state.session.pendingApprovals, scenario.name).toHaveLength(
        scenario.expected.desktop.pending_approvals,
      );
      expect(
        events.filter(
          ({ type }) => type === CodingAgentEventType.APPROVAL_GRANTED,
        ),
        scenario.name,
      ).toHaveLength(scenario.expected.desktop.granted_events);
      expect(
        events.filter(
          ({ type }) => type === CodingAgentEventType.SESSION_INTERRUPTED,
        ),
        scenario.name,
      ).toHaveLength(scenario.expected.desktop.interrupted_events);
      expect(rejectedResponses, scenario.name).toBe(
        scenario.expected.desktop.rejected_responses,
      );
    }
  });

  it("projects canonical hook/tool policy decisions into one Desktop event", async () => {
    await service.createSession();
    bridge.emit("message", {
      type: "policy_decision",
      schema_version: 1,
      decision_id: "policy-1",
      source: "hook",
      decision: "ask",
      policy_digest:
        "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      session_id: "session-1",
      sessionId: "session-1",
    });

    const policyEvent = service
      .getSessionEvents("session-1")
      .events.find(
        (event) => event.type === CodingAgentEventType.POLICY_DECISION,
      );
    expect(policyEvent).toMatchObject({
      type: CodingAgentEventType.POLICY_DECISION,
      payload: {
        source: "hook",
        decision: "ask",
        decision_id: "policy-1",
      },
    });
  });

  it("routes structured MCP elicitation answers back to the CLI bridge", async () => {
    await service.createSession();
    bridge.emit("message", {
      type: "question",
      sessionId: "session-1",
      requestId: "q-42",
      questionType: "elicitation",
      question: "Choose a color",
      metadata: {
        kind: "mcp_elicitation",
        server: "demo",
        requestedSchema: {
          type: "object",
          properties: { color: { type: "string" } },
        },
      },
    });

    const result = await service.respondElicitation("session-1", {
      requestId: "q-42",
      action: "accept",
      answer: { color: "blue" },
    });

    expect(result).toEqual({
      success: true,
      sessionId: "session-1",
      requestId: "q-42",
      turnId: null,
      toolUseId: null,
      transportRequestId: expect.stringMatching(/^session-answer-/),
      action: "accept",
    });
    expect(bridge.sentMessages.at(-1)).toMatchObject({
      id: expect.stringMatching(/^session-answer-/),
      type: "session-answer",
      sessionId: "session-1",
      requestId: "q-42",
      answer: { color: "blue" },
    });
  });

  it("keeps the runtime binding authoritative across the Desktop question flow", async () => {
    await service.createSession();
    const binding = {
      backgroundAgentId: null,
      sessionId: "session-1",
      turnId: "turn-1",
      toolUseId: "tool-1",
      sequence: 1,
    };
    bridge.emit("message", {
      type: "question_request",
      sessionId: "session-1",
      id: "q-bound",
      question: "Continue?",
      binding,
    });

    await expect(
      service.respondQuestion("session-1", {
        requestId: "q-bound",
        answer: "yes",
      }),
    ).rejects.toThrow("turnId is required");

    await service.respondQuestion("session-1", {
      requestId: "q-bound",
      answer: "yes",
      turnId: "turn-1",
      toolUseId: "tool-1",
    });

    expect(bridge.sentMessages.at(-1)).toMatchObject({
      type: "session-answer",
      sessionId: "session-1",
      requestId: "q-bound",
      answer: "yes",
      turnId: "turn-1",
      toolUseId: "tool-1",
      binding,
    });
  });

  it("blocks follow-up messages until high-risk execution is explicitly confirmed", async () => {
    await service.createSession();

    bridge.emit("message", {
      id: "plan-1",
      type: "plan-ready",
      sessionId: "session-1",
      summary: "Run a verification command",
      items: [{ id: "item-1", title: "Run test", tool: "run_shell" }],
    });

    await expect(
      service.sendMessage("session-1", "Continue with the approved plan"),
    ).rejects.toThrow(
      "High-risk confirmation required before continuing: run_shell",
    );

    expect(
      service
        .getSessionEvents("session-1")
        .events.filter(
          (event) =>
            event.type === CodingAgentEventType.HIGH_RISK_CONFIRMATION_REQUIRED,
        ).length,
    ).toBeGreaterThan(0);
  });

  it("surfaces blocked tool feedback and exposes tool policy in status", async () => {
    await service.createSession();

    bridge.emit("message", {
      id: "tool-result-1",
      type: "tool-result",
      sessionId: "session-1",
      result: {
        error:
          '[Plan Mode] Tool "write_file" is blocked during planning. It has been added to the plan. Use /plan approve to execute.',
      },
    });

    const events = service.getSessionEvents("session-1").events;
    expect(
      events.some((event) => event.type === CodingAgentEventType.TOOL_BLOCKED),
    ).toBe(true);

    const status = await service.getStatus();
    // 12 mvp-tier core tools (read/write/notebook_edit/edit/edit_file_hashed/
    // delete_file/move_file/run_shell/check_shell/git/search_files/list_dir).
    // Explicit lifecycle tools keep delete/rename review and attribution
    // distinct from a generic text overwrite.
    expect(status.tools).toHaveLength(12);
    expect(status.permissionPolicy).toMatchObject({
      planModeRules: {
        low: "allow",
        medium: "require_plan",
        high: "require_plan_and_confirmation",
      },
    });
  });

  it("includes allowlisted managed tools in status and synced host policy", async () => {
    const managedService = new CodingAgentSessionService({
      bridge,
      mainWindow,
      repoRoot: "C:\\code\\chainlesschain",
      projectRoot: "C:\\code\\chainlesschain",
      useSessionCoreApprovalGate: false,
      toolManager: {
        getAllTools: vi.fn().mockResolvedValue([
          {
            id: "tool-2",
            name: "info_searcher",
            description: "Managed search tool",
            parameters_schema: JSON.stringify({
              type: "object",
              properties: {
                query: { type: "string" },
              },
              required: ["query"],
            }),
            risk_level: 1,
            enabled: 1,
          },
        ]),
        getToolByName: vi.fn().mockResolvedValue(null),
      },
    });

    await managedService.createSession();
    const status = await managedService.getStatus();

    // 12 core tools + 1 allowlisted managed tool (info_searcher)
    expect(status.tools).toHaveLength(13);
    expect(
      status.tools.find((tool) => tool.name === "info_searcher"),
    ).toMatchObject({
      source: "desktop-tool-manager:tool-2",
      riskLevel: "low",
      isReadOnly: true,
    });
    expect(status.toolSummary.toolsBySource).toMatchObject({
      "desktop-tool-manager:tool-2": ["info_searcher"],
    });
    expect(status.permissionPolicy.toolsBySource).toMatchObject({
      "desktop-tool-manager:tool-2": ["info_searcher"],
    });
    expect(bridge.updatedPolicies.at(-1)).toMatchObject({
      sessionId: "session-1",
      hostManagedToolPolicy: expect.objectContaining({
        toolDefinitions: expect.arrayContaining([
          expect.objectContaining({
            function: expect.objectContaining({
              name: "info_searcher",
            }),
          }),
        ]),
        tools: expect.objectContaining({
          info_searcher: expect.objectContaining({
            allowed: true,
            riskLevel: "low",
            requiresPlanApproval: false,
            requiresConfirmation: false,
          }),
        }),
      }),
    });
  });

  it("includes allowlisted MCP tools in status and synced host policy", async () => {
    const mcpService = new CodingAgentSessionService({
      bridge,
      mainWindow,
      repoRoot: "C:\\code\\chainlesschain",
      projectRoot: "C:\\code\\chainlesschain",
      useSessionCoreApprovalGate: false,
      mcpSecurityPolicy: {
        validateToolExecution: vi.fn().mockResolvedValue(undefined),
      },
      mcpManager: {
        servers: new Map([["weather", { state: "connected" }]]),
        listTools: vi.fn().mockResolvedValue([
          {
            name: "get_forecast",
            description: "Get the local weather forecast",
            inputSchema: {
              type: "object",
              properties: {
                city: { type: "string" },
              },
              required: ["city"],
            },
          },
        ]),
      },
    });

    await mcpService.createSession();
    const status = await mcpService.getStatus();

    expect(
      status.tools.find((tool) => tool.name === "mcp_weather_get_forecast"),
    ).toMatchObject({
      source: "mcp:weather",
      riskLevel: "low",
      isReadOnly: true,
    });
    expect(status.toolSummary.toolsBySource).toMatchObject({
      "mcp:weather": ["mcp_weather_get_forecast"],
    });
    expect(status.permissionPolicy.toolsBySource).toMatchObject({
      "mcp:weather": ["mcp_weather_get_forecast"],
    });
    expect(bridge.updatedPolicies.at(-1)).toMatchObject({
      sessionId: "session-1",
      hostManagedToolPolicy: expect.objectContaining({
        toolDefinitions: expect.arrayContaining([
          expect.objectContaining({
            function: expect.objectContaining({
              name: "mcp_weather_get_forecast",
            }),
          }),
        ]),
        tools: expect.objectContaining({
          mcp_weather_get_forecast: expect.objectContaining({
            allowed: true,
            riskLevel: "low",
            requiresPlanApproval: false,
            requiresConfirmation: false,
          }),
        }),
      }),
    });
  });

  it("can opt in to trusted high-risk MCP servers and sync them into host policy", async () => {
    const mcpService = new CodingAgentSessionService({
      bridge,
      mainWindow,
      repoRoot: "C:\\code\\chainlesschain",
      projectRoot: "C:\\code\\chainlesschain",
      useSessionCoreApprovalGate: false,
      allowedMcpServerNames: ["github"],
      allowHighRiskMcpServers: true,
      mcpManager: {
        servers: new Map([["github", { state: "connected" }]]),
        listTools: vi.fn().mockResolvedValue([
          {
            name: "create_issue",
            description: "Create a GitHub issue",
            inputSchema: {
              type: "object",
              properties: {
                title: { type: "string" },
              },
              required: ["title"],
            },
          },
        ]),
      },
    });

    await mcpService.createSession();
    const status = await mcpService.getStatus();

    expect(
      status.tools.find((tool) => tool.name === "mcp_github_create_issue"),
    ).toMatchObject({
      source: "mcp:github",
      riskLevel: "high",
      isReadOnly: false,
      mcpMetadata: expect.objectContaining({
        trusted: true,
        securityLevel: "high",
      }),
    });
    expect(bridge.updatedPolicies.at(-1)).toMatchObject({
      sessionId: "session-1",
      hostManagedToolPolicy: expect.objectContaining({
        tools: expect.objectContaining({
          mcp_github_create_issue: expect.objectContaining({
            riskLevel: "high",
            requiresPlanApproval: true,
            requiresConfirmation: false,
          }),
        }),
      }),
    });
  });

  it("re-syncs allowlisted MCP tools into host policy when a session is resumed", async () => {
    const resumeBridge = new MockBridge();
    const mcpService = new CodingAgentSessionService({
      bridge: resumeBridge,
      mainWindow,
      repoRoot: "C:\\code\\chainlesschain",
      projectRoot: "C:\\code\\chainlesschain",
      useSessionCoreApprovalGate: false,
      mcpManager: {
        servers: new Map([["weather", { state: "connected" }]]),
        listTools: vi.fn().mockResolvedValue([
          {
            name: "get_forecast",
            description: "Get the local weather forecast",
            inputSchema: {
              type: "object",
              properties: {
                city: { type: "string" },
              },
              required: ["city"],
            },
          },
        ]),
      },
    });

    await mcpService.resumeSession("session-1");

    const latestPolicy = resumeBridge.updatedPolicies.at(-1);
    expect(latestPolicy?.sessionId).toBe("session-1");
    expect(
      latestPolicy?.hostManagedToolPolicy?.toolDefinitions?.some(
        (definition) =>
          definition?.function?.name === "mcp_weather_get_forecast",
      ),
    ).toBe(true);
    expect(
      latestPolicy?.hostManagedToolPolicy?.tools?.mcp_weather_get_forecast,
    ).toMatchObject({
      allowed: true,
      riskLevel: "low",
      requiresPlanApproval: false,
    });
  });

  it("executes hosted tool calls from the CLI runtime and returns the result", async () => {
    const localBridge = new MockBridge();
    const hostedService = new CodingAgentSessionService({
      bridge: localBridge,
      mainWindow,
      repoRoot: "C:\\code\\chainlesschain",
      projectRoot: "C:\\code\\chainlesschain",
      useSessionCoreApprovalGate: false,
      mcpSecurityPolicy: {
        validateToolExecution: vi.fn().mockResolvedValue(undefined),
      },
      mcpManager: {
        servers: new Map([["weather", { state: "connected" }]]),
        listTools: vi.fn().mockResolvedValue([
          {
            name: "get_forecast",
            description: "Get the local weather forecast",
            inputSchema: {
              type: "object",
              properties: {
                city: { type: "string" },
              },
              required: ["city"],
            },
          },
        ]),
        callTool: vi.fn().mockResolvedValue({
          content: [{ type: "text", text: "Sunny" }],
          isError: false,
        }),
      },
    });

    await hostedService.createSession();

    localBridge.emit("message", {
      type: "host-tool-call",
      sessionId: "session-1",
      requestId: "host-tool-1",
      toolName: "mcp_weather_get_forecast",
      args: { city: "Shanghai" },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(localBridge.sentMessages.at(-1)).toMatchObject({
      type: "host-tool-result",
      sessionId: "session-1",
      requestId: "host-tool-1",
      toolName: "mcp_weather_get_forecast",
      success: true,
      result: {
        content: [{ type: "text", text: "Sunny" }],
        isError: false,
        toolName: "mcp_weather_get_forecast",
      },
    });
  });

  it("loads the current session worktree diff from the CLI bridge", async () => {
    await service.createSession({
      worktreeIsolation: true,
    });

    const result = await service.getWorktreeDiff("session-1", {
      baseBranch: "main",
    });

    expect(result).toMatchObject({
      success: true,
      sessionId: "session-1",
      branch: "coding-agent/session-1",
      summary: { filesChanged: 1, insertions: 2, deletions: 1 },
      diff: expect.stringContaining("diff --git"),
      record: expect.objectContaining({
        branch: "coding-agent/session-1",
        baseBranch: "main",
      }),
    });
    expect(
      service.getSessionState("session-1").session?.worktree,
    ).toMatchObject({
      branch: "coding-agent/session-1",
      path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
      baseBranch: "main",
      summary: { filesChanged: 1, insertions: 2, deletions: 1 },
      hasChanges: true,
    });

    expect(
      service
        .getSessionEvents("session-1")
        .events.some(
          (event) => event.type === CodingAgentEventType.WORKTREE_DIFF,
        ),
    ).toBe(true);
  });

  it("supports file-scoped worktree diff requests", async () => {
    await service.createSession({
      worktreeIsolation: true,
    });

    const result = await service.getWorktreeDiff("session-1", {
      baseBranch: "main",
      filePath: "src/index.js",
    });

    expect(result).toMatchObject({
      success: true,
      sessionId: "session-1",
      branch: "coding-agent/session-1",
      filePath: "src/index.js",
      files: [{ path: "src/index.js", insertions: 2, deletions: 1 }],
      diff: expect.stringContaining("src/index.js"),
    });
  });

  it("merges the current session worktree branch through the CLI bridge", async () => {
    await service.createSession({
      worktreeIsolation: true,
    });

    const result = await service.mergeWorktree("session-1", {
      strategy: "squash",
      commitMessage: "Merge coding agent changes",
    });

    expect(result).toMatchObject({
      success: true,
      sessionId: "session-1",
      branch: "coding-agent/session-1",
      strategy: "squash",
      message: "Merged successfully",
      suggestions: [],
    });
    expect(
      service.getSessionState("session-1").session?.worktree,
    ).toMatchObject({
      branch: "coding-agent/session-1",
      path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
      hasChanges: false,
      meta: {
        strategy: "squash",
        success: true,
      },
    });

    expect(
      service
        .getSessionEvents("session-1")
        .events.some(
          (event) => event.type === CodingAgentEventType.WORKTREE_MERGED,
        ),
    ).toBe(true);
  });

  it("previews the current session worktree merge through the CLI bridge", async () => {
    await service.createSession({
      worktreeIsolation: true,
    });

    const result = await service.previewWorktreeMerge("session-1", {
      baseBranch: "main",
    });

    expect(result).toMatchObject({
      success: false,
      previewOnly: true,
      sessionId: "session-1",
      branch: "coding-agent/session-1",
      baseBranch: "main",
      summary: {
        conflictedFiles: 1,
        bothModified: 1,
        bothAdded: 0,
        deleteModify: 0,
      },
      conflicts: [{ path: "README.md", type: "both_modified" }],
    });
    expect(
      service.getSessionState("session-1").session?.worktree,
    ).toMatchObject({
      branch: "coding-agent/session-1",
      path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
      baseBranch: "main",
      conflicts: [{ path: "README.md", type: "both_modified" }],
      previewEntrypoints: [
        {
          type: "worktree-diff",
          branch: "coding-agent/session-1",
          filePath: "README.md",
        },
      ],
      meta: {
        strategy: "merge",
        success: false,
        previewOnly: true,
      },
    });

    expect(
      service
        .getSessionEvents("session-1")
        .events.some(
          (event) => event.type === CodingAgentEventType.WORKTREE_MERGE_PREVIEW,
        ),
    ).toBe(true);
  });

  it("applies a safe worktree automation candidate through the CLI bridge", async () => {
    await service.createSession({
      worktreeIsolation: true,
    });

    const result = await service.applyWorktreeAutomationCandidate("session-1", {
      baseBranch: "main",
      filePath: "README.md",
      candidateId: "accept-current",
      conflictType: "both_modified",
    });

    expect(result).toMatchObject({
      success: true,
      sessionId: "session-1",
      branch: "coding-agent/session-1",
      baseBranch: "main",
      filePath: "README.md",
      candidateId: "accept-current",
      summary: { filesChanged: 0, insertions: 0, deletions: 0 },
    });
    expect(
      service.getSessionState("session-1").session?.worktree,
    ).toMatchObject({
      branch: "coding-agent/session-1",
      path: "C:\\code\\chainlesschain\\.worktrees\\coding-agent-session-1",
      baseBranch: "main",
      hasChanges: false,
      conflicts: [],
      previewEntrypoints: [],
      meta: {
        candidateId: "accept-current",
        filePath: "README.md",
        success: true,
      },
    });

    expect(
      service
        .getSessionEvents("session-1")
        .events.some(
          (event) =>
            event.type === CodingAgentEventType.WORKTREE_AUTOMATION_APPLIED,
        ),
    ).toBe(true);
  });

  it("recognizes host-policy tool blocks from CLI tool results", async () => {
    await service.createSession();

    bridge.emit("message", {
      id: "tool-result-2",
      type: "tool-result",
      sessionId: "session-1",
      tool: "run_shell",
      result: {
        error:
          '[Host Policy] Tool "run_shell" is blocked by desktop host policy. High-risk tools require an explicit second confirmation.',
      },
    });

    const blockedEvent = service
      .getSessionEvents("session-1")
      .events.find((event) => event.type === CodingAgentEventType.TOOL_BLOCKED);

    expect(blockedEvent?.payload).toMatchObject({
      toolName: "run_shell",
      source: "host-policy",
      decision: "require_plan",
    });
  });

  it("returns shallow copies from getSessionState/getSessionEvents so callers cannot mutate internal state", async () => {
    await service.createSession({ provider: "openai", model: "gpt-4o-mini" });
    await service.sendMessage("session-1", "Initial message");

    const state = service.getSessionState("session-1");
    expect(state.success).toBe(true);
    const initialHistoryLength = state.session.history.length;
    const initialPendingLength = state.session.pendingRequests.length;

    // Mutate the returned arrays — internal state must remain unchanged.
    state.session.history.push({ role: "assistant", content: "tampered" });
    state.session.pendingRequests.push("fake-request");
    state.session.lastPlanItems.push({ tool: "tampered_tool" });
    state.session.highRiskToolNames.push("tampered_tool");

    const refetched = service.getSessionState("session-1");
    expect(refetched.session.history).toHaveLength(initialHistoryLength);
    expect(refetched.session.pendingRequests).toHaveLength(
      initialPendingLength,
    );
    expect(refetched.session.lastPlanItems).toHaveLength(0);
    expect(refetched.session.highRiskToolNames).toHaveLength(0);

    const events = service.getSessionEvents("session-1");
    const initialEventCount = events.events.length;
    events.events.push({ type: "tampered" });
    const refetchedEvents = service.getSessionEvents("session-1");
    expect(refetchedEvents.events).toHaveLength(initialEventCount);
  });

  it("uses the resolved sessionId when bridge messages omit sessionId", async () => {
    await service.createSession({ provider: "openai", model: "gpt-4o-mini" });

    // Capture the requestId that sendMessage registers in requestSessionMap.
    const sent = await service.sendMessage("session-1", "Edit README");
    expect(sent.success).toBe(true);
    const { requestId } = sent;
    expect(service.requestSessionMap.get(requestId)).toBe("session-1");

    // The CLI sometimes echoes a response that carries only `id` (matching
    // the original request) but no `sessionId`. The host must still route the
    // event to session-1 via requestSessionMap and tag the normalized event
    // with sessionId="session-1".
    bridge.emit("message", {
      id: requestId,
      type: "response-complete",
      // sessionId intentionally omitted
      content: "Updated README content.",
    });

    const events = service.getSessionEvents("session-1").events;
    const completeEvent = events.find(
      (event) => event.type === CodingAgentEventType.RESPONSE_COMPLETE,
    );
    expect(completeEvent).toBeDefined();
    expect(completeEvent.sessionId).toBe("session-1");
    expect(completeEvent.requestId).toBe(requestId);
  });

  it("closes a session and emits a session-closed event", async () => {
    await service.createSession();
    const sent = await service.sendMessage("session-1", "Implement the change");
    expect(sent.success).toBe(true);

    const result = await service.closeSession("session-1");
    expect(result.success).toBe(true);

    const state = service.getSessionState("session-1");
    expect(state.session?.status).toBe("closed");
    expect(state.session?.planModeState).toBe("inactive");
    expect(state.session?.pendingRequests).toEqual([]);

    const events = service.getSessionEvents("session-1");
    expect(
      events.events?.some(
        (event) => event.type === CodingAgentEventType.SESSION_CLOSED,
      ),
    ).toBe(true);
  });

  it("interrupts a session without closing it and emits a session-interrupted event", async () => {
    await service.createSession();
    const sent = await service.sendMessage("session-1", "Implement the change");
    expect(sent.success).toBe(true);

    const result = await service.interruptSession("session-1");
    expect(result).toMatchObject({
      success: true,
      sessionId: "session-1",
      interrupted: true,
      wasProcessing: true,
    });

    const state = service.getSessionState("session-1");
    expect(state.session?.status).toBe("ready");
    expect(state.session?.pendingRequests).toEqual([]);

    const events = service.getSessionEvents("session-1");
    expect(
      events.events?.some(
        (event) => event.type === CodingAgentEventType.SESSION_INTERRUPTED,
      ),
    ).toBe(true);
  });

  describe("Phase 5 envelope: parallel coding-agent:envelope emission", () => {
    it("default off — webContents.send is not invoked with the envelope channel", async () => {
      await service.createSession({
        provider: "openai",
        model: "gpt-4o-mini",
      });
      const envelopeSends = mainWindow.webContents.send.mock.calls.filter(
        (c) => c[0] === "coding-agent:envelope",
      );
      expect(envelopeSends).toHaveLength(0);
    });

    it("opt-in flag emits parallel envelope for session.started → session.created", async () => {
      const bridge2 = new MockBridge();
      const mainWindow2 = {
        webContents: { send: vi.fn() },
        isDestroyed: vi.fn(() => false),
      };
      const service2 = new CodingAgentSessionService({
        bridge: bridge2,
        mainWindow: mainWindow2,
        repoRoot: "C:\\code\\chainlesschain",
        projectRoot: "C:\\code\\chainlesschain",
        useSessionCoreApprovalGate: false,
        enablePhase5Envelopes: true,
      });

      await service2.createSession({
        provider: "openai",
        model: "gpt-4o-mini",
      });

      const envelopeSends = mainWindow2.webContents.send.mock.calls.filter(
        (c) => c[0] === "coding-agent:envelope",
      );
      expect(envelopeSends.length).toBeGreaterThan(0);
      const env = envelopeSends.find((c) => c[1]?.type === "session.created");
      expect(env).toBeDefined();
      expect(env[1]).toMatchObject({
        v: 1,
        type: "session.created",
        sessionId: "session-1",
      });
      expect(typeof env[1].ts).toBe("number");

      const legacySends = mainWindow2.webContents.send.mock.calls.filter(
        (c) => c[0] === CODING_AGENT_EVENT_CHANNEL,
      );
      expect(legacySends.length).toBeGreaterThan(0);
    });
  });

  // ────────────────────────────────────────────────────────────────────────
  // Phase J: ApprovalGate integration for hosted tool execution
  // ────────────────────────────────────────────────────────────────────────
  describe("Phase J — ApprovalGate in _executeHostedTool", () => {
    it("fails closed when the required ApprovalGate cannot load", async () => {
      const loadError = Object.assign(new Error("policy file is corrupt"), {
        code: "APPROVAL_POLICY_STORE_UNAVAILABLE",
      });
      const toolDesc = {
        name: "read_file",
        description: "Read a file",
        isReadOnly: true,
        riskLevel: "LOW",
        inputSchema: { type: "object", properties: {} },
      };
      const hostedService = new CodingAgentSessionService({
        bridge: new MockBridge(),
        approvalGateLoader: vi.fn().mockRejectedValue(loadError),
        toolAdapter: {
          getToolDescriptorSync: vi.fn().mockReturnValue(toolDesc),
          listAvailableTools: vi.fn().mockResolvedValue([toolDesc]),
          buildFunctionToolDefinitions: vi.fn().mockReturnValue([]),
        },
      });

      const evaluation = await hostedService.evaluateToolCall({
        toolName: "read_file",
        sessionId: "session-policy-error",
        toolDescriptor: toolDesc,
      });

      expect(evaluation).toMatchObject({
        decision: "deny",
        allowed: false,
        requiresConfirmation: false,
        denyReason: "ApprovalGate denied (policy-store-error)",
        approvalGate: {
          decision: "deny",
          via: "policy-store-error",
          errorCode: "APPROVAL_POLICY_STORE_UNAVAILABLE",
        },
      });
    });

    it("_executeHostedTool routes through evaluateToolCall (async ApprovalGate path)", async () => {
      const mockApprovalGate = {
        decide: vi
          .fn()
          .mockReturnValue({ decision: "allow", via: "autopilot" }),
      };
      const localBridge = new MockBridge();
      const toolDesc = {
        name: "read_file",
        description: "Read a file",
        isReadOnly: true,
        riskLevel: "LOW",
        inputSchema: { type: "object", properties: {} },
      };
      const hostedService = new CodingAgentSessionService({
        bridge: localBridge,
        approvalGate: mockApprovalGate,
        useSessionCoreApprovalGate: false,
        toolManager: {
          functionCaller: {
            hasTool: vi.fn().mockReturnValue(true),
            call: vi.fn().mockResolvedValue({ result: "ok" }),
          },
        },
        toolAdapter: {
          getToolDescriptorSync: vi.fn().mockReturnValue(toolDesc),
          listAvailableTools: vi.fn().mockResolvedValue([toolDesc]),
          buildFunctionToolDefinitions: vi.fn().mockReturnValue([]),
        },
      });

      await hostedService.createSession();

      // Spy on evaluateToolCall to confirm the async path is used
      const evalSpy = vi.spyOn(hostedService, "evaluateToolCall");

      localBridge.emit("message", {
        type: "host-tool-call",
        sessionId: "session-1",
        requestId: "req-1",
        toolName: "read_file",
        args: { path: "/tmp/test" },
      });
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(evalSpy).toHaveBeenCalledTimes(1);
      expect(evalSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          toolName: "read_file",
          sessionId: "session-1",
        }),
      );
    });

    it("_executeHostedTool blocks tool when ApprovalGate denies", async () => {
      const mockApprovalGate = {
        decide: vi.fn().mockReturnValue({ decision: "deny", via: "strict" }),
      };
      const localBridge = new MockBridge();
      const toolDesc = {
        name: "run_shell",
        description: "Run a shell command",
        isReadOnly: false,
        riskLevel: "HIGH",
        inputSchema: { type: "object", properties: {} },
      };
      const hostedService = new CodingAgentSessionService({
        bridge: localBridge,
        approvalGate: mockApprovalGate,
        useSessionCoreApprovalGate: false,
        toolManager: {
          functionCaller: {
            hasTool: vi.fn().mockReturnValue(true),
            call: vi.fn().mockResolvedValue({ result: "ok" }),
          },
        },
        toolAdapter: {
          getToolDescriptorSync: vi.fn().mockReturnValue(toolDesc),
          listAvailableTools: vi.fn().mockResolvedValue([toolDesc]),
          buildFunctionToolDefinitions: vi.fn().mockReturnValue([]),
        },
      });

      await hostedService.createSession();

      localBridge.emit("message", {
        type: "host-tool-call",
        sessionId: "session-1",
        requestId: "req-deny",
        toolName: "run_shell",
        args: { command: "rm -rf /" },
      });
      await new Promise((resolve) => setTimeout(resolve, 10));

      const lastMsg = localBridge.sentMessages.at(-1);
      expect(lastMsg).toMatchObject({
        type: "host-tool-result",
        sessionId: "session-1",
        success: false,
      });
      expect(lastMsg.error).toContain("blocked");
    });

    it("emits approval.denied event when ApprovalGate denies", async () => {
      const mockApprovalGate = {
        decide: vi.fn().mockReturnValue({
          decision: "deny",
          via: "strict",
          policy: "strict",
          riskLevel: "HIGH",
        }),
      };
      const localBridge = new MockBridge();
      const toolDesc = {
        name: "run_shell",
        description: "Run a shell command",
        isReadOnly: false,
        riskLevel: "HIGH",
        inputSchema: { type: "object", properties: {} },
      };
      const hostedService = new CodingAgentSessionService({
        bridge: localBridge,
        approvalGate: mockApprovalGate,
        useSessionCoreApprovalGate: false,
        toolManager: {
          functionCaller: {
            hasTool: vi.fn().mockReturnValue(true),
            call: vi.fn().mockResolvedValue({ result: "ok" }),
          },
        },
        toolAdapter: {
          getToolDescriptorSync: vi.fn().mockReturnValue(toolDesc),
          listAvailableTools: vi.fn().mockResolvedValue([toolDesc]),
          buildFunctionToolDefinitions: vi.fn().mockReturnValue([]),
        },
      });

      const emittedEvents = [];
      hostedService.on("event", (event) => emittedEvents.push(event));

      await hostedService.createSession();

      localBridge.emit("message", {
        type: "host-tool-call",
        sessionId: "session-1",
        requestId: "req-deny-evt",
        toolName: "run_shell",
        args: { command: "rm -rf /" },
      });
      await new Promise((resolve) => setTimeout(resolve, 10));

      const denyEvent = emittedEvents.find((e) => e.type === "approval.denied");
      expect(denyEvent).toBeDefined();
      expect(denyEvent).toMatchObject({
        type: "approval.denied",
        sessionId: "session-1",
        payload: {
          toolName: "run_shell",
          source: "approval-gate",
          policy: "strict",
          via: "strict",
          riskLevel: "HIGH",
        },
      });
      expect(denyEvent.payload.reason).toContain("ApprovalGate denied");
    });

    it("does NOT emit approval.denied when Plan Mode (not ApprovalGate) is the deny source", async () => {
      const localBridge = new MockBridge();
      // No ApprovalGate, but Plan Mode evaluation will block a high-risk tool
      // because the session is not in plan_approved/inactive state.
      const toolDesc = {
        name: "run_shell",
        description: "Run a shell command",
        isReadOnly: false,
        riskLevel: "HIGH",
        availableInPlanMode: false,
        requiresPlanApproval: true,
        inputSchema: { type: "object", properties: {} },
      };
      const planBlockedService = new CodingAgentSessionService({
        bridge: localBridge,
        useSessionCoreApprovalGate: false, // disable ApprovalGate entirely
        toolManager: {
          functionCaller: {
            hasTool: vi.fn().mockReturnValue(true),
            call: vi.fn().mockResolvedValue({ result: "ok" }),
          },
        },
        toolAdapter: {
          getToolDescriptorSync: vi.fn().mockReturnValue(toolDesc),
          listAvailableTools: vi.fn().mockResolvedValue([toolDesc]),
          buildFunctionToolDefinitions: vi.fn().mockReturnValue([]),
        },
      });

      // Force Plan Mode evaluation to deny without ApprovalGate involvement
      vi.spyOn(planBlockedService, "evaluateToolCall").mockResolvedValue({
        allowed: false,
        decision: "deny",
        reason: "plan-mode block",
        riskLevel: "HIGH",
        // NOTE: no `approvalGate` field — pure Plan Mode deny
      });

      const emittedEvents = [];
      planBlockedService.on("event", (event) => emittedEvents.push(event));

      await planBlockedService.createSession();
      // Drain creation events so we only inspect post-deny emissions
      emittedEvents.length = 0;

      localBridge.emit("message", {
        type: "host-tool-call",
        sessionId: "session-1",
        requestId: "req-plan-deny",
        toolName: "run_shell",
        args: { command: "ls" },
      });
      await new Promise((resolve) => setTimeout(resolve, 10));

      const denyEvent = emittedEvents.find((e) => e.type === "approval.denied");
      expect(denyEvent).toBeUndefined();

      // The CLI bridge is still informed via the host-tool-result envelope.
      const lastMsg = localBridge.sentMessages.at(-1);
      expect(lastMsg).toMatchObject({
        type: "host-tool-result",
        success: false,
      });
    });
  });

  // ────────────────────────────────────────────────────────────────────────
  // Phase J: Auto-consolidation on session close
  // ────────────────────────────────────────────────────────────────────────
  describe("Phase J — auto-consolidation on closeSession", () => {
    it("closeSession calls _autoConsolidate by default", async () => {
      await service.createSession();
      const consolidateSpy = vi
        .spyOn(service, "_autoConsolidate")
        .mockResolvedValue(undefined);

      await service.closeSession("session-1");

      expect(consolidateSpy).toHaveBeenCalledWith(
        "session-1",
        expect.objectContaining({ status: "closed" }),
      );
    });

    it("closeSession skips consolidation when consolidate=false", async () => {
      await service.createSession();
      const consolidateSpy = vi
        .spyOn(service, "_autoConsolidate")
        .mockResolvedValue(undefined);

      await service.closeSession("session-1", { consolidate: false });

      expect(consolidateSpy).not.toHaveBeenCalled();
    });

    it("_autoConsolidate failure does not break closeSession", async () => {
      await service.createSession();
      vi.spyOn(service, "_autoConsolidate").mockRejectedValue(
        new Error("consolidation failed"),
      );

      // Should not throw
      const result = await service.closeSession("session-1");
      expect(result.success).toBe(true);
    });

    it("_mapEventToTraceType maps assistant.message to a TraceStore message", () => {
      const result = service._mapEventToTraceType({
        type: "assistant.message",
        payload: { content: "hello" },
      });
      expect(result).toMatchObject({
        type: "message",
        payload: { role: "assistant", content: "hello" },
      });
    });

    it("_mapEventToTraceType maps tool.call.started to tool_call", () => {
      const result = service._mapEventToTraceType({
        type: "tool.call.started",
        payload: { toolName: "read_file", args: { path: "/tmp" } },
      });
      expect(result).toMatchObject({
        type: "tool_call",
        payload: { tool: "read_file", args: { path: "/tmp" } },
      });
    });

    it("_mapEventToTraceType returns null for unknown event types", () => {
      expect(
        service._mapEventToTraceType({ type: "session.started" }),
      ).toBeNull();
      expect(service._mapEventToTraceType(null)).toBeNull();
    });
  });
});
