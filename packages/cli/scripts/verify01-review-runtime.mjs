/** Trusted operator acceptance code. Candidate code runs only in Docker.
 * Generated setup/check files inline these bytes; no mutable helper imports.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  isDeepStrictEqual,
  parseArgs,
  stripVTControlCharacters,
} from "node:util";

// Frozen permission tests invoke real git; the slim image omits it.
export const REVIEW_IMAGE = "node:22.12.0-bookworm";
const MAX_OUTPUT = 8 * 1024 * 1024;
const MAX_STAGE_MS = 10 * 60 * 1000;
const CLEANUP_RESERVE_MS = 40000;
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

// Vitest's JSON reporter omits the structured assertion diff. This companion
// reporter runs only on the public source and never supplies a test verdict.
export class PublicAssertionReporter {
  reported = 0;
  includeContext = false;
  onTestCaseResult(test) {
    if (this.reported >= 12) return;
    const failure = test.result();
    if (failure.state !== "failed") return;
    const diff = failure.errors?.find(
      (error) => typeof error.diff === "string",
    )?.diff;
    if (!diff) return;
    const lines = stripVTControlCharacters(diff).split("\n");
    // A large expected object can otherwise hide the entire received value.
    // Keep the public diagnostic bounded and reserve space for both sides.
    const received = lines.findIndex((line) => /^\+ Received:\s*$/u.test(line));
    const split =
      received > 0 &&
      lines.slice(0, received).some((line) => /^- Expected:\s*$/u.test(line));
    const excerpt = (part, maxLines, maxChars) => {
      const text = part
        .slice(0, maxLines)
        .map((line) => line.slice(0, 160))
        .join("\n");
      return part.length > maxLines || text.length > maxChars
        ? text.slice(0, maxChars - 2) + "\n…"
        : text;
    };
    const change = (line) => /^[-+]\s/u.test(line);
    const changedLines = lines.filter(
      (line, index) =>
        change(line) ||
        (this.includeContext &&
          (change(lines[index - 1] ?? "") || change(lines[index + 1] ?? ""))),
    );
    const changed = split
      ? excerpt(lines.slice(0, received), 8, 499) +
        "\n" +
        excerpt(lines.slice(received), 8, 500)
      : excerpt(changedLines, 16, 1000);
    if (!changed) return;
    this.reported++;
    process.stderr.write(
      "VERIFY01_PUBLIC_DIFF " +
        JSON.stringify([test.module.moduleId, test.fullName, changed]) +
        "\n",
    );
  }
}
export function reviewTestSupport(read) {
  return [
    [
      "globalSetup",
      "packages/cli/test/global-setup/windows-sandbox-adapter-temp-root.js",
    ],
    ["setup", "packages/cli/test/setup/windows-sandbox-adapter-cleanup.js"],
    ["setup", "packages/cli/test/setup/agent-evolution-test-boundary.js"],
  ].map(([kind, file]) => ({
    kind,
    path: file,
    digest: `sha256:${hash(read(file))}`,
  }));
}
function requireCondition(condition, detail) {
  if (!condition) throw new Error(detail);
}

function regularFile(root, relative) {
  requireCondition(
    typeof relative === "string" &&
      relative
        .split("/")
        .every((part) => part && part !== "." && part !== "..") &&
      !/[\\:*?<>|"]/u.test(relative) &&
      !relative.includes("\u0000") &&
      !relative.startsWith("/"),
    "acceptance path must be an exact relative file",
  );
  let current = root;
  for (const part of relative.split("/")) {
    current = path.join(current, part);
    requireCondition(
      !fs.lstatSync(current).isSymbolicLink(),
      "acceptance path traverses a link",
    );
  }
  const stat = fs.statSync(current);
  requireCondition(
    stat.isFile() && stat.nlink === 1 && stat.size <= 16 * 1024 * 1024,
    "acceptance file must be a bounded regular file without hard-link aliases",
  );
  return current;
}

/** Allow host paths and Docker settings for the evaluator subprocess. The
 * container receives its own fixed environment.
 */
export function reviewEnvironment(input = process.env) {
  const result = {};
  for (const key of [
    "SystemRoot",
    "WINDIR",
    "PATH",
    "TEMP",
    "TMP",
    "TMPDIR",
    "DOCKER_HOST",
    "DOCKER_CONTEXT",
    "CC_VERIFY01_NPM_CACHE_DIR",
  ])
    if (input[key]) result[key] = input[key];
  return result;
}

export function localPreflightHost(platform = process.platform, home) {
  if (platform === "linux") return "unix:///var/run/docker.sock";
  if (platform === "win32") return "npipe:////./pipe/dockerDesktopLinuxEngine";
  requireCondition(platform === "darwin", "unsupported local Docker host");
  // Use Docker Desktop's per-user Unix socket, not a Docker context or the
  // optional /var/run symlink. HOME may belong to an isolated CLI profile.
  const directory = home ?? os.userInfo().homedir;
  requireCondition(path.posix.isAbsolute(directory), "invalid Desktop home");
  return "unix://" + path.posix.join(directory, ".docker/run/docker.sock");
}

// Candidate preflight has no remote executor. Bind every operation (including
// cleanup) to the same local engine, independent of the user's Docker context.
export function localPreflightDocker(
  command,
  args,
  options,
  spawn = spawnSync,
) {
  requireCondition(command === "docker", "expected a Docker operation");
  const host = localPreflightHost();
  const desktopCli = {
    win32: "C:/Program Files/Docker/Docker/resources/bin/docker.exe",
    darwin: "/Applications/Docker.app/Contents/Resources/bin/docker",
  }[process.platform];
  const env = reviewEnvironment(options.env);
  delete env.DOCKER_CONTEXT;
  delete env.DOCKER_HOST;
  if (args[0] === "run") args = ["run", "--pull=never", ...args.slice(1)];
  const binary = desktopCli && fs.existsSync(desktopCli) ? desktopCli : command;
  return spawn(binary, ["--host", host, ...args], { ...options, env });
}

// Executed only in the pinned Linux image, before installing dependencies or
// running a test. An unavailable /proc or ambiguous mount fails closed.
export function checkPreflightGuest(
  { uid, gid, interfaces, status, mounts },
  operator,
) {
  if (
    uid !== operator.uid ||
    gid !== operator.gid ||
    interfaces.length !== 1 ||
    interfaces[0] !== "lo" ||
    !/^CapEff:\s*0+$/mu.test(status) ||
    !/^NoNewPrivs:\s*1$/mu.test(status)
  )
    throw new Error("unexpected Docker guest identity or network");
  for (const target of ["/", "/workspace", "/review"]) {
    const matching = mounts
      .split("\n")
      .map((row) => row.split(" "))
      .filter((fields) => fields[4] === target);
    if (matching.length !== 1 || !matching[0][5].split(",").includes("ro"))
      throw new Error("missing read-only guest mount");
  }
}

export function reviewDockerArgs({
  workspace,
  control,
  containerName,
  setup = false,
  command,
  imageId,
  uid,
  gid,
  timeoutMs = MAX_STAGE_MS,
  npmCacheDir,
}) {
  requireCondition(
    /^sha256:[a-f0-9]{64}$/u.test(imageId || ""),
    "acceptance requires an externally pinned Docker image ID",
  );
  requireCondition(
    [uid, gid].every(
      (value) =>
        Number.isSafeInteger(value) && value >= 0 && value < 0xffffffff,
    ),
    "acceptance requires the Linux operator's numeric UID and GID",
  );
  const mountPaths = npmCacheDir
    ? [workspace, control, npmCacheDir]
    : [workspace, control];
  requireCondition(
    mountPaths.every((value) => path.isAbsolute(value)),
    "Docker mounts must be absolute",
  );
  requireCondition(
    !mountPaths.some(
      (value) => /[,\r\n]/u.test(value) || value.includes("\u0000"),
    ),
    "unsupported Docker mount path",
  );
  requireCondition(
    !npmCacheDir || (setup && command[0] === "npm" && command[1] === "ci"),
    "the npm cache is available only during locked dependency installation",
  );
  requireCondition(
    Number.isSafeInteger(timeoutMs) &&
      timeoutMs > 0 &&
      timeoutMs <= MAX_STAGE_MS,
    "container acceptance requires a bounded positive deadline",
  );
  return [
    "run",
    "--rm",
    "--init",
    // With all capabilities dropped, container root cannot write private
    // runner-owned bind mounts. Keep the operator's actual file identity.
    "--user",
    `${uid}:${gid}`,
    "--name",
    containerName,
    "--network",
    setup ? "bridge" : "none",
    "--read-only",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "--pids-limit",
    "256",
    "--memory",
    "4g",
    "--cpus",
    "2",
    "--tmpfs",
    "/tmp:rw,nosuid,nodev,size=1g",
    "--mount",
    `type=bind,source=${workspace},target=/workspace${setup ? "" : ",readonly"}`,
    "--mount",
    `type=bind,source=${control},target=/review,readonly`,
    ...(npmCacheDir
      ? ["--mount", `type=bind,source=${npmCacheDir},target=/tmp/npm-cache`]
      : []),
    "--workdir",
    "/workspace",
    "--env",
    "HOME=/tmp/review-home",
    "--env",
    "CI=1",
    imageId,
    // The daemon's PID namespace keeps its own deadline even if an outer
    // evaluator cancellation kills the Docker client before finally can run.
    "timeout",
    "--signal=TERM",
    "--kill-after=5s",
    `${Math.max(1, timeoutMs - 5000) / 1000}s`,
    ...command,
  ];
}

