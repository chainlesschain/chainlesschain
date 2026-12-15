/** LK transport for the native VERIFY01 diagnostic cohort. */
import { LK_CHANNEL } from "../src/lib/llm-channel-presets.js";
import { chatCompletionsFrameError } from "../src/lib/stream-retry.js";
import assert from "node:assert/strict";
import {
  LK_FOLLOWUP_BUDGETS,
  LK_EXTENDED_OUTPUT_BUDGETS,
  LK_WIDER_CONTEXT_BUDGETS,
  LK_CONTEXT_65536_BUDGETS,
  LK_PROVIDER_CONTEXT_BUDGETS,
  LK_LONG_RUN_BUDGETS,
  LK_RECOVERABLE_RUN_BUDGETS,
  LK_UNATTENDED_RUN_BUDGETS,
  LK_LINUX_JETBRAINS_RETRY_BUDGETS,
  LK_LINUX_JETBRAINS_RETRY_SAMPLE,
  LK_SOL61_RUN_BUDGETS,
} from "./verify01-lk-followup.mjs";
import {
  createBoundedDiagnosticBroker,
  parseDiagnosticJson,
  requestFixedDiagnosticEndpoint,
} from "./verify01-volcengine-diagnostic-broker.mjs";

export const LK_BROKER = Object.freeze({
  endpoint: LK_CHANNEL.addresses.primary + "/v1/chat/completions",
  provider: "lk",
  model: "gpt-6.2-sol",
  protocol: "chat-completions",
  maximumRequestsPerTask: 24,
  maximumRequestBytes: 256 * 1024,
  maximumResponseBytes: 16 * 1024 * 1024,
  maximumAnswerTokens: 8192,
  timeoutMs: 180000,
  connectionAttemptTimeoutMs: 5000,
  usageAccounting: "completion-with-optional-separate-reasoning/v1",
  allowNullTypeOnToolContinuation: true,
  formalSample: false,
});

const tools = new Set([
  "read_file",
  "search_files",
  "list_dir",
  "write_file",
  "edit_file",
  "edit_file_hashed",
]);
const requestFields = new Set([
  "model",
  "messages",
  "tools",
  "stream",
  "stream_options",
  "max_tokens",
]);
const check = (valid, code) => {
  if (!valid) throw new Error("DIAGNOSTIC_LK_" + code);
};
const count = (value) => Number.isSafeInteger(value) && value >= 0;

export function lkDiagnosticBody(
  input,
  {
    allowTextOnlyRequests = false,
    budgetCheckpoint = false,
    checkpointRequestsLeft,
  } = {},
  maximumAnswerTokens = LK_BROKER.maximumAnswerTokens,
  model = LK_BROKER.model,
) {
  check(input?.model === model, "MODEL_MISMATCH");
  check(
    Object.keys(input).every((key) => requestFields.has(key)),
    "UNEXPECTED_FIELD",
  );
  check(
    input.stream === undefined || typeof input.stream === "boolean",
    "INVALID_STREAM_MODE",
  );
  check(
    Array.isArray(input.messages) && input.messages.length > 0,
    "MESSAGES_REQUIRED",
  );
  for (const message of input.messages) {
    check(
      ["system", "user", "assistant", "tool"].includes(message?.role),
      "MESSAGE_ROLE_INVALID",
    );
    check(
      message.content == null || typeof message.content === "string",
      "NON_TEXT_MESSAGE",
    );
    check(
      message.tool_calls === undefined ||
        (message.role === "assistant" &&
          Array.isArray(message.tool_calls) &&
          message.tool_calls.every(
            (call) =>
              call?.type === "function" && tools.has(call.function?.name),
          )),
      "MESSAGE_TOOL_FORBIDDEN",
    );
  }
  check(
    (allowTextOnlyRequests && input.tools === undefined) ||
      (Array.isArray(input.tools) &&
        (allowTextOnlyRequests || input.tools.length > 0) &&
        input.tools.every(
          (tool) => tool?.type === "function" && tools.has(tool.function?.name),
        )),
    "FILE_TOOLS_REQUIRED",
  );
  check(
    input.max_tokens === undefined ||
      (count(input.max_tokens) && input.max_tokens > 0),
    "OUTPUT_LIMIT_INVALID",
  );
  const stream = input.stream === true;
  const finalCheckpoint = checkpointRequestsLeft === 1;
  const checkpointPrompt = finalCheckpoint
    ? "This is the final provider request. Respond using the files and observations already available. State what was verified and report any unfinished work."
    : checkpointRequestsLeft !== undefined
      ? `The diagnostic has ${checkpointRequestsLeft} physical provider requests left, including this one. Save the strongest complete candidate now. Use any remaining tool requests for focused readback and required verification. Reserve the last request for a final response.`
      : "Only two physical provider requests remain at most. Stop exploration now. Write completed candidate files using the allowed file tools, then finish with a concise final response in the remaining request. Report incomplete work; do not claim unrun tests passed.";
  return {
    model: input.model,
    messages:
      budgetCheckpoint || finalCheckpoint
        ? [
            ...input.messages,
            {
              role: "user",
              content: checkpointPrompt,
            },
          ]
        : input.messages,
    ...(input.tools?.length && !finalCheckpoint ? { tools: input.tools } : {}),
    stream,
    ...(stream ? { stream_options: { include_usage: true } } : {}),
    max_tokens: Math.min(
      input.max_tokens ?? maximumAnswerTokens,
      maximumAnswerTokens,
    ),
  };
}

