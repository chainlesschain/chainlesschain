// Offline only. Join archived observations; never score or submit a candidate.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const count = (x) => {
  if (x === "" || x == null) return null;
  if (!/^\d+$/u.test(String(x)) || !Number.isSafeInteger(Number(x)))
    throw new Error("Invalid request counter");
  return Number(x);
};
const digest = (value) => {
  if (!/^sha256:[a-f0-9]{64}$/u.test(value))
    throw new Error("Invalid artifact digest");
  return value;
};
const sampleKey = (run, id, round) => {
  if (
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

export function draftUsage(verdicts, csv) {
  const drafts = new Map();
  for (const {
    run,
    id,
    round,
    delivery,
    acceptance,
    preflight,
    usage,
  } of verdicts.attempts) {
    const key = sampleKey(run, id, round);
    if (
      drafts.has(key) ||
      (acceptance.deliverySummary !== undefined &&
        acceptance.deliverySummary !== delivery.summaryDigest) ||
      (acceptance.checkedFiles !== undefined &&
        JSON.stringify(acceptance.checkedFiles) !==
          JSON.stringify(delivery.files))
    )
      throw new Error("Duplicate draft or mismatched independent acceptance");
    const outcome = acceptance.independentOutcome;
    if (!["passed", "failed", "unresolved"].includes(outcome))
      throw new Error("Unknown independent outcome");
    drafts.set(key, {
      key,
      round: count(round),
      delivery: digest(delivery.summaryDigest),
      acceptance: digest(acceptance.summaryDigest),
      binding: acceptance.deliverySummary
        ? "delivery-summary"
        : "legacy-attempt-only",
      outcome,
      files: (delivery.files || []).map(digest),
      firstWriteAfter: count(delivery.requestsBeforeWrite),
      preflight: [
        "unavailable",
        "not-requested",
        "passed",
        "candidate-failed",
        "non-test-deliverable",
      ].includes(preflight?.state)
        ? preflight.state
        : "unknown",
      expectedRequests: count(usage.physical),
      expectedTokens: count(usage.verifiedKnownTokens),
      requests: [],
      knownTokens: 0,
      unknown: 0,
    });
  }
  // This archived export uses an unquoted, fixed set of numeric and enum
  // columns. Reject other schemas rather than treating text as metadata.
  const [header, ...rows] = csv.trimEnd().split(/\r?\n/u);
  if (
    header !==
    "run,sample,round,request,retryOf,mode,http,error,elapsedMs,inputTokens,completionTokens,totalTokens"
  )
    throw new Error("Unsupported request usage header");
  const unmatched = new Map();
  for (const line of rows) {
    const fields = line.split(",");
    if (fields.length !== 12) throw new Error("Invalid usage row");
    const [
      run,
      id,
      round,
      request,
      retry,
      ,
      http,
      error,
      ms,
      input,
      output,
      total,
    ] = fields;
    const key = sampleKey(run, id, round);
    const draft = drafts.get(key);
    if (!draft) {
      unmatched.set(key, (unmatched.get(key) || 0) + 1);
      continue;
    }
    const n = count(request),
      retryOf = count(retry),
      tokens = count(total);
    if (
      n !== draft.requests.length + 1 ||
      (retryOf !== null && !(retryOf > 0 && retryOf < n))
    )
      throw new Error("Missing, duplicate or invalid retry request");
    if (tokens === null) draft.unknown++;
    else {
      if (
        input === "" ||
        output === "" ||
        count(input) + count(output) !== tokens
      )
        throw new Error("Inconsistent usage");
      draft.knownTokens += tokens;
    }
    draft.requests.push({
      request: n,
      retryOf,
      http: count(http),
      elapsedMs: count(ms),
      error: !error
        ? null
        : /^DIAGNOSTIC_LK_(?:PROVIDER_ERROR|OUTPUT_LIMIT_EXCEEDED)$/u.test(
              error,
            )
          ? error
          : "other",
      inputTokens: count(input),
      outputTokens: count(output),
      totalTokens: tokens,
    });
  }
  const rounds = {};
  for (const d of drafts.values()) {
    if (
      d.requests.length !== d.expectedRequests ||
      d.knownTokens !== d.expectedTokens
    )
      throw new Error("Request ledger does not match draft usage: " + d.key);
    const summary = (rounds[d.round] ??= {
      drafts: 0,
      requests: 0,
      knownTokens: 0,
      unknown: 0,
    });
    summary.drafts++;
    summary.requests += d.requests.length;
    summary.knownTokens += d.knownTokens;
    summary.unknown += d.unknown;
  }
  return {
    schema: "chainlesschain.draft-usage/v1",
    plan: digest(verdicts.planDigest),
    packageSet: digest(verdicts.packageSetDigest),
    rounds,
    unmatchedRequests: Object.fromEntries(unmatched),
    drafts: [...drafts.values()],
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
  const report = draftUsage(
    JSON.parse(readFileSync(join(dir, "verify01-verdicts.json"), "utf8")),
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
