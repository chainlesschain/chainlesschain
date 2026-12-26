/**
 * Panel introspection commands `/cost` and `/context` (Claude Code REPL
 * parity). Rather than re-implement pricing / context-window math in the
 * webview, these defer to the CLI's source of truth — `cc cost <id>` and
 * `cc context <id>` — for THIS panel's session, mirroring how `/sessions`
 * defers to `cc session list`. Pure Node; `deps.execFile` is injectable.
 */
const { execFile } = require("child_process");
const { hardenedEnv } = require("../hardened-env");
const { escapeCmdArgs } = require("../win-shell");

/**
 * Build CLI args for an introspection command scoped to a session.
 * `cost`    → `cost <id>` (estimated $ + token rollup)
 * `context` → `context <id> [--model m] [--provider p]` (window usage)
 */
function buildIntrospectArgs(kind, sessionId, { model, provider, json } = {}) {
  const id = String(sessionId || "").trim();
  if (kind === "cost") return ["cost", id];
  const args = ["context", id];
  if (model && String(model).trim()) args.push("--model", String(model).trim());
  if (provider && String(provider).trim()) {
    args.push("--provider", String(provider).trim());
  }
  if (json) args.push("--json");
  return args;
}

/**
 * Parse `cc context --json` stdout into the compact status the persistent panel
 * indicator renders. Returns null when the text is not the expected JSON or is
 * missing the window/total fields (caller then leaves the indicator unchanged).
 * Shape from the CLI: { contextWindow, totalTokens, overflows, … }.
 */
function parseContextStatus(text) {
  let data;
  try {
    data = JSON.parse(String(text || ""));
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const total = Number(data.totalTokens);
  const window = Number(data.contextWindow);
  if (!Number.isFinite(total) || !Number.isFinite(window) || window <= 0) {
    return null;
  }
  const pct = Math.round((total / window) * 100);
  return {
    total,
    window,
    pct,
    overflow: data.overflows === true || total > window,
  };
}

/**
 * Derive the context-window status locally from the LAST LLM call's usage
 * (a `token_usage` event): that call's prompt + completion size IS the live
 * context size, so once the window size is known (one `cc context --json`
 * probe, cached per model) the per-turn indicator needs no CLI spawn at all —
 * on Windows each cold `cc` spawn costs seconds, once per turn. Returns null
 * when the usage/window can't produce a meaningful status (caller falls back
 * to the authoritative CLI probe).
 */
function contextStatusFromUsage(usage, window) {
  if (!usage || typeof usage !== "object") return null;
  const w = Number(window);
  if (!Number.isFinite(w) || w <= 0) return null;
  const total =
    (Number(usage.input_tokens) || 0) +
    (Number(usage.cache_read_input_tokens) || 0) +
    (Number(usage.cache_creation_input_tokens) || 0) +
    (Number(usage.output_tokens) || 0);
  if (total <= 0) return null;
  return {
    total,
    window: w,
    pct: Math.round((total / w) * 100),
    overflow: total > w,
  };
}

/**
 * Run a CLI command without throwing away its process outcome.
 *
 * The older runCliText API remains a string-returning compatibility wrapper
 * for cost/context and other extension features. Slash-command routing uses
 * this structured result so a non-zero exit, timeout or ENOENT is rendered as
 * an error instead of a successful-looking transcript block.
 */
function runCliResult({
  command = "cc",
  args = [],
  cwd,
  env,
  timeoutMs = 30000,
  maxBufferBytes = 1024 * 1024,
  strictUtf8 = false,
  signal,
  deps,
} = {}) {
  if (
    !Number.isSafeInteger(maxBufferBytes) ||
    maxBufferBytes < 1024 ||
    maxBufferBytes > 8 * 1024 * 1024
  ) {
    throw new TypeError("CLI output buffer limit is invalid or unbounded");
  }
  const run = (deps && deps.execFile) || execFile;
  const nativeExecutable =
    require("node:path").isAbsolute(command) && /\.(?:exe|com)$/i.test(command);
  const useShell = process.platform === "win32" && !nativeExecutable;
  return new Promise((resolve) => {
    run(
      command,
      // Under the Windows shell any caller-supplied argv (e.g. Plugin Manager's
      // free-form plugin source/registry) must be cmd-escaped or `&`/`|`/`%`
      // would break the command line or inject a second command.
      useShell ? escapeCmdArgs(args) : args,
      {
        cwd,
        // Hardened so cmd.exe doesn't resolve a repo-local `cc.bat` before PATH.
        env: hardenedEnv(env),
        timeout: timeoutMs,
        ...(signal ? { signal } : {}),
        windowsHide: true,
        maxBuffer: maxBufferBytes,
        ...(strictUtf8 ? { encoding: "buffer" } : {}),
        // npm global shims on Windows are .cmd files — they need a shell.
        shell: useShell,
      },
      (err, stdout, stderr) => {
        let decoded;
        try {
          decoded =
            strictUtf8 && Buffer.isBuffer(stdout)
              ? new TextDecoder("utf-8", { fatal: true }).decode(stdout)
              : String(stdout || "");
        } catch {
          resolve({
            ok: false,
            code: null,
            stdout: "",
            stderr: "",
            text: "CLI output unavailable",
            error: "CLI_OUTPUT_INVALID_UTF8",
            timedOut: false,
            signal: null,
          });
          return;
        }
        const out = decoded.trim();
        const errOut = String(stderr || "").trim();
        const combined = [out, errOut].filter(Boolean).join("\n");
        const timedOut =
          Boolean(err) &&
          (err.code === "ETIMEDOUT" ||
            (err.killed === true && err.signal === "SIGTERM"));
        resolve({
          ok: !err,
          code: !err ? 0 : typeof err.code === "number" ? err.code : null,
          signal: err?.signal || null,
          timedOut,
          stdout: out,
          stderr: errOut,
          text: err ? combined : out || errOut,
          error: err ? String(err.message || err) : null,
        });
      },
    );
  });
}

function runCliText(options = {}) {
  return runCliResult(options).then((result) => result.text);
}

module.exports = {
  buildIntrospectArgs,
  runCliResult,
  runCliText,
  parseContextStatus,
  contextStatusFromUsage,
};
