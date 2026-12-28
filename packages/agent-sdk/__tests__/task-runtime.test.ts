import { describe, expect, it } from "vitest";
import { TaskRuntimeStore, redactSecrets } from "../src/task-runtime.js";
import { JsonFileTaskPersistence } from "../src/task-runtime-file.js";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("TaskRuntimeStore", () => {
  it("creates a queued task and emits a monotonic event", async () => {
    const store = new TaskRuntimeStore({ idFactory: (() => {
      let index = 0;
      return () => `id-${++index}`;
    })(), now: () => "2026-12-29T00:00:00.000Z" });
    const task = await store.createTask({ prompt: "ship it", apiKey: "hidden" }, { taskId: "task-1" });
    expect(task.state).toBe("queued");
    expect(task.events).toHaveLength(1);
    expect(task.events[0].seq).toBe(1);
    expect(task.input.apiKey).toBe("[REDACTED]");
  });

  it("rejects invalid transitions and deduplicates retries", async () => {
    const store = new TaskRuntimeStore();
    await store.createTask({}, { taskId: "task-2" });
    await expect(store.transition("task-2", "completed")).rejects.toThrow("Invalid task transition");
    const first = await store.transition("task-2", "planning", {}, { idempotencyKey: "retry-1" });
    const second = await store.transition("task-2", "planning", { changed: true }, { idempotencyKey: "retry-1" });
    expect(first.revision).toBe(second.revision);
    expect(second.events).toHaveLength(2);
  });

  it("supports continuation cursors and records verification evidence", async () => {
    const store = new TaskRuntimeStore();
    await store.createTask({}, { taskId: "task-3" });
    await store.transition("task-3", "planning");
    await store.transition("task-3", "running_tool");
    await store.recordTool("task-3", { name: "read_file", ok: true });
    await store.recordVerification("task-3", { verifier: "vitest", passed: true });
    const page = await store.readSince("task-3", 1, 2);
    expect(page.events.map((event) => event.seq)).toEqual([2, 3]);
    expect(page.hasMore).toBe(true);
    const task = await store.getTask("task-3");
    expect(task?.evidence.verifications[0].passed).toBe(true);
  });

  it("redacts nested credentials without changing ordinary values", () => {
    expect(redactSecrets({ nested: { token: "secret", value: 1 }, ok: true })).toEqual({
      nested: { token: "[REDACTED]", value: 1 },
      ok: true,
    });
  });

  it("persists snapshots atomically and restores the continuation cursor", async () => {
    const directory = await mkdtemp(join(tmpdir(), "cc-agent-runtime-"));
    try {
      const persistence = new JsonFileTaskPersistence(directory);
      const writer = new TaskRuntimeStore({ persistence });
      await writer.createTask({ prompt: "persist" }, { taskId: "persist-1" });
      await writer.transition("persist-1", "planning");

      const restored = new TaskRuntimeStore({ persistence });
      const task = await restored.getTask("persist-1");
      expect(task?.state).toBe("planning");
      expect(task?.events.at(-1)?.seq).toBe(2);
      expect((await readFile(join(directory, "persist-1.json"), "utf8")).endsWith("\n")).toBe(true);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
