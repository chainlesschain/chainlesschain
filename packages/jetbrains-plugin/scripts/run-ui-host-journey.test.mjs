import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  isRobotStartupFailure,
  runGradle,
  captureHostDiagnostics,
  createFakeCliEnvironment,
  findPluginArchive,
  findPopupRegressionRhino,
  runPopupEnterRegression,
  verifyModelConfigurationFixtureLedger,
  verifyWorkbenchVisibilityMetrics,
  WORKBENCH_NEEDS_INPUT_SAMPLE_COUNT,
  WORKBENCH_NEEDS_INPUT_SLA_MS,
  WORKBENCH_QUIESCENCE_PROBE_INTERVAL_MS,
  WORKBENCH_QUIESCENCE_STABLE_PROBES,
  WORKBENCH_READINESS_CONSECUTIVE_SAMPLES,
  WORKBENCH_READINESS_MAXIMUM_SAMPLES,
  WORKBENCH_READINESS_MINIMUM_SAMPLES,
} from "./run-ui-host-journey.mjs";

function diagnosticFixture(t) {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "cc-jb-capture-")),
  );
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sandbox = path.join(root, "sandbox");
  const capture = path.join(root, "capture");
  mkdirSync(path.join(sandbox, "IC-2024.2", "log_runIdeForUiTests"), {
    recursive: true,
  });
  mkdirSync(capture);
  writeFileSync(
    path.join(capture, "host-events.jsonl"),
    JSON.stringify({
      schema: "chainlesschain.ui-event-diagnostic/v1",
      stage: "RECEIVED",
      type: "approval_request",
    }) + "\n",
  );
  return {
    root,
    sandbox,
    capture,
    logs: path.join(sandbox, "IC-2024.2", "log_runIdeForUiTests"),
  };
}

function popupRegressionFixture(t) {
  const fixture = diagnosticFixture(t);
  const lib = path.join(
    fixture.sandbox,
    "IC-2024.2",
    "plugins_runIdeForUiTests",
    "robot-server-plugin",
    "lib",
  );
  mkdirSync(lib, { recursive: true });
  const rhino = path.join(lib, "rhino-1.7.15.jar");
  writeFileSync(rhino, "prepared-rhino-fixture");
  return { ...fixture, lib, rhino };
}

test("popup regression uses only the exact prepared sandbox Rhino", (t) => {
  const fixture = popupRegressionFixture(t);
  const other = path.join(
    fixture.root,
    "prior-sandbox",
    "IC-2024.2",
    "plugins_runIdeForUiTests",
    "robot-server-plugin",
    "lib",
  );
  mkdirSync(other, { recursive: true });
  writeFileSync(path.join(other, "rhino-9.9.jar"), "stale");
  assert.equal(findPopupRegressionRhino(fixture.sandbox), fixture.rhino);
  let invocations = 0;
  runPopupEnterRegression(
    fixture.sandbox,
    fixture.capture,
    (command, args, options) => {
      invocations++;
      assert.equal(command, process.execPath);
      assert.equal(args[1], "--rhino-jar");
      assert.equal(args[2], fixture.rhino);
      assert.equal(
        args[4],
        path.join(fixture.sandbox, "popup-enter-regression-classes"),
      );
      assert.equal(options.env, process.env);
      assert.equal(options.windowsHide, true);
      return {
        status: 0,
        signal: null,
        stdout: "PASS real script\n",
        stderr: "expected negative case\n",
      };
    },
  );
  assert.equal(invocations, 1);
  const receipt = JSON.parse(
    readFileSync(path.join(fixture.capture, "popup-enter-regression.json")),
  );
  assert.equal(receipt.passed, true);
  assert.match(receipt.rhinoSha256, /^[0-9a-f]{64}$/u);
  assert.equal(
    readFileSync(
      path.join(fixture.capture, "popup-enter-regression.stderr.log"),
      "utf8",
    ),
    "expected negative case\n",
  );
});

