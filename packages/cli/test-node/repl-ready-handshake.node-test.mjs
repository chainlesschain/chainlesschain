import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execute = promisify(execFile);
const loader = new URL(
  "./fixtures/repl-ready-delayed-import-loader.mjs",
  import.meta.url,
);
const runner = fileURLToPath(
  new URL("./fixtures/repl-ready-handshake-runner.mjs", import.meta.url),
);

test(
  "fullscreen Ready accepts the first turn across delayed startup, then queues and interrupts normally",
  { timeout: 180_000 },
  async () => {
    const { stdout } = await execute(
      process.execPath,
      ["--experimental-loader", loader.href, runner],
      { timeout: 165_000, maxBuffer: 128 * 1024, windowsHide: true },
    );
    const report = JSON.parse(stdout.trim().split(/\r?\n/u).at(-1));
    assert.equal(report.result.pass, true);
    assert.equal(report.result.observedSteps, 4);
    assert.equal(report.result.processRetired, true);
    assert.equal(report.fakeModelCalls, 2);
  },
);
