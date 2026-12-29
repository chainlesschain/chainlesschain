/**
 * Long-lived `cc agent` duplex session powering the chat panel.
 *
 * Spawns ONE persistent child:
 *   cc agent --input-format stream-json --output-format stream-json
 *            --include-partial-messages
 * and speaks the CLI's SDK-style protocol over its pipes:
 *   stdin  ← one NDJSON user event per turn   {"type":"user","text":"…"}
 *   stdout → NDJSON events (system/init, stream_event deltas, tool_use,
 *            tool_result, token_usage, result, …) → `onEvent(evt)`
 *
 * The child inherits CHAINLESSCHAIN_IDE_PORT/_TOKEN from the caller's env, so
 * the agent auto-connects back to THIS window's IDE bridge — selection
 * context, diagnostics feedback, and openDiff reviews all light up for free.
 *
 * Pure Node (no `vscode`); `deps.spawn` is injectable so tests drive it with
 * a fake child process.
 */
const { spawn } = require("child_process");
const { randomUUID } = require("node:crypto");
const { hardenedEnv } = require("../hardened-env");
const {
  requestAgentProcessStop,
  waitForAgentProcessStop,
} = require("./stop-agent-process");
const { boundedErrorCode } = require("./agent-diagnostics");
// Vendored @chainlesschain/agent-sdk (scripts/sync-agent-sdk.mjs): the
// protocol argv + NDJSON framing are SDK contracts now, not hand-rolled.
const { buildAgentArgs } = require("../vendor/agent-sdk/agent-session.js");
const { createNdjsonDecoder } = require("../vendor/agent-sdk/ndjson.js");

const MAX_STDERR_LINE_BYTES = 1024 * 1024;
const OVERSIZED_STDERR_LINE = "[stderr line exceeded 1 MiB and was discarded]";

function taskStateForEvent(event, previous) {
  if (!event || typeof event !== "object") return previous;
  if (event.type === "system" && event.subtype === "init") return "planning";
  if (event.type === "approval_request") return "waiting_approval";
  if (event.type === "tool_use") return "running_tool";
  if (event.type === "result") {
    if (event.subtype === "interrupted") return "cancelled";
    return event.is_error ||
      event.subtype === "blocked" ||
      event.subtype === "error"
      ? "failed"
      : "completed";
  }
  if (event.type === "session_error") return "failed";
  return previous;
}

class AgentChatSession {
  /**
   * @param {object} opts
   *   command   cc executable (default "cc"; Windows resolves cc.cmd via shell)
   *   args      extra CLI args appended after the protocol flags
   *   cwd       working directory for the agent (workspace root)
   *   env       environment for the child (include the bridge port/token!)
   *   onEvent   (evt:object) => void       parsed NDJSON event
   *   onProtocolRecord (record:object) => void   optional acceptance observer
   *   onStderr  (line:string) => void      raw stderr lines (tool trace, logs)
   *   onExit    ({code,signal}) => void
   *   deps      { spawn? } test seam
   */
  constructor(opts = {}) {
    this.opts = opts;
    this._deps = { spawn, ...(opts.deps || {}) };
    this.child = null;
    this._decode = null;
    this._stderrBuf = "";
    this._stderrBufBytes = 0;
    this._stderrDecoder = null;
    this._stderrDiscarding = false;
    this._stopConfirmation = null;
    this._stopFailed = false;
    this._stopPromise = null;
    this._exited = false;
    this._inputFailed = false;
    this._protocolGeneration = randomUUID();
    this._protocolSequence = 0;
    this._taskState = "queued";
    this._taskId = String(opts.taskId || randomUUID());
  }

  get running() {
    return (
      !!this.child &&
      !this._exited &&
      !this._stopConfirmation &&
      this.child.exitCode == null &&
      !this.child.killed
    );
  }

  get stopConfirmation() {
    return this._stopConfirmation;
  }

  get taskId() {
    return this._taskId;
  }

