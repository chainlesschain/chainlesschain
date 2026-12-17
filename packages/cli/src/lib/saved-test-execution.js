import { redactSecrets } from "./secret-scan.js";

function reportedTests(output) {
  try {
    const result = JSON.parse(output);
    const { numPassedTests, numFailedTests } = result;
    if (
      Number.isSafeInteger(numPassedTests) &&
      numPassedTests >= 0 &&
      Number.isSafeInteger(numFailedTests) &&
      numFailedTests >= 0 &&
      Number.isSafeInteger(numPassedTests + numFailedTests)
    ) {
      return {
        executed: numPassedTests + numFailedTests,
        failed: numFailedTests,
        loadFailures:
          Number.isSafeInteger(result.numRuntimeErrorTestSuites) &&
          result.numRuntimeErrorTestSuites >= 0
            ? result.numRuntimeErrorTestSuites
            : null,
      };
    }
  } catch {
    // Node's default test reporter emits a top-level TAP summary.
  }
  const lines = output.trimEnd().split(/\r?\n/u);
  const trailer = lines.slice(-12).join("\n");
  const summary = trailer.match(
    /^# tests (\d+)\r?\n# suites \d+\r?\n# pass (\d+)\r?\n# fail (\d+)(?:\r?\n|$)/mu,
  );
  if (!output.startsWith("TAP version ") || !summary) return null;
  const [, total, passed, failed] = summary.map(Number);
  const loadFailures = [
    ...output.matchAll(
      /^( +)failureType: 'testCodeFailure'\r?\n\1exitCode:/gmu,
    ),
  ].length;
  return Number.isSafeInteger(total) &&
    passed + failed <= total &&
    loadFailures <= failed
    ? {
        executed: passed + failed - loadFailures,
        failed: failed - loadFailures,
        loadFailures,
      }
    : null;
}

export function summarizeSavedTestExecution(command, result) {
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
  return {
    command: redactSecrets(command),
    exitCode,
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
  if (exitCode !== 0 || counts?.failed || counts?.loadFailures) return "failed";
  return counts?.executed ? "passed" : "unverified";
}

/** Project only the bounded diagnostic from the saved command's receipt. */
export function savedTestExecutionFeedback({ status, executed, firstError }) {
  switch (status) {
    case "passed":
      return `Saved test validation passed. The command reported ${executed} passing test${executed === 1 ? "" : "s"}.`;
    case "failed":
      return `Saved test validation failed. Diagnostic from the test process: ${JSON.stringify(firstError)}`;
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
