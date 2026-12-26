/** Operator-only candidate execution on a fresh, immutable project snapshot. */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  sameFileStatIdentity,
  samePathHandleFileIdentity,
  withTrustedFileParentSync,
} from "../src/lib/secure-file-identity.js";
import { deliveryPaths } from "../src/lib/workspace-delivery-receipt.js";
import {
  CANDIDATE_PREFLIGHT_TIMEOUT_MS,
  candidatePreflightIssue,
} from "../src/lib/native-candidate-execution-preflight.js";
import {
  localPreflightDocker,
  localPreflightHost,
  REVIEW_IMAGE,
  reviewEnvironment,
  reviewTestSupport,
  runReviewStage,
} from "./verify01-review-runtime.mjs";
import {
  NATIVE_TASK_ERRATA_22,
  NATIVE_TASK_ERRATA_23,
  NATIVE_TASK_ERRATA_24,
  NATIVE_TASK_ERRATA_25,
  NATIVE_TASK_ERRATA_26,
  reviewSpecsForTaskEdition,
} from "./verify01-review-specs.mjs";

const executeFile = promisify(execFile);
const worker = fileURLToPath(import.meta.url);
const maxFileBytes = 128 * 1024;
const unreadable = { status: "unavailable" };
const stackSite =
  /^\s*at (?:[^()\n]+ \()?(?:file:\/\/)?\/workspace\/([^()\n:]+):([1-9]\d*):\d+\)?$/u;

