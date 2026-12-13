import { collectTaskRecords, taskCounts } from "./task-record.js";
import { listPersistedBackgroundShellTasks } from "../harness/background-task-manager.js";
import { captureSessionExecutionScope } from "./session-execution-scope.js";
import { createHash } from "node:crypto";
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from "node:worker_threads";

async function readTaskSources({ session, afterSession, cwd, workspaceOnly }) {
  const { listSessionIds, resolveSessionAuthority } =
    await import("../harness/jsonl-session-store.js");
  const { listMcpTaskRecords } = await import("./mcp-task-journal.js");
  const { hasValidBackgroundAgentStopCleanupProof, listBackgroundAgents } =
    await import("./background-agent-supervisor.js");
  const { listDynamicWorkflowWorkbenchStates } =
    await import("./dynamic-workflow-runtime.js");

  const workspaceScope = workspaceOnly
    ? captureSessionExecutionScope({ cwd: cwd ?? process.cwd() })
    : undefined;
  const belongsToWorkspace = (directory) => {
    if (!workspaceScope) return true;
    if (typeof directory !== "string" || !directory) return false;
    try {
      return (
        captureSessionExecutionScope({ cwd: directory }).workspace ===
        workspaceScope.workspace
      );
    } catch {
      return false;
    }
  };
  const failedSources = [];
  const read = (source, fn) => {
    try {
      return fn();
    } catch {
      failedSources.push(source);
      return [];
    }
  };
  const mcp = [];
  let failedSessionReads = 0;
  let nextSessionCursor = null;
  if (session !== undefined && afterSession !== undefined) {
    throw new Error("--session and --after-session cannot be combined");
  }
  if (session !== undefined) {
    const authority = resolveSessionAuthority(session);
    if (!authority?.readable)
      throw new Error("A readable canonical session is required for --session");
    mcp.push(...listMcpTaskRecords(authority.id, { workspaceScope }));
  } else {
    // Session IDs provide stable ordering even as task activity changes.
    // Workspace cursors omit IDs of sessions outside the current workspace.
    const ids = read("mcp-sessions", listSessionIds)
      .map((id) => ({
        id,
        key: workspaceScope
          ? createHash("sha256")
              .update(workspaceScope.workspace)
              .update("\0")
              .update(id)
              .digest("hex")
          : id,
      }))
      .filter(({ key }) => afterSession === undefined || key > afterSession)
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      .slice(0, 101);
    if (ids.length > 100) {
      ids.pop();
      nextSessionCursor = ids.at(-1).key;
    }
    for (const { id } of ids) {
      try {
        mcp.push(...listMcpTaskRecords(id, { workspaceScope }));
      } catch {
        failedSessionReads++;
      }
    }
  }
  return {
    mcp,
    failedSessionReads,
    nextSessionCursor,
    failedSources,
    backgroundTasks: read("background-shell", () =>
      listPersistedBackgroundShellTasks({
        include: ({ cwd }) => belongsToWorkspace(cwd),
      }),
    ),
    agent: read("agent", () => listBackgroundAgents({ all: true }))
      .filter(
        (agent) =>
          belongsToWorkspace(agent.cwd) || belongsToWorkspace(agent.repoRoot),
      )
      .map((agent) => {
        const stopRequestedAt = Number(agent.stopRequestedAt);
        const stopEvents = [];
        if (Number.isFinite(stopRequestedAt) && stopRequestedAt > 0) {
          stopEvents.push({ type: "stop_requested", at: stopRequestedAt });
        }
        const stopConfirmed = hasValidBackgroundAgentStopCleanupProof(agent);
        if (stopConfirmed) {
          stopEvents.push({
            type: "stop_confirmed",
            at: Number(agent.stopCleanupConfirmedAt),
          });
        }
        const orphanRisk = !stopConfirmed && agent.stopPending === true;
        const waitingOn = agent.pendingQuestion
          ? "user-input"
          : agent.lifecycleState === "waitingApproval"
            ? "approval"
            : null;
        return {
          id: agent.id,
          parentTaskId: agent.sessionId,
          ...(belongsToWorkspace(agent.cwd)
            ? { sessionId: agent.sessionId }
            : {}),
          status:
            agent.status === "running" && waitingOn
              ? waitingOn === "approval"
                ? "waiting"
                : "input_required"
              : agent.status,
          waitingOn: agent.status === "running" ? waitingOn : null,
          lastEventAt: agent.endedAt ?? agent.heartbeatAt ?? agent.startedAt,
          startedAt: agent.startedAt,
          label: agent.title,
          stopPath:
            agent.status === "running" || orphanRisk
              ? `cc agents stop ${agent.id}`
              : null,
          stopEvents,
          orphanRisk,
        };
      }),
    cowork: read(
      "cowork",
      () => listDynamicWorkflowWorkbenchStates(cwd ?? process.cwd()).runs,
    ).map((run) => ({
      ...run,
      id: run.runId,
      parentTaskId: run.executionAuthoritySessionId,
      label: run.workflowId,
    })),
  };
}

