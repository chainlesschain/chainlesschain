import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  inspectCandidatePreflight,
  startNativeCandidatePreflight,
  candidateExecutionDiagnostic,
  deliveredPreflightStatus,
} from "../scripts/verify01-native-candidate-preflight.mjs";
import {
  checkPreflightGuest,
  localPreflightDocker,
  localPreflightHost,
  reviewDockerArgs,
  runReviewStage,
} from "../scripts/verify01-review-runtime.mjs";
import { requestCandidateVerdict } from "../src/lib/native-candidate-execution-preflight.js";

const imageId = "sha256:" + "a".repeat(64);
const files = ["folder/test.spec.mjs"];
const options = { files, imageId, deadline: Date.now() + 120000, env: {} };
const receipt = [{ path: files[0], digest: "sha256:" + "e".repeat(64) }];
const delivery = [{ file: files[0], digest: receipt[0].digest }];

test("a guest with an external interface, writable mount or different identity is disqualified", () => {
  const operator = { uid: 1000, gid: 1000 };
  const guest = {
    ...operator,
    interfaces: ["lo"],
    status: "CapEff:\t0000000000000000\nNoNewPrivs:\t1\n",
    mounts: ["/", "/workspace", "/review"]
      .map((x) => "1 2 3 / " + x + " ro,nosuid")
      .join("\n"),
  };
  checkPreflightGuest(guest, operator);
  for (const change of [
    { uid: 0 },
    { interfaces: [] },
    { interfaces: ["lo", "eth0"] },
    { status: "CapEff:\t001\nNoNewPrivs:\t1" },
    { status: "CapEff:\t0" },
    { mounts: guest.mounts.replace("/workspace ro", "/workspace rw") },
    { mounts: "" },
  ]) {
    assert.throws(() => checkPreflightGuest({ ...guest, ...change }, operator));
  }
});

test("Windows, macOS and Linux require a pinned, locally available Linux checker", () => {
  for (const [platform, engine] of [
    ["win32", "docker-desktop-linux"],
    ["darwin", "docker-desktop-linux"],
    ["linux", "linux-docker"],
  ]) {
    const calls = [];
    const ready = inspectCandidatePreflight(
      { ...options, platform },
      (bin, args, opts) => {
        assert.equal(bin, "docker");
        assert.equal(opts.shell, false);
        calls.push(args[0]);
        if (args[0] === "info") {
          assert.deepEqual(args, [
            "info",
            "--format",
            "{{.OSType}} {{.OperatingSystem}}",
          ]);
          return { status: 0, stdout: "linux Docker Desktop (containerized)" };
        }
        assert.deepEqual(args, [
          "image",
          "inspect",
          "--format",
          "{{.Id}} {{.Os}}",
          "node:22.12.0-bookworm",
        ]);
        return { status: 0, stdout: imageId + " linux\n" };
      },
    );
    assert.deepEqual(ready, { status: "ready", engine, imageId });
    assert.deepEqual(
      calls,
      platform === "linux" ? ["image"] : ["image", "info"],
    );
    for (const [reply, reason] of [
      [{ status: 0, stdout: imageId + " windows" }, "image-mismatch"],
      [
        { status: 0, stdout: "sha256:" + "0".repeat(64) + " linux" },
        "image-mismatch",
      ],
      [{ status: 1, stderr: "private" }, "local-image-unavailable"],
      [{ error: { code: "ETIMEDOUT" } }, "probe-timeout"],
    ])
      assert.deepEqual(
        inspectCandidatePreflight({ ...options, platform }, () => reply),
        { status: "unavailable", reason, deliveryStatus: "unchecked" },
      );
  }
});

test("Desktop checks reject remote overrides and unsuitable Docker engines", () => {
  for (const platform of ["win32", "darwin"]) {
    for (const env of [
      { DOCKER_HOST: "ssh://remote" },
      { DOCKER_CONTEXT: "remote" },
      { DOCKER_HOST: "tcp://127.0.0.1:2375" },
    ]) {
      const result = inspectCandidatePreflight(
        { ...options, platform, env },
        assert.fail,
      );
      assert.equal(result.reason, "nonlocal-docker-configuration");
      assert.equal(result.deliveryStatus, "unchecked");
    }
    for (const [info, reason] of [
      [
        { status: 0, stdout: "windows Docker Desktop" },
        "desktop-linux-unavailable",
      ],
      [{ status: 0, stdout: "linux other" }, "desktop-linux-unavailable"],
      [{ status: 1 }, "desktop-linux-unavailable"],
      [{ error: { code: "ETIMEDOUT" } }, "probe-timeout"],
    ]) {
      const result = inspectCandidatePreflight(
        { ...options, platform },
        (_, [action]) =>
          action === "image" ? { status: 0, stdout: imageId + " linux" } : info,
      );
      assert.deepEqual(result, {
        status: "unavailable",
        reason,
        deliveryStatus: "unchecked",
      });
    }
  }
});