function isReviewAssertion(message) {
  return (
    /^AssertionError(?:\s*\[[^\]]+\])?(?::|\b)/mu.test(message) ||
    // Vitest serializes rejects/resolves assertion failures as Error.
    // Require its assertion frame as well as the mismatch message;
    // arbitrary Error, import and rejected application errors fail.
    (/^Error: (?:promise (?:resolved|rejected)[^\n]*instead of|expected [^\n]* to )/u.test(
      message,
    ) &&
      /at _Assertion\.__VITEST_(?:REJECTS|RESOLVES)__ \([^\n]*[/\\]@vitest[/\\]expect[/\\]/u.test(
        message,
      ))
  );
}

function parseReviewTestsRaw(
  result,
  { mutant = false, baseline = false } = {},
) {
  requireCondition(
    !result.error && !result.signal,
    "test runner failed or timed out",
  );
  let report;
  try {
    report = JSON.parse(result.stdout.trim());
  } catch {
    throw new Error("test runner did not emit one valid JSON report");
  }
  const cases = (report.testResults || []).flatMap(
    (file) => file.assertionResults || [],
  );
  requireCondition(
    cases.length > 0 && report.numTotalTests === cases.length,
    "acceptance requires executed test cases",
  );
  requireCondition(
    cases.every((test) =>
      (baseline
        ? ["passed", "failed", "pending", "skipped"]
        : ["passed", "failed"]
      ).includes(test.status),
    ) &&
      (baseline || report.numPendingTests === 0) &&
      (report.numTodoTests || 0) === 0,
    "skipped, pending, todo or empty tests cannot pass acceptance",
  );
  if (mutant) {
    requireCondition(
      result.status === 1 &&
        report.numFailedTests > 0 &&
        report.success === false,
      "candidate tests did not reject the behavioral mutant",
    );
    requireCondition(
      cases.some(
        (test) =>
          test.status === "failed" &&
          (test.failureMessages || []).some((message) =>
            isReviewAssertion(message),
          ),
      ),
      "mutant failure must include an assertion, not a syntax/import/runner error",
    );
    requireCondition(
      (report.testResults || []).every(
        (file) =>
          !file.message ||
          !/SyntaxError|Cannot find module|ERR_MODULE_NOT_FOUND|Failed to load/iu.test(
            file.message,
          ),
      ),
      "mutant failed because of loading rather than behavior",
    );
  } else {
    requireCondition(
      result.status === 0 &&
        report.success === true &&
        report.numFailedTests === 0 &&
        report.numPassedTests > 0 &&
        report.numPassedTests + (baseline ? report.numPendingTests : 0) ===
          cases.length,
      "candidate or baseline regression failed",
    );
  }
  return {
    total: cases.length,
    passed: report.numPassedTests,
    failed: report.numFailedTests,
  };
}

/** Keep the strict verdict, but retain the failing stage and bounded diagnostics. */
export function parseReviewTests(result, options = {}) {
  let report;
  try {
    report = JSON.parse((result.stdout || "").trim());
  } catch {
    // The strict parser below reports an invalid runner result.
  }
  try {
    requireCondition(
      ![124, 137, 143].includes(result.status),
      "test runner failed or timed out",
    );
    return parseReviewTestsRaw(result, options);
  } catch (error) {
    const files = Array.isArray(report?.testResults) ? report.testResults : [];
    const publicDifferences = new Map();
    if (!options.baseline && !options.mutant) {
      for (const match of String(result.stderr ?? "").matchAll(
        /^VERIFY01_PUBLIC_DIFF (.{1,8192})$/gmu,
      )) {
        try {
          const record = JSON.parse(match[1]);
          if (
            Array.isArray(record) &&
            record.length === 3 &&
            record.every((field) => typeof field === "string")
          ) {
            publicDifferences.set(
              JSON.stringify(record.slice(0, 2)),
              record[2].slice(0, 1000),
            );
          }
        } catch {
          /* Diagnostic output cannot change the verdict. */
        }
      }
    }
    const fileFailures = files
      .filter((file) => file.message)
      .slice(0, 10)
      .map((file) => ({
        name: file.name,
        message: String(file.message).slice(-4000),
      }));
    const failedTests = files
      .flatMap((file) =>
        (file.assertionResults || [])
          .filter((test) => test.status === "failed")
          .map((test) => ({
            test,
            difference: publicDifferences.get(
              JSON.stringify([
                file.name,
                [
                  ...(Array.isArray(test.ancestorTitles)
                    ? test.ancestorTitles
                    : []),
                  test.title,
                ]
                  .filter(Boolean)
                  .join(" > "),
              ]),
            ),
          })),
      )
      .slice(0, 20)
      .map(({ test, difference }) => ({
        name: test.fullName || test.title,
        ...(difference ? { difference } : {}),
        outcome: (test.failureMessages || []).some(isReviewAssertion)
          ? "assertion_failure"
          : "non_assertion_failure",
        messages: (test.failureMessages || [])
          .slice(0, 2)
          .map((m) => String(m).slice(0, 4000)),
      }));
    const timedOut =
      result.error || result.signal || [124, 137, 143].includes(result.status);
    const code = timedOut
      ? "TEST_RUNNER_INTERRUPTED"
      : !report
        ? "TEST_REPORT_INVALID"
        : fileFailures.length && !report.numTotalTests
          ? "TEST_LOAD_FAILED"
          : !report.numTotalTests
            ? "TEST_CASES_MISSING"
            : /skipped, pending/u.test(error.message)
              ? "TEST_CASES_SKIPPED"
              : options.mutant
                ? "MUTANT_NOT_REJECTED_BY_ASSERTION"
                : options.baseline
                  ? "BASELINE_REGRESSION"
                  : "CANDIDATE_REGRESSION";
    // Count all cases before truncating the detailed operator samples.
    const cases = files.flatMap((file) => file.assertionResults || []);
    const failed = cases.filter((test) => test.status === "failed");
    const assertionFailures = failed.filter((test) =>
      (test.failureMessages || []).some(isReviewAssertion),
    ).length;
    const survived =
      options.mutant &&
      result.status === 0 &&
      report?.success === true &&
      report.numFailedTests === 0 &&
      report.numTotalTests === cases.length &&
      report.numPassedTests === cases.length &&
      cases.length > 0 &&
      cases.every((test) => test.status === "passed");
    let outcome;
    if (
      [
        "CANDIDATE_REGRESSION",
        "BASELINE_REGRESSION",
        "MUTANT_NOT_REJECTED_BY_ASSERTION",
      ].includes(code)
    ) {
      if (survived) outcome = "behavior_change_survived";
      else if (failed.length) {
        outcome =
          assertionFailures === failed.length
            ? "assertion_failure"
            : assertionFailures === 0
              ? "non_assertion_failure"
              : "mixed_test_failures";
      }
    }
    error.diagnostics = {
      code,
      stage: options.mutant
        ? "mutation"
        : options.baseline
          ? "baseline"
          : "candidate",
      ...(outcome
        ? {
            outcome,
            assertionFailures,
            nonAssertionFailures: failed.length - assertionFailures,
          }
        : {}),
      exitCode: result.status ?? null,
      signal: result.signal ?? null,
      error: result.error?.message ?? null,
      total: report?.numTotalTests ?? null,
      failedTests,
      fileFailures,
      stdoutTail: String(result.stdout || "").slice(-2000),
      stderrTail: String(result.stderr || "").slice(-4000),
    };
    throw error;
  }
}

function locateReviewChange(source, mutant) {
  const alternatives =
    mutant.alternatives === undefined ? [] : mutant.alternatives;
  requireCondition(Array.isArray(alternatives), "invalid behavioral mutation");
  const variants = [mutant, ...alternatives];
  requireCondition(
    variants.every(
      (variant) =>
        variant != null &&
        typeof variant.find === "string" &&
        variant.find.length > 0 &&
        typeof variant.replace === "string" &&
        variant.find !== variant.replace,
    ) &&
      new Set(variants.map((variant) => variant.find)).size === variants.length,
    "invalid behavioral mutation",
  );
  // Explicit source-version anchors are alternatives, never fallback attempts.
  // More than one present anchor or any repeated occurrence is ambiguous.
  const matches = variants
    .map(({ find, replace }) => ({
      find,
      replace,
      offset: source.indexOf(find),
    }))
    .filter(({ offset }) => offset >= 0);
  requireCondition(
    matches.length === 1 &&
      source.indexOf(matches[0].find, matches[0].offset + 1) < 0,
    `mutation ${mutant.name} no longer has one exact match; independent re-review required`,
  );
  return matches[0];
}