test("popup regression fails closed for missing or ambiguous Rhino", (t) => {
  const fixture = diagnosticFixture(t);
  assert.throws(
    () =>
      runPopupEnterRegression(fixture.sandbox, fixture.capture, () => {
        assert.fail("must not launch without a unique current Rhino");
      }),
    /found 0/,
  );
  const populated = popupRegressionFixture(t);
  writeFileSync(
    path.join(populated.lib, "rhino-1.7.14.jar"),
    "unexpected-second",
  );
  assert.throws(() => findPopupRegressionRhino(populated.sandbox), /found 2/);
});

for (const result of [
  { status: 1, signal: null },
  { status: null, signal: "SIGTERM" },
  { status: null, signal: null, error: new Error("spawn failed") },
]) {
  test(`popup regression stops host admission and preserves failure (${result.error?.message || result.signal || result.status})`, (t) => {
    const fixture = popupRegressionFixture(t);
    let hostStarted = false;
    assert.throws(() => {
      runPopupEnterRegression(fixture.sandbox, fixture.capture, () => ({
        ...result,
        stdout: "partial regression output\n",
        stderr: "regression detail\n",
      }));
      hostStarted = true;
    }, /Popup Enter regression failed/);
    assert.equal(hostStarted, false);
    assert.equal(
      JSON.parse(
        readFileSync(path.join(fixture.capture, "popup-enter-regression.json")),
      ).passed,
      false,
    );
    assert.equal(
      readFileSync(
        path.join(fixture.capture, "popup-enter-regression.stdout.log"),
        "utf8",
      ),
      "partial regression output\n",
    );
    assert.equal(
      readFileSync(
        path.join(fixture.capture, "popup-enter-regression.stderr.log"),
        "utf8",
      ),
      "regression detail\n",
    );
  });
}

test("host capture preserves complete original IDE log bytes and rotations", (t) => {
  const fixture = diagnosticFixture(t);
  // Exceeds the generic diagnostic text tail limit and includes non-UTF8 bytes.
  const original = Buffer.concat([
    Buffer.from([0xff, 0xfe]),
    Buffer.alloc(300_000, 65),
    Buffer.from("\r\n"),
  ]);
  writeFileSync(path.join(fixture.logs, "idea.log"), original);
  writeFileSync(path.join(fixture.logs, "idea.log.1"), "previous phase\r\n");
  const result = captureHostDiagnostics(fixture.sandbox, fixture.capture);
  assert.equal(result.complete, true);
  assert.deepEqual(result.failureDetails, []);
  assert.equal(result.files.length, 3);
  const entry = result.files.find((file) => file.source?.endsWith("/idea.log"));
  assert.equal(entry.originalBytes, true);
  assert.equal(entry.bytes, original.length);
  assert.deepEqual(
    readFileSync(path.join(fixture.capture, entry.path)),
    original,
  );
  assert.equal(
    JSON.parse(readFileSync(path.join(fixture.capture, "capture-status.json")))
      .complete,
    true,
  );
});

test("diagnostic write failures never report a complete capture", (t) => {
  const fixture = diagnosticFixture(t);
  writeFileSync(path.join(fixture.logs, "idea.log"), "IDE log\n");
  const result = captureHostDiagnostics(
    fixture.sandbox,
    fixture.capture,
    "[cc-ui-event-diagnostic-write-failed] stage=RENDER_FAILED failureClass=java.io.IOException",
  );
  assert.equal(result.complete, false);
  assert.deepEqual(result.failures, ["event-diagnostic-write-failed"]);
});

test("missing idea.log is retained as a capture failure rather than success", (t) => {
  const fixture = diagnosticFixture(t);
  const result = captureHostDiagnostics(fixture.sandbox, fixture.capture);
  assert.equal(result.complete, false);
  assert.deepEqual(result.failures, ["original-idea-log-capture-failed"]);
  assert.deepEqual(result.failureDetails, [
    {
      failure: "original-idea-log-capture-failed",
      stage: "idea-log.require-files",
      name: "Error",
      reason: "missing-idea-log",
    },
  ]);
});

