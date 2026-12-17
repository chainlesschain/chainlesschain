import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  launchLogged,
  captureOwnedProcessTree,
  requireSuccess,
  stopOwned,
  withinDeadline,
  windowsBatchInvocation,
  preserveFailureDuringCleanup,
  capturePosixCleanupDiagnostic,
} from "../lib/verify01-diagnostic-process.mjs";

test("cleanup uncertainty preserves the original host failure and does not retry cleanup", async () => {
  const primary = new Error("CLI ACL timeout-traversal");
  let calls = 0;
  await assert.rejects(
    preserveFailureDuringCleanup(
      async () => {
        throw primary;
      },
      async () => {
        calls++;
        throw new Error("identity snapshot timeout");
      },
    ),
    (error) =>
      error === primary &&
      error.message === "CLI ACL timeout-traversal" &&
      error.cleanupFailure === "identity snapshot timeout" &&
      error.cleanupUnconfirmed === true,
  );
  assert.equal(calls, 1);
  await assert.rejects(
    preserveFailureDuringCleanup(
      async () => "success",
      async () => {
        throw new Error("owned tree remains");
      },
    ),
    (error) =>
      error.cleanupUnconfirmed && error.message === "owned tree remains",
  );
  assert.equal(
    await preserveFailureDuringCleanup(
      async () => "success",
      async () => {},
    ),
    "success",
  );
});

function root(t) {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "cc-diagnostic-process-"),
  );
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test(
  "Windows cleanup records executable identity without copying command-line secrets",
  { skip: process.platform !== "win32", timeout: 30000 },
  async (t) => {
    const directory = root(t);
    const privateMarker = "private-command-argument-do-not-record";
    const handle = launchLogged(
      process.execPath,
      ["-e", "setInterval(() => {}, 1000)", privateMarker],
      { logFile: path.join(directory, "executable-identity.log") },
    );
    try {
      captureOwnedProcessTree(handle);
      const owner = handle.cleanupEvidence.owned.find(
        (entry) => entry.pid === handle.child.pid,
      );
      assert.ok(owner);
      assert.equal(
        path.basename(owner.executablePath).toLowerCase(),
        path.basename(process.execPath).toLowerCase(),
      );
      assert.match(owner.created, /^\d+$/u);
      assert.equal(Object.hasOwn(owner, "commandLine"), false);
      assert.equal(Object.hasOwn(owner, "commandLineDigest"), false);
      assert.equal(
        fs
          .readFileSync(`${handle.logFile}.cleanup.json`, "utf8")
          .includes(privateMarker),
        false,
      );
    } finally {
      await stopOwned(handle, { requireRunningOwner: true });
    }
    assert.equal(handle.cleanupEvidence.confirmed, true);
  },
);

for (const budgetMs of [-1, 100])
  test(
    `bounded Windows cleanup (${budgetMs}ms) does not kill an unverified child or retain its event-loop reference`,
    { skip: process.platform !== "win32" },
    async (t) => {
      const directory = root(t);
      const handle = launchLogged(
        process.execPath,
        ["-e", "setTimeout(() => {}, 1500)"],
        {
          cwd: directory,
          env: process.env,
          logFile: path.join(directory, "budget.log"),
        },
      );
      let unreferenced = false;
      const unref = handle.child.unref.bind(handle.child);
      handle.child.unref = () => {
        unreferenced = true;
        return unref();
      };
      await assert.rejects(
        stopOwned(handle, {
          requireRunningOwner: true,
          cleanupDeadline: Date.now() + budgetMs,
        }),
        (error) =>
          error.cleanupUnconfirmed &&
          /deadline exceeded|ETIMEDOUT/u.test(error.message),
      );
      assert.equal(unreferenced, true);
      assert.equal(handle.cleanupEvidence.confirmed, false);
      assert.equal(handle.cleanupEvidence.taskkill, null);
      const exit = await withinDeadline(
        handle.done,
        Date.now() + 10000,
        "self-expiring test child",
      );
      assert.equal(exit.code, 0);
    },
  );

test("actual child preserves arguments with spaces and drains logs", async (t) => {
  const directory = root(t);
  const logFile = path.join(directory, "child.log");
  const handle = launchLogged(
    process.execPath,
    [
      "-e",
      "console.log(JSON.stringify(process.argv.slice(1)))",
      "a path with spaces",
    ],
    { logFile },
  );
  await requireSuccess(handle, Date.now() + 10000, "echo");
  assert.equal(handle.closed, true);
  assert.deepEqual(JSON.parse(fs.readFileSync(logFile, "utf8")), [
    "a path with spaces",
  ]);
});

