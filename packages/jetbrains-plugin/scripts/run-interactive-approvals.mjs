// Run after gradlew testClasses with the Kotlin stdlib jar as the first argument.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { CLI_BIN, testHome } from "../../cli/__tests__/e2e/_helpers/cli-e2e.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const classes = ["java/main", "kotlin/main", "java/test"].map((dir) =>
  join(root, "build/classes", dir),
);
const classpath = [...classes, resolve(process.argv[2])].join(delimiter);
const java = process.env.JAVA_HOME
  ? join(process.env.JAVA_HOME, "bin/java")
  : "java";
const run = promisify(execFile);
const t = testHome("jetbrains-approvals");
let scenario, sawTool;
const provider = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const messages = JSON.parse(body || "{}").messages ?? [];
  sawTool ||= messages.some((m) => m.role === "tool");
  const message = { role: "assistant", content: sawTool ? "done" : "" };
  if (!sawTool) {
    message.tool_calls = [
      {
        id: "write-marker",
        type: "function",
        function: {
          name: "write_file",
          arguments: JSON.stringify({
            path: scenario + ".txt",
            content: "approved",
          }),
        },
      },
    ];
  }
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ message }));
});
try {
  const win = process.platform === "win32";
  const shim = join(t.configHome, win ? "cc.cmd" : "cc");
  // Simulate an older binary rejecting just the probe. All turns still run the source CLI.
  writeFileSync(
    shim,
    win
      ? '@echo off\r\nif "%APPROVAL_LEGACY%"=="1" if "%~2"=="--capabilities" exit /b 2\r\n"%APPROVAL_NODE%" "%APPROVAL_CLI%" %*\r\n'
      : '#!/bin/sh\nif [ "$APPROVAL_LEGACY" = "1" ] && [ "$2" = "--capabilities" ]; then exit 2; fi\nexec "$APPROVAL_NODE" "$APPROVAL_CLI" "$@"\n',
    { mode: 0o700 },
  );
  await new Promise((ready) => provider.listen(0, "127.0.0.1", ready));
  const url = "http://127.0.0.1:" + provider.address().port;
  mkdirSync(join(t.workspace, ".claude"));
  for (scenario of [
    "acceptOnce",
    "decline",
    "mismatch",
    "deny",
    "allow",
    "legacy",
    "noninteractive",
  ]) {
    const rule = ["deny", "allow"].includes(scenario) ? scenario : "ask";
    writeFileSync(
      join(t.workspace, ".claude/settings.json"),
      JSON.stringify({ permissions: { [rule]: ["Write"] } }),
    );
    sawTool = false;
    await run(
      java,
      [
        "-cp",
        classpath,
        "com.chainlesschain.ide.InteractiveApprovalSmokeMain",
        t.workspace,
        shim,
        url,
        scenario,
      ],
      {
        cwd: root,
        timeout: 60000,
        windowsHide: true,
        env: t.env({
          APPDATA: t.configHome,
          XDG_CONFIG_HOME: t.configHome,
          APPROVAL_NODE: process.execPath,
          APPROVAL_CLI: CLI_BIN,
          APPROVAL_LEGACY: scenario === "legacy" ? "1" : "0",
          CC_APPROVAL_TIMEOUT_MS: "10000",
        }),
      },
    );
    assert.ok(sawTool, scenario + " did not deliver a tool result");
    const target = join(t.workspace, scenario + ".txt");
    if (["acceptOnce", "allow"].includes(scenario)) {
      assert.equal(readFileSync(target, "utf8"), "approved");
    } else {
      assert.equal(existsSync(target), false);
    }
    console.log("JetBrains approval OK", scenario);
  }
} finally {
  provider.closeAllConnections();
  await new Promise((done) => provider.close(done));
  t.cleanup();
}