test("missing event trace retains native error metadata and still captures the IDE log", (t) => {
  const fixture = diagnosticFixture(t);
  rmSync(path.join(fixture.capture, "host-events.jsonl"));
  writeFileSync(path.join(fixture.logs, "idea.log"), "original log");
  const result = captureHostDiagnostics(fixture.sandbox, fixture.capture);
  assert.equal(result.complete, false);
  assert.deepEqual(result.failureDetails, [
    {
      failure: "event-trace-or-capture-root-unavailable",
      stage: "event-trace.stat",
      name: "Error",
      code: "ENOENT",
      syscall: "lstat",
    },
  ]);
  assert.equal(result.files.length, 1);
  assert.equal(
    readFileSync(path.join(fixture.capture, result.files[0].path), "utf8"),
    "original log",
  );
  assert.deepEqual(
    JSON.parse(readFileSync(path.join(fixture.capture, "capture-status.json"))),
    result,
  );
});

for (const [label, contents, stage, name, reason] of [
  [
    "malformed JSON",
    '{"secret":"private-payload"',
    "event-trace.parse",
    "SyntaxError",
    undefined,
  ],
  [
    "invalid schema",
    '{"schema":"private-payload"}',
    "event-trace.validate-schema",
    "Error",
    "missing-or-invalid-event-trace",
  ],
  [
    "null record",
    "null\n",
    "event-trace.validate-schema",
    "Error",
    "missing-or-invalid-event-trace",
  ],
  [
    "empty trace",
    "\n",
    "event-trace.validate-schema",
    "Error",
    "missing-or-invalid-event-trace",
  ],
]) {
  test(`capture distinguishes ${label} without exposing payloads`, (t) => {
    const fixture = diagnosticFixture(t);
    writeFileSync(path.join(fixture.capture, "host-events.jsonl"), contents);
    writeFileSync(path.join(fixture.logs, "idea.log"), "original log");
    const result = captureHostDiagnostics(fixture.sandbox, fixture.capture);
    assert.equal(result.complete, false);
    assert.equal(result.failureDetails.length, 1);
    assert.equal(result.failureDetails[0].stage, stage);
    assert.equal(result.failureDetails[0].name, name);
    assert.equal(result.failureDetails[0].reason, reason);
    assert.equal(JSON.stringify(result).includes("private-payload"), false);
    assert.equal(JSON.stringify(result).includes(fixture.root), false);
    assert.equal(result.files.length, 1);
  });
}

for (const [output, stage] of [
  ["host-events.jsonl.bin", "event-trace.write-original"],
  ["idea-001.log.bin", "idea-log.write-original"],
]) {
  test(`capture identifies ${output} collision and preserves existing bytes`, (t) => {
    const fixture = diagnosticFixture(t);
    writeFileSync(path.join(fixture.logs, "idea.log"), "original log");
    const destination = path.join(fixture.capture, output);
    writeFileSync(destination, "previous evidence");
    const result = captureHostDiagnostics(fixture.sandbox, fixture.capture);
    assert.equal(result.complete, false);
    assert.equal(result.failureDetails.length, 1);
    assert.equal(result.failureDetails[0].stage, stage);
    assert.equal(result.failureDetails[0].code, "EEXIST");
    assert.equal(result.failureDetails[0].syscall, "open");
    assert.equal(readFileSync(destination, "utf8"), "previous evidence");
    assert.equal(result.files.length, 1);
  });
}

test("capture identifies an unsafe trace file type independently of log capture", (t) => {
  const fixture = diagnosticFixture(t);
  const trace = path.join(fixture.capture, "host-events.jsonl");
  rmSync(trace);
  mkdirSync(trace);
  writeFileSync(path.join(fixture.logs, "idea.log"), "original log");
  const result = captureHostDiagnostics(fixture.sandbox, fixture.capture);
  assert.equal(result.complete, false);
  assert.equal(result.failureDetails[0].stage, "event-trace.stat");
  assert.equal(result.failureDetails[0].reason, "unsafe-event-trace");
  assert.equal(result.files.length, 1);
});