test("deadline kills an actual long-running child and requires exit acknowledgement", async (t) => {
  const directory = root(t);
  const handle = launchLogged(
    process.execPath,
    ["-e", "setInterval(()=>{},1000)"],
    { logFile: path.join(directory, "wait.log") },
  );
  t.after(() => stopOwned(handle));
  await assert.rejects(
    requireSuccess(handle, Date.now() + 500, "hanging child"),
    /deadline exceeded/u,
  );
  assert.equal(handle.closed, true);
  assert.throws(() => process.kill(handle.child.pid, 0), { code: "ESRCH" });
});

test("nonzero exit and unavailable executable cannot become success", async (t) => {
  const directory = root(t);
  const failed = launchLogged(process.execPath, ["-e", "process.exit(7)"], {
    logFile: path.join(directory, "failed.log"),
  });
  await assert.rejects(
    requireSuccess(failed, Date.now() + 10000, "failing child"),
    /exited 7/u,
  );
  const missing = launchLogged(path.join(directory, "missing-executable"), [], {
    logFile: path.join(directory, "missing.log"),
  });
  await assert.rejects(
    requireSuccess(missing, Date.now() + 10000, "missing child"),
    { code: "ENOENT" },
  );
});

// Embedded in the node -e leaders below. The reader polls for this path.
function publishFixturePid(file, pid, write = fs.writeFileSync) {
  const pending = file + ".tmp";
  write(pending, String(pid), { flag: "wx", mode: 0o600 });
  fs.renameSync(pending, file);
}

function readFixturePid(file) {
  const text = fs.readFileSync(file, "utf8");
  const pid = Number(text);
  // Number("") is zero. On POSIX kill(0, 0) probes the caller's own group.
  assert.ok(
    Number.isSafeInteger(pid) &&
      pid > 0 &&
      pid <= 2147483647 &&
      String(pid) === text,
    "Invalid fixture PID",
  );
  return pid;
}

test("PID readiness stays hidden between file creation and the first byte", (t) => {
  const file = path.join(root(t), "descendant.pid");
  publishFixturePid(file, process.pid, (target, data) => {
    const fd = fs.openSync(target, "wx");
    try {
      assert.equal(fs.existsSync(file), false);
      fs.writeFileSync(fd, data);
    } finally {
      fs.closeSync(fd);
    }
  });
  assert.equal(readFixturePid(file), process.pid);
});

test("PID readiness rejects empty and noncanonical IDs before signal zero", (t) => {
  const file = path.join(root(t), "descendant.pid");
  for (const text of [
    "",
    " ",
    "0",
    "-1",
    "+1",
    "01",
    "1\n",
    "1.5",
    "1e3",
    "2147483648",
  ]) {
    fs.writeFileSync(file, text);
    assert.throws(() => readFixturePid(file), /Invalid fixture PID/u);
  }
});

test("owned cleanup terminates an actual descendant process", async (t) => {
  const directory = root(t);
  const pidFile = path.join(directory, "descendant.pid");
  const program = `${publishFixturePid}
    const cp=require('node:child_process'), fs=require('node:fs');
    const c=cp.spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});
    publishFixturePid(process.argv[1], c.pid);
    setInterval(()=>{},1000);`;
  const handle = launchLogged(process.execPath, ["-e", program, pidFile], {
    logFile: path.join(directory, "tree.log"),
  });
  t.after(() => stopOwned(handle));
  const deadline = Date.now() + 10000;
  while (!fs.existsSync(pidFile)) {
    assert.ok(
      Date.now() < deadline && !handle.closed,
      "descendant did not start",
    );
    await delay(50);
  }
  const pid = readFixturePid(pidFile);
  process.kill(pid, 0);
  const beforeCleanup =
    process.platform === "win32"
      ? null
      : capturePosixCleanupDiagnostic(pid, handle.child.pid);
  await stopOwned(handle);
  if (process.platform === "win32") {
    const evidence = JSON.parse(
      fs.readFileSync(`${handle.logFile}.cleanup.json`, "utf8"),
    );
    assert.equal(evidence.confirmed, true);
    assert.ok(evidence.owned.some((entry) => entry.pid === handle.child.pid));
    assert.ok(evidence.owned.some((entry) => entry.pid === pid));
    assert.deepEqual(evidence.remaining, []);
    assert.equal(typeof evidence.taskkill.stdout, "string");
    assert.equal(typeof evidence.taskkill.stderr, "string");
    assert.equal(evidence.taskkill.displayEncoding, "utf8-lossy");
    for (const stream of ["stdout", "stderr"]) {
      assert.equal(
        Buffer.from(evidence.taskkill[`${stream}Base64`], "base64").toString(
          "utf8",
        ),
        evidence.taskkill[stream],
      );
    }
  }
  // POSIX may briefly retain an orphan zombie until the OS reaper runs.
  let alive = true;
  // Windows identity snapshots can consume the readiness deadline above.
  // Start the post-cleanup probe budget here so it always checks the process.
  const reapingDeadline = Date.now() + 10000;
  while (alive && Date.now() < reapingDeadline) {
    try {
      process.kill(pid, 0);
      await delay(50);
    } catch (error) {
      assert.equal(error.code, "ESRCH");
      alive = false;
    }
  }
  if (alive && process.platform !== "win32") {
    try {
      const diagnostic = JSON.stringify({
        kind: "verify01-owned-descendant-survivor/v1",
        beforeCleanup,
        afterCleanup: capturePosixCleanupDiagnostic(pid, handle.child.pid),
      });
      if (Buffer.byteLength(diagnostic) <= 4096)
        process.stderr.write(`${diagnostic}\n`);
    } catch {
      // Diagnostic capture/output cannot replace the original survivor failure.
    }
  }
  assert.equal(alive, false, "owned descendant survived cleanup");
});

