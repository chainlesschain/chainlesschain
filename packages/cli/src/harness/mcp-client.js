/**
 * Lightweight MCP (Model Context Protocol) client.
 * Implements JSON-RPC 2.0 over stdio transport plus a minimal HTTP transport
 * (Streamable HTTP / SSE — one-shot request/response) without the official SDK.
 *
 * Canonical location (moved from src/lib/mcp-client.js as part of the
 * CLI Runtime Convergence roadmap, Phase 3). src/lib/mcp-client.js is now a
 * thin re-export shim for backwards compatibility.
 */

import { executionBroker } from "../lib/process-execution-broker/index.js";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac, randomUUID } from "node:crypto";
import { EventEmitter } from "events";
import { pathToFileURL } from "url";
import { isProxy } from "node:util/types";
import WebSocket from "ws";
import { safeJsonParse } from "../lib/safe-json.js";
import {
  enforceMcpStdioCapsuleHostSandboxPolicy,
  MCP_SANDBOX_POLICY_INVALID_CODE,
  normalizeMcpSandboxPolicy,
  readMcpStdioCwd,
} from "../lib/mcp-sandbox-policy.js";
import { EventRuntimeProducer } from "../lib/event-runtime-producer.js";
import { snapshotMcpJsonRpcInput } from "../lib/mcp-call-ledger.js";
import { currentHostHooksV2WorkspaceBinding } from "../lib/hooks-v2-workspace-context.js";
import {
  admitMcpToolList,
  isMcpToolMetadataError,
} from "../lib/mcp-tool-metadata.js";
import { admitMcpToolResult } from "../lib/mcp-tool-result.js";
import { McpServerHandle } from "../lib/mcp-server-handle.js";
import {
  mcpTaskError,
  mcpTaskId,
  mcpTaskParameters,
  requireMcpTaskCapability,
  requireMcpToolTaskMode,
  admitMcpTaskResponse,
  MCP_STATELESS_PROTOCOL_VERSION,
} from "../lib/mcp-tasks.js";
import { validateMcpInputSchema } from "../lib/mcp-stateless-protocol.js";
import {
  statelessMcpRequest,
  admitStatelessMcpTask,
  assertStatelessMcpAck,
} from "../lib/mcp-stateless-protocol.js";

import { terminateOwnedProcessTree } from "../lib/process-tree-termination.js";
import {
  mergeMcpHeaders,
  resolveMcpHeadersHelperContext,
  runMcpHeadersHelper,
} from "../lib/mcp-headers-helper.js";
import {
  consumeMcpStdioExecutionAuthority,
  materializeApprovedMcpStdioInvocation,
  renewMcpStdioExecutionAuthority,
  verifyMcpStdioApprovedWorkingDirectory,
} from "../lib/mcp-stdio-execution-authority.js";
import {
  MCP_STDIO_CAPSULE_REQUIRED_BOUNDARIES,
  prepareMcpStdioExecutableIdentity,
} from "../lib/mcp-stdio-executable-identity.js";
import { resolveMcpStdioSandboxContext } from "../lib/mcp-stdio-workspace-authority.js";
import {
  assertManagedMcpTlsConfig,
  closeMcpTlsDispatcher,
  createMcpTlsDispatcher,
  loadMcpTlsMaterial,
} from "../lib/mcp-tls.js";
import {
  MCP_LIFECYCLE_ERROR_CODES,
  MCP_LIFECYCLE_PHASES,
  McpLifecycleAuthority,
} from "../lib/mcp-lifecycle-authority.js";

const MCP_TASK_REQUEST = Symbol("mcp.task.request");
const MCP_TASK_BINDINGS = new WeakMap();
const MCP_TASK_RESERVATIONS = new WeakMap();

function reserveTaskBinding(client) {
  const pending = MCP_TASK_RESERVATIONS.get(client) || 0;
  if (taskBindings(client).size + pending >= 1024) {
    throw mcpTaskError(
      "CC_MCP_TASK_BINDING_LIMIT",
      "MCP task binding limit reached",
    );
  }
  MCP_TASK_RESERVATIONS.set(client, pending + 1);
  return () =>
    MCP_TASK_RESERVATIONS.set(
      client,
      (MCP_TASK_RESERVATIONS.get(client) || 1) - 1,
    );
}

function taskConnectionIdentity(entry) {
  return JSON.stringify([
    entry.httpUrl ?? null,
    entry.httpSessionId ?? null,
    entry.protocolVersion ?? null,
    Object.entries(entry.httpHeaders || {}).sort(([a], [b]) =>
      a.localeCompare(b),
    ),
  ]);
}

function taskBindings(client) {
  let bindings = MCP_TASK_BINDINGS.get(client);
  if (!bindings) {
    bindings = new Map();
    MCP_TASK_BINDINGS.set(client, bindings);
  }
  return bindings;
}

function rememberTasks(
  client,
  serverName,
  entry,
  identity,
  tasks,
  reservation = 0,
) {
  const bindings = taskBindings(client);
  const additions = tasks.filter(
    (task) => !bindings.has(JSON.stringify([serverName, task.taskId])),
  );
  if (
    bindings.size +
      additions.length +
      (MCP_TASK_RESERVATIONS.get(client) || 0) -
      reservation >
    1024
  ) {
    throw mcpTaskError(
      "CC_MCP_TASK_BINDING_LIMIT",
      "MCP task binding limit reached",
      true,
    );
  }
  for (const task of tasks) {
    const previous = bindings.get(JSON.stringify([serverName, task.taskId]));
    if (
      previous &&
      (previous.entry !== entry || previous.identity !== identity)
    ) {
      throw mcpTaskError(
        "CC_MCP_TASK_BINDING_CHANGED",
        "MCP task belongs to a different connection",
        true,
      );
    }
    if (
      previous?.terminalObserved &&
      ["working", "input_required"].includes(task.status)
    ) {
      throw mcpTaskError(
        "CC_MCP_TASK_STATUS_REGRESSION",
        "MCP task returned to a nonterminal status",
        true,
      );
    }
    if (
      previous &&
      ["completed", "failed", "cancelled"].includes(previous.status) &&
      previous.status !== task.status
    ) {
      throw mcpTaskError(
        "CC_MCP_TASK_STATUS_REGRESSION",
        "MCP task terminal status changed",
        true,
      );
    }
  }
  for (const task of tasks) {
    bindings.set(JSON.stringify([serverName, task.taskId]), {
      entry,
      identity,
      status: task.status,
      terminalObserved:
        ["completed", "failed", "cancelled"].includes(task.status) ||
        bindings.get(JSON.stringify([serverName, task.taskId]))
          ?.terminalObserved === true,
    });
  }
}

/**
 * Injectable dependencies — overridable from tests.
 * `fetch` defaults to the global fetch (Node 18+).
 */
export const _deps = {
  spawn: executionBroker.spawn.bind(executionBroker),
  fetch: (...args) => globalThis.fetch(...args),
  WebSocket,
  runMcpHeadersHelper,
  resolveMcpHeadersHelperContext,
  terminateOwnedProcessTree,
  consumeMcpStdioExecutionAuthority,
  materializeApprovedMcpStdioInvocation,
  renewMcpStdioExecutionAuthority,
  verifyMcpStdioApprovedWorkingDirectory,
  prepareMcpStdioExecutableIdentity,
  resolveMcpStdioSandboxContext,
  loadMcpTlsMaterial,
  createMcpTlsDispatcher,
  closeMcpTlsDispatcher,
  // Backoff sleep seam (tests override with a no-op so retries don't wait).
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

function mcpStdioCleanupError(name, result) {
  const error = new Error(
    `MCP server "${name}" process tree did not terminate before the cleanup deadline`,
  );
  error.code = "CC_MCP_STDIO_PROCESS_TREE_CLEANUP_TIMEOUT";
  error.cleanup = result;
  return error;
}

function retireStdioEntryProcess(entry, options = {}) {
  if (!entry?.process) return Promise.resolve(null);
  if (entry._stdioRetirementPromise) return entry._stdioRetirementPromise;
  const retirement = Promise.resolve()
    .then(() =>
      _deps.terminateOwnedProcessTree(entry.process, {
        alreadyClosed: options.alreadyClosed === true,
        cleanupTimeoutMs: entry.config?.processTreeCleanupTimeoutMs,
        graceMs: entry.config?.processTreeGraceMs,
        treeMode: entry._stdioTreeMode,
      }),
    )
    .then((result) => {
      entry._stdioTreeCleanup = result;
      return result;
    });
  entry._stdioRetirementPromise = retirement;
  return retirement;
}

/**
 * MCP Server connection states.
 */
export const ServerState = {
  DISCONNECTED: "disconnected",
  CONNECTING: "connecting",
  CONNECTED: "connected",
  ERROR: "error",
};

export const MCP_CONFIG_SCOPES = Object.freeze([
  "local",
  "project",
  "user",
  "managed",
]);

export function normalizeMcpConfigScope(scope = "user") {
  const normalized = String(scope || "user")
    .trim()
    .toLowerCase();
  if (!MCP_CONFIG_SCOPES.includes(normalized)) {
    throw new Error(
      `Invalid MCP scope "${scope}"; expected ${MCP_CONFIG_SCOPES.join(" | ")}`,
    );
  }
  return normalized;
}

const INVALID_MCP_CONFIG_ROW = Symbol("invalidMcpConfigRow");
const INVALID_MCP_CONFIG_ERROR = Symbol("invalidMcpConfigError");
const INVALID_MCP_CONFIG_RAW_ROW = Symbol("invalidMcpConfigRawRow");

function rawMcpRowValue(row, key) {
  if (!row || typeof row !== "object" || isProxy(row)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(row, key);
  return descriptor && "value" in descriptor ? descriptor.value : undefined;
}

function mcpRowVisibility(row, { invalid = false, error = null } = {}) {
  const displayName = rawMcpRowValue(row, "display_name");
  const storageName = rawMcpRowValue(row, "name");
  const name =
    typeof displayName === "string" && displayName.length > 0
      ? displayName
      : typeof storageName === "string" && storageName.length > 0
        ? storageName
        : null;
  if (!name) return null;

  let configScope;
  try {
    configScope = normalizeMcpConfigScope(
      rawMcpRowValue(row, "config_scope") || "user",
    );
  } catch {
    // An unparseable scope cannot safely be treated as the lowest tier.
    configScope = "managed";
  }
  const rawProjectPath = rawMcpRowValue(row, "project_path");
  const visibility = {
    name,
    configScope,
    projectPath:
      typeof rawProjectPath === "string" && rawProjectPath.length > 0
        ? rawProjectPath
        : null,
    autoConnect: rawMcpRowValue(row, "auto_connect") === 1,
    [INVALID_MCP_CONFIG_ROW]: invalid,
  };
  if (invalid) {
    Object.defineProperties(visibility, {
      [INVALID_MCP_CONFIG_ERROR]: { value: error },
      [INVALID_MCP_CONFIG_RAW_ROW]: { value: row },
    });
  }
  return visibility;
}

function isInvalidMcpConfigRow(config) {
  return config?.[INVALID_MCP_CONFIG_ROW] === true;
}

/**
 * Default per-call timeout for HTTP MCP requests, mirroring the 30s stdio
 * timeout so a hung/dead HTTP server can't block a request forever. Servers
 * flagged `longRunning` (e.g. the IDE bridge, whose openDiff blocks on human
 * review) are exempt; override per server with `config.requestTimeoutMs`.
 */
const HTTP_REQUEST_TIMEOUT_MS = 30000;
// Responses to one-way HTTP messages are never semantically consumed, but the
// transport still needs a host-owned deadline so a peer cannot retain sockets,
// timers, and client state forever by withholding response headers. A server's
// requestTimeoutMs may tighten this deadline; zero/invalid/oversized values do
// not disable or raise it.
const MCP_HTTP_DISCARD_TIMEOUT_MS = 30000;
// Once a successful finite response has supplied its headers, its body must
// still finish inside a host-owned absolute deadline. `longRunning` may exempt
// the peer's computation/header wait, but it must not let a byte-at-a-time body
// retain the request for years. Server config can only tighten this ceiling.
const MCP_HTTP_RESPONSE_READ_TIMEOUT_MS = 30000;
// A background SSE connection may stay open indefinitely, but one individual
// event must not retain its parser state forever by sending a byte at a time.
// Positive requestTimeoutMs values may tighten this host ceiling; zero,
// longRunning, invalid, and oversized values cannot disable or raise it.
const MCP_SSE_EVENT_TIMEOUT_MS = 30000;
const WEBSOCKET_CONNECT_TIMEOUT_MS = 10000;
const WEBSOCKET_MAX_PAYLOAD_BYTES = 16 * 1024 * 1024;

function webSocketPayloadLimit(configuredLimit) {
  if (Number.isFinite(configuredLimit)) {
    return Math.min(
      WEBSOCKET_MAX_PAYLOAD_BYTES,
      Math.max(1024, Math.floor(configuredLimit)),
    );
  }
  return WEBSOCKET_MAX_PAYLOAD_BYTES;
}

// Host-owned ceiling for every finite HTTP MCP response body. Server config
// may tighten this through maxBufferChars for backwards compatibility, but it
// cannot raise or disable this byte limit.
const MCP_HTTP_RESPONSE_MAX_BYTES = 16 * 1024 * 1024;

/**
 * Default per-call timeout for stdio MCP requests — the same 30s default as the
 * HTTP path. The stdio request path now honours the SAME `config.longRunning`
 * exemption and `config.requestTimeoutMs` override (0 disables) the HTTP path
 * already respected; previously stdio hardcoded 30s, so a long-running stdio
 * tool (one that blocks on human input or a long computation) was killed at a
 * hard 30s regardless of its config — an inconsistency with HTTP servers.
 */
const STDIO_REQUEST_TIMEOUT_MS = 30000;
// Long-running MCP tools are allowed to exceed the ordinary request deadline,
// but may not retain an agent turn forever without any protocol progress. A
// server-specific value can only tighten this host ceiling; zero/invalid values
// never disable it.
const MCP_TOOL_IDLE_TIMEOUT_MS = 5 * 60 * 1000;
const MCP_DISCOVERY_CACHE_TTL_MS = 60 * 1000;
const MCP_DISCOVERY_CACHE_MAX_STALE_MS = 10 * 60 * 1000;
const MCP_DISCOVERY_CACHE_MAX_STRIKES = 2;
const MCP_PROTOCOL_VERSION = "2025-11-25";
export const SUPPORTED_MCP_PROTOCOL_VERSIONS = Object.freeze([
  "2024-11-05",
  "2025-03-26",
  "2025-06-18",
  MCP_PROTOCOL_VERSION,
  MCP_STATELESS_PROTOCOL_VERSION,
]);
const supportedMcpProtocolVersions = new Set(SUPPORTED_MCP_PROTOCOL_VERSIONS);

function mcpToolIdleTimeoutMs(config, options = {}) {
  const candidate = Number.isFinite(options.idleTimeoutMs)
    ? options.idleTimeoutMs
    : config?.toolIdleTimeoutMs;
  if (Number.isFinite(candidate) && candidate > 0) {
    return Math.min(MCP_TOOL_IDLE_TIMEOUT_MS, Math.floor(candidate));
  }
  return MCP_TOOL_IDLE_TIMEOUT_MS;
}

function mcpToolIdleTimeoutError(serverName, toolName, timeoutMs) {
  const error = new Error(
    `MCP tool "${toolName}" on server "${serverName}" made no progress for ${timeoutMs}ms`,
  );
  error.code = "CC_MCP_TOOL_IDLE_TIMEOUT";
  error.timeoutMs = timeoutMs;
  return error;
}

function boundedPositiveInt(value, fallback, maximum) {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(maximum, Math.floor(value));
}

export function discoveryCachePolicy(config = {}) {
  const configured = config?.discoveryCache;
  if (configured !== true && (!configured || typeof configured !== "object")) {
    return { enabled: false };
  }
  if (configured?.enabled === false) return { enabled: false };
  const fields = configured === true ? {} : configured;
  const ttlMs = boundedPositiveInt(
    fields.ttlMs,
    MCP_DISCOVERY_CACHE_TTL_MS,
    MCP_DISCOVERY_CACHE_MAX_STALE_MS,
  );
  const maxStaleMs = boundedPositiveInt(
    fields.maxStaleMs,
    MCP_DISCOVERY_CACHE_MAX_STALE_MS,
    24 * 60 * 60 * 1000,
  );
  return {
    enabled: true,
    ttlMs,
    maxStaleMs: Math.max(ttlMs, maxStaleMs),
    maxStrikes: boundedPositiveInt(
      fields.maxStrikes,
      MCP_DISCOVERY_CACHE_MAX_STRIKES,
      10,
    ),
  };
}

function discoveryCapabilitiesSignature(capabilities) {
  const value =
    capabilities && typeof capabilities === "object" ? capabilities : {};
  return JSON.stringify({
    tools: value.tools !== undefined,
    resources: value.resources !== undefined,
    prompts: value.prompts !== undefined,
  });
}

function discoveryCacheKey(name, entry) {
  const config = entry?.config || {};
  // This key never leaves process memory. Bind to an endpoint/launcher so a
  // same-named server pointed at a different target cannot inherit tools.
  return JSON.stringify([
    String(name),
    entry?.transportKind || inferTransport(config),
    entry?.httpUrl || entry?.socketUrl || config.url || null,
    config.command || null,
    Array.isArray(config.args) ? config.args : [],
    entry?.protocolVersion ?? null,
  ]);
}

function cloneDiscoveryList(value) {
  return Array.isArray(value)
    ? value.map((item) =>
        item && typeof item === "object" ? { ...item } : item,
      )
    : [];
}

function applyDiscoveryCache(entry, cached) {
  entry.resources = cloneDiscoveryList(cached.resources);
  entry.resourceTemplates = cloneDiscoveryList(cached.resourceTemplates);
  entry.prompts = cloneDiscoveryList(cached.prompts);
  entry.toolsError = null;
}

export function assertSupportedMcpProtocolVersion(value) {
  if (typeof value !== "string" || !supportedMcpProtocolVersions.has(value)) {
    const error = new Error(
      "MCP server selected an unsupported protocol version",
    );
    error.code = "CC_MCP_PROTOCOL_VERSION_UNSUPPORTED";
    throw error;
  }
  return value;
}

export function mcpProtocolVersionField(config = {}) {
  if (config.protocolVersion == null) return {};
  const protocolVersion = assertSupportedMcpProtocolVersion(
    config.protocolVersion,
  );
  if (
    protocolVersion === MCP_STATELESS_PROTOCOL_VERSION &&
    !["http", "https"].includes(inferTransport(config))
  ) {
    throw mcpTaskError(
      "CC_MCP_STATELESS_TRANSPORT_UNSUPPORTED",
      "MCP stateless configuration requires Streamable HTTP",
    );
  }
  return { protocolVersion };
}
const URL_ELICITATION_REQUIRED = -32042;
const MCP_RPC_ERROR_CODE = "CC_MCP_RPC_ERROR";
const mcpRpcControlData = new WeakMap();
const mcpRpcErrors = new WeakSet();
const MCP_RPC_URL_ELICITATION_MAX_COUNT = 16;
const MCP_RPC_URL_ELICITATION_MODE_MAX_BYTES = 16;
const MCP_RPC_URL_ELICITATION_ID_MAX_BYTES = 256;
const MCP_RPC_URL_ELICITATION_URL_MAX_BYTES = 8192;
const MCP_RPC_URL_ELICITATION_MESSAGE_MAX_BYTES = 4096;
const MCP_URL_ELICITATION_HISTORY_MAX_COUNT = 1000;

export function isMcpRpcError(value) {
  if (!value || (typeof value !== "object" && typeof value !== "function")) {
    return false;
  }
  try {
    return !isProxy(value) && mcpRpcErrors.has(value);
  } catch {
    return false;
  }
}

function supportsUrlElicitationVersion(version) {
  const normalized = String(version || "");
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(normalized) && normalized >= MCP_PROTOCOL_VERSION
  );
}

/**
 * Infer the transport kind for a server config. Falls back to "stdio".
 * Prefers an explicit `transport` field; otherwise derives from URL scheme
 * (http → http, https → https, ws/wss preserved); otherwise stdio.
 */
export function inferTransport(config) {
  if (!config || typeof config !== "object") return "stdio";
  if (typeof config.transport === "string" && config.transport.length > 0) {
    return config.transport.toLowerCase();
  }
  if (typeof config.url === "string" && config.url.length > 0) {
    try {
      const proto = new URL(config.url).protocol.replace(":", "").toLowerCase();
      if (
        proto === "http" ||
        proto === "https" ||
        proto === "ws" ||
        proto === "wss"
      ) {
        return proto;
      }
    } catch {
      // fall through to stdio
    }
  }
  return "stdio";
}

function safeRpcProperty(value, property) {
  return rpcWireDataProperty(value, property);
}

function rpcWireField(value, property) {
  if ((typeof value !== "object" && typeof value !== "function") || !value) {
    return { valid: false, present: false, value: undefined };
  }
  try {
    if (isProxy(value)) {
      return { valid: false, present: false, value: undefined };
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, property);
    if (!descriptor) {
      return { valid: true, present: false, value: undefined };
    }
    if (!Object.hasOwn(descriptor, "value")) {
      return { valid: false, present: true, value: undefined };
    }
    return { valid: true, present: true, value: descriptor.value };
  } catch {
    return { valid: false, present: false, value: undefined };
  }
}

function rpcWireDataProperty(value, property) {
  const field = rpcWireField(value, property);
  return field.valid && field.present ? field.value : undefined;
}

function snapshotRpcMessage(message) {
  try {
    if (
      !message ||
      typeof message !== "object" ||
      Array.isArray(message) ||
      isProxy(message)
    ) {
      return null;
    }
  } catch {
    return null;
  }
  const snapshot = {};
  for (const fieldName of [
    "jsonrpc",
    "id",
    "method",
    "params",
    "result",
    "error",
  ]) {
    const field = rpcWireField(message, fieldName);
    if (!field.valid) return null;
    snapshot[fieldName] = field.value;
    snapshot[`has${fieldName[0].toUpperCase()}${fieldName.slice(1)}`] =
      field.present;
  }
  return Object.freeze(snapshot);
}

function boundedRpcControlString(value, maxBytes) {
  if (
    typeof value !== "string" ||
    Buffer.byteLength(value, "utf8") > maxBytes ||
    /\p{Cc}/u.test(value)
  ) {
    return null;
  }
  return value;
}

function snapshotRpcUrlElicitations(payload) {
  const data = rpcWireDataProperty(payload, "data");
  const requested = rpcWireDataProperty(data, "elicitations");
  try {
    if (!Array.isArray(requested) || isProxy(requested)) return null;
    const length = rpcWireDataProperty(requested, "length");
    if (!Number.isSafeInteger(length) || length < 0) return null;
    const snapshots = [];
    const retained = Math.min(length, MCP_RPC_URL_ELICITATION_MAX_COUNT + 1);
    for (let index = 0; index < retained; index += 1) {
      const item = rpcWireDataProperty(requested, String(index));
      const mode = boundedRpcControlString(
        rpcWireDataProperty(item, "mode"),
        MCP_RPC_URL_ELICITATION_MODE_MAX_BYTES,
      );
      const elicitationId = boundedRpcControlString(
        rpcWireDataProperty(item, "elicitationId"),
        MCP_RPC_URL_ELICITATION_ID_MAX_BYTES,
      );
      const url = boundedRpcControlString(
        rpcWireDataProperty(item, "url"),
        MCP_RPC_URL_ELICITATION_URL_MAX_BYTES,
      );
      const message = boundedRpcControlString(
        rpcWireDataProperty(item, "message"),
        MCP_RPC_URL_ELICITATION_MESSAGE_MAX_BYTES,
      );
      if (
        mode === null ||
        elicitationId === null ||
        url === null ||
        message === null
      ) {
        return null;
      }
      snapshots.push(
        Object.freeze({
          mode,
          elicitationId,
          url,
          message,
        }),
      );
    }
    return Object.freeze(snapshots);
  } catch {
    return null;
  }
}

function mcpRpcProtocolError(code, message) {
  const error = new Error(message);
  error.name = "McpRpcProtocolError";
  error.code = code;
  return error;
}

function mcpRpcInvalidError() {
  return mcpRpcProtocolError(
    "CC_MCP_RPC_ERROR_INVALID",
    "MCP server returned an invalid JSON-RPC error object",
  );
}

function mcpRpcInvalidResponseError() {
  return mcpRpcProtocolError(
    "CC_MCP_RPC_RESPONSE_INVALID",
    "MCP server returned an invalid JSON-RPC response",
  );
}

function mcpRpcInvalidMessageError() {
  return mcpRpcProtocolError(
    "CC_MCP_RPC_MESSAGE_INVALID",
    "MCP server sent an invalid JSON-RPC message",
  );
}

function mcpRpcErrorLabel(code) {
  switch (code) {
    case -32700:
      return "Parse error";
    case -32600:
      return "Invalid Request";
    case -32601:
      return "Method not found";
    case -32602:
      return "Invalid params";
    case -32603:
      return "Internal error";
    case URL_ELICITATION_REQUIRED:
      return "URL elicitation required";
    default:
      return null;
  }
}

function mcpRpcError(payload = {}) {
  const codeField = rpcWireField(payload, "code");
  const messageField = rpcWireField(payload, "message");
  if (
    !codeField.valid ||
    !codeField.present ||
    !Number.isSafeInteger(codeField.value) ||
    !messageField.valid ||
    !messageField.present ||
    typeof messageField.value !== "string"
  ) {
    return mcpRpcInvalidError();
  }

  const rpcCode = codeField.value;
  const label = mcpRpcErrorLabel(rpcCode);
  const detail = ` (code ${rpcCode}${label ? `: ${label}` : ""})`;
  // JSON-RPC message/data are peer-controlled and routinely flow into stderr,
  // tool results, model context and session persistence. Keep diagnostics
  // host-generated. The one data-bearing control flow we support (-32042) is
  // retained out-of-band in a WeakMap and never attached to the Error object.
  const error = new Error(`MCP server returned a JSON-RPC error${detail}`);
  error.name = "McpRpcError";
  error.mcpErrorCode = MCP_RPC_ERROR_CODE;
  error.rpcCode = rpcCode;
  error.code = rpcCode;
  mcpRpcErrors.add(error);

  if (rpcCode === URL_ELICITATION_REQUIRED) {
    const elicitations = snapshotRpcUrlElicitations(payload);
    if (elicitations) {
      // Retain only a frozen allowlist snapshot, capped one item beyond the
      // accepted maximum so an oversized batch is rejected without keeping an
      // attacker-sized object graph alive.
      mcpRpcControlData.set(
        error,
        Object.freeze({
          elicitations,
        }),
      );
    }
  }
  return error;
}

export function normalizeMcpElicitationRequest(
  serverName,
  requestId,
  params = {},
) {
  const mode = params.mode == null ? "form" : String(params.mode);
  const message = String(params.message || "").trim();
  if (!message) {
    const error = new Error("MCP elicitation requires a non-empty message");
    error.code = "CC_MCP_ELICITATION_INVALID";
    throw error;
  }
  const base = {
    ...params,
    mode,
    message,
    server: String(serverName),
    requestId,
  };
  if (mode === "form") return base;
  if (mode !== "url") {
    const error = new Error(`Unsupported MCP elicitation mode: ${mode}`);
    error.code = "CC_MCP_ELICITATION_INVALID";
    throw error;
  }

  const elicitationId = String(params.elicitationId || "").trim();
  if (!elicitationId) {
    const error = new Error("URL mode MCP elicitation requires elicitationId");
    error.code = "CC_MCP_ELICITATION_INVALID";
    throw error;
  }
  let target;
  try {
    target = new URL(String(params.url || ""));
  } catch {
    const error = new Error("URL mode MCP elicitation requires a valid URL");
    error.code = "CC_MCP_ELICITATION_INVALID";
    throw error;
  }
  if (
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    !target.hostname
  ) {
    const error = new Error(
      "URL mode MCP elicitation requires credential-free HTTPS",
    );
    error.code = "CC_MCP_ELICITATION_INVALID";
    throw error;
  }
  return {
    ...base,
    elicitationId,
    url: target.href,
    urlHost: target.host,
  };
}

/** True for transports that talk over HTTP(S) — i.e. use fetch. */
export function isHttpTransport(transportKind) {
  return (
    transportKind === "http" ||
    transportKind === "https" ||
    transportKind === "sse"
  );
}

/** True for MCP's bidirectional JSON-RPC-over-WebSocket transports. */
export function isWebSocketTransport(transportKind) {
  return transportKind === "ws" || transportKind === "wss";
}

export function redactMcpUrl(value) {
  try {
    const parsed = new URL(String(value));
    parsed.username = "";
    parsed.password = "";
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return "<invalid-url>";
  }
}

// Persist only typed discovery status and a deadline. Never copy a peer's
// headers, body or an arbitrary RPC error into the retry queue.
function httpRetryAt(value) {
  if (typeof value !== "string") return 0;
  const trimmed = value.trim();
  const time = /^\d+$/.test(trimmed)
    ? Date.now() + Number(trimmed) * 1000
    : Date.parse(trimmed);
  return Number.isSafeInteger(time) && time > Date.now() ? time : 0;
}

function discoveryFailure(error, method) {
  if (
    error?.code !== "CC_MCP_HTTP_STATUS" ||
    ![408, 429, 500, 502, 503, 504].includes(error.status)
  )
    return null;
  return { method, status: error.status, retryAt: error.retryAt || 0 };
}

function mcpTransportError(code, message, details = {}) {
  const error = new Error(message);
  error.code = code;
  error.transport = details.transport || null;
  error.url = details.url ? redactMcpUrl(details.url) : null;
  if (details.status != null) error.status = details.status;
  if (details.retryAt) error.retryAt = details.retryAt;
  if (details.closeCode != null) error.closeCode = details.closeCode;
  if (details.limitBytes != null) error.limitBytes = details.limitBytes;
  if (details.limitFrames != null) error.limitFrames = details.limitFrames;
  if (details.limitMessages != null) {
    error.limitMessages = details.limitMessages;
  }
  if (details.limitDepth != null) error.limitDepth = details.limitDepth;
  if (details.limitNodes != null) error.limitNodes = details.limitNodes;
  if (details.windowMs != null) error.windowMs = details.windowMs;
  if (details.dispatched != null) {
    error.dispatched = details.dispatched === true;
  }
  if (details.outcomeUnknown != null) {
    error.outcomeUnknown = details.outcomeUnknown === true;
  }
  return error;
}

/** Check the advertised argument shape without evaluating server-provided patterns. */
function matchesMcpArgumentShape(args, schema) {
  if (!schema) return true;
  if (args === null || typeof args !== "object" || Array.isArray(args))
    return false;
  return matchesMcpValueShape(args, schema);
}

function matchesMcpValueShape(value, schema) {
  if (typeof schema === "boolean") return schema;
  if (!schema) return true;
  const type =
    value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (
      !types.includes(type) &&
      !(types.includes("integer") && Number.isInteger(value))
    )
      return false;
  }
  if (type === "array") {
    const prefix = Array.isArray(schema.prefixItems) ? schema.prefixItems : [];
    const items = Array.isArray(schema.items) ? undefined : schema.items;
    return value.every((item, index) =>
      matchesMcpValueShape(item, prefix[index] ?? items),
    );
  }
  if (type !== "object") return true;
  if (schema.required?.some((name) => !Object.hasOwn(value, name)))
    return false;
  const properties = schema.properties || {};
  const additional = Object.keys(schema.patternProperties || {}).length
    ? undefined
    : schema.additionalProperties;
  return Object.entries(value).every(([name, item]) =>
    matchesMcpValueShape(
      item,
      Object.hasOwn(properties, name) ? properties[name] : additional,
    ),
  );
}

