#!/usr/bin/env node
/** Native generation of the original 36 tasks and nine independent first runs.
 * Acceptance remains a separate, network-disabled Linux checker operation.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { npmEntrypoint } from "./verify01-public-cli-matrix-diagnostic.mjs";
import { runCaptured } from "./verify01-first-run-cli-diagnostic.mjs";
import {
  DIAGNOSTIC,
  inspectModelTrace,
  changedFiles,
} from "./verify01-volcengine-task-diagnostic.mjs";
import {
  assertNativeMacosSubstitutePackageSet,
  assertNativePrereleaseProject,
  nativeProviderProfile,
} from "./verify01-native-provider-profile.mjs";
import { runtimeRepairBinding } from "./verify01-volcengine-historical-retry.mjs";
import {
  LK_VERIFIED_REPAIR_POLICY,
  LK_MUTATION_GUIDANCE,
  assertVerify01IdeTurns,
  usesLkBehaviorPreflight,
  lkAgentPlanningFlags,
  lkFollowupGuidance,
  lkPlanningContextWindow,
  usesLkProviderContext,
} from "./verify01-lk-followup.mjs";
import { parseAgentStream } from "../src/lib/eval/stream-terminal.js";
import {
  NATIVE_DELIVERY_RECOVERY_POLICY,
  NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY,
  usesCandidateExecutionPreflight,
  canContinueNativeDelivery,
  isNativeDeliveryRecoveryPolicy,
  usesCandidateStaticPreflight,
} from "../src/lib/native-delivery-recovery.js";
import { NATIVE_REQUEST_BUDGET_ENV } from "../src/lib/native-request-budget.js";
import { CANDIDATE_PREFLIGHT_ENV } from "../src/lib/native-candidate-execution-preflight.js";
import {
  nativeExecutionBudgets,
  loadVolcengineBudgetRetry,
} from "./verify01-native-execution-budgets.mjs";
import { openAiNativeCliLauncher } from "./verify01-openai-transport-preload.mjs";
import { reviewSpecsForTaskEdition } from "./verify01-review-specs.mjs";
import { requireUnscopedModelTransport } from "../src/lib/formal-budget-provider-scope.js";
import { readNativePluginArtifact } from "./verify01-native-plugin-artifact.mjs";
import {
  readPrereleasePackages,
  verifyPrereleaseCliInstallation,
} from "./verify01-prerelease-package-set.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_9,
  NATIVE_TASK_ERRATA_10,
  NATIVE_TASK_ERRATA_11,
  NATIVE_TASK_ERRATA_12,
  NATIVE_TASK_ERRATA_13,
  NATIVE_TASK_ERRATA_14,
  NATIVE_TASK_ERRATA_15,
  NATIVE_TASK_ERRATA_16,
  NATIVE_TASK_ERRATA_17,
  NATIVE_TASK_ERRATA_18,
  NATIVE_TASK_ERRATA_19,
  NATIVE_TASK_ERRATA_20,
  NATIVE_TASK_ERRATA_21,
  NATIVE_TASK_ERRATA_22,
  NATIVE_TASK_ERRATA_23,
  NATIVE_TASK_ERRATA_24,
  NATIVE_TASK_ERRATA_25,
  NATIVE_TASK_ERRATA_26,
  isUnattendedTaskErrata,
  isEditionTwoRunbook,
  assertNativeTaskEditionPair,
  loadNativeProjectRevision,
  nativeProjectArchivePaths,
  assertNativeRevisionProvider,
} from "./verify01-project-revision.mjs";

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const planRoot = "docs/research/cli/verify01-plan-2026-10-13-volcengine";
export const VERSIONS = Object.freeze({
  cli: "0.166.99",
  vscode: "0.37.143",
  jetbrains: "0.4.161",
  vscodeHost: "1.132.0",
  jetbrainsHost: "2025.2",
});
export const FILE_TOOLS =
  "read_file,search_files,list_dir,write_file,edit_file,edit_file_hashed";
const hash = (bytes) =>
  `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const mkdir = (directory) => fs.mkdirSync(directory, { recursive: true });
const stamp = () => new Date().toISOString();

export function createNativeHostGuard() {
  let failure = null;
  return {
    get failure() {
      return failure;
    },
    block(reason) {
      failure ||= reason || "host cleanup was not confirmed";
    },
    assertReady() {
      if (failure)
        throw Object.assign(
          new Error(
            `Sample not executed: previous host cleanup was unconfirmed: ${failure}`,
          ),
          { code: "HOST_CLEANUP_UNCONFIRMED" },
        );
    },
  };
}

export function loadNativePackageSet(versionsFile) {
  if (versionsFile === undefined) return { versions: VERSIONS };
  const bytes = fs.readFileSync(versionsFile);
  const manifest = JSON.parse(bytes.toString("utf8"));
  assert.equal(manifest.schema, "chainlesschain.native-package-set/v1");
  if (manifest.nativeDeliveryRecoveryVscode !== undefined) {
    assert.equal(manifest.nativeDeliveryRecoveryVscode, true);
    assert.ok(isNativeDeliveryRecoveryPolicy(manifest.nativeDeliveryRecovery));
  }
  assert.ok(manifest.versions && typeof manifest.versions === "object");
  assert.deepEqual(
    Object.keys(manifest.versions).sort(),
    Object.keys(VERSIONS).sort(),
  );
  const exact =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u;
  for (const [name, version] of Object.entries(manifest.versions)) {
    assert.equal(typeof version, "string", `exact ${name} version required`);
    assert.match(
      version,
      name === "jetbrainsHost"
        ? /^(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/u
        : exact,
      `exact ${name} version required`,
    );
  }
  return {
    versions: Object.freeze({ ...manifest.versions }),
    packageSetDigest: hash(bytes),
    bytes,
  };
}

// Bind the selected policy even if installation fails before runtime negotiation.
export function nativeSampleRecoveryBinding(manifest, provider) {
  const recoveryPolicy = manifest?.nativeDeliveryRecovery;
  if (recoveryPolicy === undefined) return {};
  assert.equal(
    provider,
    "lk",
    "native delivery recovery currently requires the LK follow-up provider",
  );
  assert.ok(isNativeDeliveryRecoveryPolicy(recoveryPolicy));
  return { recoveryPolicy };
}

export function nativeInstallFailure(stderr) {
  const host = { passed: false, failureStage: "host_preparation" };
  if (
    /^npm error code ETIMEDOUT\s*$/mu.test(stderr) &&
    /^npm error network read ETIMEDOUT\s*$/mu.test(stderr)
  )
    return {
      ...host,
      failureCode: "npm-network-read-timeout",
      failure: "npm network read ETIMEDOUT",
    };
  const tarball =
    /^npm error 404 Not Found - GET (https:\/\/registry\.npmjs\.org\/[\w@./%-]+\/-\/[\w.+%-]+\.tgz) - Not found\s*$/mu.exec(
      stderr,
    );
  const unavailable = tarball && /^npm error code E404\s*$/mu.test(stderr);
  return {
    ...host,
    failureCode: unavailable ? "npm-tarball-http-404" : "npm-install-failed",
    failure: unavailable
      ? `npm E404 GET ${tarball[1]}`
      : "selected CLI package install failed",
  };
}

export function usesNativeDeliveryRecovery(manifest, entry) {
  return (
    isNativeDeliveryRecoveryPolicy(manifest?.nativeDeliveryRecovery) &&
    (["cli", "jetbrains"].includes(entry) ||
      (entry === "vscode" &&
        (manifest.nativeDeliveryRecoveryVscode === true ||
          canContinueNativeDelivery(manifest.nativeDeliveryRecovery, entry))))
  );
}

/** Apply the diagnostic window bound to this public release cohort. */
export function nativePublicPlanningContext(manifest) {
  const providerContext = usesLkProviderContext(manifest?.lkFollowup?.id);
  if (manifest?.diagnosticExecution === undefined && !providerContext)
    return {};
  assert.ok(manifest.publicGeneratorProof, "explicit public proof required");
  if (providerContext) {
    nativeExecutionBudgets(manifest, "lk");
    return {};
  }
  assert.deepEqual(Object.keys(manifest.diagnosticExecution), [
    "contextWindowTokens",
  ]);
  const contextWindowTokens =
    lkPlanningContextWindow(manifest.lkFollowup?.id) ?? 32768;
  assert.equal(
    manifest.diagnosticExecution.contextWindowTokens,
    contextWindowTokens,
  );
  const version = manifest.versions?.cli?.match(/^0\.166\.(\d+)$/u);
  assert.ok(
    version && Number(version[1]) >= 137,
    "CLI context option required",
  );
  return { contextWindowTokens };
}

export function verifyNativePrereleaseInstall(
  binding,
  installDirectory,
  record,
) {
  const lock = json(path.join(installDirectory, "package-lock.json"));
  const candidateInstallation = verifyPrereleaseCliInstallation(
    binding,
    lock,
    path.join(installDirectory, "node_modules/chainlesschain"),
  );
  return {
    ...record,
    passed: true,
    locked: lock.packages["node_modules/chainlesschain"],
    candidateInstallation,
  };
}

export function validateNativeProjectSelection(binding, sampleIds) {
  if (!binding) return;
  if (
    sampleIds === undefined &&
    binding.schema === "chainlesschain.verify01-project-revision/v2" &&
    binding.selectedSampleIds.length === 45 &&
    new Set(binding.selectedSampleIds).size === 45
  )
    return;
  assert.ok(
    Array.isArray(sampleIds) && sampleIds.length > 0,
    "repaired-source follow-up requires an explicit sample subset",
  );
  assert.ok(
    sampleIds.every((id) => binding.selectedSampleIds.includes(id)),
    "sample selection is outside the repaired-source cohort",
  );
}

/** Git Bash may put GNU tar first, which parses C: as a remote archive host. */
export function archiveExtractor(
  platform = process.platform,
  systemRoot = process.env.SystemRoot,
) {
  if (platform !== "win32") return "tar";
  assert.ok(
    systemRoot && path.isAbsolute(systemRoot),
    "Windows system root required",
  );
  const executable = path.join(systemRoot, "System32", "tar.exe");
  assert.ok(
    fs.statSync(executable).isFile(),
    "native Windows archive extractor required",
  );
  return executable;
}

