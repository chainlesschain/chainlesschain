const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow } = require("electron");

const directory = process.cwd();
app.setPath("userData", path.join(directory, "profile"));
app.disableHardwareAcceleration();

async function run() {
  const {
    CodingAgentSessionService,
  } = require("../../../src/main/ai-engine/code-agent/coding-agent-session-service.js");
  const {
    createCodingAgentEvent,
  } = require("../../../src/main/ai-engine/code-agent/coding-agent-events.js");
  const { parallelToolEvents, replayOrders, replayToolEvents } =
    await import("../../../../packages/web-panel/__tests__/fixtures/parallel-tool-events.mjs");
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: path.resolve(__dirname, "../../../src/preload/index.js"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("preload-error", (_event, _script, error) =>
    console.error(error),
  );
  win.webContents.on("console-message", ({ level, message }) => {
    if (level === "error") console.error(message);
  });
  await win.loadFile(path.join(directory, "index.html"));
  const { DatabaseSync } = require("node:sqlite");
  const {
    registerConversationIPC,
  } = require("../../../src/main/conversation/conversation-ipc.js");
  const dbApi = require("../../../src/main/database/database-conversations.js");
  const file = path.join(directory, "history.sqlite");
  const database = {
    db: new DatabaseSync(file),
    createMessage(row) {
      return dbApi.createMessage(this, console, row);
    },
    getMessageById(id) {
      return dbApi.getMessageById(this, console, id);
    },
    getMessagesByConversation(id, options) {
      return dbApi.getMessagesByConversation(this, console, id, options);
    },
    saveToFile() {}, // DatabaseSync writes to disk on each statement.
    updateConversation() {},
  };
  database.db.exec(`
    CREATE TABLE conversations (id TEXT PRIMARY KEY, title, project_id, context_type, context_data, created_at, updated_at);
    CREATE TABLE messages (id TEXT PRIMARY KEY, conversation_id, role, content, timestamp, tokens, message_type, metadata);`);
  registerConversationIPC({ database, mainWindow: win });
  const bridge = new EventEmitter();
  new CodingAgentSessionService({
    bridge,
    mainWindow: win,
    useSessionCoreApprovalGate: false,
  });
  let expected = 0;
  const select = (id) =>
    win.webContents.executeJavaScript(
      `ToolEvents.select(${JSON.stringify(id)})`,
    );
  const send = (sessionId, { type, ...payload }, eventId) => {
    const frame = createCodingAgentEvent(type, payload, {
      sessionId,
      requestId: "request",
      eventId,
      source: "cli-runtime",
    });
    bridge.emit("message", frame);
    expected++;
  };
  const check = async (rows) => {
    const result = await win.webContents.executeJavaScript(
      `ToolEvents.snapshot(${expected})`,
    );
    assert.equal(result.received, expected, "native event count");
    assert.deepEqual(result.rows, rows);
    return result;
  };
  const report = { electron: process.versions.electron };
  for (const reverse of [false, true]) {
    const id = reverse ? "reverse" : "forward";
    await select(id);
    for (const [i, event] of parallelToolEvents(reverse).entries()) {
      send(id, event, "event-" + i);
      send(id, event, "event-" + i);
      send(id, event, "replay-" + i);
    }
    send(id, { type: "response-complete", content: "done" }, "final");
    const result = await check([
      ["a", "completed", "A", ""],
      ["b", "completed", "B", ""],
      ["c", "failed", "", "read failed"],
      ["d", "completed", "false", ""],
      ["e", "completed", "0", ""],
      ["f", "failed", "", "Permission denied"],
      ["g", "failed", "", "cancelled"],
    ]);
    report[id] = result.rows.length;
  }
  await select("legacy");
  const legacy = parallelToolEvents().slice(0, 4);
  for (const [i, frame] of legacy.entries()) {
    const { type, tool, args, result } = frame;
    send("legacy", { type, tool, args, result }, "legacy-" + i);
  }
  send("legacy", { type: "response-complete", content: "done" }, "final");
  const ambiguous = await check([
    ["a", "pending", "", ""],
    ["b", "pending", "", ""],
    ["", "pending", "A", ""],
    ["", "pending", "B", ""],
  ]);
  report.legacy = ambiguous.rows.length;
  await select("resume");
  const [start, , end] = parallelToolEvents();
  send("resume", start, "start");
  bridge.emit("server-stopped", {});
  expected++;
  const interrupted = await check([["a", "interrupted", "", ""]]);
  assert.equal(interrupted.connected, false);
  bridge.emit("server-ready", {});
  expected++;
  send("resume", start, "replay");
  send("resume", end, "end");
  const resumed = await check([["a", "completed", "A", ""]]);
  assert.equal(resumed.connected, true);
  report.reopened = {};
  for (const order of replayOrders) {
    await win.webContents.executeJavaScript(
      `ToolEvents.select("${order}", true)`,
    );
    for (const [i, event] of replayToolEvents(order).entries())
      send(order, event, "evt-" + i);
    const rows = [["a", "completed", "A", ""]];
    await check(rows);
    database.db.close();
    database.db = new DatabaseSync(file);
    const revision = await win.webContents.executeJavaScript(
      "ToolEvents.reopen()",
    );
    const late = ["SFE", "EFS"].includes(order);
    assert.equal(revision, late ? 2 : 1);
    if (late) {
      const stale = await win.webContents.executeJavaScript(
        "ToolEvents.staleUpdate()",
      );
      assert.equal(stale.success, false);
      assert.equal(
        await win.webContents.executeJavaScript("ToolEvents.reopen()"),
        2,
      );
    }
    await check(rows);
    report.reopened[order] = revision;
  }
  database.db.close();
  assert.equal(win.isVisible(), false);
  fs.writeFileSync(
    path.join(directory, "result.json"),
    JSON.stringify({
      ...report,
      received: expected,
      interrupted: interrupted.rows,
      resumed: resumed.rows,
      passed: true,
    }),
  );
  win.destroy();
}

app
  .whenReady()
  .then(run)
  .then(() => app.exit(0))
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });
