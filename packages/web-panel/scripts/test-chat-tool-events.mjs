// From packages/web-panel after npm run build:no-sync, or pass an isolated
// build directory to node scripts/test-chat-tool-events.mjs.
import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright";
import { preview } from "vite";
import { WebSocketServer } from "ws";
import {
  parallelToolEvents,
  replayOrders,
  replayToolEvents,
} from "../__tests__/fixtures/parallel-tool-events.mjs";
import { WebSocketInteractionAdapter } from "../../cli/src/lib/interaction-adapter.js";

const host = "127.0.0.1";
const server = new WebSocketServer({ host, port: 0 });
await once(server, "listening");
const sessions = [
  "ordered",
  "reversed",
  "legacy",
  "reconnect",
  ...replayOrders,
].map((id) => ({
  id,
  title: "Test " + id,
  type: "agent",
}));
const requests = [];
let current,
  resumed = false,
  closedResumed = false;
server.on("connection", (socket) => {
  current = socket;
  socket.on("message", (data) => {
    const frame = JSON.parse(data);
    const { sessionId, id } = frame;
    const reply = (type, payload) =>
      socket.send(JSON.stringify({ type, requestId: id, sessionId, payload }));
    if (frame.type === "session-list")
      return reply("session.list", { sessions });
    if (frame.type === "session-resume") {
      const closed = requests.find(
        (r) => r.sessionId === sessionId && sessionId === replayOrders.at(-1),
      );
      if (closed) {
        closedResumed = true;
        return reply("session.resumed", {
          record: sessions.find((s) => s.id === sessionId),
          history: [
            { role: "user", content: closed.content },
            { role: "assistant", content: "finished" },
          ],
          stateSnapshot: {
            lastAcceptedRequestId: closed.id,
            run: { status: "completed", requestId: closed.id },
          },
        });
      }
      const active = requests.find(
        (r) => r.sessionId === sessionId && sessionId === "reconnect",
      );
      if (active) resumed = true;
      return reply("session.resumed", {
        record: sessions.find((s) => s.id === sessionId),
        history: active ? [{ role: "user", content: active.content }] : [],
        stateSnapshot: active
          ? {
              lastAcceptedRequestId: active.id,
              run: { status: "running", requestId: active.id },
            }
          : { run: { status: "idle" } },
      });
    }
    if (frame.type === "session-message") return requests.push(frame);
    reply("result", { success: true });
  });
});
const outDir = process.argv[2] || "dist";
let app, browser, page;
const errors = [];
async function waitFor(check) {
  const deadline = Date.now() + 12000;
  while (!check()) {
    if (Date.now() >= deadline)
      throw Error("Expected WebSocket frame not received");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
async function submit(sessionId) {
  await page.getByText("Test " + sessionId, { exact: true }).click();
  await page.waitForFunction((id) => {
    const chat = globalThis.document
      .querySelector("#app")
      .__vue_app__.config.globalProperties.$pinia._s.get("chat");
    return (
      chat.currentSessionId === id &&
      !chat.refreshing[id] &&
      !chat.getIsLoading(id)
    );
  }, sessionId);
  const composer = page.locator("textarea:visible").first();
  await composer.fill("Read files for " + sessionId);
  await composer.press("Enter");
  await waitFor(() => requests.at(-1)?.sessionId === sessionId);
  const requestId = requests.at(-1).id;
  const adapter = new WebSocketInteractionAdapter(current, sessionId);
  return (type, payload) => adapter.emit(type, { requestId, ...payload });
}
async function rows(sessionId) {
  return page.evaluate((id) => {
    const pinia =
      globalThis.document.querySelector("#app").__vue_app__.config
        .globalProperties.$pinia;
    return pinia._s
      .get("chat")
      .getMessages(id)
      .filter((row) => row.role === "tool")
      .map((row) => [row.input?.path ?? null, row.status, row.result ?? null]);
  }, sessionId);
}
try {
  const config = { build: { outDir, emptyOutDir: false }, logLevel: "error" };
  app = await preview({ ...config, preview: { host, port: 0 } });
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage({
    locale: "en-US",
    viewport: { width: 1400, height: 1200 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.text().startsWith("[Vue errorHandler]")) errors.push(m.text());
  });
  const origin = new URL(app.resolvedUrls.local[0]).origin;
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );
  await page.addInitScript((port) => {
    globalThis.__CC_CONFIG_PLACEHOLDER__ = {
      wsHost: "127.0.0.1",
      wsPort: port,
    };
  }, server.address().port);
  await page.goto(origin + "/#/chat");

  const expected = [
    ["a", "done", "A"],
    ["b", "done", "B"],
    ["c", "failed", null],
    ["d", "done", false],
    ["e", "done", 0],
    ["f", "failed", null],
    ["g", "failed", { error: "cancelled" }],
  ];
  for (const session of ["ordered", "reversed"]) {
    const emit = await submit(session);
    for (const { type, ...payload } of parallelToolEvents(
      session === "reversed",
    )) {
      emit(type, payload);
      emit(type, payload);
    }
    emit("response-complete", { content: "Finished " + session });
    await page.getByText("Finished " + session, { exact: true }).waitFor();
    assert.deepEqual(await rows(session), expected);
    const cards = page.locator(".tool-msg");
    assert.equal(await cards.count(), 7);
    assert.deepEqual(
      await cards.locator(".cb-action__detail").allTextContents(),
      ["A", "B", "Failed", "false", "0", "Failed", "Failed"],
    );
    for (const index of [0, 1, 2]) {
      const card = cards.nth(index);
      await card.locator(".cb-action").click();
      const args = JSON.parse(
        await card.locator(".tool-detail__pre--input").innerText(),
      );
      assert.equal(args.path, expected[index][0]);
      assert.equal(
        await card.locator(".tool-detail__result").innerText(),
        ["A", "B", "read failed"][index],
      );
      await card.locator(".cb-action").click();
    }
  }
  const legacy = await submit("legacy");
  for (const path of ["a", "b"])
    legacy("tool-executing", { tool: "read_file", args: { path } });
  for (const result of ["A", "B"])
    legacy("tool-result", { tool: "read_file", result });
  legacy("tool-executing", { tool: "search_files", args: { path: "c" } });
  legacy("tool-result", { tool: "search_files", result: "single" });
  legacy("response-complete", { content: "Finished legacy" });
  await page.getByText("Finished legacy", { exact: true }).waitFor();
  assert.deepEqual(await rows("legacy"), [
    ["a", "pending", null],
    ["b", "pending", null],
    [null, "pending", "A"],
    [null, "pending", "B"],
    ["c", "done", "single"],
  ]);
  assert.equal(await page.locator(".cb-action--pending").count(), 4);
  assert.equal(
    await page.getByText("Result unconfirmed", { exact: true }).count(),
    4,
  );
  assert.equal(
    await page.getByText("read_file · Unmatched", { exact: true }).count(),
    2,
  );
  for (const [i, reason] of [
    [0, "No matching tool result received."],
    [2, "No unique call for this result."],
  ]) {
    const card = page.locator(".tool-msg").nth(i);
    await card.locator(".cb-action").click();
    await card.getByText(reason, { exact: true }).waitFor();
    await card.locator(".cb-action").click();
  }

  const start = await submit("reconnect");
  const call = {
    tool: "read_file",
    turn_id: "t1",
    tool_use_id: "a",
    args: { path: "a" },
  };
  start("tool-executing", call);
  await page.locator(".cb-action--running").waitFor();
  current.terminate();
  await page.locator(".cb-action--interrupted").waitFor();
  await waitFor(() => resumed);
  await page.waitForFunction(() => {
    const chat = globalThis.document
      .querySelector("#app")
      .__vue_app__.config.globalProperties.$pinia._s.get("chat");
    return !chat.refreshing.reconnect && chat.getIsLoading("reconnect");
  });
  const adapter = new WebSocketInteractionAdapter(current, "reconnect");
  const requestId = requests.at(-1).id;
  adapter.emit("tool-executing", { requestId, ...call });
  adapter.emit("tool-result", { requestId, ...call, result: "resumed" });
  adapter.emit("response-complete", {
    requestId,
    content: "Finished reconnect",
  });
  await page.getByText("Finished reconnect", { exact: true }).waitFor();
  assert.deepEqual(await rows("reconnect"), [["a", "done", "resumed"]]);
  assert.equal(await page.locator(".cb-action--done").count(), 1);
  for (const order of replayOrders) {
    const emit = await submit(order);
    for (const { type, ...payload } of replayToolEvents(order))
      emit(type, payload);
    await page.getByText("finished", { exact: true }).waitFor();
    await page.locator(".cb-action--done").waitFor();
    assert.deepEqual(await rows(order), [["a", "done", "A"]]);
    assert.equal(await page.locator(".tool-msg").count(), 1);
  }
  current.terminate();
  await waitFor(() => closedResumed);
  await page.waitForFunction((id) => {
    const chat = globalThis.document
      .querySelector("#app")
      .__vue_app__.config.globalProperties.$pinia._s.get("chat");
    return !chat.refreshing[id] && !chat.getIsLoading(id);
  }, replayOrders.at(-1));
  assert.deepEqual(await rows(replayOrders.at(-1)), [["a", "done", "A"]]);
  assert.equal(requests.length, sessions.length);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      chromium: browser.version(),
      sessions: sessions.length,
      submissions: requests.length,
      perOrder: expected.length,
      legacyPending: 4,
      reconnected: resumed,
      closedResumed,
      replayOrders,
    }),
  );
} catch (error) {
  if (page) console.error((await page.locator("body").innerText()).slice(-800));
  throw error;
} finally {
  await browser?.close();
  await app?.close();
  for (const socket of server.clients) socket.terminate();
  server.close();
}
