"use strict";

const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const test = require("node:test");

const { IdeAppServerPilot } = require("../src/app-server-pilot.js");

class FakeClient extends EventEmitter {
  static options = null;

  constructor(options) {
    super();
    FakeClient.options = options;
    this.status = {
      running: false,
      initialized: false,
      pendingRequestCount: 0,
    };
  }

  async start() {
    this.status.running = true;
    this.status.initialized = true;
    return { protocolVersion: 1 };
  }

  async close() {
    this.status.running = false;
  }

  async threadStart(params) {
    return { thread: { id: params.threadId || "thread-1" } };
  }

  async threadList(params) {
    return { threads: [], params };
  }

  async turnStart(params) {
    return { turn: { id: "turn-1", threadId: params.threadId } };
  }

  async turnSteer(params) {
    return { params, status: "queued" };
  }

  async turnInterrupt(params) {
    return { interrupted: params.turnId };
  }

  async contextPlan(params) {
    return { schema: "chainlesschain.context-plan/v1", ...params };
  }

  async contextCompact(params) {
    return { status: "committed", ...params };
  }

  async memoryRecall(params) {
    return { results: [], ...params };
  }

  async memoryPropose(params) {
    return { operation: "propose", ...params };
  }

  async memoryDecide(params) {
    return { operation: "decide", ...params };
  }

  async memoryDelete(params) {
    return { status: "purged", ...params };
  }

  async memoryReconcile(params) {
    return { status: "purged", ...params };
  }

  async evolutionWorkbenchList(params) {
    return { operation: "workbench-list", ...params };
  }

  async evolutionWorkbenchCompare(params) {
    return { operation: "workbench-compare", ...params };
  }

  async evolutionWorkbenchReview(params) {
    return { operation: "workbench-review", ...params };
  }

  async evolutionWorkbenchRollback(params) {
    return { operation: "workbench-rollback", ...params };
  }
}

test("pilot stops old native callbacks and ignores old-client confirmation after replacement", async () => {
  let release, signal;
  const pilot = new IdeAppServerPilot({
    ClientClass: FakeClient,
    answerQuestion: (_question, context) => {
      signal = context.signal;
      return new Promise((resolve) => {
        release = resolve;
      });
    },
  });
  await pilot.start();
  const prior = pilot.client;
  const question = {
    id: "q",
    threadId: "thread",
    turnId: "turn",
    binding: {
      sessionId: "thread",
      turnId: "turn",
      toolUseId: "tool",
      sequence: 1,
    },
  };
  const response = FakeClient.options.onServerRequest({
    method: "question/answer",
    params: { request: question },
  });
  await Promise.resolve();
  question.binding.turnId = "mutated";
  await pilot.close();
  assert.equal(signal.aborted, true);
  await pilot.start();
  release("late");
  assert.deepEqual(await response, {
    questionId: "q",
    binding: {
      sessionId: "thread",
      turnId: "turn",
      toolUseId: "tool",
      sequence: 1,
    },
    answer: null,
  });
  prior.emit("notification", {
    method: "question/resolved",
    params: {
      threadId: "thread",
      turnId: "turn",
      questionId: "q",
      via: "user-answer",
    },
  });
  assert.equal(pilot.status.questions[0].state, "unknown");
  await pilot.close();
});

test("ready after transport restart grants a fresh native request generation", async () => {
  let calls = 0;
  const pilot = new IdeAppServerPilot({
    ClientClass: FakeClient,
    answerQuestion: async () => {
      calls++;
      return "blue";
    },
  });
  await pilot.start();
  const rpc = {
    method: "question/answer",
    params: {
      request: {
        id: "q",
        threadId: "thread",
        turnId: "turn",
        question: "Color?",
      },
    },
  };
  assert.equal((await FakeClient.options.onServerRequest(rpc)).answer, "blue");
  pilot.client.emit("exit", 1);
  pilot.client.emit("ready", {});
  assert.equal((await FakeClient.options.onServerRequest(rpc)).answer, "blue");
  assert.equal(calls, 2);
  await pilot.close();
});

