import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import {
  launchLogged,
  requireSuccess,
} from "./verify01-diagnostic-process.mjs";

export function isDistributionNetworkFailure(log, distributionUrl) {
  const lines = log.split(/\r?\n/u);
  const version = distributionUrl.match(
    /^https:\/\/services\.gradle\.org\/distributions\/gradle-(\d+\.\d+(?:\.\d+)?)-bin\.zip$/u,
  )?.[1];
  if (
    !version ||
    !lines.includes(`Downloading ${distributionUrl}`) ||
    /PKIX|certificate|checksum|verification failed|AssertionError|^> Task\b|^FAILURE: Build failed/imu.test(
      log,
    )
  )
    return false;
  const officialUrls = new Set([
    distributionUrl,
    `https://downloads.gradle.org/distributions/gradle-${version}-bin.zip`,
    `https://github.com/gradle/gradle-distributions/releases/download/v${version.split(".").length === 2 ? `${version}.0` : version}/gradle-${version}-bin.zip`,
  ]);
  if (
    lines.some(
      (line) =>
        line.startsWith("Downloading ") &&
        !officialUrls.has(line.slice("Downloading ".length)),
    )
  )
    return false;
  const httpErrors = lines.filter((line) =>
    line.includes("Server returned HTTP response code:"),
  );
  if (httpErrors.length)
    return httpErrors.every((line) => {
      const failure = line.match(
        /java\.io\.IOException: Server returned HTTP response code: (502|503|504) for URL: (\S+)\s*$/u,
      );
      return failure && officialUrls.has(failure[2]);
    });
  return /java\.net\.(?:SocketException|SocketTimeoutException|ConnectException):[^\r\n]*(?:aborted|reset|timed out|Broken pipe|Connection refused)/iu.test(
    log,
  );
}

export function isGradlePreparationRateLimit(
  log,
  { includeKotlinCompiler = false, includeUiTestClasspath = false } = {},
) {
  const rootClasspath =
    log.includes("A problem occurred configuring root project") &&
    log.includes(
      "Could not resolve all artifacts for configuration ':classpath'",
    ) &&
    !/^> Task\b/mu.test(log);
  const kotlinCompilerClasspath =
    includeKotlinCompiler &&
    /(?:Execution failed for task ':compileKotlin'|(?:Execution failed for task|Could not determine the dependencies of task) ':warmVerify01KotlinCompiler')/u.test(
      log,
    ) &&
    /Could not resolve all files for configuration ':(?:kotlinCompilerClasspath|kotlinCompilerPluginClasspathMain)'/u.test(
      log,
    ) &&
    !/^> Task (?!:(?:compileKotlin|warmVerify01KotlinCompiler) )\S+ FAILED\s*$/mu.test(
      log,
    );
  const uiTestClasspath =
    includeUiTestClasspath &&
    log.includes("Execution failed for task ':compileUiTestJava'.") &&
    log.includes(
      "Could not resolve all files for configuration ':uiTestCompileClasspath'.",
    ) &&
    !/^> Task (?!:compileUiTestJava )\S+ FAILED\s*$/mu.test(log);
  if (
    (!rootClasspath && !kotlinCompilerClasspath && !uiTestClasspath) ||
    /Could not find |PKIX|certificate|checksum|verification failed|compilation (?:failed|error)|^e: /imu.test(
      log,
    )
  )
    return false;
  const errors = log
    .split(/\r?\n/u)
    .filter((line) =>
      /Could not (?:GET|HEAD)|Received status code/u.test(line),
    );
  return (
    errors.length > 0 &&
    errors.every((line) =>
      /^\s*(?:>|Caused by: org\.gradle\.internal\.resource\.transport\.http\.HttpErrorStatusCodeException:) Could not (?:GET|HEAD) 'https:\/\/(?:repo\.maven\.apache\.org\/maven2|plugins\.gradle\.org\/m2)\/[^'\s]+'\. Received status code 429 from server: Too Many Requests\s*$/u.test(
        line,
      ),
    )
  );
}