test("POSIX survivor diagnostics capture only bounded process state and signal-zero observations", () => {
  const probes = [];
  const evidence = capturePosixCleanupDiagnostic(123, 100, {
    runPs(command, args, options) {
      assert.equal(command, "/bin/ps");
      assert.deepEqual(args, [
        "-p",
        "123",
        "-o",
        "pid=,ppid=,pgid=,stat=,lstart=",
      ]);
      assert.equal(options.timeout, 1000);
      assert.equal(options.maxBuffer, 2048);
      assert.equal(options.shell, false);
      assert.deepEqual(options.env, { PATH: "/usr/bin:/bin", LC_ALL: "C" });
      return {
        status: 0,
        stdout: "123 1 100 Z Mon Nov 9 07:21:16 2026\n",
        stderr: "secret-command --token=private",
        commandLine: "private",
      };
    },
    probe(target) {
      probes.push(target);
      if (target < 0)
        throw Object.assign(new Error("private-path"), { code: "ESRCH" });
    },
  });
  assert.deepEqual(probes, [123, -100]);
  assert.equal(evidence.snapshot.state, "Z");
  assert.equal(
    evidence.snapshot.startResolution,
    "POSIX-lstart-seconds-not-unique-identity",
  );
  assert.equal(evidence.pidProbe.signal, 0);
  assert.equal(evidence.groupProbe.errno, "ESRCH");
  assert.ok(Buffer.byteLength(JSON.stringify(evidence)) < 1024);
  assert.doesNotMatch(
    JSON.stringify(evidence),
    /private|secret-command|commandLine|stderr/,
  );
});

test("POSIX survivor receipts separate live, zombie, escaped group, and changed start evidence", () => {
  const snapshot = (state, groupPid, started, groupPresent = true) =>
    capturePosixCleanupDiagnostic(123, 100, {
      runPs: () => ({
        status: 0,
        stdout: `123 1 ${groupPid} ${state} ${started}\n`,
      }),
      probe(target) {
        if (target < 0 && !groupPresent)
          throw Object.assign(new Error("private diagnostic path"), {
            code: "ESRCH",
          });
      },
    });
  const initial = snapshot("S", 100, "Mon Nov 9 07:21:16 2026");
  const live = snapshot("R", 100, "Mon Nov 9 07:21:16 2026");
  const zombie = snapshot("Z", 100, "Mon Nov 9 07:21:16 2026", false);
  const escaped = snapshot("S", 200, "Mon Nov 9 07:21:16 2026", false);
  const changedStart = snapshot("S", 100, "Mon Nov 9 07:21:17 2026");

  assert.equal(
    initial.snapshot.startResolution,
    "POSIX-lstart-seconds-not-unique-identity",
  );
  assert.equal(live.snapshot.state, "R");
  assert.equal(live.snapshot.started, initial.snapshot.started);
  assert.equal(live.snapshot.groupPid, live.expectedGroupPid);
  assert.equal(live.pidProbe.result, "success");
  assert.equal(live.groupProbe.result, "success");

  // A positive PID probe can still succeed for a zombie. It cannot turn the
  // original survivor assertion into a passing result.
  assert.equal(zombie.snapshot.state, "Z");
  assert.equal(zombie.pidProbe.result, "success");
  assert.equal(zombie.groupProbe.errno, "ESRCH");

  assert.equal(escaped.snapshot.groupPid, 200);
  assert.notEqual(escaped.snapshot.groupPid, escaped.expectedGroupPid);
  assert.equal(escaped.snapshot.state, "S");
  assert.equal(escaped.pidProbe.result, "success");
  assert.equal(escaped.groupProbe.errno, "ESRCH");

  // Different start seconds prove a changed observed process. Equal seconds
  // alone cannot rule out reuse, because ps lstart has only second resolution.
  assert.notEqual(changedStart.snapshot.started, initial.snapshot.started);
  assert.equal(
    changedStart.snapshot.startResolution,
    "POSIX-lstart-seconds-not-unique-identity",
  );
  assert.equal(
    live.snapshot.startResolution,
    "POSIX-lstart-seconds-not-unique-identity",
  );
  for (const receipt of [initial, live, zombie, escaped, changedStart]) {
    assert.ok(Buffer.byteLength(JSON.stringify(receipt)) < 1024);
    assert.doesNotMatch(JSON.stringify(receipt), /private diagnostic path/);
  }
});

