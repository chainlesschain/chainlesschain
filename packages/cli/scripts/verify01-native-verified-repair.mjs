/** Bind each correction to its immediately preceding independently tested draft. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, stripVTControlCharacters } from "node:util";
import { HEADLESS_EXIT_CODES } from "../src/lib/exit-codes.cjs";
import { inspectIdeProtocol } from "../src/lib/eval/verify01-host-evidence.js";
import { lkDiagnosticStreamUsage } from "./verify01-lk-diagnostic-broker.mjs";
import {
  LK_PUBLIC_FAILURE_FEEDBACK_POLICY,
  LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY,
  LK_PUBLIC_CASE_FEEDBACK_POLICY,
  LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY,
  LK_MUTATION_GUIDANCE,
} from "./verify01-lk-followup.mjs";
import {
  parseAgentStream,
  verifyAgentTerminal,
} from "../src/lib/eval/stream-terminal.js";
import {
  artifactFile,
  validateNativeCandidate,
} from "./verify01-native-candidate-artifact.mjs";
import { parseReviewTests } from "./verify01-review-runtime.mjs";

const digest = (bytes) =>
  `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const read = (directory, file) =>
  fs.readFileSync(artifactFile(directory, file));

function isBudgetCandidateFailure(failure) {
  return (
    failure?.stage === "candidate" &&
    ["CANDIDATE_REGRESSION", "TEST_LOAD_FAILED"].includes(failure.code)
  );
}

function rejectedBudgetCheckpoint(row, receipt, report) {
  if (
    row.host?.failureCode !== "budget-exhausted-without-checkpoint" ||
    row.host.failureStage !== "task_execution" ||
    row.brokerStatus?.passed !== true ||
    row.candidateDelivery?.passed !== true ||
    receipt?.pass !== false
  )
    return false;
  const files = row.candidateDelivery.files;
  const checkpoint = row.host.candidateCheckpoint?.files;
  if (
    !Array.isArray(files) ||
    !files.length ||
    !Array.isArray(checkpoint) ||
    checkpoint.length !== files.length ||
    new Set(files.map(({ file }) => file)).size !== files.length ||
    !files.every(
      ({ file, candidateDigest, bytes }) =>
        typeof file === "string" &&
        file.length > 0 &&
        Number.isSafeInteger(bytes) &&
        bytes > 0 &&
        /^sha256:[a-f0-9]{64}$/u.test(candidateDigest) &&
        checkpoint.some(
          (entry) =>
            entry.file === file &&
            entry.digest === candidateDigest &&
            entry.bytes === bytes,
        ),
    )
  )
    return false;
  const failure = receipt.failure;
  if (failure?.stage === "candidate" && failure.code === "CANDIDATE_REGRESSION")
    return failedCandidateExecution(receipt, files);

  if (
    report?.actualGenerationHost?.entry !== "jetbrains" ||
    receipt.taskId !== row.taskId ||
    row.generationAssessment?.recoveryVerified !== true ||
    row.frozenSourceAssessment?.exact !== true ||
    row.frozenSourceAssessment?.contentVerified !== true ||
    failure?.stage !== "mutation" ||
    failure.code !== "MUTANT_NOT_REJECTED_BY_ASSERTION" ||
    failure.outcome !== "behavior_change_survived"
  )
    return false;
  const control = recordedMutationReport(receipt, failure, 0);
  return (
    control?.testResults?.length === files.length &&
    files.every(({ file }) =>
      control.testResults.some(
        (suite) =>
          suite.name === `/workspace/${file}` && suite.status === "passed",
      ),
    )
  );
}

function failedCandidateExecution(
  receipt,
  files,
  { requireFailedTest = false } = {},
) {
  // The checker records baseline and candidate commands in the same receipt.
  // Attribute a saved draft only when the failed run names a delivered file.
  return (
    Array.isArray(receipt.executions) &&
    receipt.executions.some((run) => {
      if (run.setup || run.exitCode !== 1 || run.signal || run.error)
        return false;
      try {
        const report = JSON.parse(run.stdout);
        return report.testResults?.some((suite) => {
          if (
            suite.status !== "failed" ||
            !files.some(({ file }) => suite.name === `/workspace/${file}`)
          )
            return false;
          if (receipt.failure.code === "TEST_LOAD_FAILED") {
            // A no-suite verdict identifies an incomplete draft. Other file
            // load errors can come from dependencies or runner preparation.
            const message = `No test suite found in file ${suite.name}`;
            const { fileFailures = [] } = receipt.failure;
            return (
              report.numTotalTests === 0 &&
              report.testResults.length === 1 &&
              suite.assertionResults?.length === 0 &&
              suite.message === message &&
              receipt.failure.total === 0 &&
              receipt.failure.failedTests?.length === 0 &&
              fileFailures.length === 1 &&
              fileFailures[0].name === suite.name &&
              fileFailures[0].message === message
            );
          }
          return (
            !requireFailedTest ||
            suite.assertionResults?.some((test) => test.status === "failed")
          );
        });
      } catch {
        return false;
      }
    })
  );
}

const VSCODE_BUDGET_FAILURE =
  "CLI model task failed: error_max_turns (iteration budget exhausted)";

function verifyVscodeBudgetCapture(
  directory,
  sampleFile,
  args,
  delivery,
  events,
) {
  const sampleJson = (name) => JSON.parse(sampleFile(name));
  const configBytes = sampleFile("host-config.json"),
    config = JSON.parse(configBytes);
  const prompt = sampleFile("prompt.txt").toString("utf8");
  assert.ok(
    args[0]
      .replaceAll("\\", "/")
      .endsWith(
        "/packages/vscode-extension/test/extension-host/verify01-run.cjs",
      ) &&
      args[1] === "--config" &&
      path.win32.basename(args[2]) === "host-config.json" &&
      args[3] === "--config-digest" &&
      args[4] === digest(configBytes) &&
      args[5] === "--vsix" &&
      args[7] === "--vsix-digest" &&
      /^sha256:[a-f0-9]{64}$/u.test(args[8]) &&
      (!delivery.prepublication ||
        args[8] === delivery.prepublication.files.vscode.digest) &&
      args[9] === "--confirm-live" &&
      args.length === 10 &&
      config.sampleId === delivery.samples[0].sampleId &&
      config.modelTurns === delivery.executionBudgets.modelTurns &&
      config.prompt === prompt &&
      config.provider === delivery.modelTransport.runtimeProvider &&
      config.model === delivery.modelTransport.model &&
      config.permissionMode === "acceptEdits",
    "unbound VS Code invocation",
  );
  const driver = sampleJson("capture/driver-initial.failure.json");
  assert.ok(
    driver.schema === "cc-ide-host-driver-failure/v1" &&
      driver.phase === "initial" &&
      driver.error?.message === VSCODE_BUDGET_FAILURE,
    "missing VS Code host budget failure",
  );
  const protocol = sampleJson("capture/protocol.json");
  const inspected = inspectIdeProtocol(protocol, {
    prompt,
    comparison: config,
  });
  assert.ok(
    inspected.terminalFailure && /^[a-f0-9-]{36}$/u.test(inspected.generation),
  );
  const captureDirectory = path.dirname(
    artifactFile(directory, config.sampleId + "/capture/protocol.json"),
  );
  assert.deepEqual(
    fs
      .readdirSync(captureDirectory)
      .filter(
        (name) =>
          name.endsWith(".ndjson") &&
          !["ui.ndjson", "cdp-discovery.ndjson"].includes(name),
      ),
    [inspected.generation + ".ndjson"],
    "multiple or missing VS Code generations",
  );
  const raw = parseAgentStream(
    sampleFile("capture/" + inspected.generation + ".ndjson"),
  );
  assert.equal(raw.noise.count, 0);
  assert.deepEqual(raw.events, protocol);
  assert.deepEqual(
    protocol.filter((r) => r.direction === "output").map((r) => r.event),
    events,
  );
  assert.deepEqual(protocol.at(-1).event, {
    code: 1,
    signal: null,
    stdoutDrained: true,
  });
  assert.deepEqual(sampleJson("capture/terminal.json").event, events.at(-2));
  assert.equal(events.at(-1).subtype, "end");
  assert.equal(
    events.filter((e) => e.type === "token_usage").length,
    config.modelTurns,
  );
}

// A terminal event alone cannot distinguish a model interruption from a
// rejected draft. Check the original delivery and the independent receipt.
function verifyRejectedBudgetDraft(directory, delivery, row, receipt, files) {
  const native = delivery.samples[0];
  const ide = delivery.entry === "vscode";
  const dialect = ide
    ? "persistent-IDE-with-validated-session-end"
    : "one-shot";
  assert.ok(
    row.generationPassed === false &&
      row.sourceScopePassed === true &&
      row.frozenSourceAssessment?.exact === true &&
      row.frozenSourceAssessment.contentVerified === true &&
      row.generationAssessment?.dialect === dialect &&
      row.generationAssessment.recoveryVerified === true &&
      row.setup?.pass === true &&
      row.candidateDelivery?.passed === true &&
      row.check?.pass === false &&
      !row.check.cleanupFailure &&
      row.passed === false &&
      row.candidateAcceptancePassed === false &&
      receipt?.pass === false &&
      receipt.isolation === "docker" &&
      isBudgetCandidateFailure(receipt.failure) &&
      receipt.tests?.some(
        (t) =>
          t.kind === "baseline" &&
          t.total > 0 &&
          t.total === t.passed &&
          t.failed === 0,
      ) &&
      failedCandidateExecution(receipt, files, { requireFailedTest: ide }),
    "no attributable candidate failure",
  );
  assert.deepEqual(row.host, native.host);
  assert.deepEqual(row.brokerStatus, native.brokerStatus);
  assert.deepEqual(
    files.map((f) => [f.file, f.digest]),
    row.candidateDelivery.files.map((f) => [f.file, f.candidateDigest]),
  );
  for (const { file, bytes } of files) {
    const checked = row.candidateDelivery.files.find(
      (entry) => entry.file === file,
    );
    assert.ok(
      checked.changed === true && checked.bytes === bytes.length,
      "independent delivery bytes differ",
    );
  }
  const terminal = verifyNativeBudgetDelivery(directory, delivery, files);
  assert.deepEqual(row.generationAssessment.terminal, terminal);
}

/** Validate the archived delivery independently of any checker verdict. */
export function verifyNativeBudgetDelivery(directory, delivery, files) {
  const native = delivery.samples[0],
    broker = native.brokerStatus;
  const ide = delivery.entry === "vscode",
    turns = delivery.executionBudgets?.modelTurns;
  assert.ok(
    ["cli", "vscode"].includes(delivery.entry) &&
      native.actualEntry === delivery.entry &&
      delivery.modelTransport?.provider === "lk" &&
      delivery.group === native.actualPlatform + "-" + delivery.entry &&
      native.generationPassed === false &&
      native.failure ===
        (ide
          ? VSCODE_BUDGET_FAILURE + "\niteration-budget-exhausted"
          : "iteration-budget-exhausted") &&
      native.host?.passed === false &&
      native.host.restartRequired === ide &&
      native.host.failure === (ide ? VSCODE_BUDGET_FAILURE : null) &&
      !native.host.cleanupUnconfirmed &&
      !native.host.cleanupFailure,
    "unexpected native budget failure",
  );
  assert.ok(
    Number.isSafeInteger(turns) &&
      turns > 0 &&
      broker?.passed === true &&
      broker.errorCode === null &&
      broker.poisoned === null &&
      Number.isSafeInteger(broker.physicalRequestsStarted) &&
      broker.physicalRequestsStarted >= turns &&
      broker.physicalRequestsStarted <=
        delivery.executionBudgets.physicalRequests,
    "unsettled budget draft broker",
  );

  const sampleFile = (name) => read(directory, native.sampleId + "/" + name);
  const sampleJson = (name) => JSON.parse(sampleFile(name));
  const processReceipt = sampleJson(
    ide ? "commands/host-ui.process.json" : "commands/model.process.json",
  );
  const args = processReceipt.args;
  assert.ok(
    processReceipt.ok === false &&
      processReceipt.exitCode === (ide ? 1 : HEADLESS_EXIT_CODES.MAX_TURNS) &&
      processReceipt.signal === null &&
      processReceipt.error === null &&
      processReceipt.timedOut === false &&
      processReceipt.aborted === false &&
      processReceipt.outputLimit === false &&
      typeof processReceipt.command === "string" &&
      ["node", "node.exe"].includes(
        path.win32.basename(processReceipt.command),
      ) &&
      Array.isArray(args),
    "host did not exit normally at its configured turn budget",
  );
  const stream = sampleFile("model-stream.ndjson");
  const { events } = parseAgentStream(stream);
  const init = events[0],
    final = events.at(ide ? -2 : -1);
  if (ide) {
    verifyVscodeBudgetCapture(directory, sampleFile, args, delivery, events);
  } else {
    assert.ok(
      args[1] === "agent" &&
        args.includes("--ephemeral") &&
        args.includes("--max-turns") &&
        args[args.indexOf("--max-turns") + 1] === String(turns) &&
        args.includes("--output-format") &&
        args[args.indexOf("--output-format") + 1] === "stream-json" &&
        init.max_turns === turns &&
        final.num_turns === turns,
      "CLI process did not exit normally at its configured turn budget",
    );

    assert.ok(
      stream.equals(sampleFile("commands/model.stdout.log")),
      "CLI stream differs from host stdout",
    );
  }
  const terminal = verifyAgentTerminal(stream, { allowSessionEnd: ide });
  assert.deepEqual(terminal.failureCodes, ["result-is-error"]);
  const budgetEvents = events.filter(
    (e) => e.type === "iteration_budget_exhausted",
  );
  assert.ok(
    init?.type === "system" &&
      init.subtype === "init" &&
      typeof init.session_id === "string" &&
      init.session_id.length > 0 &&
      final.session_id === init.session_id &&
      init.model === delivery.modelTransport.model &&
      init.provider === delivery.modelTransport.runtimeProvider &&
      !terminal.observedFallback &&
      terminal.usage &&
      final.subtype === "error_max_turns" &&
      final.is_error === true &&
      events.filter((event) => event.type === "model_response_summary")
        .length === turns &&
      final.budget_recovery?.reason === "turn_budget_exhausted" &&
      budgetEvents.length === 1 &&
      budgetEvents[0].budget === turns,
    "stream is missing its bound budget terminal",
  );
  const outstandingTools = new Map();
  for (const event of events) {
    if (event.type === "tool_use") {
      assert.ok(
        typeof event.id === "string" && !outstandingTools.has(event.id),
        "ambiguous CLI tool call",
      );
      outstandingTools.set(event.id, event.tool);
    } else if (event.type === "tool_result") {
      assert.ok(
        outstandingTools.has(event.id) &&
          outstandingTools.get(event.id) === event.tool,
        "unmatched CLI tool result",
      );
      outstandingTools.delete(event.id);
    }
  }
  assert.equal(outstandingTools.size, 0, "unsettled CLI tools");
  assert.deepEqual(
    final.budget_recovery.saved_files,
    files.map((f) => ({ path: f.file, digest: f.digest })),
  );
  const after = sampleJson("tree-after.json");
  for (const { file, digest, bytes } of files) {
    assert.equal(after[file]?.type, "file");
    assert.equal(after[file].digest, digest);
    assert.equal(after[file].bytes, bytes.length);
  }
  verifyBudgetRequests(directory, delivery, sampleFile);
  return terminal;
}

