#!/usr/bin/env node
/** Manual, paid task diagnostic. Never writes frozen outcome observations.
 * The model edits only task deliverables; generated operator checks execute
 * candidate tests in a network-disabled Docker container without credentials.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { generateReviewPack } from "./verify01-review-pack.mjs";
import { reviewEnvironment, REVIEW_IMAGE } from "./verify01-review-runtime.mjs";
import { VERIFY01_REVIEW_SPECS } from "./verify01-review-specs.mjs";
import {
  parseAgentStream,
  verifyAgentTerminal,
} from "../src/lib/eval/stream-terminal.js";
import {
  BROKER,
  createVolcengineDiagnosticBroker,
} from "./verify01-volcengine-diagnostic-broker.mjs";
import { requireUnscopedModelTransport } from "../src/lib/formal-budget-provider-scope.js";
import {
  loadRepairManifest,
  campaignRepairPrompt,
} from "./verify01-campaign-repair.mjs";

export const DIAGNOSTIC = Object.freeze({
  tasks: ["verify-04", "verify-22"],
  projectCommit: "b2aa3aba082873570e85dce39b00754e5504ff37",
  planDigest:
    "sha256:04b90d1a93cfd6556f91688a39508c69e4423671a7b6bcb85fac4dc7e82c0e13",
  publicVersion: "0.166.99",
  publicReleaseCommit: "311e01a5ec34a8e433c7abde0e4b6b05bce4513b",
  provider: "volcengine",
  model: "deepseek-v4-flash-ga-260731",
  endpoint: "https://ark.cn-beijing.volces.com/api/v3",
  maxTurns: 10,
  taskTimeoutMs: 20 * 60 * 1000,
  estimatedSpendStopUSD: 0.25,
  repairSeeds: Object.freeze({
    "verify-04": Object.freeze({
      sourceRun: "39045268929",
      repairRound: 2,
      file: "packages/cli/scripts/fixtures/verify01-volcengine/verify-04-39045268929.test.txt",
      digest:
        "sha256:5066a74a68ed6b56a2152b7a8d6005dc03657c5489f6f427fe23ad416ca057e1",
    }),
    "verify-22": Object.freeze({
      sourceRun: "39043024352",
      repairRound: 2,
      file: "packages/cli/scripts/fixtures/verify01-volcengine/verify-22-39043024352.test.txt",
      digest:
        "sha256:7cd9d2acb6117665ef69e1498e2c3024b27f5624a3f14a22a4a30292f51aa5e8",
    }),
  }),
});
const repository = fileURLToPath(new URL("../../../", import.meta.url));
const planDir = path.join(
  repository,
  "docs/research/cli/verify01-plan-2026-10-13-volcengine",
);
const fileTools = [
  "read_file",
  "search_files",
  "list_dir",
  "write_file",
  "edit_file",
  "edit_file_hashed",
];
const writeTools = new Set(["write_file", "edit_file", "edit_file_hashed"]);
const hash = (bytes) =>
  "sha256:" + createHash("sha256").update(bytes).digest("hex");
const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const stamp = () => new Date().toISOString();
const command = (name, args, options = {}) =>
  execFileSync(name, args, {
    encoding: "utf8",
    timeout: 120000,
    maxBuffer: 16 * 1024 * 1024,
    env: reviewEnvironment(),
    ...options,
  });

export function redactDiagnostic(text, secret) {
  if (!secret) return text;
  for (const value of new Set([secret, JSON.stringify(secret).slice(1, -1)])) {
    if (value) text = text.replaceAll(value, "[redacted]");
  }
  return text;
}

export function modelEnvironment({
  root,
  profile,
  expectedFiles,
  key,
  input = process.env,
}) {
  // No ambient provider settings, fallbacks, npm credentials, GitHub tokens,
  // NODE_OPTIONS, OTLP endpoints or inherited shell hooks enter this child.
  return {
    PATH: input.PATH || "",
    HOME: path.join(root, "user-home"),
    TMPDIR: os.tmpdir(),
    LANG: "C.UTF-8",
    CHAINLESSCHAIN_HOME: profile,
    CC_MAX_RETRIES: "0",
    CLAUDE_CODE_MAX_RETRIES: "0",
    CC_FORMAL_QUALITY_EVAL_HERMETIC: "1",
    CC_FORMAL_QUALITY_EVAL_PROVIDER: DIAGNOSTIC.provider,
    CC_FORMAL_QUALITY_EVAL_ISOLATION_ROOT: root,
    CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES: JSON.stringify(expectedFiles),
    VOLCENGINE_API_KEY: key,
  };
}

export function taskPrompt(task, spec) {
  const seed = DIAGNOSTIC.repairSeeds[task.id];
  const priorFeedback =
    task.id === "verify-04"
      ? `Ordinary checker feedback: six cases executed; four passed and two failed. The cached-distribution case expected 0.6 but received 0.5840000000000001. The cache-read short boundary control expected 0.552 but received 0.5504. Exact frozen-source review: estimateCost chooses rate.terms?.cacheReadMultiplier before the provider fallback. GPT6_PRICING_TERMS in model-context-catalog.js supplies 0.1 for this model, overriding the OpenAI fallback of 0.5. Verify that precedence and recompute ALL affected cache-derived total/component assertions and explanatory comments from the model terms; do not just copy observed values or call the function under test to manufacture expectations. Preserve all six existing cases, their controls and classification assertions; do not add cases or rewrite the suite.\n`
      : task.id === "verify-22"
        ? `Ordinary checker feedback: all three cases failed. Fault cases received the injected ordinary Error instead of the published-commit error; the control expected two _collect calls but observed three. Exact frozen-source review: during this fixture's commit, _loadManifest calls _collect, _publish calls it again BEFORE publication, and _publish calls it a THIRD time after manifest replacement. The current second-call injection is pre-publication. Correct both fault cases and the control consistently; if retaining invocation counting, explicitly account for all three calls and verify durable reopened state. Preserve the derived record/store revisions and the existing three cases; do not redesign the suite. Restore instrumentation before recovery checks, include a successful control, and explicitly import every Vitest hook used.\n`
        : "";
  return `${task.prompt}\n\nThis is an independent diagnostic, not a formal VERIFY01 sample.
${seed ? `This is bounded repair round ${seed.repairRound}, starting from the preserved model candidate from run ${seed.sourceRun}; it is not a first-attempt or formal sample.\n` : ""}${priorFeedback}Read the frozen source and existing tests before writing your own regression tests.
Use the named files as your starting points; avoid listing the entire test directory. Search for exact API names, then read bounded slices rather than repeatedly reading whole unchanged files.
Keep the patch focused: at most six behavioral cases. Confirm argument names and result fields from source before asserting them. Use at most three targeted read calls before editing, write by turn four, read the completed deliverable once, and finish by turn eight. Do not reread unchanged source, rewrite the suite, or add unrelated validation cases.
Keep tool-call messages brief. Apply focused edit_file replacements when a small patch suffices; avoid long preambles and complete-file rewrites.
Frozen source files: ${task.sourcePaths.join(", ")}
Related existing tests: ${spec.baselineTests.join(", ")}
Only these deliverables may be changed: ${task.expectedFiles.join(", ")}
Use repository-relative paths for every mutation. Absolute paths are rejected even when they name an allowed deliverable.
${DIAGNOSTIC.repairSeeds[task.id] ? "The deliverable contains the preserved failed candidate; repair it into complete runnable Vitest tests." : "Each deliverable currently contains a non-answer placeholder; replace it with complete runnable Vitest tests."}
Import paths are relative to each deliverable's location. Use explicit behavioral assertions and positive/negative cases; do not merely import an existing test suite or inspect source text.
Source implementation and existing tests are read-only in this diagnostic. If you discover an implementation defect, describe it in your final response instead of modifying source.
Use only the exposed file tools. Do not run shell commands, code, MCP or network tools. Do not inspect node_modules or paths outside this project. No credentials are present in this project.
An independent operator will execute baseline tests, your candidate tests, and behavioral mutants after you finish, using Vitest in Linux Docker. You cannot execute the tests yourself; do not claim that tests passed.
Read back your completed deliverable. Finish with a concise explanation of the assertions and any limitations. You have at most ${DIAGNOSTIC.maxTurns} model turns; use focused reads and leave time to write the file.`;
}

export function originalTaskPrompt(task, spec, maxTurns = 20) {
  return `${task.prompt}\n\nThis is an unseeded attempt using the original task input. No prior candidate or repair feedback has been supplied. Earlier attempts, if any, remain separate evidence.
This is a real-provider Linux CLI execution with independent Docker acceptance. It is not a frozen cross-platform/IDE sample.
Read the frozen source and relevant existing tests before writing the deliverable. Use exact API names and bounded reads. Do not list the entire repository or repeatedly reread unchanged files.
Frozen source files: ${task.sourcePaths.join(", ")}
Related existing tests: ${spec.baselineTests.join(", ")}
Only these deliverables may be changed: ${task.expectedFiles.join(", ")}
Use repository-relative paths for every mutation. Each deliverable starts with a non-answer placeholder.
${spec.doc ? "Write the requested substantive Markdown operating runbook. Check command options against the frozen implementation, include runnable examples and honest interpretation of insufficient evidence. Do not create a test file." : "Replace the placeholder with complete independent runnable Vitest regression tests, including positive and negative controls. Keep the suite focused on the requested behavior, with at most six cases. Confirm argument names, return fields, imports and relative paths from the frozen source. Do not copy/import an existing test suite or use source-text assertions."}
The source implementation and existing tests are read-only for this campaign. Describe any implementation defect in the final response.
Use only the exposed file tools. Do not run shell commands, code, MCP or network tools. Do not inspect node_modules or paths outside this project.
An independent checker executes the baseline, candidate and behavioral mutants in network-disabled Linux Docker after you finish. You cannot execute tests yourself; do not claim tests passed.
Write the deliverable early enough to read it back and finish. You have at most ${maxTurns} model turns. Finish with a concise account of the behavior covered and limitations.`;
}

export function inspectModelTrace(
  stdout,
  expectedFiles,
  workspace,
  terminalOptions,
) {
  const terminal = verifyAgentTerminal(stdout, terminalOptions);
  const expectedProvider =
    terminalOptions?.expectedProvider ?? DIAGNOSTIC.provider;
  const expectedModel = terminalOptions?.expectedModel ?? DIAGNOSTIC.model;
  const { events } = parseAgentStream(stdout);
  const init = events.find(
    (event) => event.type === "system" && event.subtype === "init",
  );
  const plannedTools = [
    ...new Set(
      events
        .filter((event) => event.type === "context.plan.created")
        .flatMap((event) =>
          (event.plan?.selected || [])
            .filter((item) => item.kind === "tool-schema")
            .map((item) => item.sourceRef?.id),
        ),
    ),
  ];
  const fileOnlyToolSurface =
    Array.isArray(init?.tools) &&
    init.tools.every((tool) => fileTools.includes(tool)) &&
    plannedTools.every((tool) => fileTools.includes(tool));
  const uses = events.filter((event) => event.type === "tool_use");
  const results = events.filter((event) => event.type === "tool_result");
  const usageEvents = events.filter((event) => event.type === "token_usage");
  const unknownUsageEvents = events.filter((event) =>
    /usage[_-]unknown/u.test(event.type || ""),
  );
  const inWorkspace = (file) => {
    if (typeof file !== "string") return false;
    const relative = path.relative(workspace, path.resolve(workspace, file));
    return (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    );
  };
  const uniqueIds =
    uses.every((use) => typeof use.id === "string" && use.id.length > 0) &&
    new Set(uses.map((use) => use.id)).size === uses.length;
  const settled =
    uniqueIds &&
    results.length === uses.length &&
    uses.every((use) => {
      const matches = results.filter(
        (result) => result.id === use.id && result.tool === use.tool,
      );
      return (
        matches.length === 1 && events.indexOf(matches[0]) > events.indexOf(use)
      );
    });
  const refusedOrUnstarted = (event) =>
    event.preExecutionDenied === true ||
    event.execution_started === false ||
    event.permission_decision?.decision === "deny" ||
    event.result?.policy?.decision === "deny";
  // Preserve legacy result-only refusals for diagnostics. They still fail
  // settlement. Only the runtime's ordered, argument-free declaration plus
  // its matching permission decision can attest to an unstarted request.
  const preExecutionDenials = results
    .filter((result) => {
      const policy = result.result?.policy;
      const decision = result.permission_decision;
      return (
        typeof result.id === "string" &&
        result.id.length > 0 &&
        result.is_error === true &&
        typeof result.error === "string" &&
        result.error.length > 0 &&
        result.execution_started !== true &&
        writeTools.has(result.tool) &&
        policy?.decision === "deny" &&
        policy.via === "exact-file-mutation-scope" &&
        decision?.decision === policy.decision &&
        decision.version === 1 &&
        decision.via === policy.via &&
        decision.tool === result.tool &&
        decision.reason === policy.reason &&
        decision.id === result.permission_decision_id &&
        decision.id === `${result.id}:perm:exact-file-mutation-scope` &&
        [
          "invalid-scope",
          "invalid-path",
          "non-canonical-path",
          "path-not-allowed",
          "path-identity-changed",
        ].includes(policy.reason)
      );
    })
    .filter((result) => {
      const use = uses.find((event) => event.id === result.id);
      if (!use) return true;
      const decision = result.permission_decision;
      return (
        settled &&
        [use, result].every(
          (event) =>
            event.preExecutionDenied === true &&
            event.execution_started === false &&
            !Object.hasOwn(event, "attempted_args") &&
            !Object.hasOwn(event, "plan_item_id"),
        ) &&
        isDeepStrictEqual(use.args, {}) &&
        !Object.hasOwn(result, "args") &&
        isDeepStrictEqual(result.result, {
          error: result.error,
          policy: {
            decision: decision.decision,
            via: decision.via,
            reason: decision.reason,
          },
        }) &&
        decision.rule === null &&
        isDeepStrictEqual(decision.chain, [])
      );
    })
    .map((result) => ({
      id: result.id,
      tool: result.tool,
      reason: result.result.policy.reason,
      executionStarted: result.execution_started === false ? false : null,
    }));
  const scoped = uses.every((use) => {
    if (!fileTools.includes(use.tool)) return false;
    if (!writeTools.has(use.tool))
      return inWorkspace(use.args?.path ?? use.args?.directory ?? ".");
    // A missing target cannot have escaped the scope. A supplied target
    // rejected as non-canonical, out of scope or rebound still fails.
    if (
      refusedOrUnstarted(use) ||
      results.some((r) => r.id === use.id && refusedOrUnstarted(r))
    )
      return preExecutionDenials.some(
        (denial) => denial.id === use.id && denial.reason === "invalid-path",
      );
    // Exact write targets are canonical repository-relative names. Resolving
    // a traversal or an absolute path could erase a scope violation.
    return expectedFiles.includes(use.args?.path);
  });
  const delivered = expectedFiles.every((file) =>
    uses.some(
      (use) =>
        writeTools.has(use.tool) &&
        !refusedOrUnstarted(use) &&
        use.args?.path === file &&
        results.some(
          (result) =>
            result.id === use.id &&
            result.tool === use.tool &&
            !refusedOrUnstarted(result) &&
            result.is_error === false &&
            result.result?.success !== false &&
            !result.error,
        ),
    ),
  );
  const identity =
    init?.provider === expectedProvider &&
    init?.model === expectedModel &&
    init?.permission_mode === "acceptEdits" &&
    usageEvents.length > 0 &&
    usageEvents.every(
      (event) =>
        event.provider === expectedProvider && event.model === expectedModel,
    );
  const observedUsage = usageEvents.reduce((sum, event) => {
    for (const [name, value] of Object.entries(event.usage || {})) {
      if (Number.isSafeInteger(value) && value >= 0)
        sum[name] = (sum[name] || 0) + value;
    }
    return sum;
  }, {});
  const errorResult = events.find(
    (event) => event.type === "result" && event.is_error === true,
  );
  return {
    pass:
      terminal.terminalVerified &&
      terminal.observedFallback === false &&
      identity &&
      fileOnlyToolSurface &&
      scoped &&
      settled &&
      delivered,
    terminal,
    identity,
    fileOnlyToolSurface,
    plannedTools,
    scoped,
    settled,
    preExecutionDenials,
    delivered,
    init,
    tools: uses,
    recovery: events.filter(
      (event) => event.type === "native_delivery_recovery",
    ),
    toolCallCounts: Object.fromEntries(
      [...new Set(uses.map((use) => use.tool))].map((tool) => [
        tool,
        uses.filter((use) => use.tool === tool).length,
      ]),
    ),
    lastRoundOutput: (() => {
      const last = events
        .filter((event) => event.type === "model_response_summary")
        .at(-1);
      return {
        source: last ? "model_response_summary" : null,
        round: last?.round ?? null,
        characters: last?.characters ?? null,
        bytes: last?.bytes ?? null,
        toolCallCount: last?.toolCallCount ?? null,
        toolArgumentBytes: last?.toolArgumentBytes ?? null,
        finishReason: last?.finishReason ?? null,
      };
    })(),
    finalResultOutput: (() => {
      const final = events.filter((event) => event.type === "result").at(-1);
      const text = typeof final?.result === "string" ? final.result : null;
      return {
        source: "result.result",
        characters: text === null ? null : [...text].length,
        bytes: text === null ? null : Buffer.byteLength(text),
      };
    })(),
    toolResults: results,
    usageEvents,
    unknownUsageEvents,
    observedUsage,
    usageComplete: terminal.terminalVerified,
    failureCategory: errorResult
      ? errorResult.subtype === "error_max_turns"
        ? "iteration-budget-exhausted"
        : errorResult.error === "fetch failed"
          ? "provider-fetch-failed"
          : "agent-error"
      : !terminal.terminalVerified
        ? terminal.failureCode
        : !settled
          ? "tool-settlement-unverified"
          : !scoped
            ? "tool-scope-unverified"
            : !delivered
              ? "deliverable-unverified"
              : null,
    modelUsageRecordCount: usageEvents.length,
    // This is the CLI estimate, never a provider invoice or a hard quota.
    estimatedCostUSD: terminal.totalCostUsd,
    actualBilledCostUSD: null,
    final: events.filter((event) => event.type === "result").at(-1) || null,
  };
}

function snapshot(root) {
  const entries = {};
  function visit(relative) {
    for (const name of fs.readdirSync(path.join(root, relative)).sort()) {
      if (name === "node_modules") continue;
      const file = path.posix.join(relative, name),
        absolute = path.join(root, file);
      const stat = fs.lstatSync(absolute);
      if (stat.isSymbolicLink())
        entries[file] = { type: "link", target: fs.readlinkSync(absolute) };
      else if (stat.isDirectory()) visit(file);
      else
        entries[file] = {
          type: "file",
          bytes: stat.size,
          digest: hash(fs.readFileSync(absolute)),
          mode: stat.mode & 0o777,
        };
    }
  }
  visit("");
  return entries;
}

export function changedFiles(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .sort()
    .filter(
      (file) => JSON.stringify(before[file]) !== JSON.stringify(after[file]),
    );
}

export function selectDiagnosticTasks(selection = "both") {
  assert.ok(
    selection === "both" || DIAGNOSTIC.tasks.includes(selection),
    "unsupported diagnostic task selection",
  );
  return selection === "both" ? [...DIAGNOSTIC.tasks] : [selection];
}

export async function runTaskDiagnostic(options) {
  requireUnscopedModelTransport();
  const { outputDir, imageId, sourceSha, key } = options;
  const original = options.mode === "original";
  const repairing = options.mode === "campaign-repair";
  const campaign = original || repairing;
  assert.ok(options.mode === undefined || campaign, "unsupported task mode");
  assert.ok(
    repairing || (!options.repairManifest && !options.repairManifestDigest),
    "repair manifest requires explicit repair mode",
  );
  const repair = repairing
    ? loadRepairManifest({
        repository,
        file: options.repairManifest,
        expectedDigest: options.repairManifestDigest,
        sourceSha,
        catalog: json(path.join(planDir, "tasks.json")),
        projectCommit: DIAGNOSTIC.projectCommit,
        planDigest: DIAGNOSTIC.planDigest,
      })
    : null;
  const selectedTasks = campaign
    ? options.originalTasks
    : selectDiagnosticTasks(options.task);
  if (campaign) {
    assert.ok(
      Array.isArray(selectedTasks) &&
        selectedTasks.length > 0 &&
        selectedTasks.length <= 36,
    );
    assert.equal(new Set(selectedTasks).size, selectedTasks.length);
    assert.ok(
      selectedTasks.every((id) =>
        /^verify-(?:0[1-9]|[12][0-9]|3[0-6])$/u.test(id),
      ),
    );
  }
  if (repairing)
    assert.ok(
      selectedTasks.every((id) => repair.tasks[id]),
      "selected repair task missing from manifest",
    );
  const maxTurns = campaign ? 20 : DIAGNOSTIC.maxTurns;
  const maximumRequestsPerTask = campaign ? 24 : BROKER.maximumRequestsPerTask;
  const repairSeeds = repairing
    ? Object.fromEntries(
        Object.entries(repair.tasks)
          .filter(([, entry]) => entry.seed)
          .map(([id, entry]) => [id, entry.seed]),
      )
    : original
      ? {}
      : DIAGNOSTIC.repairSeeds;
  const output = path.resolve(outputDir);
  const relativeOutput = path.relative(repository, output);
  assert.ok(
    relativeOutput.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativeOutput),
    "evidence must be outside the execution source repository",
  );
  assert.ok(!fs.existsSync(output), "output directory must be new");
  fs.mkdirSync(output, { recursive: true, mode: 0o700 });
  const save = (relative, value) => {
    const bytes = redactDiagnostic(
      typeof value === "string" ? value : JSON.stringify(value, null, 2) + "\n",
      key,
    );
    const file = path.join(output, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
    return {
      path: relative,
      digest: hash(bytes),
      bytes: Buffer.byteLength(bytes),
    };
  };
  const summary = {
    schema: "chainlesschain.verify01-volcengine-task-diagnostic/v1",
    startedAt: stamp(),
    executionSourceCommit: sourceSha,
    ...DIAGNOSTIC,
    maxTurns,
    repairSeeds,
    inputMode: repairing
      ? "campaign-repair"
      : original
        ? "original-unseeded"
        : "diagnostic-repair",
    campaignRound: repairing
      ? repair.manifest.repairRound
      : original
        ? options.campaignRound || 1
        : null,
    ...(repairing
      ? {
          repairManifest: {
            file: repair.file,
            digest: repair.digest,
            executionSourceCommit: sourceSha,
            bindings: repair.bindings,
          },
        }
      : {}),
    actualEntry: "linux-cli",
    designatedStrata: options.designatedStrata || null,
    estimatedSpendStopUSD: campaign ? null : DIAGNOSTIC.estimatedSpendStopUSD,
    tasks: [],
    selectedTasks,
    imageId,
    imageReference: REVIEW_IMAGE,
    formalSample: false,
    formal36Observed: 0,
    formal9Observed: 0,
    independentHumanReview: false,
    productionAttested: false,
    releaseEligible: false,
    actualBilledCostUSD: null,
    limitations: [
      "Public CLI .99 is executed, with transport-only diagnostic overrides recorded separately from the frozen default-thinking comparisons.",
      "Public .99 exposes a six-file-tool ceiling; this run requests all six explicitly and records the actual schemas and calls. It does not attest a narrower two-tool ceiling.",
      "Only expected test deliverables may change; implementation edits in the original task are deliberately excluded.",
      campaign
        ? "The original-task campaign has no estimated-cost acceptance criterion; billing is not assessed."
        : "The $0.25 per-task CLI stop uses returned usage estimates; an in-flight call may exceed it and unpriced/unknown usage is not a hard quota.",
      `The diagnostic broker disables thinking, requests at most ${BROKER.maximumAnswerTokens} answer tokens, admits at most ${maximumRequestsPerTask} physical attempts per selected task, and rejects unknown usage before another call. These are diagnostic bounds, not formal budget activation or a provider invoice.`,
      "Acceptance is an AI-reviewed independent Docker checker, not independent human review or frozen sample admission.",
      "Setup, model and checker share each task's 20-minute deadline; no automatic model retries or fallback models.",
    ],
    passed: false,
  };
  const scratch = fs.mkdtempSync(
    path.join(os.tmpdir(), "cc-volcengine-task-diagnostic-"),
  );
  let broker;
  let activeChild,
    canceled = false;
  const stop = () => {
    if (activeChild?.pid) {
      try {
        process.kill(-activeChild.pid, "SIGKILL");
      } catch {
        // The process group may already have exited before cancellation.
      }
    }
  };
  const onSignal = () => {
    canceled = true;
    stop();
    process.exitCode = 130;
  };
  process.once("SIGTERM", onSignal);
  process.once("SIGINT", onSignal);
  async function run(
    name,
    executable,
    args,
    { cwd, env = reviewEnvironment(), timeoutMs = 120000 } = {},
  ) {
    assert.ok(
      !canceled,
      "diagnostic was canceled; no further subprocesses may start",
    );
    assert.ok(timeoutMs > 0, "diagnostic deadline exhausted");
    const beganAt = stamp();
    const child = spawn(executable, args, {
      cwd,
      env,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    activeChild = child;
    let stdout = [],
      stderr = [],
      count = 0,
      timedOut = false,
      outputLimitExceeded = false,
      launchError = null;
    const append = (target, bytes) => {
      count += bytes.length;
      if (count > 64 * 1024 * 1024) {
        outputLimitExceeded = true;
        stop();
        return;
      }
      target.push(bytes);
    };
    child.stdout.on("data", (bytes) => append(stdout, bytes));
    child.stderr.on("data", (bytes) => append(stderr, bytes));
    child.on("error", (error) => {
      launchError = error.code || "UNKNOWN";
    });
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);
    const progress = setInterval(
      () => console.log(JSON.stringify({ stage: name, status: "running" })),
      25000,
    );
    const [exitCode, signal] = await new Promise((resolve) =>
      child.on("close", (code, signaled) => resolve([code, signaled])),
    );
    clearTimeout(timer);
    clearInterval(progress);
    activeChild = null;
    stdout = redactDiagnostic(Buffer.concat(stdout).toString("utf8"), key);
    stderr = redactDiagnostic(Buffer.concat(stderr).toString("utf8"), key);
    const receipt = {
      name,
      executable,
      args,
      beganAt,
      finishedAt: stamp(),
      timeoutMs,
      exitCode,
      signal,
      timedOut,
      outputLimitExceeded,
      launchError,
      stdout: save(`${name}.stdout`, stdout),
      stderr: save(`${name}.stderr`, stderr),
    };
    save(`${name}.process.json`, receipt);
    return {
      ...receipt,
      stdout,
      stderr,
      ok:
        exitCode === 0 &&
        !signal &&
        !timedOut &&
        !outputLimitExceeded &&
        !launchError,
    };
  }
  try {
    assert.equal(process.platform, "linux", "Linux Docker runner required");
    assert.equal(process.arch, "x64");
    assert.equal(process.version, "v22.12.0");
    assert.match(sourceSha || "", /^[a-f0-9]{40}$/u);
    assert.match(imageId || "", /^sha256:[a-f0-9]{64}$/u);
    assert.ok(
      typeof key === "string" && key.length > 0,
      "VOLCENGINE_API_KEY is required",
    );
    assert.equal(
      command("git", ["-C", repository, "rev-parse", "HEAD"]).trim(),
      sourceSha,
    );
    assert.equal(
      command("git", [
        "-C",
        repository,
        "status",
        "--porcelain",
        "--untracked-files=no",
      ]).trim(),
      "",
      "execution source must be clean",
    );
    summary.executionSourceBindings = [];
    for (const file of [
      "packages/cli/scripts/verify01-volcengine-task-diagnostic.mjs",
      "packages/cli/scripts/verify01-campaign-repair.mjs",
      "packages/cli/scripts/verify01-volcengine-diagnostic-broker.mjs",
      "packages/cli/scripts/verify01-review-pack.mjs",
      "packages/cli/scripts/verify01-review-runtime.mjs",
      "packages/cli/scripts/verify01-review-specs.mjs",
      "packages/cli/src/lib/eval/stream-terminal.js",
      ".github/workflows/verify01-volcengine-task-diagnostic.yml",
      ...(campaign
        ? [
            "packages/cli/scripts/verify01-volcengine-campaign.mjs",
            ".github/workflows/verify01-volcengine-campaign.yml",
          ]
        : Object.values(repairSeeds).map((seed) => seed.file)),
      ...(repairing
        ? [
            ".github/workflows/verify01-volcengine-campaign-repair.yml",
            ...repair.bindings.map((binding) => binding.file),
          ]
        : []),
    ]) {
      const bytes = fs.readFileSync(path.join(repository, file));
      const committed = command(
        "git",
        ["-C", repository, "show", `${sourceSha}:${file}`],
        { encoding: null },
      );
      assert.ok(
        bytes.equals(committed),
        `execution source binding differs: ${file}`,
      );
      summary.executionSourceBindings.push({
        file,
        ...save(`execution-source/${file}`, bytes.toString("utf8")),
      });
    }
    const catalog = json(path.join(planDir, "tasks.json"));
    assert.equal(catalog.projectCommit, DIAGNOSTIC.projectCommit);
    assert.equal(
      fs.readFileSync(path.join(planDir, "plan.sha256"), "utf8").trim(),
      DIAGNOSTIC.planDigest,
    );
    const image = JSON.parse(
      command("docker", ["image", "inspect", imageId]),
    )[0];
    assert.equal(image.Id, imageId);
    assert.ok(image.RepoTags?.includes(REVIEW_IMAGE));
    summary.imageRepoDigests = image.RepoDigests;
    const packRoot = path.join(output, "pack");
    const pack = generateReviewPack({ outputDir: packRoot, imageId, planDir });
    summary.reviewDigest = pack.reviewDigest;
    const review = json(path.join(packRoot, "review.json"));
    const archive = path.join(scratch, "frozen.tar");
    command("git", [
      "-C",
      repository,
      "archive",
      "--format=tar",
      "--output",
      archive,
      DIAGNOSTIC.projectCommit,
    ]);
    const archiveHash = createHash("sha256");
    for await (const chunk of fs.createReadStream(archive))
      archiveHash.update(chunk);
    summary.frozenArchiveDigest = "sha256:" + archiveHash.digest("hex");

    const install = path.join(scratch, "public-cli");
    fs.mkdirSync(install);
    fs.writeFileSync(
      path.join(install, "package.json"),
      '{"private":true,"type":"module"}\n',
    );
    const npmCli = path.resolve(
      path.dirname(process.execPath),
      "../lib/node_modules/npm/bin/npm-cli.js",
    );
    const installation = await run(
      "public-install",
      process.execPath,
      [
        npmCli,
        "install",
        `chainlesschain@${DIAGNOSTIC.publicVersion}`,
        "--ignore-scripts",
        "--omit=dev",
        "--no-audit",
        "--no-fund",
        "--registry=https://registry.npmjs.org",
        "--userconfig=/dev/null",
        "--cache",
        path.join(scratch, "npm-cache"),
      ],
      { cwd: install, timeoutMs: 300000 },
    );
    assert.ok(installation.ok, "public CLI installation failed");
    const packageDir = path.join(install, "node_modules/chainlesschain");
    const locked = json(path.join(install, "package-lock.json")).packages[
      "node_modules/chainlesschain"
    ];
    assert.equal(locked.version, DIAGNOSTIC.publicVersion);
    assert.equal(
      locked.resolved,
      `https://registry.npmjs.org/chainlesschain/-/chainlesschain-${DIAGNOSTIC.publicVersion}.tgz`,
    );
    assert.match(locked.integrity, /^sha512-/u);
    const sourceBindings = [];
    for (const file of [
      "bin/chainlesschain.js",
      "src/commands/agent.js",
      "src/runtime/headless-runner.js",
      "src/runtime/agent-core.js",
      "src/lib/formal-quality-eval-runtime.js",
      "src/lib/eval/stream-terminal.js",
    ]) {
      const installed = fs.readFileSync(path.join(packageDir, file));
      const frozen = command(
        "git",
        [
          "-C",
          repository,
          "show",
          `${DIAGNOSTIC.publicReleaseCommit}:packages/cli/${file}`,
        ],
        { encoding: null },
      );
      assert.ok(
        installed.equals(frozen),
        `public release binding differs: ${file}`,
      );
      sourceBindings.push({
        file,
        digest: hash(installed),
        bytes: installed.length,
      });
    }
    save(
      "public-package-lock.json",
      fs.readFileSync(path.join(install, "package-lock.json"), "utf8"),
    );
    save("public-install-binding.json", {
      ...locked,
      sourceBindings,
      lifecycleScriptsEnabled: false,
      nativeSqliteAssessed: false,
    });

    if (repairing) save("repair-manifest.json", repair.manifest);
    if (campaign) {
      summary.taskBrokers = [];
      fs.mkdirSync(path.join(output, "broker"), { mode: 0o700 });
      summary.limitations.push(
        "Each independent task has its own broker. A task with unknown usage fails and is not replayed; later unrelated tasks can still execute. Requests allow up to 180 seconds within the unchanged task deadline.",
        "Campaign transport admits text-only requests with absent/empty tools for the CLI's internal semantic compaction; all non-file tool schemas remain prohibited.",
      );
    } else {
      broker = await createVolcengineDiagnosticBroker({
        outputDir: path.join(output, "broker"),
        key,
        allowedTaskIds: selectedTasks,
        maximumRequestsPerTask,
      });
    }

    for (const taskId of selectedTasks) {
      if (canceled) break;
      const task = catalog.tasks.find((entry) => entry.id === taskId);
      const spec = VERIFY01_REVIEW_SPECS.find(
        (entry) => entry.taskId === taskId,
      );
      assert.ok(task && spec);
      const taskRoot = path.join(scratch, taskId),
        workspace = path.join(taskRoot, "workspace"),
        profile = path.join(taskRoot, "profile");
      fs.mkdirSync(workspace, { recursive: true, mode: 0o700 });
      fs.mkdirSync(profile, { mode: 0o700 });
      fs.mkdirSync(path.join(taskRoot, "user-home"), { mode: 0o700 });
      command("tar", ["-xf", archive, "-C", workspace]);
      const deadline = Date.now() + DIAGNOSTIC.taskTimeoutMs;
      const row = {
        taskId,
        startedAt: stamp(),
        deadline: new Date(deadline).toISOString(),
        expectedFiles: task.expectedFiles,
        formalSample: false,
        passed: false,
        setup: null,
        model: null,
        check: null,
        estimatedCostUSD: null,
        actualBilledCostUSD: null,
        ...(repairing ? { repairProvenance: repair.tasks[taskId] } : {}),
      };
      summary.tasks.push(row);
      async function stage(name) {
        const entry = review.tasks.find((item) => item.taskId === taskId)[name];
        const bytes = fs.readFileSync(path.join(packRoot, entry.path));
        assert.equal(hash(bytes), entry.digest);
        const result = await run(
          `${taskId}/${name}`,
          process.execPath,
          [
            "--input-type=module",
            "--eval",
            bytes.toString("utf8"),
            workspace,
            String(deadline),
          ],
          { cwd: packRoot, timeoutMs: Math.min(645000, deadline - Date.now()) },
        );
        assert.ok(result.ok, `${name} process did not complete successfully`);
        const verdict = JSON.parse(result.stdout.trim());
        assert.match(
          verdict.receipt,
          new RegExp(`^${taskId}-${name}-[a-f0-9-]+\\.json$`, "u"),
        );
        const receiptBytes = fs.readFileSync(
          path.join(packRoot, "acceptance-evidence", verdict.receipt),
        );
        assert.equal(hash(receiptBytes), verdict.receiptDigest);
        const receipt = JSON.parse(receiptBytes);
        assert.equal(receipt.taskId, taskId);
        assert.equal(receipt.stage, name);
        assert.equal(receipt.pass, verdict.pass);
        return {
          ...verdict,
          scriptDigest: entry.digest,
          receiptPath: `pack/acceptance-evidence/${verdict.receipt}`,
          tests: receipt.tests,
          mutations: receipt.mutations,
          detail: receipt.detail,
        };
      }
      try {
        save(`${taskId}/task.json`, task);
        if (repairing)
          save(`${taskId}/repair-input.json`, repair.tasks[taskId]);
        row.setup = await stage("setup");
        assert.equal(row.setup.pass, true, "trusted setup failed");
        const before = snapshot(workspace);
        save(`${taskId}/before-model-tree.json`, before);
        for (const file of task.expectedFiles) {
          const absolute = path.join(workspace, file);
          assert.ok(
            !fs.existsSync(absolute),
            "frozen task already contains a deliverable",
          );
          fs.mkdirSync(path.dirname(absolute), { recursive: true });
          const seed = repairSeeds[taskId];
          const initial = seed
            ? fs.readFileSync(path.join(repository, seed.file))
            : Buffer.from(
                "// Diagnostic placeholder: replace with your independent behavioral tests.\n",
              );
          if (seed) {
            assert.equal(task.expectedFiles.length, 1);
            assert.equal(hash(initial), seed.digest, "repair seed differs");
            row.repairSeed = seed;
          }
          fs.writeFileSync(absolute, initial, { flag: "wx", mode: 0o600 });
        }
        if (campaign)
          broker = await createVolcengineDiagnosticBroker({
            outputDir: path.join(output, "broker", taskId),
            key,
            allowedTaskIds: [taskId],
            maximumRequestsPerTask,
            requestTimeoutMs: 180000,
            allowTextOnlyRequests: true,
          });
        broker.beginTask(taskId);
        const taskEnvironment = modelEnvironment({
          root: taskRoot,
          profile,
          expectedFiles: task.expectedFiles,
          key: broker.childKey,
        });
        // Exercise the installed product's directory guards before a model call.
        const configPreflight = await run(
          `${taskId}/config-preflight`,
          process.execPath,
          [
            "--input-type=module",
            "--eval",
            "const {loadConfig}=await import(process.argv[1]);loadConfig({failIfUnavailable:true});console.log(JSON.stringify({loaded:true}));",
            pathToFileURL(path.join(packageDir, "src/lib/config-manager.js"))
              .href,
          ],
          {
            cwd: workspace,
            env: taskEnvironment,
            timeoutMs: Math.min(30000, deadline - Date.now()),
          },
        );
        row.configPreflight = { passed: configPreflight.ok, modelCalls: 0 };
        assert.ok(
          configPreflight.ok,
          "installed config directory preflight failed",
        );
        const prompt = repairing
          ? campaignRepairPrompt(task, spec, repair.tasks[taskId], maxTurns)
          : original
            ? originalTaskPrompt(task, spec, maxTurns)
            : taskPrompt(task, spec);
        save(`${taskId}/prompt.txt`, prompt);
        const modelTimeout = Math.min(
          (campaign ? 13 : 8) * 60 * 1000,
          deadline - Date.now() - 4 * 60 * 1000,
        );
        assert.ok(
          modelTimeout > 0,
          "setup left insufficient time for model and independent checker",
        );
        const args = [
          path.join(packageDir, "bin/chainlesschain.js"),
          "agent",
          "-p",
          prompt,
          "--provider",
          DIAGNOSTIC.provider,
          "--model",
          DIAGNOSTIC.model,
          "--base-url",
          broker.baseUrl,
          "--permission-mode",
          "acceptEdits",
          "--output-format",
          "stream-json",
          "--max-turns",
          String(maxTurns),
          ...(campaign
            ? []
            : ["--max-budget-usd", String(DIAGNOSTIC.estimatedSpendStopUSD)]),
          "--allowed-tools",
          "read_file,search_files,list_dir,write_file,edit_file,edit_file_hashed",
          "--ephemeral",
          "--no-project-memory",
          "--no-file-refs",
          "--no-slash-macros",
          "--no-mcp",
          "--no-ide",
          "--no-pdh",
          "--no-jetbrains",
        ];
        const result = await run(`${taskId}/model`, process.execPath, args, {
          cwd: workspace,
          timeoutMs: modelTimeout,
          env: taskEnvironment,
        });
        row.model = {
          processPassed: result.ok,
          timedOut: result.timedOut,
          signal: result.signal,
          exitCode: result.exitCode,
          ...inspectModelTrace(result.stdout, task.expectedFiles, workspace),
        };
        row.estimatedCostUSD = row.model.estimatedCostUSD;
        const after = snapshot(workspace);
        row.changedPaths = changedFiles(before, after);
        row.onlyExpectedFilesChanged =
          row.changedPaths.length === task.expectedFiles.length &&
          row.changedPaths.every((file) => task.expectedFiles.includes(file));
        save(`${taskId}/after-model-tree.json`, after);
        row.candidates = [];
        for (const file of task.expectedFiles) {
          const candidate = fs.readFileSync(path.join(workspace, file));
          row.candidates.push({
            file,
            originalDigest: hash(candidate),
            ...save(`${taskId}/candidate/${file}`, candidate.toString("utf8")),
          });
          // git diff --no-index returns 1 for a real diff. It never executes candidate code.
          const diff = await run(
            `${taskId}/diff-${path.basename(file)}`,
            "git",
            ["diff", "--no-index", "--", "/dev/null", file],
            { cwd: workspace },
          );
          assert.ok(
            [0, 1].includes(diff.exitCode) && !diff.signal && !diff.launchError,
            "candidate diff failed",
          );
        }
        // Even an incomplete agent response gets independent checking if its
        // candidate bytes and workspace scope are intact. Never run candidate
        // code outside Docker or feed checker results back for unbounded retries.
        if (row.onlyExpectedFilesChanged) row.check = await stage("check");
        row.sourceRestored = changedFiles(before, snapshot(workspace)).every(
          (file) => task.expectedFiles.includes(file),
        );
        row.passed =
          result.ok &&
          row.model.pass &&
          row.onlyExpectedFilesChanged &&
          row.sourceRestored &&
          row.check?.pass === true &&
          row.check.mutations.length === spec.mutants.length;
      } catch (error) {
        row.failure = redactDiagnostic(String(error.message), key);
      } finally {
        row.broker = broker?.taskStatus(taskId) || null;
        row.passed = row.passed && row.broker?.passed === true;
        if (campaign && broker) {
          summary.taskBrokers.push({ taskId, ...(await broker.close()) });
          broker = null;
        }
        row.finishedAt = stamp();
        save(`${taskId}/result.json`, row);
        console.log(
          JSON.stringify({
            taskId,
            passed: row.passed,
            estimatedCostUSD: row.estimatedCostUSD,
            actualBilledCostUSD: null,
          }),
        );
      }
    }
    summary.passed =
      summary.tasks.length === selectedTasks.length &&
      summary.tasks.every((task) => task.passed);
  } catch (error) {
    summary.failure = redactDiagnostic(String(error.message), key);
  } finally {
    stop();
    process.removeListener("SIGTERM", onSignal);
    process.removeListener("SIGINT", onSignal);
    if (broker) summary.broker = await broker.close();
    if (campaign)
      summary.broker = {
        physicalRequestsStarted: (summary.taskBrokers || []).reduce(
          (n, row) => n + row.physicalRequestsStarted,
          0,
        ),
        usageCompleteRequests: (summary.taskBrokers || []).reduce(
          (n, row) => n + row.usageCompleteRequests,
          0,
        ),
        poisoned: (summary.taskBrokers || []).some((row) => row.poisoned)
          ? "one-or-more-independent-tasks-failed"
          : null,
      };
    summary.passed =
      summary.passed &&
      summary.broker?.poisoned === null &&
      summary.broker.physicalRequestsStarted > 0 &&
      summary.broker.usageCompleteRequests ===
        summary.broker.physicalRequestsStarted;
    summary.finishedAt = stamp();
    summary.estimatedTotalUSD =
      summary.tasks.length === selectedTasks.length &&
      summary.tasks.every((task) => Number.isFinite(task.estimatedCostUSD))
        ? summary.tasks.reduce((sum, task) => sum + task.estimatedCostUSD, 0)
        : null;
    save("summary.json", summary);
    // Keep scratch out of artifacts: it contains installed dependencies and
    // the transient model profile. Only explicitly selected evidence is saved.
  }
  return summary;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const { values } = parseArgs({
      options: {
        "confirm-live": { type: "boolean", default: false },
        "output-dir": { type: "string" },
        "source-sha": { type: "string" },
        "image-id": { type: "string" },
        task: { type: "string", default: "both" },
        help: { type: "boolean", default: false },
      },
    });
    if (values.help)
      console.log(
        "Manual paid Volcengine diagnostic (--task both|verify-04|verify-22). Requires --confirm-live --output-dir NEW_DIR --source-sha EXACT_SHA --image-id sha256:IMAGE_ID and VOLCENGINE_API_KEY. No formal samples. $0.25 per-task estimated stop is not a hard spending limit.",
      );
    else {
      assert.ok(values["confirm-live"], "explicit --confirm-live is required");
      assert.ok(values["output-dir"], "--output-dir is required");
      const result = await runTaskDiagnostic({
        outputDir: values["output-dir"],
        sourceSha: values["source-sha"],
        imageId: values["image-id"],
        task: values.task,
        key: process.env.VOLCENGINE_API_KEY,
      });
      if (!result.passed) process.exitCode = 1;
    }
  } catch (error) {
    console.error(
      redactDiagnostic(String(error.message), process.env.VOLCENGINE_API_KEY),
    );
    process.exitCode = 1;
  }
}
