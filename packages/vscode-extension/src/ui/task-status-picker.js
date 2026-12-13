const { runCliResult } = require("../chat/introspect-commands.js");

const identity = /^[A-Za-z0-9_.:-]{1,200}$/u;

function parseTaskPage(result) {
  if (!result.ok) throw new Error("Task query failed");
  const data = JSON.parse(result.stdout);
  if (
    data.scope !== "workspace" ||
    !["complete", "partial"].includes(data.status) ||
    !Array.isArray(data.tasks)
  )
    throw new Error("Unsupported task response");
  return data;
}

async function showTaskStatus(
  vscode,
  { cwd, command, resume, run = runCliResult },
) {
  const tasks = new Map();
  let cursor;
  let lastSuccess;
  let status;
  let nextCursor;
  let incomplete = false;
  while (true) {
    try {
      const page = parseTaskPage(
        await run({
          command,
          cwd,
          args: [
            "tasks",
            "--json",
            "--workspace-only",
            ...(cursor ? ["--after-session", cursor] : []),
          ],
        }),
      );
      const failed =
        page.failedSessionReads > 0 || page.failedSources?.length > 0;
      if (!cursor) {
        incomplete = false;
        if (!failed) tasks.clear();
      }
      incomplete ||= failed;
      for (const task of page.tasks) {
        if (typeof task?.taskId === "string")
          tasks.set(JSON.stringify([task.source, task.taskId]), task);
      }
      nextCursor = identity.test(page.nextSessionCursor ?? "")
        ? page.nextSessionCursor
        : null;
      status = page.status;
      lastSuccess = new Date();
    } catch {
      status = "unavailable";
    }
    const actions = [
      { label: "Refresh tasks", action: "refresh", alwaysShow: true },
    ];
    if (nextCursor)
      actions.push({
        label: "Load next session page",
        action: "next",
        alwaysShow: true,
      });
    const rows = [...tasks.values()].map((task) => ({
      label: String(task.label || task.taskId),
      description: [task.source, task.state, task.waitingOn]
        .filter(Boolean)
        .join(" · "),
      detail: [task.taskId, task.sessionId].filter(Boolean).join(" · "),
      sessionId:
        typeof task.sessionId === "string" && identity.test(task.sessionId)
          ? task.sessionId
          : null,
    }));
    const placeHolder =
      status === "unavailable"
        ? `Tasks unavailable${lastSuccess ? ` · Last successful read ${lastSuccess.toLocaleTimeString()}` : ""}`
        : status === "partial" || incomplete
          ? "Partial task list · Continue or refresh"
          : rows.length
            ? "Select a task to open its session"
            : "No tasks in this workspace";
    const picked = await vscode.window.showQuickPick([...actions, ...rows], {
      title: "ChainlessChain Task Status",
      placeHolder,
      matchOnDetail: true,
    });
    if (!picked) return;
    if (picked.action === "next") {
      cursor = nextCursor;
      continue;
    }
    if (picked.action === "refresh") {
      cursor = undefined;
      continue;
    }
    if (picked.sessionId) await resume(picked.sessionId);
    else
      vscode.window.showInformationMessage(
        "This task has no session in the current workspace.",
      );
    return;
  }
}

module.exports = { showTaskStatus };
