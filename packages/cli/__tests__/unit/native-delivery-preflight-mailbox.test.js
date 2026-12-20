import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import {
  confirmCandidateCorrection,
  requestCandidatePreflight,
} from "../../src/lib/native-candidate-execution-preflight.js";
import { startNativeCandidatePreflight } from "../../scripts/verify01-native-candidate-preflight.mjs";

const { checkCandidate } = vi.hoisted(() => ({ checkCandidate: vi.fn() }));

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal()),
  execFile: checkCandidate,
}));

vi.mock("../../scripts/verify01-review-runtime.mjs", () => ({
  REVIEW_IMAGE: "node:22.12.0-bookworm",
  localPreflightDocker: (_binary, args) => ({
    status: 0,
    stdout:
      args[0] === "info"
        ? "linux Docker Desktop"
        : "sha256:" + "a".repeat(64) + " linux",
  }),
  reviewEnvironment: () => ({}),
  reviewTestSupport: () => [],
  runReviewStage: () => ({ pass: true }),
}));

const taskFile = "verify-followup-04.test.js";
const candidate = (content) => [
  {
    path: taskFile,
    digest: `sha256:${createHash("sha256").update(content).digest("hex")}`,
  },
];

afterEach(() => {
  checkCandidate.mockReset();
  vi.unstubAllEnvs();
});

test.each(["linux", "win32", "darwin"])(
  "the %s operator preserves the failure and confirms the correction once",
  async (host) => {
    vi.stubEnv("DOCKER_HOST", undefined);
    vi.stubEnv("DOCKER_CONTEXT", undefined);
    const temporaryRoot = fs.realpathSync(os.tmpdir());
    const scratch = fs.mkdtempSync(
      path.join(temporaryRoot, "cc-preflight-mailbox-"),
    );
    expect(path.dirname(scratch)).toBe(temporaryRoot);
    const workspace = path.join(scratch, "workspace");
    fs.mkdirSync(workspace);
    const destination = path.join(workspace, taskFile);
    const initial = "expect(timeout).toBe(300000);\n";
    const corrected = "expect(timeout).toBe(200000);\n";
    const issue = {
      code: "CANDIDATE_ASSERTION_FAILED",
      path: taskFile,
      difference: "expected 300000 to be 200000",
    };
    checkCandidate.mockImplementation(
      (_program, [, frozen], _options, done) => {
        const contents = fs.readFileSync(path.join(frozen, taskFile), "utf8");
        const diagnostic =
          contents === corrected
            ? { status: "passed" }
            : { status: "candidate-failed", ...issue };
        done(null, { stdout: JSON.stringify({ diagnostic }) });
      },
    );

    let operator;
    try {
      // The process and Docker calls are mocked so this mailbox test also runs on Windows.
      const platform = Object.getOwnPropertyDescriptor(process, "platform");
      try {
        Object.defineProperty(process, "platform", {
          ...platform,
          value: host,
        });
        operator = startNativeCandidatePreflight({
          scratch,
          workspace,
          files: [taskFile],
          taskId: "verify-04",
          imageId: `sha256:${"a".repeat(64)}`,
          deadline: Date.now() + 120_000,
          extract: () => {},
        });
      } finally {
        Object.defineProperty(process, "platform", platform);
      }

      fs.writeFileSync(destination, initial);
      await expect(
        requestCandidatePreflight(
          operator.mailbox,
          candidate(initial),
          AbortSignal.timeout(5_000),
        ),
      ).resolves.toEqual(issue);
      fs.writeFileSync(destination, corrected);
      await expect(
        confirmCandidateCorrection(
          operator.mailbox,
          candidate(corrected),
          AbortSignal.timeout(5_000),
        ),
      ).resolves.toBe(true);
      await expect(operator.close()).resolves.toEqual({
        engine: host === "linux" ? "linux-docker" : "docker-desktop-linux",
        imageId: "sha256:" + "a".repeat(64),
        setupMs: expect.any(Number),
        elapsedMs: expect.any(Number),
        files: candidate(initial),
        status: "candidate-failed",
        ...issue,
        correction: {
          status: "passed",
          files: candidate(corrected),
          elapsedMs: expect.any(Number),
        },
      });
      operator = null;
      expect(checkCandidate).toHaveBeenCalledTimes(2);
    } finally {
      await operator?.close();
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  },
);
