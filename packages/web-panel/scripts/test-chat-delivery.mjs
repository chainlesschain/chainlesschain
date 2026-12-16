// Run in packages/web-panel after npm run build:no-sync. Requires the repository
// Playwright installation, Chromium and the CLI workspace dependencies.
import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright";
import { preview } from "vite";
import { WebSocketServer } from "ws";
import { WebSocketInteractionAdapter } from "../../cli/src/lib/interaction-adapter.js";
import { buildWsApprovalConfirmer } from "../../cli/src/gateways/ws/ws-approval-gate.js";
import { handleSessionAnswer } from "../../cli/src/gateways/ws/session-protocol.js";

const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
await once(server, "listening");
const history = [];
const answers = [];
const sessions = [
  { id: "s", title: "Session A", type: "agent" },
  { id: "t", title: "Session B", type: "chat" },
];
let current,
  adapter,
  lastAcceptedRequestId,
  rejectResume = false,
  lookups = 0;
server.on("connection", (socket) => {
  current = socket;
  adapter = new WebSocketInteractionAdapter(socket, "s");
  socket.on("message", (data) => {
    const frame = JSON.parse(data);
    const { id, sessionId } = frame;
    const reply = (type, payload) =>
      socket.send(JSON.stringify({ type, requestId: id, sessionId, payload }));
    if (frame.type === "session-list")
      return reply("session.list", { sessions });
    if (frame.type === "session-resume") {
      lookups++;
      if (rejectResume)
        return reply("error", {
          code: "SESSION_RESUME_FAILED",
          message: "not bound",
        });
      return reply("session.resumed", {
        history: sessionId === "s" ? history : [],
        record: sessions.find((s) => s.id === sessionId),
        stateSnapshot: { lastAcceptedRequestId, run: { status: "idle" } },
      });
    }
    if (frame.type === "session-message") {
      history.push({ role: "user", content: frame.content });
      lastAcceptedRequestId = id;
      return;
    }
    if (frame.type === "session-answer") {
      answers.push(frame);
      return handleSessionAnswer(
        {
          sessionManager: {
            getSession: (key) =>
              key === "s" ? { interaction: adapter } : null,
          },
          _send: (peer, event) => peer.send(JSON.stringify(event)),
        },
        id,
        socket,
        frame,
      );
    }
    reply("result", { success: true });
  });
});

