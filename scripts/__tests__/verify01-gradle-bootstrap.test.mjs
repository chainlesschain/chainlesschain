import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { launchLogged } from "../lib/verify01-diagnostic-process.mjs";
import {
  isDistributionNetworkFailure,
  isGradlePreparationRateLimit,
  prepareGradle,
} from "../lib/verify01-gradle-bootstrap.mjs";

const url = "https://services.gradle.org/distributions/gradle-8.7-bin.zip";
const network = `Downloading ${url}\nException in thread "main" java.net.SocketException: An established connection was aborted by the software in your host machine\n`;
const rateLimit =
  "Could not HEAD 'https://repo.maven.apache.org/maven2/example.pom'. Received status code 429 from server: Too Many Requests";
const configurationFailure = [
  "A problem occurred configuring root project 'plugin'.",
  "> Could not resolve all artifacts for configuration ':classpath'.",
  `   > ${rateLimit}`,
  `Caused by: org.gradle.internal.resource.transport.http.HttpErrorStatusCodeException: ${rateLimit}`,
].join("\n");

test("Maven 429 retries only during root classpath preparation", () => {
  const log = configurationFailure;
  assert.equal(isGradlePreparationRateLimit(log), true);
  for (const invalid of [
    log + "\n> Task :compileJava",
    log.replace(":classpath", ":compileClasspath"),
    log.replace("repo.maven.apache.org/maven2", "untrusted.example/maven2"),
    log + "\n   > " + rateLimit.replace("429", "403"),
    log +
      "\n   > Could not GET 'https://repo.maven.apache.org/maven2/other.pom': PKIX path building failed",
  ])
    assert.equal(isGradlePreparationRateLimit(invalid), false);
});

function fixture(t, outcomes) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-gradle-bootstrap-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "gradle/wrapper"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "gradle/wrapper/gradle-wrapper.properties"),
    `distributionUrl=${url.replace(":", "\\:")}\n`,
  );
  let calls = 0;
  const artifactDir = path.join(root, "evidence");
  return {
    options: {
      projectDir: root,
      artifactDir,
      retryDelayMs: 0,
      launch(command, args, options) {
        assert.equal(path.dirname(command), root);
        const outcome = outcomes[calls++];
        assert(outcome, "Unexpected retry");
        const expected =
          typeof outcome.args === "function"
            ? outcome.args(artifactDir)
            : outcome.args;
        assert.deepEqual(args, expected || ["--version"]);
        return launchLogged(
          process.execPath,
          [
            "-e",
            "process.stdout.write(process.argv[1]);process.exit(Number(process.argv[2]))",
            outcome.log,
            String(outcome.code),
          ],
          options,
        );
      },
    },
    calls: () => calls,
    result: () =>
      JSON.parse(
        fs.readFileSync(path.join(artifactDir, "bootstrap-result.json")),
      ),
  };
}

test("configuration warms the classpath and retries only a Maven rate limit", async (t) => {
  const args = ["help", "--no-daemon", "--console=plain"];
  const f = fixture(t, [
    { log: "Gradle 8.7\n", code: 0 },
    { args, log: configurationFailure, code: 1 },
    { args, log: "BUILD SUCCESSFUL\n", code: 0 },
  ]);
  const result = await prepareGradle({
    ...f.options,
    configureProject: true,
    configurationRetryDelayMs: 0,
  });
  assert.equal(result.passed, true);
  assert.equal(f.calls(), 3);
  assert.equal(result.attempts.length, 1);
  assert.equal(result.configurationAttempts[0].retryable, true);
  assert.equal(result.configurationAttempts[1].code, 0);
  assert.equal(
    fs.readFileSync(
      path.join(f.options.artifactDir, "configuration-attempt-1.log"),
      "utf8",
    ),
    configurationFailure,
  );
});

test("native cache preparation resolves the compiler before caching and preserves its 429", async (t) => {
  const args = ["warmVerify01KotlinCompiler", "--no-daemon", "--console=plain"];
  const compilerFailure = [
    "Execution failed for task ':warmVerify01KotlinCompiler'.",
    "> Could not resolve all files for configuration ':kotlinCompilerClasspath'.",
    "   > " + rateLimit,
  ].join("\n");
  const pluginFailure = compilerFailure.replace(
    ":kotlinCompilerClasspath",
    ":kotlinCompilerPluginClasspathMain",
  );
  const f = fixture(t, [
    { log: "Gradle 8.7\n", code: 0 },
    { args, log: compilerFailure, code: 1 },
    { args, log: pluginFailure, code: 1 },
    {
      args,
      log: "BUILD SUCCESSFUL\n",
      code: 0,
    },
  ]);
  const result = await prepareGradle({
    ...f.options,
    warmKotlinCompiler: true,
    configurationRetryDelayMs: 0,
  });
  assert.equal(result.passed, true);
  assert.equal(result.configurationAttempts.length, 3);
  assert.equal(result.configurationAttempts[0].retryable, true);
  assert.equal(result.configurationAttempts[1].retryable, true);
  assert.equal(isGradlePreparationRateLimit(compilerFailure), false);
  assert.equal(isGradlePreparationRateLimit(pluginFailure), false);
});

