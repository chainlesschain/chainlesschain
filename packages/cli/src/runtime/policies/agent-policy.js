import { captureAgentExecutionPolicy } from "../../lib/agent-execution-policy.js";
import { resolveLlmConnection } from "../../lib/llm-connection-resolution.js";

export function resolveAgentPolicy({
  config = null,
  overrides = {},
  defaults = {},
} = {}) {
  const llm = config?.llm || {};
  const executionPolicy = captureAgentExecutionPolicy(overrides);
  const provider =
    overrides.provider || llm.provider || defaults.provider || "ollama";
  const connection = resolveLlmConnection(overrides, [llm, defaults], {
    defaultProvider: provider,
    defaultModel:
      defaults.model ||
      (provider === "anthropic"
        ? "claude-sonnet-4-6"
        : provider === "ollama"
          ? "qwen2:7b"
          : null),
  });

  return {
    model: connection.model || defaults.model || "qwen2:7b",
    contextMemoryModelWindowTokens: overrides.contextMemoryModelWindowTokens,
    maxOutputTokens: overrides.maxOutputTokens,
    maxTurns: overrides.maxTurns,
    visionModel: overrides.visionModel,
    provider: connection.provider,
    baseUrl: connection.baseUrl,
    apiKey: connection.apiKey || null,
    sessionId: overrides.sessionId || null,
    agentId: overrides.agentId || null,
    recallMemory:
      overrides.recallMemory === false ? false : overrides.recallMemory,
    recallLimit: overrides.recallLimit,
    recallQuery: overrides.recallQuery,
    noStream: overrides.noStream === true,
    parkOnExit: overrides.parkOnExit === false ? false : true,
    bundlePath: overrides.bundlePath || null,
    remoteSessionRelayUrl: overrides.remoteSessionRelayUrl || null,
    remoteSessionPeerId: overrides.remoteSessionPeerId || null,
    ...executionPolicy,
    additionalDirectories: executionPolicy.additionalDirectories || [],
    autoCheckpoint: overrides.autoCheckpoint === true,
    // Managed workspace checkpoints are consumed by both headless runners and
    // the interactive REPL. Keep these explicit because this policy is an
    // allowlist; dropping them would silently disable the requested safety
    // boundary for interactive tool execution.
    managedCheckpoint: overrides.managedCheckpoint === true,
    managedCheckpointStateDir:
      overrides.managedCheckpointStateDir == null
        ? null
        : String(overrides.managedCheckpointStateDir),
    managedCheckpointExclusions: Array.isArray(
      overrides.managedCheckpointExclusions,
    )
      ? [...overrides.managedCheckpointExclusions]
      : [],
    worktreeId:
      overrides.worktreeId == null ? null : String(overrides.worktreeId),
    sessionBudgetRoot:
      overrides.sessionBudgetRoot &&
      typeof overrides.sessionBudgetRoot === "object"
        ? Object.freeze({
            ...overrides.sessionBudgetRoot,
            limits: Object.freeze({
              ...(overrides.sessionBudgetRoot.limits || {}),
            }),
          })
        : null,
    ...(overrides.observabilityScope &&
    typeof overrides.observabilityScope === "object"
      ? { observabilityScope: { ...overrides.observabilityScope } }
      : {}),
    systemPrompt: overrides.systemPrompt || null,
    appendSystemPrompt: overrides.appendSystemPrompt || null,
    fallbackModel: overrides.fallbackModel || null,
    mcpConfig: overrides.mcpConfig || null,
    useRegisteredMcp: overrides.useRegisteredMcp !== false,
    // IDE bridge tri-state (undefined=auto / true=--ide / false=--no-ide); the
    // REPL forwards it to resolveAgentMcp so --ide/--no-ide work interactively.
    ide: overrides.ide,
    // IDEA built-in MCP tri-state (undefined=auto when the JetBrains plugin
    // injected the endpoint / true=--jetbrains / false=--no-jetbrains).
    jetbrains: overrides.jetbrains,
    // Consumed by the interactive REPL (startAgentRepl) — plain passthrough
    // (undefined = unset). These were silently dropped by this allowlist
    // before 2026-07-09, breaking --vim/--think/--thinking-budget/
    // --fallback-model/--pdh/--permission-mode for interactive sessions.
    permissionMode: overrides.permissionMode,
    // --no-project-memory tri-state (undefined=default-on / false=lean prompt).
    // Plain passthrough consumed by startAgentRepl → composeSystemPrompt /
    // buildSystemPrompt; without this allowlist entry the flag would be silently
    // dropped for interactive sessions (same class as the vim/think/pdh fixes).
    projectMemory: overrides.projectMemory,
    vimMode: overrides.vimMode,
    thinking: overrides.thinking,
    thinkingBudget: overrides.thinkingBudget,
    fallbackModels: overrides.fallbackModels,
    pdh: overrides.pdh,
    outputStyle: overrides.outputStyle,
    settingsFile: overrides.settingsFile || null,
    // Captured before settings-file env overrides. The REPL consumes this
    // immutable launch snapshot for Claude-compatible project storage so a
    // checked-in settings file cannot redirect transcripts or auto memory.
    claudeStorageLaunchEnv:
      overrides.claudeStorageLaunchEnv &&
      typeof overrides.claudeStorageLaunchEnv === "object"
        ? Object.freeze({ ...overrides.claudeStorageLaunchEnv })
        : null,
    disableSlashCommands: overrides.disableSlashCommands === true,
    // --remote-control also applies interactively: the REPL starts the
    // paired-device approval bridge at startup (批26).
    remoteControl: overrides.remoteControl === true,
    remoteControlAllowLan: overrides.remoteControlAllowLan === true,
    // --channels: inbound channel listeners (webhook/telegram) whose events
    // become user turns in the interactive session (gap-2026-07-11 P0#5).
    channels: overrides.channels || null,
  };
}

export function resolveServerPolicy(overrides = {}) {
  return {
    port: overrides.port,
    host: overrides.host,
    token: overrides.token || null,
    maxConnections: overrides.maxConnections,
    timeout: overrides.timeout,
    allowRemote: Boolean(overrides.allowRemote),
    project: overrides.project || process.cwd(),
    httpPort: overrides.httpPort || null,
    bundlePath: overrides.bundlePath || null,
    // startServer() reads these for the Remote Session E2EE relay. They were
    // silently dropped by this allowlist before 2026-07-09 — `cc serve
    // --remote-session-relay-url` never actually enabled the relay (same
    // allowlist-drop class as the batch-9 resolveAgentPolicy fix).
    remoteSessionRelayUrl: overrides.remoteSessionRelayUrl || null,
    remoteSessionPeerId: overrides.remoteSessionPeerId || null,
  };
}

export function resolveUiPolicy(overrides = {}) {
  return {
    port: overrides.port,
    wsPort: overrides.wsPort,
    host: overrides.host,
    open: overrides.open !== false,
    token: overrides.token || null,
    webPanelDir: overrides.webPanelDir || null,
    uiMode: overrides.uiMode || "auto",
  };
}
