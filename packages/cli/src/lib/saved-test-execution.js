import path from "node:path";
import { redactSecrets } from "./secret-scan.js";

function reportedTests(output) {
  try {
    const result = JSON.parse(output);
    const { numPassedTests, numFailedTests } = result;
    const suites = Array.isArray(result.testResults) ? result.testResults : [];
    const failures = [
      result.numFailedTestSuites,
      result.numRuntimeErrorTestSuites,
    ];
    const rejected =
      result.success === false ||
      failures.some((n) => Number.isSafeInteger(n) && n > 0) ||
      suites.some(
        (s) =>
          s?.status === "failed" ||
          (Array.isArray(s?.assertionResults) &&
            s.assertionResults.some((a) => a?.status === "failed")),
      );
    if (
      Number.isSafeInteger(numPassedTests) &&
      numPassedTests >= 0 &&
      Number.isSafeInteger(numFailedTests) &&
      numFailedTests >= 0 &&
      Number.isSafeInteger(numPassedTests + numFailedTests)
    ) {
      return {
        suites,
        rejected,
        ambiguous:
          (result.testResults !== undefined &&
            !Array.isArray(result.testResults)) ||
          suites.reduce(
            (total, suite) =>
              total +
              (Array.isArray(suite?.assertionResults)
                ? suite.assertionResults.filter((a) => a?.status === "passed")
                    .length
                : 0),
            0,
          ) > numPassedTests ||
          (result.success !== undefined &&
            typeof result.success !== "boolean") ||
          failures.some(
            (n) => n !== undefined && (!Number.isSafeInteger(n) || n < 0),
          ) ||
          (result.numTotalTests !== undefined &&
            (!Number.isSafeInteger(result.numTotalTests) ||
              result.numTotalTests < numPassedTests + numFailedTests)),
        executed: numPassedTests + numFailedTests,
        failed: numFailedTests,
        loadFailures:
          Number.isSafeInteger(result.numRuntimeErrorTestSuites) &&
          result.numRuntimeErrorTestSuites >= 0
            ? result.numRuntimeErrorTestSuites
            : null,
      };
    }
    // A suite can fail before the reporter has any assertion totals.
    if (
      rejected ||
      (Number.isSafeInteger(numFailedTests) && numFailedTests > 0)
    )
      return { rejected: true };
  } catch {
    // Node's default test reporter emits a top-level TAP summary.
  }
  if (!output.startsWith("TAP version ")) return null;
  // Wrappers can hide a failing exit or concatenate multiple TAP streams.
  // Never let a later green summary replace a failure in the first stream.
  const lines = output.trimEnd().split(/\r?\n/u);
  const rejected = lines.some((line) =>
    /^# (?:fail|cancelled) [1-9]\d*$/u.test(line),
  );
  const invalid = rejected ? { rejected: true } : null;
  const fields = new Map();
  for (const line of lines) {
    const match =
      /^# (tests|suites|pass|fail|cancelled|skipped|todo)\b(.*)$/u.exec(line);
    if (!match) continue;
    const [, key, raw] = match;
    if (
      fields.has(key) ||
      !/^ \d+$/u.test(raw) ||
      !Number.isSafeInteger(Number(raw))
    )
      return invalid;
    fields.set(key, Number(raw));
  }
  if (
    !/^# tests \d+\n# suites \d+\n# pass \d+\n# fail \d+(?:\n|$)/mu.test(
      lines.slice(-12).join("\n"),
    )
  )
    return invalid;
  const total = fields.get("tests"),
    passed = fields.get("pass"),
    failed = fields.get("fail");
  const cancelled = fields.get("cancelled") ?? 0;
  const accounted =
    passed +
    failed +
    cancelled +
    (fields.get("skipped") ?? 0) +
    (fields.get("todo") ?? 0);
  const loadFailures = [
    ...output.matchAll(
      /^( +)failureType: 'testCodeFailure'\r?\n\1exitCode:/gmu,
    ),
  ].length;
  if (accounted !== total || loadFailures > failed) return invalid;
  return {
    ...(cancelled ? { cancelled, rejected: true } : {}),
    executed: passed + failed - loadFailures,
    failed: failed - loadFailures,
    loadFailures,
  };
}

// Compare report names to trusted delivery paths only. Never open a path
// supplied by test output or infer file coverage from a shell command.
function matchTestScope(counts, status, { cwd, files }) {
  const paths = files.map((f) => f.path);
  const covered = [];
  if (status === "passed" && counts?.suites) {
    const suites = new Map();
    for (const suite of counts.suites) {
      if (typeof suite?.name !== "string" || !suite.name) continue;
      const key = path.resolve(cwd, suite.name);
      suites.set(key, suites.has(key) ? null : suite);
    }
    for (const file of paths) {
      const suite = suites.get(path.resolve(cwd, file));
      if (
        suite?.status === "passed" &&
        Array.isArray(suite.assertionResults) &&
        suite.assertionResults.some((a) => a?.status === "passed") &&
        suite.assertionResults.every((a) =>
          ["passed", "pending", "skipped", "todo"].includes(a?.status),
        )
      )
        covered.push(file);
    }
  }
  const missing = paths.filter((p) => !covered.includes(p));
  return {
    version: 1,
    status:
      status === "passed" && (missing.length || !paths.length)
        ? "unverified"
        : status,
    ...(status === "passed" && missing.length
      ? {
          reason: counts?.suites?.length
            ? "target-not-confirmed"
            : "aggregate-only",
        }
      : {}),
    covered,
    missing,
  };
}

