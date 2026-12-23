// Reconstruct only the saved-file pages and model-visible messages from the
// original delivery. Do not execute candidate code or start model requests.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";
import { ReadFileLoopGuard } from "../../../../../packages/cli/src/lib/read-file-loop-guard.js";
import { buildReadFilePage } from "../../../../../packages/cli/src/lib/read-file-page.js";
const dir = process.argv[2];
const row = JSON.parse(
  fs.readFileSync(
    new URL("../codex-claude-20261222/verify01-verdicts.json", import.meta.url),
  ),
).attempts.find((r) => r.id === "first-run-darwin-vscode" && r.round === 0);
const bytes = fs.readFileSync(
  path.join(dir, "raw-" + row.run, row.delivery.id + ".zip"),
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
const readCall = (i) => {
  const next = messages(i + 1);
  const c = next
    .findLast((m) => m.tool_calls?.length)
    .tool_calls.find(
      (c) =>
        c.function.name === "read_file" &&
        JSON.parse(c.function.arguments).path.endsWith(
          "/verify-followup-08.test.js",
        ),
    );
  return {
    args: JSON.parse(c.function.arguments),
    page: JSON.parse(next.find((m) => m.tool_call_id === c.id).content),
  };
};
const first = readCall(48).page;
const info = { filePath: first.path, fileVersion: first.fileVersion };
const guard = new ReadFileLoopGuard();
guard.invalidateFile(info.filePath, info.fileVersion);
const content = first.content;
assert.equal(content.length, first.readSpan.total);
let cut;
for (let i = 48; i <= 56; i++) {
  guard.observeVisibleMessages(messages(i));
  if (![48, 50, 53, 54, 56].includes(i)) continue;
  const { args, page } = readCall(i);
  assert.equal(page.fileVersion, first.fileVersion);
  assert.equal(
    page.content,
    content.slice(
      page.readSpan.start,
      page.readSpan.start + page.content.length,
    ),
  );
  const p = guard.read(args, info, () => structuredClone(page));
  assert.equal(p.content, page.content);
  if (i === 56) cut = p;
}
assert.equal(cut.range.endLine, 74);
assert.equal(cut.range.totalLines, 79);
const bad = readCall(57),
  target = readCall(58);
assert.equal(bad.page.code, "CC_TOOL_RECOVERY_PAUSED");
assert.equal(target.page.code, "CC_TOOL_RECOVERY_PAUSED");
// Substitute only the new continuation metadata for the same bytes.
// Preserve the archived calls, the source content and the provider's other messages.
function observe(i) {
  const batch = messages(i);
  const msg = batch.find(
    (m) =>
      m.role === "tool" &&
      m.content.includes(first.fileVersion) &&
      m.content.includes('"endLine":74') &&
      JSON.parse(m.content).content === cut.content,
  );
  assert.ok(msg);
  msg.content = JSON.stringify({
    ...JSON.parse(msg.content),
    nextRead: cut.nextRead,
  });
  guard.observeVisibleMessages(batch);
}
observe(57);
assert.equal(guard.canContinue(first.path, bad.args), false);
const offer = guard.continuationReads(first.path, bad.args);
observe(58);
const allowed = guard.canContinue(first.path, target.args);
const result = {
  sample: row.id,
  delivery: row.delivery.id,
  acceptance: row.acceptance.id,
  outcome: row.outcome,
  offer: offer.map((c) => [c.offset, c.limit]),
  allowed,
};
console.log(JSON.stringify(result));
assert.equal(allowed, true);
assert.deepEqual(offer, [
  { ...target.args, fileVersion: first.fileVersion, encoding: "utf8" },
]);
const tail = guard.read(target.args, info, (args) =>
  buildReadFilePage(
    content,
    { ...args, encoding: "utf8" },
    { ...info, maxChars: 6000 },
  ),
);
assert.equal(tail.content, content.slice(cut.readSpan.end));
assert.equal(tail.range.startLine, 75);
assert.equal(tail.range.endLine, 79);
assert.equal(guard.canContinue(first.path, target.args), false);

// The retest exposed the same boundary on a Linux CLI candidate.
if (process.argv[3]) {
  const record = JSON.parse(
    fs.readFileSync(new URL("./verify01-verdicts.json", import.meta.url)),
  ).attempts.find((r) => r.id === "verify-04" && r.round === 0);
  const archive = fs.readFileSync(
    path.join(
      process.argv[3],
      "raw-" + record.run,
      record.delivery.id + ".zip",
    ),
  );
  assert.equal(
    "sha256:" + createHash("sha256").update(archive).digest("hex"),
    record.delivery.digest,
  );
  const delivery = new AdmZip(archive);
  const effective = (i) =>
    JSON.parse(
      delivery.readAsText(
        record.id + "/broker/request-" + i + ".effective.json",
      ),
    ).messages;
  const calls = (i) => {
    const next = effective(i + 1);
    return next
      .findLast((m) => m.tool_calls?.length)
      .tool_calls.filter(
        (c) =>
          c.function.name === "read_file" &&
          JSON.parse(c.function.arguments).path.endsWith(
            "verify-followup-04.test.js",
          ),
      )
      .map((c) => ({
        id: c.id,
        args: JSON.parse(c.function.arguments),
        page: JSON.parse(next.find((m) => m.tool_call_id === c.id).content),
      }));
  };
  const saved = calls(53)[0].page;
  assert.equal(saved.content.length, saved.readSpan.total);
  const snapshot = { filePath: saved.path, fileVersion: saved.fileVersion };
  const recovery = new ReadFileLoopGuard();
  recovery.invalidateFile(saved.path, saved.fileVersion, {
    version: saved.fileVersion,
  });
  let clipped;
  let clippedId;
  const caps = new Map([
    [61, 5256],
    [62, 4282],
    [65, 5173],
  ]);
  for (let i = 53; i <= 65; i++) {
    recovery.observeVisibleMessages(effective(i));
    if (![53, 55, 56, 61, 62, 65].includes(i)) continue;
    for (const { id, args, page } of calls(i)) {
      const actual = recovery.read(args, snapshot, (q) =>
        buildReadFilePage(
          saved.content,
          { ...q, encoding: "utf8" },
          { ...snapshot, maxChars: caps.get(i) ?? 16000, measureBytes: true },
        ),
      );
      if (typeof page.content === "string") {
        assert.equal(actual.content, page.content);
        assert.equal(page.fileVersion, saved.fileVersion);
      }
      if (i === 65 && args.offset === 1) {
        assert.equal(page.range.endLine, 65);
        assert.equal(page.nextRead.limit, 80);
        clipped = actual;
        clippedId = id;
      }
    }
  }
  assert.deepEqual([clipped.nextRead.offset, clipped.nextRead.limit], [66, 15]);
  const visible = effective(66);
  visible.find((m) => m.tool_call_id === clippedId).content =
    JSON.stringify(clipped);
  recovery.observeVisibleMessages(visible);
  const next = clipped.nextRead;
  assert.equal(recovery.canContinue(saved.path, next), true);
  const rest = recovery.read(next, snapshot, (q) =>
    buildReadFilePage(
      saved.content,
      { ...q, encoding: "utf8" },
      { ...snapshot, maxChars: 16000, measureBytes: true },
    ),
  );
  assert.deepEqual([rest.range.startLine, rest.range.endLine], [66, 80]);
  assert.equal(
    rest.content,
    saved.content.split("\n").slice(65, 80).join("\n"),
  );
  assert.equal(recovery.canContinue(saved.path, next), false);
  console.log(
    JSON.stringify({
      sample: record.id,
      delivery: record.delivery.id,
      acceptance: record.acceptance.id,
      outcome: record.outcome,
      offer: [66, 15],
      range: [66, 80],
    }),
  );
}
