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

afterEach(() => checkCandidate.mockReset());

test("the operator preserves the first failure and confirms the corrected candidate once", async () => {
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
  checkCandidate.mockImplementation((_program, [, frozen], _options, done) => {
    const contents = fs.readFileSync(path.join(frozen, taskFile), "utf8");
    const diagnostic =
      contents === corrected
        ? { status: "passed" }
        : { status: "candidate-failed", ...issue };
    done(null, { stdout: JSON.stringify({ diagnostic }) });
  });

  let operator;
  try {
    // The process and Docker calls are mocked so this mailbox test also runs on Windows.
    const platform = Object.getOwnPropertyDescriptor(process, "platform");
    try {
      Object.defineProperty(process, "platform", {
        ...platform,
        value: "linux",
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
      status: "candidate-failed",
      ...issue,
      correction: { status: "passed", files: candidate(corrected) },
    });
    operator = null;
    expect(checkCandidate).toHaveBeenCalledTimes(2);
  } finally {
    await operator?.close();
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});
