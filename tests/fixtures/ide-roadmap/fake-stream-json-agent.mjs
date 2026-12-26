#!/usr/bin/env node

/**
 * Deterministic stream-json peer for real VS Code and JetBrains host journeys.
 *
 * Each host driver puts a wrapper for this file at the front of PATH only for
 * its sandbox IDE process. Production plugin code is therefore exercised
 * unchanged: it still resolves `cc`, spawns a persistent agent, writes NDJSON,
 * and renders protocol events through the normal ConversationView pipeline.
 */

import {
  appendFileSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import readline from "node:readline";
import { randomUUID } from "node:crypto";
import { buildSessionProjection } from "../../../packages/cli/src/lib/session-projection.js";
import { withFileLock } from "../../../packages/cli/src/lib/with-file-lock.js";
import { waitForInitGate } from "./init-gate.mjs";
import { inputReceiptPeer } from "./input-receipt-peer.mjs";

const argv = process.argv.slice(2);
const processInstanceId = randomUUID();
const statePath = process.env.CC_UI_FIXTURE_STATE || "";
const tracePath = process.env.CC_UI_FIXTURE_TRACE || "";
const steeringJourney = process.env.CC_UI_STEERING === "1";
const timelineFixture = JSON.parse(
  readFileSync(
    new URL(
      "../../../packages/vscode-extension/src/__fixtures__/checkpoint-timeline/cases.json",
      import.meta.url,
    ),
    "utf8",
  ),
);

function emit(event) {
  trace({ direction: "out", processId: process.pid, event });
  process.stdout.write(`${JSON.stringify(event)}\n`);
}

function trace(record) {
  if (!tracePath) return;
  try {
    appendFileSync(
      tracePath,
      `${JSON.stringify({ at: new Date().toISOString(), ...record, processInstanceId })}\n`,
      { encoding: "utf8", mode: 0o600 },
    );
  } catch {
    // Evidence capture is useful but must never change protocol behavior.
  }
}

function option(name, fallback = "") {
  const index = argv.indexOf(name);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
}

function readState() {
  if (!statePath) return { sessions: {} };
  try {
    const value = JSON.parse(readFileSync(statePath, "utf8"));
    if (
      !value ||
      typeof value !== "object" ||
      !value.sessions ||
      typeof value.sessions !== "object" ||
      Array.isArray(value.sessions)
    ) {
      throw new Error("invalid UI fixture state");
    }
    return value;
  } catch (error) {
    // Only an absent ledger starts a new journey. A truncated/corrupt ledger
    // must not advertise the initial 'done' row and a different item revision.
    if (error.code === "ENOENT") return { sessions: {} };
    throw error;
  }
}

function writeState(value) {
  if (!statePath) return;
  // Polling projection processes run concurrently with daemon reply/resume.
  // Publish a complete snapshot by same-directory rename so those readers
  // see either the prior state or the new state, never a truncated JSON file.
  const temporaryPath = `${statePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporaryPath, `${JSON.stringify(value)}\n`, {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx",
    });
    const deadline = Date.now() + 1000;
    for (;;) {
      try {
        renameSync(temporaryPath, statePath);
        break;
      } catch (error) {
        // Windows may briefly retain a reader's handle. Keep the old snapshot
        // intact while retrying replacement; never unlink it as a workaround.
        if (
          process.platform !== "win32" ||
          !["EPERM", "EACCES", "EBUSY"].includes(error.code) ||
          Date.now() >= deadline
        )
          throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
      }
    }
  } catch (error) {
    try {
      unlinkSync(temporaryPath);
    } catch {
      // Preserve the publication failure; any locked temporary file remains
      // in this journey's isolated directory for diagnostics and cleanup.
    }
    throw error;
  }
}

function mutateState(update) {
  const mutate = () => {
    const state = readState();
    const result = update(state);
    writeState(state);
    return result;
  };
  // Atomic publication protects readers; serializing the whole mutation also
  // prevents simultaneous chat tabs from overwriting one another's counters.
  return statePath
    ? withFileLock(statePath, mutate, { failIfUnavailable: true })
    : mutate();
}

// Separate from the chat ledger: a long-lived agent must not overwrite settings
// saved by a one-shot config process when it later records a turn.
function readModelConfig() {
  try {
    return JSON.parse(readFileSync(`${statePath}.llm.json`, "utf8"));
  } catch {
    return {
      provider: "ollama",
      model: "deterministic-host-peer",
      baseUrl: "http://127.0.0.1:11434",
      visionModel: "",
      apiKey: null,
    };
  }
}

async function handleModelConfigCommand() {
  if (argv[0] === "config" && argv[1] === "list") {
    const llm = readModelConfig();
    trace({ direction: "command", command: "config-list", model: llm.model });
    writeJson({ llm });
    return true;
  }
  if (argv[0] === "llm" && argv[1] === "configure") {
    let input = "";
    for await (const chunk of process.stdin) {
      input += chunk;
      if (input.length > 16_384)
        throw new Error("fixture config input too large");
    }
    const value = JSON.parse(input);
    // This deterministic host journey uses a keyless local-model configuration.
    // Refuse credentials instead of ever recording them in fixture evidence.
    if (
      !statePath ||
      value.provider !== "ollama" ||
      value.apiKey ||
      !value.model
    )
      throw new Error("fixture accepts only a named keyless Ollama connection");
    const llm = {
      provider: value.provider,
      model: String(value.model),
      baseUrl: String(value.baseUrl),
      visionModel: String(value.visionModel || ""),
      apiKey: null,
    };
    writeFileSync(`${statePath}.llm.json`, `${JSON.stringify(llm)}\n`, {
      mode: 0o600,
    });
    trace({
      direction: "command",
      command: "llm-configure",
      model: llm.model,
      visionModel: llm.visionModel,
    });
    writeJson({ ok: true });
    return true;
  }
  if (argv[0] === "llm" && argv[1] === "test") {
    trace({
      direction: "command",
      command: "llm-test",
      model: readModelConfig().model,
    });
    process.stdout.write("fixture saved connection accepted\n");
    return true;
  }
  return false;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function writeJson(value) {
  const serialized = JSON.stringify(value);
  trace({
    direction: "out",
    event: "command-json",
    command: argv.slice(0, 2).join("-"),
    chars: serialized.length,
    firstCodePoint: serialized.codePointAt(0) ?? null,
    lastCodePoint: serialized.codePointAt(serialized.length - 1) ?? null,
  });
  process.stdout.write(`${serialized}\n`);
}

async function exitAfterStdout(code = 0) {
  // stdout is a non-blocking pipe in every real-host journey. Calling
  // process.exit() immediately after writeJson() can truncate the machine JSON
  // before older Electron/Extension Host combinations drain it. An ordered
  // zero-byte write callback proves every earlier chunk has flushed.
  await new Promise((resolve) => process.stdout.write("", resolve));
  process.exit(code);
}

const WORKBENCH_SESSION_ID = "ui-workbench-session";
const WORKBENCH_BACKGROUND_ID = "ui-workbench-background";

function workbenchStage(state = readState()) {
  const stage = String(state.workbench?.stage || "stopped");
  return new Set(["stopped", "needs_input", "done"]).has(stage)
    ? stage
    : "stopped";
}

function workbenchProjection() {
  const state = readState();
  const stage = workbenchStage(state);
  const background = {
    id: WORKBENCH_BACKGROUND_ID,
    title: "Workbench lifecycle fixture",
    status: stage === "needs_input" ? "running" : "completed",
    phase: stage,
    sessionId: WORKBENCH_SESSION_ID,
    interactive: true,
    cwd: process.cwd(),
    heartbeatAt: Date.parse("2026-08-06T00:04:00.000Z"),
    governance: { owner: "ui-host-fixture" },
  };
  if (stage === "needs_input") {
    background.pendingQuestion = {
      requestId: "ui-workbench-question",
      question: "Choose the deterministic workbench answer",
      options: ["alpha", "beta"],
    };
  }
  const artifacts =
    stage === "done"
      ? [
          {
            id: "ui-workbench-artifact",
            sessionId: WORKBENCH_SESSION_ID,
            title: "workbench-result.md",
            kind: "report",
            createdAt: "2026-08-06T00:08:00.000Z",
          },
        ]
      : [];
  return buildSessionProjection({
    generatedAt: "2026-08-06T00:10:00.000Z",
    local: [
      {
        id: WORKBENCH_SESSION_ID,
        title: "Workbench saved session",
        workspace: process.cwd(),
        updated_at: "2026-08-06 00:00:00",
      },
    ],
    background: [background],
    remote: [
      {
        remoteSessionId: "ui-workbench-remote",
        agentSessionId: WORKBENCH_SESSION_ID,
        peerId: "ui-host-peer",
        alive: true,
        port: 18888,
        host: "127.0.0.1",
        mode: "fixture",
      },
    ],
    team: [
      {
        id: "ui-workbench-team",
        kind: "team",
        status: "blocked",
        owner: "team:ui-workbench-team",
        updatedAt: Date.parse("2026-08-06T00:06:00.000Z"),
        units: [
          {
            key: "review",
            sessionId: "ui-workbench-team-session",
            status: "blocked",
            sideEffects: { unknown: 1 },
          },
        ],
      },
    ],
    workflow: [
      {
        id: "ui-workbench-workflow",
        sessionId: "ui-workbench-workflow",
        stage: "plan",
        hasPlan: true,
        approved: false,
        cwd: process.cwd(),
        updatedAt: "2026-08-06T00:05:00.000Z",
      },
    ],
    artifacts,
    prLinks:
      stage === "done"
        ? {
            [WORKBENCH_SESSION_ID]: [
              {
                number: 88,
                repo: "chainlesschain/chainlesschain",
                url: "https://github.com/chainlesschain/chainlesschain/pull/88",
                state: "merged",
                updatedAt: Date.parse("2026-08-06T00:09:00.000Z"),
              },
            ],
          }
        : {},
  });
}

function updateWorkbench(stage, details = {}) {
  return mutateState((state) => {
    state.workbench = {
      ...(state.workbench || {}),
      ...details,
      stage,
    };
    return state.workbench;
  });
}

function handleWorkbenchCommand() {
  if (argv[0] === "session" && argv[1] === "projection") {
    trace({ direction: "command", command: "session-projection" });
    writeJson(workbenchProjection());
    return true;
  }
  if (argv[0] === "daemon" && argv[1] === "resume") {
    const id = String(argv[2] || "");
    const prompt = String(argv[3] || "");
    if (id !== WORKBENCH_BACKGROUND_ID || !prompt) {
      process.stderr.write("invalid workbench resume request\n");
      process.exitCode = 1;
      return true;
    }
    const stage = workbenchStage();
    if (stage !== "stopped" && stage !== "done") {
      process.stderr.write(`workbench session cannot resume from ${stage}\n`);
      process.exitCode = 1;
      return true;
    }
    const workbench = updateWorkbench("needs_input", {
      dispatchPrompt: prompt,
    });
    trace({
      direction: "command",
      command: "daemon-resume",
      id,
      stage: workbench.stage,
    });
    writeJson({ id, accepted: true, phase: workbench.stage });
    return true;
  }
  if (argv[0] === "daemon" && argv[1] === "reply") {
    const id = String(argv[2] || "");
    const prompt = String(argv[3] || "");
    if (
      id !== WORKBENCH_BACKGROUND_ID ||
      !prompt ||
      workbenchStage() !== "needs_input"
    ) {
      process.stderr.write("invalid workbench reply request\n");
      process.exitCode = 1;
      return true;
    }
    const workbench = updateWorkbench("done", { replyPrompt: prompt });
    trace({
      direction: "command",
      command: "daemon-reply",
      id,
      stage: workbench.stage,
    });
    writeJson({ id, accepted: true, queued: 1, phase: workbench.stage });
    return true;
  }
  if (argv[0] === "daemon" && argv[1] === "view") {
    writeJson({
      session: {
        id: WORKBENCH_BACKGROUND_ID,
        phase: workbenchStage(),
        sessionId: WORKBENCH_SESSION_ID,
      },
      log: "deterministic workbench fixture",
    });
    return true;
  }
  return false;
}

function projectionForSession(sessionId) {
  const projection = clone(timelineFixture.projection);
  projection.sessionId = sessionId;
  for (const entry of projection.entries) {
    for (const candidate of entry.actions) {
      if (candidate.submission) candidate.submission.sessionId = sessionId;
    }
  }
  return projection;
}

function timelineEntry(projection, turnId) {
  return projection.entries.find((entry) => entry.turnId === turnId) || null;
}

function workspaceConfirmation(action) {
  if (!new Set(["restore-code", "restore-both"]).has(action)) return null;
  return clone(timelineFixture.actionPreview.confirmationSubmission.workspace);
}

function branchResult(submission) {
  if (submission.action !== "branch") return null;
  return {
    branchSessionId: `${submission.sessionId}-branch-${submission.turnId}`,
    parentSessionId: submission.sessionId,
    warnings: ["partial-coverage", "irreversible-side-effects"],
  };
}

function previewTimelineAction(submission) {
  const projection = projectionForSession(submission.sessionId);
  const entry = timelineEntry(projection, submission.turnId);
  if (!entry)
    return {
      schema: "cc-checkpoint-timeline-result/v1",
      version: 1,
      ok: false,
    };
  const action = submission.action;
  const includesCode = action === "restore-code" || action === "restore-both";
  const includesConversation = action !== "restore-code";
  return {
    schema: "cc-checkpoint-timeline-result/v1",
    version: 1,
    ok: true,
    mode: "preview",
    action,
    sessionId: submission.sessionId,
    turnId: submission.turnId,
    revision: submission.revision,
    coverage: entry.coverage,
    excludedPaths: clone(entry.excludedPaths),
    irreversibleSideEffects: clone(entry.irreversibleSideEffects),
    warnings: clone(entry.warnings || []),
    confirmationRequired: true,
    code: includesCode
      ? {
          checkpointId: submission.checkpointId,
          modified: ["src/a.js"],
          added: [],
          deleted: ["old.js"],
        }
      : null,
    conversation: includesConversation
      ? { beforeMessages: 9, afterMessages: 4, affectedMessages: 5 }
      : null,
    branch: branchResult(submission),
    confirmationSubmission: {
      schema: "cc-checkpoint-timeline-confirmation/v1",
      version: 1,
      authority: "cli",
      submission: clone(submission),
      workspace: workspaceConfirmation(action),
      digest: `sha256:${"6".repeat(64)}`,
    },
  };
}

function commitTimelineAction(confirmation) {
  const submission = confirmation?.submission || {};
  const projection = projectionForSession(
    submission.sessionId || "ui-host-session",
  );
  const entry = timelineEntry(projection, submission.turnId);
  if (!entry)
    return {
      schema: "cc-checkpoint-timeline-result/v1",
      version: 1,
      ok: false,
    };
  return {
    schema: "cc-checkpoint-timeline-result/v1",
    version: 1,
    ok: true,
    mode: "commit",
    action: submission.action,
    sessionId: submission.sessionId,
    turnId: submission.turnId,
    revision: submission.revision,
    coverage: entry.coverage,
    excludedPaths: clone(entry.excludedPaths),
    irreversibleSideEffects: clone(entry.irreversibleSideEffects),
    result: {
      code:
        submission.action === "restore-code" ||
        submission.action === "restore-both"
          ? { restored: true, checkpointId: submission.checkpointId }
          : null,
      conversation:
        submission.action !== "restore-code"
          ? { restored: true, afterMessages: 4 }
          : null,
      branch: branchResult(submission),
    },
  };
}

function handleCheckpointCommand() {
  const sessionId = option("-s", "ui-host-session");
  if (argv[1] === "timeline") {
    trace({ direction: "command", command: "checkpoint-timeline", sessionId });
    writeJson(projectionForSession(sessionId));
    return true;
  }
  if (argv[1] === "action") {
    let envelope;
    try {
      envelope = JSON.parse(option("--submission", "{}"));
    } catch {
      envelope = {};
    }
    const mode = argv.includes("--preview") ? "preview" : "confirm";
    const submission = mode === "preview" ? envelope : envelope.submission;
    trace({
      direction: "command",
      command: "checkpoint-action",
      mode,
      sessionId,
      action: submission?.action || null,
      turnId: submission?.turnId || null,
    });
    writeJson(
      mode === "preview"
        ? previewTimelineAction(envelope)
        : commitTimelineAction(envelope),
    );
    return true;
  }
  return false;
}

function textDelta(text) {
  emit({
    type: "stream_event",
    event: { delta: { type: "text_delta", text } },
  });
}

function finish(turn, result, extra = {}) {
  emit({
    type: "result",
    subtype: "success",
    is_error: false,
    turn,
    result,
    usage: { input_tokens: 32, output_tokens: 12 },
    ...(canonical
      ? {
          session_id: sessionId,
          transcript_refs: canonical.finish(
            sessionId,
            result,
            acceptedInputs.get(turn),
          ),
        }
      : {}),
    ...extra,
  });
  acceptedInputs.delete(turn);
}

// Binary discovery must not initialize storage or contend for Windows ACLs.
if (argv.includes("--version")) {
  trace({
    direction: "command",
    command: "version",
    canonicalStorageInitialized: false,
  });
  process.stdout.write("0.999.0-ui-journey\n");
  await exitAfterStdout(0);
}

if (argv[0] === "review" && argv[1] === "--snapshot-json") {
  trace({ direction: "command", command: "review", cwd: process.cwd(), argv });
  if (argv.at(-1) === "--paths=legacy") {
    await new Promise((resolve) =>
      process.stderr.write(
        "error: unknown option '--snapshot-json'\n",
        resolve,
      ),
    );
    await exitAfterStdout(1);
  }
  const file = argv.at(-1).slice("--paths=".length);
  if (
    argv.length !== 4 ||
    argv[2] !== "--staged" ||
    !argv[3].startsWith("--paths=")
  )
    await exitAfterStdout(2);
  emit({
    schema: "chainlesschain.review/v1",
    scope: "staged",
    snapshot: {
      id: "fixture-snapshot",
      left: "fixture-head",
      right: "index",
      files: [file],
      skipped: [{ path: "binary.bin", reason: "binary" }],
    },
    complete: false,
    failures: [{ stage: "input", code: "binary" }],
    findings: [
      {
        path: file,
        line: 4,
        severity: "High",
        category: "correctness",
        failure_scenario: "Fixture claim",
        evidence: "Fixture evidence",
        verified: true,
        anchor: { id: "fixture-comment", line: 4, status: "current" },
      },
    ],
    summary: { total: 1 },
  });
  await exitAfterStdout(1);
}

// Hold before importing/initializing the real store. On a cold Windows start
// its first ACL setup can otherwise consume the host's entire init deadline.
const fixtureAgentSessionId =
  argv[0] === "agent"
    ? option(
        "--resume",
        process.env.CC_UI_CANONICAL_ROOT
          ? `ui-host-${randomUUID()}`
          : "ui-host-session",
      )
    : null;
if (
  fixtureAgentSessionId !== null &&
  (await waitForInitGate(fixtureAgentSessionId, trace)) === "exit-before-init"
) {
  trace({
    direction: "fixture",
    command: "init-gate-exit-before-init",
    sessionId: fixtureAgentSessionId,
    processId: process.pid,
    code: 86,
  });
  await exitAfterStdout(86);
}

const canonical = process.env.CC_UI_CANONICAL_ROOT
  ? await (
      await import("./canonical-transcript-peer.mjs")
    ).canonicalTranscriptPeer(process.env.CC_UI_CANONICAL_ROOT, trace)
  : null;
if (canonical && (await canonical.command(argv)))
  await exitAfterStdout(process.exitCode || 0);

const receiptPeer = canonical || inputReceiptPeer(statePath);
if (
  !canonical &&
  receiptPeer &&
  argv[0] === "session" &&
  argv[1] === "show" &&
  argv.includes("--input-receipt")
) {
  const separator = argv.indexOf("--");
  const queriedSession = separator >= 0 ? argv[separator + 1] : argv[2];
  writeJson(receiptPeer.query(queriedSession, option("--input-receipt")));
  await exitAfterStdout(0);
}

if (await handleModelConfigCommand()) await exitAfterStdout(0);

// ConversationView probes these after a turn. Keep machine output valid so a
// successful journey does not collect unrelated parse warnings.
if (argv[0] === "context") {
  process.stdout.write(
    `${JSON.stringify({ total: 44, window: 4096, pct: 1, overflow: false })}\n`,
  );
  await exitAfterStdout(0);
}

if (argv[0] === "checkpoint" && handleCheckpointCommand()) {
  await exitAfterStdout(0);
}

if (handleWorkbenchCommand()) {
  await exitAfterStdout(process.exitCode || 0);
}

if (argv[0] !== "agent") {
  process.stdout.write("\n");
  await exitAfterStdout(0);
}

const sessionId = fixtureAgentSessionId;
const canonicalPrior = canonical?.start(sessionId);
const acceptedInputs = new Map();
const state = readState();
const savedModelConfig = readModelConfig();
const sessionModel = option("--model", savedModelConfig.model);
const sessionProvider = option("--provider", savedModelConfig.provider);
const priorMessages =
  canonicalPrior?.messages ?? Number(state.sessions[sessionId] || 0);
let turn = canonicalPrior?.turns ?? Math.floor(priorMessages / 2);
let pending = null;
let interruptedTimer = null;

emit({
  type: "system",
  subtype: "init",
  protocol_version: 1,
  provider: sessionProvider,
  model: sessionModel,
  session_id: sessionId,
  permission_mode: option("--permission-mode", "default"),
  resumed_messages: priorMessages,
  slash_commands: ["compact", "context", "cost", "doctor"],
  ...(steeringJourney ? { user_delivery: { version: 1 } } : {}),
  ...(receiptPeer ? { input_receipts: { version: 1 } } : {}),
});

function rememberTurn() {
  mutateState((current) => {
    current.sessions[sessionId] = Math.max(
      Number(current.sessions[sessionId] || 0),
      turn * 2,
    );
  });
}

function handleUser(event) {
  const accepted = receiptPeer?.accept(sessionId, event, emit);
  if (accepted?.duplicate) {
    emit({
      type: "result",
      subtype: "input_already_accepted",
      session_id: sessionId,
      is_error: false,
      result: "",
    });
    return;
  }
  turn += 1;
  if (accepted) acceptedInputs.set(turn, accepted);
  rememberTurn();
  const text = String(event.text || "");

  // Keep the first turn open so each native composer control can send its
  // own message while the IDE still sees an active turn.
  if (
    steeringJourney &&
    ["journey:steering-queue", "journey:steering-adjust"].includes(text)
  ) {
    return;
  }

  if (canonical && text.startsWith("journey:history-")) {
    const current = turn;
    textDelta("checking history fixture\n");
    emit({
      type: "tool_use",
      tool: "read_file",
      args: { path: "fixture.txt" },
    });
    emit({
      type: "tool_result",
      tool: "read_file",
      result: "fixture tool diagnostic",
    });
    // A remains pending long enough to complete while the other tab is active.
    setTimeout(
      () => {
        textDelta(`canonical answer ${text.slice("journey:history-".length)}`);
        finish(
          current,
          `canonical answer ${text.slice("journey:history-".length)}`,
        );
      },
      text === "journey:history-A" ? 5000 : 40,
    );
    return;
  }

  if (text.includes("journey:model")) {
    trace({
      direction: "command",
      command: "model-probe",
      sessionId,
      processId: process.pid,
      model: sessionModel,
      visionModel: savedModelConfig.visionModel,
      probe: text,
    });
    finish(
      turn,
      `fixture model ${sessionModel}; vision=${savedModelConfig.visionModel || "none"}; probe=${text}`,
    );
    return;
  }

  if (text.includes("journey:plan")) {
    pending = { kind: "plan", turn };
    emit({
      type: "plan_update",
      active: true,
      state: "awaiting_approval",
      plan_id: `fixture-plan-${turn}`,
      plan_version: 1,
      risk: "low",
      execution_lock: { revision: turn, locked: true },
      items: [
        {
          id: "fixture-inspect",
          title: "Inspect fixture",
          tool: "read_file",
          status: "pending",
        },
        {
          id: "fixture-verify",
          title: "Run verification",
          tool: "run_command",
          status: "pending",
        },
      ],
    });
    return;
  }

  if (text.includes("journey:permission")) {
    pending = { kind: "approval", turn, id: `fixture-approval-${turn}` };
    emit({
      type: "approval_request",
      id: pending.id,
      tool: "run_command",
      command: "npm test -- --fixture",
      risk: "medium",
      reason: "Deterministic host-journey approval",
    });
    return;
  }

  if (text.includes("journey:question")) {
    pending = { kind: "question", turn, id: `fixture-question-${turn}` };
    emit({
      type: "question_request",
      id: pending.id,
      question: "Choose the deterministic fixture answer",
      options: ["alpha", "beta"],
      multiSelect: false,
    });
    return;
  }

  if (text.includes("journey:stop")) {
    pending = { kind: "interrupt", turn };
    textDelta(`fixture stop waiting #${turn}`);
    return;
  }

  if (text === "journey:stream" && turn === 1) {
    const progress = {
      type: "mcp_tool_progress",
      version: 1,
      session_id: sessionId,
      call: 1,
    };
    emit({ ...progress, sequence: 2, percent: 40, done: false });
    emit({ ...progress, sequence: 1, percent: 90, done: false });
    emit({ ...progress, sequence: 3, percent: 40, done: true });
    emit({ ...progress, sequence: 4, percent: 95, done: false });
    emit({
      type: "saved_test_check",
      issues: [1, 17].map((column, i) => ({
        path: "tests/draft.test.js",
        line: 4,
        column,
        code: "unbound-identifier",
        name: "privateSymbol" + i,
      })),
    });
  }
  textDelta(`fixture stream part A #${turn} `);
  setTimeout(() => {
    textDelta(`fixture stream complete #${turn}`);
    finish(turn, `fixture stream complete #${turn}`);
  }, 40);
}

