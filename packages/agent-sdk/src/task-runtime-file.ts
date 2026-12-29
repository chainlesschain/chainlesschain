import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { TaskPersistence, TaskRecord } from "./task-runtime.js";

/**
 * Small durable adapter for the runtime contract. The task store owns state
 * transitions and idempotency. This adapter only provides atomic JSON
 * snapshots so desktop, CLI and test hosts can choose their own storage root.
 */
export class JsonFileTaskPersistence implements TaskPersistence {
  constructor(private readonly directory: string) {}

  async load(taskId: string): Promise<TaskRecord | null> {
    const file = this.fileFor(taskId);
    try {
      const text = await readFile(file, "utf8");
      return JSON.parse(text) as TaskRecord;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async save(record: TaskRecord): Promise<void> {
    await mkdir(this.directory, { recursive: true });
    const file = this.fileFor(record.taskId);
    const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, `${JSON.stringify(record)}\n`, {
        encoding: "utf8",
        mode: 0o600,
        flag: "wx",
      });
      await rename(temporary, file);
    } finally {
      await unlink(temporary).catch(() => {});
    }
  }

  private fileFor(taskId: string): string {
    if (!/^[A-Za-z0-9._-]{1,160}$/.test(taskId)) {
      throw new Error("Invalid task id for file persistence");
    }
    return join(this.directory, `${taskId}.json`);
  }
}
