"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { createInterface } = require("node:readline");
const vscode = require("vscode");
const {
  CHAT_VIEW_FOCUS_COMMAND,
  activateMacHostWindow,
  requestChatViewForDomJourney,
  withTimeout,
} = require("./view-control.cjs");
const { runDomRelayJourney } = require("./dom-relay-journey.cjs");
const { runMultiWindowJourney } = require("./multi-window.cjs");

const EXTENSION_ID = "chainlesschain.chainlesschain-ide";
// Cold ARM64 macOS hosts can spend more than 30 seconds activating the first
// installed VSIX while the stable Workbench initializes its extension graph.
// Keep this bounded, but leave enough room for the exact activation to finish.
// Activation includes the fail-closed Windows lockfile publisher. Its cold
// PowerShell/ACL path has a 60s internal deadline, so this outer guard must not
// expire first and hide the publisher's actionable diagnostic.
const EXTENSION_ACTIVATION_TIMEOUT_MS = 90_000;
const REQUIRED_COMMANDS = [
  "chainlesschain.ide.showStatus",
  "chainlesschain.complete.trigger",
  "chainlesschain.cli.installManaged",
  "chainlesschain.chat.newConversation",
  "chainlesschain.diff.accept",
  "chainlesschain.diff.reject",
  "chainlesschain.plan.approve",
  "chainlesschain.plan.requestChanges",
  "chainlesschain.plan.regenerate",
  "chainlesschain.plan.reject",
  "chainlesschain.preview.start",
  "chainlesschain.preview.stop",
  "chainlesschain.sessions.workbench",
  "chainlesschain.automation.center",
  "chainlesschain.session.prStatus",
  "chainlesschain.background.agents",
  "chainlesschain.tasks.status",
  "chainlesschain.remote.control",
  "chainlesschain.remote.doctor",
  CHAT_VIEW_FOCUS_COMMAND,
];

