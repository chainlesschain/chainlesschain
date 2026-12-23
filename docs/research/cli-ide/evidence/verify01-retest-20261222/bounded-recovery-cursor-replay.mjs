import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
const repo = process.cwd();
const require = createRequire(path.join(repo, "package.json"));
const AdmZip = require("adm-zip");
const moduleUrl = (file) => pathToFileURL(path.join(repo, file)).href;
const { ReadFileLoopGuard } = await import(
  moduleUrl("packages/cli/src/lib/read-file-loop-guard.js")
);
const { buildReadFilePage } = await import(
  moduleUrl("packages/cli/src/lib/read-file-page.js")
);
assert.ok(process.argv[2], "Pass the archived VERIFY01 artifact directory");
const root = path.resolve(process.argv[2]);
const expectedAdmission = !process.argv.includes("--expect-paused");
const dir = path.join(root, "raw-51155834341"),
  artifact = 17593141149;
const bytes = fs.readFileSync(path.join(dir, artifact + ".zip"));
const meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"));
assert.equal(
  "sha256:" + createHash("sha256").update(bytes).digest("hex"),
  meta.artifacts.find((a) => a.id === artifact).digest,
);
const z = new AdmZip(bytes),
  id = "verify-36",
  target = "verify-followup-36.test.js";
const messages = (i) =>
  JSON.parse(z.readAsText(id + "/broker/request-" + i + ".effective.json"))
    .messages;
const row = (i) => {
  const m = messages(i + 1);
  return m
    .findLast((x) => x.tool_calls?.length)
    .tool_calls.flatMap((c) => {
      const args = JSON.parse(c.function.arguments),
        r = m.find((x) => x.tool_call_id === c.id);
      return args.path?.endsWith(target) && r
        ? [
            {
              fn: c.function.name,
              args,
              result: JSON.parse(r.content),
              id: c.id,
            },
          ]
        : [];
    });
};
const saved = row(10)[0],
  edit = row(23)[0];
assert(saved.result.success && edit.result.success);
const content = saved.args.content.replace(
  edit.args.old_string,
  () => edit.args.new_string,
);
const prior = row(29)[0].result;
assert.equal(content, prior.content);
const filePath = prior.path,
  fileVersion = prior.fileVersion;
