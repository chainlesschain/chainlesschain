import { queryTaskStatus } from "../lib/task-status-query.js";

export function registerTasksCommand(program) {
  const tasks = program
    .command("tasks")
    .description(
      "List tasks across background, MCP, agent and schedule runtimes",
    );
  tasks
    .option("--json", "Output the canonical TaskRecord projection as JSON")
    .option("--active-only", "Hide terminal tasks")
    .option("--session <id>", "Read MCP tasks from one canonical session")
    .option(
      "--workspace-only",
      "Limit discovery to tasks with a matching workspace",
    )
    .option(
      "--after-session <id>",
      "Continue MCP task discovery after a session cursor",
    )
    .option("--cwd <path>", "Project root for Cowork workflows")
    .action(async (options) => {
      let result;
      try {
        result = await queryTaskStatus(options);
      } catch {
        const message =
          options.session === undefined
            ? "Could not read task sources"
            : "Could not read task sources; verify the canonical session and project root";
        if (options.json) console.log(JSON.stringify({ error: { message } }));
        else console.error(message);
        process.exitCode = 1;
        return;
      }
      const {
        tasks: visible,
        status,
        failedSessionReads,
        nextSessionCursor,
        failedSources,
      } = result;
      if (options.json) {
        console.log(JSON.stringify(result, null, 2));
        return;
      }
      if (failedSources.length)
        console.warn(`Task sources unavailable: ${failedSources.join(", ")}`);
      if (failedSessionReads > 0)
        console.warn(
          `MCP task status unavailable for ${failedSessionReads} session(s).`,
        );
      if (nextSessionCursor !== null)
        console.log(
          `More MCP sessions are available with --after-session. Cursor: ${JSON.stringify(nextSessionCursor)}`,
        );
      if (!visible.length) {
        console.log(
          status === "partial"
            ? "No tasks in the available results."
            : "No tasks.",
        );
        return;
      }
      for (const task of visible) {
        const waiting = task.waitingOn ? ` waiting on ${task.waitingOn}` : "";
        const ends = task.endsAt ? ` ends ${task.endsAt}` : "";
        const session =
          task.parentTaskId && ["mcp", "agent"].includes(task.source)
            ? ` session ${JSON.stringify(task.parentTaskId)}`
            : "";
        console.log(
          `${task.taskId} [${task.source}] ${task.state}${waiting}${ends}${session}`,
        );
      }
    });
}
