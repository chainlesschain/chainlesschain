import { message as antMessage } from "ant-design-vue";
import {
  pairToolEvent,
  finishToolRows,
} from "../../../../packages/web-panel/src/shared/tool-event-pairing.mjs";
import { createLogger } from "@/utils/logger";
import { createAssistantWriter } from "./coding-agent-history.js";

/**
 * AIChatPage 的 coding-agent 事件处理 (FAMILY-... SFC 拆分第三步)。
 *
 * 把 agent 流式事件 → 助手消息/步骤 的处理逻辑从 AIChatPage.vue 抽出:
 * pending-message 维护、step 创建/收尾、助手消息持久化、handleCodingAgentEvent 主分发。
 *
 * **不含** harness 面板刷新 (refreshCodingAgentHarnessPanel) 与 session 确保
 * (ensureCodingAgentSession) —— 那两者分属 harness/session 概念, 留在页面 (后者还被
 * useAiChatWorktree 依赖)。本 composable 与它们零调用耦合。
 *
 * 依赖由页面 setup 注入 (均为页面拥有的可变 ref / store):
 *  - codingAgentStore, currentCodingAgentSessionId
 *  - messages: 聊天消息列表 ref (事件处理就地改它)
 *  - activeConversationId
 *  - agentMessageByRequestId: [sessionId, requestId] → 助手消息 的映射 ref
 *  - processedCodingAgentEventIds: 已处理事件 id 的 Set (去重)
 *  - isThinking: 思考态 ref
 */