// Only release fixed categories for a runner error with a candidate call site.
// Test names, callable names, property names and raw stacks stay with the operator.
function fixtureDiagnostic(message, files) {
  const [headline, ...frames] = message.trimEnd().split(/\r?\n/u);
  let reason;
  let callSites;
  if (
    /^TypeError: \[(?:AsyncFunction|Function|GeneratorFunction|AsyncGeneratorFunction)(?: [A-Za-z_$][\w$]*)?\] is not a spy or a call to a spy!$/u.test(
      headline,
    ) &&
    /^\s*at assertIsMock \(file:\/\/\/workspace\/node_modules\/@vitest\/expect\/dist\/index\.js:\d+:\d+\)$/u.test(
      frames[0],
    )
  ) {
    reason = "spy-required";
    callSites = frames;
  } else if (
    /^Error: The property "[^"\r\n]{0,128}" is not defined on the (?:object|function)\.$/u.test(
      headline,
    ) &&
    /^\s*at assert \(file:\/\/\/workspace\/node_modules\/@vitest\/spy\/dist\/index\.js:\d+:\d+\)$/u.test(
      frames[0],
    ) &&
    /^\s*at (?:Object\.)?spyOn \(file:\/\/\/workspace\/node_modules\/@vitest\/spy\/dist\/index\.js:\d+:\d+\)$/u.test(
      frames[1],
    )
  ) {
    reason = "spy-target-missing";
    callSites = frames.slice(2, 3); // The candidate must call spyOn directly.
  } else if (
    /^TypeError: Cannot set property [A-Za-z_$][\w$]* of #<[A-Za-z_$][\w$]*> which has only a getter$/u.test(
      headline,
    )
  ) {
    reason = "read-only-property";
    callSites = frames.slice(0, 1); // The candidate assignment itself must throw.
  } else if (
    /^BackgroundInteractionPersistenceError: Background interaction journal write failed for ([A-Za-z0-9._-]{1,128}): session \1 session must contain exactly one session_start event$/u.test(
      headline,
    ) &&
    /^\s*at persistBackgroundInteractionJournal \((?:file:\/\/)?\/workspace\/packages\/cli\/src\/lib\/background-interaction-journal\.js:\d+:\d+\)$/u.test(
      frames[0],
    ) &&
    /^\s*at updateBackgroundInteractionJournal \((?:file:\/\/)?\/workspace\/packages\/cli\/src\/lib\/background-interaction-journal\.js:\d+:\d+\)$/u.test(
      frames[1],
    )
  ) {
    reason = "journal-session-start-count";
    callSites = frames.slice(2, 3);
  } else if (
    /^TypeError: actual value must be number or bigint, received "(?:undefined|null)"$/u.test(
      headline,
    ) &&
    /^\s*at assertTypes \(file:\/\/\/workspace\/node_modules\/@vitest\/utils\/dist\/helpers\.js:\d+:\d+\)$/u.test(
      frames[0],
    ) &&
    frames.slice(1, 3).length === 2 &&
    frames
      .slice(1, 3)
      .every((frame) =>
        /^\s*at Proxy\.<anonymous> \(file:\/\/\/workspace\/node_modules\/@vitest\/expect\/dist\/index\.js:\d+:\d+\)$/u.test(
          frame,
        ),
      ) &&
    /^\s*at Proxy\.methodWrapper \(file:\/\/\/workspace\/node_modules\/chai\/index\.js:\d+:\d+\)$/u.test(
      frames[3],
    )
  ) {
    reason = "numeric-assertion-missing";
    callSites = frames.slice(4, 5);
  } else if (
    /^Error: Invalid (?:account|pricing) response$/u.test(headline) &&
    /^\s*at (?:Module\.)?normalizeLkAccountPart \((?:file:\/\/)?\/workspace\/packages\/cli\/src\/lib\/lk-account-api\.cjs:\d+:\d+\)$/u.test(
      frames[0],
    )
  ) {
    reason = headline.includes("pricing")
      ? "lk-pricing-response-shape"
      : "lk-account-response-argument";
    callSites = frames.slice(1, 2);
  } else if (
    /^TypeError: \(0\s*,\s*__vite_ssr_import_\d{1,6}__\.[A-Za-z_$][\w$]{0,127}\) is not a function$/u.test(
      headline,
    )
  ) {
    reason = "import-not-callable";
    callSites = frames.slice(0, 1);
  } else if (
    /^TypeError: Cannot read properties of (?:null|undefined) \(reading '[^'\r\n]{1,128}'\)$/u.test(
      headline,
    )
  ) {
    reason = "property-receiver-missing";
    callSites = frames.slice(0, 1);
  } else if (
    /^TypeError: [A-Za-z_$][\w$]{0,127}(?:\.[A-Za-z_$][\w$]{0,127}){1,8} is not a function$/u.test(
      headline,
    )
  ) {
    const first = stackSite.exec(frames[0] ?? "");
    if (first && files.includes(first[1])) {
      reason = "candidate-method-not-callable";
      callSites = frames.slice(0, 1);
    } else if (
      /^\s*at (?:[^()\n]+ \()?(?:file:\/\/)?\/workspace\/(?:packages\/[\w.-]+\/)?src\/(?:[\w-]+\/)*[\w.-]+\.[cm]?[jt]s:\d+:\d+\)?$/u.test(
        frames[0],
      )
    ) {
      // Only a direct candidate call into project source. Keep identifiers private.
      reason = "method-not-callable";
      callSites = frames.slice(1, 2);
    } else return null;
  } else if (
    headline ===
      "ContextMemoryKernelError: ContextItem digest does not match canonical content" &&
    /^\s*at kernelError \((?:file:\/\/)?\/workspace\/packages\/context-memory-kernel\/lib\/errors\.js:\d+:\d+\)$/u.test(
      frames[0],
    ) &&
    /^\s*at normalizeContextItem \((?:file:\/\/)?\/workspace\/packages\/context-memory-kernel\/lib\/contracts\.js:\d+:\d+\)$/u.test(
      frames[1],
    )
  ) {
    reason = "context-item-digest-mismatch";
    callSites = frames.slice(2, 3);
  } else if (
    /^ContextMemoryKernelError: sourceRef\.digest must be (?:a string between 71 and 71 characters|a sha256 digest)$/u.test(
      headline,
    ) &&
    /^\s*at kernelError \((?:file:\/\/)?\/workspace\/packages\/context-memory-kernel\/lib\/errors\.js:\d+:\d+\)$/u.test(
      frames[0],
    ) &&
    /^\s*at invalidArgument \((?:file:\/\/)?\/workspace\/packages\/context-memory-kernel\/lib\/errors\.js:\d+:\d+\)$/u.test(
      frames[1],
    )
  ) {
    const digestFrame = headline.endsWith("characters") ? 3 : 2;
    if (
      !/^\s*at digestValue \((?:file:\/\/)?\/workspace\/packages\/context-memory-kernel\/lib\/contracts\.js:\d+:\d+\)$/u.test(
        frames[digestFrame],
      ) ||
      !/^\s*at normalizeSourceRef \((?:file:\/\/)?\/workspace\/packages\/context-memory-kernel\/lib\/contracts\.js:\d+:\d+\)$/u.test(
        frames[digestFrame + 1],
      ) ||
      !/^\s*at normalizeContextItem \((?:file:\/\/)?\/workspace\/packages\/context-memory-kernel\/lib\/contracts\.js:\d+:\d+\)$/u.test(
        frames[digestFrame + 2],
      )
    )
      return null;
    reason = "context-source-digest-invalid";
    callSites = frames.slice(digestFrame + 3, digestFrame + 4);
  } else return null;
  for (const frame of callSites) {
    const site = stackSite.exec(frame);
    if (site && files.includes(site[1])) {
      return {
        reason,
        path: site[1],
        line: Number(site[2]),
      };
    }
  }
  return null;
}