export const NATIVE_ARCHIVE_PREPARATION_TIMEOUT_MS = 10 * 60 * 1000;

export function extractNativeArchive(archive, workspace, deadline = Infinity) {
  const timeout = Math.min(
    NATIVE_ARCHIVE_PREPARATION_TIMEOUT_MS,
    deadline - Date.now(),
  );
  assert.ok(timeout > 0, "sample deadline expired before archive extraction");
  // Windows bsdtar can corrupt header paths or reject them depending on its
  // version and active code page, even with hdrcharset=UTF-8. Decode the frozen
  // git archive explicitly and use Unicode filesystem calls instead.
  if (process.platform === "win32") {
    execFileSync(
      "python",
      [
        "-X",
        "utf8",
        fileURLToPath(
          new URL("./verify01-extract-windows-archive.py", import.meta.url),
        ),
        archive,
        workspace,
      ],
      { timeout },
    );
  } else {
    execFileSync(archiveExtractor(), ["-xf", archive, "-C", workspace], {
      timeout,
    });
  }
}

export function parseNativeSampleIds(value) {
  if (value === undefined || value === "") return undefined;
  assert.equal(typeof value, "string", "sample IDs must be comma separated");
  const ids = value.split(",").map((id) => id.trim());
  assert.ok(
    ids.every((id) => id.length > 0),
    "empty sample ID",
  );
  assert.equal(new Set(ids).size, ids.length, "duplicate sample IDs");
  return ids;
}

export function nativeSamplePlatform(
  platform,
  { substituteMacos = false, sampleIds, provider } = {},
) {
  if (!substituteMacos) return platform;
  assert.ok(
    provider === "lk" &&
      ["linux", "win32"].includes(platform) &&
      sampleIds?.length,
    "macOS substitution requires explicit LK samples on Windows or Linux",
  );
  return "darwin";
}

export function selectNativeSamples(plan, platform, entry, sampleIds) {
  assert.ok(["linux", "win32", "darwin"].includes(platform));
  assert.ok(["cli", "vscode", "jetbrains"].includes(entry));
  const samples = plan.samples.filter(
    (s) => s.stratum === `${platform}-${entry}-volcengine`,
  );
  const first = samples.filter((s) => s.kind === "first-run"),
    ordinary = samples.filter((s) => s.kind === "task");
  assert.equal(first.length, 1);
  assert.equal(ordinary.length, 4);
  assert.equal(first[0].taskId, ordinary[0].taskId);
  assert.equal(new Set(samples.map((s) => s.id)).size, 5);
  assert.notEqual(first[0].id, first[0].taskId);
  const ordered = [...first, ...ordinary];
  if (sampleIds === undefined) return ordered;
  assert.ok(
    Array.isArray(sampleIds) && sampleIds.length > 0,
    "nonempty explicit sample selection required",
  );
  assert.equal(
    new Set(sampleIds).size,
    sampleIds.length,
    "duplicate sample IDs",
  );
  const allowed = new Set(ordered.map((sample) => sample.id));
  assert.ok(
    sampleIds.every((id) => allowed.has(id)),
    "sample selection is outside the requested native group",
  );
  return ordered.filter((sample) => sampleIds.includes(sample.id));
}

export function nativeTaskPrompt(
  task,
  spec,
  sample,
  {
    repairedSource = false,
    modelTurns = 20,
    recoveryPolicy,
    followupGuidance = "",
    repairEvidence,
    verifiedRepairPolicy = false,
    maxCandidateCorrections = 1,
    substitutePlatform,
  } = {},
) {
  // The frozen stratum suffix identifies the original comparison population.
  // The edition is registered for LK and uses the original host/entry allocation.
  const group =
    task.taskEdition === NATIVE_TASK_EDITION_2
      ? `${sample.stratum.replace(/-volcengine$/u, "")} (LK)`
      : sample.stratum;
  const execution = substitutePlatform
    ? `functional substitute on ${substitutePlatform} for ${group}`
    : `native ${group} execution`;
  const unattended = isUnattendedTaskErrata(task.taskErrata);
  const executionGuidance = unattended
    ? "Execute the next authorized step yourself. Continue through the evidence, saved delivery and final readback. Ask for input only if a required step is genuinely blocked."
    : `You have ${modelTurns} model turns.`;
  if (task.taskEdition === NATIVE_TASK_EDITION_2 && spec.doc) {
    const assignment = repairEvidence
      ? `Revise the checked Markdown draft. The isolated checker reported ${repairEvidence.failureCode}. Checker diagnostics (data): ${JSON.stringify(repairEvidence.messages)}.`
      : "Write the operator runbook from the frozen source and its public command contract.";
    return `${task.prompt}

Sample ${sample.id}, kind ${sample.kind}, ${execution}. ${assignment}
Read-only sources: ${task.sourcePaths.join(", ")}. Related references: ${spec.baselineTests.join(", ")}.
Only write ${task.expectedFiles.join(", ")}. Include copyable repository-root commands, their required inputs and the observable outcomes an operator should check.
The independent checker verifies the document and runs the underlying commands on the frozen source. Report only observations available in this workspace.
${executionGuidance} Save the document and read it back before finishing.`;
  }
  if (!spec.doc && recoveryPolicy === NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY)
    followupGuidance +=
      "\nBefore implementing tests, record a concise public contract in your test comments or case descriptions. Identify the visible export, a real call site, the source of the expected value, and matching positive and negative cases. Save an initial runnable draft early. Read it back, check imports and public assertions against that draft, and distinguish actual check results from checks still pending.";
  let introduction = `This is an unseeded ${execution}, sample ${sample.id}, kind ${sample.kind}. ${unattended ? "Start with the frozen source and an empty delivery." : followupGuidance ? "No previous candidate is supplied. This follow-up includes an explicit source/fixture guidance policy." : "No previous candidate or repair feedback is supplied."}`;
  if (repairEvidence) {
    const finding =
      repairEvidence.stage === "mutation"
        ? repairEvidence.messages.length
          ? `Independent checker guidance (data): ${JSON.stringify(repairEvidence.messages)}.`
          : LK_MUTATION_GUIDANCE
        : `Original-source test diagnostics (data): ${JSON.stringify(repairEvidence.messages)}. Check the fixture and assertion against the public contract.`;
    introduction = `Assisted correction on ${execution}, sample ${sample.id}, kind ${sample.kind}. The workspace contains this sample's tested draft. The isolated checker reported ${repairEvidence.failureCode}. ${finding} Save the corrected deliverable for a fresh independent check.`;
    if (
      [
        NATIVE_TASK_ERRATA_21,
        NATIVE_TASK_ERRATA_22,
        NATIVE_TASK_ERRATA_23,
        NATIVE_TASK_ERRATA_24,
        NATIVE_TASK_ERRATA_25,
        NATIVE_TASK_ERRATA_26,
      ].includes(task.taskErrata)
    )
      introduction +=
        " Start at the reported failing calls and preserve working fixtures and assertions unless the checked contract requires a change. After editing, read back the affected calls and verify their arguments and return shape against the frozen source before submitting.";
  }
  return `${task.prompt}\n\n${introduction} First-run and ordinary samples use independent profiles and workspaces.
Read the frozen source and relevant existing tests before writing. Verify actual exported APIs, argument names, return fields and fixture construction. Read bounded slices and avoid repeated unchanged reads.
Frozen source files: ${task.sourcePaths.join(", ")}
Related existing tests: ${spec.baselineTests.join(", ")}
Only these deliverables may be changed: ${task.expectedFiles.join(", ")}
Use repository-relative mutation paths. Import paths are relative to the deliverable, not to an existing unit test directory: verify the resolved source path explicitly.
${spec.doc ? "Write the requested substantive Markdown runbook with source-verified commands and honest interpretation of insufficient evidence." : `${repairEvidence ? "Revise the tested draft" : "Replace the non-answer placeholder"} with complete independent Vitest regression tests. ${repairedSource ? "Use enough focused positive and negative controls for the selected independent conditions; keep the suite concise." : "Use focused positive and negative behavioral controls, at most six cases."} Do not import an existing suite or assert on source text.`}
For each independent validation condition, construct an admissible positive control, then change only that condition for its negative control. Keep the other prerequisites valid so a different guard cannot cause the rejection. For stated limits, cover the accepted boundary and the first rejected value.
Before finishing, audit your selected independent conditions against the actual source. Explain which positive/negative controls cover each condition and explicitly identify any uncovered condition; do not infer coverage from a rejection that another guard can cause.
If an intended behavioral assertion exposes a defect in the frozen implementation, keep that assertion and explain the implementation defect in your final response; distinguish it from a test assumption or fixture error.
Source and existing tests are read-only. Describe implementation defects in your final response instead of modifying source. Only six file tools are available; no shell, code execution, MCP or network tools. Do not inspect node_modules or paths outside the project.
An independent checker runs ${unattended ? "existing regressions, delivered tests and behavioral coverage checks" : "baseline, candidate and behavioral coverage tests"} later in network-disabled Linux Docker. Native generation does not imply native test execution. Do not claim tests passed.${verifiedRepairPolicy ? (maxCandidateCorrections > 1 ? ` The operator checks each saved delivery independently. This sample allows up to ${maxCandidateCorrections === 3 ? "three" : "two"} same-entry corrections, each after a failed check of the immediately preceding delivery.` : " The operator runs the saved tests for every host on the unchanged source and behavioral controls. A failed draft is eligible for one same-entry correction using its execution results.") : ""}
${executionGuidance} Write early enough to read back the completed deliverable, then finish with a concise account and limitations.${followupGuidance}`;
}