export function useCodingAgentEvents({
  codingAgentStore,
  currentCodingAgentSessionId,
  messages,
  activeConversationId,
  agentMessageByRequestId,
  processedCodingAgentEventIds,
  isThinking,
  currentHighRiskToolNames,
}) {
  const agentLogger = createLogger("AIChatPageCodingAgent");
  const persist = createAssistantWriter(agentLogger);

  const findMessageById = (messageId) =>
    messages.value.find((message) => message.id === messageId);

  const requestKey = (requestId, sessionId) =>
    JSON.stringify([sessionId || currentCodingAgentSessionId.value, requestId]);
  const getPendingAgentMessage = (requestId, sessionId) => {
    if (!requestId) {
      return null;
    }
    const messageId =
      agentMessageByRequestId.value[requestKey(requestId, sessionId)];
    return messageId ? findMessageById(messageId) : null;
  };

  const ensurePendingAgentMessage = (requestId, sessionId) => {
    const existingMessage = getPendingAgentMessage(requestId, sessionId);
    if (existingMessage) {
      return existingMessage;
    }
    // A replay after assistant.final no longer has a pending mapping. Reuse
    // the original message so the same call ID still settles only once.
    const previous =
      requestId &&
      messages.value.findLast(
        (message) =>
          message.role === "assistant" &&
          message.requestId === requestId &&
          message.sessionId === sessionId,
      );
    if (previous) {
      return previous;
    }

    const assistantMessage = {
      id: `msg-${Date.now()}-agent-${Math.random().toString(36).slice(2, 8)}`,
      role: "assistant",
      content: "",
      timestamp: Date.now(),
      steps: [],
      preview: null,
      savedToMemory: false,
      sessionId,
      requestId,
      persisted: false,
    };

    messages.value.push(assistantMessage);
    if (requestId) {
      agentMessageByRequestId.value = {
        ...agentMessageByRequestId.value,
        [requestKey(requestId, sessionId)]: assistantMessage.id,
      };
    }
    // Return the reactive row used by subsequent IPC events, including while
    // the first persistence call is awaiting its reply.
    return messages.value.at(-1);
  };

  const clearPendingAgentMessage = (requestId, sessionId) => {
    if (
      !requestId ||
      !agentMessageByRequestId.value[requestKey(requestId, sessionId)]
    ) {
      return;
    }

    const nextMapping = { ...agentMessageByRequestId.value };
    delete nextMapping[requestKey(requestId, sessionId)];
    agentMessageByRequestId.value = nextMapping;
  };

  const applyToolEvent = (event) => {
    const assistantMessage = ensurePendingAgentMessage(
      event.requestId,
      event.sessionId,
    );
    const paired = pairToolEvent(
      assistantMessage.steps,
      event,
      event.requestId,
      {
        settleOnly: assistantMessage.finalized,
      },
    );
    if (!paired) {
      return;
    }
    const { row, fields, input } = paired;
    const step = row || {
      id: event.eventId || event.id,
      name: event.payload.display || fields.tool,
      title: event.payload.display || fields.tool,
      description: event.payload.display || "",
      params: input ?? {},
      result: null,
      error: null,
      startedAt: fields.resultReceived ? null : event.timestamp,
      logs: [],
    };
    Object.assign(step, fields);
    if (input !== undefined) {
      step.params = input ?? {};
      step.startedAt = event.timestamp;
    }
    if (fields.resultReceived) {
      step.finishedAt = event.timestamp;
    }
    if (step.startedAt && step.finishedAt) {
      step.duration =
        new Date(step.finishedAt).getTime() -
        new Date(step.startedAt).getTime();
      if (!Number.isFinite(step.duration) || step.duration < 0) {
        delete step.duration;
      }
    }
    const failed = step.status === "failed";
    step.logs.push({
      timestamp: event.timestamp,
      level: failed
        ? "error"
        : step.status === "completed"
          ? "success"
          : "info",
      message: failed
        ? `Tool failed: ${step.error}`
        : `${step.tool}: ${step.status}`,
    });
    if (!row) {
      assistantMessage.steps.push(step);
    }
    if (assistantMessage.finalized) {
      return persist(assistantMessage, activeConversationId.value);
    }
    if (
      event.type === "tool-blocked" ||
      (event.type === "tool.call.failed" && event.payload.reason)
    ) {
      if (!assistantMessage.content) {
        assistantMessage.content = `Blocked ${step.tool}. Review the plan and approve it before continuing.`;
      }
      antMessage.warning(event.payload.reason || `${step.tool} was blocked`);
    }
  };

  const persistAssistantMessage = async (assistantMessage) => {
    if (assistantMessage.finalized) {
      return;
    }
    assistantMessage.finalized = true;
    await persist(assistantMessage, activeConversationId.value);
  };

  const progress = new Map();
  const handleCodingAgentEvent = async (event) => {
    const eventId = event?.eventId || event?.id;
    if (
      !eventId ||
      (event.sessionId && event.sessionId !== currentCodingAgentSessionId.value)
    ) {
      return;
    }
    const key = JSON.stringify([
      event.sessionId || currentCodingAgentSessionId.value,
      event.requestId,
      eventId,
    ]);
    if (processedCodingAgentEventIds.has(key)) {
      return;
    }
    processedCodingAgentEventIds.add(key);

    switch (event.type) {
      case "request.accepted":
      case "request.rejected": {
        if (
          event.meta?.agentStreamType !== "result" ||
          !event.payload?.receiptStatus
        ) {
          break;
        }
        const duplicate = event.payload.receiptStatus === "not-reexecuted";
        if (duplicate) {
          antMessage.info("输入已接收，本次未再次执行。请核对原会话结果。");
        } else {
          antMessage.warning(
            event.payload.receiptStatus === "unknown"
              ? "输入接收状态未知，请先核对原会话再重试。"
              : "输入已拒绝，请核对会话和消息标识。",
          );
        }
        clearPendingAgentMessage(event.requestId, event.sessionId);
        if (!Object.keys(agentMessageByRequestId.value).length) {
          isThinking.value = false;
        }
        break;
      }
      case "tool.call.progress": {
        if (event.meta?.agentStreamType !== "mcp_tool_progress") {
          break;
        }
        const { call, percent, done, sequence } = event.payload;
        const id = JSON.stringify([event.sessionId, event.meta.traceId, call]);
        const last = progress.get(id);
        if (last && (last.done || last.sequence >= sequence)) {
          break;
        }
        progress.set(id, { sequence, done });
        if (progress.size > 256) {
          progress.delete(progress.keys().next().value);
        }
        if (done) {
          antMessage.destroy(id);
        } else {
          antMessage.loading({
            key: id,
            content: "MCP #" + call + " · " + percent + "%",
            duration: 8,
          });
        }
        break;
      }
      case "runtime.server.stopped":
      case "server-stopped": {
        // Retain pending mappings. A reconnect can still report the original
        // invocation's real result and must not start another invocation.
        for (const id of Object.values(agentMessageByRequestId.value)) {
          const message = findMessageById(id);
          if (message?.sessionId === currentCodingAgentSessionId.value) {
            finishToolRows(message.steps, true);
            isThinking.value = false;
          }
        }
        break;
      }
      case "tool.call.started":
      case "tool-executing":
      case "tool.call.completed":
      case "tool-result":
      case "tool.call.failed":
      case "tool-blocked":
      case "tool-error":
      case "tool.call.skipped":
      case "tool-skipped":
        return applyToolEvent(event);
      case "plan.approval_required":
      case "plan-ready": {
        const assistantMessage = ensurePendingAgentMessage(
          event.requestId,
          event.sessionId,
        );
        assistantMessage.content = event.payload.summary
          ? `${event.payload.summary}\n\n请审批后继续执行。`
          : "计划已生成，等待审批。";
        assistantMessage.timestamp = Date.now();
        isThinking.value = false;
        break;
      }
      case "approval.requested":
      case "approval-requested": {
        antMessage.info(
          "Plan ready. Approve it before write or shell steps can run.",
        );
        break;
      }
      case "approval.high-risk.requested":
      case "high-risk-confirmation-required": {
        const tools = event.payload.tools || [];
        antMessage.warning(
          tools.length > 0
            ? `High-risk confirmation required for: ${tools.join(", ")}`
            : "High-risk confirmation required before execution can continue.",
        );
        break;
      }
      case "approval.high-risk.granted":
      case "high-risk-confirmed": {
        antMessage.success("High-risk execution confirmed.");
        break;
      }
      case "session.interrupted":
      case "session-interrupted": {
        const requestId = event.payload.interruptedRequestId || event.requestId;
        const assistantMessage = getPendingAgentMessage(
          requestId,
          event.sessionId,
        );
        if (!assistantMessage) {
          break;
        }
        finishToolRows(assistantMessage.steps, true);
        isThinking.value = false;
        await persistAssistantMessage(assistantMessage);
        clearPendingAgentMessage(requestId, event.sessionId);
        break;
      }
      case "assistant.final":
      case "response-complete": {
        const assistantMessage = ensurePendingAgentMessage(
          event.requestId,
          event.sessionId,
        );
        if (assistantMessage.finalized) {
          return;
        }
        assistantMessage.content =
          event.payload.content || assistantMessage.content || "已完成";
        assistantMessage.timestamp = Date.now();
        finishToolRows(assistantMessage.steps);
        isThinking.value = false;
        await persistAssistantMessage(assistantMessage);
        clearPendingAgentMessage(event.requestId, event.sessionId);
        break;
      }
      case "command-response": {
        const result = event.payload.result || {};
        if (!result.error && event.payload.command === "/plan approve") {
          if (
            currentHighRiskToolNames.value.length > 0 ||
            codingAgentStore.requiresHighRiskConfirmation
          ) {
            isThinking.value = false;
            antMessage.success(
              "Plan approved. Waiting for high-risk confirmation.",
            );
          } else {
            isThinking.value = true;
            antMessage.success("Plan approved. Continuing execution.");
          }
          break;
        }

        if (!result.error && event.payload.command === "/plan reject") {
          isThinking.value = false;
          antMessage.info("Plan rejected.");
          break;
        }

        if (!result.error && result.state === "analyzing") {
          isThinking.value = false;
          antMessage.info(result.message || "Plan mode enabled.");
          break;
        }

        if (result.error) {
          isThinking.value = false;
          antMessage.error(result.error);
        } else if (event.payload.command === "/plan approve") {
          isThinking.value = true;
          antMessage.success("计划已批准，继续执行中");
        } else if (event.payload.command === "/plan reject") {
          isThinking.value = false;
          antMessage.info("计划已拒绝");
        } else if (result.state === "analyzing") {
          isThinking.value = false;
          antMessage.info(result.message || "已进入计划模式");
        }
        break;
      }
      case "approval.granted":
      case "approval.denied": {
        if (event.meta?.agentStreamType === "approval_resolved") {
          if (event.type === "approval.granted") {
            antMessage.success("CLI 已确认授权。");
          } else {
            antMessage.info(
              event.payload?.via === "timeout"
                ? "审批超时，CLI 已拒绝。"
                : "CLI 已拒绝授权。",
            );
          }
        }
        break;
      }
      case "approval-granted": {
        if (event.payload.approvalType === "high-risk") {
          antMessage.success("High-risk actions confirmed.");
        } else {
          antMessage.success("Plan approval recorded.");
        }
        break;
      }
      case "approval-denied": {
        // Phase J+: ApprovalGate auto-denies emit the same event type but with
        // payload.source === "approval-gate" (plus a richer policy/via/risk
        // shape). Those flow through the dedicated `currentApprovalDenied`
        // alert + watcher → don't double-toast here, and don't clear the
        // thinking spinner (the agent loop continues against ApprovalGate
        // denies until the user changes policy or aborts).
        if (event.payload?.source === "approval-gate") {
          break;
        }
        isThinking.value = false;
        if (event.payload.approvalType === "high-risk") {
          antMessage.info("High-risk actions were not confirmed.");
        } else {
          antMessage.info("Plan approval was denied.");
        }
        break;
      }
      case "error": {
        const assistantMessage = ensurePendingAgentMessage(
          event.requestId,
          event.sessionId,
        );
        if (assistantMessage.finalized) {
          return;
        }
        assistantMessage.content = event.payload.message
          ? `抱歉，Agent 执行失败：${event.payload.message}`
          : "抱歉，Agent 执行失败。";
        assistantMessage.timestamp = Date.now();
        finishToolRows(assistantMessage.steps, true);
        isThinking.value = false;
        await persistAssistantMessage(assistantMessage);
        clearPendingAgentMessage(event.requestId, event.sessionId);
        antMessage.error(event.payload.message || "Coding agent error");
        break;
      }
      default:
        break;
    }
  };

  return {
    handleCodingAgentEvent,
    ensurePendingAgentMessage,
  };
}
