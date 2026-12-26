const PERSISTENCE_SUBTYPES = new Set([
  "error_persistence",
  "error_session_persistence",
]);
const PERSISTENCE_CODES = new Set([
  "CC_SESSION_PERSISTENCE_FAILED",
  "CC_SESSION_TOOL_ROUND_PERSISTENCE_FAILED",
  "SESSION_REVISION_STALE",
  "CC_COMPACTION_REVISION_STALE",
  "CC_COMPACTION_SETTLEMENT_FAILED",
]);
const PERSISTENCE_PHASES = new Set([
  "before-model",
  "after-model",
  "unspecified",
]);
const PROVIDER_STREAM_CODE = "CC_CHAT_COMPLETIONS_STREAM_FAILED";
const PREFLIGHT_PROMISE_REASONS = new Map([
  [
    "unexpected-resolution",
    "The promise resolved when rejection was expected.",
  ],
  [
    "unexpected-rejection",
    "The promise rejected when resolution was expected.",
  ],
]);
const PREFLIGHT_EXECUTION_REASONS = new Map([
  [
    "journal-session-start-count",
    "The session journal requires exactly one session_start event. Check how the fixture initializes the session before updating it.",
  ],
  [
    "numeric-assertion-missing",
    "The numeric assertion received null or undefined. Check the returned fields and whether the fixture supports this operation.",
  ],
  ...PREFLIGHT_PROMISE_REASONS,
  [
    "property-receiver-missing",
    "The test read a property of a null or undefined value. Check the lookup or fixture.",
  ],
  [
    "import-not-callable",
    "The test called an import that is not callable. Check the target module's exports.",
  ],
  ["spy-required", "The spy assertion received an ordinary function."],
  ["spy-target-missing", "The object has no property matching the spy target."],
  ["read-only-property", "The fixture assigned to a getter-only property."],
  [
    "lk-account-response-argument",
    "Pass the LK response object as the second argument to normalizeLkAccountPart(kind, data).",
  ],
  [
    "lk-pricing-response-shape",
    "The LK pricing response needs a channel_groups array.",
  ],
  [
    "context-item-digest-mismatch",
    "The context item's digest does not match its canonical content.",
  ],
  [
    "context-source-digest-invalid",
    "The source reference needs a well-formed sha256: digest.",
  ],
  [
    "method-not-callable",
    "Check that the fixture implements the methods called by the source.",
  ],
  [
    "candidate-method-not-callable",
    "Check the receiver's actual API or fixture object at the indicated test call.",
  ],
  [
    "authenticated-dispatch-required",
    "The dispatch requires an authenticated composition.",
  ],
]);
const PREFLIGHT_ASSERTION_REASONS = new Map([
  ...PREFLIGHT_PROMISE_REASONS,
  [
    "length-property-missing",
    "The value has no length property. Check the return shape and intended collection or count.",
  ],
  [
    "expected-error-not-thrown",
    "The function returned without throwing. Check that the fixture reaches the intended rejection path.",
  ],
]);
const PROVIDER_STREAM_REASONS = {
  quota_exhausted: "The model provider reported that its quota is exhausted.",
  rate_limited: "The model provider reported a rate limit.",
  upstream_failure: "The model provider reported an upstream failure.",
};

function boundedErrorCode(value) {
  return typeof value === "string" &&
    value.length <= 120 &&
    /^[A-Z]/u.test(value) &&
    !/[^A-Z0-9_]/u.test(value)
    ? value
    : null;
}

function isPersistenceResult(event) {
  return (
    event?.type === "result" &&
    event.is_error === true &&
    (PERSISTENCE_SUBTYPES.has(event.subtype) ||
      PERSISTENCE_CODES.has(event.code))
  );
}

function isCompactionUsageUnknownResult(event) {
  return (
    event?.type === "result" &&
    event.is_error === true &&
    (event.subtype === "error_compaction_usage_unknown" ||
      event.code === "CC_COMPACTION_USAGE_UNKNOWN")
  );
}