const uiArgs = (artifactDir) => [
  "--no-daemon",
  "--no-configuration-cache",
  "--console=plain",
  "--rerun-tasks",
  "--init-script",
  path.join(artifactDir, "ui-runtime.gradle"),
  "compileUiTestJava",
  "warmVerify01UiRuntime",
];
// 49759871973: the compiler was present, but the UI client's Maven dependencies were missing.
const uiRateLimit = [
  "> Task :compileUiTestJava FAILED",
  "Execution failed for task ':compileUiTestJava'.",
  "> Could not resolve all files for configuration ':uiTestCompileClasspath'.",
  "   > Could not GET 'https://repo.maven.apache.org/maven2/com/google/code/gson/gson/2.10.1/gson-2.10.1.pom'. Received status code 429 from server: Too Many Requests",
].join("\n");
// 49765178801: compilation succeeded but the isolated driver could not resolve
// the JUnit launcher, Retrofit and its runtime dependencies.
const driverRateLimit = [
  "> Task :compileUiTestJava",
  "> Task :uiSmokeTest FAILED",
  "FAILURE: Build failed with an exception.",
  "* What went wrong:",
  "Execution failed for task ':uiSmokeTest'.",
  "> Could not resolve all files for configuration ':uiTestRuntimeClasspath'.",
  "   > Could not GET 'https://repo.maven.apache.org/maven2/org/junit/platform/junit-platform-launcher/1.10.2/junit-platform-launcher-1.10.2.pom'. Received status code 429 from server: Too Many Requests",
  "* Try:",
  "BUILD FAILED in 32s",
].join("\n");
const runtimeRateLimit = driverRateLimit.replaceAll(
  "uiSmokeTest",
  "warmVerify01UiRuntime",
);
const uiSuccess = [
  "> Task :compileUiTestJava",
  "> Task :warmVerify01UiRuntime",
  "Resolved 18 uiTestRuntimeClasspath artifacts",
  "BUILD SUCCESSFUL in 20s",
].join("\r\n");

test("the offline driver requires isolated runtime throttling without test failures", () => {
  const rateLimited = (log) =>
    isGradlePreparationRateLimit(log, { includeUiRuntimeClasspath: true });
  assert.equal(rateLimited(driverRateLimit), true);
  for (const other of [
    runtimeRateLimit,
    uiRateLimit,
    configurationFailure,
    driverRateLimit.replace("uiTestRuntimeClasspath", "uiTestCompileClasspath"),
    driverRateLimit.replace("status code 429", "status code 503"),
    driverRateLimit.replace("repo.maven.apache.org", "example.org"),
    driverRateLimit.replace(
      "* Try:",
      "> Could not resolve a different cause.\n* Try:",
    ),
    driverRateLimit + "\njava.lang.AssertionError: failed",
    driverRateLimit + "\norg.opentest4j.AssertionFailedError: failed",
    driverRateLimit + "\n> There were failing tests.",
    driverRateLimit + "\nVerify01HostJourneyTest > checksGeneration() FAILED",
    driverRateLimit + "\n1 test completed, 1 failed",
    driverRateLimit + "\n> Task :other FAILED",
  ])
    assert.equal(rateLimited(other), false, other);
});

test("a cold native cache requires the UI client after Kotlin", async (t) => {
  const f = fixture(t, [
    { log: "Gradle 8.7\n", code: 0 },
    { args: uiArgs, log: uiRateLimit, code: 1 },
    { args: uiArgs, log: runtimeRateLimit, code: 1 },
    { args: uiArgs, log: uiSuccess, code: 0 },
  ]);
  const result = await prepareGradle({
    ...f.options,
    warmUiClient: true,
    configurationRetryDelayMs: 0,
  });
  assert.equal(result.passed, true);
  assert.equal(result.uiClientAttempts.length, 3);
  assert.equal(result.uiClientAttempts[0].retryable, true);
  assert.match(result.uiClientAttempts[0].logSha256, /^[a-f0-9]{64}$/u);
  assert.equal(result.uiClientAttempts[1].retryable, true);
  assert.equal(result.uiClientAttempts[2].code, 0);
  const init = fs.readFileSync(
    path.join(f.options.artifactDir, "ui-runtime.gradle"),
    "utf8",
  );
  assert.match(init, /getByName\("uiTestRuntimeClasspath"\)/u);
  assert.match(init, /runtime\.files/u);
  assert.doesNotMatch(init, /runIde|uiSmokeTest|repositories/u);
  // The optional probe has no effect on historical interruption classification.
  assert.equal(
    isGradlePreparationRateLimit(driverRateLimit, {
      includeUiTestClasspath: true,
    }),
    false,
  );
});

