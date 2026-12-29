"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JsonFileTaskPersistence = void 0;
const node_crypto_1 = require("node:crypto");
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
/**
 * Small durable adapter for the runtime contract. The task store owns state
 * transitions and idempotency. This adapter only provides atomic JSON
 * snapshots so desktop, CLI and test hosts can choose their own storage root.
 */
class JsonFileTaskPersistence {
    directory;
    constructor(directory) {
        this.directory = directory;
    }
    async load(taskId) {
        const file = this.fileFor(taskId);
        try {
            const text = await (0, promises_1.readFile)(file, "utf8");
            return JSON.parse(text);
        }
        catch (error) {
            if (error.code === "ENOENT")
                return null;
            throw error;
        }
    }
    async save(record) {
        await (0, promises_1.mkdir)(this.directory, { recursive: true });
        const file = this.fileFor(record.taskId);
        const temporary = `${file}.${process.pid}.${(0, node_crypto_1.randomUUID)()}.tmp`;
        try {
            await (0, promises_1.writeFile)(temporary, `${JSON.stringify(record)}\n`, {
                encoding: "utf8",
                mode: 0o600,
                flag: "wx",
            });
            await (0, promises_1.rename)(temporary, file);
        }
        finally {
            await (0, promises_1.unlink)(temporary).catch(() => { });
        }
    }
    fileFor(taskId) {
        if (!/^[A-Za-z0-9._-]{1,160}$/.test(taskId)) {
            throw new Error("Invalid task id for file persistence");
        }
        return (0, node_path_1.join)(this.directory, `${taskId}.json`);
    }
}
exports.JsonFileTaskPersistence = JsonFileTaskPersistence;
