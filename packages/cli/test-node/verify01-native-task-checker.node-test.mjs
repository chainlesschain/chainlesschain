import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  artifactFile,
  validateNativeCandidate,
  assessCandidateChanges,
  runNativeAcceptanceStages,
  assertFrozenBefore,
  assessFrozenBefore,
  assertNativePackageSet,
} from "../scripts/verify01-native-task-checker.mjs";
import {
  loadNativePackageSet,
  nativeSampleRecoveryBinding,
  VERSIONS,
} from "../scripts/verify01-native-task-campaign.mjs";
import {
  installLockedReviewDependencies,
  reviewDockerArgs,
  reviewEnvironment,
} from "../scripts/verify01-review-runtime.mjs";

test("locked review setup retries a temporary npm cache collision once", () => {
  const cache = "/mounted-checker/npm-cache";
  const collision = {
    status: 239,
    stderr: [
      "npm error code EEXIST",
      "npm error syscall open",
      "npm error path /tmp/npm-cache/_cacache/tmp/b816f712",
      "npm error errno -17",
    ].join("\n"),
  };
  const installed = { status: 0 };
  const calls = [];
  const runner = (first, second) => ({
    run(command, options) {
      calls.push({ command, options });
      return calls.length === 1 ? first : second;
    },
  });
  assert.equal(
    installLockedReviewDependencies(runner(collision, installed), cache),
    installed,
  );
  assert.deepEqual(
    calls.map(({ options }) => options),
    [{ setup: true, npmCacheDir: cache }, { setup: true }],
  );
  assert.ok(calls[0].command.includes("--prefer-offline"));
  assert.ok(!calls[1].command.includes("--prefer-offline"));
  assert.ok(calls.every(({ command }) => command.includes("--ignore-scripts")));
  calls.length = 0;
  const unrelated = {
    ...collision,
    stderr: collision.stderr.replace(
      "/tmp/npm-cache/_cacache/tmp/b816f712",
      "/workspace/package-lock.json",
    ),
  };
  assert.equal(
    installLockedReviewDependencies(runner(unrelated, installed), cache),
    unrelated,
  );
  assert.equal(calls.length, 1);
  calls.length = 0;
  assert.throws(
    () => installLockedReviewDependencies(runner(collision, collision), cache),
    (error) =>
      error.diagnostics?.stage === "infrastructure" &&
      error.diagnostics.code === "RUNBOOK_CHECKER_INTERRUPTED",
  );
  assert.equal(calls.length, 2);
});

test("checker subprocesses keep the mounted Linux temporary directory", () => {
  const env = reviewEnvironment({
    PATH: "/usr/bin",
    TMPDIR: "/mounted-checker/scratch",
    CC_VERIFY01_NPM_CACHE_DIR: "/mounted-checker/npm-cache",
    OPENAI_API_KEY: "fixture-key",
  });
  assert.deepEqual(env, {
    PATH: "/usr/bin",
    TMPDIR: "/mounted-checker/scratch",
    CC_VERIFY01_NPM_CACHE_DIR: "/mounted-checker/npm-cache",
  });
});

test("unchanged first-run delivery keeps setup evidence and cannot run candidate acceptance", async () => {
  const file = "packages/cli/__tests__/verify-01.test.js";
  const row = {
    generationPassed: false,
    candidateAcceptancePassed: false,
    passed: false,
    candidateDelivery: assessCandidateChanges(
      [{ file, digest: "same", bytes: Buffer.from("placeholder") }],
      { [file]: { digest: "same" } },
    ),
  };
  const stages = [];
  await assert.rejects(
    () =>
      runNativeAcceptanceStages(
        row,
        async (name) => {
          stages.push(name);
          return { pass: true, receipt: "trusted-setup-receipt" };
        },
        () => {
          assert.fail("unchanged candidate must not be installed");
        },
      ),
    /candidate unchanged/,
  );
  assert.deepEqual(stages, ["setup"]);
  assert.equal(row.setup.receipt, "trusted-setup-receipt");
  assert.equal(row.passed, false);
  assert.equal(row.candidateAcceptancePassed, false);
  assert.equal(row.check, undefined);
});

test("clean candidate checks are reported separately from private behavioral acceptance", async () => {
  for (const [check, expected] of [
    [
      {
        pass: false,
        tests: [{ kind: "candidate", total: 2 }],
        failure: { stage: "mutation", detail: "private" },
      },
      { status: "passed", tests: 2 },
    ],
    [
      {
        pass: false,
        failure: {
          stage: "candidate",
          code: "TEST_LOAD_FAILED",
          total: 0,
          stderrTail: "private",
        },
      },
      { status: "failed", code: "TEST_LOAD_FAILED", tests: 0 },
    ],
  ]) {
    const row = { generationPassed: true, candidateDelivery: { passed: true } };
    await runNativeAcceptanceStages(
      row,
      async (stage) => (stage === "setup" ? { pass: true } : check),
      () => {},
    );
    assert.deepEqual(row.candidatePreflight, expected);
    assert.equal(row.candidateAcceptancePassed, false);
    assert.equal(row.passed, false);
  }
});