const guard = new ReadFileLoopGuard();
guard.invalidateFile(filePath, fileVersion, {
  version: fileVersion,
  edit: { content: saved.args.content, oldString: edit.args.old_string },
});
let offered, paused, admitted;
for (let i = 29; i <= 38; i++) {
  guard.observeVisibleMessages(messages(i));
  const rs = row(i);
  if (!rs.length) continue;
  guard.startBatch();
  for (const r of rs) {
    const args = r.args,
      before = r.result,
      info = { filePath, fileVersion, maxChars: 16000, toolCallId: r.id };
    const flags = {
      canContinue: guard.canContinue(filePath, args),
      canFollowVisiblePage: guard.canFollowVisiblePage(filePath, args),
      canFollowSearch: guard.canFollowSearch(filePath, args),
      canRecoverEdit: guard.canRecoverEdit(filePath, args),
      visibleContinuation: guard.hasVisiblePageContinuation,
      literalRecovery: guard.hasLiteralEditRecovery,
      searchRecovery: guard.hasSearchRecoveryReads,
      hasOfferedRecoveryRead: guard.hasOfferedRecoveryRead,
    };
    // A new distinct recovery-cursor admission method can be reported too.
    if (typeof guard.canFollowRecoveryRead === "function")
      flags.canFollowRecoveryRead = guard.canFollowRecoveryRead(filePath, args);
    console.log(i, "admission", flags);
    const page = guard.read(args, info, (a) =>
      buildReadFilePage(content, a, info),
    );
    console.log(
      i,
      "read",
      page.readRecovery?.action ?? "ordinary",
      page.range,
      page.content?.length,
      page.recoveryRead,
    );
    if (i === 29 || i === 32) {
      assert.equal(page.content, before.content);
      assert.deepEqual(page.range, before.range);
    }
    if (i === 37) {
      assert.deepEqual(page.recoveryRead, before.recoveryRead);
      offered = before.recoveryRead;
    }
    if (i === 38) {
      assert.equal(before.code, "CC_TOOL_RECOVERY_PAUSED");
      assert.equal(args.offset, offered.offset);
      assert.equal(args.limit, offered.limit);
      assert.equal(args.fileVersion, offered.fileVersion);
      assert.equal(page.range.startLine, 1);
      assert.equal(page.range.endLine, 28);
      assert.equal(page.content, content.split("\n").slice(0, 28).join("\n"));
      admitted =
        flags.canFollowVisiblePage ||
        flags.canFollowSearch ||
        flags.canRecoverEdit ||
        flags.canFollowRecoveryRead === true;
      if (expectedAdmission) {
        assert.equal(flags.hasOfferedRecoveryRead, true);
        assert.equal(guard.canFollowRecoveryRead(filePath, args), false);
      }
      paused = page;
    }
    guard.record("read_file", page);
  }
  guard.finishBatch();
}
assert(paused);
assert.equal(admitted, expectedAdmission);
console.log(
  JSON.stringify({
    artifact,
    version: fileVersion,
    actual38: "CC_TOOL_RECOVERY_PAUSED",
    guardWouldReturn: [1, 28],
    contentLength: paused.content.length,
    recoveryAdmission: admitted,
  }),
);
// An already-supported synthetic complete-container offer based on the
// prior verify-03 repair archive has the same hard pause admission gap.
{
  const attempt = JSON.parse(
    fs.readFileSync(
      path.join(
        repo,
        "docs/research/cli-ide/evidence/verify01-retest-20261222/verify01-verdicts.json",
      ),
      "utf8",
    ),
  ).attempts.find((a) => a.id === "verify-03" && a.round === 1);
  const data = fs.readFileSync(
    path.join(root, "raw-" + attempt.run, attempt.delivery.id + ".zip"),
  );
  assert.equal(
    "sha256:" + createHash("sha256").update(data).digest("hex"),
    attempt.delivery.digest,
  );
  const oldZip = new AdmZip(data),
    file = "packages/cli/__tests__/verify-followup-03.test.js";
  const request = (i) =>
    JSON.parse(
      oldZip.readAsText("verify-03/broker/request-" + i + ".effective.json"),
    ).messages;
  const reader = new ReadFileLoopGuard();
  let text;
  for (const i of [6, 9, 10, 11, 12, 20]) {
    reader.observeVisibleMessages(request(i));
    const next = request(i + 1),
      c = next
        .findLast((m) => m.tool_calls?.length)
        .tool_calls.find(
          (x) =>
            x.function.name === "read_file" &&
            JSON.parse(x.function.arguments).path === file,
        );
    const args = { ...JSON.parse(c.function.arguments), encoding: "utf8" },
      tool = next.find((m) => m.tool_call_id === c.id),
      original = JSON.parse(tool.content);
    const info = {
      filePath: original.path,
      fileVersion: original.fileVersion,
      maxChars: i === 10 ? 4096 : 16000,
      measureBytes: true,
      toolCallId: c.id,
    };
    if (i === 6) {
      text = original.content;
      assert.equal(text.length, 3870);
      reader.invalidateFile(info.filePath, info.fileVersion);
    }
    const build = (opts) => buildReadFilePage(text, opts, info);
    const read = (opts) => reader.read(opts, info, build, () => assert.fail());
    const page = read(args);
    if (i < 20) {
      assert.deepEqual(page.range, original.range);
      if (original.content) assert.equal(page.content, original.content);
      reader.observeVisibleMessages(next);
      continue;
    }
    const retry = page.recoveryRead;
    assert.equal(retry.offset, 9);
    assert.equal(retry.limit, 47);
    assert.equal(retry.fileVersion, info.fileVersion);
    // The new offer did not exist in the historical run. Show this projected
    // replacement to the guard rather than treating its old omission as delivery.
    tool.content = JSON.stringify(page);
    reader.observeVisibleMessages(next);
    const flags = {
      canContinue: reader.canContinue(info.filePath, retry),
      canFollowVisiblePage: reader.canFollowVisiblePage(info.filePath, retry),
      canFollowSearch: reader.canFollowSearch(info.filePath, retry),
      canRecoverEdit: reader.canRecoverEdit(info.filePath, retry),
      visibleContinuation: reader.hasVisiblePageContinuation,
      literalRecovery: reader.hasLiteralEditRecovery,
      searchRecovery: reader.hasSearchRecoveryReads,
      hasOfferedRecoveryRead: reader.hasOfferedRecoveryRead,
    };
    if (typeof reader.canFollowRecoveryRead === "function")
      flags.canFollowRecoveryRead = reader.canFollowRecoveryRead(
        info.filePath,
        retry,
      );
    console.log("complete-source-container replay", flags);
    assert(flags.canContinue);
    const admitted =
      flags.canFollowVisiblePage ||
      flags.canFollowSearch ||
      flags.canRecoverEdit ||
      flags.canFollowRecoveryRead === true;
    assert.equal(admitted, expectedAdmission);
    if (expectedAdmission) assert.equal(flags.hasOfferedRecoveryRead, true);
    const result = read(retry);
    if (expectedAdmission)
      assert.equal(reader.canFollowRecoveryRead(info.filePath, retry), false);
    assert.equal(result.readRecovery.action, "context-restore");
    assert.equal(result.content, text.split("\n").slice(8, 55).join("\n"));
    assert.equal(read(retry).contentOmitted, true);
    console.log(
      JSON.stringify({
        artifact: attempt.delivery.id,
        recoveryAdmission: admitted,
        guardWouldReturn: [9, 55],
      }),
    );
  }
}