function validateUsage(usage, finish) {
  check(["stop", "tool_calls", "length"].includes(finish), "FINISH_UNKNOWN");
  check(
    usage &&
      [usage.prompt_tokens, usage.completion_tokens, usage.total_tokens].every(
        count,
      ),
    "USAGE_UNKNOWN",
  );
  const reasoning = usage.completion_tokens_details?.reasoning_tokens;
  check(reasoning === undefined || count(reasoning), "USAGE_INCONSISTENT");
  const outputTokens = usage.total_tokens - usage.prompt_tokens;
  // LK can include reasoning in completion_tokens or add it separately to
  // total_tokens. Keep the reported fields intact for receipt verification.
  const includesReasoning =
    outputTokens === usage.completion_tokens &&
    (reasoning ?? 0) <= usage.completion_tokens;
  const separateReasoning =
    reasoning > 0 && outputTokens - usage.completion_tokens === reasoning;
  check(includesReasoning || separateReasoning, "USAGE_INCONSISTENT");

  return { usage, finish };
}

function readJsonUsage(raw, model = LK_BROKER.model) {
  const response = parseDiagnosticJson(raw);
  check(
    response?.model === model && !Object.hasOwn(response, "error"),
    "RESPONSE_MODEL_UNKNOWN",
  );
  check(
    Array.isArray(response.choices) && response.choices.length === 1,
    "CHOICES_INVALID",
  );
  const [choice] = response.choices;
  const message = choice?.message;
  check(choice.index === 0 && message?.role === "assistant", "CHOICE_INVALID");
  check(
    message.tool_calls === undefined ||
      (Array.isArray(message.tool_calls) &&
        message.tool_calls.every(
          (call) =>
            call?.type === "function" &&
            tools.has(call.function?.name) &&
            typeof call.id === "string" &&
            typeof call.function.arguments === "string",
        )),
    "OUTPUT_TOOL_FORBIDDEN",
  );
  check(
    choice.finish_reason !== "tool_calls" || message.tool_calls?.length > 0,
    "MISSING_OUTPUT_TOOL",
  );
  return validateUsage(response.usage, choice.finish_reason);
}

function reportedUsage(usage) {
  if (
    !usage ||
    ![usage.prompt_tokens, usage.completion_tokens, usage.total_tokens].every(
      count,
    ) ||
    usage.total_tokens < usage.prompt_tokens + usage.completion_tokens
  )
    return undefined;
  return {
    prompt_tokens: usage.prompt_tokens,
    completion_tokens: usage.completion_tokens,
    total_tokens: usage.total_tokens,
  };
}