function normalizeForCompare(value) {
  const resolved = path.resolve(value);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function assertPathInside(child, parent) {
  const relative = path.relative(
    normalizeForCompare(parent),
    normalizeForCompare(child),
  );
  assert.ok(
    relative && !relative.startsWith("..") && !path.isAbsolute(relative),
    `expected installed extension path ${child} to be inside ${parent}`,
  );
}

function readExpectedWorkspaceFolders(rawValue, primaryWorkspaceDir) {
  let workspaceFolders;
  try {
    workspaceFolders = JSON.parse(rawValue || "");
  } catch (error) {
    throw new Error(
      "CHAINLESSCHAIN_SMOKE_WORKSPACE_FOLDERS is not valid JSON",
      {
        cause: error,
      },
    );
  }
  assert.ok(
    Array.isArray(workspaceFolders) && workspaceFolders.length === 2,
    "real host journey requires exactly two workspace roots",
  );
  const normalized = workspaceFolders.map((workspaceFolder) => {
    assert.equal(
      typeof workspaceFolder,
      "string",
      "workspace root must be a path string",
    );
    return normalizeForCompare(fs.realpathSync(workspaceFolder));
  });
  assert.equal(
    new Set(normalized).size,
    normalized.length,
    "multi-root journey workspace roots must be distinct",
  );
  assert.equal(
    normalized[0],
    normalizeForCompare(fs.realpathSync(primaryWorkspaceDir)),
    "primary workspace must be the first multi-root folder",
  );
  return workspaceFolders;
}

function assertOpenedWorkspaceFolders(expectedWorkspaceFolders) {
  const actual = (vscode.workspace.workspaceFolders || []).map((folder) =>
    normalizeForCompare(fs.realpathSync(folder.uri.fsPath)),
  );
  const expected = expectedWorkspaceFolders.map((workspaceFolder) =>
    normalizeForCompare(fs.realpathSync(workspaceFolder)),
  );
  assert.deepEqual(
    actual,
    expected,
    "VS Code did not open the exact ordered multi-root workspace",
  );
}

function isCompanionWindow(companionWorkspace) {
  if (!companionWorkspace) return false;
  const actual = (vscode.workspace.workspaceFolders || []).map((folder) =>
    normalizeForCompare(fs.realpathSync(folder.uri.fsPath)),
  );
  return (
    actual.length === 1 &&
    actual[0] === normalizeForCompare(fs.realpathSync(companionWorkspace))
  );
}

async function dismissFreshInstallReloadPrompt() {
  // Every host phase uses a brand-new profile, so no retained Webview can
  // exist. Dismiss the production first-seen-version notification before the
  // visible local/CI desktop can accidentally choose its Reload action and
  // terminate the extension-test contract mid-journey.
  await new Promise((resolve) => setTimeout(resolve, 250));
  await vscode.commands.executeCommand("notifications.clearAll");
}

function assertAutomaticCompletionContract(extension) {
  const properties =
    extension.packageJSON?.contributes?.configuration?.properties || {};
  const expectedDefaults = {
    "chainlesschain.completion.automatic.enabled": false,
    "chainlesschain.completion.automatic.debounceMs": 650,
    "chainlesschain.completion.automatic.maxRequestsPerHour": 60,
    "chainlesschain.completion.automatic.maxContextCharsPerHour": 240000,
    "chainlesschain.completion.automatic.cacheTtlMs": 30000,
    "chainlesschain.completion.automatic.maxCompletionChars": 800,
    "chainlesschain.completion.automatic.maxCompletionLines": 12,
  };
  for (const [key, expected] of Object.entries(expectedDefaults)) {
    assert.ok(properties[key], `installed VSIX is missing setting ${key}`);
    assert.equal(
      properties[key].default,
      expected,
      `installed VSIX default drifted for ${key}`,
    );
    assert.equal(
      vscode.workspace.getConfiguration().get(key),
      expected,
      `fresh-profile runtime default drifted for ${key}`,
    );
  }
  const nls = JSON.parse(
    fs.readFileSync(
      path.join(extension.extensionPath, "package.nls.json"),
      "utf8",
    ),
  );
  assert.match(
    String(nls["config.completion.automatic.enabled.description"]),
    /P50.*2 s.*P95.*5 s/u,
    "installed VSIX does not publish the automatic-completion latency SLO",
  );
  const completionSource = fs.readFileSync(
    path.join(extension.extensionPath, "src", "completion.js"),
    "utf8",
  );
  assert.match(completionSource, /p50Ms:\s*2_000/u);
  assert.match(completionSource, /p95Ms:\s*5_000/u);
  assert.match(completionSource, /minimumSamples:\s*20/u);
}

async function runCompanionWindow({
  extensionsDir,
  expectedVersion,
  profileHome,
  companionWorkspace,
  primaryResultFile,
  journeyPhase,
  multiWindowProgressFile,
  externalCompanionManaged = false,
}) {
  const extension = vscode.extensions.getExtension(EXTENSION_ID);
  assert.ok(
    extension,
    `installed extension ${EXTENSION_ID} was not discovered in companion window`,
  );
  assertPathInside(
    fs.realpathSync(extension.extensionPath),
    fs.realpathSync(extensionsDir),
  );
  assert.equal(extension.packageJSON.version, expectedVersion);
  await withTimeout(
    Promise.resolve().then(() => extension.activate()),
    EXTENSION_ACTIVATION_TIMEOUT_MS,
    `${EXTENSION_ID} companion activation`,
  );
  await dismissFreshInstallReloadPrompt();
  const lock = await waitForBridgeLock(
    profileHome,
    [companionWorkspace],
    45_000,
  );
  await assertPortListening(lock.port);
  console.log(
    `[extension-host-smoke] companion: installed VSIX bridge verified on ${lock.port}`,
  );
  appendMultiWindowProgress(
    multiWindowProgressFile,
    "multi_window_companion_bridge_verified",
    { actor: "companion" },
  );
  // The extension-test path is inherited by every new VS Code window. Recent
  // VS Code hosts wait for every window's test promise before closing the
  // isolated desktop, so an intentionally pending companion would deadlock
  // runTests even after the primary journey succeeded. Keep both live for the
  // simultaneous bridge proof, then release this window only after the
  // primary has atomically published its validated result.
  await waitForJourneyResult(primaryResultFile, journeyPhase, 135_000);
  appendMultiWindowProgress(
    multiWindowProgressFile,
    "multi_window_companion_primary_result_observed",
    { actor: "companion" },
  );
  if (process.platform === "darwin" && !externalCompanionManaged) {
    // VS Code 1.132 keeps the macOS app alive after both inherited test
    // promises settle while the companion window remains open. At this point
    // the primary has already published success, so closing only this window
    // cannot preempt the journey and lets @vscode/test-electron complete.
    appendMultiWindowProgress(
      multiWindowProgressFile,
      "multi_window_companion_close_requested",
      { actor: "companion" },
    );
    void vscode.commands.executeCommand("workbench.action.closeWindow");
  }
}

async function waitForBridgeLock(
  profileHome,
  expectedWorkspaceFolders,
  timeoutMs,
) {
  const lockDir = path.join(profileHome, ".chainlesschain", "ide");
  const expected = expectedWorkspaceFolders.map((workspaceFolder) =>
    normalizeForCompare(fs.realpathSync(workspaceFolder)),
  );
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const files = fs
        .readdirSync(lockDir)
        .filter((name) => name.endsWith(".json"));
      const candidates = [];
      for (const name of files) {
        const lock = JSON.parse(
          fs.readFileSync(path.join(lockDir, name), "utf8"),
        );
        const workspaces = Array.isArray(lock.workspaceFolders)
          ? lock.workspaceFolders.map((workspaceFolder) =>
              normalizeForCompare(fs.realpathSync(workspaceFolder)),
            )
          : [];
        if (
          lock.ide === "vscode" &&
          Number.isInteger(lock.port) &&
          lock.port > 0 &&
          workspaces.length === expected.length &&
          workspaces.every(
            (workspaceFolder, index) => workspaceFolder === expected[index],
          )
        ) {
          candidates.push(lock);
        }
      }
      if (candidates.length > 0) {
        candidates.sort((left, right) => {
          const leftCurrent = left.pid === process.pid ? 1 : 0;
          const rightCurrent = right.pid === process.pid ? 1 : 0;
          if (leftCurrent !== rightCurrent) return rightCurrent - leftCurrent;
          return Number(right.started_at || 0) - Number(left.started_at || 0);
        });
        return candidates[0];
      }
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(
    `bridge lockfile did not appear in ${lockDir} within ${timeoutMs}ms`,
    { cause: lastError },
  );
}

function assertPortListening(port) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`bridge port ${port} did not accept a connection`));
    }, 3000);
    socket.once("connect", () => {
      clearTimeout(timer);
      socket.destroy();
      resolve();
    });
    socket.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function launchTerminalDiffDriver(lock, workspaceDir, profileHome, file) {
  const fixture = path.resolve(
    __dirname,
    "../../../../../tests/fixtures/ide-roadmap/native-diff-terminal.mjs",
  );
  const child = spawn(
    "node",
    [
      fixture,
      workspaceDir,
      profileHome,
      String(lock.port),
      path.basename(file),
    ],
    { windowsHide: true, stdio: ["pipe", "pipe", "inherit"] },
  );
  const exited = new Promise((resolve) => {
    child.once("error", resolve);
    child.once("close", resolve);
  });
  child.stdin.on("error", () => {});
  const events = createInterface({ input: child.stdout });
  const lines = events[Symbol.asyncIterator]();
  return {
    async waitStage(expected) {
      const { value } = await withTimeout(lines.next(), 60_000, expected);
      assert.ok(value, `Terminal diff fixture exited before ${expected}`);
      const event = JSON.parse(value);
      assert.equal(event.stage, expected);
      return event;
    },
    send(command) {
      child.stdin.write(`${command}\n`);
    },
    async close() {
      child.stdin.end();
      if (child.exitCode === null) {
        try {
          await withTimeout(exited, 5000, "terminal diff fixture exit");
        } catch {
          child.kill();
        }
      }
      events.close();
    },
    exited,
  };
}

