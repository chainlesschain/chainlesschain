// Offline only. Join archived observations; never score or submit a candidate.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const count = (x) => {
  if (x === "" || x == null) return null;
  if (
    !["string", "number"].includes(typeof x) ||
    !/^\d+$/u.test(String(x)) ||
    !Number.isSafeInteger(Number(x))
  )
    throw new Error("Invalid request counter");
  return Number(x);
};
const digest = (value) => {
  if (typeof value !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(value))
    throw new Error("Invalid artifact digest");
  return value;
};
const sampleKey = (run, id, round) => {
  if (
    typeof id !== "string" ||
    !/^(?:verify-\d+|first-run-(?:win32|linux|darwin)-(?:cli|jetbrains|vscode))$/u.test(
      id,
    )
  )
    throw new Error("Unrecognized sample id");
  const runId = count(run);
  const draftRound = count(round);
  if (!runId || draftRound === null)
    throw new Error("Missing run or draft round");
  return [runId, id, draftRound].join("/");
};

const knownErrors = new Set([
  "DIAGNOSTIC_LK_INCOMPLETE_STREAM",
  "DIAGNOSTIC_LK_PROVIDER_ERROR",
  "DIAGNOSTIC_LK_OUTPUT_LIMIT_EXCEEDED",
  "DIAGNOSTIC_LK_USAGE_UNKNOWN",
  "DIAGNOSTIC_LK_USAGE_INCONSISTENT",
  "DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN",
  "DIAGNOSTIC_REQUEST_ERROR_USAGE_UNKNOWN",
  "DIAGNOSTIC_INVALID_RESPONSE_USAGE_UNKNOWN",
  "DIAGNOSTIC_RESPONSE_ABORTED_USAGE_UNKNOWN",
  "DIAGNOSTIC_NON_200_NO_RETRY",
  "DIAGNOSTIC_REQUEST_NOT_DISPATCHED",
  "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED",
  "DIAGNOSTIC_OUTPUT_TRUNCATED",
  "DIAGNOSTIC_EVIDENCE_FAILURE",
  "DIAGNOSTIC_REQUEST_BYTES_LIMIT",
  "ETIMEDOUT",
  "MACOS_RUNNER_UNASSIGNED",
  "HTTP_429",
]);
const safeError = (value) => (knownErrors.has(value) ? value : "other");

function requestLedger(csv, metadata) {
  // The archived digest covers the final newline, after BOM and CRLF removal.
  const normalized = csv.replace(/^\uFEFF/u, "").replace(/\r\n/gu, "\n");
  const [header, ...rows] = normalized.trimEnd().split("\n");
  if (
    metadata !== undefined &&
    (metadata?.rows !== rows.length ||
      metadata.lfDigest !==
        "sha256:" + createHash("sha256").update(normalized).digest("hex"))
  )
    throw new Error("Request CSV count or digest mismatch");
  // This archived export uses an unquoted, fixed set of numeric and enum
  // columns. Reject other schemas rather than treating text as metadata.
  if (
    header !==
    "run,sample,round,request,retryOf,mode,http,error,elapsedMs,inputTokens,completionTokens,totalTokens"
  )
    throw new Error("Unsupported request usage header");
  const ledger = new Map();
  for (const line of rows) {
    const fields = line.split(",");
    if (fields.length !== 12) throw new Error("Invalid usage row");
    const [
      run,
      id,
      round,
      request,
      retry,
      mode,
      http,
      error,
      ms,
      input,
      output,
      total,
    ] = fields;
    const key = sampleKey(run, id, round);
    if (mode !== "sse" && mode !== "json")
      throw new Error("Invalid request mode");
    const requests = ledger.get(key) ?? [];
    const n = count(request),
      retryOf = count(retry),
      inputTokens = count(input),
      outputTokens = count(output),
      tokens = count(total);
    if (
      n !== requests.length + 1 ||
      (retryOf !== null && !(retryOf > 0 && retryOf < n))
    )
      throw new Error("Missing, duplicate or invalid retry request");
    // LK can include separately reported reasoning in the total. An
    // incomplete response without settled usage has three empty counters.
    if (
      tokens === null
        ? inputTokens !== null || outputTokens !== null
        : inputTokens === null ||
          outputTokens === null ||
          inputTokens + outputTokens > tokens
    )
      throw new Error("Inconsistent usage");
    requests.push({
      request: n,
      retryOf,
      mode,
      http: count(http),
      elapsedMs: count(ms),
      error: error ? safeError(error) : null,
      inputTokens,
      outputTokens,
      totalTokens: tokens,
      additionalTokens:
        tokens === null ? null : tokens - inputTokens - outputTokens,
    });
    ledger.set(key, requests);
  }
  return ledger;
}

