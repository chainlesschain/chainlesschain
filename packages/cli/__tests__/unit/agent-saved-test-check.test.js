import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { ApprovalGate, APPROVAL_POLICY } from "@chainlesschain/session-core";
import { agentLoop } from "../helpers/test-model-egress.js";
import { snapshotDelivery } from "../../src/lib/workspace-delivery-receipt.js";
import { summarizeSavedTestExecution } from "../../src/lib/saved-test-execution.js";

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

it.each([
  {
    source: `const { test } = require("node:test"); test("works", () => {});`,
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
    expected: {
      status: "failed",
      exitCode: 1,
      executed: 0,
      failed: 0,
      loadFailures: 1,
    },
  },
  {
    source: `const { test } = require("node:test"); test("works", () => {});`,
    denied: true,
    expected: { status: "denied", exitCode: null, executed: null },
  },
])(
  "binds the actual test-process result and honors shell permissions ($expected.status)",
  async ({ source, expected, denied }) => {
    const cwd = fs.mkdtempSync(
      path.join(os.tmpdir(), "cc-saved-test-command-"),
    );
    const file = "new.test.cjs";
    const command = "node --test --test-reporter=tap new.test.cjs";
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
                          content: source,
                        }),
                      },
                    },
                  ],
                },
              };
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
            if (expected.loadFailures === 1) {
              expect(receipt.execution.firstError).toBe(
                "Error: fixture suite did not load",
              );
              expect(
                messages.some(
                  ({ content }) =>
                    typeof content === "string" &&
                    content.includes("fixture suite did not load"),
                ),
              ).toBe(true);
            }
            return { message: { role: "assistant", content: "Done." } };
          },
        },
      )) {
        if (event.type === "saved-test-check") receipt = event;
      }
      expect(calls).toBe(2);
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  },
);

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