// Only expose bounded scalar assertion values. TAP also contains arbitrary
// user data, absolute paths and stacks, which must stay out of this summary.
function tapAssertion(output) {
  if (!output.startsWith("TAP version ")) return null;
  const start = output.search(/^not ok \d+\b/mu);
  if (start < 0) return null;
  const block = output
    .slice(start, start + 4096)
    .split(/\r?\n(?=\S| {2}\.\.\.)/u, 1)[0];
  if (!/^ {2}code: 'ERR_ASSERTION'\r?$/mu.test(block)) return null;
  const pair = block.match(
    /^ {2}expected: (true|false|null|undefined|-?\d{1,9})\r?\n {2}actual: (true|false|null|undefined|-?\d{1,9})\r?$/mu,
  );
  if (!pair) return null;
  return { expected: pair[1], actual: pair[2] };
}

export function summarizeSavedTestExecution(command, result, targets) {
  const exitCode = Number.isSafeInteger(result?.exitCode)
    ? result.exitCode
    : null;
  const output =
    typeof result?.stdout === "string" ? result.stdout.trimStart() : "";
  const counts =
    exitCode !== null && !result?.stdout_truncated
      ? reportedTests(output)
      : null;
  const firstError = [result?.stderr, output]
    .filter((text) => typeof text === "string")
    .flatMap((text) => text.split(/\r?\n/u))
    .map((line) => line.replace(/^\s*#\s+/u, "").trim())
    .find((line) => /^not ok\s|^(?:[\w.]+Error|error|FAIL)\b/iu.test(line));
  const status = executionStatus(result, exitCode, counts);
  const code = result?.policy?.code || result?.code;
  const assertion =
    status === "failed" && !result?.stdout_truncated
      ? tapAssertion(output)
      : null;
  return {
    ...(targets ? { testScope: matchTestScope(counts, status, targets) } : {}),
    ...(assertion ? { assertion } : {}),
    command: redactSecrets(command),
    exitCode,
    ...(counts?.cancelled ? { cancelled: counts.cancelled } : {}),
    executed: counts?.executed ?? null,
    failed: counts?.failed ?? null,
    loadFailures: counts?.loadFailures ?? null,
    ...(typeof code === "string" ? { code } : {}),
    firstError:
      exitCode === 0 && status !== "failed"
        ? null
        : redactSecrets(
            firstError ||
              (exitCode === null
                ? result?.error?.split(/\r?\n/u)[0] ||
                  "The test command did not produce a confirmed process exit."
                : exitCode === 0
                  ? "The test report indicates failure despite a zero exit code."
                  : `The test command exited with status ${exitCode}.`),
          ).slice(0, 360),
    status,
  };
}

function executionStatus(result, exitCode, counts) {
  if (result?.executionOutcome === "completed-cleanup-unknown")
    return "outcome-unknown";
  if (
    result?.policy?.decision === "deny" ||
    result?.approval?.decision === "deny" ||
    result?.shellCommandPolicy?.decision === "deny"
  )
    return "denied";
  if (exitCode === null) return "unavailable";
  if (
    exitCode !== 0 ||
    counts?.rejected ||
    counts?.failed ||
    counts?.loadFailures
  )
    return "failed";
  if (counts?.ambiguous) return "unverified";
  return counts?.executed ? "passed" : "unverified";
}

/** Project only the bounded diagnostic from the saved command's receipt. */
export function savedTestExecutionFeedback({
  status,
  executed,
  firstError,
  assertion,
  failed,
  cancelled,
  loadFailures,
  testScope,
}) {
  if (status === "passed" && testScope?.status === "unverified")
    return (
      "Saved test file attribution unverified. The automatic test command passed (" +
      executed +
      " tests). " +
      (testScope.reason === "aggregate-only"
        ? "The command has already run against this saved revision. Only aggregate counts are available. Do not run the identical command again for file attribution. Unless a change or an explicit request requires another run, summarize the successful command and this reporting limit now."
        : "The suite report did not confirm all changed test files. Check the selected test paths.")
    );
  switch (status) {
    case "passed":
      return `Saved test validation passed. The command reported ${executed} passing test${executed === 1 ? "" : "s"}.`;
    case "failed":
      return (
        "Saved test validation failed. " +
        (Number.isSafeInteger(executed) && Number.isSafeInteger(failed)
          ? executed + " executed, " + failed + " failed. "
          : "") +
        (cancelled ? cancelled + " cancelled. " : "") +
        (assertion
          ? "Expected " +
            assertion.expected +
            ", actual " +
            assertion.actual +
            ". "
          : "") +
        (assertion &&
        Number.isSafeInteger(executed) &&
        !cancelled &&
        failed === 1 &&
        loadFailures === 0 &&
        executed >= 1
          ? "This command already ran on the saved revision. Use this result (" +
            (executed - failed) +
            " passed) and inspect the relevant code. Do not repeat the same command just to confirm the counts or assertion. Run it again if the files or environment change, additional evidence is needed, or the user requests it. "
          : "") +
        "Check whether the failure reveals an implementation defect before changing the test. Respect the authorized edit scope. Diagnostic from the test process: " +
        JSON.stringify(firstError)
      );
    case "denied":
      return "Saved test validation was denied by the execution policy.";
    case "unavailable":
      return "Saved test validation was unavailable. No process exit was confirmed.";
    case "workspace-changed":
      return "Saved test files changed during validation. Re-read the current files before relying on the earlier checks.";
    case "outcome-unknown":
      return "Saved test validation has an unknown outcome because process cleanup was not confirmed.";
    default:
      return executed === 0
        ? "Saved test validation is unverified. The command reported zero tests executed."
        : "Saved test validation is unverified. The test count could not be confirmed.";
  }
}
