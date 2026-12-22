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

// Re-feed delivered pages in request order. Validate their bytes against the
// frozen tree. The rejected page is rebuilt locally and remains withheld.
const project = "880aa659c923a313bf682a87a854adaa36b76866";
assert.equal(verdicts.projectCommit, project);
for (const [id, target, last, expected] of [
  [
    "verify-08",
    "packages/cli/src/lib/session-transcript-history.js",
    28,
    [319, 399],
  ],
  [
    "verify-26",
    "packages/vscode-extension/src/vendor/elicitation-schema/index.js",
    9,
    [1, 299],
  ],
]) {
  const text = execFileSync("git", ["show", project + ":" + target], {
    encoding: "utf8",
  });
  const row = verdicts.attempts.find((a) => a.id === id && a.round === 0);
  const zipData = fs.readFileSync(
    path.join(archive, "raw-" + row.run, row.delivery.id + ".zip"),
  );
  assert.equal(
    "sha256:" + createHash("sha256").update(zipData).digest("hex"),
    row.delivery.digest,
  );
  const zip = new AdmZip(zipData);
  const messages = (n) =>
    JSON.parse(zip.readAsText(id + "/broker/request-" + n + ".effective.json"))
      .messages;
  const guard = new ReadFileLoopGuard();
  let gap;
  for (let i = 1; i <= last; i++) {
    guard.observeVisibleMessages(messages(i));
    const next = messages(i + 1);
    for (const c of next.findLast((m) => m.tool_calls?.length)?.tool_calls ??
      []) {
      if (c.function.name !== "read_file") continue;
      const args = JSON.parse(c.function.arguments);
      if (args.path !== target) continue;
      const before = JSON.parse(
        next.find((m) => m.tool_call_id === c.id).content,
      );
      const info = {
        filePath: before.path,
        fileVersion: before.fileVersion,
        maxChars: 16000,
      };
      const opts = { ...args, encoding: "utf8" };
      let raw;
      if (before.contentOmitted) {
        raw = buildReadFilePage(text, opts, info);
        assert.equal(raw.content.length, before.contentOmittedChars);
      } else {
        const { start, end } = before.readSpan;
        const bytes = text.slice(start, end);
        assert.ok(bytes === before.content || bytes === before.content + "\n");
        raw = structuredClone(before);
      }
      const result = guard.read(
        opts,
        info,
        () => raw,
        () => assert.fail(),
      );
      const after = safeHostToolResultForModel("read_file", result);
      assert.equal(after.contentOmitted, before.contentOmitted);
      if (before.contentOmitted) {
        assert.equal(after.contentOmittedChars, before.contentOmittedChars);
        continue;
      }
      assert.ok(after.content === before.content);
      assert.deepEqual(after.nextRead, before.nextRead);
      if (i === last) {
        assert.equal(before.readProgress.unreadRange, undefined);
        gap = after.readProgress.unreadRange;
      }
    }
  }
  assert.deepEqual(gap, { startLine: expected[0], endLine: expected[1] });
  console.log(
    JSON.stringify({ id, artifact: row.delivery.id, request: last, gap }),
  );
}
