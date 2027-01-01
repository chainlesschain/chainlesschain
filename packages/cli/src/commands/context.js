/**
 * cc context [sessionId] — context-window token breakdown for a session.
 *
 * Shows how a session's stored conversation fills the model context window,
 * grouped by role (system / user / assistant / tool), with the share each takes
 * and the headroom remaining. Reuses the SAME token estimator + window table as
 * the headless auto-compactor (prompt-compressor.js) and the JSONL session store
 * (rebuildMessages) — no new data is collected, this is purely a reporting view.
 *
 * Complements `cc cost` ($ spend) and `cc session usage` (raw token counts):
 * this is the "how full is the window right now" view (Claude-Code `/context`).
 *
 *   cc context                       # most-recent headless session
 *   cc context <sessionId>
 *   cc context --model claude-sonnet-4-6   # size against a specific window
 *   cc context --json
 */

import chalk from "chalk";
import {
  createTaskHistoryPage,
  formatTaskHistory,
} from "../lib/task-history.js";
import { logger } from "../lib/logger.js";
import {
  requestUsage,
  requestPage,
  formatRequestPage,
} from "../lib/context-request-usage.js";

/**
 * Bucket message tokens by role. tool_calls carried on assistant messages are
 * counted separately so the breakdown reflects what actually fills the window.
 */
export function categorizeContext(messages, estimateTokens) {
  const buckets = { system: 0, user: 0, assistant: 0, tool: 0, toolCalls: 0 };
  const counts = { system: 0, user: 0, assistant: 0, tool: 0 };
  for (const m of messages) {
    if (!m) continue;
    const role =
      m.role === "system" || m.role === "user" || m.role === "tool"
        ? m.role
        : "assistant";
    const content =
      typeof m.content === "string"
        ? m.content
        : JSON.stringify(m.content || "");
    buckets[role] += estimateTokens(content);
    counts[role] += 1;
    if (Array.isArray(m.tool_calls) && m.tool_calls.length) {
      buckets.toolCalls += estimateTokens(JSON.stringify(m.tool_calls));
    }
  }
  const total =
    buckets.system +
    buckets.user +
    buckets.assistant +
    buckets.tool +
    buckets.toolCalls;
  return { buckets, counts, total };
}