test("capture distinguishes sandbox validation failures in both collectors", (t) => {
  const fixture = diagnosticFixture(t);
  const result = captureHostDiagnostics("relative-sandbox", fixture.capture);
  assert.equal(result.complete, false);
  assert.deepEqual(
    result.failureDetails.map(({ stage, reason }) => ({ stage, reason })),
    [
      {
        stage: "event-trace.validate-sandbox-root",
        reason: "unsafe-sandbox-root",
      },
      {
        stage: "idea-log.validate-sandbox-root",
        reason: "unsafe-sandbox-root",
      },
    ],
  );
  assert.deepEqual(result.files, []);
  assert.throws(
    () => captureHostDiagnostics(fixture.sandbox, "relative-capture"),
    /unsafe-capture-root/u,
  );
});

test("canonical recovery isolates real CLI storage outside the log worktree", (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), "cc-jb-isolation-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const environment = createFakeCliEnvironment(root, {
    CC_UI_CONVERSATION_RECOVERY: "1",
  });
  const canonical = environment.CC_UI_CANONICAL_ROOT;
  t.after(() => rmSync(canonical, { recursive: true, force: true }));
  assert.ok(path.isAbsolute(canonical));
  assert.notEqual(canonical, root);
  assert.equal(environment.CHAINLESSCHAIN_HOME, path.join(canonical, "home"));
  assert.equal(
    environment.CHAINLESSCHAIN_SECURITY_ANCHOR_HOME,
    path.join(canonical, "security"),
  );
});

function readinessRecords(count = WORKBENCH_READINESS_MINIMUM_SAMPLES) {
  return Array.from({ length: count }, (_, index) => ({
    host: "jetbrains",
    metric: "needs-input-readiness",
    sample: index + 1,
    minimumSampleCount: WORKBENCH_READINESS_MINIMUM_SAMPLES,
    maximumSampleCount: WORKBENCH_READINESS_MAXIMUM_SAMPLES,
    latencyMs: 500,
    thresholdMs: WORKBENCH_NEEDS_INPUT_SLA_MS,
    consecutivePassingSamples: index + 1,
    requiredConsecutivePassingSamples: WORKBENCH_READINESS_CONSECUTIVE_SAMPLES,
  }));
}

function quiescenceRecord() {
  return {
    host: "jetbrains",
    metric: "workbench-quiescence",
    state: "done",
    dispatchEnabled: true,
    replyEnabled: false,
    stableProbes: WORKBENCH_QUIESCENCE_STABLE_PROBES,
    requiredStableProbes: WORKBENCH_QUIESCENCE_STABLE_PROBES,
    probeIntervalMs: WORKBENCH_QUIESCENCE_PROBE_INTERVAL_MS,
  };
}

function measuredRecords() {
  return Array.from(
    { length: WORKBENCH_NEEDS_INPUT_SAMPLE_COUNT },
    (_, index) => ({
      host: "jetbrains",
      metric: "needs-input-visible",
      sample: index + 1,
      sampleCount: WORKBENCH_NEEDS_INPUT_SAMPLE_COUNT,
      latencyMs: 101 + index,
      thresholdMs: WORKBENCH_NEEDS_INPUT_SLA_MS,
    }),
  );
}

function writeMetrics(testContext, records) {
  const root = mkdtempSync(path.join(os.tmpdir(), "cc-jb-metrics-contract-"));
  testContext.after(() => rmSync(root, { recursive: true, force: true }));
  const metricsPath = path.join(root, "workbench-metrics.jsonl");
  writeFileSync(
    metricsPath,
    `${records.map((record) => JSON.stringify(record)).join("\n")}\n`,
    "utf8",
  );
  return metricsPath;
}

function gradleFixture(t, task = "uiSmokeTest", failStop = false) {
  const { capture } = diagnosticFixture(t);
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
  });
  const captured = { stdout: "", stderr: "" };
  for (const stream of ["stdout", "stderr"])
    child[stream].on("data", (data) => {
      captured[stream] = (captured[stream] + data).slice(-250_000);
    });
  const exit = (code) => {
    child.stdout.end();
    child.stderr.end();
    child.emit("close", code, code === null ? "SIGTERM" : null);
  };
  const fallback = setTimeout(() => exit(1), 500);
  t.after(() => clearTimeout(fallback));
  const launches = [],
    stops = [];
  const result = runGradle([task, "--rerun-tasks"], capture, "fixture", {
    launch(args, root, label, options) {
      launches.push({ args, options });
      return { child, captured };
    },
    failureGraceMs: 20,
    closeGraceMs: 20,
    async stop(target) {
      stops.push(target);
      if (failStop) throw new Error("simulated cleanup failure");
      exit(null);
    },
  });
  return { child, exit, result, launches, stops, capture };
}