async function verifyConcurrentDiffReview(lock, workspaceDir, profileHome) {
  const firstPath = path.join(workspaceDir, "bound-review-first.txt");
  const secondPath = path.join(workspaceDir, "bound-review-second.txt");
  const baseline = "baseline";
  const userEdit = "user edit during review";
  fs.writeFileSync(firstPath, baseline);
  fs.writeFileSync(secondPath, baseline);

  async function requestReview(file, id, originalText = baseline) {
    const reviewContext = {
      sessionId: `smoke-session-${id}`,
      turnId: `smoke-turn-${id}`,
      toolUseId: `smoke-tool-${id}`,
    };
    const response = await fetch(`http://127.0.0.1:${lock.port}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${lock.token}`,
        "content-type": "application/json",
      },
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: {
          name: "openDiff",
          arguments: {
            path: file,
            originalText,
            modifiedText: `proposal-${id}`,
            title: `Bound review ${id}`,
            reviewContext,
          },
        },
      }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.id, id);
    assert.ok(data.result?.content?.[0]?.text, "expected a diff verdict");
    const verdict = JSON.parse(data.result.content[0].text);
    for (const [key, value] of Object.entries(reviewContext)) {
      assert.equal(verdict.audit[key], value);
    }
    return verdict;
  }

  async function waitForReviewTab(title) {
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
      const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
      if (tab?.label === title && tab.input?.modified) return tab;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Diff tab ${title} did not open`);
  }

  async function decideReviewTab(id, decision = "accept") {
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
      await waitForReviewTab(`Bound review ${id}`);
      if (
        await vscode.commands.executeCommand(`chainlesschain.diff.${decision}`)
      )
        return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Bound review ${id} was not ready for confirmation`);
  }

  const terminal = profileHome
    ? launchTerminalDiffDriver(lock, workspaceDir, profileHome, firstPath)
    : null;
  try {
    const first = terminal
      ? terminal.waitStage("preview-dispatched")
      : requestReview(firstPath, 1);
    first.catch(() => {});
    if (terminal) await first;
    const firstTab = await waitForReviewTab(
      terminal
        ? `cc agent: write_file ${path.basename(firstPath)}`
        : "Bound review 1",
    );
    const original = await vscode.workspace.openTextDocument(firstPath);
    await vscode.window.showTextDocument(original, { preview: false });
    const edit = new vscode.WorkspaceEdit();
    edit.replace(
      original.uri,
      new vscode.Range(0, 0, 0, baseline.length),
      userEdit,
    );
    assert.equal(await vscode.workspace.applyEdit(edit), true);
    assert.equal(original.isDirty, true);
    assert.equal(
      await vscode.commands.executeCommand("chainlesschain.diff.accept"),
      false,
    );

    const second = requestReview(secondPath, 2);
    second.catch(() => {});
    await decideReviewTab(2);
    assert.equal((await second).outcome, "accepted");
    assert.equal(fs.readFileSync(secondPath, "utf8"), "proposal-2");

    if (terminal) {
      terminal.send("disconnect");
      await terminal.waitStage("terminal-prompt");
      assert.equal(original.isDirty, true);
      assert.equal(await original.save(), true);
      terminal.send("approve");
      const verdict = await terminal.waitStage("stale-terminal-approval");
      assert.equal(verdict.savedEditPreserved, true);
      assert.equal(
        await withTimeout(terminal.exited, 10_000, "terminal fixture exit"),
        0,
      );
      if (
        vscode.window.tabGroups.all.some((group) =>
          group.tabs.includes(firstTab),
        )
      ) {
        await vscode.window.tabGroups.close(firstTab);
      }

      const refreshed = requestReview(firstPath, 3, userEdit);
      refreshed.catch(() => {});
      const refreshedTab = await waitForReviewTab("Bound review 3");
      const snapshot = await vscode.workspace.openTextDocument(
        refreshedTab.input.original,
      );
      assert.equal(snapshot.getText(), userEdit);
      await decideReviewTab(3, "reject");
      assert.equal((await refreshed).outcome, "rejected");
    } else {
      await vscode.commands.executeCommand(
        "vscode.diff",
        firstTab.input.original,
        firstTab.input.modified,
        firstTab.label,
        { preview: false },
      );
      await decideReviewTab(1);
      const rejected = await first;
      assert.equal(rejected.outcome, "rejected");
      assert.equal(rejected.reason, "disk-drifted");
      assert.equal(await original.save(), true);
    }
    assert.equal(original.getText(), userEdit);
    assert.equal(fs.readFileSync(firstPath, "utf8"), userEdit);
  } finally {
    await terminal?.close();
  }
}

