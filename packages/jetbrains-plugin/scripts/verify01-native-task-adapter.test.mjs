import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  adapterArgv,
  prepareNativeUi,
} from "./verify01-native-task-adapter.mjs";

test("native preparation backs off only for proven classpath interruptions within the original deadline", async (t) => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-native-gradle-"));
  t.after(() => fs.rmSync(outputDir, { recursive: true, force: true }));
  const rateLimit = [
    "A problem occurred configuring root project 'plugin'.",
    "> Could not resolve all artifacts for configuration ':classpath'.",
    "   > Could not GET 'https://repo.maven.apache.org/maven2/example.pom'. Received status code 429 from server: Too Many Requests",
  ].join("\n");
  const kotlinRateLimit = [
    "> Task :compileKotlin FAILED",
    "Execution failed for task ':compileKotlin'.",
    "> Could not resolve all files for configuration ':kotlinCompilerClasspath'.",
    "   > Could not HEAD 'https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-compiler-embeddable/1.9.24/kotlin-compiler-embeddable-1.9.24.pom'. Received status code 429 from server: Too Many Requests",
  ].join("\n");
  const pluginRateLimit = kotlinRateLimit
    .replace(":kotlinCompilerClasspath", ":kotlinCompilerPluginClasspathMain")
    .replaceAll(
      "kotlin-compiler-embeddable",
      "kotlin-scripting-compiler-embeddable",
    );
  const uiTestRateLimit = [
    "> Task :compileUiTestJava FAILED",
    "Execution failed for task ':compileUiTestJava'.",
    "> Could not resolve all files for configuration ':uiTestCompileClasspath'.",
    "   > Could not GET 'https://repo.maven.apache.org/maven2/org/junit/jupiter/junit-jupiter/5.10.2/junit-jupiter-5.10.2.pom'. Received status code 429 from server: Too Many Requests",
  ].join("\n");
  const url =
    "https://repo.maven.apache.org/maven2/com/google/code/gson/gson/2.10.1/gson-2.10.1.pom";
  const mavenDns = [
    "> Task :compileUiTestJava FAILED",
    "FAILURE: Build failed with an exception.",
    "* What went wrong:",
    "Execution failed for task ':compileUiTestJava'.",
    "> Could not resolve all files for configuration ':uiTestCompileClasspath'.",
    "   > Could not resolve com.google.code.gson:gson:2.10.1.",
    "     Required by:",
    "         project :",
    "      > Could not resolve com.google.code.gson:gson:2.10.1.",
    `         > Could not get resource '${url}'.`,
    `            > Could not GET '${url}'.`,
    "               > repo.maven.apache.org: nodename nor servname provided, or not known",
    "* Try:",
    "BUILD FAILED in 5m 29s",
  ].join("\n");
  for (const [logs, budget, expectedDelays, passes] of [
    [[rateLimit, rateLimit, ""], 120000, [30000, 60000], true],
    [[rateLimit, rateLimit, rateLimit], 120000, [30000, 60000], false],
    [[rateLimit, rateLimit + "\n> Task :compileJava"], 120000, [30000], false],
    [[rateLimit, rateLimit], 50000, [30000], false],
    [[rateLimit], 20000, [], false],
    [[kotlinRateLimit, ""], 120000, [30000], true],
    [[pluginRateLimit, ""], 120000, [30000], true],
    [[pluginRateLimit], 20000, [], false],
    [[uiTestRateLimit, ""], 120000, [30000], true],
    [[uiTestRateLimit], 20000, [], false],
    [[mavenDns, ""], 120000, [30000], true],
    [[mavenDns], 20000, [], false],
    [[rateLimit, mavenDns, mavenDns], 120000, [30000, 60000], false],
    ...[
      pluginRateLimit.replace("repo.maven.apache.org", "untrusted.example"),
      pluginRateLimit.replaceAll(":compileKotlin", ":compileTestKotlin"),
      pluginRateLimit.replace("ClasspathMain", "ClasspathTest"),
      pluginRateLimit + "\nCompilation error. See log for more details",
      pluginRateLimit + "\n> Task :compileJava FAILED",
      uiTestRateLimit.replaceAll(":compileUiTestJava", ":test"),
      uiTestRateLimit.replace("status code 429", "status code 403"),
      mavenDns.replaceAll("repo.maven.apache.org", "untrusted.example"),
      mavenDns.replace("uiTestCompileClasspath", "testCompileClasspath"),
      mavenDns.replace(": nodename nor servname provided, or not known", ""),
      mavenDns + "\n> Task :compileJava FAILED",
      mavenDns + "\nCompilation error. See log for more details",
      "repo.maven.apache.org: nodename nor servname provided, or not known",
    ].map((log) => [[log], 120000, [], false]),
    [
      [kotlinRateLimit.replace("status code 429", "status code 403")],
      120000,
      [],
      false,
    ],
    [
      [kotlinRateLimit + "\ne: Source.kt: unresolved reference"],
      120000,
      [],
      false,
    ],
  ]) {
    const delays = [];
    const labels = [];
    const runPreparation = prepareNativeUi({
      deadline: Date.now() + budget,
      outputDir,
      wait: async (ms) => delays.push(ms),
      launchPreparation(label) {
        const log = logs[labels.length];
        labels.push(label);
        fs.writeFileSync(path.join(outputDir, label + ".log"), log);
        const code = log ? 1 : 0;
        return {
          closed: true,
          child: { exitCode: code, signalCode: null },
          done: Promise.resolve({ code, signal: null }),
        };
      },
    });
    if (passes) await runPreparation;
    else if (logs.at(-1) === mavenDns) {
      await assert.rejects(runPreparation, (error) => {
        assert.equal(error.code, "gradle-classpath-maven-dns");
        assert.match(error.cause.message, /exited 1\/null/);
        assert.ok(
          error.message.endsWith(
            "Maven Central DNS lookup failed (see " + labels.at(-1) + ".log)",
          ),
        );
        return true;
      });
    } else if (
      [rateLimit, pluginRateLimit, uiTestRateLimit].includes(logs.at(-1))
    ) {
      await assert.rejects(runPreparation, (error) => {
        assert.equal(error.code, "gradle-classpath-http-429");
        assert.match(error.cause.message, /exited 1\/null/);
        assert.ok(
          error.message.endsWith(`HTTP 429 (see ${labels.at(-1)}.log)`),
        );
        return true;
      });
    } else {
      await assert.rejects(runPreparation, (error) => {
        assert.match(error.message, /exited 1\/null/);
        assert.equal(error.code, undefined);
        return true;
      });
    }
    assert.deepEqual(delays, expectedDelays);
    assert.deepEqual(
      labels,
      ["prepare", "prepare-retry", "prepare-retry-2"].slice(0, logs.length),
    );
  }
});

