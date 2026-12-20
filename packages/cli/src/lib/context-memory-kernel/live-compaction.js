import { isDeepStrictEqual } from "node:util";
import {
  resolveTaskBinding,
  taskBindingMatchCount,
  advanceTaskBinding,
} from "./task-binding.js";
import { randomUUID } from "node:crypto";
import {
  canonicalDigest,
  InMemorySessionContextPort,
  getCompactionPlanRejection,
  isProtected,
  planContext,
} from "@chainlesschain/context-memory-kernel";
import { sessionExists } from "../../harness/jsonl-session-store.js";
import {
  estimateMessagesTokens,
  isLocalCompactionResult,
} from "../../harness/prompt-compressor.js";
import {
  buildExtractiveHandoff,
  formatStructuredHandoff,
} from "../../harness/structured-handoff.js";
import {
  contextItemsToMessages,
  createSummaryContextItem,
  messagesToContextItems,
} from "./message-adapter.js";
import { JsonlSessionContextPort } from "./jsonl-session-context-port.js";
import { createCliContextMemoryRuntime } from "./runtime.js";
import {
  collectFileReadProgress,
  fileReadProgressBody,
  formatFileReadProgress,
} from "../read-file-page.js";
import { projectRuntimeTokenUsage } from "../runtime-usage-ledger.js";
import { isCompactionHostBase } from "../compaction-host-provenance.js";
import {
  projectCanonicalResumeMessages,
  getDurableSystemMessageProvenance,
  isRuntimeOnlySessionMessage,
} from "../session-message-provenance.js";

const rejectedCompactionUsage = new WeakMap();

// Only the owned canonical adapter can associate an error with its completed
// summarizer. A caller-supplied error property is never a settlement authority.
export function getRejectedCompactionUsage(error) {
  return error && typeof error === "object"
    ? rejectedCompactionUsage.get(error) || null
    : null;
}

function contextTokens(items) {
  return items.reduce((total, item) => total + item.tokenEstimate, 0);
}

function compactionStats(event, outputMessages, summaryStats, trigger) {
  const originalMessages = Number(event.metadata?.inputMessageCount) || 0;
  const originalTokens = Number(event.metadata?.originalTokens) || 0;
  const compressedTokens = estimateMessagesTokens(outputMessages);
  return {
    ...(summaryStats || {}),
    strategy: event.strategy,
    trigger,
    originalMessages,
    compressedMessages: outputMessages.length,
    originalTokens,
    compressedTokens,
    saved: Math.max(0, originalTokens - compressedTokens),
    canonical: event,
    canonicalAlreadySettled: true,
  };
}

class CallbackSessionContextPort extends InMemorySessionContextPort {
  constructor({
    sessionId,
    messages,
    memoryRevision,
    commit,
    trigger,
    summaryStats,
    head,
    physicalAuthority,
    allowExternalization = false,
    requiredUserMessages = [],
  }) {
    const initialHead =
      head ||
      canonicalDigest(
        { sessionId, messages },
        "chainlesschain.cli-live-session-head/v1",
      );
    super([
      {
        sessionId,
        head: initialHead,
        memoryRevision,
        items: messagesToContextItems(messages, {
          sessionId,
          allowExternalization,
          requiredUserMessages,
        }),
      },
    ]);
    this.commit = commit;
    this.sessionId = sessionId;
    this.expectedMessages = [...messages];
    this.trigger = trigger;
    this.summaryStats = summaryStats;
    this.physicalAuthority = physicalAuthority === true;
  }

