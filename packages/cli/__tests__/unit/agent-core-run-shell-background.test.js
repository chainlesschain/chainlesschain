import "../helpers/test-model-egress.js";
import broker from "../../src/lib/process-execution-broker/index.js";
import { describe, it, expect, afterAll, afterEach, vi } from "vitest";
import {
  executeTool as executeToolWithoutGate,
  listBackgroundShellTasks,
  killAllBackgroundShellTasks,
  killAllBackgroundShellTasksSync,
  reapIdleBackgroundShellTasks,
  _backgroundProcessDeps,
  _runBackgroundTaskkill,
  _resolveShellTimeout,
  toolResultForModel,
} from "../../src/runtime/agent-core.js";

const ALLOWING_APPROVAL_GATE = Object.freeze({
  decide: async () => ({
    decision: "allow",
    via: "test-policy",
    policy: "autopilot",
  }),
});
const executeTool = (name, args, context = {}) =>
  executeToolWithoutGate(name, args, {
    approvalGate: ALLOWING_APPROVAL_GATE,
    ...context,
  });

// run_shell { run_in_background:true } + check_shell polling pair (Claude-Code
// style run_in_background + BashOutput). These exercise the real spawn path, so
// the commands are short, deterministic Node one-liners that work on any OS.

const NODE = process.execPath; // absolute path to the running node binary

const pendingTaskkillHelpers = new Set();
const originalBackgroundProcessRun = _backgroundProcessDeps.run;

function trackTaskkillHelper(child, closeFence) {
  if (child && typeof child.once === "function") {
    if (child.closed === true) return;
    const pending = { pid: child.pid ?? null };
    const close = () => pendingTaskkillHelpers.delete(pending);
    pendingTaskkillHelpers.add(pending);
    child.once("close", close);
    if (closeFence && typeof closeFence.then === "function") {
      Promise.resolve(closeFence).then(
        (result) => {
          if (result?.observed === true) close();
        },
        () => {},
      );
    }
    if (child.closed === true) close();
    return;
  }

  if (closeFence && typeof closeFence.then === "function") {
    const pending = { pid: null };
    pendingTaskkillHelpers.add(pending);
    Promise.resolve(closeFence).then(
      (result) => {
        if (result?.observed === true) pendingTaskkillHelpers.delete(pending);
      },
      () => {},
    );
  }
}

_backgroundProcessDeps.run = (command, args, options) => {
  if (
    command !== "taskkill" ||
    options?.origin !== "agent-core:background-taskkill"
  ) {
    return originalBackgroundProcessRun(command, args, options);
  }

  try {
    const child = originalBackgroundProcessRun(command, args, options);
    trackTaskkillHelper(child);
    return child;
  } catch (error) {
    trackTaskkillHelper(error?.spawnedProcess, error?.workspaceProcessClosed);
    throw error;
  }
};

describe("agent-core Windows taskkill process broker adapter", () => {
  it("routes async and sync tree kills with literal argv", () => {
    const originalRun = _backgroundProcessDeps.run;
    const originalRunSync = _backgroundProcessDeps.runSync;
    const run = vi.fn(() => ({ once: vi.fn() }));
    const runSync = vi.fn(() => ({ status: 0 }));
    _backgroundProcessDeps.run = run;
    _backgroundProcessDeps.runSync = runSync;

    try {
      _runBackgroundTaskkill(4242);
      _runBackgroundTaskkill(4242, { sync: true });

      const expectedOptions = expect.objectContaining({
        windowsHide: true,
        origin: "agent-core:background-taskkill",
        policy: "allow",
        scope: "agent-core",
      });
      expect(run).toHaveBeenCalledWith(
        "taskkill",
        ["/pid", "4242", "/T", "/F"],
        expectedOptions,
      );
      expect(runSync).toHaveBeenCalledWith(
        "taskkill",
        ["/pid", "4242", "/T", "/F"],
        expectedOptions,
      );
    } finally {
      _backgroundProcessDeps.run = originalRun;
      _backgroundProcessDeps.runSync = originalRunSync;
    }
  });
});