function pendingToolFailure(error, entry, method, dispatched) {
  const httpStatus = safeRpcProperty(error, "status");
  if (
    method !== "tools/call" ||
    !dispatched ||
    isMcpRpcError(error) ||
    safeRpcProperty(error, "outcomeUnknown") != null ||
    (safeRpcProperty(error, "code") === "CC_MCP_HTTP_STATUS" &&
      (httpStatus === 401 || httpStatus === 403 || httpStatus === 404))
  ) {
    return error;
  }
  const originalCode = safeRpcProperty(error, "code");
  if (
    typeof originalCode === "string" &&
    originalCode.startsWith("CC_MCP_") &&
    !isProxy(error) &&
    error instanceof Error
  ) {
    try {
      error.dispatched = true;
      error.outcomeUnknown = true;
      return error;
    } catch {
      // A frozen host error still needs a public uncertainty marker.
    }
  }
  const message = safeRpcErrorText(error) || "MCP tool request failed";
  return mcpTransportError(
    typeof originalCode === "string" && originalCode.startsWith("CC_MCP_")
      ? originalCode
      : "CC_MCP_TOOL_OUTCOME_UNKNOWN",
    `${message}; tool outcome is unknown and was not replayed`,
    {
      transport: entry?.transportKind,
      url: entry?.config?.url,
      status: httpStatus,
      closeCode: safeRpcProperty(error, "closeCode"),
      limitBytes: safeRpcProperty(error, "limitBytes"),
      dispatched: true,
      outcomeUnknown: true,
    },
  );
}

function dispatchMcpToolRequest(options, metadata, dispatch) {
  const admission = options?.dispatchAdmission ?? null;
  if (
    ![
      "tools/call",
      "tasks/get",
      "tasks/result",
      "tasks/list",
      "tasks/cancel",
    ].includes(metadata.method) ||
    admission === null
  ) {
    return dispatch();
  }
  if (typeof admission !== "function") {
    throw mcpTransportError(
      "CC_MCP_DISPATCH_ADMISSION_INVALID",
      "MCP tool dispatch authority is invalid",
      {
        transport: metadata.transport,
        dispatched: false,
        outcomeUnknown: false,
      },
    );
  }

  let admissionOpen = true;
  let dispatched = false;
  let dispatchResult;
  const admittedDispatch = () => {
    if (!admissionOpen || dispatched) {
      throw mcpTransportError(
        "CC_MCP_DISPATCH_ADMISSION_INVALID",
        "MCP tool dispatch authority invoked its one-shot send outside the admission window",
        { transport: metadata.transport },
      );
    }
    dispatched = true;
    dispatchResult = dispatch();
    return dispatchResult;
  };

  try {
    const admissionResult = admission(
      Object.freeze({ ...metadata }),
      admittedDispatch,
    );
    if (!dispatched) {
      throw mcpTransportError(
        "CC_MCP_DISPATCH_ADMISSION_REQUIRED",
        "MCP tool dispatch authority did not synchronously admit the request",
        { transport: metadata.transport },
      );
    }
    if (admissionResult !== dispatchResult) {
      throw mcpTransportError(
        "CC_MCP_DISPATCH_AUTHORITY_OUTCOME_UNKNOWN",
        "MCP tool dispatch started, but the host did not synchronously return the admitted send",
        {
          transport: metadata.transport,
          dispatched: true,
          outcomeUnknown: true,
        },
      );
    }
    return dispatchResult;
  } catch (cause) {
    if (!dispatched) {
      if (safeRpcProperty(cause, "dispatched") === false) throw cause;
      const causeCode = safeRpcProperty(cause, "code");
      const error = mcpTransportError(
        typeof causeCode === "string" && causeCode.startsWith("CC_")
          ? causeCode
          : "CC_MCP_DISPATCH_NOT_ADMITTED",
        "MCP tool request was not dispatched because host authority denied admission",
        {
          transport: metadata.transport,
          dispatched: false,
          outcomeUnknown: false,
        },
      );
      error.cause = cause;
      throw error;
    }
    if (safeRpcProperty(cause, "outcomeUnknown") === true) {
      throw cause;
    }
    const error = mcpTransportError(
      "CC_MCP_DISPATCH_AUTHORITY_OUTCOME_UNKNOWN",
      "MCP tool dispatch started, but the host could not durably confirm its dispatch authority",
      {
        transport: metadata.transport,
        dispatched: true,
        outcomeUnknown: true,
      },
    );
    error.cause = cause;
    throw error;
  } finally {
    // An admission callback must invoke the send before returning. This also
    // prevents an async callback from retaining a usable dispatch capability.
    admissionOpen = false;
  }
}

function mcpWebSocketPayloadTooLargeError(
  serverName,
  { transport, url, limitBytes, closeCode = 1009 },
) {
  return mcpTransportError(
    "CC_MCP_WS_PAYLOAD_TOO_LARGE",
    `MCP WebSocket connection for server "${serverName}" rejected a payload over the ${limitBytes}-byte host cap`,
    { transport, url, closeCode, limitBytes },
  );
}

function mcpServerDisconnectingError(serverName, entry, details = {}) {
  return mcpTransportError(
    "CC_MCP_SERVER_DISCONNECTING",
    `MCP server "${serverName}" is disconnecting`,
    {
      transport: entry?.transportKind,
      url: entry?.config?.url,
      dispatched: details.dispatched,
      outcomeUnknown: details.dispatched,
    },
  );
}

function mcpRequestAbortedError(serverName, entry, dispatched) {
  return mcpTransportError(
    "CC_MCP_REQUEST_ABORTED",
    `MCP request for server "${serverName}" was cancelled by its caller`,
    {
      transport: entry?.transportKind,
      url: entry?.config?.url,
      dispatched,
      outcomeUnknown: dispatched,
    },
  );
}

function mcpInboundBudgetError(serverName, entry, budget) {
  const dispatched = entry?._pending instanceof Map && entry._pending.size > 0;
  if (budget === "messages") {
    const limitMessages = inboundMessageRateLimit(
      entry?.config?.maxInboundMessagesPerSecond,
    );
    return mcpTransportError(
      "CC_MCP_INBOUND_RATE_EXCEEDED",
      `MCP server "${serverName}" exceeded the ${limitMessages}-message/${MCP_INBOUND_MESSAGE_RATE_WINDOW_MS}ms host inbound rate budget`,
      {
        transport: entry?.transportKind,
        url: entry?.config?.url,
        limitMessages,
        windowMs: MCP_INBOUND_MESSAGE_RATE_WINDOW_MS,
        dispatched,
        outcomeUnknown: dispatched,
      },
    );
  }
  const limitBytes = inboundTrafficByteLimit(
    entry?.config?.maxInboundBytesPerMinute,
  );
  return mcpTransportError(
    "CC_MCP_INBOUND_TRAFFIC_EXCEEDED",
    `MCP server "${serverName}" exceeded the ${limitBytes}-byte/${MCP_INBOUND_TRAFFIC_WINDOW_MS}ms host inbound traffic budget`,
    {
      transport: entry?.transportKind,
      url: entry?.config?.url,
      limitBytes,
      windowMs: MCP_INBOUND_TRAFFIC_WINDOW_MS,
      dispatched,
      outcomeUnknown: dispatched,
    },
  );
}

function mcpJsonBudgetError(serverName, entry, budget) {
  const dispatched = Boolean(
    (entry?._pending instanceof Map && entry._pending.size > 0) ||
    (entry?._httpRequestControllers instanceof Set &&
      entry._httpRequestControllers.size > 0),
  );
  if (budget === "depth") {
    const limitDepth = mcpJsonDepthLimit(entry?.config?.maxJsonDepth);
    return mcpTransportError(
      "CC_MCP_JSON_DEPTH_EXCEEDED",
      `MCP server "${serverName}" exceeded the ${limitDepth}-level host JSON depth budget`,
      {
        transport: entry?.transportKind,
        url: entry?.config?.url || entry?.httpUrl,
        limitDepth,
        dispatched,
        outcomeUnknown: dispatched,
      },
    );
  }
  const limitNodes = mcpJsonNodeLimit(entry?.config?.maxJsonNodes);
  return mcpTransportError(
    "CC_MCP_JSON_NODES_EXCEEDED",
    `MCP server "${serverName}" exceeded the ${limitNodes}-node host JSON graph budget`,
    {
      transport: entry?.transportKind,
      url: entry?.config?.url || entry?.httpUrl,
      limitNodes,
      dispatched,
      outcomeUnknown: dispatched,
    },
  );
}

function mcpSseEventTimeoutError(timeoutMs) {
  const error = new Error(
    `MCP HTTP message stream event exceeded the ${timeoutMs}ms host deadline`,
  );
  error.code = "CC_MCP_SSE_EVENT_TIMEOUT";
  error.timeoutMs = timeoutMs;
  return error;
}

function mcpSseHeaderTimeoutError(timeoutMs) {
  const error = new Error(
    `MCP HTTP message stream headers exceeded the ${timeoutMs}ms host deadline`,
  );
  error.code = "CC_MCP_SSE_HEADER_TIMEOUT";
  error.timeoutMs = timeoutMs;
  return error;
}

function mcpHttpResponseTimeoutError(
  serverName,
  entry,
  method,
  timeoutMs,
  dispatched,
) {
  return mcpTransportError(
    "CC_MCP_HTTP_RESPONSE_TIMEOUT",
    `MCP HTTP response body for method "${method}" exceeded the ${timeoutMs}ms host deadline`,
    {
      transport: entry?.transportKind,
      url: entry?.config?.url,
      dispatched,
      outcomeUnknown: dispatched,
    },
  );
}

function isWebSocketPayloadError(error) {
  const code = safeRpcProperty(error, "code");
  return (
    code === "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH" ||
    code === "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
  );
}

function safeRpcErrorText(error) {
  if (typeof error === "string") return error;
  const message = safeRpcProperty(error, "message");
  return typeof message === "string" ? message : "";
}

function unsupportedStatelessClientRequest() {
  return mcpTaskError(
    "CC_MCP_STATELESS_CLIENT_REQUEST_UNSUPPORTED",
    "MCP stateless response requires unadvertised client interaction",
    true,
  );
}

const MCP_NON_RETRYABLE_PROTOCOL_ERROR_CODES = new Set([
  "CC_MCP_STATELESS_CLIENT_REQUEST_UNSUPPORTED",
  "CC_MCP_WS_PAYLOAD_TOO_LARGE",
  "CC_MCP_WS_BINARY_MESSAGE",
  "CC_MCP_WS_INVALID_MESSAGE",
  "CC_MCP_SERVER_DISCONNECTING",
  "CC_MCP_REQUEST_ABORTED",
  "CC_MCP_HTTP_RESPONSE_STREAM_REQUIRED",
  "CC_MCP_HTTP_RESPONSE_TIMEOUT",
  "CC_MCP_HTTP_DISCARD_TIMEOUT",
  "CC_MCP_SSE_EVENT_TIMEOUT",
  "CC_MCP_SSE_HEADER_TIMEOUT",
  "CC_MCP_INBOUND_RATE_EXCEEDED",
  "CC_MCP_INBOUND_TRAFFIC_EXCEEDED",
  "CC_MCP_JSON_DEPTH_EXCEEDED",
  "CC_MCP_JSON_NODES_EXCEEDED",
  "CC_MCP_STDIO_FRAME_TOO_LARGE",
  "CC_MCP_STDIO_MALFORMED_BUDGET_EXCEEDED",
  "CC_MCP_STDIO_STDERR_TOO_LARGE",
  "CC_MCP_RPC_ERROR_INVALID",
  "CC_MCP_RPC_RESPONSE_INVALID",
  "CC_MCP_RPC_MESSAGE_INVALID",
  "CC_MCP_TOOL_CATALOG_STALE",
  "CC_MCP_TOOL_NOT_ADVERTISED",
  "CC_MCP_INPUT_SCHEMA_INVALID",
]);

function isMcpNonRetryableProtocolError(error) {
  return MCP_NON_RETRYABLE_PROTOCOL_ERROR_CODES.has(
    safeRpcProperty(error, "code"),
  );
}

function isMcpFatalDiscoveryError(error) {
  return isMcpNonRetryableProtocolError(error) || isMcpJsonBudgetError(error);
}

/**
 * Heuristic: does this error look like the server went away (vs. the tool
 * itself failing)? Used to gate reconnect-and-retry for servers that have a
 * registered reconnector (e.g. the IDE bridge after a window reload, which
 * comes back on a NEW port with a NEW token).
 *
 * Covers: fetch-level network failures, auth rejection after a token
 * rotation (401/403), an unknown session on a restarted server (404), and
 * this client's own "server gone" states.
 */
export function isLikelyConnectionError(err) {
  if (isMcpRpcError(err) || isMcpNonRetryableProtocolError(err)) {
    return false;
  }
  const msg = safeRpcErrorText(err);
  return /fetch failed|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EPIPE|socket hang up|network error|WebSocket|HTTP 40[134]\b|not connected|not found|not available/i.test(
    msg,
  );
}

export function isMcpAuthenticationError(err) {
  if (isMcpRpcError(err)) return false;
  const status = safeRpcProperty(err, "status");
  return (
    status === 401 ||
    status === 403 ||
    /\bHTTP\s*40[13]\b/i.test(safeRpcErrorText(err))
  );
}

/** Capability-discovery retry tuning (Claude-Code 2.1.191 "short backoff"). */
const MCP_DISCOVERY_RETRIES = 2; // up to 3 attempts total
const MCP_DISCOVERY_BACKOFF_MS = 250; // 250ms, 500ms

// Long-lived stdio, WebSocket, and background SSE transports may legitimately
// run forever, so lifetime totals would eventually kill every healthy peer.
// Token buckets instead bound any sustained inbound message/byte flow while
// retaining a finite burst allowance. Ordinary config may tighten these caps
// but cannot disable or raise them.
const MCP_INBOUND_MESSAGE_RATE_WINDOW_MS = 1000;
const MCP_INBOUND_MESSAGE_RATE_MAX = 128;
const MCP_INBOUND_TRAFFIC_WINDOW_MS = 60_000;
const MCP_INBOUND_TRAFFIC_MAX_BYTES = 64 * 1024 * 1024;

function inboundMessageRateLimit(configuredLimit) {
  if (Number.isFinite(configuredLimit) && configuredLimit > 0) {
    return Math.min(
      MCP_INBOUND_MESSAGE_RATE_MAX,
      Math.max(1, Math.floor(configuredLimit)),
    );
  }
  return MCP_INBOUND_MESSAGE_RATE_MAX;
}

function inboundTrafficByteLimit(configuredLimit) {
  if (Number.isFinite(configuredLimit) && configuredLimit > 0) {
    return Math.min(
      MCP_INBOUND_TRAFFIC_MAX_BYTES,
      Math.max(1, Math.floor(configuredLimit)),
    );
  }
  return MCP_INBOUND_TRAFFIC_MAX_BYTES;
}

function recordMcpInboundTraffic(serverName, entry, inboundBytes) {
  const messageCapacity = inboundMessageRateLimit(
    entry?.config?.maxInboundMessagesPerSecond,
  );
  const byteCapacity = inboundTrafficByteLimit(
    entry?.config?.maxInboundBytesPerMinute,
  );
  const now = Date.now();
  let budget = entry?._inboundTrafficBudget;
  if (
    !budget ||
    budget.messageCapacity !== messageCapacity ||
    budget.byteCapacity !== byteCapacity
  ) {
    budget = {
      messageCapacity,
      byteCapacity,
      messageTokens: messageCapacity,
      byteTokens: byteCapacity,
      lastRefillMs: now,
    };
    entry._inboundTrafficBudget = budget;
  }

  const elapsedMs = Math.max(0, now - budget.lastRefillMs);
  if (elapsedMs > 0) {
    budget.messageTokens = Math.min(
      messageCapacity,
      budget.messageTokens +
        (elapsedMs * messageCapacity) / MCP_INBOUND_MESSAGE_RATE_WINDOW_MS,
    );
    budget.byteTokens = Math.min(
      byteCapacity,
      budget.byteTokens +
        (elapsedMs * byteCapacity) / MCP_INBOUND_TRAFFIC_WINDOW_MS,
    );
    budget.lastRefillMs = now;
  }

  const bytes =
    Number.isFinite(inboundBytes) && inboundBytes > 0
      ? Math.ceil(inboundBytes)
      : 0;
  if (budget.messageTokens < 1) {
    return mcpInboundBudgetError(serverName, entry, "messages");
  }
  if (budget.byteTokens < bytes) {
    return mcpInboundBudgetError(serverName, entry, "bytes");
  }
  budget.messageTokens -= 1;
  budget.byteTokens -= bytes;
  return null;
}

// A small JSON wire value can expand into a much larger object graph, and a
// deeply nested result can overflow recursive downstream consumers even while
// it remains below every transport byte cap. Scan the wire iteratively before
// JSON.parse, then inspect the resulting graph without invoking accessors or
// Proxy traps. These defaults match the strict durable-message JSON boundary;
// server config may tighten but never disable or raise them.
const MCP_JSON_MAX_DEPTH = 100;
const MCP_JSON_MAX_NODES = 100_000;

function mcpJsonDepthLimit(configuredLimit) {
  if (Number.isFinite(configuredLimit) && configuredLimit > 0) {
    return Math.min(
      MCP_JSON_MAX_DEPTH,
      Math.max(1, Math.floor(configuredLimit)),
    );
  }
  return MCP_JSON_MAX_DEPTH;
}

function mcpJsonNodeLimit(configuredLimit) {
  if (Number.isFinite(configuredLimit) && configuredLimit > 0) {
    return Math.min(
      MCP_JSON_MAX_NODES,
      Math.max(1, Math.floor(configuredLimit)),
    );
  }
  return MCP_JSON_MAX_NODES;
}

function inspectMcpJsonWireBudget(text, config = {}) {
  const limitDepth = mcpJsonDepthLimit(config?.maxJsonDepth);
  const limitNodes = mcpJsonNodeLimit(config?.maxJsonNodes);
  const source = String(text || "");
  let depth = 0;
  let nodes = 0;
  let inString = false;
  let escaped = false;

  const addNode = () => {
    nodes += 1;
    return nodes > limitNodes ? "nodes" : null;
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      const issue = addNode();
      if (issue) return issue;
      inString = true;
      continue;
    }
    if (char === "{" || char === "[") {
      const issue = addNode();
      if (issue) return issue;
      depth += 1;
      if (depth > limitDepth) return "depth";
      continue;
    }
    if (char === "}" || char === "]") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (/\s/u.test(char) || char === "," || char === ":") continue;

    const issue = addNode();
    if (issue) return issue;
    while (index + 1 < source.length && !/[\s,\]:}]/u.test(source[index + 1])) {
      index += 1;
    }
  }
  return null;
}

function inspectMcpJsonGraphBudget(value, config = {}) {
  const limitDepth = mcpJsonDepthLimit(config?.maxJsonDepth);
  const limitNodes = mcpJsonNodeLimit(config?.maxJsonNodes);
  const stack = [{ value, parentDepth: 0 }];
  const seen = new WeakSet();
  let nodes = 0;
  let invalid = false;

  const consumeNodes = (count = 1) => {
    nodes += count;
    return nodes > limitNodes;
  };

  while (stack.length > 0) {
    const current = stack.pop();
    const candidate = current.value;
    if (consumeNodes()) return "nodes";
    if (
      candidate === null ||
      typeof candidate === "string" ||
      typeof candidate === "boolean" ||
      (typeof candidate === "number" && Number.isFinite(candidate))
    ) {
      continue;
    }
    if (!candidate || typeof candidate !== "object") {
      invalid = true;
      continue;
    }

    try {
      if (isProxy(candidate) || seen.has(candidate)) {
        invalid = true;
        continue;
      }
      seen.add(candidate);
    } catch {
      invalid = true;
      continue;
    }

    const depth = current.parentDepth + 1;
    if (depth > limitDepth) return "depth";

    if (Array.isArray(candidate)) {
      let lengthDescriptor;
      let keys;
      try {
        lengthDescriptor = Object.getOwnPropertyDescriptor(candidate, "length");
        if (
          !lengthDescriptor ||
          !Object.hasOwn(lengthDescriptor, "value") ||
          !Number.isSafeInteger(lengthDescriptor.value) ||
          lengthDescriptor.value < 0
        ) {
          invalid = true;
          continue;
        }
        if (nodes + lengthDescriptor.value > limitNodes) return "nodes";
        keys = Reflect.ownKeys(candidate);
      } catch {
        invalid = true;
        continue;
      }
      if (
        keys.length !== lengthDescriptor.value + 1 ||
        keys.some((key) => typeof key === "symbol")
      ) {
        invalid = true;
        continue;
      }
      for (let index = 0; index < lengthDescriptor.value; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(
          candidate,
          String(index),
        );
        if (
          !descriptor ||
          !Object.hasOwn(descriptor, "value") ||
          descriptor.enumerable !== true
        ) {
          invalid = true;
          continue;
        }
        stack.push({ value: descriptor.value, parentDepth: depth });
      }
      continue;
    }

    let prototype;
    let keys;
    try {
      prototype = Object.getPrototypeOf(candidate);
      keys = Reflect.ownKeys(candidate);
    } catch {
      invalid = true;
      continue;
    }
    if (
      (prototype !== Object.prototype && prototype !== null) ||
      keys.some((key) => typeof key === "symbol")
    ) {
      invalid = true;
      continue;
    }
    if (consumeNodes(keys.length)) return "nodes";
    for (const key of keys) {
      let descriptor;
      try {
        descriptor = Object.getOwnPropertyDescriptor(candidate, key);
      } catch {
        invalid = true;
        continue;
      }
      if (
        !descriptor ||
        !Object.hasOwn(descriptor, "value") ||
        descriptor.enumerable !== true
      ) {
        invalid = true;
        continue;
      }
      stack.push({ value: descriptor.value, parentDepth: depth });
    }
  }
  return invalid ? "invalid" : null;
}

function parseMcpJson(text, serverName, entry) {
  const wireIssue = inspectMcpJsonWireBudget(text, entry?.config);
  if (wireIssue) throw mcpJsonBudgetError(serverName, entry, wireIssue);
  const parsed = JSON.parse(text);
  const graphIssue = inspectMcpJsonGraphBudget(parsed, entry?.config);
  if (graphIssue === "depth" || graphIssue === "nodes") {
    throw mcpJsonBudgetError(serverName, entry, graphIssue);
  }
  return parsed;
}

function isMcpJsonBudgetError(error) {
  const code = safeRpcProperty(error, "code");
  return (
    code === "CC_MCP_JSON_DEPTH_EXCEEDED" ||
    code === "CC_MCP_JSON_NODES_EXCEEDED"
  );
}

// Host-owned UTF-8 byte ceiling for every newline-delimited stdio JSON-RPC
// frame, including its unterminated tail. maxBufferChars remains a compatible
// way to request a smaller limit, but cannot disable or raise this boundary.
const MCP_STDIO_FRAME_MAX_BYTES = 16 * 1024 * 1024;
const MCP_STDIO_MALFORMED_MAX_BYTES = 1024 * 1024;
const MCP_STDIO_MALFORMED_MAX_FRAMES = 32;
const MCP_STDIO_STDERR_MAX_BYTES = 1024 * 1024;

function stdioFrameByteLimit(configuredLimit) {
  if (Number.isFinite(configuredLimit) && configuredLimit > 0) {
    return Math.min(
      MCP_STDIO_FRAME_MAX_BYTES,
      Math.max(1, Math.floor(configuredLimit)),
    );
  }
  return MCP_STDIO_FRAME_MAX_BYTES;
}

/**
 * Is this a TRANSIENT error worth a short retry during capability discovery?
 * Narrower than isLikelyConnectionError: connection-level failures and 5xx
 * server errors retry, but 4xx (auth 401/403, not-found 404 = permanent for the
 * same request), already-waited timeouts, and a dead stdio process do not —
 * retrying those just wastes attempts.
 */
export function isTransientMcpError(err) {
  if (isMcpRpcError(err) || isMcpNonRetryableProtocolError(err)) return false;
  const msg = safeRpcErrorText(err);
  if (/HTTP 4\d\d\b/i.test(msg)) return false; // any 4xx is permanent here
  if (/Request timeout/i.test(msg)) return false; // already spent the full budget
  return /fetch failed|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|EPIPE|socket hang up|network error|HTTP 5\d\d\b/i.test(
    msg,
  );
}

/**
 * MCP Client — manages connections to MCP servers.
 */
export class MCPClient extends EventEmitter {
  /**
   * @param {object} [options]
   * @param {string|null} [options.sessionId] agent session id advertised to
   *   spawned stdio MCP servers (CC_SESSION_ID / CLAUDE_CODE_SESSION_ID env).
   * @param {string[]} [options.roots] workspace root directories exposed to
   *   servers via the MCP roots capability. Defaults to the process cwd.
   */
  constructor(options = {}) {
    super();
    this.servers = new Map(); // name → { process, state, tools, resources, config }
    this._toolMetadataBytes = 0;
    this._nextId = 1;
    this._reconnectors = new Map(); // name → async () => config|null
    this._unknownOutcomeRecovery = new Set(); // reconnect only for future explicit calls
    this._reconnecting = new Map(); // name → in-flight reconnect promise
    // progressToken → reset-idle callback for in-flight tools/call requests.
    // Tokens are generated by this client and are removed on every terminal
    // path, so a peer notification cannot retain timers or request state.
    this._toolProgress = new Map();
    this._progressOrdinal = 0;
    // Capability metadata stays process-local by default. A server must opt in
    // through `discoveryCache`; each reconnect still performs initialize and
    // all policy/transport admission before a cache entry is considered.
    this._discoveryCache =
      options?.discoveryCache instanceof Map
        ? options.discoveryCache
        : new Map();
    // Desired resource subscriptions outlive a single transport entry. Keeping
    // them on the client lets a later reconnect retry restoration even when a
    // previous partial reconnect was torn down fail-closed.
    this._resourceSubscriptions = new Map(); // name → Set<uri>
    this._lifecycleAttempts = new Map(); // name → latest durable generation token
    this._sessionId =
      options && options.sessionId != null ? String(options.sessionId) : null;
    this._lifecycleSessionId = this._sessionId || "default";
    this._lifecycleAuthority =
      options?.lifecycleAuthority || new McpLifecycleAuthority();
    this._workspaceBinding =
      options?.workspaceBinding || currentHostHooksV2WorkspaceBinding();
    // MCP roots capability (Claude-Code 2.1.203 parity): servers may ask the
    // client for its workspace roots (`roots/list`, a server→client request).
    // null = derive from process.cwd() at answer time.
    this._roots =
      options && Array.isArray(options.roots) && options.roots.length > 0
        ? options.roots.map(String)
        : null;
    // MCP elicitation (server -> client `elicitation/create`).  The handler is
    // intentionally injected by the host (REPL, headless, or Desktop bridge)
    // so the transport layer never reads stdin or invents an approval policy.
    this._elicitationHandler =
      typeof options.elicitationHandler === "function"
        ? options.elicitationHandler
        : null;
    this._elicitationHandlers = new Map();
    this._elicitationHandlerAbortCleanup = null;
    this._elicitationHandlerAbortCleanups = new Map();
    this._elicitationContext = new AsyncLocalStorage();
    this._elicitationTimeoutMs =
      Number(options.elicitationTimeoutMs) > 0
        ? Number(options.elicitationTimeoutMs)
        : 180000;
    this._pendingElicitations = new Map();
    this._urlElicitations = new Map();
    this._elicitationDisconnectGuards = new Map();
    this._activeElicitations = 0;
    this._maxConcurrentElicitations =
      Number(options.maxConcurrentElicitations) > 0
        ? Math.min(128, Number(options.maxConcurrentElicitations))
        : 32;
    this._protocolVersion = String(
      options.protocolVersion || MCP_PROTOCOL_VERSION,
    );
    this._runtimeProducer = options.eventRuntimeStore
      ? new EventRuntimeProducer({
          store: options.eventRuntimeStore,
          emitter: this,
        })
      : null;
  }

