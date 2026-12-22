// Verify bounded recovery against saved input and tool results only.
// No generated code is evaluated and no provider request is made.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import AdmZip from "adm-zip";
import { ReadFileLoopGuard } from "../../../../../packages/cli/src/lib/read-file-loop-guard.js";
import { buildReadFilePage } from "../../../../../packages/cli/src/lib/read-file-page.js";
import { safeHostToolResultForModel } from "../../../../../packages/cli/src/lib/tool-result-preview.js";
const verdicts = JSON.parse(
  fs.readFileSync(new URL("./verify01-verdicts.json", import.meta.url)),
);
function evidence(id, round = 0) {
  const row = verdicts.attempts.find(
    (a) => a.id === id && a.round === round && a.acceptance,
  );
  const data = fs.readFileSync(
    path.join(process.argv[2], "raw-" + row.run, row.delivery.id + ".zip"),
  );
  assert.equal(
    "sha256:" + createHash("sha256").update(data).digest("hex"),
    row.delivery.digest,
  );
  const zip = new AdmZip(data);
  const call = (request, name, suffix) => {
    const messages = JSON.parse(
      zip.readAsText(
        id + "/broker/request-" + (request + 1) + ".effective.json",
      ),
    ).messages;
    const c = messages
      .findLast((m) => m.tool_calls?.length)
      .tool_calls.find(
        (c) =>
          c.function.name === name &&
          JSON.parse(c.function.arguments).path.endsWith(suffix),
      );
    return {
      args: JSON.parse(c.function.arguments),
      result: JSON.parse(messages.find((m) => m.tool_call_id === c.id).content),
    };
  };
  return {
    call,
    proof: {
      sample: id,
      delivery: row.delivery.id,
      acceptance: row.acceptance.id,
      verdict: row.outcome,
    },
  };
}
const results = [];
for (const [id, suffix, save, requests, line] of [
  ["first-run-linux-cli", "verify-followup-04.test.js", 34, [49, 50, 51], 54],
  ["verify-11", "verify-followup-11.test.js", 8, [15], 93],
]) {
  const { call, proof } = evidence(id);
  const draft = call(save, "write_file", suffix);
  assert.equal(draft.result.success, true);
  const { path: file, content } = draft.args;
  // Synthetic revision identity for an in-memory replay of this one write.
  const version = createHash("sha256").update(content).digest("hex");
  const guard = new ReadFileLoopGuard();
  guard.invalidateFile(file, version, { version });
  let first;
  for (const request of requests) {
    const { args, result } = call(request, "edit_file", suffix);
    assert.equal(args.path, file);
    assert.match(result.error, /old_string not found/);
    assert.equal(result.recoveryRead, undefined);
    assert.ok(!content.includes(args.old_string));
    const hint = guard.literalEditRecovery(
      file,
      version,
      content,
      args.old_string,
      0,
    );
    assert.equal(hint.contextLine, line);
    assert.equal(hint.recoveryRead.offset, line - 10);
    first ??= hint.recoveryRead;
    assert.deepEqual(hint.recoveryRead, first);
  }
  assert.equal(guard.canRecoverEdit(file, first), true);
  const page = guard.read(
    first,
    { filePath: file, fileVersion: version },
    (args) =>
      buildReadFilePage(content, args, {
        filePath: file,
        fileVersion: version,
        maxChars: 12000,
      }),
  );
  assert.equal(page.readRecovery.action, "edit-anchor-refresh");
  assert.ok(page.range.startLine <= line && page.range.endLine >= line);
  assert.equal(guard.canRecoverEdit(file, first), false);
  results.push({ ...proof, requests, line, readOffset: first.offset });
}
{
  const { call, proof } = evidence("verify-21", 1);
  const suffix = "verify-followup-21.test.js";
  const saved = call(13, "write_file", suffix);
  const edit = call(20, "edit_file", suffix);
  const page = call(22, "read_file", suffix).result;
  assert.equal(saved.result.success, true);
  assert.equal(edit.result.success, true);
  const before = saved.args.content;
  const content = before.replace(edit.args.old_string, edit.args.new_string);
  assert.equal(content, page.content);
  const file = saved.args.path;
  const version = page.fileVersion;
  const guard = new ReadFileLoopGuard();
  guard.invalidateFile(file, version, {
    version,
    edit: { content: before, oldString: edit.args.old_string },
  });
  let recovery;
  for (const request of [21, 23]) {
    const { args, result } = call(request, "edit_file", suffix);
    assert.match(result.error, /old_string not found/);
    assert.equal(result.recoveryRead.offset, 12);
    assert.equal(result.recoveryRead.fileVersion, version);
    assert.ok(!content.includes(args.old_string));
    const hint = guard.literalEditRecovery(
      file,
      version,
      content,
      args.old_string,
      0,
    );
    assert.equal(hint.contextLine, 51);
    assert.equal(hint.recoveryRead.offset, 41);
    assert.match(hint.hint, /Indentation differs at line \d+/);
    recovery ??= hint;
    assert.deepEqual(hint, recovery);
  }
  const readback = guard.read(
    recovery.recoveryRead,
    { filePath: file, fileVersion: version },
    (args) =>
      buildReadFilePage(content, args, {
        filePath: file,
        fileVersion: version,
        maxChars: 12000,
      }),
  );
  assert.equal(readback.readRecovery.action, "edit-anchor-refresh");
  assert.ok(readback.range.startLine <= 51 && readback.range.endLine >= 65);
  assert.equal(guard.canRecoverEdit(file, recovery.recoveryRead), false);
  results.push({
    ...proof,
    requests: [21, 23],
    line: 51,
    readOffset: 41,
    hint: recovery.hint,
  });
}
{
  const { call, proof } = evidence("verify-12");
  const file = "packages/cli/__tests__/unit/background-command-argv.test.js";
  assert.equal(
    verdicts.projectCommit,
    "880aa659c923a313bf682a87a854adaa36b76866",
  );
  const content = execFileSync(
    "git",
    ["show", verdicts.projectCommit + ":" + file],
    { encoding: "utf8" },
  );
  const guard = new ReadFileLoopGuard();
  guard.observeVisibleMessages([]);
  for (const request of [4, 44]) {
    const { args, result } = call(request, "read_file", file);
    assert.equal(result.contentOmitted, true);
    assert.equal(result.nextRead.offset, args.offset);
    assert.equal(result.nextRead.limit, args.limit);
    const info = {
      filePath: result.path,
      fileVersion: result.fileVersion,
      maxChars: 18000,
    };
    const raw = guard.read(args, info, (q) =>
      buildReadFilePage(content, { ...q, encoding: "utf8" }, info),
    );
    assert.deepEqual(raw.readSpan, result.readSpan);
    const safe = safeHostToolResultForModel("read_file", raw);
    assert.equal(safe.contentOmitted, true);
    assert.equal(safe.readProgress.newContent, false);
    if (request === 44) {
      assert.equal(safe.nextRead, undefined);
      assert.match(safe.hint, /search_files/);
    } else assert.equal(safe.nextRead.offset, 26);
    guard.observeVisibleMessages([{ role: "tool", content: safe }]);
  }
  results.push({
    ...proof,
    requests: [4, 44],
    contentOmitted: true,
    repeatCursor: false,
  });
}
console.log(JSON.stringify(results, null, 2));
