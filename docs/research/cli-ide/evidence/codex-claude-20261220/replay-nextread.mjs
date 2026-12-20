// Offline, local, saved-event engineering replay. No tool execution or model calls.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

// Input is the unpacked delivery directory for run 50589462016.
// Only load the guard from a trusted CLI checkout or installed package.
const [deliveryDir, cliDir, flag] = process.argv.slice(2);
assert(
  deliveryDir && cliDir && [undefined, "--fixed"].includes(flag),
  "Usage: node replay-nextread.mjs <delivery-root> <trusted-cli-dir> [--fixed]",
);
const { ReadFileLoopGuard } = await import(
  pathToFileURL(resolve(cliDir, "src/lib/read-file-loop-guard.js")).href
);
const root = pathToFileURL(resolve(deliveryDir) + sep);
const folder = readdirSync(root).find((x) =>
  x.startsWith(
    "verify01-native-repair2-subset-delivery-darwin-vscode-verify-08-",
  ),
);
assert(folder);
const sample = new URL(folder + "/verify-08/", root);
const source = (name) => readFileSync(new URL(name, sample), "utf8");
const request = (turn) =>
  JSON.parse(source("broker/request-" + turn + ".effective.json"));
const events = source("model-stream.ndjson")
  .trim()
  .split(/\r?\n/)
  .map((line) => JSON.parse(line));
const guard = new ReadFileLoopGuard(),
  calls = new Map(),
  results = new Map();
const targets = new Set([
  "verify-followup-08.test.js",
  "session-branch-history.js",
]);
const cases = new Map([
  [31, 59],
  [55, 81],
  [57, 58],
]);
const rows = [];
let turn = 0;
for (const event of events) {
  if (event.type === "model_response_summary") {
    if (turn) guard.finishBatch();
    turn++;
    const packet = request(turn);
    guard.observeVisibleMessages(
      packet.messages.filter((m) => m.role === "tool"),
    );
    guard.startBatch();
    for (const [from, rec] of results) {
      if (turn !== from + 1) continue;
      rec.afterModelSelection = guard.canContinue(rec.file, rec.next);
    }
    if (turn > 58) break;
  }
  if (event.type === "tool_use") calls.set(event.id, event.args);
  if (event.type !== "tool_result") continue;
  const { tool, result: v, id } = event;
  const args = calls.get(id) || {};
  const wrote = tool === "edit_file" && v?.success === true;
  if (wrote) {
    const stamp = events
      .slice(events.indexOf(event) + 1)
      .find(
        (x) =>
          x.type === "tool_result" &&
          x.tool === "read_file" &&
          x.result?.path?.endsWith("verify-followup-08.test.js") &&
          x.result.fileVersion,
      )?.result;
    if (stamp) guard.invalidateFile(stamp.path, stamp.fileVersion);
  }
  if (
    tool === "read_file" &&
    v?.code === "CC_TOOL_RECOVERY_PAUSED" &&
    results.has(turn - 1)
  ) {
    const previous = results.get(turn - 1);
    const denied = request(turn + 1)
      .messages.filter((m) => m.role === "assistant")
      .flatMap((m) => m.tool_calls || [])
      .find((t) => t.id === id);
    const actual = JSON.parse(denied.function.arguments);
    if (
      actual.offset !== previous.next.offset ||
      actual.path !== previous.next.path
    )
      continue;
    rows.push({
      cursorTurn: turn - 1,
      deniedTurn: turn,
      offset: actual.offset,
      limit: actual.limit,
      sameLimit: actual.limit === previous.next.limit,
      missingKeys: Object.keys(previous.next).filter(
        (k) => !Object.hasOwn(actual, k),
      ),
      admittedActual: guard.canContinue(previous.file, actual),
      admittedFullCursor: guard.canContinue(previous.file, previous.next),
      admittedBeforeSelection: previous.beforeModelSelection,
      admittedAfterSelection: previous.afterModelSelection,
      advertised: previous.advertised,
      paused: previous.paused,
      preserved: previous.preserved,
      originalDenied: v.code === "CC_TOOL_RECOVERY_PAUSED",
      replayHint: previous.hint,
    });
    continue;
  }
  if (
    tool === "read_file" &&
    v?.readSpan &&
    !v.hashed &&
    targets.has(v.path?.split("/").pop())
  ) {
    // Reuse only the authorized page already returned. Never open a candidate as code.
    const { readRecovery, readProgress, toolTelemetryRecord, ...page } = v;
    const current = guard.read(
      args,
      { filePath: v.path, fileVersion: v.fileVersion, toolCallId: id },
      () => ({ ...page }),
      () => {
        throw new Error("Unexpected extra scan");
      },
    );
    assert.equal(
      current.readRecovery?.action,
      readRecovery?.action,
      "Unexpected guard action T" + turn,
    );
    if (cases.get(turn) === page.nextRead?.offset && cases.has(turn)) {
      results.set(turn, {
        file: v.path,
        next: page.nextRead,
        advertised:
          current.hint?.includes("call read_file with nextRead") === true,
        paused: current.readProgress?.nextReadPaused === true,
        preserved:
          JSON.stringify(current.nextRead) === JSON.stringify(page.nextRead),
        beforeModelSelection: guard.canContinue(v.path, page.nextRead),
        hint: current.hint || "",
      });
    }
  }
  guard.record(tool, v, wrote, args, id);
}
console.log(JSON.stringify(rows, null, 2));
assert.equal(rows.length, 3);
for (const row of rows) {
  assert.equal(row.admittedActual, false);
  assert.equal(row.admittedFullCursor, false);
  assert.equal(row.admittedAfterSelection, false);
  assert.equal(row.originalDenied, true);
  assert.equal(row.preserved, true);
  assert.equal(row.admittedBeforeSelection, false);
  const fixed = process.argv.includes("--fixed");
  assert.equal(row.advertised, !fixed);
  assert.equal(row.paused, fixed);
}