  /**
   * Install or clear the host-side MCP elicitation resolver. An optional
   * caller signal owns that route and retires the background HTTP/SSE channel
   * once no resolver remains.
   */
  setElicitationHandler(handler, options = {}) {
    const sessionId = options.sessionId;
    const callerSignal = options.signal || null;
    const install = typeof handler === "function" && !callerSignal?.aborted;
    if (sessionId != null && sessionId !== "") {
      const key = String(sessionId);
      try {
        this._elicitationHandlerAbortCleanups.get(key)?.();
      } catch {
        // Best-effort cleanup for non-native AbortSignal adapters.
      }
      this._elicitationHandlerAbortCleanups.delete(key);
      if (install) this._elicitationHandlers.set(key, handler);
      else this._elicitationHandlers.delete(key);
    } else {
      try {
        this._elicitationHandlerAbortCleanup?.();
      } catch {
        // Best-effort cleanup for non-native AbortSignal adapters.
      }
      this._elicitationHandlerAbortCleanup = null;
      this._elicitationHandler = install ? handler : null;
    }
    if (Number(options.timeoutMs) > 0) {
      this._elicitationTimeoutMs = Number(options.timeoutMs);
    }

    if (install && callerSignal?.addEventListener) {
      const key =
        sessionId != null && sessionId !== "" ? String(sessionId) : null;
      const onCallerAbort = () => {
        if (key != null) {
          if (this._elicitationHandlers.get(key) === handler) {
            this.clearElicitationHandler(key);
          }
        } else if (this._elicitationHandler === handler) {
          this.setElicitationHandler(null);
        }
      };
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
      const cleanup = () =>
        callerSignal.removeEventListener?.("abort", onCallerAbort);
      if (key != null) {
        this._elicitationHandlerAbortCleanups.set(key, cleanup);
      } else {
        this._elicitationHandlerAbortCleanup = cleanup;
      }
      // Cover a custom signal that changes between preflight and listener
      // installation. Identity checks keep replacement handlers intact.
      if (callerSignal.aborted) onCallerAbort();
    }
    this._syncHttpMessageStreams();
  }

  _hasElicitationHandler() {
    return Boolean(
      this._elicitationHandler || this._elicitationHandlers.size > 0,
    );
  }

  _stopHttpMessageStream(entry) {
    const stream = entry?._httpMessageStream;
    if (!stream) return false;
    stream.stopped = true;
    try {
      stream.controller?.abort();
    } catch {
      // The stopped flag still prevents dispatch/reconnect.
    }
    stream.wake?.();
    if (entry._httpMessageStream === stream) {
      entry._httpMessageStream = null;
    }
    return true;
  }

  _syncHttpMessageStreams() {
    if (this._hasElicitationHandler()) {
      for (const name of this.servers.keys()) {
        this._ensureHttpMessageStream(name);
      }
      return;
    }
    for (const entry of this.servers.values()) {
      this._stopHttpMessageStream(entry);
    }
  }

  /** Run an async agent turn with a session-scoped elicitation route. */
  withElicitationContext(sessionId, fn) {
    if (typeof fn !== "function") return Promise.resolve(undefined);
    return this._elicitationContext.run(
      sessionId == null ? null : String(sessionId),
      fn,
    );
  }

  /** Remove a session route when a WS session is closed. */
  clearElicitationHandler(sessionId) {
    if (sessionId == null || sessionId === "") return false;
    const key = String(sessionId);
    try {
      this._elicitationHandlerAbortCleanups.get(key)?.();
    } catch {
      // Best-effort cleanup for non-native AbortSignal adapters.
    }
    this._elicitationHandlerAbortCleanups.delete(key);
    const removed = this._elicitationHandlers.delete(key);
    this._syncHttpMessageStreams();
    return removed;
  }

  /** Resolve a pending server elicitation by its server/request id pair. */
  respondElicitation(serverName, requestId, response) {
    const key = this._elicitationKey(serverName, requestId);
    const pending = this._pendingElicitations.get(key);
    if (!pending) return false;
    const normalized = this._normalizeElicitationResponse(
      response,
      pending.request,
    );
    pending.resolve(normalized);
    try {
      this._runtimeProducer?.store.acknowledgeInbox(
        `mcp-elicitation:${this._elicitationKey(serverName, requestId)}`,
        { response: normalized },
      );
    } catch {
      // Runtime inbox acknowledgement is advisory.
    }
    return true;
  }

  /** Cancel a pending server elicitation. */
  cancelElicitation(serverName, requestId) {
    return this.respondElicitation(serverName, requestId, {
      action: "cancel",
    });
  }

  _awaitElicitationHandler(serverName, handler, request) {
    const name = String(serverName);
    const disconnectedResult = { kind: "disconnected" };
    let wasDisconnected = false;
    let signalDisconnect;
    const disconnected = new Promise((resolve) => {
      signalDisconnect = () => {
        wasDisconnected = true;
        resolve(disconnectedResult);
      };
    });
    let guards = this._elicitationDisconnectGuards.get(name);
    if (!guards) {
      guards = new Set();
      this._elicitationDisconnectGuards.set(name, guards);
    }
    guards.add(signalDisconnect);

    const handled = Promise.resolve()
      .then(() =>
        wasDisconnected ? disconnectedResult : handler({ ...request }),
      )
      .then(
        (value) =>
          value === disconnectedResult
            ? disconnectedResult
            : { kind: "response", value },
        (error) => ({ kind: "error", error }),
      );
    return Promise.race([handled, disconnected]).finally(() => {
      guards.delete(signalDisconnect);
      if (
        guards.size === 0 &&
        this._elicitationDisconnectGuards.get(name) === guards
      ) {
        this._elicitationDisconnectGuards.delete(name);
      }
    });
  }

  _cancelServerElicitations(serverName) {
    const name = String(serverName);
    const guards = this._elicitationDisconnectGuards.get(name);
    if (guards) {
      this._elicitationDisconnectGuards.delete(name);
      for (const signalDisconnect of [...guards]) signalDisconnect();
      guards.clear();
    }

    for (const pending of [...this._pendingElicitations.values()]) {
      if (String(pending.request?.server) !== name) continue;
      this.cancelElicitation(name, pending.request?.requestId);
    }

    for (const entry of this._urlElicitations.values()) {
      if (
        String(entry.server) !== name ||
        (entry.status !== "pending" && entry.status !== "accepted")
      ) {
        continue;
      }
      entry.status = "cancel";
      entry.completionNotified = false;
      for (const waiter of [...entry.waiters]) waiter(false);
      entry.waiters.clear();
    }
  }

  _elicitationKey(serverName, requestId) {
    return `${String(serverName)}:${String(requestId)}`;
  }

  _normalizeElicitationResponse(response, request = null) {
    const action = String(response?.action || "decline").toLowerCase();
    const safeAction = new Set(["accept", "decline", "cancel"]).has(action)
      ? action
      : "decline";
    const normalized = { action: safeAction };
    if (
      safeAction === "accept" &&
      request?.mode !== "url" &&
      response?.content !== undefined
    ) {
      normalized.content = response.content;
    }
    return normalized;
  }

  async _resolveElicitation(serverName, requestId, params = {}) {
    if (this.servers.get(String(serverName))?.statelessHttp)
      throw unsupportedStatelessClientRequest();
    if (this._activeElicitations >= this._maxConcurrentElicitations) {
      const request = normalizeMcpElicitationRequest(
        serverName,
        requestId,
        params,
      );
      this.emit("elicitation-deferred", {
        ...request,
        reason: "capacity_exceeded",
        wireAction: "decline",
      });
      return { action: "decline" };
    }
    this._activeElicitations += 1;
    try {
      return await this._resolveElicitationWithin(
        serverName,
        requestId,
        params,
      );
    } finally {
      this._activeElicitations -= 1;
    }
  }

