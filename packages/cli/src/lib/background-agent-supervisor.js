import {
  chmodSync,
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getHomeDir } from "./paths.js";
import { withFileLock } from "./with-file-lock.js";
import { deriveSessionState } from "./session-lifecycle.js";
import {
  getSessionPresence,
  SESSION_PRESENCE,
} from "../harness/jsonl-session-store.js";
import {
  finishAgentWorktree,
  validateAgentWorktree,
} from "./agent-worktree.js";
import { rejectPendingBackgroundInteractions } from "./background-interaction-journal.js";
import executionBroker from "./process-execution-broker/index.js";
import { isPathInside } from "./process-execution-broker/workspace-transaction.js";
import {
  agentPrintArgument,
  assertBackgroundArgvDurable,
  stripFirstTurnPromptArgv,
} from "./background-command-argv.js";
import { terminateOwnedProcessTree } from "./process-tree-termination.js";
import { sendAgentNotification } from "./agent-notify.js";
import { withSessionHostRecoveryLease } from "./session-host-lease.js";
import {
  buildNeedsInputNotification,
  claimNeedsInputNotification,
  settleNeedsInputNotification,
} from "./background-needs-input-incident.js";
import {
  assessBackgroundLaunchProfileCompatibility,
  buildArgvFromBackgroundLaunchProfile,
  captureBackgroundLaunchProfile,
  fingerprintBackgroundLaunchProfile,
  normalizeBackgroundLaunchProfile,
  refreshBackgroundLaunchProfileSources,
  stripBackgroundLaunchSecrets,
  verifyBackgroundLaunchProfileSources,
} from "./background-launch-profile.js";
import {
  BACKGROUND_AGENT_KEEPER_POWERSHELL_TIMEOUT_MS,
  BACKGROUND_AGENT_KEEPER_TASKKILL_TIMEOUT_MS,
  BACKGROUND_AGENT_KEEPER_WMIC_TIMEOUT_MS,
  backgroundAgentKeeperPipePath,
  cleanupBackgroundAgentKeeperPipeDirectory,
  prepareBackgroundAgentKeeperPipePath,
} from "./background-agent-keeper-protocol.js";
import { loadBackgroundAgentListIndex } from "./background-agent-list-index.js";

export const DEFAULT_HEARTBEAT_INTERVAL_MS = 5000;
export const DEFAULT_HEARTBEAT_STALE_MS = 120000;
export const DEFAULT_BACKGROUND_AGENT_PAGE_LIMIT = 50;
export const MAX_BACKGROUND_AGENT_PAGE_LIMIT = 200;

/**
 * Pid identity tolerance (Gap 1: OS pid reuse). A pid alone does not identify
 * a process — after the worker dies the OS can hand the same pid to an
 * unrelated process, making `kill(pid, 0)` lie: the session shows "running"
 * until the heartbeat goes stale and, far worse, `stopBackgroundAgent` would
 * `taskkill /T /F` an innocent process tree. The state file records
 * `startedAt` (launcher clock, written just before the spawn), so we compare
 * it against the pid's REAL creation time. Reuse is one-sided: a process
 * that took over the pid can only have been created AFTER the original
 * worker died — i.e. noticeably later than startedAt. Creation at/before
 * startedAt (± tolerance for clock skew and spawn latency) is our process.
 */
export const PID_IDENTITY_TOLERANCE_MS = 60000;

// Lock acquisition and OS process-creation timestamps are read through
// different Windows APIs. Keep a narrow allowance for their clock/precision
// boundary so a live lock owner is never reclaimed because its creation time
// appears a few milliseconds after the JavaScript acquisition timestamp.
// This is intentionally much smaller than the worker identity tolerance: a
// process created materially later must still prove PID reuse and unblock a
// lock left behind by a crashed high-churn worker.
const STATE_LOCK_OWNER_IDENTITY_TOLERANCE_MS = 1000;

export const PROCESS_START_TIME_CACHE_TTL_MS = 10_000;
export const PROCESS_START_TIME_CACHE_MAX_ENTRIES = 4_096;

// Linux exposes these fields directly through procfs. `/proc/<pid>/stat`
// reports starttime in USER_HZ units, which Linux defines as 100 ticks/second
// for this userspace ABI independently of the kernel scheduler frequency.
const LINUX_PROC_CLOCK_TICKS_PER_SECOND = 100;
let linuxBootTimeMsCache;

export function parseLinuxProcStat(text, bootTimeMs = null) {
  const value = String(text || "").trim();
  const open = value.indexOf("(");
  const close = value.lastIndexOf(")");
  if (open <= 0 || close <= open || value.charAt(close + 1) !== " ") {
    return null;
  }
  const pid = Number(value.slice(0, open).trim());
  const fields = value
    .slice(close + 2)
    .trim()
    .split(/\s+/u);
  const state = fields[0];
  const processGroupId = Number(fields[2]);
  const startTimeTicks = Number(fields[19]);
  if (
    !Number.isSafeInteger(pid) ||
    pid <= 0 ||
    !/^[A-Z]$/iu.test(state || "") ||
    !Number.isSafeInteger(processGroupId) ||
    processGroupId <= 0 ||
    !Number.isFinite(startTimeTicks) ||
    startTimeTicks < 0
  ) {
    return null;
  }
  const boot = Number(bootTimeMs);
  return {
    pid,
    state: state.toUpperCase(),
    processGroupId,
    startTimeTicks,
    startedAtMs:
      Number.isFinite(boot) && boot > 0
        ? boot + (startTimeTicks * 1000) / LINUX_PROC_CLOCK_TICKS_PER_SECOND
        : null,
  };
}

function linuxBootTimeMs() {
  if (linuxBootTimeMsCache !== undefined) return linuxBootTimeMsCache;
  try {
    const match = /^btime\s+(\d+)\s*$/mu.exec(
      readFileSync("/proc/stat", "utf8"),
    );
    const seconds = match ? Number(match[1]) : null;
    linuxBootTimeMsCache =
      Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
  } catch {
    linuxBootTimeMsCache = null;
  }
  return linuxBootTimeMsCache;
}

function readLinuxProcProcess(pid) {
  const target = Number(pid);
  if (!Number.isSafeInteger(target) || target <= 0) {
    return { status: "unknown", process: null };
  }
  try {
    const parsed = parseLinuxProcStat(
      readFileSync(`/proc/${target}/stat`, "utf8"),
      linuxBootTimeMs(),
    );
    return parsed
      ? { status: "present", process: parsed }
      : { status: "unknown", process: null };
  } catch (error) {
    return ["ENOENT", "ESRCH"].includes(error?.code)
      ? { status: "absent", process: null }
      : { status: "unknown", process: null };
  }
}

function readLinuxProcProcessGroupStates(pgid) {
  const target = Number(pgid);
  if (!Number.isSafeInteger(target) || target <= 0) return null;
  let entries;
  try {
    entries = readdirSync("/proc");
  } catch {
    return null;
  }
  const states = [];
  for (const entry of entries) {
    if (!/^\d+$/u.test(entry)) continue;
    const observed = readLinuxProcProcess(Number(entry));
    if (observed.status === "unknown") return null;
    if (
      observed.status === "present" &&
      observed.process.processGroupId === target
    ) {
      states.push(observed.process.state);
    }
  }
  return states;
}

/**
 * A bounded FIFO/TTL cache for process creation-time probes.
 *
 * Probe timestamps use a monotonic clock. Deleting and re-inserting an
 * existing pid refreshes its FIFO position without increasing the number of
 * retained keys. Expired entries are removed from the oldest edge, making
 * cleanup amortized O(1) because insertion timestamps are monotonic.
 */
export class ProcessStartTimeCache {
  constructor({
    ttlMs = PROCESS_START_TIME_CACHE_TTL_MS,
    maxEntries = PROCESS_START_TIME_CACHE_MAX_ENTRIES,
    now = () => performance.now(),
  } = {}) {
    if (!Number.isFinite(Number(ttlMs)) || Number(ttlMs) <= 0) {
      throw new TypeError("process start-time cache ttlMs must be positive");
    }
    if (!Number.isSafeInteger(Number(maxEntries)) || Number(maxEntries) <= 0) {
      throw new TypeError(
        "process start-time cache maxEntries must be a positive integer",
      );
    }
    if (typeof now !== "function") {
      throw new TypeError("process start-time cache now must be a function");
    }
    this.ttlMs = Number(ttlMs);
    this.maxEntries = Number(maxEntries);
    this._now = now;
    this._entries = new Map();
  }

  _at(value) {
    const at = value === undefined ? Number(this._now()) : Number(value);
    if (!Number.isFinite(at)) {
      throw new TypeError("process start-time cache time must be finite");
    }
    return at;
  }

  _evictExpired(at) {
    for (const [key, entry] of this._entries) {
      if (at - entry.at < this.ttlMs) break;
      this._entries.delete(key);
    }
  }

  read(key, atValue) {
    const at = this._at(atValue);
    this._evictExpired(at);
    const entry = this._entries.get(key);
    return entry ? { hit: true, value: entry.value } : { hit: false };
  }

  set(key, value, atValue) {
    const at = this._at(atValue);
    this._evictExpired(at);
    // Map preserves insertion order. Refresh the same pid at the newest edge
    // so capacity eviction cannot discard a just-probed identity.
    this._entries.delete(key);
    while (this._entries.size >= this.maxEntries) {
      const oldest = this._entries.keys().next().value;
      this._entries.delete(oldest);
    }
    this._entries.set(key, { at, value });
    return value;
  }

  get size() {
    return this._entries.size;
  }

  clear() {
    this._entries.clear();
  }
}

const _startTimeCache = new ProcessStartTimeCache();
const PROCESS_START_TIME_ABSENT = Symbol("process-start-time-absent");
const WINDOWS_PROCESS_ABSENT_MARKER = "__CC_PROCESS_ABSENT__";

function runSupervisorCommand(file, args, options, origin) {
  return _deps.spawnSync(file, args, {
    ...options,
    origin,
    policy: "allow",
    scope: "background-agent",
    shell: false,
  });
}

/** CIM_DATETIME (`20260711120000.500000+480`) → epoch ms, null when unparseable. */
export function parseCimDateToMs(raw) {
  const m =
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\.(\d{6})([+-])(\d{3})$/.exec(
      String(raw || "").trim(),
    );
  if (!m) return null;
  const localAsUtc = Date.UTC(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6]),
    Math.floor(Number(m[7]) / 1000),
  );
  const offsetMinutes = (m[8] === "-" ? -1 : 1) * Number(m[9]);
  return localAsUtc - offsetMinutes * 60000;
}

/**
 * Read a process's creation time (epoch ms) with ONE synchronous probe,
 * `{status:"absent"}` when the OS authoritatively reports no such process, or
 * null when it cannot be determined (missing tools, permissions, platform
 * quirks). Callers must treat null as "unknown" and FAIL OPEN to the legacy
 * kill(pid, 0) answer — a broken probe must never declare a live worker dead
 * (nor green-light killing a process we could not identify as ours; see the
 * per-call-site policy).
 */
function defaultReadProcessStartTimeMs(pid) {
  const target = Number(pid);
  if (!Number.isInteger(target) || target <= 0) return null;
  if (process.platform === "win32") {
    // wmic first (fast, ~100-300ms); PowerShell CIM as fallback (wmic is
    // removed from recent Windows 11 builds).
    try {
      const r = runSupervisorCommand(
        "wmic",
        [
          "process",
          "where",
          `ProcessId=${target}`,
          "get",
          "CreationDate",
          "/value",
        ],
        {
          windowsHide: true,
          encoding: "utf8",
          timeout: BACKGROUND_AGENT_KEEPER_WMIC_TIMEOUT_MS,
        },
        "background-agent:process-start-time",
      );
      if (!r.error && r.status === 0) {
        const stdout = String(r.stdout || "");
        const m = /CreationDate=([^\r\n]+)/.exec(stdout);
        const ms = m ? parseCimDateToMs(m[1]) : null;
        if (ms !== null) return ms;
        if (/No Instance\(s\) Available/u.test(stdout)) {
          return { status: "absent" };
        }
      }
    } catch {
      /* fall through to PowerShell */
    }
    try {
      const script =
        `$p = Get-CimInstance Win32_Process -Filter 'ProcessId=${target}' -ErrorAction SilentlyContinue; ` +
        `if (-not $p) { '${WINDOWS_PROCESS_ABSENT_MARKER}' } ` +
        "elseif ($p.CreationDate) { [DateTimeOffset]::new($p.CreationDate).ToUnixTimeMilliseconds() } " +
        "else { exit 2 }";
      const r = runSupervisorCommand(
        "powershell",
        ["-NoProfile", "-NonInteractive", "-Command", script],
        {
          windowsHide: true,
          encoding: "utf8",
          timeout: BACKGROUND_AGENT_KEEPER_POWERSHELL_TIMEOUT_MS,
        },
        "background-agent:process-start-time",
      );
      if (!r.error && r.status === 0) {
        const output = String(r.stdout || "").trim();
        if (output === WINDOWS_PROCESS_ABSENT_MARKER) {
          return { status: "absent" };
        }
        const n = Number(output);
        if (Number.isFinite(n) && n > 0) return n;
      }
    } catch {
      /* fail open below */
    }
    return null;
  }
  if (process.platform === "linux") {
    const observed = readLinuxProcProcess(target);
    if (observed.status === "absent") return { status: "absent" };
    if (Number.isFinite(observed.process?.startedAtMs)) {
      return observed.process.startedAtMs;
    }
  }
  // POSIX: `ps -o lstart=` gives an absolute start timestamp on Linux + macOS
  // (procps and BSD ps both support it; busybox ps does not → null → open).
  try {
    const r = runSupervisorCommand(
      "ps",
      ["-o", "lstart=", "-p", String(target)],
      {
        encoding: "utf8",
        timeout: 5000,
      },
      "background-agent:process-start-time",
    );
    if (!r.error && r.status === 0) {
      const t = Date.parse(String(r.stdout || "").trim());
      if (Number.isFinite(t) && t > 0) return t;
    }
  } catch {
    /* fail open below */
  }
  return null;
}

/**
 * Read the POSIX process state letter (`R`, `S`, `Z`, ...), or null when it
 * cannot be determined. A successfully signalled child can remain as a zombie
 * until its parent returns to the event loop; `kill(pid, 0)` still reports that
 * PID as present even though it can no longer execute any code.
 */
function defaultReadProcessState(pid) {
  const target = Number(pid);
  if (
    process.platform === "win32" ||
    !Number.isInteger(target) ||
    target <= 0
  ) {
    return null;
  }
  if (process.platform === "linux") {
    const observed = readLinuxProcProcess(target);
    if (observed.status !== "unknown") {
      return observed.process?.state || null;
    }
  }
  try {
    const result = runSupervisorCommand(
      "ps",
      ["-o", "stat=", "-p", String(target)],
      { encoding: "utf8", timeout: 5_000 },
      "background-agent:process-state",
    );
    if (result.error || result.status !== 0) return null;
    const state = String(result.stdout || "")
      .trim()
      .charAt(0)
      .toUpperCase();
    return /^[A-Z]$/.test(state) ? state : null;
  } catch {
    return null;
  }
}

/**
 * Read every state in the POSIX process group whose id is `pgid`.
 *
 * Both procps (Linux) and BSD ps (macOS) support repeated `-o` fields and an
 * empty header (`field=`).  Enumerating the table is more portable than the
 * incompatible Linux/BSD process-group selector flags.  `null` means the
 * snapshot could not be trusted; callers must keep treating the group as live.
 */
function defaultReadProcessGroupStates(pgid) {
  const target = Number(pgid);
  if (
    process.platform === "win32" ||
    !Number.isInteger(target) ||
    target <= 0
  ) {
    return null;
  }
  if (process.platform === "linux") {
    const states = readLinuxProcProcessGroupStates(target);
    if (Array.isArray(states)) return states;
  }
  try {
    const result = runSupervisorCommand(
      "ps",
      ["-A", "-o", "pgid=", "-o", "stat="],
      {
        encoding: "utf8",
        timeout: 5_000,
        maxBuffer: 16 * 1024 * 1024,
      },
      "background-agent:process-group-state",
    );
    if (result.error || result.status !== 0) return null;
    const states = [];
    for (const line of String(result.stdout || "").split(/\r?\n/)) {
      if (!line.trim()) continue;
      const match = /^\s*(\d+)\s+([A-Za-z])/.exec(line);
      // Unexpected output (including an unsuppressed header) makes the whole
      // snapshot untrusted instead of accidentally declaring a group dead.
      if (!match) return null;
      if (Number(match[1]) === target) states.push(match[2].toUpperCase());
    }
    return states;
  } catch {
    return null;
  }
}

/**
 * Kill a whole process tree (Gap 2 orphan reclaim). Windows: `taskkill /T`.
 * POSIX: negative-pid group signal (the worker spawns the agent child
 * detached → its own group), falling back to a direct kill.
 */
function defaultKillProcessTree(pid, signal = "SIGKILL") {
  const target = Number(pid);
  if (!Number.isInteger(target) || target <= 0) return false;
  // Never signal ourselves: no legitimate background-agent record can point at
  // the process performing the reclaim, so a matching pid is a corrupt/stale
  // record — killing it would take down the caller (a `cc` CLI process, or a
  // vitest worker when a test drives this path with a live-looking fixture).
  if (target === process.pid) return false;
  try {
    if (process.platform === "win32") {
      const r = runSupervisorCommand(
        "taskkill",
        ["/PID", String(target), "/T", "/F"],
        {
          windowsHide: true,
          encoding: "utf8",
          timeout: BACKGROUND_AGENT_KEEPER_TASKKILL_TIMEOUT_MS,
        },
        "background-agent:process-tree-kill",
      );
      return !r.error && r.status === 0;
    }
    try {
      _deps.kill(-target, signal);
      return true;
    } catch {
      _deps.kill(target, signal);
      return true;
    }
  } catch {
    return false;
  }
}

export const _deps = {
  spawn: executionBroker.spawn.bind(executionBroker),
  spawnSync: executionBroker.spawnSync.bind(executionBroker),
  // Single POSIX signal seam: every kill this module issues goes through here
  // so tests can stub it — a bare `process.kill` is NOT interceptable and a
  // fixture recording a live pid would eat a REAL signal (the shard-2/4
  // "worker-death" CI flake: a stop-flow test recorded pid=process.pid and
  // SIGTERMed its own vitest worker).
  kill: (pid, signal) => process.kill(pid, signal),
  getSessionPresence,
  readProcessStartTimeMs: defaultReadProcessStartTimeMs,
  readProcessState: defaultReadProcessState,
  readProcessGroupStates: defaultReadProcessGroupStates,
  processExitWaitDeadlineMs: 2_000,
  posixPermissionRetryNowMs: () => performance.now(),
  posixPermissionRetrySleep: sleepSyncMs,
  killProcessTree: defaultKillProcessTree,
  terminateOwnedProcessTree,
  withSessionHostRecoveryLease,
};