// Poll check_shell until the task leaves the "running" state or we give up.
// check_shell returns output incrementally (only what's new since the last
// poll, like Claude Code's BashOutput), so accumulate stdout/stderr across
// polls — the agent likewise retains earlier chunks in its message history.
async function pollUntilDone(taskId, { tries = 150, intervalMs = 20 } = {}) {
  let last;
  let stdout = "";
  let stderr = "";
  for (let i = 0; i < tries; i++) {
    last = await executeTool("check_shell", { task_id: taskId }, {});
    stdout += last.stdout || "";
    stderr += last.stderr || "";
    if (last.status !== "running" && !last.has_more_output) break;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return { ...last, stdout, stderr };
}

// Kill every background task and wait for the registry and Windows taskkill
// helper to settle before suite-level sandbox artifacts are removed.
async function drainAllTasks({ timeoutMs = 10000, intervalMs = 20 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let nextKillAt = Date.now() + 200;
  if (pendingTaskkillHelpers.size === 0) {
    killAllBackgroundShellTasks();
    nextKillAt = Date.now() + 200;
  }
  while (Date.now() < deadline) {
    const running = listBackgroundShellTasks().filter(
      (t) => t.status === "running",
    );
    if (running.length === 0 && pendingTaskkillHelpers.size === 0) return;
    if (
      running.length > 0 &&
      pendingTaskkillHelpers.size === 0 &&
      Date.now() >= nextKillAt
    ) {
      // Retry only after a prior taskkill helper has closed, avoiding a burst
      // of competing helpers while preserving recovery from a failed launch.
      killAllBackgroundShellTasks();
      nextKillAt = Date.now() + 200;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  const runningIds = listBackgroundShellTasks()
    .filter((task) => task.status === "running")
    .map((task) => task.id);
  const helperPids = [...pendingTaskkillHelpers].map(
    (helper) => helper.pid ?? "unknown",
  );
  throw new Error(
    `Background process cleanup timed out; running tasks: ${runningIds.join(", ") || "none"}; ` +
      `taskkill helpers awaiting close: ${helperPids.join(", ") || "none"}`,
  );
}

afterAll(async () => {
  try {
    await drainAllTasks();
  } finally {
    _backgroundProcessDeps.run = originalBackgroundProcessRun;
  }
});

describe("agent-core run_shell background + check_shell", () => {
  afterEach(async () => {
    await drainAllTasks();
  });

  it("drains a completed process without losing output beyond the first page", async () => {
    const start = await executeTool("run_shell", {
      command: `"${NODE}" -e "process.stdout.write('x'.repeat(70000)+'LATE_STDOUT_STACK');process.stderr.write('y'.repeat(70000)+'LATE_STDERR_STACK');process.exitCode=1"`,
      run_in_background: true,
    });
    expect(start.task_id).toBeTruthy();
    for (let i = 0; i < 250; i++) {
      if (
        listBackgroundShellTasks().find((task) => task.id === start.task_id)
          ?.status !== "running"
      )
        break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const first = await executeTool("check_shell", { task_id: start.task_id });
    // The model-facing cap must not discard text consumed by the cursor.
    const visible = JSON.parse(toolResultForModel("check_shell", first, []));
    expect(visible.stdout).toBe(first.stdout);
    expect(visible.stderr).toBe(first.stderr);
    expect(visible.has_more_output).toBe(true);
    expect(first.status).toBe("failed");
    expect(first.has_more_output).toBe(true);
    expect(first.next_check).toEqual({ task_id: start.task_id });
    const rest = await pollUntilDone(start.task_id);
    expect(first.stdout + rest.stdout).toBe(
      "x".repeat(70000) + "LATE_STDOUT_STACK",
    );
    expect(first.stderr + rest.stderr).toBe(
      "y".repeat(70000) + "LATE_STDERR_STACK",
    );
    expect(rest.has_more_output).toBe(false);
    expect(rest.exitCode).toBe(1);
  }, 15000);

  it("run_in_background returns a task_id immediately without blocking", async () => {
    const res = await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "setTimeout(()=>{},300)"`,
        run_in_background: true,
      },
      {},
    );
    expect(res.background).toBe(true);
    expect(typeof res.task_id).toBe("string");
    expect(res.task_id).toMatch(/^bg_/);
    expect(res.status).toBe("running");
    expect(res.error).toBeUndefined();
  });

  it("preserves late foreground error context with an explicit truncation flag", async () => {
    const result = await executeTool(
      "run_shell",
      {
        command: `"${NODE}" -e "process.stdout.write('x'.repeat(50000));process.stderr.write('y'.repeat(10000)+'\\nError: runner failed\\n    at worker.js:42:1');process.exitCode=1"`,
      },
      { nonBlockingShell: true },
    );
    expect(result.exitCode).toBe(1);
    expect(result.stdout_truncated).toBe(true);
    expect(result.stderr_truncated).toBe(true);
    expect(result.stderr_diagnostics).toContain("worker.js:42:1");
  });

  it.each([
    ["ENOENT", undefined],
    ["ERR_PROCESS_SANDBOX_BOUNDARY_UNSATISFIED", "deny"],
  ])(
    "reports the policy decision for %s after shell approval",
    async (code, decision) => {
      const failure = Object.assign(
        new Error("Executable could not be launched"),
        { code },
      );
      const exec = vi.spyOn(broker, "execSync").mockImplementation(() => {
        throw failure;
      });
      const spawn = vi.spyOn(broker, "spawnSync").mockImplementation(() => {
        throw failure;
      });
      try {
        const result = await executeTool("run_shell", {
          command: `${NODE} --version`,
        });
        expect(result).toMatchObject({ code, error: failure.message });
        expect(result.policy?.decision).toBe(decision);
      } finally {
        exec.mockRestore();
        spawn.mockRestore();
      }
    },
  );

  it("check_shell streams stdout and reports exit code 0 on completion", async () => {
    const start = await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "process.stdout.write('bg-out-marker')"`,
        run_in_background: true,
      },
      {},
    );
    const done = await pollUntilDone(start.task_id);
    expect(done.status).toBe("exited");
    expect(done.running).toBe(false);
    expect(done.exitCode).toBe(0);
    expect(done.stdout).toContain("bg-out-marker");
  });

  it("a non-zero exit is reported as status 'failed' with the exit code", async () => {
    const start = await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "process.exit(3)"`,
        run_in_background: true,
      },
      {},
    );
    const done = await pollUntilDone(start.task_id);
    expect(done.status).toBe("failed");
    expect(done.exitCode).toBe(3);
    expect(done.error).toBe("Background command exited with code 3");
  });

  it("check_shell incremental reads do not re-return consumed output", async () => {
    const start = await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "process.stdout.write('first-chunk')"`,
        run_in_background: true,
      },
      {},
    );
    const done = await pollUntilDone(start.task_id);
    expect(done.stdout).toContain("first-chunk");
    // A second poll after completion has already consumed the buffer.
    const again = await executeTool(
      "check_shell",
      { task_id: start.task_id },
      {},
    );
    expect(again.stdout).toBe("");
    expect(again.status).toBe("exited");
  });

  it("check_shell with an unknown task_id returns an error + task list", async () => {
    const res = await executeTool(
      "check_shell",
      { task_id: "bg_does_not_exist" },
      {},
    );
    expect(res.error).toMatch(/No background shell task/);
    expect(Array.isArray(res.tasks)).toBe(true);
  });

  it("check_shell with no task_id lists known background tasks", async () => {
    const start = await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "setTimeout(()=>{},300)"`,
        run_in_background: true,
      },
      {},
    );
    const res = await executeTool("check_shell", {}, {});
    expect(Array.isArray(res.tasks)).toBe(true);
    expect(res.tasks.some((t) => t.id === start.task_id)).toBe(true);
  });

  it("check_shell { kill:true } terminates a running task", async () => {
    const start = await executeTool(
      "run_shell",
      {
        // Long sleep so the kill lands while it is still running.
        command: `${NODE} -e "setTimeout(()=>{},10000)"`,
        run_in_background: true,
      },
      {},
    );
    const killRes = await executeTool(
      "check_shell",
      { task_id: start.task_id, kill: true },
      {},
    );
    expect(killRes.killed).toBe(true);
    // SIGTERM→'close' on a node child can exceed the default 3s poll
    // budget on a loaded CI runner (ubuntu shard 3/4, 2026-06-11) — give
    // the kill path a 10s ceiling; it resolves in ~100ms when unloaded.
    const done = await pollUntilDone(start.task_id, { tries: 500 });
    expect(done.running).toBe(false);
  });

  it("listBackgroundShellTasks reflects spawned tasks", async () => {
    const before = listBackgroundShellTasks().length;
    await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "setTimeout(()=>{},300)"`,
        run_in_background: true,
      },
      {},
    );
    expect(listBackgroundShellTasks().length).toBe(before + 1);
  });

  // P1-2 (terminal-context): the snapshot is shown to the model / rendered in
  // /tasks, so a secret embedded in the command must be redacted, and a running
  // task must surface its pid and be marked stoppable.
  it("redacts secrets in the command and surfaces pid + stoppable", async () => {
    const SECRET = "sk-abcdef0123456789abcdef0123456789abcdef01";
    const start = await executeTool(
      "run_shell",
      {
        // The token is a trailing argv the -e script ignores; the process stays
        // alive so we observe a running snapshot before afterEach drains it.
        command: `${NODE} -e "setTimeout(()=>{},60000)" ${SECRET}`,
        run_in_background: true,
      },
      {},
    );
    const snap = listBackgroundShellTasks().find((t) => t.id === start.task_id);
    expect(snap).toBeDefined();
    expect(snap.command).not.toContain(SECRET);
    expect(snap.command).toContain("[REDACTED]");
    expect(Number.isInteger(snap.pid) && snap.pid > 0).toBe(true);
    expect(snap.stoppable).toBe(true);
  });
});