  async _resolveElicitationWithin(serverName, requestId, params = {}) {
    const key = this._elicitationKey(serverName, requestId);
    const request = normalizeMcpElicitationRequest(
      serverName,
      requestId,
      params,
    );
    const negotiatedVersion = this.servers.get(
      String(serverName),
    )?.protocolVersion;
    if (
      request.mode === "url" &&
      negotiatedVersion &&
      !supportsUrlElicitationVersion(negotiatedVersion)
    ) {
      const error = new Error(
        `URL elicitation is unavailable under MCP ${negotiatedVersion}`,
      );
      error.code = "CC_MCP_ELICITATION_INVALID";
      throw error;
    }
    if (request.mode === "url") this._rememberUrlElicitation(request);
    try {
      this._runtimeProducer?.publish(
        {
          type: "mcp_elicitation",
          server: serverName,
          requestId,
          params: request,
        },
        { origin: "mcp", id: `mcp-elicitation:${key}` },
      );
    } catch (error) {
      this.emit("elicitation-error", { server: serverName, requestId, error });
      this._settleUrlElicitation(request, { action: "cancel" });
      return { action: "cancel" };
    }
    const contextSessionId = this._elicitationContext.getStore();
    const handler =
      (contextSessionId && this._elicitationHandlers.get(contextSessionId)) ||
      this._elicitationHandler;
    if (handler) {
      try {
        const outcome = await this._awaitElicitationHandler(
          serverName,
          handler,
          request,
        );
        if (outcome.kind === "disconnected") {
          const response = { action: "cancel" };
          this._settleUrlElicitation(request, response);
          try {
            this._runtimeProducer?.store.acknowledgeInbox(
              `mcp-elicitation:${key}`,
              { response },
            );
          } catch {
            // Runtime inbox acknowledgement is advisory.
          }
          return response;
        }
        if (outcome.kind === "error") throw outcome.error;
        const direct = outcome.value;
        if (
          direct !== undefined &&
          String(direct?.action || "").toLowerCase() !== "defer"
        ) {
          const response = this._normalizeElicitationResponse(direct, request);
          this._settleUrlElicitation(request, response);
          try {
            this._runtimeProducer?.store.acknowledgeInbox(
              `mcp-elicitation:${key}`,
              { response },
            );
          } catch {
            // Runtime inbox acknowledgement is advisory.
          }
          return response;
        }
      } catch (error) {
        this.emit("elicitation-error", {
          server: serverName,
          requestId,
          error,
        });
        this._settleUrlElicitation(request, { action: "cancel" });
        return { action: "cancel" };
      }
    }

    // An event-driven host may answer later through respondElicitation().
    // No handler/listener means fail closed with decline rather than leaving a
    // server request hanging indefinitely.
    if (this.listenerCount("elicitation-request") === 0) {
      try {
        this._runtimeProducer?.store.acknowledgeInbox(
          `mcp-elicitation:${key}`,
          { response: { action: "decline" } },
        );
      } catch {
        // Runtime inbox acknowledgement is advisory.
      }
      this._settleUrlElicitation(request, { action: "decline" });
      this.emit("elicitation-deferred", {
        ...request,
        reason: "no_interactive_host",
        wireAction: "decline",
      });
      return { action: "decline" };
    }
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this._pendingElicitations.delete(key);
        this.emit("elicitation-timeout", { server: serverName, requestId });
        this._settleUrlElicitation(request, { action: "cancel" });
        try {
          this._runtimeProducer?.store.fail(
            "inbox",
            `mcp-elicitation:${key}`,
            "elicitation timeout",
            { retryDelayMs: 0, maxAttempts: 1 },
          );
        } catch {
          // Runtime inbox timeout reporting is advisory.
        }
        resolve({ action: "cancel" });
      }, this._elicitationTimeoutMs);
      timeout.unref?.();
      this._pendingElicitations.set(key, {
        request,
        resolve: (response) => {
          clearTimeout(timeout);
          this._pendingElicitations.delete(key);
          const normalized = this._normalizeElicitationResponse(
            response,
            request,
          );
          this._settleUrlElicitation(request, normalized);
          resolve(normalized);
        },
      });
      this.emit("elicitation-request", {
        ...request,
        respond: (response) =>
          this.respondElicitation(serverName, requestId, response),
        cancel: () => this.cancelElicitation(serverName, requestId),
      });
    });
  }

  _rememberUrlElicitation(request) {
    const id = request?.elicitationId;
    if (!id) return;
    const existing = this._urlElicitations.get(id);
    if (existing) {
      const error = new Error("MCP URL elicitation id was already used");
      error.code = "CC_MCP_ELICITATION_ID_REUSED";
      throw error;
    }
    if (this._urlElicitations.size >= MCP_URL_ELICITATION_HISTORY_MAX_COUNT) {
      const error = new Error("MCP URL elicitation history is full");
      error.code = "CC_MCP_ELICITATION_HISTORY_FULL";
      throw error;
    }
    this._urlElicitations.set(id, {
      id,
      server: request.server,
      request,
      status: "pending",
      completionNotified: false,
      waiters: new Set(),
    });
  }

  _settleUrlElicitation(request, response) {
    if (request?.mode !== "url" || !request.elicitationId) return;
    const entry = this._urlElicitations.get(request.elicitationId);
    if (!entry || entry.status !== "pending") return;
    entry.status =
      response?.action === "accept"
        ? "accepted"
        : response?.action || "decline";
    if (entry.status === "accepted" && entry.completionNotified) {
      this._completeUrlElicitation(entry);
    }
    if (entry.status !== "accepted") {
      for (const waiter of entry.waiters) waiter(false);
      entry.waiters.clear();
    }
    this.emit("elicitation-url-response", {
      server: request.server,
      elicitationId: request.elicitationId,
      action: response?.action || "decline",
      url: request.url,
      urlHost: request.urlHost,
    });
  }

  _handleElicitationComplete(serverName, params = {}) {
    if (this.servers.get(String(serverName))?.statelessHttp) return false;
    const elicitationId = String(params.elicitationId || "");
    const entry = this._urlElicitations.get(elicitationId);
    if (!entry || entry.server !== String(serverName)) {
      return false;
    }
    if (entry.status === "completed") return false;
    if (entry.status === "pending") {
      // A fast out-of-band flow can finish while the host is still returning
      // its explicit consent result. Remember the notification, but do not
      // mark it complete until that consent has resolved to `accept`.
      entry.completionNotified = true;
      return true;
    }
    if (entry.status !== "accepted") return false;
    this._completeUrlElicitation(entry);
    return true;
  }

  _completeUrlElicitation(entry) {
    if (!entry || entry.status === "completed") return;
    entry.status = "completed";
    for (const waiter of entry.waiters) waiter(true);
    entry.waiters.clear();
    this.emit("elicitation-complete", {
      server: entry.server,
      elicitationId: entry.id,
    });
  }

  waitForElicitationCompletion(elicitationId, timeoutMs) {
    const entry = this._urlElicitations.get(String(elicitationId));
    if (!entry) return Promise.resolve(false);
    if (entry.status === "completed") return Promise.resolve(true);
    if (entry.status !== "accepted") return Promise.resolve(false);
    const waitMs =
      Number(timeoutMs) > 0 ? Number(timeoutMs) : this._elicitationTimeoutMs;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        entry.waiters.delete(finish);
        resolve(value);
      };
      const timer = setTimeout(() => finish(false), waitMs);
      entry.waiters.add(finish);
    });
  }

  /**
   * Set (or clear) the agent session id advertised to stdio MCP servers. Only
   * servers connected *after* this call see the new value; already-spawned
   * processes keep the env they were launched with.
   * @param {string|null|undefined} id
   */
  setSessionId(id) {
    this._sessionId = id != null && id !== "" ? String(id) : null;
    if (this.servers.size === 0) {
      this._lifecycleSessionId = this._sessionId || "default";
    }
  }

  lifecycleSnapshot(name) {
    return this._lifecycleAuthority.snapshot({
      name,
      sessionId: this._lifecycleSessionId,
    });
  }

  _transitionLifecycle(
    entry,
    phase,
    details = {},
    { tolerateFence = false } = {},
  ) {
    if (!entry?._lifecycleAttempt) return null;
    try {
      return this._lifecycleAuthority.transition(
        entry._lifecycleAttempt,
        phase,
        details,
      );
    } catch (error) {
      if (tolerateFence && error?.code === MCP_LIFECYCLE_ERROR_CODES.FENCED) {
        return null;
      }
      throw error;
    }
  }

  _registerLifecycleRpc(entry, requestId, method) {
    if (!entry?._lifecycleAttempt) return null;
    return this._lifecycleAuthority.registerRpc(
      entry._lifecycleAttempt,
      requestId,
      method,
    );
  }

  _settleLifecycleRpc(entry, requestId, outcome) {
    if (!entry?._lifecycleAttempt) return true;
    return this._lifecycleAuthority.settleRpc(
      entry._lifecycleAttempt,
      requestId,
      outcome,
    );
  }

  _staleLifecycleCallbackError() {
    const error = new Error(
      "MCP callback belongs to a stale lifecycle generation",
    );
    error.code = MCP_LIFECYCLE_ERROR_CODES.FENCED;
    return error;
  }

  _rejectUnexpectedLifecycleRpc(entry, requestId, reason) {
    if (!entry?._lifecycleAttempt) return false;
    return this._lifecycleAuthority.rejectUnexpectedRpc(
      entry._lifecycleAttempt,
      requestId,
      reason,
    );
  }

  _failLifecycle(entry, error) {
    try {
      return this._transitionLifecycle(
        entry,
        MCP_LIFECYCLE_PHASES.FAILED,
        { reasonCode: error?.code || "CC_MCP_TRANSPORT_FAILED" },
        { tolerateFence: true },
      );
    } catch (transitionError) {
      if (
        transitionError?.code === MCP_LIFECYCLE_ERROR_CODES.INVALID_TRANSITION
      ) {
        return null;
      }
      return null;
    }
  }

  /**
   * Current workspace roots in MCP wire shape (`file://` URIs). Falls back to
   * the process cwd when no explicit roots were configured, so every session
   * always advertises its working directory.
   * @returns {Array<{uri: string, name: string}>}
   */
  listRoots() {
    const dirs = this._roots || [process.cwd()];
    const roots = [];
    for (const dir of dirs) {
      try {
        roots.push({ uri: pathToFileURL(dir).href, name: dir });
      } catch {
        // An unconvertible path (bad injected value) is skipped, not fatal.
      }
    }
    return roots;
  }

  /**
   * Replace the advertised workspace roots and notify every connected server
   * (`notifications/roots/list_changed`) so it can re-query `roots/list`.
   * Call on working-directory changes (e.g. the REPL's /cd).
   * @param {string[]|null} dirs - absolute directories; null/[] = cwd default
   */
  setRoots(dirs) {
    const next =
      Array.isArray(dirs) && dirs.length > 0 ? dirs.map(String) : null;
    const changed = JSON.stringify(next) !== JSON.stringify(this._roots);
    this._roots = next;
    if (changed) this.notifyRootsListChanged();
  }

  /**
   * Broadcast `notifications/roots/list_changed` to every connected server.
   * Also for callers whose roots derive from process.cwd() (the default):
   * after a chdir the root LIST is different even though `_roots` (null =
   * "derive from cwd") did not change, so setRoots can't detect it.
   */
  notifyRootsListChanged() {
    for (const [name, entry] of this.servers) {
      if (entry.state !== ServerState.CONNECTED) continue;
      this._sendNotification(name, "notifications/roots/list_changed", {});
    }
  }

  /**
   * Environment a spawned stdio MCP server inherits to identify the agent it
   * runs under (Claude-Code 2.1.154 / 2.1.163 parity). `CLAUDECODE` (parity)
   * and `CHAINLESSCHAIN` (native) mark "launched by the agent"; the session id —
   * from the configured value or an ambient `CC_SESSION_ID` — lets a server
   * correlate its work to the run. `CLAUDE_CODE_SESSION_ID` mirrors
   * `CC_SESSION_ID` so servers written for Claude Code work unchanged.
   * @returns {Record<string,string>}
   */
  _agentIdentityEnv() {
    const env = { CLAUDECODE: "1", CHAINLESSCHAIN: "1" };
    const sid =
      this._sessionId ||
      process.env.CC_SESSION_ID ||
      process.env.CLAUDE_CODE_SESSION_ID ||
      null;
    if (sid) {
      env.CC_SESSION_ID = String(sid);
      env.CLAUDE_CODE_SESSION_ID = String(sid);
    }
    return env;
  }

  /**
   * Register a reconnector for a server: an async function that returns a
   * FRESH connection config (or null when the server can't be found anymore).
   * When a `callTool` on that server fails with a connection-shaped error,
   * the client re-resolves the config. An opt-in bridge may also reconnect
   * after an unknown tool outcome, without replaying that call.
   *
   * Used by the IDE bridge: a window reload / extension update restarts the
   * editor's MCP server on a new port with a new token, so the original
   * config is permanently dead but a lockfile re-scan finds the new one.
   */
  setReconnector(name, fn, options = {}) {
    if (typeof fn === "function") {
      this._reconnectors.set(name, fn);
      if (options.recoverUnknownOutcome === true) {
        this._unknownOutcomeRecovery.add(name);
      } else {
        this._unknownOutcomeRecovery.delete(name);
      }
    } else {
      this._reconnectors.delete(name);
      this._unknownOutcomeRecovery.delete(name);
    }
  }

  /** Return the opaque host authority used to resolve policy-bearing MCP cwd. */
  executionWorkspaceBinding() {
    return this._workspaceBinding;
  }

  async _connectionHeaders(name, config, transportKind) {
    const staticHeaders = { ...(config?.headers || {}) };
    if (!config?.headersHelper) return staticHeaders;
    if (
      !isHttpTransport(transportKind) &&
      !isWebSocketTransport(transportKind)
    ) {
      const error = new Error(
        `MCP headersHelper is only supported by HTTP, SSE, and WebSocket servers (server "${name}")`,
      );
      error.code = "CC_MCP_HEADERS_HELPER_TRANSPORT_INVALID";
      throw error;
    }
    const context = _deps.resolveMcpHeadersHelperContext(
      {
        ...config,
        serverName: name,
      },
      this._workspaceBinding
        ? { currentWorkspaceBinding: () => this._workspaceBinding }
        : undefined,
    );
    const dynamicHeaders = await _deps.runMcpHeadersHelper({
      command: config.headersHelper,
      cwd: context.cwd,
      pluginRoot: context.pluginRoot,
      execution: context.execution,
      serverName: name,
      serverUrl: config.url,
    });
    return mergeMcpHeaders(staticHeaders, dynamicHeaders);
  }

  async _refreshConnectionHeaders(name, entry) {
    if (!entry?.config?.headersHelper) return entry?.httpHeaders || {};
    const headers = await this._connectionHeaders(
      name,
      entry.config,
      entry.transportKind,
    );
    entry.httpHeaders = headers;
    return headers;
  }

  /**
   * Connect to an MCP server. Routes to stdio or HTTP transport based on
   * `config.transport` / `config.url` (see `inferTransport`).
   *
   * @param {string} name - Server name
   * @param {object} config - { command?, args?, env?, url?, transport? }
   */
  async connect(name, config, internalOptions = false) {
    if (this.servers.has(name)) {
      throw new Error(`Server "${name}" already connected`);
    }

    const internal =
      internalOptions && typeof internalOptions === "object"
        ? internalOptions
        : { authRetryUsed: internalOptions === true };
    const authRetryUsed = internal.authRetryUsed === true;
    if (config?.disabled === true || config?.enabled === false) {
      this._lifecycleAuthority.markDisabled({
        name,
        sessionId: this._lifecycleSessionId,
        config,
      });
      const error = new Error(`MCP server "${name}" is disabled`);
      error.code = MCP_LIFECYCLE_ERROR_CODES.DISABLED;
      throw error;
    }

    const transportKind = inferTransport(config);
    const requestedProtocolVersion = assertSupportedMcpProtocolVersion(
      config?.protocolVersion ?? this._protocolVersion,
    );
    const statelessHttp =
      requestedProtocolVersion === MCP_STATELESS_PROTOCOL_VERSION;
    if (statelessHttp && !["http", "https"].includes(transportKind)) {
      throw mcpTaskError(
        "CC_MCP_STATELESS_TRANSPORT_UNSUPPORTED",
        "MCP 2026-07-28 currently requires explicit Streamable HTTP configuration",
      );
    }
    let stdioExecutionApproval = null;
    let approvedStdioInvocation = null;
    if (transportKind === "stdio") {
      if (!config?.command) {
        throw new Error(
          `stdio transport requires a command (server "${name}")`,
        );
      }
      stdioExecutionApproval = _deps.consumeMcpStdioExecutionAuthority(
        config?.mcpStdioExecutionAuthority,
        { serverName: name, config },
      );
      approvedStdioInvocation = _deps.materializeApprovedMcpStdioInvocation(
        stdioExecutionApproval,
        { serverName: name, config },
      );
    }
    const {
      mcpStdioExecutionAuthority: _stdioExecutionAuthority,
      ...untrustedSourceConfig
    } = config;
    void _stdioExecutionAuthority;
    let sourceConfig = approvedStdioInvocation
      ? { ...untrustedSourceConfig, ...approvedStdioInvocation }
      : untrustedSourceConfig;
    let pluginWorkspaceRoot = null;
    let stdioExecutableIdentity = null;
    let stdioExecutableIdentityAuthority = null;
    let stdioExecutableEnvironment = null;
    let stdioExecutableWorkingDirectory = null;
    let stdioExecutableIdentityDigest = null;
    let stdioCapsuleSandboxExecutionContract = null;
    let stdioTrustedWorkingDirectory = null;
    let runtimeConfig = sourceConfig;
    if (transportKind === "stdio") {
      const sandboxContext = _deps.resolveMcpStdioSandboxContext({
        serverName: name,
        config: sourceConfig,
        workspaceBinding: this._workspaceBinding,
      });
      pluginWorkspaceRoot = sandboxContext.pluginWorkspaceRoot;
      stdioTrustedWorkingDirectory = sandboxContext.workingDirectory;
      if (sandboxContext.sandboxPolicy && sourceConfig.cwd) {
        _deps.verifyMcpStdioApprovedWorkingDirectory(
          stdioExecutionApproval,
          stdioTrustedWorkingDirectory,
        );
      }
      if (sandboxContext.sandboxPolicy) {
        sourceConfig = {
          ...sourceConfig,
          sandboxPolicy: sandboxContext.sandboxPolicy,
        };
      }
      const prepared = _deps.prepareMcpStdioExecutableIdentity({
        serverName: name,
        config: sourceConfig,
        approval: stdioExecutionApproval,
        cwd:
          stdioTrustedWorkingDirectory || pluginWorkspaceRoot || process.cwd(),
        env: { ...process.env, ...this._agentIdentityEnv() },
      });
      runtimeConfig = {
        ...sourceConfig,
        command: prepared.command,
        args: [...prepared.args],
      };
      stdioExecutableIdentity = prepared.identity;
      stdioExecutableIdentityAuthority = prepared.authority;
      stdioExecutableEnvironment = prepared.env;
      stdioExecutableWorkingDirectory = prepared.workingDirectory;
      stdioExecutableIdentityDigest = prepared.identityDigest;
      stdioCapsuleSandboxExecutionContract =
        prepared.sandboxExecutionContract || null;
      if (stdioCapsuleSandboxExecutionContract) {
        runtimeConfig = {
          ...runtimeConfig,
          sandboxPolicy: enforceMcpStdioCapsuleHostSandboxPolicy(
            sourceConfig.sandboxPolicy,
            {
              label: `MCP stdio server "${name}" capsule sandboxPolicy`,
            },
          ),
        };
      }
    }
    const lifecycleAttempt =
      internal.lifecycleAttempt ||
      this._lifecycleAuthority.beginConnection({
        name,
        sessionId: this._lifecycleSessionId,
        config: sourceConfig,
        reconnect: internal.reconnect === true,
        explicitEnable: !internal.startupSignal,
      });
    this._lifecycleAttempts.set(name, lifecycleAttempt);
    let tlsMaterial = null;
    let connectionHeaders;
    try {
      if (sourceConfig.tls != null) {
        // Source provenance is enforced before header helpers, dispatcher
        // creation, or any transport work. `configScope` alone is not trusted:
        // the TLS object must carry the opaque managed-loader provenance too.
        assertManagedMcpTlsConfig(sourceConfig.tls, {
          configScope: sourceConfig.configScope,
        });
        if (transportKind !== "https" && transportKind !== "wss") {
          throw mcpTransportError(
            "CC_MCP_TLS_TRANSPORT_REQUIRED",
            `MCP TLS configuration requires https or wss (server "${name}")`,
            { transport: transportKind, url: sourceConfig.url },
          );
        }
        tlsMaterial = _deps.loadMcpTlsMaterial(sourceConfig.tls, {
          configScope: sourceConfig.configScope,
        });
      }
      connectionHeaders = await this._connectionHeaders(
        name,
        sourceConfig,
        transportKind,
      );
      internal.startupSignal?.throwIfAborted();
    } catch (error) {
      this._failLifecycle({ _lifecycleAttempt: lifecycleAttempt }, error);
      throw error;
    }
    config = { ...runtimeConfig, headers: connectionHeaders };
    const entry = {
      // Keep the source config (static headers + helper command) so every
      // reconnect can execute the helper afresh instead of reusing credentials.
      config: sourceConfig,
      _startupSignal: internal.startupSignal,
      transportKind,
      state: ServerState.CONNECTING,
      process: null,
      socket: null,
      httpUrl: null,
      httpHeaders: connectionHeaders,
      httpSessionId: null,
      protocolVersion: statelessHttp ? MCP_STATELESS_PROTOCOL_VERSION : null,
      statelessHttp,
      _httpMessageStream: null,
      _httpRequestControllers: new Set(),
      _httpDiscardControllers: new Set(),
      _httpDiscardStopping: false,
      _httpDispatcher: null,
      _tlsIdentityDigest: tlsMaterial?.identityDigest || null,
      _disconnectPromise: null,
      _webSocketPayloadError: null,
      _webSocketInboundError: null,
      _inboundTrafficBudget: null,
      _toolMetadataBytes: 0,
      _stdioExecutionApproval: stdioExecutionApproval,
      _stdioExecutableIdentity: stdioExecutableIdentity,
      _lifecycleAttempt: lifecycleAttempt,
      tools: [],
      resources: [],
      resourceTemplates: [],
      prompts: [],
      resourceSubscriptions: new Set(),
      _pending: new Map(),
      _buffer: "",
      _bufferBytes: 0,
      _stdioFrameError: null,
      _malformedFrameBytes: 0,
      _malformedFrameCount: 0,
      _stderrBytes: 0,
      _stderrNotified: false,
      // Per-connection streaming decoder so a multi-byte UTF-8 character (e.g.
      // a 3-byte Chinese char) split across two stdout chunks is
      // reassembled instead of corrupted into U+FFFD. Decoding each chunk
      // independently (data.toString("utf8")) would mangle a split character.
      _decoder: new TextDecoder("utf-8"),
    };

    const rejectPending = (error) => {
      const cause =
        error instanceof Error
          ? error
          : new Error(String(error || "MCP transport closed"));
      for (const [, pending] of entry._pending) {
        if (pending.timeout) clearTimeout(pending.timeout);
        try {
          pending.reject(cause);
        } catch {
          // already settled
        }
      }
      entry._pending.clear();
    };
    entry._rejectPending = rejectPending;

    this.servers.set(name, entry);

    try {
      if (isHttpTransport(transportKind)) {
        if (!config.url) {
          throw new Error(`HTTP transport requires a url (server "${name}")`);
        }
        entry.httpUrl = config.url;
        entry.httpHeaders = connectionHeaders;
        entry._httpDispatcher = tlsMaterial
          ? _deps.createMcpTlsDispatcher(tlsMaterial)
          : null;
      } else if (isWebSocketTransport(transportKind)) {
        if (!config.url) {
          throw mcpTransportError(
            "CC_MCP_WS_URL_REQUIRED",
            `WebSocket transport requires a url (server "${name}")`,
            { transport: transportKind },
          );
        }
        let endpoint;
        try {
          endpoint = new URL(config.url);
        } catch {
          throw mcpTransportError(
            "CC_MCP_WS_INVALID_URL",
            `Invalid WebSocket URL for server "${name}": ${redactMcpUrl(config.url)}`,
            { transport: transportKind, url: config.url },
          );
        }
        if (endpoint.protocol !== `${transportKind}:`) {
          throw mcpTransportError(
            "CC_MCP_WS_SCHEME_MISMATCH",
            `MCP transport "${transportKind}" requires a ${transportKind}:// URL (server "${name}")`,
            { transport: transportKind, url: config.url },
          );
        }
        if (endpoint.username || endpoint.password) {
          throw mcpTransportError(
            "CC_MCP_WS_URL_CREDENTIALS_FORBIDDEN",
            `WebSocket credentials must use headers or OAuth (server "${name}")`,
            { transport: transportKind, url: config.url },
          );
        }

        const connectTimeoutMs = Number.isFinite(config.connectTimeoutMs)
          ? Math.max(1, config.connectTimeoutMs)
          : WEBSOCKET_CONNECT_TIMEOUT_MS;
        const maxPayload = webSocketPayloadLimit(config.maxPayloadBytes);
        const Socket = _deps.WebSocket;
        const socket = new Socket(config.url, {
          headers: { ...(config.headers || {}) },
          handshakeTimeout: connectTimeoutMs,
          maxPayload,
          followRedirects: config.followRedirects === true,
          ...(transportKind === "wss" && config.rejectUnauthorized === false
            ? { rejectUnauthorized: false }
            : {}),
          ...(tlsMaterial?.connectOptions || {}),
        });
        entry.socket = socket;

        const recordPayloadFailure = (closeCode = 1009) => {
          if (entry._webSocketPayloadError) {
            return entry._webSocketPayloadError;
          }
          const error = mcpWebSocketPayloadTooLargeError(name, {
            transport: transportKind,
            url: config.url,
            limitBytes: maxPayload,
            closeCode,
          });
          entry._webSocketPayloadError = error;
          entry.state = ServerState.ERROR;
          this._failLifecycle(entry, error);
          rejectPending(error);
          this._cancelServerElicitations(name);
          this.emit("server-error", {
            name,
            error: error.message,
            code: error.code,
            closeCode: error.closeCode,
            limitBytes: error.limitBytes,
          });
          if (socket.readyState === 1) {
            try {
              socket.close(1009, "payload too large");
            } catch {
              socket.terminate?.();
            }
          }
          return error;
        };
        const recordInboundFailure = (error) => {
          if (entry._webSocketInboundError) {
            return entry._webSocketInboundError;
          }
          entry._webSocketInboundError = error;
          entry.state = ServerState.ERROR;
          this._failLifecycle(entry, error);
          rejectPending(error);
          this._cancelServerElicitations(name);
          this.emit("server-error", {
            name,
            error: error.message,
            code: error.code,
            ...(error.limitBytes != null
              ? { limitBytes: error.limitBytes }
              : {}),
            ...(error.limitMessages != null
              ? { limitMessages: error.limitMessages }
              : {}),
            ...(error.limitDepth != null
              ? { limitDepth: error.limitDepth }
              : {}),
            ...(error.limitNodes != null
              ? { limitNodes: error.limitNodes }
              : {}),
            ...(error.windowMs != null ? { windowMs: error.windowMs } : {}),
          });
          if (socket.readyState === 1) {
            try {
              socket.close(1008, "inbound budget exceeded");
            } catch {
              socket.terminate?.();
            }
          }
          return error;
        };

        await new Promise((resolve, reject) => {
          let settled = false;
          const finish = (fn, value) => {
            if (settled) return;
            settled = true;
            socket.off("open", onOpen);
            socket.off("error", onError);
            socket.off("unexpected-response", onUnexpectedResponse);
            fn(value);
          };
          const onOpen = () => finish(resolve);
          const onError = (cause) =>
            finish(
              reject,
              mcpTransportError(
                "CC_MCP_WS_CONNECT_FAILED",
                `WebSocket connection failed for server "${name}": ${cause?.message || cause}`,
                { transport: transportKind, url: config.url },
              ),
            );
          const onUnexpectedResponse = (_request, response) =>
            finish(
              reject,
              mcpTransportError(
                "CC_MCP_WS_HANDSHAKE_REJECTED",
                `WebSocket handshake failed for server "${name}": HTTP ${response?.statusCode || "unknown"}`,
                {
                  transport: transportKind,
                  url: config.url,
                  status: response?.statusCode,
                },
              ),
            );
          socket.once("open", onOpen);
          socket.once("error", onError);
          socket.once("unexpected-response", onUnexpectedResponse);
        });

        socket.on("message", (data, isBinary) => {
          if (entry._webSocketInboundError) return;
          if (isBinary) {
            const error = mcpTransportError(
              "CC_MCP_WS_BINARY_MESSAGE",
              `MCP server "${name}" sent a binary WebSocket message; JSON text is required`,
              { transport: transportKind, url: config.url },
            );
            entry.state = ServerState.ERROR;
            this._failLifecycle(entry, error);
            rejectPending(error);
            this._cancelServerElicitations(name);
            this.emit("server-error", {
              name,
              error: error.message,
              code: error.code,
            });
            socket.close(1003, "JSON text required");
            return;
          }
          const inboundBytes =
            typeof data === "string"
              ? Buffer.byteLength(data, "utf8")
              : Number.isFinite(data?.byteLength)
                ? data.byteLength
                : Buffer.byteLength(String(data || ""), "utf8");
          const inboundError = recordMcpInboundTraffic(
            name,
            entry,
            inboundBytes,
          );
          if (inboundError) {
            recordInboundFailure(inboundError);
            return;
          }
          try {
            const message = parseMcpJson(String(data), name, entry);
            if (
              !message ||
              Array.isArray(message) ||
              typeof message !== "object"
            ) {
              throw new Error("expected one JSON-RPC object");
            }
            this._handleMessage(name, message, entry);
          } catch (cause) {
            if (isMcpJsonBudgetError(cause)) {
              recordInboundFailure(cause);
              return;
            }
            const error = mcpTransportError(
              "CC_MCP_WS_INVALID_MESSAGE",
              "MCP WebSocket server sent an invalid JSON-RPC message",
              { transport: transportKind, url: config.url },
            );
            entry.state = ServerState.ERROR;
            this._failLifecycle(entry, error);
            rejectPending(error);
            this._cancelServerElicitations(name);
            this.emit("server-error", {
              name,
              code: error.code,
              error: error.message,
            });
            socket.close(1007, "Invalid JSON-RPC message");
          }
        });
        socket.on("close", (code) => {
          const closeCode =
            Number.isInteger(code) && code >= 0 && code <= 65535 ? code : null;
          // Only a local ws payload error proves that this client rejected an
          // inbound message over its host cap. A peer can send close 1009 when
          // it rejected our outbound data, or for any private policy reason;
          // the code alone does not establish direction or local limit breach.
          const payloadError = entry._webSocketPayloadError;
          const inboundError = entry._webSocketInboundError;
          if (inboundError) {
            entry.state = ServerState.ERROR;
            this._failLifecycle(entry, inboundError);
            rejectPending(inboundError);
            this._cancelServerElicitations(name);
            this.emit("server-disconnected", {
              name,
              code: closeCode,
              reason: "inbound_budget_exceeded",
              errorCode: inboundError.code,
              ...(inboundError.limitBytes != null
                ? { limitBytes: inboundError.limitBytes }
                : {}),
              ...(inboundError.limitMessages != null
                ? { limitMessages: inboundError.limitMessages }
                : {}),
              ...(inboundError.limitDepth != null
                ? { limitDepth: inboundError.limitDepth }
                : {}),
              ...(inboundError.limitNodes != null
                ? { limitNodes: inboundError.limitNodes }
                : {}),
              ...(inboundError.windowMs != null
                ? { windowMs: inboundError.windowMs }
                : {}),
            });
            return;
          }
          if (payloadError) {
            entry.state = ServerState.ERROR;
            this._failLifecycle(entry, payloadError);
            rejectPending(payloadError);
            this._cancelServerElicitations(name);
            this.emit("server-disconnected", {
              name,
              code: closeCode,
              reason: "payload too large",
              errorCode: payloadError.code,
              limitBytes: payloadError.limitBytes,
            });
            return;
          }
          entry.state = ServerState.DISCONNECTED;
          const dispatched = entry._pending.size > 0;
          const error = mcpTransportError(
            "CC_MCP_WS_CLOSED",
            `MCP WebSocket server "${name}" disconnected (code ${closeCode ?? "unknown"})`,
            {
              transport: transportKind,
              url: config.url,
              closeCode,
              dispatched,
              outcomeUnknown: dispatched,
            },
          );
          this._failLifecycle(entry, error);
          rejectPending(error);
          this._cancelServerElicitations(name);
          this.emit("server-disconnected", {
            name,
            code: closeCode,
            reason: "peer_closed",
            errorCode: error.code,
          });
        });
        socket.on("error", (cause) => {
          if (entry._webSocketInboundError) return;
          if (isWebSocketPayloadError(cause)) {
            recordPayloadFailure(1009);
            return;
          }
          entry.state = ServerState.ERROR;
          const dispatched = entry._pending.size > 0;
          const error = mcpTransportError(
            "CC_MCP_WS_ERROR",
            `MCP WebSocket transport failed for server "${name}"`,
            {
              transport: transportKind,
              url: config.url,
              dispatched,
              outcomeUnknown: dispatched,
            },
          );
          this._failLifecycle(entry, error);
          rejectPending(error);
          this._cancelServerElicitations(name);
          this.emit("server-error", {
            name,
            error: error.message,
            code: error.code,
          });
        });
      } else if (transportKind === "stdio") {
        if (!config.command) {
          throw new Error(
            `stdio transport requires a command (server "${name}")`,
          );
        }
        const isPlugin = config.origin === "plugin:mcp";
        const spawnOptions = {
          cwd:
            stdioExecutableWorkingDirectory ||
            stdioTrustedWorkingDirectory ||
            pluginWorkspaceRoot ||
            process.cwd(),
          stdio: ["pipe", "pipe", "pipe"],
          // process.env < agent identity (CLAUDECODE / session id) < the
          // server's own config.env, so an explicit per-server override wins.
          env: stdioExecutableEnvironment || {
            ...process.env,
            ...this._agentIdentityEnv(),
            ...(config.env || {}),
          },
          origin: config.origin || `mcp:server:${name}`,
          policy: config.policy || "allow",
          scope: config.scope || "mcp",
          shell: false,
          windowsHide: true,
          // POSIX owns an independent process group. Windows requires the
          // Broker's Job Object boundary so an unexpectedly exiting MCP root
          // cannot orphan grandchildren before taskkill can enumerate them.
          detached: process.platform !== "win32",
          ...(stdioCapsuleSandboxExecutionContract
            ? {
                requiredBoundaries: MCP_STDIO_CAPSULE_REQUIRED_BOUNDARIES,
              }
            : process.platform === "win32"
              ? { requiredBoundaries: ["process-tree"] }
              : {}),
          pluginId: config.pluginId,
          pluginVersion: config.pluginVersion,
          pluginSource: config.pluginSource,
          ...(config.sandboxPolicy
            ? { sandboxPolicy: config.sandboxPolicy }
            : {}),
          mcpStdioExecutableIdentityAuthority: stdioExecutableIdentityAuthority,
          mcpStdioExecutableIdentityDigest: stdioExecutableIdentityDigest,
        };
        const sandboxExecutionContract =
          stdioCapsuleSandboxExecutionContract ||
          (!isPlugin || pluginWorkspaceRoot
            ? executionBroker.issueLinuxWorkspaceSandboxExecutionContract(
                config.command,
                config.args || [],
                { ...spawnOptions, detached: false },
                stdioExecutableWorkingDirectory ||
                  stdioTrustedWorkingDirectory ||
                  pluginWorkspaceRoot ||
                  process.cwd(),
              )
            : null);
        const effectiveRuntimeSandboxBoundaries = new Set([
          ...(spawnOptions.requiredBoundaries || []),
          ...(config.sandboxPolicy?.requiredBoundaries || []),
        ]);
        const capsuleUsesLinuxProcessTreeSandbox =
          Boolean(stdioCapsuleSandboxExecutionContract) &&
          process.platform === "linux" &&
          MCP_STDIO_CAPSULE_REQUIRED_BOUNDARIES.every((boundary) =>
            effectiveRuntimeSandboxBoundaries.has(boundary),
          );
        const capsuleUsesMacProcessTreeSandbox =
          Boolean(stdioCapsuleSandboxExecutionContract) &&
          process.platform === "darwin" &&
          MCP_STDIO_CAPSULE_REQUIRED_BOUNDARIES.every((boundary) =>
            effectiveRuntimeSandboxBoundaries.has(boundary),
          );
        const capsuleUsesPosixProcessGroup =
          Boolean(stdioCapsuleSandboxExecutionContract) &&
          process.platform !== "win32" &&
          !capsuleUsesLinuxProcessTreeSandbox &&
          !capsuleUsesMacProcessTreeSandbox;
        const launchOptions = {
          ...spawnOptions,
          detached:
            sandboxExecutionContract && !capsuleUsesPosixProcessGroup
              ? false
              : spawnOptions.detached,
          ...(sandboxExecutionContract ? { sandboxExecutionContract } : {}),
        };
        const proc = _deps.spawn(config.command, config.args || [], {
          ...launchOptions,
        });

        entry.process = proc;
        entry._stdioTreeMode =
          (sandboxExecutionContract && !capsuleUsesPosixProcessGroup) ||
          (process.platform === "win32" && proc?.sandboxReady?.then)
            ? "sandbox"
            : process.platform === "win32"
              ? "windows-tree"
              : "posix-group";

        proc.stdout.on("data", (data) => {
          this._handleData(
            name,
            typeof data === "string"
              ? data
              : entry._decoder.decode(data, { stream: true }),
            entry,
          );
        });

        proc.stderr.on("data", (data) => {
          this._handleStdioStderr(name, data);
        });

        // If the server process dies with requests in flight, reject them
        // immediately with a clear error instead of letting each hang until its
        // 30s timeout (fail-fast on a crashed/exited MCP server).
        const failPending = (errMsg) => {
          for (const [, pending] of entry._pending) {
            if (pending.timeout) clearTimeout(pending.timeout);
            try {
              pending.reject(new Error(errMsg));
            } catch {
              // already settled — ignore
            }
          }
          entry._pending.clear();
        };

        proc.on("close", (code) => {
          // Preserve a host-detected fatal framing state after the process kill
          // it initiated; a subsequent close event must not downgrade ERROR to
          // an ordinary peer disconnect.
          if (!entry._stdioFrameError) {
            entry.state = ServerState.DISCONNECTED;
          }
          this._failLifecycle(entry, { code: "CC_MCP_STDIO_EXIT" });
          failPending(
            `MCP server "${name}" process exited (code ${code}) before responding`,
          );
          this._cancelServerElicitations(name);
          this.emit("server-disconnected", { name, code });
          // The root may exit while leaving descendants alive. A Broker-owned
          // namespace/Job close is already a tree fence; an unmanaged POSIX
          // process group is still signalled and probed by the same bounded
          // retirement path used by disconnect().
          void retireStdioEntryProcess(entry, { alreadyClosed: true }).then(
            (cleanup) => {
              if (cleanup?.verifiable && !cleanup.confirmed) {
                entry.state = ServerState.ERROR;
                const cleanupError = mcpStdioCleanupError(name, cleanup);
                this._failLifecycle(entry, cleanupError);
                this.emit("server-error", {
                  name,
                  error: cleanupError.message,
                  code: cleanupError.code,
                });
              }
            },
            () => {
              // The production terminator is total. Keep a rejection from a
              // test-injected dependency from becoming an unhandled promise.
            },
          );
        });

        proc.on("error", (err) => {
          entry.state = ServerState.ERROR;
          this._failLifecycle(entry, err);
          failPending(`MCP server "${name}" process error: ${err.message}`);
          this._cancelServerElicitations(name);
          this.emit("server-error", { name, error: err.message });
        });

        // Writing to a stdio server that closed its stdin read end (or died
        // mid-write) makes the stdin pipe emit an asynchronous 'error' (EPIPE).
        // An 'error' event with no listener is an uncaught exception in Node and
        // would CRASH the whole CLI — and the try/catch around stdin.write only
        // catches synchronous throws, not this async event. Handle it: drain
        // in-flight requests and surface it, mirroring the process 'error' path.
        if (proc.stdin && typeof proc.stdin.on === "function") {
          proc.stdin.on("error", (err) => {
            entry.state = ServerState.ERROR;
            this._failLifecycle(entry, err);
            failPending(`MCP server "${name}" stdin error: ${err.message}`);
            this._cancelServerElicitations(name);
            this.emit("server-error", { name, error: err.message });
          });
        }
      } else {
        throw new Error(
          `transport "${transportKind}" is not supported by this client`,
        );
      }

      // Initialize MCP protocol (retried on transient network errors).
      this._transitionLifecycle(entry, MCP_LIFECYCLE_PHASES.INITIALIZING, {
        tlsIdentityDigest: entry._tlsIdentityDigest,
      });
      const initResult = await this._requestWithRetry(
        name,
        statelessHttp ? "server/discover" : "initialize",
        statelessHttp
          ? {}
          : {
              protocolVersion: requestedProtocolVersion,
              capabilities: {
                tools: {},
                resources: {},
                prompts: {},
                elicitation: supportsUrlElicitationVersion(
                  requestedProtocolVersion,
                )
                  ? { form: {}, url: {} }
                  : { form: {} },
                // Client-side roots capability: servers may request roots/list and
                // subscribe to list_changed notifications (Claude-Code 2.1.203).
                roots: { listChanged: true },
              },
              clientInfo: { name: "chainlesschain-cli", version: "0.37.9" },
            },
      );

      if (statelessHttp) {
        if (
          !Array.isArray(initResult?.supportedVersions) ||
          !initResult.supportedVersions.includes(MCP_STATELESS_PROTOCOL_VERSION)
        ) {
          throw mcpTaskError(
            "CC_MCP_PROTOCOL_VERSION_UNSUPPORTED",
            "MCP discovery did not confirm the requested protocol",
          );
        }
      } else {
        entry.protocolVersion = assertSupportedMcpProtocolVersion(
          initResult?.protocolVersion,
        );
        if (entry.protocolVersion === MCP_STATELESS_PROTOCOL_VERSION) {
          throw mcpTaskError(
            "CC_MCP_PROTOCOL_VERSION_UNSUPPORTED",
            "MCP stateless protocol requires explicit discovery; initialization cannot upgrade it",
          );
        }
      }
      this._transitionLifecycle(entry, MCP_LIFECYCLE_PHASES.DISCOVERING, {
        tlsIdentityDigest: entry._tlsIdentityDigest,
      });
      // Send initialized notification
      if (!statelessHttp)
        this._sendNotification(name, "notifications/initialized", {});

      entry.state = ServerState.CONNECTED;
      entry.serverInfo =
        (statelessHttp
          ? initResult?._meta?.["io.modelcontextprotocol/serverInfo"]
          : initResult?.serverInfo) || {};
      entry.capabilities = initResult?.capabilities || {};
      // Optional top-level usage instructions from the server's initialize
      // response (previously discarded). Surfaced by tool search so a deferred
      // server's guidance still reaches the model on demand.
      entry.instructions =
        typeof initResult?.instructions === "string"
          ? initResult.instructions
          : null;

      const cachePolicy = internal.startupSignal
        ? { enabled: false }
        : discoveryCachePolicy(entry.config);
      const cacheKey = discoveryCacheKey(name, entry);
      const cached = cachePolicy.enabled
        ? this._discoveryCache.get(cacheKey) || null
        : null;
      const now = Date.now();
      const capabilitiesSignature = discoveryCapabilitiesSignature(
        entry.capabilities,
      );
      const cacheCompatible =
        cached?.capabilitiesSignature === capabilitiesSignature;
      const cacheAgeMs = cacheCompatible
        ? Math.max(0, now - cached.savedAt)
        : 0;
      entry._discoveryCacheKey = cachePolicy.enabled ? cacheKey : null;

      if (cacheCompatible && cacheAgeMs <= cachePolicy.ttlMs) {
        this._replaceToolInventory(name, entry, cached.tools);
        applyDiscoveryCache(entry, cached);
        entry.discoveryCache = { state: "fresh", ageMs: cacheAgeMs };
        this.emit("server-discovery-cache", {
          name,
          state: "fresh",
          ageMs: cacheAgeMs,
        });
      } else {
        // Fetch available tools. Per MCP a server advertises a `tools`
        // capability in its initialize response; if it does and tools/list
        // fails, that is a genuine fetch failure we must surface. A server that
        // did not advertise tools simply has none, so a failure stays quiet.
        entry.tools = [];
        entry.toolsError = null;
        const advertisesTools =
          entry.capabilities && entry.capabilities.tools !== undefined;
        let toolsDiscoveryFailed = false;
        try {
          const toolsResult = await this._requestWithRetry(
            name,
            "tools/list",
            {},
          );
          this._replaceToolInventory(name, entry, toolsResult?.tools || []);
        } catch (err) {
          if (isMcpFatalDiscoveryError(err)) throw err;
          entry._toolInventoryReady = true;
          if (advertisesTools) {
            toolsDiscoveryFailed = true;
            entry.toolsError = err?.message || String(err);
            entry._toolDiscoveryFailure = err?.discoveryFailure;
          }
          // else: server did not advertise tools — legitimately none.
        }

        // Fetch available resources
        try {
          const resourcesResult = await this._sendRequest(
            name,
            "resources/list",
            {},
          );
          entry.resources = resourcesResult?.resources || [];
        } catch (error) {
          if (isMcpFatalDiscoveryError(error)) throw error;
          // Server may not support resources
        }

        // Resource templates are optional even when resources are supported.
        try {
          const templatesResult = await this._sendRequest(
            name,
            "resources/templates/list",
            {},
          );
          entry.resourceTemplates = templatesResult?.resourceTemplates || [];
        } catch (error) {
          if (isMcpFatalDiscoveryError(error)) throw error;
          // Server may not support resource templates.
        }

        // Fetch available prompts (server-provided slash commands)
        try {
          const promptsResult = await this._sendRequest(
            name,
            "prompts/list",
            {},
          );
          entry.prompts = promptsResult?.prompts || [];
        } catch (error) {
          if (isMcpFatalDiscoveryError(error)) throw error;
          // Server may not support prompts
        }

        const staleUsable =
          cacheCompatible &&
          cacheAgeMs <= cachePolicy.maxStaleMs &&
          cached.strikes < cachePolicy.maxStrikes;
        if (toolsDiscoveryFailed && staleUsable) {
          cached.strikes += 1;
          cached.lastFailureAt = now;
          this._replaceToolInventory(name, entry, cached.tools);
          applyDiscoveryCache(entry, cached);
          entry.discoveryCache = {
            state: "stale",
            ageMs: cacheAgeMs,
            strikes: cached.strikes,
          };
          this.emit("server-discovery-cache", {
            name,
            state: "stale",
            ageMs: cacheAgeMs,
            strikes: cached.strikes,
          });
        } else if (cachePolicy.enabled && !toolsDiscoveryFailed) {
          this._discoveryCache.set(cacheKey, {
            savedAt: now,
            strikes: 0,
            capabilitiesSignature,
            tools: cloneDiscoveryList(entry.tools),
            resources: cloneDiscoveryList(entry.resources),
            resourceTemplates: cloneDiscoveryList(entry.resourceTemplates),
            prompts: cloneDiscoveryList(entry.prompts),
          });
          entry.discoveryCache = { state: "miss", ageMs: null };
        }
      }

      // Desired v2 subscriptions belong to the logical authority, not a
      // transport object. Restore them after initialize + capability discovery
      // so both hot reconnect and process restart preserve live updates.
      for (const uri of this._lifecycleAuthority.desiredSubscriptions(
        lifecycleAttempt,
      )) {
        await this._sendRequest(name, "resources/subscribe", { uri });
        entry.resourceSubscriptions.add(uri);
        let desired = this._resourceSubscriptions.get(name);
        if (!desired) {
          desired = new Set();
          this._resourceSubscriptions.set(name, desired);
        }
        desired.add(uri);
      }

      internal.startupSignal?.throwIfAborted();
      entry._startupSignal = null;
      this._transitionLifecycle(entry, MCP_LIFECYCLE_PHASES.READY, {
        tlsIdentityDigest: entry._tlsIdentityDigest,
      });

      this.emit("server-connected", {
        name,
        tools: entry.tools.length,
        toolsError: entry.toolsError,
      });
      if (
        entry.httpUrl &&
        !entry.statelessHttp &&
        (this._elicitationHandler || this._elicitationHandlers.size > 0)
      ) {
        this._ensureHttpMessageStream(name);
      }
      return {
        name,
        state: entry.state,
        tools: entry.tools,
        toolsError: entry.toolsError,
        resources: entry.resources,
        resourceTemplates: entry.resourceTemplates,
        prompts: entry.prompts,
        serverInfo: entry.serverInfo,
        instructions: entry.instructions,
      };
    } catch (err) {
      entry.state = ServerState.ERROR;
      try {
        this._transitionLifecycle(
          entry,
          MCP_LIFECYCLE_PHASES.FAILED,
          { reasonCode: err?.code || "CC_MCP_CONNECTION_FAILED" },
          { tolerateFence: true },
        );
      } catch {
        // The original transport/protocol failure remains authoritative.
      }
      this._cancelServerElicitations(name);
      // The initialize notification is fire-and-forget. If later capability
      // discovery fails, connect() deletes this entry without going through
      // disconnect(), so explicitly reap any response-discard request first.
      entry._httpDiscardStopping = true;
      _abortHttpRequests(entry);
      _abortHttpDiscardRequests(entry);
      // A stdio child spawned above but failed to initialize (handshake
      // timeout / broken pipe / non-MCP command) would otherwise leak: we
      // delete the entry from `this.servers` below, so disconnect() can never
      // reach it, and an alive-but-unresponsive process fires neither `close`
      // nor `error` — it would run orphaned with its stdio listeners bound for
      // the lifetime of the CLI. Retire the owned tree on the way out without
      // masking the original connect error.
      if (entry.process) {
        let cleanup = null;
        try {
          cleanup = await retireStdioEntryProcess(entry, {
            alreadyClosed:
              entry.process.exitCode !== null &&
              entry.process.exitCode !== undefined,
          });
        } catch {
          // Preserve the original connection failure if a test-injected
          // cleanup dependency rejects. The production terminator is total.
        }
        if (
          cleanup &&
          err !== null &&
          (typeof err === "object" || typeof err === "function")
        ) {
          err.processTreeCleanup = cleanup;
        }
        try {
          entry.process.stdout?.removeAllListeners();
          entry.process.stderr?.removeAllListeners();
          entry.process.stdin?.removeAllListeners?.();
          entry.process.removeAllListeners();
        } catch {
          // teardown is best-effort — the connect error is what matters
        }
      }
      if (entry.socket) {
        try {
          entry.socket.removeAllListeners();
          // ws emits an asynchronous error when terminate() races a rejected
          // opening handshake. Keep a sink installed after removing the
          // connection listeners so teardown cannot become an uncaught error.
          entry.socket.on?.("error", () => {});
          entry.socket.terminate?.();
        } catch {
          // teardown is best-effort
        }
      }
      try {
        await _deps.closeMcpTlsDispatcher(entry._httpDispatcher);
      } catch {
        // Preserve the connection failure; dispatcher cleanup is best-effort.
      }
      entry._httpDispatcher = null;
      this._releaseToolInventory(entry);
      if (this.servers.get(name) === entry) this.servers.delete(name);
      if (
        !authRetryUsed &&
        !internal.startupSignal &&
        sourceConfig.headersHelper &&
        isMcpAuthenticationError(err)
      ) {
        // A helper is intentionally uncached. One authentication rejection may
        // mean its short-lived token expired between generation and initialize;
        // execute it once more and retry the connection exactly once.
        return this.connect(name, sourceConfig, {
          authRetryUsed: true,
          reconnect: true,
        });
      }
      throw err;
    }
  }

  /**
   * Disconnect from an MCP server.
   */
  disconnect(name, options = {}) {
    if (options.preserveResourceSubscriptions !== true) {
      this._resourceSubscriptions.delete(name);
    }
    const entry = this.servers.get(name);
    const lifecycleAttempt =
      entry?._lifecycleAttempt || this._lifecycleAttempts.get(name) || null;
    if (!entry) {
      this._cancelServerElicitations(name);
      if (options.preserveResourceSubscriptions !== true && lifecycleAttempt) {
        try {
          this._lifecycleAuthority.clearSubscriptions(lifecycleAttempt);
          const snapshot = this._lifecycleAuthority.snapshot({
            name,
            sessionId: this._lifecycleSessionId,
          });
          if (
            snapshot &&
            snapshot.phase !== MCP_LIFECYCLE_PHASES.IDLE &&
            snapshot.phase !== MCP_LIFECYCLE_PHASES.DISABLED
          ) {
            this._lifecycleAuthority.transition(
              lifecycleAttempt,
              MCP_LIFECYCLE_PHASES.DISCONNECTING,
            );
            this._lifecycleAuthority.transition(
              lifecycleAttempt,
              MCP_LIFECYCLE_PHASES.IDLE,
            );
          }
        } catch (error) {
          if (error?.code !== MCP_LIFECYCLE_ERROR_CODES.FENCED) {
            return Promise.reject(error);
          }
        } finally {
          if (this._lifecycleAttempts.get(name) === lifecycleAttempt) {
            this._lifecycleAttempts.delete(name);
          }
        }
      }
      return Promise.resolve(false);
    }
    if (entry._disconnectPromise) return entry._disconnectPromise;

    let subscriptionClearError = null;
    if (options.preserveResourceSubscriptions !== true && lifecycleAttempt) {
      try {
        this._lifecycleAuthority.clearSubscriptions(lifecycleAttempt);
      } catch (error) {
        if (error?.code !== MCP_LIFECYCLE_ERROR_CODES.FENCED) {
          subscriptionClearError = error;
        }
      }
    }

    // Make disconnect visible before any teardown awaits. In particular, an
    // HTTP session DELETE may wait for response headers; no new tool/resource
    // request may enter the transport during that window or trigger a hot
    // reconnect that resurrects a server the caller is intentionally closing.
    if (options.preserveLifecycleAuthority !== true) {
      try {
        this._transitionLifecycle(
          entry,
          MCP_LIFECYCLE_PHASES.DISCONNECTING,
          {},
          { tolerateFence: true },
        );
      } catch {
        // Local transport teardown must still run if durable state is
        // temporarily unavailable. No further request is admitted below.
      }
    }
    entry.state = ServerState.DISCONNECTED;
    entry._httpDiscardStopping = true;
    this._cancelServerElicitations(name);
    const disconnecting = Promise.resolve().then(async () => {
      try {
        if (entry.process) {
          const cleanup = await retireStdioEntryProcess(entry);
          if (cleanup?.verifiable && !cleanup.confirmed) {
            throw mcpStdioCleanupError(name, cleanup);
          }
        }
        if (entry.socket) {
          entry._rejectPending?.(
            mcpTransportError(
              "CC_MCP_WS_CLIENT_DISCONNECT",
              `MCP WebSocket server "${name}" disconnected by client`,
              { transport: entry.transportKind, url: entry.config?.url },
            ),
          );
          try {
            entry.socket.close(1000, "client disconnect");
          } catch {
            entry.socket.terminate?.();
          }
        }
        this._stopHttpMessageStream(entry);
        // HTTP sessions: best-effort DELETE to free server-side state.
        if (entry.httpUrl && entry.httpSessionId) {
          try {
            await _fetchAndDiscardHttpResponse(entry, {
              method: "DELETE",
              headers: {
                ...(entry.httpHeaders || {}),
                "Mcp-Session-Id": entry.httpSessionId,
                "MCP-Protocol-Version":
                  entry.protocolVersion || this._protocolVersion,
              },
            });
          } catch {
            // ignore — disconnect is best-effort
          }
        }
      } finally {
        try {
          await _deps.closeMcpTlsDispatcher(entry._httpDispatcher);
        } catch {
          // Transport teardown remains best-effort.
        }
        entry._httpDispatcher = null;
        entry.state = ServerState.DISCONNECTED;
        if (options.preserveLifecycleAuthority !== true) {
          try {
            this._transitionLifecycle(
              entry,
              MCP_LIFECYCLE_PHASES.IDLE,
              {},
              { tolerateFence: true },
            );
          } catch {
            // The transport is already closed; retain the durable failure for
            // the next generation's restart recovery.
          }
        }
        this._releaseToolInventory(entry);
        // A future connection may reuse the same name. Never let a delayed
        // teardown delete that replacement entry.
        if (this.servers.get(name) === entry) this.servers.delete(name);
        if (
          options.preserveResourceSubscriptions !== true &&
          this._lifecycleAttempts.get(name) === lifecycleAttempt
        ) {
          this._lifecycleAttempts.delete(name);
        }
      }
      if (subscriptionClearError) throw subscriptionClearError;
      return true;
    });
    entry._disconnectPromise = disconnecting;

    // Abort already-issued fire-and-forget POSTs synchronously after the
    // single-flight marker is installed, so abort listeners cannot re-enter a
    // second teardown.
    _abortHttpRequests(entry);
    _abortHttpDiscardRequests(entry);
    return disconnecting;
  }

  _getSharedTransport() {
    if (!this._sharedTransport) {
      const transport = { shutdown: null };
      transport.handle = new McpServerHandle("MCP client transports", {
        shutdown: async () => {
          try {
            await this._disconnectAllTransports();
            transport.shutdown.resolve();
          } catch (error) {
            transport.shutdown.reject(error);
          } finally {
            this._sharedTransport = null;
          }
        },
      });
      transport.handle.acquire("host");
      this._sharedTransport = transport;
    }
    return this._sharedTransport;
  }

  /** Retain the host-owned transports for a running subagent. */
  retainSubagentTransport() {
    const { handle, shutdown } = this._getSharedTransport();
    if (shutdown) throw new Error("The MCP client is shutting down");
    const id = randomUUID();
    handle.acquire(id);
    return () => handle.release(id);
  }

  /** Disconnect once the last subagent has released the shared client. */
  async disconnectAll() {
    const transport = this._getSharedTransport();
    if (!transport.shutdown) {
      transport.shutdown = Promise.withResolvers();
      void transport.handle.release("host");
    }
    return transport.shutdown.promise;
  }

  async _disconnectAllTransports() {
    const names = new Set([
      ...this.servers.keys(),
      ...this._lifecycleAttempts.keys(),
    ]);
    try {
      for (const name of names) {
        await this.disconnect(name);
      }
    } finally {
      // A failed reconnect may have already removed its transport entry while
      // retaining desired subscriptions for another retry. disconnectAll()
      // is the explicit terminal teardown and must clear those tombstones too.
      this._resourceSubscriptions.clear();
    }
  }

  _replaceToolInventory(serverName, entry, tools) {
    const previousBytes = Number.isSafeInteger(entry?._toolMetadataBytes)
      ? entry._toolMetadataBytes
      : 0;
    const clientBytesUsed = Math.max(
      0,
      this._toolMetadataBytes - previousBytes,
    );
    const admitted = admitMcpToolList(serverName, tools, entry?.config, {
      clientBytesUsed,
    });
    for (const tool of admitted.tools) {
      if (tool.inputSchema === undefined) continue;
      const schema = validateMcpInputSchema(tool.inputSchema, {
        toolName: tool.name,
      });
      const issue = schema.errors[0];
      if (issue) {
        throw Object.assign(
          new Error(
            `MCP tool ${tool.name} inputSchema at ${issue.path}: ${issue.message}`,
          ),
          {
            code: "CC_MCP_INPUT_SCHEMA_INVALID",
            toolName: tool.name,
            schemaErrors: schema.errors,
          },
        );
      }
    }
    entry.tools = admitted.tools;
    entry._toolInventoryReady = true;
    entry._toolMetadataBytes = admitted.metadataBytes;
    this._toolMetadataBytes = clientBytesUsed + admitted.metadataBytes;
    return entry.tools;
  }

  _releaseToolInventory(entry) {
    const bytes = Number.isSafeInteger(entry?._toolMetadataBytes)
      ? entry._toolMetadataBytes
      : 0;
    if (bytes > 0) {
      this._toolMetadataBytes = Math.max(0, this._toolMetadataBytes - bytes);
    }
    if (entry) {
      entry._toolMetadataBytes = 0;
      entry.tools = [];
    }
  }

  /**
   * List all connected servers.
   */
  listServers() {
    const result = [];
    for (const [name, entry] of this.servers) {
      result.push({
        name,
        state: entry.state,
        tools: entry.tools.length,
        toolsError: entry.toolsError || null,
        resources: entry.resources.length,
        resourceTemplates: (entry.resourceTemplates || []).length,
        prompts: (entry.prompts || []).length,
        serverInfo: entry.serverInfo || {},
      });
    }
    return result;
  }

  /**
   * List tools from a specific server or all servers.
   */
  listTools(serverName) {
    if (serverName) {
      const entry = this.servers.get(serverName);
      if (!entry) throw new Error(`Server "${serverName}" not found`);
      return entry.tools.map((t) => ({ ...t, server: serverName }));
    }

    const allTools = [];
    for (const [name, entry] of this.servers) {
      for (const tool of entry.tools) {
        allTools.push({ ...tool, server: name });
      }
    }
    return allTools;
  }

  /**
   * Call a tool on a specific server. If the server has a registered
   * reconnector and the call fails with a connection-shaped error (server
   * restarted / token rotated / entry dropped), re-resolve the config,
   * reconnect, and retry a call only when its outcome is known not to have
   * occurred. An already-dispatched tool with an unknown outcome may refresh
   * the connection for a later explicit call, but is never replayed here.
   * @param {string} serverName - Server name
   * @param {string} toolName - Tool name
   * @param {object} args - Tool arguments
   * @param {{signal?: AbortSignal, dispatchAdmission?: Function}} options - Host-owned cancellation and dispatch authority
   */
  async callTool(serverName, toolName, args = {}, options = {}) {
    const attemptedEntry = this.servers.get(serverName);
    if (options?.signal?.aborted) {
      throw mcpRequestAbortedError(
        serverName,
        this.servers.get(serverName),
        false,
      );
    }
    try {
      return await this._callToolOnce(serverName, toolName, args, options);
    } catch (err) {
      if (
        !isMcpRpcError(err) &&
        safeRpcProperty(err, "code") === "CC_MCP_HTTP_STATUS" &&
        safeRpcProperty(err, "status") === 404 &&
        attemptedEntry?.httpUrl &&
        !options?.signal?.aborted
      ) {
        // Both a stateless endpoint's transient 404 and an expired MCP
        // session may recover through initialize. The HTTP status alone is
        // insufficient evidence to replay a possibly effectful tool call.
        const current = this.servers.get(serverName);
        const recovered =
          current && current !== attemptedEntry
            ? current.state === ServerState.CONNECTED
            : this._reconnecting.has(serverName) ||
                (current && !current._httpDiscardStopping)
              ? await this._tryReconnect(serverName, {
                  connectAuthRetryUsed: true,
                  expectedEntry: attemptedEntry,
                })
              : false;
        const failure = mcpTransportError(
          "CC_MCP_HTTP_TOOL_OUTCOME_UNKNOWN",
          recovered
            ? "MCP HTTP connection was reinitialized after HTTP 404; the tool outcome is unknown and was not replayed"
            : "MCP HTTP 404 recovery failed; the tool outcome is unknown and was not replayed",
          {
            transport: attemptedEntry.transportKind,
            url: attemptedEntry.config?.url,
            status: 404,
            dispatched: true,
            outcomeUnknown: true,
          },
        );
        failure.connectionRecovered = Boolean(recovered);
        throw failure;
      }
      if (
        mcpRpcControlData.has(err) &&
        (await this._resolveRequiredUrlElicitations(serverName, err))
      ) {
        // Retry exactly once after every out-of-band flow reports completion.
        return this._callToolOnce(serverName, toolName, args, options);
      }
      if (safeRpcProperty(err, "outcomeUnknown") === true) {
        if (
          !options?.signal?.aborted &&
          isLikelyConnectionError(err) &&
          this._unknownOutcomeRecovery.has(serverName)
        ) {
          const current = this.servers.get(serverName);
          const recovered =
            current && current !== attemptedEntry
              ? current.state === ServerState.CONNECTED
              : await this._tryReconnect(serverName, {
                  connectAuthRetryUsed: true,
                  expectedEntry: attemptedEntry,
                });
          try {
            err.connectionRecovered = Boolean(recovered);
          } catch {
            // A frozen error still retains its original unknown-outcome marker.
          }
        }
        throw err;
      }
      if (
        !this._reconnectors.has(serverName) &&
        !this.servers.get(serverName)?.config?.headersHelper
      ) {
        throw err;
      }
      if (options?.signal?.aborted && isLikelyConnectionError(err)) {
        // A network failure and host cancellation can race after dispatch.
        // Cancellation wins over hot reconnect so an outcome-unknown tool is
        // never replayed after its owning turn has already stopped.
        throw mcpRequestAbortedError(
          serverName,
          this.servers.get(serverName),
          true,
        );
      }
      if (!isLikelyConnectionError(err)) {
        throw err;
      }
      const reconnected = await this._tryReconnect(serverName, {
        // The high-level tool operation owns the one reconnect/retry budget.
        // Its reconnect initialize must not recursively mint another auth
        // retry when the refreshed credential is also rejected.
        connectAuthRetryUsed: true,
      });
      if (!reconnected) throw err;
      return await this._callToolOnce(serverName, toolName, args, options);
    }
  }

  async _resolveRequiredUrlElicitations(serverName, error) {
    if (this.servers.get(serverName)?.statelessHttp) return false;
    const requested = mcpRpcControlData.get(error)?.elicitations;
    if (
      !Array.isArray(requested) ||
      requested.length === 0 ||
      requested.length > MCP_RPC_URL_ELICITATION_MAX_COUNT
    ) {
      return false;
    }
    const normalized = [];
    const ids = new Set();
    for (const params of requested) {
      let request;
      try {
        // -32042 is the sole RPC error whose data drives client behavior.
        // Admit only the protocol fields needed by URL elicitation; arbitrary
        // peer data must not hitchhike into handlers/events via object spread.
        const candidate = {
          mode: params.mode,
          elicitationId: params.elicitationId,
          url: params.url,
          message: params.message,
        };
        request = normalizeMcpElicitationRequest(
          serverName,
          `url-required:${candidate.elicitationId || normalized.length}`,
          candidate,
        );
      } catch {
        return false;
      }
      if (request.mode !== "url" || ids.has(request.elicitationId))
        return false;
      ids.add(request.elicitationId);
      normalized.push(request);
    }
    // Completion notifications are correlated by elicitationId alone. Reusing
    // any retained id could let a prior completed generation authorize an
    // automatic retry, so reject the whole batch before prompting.
    if (
      normalized.some((request) =>
        this._urlElicitations.has(request.elicitationId),
      )
    ) {
      return false;
    }
    const accepted = [];
    for (const request of normalized) {
      let response;
      try {
        response = await this._resolveElicitation(
          serverName,
          request.requestId,
          request,
        );
      } catch {
        // A collision can race the preflight check. Preserve the original,
        // host-sanitized -32042 error instead of replacing it with any
        // elicitation detail or handler failure.
        return false;
      }
      if (response.action !== "accept") return false;
      accepted.push(request);
    }
    const completed = await Promise.all(
      accepted.map((request) =>
        this.waitForElicitationCompletion(
          request.elicitationId,
          this._elicitationTimeoutMs,
        ),
      ),
    );
    return completed.every(Boolean);
  }

  /**
   * Low-level experimental Tasks requester. No automatic replay, durable
   * recovery, polling scheduler or task receiver capabilities are implied.
   * Recovery-guarded host facades deliberately deny this surface for now.
   */
  async callToolTask(serverName, toolName, args = {}, options = {}) {
    const task = mcpTaskParameters(options.ttl);
    const release = reserveTaskBinding(this);
    try {
      const entry = this.servers.get(serverName);
      if (entry?.statelessHttp && options.ttl !== undefined) {
        throw mcpTaskError(
          "CC_MCP_TASK_TTL_UNSUPPORTED",
          "Stateless task TTL is selected by the server; a client TTL cannot be requested",
        );
      }
      const identity = taskConnectionIdentity(entry || {});
      let result;
      try {
        result = await this._callToolOnce(serverName, toolName, args, {
          ...options,
          [MCP_TASK_REQUEST]: task,
        });
      } catch (error) {
        if (
          safeRpcProperty(error, "code") === "CC_MCP_HTTP_STATUS" &&
          safeRpcProperty(error, "status") === 404
        ) {
          throw mcpTaskError(
            "CC_MCP_HTTP_TOOL_OUTCOME_UNKNOWN",
            "MCP task acceptance is unknown after HTTP 404; the tool was not replayed",
            true,
          );
        }
        throw error;
      }
      if (
        this.servers.get(serverName) !== entry ||
        taskConnectionIdentity(entry) !== identity
      ) {
        throw mcpTaskError(
          "CC_MCP_TASK_BINDING_CHANGED",
          "MCP task connection identity changed",
          true,
        );
      }
      rememberTasks(this, serverName, entry, identity, [result.task], 1);
      return result;
    } finally {
      release();
    }
  }

  /**
   * Stable, secret-keyed identity for verified journal recovery. The MCP HTTP
   * session is intentionally excluded here; the restored task is separately
   * bound to the new live entry/session by restoreTaskBinding().
   */
  getTaskRecoveryIdentity(serverName, key) {
    const entry = this.servers.get(serverName);
    if (
      !entry ||
      entry.state !== ServerState.CONNECTED ||
      entry._httpDiscardStopping
    ) {
      throw mcpTaskError(
        "CC_MCP_TASK_CONNECTION_REQUIRED",
        "MCP task requires its connected server",
      );
    }
    requireMcpTaskCapability(entry, "get");
    if (!entry.httpUrl || !["http", "https"].includes(entry.transportKind)) {
      throw mcpTaskError(
        "CC_MCP_TASK_RECOVERY_TRANSPORT_UNSUPPORTED",
        "Durable MCP task recovery currently requires HTTP",
      );
    }
    if (typeof key !== "string" || !/^[a-f0-9]{64}$/.test(key)) {
      throw mcpTaskError(
        "CC_MCP_TASK_RECOVERY_KEY_INVALID",
        "MCP task recovery key is unavailable",
      );
    }
    const identity = {
      schema: "chainlesschain.mcp-task-server-identity/v1",
      serverName,
      transport: entry.transportKind,
      endpoint: entry.httpUrl,
      protocol: entry.protocolVersion,
      headers: Object.entries(entry.httpHeaders || {})
        .map(([name, value]) => [name.toLowerCase(), value])
        .sort(([a], [b]) => a.localeCompare(b)),
      tls: entry._tlsIdentityDigest ?? null,
      tlsServerName: entry.config?.tls?.serverName ?? null,
      tlsVerify: entry.config?.tls?.rejectUnauthorized ?? true,
      configScope: entry.config?.configScope ?? null,
      headersHelper: entry.config?.headersHelper ?? null,
    };
    return (
      "hmac-sha256:" +
      createHmac("sha256", Buffer.from(key, "hex"))
        .update(JSON.stringify(identity))
        .digest("hex")
    );
  }

  /** Low-level host primitive; callers must obtain data from verified storage. */
  restoreTaskBinding(serverName, task, { key, identityDigest } = {}) {
    if (this.getTaskRecoveryIdentity(serverName, key) !== identityDigest) {
      throw mcpTaskError(
        "CC_MCP_TASK_RECOVERY_IDENTITY_CHANGED",
        "MCP task server authorization identity changed",
      );
    }
    const entry = this.servers.get(serverName);
    const admitted = admitMcpTaskResponse(serverName, task, entry.config, {
      kind: "get",
    });
    const identity = taskConnectionIdentity(entry);
    const previous = taskBindings(this).get(
      JSON.stringify([serverName, admitted.taskId]),
    );
    if (previous) {
      if (previous.entry !== entry || previous.identity !== identity) {
        throw mcpTaskError(
          "CC_MCP_TASK_BINDING_CHANGED",
          "MCP task requires a fresh client after reconnection",
        );
      }
      // A journal snapshot must not roll back a more recent in-process status.
      return admitted.taskId;
    }
    rememberTasks(this, serverName, entry, identity, [admitted]);
    return admitted.taskId;
  }

  async _taskRequest(serverName, method, params, options, kind) {
    const entry = this.servers.get(serverName);
    if (
      !entry ||
      entry.state !== ServerState.CONNECTED ||
      entry._httpDiscardStopping
    ) {
      throw mcpTaskError(
        "CC_MCP_TASK_CONNECTION_REQUIRED",
        "MCP task requires its connected server",
      );
    }
    requireMcpTaskCapability(entry, kind);
    const identity = taskConnectionIdentity(entry);
    if (kind !== "list") {
      const binding = taskBindings(this).get(
        JSON.stringify([serverName, params.taskId]),
      );
      if (
        !binding ||
        binding.entry !== entry ||
        binding.identity !== identity
      ) {
        throw mcpTaskError(
          "CC_MCP_TASK_BINDING_REQUIRED",
          "MCP task requires its original connection binding",
        );
      }
    }
    let value;
    try {
      value = await this._sendRequest(
        serverName,
        entry.statelessHttp && kind === "result" ? "tasks/get" : method,
        params,
        options,
      );
    } catch (error) {
      if (
        kind === "cancel" &&
        !isMcpRpcError(error) &&
        safeRpcProperty(error, "dispatched") !== false
      ) {
        throw mcpTaskError(
          "CC_MCP_TASK_CANCEL_OUTCOME_UNKNOWN",
          "MCP task cancellation outcome is unknown",
          true,
        );
      }
      throw error;
    }
    if (
      this.servers.get(serverName) !== entry ||
      entry.state !== ServerState.CONNECTED ||
      taskConnectionIdentity(entry) !== identity
    ) {
      throw mcpTaskError(
        "CC_MCP_TASK_CONNECTION_CHANGED",
        "MCP task connection changed during request",
        true,
      );
    }
    if (entry.statelessHttp) {
      if (kind === "cancel") {
        assertStatelessMcpAck(serverName, value, entry.config);
        // Acknowledgement means accepted, not cancelled. Obtain a separate
        // observation before reporting the remote terminal state.
        return this.getTask(serverName, params.taskId, options);
      }
      const modern = admitStatelessMcpTask(serverName, value, entry.config, {
        taskId: params.taskId,
      });
      rememberTasks(this, serverName, entry, identity, [modern.task]);
      if (kind === "result") {
        if (!modern.result) {
          throw mcpTaskError(
            "CC_MCP_TASK_RESULT_UNAVAILABLE",
            "MCP task has no completed result; no tool invocation was replayed",
            true,
          );
        }
        return modern.result;
      }
      return modern.task;
    }
    const admitted = admitMcpTaskResponse(serverName, value, entry.config, {
      kind,
      taskId: params.taskId,
    });
    if (kind === "result") {
      taskBindings(this).get(
        JSON.stringify([serverName, params.taskId]),
      ).terminalObserved = true;
    } else {
      rememberTasks(
        this,
        serverName,
        entry,
        identity,
        kind === "list" ? admitted.tasks : [admitted],
      );
    }
    return admitted;
  }

  async getTask(serverName, taskId, options = {}) {
    return this._taskRequest(
      serverName,
      "tasks/get",
      { taskId: mcpTaskId(taskId) },
      options,
      "get",
    );
  }

  async getTaskResult(serverName, taskId, options = {}) {
    return this._taskRequest(
      serverName,
      "tasks/result",
      { taskId: mcpTaskId(taskId) },
      options,
      "result",
    );
  }

  async cancelTask(serverName, taskId, options = {}) {
    // A cancellation acknowledgement never proves remote side effects stopped.
    return this._taskRequest(
      serverName,
      "tasks/cancel",
      { taskId: mcpTaskId(taskId) },
      options,
      "cancel",
    );
  }

  async listTasks(serverName, cursor, options = {}) {
    if (
      cursor !== undefined &&
      (typeof cursor !== "string" || cursor.length > 65536)
    ) {
      throw mcpTaskError(
        "CC_MCP_TASK_CURSOR_INVALID",
        "MCP task cursor must be a bounded opaque string",
      );
    }
    return this._taskRequest(
      serverName,
      "tasks/list",
      cursor === undefined ? {} : { cursor },
      options,
      "list",
    );
  }

  async _callToolOnce(serverName, toolName, args, options = {}) {
    const entry = this.servers.get(serverName);
    if (!entry) throw new Error(`Server "${serverName}" not found`);
    if (entry._httpDiscardStopping) {
      throw mcpServerDisconnectingError(serverName, entry);
    }
    if (entry.state !== ServerState.CONNECTED) {
      throw new Error(`Server "${serverName}" is not connected`);
    }
    if (entry._toolInventoryDirty) {
      throw mcpTransportError(
        "CC_MCP_TOOL_CATALOG_STALE",
        `MCP tool catalog for server "${serverName}" is refreshing; retry after it settles`,
        { transport: entry.transportKind, dispatched: false },
      );
    }
    const advertisedTool = entry.tools?.find((tool) => tool.name === toolName);
    if (entry._toolInventoryReady && !advertisedTool) {
      throw mcpTransportError(
        "CC_MCP_TOOL_NOT_ADVERTISED",
        `MCP tool "${toolName}" is not advertised by server "${serverName}"`,
        { transport: entry.transportKind, dispatched: false },
      );
    }
    const wireArguments = snapshotMcpJsonRpcInput(args);
    if (!matchesMcpArgumentShape(wireArguments, advertisedTool?.inputSchema)) {
      throw mcpTransportError(
        "CC_MCP_TOOL_ARGUMENT_SCHEMA_MISMATCH",
        `Arguments for MCP tool "${toolName}" do not match its current schema. Read the current schema and correct the arguments before calling it.`,
        { transport: entry.transportKind, dispatched: false },
      );
    }

    const task = options[MCP_TASK_REQUEST];
    requireMcpToolTaskMode(entry, toolName, task !== undefined);

    const timeoutMs = mcpToolIdleTimeoutMs(entry.config, options);
    const progressToken = `cc:${randomUUID()}`;
    const controller = new AbortController();
    let idleError = null;
    let idleTimer = null;
    let removeCallerAbort = null;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        idleError = mcpToolIdleTimeoutError(serverName, toolName, timeoutMs);
        controller.abort();
      }, timeoutMs);
      idleTimer.unref?.();
    };
    const callerSignal = options?.signal || null;
    if (callerSignal?.addEventListener) {
      const abortFromCaller = () => controller.abort();
      callerSignal.addEventListener("abort", abortFromCaller, { once: true });
      removeCallerAbort = () =>
        callerSignal.removeEventListener?.("abort", abortFromCaller);
      if (callerSignal.aborted) controller.abort();
    }
    // Correlate locally. Never send peer messages or opaque progress tokens
    // to an IDE, and never let a display failure change a tool outcome.
    const ordinal = ++this._progressOrdinal;
    let lastPercent = -1;
    const notify = (percent, done) => {
      try {
        this.emit("host-tool-progress", { call: ordinal, percent, done });
      } catch {
        /* observe only */
      }
    };
    this._toolProgress.set(progressToken, {
      serverName,
      update: (params) => {
        resetIdleTimer();
        const current = safeRpcProperty(params, "progress"),
          total = safeRpcProperty(params, "total");
        if (
          !Number.isFinite(current) ||
          !Number.isFinite(total) ||
          current < 0 ||
          total <= 0 ||
          current > total
        )
          return;
        const percent = Math.floor((current / total) * 100);
        if (percent > lastPercent) {
          lastPercent = percent;
          notify(percent, false);
        }
      },
    });
    resetIdleTimer();

    let result;
    try {
      result = await this._sendRequest(
        serverName,
        "tools/call",
        {
          name: toolName,
          arguments: wireArguments,
          ...(task === undefined || entry.statelessHttp ? {} : { task }),
          _meta: { progressToken },
        },
        { ...options, signal: controller.signal },
      );
    } catch (error) {
      // The inner transport supplies cancellation and JSON-RPC
      // notifications/cancelled. Preserve the idle classification at the host
      // boundary instead of leaking its generic AbortError/cancelled detail.
      if (idleError) {
        if (task !== undefined) {
          idleError.dispatched = safeRpcProperty(error, "dispatched") !== false;
          idleError.outcomeUnknown = idleError.dispatched;
          idleError.retryable = false;
        }
        throw idleError;
      }
      throw error;
    } finally {
      if (idleTimer) clearTimeout(idleTimer);
      try {
        removeCallerAbort?.();
      } catch {
        // Best-effort cleanup for non-native AbortSignal adapters.
      }
      this._toolProgress.delete(progressToken);
      if (lastPercent >= 0) notify(lastPercent, true);
    }

    if (task !== undefined) {
      if (
        this.servers.get(serverName) !== entry ||
        entry.state !== ServerState.CONNECTED
      ) {
        throw mcpTaskError(
          "CC_MCP_TASK_CONNECTION_CHANGED",
          "MCP task connection changed during request",
          true,
        );
      }
      if (entry.statelessHttp) {
        const modern = admitStatelessMcpTask(serverName, result, entry.config, {
          create: true,
        });
        return { task: modern.task };
      }
      return admitMcpTaskResponse(serverName, result, entry.config, {
        kind: "create",
      });
    }
    const admitted = admitMcpToolResult(
      serverName,
      result,
      entry.config,
    ).result;
    if (Object.hasOwn(admitted, "task") || admitted.resultType === "task") {
      throw mcpTaskError(
        "CC_MCP_TASK_UNEXPECTED",
        "MCP task acceptance cannot settle an ordinary tool call",
        true,
      );
    }
    return admitted;
  }

  /**
   * Re-resolve a server's config via its reconnector and reconnect.
   * Single-flight per server: concurrent failing calls share one attempt
   * (the IDE context injector fires getSelection + getOpenEditors in
   * parallel — a double connect would throw "already connected").
   * Resolves true on success, false on any failure (original error wins).
   */
  _tryReconnect(name, options = {}) {
    const inFlight = this._reconnecting.get(name);
    if (inFlight) return inFlight;
    const p = (async () => {
      try {
        const currentEntry = this.servers.get(name) || null;
        if (options.expectedEntry && currentEntry !== options.expectedEntry) {
          return currentEntry?.state === ServerState.CONNECTED;
        }
        const currentConfig = currentEntry?.config || null;
        // Resource subscriptions belong to the logical client/server
        // relationship, not to one transport connection. Snapshot them before
        // disconnect() removes the old entry so a hot reconnect cannot
        // silently stop delivering resource update notifications.
        const resourceSubscriptions = new Set([
          ...(this._resourceSubscriptions.get(name) || []),
          ...(currentEntry?.resourceSubscriptions || []),
        ]);
        if (resourceSubscriptions.size > 0) {
          this._resourceSubscriptions.set(name, new Set(resourceSubscriptions));
        }
        const resolver = this._reconnectors.get(name);
        const fresh = resolver ? await resolver() : currentConfig;
        if (!fresh) return false;
        const lifecycleAttempt = this._lifecycleAuthority.beginConnection({
          name,
          sessionId: this._lifecycleSessionId,
          config: fresh,
          reconnect: true,
          explicitEnable: true,
        });
        try {
          await this.disconnect(name, {
            preserveResourceSubscriptions: true,
            preserveLifecycleAuthority: true,
          });
        } catch {
          // entry may already be gone — connect() below is what matters
        }
        let reconnectConfig = fresh;
        if (inferTransport(fresh) === "stdio") {
          reconnectConfig = { ...fresh };
          reconnectConfig.mcpStdioExecutionAuthority =
            _deps.renewMcpStdioExecutionAuthority(
              currentEntry?._stdioExecutionApproval,
              { serverName: name, config: reconnectConfig },
            );
        }
        await this.connect(name, reconnectConfig, {
          authRetryUsed: options.connectAuthRetryUsed === true,
          lifecycleAttempt,
          reconnect: true,
        });
        try {
          for (const uri of resourceSubscriptions) {
            if (!this.servers.get(name)?.resourceSubscriptions?.has(uri)) {
              await this.subscribeResource(name, uri);
            }
          }
        } catch {
          // A partially restored connection is unsafe: callers would believe
          // the reconnect recovered their live subscriptions while some were
          // already lost. Tear it down and let the original operation surface
          // its connection error.
          try {
            await this.disconnect(name, {
              preserveResourceSubscriptions: true,
            });
          } catch {
            // The outer reconnect result remains fail-closed even if cleanup
            // itself reports an error.
          }
          return false;
        }
        this.emit("server-reconnected", { name, url: fresh.url || null });
        return true;
      } catch {
        return false;
      } finally {
        this._reconnecting.delete(name);
      }
    })();
    this._reconnecting.set(name, p);
    return p;
  }

  /**
   * List resources from a specific server or all servers. Each resource is
   * annotated with its owning `server` (mirrors `listTools`).
   */
  listResources(serverName) {
    if (serverName) {
      const entry = this.servers.get(serverName);
      if (!entry) throw new Error(`Server "${serverName}" not found`);
      return (entry.resources || []).map((r) => ({ ...r, server: serverName }));
    }

    const all = [];
    for (const [name, entry] of this.servers) {
      for (const r of entry.resources || []) {
        all.push({ ...r, server: name });
      }
    }
    return all;
  }

  /**
   * Read a resource from a server.
   * @param {string} serverName
   * @param {string} uri
   * @param {{signal?: AbortSignal}} options
   */
  async readResource(serverName, uri, options = {}) {
    const entry = this.servers.get(serverName);
    if (!entry) throw new Error(`Server "${serverName}" not found`);

    const result = await this._sendRequest(
      serverName,
      "resources/read",
      { uri },
      options,
    );
    return result;
  }

  /** List optional URI templates advertised by one server or all servers. */
  listResourceTemplates(serverName) {
    if (serverName) {
      const entry = this.servers.get(serverName);
      if (!entry) throw new Error(`Server "${serverName}" not found`);
      return (entry.resourceTemplates || []).map((template) => ({
        ...template,
        server: serverName,
      }));
    }
    const all = [];
    for (const [name, entry] of this.servers) {
      for (const template of entry.resourceTemplates || []) {
        all.push({ ...template, server: name });
      }
    }
    return all;
  }

  /** Subscribe to change notifications for a concrete resource URI. */
  async subscribeResource(serverName, uri) {
    const entry = this.servers.get(serverName);
    if (!entry) throw new Error(`Server "${serverName}" not found`);
    if (typeof uri !== "string" || !uri.trim()) {
      throw new TypeError(
        "MCP resource subscription URI must be a non-empty string",
      );
    }
    const normalizedUri = uri;
    await this._sendRequest(serverName, "resources/subscribe", {
      uri: normalizedUri,
    });
    entry.resourceSubscriptions ||= new Set();
    entry.resourceSubscriptions.add(normalizedUri);
    let desired = this._resourceSubscriptions.get(serverName);
    if (!desired) {
      desired = new Set();
      this._resourceSubscriptions.set(serverName, desired);
    }
    desired.add(normalizedUri);
    if (entry._lifecycleAttempt) {
      this._lifecycleAuthority.setSubscription(
        entry._lifecycleAttempt,
        normalizedUri,
        true,
      );
    }
    return true;
  }

  /** Remove a previously established resource subscription. */
  async unsubscribeResource(serverName, uri) {
    const entry = this.servers.get(serverName);
    if (!entry) throw new Error(`Server "${serverName}" not found`);
    if (typeof uri !== "string" || !uri.trim()) {
      throw new TypeError(
        "MCP resource subscription URI must be a non-empty string",
      );
    }
    const normalizedUri = uri;
    await this._sendRequest(serverName, "resources/unsubscribe", {
      uri: normalizedUri,
    });
    entry.resourceSubscriptions?.delete(normalizedUri);
    const desired = this._resourceSubscriptions.get(serverName);
    desired?.delete(normalizedUri);
    if (desired?.size === 0) this._resourceSubscriptions.delete(serverName);
    if (entry._lifecycleAttempt) {
      this._lifecycleAuthority.setSubscription(
        entry._lifecycleAttempt,
        normalizedUri,
        false,
      );
    }
    return true;
  }

  /** Set the optional server-to-client logging verbosity. */
  async setLoggingLevel(serverName, level) {
    const normalized = String(level || "").toLowerCase();
    const levels = new Set([
      "debug",
      "info",
      "notice",
      "warning",
      "error",
      "critical",
      "alert",
      "emergency",
    ]);
    if (!levels.has(normalized)) {
      throw new Error(`Invalid MCP logging level: ${level}`);
    }
    await this._sendRequest(serverName, "logging/setLevel", {
      level: normalized,
    });
    return normalized;
  }

  /** Ask a server for optional argument/ref completion candidates. */
  async complete(serverName, ref, argument, context = undefined) {
    const params = { ref, argument };
    if (context !== undefined) params.context = context;
    return this._sendRequest(serverName, "completion/complete", params);
  }

  /**
   * List prompts from a specific server or all servers. Each prompt is
   * annotated with its owning `server` (mirrors `listTools`).
   */
  listPrompts(serverName) {
    if (serverName) {
      const entry = this.servers.get(serverName);
      if (!entry) throw new Error(`Server "${serverName}" not found`);
      return (entry.prompts || []).map((p) => ({ ...p, server: serverName }));
    }

    const all = [];
    for (const [name, entry] of this.servers) {
      for (const p of entry.prompts || []) {
        all.push({ ...p, server: name });
      }
    }
    return all;
  }

  /**
   * Fetch a rendered prompt (`prompts/get`) from a server. `args` is a map of
   * the prompt's named arguments to string values. Returns the server's result
   * `{ description?, messages: [...] }`.
   */
  async getPrompt(serverName, promptName, args = {}) {
    const entry = this.servers.get(serverName);
    if (!entry) throw new Error(`Server "${serverName}" not found`);
    if (entry.state !== ServerState.CONNECTED) {
      throw new Error(`Server "${serverName}" is not connected`);
    }

    const result = await this._sendRequest(serverName, "prompts/get", {
      name: promptName,
      arguments: args || {},
    });
    return result;
  }

  // ─── Internal JSON-RPC transport ──────────────────────────────

  /**
   * Capability-discovery request with a short backoff retry on TRANSIENT
   * network errors (Claude-Code 2.1.191: "capability discovery now retries
   * transient network errors with short backoff"). Permanent errors (4xx,
   * JSON-RPC errors, timeouts, dead stdio process) throw on the first failure.
   */
  async _requestWithRetry(
    serverName,
    method,
    params,
    attempts = MCP_DISCOVERY_RETRIES,
  ) {
    for (let i = 0; ; i++) {
      try {
        return await this._sendRequest(serverName, method, params);
      } catch (err) {
        if (
          this.servers.get(serverName)?._startupSignal ||
          i >= attempts ||
          !isTransientMcpError(err) ||
          err?.retryAt > Date.now()
        ) {
          const failure = discoveryFailure(err, method);
          if (failure) err.discoveryFailure = failure;
          throw err;
        }
        this.emit("server-retry", {
          name: serverName,
          method,
          attempt: i + 1,
          error: err?.message || String(err),
        });
        await _deps.sleep(MCP_DISCOVERY_BACKOFF_MS * (i + 1));
      }
    }
  }

  _sendRequest(serverName, method, params, options = {}) {
    const entry = this.servers.get(serverName);
    if (!entry) return Promise.reject(new Error("Server not available"));
    if (entry._startupSignal && !options.signal)
      options = { ...options, signal: entry._startupSignal };
    const callerSignal = options?.signal || null;
    if (callerSignal?.aborted) {
      return Promise.reject(mcpRequestAbortedError(serverName, entry, false));
    }
    if (entry._httpDiscardStopping) {
      return Promise.reject(mcpServerDisconnectingError(serverName, entry));
    }

    if (entry.httpUrl) {
      return this._sendHttpRequest(serverName, method, params, options);
    }

    if (entry.socket) {
      return this._sendWebSocketRequest(serverName, method, params, options);
    }

    return new Promise((resolve, reject) => {
      if (!entry.process) {
        return reject(new Error("Server not available"));
      }

      const id = this._nextId++;
      const message = JSON.stringify({
        jsonrpc: "2.0",
        id,
        method,
        params,
      });
      this._registerLifecycleRpc(entry, id, method);

      let timeout = null;
      let removeCallerAbort = null;
      let dispatched = false;
      let settled = false;
      const cleanup = () => {
        if (timeout) clearTimeout(timeout);
        try {
          removeCallerAbort?.();
        } catch {
          // Best-effort cleanup for non-native AbortSignal adapters.
        }
        entry._pending.delete(id);
      };
      const settle = (settler, value) => {
        if (settled) return false;
        settled = true;
        cleanup();
        try {
          const admitted = this._settleLifecycleRpc(
            entry,
            id,
            settler === resolve ? "completed" : "failed-closed",
          );
          if (!admitted && settler === resolve) {
            reject(this._staleLifecycleCallbackError());
            return true;
          }
        } catch (authorityError) {
          reject(authorityError);
          return true;
        }
        settler(value);
        return true;
      };
      const pending = {
        resolve: (value) => settle(resolve, value),
        reject: (error) =>
          settle(reject, pendingToolFailure(error, entry, method, dispatched)),
      };
      entry._pending.set(id, pending);

      if (callerSignal?.addEventListener) {
        const onCallerAbort = () => {
          const wasDispatched = dispatched;
          if (
            !settle(
              reject,
              mcpRequestAbortedError(serverName, entry, wasDispatched),
            )
          ) {
            return;
          }
          if (wasDispatched) {
            this._sendRequestCancellation(
              serverName,
              method,
              id,
              `Request cancelled by caller: ${method}`,
            );
          }
        };
        callerSignal.addEventListener("abort", onCallerAbort, { once: true });
        removeCallerAbort = () =>
          callerSignal.removeEventListener?.("abort", onCallerAbort);
        if (callerSignal.aborted) onCallerAbort();
      }
      if (settled) return;

      // Per-call timeout — honour the same config knobs as the HTTP path so the
      // two transports behave consistently: `longRunning` servers (a tool that
      // blocks on human input / a long computation) are exempt, and
      // `requestTimeoutMs` overrides the 30s default (0 disables). Previously
      // this was a hard 30s that silently killed a long-running stdio request
      // even when the server was configured otherwise. When no timer is armed
      // the pending entry simply has no `.timeout`; every consumer
      // (_handleMessage / failPending / buffer-overflow drain) already tolerates
      // an absent timeout.
      const longRunning = Boolean(entry.config && entry.config.longRunning);
      const timeoutMs = Number.isFinite(entry.config?.requestTimeoutMs)
        ? entry.config.requestTimeoutMs
        : STDIO_REQUEST_TIMEOUT_MS;
      if (!longRunning && timeoutMs > 0) {
        timeout = setTimeout(() => {
          const timeoutError = new Error(`Request timeout: ${method}`);
          if (!pending.reject(timeoutError)) return;
          this._sendRequestCancellation(
            serverName,
            method,
            id,
            timeoutError.message,
          );
        }, timeoutMs);
        timeout.unref?.();
        pending.timeout = timeout;
      }

      try {
        dispatchMcpToolRequest(
          options,
          {
            serverName,
            method,
            transport: entry.transportKind || "stdio",
            requestId: id,
          },
          () => {
            dispatched = true;
            return entry.process.stdin.write(message + "\n");
          },
        );
      } catch (err) {
        settle(reject, err);
      }
    });
  }

  _sendWebSocketRequest(serverName, method, params, options = {}) {
    const entry = this.servers.get(serverName);
    if (!entry?.socket || entry.socket.readyState !== 1) {
      return Promise.reject(
        mcpTransportError(
          "CC_MCP_WS_NOT_CONNECTED",
          `MCP WebSocket server "${serverName}" is not connected`,
          { transport: entry?.transportKind, url: entry?.config?.url },
        ),
      );
    }
    const callerSignal = options?.signal || null;
    if (callerSignal?.aborted) {
      return Promise.reject(mcpRequestAbortedError(serverName, entry, false));
    }

    return new Promise((resolve, reject) => {
      const id = this._nextId++;
      const message = JSON.stringify({ jsonrpc: "2.0", id, method, params });
      this._registerLifecycleRpc(entry, id, method);
      const longRunning = Boolean(entry.config?.longRunning);
      const timeoutMs = Number.isFinite(entry.config?.requestTimeoutMs)
        ? entry.config.requestTimeoutMs
        : STDIO_REQUEST_TIMEOUT_MS;
      let timeout = null;
      let removeCallerAbort = null;
      let dispatched = false;
      let settled = false;
      const cleanup = () => {
        if (timeout) clearTimeout(timeout);
        try {
          removeCallerAbort?.();
        } catch {
          // Best-effort cleanup for non-native AbortSignal adapters.
        }
        entry._pending.delete(id);
      };
      const settle = (settler, value) => {
        if (settled) return false;
        settled = true;
        cleanup();
        try {
          const admitted = this._settleLifecycleRpc(
            entry,
            id,
            settler === resolve ? "completed" : "failed-closed",
          );
          if (!admitted && settler === resolve) {
            reject(this._staleLifecycleCallbackError());
            return true;
          }
        } catch (authorityError) {
          reject(authorityError);
          return true;
        }
        settler(value);
        return true;
      };
      const pending = {
        resolve: (value) => settle(resolve, value),
        reject: (error) =>
          settle(reject, pendingToolFailure(error, entry, method, dispatched)),
      };
      entry._pending.set(id, pending);

      if (callerSignal?.addEventListener) {
        const onCallerAbort = () => {
          const wasDispatched = dispatched;
          if (
            !settle(
              reject,
              mcpRequestAbortedError(serverName, entry, wasDispatched),
            )
          ) {
            return;
          }
          if (wasDispatched) {
            this._sendRequestCancellation(
              serverName,
              method,
              id,
              `Request cancelled by caller: ${method}`,
            );
          }
        };
        callerSignal.addEventListener("abort", onCallerAbort, { once: true });
        removeCallerAbort = () =>
          callerSignal.removeEventListener?.("abort", onCallerAbort);
        if (callerSignal.aborted) onCallerAbort();
      }
      if (settled) return;

      if (!longRunning && timeoutMs > 0) {
        timeout = setTimeout(() => {
          const timeoutError = mcpTransportError(
            "CC_MCP_WS_REQUEST_TIMEOUT",
            `Request timeout: ${method} (WebSocket, no response in ${timeoutMs}ms)`,
            { transport: entry.transportKind, url: entry.config?.url },
          );
          if (!pending.reject(timeoutError)) return;
          this._sendRequestCancellation(
            serverName,
            method,
            id,
            timeoutError.message,
          );
        }, timeoutMs);
        timeout.unref?.();
        pending.timeout = timeout;
      }
      const failDispatch = () => {
        settle(
          reject,
          mcpTransportError(
            "CC_MCP_WS_SEND_FAILED",
            `WebSocket request dispatch failed for method "${method}"`,
            {
              transport: entry.transportKind,
              url: entry.config?.url,
              dispatched: true,
              outcomeUnknown: true,
            },
          ),
        );
      };
      try {
        dispatchMcpToolRequest(
          options,
          {
            serverName,
            method,
            transport: entry.transportKind || "ws",
            requestId: id,
          },
          () => {
            dispatched = true;
            return entry.socket.send(message, (cause) => {
              if (!cause) return;
              failDispatch();
            });
          },
        );
      } catch (error) {
        if (error?.outcomeUnknown === true) settle(reject, error);
        else if (!dispatched) settle(reject, error);
        else failDispatch();
      }
    });
  }

  _sendRequestCancellation(serverName, method, requestId, reason) {
    if (this.servers.get(serverName)?.statelessHttp) return;
    // The initialize handshake establishes the protocol/session needed for
    // later notifications, so it cannot itself be cancelled safely.
    if (method === "initialize") return;
    try {
      this._sendNotification(serverName, "notifications/cancelled", {
        requestId,
        reason,
      });
    } catch {
      // Cancellation is best-effort and must never replace the timeout error.
    }
  }

  _sendNotification(serverName, method, params) {
    const entry = this.servers.get(serverName);
    if (!entry) return;

    if (entry.httpUrl) {
      // Fire-and-forget HTTP notification (no id, no response expected).
      this._sendHttpNotification(serverName, method, params);
      return;
    }

    if (entry.socket) {
      if (entry.socket.readyState === 1) {
        entry.socket.send(
          JSON.stringify({ jsonrpc: "2.0", method, params }),
          () => {},
        );
      }
      return;
    }

    if (!entry.process) return;

    const message = JSON.stringify({
      jsonrpc: "2.0",
      method,
      params,
    });

    try {
      entry.process.stdin.write(message + "\n");
    } catch {
      // Ignore notification errors
    }
  }

  /**
   * Open the optional Streamable HTTP GET/SSE channel used for asynchronous
   * server requests and notifications. Interactive hosts enable it when they
   * install an elicitation handler; stdio already has a bidirectional stream.
   */
  _ensureHttpMessageStream(serverName) {
    const entry = this.servers.get(serverName);
    if (entry?.statelessHttp) return false;
    if (
      !entry?.httpUrl ||
      entry.state !== ServerState.CONNECTED ||
      entry._httpMessageStream
    ) {
      return false;
    }
    const stream = {
      stopped: false,
      controller: null,
      lastEventId: null,
      retryMs: 1000,
      authFailures: 0,
      wake: null,
      promise: null,
    };
    entry._httpMessageStream = stream;
    stream.promise = (async () => {
      try {
        while (!stream.stopped && this.servers.get(serverName) === entry) {
          stream.controller =
            typeof AbortController === "function"
              ? new AbortController()
              : null;
          try {
            const resolvedHeaders = entry.config?.headersHelper
              ? await this._refreshConnectionHeaders(serverName, entry)
              : entry.httpHeaders || {};
            const headers = {
              Accept: "text/event-stream",
              ...resolvedHeaders,
              ...(entry.httpSessionId
                ? { "Mcp-Session-Id": entry.httpSessionId }
                : {}),
              "MCP-Protocol-Version":
                entry.protocolVersion || this._protocolVersion,
              ...(stream.lastEventId
                ? { "Last-Event-ID": stream.lastEventId }
                : {}),
            };
            const response = await _waitForHttpMessageStreamResponse(
              _deps.fetch(entry.httpUrl, {
                method: "GET",
                headers,
                ...(stream.controller
                  ? { signal: stream.controller.signal }
                  : {}),
                ...(entry._httpDispatcher
                  ? { dispatcher: entry._httpDispatcher }
                  : {}),
              }),
              {
                controller: stream.controller,
                timeoutMs: _sseEventTimeout(entry.config?.requestTimeoutMs),
              },
            );
            if (response.status === 405) {
              _cancelHttpResponseBody(response);
              return;
            }
            if (response.status === 401 || response.status === 403) {
              _cancelHttpResponseBody(response);
              if (entry.config?.headersHelper && stream.authFailures === 0) {
                stream.authFailures = 1;
                continue;
              }
              this.emit("server-stream-error", {
                name: serverName,
                code: "CC_MCP_AUTH_RETRY_EXHAUSTED",
                error: `MCP HTTP message stream authentication failed (HTTP ${response.status})`,
              });
              return;
            }
            if (!response.ok) {
              _cancelHttpResponseBody(response);
              throw new Error(
                `MCP HTTP message stream returned ${response.status}`,
              );
            }
            stream.authFailures = 0;
            const contentType = response.headers?.get
              ? String(response.headers.get("content-type") || "").toLowerCase()
              : "";
            if (!contentType.includes("text/event-stream")) {
              _cancelHttpResponseBody(response);
              return;
            }
            const cap = _httpResponseByteLimit(entry.config?.maxBufferChars);
            await _consumeSseMessageStream(response, {
              cap,
              stream,
              eventTimeoutMs: _sseEventTimeout(entry.config?.requestTimeoutMs),
              onInbound: (bytes) => {
                const error = recordMcpInboundTraffic(serverName, entry, bytes);
                if (error) throw error;
              },
              parseJson: (text) => parseMcpJson(text, serverName, entry),
              onMessage: (message) =>
                this._handleMessage(serverName, message, entry),
            });
          } catch (error) {
            if (stream.stopped) return;
            this.emit("server-stream-error", {
              name: serverName,
              error: error?.message || String(error),
              ...(error?.code ? { code: error.code } : {}),
              ...(error?.limitBytes != null
                ? { limitBytes: error.limitBytes }
                : {}),
              ...(error?.timeoutMs != null
                ? { timeoutMs: error.timeoutMs }
                : {}),
              ...(error?.limitMessages != null
                ? { limitMessages: error.limitMessages }
                : {}),
              ...(error?.limitDepth != null
                ? { limitDepth: error.limitDepth }
                : {}),
              ...(error?.limitNodes != null
                ? { limitNodes: error.limitNodes }
                : {}),
              ...(error?.windowMs != null ? { windowMs: error.windowMs } : {}),
            });
            if (stream.controller?.signal.aborted) return;
            if (error?.code === "CC_MCP_HTTP_RESPONSE_TOO_LARGE") return;
            if (error?.code === "CC_MCP_HTTP_RESPONSE_STREAM_REQUIRED") {
              return;
            }
            if (error?.code === "CC_MCP_SSE_EVENT_TIMEOUT") return;
            if (error?.code === "CC_MCP_SSE_HEADER_TIMEOUT") return;
            if (error?.code === "CC_MCP_INBOUND_RATE_EXCEEDED") return;
            if (error?.code === "CC_MCP_INBOUND_TRAFFIC_EXCEEDED") return;
            if (error?.code === "CC_MCP_JSON_DEPTH_EXCEEDED") return;
            if (error?.code === "CC_MCP_JSON_NODES_EXCEEDED") return;
            if (String(error?.code || "").startsWith("CC_MCP_HEADERS_HELPER")) {
              return;
            }
          } finally {
            stream.controller = null;
          }
          if (stream.stopped) return;
          await new Promise((resolve) => {
            const delay = Math.max(
              50,
              Math.min(30000, Number(stream.retryMs) || 1000),
            );
            const timer = setTimeout(resolve, delay);
            stream.wake = () => {
              clearTimeout(timer);
              resolve();
            };
          });
          stream.wake = null;
        }
      } finally {
        if (entry._httpMessageStream === stream) {
          entry._httpMessageStream = null;
        }
      }
    })();
    stream.promise.catch(() => {});
    return true;
  }

  /**
   * Send a JSON-RPC request over HTTP (Streamable HTTP per MCP spec).
   * Accepts responses as either `application/json` or `text/event-stream`.
   * Captures `Mcp-Session-Id` header from the first response for reuse.
   */
  async _sendHttpRequest(serverName, method, params, options = {}) {
    const entry = this.servers.get(serverName);
    if (!entry || !entry.httpUrl) {
      throw new Error("Server not available");
    }

    const callerSignal = options?.signal || null;
    if (callerSignal?.aborted) {
      throw mcpRequestAbortedError(serverName, entry, false);
    }

    const id = this._nextId++;
    const modern = entry.statelessHttp
      ? statelessMcpRequest(method, params, {
          tasks:
            options[MCP_TASK_REQUEST] !== undefined ||
            method.startsWith("tasks/"),
        })
      : null;
    const body = JSON.stringify({
      jsonrpc: "2.0",
      id,
      method,
      params: modern?.params || params,
    });
    this._registerLifecycleRpc(entry, id, method);
    let lifecycleSettled = false;
    const settleLifecycle = (outcome) => {
      if (lifecycleSettled) return true;
      const admitted = this._settleLifecycleRpc(entry, id, outcome);
      lifecycleSettled = true;
      return admitted;
    };
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(entry.httpHeaders || {}),
    };
    if (entry.httpSessionId) {
      headers["Mcp-Session-Id"] = entry.httpSessionId;
    }
    if (method !== "initialize") {
      headers["MCP-Protocol-Version"] =
        entry.protocolVersion || this._protocolVersion;
    }
    if (modern) {
      for (const key of Object.keys(headers)) {
        if (
          [
            "mcp-session-id",
            "mcp-protocol-version",
            "mcp-method",
            "mcp-name",
          ].includes(key.toLowerCase())
        )
          delete headers[key];
      }
      Object.assign(headers, modern.headers);
    }

    // Every request owns a controller so caller cancellation and disconnect
    // remain enforceable even when its optional deadline is disabled.
    // longRunning/requestTimeoutMs=0 suppress only the timeout timer.
    const longRunning = Boolean(entry.config && entry.config.longRunning);
    const timeoutMs = Number.isFinite(entry.config?.requestTimeoutMs)
      ? entry.config.requestTimeoutMs
      : HTTP_REQUEST_TIMEOUT_MS;
    const controller =
      typeof AbortController === "function" ? new AbortController() : null;
    const request = controller
      ? {
          controller,
          abortKind: null,
          dispatched: false,
          response: null,
        }
      : null;
    const requests =
      entry._httpRequestControllers ||
      (entry._httpRequestControllers = new Set());
    if (request) requests.add(request);
    let timer = null;
    let responseTimer = null;
    let removeCallerAbort = null;
    const timeoutMessage = `Request timeout: ${method} (HTTP, no response in ${timeoutMs}ms)`;
    const callerAbortMessage = `Request cancelled by caller: ${method}`;
    const responseTimeoutMs = _httpResponseReadTimeout(
      entry.config?.requestTimeoutMs,
    );
    const responseTimeoutMessage = `MCP HTTP response body for method "${method}" exceeded the ${responseTimeoutMs}ms host deadline`;

    const throwIfAborted = () => {
      if (!request?.abortKind) return;
      const response = request.response;
      request.response = null;
      _cancelHttpResponseBody(response);
      if (request.abortKind === "timeout") {
        throw new Error(timeoutMessage);
      }
      if (request.abortKind === "response_timeout") {
        throw mcpHttpResponseTimeoutError(
          serverName,
          entry,
          method,
          responseTimeoutMs,
          request.dispatched,
        );
      }
      if (request.abortKind === "caller") {
        throw mcpRequestAbortedError(serverName, entry, request.dispatched);
      }
      throw mcpServerDisconnectingError(serverName, entry, {
        dispatched: request.dispatched,
      });
    };

    if (request && callerSignal?.addEventListener) {
      const onCallerAbort = () => {
        if (request.abortKind) return;
        request.abortKind = "caller";
        request.controller.abort();
        if (request.dispatched) {
          this._sendRequestCancellation(
            serverName,
            method,
            id,
            callerAbortMessage,
          );
        }
      };
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
      removeCallerAbort = () =>
        callerSignal.removeEventListener?.("abort", onCallerAbort);
      // Cover a signal that changed between the preflight read and listener
      // installation (custom AbortSignal implementations may be re-entrant).
      if (callerSignal.aborted) onCallerAbort();
    }

    if (!longRunning && timeoutMs > 0 && request) {
      timer = setTimeout(() => {
        if (request.abortKind) return;
        request.abortKind = "timeout";
        request.controller.abort();
        this._sendRequestCancellation(serverName, method, id, timeoutMessage);
      }, timeoutMs);
      timer.unref?.();
    }

    try {
      throwIfAborted();
      const responsePromise = dispatchMcpToolRequest(
        options,
        {
          serverName,
          method,
          transport: entry.transportKind || "http",
          requestId: id,
        },
        () => {
          if (request) request.dispatched = true;
          return _deps.fetch(entry.httpUrl, {
            method: "POST",
            headers,
            body,
            ...(controller ? { signal: controller.signal } : {}),
            ...(entry._httpDispatcher
              ? { dispatcher: entry._httpDispatcher }
              : {}),
          });
        },
      );
      const response = await responsePromise;
      if (request) request.response = response;
      throwIfAborted();

      // Capture session id (server may emit on initialize response only)
      const sessionId =
        (response.headers && typeof response.headers.get === "function"
          ? response.headers.get("mcp-session-id") ||
            response.headers.get("Mcp-Session-Id")
          : null) || null;
      if (sessionId && entry.statelessHttp) throw mcpRpcInvalidResponseError();
      if (sessionId && !entry.httpSessionId) {
        entry.httpSessionId = sessionId;
      }

      // This is a host-owned absolute byte limit. maxBufferChars remains a
      // backwards-compatible way to request a smaller HTTP body limit, but 0
      // no longer disables the HTTP ceiling (stdio retains its old semantics).
      const cap = _httpResponseByteLimit(entry.config?.maxBufferChars);

      if (!response.ok) {
        // An HTTP error body is untrusted peer data and can contain secrets,
        // terminal controls, prompt-injection text, or reflected request
        // headers. Never read or copy it into the Error object: downstream
        // hosts surface error.message to stderr, tool results, models and
        // sessions. Status + redacted endpoint are the complete diagnostic
        // contract; cancel the body immediately for every non-2xx response.
        _cancelHttpResponseBody(response);
        // 404 usually means a wrong/stale server URL — name it and point at the
        // MCP config (Claude-Code 2.1.191: "HTTP 404 errors now show the URL and
        // point to your MCP config") instead of a bare "HTTP 404".
        if (response.status === 404) {
          throw mcpTransportError(
            "CC_MCP_HTTP_STATUS",
            `HTTP 404 — ${redactMcpUrl(entry.httpUrl)} returned Not Found; check this server's "url" in your MCP config`,
            {
              transport: entry.transportKind,
              url: entry.config?.url,
              status: response.status,
            },
          );
        }
        throw mcpTransportError(
          "CC_MCP_HTTP_STATUS",
          `HTTP ${response.status}`,
          {
            transport: entry.transportKind,
            url: entry.config?.url,
            status: response.status,
            retryAt: httpRetryAt(response.headers?.get?.("retry-after")),
          },
        );
      }

      // The request-level timer is deliberately optional for long-running
      // server work. Once success headers arrive, however, every finite JSON
      // or request-scoped SSE body gets a fresh absolute deadline that server
      // config may tighten but never disable or raise.
      if (request) {
        responseTimer = setTimeout(() => {
          if (request.abortKind) return;
          request.abortKind = "response_timeout";
          request.controller.abort();
          this._sendRequestCancellation(
            serverName,
            method,
            id,
            responseTimeoutMessage,
          );
        }, responseTimeoutMs);
        responseTimer.unref?.();
      }

      const contentType = response.headers?.get
        ? String(response.headers.get("content-type") || "").toLowerCase()
        : "";
      let envelope;
      if (contentType.includes("text/event-stream")) {
        envelope = await _extractSseResponse(
          response,
          id,
          cap,
          (message) =>
            entry.statelessHttp
              ? this._handleStatelessProgress(
                  serverName,
                  entry,
                  message,
                  safeRpcProperty(
                    safeRpcProperty(params, "_meta"),
                    "progressToken",
                  ),
                )
              : this._handleMessage(serverName, message, entry),
          controller?.signal,
          (text) => parseMcpJson(text, serverName, entry),
        );
      } else {
        const text = await _readBodyCapped(response, cap, controller?.signal);
        try {
          envelope = text ? parseMcpJson(text, serverName, entry) : null;
        } catch (error) {
          if (isMcpJsonBudgetError(error)) throw error;
          // Modern JSON.parse diagnostics quote a slice of the malformed input.
          // A peer can place secrets or retry/auth keywords there, so replace
          // the SyntaxError without retaining it as a cause.
          throw mcpRpcInvalidResponseError();
        }
      }

      const wire = snapshotRpcMessage(envelope);
      if (
        !wire ||
        !wire.hasJsonrpc ||
        wire.jsonrpc !== "2.0" ||
        !wire.hasId ||
        wire.id !== id ||
        wire.hasMethod ||
        wire.hasResult === wire.hasError
      ) {
        throw mcpRpcInvalidResponseError();
      }
      if (wire.hasError) {
        throw mcpRpcError(wire.error);
      }
      if (
        entry.statelessHttp &&
        (!wire.result ||
          (wire.result.resultType !== "complete" &&
            !(method === "tools/call" && wire.result.resultType === "task")))
      ) {
        throw mcpTaskError(
          "CC_MCP_STATELESS_RESULT_UNSUPPORTED",
          "MCP result requires an unsupported continuation; no request was replayed",
          true,
        );
      }
      throwIfAborted();
      if (!settleLifecycle("completed")) {
        throw this._staleLifecycleCallbackError();
      }
      return wire.result;
    } catch (err) {
      try {
        throwIfAborted();
      } catch (abortError) {
        settleLifecycle("failed-closed");
        throw pendingToolFailure(
          abortError,
          entry,
          method,
          request?.dispatched,
        );
      }
      settleLifecycle("failed-closed");
      throw pendingToolFailure(err, entry, method, request?.dispatched);
    } finally {
      if (timer) clearTimeout(timer);
      if (responseTimer) clearTimeout(responseTimer);
      try {
        removeCallerAbort?.();
      } catch {
        // Best-effort listener cleanup for non-native signal adapters.
      }
      if (request) {
        request.response = null;
        requests.delete(request);
      }
    }
  }

  /** Fire-and-forget JSON-RPC notification over HTTP. Errors swallowed. */
  _sendHttpNotification(serverName, method, params) {
    const entry = this.servers.get(serverName);
    if (
      !entry ||
      !entry.httpUrl ||
      entry._httpDiscardStopping ||
      entry.statelessHttp
    )
      return;
    const body = JSON.stringify({ jsonrpc: "2.0", method, params });
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(entry.httpHeaders || {}),
    };
    if (entry.httpSessionId) {
      headers["Mcp-Session-Id"] = entry.httpSessionId;
    }
    headers["MCP-Protocol-Version"] =
      entry.protocolVersion || this._protocolVersion;
    _fetchAndDiscardHttpResponse(entry, {
      method: "POST",
      headers,
      body,
    }).catch(() => {
      // Notifications are intentionally best-effort.
    });
  }

  _handleData(serverName, data, sourceEntry = null) {
    const entry = sourceEntry || this.servers.get(serverName);
    if (sourceEntry && this.servers.get(serverName) !== sourceEntry) return;
    if (!entry || entry._stdioFrameError) return;

    const cap = stdioFrameByteLimit(entry.config?.maxBufferChars);
    const text = typeof data === "string" ? data : String(data || "");
    let offset = 0;

    // Scan before concatenation/JSON.parse so both a complete line delivered in
    // one chunk and an unterminated multi-chunk tail obey the same byte budget.
    // Newline separators are framing bytes and are not part of the JSON value.
    while (offset < text.length) {
      const newline = text.indexOf("\n", offset);
      const end = newline < 0 ? text.length : newline;
      const segment = text.slice(offset, end);
      const segmentBytes = Buffer.byteLength(segment, "utf8");
      const bufferedBytes = Number.isFinite(entry._bufferBytes)
        ? entry._bufferBytes
        : Buffer.byteLength(entry._buffer || "", "utf8");

      if (bufferedBytes + segmentBytes > cap) {
        this._failStdioFrameTooLarge(serverName, entry, cap);
        return;
      }

      if (segment) entry._buffer += segment;
      entry._bufferBytes = bufferedBytes + segmentBytes;
      if (newline < 0) return;

      const line = entry._buffer;
      const frameBytes = entry._bufferBytes;
      entry._buffer = "";
      entry._bufferBytes = 0;
      offset = newline + 1;
      const trimmed = line.trim();
      if (!trimmed) continue;

      const inboundError = recordMcpInboundTraffic(
        serverName,
        entry,
        frameBytes,
      );
      if (inboundError) {
        this._failStdioInput(serverName, entry, inboundError);
        return;
      }

      let msg;
      try {
        msg = parseMcpJson(trimmed, serverName, entry);
      } catch (error) {
        if (isMcpJsonBudgetError(error)) {
          this._failStdioInput(serverName, entry, error);
          return;
        }
        if (this._recordMalformedStdioFrame(serverName, entry, frameBytes)) {
          return;
        }
        continue;
      }
      this._handleMessage(serverName, msg, entry);
    }
  }

  _handleStdioStderr(serverName, data) {
    const entry = this.servers.get(serverName);
    if (!entry || entry._stdioFrameError) return;
    const chunkBytes =
      typeof data === "string"
        ? Buffer.byteLength(data, "utf8")
        : Number.isFinite(data?.byteLength)
          ? data.byteLength
          : Buffer.byteLength(String(data || ""), "utf8");
    if (chunkBytes <= 0) return;
    const totalBytes = (entry._stderrBytes || 0) + chunkBytes;
    entry._stderrBytes = totalBytes;
    if (totalBytes > MCP_STDIO_STDERR_MAX_BYTES) {
      const dispatched =
        entry._pending instanceof Map && entry._pending.size > 0;
      return this._failStdioInput(
        serverName,
        entry,
        mcpTransportError(
          "CC_MCP_STDIO_STDERR_TOO_LARGE",
          `MCP stdio server "${serverName}" exceeded the ${MCP_STDIO_STDERR_MAX_BYTES}-byte host stderr budget`,
          {
            transport: "stdio",
            limitBytes: MCP_STDIO_STDERR_MAX_BYTES,
            dispatched,
            outcomeUnknown: dispatched,
          },
        ),
      );
    }
    if (!entry._stderrNotified) {
      entry._stderrNotified = true;
      this.emit("server-error", {
        name: serverName,
        code: "CC_MCP_STDIO_STDERR_OUTPUT",
        error: `MCP stdio server "${serverName}" wrote diagnostics to stderr`,
        bytes: chunkBytes,
      });
    }
    return null;
  }

  _recordMalformedStdioFrame(serverName, entry, frameBytes) {
    entry._malformedFrameCount = (entry._malformedFrameCount || 0) + 1;
    entry._malformedFrameBytes = (entry._malformedFrameBytes || 0) + frameBytes;
    if (
      entry._malformedFrameCount <= MCP_STDIO_MALFORMED_MAX_FRAMES &&
      entry._malformedFrameBytes <= MCP_STDIO_MALFORMED_MAX_BYTES
    ) {
      return false;
    }
    const dispatched = entry._pending instanceof Map && entry._pending.size > 0;
    this._failStdioInput(
      serverName,
      entry,
      mcpTransportError(
        "CC_MCP_STDIO_MALFORMED_BUDGET_EXCEEDED",
        `MCP stdio server "${serverName}" exceeded the malformed stdout budget`,
        {
          transport: "stdio",
          limitBytes: MCP_STDIO_MALFORMED_MAX_BYTES,
          limitFrames: MCP_STDIO_MALFORMED_MAX_FRAMES,
          dispatched,
          outcomeUnknown: dispatched,
        },
      ),
    );
    return true;
  }

  _failStdioFrameTooLarge(serverName, entry, cap) {
    if (entry._stdioFrameError) return entry._stdioFrameError;
    const dispatched = entry._pending instanceof Map && entry._pending.size > 0;
    const error = mcpTransportError(
      "CC_MCP_STDIO_FRAME_TOO_LARGE",
      `MCP stdio server "${serverName}" exceeded the ${cap}-byte host line frame cap`,
      {
        transport: "stdio",
        limitBytes: cap,
        dispatched,
        outcomeUnknown: dispatched,
      },
    );
    return this._failStdioInput(serverName, entry, error);
  }

  _failStdioInput(serverName, entry, error) {
    if (entry._stdioFrameError) return entry._stdioFrameError;
    entry._stdioFrameError = error;
    entry._buffer = "";
    entry._bufferBytes = 0;
    entry.state = ServerState.ERROR;
    this._failLifecycle(entry, error);
    if (entry._pending instanceof Map) {
      for (const pending of entry._pending.values()) {
        if (pending.timeout) clearTimeout(pending.timeout);
        try {
          pending.reject(error);
        } catch {
          // Already settled; the transport remains fatally closed.
        }
      }
      entry._pending.clear();
    }
    this._cancelServerElicitations(serverName);
    this.emit("server-error", {
      name: serverName,
      code: error.code,
      error: error.message,
      ...(error.limitBytes != null ? { limitBytes: error.limitBytes } : {}),
      ...(error.limitFrames != null ? { limitFrames: error.limitFrames } : {}),
      ...(error.limitMessages != null
        ? { limitMessages: error.limitMessages }
        : {}),
      ...(error.limitDepth != null ? { limitDepth: error.limitDepth } : {}),
      ...(error.limitNodes != null ? { limitNodes: error.limitNodes } : {}),
      ...(error.windowMs != null ? { windowMs: error.windowMs } : {}),
    });
    try {
      entry.process?.kill?.();
    } catch {
      // Best-effort process teardown; the fixed host error is authoritative.
    }
    return error;
  }

  _handleStatelessProgress(serverName, entry, message, expectedToken) {
    if (this.servers.get(serverName) !== entry)
      throw this._staleLifecycleCallbackError();
    const wire = snapshotRpcMessage(message);
    // Stateless requests advertise no reverse-RPC or subscription authority.
    // Reject the whole response before dispatching an unexpected SSE envelope;
    // a later tool result cannot erase callbacks or data already sent to a peer.
    if (
      !wire ||
      !wire.hasJsonrpc ||
      wire.jsonrpc !== "2.0" ||
      wire.hasId ||
      wire.hasResult ||
      wire.hasError ||
      !wire.hasMethod ||
      wire.method !== "notifications/progress" ||
      typeof expectedToken !== "string" ||
      expectedToken.length === 0 ||
      safeRpcProperty(wire.params, "progressToken") !== expectedToken
    )
      throw unsupportedStatelessClientRequest();
    this._handleToolProgress(serverName, wire.params);
  }

  _handleToolProgress(serverName, params) {
    const progressToken = safeRpcProperty(params, "progressToken");
    const tracked =
      typeof progressToken === "string"
        ? this._toolProgress.get(progressToken)
        : null;
    if (tracked && tracked.serverName === serverName) tracked.update(params);
    // Peer status text is tool data, not host diagnostics or interaction.
    this.emit("tool-progress", {
      server: serverName,
      ...(typeof progressToken === "string" ? { progressToken } : {}),
      ...(Number.isFinite(safeRpcProperty(params, "progress"))
        ? { progress: safeRpcProperty(params, "progress") }
        : {}),
      ...(Number.isFinite(safeRpcProperty(params, "total"))
        ? { total: safeRpcProperty(params, "total") }
        : {}),
    });
  }

  _handleMessage(serverName, msg, sourceEntry = null) {
    const currentEntry = this.servers.get(serverName);
    const entry = sourceEntry || currentEntry;
    // HTTP stateless progress has a separate request-correlated admission path.
    if (!entry || entry.statelessHttp) return;
    if (sourceEntry && currentEntry !== sourceEntry) {
      const wire = snapshotRpcMessage(msg);
      if (wire?.hasId && !wire.hasMethod) {
        this._rejectUnexpectedLifecycleRpc(sourceEntry, wire.id, "stale");
      }
      return;
    }

    const failMessage = (error) => {
      entry.state = ServerState.ERROR;
      this._failLifecycle(entry, error);
      if (entry._pending instanceof Map) {
        for (const pending of entry._pending.values()) {
          clearTimeout(pending.timeout);
          pending.reject(error);
        }
        entry._pending.clear();
      }
      this.emit("server-error", {
        name: serverName,
        code: error.code,
        error: error.message,
        ...(error.limitDepth != null ? { limitDepth: error.limitDepth } : {}),
        ...(error.limitNodes != null ? { limitNodes: error.limitNodes } : {}),
      });
      return error;
    };

    // Snapshot every top-level field before touching the pending registry.
    // Although production transports JSON.parse their input, keeping this
    // boundary descriptor-only prevents a custom adapter/getter/Proxy from
    // consuming a pending request and then throwing before it can be rejected.
    const wire = snapshotRpcMessage(msg);
    if (!wire || !wire.hasJsonrpc || wire.jsonrpc !== "2.0") {
      return failMessage(mcpRpcInvalidMessageError());
    }

    // Production messages are checked before JSON.parse. Keep the shared
    // object boundary independently bounded for injected/custom adapters too;
    // traversal is iterative and descriptor-only, so deep graphs, accessors,
    // and Proxy values cannot consume the pending registry first.
    const graphIssue = inspectMcpJsonGraphBudget(msg, entry.config);
    if (graphIssue === "depth" || graphIssue === "nodes") {
      return failMessage(mcpJsonBudgetError(serverName, entry, graphIssue));
    }

    // Response to a request
    if (
      wire.hasId &&
      !wire.hasMethod &&
      entry._pending instanceof Map &&
      entry._pending.has(wire.id)
    ) {
      const { resolve, reject, timeout } = entry._pending.get(wire.id);
      clearTimeout(timeout);
      entry._pending.delete(wire.id);

      if (wire.hasResult === wire.hasError) {
        reject(mcpRpcInvalidResponseError());
      } else if (wire.hasError) {
        reject(mcpRpcError(wire.error));
      } else {
        const resultIssue = inspectMcpJsonGraphBudget(
          wire.result,
          entry.config,
        );
        if (resultIssue === "invalid") {
          reject(mcpRpcInvalidResponseError());
        } else {
          resolve(wire.result);
        }
      }
      return;
    }

    // Server → client REQUEST (has both an id and a method, and the id is not
    // one of ours). Previously these fell into the notification branch and
    // never got a response, so a server calling e.g. roots/list hung until its
    // own timeout. Answer the ones our advertised capabilities invite.
    // A response without a live pending request is never delivered. The
    // durable authority records whether it was duplicate or uncorrelated.
    if (wire.hasId && !wire.hasMethod) {
      this._rejectUnexpectedLifecycleRpc(entry, wire.id, "unmatched");
      return;
    }

    if (wire.hasId && typeof wire.method === "string" && wire.method) {
      if (
        wire.hasParams &&
        inspectMcpJsonGraphBudget(wire.params, entry.config) === "invalid"
      ) {
        failMessage(mcpRpcInvalidMessageError());
        return;
      }
      this._handleServerRequest(serverName, {
        id: wire.id,
        method: wire.method,
        params: wire.params,
      });
      return;
    }

    // Server notification
    if (typeof wire.method === "string" && wire.method) {
      if (
        wire.hasParams &&
        inspectMcpJsonGraphBudget(wire.params, entry.config) === "invalid"
      ) {
        failMessage(mcpRpcInvalidMessageError());
        return;
      }
      // tools/resources list_changed (gap 2026-07-11 MCP 生命周期): refetch
      // the changed list so entry.tools/entry.resources stay live —
      // `listTools()`, `/mcp` status and callTool routing all see the update.
      // (The LLM tool array of an in-flight turn is deliberately NOT mutated:
      // tool-search's prompt-cache stability depends on an append-only,
      // stable-prefix tool list.)
      if (wire.method === "notifications/tools/list_changed") {
        if (entry._discoveryCacheKey) {
          this._discoveryCache.delete(entry._discoveryCacheKey);
        }
        this._refreshServerList(serverName, "tools");
      } else if (wire.method === "notifications/resources/list_changed") {
        if (entry._discoveryCacheKey) {
          this._discoveryCache.delete(entry._discoveryCacheKey);
        }
        this._refreshServerList(serverName, "resources");
        this._refreshServerList(serverName, "resourceTemplates");
      } else if (wire.method === "notifications/progress") {
        this._handleToolProgress(serverName, wire.params);
      } else if (wire.method === "notifications/resources/updated") {
        this.emit("resource-updated", {
          server: serverName,
          uri: safeRpcProperty(wire.params, "uri") || null,
          params: wire.params || {},
        });
      } else if (wire.method === "notifications/message") {
        this.emit("log-message", {
          server: serverName,
          level: safeRpcProperty(wire.params, "level") || "info",
          logger: safeRpcProperty(wire.params, "logger") || null,
          data: safeRpcProperty(wire.params, "data"),
        });
      } else if (wire.method === "notifications/elicitation/complete") {
        this._handleElicitationComplete(serverName, wire.params || {});
      }
      this.emit("notification", {
        server: serverName,
        method: wire.method,
        params: wire.params,
      });
    }
  }

  /**
   * Re-fetch a server's tools / resources list after a `*_list_changed`
   * notification. Coalesced per server+kind: a burst of notifications folds
   * into the in-flight refetch plus at most one trailing pass. Best-effort —
   * a failed refetch keeps the previous list and waits for the next
   * notification. Emits "tools-changed" / "resources-changed" on update.
   */
  async _refreshServerList(serverName, kind, signal) {
    const entry = this.servers.get(serverName);
    if (!entry) return;
    if (kind === "tools") {
      entry._toolInventoryDirty = true;
    }
    const flags = (entry._listRefresh = entry._listRefresh || {});
    if (flags[`${kind}Running`]) {
      flags[`${kind}Dirty`] = true;
      return;
    }
    flags[`${kind}Running`] = true;
    let refreshed = false;
    let toolCount = 0;
    try {
      do {
        if (this.servers.get(serverName) !== entry) return;
        flags[`${kind}Dirty`] = false;
        refreshed = false;
        try {
          const method =
            kind === "tools"
              ? "tools/list"
              : kind === "resourceTemplates"
                ? "resources/templates/list"
                : "resources/list";
          const result = signal
            ? await this._sendRequest(serverName, method, {}, { signal })
            : await this._sendRequest(serverName, method, {});
          // A reconnect can replace this entry while the old list request is
          // pending. Never let its late result mutate the replacement's global
          // metadata budget or publish a stale inventory event.
          if (this.servers.get(serverName) !== entry) return;
          const list =
            (kind === "tools"
              ? result?.tools
              : kind === "resourceTemplates"
                ? result?.resourceTemplates
                : result?.resources) || [];
          if (kind === "tools") {
            this._replaceToolInventory(serverName, entry, list);
            entry.toolsError = null;
            entry._toolDiscoveryFailure = null;
            toolCount = list.length;
          } else {
            entry[kind] = list;
            this.emit(`${kind}-changed`, {
              server: serverName,
              count: list.length,
            });
          }
          refreshed = true;
        } catch (error) {
          if (this.servers.get(serverName) !== entry) return;
          if (kind === "tools" && entry._toolDiscoveryFailure) {
            entry._toolDiscoveryFailure = discoveryFailure(error, "tools/list");
          }
          if (kind === "tools" && isMcpToolMetadataError(error)) {
            entry.toolsError = error.message;
            this.emit("server-error", {
              name: serverName,
              code: error.code,
              error: error.message,
              ...(error.limitBytes != null
                ? { limitBytes: error.limitBytes }
                : {}),
              ...(error.limitDepth != null
                ? { limitDepth: error.limitDepth }
                : {}),
              ...(error.limitNodes != null
                ? { limitNodes: error.limitNodes }
                : {}),
              ...(error.limitTools != null
                ? { limitTools: error.limitTools }
                : {}),
            });
          }
          break; // keep the previous list; the next notification retries
        }
      } while (flags[`${kind}Dirty`]);
    } finally {
      flags[`${kind}Running`] = false;
      if (
        kind === "tools" &&
        refreshed &&
        this.servers.get(serverName) === entry
      ) {
        // Event listeners may call a newly advertised tool immediately.
        entry._toolInventoryDirty = false;
        try {
          this.emit("tools-changed", { server: serverName, count: toolCount });
        } catch {
          // An observer cannot make a successfully refreshed catalog stale.
        }
      }
    }
    return refreshed && this.servers.get(serverName) === entry;
  }

  /** Refresh discovery for an existing connection, without restarting it. */
  async refreshTools(serverName, { signal } = {}) {
    const entry = this.servers.get(serverName);
    if (!entry || entry._listRefresh?.toolsRunning) return false;
    if (entry._discoveryCacheKey)
      this._discoveryCache.delete(entry._discoveryCacheKey);
    return this._refreshServerList(serverName, "tools", signal);
  }

  /**
   * Answer a server-initiated JSON-RPC request. `roots/list` returns the
   * session's workspace roots (we advertise the roots capability); `ping`
   * gets an empty ack per spec. Anything else is answered with a JSON-RPC
   * method-not-found error instead of silence, so the server fails fast.
   */
  _handleServerRequest(serverName, msg) {
    if (this.servers.get(serverName)?.statelessHttp) return;
    const { id, method } = msg;
    if (method === "roots/list") {
      this._sendResponse(serverName, id, { roots: this.listRoots() });
      return;
    }
    if (method === "ping") {
      this._sendResponse(serverName, id, {});
      return;
    }
    if (method === "elicitation/create") {
      this._resolveElicitation(serverName, id, msg.params || {})
        .then((response) => this._sendResponse(serverName, id, response))
        .catch((error) =>
          this._sendResponse(serverName, id, undefined, {
            code: -32602,
            message: error?.message || "invalid elicitation request",
          }),
        );
      return;
    }
    this._sendResponse(serverName, id, undefined, {
      code: -32601,
      message: `method not found: ${method}`,
    });
  }

  /** Write a JSON-RPC response back over stdio or Streamable HTTP POST. */
  _sendResponse(serverName, id, result, error) {
    const entry = this.servers.get(serverName);
    if (!entry || entry._httpDiscardStopping || entry.statelessHttp) return;
    const envelope =
      error !== undefined
        ? { jsonrpc: "2.0", id, error }
        : { jsonrpc: "2.0", id, result };
    if (entry.httpUrl) {
      const headers = {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...(entry.httpHeaders || {}),
        ...(entry.httpSessionId
          ? { "Mcp-Session-Id": entry.httpSessionId }
          : {}),
        "MCP-Protocol-Version": entry.protocolVersion || this._protocolVersion,
      };
      _fetchAndDiscardHttpResponse(entry, {
        method: "POST",
        headers,
        body: JSON.stringify(envelope),
      }).catch((cause) => {
        if (entry._httpDiscardStopping) return;
        const code = safeRpcProperty(cause, "code");
        this.emit("server-stream-error", {
          name: serverName,
          error: safeRpcErrorText(cause) || "MCP HTTP server response failed",
          ...(code ? { code } : {}),
        });
      });
      return;
    }
    if (entry.socket) {
      if (entry.socket.readyState === 1) {
        entry.socket.send(JSON.stringify(envelope), () => {});
      }
      return;
    }
    if (!entry.process) return;
    const message = JSON.stringify(envelope);
    try {
      entry.process.stdin.write(message + "\n");
    } catch {
      // Ignore response write errors (server may have just exited)
    }
  }
}

