/**
 * Ad-hoc MCP config loader for headless agent runs (`cc agent --mcp-config`).
 *
 * Claude-Code parity: load a JSON file describing MCP servers, connect them for
 * the duration of one headless run, and expose each server's tools to the LLM.
 *
 * The agent loop already knows how to *call* an MCP tool — it just needs three
 * things wired into its options (see agent-core.js):
 *   - extraToolDefinitions     → the LLM sees the tools (OpenAI function shape)
 *   - externalToolExecutors    → name → {kind:"mcp", serverName, toolName}
 *   - mcpClient                → executes mcpClient.callTool(server, tool, args)
 *
 * Tools are namespaced `mcp__<server>__<tool>` (Claude-Code convention) so they
 * never collide with built-in agent tools or across servers.
 */

import fs from "fs";
import path from "path";
import { createHash } from "node:crypto";
import { isProxy } from "node:util/types";
import {
  MCPClient,
  inferTransport,
  mcpProtocolVersionField,
  redactMcpUrl,
} from "../harness/mcp-client.js";
import { projectRootBase } from "../lib/project-root.cjs";
import {
  discoverIdeServer,
  ideServerToMcpConfig,
  isInIdeTerminal,
} from "../lib/ide-bridge.js";
import {
  discoverPdhServer,
  pdhServerToMcpConfig,
  isInPdhTerminal,
} from "../lib/pdh-bridge.js";
import {
  discoverJetbrainsServer,
  jetbrainsServerToMcpConfig,
  isInJetbrainsContext,
} from "../lib/jetbrains-bridge.js";
import { collectPluginMcpServers } from "../lib/plugin-runtime/mcp.js";
import { EventRuntimeStore } from "../lib/event-runtime-store.js";
import { publishMcpToolCatalog } from "../lib/mcp-tool-catalog-authority.js";
import { refreshMcpToolSearch } from "./mcp-tool-search.js";
import { deferMcpStartup } from "./mcp-startup-retry.js";
import {
  registerMcpCatalogServer,
  settleMcpCatalogServer,
  readMcpStdioStartupHint,
  recordMcpStdioStartupHint,
} from "./mcp-agent-catalog.js";
import { issueMcpStdioExecutionAuthority } from "../lib/mcp-stdio-execution-authority.js";
import {
  MCP_SANDBOX_POLICY_INVALID_CODE,
  normalizeMcpSandboxPolicy,
  readMcpStdioCwd,
} from "../lib/mcp-sandbox-policy.js";
import {
  MCP_TLS_MANAGED_SOURCE_REQUIRED_CODE,
  MCP_TLS_MANAGED_SOURCE_REQUIRED_MESSAGE,
  provisionManagedMcpTlsConfig,
} from "../lib/mcp-tls.js";
import {
  McpLifecycleAuthority,
  defaultMcpLifecycleAuthorityPath,
} from "../lib/mcp-lifecycle-authority.js";

function invalidSandboxPolicy(message) {
  const error = new TypeError(message);
  error.code = MCP_SANDBOX_POLICY_INVALID_CODE;
  return error;
}

function sandboxPolicyFromConfig(config, label) {
  if (!config || typeof config !== "object" || isProxy(config)) {
    throw invalidSandboxPolicy(`${label} must be a non-Proxy object`);
  }
  const descriptor = Object.getOwnPropertyDescriptor(config, "sandboxPolicy");
  if (!descriptor) return null;
  if (!("value" in descriptor)) {
    throw invalidSandboxPolicy(
      `${label}.sandboxPolicy must be an own data property`,
    );
  }
  return normalizeMcpSandboxPolicy(descriptor.value, {
    label: `${label}.sandboxPolicy`,
  });
}

function mcpServerNameReservations(deps = {}) {
  if (deps.mcpServerNameReservations instanceof Set) {
    return deps.mcpServerNameReservations;
  }
  if (deps.into?._mcpServerNameReservations instanceof Set) {
    return deps.into._mcpServerNameReservations;
  }
  return new Set();
}

function reserveMcpServerNames(reservations, names) {
  for (const name of names || []) {
    if (typeof name === "string" && name.length > 0) reservations.add(name);
  }
}

function rawMcpServerNames(raw) {
  const block =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? raw.mcpServers || raw.servers || raw
      : null;
  return block && typeof block === "object" && !Array.isArray(block)
    ? Object.keys(block)
    : [];
}

function authorizeStdioServers(
  servers,
  approvalKind,
  sourceForServer,
  { writeErr = () => {}, failFast = false, nameReservations = null } = {},
) {
  for (const [name, config] of Object.entries(servers || {})) {
    if (!config || typeof config !== "object") continue;
    if (inferTransport(config) !== "stdio") continue;
    try {
      config.mcpStdioExecutionAuthority = issueMcpStdioExecutionAuthority({
        serverName: name,
        config,
        approvalKind,
        approvalSource: sourceForServer(name, config),
      });
    } catch (error) {
      if (failFast) throw error;
      delete servers[name];
      nameReservations?.add?.(name);
      writeErr(
        `  mcp: SKIPPING stdio server "${name}" because its local-code execution authority could not be issued.\n`,
      );
    }
  }
  return servers;
}

function headersHelperField(value) {
  return typeof value === "string" && value.trim()
    ? { headersHelper: value }
    : {};
}

const MCP_CONFIG_ERROR_TYPES = new Set([
  "invalid_config",
  "invalid_name",
  "unknown_type",
  "url_missing_type",
  "reserved_name",
]);

const MCP_CONFIG_TRANSPORT_TYPES = new Set([
  "stdio",
  "http",
  "https",
  "sse",
  "ws",
  "wss",
]);

function mcpConfigError(name, type, message) {
  return {
    // The entry name is intentionally retained: callers need to associate a
    // skipped config with the declaration that supplied it. Keep its size
    // bounded, while all other fields are fixed host-owned strings.
    name: String(name || "<unnamed>").slice(0, 256),
    type: MCP_CONFIG_ERROR_TYPES.has(type) ? type : "invalid_config",
    message,
  };
}

function mcpConfigEntries(raw) {
  const block =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? raw.mcpServers || raw.servers || raw
      : null;
  return block && typeof block === "object" && !Array.isArray(block)
    ? Object.entries(block)
    : [];
}

function mcpConfigEntryError(name, config) {
  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return mcpConfigError(
      name,
      "invalid_name",
      "MCP server name must be a non-empty string.",
    );
  }
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return mcpConfigError(
      name,
      "invalid_config",
      "MCP server configuration must be an object.",
    );
  }

  const configuredType =
    typeof config.type === "string" && config.type.trim()
      ? config.type.trim().toLowerCase()
      : typeof config.transport === "string" && config.transport.trim()
        ? config.transport.trim().toLowerCase()
        : null;
  if (configuredType && !MCP_CONFIG_TRANSPORT_TYPES.has(configuredType)) {
    return mcpConfigError(
      name,
      "unknown_type",
      "MCP server transport type is not supported.",
    );
  }

  const hasCommand =
    typeof config.command === "string" && config.command.trim().length > 0;
  const hasUrl = typeof config.url === "string" && config.url.trim().length > 0;
  if (hasCommand && hasUrl) {
    return mcpConfigError(
      name,
      "invalid_config",
      "MCP server configuration must specify one transport endpoint.",
    );
  }
  if (
    configuredType === "stdio" &&
    !hasCommand &&
    config.disabled !== true &&
    config.enabled !== false
  ) {
    return mcpConfigError(
      name,
      "invalid_config",
      "Stdio MCP server configuration requires a command.",
    );
  }
  if (
    configuredType &&
    configuredType !== "stdio" &&
    !hasUrl &&
    config.disabled !== true &&
    config.enabled !== false
  ) {
    return mcpConfigError(
      name,
      "invalid_config",
      "Remote MCP server configuration requires a URL.",
    );
  }
  if (
    !hasCommand &&
    !hasUrl &&
    config.disabled !== true &&
    config.enabled !== false
  ) {
    return mcpConfigError(
      name,
      "invalid_config",
      "MCP server configuration requires a command or URL.",
    );
  }
  return null;
}

/**
 * Validate one explicit `--mcp-config` document without connecting to any
 * server. Invalid entries are independently skipped; the fixed diagnostic
 * shape is safe to expose in headless `system:init` output.
 *
 * This intentionally retains ChainlessChain's legacy URL inference when no
 * `type`/`transport` is given. Explicit, unknown transport types are rejected
 * before any DNS, process spawn, or transport construction.
 */
export function parseHeadlessMcpConfig(raw) {
  const servers = {};
  const errors = [];
  for (const [name, config] of mcpConfigEntries(raw)) {
    const entryError = mcpConfigEntryError(name, config);
    if (entryError) {
      errors.push(entryError);
      continue;
    }
    try {
      // Claude-style config calls the field `type`; the established cc shape
      // calls it `transport`. Preserve an explicit transport when both exist.
      const normalizedConfig =
        config.transport == null && typeof config.type === "string"
          ? { ...config, transport: config.type }
          : config;
      const parsed = parseMcpServers({
        mcpServers: { [name]: normalizedConfig },
      });
      if (!parsed[name]) {
        errors.push(
          mcpConfigError(
            name,
            "invalid_config",
            "MCP server configuration is invalid.",
          ),
        );
        continue;
      }
      servers[name] = parsed[name];
    } catch (error) {
      if (error?.code === MCP_SANDBOX_POLICY_INVALID_CODE) {
        throw error;
      }
      // Non-authority config parsers can still reject malformed nested values.
      // Do not reflect their raw message into NDJSON because it may contain a
      // filesystem path or user-supplied secret.
      errors.push(
        mcpConfigError(
          name,
          "invalid_config",
          "MCP server configuration is invalid.",
        ),
      );
    }
  }
  return { servers, errors };
}