function handleControl(event) {
  if (event.type === "interrupt" && pending?.kind === "interrupt") {
    const stoppedTurn = pending.turn;
    // Deliberately leave enough time for the UI's second-click force-stop path.
    // A single Stop still resolves normally after the grace period.
    interruptedTimer = setTimeout(() => {
      pending = null;
      emit({
        type: "result",
        subtype: "interrupted",
        interrupted: true,
        is_error: false,
        turn: stoppedTurn,
      });
    }, 3_000);
    return;
  }

  if (event.type === "plan" && pending?.kind === "plan") {
    const planTurn = pending.turn;
    const action = String(event.action || "");
    pending = null;
    emit({
      type: "plan_update",
      active: false,
      state: action === "reject" ? "rejected" : "approved",
      plan_id: `fixture-plan-${planTurn}`,
      plan_version: 2,
      items: [
        {
          id: "fixture-inspect",
          title: "Inspect fixture",
          tool: "read_file",
          status: action === "approve" ? "completed" : "pending",
        },
        {
          id: "fixture-verify",
          title: "Run verification",
          tool: "run_command",
          status: "pending",
        },
      ],
      note: `fixture plan ${action}`,
    });
    textDelta(`fixture plan ${action} #${planTurn}`);
    finish(planTurn, `fixture plan ${action} #${planTurn}`);
    return;
  }

  if (
    event.type === "approval" &&
    pending?.kind === "approval" &&
    event.id === pending.id
  ) {
    const approval = pending;
    pending = null;
    emit({
      type: "approval_resolved",
      id: approval.id,
      approved: event.approve === true,
      via: "ui-host-fixture",
    });
    const answer = `fixture permission ${event.approve === true ? "approved" : "denied"} #${approval.turn}`;
    textDelta(answer);
    // The transcript reconciles streamed text with the authoritative result.
    // Keep the journey marker in that final text so observing it cannot race
    // the renderer's handling of these adjacent events.
    finish(approval.turn, answer);
    return;
  }

  if (
    event.type === "answer" &&
    pending?.kind === "question" &&
    event.id === pending.id
  ) {
    const question = pending;
    pending = null;
    emit({ type: "question_resolved", id: question.id, via: "user-answer" });
    textDelta(`fixture answer ${String(event.answer)} #${question.turn}`);
    finish(question.turn, "fixture question settled");
  }
}

const input = readline.createInterface({ input: process.stdin });
input.on("line", (line) => {
  let event;
  try {
    event = JSON.parse(line);
  } catch {
    return;
  }
  trace({ direction: "in", sessionId, processId: process.pid, event });
  if (event?.type === "user") handleUser(event);
  else handleControl(event || {});
});

input.on("close", () => {
  if (interruptedTimer) clearTimeout(interruptedTimer);
  process.exit(0);
});