test("POSIX survivor diagnostics reject oversized, malformed, multiple, or wrong-identity ps rows without disclosure", () => {
  for (const stdout of [
    "private".repeat(400),
    "123 1 100 S Mon Nov 9 07:21:16 2026 /private/command --token=secret",
    "124 1 100 S Mon Nov 9 07:21:16 2026",
    "123 1 100 S Mon Nov 9 07:21:16 2026\n124 1 100 S Mon Nov 9 07:21:16 2026",
  ]) {
    const evidence = capturePosixCleanupDiagnostic(123, 100, {
      runPs: () => ({ status: 0, stdout }),
      probe: () => {},
    });
    assert.equal(evidence.snapshot.available, false);
    assert.ok(Buffer.byteLength(JSON.stringify(evidence)) < 1024);
    assert.doesNotMatch(JSON.stringify(evidence), /private|secret/);
  }
});

test("POSIX survivor diagnostic failures cannot throw or expose error messages", () => {
  const error = Object.assign(new Error("secret-command private-path"), {
    code: "PRIVATE_TOKEN",
  });
  const evidence = capturePosixCleanupDiagnostic(123, 100, {
    runPs: () => {
      throw error;
    },
    probe: () => {
      throw error;
    },
  });
  assert.equal(evidence.snapshot.available, false);
  assert.equal(evidence.snapshot.errno, "UNKNOWN");
  assert.equal(evidence.pidProbe.errno, "UNKNOWN");
  assert.doesNotMatch(
    JSON.stringify(evidence),
    /secret-command|private-path|PRIVATE_TOKEN/,
  );
  const changingCode = Object.defineProperty({}, "code", {
    get() {
      this.reads = (this.reads || 0) + 1;
      return this.reads === 1 ? "ESRCH" : "PRIVATE_TOKEN";
    },
  });
  const changingEvidence = capturePosixCleanupDiagnostic(123, 100, {
    runPs: () => ({ status: 1, stdout: "" }),
    probe: () => {
      throw changingCode;
    },
  });
  assert.equal(changingEvidence.pidProbe.errno, "ESRCH");
  assert.equal(changingEvidence.groupProbe.errno, "UNKNOWN");
  assert.doesNotMatch(JSON.stringify(changingEvidence), /PRIVATE_TOKEN/);
  for (const pid of [0, -1, NaN, 2147483648]) {
    assert.deepEqual(
      capturePosixCleanupDiagnostic(pid, 100, {
        runPs: () => assert.fail("invalid PID must not invoke ps"),
        probe: () => assert.fail("invalid PID must not be probed"),
      }),
      { available: false, reason: "invalid-process-id" },
    );
  }
});

test("POSIX survivor diagnostics distinguish absent processes and bounded ps failures", () => {
  const absent = capturePosixCleanupDiagnostic(123, 100, {
    runPs: () => ({ status: 1, stdout: "", stderr: "private" }),
    probe: () => {
      throw Object.assign(new Error("private"), { code: "ESRCH" });
    },
  });
  assert.deepEqual(absent.snapshot, { available: true, present: false });
  for (const code of ["ETIMEDOUT", "ENOBUFS"]) {
    const evidence = capturePosixCleanupDiagnostic(123, 100, {
      runPs: () => ({ error: { code, message: "private" }, stdout: "private" }),
      probe: () => {},
    });
    assert.equal(evidence.snapshot.errno, code);
    assert.doesNotMatch(JSON.stringify(evidence), /private/);
  }
});

test("Windows batch quoting rejects expansion and command injection", () => {
  assert.deepEqual(
    windowsBatchInvocation("C:\\with space\\gradlew.bat", [
      "test",
      "-Dpath=C:\\a b",
    ]).args,
    [
      "/d",
      "/s",
      "/c",
      '""C:\\with space\\gradlew.bat" "test" "-Dpath=C:\\a b""',
    ],
  );
  for (const value of [
    "%PATH%",
    "!VAR!",
    "x&whoami",
    "x|y",
    'x"y',
    "x\ny",
    "a^b",
  ])
    assert.throws(
      () => windowsBatchInvocation("gradlew.bat", [value]),
      /Unsafe/u,
    );
});