export function candidateExecutionDiagnostic(receipt, files) {
  if (receipt.cleanupFailure) return unreadable;
  if (receipt.pass) return { status: "passed" };
  if (
    receipt.stage === "candidate-preflight" &&
    receipt.failedMutation &&
    receipt.detail === "candidate tests did not reject the behavioral mutant"
  ) {
    // Release the verdict only. The source path, changed code and expected
    // outcome remain in the operator's disposable review workspace.
    return {
      status: "candidate-failed",
      code: "CANDIDATE_BEHAVIOR_NOT_DETECTED",
      path: files[0],
    };
  }
  const failure = receipt.failure;
  if (
    receipt.failedMutation ||
    (receipt.stage !== undefined &&
      !["check", "candidate-preflight"].includes(receipt.stage)) ||
    failure?.stage !== "candidate"
  )
    return unreadable;
  const { code, failedTests, fileFailures } = failure;
  // An earlier assertion can hide a later fixture error with an actionable
  // candidate call site. Report the actionable failure first.
  const actionable =
    code === "CANDIDATE_REGRESSION"
      ? failedTests
          ?.filter((test) => test.outcome === "non_assertion_failure")
          .map((test) => ({
            test,
            issue: fixtureDiagnostic(test.messages?.[0] || "", files),
          }))
          .find(({ issue }) => issue)
      : undefined;
  const test = actionable?.test ?? failedTests?.[0];
  const diagnosticCode =
    code === "CANDIDATE_REGRESSION"
      ? test?.outcome === "assertion_failure"
        ? "CANDIDATE_ASSERTION_FAILED"
        : "CANDIDATE_EXECUTION_FAILED"
      : code;
  if (
    ![
      "TEST_LOAD_FAILED",
      "TEST_CASES_MISSING",
      "TEST_CASES_SKIPPED",
      "CANDIDATE_ASSERTION_FAILED",
      "CANDIDATE_EXECUTION_FAILED",
    ].includes(diagnosticCode)
  )
    return unreadable;
  const message = test?.messages?.[0] || fileFailures?.[0]?.message || "";
  const headline = message.split("\n", 1)[0].trimEnd();
  // Vitest can render either zero as "+0". Keep all other lengths unsigned.
  const length =
    /^AssertionError: expected .* to have a length of (\d{1,16}|\+0) but got (\d{1,16}|\+0)$/u.exec(
      headline,
    );
  const location = [
    ...message.matchAll(/\/workspace\/([^\n():]+):(\d+)(?::\d+)?/gu),
  ].find((match) => files.includes(match[1]));
  const unresolvedImport =
    diagnosticCode === "TEST_LOAD_FAILED" &&
    /^(?:Error: )?Cannot find module ['"]([^'"\r\n]+)['"] imported from (?:file:\/\/)?\/workspace\/([^\r\n]+)$/u.exec(
      headline,
    );
  const importSite =
    unresolvedImport && files.includes(unresolvedImport[2])
      ? unresolvedImport[2]
      : undefined;
  // Strip Vitest's equality and precision wrappers. candidatePreflightIssue
  // validates the entire remaining line here and again at the mailbox.
  const prefix = "AssertionError: ";
  const literalDifference =
    diagnosticCode === "CANDIDATE_ASSERTION_FAILED" &&
    test?.outcome === "assertion_failure" &&
    test.messages?.[0] === message &&
    headline.startsWith(prefix)
      ? headline
          .slice(prefix.length)
          .replace(/( to be \S+) \/\/ Object\.is equality$/u, "$1")
          .replace(
            /( to be close to \S+), received difference is \S+, but expected \S+$/u,
            "$1",
          )
      : undefined;
  const candidateAssertion =
    diagnosticCode === "CANDIDATE_ASSERTION_FAILED" &&
    test?.outcome === "assertion_failure" &&
    location;
  const firstFrame = message.split(/\r?\n/u, 2)[1];
  const matcherAssertion =
    candidateAssertion &&
    /^\s*at Proxy\.<anonymous> \(file:\/\/\/workspace\/node_modules\/@vitest\/expect\/dist\/index\.js:\d+:\d+\)$/u.test(
      firstFrame,
    );
  const missingLength =
    matcherAssertion &&
    /^AssertionError: expected .{1,320} to have property 'length'$/u.test(
      headline,
    );
  const missingThrow =
    (matcherAssertion &&
      headline === "AssertionError: expected [Function] to throw an error") ||
    (candidateAssertion &&
      headline ===
        "AssertionError: expected function to throw an error, but it didn't" &&
      files.includes(stackSite.exec(firstFrame ?? "")?.[1]));
  const candidate = {
    status: "candidate-failed",
    code: diagnosticCode,
    path: importSite ?? location?.[1] ?? files[0],
    ...(!importSite && location ? { line: Number(location[2]) } : {}),
    ...(importSite ? { importSpecifier: unresolvedImport[1] } : {}),
    ...actionable?.issue,
    ...(literalDifference ? { difference: literalDifference } : {}),
    ...(length
      ? { lengths: { expected: Number(length[1]), actual: Number(length[2]) } }
      : {}),
    ...(missingLength ? { reason: "length-property-missing" } : {}),
    ...(missingThrow ? { reason: "expected-error-not-thrown" } : {}),
    ...(/^Error: promise rejected .* instead of resolving$/u.test(headline)
      ? { reason: "unexpected-rejection" }
      : /^Error: promise resolved .* instead of rejecting$/u.test(headline)
        ? { reason: "unexpected-resolution" }
        : {}),
    ...(diagnosticCode === "CANDIDATE_EXECUTION_FAILED" &&
    message.split("\n", 1)[0].trimEnd() ===
      "Error: AgentRouter model dispatch requires an authenticated evolution composition" &&
    /^\s*at AgentRouter\.dispatch \(\/workspace\/packages\/cli\/src\/lib\/agent-router\.js:\d+:\d+\)/mu.test(
      message,
    )
      ? { reason: "authenticated-dispatch-required" }
      : {}),
  };
  const issue = candidatePreflightIssue(
    candidate,
    files.map((file) => ({ path: file })),
  );
  return issue ? { status: candidate.status, ...issue } : unreadable;
}