/**
 * Stop the active turn launched by an attached background session.
 * Windows must terminate the complete descendant tree; a bare ChildProcess
 * kill only reaches the top-level CLI process and can orphan tool children.
 */
export function stopBackgroundAgentChildTree(
  pid,
  {
    platform = process.platform,
    signal = "SIGTERM",
    expectedStartedAt,
    processGroup = true,
    strictIdentity = false,
    allowDirectFallback = true,
  } = {},
) {
  const target = Number(pid);
  if (!Number.isInteger(target) || target <= 0 || target === process.pid) {
    const error = new Error("background_agent_child_pid_invalid");
    error.code = "ERR_BACKGROUND_AGENT_CHILD_PID_INVALID";
    throw error;
  }
  if (strictIdentity === true) {
    signalExactBackgroundProcessTree(target, signal, {
      platform,
      expectedStartedAt,
      processGroup,
      allowDirectFallback,
    });
    return true;
  }
  if (platform === "win32") {
    const result = runSupervisorCommand(
      "taskkill",
      ["/PID", String(target), "/T", "/F"],
      {
        windowsHide: true,
        encoding: "utf8",
        timeout: BACKGROUND_AGENT_KEEPER_TASKKILL_TIMEOUT_MS,
      },
      "background-agent:session-stop-tree",
    );
    if (result?.error || result?.status !== 0) {
      const error = new Error(
        `background_agent_child_tree_stop_failed: ${
          result?.error?.message ||
          result?.stderr ||
          `taskkill exited ${result?.status}`
        }`,
      );
      error.code = "ERR_BACKGROUND_AGENT_CHILD_TREE_STOP_FAILED";
      throw error;
    }
    return true;
  }
  // Preserve the legacy caller contract while sharing the safe POSIX tree
  // primitive: permission/invalid-signal failures remain fatal, and only a
  // genuinely absent process group may use the historical direct fallback.
  signalBackgroundProcessTree(target, signal, {
    platform,
    processGroup,
    allowDirectFallback,
  });
  return true;
}

/** Cached probe (default impl only — injected probes run uncached for tests). */
function processStartTimeMs(pid, options = {}) {
  const normalize = (raw) => {
    if (raw?.status === "absent") return PROCESS_START_TIME_ABSENT;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  };
  if (_deps.readProcessStartTimeMs !== defaultReadProcessStartTimeMs) {
    return normalize(_deps.readProcessStartTimeMs(pid));
  }
  const key = Number(pid);
  const at = performance.now();
  if (options.fresh === true) {
    const value = normalize(defaultReadProcessStartTimeMs(key));
    _startTimeCache.set(key, value, at);
    return value;
  }
  const hit = _startTimeCache.read(key, at);
  if (hit.hit) return hit.value;
  const value = normalize(defaultReadProcessStartTimeMs(key));
  _startTimeCache.set(key, value, at);
  return value;
}

function nowMs(options = {}) {
  return typeof options.now === "number" ? options.now : Date.now();
}

function heartbeatStaleMs(options = {}) {
  const configured =
    options.heartbeatStaleMs ||
    process.env.CC_BACKGROUND_AGENT_HEARTBEAT_STALE_MS;
  const n = Number(configured);
  return Number.isFinite(n) && n > 0
    ? Math.floor(n)
    : DEFAULT_HEARTBEAT_STALE_MS;
}

export function backgroundAgentsDir() {
  const dir =
    process.env.CC_BACKGROUND_AGENTS_DIR ||
    join(getHomeDir(), "background-agents");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (process.platform !== "win32") {
    const stat = lstatSync(dir);
    const uid = typeof process.getuid === "function" ? process.getuid() : null;
    if (
      !stat.isDirectory() ||
      stat.isSymbolicLink() ||
      (uid !== null && stat.uid !== uid)
    ) {
      throw new Error(
        "background agent state directory is not owner-controlled",
      );
    }
    chmodSync(dir, 0o700);
  }
  return dir;
}

export function createBackgroundAgentId() {
  return `bg-${Date.now()}-${randomBytes(3).toString("hex")}`;
}

function safeId(id) {
  if (!/^bg-[a-zA-Z0-9-]+$/.test(String(id || ""))) {
    throw new Error(`Invalid background agent id: ${id}`);
  }
  return String(id);
}

export function statePath(id) {
  return join(backgroundAgentsDir(), `${safeId(id)}.json`);
}

export function logPath(id) {
  return join(backgroundAgentsDir(), `${safeId(id)}.log`);
}

const TERMINAL_STATUSES = new Set(["completed", "failed", "stopped", "lost"]);

const KEEPER_TERMINAL_STATUSES = new Set([
  "closed",
  "worker-disconnected",
  "cleanup-unconfirmed",
  "startup-timeout",
  "spawn-error",
  "exited",
]);

export function hasValidBackgroundAgentStopCleanupProof(state) {
  const requestedAt = Number(state?.stopRequestedAt);
  const confirmedAt = Number(state?.stopCleanupConfirmedAt);
  return Boolean(
    Number.isFinite(requestedAt) &&
    requestedAt > 0 &&
    Number.isFinite(confirmedAt) &&
    confirmedAt >= requestedAt,
  );
}

function hasBackgroundAgentStopFenceWithoutCleanupProof(state) {
  return Boolean(
    Number.isFinite(Number(state?.stopRequestedAt)) &&
    Number(state.stopRequestedAt) > 0 &&
    !hasValidBackgroundAgentStopCleanupProof(state),
  );
}

function isBackgroundAgentStopCleanupUnconfirmed(state) {
  return Boolean(
    state?.status === "stopped" &&
    hasBackgroundAgentStopFenceWithoutCleanupProof(state),
  );
}

function selectBackgroundAgentStopCleanupProof(current, requested) {
  if (hasValidBackgroundAgentStopCleanupProof(current)) {
    return current.stopCleanupConfirmedAt;
  }
  const requestedAt = Number(
    Number.isFinite(Number(current?.stopRequestedAt)) &&
      Number(current.stopRequestedAt) > 0
      ? current.stopRequestedAt
      : requested?.stopRequestedAt,
  );
  const requestedProof = Number(requested?.stopCleanupConfirmedAt);
  if (
    Number.isFinite(requestedAt) &&
    requestedAt > 0 &&
    Number.isFinite(requestedProof) &&
    requestedProof >= requestedAt
  ) {
    return requestedProof;
  }
  return current?.stopCleanupConfirmedAt;
}

function backgroundAgentStopCleanupConfirmationTimestamp(
  state,
  now = Date.now(),
) {
  const requestedAt = Number(state?.stopRequestedAt);
  return Number.isFinite(requestedAt) && requestedAt > 0
    ? Math.max(now, requestedAt)
    : now;
}

const TURN_PROCESS_PROJECTION_FIELDS = [
  "agentPid",
  "agentStartedAt",
  "agentRuntimePid",
  "agentRuntimeStartedAt",
  "turnBootstrapStatus",
  "turnBootstrapCommittedAt",
  "turnKeeperStatus",
  "turnKeeperPid",
  "turnKeeperArmedAt",
  "turnKeeperCleanupReason",
  "turnKeeperCleanupRequestedAt",
  "turnKeeperCleanupConfirmedAt",
  "turnKeeperCleanupError",
];

function keeperLifecycleStage(state) {
  if (KEEPER_TERMINAL_STATUSES.has(state?.keeperStatus)) return 4;
  if (state?.keeperStatus === "ready") return 3;
  if (state?.keeperStatus === "listening") return 2;
  if (state?.keeperStatus === "starting") return 1;
  return 0;
}

function keeperLifecycleClock(state) {
  return Math.max(
    0,
    Number(state?.keeperStartedAt || 0),
    Number(state?.keeperHeartbeatAt || 0),
    Number(state?.keeperReadyAt || 0),
    Number(state?.keeperEndedAt || 0),
  );
}

function turnProcessProjectionStage(state) {
  if (
    ["terminated", "not-spawned"].includes(state?.turnLaunchResolution?.outcome)
  ) {
    return 100;
  }
  if (
    state?.turnLaunchResolution?.outcome === "spawned" &&
    state?.agentPid == null &&
    state?.agentRuntimePid == null &&
    state?.turnBootstrapStatus == null &&
    state?.turnKeeperStatus == null &&
    ["idle", "needs_input"].includes(state?.phase)
  ) {
    return 90;
  }
  if (state?.turnKeeperStatus === "cleanup-unconfirmed") return 85;
  if (state?.turnKeeperStatus === "retired") return 80;
  if (state?.turnKeeperStatus === "cleanup-requested") return 70;
  if (state?.turnBootstrapStatus === "released") return 60;
  if (state?.turnKeeperStatus === "armed") return 50;
  if (
    state?.turnKeeperStatus === "arming" ||
    state?.turnBootstrapStatus === "awaiting-keeper"
  ) {
    return 40;
  }
  if (Number(state?.agentRuntimePid) > 0) return 30;
  if (
    state?.turnBootstrapStatus === "awaiting-ready" ||
    state?.turnKeeperStatus === "waiting-for-runtime"
  ) {
    return 20;
  }
  if (Number(state?.agentPid) > 0) return 10;
  return 0;
}

function turnProcessProjectionClock(state) {
  return Math.max(
    0,
    Number(state?.agentStartedAt || 0),
    Number(state?.agentRuntimeStartedAt || 0),
    Number(state?.turnBootstrapCommittedAt || 0),
    Number(state?.turnKeeperArmedAt || 0),
    Number(state?.turnKeeperCleanupRequestedAt || 0),
    Number(state?.turnKeeperCleanupConfirmedAt || 0),
  );
}

function turnProjectionIdentity(state) {
  const resolvedRecord = state?.turnLaunchResolution;
  if (
    turnProcessProjectionStage(state) > 0 &&
    Number.isInteger(Number(resolvedRecord?.attempt))
  ) {
    return {
      attempt: Number(resolvedRecord.attempt),
      token: resolvedRecord.token || null,
    };
  }
  const records = [state?.turnLaunchIntent, state?.turnLaunchResolution].filter(
    (record) => Number.isInteger(Number(record?.attempt)),
  );
  const record = records.sort(
    (left, right) => Number(right.attempt) - Number(left.attempt),
  )[0];
  const attempt = Number(record?.attempt ?? state?.turnLaunchAttempt);
  if (!Number.isInteger(attempt) || attempt <= 0) return null;
  return { attempt, token: record?.token || null };
}

function sameTurnProjectionIdentity(leftIdentity, rightIdentity) {
  return Boolean(
    leftIdentity &&
    rightIdentity &&
    leftIdentity.attempt === rightIdentity.attempt &&
    (!leftIdentity.token ||
      !rightIdentity.token ||
      leftIdentity.token === rightIdentity.token),
  );
}

function readBackgroundAgentStateResult(id) {
  const target = statePath(id);
  if (!existsSync(target)) return { state: null, missing: true, error: null };
  try {
    const state = JSON.parse(readFileSync(target, "utf8"));
    if (!state || typeof state !== "object" || state.id !== id) {
      throw new Error(`State record does not belong to ${id}`);
    }
    return { state, missing: false, error: null };
  } catch (cause) {
    if (cause?.code === "ENOENT") {
      return { state: null, missing: true, error: null };
    }
    const error = new Error(`Corrupt background agent state: ${id}`, { cause });
    error.code = "BACKGROUND_AGENT_STATE_CORRUPT";
    return { state: null, missing: false, error };
  }
}

function mergeBackgroundAgentState(current, requested) {
  let next = requested;
  // Field-aware merge against the freshest on-disk state. The state file has
  // multiple concurrent read-modify-write writers (launcher, worker heartbeat/
  // turn/finalize, rename/pin/stop from other processes) with last-writer-wins
  // semantics — a writer holding a stale snapshot used to clobber a terminal
  // status back to "running" (phantom session, real exit code lost) or roll a
  // fresh rename back to the old title. Two invariants restore convergence:
  //   1. a terminal status wins over a racing "running" snapshot — there is no
  //      legitimate same-id terminal→running transition (resume mints a NEW
  //      id, and the worker's own writeHeartbeat already refuses to resurrect);
  //   2. the newest rename/pin (by renamedAt/pinnedAt) wins regardless of
  //      which writer's snapshot carries it.
  // The read happens immediately before the atomic rename, shrinking the
  // clobber window from "any caller's RMW span" to microseconds; rename/pin
  // additionally verify-and-retry on top of this.
  if (current) {
    const explicitHeartbeatStop =
      current.status === "lost" &&
      current.lostReason === "heartbeat-stale" &&
      requested.status === "stopped" &&
      current.stopRequestedAt &&
      requested.stopRequestedAt === current.stopRequestedAt;
    if (TERMINAL_STATUSES.has(current.status) && !explicitHeartbeatStop) {
      const stopCleanupConfirmedAt = selectBackgroundAgentStopCleanupProof(
        current,
        requested,
      );
      next = {
        ...next,
        status: current.status,
        endedAt: current.endedAt ?? next.endedAt ?? null,
        ...(stopCleanupConfirmedAt !== undefined
          ? { stopCleanupConfirmedAt }
          : {}),
        exitCode: current.exitCode ?? next.exitCode ?? null,
        ...(current.signal !== undefined ? { signal: current.signal } : {}),
        ...(current.error !== undefined ? { error: current.error } : {}),
        ...(current.lostReason !== undefined
          ? { lostReason: current.lostReason }
          : {}),
        ...(current.stoppedByUser !== undefined
          ? { stoppedByUser: current.stoppedByUser }
          : {}),
        // terminal sessions have no live phase or transport endpoint
        phase: null,
        transport: null,
      };
    }
    if (Number(current.renamedAt || 0) > Number(next.renamedAt || 0)) {
      next = { ...next, title: current.title, renamedAt: current.renamedAt };
    }
    if (Number(current.pinnedAt || 0) > Number(next.pinnedAt || 0)) {
      next = { ...next, pinned: current.pinned, pinnedAt: current.pinnedAt };
    }
    // A background worktree is immutable session identity, just like the
    // conversation id. Heartbeat/finalize/rename writers may race with a stale
    // snapshot, but no same-id transition is allowed to move the run back to
    // the main checkout or drop the cleanup metadata.
    if (current.worktreePath) {
      next = {
        ...next,
        cwd: current.worktreePath,
        repoRoot: current.repoRoot,
        worktreePath: current.worktreePath,
        baseSha: current.baseSha,
        branch: current.branch,
      };
    }
    // The launch profile is immutable same-id identity. A heartbeat/finalize
    // writer holding an older snapshot must never drop it and silently turn a
    // profile-aware record back into legacy minimal-resume semantics.
    if (current.launchProfile) {
      next = {
        ...next,
        launchProfile: current.launchProfile,
        configFingerprint: current.configFingerprint,
      };
    }
    // Core same-id identity is immutable even for non-worktree sessions.
    // Stale launcher/phase/finalize writers may update lifecycle fields, but
    // never retarget a conversation, cwd or log record.
    next = {
      ...next,
      ...(current.sessionId ? { sessionId: current.sessionId } : {}),
      ...(current.sessionBootstrapExpected !== undefined
        ? { sessionBootstrapExpected: current.sessionBootstrapExpected }
        : {}),
      ...(current.cwd ? { cwd: current.cwd } : {}),
      ...(current.startedAt !== undefined
        ? { startedAt: current.startedAt }
        : {}),
      ...(current.logFile ? { logFile: current.logFile } : {}),
    };
    // The launch generation is immutable same-id identity. It lets the real
    // worker replace a platform wrapper pid without allowing a stale/different
    // worker to claim this record.
    if (current.workerGeneration) {
      next = { ...next, workerGeneration: current.workerGeneration };
    }
    if (current.keeperGeneration) {
      next = { ...next, keeperGeneration: current.keeperGeneration };
    }
    const claimedWorkerPid = Number(current.workerClaimedPid);
    if (
      current.workerClaimedPid != null &&
      Number.isInteger(claimedWorkerPid) &&
      claimedWorkerPid > 0
    ) {
      next = {
        ...next,
        workerClaimedPid: claimedWorkerPid,
        workerClaimedAt: current.workerClaimedAt,
      };
    }
    // Wrapper and keeper identities are write-once ownership evidence for this
    // generation. In particular, a title/pin writer holding the pre-claim
    // launch snapshot must not drop the independent process that owns cleanup.
    if (Number(current.workerWrapperPid) > 0) {
      next = { ...next, workerWrapperPid: Number(current.workerWrapperPid) };
    }
    if (Number(current.keeperPid) > 0) {
      next = {
        ...next,
        keeperPid: Number(current.keeperPid),
        keeperStartedAt: current.keeperStartedAt,
      };
    }
    if (Number(current.keeperWrapperPid) > 0) {
      next = {
        ...next,
        keeperWrapperPid: Number(current.keeperWrapperPid),
      };
    }
    const currentKeeperStage = keeperLifecycleStage(current);
    const requestedKeeperStage = keeperLifecycleStage(next);
    if (
      currentKeeperStage > requestedKeeperStage ||
      (currentKeeperStage === requestedKeeperStage &&
        keeperLifecycleClock(current) > keeperLifecycleClock(next))
    ) {
      next = {
        ...next,
        keeperStatus: current.keeperStatus,
        keeperHeartbeatAt: current.keeperHeartbeatAt,
        keeperReadyAt: current.keeperReadyAt,
        keeperEndedAt: current.keeperEndedAt,
        keeperExitCode: current.keeperExitCode,
        keeperSignal: current.keeperSignal,
        keeperError: current.keeperError,
      };
    }
    // A turn launch uses a durable prepare/resolve record. The prepare must
    // reach disk before native spawn so stop/remove can distinguish "no turn"
    // from "a child may exist but its pid commit failed". Only the owner that
    // knows the matching token/attempt may resolve it; stale snapshots cannot
    // drop an unresolved intent or resurrect an already-resolved one.
    const currentTurnAttempt = Math.max(
      0,
      Number.isInteger(Number(current.turnLaunchAttempt))
        ? Number(current.turnLaunchAttempt)
        : 0,
    );
    const requestedTurnAttempt = Number(next.turnLaunchAttempt);
    // Capture each writer's process projection identity before the durable
    // launch record below is reconciled. Otherwise replacing a stale
    // resolution with the current token can accidentally relabel old PIDs as
    // belonging to the newest turn.
    const currentProcessProjectionIdentity = turnProjectionIdentity(current);
    const requestedProcessProjectionIdentity = turnProjectionIdentity(next);
    const currentProcessProjectionStage = turnProcessProjectionStage(current);
    const requestedProcessProjectionStage = turnProcessProjectionStage(next);
    const currentProcessProjectionClock = turnProcessProjectionClock(current);
    const requestedProcessProjectionClock = turnProcessProjectionClock(next);
    const currentTurnIntent = current.turnLaunchIntent;
    const requestedTurnIntent = next.turnLaunchIntent;
    const requestedTurnResolution = next.turnLaunchResolution;
    const requestedCarriesCurrentTurnIntent = Boolean(
      currentTurnIntent &&
      requestedTurnIntent?.token === currentTurnIntent.token &&
      Number(requestedTurnIntent?.attempt) ===
        Number(currentTurnIntent.attempt),
    );
    const resolvesCurrentTurnIntent =
      currentTurnIntent &&
      requestedTurnIntent === null &&
      requestedTurnResolution?.token === currentTurnIntent.token &&
      Number(requestedTurnResolution?.attempt) ===
        Number(currentTurnIntent.attempt) &&
      ["spawned", "not-spawned", "terminated"].includes(
        requestedTurnResolution?.outcome,
      );
    const currentTurnResolution = current.turnLaunchResolution;
    const advancesSpawnedTurnResolution =
      !currentTurnIntent &&
      currentTurnResolution?.outcome === "spawned" &&
      requestedTurnResolution?.outcome === "terminated" &&
      requestedTurnResolution.token === currentTurnResolution.token &&
      Number(requestedTurnResolution.attempt) ===
        Number(currentTurnResolution.attempt);
    const startsNewTurnIntent =
      !currentTurnIntent &&
      requestedTurnIntent &&
      Number.isInteger(Number(requestedTurnIntent.attempt)) &&
      Number(requestedTurnIntent.attempt) > currentTurnAttempt &&
      Number(requestedTurnAttempt) === Number(requestedTurnIntent.attempt);
    if (currentTurnIntent && !resolvesCurrentTurnIntent) {
      next = {
        ...next,
        turnLaunchAttempt: currentTurnAttempt,
        turnLaunchIntent: currentTurnIntent,
        ...(current.turnLaunchResolution !== undefined
          ? { turnLaunchResolution: current.turnLaunchResolution }
          : {}),
        ...(!requestedCarriesCurrentTurnIntent && current.phase !== undefined
          ? { phase: current.phase }
          : {}),
      };
    } else if (
      !currentTurnIntent &&
      !startsNewTurnIntent &&
      !advancesSpawnedTurnResolution
    ) {
      next = {
        ...next,
        turnLaunchAttempt: currentTurnAttempt,
        turnLaunchIntent: null,
        ...(current.turnLaunchResolution !== undefined
          ? { turnLaunchResolution: current.turnLaunchResolution }
          : {}),
      };
    } else if (advancesSpawnedTurnResolution) {
      next = {
        ...next,
        turnLaunchAttempt: currentTurnAttempt,
        turnLaunchIntent: null,
      };
    }
    // The target cannot execute Agent main until these fields reach `released`,
    // and the keeper cannot relinquish ownership until cleanup is confirmed.
    // Keep that same-turn projection monotonic across stale generic writers.
    // `retired` -> idle is the only intentional projection clear; once idle,
    // an old active snapshot may not resurrect already-reaped process ids.
    const sameProcessProjection = sameTurnProjectionIdentity(
      currentProcessProjectionIdentity,
      requestedProcessProjectionIdentity,
    );
    const currentProjectionIsNewer = Boolean(
      currentProcessProjectionIdentity &&
      (!requestedProcessProjectionIdentity ||
        currentProcessProjectionIdentity.attempt >
          requestedProcessProjectionIdentity.attempt ||
        (currentProcessProjectionIdentity.attempt ===
          requestedProcessProjectionIdentity.attempt &&
          currentProcessProjectionIdentity.token &&
          requestedProcessProjectionIdentity.token &&
          currentProcessProjectionIdentity.token !==
            requestedProcessProjectionIdentity.token)),
    );
    if (sameProcessProjection || currentProjectionIsNewer) {
      const intentionalIdleClear =
        sameProcessProjection &&
        requestedProcessProjectionStage === 90 &&
        currentProcessProjectionStage === 80 &&
        current.turnKeeperStatus === "retired" &&
        Number(current.turnKeeperCleanupConfirmedAt) > 0;
      const preserveCurrentProjection =
        currentProjectionIsNewer ||
        (!intentionalIdleClear &&
          (currentProcessProjectionStage > requestedProcessProjectionStage ||
            (currentProcessProjectionStage ===
              requestedProcessProjectionStage &&
              currentProcessProjectionClock >
                requestedProcessProjectionClock)));
      if (preserveCurrentProjection) {
        next = {
          ...next,
          ...((currentProjectionIsNewer ||
            currentProcessProjectionStage === 90) &&
          next.status === "running"
            ? { phase: current.phase }
            : {}),
          ...Object.fromEntries(
            TURN_PROCESS_PROJECTION_FIELDS.map((field) => [
              field,
              current[field],
            ]),
          ),
        };
      }
    }
    const turnTerminationConfirmed =
      next.turnLaunchFinalizationUncertain === false &&
      next.turnLaunchTermination?.confirmed === true;
    const currentTurnTerminationConfirmed =
      current.turnLaunchFinalizationUncertain === false &&
      current.turnLaunchTermination?.confirmed === true;
    if (currentTurnTerminationConfirmed) {
      // Confirmation is absorbing for this terminal same-id run. A stopper or
      // heartbeat carrying an older snapshot must never restore uncertainty
      // after the owned process tree has been proven gone.
      next = {
        ...next,
        turnLaunchFinalizationUncertain: false,
        turnLaunchIntent: null,
        turnLaunchToken: null,
        turnLaunchError: null,
        turnLaunchTermination: current.turnLaunchTermination,
        ...(current.turnLaunchResolution !== undefined
          ? { turnLaunchResolution: current.turnLaunchResolution }
          : {}),
      };
    } else if (
      current.turnLaunchFinalizationUncertain === true &&
      !turnTerminationConfirmed
    ) {
      next = {
        ...next,
        agentPid: current.agentPid,
        agentStartedAt: current.agentStartedAt,
        turnLaunchFinalizationUncertain: true,
        turnLaunchError: current.turnLaunchError,
        ...(current.turnLaunchToken
          ? { turnLaunchToken: current.turnLaunchToken }
          : {}),
      };
    }
    if (current.stopRequestedAt) {
      next = {
        ...next,
        stopRequestedAt: current.stopRequestedAt,
        ...(current.stopRequestedBy !== undefined
          ? { stopRequestedBy: current.stopRequestedBy }
          : {}),
      };
      if (next.status === "completed" || next.status === "failed") {
        next = {
          ...next,
          status: "stopped",
          stoppedByUser: true,
          endedAt: next.endedAt || Date.now(),
          phase: null,
          transport: null,
        };
      }
      if (
        current.status === "running" &&
        next.status === "stopped" &&
        !hasValidBackgroundAgentStopCleanupProof(next)
      ) {
        // A worker or read-side reconciliation can publish a terminal outcome
        // after an explicit stop fence wins but before the stopper has observed
        // every exact-owned process retire. Keep that record durably fenced
        // and retryable; only stopBackgroundAgent may publish `stopped`
        // together with cleanup proof.
        next = {
          ...next,
          status: "running",
          stoppedByUser: false,
          phase: "stop_waiting_for_exit",
          transport: null,
          stopPending: true,
          stopPendingReason: "process-exit",
        };
      }
    }
  }
  return next;
}