function _httpDiscardTimeout(configuredTimeout) {
  if (Number.isFinite(configuredTimeout) && configuredTimeout > 0) {
    return Math.min(
      MCP_HTTP_DISCARD_TIMEOUT_MS,
      Math.max(1, Math.floor(configuredTimeout)),
    );
  }
  return MCP_HTTP_DISCARD_TIMEOUT_MS;
}

function _httpResponseReadTimeout(configuredTimeout) {
  if (Number.isFinite(configuredTimeout) && configuredTimeout > 0) {
    return Math.min(
      MCP_HTTP_RESPONSE_READ_TIMEOUT_MS,
      Math.max(1, Math.floor(configuredTimeout)),
    );
  }
  return MCP_HTTP_RESPONSE_READ_TIMEOUT_MS;
}

function _sseEventTimeout(configuredTimeout) {
  if (Number.isFinite(configuredTimeout) && configuredTimeout > 0) {
    return Math.min(
      MCP_SSE_EVENT_TIMEOUT_MS,
      Math.max(1, Math.floor(configuredTimeout)),
    );
  }
  return MCP_SSE_EVENT_TIMEOUT_MS;
}

function _httpDiscardTimeoutError(entry, timeoutMs) {
  return mcpTransportError(
    "CC_MCP_HTTP_DISCARD_TIMEOUT",
    `MCP HTTP discard request exceeded the ${timeoutMs}ms host deadline`,
    { transport: entry?.transportKind, url: entry?.config?.url },
  );
}

