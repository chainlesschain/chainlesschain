"use strict";

const { fork } = require("node:child_process");

function request(operation, args) {
  return new Promise((resolve, reject) => {
    const worker = fork(__filename, [], {
      stdio: ["inherit", "inherit", "inherit", "ipc"],
      serialization: "advanced",
    });
    let reply;
    worker.once("message", (message) => {
      reply = message;
    });
    worker.once("error", reject);
    worker.once("close", (code, signal) => {
      if (code === 0 && reply?.ok) resolve(reply.value);
      else if (code === 1 && reply?.error) reject(decodeError(reply.error));
      else
        reject(
          new Error(`VS Code ${operation} worker ended with ${signal || code}`),
        );
    });
    worker.send({ operation, args }, (error) => {
      if (error) {
        worker.kill();
        reject(error);
      }
    });
  });
}

function encodeError(value, seen = new Set()) {
  if (!value || seen.has(value)) return undefined;
  seen.add(value);
  return {
    message: value.message || String(value),
    name: value.name,
    stack: value.stack,
    code: value.code,
    stdout: value.stdout,
    stderr: value.stderr,
    cause: encodeError(value.cause, seen),
    errors: Array.isArray(value.errors)
      ? value.errors.map((entry) => encodeError(entry, seen))
      : undefined,
  };
}

function decodeError({ message, cause, errors, ...details }) {
  const error = new Error(message, { cause: cause && decodeError(cause) });
  Object.assign(error, details);
  if (errors) error.errors = errors.filter(Boolean).map(decodeError);
  return error;
}

if (require.main === module && process.connected) {
  process.once("disconnect", () => process.exit(1));
  process.once("message", async ({ operation, args }) => {
    let reply;
    try {
      const electron = require("@vscode/test-electron");
      reply = { ok: true, value: await electron[operation](...args) };
    } catch (error) {
      reply = { ok: false, error: encodeError(error) };
    }
    // A failed extractor can leave a tar subprocess waiting for input. Wait
    // for IPC to flush, then close the worker and its end of every pipe.
    process.send(reply, (error) => process.exit(error || !reply.ok ? 1 : 0));
  });
}

module.exports = {
  downloadAndUnzipVSCode: (...args) => request("downloadAndUnzipVSCode", args),
  runVSCodeCommand: (...args) => request("runVSCodeCommand", args),
};