test("a confirmed UI failure bounds Gradle shutdown and preserves the first failure", async (t) => {
  const { child, result, launches, stops, capture } = gradleFixture(t);
  child.stdout.write(
    "IdeUiSmokeTest > chainlessChainChatAndControlJourney() FAI",
  );
  child.stdout.write(
    "LED\r\n    java.net.SocketTimeoutException: Read timed out\r\n",
  );
  child.stdout.write(
    "        at example.RemoteRobot.runJs(RemoteRobot.kt:5)\n",
  );
  child.stdout.write(
    "IdeUiSmokeTest > installedChatSendsQueueSteerAndStop() SKIPPED\n",
  );
  child.stdout.write(
    "NativeTranscriptProbeTest > acceptsOnlyTheCurrentValidatedFixtureIdentity() PASSED\n",
  );
  child.stdout.write("unrelated output\n".repeat(16000));
  child.stderr.write(
    "robot server at http://127.0.0.1:8082 did not come up within 180s",
  );
  await assert.rejects(result, (error) => {
    assert.match(error.message, /chainlessChainChatAndControlJourney/);
    assert.match(error.message, /java.net.SocketTimeoutException/);
    assert.match(error.processOutput, /Read timed out/);
    assert.match(error.processOutput, /RemoteRobot.runJs/);
    assert.equal(isRobotStartupFailure(error), false);
    return true;
  });
  assert.deepEqual(stops, [child]);
  assert.equal(launches.length, 1);
  assert.deepEqual(launches[0].args, [
    "uiSmokeTest",
    "--fail-fast",
    "--console=plain",
    "--rerun-tasks",
  ]);
  assert.equal(launches[0].options.detached, true);
  const diagnostic = JSON.parse(
    readFileSync(path.join(capture, "fixture.failure.json"), "utf8"),
  );
  assert.equal(diagnostic.shutdownTimedOut, true);
  assert.equal(diagnostic.closed, true);
  assert.equal(diagnostic.exception, "java.net.SocketTimeoutException");
  assert.equal(diagnostic.signal, "SIGTERM");
});

test("UI failure remains authoritative on normal close, including an incorrect zero exit", async (t) => {
  const { child, result, stops, exit } = gradleFixture(t);
  child.stdout.write(
    "AnotherProbeTest > checksVisibility() FAILED\n    java.lang.AssertionError: missing panel\n",
  );
  child.stdout.write(
    "robot server at http://localhost:8082 did not come up within 180s\n",
  );
  child.stdout.write("LaterTest > another() FAILED\n");
  exit(0);
  await assert.rejects(result, (error) => {
    assert.match(error.message, /checksVisibility/);
    assert.equal(isRobotStartupFailure(error), false);
    return true;
  });
  assert.equal(stops.length, 0);
});

test("an unclosed process cannot hide the UI failure or trigger another startup", async (t) => {
  const { child, result, stops, capture } = gradleFixture(
    t,
    "uiSmokeTest",
    true,
  );
  child.stdout.write(
    "StartupTest > connect() FAILED\n    java.lang.IllegalStateException: robot server at http://localhost:8082 did not come up within 180s\n",
  );
  await assert.rejects(result, (error) => {
    assert.match(error.message, /StartupTest > connect\(\) FAILED/);
    assert.match(error.message, /did not close within/);
    assert.equal(isRobotStartupFailure(error), false);
    return true;
  });
  assert.deepEqual(stops, [child]);
  assert.equal(child.stdout.destroyed, true);
  assert.equal(child.stderr.destroyed, true);
  const diagnostic = JSON.parse(
    readFileSync(path.join(capture, "fixture.failure.json"), "utf8"),
  );
  assert.equal(diagnostic.shutdownTimedOut, true);
  assert.equal(diagnostic.stopFailed, true);
  assert.equal(diagnostic.closed, false);
});