test("offline driver runtime throttling retries only the driver and keeps its evidence", async (t) => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-driver-429-"));
  t.after(() => fs.rmSync(outputDir, { recursive: true, force: true }));
  const throttled = [
    "> Task :compileUiTestJava UP-TO-DATE",
    "> Task :uiSmokeTest FAILED",
    "FAILURE: Build failed with an exception.",
    "* What went wrong:",
    "Execution failed for task ':uiSmokeTest'.",
    "> Could not resolve all files for configuration ':uiTestRuntimeClasspath'.",
    "   > Could not GET 'https://repo.maven.apache.org/maven2/example.pom'. Received status code 429 from server: Too Many Requests",
    "   > Could not HEAD 'https://repo.maven.apache.org/maven2/another.pom'. Received status code 429 from server: Too Many Requests",
    "* Try:",
    "BUILD FAILED in 32s",
  ].join("\n");
  const labels = [
    "driver-contracts",
    "driver-contracts-retry",
    "driver-contracts-retry-2",
  ];
  const attempt = (
    logs,
    { budget = 120000, signal = null, cleanupFailure = false } = {},
  ) => {
    const delays = [],
      started = [];
    function launch(label, log) {
      started.push(label);
      fs.writeFileSync(path.join(outputDir, label + ".log"), log);
      const code = log ? 1 : 0;
      const handle = {
        closed: true,
        child: { exitCode: code, signalCode: log ? signal : null },
        done: Promise.resolve({ code, signal: log ? signal : null }),
      };
      if (log && cleanupFailure) {
        handle.child.pid = process.pid;
        handle.cleanupPromise = Promise.reject(new Error("cleanup failed"));
      }
      return handle;
    }
    const run = prepareNativeUi({
      outputDir,
      deadline: Date.now() + budget,
      wait: async (ms) => delays.push(ms),
      launchPreparation: (label) => launch(label, ""),
      launchDriverContracts: (label) =>
        launch(label, logs[started.length - 1] ?? logs.at(-1)),
    });
    return { run, started, delays };
  };

  const recovered = attempt([throttled, throttled, ""]);
  await recovered.run;
  assert.deepEqual(recovered.started, ["prepare", ...labels]);
  assert.deepEqual(recovered.delays, [30000, 60000]);
  for (const label of labels.slice(0, 2))
    assert.equal(
      fs.readFileSync(path.join(outputDir, label + ".log"), "utf8"),
      throttled,
    );

  for (const [budget, count] of [
    [120000, 3],
    [20000, 1],
  ]) {
    const exhausted = attempt(Array(count).fill(throttled), { budget });
    await assert.rejects(exhausted.run, (error) => {
      assert.equal(error.code, "gradle-classpath-http-429");
      assert.match(
        error.cause.message,
        /^offline native driver contracts.* exited 1\/null$/,
      );
      assert.ok(
        error.message.endsWith(`HTTP 429 (see ${labels[count - 1]}.log)`),
      );
      return true;
    });
    assert.deepEqual(exhausted.started, ["prepare", ...labels.slice(0, count)]);
    assert.deepEqual(exhausted.delays, [30000, 60000].slice(0, count - 1));
  }

  for (const [log, options] of [
    [throttled.replace("status code 429", "status code 403")],
    [throttled.replace("uiTestRuntimeClasspath", "uiTestCompileClasspath")],
    [throttled.replaceAll("uiSmokeTest", "otherTest")],
    [throttled.replaceAll("uiSmokeTest", "warmVerify01UiRuntime")],
    [throttled + "\njava.lang.AssertionError: driver assertion failed"],
    [throttled + "\n> There were failing tests."],
    [throttled, { signal: "SIGTERM" }],
    [throttled, { cleanupFailure: true }],
    [throttled + "x".repeat(512 * 1024)],
  ]) {
    const failed = attempt([log], options);
    await assert.rejects(failed.run, (error) => {
      assert.equal(error.code, undefined);
      assert.equal(
        error.message,
        "offline native driver contracts exited 1/" +
          (options?.signal || "null"),
      );
      if (options?.cleanupFailure) assert.equal(error.cleanupUnconfirmed, true);
      return true;
    });
    assert.deepEqual(failed.started, ["prepare", "driver-contracts"]);
    assert.deepEqual(failed.delays, []);
  }
});