let app, browser, page;
try {
  app = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage({ locale: "en-US" });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((port) => {
    globalThis.__CC_CONFIG_PLACEHOLDER__ = { wsPort: port };
  }, server.address().port);
  await page.goto(app.resolvedUrls.local[0] + "#/chat");
  const composer = page.locator("textarea:visible").first();
  await page.getByText("Session A", { exact: true }).click();
  await composer.fill("draft A");
  await page.getByText("Session B", { exact: true }).click();
  await composer.fill("draft B");
  await page.getByText("Session A", { exact: true }).click();
  assert.equal(await composer.inputValue(), "draft A");

  // Cut the real socket before a send. No draft should be lost or auto-sent.
  await page.context().setOffline(true);
  current.terminate();
  await page.locator(".ant-badge-status-default").first().waitFor();
  await composer.press("Enter");
  await page.locator('[data-delivery="unsent"]').waitFor();
  assert.equal(await composer.inputValue(), "draft A");
  assert.equal(history.length, 0);
  const prior = lookups;
  await page.context().setOffline(false);
  await waitUntil(() => lookups > prior);
  assert.equal(history.length, 0);
  await composer.press("Enter");
  await page.locator('[data-delivery="pending"]').waitFor();
  await waitUntil(() => history.length === 1);
  await composer.fill("newer draft");
  current.terminate();
  await page.locator('[data-delivery="unknown"]').waitFor();
  await page
    .locator('[data-delivery="unknown"]')
    .waitFor({ state: "detached" });
  assert.equal(await composer.inputValue(), "newer draft");
  assert.deepEqual(
    history.map((item) => item.content),
    ["draft A"],
  );

  // Use the real approval adapter, settlement and response. No tool is run.
  current.send(
    JSON.stringify({
      type: "question",
      sessionId: "s",
      requestId: "bad",
      question: "Incomplete approval",
      binding: "ab_" + "a".repeat(32),
      approval: { tool: "read_file", requestedPermissions: [null] },
    }),
  );
  await page.getByText("Approval details are incomplete.").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Allow once" }).isDisabled(),
    true,
  );
  await page
    .getByRole("button", { name: "Reviewed, dismiss question" })
    .click();
  assert.equal(answers.length, 0);

  const ask = buildWsApprovalConfirmer({
    interaction: adapter,
    sessionId: "s",
  });
  for (const [label, expected] of [
    ["Allow once", true],
    ["Decline", false],
  ]) {
    const result = ask({ tool: "read_file", args: { path: "demo.txt" } });
    await page
      .getByText(/demo\.txt/)
      .first()
      .waitFor();
    await page.getByRole("button", { name: label }).click();
    await page
      .locator(expected ? '[data-answer="approved"]' : '[data-answer="denied"]')
      .waitFor();
    assert.equal(await result, expected);
  }
  assert.deepEqual(
    answers.map((answer) => answer.answer.kind),
    ["acceptOnce", "decline"],
  );
  assert.ok(
    answers.every(
      (frame) =>
        frame.id !== frame.requestId && typeof frame.binding === "string",
    ),
  );

  // The actual CLI adapter assigns distinct envelope and request IDs.
  await composer.press("Enter");
  await waitUntil(() => history.length === 2);
  const old = lastAcceptedRequestId;
  adapter.emit("response-token", { requestId: old, token: "OLD-" });
  adapter.emit("error", {
    requestId: old,
    code: "CHAT_ERROR",
    message: "interrupted stream",
  });
  await page
    .locator(".system-banner")
    .filter({ hasText: "interrupted stream" })
    .waitFor();
  await page.getByText("Interrupted", { exact: true }).waitFor();
  await composer.fill("one more message");
  await composer.press("Enter");
  await waitUntil(() => history.length === 3);
  adapter.emit("response-token", {
    requestId: lastAcceptedRequestId,
    token: "NEW",
  });
  adapter.emit("response-complete", { requestId: old, content: "late result" });
  await page
    .locator(".bubble.streaming")
    .filter({ hasText: /^\s*NEW\s*$/ })
    .waitFor();
  adapter.emit("response-complete", {
    requestId: lastAcceptedRequestId,
    content: "NEW",
  });
  await page.locator(".bubble.streaming").waitFor({ state: "detached" });
  assert.equal(await page.getByText("late result").count(), 0);
  rejectResume = true;
  current.terminate();
  const unavailable = page.locator('[data-session="unavailable"]');
  await unavailable.waitFor();
  await composer.fill("do not send while detached");
  await composer.press("Enter");
  rejectResume = false;
  await page.getByRole("button", { name: "Refresh session" }).click();
  await unavailable.waitFor({ state: "detached" });
  assert.equal(await composer.inputValue(), "do not send while detached");
  assert.deepEqual(
    history.map((item) => item.content),
    ["draft A", "newer draft", "one more message"],
  );
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      chromium: browser.version(),
      submissions: history.length,
      replays:
        history.length - new Set(history.map((item) => item.content)).size,
      lookups,
      answers: answers.length,
    }),
  );
} catch (error) {
  if (page) console.error((await page.locator("body").innerText()).slice(-650));
  throw error;
} finally {
  adapter?.rejectAllPending();
  await browser?.close();
  await app?.close();
  for (const client of server.clients) client.terminate();
  server.close();
}

async function waitUntil(predicate) {
  const deadline = Date.now() + 12000;
  while (!predicate()) {
    if (Date.now() > deadline)
      throw new Error("Timed out waiting for a WebSocket frame");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