export async function queryTaskStatus(options = {}) {
  const {
    failedSessionReads,
    nextSessionCursor,
    failedSources,
    backgroundTasks,
    ...sources
  } = await readTaskSources(options);
  const records = collectTaskRecords({
    backgroundTasks,
    ...(options.workspaceOnly
      ? { scheduledEntries: [], includeSubAgents: false }
      : {}),
    sources,
  });
  const partial =
    nextSessionCursor !== null ||
    failedSessionReads > 0 ||
    failedSources.length > 0;
  return {
    ...taskCounts(records),
    status: partial ? "partial" : "complete",
    scope: options.workspaceOnly ? "workspace" : "local",
    nextSessionCursor,
    failedSessionReads,
    failedSources,
    observedAt: new Date().toISOString(),
    tasks: options.activeOnly
      ? records.filter((task) => !task.terminal)
      : records,
  };
}

/** Keep verified transcript scans off the interactive server thread. */
async function queryWorkspaceInWorker(request) {
  const worker = new Worker(new URL(import.meta.url), {
    workerData: { taskStatusQuery: true, ...request },
  });
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error("Workspace task query timed out")),
        25000,
      );
      worker.once("error", reject);
      worker.once("exit", () => reject(new Error("Task status worker exited")));
      worker.once("message", (message) => {
        if (message?.ok) resolve(message.value);
        else
          reject(
            Object.assign(new Error("Workspace task query failed"), {
              code: message?.code,
            }),
          );
      });
    });
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}

export function queryWorkspaceTaskStatus({ cwd, afterSession }) {
  return queryWorkspaceInWorker({ kind: "tasks", cwd, afterSession });
}

export function queryWorkspaceTaskSession({ cwd, sessionId, cursor }) {
  return queryWorkspaceInWorker({ kind: "history", cwd, sessionId, cursor });
}

async function readWorkspaceRequest({
  kind,
  cwd,
  afterSession,
  sessionId,
  cursor,
}) {
  if (kind === "tasks")
    return queryTaskStatus({ cwd, afterSession, workspaceOnly: true });
  if (kind === "history") {
    const { readSessionTranscriptPage } =
      await import("./session-transcript-page.js");
    return readSessionTranscriptPage(sessionId, {
      cursor,
      limit: 20,
      workspaceScope: captureSessionExecutionScope({ cwd }),
      includeTools: false,
    });
  }
  throw new TypeError("Unrecognized workspace task query");
}

if (
  !isMainThread &&
  workerData?.taskStatusQuery === true &&
  typeof workerData.cwd === "string" &&
  parentPort
) {
  readWorkspaceRequest(workerData).then(
    (value) => parentPort.postMessage({ ok: true, value }),
    (error) =>
      parentPort.postMessage({
        ok: false,
        code:
          error?.code === "SESSION_TRANSCRIPT_CURSOR_STALE"
            ? error.code
            : undefined,
      }),
  );
}