function run(t, body, capture = {}, preload = "", reviewChanges = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-stderr-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cli = path.join(root, "cli.cjs");
  const adapter = path.join(root, "adapter.cjs");
  const captureDir = path.join(root, "diagnostics");
  fs.writeFileSync(cli, body);
  fs.writeFileSync(
    adapter,
    preload +
      adapterArgv(
        cli,
        capture === null ? undefined : { captureDir, ...capture },
        { reviewChanges },
      ),
  );
  const result = spawnSync(
    process.execPath,
    [adapter, "agent", "--test-arg", "kept"],
    {
      input: "real stdin\n",
      encoding: "utf8",
      timeout: 10000,
      env: { ...process.env, VOLCENGINE_API_KEY: "cross-chunk-secret-value" },
    },
  );
  assert.ifError(result.error);
  const files = fs.existsSync(captureDir) ? fs.readdirSync(captureDir) : [];
  const metaFile = files.find((name) => name.endsWith(".json"));
  const textFile = files.find((name) => name.endsWith(".txt"));
  const bytes = textFile
    ? fs.readFileSync(path.join(captureDir, textFile))
    : Buffer.alloc(0);
  const metadata = metaFile
    ? JSON.parse(fs.readFileSync(path.join(captureDir, metaFile), "utf8"))
    : null;
  if (metadata) {
    assert.equal(metadata.bytesStored, bytes.length);
    assert.equal(
      metadata.redactedDigest,
      "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    );
    assert.ok(!JSON.stringify(metadata).includes("cross-chunk-secret-value"));
  }
  return { ...result, metadata, text: bytes.toString("utf8") };
}

const echo = `const fs=require('node:fs');process.stdout.write(JSON.stringify({args:process.argv.slice(2),stdin:fs.readFileSync(0,'utf8'),worklog:process.env.CC_TASK_WORKLOG}));process.exitCode=7;`;

test("review opt-in survives both plain and stderr capture wrappers without changing limits", (t) => {
  for (const capture of [null, {}]) {
    const plain = run(t, echo, capture);
    const reviewed = run(t, echo, capture, "", true);
    const baseline = JSON.parse(plain.stdout);
    const output = JSON.parse(reviewed.stdout);
    assert.equal(reviewed.status, plain.status);
    assert.ok(!baseline.args.includes("--review-changes"));
    assert.deepEqual(
      output.args.filter((arg) => arg !== "--review-changes"),
      baseline.args,
    );
    assert.equal(
      output.args.filter((arg) => arg === "--review-changes").length,
      1,
    );
    assert.equal(output.stdin, baseline.stdin);
    assert.equal(output.worklog, "0");
  }
  assert.throws(() =>
    adapterArgv("unused", undefined, { reviewChanges: "true" }),
  );
});

test("optional capture preserves stdout, stdin, tool arguments and nonzero exit", (t) => {
  const plain = run(t, echo, null);
  const observed = run(t, echo);
  assert.equal(observed.stdout, plain.stdout);
  assert.equal(observed.status, 7);
  assert.equal(plain.status, 7);
  assert.equal(plain.metadata, null);
  const output = JSON.parse(observed.stdout);
  assert.equal(output.stdin, "real stdin\n");
  assert.equal(output.worklog, "0");
  assert.deepEqual(output.args.slice(0, 3), ["agent", "--test-arg", "kept"]);
  assert.equal(output.args.at(-1), "20");
  assert.equal(observed.metadata.childExitCode, 7);
});

test("stderr forwarding stays byte exact while split secrets and UTF-8 are captured safely", (t) => {
  const body = `const b=Buffer.from('开始 cross-chunk-secret-value 结束\\nlast cross-chunk-secret-value');let i=0;const timer=setInterval(()=>{if(i<b.length)process.stderr.write(b.subarray(i,i+=1));else clearInterval(timer);},1);process.exitCode=9;`;
  const result = run(t, body);
  assert.equal(result.status, 9);
  assert.equal(
    result.stderr,
    "开始 cross-chunk-secret-value 结束\nlast cross-chunk-secret-value",
  );
  assert.equal(result.text, "开始 [REDACTED] 结束\nlast [REDACTED]");
  assert.equal(result.metadata.bytesObserved, Buffer.byteLength(result.stderr));
  assert.equal(result.metadata.raw, false);
  assert.deepEqual(result.metadata.captureErrors, []);
});

test("byte cap keeps whole UTF-8 lines and continues forwarding all stderr", (t) => {
  const result = run(
    t,
    "process.stderr.write('中文\\n'.repeat(10000));process.exitCode=3",
    { maxBytes: 15 },
  );
  assert.equal(result.status, 3);
  assert.equal(result.stderr, "中文\n".repeat(10000));
  assert.equal(result.text, "中文\n".repeat(2));
  assert.equal(result.metadata.truncated, true);
  assert.equal(result.metadata.bytesObserved, 70000);
});

test("overlong unfinished line is omitted entirely, including partial secrets", (t) => {
  const result = run(
    t,
    "process.stderr.write('cross-chunk-secret-value'.repeat(1000));process.exitCode=4",
    { maxLineBytes: 16 },
  );
  assert.equal(result.status, 4);
  assert.equal(result.stderr, "cross-chunk-secret-value".repeat(1000));
  assert.equal(result.text, "");
  assert.equal(result.metadata.omittedLines, 1);
  assert.equal(result.metadata.truncated, true);
});

test("diagnostic write failure is recorded without changing CLI stderr/stdout/exit", (t) => {
  const preload = `const fs=require('node:fs'),originalWrite=fs.writeSync;let failed=false;fs.writeSync=(...args)=>{if(failed)return originalWrite(...args);failed=true;const e=new Error('sensitive details');e.code='ENOSPC';throw e;};`;
  const result = run(
    t,
    "process.stderr.write('observed\\n');process.stdout.write('answer');process.exitCode=12",
    {},
    preload,
  );
  assert.equal(result.status, 12);
  assert.equal(result.stdout, "answer");
  assert.equal(result.stderr, "observed\n");
  assert.equal(result.text, "");
  assert.deepEqual(result.metadata.captureErrors, [
    { stage: "write", code: "ENOSPC" },
  ]);
});

test("unwritable diagnostic location cannot turn CLI failure into success", (t) => {
  const result = run(t, "process.stderr.write('failure');process.exitCode=13", {
    captureDir: process.execPath,
  });
  assert.equal(result.status, 13);
  assert.equal(result.stderr, "failure");
  assert.equal(result.metadata, null);
});

test("overlong lines do not suppress subsequent bounded diagnostics", (t) => {
  const result = run(t, "process.stderr.write('x'.repeat(100)+'\\n原因\\n')", {
    maxLineBytes: 16,
  });
  assert.equal(result.status, 0);
  assert.equal(result.text, "原因\n");
  assert.equal(result.metadata.omittedLines, 1);
  assert.equal(result.metadata.truncated, true);
});

test("partial UTF-8 diagnostic write is discarded on failure", (t) => {
  const preload = `const fs=require('node:fs'),originalWrite=fs.writeSync;let calls=0;fs.writeSync=(...args)=>{calls++;if(calls===1){args[3]=1;return originalWrite(...args);}if(calls===2){const e=new Error('write failed');e.code='ENOSPC';throw e;}return originalWrite(...args);};`;
  const result = run(
    t,
    "process.stderr.write('中文\\n');process.exitCode=15",
    {},
    preload,
  );
  assert.equal(result.status, 15);
  assert.equal(result.stderr, "中文\n");
  assert.equal(result.text, "");
  assert.deepEqual(result.metadata.captureErrors, [
    { stage: "write", code: "ENOSPC" },
  ]);
});
