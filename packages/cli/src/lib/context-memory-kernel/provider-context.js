import { isDeepStrictEqual } from "node:util";
import {
  canonicalDigest,
  canonicalJson,
  isProtected,
  normalizeContextItem,
} from "@chainlesschain/context-memory-kernel";
import { resolveModelCapabilityProfile } from "../model-capabilities.js";
import { foldSelectedReadPages } from "../provider-tool-result-projection.js";
import {
  hasDefaultCodingGuidance,
  projectCodingToolGuidance,
} from "../coding-task-guidance.js";
import { raceWithAbort } from "../abort-utils.js";
import { createCliContextMemoryRuntime } from "./runtime.js";
import {
  contextItemsToMessagesWithSources,
  memoryRecordsToContextItems,
  messagesToContextItems,
} from "./message-adapter.js";
import {
  adjustContextImageTokenEstimates,
  captureContextImageTransport,
  restoreContextImageTransport,
} from "./context-image-transport.js";

export const SEMANTIC_CANDIDATE_REQUEST_SCHEMA =
  "chainlesschain.context-memory-semantic-candidate-request/v1";

const PROVIDER_SOURCE_MAPPINGS = new WeakMap();
const PROVIDER_SOURCE_REQUEST_DOMAIN =
  "chainlesschain.cli-provider-source-request/v1";

function freezeSourceSnapshot(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeSourceSnapshot(child);
    Object.freeze(value);
  }
  return value;
}

/** Only the actual planning exit can mint a mapping for an exact request. */
export function getCanonicalProviderSourceMapping(plan, request) {
  const captured = PROVIDER_SOURCE_MAPPINGS.get(plan);
  if (!captured) return null;
  try {
    if (
      canonicalDigest(request, PROVIDER_SOURCE_REQUEST_DOMAIN) !==
      captured.requestDigest
    )
      return null;
  } catch {
    return null;
  }
  return captured.rows;
}

