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

test("shows only a bound snapshot line, never a stale or mismatched line", () => {
  const data = reply();
  const { anchor, path } = data.findings[0];
  Object.assign(anchor, {
    file: path,
    baseHash: "a".repeat(64),
    anchorLine: "const x=1;\nprivate",
  });
  assert.match(render(data), /Snapshot line 1 \| const x=1; private/);
  anchor.file = "other";
  assert.doesNotMatch(render(data), /Snapshot line/);
  anchor.file = path;
  anchor.status = "outdated";
  assert.doesNotMatch(render(data), /Snapshot line/);
});

test("applies only a confirmed working-tree draft and rechecks after the dialog", async (t) => {
  const { draftFor, previewDraft } = require("../src/ui/snapshot-review");
  const fs = require("node:fs"),
    path = require("node:path");
  const root = fs.mkdtempSync(
    path.join(require("node:os").tmpdir(), "cc-draft-"),
  );
  const file = path.join(root, "中文 space.txt");
  fs.writeFileSync(file, "old");
  t.after(() => {
    fs.unlinkSync(file);
    fs.rmdirSync(root);
  });
  const data = reply(),
    item = data.findings[0];
  const hash = require("node:crypto")
    .createHash("sha256")
    .update("old")
    .digest("hex");
  data.snapshot.id = hash;
  Object.assign(item.anchor, {
    file: item.path,
    baseHash: hash,
    anchorLine: "old",
    id: hash,
  });
  item.replacement = "new";
  assert.equal(draftFor(data, 0), null);
  data.scope = "working";
  const draft = draftFor(data, 0);
  assert.equal(draft.after, "new");
  const folder = { uri: { fsPath: root, scheme: "file" } };
  const doc = {
    version: 1,
    uri: { fsPath: file },
    lineCount: 1,
    lineAt: () => ({ text: "old", range: "line" }),
  };
  const writes = [];
  const editor = {
    document: doc,
    edit: async (fn) => {
      fn({ replace: (_, v) => writes.push(v) });
      return true;
    },
  };
  const host = {
    workspace: {
      isTrusted: true,
      workspaceFolders: [folder],
      openTextDocument: async () => doc,
    },
    Uri: { file: (f) => ({ fsPath: f }) },
    window: {
      showTextDocument: async () => editor,
      showWarningMessage: async () => undefined,
    },
  };
  await previewDraft(host, folder, draft);
  assert.deepEqual(writes, []);
  host.window.showWarningMessage = async () => "Apply to editor";
  await previewDraft(host, folder, draft);
  assert.deepEqual(writes, ["new"]);
  host.window.showWarningMessage = async () => {
    fs.writeFileSync(file, "changed");
    return "Apply to editor";
  };
  await previewDraft(host, folder, draft);
  assert.deepEqual(writes, ["new"]);
  item.replacement = "bad\nsecond";
  assert.equal(draftFor(data, 0), null);
});
