"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const { setTimeout: delay } = require("node:timers/promises");
const vscode = require("vscode");

async function waitFor(label, inspect) {
  const deadline = Date.now() + 45_000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const result = await inspect();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${label}`, { cause: lastError });
}

exports.run = async function run() {
  const token = process.env.CHAINLESSCHAIN_HOST_DOM_TOKEN;
  const traceFile = process.env.CC_UI_FIXTURE_TRACE;
  const extensionsDirectory = process.env.CHAINLESSCHAIN_SMOKE_EXTENSIONS_DIR;
  assert.match(token, /^[a-f0-9]{64}$/u);
  assert.ok(traceFile && extensionsDirectory);

  const extension = vscode.extensions.getExtension(
    "chainlesschain.chainlesschain-ide",
  );
  assert.ok(extension, "Installed ChainlessChain VSIX is missing");
  const path = require("node:path");
  const installed = path.relative(extensionsDirectory, extension.extensionPath);
  assert.ok(
    installed && !installed.startsWith("..") && !path.isAbsolute(installed),
  );
  await extension.activate();
  await vscode.commands.executeCommand("chainlesschainIdeChat.focus");
  const relay = (request) =>
    vscode.commands.executeCommand(
      "chainlesschain.internal.hostDomCommand",
      token,
      request,
    );
  const snapshot = () => relay({ action: "snapshot" });
  const readInput = (type, text) =>
    waitFor(text || type, async () => {
      const data = await fs.readFile(traceFile, "utf8");
      return data
        .slice(0, data.lastIndexOf("\n") + 1)
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
        .find(
          (record) =>
            record.direction === "in" &&
            record.event.type === type &&
            (text === undefined || record.event.text === text),
        );
    });

  const ready = await waitFor("composer", async () => {
    const view = await snapshot();
    return view.sendEnabled && view;
  });
  assert.equal(ready.steerVisible, false);

  assert.equal(
    (await relay({ action: "send", text: "journey:stop steering" })).sent,
    true,
  );
  const first = await readInput("user", "journey:stop steering");
  await waitFor("active delivery controls", async () => {
    const view = await snapshot();
    return (
      view.steerVisible &&
      view.sendLabel === "Queue message" &&
      view.inputText === ""
    );
  });
  assert.equal(
    (await relay({ action: "send", text: "journey:steering-queue" })).sent,
    true,
  );
  const queued = await readInput("user", "journey:steering-queue");
  await waitFor(
    "queued draft settlement",
    async () => (await snapshot()).inputText === "",
  );
  assert.equal(
    (await relay({ action: "editDraft", text: "journey:steering-adjust" }))
      .edited,
    true,
  );
  assert.equal(
    (await relay({ action: "click", target: "steer" })).clicked,
    "steer",
  );
  const adjusted = await readInput("user", "journey:steering-adjust");
  await waitFor(
    "steering draft settlement",
    async () => (await snapshot()).inputText === "",
  );
  assert.equal(
    (await relay({ action: "click", target: "stop" })).clicked,
    "stop",
  );
  const stopped = await readInput("interrupt");

  assert.equal(queued.event.delivery, "queue");
  assert.equal(adjusted.event.delivery, "steer");
  for (const record of [queued, adjusted, stopped]) {
    assert.equal(record.sessionId, first.sessionId);
    assert.equal(record.processId, first.processId);
  }
  console.log(
    `Installed VS Code ${vscode.version} steering: queue, steer and stop verified`,
  );
};