function defaultAdmissions(sessionId, options) {
  const candidates = [
    { scope: "session", scopeId: sessionId },
    { scope: "agent", scopeId: options.agentId || sessionId },
    { scope: "user", scopeId: options.userId || "local-user" },
  ];
  const configured = options.contextMemoryScopeAdmissions;
  if (
    configured != null &&
    (!Array.isArray(configured) || configured.length === 0)
  ) {
    throw new TypeError(
      "contextMemoryScopeAdmissions must contain at least one explicit scope",
    );
  }
  const admissions = configured ?? candidates;
  const seen = new Set();
  return admissions.filter((entry) => {
    const key = `${entry.scope}\0${entry.scopeId || ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function semanticCandidateProvider(options) {
  const provider = options.contextMemorySemanticCandidateProvider;
  if (provider == null) return null;
  if (typeof provider !== "function") {
    throw new TypeError(
      "contextMemorySemanticCandidateProvider must be a function",
    );
  }
  return provider;
}

/**
 * Ask a host-owned semantic index for opaque record identifiers. The host sees
 * the query and admission boundary but never receives canonical record content;
 * the kernel later validates every returned revision/digest and applies its
 * lifecycle, scope, expiry, and sink filters before ranking.
 */
async function resolveSemanticCandidates({
  provider,
  sessionId,
  query,
  sink,
  scopeAdmissions,
  limit,
  signal,
}) {
  if (!provider) return undefined;
  signal?.throwIfAborted();
  const request = Object.freeze({
    schema: SEMANTIC_CANDIDATE_REQUEST_SCHEMA,
    sessionId,
    query,
    sink,
    scopeAdmissions: Object.freeze(
      scopeAdmissions.map((entry) => Object.freeze({ ...entry })),
    ),
    limit,
    maxCandidates: 1000,
  });
  // Attach cancellation observers before invoking host code. A source may
  // ignore Stop, or abort synchronously and then reject; neither can revive
  // this request or produce an unhandled late rejection. The live signal is
  // a host control, never part of the serialized semantic request contract.
  const candidates = await raceWithAbort(
    Promise.resolve().then(() => {
      signal?.throwIfAborted();
      return provider(request, Object.freeze({ signal }));
    }),
    signal,
    "Semantic Memory recall interrupted",
  );
  if (!Array.isArray(candidates)) {
    throw new TypeError(
      "contextMemorySemanticCandidateProvider must resolve to an array",
    );
  }
  return candidates.map((candidate) =>
    candidate && typeof candidate === "object" && !Array.isArray(candidate)
      ? Object.freeze({ ...candidate })
      : candidate,
  );
}

function toolDefinitionsToContextItems(definitionsInput, { sessionId, sink }) {
  const definitions = Array.isArray(definitionsInput) ? definitionsInput : [];
  return definitions.map((definition, index) => {
    const content = canonicalJson(definition);
    const name = String(
      definition?.function?.name || definition?.name || `tool-${index}`,
    );
    const sourceDigest = canonicalDigest(
      definition,
      "chainlesschain.cli-tool-schema/v1",
    );
    return normalizeContextItem({
      schemaVersion: 1,
      itemId: `cli-tool-${sourceDigest.slice(7, 39)}`,
      kind: "tool-schema",
      scope: "session",
      scopeId: sessionId,
      sourceRef: {
        store: "cli-tool-registry",
        id: name,
        digest: sourceDigest,
      },
      provenance: {
        source: "cli-tool-registry",
        observedAt: "1970-01-01T00:00:00.000Z",
      },
      trust: "host",
      sensitivity: "internal",
      allowedSinks: [sink],
      tokenEstimate: Math.max(
        1,
        Math.ceil(Buffer.byteLength(content, "utf8") / 4),
      ),
      priority: Math.max(500_000, 600_000 - index),
      pinned: false,
      createdAt: "1970-01-01T00:00:00.000Z",
      content,
    });
  });
}

/**
 * Bind every paid provider request to one canonical plan and memory revision.
 * The returned messages are ephemeral; the authoritative transcript remains
 * the JSONL/session port and recalled memories remain independently deletable.
 */
export async function prepareCanonicalProviderContext(
  messagesInput,
  options = {},
) {
  options.signal?.throwIfAborted();
  const messages = Array.isArray(messagesInput) ? messagesInput : [];
  const sessionId = String(options.sessionId || "ephemeral-cli-session");
  const planningRequested = options.contextMemorySkipPlanning !== true;
  const provider = String(options.provider || "local");
  const modelCapabilities = planningRequested
    ? resolveModelCapabilityProfile({
        provider,
        model: options.model,
        baseUrl: options.baseUrl,
        contextMemoryModelWindowTokens: options.contextMemoryModelWindowTokens,
        maxOutputTokens: options.maxOutputTokens,
      })
    : null;

  // A request cap at or above the complete model window leaves no valid input
  // allocation. Reject it before creating the memory runtime so an impossible
  // request cannot write state or reach the provider.
  if (
    modelCapabilities !== null &&
    modelCapabilities.requestMaxOutputTokens !== null &&
    modelCapabilities.requestMaxOutputTokens >=
      modelCapabilities.contextWindowTokens
  ) {
    const error = new RangeError(
      "The configured output-token cap must be smaller than the model context window",
    );
    error.code = "CC_MODEL_OUTPUT_BUDGET_EXCEEDS_WINDOW";
    throw error;
  }

  const runtime = createCliContextMemoryRuntime({
    env: options.contextMemoryEnv || process.env,
    sessionId,
    scopeKey: `cli:provider:${sessionId}`,
    ...(options.contextMemoryFilePath
      ? { memoryFilePath: options.contextMemoryFilePath }
      : {}),
  });
  if (!runtime.decision.canonical || !planningRequested) {
    return {
      messages,
      plan: null,
      recall: null,
      decision: runtime.decision,
      modelCapabilities: null,
    };
  }

  // Resolve against the final provider projection, never a pre-projection index.
  // Exact role/content/metadata matching prevents a transformed tool result or
  // an ambiguous duplicate from taking the original user's task-state binding.
  const taskBinding = options.contextMemoryRequiredUserBinding;
  const requiredUserMessage = taskBinding?.message;
  function resolveRequiredUserIndex() {
    if (requiredUserMessage == null) return null;
    const identities = messages.flatMap((message, index) =>
      message === taskBinding.original ? [index] : [],
    );
    const candidates = identities.length
      ? identities
      : taskBinding.allowContentRelocation === true
        ? messages.map((_, index) => index)
        : [];
    const matches = candidates.filter((index) => {
      const message = messages[index];
      return (
        message?.role === "user" &&
        requiredUserMessage.role === "user" &&
        isDeepStrictEqual(message, requiredUserMessage)
      );
    });
    if (matches.length !== 1 || identities.length > 1) {
      const error = new Error(
        "The current user task was lost, changed or duplicated in provider context",
      );
      error.code = "CC_AGENT_TASK_CONTEXT_LOST";
      throw error;
    }
    return matches[0];
  }
  let requiredUserIndex = resolveRequiredUserIndex();

  // Review can exclude recalled author/session data while retaining the exact
  // canonical context, tool and output-token planning boundary.
  const recallEnabled =
    options.contextMemoryRecall !== false &&
    options.memoryEnabled !== false &&
    options.contextEngine?.memoryEnabled !== false &&
    options.subAgentContract?.memory !== false;
  const candidateProvider = recallEnabled
    ? semanticCandidateProvider(options)
    : null;
  const sink = String(options.contextMemorySink || `provider.${provider}`);
  const scopeAdmissions = defaultAdmissions(sessionId, options);
  const lastUser =
    requiredUserMessage ||
    [...messages].reverse().find((message) => message?.role === "user");
  const query =
    typeof lastUser?.content === "string" && lastUser.content.trim()
      ? lastUser.content.trim().slice(0, 32 * 1024)
      : "*";
  const recallLimit = Math.max(
    1,
    Math.min(32, Number(options.contextMemoryRecallLimit) || 12),
  );
  const semanticCandidates = await resolveSemanticCandidates({
    provider: candidateProvider,
    sessionId,
    query,
    sink,
    scopeAdmissions,
    limit: recallLimit,
    signal: options.signal,
  });
  options.signal?.throwIfAborted();
  const recall = recallEnabled
    ? await runtime.recallMemory(
        {
          query,
          sink,
          scopeAdmissions,
          limit: recallLimit,
          tokenBudget: Math.max(
            1,
            Math.min(32_768, Number(options.contextMemoryRecallTokens) || 4096),
          ),
          ...(semanticCandidates === undefined ? {} : { semanticCandidates }),
        },
        { signal: options.signal },
      )
    : {
        results: [],
        memoryRevision: await runtime.memoryPort.getRevision({
          signal: options.signal,
        }),
      };
  options.signal?.throwIfAborted();
  // Recall awaits host and storage work. Revalidate the captured task and its
  // current position before image transformation and immutable item creation.
  requiredUserIndex = resolveRequiredUserIndex();
  const imageTransport = captureContextImageTransport(messages);
  const project = (request) =>
    adjustContextImageTokenEstimates(
      messagesToContextItems(request, {
        sessionId,
        allowedSinks: [sink],
        trustCurrentSystemPolicy: true,
        trustedSystemIndexes: options.contextMemoryTrustedSystemIndexes,
        deliveryReminder: options.contextMemoryDeliveryReminder,
        requiredUserMessage:
          requiredUserIndex === null
            ? null
            : {
                index: requiredUserIndex,
                message: imageTransport.messages[requiredUserIndex],
              },
        allowExternalization: false,
      }),
      imageTransport.captures,
    );
  const toolItems = toolDefinitionsToContextItems(
    options.contextMemoryToolDefinitions,
    { sessionId, sink },
  );
  const withGuidance = (messages, tools) =>
    projectCodingToolGuidance(
      messages,
      tools.map((tool) => tool.sourceRef.id),
    );
  const projected = withGuidance(imageTransport.messages, toolItems);
  let messageItems = project(projected);
  const memoryItems = memoryRecordsToContextItems(
    recall.results.map((entry) => entry.record),
    { insertionSequence: Math.max(0, messages.length - 1) },
  );
  const items = [...messageItems, ...memoryItems, ...toolItems];
  const modelWindowTokens = modelCapabilities.contextWindowTokens;
  const reservedOutputTokens = Math.min(
    modelWindowTokens - 1,
    Math.max(256, modelCapabilities.plannedOutputReserveTokens),
  );
  let safetyMarginTokens = Math.min(
    modelWindowTokens - reservedOutputTokens - 1,
    Math.max(
      64,
      Math.floor(modelWindowTokens * 0.05),
      // Some models cap input independently of the shared context window.
      // Reserve that unavailable headroom before selecting any context items.
      modelWindowTokens -
        reservedOutputTokens -
        (modelCapabilities.advertisedMaxInputTokens ?? modelWindowTokens),
    ),
  );
  const protectedTokens = items.reduce(
    (total, item) => total + (isProtected(item) ? item.tokenEstimate : 0),
    0,
  );
  const toolTokens = toolItems.reduce(
    (sum, item) => sum + (isProtected(item) ? 0 : item.tokenEstimate),
    0,
  );
  const availableInput =
    modelWindowTokens - reservedOutputTokens - safetyMarginTokens;
  const observedMargin = options[INPUT_ESTIMATE_MARGIN];
  if (Number.isSafeInteger(observedMargin) && observedMargin > 0) {
    // A learned estimate can evict optional history, but cannot expand the
    // budget or take the space needed for protected records and tool schemas.
    const recoveryHeadroom = Math.max(32, Math.floor(availableInput * 0.05));
    safetyMarginTokens += Math.min(
      observedMargin,
      Math.floor(modelWindowTokens / 4),
      Math.max(
        0,
        availableInput - recoveryHeadroom - protectedTokens - toolTokens,
      ),
    );
  }
  const inputBudget =
    modelWindowTokens - reservedOutputTokens - safetyMarginTokens;
  const desiredRecoveryReserveTokens = Math.min(
    Math.max(32, Math.floor(inputBudget * 0.05)),
    Math.max(0, inputBudget - 1),
  );
  // The recovery reserve is a soft allocation. It must yield to protected
  // current-turn state, which is already part of this provider request.
  const recoveryReserveTokens = Math.min(
    desiredRecoveryReserveTokens,
    Math.max(0, inputBudget - protectedTokens),
  );
  // Read hints are a request-only copy of previous observations. They can
  // exceed the size of a whole fresh tool batch. Omit only that supplement
  // if it would evict the batch, before computing the authoritative digest.
  const evidenceBudget =
    inputBudget - recoveryReserveTokens - protectedTokens - toolTokens;
  const optionalId = options.contextMemoryOptionalReadContextId;
  const evidence = messageItems.findLast(
    (item) => item.kind === "tool-evidence",
  );
  if (optionalId && evidence?.tokenEstimate > evidenceBudget) {
    const index = projected.findLastIndex((m) => m.role === "tool");
    const result = projected[index];
    if (
      result?.tool_call_id === optionalId &&
      index > evidence.sourceRef.eventSequence &&
      typeof result.content === "string"
    ) {
      let value;
      try {
        value = JSON.parse(result.content);
      } catch {
        // A host projection may have replaced the JSON envelope.
      }
      if (Array.isArray(value?.retainedReadContext)) {
        delete value.retainedReadContext;
        const reduced = projected.slice();
        reduced[index] = { ...result, content: JSON.stringify(value) };
        const fallback = project(reduced);
        const group = fallback.findLast(
          (item) => item.kind === "tool-evidence",
        );
        if (group?.tokenEstimate <= evidenceBudget) messageItems = fallback;
      }
    }
  }
  const budget = {
    modelWindowTokens,
    reservedOutputTokens,
    safetyMarginTokens,
    recoveryReserveTokens,
    sink,
    scopeAdmissions,
    partitionCeilings: {
      "trusted-system": inputBudget,
      "working-state": inputBudget,
      "tools-and-skills": inputBudget,
      conversation: inputBudget,
      "tool-evidence": inputBudget,
      "memory-and-rules": Math.max(1, Math.floor(inputBudget * 0.12)),
    },
    policyVersion: String(
      options.contextMemoryPolicyVersion || "cli-provider-v1",
    ),
    modelProfile:
      `${modelCapabilities.profileId}:${modelCapabilities.digest}`.slice(
        0,
        256,
      ),
    memoryRevision: recall.memoryRevision,
  };
  const contextHead = options.contextMemorySessionHead;
  const planFor = (tools) =>
    runtime.kernel.planContext({
      ...budget,
      items: [...messageItems, ...memoryItems, ...tools],
      sessionHead:
        contextHead ||
        canonicalDigest(
          messageItems.map((item) => item.digest),
          "chainlesschain.cli-provider-context-head/v1",
        ),
    });
  // A tight budget can drop a tool schema. Rebuild only the host policy
  // against that smaller selection before committing the source mapping.
  // Hold the captured user task, evidence and memory revision fixed. Each
  // additional pass strictly decreases the tool set and never restores one.
  const base = hasDefaultCodingGuidance(imageTransport.messages[0])
    ? { ...imageTransport.messages[0] }
    : null;
  let instruction = projected[0]?.content;
  let admitted = toolItems;
  let plan = await planFor(admitted);
  while (base && admitted.length) {
    options.signal?.throwIfAborted();
    const selected = plan.selected.filter(
      (item) => item.kind === "tool-schema",
    );
    if (selected.length === admitted.length) break;
    const [updated] = withGuidance([base], selected);
    if (updated.content === instruction) break;
    instruction = updated.content;
    [messageItems[0]] = messagesToContextItems([updated], {
      sessionId,
      allowedSinks: [sink],
      trustCurrentSystemPolicy: true,
      allowExternalization: false,
    });
    admitted = selected;
    plan = await planFor(admitted);
  }
  options.signal?.throwIfAborted();
  const expanded = contextItemsToMessagesWithSources(
    plan.selected.filter((item) => item.kind !== "tool-schema"),
    { sessionId },
  );
  // Capture immutable authority facts before publishing the plan to a host.
  // A generator consumer can pause for arbitrary work after context planning.
  const expectedRevision = recall.memoryRevision;
  const signal = options.signal;
  const selectedMemoryIds = new Set(
    plan.selected
      .filter((item) => item.kind === "memory")
      .map((item) => item.sourceRef.id),
  );
  const expirations = recall.results
    .filter((entry) => selectedMemoryIds.has(entry.record.memoryId))
    .map((entry) => entry.record.retentionPolicy.expiresAt)
    .filter(Boolean)
    .map(Date.parse);
  const expiresAt = expirations.length ? Math.min(...expirations) : null;
  const explicitSink = Boolean(options.contextMemorySink);
  const dispatchSignal = (controls) =>
    signal && controls?.signal
      ? AbortSignal.any([signal, controls.signal])
      : signal || controls?.signal;
  function assertDispatchOpen(destination, controls = {}) {
    signal?.throwIfAborted();
    controls.signal?.throwIfAborted();
    if (!recallEnabled) return;
    if (
      (expiresAt !== null && Date.now() >= expiresAt) ||
      (!explicitSink &&
        destination?.provider != null &&
        `provider.${destination.provider}` !== sink)
    ) {
      const error = new Error(
        "Memory authorization expired or its provider changed before dispatch",
      );
      error.code = "revision_conflict";
      error.noReplay = true;
      throw error;
    }
  }
  async function assertCurrent(destination, controls = {}) {
    assertDispatchOpen(destination, controls);
    if (!recallEnabled) return;
    const currentRevision = await runtime.memoryPort.getRevision({
      signal: dispatchSignal(controls),
    });
    assertDispatchOpen(destination, controls);
    if (currentRevision !== expectedRevision) {
      const error = new Error(
        "Memory authorization changed before provider dispatch; prepare a fresh context",
      );
      error.code = "revision_conflict";
      error.details = { expectedRevision, currentRevision };
      error.noReplay = true;
      throw error;
    }
  }
  // Image restoration replaces content only, preserving the expansion order.
  const restored = restoreContextImageTransport(
    expanded.messages,
    imageTransport.captures,
  );
  const restoredMessages = foldSelectedReadPages(
    restored,
    options.contextMemoryReadProof,
  );
  const rows = plan.selected.map((item, selectedIndex) => ({
    selectedIndex,
    digest: item.digest,
    kind: item.kind,
    derived:
      Array.isArray(item.provenance?.parentDigests) &&
      item.provenance.parentDigests.length > 0,
    slots: [],
  }));
  const matchedMessages = new Set();
  for (const source of expanded.sources) {
    const index = rows.findIndex(
      (row) =>
        row.kind !== "tool-schema" &&
        row.digest === source.digest &&
        row.kind === source.kind &&
        !matchedMessages.has(row.selectedIndex),
    );
    if (index < 0)
      throw new TypeError("Provider message source is outside its plan");
    matchedMessages.add(index);
    if (
      source.messageIndexes.some(
        (slot) => restoredMessages[slot] !== restored[slot],
      )
    )
      rows[index].derived = true;
    rows[index].slots = source.messageIndexes.map((index) => ({
      kind: "message",
      index,
    }));
  }
  const selectedToolDefinitions = [];
  const selectedToolNames = [];
  const matchedTools = new Set();
  // Match the selected item, not its callable name. Same-name definitions
  // remain distinct, and transport definitions retain registry input order.
  for (const item of toolItems) {
    const index = rows.findIndex(
      (row) =>
        row.kind === "tool-schema" &&
        row.digest === item.digest &&
        !matchedTools.has(row.selectedIndex),
    );
    if (index < 0) continue;
    matchedTools.add(index);
    rows[index].slots.push({
      kind: "tool",
      index: selectedToolDefinitions.length,
    });
    selectedToolDefinitions.push(JSON.parse(item.content));
    selectedToolNames.push(item.sourceRef.id);
  }
  if (rows.some((row) => row.slots.length === 0))
    throw new TypeError("Provider source has no captured request slot");
  const requestDigest = canonicalDigest(
    {
      messages: restoredMessages,
      tools: selectedToolDefinitions,
    },
    PROVIDER_SOURCE_REQUEST_DOMAIN,
  );
  // Retain only the request commitment and source positions, not image/source bytes.
  PROVIDER_SOURCE_MAPPINGS.set(
    plan,
    Object.freeze({
      requestDigest,
      rows: freezeSourceSnapshot(rows),
    }),
  );
  const prepared = {
    messages: restoredMessages,
    selectedToolNames,
    selectedToolDefinitions: freezeSourceSnapshot(selectedToolDefinitions),
    plan,
    recall,
    decision: runtime.decision,
    modelCapabilities,
  };
  // Keep host capabilities and authority paths out of serialized plan evidence.
  return Object.defineProperties(prepared, {
    admissionEnabled: { value: recallEnabled },
    assertCurrent: { value: assertCurrent },
    assertDispatchOpen: { value: assertDispatchOpen },
    dispatchResource: {
      value: recallEnabled
        ? Object.freeze({
            key:
              process.platform === "win32"
                ? runtime.memoryPort.filePath.toLowerCase()
                : runtime.memoryPort.filePath,
            revision: expectedRevision,
            withLock: (operation, controls = {}) =>
              runtime.memoryPort.withRevisionGuard(
                expectedRevision,
                operation,
                {
                  signal: dispatchSignal(controls),
                },
              ),
          })
        : null,
    },
  });
}

export const INPUT_ESTIMATE_MARGIN = Symbol("input-estimate-margin");

export function estimateLogicalInputTokens(
  messages,
  tools,
  { sessionId, sink },
) {
  return [
    ...messagesToContextItems(messages, { sessionId, allowedSinks: [sink] }),
    ...toolDefinitionsToContextItems(tools, { sessionId, sink }),
  ].reduce((sum, item) => sum + item.tokenEstimate, 0);
}

export { defaultAdmissions, toolDefinitionsToContextItems };