export async function copyPreflightCandidates(
  workspace,
  frozen,
  files,
  request,
) {
  assert.deepEqual(deliveryPaths(files), files);
  assert.ok(Array.isArray(request) && request.length === files.length);
  const root = fs.realpathSync(workspace);
  for (const [index, file] of files.entries()) {
    const expected = request[index];
    assert.equal(expected?.path, file);
    assert.match(expected?.digest || "", /^sha256:[a-f0-9]{64}$/u);
    const source = path.join(root, file);
    assert.equal(fs.realpathSync(source), source);
    const bytes = withTrustedFileParentSync(
      fs,
      source,
      ({ canonicalPath, parentDevice }) => {
        assert.equal(canonicalPath, source);
        const original = fs.lstatSync(source, { bigint: true });
        assert.ok(
          original.isFile() &&
            original.nlink === 1n &&
            original.size <= BigInt(maxFileBytes),
        );
        const fd = fs.openSync(
          source,
          fs.constants.O_RDONLY |
            (fs.constants.O_NOFOLLOW || 0) |
            (fs.constants.O_NONBLOCK || 0),
        );
        try {
          const opened = fs.fstatSync(fd, { bigint: true });
          assert.ok(samePathHandleFileIdentity(original, opened, parentDevice));
          const content = Buffer.alloc(Number(opened.size) + 1);
          const count = fs.readSync(fd, content);
          assert.equal(count, Number(opened.size));
          assert.ok(
            sameFileStatIdentity(opened, fs.fstatSync(fd, { bigint: true })),
          );
          return content.subarray(0, count);
        } finally {
          fs.closeSync(fd);
        }
      },
    );
    assert.equal(
      `sha256:${createHash("sha256").update(bytes).digest("hex")}`,
      expected.digest,
    );
    const output = path.join(frozen, file);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, bytes, {
      flag: "wx",
      mode: 0o600,
    });
  }
}