test("a failed Robot connection before IDE interaction retains the one startup retry", async (t) => {
  const { child, result, exit, stops } = gradleFixture(t);
  child.stdout.write(
    "AnotherProbeTest > checksVisibility() FAILED\n    java.lang.IllegalStateException: robot server at http://localhost:8082 did not come up within 180s - is runIdeForUiTests running?\n",
  );
  exit(1);
  await assert.rejects(result, isRobotStartupFailure);
  assert.equal(stops.length, 0);
});

for (const task of ["uiSmokeTest", "compileUiTestJava"])
  test(`no failure deadline starts for ordinary ${task} output`, async (t) => {
    const { child, result, launches, exit, stops } = gradleFixture(t, task);
    child.stdout.write(
      "JustATest > method() PASSED\n> Task :uiSmokeTest FAILED\n",
    );
    child.stdout.write(
      "an unrelated log containing ProbeTest > method() FAILED\n",
    );
    if (task !== "uiSmokeTest")
      child.stdout.write("ProbeTest > method() FAILED\n");
    await new Promise((resolve) => setTimeout(resolve, 50));
    exit(0);
    assert.equal(await result, 0);
    assert.equal(stops.length, 0);
    if (task !== "uiSmokeTest")
      assert.deepEqual(launches[0].args, [task, "--rerun-tasks"]);
  });

test("recognizes the UI test's Remote Robot startup timeout", () => {
  const error = new Error("Gradle UI smoke test failed");
  error.processOutput =
    "robot server at http://127.0.0.1:8082 did not come up within 180s";

  assert.equal(isRobotStartupFailure(error), true);
});

test("binds host evidence to the requested plugin archive even when old builds remain", (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), "cc-jb-archive-version-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const oldArchive = path.join(root, "chainlesschain-ide-bridge-0.4.117.zip");
  const currentArchive = path.join(
    root,
    "chainlesschain-ide-bridge-0.4.118.zip",
  );
  writeFileSync(oldArchive, "old artifact");
  assert.equal(findPluginArchive(root, "0.4.118"), null);
  writeFileSync(currentArchive, "current artifact");
  assert.equal(findPluginArchive(root, "0.4.118"), currentArchive);
  assert.throws(
    () => findPluginArchive(root, "../../0.4.118"),
    /Invalid plugin archive version/,
  );
});

test("recognizes the host driver's Remote Robot startup timeout", () => {
  assert.equal(
    isRobotStartupFailure(
      new Error("Remote Robot did not become ready within 1200000ms"),
    ),
    true,
  );
});

test("recognizes an IDE process that exits during startup", () => {
  assert.equal(
    isRobotStartupFailure(
      new Error("sandbox IDE exited before Remote Robot became ready"),
    ),
    true,
  );
});

test("does not retry a real journey assertion failure", () => {
  assert.equal(
    isRobotStartupFailure(
      new Error("expected the approval card to be visible"),
    ),
    false,
  );
});

