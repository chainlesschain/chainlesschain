// Only archived model-request envelopes are parsed. No candidate modules are loaded.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import AdmZip from "adm-zip";
import { ReadFileLoopGuard } from "../../../../../packages/cli/src/lib/read-file-loop-guard.js";

const { attempts } = JSON.parse(
  fs.readFileSync(new URL("./verify01-verdicts.json", import.meta.url)),
);
const root = process.argv[2];
assert.ok(
  root,
  "Supply an offline directory with raw-<run>/<artifact>.zip files",
);
const examples = [
  // sample, correction, request containing original source page, request for its continuation, offset
  ["verify-04", 0, 7, 25, 233],
  ["verify-04", 0, 20, 32, 635],
  ["verify-04", 2, 14, 19, 581],
  ["verify-03", 1, 21, 27, 499],
];
const results = [];
function envelopes(id, round) {
  const row = attempts.find((r) => r.id === id && r.round === round);
  const { delivery } = row;
  const bytes = fs.readFileSync(
    path.join(root, "raw-" + row.run, delivery.id + ".zip"),
  );
  assert.equal(
    "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    delivery.digest,
  );
  const zip = new AdmZip(bytes);
  const messages = (index) =>
    JSON.parse(
      zip.readAsText(id + "/broker/request-" + index + ".effective.json"),
    ).messages;
  const parse = (message) => {
    if (message.role !== "tool") return;
    try {
      return JSON.parse(message.content);
    } catch {
      return;
    }
  };
  return { row, delivery, messages, parse };
}
for (const [id, round, sourceAt, turn, offset] of examples) {
  const { row, delivery, messages, parse } = envelopes(id, round);
  const source = messages(sourceAt);
  const page = source
    .map(parse)
    .find((p) => p?.nextRead?.offset === offset && p.content);
  assert.ok(page);
  const before = messages(turn);
  const after = messages(turn + 1);
  const denied = after.find(
    (m) =>
      parse(m)?.code === "CC_TOOL_RECOVERY_PAUSED" &&
      after.some((msg) =>
        msg.tool_calls?.some(
          (c) =>
            c.id === m.tool_call_id &&
            c.function.name === "read_file" &&
            JSON.parse(c.function.arguments).offset === offset,
        ),
      ),
  );
  assert.ok(denied);
  const call = after
    .flatMap((m) => m.tool_calls || [])
    .find((c) => c.id === denied.tool_call_id);
  const args = JSON.parse(call.function.arguments);
  assert.equal(args.encoding, undefined);
  assert.deepEqual({ ...args, encoding: "utf8" }, page.nextRead);
  const guard = new ReadFileLoopGuard();
  guard.observeVisibleMessages([]);
  guard.read(
    {
      path: args.path,
      offset: page.range.startLine,
      limit: args.limit,
      encoding: page.encoding,
    },
    { filePath: page.path, fileVersion: page.fileVersion },
    () => structuredClone(page),
  );
  guard.observeVisibleMessages(source);
  guard.observeVisibleMessages(before);
  const follows = (cursor) => guard.canFollowVisiblePage(page.path, cursor);
  assert.ok(
    follows(page.nextRead),
    "Explicit UTF-8 must match the visible confirmed cursor",
  );
  const accepted = follows(args);
  for (const change of [
    { encoding: "utf16le" },
    { offset: offset + 1 },
    { fileVersion: "stale" },
    { limit: args.limit + 1 },
    { raw: true },
  ])
    assert.equal(follows({ ...args, ...change }), false);
  guard.observeVisibleMessages([]);
  assert.equal(follows(args), false);
  results.push({
    id,
    round,
    entry: row.entry,
    artifact: delivery.id,
    turn,
    offset,
    limit: args.limit,
    original: parse(denied).code,
    accepted,
  });
}
// Reconstruct the last successful bytes in memory, without loading, writing,
// executing or printing the archived source. Only replay failed edit recovery.
const edits = [];
for (const [id, round, turns, expected] of [
  ["verify-15", 0, [64, 67, 68, 71], 83],
  ["verify-03", 1, [14, 28], 1],
  ["verify-18", 1, [33, 36], 20],
]) {
  const { row, delivery, messages, parse } = envelopes(id, round);
  const guard = new ReadFileLoopGuard();
  let file, content, version;
  for (const turn of turns) {
    const request = messages(turn + 1);
    const batch = request.findLast((m) => m.tool_calls?.length)?.tool_calls;
    const call = batch.find((c) =>
      ["write_file", "edit_file"].includes(c.function.name),
    );
    assert.ok(call);
    const reply = parse(request.find((m) => m.tool_call_id === call.id));
    const args = JSON.parse(call.function.arguments);
    if (!file) file = args.path;
    assert.equal(file, args.path);
    if (turn === turns.at(-1)) {
      assert.match(reply.error, /old_string/);
      const count = content.split(args.old_string).length - 1;
      assert.equal(count, reply.occurrences ?? 0);
      const result = guard.literalEditRecovery(
        file,
        version,
        content,
        args.old_string,
        count,
      );
      assert.equal(result.recoveryRead.offset, expected);
      assert.equal(result.recoveryRead.limit, 80);
      assert.ok(guard.canRecoverEdit(file, result.recoveryRead));
      assert.equal(
        guard.canRecoverEdit(file, {
          ...result.recoveryRead,
          fileVersion: "changed",
        }),
        false,
      );
      edits.push({
        id,
        round,
        entry: row.entry,
        artifact: delivery.id,
        turn,
        offset: expected,
        ...(result.matchLines ? { matchLines: result.matchLines } : {}),
      });
      continue;
    }
    assert.equal(reply.success, true);
    const edit =
      call.function.name === "edit_file"
        ? { content, oldString: args.old_string }
        : undefined;
    if (edit) assert.equal(content.split(args.old_string).length, 2);
    content = edit
      ? content.replace(args.old_string, () => args.new_string)
      : args.content;
    version = "local-revision-" + turn;
    guard.invalidateFile(file, version, { version, edit });
  }
}
console.log(JSON.stringify({ continuations: results, edits }, null, 2));
if (results.some((row) => !row.accepted)) process.exitCode = 1;