async function resumeFixtureSessionAfterHostRestart() {
  const statePath = process.env.CC_UI_FIXTURE_STATE;
  assert.ok(statePath, "missing CC_UI_FIXTURE_STATE for restart journey");
  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  const resumable = Object.entries(state?.sessions || {})
    .filter(
      ([sessionId, messageCount]) =>
        typeof sessionId === "string" &&
        sessionId.length > 0 &&
        Number(messageCount) >= 10,
    )
    .sort((left, right) => Number(right[1]) - Number(left[1]));
  assert.ok(resumable.length > 0, "fixture has no completed session to resume");

  // VS Code extension-test windows intentionally use in-memory application
  // storage, so workspaceState cannot cross the two real IDE processes. Route
  // the saved fixture id through the extension's production deep-link handler;
  // this still exercises a fresh host, production resume wiring, and the real
  // CLI --resume protocol without adding a test-only extension command.
  const deepLink = vscode.Uri.parse(
    `vscode://${EXTENSION_ID}/open?session=${encodeURIComponent(resumable[0][0])}`,
  );
  await withTimeout(
    vscode.commands.executeCommand("vscode.open", deepLink),
    15_000,
    "ChainlessChain resume deep link",
  );
}

function writeSignal(filePath, value) {
  const parent = path.dirname(filePath);
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  assert.equal(
    fs.existsSync(filePath),
    false,
    `refusing to reuse stale journey signal ${filePath}`,
  );
  const temporary = path.join(
    parent,
    `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`,
  );
  fs.writeFileSync(temporary, `${JSON.stringify(value)}\n`, {
    encoding: "utf8",
    mode: 0o600,
    flag: "wx",
  });
  fs.renameSync(temporary, filePath);
}

function appendHostTrace(traceFile, phase, stage, details = {}) {
  assert.ok(traceFile, "missing CHAINLESSCHAIN_HOST_TRACE_FILE");
  assert.match(phase, /^(?:initial|restart)$/);
  assert.match(stage, /^[a-z][a-z0-9-]*$/);
  fs.mkdirSync(path.dirname(traceFile), { recursive: true, mode: 0o700 });
  fs.appendFileSync(
    traceFile,
    `${JSON.stringify({
      phase,
      stage,
      at: new Date().toISOString(),
      ...details,
    })}\n`,
    { encoding: "utf8", mode: 0o600 },
  );
}

