"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JsonFileTaskPersistence = void 0;
const node_crypto_1 = require("node:crypto");
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const task_runtime_js_1 = require("./task-runtime.js");
/** Local filesystem only. Atomic replacement plus a guarded compare-and-swap. */
class JsonFileTaskPersistence {
    directory;
    options;
    immutableInput = true;
    readOnly;
    owner = (0, node_crypto_1.randomUUID)();
    constructor(directory, options = {}) {
        this.directory = directory;
        this.options = options;
        this.readOnly = options.readOnly === true;
        if (options.leaseMs !== undefined &&
            (!Number.isSafeInteger(options.leaseMs) || options.leaseMs < 0))
            throw Error("Invalid task writer lease");
    }
    async load(taskId) {
        const snapshot = await this.snapshot(taskId);
        if (snapshot)
            delete snapshot.writerLease;
        return snapshot;
    }
    async snapshot(taskId) {
        const file = this.fileFor(taskId);
        let text;
        try {
            text = await (0, promises_1.readFile)(file, "utf8");
        }
        catch (error) {
            if (error.code === "ENOENT")
                return null;
            throw error;
        }
        const record = JSON.parse(text);
        if (!record ||
            record.taskId !== taskId ||
            !task_runtime_js_1.TASK_STATES.includes(record.state) ||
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
            record.events.some((event, i) => !event ||
                !event.eventId ||
                event.taskId !== taskId ||
                event.seq !== i + 1))
            throw Error("Incomplete or invalid task snapshot");
        return record;
    }
    async save(record, expectedRevision) {
        if (this.readOnly)
            throw Error("Read-only task observer");
        const file = this.fileFor(record.taskId);
        await (0, promises_1.mkdir)(this.directory, { recursive: true, mode: 0o700 });
        const lock = file + ".lock";
        const marker = process.pid + "-" + (0, node_crypto_1.randomUUID)();
        const temporary = file + "." + marker + ".tmp";
        await this.acquire(lock, marker);
        try {
            const previous = await this.snapshot(record.taskId);
            const base = expectedRevision ?? record.revision - 1;
            const now = (this.options.now ?? Date.now)();
            if (previous
                ? previous.revision !== base ||
                    previous.events[0].eventId !== record.events[0]?.eventId ||
                    previous.events.at(-1)?.eventId !== record.events[base - 1]?.eventId
                : base !== 0)
                throw Error("Stale task snapshot. Reopen and verify the latest revision.");
            if (previous?.writerLease &&
                previous.writerLease.owner !== this.owner &&
                previous.writerLease.until > now)
                throw Error("Task writer lease active. Open read-only or wait for expiry.");
            const snapshot = { ...record };
            if (this.options.leaseMs)
                snapshot.writerLease = {
                    owner: this.owner,
                    until: now + this.options.leaseMs,
                };
            await (0, promises_1.writeFile)(temporary, JSON.stringify(snapshot) + "\n", {
                encoding: "utf8",
                mode: 0o600,
                flag: "wx",
            });
            await (0, promises_1.rename)(temporary, file);
        }
        finally {
            await (0, promises_1.unlink)(temporary).catch(() => { });
            await this.release(lock, marker);
        }
    }
    // Publish a non-empty directory atomically. A dead owner's unique marker
    // prevents a competing reclaimer from removing a replacement writer's lock.
    async acquire(lock, marker) {
        const stage = lock + "." + marker;
        await (0, promises_1.mkdir)(stage, { mode: 0o700 });
        try {
            await (0, promises_1.writeFile)((0, node_path_1.join)(stage, marker), "", { flag: "wx", mode: 0o600 });
            for (let attempt = 0; attempt < 2; attempt++) {
                try {
                    await (0, promises_1.rename)(stage, lock);
                    return;
                }
                catch (error) {
                    if (!["EEXIST", "ENOTEMPTY", "EPERM", "EACCES"].includes(error.code ?? ""))
                        throw error;
                    const entries = await (0, promises_1.readdir)(lock);
                    if (!entries.length) {
                        // A process may have exited after removing its marker. rmdir cannot remove a live non-empty lock.
                        await (0, promises_1.rmdir)(lock).catch(() => { });
                        continue;
                    }
                    if (entries.length !== 1 ||
                        !/^[1-9]\d*-[a-f0-9-]{36}$/.test(entries[0]))
                        throw Error("Invalid task writer lock");
                    try {
                        process.kill(Number(entries[0].split("-")[0]), 0);
                    }
                    catch (e) {
                        if (e.code === "ESRCH") {
                            await this.release(lock, entries[0]);
                            continue;
                        }
                    }
                    throw Error("Task writer busy. Refresh before retrying.");
                }
            }
            throw Error("Task writer changed during recovery");
        }
        finally {
            await this.release(stage, marker);
        }
    }
    async release(lock, marker) {
        try {
            await (0, promises_1.unlink)((0, node_path_1.join)(lock, marker));
        }
        catch {
            return;
        }
        await (0, promises_1.rmdir)(lock).catch(() => { });
    }
    fileFor(taskId) {
        if (!/^[A-Za-z0-9._-]{1,160}$/.test(taskId))
            throw Error("Invalid task id for file persistence");
        return (0, node_path_1.join)(this.directory, taskId + ".json");
    }
}
exports.JsonFileTaskPersistence = JsonFileTaskPersistence;