/** Bootstrap the pinned wrapper and optionally resolve the Gradle build classpath. */
export async function prepareGradle({
  projectDir,
  artifactDir,
  launch = launchLogged,
  attemptTimeoutMs = 90000,
  retryDelayMs = 3000,
  configureProject = false,
  warmKotlinCompiler = false,
  configurationTimeoutMs = 240000,
  configurationRetryDelayMs = 30000,
}) {
  assert(Number.isSafeInteger(attemptTimeoutMs) && attemptTimeoutMs > 0);
  assert(Number.isSafeInteger(retryDelayMs) && retryDelayMs >= 0);
  assert(
    Number.isSafeInteger(configurationTimeoutMs) && configurationTimeoutMs > 0,
  );
  assert(
    Number.isSafeInteger(configurationRetryDelayMs) &&
      configurationRetryDelayMs >= 0,
  );
  const properties = fs.readFileSync(
    path.join(projectDir, "gradle/wrapper/gradle-wrapper.properties"),
    "utf8",
  );
  const distributionUrl = properties
    .match(/^distributionUrl=(.+)$/mu)?.[1]
    .trim()
    .replaceAll("\\:", ":");
  const match = distributionUrl?.match(
    /^https:\/\/services\.gradle\.org\/distributions\/gradle-(\d+\.\d+(?:\.\d+)?)-bin\.zip$/u,
  );
  assert(match, "Expected the project's pinned official Gradle distribution");
  fs.mkdirSync(path.dirname(artifactDir), { recursive: true });
  fs.mkdirSync(artifactDir); // Preserve any previous attempt directory.
  const result = {
    distributionUrl,
    version: match[1],
    scope: warmKotlinCompiler
      ? "wrapper --version and exact native Kotlin compiler classpath"
      : configureProject
        ? "wrapper --version and project help; build and IDE journeys are not retried"
        : "wrapper --version only; build and IDE journeys are not retried",
    passed: false,
    attempts: [],
  };
  async function runStage({
    label,
    args,
    attempts,
    logPrefix,
    canRetry,
    backoffMs,
    timeoutMs = attemptTimeoutMs,
  }) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const logFile = path.join(artifactDir, `${logPrefix}-${attempt}.log`);
      const record = { attempt, startedAt: new Date().toISOString() };
      attempts.push(record);
      let handle;
      let failure;
      try {
        handle = launch(
          path.join(
            projectDir,
            process.platform === "win32" ? "gradlew.bat" : "gradlew",
          ),
          args,
          { cwd: projectDir, env: process.env, logFile },
        );
        await requireSuccess(handle, Date.now() + timeoutMs, label);
      } catch (error) {
        failure = error;
        record.error = error.message;
      }
      const bytes = fs.existsSync(logFile) ? fs.readFileSync(logFile) : null;
      const log = bytes?.toString("utf8") || "";
      Object.assign(record, {
        finishedAt: new Date().toISOString(),
        code: handle?.child.exitCode ?? null,
        signal: handle?.child.signalCode ?? null,
        logFile: path.basename(logFile),
        logBytes: bytes?.length ?? null,
        logSha256: bytes
          ? createHash("sha256").update(bytes).digest("hex")
          : null,
      });
      if (!failure) return log;
      record.retryable = Boolean(
        handle?.closed &&
        Number.isInteger(handle.child.exitCode) &&
        handle.child.exitCode !== 0 &&
        handle.child.signalCode === null &&
        failure.message === `${label} exited ${handle.child.exitCode}/null` &&
        canRetry(log),
      );
      if (!record.retryable || attempt === 3) throw failure;
      await delay(backoffMs * attempt);
    }
  }

  try {
    const versionLog = await runStage({
      label: "Gradle distribution bootstrap",
      args: ["--version"],
      attempts: result.attempts,
      logPrefix: "attempt",
      canRetry: (log) => isDistributionNetworkFailure(log, distributionUrl),
      backoffMs: retryDelayMs,
    });
    assert(
      versionLog.split(/\r?\n/u).includes(`Gradle ${match[1]}`),
      "Wrapper output did not confirm the pinned Gradle version",
    );
    if (configureProject || warmKotlinCompiler) {
      result.configurationAttempts = [];
      await runStage({
        label: "Gradle project configuration",
        args: [
          warmKotlinCompiler ? "warmVerify01KotlinCompiler" : "help",
          "--no-daemon",
          "--console=plain",
        ],
        attempts: result.configurationAttempts,
        logPrefix: "configuration-attempt",
        canRetry: (log) =>
          isGradlePreparationRateLimit(log, {
            includeKotlinCompiler: warmKotlinCompiler,
          }),
        backoffMs: configurationRetryDelayMs,
        timeoutMs: configurationTimeoutMs,
      });
    }
    result.passed = true;
    return result;
  } catch (error) {
    result.error = error.message;
    throw error;
  } finally {
    fs.writeFileSync(
      path.join(artifactDir, "bootstrap-result.json"),
      `${JSON.stringify(result, null, 2)}\n`,
      { flag: "wx" },
    );
  }
}

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  const { values } = parseArgs({
    options: {
      "project-dir": { type: "string" },
      "artifact-dir": { type: "string" },
      "configure-project": { type: "boolean" },
      "warm-kotlin-compiler": { type: "boolean" },
    },
  });
  prepareGradle({
    projectDir: path.resolve(values["project-dir"]),
    artifactDir: path.resolve(values["artifact-dir"]),
    configureProject: values["configure-project"],
    warmKotlinCompiler: values["warm-kotlin-compiler"],
  }).then(
    (result) => console.log(JSON.stringify(result)),
    (error) => {
      console.error(error);
      process.exitCode = 1;
    },
  );
}