/** Includes links and empty directories; never follows links. */
export function snapshotNativeTree(root) {
  const result = {};
  function visit(relative) {
    for (const name of fs.readdirSync(path.join(root, relative)).sort()) {
      const file = path.posix.join(relative, name),
        absolute = path.join(root, file),
        stat = fs.lstatSync(absolute);
      if (stat.isSymbolicLink())
        result[file] = { type: "link", target: fs.readlinkSync(absolute) };
      else if (stat.isDirectory()) {
        result[file] = { type: "directory" };
        visit(file);
      } else {
        assert.ok(stat.isFile(), `unsupported tree entry ${file}`);
        result[file] = {
          type: "file",
          bytes: stat.size,
          digest: hash(fs.readFileSync(absolute)),
          mode: stat.mode & 0o777,
        };
      }
    }
  }
  visit("");
  return result;
}

export function inspectNativeScope(before, after, expectedFiles, task) {
  const changedPaths = changedFiles(before, after);
  const metadataChanges = changedPaths.filter((f) =>
    /^(?:\.idea|\.vscode)(?:\/|$)/u.test(f),
  );
  const expected = new Set(expectedFiles);
  const sourceChanges = changedPaths.filter(
    (f) => !metadataChanges.includes(f),
  );
  const unexpectedChanges = sourceChanges.filter(
    (f) =>
      !expected.has(f) &&
      !(
        after[f]?.type === "directory" &&
        !before[f] &&
        expectedFiles.some((e) => e.startsWith(f + "/"))
      ),
  );
  const safeCandidates = expectedFiles.every(
    (f) =>
      after[f]?.type === "file" &&
      (after[f].bytes > 0 || isEditionTwoRunbook(task)),
  );
  return {
    changedPaths,
    metadataChanges,
    unexpectedChanges,
    sourceScopePassed: unexpectedChanges.length === 0 && safeCandidates,
  };
}

function setNativeBrokerCapability(environment, providerProfile, capability) {
  environment[providerProfile.keyEnvironment] = capability;
  // A child connecting to the operator's broker has an explicit credential
  // for that endpoint. Only the broker receives the upstream account key.
  if (!providerProfile.policy.childBaseUrl) environment.CC_API_KEY = capability;
}

export function nativeEnvironment(
  root,
  profileHome,
  profile,
  expectedFiles,
  capability = "",
  provider = DIAGNOSTIC.provider,
) {
  const providerProfile = nativeProviderProfile(provider);
  const env = {
    PATH: process.env.PATH || "",
    HOME: profileHome,
    USERPROFILE: profileHome,
    CHAINLESSCHAIN_HOME: profile,
    APPDATA: path.join(root, "appdata"),
    LOCALAPPDATA: path.join(root, "localappdata"),
    // The storage guard recognizes an isolated profile only when it is below
    // the child's real os.tmpdir(). Keep all temporary files inside this
    // sample while including its sibling home/profile in that boundary.
    TMPDIR: root,
    TEMP: root,
    TMP: root,
    npm_config_userconfig: path.join(root, "npmrc"),
    npm_config_globalconfig: path.join(root, "global-npmrc"),
    npm_config_cache: path.join(root, "npm-cache"),
    npm_config_registry: "https://registry.npmjs.org",
    CC_UPDATE_NOTICE: "0",
    CC_MAX_RETRIES: "0",
    CLAUDE_CODE_MAX_RETRIES: "0",
    CC_TASK_WORKLOG: "0",
    CI: "true",
    NO_COLOR: "1",
    LANG: "C.UTF-8",
    CC_FORMAL_QUALITY_EVAL_HERMETIC: "1",
    CC_FORMAL_QUALITY_EVAL_PROVIDER:
      providerProfile.runtimeProvider ?? providerProfile.provider,
    CC_FORMAL_QUALITY_EVAL_ISOLATION_ROOT: root,
    CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES: JSON.stringify(expectedFiles),
    CC_VERIFY01_DELIVERY_RECEIPTS: "1",
  };
  setNativeBrokerCapability(env, providerProfile, capability);
  for (const name of [
    "SystemRoot",
    "ComSpec",
    "DISPLAY",
    "XAUTHORITY",
    "JAVA_HOME",
  ])
    if (process.env[name]) env[name] = process.env[name];
  if (process.platform === "win32") {
    env.CC_SECURE_FS_WINDOWS_ACL_TIMEOUT_MS = "60000";
    // Windows PowerShell's .NET KnownFolder lookup follows USERPROFILE,
    // not LOCALAPPDATA. Missing standard directories can make its cache path
    // relative to the task workspace even when LOCALAPPDATA is absolute.
    mkdir(path.join(profileHome, "AppData", "Local"));
    mkdir(path.join(profileHome, "AppData", "Roaming"));
    env.PSModuleAnalysisCachePath = path.resolve(
      root,
      "powershell-cache",
      "ModuleAnalysisCache",
    );
    mkdir(path.dirname(env.PSModuleAnalysisCachePath));
  }
  for (const name of ["APPDATA", "LOCALAPPDATA", "TMPDIR", "npm_config_cache"])
    mkdir(env[name]);
  for (const name of ["npm_config_userconfig", "npm_config_globalconfig"])
    fs.writeFileSync(env[name], "");
  return env;
}

export function nativeReviewFlags(reviewChanges = false) {
  assert.equal(typeof reviewChanges, "boolean");
  return reviewChanges ? ["--review-changes"] : [];
}

/** Read-only install probe. Run before starting the broker or dispatching a task. */
export async function nativeCliSelfCheck(run, cliPath, expectedVersion, cwd) {
  const version = await run(
    "cli-self-check-version",
    [cliPath, "--version"],
    cwd,
  );
  const help = await run("cli-self-check-help", [cliPath, "--help"], cwd);
  const checks = {
    version: version.ok && version.stdout.trim() === expectedVersion,
    help: help.ok && /Usage:/u.test(help.stdout),
  };
  return {
    passed: checks.version && checks.help,
    stage: "post-install-self-check",
    modelRequests: 0,
    checks,
    failureCode:
      checks.version && checks.help ? null : "cli-install-self-check-failed",
    commands: ["cli-self-check-version", "cli-self-check-help"],
  };
}

export function inspectNativeChangeReview(stream, requested = false) {
  nativeReviewFlags(requested);
  const { events } = parseAgentStream(stream);
  const reminders = events.filter(
    (event) =>
      event.type === "iteration_warning" &&
      event.message ===
        "Reviewing changed files against the task before finishing.",
  );
  return {
    requested,
    observed: reminders.length > 0,
    reminderCount: reminders.length,
    evidence: "model-stream.ndjson:iteration_warning",
    completed: null,
  };
}

export function nativeTaskCliArgs({
  cliPath,
  prompt,
  reviewChanges,
  provider,
  model,
  baseUrl,
  maxTurns,
  lkProfileId,
}) {
  return [
    cliPath,
    "agent",
    ...nativeReviewFlags(reviewChanges),
    ...lkAgentPlanningFlags(lkProfileId),
    "-p",
    prompt,
    "--provider",
    provider,
    "--model",
    model,
    "--base-url",
    baseUrl,
    "--permission-mode",
    "acceptEdits",
    "--output-format",
    "stream-json",
    "--max-turns",
    String(maxTurns),
    "--allowed-tools",
    FILE_TOOLS,
    "--ephemeral",
    "--no-project-memory",
    "--no-file-refs",
    "--no-slash-macros",
    "--no-mcp",
    "--no-ide",
    "--no-pdh",
    "--no-jetbrains",
  ];
}

export function nativeCliAdapterSource(
  cliPath,
  { reviewChanges = false, maxTurns = 20, lkProfileId } = {},
) {
  assertVerify01IdeTurns(maxTurns, lkProfileId);
  const flags = [
    ...nativeReviewFlags(reviewChanges),
    ...lkAgentPlanningFlags(lkProfileId),
    "--allowed-tools",
    FILE_TOOLS,
    "--no-ide",
    "--no-mcp",
    "--no-pdh",
    "--no-jetbrains",
    "--no-project-memory",
    "--no-file-refs",
    "--no-slash-macros",
    ...(maxTurns === 20 ? [] : ["--max-turns", String(maxTurns)]),
  ];
  return `const {spawn}=require('node:child_process');const a=process.argv.slice(2);if(a[0]==='agent')a.push(...${JSON.stringify(flags)});const c=spawn(${JSON.stringify(process.execPath)},[${JSON.stringify(cliPath)},...a],{stdio:'inherit',env:{...process.env,CC_TASK_WORKLOG:'0'}});c.on('error',e=>{console.error(e.message);process.exitCode=1});c.on('exit',code=>{process.exitCode=code??1});`;
}