  start() {
    if (this.child) return this;
    this._stopConfirmation = null;
    this._stopFailed = false;
    this._stopPromise = null;
    this._exited = false;
    this._inputFailed = false;
    this._protocolGeneration = randomUUID();
    this._protocolSequence = 0;
    const command = this.opts.command || "cc";
    const args = buildAgentArgs({ extraArgs: this.opts.args || [] });
    this.child = this._deps.spawn(command, args, {
      cwd: this.opts.cwd || process.cwd(),
      // Hardened so cmd.exe doesn't resolve a repo-local `cc.bat` before PATH.
      env: { ...hardenedEnv(this.opts.env), CC_AGENT_TASK_ID: this._taskId },
      stdio: ["pipe", "pipe", "pipe"],
      // npm global shims on Windows are .cmd files — they need a shell.
      shell: process.platform === "win32",
    });
    this._stderrBuf = "";
    this._stderrBufBytes = 0;
    this._stderrDecoder = new TextDecoder("utf-8");
    this._stderrDiscarding = false;
    // SDK carry-buffer framing: a chunk boundary can split a line. Non-JSON
    // stdout surfaces as {type:"raw"} exactly as before.
    this._decode = createNdjsonDecoder((evt) => this._emit(evt), {
      onError: (_err, line) => {
        if (line) this._emit({ type: "raw", text: line.trim() });
      },
    });
    this.child.stdout.on("data", (chunk) => {
      this._decode(chunk);
    });
    this.child.stderr.on("data", (chunk) => {
      this._appendStderr(
        typeof chunk === "string"
          ? chunk
          : this._stderrDecoder.decode(chunk, { stream: true }),
      );
    });
    this.child.on("exit", () => {
      this._exited = true;
    });
    this.child.on("close", (code, signal) => {
      this._exited = true;
      // Flush a final unterminated line — error output often lacks the
      // trailing \n and would otherwise be dropped silently.
      try {
        this._decode.flush();
      } catch {
        /* best-effort */
      }
      this._appendStderr(this._stderrDecoder.decode());
      if (!this._stderrDiscarding) {
        this._emitStderrLine(this._stderrBuf.trimEnd());
      }
      this._stderrBuf = "";
      this._stderrBufBytes = 0;
      const child = this.child;
      this._recordProtocol("exit", {
        code,
        signal: signal || null,
        stdoutDrained: true,
      });
      this.child = null;
      if (typeof this.opts.onExit === "function") {
        try {
          this.opts.onExit({ code, signal, child });
        } catch {
          /* ignore */
        }
      }
    });
    this.child.on("error", (err) => {
      // spawn failure (cc not installed / not on PATH) — surface as an event
      const code = boundedErrorCode(err.code);
      this._emit({
        type: "session_error",
        error: err.message,
        ...(code ? { code } : {}),
      });
    });
    // stdin can emit an ASYNC 'error' (EPIPE) when we write just as the child
    // dies (crash mid-turn, or cc closing stdin) — with no listener it throws
    // uncaught in the extension host. The sync try/catch in sendEvent can't
    // catch it. Block later writes but continue draining stdout for receipts.
    if (this.child.stdin)
      this.child.stdin.on("error", (error) => {
        this._inputFailed = true;
        const code = boundedErrorCode(error.code);
        this._emit({
          type: "session_error",
          error: `Input delivery failed: ${error.message}`,
          ...(code ? { code } : {}),
        });
      });
    return this;
  }

  _emitStderrLine(line) {
    if (!line || typeof this.opts.onStderr !== "function") return;
    try {
      this.opts.onStderr(line);
    } catch {
      /* listener errors must not kill the pump */
    }
  }

  _appendStderr(text) {
    if (this._stderrDiscarding) {
      const end = text.indexOf("\n");
      if (end < 0) return;
      this._stderrDiscarding = false;
      text = text.slice(end + 1);
    }
    let offset = 0;
    let end;
    while ((end = text.indexOf("\n", offset)) >= 0) {
      const segment = text.slice(offset, end);
      const lineBytes =
        this._stderrBufBytes + Buffer.byteLength(segment, "utf8");
      this._emitStderrLine(
        lineBytes > MAX_STDERR_LINE_BYTES
          ? OVERSIZED_STDERR_LINE
          : (this._stderrBuf + segment).trimEnd(),
      );
      this._stderrBuf = "";
      this._stderrBufBytes = 0;
      offset = end + 1;
    }
    const tail = text.slice(offset);
    const tailBytes = this._stderrBufBytes + Buffer.byteLength(tail, "utf8");
    if (tailBytes > MAX_STDERR_LINE_BYTES) {
      this._stderrBuf = "";
      this._stderrBufBytes = 0;
      this._stderrDiscarding = true;
      this._emitStderrLine(OVERSIZED_STDERR_LINE);
    } else {
      this._stderrBuf += tail;
      this._stderrBufBytes = tailBytes;
    }
  }

