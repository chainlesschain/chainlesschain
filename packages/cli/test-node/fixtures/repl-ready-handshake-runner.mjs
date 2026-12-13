import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";

const loader = new URL(
  "./repl-ready-delayed-import-loader.mjs",
  import.meta.url,
);
process.env.NODE_OPTIONS = [
  process.env.NODE_OPTIONS,
  `--experimental-loader=${loader.href}`,
]
  .filter(Boolean)
  .join(" ");
process.env.CC_CLI_RELIABILITY_DEBUG = "1";
const { startFakeOllama, fullscreenTerminalProbe } =
  await import("../../scripts/cli-reliability-soak.mjs?repl-ready-regression");
const pty = await import("node-pty");
const home = mkdtempSync(join(tmpdir(), "cc-repl-ready-"));
const server = await startFakeOllama();
let result;
try {
  result = await fullscreenTerminalProbe(
    pty,
    server.baseUrl,
    home,
    process.platform === "win32" ? { useConpty: true, useConptyDll: true } : {},
    [
      [/Ready/u, "TTY-HOLD-TURN\r"],
      [/TTY-HOLDING/u, "TTY-QUEUED-TURN\r"],
      [/(?:queued \(1\)|1 queued)/u, "\x1b"],
      [/TTY-QUEUED-DONE/u, "/exit\r"],
    ],
  );
} finally {
  server.server.closeAllConnections();
  await new Promise((resolve) => server.server.close(resolve));
  if (result?.processRetired) {
    assert(resolve(home).startsWith(resolve(tmpdir()) + sep));
    assert(basename(home).startsWith("cc-repl-ready-"));
    rmSync(home, { recursive: true, force: true });
  }
}
console.log(JSON.stringify({ result, fakeModelCalls: server.calls() }));
assert.equal(result.pass, true, "first input after Ready must not be dropped");
assert.equal(result.observedSteps, 4);
assert.equal(result.exitCode, 0);
assert.equal(result.processRetired, true);
assert.equal(server.calls(), 2);
// node-pty can retain its own native handle after verified child retirement.
process.exit(0);
