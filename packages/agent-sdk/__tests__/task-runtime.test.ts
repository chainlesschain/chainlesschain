import { describe, expect, it, vi } from "vitest";
import fileSystem, { writeFile as writeSnapshot } from "node:fs/promises";
import { TaskRuntimeStore, redactSecrets } from "../src/task-runtime.js";
import { JsonFileTaskPersistence } from "../src/task-runtime-file.js";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, writeFile: vi.fn(actual.writeFile) };
});

describe("TaskRuntimeStore", () => {
  it("creates a queued task and emits a monotonic event", async () => {
    const store = new TaskRuntimeStore({
      idFactory: (() => {
        let index = 0;
        return () => `id-${++index}`;
      })(),
      now: () => "2026-12-29T00:00:00.000Z",
    });
    const task = await store.createTask(
      { prompt: "ship it", apiKey: "hidden" },
      { taskId: "task-1" },
    );
    expect(task.state).toBe("queued");
    expect(task.events).toHaveLength(1);
    expect(task.events[0].seq).toBe(1);
    expect(task.input.apiKey).toBe("[REDACTED]");
  });

  it("rejects invalid transitions and deduplicates retries", async () => {
    const store = new TaskRuntimeStore();
    await store.createTask({}, { taskId: "task-2" });
    await expect(store.transition("task-2", "completed")).rejects.toThrow(
      "Invalid task transition",
    );
    const first = await store.transition(
      "task-2",
      "planning",
      {},
      { idempotencyKey: "retry-1" },
    );
    const second = await store.transition(
      "task-2",
      "planning",
      { changed: true },
      { idempotencyKey: "retry-1" },
    );
    expect(first.revision).toBe(second.revision);
    expect(second.events).toHaveLength(2);
  });

  it("supports continuation cursors and records verification evidence", async () => {
    const store = new TaskRuntimeStore();
    await store.createTask({}, { taskId: "task-3" });
    await store.transition("task-3", "planning");
    await store.transition("task-3", "running_tool");
    await store.recordTool("task-3", { name: "read_file", ok: true });
    await store.recordVerification("task-3", {
      verifier: "vitest",
      passed: true,
    });
    const page = await store.readSince("task-3", 1, 2);
    expect(page.events.map((event) => event.seq)).toEqual([2, 3]);
    expect(page.hasMore).toBe(true);
    const task = await store.getTask("task-3");
    expect(task?.evidence.verifications[0].passed).toBe(true);
  });

  it("redacts nested credentials without changing ordinary values", () => {
    expect(
      redactSecrets({ nested: { token: "secret", value: 1 }, ok: true }),
    ).toEqual({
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
      expect(
        (await readFile(join(directory, "persist-1.json"), "utf8")).endsWith(
          "\n",
        ),
      ).toBe(true);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
  it("serializes writes, retains numeric usage and deduplicates concurrent tools", async () => {
    const store = new TaskRuntimeStore();
    const id = "parallel";
    await store.createTask({}, { taskId: id });
    await Promise.all([
      store.recordUsage(id, { inputTokens: 4, outputTokens: 5 }),
      ...Array.from({ length: 3 }, () =>
        store.recordTool(id, {
          name: "read",
          ok: true,
          idempotencyKey: "same",
        }),
      ),
      store.recordVerification(id, { verifier: "test", passed: true }),
    ]);
    const task = await store.getTask(id);
    expect(task?.events.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
    expect(task?.evidence.tools).toHaveLength(1);
    expect(task?.evidence.usage.inputTokens).toEqual(4);
  });
  it("does not acknowledge failed persistence", async () => {
    let fail = false;
    const store = new TaskRuntimeStore({
      persistence: {
        async load() {
          return null;
        },
        async save() {
          if (fail) throw Error("disk");
        },
      },
    });
    await store.createTask({}, { taskId: "disk" });
    fail = true;
    await expect(store.transition("disk", "planning")).rejects.toThrow("disk");
    expect((await store.getTask("disk"))?.state).toEqual("queued");
  });
  it("retains interruptions through resume and cancellation", async () => {
    const store = new TaskRuntimeStore();
    await store.createTask({}, { taskId: "retry" });
    await store.transition("retry", "blocked_external", {
      stage: "provider",
      reason: "timeout",
    });
    await store.transition("retry", "planning");
    const result = await store.transition("retry", "cancelled");
    expect(result.evidence.externalInterruptions[0].stage).toBe("provider");
    expect(result.events.at(-1)?.type).toBe("task.cancelled");
  });
});

describe("durable history", () => {
  it("fences expired writers and rejects damaged snapshots before export", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cc-lease-"));
    try {
      let now = 100;
      const open = () =>
        new TaskRuntimeStore({
          persistence: new JsonFileTaskPersistence(dir, {
            now: () => now,
            leaseMs: 50,
          }),
        });
      const first = open(),
        second = open();
      await first.createTask({}, { taskId: "x" });
      await expect(second.transition("x", "planning")).rejects.toThrow(
        /lease active/,
      );
      now = 151;
      await second.transition("x", "planning");
      await expect(first.transition("x", "paused")).rejects.toThrow(/Stale/);
      await first.refresh("x");
      expect((await first.getTask("x"))?.state).toBe("planning");
      const { writeFile } = await import("node:fs/promises");
      const damaged = (await second.getTask("x"))!;
      damaged.events[1].seq = 8;
      await writeFile(join(dir, "x.json"), JSON.stringify(damaged));
      await expect(open().exportHistory("x")).rejects.toThrow(/invalid/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  it("does not count cumulative or unknown usage as incremental", async () => {
    const store = new TaskRuntimeStore();
    await store.createTask({}, { taskId: "usage" });
    await store.recordUsage(
      "usage",
      { inputTokens: 4, outputTokens: 2 },
      { scope: "delta", idempotencyKey: "a" },
    );
    await store.recordUsage(
      "usage",
      { inputTokens: 4, outputTokens: 2 },
      { scope: "delta", idempotencyKey: "a" },
    );
    await store.recordUsage(
      "usage",
      { inputTokens: 10 },
      { scope: "cumulative" },
    );
    await store.recordUsage("usage", { inputTokens: NaN, outputTokens: -1 });
    expect((await store.getTask("usage"))?.evidence).toMatchObject({
      usage: {},
      totalUsage: { inputTokens: 4, outputTokens: 2 },
    });
    expect(
      Object.keys((await store.getTask("usage"))!.evidence.usage),
    ).toHaveLength(0);
  });
  it("reports an invalid cursor and refuses incomplete export", async () => {
    const s = new TaskRuntimeStore();
    await s.createTask({}, { taskId: "x" });
    expect(await s.readSince("x", 999)).toMatchObject({
      highWatermark: 1,
      invalidCursor: "ahead",
      nextCursor: 999,
    });
    expect(await s.readSince("x", 0, 10, "wrong")).toMatchObject({
      invalidCursor: "generation",
    });
    const p = await s.readSince("x", 0);
    expect(p.generation).toBe(p.events[0].eventId);
    expect(await s.exportHistory("x", p.generation)).toEqual(p.events);
    await expect(s.exportHistory("x", "wrong")).rejects.toThrow(/generation/);
  });
  it("recovers from a dead writer and serializes competing writers on the same revision", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cc-lock-"));
    try {
      const { mkdir, writeFile } = await import("node:fs/promises");
      const { spawnSync } = await import("node:child_process");
      const { randomUUID } = await import("node:crypto");
      const exited = spawnSync(process.execPath, ["-e", "process.exit(0)"]);
      expect(exited.status).toBe(0);
      const open = () =>
        new TaskRuntimeStore({ persistence: new JsonFileTaskPersistence(dir) });
      const a = open(),
        b = open();
      await a.createTask({}, { taskId: "x" });
      const lock = join(dir, "x.json.lock");
      await mkdir(lock);
      await writeFile(join(lock, exited.pid + "-" + randomUUID()), "");
      await a.transition("x", "planning");
      await b.getTask("x");
      const attempts = await Promise.allSettled([
        a.transition("x", "paused"),
        b.transition("x", "completed"),
      ]);
      expect(attempts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(await open().exportHistory("x")).toHaveLength(3);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  it("preserves the last committed file on ENOSPC and releases the writer lock", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cc-space-"));
    const writeFile = fileSystem.writeFile;
    const open = () =>
      new TaskRuntimeStore({ persistence: new JsonFileTaskPersistence(dir) });
    try {
      const store = open();
      await store.createTask({}, { taskId: "x" });
      const original = await readFile(join(dir, "x.json"), "utf8");
      const write = vi
        .mocked(writeSnapshot)
        .mockImplementation(async (path, data, options) => {
          if (
            String(path).startsWith(join(dir, "x.json.")) &&
            String(path).endsWith(".tmp")
          ) {
            await writeFile(path, "partial", options);
            throw Object.assign(Error("No space left"), { code: "ENOSPC" });
          }
          return writeFile(path, data, options);
        });
      try {
        await expect(store.transition("x", "planning")).rejects.toMatchObject({
          code: "ENOSPC",
        });
      } finally {
        write.mockReset();
      }
      expect(await readFile(join(dir, "x.json"), "utf8")).toBe(original);
      expect((await open().getTask("x"))?.state).toBe("queued");
      expect(await fileSystem.readdir(dir)).toEqual(["x.json"]);
      await store.transition("x", "planning");
      expect((await open().getTask("x"))?.state).toBe("planning");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  it("rejects stale writes and allows fresh read-only observation", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cc-stale-"));
    try {
      const open = (readOnly = false) =>
        new TaskRuntimeStore({
          persistence: new JsonFileTaskPersistence(dir, { readOnly }),
        });
      const a = open(),
        b = open(),
        observer = open(true);
      await a.createTask({}, { taskId: "x" });
      await b.getTask("x");
      await observer.getTask("x");
      await a.transition("x", "planning");
      await expect(b.transition("x", "paused")).rejects.toThrow(/stale/i);
      expect(
        (await observer.readSince("x", 1)).events.map((e) => e.type),
      ).toEqual(["plan.ready"]);
      await expect(observer.transition("x", "paused")).rejects.toThrow(
        /read.only/i,
      );
      expect((await open().getTask("x"))?.state).toBe("planning");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
