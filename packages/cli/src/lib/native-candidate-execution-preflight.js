import path from "node:path";
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";

export const CANDIDATE_PREFLIGHT_TIMEOUT_MS = 180000;
export const CANDIDATE_PREFLIGHT_ENV = "CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR";
export const CANDIDATE_PREFLIGHT_CONTINUATION =
  "candidate-execution-preflight-continuation";

const diagnostics = Object.freeze({
  TEST_LOAD_FAILED: "The candidate test could not be loaded.",
  TEST_CASES_MISSING: "No candidate tests ran.",
  TEST_CASES_SKIPPED: "The candidate did not execute all its tests.",
  CANDIDATE_ASSERTION_FAILED:
    "A candidate assertion failed on the original implementation.",
  CANDIDATE_EXECUTION_FAILED:
    "A candidate test raised an error on the original implementation.",
  CANDIDATE_BEHAVIOR_NOT_DETECTED:
    "The candidate passes on the original implementation but its assertions do not reject a changed behavior.",
});

const executionHints = Object.freeze({
  "journal-session-start-count":
    "The session journal requires exactly one session_start event. Check how the fixture initializes the session before updating it.",
  "numeric-assertion-missing":
    "The numeric assertion received null or undefined. Check the returned fields and whether the fixture supports this operation.",
  "import-not-callable":
    "The test called an imported value that is missing or not callable. Read its import statement and the target module's actual exports before changing the test.",
  "property-receiver-missing":
    "The test read a property of a null or undefined value. Check the lookup or fixture that produced the value at the indicated call site.",
  "method-not-callable":
    "A method called by the implementation was missing or not callable. Trace the indicated call into the source and check that the injected fixture implements the methods actually invoked.",
  "candidate-method-not-callable":
    "The candidate called an object method that is missing or not callable. Inspect the receiver's actual API and module exports or the fixture object at the indicated call site before changing the test.",
  "authenticated-dispatch-required":
    "AgentRouter.dispatch requires an authenticated composition. For an admission-only case inspect the non-dispatching admission API. For dispatch behavior inspect its required inputs and use the project's isolated test fixtures.",
  "spy-required":
    "A spy assertion received an ordinary function. Check which callable the test observes and whether the fixture installed a spy on that call path.",
  "spy-target-missing":
    "The fixture tried to install a spy on a property that the supplied object or function does not have. Check the public API of the receiver at the indicated call site.",
  "read-only-property":
    "The fixture assigned to a getter-only property. Check the public setup or injection API for the object under test.",
  "lk-account-response-argument":
    "LK normalization rejected the response argument. Call normalizeLkAccountPart(kind, data) with the response object as the second argument.",
  "lk-pricing-response-shape":
    "LK normalization rejected the pricing response. Check that the response object contains a channel_groups array before asserting normalized prices.",
  "context-item-digest-mismatch":
    "The context item failed canonical validation before the behavior under test ran. If the changed fixture should be valid, omit its stale item digest and normalize it again with the public API.",
  "context-source-digest-invalid":
    "Context normalization rejected the source reference digest's format. If the test needs a different but well-formed source digest, use a complete sha256: digest and normalize the item's own digest separately.",
});

const assertionHints = Object.freeze({
  "length-property-missing":
    "The value checked by the length assertion does not have a length property. Verify the actual return shape and check the intended collection or count field.",
  "expected-error-not-thrown":
    "The function returned without throwing. Verify that the fixture reaches the intended rejection path and that a valid control reaches the behavior under test.",
});

const hintsByCode = Object.freeze({
  CANDIDATE_ASSERTION_FAILED: assertionHints,
  CANDIDATE_EXECUTION_FAILED: executionHints,
});

// Plain decimal Number output uses at most 21 integer digits or 25 characters
// including a sign and leading fractional zeros. Vitest spells positive zero +0.
const assertionNumber =
  /^(?:NaN|-?Infinity|\+0|-?(?:0|[1-9]\d{0,20})(?:\.\d+)?)$/u;
