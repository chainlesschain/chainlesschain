import { randomUUID } from "node:crypto";
import {
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
  readdir,
  rmdir,
} from "node:fs/promises";
import { join } from "node:path";
import {
  TASK_STATES,
  type TaskPersistence,
  type TaskRecord,
} from "./task-runtime.js";

export interface TaskFileOptions {
  readOnly?: boolean;
  /** Optional hold between writes. A stale revision can never take over. */
  leaseMs?: number;
  now?: () => number;
}

type Snapshot = TaskRecord & { writerLease?: { owner: string; until: number } };

/** Local filesystem only. Atomic replacement plus a guarded compare-and-swap. */
export class JsonFileTaskPersistence implements TaskPersistence {
  readonly immutableInput = true;
  readonly readOnly: boolean;
  private readonly owner = randomUUID();
  constructor(
    private readonly directory: string,
    private readonly options: TaskFileOptions = {},
  ) {
    this.readOnly = options.readOnly === true;
    if (
      options.leaseMs !== undefined &&
      (!Number.isSafeInteger(options.leaseMs) || options.leaseMs < 0)
    )
      throw Error("Invalid task writer lease");
  }

  async load(taskId: string): Promise<TaskRecord | null> {
    const snapshot = await this.snapshot(taskId);
    if (snapshot) delete snapshot.writerLease;
    return snapshot;
  }

  private async snapshot(taskId: string): Promise<Snapshot | null> {
    const file = this.fileFor(taskId);
    let text: string;
    try {
      text = await readFile(file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
    const record = JSON.parse(text) as Snapshot;
    if (
      !record ||
      record.taskId !== taskId ||
      !TASK_STATES.includes(record.state) ||
      !Array.isArray(record.events) ||
      record.events.length === 0 ||
      record.events[0]?.type !== "task.created" ||
      !Array.isArray(record.evidence?.tools) ||
      !Array.isArray(record.evidence?.verifications) ||
      !Array.isArray(record.evidence?.externalInterruptions) ||
      (record.writerLease !== undefined &&
        (!record.writerLease ||
          typeof record.writerLease.owner !== "string" ||
          !Number.isSafeInteger(record.writerLease.until))) ||
      record.revision !== record.events.length ||
      record.nextSeq !== record.revision + 1 ||
      record.events.some(
        (event, i) =>
          !event ||
          !event.eventId ||
          event.taskId !== taskId ||
          event.seq !== i + 1,
      )
    )
      throw Error("Incomplete or invalid task snapshot");
    return record;
  }

  async save(record: TaskRecord, expectedRevision?: number): Promise<void> {
    if (this.readOnly) throw Error("Read-only task observer");
    const file = this.fileFor(record.taskId);
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const lock = file + ".lock";
    const marker = process.pid + "-" + randomUUID();
    const temporary = file + "." + marker + ".tmp";
    await this.acquire(lock, marker);
    try {
      const previous = await this.snapshot(record.taskId);
      const base = expectedRevision ?? record.revision - 1;
      const now = (this.options.now ?? Date.now)();
      if (
        previous
          ? previous.revision !== base ||
            previous.events[0].eventId !== record.events[0]?.eventId ||
            previous.events.at(-1)?.eventId !== record.events[base - 1]?.eventId
          : base !== 0
      )
        throw Error(
          "Stale task snapshot. Reopen and verify the latest revision.",
        );
      if (
        previous?.writerLease &&
        previous.writerLease.owner !== this.owner &&
        previous.writerLease.until > now
      )
        throw Error(
          "Task writer lease active. Open read-only or wait for expiry.",
        );
      const snapshot: Snapshot = { ...record };
      if (this.options.leaseMs)
        snapshot.writerLease = {
          owner: this.owner,
          until: now + this.options.leaseMs,
        };
      await writeFile(temporary, JSON.stringify(snapshot) + "\n", {
        encoding: "utf8",
        mode: 0o600,
        flag: "wx",
      });
      await rename(temporary, file);
    } finally {
      await unlink(temporary).catch(() => {});
      await this.release(lock, marker);
    }
  }

  // Publish a non-empty directory atomically. A dead owner's unique marker
  // prevents a competing reclaimer from removing a replacement writer's lock.
  private async acquire(lock: string, marker: string) {
    const stage = lock + "." + marker;
    await mkdir(stage, { mode: 0o700 });
    try {
      await writeFile(join(stage, marker), "", { flag: "wx", mode: 0o600 });
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await rename(stage, lock);
          return;
        } catch (error) {
          if (
            !["EEXIST", "ENOTEMPTY", "EPERM", "EACCES"].includes(
              (error as NodeJS.ErrnoException).code ?? "",
            )
          )
            throw error;
          const entries = await readdir(lock);
          if (!entries.length) {
            // A process may have exited after removing its marker. rmdir cannot remove a live non-empty lock.
            await rmdir(lock).catch(() => {});
            continue;
          }
          if (
            entries.length !== 1 ||
            !/^[1-9]\d*-[a-f0-9-]{36}$/.test(entries[0])
          )
            throw Error("Invalid task writer lock");
          try {
            process.kill(Number(entries[0].split("-")[0]), 0);
          } catch (e) {
            if ((e as NodeJS.ErrnoException).code === "ESRCH") {
              await this.release(lock, entries[0]);
              continue;
            }
          }
          throw Error("Task writer busy. Refresh before retrying.");
        }
      }
      throw Error("Task writer changed during recovery");
    } finally {
      await this.release(stage, marker);
    }
  }

  private async release(lock: string, marker: string) {
    try {
      await unlink(join(lock, marker));
    } catch {
      return;
    }
    await rmdir(lock).catch(() => {});
  }

  private fileFor(taskId: string) {
    if (!/^[A-Za-z0-9._-]{1,160}$/.test(taskId))
      throw Error("Invalid task id for file persistence");
    return join(this.directory, taskId + ".json");
  }
}