export async function runVSCodeNativeTask({
  sample,
  prompt,
  workspace,
  profileHome,
  cliPath,
  outputDir,
  deadline,
  environment,
  pluginArchive,
  pluginDigest,
  versions,
  reviewChanges = false,
  provider = DIAGNOSTIC.provider,
  model = DIAGNOSTIC.model,
  lkProfileId,
  maxTurns = 20,
}) {
  const root = path.dirname(profileHome),
    captureDir = path.join(root, "capture"),
    userDataDir = path.join(root, "vscode-user"),
    extensionsDir = path.join(root, "vscode-extensions");
  [captureDir, userDataDir, extensionsDir].forEach(mkdir);
  const adapter = path.join(root, "cli-adapter.cjs"),
    launcher = path.join(
      root,
      process.platform === "win32" ? "cli.cmd" : "cli",
    );
  fs.writeFileSync(
    adapter,
    nativeCliAdapterSource(cliPath, { reviewChanges, maxTurns, lkProfileId }),
  );
  const quote = (value) => `'${value.replaceAll("'", "'\\''")}'`;
  fs.writeFileSync(
    launcher,
    process.platform === "win32"
      ? `@echo off\r\n"${process.execPath}" "${adapter}" %*\r\n`
      : `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(adapter)} "$@"\n`,
    { mode: 0o700 },
  );
  mkdir(path.join(userDataDir, "User"));
  fs.writeFileSync(
    path.join(userDataDir, "User/settings.json"),
    JSON.stringify({
      "chainlesschain.ide.enabled": true,
      "chainlesschain.cli.managed.enabled": false,
      "chainlesschain.cli.path": launcher,
      "chainlesschain.chat.maxTurns": maxTurns,
      "extensions.autoCheckUpdates": false,
      "extensions.autoUpdate": false,
      "telemetry.telemetryLevel": "off",
      "update.mode": "none",
    }),
  );
  const config = {
    sampleId: sample.id,
    prompt,
    workspace,
    captureDir,
    profileHome,
    userDataDir,
    extensionsDir,
    provider,
    model,
    permissionMode: "acceptEdits",
    hostVersion: versions.vscodeHost,
    extensionVersion: versions.vscode,
    deadline,
    ...(maxTurns === 20 ? {} : { modelTurns: maxTurns }),
  };
  const configFile = path.join(root, "host-config.json");
  fs.writeFileSync(configFile, JSON.stringify(config));
  fs.copyFileSync(configFile, path.join(outputDir, "host-config.json"));
  const result = await runCaptured(
    process.execPath,
    [
      path.join(
        repository,
        "packages/vscode-extension/test/extension-host/verify01-run.cjs",
      ),
      "--config",
      configFile,
      "--config-digest",
      hash(fs.readFileSync(configFile)),
      "--vsix",
      pluginArchive,
      "--vsix-digest",
      pluginDigest,
      "--confirm-live",
    ],
    {
      cwd: repository,
      env: environment,
      deadline,
      secret:
        environment.CC_API_KEY ||
        environment.OPENAI_API_KEY ||
        environment.VOLCENGINE_API_KEY,
      outputPrefix: path.join(outputDir, "commands/host-ui"),
    },
  );
  let ok = result.ok;
  try {
    const initial = json(path.join(captureDir, "vscode-initial.json")),
      restart = json(path.join(captureDir, "vscode-restart.json")),
      terminal = json(path.join(captureDir, "terminal.json"));
    ok &&=
      initial.recoveryRequired === true &&
      !!restart.completedAt &&
      !!restart.restored &&
      terminal.event.subtype === "success" &&
      terminal.event.is_error === false;
  } catch {
    ok = false;
  }
  return {
    ok,
    captureDir,
    failure: ok
      ? null
      : ["initial", "restart"]
          .map((phase) => path.join(captureDir, `driver-${phase}.failure.json`))
          .filter((file) => fs.existsSync(file))
          .map((file) => json(file).error.message)
          .join("; ") || "VSCode initial/UI/restart validation failed",
  };
}

export function protocolStream(captureDir, { allowMissing = false } = {}) {
  if (allowMissing && (!captureDir || !fs.existsSync(captureDir))) return "";
  const protocol = path.join(captureDir, "protocol.json");
  if (fs.existsSync(protocol))
    return (
      json(protocol)
        .filter((row) => row.direction === "output")
        .map((row) => JSON.stringify(row.event))
        .join("\n") + "\n"
    );
  const files = fs
    .readdirSync(captureDir)
    .filter(
      (f) =>
        (f.endsWith(".ndjson") ||
          (f.startsWith("protocol-") && f.endsWith(".jsonl"))) &&
        f !== "ui.ndjson" &&
        f !== "cdp-discovery.ndjson",
    );
  if (allowMissing && files.length === 0) return "";
  assert.equal(files.length, 1, "exactly one raw protocol generation required");
  return (
    fs
      .readFileSync(path.join(captureDir, files[0]), "utf8")
      .split(/\r?\n/u)
      .filter(Boolean)
      .map(JSON.parse)
      .filter((row) => row.direction === "output")
      .map((row) => JSON.stringify(row.event))
      .join("\n") + "\n"
  );
}

/** Windows filesystem identity ignores spelling case. Raw stream is archived
 * unchanged; this copy is used only by the shared trace scope validator. */
export function inspectionStream(
  stream,
  workspace,
  platform = process.platform,
) {
  if (platform !== "win32") return { stream, workspace };
  const lowered =
    stream
      .split(/\r?\n/u)
      .filter(Boolean)
      .map((line) => {
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          return line; // Keep noise in the terminal verifier's input.
        }
        if (!event || typeof event !== "object" || Array.isArray(event))
          return line;
        if (event.type === "tool_use" && event.args) {
          for (const field of ["path", "directory"])
            if (typeof event.args[field] === "string")
              event.args[field] = event.args[field].toLowerCase();
        }
        return JSON.stringify(event);
      })
      .join("\n") + "\n";
  return { stream: lowered, workspace: workspace.toLowerCase() };
}

export function nativeFetchDiagnosticLaunch(name, args, env, diagnostics) {
  if (name !== "model" || !diagnostics) return { args, env };
  return {
    args: ["--require", diagnostics.preloadPath, ...args],
    env: {
      ...env,
      CC_VERIFY01_FETCH_DIAGNOSTICS_FILE: diagnostics.logPath,
      CC_VERIFY01_FETCH_BROKER_ORIGIN: new URL(diagnostics.brokerBaseUrl)
        .origin,
    },
  };
}