test("never approve an incomplete UI cache or retry a compiler error", async (t) => {
  for (const [log, code, attempts] of [
    [uiRateLimit, 1, 3],
    [runtimeRateLimit, 1, 3],
    [uiRateLimit + "\nCompilation failed", 1, 1],
    [
      runtimeRateLimit.replace("repo.maven.apache.org", "untrusted.example"),
      1,
      1,
    ],
    [runtimeRateLimit + "\n> Task :other FAILED", 1, 1],
    [
      uiSuccess.replace(
        ":warmVerify01UiRuntime",
        ":warmVerify01UiRuntime SKIPPED",
      ),
      0,
      1,
    ],
    [uiSuccess.replace("Resolved 18", "Resolved 0"), 0, 1],
    ...["NO-SOURCE", "SKIPPED", "FROM-CACHE", "UP-TO-DATE"].map((state) => [
      uiSuccess.replace(":compileUiTestJava", `:compileUiTestJava ${state}`),
      0,
      1,
    ]),
  ]) {
    const f = fixture(t, [
      { log: "Gradle 8.7\n", code: 0 },
      ...Array(attempts).fill({ args: uiArgs, log, code }),
    ]);
    await assert.rejects(
      prepareGradle({
        ...f.options,
        warmUiClient: true,
        configurationRetryDelayMs: 0,
      }),
    );
    assert.equal(f.calls(), 1 + attempts);
    assert.equal(f.result().passed, false);
    assert.equal(f.result().uiClientAttempts.length, attempts);
  }
});

test("only a successful cache probe permits saving, without gating the native job", () => {
  const workflow = fs.readFileSync(
    new URL(
      "../../.github/workflows/verify01-native-task-campaign.yml",
      import.meta.url,
    ),
    "utf8",
  );
  const steps = workflow.split("\n      - ");
  const bootstrap = steps.find((s) =>
    s.includes("id: native-gradle-bootstrap"),
  );
  const probe = steps.find((s) => s.includes("id: native-gradle-ui"));
  const save = steps.find((s) => s.startsWith("name: Save verified JetBrains"));
  assert.match(bootstrap, /--warm-kotlin-compiler/u);
  assert.doesNotMatch(bootstrap, /continue-on-error/u);
  assert.ok(probe && steps.indexOf(bootstrap) < steps.indexOf(probe));
  assert.match(probe, /continue-on-error: true/u);
  assert.match(probe, /--warm-ui-client/u);
  assert.match(probe, /verify01-native-gradle\/ui-client/u);
  for (const step of [probe, save]) {
    assert.match(step, /steps\.native-gradle-bootstrap\.outcome == 'success'/u);
    assert.match(
      step,
      /steps\.native-gradle-cache\.outputs\.cache-hit != 'true'/u,
    );
  }
  assert.match(save, /steps\.native-gradle-ui\.outcome == 'success'/u);
  assert.ok(steps.indexOf(probe) < steps.indexOf(save));
});

test("both legs of manual cache recovery must verify the same UI runtime before export", () => {
  const workflow = fs.readFileSync(
    new URL(
      "../../.github/workflows/verify01-warm-linux-gradle.yml",
      import.meta.url,
    ),
    "utf8",
  );
  const [windows, linux] = workflow.split("\n  warm-linux:");
  for (const [job, marker] of [
    [windows, "name: native-jvm-modules-"],
    [linux, "uses: actions/cache/save@v5"],
  ]) {
    const probe = job.indexOf("--warm-ui-client");
    assert.ok(probe > 0 && probe < job.indexOf(marker));
    assert.doesNotMatch(job, /continue-on-error|cache delete/u);
    assert.match(job, /scripts\/lib\/verify01-gradle-bootstrap\.mjs/u);
    assert.match(job, /actions\/setup-node@v5/u);
  }
  const save = linux.indexOf("uses: actions/cache/save@v5");
  assert.match(
    linux.slice(0, save),
    /steps\.existing\.outputs\.cache-hit == 'true'[\s\S]+exit 1/u,
  );
  assert.match(
    linux.slice(save),
    /lookup-only: true\s+fail-on-cache-miss: true/u,
  );
});

test("only explicit network failure while fetching the pinned distribution retries", () => {
  assert.equal(isDistributionNetworkFailure(network, url), true);
  for (const log of [
    network.replace(url, "https://example.com/unrelated.zip"),
    network.replace(`Downloading ${url}\n`, ""),
    network + "PKIX path validation failed",
    network + "checksum verification failed",
    `Downloading ${url}\nCompilation failed`,
  ]) {
    assert.equal(isDistributionNetworkFailure(log, url), false);
  }
});