export function candidatePreflightBehaviorSpec(
  taskId,
  taskEdition,
  taskErrata,
) {
  const review = reviewSpecsForTaskEdition(taskEdition, taskErrata).find(
    (entry) => entry.taskId === taskId,
  );
  assert.ok(review?.sourcePath && review.mutants?.length);
  return {
    sourcePath: review.sourcePath,
    mutants: [
      NATIVE_TASK_ERRATA_22,
      NATIVE_TASK_ERRATA_23,
      NATIVE_TASK_ERRATA_24,
      NATIVE_TASK_ERRATA_25,
      NATIVE_TASK_ERRATA_26,
    ].includes(taskErrata)
      ? review.mutants
      : review.mutants.slice(0, 1),
    ...(review.publicDiffContext ? { publicDiffContext: true } : {}),
  };
}

// No project path, file, or credential is passed to the capability probe.
export function inspectCandidatePreflight(
  { files, imageId, deadline, platform = process.platform, env = process.env },
  inspect = localPreflightDocker,
) {
  const skip = (reason, status = "unavailable") => ({
    status,
    reason,
    deliveryStatus: "unchecked",
  });
  if (
    !files.length ||
    !files.every((file) => /\.(?:test|spec)\.[cm]?js$/u.test(file))
  )
    return skip("unsupported-deliverable", "non-test-deliverable");
  if (!["linux", "win32", "darwin"].includes(platform))
    return skip("no-qualified-local-engine", "unsupported-host");
  if (!/^sha256:[a-f0-9]{64}$/u.test(imageId || ""))
    return skip("image-not-pinned");
  if (!Number.isSafeInteger(deadline) || deadline - Date.now() <= 45000)
    return skip("insufficient-time");
  if (
    (env.DOCKER_HOST &&
      (!/^(?:unix|npipe):\/{3}/u.test(env.DOCKER_HOST) ||
        env.DOCKER_HOST !== localPreflightHost(platform))) ||
    (env.DOCKER_CONTEXT &&
      !["default", "desktop-linux"].includes(env.DOCKER_CONTEXT))
  )
    return skip("nonlocal-docker-configuration");
  const probe = (args, timeout) =>
    inspect("docker", args, {
      env: reviewEnvironment(env),
      encoding: "utf8",
      timeout: Math.max(1, Math.min(timeout, deadline - Date.now() - 45000)),
      windowsHide: true,
      shell: false,
      maxBuffer: 4096,
    });
  const image = probe(
    ["image", "inspect", "--format", "{{.Id}} {{.Os}}", REVIEW_IMAGE],
    5000,
  );
  if (image.error?.code === "ETIMEDOUT") return skip("probe-timeout");
  if (image.error || image.signal || image.status !== 0)
    return skip("local-image-unavailable");
  if (image.stdout.trim() !== `${imageId} linux`) return skip("image-mismatch");
  if (platform !== "linux") {
    const daemon = probe(
      ["info", "--format", "{{.OSType}} {{.OperatingSystem}}"],
      15000,
    );
    if (daemon.error?.code === "ETIMEDOUT") return skip("probe-timeout");
    if (
      daemon.error ||
      daemon.signal ||
      daemon.status !== 0 ||
      !/^linux Docker Desktop(?: \(containerized\))?$/u.test(
        daemon.stdout.trim(),
      )
    )
      return skip("desktop-linux-unavailable");
  }
  if (deadline - Date.now() <= 45000) return skip("insufficient-time");
  return {
    status: "ready",
    engine: platform === "linux" ? "linux-docker" : "docker-desktop-linux",
    imageId,
  };
}