  async appendCompaction(event, expectedHead) {
    const snapshot = await this.readSnapshot(event.sessionId);
    if (!snapshot || snapshot.head !== expectedHead) {
      return { ok: false, currentHead: snapshot?.head || null };
    }
    const outputMessages = contextItemsToMessages(event.outputItems, {
      sessionId: this.sessionId,
    });
    const stats = compactionStats(
      event,
      outputMessages,
      this.summaryStats(),
      this.trigger,
    );
    const result = await this.commit(stats, outputMessages, {
      expectedMessages: this.expectedMessages,
      liveExpectedMessages: this.expectedMessages,
      trigger: this.trigger,
    });
    if (result === false || result?.ok === false || result?.stale === true) {
      return { ok: false, currentHead: result?.currentHead || null };
    }
    const inMemory = await super.appendCompaction(event, expectedHead);
    const physicalHead =
      result?.newHead || result?.headHash || result?.hash || null;
    if (this.physicalAuthority && !physicalHead) {
      const error = new Error(
        "canonical compaction settlement did not return its durable head",
      );
      error.code = "CC_COMPACTION_SETTLEMENT_HEAD_UNKNOWN";
      error.outcomeUnknown = true;
      throw error;
    }
    if (!physicalHead) return inMemory;
    const state = this.sessions.get(event.sessionId);
    if (state) state.head = physicalHead;
    const receipt = this.operations.get(event.operationId);
    if (receipt) {
      receipt.newHead = physicalHead;
      receipt.digest = canonicalDigest(
        receipt,
        "chainlesschain.compaction-receipt/v1",
      );
    }
    return { ok: true, newHead: physicalHead };
  }
}

function kernelBudget(compressor, ephemeralTokens = 0, messages = []) {
  const inputBudget = Math.max(
    256,
    Math.trunc(
      Number(
        compressor?.getCompactionTokenBudget?.(messages) ??
          compressor?.maxTokens,
      ),
    ) || 16_384,
  );
  const reservedOutputTokens = Math.max(
    1,
    Math.min(2048, Math.floor(inputBudget / 10)),
  );
  return {
    modelWindowTokens: inputBudget + reservedOutputTokens,
    reservedOutputTokens,
    // Live host policy/retry text still consumes the provider window even
    // though it is deliberately absent from the durable authority partition.
    safetyMarginTokens: ephemeralTokens,
    // Match provider planning for conversation and complete tool rounds. A
    // smaller tool-evidence ceiling can evict a new batch while retaining old
    // results, even when the new batch fits the global budget.
    partitionCeilings: {
      conversation: Math.max(0, inputBudget - ephemeralTokens),
      "tool-evidence": Math.max(0, inputBudget - ephemeralTokens),
    },
    recoveryReserveTokens: Math.min(
      256,
      Math.max(1, Math.floor(inputBudget * 0.05)),
    ),
  };
}

function boundLocalHandoff(
  item,
  { items, planRequest, summaryOptions, droppedMessages, compressedMessages },
) {
  const droppedIds = new Set(
    summaryOptions.parents.map(({ itemId }) => itemId),
  );
  const retained = items.filter(({ itemId }) => !droppedIds.has(itemId));
  if (retained.length + droppedIds.size !== items.length) return item;

  // Run the same planner as settlement so an already admissible handoff
  // keeps its full contents. This preview has no write or provider effects.
  const plan = planContext({ ...planRequest, items: [...retained, item] });
  const latest = items.findLast((entry) => entry.kind !== "system-policy");
  const keepLatest =
    latest?.kind === "tool-evidence" && !droppedIds.has(latest.itemId);
  const overBudget = plan.dropped.some(
    ({ itemId, reason }) =>
      (itemId === item.itemId || (keepLatest && itemId === latest.itemId)) &&
      (reason === "input_budget" || reason === "partition_ceiling"),
  );
  if (!overBudget) return item;

  // The derived handoff can outrank the tool group. Leave room for that
  // entire group and everything selected ahead of it in the original plan.
  // Use the kernel's estimates, including the existing reserve and host
  // margin. No retries of the summarizer or additional planning passes.
  const room = keepLatest
    ? plan.selectableBudget -
      contextTokens(
        retained.filter(
          (entry) => isProtected(entry) || entry.priority >= latest.priority,
        ),
      )
    : plan.selectableBudget;
  if (room <= 0) return null;

  const handoff = formatStructuredHandoff(
    buildExtractiveHandoff(droppedMessages, {
      maxContentChars: Math.min(4000, room * 2),
    }),
  );
  const bounded = createSummaryContextItem({
    ...summaryOptions,
    messages: [
      { role: "assistant", content: `[Conversation Summary]\n${handoff}` },
      ...compressedMessages.filter(
        (message) => fileReadProgressBody(message) !== null,
      ),
    ],
  });
  const smaller = bounded.tokenEstimate < item.tokenEstimate ? bounded : item;
  // Escaping, embedded read cursors and multi-byte text can still exceed
  // the remaining budget. Keep the initial selection intact in that case.
  return keepLatest && smaller.tokenEstimate > room ? null : smaller;
}