function readBudgetResponse(sampleFile, attempt, mode) {
  const response = sampleFile(`broker/response-${attempt.id}.${mode}`);
  assert.ok(
    attempt.responseMode === mode &&
      attempt.response?.status === 200 &&
      attempt.response.storedSha256 === digest(response).slice(7) &&
      attempt.response.storedBytes === response.length &&
      attempt.response.originalSha256 === attempt.response.storedSha256 &&
      attempt.response.originalBytes === response.length &&
      attempt.response.sensitiveValueRedacted === false,
    "unbound broker response",
  );
  return response;
}

function verifyReplayDispatch(sampleFile, taskId, id, parent, mode) {
  const dispatch = JSON.parse(sampleFile(`broker/request-${id}.dispatch.json`));
  assert.ok(
    dispatch.id === id &&
      dispatch.taskId === taskId &&
      dispatch.retryOf === parent &&
      dispatch.responseMode === mode,
    "unbound replay dispatch",
  );
  for (const suffix of ["original", "effective"]) {
    const body = (n) => sampleFile(`broker/request-${n}.${suffix}.json`);
    assert.ok(
      body(id).equals(body(parent)),
      "replay request differs from its parent",
    );
  }
}

function verifyBudgetRequests(directory, delivery, sampleFile) {
  const native = delivery.samples[0],
    broker = native.brokerStatus;
  const ide = delivery.entry === "vscode";
  const sampleJson = (name) => JSON.parse(sampleFile(name));
  const receiptDirectory = path.dirname(
    artifactFile(directory, native.sampleId + "/broker/request-1.receipt.json"),
  );
  assert.equal(
    fs
      .readdirSync(receiptDirectory)
      .filter((name) => /^request-\d+\.receipt\.json$/u.test(name)).length,
    broker.physicalRequestsStarted,
    "CLI broker request count does not match its receipts",
  );
  let recoveredParent;
  for (let id = 1; id <= broker.physicalRequestsStarted; id++) {
    const attempt = sampleJson("broker/request-" + id + ".receipt.json");
    assert.equal(attempt.id, id);
    assert.equal(attempt.taskId, native.sampleId);
    if (ide) {
      const response = readBudgetResponse(sampleFile, attempt, "sse");
      const parseResponse = () =>
        lkDiagnosticStreamUsage(response.toString("utf8"), {
          max_tokens: delivery.executionBudgets.outputTokens,
        });
      if (attempt.errorCode) {
        assert.ok(
          !recoveredParent &&
            attempt.retryOf === undefined &&
            delivery.executionBudgets.providerRetries === 1 &&
            attempt.errorCode === "DIAGNOSTIC_LK_PROVIDER_ERROR" &&
            attempt.providerStreamError === "upstream_error" &&
            attempt.usage === null &&
            attempt.actualBilledCostUsd === null &&
            attempt.tokenOnlyEstimateUsd === null,
          "unresolved provider interruption",
        );
        assert.throws(parseResponse, (error) => {
          assert.equal(error.message, attempt.errorCode);
          assert.equal(error.providerStreamType, attempt.providerStreamError);
          assert.deepEqual(
            error.reportedUsage ?? null,
            attempt.providerReportedUsage ?? null,
          );
          return true;
        });
        recoveredParent = id;
        continue;
      }
      const retryOf =
        recoveredParent && id === recoveredParent + 1
          ? recoveredParent
          : undefined;
      assert.equal(attempt.retryOf, retryOf);
      if (retryOf !== undefined)
        verifyReplayDispatch(sampleFile, native.sampleId, id, retryOf, "sse");
      const parsed = parseResponse();
      assert.deepEqual(parsed.usage, attempt.usage);
      assert.equal(parsed.finish, attempt.finish);
      assert.ok(["tool_calls", "stop"].includes(parsed.finish));
    } else if (attempt.errorCode) {
      const response = readBudgetResponse(sampleFile, attempt, "json");
      const dispatch = sampleJson("broker/request-" + id + ".dispatch.json");
      assert.ok(
        !recoveredParent &&
          attempt.retryOf === undefined &&
          delivery.executionBudgets.providerRetries === 1 &&
          attempt.errorCode === "DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN" &&
          attempt.usage === null &&
          attempt.actualBilledCostUsd === null &&
          attempt.tokenOnlyEstimateUsd === null &&
          dispatch.id === id &&
          dispatch.taskId === native.sampleId &&
          dispatch.responseMode === "json" &&
          dispatch.retryOf === undefined &&
          /^[\r\n\t ]*$/u.test(response.toString("utf8")),
        "unresolved provider interruption",
      );
      // A replay can settle the returned work but cannot recover the original
      // request's unknown usage. Both physical requests remain in the ledger.
      recoveredParent = id;
      continue;
    } else if (recoveredParent) {
      const retryOf = id === recoveredParent + 1 ? recoveredParent : undefined;
      assert.equal(attempt.retryOf, retryOf);
      if (retryOf !== undefined) {
        verifyReplayDispatch(sampleFile, native.sampleId, id, retryOf, "json");
        const response = JSON.parse(
          readBudgetResponse(sampleFile, attempt, "json"),
        );
        assert.deepEqual(response.usage, attempt.usage);
        assert.equal(response.choices?.[0]?.finish_reason, attempt.finish);
        assert.ok(["tool_calls", "stop"].includes(attempt.finish));
      }
    }
    assert.ok(
      !attempt.errorCode &&
        attempt.response?.status >= 200 &&
        attempt.response.status < 300 &&
        Number.isSafeInteger(attempt.usage?.prompt_tokens) &&
        attempt.usage.prompt_tokens >= 0 &&
        Number.isSafeInteger(attempt.usage.completion_tokens) &&
        attempt.usage.completion_tokens >= 0,
      "CLI broker receipt is missing settled usage",
    );
  }
  assert.equal(
    broker.usageCompleteRequests,
    broker.physicalRequestsStarted - (recoveredParent ? 1 : 0),
  );
  if (ide || recoveredParent) {
    assert.ok(
      !recoveredParent || recoveredParent < broker.physicalRequestsStarted,
      "missing successful replay",
    );
    assert.equal(broker.recoveredRequests ?? 0, recoveredParent ? 1 : 0);
  }
  if (ide) {
    assert.equal(
      broker.usageCompleteRequests,
      delivery.executionBudgets.modelTurns,
    );
  }
}