test("only local platform sockets and separate pre-provisioned pins are eligible", () => {
  assert.equal(
    localPreflightHost("darwin", "/Users/example"),
    "unix:///Users/example/.docker/run/docker.sock",
  );
  assert.equal(
    localPreflightHost("win32"),
    "npipe:////./pipe/dockerDesktopLinuxEngine",
  );
  assert.equal(localPreflightHost("linux"), "unix:///var/run/docker.sock");
  assert.throws(() => localPreflightHost("darwin", "relative"));
  assert.throws(() => localPreflightHost("freebsd"));
  const workflow = fs.readFileSync(
    new URL(
      "../../../.github/workflows/verify01-native-task-campaign.yml",
      import.meta.url,
    ),
    "utf8",
  );
  const step = workflow
    .split("Use a pre-provisioned Docker Desktop checker when pinned")[1]
    .split("      - name:")[0];
  assert.match(step, /runner.os == 'Windows' \|\| runner.os == 'macOS'/u);
  assert.ok(step.includes("vars.CC_VERIFY01_MACOS_PREFLIGHT_IMAGE_ID"));
  assert.ok(step.includes("vars.CC_VERIFY01_WINDOWS_PREFLIGHT_IMAGE_ID"));
  assert.ok(
    step.includes(
      "if ($env:RUNNER_OS -eq 'macOS') { $env:MACOS_IMAGE } else { $env:WINDOWS_IMAGE }",
    ),
  );
  assert.ok(step.includes("-cmatch '\\Asha256:[a-f0-9]{64}\\z'"));
  assert.doesNotMatch(step, /docker pull/iu);
});

test("insufficient capabilities never extract a project or invoke an executor", () => {
  for (const [changes, reason] of [
    [{ files: ["guide.md"] }, "unsupported-deliverable"],
    [{ platform: "freebsd" }, "no-qualified-local-engine"],
    [{ imageId: "latest" }, "image-not-pinned"],
    [{ deadline: Date.now() }, "insufficient-time"],
  ]) {
    const skipped = inspectCandidatePreflight(
      { ...options, platform: "win32", ...changes },
      assert.fail,
    );
    assert.equal(skipped.reason, reason);
    assert.equal(skipped.deliveryStatus, "unchecked");
  }
  assert.equal(
    startNativeCandidatePreflight({
      ...options,
      imageId: undefined,
      extract: assert.fail,
    }).unchecked.deliveryStatus,
    "unchecked",
  );
});

test("preflight pins local Docker with no pull, network or writable candidate mount", () => {
  const workspace = path.resolve("working");
  const args = reviewDockerArgs({
    workspace,
    control: path.resolve("control"),
    containerName: "cc-test",
    command: ["node", "--version"],
    imageId,
    uid: 1000,
    gid: 1000,
  });
  localPreflightDocker(
    "docker",
    args,
    {
      env: {
        DOCKER_CONTEXT: "remote",
        DOCKER_HOST: "tcp://remote",
        API_KEY: "private",
      },
    },
    (command, argv, opts) => {
      assert.match(path.basename(command), /^docker(?:\.exe)?$/u);
      assert.deepEqual(argv.slice(0, 4), [
        "--host",
        localPreflightHost(),
        "run",
        "--pull=never",
      ]);
      assert.deepEqual(opts.env, {});
      assert.equal(argv[argv.indexOf("--network") + 1], "none");
      assert.equal(argv[argv.indexOf("--user") + 1], "1000:1000");
      assert.ok(argv.includes("--read-only"));
      assert.ok(
        argv.includes(
          "type=bind,source=" + workspace + ",target=/workspace,readonly",
        ),
      );
      assert.ok(argv.includes("no-new-privileges"));
    },
  );
});

test("desktop support cannot admit a native acceptance stage", () => {
  const original = Object.getOwnPropertyDescriptor(process, "platform");
  try {
    for (const platform of ["win32", "darwin"]) {
      Object.defineProperty(process, "platform", {
        ...original,
        value: platform,
      });
      for (const [stage, candidateOnly, baselineTests] of [
        ["check", true, []],
        ["setup", false, []],
        ["candidate-preflight", false, []],
        ["candidate-preflight", true, ["frozen.test.js"]],
      ]) {
        assert.throws(
          () =>
            runReviewStage(process.cwd(), { baselineTests }, stage, {
              candidateOnly,
              execute: assert.fail,
            }),
          /Linux strata/,
        );
      }
    }
  } finally {
    Object.defineProperty(process, "platform", original);
  }
});

test("an interrupted checker cannot certify a stale draft or trigger a correction", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-preflight-verdict-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  assert.equal(
    await requestCandidateVerdict(tmp, receipt, AbortSignal.abort()),
    null,
  );
  assert.equal(fs.existsSync(path.join(tmp, "request.json")), false);
  fs.writeFileSync(
    path.join(tmp, "response.json"),
    JSON.stringify({ status: "passed", id: "stale" }),
  );
  assert.equal(await requestCandidateVerdict(tmp, receipt), null);
  const preflight = { status: "passed", files: receipt };
  assert.equal(deliveredPreflightStatus(preflight, delivery), "passed");
  assert.equal(
    deliveredPreflightStatus(preflight, [
      { ...delivery[0], digest: "different" },
    ]),
    "unchecked",
  );
  assert.equal(
    deliveredPreflightStatus(
      { status: "passed", files: [{ path: files[0] }] },
      [{ file: files[0] }],
    ),
    "unchecked",
  );
  for (const [code, expected] of [
    ["TEST_LOAD_FAILED", "TEST_LOAD_FAILED"],
    ["CANDIDATE_REGRESSION", "CANDIDATE_ASSERTION_FAILED"],
    ["TEST_RUNNER_INTERRUPTED", undefined],
  ]) {
    const result = candidateExecutionDiagnostic(
      {
        stage: "candidate-preflight",
        pass: false,
        failure: {
          stage: "candidate",
          code,
          failedTests: [
            { outcome: "assertion_failure", messages: ["private"] },
          ],
        },
      },
      files,
    );
    assert.equal(result.status, expected ? "candidate-failed" : "unavailable");
    assert.equal(result.code, expected);
    assert(!JSON.stringify(result).includes("private"));
  }
});