// A dropped partition can be just one complete tool round. In that case
// PromptCompressor correctly returns the pair unchanged, but selection will
// still remove it. Carry only the validated continuation as historical data.
function recoverReadProgress({
  droppedMessages,
  messages,
  sessionId,
  summaryOptions,
  items,
  planRequest,
}) {
  const readIds = new Set(
    droppedMessages
      .flatMap((message) => message.tool_calls ?? [])
      .filter((call) => call?.function?.name === "read_file" && call.id)
      .map((call) => call.id),
  );
  const entries = collectFileReadProgress(
    droppedMessages.filter(
      (message) => message.role !== "tool" || readIds.has(message.tool_call_id),
    ),
  ).filter(
    ({ fileVersion, nextRead }) =>
      fileVersion &&
      nextRead?.fileVersion === fileVersion &&
      Number.isSafeInteger(nextRead.limit) &&
      (nextRead.raw === undefined || typeof nextRead.raw === "boolean") &&
      (nextRead.hashed === undefined || typeof nextRead.hashed === "boolean") &&
      Object.keys(nextRead).every((key) =>
        [
          "path",
          "offset",
          "column",
          "limit",
          "fileVersion",
          "encoding",
          "raw",
          "hashed",
        ].includes(key),
      ),
  );
  if (!entries.length) return {};

  const droppedIds = new Set(
    summaryOptions.parents.map((parent) => parent.itemId),
  );
  const retained = items.filter((item) => !droppedIds.has(item.itemId));
  // A newer retained read (including EOF or another version) supersedes
  // the old page. Avoid adding a duplicate if the same range survived.
  const visible = collectFileReadProgress(
    contextItemsToMessages(retained, { sessionId }),
  );
  const latest = collectFileReadProgress(messages);
  const pending = entries.filter(
    (entry) =>
      latest.some((current) => isDeepStrictEqual(entry, current)) &&
      !visible.some(
        (current) =>
          current.path === entry.path &&
          current.fileVersion === entry.fileVersion &&
          isDeepStrictEqual(current.range, entry.range),
      ),
  );
  if (!pending.length) return {};
  // Use only residual space. In particular a cursor cannot displace the
  // current task, its latest tool group, or the recovery reserve.
  const plan = planContext({ ...planRequest, items: retained });
  const room = plan.selectableBudget - plan.selectedTokens;
  const count = pending.length;
  let item;
  while (pending.length && room > 0) {
    const candidate = createSummaryContextItem({
      ...summaryOptions,
      messages: [{ role: "system", content: formatFileReadProgress(pending) }],
    });
    if (candidate.tokenEstimate <= room) {
      item = candidate;
      break;
    }
    pending.shift();
  }
  const kept = item ? pending.length : 0;
  return {
    item,
    stats: {
      readProgressRetained: kept,
      ...(kept < count
        ? {
            readProgressOmitted: count - kept,
            readProgressOmittedReason: "input_budget",
          }
        : {}),
    },
  };
}

function usageReceipt(stats, provider, model) {
  if (stats?.summaryUsageUnknown === true) {
    const error = new Error(
      stats.summaryUsageUnknownReason || "semantic compaction usage is unknown",
    );
    error.code = "reconciliation_required";
    error.outcomeUnknown = true;
    throw error;
  }
  const callId = stats?.summaryCallId;
  if (!callId) return { outcome: "not_metered" };
  if (stats.summaryUsageLedgerSettled !== true || !stats.summaryUsage) {
    const error = new Error("semantic compaction usage ledger is unsettled");
    error.code = "provider_usage_unsettled";
    error.outcomeUnknown = true;
    throw error;
  }
  return {
    outcome: "settled",
    callId,
    ...(stats.summaryProvider || provider
      ? { provider: stats.summaryProvider || provider }
      : {}),
    ...(stats.summaryModel || model
      ? { model: stats.summaryModel || model }
      : {}),
    inputTokens: stats.summaryUsage.inputTokens || 0,
    outputTokens: stats.summaryUsage.outputTokens || 0,
    ledgerDigest: canonicalDigest(
      { callId, usage: stats.summaryUsage },
      "chainlesschain.cli-live-compaction-usage/v1",
    ),
  };
}