describe("agent-core run_shell configurable foreground timeout", () => {
  it("lets a trusted harness enforce a bounded minimum", () => {
    expect(
      _resolveShellTimeout(15000, {
        CC_RUN_SHELL_MIN_TIMEOUT_MS: "60000",
      }),
    ).toBe(60000);
    expect(_resolveShellTimeout(15000, {})).toBe(15000);
    expect(
      _resolveShellTimeout(700000, {
        CC_RUN_SHELL_MIN_TIMEOUT_MS: "900000",
      }),
    ).toBe(600000);
  });

  it("a tiny timeout aborts a slow synchronous command", async () => {
    const res = await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "setTimeout(()=>{},2000)"`,
        timeout: 100,
      },
      {},
    );
    expect(res.error).toBeTruthy();
    expect(res.stdout).toBeUndefined();
  });

  it("default timeout still runs a fast synchronous command", async () => {
    const res = await executeTool(
      "run_shell",
      { command: `${NODE} -e "process.stdout.write('fast')"` },
      {},
    );
    expect(res.error).toBeUndefined();
    expect(res.stdout).toContain("fast");
  });

  it("keeps the event loop responsive for stream-host foreground commands", async () => {
    let heartbeatObserved = false;
    const heartbeat = setTimeout(() => {
      heartbeatObserved = true;
    }, 25);
    try {
      const res = await executeTool(
        "run_shell",
        {
          command: `${NODE} -e "setTimeout(()=>process.stdout.write('done'),150)"`,
        },
        { nonBlockingShell: true },
      );
      expect(res.error).toBeUndefined();
      expect(res.stdout).toContain("done");
      expect(heartbeatObserved).toBe(true);
    } finally {
      clearTimeout(heartbeat);
    }
  });
});

// killAllBackgroundShellTasks is the disposer the REPL exit (rl.on('close'))
// and headless completion (runAgentHeadless finally) call so a backgrounded
// dev server can't outlive the agent. This is its contract.
describe("agent-core killAllBackgroundShellTasks (REPL/headless teardown seam)", () => {
  afterEach(async () => {
    await drainAllTasks();
  });

  it("signals every running task and terminates the whole tree", async () => {
    const ids = [];
    for (let i = 0; i < 3; i++) {
      const r = await executeTool(
        "run_shell",
        {
          command: `${NODE} -e "setTimeout(()=>{},10000)"`,
          run_in_background: true,
        },
        {},
      );
      ids.push(r.task_id);
    }
    const killed = killAllBackgroundShellTasks();
    expect(killed).toBeGreaterThanOrEqual(3);
    // Each task's process tree actually dies (close → status leaves running).
    for (const id of ids) {
      const done = await pollUntilDone(id);
      expect(done.running).toBe(false);
    }
  });

  it("is a no-op (returns 0) once tasks have drained", async () => {
    // Spawn one, then drain it, then assert a second call signals nothing.
    await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "setTimeout(()=>{},10000)"`,
        run_in_background: true,
      },
      {},
    );
    await drainAllTasks();
    expect(killAllBackgroundShellTasks()).toBe(0);
  });
});