export function draftUsage(verdicts, csv) {
  const ledger = requestLedger(csv, verdicts.requests);
  const drafts = [],
    interrupted = [];
  const seen = new Set();
  const rounds = {};
  for (const attempt of [
    ...verdicts.attempts,
    ...(verdicts.interrupted ?? []),
  ]) {
    const { run, id, round, delivery, acceptance, preflight, usage } = attempt;
    const key = sampleKey(run, id, round);
    if (seen.has(key)) throw new Error("Duplicate draft");
    seen.add(key);
    if (attempt.missingDelivery) {
      if (
        !attempt.stage ||
        !attempt.code ||
        delivery ||
        acceptance ||
        ledger.has(key)
      )
        throw new Error("Invalid no-delivery interruption");
      interrupted.push({
        key,
        stage: [
          "Bootstrap exact Gradle",
          "Prepare exact VS Code host",
          "runner_assignment",
          "host_preparation",
        ].includes(attempt.stage)
          ? attempt.stage
          : "other",
        code: safeError(attempt.code),
        retryKey:
          attempt.retryRun == null
            ? null
            : sampleKey(attempt.retryRun, id, round),
      });
      continue;
    }
    if (
      !delivery ||
      !usage ||
      (acceptance?.deliverySummary !== undefined &&
        acceptance.deliverySummary !== delivery.summaryDigest) ||
      (acceptance?.checkedFiles !== undefined &&
        JSON.stringify(acceptance.checkedFiles) !==
          JSON.stringify(delivery.files))
    )
      throw new Error("Missing delivery or mismatched independent acceptance");
    // Preserve both an independent verdict and any separately attributed
    // interruption. A retry after a stream error can still pass acceptance.
    const outcome = acceptance ? acceptance.independentOutcome : null;
    const recordedOutcome = attempt.outcome ?? outcome ?? "pending";
    if (
      acceptance &&
      !["passed", "failed", "unresolved", "external"].includes(outcome)
    )
      throw new Error("Unknown independent outcome");
    const attributedInterruption =
      outcome === "unresolved" &&
      recordedOutcome === "external" &&
      attempt.providerProof;
    if (
      acceptance
        ? recordedOutcome !== outcome &&
          recordedOutcome !== "pending" &&
          !attributedInterruption
        : !["pending", "external", "unresolved"].includes(recordedOutcome)
    )
      throw new Error("Mismatched recorded outcome");
    const requests = ledger.get(key) ?? [];
    ledger.delete(key);
    const unknownIds = requests
      .filter((row) => row.totalTokens === null)
      .map((row) => row.request);
    const knownTokens = requests.reduce(
      (sum, row) => sum + (row.totalTokens ?? 0),
      0,
    );
    const expectedRequests = count(usage.physical);
    const expectedTokens = count(usage.verifiedKnownTokens);
    if (
      requests.length !== (expectedRequests ?? 0) ||
      knownTokens !== expectedTokens ||
      (usage.verifiedUsage !== undefined &&
        usage.verifiedUsage !== requests.length - unknownIds.length) ||
      (usage.unknownUsageIds !== undefined &&
        JSON.stringify(usage.unknownUsageIds) !== JSON.stringify(unknownIds))
    )
      throw new Error("Request ledger does not match draft usage: " + key);
    drafts.push({
      key,
      round: count(round),
      delivery: digest(delivery.summaryDigest),
      acceptance: acceptance ? digest(acceptance.summaryDigest) : null,
      binding: !acceptance
        ? "no-acceptance"
        : acceptance.deliverySummary
          ? "delivery-summary"
          : "legacy-attempt-only",
      outcome,
      recordedOutcome,
      files: (delivery.files || []).map(digest),
      firstWriteAfter: count(delivery.requestsBeforeWrite),
      preflight: [
        "unavailable",
        "not-requested",
        "passed",
        "candidate-failed",
        "non-test-deliverable",
        "unsupported-host",
      ].includes(preflight?.state)
        ? preflight.state
        : "unknown",
      expectedRequests,
      expectedTokens,
      requests,
      knownTokens,
      unknown: unknownIds.length,
    });
    const summary = (rounds[count(round)] ??= {
      drafts: 0,
      requests: 0,
      knownTokens: 0,
      unknown: 0,
    });
    summary.drafts++;
    summary.requests += requests.length;
    summary.knownTokens = count(summary.knownTokens + knownTokens);
    summary.unknown += unknownIds.length;
  }
  if (ledger.size)
    throw new Error("Request CSV contains rows without a delivery");
  return {
    schema: "chainlesschain.draft-usage/v1",
    plan: digest(verdicts.planDigest),
    packageSet: digest(verdicts.packageSetDigest),
    rounds,
    unmatchedRequests: {},
    interrupted,
    drafts,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const dir = process.argv[2];
  if (!dir)
    throw new Error(
      "Expected a directory with verify01-verdicts.json and verify01-usage.csv",
    );
  let verdicts;
  try {
    verdicts = JSON.parse(
      readFileSync(join(dir, "verify01-verdicts.json"), "utf8").replace(
        /^\uFEFF/u,
        "",
      ),
    );
  } catch {
    // JSON.parse errors can include a slice of the input.
    throw new Error("Cannot read archived verdicts");
  }
  const report = draftUsage(
    verdicts,
    readFileSync(join(dir, "verify01-usage.csv"), "utf8"),
  );
  console.log(
    JSON.stringify(
      process.argv.includes("--summary")
        ? { ...report, drafts: undefined }
        : report,
      null,
      2,
    ),
  );
}