function isSessionReviewResult(event) {
  return isPersistenceResult(event) || isCompactionUsageUnknownResult(event);
}

function isProviderStreamUsageUnknownResult(event) {
  const stream = event?.error_details;
  return (
    event?.type === "result" &&
    event.is_error === true &&
    event.code === PROVIDER_STREAM_CODE &&
    stream?.kind === "provider_stream" &&
    stream.code === PROVIDER_STREAM_CODE &&
    stream.usageSettlement === "unconfirmed" &&
    stream.noReplay === true
  );
}

function isWorkspaceFile(path) {
  return (
    typeof path === "string" &&
    path.length <= 1024 &&
    !/[:\\]/u.test(path) &&
    !Array.from(path).some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || (code >= 127 && code <= 159);
    }) &&
    path.split("/").every((part) => part && part !== "." && part !== "..")
  );
}

function unverifiedDelivery(event) {
  if (
    event.is_error !== true ||
    event.code !== "CC_DELIVERABLE_UNVERIFIED" ||
    event.delivery?.status !== "unverified"
  )
    return null;

  const files = Array.isArray(event.delivery.files)
    ? event.delivery.files
        .slice(0, 16)
        .flatMap((file) =>
          isWorkspaceFile(file?.path) &&
          ["missing", "unchanged", "unavailable"].includes(file.status)
            ? [`${file.path} (${file.status})`]
            : [],
        )
    : [];
  const details = files.length ? `\nExpected files: ${files.join(", ")}` : "";
  return {
    code: event.code,
    deliveryStatus: "delivery unverified",
    ...(typeof event.result === "string" ? { finalText: event.result } : {}),
    text: `Expected deliverables still need verification.${details}`,
  };
}

function candidateCheckNotice(event) {
  const saved = event.type === "saved_test_check";
  const issues = Array.isArray(event.issues)
    ? event.issues
    : [event.firstIssue];
  const lines = new Set();
  const symbols = new Map();
  for (const issue of issues.slice(0, 64)) {
    if (lines.size === 8) break;
    const msg = issueNotice(
      saved ? "candidate-static-preflight-checkpoint" : event.kind,
      issue,
      saved,
    );
    if (!msg) continue;
    // Legacy events can contain distinct symbols on the same line. Use the
    // identifier only for deduplication. Never interpolate it into the UI.
    if (
      issue.code === "unbound-identifier" &&
      typeof issue.name === "string" &&
      /^[a-zA-Z_$][\w$]{0,63}$/u.test(issue.name)
    ) {
      const seen = symbols.get(msg) ?? new Set();
      if (seen.has(issue.name)) continue;
      seen.add(issue.name);
      symbols.set(msg, seen);
      lines.add(seen.size === 1 ? msg : msg + " Identifier " + seen.size + ".");
    } else lines.add(msg);
  }
  if (
    saved &&
    [
      "passed",
      "failed",
      "unverified",
      "denied",
      "workspace-changed",
      "outcome-unknown",
      "unavailable",
      "not-run",
    ].includes(event.testExecution)
  ) {
    const status =
      event.testExecution === "passed" &&
      event.execution?.testScope?.status !== "passed"
        ? "unverified"
        : event.testExecution;
    const run = event.execution;
    if (
      status === "unverified" &&
      run?.status === "passed" &&
      Number.isSafeInteger(run.executed) &&
      run.executed > 0
    ) {
      lines.add(
        "Test command passed (" +
          run.executed +
          " tests). Target files unverified." +
          (run.testScope?.reason === "aggregate-only"
            ? " The report contains totals only."
            : ""),
      );
    } else if (
      status === "failed" &&
      run?.status === "failed" &&
      Number.isSafeInteger(run.executed) &&
      Number.isSafeInteger(run.failed) &&
      run.failed >= 0 &&
      run.failed <= run.executed
    ) {
      const { expected, actual } = run.assertion ?? {};
      const detail = [expected, actual].every(isAssertionScalar)
        ? " Expected " + expected + ", actual " + actual + "."
        : "";
      lines.add(
        "Saved tests: failed." +
          (run.failed > 0
            ? " " +
              run.executed +
              " executed, " +
              run.failed +
              " failed." +
              detail
            : "") +
          (Number.isSafeInteger(run.cancelled) && run.cancelled > 0
            ? " " + run.cancelled + " cancelled."
            : ""),
      );
    } else lines.add("Saved tests: " + status + ".");
  }
  return lines.size ? { kind: "info", text: [...lines].join("\n") } : null;
}

