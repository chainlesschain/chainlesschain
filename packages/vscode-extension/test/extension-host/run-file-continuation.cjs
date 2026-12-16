"use strict";

// Engineering replay on a local Extension Host. Accept an explicit executable
// and version so this never downloads a host or uses the user's VS Code profile.
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { runTests } = require("@vscode/test-electron");
const { resolveConfiguredRuntime } = require("./configured-runtime.cjs");

async function main(executable, version, mode) {
  assert.ok(mode === undefined || mode === "--search-compaction");
  const runtime = resolveConfiguredRuntime(resolve(executable), version);
  const { CLI_BIN, testHome } =
    await import("../../../cli/__tests__/e2e/_helpers/cli-e2e.js");
  const { createFileContinuationFixture, createSearchCompactionFixture } =
    await import("../../../cli/__tests__/e2e/_helpers/stream-file-continuation.js");
  const home = testHome("vscode-file-pages");
  const root = resolve(home.workspace, "..");
  const profile = join(root, "profile");
  const capture = join(root, "capture");
  let fixture;
  try {
    fixture = await (
      mode ? createSearchCompactionFixture : createFileContinuationFixture
    )(home.workspace);
    assert.match(fixture.baseUrl, /^http:\/\/127\.0\.0\.1:\d+(?:\/v1)?$/);
    mkdirSync(capture);
    mkdirSync(join(profile, "User"), { recursive: true });
    // Keep the host-generated session ID, permissions and duplex protocol.
    // Pin only the local endpoint, read/write tools and compaction fixture.
    const flags = [
      "--base-url",
      fixture.baseUrl,
      "--context-window",
      "32768",
      ...fixture.flags,
      "--allowed-tools",
      "read_file,write_file,search_files",
      "--no-mcp",
      "--bare",
    ];
    const windows = process.platform === "win32";
    const command = join(root, windows ? "cc.cmd" : "cc");
    const launcher = join(root, "launch-cli.mjs");
    writeFileSync(
      launcher,
      [
        "process.argv[1] = " + JSON.stringify(CLI_BIN) + ";",
        ...Object.entries(fixture.env ?? {}).map(([key, value]) =>
          value === undefined
            ? "delete process.env." + key + ";"
            : "process.env." + key + " = " + JSON.stringify(value) + ";",
        ),
        'if (process.argv[2] === "agent") process.argv.push(...' +
          JSON.stringify(flags) +
          ");",
        "await import(" + JSON.stringify(pathToFileURL(CLI_BIN).href) + ");",
      ].join("\n"),
    );
    const quote = (text) => "'" + text.replaceAll("'", "'\\''") + "'";
    writeFileSync(
      command,
      windows
        ? '@echo off\r\n"' + process.execPath + '" "' + launcher + '" %*\r\n'
        : "#!/bin/sh\nexec " +
            quote(process.execPath) +
            " " +
            quote(launcher) +
            ' "$@"\n',
      { mode: 0o700 },
    );
    writeFileSync(
      join(profile, "User/settings.json"),
      JSON.stringify({
        "chainlesschain.cli.path": command,
        "chainlesschain.chat.provider": fixture.provider,
        "chainlesschain.chat.model": "local-pages",
        "chainlesschain.chat.maxTurns": 34,
        "chainlesschain.ide.enabled": false,
        "chainlesschain.cli.managed.enabled": false,
        "update.mode": "none",
        "extensions.autoUpdate": false,
        "extensions.autoCheckUpdates": false,
        "telemetry.telemetryLevel": "off",
        "workbench.startupEditor": "none",
      }),
    );
    const env = home.env();
    for (const key of Object.keys(env)) {
      if (
        /API_KEY|TOKEN|SECRET|AUTH|NODE_OPTIONS|ELECTRON_RUN_AS_NODE|VSCODE_IPC_HOOK_CLI/i.test(
          key,
        )
      )
        env[key] = undefined;
    }
    const port =
      fixture.prompt.length > 512
        ? await require("./cdp-journey.cjs").reserveLoopbackPort()
        : null;
    await runTests({
      vscodeExecutablePath: runtime.executablePath,
      extensionDevelopmentPath: resolve(__dirname, "../.."),
      extensionTestsPath: join(__dirname, "driver/file-continuation.cjs"),
      launchArgs: [
        ...(port
          ? [
              `--remote-debugging-port=${port}`,
              "--remote-debugging-address=127.0.0.1",
              `--remote-allow-origins=http://127.0.0.1:${port}`,
            ]
          : []),
        home.workspace,
        "--user-data-dir",
        profile,
        "--extensions-dir",
        join(root, "extensions"),
        "--disable-workspace-trust",
        "--disable-updates",
        "--disable-telemetry",
        "--skip-welcome",
        "--skip-release-notes",
      ],
      extensionTestsEnv: {
        ...env,
        CHAINLESSCHAIN_HOST_DOM_TOKEN: randomBytes(32).toString("hex"),
        CHAINLESSCHAIN_VERIFY01_CAPTURE_DIR: capture,
        CC_FILE_PAGE_PROMPT: fixture.prompt,
        CC_FILE_PAGE_PROVIDER: fixture.provider,
        ...(port ? { CC_FILE_PAGE_CDP_PORT: String(port) } : {}),
        CC_MCP_TASK_AUTOWAKE: "0",
      },
    });
    const host = JSON.parse(readFileSync(join(capture, "host.json"), "utf8"));
    assert.equal(host.vscode, version);
    const details = fixture.verify();
    assert.equal(host.terminal, fixture.terminal);
    console.log(JSON.stringify({ ...host, fixture: details }));
  } catch (error) {
    console.log(fixture?.diagnostics?.());
    throw error;
  } finally {
    await fixture?.close();
    home.cleanup();
  }
}

main(...process.argv.slice(2)).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