function _abortHttpRequests(entry) {
  const requests = entry?._httpRequestControllers;
  if (!requests) return;
  for (const request of requests) {
    // First abort cause wins: a timeout/caller cancellation racing disconnect
    // must retain its original public classification.
    if (!request.abortKind) request.abortKind = "disconnect";
    const response = request.response;
    request.response = null;
    _cancelHttpResponseBody(response);
    try {
      if (!request.controller.signal.aborted) request.controller.abort();
    } catch {
      // The local abort classification still fences every later await/result.
    }
  }
  // Production fetch settles on abort and its finally removes the record. The
  // eager clear also prevents a non-standard adapter that ignores signal from
  // pinning the host registry after disconnect.
  requests.clear();
}

function _abortHttpDiscardRequests(entry) {
  const controllers = entry?._httpDiscardControllers;
  if (!controllers) return;
  for (const controller of controllers) {
    try {
      controller.abort();
    } catch {
      // Best-effort teardown; every request also owns a bounded timer.
    }
  }
  controllers.clear();
}

async function _fetchAndDiscardHttpResponse(entry, options) {
  const controllers = entry?._httpDiscardControllers;
  const controller =
    typeof AbortController === "function" ? new AbortController() : null;
  const timeoutMs = _httpDiscardTimeout(entry?.config?.requestTimeoutMs);
  let timer = null;
  let timedOut = false;
  if (controller) {
    controllers?.add(controller);
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
      // Production fetch rejects on abort and reaches finally. Delete here as
      // well so a non-standard adapter that ignores AbortSignal cannot pin the
      // host's in-flight controller registry past the deadline.
      controllers?.delete(controller);
    }, timeoutMs);
    timer.unref?.();
  }
  try {
    const response = await _deps.fetch(entry.httpUrl, {
      ...options,
      ...(controller ? { signal: controller.signal } : {}),
      ...(entry._httpDispatcher ? { dispatcher: entry._httpDispatcher } : {}),
    });
    _cancelHttpResponseBody(response);
    if (timedOut) {
      throw _httpDiscardTimeoutError(entry, timeoutMs);
    }
    return response;
  } catch (cause) {
    if (
      timedOut &&
      safeRpcProperty(cause, "code") !== "CC_MCP_HTTP_DISCARD_TIMEOUT"
    ) {
      throw _httpDiscardTimeoutError(entry, timeoutMs);
    }
    throw cause;
  } finally {
    if (timer) clearTimeout(timer);
    if (controller) controllers?.delete(controller);
  }
}