const assertionPrimitive = /^(?:true|false|null|undefined)$/u;
function isScalarDifference(text) {
  if (typeof text !== "string" || text.length > 100) return false;
  const unary = /^expected (\S{1,25}) to be (?:truthy|falsy)$/u.exec(text);
  if (unary)
    return assertionNumber.test(unary[1]) || assertionPrimitive.test(unary[1]);
  const pair =
    /^expected (\S{1,25}) to (be|equal|be close to|be (?:greater|less) than(?: or equal to)?) (\S{1,25})$/u.exec(
      text,
    );
  if (!pair) return false;
  const [, actual, comparison, expected] = pair;
  if (comparison === "be close to") {
    return (
      (assertionNumber.test(actual) || actual === "undefined") &&
      assertionNumber.test(expected)
    );
  }
  const ordered = comparison !== "be" && comparison !== "equal";
  return [actual, expected].every(
    (value) =>
      assertionNumber.test(value) ||
      (!ordered && assertionPrimitive.test(value)),
  );
}

// Reduce short numeric tuples to one scalar comparison. The operator and
// the mailbox apply the same projection, so accept its exact output too.
function assertionDifference(text) {
  if (isScalarDifference(text)) return text;
  if (typeof text !== "string" || text.length > 160) return;
  const number = (value) =>
    value.length <= 12 &&
    assertionNumber.test(value) &&
    Number.isFinite(Number(value));
  const reduced = /^array index [0-3], expected (\S+) to equal (\S+)$/u.exec(
    text,
  );
  if (reduced)
    return reduced.slice(1).every(number) &&
      !Object.is(Number(reduced[1]), Number(reduced[2]))
      ? text
      : undefined;
  const pair =
    /^expected \[ ([\d+., -]+) \] to deeply equal \[ ([\d+., -]+) \]$/u.exec(
      text,
    );
  if (!pair) return;
  const actual = pair[1].split(", ");
  const expected = pair[2].split(", ");
  if (
    actual.length < 2 ||
    actual.length > 4 ||
    actual.length !== expected.length ||
    !actual.every(number) ||
    !expected.every(number)
  )
    return;
  const index = actual.findIndex(
    (value, i) => !Object.is(Number(value), Number(expected[i])),
  );
  if (index >= 0)
    return `array index ${index}, expected ${actual[index]} to equal ${expected[index]}`;
}

function isRelativeImport(specifier) {
  return (
    typeof specifier === "string" &&
    specifier.length <= 180 &&
    /^(?:\.{1,2}\/)+(?:[A-Za-z0-9_][\w.-]*\/)*[A-Za-z0-9_][\w.-]*$/u.test(
      specifier,
    )
  );
}

export function candidatePreflightIssue(response, files) {
  if (
    response?.status !== "candidate-failed" ||
    typeof response.code !== "string" ||
    !Object.hasOwn(diagnostics, response.code) ||
    !files.some(({ path: file }) => file === response.path) ||
    (response.line !== undefined &&
      (!Number.isSafeInteger(response.line) ||
        response.line < 1 ||
        response.line > 131072))
  ) {
    return null;
  }
  const difference =
    response.code === "CANDIDATE_ASSERTION_FAILED"
      ? assertionDifference(response.difference)
      : undefined;
  return {
    code: response.code,
    path: response.path,
    ...(response.line === undefined ? {} : { line: response.line }),
    ...(typeof response.reason === "string" &&
    Object.hasOwn(hintsByCode, response.code) &&
    (Object.hasOwn(hintsByCode[response.code], response.reason) ||
      ["unexpected-resolution", "unexpected-rejection"].includes(
        response.reason,
      ))
      ? { reason: response.reason }
      : {}),
    ...(response.code === "CANDIDATE_ASSERTION_FAILED" &&
    [response.lengths?.expected, response.lengths?.actual].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
      ? {
          lengths: {
            expected: response.lengths.expected,
            actual: response.lengths.actual,
          },
        }
      : {}),
    ...(difference ? { difference } : {}),
    ...(response.code === "TEST_LOAD_FAILED" &&
    isRelativeImport(response.importSpecifier)
      ? { importSpecifier: response.importSpecifier }
      : {}),
  };
}