/** Prepare dependencies before opening the mailbox or running any candidate. */
export function startNativeCandidatePreflight({
  scratch,
  workspace,
  files,
  taskId,
  taskEdition,
  taskErrata,
  imageId,
  deadline,
  extract,
  checkBehavior = false,
  checkFinalDraft = false,
}) {
  const capability = inspectCandidatePreflight({ files, imageId, deadline });
  if (capability.status !== "ready") return { unchecked: capability };
  const directory = fs.mkdtempSync(path.join(scratch, "candidate-preflight-"));
  const frozen = path.join(directory, "frozen");
  const mailbox = path.join(directory, "mailbox");
  let operation;
  let response;
  let correction;
  let closed = false;
  let originalFiles;
  let lastFiles;
  const finalChecks = [];
  let timer;
  let setupMs;
  let cleanupUnconfirmed = false;
  try {
    fs.mkdirSync(frozen);
    extract(frozen);
    const spec = {
      taskId,
      expectedFiles: files,
      baselineTests: [],
      imageId,
      ...(checkBehavior
        ? candidatePreflightBehaviorSpec(taskId, taskEdition, taskErrata)
        : {}),
      testSupport: reviewTestSupport((file) =>
        fs.readFileSync(path.join(frozen, file)),
      ),
    };
    const setupStart = Date.now();
    const setup = runReviewStage(frozen, spec, "setup", {
      deadline,
      candidateOnly: true,
    });
    setupMs = Date.now() - setupStart;
    if (setup.cleanupFailure) cleanupUnconfirmed = true;
    assert.ok(
      setup.pass,
      `candidate preflight dependency setup failed: ${setup.detail}`,
    );
    fs.mkdirSync(mailbox, { mode: 0o700 });
    const specPath = path.join(directory, "spec.json");
    fs.writeFileSync(specPath, JSON.stringify(spec), {
      flag: "wx",
      mode: 0o600,
    });
    const check = async (box, recheck) => {
      const started = Date.now();
      let verdict = unreadable;
      let reason = "invalid-or-stale-request";
      let requestId;
      let requestFiles;
      try {
        const requestPath = path.join(box, "request.json");
        const stat = fs.lstatSync(requestPath);
        assert.ok(stat.isFile() && stat.nlink === 1 && stat.size <= 32768);
        const request = JSON.parse(fs.readFileSync(requestPath, "utf8"));
        assert.match(
          request?.id || "",
          /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u,
        );
        requestId = request.id;
        if (recheck) {
          if (recheck === "final") {
            assert.ok(
              lastFiles?.some(
                (file, position) =>
                  request.files[position]?.digest !== file.digest,
              ),
              "final draft is unchanged",
            );
          } else {
            const index = files.indexOf(response.path);
            assert.ok(index >= 0);
            assert.ok(
              response.code === "CANDIDATE_BEHAVIOR_NOT_DETECTED"
                ? originalFiles.some(
                    (file, position) =>
                      request.files[position]?.digest !== file.digest,
                  )
                : request.files[index]?.digest !== originalFiles[index].digest,
            );
          }
          // The candidate ran in an exited container with /workspace mounted readonly.
          // Only unlink the exact deliverables originally created with wx by this operator.
          for (const file of files) fs.unlinkSync(path.join(frozen, file));
        }
        await copyPreflightCandidates(workspace, frozen, files, request.files);
        requestFiles = request.files.map(({ path, digest }) => ({
          path,
          digest,
        }));
        if (!recheck) originalFiles = requestFiles;
        const checkDeadline = Math.min(
          deadline,
          Date.now() + CANDIDATE_PREFLIGHT_TIMEOUT_MS - 10000,
        );
        if (checkDeadline - Date.now() <= 45000) {
          reason = "insufficient-time";
          return;
        }
        reason = "checker-unavailable";
        let result;
        try {
          result = await executeFile(
            process.execPath,
            [worker, frozen, specPath, String(checkDeadline)],
            {
              env: reviewEnvironment(),
              timeout: CANDIDATE_PREFLIGHT_TIMEOUT_MS,
              maxBuffer: 8192,
            },
          );
        } catch (error) {
          if (error.killed || error.signal) reason = "checker-interrupted";
          if (error.killed || error.signal) cleanupUnconfirmed = true;
          return;
        }
        const verified = JSON.parse(result.stdout);
        if (verified.cleanupUnconfirmed) cleanupUnconfirmed = true;
        if (!cleanupUnconfirmed) {
          verdict = verified.diagnostic;
          if (verified.timedOut) reason = "checker-timeout";
        }
      } catch {
        // Stale content or an unavailable runner cannot issue a candidate verdict.
      } finally {
        const evidence = {
          ...verdict,
          files: requestFiles,
          elapsedMs: Date.now() - started,
          ...(verdict.status === "unavailable" ? { reason } : {}),
        };
        if (recheck === "final") {
          finalChecks.push(evidence);
        } else if (recheck) {
          correction = evidence;
        } else {
          response = evidence;
        }
        lastFiles = requestFiles;
        if (
          !closed &&
          !cleanupUnconfirmed &&
          ["passed", "candidate-failed"].includes(verdict.status)
        ) {
          const needsCorrection =
            !recheck && verdict.status === "candidate-failed";
          if (needsCorrection || checkFinalDraft) {
            const next = path.join(
              mailbox,
              needsCorrection
                ? "correction"
                : `final-${finalChecks.length + 1}`,
            );
            fs.mkdirSync(next, { mode: 0o700 });
            listen(next, needsCorrection ? true : "final");
          }
        }
        const staging = path.join(box, "response.pending");
        fs.writeFileSync(
          staging,
          JSON.stringify({ id: requestId, ...verdict }),
          {
            flag: "wx",
            mode: 0o600,
          },
        );
        fs.renameSync(staging, path.join(box, "response.json"));
      }
    };
    function listen(box, recheck) {
      timer = setInterval(() => {
        if (!fs.existsSync(path.join(box, "request.json"))) return;
        clearInterval(timer);
        operation = check(box, recheck).catch(() => {
          const failed = { ...unreadable, reason: "mailbox-error" };
          if (recheck === "final") finalChecks.push(failed);
          else if (recheck) correction = failed;
          else response = failed;
        });
      }, 100);
      timer.unref();
    }
    listen(mailbox, false);
  } catch (error) {
    if (!cleanupUnconfirmed)
      fs.rmSync(directory, { recursive: true, force: true });
    if (cleanupUnconfirmed) error.code = "HOST_CLEANUP_UNCONFIRMED";
    throw error;
  }
  return {
    mailbox,
    async close() {
      closed = true;
      clearInterval(timer);
      await operation;
      if (cleanupUnconfirmed)
        throw new Error(
          "candidate preflight container cleanup was not confirmed",
        );
      fs.rmSync(directory, { recursive: true, force: true });
      return {
        engine: capability.engine,
        imageId,
        setupMs,
        ...(response ?? { status: "not-requested", reason: "no-request" }),
        ...(correction ? { correction } : {}),
        ...(finalChecks.length ? { finalChecks } : {}),
      };
    },
  };
}