test("a transient wrapper download failure preserves logs and retries version only", async (t) => {
  const f = fixture(t, [
    { log: network, code: 1 },
    { log: "Gradle 8.7\n", code: 0 },
  ]);
  const result = await prepareGradle(f.options);
  assert.equal(result.passed, true);
  assert.equal(f.calls(), 2);
  assert.equal(result.attempts[0].retryable, true);
  assert.equal(result.attempts[0].code, 1);
  assert.match(result.attempts[0].logSha256, /^[a-f0-9]{64}$/u);
  assert.equal(
    fs.readFileSync(path.join(f.options.artifactDir, "attempt-1.log"), "utf8"),
    network,
  );
});

test("persistent network failure stops after three attempts and keeps the failure", async (t) => {
  const f = fixture(t, Array(3).fill({ log: network, code: 1 }));
  await assert.rejects(prepareGradle(f.options), /exited 1/u);
  assert.equal(f.calls(), 3);
  assert.equal(f.result().passed, false);
  assert.equal(f.result().attempts.length, 3);
});

const redirect =
  "https://github.com/gradle/gradle-distributions/releases/download/v8.7.0/gradle-8.7-bin.zip";
const httpFailure = (target = redirect, status = 504) =>
  `Downloading ${url}\nException in thread "main" java.io.IOException: Server returned HTTP response code: ${status} for URL: ${target}\n`;

test("only exact official pinned distribution HTTP 502/503/504 failures qualify", () => {
  for (const target of [
    url,
    redirect,
    "https://downloads.gradle.org/distributions/gradle-8.7-bin.zip",
  ])
    for (const status of [502, 503, 504])
      assert.equal(
        isDistributionNetworkFailure(httpFailure(target, status), url),
        true,
      );
  for (const log of [
    httpFailure("https://example.com/gradle-8.7-bin.zip"),
    httpFailure(redirect + "?other=1"),
    httpFailure(redirect.replace("v8.7.0", "v8.8.0")),
    httpFailure(redirect.replace("https:", "http:")),
    httpFailure(redirect, 404),
    httpFailure().replace(`Downloading ${url}\n`, ""),
    httpFailure() + "checksum verification failed",
    httpFailure() + "PKIX certificate validation failed",
    httpFailure() + "AssertionError: test failed",
    httpFailure() + "> Task :test FAILED",
    httpFailure() + "FAILURE: Build failed with an exception.",
    httpFailure() + httpFailure("https://unknown.test/archive.zip"),
    httpFailure() + "Downloading https://unknown.test/archive.zip",
  ])
    assert.equal(isDistributionNetworkFailure(log, url), false);
});

test("HTTP retry preserves all failed attempts and never launches a fourth process", async (t) => {
  const log = httpFailure();
  const f = fixture(t, [
    { log, code: 1 },
    { log, code: 1 },
    { log, code: 1 },
  ]);
  await assert.rejects(prepareGradle(f.options), /exited 1/u);
  assert.equal(f.calls(), 3);
  assert.equal(f.result().passed, false);
  for (const attempt of f.result().attempts) {
    assert.equal(attempt.retryable, true);
    assert.equal(
      fs.readFileSync(
        path.join(f.options.artifactDir, attempt.logFile),
        "utf8",
      ),
      log,
    );
    assert.match(attempt.logSha256, /^[a-f0-9]{64}$/u);
  }
});

test("non-network failure is never retried", async (t) => {
  const f = fixture(t, [{ log: "Invalid JAVA_HOME\n", code: 1 }]);
  await assert.rejects(prepareGradle(f.options), /exited 1/u);
  assert.equal(f.calls(), 1);
  assert.equal(f.result().attempts[0].retryable, false);
});

test("success must confirm the exact pinned Gradle and cannot overwrite evidence", async (t) => {
  const f = fixture(t, [{ log: "Gradle 9.2.1\n", code: 0 }]);
  await assert.rejects(prepareGradle(f.options), /pinned Gradle version/u);
  assert.equal(f.result().passed, false);
  await assert.rejects(prepareGradle(f.options), { code: "EEXIST" });
  assert.equal(f.calls(), 1);
});

test("a deadline is not a retryable download failure even with network text", async (t) => {
  const f = fixture(t, []);
  let calls = 0;
  f.options.attemptTimeoutMs = 500;
  f.options.launch = (_command, _args, options) => {
    calls++;
    return launchLogged(
      process.execPath,
      [
        "-e",
        "process.stdout.write(process.argv[1]);setInterval(()=>{},1000)",
        network,
      ],
      options,
    );
  };
  await assert.rejects(prepareGradle(f.options), /deadline exceeded/u);
  assert.equal(calls, 1);
  assert.equal(f.result().attempts[0].retryable, false);
});