// killAllBackgroundShellTasksSync is the SIGNAL/exit-safe disposer: a Ctrl-C or
// SIGTERM terminates Node without unwinding the `finally` reaper, so orphan
// reclaim on those paths must be synchronous (no async spawn/taskkill that a
// dying process would cut off). The headless signal handler + the lazily-armed
// process 'exit' net both call it. This is its contract.
describe("agent-core killAllBackgroundShellTasksSync (signal/exit-safe teardown)", () => {
  afterEach(async () => {
    await drainAllTasks();
  });

  it("synchronously kills a running task's whole tree", async () => {
    const start = await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "setTimeout(()=>{},60000)"`,
        run_in_background: true,
      },
      {},
    );
    expect(start.status).toBe("running");
    // Synchronous call — returns without awaiting the process's 'close'.
    const killed = killAllBackgroundShellTasksSync();
    expect(killed).toBeGreaterThanOrEqual(1);
    // The process really dies: its 'close' event flips status off "running".
    for (let i = 0; i < 200; i++) {
      const t = listBackgroundShellTasks().find((x) => x.id === start.task_id);
      if (t && t.status !== "running") {
        expect(t.status).not.toBe("running");
        return;
      }
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("task survived a synchronous kill");
  });

  it("returns 0 when nothing is running", async () => {
    await drainAllTasks();
    expect(killAllBackgroundShellTasksSync()).toBe(0);
  });

  it("arms the process 'exit' reaper exactly once across background tasks", async () => {
    // Creating a background task lazily installs a single process 'exit' net so
    // an explicit process.exit() (serve shutdown, headless signal handler) can't
    // orphan it. It must be idempotent — no per-task listener leak.
    await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "setTimeout(()=>{},60000)"`,
        run_in_background: true,
      },
      {},
    );
    const afterFirst = process.listenerCount("exit");
    expect(afterFirst).toBeGreaterThanOrEqual(1);
    await executeTool(
      "run_shell",
      {
        command: `${NODE} -e "setTimeout(()=>{},60000)"`,
        run_in_background: true,
      },
      {},
    );
    expect(process.listenerCount("exit")).toBe(afterFirst);
  });
});

