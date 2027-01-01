#!/usr/bin/env node
// Synthetic only. Seed identical valid rows outside the timed section, then
// measure the public, verified runtime projection across all local adapters.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import {
  MemoryRolloutStore,
  JsonlRolloutStore,
} from "../src/lib/app-server/rollout-store.js";
import { SqliteRolloutStore } from "../src/lib/app-server/sqlite-rollout-store.js";
import { readRuntimePage } from "../src/lib/app-server/runtime-page.js";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-runtime-read-"));
const timings = [];
try {
  for (const n of [10, 100, 1000, 10000]) {
    const threadId = "test-" + n;
    const memory = new MemoryRolloutStore();
    memory.start({ threadId });
    for (let i = 1; i < n; i++)
      memory.append({
        threadId,
        eventType: [
          "approval.requested",
          "tool.requested",
          "tool.result",
          "turn.compacted",
        ][i % 4],
        approvalId: "a" + Math.floor(i / 4),
        toolUseId: "t" + Math.floor(i / 4),
        payload: { private: "redaction marker" },
      });
    const rows = memory.read(threadId, { limit: n });
    const lines = rows.map((r) => JSON.stringify(r));
    const jsonl = new JsonlRolloutStore({ directory: temp });
    fs.writeFileSync(jsonl._file(threadId), lines.join("\n") + "\n", {
      flag: "wx",
    });
    const sqlite = new SqliteRolloutStore({
      filename: path.join(temp, threadId + ".db"),
    });
    try {
      const insert = sqlite.db.prepare(
        "INSERT INTO cc_rollout_events (thread_id,event_seq,idempotency_key,event_json) VALUES(?,?,?,?)",
      );
      sqlite.db.exec("BEGIN");
      for (const [i, r] of rows.entries())
        insert.run(threadId, r.event_seq, r.idempotency_key, lines[i]);
      sqlite.db.exec("COMMIT");
      const options = { afterEventSeq: Math.max(0, n - 20), limit: 20 };
      const expected = readRuntimePage(memory, threadId, options);
      assert.equal(expected.events.at(-1).sequence, n);
      assert.equal(expected.events.at(-1).eventId, rows.at(-1).hash);
      assert.ok(!JSON.stringify(expected).includes("redaction marker"));
      const timing = { rows: n };
      for (const [name, store] of Object.entries({ memory, jsonl, sqlite })) {
        const durations = [];
        for (let sample = 0; sample < 4; sample++) {
          const start = performance.now();
          const page = readRuntimePage(store, threadId, options);
          const elapsed = performance.now() - start;
          assert.deepEqual(page, expected);
          if (sample) durations.push(elapsed);
        }
        timing[name] = Number(durations.sort((a, b) => a - b)[1].toFixed(2));
      }
      timings.push(timing);
    } finally {
      sqlite.close();
    }
  }
  console.log(
    JSON.stringify(
      { node: process.version, platform: process.platform, medianMs: timings },
      null,
      2,
    ),
  );
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