// Only the independent checker sees both archives. Bind its decision to the
// exact delivery, observed terminal, candidate bytes and acceptance receipts.
function budgetRejectionBinding(report, row) {
  return digest(
    JSON.stringify({
      schema: "chainlesschain.verify01-budget-rejection/v1",
      source: report.sourceSummaryDigest,
      checker: report.executionSourceCommit,
      plan: report.planDigest,
      packages: report.packageSetDigest,
      prior: row.verifiedRepair,
      group: report.group,
      plannedPlatform: report.plannedPlatform,
      sample: row.sampleId,
      task: row.taskId,
      host: row.host,
      broker: row.brokerStatus,
      generation: row.generationAssessment,
      frozen: row.frozenSourceAssessment,
      files: row.candidateDelivery,
      setup: row.setup.receiptDigest,
      check: row.check.receiptDigest,
    }),
  );
}

export function attestBudgetRejection(
  input,
  output,
  source,
  report,
  row,
  files,
) {
  if (
    source.samples.length !== 1 ||
    !["cli", "vscode"].includes(source.entry) ||
    row.generationPassed !== false ||
    !isBudgetCandidateFailure(row.check?.failure)
  )
    return;
  try {
    const receipt = rejectedCheckReceipt(output, row);
    verifyRejectedBudgetDraft(input, source, row, receipt, files);
    row.verifiedBudgetRejection = budgetRejectionBinding(report, row);
  } catch {
    // A failed proof leaves the independent test verdict intact and unscored.
  }
}