function isAssertionScalar(value) {
  return (
    typeof value === "string" &&
    /^(?:true|false|null|undefined|-?\d{1,9})$/u.test(value)
  );
}

function issueNotice(kind, issue, saved) {
  if (
    ![
      "candidate-execution-preflight-continuation",
      "candidate-static-preflight-checkpoint",
      "candidate-static-preflight-continuation",
      "candidate-correction-failed",
      "candidate-unresolved-at-completion",
    ].includes(kind) ||
    !isWorkspaceFile(issue?.path)
  )
    return null;
  const reasons = {
    "javascript-syntax": "JavaScript syntax issue",
    "unbound-identifier": "Missing declaration or import",
    "missing-named-export": "Missing named export",
    "vitest-commonjs-require": "Vitest requires an import",
    CANDIDATE_ASSERTION_FAILED: "Assertion failed",
    CANDIDATE_EXECUTION_FAILED: "Test execution failed",
    CANDIDATE_BEHAVIOR_NOT_DETECTED: "Tests missed a behavior change",
    TEST_LOAD_FAILED: "Test load failed",
    TEST_CASES_MISSING: "No tests ran",
    TEST_CASES_SKIPPED: "Some tests did not run",
  };
  if (typeof issue.code !== "string" || !Object.hasOwn(reasons, issue.code))
    return null;
  const line =
    Number.isSafeInteger(issue.line) && issue.line > 0 && issue.line <= 131072
      ? `:${issue.line}`
      : "";
  const column =
    line &&
    issue.code === "unbound-identifier" &&
    Number.isSafeInteger(issue.column) &&
    issue.column > 0 &&
    issue.column <= 131072
      ? ":" + issue.column
      : "";
  const lengths = issue.lengths;
  let explanation;
  if (
    issue.code === "missing-named-export" &&
    typeof issue.name === "string" &&
    /^[A-Za-z_$][\w$]{0,127}$/u.test(issue.name) &&
    isWorkspaceFile(issue.dependency) &&
    /\.m?js$/u.test(issue.dependency)
  )
    explanation = `Check the import of ${issue.name} from ${issue.dependency}.`;
  if (issue.code === "CANDIDATE_EXECUTION_FAILED")
    explanation = PREFLIGHT_EXECUTION_REASONS.get(issue.reason);
  if (issue.code === "CANDIDATE_ASSERTION_FAILED")
    explanation = PREFLIGHT_ASSERTION_REASONS.get(issue.reason);
  if (issue.code === "CANDIDATE_BEHAVIOR_NOT_DETECTED")
    explanation =
      "Verify that the positive fixture reaches the intended behavior, then check the corresponding negative control for a distinct observable result.";
  let detail =
    issue.code === "CANDIDATE_ASSERTION_FAILED" &&
    [lengths?.expected, lengths?.actual].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
      ? ` Expected length ${lengths.expected}, got ${lengths.actual}.`
      : "";
  if (
    !detail &&
    issue.code === "CANDIDATE_ASSERTION_FAILED" &&
    typeof issue.difference === "string" &&
    issue.difference.length <= 96
  ) {
    const pair =
      /^(?:array index ([0-9]), )?expected (-?\d{1,9}) to (?:be|equal) (-?\d{1,9})$/u.exec(
        issue.difference,
      );
    if (pair)
      detail =
        (pair[1] ? " Array index " + pair[1] + "." : "") +
        " Expected " +
        pair[3] +
        ", got " +
        pair[2] +
        ".";
  }
  return `${saved ? "Saved test check" : "Candidate preflight"}: ${reasons[issue.code]} at ${issue.path}${line}${column}.${explanation ? " " + explanation : ""}${detail}${saved ? "" : " Independent acceptance is pending."}`;
}