test(
  "POSIX confirms group disappearance after leader exits and descendant ignores TERM",
  { skip: process.platform === "win32", timeout: 25000 },
  async (t) => {
    const directory = root(t);
    const pidFile = path.join(directory, "orphan.pid");
    const descendant = `process.on('SIGTERM',()=>{});setInterval(()=>{},1000);process.send(process.pid);`;
    const leader = `const cp=require('node:child_process'),fs=require('node:fs');const c=cp.spawn(process.execPath,['-e',process.argv[2]],{stdio:['ignore','ignore','ignore','ipc']});c.once('message',pid=>{fs.writeFileSync(process.argv[1],String(pid));c.disconnect();c.unref();process.exit(0)});`;
    const handle = launchLogged(
      process.execPath,
      ["-e", leader, pidFile, descendant],
      {
        logFile: path.join(directory, "departed-leader.log"),
      },
    );
    t.after(() => stopOwned(handle));
    assert.deepEqual(
      await withinDeadline(handle.done, Date.now() + 10000, "leader exit"),
      { code: 0, signal: null },
    );
    const pid = Number(fs.readFileSync(pidFile, "utf8"));
    process.kill(pid, 0);
    process.kill(-handle.child.pid, 0);
    await stopOwned(handle, { requireRunningOwner: true });
    assert.throws(() => process.kill(-handle.child.pid, 0), { code: "ESRCH" });
    assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
    assert.equal(handle.cleanupConfirmed, true);
    // A later finally must not signal a numeric group ID after releasing it.
    await stopOwned(handle, { requireRunningOwner: true });
  },
);

test(
  "POSIX transient EPERM probe retains ownership until actual disappearance",
  { skip: process.platform === "win32", timeout: 15000 },
  async (t) => {
    const directory = root(t);
    const handle = launchLogged(
      process.execPath,
      ["-e", "setInterval(()=>{},1000)"],
      { logFile: path.join(directory, "probe-denied.log") },
    );
    const nativeKill = process.kill;
    let denied = false;
    process.kill = function (pid, signal) {
      if (pid === -handle.child.pid && signal === 0 && !denied) {
        denied = true;
        throw Object.assign(new Error("transient denied group probe"), {
          code: "EPERM",
        });
      }
      return nativeKill.call(process, pid, signal);
    };
    try {
      await stopOwned(handle);
      assert.equal(denied, true);
      assert.equal(handle.cleanupConfirmed, true);
      assert.throws(() => nativeKill(-handle.child.pid, 0), { code: "ESRCH" });
    } finally {
      process.kill = nativeKill;
      if (!handle.closed) handle.child.kill("SIGKILL");
      await handle.done;
    }
  },
);

test(
  "POSIX persistent EPERM probes cannot fabricate cleanup confirmation",
  { skip: process.platform === "win32", timeout: 25000 },
  async (t) => {
    const directory = root(t);
    const readyFile = path.join(directory, "ready");
    const handle = launchLogged(
      process.execPath,
      [
        "-e",
        "process.on('SIGTERM',()=>{});require('node:fs').writeFileSync(process.argv[1],'ready');setInterval(()=>{},1000)",
        readyFile,
      ],
      { logFile: path.join(directory, "probe-persistent.log") },
    );
    while (!fs.existsSync(readyFile)) await delay(25);
    const nativeKill = process.kill;
    process.kill = function (pid, signal) {
      if (pid === -handle.child.pid && signal === 0)
        throw Object.assign(new Error("persistent denied group probe"), {
          code: "EPERM",
        });
      return nativeKill.call(process, pid, signal);
    };
    try {
      await assert.rejects(stopOwned(handle), {
        code: "CC_DIAGNOSTIC_CLEANUP_UNCONFIRMED",
      });
      assert.notEqual(handle.cleanupConfirmed, true);
      const evidence = JSON.parse(
        fs.readFileSync(`${handle.logFile}.cleanup.json`, "utf8"),
      );
      assert.equal(evidence.confirmed, false);
      assert.deepEqual(evidence.signals, ["SIGTERM", "SIGKILL"]);
      assert.match(evidence.error, /still exists/u);
      assert.throws(() => nativeKill(-handle.child.pid, 0), { code: "ESRCH" });
    } finally {
      process.kill = nativeKill;
      if (!handle.closed) handle.child.kill("SIGKILL");
      await handle.done;
    }
  },
);