test("the shared npm cache is mounted only for locked dependency installation", () => {
  const options = {
    workspace: path.resolve("workspace"),
    control: path.resolve("control"),
    containerName: "verify01-fixture",
    imageId: `sha256:${"a".repeat(64)}`,
    uid: 1000,
    gid: 1000,
  };
  const npmCacheDir = path.resolve("npm-cache");
  const command = ["npm", "ci"];
  const setup = reviewDockerArgs({
    ...options,
    setup: true,
    command,
    npmCacheDir,
  });
  assert.ok(
    setup.includes(`type=bind,source=${npmCacheDir},target=/tmp/npm-cache`),
  );
  assert.throws(
    () => reviewDockerArgs({ ...options, command, npmCacheDir }),
    /only during locked dependency installation/,
  );
  assert.throws(
    () =>
      reviewDockerArgs({
        ...options,
        setup: true,
        command: ["node", "--version"],
        npmCacheDir,
      }),
    /only during locked dependency installation/,
  );
  const check = reviewDockerArgs({ ...options, command: ["node", "--test"] });
  assert.equal(check[check.indexOf("--network") + 1], "none");
  assert.ok(!check.some((arg) => arg.includes("/tmp/npm-cache")));
});

test("early install failure retains the selected policy without claiming runtime recovery", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "native-policy-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "versions.json");
  const manifest = {
    schema: "chainlesschain.native-package-set/v1",
    versions: VERSIONS,
    nativeDeliveryRecovery: "native-delivery-recovery-v5",
  };
  fs.writeFileSync(file, JSON.stringify(manifest));
  const { versions, packageSetDigest } = loadNativePackageSet(file);
  const row = {
    sampleId: "verify-09",
    versions,
    packageSetDigest,
    generationPassed: false,
  };
  const source = { versions, packageSetDigest, samples: [row] };
  assert.throws(
    () => assertNativePackageSet(source, file),
    /recovery policy differs/u,
  );
  Object.assign(row, nativeSampleRecoveryBinding(manifest, "lk"));
  assert.doesNotThrow(() => assertNativePackageSet(source, file));
  assert.equal(row.generationPassed, false);
  assert.deepEqual(nativeSampleRecoveryBinding(null, "lk"), {});
  assert.throws(() => nativeSampleRecoveryBinding(manifest, "openai"));
});

test("package set checker independently rejects missing, changed or mismatched version bindings", (t) => {
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), "native-check-package-set-"),
  );
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "versions.json");
  const manifest = {
    schema: "chainlesschain.native-package-set/v1",
    versions: {
      ...VERSIONS,
      cli: "0.166.104",
      vscode: "0.37.149",
      jetbrains: "0.4.166",
    },
  };
  fs.writeFileSync(file, JSON.stringify(manifest));
  const { versions, packageSetDigest } = loadNativePackageSet(file);
  const source = {
    versions,
    packageSetDigest,
    samples: [{ sampleId: "verify-03", versions, packageSetDigest }],
  };
  assert.doesNotThrow(() => assertNativePackageSet(source, file));
  assert.throws(
    () =>
      assertNativePackageSet(
        {
          ...source,
          samples: [{ ...source.samples[0], recoveryPolicy: "unbound-policy" }],
        },
        file,
      ),
    /recovery policy differs/u,
  );
  assert.throws(() => assertNativePackageSet(source));
  assert.throws(() =>
    assertNativePackageSet({ ...source, packageSetDigest: undefined }, file),
  );
  assert.throws(() =>
    assertNativePackageSet({ ...source, versions: VERSIONS }, file),
  );
  assert.throws(() =>
    assertNativePackageSet(
      { ...source, samples: [{ ...source.samples[0], versions: VERSIONS }] },
      file,
    ),
  );
  assert.throws(() =>
    assertNativePackageSet(
      {
        ...source,
        samples: [{ ...source.samples[0], packageSetDigest: undefined }],
      },
      file,
    ),
  );
  const legacy = {
    versions: VERSIONS,
    samples: [{ sampleId: "verify-03", versions: VERSIONS }],
  };
  assert.doesNotThrow(() => assertNativePackageSet(legacy));
  assert.throws(() => assertNativePackageSet(legacy, file));
  fs.appendFileSync(file, "\n");
  assert.throws(() => assertNativePackageSet(source, file));
});