function bar(frac, width = 24) {
  const f = Math.max(0, Math.min(1, frac || 0));
  const filled = Math.round(f * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

export function registerContextCommand(program) {
  program
    .command("context")
    .description(
      "Context-window token breakdown for a session (Claude-Code /context parity)",
    )
    .argument("[id]", "Session ID (omit for the most-recent headless session)")
    .option("--model <model>", "Size against this model's context window")
    .option("--provider <provider>", "Provider (for the window default)")
    .option(
      "--sources",
      "Also break tokens down by source (project-memory instruction files + message classes)",
    )
    .option(
      "--request-page <page>",
      "Show ten request records without transcript content",
    )
    .option(
      "--agent-center <page>",
      "Verified session, context, Hooks and tasks (read only)",
    )
    .option(
      "--task-page <page>",
      "Verified local task history (20 observations per page)",
    )
    .option("--json", "Output as JSON")
    .action(async (id, options) => {
      const { rebuildMessages, getLastSessionId, sessionExists, readEvents } =
        await import("../harness/jsonl-session-store.js");
      const { adaptiveThresholds, estimateTokens, getContextWindow } =
        await import("../harness/prompt-compressor.js");

      const sessionId = id || getLastSessionId();
      if (!sessionId) {
        logger.error(
          "No session found. Run a headless agent with `--session <id>` first, or pass a session id.",
        );
        process.exitCode = 1;
        return;
      }
      if (!sessionExists(sessionId)) {
        logger.error(
          `No headless transcript for session "${sessionId}" (headless sessions are JSONL-only).`,
        );
        process.exitCode = 1;
        return;
      }

      const center = options.agentCenter !== undefined;
      if (center || options.taskPage !== undefined) {
        const page = center ? options.agentCenter : options.taskPage;
        if (
          !/^[1-9]\d{0,5}$/.test(page) ||
          (center && options.taskPage !== undefined) ||
          options.requestPage !== undefined
        ) {
          logger.error("Choose one task page from 1 to 999999");
          process.exitCode = 1;
          return;
        }
        try {
          const { readVerifiedProjection } =
            await import("../harness/jsonl-session-store.js");
          if (center) {
            const { createAgentCenterPage, formatAgentCenter } =
              await import("../lib/agent-center.js");
            const centerReport = readVerifiedProjection(sessionId, () =>
              createAgentCenterPage(sessionId, Number(page)),
            );
            console.log(
              options.json
                ? JSON.stringify(centerReport)
                : formatAgentCenter(centerReport),
            );
            return;
          }
          const report = readVerifiedProjection(sessionId, () =>
            createTaskHistoryPage(Number(options.taskPage)),
          );
          console.log(
            options.json ? JSON.stringify(report) : formatTaskHistory(report),
          );
        } catch {
          logger.error(
            "Task history unavailable. Verify the session and open its original workspace.",
          );
          process.exitCode = 1;
        }
        return;
      }
      if (options.requestPage !== undefined) {
        if (!/^[1-9]\d{0,5}$/.test(options.requestPage)) {
          logger.error("Expected a page number from 1 to 999999");
          process.exitCode = 1;
          return;
        }
        const report = requestPage(
          readEvents(sessionId),
          Number(options.requestPage),
        );
        console.log(
          options.json ? JSON.stringify(report) : formatRequestPage(report),
        );
        return;
      }
      const messages = rebuildMessages(sessionId) || [];

      // Auto-detect the session's model/provider from its session_start header,
      // overridable by flags so you can size the same transcript against a
      // different window.
      let recordedModel = "";
      let recordedProvider = "";
      let recordedContextSources = null;
      let loadedInstructions = null;
      let usageReport = null;
      let recordedWindow = null;
      let sessionModel = null;
      let lastRequestModel = null;
      let lastRequestProvider = null;
      try {
        const sessionEvents = readEvents(sessionId) || [];
        if (options.sources) usageReport = requestUsage(sessionEvents);
        const start = sessionEvents.find((e) => e.type === "session_start");
        sessionModel = start?.data?.model || null;
        recordedModel = sessionModel || "";
        recordedProvider = start?.data?.provider || "";
        const lastUsage = [...sessionEvents]
          .reverse()
          .find(
            (event) =>
              event.type === "token_usage" &&
              !event.data?.attribution &&
              (!event.data?.source || event.data.source === "model"),
          );
        if (lastUsage) {
          lastRequestModel = lastUsage.data.model || null;
          lastRequestProvider = lastUsage.data.provider || null;
          recordedModel = lastRequestModel || recordedModel;
          recordedProvider = lastUsage.data.provider || recordedProvider;
          if (
            Number.isSafeInteger(lastUsage.data.contextWindow) &&
            lastUsage.data.contextWindow >= 1024 &&
            lastUsage.data.contextWindow <= 16777216
          ) {
            recordedWindow = lastUsage.data.contextWindow;
          }
        }
        const lastSources = [...sessionEvents]
          .reverse()
          .find((e) =>
            ["context_sources", "instruction_sources"].includes(e.type),
          );
        loadedInstructions =
          (lastSources?.type === "instruction_sources"
            ? lastSources.data
            : lastSources?.data?.instructions) ?? null;
        recordedContextSources =
          [...sessionEvents].reverse().find((e) => e.type === "context_sources")
            ?.data || null;
      } catch {
        // header optional — fall through to flags/defaults
      }
      const model = options.model || recordedModel || null;
      const provider = options.provider || recordedProvider || "ollama";
      const catalogWindow = getContextWindow(model, provider);
      const matchingWindow =
        (!options.model || options.model === recordedModel) &&
        (!options.provider || options.provider === recordedProvider)
          ? recordedWindow
          : null;
      const window = matchingWindow ?? catalogWindow;

      const windowSource = matchingWindow
        ? "recorded"
        : options.model || options.provider
          ? "override-estimate"
          : "catalog-estimate";
      const reservedOutputTokens = Math.max(
        1,
        Math.min(2048, Math.floor(window / 10)),
      );
      let canonicalReport = null;
      try {
        const { createCliContextMemoryRuntime } =
          await import("../lib/context-memory-kernel/index.js");
        const runtime = createCliContextMemoryRuntime({ sessionId });
        const snapshot = await runtime.sessionPort.readSnapshot(sessionId);
        const threshold = adaptiveThresholds(window).maxTokens;

        const safetyMarginTokens = Math.max(
          0,
          window - reservedOutputTokens - threshold,
        );
        const recoveryReserveTokens = Math.min(
          256,
          Math.max(1, Math.floor(threshold * 0.05)),
        );
        const plan = await runtime.kernel.planContext({
          modelWindowTokens: window,
          reservedOutputTokens,
          safetyMarginTokens,
          recoveryReserveTokens,
          items: snapshot.items,
          sink: provider,
          scopeAdmissions: [{ scope: "session", scopeId: sessionId }],
          policyVersion: "cli-context-policy-v1",
          modelProfile: model || "default",
          sessionHead: snapshot.head,
          memoryRevision: snapshot.memoryRevision,
        });
        canonicalReport = {
          stage: runtime.decision.stage,
          mode: runtime.decision.mode,
          shadow: runtime.decision.shadow,
          planDigest: plan.digest,
          policyVersion: plan.policyVersion,
          selectedItems: plan.selected.length,
          droppedItems: plan.dropped.length,
          selectedTokens: plan.selectedTokens,
          inputBudget: plan.inputBudget,
          selectableBudget: plan.selectableBudget,
          partitions: plan.partitions,
          minimumShortfalls: plan.minimumShortfalls,
          dropped: plan.dropped,
        };
      } catch (error) {
        canonicalReport = {
          status: "rejected",
          code: error?.code || "context_plan_failed",
          message: error?.message || String(error),
        };
      }

      const { buckets, counts, total } = categorizeContext(
        messages,
        estimateTokens,
      );
      const used = window > 0 ? total / window : 0;
      const remaining = Math.max(0, window - total);

      // --sources (opt-in): attribute the project-memory instruction files that
      // WOULD load for the current cwd (same instructionExcludes the agent
      // honors), folded in with the session's message-role buckets. The base
      // view is byte-for-byte unchanged when the flag is absent.
      let sourceReport = null;
      if (options.sources) {
        try {
          const { loadProjectInstructions } =
            await import("../lib/project-instructions.js");
          const {
            breakdownInstructionSources,
            breakdownMcpSchemas,
            breakdownSkillSources,
            breakdownSkillCache,
            buildContextOptimizations,
            rankContextSources,
          } = await import("../lib/context-breakdown.js");
          const cwd = process.cwd();
          let instructionExcludes;
          try {
            const { readStringArraySetting } =
              await import("../lib/settings-loader.cjs");
            instructionExcludes = readStringArraySetting(
              "instructionExcludes",
              {
                cwd,
              },
            );
          } catch {
            instructionExcludes = undefined; // fail-open — load everything
          }
          const loaded = loadProjectInstructions({ cwd, instructionExcludes });
          const instr = breakdownInstructionSources(
            loaded.files,
            estimateTokens,
            cwd,
          );
          const mcp = breakdownMcpSchemas(
            recordedContextSources?.mcp || [],
            estimateTokens,
          );
          const skills = breakdownSkillSources(
            recordedContextSources?.skills || [],
            estimateTokens,
          );
          const skillCache = breakdownSkillCache(
            recordedContextSources?.skillCache,
          );
          const ranked = rankContextSources({
            instructionTotal: instr.total,
            buckets,
            counts,
            extraSources: [
              ...mcp.sources.map((source) => ({
                ...source,
                kind: "mcp_schema",
              })),
              ...skills.sources.map((source) => ({
                ...source,
                kind: "skill",
              })),
            ],
          });
          sourceReport = {
            cwd,
            instructions: instr.sources,
            instructionTokens: instr.total,
            mcpSchemas: mcp.sources,
            mcpSchemaTokens: mcp.total,
            skills: skills.sources,
            skillTokens: skills.total,
            skillCache,
            optimizations: buildContextOptimizations({
              instructions: instr.sources,
              mcpSchemas: mcp.sources,
              skillCache,
            }),
            ranked: ranked.sources,
            combinedTotal: ranked.total,
          };
        } catch {
          // Best-effort — a source breakdown must never break the base view.
          sourceReport = null;
        }
      }

      if (options.json) {
        console.log(
          JSON.stringify(
            {
              sessionId,
              model: model || null,
              provider,
              contextWindow: window,
              ...(options.sources
                ? {
                    windowSource,
                    sessionModel,
                    lastRequestModel,
                    lastRequestProvider,
                    recordedWindow,
                    catalogWindow,
                    reservedOutputTokens,
                    recordedModel: recordedModel || null,
                    recordedProvider: recordedProvider || null,
                    usageScope: "per-request",
                  }
                : {}),
              totalTokens: total,
              usedFraction: Number(used.toFixed(4)),
              remainingTokens: remaining,
              messageCount: messages.length,
              breakdown: buckets,
              counts,
              overflows: total > window,
              contextMemoryKernel: canonicalReport,
              ...(usageReport ? { requestUsage: usageReport } : {}),
              ...(sourceReport
                ? {
                    instructionSource: "cwd-preview",
                    loadedInstructions,
                    sources: sourceReport.ranked,
                    instructions: sourceReport.instructions,
                    instructionTokens: sourceReport.instructionTokens,
                    mcpSchemas: sourceReport.mcpSchemas,
                    mcpSchemaTokens: sourceReport.mcpSchemaTokens,
                    skills: sourceReport.skills,
                    skillTokens: sourceReport.skillTokens,
                    skillCache: sourceReport.skillCache,
                    optimizations: sourceReport.optimizations,
                    combinedTotal: sourceReport.combinedTotal,
                    cwd: sourceReport.cwd,
                  }
                : {}),
            },
            null,
            2,
          ),
        );
        return;
      }

      logger.log(
        chalk.bold(`Context — session ${chalk.gray(sessionId.slice(0, 28))}`),
      );
      logger.log(
        chalk.gray(
          `  model ${model || "(default)"} · provider ${provider} · ` +
            `window ${window.toLocaleString()} tokens · ${messages.length} messages`,
        ),
      );
      logger.log("");

      const rows = [
        ["system", buckets.system, counts.system],
        ["user", buckets.user, counts.user],
        ["assistant", buckets.assistant, counts.assistant],
        ["tool results", buckets.tool, counts.tool],
        ["tool calls", buckets.toolCalls, null],
      ];
      for (const [label, tok, cnt] of rows) {
        if (!tok) continue;
        const frac = total ? tok / total : 0;
        logger.log(
          `  ${label.padEnd(13)} ${String(tok).padStart(7)}  ` +
            `${chalk.cyan(bar(frac))} ${String(Math.round(frac * 100)).padStart(3)}%` +
            `${cnt != null ? chalk.gray(`  (${cnt})`) : ""}`,
        );
      }

      logger.log("");
      const pct = (used * 100).toFixed(1);
      const color =
        used > 0.9 ? chalk.red : used > 0.7 ? chalk.yellow : chalk.green;
      logger.log(
        `  ${chalk.bold("total".padEnd(11))} ${String(total).padStart(7)}  ` +
          `${color(bar(used))} ${color(`${pct}% of window`)}`,
      );
      logger.log(
        chalk.gray(
          `  headroom      ${String(remaining).padStart(7)} tokens remaining`,
        ),
      );
      if (canonicalReport?.status === "rejected") {
        logger.log(
          chalk.red(
            `  canonical plan rejected: ${canonicalReport.code} - ${canonicalReport.message}`,
          ),
        );
      } else if (canonicalReport) {
        logger.log(
          chalk.gray(
            `  kernel ${canonicalReport.stage}/${canonicalReport.mode}: ` +
              `${canonicalReport.selectedItems} selected, ${canonicalReport.droppedItems} dropped, ` +
              `${canonicalReport.selectedTokens}/${canonicalReport.inputBudget} tokens`,
          ),
        );
      }
      if (total > window) {
        logger.log(
          chalk.red(
            "  ⚠ exceeds the model context window — compaction required",
          ),
        );
      }

      if (options.sources) {
        logger.log(
          chalk.gray(
            "  Session model " +
              (sessionModel || "unknown") +
              " · latest usage record " +
              (lastRequestModel || "unknown") +
              " / " +
              (lastRequestProvider || "unknown") +
              " · recorded window " +
              (recordedWindow ?? "?") +
              " · catalog " +
              catalogWindow +
              " · window " +
              windowSource +
              " · output reserve " +
              reservedOutputTokens +
              " tokens (plan) · per-request usage · ? = unknown",
          ),
        );
      }
      if (usageReport) {
        logger.log(
          `Requests: ${usageReport.requests.length} (${usageReport.unknown} unknown usage), ` +
            `${usageReport.retries.length} retries, ${usageReport.compactionsAfter.length} compactions. ` +
            "Use --sources --json for per-request counts.",
        );
      }
      if (sourceReport) {
        logger.log("");
        logger.log(
          chalk.bold("By source") +
            chalk.gray(
              `  (project memory for ${sourceReport.cwd}, current directory preview)`,
            ),
        );
        logger.log(
          loadedInstructions?.version === 1 &&
            ["lean", "full"].includes(loadedInstructions.mode) &&
            Array.isArray(loadedInstructions.files)
            ? "Recorded project instructions: " +
                loadedInstructions.mode +
                ", " +
                loadedInstructions.files.length +
                " files, " +
                Number(loadedInstructions.renderedBytes) +
                " rendered bytes."
            : "Recorded project instructions: unavailable.",
        );
        if (sourceReport.instructions.length) {
          for (const s of sourceReport.instructions) {
            logger.log(
              chalk.gray(`  · ${String(s.scope).padEnd(7)} `) +
                `${String(s.tokens).padStart(7)}  ${s.source}` +
                (s.truncated ? chalk.yellow("  (truncated)") : ""),
            );
          }
          logger.log(
            chalk.gray("    project-memory subtotal ") +
              `${String(sourceReport.instructionTokens).padStart(7)} tokens`,
          );
        } else {
          logger.log(
            chalk.gray("  (no project-memory instruction files for this cwd)"),
          );
        }
        logger.log("");
        for (const s of sourceReport.ranked) {
          logger.log(
            `  ${String(s.source).padEnd(30)} ${String(s.tokens).padStart(7)}  ` +
              `${chalk.cyan(bar(s.share))} ${String(Math.round(s.share * 100)).padStart(3)}%`,
          );
        }
        if (sourceReport.skillCache.descriptors.resident > 0) {
          const skillDescriptors = sourceReport.skillCache.descriptors;
          const skillBodies = sourceReport.skillCache.bodies;
          logger.log("");
          logger.log(
            chalk.gray(
              `  Skill cache: ${skillDescriptors.resident} descriptors ` +
                `(${skillDescriptors.estimatedTokens} estimated descriptor-token equivalents), ` +
                `${skillBodies.resident} bodies resident ` +
                `(${skillBodies.estimatedTokensResident} estimated body-token equivalents), ` +
                `${sourceReport.skillCache.savings.estimatedTokensAvoided} estimated tokens kept lazy`,
            ),
          );
          logger.log(
            chalk.gray(
              `  Descriptor prompt returns: ${skillDescriptors.contextLoads} / ` +
                `${skillDescriptors.contextTokens} estimated context tokens`,
            ),
          );
          logger.log(
            chalk.gray(
              `  On-demand reads: ${skillBodies.cacheMisses} disk / ` +
                `${skillBodies.cacheHits} cache; cache reuse avoided ` +
                `${skillBodies.estimatedTokensAvoidedByCache} body-token equivalents of disk reads`,
            ),
          );
          logger.log(
            chalk.gray(
              `  Prompt injections: ${skillBodies.contextLoads} loads / ` +
                `${skillBodies.contextTokens} estimated context tokens`,
            ),
          );
          const activeBodies = [...skillBodies.entries]
            .filter((entry) => entry.loads > 0 || entry.contextLoads > 0)
            .sort(
              (a, b) =>
                b.contextTokens - a.contextTokens ||
                b.loads - a.loads ||
                a.id.localeCompare(b.id),
            );
          for (const entry of activeBodies.slice(0, 8)) {
            logger.log(
              chalk.gray(
                `    ${entry.id} [${entry.source}]: ${entry.estimatedTokens} token body; ` +
                  `${entry.cacheMisses} disk / ${entry.cacheHits} cache reads; ` +
                  `${entry.contextLoads} prompt loads / ${entry.contextTokens} tokens`,
              ),
            );
          }
          if (activeBodies.length > 8) {
            logger.log(
              chalk.gray(
                `    ... ${activeBodies.length - 8} more active bodies`,
              ),
            );
          }
          const usedDescriptors = [...skillDescriptors.entries]
            .filter((entry) => entry.contextLoads > 0)
            .sort(
              (a, b) =>
                b.contextTokens - a.contextTokens || a.id.localeCompare(b.id),
            );
          for (const entry of usedDescriptors.slice(0, 8)) {
            logger.log(
              chalk.gray(
                `    descriptor ${entry.id} [${entry.source}]: ` +
                  `${entry.contextLoads} prompt returns / ${entry.contextTokens} tokens`,
              ),
            );
          }
          if (usedDescriptors.length > 8) {
            logger.log(
              chalk.gray(
                `    ... ${usedDescriptors.length - 8} more used descriptors`,
              ),
            );
          }
        }
        if (sourceReport.optimizations.length > 0) {
          logger.log("");
          logger.log(chalk.bold("Optimization hints"));
          for (const hint of sourceReport.optimizations) {
            logger.log(chalk.gray("  路 ") + hint.message);
          }
        }
        logger.log(
          chalk.gray(
            "  note: instructions reflect the current cwd (what a new run here",
          ),
        );
        logger.log(
          chalk.gray(
            "  would load); messages are this session's stored turns. Skill / MCP",
          ),
        );
        logger.log(
          chalk.gray(
            "  costs come from the newest persisted runtime source snapshot.",
          ),
        );
      }
    });
}