test(
  "Windows refuses long-host cleanup after its owner exits with a live descendant",
  { skip: process.platform !== "win32", timeout: 20000 },
  async (t) => {
    const directory = root(t);
    const pidFile = path.join(directory, "orphan.pid");
    const stopFile = path.join(directory, "stop-fixture");
    const descendant = `const fs=require('node:fs');setInterval(()=>{if(fs.existsSync(process.argv[1]))process.exit(0)},50);setTimeout(()=>process.exit(0),15000);process.send(process.pid);`;
    const leader = `const cp=require('node:child_process'),fs=require('node:fs');const c=cp.spawn(process.execPath,['-e',process.argv[3],process.argv[2]],{windowsHide:true,detached:true,stdio:['ignore','ignore','ignore','ipc']});c.once('message',pid=>{fs.writeFileSync(process.argv[1],String(pid));c.disconnect();c.unref();process.exit(0)});`;
    const handle = launchLogged(
      process.execPath,
      ["-e", leader, pidFile, stopFile, descendant],
      {
        logFile: path.join(directory, "departed-leader.log"),
      },
    );
    try {
      await withinDeadline(handle.done, Date.now() + 10000, "leader exit");
      const pid = Number(fs.readFileSync(pidFile, "utf8"));
      process.kill(pid, 0);
      await assert.rejects(stopOwned(handle, { requireRunningOwner: true }), {
        code: "CC_DIAGNOSTIC_CLEANUP_UNCONFIRMED",
      });
      assert.notEqual(handle.cleanupConfirmed, true);
      process.kill(pid, 0); // Refusal is not fabricated cleanup.
      // The test peer has its own cooperative shutdown channel; production
      // cleanup must not infer durable ownership from this recorded PID.
      fs.writeFileSync(stopFile, "stop");
      const deadline = Date.now() + 5000;
      while (true) {
        try {
          process.kill(pid, 0);
        } catch (error) {
          assert.equal(error.code, "ESRCH");
          break;
        }
        assert.ok(
          Date.now() < deadline,
          "fixture did not acknowledge shutdown",
        );
        await delay(50);
      }
    } finally {
      fs.writeFileSync(stopFile, "stop");
    }
  },
);

test(
  "Windows refuses failed termination and discovers a descendant born after the initial snapshot",
  { skip: process.platform !== "win32", timeout: 40000 },
  async (t) => {
    const directory = root(t);
    // Use an actual harmless Windows executable to inject a tool failure. The
    // process snapshots and surviving child are real; no output is treated as
    // a substitute for querying the OS.
    fs.copyFileSync(
      path.join(process.env.SystemRoot, "System32", "where.exe"),
      path.join(directory, "taskkill.exe"),
    );
    const logFile = path.join(directory, "survivor.log");
    const pidFile = path.join(directory, "late-child.pid");
    const stopFile = path.join(directory, "stop-fixture");
    const descendant = `const fs=require('node:fs');setInterval(()=>{if(fs.existsSync(process.argv[1]))process.exit(0)},50);setTimeout(()=>process.exit(0),30000);`;
    const leader = `const cp=require('node:child_process'),fs=require('node:fs');let started=false;setInterval(()=>{if(fs.existsSync(process.argv[3]))process.exit(0);if(!started&&fs.existsSync(process.argv[1])){started=true;const c=cp.spawn(process.execPath,['-e',process.argv[4],process.argv[3]],{windowsHide:true,stdio:'ignore'});fs.writeFileSync(process.argv[2],String(c.pid))}},25);setTimeout(()=>process.exit(0),30000);`;
    const handle = launchLogged(
      process.execPath,
      ["-e", leader, `${logFile}.cleanup.json`, pidFile, stopFile, descendant],
      { logFile },
    );
    const originalPath = process.env.PATH;
    try {
      process.env.PATH = `${directory}${path.delimiter}${originalPath}`;
      await assert.rejects(stopOwned(handle, { requireRunningOwner: true }), {
        code: "CC_DIAGNOSTIC_CLEANUP_UNCONFIRMED",
      });
      process.kill(handle.child.pid, 0);
      const evidence = JSON.parse(
        fs.readFileSync(`${handle.logFile}.cleanup.json`, "utf8"),
      );
      assert.equal(evidence.confirmed, false);
      assert.notEqual(evidence.taskkill.status, 0);
      assert.equal(typeof evidence.taskkill.stderr, "string");
      assert.equal(typeof evidence.taskkill.stdout, "string");
      assert.ok(
        evidence.remaining.some((entry) => entry.pid === handle.child.pid),
      );
      const latePid = Number(fs.readFileSync(pidFile, "utf8"));
      process.kill(latePid, 0);
      assert.ok(evidence.remaining.some((entry) => entry.pid === latePid));
    } finally {
      process.env.PATH = originalPath;
      fs.writeFileSync(stopFile, "stop");
      await withinDeadline(handle.done, Date.now() + 10000, "fixture shutdown");
    }
  },
);

