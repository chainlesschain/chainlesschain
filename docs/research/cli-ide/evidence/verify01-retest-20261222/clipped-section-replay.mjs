// Offline input replay. Only the registered source file is read from Git.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import AdmZip from "adm-zip";
import { ReadFileLoopGuard } from "../../../../../packages/cli/src/lib/read-file-loop-guard.js";
import { buildReadFilePage } from "../../../../../packages/cli/src/lib/read-file-page.js";
import { safeHostToolResultForModel } from "../../../../../packages/cli/src/lib/tool-result-preview.js";
const archive = process.argv[2];
const verdicts = JSON.parse(
  fs.readFileSync(new URL("./verify01-verdicts.json", import.meta.url)),
);
const file = "packages/cli/src/lib/lk-account-api.cjs";
const project = "880aa659c923a313bf682a87a854adaa36b76866";
assert.equal(verdicts.projectCommit, project);
const source = execFileSync("git", ["show", project + ":" + file], {
  encoding: "utf8",
});
const row = verdicts.attempts.find(
  (r) => r.id === "first-run-win32-jetbrains" && r.round === 0,
);
const bytes = fs.readFileSync(
  path.join(archive, "raw-" + row.run, row.delivery.id + ".zip"),
);
assert.equal(
  "sha256:" + createHash("sha256").update(bytes).digest("hex"),
  row.delivery.digest,
);
const zip = new AdmZip(bytes);
const messages = (i) =>
  JSON.parse(
    zip.readAsText(row.id + "/broker/request-" + i + ".effective.json"),
  ).messages;
const guard = new ReadFileLoopGuard();
let lastClip,
  replay,
  checked = 0;
for (let i = 1; i <= 44; i++) {
  const current = messages(i);
  guard.observeVisibleMessages(current);
  const next = messages(i + 1);
  const assistant = next.findLast(
    (m) => m.role === "assistant" && m.tool_calls?.length,
  );
  for (const c of assistant?.tool_calls ?? []) {
    if (i === 33 && c.function.name === "write_file") {
      const saved = JSON.parse(
        next.find((m) => m.tool_call_id === c.id).content,
      );
      assert.equal(saved.error, undefined);
      guard.startBatch();
      guard.record("write_file", saved);
      guard.finishBatch();
    }
    if (c.function.name !== "read_file") continue;
    const args = JSON.parse(c.function.arguments);
    if (args.path !== file) continue;
    const tool = next.find((m) => m.tool_call_id === c.id);
    if (!tool) continue;
    const before = JSON.parse(tool.content);
    const { path: filePath, fileVersion } = before;
    const options = { ...args, encoding: "utf8" };
    const make = (opts) =>
      buildReadFilePage(source, opts, {
        filePath,
        fileVersion, // Use a small or large page budget to reproduce the archived line boundaries.
        maxChars:
          before.truncated ||
          before.readRecovery?.requestedRange ||
          (before.contentOmitted &&
            before.range.endLine < args.offset + args.limit - 1)
            ? 4096
            : 8192,
        measureBytes: true,
      });
    const result = guard.read(
      options,
      { filePath, fileVersion },
      make,
      (pos) => {
        const prefix = source.slice(0, pos);
        return make({
          ...options,
          offset: prefix.split("\n").length,
          column: pos - prefix.lastIndexOf("\n"),
          limit: 2000,
        });
      },
    );
    assert.deepEqual(result.range, before.range);
    if (i < 44) {
      assert.equal(result.readRecovery?.action, before.readRecovery?.action);
      if (before.content) assert.ok(result.content === before.content);
      checked++;
    }
    if (i === 38) {
      assert.ok(before.content === result.content);
      assert.equal(result.range.endLine, 117);
      assert.equal(result.truncated, true);
      lastClip = options;
    }
    if (i === 44) {
      assert.deepEqual(options, lastClip);
      assert.equal(before.readRecovery.action, "use-findings");
      assert.equal(before.contentOmitted, true);
      assert.equal(JSON.stringify(current).includes("group_name"), false);
      assert.equal(result.range.startLine, 60);
      assert.equal(result.range.endLine, 124);
      assert.equal(result.readProgress.newContent, false);
      assert.equal(result.readRecovery.action, "context-restore");
      assert.ok(
        safeHostToolResultForModel("read_file", result).content.includes(
          "group_name",
        ),
      );
      assert.equal(
        result.content,
        source.split("\n").slice(59, 124).join("\n"),
      );
      assert.equal(
        guard.read(options, { filePath, fileVersion }, make, () =>
          assert.fail(),
        ).contentOmitted,
        true,
      );
      replay = {
        id: row.id,
        artifact: row.delivery.id,
        clip: 38,
        repeat: 44,
        visible: [60, 124],
        reused: false,
      };
    }
  }
}
assert.equal(checked, 20);
assert.ok(replay);
console.log(JSON.stringify(replay));
// The Windows CLI correction used ordinary duplicate suppression, not the
// paused-tool branch. Reconstruct its post-edit reads from archived bytes.
{
  const attempt = verdicts.attempts.find(
    (r) => r.id === "verify-19" && r.round === 2,
  );
  const data = fs.readFileSync(
    path.join(archive, "raw-" + attempt.run, attempt.delivery.id + ".zip"),
  );
  const hash = (bytes) =>
    "sha256:" + createHash("sha256").update(bytes).digest("hex");
  assert.equal(hash(data), attempt.delivery.digest);
  const z = new AdmZip(data);
  const target = "packages/cli/__tests__/verify-followup-19.test.js";
  const body = z.readAsText("verify-19/candidate/" + target);
  assert.equal(hash(body), attempt.delivery.files[0]);
  const request = (i) =>
    JSON.parse(
      z.readAsText("verify-19/broker/request-" + i + ".effective.json"),
    ).messages;
  const reader = new ReadFileLoopGuard();
  for (let i = 59; i <= 63; i++) {
    reader.observeVisibleMessages(request(i));
    const next = request(i + 1);
    const c = next
      .findLast((m) => m.tool_calls?.length)
      .tool_calls.find(
        (x) =>
          x.function.name === "read_file" &&
          JSON.parse(x.function.arguments).path === target,
      );
    const args = { ...JSON.parse(c.function.arguments), encoding: "utf8" };
    const original = JSON.parse(
      next.find((m) => m.tool_call_id === c.id).content,
    );
    const info = {
      filePath: original.path,
      fileVersion: original.fileVersion,
      maxChars: 16000,
    };
    const page = reader.read(
      args,
      info,
      (opts) => buildReadFilePage(body, opts, info),
      () => assert.fail(),
    );
    assert.deepEqual(page.range, original.range);
    if (i < 63) {
      assert.ok(page.content === original.content);
      continue;
    }
    assert.equal(original.readRecovery.action, "use-findings");
    assert.equal(original.visibleRange, undefined);
    assert.equal(page.contentOmitted, true);
    assert.equal(page.content, undefined);
    assert.deepEqual(page.visibleRange, { startLine: 90, endLine: 172 });
    assert.match(page.hint, /90-172/);
    console.log(
      JSON.stringify({
        id: attempt.id,
        artifact: attempt.delivery.id,
        repeat: i,
        visibleRange: page.visibleRange,
      }),
    );
  }
}