describe("reapIdleBackgroundShellTasks (memory-pressure reaping)", () => {
  afterEach(async () => {
    await drainAllTasks();
    delete process.env.CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP;
  });

  // A silent long-runner: stays "running", produces no output (so it counts as
  // idle the moment it starts when idleMs is 0).
  const silent = async () => {
    const r = await executeTool(
      "run_shell",
      {
        command: `"${NODE}" -e "setTimeout(()=>{},60000)"`,
        run_in_background: true,
      },
      {},
    );
    expect(r.status).toBe("running");
    return r.task_id;
  };
  const lowMem = { freemem: () => 5, totalmem: () => 100 }; // 5% free = pressure
  const okMem = { freemem: () => 80, totalmem: () => 100 }; // 80% free = healthy

  it("reaps an idle running task under memory pressure", async () => {
    const id = await silent();
    const reaped = reapIdleBackgroundShellTasks({ ...lowMem, idleMs: 0 });
    expect(reaped).toContain(id);
    const task = listBackgroundShellTasks().find((t) => t.id === id);
    expect(task.status).toBe("reaped");
  });

  it("does NOT reap when memory is healthy (no pressure)", async () => {
    const id = await silent();
    expect(reapIdleBackgroundShellTasks({ ...okMem, idleMs: 0 })).toEqual([]);
    expect(listBackgroundShellTasks().find((t) => t.id === id).status).toBe(
      "running",
    );
  });

  it("does NOT reap a task still inside the idle window", async () => {
    const id = await silent();
    // 60s idle window, task just started → not yet idle even under pressure.
    expect(reapIdleBackgroundShellTasks({ ...lowMem, idleMs: 60000 })).toEqual(
      [],
    );
    expect(listBackgroundShellTasks().find((t) => t.id === id).status).toBe(
      "running",
    );
  });

  it("is disabled by CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1", async () => {
    const id = await silent();
    process.env.CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP = "1";
    expect(reapIdleBackgroundShellTasks({ ...lowMem, idleMs: 0 })).toEqual([]);
    expect(listBackgroundShellTasks().find((t) => t.id === id).status).toBe(
      "running",
    );
  });
});