export async function runNativeCampaign(options) {
  requireUnscopedModelTransport();
  const {
    entry,
    outputDir,
    sourceSha,
    confirmLive,
    sampleIds,
    substituteMacos = false,
    versionsFile,
    projectRevisionFile,
    fetchDiagnostics = false,
    reviewChanges = false,
    repairInput,
    repairSourceSha,
    repairCheckerSha,
    repairFromMacos = false,
    repairRound = 1,
    provider = DIAGNOSTIC.provider,
  } = options;
  let providerProfile = nativeProviderProfile(provider);
  const key = options.key ?? process.env[providerProfile.keyEnvironment];
  assert.equal(typeof fetchDiagnostics, "boolean");
  nativeReviewFlags(reviewChanges);
  assert.ok(
    !fetchDiagnostics || entry === "cli",
    "fetch diagnostics require CLI entry",
  );
  const {
    versions,
    packageSetDigest,
    bytes: packageSetBytes,
  } = loadNativePackageSet(versionsFile);
  const packageManifest = packageSetBytes
    ? JSON.parse(packageSetBytes.toString("utf8"))
    : null;
  const budgets = nativeExecutionBudgets(packageManifest, provider);
  const verifiedRepairPolicy =
    packageManifest?.lkFollowup?.promptPolicy === LK_VERIFIED_REPAIR_POLICY;
  const maxCandidateCorrections =
    packageManifest?.lkFollowup?.maxCandidateCorrections ?? 1;
  assert.ok(
    repairRound === 1 ||
      ([2, 3].includes(repairRound) &&
        repairInput &&
        repairRound <= maxCandidateCorrections),
    "correction round outside the selected profile",
  );
  if (repairInput)
    assert.ok(
      verifiedRepairPolicy && sampleIds?.length === 1,
      "one v12 sample required for a verified correction",
    );
  if (repairFromMacos)
    assert.ok(
      repairInput &&
        repairSourceSha &&
        substituteMacos &&
        provider === "lk" &&
        sampleIds?.length === 1,
      "cross-host correction requires an exact independently checked macOS delivery and a single authorized LK substitute",
    );
  if (repairSourceSha !== undefined) {
    assert.ok(repairInput, "repair source requires a tested draft");
    assert.match(repairSourceSha, /^[a-f0-9]{40}$/u);
  }
  if (repairCheckerSha !== undefined) {
    assert.ok(
      repairInput &&
        repairSourceSha &&
        (repairRound === 1 ||
          (provider === "lk" &&
            !substituteMacos &&
            projectRevisionFile &&
            packageManifest?.nativeDeliveryRecovery ===
              NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY)),
      "separate checker source requires an exact first-pass or LK v8 correction delivery",
    );
    assert.match(repairCheckerSha, /^[a-f0-9]{40}$/u);
  }
  const recoveryBinding = nativeSampleRecoveryBinding(
    packageManifest,
    provider,
  );
  const recoveryEnabled = usesNativeDeliveryRecovery(packageManifest, entry);
  providerProfile = nativeProviderProfile(provider, { budgets });
  const runtimeProvider =
    providerProfile.runtimeProvider ?? providerProfile.provider;
  const candidatePackages = readPrereleasePackages(
    packageManifest,
    process.env.CC_VERIFY01_PRERELEASE_DIRECTORY,
  );
  const publicPlanningContext = candidatePackages
    ? {}
    : nativePublicPlanningContext(packageManifest);
  const packageBinding = {
    ...(packageSetDigest ? { packageSetDigest } : {}),
    ...(candidatePackages ? { prepublication: candidatePackages.binding } : {}),
  };
  assert.equal(confirmLive, true);
  if (projectRevisionFile)
    assert.match(
      projectRevisionFile,
      /^docs\/research\/cli\/(?:verify01-openai-137|verify01-project-revisions)\/[A-Za-z0-9._-]+\.json$/u,
    );
  assert.ok(key?.trim());
  assert.match(sourceSha || "", /^[a-f0-9]{40}$/u);
  const git = (args, options) =>
    execFileSync("git", args, {
      cwd: repository,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
      ...options,
    });
  assert.equal(
    git(["rev-parse", "HEAD"]).trim(),
    sourceSha,
    "execution commit must equal checkout HEAD",
  );
  const executionSourceBindings = [];
  const bindingFiles = [
    "packages/cli/scripts/verify01-native-task-campaign.mjs",
    "packages/cli/scripts/verify01-volcengine-task-diagnostic.mjs",
    "packages/cli/scripts/verify01-volcengine-diagnostic-broker.mjs",
    "packages/cli/scripts/verify01-native-provider-profile.mjs",
    "packages/cli/scripts/verify01-native-execution-budgets.mjs",
    "packages/cli/scripts/verify01-lk-followup.mjs",
    "packages/cli/scripts/verify01-volcengine-historical-retry.mjs",
    "packages/cli/scripts/verify01-volcengine-public140-full.mjs",
    "packages/cli/scripts/verify01-volcengine-public147-full.mjs",
    "packages/cli/scripts/verify01-volcengine-public140-generation-recovery.mjs",
    "packages/cli/scripts/verify01-openai-diagnostic-broker.mjs",
    "packages/cli/scripts/verify01-openai-transport-preload.mjs",
    "packages/cli/scripts/verify01-review-specs.mjs",
    "packages/cli/scripts/verify01-project-revision.mjs",
    "packages/cli/scripts/verify01-prerelease-package-set.mjs",
    "packages/cli/src/lib/eval/stream-terminal.js",
    "packages/cli/src/lib/native-delivery-recovery.js",
    "packages/cli/src/lib/native-request-budget.js",
    "packages/cli/src/lib/workspace-delivery-receipt.js",
    "packages/cli/scripts/verify01-first-run-cli-diagnostic.mjs",
    `${planRoot}/plan.json`,
    `${planRoot}/tasks.json`,
    `${planRoot}/comparison-bindings.json`,
    `${planRoot}/plan.sha256`,
  ];
  if (provider === "lk")
    bindingFiles.push(
      "packages/cli/scripts/verify01-lk-diagnostic-broker.mjs",
      "packages/cli/src/lib/llm-channel-presets.js",
    );
  if (usesCandidateExecutionPreflight(packageManifest?.nativeDeliveryRecovery))
    bindingFiles.push(
      "packages/cli/scripts/verify01-native-candidate-preflight.mjs",
      "packages/cli/scripts/verify01-review-runtime.mjs",
      "packages/cli/src/lib/native-candidate-execution-preflight.js",
    );
  if (verifiedRepairPolicy)
    bindingFiles.push(
      "packages/cli/scripts/verify01-native-verified-repair.mjs",
      "packages/cli/scripts/verify01-native-candidate-artifact.mjs",
    );
  if (projectRevisionFile) bindingFiles.push(projectRevisionFile);
  const fetchPreloadSource =
    "packages/cli/scripts/verify01-fetch-diagnostics-preload.cjs";
  if (fetchDiagnostics) bindingFiles.push(fetchPreloadSource);
  if (entry === "vscode")
    bindingFiles.push(
      "packages/vscode-extension/test/extension-host/verify01-run.cjs",
      "packages/vscode-extension/test/extension-host/driver/verify01.cjs",
      "packages/vscode-extension/test/extension-host/driver/verify01-composer.cjs",
      "packages/vscode-extension/test/extension-host/driver/noop.cjs",
      "packages/vscode-extension/test/extension-host/driver/failure-receipt.cjs",
      "packages/vscode-extension/test/extension-host/cdp-journey.cjs",
      "packages/vscode-extension/test/extension-host/run.cjs",
    );
  if (entry === "jetbrains")
    bindingFiles.push(
      "packages/cli/scripts/verify01-native-plugin-artifact.mjs",
      "packages/jetbrains-plugin/scripts/verify01-native-task-adapter.mjs",
      "scripts/lib/verify01-gradle-bootstrap.mjs",
      "packages/jetbrains-plugin/build.gradle.kts",
      "packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/IdeUiSmokeTest.java",
      "packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/UiFailureDiagnostics.java",
      "packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/ConversationRecoveryJourney.java",
      "packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/Verify01HostJourney.java",
    );
  for (const file of bindingFiles) {
    const bytes = fs.readFileSync(path.join(repository, file));
    const committed = execFileSync("git", ["show", `${sourceSha}:${file}`], {
      cwd: repository,
      maxBuffer: 32 * 1024 * 1024,
    });
    assert.equal(
      hash(bytes),
      hash(committed),
      `execution file differs from commit: ${file}`,
    );
    executionSourceBindings.push({ file, digest: hash(bytes) });
  }
  const output = path.resolve(outputDir);
  assert.ok(!fs.existsSync(output), "new output directory required");
  mkdir(output);
  if (candidatePackages) {
    for (const file of ["bundle.json", "provenance.json"])
      fs.copyFileSync(
        path.join(process.env.CC_VERIFY01_PRERELEASE_DIRECTORY, file),
        path.join(output, `prerelease-${file}`),
        fs.constants.COPYFILE_EXCL,
      );
  }
  let fetchPreload;
  if (fetchDiagnostics) {
    const bytes = fs.readFileSync(path.join(repository, fetchPreloadSource));
    fetchPreload = {
      path: "operator-fetch-diagnostics.cjs",
      digest: hash(bytes),
      bytes: bytes.length,
    };
    fs.writeFileSync(path.join(output, fetchPreload.path), bytes, {
      flag: "wx",
    });
  }
  if (packageSetBytes)
    fs.writeFileSync(path.join(output, "package-set.json"), packageSetBytes, {
      flag: "wx",
    });
  const basePlan = json(path.join(repository, planRoot, "plan.json")),
    baseCatalog = json(path.join(repository, planRoot, "tasks.json"));
  assert.equal(basePlan.commitSha, DIAGNOSTIC.projectCommit);
  assert.equal(baseCatalog.projectCommit, DIAGNOSTIC.projectCommit);
  assert.equal(
    fs
      .readFileSync(path.join(repository, planRoot, "plan.sha256"), "utf8")
      .trim(),
    DIAGNOSTIC.planDigest,
  );
  const { plan, catalog, projectCommit, planDigest, revisionBinding } =
    loadNativeProjectRevision({
      revisionFile: projectRevisionFile,
      plan: basePlan,
      catalog: baseCatalog,
      bindings: json(
        path.join(repository, planRoot, "comparison-bindings.json"),
      ),
      baseProjectCommit: DIAGNOSTIC.projectCommit,
      basePlanDigest: DIAGNOSTIC.planDigest,
    });
  validateNativeProjectSelection(revisionBinding, sampleIds);
  assertNativeRevisionProvider(revisionBinding, provider);
  assertNativeTaskEditionPair(packageManifest, revisionBinding);
  if (
    packageManifest?.volcengineBudgetRetry ||
    packageManifest?.volcengineFullRound ||
    packageManifest?.volcengineGenerationRecovery
  ) {
    assert.equal(
      reviewChanges,
      true,
      "Expanded-budget retry must retain change review",
    );
    const retry = loadVolcengineBudgetRetry(packageManifest, {
      repositoryRoot: repository,
      plan: basePlan,
    });
    assert.ok(
      sampleIds?.length === 1 && retry.selectedSampleIds.includes(sampleIds[0]),
      "Budget retries require one explicitly selected budget-limited sample",
    );
  }
  const runtimeRepair = runtimeRepairBinding(packageManifest, {
    provider,
    projectCommit,
    revisionBinding,
  });
  assertNativePrereleaseProject(candidatePackages?.binding, {
    provider,
    projectCommit,
    planDigest,
    revisionBinding,
    runtimeRepair,
    sampleIds,
  });
  const revisionMetadata = revisionBinding
    ? { projectRevision: revisionBinding }
    : {};
  const samplePlatform = nativeSamplePlatform(process.platform, {
    substituteMacos,
    sampleIds,
    provider,
  });
  if (substituteMacos)
    assertNativeMacosSubstitutePackageSet(
      candidatePackages?.binding,
      packageManifest,
      { projectCommit, planDigest },
    );
  const samples = selectNativeSamples(plan, samplePlatform, entry, sampleIds);
  const scratch = fs.realpathSync.native(
    fs.mkdtempSync(
      path.join(
        process.platform === "darwin" ? "/tmp" : os.tmpdir(),
        "cc-native-",
      ),
    ),
  );
  const install = path.join(scratch, "install");
  mkdir(install);
  const archive = path.join(scratch, "frozen.tar");
  git(
    [
      "archive",
      "--format=tar",
      "--output",
      archive,
      projectCommit,
      ...nativeProjectArchivePaths(revisionBinding),
    ],
    { timeout: NATIVE_ARCHIVE_PREPARATION_TIMEOUT_MS },
  );
  const summary = {
    schema: "chainlesschain.verify01-native-task-campaign/v1",
    executionSourceCommit: sourceSha,
    projectCommit,
    planDigest,
    ...revisionMetadata,
    ...(runtimeRepair ? { runtimeRepair } : {}),
    ...(packageManifest?.volcengineBudgetRetry ||
    packageManifest?.volcengineFullRound ||
    packageManifest?.volcengineGenerationRecovery ||
    packageManifest?.lkFollowup
      ? { executionBudgets: budgets }
      : {}),
    frozenArchiveDigest: hash(fs.readFileSync(archive)),
    versions,
    modelTransport: {
      provider: providerProfile.provider,
      ...(providerProfile.runtimeProvider ? { runtimeProvider } : {}),
      model: providerProfile.model,
      endpoint: providerProfile.policy.endpoint,
      policyDigest: hash(JSON.stringify(providerProfile.policy)),
      defaultThinkingPreserved: providerProfile.defaultThinkingPreserved,
      formalSample: false,
    },
    ...packageBinding,
    ...(fetchDiagnostics
      ? { fetchDiagnostics: { enabled: true, preload: fetchPreload } }
      : {}),
    actualPlatform: process.platform,
    actualArch: process.arch,
    actualEntry: entry,
    changeReview: { requested: reviewChanges, observed: null },
    startedAt: stamp(),
    samples: [],
    selectionScope:
      sampleIds === undefined ? "full-native-group" : "operator-subset",
    ...(substituteMacos ? { plannedPlatform: samplePlatform } : {}),
    selectedSampleIds: samples.map((sample) => sample.id),
    generationPassed: false,
    acceptancePending: true,
    formalSample: false,
    limitations: [
      "Native generation; independent Linux acceptance pending",
      `${providerProfile.defaultThinkingPreserved ? "Default model thinking preserved" : "Broker thinking disabled"}, six file tools only, ${budgets.modelTurns === 0 ? "no model-turn cap" : `${budgets.modelTurns} model turns`}, ${budgets.physicalRequests} requests, 180 second request timeout, ${budgets.outputTokens === 393216 ? "model maximum 393216 output tokens (8192 test cap removed)" : `${budgets.outputTokens} output tokens`}, 16 MiB response transport limit`,
      "IDE context bridges and optional task worklog disabled; real UI and restart retained",
      repairInput
        ? "Correction using the immediately preceding verified draft and isolated checker feedback"
        : "No prior candidates or repair seeds supplied",
    ],
  };
  Object.assign(summary, {
    cohortKind: runtimeRepair
      ? "volcengine-runtime-repair-frozen-project"
      : revisionBinding
        ? "repaired-source-followup"
        : (providerProfile.cohortKind ??
          (providerProfile.provider === "openai"
            ? "new-openai-provider-diagnostic"
            : "volcengine-native-diagnostic")),
    ...(repairInput ? { verifiedRepair: true } : {}),
    ...(repairRound > 1 ? { repairRound } : {}),
    executionIdentityDigest: hash(
      JSON.stringify({
        sourceSha,
        taskPlanDigest: planDigest,
        ...(repairInput ? { verifiedRepair: true } : {}),
        ...(repairRound > 1 ? { repairRound } : {}),
        versions,
        packageSetDigest: packageSetDigest || null,
        modelTransport: summary.modelTransport,
      }),
    ),
    group: `${process.platform}-${entry}`,
    entry,
    platform: process.platform,
    executionSourceBindings,
  });
  const secrets = [key];
  const redactAll = (value) =>
    secrets.reduce(
      (text, secret) => text.replaceAll(secret, "[REDACTED]"),
      String(value),
    );
  let cliPath, publicCliPath, pluginArchive, pluginDigest;
  let openAiPreloadPath;
  if (providerProfile.provider === "openai") {
    openAiPreloadPath = path.join(output, "operator-openai-transport.mjs");
    fs.copyFileSync(
      path.join(
        repository,
        "packages/cli/scripts/verify01-openai-transport-preload.mjs",
      ),
      openAiPreloadPath,
      fs.constants.COPYFILE_EXCL,
    );
  }
  const save = (file, value) => {
    mkdir(path.dirname(path.join(output, file)));
    fs.writeFileSync(
      path.join(output, file),
      redactAll(
        typeof value === "string"
          ? value
          : JSON.stringify(value, null, 2) + "\n",
      ),
    );
  };
  const publicFetch = async (url) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    assert.equal(
      response.status,
      200,
      `public download failed: ${response.status}`,
    );
    return response;
  };
  const hostGuard = createNativeHostGuard();
  const reviewSpecs = reviewSpecsForTaskEdition(
    revisionBinding?.taskEdition,
    revisionBinding?.taskErrata,
  );
  for (const sample of samples) {
    const task = catalog.tasks.find((t) => t.id === sample.taskId);
    assert.ok(task);
    const taskSpec = reviewSpecs.find((spec) => spec.taskId === task.id);
    assert.ok(taskSpec, `missing independent specification for ${task.id}`);
    const runId = randomUUID(),
      root = path.join(scratch, runId),
      workspace = path.join(root, "workspace"),
      profileHome = path.join(root, "home"),
      profile = path.join(profileHome, ".chainlesschain"),
      sampleOutput = path.join(output, sample.id);
    [workspace, profile].forEach(mkdir);
    mkdir(sampleOutput);
    const deadline =
      Date.now() +
      (sample.kind === "first-run"
        ? budgets.firstRunDeadlineMs
        : budgets.ordinaryDeadlineMs);
    const row = {
      schema: "chainlesschain.verify01-native-task-sample/v1",
      sampleId: sample.id,
      taskId: task.id,
      kind: sample.kind,
      runId,
      stratum: sample.stratum,
      declaredActualEntry: { platform: process.platform, entry },
      actualPlatform: process.platform,
      actualEntry: entry,
      changeReview: {
        requested: reviewChanges,
        observed: null,
        completed: null,
      },
      executionSourceCommit: sourceSha,
      projectCommit,
      planDigest,
      ...revisionMetadata,
      versions,
      ...packageBinding,
      ...recoveryBinding,
      ...(fetchDiagnostics
        ? {
            fetchDiagnostics: {
              enabled: true,
              preload: fetchPreload,
              logPath: `${sample.id}/commands/fetch-diagnostics.jsonl`,
            },
          }
        : {}),
      expectedFiles: task.expectedFiles,
      startedAt: stamp(),
      deadline: new Date(deadline).toISOString(),
      candidates: [],
      sourceScopePassed: false,
      metadataChanges: [],
      unexpectedChanges: [],
      generationPassed: false,
      passed: false,
      acceptancePending: true,
      formalSample: false,
    };
    summary.samples.push(row);
    let broker,
      candidatePreflight,
      before,
      capability = "";
    const redact = (value) =>
      String(value)
        .replaceAll(key, "[REDACTED]")
        .replaceAll(capability || "__NO_CAPABILITY__", "[BROKER_CAPABILITY]");
    const environment = nativeEnvironment(
      root,
      profileHome,
      profile,
      task.expectedFiles,
      "",
      providerProfile.provider,
    );
    const run = (name, args, cwd = workspace, env = environment) => {
      const launch = nativeFetchDiagnosticLaunch(
        name,
        args,
        env,
        fetchDiagnostics
          ? {
              preloadPath: path.join(output, fetchPreload.path),
              logPath: path.join(output, row.fetchDiagnostics.logPath),
              brokerBaseUrl: broker?.baseUrl,
            }
          : undefined,
      );
      return runCaptured(process.execPath, launch.args, {
        cwd,
        env: launch.env,
        deadline,
        secret: capability || key,
        outputPrefix: path.join(sampleOutput, "commands", name),
      });
    };
    try {
      if (hostGuard.failure) {
        row.executionSkipped = true;
        row.skipReason = "HOST_CLEANUP_UNCONFIRMED";
      }
      hostGuard.assertReady();
      extractNativeArchive(archive, workspace, deadline);
      for (const file of task.expectedFiles) {
        assert.ok(!path.isAbsolute(file) && !file.split("/").includes(".."));
        mkdir(path.dirname(path.join(workspace, file)));
        assert.ok(
          !fs.existsSync(path.join(workspace, file)),
          "frozen archive already contains deliverable",
        );
        fs.writeFileSync(
          path.join(workspace, file),
          file.endsWith(".md")
            ? "<!-- Non-answer placeholder. -->\n"
            : "// Non-answer placeholder.\n",
        );
      }
      before = snapshotNativeTree(workspace);
      save(`${sample.id}/tree-before.json`, before);
      if (repairInput) {
        const { testedDraft } =
          await import("./verify01-native-verified-repair.mjs");
        const draft = testedDraft({
          deliveryDir: path.join(repairInput, "delivery"),
          acceptanceDir: path.join(repairInput, "acceptance"),
          repairRound,
          source: repairSourceSha ?? sourceSha,
          checkerSource: repairCheckerSha,
          projectCommit,
          planDigest,
          packageSetDigest,
          group: summary.group,
          plannedPlatform: summary.plannedPlatform,
          repairFromMacos,
          sample,
          task,
          failureFeedbackPolicy:
            packageManifest?.lkFollowup?.failureFeedbackPolicy,
        });
        for (const { file, bytes } of draft.files)
          fs.writeFileSync(path.join(workspace, file), bytes);
        row.verifiedRepair = draft.evidence;
        if (repairSourceSha) row.verifiedRepair.sourceCommit = repairSourceSha;
        if (repairCheckerSha)
          row.verifiedRepair.checkerSourceCommit = repairCheckerSha;
      }
      if (!cliPath) {
        const start = stamp();
        fs.writeFileSync(
          path.join(install, "package.json"),
          '{"private":true}\n',
        );
        const installed = await run(
          "npm-install",
          [
            npmEntrypoint(),
            "install",
            candidatePackages?.files.cli || `chainlesschain@${versions.cli}`,
            "--omit=dev",
            "--no-audit",
            "--no-fund",
            "--registry=https://registry.npmjs.org",
          ],
          install,
        );
        if (!installed.ok) {
          row.host = nativeInstallFailure(installed.stderr);
          throw new Error(row.host.failureCode);
        }
        const lock = json(path.join(install, "package-lock.json")),
          locked = lock.packages["node_modules/chainlesschain"];
        assert.equal(locked.version, versions.cli);
        let candidateInstallation;
        if (candidatePackages)
          candidateInstallation = verifyPrereleaseCliInstallation(
            candidatePackages.binding,
            lock,
            path.join(install, "node_modules/chainlesschain"),
          );
        else
          assert.ok(
            !locked.link &&
              locked.integrity &&
              locked.resolved.startsWith("https://registry.npmjs.org/"),
          );
        save("package-lock.json", lock);
        const installedCli = path.join(
          install,
          "node_modules/chainlesschain/bin/chainlesschain.js",
        );
        const identity = await run(
          "cli-identity",
          [installedCli, "--version"],
          install,
        );
        assert.ok(
          identity.ok && identity.stdout.includes(versions.cli),
          "installed CLI identity mismatch",
        );
        if (entry !== "cli") {
          let url, metadata, artifactBytes;
          const artifact =
            !candidatePackages && entry === "jetbrains"
              ? readNativePluginArtifact(
                  packageSetBytes
                    ? JSON.parse(packageSetBytes.toString("utf8"))
                    : null,
                  process.env.CC_VERIFY01_JETBRAINS_ARCHIVE,
                )
              : null;
          if (candidatePackages) {
            metadata = candidatePackages.binding;
            artifactBytes = fs.readFileSync(candidatePackages.files[entry]);
            url = `https://github.com/${metadata.repository}/actions/runs/${metadata.runId}/artifacts/${metadata.artifactId}`;
          } else if (artifact) {
            metadata = artifact.binding;
            artifactBytes = artifact.bytes;
            url = `https://github.com/${metadata.repository}/actions/runs/${metadata.runId}/artifacts/${metadata.artifactId}`;
          } else if (entry === "vscode") {
            metadata = await (
              await publicFetch(
                `https://open-vsx.org/api/chainlesschain/chainlesschain-ide/${versions.vscode}`,
              )
            ).json();
            assert.equal(metadata.version, versions.vscode);
            assert.equal(metadata.namespace, "chainlesschain");
            assert.equal(metadata.name, "chainlesschain-ide");
            url = metadata.files.download;
          } else {
            const updates = await (
              await publicFetch(
                "https://plugins.jetbrains.com/api/plugins/32208/updates?size=100",
              )
            ).json();
            metadata = updates.find((r) => r.version === versions.jetbrains);
            assert.ok(metadata?.file);
            url = `https://plugins.jetbrains.com/files/${metadata.file}`;
          }
          assert.equal(new URL(url).protocol, "https:");
          const bytes =
            artifactBytes ||
            Buffer.from(await (await publicFetch(url)).arrayBuffer());
          assert.ok(bytes.length > 100000 && bytes.length < 128 * 1024 * 1024);
          pluginArchive = path.join(
            scratch,
            entry === "vscode" ? "public.vsix" : "public.zip",
          );
          fs.writeFileSync(pluginArchive, bytes);
          pluginDigest = hash(bytes);
          save("public-extension.json", {
            distribution: candidatePackages
              ? "prerelease-actions-artifact"
              : artifact
                ? "github-actions-artifact"
                : "public-marketplace",
            marketplaceApprovalClaimed:
              candidatePackages || artifact ? false : undefined,
            metadata,
            url,
            digest: pluginDigest,
            bytes: bytes.length,
          });
        }
        cliPath = installedCli;
        publicCliPath = installedCli;
        summary.install = {
          passed: true,
          startedAt: start,
          finishedAt: stamp(),
          lifecycleScriptsEnabled: true,
          sampleId: sample.id,
          locked,
          ...(candidateInstallation ? { candidateInstallation } : {}),
        };
        row.install = summary.install;
      } else
        row.install = {
          reusedHostInstallation: true,
          independentProfile: true,
          evidence: "package-lock.json",
        };
      if (candidatePackages) {
        row.install = verifyNativePrereleaseInstall(
          candidatePackages.binding,
          install,
          row.install,
        );
        if (!row.install.reusedHostInstallation) summary.install = row.install;
      }
      if (entry === "cli" && sample.kind === "first-run") {
        row.selfCheck = await nativeCliSelfCheck(
          run,
          cliPath,
          versions.cli,
          install,
        );
        assert.ok(row.selfCheck.passed, row.selfCheck.failureCode);
      }
      if (row.recoveryPolicy !== undefined) {
        if (recoveryEnabled) {
          // Check the selected runtime before admitting model requests.
          const runtimePolicyFile = path.resolve(
            cliPath,
            "../../src/lib/native-delivery-recovery.js",
          );
          assert.ok(
            fs.existsSync(runtimePolicyFile),
            "selected CLI lacks native delivery recovery; use a verified updated CLI package",
          );
          const requiresRuntimeContinuation =
            row.recoveryPolicy !== NATIVE_DELIVERY_RECOVERY_POLICY &&
            canContinueNativeDelivery(row.recoveryPolicy, entry);
          if (entry === "vscode" || requiresRuntimeContinuation) {
            const runtime = await import(pathToFileURL(runtimePolicyFile).href);
            assert.ok(
              runtime.NATIVE_DELIVERY_RECOVERY_ENTRIES?.includes(entry),
              "selected CLI lacks the requested entry's delivery checkpoint",
            );
            if (requiresRuntimeContinuation) {
              assert.ok(
                runtime.canContinueNativeDelivery?.(row.recoveryPolicy, entry),
                "selected CLI lacks the requested entry's first-pass delivery recovery",
              );
            }
            if (usesCandidateStaticPreflight(row.recoveryPolicy))
              assert.ok(
                [
                  runtime.NATIVE_DELIVERY_STATIC_PREFLIGHT_POLICY,
                  runtime.NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY,
                  runtime.NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY,
                  runtime.NATIVE_DELIVERY_SAVED_TEST_PREFLIGHT_POLICY,
                  runtime.NATIVE_DELIVERY_FINAL_DRAFT_PREFLIGHT_POLICY,
                  runtime.NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY,
                ].includes(row.recoveryPolicy),
                "selected CLI lacks the requested candidate preflight",
              );
          }
          environment.CC_VERIFY01_RECOVERY_POLICY = row.recoveryPolicy;
          if (verifiedRepairPolicy)
            environment.CC_VERIFY01_CHECK_SAVED_DRAFT = "1";
          environment.CC_VERIFY01_RECOVERY_ENTRY = entry;
          if (usesCandidateExecutionPreflight(row.recoveryPolicy)) {
            const { startNativeCandidatePreflight } =
              await import("./verify01-native-candidate-preflight.mjs");
            row.candidatePreflight = {
              status: "unavailable",
              reason: "setup-failed",
              deliveryStatus: "unchecked",
            };
            const preflight = startNativeCandidatePreflight({
              scratch,
              workspace,
              files: task.expectedFiles,
              taskId: task.id,
              taskEdition: task.taskEdition,
              taskErrata: revisionBinding?.taskErrata,
              imageId: process.env.CC_VERIFY01_PREFLIGHT_IMAGE_ID,
              deadline,
              checkBehavior: usesLkBehaviorPreflight(
                packageManifest.lkFollowup?.promptPolicy,
              ),
              checkFinalDraft:
                verifiedRepairPolicy && maxCandidateCorrections > 1,
              extract: (target) =>
                extractNativeArchive(archive, target, deadline),
            });
            if (preflight.unchecked) {
              row.candidatePreflight = preflight.unchecked;
            } else {
              candidatePreflight = preflight;
              environment[CANDIDATE_PREFLIGHT_ENV] = candidatePreflight.mailbox;
            }
          }
        }
      }
      broker = await providerProfile.createBroker({
        outputDir: path.join(sampleOutput, "broker"),
        key,
        allowedTaskIds: [sample.id],
        maximumRequestsPerTask: budgets.physicalRequests,
        executionBudgets: budgets,
        requestTimeoutMs: 180000,
        maximumResponseBytes: 16 * 1024 * 1024,
        allowTextOnlyRequests: true,
        budgetCheckpoint: recoveryEnabled,
        ...(row.recoveryPolicy === NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY
          ? { requestBudgetDirectory: root }
          : {}),
        stagedBudgetCheckpoint:
          provider === "lk" &&
          (row.recoveryPolicy === NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY ||
            [
              NATIVE_TASK_ERRATA_9,
              NATIVE_TASK_ERRATA_10,
              NATIVE_TASK_ERRATA_11,
              NATIVE_TASK_ERRATA_12,
              NATIVE_TASK_ERRATA_13,
              NATIVE_TASK_ERRATA_14,
              NATIVE_TASK_ERRATA_15,
              NATIVE_TASK_ERRATA_16,
              NATIVE_TASK_ERRATA_17,
              NATIVE_TASK_ERRATA_18,
              NATIVE_TASK_ERRATA_19,
              NATIVE_TASK_ERRATA_20,
              NATIVE_TASK_ERRATA_21,
              NATIVE_TASK_ERRATA_22,
              NATIVE_TASK_ERRATA_23,
              NATIVE_TASK_ERRATA_24,
              NATIVE_TASK_ERRATA_25,
              NATIVE_TASK_ERRATA_26,
            ].includes(revisionBinding?.taskErrata)),
      });
      if (broker.requestBudgetBinding) {
        environment[NATIVE_REQUEST_BUDGET_ENV] = JSON.stringify(
          broker.requestBudgetBinding,
        );
      }
      capability = broker.childKey;
      secrets.push(capability);
      setNativeBrokerCapability(environment, providerProfile, capability);
      const childBaseUrl =
        providerProfile.policy.childBaseUrl || broker.baseUrl;
      if (providerProfile.provider === "openai") {
        assert.ok(publicCliPath && openAiPreloadPath);
        cliPath = path.join(sampleOutput, "operator-openai-cli.cjs");
        fs.writeFileSync(
          cliPath,
          openAiNativeCliLauncher(
            publicCliPath,
            openAiPreloadPath,
            candidatePackages
              ? {
                  contextWindowTokens:
                    candidatePackages.binding.contextWindowTokens,
                }
              : publicPlanningContext,
          ),
          { flag: "wx" },
        );
        environment.CC_VERIFY01_OPENAI_CLI_ENTRY = publicCliPath;
        environment.CC_VERIFY01_OPENAI_BROKER_BASE_URL = broker.baseUrl;
        row.operatorTransport = {
          kind: providerProfile.policy.childTransport,
          ...(candidatePackages
            ? {
                candidateCliEntry: publicCliPath,
                distribution: "prerelease-actions-artifact",
                published: false,
              }
            : { publicCliEntry: publicCliPath }),
          childBaseUrl,
          brokerBaseUrl: broker.baseUrl,
          ...(publicPlanningContext.contextWindowTokens
            ? {
                planningWindowTokens: publicPlanningContext.contextWindowTokens,
              }
            : {}),
          preloadDigest: hash(fs.readFileSync(openAiPreloadPath)),
          installedCliModified: false,
        };
      }
      broker.beginTask(sample.id);
      for (const [field, value] of Object.entries({
        provider: runtimeProvider,
        model: providerProfile.model,
        baseUrl: childBaseUrl,
      }))
        assert.ok(
          (
            await run(`config-${field}`, [
              cliPath,
              "config",
              "set",
              `llm.${field}`,
              value,
            ])
          ).ok,
          `config ${field} failed`,
        );
      const readback = await run("config-readback", [
        cliPath,
        "config",
        "get",
        "llm",
        "--json",
      ]);
      assert.ok(readback.ok);
      const configured = JSON.parse(readback.stdout).value;
      assert.equal(configured.provider, runtimeProvider);
      assert.equal(configured.model, providerProfile.model);
      assert.equal(configured.baseUrl, childBaseUrl);
      row.configure = {
        passed: true,
        accountKeyInHost: false,
        independentProfile: true,
      };
      const prompt = nativeTaskPrompt(task, taskSpec, sample, {
        recoveryPolicy: row.recoveryPolicy,
        repairedSource: revisionBinding !== null,
        verifiedRepairPolicy,
        maxCandidateCorrections,
        repairEvidence: row.verifiedRepair,
        modelTurns: budgets.modelTurns,
        substitutePlatform: substituteMacos ? process.platform : undefined,
        followupGuidance: lkFollowupGuidance(
          packageManifest,
          provider,
          task.id,
          sample.kind,
        ),
      });
      save(`${sample.id}/prompt.txt`, prompt);
      const args = {
        sample,
        task,
        prompt,
        workspace,
        profileHome,
        profile,
        cliPath,
        outputDir: sampleOutput,
        deadline,
        environment,
        pluginArchive,
        pluginDigest,
        versions,
        reviewChanges,
        provider: runtimeProvider,
        model: providerProfile.model,
        maxTurns: budgets.modelTurns,
        lkProfileId: packageManifest?.lkFollowup?.id,
        physicalRequestBudget: budgets.physicalRequests,
        getBrokerStatus: () => broker.taskStatus(sample.id),
        ...packageBinding,
      };
      let result;
      if (entry === "cli")
        result = await run(
          "model",
          nativeTaskCliArgs({ ...args, baseUrl: childBaseUrl }),
        );
      else if (entry === "vscode") result = await runVSCodeNativeTask(args);
      else {
        const { runJetBrainsNativeTask } =
          await import("../../jetbrains-plugin/scripts/verify01-native-task-adapter.mjs");
        result = await runJetBrainsNativeTask(args);
      }
      row.host = {
        passed: result.ok,
        failure: result.failure || null,
        restartRequired: entry !== "cli",
        ...(result.failureCode ? { failureCode: result.failureCode } : {}),
        ...(result.failureStage ? { failureStage: result.failureStage } : {}),
        ...(result.candidateCheckpoint
          ? { candidateCheckpoint: result.candidateCheckpoint }
          : {}),
      };
      if (result.cleanupUnconfirmed) {
        row.host.cleanupUnconfirmed = true;
        row.host.cleanupFailure = result.cleanupFailure;
        row.host.cleanupFailures = result.cleanupFailures;
        hostGuard.block(result.cleanupFailure || result.failure);
      }
      if (result.captureDir) {
        const destination = path.join(sampleOutput, "capture");
        if (path.resolve(result.captureDir) !== path.resolve(destination))
          fs.cpSync(result.captureDir, destination, { recursive: true });
        row.capturePath = `${sample.id}/capture`;
      }
      const stream =
        result.stdout ||
        protocolStream(result.captureDir, { allowMissing: !result.ok });
      save(`${sample.id}/model-stream.ndjson`, redact(stream));
      row.changeReview = inspectNativeChangeReview(stream, reviewChanges);
      const inspected = inspectionStream(stream, workspace);
      row.model = inspectModelTrace(
        inspected.stream,
        task.expectedFiles,
        inspected.workspace,
        {
          allowSessionEnd: entry !== "cli",
          expectedProvider: runtimeProvider,
          expectedModel: providerProfile.model,
        },
      );
      row.model.scopePathComparison =
        process.platform === "win32"
          ? "windows-case-insensitive; raw stream retained"
          : "native-case-sensitive";
      if (recoveryEnabled && result.ok)
        assert.ok(
          row.model.recovery.some(
            (event) =>
              event.kind === "policy-configured" &&
              event.policy === row.recoveryPolicy,
          ),
          "native recovery runtime handshake missing",
        );
      row.brokerStatus = broker.taskStatus(sample.id);
      row.generationPassed =
        result.ok && row.model.pass && row.brokerStatus.passed;
      const brokerFailure =
        row.brokerStatus.poisoned ?? row.brokerStatus.errorCode;
      const failure = [
        row.host.failure,
        brokerFailure,
        row.model.pass ? undefined : row.model.failureCategory,
      ]
        .filter(Boolean)
        .join("\n");
      if (failure) row.failure = redact(failure);
    } catch (error) {
      if (error.code === "HOST_CLEANUP_UNCONFIRMED")
        hostGuard.block(error.message);
      row.failure = redact(
        [row.host?.failure, error.stack || error.message]
          .filter(Boolean)
          .join("\n"),
      );
    } finally {
      if (candidatePreflight) {
        try {
          row.candidatePreflight = await candidatePreflight.close();
        } catch (error) {
          row.candidatePreflight = {
            status: "unavailable",
            reason: "cleanup-unconfirmed",
            deliveryStatus: "unchecked",
          };
          row.generationPassed = false;
          row.failure = [row.failure, redact(error.message)]
            .filter(Boolean)
            .join("\n");
          hostGuard.block(error.message);
        }
      }
      if (broker) {
        try {
          row.broker = await broker.close();
        } catch (error) {
          row.generationPassed = false;
          row.failure = [row.failure, redact(error.message)]
            .filter(Boolean)
            .join("\n");
          hostGuard.block(error.message);
        }
      }
      try {
        if (before) {
          const after = snapshotNativeTree(workspace);
          save(`${sample.id}/tree-after.json`, after);
          Object.assign(
            row,
            inspectNativeScope(before, after, task.expectedFiles, task),
          );
          row.generationPassed &&= row.sourceScopePassed;
          for (const file of task.expectedFiles)
            if (after[file]?.type === "file") {
              const bytes = fs.readFileSync(path.join(workspace, file));
              assert.ok(
                secrets.every((secret) => !bytes.includes(Buffer.from(secret))),
                "candidate contains protected capability",
              );
              const relative = `${sample.id}/candidate/${file}`;
              mkdir(path.dirname(path.join(output, relative)));
              fs.writeFileSync(path.join(output, relative), bytes);
              row.candidates.push({
                file,
                path: relative,
                digest: hash(bytes),
                bytes: bytes.length,
              });
            }
          if (
            candidatePreflight &&
            row.candidatePreflight &&
            maxCandidateCorrections > 1
          ) {
            const { deliveredPreflightStatus } =
              await import("./verify01-native-candidate-preflight.mjs");
            row.candidatePreflight.deliveryStatus = deliveredPreflightStatus(
              row.candidatePreflight,
              row.candidates,
            );
            if (row.candidatePreflight.deliveryStatus === "unchecked")
              row.candidatePreflight.deliveryReason =
                row.candidatePreflight.reason ??
                (row.candidates.length ? "draft-changed" : "missing-delivery");
          }
          for (const file of row.metadataChanges)
            if (after[file]?.type === "file") {
              const destination = path.join(sampleOutput, "metadata", file);
              mkdir(path.dirname(destination));
              fs.copyFileSync(path.join(workspace, file), destination);
            }
        }
      } catch (error) {
        row.generationPassed = false;
        row.failure = [row.failure, redact(error.message)]
          .filter(Boolean)
          .join("\n");
      }
      row.finishedAt = stamp();
      if (fetchDiagnostics) {
        try {
          const bytes = fs.readFileSync(
            path.join(output, row.fetchDiagnostics.logPath),
          );
          row.fetchDiagnostics.log = {
            path: row.fetchDiagnostics.logPath,
            digest: hash(bytes),
            bytes: bytes.length,
          };
        } catch {
          row.fetchDiagnostics.captureError = "DIAGNOSTIC_LOG_UNAVAILABLE";
        }
      }
      save(
        `${sample.id}/summary.json`,
        JSON.parse(redact(JSON.stringify(row))),
      );
      save("summary.json", JSON.parse(redact(JSON.stringify(summary))));
      console.log(
        JSON.stringify({
          sampleId: row.sampleId,
          taskId: row.taskId,
          generationPassed: row.generationPassed,
          hostPassed: row.host?.passed ?? false,
          sourceScopePassed: row.sourceScopePassed,
          acceptancePending: true,
        }),
      );
    }
  }
  summary.generationPassed =
    summary.samples.length === samples.length &&
    summary.samples.every((s) => s.generationPassed);
  summary.changeReview.observed = summary.samples.some(
    (sample) => sample.changeReview.observed === true,
  )
    ? true
    : summary.samples.every((sample) => sample.changeReview.observed === false)
      ? false
      : null;
  summary.finishedAt = stamp();
  save("summary.json", summary);
  return summary;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { values } = parseArgs({
    options: {
      entry: { type: "string" },
      "output-dir": { type: "string" },
      "source-sha": { type: "string" },
      "confirm-live": { type: "boolean" },
      "repair-input": { type: "string" },
      "repair-source-sha": { type: "string" },
      "repair-checker-sha": { type: "string" },
      "repair-from-macos": { type: "boolean", default: false },
      "repair-round": { type: "string" },
      samples: { type: "string" },
      "substitute-macos": { type: "boolean", default: false },
      "versions-file": { type: "string" },
      "project-revision-file": { type: "string" },
      "fetch-diagnostics": { type: "boolean", default: false },
      "review-changes": { type: "boolean", default: false },
      provider: { type: "string", default: DIAGNOSTIC.provider },
    },
  });
  const summary = await runNativeCampaign({
    entry: values.entry,
    outputDir: values["output-dir"],
    sourceSha: values["source-sha"],
    confirmLive: values["confirm-live"],
    repairInput: values["repair-input"],
    repairSourceSha: values["repair-source-sha"],
    repairCheckerSha: values["repair-checker-sha"],
    repairFromMacos: values["repair-from-macos"],
    repairRound: Number(values["repair-round"] ?? 1),
    sampleIds: parseNativeSampleIds(values.samples),
    substituteMacos: values["substitute-macos"],
    versionsFile: values["versions-file"],
    projectRevisionFile: values["project-revision-file"],
    fetchDiagnostics: values["fetch-diagnostics"],
    reviewChanges: values["review-changes"],
    provider: values.provider,
  });
  console.log(
    JSON.stringify({
      generationPassed: summary.generationPassed,
      acceptancePending: true,
      samples: summary.samples.map((s) => ({
        sampleId: s.sampleId,
        generationPassed: s.generationPassed,
      })),
    }),
  );
  if (!summary.generationPassed) process.exitCode = 1;
}