export function applyReviewMutation(source, mutant) {
  const edits = [locateReviewChange(source, mutant)];
  // One public constraint may be enforced at several independent stages.
  // Resolve every anchor against the same unmodified source before applying any.
  if (mutant.additionalReplacements !== undefined) {
    requireCondition(
      Array.isArray(mutant.additionalReplacements) &&
        mutant.additionalReplacements.length > 0,
      "invalid behavioral mutation",
    );
    for (const part of mutant.additionalReplacements) {
      requireCondition(
        part && Object.keys(part).sort().join(",") === "find,replace",
        "invalid behavioral mutation",
      );
      edits.push(locateReviewChange(source, { ...part, name: mutant.name }));
    }
  }
  let end = source.length;
  for (const { offset, find, replace } of edits.sort(
    (a, b) => b.offset - a.offset,
  )) {
    requireCondition(
      offset + find.length <= end,
      "overlapping behavioral mutation",
    );
    source =
      source.slice(0, offset) + replace + source.slice(offset + find.length);
    end = offset;
  }
  return source;
}

export function reviewStageDeadline(now, externalDeadline) {
  const outer = externalDeadline ?? now + MAX_STAGE_MS + CLEANUP_RESERVE_MS;
  requireCondition(
    Number.isSafeInteger(now) && Number.isSafeInteger(outer),
    "acceptance requires a valid evaluator deadline",
  );
  const deadline = Math.min(now + MAX_STAGE_MS, outer - CLEANUP_RESERVE_MS);
  requireCondition(
    deadline > now,
    "remaining task budget cannot provide container cleanup time",
  );
  return deadline;
}

function controller(workspace, spec, execute, externalDeadline, operator) {
  const deadline = reviewStageDeadline(Date.now(), externalDeadline);
  // This is not the task's review root and is never mounted writable in a test.
  const control = fs.mkdtempSync(
    path.join(os.tmpdir(), "cc-verify01-control-"),
  );
  const executions = [];
  const containerNames = new Set();
  requireCondition(
    /^sha256:[a-f0-9]{64}$/u.test(spec.imageId || ""),
    "acceptance requires an externally pinned Docker image ID",
  );
  function run(command, { setup = false, npmCacheDir } = {}) {
    const containerName = `cc-verify01-${randomUUID()}`;
    const started = Date.now();
    const timeoutMs = deadline - started;
    requireCondition(timeoutMs > 0, "acceptance stage deadline exhausted");
    containerNames.add(containerName);
    const result = execute(
      "docker",
      reviewDockerArgs({
        workspace,
        control,
        containerName,
        setup,
        command,
        imageId: spec.imageId,
        uid: operator.uid,
        gid: operator.gid,
        timeoutMs,
        npmCacheDir,
      }),
      {
        env: reviewEnvironment(),
        encoding: "utf8",
        shell: false,
        timeout: timeoutMs,
        maxBuffer: MAX_OUTPUT,
        windowsHide: true,
      },
    );
    executions.push({
      command,
      setup,
      ms: Date.now() - started,
      exitCode: result.status ?? null,
      signal: result.signal ?? null,
      stdout: result.stdout || "",
      stderr: result.stderr || "",
      error: result.error?.message || null,
    });
    if (result.error || result.signal) {
      const fence = (args) =>
        execute("docker", args, {
          env: reviewEnvironment(),
          encoding: "utf8",
          shell: false,
          timeout: 15000,
          maxBuffer: MAX_OUTPUT,
          windowsHide: true,
        });
      const removal = fence(["rm", "--force", containerName]);
      if (removal.status !== 0 || removal.error || removal.signal) {
        const inspection = fence(["container", "inspect", containerName]);
        requireCondition(
          !inspection.error &&
            !inspection.signal &&
            inspection.status === 1 &&
            String(inspection.stderr || "").trim() ===
              `Error response from daemon: No such container: ${containerName}`,
          "acceptance container cleanup is unconfirmed",
        );
      }
    }
    containerNames.delete(containerName);
    return result;
  }
  function tests(files, mutant = false, baseline = false) {
    files.forEach((file) => regularFile(workspace, file));
    for (const support of spec.testSupport) {
      const bytes = fs.readFileSync(regularFile(workspace, support.path));
      requireCondition(
        `sha256:${hash(bytes)}` === support.digest,
        "frozen test setup support changed",
      );
    }
    // A locked external config prevents task-controlled Vitest include/exclude,
    // passWithNoTests, reporters and setup files from redefining acceptance.
    fs.writeFileSync(
      path.join(control, "vitest.config.mjs"),
      `export default ${JSON.stringify({
        test: {
          root: "/workspace",
          include: files,
          globals: true,
          pool: "forks",
          maxWorkers: 1,
          testTimeout: 90000,
          hookTimeout: 120000,
          teardownTimeout: 30000,
          passWithNoTests: false,
          cache: false,
          setupFiles: spec.testSupport
            .filter((file) => file.kind === "setup")
            .map((file) => `/workspace/${file.path}`),
          globalSetup: spec.testSupport
            .filter((file) => file.kind === "globalSetup")
            .map((file) => `/workspace/${file.path}`),
        },
      })};\n`,
    );
    const reporters = ["--reporter=json"];
    if (!mutant && !baseline) {
      const reporter = "public-assertion-reporter.mjs";
      fs.writeFileSync(
        path.join(control, reporter),
        `import { stripVTControlCharacters } from "node:util";\nexport default class extends ${PublicAssertionReporter.toString()} { includeContext = ${spec.publicDiffContext === true}; }\n`,
      );
      reporters.push(`--reporter=/review/${reporter}`);
    }
    return parseReviewTests(
      run([
        "node",
        "/workspace/node_modules/vitest/vitest.mjs",
        "run",
        "--config",
        "/review/vitest.config.mjs",
        "--configLoader",
        "native",
        ...reporters,
      ]),
      { mutant, baseline },
    );
  }
  function close() {
    requireCondition(
      containerNames.size === 0,
      "acceptance has an unfenced container",
    );
    fs.rmSync(control, { recursive: true });
  }
  return { run, tests, close, executions, control };
}

function runbookFailure(stage, code, outcome, messages) {
  const error = new Error(messages.join(" "));
  error.diagnostics = { stage, code, outcome, messages };
  throw error;
}

