import { Command } from "commander";
import { afterEach, expect, it, vi } from "vitest";
import { registerTasksCommand } from "../../src/commands/tasks.js";
import { queryTaskStatus } from "../../src/lib/task-status-query.js";

const { workflows } = vi.hoisted(() => ({
  workflows: vi.fn(() => ({ runs: [] })),
}));

vi.mock("../../src/harness/jsonl-session-store.js", () => ({
  resolveSessionAuthority: () => null,
  listSessionIds: () =>
    Array.from(
      { length: 101 },
      (_, i) => `session-${String(i).padStart(3, "0")}`,
    ).reverse(),
}));
vi.mock("../../src/lib/mcp-task-journal.js", () => ({
  listMcpTaskRecords: (id) => {
    if (id === "session-006") throw new Error("unavailable fixture");
    return [{ taskId: id, state: "input_required", waitingOn: "mcp-input" }];
  },
}));
vi.mock("../../src/lib/background-agent-supervisor.js", () => ({
  hasValidBackgroundAgentStopCleanupProof: () => false,
  listBackgroundAgents: () => [
    {
      id: "background-1",
      sessionId: "parent-session",
      status: "running",
      lifecycleState: "waitingApproval",
    },
  ],
}));
vi.mock("../../src/lib/dynamic-workflow-runtime.js", () => ({
  listDynamicWorkflowWorkbenchStates: workflows,
}));
vi.mock("../../src/harness/background-task-manager.js", () => ({
  listPersistedBackgroundShellTasks: () => [
    { id: "shell-1", status: "failed" },
  ],
}));

afterEach(() => vi.restoreAllMocks());

it("continues past 100 MCP sessions and keeps other sources on partial reads", async () => {
  const stdout = vi.spyOn(console, "log").mockImplementation(() => {});
  async function read(...args) {
    const program = new Command();
    registerTasksCommand(program);
    await program.parseAsync(["tasks", "--json", ...args], { from: "user" });
    return JSON.parse(stdout.mock.lastCall[0]);
  }
  const first = await read();
  expect(first).toMatchObject({
    status: "partial",
    failedSessionReads: 1,
    nextSessionCursor: "session-099",
  });
  expect(first.tasks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        taskId: "background-1",
        state: "waiting",
        waitingOn: "approval",
      }),
      expect.objectContaining({ taskId: "shell-1", state: "failed" }),
    ]),
  );
  expect(first.tasks.filter((task) => task.source === "mcp")).toHaveLength(99);
  const next = await read("--after-session", first.nextSessionCursor);
  expect(next).toMatchObject({
    status: "complete",
    failedSessionReads: 0,
    nextSessionCursor: null,
  });
  expect(
    next.tasks
      .filter((task) => task.source === "mcp")
      .map((task) => task.taskId),
  ).toEqual(["session-100"]);
});

it("keeps healthy sources when the workflow store cannot be read", async () => {
  workflows.mockImplementationOnce(() => {
    throw new Error("unavailable workflow state");
  });
  const page = await queryTaskStatus();
  expect(page).toMatchObject({ status: "partial", failedSources: ["cowork"] });
  expect(page.tasks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ taskId: "shell-1", state: "failed" }),
      expect.objectContaining({
        taskId: "background-1",
        waitingOn: "approval",
      }),
    ]),
  );
});
