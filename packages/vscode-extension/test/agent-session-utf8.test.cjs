"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { EventEmitter } = require("node:events");
const { Writable } = require("node:stream");
const { AgentChatSession } = require("../src/chat/agent-session");

test("task history stays local and duplicate or uncertain input never looks like an answer", () => {
  const { routeSlashCommand } = require("../src/chat/slash-commands");
  const { createTurnState, mapAgentEvent } = require("../src/chat/chat-events");
  assert.deepEqual(routeSlashCommand("/agent-center", "2"), {
    kind: "message",
    message: { type: "agent-center", page: "2" },
  });
  assert.deepEqual(routeSlashCommand("/task-history", "2"), {
    kind: "message",
    message: { type: "task-history", page: "2" },
  });
  const state = createTurnState();
  const init = mapAgentEvent(
    {
      type: "system",
      subtype: "init",
      runtime_capabilities: {
        schema: "chainlesschain.runtime-capabilities/v1",
        schema_version: 1,
        disabled_features: ["mcp:disabled-by-configuration", "private path"],
      },
    },
    state,
  );
  assert.equal(init.runtimeStatus, "Disabled: mcp:disabled-by-configuration");
  const duplicate = mapAgentEvent(
    { type: "result", subtype: "input_already_accepted", is_error: false },
    state,
  );
  assert.equal(duplicate.isError, false);
  assert.match(duplicate.text, /Nothing ran again/);
  const unknown = mapAgentEvent(
    {
      type: "result",
      subtype: "error_input_receipt",
      acceptance: "unknown",
      is_error: true,
    },
    state,
  );
  assert.match(unknown.text, /before retrying/);
});

function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.stdin = new EventEmitter();
  child.stdin.write = () => true;
  child.stdin.end = () => {};
  child.exitCode = null;
  child.killed = false;
  return child;
}

function emitSplitAtMultibyte(stream, message, character) {
  const bytes = Buffer.from(message, "utf8");
  const boundary = bytes.indexOf(Buffer.from(character, "utf8")) + 1;
  assert.ok(boundary > 0 && boundary < bytes.length);
  stream.emit("data", bytes.subarray(0, boundary));
  stream.emit("data", bytes.subarray(boundary));
}

test("agent session preserves UTF-8 split across stdout and stderr chunks", () => {
  const child = fakeChild();
  const events = [];
  const stderr = [];
  new AgentChatSession({
    deps: { spawn: () => child },
    onEvent: (event) => events.push(event),
    onStderr: (line) => stderr.push(line),
  }).start();

  emitSplitAtMultibyte(
    child.stdout,
    `${JSON.stringify({ type: "assistant", text: "中文🙂" })}\n`,
    "中",
  );
  emitSplitAtMultibyte(child.stderr, "失败🙂\n", "败");
  child.emit("close", 0, null);

  assert.deepEqual(events, [{ type: "assistant", text: "中文🙂" }]);
  assert.deepEqual(stderr, ["失败🙂"]);
});

test("agent session discards an oversized stderr line through its newline", () => {
  const child = fakeChild();
  const stderr = [];
  const session = new AgentChatSession({
    deps: { spawn: () => child },
    onStderr: (line) => stderr.push(line),
  }).start();

  child.stderr.emit("data", Buffer.from("x".repeat(1024 * 1024 + 1)));
  assert.equal(session._stderrBuf.length, 0);
  child.stderr.emit("data", Buffer.from("same-line\nnext-line\n"));
  child.emit("close", 0, null);

  assert.deepEqual(stderr, [
    "[stderr line exceeded 1 MiB and was discarded]",
    "next-line",
  ]);
});

test("agent session blocks input after a pipe failure and still drains the final receipt", () => {
  const child = fakeChild();
  const events = [];
  const writes = [];
  child.stdin.write = (frame) => {
    writes.push(JSON.parse(frame));
    return true;
  };
  const session = new AgentChatSession({
    deps: { spawn: () => child },
    onEvent: (event) => events.push(event),
  }).start();
  const input = { type: "user", text: "hello", client_message_id: "in-flight" };
  assert.equal(session.sendEvent(input), true);
  child.stdin.emit(
    "error",
    Object.assign(new Error("broken pipe"), { code: "EPIPE" }),
  );
  assert.equal(session.send("must not be queued"), false);
  const receipt = {
    type: "system",
    subtype: "input_accepted",
    client_message_id: "in-flight",
  };
  child.stdout.emit("data", Buffer.from(JSON.stringify(receipt)));
  child.emit("close", 1, null);
  assert.deepEqual(writes, [input]);
  assert.match(events[0].error, /Input delivery failed/);
  assert.equal(events[0].code, "EPIPE");
  assert.deepEqual(events[1], receipt);
});

