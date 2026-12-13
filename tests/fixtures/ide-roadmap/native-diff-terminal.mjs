import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { basename, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import {
  CLI_BIN,
  testHome,
} from "../../../packages/cli/__tests__/e2e/_helpers/cli-e2e.js";

const [workspaceArg, home, port, fileName] = process.argv.slice(2);
const workspace = resolve(workspaceArg);
assert.match(port, /^\d{1,5}$/u);
assert.equal(fileName, basename(fileName));
const file = join(workspace, fileName);
const originalText = readFileSync(file, "utf8");
const lock = JSON.parse(
  readFileSync(join(home, ".chainlesschain", "ide", `${port}.json`), "utf8"),
);
assert.equal(String(lock.port), port);
const url = new URL(lock.url);
assert.equal(url.origin, `http://127.0.0.1:${port}`);
assert.equal(url.pathname, "/mcp");

async function readJson(incoming) {
  const chunks = [];
  for await (const chunk of incoming) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return server.address().port;
}

function close(server) {
  server.closeAllConnections();
  return new Promise((resolve) => server.close(resolve));
}

async function waitFor(label, inspect) {
  const end = Date.now() + 45_000;
  while (Date.now() < end) {
    const result = inspect();
    if (result) return result;
    await delay(40);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const fixture = testHome("native-diff-terminal");
const commands = createInterface({ input: process.stdin });
const input = commands[Symbol.asyncIterator]();
const emit = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
let toolResult;
let providerRequests = 0;
const provider = createServer(async (incoming, response) => {
  if (incoming.method !== "POST" || incoming.url !== "/api/chat") {
    response.writeHead(404).end();
    return;
  }
  const body = await readJson(incoming);
  providerRequests++;
  toolResult = body.messages.findLast(({ role }) => role === "tool");
  const message = toolResult
    ? { role: "assistant", content: "Reviewed terminal result" }
    : {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            function: {
              name: "write_file",
              arguments: { path: file, content: "obsolete agent proposal" },
            },
          },
        ],
      };
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(JSON.stringify({ message, done: true }));
});

let review;
const relay = createServer(async (incoming, response) => {
  if (incoming.method !== "POST" || incoming.url !== "/mcp") {
    response.writeHead(405).end();
    return;
  }
  const payload = await readJson(incoming);
  const body = JSON.stringify(payload);
  const headers = {
    ...incoming.headers,
    host: url.host,
    "content-length": Buffer.byteLength(body),
  };
  const upstream = request(url, { method: "POST", headers }, (result) => {
    if (response.destroyed) result.resume();
    else {
      response.writeHead(result.statusCode, result.headers);
      result.pipe(response);
    }
  });
  upstream.on("error", () => {
    if (!response.destroyed) response.destroy();
  });
  response.once("close", () => {
    if (!response.writableEnded) upstream.destroy();
  });
  if (payload.method === "tools/call" && payload.params?.name === "openDiff") {
    review = { args: payload.params.arguments, response };
  }
  upstream.end(body);
});

let child;
let finished;
let output = "";
let controlClosed = false;
commands.once("close", () => {
  controlClosed = true;
  if (child?.exitCode === null) child.kill();
});
try {
  const providerPort = await listen(provider);
  const relayPort = await listen(relay);
  const lockDirectory = join(fixture.userHome, ".chainlesschain", "ide");
  mkdirSync(lockDirectory, { recursive: true });
  writeFileSync(
    join(lockDirectory, `${relayPort}.json`),
    JSON.stringify({
      ...lock,
      pid: process.pid,
      port: relayPort,
      url: `http://127.0.0.1:${relayPort}/mcp`,
      workspaceFolders: [workspace],
    }),
    { mode: 0o600 },
  );
  const settings = join(fixture.home, "review-settings.json");
  writeFileSync(settings, JSON.stringify({ permissions: { ask: ["Write"] } }));
  const terminal =
    "Object.defineProperty(process.stdin,'isTTY',{value:true});process.stdin.setRawMode=()=>{};";
  assert.equal(controlClosed, false, "IDE test driver closed before launch");
  child = spawn(
    process.execPath,
    [
      "--import",
      `data:text/javascript,${encodeURIComponent(terminal)}`,
      CLI_BIN,
      "agent",
      "--ide",
      "--no-mcp",
      "--no-pdh",
      "--no-jetbrains",
      "--no-checkpoint",
      "--no-recall-memory",
      "--no-stream",
      "--sandbox-mode",
      "off",
      "--provider",
      "ollama",
      "--model",
      "fixture",
      "--base-url",
      `http://127.0.0.1:${providerPort}`,
      "--settings",
      settings,
      "--session",
      "native-diff-terminal",
    ],
    {
      cwd: workspace,
      env: fixture.env({
        CHAINLESSCHAIN_IDE_PORT: String(relayPort),
        NO_COLOR: "1",
      }),
      windowsHide: true,
    },
  );
  finished = new Promise((resolve) => {
    child.once("error", resolve);
    child.once("close", resolve);
  });
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8").on("data", (text) => {
      output = (output + text).slice(-32_000);
    });
  }
  child.stdin.on("error", () => {});
  const waitForOutput = (text) =>
    waitFor(text, () => {
      assert.equal(child.exitCode, null, `CLI exited before ${text}`);
      return output.includes(text);
    });
  await waitForOutput("> ");
  child.stdin.write("Modify the fixture file\n");
  await waitFor("IDE diff request", () => review);
  assert.equal(review.args.originalText, originalText);
  assert.equal(review.args.reviewContext.sessionId, "native-diff-terminal");
  assert.ok(review.args.reviewContext.turnId);
  assert.ok(review.args.reviewContext.toolUseId);
  emit({ stage: "preview-dispatched" });

  assert.equal((await input.next()).value, "disconnect");
  assert.equal(readFileSync(file, "utf8"), originalText);
  review.response.destroy();
  await waitForOutput("Proceed? (y/N)");
  emit({ stage: "terminal-prompt" });

  assert.equal((await input.next()).value, "approve");
  const savedEdit = readFileSync(file, "utf8");
  assert.notEqual(savedEdit, originalText);
  child.stdin.write("y\n");
  await waitForOutput("Reviewed terminal result");
  assert.equal(JSON.parse(toolResult.content).code, "CC_IDE_DIFF_STALE");
  assert.equal(providerRequests, 2);
  assert.equal(readFileSync(file, "utf8"), savedEdit);
  child.stdin.write("/exit\n");
  assert.equal(
    await Promise.race([finished, delay(10_000, null, { ref: false })]),
    0,
  );
  emit({ stage: "stale-terminal-approval", savedEditPreserved: true });
} catch (error) {
  console.error(error);
  console.error({
    providerRequests,
    cliExitCode: child?.exitCode,
    previewDispatched: Boolean(review),
  });
  process.exitCode = 1;
} finally {
  commands.close();
  if (child && child.exitCode === null) child.kill();
  await finished;
  await Promise.all([close(relay), close(provider)]);
  fixture.cleanup();
}