function readStreamUsage(
  raw,
  model = LK_BROKER.model,
  incompleteStreamReplay = false,
) {
  let usage,
    finish,
    done = false,
    modelSeen = false,
    awaitingProviderError = false;
  let upstreamError;
  const toolNames = new Map();
  for (const block of raw.replaceAll("\r\n", "\n").split("\n\n")) {
    const data = block
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) continue;
    if (upstreamError && data === "[DONE]") break;
    check(!done, "DATA_AFTER_TERMINAL");
    if (data === "[DONE]") {
      check(!awaitingProviderError, "CHOICES_INVALID");
      done = true;
      continue;
    }
    let event;
    try {
      event = parseDiagnosticJson(data);
    } catch (error) {
      if (upstreamError) break;
      throw error;
    }
    if (upstreamError) {
      if (Array.isArray(event?.choices) && event.choices.length === 0) {
        const report = reportedUsage(event.usage);
        if (report) {
          upstreamError.reportedUsage ??= report;
          if (
            JSON.stringify(upstreamError.reportedUsage) !==
            JSON.stringify(report)
          ) {
            delete upstreamError.reportedUsage;
            break;
          }
        }
      }
      continue;
    }
    const providerError = chatCompletionsFrameError(
      event,
      incompleteStreamReplay,
    );
    const identifiers = [providerError?.type, providerError?.code].filter(
      (id) => id != null && id !== "",
    );
    if (
      identifiers.length &&
      identifiers.every((id) => id === "upstream_error")
    ) {
      upstreamError = Object.assign(new Error("DIAGNOSTIC_LK_PROVIDER_ERROR"), {
        providerStreamType: "upstream_error",
        reportedUsage: reportedUsage(event?.usage ?? usage),
      });
      continue;
    }
    check(event && !Object.hasOwn(event, "error"), "PROVIDER_ERROR");
    check(!awaitingProviderError, "CHOICES_INVALID");
    if (event.model !== undefined) {
      check(event.model === model, "RESPONSE_MODEL_UNKNOWN");
      modelSeen = true;
    }
    if (event.usage != null) {
      check(
        usage === undefined ||
          JSON.stringify(usage) === JSON.stringify(event.usage),
        "CONFLICTING_USAGE",
      );
      usage = event.usage;
    }
    // LK can send this trailer after usage when the upstream stream ends early.
    // The next frame must still report an error. A trailer cannot complete a reply.
    if (
      event.model === model &&
      event.choices === null &&
      event.usage === null &&
      usage !== undefined &&
      finish === undefined
    ) {
      awaitingProviderError = true;
      continue;
    }
    check(
      Array.isArray(event.choices) && event.choices.length <= 1,
      "CHOICES_INVALID",
    );
    for (const choice of event.choices) {
      check(choice?.index === 0, "CHOICE_INVALID");
      if (choice.finish_reason) {
        check(
          finish === undefined || finish === choice.finish_reason,
          "CONFLICTING_FINISH",
        );
        finish = choice.finish_reason;
      }
      for (const call of choice.delta?.tool_calls || []) {
        check(
          count(call?.index) &&
            (call.type === undefined ||
              call.type === "function" ||
              (LK_BROKER.allowNullTypeOnToolContinuation &&
                call.type === null &&
                toolNames.has(call.index))),
          "TOOL_DELTA_INVALID",
        );
        const name = call.function?.name ?? "";
        check(typeof name === "string", "TOOL_DELTA_INVALID");
        toolNames.set(call.index, (toolNames.get(call.index) ?? "") + name);
      }
    }
  }
  if (upstreamError) throw upstreamError;
  check(!awaitingProviderError, "CHOICES_INVALID");
  if (
    incompleteStreamReplay &&
    modelSeen &&
    finish === undefined &&
    toolNames.size === 0 &&
    (!done || usage !== undefined)
  ) {
    // The broker held every frame back. An early EOF or a usage-only
    // terminator still leaves the request unsettled and its usage unconfirmed.
    const unconfirmedUsage = reportedUsage(usage);
    if (usage === undefined || unconfirmedUsage)
      throw Object.assign(new Error("DIAGNOSTIC_LK_INCOMPLETE_STREAM"), {
        providerStreamType: "incomplete_stream",
        reportedUsage: unconfirmedUsage,
      });
  }
  check(done && modelSeen, "INCOMPLETE_STREAM");
  check(
    [...toolNames.values()].every((name) => tools.has(name)),
    "OUTPUT_TOOL_FORBIDDEN",
  );
  check(finish !== "tool_calls" || toolNames.size > 0, "MISSING_OUTPUT_TOOL");
  return validateUsage(usage, finish);
}

function checkOutputLimit(row, body, contextWindowTokens) {
  const outputTokens = row.usage.total_tokens - row.usage.prompt_tokens;
  check(outputTokens <= body.max_tokens, "OUTPUT_LIMIT_EXCEEDED");
  if (contextWindowTokens !== undefined)
    check(
      row.usage.total_tokens <= contextWindowTokens,
      "CONTEXT_LIMIT_EXCEEDED",
    );
}

export function lkDiagnosticJsonUsage(raw, body) {
  const result = readJsonUsage(raw);
  checkOutputLimit(result, body);
  return result;
}

export function lkDiagnosticStreamUsage(raw, body) {
  const result = readStreamUsage(raw);
  checkOutputLimit(result, body);
  return result;
}