function persistBackgroundAgentState(target, next, options = {}) {
  // Multiple async state writers can run in one process; a pid-only temporary
  // name lets them overwrite each other's staging file. A unique suffix keeps
  // each atomic replacement independent. Windows scanners/readers can also
  // hold the destination for a few milliseconds, so retry only that bounded
  // transient class rather than surfacing a spurious EPERM background failure.
  const tmp = `${target}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2), { mode: 0o600 });
  try {
    if (
      typeof options.publishReleaseAfterPathRemoved === "function" &&
      options.publishReleaseAfterPathRemoved(tmp) !== true
    ) {
      const error = new Error(
        `Could not publish state-lock release handoff: ${target}`,
      );
      error.code = "STATE_LOCK_RELEASE_HANDOFF_FAILED";
      throw error;
    }
  } catch (error) {
    rmSync(tmp, { force: true });
    throw error;
  }
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(tmp, target);
      break;
    } catch (error) {
      if (
        process.platform !== "win32" ||
        !new Set(["EPERM", "EACCES", "EBUSY"]).has(error?.code) ||
        attempt >= 5
      ) {
        rmSync(tmp, { force: true });
        throw error;
      }
      sleepSyncMs(5 * (attempt + 1));
    }
  }
  return next;
}

function isBackgroundAgentStateLockOwnerAlive(owner) {
  const target = Number(owner?.pid);
  if (!isProcessExecutionAlive(target)) return false;
  const acquiredAt = Number(owner?.startedAt);
  if (!Number.isFinite(acquiredAt) || acquiredAt <= 0) return true;
  // A live process born within the identity tolerance cannot prove PID
  // reuse. During a fresh Windows keeper heartbeat, launching WMIC/CIM
  // here can outlast the entire lock wait even after the keeper releases.
  if (process.platform === "win32") {
    const age = Date.now() - acquiredAt;
    if (age >= 0 && age <= STATE_LOCK_OWNER_IDENTITY_TOLERANCE_MS) return true;
  }
  const actualStartedAt = processStartTimeMs(target, { fresh: true });
  if (actualStartedAt === PROCESS_START_TIME_ABSENT) return false;
  if (!Number.isFinite(actualStartedAt)) return true;
  // owner.startedAt is written only after this process acquired the lock. A
  // live process created later therefore proves PID reuse; retaining that
  // stale lock would permanently fence the state after high-churn workers.
  return actualStartedAt <= acquiredAt + STATE_LOCK_OWNER_IDENTITY_TOLERANCE_MS;
}

/**
 * Strict cross-process read/mutate/write transaction for one supervisor state.
 * Returning null from `updater` leaves the record untouched. Missing and
 * corrupt records fail closed unless an explicit creator opts into missing.
 */
export function mutateBackgroundAgentState(id, updater, options = {}) {
  const safe = safeId(id);
  const target = statePath(safe);
  return withFileLock(
    target,
    ({ publishReleaseAfterPathRemoved }) => {
      const read = readBackgroundAgentStateResult(safe);
      if (read.error) throw read.error;
      if (read.missing && options.createIfMissing !== true) {
        return { applied: false, state: null, previous: null };
      }
      const requested = updater(read.state);
      if (!requested) {
        return { applied: false, state: read.state, previous: read.state };
      }
      const next = mergeBackgroundAgentState(read.state, {
        ...requested,
        id: safe,
      });
      persistBackgroundAgentState(target, next, {
        publishReleaseAfterPathRemoved,
      });
      return { applied: true, state: next, previous: read.state };
    },
    {
      failIfUnavailable: true,
      // Startup has three independent writers (launcher, worker and keeper),
      // while stop/turn settlement adds another contender. Hosted Windows can
      // otherwise starve a first heartbeat for the old five-second budget when
      // the full strict matrix is saturating the runner. Keep the lock strict
      // and bounded, but give default callers one full ten-second contention
      // window; keeper cleanup keeps its explicit protocol-bound five seconds.
      timeoutMs: options.timeoutMs ?? 10_000,
      // Release before yielding so an already-waiting process gets a scheduling
      // opportunity instead of letting a heartbeat loop immediately reacquire.
      yieldAfterReleaseMs: 2,
      // A stopped POSIX worker can remain as a zombie long enough for
      // kill(pid, 0) to report it as alive.  Such a process cannot still own
      // the critical section, so use the supervisor's execution-state probe
      // (which treats only Z/X as dead and keeps unknown states fail-closed).
      _isProcessAlive: isProcessExecutionAlive,
      // A live numeric pid can belong to a later process after the lock owner
      // was killed. Use the lock acquisition timestamp as a one-sided identity
      // fence so only an owner which existed before acquisition still blocks.
      // Periodic telemetry may request a strict try-lock. In that mode an
      // incumbent is deliberately retained without a Windows PID/start-time
      // probe: a heartbeat must never synchronously stall a control channel
      // merely to determine whether it could reclaim a lock.
      _isOwnerAlive:
        options.probeLockOwner === false
          ? () => true
          : isBackgroundAgentStateLockOwnerAlive,
    },
  );
}

export async function mutateBackgroundAgentStateWithLockRetry(
  id,
  updater,
  options = {},
) {
  const now = options.now || Date.now;
  const sleep =
    options.sleep ||
    ((milliseconds) =>
      new Promise((resolvePromise) =>
        setTimeout(resolvePromise, milliseconds),
      ));
  const mutate = options.mutate || mutateBackgroundAgentState;
  const numericOption = (value, fallback, minimum) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(minimum, number) : fallback;
  };
  const timeoutMs = numericOption(options.timeoutMs ?? 30_000, 30_000, 0);
  const lockTimeoutMs = numericOption(
    options.lockTimeoutMs ?? 10_000,
    10_000,
    0,
  );
  const initialRetryMs = numericOption(options.initialRetryMs ?? 100, 100, 1);
  const maxRetryMs = Math.max(
    initialRetryMs,
    numericOption(options.maxRetryMs ?? 1_000, 1_000, 1),
  );
  const deadline = now() + timeoutMs;
  let attempts = 0;

  for (;;) {
    attempts += 1;
    try {
      return mutate(id, updater, {
        timeoutMs: Math.min(lockTimeoutMs, Math.max(0, deadline - now())),
      });
    } catch (error) {
      if (error?.code !== "STATE_LOCK_UNAVAILABLE") throw error;
      const remainingMs = deadline - now();
      if (remainingMs <= 0) {
        error.attempts = attempts;
        throw error;
      }
      const retryMs = Math.min(
        maxRetryMs,
        initialRetryMs * 2 ** Math.min(attempts - 1, 4),
        remainingMs,
      );
      await sleep(retryMs);
    }
  }
}

export function writeBackgroundAgentState(state, options = {}) {
  return mutateBackgroundAgentState(state.id, () => state, {
    createIfMissing: options.createIfMissing === true,
  }).state;
}

/**
 * Claim and deliver the durable notification for one pending human question.
 *
 * The delivery claim is persisted before any notifier runs. A thrown notifier
 * is therefore recorded as outcome_unknown and is never replayed implicitly;
 * an operator must use force after accepting the possible duplicate. Known
 * failures and an unconfigured notifier remain explicitly retryable.
 */
export async function deliverBackgroundNeedsInputNotification(
  id,
  options = {},
) {
  const now = typeof options.now === "function" ? options.now : Date.now;
  let claim = null;
  const claimed = mutateBackgroundAgentState(id, (current) => {
    claim = claimNeedsInputNotification(current?.needsInputIncident, {
      retry: options.retry === true,
      force: options.force === true,
      now: now(),
    });
    if (!claim.applied) return null;
    return { ...current, needsInputIncident: claim.incident };
  });
  if (!claim?.applied) {
    return {
      applied: false,
      reason: claim?.reason || "incident_not_pending",
      incident: claimed.state?.needsInputIncident || null,
    };
  }

  const notify = options.notify || sendAgentNotification;
  let result = null;
  let deliveryError = null;
  try {
    result = await notify(buildNeedsInputNotification(claim.incident));
  } catch (error) {
    deliveryError = error;
  }

  let settlement = null;
  const settled = mutateBackgroundAgentState(id, (current) => {
    if (current?.needsInputIncident?.incidentId !== claim.incident.incidentId) {
      settlement = {
        applied: false,
        reason: "incident_changed",
        incident: current?.needsInputIncident || null,
      };
      return null;
    }
    settlement = settleNeedsInputNotification(current.needsInputIncident, {
      attempt: claim.attempt,
      result,
      error: deliveryError,
      now: now(),
    });
    if (!settlement.applied) return null;
    return { ...current, needsInputIncident: settlement.incident };
  });

  return {
    applied: true,
    attempt: claim.attempt,
    settlementApplied: settlement?.applied === true,
    reason: settlement?.reason || null,
    incident:
      settled.state?.needsInputIncident ||
      settlement?.incident ||
      claim.incident,
  };
}

/**
 * Atomically claim/refresh a worker heartbeat. The returned `applied` bit is
 * the only authority to start or continue a turn: a terminal, deleted,
 * corrupt, differently-generated or already-owned record is never revived.
 */
export function claimBackgroundAgentHeartbeat(
  id,
  heartbeat = {},
  options = {},
) {
  const workerPid = Number(heartbeat.workerPid ?? heartbeat.pid);
  const workerGeneration = heartbeat.workerGeneration;
  if (!Number.isInteger(workerPid) || workerPid <= 0) {
    throw new Error(`Invalid background worker pid: ${heartbeat.workerPid}`);
  }
  return mutateBackgroundAgentState(
    id,
    (current) => {
      if (!current || current.status !== "running") return null;
      if (current.stopRequestedAt) return null;
      if (
        current.workerGeneration &&
        current.workerGeneration !== workerGeneration
      ) {
        return null;
      }
      const claimedWorkerPid = Number(current.workerClaimedPid);
      if (
        current.workerClaimedPid != null &&
        Number.isInteger(claimedWorkerPid) &&
        claimedWorkerPid > 0 &&
        claimedWorkerPid !== workerPid
      ) {
        return null;
      }
      const currentWorkerPid = Number(current.workerPid ?? current.pid);
      if (
        !current.workerGeneration &&
        Number.isInteger(currentWorkerPid) &&
        currentWorkerPid > 0 &&
        currentWorkerPid !== workerPid &&
        current.launchFinalizationUncertain !== true
      ) {
        return null;
      }
      return {
        ...current,
        ...heartbeat,
        id,
        pid: workerPid,
        workerPid,
        workerClaimedPid:
          current.workerClaimedPid != null &&
          Number.isInteger(claimedWorkerPid) &&
          claimedWorkerPid > 0
            ? claimedWorkerPid
            : workerPid,
        workerClaimedAt: current.workerClaimedAt || Date.now(),
        status: "running",
        heartbeatAt: heartbeat.heartbeatAt ?? Date.now(),
      };
    },
    options,
  );
}

function deleteBackgroundAgentState(id, predicate = () => true) {
  const safe = safeId(id);
  const target = statePath(safe);
  return withFileLock(
    target,
    () => {
      const read = readBackgroundAgentStateResult(safe);
      if (read.error) throw read.error;
      if (!read.state) return null;
      if (!predicate(read.state)) {
        const error = new Error(
          `Background agent state changed before removal: ${safe}`,
        );
        error.code = "BACKGROUND_AGENT_REMOVE_CONFLICT";
        throw error;
      }
      rmSync(target, { force: true });
      return read.state;
    },
    { failIfUnavailable: true, timeoutMs: 5_000 },
  );
}

export function readBackgroundAgentState(id) {
  const result = readBackgroundAgentStateResult(safeId(id));
  return result.error ? null : result.state;
}

export function isProcessAlive(pid) {
  if (!Number.isInteger(Number(pid)) || Number(pid) <= 0) return false;
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch (error) {
    if (error?.code === "EPERM") return true;
    return false;
  }
}

function isProcessExecutionAlive(pid) {
  if (!isProcessAlive(pid)) return false;
  const state = _deps.readProcessState(pid);
  // Z = zombie, X = dead. Both retain a PID table entry temporarily but have
  // no executable process body. Unknown probe results fail closed as alive.
  return state !== "Z" && state !== "X";
}

function inspectProcessGroupExecution(pgid) {
  const states = _deps.readProcessGroupStates(pgid);
  if (!Array.isArray(states)) return { status: "unknown" };
  return {
    status: states.some((state) => state !== "Z" && state !== "X")
      ? "alive"
      : "dead",
    states,
  };
}

function isSignalledTargetExecutionAlive(target) {
  if (isProcessExecutionAlive(target.pid)) return true;
  if (process.platform === "win32" || target.signalledAsGroup !== true) {
    return false;
  }
  // The detached group leader can be reaped (or remain a zombie) while a tool
  // grandchild in the same group still executes. Unknown snapshots fail
  // closed as alive so interaction recovery never races an orphaned tool.
  return inspectProcessGroupExecution(target.pid).status !== "dead";
}

/**
 * Is the live process at `pid` the SAME process the state file recorded at
 * `expectedStartedAtMs` — or a pid-reusing stranger? (Gap 1.)
 *
 * - dead pid → false (not the same process; it is no process at all)
 * - no anchor (legacy state without startedAt) → true (legacy semantics)
 * - probe failed → true (FAIL OPEN: never declare a live worker dead — and
 *   never kill — on the strength of a broken probe; callers fall back to the
 *   plain kill(pid,0) behavior this system always had)
 * - creation time > startedAt + tolerance → false (a reuser can only be
 *   born after the original died)
 */
export function isSameProcess(pid, expectedStartedAtMs, options = {}) {
  if (!isProcessExecutionAlive(pid)) return false;
  const expected = Number(expectedStartedAtMs);
  if (!Number.isFinite(expected) || expected <= 0) return true;
  const actual = processStartTimeMs(pid);
  if (actual === PROCESS_START_TIME_ABSENT) return false;
  if (actual === null) return true;
  const tolerance = Number.isFinite(Number(options.toleranceMs))
    ? Number(options.toleranceMs)
    : PID_IDENTITY_TOLERANCE_MS;
  return actual <= expected + tolerance;
}

/**
 * Destructive process identity is deliberately stricter than read-only
 * reconciliation. A signal is authorized only when the persisted positive
 * creation-time anchor can be compared with a successful, fresh OS probe and
 * both timestamps describe the same launch window. Missing evidence never
 * falls back to pid-only liveness.
 */
function inspectDestructiveProcessIdentity(
  pid,
  expectedStartedAtMs,
  options = {},
) {
  const target = Number(pid);
  if (!Number.isInteger(target) || target <= 0) {
    return { status: "absent", pid: target };
  }
  // A corrupt record must never authorize the daemon-stop process to signal
  // itself. This guard covers every recorded role (including agentPid), not
  // only the primary worker pid checked by the public stop flow.
  if (target === process.pid) {
    return { status: "self", reason: "current-process", pid: target };
  }
  const leaderAlive = isProcessAlive(target);
  const leaderState = leaderAlive ? _deps.readProcessState(target) : null;
  const leaderCanExecute =
    leaderAlive && leaderState !== "Z" && leaderState !== "X";
  if (!leaderCanExecute) {
    if (process.platform === "win32" || options.processGroup === false) {
      return { status: "dead", reason: "not-executing", pid: target };
    }
    const group = inspectProcessGroupExecution(target);
    if (group.status === "dead") {
      return {
        status: "dead",
        reason: "process-group-not-executing",
        pid: target,
      };
    }
    if (group.status === "unknown") {
      return {
        status: "unverifiable",
        reason: "process-group-state-probe-failed",
        pid: target,
      };
    }
    if (!leaderAlive) {
      // A live group whose leader has already disappeared has no remaining
      // creation-time identity that can authorize signalling. Keep the stop
      // fenced rather than risking an unrelated, reused process group.
      return {
        status: "unverifiable",
        reason: "process-group-owner-not-verifiable",
        pid: target,
      };
    }
  }
  const expected = Number(expectedStartedAtMs);
  if (!Number.isFinite(expected) || expected <= 0) {
    return {
      status: "unverifiable",
      reason: "started-at-missing",
      pid: target,
    };
  }
  const actual = processStartTimeMs(target, { fresh: true });
  if (actual === PROCESS_START_TIME_ABSENT) {
    return {
      status: "dead",
      reason: "process-not-observed",
      pid: target,
    };
  }
  if (actual === null) {
    return {
      status: "unverifiable",
      reason: "creation-time-probe-failed",
      pid: target,
      expectedStartedAt: expected,
    };
  }
  const tolerance = Number.isFinite(Number(options.toleranceMs))
    ? Number(options.toleranceMs)
    : PID_IDENTITY_TOLERANCE_MS;
  if (Math.abs(actual - expected) > tolerance) {
    if (process.platform !== "win32" && options.processGroup !== false) {
      const group = inspectProcessGroupExecution(target);
      // The leader PID can be reused while descendants from its detached
      // process group still execute under the old PGID. We can prove the new
      // PID is not ours, but cannot prove that the group is empty unless this
      // snapshot succeeds. Never recover/delete through that ambiguity.
      if (group.status !== "dead") {
        return {
          status: "unverifiable",
          reason:
            group.status === "alive"
              ? "process-group-survived-pid-reuse"
              : "process-group-state-probe-failed",
          pid: target,
          expectedStartedAt: expected,
          actualStartedAt: actual,
        };
      }
    }
    return {
      status: "reused",
      pid: target,
      expectedStartedAt: expected,
      actualStartedAt: actual,
    };
  }
  return {
    status: "match",
    pid: target,
    expectedStartedAt: expected,
    actualStartedAt: actual,
  };
}

/**
 * Reap a lost worker's recorded agent child (Gap 2). The worker persists
 * `agentPid` + `agentStartedAt` per turn; when the WORKER dies (crash /
 * pid-reuse detection) nothing used to kill that grandchild — it kept
 * running unsupervised. Kill it, tree-wide, IF we can prove identity:
 *
 * - `agentStartedAt` anchor is REQUIRED — unlike the read-only liveness
 *   probe, this path kills, so a legacy state without the anchor fails
 *   CLOSED (no kill) rather than risking a pid-reused stranger;
 * - with the anchor present, the fresh creation-time probe must also succeed
 *   and match; missing or unverifiable identity evidence fails closed.
 *
 * @returns {boolean} true when a kill was actually issued
 */
export function reclaimOrphanAgentProcess(state) {
  const targets = [
    {
      pid: Number(state?.agentRuntimePid),
      startedAt: Number(state?.agentRuntimeStartedAt),
    },
    {
      pid: Number(state?.agentPid),
      startedAt: Number(state?.agentStartedAt),
    },
  ].filter(
    (target, index, values) =>
      Number.isInteger(target.pid) &&
      target.pid > 0 &&
      target.pid !== Number(state?.pid) &&
      values.findIndex((candidate) => candidate.pid === target.pid) === index,
  );
  let killed = false;
  for (const target of targets) {
    // Destructive recovery never falls back to a naked PID. Every target must
    // retain a positive creation-time anchor and pass the fresh OS probe.
    if (!Number.isFinite(target.startedAt) || target.startedAt <= 0) continue;
    if (
      inspectDestructiveProcessIdentity(target.pid, target.startedAt).status !==
      "match"
    ) {
      continue;
    }
    killed = _deps.killProcessTree(target.pid, "SIGKILL") === true || killed;
  }
  return killed;
}

export function normalizeBackgroundAgentTitle(title) {
  const value = String(title || "").trim();
  if (!value) throw new Error("Background agent title cannot be empty");
  return value.slice(0, 160);
}

/**
 * The canonical unified lifecycle state (session-lifecycle.js) for a session —
 * folds the supervisor `status` + worker `phase` + `pendingApprovals` into one
 * of the 10 canonical states so every consumer (dashboard, `cc daemon list
 * --json`, an IDE bridge) reasons about a single vocabulary. Pure; call it at a
 * DISPLAY boundary only. It is deliberately NOT baked into
 * effectiveBackgroundAgentState because that function's output is spread back
 * into writeBackgroundAgentState by the rename/pin/stop read-modify-write
 * paths — a derived field there would leak into the on-disk schema.
 */
export function sessionLifecycleState(state) {
  return deriveSessionState(state);
}

/** A display copy of `state` with the derived `lifecycleState` attached. */
function withLifecycleState(state) {
  if (!state) return state;
  return { ...state, lifecycleState: deriveSessionState(state) };
}

function deriveEffectiveBackgroundAgentState(state, options = {}) {
  if (!state) return null;
  if (state.status !== "running") return state;
  const t = nowMs(options);
  const staleAfterMs = heartbeatStaleMs(options);
  const heartbeatAt = Number(state.heartbeatAt);
  const launchBootstrapPending =
    state.launchFinalizationUncertain === true &&
    Number.isFinite(heartbeatAt) &&
    t - heartbeatAt <= staleAfterMs;
  let next = state;
  if (Number.isFinite(heartbeatAt) && t - heartbeatAt > staleAfterMs) {
    next = {
      ...state,
      status: "lost",
      endedAt: state.endedAt || t,
      lostReason: "heartbeat-stale",
    };
  } else if (launchBootstrapPending) {
    // The initial state is intentionally visible before spawn. Until the
    // launcher or worker publishes a concrete pid, a concurrent list/view
    // must not convert that bounded bootstrap window into a terminal `lost`
    // record which the worker can no longer claim. The ordinary heartbeat
    // stale deadline still closes the window above.
  } else if (!isProcessAlive(state.pid)) {
    next = {
      ...state,
      status: "lost",
      endedAt: state.endedAt || t,
      lostReason: "process-exited",
    };
  } else if (!isSameProcess(state.pid, state.startedAt)) {
    // Gap 1: the pid is alive but belongs to a process created well after
    // this session started — the OS reused the worker's pid.
    next = {
      ...state,
      status: "lost",
      endedAt: state.endedAt || t,
      lostReason: "pid-reused",
    };
  }
  return next;
}

function backgroundInteractionFallback(state) {
  const pending = state?.pendingQuestion;
  if (!pending) return null;
  const requestId = pending?.requestId || pending?.intId;
  return {
    requestId: requestId || null,
    binding: pending?.binding,
    payload: {
      kind: "question",
      question: pending?.question || pending?.prompt || "",
      options: pending?.options || null,
      multiSelect: pending?.multiSelect === true,
      timeoutMs: pending?.timeoutMs,
    },
    createdAt: pending?.askedAt,
  };
}

function interactionRecoverySettledForState(state) {
  const recovery = state?.interactionRecovery;
  return Boolean(
    recovery &&
    ["clean", "rejected"].includes(recovery.status) &&
    Number(recovery.turn) === Number(state.turnCount || 0) &&
    String(recovery.workerGeneration || "") ===
      String(state.workerGeneration || ""),
  );
}

function persistTerminalInteractionRecovery(state, patch) {
  const expectedRecovery = state.interactionRecovery || null;
  const expectedPendingRequestId =
    state.pendingQuestion?.requestId || state.pendingQuestion?.intId || null;
  const mutation = mutateBackgroundAgentState(state.id, (current) => {
    if (
      !current ||
      current.status !== state.status ||
      current.lostReason !== state.lostReason ||
      current.endedAt !== state.endedAt ||
      current.workerGeneration !== state.workerGeneration ||
      current.turnCount !== state.turnCount ||
      current.agentPid !== state.agentPid ||
      current.agentStartedAt !== state.agentStartedAt ||
      (current.pendingQuestion?.requestId ||
        current.pendingQuestion?.intId ||
        null) !== expectedPendingRequestId ||
      (current.interactionRecovery?.status || null) !==
        (expectedRecovery?.status || null) ||
      (current.interactionRecovery?.turn ?? null) !==
        (expectedRecovery?.turn ?? null) ||
      (current.interactionRecovery?.workerGeneration || null) !==
        (expectedRecovery?.workerGeneration || null) ||
      (current.interactionRecovery?.recoveredAt ?? null) !==
        (expectedRecovery?.recoveredAt ?? null)
    ) {
      return null;
    }
    return { ...current, ...patch };
  });
  // Never report an uncommitted recovery patch after the CAS loses a race.
  // Callers (notably remove/worktree cleanup) must observe the fresh durable
  // state and retry, rather than acting on a fabricated terminal projection.
  return mutation.state || state;
}

function recoverTerminalBackgroundInteractions(
  state,
  options = {},
  {
    code = "INTERACTION_WORKER_LOST",
    message = "The background worker was lost before the interaction settled",
  } = {},
) {
  if (!state?.sessionId) return state;
  const t = nowMs(options);
  if (recordedBackgroundProcessesAlive(state)) {
    return persistTerminalInteractionRecovery(state, {
      interactionRecovery: {
        status: "failed",
        code: "INTERACTION_RECOVERY_CHILD_STILL_RUNNING",
        message:
          "The agent child is still alive; interaction recovery will retry after it exits",
        recoveredAt: t,
        turn: Number(state.turnCount || 0),
        workerGeneration: state.workerGeneration || null,
      },
    });
  }

  const fallbackRequest = backgroundInteractionFallback(state);
  try {
    const recovery = _deps.withSessionHostRecoveryLease(state.sessionId, () =>
      rejectPendingBackgroundInteractions(state.sessionId, state.id, {
        fallbackRequest,
        code,
        message,
      }),
    );
    return persistTerminalInteractionRecovery(state, {
      phase: null,
      pendingQuestion: null,
      interactionRecovery: {
        status: recovery.changed ? "rejected" : "clean",
        requestIds: recovery.rejected.map((record) => record.requestId),
        recoveredAt: t,
        turn: Number(state.turnCount || 0),
        workerGeneration: state.workerGeneration || null,
      },
    });
  } catch (error) {
    return persistTerminalInteractionRecovery(state, {
      interactionRecovery: {
        status: "failed",
        code: error?.code || "INTERACTION_RECOVERY_FAILED",
        message: error?.message || String(error),
        recoveredAt: t,
        turn: Number(state.turnCount || 0),
        workerGeneration: state.workerGeneration || null,
      },
    });
  }
}

export function effectiveBackgroundAgentState(state, options = {}) {
  if (!state) return null;
  if (state.status !== "running") {
    if (
      state.sessionId &&
      !interactionRecoverySettledForState(state) &&
      ["lost", "failed", "stopped", "completed"].includes(state.status)
    ) {
      return recoverTerminalBackgroundInteractions(state, options);
    }
    return state;
  }
  if (
    Number.isFinite(Number(state.stopRequestedAt)) &&
    Number(state.stopRequestedAt) > 0 &&
    !hasValidBackgroundAgentStopCleanupProof(state)
  ) {
    // A durable stop fence transfers terminal reconciliation to the explicit
    // stopper. A concurrent list/view must not persist `lost` before that path
    // has verified every exact-owned process and published cleanup proof.
    return state;
  }
  // OS identity probes can take seconds on Windows. Perform them outside the
  // state lock, then use the exact observed identity/heartbeat as a CAS fence
  // inside the short persistence transaction.
  const derived = deriveEffectiveBackgroundAgentState(state, options);
  if (options.persist === false || derived === state) return derived;

  const mutation = mutateBackgroundAgentState(state.id, (current) => {
    if (
      !current ||
      current.status !== "running" ||
      current.heartbeatAt !== state.heartbeatAt ||
      current.pid !== state.pid ||
      current.workerPid !== state.workerPid ||
      current.startedAt !== state.startedAt ||
      current.workerGeneration !== state.workerGeneration ||
      current.launchFinalizationUncertain !==
        state.launchFinalizationUncertain ||
      current.turnLaunchAttempt !== state.turnLaunchAttempt ||
      current.turnLaunchIntent?.token !== state.turnLaunchIntent?.token ||
      current.turnLaunchFinalizationUncertain !==
        state.turnLaunchFinalizationUncertain ||
      current.stopRequestedAt !== state.stopRequestedAt
    ) {
      return null;
    }
    return {
      ...current,
      status: derived.status,
      endedAt: derived.endedAt,
      lostReason: derived.lostReason,
    };
  });
  if (!mutation.applied) return mutation.state;

  const previous = mutation.previous;
  let next = mutation.state;
  // Gap 2: the worker is gone (dead pid or pid-reused stranger) — reap the
  // recorded agent grandchild so a crashed worker never leaves it running
  // unsupervised. A merely-stale heartbeat with a live, verified worker still
  // owns its child, so isSameProcess gates the reclaim.
  const workerGone = !isSameProcess(previous?.pid, previous?.startedAt);
  if (workerGone) {
    try {
      reclaimOrphanAgentProcess(previous);
    } catch {
      /* best-effort */
    }
  }
  if (previous?.sessionId)
    next = recoverTerminalBackgroundInteractions(next, options);
  return next;
}

function backgroundAgentStartedAt(state) {
  const startedAt = Number(state?.startedAt);
  return Number.isFinite(startedAt) && startedAt >= 0 ? startedAt : 0;
}

function compareBackgroundAgentListEntries(a, b) {
  const newestFirst = backgroundAgentStartedAt(b) - backgroundAgentStartedAt(a);
  if (newestFirst !== 0) return newestFirst;
  return String(a.id).localeCompare(String(b.id));
}

function listBackgroundAgentEntries(
  options = {},
  { stableTieBreak = false } = {},
) {
  return (
    readdirSync(backgroundAgentsDir())
      .filter((name) => name.endsWith(".json") && !name.includes(".job."))
      .map((name) => readBackgroundAgentState(name.slice(0, -5)))
      .filter(Boolean)
      .map((state) => effectiveBackgroundAgentState(state, options))
      .filter((state) => options.all || state.status === "running")
      .sort(
        stableTieBreak
          ? compareBackgroundAgentListEntries
          : (a, b) => (b.startedAt || 0) - (a.startedAt || 0),
      )
      // Display-only enrichment: attach the canonical unified lifecycle state.
      // This is a list feed (never written back to disk), so the derived field
      // cannot leak into the on-disk schema the way it would in the mutate paths.
      .map(withLifecycleState)
  );
}

function normalizeBackgroundAgentPageLimit(value) {
  if (value === undefined || value === null) {
    return DEFAULT_BACKGROUND_AGENT_PAGE_LIMIT;
  }
  const limit =
    typeof value === "string" && /^\d+$/u.test(value) ? Number(value) : value;
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > MAX_BACKGROUND_AGENT_PAGE_LIMIT
  ) {
    throw new TypeError(
      `background agent page limit must be an integer from 1 to ${MAX_BACKGROUND_AGENT_PAGE_LIMIT}`,
    );
  }
  return limit;
}

function encodeBackgroundAgentPageCursor(state, all) {
  const payload = JSON.stringify({
    version: 1,
    all: all === true,
    startedAt: backgroundAgentStartedAt(state),
    id: safeId(state?.id),
  });
  return `bg1.${Buffer.from(payload).toString("base64url")}`;
}

function decodeBackgroundAgentPageCursor(value) {
  if (value === undefined || value === null) return null;
  if (
    typeof value !== "string" ||
    value.length > 768 ||
    !/^bg1\.[A-Za-z0-9_-]+$/u.test(value)
  ) {
    throw new TypeError("background agent page cursor is invalid");
  }
  let payload;
  try {
    const encoded = value.slice(4);
    const decoded = Buffer.from(encoded, "base64url");
    if (decoded.toString("base64url") !== encoded) {
      throw new Error("cursor encoding is not canonical");
    }
    payload = JSON.parse(decoded.toString("utf8"));
  } catch {
    throw new TypeError("background agent page cursor is invalid");
  }
  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    Object.keys(payload).length !== 4 ||
    payload.version !== 1 ||
    typeof payload.all !== "boolean" ||
    !Number.isSafeInteger(payload.startedAt) ||
    payload.startedAt < 0
  ) {
    throw new TypeError("background agent page cursor is invalid");
  }
  let id;
  try {
    id = safeId(payload.id);
  } catch {
    throw new TypeError("background agent page cursor is invalid");
  }
  return { all: payload.all, startedAt: payload.startedAt, id };
}

function isBackgroundAgentAfterCursor(state, cursor) {
  const startedAt = backgroundAgentStartedAt(state);
  if (startedAt !== cursor.startedAt) return startedAt < cursor.startedAt;
  return String(state.id).localeCompare(cursor.id) > 0;
}

function observeBackgroundAgentList(options, source, entryCount) {
  // Optional in-process measurement only; telemetry failures cannot change a read.
  try {
    options.indexObserver?.(Object.freeze({ source, entryCount }));
  } catch {
    // Keep observers outside the authoritative result.
  }
}

/**
 * Return one stable, bounded page from the newest-first background session
 * feed. The cursor is an opaque ordering fence, not an authority token.
 *
 * The index still enumerates and stats every authority file; selected rows are
 * read again for lifecycle reconciliation. It reduces content reads, not the
 * O(N) inventory fence. indexObserver receives the chosen read path and count.
 */
export function listBackgroundAgentsPage(options = {}) {
  const limit = normalizeBackgroundAgentPageLimit(options.limit);
  const cursor = decodeBackgroundAgentPageCursor(options.cursor);
  if (cursor && cursor.all !== (options.all === true)) {
    throw new TypeError(
      "background agent page cursor does not match the requested filter",
    );
  }
  let indexed = null;
  try {
    indexed = loadBackgroundAgentListIndex({
      directory: backgroundAgentsDir(),
      readState: readBackgroundAgentState,
    });
  } catch {
    // The index is a disposable, content-free projection. Authority races,
    // corruption, or an unwritable cache must retain the full-scan behavior.
  }
  if (indexed) {
    const projected = [];
    const summaries = [...indexed.entries]
      .filter((state) => options.all || state.status === "running")
      .sort(compareBackgroundAgentListEntries);
    for (const summary of summaries) {
      if (cursor && !isBackgroundAgentAfterCursor(summary, cursor)) continue;
      const state = readBackgroundAgentState(summary.id);
      if (!state) continue;
      const effective = effectiveBackgroundAgentState(state, options);
      if (!effective || (!options.all && effective.status !== "running")) {
        continue;
      }
      if (cursor && !isBackgroundAgentAfterCursor(effective, cursor)) continue;
      projected.push(withLifecycleState(effective));
      if (projected.length > limit) break;
    }
    const sessions = projected.slice(0, limit);
    const nextCursor =
      projected.length > sessions.length
        ? encodeBackgroundAgentPageCursor(sessions.at(-1), options.all)
        : null;
    observeBackgroundAgentList(options, indexed.source, indexed.entries.length);
    return Object.freeze({
      sessions: Object.freeze(sessions),
      nextCursor,
    });
  }
  const eligible = cursor
    ? listBackgroundAgentEntries(options, { stableTieBreak: true }).filter(
        (state) => isBackgroundAgentAfterCursor(state, cursor),
      )
    : listBackgroundAgentEntries(options, { stableTieBreak: true });
  const sessions = eligible.slice(0, limit);
  const nextCursor =
    eligible.length > sessions.length
      ? encodeBackgroundAgentPageCursor(sessions.at(-1), options.all)
      : null;
  observeBackgroundAgentList(options, "full-scan", eligible.length);
  return Object.freeze({
    sessions: Object.freeze(sessions),
    nextCursor,
  });
}

export function listBackgroundAgents(options = {}) {
  return listBackgroundAgentEntries(options);
}

function sleepSyncMs(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      /* fallback busy-wait — only a few ms */
    }
  }
}

export function renameBackgroundAgent(id, title, options = {}) {
  const state = effectiveBackgroundAgentState(readBackgroundAgentState(id), {
    now: options.now,
    heartbeatStaleMs: options.heartbeatStaleMs,
  });
  if (!state) throw new Error(`Background agent not found: ${id}`);
  const normalized = normalizeBackgroundAgentTitle(title);
  const renamedAt = typeof options.now === "number" ? options.now : Date.now();
  const mutation = mutateBackgroundAgentState(id, (current) =>
    current ? { ...current, title: normalized, renamedAt } : null,
  );
  if (!mutation.applied) throw new Error(`Background agent not found: ${id}`);
  return mutation.state;
}

/**
 * Remove a background agent's RECORD (state file + log) — `cc daemon rm`
 * (gap-analysis 2026-07-11 P0 "后台 Agent Supervisor" 补 rm 动词). Terminal
 * sessions (completed/failed/stopped/lost) remove directly; a still-running
 * one is refused unless `force`, which stops it first. The underlying JSONL
 * conversation session is NOT touched — that's `cc session delete`.
 */
export function removeBackgroundAgent(id, options = {}) {
  let state = readBackgroundAgentState(id);
  if (!state) throw new Error(`Background agent not found: ${id}`);
  const explicitlyStoppable =
    state.status === "running" ||
    (state.status === "lost" && state.lostReason === "heartbeat-stale");
  if (!explicitlyStoppable) {
    state = effectiveBackgroundAgentState(state, {
      now: options.now,
      heartbeatStaleMs: options.heartbeatStaleMs,
    });
  }
  if (explicitlyStoppable) {
    if (options.force !== true) {
      throw new Error(
        `${id} is still running — stop it first (cc daemon stop ${id}) or pass --force`,
      );
    }
    const stopped = stopBackgroundAgent(id);
    state = readBackgroundAgentState(id) || stopped;
    if (state.status === "running" || stopped.stopPending === true) {
      const error = new Error(
        `${id} cannot be removed until process termination and interaction recovery complete`,
      );
      error.code = "BACKGROUND_AGENT_REMOVE_RECOVERY_PENDING";
      throw error;
    }
  }
  if (state.sessionId && !interactionRecoverySettledForState(state)) {
    const error = new Error(
      `${id} cannot be removed while interaction recovery is incomplete`,
    );
    error.code = "BACKGROUND_AGENT_REMOVE_RECOVERY_PENDING";
    throw error;
  }
  const worktree = cleanupBackgroundAgentWorktree(state, {
    keepWorktree: options.keepWorktree === true,
  });
  const deleted = deleteBackgroundAgentState(
    id,
    (current) =>
      current.status !== "running" &&
      current.launchFinalizationUncertain !== true &&
      !current.turnLaunchIntent &&
      current.turnLaunchFinalizationUncertain !== true &&
      (!current.sessionId || interactionRecoverySettledForState(current)) &&
      activeWorktreeProcesses(current).length === 0,
  );
  if (!deleted) throw new Error(`Background agent not found: ${id}`);
  if (options.keepLog !== true) {
    rmSync(logPath(id), { force: true });
  }
  return {
    id,
    removed: true,
    status: state.status,
    ...(worktree ? { worktree } : {}),
  };
}

/**
 * Pin/unpin a session for the dashboard (`cc daemon view`) — pinned sessions
 * sort first inside their group. Same read-modify-write + verify-retry dance
 * as rename: the worker's periodic state merges can clobber a write that
 * lands inside its read→write window.
 */
export function setBackgroundAgentPinned(id, pinned, options = {}) {
  const state = effectiveBackgroundAgentState(readBackgroundAgentState(id), {
    now: options.now,
    heartbeatStaleMs: options.heartbeatStaleMs,
  });
  if (!state) throw new Error(`Background agent not found: ${id}`);
  const value = pinned === true;
  const pinnedAt = typeof options.now === "number" ? options.now : Date.now();
  const mutation = mutateBackgroundAgentState(id, (current) =>
    current ? { ...current, pinned: value, pinnedAt } : null,
  );
  if (!mutation.applied) throw new Error(`Background agent not found: ${id}`);
  return mutation.state;
}

/**
 * Build the follow-up argv template for interactive attach turns: the launch
 * argv minus every token that carried the FIRST turn's prompt (positional
 * task words, `-p/--print` and its inline value). The worker appends
 * `["-p", "<follow-up text>"]` per turn, so all remaining flags (model,
 * permission-mode, session id, …) keep applying to later turns.
 *
 * @param {string[]} argv the background child argv (before any piped-prompt
 *        token is appended)
 * @param {object} [opts]
 * @param {string[]} [opts.positionalTokens] raw positional prompt tokens
 * @param {string|null} [opts.printValue] inline `-p <value>` text, when the
 *        prompt came from --print
 * @param {Array<object>} [opts.optionSpecs] captured Commander option grammar
 * @param {string[]} [opts.commandNames] command name and aliases
 */
export function insertArgumentsBeforeOptionTerminator(argv, additions) {
  const out = [...(argv || [])];
  const index = out.indexOf("--");
  out.splice(index === -1 ? out.length : index, 0, ...(additions || []));
  return out;
}

export function buildFollowUpArgv(argv, opts = {}) {
  if (Array.isArray(opts.optionSpecs) && opts.optionSpecs.length > 0) {
    return stripFirstTurnPromptArgv(argv, {
      optionSpecs: opts.optionSpecs,
      commandNames: opts.commandNames,
    });
  }
  // Compatibility fallback for stored/direct callers created before option
  // grammar was persisted by the agent command. New launches always supply
  // optionSpecs and therefore cannot confuse option values with operands.
  const positionalLeft = Array.isArray(opts.positionalTokens)
    ? [...opts.positionalTokens]
    : [];
  const printValue =
    typeof opts.printValue === "string" && opts.printValue.trim()
      ? opts.printValue
      : null;
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-p" || arg === "--print") {
      if (printValue !== null && argv[i + 1] === printValue) i++;
      continue;
    }
    // equals-form: --print=<value> carries the prompt in the same token
    if (
      printValue !== null &&
      arg.startsWith("--print=") &&
      arg.slice("--print=".length) === printValue
    ) {
      continue;
    }
    if (positionalLeft.length && arg === positionalLeft[0]) {
      positionalLeft.shift();
      continue;
    }
    out.push(arg);
  }
  return out;
}

function canonicalPath(value) {
  const absolute = resolve(String(value || ""));
  try {
    const real = realpathSync.native
      ? realpathSync.native(absolute)
      : realpathSync(absolute);
    return process.platform === "win32" ? real.toLowerCase() : real;
  } catch {
    return process.platform === "win32" ? absolute.toLowerCase() : absolute;
  }
}

/**
 * Normalize and verify worktree metadata before it enters a background job.
 * The metadata is persisted as top-level state fields for compatibility with
 * status/IDE consumers: repoRoot/worktreePath/baseSha/branch.
 */
export function normalizeBackgroundWorktree(worktree, cwd) {
  if (!worktree) return null;
  const normalized = {
    repoRoot: resolve(String(worktree.repoRoot || "")),
    worktreePath: resolve(String(worktree.worktreePath || worktree.path || "")),
    baseSha: String(worktree.baseSha || ""),
    branch: String(worktree.branch || ""),
  };
  if (
    !normalized.repoRoot ||
    !normalized.worktreePath ||
    !normalized.baseSha ||
    !normalized.branch
  ) {
    throw new Error(
      "Cannot launch background agent: incomplete worktree metadata",
    );
  }
  if (canonicalPath(cwd) !== canonicalPath(normalized.worktreePath)) {
    throw new Error(
      "Cannot launch background agent: cwd does not match the persisted worktree path",
    );
  }
  const validation = validateAgentWorktree({
    ...normalized,
    path: normalized.worktreePath,
  });
  if (!validation.valid) {
    throw new Error(
      `Cannot launch background agent: worktree metadata is not usable (${validation.reason})`,
    );
  }
  return normalized;
}

/**
 * Persist only the bounded, secret-free governance envelope needed by IDE task
 * rows. The supervisor owns `owner`; callers cannot forge it. Prompt text,
 * argv, credentials and tool arguments are deliberately excluded.
 */
export function normalizeBackgroundGovernance(
  governance,
  { id, sessionId } = {},
) {
  const source = governance && typeof governance === "object" ? governance : {};
  const budget =
    source.resourceBudget && typeof source.resourceBudget === "object"
      ? source.resourceBudget
      : {};
  const positive = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const permissionMode = new Set([
    "manual",
    "auto",
    "dontAsk",
    "default",
    "plan",
    "acceptEdits",
    "bypassPermissions",
  ]).has(source.permissionMode)
    ? source.permissionMode
    : "default";
  return {
    version: 1,
    owner: `background:${String(id || "").slice(0, 160)}`,
    sessionId: sessionId ? String(sessionId).slice(0, 256) : null,
    permissionMode,
    resourceBudget: {
      maxTurns: positive(budget.maxTurns),
      maxCostUsd: positive(budget.maxCostUsd),
    },
  };
}

function persistedWorktree(state) {
  if (!state?.worktreePath) return null;
  return {
    repoRoot: state.repoRoot,
    worktreePath: state.worktreePath,
    baseSha: state.baseSha,
    branch: state.branch,
  };
}

/**
 * Continue a finished/crashed run as a NEW background agent on the same
 * conversation. Versioned records rebuild their secret-free launch profile;
 * legacy records retain the old minimal argv behavior. Callers must explicitly
 * opt in before an incompatible profile override can change the run envelope.
 */
function incompatibleLaunchProfileError(id, reasons) {
  const normalized = Array.isArray(reasons) ? reasons.filter(Boolean) : [];
  const error = new Error(
    `Background agent ${id} launch profile is incompatible: ${
      normalized.join(", ") || "unknown profile mismatch"
    }. Refusing to resume without an explicit compatibility override.`,
  );
  error.code = "BACKGROUND_LAUNCH_PROFILE_INCOMPATIBLE";
  error.reasons = normalized;
  return error;
}

export function resumeBackgroundAgent(id, prompt, options = {}) {
  const state = effectiveBackgroundAgentState(readBackgroundAgentState(id), {
    now: options.now,
    heartbeatStaleMs: options.heartbeatStaleMs,
  });
  if (!state) throw new Error(`Background agent not found: ${id}`);
  if (hasBackgroundAgentStopFenceWithoutCleanupProof(state)) {
    const error = new Error(
      `Background agent ${id} stop cleanup is still pending; retry stop and wait for durable cleanup confirmation before resuming`,
    );
    error.code = "BACKGROUND_AGENT_STOP_CLEANUP_PENDING";
    throw error;
  }
  if (state.status === "running") {
    throw new Error(
      `Background agent ${id} is still running — use cc attach ${id} to send follow-up prompts instead`,
    );
  }
  if (!state.sessionId) {
    throw new Error(`Background agent ${id} has no session id to resume from`);
  }
  const text = String(prompt || "").trim();
  if (!text) throw new Error("resume requires a prompt");
  const worktree = persistedWorktree(state);
  if (
    worktree &&
    options.cwd &&
    canonicalPath(options.cwd) !== canonicalPath(worktree.worktreePath)
  ) {
    throw new Error(
      `Background agent ${id} is bound to worktree "${worktree.worktreePath}" and cannot resume in a different cwd`,
    );
  }
  let launchProfile = null;
  if (state.launchProfile) {
    let persisted;
    try {
      persisted = normalizeBackgroundLaunchProfile(state.launchProfile);
    } catch (error) {
      throw incompatibleLaunchProfileError(id, [
        `invalid-profile:${error.message}`,
      ]);
    }
    const actualFingerprint = fingerprintBackgroundLaunchProfile(persisted);
    const storedFingerprint =
      state.configFingerprint || state.launchProfileFingerprint || null;
    const explicitReplacement =
      options.launchProfileOverride &&
      options.allowIncompatibleProfile === true;
    if (storedFingerprint !== actualFingerprint && !explicitReplacement) {
      throw incompatibleLaunchProfileError(id, [
        storedFingerprint
          ? "profile-fingerprint-mismatch"
          : "profile-fingerprint-missing",
      ]);
    }

    if (options.launchProfileOverride) {
      let proposed;
      try {
        proposed = normalizeBackgroundLaunchProfile(
          options.launchProfileOverride,
        );
      } catch (error) {
        throw incompatibleLaunchProfileError(id, [
          `invalid-profile-override:${error.message}`,
        ]);
      }
      const compatibility = assessBackgroundLaunchProfileCompatibility(
        persisted,
        proposed,
      );
      if (
        !compatibility.compatible &&
        options.allowIncompatibleProfile !== true
      ) {
        throw incompatibleLaunchProfileError(id, compatibility.reasons);
      }
      launchProfile = proposed;
    } else {
      launchProfile = persisted;
    }

    const sourceCheck = verifyBackgroundLaunchProfileSources(launchProfile);
    if (!sourceCheck.valid && options.allowIncompatibleProfile !== true) {
      throw incompatibleLaunchProfileError(id, sourceCheck.issues);
    }
    if (!sourceCheck.valid) {
      launchProfile = refreshBackgroundLaunchProfileSources(launchProfile);
    }
    if (
      launchProfile.credentials.apiKey === "external" &&
      !options.apiKey &&
      !process.env.CC_API_KEY
    ) {
      throw incompatibleLaunchProfileError(id, [
        "external-api-key-unavailable",
      ]);
    }
  } else if (options.launchProfileOverride) {
    // Explicit profiles can migrate legacy records, which have no prior
    // launch envelope to compare against.
    launchProfile = normalizeBackgroundLaunchProfile(
      options.launchProfileOverride,
    );
  }

  const followUpArgv = launchProfile
    ? [
        ...buildArgvFromBackgroundLaunchProfile(launchProfile),
        "--session",
        state.sessionId,
      ]
    : ["agent", "--session", state.sessionId];
  const argv = insertArgumentsBeforeOptionTerminator(followUpArgv, [
    agentPrintArgument(text),
  ]);
  return launchBackgroundAgent({
    argv,
    // Worktree sessions fail closed: never fall back to process.cwd(), which
    // could silently resume a write task in the main checkout.
    cwd: worktree?.worktreePath || options.cwd || state.cwd || process.cwd(),
    sessionId: state.sessionId,
    title: options.title || state.title || text.slice(0, 100),
    cliEntry: options.cliEntry,
    followUpArgv,
    worktree,
    governance: launchProfile
      ? {
          permissionMode: launchProfile.permission.mode,
          resourceBudget: {
            maxTurns: launchProfile.budget.maxTurns,
            maxCostUsd: launchProfile.budget.maxCostUsd,
          },
        }
      : state.governance,
    launchProfile,
    apiKey: options.apiKey,
    restorePlanPermission: !options.launchProfileOverride,
  });
}

/**
 * Fail fast on an unusable cwd. Without this, process launch surfaces a bad cwd as
 * an ASYNC 'error' event on the detached child — which nothing listened to
 * (uncaught exception with no context) — and the pre-written state/job files
 * stayed behind as a phantom "running" session. Deleted, file-replaced, and
 * unmounted paths all land here with one clear message.
 */
function assertUsableCwd(cwd) {
  let reason = null;
  if (!cwd) {
    reason = "no working directory given";
  } else if (!existsSync(cwd)) {
    reason = "directory does not exist (deleted or unmounted?)";
  } else {
    try {
      if (!statSync(cwd).isDirectory()) reason = "path is not a directory";
    } catch (err) {
      reason = `directory is not accessible (${err.code || err.message})`;
    }
  }
  if (reason) {
    throw new Error(
      `Cannot launch background agent: cwd "${cwd ?? ""}" — ${reason}`,
    );
  }
}

/**
 * A detached worker exists, so the caller must transfer/retain any worktree
 * even though launcher finalization failed. `instanceof` keeps this ownership
 * signal typed instead of trusting a forgeable string/code from user input.
 */
export class BackgroundWorkerStartedError extends Error {
  constructor(error, { id, workerPid } = {}) {
    super(
      `Background worker ${id || "unknown"} started, but launcher finalization failed: ${error?.message || String(error)}`,
      { cause: error },
    );
    this.name = "BackgroundWorkerStartedError";
    this.code = "ERR_BACKGROUND_WORKER_STARTED";
    this.backgroundAgentId = id || null;
    this.workerPid = Number.isInteger(Number(workerPid))
      ? Number(workerPid)
      : null;
  }
}

export function isBackgroundWorkerStartedError(error) {
  return error instanceof BackgroundWorkerStartedError;
}

async function settleUncertainBackgroundLaunch({
  id,
  jobFile,
  jobFiles,
  spawnedProcess,
  spawnedProcesses,
  error,
}) {
  const owned = (spawnedProcesses || [spawnedProcess]).filter(Boolean);
  let terminations;
  try {
    terminations = await Promise.all(
      owned.map((processHandle) =>
        _deps.terminateOwnedProcessTree(processHandle, {
          treeMode:
            process.platform === "win32" ? "windows-tree" : "posix-group",
        }),
      ),
    );
  } catch {
    return;
  }
  if (
    terminations.length !== owned.length ||
    terminations.some((termination) => termination?.confirmed !== true)
  ) {
    return;
  }
  try {
    const workerPid = Number(owned[0]?.pid);
    const current = readBackgroundAgentState(id);
    if (!current || current.launchFinalizationUncertain !== true) return;
    if (
      Number.isInteger(workerPid) &&
      workerPid > 0 &&
      current.workerPid != null &&
      Number(current.workerPid) !== workerPid
    ) {
      return;
    }
    const terminal = current.status === "running" ? "failed" : current.status;
    writeBackgroundAgentState({
      ...current,
      status: terminal,
      endedAt: current.endedAt || Date.now(),
      exitCode: current.exitCode ?? 1,
      ...(current.status === "running"
        ? {
            error: `background launch failed after spawn: ${
              error?.message || "unknown post-spawn failure"
            }`,
          }
        : {}),
      phase: null,
      transport: null,
      launchFinalizationUncertain: false,
      launchTermination: {
        confirmed: true,
        treeMode:
          terminations.length === 1
            ? terminations[0].treeMode || null
            : "multiple-owned-trees",
        closed: terminations.every(
          (termination) => termination.closed === true,
        ),
        treeTerminated: terminations.every(
          (termination) => termination.treeTerminated === true,
        ),
        ownedTreeCount: terminations.length,
        settledAt: Date.now(),
      },
    });
    // State is the durable cleanup authority; remove the one-shot job only
    // after the terminal/ownership evidence is safely persisted.
    for (const file of jobFiles || [jobFile]) {
      if (file) rmSync(file, { force: true });
    }
  } catch {
    // Persistence failure must retain the original uncertainty fence and must
    // never become an unhandled rejection in the launching CLI process.
  }
}

export function launchBackgroundAgent({
  argv,
  cwd,
  sessionId,
  title,
  cliEntry,
  followUpArgv,
  worktree,
  governance,
  launchProfile,
  apiKey,
  restorePlanPermission = false,
}) {
  assertBackgroundArgvDurable(argv);
  assertBackgroundArgvDurable(followUpArgv, "background follow-up");
  assertUsableCwd(cwd);
  const sessionPresence = _deps.getSessionPresence(sessionId);
  if (
    ![SESSION_PRESENCE.ABSENT, SESSION_PRESENCE.PRESENT].includes(
      sessionPresence,
    )
  ) {
    const error = new Error(
      `Background session ${sessionId} cannot launch from canonical presence ${sessionPresence}`,
    );
    error.code = "BACKGROUND_SESSION_BOOTSTRAP_EVIDENCE_INVALID";
    error.sessionId = sessionId;
    error.presence = sessionPresence;
    throw error;
  }
  const sessionBootstrapExpected = sessionPresence === SESSION_PRESENCE.ABSENT;
  const worktreeState = normalizeBackgroundWorktree(worktree, cwd);
  const id = createBackgroundAgentId();
  const governanceState = normalizeBackgroundGovernance(governance, {
    id,
    sessionId,
  });
  const initialSecrets = stripBackgroundLaunchSecrets(argv);
  const followUpSecrets = stripBackgroundLaunchSecrets(followUpArgv);
  const forwardedApiKey =
    apiKey || initialSecrets.apiKey || followUpSecrets.apiKey || null;
  const runtimeApiKey = forwardedApiKey || process.env.CC_API_KEY || null;
  let launchProfileState = launchProfile
    ? normalizeBackgroundLaunchProfile(launchProfile)
    : captureBackgroundLaunchProfile({
        argv,
        cwd,
        worktree: worktreeState,
        governance: governanceState,
      });
  if (runtimeApiKey && launchProfileState.credentials.apiKey !== "external") {
    launchProfileState = normalizeBackgroundLaunchProfile({
      ...launchProfileState,
      credentials: { apiKey: "external" },
      omitted: [...launchProfileState.omitted, "apiKey"],
    });
  }
  const launchCwd = launchProfileState.workspace.cwd;
  if (canonicalPath(cwd) !== canonicalPath(launchCwd)) {
    throw new Error(
      "Cannot launch background agent: launch profile cwd does not match the requested cwd",
    );
  }
  const configFingerprint =
    fingerprintBackgroundLaunchProfile(launchProfileState);
  const dir = backgroundAgentsDir();
  const workerGeneration = randomBytes(16).toString("hex");
  const keeperGeneration = randomBytes(16).toString("hex");
  const keeperToken = randomBytes(32).toString("hex");
  const keeperPipePath = backgroundAgentKeeperPipePath(id, dir);
  prepareBackgroundAgentKeeperPipePath(keeperPipePath);
  const jobFile = join(dir, `${id}.job.${process.pid}.json`);
  const keeperJobFile = join(dir, `${id}.keeper.${process.pid}.json`);
  const worker = fileURLToPath(
    new URL("../workers/background-agent-worker.js", import.meta.url),
  );
  const keeper = fileURLToPath(
    new URL("../workers/background-agent-keeper.js", import.meta.url),
  );
  const job = {
    id,
    workerGeneration,
    argv: initialSecrets.argv,
    cwd: launchCwd,
    sessionId,
    sessionBootstrapExpected,
    title: title || "Background agent",
    cliEntry: cliEntry || process.argv[1],
    logFile: logPath(id),
    keeper: {
      generation: keeperGeneration,
      pipePath: keeperPipePath,
      token: keeperToken,
    },
    ...(worktreeState || {}),
    governance: governanceState,
    restorePlanPermission,
    // Present = interactive attach can start follow-up turns; absent = the
    // transport rejects prompts (log-only session).
    ...(Array.isArray(followUpArgv)
      ? { followUpArgv: followUpSecrets.argv }
      : {}),
  };
  try {
    writeFileSync(jobFile, JSON.stringify(job), { mode: 0o600 });
    writeFileSync(
      keeperJobFile,
      JSON.stringify({
        id,
        workerGeneration,
        keeperGeneration,
        pipePath: keeperPipePath,
        token: keeperToken,
      }),
      { mode: 0o600 },
    );
  } catch (error) {
    rmSync(jobFile, { force: true });
    rmSync(keeperJobFile, { force: true });
    cleanupBackgroundAgentKeeperPipeDirectory(keeperPipePath);
    throw error;
  }
  // Write the initial state BEFORE spawning so the worker's own merges (the
  // transport endpoint lands within its first ~100ms) can never be clobbered
  // by a late launcher write racing the worker.
  const state = {
    id,
    workerGeneration,
    sessionId,
    sessionBootstrapExpected,
    title: job.title,
    cwd: launchCwd,
    pid: null,
    workerPid: null,
    workerClaimedPid: null,
    workerClaimedAt: null,
    workerWrapperPid: null,
    keeperGeneration,
    keeperPid: null,
    keeperStartedAt: null,
    keeperWrapperPid: null,
    keeperStatus: "launching",
    keeperHeartbeatAt: null,
    turnLaunchAttempt: 0,
    turnLaunchIntent: null,
    turnLaunchResolution: null,
    agentPid: null,
    agentStartedAt: null,
    status: "running",
    startedAt: Date.now(),
    heartbeatAt: Date.now(),
    endedAt: null,
    exitCode: null,
    logFile: job.logFile,
    ...(worktreeState || {}),
    governance: governanceState,
    launchProfile: launchProfileState,
    configFingerprint,
    // Cleared only after the launcher (or worker heartbeat) has published a
    // concrete worker identity. Cleanup treats true as an ownership fence.
    launchFinalizationUncertain: true,
  };
  try {
    writeBackgroundAgentState(state, { createIfMissing: true });
  } catch (error) {
    rmSync(jobFile, { force: true });
    rmSync(keeperJobFile, { force: true });
    rmSync(statePath(id), { force: true });
    cleanupBackgroundAgentKeeperPipeDirectory(keeperPipePath);
    throw error;
  }
  let child;
  let keeperChild;
  let keeperStartedAt = null;
  let workerLogFd;
  let postSpawnError = null;
  try {
    // Preserve loader/bootstrap failures that happen before the worker can
    // open its own append handle. This also gives detached Windows targets
    // concrete inheritable stdout/stderr handles instead of relying on the
    // hosted process' possibly absent standard handles.
    workerLogFd = openSync(job.logFile, "a");
    child = _deps.spawn(process.execPath, [worker, jobFile], {
      cwd: launchCwd,
      detached: true,
      stdio: ["ignore", workerLogFd, workerLogFd],
      windowsHide: true,
      ...(forwardedApiKey
        ? { env: { ...process.env, CC_API_KEY: forwardedApiKey } }
        : {}),
      origin: "background-agent:worker",
      policy: "allow",
      scope: "background-agent",
      shell: false,
    });
    keeperStartedAt = Date.now();
    keeperChild = _deps.spawn(process.execPath, [keeper, keeperJobFile], {
      cwd: launchCwd,
      detached: true,
      stdio: ["ignore", workerLogFd, workerLogFd],
      windowsHide: true,
      origin: "background-agent:keeper",
      policy: "allow",
      scope: "background-agent",
      shell: false,
    });
  } catch (error) {
    const ownedProcesses = [child, keeperChild, error?.spawnedProcess].filter(
      (processHandle, index, values) =>
        processHandle && values.indexOf(processHandle) === index,
    );
    if (ownedProcesses.length > 0) {
      // The broker can fail a post-spawn sandbox handshake only after native
      // spawn returned. It requests termination, but this synchronous caller
      // cannot prove every close fence has settled; retain state/jobs/worktree
      // so cleanup never races a process that may still hold cwd.
      const workerPid = Number(child?.pid || error?.spawnedProcess?.pid);
      const keeperPid = Number(keeperChild?.pid);
      try {
        const current = readBackgroundAgentState(id) || state;
        writeBackgroundAgentState({
          ...current,
          pid: Number.isInteger(workerPid) && workerPid > 0 ? workerPid : null,
          workerPid:
            Number.isInteger(workerPid) && workerPid > 0 ? workerPid : null,
          keeperPid:
            Number.isInteger(keeperPid) && keeperPid > 0 ? keeperPid : null,
          keeperStartedAt,
          launchFinalizationUncertain: true,
        });
      } catch {
        // The initial state already carries the uncertainty fence. Failure to
        // add a pid must retain that fail-closed marker.
      }
      void settleUncertainBackgroundLaunch({
        id,
        jobFiles: [jobFile, keeperJobFile],
        spawnedProcesses: ownedProcesses,
        error,
      });
      throw new BackgroundWorkerStartedError(error, {
        id,
        workerPid,
      });
    }
    rmSync(jobFile, { force: true });
    rmSync(keeperJobFile, { force: true });
    rmSync(statePath(id), { force: true });
    cleanupBackgroundAgentKeeperPipeDirectory(keeperPipePath);
    throw error;
  } finally {
    if (Number.isInteger(workerLogFd)) {
      try {
        closeSync(workerLogFd);
      } catch (error) {
        // Once spawn returned a child, even fd-finalization errors are
        // post-transfer: the worker may already be using the worktree.
        if (child || keeperChild) postSpawnError = error;
      }
    }
  }
  let withPid = null;
  try {
    // Async spawn failures (EPERM, cwd raced away between the check and the
    // spawn, …) arrive as an 'error' event on the detached child. Reap them
    // into the state file instead of leaving a phantom "running" session and
    // an uncaught exception.
    if (typeof child.on === "function") {
      child.on("error", (error) => {
        try {
          rmSync(jobFile, { force: true });
          const current = readBackgroundAgentState(id);
          if (current && current.status === "running") {
            writeBackgroundAgentState({
              ...current,
              status: "failed",
              endedAt: Date.now(),
              lostReason: `spawn-error: ${error.code || error.message}`,
              interactionRecovery: current.sessionId
                ? {
                    status: "failed",
                    code: "INTERACTION_WORKER_SPAWN_ERROR",
                    message: error?.message || String(error),
                    recoveredAt: Date.now(),
                  }
                : current.interactionRecovery,
              launchFinalizationUncertain: false,
            });
          }
        } catch {
          /* best-effort */
        }
      });
      child.on("exit", (code, signal) => {
        try {
          rmSync(jobFile, { force: true });
          const current = readBackgroundAgentState(id);
          // A healthy worker persists completed/failed before exiting. If the
          // process (or its platform wrapper) exits while the state still says
          // running, bootstrap or finalization failed and the session must not
          // remain a phantom live task until heartbeat reconciliation.
          if (current && current.status === "running") {
            writeBackgroundAgentState({
              ...current,
              status: "failed",
              endedAt: Date.now(),
              exitCode: Number.isInteger(code) ? code : null,
              signal: signal || null,
              lostReason: `worker-exited-before-finalize: exit=${
                Number.isInteger(code) ? code : "null"
              } signal=${signal || "none"}`,
              interactionRecovery: current.sessionId
                ? {
                    status: "failed",
                    code: "INTERACTION_WORKER_EXITED_BEFORE_FINALIZE",
                    message:
                      "The background worker exited before interaction recovery completed",
                    recoveredAt: Date.now(),
                  }
                : current.interactionRecovery,
              launchFinalizationUncertain: false,
            });
          }
        } catch {
          /* best-effort */
        }
      });
    }
    if (typeof keeperChild.on === "function") {
      keeperChild.on("error", (error) => {
        try {
          mutateBackgroundAgentState(id, (current) =>
            current?.status === "running" &&
            current.keeperGeneration === keeperGeneration
              ? {
                  ...current,
                  keeperStatus: "spawn-error",
                  keeperError: error?.message || String(error),
                  keeperEndedAt: Date.now(),
                }
              : null,
          );
        } catch {
          /* worker-side channel failure remains authoritative */
        }
      });
      keeperChild.on("exit", (code, signal) => {
        try {
          mutateBackgroundAgentState(id, (current) =>
            current?.status === "running" &&
            current.keeperGeneration === keeperGeneration
              ? {
                  ...current,
                  keeperStatus:
                    current.keeperStatus === "closed" ? "closed" : "exited",
                  keeperExitCode: Number.isInteger(code) ? code : null,
                  keeperSignal: signal || null,
                  keeperEndedAt: Date.now(),
                }
              : null,
          );
        } catch {
          /* worker-side channel failure remains authoritative */
        }
      });
    }
    // Read child.pid before entering the state transaction. A platform wrapper
    // (notably the Windows Job Object adapter) can return from spawn just as the
    // real worker claims the state record. Finalize the wrapper pid against the
    // freshest locked record so a launcher snapshot can never erase a turn the
    // worker already published (agentPid, pendingQuestion, recovery marker,
    // turnCount, ...).
    const spawnedWorkerPid = child.pid;
    const spawnedKeeperPid = keeperChild.pid;
    const pidFinalization = mutateBackgroundAgentState(id, (current) => {
      if (
        !current ||
        (current.workerGeneration &&
          current.workerGeneration !== workerGeneration)
      ) {
        return null;
      }
      return {
        ...current,
        // Once the real worker has claimed the record its process.pid is the
        // authoritative identity; otherwise initialize both fields from the
        // platform child returned by spawn.
        pid: current.pid ?? spawnedWorkerPid,
        workerPid: current.workerPid ?? spawnedWorkerPid,
        workerWrapperPid:
          current.workerWrapperPid ?? child.sandboxWrapperPid ?? null,
        keeperPid: current.keeperPid ?? spawnedKeeperPid,
        keeperStartedAt: current.keeperStartedAt ?? keeperStartedAt,
        keeperWrapperPid:
          current.keeperWrapperPid ?? keeperChild.sandboxWrapperPid ?? null,
        keeperStatus:
          current.keeperStatus === "listening" ||
          current.keeperStatus === "ready"
            ? current.keeperStatus
            : "starting",
        launchFinalizationUncertain: false,
      };
    });
    if (!pidFinalization.applied || !pidFinalization.state) {
      throw new Error(
        `Background worker ${id} lost its launch-generation state before pid finalization`,
      );
    }
    withPid = pidFinalization.state;
    child.unref();
    keeperChild.unref();
  } catch (error) {
    postSpawnError ||= error;
  }
  if (postSpawnError) {
    throw new BackgroundWorkerStartedError(postSpawnError, {
      id,
      workerPid: child?.pid,
    });
  }
  return withPid;
}

export function readBackgroundAgentLog(id, options = {}) {
  const file = logPath(id);
  if (!existsSync(file)) return "";
  const text = readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/);
  const limit = Math.max(1, Number(options.lines) || 100);
  return lines.slice(-limit).join("\n");
}

function recordedBackgroundProcessIdentities(state) {
  const hasRecordedAgentTree =
    Number(state?.agentPid) > 0 || Number(state?.agentRuntimePid) > 0;
  const records = [
    {
      role: "agent",
      pid: state?.agentPid,
      startedAt: state?.agentStartedAt,
      signalAsGroup: true,
    },
    {
      role: "agent-runtime",
      pid: state?.agentRuntimePid,
      startedAt: state?.agentRuntimeStartedAt,
      signalAsGroup: false,
    },
    {
      role: "worker",
      pid: state?.pid,
      startedAt: state?.startedAt,
      signalAsGroup: !hasRecordedAgentTree,
    },
    {
      role: "worker-published",
      pid: state?.workerPid,
      startedAt: state?.startedAt,
      signalAsGroup: !hasRecordedAgentTree,
    },
    {
      role: "worker-wrapper",
      pid: state?.workerWrapperPid,
      startedAt: state?.startedAt,
      signalAsGroup: true,
    },
    {
      role: "keeper",
      pid: state?.keeperPid,
      startedAt: state?.keeperStartedAt,
      signalAsGroup: false,
    },
    {
      role: "keeper-wrapper",
      pid: state?.keeperWrapperPid,
      startedAt: state?.keeperStartedAt,
      signalAsGroup: true,
    },
  ];
  const seen = new Set();
  return records.filter((record) => {
    const pid = Number(record.pid);
    if (!Number.isInteger(pid) || pid <= 0 || seen.has(pid)) return false;
    seen.add(pid);
    record.pid = pid;
    return true;
  });
}

function inspectRecordedBackgroundProcesses(state) {
  return recordedBackgroundProcessIdentities(state).map((record) => ({
    ...record,
    identity: inspectDestructiveProcessIdentity(record.pid, record.startedAt, {
      processGroup: record.signalAsGroup,
    }),
  }));
}

function recordedBackgroundProcessesAlive(state) {
  return inspectRecordedBackgroundProcesses(state).some(({ identity }) =>
    ["match", "unverifiable", "self"].includes(identity.status),
  );
}

export function isBackgroundProcessTreeExecutionAlive(
  pid,
  startedAt,
  options = {},
) {
  const identity = inspectDestructiveProcessIdentity(pid, startedAt, {
    processGroup: options.processGroup !== false,
  });
  // `unverifiable` includes a vanished/zombie POSIX leader whose process group
  // is still executable or whose group snapshot failed. Both must block
  // worktree deletion just as a verified live leader does.
  return ["match", "unverifiable", "self"].includes(identity.status);
}

export function signalBackgroundProcessTree(
  pid,
  signal = "SIGTERM",
  {
    platform = process.platform,
    processGroup = true,
    allowDirectFallback = true,
  } = {},
) {
  const target = Number(pid);
  if (platform === "win32") {
    const killed = runSupervisorCommand(
      "taskkill",
      ["/PID", String(target), "/T", "/F"],
      {
        windowsHide: true,
        encoding: "utf8",
        timeout: BACKGROUND_AGENT_KEEPER_TASKKILL_TIMEOUT_MS,
      },
      "background-agent:stop-tree",
    );
    if (killed.error || (killed.status !== 0 && isProcessAlive(target))) {
      throw new Error(
        killed.error?.message ||
          killed.stderr ||
          `taskkill exited ${killed.status}`,
      );
    }
    return "process-tree";
  }
  if (processGroup !== true) {
    try {
      _deps.kill(target, signal);
      return "process";
    } catch (error) {
      if (error?.code === "ESRCH") return "already-exited";
      throw error;
    }
  }
  try {
    _deps.kill(-target, signal);
    return "process-group";
  } catch (groupError) {
    // A denied/invalid group signal can leave descendants executing even if a
    // direct leader signal would succeed. Only ESRCH proves that there is no
    // process group to terminate and permits the single-process fallback.
    if (groupError?.code !== "ESRCH" || allowDirectFallback !== true) {
      throw groupError;
    }
    try {
      _deps.kill(target, signal);
      return "process";
    } catch (error) {
      // The exact-identity probe and signal are necessarily separate syscalls.
      // A previously signalled group (or a naturally exiting child) can reap
      // this target between them. ESRCH therefore proves there is no process
      // left to terminate; permission and all other failures remain fatal.
      if (error?.code === "ESRCH") return "already-exited";
      throw error;
    }
  }
}

function isDestructiveIdentityRetired(identity) {
  return ["dead", "reused"].includes(identity?.status);
}

function isRecoverableDestructiveIdentityProbe(identity) {
  // These outcomes come only from read-only OS observations. Retrying them
  // cannot address a process, and the caller still requires two consecutive
  // fresh exact matches before it may issue or reissue a signal.
  return (
    identity?.status === "unverifiable" &&
    ["creation-time-probe-failed", "process-group-state-probe-failed"].includes(
      identity?.reason,
    )
  );
}

function createPosixProbeRetryBudget(deadline) {
  const configuredRetryWindow = Math.max(
    0,
    Number(_deps.processExitWaitDeadlineMs) || 0,
  );
  let remainingSleepBudget = Math.min(
    configuredRetryWindow,
    Math.max(0, deadline - _deps.posixPermissionRetryNowMs()),
  );
  let retryWaits = 0;

  return {
    wait() {
      const remaining = Math.min(
        remainingSleepBudget,
        deadline - _deps.posixPermissionRetryNowMs(),
      );
      if (!(remaining > 0)) return false;
      const retryDelayMs = Math.min(
        remaining,
        10 * 2 ** Math.min(retryWaits, 4),
      );
      _deps.posixPermissionRetrySleep(retryDelayMs);
      remainingSleepBudget -= retryDelayMs;
      retryWaits += 1;
      return true;
    },
    hasRemaining() {
      return (
        remainingSleepBudget > 0 && _deps.posixPermissionRetryNowMs() < deadline
      );
    },
  };
}

/**
 * Retry an observational failure before the first POSIX signal. Unknown
 * identity never authorizes a signal: only two consecutive delayed fresh
 * matches do. A dead/reused target converges without signalling, while every
 * non-observational identity failure remains immediately fail-closed.
 */
function retryRecoverableInitialPosixIdentity({
  inspectIdentity,
  initialIdentity,
  deadline,
}) {
  let lastIdentity = initialIdentity;
  let identityProbeRetries = 0;
  const retryBudget = createPosixProbeRetryBudget(deadline);
  const outcome = (status, retryStoppedBy) => ({
    status,
    lastIdentity,
    identityProbeRetries,
    retryStoppedBy,
  });

  for (;;) {
    if (isDestructiveIdentityRetired(lastIdentity)) {
      return outcome("retired", "retired");
    }
    if (
      lastIdentity?.status !== "match" &&
      !isRecoverableDestructiveIdentityProbe(lastIdentity)
    ) {
      return outcome("failed", "preflight-identity");
    }
    if (!retryBudget.wait()) {
      return outcome("failed", "initial-identity-probe-deadline");
    }

    const identityBeforeDelay = lastIdentity;
    identityProbeRetries += 1;
    lastIdentity = inspectIdentity();

    if (isDestructiveIdentityRetired(lastIdentity)) {
      return outcome("retired", "retired");
    }
    if (
      lastIdentity?.status !== "match" &&
      !isRecoverableDestructiveIdentityProbe(lastIdentity)
    ) {
      return outcome("failed", "preflight-identity");
    }
    if (
      identityBeforeDelay?.status === "match" &&
      lastIdentity?.status === "match"
    ) {
      if (!retryBudget.hasRemaining()) {
        return outcome("failed", "initial-identity-probe-deadline");
      }
      return outcome("matched", "consecutive-match");
    }
  }
}

/**
 * Recover from a transient POSIX EPERM without ever signalling from unknown
 * identity evidence. Probe-only waits may bridge a transient creation-time or
 * process-group-state lookup failure, but a resend requires two consecutive
 * fresh exact matches.
 */
function retryExactPosixSignalAfterPermissionError({
  inspectIdentity,
  sendSignal,
  deadline,
  initialCause,
}) {
  let cause = initialCause;
  let lastIdentity = inspectIdentity();
  let signalResends = 0;
  let identityProbeRetries = 0;
  const retryBudget = createPosixProbeRetryBudget(deadline);

  const outcome = (status, retryStoppedBy, extra = {}) => ({
    status,
    cause,
    lastIdentity,
    signalResends,
    identityProbeRetries,
    retryStoppedBy,
    ...extra,
  });

  for (;;) {
    if (isDestructiveIdentityRetired(lastIdentity)) {
      return outcome("retired", "retired");
    }
    if (
      lastIdentity?.status !== "match" &&
      !isRecoverableDestructiveIdentityProbe(lastIdentity)
    ) {
      return outcome("failed", "identity");
    }

    if (!retryBudget.wait()) {
      return outcome(
        "failed",
        lastIdentity?.status === "match"
          ? "signal-retry-deadline"
          : "identity-probe-deadline",
      );
    }

    const identityBeforeDelay = lastIdentity;
    identityProbeRetries += 1;
    lastIdentity = inspectIdentity();

    if (isDestructiveIdentityRetired(lastIdentity)) {
      return outcome("retired", "retired");
    }
    if (
      lastIdentity?.status !== "match" &&
      !isRecoverableDestructiveIdentityProbe(lastIdentity)
    ) {
      return outcome("failed", "identity");
    }

    // A target that moved from unknown to match gets one more probe-only
    // interval. Only match -> fresh match authorizes the next signal syscall.
    if (
      identityBeforeDelay?.status !== "match" ||
      lastIdentity?.status !== "match"
    ) {
      continue;
    }
    if (!retryBudget.hasRemaining()) {
      return outcome("failed", "signal-retry-deadline");
    }
    signalResends += 1;
    try {
      const signalResult = sendSignal();
      return outcome(
        signalResult === "already-exited" ? "retired" : "signalled",
        "completed",
        { signalResult },
      );
    } catch (error) {
      cause = error;
      if (error?.code !== "EPERM") {
        return outcome("failed", "signal");
      }
      // The failed resend has no authority value. Start the next decision from
      // a fresh probe, then require another delayed fresh match before signalling.
      lastIdentity = inspectIdentity();
    }
  }
}

function signalExactBackgroundProcessTree(
  pid,
  signal,
  {
    platform = process.platform,
    expectedStartedAt,
    processGroup = true,
    allowDirectFallback = false,
  } = {},
) {
  const target = Number(pid);
  const mode = processGroup === true ? "process-group" : "direct";
  const posixRetryDeadline =
    _deps.posixPermissionRetryNowMs() +
    Math.max(0, Number(_deps.processExitWaitDeadlineMs) || 0);
  let initialSignalAttempts = 0;
  let signalResends = 0;
  let identityProbeRetries = 0;
  let lastIdentity = null;
  let retryStoppedBy = "preflight";
  const inspectIdentity = () =>
    inspectDestructiveProcessIdentity(target, expectedStartedAt, {
      processGroup,
    });
  const failure = (cause) => {
    const reason = cause?.message || String(cause);
    const error = new Error(
      `background_agent_child_tree_stop_failed: ${reason} (${mode} pid ${target}, initial signal attempts ${initialSignalAttempts}, signal resends ${signalResends}, identity probe retries ${identityProbeRetries}, last identity ${lastIdentity?.status || "not-probed"}/${lastIdentity?.reason || "no-reason"}, retry stopped by ${retryStoppedBy})`,
      { cause },
    );
    error.code = "ERR_BACKGROUND_AGENT_CHILD_TREE_STOP_FAILED";
    return error;
  };

  // Unlike the legacy tree helper, the keeper's destructive path owns a
  // persisted creation-time anchor. Re-authorize the initial signal from a
  // fresh exact snapshot so a stale/reused PID can never address a stranger.
  lastIdentity = inspectIdentity();
  if (isDestructiveIdentityRetired(lastIdentity)) {
    return { alreadyRetired: true, signalledAsGroup: processGroup === true };
  }
  if (lastIdentity.status !== "match") {
    if (
      platform === "win32" ||
      !isRecoverableDestructiveIdentityProbe(lastIdentity)
    ) {
      retryStoppedBy = "preflight-identity";
      throw failure(
        new Error(
          `destructive process identity is ${lastIdentity.status}: ${lastIdentity.reason || "unknown"}`,
        ),
      );
    }
    const retry = retryRecoverableInitialPosixIdentity({
      inspectIdentity,
      initialIdentity: lastIdentity,
      deadline: posixRetryDeadline,
    });
    identityProbeRetries += retry.identityProbeRetries;
    lastIdentity = retry.lastIdentity;
    retryStoppedBy = retry.retryStoppedBy;
    if (retry.status === "retired") {
      return { alreadyRetired: true, signalledAsGroup: processGroup === true };
    }
    if (retry.status !== "matched") {
      throw failure(
        new Error(
          `destructive process identity is ${lastIdentity.status}: ${lastIdentity.reason || "unknown"}`,
        ),
      );
    }
  }

  const sendSignal = () =>
    signalBackgroundProcessTree(target, signal, {
      platform,
      processGroup,
      allowDirectFallback,
    });

  retryStoppedBy = "initial-signal";
  try {
    initialSignalAttempts += 1;
    const result = sendSignal();
    return {
      alreadyRetired: result === "already-exited",
      signalledAsGroup: result === "process-group",
    };
  } catch (initialCause) {
    let cause = initialCause;
    if (platform !== "win32" && cause?.code === "EPERM") {
      const retry = retryExactPosixSignalAfterPermissionError({
        inspectIdentity,
        sendSignal,
        deadline: posixRetryDeadline,
        initialCause: cause,
      });
      signalResends = retry.signalResends;
      identityProbeRetries += retry.identityProbeRetries;
      lastIdentity = retry.lastIdentity;
      retryStoppedBy = retry.retryStoppedBy;
      cause = retry.cause;
      if (retry.status === "retired") {
        return {
          alreadyRetired: true,
          signalledAsGroup: processGroup === true,
        };
      }
      if (retry.status === "signalled") {
        return {
          alreadyRetired: retry.signalResult === "already-exited",
          signalledAsGroup: retry.signalResult === "process-group",
        };
      }
    }
    if (
      processGroup === true &&
      allowDirectFallback !== true &&
      cause?.code === "ESRCH"
    ) {
      // A group may disappear between the exact preflight and signal. It is
      // safe to accept only a fresh dead/reused result; a still-live leader
      // is never converted to a direct kill on the keeper path.
      lastIdentity = inspectIdentity();
      if (isDestructiveIdentityRetired(lastIdentity)) {
        return {
          alreadyRetired: true,
          signalledAsGroup: true,
        };
      }
      retryStoppedBy = "identity";
    }
    throw failure(cause);
  }
}

function persistStopPending(state, reason, details = {}) {
  const at = Date.now();
  const mutation = mutateBackgroundAgentState(state.id, (current) =>
    current
      ? {
          ...current,
          phase:
            reason === "identity-unverifiable"
              ? "stop_identity_unverifiable"
              : "stop_waiting_for_exit",
          stopPending: true,
          stopPendingReason: reason,
          ...(details.identity
            ? { processIdentityError: details.identity }
            : {}),
          ...(current.sessionId
            ? {
                interactionRecovery: {
                  status: "failed",
                  code:
                    reason === "identity-unverifiable"
                      ? "BACKGROUND_PROCESS_IDENTITY_UNVERIFIABLE"
                      : "INTERACTION_RECOVERY_CHILD_STILL_RUNNING",
                  message:
                    details.message ||
                    "Process termination is still pending; interaction recovery has not started",
                  recoveredAt: at,
                  turn: Number(current.turnCount || 0),
                  workerGeneration: current.workerGeneration || null,
                },
              }
            : {}),
        }
      : null,
  );
  return {
    ...(mutation.state || state),
    stopped: false,
    stopPending: true,
    stopPendingReason: reason,
  };
}

function waitForSignalledProcessesToExit(
  targets,
  deadlineMs = _deps.processExitWaitDeadlineMs,
) {
  const configuredDeadline = Number(deadlineMs);
  const waitMs = Number.isFinite(configuredDeadline)
    ? Math.max(0, configuredDeadline)
    : 2_000;
  const deadline = Date.now() + waitMs;
  while (targets.some(isSignalledTargetExecutionAlive)) {
    if (Date.now() >= deadline) break;
    sleepSyncMs(10);
  }
  return targets.filter((target) => {
    if (!isSignalledTargetExecutionAlive(target)) return false;
    const identity = inspectDestructiveProcessIdentity(
      target.pid,
      target.startedAt,
      { processGroup: target.signalledAsGroup },
    );
    return ["match", "unverifiable", "self"].includes(identity.status);
  });
}

function recoverStoppedInteractions(state) {
  if (!state?.sessionId) return { state, recovery: null };
  const recovery = _deps.withSessionHostRecoveryLease(state.sessionId, () =>
    rejectPendingBackgroundInteractions(state.sessionId, state.id, {
      fallbackRequest: backgroundInteractionFallback(state),
      code: "INTERACTION_STOPPED",
      message:
        "The background agent was stopped before the interaction settled",
    }),
  );
  return {
    state,
    recovery: {
      status: recovery.changed ? "rejected" : "clean",
      requestIds: recovery.rejected.map((record) => record.requestId),
      recoveredAt: Date.now(),
      turn: Number(state.turnCount || 0),
      workerGeneration: state.workerGeneration || null,
    },
  };
}

export function stopBackgroundAgent(id) {
  // Explicit stop starts from the raw durable record. Read-only reconciliation
  // may already have classified a stale heartbeat as `lost`, but a verified
  // live worker still owns a process tree and must remain stoppable.
  let state = readBackgroundAgentState(id);
  if (!state) throw new Error(`Background agent not found: ${id}`);
  const staleHeartbeatOwner =
    state.status === "lost" && state.lostReason === "heartbeat-stale";
  const preexistingStopCleanupRepair =
    hasBackgroundAgentStopFenceWithoutCleanupProof(state);
  if (
    state.status !== "running" &&
    !staleHeartbeatOwner &&
    !preexistingStopCleanupRepair
  ) {
    // Gap 2: stopping an already-lost session still reaps a leaked agent
    // child recorded before the worker died (identity-guarded inside).
    if (state.status === "lost") {
      try {
        reclaimOrphanAgentProcess(state);
      } catch {
        /* best-effort */
      }
      if (
        state.sessionId &&
        !["clean", "rejected"].includes(state.interactionRecovery?.status)
      ) {
        state = recoverTerminalBackgroundInteractions(state);
      }
    }
    return { ...state, stopped: false };
  }
  const stopRequestedAt = Date.now();
  const fence = mutateBackgroundAgentState(id, (current) => {
    if (
      !current ||
      (current.status !== "running" &&
        !(
          current.status === "lost" && current.lostReason === "heartbeat-stale"
        ) &&
        !hasBackgroundAgentStopFenceWithoutCleanupProof(current))
    ) {
      return null;
    }
    return {
      ...current,
      stopRequestedAt: current.stopRequestedAt || stopRequestedAt,
      stopRequestedBy: "user",
      phase: "stopping",
      transport: null,
      stopPending: false,
      stopPendingReason: null,
    };
  });
  if (!fence.applied) {
    if (!fence.state) throw new Error(`Background agent not found: ${id}`);
    return { ...fence.state, stopped: false };
  }
  state = fence.state;
  const repairingUnconfirmedStop =
    preexistingStopCleanupRepair ||
    hasBackgroundAgentStopFenceWithoutCleanupProof(fence.previous) ||
    isBackgroundAgentStopCleanupUnconfirmed(state);
  if (state.launchFinalizationUncertain === true || state.turnLaunchIntent) {
    // The worker has durably announced that native spawn is prepared or that
    // post-spawn pid persistence is unresolved. Killing the worker from this
    // snapshot could strand its detached child before ownership is published.
    // The stop fence prevents any new spawn; the live owner must now resolve
    // no-spawn or terminate the exact owned tree and persist confirmation.
    return {
      ...state,
      stopped: false,
      stopPending: true,
      stopPendingReason: state.launchFinalizationUncertain
        ? "launch-finalization"
        : state.turnLaunchIntent
          ? "turn-launch-intent"
          : "turn-launch-finalization",
    };
  }
  // Self-pid guard: a worker record whose pid is the CURRENT process is
  // impossible in legitimate operation (the stopper is never the worker) —
  // it means a corrupt/hand-edited state file. Signalling it would SIGTERM /
  // taskkill-tree the very process (and shell tree) running `cc daemon stop`.
  // Treat as lost, kill nothing.
  if (Number(state.pid) === process.pid) {
    const lost = {
      ...state,
      status: "lost",
      endedAt: Date.now(),
      lostReason: "self-pid-corrupt-record",
    };
    let written = writeBackgroundAgentState(lost) || lost;
    if (written.sessionId) {
      written = recoverTerminalBackgroundInteractions(written);
    }
    return { ...written, stopped: false };
  }
  let postKill = state;
  let workerPidReused = false;
  const signalledPids = new Set();
  let activeTerminationContext = null;
  // A worker may publish a just-spawned child identity while the stop fence is
  // being observed. Re-read once after the first termination round so that a
  // newly durable, exact-owned agent tree is also terminated before recovery.
  for (let round = 0; round < 2; round++) {
    const inspected = inspectRecordedBackgroundProcesses(postKill);
    const unverifiable = inspected.filter(({ identity }) =>
      ["unverifiable", "self"].includes(identity.status),
    );
    if (unverifiable.length > 0) {
      return persistStopPending(postKill, "identity-unverifiable", {
        identity: unverifiable.map(({ role, pid, identity }) => ({
          role,
          pid,
          reason: identity.reason || identity.status,
        })),
        message:
          "Process identity could not be verified; no destructive signal was issued",
      });
    }
    const primaryWorker =
      inspected.find(({ role }) => role === "worker") ||
      inspected.find(({ role }) => role === "worker-published") ||
      inspected.find(({ role }) => role === "worker-wrapper");
    if (
      primaryWorker?.identity.status === "reused" &&
      !signalledPids.has(primaryWorker.pid)
    ) {
      // A fresh stop must refuse a worker pid that was already reused at the
      // first strict probe. If the exact worker matched and was signalled in an
      // earlier round, however, observing that numeric pid reused afterward is
      // evidence that the owned process retired, not grounds to discard the
      // durable cleanup proof.
      workerPidReused = true;
    }
    const targets = inspected.filter(
      ({ pid, identity }) =>
        identity.status === "match" && !signalledPids.has(pid),
    );
    if (targets.length === 0) break;
    try {
      // The child is detached into its own group and therefore gets its own
      // exact-identity signal before the worker tree is terminated. The
      // turn's detached agent root owns its tool descendants; the worker and
      // independent keeper do not. Signal those single processes directly so
      // a rapidly recycled pid cannot address an unrelated POSIX group.
      for (const target of targets) {
        let permissionRetryDeadline = 0;
        const inspectIdentity = () =>
          inspectDestructiveProcessIdentity(target.pid, target.startedAt, {
            processGroup: target.signalAsGroup,
          });
        const sendInitialSignal = () =>
          signalBackgroundProcessTree(target.pid, "SIGTERM", {
            processGroup: target.signalAsGroup,
            // Preserve the pre-existing ESRCH behavior. EPERM itself never
            // enters this fallback because the tree primitive rethrows it.
            allowDirectFallback: true,
          });
        const resendSignal = () =>
          signalBackgroundProcessTree(target.pid, "SIGTERM", {
            processGroup: target.signalAsGroup,
            // After EPERM, every resend is a newly authorized action. A group
            // ESRCH must be resolved by fresh identity evidence, never by
            // changing that action into a direct leader signal.
            allowDirectFallback: false,
          });
        activeTerminationContext = {
          role: target.role,
          pid: target.pid,
          mode: target.signalAsGroup ? "process-group" : "direct",
          signalResends: 0,
          identityProbeRetries: 0,
        };
        try {
          let preflightIdentity = inspectIdentity();
          activeTerminationContext.lastIdentityStatus =
            preflightIdentity.status;
          activeTerminationContext.lastIdentityReason =
            preflightIdentity.reason || null;
          if (isDestructiveIdentityRetired(preflightIdentity)) {
            if (
              preflightIdentity.status === "reused" &&
              primaryWorker?.pid === target.pid &&
              !signalledPids.has(target.pid)
            ) {
              workerPidReused = true;
            }
            target.retiredBeforeWait = true;
            signalledPids.add(target.pid);
            continue;
          }
          if (preflightIdentity.status !== "match") {
            if (
              process.platform === "win32" ||
              !isRecoverableDestructiveIdentityProbe(preflightIdentity)
            ) {
              activeTerminationContext.retryStoppedBy = "preflight-identity";
              throw new Error(
                `destructive process identity is ${preflightIdentity.status}: ${preflightIdentity.reason || "unknown"}`,
              );
            }
            permissionRetryDeadline =
              _deps.posixPermissionRetryNowMs() +
              Math.max(0, Number(_deps.processExitWaitDeadlineMs) || 0);
            const retry = retryRecoverableInitialPosixIdentity({
              inspectIdentity,
              initialIdentity: preflightIdentity,
              deadline: permissionRetryDeadline,
            });
            activeTerminationContext.identityProbeRetries +=
              retry.identityProbeRetries;
            preflightIdentity = retry.lastIdentity;
            activeTerminationContext.lastIdentityStatus =
              preflightIdentity?.status;
            activeTerminationContext.lastIdentityReason =
              preflightIdentity?.reason || null;
            activeTerminationContext.retryStoppedBy = retry.retryStoppedBy;
            if (retry.status === "retired") {
              if (
                preflightIdentity?.status === "reused" &&
                primaryWorker?.pid === target.pid &&
                !signalledPids.has(target.pid)
              ) {
                workerPidReused = true;
              }
              target.retiredBeforeWait = true;
              signalledPids.add(target.pid);
              continue;
            }
            if (retry.status !== "matched") {
              throw new Error(
                `destructive process identity is ${preflightIdentity?.status || "unknown"}: ${preflightIdentity?.reason || "unknown"}`,
              );
            }
          }
          if (!(permissionRetryDeadline > 0)) {
            permissionRetryDeadline =
              _deps.posixPermissionRetryNowMs() +
              Math.max(0, Number(_deps.processExitWaitDeadlineMs) || 0);
          }
          activeTerminationContext.retryStoppedBy = "initial-signal";
          target.signalledAsGroup = sendInitialSignal() === "process-group";
          signalledPids.add(target.pid);
        } catch (error) {
          if (process.platform !== "win32" && error?.code === "EPERM") {
            const retry = retryExactPosixSignalAfterPermissionError({
              inspectIdentity,
              sendSignal: resendSignal,
              deadline: permissionRetryDeadline,
              initialCause: error,
            });
            activeTerminationContext.signalResends = retry.signalResends;
            activeTerminationContext.identityProbeRetries =
              retry.identityProbeRetries;
            activeTerminationContext.lastIdentityStatus =
              retry.lastIdentity?.status;
            activeTerminationContext.lastIdentityReason =
              retry.lastIdentity?.reason || null;
            activeTerminationContext.retryStoppedBy = retry.retryStoppedBy;
            if (retry.status === "retired") {
              target.signalledAsGroup = retry.signalResult
                ? retry.signalResult === "process-group"
                : target.signalAsGroup === true;
              signalledPids.add(target.pid);
              continue;
            }
            if (retry.status === "signalled") {
              target.signalledAsGroup = retry.signalResult === "process-group";
              signalledPids.add(target.pid);
              continue;
            }
            if (
              target.signalAsGroup === true &&
              retry.cause?.code === "ESRCH"
            ) {
              const refreshedIdentity = inspectIdentity();
              activeTerminationContext.lastIdentityStatus =
                refreshedIdentity.status;
              activeTerminationContext.lastIdentityReason =
                refreshedIdentity.reason || null;
              activeTerminationContext.retryStoppedBy = "identity";
              if (isDestructiveIdentityRetired(refreshedIdentity)) {
                target.signalledAsGroup = true;
                signalledPids.add(target.pid);
                continue;
              }
            }
            throw retry.cause;
          }
          throw error;
        }
      }
    } catch (error) {
      const failureMessage = `Failed to stop background agent ${id}${
        activeTerminationContext
          ? ` (${activeTerminationContext.role} pid ${activeTerminationContext.pid}, ${activeTerminationContext.mode}, signal resends ${activeTerminationContext.signalResends}, identity probe retries ${activeTerminationContext.identityProbeRetries}, last identity ${activeTerminationContext.lastIdentityStatus || "not-probed"}/${activeTerminationContext.lastIdentityReason || "no-reason"}, retry stopped by ${activeTerminationContext.retryStoppedBy || "non-permission-error"})`
          : ""
      }: ${error.message}`;
      try {
        mutateBackgroundAgentState(id, (current) =>
          current
            ? {
                ...current,
                phase: "stop_failed",
                stopPending: true,
                stopPendingReason: "process-termination",
                stopError: failureMessage,
              }
            : null,
        );
      } catch {
        /* the durable stopRequestedAt fence already blocks new turns */
      }
      throw new Error(failureMessage);
    }
    const stillAlive = waitForSignalledProcessesToExit(
      targets.filter((target) => target.retiredBeforeWait !== true),
    );
    postKill = readBackgroundAgentState(id) || postKill;
    if (stillAlive.length > 0) {
      return persistStopPending(postKill, "process-exit", {
        message:
          "Process termination is still pending; interaction recovery has not started",
      });
    }
    postKill = readBackgroundAgentState(id) || postKill;
  }

  if (recordedBackgroundProcessesAlive(postKill)) {
    return persistStopPending(postKill, "process-exit");
  }

  if (workerPidReused && !repairingUnconfirmedStop) {
    const lostMutation = mutateBackgroundAgentState(id, (current) =>
      current
        ? {
            ...current,
            status: "lost",
            endedAt: current.endedAt || Date.now(),
            lostReason: "pid-reused",
            phase: null,
            stopPending: false,
            stopPendingReason: null,
          }
        : null,
    );
    let lost = lostMutation.state || postKill;
    if (lost.sessionId) lost = recoverTerminalBackgroundInteractions(lost);
    return { ...lost, stopped: false };
  }

  let stopRecovery = null;
  try {
    stopRecovery = recoverStoppedInteractions(postKill).recovery;
  } catch (error) {
    const failed = mutateBackgroundAgentState(id, (current) =>
      current
        ? {
            ...current,
            phase: "stop_recovery_failed",
            interactionRecovery: {
              status: "failed",
              code: error?.code || "INTERACTION_RECOVERY_FAILED",
              message: error?.message || String(error),
              recoveredAt: Date.now(),
              turn: Number(current.turnCount || 0),
              workerGeneration: current.workerGeneration || null,
            },
            stopPending: true,
            stopPendingReason: "interaction-recovery",
          }
        : null,
    );
    return {
      ...(failed.state || postKill),
      stopped: false,
      stopPending: true,
      stopPendingReason: "interaction-recovery",
    };
  }

  // Build the terminal write from the freshest record under the lock. In
  // particular, never spread the pre-kill fence snapshot over a worker's
  // concurrently persisted process-tree termination confirmation.
  const terminal = mutateBackgroundAgentState(id, (current) =>
    current
      ? {
          ...current,
          status: "stopped",
          endedAt: current.endedAt || Date.now(),
          // `endedAt` belongs to the worker/session lifecycle and may predate
          // retirement of a detached child. Publish a distinct durable proof
          // only after every exact-owned process identity has been observed
          // non-executable above.
          stopCleanupConfirmedAt:
            backgroundAgentStopCleanupConfirmationTimestamp(current),
          stoppedByUser: true,
          lostReason: null,
          phase: null,
          pendingQuestion: null,
          transport: null,
          stopError: null,
          stopPending: false,
          stopPendingReason: null,
          processIdentityError: null,
          ...(stopRecovery ? { interactionRecovery: stopRecovery } : {}),
        }
      : null,
  );
  const written = terminal.state || state;
  return { ...written, stopped: written.status === "stopped" };
}

function activeWorktreeProcesses(state) {
  const active = [];
  if (
    Number.isInteger(Number(state?.pid)) &&
    Number(state.pid) > 0 &&
    isBackgroundProcessTreeExecutionAlive(state.pid, state.startedAt)
  ) {
    active.push("worker");
  }
  if (
    Number.isInteger(Number(state?.agentPid)) &&
    Number(state.agentPid) > 0 &&
    isBackgroundProcessTreeExecutionAlive(state.agentPid, state.agentStartedAt)
  ) {
    active.push("agent");
  }
  if (
    Number.isInteger(Number(state?.keeperPid)) &&
    Number(state.keeperPid) > 0 &&
    isBackgroundProcessTreeExecutionAlive(
      state.keeperPid,
      state.keeperStartedAt,
    )
  ) {
    active.push("keeper");
  }
  if (
    Number.isInteger(Number(state?.workerWrapperPid)) &&
    Number(state.workerWrapperPid) > 0 &&
    isBackgroundProcessTreeExecutionAlive(
      state.workerWrapperPid,
      state.startedAt,
    )
  ) {
    active.push("worker-wrapper");
  }
  if (
    Number.isInteger(Number(state?.keeperWrapperPid)) &&
    Number(state.keeperWrapperPid) > 0 &&
    isBackgroundProcessTreeExecutionAlive(
      state.keeperWrapperPid,
      state.keeperStartedAt,
    )
  ) {
    active.push("keeper-wrapper");
  }
  return active;
}

/**
 * Explicit background-record cleanup owns the worktree teardown. Normal
 * completion, kill, lost-worker reconciliation, attach and resume all retain
 * it so a later resume continues in the exact same isolated checkout.
 */
export function cleanupBackgroundAgentWorktree(state, options = {}) {
  const worktree = persistedWorktree(state);
  if (!worktree) return null;
  if (options.keepWorktree === true) {
    return {
      removed: false,
      kept: true,
      reason: "kept by explicit request",
      path: worktree.worktreePath,
    };
  }

  const blockers = [];
  if (state?.launchFinalizationUncertain === true) {
    blockers.push("background launch finalization is uncertain");
  }
  if (state?.turnLaunchFinalizationUncertain === true) {
    blockers.push("background turn launch finalization is uncertain");
  }
  if (state?.turnLaunchIntent) {
    blockers.push("background turn launch intent is unresolved");
  }
  const active = activeWorktreeProcesses(state);
  if (active.length) blockers.push(`active ${active.join("+")} process`);
  if (Number(state?.pendingApprovals || 0) > 0) {
    blockers.push("pending approval");
  }
  if (state?.pendingQuestion) blockers.push("pending user input");
  if (
    Number(state?.uncertainSideEffects || 0) > 0 ||
    state?.phase === "uncertain_side_effect" ||
    state?.phase === "uncertain-side-effect"
  ) {
    blockers.push("unfinished or uncertain side effect");
  }
  if (blockers.length) {
    throw new Error(
      `Refusing to clean background worktree "${worktree.worktreePath}": ${blockers.join(", ")}`,
    );
  }

  const worktreePath = canonicalPath(worktree.worktreePath);
  const shared = readdirSync(backgroundAgentsDir())
    .filter((name) => name.endsWith(".json") && !name.includes(".job."))
    .map((name) => name.slice(0, -5))
    .filter((id) => id !== state.id)
    .some((id) => {
      const { state: peer, error } = readBackgroundAgentStateResult(id);
      if (error) throw error;
      return [peer?.worktreePath, peer?.cwd].some(
        (directory) =>
          typeof directory === "string" &&
          directory &&
          isPathInside(worktreePath, canonicalPath(directory)),
      );
    });
  if (shared) {
    const error = new Error(
      "Another background session still references this worktree. Use --keep-worktree to remove only this record.",
    );
    error.code = "BACKGROUND_AGENT_WORKTREE_SHARED";
    throw error;
  }

  if (!existsSync(worktree.worktreePath)) {
    return {
      removed: false,
      kept: false,
      reason: "worktree path already missing",
      path: worktree.worktreePath,
    };
  }

  const result = finishAgentWorktree({
    ...worktree,
    path: worktree.worktreePath,
  });
  if (!result.removed) {
    throw new Error(
      `Refusing to remove background agent record while its worktree is kept (${result.reason}). ` +
        "Resolve or preserve the work first, or pass --keep-worktree to remove only the record.",
    );
  }
  return { ...result, path: worktree.worktreePath };
}

export function openBackgroundLogFile(id) {
  const fd = openSync(logPath(id), "a", 0o600);
  return { fd, close: () => closeSync(fd) };
}

export function removeJobFile(file) {
  rmSync(file, { force: true });
}