/** Read just the safe validation projection for a `--mcp-config` file. */
export function readHeadlessMcpConfigErrors(filePath, deps = {}) {
  const readFile = deps.readFile || ((p) => fs.readFileSync(p, "utf-8"));
  const raw = JSON.parse(readFile(filePath));
  return parseHeadlessMcpConfig(raw).errors;
}

/**
 * Normalize a parsed config object into a `{ name: serverConfig }` map.
 * Accepts the Claude-Code shape `{ "mcpServers": { ... } }`, the bundle shape
 * `{ "servers": { ... } }`, or a bare `{ name: cfg }` map.
 */
function unmanagedMcpTlsConfigError() {
  // Configuration parsing errors are surfaced in headless diagnostics. Keep
  // this entirely host-owned: do not disclose source paths or any TLS field.
  const error = new Error(MCP_TLS_MANAGED_SOURCE_REQUIRED_MESSAGE);
  error.code = MCP_TLS_MANAGED_SOURCE_REQUIRED_CODE;
  return error;
}

function parseMcpServersForSource(raw, { provisionManagedTls = false } = {}) {
  const block =
    (raw && typeof raw === "object" && (raw.mcpServers || raw.servers)) ||
    raw ||
    {};
  const out = {};
  for (const [name, cfg] of Object.entries(block)) {
    if (!cfg || typeof cfg !== "object") continue;
    const sandboxPolicy = sandboxPolicyFromConfig(cfg, `mcpServers.${name}`);
    const { cwd } = readMcpStdioCwd(cfg, { label: `mcpServers.${name}` });
    out[name] = {
      command: cfg.command,
      args: Array.isArray(cfg.args) ? cfg.args : [],
      env: cfg.env && typeof cfg.env === "object" ? cfg.env : {},
      ...(typeof cfg.runtimeKind === "string"
        ? { runtimeKind: cfg.runtimeKind }
        : {}),
      ...(cwd ? { cwd } : {}),
      ...(sandboxPolicy ? { sandboxPolicy } : {}),
      url: cfg.url,
      transport: cfg.transport,
      ...mcpProtocolVersionField(cfg),
      headers:
        cfg.headers && typeof cfg.headers === "object" ? cfg.headers : {},
      ...(Number.isFinite(cfg.maxPayloadBytes)
        ? { maxPayloadBytes: cfg.maxPayloadBytes }
        : {}),
      ...(Number.isFinite(cfg.maxInboundMessagesPerSecond)
        ? {
            maxInboundMessagesPerSecond: cfg.maxInboundMessagesPerSecond,
          }
        : {}),
      ...(Number.isFinite(cfg.maxInboundBytesPerMinute)
        ? { maxInboundBytesPerMinute: cfg.maxInboundBytesPerMinute }
        : {}),
      ...(Number.isFinite(cfg.maxJsonDepth)
        ? { maxJsonDepth: cfg.maxJsonDepth }
        : {}),
      ...(Number.isFinite(cfg.maxJsonNodes)
        ? { maxJsonNodes: cfg.maxJsonNodes }
        : {}),
      ...(Number.isFinite(cfg.maxTools) ? { maxTools: cfg.maxTools } : {}),
      ...(Number.isFinite(cfg.maxToolDescriptionBytes)
        ? { maxToolDescriptionBytes: cfg.maxToolDescriptionBytes }
        : {}),
      ...(Number.isFinite(cfg.maxToolSchemaBytes)
        ? { maxToolSchemaBytes: cfg.maxToolSchemaBytes }
        : {}),
      ...(Number.isFinite(cfg.maxToolSchemaDepth)
        ? { maxToolSchemaDepth: cfg.maxToolSchemaDepth }
        : {}),
      ...(Number.isFinite(cfg.maxToolSchemaNodes)
        ? { maxToolSchemaNodes: cfg.maxToolSchemaNodes }
        : {}),
      ...(Number.isFinite(cfg.maxToolDefinitionBytes)
        ? { maxToolDefinitionBytes: cfg.maxToolDefinitionBytes }
        : {}),
      ...(Number.isFinite(cfg.maxToolMetadataBytes)
        ? { maxToolMetadataBytes: cfg.maxToolMetadataBytes }
        : {}),
      ...(Number.isFinite(cfg.maxToolResultBytes)
        ? { maxToolResultBytes: cfg.maxToolResultBytes }
        : {}),
      ...(Number.isFinite(cfg.maxToolResultDepth)
        ? { maxToolResultDepth: cfg.maxToolResultDepth }
        : {}),
      ...(Number.isFinite(cfg.maxToolResultNodes)
        ? { maxToolResultNodes: cfg.maxToolResultNodes }
        : {}),
      ...(Number.isFinite(cfg.toolIdleTimeoutMs)
        ? { toolIdleTimeoutMs: cfg.toolIdleTimeoutMs }
        : {}),
      ...(cfg.discoveryCache === true ||
      (cfg.discoveryCache && typeof cfg.discoveryCache === "object")
        ? { discoveryCache: cfg.discoveryCache }
        : {}),
      ...(cfg.startOnDemand === true ? { startOnDemand: true } : {}),
      ...headersHelperField(cfg.headersHelper),
      ...(cfg.configScope ? { configScope: cfg.configScope } : {}),
      ...(cfg.configSource ? { configSource: cfg.configSource } : {}),
      ...(cfg.tls != null
        ? provisionManagedTls
          ? { tls: provisionManagedMcpTlsConfig(cfg.tls) }
          : (() => {
              throw unmanagedMcpTlsConfigError();
            })()
        : {}),
      ...(cfg.disabled === true || cfg.enabled === false
        ? { disabled: true }
        : {}),
    };
  }
  return out;
}

/**
 * Parse an unprivileged MCP configuration source. TLS material is deliberately
 * rejected here; only `loadManagedMcp` invokes the source-specific parser that
 * can mint the opaque managed TLS provenance.
 */
export function parseMcpServers(raw) {
  return parseMcpServersForSource(raw);
}

function sourceDigest(value) {
  try {
    return createHash("sha256").update(JSON.stringify(value)).digest("hex");
  } catch {
    // An opaque source may still connect normally, but can never compare equal
    // to a fresh observation for unattended recovery.
    return Symbol("unverifiable");
  }
}

/** Load organization-provisioned MCP servers as the highest-precedence layer. */
export async function loadManagedMcp(settings, deps = {}) {
  const block = settings?.managedMcpServers || settings?.mcpServers;
  if (!block || typeof block !== "object" || Array.isArray(block)) {
    return deps.into || null;
  }
  const source = sourceDigest(block);
  const servers = parseMcpServersForSource(
    { mcpServers: block },
    { provisionManagedTls: true },
  );
  const nameReservations = mcpServerNameReservations(deps);
  for (const config of Object.values(servers)) {
    config.configScope = "managed";
    config.configSource = deps.managedFile || "managed-settings";
  }
  authorizeStdioServers(
    servers,
    "managed-settings",
    (_name, config) => config.configSource,
    {
      writeErr: deps.writeErr,
      nameReservations,
    },
  );
  if (Object.keys(servers).length === 0) return deps.into || null;
  (deps.writeErr || (() => {}))(
    `  mcp: ${Object.keys(servers).length} managed server(s) from ${deps.managedFile || "managed settings"}\n`,
  );
  return setupMcpFromConfig(servers, {
    ...deps,
    checkHttpSource: (_name, _cfg, policy) => {
      const current = deps.currentMcpPolicy ? policy : settings;
      return (
        sourceDigest(current?.managedMcpServers || current?.mcpServers) ===
        source
      );
    },
    mcpServerNameReservations: nameReservations,
  });
}

function managedServerNames(value) {
  if (!Array.isArray(value)) return null;
  return new Set(
    value
      .map((entry) =>
        typeof entry === "string" ? entry : entry?.name || entry?.serverName,
      )
      .filter(Boolean),
  );
}

/** Apply organization MCP allow/deny policy to every server source. */
export function filterMcpServersByPolicy(servers, policy, writeErr = () => {}) {
  if (!policy) return servers;
  const allowed = managedServerNames(policy.allowedMcpServers);
  const denied = managedServerNames(policy.deniedMcpServers) || new Set();
  const requireAllowlist =
    policy.allowManagedMcpServersOnly === true || allowed !== null;
  const out = {};
  for (const [name, config] of Object.entries(servers || {})) {
    const blocked =
      denied.has(name) || (requireAllowlist && !allowed?.has(name));
    if (blocked) {
      writeErr(`  mcp: blocked server "${name}" by managed settings\n`);
      continue;
    }
    out[name] = config;
  }
  return out;
}

/** Namespaced tool name exposed to the LLM. */
export function mcpToolName(server, tool) {
  return `mcp__${server}__${tool}`;
}