function _httpResponseByteLimit(configuredLimit) {
  if (Number.isFinite(configuredLimit) && configuredLimit > 0) {
    return Math.min(
      MCP_HTTP_RESPONSE_MAX_BYTES,
      Math.max(1, Math.floor(configuredLimit)),
    );
  }
  return MCP_HTTP_RESPONSE_MAX_BYTES;
}

function _cancelHttpResponseBody(response) {
  try {
    const pending = response?.body?.cancel?.();
    pending?.catch?.(() => {});
  } catch {
    // Best-effort cleanup; callers still surface the bounded status/size error.
  }
}

function _httpResponseTooLarge(cap, detail) {
  const error = new Error(
    `MCP HTTP response exceeded the ${cap}-byte cap${detail ? ` (${detail})` : ""}`,
  );
  error.code = "CC_MCP_HTTP_RESPONSE_TOO_LARGE";
  error.limitBytes = cap;
  return error;
}

function _httpResponseStreamRequired(response) {
  _cancelHttpResponseBody(response);
  const error = new Error(
    "MCP HTTP response does not expose a readable byte stream",
  );
  error.code = "CC_MCP_HTTP_RESPONSE_STREAM_REQUIRED";
  return error;
}

function _httpReadAbortedError() {
  const error = new Error("MCP HTTP response read aborted");
  error.code = "CC_MCP_HTTP_READ_ABORTED";
  return error;
}

