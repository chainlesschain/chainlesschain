// Offline. Parse only the bound deliveries and the registered catalog bytes.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import AdmZip from "adm-zip";
import { buildReadFilePage } from "../../../../../packages/cli/src/lib/read-file-page.js";
import {
  safeHostToolResultForModel,
  canProjectHostToolExcerpt,
} from "../../../../../packages/cli/src/lib/tool-result-preview.js";
const archive = process.argv[2];
const verdicts = JSON.parse(
  fs.readFileSync(new URL("./verify01-verdicts.json", import.meta.url)),
);
const file = "packages/cli/src/lib/lk-model-catalog.json";
const project = "880aa659c923a313bf682a87a854adaa36b76866";
assert.equal(verdicts.projectCommit, project);
const source = execFileSync("git", ["show", project + ":" + file], {
  encoding: "utf8",
});
const rows = [];
for (const id of ["first-run-linux-cli", "verify-04","first-run-win32-cli"]) {
  const row = verdicts.attempts.find(
    (r) => r.id === id && !r.round && r.acceptance,
  );
  const bytes = fs.readFileSync(
    path.join(archive, "raw-" + row.run, row.delivery.id + ".zip"),
  );
  assert.equal(
    "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    row.delivery.digest,
  );
  const zip = new AdmZip(bytes);
  const seen = new Set();
  for (let i = 2; i <= row.usage.physical; i++) {
    const entry = zip.getEntry(id + "/broker/request-" + i + ".effective.json");
    if (!entry) continue;
    const { messages } = JSON.parse(entry.getData().toString("utf8"));
    for (const c of messages.flatMap((m) => m.tool_calls || [])) {
      if (seen.has(c.id) || c.function.name !== "read_file") continue;
      const args = JSON.parse(c.function.arguments);
      if (args.path !== file) continue;
      const message = messages.find((m) => m.tool_call_id === c.id);
      if (!message) continue;
      seen.add(c.id);
      const before = JSON.parse(message.content);
      if (!before.contentOmittedChars) continue;
      const { start, end, total } = before.readSpan;
      assert.equal(total, source.length);
      const cut = source.slice(start, start + before.contentOmittedChars);
      assert.equal(canProjectHostToolExcerpt(cut, "read_file"), false);
      // Reuse the original arguments and the batch reader's 4,096-character
      // minimum. Do not infer the original batch budget or rerun the agent.
      // The guard had already narrowed its last delivery retry to 20 lines.
      if (before.readRecovery?.action === "delivery-retry") {
        assert.equal(before.range.endLine, 20);
        args.limit = 20;
      }
      const info = {
        filePath: before.path,
        fileVersion: before.fileVersion,
        maxChars: 4096,
      };
      const result = safeHostToolResultForModel(
        "read_file",
        buildReadFilePage(source, { ...args, encoding: before.encoding }, info),
      );
      assert.equal(result.sourceRecovery?.action, "complete-json-records");
      assert.ok(
        result.readSpan.start >= start && result.readSpan.end <= end,
        id +
          " " +
          (i - 1) +
          " " +
          [start, end, result.readSpan.start, result.readSpan.end],
      );
      assert.equal(
        result.content,
        source.slice(result.readSpan.start, result.readSpan.end),
      );
      assert.ok(!result.contentOmitted);
      assert.equal(result.nextRead.fileVersion, info.fileVersion);
      assert.equal(result.nextRead.offset, result.range.endLine + 1);
      rows.push({
        sample: id,
        request: i - 1,
        delivery: row.delivery.id,
        acceptance: row.acceptance.id,
        verdict: row.outcome,
        original: [before.range.startLine, before.range.endLine],
        recovered: [result.range.startLine, result.range.endLine],
        next: result.nextRead.offset,
      });
    }
  }
}
assert.equal(rows.length, 18);
console.log(JSON.stringify(rows, null, 2));