test(
  "actual Windows batch command handles spaced paths",
  { skip: process.platform !== "win32" },
  async (t) => {
    const directory = root(t);
    const command = path.join(directory, "with space.cmd");
    fs.writeFileSync(command, "@echo off\r\necho %~1\r\n");
    const logFile = path.join(directory, "batch.log");
    await requireSuccess(
      launchLogged(command, ["hello world"], { logFile }),
      Date.now() + 10000,
      "batch",
    );
    assert.equal(fs.readFileSync(logFile, "utf8").trim(), "hello world");
  },
);

test(
  "graceful request waits for an actual child tree to exit normally",
  { timeout: 30000 },
  async (t) => {
    const directory = root(t);
    const stopFile = path.join(directory, "stop");
    const pidFile = path.join(directory, "child.pid");
    const descendant = `const fs=require('node:fs');setInterval(()=>{if(fs.existsSync(process.argv[1]))process.exit(0)},25);`;
    const leader = `${publishFixturePid}
      const cp=require('node:child_process'),fs=require('node:fs');
      const c=cp.spawn(process.execPath,['-e',process.argv[3],process.argv[1]],{windowsHide:true,stdio:'ignore'});
      publishFixturePid(process.argv[2], c.pid);
      c.once('exit',()=>process.exit(0));`;
    const handle = launchLogged(
      process.execPath,
      ["-e", leader, stopFile, pidFile, descendant],
      { logFile: path.join(directory, "graceful.log") },
    );
    t.after(() => stopOwned(handle));
    while (!fs.existsSync(pidFile)) await delay(25);
    const pid = readFixturePid(pidFile);
    captureOwnedProcessTree(handle);
    await stopOwned(handle, {
      requireRunningOwner: true,
      gracefulDeadline: Date.now() + 15000,
      gracefulStop: async () => {
        fs.writeFileSync(stopFile, "stop");
      },
    });
    assert.deepEqual(await handle.done, { code: 0, signal: null });
    assert.equal(handle.cleanupConfirmed, true);
    assert.equal(handle.cleanupEvidence.graceful.acknowledged, true);
    const saved = JSON.parse(
      fs.readFileSync(`${handle.logFile}.cleanup.json`, "utf8"),
    );
    assert.equal(saved.confirmed, true);
    assert.equal(saved.graceful.acknowledged, true);
    assert.deepEqual(saved.ownerExit, { code: 0, signal: null });
    if (process.platform !== "win32") {
      assert.equal(saved.groupPid, handle.child.pid);
      assert.deepEqual(saved.signals, []);
    }
    if (process.platform === "win32")
      assert.equal(handle.cleanupEvidence.taskkill, null);
    assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
  },
);

test(
  "an acknowledged graceful request is not proof of exit and falls back to termination",
  { timeout: 30000 },
  async (t) => {
    const directory = root(t);
    const handle = launchLogged(
      process.execPath,
      ["-e", "setInterval(()=>{},1000)"],
      { logFile: path.join(directory, "no-exit.log") },
    );
    t.after(() => stopOwned(handle));
    captureOwnedProcessTree(handle);
    await stopOwned(handle, {
      requireRunningOwner: true,
      gracefulDeadline:
        Date.now() + (process.platform === "win32" ? 6000 : 150),
      gracefulStop: async () => {},
    });
    assert.equal(handle.cleanupEvidence.graceful.acknowledged, true);
    assert.equal(handle.cleanupConfirmed, true);
    assert.notDeepEqual(await handle.done, { code: 0, signal: null });
    if (process.platform === "win32")
      assert.ok(handle.cleanupEvidence.taskkill);
    assert.throws(() => process.kill(handle.child.pid, 0), { code: "ESRCH" });
  },
);

test(
  "Windows identity preparation refuses a departed owner and preserves failure evidence",
  { skip: process.platform !== "win32" },
  async (t) => {
    const directory = root(t);
    const handle = launchLogged(process.execPath, ["-e", "process.exit(0)"], {
      logFile: path.join(directory, "departed-before-capture.log"),
    });
    await handle.done;
    assert.throws(() => captureOwnedProcessTree(handle), {
      code: "CC_DIAGNOSTIC_CLEANUP_UNCONFIRMED",
    });
    const evidence = JSON.parse(
      fs.readFileSync(`${handle.logFile}.cleanup.json`, "utf8"),
    );
    assert.equal(evidence.confirmed, false);
    assert.equal(evidence.taskkill, null);
    assert.match(evidence.error, /exited before identity capture/u);
    assert.equal(handle.cleanupConfirmed, undefined);
  },
);

