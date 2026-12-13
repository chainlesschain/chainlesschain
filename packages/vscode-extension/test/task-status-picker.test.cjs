const { test } = require("node:test");
const assert = require("node:assert/strict");
const { showTaskStatus } = require("../src/ui/task-status-picker.js");

test("continues a partial workspace read, deduplicates tasks and retains the view on failure", async () => {
  const task = {
    source: "agent",
    taskId: "a",
    state: "waiting",
    waitingOn: "approval",
    sessionId: "one",
  };
  const second = {
    source: "mcp",
    taskId: "b",
    state: "running",
    sessionId: "two",
  };
  const firstPage = {
    scope: "workspace",
    status: "partial",
    tasks: [task],
    nextSessionCursor: "cursor",
  };
  const secondPage = {
    scope: "workspace",
    status: "complete",
    tasks: [task, second],
    nextSessionCursor: null,
  };
  const responses = [
    { ok: true, stdout: JSON.stringify(firstPage) },
    { ok: true, stdout: JSON.stringify(secondPage) },
    { ok: false },
  ];
  const requested = [];
  const selected = [];
  let reads = 0;
  await showTaskStatus(
    {
      window: {
        async showQuickPick(rows, { placeHolder }) {
          reads++;
          if (reads === 1) {
            assert.match(placeHolder, /Partial/);
            return rows.find((row) => row.action === "next");
          }
          if (reads === 2) {
            assert.equal(
              rows.filter((row) => row.sessionId === "one").length,
              1,
            );
            return rows.find((row) => row.action === "refresh");
          }
          assert.match(placeHolder, /unavailable/);
          return rows.find((row) => row.sessionId === "two");
        },
      },
    },
    {
      cwd: "workspace",
      command: "cc",
      async run(request) {
        requested.push(request.args);
        return responses.shift();
      },
      async resume(id) {
        selected.push(id);
      },
    },
  );
  assert.deepEqual(requested, [
    ["tasks", "--json", "--workspace-only"],
    ["tasks", "--json", "--workspace-only", "--after-session", "cursor"],
    ["tasks", "--json", "--workspace-only"],
  ]);
  assert.deepEqual(selected, ["two"]);
});