export function deliveredPreflightStatus(preflight, candidates) {
  const checks = [
    preflight,
    preflight.correction,
    ...(preflight.finalChecks ?? []),
  ];
  return (
    checks
      .reverse()
      .find(
        (check) =>
          candidates.length > 0 &&
          Array.isArray(check?.files) &&
          check.files.length === candidates.length &&
          candidates.every(
            (c, i) =>
              typeof c.file === "string" &&
              c.file.length > 0 &&
              typeof c.digest === "string" &&
              c.digest.length > 0 &&
              c.file === check.files[i]?.path &&
              c.digest === check.files[i].digest,
          ),
      )?.status ?? "unchecked"
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === worker) {
  const [frozen, specPath, deadline] = process.argv.slice(2);
  const spec = JSON.parse(fs.readFileSync(specPath, "utf8"));
  const receipt = runReviewStage(frozen, spec, "candidate-preflight", {
    deadline: Number(deadline),
    candidateOnly: true,
  });
  console.log(
    JSON.stringify({
      diagnostic: candidateExecutionDiagnostic(receipt, spec.expectedFiles),
      cleanupUnconfirmed: Boolean(receipt.cleanupFailure),
      timedOut: receipt.failure?.code === "TEST_RUNNER_INTERRUPTED",
    }),
  );
}
