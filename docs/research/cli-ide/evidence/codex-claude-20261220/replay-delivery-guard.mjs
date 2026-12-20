// Offline counterfactual. Replay delivered observations without calling a model.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ReadFileLoopGuard } from "../../../../../packages/cli/src/lib/read-file-loop-guard.js";

const base = process.argv[2] ?? ".tmp/cc-finish-20261220/delivery-50565777962";
const source = "5a02f7c7ee2608d48d3ee9a5c9e43f280f483b27";
const samples = {
  "first-run-linux-cli":
    "53439931f5acb2bee6aeed6599a5c5cf93945a591df396770a8d1b8cddb6e554",
  "verify-04":
    "5d702c1f0172d893df0d0dbf78286d6b9ed1427f85351e95139e75c08f07cc0a",
};

for (const [sample, expected] of Object.entries(samples)) {
  const directory = join(
    base,
    `verify01-native-delivery-linux-cli-${sample}-${source}`,
    sample,
  );
  // Bind the event stream followed by every effective request in numeric order.
  const fingerprint = createHash("sha256");
  function read(name) {
    const bytes = readFileSync(join(directory, name));
    fingerprint.update(createHash("sha256").update(bytes).digest());
    return bytes.toString("utf8");
  }
  const batches = [];
  const results = new Map();
  let compactions = 0;
  let refusedReads = 0;
  for (const line of read("model-stream.ndjson").trim().split(/\r?\n/u)) {
    const event = JSON.parse(line);
    if (event.type === "compaction") compactions++;
    if (
      event.type === "tool_result" &&
      event.tool === "read_file" &&
      event.is_error
    ) {
      assert.match(event.error, /loop recovery/u);
      refusedReads++;
    }
    if (event.type === "model_response_summary") batches.push([]);
    if (event.type === "tool_use") batches.at(-1).push(event);
    if (event.type === "tool_result") results.set(event.id, event.result);
  }
  assert.equal(batches.length, 72);
  const guard = new ReadFileLoopGuard();
  const originalPauses = [],
    replayPauses = [],
    reminders = [],
    writeCalls = [],
    stalls = [];
  for (const [index, calls] of batches.entries()) {
    const turn = index + 1;
    const packet = JSON.parse(read(`broker/request-${turn}.effective.json`));
    const tools = new Set((packet.tools ?? []).map((t) => t.function.name));
    if (sample === "first-run-linux-cli") {
      const messages = JSON.stringify(packet.messages);
      assert.ok(
        messages.includes("packages/cli/__tests__/verify-followup-04.test.js"),
      );
      assert.equal(tools.has("write_file"), turn < 72);
      assert.equal(tools.has("edit_file"), turn < 72);
      if (turn === 67 || turn === 71)
        assert.match(messages, /Save a complete draft/u);
      if (turn === 71) assert.match(messages, /last opportunity to use tools/u);
      if (turn === 72) assert.equal(tools.size, 0);
    }
    if (tools.has("write_file") && !tools.has("search_files"))
      originalPauses.push(turn);
    const paused = guard.takeRecoveryTurn();
    if (paused) replayPauses.push(turn);
    // The last two requests are reserved for the delivery checkpoint and status.
    if (
      !paused &&
      turn <= batches.length - 2 &&
      guard.recoveryHint?.includes("reviewable part")
    )
      reminders.push(turn);
    guard.observeVisibleMessages(
      packet.messages.filter((m) => m.role === "tool"),
    );
    guard.startBatch();
    for (const call of calls) {
      const mutation = ["write_file", "edit_file", "edit_file_hashed"].includes(
        call.tool,
      );
      if (mutation) writeCalls.push(turn);
      guard.record(
        call.tool,
        results.get(call.id),
        mutation,
        call.args,
        call.id,
      );
    }
    guard.finishBatch();
    if (guard.stalled) stalls.push(turn);
  }
  assert.equal(fingerprint.digest("hex"), expected);
  if (sample === "first-run-linux-cli") {
    assert.equal(compactions, 32);
    assert.equal(refusedReads, 14);
    assert.equal(
      batches.flat().filter((c) => c.tool === "read_file").length,
      112,
    );
    assert.equal(
      batches.flat().filter((c) => c.tool === "search_files").length,
      145,
    );
    assert.deepEqual(writeCalls, []);
    assert.deepEqual(batches.slice(-2), [[], []]);
  }
  assert.deepEqual(replayPauses, originalPauses);
  assert.deepEqual(stalls, []);
  assert.ok(reminders.length > 0);
  console.log(
    JSON.stringify({
      sample,
      turns: batches.length,
      compactions,
      refusedReads,
      writeCalls,
      originalPauses,
      replayPauses,
      reminders,
      stalls,
    }),
  );
}
