"use strict";

// Isolated extension development host with the fake-stream-json-agent CLI on PATH.
// Only the prompts and output capture are automated, not command execution.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");
const vscode = require("vscode");
const { reviewSnapshot } = require("../../../src/ui/snapshot-review");

exports.run = async () => {
  const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
  const traceFile = process.env.CC_UI_FIXTURE_TRACE;
  assert.ok(
    traceFile &&
      fs.existsSync(path.join(path.dirname(traceFile), "fake-cli-bin")),
  );
  const host = Object.create(vscode);
  const window = Object.create(vscode.window);
  const pick = (items) => items.find((item) => item.scope === "staged");
  let file;
  const warnings = [],
    reports = [],
    errors = [];
  Object.defineProperties(window, {
    showQuickPick: { value: async (items) => pick(items) },
    showInputBox: { value: async () => file },
    showWarningMessage: { value: async (message) => warnings.push(message) },
    showErrorMessage: { value: async (message) => errors.push(message) },
  });
  Object.defineProperty(host, "window", { value: window });
  const channel = vscode.window.createOutputChannel("Review test");
  try {
    for (file of ["src/中文 dir/a & b.txt", "--fix", "legacy"]) {
      await reviewSnapshot(host, {
        replace(text) {
          channel.replace(text);
          reports.push(text);
        },
        show() {
          channel.show(true);
        },
      });
    }
    assert.deepEqual(errors, []);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /\/review in chat/);
    assert.equal(reports.length, 2);
    for (const report of reports) {
      assert.match(report, /Review incomplete/);
      assert.match(report, /fixture-head → index/);
      assert.match(report, /Skipped binary.bin · binary/);
      assert.match(report, /:4 · fixture-comment · verified/);
    }
    const calls = fs
      .readFileSync(traceFile, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
      .filter((x) => x.command === "review");
    assert.deepEqual(
      calls.map((x) => x.argv),
      ["src/中文 dir/a & b.txt", "--fix", "legacy"].map((x) => [
        "review",
        "--snapshot-json",
        "--staged",
        "--paths=" + x,
      ]),
    );
    for (const call of calls)
      assert.equal(path.resolve(call.cwd), path.resolve(root));
    fs.writeFileSync(
      path.join(root, "snapshot-result.json"),
      JSON.stringify({ reports, warnings }),
      { flag: "wx" },
    );
  } finally {
    channel.dispose();
  }
};