function hasVerifiedBudgetRejection(report, row, receipt) {
  return (
    report?.acceptanceHost === "linux-docker" &&
    report.samples.length === 1 &&
    /^sha256:[a-f0-9]{64}$/u.test(report.sourceSummaryDigest) &&
    row.generationPassed === false &&
    row.candidateAcceptancePassed === false &&
    row.brokerStatus?.passed === true &&
    receipt?.pass === false &&
    isBudgetCandidateFailure(receipt.failure) &&
    row.verifiedBudgetRejection === budgetRejectionBinding(report, row)
  );
}

function recordedMutationReport(receipt, failure, exitCode, source) {
  if (
    receipt?.stage !== "check" ||
    receipt.pass !== false ||
    !/^[a-f0-9]{64}$/u.test(receipt.failedMutation?.sourceSha256) ||
    !Array.isArray(receipt.tests) ||
    !Array.isArray(receipt.executions)
  )
    return null;

  const [syntax, execution] = receipt.executions.slice(-2);
  const passed = (kind) =>
    receipt.tests.some(
      (run) =>
        run.kind === kind &&
        run.total > 0 &&
        run.passed === run.total &&
        run.failed === 0,
    );
  if (
    !passed("baseline") ||
    !passed("candidate") ||
    !isDeepStrictEqual(syntax?.command?.slice(0, 2), ["node", "--check"]) ||
    (source && syntax.command[2] !== source) ||
    syntax.exitCode !== 0 ||
    syntax.signal !== null ||
    syntax.error !== null ||
    !isDeepStrictEqual(execution?.command?.slice(0, 2), [
      "node",
      "/workspace/node_modules/vitest/vitest.mjs",
    ]) ||
    execution?.exitCode !== exitCode ||
    execution.signal !== null ||
    execution.error !== null
  )
    return null;

  // Match the diagnostic against the captured runner result. This qualifies a
  // repair, while the required assertion still has to pass a fresh check.
  try {
    parseReviewTests(
      { ...execution, status: execution.exitCode },
      { mutant: true },
    );
    return null;
  } catch (error) {
    if (!isDeepStrictEqual(error.diagnostics, failure)) return null;
  }
  return JSON.parse(execution.stdout);
}

const BEHAVIOR_ASSERTION_CONTROLS = {
  "verify-11": {
    mutation: "expose-completed-records-as-pending",
    source: "/workspace/packages/cli/src/lib/background-interaction-journal.js",
    operation: "rejectPendingBackgroundInteractions",
    exception: /^Error: Interaction request [^\r\n]+ is already settled\r?\n/u,
    guidance:
      "Assert that recovering a completed interaction returns without throwing, then check the public result.",
  },
  "verify-25": {
    mutation: "delete-prior-draft-before-atomic-publication",
    source: "/workspace/packages/vscode-extension/src/chat/draft-store.js",
    project: "880aa659c923a313bf682a87a854adaa36b76866",
    mutatedDigest:
      "3b2c1dacf9365f2a5dd850078650a2d6a30087a0252eabd9e2c80c9970849936",
    file: "packages/vscode-extension/__tests__/verify-followup-25.test.js",
    guidance:
      "Assert that the durable draft still exists after a failed publication before reading its metadata or reopening it.",
  },
  "verify-30": {
    mutation: "collapse-animation-frame-count-and-cumulative-budget",
    source:
      "/workspace/packages/vscode-extension/src/chat/image-decode-budget.js",
    operation: "inspectImageBudget",
    exception: /^Error: Incomplete PNG image or animation\r?\n/u,
    guidance:
      "Assert that each valid image fixture is accepted without throwing before checking the public result.",
  },
};

