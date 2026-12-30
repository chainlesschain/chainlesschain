// Run after building the SDK. Local snapshots only, no model traffic.
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import {
  TaskRuntimeStore,
  JsonFileTaskPersistence,
} from "../dist/esm/index.js";

const root = await mkdtemp(join(tmpdir(), "cc-history-bench-"));
const samples = 30;
const stats = (values) => {
  values.sort((a, b) => a - b);
  const at = (p) => Number(values[Math.ceil(p * values.length) - 1].toFixed(3));
  return { p50: at(0.5), p95: at(0.95) };
};
try {
  const taskId = "bench";
  const file = join(root, taskId + ".json");
  const seed = await new TaskRuntimeStore().createTask({}, { taskId });
  const open = () =>
    new TaskRuntimeStore({ persistence: new JsonFileTaskPersistence(root) });
  const results = [];
  for (const size of [100, 1000, 10000]) {
    const events = Array.from({ length: size }, (_, i) =>
      i === 0
        ? seed.events[0]
        : {
            ...seed.events[0],
            eventId: String(i).padStart(36, "0"),
            seq: i + 1,
            type: "message.delta",
            payload: { size: 16 },
          },
    );
    const snapshot =
      JSON.stringify({ ...seed, events, revision: size, nextSeq: size + 1 }) +
      "\n";
    const cold = [],
      page = [],
      append = [];
    for (let i = -3; i < samples; i++) {
      await writeFile(file, snapshot);
      const store = open();
      const a = performance.now();
      await store.getTask(taskId);
      const b = performance.now();
      const read = await store.readSince(taskId, size - 100, 100);
      const c = performance.now();
      await store.recordEvent(taskId, "message.delta", { size: 16 });
      const d = performance.now();
      if (read.events.length !== 100 || read.hasMore)
        throw Error("Incomplete benchmark page");
      if (i >= 0) {
        cold.push(b - a);
        page.push(c - b);
        append.push(d - c);
      }
    }
    // A lower bound for a hypothetical journal. Count only serialized data,
    // excluding durability, index and lock overhead. Never use for recovery.
    let journalBytes = 0,
      rewriteBytes = 0;
    const journal = events.map((event) =>
      Buffer.byteLength(JSON.stringify(event) + "\n"),
    );
    const headerBytes = Buffer.byteLength(
      JSON.stringify({ ...seed, events: [] }) + "\n",
    );
    let bytes = headerBytes;
    for (const [i, length] of journal.entries()) {
      bytes += length - (i === 0 ? 1 : 0);
      rewriteBytes += bytes;
      journalBytes += length;
      if ((i + 1) % 500 === 0 || i === size - 1) journalBytes += bytes;
    }
    results.push({
      size,
      estimatedJournalBytes: journalBytes,
      estimatedRewriteBytes: rewriteBytes,
      loadMs: stats(cold),
      last100Ms: stats(page),
      appendMs: stats(append),
      snapshotBytes: (await stat(file)).size,
    });
  }
  console.log(
    JSON.stringify(
      {
        node: process.version,
        platform: process.platform,
        samples,
        warmup: 3,
        peakRssKiB: process.resourceUsage().maxRSS,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  await rm(root, { recursive: true, force: true });
}
