/** Offline replay of a complete LK JSON response rejected by the broker.
 * Only the independent checker reads the original prompts and response. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { outcomeDigest } from "../src/lib/eval/outcomes.js";
import {
  parseAgentStream,
  verifyAgentTerminal,
} from "../src/lib/eval/stream-terminal.js";
import { artifactFile } from "./verify01-native-candidate-artifact.mjs";
import { lkFollowupBudgets } from "./verify01-lk-followup.mjs";
import {
  LK_BROKER,
  lkDiagnosticBody,
  lkDiagnosticJsonUsage,
  lkDiagnosticPolicy,
} from "./verify01-lk-diagnostic-broker.mjs";
import { parseDiagnosticJson } from "./verify01-volcengine-diagnostic-broker.mjs";

const LIMIT = "DIAGNOSTIC_LK_OUTPUT_LIMIT_EXCEEDED";
const digest = (bytes) =>
  "sha256:" + createHash("sha256").update(bytes).digest("hex");
const decode = (bytes) =>
  new TextDecoder("utf-8", { fatal: true }).decode(bytes);
const parse = (bytes) => parseDiagnosticJson(decode(bytes));
const count = (n) => Number.isSafeInteger(n) && n >= 0;
function requireEvidence(ok) {
  if (!ok) throw new Error("invalid LK output interruption evidence");
}

// V1 covers a sole provider rejection before an independent candidate
// verdict. Keep existing verdicts and unrelated setup/host failures intact.
function attemptPolicy(row, manifest) {
  const budgets = lkFollowupBudgets(manifest, "lk");
  requireEvidence(budgets);
  const policy = lkDiagnosticPolicy(budgets);
  const { host, model, brokerStatus: broker, candidateDelivery } = row;
  const terminal = model.final;
  const requestId = broker.physicalRequestsStarted;
  requireEvidence(
    row.passed === false &&
      row.originalGenerationPassed === false &&
      row.generationPassed === false &&
      row.candidateAcceptancePassed === false &&
      row.sourceScopePassed === true &&
      same(row.unexpectedChanges, []) &&
      row.generationAssessment?.recoveryVerified === true &&
      row.setup?.pass === true &&
      !row.check &&
      candidateDelivery?.passed === false &&
      typeof candidateDelivery.failure === "string" &&
      row.failure?.split("\n")[0] === candidateDelivery.failure &&
      host.passed === false &&
      !host.failure &&
      !host.failureCode &&
      !host.restartRequired &&
      !host.cleanupUnconfirmed &&
      (!host.failureStage || host.failureStage === "task_execution"),
  );
  requireEvidence(
    model.identity === true &&
      model.fileOnlyToolSurface === true &&
      model.scoped === true &&
      model.settled === true &&
      same(model.preExecutionDenials, []) &&
      model.failureCategory === "agent-error" &&
      terminal.type === "result" &&
      terminal.subtype === "error" &&
      terminal.is_error === true &&
      terminal.failure?.stage === "provider_request" &&
      terminal.failure.request_state === "response_received" &&
      terminal.error === `custom API error: HTTP 403 — ${LIMIT}.`,
  );
  requireEvidence(
    broker.poisoned === LIMIT &&
      broker.passed === false &&
      broker.errorCode === null &&
      broker.failedHttpStatus === undefined &&
      broker.recoveredRequests === 0 &&
      count(requestId) &&
      requestId > 0 &&
      requestId <= policy.maximumRequestsPerTask &&
      broker.usageCompleteRequests === requestId &&
      policy.provider === "lk" &&
      policy.model === LK_BROKER.model,
  );
  return { budgets, policy };
}

// New receipts have a versioned, bounded projection. Validate it again during
// aggregation, including its binding to this exact delivery and acceptance.
function projection(summary, row, policy, fields) {
  const {
    requestedMaxTokens,
    effectiveMaxTokens,
    promptTokens,
    completionTokens,
    totalTokens,
    reasoningTokens,
  } = fields;
  const outputTokens = totalTokens - promptTokens;
  requireEvidence(
    [
      requestedMaxTokens,
      promptTokens,
      completionTokens,
      totalTokens,
      reasoningTokens,
    ].every(count) &&
      requestedMaxTokens > 0 &&
      effectiveMaxTokens ===
        Math.min(requestedMaxTokens, policy.maximumAnswerTokens) &&
      outputTokens > effectiveMaxTokens &&
      ((outputTokens === completionTokens &&
        reasoningTokens <= completionTokens) ||
        outputTokens - completionTokens === reasoningTokens),
  );
  const proof = {
    schema: "chainlesschain.verify01-lk-output-interruption/v1",
    code: LIMIT,
    requestId: row.brokerStatus.physicalRequestsStarted,
    httpStatus: 200,
    requestedMaxTokens,
    effectiveMaxTokens,
    promptTokens,
    completionTokens,
    totalTokens,
    reasoningTokens,
    outputTokens,
    excessTokens: outputTokens - effectiveMaxTokens,
    sourceSummaryDigest: summary.sourceSummaryDigest,
    originalDigest: fields.originalDigest,
    effectiveDigest: fields.effectiveDigest,
    dispatchDigest: fields.dispatchDigest,
    receiptDigest: fields.receiptDigest,
    responseDigest: fields.responseDigest,
  };
  for (const [key, value] of Object.entries(proof)) {
    if (key.endsWith("Digest"))
      requireEvidence(
        typeof value === "string" && /^sha256:[a-f0-9]{64}$/u.test(value),
      );
  }
  return {
    ...proof,
    bindingDigest: outcomeDigest({
      proof,
      host: row.host,
      broker: row.brokerStatus,
      terminal: row.model.final,
      candidateDelivery: row.candidateDelivery,
      setup: row.setup.receiptDigest,
      sampleId: row.sampleId,
      taskId: row.taskId,
      group: summary.group,
      checker: summary.executionSourceCommit,
      delivery: summary.deliverySourceCommit,
      packages: summary.packageSetDigest,
      round: summary.verifiedRepair ? (summary.repairRound ?? 1) : 0,
    }),
  };
}

function replayRequest(root, row, policy) {
  const { sampleId, brokerStatus } = row;
  const id = brokerStatus.physicalRequestsStarted;
  const file = (name) => artifactFile(root, `${sampleId}/broker/${name}`);
  const read = (name) => fs.readFileSync(file(name));
  const active = parse(read("policy.json"));
  requireEvidence(
    same(active.allowedTaskIds, [sampleId]) &&
      Object.entries(policy).every(([key, value]) => active[key] === value),
  );
  const broker = parse(read("summary.json"));
  requireEvidence(
    same(broker, row.broker) &&
      broker.poisoned === LIMIT &&
      broker.physicalRequestsStarted === id &&
      broker.usageCompleteRequests === id &&
      same(broker.tasks, [{ taskId: sampleId, requests: id, errorCode: null }]),
  );
  // An earlier poison, a retry or a later physical dispatch precludes v1.
  const files = fs.readdirSync(path.dirname(file("summary.json")));
  requireEvidence(
    files.filter((name) =>
      /^request-\d+\.(?:dispatch|receipt)\.json$/u.test(name),
    ).length ===
      2 * id,
  );
  for (let i = 1; i <= id; i++) {
    const dispatch = read(`request-${i}.dispatch.json`);
    const receipt = read(`request-${i}.receipt.json`);
    const sent = parse(dispatch),
      result = parse(receipt);
    for (const record of [sent, result]) {
      requireEvidence(
        record.taskId === sampleId &&
          record.id === i &&
          record.responseMode === "json" &&
          record.retryOf === undefined,
      );
    }
    requireEvidence(
      sent.usage === null &&
        sent.errorCode === null &&
        typeof sent.startedAt === "string" &&
        sent.startedAt === result.startedAt &&
        result.errorCode === (i === id ? LIMIT : null) &&
        !result.transport?.failureCategory &&
        !result.transport?.errorCode,
    );
    const original = read(`request-${i}.original.json`);
    const effective = read(`request-${i}.effective.json`);
    const input = parse(original),
      body = parse(effective);
    requireEvidence(
      body.stream === false &&
        !sent.budgetCheckpoint &&
        !result.budgetCheckpoint &&
        same(
          lkDiagnosticBody(
            input,
            { allowTextOnlyRequests: active.allowTextOnlyRequests === true },
            policy.maximumAnswerTokens,
            policy.model,
          ),
          body,
        ),
    );
    const raw = read(`response-${i}.json`),
      meta = result.response;
    const responseDigest = digest(raw);
    requireEvidence(
      meta.status === 200 &&
        meta.sensitiveValueRedacted === false &&
        raw.length <= policy.maximumResponseBytes &&
        meta.originalBytes === raw.length &&
        meta.storedBytes === raw.length &&
        meta.originalSha256 === meta.storedSha256 &&
        "sha256:" + meta.storedSha256 === responseDigest,
    );
    // Reject malformed JSON, invalid model/tools and inconsistent accounting
    // using the same validation and unchanged effective limit as the broker.
    const validate = () => lkDiagnosticJsonUsage(decode(raw), body);
    if (i < id) {
      const { usage, finish } = validate();
      requireEvidence(same(result.usage, usage) && result.finish === finish);
      continue;
    }
    assert.throws(validate, { message: LIMIT });
    const { usage, choices } = parse(raw);
    requireEvidence(
      same(result.usage, usage) && result.finish === choices[0].finish_reason,
    );
    return {
      requestedMaxTokens: input.max_tokens,
      effectiveMaxTokens: body.max_tokens,
      promptTokens: usage.prompt_tokens,
      completionTokens: usage.completion_tokens,
      totalTokens: usage.total_tokens,
      reasoningTokens: usage.completion_tokens_details?.reasoning_tokens ?? 0,
      originalDigest: digest(original),
      effectiveDigest: digest(effective),
      dispatchDigest: digest(dispatch),
      receiptDigest: digest(receipt),
      responseDigest,
    };
  }
}

export function nativeLkOutputEvidence(root, summary, row, manifest) {
  if (row.brokerStatus?.poisoned !== LIMIT) return;
  try {
    const read = (name) => fs.readFileSync(artifactFile(root, name));
    const bytes = read("summary.json");
    requireEvidence(digest(bytes) === summary.sourceSummaryDigest);
    const source = parse(bytes);
    const { budgets, policy } = attemptPolicy(row, manifest);
    requireEvidence(
      source.executionSourceCommit === summary.deliverySourceCommit &&
        source.group === summary.group &&
        source.entry === summary.actualGenerationHost.entry &&
        Boolean(source.verifiedRepair) === Boolean(summary.verifiedRepair) &&
        (source.repairRound ?? 1) === (summary.repairRound ?? 1) &&
        source.packageSetDigest === summary.packageSetDigest &&
        same(source.executionBudgets, budgets) &&
        source.modelTransport.provider === "lk" &&
        source.modelTransport.model === policy.model &&
        source.modelTransport.policyDigest === digest(JSON.stringify(policy)),
    );
    const native = parse(read(`${row.sampleId}/summary.json`));
    requireEvidence(
      same(
        source.samples.filter((s) => s.sampleId === row.sampleId),
        [native],
      ) &&
        native.taskId === row.taskId &&
        native.actualEntry === source.entry &&
        native.generationPassed === false &&
        native.sourceScopePassed === true &&
        native.install?.passed === true &&
        native.configure?.passed === true &&
        same(native.host, row.host) &&
        same(native.model, row.model) &&
        same(native.brokerStatus, row.brokerStatus),
    );
    const stream = decode(read(`${row.sampleId}/model-stream.ndjson`));
    const verdict = verifyAgentTerminal(stream, {
      allowSessionEnd: source.entry !== "cli",
    });
    const { events } = parseAgentStream(stream);
    requireEvidence(
      !verdict.observedFallback &&
        same(verdict.failureCodes, ["result-is-error"]) &&
        same(
          events.find((event) => event.type === "result"),
          row.model.final,
        ) &&
        !events.some(
          (event) =>
            event.preExecutionDenied ||
            event.execution_started === false ||
            event.permission_decision?.decision === "deny" ||
            event.result?.policy?.decision === "deny",
        ),
    );
    return projection(
      summary,
      row,
      policy,
      replayRequest(root, native, policy),
    );
  } catch {
    // No attribution from an error string or partial/untrusted evidence.
    return;
  }
}

export function verifiedLkOutputEvidence(summary, row, packages) {
  if (!Object.hasOwn(row, "lkOutputInterruption")) return;
  requireEvidence(
    packages.bytes && digest(packages.bytes) === summary.packageSetDigest,
  );
  const { policy } = attemptPolicy(row, JSON.parse(packages.bytes));
  const expected = projection(summary, row, policy, row.lkOutputInterruption);
  requireEvidence(same(expected, row.lkOutputInterruption));
  return expected;
}