test(
  "a hanging graceful request is bounded and aborted before fallback cleanup",
  { timeout: 30000 },
  async (t) => {
    const directory = root(t);
    const handle = launchLogged(
      process.execPath,
      ["-e", "setInterval(()=>{},1000)"],
      { logFile: path.join(directory, "hung-request.log") },
    );
    t.after(async () => {
      try {
        await stopOwned(handle);
      } finally {
        // This fixture has no descendants. Reap its own direct child even if
        // OS identity sampling fails; never turn that into cleanup evidence.
        if (!handle.closed) handle.child.kill();
        await withinDeadline(
          handle.done,
          Date.now() + 5000,
          "fixture child exit",
        );
      }
    });
    captureOwnedProcessTree(handle);
    let aborted = false;
    await stopOwned(handle, {
      requireRunningOwner: true,
      gracefulDeadline:
        Date.now() + (process.platform === "win32" ? 6000 : 150),
      gracefulStop: ({ signal }) => {
        signal.addEventListener("abort", () => {
          aborted = true;
        });
        return new Promise(() => {});
      },
    });
    assert.equal(aborted, true);
    assert.match(handle.cleanupEvidence.graceful.error, /deadline exceeded/u);
    assert.equal(handle.cleanupConfirmed, true);
    assert.throws(() => process.kill(handle.child.pid, 0), { code: "ESRCH" });
  },
);

for (const drainsNaturally of [false, true])
  test(
    drainsNaturally
      ? "Windows observes a departed graceful owner's descendant finish before the cleanup deadline"
      : "Windows graceful owner exit cannot confirm a surviving detached descendant",
    { skip: process.platform !== "win32", timeout: 35000 },
    async (t) => {
      const directory = root(t);
      const stopFile = path.join(directory, "stop-child");
      const exitFile = path.join(directory, "exit-owner");
      const pidFile = path.join(directory, "child.pid");
      const descendant = `const fs=require('node:fs');setInterval(()=>{if(fs.existsSync(process.argv[1]))process.exit(0)},25);setTimeout(()=>process.exit(0),25000);`;
      const leader = `${publishFixturePid}
        const cp=require('node:child_process'),fs=require('node:fs');
        const c=cp.spawn(process.execPath,['-e',process.argv[4],process.argv[1]],{windowsHide:true,detached:true,stdio:'ignore'});
        publishFixturePid(process.argv[3], c.pid);
        setInterval(()=>{if(fs.existsSync(process.argv[2]))process.exit(0)},25);`;
      const handle = launchLogged(
        process.execPath,
        ["-e", leader, stopFile, exitFile, pidFile, descendant],
        { logFile: path.join(directory, "orphan-graceful.log") },
      );
      let pid;
      let stopTimer;
      try {
        while (!fs.existsSync(pidFile)) await delay(25);
        pid = readFixturePid(pidFile);
        captureOwnedProcessTree(handle);
        const clock = Date.now();
        const cleanup = stopOwned(handle, {
          requireRunningOwner: true,
          gracefulDeadline: clock + (drainsNaturally ? 500 : 6000),
          cleanupDeadline: clock + 14000,
          gracefulStop: async () => {
            fs.writeFileSync(exitFile, "exit");
            if (drainsNaturally)
              stopTimer = setTimeout(
                () => fs.writeFileSync(stopFile, "stop"),
                2500,
              );
          },
        });
        if (drainsNaturally) {
          await cleanup;
          assert.equal(handle.cleanupEvidence.confirmed, true);
          assert.equal(handle.cleanupEvidence.taskkill, null);
          assert.deepEqual(handle.cleanupEvidence.remaining, []);
          assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
          return;
        }
        await assert.rejects(cleanup, {
          code: "CC_DIAGNOSTIC_CLEANUP_UNCONFIRMED",
        });
        assert.equal(handle.cleanupEvidence.confirmed, false);
        assert.equal(handle.cleanupEvidence.taskkill, null);
        assert.ok(
          handle.cleanupEvidence.remaining.some(
            (entry) =>
              entry.pid === pid && /node\.exe$/iu.test(entry.executablePath),
          ),
        );
        process.kill(pid, 0);
      } finally {
        clearTimeout(stopTimer);
        fs.writeFileSync(stopFile, "stop");
        fs.writeFileSync(exitFile, "exit");
        await withinDeadline(
          handle.done,
          Date.now() + 5000,
          "fixture owner exit",
        );
        const deadline = Date.now() + 5000;
        while (pid) {
          try {
            process.kill(pid, 0);
          } catch (error) {
            assert.equal(error.code, "ESRCH");
            break;
          }
          assert.ok(Date.now() < deadline, "fixture descendant did not exit");
          await delay(25);
        }
      }
    },
  );
