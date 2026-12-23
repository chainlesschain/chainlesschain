// Inspect archived envelopes only. Never import or execute a submitted file.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";
import { ReadFileLoopGuard } from "../../../../../packages/cli/src/lib/read-file-loop-guard.js";

const archiveDir = process.argv[2];
assert.ok(
  archiveDir,
  "Expected the directory containing raw-<run>/<artifact>.zip",
);
const { attempts } = JSON.parse(
  fs.readFileSync(
    new URL("../codex-claude-20261222/verify01-verdicts.json", import.meta.url),
  ),
);
const row = attempts.find(
  (a) => a.id === "first-run-linux-cli" && a.round === 0,
);
const bytes = fs.readFileSync(
  path.join(archiveDir, "raw-" + row.run, row.delivery.id + ".zip"),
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
const tool = (message) => {
  if (message.role !== "tool") return;
  try {
    return JSON.parse(message.content);
  } catch {
    return;
  }
};
const guard = new ReadFileLoopGuard();
guard.observeVisibleMessages([]);
let target;
for (const [i, line] of [
  [31, 64],
  [33, 1],
]) {
  const batch = messages(i);
  const page = batch
    .map(tool)
    .find(
      (p) =>
        p?.path?.endsWith("/verify-followup-04.test.js") &&
        p.range?.startLine === line,
    );
  assert.ok(page?.content);
  target ??= page;
  assert.equal(page.fileVersion, target.fileVersion);
  guard.read(
    {
      path: page.path,
      offset: line,
      limit: page.range.endLine - line + 1,
      encoding: page.encoding,
    },
    { filePath: page.path, fileVersion: page.fileVersion },
    () => structuredClone(page),
  );
  guard.observeVisibleMessages(batch);
}
const checks = [];
for (const [i, offset, limit, covered] of [
  [33, 64, 16, true],
  [34, 64, 18, true],
  [35, 61, 22, false],
  [36, 68, 12, true],
]) {
  const after = messages(i + 1);
  const call = after
    .findLast((m) => m.tool_calls?.length)
    .tool_calls.find(
      (c) =>
        c.function.name === "read_file" &&
        JSON.parse(c.function.arguments).offset === offset,
    );
  const args = JSON.parse(call.function.arguments);
  assert.equal(args.limit, limit);
  assert.ok(target.path.endsWith("/" + args.path));
  const prior = tool(after.find((m) => m.tool_call_id === call.id));
  assert.equal(prior.code, "CC_TOOL_RECOVERY_PAUSED");
  assert.equal(prior.visibleRange, undefined);
  guard.observeVisibleMessages(messages(i));
  const range = guard.visibleReadRange(target.path, args);
  assert.deepEqual(range, covered ? { startLine: 64, endLine: 81 } : null);
  guard.observeVisibleMessages([]);
  assert.equal(guard.visibleReadRange(target.path, args), null);
  checks.push({ request: i, offset, limit, visibleRange: range });
}
console.log(
  JSON.stringify({
    sample: row.id,
    delivery: row.delivery.id,
    acceptance: row.acceptance.id,
    outcome: row.outcome,
    checks,
  }),
);