export function lkDiagnosticPolicy(budgets) {
  const unattended =
    budgets?.modelTurns === LK_UNATTENDED_RUN_BUDGETS.modelTurns;
  if (unattended || budgets?.modelTurns === LK_LONG_RUN_BUDGETS.modelTurns) {
    const recoverable = budgets.providerRetries === 1;
    const incompleteStreamReplay =
      recoverable && budgets.incompleteStreamReplay === true;
    const unattendedBudgets =
      budgets.physicalRequests ===
      LK_LINUX_JETBRAINS_RETRY_BUDGETS.physicalRequests
        ? LK_LINUX_JETBRAINS_RETRY_BUDGETS
        : LK_UNATTENDED_RUN_BUDGETS;
    const expected = unattended
      ? unattendedBudgets
      : recoverable
        ? budgets.model === undefined
          ? LK_RECOVERABLE_RUN_BUDGETS
          : LK_SOL61_RUN_BUDGETS
        : LK_LONG_RUN_BUDGETS;
    assert.deepEqual(
      budgets,
      incompleteStreamReplay
        ? { ...expected, incompleteStreamReplay: true }
        : expected,
      "unsupported LK budget profile",
    );
    return Object.freeze({
      ...LK_BROKER,
      model: expected.model ?? LK_BROKER.model,
      maximumRequestsPerTask: budgets.physicalRequests,
      maximumAnswerTokens: budgets.outputTokens,
      ...(recoverable ? { retries: 1 } : {}),
      ...(incompleteStreamReplay ? { incompleteStreamReplay: true } : {}),
    });
  }
  if (budgets?.modelTurns !== 40) return LK_BROKER;
  const extended =
    budgets.outputTokens === LK_EXTENDED_OUTPUT_BUDGETS.outputTokens;
  const providerContext = budgets.contextPolicy === "provider";
  const contextBudget = [
    LK_WIDER_CONTEXT_BUDGETS,
    LK_CONTEXT_65536_BUDGETS,
  ].find(
    (profile) => profile.contextWindowTokens === budgets.contextWindowTokens,
  );
  assert.deepEqual(
    budgets,
    providerContext
      ? LK_PROVIDER_CONTEXT_BUDGETS
      : (contextBudget ??
          (extended ? LK_EXTENDED_OUTPUT_BUDGETS : LK_FOLLOWUP_BUDGETS)),
    "unsupported LK budget profile",
  );
  return Object.freeze({
    ...LK_BROKER,
    maximumRequestsPerTask: budgets.physicalRequests,
    maximumAnswerTokens: budgets.outputTokens,
    ...(extended && !providerContext
      ? { contextWindowTokens: budgets.contextWindowTokens ?? 32768 }
      : {}),
  });
}

export async function createLkDiagnosticBroker(options) {
  const policy = lkDiagnosticPolicy(options.executionBudgets);
  if (
    policy.maximumRequestsPerTask ===
    LK_LINUX_JETBRAINS_RETRY_BUDGETS.physicalRequests
  )
    assert.deepEqual(options.allowedTaskIds, [LK_LINUX_JETBRAINS_RETRY_SAMPLE]);
  return createBoundedDiagnosticBroker(options, {
    policy,
    maximumRequestAllowance: policy.maximumRequestsPerTask,
    route: "/v1/chat/completions",
    basePath: "/v1",
    request: (body, key, config) =>
      requestFixedDiagnosticEndpoint(body, key, config, policy),
    body: (input, options) =>
      lkDiagnosticBody(
        input,
        options,
        policy.maximumAnswerTokens,
        policy.model,
      ),
    sseUsage: (raw) =>
      readStreamUsage(raw, policy.model, policy.incompleteStreamReplay),
    checkUsagePolicy: (row, body) =>
      checkOutputLimit(row, body, policy.contextWindowTokens),
    safeStreamError: (error) =>
      error.providerStreamType === "upstream_error" ? "upstream_error" : null,
    retryableResponse: (error, response) =>
      (error.message === "DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN" &&
        (response?.status == null || response.status === 200)) ||
      (response?.status === 200 &&
        (error.providerStreamType === "upstream_error" ||
          error.providerStreamType === "incomplete_stream")),
    reportedUsageAfterFailure: (error) => error.reportedUsage,
    jsonUsage: (raw) => readJsonUsage(raw, policy.model),
    estimateField: "tokenOnlyEstimateUsd",
    billedField: "actualBilledCostUsd",
    defaultThinkingPreserved: true,
  });
}