/**
 * Case-insensitive "does this header map already carry `name`?". HTTP header
 * names are case-insensitive, so a caller-supplied `AUTHORIZATION` must count
 * the same as `Authorization` — otherwise the OAuth-injection guard below would
 * not see it and would add a SECOND, conflicting auth header, leaking our
 * stored token where the user explicitly pinned their own credential.
 */
export function hasHeaderInsensitive(headers, name) {
  if (!headers || typeof headers !== "object") return false;
  const want = String(name).toLowerCase();
  for (const k of Object.keys(headers)) {
    if (k.toLowerCase() === want) return true;
  }
  return false;
}

/**
 * When an MCP connect fails with an authentication error (HTTP 401/403, or an
 * explicit Unauthorized/Forbidden) on a URL-based server, return an actionable
 * one-line hint pointing the user at `cc mcp login`. Returns null for non-auth
 * errors or stdio servers (no url). cc's mcp-client throws `HTTP 401: …` /
 * `HTTP 403: …` from its transport on these — the common path for an MCP server
 * that requires OAuth but has no stored token (Claude-Code 2.1.183 surfaced the
 * same auth-required class; cc already exposes no tools from such a server, so
 * the residual gap was the missing actionable guidance).
 *
 * @param {string|undefined} url   the server's `url` (stdio servers pass none)
 * @param {string} errMessage      the thrown connect error message
 * @returns {string|null}
 */
export function mcpAuthHint(url, errMessage) {
  if (!url) return null;
  const m = String(errMessage || "");
  const isAuth =
    /\bHTTP\s*40[13]\b/i.test(m) ||
    /\bunauthor/i.test(m) ||
    /\bforbidden\b/i.test(m);
  if (!isAuth) return null;
  const safeUrl = redactMcpUrl(url);
  return `    → "${safeUrl}" requires authentication; run: cc mcp login ${safeUrl}\n`;
}

/**
 * Connect the given servers and build the agent-loop wiring. Connection
 * failures are reported (writeErr) but never abort the run — a broken server
 * just contributes no tools.
 *
 * @param {object} servers  `{ name: { command|url, args, env, transport, headers } }`
 * @param {object} [deps]   { writeErr, createClient }
 * @returns {Promise<{mcpClient, extraToolDefinitions, externalToolExecutors,
 *                     externalToolDescriptors, connected, resources,
 *                     resourceTemplates, prompts}>}
 */
export async function setupMcpFromConfig(servers, deps = {}) {
  const writeErr = deps.writeErr || (() => {});
  const mcpLifecycleAuthority =
    deps.mcpLifecycleAuthority || new McpLifecycleAuthority();
  const createClient =
    deps.createClient ||
    (() =>
      new MCPClient({
        eventRuntimeStore: deps.eventRuntimeStore || null,
        lifecycleAuthority: mcpLifecycleAuthority,
        sessionId: deps.sessionId,
      }));
  servers = filterMcpServersByPolicy(servers, deps.mcpPolicy, writeErr);
  const enabledServers = {};
  for (const [name, config] of Object.entries(servers)) {
    if (config?.disabled === true || config?.enabled === false) {
      mcpLifecycleAuthority.markDisabled({
        name,
        sessionId: deps.sessionId || "default",
        config,
      });
    } else {
      enabledServers[name] = config;
    }
  }
  servers = enabledServers;
  const nameReservations = mcpServerNameReservations(deps);
  const previouslyReservedNames = new Set(nameReservations);

  // `deps.into` lets a second batch (e.g. registered servers) accumulate into
  // the SAME client + channel objects as a first batch (e.g. --mcp-config), so
  // the agent loop sees one mcpClient with every server's tools.
  const result = deps.into || {
    mcpClient: createClient(),
    extraToolDefinitions: [],
    externalToolExecutors: {},
    externalToolDescriptors: {},
    connected: [],
    resources: [],
    resourceTemplates: [],
    prompts: [],
  };
  if (!(result._mcpServerNameReservations instanceof Set)) {
    Object.defineProperty(result, "_mcpServerNameReservations", {
      value: nameReservations,
      configurable: true,
    });
  }
  // Back-fill the resource/template/prompt accumulators when an older
  // `deps.into` object (created before these fields existed) is passed in.
  if (!Array.isArray(result.resources)) result.resources = [];
  if (!Array.isArray(result.resourceTemplates)) {
    result.resourceTemplates = [];
  }
  if (!Array.isArray(result.prompts)) result.prompts = [];
  if (!Array.isArray(result.mcpServerErrors)) {
    result.mcpServerErrors = [];
  }
  if (Array.isArray(deps.mcpServerErrors)) {
    for (const error of deps.mcpServerErrors) {
      if (!error || typeof error !== "object") continue;
      const normalized = mcpConfigError(
        error.name,
        error.type,
        error.message || "MCP server configuration is invalid.",
      );
      if (
        !result.mcpServerErrors.some(
          (current) =>
            current.name === normalized.name &&
            current.type === normalized.type &&
            current.message === normalized.message,
        )
      ) {
        result.mcpServerErrors.push(normalized);
      }
    }
  }
  // Per-server usage instructions from the MCP initialize response (surfaced
  // by tool search; absent for servers that send none).
  if (
    !result.instructionsByServer ||
    typeof result.instructionsByServer !== "object"
  ) {
    result.instructionsByServer = {};
  }
  if (!Number.isSafeInteger(result._mcpToolMetadataBytes)) {
    result._mcpToolMetadataBytes = 0;
  }
  const {
    mcpClient,
    extraToolDefinitions,
    externalToolExecutors,
    externalToolDescriptors,
    connected,
  } = result;

  // Advertise the agent session id to stdio MCP servers spawned below
  // (CC_SESSION_ID / CLAUDE_CODE_SESSION_ID + CLAUDECODE marker). Idempotent —
  // safe when an accumulating `into` client was already given one.
  if (deps.sessionId != null && typeof mcpClient.setSessionId === "function") {
    mcpClient.setSessionId(deps.sessionId);
  }
  if (
    typeof mcpClient.setElicitationHandler === "function" &&
    typeof deps.elicitationHandler === "function"
  ) {
    mcpClient.setElicitationHandler(deps.elicitationHandler, {
      timeoutMs: deps.elicitationTimeoutMs,
    });
  }

  for (const [name, cfg] of Object.entries(servers)) {
    // Skip a name already connected — an earlier batch (ad-hoc --mcp-config)
    // wins over a later one (registered) on a clash.
    if (mcpClient.servers?.has?.(name)) {
      nameReservations.add(name);
      continue;
    }
    if (previouslyReservedNames.has(name)) continue;
    // Precedence is selected before authorization/connect. A failed higher
    // source must never release its name for a lower source in this run.
    nameReservations.add(name);
    // Inject a stored OAuth bearer token for remote servers (`cc mcp login`),
    // unless the config already supplies an Authorization header. Best-effort:
    // no token / a refresh failure just connects unauthenticated.
    let connectCfg = cfg;
    if (cfg.url && !hasHeaderInsensitive(cfg.headers, "Authorization")) {
      try {
        const { ensureValidToken } = await import("../lib/mcp-oauth.js");
        const token = await ensureValidToken(cfg.url);
        if (token) {
          connectCfg = {
            ...cfg,
            headers: { ...cfg.headers, Authorization: `Bearer ${token}` },
          };
          // Auto-recover from a mid-session 401/403 (server-side token rotation
          // / revocation while the locally-stored copy still looks unexpired):
          // register a reconnector that force-refreshes the bearer, so the
          // mcp-client's callTool retry path reconnects and re-runs the call
          // once with a fresh token (Claude-Code 2.1.193: "MCP auth re-runs and
          // reconnects automatically on 401/403"). Best-effort, and skipped for
          // a server whose config carries its own Authorization header (handled
          // by the guard above) — an explicit IDE-bridge reconnector registered
          // after setup still wins on any name clash.
          if (typeof mcpClient.setReconnector === "function") {
            const baseCfg = cfg;
            mcpClient.setReconnector(name, async () => {
              const { ensureValidToken: reauth } =
                await import("../lib/mcp-oauth.js");
              const fresh = await reauth(baseCfg.url, { forceRefresh: true });
              if (!fresh) return null;
              return {
                ...baseCfg,
                headers: {
                  ...baseCfg.headers,
                  Authorization: `Bearer ${fresh}`,
                },
              };
            });
          }
        }
      } catch {
        // OAuth wiring is best-effort
      }
    }
    registerMcpCatalogServer(result, name, cfg, writeErr, {
      connectConfig: connectCfg,
      authorizationRefresh: connectCfg !== cfg,
    });
    const startupCwd = deps.cwd || process.cwd();
    let startupFailure;
    const connect = async (revalidate, startupSignal, current) => {
      let res;
      startupFailure = null;
      try {
        if (revalidate) await revalidate(name, cfg);
        if (startupSignal) {
          let retryConfig = connectCfg;
          if (connectCfg !== cfg) {
            const { ensureValidToken } = await import("../lib/mcp-oauth.js");
            const token = await ensureValidToken(cfg.url);
            if (!token) throw new Error("Authorization is no longer available");
            retryConfig = {
              ...cfg,
              headers: { ...cfg.headers, Authorization: `Bearer ${token}` },
            };
          }
          startupSignal.throwIfAborted();
          if (!current()) return false;
          res = await mcpClient.connect(name, retryConfig, {
            startupSignal,
            reconnect: true,
          });
        } else res = await mcpClient.connect(name, connectCfg);
      } catch (err) {
        startupFailure = err?.discoveryFailure;
        if (startupSignal?.aborted) return false;
        let line = `  mcp: failed to connect "${name}": ${err.message}\n`;
        const hint = mcpAuthHint(cfg.url, err.message);
        if (hint) line += hint;
        if (!startupSignal) settleMcpCatalogServer(result, name);
        writeErr(line);
        return false;
      }
      const { tools, error: toolMetadataError } = settleMcpCatalogServer(
        result,
        name,
        res,
      );
      const resources = Array.isArray(res?.resources) ? res.resources : [];
      const resourceTemplates = Array.isArray(res?.resourceTemplates)
        ? res.resourceTemplates
        : [];
      const prompts = Array.isArray(res?.prompts) ? res.prompts : [];
      // A server can connect (initialize OK) yet have its tools/list fail — the
      // mcp-client surfaces that as `res.toolsError` (Claude-Code 2.1.181
      // "Connected · tools fetch failed"). Don't let it pass as a silent
      // "0 tools": report it, and if the fetch failed on auth (401/403), reuse the
      // same actionable `cc mcp login` hint as the connect-failure path.
      if (res?.toolsError) {
        startupFailure = mcpClient.servers?.get?.(name)?._toolDiscoveryFailure;
        let line = `  mcp: "${name}" connected but tools fetch failed: ${res.toolsError}\n`;
        const hint = mcpAuthHint(cfg.url, res.toolsError);
        if (hint) line += hint;
        writeErr(line);
      }
      if (toolMetadataError) {
        writeErr(
          `  mcp: "${name}" connected but tool metadata was rejected: ${toolMetadataError.message}\n`,
        );
      }
      connected.push({
        server: name,
        tools: tools.length,
        resources: resources.length,
        prompts: prompts.length,
      });
      if (typeof res?.instructions === "string" && res.instructions.trim()) {
        result.instructionsByServer[name] = res.instructions.trim();
      }
      for (const r of resources) {
        if (!r || !r.uri) continue;
        result.resources.push({ ...r, server: name });
      }
      for (const template of resourceTemplates) {
        if (!template || !template.uriTemplate) continue;
        result.resourceTemplates.push({ ...template, server: name });
      }
      for (const p of prompts) {
        if (!p || !p.name) continue;
        result.prompts.push({ ...p, server: name });
      }
      if (
        deps.revalidateDeferredStdio &&
        !res?.toolsError &&
        !toolMetadataError
      ) {
        recordMcpStdioStartupHint(name, cfg, startupCwd, tools);
      }
      return true;
    };

    const hint =
      deps.revalidateDeferredStdio &&
      readMcpStdioStartupHint(name, cfg, startupCwd);
    if (!hint) {
      await connect();
      if (startupFailure && ["http", "https"].includes(inferTransport(cfg))) {
        const original = sourceDigest(cfg);
        const originalCwd = process.cwd();
        deferMcpStartup(result, name, startupFailure, {
          warn: (reason) => writeErr(`  mcp: "${name}" ${reason}\n`),
          async allowed() {
            if (
              process.cwd() !== originalCwd ||
              sourceDigest(cfg) !== original ||
              cfg.disabled === true ||
              cfg.enabled === false
            )
              return false;
            const policy = deps.currentMcpPolicy
              ? await deps.currentMcpPolicy()
              : deps.mcpPolicy;
            if (
              !Object.hasOwn(
                filterMcpServersByPolicy({ [name]: cfg }, policy),
                name,
              )
            )
              return false;
            const managed = policy?.managedMcpServers || policy?.mcpServers;
            if (
              cfg.configScope !== "managed" &&
              managed &&
              Object.hasOwn(managed, name)
            )
              return false;
            return (
              !deps.checkHttpSource || deps.checkHttpSource(name, cfg, policy)
            );
          },
          async initialize(signal, current) {
            if (await connect(null, signal, current)) publishDiscovery(result);
            return startupFailure;
          },
        });
      }
      continue;
    }
    if (!result.deferredMcpStdio) {
      const deferred = new Map();
      Object.defineProperty(result, "deferredMcpStdio", { value: deferred });
      result.listDeferredMcpServers = () =>
        [...deferred.values()].map(({ hint }) => hint);
      result.activateDeferredMcpServer = async (serverName) => {
        const pending = deferred.get(serverName);
        if (!pending) return false;
        pending.promise ??= pending
          .run()
          .finally(() => deferred.delete(serverName));
        return pending.promise;
      };
    }
    result.deferredMcpStdio.set(name, {
      hint,
      run: async () => {
        const connected = await connect(deps.revalidateDeferredStdio);
        publishDiscovery(result);
        return connected;
      },
    });
  }

  publishDiscovery(result);
  return result;
}