/** The operator owns this per-sample directory outside the agent workspace. */
export async function requestCandidateVerdict(directory, files, signal) {
  const deadline = Date.now() + CANDIDATE_PREFLIGHT_TIMEOUT_MS;
  const id = randomUUID();
  const request = {
    id,
    files: files.map(({ path: file, digest }) => ({ path: file, digest })),
  };
  try {
    signal?.throwIfAborted();
    // Rename publishes a complete request; the operator never sees partial JSON.
    const temporary = path.join(directory, "request.pending");
    await fs.writeFile(temporary, JSON.stringify(request), {
      flag: "wx",
      mode: 0o600,
    });
    await fs.rename(temporary, path.join(directory, "request.json"));
    const responsePath = path.join(directory, "response.json");
    while (Date.now() < deadline) {
      signal?.throwIfAborted();
      try {
        const stat = await fs.lstat(responsePath);
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > 4096) return null;
        const response = await fs.readFile(responsePath, {
          encoding: "utf8",
          signal,
        });
        if (response.length > 4096) return null;
        const result = JSON.parse(response);
        if (result.id !== id) return null;
        return result.status === "passed"
          ? { passed: true }
          : { issue: candidatePreflightIssue(result, files) };
      } catch (error) {
        if (error.code !== "ENOENT") return null;
      }
      await wait(200, undefined, { signal });
    }
  } catch {
    // An unavailable checker gives no verdict and never consumes a model turn.
  }
  return null;
}

export async function requestCandidatePreflight(directory, files, signal) {
  return (
    (await requestCandidateVerdict(directory, files, signal))?.issue ?? null
  );
}

export function requestCandidateCorrection(directory, files, signal) {
  // Older operators never create this second mailbox. Their behavior stays unchanged.
  return requestCandidateVerdict(
    path.join(directory, "correction"),
    files,
    signal,
  );
}

export async function confirmCandidateCorrection(directory, files, signal) {
  return (
    (await requestCandidateCorrection(directory, files, signal))?.passed ===
    true
  );
}

export function candidatePreflightPrompt(issue, { incremental = false } = {}) {
  const hints = hintsByCode[issue.code];
  const hint =
    issue.code === "TEST_LOAD_FAILED" && issue.importSpecifier
      ? " Resolve the reported relative import from the indicated test file."
      : hints && Object.hasOwn(hints, issue.reason)
        ? ` ${hints[issue.reason]}`
        : issue.code === "CANDIDATE_BEHAVIOR_NOT_DETECTED"
          ? (incremental
              ? " Compare each requirement in the public task with an actual assertion in the saved draft. Trace the positive fixture through the public API and assert the result that proves it reached the intended behavior, including any required nonempty value or capability. Check for fallback, early return or a different rejection path before adding more cases. Repair an ineffective existing fixture or add a missing case. For each independent behavior, contrast a working fixture with a single deliberate change."
              : " Build a working positive fixture and one distinct negative control from the public task.") +
            " Compute expected results independently from the implementation under test and verify that the inputs produce observably different outcomes."
          : "";
  const action = incremental
    ? "Save each confirmed fix as soon as the evidence supports it. You can edit the current draft incrementally within the same write scope and remaining budget."
    : "Check the indicated file and fix confirmed test issues once within the same write scope and remaining budget.";
  return `${diagnostics[issue.code]}${hint} Diagnostic: ${JSON.stringify(issue)}. ${action} Independent acceptance has not run.`;
}
