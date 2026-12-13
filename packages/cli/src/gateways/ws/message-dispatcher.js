import {
  SESSION_CORE_HANDLERS,
  SESSION_CORE_STREAMING_HANDLERS,
} from "./session-core-protocol.js";
import { VIDEO_HANDLERS, VIDEO_STREAMING_HANDLERS } from "./video-protocol.js";
import {
  PERSONAL_DATA_HUB_HANDLERS,
  PERSONAL_DATA_HUB_STREAMING_HANDLERS,
} from "./personal-data-hub-protocol.js";
import {
  handleRemoteSessionAudit,
  handleRemoteSessionCreate,
  handleRemoteSessionClose,
  handleRemoteSessionDevices,
  handleRemoteSessionJoin,
  handleRemoteSessionJoinChallenge,
  handleRemoteSessionLeaseAck,
  handleRemoteSessionLeaseCancel,
  handleRemoteSessionLeaseConsume,
  handleRemoteSessionMembershipSnapshot,
  handleRemoteSessionPairingToken,
  handleRemoteSessionPolicy,
  handleRemoteSessionPublish,
  handleRemoteSessionPushRegister,
  handleRemoteSessionResume,
  handleRemoteSessionResumeChallenge,
  handleRemoteSessionReenable,
  handleRemoteSessionReenableChallenge,
  handleRemoteSessionRevoke,
  handleRemoteSessionTerminal,
} from "./remote-session-protocol.js";
import { RemoteCommandLedger } from "../../harness/remote-command-ledger.js";
import { cancelLlmChat } from "./llm-chat-protocol.js";

/**
 * Reconnect-safe command execution. When a message carries a stable
 * `commandId`, route it through the server's RemoteCommandLedger so the side
 * effect runs AT MOST ONCE: a client that re-sends the same command after a
 * dropped ACK / reconnect gets a `replayed` ack instead of a second execution
 * (Phase 5 acceptance "断网恢复后不会重复执行工具调用"). Messages WITHOUT a
 * commandId are unchanged — they call `_executeCommand` directly, so existing
 * clients behave exactly as before. A revoked device / stale-seq command is
 * rejected without executing.
 */
async function executeWithIdempotency(server, id, ws, message, stream) {
  const commandId = message.commandId;
  if (!commandId) {
    return server._executeCommand(id, ws, message.command, stream);
  }
  // Create the ledger SYNCHRONOUSLY (no await between the check and the assign)
  // so two concurrent re-deliveries of the same commandId share ONE ledger and
  // coalesce; a lazy `await import()` here would let each build its own ledger
  // and both would execute — the exact double-exec this guards against.
  if (!server._commandLedger) {
    server._commandLedger = new RemoteCommandLedger();
  }
  const outcome = await server._commandLedger.apply(
    { commandId, deviceId: message.deviceId ?? null, seq: message.seq },
    () => server._executeCommand(id, ws, message.command, stream),
  );
  if (outcome.status === "replayed") {
    server._send(ws, {
      id,
      type: "replayed",
      commandId,
      applyIndex: outcome.applyIndex,
    });
  } else if (outcome.status === "rejected") {
    server._send(ws, {
      id,
      type: "error",
      code: "COMMAND_REJECTED",
      commandId,
      message: outcome.reason,
    });
  }
  return outcome;
}

/**
 * Persist a schema-declared secret received over the authenticated WS
 * connection without ever placing it in a CLI command string or process argv.
 *
 * `server._setSecretConfigValue` is an injection seam for focused protocol
 * tests. Production servers lazily load the same config manager used by
 * `cc config set-secret`, so desktop web-shell and standalone `cc ui` share
 * one storage implementation.
 */
export async function handleConfigSetSecret(server, id, ws, message) {
  const key = message?.key;
  const value = message?.value;

  if (typeof key !== "string" || !key) {
    server._send(ws, {
      id,
      type: "error",
      code: "CONFIG_SECRET_INVALID_KEY",
      message: "A schema-declared secret key is required",
    });
    return;
  }
  if (typeof value !== "string" || value.length === 0) {
    server._send(ws, {
      id,
      type: "error",
      code: "CONFIG_SECRET_EMPTY",
      message: "Secret input was empty; configuration was not changed",
    });
    return;
  }

  try {
    const setSecretConfigValue =
      server._setSecretConfigValue ||
      (await import("../../lib/config-manager.js")).setSecretConfigValue;
    const result = setSecretConfigValue(key, value, { storage: "auto" });
    server._send(ws, {
      id,
      type: "config-set-secret-result",
      success: true,
      key,
      storage: result.storage,
      backend: result.backend ?? null,
    });
  } catch (error) {
    server._send(ws, {
      id,
      type: "error",
      code: error?.code || "CONFIG_SECRET_WRITE_FAILED",
      message: error?.message || "Could not save configuration secret",
    });
  }
}