test("requires actual session replacement and restart after one confirmed model save", (t) => {
  const entries = [
    {
      command: "model-probe",
      probe: "journey:model:initial-before",
      sessionId: "saved-chat",
      processId: 100,
      processInstanceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      model: "deterministic-host-peer",
    },
    {
      command: "llm-configure",
      model: "ui-config-model",
      visionModel: "ui-config-vision",
    },
    ...Array.from({ length: 3 }, () => ({
      command: "config-list",
      model: "ui-config-model",
    })),
    { command: "llm-test", model: "ui-config-model" },
    {
      command: "model-probe",
      probe: "journey:model:initial-after",
      sessionId: "saved-chat",
      processId: 101,
      processInstanceId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      model: "ui-config-model",
      visionModel: "ui-config-vision",
    },
    {
      command: "model-probe",
      probe: "journey:model:restart",
      sessionId: "saved-chat",
      processId: 102,
      processInstanceId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      model: "ui-config-model",
      visionModel: "ui-config-vision",
    },
  ].map((entry) => ({ direction: "command", ...entry }));
  const trace = writeMetrics(t, entries);
  assert.equal(
    verifyModelConfigurationFixtureLedger(trace).existingSessionReload,
    true,
  );
  for (const [reusedIndex, originalIndex] of [
    [6, 0],
    [7, 6],
  ]) {
    const reusedPid = structuredClone(entries);
    reusedPid[reusedIndex].processId = reusedPid[originalIndex].processId;
    writeFileSync(
      trace,
      reusedPid.map((entry) => JSON.stringify(entry)).join("\n"),
    );
    assert.equal(
      verifyModelConfigurationFixtureLedger(trace).existingSessionReload,
      true,
    );
  }
  for (const mutate of [
    (copy) => {
      copy[6].processInstanceId = copy[0].processInstanceId;
    },
    (copy) => {
      copy[7].processInstanceId = copy[6].processInstanceId;
    },
    (copy) => {
      delete copy[7].processInstanceId;
    },
    (copy) => {
      copy[6].processInstanceId = "";
    },
    (copy) => {
      copy[6].sessionId = "new-chat";
    },
    (copy) => {
      copy[7].model = "unsaved-must-not-apply";
    },
    (copy) => {
      copy[7].sessionId = "different-restored-chat";
    },
    (copy) => {
      copy.push({ ...copy[1] });
    },
    (copy) => {
      copy.splice(5, 1);
    },
  ]) {
    const copy = structuredClone(entries);
    mutate(copy);
    writeFileSync(trace, copy.map((entry) => JSON.stringify(entry)).join("\n"));
    assert.throws(
      () => verifyModelConfigurationFixtureLedger(trace),
      /Model configuration evidence/,
    );
  }
});

test("requires audited readiness and quiescence before 100 SLA samples", (t) => {
  const metricsPath = writeMetrics(t, [
    ...readinessRecords(),
    quiescenceRecord(),
    ...measuredRecords(),
  ]);

  assert.deepEqual(
    {
      samples: verifyWorkbenchVisibilityMetrics(metricsPath).samples,
      p95LatencyMs: verifyWorkbenchVisibilityMetrics(metricsPath).p95LatencyMs,
      thresholdMs: verifyWorkbenchVisibilityMetrics(metricsPath).thresholdMs,
      readinessSamples:
        verifyWorkbenchVisibilityMetrics(metricsPath).readinessSamples,
      quiescenceStableProbes:
        verifyWorkbenchVisibilityMetrics(metricsPath).quiescenceStableProbes,
    },
    {
      samples: 100,
      p95LatencyMs: 195,
      thresholdMs: 2_000,
      readinessSamples: 40,
      quiescenceStableProbes: 4,
    },
  );
});

test("rejects a measurement that starts before the quiescence proof", (t) => {
  const samples = measuredRecords();
  const metricsPath = writeMetrics(t, [
    ...readinessRecords(),
    samples[0],
    quiescenceRecord(),
    ...samples.slice(1),
  ]);

  assert.throws(
    () => verifyWorkbenchVisibilityMetrics(metricsPath),
    /readiness -> quiescence -> measurement/,
  );
});

test("records the validated Workbench summary before failing the P95 gate", (t) => {
  const samples = measuredRecords();
  for (const sample of samples.slice(-6)) sample.latencyMs = 2_128;
  const metricsPath = writeMetrics(t, [
    ...readinessRecords(),
    quiescenceRecord(),
    ...samples,
  ]);

  const summaries = [];
  assert.throws(
    () =>
      verifyWorkbenchVisibilityMetrics(metricsPath, (summary) =>
        summaries.push(summary),
      ),
    /needs_input visibility P95 SLA/,
  );
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].p95LatencyMs, 2_128);
  assert.equal(summaries[0].thresholdMs, 2_000);
  assert.equal(summaries[0].slaPassed, false);
  assert.equal(summaries[0].samples, 100);
});

test("rejects readiness records that continue after the stable condition", (t) => {
  const metricsPath = writeMetrics(t, [
    ...readinessRecords(WORKBENCH_READINESS_MINIMUM_SAMPLES + 1),
    quiescenceRecord(),
    ...measuredRecords(),
  ]);

  assert.throws(
    () => verifyWorkbenchVisibilityMetrics(metricsPath),
    /continued after readiness/,
  );
});
