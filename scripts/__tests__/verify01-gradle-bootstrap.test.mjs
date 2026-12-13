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
        assert.deepEqual(args, outcome.args || ["--version"]);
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