export async function handleLlmConnection(server, id, ws, message) {
  const reading = message.type === "llm-config-get";
  try {
    const configApi = await import("../../lib/llm-connection-config.js");
    const result = reading
      ? await (server._readLlmConnection || configApi.readLlmConnection)()
      : await (server._saveLlmConnection || configApi.saveLlmConnection)(
          message.connection,
        );
    // Select fields explicitly: injected storage backends cannot echo secrets.
    const config = {};
    for (const key of [
      "provider",
      "model",
      "baseUrl",
      "visionModel",
      "hasKey",
      "temperature",
      "maxTokens",
    ])
      if (Object.hasOwn(result, key)) config[key] = result[key];
    config.savedConnections = (result.savedConnections || []).map((row) => ({
      provider: row.provider,
      model: row.model,
      baseUrl: row.baseUrl,
      visionModel: row.visionModel,
      hasKey: row.hasKey === true,
      channel: row.channel === "lk" ? "lk" : null,
    }));
    server._send(ws, { id, type: "llm-config-result", success: true, config });
  } catch {
    server._send(ws, {
      id,
      type: "error",
      code: reading ? "LLM_CONFIG_READ_FAILED" : "LLM_CONFIG_SAVE_FAILED",
      message: reading
        ? "Could not read LLM configuration"
        : "Could not save LLM connection; check protocol, endpoint, model and channel key",
    });
  }
}

export async function handleLlmAccount(server, id, ws, message) {
  try {
    const { queryLkAccount } = await import("../../lib/lk-account.js");
    const options = {};
    for (const key of ["days", "scope", "model", "limit", "offset"])
      if (message[key] !== undefined) options[key] = message[key];
    const account = await queryLkAccount(options);
    server._send(ws, {
      id,
      type: "llm-account-result",
      success: true,
      account,
    });
  } catch {
    server._send(ws, {
      id,
      type: "error",
      code: "LLM_ACCOUNT_FAILED",
      message: "请先保存 LK 连接及 Key，并检查查询参数",
    });
  }
}