// The failed stat in 49789290857/16999910724 happened before expect() ran.
// Bind it to a successful run of the same tests and the reviewed change.
// A missing file elsewhere is not evidence of a candidate defect.
function draftStatFailure(control, row, receipt, report, mutant) {
  if (
    report?.projectCommit !== control.project ||
    report.acceptanceHost !== "linux-docker" ||
    row.frozenSourceAssessment?.exact !== true ||
    row.frozenSourceAssessment.contentVerified !== true ||
    row.generationPassed !== true ||
    row.candidateAcceptancePassed !== false ||
    row.candidateDelivery.passed !== true ||
    row.candidateDelivery.files.length !== 1 ||
    row.candidateDelivery.files[0]?.file !== control.file ||
    receipt.failedMutation.sourceSha256 !== control.mutatedDigest ||
    !isDeepStrictEqual(receipt.failedMutation, row.check.failedMutation) ||
    !isDeepStrictEqual(receipt.tests, row.check.tests) ||
    !isDeepStrictEqual(receipt.failure, row.check.failure) ||
    receipt.executions.length !== 5 ||
    receipt.tests.length !== 2 ||
    mutant.testResults?.length !== 1
  )
    return false;
  const [version, baseline, candidate, syntax, changed] = receipt.executions;
  const ok = (run) =>
    run?.exitCode === 0 && run.signal === null && run.error === null;
  if (
    !ok(version) ||
    !isDeepStrictEqual(version.command, ["node", "--version"]) ||
    !ok(baseline) ||
    !ok(candidate) ||
    !isDeepStrictEqual(syntax.command, ["node", "--check", control.source]) ||
    !isDeepStrictEqual(changed.command, [
      "node",
      "/workspace/node_modules/vitest/vitest.mjs",
      "run",
      "--config",
      "/review/vitest.config.mjs",
      "--configLoader",
      "native",
      "--reporter=json",
    ]) ||
    !isDeepStrictEqual(baseline.command, changed.command) ||
    !isDeepStrictEqual(candidate.command, [
      ...changed.command,
      "--reporter=/review/public-assertion-reporter.mjs",
    ])
  )
    return false;
  const file = "/workspace/" + control.file;
  const runs = [
    [
      "baseline",
      baseline,
      "/workspace/packages/cli/__tests__/unit/vscode-ext-draft-store.test.js",
    ],
    ["candidate", candidate, file],
  ];
  let original;
  try {
    for (const [i, [kind, run, expectedFile]] of runs.entries()) {
      const stats = parseReviewTests(
        { ...run, status: run.exitCode },
        { baseline: kind === "baseline" },
      );
      const files = JSON.parse(run.stdout).testResults;
      if (
        !isDeepStrictEqual(receipt.tests[i], { kind, ...stats }) ||
        files.length !== 1 ||
        files[0].message ||
        files[0].name !== expectedFile ||
        !files[0].assertionResults.every((c) => c.status === "passed")
      )
        return false;
      if (kind === "candidate") original = files[0].assertionResults;
    }
  } catch {
    return false;
  }
  const [result] = mutant.testResults;
  const cases = result.assertionResults;
  const failed = cases.filter((c) => c.status === "failed");
  if (
    result.name !== file ||
    mutant.numFailedTests !== failed.length ||
    mutant.numPassedTests !== cases.length - failed.length ||
    cases.length !== original.length ||
    !cases.every((c, i) => c.fullName && c.fullName === original[i].fullName)
  )
    return false;
  return failed.every((test) => {
    if (
      test.failureMessages?.length !== 1 ||
      typeof test.failureMessages[0] !== "string"
    )
      return false;
    const [error, stat, caller, ...rest] =
      test.failureMessages[0].split(/\r?\n/u);
    return (
      /^Error: ENOENT: no such file or directory, stat '\/tmp\/[a-zA-Z0-9_-]+\/[a-f0-9-]{36}\/draft\.json'$/u.test(
        error,
      ) &&
      /^\s+at Object\.stat \(node:internal\/fs\/promises:\d+:\d+\)$/u.test(
        stat,
      ) &&
      caller?.match(/^\s+at (.+):\d+:\d+$/u)?.[1] === file &&
      rest.every((line) => /^\s+at /u.test(line))
    );
  });
}

function unassertedBehaviorGuidance(row, receipt, report) {
  const control = Object.hasOwn(BEHAVIOR_ASSERTION_CONTROLS, row.taskId)
    ? BEHAVIOR_ASSERTION_CONTROLS[row.taskId]
    : null;
  const failure = row.check?.failure;
  if (
    !control ||
    receipt?.taskId !== row.taskId ||
    receipt.failedMutation?.name !== control.mutation ||
    failure?.stage !== "mutation" ||
    failure.code !== "MUTANT_NOT_REJECTED_BY_ASSERTION" ||
    failure.outcome !== "non_assertion_failure" ||
    failure.fileFailures?.length !== 0 ||
    failure.nonAssertionFailures < 1 ||
    failure.failedTests?.length !== failure.nonAssertionFailures ||
    !Array.isArray(row.candidateDelivery?.files)
  )
    return null;
  const mutant = recordedMutationReport(receipt, failure, 1, control.source);
  if (!mutant) return null;
  if (row.taskId === "verify-25")
    return draftStatFailure(control, row, receipt, report, mutant)
      ? control.guidance
      : null;
  return failure.failedTests.every((test) =>
    test.messages?.some(
      (message) =>
        control.exception.test(message) &&
        message.includes(`at ${control.operation} (${control.source}:`) &&
        row.candidateDelivery.files.some(({ file }) =>
          message.includes(`/workspace/${file}:`),
        ),
    ),
  )
    ? control.guidance
    : null;
}