/**
 * Canonical live compaction. PromptCompressor is used only as a bounded
 * summarizer for the Kernel-selected dropped partition; it cannot commit or
 * choose the authoritative output on its own.
 */
export async function compactLiveMessagesCanonical(
  messagesInput,
  options = {},
) {
  const liveMessages = Array.isArray(messagesInput) ? [...messagesInput] : [];
  const sessionId = String(options.sessionId || `live-${randomUUID()}`);
  const operationId = String(options.operationId || `compact-${randomUUID()}`);
  const trigger = options.trigger || "auto";
  const operationNow =
    options.now ||
    new Date(Number((options.clock || Date.now)())).toISOString();
  const compressor = options.compressor;
  if (!compressor || typeof compressor.compress !== "function") {
    throw new TypeError(
      "canonical live compaction requires a compatibility summarizer",
    );
  }

  let summaryStats = null;
  let summaryReceipt = null;
  let runtime;
  let verifiedAuthoritySnapshot = null;
  const persistentSession =
    options.persist !== false &&
    Boolean(options.sessionId) &&
    sessionExists(sessionId);
  // Host policy is live-only. Durable summary/lineage systems retain their
  // private provenance and remain part of the exact authority comparison.
  // Unsaved sessions have no durable host projection: only privately admitted
  // live bases/nudges may bypass the planner, never arbitrary system messages.
  const messages = persistentSession
    ? projectCanonicalResumeMessages(liveMessages, { strict: true })
    : liveMessages.filter(
        (message) =>
          !isCompactionHostBase(message) &&
          !isRuntimeOnlySessionMessage(message),
      );
  const requiredUserBindings = (options.requiredUserBindings || []).map(
    (binding) => ({
      ...binding,
      message: structuredClone(binding.message),
      matchCount: taskBindingMatchCount(binding),
    }),
  );
  const summarizerOptions = { ...(options.compressOptions || {}) };
  delete summarizerOptions.requiredUserBindings;
  for (const binding of requiredUserBindings)
    resolveTaskBinding(liveMessages, binding);
  const ephemeralMessages = [];
  const durableSourceIndexes = new Map();
  {
    let sequence = 0;
    for (const [liveIndex, message] of liveMessages.entries()) {
      if (
        isRuntimeOnlySessionMessage(message) ||
        isCompactionHostBase(message) ||
        (persistentSession &&
          message.role === "system" &&
          !getDurableSystemMessageProvenance(message))
      )
        ephemeralMessages.push({ sequence, message });
      else {
        durableSourceIndexes.set(liveIndex, sequence);
        sequence += 1;
      }
    }
  }
  // Carry host-resolved source indexes into the verified authority projection.
  // Identical historical user text is not a substitute for this source identity.
  const requiredUserMessages = requiredUserBindings.map((binding) => ({
    index: durableSourceIndexes.get(
      resolveTaskBinding(liveMessages, binding).index,
    ),
    message: binding.message,
  }));
  const initialItems = messagesToContextItems(messages, {
    sessionId,
    allowExternalization: persistentSession,
    requiredUserMessages,
  });
  const boundItems = requiredUserMessages.map(({ index }, bindingIndex) => ({
    item: initialItems.find((item) => item.sourceRef.eventSequence === index),
    binding: requiredUserBindings[bindingIndex],
  }));
  if (typeof options.commit === "function") {
    const bootstrapRuntime = createCliContextMemoryRuntime({
      sessionId,
      scopeKey: `cli:session:${sessionId}`,
      env: options.env,
      clock: options.clock,
      memoryFilePath: options.memoryFilePath,
    });
    if (persistentSession) {
      verifiedAuthoritySnapshot = await new JsonlSessionContextPort({
        sessionId,
        requiredUserMessages,
      }).readSnapshot(sessionId);
    }
    const sessionPort = new CallbackSessionContextPort({
      sessionId,
      messages,
      memoryRevision: await bootstrapRuntime.memoryPort.getRevision(),
      commit: options.commit,
      trigger,
      summaryStats: () => summaryStats,
      allowExternalization: persistentSession,
      requiredUserMessages,
      ...(verifiedAuthoritySnapshot?.head
        ? { head: verifiedAuthoritySnapshot.head, physicalAuthority: true }
        : {}),
    });
    runtime = createCliContextMemoryRuntime({
      sessionId,
      scopeKey: `cli:session:${sessionId}`,
      env: options.env,
      clock: options.clock,
      memoryPort: bootstrapRuntime.memoryPort,
      sessionPort,
    });
  } else if (persistentSession) {
    runtime = createCliContextMemoryRuntime({
      sessionPort: new JsonlSessionContextPort({
        sessionId,
        requiredUserMessages,
      }),
      sessionId,
      scopeKey: `cli:session:${sessionId}`,
      env: options.env,
      clock: options.clock,
      memoryFilePath: options.memoryFilePath,
    });
  } else {
    const bootstrapRuntime = createCliContextMemoryRuntime({
      scopeKey: `cli:session:${sessionId}`,
      env: options.env,
      clock: options.clock,
      memoryFilePath: options.memoryFilePath,
    });
    const sessionPort = new InMemorySessionContextPort([
      {
        sessionId,
        head: canonicalDigest(
          { sessionId, messages },
          "chainlesschain.cli-live-session-head/v1",
        ),
        memoryRevision: await bootstrapRuntime.memoryPort.getRevision(),
        items: messagesToContextItems(messages, {
          sessionId,
          allowExternalization: false,
          requiredUserMessages,
        }),
      },
    ]);
    runtime = createCliContextMemoryRuntime({
      sessionId,
      scopeKey: `cli:session:${sessionId}`,
      env: options.env,
      clock: options.clock,
      memoryPort: bootstrapRuntime.memoryPort,
      sessionPort,
    });
  }
  if (!runtime.decision.canonical) {
    const error = new Error(
      "canonical live compaction is not authoritative for this cohort",
    );
    error.code = "legacy_writer_fenced";
    throw error;
  }
  if (persistentSession) {
    verifiedAuthoritySnapshot ??=
      await runtime.sessionPort.readSnapshot(sessionId);
    const inputDigest = canonicalDigest(
      initialItems.map((item) => item.digest),
      "chainlesschain.cli-live-message-set/v1",
    );
    const authorityDigest = canonicalDigest(
      verifiedAuthoritySnapshot.items.map((item) => item.digest),
      "chainlesschain.cli-live-message-set/v1",
    );
    if (inputDigest !== authorityDigest) {
      const error = new Error(
        "live messages do not match the verified session authority",
      );
      error.code = "SESSION_REVISION_STALE";
      throw error;
    }
  }

  const provider = options.provider || "provider.local";
  const model = options.model || "default";
  const memoryRevision = await runtime.memoryPort.getRevision();
  const originalTokens = estimateMessagesTokens(messages);
  const ephemeralTokens = contextTokens(
    messagesToContextItems(
      ephemeralMessages.map(({ message }) => message),
      {
        sessionId,
        allowExternalization: false,
      },
    ),
  );
  const compactionPolicy = {
    ...kernelBudget(compressor, ephemeralTokens, messages),
    sink: provider,
    scopeAdmissions: [{ scope: "session", scopeId: sessionId }],
    policyVersion: "cli-context-policy-v1",
    modelProfile: model,
    memoryRevision,
    now: operationNow,
  };
  // A message-count trigger can fire even when every context item fits.
  // Preserve previously recorded operations (including pending paid usage)
  // and use the same planner as settlement before skipping a fresh write.
  if (
    trigger === "auto" &&
    contextTokens(initialItems) + ephemeralTokens <=
      compactionPolicy.modelWindowTokens -
        compactionPolicy.reservedOutputTokens &&
    !(await runtime.sessionPort.readCompactionOperation(operationId))
  ) {
    const snapshot =
      verifiedAuthoritySnapshot ||
      (await runtime.sessionPort.readSnapshot(sessionId));
    const plan = planContext({
      ...compactionPolicy,
      items: initialItems,
      sessionHead: snapshot.head,
    });
    if (
      plan.dropped.length === 0 &&
      isDeepStrictEqual(
        contextItemsToMessages(plan.selected, { sessionId }),
        messages,
      )
    ) {
      for (const binding of requiredUserBindings)
        resolveTaskBinding(messagesInput, binding);
      const liveTokens = estimateMessagesTokens(liveMessages);
      return {
        messages: liveMessages,
        stats: {
          strategy: "none",
          originalMessages: liveMessages.length,
          compressedMessages: liveMessages.length,
          originalTokens: liveTokens,
          compressedTokens: liveTokens,
          saved: 0,
        },
        receipt: {
          status: "unchanged",
          operationId,
          sessionId,
          inputHead: snapshot.head,
        },
      };
    }
  }
  let settledOutputItems = null;
  {
    const appendCompaction = runtime.sessionPort.appendCompaction.bind(
      runtime.sessionPort,
    );
    runtime.sessionPort.appendCompaction = async (event, expectedHead) => {
      const outputMessages = contextItemsToMessages(event.outputItems, {
        sessionId,
      });
      for (const { item, binding } of boundItems) {
        resolveTaskBinding(messagesInput, binding);
        const retained = event.outputItems.filter(
          (output) => output.itemId === item.itemId,
        );
        const originalOutputs = contextItemsToMessages(
          event.outputItems.filter((output) =>
            initialItems.some(
              (input) =>
                input.itemId === output.itemId &&
                input.digest === output.digest,
            ),
          ),
          { sessionId },
        );
        // A summary can faithfully retain an older identical user turn from
        // its verified dropped parents. Such history is not a new task copy.
        const derivedParents = new Set(
          event.outputItems
            .filter(
              (output) =>
                !initialItems.some((input) => input.itemId === output.itemId),
            )
            .flatMap((output) => output.provenance.parentDigests || []),
        );
        const historicalOutputs = contextItemsToMessages(
          initialItems.filter((input) => derivedParents.has(input.digest)),
          { sessionId },
        );
        const matches = (list) =>
          list.filter((message) => isDeepStrictEqual(message, binding.message))
            .length;
        if (
          retained.length !== 1 ||
          retained[0].digest !== item.digest ||
          matches(outputMessages) >
            matches(originalOutputs) + matches(historicalOutputs)
        ) {
          const error = new Error(
            "The current user task was lost, changed or duplicated in compaction output",
          );
          error.code = "CC_AGENT_TASK_CONTEXT_LOST";
          throw error;
        }
      }
      const result = await appendCompaction(event, expectedHead);
      if (result?.ok === true) settledOutputItems = event.outputItems;
      return result;
    };
  }
  let receipt;
  try {
    receipt = await runtime.kernel.compactContext({
      operationId,
      sessionId,
      ...compactionPolicy,
      allowFallback: false,
      metadata: {
        inputMessageCount: messages.length,
        originalTokens,
        trigger,
        provider,
        model,
      },
      summarizer: async (droppedItems, context) => {
        const droppedMessages = contextItemsToMessages(droppedItems, {
          sessionId,
        });
        const result = await compressor.compress(droppedMessages, {
          preserveToolPairs: true,
          ...summarizerOptions,
        });
        summaryStats = result.stats || {};
        summaryReceipt = usageReceipt(summaryStats, provider, model);
        const reduced =
          Number(summaryStats.saved || 0) > 0 ||
          result.messages.length < droppedMessages.length;
        const summaryOptions = {
          parents: droppedItems,
          operationId: context.operationId,
          now: operationNow,
          allowExternalization: persistentSession,
        };
        let item = reduced
          ? createSummaryContextItem({
              ...summaryOptions,
              messages: result.messages,
            })
          : null;
        if (
          item &&
          summaryReceipt.outcome === "not_metered" &&
          isLocalCompactionResult(result)
        ) {
          const bounded = boundLocalHandoff(item, {
            items: initialItems,
            planRequest: {
              ...compactionPolicy,
              sessionHead: context.inputHead,
            },
            summaryOptions,
            droppedMessages,
            compressedMessages: result.messages,
          });
          if (bounded !== item) {
            item = bounded;
            summaryStats = {
              ...summaryStats,
              summaryMode: bounded ? "extractive-fallback" : "none",
              degraded: true,
              degradedReason: "local_handoff_over_budget",
            };
          }
        }
        if (!item) {
          const recovered = recoverReadProgress({
            droppedMessages,
            messages,
            sessionId,
            summaryOptions,
            items: initialItems,
            planRequest: {
              ...compactionPolicy,
              sessionHead: context.inputHead,
            },
          });
          item = recovered.item;
          if (recovered.stats)
            summaryStats = { ...summaryStats, ...recovered.stats };
        }
        return {
          items: item ? [item] : [],
          usageReceipt: summaryReceipt,
          degraded: summaryStats.degraded === true,
          ...(summaryStats.degradedReason
            ? {
                degradedReason: String(summaryStats.degradedReason).slice(
                  0,
                  160,
                ),
              }
            : {}),
        };
      },
    });
  } catch (error) {
    const rejection = getCompactionPlanRejection(error);
    if (
      rejection?.operationId === operationId &&
      rejection.sessionId === sessionId &&
      summaryReceipt !== null &&
      rejection.usageReceipt &&
      canonicalDigest(rejection.usageReceipt) ===
        canonicalDigest(summaryReceipt) &&
      summaryStats?.summaryUsageUnknown !== true
    ) {
      try {
        const usage = projectRuntimeTokenUsage({
          ...(summaryStats.summaryCallId
            ? { callId: summaryStats.summaryCallId }
            : {}),
          provider: summaryStats.summaryProvider || provider,
          model: summaryStats.summaryModel || model,
          source: "semantic-compaction",
          usage: {
            input_tokens: summaryStats.summaryUsage?.inputTokens,
            output_tokens: summaryStats.summaryUsage?.outputTokens,
            cache_read_input_tokens:
              summaryStats.summaryUsage?.cacheReadTokens ?? 0,
            cache_creation_input_tokens:
              summaryStats.summaryUsage?.cacheCreationTokens ?? 0,
          },
        });
        rejectedCompactionUsage.set(
          error,
          Object.freeze({
            ...usage,
            usage: Object.freeze(usage.usage),
            receipt: Object.freeze({ ...summaryReceipt }),
          }),
        );
      } catch {
        // Missing or invalid usage retains the caller's unknown outcome path.
      }
    }
    throw error;
  }
  if (!["committed", "degraded"].includes(receipt.status)) {
    return {
      messages: liveMessages,
      stats: {
        ...(summaryStats || {}),
        strategy: "none",
        saved: 0,
        canonicalAlreadySettled: true,
        canonicalReceipt: receipt,
      },
      receipt,
    };
  }
  const snapshot = settledOutputItems
    ? null
    : await runtime.sessionPort.readSnapshot(sessionId);
  // Reattach host policy and private retry nudges at their durable sequence
  // boundaries. They remain live, never enter the receipt, and do not move a
  // retry instruction behind tool exchanges that happened after that retry.
  const restoredMessages = [];
  let ephemeralIndex = 0;
  for (const item of [...(settledOutputItems || snapshot.items)].sort(
    (left, right) =>
      (left.sourceRef.eventSequence ?? Number.MAX_SAFE_INTEGER) -
        (right.sourceRef.eventSequence ?? Number.MAX_SAFE_INTEGER) ||
      left.itemId.localeCompare(right.itemId, "en"),
  )) {
    const sequence = item.sourceRef.eventSequence ?? Number.MAX_SAFE_INTEGER;
    while (
      ephemeralIndex < ephemeralMessages.length &&
      ephemeralMessages[ephemeralIndex].sequence <= sequence
    )
      restoredMessages.push(ephemeralMessages[ephemeralIndex++].message);
    const bound = boundItems.find((entry) => entry.item.itemId === item.itemId);
    restoredMessages.push(
      ...(bound
        ? [bound.binding.original]
        : contextItemsToMessages([item], { sessionId })),
    );
  }
  restoredMessages.push(
    ...ephemeralMessages.slice(ephemeralIndex).map(({ message }) => message),
  );
  // Advance only the host binding's known multiplicity after a verified commit;
  // older identical turns may have been legitimately summarized away.
  requiredUserBindings.forEach((_, index) => {
    advanceTaskBinding(options.requiredUserBindings[index], restoredMessages);
  });
  const liveTokens = estimateMessagesTokens(liveMessages);
  const compressedTokens = estimateMessagesTokens(restoredMessages);
  return {
    messages: restoredMessages,
    stats: {
      ...(summaryStats || {}),
      strategy:
        receipt.status === "degraded" ? "deterministic-fallback" : "canonical",
      originalMessages: liveMessages.length,
      compressedMessages: restoredMessages.length,
      originalTokens: liveTokens,
      compressedTokens,
      saved: Math.max(0, liveTokens - compressedTokens),
      canonicalAlreadySettled: true,
      canonicalReceipt: receipt,
    },
    receipt,
  };
}