test("VS Code pilot uses the shared fixed-capability client lazily", async () => {
  const reviewApproval = async () => ({ kind: "acceptOnce" });
  const answerQuestion = async () => "blue";
  const pilot = new IdeAppServerPilot({
    ClientClass: FakeClient,
    getCliPath: () => "C:/bin/cc.cmd",
    getCwd: () => "C:/workspace",
    env: { CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default" },
    storageBackend: "sqlite",
    statePath: "C:/state/rollouts.sqlite",
    reviewApproval,
    answerQuestion,
  });

  assert.equal(pilot.status.running, false);
  assert.deepEqual(await pilot.start(), { protocolVersion: 1 });
  assert.equal(FakeClient.options.cliPath, "C:/bin/cc.cmd");
  assert.equal(FakeClient.options.cwd, "C:/workspace");
  assert.equal(FakeClient.options.maxPendingRequests, 128);
  assert.equal(FakeClient.options.storageBackend, "sqlite");
  assert.equal(FakeClient.options.statePath, "C:/state/rollouts.sqlite");
  assert.deepEqual(FakeClient.options.env, {
    CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
  });
  assert.equal("request" in pilot, false);
  assert.equal(typeof FakeClient.options.onServerRequest, "function");
  assert.deepEqual(
    await FakeClient.options.onServerRequest({
      method: "approval/decide",
      params: { request: { id: "approval-1" } },
    }),
    { kind: "acceptOnce" },
  );
  const binding = {
    sessionId: "thread-1",
    turnId: "turn-1",
    toolUseId: "tool-1",
    sequence: 1,
  };
  assert.deepEqual(
    await FakeClient.options.onServerRequest({
      method: "question/answer",
      params: { request: { id: "q-1", binding, question: "Color?" } },
    }),
    { questionId: "q-1", binding, answer: "blue" },
  );

  assert.deepEqual(await pilot.threadStart({ title: "Pilot" }), {
    thread: { id: "thread-1" },
  });
  assert.deepEqual(
    await pilot.turnStart({ threadId: "thread-1", input: "hello" }),
    { turn: { id: "turn-1", threadId: "thread-1" } },
  );
  assert.equal(pilot.status.lastThreadId, "thread-1");
  assert.equal(pilot.status.lastTurnId, "turn-1");
  const steering = {
    threadId: "thread-1",
    turnId: "turn-1",
    input: "Inspect only",
  };
  assert.deepEqual(await pilot.turnSteer(steering), {
    params: steering,
    status: "queued",
  });
  assert.equal(
    (await pilot.contextPlan({ memoryRevision: 2 })).memoryRevision,
    2,
  );
  assert.deepEqual(await pilot.evolutionWorkbenchList({ status: "pending" }), {
    operation: "workbench-list",
    status: "pending",
  });
  assert.deepEqual(
    await pilot.evolutionWorkbenchRollback({
      fromPacketDigest: "from",
      toPacketDigest: "to",
      reason: "regression",
    }),
    {
      operation: "workbench-rollback",
      fromPacketDigest: "from",
      toPacketDigest: "to",
      reason: "regression",
    },
  );
  assert.equal(
    (await pilot.contextCompact({ operationId: "compact-1" })).status,
    "committed",
  );
  assert.deepEqual((await pilot.memoryRecall({ query: "fact" })).results, []);
  assert.equal(
    (await pilot.memoryPropose({ content: "fact" })).operation,
    "propose",
  );
  assert.equal(
    (await pilot.memoryDecide({ memoryId: "memory-1" })).operation,
    "decide",
  );
  assert.equal(
    (await pilot.memoryDelete({ memoryId: "memory-1" })).status,
    "purged",
  );
  assert.equal(
    (await pilot.memoryReconcile({ operationId: "delete-1" })).status,
    "purged",
  );
});

test("VS Code pilot fails closed when no reviewed request handler exists", async () => {
  const pilot = new IdeAppServerPilot({ ClientClass: FakeClient });
  await pilot.start();
  assert.deepEqual(
    await FakeClient.options.onServerRequest({
      method: "question/answer",
      params: {
        request: { id: "q-1", binding: { sessionId: "s", sequence: 1 } },
      },
    }),
    {
      questionId: "q-1",
      binding: { sessionId: "s", sequence: 1 },
      answer: null,
    },
  );
  assert.deepEqual(
    await FakeClient.options.onServerRequest({
      method: "approval/decide",
      params: { request: { id: "approval-1" } },
    }),
    {
      kind: "decline",
      reason: "VS Code App Server approval UI is unavailable",
    },
  );
  assert.deepEqual(
    await FakeClient.options.onServerRequest({
      method: "humanTask/decide",
      params: {},
    }),
    {
      kind: "decline",
      reason: "VS Code App Server pilot has no handler for this request",
    },
  );
});

test("VS Code correction metadata evicts an old body and recalled snapshot", () => {
  const client = new FakeClient({});
  const pilot = new IdeAppServerPilot({ client });
  client.emit("notification", {
    method: "memory/event",
    params: {
      type: "memory.activated",
      memory_id: "memory-1",
      record: { memoryId: "memory-1", content: "obsolete" },
    },
  });
  client.emit("notification", {
    method: "memory/event",
    params: { type: "memory.recalled", result: { results: ["obsolete"] } },
  });
  client.emit("notification", {
    method: "memory/event",
    params: {
      type: "memory.corrected",
      memory_id: "memory-1",
      revision: 2,
    },
  });
  assert.deepEqual(pilot.status.contextMemory.memories, []);
  assert.equal(pilot.status.contextMemory.lastRecall, null);
});

test("VS Code pilot forwards canonical events and contains host errors", () => {
  const client = new FakeClient({});
  const pilot = new IdeAppServerPilot({ client });
  let notification = null;
  pilot.on("notification", (value) => {
    notification = value;
  });

  client.emit("notification", { method: "turn/completed" });
  assert.deepEqual(notification, { method: "turn/completed" });
  assert.doesNotThrow(() => client.emit("error", new Error("broken pipe")));

  const digest = `sha256:${"a".repeat(64)}`;
  client.emit("notification", {
    method: "context/event",
    params: {
      type: "context.plan.created",
      plan: { memoryRevision: 4, digest },
    },
  });
  client.emit("notification", {
    method: "memory/event",
    params: {
      type: "memory.activated",
      memory_id: "memory-1",
      record: { memoryId: "memory-1", digest },
    },
  });
  assert.equal(pilot.status.contextMemory.memoryRevision, 4);
  assert.equal(pilot.status.contextMemory.memories[0].memoryId, "memory-1");
  client.emit("notification", {
    method: "memory/event",
    params: { type: "memory.purged", memory_id: "memory-1" },
  });
  assert.equal(pilot.status.contextMemory.memories.length, 0);
});