function errorDiagnostic(event) {
  const code = boundedErrorCode(event.code);
  const identifier = code ? { code } : {};
  if (isProviderStreamUsageUnknownResult(event)) {
    const stream = event.error_details;
    const reason = Object.hasOwn(PROVIDER_STREAM_REASONS, stream.category)
      ? PROVIDER_STREAM_REASONS[stream.category]
      : "The model provider stopped the response stream.";
    return {
      code,
      text: `${reason} [${code}] Usage could not be confirmed. This request was not retried. Review the provider's usage before sending again.`,
    };
  }
  if (isCompactionUsageUnknownResult(event)) {
    const hints = {
      authentication:
        "Provider authentication failed; check the API credentials.",
      access_denied: "Provider access was denied; check model permissions.",
      rate_limit: "The provider rate limit was reached; wait before resuming.",
      server_error:
        "The provider returned a server error; check service availability.",
      http_error:
        "The provider rejected the request; check the model endpoint.",
      network: "The model connection failed; check network and proxy settings.",
      invalid_response:
        "The provider returned an invalid response; check API compatibility.",
    };
    const category = event.provider_error?.category;
    const hint = Object.hasOwn(hints, category || "")
      ? ` ${hints[category]}`
      : "";
    const reason =
      event.usage_unknown_reason === "provider_usage_not_reported"
        ? "The compaction provider did not report valid token usage."
        : event.usage_unknown_reason === "provider_transport_outcome_unknown"
          ? "The compaction request failed before its usage could be confirmed."
          : "The compaction provider's token usage could not be confirmed.";
    return {
      ...identifier,
      text: `${reason}${code ? ` [${code}]` : ""} The session stopped without retrying the request.${hint} Review the saved session and provider usage, check the model connection, then resume explicitly.`,
    };
  }
  if (!isPersistenceResult(event)) {
    const failure = event.failure;
    const hint =
      failure?.stage === "provider_request" &&
      failure.request_state === "response_received"
        ? "Provider responded with an error. Review the provider details before retrying."
        : failure?.stage === "request_transport"
          ? failure.request_state === "not_sent"
            ? "The request did not reach the provider. Check the connection and retry."
            : failure.request_state === "unknown"
              ? "Request outcome is unknown. Review the saved session and provider usage before retrying."
              : ""
          : "";
    // Ordinary provider/configuration errors still need their actionable reason.
    const reason = event.error || event.result || "turn failed";
    return {
      ...identifier,
      text: [code ? `${reason} [${code}]` : reason, hint]
        .filter(Boolean)
        .join(" "),
    };
  }
  // Persistence failures can wrap a provider request. Only project the known
  // protocol fields; do not infer the failure phase from arbitrary prose.
  const phase = PERSISTENCE_PHASES.has(event.persistence?.phase)
    ? event.persistence.phase
    : "unspecified";
  return {
    ...identifier,
    phase,
    text: `Session persistence failed${code ? ` [${code}]` : ""} (phase: ${phase}). Inspect the saved session before continuing.`,
  };
}

function budgetRecovery(event) {
  const recovery = event.budget_recovery;
  if (
    event.subtype !== "error_max_turns" ||
    recovery?.reason !== "turn_budget_exhausted"
  )
    return null;
  const files = Array.isArray(recovery.saved_files)
    ? recovery.saved_files
        .slice(0, 16)
        .map((file) => file?.path)
        .filter(isWorkspaceFile)
    : [];
  return { files, canResume: recovery.can_resume === true };
}

module.exports = {
  candidateCheckNotice,
  boundedErrorCode,
  isPersistenceResult,
  isCompactionUsageUnknownResult,
  isSessionReviewResult,
  isProviderStreamUsageUnknownResult,
  errorDiagnostic,
  budgetRecovery,
  unverifiedDelivery,
};