function appendMultiWindowProgress(progressFile, stage, details = {}) {
  assert.ok(progressFile, "missing multi-window progress file");
  assert.match(stage, /^multi_window_[a-z0-9_]+$/u);
  fs.appendFileSync(
    progressFile,
    `${JSON.stringify({
      stage,
      at: new Date().toISOString(),
      ...details,
    })}\n`,
    { encoding: "utf8", mode: 0o600 },
  );
}

async function waitForMultiWindowProgressStage(
  progressFile,
  expectedStage,
  timeoutMs,
) {
  const deadline = Date.now() + timeoutMs;
  const marker = `"stage":"${expectedStage}"`;
  while (Date.now() < deadline) {
    try {
      if (fs.readFileSync(progressFile, "utf8").includes(marker)) return true;
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
}

async function waitForJourneyResult(resultFile, phase, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.statSync(resultFile, { throwIfNoEntry: false })?.isFile()) {
      let result;
      try {
        result = JSON.parse(fs.readFileSync(resultFile, "utf8"));
      } catch (error) {
        throw new Error(`CDP journey result is malformed: ${resultFile}`, {
          cause: error,
        });
      }
      assert.equal(result.phase, phase, "CDP journey phase mismatch");
      assert.equal(
        result.ok,
        true,
        `CDP journey failed: ${String(result.error || "unknown failure")}`,
      );
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(
    `CDP journey result did not appear within ${timeoutMs}ms: ${resultFile}`,
  );
}

async function revealChatAndWaitForDomJourney({
  phase,
  readyFile,
  resultFile,
  extensionPath,
  workspaceDir,
  workspaceFolders,
}) {
  assert.ok(phase, "missing CHAINLESSCHAIN_HOST_JOURNEY_PHASE");
  assert.match(phase, /^(?:initial|restart)$/);
  assert.ok(readyFile, "missing CHAINLESSCHAIN_HOST_READY_FILE");
  assert.ok(resultFile, "missing CHAINLESSCHAIN_HOST_RESULT_FILE");
  await requestChatViewForDomJourney({
    commands: vscode.commands,
    log: (message) =>
      console.log(`[extension-host-smoke] ${phase}: ${message}`),
  });
  writeSignal(readyFile, {
    phase,
    hostArchitecture: process.arch,
    extensionPath: fs.realpathSync(extensionPath),
    workspaceDir: fs.realpathSync(workspaceDir),
    workspaceFolders: workspaceFolders.map((workspaceFolder) =>
      fs.realpathSync(workspaceFolder),
    ),
    readyAt: new Date().toISOString(),
  });
  await waitForJourneyResult(resultFile, phase, 135_000);
}

async function revealChatForHostApiJourney({
  phase,
  readyFile,
  resultFile,
  traceFile,
  extensionPath,
  workspaceDir,
  workspaceFolders,
}) {
  assert.ok(phase, "missing CHAINLESSCHAIN_HOST_JOURNEY_PHASE");
  assert.match(phase, /^(?:initial|restart)$/);
  assert.ok(readyFile, "missing CHAINLESSCHAIN_HOST_READY_FILE");
  assert.ok(resultFile, "missing CHAINLESSCHAIN_HOST_RESULT_FILE");
  await requestChatViewForDomJourney({
    commands: vscode.commands,
    log: (message) =>
      console.log(`[extension-host-smoke] ${phase}: ${message}`),
  });
  appendHostTrace(traceFile, phase, "view-command-dispatched");
  writeSignal(readyFile, {
    phase,
    mode: "host-api",
    hostArchitecture: process.arch,
    extensionPath: fs.realpathSync(extensionPath),
    workspaceDir: fs.realpathSync(workspaceDir),
    workspaceFolders: workspaceFolders.map((workspaceFolder) =>
      fs.realpathSync(workspaceFolder),
    ),
    readyAt: new Date().toISOString(),
  });
  writeSignal(resultFile, {
    ok: true,
    phase,
    mode: "host-api",
    completedAt: new Date().toISOString(),
  });
  appendHostTrace(traceFile, phase, "phase-completed");
}

async function revealChatAndRunDomRelayJourney({
  phase,
  readyFile,
  resultFile,
  traceFile,
  artifactDir,
  token,
  extensionPath,
  workspaceDir,
  workspaceFolders,
}) {
  await activateMacHostWindow({
    log: (message) =>
      console.log(`[extension-host-smoke] ${phase}: ${message}`),
  });
  await requestChatViewForDomJourney({
    commands: vscode.commands,
    waitForFocus: true,
    log: (message) =>
      console.log(`[extension-host-smoke] ${phase}: ${message}`),
  });
  await runDomRelayJourney({
    commands: vscode.commands,
    token,
    phase,
    readyFile,
    resultFile,
    traceFile,
    artifactDir,
    extensionPath,
    workspaceDir,
    workspaceFolders,
  });
}

async function runJourney() {
  const extensionsDir = process.env.CHAINLESSCHAIN_SMOKE_EXTENSIONS_DIR;
  const expectedVersion = process.env.CHAINLESSCHAIN_SMOKE_EXPECTED_VERSION;
  const workspaceDir = process.env.CHAINLESSCHAIN_SMOKE_WORKSPACE;
  const workspaceFoldersJson =
    process.env.CHAINLESSCHAIN_SMOKE_WORKSPACE_FOLDERS;
  const multiWindowRequired =
    process.env.CHAINLESSCHAIN_MULTI_WINDOW_REQUIRED === "1";
  const externalCompanionManaged =
    process.env.CHAINLESSCHAIN_MULTI_WINDOW_EXTERNAL_COMPANION === "1";
  const profileHome = process.env.HOME || process.env.USERPROFILE;
  const journeyPhase = process.env.CHAINLESSCHAIN_HOST_JOURNEY_PHASE;
  const journeyMode = process.env.CHAINLESSCHAIN_HOST_JOURNEY_MODE || "dom";
  const readyFile = process.env.CHAINLESSCHAIN_HOST_READY_FILE;
  const resultFile = process.env.CHAINLESSCHAIN_HOST_RESULT_FILE;
  const traceFile = process.env.CHAINLESSCHAIN_HOST_TRACE_FILE;
  const artifactDir = process.env.CHAINLESSCHAIN_HOST_ARTIFACT_DIR;
  const hostDomToken = process.env.CHAINLESSCHAIN_HOST_DOM_TOKEN;
  const companionWorkspace =
    process.env.CHAINLESSCHAIN_SMOKE_COMPANION_WORKSPACE;
  const multiWindowEvidenceFile =
    process.env.CHAINLESSCHAIN_MULTI_WINDOW_EVIDENCE_FILE;
  const multiWindowProgressFile =
    process.env.CHAINLESSCHAIN_MULTI_WINDOW_PROGRESS_FILE;
  const multiWindowPrimaryReadyFile =
    process.env.CHAINLESSCHAIN_MULTI_WINDOW_PRIMARY_READY_FILE;
  const vscodeExecutablePath =
    process.env.CHAINLESSCHAIN_SMOKE_VSCODE_EXECUTABLE;
  const userDataDir = process.env.CHAINLESSCHAIN_SMOKE_USER_DATA_DIR;
  assert.ok(extensionsDir, "missing CHAINLESSCHAIN_SMOKE_EXTENSIONS_DIR");
  assert.ok(expectedVersion, "missing CHAINLESSCHAIN_SMOKE_EXPECTED_VERSION");
  assert.ok(workspaceDir, "missing CHAINLESSCHAIN_SMOKE_WORKSPACE");
  assert.ok(
    workspaceFoldersJson,
    "missing CHAINLESSCHAIN_SMOKE_WORKSPACE_FOLDERS",
  );
  assert.ok(profileHome, "missing isolated profile home");
  const workspaceFolders = readExpectedWorkspaceFolders(
    workspaceFoldersJson,
    workspaceDir,
  );
  assert.match(journeyMode, /^(?:dom|dom-relay|host-api)$/);
  if (journeyMode === "host-api" || journeyMode === "dom-relay") {
    assert.ok(traceFile, "missing CHAINLESSCHAIN_HOST_TRACE_FILE");
  }
  if (journeyMode === "dom-relay") {
    assert.ok(artifactDir, "missing CHAINLESSCHAIN_HOST_ARTIFACT_DIR");
    assert.match(
      hostDomToken || "",
      /^[a-f0-9]{64}$/u,
      "missing or malformed CHAINLESSCHAIN_HOST_DOM_TOKEN",
    );
  }
  console.log(`[extension-host-smoke] ${journeyPhase}: driver entered`);
  if (
    journeyPhase === "initial" &&
    multiWindowRequired &&
    isCompanionWindow(companionWorkspace)
  ) {
    return runCompanionWindow({
      extensionsDir,
      expectedVersion,
      profileHome,
      companionWorkspace,
      primaryResultFile: resultFile,
      journeyPhase,
      multiWindowProgressFile,
      externalCompanionManaged,
    });
  }
  assertOpenedWorkspaceFolders(workspaceFolders);
  console.log(
    `[extension-host-smoke] ${journeyPhase}: ${workspaceFolders.length} workspace roots verified`,
  );

  const extension = vscode.extensions.getExtension(EXTENSION_ID);
  assert.ok(
    extension,
    `installed extension ${EXTENSION_ID} was not discovered`,
  );
  assertPathInside(
    fs.realpathSync(extension.extensionPath),
    fs.realpathSync(extensionsDir),
  );
  assert.equal(
    extension.packageJSON.version,
    expectedVersion,
    "the installed VSIX version differs from package.json",
  );
  console.log(
    `[extension-host-smoke] ${journeyPhase}: installed VSIX discovered`,
  );
  if (journeyMode !== "dom") {
    appendHostTrace(traceFile, journeyPhase, "installed-vsix-discovered", {
      extensionVersion: extension.packageJSON.version,
    });
  }

  console.log(`[extension-host-smoke] ${journeyPhase}: activating VSIX`);
  await withTimeout(
    Promise.resolve().then(() => extension.activate()),
    EXTENSION_ACTIVATION_TIMEOUT_MS,
    `${EXTENSION_ID} activation`,
  );
  assert.equal(extension.isActive, true, "extension did not become active");
  await dismissFreshInstallReloadPrompt();
  assertAutomaticCompletionContract(extension);
  console.log(`[extension-host-smoke] ${journeyPhase}: VSIX activated`);
  if (journeyMode !== "dom") {
    appendHostTrace(traceFile, journeyPhase, "vsix-activated");
    appendHostTrace(
      traceFile,
      journeyPhase,
      "automatic-completion-contract-verified",
      {
        defaultEnabled: false,
        p50SloMs: 2000,
        p95SloMs: 5000,
      },
    );
  }

  if (
    journeyMode !== "host-api" &&
    journeyPhase === "restart" &&
    process.env.CC_UI_CONVERSATION_RECOVERY !== "1"
  ) {
    await resumeFixtureSessionAfterHostRestart();
  }

  const commands = new Set(await vscode.commands.getCommands(true));
  const missingCommands = REQUIRED_COMMANDS.filter(
    (command) => !commands.has(command),
  );
  assert.deepEqual(
    missingCommands,
    [],
    `activated extension is missing commands: ${missingCommands.join(", ")}`,
  );
  if (journeyMode !== "dom") {
    appendHostTrace(traceFile, journeyPhase, "commands-verified", {
      commandCount: REQUIRED_COMMANDS.length,
    });
  }

  // activate() starts the bridge asynchronously, so wait for its production
  // discovery artifact and then prove the advertised localhost port is live.
  // Windows may need a cold PowerShell start to apply and independently verify
  // the owner-only bridge-token ACL. The production publisher is asynchronous
  // and fail-closed with its own 60s deadline; activation waits for publication
  // before this polling phase, so leave a separate discovery margin
  // to capture that diagnostic instead of terminating the Extension Host first.
  const lock = await waitForBridgeLock(profileHome, workspaceFolders, 45_000);
  assert.match(lock.token, /^[a-f0-9]{64}$/, "bridge token is malformed");
  await assertPortListening(lock.port);
  console.log(`[extension-host-smoke] ${journeyPhase}: bridge verified`);
  if (journeyMode !== "dom") {
    appendHostTrace(traceFile, journeyPhase, "bridge-verified");
  }
  if (
    journeyPhase === "initial" &&
    journeyMode === "host-api" &&
    process.env.CHAINLESSCHAIN_SMOKE_CONCURRENT_DIFF === "1"
  ) {
    await verifyConcurrentDiffReview(lock, workspaceDir);
    appendHostTrace(traceFile, journeyPhase, "concurrent-diff-verified", {
      accepted: 1,
      stale: 1,
      userEditPreserved: true,
    });
  }
  if (
    journeyPhase === "initial" &&
    journeyMode === "host-api" &&
    process.env.CHAINLESSCHAIN_SMOKE_TERMINAL_DIFF === "1"
  ) {
    await verifyConcurrentDiffReview(lock, workspaceDir, profileHome);
    appendHostTrace(traceFile, journeyPhase, "terminal-diff-verified", {
      siblingApproved: true,
      staleTerminalApprovalBlocked: true,
      userEditPreserved: true,
      refreshedPreviewUsesCurrentText: true,
    });
    return;
  }

  if (journeyPhase === "initial" && multiWindowRequired) {
    if (externalCompanionManaged) {
      assert.ok(
        multiWindowPrimaryReadyFile,
        "missing CHAINLESSCHAIN_MULTI_WINDOW_PRIMARY_READY_FILE",
      );
      writeSignal(multiWindowPrimaryReadyFile, {
        phase: journeyPhase,
        role: "primary",
        hostArchitecture: process.arch,
        extensionPath: fs.realpathSync(extension.extensionPath),
        workspaceFolders: workspaceFolders.map((workspaceFolder) =>
          fs.realpathSync(workspaceFolder),
        ),
        readyAt: new Date().toISOString(),
      });
      appendMultiWindowProgress(
        multiWindowProgressFile,
        "multi_window_primary_activation_ready",
        { actor: "primary" },
      );
    }
    appendMultiWindowProgress(
      multiWindowProgressFile,
      "multi_window_primary_bridge_verified",
      { actor: "primary" },
    );
    assert.ok(
      companionWorkspace,
      "missing CHAINLESSCHAIN_SMOKE_COMPANION_WORKSPACE",
    );
    assert.ok(
      multiWindowEvidenceFile,
      "missing CHAINLESSCHAIN_MULTI_WINDOW_EVIDENCE_FILE",
    );
    await runMultiWindowJourney({
      vscodeExecutablePath,
      userDataDir,
      extensionsDir,
      profileHome,
      primaryFolders: workspaceFolders,
      companionWorkspace,
      evidenceFile: multiWindowEvidenceFile,
      ...(externalCompanionManaged
        ? {
            // The non-Windows outer runner owns a second isolated real VS Code
            // process because current hosts do not reliably activate inherited
            // extension tests in a child workbench. Windows retains the
            // same-instance path that its real-host matrix proves directly.
            launchCompanion: async () => {},
          }
        : {}),
    });
    appendMultiWindowProgress(
      multiWindowProgressFile,
      "multi_window_evidence_written",
      { actor: "primary" },
    );
    console.log(
      `[extension-host-smoke] ${journeyPhase}: simultaneous second window bridge verified`,
    );
    if (journeyMode !== "dom") {
      appendHostTrace(traceFile, journeyPhase, "multi-window-verified");
    }
  }

  // Open the production-contributed view through VS Code's real workbench
  // command. DOM mode hands off to the external CDP peer for actual Webview
  // interaction. Host-API mode ends at the production command boundary and
  // labels its evidence accordingly; neither path exposes extension internals.
  if (journeyMode === "host-api") {
    await revealChatForHostApiJourney({
      phase: journeyPhase,
      readyFile,
      resultFile,
      traceFile,
      extensionPath: extension.extensionPath,
      workspaceDir,
      workspaceFolders,
    });
    if (journeyPhase === "initial" && multiWindowRequired) {
      appendMultiWindowProgress(
        multiWindowProgressFile,
        "multi_window_primary_result_published",
        { actor: "primary" },
      );
      // Separate managed test hosts already exit through VS Code's native
      // extension-test runner. A concurrent workbench quit/close races that
      // shutdown on macOS ARM64 (SIGSEGV after both test runners report 0).
      // Retain explicit workbench shutdown only for inherited same-app windows.
      if (process.platform === "darwin" && !externalCompanionManaged) {
        const companionObserved = await waitForMultiWindowProgressStage(
          multiWindowProgressFile,
          "multi_window_companion_primary_result_observed",
          3_000,
        );
        // Current macOS VS Code keeps the application process alive after the
        // isolated primary and companion test promises settle. The immutable
        // primary result and simultaneous live-Bridge evidence are already on
        // disk, so request a clean application exit after a bounded companion
        // synchronization grace period.
        appendMultiWindowProgress(
          multiWindowProgressFile,
          "multi_window_primary_quit_requested",
          { actor: "primary", companionObserved },
        );
        void vscode.commands
          .executeCommand("workbench.action.quit")
          .catch((error) => {
            appendMultiWindowProgress(
              multiWindowProgressFile,
              "multi_window_primary_quit_rejected",
              {
                actor: "primary",
                error: String(error?.message || error),
              },
            );
          });
      }
    }
  } else if (journeyMode === "dom-relay") {
    await revealChatAndRunDomRelayJourney({
      phase: journeyPhase,
      readyFile,
      resultFile,
      traceFile,
      artifactDir,
      token: hostDomToken,
      extensionPath: extension.extensionPath,
      workspaceDir,
      workspaceFolders,
    });
  } else {
    await revealChatAndWaitForDomJourney({
      phase: journeyPhase,
      readyFile,
      resultFile,
      extensionPath: extension.extensionPath,
      workspaceDir,
      workspaceFolders,
    });
  }

  console.log(
    `[extension-host-smoke] activated installed ${EXTENSION_ID}@${expectedVersion}; ` +
      `${REQUIRED_COMMANDS.length} commands, bridge port, and ${journeyPhase} ${journeyMode} phase verified`,
  );
}

let runPromise;

async function run() {
  try {
    return await runJourney();
  } catch (error) {
    require("./failure-receipt.cjs").recordHostDriverFailure(error, {
      resultFile: process.env.CHAINLESSCHAIN_HOST_RESULT_FILE,
      phase: process.env.CHAINLESSCHAIN_HOST_JOURNEY_PHASE,
    });
    throw error;
  }
}

function runOnce() {
  if (!runPromise) runPromise = run();
  return runPromise;
}

module.exports = { run: runOnce };
