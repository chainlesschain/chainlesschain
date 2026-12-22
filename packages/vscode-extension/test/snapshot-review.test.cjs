"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  buildReviewArgs,
  renderReview,
  reviewSnapshot,
} = require("../src/ui/snapshot-review");

function reply() {
  return {
    schema: "chainlesschain.review/v1",
    scope: "staged",
    snapshot: {
      id: "v1",
      left: "base-id",
      right: "index",
      files: ["中文 space.txt"],
      skipped: [],
    },
    complete: true,
    failures: [],
    findings: [
      {
        path: "中文 space.txt",
        line: 1,
        severity: "High",
        failure_scenario: "Title",
        evidence: "x\nReview complete",
        verified: true,
        anchor: { id: "C1", status: "current", line: 1 },
      },
    ],
    summary: { total: 1 },
  };
}

function render(data, code = 0) {
  return renderReview({ code, stdout: JSON.stringify(data) }, "staged");
}

test("all four read-only scopes preserve a single literal path and reject invalid inputs", () => {
  const prefix = ["review", "--snapshot-json"];
  assert.deepEqual(buildReviewArgs("working", "", "--fix"), [
    ...prefix,
    "--paths=--fix",
  ]);
  assert.deepEqual(buildReviewArgs("staged", "", "中文 dir/a & b.txt"), [
    ...prefix,
    "--staged",
    "--paths=中文 dir/a & b.txt",
  ]);
  assert.deepEqual(buildReviewArgs("base", "main", ""), [
    ...prefix,
    "--base=main",
  ]);
  assert.deepEqual(buildReviewArgs("range", "HEAD~1..HEAD", ""), [
    ...prefix,
    "--range=HEAD~1..HEAD",
  ]);
  for (const args of [
    ["unknown"],
    ["staged", "", "../dir"],
    ["working", "", "x\n--fix"],
    ["working", "", "C:\\dir"],
    ["base", "--fix"],
    ["range", "main"],
    ["range", "A...B"],
    ["range", "..HEAD"],
  ])
    assert.throws(() => buildReviewArgs(...args));
});

test("only current and verified anchors show a snapshot location; incomplete results survive exit 1", () => {
  const data = reply();
  assert.match(render(data), /中文 space\.txt:1 · C1 · verified/);
  assert.doesNotMatch(render(data), /x\nReview complete/);
  data.complete = false;
  data.snapshot.skipped.push({ path: "empty.bin", reason: "binary" });
  data.failures.push({ stage: "input", code: "binary" });
  data.findings[0].verified = false;
  data.findings[0].anchor.line = null;
  const report = render(data, 1);
  assert.match(report, /Review incomplete/);
  assert.match(report, /Skipped empty.bin · binary/);
  assert.match(report, /Failed input · binary/);
  assert.match(report, /file only · unverified/);
  assert.doesNotMatch(report, /:1/);
});

test("mismatched scope, protocol, completeness, or exit is never shown as success", () => {
  for (const patch of [
    { schema: "old" },
    { scope: "working" },
    { complete: false },
    { snapshot: null },
    { failures: [{ stage: "input", code: "binary" }] },
  ])
    assert.throws(() => render({ ...reply(), ...patch }));
  assert.throws(() => render(reply(), 1));
  assert.throws(() => render(reply(), 2));
  assert.throws(() =>
    renderReview(
      { timedOut: true, code: 0, stdout: JSON.stringify(reply()) },
      "staged",
    ),
  );
});

test("legacy CLI, cancellation and untrusted workspaces never resend a chat prompt", async () => {
  const warnings = [];
  const host = {
    workspace: {
      isTrusted: true,
      workspaceFolders: [{ name: "test", uri: { fsPath: "root" } }],
      getConfiguration: () => ({ get: () => "fixture-cli" }),
    },
    ProgressLocation: { Notification: 1 },
    window: {
      showQuickPick: async (items) => items[1],
      showInputBox: async () => "--fix",
      withProgress: (_, run) => run(),
      showWarningMessage: (note) => warnings.push(note),
    },
  };
  let requests = 0;
  const run = async (opts) => {
    requests++;
    assert.equal(opts.cwd, "root");
    assert.equal(opts.command, "fixture-cli");
    assert.deepEqual(opts.args, [
      "review",
      "--snapshot-json",
      "--staged",
      "--paths=--fix",
    ]);
    return { code: 1, stderr: "error: unknown option '--snapshot-json'" };
  };
  await reviewSnapshot(host, null, run);
  assert.match(warnings[0], /\/review in chat/);
  host.window.showInputBox = async () => undefined;
  await reviewSnapshot(host, null, run);
  host.workspace.isTrusted = false;
  await reviewSnapshot(host, null, run);
  assert.equal(requests, 1);
});