  _emit(evt) {
    this._recordProtocol("output", evt);
    if (typeof this.opts.onTaskEvent === "function") {
      try {
        this._taskState = taskStateForEvent(evt, this._taskState);
        this.opts.onTaskEvent({
          taskId: this._taskId,
          state: this._taskState,
          event: JSON.parse(JSON.stringify(evt)),
        });
      } catch {
        /* task projections are observational and must not stop the protocol */
      }
    }
    if (typeof this.opts.onEvent === "function") {
      try {
        this.opts.onEvent(evt);
      } catch {
        /* listener errors must not kill the pump */
      }
    }
  }

  /** Opt-in raw protocol observer for actual host acceptance drivers. No file
   * is written by the session, and observer failure cannot authorize a send.
   */
  _recordProtocol(direction, event) {
    if (typeof this.opts.onProtocolRecord !== "function") return;
    const sequence = ++this._protocolSequence;
    try {
      this.opts.onProtocolRecord({
        schema: "chainlesschain.ide-protocol-record/v1",
        taskId: this._taskId,
        generation: this._protocolGeneration,
        sequence,
        at: new Date().toISOString(),
        direction,
        event: JSON.parse(JSON.stringify(event)),
      });
    } catch {
      // Missing records leave a sequence gap. The acceptance importer rejects
      // incomplete captures instead of treating observer success as delivery.
    }
  }

  /** Send one raw NDJSON event (user turn / plan control / …). */
  sendEvent(obj) {
    const stdin = this.child?.stdin;
    if (
      !this.running ||
      this._inputFailed ||
      !stdin ||
      stdin.destroyed ||
      stdin.writableEnded ||
      stdin.writable === false ||
      !obj ||
      typeof obj !== "object"
    )
      return false;
    let frame;
    try {
      frame = JSON.stringify(obj) + "\n";
    } catch {
      return false;
    }
    try {
      this._recordProtocol("input", obj);
      stdin.write(frame);
      return true;
    } catch {
      this._inputFailed = true;
      return false;
    }
  }

  /** Send one user turn. Returns false when the session is not running. */
  send(text) {
    if (typeof text !== "string" || !text.trim()) return false;
    return this.sendEvent({ type: "user", text });
  }

  /** End the conversation gracefully (close stdin → CLI tears down + exits). */
  end() {
    this._inputFailed = true;
    try {
      this.child?.stdin?.end();
    } catch {
      /* ignore */
    }
  }

  /**
   * Hard stop — kills the whole process tree. On Windows the child is a
   * cmd.exe wrapper (shell:true for the .cmd shim), so a plain kill() orphans
   * the real cc/node grandchild, which keeps burning tokens and holds the
   * better_sqlite3 lock; taskkill /T reaps it (same pattern as preview.js).
   * On POSIX cc is spawned directly and reaps its own children on SIGTERM.
   */
  stop() {
    this.stopAndWait().catch(() => {});
  }

  stopAndWait() {
    // A failed stop request can be retried while its owned child is live.
    // A wait deadline leaves the same stop request running until it confirms.
    if (this._stopFailed && this.child && !this._exited) {
      this._stopConfirmation = null;
      this._stopPromise = null;
    }
    if (!this._stopConfirmation) {
      this._stopFailed = false;
      const confirmation = requestAgentProcessStop(this.child, {
        spawn: this._deps.spawn,
        platform: this._deps.platform,
        confirmWindowsExit: true,
      });
      this._stopConfirmation = confirmation;
      confirmation.catch(() => {
        if (this._stopConfirmation === confirmation) this._stopFailed = true;
      });
    }
    if (!this._stopPromise) {
      const confirmation = this._stopConfirmation;
      this._stopPromise = waitForAgentProcessStop(
        confirmation,
        this.opts.stopTimeoutMs || 5000,
      ).catch((error) => {
        if (this._stopConfirmation === confirmation) this._stopPromise = null;
        throw error;
      });
    }
    return this._stopPromise;
  }
}

module.exports = { AgentChatSession };