export function repairableCandidate(row, checkReceipt, report) {
  const failure = row?.check?.failure;
  return (
    row?.sourceScopePassed === true &&
    row.setup?.pass === true &&
    row.check?.pass === false &&
    !row.check.cleanupFailure &&
    row.passed === false &&
    (row.generationPassed === true ||
      rejectedBudgetCheckpoint(row, checkReceipt, report) ||
      hasVerifiedBudgetRejection(report, row, checkReceipt)) &&
    ((failure?.stage === "candidate" &&
      [
        "CANDIDATE_REGRESSION",
        "TEST_LOAD_FAILED",
        "TEST_CASES_MISSING",
        "TEST_CASES_SKIPPED",
      ].includes(failure.code)) ||
      (failure?.stage === "mutation" &&
        failure.outcome === "behavior_change_survived" &&
        failure.code === "MUTANT_NOT_REJECTED_BY_ASSERTION") ||
      unassertedBehaviorGuidance(row, checkReceipt, report) !== null ||
      (row.taskId === "verify-34" &&
        failure?.stage === "document" &&
        failure.code === "RUNBOOK_REQUIREMENTS_MISSING" &&
        failure.outcome === "document_rejected"))
  );
}

// Vitest may report a file name and a load error without a stack. Use the
// registered path, never a basename guess or an inferred line number.
function publicLoadFailure({ name, message }, paths) {
  const file = paths.find(
    (entry) =>
      name === entry ||
      name === `/workspace/${entry}` ||
      name === `file:///workspace/${entry}`,
  );
  if (!file || typeof message !== "string") return [];
  const clean = stripVTControlCharacters(message);
  const sites = new Set();
  for (const [, source, position] of clean.matchAll(
    /^[ \t]*(?:at[ \t]+(?:[^()\n]*\()?)?(?:file:\/\/)?\/workspace\/([^\r\n():]+):([1-9]\d*(?::\d+)?)(?=\)?[ \t]*$|:[ \t])/gmu,
  )) {
    if (paths.includes(source)) sites.add(`${source}:${position}`);
  }
  const locations = [...sites].slice(0, 2);
  if (!locations.some((site) => site.startsWith(`${file}:`)))
    locations.unshift(file);
  // Load errors can include absolute dependency or host paths in the headline.
  const headline = clean.trim().split(/\r?\n/u, 1)[0];
  const detail =
    !headline || /[\\/]/u.test(headline)
      ? "Candidate test file failed to load."
      : headline;
  return [{ message: detail, locations: locations.slice(0, 2) }];
}

function usePublicCaseFeedback(policy) {
  return (
    policy === LK_PUBLIC_CASE_FEEDBACK_POLICY ||
    policy === LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY
  );
}

/** Keep public assertion sites visible even below a long Vitest/Chai stack. */
export function candidateFailureMessages(failure, paths, policy) {
  if (
    failure.stage === "document" &&
    failure.code === "RUNBOOK_REQUIREMENTS_MISSING"
  )
    return (failure.messages ?? [])
      .filter((message) => typeof message === "string")
      .slice(0, 8)
      .map((message) => stripVTControlCharacters(message).slice(0, 480));
  if (failure.stage !== "candidate") return [];
  const includeLoads =
    policy === LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY ||
    usePublicCaseFeedback(policy);
  const includeCallers =
    includeLoads || policy === LK_PUBLIC_FAILURE_FEEDBACK_POLICY;
  const fileFailures = failure.fileFailures ?? [];
  const messages = new Set();
  const publicFailures = new Map();
  for (const { message, difference, testName, locations } of [
    ...(failure.failedTests ?? []).flatMap((test) =>
      (test.messages ?? []).map((message) => ({
        message,
        difference: test.difference,
        testName: test.name,
      })),
    ),
    ...(includeLoads
      ? fileFailures.flatMap((file) => publicLoadFailure(file, paths))
      : fileFailures),
  ]) {
    if (typeof message !== "string") continue;
    const clean = stripVTControlCharacters(message);
    const matchingLocations = [
      ...clean.matchAll(
        includeCallers
          ? /^\s*at\s+[^\n]*?\/workspace\/([^\n():]+):(\d+):(\d+)/gmu
          : /\/workspace\/([^\n():]+):(\d+):(\d+)/gu,
      ),
    ].filter((match) => paths.includes(match[1]));
    const detail = clean
      .split(/^\s*at\s+/mu, 1)[0]
      .trim()
      .slice(0, 360);
    if (!detail) continue;
    if (includeCallers) {
      const sites =
        (includeLoads && locations) ||
        [
          ...new Set(
            matchingLocations.map(
              ([, file, line, col]) => `${file}:${line}:${col}`,
            ),
          ),
        ].slice(0, 2);
      const title =
        typeof testName === "string"
          ? stripVTControlCharacters(testName)
              .replace(/\s+/gu, " ")
              .trim()
              .slice(0, 100)
          : "";
      const header = [title, sites.join(" <- "), detail]
        .filter(Boolean)
        .join(" — ")
        .slice(0, 620);
      const delta =
        typeof difference === "string"
          ? stripVTControlCharacters(difference)
          : "";
      publicFailures.set(JSON.stringify([header, delta]), [header, delta]);
      continue;
    }
    const [location] = matchingLocations;
    const site = location
      ? `${location[1]}:${location[2]}:${location[3]} — `
      : "";
    const assertion = (site + detail).slice(0, 480);
    messages.add(
      typeof difference === "string" && difference
        ? assertion + "\n" + difference.slice(0, 1000)
        : assertion,
    );
    if (messages.size === 4) break;
  }
  if (!includeCallers) return [...messages];
  const selected = [...publicFailures.values()].slice(0, 8);
  if (!selected.length) return [];
  const omitted = publicFailures.size - selected.length;
  const note = omitted
    ? `${omitted} additional public test failures omitted.`
    : "";
  const headerChars = selected.reduce(
    (total, [header]) => total + header.length + 2,
    0,
  );
  // Leave space for the bounded list of previously passing cases.
  const messageLimit = usePublicCaseFeedback(policy) ? 5660 : 5920;
  const diffLimit = Math.min(
    1000,
    Math.floor((messageLimit - headerChars - note.length) / selected.length),
  );
  const feedback = selected.map(([header, difference]) =>
    difference ? `${header}\n${difference.slice(0, diffLimit)}` : header,
  );
  if (note) feedback.push(note);
  return feedback;
}