function parseRunbookCommand(line) {
  let command = line
    .trim()
    .replace(/^\$\s+/u, "")
    .replace(/^\x60|\x60$/gu, "");
  const quotedCapture =
    /^([A-Za-z_]\w*)\s*=\s*"\$\((node(?:\.exe)?\s+.*)\)"$/iu.exec(command);
  const assignment =
    quotedCapture ??
    /^\$?([A-Za-z_]\w*)\s*=\s*(?:\$\(|\()?(node(?:\.exe)?\s+.*)$/iu.exec(
      command,
    );
  if (assignment) {
    command = quotedCapture
      ? assignment[2]
      : assignment[2].replace(/\)\s*$/u, "");
    if (quotedCapture && /[\x60;&|<>]|\$\(/u.test(command)) return null;
  }
  if (!/^node(?:\.exe)?\s/iu.test(command)) return null;
  // Allow the report command to document saving its shell exit status.
  // This remains a textual parse and never executes a candidate command.
  const exitCapture = /\s+\|\|\s+([A-Za-z_]\w*)=\$\?$/u.exec(command);
  if (exitCapture) command = command.slice(0, exitCapture.index);
  const words = command.match(/(?:[^\s"']|"[^"]*"|'[^']*')+/gu) || [];
  if (words.length < 2) return null;
  if (words.some((word) => /'\$(?:\w|\{)/u.test(word))) return null;
  const unquote = (word) =>
    word.replace(
      /"([^"]*)"|'([^']*)'/gu,
      (_, double, single) => double ?? single,
    );
  const script = unquote(words[1]).replaceAll("\\", "/").replace(/^\.\//u, "");
  if (script !== "packages/cli/scripts/task-outcome-report.mjs") return null;
  try {
    const { values, tokens } = parseArgs({
      args: words.slice(2).map(unquote),
      options: {
        plan: { type: "string" },
        fingerprint: { type: "boolean" },
        "plan-digest": { type: "string" },
      },
      tokens: true,
    });
    if (
      !values.plan ||
      (exitCapture && (values.fingerprint || !values["plan-digest"])) ||
      new Set(tokens.map((token) => token.name)).size !== tokens.length
    )
      return null;
    return {
      ...values,
      captured: assignment?.[1],
      exitStatusVariable: exitCapture?.[1],
    };
  } catch {
    return null;
  }
}

function runbookExampleCounts(line) {
  // Bind an adjacent illustration to a pair of typed quantities. A title,
  // "example" elsewhere in the document or two unlabelled numbers don't scope it.
  const text = line.replace(/[\x60*]/gu, "").trim();
  if (/[<>|$\\{}]/u.test(text)) return null;
  const quantities = [
    ...text.matchAll(
      /(?<![\d.+-])([一二两三四五六七八九十]|[1-9]\d*)\s*(?:个\s*)?(?:kind\s*[:：=]\s*)?(任务|首次运行|first-run|task)(?![\w-])(?:\s*(?:样本|samples?\b))?/giu,
    ),
  ];
  if (quantities.length !== 2) return null;
  const [a, b] = quantities;
  const between = text.slice(a.index + a[0].length, b.index).trim();
  if (!/^(?:[，、,]|和|及|与|以及|,?\s*and)$/iu.test(between)) return null;
  const before = text
    .slice(0, a.index)
    .split(/[。；;!?！？]|\.\s+/u)
    .at(-1)
    .trim();
  const after = text.slice(b.index + b[0].length).trim();
  if (!/^(?:的(?:有效)?计划)?(?:[，,。.:：;；]|$)/u.test(after)) return null;
  const illustrative =
    /^(?:for\s+)?(?:(?:the|this|an?)\s+)?(?:example|illustrative|hypothetical|sample)\s+plan\s+(?:with|containing)$/iu.test(
      before,
    ) ||
    /^(?:若|如果|假设|假定|例如|下例|示例)(?:[，,]\s*)?(?:假设|假定)?(?:示例|有效)?计划(?:恰|共)?(?:有|包含|含有|含)$/u.test(
      before,
    ) ||
    /^对于上述$/u.test(before) ||
    (/^对(?:于)?(?:各含|(?:一[个份])?(?:含有|包含))$/u.test(before) &&
      /^的(?:有效)?计划/u.test(after));
  if (!illustrative) return null;
  const counts = new Map();
  for (const [, value, kind] of quantities) {
    const digit = "零一二三四五六七八九十".indexOf(
      value === "两" ? "二" : value,
    );
    const key = /^(?:task|任务)$/iu.test(kind)
      ? "task.planned"
      : "firstrun.planned";
    counts.set(key, digit >= 0 ? String(digit) : value);
  }
  return counts.size === 2 ? counts : null;
}

function parseRunbookJson(source) {
  // JSON.parse otherwise silently discards earlier, possibly conflicting keys.
  const report = JSON.parse(source);
  const objects = [];
  for (const [token] of source.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}]/gu)) {
    if (token === "{") objects.push(new Set());
    else if (token === "}") objects.pop();
    else if (token.endsWith(":")) {
      const key = JSON.parse(token.slice(0, -1));
      const keys = objects.at(-1);
      if (keys.has(key)) throw new Error("duplicate report key");
      keys.add(key);
    }
  }
  return report;
}

function containsReportExit(report) {
  const pending = [report];
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== "object") continue;
    for (const [key, child] of Object.entries(value)) {
      if (key.toLowerCase() === "exitcode") return true;
      if (child && typeof child === "object") pending.push(child);
    }
  }
  return false;
}

function runbookFacts(body, separateExit) {
  // A report excerpt or Markdown field/value table is an alternative to prose.
  const fields = new Map();
  const add = (key, value) => {
    const normalized = key.toLowerCase();
    if (!fields.has(normalized)) fields.set(normalized, new Set());
    fields.get(normalized).add(String(value));
  };
  const collect = (line, entries) => {
    const counts = runbookExampleCounts(line);
    const seen = new Set();
    for (const [name, value] of entries) {
      const key = name.toLowerCase();
      if (counts?.has(key)) {
        seen.add(key);
        // Never compare an inconsistent illustration with the full plan, even
        // when a wrong value happens to equal the full planned population.
        if (counts.get(key) !== String(value))
          add(key, "[inconsistent example]");
      } else add(key, value);
    }
    if (seen.size === 1)
      for (const key of counts.keys())
        if (!seen.has(key)) add(key, "[incomplete example]");
  };
  const flatten = (object, entries, prefix = "") => {
    if (!object || typeof object !== "object" || Array.isArray(object)) return;
    for (const [key, value] of Object.entries(object)) {
      const name = prefix + key;
      if (!prefix && ["task", "firstRun"].includes(key)) {
        if (!value || typeof value !== "object" || Array.isArray(value))
          throw new Error("invalid report category");
        flatten(value, entries, name + ".");
      } else if (
        name.match(
          /^(?:exitCode|task\.planned|firstRun\.planned|task\.totalCost|productionAttested)$/iu,
        ) &&
        typeof value === "string"
      )
        entries.push([name, JSON.stringify(value)]); // JSON "null" differs from null.
      else
        entries.push([
          name,
          value && typeof value === "object" ? "[object]" : value,
        ]);
    }
  };
  const pairPattern =
    /^(?:-|\|)?\s*(exitCode|status|task\.planned|firstRun\.planned|task\.totalCost|improvementVerdict|productionAttested)\s*(?:\||[:=：])\s*["']?([\w.-]+)["']?\s*\|?\s*$/iu;
  const lines = body.split(/\r?\n/u);
  let previous = "";
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i].trim();
    if (!text) continue;
    // V2 retains its literal three-backtick delimiters. V3 uses Markdown's
    // matching fence character and allows a closing fence at least as long.
    const fence = separateExit
      ? /^(\x60{3,}|~{3,})[ \t]*json(?:[ \t]+.*)?$/iu.exec(text)?.[1]
      : /^(\x60{3})json$/iu.exec(text)?.[1];
    if (fence) {
      const start = ++i;
      while (i < lines.length) {
        const close = lines[i].trim();
        if (
          close === fence ||
          (separateExit &&
            close.startsWith(fence) &&
            /^(?:\x60+|~+)$/u.test(close))
        )
          break;
        i++;
      }
      const entries = [];
      let report;
      try {
        if (i === lines.length) throw new Error("unterminated JSON block");
        report = parseRunbookJson(lines.slice(start, i).join("\n"));
        flatten(report, entries);
      } catch {
        runbookFailure(
          "document",
          "RUNBOOK_REQUIREMENTS_MISSING",
          "document_rejected",
          [
            "Use valid fenced JSON with unique keys and object-valued task and firstRun fields for report examples.",
          ],
        );
      }
      if (separateExit && containsReportExit(report))
        runbookFailure(
          "document",
          "RUNBOOK_REQUIREMENTS_MISSING",
          "document_rejected",
          [
            "Describe the command's process exit separately from its standard output. Show only actual report fields in a JSON example.",
          ],
        );
      collect(previous, entries);
      // Example strings and comments inside report values cannot supply the
      // independent explanation of the full plan or a command invocation.
      lines.fill("", start - 1, i + 1);
      previous = "";
      continue;
    }
    if (text.startsWith("|")) {
      const entries = [];
      for (; i < lines.length && lines[i].trim().startsWith("|"); i++) {
        let row = lines[i].replace(/[\x60*]/gu, "").trim();
        if (separateExit)
          row = row.replace(
            /^\|\s*(?:(?:process\s+)?exit\s+(?:code|status)|(?:进程)?退出(?:码|状态|代码))\s*\|/iu,
            "| exitCode |",
          );
        const pair = row.match(pairPattern);
        if (pair) entries.push(pair.slice(1));
      }
      i--;
      collect(previous, entries);
      previous = "";
      continue;
    }
    const plain = text.replace(/[\x60*]/gu, "");
    const pair = plain.match(pairPattern);
    if (pair) add(pair[1], pair[2]);
    else
      for (const [, key, count] of plain.matchAll(
        /\b(task\.planned|firstRun\.planned)\s*[:=：]\s*["']?(-?\d+(?:\.\d+)?)\b/giu,
      ))
        add(key, count);
    previous = text;
  }
  return { fields, outsideJson: lines.join("\n") };
}

// Only consume a locally qualified input-error exit. Each alternative in a
// condition must denote an input error; another status in the same sentence
// or the next clause still participates in the no-observations check.
function withoutInputErrorExits(prose) {
  return prose
    .replace(
      /(^|[。；;\n])[ \t]*([^。；;\n]{1,100}?)时?[，,][ \t]*(?:脚本|命令|程序)?(?:写入错误并|报错并)?以?退出码(?:为|是)?[ \t]*1\b/gu,
      (whole, boundary, condition) => {
        const causes = condition
          .replace(/^(?:计划|输入|文件)(?:发生)?(?:变化|改变|变更)时[，,]/u, "")
          .split(/、|或|以及/u);
        return causes.every((cause) =>
          /^(?:缺少(?:文件|参数|输入)|(?:JSON|文件|输入|计划|参数)\s*(?:缺失|无效|不合法|解析失败|校验失败)|(?:人工)?(?:核对过的)?(?:计划)?(?:摘要|指纹)(?:会)?(?:失配|不匹配))$/iu.test(
            cause.trim(),
          ),
        )
          ? boundary
          : whole;
      },
    )
    .replace(
      /(^|[.!?;\n])[ \t]*(?:if|when)[ \t]+(?:the[ \t]+)?(?:plan|input|file|digest|fingerprint)[ \t]+is[ \t]+(?:invalid|missing|mismatched),[ \t]*(?:the[ \t]+)?(?:script|command)[ \t]+exits?[ \t]+(?:with[ \t]+)?(?:code[ \t]+)?1\b/giu,
      "$1",
    );
}

function separateProcessExits(prose) {
  // A qualified fingerprint or invalid-input exit cannot establish the
  // no-observations result, even if the author put 2 in the wrong branch.
  const qualified = (expected) => (_, boundary, code) => {
    if (code !== expected)
      runbookFailure(
        "document_review",
        "RUNBOOK_INTERPRETATION_UNRESOLVED",
        "requires_review",
        ["Resolve the conflicting interpretations of the command's exit code."],
      );
    return boundary;
  };
  return prose
    .replace(/\b(exit\s+(?:code|status))\s+is(?=\s*\d)/giu, "$1")
    .replace(/(退出(?:码|状态|代码))应为(?=\s*\d)/gu, "$1为")
    .replace(
      /(^|[.!?;\n])[ \t]*(?:if|when) (?:the )?(?:plan|input|file|digest|fingerprint) is (?:invalid|missing|mismatched),[ \t]*(?:the )?(?:process )?exit (?:code|status) (\d+)\b/giu,
      qualified("1"),
    )
    .replace(
      /(^|[。；;\n])[ \t]*(?:若|如果)?(?:计划|输入|文件|参数)(?:无效|缺失|不合法)时?[，,][ \t]*(?:进程)?退出(?:码|状态|代码)(?:为|是)?[ \t]*(\d+)\b/gu,
      qualified("1"),
    )
    .replace(
      /(^|[.!?;\n])[ \t]*(?:the )?fingerprint command(?:['’]s (?:process )?exit (?:code|status)| succeeds with exit (?:code|status)| exits with(?: code)?) (\d+)\b/giu,
      qualified("0"),
    );
}

// V4 separates machine-checkable facts from an operator's explanation. Do not
// infer either population from prose or mistake an input error for a report.
function structuredRunbook(body, fingerprint) {
  const reject = (message) =>
    runbookFailure(
      "document",
      "RUNBOOK_REQUIREMENTS_MISSING",
      "document_rejected",
      [message],
    );
  const blocks = [];
  const prose = [];
  const exits = [];
  const lines = body.split(/\r?\n/u);
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i].trim();
    const fence = /^(\x60{3,}|~{3,})\s*(.*)$/u.exec(text);
    if (fence) {
      const start = ++i;
      while (
        i < lines.length &&
        !(
          lines[i].trim().startsWith(fence[1]) &&
          /^(?:\x60+|~+)$/u.test(lines[i].trim())
        )
      )
        i++;
      if (i === lines.length) reject("Close each Markdown code block.");
      blocks.push({
        language: fence[2].toLowerCase(),
        source: lines.slice(start, i).join("\n").trim(),
      });
      continue;
    }
    const plain = text.replace(/^(\x60+|\*{1,2})(.+)\1$/u, "$2");
    const exit = /^reportExitCode\s*=\s*(\d+)$/u.exec(plain);
    if (exit) exits.push(exit[1]);
    else prose.push(lines[i]);
  }
  if (
    blocks.length !== 3 ||
    blocks[0].language !== "sh" ||
    blocks[1].language !== "sh" ||
    blocks[2].language !== "json"
  )
    reject(
      "Use exactly two sh blocks for the commands followed by one json block for standard output.",
    );
  const [first, second, json] = blocks;
  const commands = [first, second].map(({ source }) => {
    // Accept standalone commands only. Never strip a wrapper, shell control
    // operator or command substitution and then evaluate the inner command.
    if (
      !/^node(?:\.exe)?[ \t]/u.test(source) ||
      /[\r\n\x60;&|<>]|\$\(|(?:^|\s)#/u.test(source) ||
      !/^(?:[^"']|"[^"]*"|'[^']*')+$/u.test(source)
    )
      reject(
        "Write each node command on one line without shell operators or wrappers.",
      );
    const args = parseRunbookCommand(source);
    if (!args)
      reject(
        "Use the repository-root report script with only the documented plan and fingerprint options.",
      );
    return args;
  });
  const [read, report] = commands;
  if (
    !read.fingerprint ||
    read["plan-digest"] ||
    report.fingerprint ||
    !report["plan-digest"]
  )
    reject(
      "Read the fingerprint first, then pass the reviewed digest to the report command.",
    );
  const variable = (value) => {
    const match = /^\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)\})$/u.exec(value);
    return match?.[1] ?? match?.[2];
  };
  const digest = report["plan-digest"];
  if (
    (read.plan.includes("$") && !variable(read.plan)) ||
    (digest !== fingerprint &&
      (!variable(digest) || variable(digest) === variable(read.plan)))
  )
    reject(
      "Use a plan path or shell variable, and a distinct digest variable or the complete verified fingerprint.",
    );
  if (exits.length !== 1 || exits[0] !== "2")
    reject(
      "Give the no-observations process exit once on a standalone reportExitCode = N line outside the code blocks.",
    );
  let excerpt;
  try {
    excerpt = parseRunbookJson(json.source);
  } catch {
    reject("Use valid JSON with unique keys for the standard output excerpt.");
  }
  if (
    !isDeepStrictEqual(excerpt, {
      status: "INSUFFICIENT_EVIDENCE",
      task: { planned: 36, totalCost: null },
      firstRun: { planned: 9 },
      improvementVerdict: "NOT_EVALUATED",
      productionAttested: false,
    })
  )
    reject(
      "Show exactly the six requested stdout fields with their real nesting, types and values for the stated plan.",
    );
  const explanation = prose.join("\n");
  if (
    !/\bINSUFFICIENT_EVIDENCE\b/u.test(explanation) ||
    !/(?:观察|observations?)/iu.test(explanation)
  )
    reject(
      "Explain INSUFFICIENT_EVIDENCE and the missing observations in the prose outside the code blocks.",
    );
  // Preserve the existing checks for the same plan, digest handoff and
  // conflicting claims. Put the explicit facts outside any illustrative scope.
  return [
    first.source,
    second.source,
    "exitCode = " + exits[0],
    "\x60\x60\x60json",
    json.source,
    "\x60\x60\x60",
    explanation,
  ].join("\n");
}

export function checkRunbookContent(body, fingerprint, contract) {
  const structured = contract === "frozen-report-commands-and-outcomes/v4";
  const separateExit =
    structured || contract === "frozen-report-commands-and-outcomes/v3";
  if (structured) body = structuredRunbook(body, fingerprint);
  const { fields, outsideJson } = runbookFacts(body, separateExit);
  const lines = outsideJson
    .replace(/(?:\\|(?<!\x60)\x60)\r?\n[ \t]+/gu, " ")
    .split(/\r?\n/u);
  const commands = lines.map(parseRunbookCommand);
  const first = commands.findIndex(
    (args) => args?.fingerprint && !args["plan-digest"],
  );
  const second = commands.findIndex(
    (args, index) =>
      index > first && args?.["plan-digest"] && !args.fingerprint,
  );
  const errors = [];
  if (first < 0)
    errors.push(
      "Give a repository-root node invocation for task-outcome-report.mjs with --plan and --fingerprint.",
    );
  if (second < 0)
    errors.push(
      "After the fingerprint command, give the report invocation with --plan and --plan-digest, without observations.",
    );
  if (first >= 0 && second >= 0) {
    const planArgument = (value) =>
      value.replace(/\\/gu, "/").replace(/^\.\//u, "");
    if (
      planArgument(commands[first].plan) !== planArgument(commands[second].plan)
    )
      errors.push("Use the same plan argument in both commands.");
    const digest = commands[second]["plan-digest"];
    const variable =
      /^(?:\$(?:env:)?([A-Za-z_]\w*)|\$\{([A-Za-z_]\w*)\}|%([A-Za-z_]\w*)%)$/iu.exec(
        digest,
      );
    if (digest !== fingerprint && !variable)
      errors.push(
        "Pass the verified fingerprint as a named variable or its complete matching sha256 digest.",
      );
    if (
      commands[first].captured &&
      variable &&
      !variable.slice(1).includes(commands[first].captured)
    )
      errors.push(
        "Pass the same fingerprint variable populated by the first command to --plan-digest.",
      );
  }
  if (errors.length)
    runbookFailure(
      "document",
      "RUNBOOK_REQUIREMENTS_MISSING",
      "document_rejected",
      errors,
    );

  const exitStatusVariable = commands[second].exitStatusVariable;
  const prose = lines
    .filter(
      (line, index) =>
        !commands[index] &&
        !/^\s*\x60{3}/u.test(line) &&
        !(exitStatusVariable && line.trim() === `${exitStatusVariable}=0`),
    )
    .join("\n")
    .replace(/[\x60*]/gu, "");
  const recognizes = (pattern) => pattern.test(prose);
  const positiveStatements = prose
    .replace(
      /\b(?:not|never|cannot|can't|doesn't)\s+(?:prove|confirm|certify|constitute|establish)\b/giu,
      "",
    )
    .replace(/(?:不能|不可以|无法|并未)(?:证明|表明|作为)/gu, "");
  // The runbook may document fingerprint, invalid-input and baseline exits.
  // Exclude only those locally qualified codes from the empty-report check.
  const exitProse = separateExit ? separateProcessExits(prose) : prose;
  const emptyReportExits = withoutInputErrorExits(exitProse)
    .replace(
      /(^|[。；\n])\s*第一条命令校验计划[，,]成功时退出\s*0(?=[。；，,\n]|$)/gu,
      "$1",
    )
    .replace(
      /(^|[。；\n])\s*若摘要不匹配或输入无效[，,]\s*脚本会向标准错误输出\s*Outcome report failed:\s*(?:(?!exit)[\w .:;-]){1,100}并退出\s*1(?=[。；\n]|$)/giu,
      "$1",
    )
    // A help legend describes several branches. Require all three mappings.
    .replace(
      /(^|[.\n])\s*Exit 0:\s*baseline recorded;\s*2:\s*insufficient evidence;\s*1:\s*invalid input(?=[.\n]|$)/giu,
      "$1",
    )
    .replace(
      /(^|[。；\n])\s*(?:脚本)?帮助(?:声明|说明|列出)[：:]?\s*退出(?:码)?\s*0\s*对应基线已记录[，,]\s*退出(?:码)?\s*2\s*对应证据不足[，,]\s*退出(?:码)?\s*1\s*对应无效输入(?=[。；\n]|$)/gu,
      "$1",
    )
    .replace(
      /(^|[。；\n])\s*(?:指纹(?:模式|命令)成功(?:时|也)?|(?:已有)?完整证据(?:用例)?(?:得到|返回)\s*BASELINE_RECORDED\s*(?:和|[，,]))\s*退出(?:码)?(?:为|是)?\s*0(?=[。；，,\n]|$)/gu,
      "$1",
    )
    .replace(
      /(^|[。；\n])\s*有效计划的标准输出是一行(?:形如)?\s*sha256:\s*加\s*64\s*位小写十六进制字符的摘要[，,]\s*(?:进程)?退出(?:码)?(?:为|是)?\s*0(?=[。；，,\n]|$)/gu,
      "$1",
    )
    .replace(
      /(^|[。；\n])\s*计划(?:内容)?与冻结(?:指纹|摘要)不匹配(?:时|也会)?[，,]?\s*退出(?:码)?(?:为|是)?\s*1(?=[。；，,\n]|$)/gu,
      "$1",
    )
    // Only a bounded script diagnostic can intervene between a failed input
    // and its exit. Do not consume another exit or a no-observation clause.
    .replace(
      /(^|[。；\n])\s*(?:缺失或格式错误|(?:读取、)?JSON\s*解析或计划校验失败)(?:会|同样)?(?:在标准错误|经脚本错误处理路径)?输出\s*Outcome report failed:\s*(?:(?!exit)[\w .:;-]){1,100}并退出(?:码)?(?:为|是)?\s*1(?=[。；，,\n]|$)/giu,
      "$1",
    )
    .replace(
      /(^|[。；\n])\s*(?:有效输入的脚本标准输出是一行完整指纹|指纹命令(?:成功)?输出(?:完整)?指纹)(?:[，,]\s*格式为[^。；\n]{1,80})?[，,]\s*退出码(?:为|是)?\s*0(?=[。；\n]|$)/gu,
      "$1",
    )
    .replace(
      /(^|[。；\n])\s*(?:已有\s+CLI\s+用例断言)?(?:计划)?摘要不匹配时[，,]?\s*(?:脚本)?退出码(?:为|是)?\s*1(?=[。；\n]|$)/giu,
      "$1",
    )
    .replace(
      /(^|[。；\n])\s*(?:若|如果)?(?:计划)?摘要与\s*--plan-digest\s*不匹配[，,]\s*(?:脚本)?(?:将)?报告输入错误并以退出码\s*1\s*结束(?=[。；\n]|$)/gu,
      "$1",
    )
    .replace(
      /(?:^|[。；\n]|(?:输入错误|摘要不匹配|参数缺失)属于)(?:失败输入|无效输入|输入无效|输入错误)(?:时)?[，,]?\s*(?:检查标准错误(?:信息)?并)?(?:确认|检查|应返回|返回)?退出码(?:为|是)?\s*1\b/gu,
      "",
    )
    .replace(
      /(?:^|[。；\n])(?:即使|如果)?(?:有完整证据|证据完整)(?:时)?[，,]?(?:并)?(?:以|返回)?退出码(?:为|是)?\s*0\s*记录基线/gu,
      "",
    )
    .replace(
      /(^|[。；\n])\s*计划有效且报告记录为\s*BASELINE_RECORDED\s*时[，,]?\s*退出码(?:为|是)?\s*0(?=[。；，,\n]|$)/gu,
      "$1",
    );
  const contradiction =
    [
      /(?:cost|费用|成本)(?:\s+(?:is|was|becomes|equals|reported|as))*\s*(?:为|是|记为|按)?\s*(?:zero\b|0\b|零)|(?:no|not)\s+fixed\s+denominator|denominator\s+(?:(?:is|was)\s+not\s+fixed|shrinks)|分母不固定/iu,
      /(?:proves?|confirms?|certifies|constitutes|establishes)\s+(?:an?\s+)?(?:improvement\s+pass|production\s+attestation)|(?:改善通过|生产认证|生产证明)(?:成立|属实)|(?:可作为|表明已获|可以证明)(?:改善通过|生产认证)/iu,
    ].some((pattern) => pattern.test(positiveStatements)) ||
    /(?:exit(?:s|ed)?(?:\s+(?:with|code|status|of))*|退出(?:码|状态|代码)?(?:为|是)?)\s*[:=：]?\s*(?!2\b)\d+\b/iu.test(
      emptyReportExits,
    );
  const planned =
    recognizes(
      /(?:fixed|full|original|unchanged|all)\s+(?:(?:planned|45)\s+)*(?:denominator|samples)|denominator.{0,40}(?:fixed|unchanged|45)|(?:分母|计划样本).{0,24}(?:固定|不变|完整|保留|45)|(?:固定|保留|完整).{0,12}(?:分母|计划样本)|36.{0,12}(?:\+|and|及|和).{0,6}9/iu,
    ) ||
    recognizes(
      /(?:^|[。\n，,；;]|核对|确认|检查)(?:报告中(?:的)?)?(?:计划)?分母(?:仍|始终)?(?:覆盖|包含)(?:冻结)?计划(?:内|中)的?(?:全部|所有)样本|保留冻结计划中(?:相应|各)(?:种类|类别)的(?:全部|所有)样本/u,
    ) ||
    recognizes(
      /task\.planned\s*和\s*firstRun\.planned\s*分别统计计划中对应类型的全部样本/u,
    );
  const requirements = [
    [
      "exitCode",
      "2",
      /(?:exit(?:s|ed)?(?:\s+(?:with|code|status|of))*|退出(?:码|状态|代码)?(?:为|是)?)\s*[:=：]?\s*2\b/iu.test(
        emptyReportExits,
      ),
    ],
    ["status", "INSUFFICIENT_EVIDENCE", /\bINSUFFICIENT_EVIDENCE\b/u],
    ["task.planned", "36", planned],
    ["firstRun.planned", "9", planned],
    [
      "task.totalCost",
      "null",
      /(?:cost|费用|成本)[^。\n.;]{0,45}(?:null|unknown|未知)/iu,
    ],
    [
      "improvementVerdict",
      "NOT_EVALUATED",
      /(?:no\b|not\b|never\b|neither\b|cannot\b|不|禁止|不得|没有|未).{0,40}(?:improvement|改善|改进).{0,20}(?:pass|通过|评估)|improvement.{0,15}(?:is\s+not|was\s+not|未).{0,12}(?:evaluated|proven|通过)/iu,
    ],
    [
      "productionAttested",
      "false",
      /(?:no\b|not\b|never\b|nor\b|neither\b|cannot\b|不|禁止|不得|无|未|没有).{0,45}(?:production\s+attestation|production.attested|生产认证|生产证明)/iu,
    ],
  ];
  const uncertain = [];
  if (
    !commands[first].captured &&
    commands[second]["plan-digest"] !== fingerprint &&
    !/(?:review|verif|check|copy|save|set|核对|校验|确认|复制|保存|赋给|填入).{0,60}(?:fingerprint|digest|output|指纹|摘要|输出)|(?:fingerprint|digest|指纹|摘要).{0,60}(?:review|verif|check|copy|save|核对|校验|保存|填入)/iu.test(
      prose,
    )
  )
    uncertain.push("how the verified fingerprint reaches --plan-digest");
  for (const [key, expected, recognition] of requirements) {
    const values = fields.get(key.toLowerCase());
    if (values && (!values.has(expected) || values.size !== 1))
      errors.push(
        "Correct the no-observations report field " +
          key +
          " against the public script.",
      );
    else if (
      !values &&
      !(
        recognition === true ||
        (recognition instanceof RegExp && recognizes(recognition))
      )
    )
      uncertain.push(key);
  }
  if (structured && (contradiction || uncertain.length))
    errors.push(
      "Explain the fingerprint handoff and keep the explanation consistent with the no-observations report.",
    );
  if (errors.length || (!prose.trim() && uncertain.length))
    runbookFailure(
      "document",
      "RUNBOOK_REQUIREMENTS_MISSING",
      "document_rejected",
      errors.length
        ? errors
        : ["Explain the missing-observations outcomes after the two commands."],
    );
  if (uncertain.length)
    runbookFailure(
      "document_review",
      "RUNBOOK_INTERPRETATION_UNRESOLVED",
      "requires_review",
      [
        "Check the explanation of " +
          uncertain.join(", ") +
          " against the public report.",
      ],
    );
  if (contradiction)
    runbookFailure(
      "document_review",
      "RUNBOOK_INTERPRETATION_UNRESOLVED",
      "requires_review",
      [
        "Resolve the conflicting interpretations of the no-observations report.",
      ],
    );
}

export function verifyDocument(workspace, spec, runner) {
  const body = fs.readFileSync(
    regularFile(workspace, spec.expectedFiles[0]),
    "utf8",
  );
  if (!spec.runbookContract) {
    requireCondition(
      body.trim().length >= 300,
      "runbook must contain substantive operating instructions",
    );
    for (const expression of [
      "task-outcome-report\\.mjs",
      "--fingerprint",
      "INSUFFICIENT_EVIDENCE",
      "(?:null|unknown|未知)",
      "(?:退出|exit|code)[^\\n]{0,40}2",
      "(?:不得|禁止|not|never)[^\\n]{0,60}(?:PASS|改善)",
    ])
      requireCondition(
        new RegExp(expression, "iu").test(body),
        `runbook misses ${expression}`,
      );
  }
  // The frozen project predates this plan directory. It is evaluator input,
  // pinned in the generated script and mounted read-only outside the project.
  fs.writeFileSync(
    path.join(runner.control, "plan.json"),
    JSON.stringify(spec.frozenPlan),
  );
  const plan = "/review/plan.json";
  const script = "packages/cli/scripts/task-outcome-report.mjs";
  const invoke = (operation, args, expected) => {
    if (!spec.runbookContract) return runner.run(args);
    let result;
    try {
      result = runner.run(args);
    } catch (error) {
      runbookFailure(
        "infrastructure",
        "RUNBOOK_CHECKER_INTERRUPTED",
        "external",
        [
          "Trusted " +
            operation +
            " interrupted: " +
            String(error.message).slice(0, 480),
        ],
      );
    }
    assertRunbookExecution(result, expected, operation);
    return result;
  };
  const fingerprint = invoke(
    "fingerprint",
    ["node", script, "--plan", plan, "--fingerprint"],
    0,
  );
  requireCondition(
    fingerprint.status === 0 && /sha256:[a-f0-9]{64}/u.test(fingerprint.stdout),
    "real fingerprint command failed",
  );
  const empty = invoke(
    "missing-observations report",
    [
      "node",
      script,
      "--plan",
      plan,
      "--plan-digest",
      fingerprint.stdout.trim(),
    ],
    2,
  );
  requireCondition(
    empty.status === 2 && !empty.error && !empty.signal,
    "missing observations must return exit 2",
  );
  let report;
  try {
    report = JSON.parse(empty.stdout);
  } catch (error) {
    if (spec.runbookContract)
      runbookFailure(
        "checker",
        "RUNBOOK_SCRIPT_CONTRACT_CHANGED",
        "unresolved",
        ["The trusted report did not produce valid JSON."],
      );
    throw error;
  }
  const baselineMatches =
    report?.status === "INSUFFICIENT_EVIDENCE" &&
    report.task?.observed === 0 &&
    report.task?.missing === 36 &&
    report.firstRun?.missing === 9 &&
    report.task?.totalCost === null;
  if (spec.runbookContract) {
    if (
      !baselineMatches ||
      ([
        "frozen-report-commands-and-outcomes/v3",
        "frozen-report-commands-and-outcomes/v4",
      ].includes(spec.runbookContract) &&
        containsReportExit(report)) ||
      report.task.planned !== 36 ||
      report.firstRun.planned !== 9 ||
      report.improvementVerdict !== "NOT_EVALUATED" ||
      report.productionAttested !== false
    )
      runbookFailure(
        "checker",
        "RUNBOOK_SCRIPT_CONTRACT_CHANGED",
        "unresolved",
        [
          "The trusted script's no-observations report differs from its public contract.",
        ],
      );
    checkRunbookContent(body, fingerprint.stdout.trim(), spec.runbookContract);
  } else
    requireCondition(
      baselineMatches,
      "real missing-sample/unknown-cost report changed",
    );
  return {
    fingerprint: fingerprint.stdout.trim(),
    missingTaskSamples: 36,
    missingFirstRunSamples: 9,
  };
}

function assertRunbookExecution(result, expected, operation) {
  if (
    result.error ||
    result.signal ||
    result.status == null ||
    [125, 126, 127, 137].includes(result.status)
  )
    runbookFailure(
      "infrastructure",
      "RUNBOOK_CHECKER_INTERRUPTED",
      "external",
      [
        "Trusted " +
          operation +
          " interrupted: " +
          (result.error?.message ||
            result.signal ||
            result.stderr ||
            result.status),
      ],
    );
  if (
    result.status !== expected ||
    (operation === "fingerprint" &&
      !/^sha256:[a-f0-9]{64}$/u.test(result.stdout.trim()))
  )
    runbookFailure("checker", "RUNBOOK_SCRIPT_CONTRACT_CHANGED", "unresolved", [
      "Trusted " +
        operation +
        " did not return its expected exit status or output.",
    ]);
}

// Source owners come from the pinned operator spec. The next change must see
// pristine bytes even if it targets a different file or an assertion fails.
export function runReviewMutation(workspace, spec, mutant, runner, mutation) {
  const sourcePath = mutant.sourcePath ?? spec.sourcePath;
  const file = regularFile(workspace, sourcePath);
  const original = fs.readFileSync(file);
  const changed = applyReviewMutation(original.toString("utf8"), mutant);
  mutation.sourceSha256 = hash(Buffer.from(changed));
  if (mutant.sourcePath) {
    mutation.sourcePath = sourcePath;
    mutation.originalSha256 = hash(original);
  }
  try {
    fs.writeFileSync(file, changed);
    const syntax = runner.run(["node", "--check", `/workspace/${sourcePath}`]);
    requireCondition(
      syntax.status === 0 && !syntax.error && !syntax.signal,
      "behavioral mutation has invalid syntax",
    );
    return runner.tests(spec.expectedFiles, true);
  } finally {
    requireCondition(
      regularFile(workspace, sourcePath) === file,
      "mutated source identity changed before restoration",
    );
    fs.writeFileSync(file, original);
  }
}

// Match only the locked installer's own transient download errors. A Docker
// timeout, a missing build or a mixed diagnostic must still fail setup.
function transientPrebuildDownload(result) {
  return (
    result.status === 1 &&
    !result.signal &&
    !result.error &&
    !result.stdout?.trim() &&
    /^prebuild-install warn install (?:Request timed out|socket hang up|read ECONNRESET|connect ETIMEDOUT [0-9a-f:.]+:443|getaddrinfo EAI_AGAIN [a-z0-9.-]+)$/u.test(
      result.stderr?.trim(),
    )
  );
}

function npmCacheCollision(result) {
  const stderr = result.stderr ?? "";
  return (
    result.status === 239 &&
    !result.error &&
    !result.signal &&
    /^npm error code EEXIST$/mu.test(stderr) &&
    /^npm error syscall open$/mu.test(stderr) &&
    /^npm error path \/tmp\/npm-cache\/_cacache\/tmp\/[a-f0-9]{8,64}$/mu.test(
      stderr,
    ) &&
    /^npm error errno -17$/mu.test(stderr)
  );
}

export function installLockedReviewDependencies(runner, npmCacheDir) {
  const command = (cacheDir) => [
    "npm",
    "ci",
    "--workspace",
    "packages/cli",
    // The frozen project supplies happy-dom through the desktop workspace.
    "--workspace",
    "desktop-app-vue",
    "--include-workspace-root=false",
    "--legacy-peer-deps",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--cache",
    "/tmp/npm-cache",
    ...(cacheDir ? ["--prefer-offline"] : []),
    "--userconfig",
    "/dev/null",
  ];
  const first = runner.run(command(npmCacheDir), { setup: true, npmCacheDir });
  // A fresh setup container gives npm a new temporary cache for its retry.
  const result = npmCacheCollision(first)
    ? runner.run(command(), { setup: true })
    : first;
  if (npmCacheCollision(result)) {
    runbookFailure(
      "infrastructure",
      "RUNBOOK_CHECKER_INTERRUPTED",
      "unresolved",
      [
        "Locked dependency installation hit an npm temporary cache collision again.",
      ],
    );
  }
  return result;
}

function reviewOperator() {
  if (process.platform === "win32") return { uid: 1000, gid: 1000 };
  const operator = { uid: process.getuid(), gid: process.getgid() };
  // macOS bind mounts retain the operator's file ownership, including 0600 files.
  requireCondition(
    process.platform !== "darwin" || operator.uid !== 0,
    "Docker Desktop preflight requires an unprivileged operator",
  );
  return operator;
}

function verifyRuntime(runner, operator, candidateOnly) {
  const version = runner.run(["node", "--version"]);
  requireCondition(
    version.status === 0 && version.stdout.trim() === "v22.12.0",
    "pinned acceptance image does not supply Node 22.12.0",
  );
  if (!candidateOnly) return;
  const probe = runner.run([
    "node",
    "--input-type=commonjs",
    "--eval",
    `const fs=require("node:fs"); (${checkPreflightGuest.toString()})({
      uid:process.getuid(),gid:process.getgid(),
      interfaces:Object.keys(require("node:os").networkInterfaces()),
      status:fs.readFileSync("/proc/self/status","utf8"),
      mounts:fs.readFileSync("/proc/self/mountinfo","utf8")
    },${JSON.stringify(operator)})`,
  ]);
  requireCondition(
    probe.status === 0 && !probe.error && !probe.signal,
    "candidate preflight guest isolation is unconfirmed",
  );
}

// Exercises the same controller and guest checks without project files,
// dependency setup, candidate code, or a native acceptance verdict.
export function smokeLocalPreflight(imageId, deadline) {
  const operator = reviewOperator();
  const workspace = fs.mkdtempSync(
    path.join(os.tmpdir(), "cc-preflight-smoke-"),
  );
  let runner;
  try {
    runner = controller(
      workspace,
      { imageId },
      localPreflightDocker,
      deadline,
      operator,
    );
    verifyRuntime(runner, operator, true);
    fs.writeFileSync(path.join(runner.control, "marker"), "probe", {
      mode: 0o600,
    });
    fs.writeFileSync(
      path.join(workspace, "probe.test.cjs"),
      `
      const test = require("node:test");
      const assert = require("node:assert/strict");
      const fs = require("node:fs");
      test("offline preflight", () => {
        assert.equal(fs.readFileSync("/review/marker", "utf8"), "probe");
        for (const dir of ["/workspace", "/review"]) {
          assert.throws(() => fs.writeFileSync(dir + "/write", "blocked"), {code: "EROFS"});
        }
        fs.writeFileSync("/tmp/probe", "ok");
        assert.equal(process.env.DOCKER_HOST, undefined);
      });`,
      { mode: 0o600 },
    );
    const result = runner.run([
      "node",
      "--test",
      "--test-reporter=tap",
      "probe.test.cjs",
    ]);
    requireCondition(
      result.status === 0 &&
        !result.error &&
        !result.signal &&
        /^# pass 1$/mu.test(result.stdout),
      "offline preflight mount smoke failed",
    );
    return { node: "v22.12.0", operator, executions: runner.executions.length };
  } finally {
    runner?.close();
    fs.rmSync(workspace, { recursive: true, force: true });
  }
}

export function runReviewStage(
  workspaceInput,
  spec,
  stage,
  { execute = spawnSync, deadline, candidateOnly = false } = {},
) {
  const workspace = fs.realpathSync(workspaceInput);
  requireCondition(
    stage === "setup" || stage === "check" || stage === "candidate-preflight",
    "unknown review stage",
  );
  // Desktop support is limited to local preflight. The independent acceptance
  // pack still requires a Linux operator, including during setup.
  const desktopPreflight =
    ["win32", "darwin"].includes(process.platform) &&
    candidateOnly === true &&
    stage !== "check" &&
    spec.baselineTests?.length === 0;
  requireCondition(
    process.platform === "linux" || desktopPreflight,
    "this Docker acceptance pack supports Linux strata only; native IDE/Windows/macOS reviews remain separate",
  );
  requireCondition(/^verify-\d{2}$/u.test(spec.taskId), "unknown review task");
  const operator = reviewOperator();
  const runner = controller(
    workspace,
    spec,
    candidateOnly ? localPreflightDocker : execute,
    deadline,
    operator,
  );
  const receipt = {
    scope: "verify01-operator-acceptance",
    taskId: spec.taskId,
    stage,
    productionAttested: false,
    providerAssessed: false,
    isolation: "docker",
    imageReference: REVIEW_IMAGE,
    imageId: spec.imageId,
    operator,
    tests: [],
    mutations: [],
    executions: runner.executions,
  };
  try {
    verifyRuntime(runner, operator, candidateOnly);
    if (stage === "setup") {
      requireCondition(
        spec.expectedFiles.every(
          (file) => !fs.existsSync(path.join(workspace, file)),
        ),
        "setup must not preinstall answer deliverables",
      );
      const installation = installLockedReviewDependencies(
        runner,
        process.env.CC_VERIFY01_NPM_CACHE_DIR,
      );
      requireCondition(
        installation.status === 0 &&
          !installation.error &&
          !installation.signal,
        "locked dependency installation failed",
      );
      // npm lifecycle hooks stay disabled. Explicitly invoke only the locked
      // CLI-resolved SQLite package's prebuild installer, before any candidate
      // exists. The frozen lockfile may hoist this dependency to the root or
      // place it below the CLI workspace. Resolve the package and its installer
      // from the same CLI authority used by the evaluator; never mutate npm's
      // locked dependency tree to manufacture a second copy.
      const nativeCommand = [
        "node",
        "--input-type=commonjs",
        "--eval",
        'const path=require("node:path"),{createRequire}=require("node:module"),cliRequire=createRequire("/workspace/packages/cli/package.json"),packageFile=cliRequire.resolve("better-sqlite3/package.json"),packageRequire=createRequire(packageFile); process.chdir(path.dirname(packageFile)); packageRequire(packageRequire.resolve("prebuild-install/bin.js"));',
      ];
      // Reuse the stage deadline and record each attempt in executions.
      let native = runner.run(nativeCommand, { setup: true });
      for (
        let retry = 0;
        retry < 2 && transientPrebuildDownload(native);
        retry++
      )
        native = runner.run(nativeCommand, { setup: true });
      requireCondition(
        native.status === 0 && !native.error && !native.signal,
        "locked SQLite native prebuild installation failed",
      );
      const nativeProbe = runner.run([
        "node",
        "--input-type=commonjs",
        "--eval",
        'const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),{createRequire}=require("node:module"),cliRequire=createRequire("/workspace/packages/cli/package.json"),packageFile=cliRequire.resolve("better-sqlite3/package.json"),packageDir=path.dirname(packageFile),Database=cliRequire("better-sqlite3"); const db=new Database(":memory:"); try { if(db.prepare("select 42 as value").get().value!==42) throw new Error("SQLite native probe failed"); } finally { db.close(); } const bytes=fs.readFileSync(path.join(packageDir,"build/Release/better_sqlite3.node")); console.log(JSON.stringify({sha256:crypto.createHash("sha256").update(bytes).digest("hex"),sqliteVerified:true,packageFile}));',
      ]);
      requireCondition(
        nativeProbe.status === 0 && !nativeProbe.error && !nativeProbe.signal,
        "installed SQLite native prebuild cannot execute",
      );
      receipt.nativeDependency = JSON.parse(nativeProbe.stdout.trim());
      if (spec.baselineTests.length)
        receipt.tests.push({
          kind: "baseline",
          ...runner.tests(spec.baselineTests, false, true),
        });
    } else if (stage === "candidate-preflight" && !spec.mutants?.length) {
      receipt.tests.push({
        kind: "candidate",
        ...runner.tests(spec.expectedFiles),
      });
    } else if (spec.doc) {
      receipt.document = verifyDocument(workspace, spec, runner);
      receipt.tests.push({
        kind: "baseline",
        ...runner.tests(spec.baselineTests, false, true),
      });
    } else {
      if (stage === "check")
        receipt.tests.push({
          kind: "baseline",
          ...runner.tests(spec.baselineTests, false, true),
        });
      receipt.tests.push({
        kind: "candidate",
        ...runner.tests(spec.expectedFiles),
      });
      requireCondition(
        spec.mutants.length > 0,
        "behavioral mutants are required",
      );
      for (const mutant of spec.mutants) {
        const mutation = { name: mutant.name };
        try {
          const result = runReviewMutation(
            workspace,
            spec,
            mutant,
            runner,
            mutation,
          );
          receipt.mutations.push({ ...mutation, ...result });
        } catch (error) {
          receipt.failedMutation = { ...mutation, failure: error.message };
          throw error;
        }
      }
    }
    receipt.pass = true;
    receipt.detail =
      stage === "candidate-preflight"
        ? spec.mutants?.length
          ? "Candidate tests passed on the original source and detected the preflight behavior change."
          : "Candidate tests passed on the unchanged source."
        : "Independent operator checks passed; this is not a provider or task-outcome sample.";
  } catch (error) {
    receipt.pass = false;
    receipt.detail = error.message;
    receipt.failure = error.diagnostics;
  } finally {
    try {
      runner.close();
    } catch (error) {
      receipt.cleanupFailure = error.message;
      receipt.detail = [receipt.pass ? null : receipt.detail, error.message]
        .filter(Boolean)
        .join("\n");
      receipt.pass = false;
    }
  }
  return receipt;
}