function publishDiscovery(result) {
  // Expose MCP resources to the LLM as generic read-only tools. A
  // templates-only server still needs the read tool so the model can
  // instantiate a URI template and explicitly read that URI. Registration is
  // re-entrant safe for accumulating `deps.into` batches.
  if (result.resources.length > 0 || result.resourceTemplates.length > 0) {
    registerMcpResourceTools(result);
  }
  if (result.resourceTemplates.length > 0) {
    registerMcpResourceTemplateTool(result);
  }

  refreshMcpToolSearch(result);
  publishMcpToolCatalog(result, { create: true });
}

/**
 * Register the `list_mcp_resources` + `read_mcp_resource` generic tools on the
 * agent wiring object, unless already present. Their executors are dispatched
 * by agent-core via `kind: "mcp-resource"`.
 */
export function registerMcpResourceTools(result) {
  const {
    extraToolDefinitions,
    externalToolExecutors,
    externalToolDescriptors,
  } = result;
  if (externalToolExecutors.read_mcp_resource) return; // already registered

  extraToolDefinitions.push(
    {
      type: "function",
      function: {
        name: "list_mcp_resources",
        description:
          "List resources exposed by connected MCP servers (documents, files, " +
          "or data the server makes available). Optionally filter by server.",
        parameters: {
          type: "object",
          properties: {
            server: {
              type: "string",
              description: "Optional MCP server name to filter by.",
            },
          },
        },
      },
    },
    {
      type: "function",
      function: {
        name: "read_mcp_resource",
        description:
          "Read the contents of an MCP resource by its URI. Use " +
          "list_mcp_resources or list_mcp_resource_templates first to discover a URI.",
        parameters: {
          type: "object",
          properties: {
            server: {
              type: "string",
              description:
                "MCP server name that owns the resource or resource template.",
            },
            uri: {
              type: "string",
              description: "Resource URI to read.",
            },
          },
          required: ["uri"],
        },
      },
    },
  );

  externalToolExecutors.list_mcp_resources = {
    kind: "mcp-resource",
    op: "list",
  };
  externalToolExecutors.read_mcp_resource = {
    kind: "mcp-resource",
    op: "read",
  };
  externalToolDescriptors.list_mcp_resources = {
    name: "list_mcp_resources",
    kind: "mcp-resource",
    category: "mcp",
    source: "mcp",
    isReadOnly: true,
    riskLevel: "low",
    effectContract: {
      version: 1,
      declaredEffect: "read",
      authorizedEffect: "read",
      riskLevel: "low",
      sourceTrusted: true,
      provenance: "host:mcp-resource-wrapper",
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
  };
  externalToolDescriptors.read_mcp_resource = {
    name: "read_mcp_resource",
    kind: "mcp-resource",
    category: "mcp",
    source: "mcp",
    isReadOnly: true,
    riskLevel: "low",
    effectContract: {
      version: 1,
      declaredEffect: "read",
      authorizedEffect: "read",
      riskLevel: "low",
      sourceTrusted: true,
      provenance: "host:mcp-resource-wrapper",
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
  };
}

/** Register the read-only resource-template discovery tool once. */
function registerMcpResourceTemplateTool(result) {
  const {
    extraToolDefinitions,
    externalToolExecutors,
    externalToolDescriptors,
  } = result;
  if (externalToolExecutors.list_mcp_resource_templates) return;

  extraToolDefinitions.push({
    type: "function",
    function: {
      name: "list_mcp_resource_templates",
      description:
        "List URI templates exposed by connected MCP servers. Fill a template " +
        "with concrete arguments, then pass the resulting URI and returned " +
        "server name to read_mcp_resource.",
      parameters: {
        type: "object",
        properties: {
          server: {
            type: "string",
            description: "Optional MCP server name to filter by.",
          },
        },
      },
    },
  });
  externalToolExecutors.list_mcp_resource_templates = {
    kind: "mcp-resource",
    op: "list-templates",
  };
  externalToolDescriptors.list_mcp_resource_templates = {
    name: "list_mcp_resource_templates",
    kind: "mcp-resource",
    category: "mcp",
    source: "mcp",
    isReadOnly: true,
    riskLevel: "low",
    effectContract: {
      version: 1,
      declaredEffect: "read",
      authorizedEffect: "read",
      riskLevel: "low",
      sourceTrusted: true,
      provenance: "host:mcp-resource-wrapper",
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
  };
}

/**
 * Read + parse a `--mcp-config` file and connect its servers.
 * Throws on an unreadable/empty config (fail fast — the user asked for MCP).
 *
 * @param {string} filePath
 * @param {object} [deps]  { writeErr, createClient, readFile }
 */
export async function loadMcpConfig(filePath, deps = {}) {
  const readFile = deps.readFile || ((p) => fs.readFileSync(p, "utf-8"));
  const configDigest = (bytes) =>
    createHash("sha256").update(bytes).digest("hex");
  let raw;
  let initialDigest;
  try {
    const configText = readFile(filePath);
    raw = JSON.parse(configText);
    initialDigest = configDigest(configText);
  } catch (err) {
    throw new Error(
      `--mcp-config: cannot read/parse "${filePath}": ${err.message}`,
    );
  }
  const { servers, errors } = parseHeadlessMcpConfig(raw);
  if (Object.keys(servers).length === 0 && errors.length === 0) {
    throw new Error(
      `--mcp-config: no servers found in "${filePath}" ` +
        `(expected {"mcpServers": {"name": {"command": "..."}}}).`,
    );
  }
  if (errors.length > 0 && deps.mcpConfigWarnings !== false) {
    const count = errors.length;
    const noun = count === 1 ? "server" : "servers";
    deps.writeErr?.(
      `Warning: ${count} MCP ${noun} skipped due to invalid config:\n` +
        errors.map((error) => `  ${error.name}: ${error.message}\n`).join(""),
    );
  }
  authorizeStdioServers(
    servers,
    "explicit-config",
    () => path.resolve(filePath),
    { failFast: true },
  );
  const startupCwd = process.cwd();
  const explicitConfig = path.resolve(filePath);
  return setupMcpFromConfig(servers, {
    ...deps,
    mcpServerErrors: errors,
    checkHttpSource: () =>
      configDigest(readFile(explicitConfig)) === initialDigest,
    ...(deps.allowOnDemandStdio === true
      ? {
          async revalidateDeferredStdio(name, config) {
            const { loadManagedSettings } =
              await import("../lib/settings-loader.cjs");
            const currentPolicy = loadManagedSettings({
              env: deps.managedSettingsEnv,
              managedSettingsFile: deps.managedSettingsFile,
            }).settings;
            const managedServers =
              currentPolicy?.managedMcpServers || currentPolicy?.mcpServers;
            if (
              process.cwd() !== startupCwd ||
              configDigest(readFile(explicitConfig)) !== initialDigest ||
              (managedServers && Object.hasOwn(managedServers, name)) ||
              !Object.hasOwn(
                filterMcpServersByPolicy({ [name]: config }, currentPolicy),
                name,
              )
            ) {
              throw new Error(
                "The MCP config, workspace or managed policy changed. Restart the session before connecting.",
              );
            }
          },
        }
      : {}),
  });
}

/**
 * Connect MCP servers registered with `cc mcp add` (the persistent mcp_servers
 * table). By default only `--auto-connect` servers are surfaced; pass
 * `deps.all` for every registered server. Best-effort — returns `deps.into`
 * (or null) on no db / no servers / any read error, never throws.
 *
 * @param {object} rawDb  better-sqlite3 handle (e.g. ctx.db.getDatabase())
 * @param {object} [deps] { writeErr, all, into, makeServerConfig }
 */
export async function loadRegisteredMcp(rawDb, deps = {}) {
  if (!rawDb) return deps.into || null;
  const nameReservations = mcpServerNameReservations(deps);
  let rows;
  let currentRows;
  try {
    let make = deps.makeServerConfig;
    if (!make) {
      const { MCPServerConfig } = await import("../harness/mcp-client.js");
      make = (db) => new MCPServerConfig(db);
    }
    const cfg = make(rawDb);
    const writeErr = deps.writeErr || (() => {});
    const visibility = {
      cwd: deps.cwd || process.cwd(),
      onInvalidRow: (error, row) => {
        const rawName = row?.display_name || row?.name || "unknown";
        const safeName = String(rawName).replace(/[\r\n]/g, " ");
        if (typeof rawName === "string" && rawName.length > 0) {
          nameReservations.add(rawName);
        }
        const reason = String(
          error?.code || error?.message || "unknown error",
        ).replace(/[\r\n]/g, " ");
        writeErr(
          `  mcp: SKIPPING stored server "${safeName}" because its configuration is invalid (${reason}).\n`,
        );
      },
    };
    if (deps.scope) visibility.scope = deps.scope;
    currentRows = () => {
      const visible = { ...visibility, onInvalidRow: undefined };
      if (!deps.all && typeof cfg.getAutoConnect === "function")
        return cfg.getAutoConnect(visible);
      const current = cfg.list(visible);
      return deps.all
        ? current
        : current.filter((row) => row?.autoConnect === true);
    };
    if (typeof cfg.list === "function") {
      const visibleRows = cfg.list(visibility);
      if (deps.all) {
        rows = visibleRows;
      } else {
        reserveMcpServerNames(
          nameReservations,
          visibleRows
            .filter((row) => row?.autoConnect !== true)
            .map((row) => row?.name),
        );
        rows =
          typeof cfg.getAutoConnect === "function"
            ? cfg.getAutoConnect({ ...visibility, onInvalidRow: undefined })
            : visibleRows.filter((row) => row?.autoConnect === true);
      }
    } else {
      rows = deps.all ? [] : cfg.getAutoConnect(visibility);
    }
  } catch {
    return deps.into || null; // registry unavailable — non-fatal
  }
  const servers = {};
  const sources = new Map();
  for (const r of rows || []) {
    if (!r || !r.name) continue;
    if (nameReservations.has(r.name)) continue;
    if (r.url) sources.set(r.name, sourceDigest(r));
    let sandboxPolicy;
    let cwd;
    try {
      sandboxPolicy = sandboxPolicyFromConfig(
        r,
        `registered MCP server ${r.name}`,
      );
      ({ cwd } = readMcpStdioCwd(r, {
        label: `registered MCP server ${r.name}`,
      }));
    } catch (error) {
      nameReservations.add(r.name);
      const reason = String(
        error?.code || error?.message || "unknown error",
      ).replace(/[\r\n]/g, " ");
      (deps.writeErr || (() => {}))(
        `  mcp: SKIPPING registered server "${String(r.name).replace(/[\r\n]/g, " ")}" because its configuration is invalid (${reason}).\n`,
      );
      continue;
    }
    servers[r.name] = {
      command: r.command,
      args: r.args,
      env: r.env,
      ...(typeof r.runtimeKind === "string"
        ? { runtimeKind: r.runtimeKind }
        : {}),
      ...(cwd ? { cwd } : {}),
      ...(sandboxPolicy ? { sandboxPolicy } : {}),
      url: r.url,
      transport: r.transport,
      ...mcpProtocolVersionField(r),
      headers: r.headers,
      ...headersHelperField(r.headersHelper),
      configScope: r.configScope,
      configSource: r.configSource,
      projectPath: r.projectPath,
    };
  }
  if (Object.keys(servers).length === 0) return deps.into || null;
  authorizeStdioServers(
    servers,
    "registered-config",
    (name, config) =>
      `${config.configScope || "user"}:${config.configSource || "user-database"}:${name}`,
    { writeErr: deps.writeErr, nameReservations },
  );
  return setupMcpFromConfig(servers, {
    ...deps,
    checkHttpSource(name) {
      const found = currentRows().filter((row) => row.name === name);
      return found.length === 1 && sourceDigest(found[0]) === sources.get(name);
    },
    mcpServerNameReservations: nameReservations,
  });
}

/**
 * Discover a running IDE's MCP server (lockfile / env fast-path) and connect it
 * as the reserved server `ide`. Best-effort: returns `deps.into` (or null) on
 * no IDE found / bad config, never throws. An explicit user registration of a
 * server named `ide` wins — IDE auto-discovery yields with a one-line warning.
 *
 * @param {object} opts  { cwd?, env?, force? }
 * @param {object} [deps] { writeErr, into, discoverIdeServer, ideServerToMcpConfig }
 */
export async function loadIdeMcp(opts = {}, deps = {}) {
  const discover = deps.discoverIdeServer || discoverIdeServer;
  const toCfg = deps.ideServerToMcpConfig || ideServerToMcpConfig;
  const lock = discover({
    cwd: opts.cwd,
    env: opts.env,
    force: opts.force === true,
  });
  if (!lock) return deps.into || null;
  if (deps.into?.mcpClient?.servers?.has?.("ide")) {
    (deps.writeErr || (() => {}))(
      `  ide: server "ide" already registered explicitly — ` +
        `skipping IDE auto-discovery\n`,
    );
    return deps.into;
  }
  if (mcpServerNameReservations(deps).has("ide")) {
    return deps.into || null;
  }
  const cfg = toCfg(lock);
  if (!cfg) return deps.into || null;
  const out = await setupMcpFromConfig(
    { ide: cfg },
    {
      ...deps,
      checkHttpSource: () => {
        const fresh = discover({
          cwd: opts.cwd,
          env: opts.env,
          force: opts.force === true,
        });
        return fresh && sourceDigest(toCfg(fresh)) === sourceDigest(cfg);
      },
    },
  );
  // Hot reconnect: a window reload / extension update restarts the editor's
  // MCP server on a NEW port with a NEW token. Register a reconnector so a
  // connection failure re-scans the lockfiles mid-session. An unknown tool
  // outcome is returned without replay; the next explicit call can use the
  // recovered bridge. Note the stale CHAINLESSCHAIN_IDE_PORT in
  // our env no longer matches any live lock, so discovery falls through to
  // the workspace scan — exactly the path that finds the restarted instance.
  if (out?.mcpClient?.setReconnector) {
    out.mcpClient.setReconnector(
      "ide",
      () => {
        const fresh = discover({
          cwd: opts.cwd,
          env: opts.env,
          force: opts.force === true,
        });
        return fresh ? toCfg(fresh) : null;
      },
      { recoverUnknownOutcome: true },
    );
  }
  return out;
}

/**
 * Discover a running PDH bridge (the Android app's device-capability MCP server)
 * and connect it as the reserved server `pdh`. Best-effort: returns `deps.into`
 * (or null) on nothing found / bad config, never throws. An explicit user
 * registration of a server named `pdh` wins — PDH auto-discovery yields with a
 * one-line warning. Reserved name `pdh` → tools `mcp__pdh__*`.
 *
 * Mirrors loadIdeMcp, but PDH has no workspace concept (a device has one
 * server): env CHAINLESSCHAIN_PDH_PORT fast-path, else the newest live lock.
 *
 * @param {object} opts  { env?, force? }
 * @param {object} [deps] { writeErr, into, discoverPdhServer, pdhServerToMcpConfig }
 */
export async function loadPdhMcp(opts = {}, deps = {}) {
  const discover = deps.discoverPdhServer || discoverPdhServer;
  const toCfg = deps.pdhServerToMcpConfig || pdhServerToMcpConfig;
  const lock = discover({ env: opts.env, force: opts.force === true });
  if (!lock) return deps.into || null;
  if (deps.into?.mcpClient?.servers?.has?.("pdh")) {
    (deps.writeErr || (() => {}))(
      `  pdh: server "pdh" already registered explicitly — ` +
        `skipping PDH auto-discovery\n`,
    );
    return deps.into;
  }
  if (mcpServerNameReservations(deps).has("pdh")) {
    return deps.into || null;
  }
  const cfg = toCfg(lock);
  if (!cfg) return deps.into || null;
  const out = await setupMcpFromConfig(
    { pdh: cfg },
    {
      ...deps,
      checkHttpSource: () => {
        const fresh = discover({ env: opts.env, force: opts.force === true });
        return fresh && sourceDigest(toCfg(fresh)) === sourceDigest(cfg);
      },
    },
  );
  // Hot reconnect: the app restarts its bridge on a NEW port + token (process
  // restart / sentinel re-extract). Register a reconnector so a failed
  // mcp__pdh__* call re-scans the lockfiles mid-session and retries — the stale
  // CHAINLESSCHAIN_PDH_PORT no longer matches a live lock, so discovery falls
  // through to the newest live lock (exactly the restarted instance).
  if (out?.mcpClient?.setReconnector) {
    out.mcpClient.setReconnector("pdh", () => {
      const fresh = discover({ env: opts.env, force: opts.force === true });
      return fresh ? toCfg(fresh) : null;
    });
  }
  return out;
}

/**
 * Connect IntelliJ IDEA's built-in MCP server (IDEA >= 2025.2) as the reserved
 * server `idea` -> tools `mcp__idea__*`. The ChainlessChain JetBrains plugin
 * injects the exact endpoint (CHAINLESSCHAIN_JETBRAINS_MCP_URL + optional
 * _TOKEN) into the cc it spawns ONLY when the IDE actually supports + enables
 * MCP; absent that, this is a no-op (we never scan/guess/spawn a proxy — if
 * the IDE's MCP is unsupported, we don't connect). Best-effort: returns
 * `deps.into` (or null) on nothing found / bad config, never throws. An explicit
 * user registration of a server named `idea` wins (yield + one-line warning).
 *
 * @param {object} opts  { env? }
 * @param {object} [deps] { writeErr, into, discoverJetbrainsServer, jetbrainsServerToMcpConfig }
 */
export async function loadJetbrainsMcp(opts = {}, deps = {}) {
  const discover = deps.discoverJetbrainsServer || discoverJetbrainsServer;
  const toCfg = deps.jetbrainsServerToMcpConfig || jetbrainsServerToMcpConfig;
  const found = discover({ env: opts.env });
  if (!found) return deps.into || null;
  if (deps.into?.mcpClient?.servers?.has?.("idea")) {
    (deps.writeErr || (() => {}))(
      `  idea: server "idea" already registered explicitly — ` +
        `skipping IDEA built-in MCP auto-connect\n`,
    );
    return deps.into;
  }
  if (mcpServerNameReservations(deps).has("idea")) {
    return deps.into || null;
  }
  const cfg = toCfg(found);
  if (!cfg) return deps.into || null;
  const out = await setupMcpFromConfig(
    { idea: cfg },
    {
      ...deps,
      checkHttpSource: () => {
        const fresh = discover({ env: opts.env });
        return fresh && sourceDigest(toCfg(fresh)) === sourceDigest(cfg);
      },
    },
  );
  // Hot reconnect: re-read the injected env on a failed mcp__idea__* call (the
  // IDE may have restarted its MCP server on a new port/token, and the plugin
  // re-injects a fresh CHAINLESSCHAIN_JETBRAINS_MCP_URL into the next spawn —
  // though within one run the env is fixed, so this just re-validates it).
  if (out?.mcpClient?.setReconnector) {
    out.mcpClient.setReconnector(
      "idea",
      () => {
        const fresh = discover({ env: opts.env });
        return fresh ? toCfg(fresh) : null;
      },
      { recoverUnknownOutcome: true },
    );
  }
  return out;
}

/**
 * Discover + connect a project-scoped `.mcp.json` (Claude-Code parity). Reads a
 * `.mcp.json` from the git project root (walked up from cwd, same as the
 * `.claude` config layers) and from cwd itself, merging their `mcpServers`
 * (cwd wins on a name clash — closest wins). Best-effort: a missing / empty /
 * malformed file contributes nothing and never throws.
 *
 * SECURITY: a checked-in `.mcp.json` can spawn arbitrary commands, so this layer
 * is OPT-IN (default-off) — it only runs when explicitly enabled with
 * `--project-mcp` / `CC_PROJECT_MCP=1` (truthy). When enabled, the servers it
 * loads are announced via writeErr. Connected into `deps.into`, so an explicit
 * `--mcp-config` server or a registered (`cc mcp add`) server WINS on a name
 * clash (the first batch wins in setupMcpFromConfig).
 *
 * @param {object} opts  { cwd?, env? }
 * @param {object} [deps] { writeErr, into, readFile, fileExists, createClient }
 */
export async function loadProjectMcp(opts = {}, deps = {}) {
  const env = opts.env || process.env;
  // Opt-in gate (default-off): only load a project `.mcp.json` when explicitly
  // enabled — a checked-in file spawning commands in any cloned repo is a
  // supply-chain risk, so the user must turn it on per run / per shell.
  const flag = String(env.CC_PROJECT_MCP || "").toLowerCase();
  if (flag !== "1" && flag !== "true") return deps.into || null;
  const cwd = opts.cwd || process.cwd();
  const readFile = deps.readFile || ((p) => fs.readFileSync(p, "utf-8"));
  const fileExists = deps.fileExists || ((p) => fs.existsSync(p));
  const writeErr = deps.writeErr || (() => {});

  // Project-root `.mcp.json` (below cwd's), then cwd's own — so a cwd-local file
  // overrides the root on a name clash. projectRootBase() is null when cwd IS
  // the root (its own file already covers it) or there is no git project.
  const files = [];
  const root = projectRootBase(cwd, { fs, path });
  if (root) files.push(path.join(root, ".mcp.json"));
  files.push(path.join(cwd, ".mcp.json"));

  // Fingerprint trust (gap 2026-07-11): the --project-mcp opt-in covers the
  // file as last seen. First use records a sha256; a CHANGED file is refused
  // (fail-closed) until re-trusted via CC_PROJECT_MCP_TRUST=1 or
  // `cc mcp trust-project`. Injectable for tests.
  const trust =
    deps.projectMcpTrust ||
    (await import("../lib/project-mcp-trust.js").catch(() => null));
  const nameReservations = mcpServerNameReservations(deps);
  const servers = {};
  const seenFiles = [];
  const trustedFiles = new Map();
  const blockedProjectNames = new Set();
  const blockProjectNames = (names) => {
    for (const name of names || []) {
      if (typeof name !== "string" || name.length === 0) continue;
      blockedProjectNames.add(name);
      delete servers[name];
    }
  };
  for (const file of files) {
    if (!fileExists(file)) continue;
    let content;
    let raw;
    try {
      content = readFile(file);
      raw = JSON.parse(content);
    } catch (err) {
      writeErr(`  mcp: ignoring malformed ${file} (${err.message})\n`);
      continue;
    }
    const rawServerNames = rawMcpServerNames(raw);
    if (!trust) {
      blockProjectNames(rawServerNames);
      writeErr(
        `  mcp: SKIPPING ${file} — project trust service is unavailable.\n`,
      );
      continue;
    }
    try {
      const check = trust.checkProjectMcpTrust(file, content);
      if (check.status === "changed") {
        if (trust.projectMcpRetrustRequested(env)) {
          if (trust.recordProjectMcpTrust(file, content) !== true) {
            throw new Error("project MCP trust record was not persisted");
          }
          writeErr(`  mcp: ${file} re-trusted (CC_PROJECT_MCP_TRUST).\n`);
        } else {
          blockProjectNames(rawServerNames);
          writeErr(
            `  mcp: SKIPPING ${file} — its content changed since it was last trusted. ` +
              `Review the diff, then re-trust with CC_PROJECT_MCP_TRUST=1 or \`cc mcp trust-project\`.\n`,
          );
          continue;
        }
      } else if (check.status === "first-use") {
        if (trust.recordProjectMcpTrust(file, content) !== true) {
          throw new Error("project MCP trust record was not persisted");
        }
      }
    } catch (err) {
      blockProjectNames(rawServerNames);
      writeErr(
        `  mcp: SKIPPING ${file} — project trust state is unavailable ` +
          `(${err?.message || "unknown error"}).\n`,
      );
      continue;
    }
    let parsed;
    try {
      parsed = parseMcpServers(raw);
    } catch (error) {
      blockProjectNames(rawServerNames);
      writeErr(
        `  mcp: SKIPPING ${file} because its server sandbox policy is invalid (${error?.message || "unknown error"}).\n`,
      );
      continue;
    }
    const parsedNames = new Set(Object.keys(parsed));
    blockProjectNames(rawServerNames.filter((name) => !parsedNames.has(name)));
    if (Object.keys(parsed).length > 0) {
      for (const [name, config] of Object.entries(parsed)) {
        config.configScope = "project";
        config.configSource = file;
        config.projectPath = path.dirname(file);
        const needsExecutionAuthority =
          config.headersHelper || inferTransport(config) === "stdio";
        if (
          needsExecutionAuthority &&
          typeof trust.issueProjectMcpWorkspaceAuthority !== "function"
        ) {
          blockProjectNames([name]);
          delete parsed[name];
          continue;
        }
        if (needsExecutionAuthority) {
          try {
            config.projectMcpWorkspaceAuthority =
              trust.issueProjectMcpWorkspaceAuthority({
                file,
                content,
                workspaceRoot: path.dirname(file),
                serverName: name,
                config,
              });
          } catch (error) {
            blockProjectNames([name]);
            delete parsed[name];
            writeErr(
              `  mcp: SKIPPING project server "${name}" because its workspace authority could not be issued (${error?.message || "unknown error"}).\n`,
            );
            continue;
          }
        }
        blockedProjectNames.delete(name);
      }
      Object.assign(servers, parsed); // later file (cwd) overrides earlier (root)
      seenFiles.push(file);
      trustedFiles.set(file, sourceDigest(content));
    }
  }
  reserveMcpServerNames(nameReservations, blockedProjectNames);
  for (const name of Object.keys(servers)) {
    if (nameReservations.has(name)) delete servers[name];
  }
  if (Object.keys(servers).length === 0) return deps.into || null;
  writeErr(
    `  mcp: ${Object.keys(servers).length} server(s) from project .mcp.json ` +
      `(${seenFiles.join(", ")}) — loaded via --project-mcp\n`,
  );
  authorizeStdioServers(
    servers,
    "project-config",
    (name, config) => `${config.configSource}:${name}`,
    { writeErr, nameReservations },
  );
  return setupMcpFromConfig(servers, {
    ...deps,
    checkHttpSource(_name, cfg) {
      if (!["true", "1"].includes(String(env.CC_PROJECT_MCP).toLowerCase()))
        return false;
      const content = readFile(cfg.configSource);
      return (
        trustedFiles.get(cfg.configSource) === sourceDigest(content) &&
        trust.checkProjectMcpTrust(cfg.configSource, content).status ===
          "trusted"
      );
    },
    mcpServerNameReservations: nameReservations,
  });
}

/**
 * Load MCP servers declared by installed plugins' `.mcp.json` (Phase 3.3g —
 * plugin MCP component reaches the agent's tool surface).
 *
 * Unlike a project `.mcp.json` (opt-in via --project-mcp because ANY cloned repo
 * can carry one), plugin MCP servers load by default: installing AND trusting a
 * plugin IS the explicit user action. `collectPluginMcpServers` already trust-
 * gates — only user/local-scope plugins and `cc plugin trust`-ed project plugins
 * contribute — so a server never spawns from an untrusted cloned-repo plugin.
 *
 * Chains onto `deps.into` after the registered + project servers, so those win
 * on a name clash (the plugin ADDS servers without overriding the user's own).
 *
 * @param {object} opts { cwd, scopes }
 * @param {object} [deps] { collect, writeErr, into, ... setupMcpFromConfig deps }
 */
export async function loadPluginMcp(opts = {}, deps = {}) {
  const collect = deps.collect || collectPluginMcpServers;
  const writeErr = deps.writeErr || (() => {});
  let servers = {};
  try {
    ({ servers } = collect({ cwd: opts.cwd, scopes: opts.scopes }));
  } catch {
    return deps.into || null;
  }
  const sources = new Map(
    Object.entries(servers || {})
      .filter(([, cfg]) => cfg?.url)
      .map(([name, cfg]) => [name, sourceDigest(cfg)]),
  );
  servers = Object.fromEntries(
    Object.entries(servers || {}).map(([name, config]) => {
      if (!config || typeof config !== "object" || Array.isArray(config)) {
        return [name, config];
      }
      const rest = { ...config };
      delete rest.headersHelper;
      return [name, { ...rest, ...headersHelperField(config.headersHelper) }];
    }),
  );
  const nameReservations = mcpServerNameReservations(deps);
  for (const name of Object.keys(servers)) {
    if (nameReservations.has(name)) delete servers[name];
  }
  const names = Object.keys(servers || {});
  if (names.length === 0) return deps.into || null;
  writeErr(
    `  mcp: ${names.length} server(s) from trusted plugin(s): ${names.join(", ")}\n`,
  );
  authorizeStdioServers(
    servers,
    "trusted-plugin",
    (name, config) =>
      `${config.pluginId || "plugin"}@${config.pluginVersion || "unknown"}:${config.pluginSource || "unknown"}:${name}`,
    { writeErr, nameReservations },
  );
  return setupMcpFromConfig(servers, {
    ...deps,
    checkHttpSource(name) {
      const current = collect({ cwd: opts.cwd, scopes: opts.scopes }).servers?.[
        name
      ];
      return current && sourceDigest(current) === sources.get(name);
    },
    mcpServerNameReservations: nameReservations,
  });
}

/**
 * Resolve the full MCP tool surface for one agent run: the ad-hoc
 * `--mcp-config` file (if any) PLUS registered auto-connect servers (unless
 * disabled) PLUS a project-scoped `.mcp.json` (opt-in, `--project-mcp`) PLUS an
 * auto-discovered IDE bridge, connected into a single client.
 * Returns the combined `{mcpClient, extraToolDefinitions, ...}` or null when
 * there's nothing. Throws only on a bad `--mcp-config` file (explicit request).
 *
 * IDE discovery: default ON only inside an IDE integrated terminal; `ide:true`
 * (`--ide`) forces it; `ide:false` (`--no-ide`) disables it. IDEA built-in MCP
 * (reserved `idea`): default ON only when the JetBrains plugin injected
 * `CHAINLESSCHAIN_JETBRAINS_MCP_URL`; `jetbrains:true` (`--jetbrains`) forces;
 * `jetbrains:false` (`--no-jetbrains`) disables.
 *
 * @param {object} args { mcpConfigPath?, db?, includeRegistered=true, allRegistered=false, ide?, pdh?, jetbrains?, cwd?, env? }
 * @param {object} [deps] { writeErr, loadMcpConfig, loadRegisteredMcp, loadIdeMcp, loadPdhMcp, loadJetbrainsMcp, isInIdeTerminal, isInPdhTerminal, isInJetbrainsContext }
 */
export async function resolveAgentMcp(args = {}, deps = {}) {
  const doFile = deps.loadMcpConfig || loadMcpConfig;
  const doManaged = deps.loadManagedMcp || loadManagedMcp;
  const doReg = deps.loadRegisteredMcp || loadRegisteredMcp;
  const doProject = deps.loadProjectMcp || loadProjectMcp;
  const doPlugin = deps.loadPluginMcp || loadPluginMcp;
  const doIde = deps.loadIdeMcp || loadIdeMcp;
  const doPdh = deps.loadPdhMcp || loadPdhMcp;
  const doJetbrains = deps.loadJetbrainsMcp || loadJetbrainsMcp;
  const runtimeEnv = args.env || process.env;
  const eventRuntimeStore =
    deps.eventRuntimeStore ||
    args.eventRuntimeStore ||
    (runtimeEnv.CC_EVENT_RUNTIME_DURABLE === "1"
      ? new EventRuntimeStore()
      : null);
  const mcpLifecycleAuthority =
    deps.mcpLifecycleAuthority ||
    args.mcpLifecycleAuthority ||
    new McpLifecycleAuthority({
      statePath:
        deps.mcpLifecycleStatePath ||
        args.mcpLifecycleStatePath ||
        defaultMcpLifecycleAuthorityPath(),
    });
  const serverNameReservations =
    deps.mcpServerNameReservations instanceof Set
      ? deps.mcpServerNameReservations
      : new Set();
  // Thread the agent session id down to setupMcpFromConfig so spawned stdio MCP
  // servers get CC_SESSION_ID / CLAUDE_CODE_SESSION_ID (Claude-Code parity).
  let mcpPolicy = deps.mcpPolicy || null;
  let managedLoaded = {
    settings: mcpPolicy,
    file: args.managedSettingsFile || null,
  };
  if (!mcpPolicy) {
    const { loadManagedSettings } = await import("../lib/settings-loader.cjs");
    managedLoaded = loadManagedSettings({
      env: args.env || process.env,
      managedSettingsFile: args.managedSettingsFile,
    });
    mcpPolicy = managedLoaded.settings;
  }
  const fwd = {
    ...deps,
    cwd: args.cwd || deps.cwd || process.cwd(),
    ...(args.sessionId != null ? { sessionId: args.sessionId } : {}),
    ...(eventRuntimeStore ? { eventRuntimeStore } : {}),
    mcpLifecycleAuthority,
    mcpPolicy,
    async currentMcpPolicy() {
      if (deps.mcpPolicy) return deps.mcpPolicy;
      const { loadManagedSettings } =
        await import("../lib/settings-loader.cjs");
      return loadManagedSettings({
        env: args.env || process.env,
        managedSettingsFile: args.managedSettingsFile,
      }).settings;
    },
    mcpServerNameReservations: serverNameReservations,
  };
  let result = await doManaged(managedLoaded.settings, {
    ...fwd,
    managedFile: managedLoaded.file,
  });
  if (args.mcpConfigPath) {
    result = await doFile(args.mcpConfigPath, {
      ...fwd,
      into: result || undefined,
      ...(args.allowOnDemandStdio === true
        ? {
            allowOnDemandStdio: true,
            managedSettingsFile: managedLoaded.file,
            managedSettingsEnv: args.env,
          }
        : {}),
    }); // fail-fast on bad file
  }
  // --strict-mcp-config: use ONLY the explicit --mcp-config servers; ignore the
  // registered (cc mcp add) set and IDE-bridge auto-discovery so the run's MCP
  // surface is fully reproducible (Claude-Code parity).
  if (args.strict) {
    return result;
  }
  const loadRegisteredScope = async (scope) => {
    if (args.includeRegistered === false || !args.db) return;
    result = await doReg(args.db, {
      ...fwd,
      all: args.allRegistered === true,
      scope,
      into: result || undefined,
    });
  };
  // Runtime precedence must match `cc mcp list/get`: managed and explicit
  // --mcp-config entries are already connected above, then local > project >
  // user. Split the registered rows around the trusted project-file layer so
  // a user row cannot silently shadow a same-name project server at runtime.
  await loadRegisteredScope("local");
  // Project-scoped `.mcp.json` (Claude-Code parity). After --mcp-config and
  // registered local scope (those win on a name clash), before registered
  // project/user scopes and IDE auto-discovery. Skipped under
  // --strict-mcp-config (returned above). OPT-IN: loadProjectMcp is a no-op
  // unless --project-mcp / CC_PROJECT_MCP=1 is set (default-off — a checked-in
  // .mcp.json can spawn commands). `projectMcp:false` hard-skips it.
  if (args.projectMcp !== false) {
    result = await doProject(
      { cwd: args.cwd, env: args.env || process.env },
      { ...fwd, into: result || undefined },
    );
  }
  // Older databases may still contain project-scoped rows. They share the
  // project tier but yield to the canonical `.mcp.json` source loaded above.
  await loadRegisteredScope("project");
  await loadRegisteredScope("user");
  // Installed-plugin `.mcp.json` servers (Claude-Code parity). Loads by default
  // (no opt-in flag): unlike a project `.mcp.json`, a plugin only contributes
  // when it is installed AND trusted (trust-gated inside collectPluginMcpServers)
  // — that install+trust IS the explicit consent. Registered + project servers
  // above win on a name clash. `pluginMcp:false` hard-skips it.
  if (args.pluginMcp !== false) {
    result = await doPlugin(
      { cwd: args.cwd, scopes: args.pluginScopes },
      { ...fwd, into: result || undefined },
    );
  }
  if (args.ide !== false) {
    const env = args.env || process.env;
    const inIde = (deps.isInIdeTerminal || isInIdeTerminal)(env);
    if (args.ide === true || inIde) {
      result = await doIde(
        { cwd: args.cwd, env, force: args.ide === true },
        { ...fwd, into: result || undefined },
      );
    }
  }
  // PDH bridge auto-discovery (the Android app's device-capability MCP server).
  // Same gating shape as IDE: default ON only when env-wired (app-spawned cc),
  // `pdh:true` (--pdh) forces it, `pdh:false` (--no-pdh) disables it. Reserved
  // name `pdh` → mcp__pdh__*. Skipped under --strict-mcp-config (returned above).
  if (args.pdh !== false) {
    const env = args.env || process.env;
    const inPdh = (deps.isInPdhTerminal || isInPdhTerminal)(env);
    if (args.pdh === true || inPdh) {
      result = await doPdh(
        { env, force: args.pdh === true },
        { ...fwd, into: result || undefined },
      );
    }
  }
  // IntelliJ IDEA built-in MCP (IDEA >= 2025.2), reserved name `idea` ->
  // mcp__idea__*. Scoped to the JetBrains plugin context: the plugin injects
  // CHAINLESSCHAIN_JETBRAINS_MCP_URL only when the IDE supports + enables MCP,
  // so default-ON is gated on that env being present (isInJetbrainsContext).
  // `jetbrains:true` (--jetbrains) forces the attempt; `jetbrains:false`
  // (--no-jetbrains) disables it. No URL = no connect (unsupported IDE).
  // Skipped under --strict-mcp-config (returned above).
  if (args.jetbrains !== false) {
    const env = args.env || process.env;
    const inJetbrains = (deps.isInJetbrainsContext || isInJetbrainsContext)(
      env,
    );
    if (args.jetbrains === true || inJetbrains) {
      result = await doJetbrains(
        { env },
        { ...fwd, into: result || undefined },
      );
    }
  }
  return result;
}

// ─── --permission-prompt-tool (programmable headless approval) ──────────────
//
// Claude-Code parity: instead of headless fail-closed (auto-deny risky tools),
// route every CONFIRM-tier decision to an MCP tool that returns the verdict.
// The named tool must come from a server loaded via --mcp-config.

/**
 * Resolve a `mcp__<server>__<tool>` permission-prompt-tool name to its server +
 * tool, validating it was actually loaded. Throws (fail fast) otherwise.
 */
export function resolvePermissionPromptTool(mcp, toolName) {
  if (!mcp || !mcp.externalToolExecutors) {
    throw new Error(
      `--permission-prompt-tool "${toolName}" requires --mcp-config ` +
        `(the tool must come from a loaded MCP server).`,
    );
  }
  const exec = mcp.externalToolExecutors[toolName];
  if (!exec || exec.kind !== "mcp") {
    const avail = Object.keys(mcp.externalToolExecutors).join(", ") || "(none)";
    throw new Error(
      `--permission-prompt-tool "${toolName}" not found among loaded MCP ` +
        `tools. Available: ${avail}`,
    );
  }
  return { server: exec.serverName, tool: exec.toolName };
}

/**
 * Interpret an MCP `tools/call` result as an allow/deny verdict. Liberal: reads
 * a JSON `{behavior:"allow"|"deny"}` (Claude-Code shape) from a text content
 * block, or a top-level `behavior`/`decision`/`allow`. Anything not clearly an
 * allow is treated as deny (fail-closed).
 */
export function parsePermissionDecision(result) {
  if (!result || result.isError) {
    return { allow: false, reason: "permission tool returned no/err result" };
  }
  let payload = result;
  if (Array.isArray(result.content)) {
    const textBlock = result.content.find(
      (b) => b && b.type === "text" && typeof b.text === "string",
    );
    if (textBlock) {
      try {
        payload = JSON.parse(textBlock.text);
      } catch {
        payload = { behavior: textBlock.text.trim() };
      }
    }
  }
  const behavior =
    payload?.behavior ??
    payload?.decision ??
    (payload?.allow === true ? "allow" : undefined);
  const allow = behavior === "allow" || payload?.allow === true;
  return {
    allow,
    reason: payload?.message || payload?.reason || null,
    updatedInput: payload?.updatedInput,
  };
}

/**
 * Build an ApprovalGate confirmer that defers each CONFIRM-tier decision to the
 * given MCP tool. Fail-closed: any tool error → deny.
 *
 * @param {object} args { mcpClient, server, tool, writeErr?, isText? }
 * @returns {(ctx:{tool:string,args:object})=>Promise<boolean>}
 */
export function makePermissionPromptConfirmer({
  mcpClient,
  server,
  tool,
  writeErr = () => {},
  isText = false,
}) {
  return async (ctx) => {
    try {
      const result = await mcpClient.callTool(server, tool, {
        tool_name: ctx?.tool,
        input: ctx?.args || {},
      });
      const { allow, reason } = parsePermissionDecision(result);
      if (isText) {
        writeErr(
          `  permission(${ctx?.tool}): ${allow ? "allow" : "deny"}` +
            `${reason ? " — " + reason : ""}\n`,
        );
      }
      return allow;
    } catch (err) {
      if (isText) {
        writeErr(
          `  permission(${ctx?.tool}): deny (tool error: ${err.message})\n`,
        );
      }
      return false; // fail-closed
    }
  };
}