// The enclosing receipt was checked against the independently accepted archive.
// Only the public candidate execution can attest to passing cases. Neither
// missing failures nor hidden control outcomes provide positive evidence.
export function passedCandidateCases(receipt, paths, policy) {
  const failure = receipt?.failure;
  const allPassed =
    policy === LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY &&
    failure?.stage === "mutation" &&
    failure.code === "MUTANT_NOT_REJECTED_BY_ASSERTION" &&
    failure.outcome === "behavior_change_survived";
  if (
    receipt?.stage !== "check" ||
    receipt.pass !== false ||
    (!allPassed &&
      (failure?.stage !== "candidate" ||
        failure.code !== "CANDIDATE_REGRESSION")) ||
    receipt.cleanupFailure ||
    !Array.isArray(receipt.executions) ||
    (allPassed
      ? receipt.executions.length < 5
      : receipt.executions.length !== 3) ||
    !Array.isArray(receipt.tests) ||
    receipt.tests.length !== (allPassed ? 2 : 1) ||
    receipt.tests[0]?.kind !== "baseline" ||
    !Array.isArray(paths) ||
    paths.length !== 1
  )
    return null;
  const [version, baseline, run] = receipt.executions;
  const cmd = [
    "node",
    "/workspace/node_modules/vitest/vitest.mjs",
    "run",
    "--config",
    "/review/vitest.config.mjs",
    "--configLoader",
    "native",
    "--reporter=json",
  ];
  const clean = (item, exit) =>
    item?.exitCode === exit &&
    !item.setup &&
    item.signal === null &&
    item.error === null;
  if (
    !clean(version, 0) ||
    !clean(baseline, 0) ||
    !clean(run, allPassed ? 0 : 1) ||
    !isDeepStrictEqual(version.command, ["node", "--version"]) ||
    !isDeepStrictEqual(baseline.command, cmd) ||
    !isDeepStrictEqual(run.command, [
      ...cmd,
      "--reporter=/review/public-assertion-reporter.mjs",
    ])
  )
    return null;
  try {
    const stats = parseReviewTests(
      { ...baseline, status: 0 },
      { baseline: true },
    );
    if (!isDeepStrictEqual({ kind: "baseline", ...stats }, receipt.tests[0]))
      return null;
    const report = JSON.parse(run.stdout);
    const suite = report.testResults?.[0];
    const cases = suite?.assertionResults;
    if (
      report.success !== allPassed ||
      !Array.isArray(report.testResults) ||
      report.testResults.length !== 1 ||
      suite?.name !== "/workspace/" + paths[0] ||
      suite.status !== (allPassed ? "passed" : "failed") ||
      suite.message ||
      !Array.isArray(cases) ||
      cases.length > 1000 ||
      report.numTotalTests !== cases.length ||
      report.numPendingTests !== 0 ||
      report.numTodoTests !== 0
    )
      return null;
    const passed = [];
    for (const [index, test] of cases.entries()) {
      if (!Array.isArray(test?.failureMessages)) return null;
      if (test.status === "passed" && !test.failureMessages.length)
        passed.push(index + 1);
      else if (test.status !== "failed" || !test.failureMessages.length)
        return null;
    }
    const failed = cases.length - passed.length;
    if (
      (allPassed ? failed !== 0 : !failed) ||
      !passed.length ||
      report.numPassedTests !== passed.length ||
      report.numFailedTests !== failed
    )
      return null;
    if (allPassed) {
      const stats = parseReviewTests({ ...run, status: 0 });
      if (!isDeepStrictEqual(receipt.tests[1], { kind: "candidate", ...stats }))
        return null;
      return { total: cases.length, allPassed: true };
    }
    try {
      parseReviewTests({ ...run, status: run.exitCode });
    } catch (error) {
      if (isDeepStrictEqual(error.diagnostics, failure))
        return {
          total: cases.length,
          passed: passed.slice(0, 12),
          omitted: Math.max(0, passed.length - 12),
        };
    }
  } catch {
    // An incomplete or incompatible report contributes no positive evidence.
  }
  return null;
}

export function readAcceptanceReceipt(directory, row, stage) {
  const observation = row[stage];
  const bytes = read(directory, observation.receiptPath);
  assert.equal(
    digest(bytes),
    observation.receiptDigest,
    "acceptance receipt digest mismatch",
  );
  const receipt = JSON.parse(bytes);
  assert.equal(receipt.taskId, row.taskId);
  assert.equal(receipt.stage, stage);
  assert.equal(receipt.pass, observation.pass);
  if (stage === "check" && !receipt.pass) {
    assert.deepEqual(receipt.failure ?? null, observation.failure ?? null);
    assert.deepEqual(
      receipt.cleanupFailure ?? null,
      observation.cleanupFailure ?? null,
    );
  }
  return receipt;
}

function rejectedCheckReceipt(directory, row) {
  if (row.check?.pass !== false || !row.check.receiptPath) return null;
  if (!row.generationPassed) {
    if (!row.setup?.receiptPath || !row.setup.pass) return null;
    readAcceptanceReceipt(directory, row, "setup");
  }
  return readAcceptanceReceipt(directory, row, "check");
}

function precedesCorrection(report, nextRound) {
  if (report.samples.length !== 1) return false;
  const prior = report.samples[0].verifiedRepair;
  if (nextRound === 1)
    return !report.verifiedRepair && !prior && (report.repairRound ?? 1) === 1;
  const previousRound = nextRound - 1;
  const isDigest = (value) => /^sha256:[a-f0-9]{64}$/u.test(value);
  return (
    [2, 3].includes(nextRound) &&
    report.verifiedRepair === true &&
    (report.repairRound ?? 1) === previousRound &&
    (prior?.repairRound ?? 1) === previousRound &&
    isDigest(prior?.checkReceiptDigest) &&
    isDigest(prior?.sourceSummaryDigest) &&
    (previousRound === 1 || isDigest(prior.firstPassCheckReceiptDigest))
  );
}

/** Check the independently rejected predecessor for the requested correction. */
export function canContinueRejectedDraft(directory, report, nextRound) {
  if (!precedesCorrection(report, nextRound)) return false;
  const [row] = report.samples;
  assert.deepEqual(
    row,
    JSON.parse(read(directory, `${row.sampleId}/result.json`)),
  );
  const receipt = rejectedCheckReceipt(directory, row);
  return !!receipt && repairableCandidate(row, receipt, report);
}