// A cut source statement needs a new request with the full line range.
// Rebuild only the archived tool inputs.
{
  const attempt = verdicts.attempts.find(
    (r) => r.id === "verify-03" && r.round === 1,
  );
  const data = fs.readFileSync(
    path.join(archive, "raw-" + attempt.run, attempt.delivery.id + ".zip"),
  );
  assert.equal(
    "sha256:" + createHash("sha256").update(data).digest("hex"),
    attempt.delivery.digest,
  );
  const z = new AdmZip(data);
  const target = "packages/cli/__tests__/verify-followup-03.test.js";
  const request = (i) =>
    JSON.parse(
      z.readAsText("verify-03/broker/request-" + i + ".effective.json"),
    ).messages;
  const reader = new ReadFileLoopGuard();
  let text;
  for (const i of [6, 9, 10, 11, 12, 20]) {
    reader.observeVisibleMessages(request(i));
    const next = request(i + 1);
    const c = next
      .findLast((m) => m.tool_calls?.length)
      .tool_calls.find(
        (x) =>
          x.function.name === "read_file" &&
          JSON.parse(x.function.arguments).path === target,
      );
    const args = { ...JSON.parse(c.function.arguments), encoding: "utf8" };
    const original = JSON.parse(
      next.find((m) => m.tool_call_id === c.id).content,
    );
    const info = {
      filePath: original.path,
      fileVersion: original.fileVersion,
      maxChars: i === 10 ? 4096 : 16000,
      measureBytes: true,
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
      assert.equal(page.readRecovery?.action, original.readRecovery?.action);
      if (original.content) assert.ok(page.content === original.content);
      reader.observeVisibleMessages(next);
      continue;
    }
    assert.equal(original.contentOmitted, true);
    assert.equal(original.recoveryRead, undefined);
    assert.equal(page.content, undefined);
    const retry = safeHostToolResultForModel("read_file", page).recoveryRead;
    assert.equal(retry.offset, 9);
    assert.equal(retry.limit, 47);
    assert.equal(retry.fileVersion, info.fileVersion);
    assert.ok(!reader.canContinue(info.filePath, args));
    assert.ok(reader.canContinue(info.filePath, retry));
    const result = read(retry);
    assert.equal(result.readRecovery.action, "context-restore");
    assert.ok(result.content === text.split("\n").slice(8, 55).join("\n"));
    assert.equal(read(retry).contentOmitted, true);
    console.log(
      JSON.stringify({
        id: attempt.id,
        artifact: attempt.delivery.id,
        request: i,
        retry: [9, 55],
      }),
    );
  }
}