test("accepts only exact bounded candidate bytes at the catalog path", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "native-check-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = "packages/cli/__tests__/regression.test.js",
    candidatePath = `verify-01/candidate/${file}`;
  fs.mkdirSync(path.dirname(path.join(root, candidatePath)), {
    recursive: true,
  });
  const bytes = Buffer.from("model delivery\n");
  fs.writeFileSync(path.join(root, candidatePath), bytes);
  const row = {
    sampleId: "verify-01",
    expectedFiles: [file],
    candidates: [
      {
        file,
        path: candidatePath,
        bytes: bytes.length,
        digest: "sha256:" + createHash("sha256").update(bytes).digest("hex"),
      },
    ],
  };
  assert.deepEqual(
    validateNativeCandidate(root, row, { expectedFiles: [file] })[0].bytes,
    bytes,
  );
  assert.throws(
    () =>
      validateNativeCandidate(
        root,
        row,
        { expectedFiles: [file] },
        { [file]: { digest: row.candidates[0].digest } },
      ),
    /candidate unchanged from initial workspace/u,
  );
  const initial = { [file]: { digest: row.candidates[0].digest } };
  const deferred = validateNativeCandidate(
    root,
    row,
    { expectedFiles: [file] },
    initial,
    { deferUnchanged: true },
  );
  const unchanged = assessCandidateChanges(deferred, initial);
  assert.equal(unchanged.passed, false);
  assert.match(unchanged.failure, /candidate unchanged/);
  assert.deepEqual(unchanged.files[0], {
    file,
    initialDigest: row.candidates[0].digest,
    candidateDigest: row.candidates[0].digest,
    bytes: bytes.length,
    changed: false,
  });
  fs.appendFileSync(path.join(root, candidatePath), "changed");
  assert.throws(
    () => validateNativeCandidate(root, row, { expectedFiles: [file] }),
    /digest mismatch/u,
  );
  assert.throws(
    () =>
      validateNativeCandidate(
        root,
        { ...row, candidates: [...row.candidates, ...row.candidates] },
        { expectedFiles: [file] },
      ),
    /duplicate/u,
  );
  assert.throws(() =>
    validateNativeCandidate(
      root,
      { ...row, candidates: [{ ...row.candidates[0], path: "other.txt" }] },
      { expectedFiles: [file] },
    ),
  );
});

test("canonical source stays exact and Windows mismatches require archive-derived evidence", () => {
  const frozen = { docs: { type: "directory" } };
  assert.deepEqual(assessFrozenBefore(frozen, frozen, "win32"), {
    exact: true,
    contentVerified: true,
    filenameEncoding: "utf8",
  });
  const extra = { ...frozen, injected: { type: "directory" } };
  assert.throws(() => assessFrozenBefore(frozen, extra, "win32"));
  assert.throws(() =>
    assessFrozenBefore(frozen, extra, "linux", {
      archiveBytes: Buffer.alloc(1024),
      canonicalSnapshot: frozen,
      expectedFiles: [],
    }),
  );
});

test("artifact paths reject traversal and alternate stream syntax", () => {
  for (const file of [
    "../secret",
    "/secret",
    "a/../../secret",
    "a\\secret",
    "C:/secret",
    "a:stream",
    "a//b",
    "./a",
  ])
    assert.throws(() => artifactFile(os.tmpdir(), file), /unsafe/u);
});

test("native initial tree must match all frozen content, permitting platform mode differences", () => {
  const frozen = {
    src: { type: "directory" },
    "src/file.js": {
      type: "file",
      bytes: 4,
      digest: "sha256:abc",
      mode: 0o755,
    },
  };
  const native = structuredClone(frozen);
  native["src/file.js"].mode = 0o644;
  assert.doesNotThrow(() => assertFrozenBefore(frozen, native));
  native["src/file.js"].digest = "sha256:modified";
  assert.throws(
    () => assertFrozenBefore(frozen, native),
    /initial bytes differ/u,
  );
  assert.throws(
    () =>
      assertFrozenBefore(frozen, { ...frozen, extra: { type: "directory" } }),
    /initial tree differs/u,
  );
});

test("native operator diagnostic retains only fixed guidance and numeric counts", async () => {
  const row = { generationPassed: true, candidateDelivery: { passed: true } };
  await runNativeAcceptanceStages(
    row,
    async (stage) =>
      stage === "setup"
        ? { pass: true }
        : {
            pass: false,
            tests: [{ kind: "candidate", total: 2 }],
            failure: {
              stage: "mutation",
              outcome: "behavior_change_survived",
              assertionFailures: 0,
              nonAssertionFailures: 0,
              detail: "private case name",
            },
          },
    () => {},
  );
  assert.equal(row.passed, false);
  assert.deepEqual(row.candidatePreflight, { status: "passed", tests: 2 });
  assert.deepEqual(row.operatorTestDiagnostic, {
    stage: "mutation",
    outcome: "behavior_change_survived",
    assertionFailures: 0,
    nonAssertionFailures: 0,
    guidance:
      "Add a negative control for the public behavior and assert the observable result.",
  });
});