export function testedDraft({
  deliveryDir,
  acceptanceDir,
  source,
  checkerSource = source,
  repairRound = 1,
  projectCommit,
  planDigest,
  packageSetDigest,
  group,
  plannedPlatform,
  repairFromMacos = false,
  sample,
  task,
  failureFeedbackPolicy,
}) {
  const sourceBytes = read(deliveryDir, "summary.json");
  const delivery = JSON.parse(sourceBytes);
  const acceptance = JSON.parse(read(acceptanceDir, "summary.json"));
  if (repairFromMacos) {
    assert.equal(plannedPlatform, "darwin");
    assert.match(group, /^(?:win32|linux)-(?:cli|vscode|jetbrains)$/u);
  }
  const sourceGroup = repairFromMacos
    ? group.replace(/^(?:win32|linux)-/u, "darwin-")
    : group;
  const sourcePlannedPlatform = repairFromMacos ? undefined : plannedPlatform;
  assert.equal(
    acceptance.schema,
    "chainlesschain.verify01-native-task-acceptance/v1",
  );
  assert.equal(
    delivery.schema,
    "chainlesschain.verify01-native-task-campaign/v1",
  );
  assert.equal(acceptance.acceptanceHost, "linux-docker");
  assert.equal(acceptance.sourceSummaryDigest, digest(sourceBytes));
  assert.equal(acceptance.deliverySourceCommit, source);
  assert.ok([1, 2, 3].includes(repairRound), "invalid correction round");
  for (const record of [acceptance, delivery]) {
    assert.equal(
      record.executionSourceCommit,
      record === acceptance ? checkerSource : source,
    );
    assert.equal(record.projectCommit, projectCommit);
    assert.equal(record.planDigest, planDigest);
    assert.equal(record.packageSetDigest, packageSetDigest);
    assert.equal(record.group, sourceGroup);
    assert.equal(record.plannedPlatform, sourcePlannedPlatform);
    assert.deepEqual(record.selectedSampleIds, [sample.id]);
    assert.equal(record.samples.length, 1);
    assert.equal(record.samples[0].sampleId, sample.id);
    assert.equal(record.samples[0].taskId, task.id);
    assert.ok(
      precedesCorrection(record, repairRound),
      [
        "only first-pass drafts are eligible",
        "second correction requires a first correction bound to its predecessor",
        "third correction requires a second correction bound to its predecessors",
      ][repairRound - 1],
    );
  }
  const [row] = acceptance.samples;
  assert.deepEqual(row.verifiedRepair, delivery.samples[0].verifiedRepair);
  assert.deepEqual(
    row,
    JSON.parse(read(acceptanceDir, `${sample.id}/result.json`)),
  );
  const receipt = rejectedCheckReceipt(acceptanceDir, row);
  // Never substitute a planning attestation for the raw archive at generation.
  const needsBudgetProof =
    ["cli", "vscode"].includes(delivery.entry) && !row.generationPassed;
  const alreadyEligible =
    receipt &&
    !needsBudgetProof &&
    repairableCandidate(row, receipt, acceptance);
  assert.ok(
    alreadyEligible || (receipt && needsBudgetProof),
    "no attributable candidate failure",
  );
  const before = JSON.parse(read(deliveryDir, `${sample.id}/tree-before.json`));
  const files = validateNativeCandidate(
    deliveryDir,
    delivery.samples[0],
    task,
    before,
  );
  if (alreadyEligible) {
    assert.deepEqual(
      files.map((f) => [f.file, f.digest]),
      row.candidateDelivery.files.map((f) => [f.file, f.candidateDigest]),
    );
  } else {
    verifyRejectedBudgetDraft(deliveryDir, delivery, row, receipt, files);
  }
  const { failure } = receipt;
  // Only failures on the unchanged, public source carry test output. A hidden
  // control releases a verdict, never its name, source, or process output.
  const guidance = unassertedBehaviorGuidance(row, receipt, acceptance);
  const messages = guidance
    ? [guidance]
    : candidateFailureMessages(
        failure,
        files.map(({ file }) => file),
        failureFeedbackPolicy,
      );
  if (usePublicCaseFeedback(failureFeedbackPolicy)) {
    const previous = passedCandidateCases(
      receipt,
      files.map(({ file }) => file),
      failureFeedbackPolicy,
    );
    if (previous?.allPassed) {
      if (!messages.length) messages.push(LK_MUTATION_GUIDANCE);
      messages.push(
        `All ${previous.total} cases passed on the original source in the preceding draft. Preserve the working assertions. Add a separate test for missing behavior and check the diff for unrelated changes.`,
      );
    } else if (previous) {
      const list =
        previous.passed.join(", ") + (previous.omitted ? " (partial)" : "");
      messages.push(
        `Keep working cases intact. Passed on the original source in the preceding draft (1-based Vitest report order, ${previous.total} cases): ${list}. Check the diff for unrelated edits before saving.`,
      );
    }
  }
  return {
    files,
    evidence: {
      ...(repairRound > 1
        ? {
            repairRound,
            firstPassCheckReceiptDigest:
              repairRound === 2
                ? row.verifiedRepair.checkReceiptDigest
                : row.verifiedRepair.firstPassCheckReceiptDigest,
          }
        : {}),
      sourceSummaryDigest: acceptance.sourceSummaryDigest,
      ...(repairFromMacos ? { sourceGroup } : {}),
      checkReceiptDigest: row.check.receiptDigest,
      failureCode: failure.code,
      stage: failure.stage,
      ...(failureFeedbackPolicy ? { failureFeedbackPolicy } : {}),
      messages,
      files: files.map(({ file, digest }) => ({ file, digest })),
    },
  };
}

export function repairMatrix(cells, directory, prefix, source, nextRound = 1) {
  // download-artifact writes a single match directly to the destination.
  const single = path.join(directory, "summary.json");
  if (fs.existsSync(single)) {
    const report = JSON.parse(read(directory, "summary.json"));
    const cell = cells.find(
      (candidate) =>
        candidate.group === report.group &&
        candidate.sample_ids === report.selectedSampleIds?.[0],
    );
    assert.ok(cell, "single acceptance artifact is outside the repair matrix");
    return {
      include: eligibleForRepair(directory, report, cell, source, nextRound)
        ? [cell]
        : [],
    };
  }
  const include = [];
  for (const cell of cells) {
    const root = path.join(directory, `${prefix}-${cell.cell_id}-${source}`);
    if (!fs.existsSync(path.join(root, "summary.json"))) continue;
    const report = JSON.parse(read(root, "summary.json"));
    if (eligibleForRepair(root, report, cell, source, nextRound))
      include.push(cell);
  }
  return { include };
}

function eligibleForRepair(directory, report, cell, source, nextRound) {
  assert.equal(report.executionSourceCommit, source);
  assert.equal(report.group, cell.group);
  assert.equal(
    report.plannedPlatform,
    cell.substitute_platform ? "darwin" : undefined,
  );
  assert.deepEqual(report.selectedSampleIds, [cell.sample_ids]);
  assert.equal(report.samples.length, 1);
  const [row] = report.samples;
  assert.equal(row.sampleId, cell.sample_ids);
  return canContinueRejectedDraft(directory, report, nextRound);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const matrix = repairMatrix(
    JSON.parse(process.env.NATIVE_MATRIX).include,
    process.argv[2],
    process.argv[3],
    process.env.GITHUB_SHA,
    Number(process.argv[4] ?? 1),
  );
  fs.appendFileSync(
    process.env.GITHUB_OUTPUT,
    `matrix=${JSON.stringify(matrix)}\ncount=${matrix.include.length}\nsample_ids=${matrix.include.map((row) => row.sample_ids).join(",")}\n`,
  );
}
