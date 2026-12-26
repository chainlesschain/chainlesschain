import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { ApprovalGate, APPROVAL_POLICY } from "@chainlesschain/session-core";
import { agentLoop } from "../helpers/test-model-egress.js";
import { snapshotDelivery } from "../../src/lib/workspace-delivery-receipt.js";
import {
  savedTestExecutionFeedback,
  summarizeSavedTestExecution,
} from "../../src/lib/saved-test-execution.js";

it("reports the saved JavaScript test diagnostic before the next model request", async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "cc-saved-test-"));
  try {
    const file = "new.test.js";
    const deliveryCheckpointSnapshot = await snapshotDelivery(cwd, [file]);
    const events = [];
    let calls = 0;
    async function chatFn(input) {
      calls++;
      if (calls === 1)
        return {
          message: {
            role: "assistant",
            content: "",
            tool_calls: [
              {
                id: "save-test",
                type: "function",
                function: {
                  name: "write_file",
                  arguments: JSON.stringify({
                    path: file,
                    content: "test('case', () => dirname('a/b'));\n",
                  }),
                },
              },
            ],
          },
        };
      expect(
        events.some(
          (event) =>
            event.type === "iteration-warning" &&
            event.message.includes(
              "new.test.js:1 unbound-identifier (dirname)",
            ),
        ),
      ).toBe(true);
      expect(
        input.some((message) =>
          message.content?.includes("Tests have not run."),
        ),
      ).toBe(true);
      return {
        message: { role: "assistant", content: "The import is missing." },
      };
    }
    for await (const event of agentLoop(
      [{ role: "user", content: "Write the test." }],
      {
        provider: "ollama",
        model: "test-model",
        cwd,
        chatFn,
        deliveryCheckpointSnapshot,
        checkSavedTests: true,
      },
    ))
      events.push(event);
    expect(calls).toBe(2);
    expect(
      events.find(({ type }) => type === "saved-test-check"),
    ).toMatchObject({
      check: "javascript-static",
      inspected: [{ path: file, digest: expect.any(String) }],
      unverified: [],
      testExecution: "not-run",
      firstIssue: { path: file, code: "unbound-identifier", name: "dirname" },
    });
    expect(
      events.filter((event) => event.type === "iteration-warning"),
    ).toHaveLength(1);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

const passingTest = `const { test } = require("node:test"); test("works", () => {});`;
const executionCases = [
  {
    source: passingTest,
    feedback: /unverified.*command passed/i,
    expected: {
      status: "passed",
      exitCode: 0,
      executed: 1,
      failed: 0,
      loadFailures: 0,
    },
  },
  {
    source: `throw new Error("fixture suite did not load");`,
    feedback: /saved test validation failed/i,
    expected: {
      status: "failed",
      exitCode: 1,
      executed: 0,
      failed: 0,
      loadFailures: 1,
    },
  },
  {
    source: passingTest,
    denied: true,
    feedback: /saved test validation.*denied/i,
    expected: { status: "denied", exitCode: null, executed: null },
  },
  {
    source: passingTest,
    disabled: true,
    feedback: /saved test validation.*unavailable/i,
    expected: { status: "unavailable", exitCode: null, executed: null },
  },
  {
    source: 'console.log("ok");',
    command: "node new.test.cjs",
    feedback: /saved test validation.*unverified/i,
    expected: { status: "unverified", exitCode: 0, executed: null },
  },
  {
    source: `${passingTest}\nrequire("node:fs").appendFileSync(__filename, "// changed");`,
    feedback: /saved test files changed during validation/i,
    expected: { status: "workspace-changed", exitCode: 0, executed: 1 },
  },
];

it.each(
  executionCases.flatMap((example) =>
    [false, true].map((staticIssue) => ({ ...example, staticIssue })),
  ),
)(
  "reports the actual test result ($expected.status, static issue $staticIssue) before the next request",
  async ({
    source,
    expected,
    denied,
    disabled,
    feedback,
    command = "node --test --test-reporter=tap new.test.cjs",
    staticIssue,
  }) => {
    const cwd = fs.mkdtempSync(
      path.join(os.tmpdir(), "cc-saved-test-command-"),
    );
    const file = "new.test.cjs";
    const marker = path.join(cwd, "test-runs");
    const warnings = [];
    try {
      const deliveryCheckpointSnapshot = await snapshotDelivery(cwd, [file]);
      let calls = 0;
      let receipt;
      for await (const event of agentLoop(
        [{ role: "user", content: "Write the test." }],
        {
          provider: "ollama",
          model: "test-model",
          cwd,
          deliveryCheckpointSnapshot,
          checkSavedTests: true,
          savedTestCommand: command,
          approvalGate: new ApprovalGate({
            defaultPolicy: APPROVAL_POLICY.STRICT,
            confirm: async () => true,
          }),
          ...(denied ? { permissionRules: { deny: ["Bash"] } } : {}),
          ...(disabled ? { disabledTools: ["run_shell"] } : {}),
          async chatFn(messages) {
            if (calls++ === 0)
              return {
                message: {
                  role: "assistant",
                  tool_calls: [
                    {
                      id: "save-test-command",
                      type: "function",
                      function: {
                        name: "write_file",
                        arguments: JSON.stringify({
                          path: file,
                          content: [
                            ...(staticIssue
                              ? ["const inactive = () => missingHelper();"]
                              : []),
                            'require("node:fs").appendFileSync("test-runs", "1");',
                            source,
                          ].join("\n"),
                        }),
                      },
                    },
                  ],
                },
              };
            if (expected.status === "passed") {
              expect(receipt.testExecution).toBe("unverified");
              expect(receipt.execution.testScope.missing).toEqual([file]);
            }
            expect(receipt.execution).toMatchObject({
              command,
              ...(!denied && expected.status === "passed"
                ? { firstError: null }
                : {}),
              files: [
                { path: file, digest: expect.stringMatching(/^sha256:/u) },
              ],
              ...expected,
            });
            const prompt = messages
              .filter(({ role }) => role === "user")
              .map(({ content }) => content)
              .join("\n");
            expect(prompt).toMatch(feedback);
            expect(prompt).not.toContain("Tests have not run.");
            if (staticIssue && expected.status === "workspace-changed") {
              expect(receipt.firstIssue).toBeNull();
              expect(prompt).not.toContain(
                "unbound-identifier (missingHelper)",
              );
              expect(warnings).toHaveLength(0);
            } else if (staticIssue) {
              expect(prompt).toContain("unbound-identifier (missingHelper)");
              expect(warnings).toHaveLength(1);
              expect(warnings.join("\n")).not.toContain("Tests have not run.");
            }
            if (expected.status === "workspace-changed") {
              expect(prompt).not.toContain("Saved test validation passed");
            }
            if (expected.loadFailures === 1) {
              expect(receipt.execution.firstError).toBe(
                "Error: fixture suite did not load",
              );
              expect(prompt).toContain(receipt.execution.firstError);
            }
            return { message: { role: "assistant", content: "Done." } };
          },
        },
      )) {
        if (event.type === "saved-test-check") receipt = event;
        if (event.type === "iteration-warning") warnings.push(event.message);
      }
      expect(calls).toBe(2);
      if (denied || disabled) expect(fs.existsSync(marker)).toBe(false);
      else expect(fs.readFileSync(marker, "utf8")).toBe("1");
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  },
);

it("keeps the test command, secrets and raw process output out of model feedback", () => {
  const token = "sample-token-for-redaction-only";
  const execution = summarizeSavedTestExecution("private-command", {
    exitCode: 1,
    stderr: `Error: Authorization: Bearer ${token} ${"x".repeat(400)}trailer\nraw stack`,
  });
  const feedback = savedTestExecutionFeedback(execution);
  expect(execution.firstError).toHaveLength(360);
  expect(feedback).toContain("[REDACTED]");
  expect(feedback).not.toContain(token);
  expect(feedback).not.toMatch(/private-command|trailer|raw stack/);
});

it("does not report success when process cleanup was not confirmed", () => {
  const execution = summarizeSavedTestExecution("test command", {
    exitCode: 0,
    stdout: '{"numPassedTests":1,"numFailedTests":0}',
    executionOutcome: "completed-cleanup-unknown",
  });
  expect(execution.status).toBe("outcome-unknown");
  expect(savedTestExecutionFeedback(execution)).toContain("unknown outcome");
});

it("keeps unavailable and unknown test counts distinct from an empty JSON summary", () => {
  const check = (result) => summarizeSavedTestExecution("test command", result);
  expect(check({ exitCode: 0, stdout: "ok" })).toMatchObject({
    status: "unverified",
    executed: null,
  });
  expect(
    check({ exitCode: 0, stdout: '{"numPassedTests":0,"numFailedTests":0}' }),
  ).toMatchObject({
    status: "unverified",
    executed: 0,
  });
  expect(
    check({
      exitCode: 0,
      stdout: '{"numPassedTests":2,"numFailedTests":0}',
      stdout_truncated: true,
    }),
  ).toMatchObject({
    status: "unverified",
    executed: null,
  });
});

it("distinguishes wrapper success, suite failure and target coverage", () => {
  const check = (extra = {}) =>
    summarizeSavedTestExecution(
      "vitest run",
      {
        exitCode: 0,
        stdout: JSON.stringify({
          success: true,
          numPassedTests: 1,
          numFailedTests: 0,
          testResults: [
            {
              name: "other.test.js",
              status: "passed",
              assertionResults: [{ status: "passed" }],
            },
          ],
          ...extra,
        }),
      },
      { cwd: process.cwd(), files: [{ path: "target.test.js" }] },
    );
  for (const row of [
    { success: false },
    { numFailedTestSuites: 1 },
    { testResults: [{ status: "failed" }] },
  ])
    expect(check(row).status).toBe("failed");
  expect(check().testScope).toMatchObject({
    status: "unverified",
    missing: ["target.test.js"],
  });
  const suite = {
    name: path.resolve("target.test.js"),
    status: "passed",
    assertionResults: [{ status: "passed" }],
  };
  expect(check({ testResults: [suite] }).testScope.status).toBe("passed");
  expect(
    check({ testResults: [{ ...suite, assertionResults: [] }] }).testScope
      .status,
  ).toBe("unverified");
  expect(check({ testResults: [suite, suite] }).testScope.status).toBe(
    "unverified",
  );
});

it("explains aggregate-only reports without recommending an identical rerun", () => {
  const result = summarizeSavedTestExecution(
    "private command",
    {
      exitCode: 0,
      stdout: "TAP version 13\n# tests 7\n# suites 0\n# pass 7\n# fail 0\n",
    },
    { cwd: process.cwd(), files: [{ path: "pricing.test.mjs" }] },
  );
  expect(result.testScope.reason).toBe("aggregate-only");
  expect(savedTestExecutionFeedback(result)).toContain("passed (7 tests)");
  expect(savedTestExecutionFeedback(result)).not.toContain("private command");
  expect(savedTestExecutionFeedback(result)).toContain(
    "Do not run the identical command",
  );
});

it("keeps explicit failures even when a JSON reporter omits assertion totals", () => {
  for (const report of [
    { success: false },
    { numFailedTests: 1 },
    { numRuntimeErrorTestSuites: 1 },
    { testResults: [{ status: "failed" }] },
  ]) {
    const result = summarizeSavedTestExecution("test", {
      exitCode: 0,
      stdout: JSON.stringify(report),
    });
    expect(result).toMatchObject({ status: "failed", executed: null });
  }
});

it("shows only safe expected and actual scalars from the first TAP failure", () => {
  const stdout = [
    "TAP version 13",
    "not ok 1 - stale handle",
    "  ---",
    "  location: 'private-dir'",
    "  code: 'ERR_ASSERTION'",
    "  expected: false",
    "  actual: true",
    "  ...",
    "# tests 9",
    "# suites 0",
    "# pass 8",
    "# fail 1",
    "",
  ].join("\r\n");
  const report = summarizeSavedTestExecution("test", { stdout, exitCode: 1 });
  expect(report.assertion).toEqual({ expected: "false", actual: "true" });
  expect(savedTestExecutionFeedback(report)).toContain(
    "9 executed, 1 failed. Expected false, actual true",
  );
  expect(savedTestExecutionFeedback(report)).toContain("8 passed");
  expect(savedTestExecutionFeedback(report)).toContain(
    "Do not repeat the same command",
  );
  for (const overrides of [
    { failed: 2 },
    { loadFailures: 1 },
    { assertion: null },
  ]) {
    expect(
      savedTestExecutionFeedback({ ...report, ...overrides }),
    ).not.toContain("Do not repeat");
  }
  expect(savedTestExecutionFeedback(report)).not.toContain("private-dir");
  expect(
    summarizeSavedTestExecution("test", {
      stdout: stdout.replace("actual: true", "actual: 'private'"),
      exitCode: 1,
    }).assertion,
  ).toBeUndefined();
});

it("rejects wrapped TAP cancellations and ambiguous concatenated reports", () => {
  const tap =
    "TAP version 13\n1..2\n# tests 2\n# suites 0\n# pass 1\n# fail 0\n# cancelled 1\n# skipped 0\n# todo 0\n# duration_ms 8.1\n";
  const check = (stdout) =>
    summarizeSavedTestExecution("test", { exitCode: 0, stdout });
  const cancelled = check(tap);
  expect(cancelled).toMatchObject({
    status: "failed",
    executed: 1,
    failed: 0,
    cancelled: 1,
  });
  expect(savedTestExecutionFeedback(cancelled)).toContain("1 cancelled");
  const green = tap
    .replace("cancelled 1", "cancelled 0")
    .replace("pass 1", "pass 2");
  expect(check(green.replaceAll("\n", "\r\n")).status).toBe("passed");
  expect(check(tap + green).status).toBe("failed");
  expect(check(green + green).status).toBe("unverified");
  expect(check(green + "# fail 1\n").status).toBe("failed");
  expect(check(green.replace("pass 2", "pass 1")).status).toBe("unverified");
  expect(
    check(green.replace("pass 2", "pass 1").replace("skipped 0", "skipped 1"))
      .status,
  ).toBe("passed");
  expect(check(green.replace("cancelled 0", "cancelled unknown")).status).toBe(
    "unverified",
  );
});
it("does not confirm a target from inconsistent JSON assertion counts", () => {
  const suite = {
    name: "target.test.js",
    status: "passed",
    assertionResults: [{ status: "passed" }, { status: "passed" }],
  };
  const receipt = summarizeSavedTestExecution(
    "test",
    {
      exitCode: 0,
      stdout: JSON.stringify({
        numPassedTests: 1,
        numFailedTests: 0,
        testResults: [suite],
      }),
    },
    { cwd: process.cwd(), files: [{ path: suite.name }] },
  );
  expect(receipt.status).toBe("unverified");
  expect(receipt.testScope.covered).toEqual([]);
});
