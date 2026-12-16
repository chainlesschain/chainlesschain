"use strict";

const assert = require("node:assert/strict");
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const vscode = require("vscode");
const { requestChatViewForDomJourney } = require("./view-control.cjs");
const { readProtocol, resultRow, terminalOutcome } = require("./verify01.cjs");

exports.run = async () => {
  const extension = vscode.extensions.getExtension(
    "chainlesschain.chainlesschain-ide",
  );
  assert.ok(extension);
  await extension.activate();
  await requestChatViewForDomJourney({ commands: vscode.commands });
  const relay = (request) =>
    vscode.commands.executeCommand(
      "chainlesschain.internal.hostDomCommand",
      process.env.CHAINLESSCHAIN_HOST_DOM_TOKEN,
      request,
    );
  const deadline = Date.now() + 125000;
  async function waitFor(label, predicate) {
    let last;
    while (Date.now() < deadline) {
      try {
        last = await relay({ action: "snapshot" });
      } catch {
        await delay(150);
        continue;
      }
      if (predicate(last)) return;
      await delay(150);
    }
    throw new Error(label + " timeout " + last?.text?.slice(-600));
  }
  await waitFor("composer", (view) => view.sendEnabled);
  await relay({ action: "setMode", mode: "acceptEdits" });
  await waitFor(
    "permission mode",
    (view) => view.sendEnabled && view.text.includes("auto-accept edits"),
  );
  const prompt = process.env.CC_FILE_PAGE_PROMPT;
  if (prompt.length <= 512) {
    assert.equal((await relay({ action: "send", text: prompt })).sent, true);
  } else {
    // The test relay caps short prompts at 512 characters. Use the same
    // real webview composer as the native VERIFY01 long-prompt journey.
    const { findChatWebview } = require("../cdp-journey.cjs");
    const { fillAndSubmit } = require("./verify01-composer.cjs");
    const { client } = await findChatWebview(
      Number(process.env.CC_FILE_PAGE_CDP_PORT),
      20000,
    );
    try {
      await fillAndSubmit(client, prompt, () => relay({ action: "snapshot" }));
    } finally {
      client.close();
    }
  }
  await waitFor(
    "visible reply",
    (view) =>
      view.displayedRows?.some((row) => row.source?.role === "error") ||
      view.savedRows?.some(
        (row) =>
          row.source?.role === "assistant" &&
          row.source.text &&
          !row.source.streaming,
      ),
  );
  const capture = await relay({ action: "captureStatus" });
  assert.deepEqual(capture.errors, []);
  assert.equal(capture.files.length, 1);
  const records = readProtocol(capture.files[0].file);
  const output = records
    .filter((r) => r.direction === "output")
    .map((r) => r.event);
  const init = output.find((e) => e.subtype === "init");
  assert.equal(init.provider, process.env.CC_FILE_PAGE_PROVIDER);
  assert.equal(init.model, "local-pages");
  assert.equal(init.permission_mode, "acceptEdits");
  assert.equal(init.session_persistence, true);
  const inputs = records.filter(
    (r) => r.direction === "input" && r.event?.type === "user",
  );
  assert.equal(inputs.length, 1);
  assert.equal(inputs[0].event.text, prompt);
  assert.ok(inputs[0].event.client_message_id);
  assert.deepEqual(
    output
      .filter((e) => e.subtype === "input_accepted")
      .map((e) => e.client_message_id),
    [inputs[0].event.client_message_id],
  );
  const compactions = output.filter(
    (e) => e.type === "compaction" && e.stats.strategy === "canonical",
  ).length;
  assert.ok(compactions >= 2);
  const outcome = terminalOutcome(records);
  assert.equal(outcome.status, "success", outcome.reason);
  const terminal = outcome.terminal.event.result;
  await waitFor("saved terminal reply", (view) =>
    resultRow(view, init.session_id, terminal),
  );
  writeFileSync(
    join(process.env.CHAINLESSCHAIN_VERIFY01_CAPTURE_DIR, "host.json"),
    JSON.stringify({
      vscode: vscode.version,
      extension: extension.packageJSON.version,
      compactions,
      terminal,
      sourceHost: true,
    }),
  );
};