export function createWsMessageDispatcher(server) {
  return {
    async dispatch(clientId, ws, message) {
      const { id, type } = message;

      if (!id) {
        server._send(ws, {
          type: "error",
          code: "MISSING_ID",
          message: 'Message must include an "id" field',
        });
        return;
      }

      const client = server.clients.get(clientId);
      // client may be undefined if it was removed mid-dispatch (heartbeat sweep
      // / disconnect); treat a missing client as unauthenticated rather than
      // throwing a TypeError (every sibling call site null-checks the client).
      if (server.token && !client?.authenticated && type !== "auth") {
        server._send(ws, {
          id,
          type: "error",
          code: "AUTH_REQUIRED",
          message: "Authentication required. Send an auth message first.",
        });
        return;
      }

      const routes = {
        auth: () => server._handleAuth(clientId, ws, message),
        ping: () =>
          server._send(ws, { id, type: "pong", serverTime: Date.now() }),
        execute: () => executeWithIdempotency(server, id, ws, message, false),
        stream: () => executeWithIdempotency(server, id, ws, message, true),
        cancel: () => server._cancelRequest(id, ws),
        "session-create": () => server._handleSessionCreate(id, ws, message),
        "session-resume": () => server._handleSessionResume(id, ws, message),
        "session-message": () => server._handleSessionMessage(id, ws, message),
        "session-policy-update": () =>
          server._handleSessionPolicyUpdate(id, ws, message),
        "session-list": () => server._handleSessionList(id, ws),
        "session-close": () => server._handleSessionClose(id, ws, message),
        "session-interrupt": () =>
          server._handleSessionInterrupt(id, ws, message),
        "permission-rules-get": () => server._handlePermissionRulesGet(id, ws),
        "permission-rules-set": () =>
          server._handlePermissionRulesSet(id, ws, message),
        "config-set-secret": () =>
          handleConfigSetSecret(server, id, ws, message),
        "llm-config-get": () => handleLlmConnection(server, id, ws, message),
        "llm-configure": () => handleLlmConnection(server, id, ws, message),
        "llm-account": () => handleLlmAccount(server, id, ws, message),
        "llm-lk-models": async () => {
          const { refreshLkCatalog } = await import("../../lib/lk-catalog.js");
          const catalog = await refreshLkCatalog();
          server._send(ws, { id, type: "llm-lk-models-result", ...catalog });
        },
        "slash-command": () => server._handleSlashCommand(id, ws, message),
        "session-answer": () => server._handleSessionAnswer(id, ws, message),
        "approval-grants-list": () =>
          server._handleApprovalGrantsList(id, ws, message),
        "approval-grant-revoke": () =>
          server._handleApprovalGrantRevoke(id, ws, message),
        "remote-session-create": () =>
          handleRemoteSessionCreate(server, clientId, ws, message),
        "remote-session-close": () =>
          handleRemoteSessionClose(server, clientId, ws, message),
        "remote-session-pairing-token": () =>
          handleRemoteSessionPairingToken(server, clientId, ws, message),
        "remote-session-join": () =>
          handleRemoteSessionJoin(server, clientId, ws, message),
        "remote-session-join-challenge": () =>
          handleRemoteSessionJoinChallenge(server, clientId, ws, message),
        "remote-session-resume-challenge": () =>
          handleRemoteSessionResumeChallenge(server, clientId, ws, message),
        "remote-session-resume": () =>
          handleRemoteSessionResume(server, clientId, ws, message),
        "remote-session-reenable-challenge": () =>
          handleRemoteSessionReenableChallenge(server, clientId, ws, message),
        "remote-session-reenable": () =>
          handleRemoteSessionReenable(server, clientId, ws, message),
        "remote-session-lease-ack": () =>
          handleRemoteSessionLeaseAck(server, clientId, ws, message),
        "remote-session-lease-consume": () =>
          handleRemoteSessionLeaseConsume(server, clientId, ws, message),
        "remote-session-lease-cancel": () =>
          handleRemoteSessionLeaseCancel(server, clientId, ws, message),
        "remote-session-membership-snapshot": () =>
          handleRemoteSessionMembershipSnapshot(server, clientId, ws, message),
        "remote-session-terminal": () =>
          handleRemoteSessionTerminal(server, clientId, ws, message),
        "remote-session-devices": () =>
          handleRemoteSessionDevices(server, clientId, ws, message),
        "remote-session-audit": () =>
          handleRemoteSessionAudit(server, clientId, ws, message),
        "remote-session-policy": () =>
          handleRemoteSessionPolicy(server, clientId, ws, message),
        "remote-session-push-register": () =>
          handleRemoteSessionPushRegister(server, clientId, ws, message),
        "remote-session-revoke": () =>
          handleRemoteSessionRevoke(server, clientId, ws, message),
        "remote-session-publish": () =>
          handleRemoteSessionPublish(server, clientId, ws, message),
        "host-tool-result": () => server._handleHostToolResult(id, ws, message),
        orchestrate: () => server._handleOrchestrate(id, ws, message),
        "cowork-task": () => server._handleCoworkTask(id, ws, message),
        "cowork-cancel": () => server._handleCoworkCancel(id, ws, message),
        "cowork-templates": () => server._handleCoworkTemplates(id, ws),
        "cowork-history": () => server._handleCoworkHistory(id, ws, message),
        "workflow-list": () => server._handleWorkflowList(id, ws),
        "workflow-get": () => server._handleWorkflowGet(id, ws, message),
        "workflow-save": () => server._handleWorkflowSave(id, ws, message),
        "workflow-remove": () => server._handleWorkflowRemove(id, ws, message),
        "workflow-run": () => server._handleWorkflowRun(id, ws, message),
        "tasks-list": () => server._handleTasksList(id, ws),
        "task-status-list": () =>
          server._handleTaskStatusList(id, ws, message.afterSession),
        "task-session-read": () =>
          server._handleTaskSessionRead(
            id,
            ws,
            message.sessionId,
            message.cursor,
          ),
        "tasks-stop": () => server._handleTasksStop(id, ws, message),
        "tasks-detail": () => server._handleTaskDetail(id, ws, message),
        "tasks-history": () => server._handleTaskHistory(id, ws, message),
        "worktree-diff": () => server._handleWorktreeDiff(id, ws, message),
        "worktree-merge": () => server._handleWorktreeMerge(id, ws, message),
        "worktree-merge-preview": () =>
          server._handleWorktreeMergePreview(id, ws, message),
        "worktree-automation-apply": () =>
          server._handleWorktreeAutomationApply(id, ws, message),
        "worktree-list": () => server._handleWorktreeList(id, ws),
        "compression-stats": () =>
          server._handleCompressionStats(id, ws, message),
        "sub-agent-list": () => server._handleSubAgentList(id, ws, message),
        "sub-agent-get": () => server._handleSubAgentGet(id, ws, message),
        "review-enter": () => server._handleReviewEnter(id, ws, message),
        "review-submit": () => server._handleReviewSubmit(id, ws, message),
        "review-resolve": () => server._handleReviewResolve(id, ws, message),
        "review-status": () => server._handleReviewStatus(id, ws, message),
        "patch-propose": () => server._handlePatchPropose(id, ws, message),
        "patch-apply": () => server._handlePatchApply(id, ws, message),
        "patch-reject": () => server._handlePatchReject(id, ws, message),
        "patch-summary": () => server._handlePatchSummary(id, ws, message),
        "task-graph-create": () =>
          server._handleTaskGraphCreate(id, ws, message),
        "task-graph-add-node": () =>
          server._handleTaskGraphAddNode(id, ws, message),
        "task-graph-update-node": () =>
          server._handleTaskGraphUpdateNode(id, ws, message),
        "task-graph-advance": () =>
          server._handleTaskGraphAdvance(id, ws, message),
        "task-graph-state": () => server._handleTaskGraphState(id, ws, message),
        "bg-list": () => server._handleBgList(id, ws, message),
        "bg-view": () => server._handleBgView(id, ws, message),
        "bg-attach": () => server._handleBgAttach(clientId, id, ws, message),
        "bg-prompt": () => server._handleBgPrompt(clientId, id, ws, message),
        "bg-answer": () => server._handleBgAnswer(clientId, id, ws, message),
        "bg-stop-turn": () =>
          server._handleBgStopTurn(clientId, id, ws, message),
        "bg-detach": () => server._handleBgDetach(clientId, id, ws, message),
        "bg-stop": () => server._handleBgStop(clientId, id, ws, message),
        "bg-rename": () => server._handleBgRename(id, ws, message),
        "bg-resume": () => server._handleBgResume(id, ws, message),
        "artifact-list": () => server._handleArtifactList(id, ws, message),
        "artifact-show": () => server._handleArtifactShow(id, ws, message),
        "artifact-content": () =>
          server._handleArtifactContent(id, ws, message),
        "artifact-remove": () => server._handleArtifactRemove(id, ws, message),
        "artifact-clean": () => server._handleArtifactClean(id, ws, message),
        "chat.intent.understand": () =>
          server._handleChatIntentUnderstand(id, ws, message),
        "chat.intent.understand-stream": () =>
          server._handleChatIntentUnderstandStream(id, ws, message),
        "chat.intent.classify-followup": () =>
          server._handleChatIntentClassifyFollowup(id, ws, message),
        "llm.chat": () => server._handleLlmChat(id, ws, message),
        "llm.chat.cancel": () => cancelLlmChat(ws, id),
      };

      // Static core routes take precedence and are dispatched directly. The
      // feature handler maps below are consulted ONLY when no static route
      // matches — so a feature topic can never shadow a core protocol route
      // (auth/cancel/ping/execute), and we no longer allocate a closure for all
      // ~79 feature keys on every message (the old per-message Object.keys loops
      // built the entire route table each dispatch). Only the matched handler
      // runs.
      const staticHandler = routes[type];
      if (staticHandler) {
        return staticHandler();
      }

      // Phase I — Hosted Session API streaming routes (stream.run). Each
      // intermediate event goes out as { id, type:"stream.event", event } and
      // the final response is sent by the normal ok/err wrapper.
      if (SESSION_CORE_STREAMING_HANDLERS[type]) {
        const controller = new AbortController();
        const client = server.clients.get(clientId);
        if (client) {
          client._streamAborts = client._streamAborts || new Map();
          client._streamAborts.set(id, controller);
        }
        const sender = (payload) => server._send(ws, { id, ...payload });
        const context = { server, ws, clientId };
        try {
          const result = await SESSION_CORE_STREAMING_HANDLERS[type](
            message,
            sender,
            controller.signal,
            context,
          );
          server._send(ws, { id, type: `${type}.end`, ...result });
        } catch (err) {
          server._send(ws, {
            id,
            type: "error",
            code: "STREAM_RUN_ERROR",
            message: err?.message || String(err),
          });
        } finally {
          if (client?._streamAborts) client._streamAborts.delete(id);
        }
        return;
      }

      // Video Editing streaming routes
      if (VIDEO_STREAMING_HANDLERS[type]) {
        const controller = new AbortController();
        const client = server.clients.get(clientId);
        if (client) {
          client._streamAborts = client._streamAborts || new Map();
          client._streamAborts.set(id, controller);
        }
        const sender = (payload) => server._send(ws, { id, ...payload });
        try {
          const result = await VIDEO_STREAMING_HANDLERS[type](
            message,
            sender,
            controller.signal,
          );
          server._send(ws, { id, type: `${type}.end`, ...result });
        } catch (err) {
          server._send(ws, {
            id,
            type: "error",
            code: "VIDEO_STREAM_ERROR",
            message: err?.message || String(err),
          });
        } finally {
          if (client?._streamAborts) client._streamAborts.delete(id);
        }
        return;
      }

      // Video Editing request/response routes
      if (VIDEO_HANDLERS[type]) {
        try {
          const result = await VIDEO_HANDLERS[type](message);
          server._send(ws, { id, type: `${type}.response`, ...result });
        } catch (err) {
          server._send(ws, {
            id,
            type: "error",
            code: "VIDEO_ERROR",
            message: err?.message || String(err),
          });
        }
        return;
      }

      // Personal Data Hub topics — same 10 surfaces as the Electron IPC
      // (see desktop-app-vue/src/main/ipc/personal-data-hub-ipc.js). Each
      // handler returns { result } or { error }; we wrap with the standard
      // response envelope so renderer code is shell-agnostic.
      if (PERSONAL_DATA_HUB_HANDLERS[type]) {
        try {
          const out = await PERSONAL_DATA_HUB_HANDLERS[type](message, {
            server,
          });
          if (out && out.error) {
            server._send(ws, {
              id,
              type: "error",
              code: "PERSONAL_DATA_HUB_ERROR",
              message: out.error,
            });
          } else {
            server._send(ws, {
              id,
              type: `${type}.response`,
              result: out && out.result !== undefined ? out.result : out,
            });
          }
        } catch (err) {
          server._send(ws, {
            id,
            type: "error",
            code: "PERSONAL_DATA_HUB_ERROR",
            message: err?.message || String(err),
          });
        }
        return;
      }

      // Phase 5.7 — streaming sync routes. Adapter progress events are pushed
      // as `<topic>.event` messages tagged with the request id; the final
      // report comes as `<topic>.end`.
      if (PERSONAL_DATA_HUB_STREAMING_HANDLERS[type]) {
        const sender = (payload) => server._send(ws, { id, ...payload });
        try {
          const out = await PERSONAL_DATA_HUB_STREAMING_HANDLERS[type](
            message,
            sender,
          );
          server._send(ws, {
            id,
            type: `${type}.end`,
            ...(out && out.result !== undefined
              ? { result: out.result }
              : out || {}),
          });
        } catch (err) {
          server._send(ws, {
            id,
            type: "error",
            code: "PERSONAL_DATA_HUB_STREAM_ERROR",
            message: err?.message || String(err),
          });
        }
        return;
      }

      // Phase I — Hosted Session API (session-core, memory, beta, usage)
      if (SESSION_CORE_HANDLERS[type]) {
        try {
          const result = await SESSION_CORE_HANDLERS[type](message);
          server._send(ws, { id, type: `${type}.response`, ...result });
        } catch (err) {
          server._send(ws, {
            id,
            type: "error",
            code: "SESSION_CORE_ERROR",
            message: err?.message || String(err),
          });
        }
        return;
      }

      server._send(ws, {
        id,
        type: "error",
        code: "UNKNOWN_TYPE",
        message: `Unknown message type: ${type}`,
      });
      return;
    },
  };
}