test("agent spawn errors preserve only bounded machine codes", () => {
  for (const code of [
    "ENOENT",
    "EACCES",
    "ENOENT\n",
    "private-request-body",
    "X".repeat(121),
  ]) {
    const child = fakeChild();
    const events = [];
    new AgentChatSession({
      deps: { spawn: () => child },
      onEvent: (event) => events.push(event),
    }).start();
    child.emit(
      "error",
      Object.assign(new Error("could not start cc"), { code }),
    );
    assert.equal(
      events[0].code,
      ["ENOENT", "EACCES"].includes(code) ? code : undefined,
    );
    assert.equal(events[0].error, "could not start cc");
    child.emit("close", 1, null);
  }
});

test("a delayed Windows tree stop can confirm termination after the caller's deadline", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const child = fakeChild();
  child.pid = 42;
  const killer = new EventEmitter();
  const stops = [];
  const session = new AgentChatSession({
    stopTimeoutMs: 10,
    deps: {
      platform: "win32",
      spawn: (command, args) => {
        if (command !== "taskkill") return child;
        stops.push(args);
        return killer;
      },
    },
  }).start();

  const wait = session.stopAndWait();
  const expired = assert.rejects(wait, /termination was not confirmed/);
  t.mock.timers.tick(10);
  await expired;
  assert.equal(session.send("old process"), false);

  const retry = session.stopAndWait();
  let confirmed = false;
  retry.then(() => {
    confirmed = true;
  });
  child.emit("exit", 1, null);
  await Promise.resolve();
  assert.equal(confirmed, false);
  killer.emit("close", 0);
  await retry;
  assert.deepEqual(stops, [["/pid", "42", "/T", "/F"]]);

  child.emit("close", 1, null);
  await session.stopAndWait();
});

test("agent session refuses input after stdin.end before the process closes", () => {
  const child = fakeChild();
  const writes = [];
  child.stdin = new Writable({
    write(frame, _encoding, callback) {
      writes.push(String(frame));
      callback();
    },
  });
  // Keep the pre-fix WRITE_AFTER_END event from escaping the test process.
  child.stdin.on("error", () => {});
  const session = new AgentChatSession({
    deps: { spawn: () => child },
  }).start();
  session.end();
  assert.equal(session.send("too late"), false);
  assert.deepEqual(writes, []);
});

test("agent session refuses input after signal exit before stdio closes", () => {
  const child = fakeChild();
  const writes = [];
  child.stdin.write = (frame) => {
    writes.push(frame);
    return true;
  };
  const session = new AgentChatSession({
    deps: { spawn: () => child },
  }).start();
  child.signalCode = "SIGTERM";
  child.emit("exit", null, "SIGTERM");
  assert.equal(session.running, false);
  assert.equal(session.send("too late"), false);
  assert.deepEqual(writes, []);
});

test("task identity survives the CLI boundary and interruption", () => {
  const child = fakeChild();
  const states = [],
    records = [];
  let env;
  new AgentChatSession({
    taskId: "tab-1",
    deps: {
      spawn: (_c, _a, o) => {
        env = o.env;
        return child;
      },
    },
    onTaskEvent: (e) => states.push(e.state),
    onProtocolRecord: (r) => records.push(r),
  }).start();
  for (const evt of [
    { type: "system", subtype: "init" },
    { type: "assistant" },
    { type: "result", subtype: "interrupted" },
  ])
    child.stdout.emit("data", Buffer.from(JSON.stringify(evt) + "\n"));
  assert.equal(env.CC_AGENT_TASK_ID, "tab-1");
  assert.deepEqual(states, ["planning", "planning", "cancelled"]);
  assert.deepEqual(
    records.map((r) => r.taskId),
    ["tab-1", "tab-1", "tab-1"],
  );
});

test("uncertain tool results retain the stream identity and stay unknown", () => {
  const { mapAgentEvent, createTurnState } = require("../src/chat/chat-events");
  const wire = {
    type: "tool_result",
    tool: "write_file",
    event_id: "evt-77",
    seq: 77,
    is_error: false,
    result: { status: "unknown" },
  };
  const ui = mapAgentEvent(wire, createTurnState());
  assert.equal(ui.outcomeUnknown, true);
  assert.equal(ui.sequence, 77);
  assert.equal(ui.eventId, "evt-77");
});