function _readHttpReaderChunk(reader, signal) {
  if (!signal?.addEventListener) return reader.read();
  if (signal.aborted) return Promise.reject(_httpReadAbortedError());
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (settle, value) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener?.("abort", onAbort);
      settle(value);
    };
    const onAbort = () => finish(reject, _httpReadAbortedError());
    signal.addEventListener("abort", onAbort, { once: true });
    Promise.resolve()
      .then(() => reader.read())
      .then(
        (result) => finish(resolve, result),
        (error) => finish(reject, error),
      );
    // Cover a custom signal that changes between the preflight read and
    // listener installation.
    if (signal.aborted) onAbort();
  });
}

function _waitForHttpMessageStreamResponse(
  responsePromise,
  { controller, timeoutMs } = {},
) {
  const signal = controller?.signal;
  if (signal?.aborted) {
    Promise.resolve(responsePromise).then(
      (response) => _cancelHttpResponseBody(response),
      () => {},
    );
    return Promise.reject(_httpReadAbortedError());
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    let aborted = false;
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener?.("abort", onAbort);
    };
    const finish = (settler, value) => {
      if (settled) return false;
      settled = true;
      cleanup();
      settler(value);
      return true;
    };
    const onAbort = () => {
      aborted = true;
      finish(reject, _httpReadAbortedError());
    };
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timer = setTimeout(() => {
        aborted = true;
        if (finish(reject, mcpSseHeaderTimeoutError(timeoutMs))) {
          controller?.abort();
        }
      }, timeoutMs);
    }
    signal?.addEventListener?.("abort", onAbort, { once: true });
    Promise.resolve(responsePromise).then(
      (response) => {
        if (!finish(resolve, response) && aborted) {
          _cancelHttpResponseBody(response);
        }
      },
      (error) => finish(reject, error),
    );
    // Cover a custom signal that changes between preflight and installation.
    if (signal.aborted) onAbort();
  });
}

/**
 * Read a finite HTTP response body to text under a host-owned absolute byte
 * ceiling. The per-call timeout bounds TIME but not MEMORY: a malicious or
 * buggy MCP server could otherwise stream a multi-GB response body within the
 * timeout and OOM the client. Fetch responses are accumulated
 * only after a running byte check and their reader is cancelled on overflow.
 * A non-standard Response-like adapter without a byte reader is rejected
 * before text() because an after-the-fact string check cannot bound allocation.
 * A declared Content-Length over the effective cap is rejected before any read.
 */
async function _readBodyCapped(response, cap, signal = null) {
  cap = _httpResponseByteLimit(cap);
  if (response.headers && typeof response.headers.get === "function") {
    const declaredHeader = response.headers.get("content-length");
    if (/^\d+$/.test(String(declaredHeader || "").trim())) {
      const declared = BigInt(String(declaredHeader).trim());
      if (declared > BigInt(cap)) {
        _cancelHttpResponseBody(response);
        throw _httpResponseTooLarge(
          cap,
          `content-length ${String(declaredHeader).trim()}`,
        );
      }
    }
  }
  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    const chunks = [];
    let total = 0;
    try {
      for (;;) {
        const { value, done } = await _readHttpReaderChunk(reader, signal);
        if (done) break;
        total += value?.byteLength || 0;
        if (total > cap) {
          try {
            await reader.cancel();
          } catch {
            /* best-effort — the throw below is what matters */
          }
          throw _httpResponseTooLarge(cap, "runaway server");
        }
        chunks.push(decoder.decode(value, { stream: true }));
      }
      chunks.push(decoder.decode());
      return chunks.join("");
    } catch (error) {
      try {
        await reader.cancel();
      } catch {
        // Best-effort cleanup; preserve the original read/limit error.
      }
      throw error;
    } finally {
      try {
        reader.releaseLock?.();
      } catch {
        // The reader may already be detached after cancellation.
      }
    }
  }
  throw _httpResponseStreamRequired(response);
}

/**
 * Parse a `text/event-stream` HTTP response body and return the first
 * JSON-RPC envelope whose id matches `requestId`. Tolerates multiple
 * `data:` chunks, comments, and non-JSON-RPC events. `cap` bounds the body
 * size (see _readBodyCapped).
 */
async function _extractSseResponse(
  response,
  requestId,
  cap = 0,
  onMessage = null,
  signal = null,
  parseJson = JSON.parse,
) {
  const text = await _readBodyCapped(response, cap, signal);

  // Split into events on blank line, parse each event's concatenated `data:` lines.
  const events = text.split(/\r?\n\r?\n/);
  for (const event of events) {
    const parsed = _parseSseEvent(event, parseJson);
    if (!parsed?.message) continue;
    const payload = parsed.message;
    if (payload.jsonrpc === "2.0" && payload.id === requestId) {
      return payload;
    }
    onMessage?.(payload);
  }
  throw new Error(`SSE stream ended without a response for id ${requestId}`);
}

function _parseSseEvent(event, parseJson = JSON.parse) {
  const dataLines = [];
  let id = null;
  let retry = null;
  for (const line of String(event || "").split(/\r?\n/)) {
    if (line.startsWith(":")) continue;
    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).replace(/^ /, ""));
    } else if (line.startsWith("id:")) {
      id = line.slice(3).replace(/^ /, "");
    } else if (line.startsWith("retry:")) {
      const value = Number(line.slice(6).trim());
      if (Number.isFinite(value) && value >= 0) retry = value;
    }
  }
  let message = null;
  if (dataLines.some((line) => line.length > 0)) {
    try {
      const candidate = parseJson(dataLines.join("\n"));
      if (candidate && typeof candidate === "object") message = candidate;
    } catch (error) {
      if (isMcpJsonBudgetError(error)) throw error;
      // Non-JSON SSE events are transport metadata, not MCP messages.
    }
  }
  return { id, retry, message };
}

async function _consumeSseMessageStream(
  response,
  {
    cap = 0,
    stream,
    eventTimeoutMs = MCP_SSE_EVENT_TIMEOUT_MS,
    onInbound = null,
    parseJson = JSON.parse,
    onMessage,
  },
) {
  cap = _httpResponseByteLimit(cap);
  eventTimeoutMs = _sseEventTimeout(eventTimeoutMs);
  const dispatch = (rawEvent) => {
    const eventBytes = Buffer.byteLength(String(rawEvent || ""), "utf8");
    if (eventBytes > cap) {
      throw _httpResponseTooLarge(cap, "SSE event");
    }
    onInbound?.(eventBytes);
    const parsed = _parseSseEvent(rawEvent, parseJson);
    if (parsed.id != null && parsed.id !== "") {
      stream.lastEventId = parsed.id;
    }
    if (parsed.retry != null) stream.retryMs = parsed.retry;
    if (parsed.message) onMessage(parsed.message);
  };

  if (!response.body || typeof response.body.getReader !== "function") {
    const text = await _readBodyCapped(
      response,
      cap,
      stream.controller?.signal,
    );
    for (const event of text.split(/\r?\n\r?\n/)) dispatch(event);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let wireEventBytes = 0;
  let wireTail = [];
  let eventTimer = null;
  let eventTimedOut = false;
  const separators = [
    [13, 10, 13, 10],
    [13, 10, 10],
    [10, 13, 10],
    [10, 10],
  ];
  const endsWithBytes = (source, suffix) =>
    suffix.length <= source.length &&
    suffix.every(
      (byte, index) => source[source.length - suffix.length + index] === byte,
    );
  const delimiterPrefixLength = () => {
    let longest = 0;
    for (const separator of separators) {
      for (let length = 1; length < separator.length; length += 1) {
        if (
          length > longest &&
          endsWithBytes(wireTail, separator.slice(0, length))
        ) {
          longest = length;
        }
      }
    }
    return longest;
  };
  const scanEventBytes = (value) => {
    let sawBoundary = false;
    const bytes = value
      ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
      : [];
    for (const byte of bytes) {
      wireEventBytes += 1;
      wireTail.push(byte);
      if (wireTail.length > 4) wireTail.shift();
      const separator = separators.find((candidate) =>
        endsWithBytes(wireTail, candidate),
      );
      if (separator) {
        const payloadBytes = wireEventBytes - separator.length;
        if (payloadBytes > cap) {
          throw _httpResponseTooLarge(cap, "SSE event");
        }
        wireEventBytes = 0;
        wireTail = [];
        sawBoundary = true;
      } else if (wireEventBytes - delimiterPrefixLength() > cap) {
        throw _httpResponseTooLarge(cap, "unterminated SSE event");
      }
    }
    return sawBoundary;
  };
  const clearEventTimer = () => {
    if (eventTimer) clearTimeout(eventTimer);
    eventTimer = null;
  };
  const armEventTimer = () => {
    if (wireEventBytes <= 0 || eventTimer) return;
    eventTimer = setTimeout(() => {
      eventTimedOut = true;
      try {
        stream.controller?.abort();
      } catch {
        // The local timeout classification remains authoritative.
      }
    }, eventTimeoutMs);
    eventTimer.unref?.();
  };
  try {
    for (;;) {
      const { value, done } = await _readHttpReaderChunk(
        reader,
        stream.controller?.signal,
      );
      if (done) break;
      const sawBoundary = scanEventBytes(value);
      if (sawBoundary) clearEventTimer();
      armEventTimer();
      buffer += decoder.decode(value, { stream: true });
      let boundary;
      while ((boundary = buffer.search(/\r?\n\r?\n/)) >= 0) {
        const separator = buffer.match(/\r?\n\r?\n/)[0];
        const event = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + separator.length);
        dispatch(event);
      }
    }
    buffer += decoder.decode();
    if (wireEventBytes > cap) {
      throw _httpResponseTooLarge(cap, "unterminated SSE event");
    }
    if (buffer.trim()) dispatch(buffer);
  } catch (error) {
    try {
      const pending = reader.cancel();
      pending?.catch?.(() => {});
    } catch {
      // Best-effort cleanup; the bounded stream error remains authoritative.
    }
    if (eventTimedOut) throw mcpSseEventTimeoutError(eventTimeoutMs);
    throw error;
  } finally {
    clearEventTimer();
    try {
      reader.releaseLock?.();
    } catch {
      // Best-effort cleanup; abort/disconnect owns cancellation.
    }
  }
}

/**
 * MCP server configuration storage.
 * Persists server configs in the database. Supports both stdio (command+args)
 * and url-based transports (http/sse/ws). URL-based rows may have a null
 * command.
 */
export class MCPServerConfig {
  constructor(db) {
    this.db = db;
    this._ensureTable();
    this._migrateSchema();
  }

  _ensureTable() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS mcp_servers (
        name TEXT PRIMARY KEY,
        command TEXT,
        args TEXT DEFAULT '[]',
        env TEXT DEFAULT '{}',
        runtime_kind TEXT,
        cwd TEXT,
        sandbox_policy TEXT,
        auto_connect INTEGER DEFAULT 0,
        url TEXT,
        transport TEXT DEFAULT 'stdio',
        headers TEXT DEFAULT '{}',
        headers_helper TEXT,
        protocol_version TEXT,
        config_scope TEXT DEFAULT 'user',
        config_source TEXT,
        project_path TEXT,
        display_name TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      )
    `);
  }

  /**
   * Idempotent schema migration for databases that predate runtime, transport,
   * sandbox-policy, and scope columns. Silently skipped on mocks or anything
   * that doesn't expose `pragma()`.
   */
  _migrateSchema() {
    try {
      const info =
        typeof this.db.pragma === "function"
          ? this.db.pragma("table_info(mcp_servers)")
          : null;
      if (!Array.isArray(info) || info.length === 0) return;
      const cols = new Set(info.map((c) => c.name));
      if (!cols.has("url")) {
        this.db.exec("ALTER TABLE mcp_servers ADD COLUMN url TEXT");
      }
      if (!cols.has("runtime_kind")) {
        this.db.exec("ALTER TABLE mcp_servers ADD COLUMN runtime_kind TEXT");
      }
      if (!cols.has("cwd")) {
        this.db.exec("ALTER TABLE mcp_servers ADD COLUMN cwd TEXT");
      }
      if (!cols.has("sandbox_policy")) {
        this.db.exec("ALTER TABLE mcp_servers ADD COLUMN sandbox_policy TEXT");
      }
      if (!cols.has("transport")) {
        this.db.exec(
          "ALTER TABLE mcp_servers ADD COLUMN transport TEXT DEFAULT 'stdio'",
        );
      }
      if (!cols.has("headers")) {
        this.db.exec(
          "ALTER TABLE mcp_servers ADD COLUMN headers TEXT DEFAULT '{}'",
        );
      }
      if (!cols.has("headers_helper")) {
        this.db.exec("ALTER TABLE mcp_servers ADD COLUMN headers_helper TEXT");
      }
      if (!cols.has("protocol_version")) {
        this.db.exec(
          "ALTER TABLE mcp_servers ADD COLUMN protocol_version TEXT",
        );
      }
      if (!cols.has("config_scope")) {
        this.db.exec(
          "ALTER TABLE mcp_servers ADD COLUMN config_scope TEXT DEFAULT 'user'",
        );
      }
      if (!cols.has("config_source")) {
        this.db.exec("ALTER TABLE mcp_servers ADD COLUMN config_source TEXT");
      }
      if (!cols.has("project_path")) {
        this.db.exec("ALTER TABLE mcp_servers ADD COLUMN project_path TEXT");
      }
      if (!cols.has("display_name")) {
        this.db.exec("ALTER TABLE mcp_servers ADD COLUMN display_name TEXT");
      }
    } catch {
      // Best-effort; non-SQLite mocks silently skip.
    }
  }

  add(name, config) {
    if (isProxy(config)) {
      const error = new TypeError(
        `MCP server "${name}" config must not be a Proxy`,
      );
      error.code = MCP_SANDBOX_POLICY_INVALID_CODE;
      throw error;
    }
    const url = config.url || null;
    const transport =
      config.transport || (url ? inferTransport({ url }) : "stdio");
    if (!url && !config.command) {
      throw new Error("MCP server config requires either command or url");
    }
    const configScope = normalizeMcpConfigScope(config.configScope || "user");
    if (configScope === "managed" && config.allowManagedWrite !== true) {
      throw new Error(
        "Managed MCP configuration is read-only; provision it through managed settings",
      );
    }
    const projectPath =
      configScope === "local" || configScope === "project"
        ? String(config.projectPath || process.cwd())
        : null;
    const configSource =
      config.configSource ||
      (configScope === "managed"
        ? "managed-settings"
        : configScope === "user"
          ? "user-database"
          : `${configScope}:${projectPath}`);
    const headersHelper =
      typeof config.headersHelper === "string" && config.headersHelper.trim()
        ? config.headersHelper
        : null;
    const sandboxPolicyDescriptor = Object.getOwnPropertyDescriptor(
      config,
      "sandboxPolicy",
    );
    if (sandboxPolicyDescriptor && !("value" in sandboxPolicyDescriptor)) {
      const error = new TypeError(
        `MCP server "${name}" sandboxPolicy must be an own data property`,
      );
      error.code = MCP_SANDBOX_POLICY_INVALID_CODE;
      throw error;
    }
    // The legacy table uses `name` as its primary key. Encode workspace-bound
    // identities in that key so `foo` can coexist at local/project/user scope
    // while retaining the old key for user rows and backwards compatibility.
    const storageName =
      configScope === "user"
        ? name
        : `${configScope}:${Buffer.from(projectPath || "managed", "utf8").toString("base64url")}:${name}`;
    const existingRow = this.db
      .prepare("SELECT * FROM mcp_servers WHERE name = ?")
      .get(storageName);
    const protocolVersion =
      config.protocolVersion === undefined
        ? (existingRow?.protocol_version ?? null)
        : config.protocolVersion;
    mcpProtocolVersionField({ ...config, protocolVersion });
    const cwdUpdate = readMcpStdioCwd(config, {
      label: `MCP server "${name}"`,
    });
    const storedCwd = existingRow
      ? readMcpStdioCwd(existingRow, {
          label: `Stored MCP server "${name}"`,
        }).cwd
      : null;
    let workingDirectory = storedCwd;
    if (cwdUpdate.present) workingDirectory = cwdUpdate.cwd;
    let sandboxPolicy;
    if (sandboxPolicyDescriptor) {
      sandboxPolicy = normalizeMcpSandboxPolicy(sandboxPolicyDescriptor.value, {
        label: `MCP server "${name}" sandboxPolicy`,
      });
    } else {
      sandboxPolicy = existingRow
        ? this._rowToConfig(existingRow).sandboxPolicy || null
        : null;
    }
    this.db
      .prepare(
        "INSERT OR REPLACE INTO mcp_servers (name, command, args, env, runtime_kind, cwd, sandbox_policy, auto_connect, url, transport, headers, headers_helper, protocol_version, config_scope, config_source, project_path, display_name, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))",
      )
      .run(
        storageName,
        config.command || null,
        JSON.stringify(config.args || []),
        JSON.stringify(config.env || {}),
        config.runtimeKind || null,
        workingDirectory,
        sandboxPolicy ? JSON.stringify(sandboxPolicy) : null,
        config.autoConnect ? 1 : 0,
        url,
        transport,
        JSON.stringify(config.headers || {}),
        headersHelper,
        protocolVersion,
        configScope,
        configSource,
        projectPath,
        name,
      );
  }

  remove(name, options = {}) {
    const current = this.get(name, options);
    if (!current) return false;
    if (
      options.scope &&
      current.configScope !== normalizeMcpConfigScope(options.scope)
    ) {
      return false;
    }
    if (
      current.configScope === "managed" &&
      options.allowManagedWrite !== true
    ) {
      throw new Error(
        "Managed MCP configuration is read-only; change the managed settings source",
      );
    }
    const result = this.db
      .prepare("DELETE FROM mcp_servers WHERE name = ?")
      .run(current._storageName || name);
    return result.changes > 0;
  }

  _rowToConfig(row) {
    const { cwd } = readMcpStdioCwd(row, {
      label: `Stored MCP server "${row?.display_name || row?.name || "unknown"}"`,
    });
    let sandboxPolicy = null;
    if (row.sandbox_policy != null && row.sandbox_policy !== "") {
      let parsedPolicy;
      try {
        parsedPolicy = JSON.parse(row.sandbox_policy);
      } catch (cause) {
        const error = new TypeError(
          `Stored MCP sandbox policy for "${row.display_name || row.name}" is not valid JSON`,
          { cause },
        );
        error.code = MCP_SANDBOX_POLICY_INVALID_CODE;
        throw error;
      }
      sandboxPolicy = normalizeMcpSandboxPolicy(parsedPolicy, {
        label: `Stored MCP sandbox policy for "${row.display_name || row.name}"`,
      });
    }
    const config = {
      name: row.display_name || row.name,
      command: row.command || null,
      // safeJsonParse, not bare JSON.parse: list()/getAutoConnect() map every
      // row through here, so one corrupt cell must not take down the whole
      // MCP server list (`|| "[]"` only guards NULL, not a corrupt non-empty string).
      args: safeJsonParse(row.args, []),
      env: safeJsonParse(row.env, {}),
      runtimeKind: row.runtime_kind || null,
      ...(cwd ? { cwd } : {}),
      ...(sandboxPolicy ? { sandboxPolicy } : {}),
      autoConnect: row.auto_connect === 1,
      url: row.url || null,
      transport:
        row.transport || (row.url ? inferTransport({ url: row.url }) : "stdio"),
      headers: safeJsonParse(row.headers, {}),
      ...mcpProtocolVersionField({
        protocolVersion: row.protocol_version,
        url: row.url,
        transport: row.transport,
      }),
      ...(typeof row.headers_helper === "string" && row.headers_helper.trim()
        ? { headersHelper: row.headers_helper }
        : {}),
      configScope: normalizeMcpConfigScope(row.config_scope || "user"),
      configSource:
        row.config_source ||
        (row.config_scope === "managed"
          ? "managed-settings"
          : "legacy-database"),
      projectPath: row.project_path || null,
    };
    Object.defineProperty(config, "_storageName", {
      value: row.name,
      enumerable: false,
    });
    return config;
  }

  get(name, options = {}) {
    return this.list(options).find((config) => config.name === name) || null;
  }

  _rowsToConfigs(rows, options = {}) {
    const configs = [];
    for (const row of rows) {
      const visibility = mcpRowVisibility(row);
      if (!visibility || !this._isVisible(visibility, options)) continue;
      let config;
      try {
        config = this._rowToConfig(row);
      } catch (error) {
        const invalid = mcpRowVisibility(row, { invalid: true, error });
        if (invalid) configs.push(invalid);
        continue;
      }
      configs.push(config);
    }
    return configs;
  }

  _publicConfigs(configs) {
    return configs.filter((config) => !isInvalidMcpConfigRow(config));
  }

  _reportInvalidConfigs(configs, options = {}) {
    if (typeof options.onInvalidRow !== "function") return;
    for (const config of configs) {
      if (!isInvalidMcpConfigRow(config)) continue;
      try {
        options.onInvalidRow(
          config[INVALID_MCP_CONFIG_ERROR],
          config[INVALID_MCP_CONFIG_RAW_ROW],
        );
      } catch {
        // Diagnostics must not turn one corrupt row into a global outage.
      }
    }
  }

  list(options = {}) {
    const rows = this.db
      .prepare("SELECT * FROM mcp_servers ORDER BY name")
      .all();
    const visible = this._rowsToConfigs(rows, options);
    const selected =
      options.allScopes === true ? visible : this._effectiveByName(visible);
    this._reportInvalidConfigs(selected, options);
    return this._publicConfigs(selected);
  }

  getAutoConnect(options = {}) {
    const rows = this.db
      .prepare("SELECT * FROM mcp_servers ORDER BY name")
      .all();
    const visible = this._rowsToConfigs(rows, options);
    const selected =
      options.allScopes === true ? visible : this._effectiveByName(visible);
    this._reportInvalidConfigs(selected, options);
    return this._publicConfigs(selected).filter(
      (config) => config.autoConnect === true,
    );
  }

  _effectiveByName(configs) {
    const priority = { managed: 4, local: 3, project: 2, user: 1 };
    const specificity = (config) => {
      if (config.configScope !== "local" && config.configScope !== "project") {
        return 0;
      }
      if (typeof config.projectPath !== "string") return 0;
      try {
        return pathToFileURL(config.projectPath).href.length;
      } catch {
        return 0;
      }
    };
    const selected = new Map();
    for (const config of configs) {
      const current = selected.get(config.name);
      const candidatePriority = priority[config.configScope] || 0;
      const currentPriority = current ? priority[current.configScope] || 0 : -1;
      const candidateSpecificity = specificity(config);
      const currentSpecificity = current ? specificity(current) : -1;
      if (
        !current ||
        candidatePriority > currentPriority ||
        (candidatePriority === currentPriority &&
          candidateSpecificity > currentSpecificity) ||
        (candidatePriority === currentPriority &&
          candidateSpecificity === currentSpecificity &&
          isInvalidMcpConfigRow(config) &&
          !isInvalidMcpConfigRow(current))
      ) {
        selected.set(config.name, config);
      }
    }
    return [...selected.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  _isVisible(config, options = {}) {
    if (
      options.scope &&
      config.configScope !== normalizeMcpConfigScope(options.scope)
    ) {
      return false;
    }
    if (options.allScopes === true) return true;
    if (config.configScope !== "local" && config.configScope !== "project") {
      return true;
    }
    if (!config.projectPath) return false;
    const cwd = String(options.cwd || process.cwd());
    // Avoid importing path solely for an authority comparison: URL
    // normalization gives stable case-insensitive file URLs on Windows and
    // resolves dot segments on every supported platform.
    try {
      const normalizeAuthority = (value) => {
        const href = pathToFileURL(value).href;
        return process.platform === "win32" ? href.toLowerCase() : href;
      };
      const expected = normalizeAuthority(config.projectPath);
      const actual = normalizeAuthority(cwd);
      return (
        actual === expected ||
        actual.startsWith(`${expected.replace(/\/$/, "")}/`)
      );
    } catch {
      return false;
    }
  }
}
