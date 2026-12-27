import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { verifyAgentTerminal } from "../src/lib/eval/stream-terminal.js";
import {
  nativeCliSelfCheck,
  inspectionStream,
  inspectNativeChangeReview,
  usesNativeDeliveryRecovery,
} from "../scripts/verify01-native-task-campaign.mjs";
import { inspectModelTrace } from "../scripts/verify01-volcengine-task-diagnostic.mjs";
import { assessNativeGeneration } from "../scripts/verify01-native-task-checker.mjs";
import { inspectNativeCandidate } from "../src/lib/native-candidate-static-preflight.js";
import {
  candidateExecutionDiagnostic,
  candidatePreflightBehaviorSpec,
  copyPreflightCandidates,
  deliveredPreflightStatus,
} from "../scripts/verify01-native-candidate-preflight.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_21,
  NATIVE_TASK_ERRATA_22,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";
import {
  candidatePreflightIssue,
  candidatePreflightPrompt,
  requestCandidatePreflight,
} from "../src/lib/native-candidate-execution-preflight.js";
import { createHash } from "node:crypto";

test("new draft preflight includes the later cached-input control for the Linux CLI first run", () => {
  const taskId = "verify-04";
  const later = candidatePreflightBehaviorSpec(
    taskId,
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_22,
  );
  const acceptance = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_22,
  ).find((spec) => spec.taskId === taskId);
  assert.deepEqual(later, {
    sourcePath: acceptance.sourcePath,
    mutants: acceptance.mutants,
  });
  assert.equal(
    later.mutants[1].name,
    "drop-cache-tokens-from-request-threshold",
  );
  assert.deepEqual(
    candidatePreflightBehaviorSpec(
      taskId,
      NATIVE_TASK_EDITION_2,
      NATIVE_TASK_ERRATA_21,
    ),
    { sourcePath: later.sourcePath, mutants: later.mutants.slice(0, 1) },
  );
});

test("a preflight pass covers only the precise files present in the delivery", () => {
  const files = (digest) => [{ path: "test.js", digest }];
  const preflight = {
    status: "passed",
    files: files("first"),
    finalChecks: [{ status: "candidate-failed", files: files("changed") }],
  };
  const delivered = (digest) => [{ file: "test.js", digest }];
  assert.equal(
    deliveredPreflightStatus(preflight, delivered("first")),
    "passed",
  );
  assert.equal(
    deliveredPreflightStatus(preflight, delivered("changed")),
    "candidate-failed",
  );
  assert.equal(
    deliveredPreflightStatus(preflight, delivered("untested")),
    "unchecked",
  );
  assert.equal(deliveredPreflightStatus(preflight, []), "unchecked");
});
import {
  snapshotNativeCandidates,
  jetBrainsCheckpointFailureCode,
} from "../../jetbrains-plugin/scripts/verify01-native-task-adapter.mjs";
import {
  createLkDiagnosticBroker,
  LK_BROKER,
} from "../scripts/verify01-lk-diagnostic-broker.mjs";

const result = {
  type: "result",
  subtype: "success",
  is_error: false,
  result: "完成😀",
  usage: {
    input_tokens: 10,
    output_tokens: 2,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  },
};
const stream = (rows) => rows.map(JSON.stringify).join("\n") + "\n";

function savedCandidateInspector(t) {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "cc-static-preflight-"),
  );
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = "probe.test.js";
  return (source) => {
    fs.writeFileSync(path.join(directory, file), source);
    return inspectNativeCandidate(directory, [
      {
        path: file,
        status: "changed",
        digest: `sha256:${createHash("sha256").update(source).digest("hex")}`,
      },
    ]);
  };
}

test("preflight recognizes Vitest globals and reports an unknown name", async (t) => {
  const issueFor = savedCandidateInspector(t);
  const source = [
    "aroundAll(async (run) => { await run(); });",
    "aroundEach(async (run) => { await run(); });",
    "it('checks values', () => {",
    "  chai.expect(1).to.equal(1);",
    "  expectTypeOf(1).toBeNumber();",
    "  assertType(1);",
    "});",
  ].join("\n");
  assert.deepEqual(await issueFor(source), []);
  assert.deepEqual(
    await issueFor(source.replace("chai.expect", "chii.expect")),
    [
      {
        path: "probe.test.js",
        code: "unbound-identifier",
        name: "chii",
        line: 4,
      },
    ],
  );
});

test("saved tests with await in a synchronous callback receive a specific repair hint", async (t) => {
  const issueFor = savedCandidateInspector(t);
  const file = "probe.test.js";
  const callback =
    'it("reads the fixture", () => {\n  await Promise.resolve();\n});\n';
  assert.deepEqual(await issueFor(callback), [
    {
      path: file,
      code: "javascript-syntax",
      line: 2,
      hint: "Use an async function for the callback that awaits this operation.",
    },
  ]);
  assert.deepEqual(
    await issueFor(callback.replace("() =>", "async () =>")),
    [],
  );
});

test("a stale candidate preflight reply cannot trigger a repair", async (t) => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "cc-preflight-response-"),
  );
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const files = [{ path: "probe.test.js", digest: "sha256:" + "a".repeat(64) }];
  fs.writeFileSync(
    path.join(directory, "response.json"),
    JSON.stringify({
      id: "old-request",
      status: "candidate-failed",
      path: files[0].path,
      code: "TEST_LOAD_FAILED",
    }),
  );
  assert.equal(await requestCandidatePreflight(directory, files), null);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(directory, "request.json"))).files,
    files,
  );
});

test("dispatch precondition diagnostic admits only a fixed reason and matching implementation frame", () => {
  const file = "packages/cli/__tests__/verify-followup-05.test.js";
  const first =
    "Error: AgentRouter model dispatch requires an authenticated evolution composition";
  const frame =
    "    at AgentRouter.dispatch (/workspace/packages/cli/src/lib/agent-router.js:276:21)";
  const diagnostic = (line, stack) =>
    candidateExecutionDiagnostic(
      {
        pass: false,
        failure: {
          stage: "candidate",
          code: "CANDIDATE_REGRESSION",
          failedTests: [
            {
              outcome: "non_assertion_failure",
              messages: [
                [
                  line,
                  stack,
                  `    at /workspace/${file}:62:37`,
                  "untrusted detail",
                ].join("\n"),
              ],
            },
          ],
        },
      },
      [file],
    );
  const exact = diagnostic(first, frame);
  assert.equal(exact.reason, "authenticated-dispatch-required");
  assert.equal(exact.line, 62);
  assert.equal(JSON.stringify(exact).includes("untrusted detail"), false);
  assert.equal(diagnostic(first + " suffix", frame).reason, undefined);
  assert.equal(
    diagnostic(first, "    at someCandidate (/workspace/test.js:1:1)").reason,
    undefined,
  );
  assert.equal(
    candidatePreflightIssue({ ...exact, reason: "untrusted detail" }, [
      { path: file },
    ]).reason,
    undefined,
  );
});

test("behavior preflight returns an actionable verdict without exposing the changed source", () => {
  const file = "packages/cli/__tests__/example.test.js";
  const receipt = {
    pass: false,
    stage: "candidate-preflight",
    detail: "candidate tests did not reject the behavioral mutant",
    failedMutation: {
      name: "operator-only change",
      sourceSha256: "private digest",
    },
  };
  const safeIssue = {
    status: "candidate-failed",
    code: "CANDIDATE_BEHAVIOR_NOT_DETECTED",
    path: file,
  };
  assert.deepEqual(candidateExecutionDiagnostic(receipt, [file]), safeIssue);
  const { status, ...payload } = safeIssue;
  assert.deepEqual(
    candidatePreflightIssue(safeIssue, [{ path: file }]),
    payload,
  );
  assert.equal(status, "candidate-failed");
  assert.equal(
    candidateExecutionDiagnostic({ ...receipt, stage: "check" }, [file]).status,
    "unavailable",
  );
  assert.equal(
    candidateExecutionDiagnostic({ ...receipt, cleanupFailure: "unfenced" }, [
      file,
    ]).status,
    "unavailable",
  );
});

test("signed draft feedback covers the public task while historical prompts stay unchanged", () => {
  const missing = {
    code: "CANDIDATE_BEHAVIOR_NOT_DETECTED",
    path: "example.test.js",
  };
  const historical = candidatePreflightPrompt(missing);
  assert.match(historical, /fix confirmed test issues once/u);
  const current = candidatePreflightPrompt(missing, { incremental: true });
  assert.match(current, /each requirement in the public task/u);
  assert.match(current, /an actual assertion in the saved draft/u);
  assert.match(current, /proves it reached the intended behavior/u);
  assert.match(
    current,
    /fallback, early return or a different rejection path/u,
  );
  assert.match(current, /edit the current draft incrementally/u);
  assert.match(current, /Independent acceptance has not run/u);
  assert.doesNotMatch(current, /fix confirmed test issues once/u);
});

test("public candidate fixture errors release only a fixed reason with a matching stack", () => {
  const file = "tests/example.test.js";
  const candidateFrame = `    at myFixture (/workspace/${file}:35:21)`;
  const imported =
    "TypeError: (0 , __vite_ssr_import_2__.candidateSecret) is not a function";
  const missingReceiver =
    "TypeError: Cannot read properties of undefined (reading 'candidateSecret')";
  const method = "TypeError: this.receiver.candidateSecret is not a function";
  const sourceFrame =
    "    at Service.execute (/workspace/packages/cli/src/lib/service.js:225:10)";
  const matcherFrame =
    "    at assertIsMock (file:///workspace/node_modules/@vitest/expect/dist/index.js:1431:10)";
  const spy =
    "TypeError: [AsyncFunction candidateSecret] is not a spy or a call to a spy!";
  const getter =
    "TypeError: Cannot set property candidateSecret of #<Fixture> which has only a getter";
  const missing =
    'Error: The property "candidateSecret" is not defined on the object.';
  const assertFrame =
    "    at assert (file:///workspace/node_modules/@vitest/spy/dist/index.js:279:9)";
  const spyOnFrame =
    "    at Object.spyOn (file:///workspace/node_modules/@vitest/spy/dist/index.js:194:2)";
  const contextDigest =
    "ContextMemoryKernelError: ContextItem digest does not match canonical content";
  const kernelFrame =
    "    at kernelError (/workspace/packages/context-memory-kernel/lib/errors.js:15:10)";
  const normalizeFrame =
    "    at normalizeContextItem (/workspace/packages/context-memory-kernel/lib/contracts.js:292:11)";
  const sourceDigest = "ContextMemoryKernelError: sourceRef.digest must be ";
  const invalidArgumentFrame =
    "    at invalidArgument (/workspace/packages/context-memory-kernel/lib/errors.js:19:10)";
  const boundedStringFrame =
    "    at boundedString (/workspace/packages/context-memory-kernel/lib/contracts.js:45:11)";
  const digestFrame =
    "    at digestValue (/workspace/packages/context-memory-kernel/lib/contracts.js:57:18)";
  const referenceFrame =
    "    at normalizeSourceRef (/workspace/packages/context-memory-kernel/lib/contracts.js:121:53)";
  const journal = [
    "BackgroundInteractionPersistenceError: Background interaction journal write failed for candidateSecret: session candidateSecret session must contain exactly one session_start event",
    "    at persistBackgroundInteractionJournal (/workspace/packages/cli/src/lib/background-interaction-journal.js:530:11)",
    "    at updateBackgroundInteractionJournal (/workspace/packages/cli/src/lib/background-interaction-journal.js:598:7)",
  ];
  const numeric = [
    'TypeError: actual value must be number or bigint, received "undefined"',
    "    at assertTypes (file:///workspace/node_modules/@vitest/utils/dist/helpers.js:56:9)",
    "    at Proxy.<anonymous> (file:///workspace/node_modules/@vitest/expect/dist/index.js:1338:3)",
    "    at Proxy.<anonymous> (file:///workspace/node_modules/@vitest/expect/dist/index.js:1156:15)",
    "    at Proxy.methodWrapper (file:///workspace/node_modules/chai/index.js:1700:25)",
  ];
  const lkFrame =
    "    at normalizeLkAccountPart (/workspace/packages/cli/src/lib/lk-account-api.cjs:35:11)";
  const original = (messages, outcome = "non_assertion_failure") => ({
    stage: "candidate-preflight",
    failure: {
      stage: "candidate",
      code: "CANDIDATE_REGRESSION",
      failedTests: [
        {
          outcome,
          name: "untrusted test title",
          messages: [messages.join("\n")],
        },
      ],
    },
  });
  const project = (receipt) => candidateExecutionDiagnostic(receipt, [file]);
  for (const [message, reason] of [
    [[...journal, candidateFrame], "journal-session-start-count"],
    [[...numeric, candidateFrame], "numeric-assertion-missing"],
    [[spy, matcherFrame, candidateFrame], "spy-required"],
    [
      [spy.replace("AsyncFunction", "Function"), matcherFrame, candidateFrame],
      "spy-required",
    ],
    [[getter, candidateFrame], "read-only-property"],
    [
      ["Error: Invalid account response", lkFrame, candidateFrame],
      "lk-account-response-argument",
    ],
    [
      ["Error: Invalid pricing response", lkFrame, candidateFrame],
      "lk-pricing-response-shape",
    ],
    [[imported, candidateFrame], "import-not-callable"],
    [[missingReceiver, candidateFrame], "property-receiver-missing"],
    [[method, candidateFrame], "candidate-method-not-callable"],
    [
      [missingReceiver.replace("undefined", "null"), candidateFrame],
      "property-receiver-missing",
    ],
    [
      [contextDigest, kernelFrame, normalizeFrame, candidateFrame],
      "context-item-digest-mismatch",
    ],
    [
      [
        sourceDigest + "a string between 71 and 71 characters",
        kernelFrame,
        invalidArgumentFrame,
        boundedStringFrame,
        digestFrame,
        referenceFrame,
        normalizeFrame,
        candidateFrame,
      ],
      "context-source-digest-invalid",
    ],
    [
      [
        sourceDigest + "a sha256 digest",
        kernelFrame,
        invalidArgumentFrame,
        digestFrame,
        referenceFrame,
        normalizeFrame,
        candidateFrame,
      ],
      "context-source-digest-invalid",
    ],
    [
      [method, sourceFrame, "    at /workspace/tests/example.test.js:35:21"],
      "method-not-callable",
    ],
    [[missing, assertFrame, spyOnFrame, candidateFrame], "spy-target-missing"],
    [
      [
        missing.replace("the object", "the function"),
        assertFrame,
        spyOnFrame,
        candidateFrame,
      ],
      "spy-target-missing",
    ],
  ]) {
    const receipt = original(message);
    const safe = {
      code: "CANDIDATE_EXECUTION_FAILED",
      path: file,
      line: 35,
      reason,
    };
    assert.deepEqual(project(receipt), { status: "candidate-failed", ...safe });
    const response = {
      ...project(receipt),
      stdout: "untrusted",
      difference: "expected 3 to be 2",
    };
    assert.deepEqual(candidatePreflightIssue(response, [{ path: file }]), safe);
    if (
      reason === "journal-session-start-count" ||
      reason === "numeric-assertion-missing"
    ) {
      const prompt = candidatePreflightPrompt(safe);
      assert.match(
        prompt,
        reason === "journal-session-start-count"
          ? /exactly one session_start/u
          : /numeric assertion/u,
      );
      assert.doesNotMatch(
        prompt,
        /candidateSecret|@vitest|background-interaction-journal/u,
      );
    }
    if (reason === "method-not-callable") {
      const prompt = candidatePreflightPrompt(safe);
      assert.match(prompt, /injected fixture/u);
      assert.doesNotMatch(
        prompt,
        /candidateSecret|service\.js|Service\.execute/u,
      );
    }
    if (reason === "candidate-method-not-callable") {
      const prompt = candidatePreflightPrompt(safe);
      assert.match(prompt, /actual API|exports/u);
      assert.doesNotMatch(prompt, /candidateSecret|this\.receiver/u);
    }
    if (reason === "import-not-callable") {
      const prompt = candidatePreflightPrompt(safe);
      assert.match(prompt, /target module's actual exports/u);
      assert.doesNotMatch(prompt, /candidateSecret|__vite_ssr_import_2__/u);
    }
    for (const code of [
      "CANDIDATE_ASSERTION_FAILED",
      "CANDIDATE_BEHAVIOR_NOT_DETECTED",
      "TEST_LOAD_FAILED",
    ]) {
      assert.equal(
        candidatePreflightIssue({ ...response, code }, [{ path: file }]).reason,
        undefined,
      );
    }
    for (const other of [
      { ...receipt, failure: { ...receipt.failure, stage: "mutant" } },
      { ...receipt, stage: "setup" },
      { ...receipt, failedMutation: { name: "private" } },
      { ...receipt, cleanupFailure: "private" },
    ])
      assert.deepEqual(project(other), { status: "unavailable" });
  }
  const mixed = original([
    "Error: Invalid account response",
    lkFrame,
    candidateFrame,
  ]);
  mixed.failure.failedTests.unshift(
    ...original(
      ["AssertionError: expected false to be true", candidateFrame],
      "assertion_failure",
    ).failure.failedTests,
  );
  assert.equal(project(mixed).reason, "lk-account-response-argument");
  assert.equal(
    project(original(["Error: Invalid account response", candidateFrame]))
      .reason,
    undefined,
  );
  for (const lines of [
    [journal[0], candidateFrame],
    [
      journal[0].replace("session candidateSecret", "session other"),
      ...journal.slice(1),
      candidateFrame,
    ],
    [...journal, sourceFrame, candidateFrame],
    [...numeric.slice(0, -1), candidateFrame],
    [...numeric, sourceFrame, candidateFrame],
    [spy, candidateFrame],
    [imported, sourceFrame, candidateFrame],
    [imported + " suffix", candidateFrame],
    [imported, candidateFrame.replace(file, "private.js")],
    [missingReceiver, sourceFrame, candidateFrame],
    [missingReceiver + " suffix", candidateFrame],
    [sourceDigest + "a sha256 digest", kernelFrame, candidateFrame],
    [method, candidateFrame.replace(file, "private.js"), candidateFrame],
    [method.replace("candidateSecret", "x".repeat(129)), candidateFrame],
    [method, sourceFrame.replace("src/", "hidden/"), candidateFrame],
    [method, sourceFrame, sourceFrame, candidateFrame],
    [method + " suffix", sourceFrame, candidateFrame],
    [spy, matcherFrame.replace("@vitest", "other"), candidateFrame],
    [spy + " suffix", matcherFrame, candidateFrame],
    [spy, matcherFrame, "not a frame: " + candidateFrame],
    [getter, candidateFrame.replace(file, "private.js"), candidateFrame],
    [contextDigest, normalizeFrame, candidateFrame],
    [
      contextDigest,
      kernelFrame,
      normalizeFrame.replace("/lib/", "/test/"),
      candidateFrame,
    ],
    [
      contextDigest,
      kernelFrame,
      normalizeFrame,
      candidateFrame.replace(file, "private.js"),
    ],
    ["Error: " + getter, candidateFrame],
    [missing, candidateFrame],
    [
      missing,
      assertFrame,
      spyOnFrame.replace("@vitest/spy", "other/spy"),
      candidateFrame,
    ],
    [
      missing,
      assertFrame.replace("at assert ", "at spyOn "),
      spyOnFrame,
      candidateFrame,
    ],
    [
      missing,
      assertFrame,
      spyOnFrame,
      candidateFrame.replace(file, "other.js"),
      candidateFrame,
    ],
    [missing + " suffix", assertFrame, spyOnFrame, candidateFrame],
  ])
    assert.equal(project(original(lines)).reason, undefined);
  assert.equal(
    project(original([getter, candidateFrame], "assertion_failure")).reason,
    undefined,
  );
});

test("Vitest length diagnostics distinguish the wrong value shape from numeric lengths", () => {
  const file = "tests/example.test.js";
  const project = (headline) =>
    candidateExecutionDiagnostic(
      {
        stage: "candidate-preflight",
        failure: {
          stage: "candidate",
          code: "CANDIDATE_REGRESSION",
          failedTests: [
            {
              outcome: "assertion_failure",
              messages: [
                `${headline}\r\n    at /workspace/${file}:42:8\nprivate stack`,
              ],
            },
          ],
        },
      },
      [file],
    );
  const base = {
    status: "candidate-failed",
    code: "CANDIDATE_ASSERTION_FAILED",
    path: file,
    line: 42,
  };
  const message = (expected, actual) =>
    `AssertionError: expected [private] to have a length of ${expected} but got ${actual}`;
  for (const zero of ["0", "+0"]) {
    assert.deepEqual(project(message(1, zero)), {
      ...base,
      lengths: { expected: 1, actual: 0 },
    });
    assert.deepEqual(project(message(zero, 2)), {
      ...base,
      lengths: { expected: 0, actual: 2 },
    });
  }
  for (const invalid of [
    "+123",
    "+00",
    "-0",
    "9007199254740992",
    "9".repeat(128),
  ]) {
    assert.deepEqual(project(message(invalid, 1)), base);
    assert.deepEqual(project(message(1, invalid)), base);
  }
  for (const header of [
    message(1, "+0").replace("AssertionError", "TypeError"),
    "AssertionError: other failure\n" + message(1, "+0"),
    message(1, "\n+0"),
    message(1, "+0") + " private suffix",
  ]) {
    assert.deepEqual(project(header), base);
  }
  const missingLength =
    "AssertionError: expected { candidateSecret: true } to have property 'length'";
  const matcherFrame =
    "    at Proxy.<anonymous> (file:///workspace/node_modules/@vitest/expect/dist/index.js:1389:20)";
  assert.deepEqual(project(missingLength), base);
  const issue = project(`${missingLength}\n${matcherFrame}`);
  assert.deepEqual(issue, { ...base, reason: "length-property-missing" });
  const feedback = candidatePreflightPrompt(issue);
  assert.match(feedback, /intended collection or count field/u);
  assert.doesNotMatch(feedback, /candidateSecret/u);
  assert.equal(
    candidatePreflightIssue({ ...issue, code: "CANDIDATE_EXECUTION_FAILED" }, [
      { path: file },
    ]).reason,
    undefined,
  );
  const missingThrow = "AssertionError: expected [Function] to throw an error";
  assert.deepEqual(project(missingThrow), base);
  assert.deepEqual(
    project(`${missingThrow} private text\n${matcherFrame}`),
    base,
  );
  const throwIssue = project(`${missingThrow}\n${matcherFrame}`);
  assert.deepEqual(throwIssue, {
    ...base,
    reason: "expected-error-not-thrown",
  });
  const directThrow =
    "AssertionError: expected function to throw an error, but it didn't";
  assert.deepEqual(project(directThrow), throwIssue);
  assert.deepEqual(project(`${directThrow}\n${matcherFrame}`), base);
  assert.match(
    candidatePreflightPrompt(throwIssue),
    /intended rejection path/u,
  );
  assert.equal(
    candidatePreflightIssue(
      { ...throwIssue, code: "CANDIDATE_EXECUTION_FAILED" },
      [{ path: file }],
    ).reason,
    undefined,
  );
});

test("preflight names the unresolved relative import in the candidate file", () => {
  const file = "packages/cli/__tests__/verify-followup-04.test.js";
  const other = "packages/cli/__tests__/other.test.js";
  const paths = [other, file];
  const diagnostic = (specifier, importer = file) =>
    candidateExecutionDiagnostic(
      {
        stage: "candidate-preflight",
        failure: {
          stage: "candidate",
          code: "TEST_LOAD_FAILED",
          fileFailures: [
            {
              message: `Cannot find module '${specifier}' imported from /workspace/${importer}`,
            },
          ],
        },
      },
      paths,
    );
  const importSpecifier = "../../src/lib/lk-account-api.cjs";
  const { status, ...expected } = diagnostic(importSpecifier);
  assert.equal(status, "candidate-failed");
  assert.deepEqual(expected, {
    code: "TEST_LOAD_FAILED",
    path: file,
    importSpecifier,
  });
  const issue = candidatePreflightIssue({ status, ...expected }, [
    { path: file },
  ]);
  assert.deepEqual(issue, expected);
  assert.match(candidatePreflightPrompt(issue), /relative import/);
  assert.equal(
    diagnostic(importSpecifier, "src/private.js").importSpecifier,
    undefined,
  );
  for (const hidden of [
    "/tmp/secret.js",
    "@private/package",
    "../mod.js?token=example",
  ]) {
    assert.equal(diagnostic(hidden).importSpecifier, undefined);
    assert.equal(
      candidatePreflightIssue(
        { status, ...expected, importSpecifier: hidden },
        [{ path: file }],
      ).importSpecifier,
      undefined,
    );
  }
});

test("Vitest scalar differences preserve numeric comparisons at both preflight boundaries", () => {
  const file = "tests/sample.test.js";
  const paths = [{ path: file }];
  const project = (headline, overrides) =>
    candidateExecutionDiagnostic(
      {
        stage: "candidate-preflight",
        failure: {
          stage: "candidate",
          code: "CANDIDATE_REGRESSION",
          failedTests: [
            {
              outcome: "assertion_failure",
              messages: [
                `${headline}\r\n    at /workspace/${file}:29:8\nprivate stack`,
              ],
            },
          ],
        },
        ...overrides,
      },
      [file],
    );
  const issue = { code: "CANDIDATE_ASSERTION_FAILED", path: file, line: 29 };
  const base = { status: "candidate-failed", ...issue };
  for (const difference of [
    "expected NaN to be 5",
    "expected -Infinity to be Infinity",
    "expected +0 to be -0",
    "expected -0 to be +0",
    "expected 0 to be NaN",
    "expected -0.125 to equal +0",
    "expected undefined to equal true",
    "expected undefined to be truthy",
    "expected 1 to be falsy",
    "expected 2 to be close to 0.8",
    "expected undefined to be close to 1.632252",
    "expected NaN to be close to 5",
    "expected 0 to be greater than 0",
    "expected 1 to be greater than or equal to 2",
    "expected 2 to be less than 1",
    "expected -2 to be less than or equal to -4",
  ]) {
    const suffix = difference.includes(" to be close to ")
      ? ", received difference is 1.2, but expected 5e-13"
      : /^expected \S+ to be (?!truthy$|falsy$)\S+$/u.test(difference)
        ? " // Object.is equality"
        : "";
    const result = project("AssertionError: " + difference + suffix);
    assert.deepEqual(result, { ...base, difference });
    assert.deepEqual(candidatePreflightIssue(result, paths), {
      ...issue,
      difference,
    });
    assert.ok(
      candidatePreflightPrompt(candidatePreflightIssue(result, paths)).includes(
        difference,
      ),
    );
  }
  // first-run-linux-cli, first correction. Preserve one mismatched component
  // through both projections without copying the other values or the stack.
  const array =
    "expected [ 100000, 16, +0, +0 ] to deeply equal [ 99998, 16, 2, +0 ]";
  const first = "array index 0, expected 100000 to equal 99998";
  const narrowed = project("AssertionError: " + array);
  assert.deepEqual(narrowed, { ...base, difference: first });
  assert.deepEqual(candidatePreflightIssue(narrowed, paths), {
    ...issue,
    difference: first,
  });
  const second = project(
    "AssertionError: expected [ 2, -0.5 ] to deeply equal [ 2, +0 ]",
  );
  assert.equal(second.difference, "array index 1, expected -0.5 to equal +0");
  assert.equal(
    candidatePreflightIssue(
      { ...narrowed, code: "CANDIDATE_EXECUTION_FAILED" },
      paths,
    ).difference,
    undefined,
  );
  for (const difference of [
    "expected [ 1, 2 ] to deeply equal [ 1, 'private' ]",
    "expected [ 1, 2, 3, 4, 5 ] to deeply equal [ 0, 2, 3, 4, 5 ]",
    "expected [ 1, 2 ] to deeply equal [ 1 ]",
    "expected [ 1, NaN ] to deeply equal [ 1, 2 ]",
    "expected [ 1, 2 ] to deeply equal [ 1, 2 ]",
    "expected [ 1, 2 ] to deeply equal [ 1, 3 ] private",
    "expected [ 1, 2 ] to deeply equal [ 1, 1234567890123 ]",
    "array index 9, expected 3 to equal 4",
    "array index 0, expected 3.0 to equal 3",
    "array index 0, expected private to equal 4",
    "array index 2, expected 3 to equal 4 private",
    "expected +123 to be 0",
    "expected +00 to be 0",
    "expected +Infinity to be 0",
    "expected 'NaN' to be 0",
    "expected NaN to be [private]",
    "expected null to be close to 5",
    "expected undefined to be close to undefined",
    "expected private to be truthy",
    "expected true to be falsy private",
    "expected undefined to be greater than 0",
    "expected 2 to be less than 5 private",
    "expected 0 to be greater than 0 // Object.is equality",
    "expected NaN to be 5 private",
    "expected NaN to be 5 // Object.is equality private",
    "expected NaN to be 5e10",
    "expected NaN to be " + "9".repeat(60),
    "expected NaN to be\n5",
  ]) {
    assert.deepEqual(project("AssertionError: " + difference), base);
    assert.deepEqual(
      candidatePreflightIssue({ ...base, difference }, paths),
      issue,
    );
  }
  const valid = "AssertionError: expected NaN to be 5";
  for (const invalid of [
    "TypeError: expected NaN to be 5",
    "private\n" + valid,
  ])
    assert.deepEqual(project(invalid), base);
  assert.equal(project(valid, { failedMutation: true }).status, "unavailable");
  assert.equal(project(valid, { stage: "mutation" }).status, "unavailable");
  assert.equal(
    project(valid, {
      failure: {
        stage: "candidate",
        code: "CANDIDATE_ASSERTION_FAILED",
        fileFailures: [{ message: valid }],
      },
    }).difference,
    undefined,
  );
  assert.equal(
    candidatePreflightIssue(
      {
        ...base,
        code: "CANDIDATE_BEHAVIOR_NOT_DETECTED",
        difference: "expected NaN to be 5",
      },
      paths,
    ).difference,
    undefined,
  );
});

test("execution diagnostics are bounded to the original candidate and require operator evidence", () => {
  const lengthDiagnostic = candidateExecutionDiagnostic(
    {
      pass: false,
      failure: {
        stage: "candidate",
        code: "CANDIDATE_REGRESSION",
        failedTests: [
          {
            outcome: "assertion_failure",
            messages: [
              "AssertionError: expected [ { private: 2 } ] to have a length of 2 but got 1",
            ],
          },
        ],
      },
    },
    ["tests/pricing.js"],
  );
  assert.deepEqual(lengthDiagnostic.lengths, { expected: 2, actual: 1 });
  assert.doesNotMatch(JSON.stringify(lengthDiagnostic), /private/);
  const file = "packages/cli/__tests__/example.test.js";
  const issue = candidateExecutionDiagnostic(
    {
      pass: false,
      failure: {
        stage: "candidate",
        code: "CANDIDATE_REGRESSION",
        failedTests: [
          {
            outcome: "assertion_failure",
            messages: [
              `AssertionError: expected 3 to be 2\n    at /workspace/${file}:5:1\nuntrusted output`,
            ],
          },
        ],
      },
    },
    [file],
  );
  assert.deepEqual(issue, {
    status: "candidate-failed",
    code: "CANDIDATE_ASSERTION_FAILED",
    path: file,
    line: 5,
    difference: "expected 3 to be 2",
  });
  assert.equal(
    candidatePreflightIssue(issue, [{ path: "other.test.js" }]),
    null,
  );
  assert.equal(
    candidateExecutionDiagnostic(
      {
        pass: false,
        failure: { stage: "candidate", code: "TEST_RUNNER_INTERRUPTED" },
      },
      [file],
    ).status,
    "unavailable",
  );
  const native = {
    recoveryPolicy: "native-delivery-recovery-v4",
    candidatePreflight: issue,
    host: { passed: true },
    sourceScopePassed: true,
    brokerStatus: { passed: true },
    model: {
      identity: true,
      fileOnlyToolSurface: true,
      scoped: true,
      settled: true,
      delivered: true,
    },
  };
  const config = {
    type: "native_delivery_recovery",
    kind: "policy-configured",
    policy: native.recoveryPolicy,
  };
  const repair = {
    type: "native_delivery_recovery",
    kind: "candidate-execution-preflight-continuation",
    attempt: 1,
    issues: [candidatePreflightIssue(issue, [{ path: file }])],
  };
  const events = stream([config, repair, result]);
  assert.equal(assessNativeGeneration(native, events, "vscode").passed, true);
  const earlyPolicy = "native-delivery-recovery-v5";
  const earlyNative = { ...native, recoveryPolicy: earlyPolicy };
  const earlyEvents = stream([
    { ...config, policy: earlyPolicy },
    repair,
    result,
  ]);
  for (const entry of ["cli", "vscode", "jetbrains"]) {
    assert.equal(
      assessNativeGeneration(earlyNative, earlyEvents, entry).passed,
      true,
    );
    assert.equal(
      assessNativeGeneration(earlyNative, events, entry).passed,
      false,
    );
    assert.equal(
      assessNativeGeneration(
        { ...earlyNative, candidatePreflight: null },
        earlyEvents,
        entry,
      ).passed,
      false,
    );
  }
  const currentIssue = {
    status: "candidate-failed",
    code: "CANDIDATE_EXECUTION_FAILED",
    path: file,
    line: 62,
    reason: "authenticated-dispatch-required",
  };
  const legacyIssue = { code: currentIssue.code, path: file, line: 62 };
  const currentNative = { ...native, candidatePreflight: currentIssue };
  assert.equal(
    assessNativeGeneration(
      currentNative,
      stream([config, { ...repair, issues: [legacyIssue] }, result]),
      "vscode",
    ).passed,
    true,
  );
  assert.equal(
    assessNativeGeneration(
      currentNative,
      stream([
        config,
        { ...repair, issues: [{ ...legacyIssue, reason: "mismatched" }] },
        result,
      ]),
      "vscode",
    ).passed,
    false,
  );
  assert.equal(
    assessNativeGeneration(
      { ...native, candidatePreflight: undefined },
      events,
      "vscode",
    ).passed,
    false,
  );
  assert.equal(
    assessNativeGeneration(
      native,
      stream([config, repair, repair, result]),
      "vscode",
    ).passed,
    false,
  );
});

test("preflight copies only the operator-approved digest and rejects path or content changes", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-candidate-input-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const workspace = path.join(root, "source");
  const frozen = path.join(root, "frozen");
  fs.mkdirSync(workspace);
  fs.mkdirSync(frozen);
  const file = "probe.test.js";
  const bytes = "it('runs', () => {});\n";
  fs.writeFileSync(path.join(workspace, file), bytes);
  const digest = "sha256:" + createHash("sha256").update(bytes).digest("hex");
  await assert.rejects(
    copyPreflightCandidates(
      workspace,
      frozen,
      [file],
      [{ path: "../outside", digest }],
    ),
  );
  await assert.rejects(
    copyPreflightCandidates(
      workspace,
      frozen,
      [file],
      [{ path: file, digest: "sha256:" + "0".repeat(64) }],
    ),
  );
  assert.equal(fs.existsSync(path.join(frozen, file)), false);
  await copyPreflightCandidates(
    workspace,
    frozen,
    [file],
    [{ path: file, digest }],
  );
  assert.equal(fs.readFileSync(path.join(frozen, file), "utf8"), bytes);
});

test("independent checker rejects absent recovery handshake or more than one CLI continuation", () => {
  const native = {
    recoveryPolicy: "native-delivery-recovery-v1",
    host: { passed: true },
    sourceScopePassed: true,
    brokerStatus: { passed: true },
    model: Object.fromEntries(
      ["identity", "fileOnlyToolSurface", "scoped", "settled", "delivered"].map(
        (field) => [field, true],
      ),
    ),
  };
  const configured = {
    type: "native_delivery_recovery",
    kind: "policy-configured",
    policy: native.recoveryPolicy,
  };
  const continuation = {
    type: "native_delivery_recovery",
    kind: "unchanged-delivery-continuation",
    attempt: 1,
  };
  assert.equal(
    assessNativeGeneration(
      native,
      stream([configured, continuation, result]),
      "cli",
    ).passed,
    true,
  );
  assert.equal(
    assessNativeGeneration(native, stream([result]), "cli").passed,
    false,
  );
  assert.equal(
    assessNativeGeneration(
      native,
      stream([configured, continuation, continuation, result]),
      "cli",
    ).passed,
    false,
  );
  assert.equal(
    assessNativeGeneration(
      native,
      stream([configured, { ...continuation, attempt: 2 }, result]),
      "cli",
    ).passed,
    false,
  );
  for (const entry of ["cli", "vscode", "jetbrains"]) {
    const staticEvent = {
      ...continuation,
      kind: "candidate-static-preflight-continuation",
    };
    for (const policy of [
      "native-delivery-recovery-v1",
      "native-delivery-recovery-v2",
      "native-delivery-recovery-v3",
    ]) {
      const assess = (events) =>
        assessNativeGeneration(
          { ...native, recoveryPolicy: policy },
          stream([...events, result]),
          entry,
        ).passed;
      const config = { ...configured, policy };
      assert.equal(
        assess([config, staticEvent]),
        policy === "native-delivery-recovery-v3",
      );
      assert.equal(assess([config, staticEvent, continuation]), false);
      assert.equal(assess([staticEvent]), false);
      if (policy === "native-delivery-recovery-v3")
        assert.equal(assess([]), false);
    }
  }
  const legacy = { nativeDeliveryRecovery: native.recoveryPolicy };
  const selected = { ...legacy, nativeDeliveryRecoveryVscode: true };
  assert.equal(usesNativeDeliveryRecovery(legacy, "vscode"), false);
  assert.equal(usesNativeDeliveryRecovery(selected, "vscode"), true);
  assert.equal(usesNativeDeliveryRecovery(legacy, "cli"), true);
  assert.equal(usesNativeDeliveryRecovery(legacy, "jetbrains"), true);
  const firstPass = {
    ...native,
    recoveryPolicy: "native-delivery-recovery-v2",
  };
  for (const entry of ["cli", "jetbrains", "vscode"]) {
    assert.equal(
      usesNativeDeliveryRecovery(
        { nativeDeliveryRecovery: firstPass.recoveryPolicy },
        entry,
      ),
      true,
    );
    assert.equal(
      assessNativeGeneration(firstPass, stream([result]), entry).passed,
      false,
    );
    assert.equal(
      assessNativeGeneration(
        firstPass,
        stream([
          { ...configured, policy: firstPass.recoveryPolicy },
          continuation,
          result,
        ]),
        entry,
      ).passed,
      true,
    );
  }
  assert.equal(
    assessNativeGeneration(native, stream([result]), "vscode").passed,
    true,
  );
  const options = {
    requireRecovery: usesNativeDeliveryRecovery(selected, "vscode"),
  };
  assert.equal(
    assessNativeGeneration(native, stream([result]), "vscode", options).passed,
    false,
  );
  assert.equal(
    assessNativeGeneration(
      native,
      stream([configured, result]),
      "vscode",
      options,
    ).passed,
    true,
  );
  assert.equal(
    assessNativeGeneration(
      native,
      stream([configured, continuation, result]),
      "vscode",
      options,
    ).passed,
    false,
  );
});

test("verify-08 permits one v8 placeholder reminder before a bound saved-draft preflight", () => {
  const taskId = "verify-08";
  const file = "packages/cli/__tests__/verify-followup-08.test.js";
  const policy = "native-delivery-recovery-v8";
  const type = "native_delivery_recovery";
  const config = {
    type,
    kind: "policy-configured",
    policy,
    requestBudget: {
      taskId,
      physicalRequestsStarted: 0,
      remainingPhysicalRequests: 72,
    },
  };
  const reminder = {
    type,
    taskId,
    kind: "unchanged-delivery-continuation",
    attempt: 1,
    physicalRequestsStarted: 42,
    remainingPhysicalRequests: 30,
    files: [
      { path: file, status: "unchanged", digest: "sha256:" + "a".repeat(64) },
    ],
  };
  const draft = { path: file, digest: "sha256:" + "b".repeat(64) };
  const issue = { code: "TEST_LOAD_FAILED", path: file };
  const check = {
    ...reminder,
    kind: "candidate-execution-preflight-continuation",
    physicalRequestsStarted: 67,
    remainingPhysicalRequests: 5,
    files: [{ ...draft, status: "changed" }],
    issues: [issue],
  };
  const native = {
    sampleId: taskId,
    expectedFiles: [file],
    recoveryPolicy: policy,
    candidatePreflight: {
      status: "candidate-failed",
      ...issue,
      files: [draft],
    },
  };
  for (const entry of ["cli", "vscode", "jetbrains"]) {
    const verify = (...events) =>
      assessNativeGeneration(native, stream([config, ...events, result]), entry)
        .recoveryVerified;
    assert.equal(verify(reminder, check), true);
    assert.equal(
      verify(reminder, {
        ...check,
        kind: "candidate-static-preflight-continuation",
      }),
      true,
    );
    assert.equal(verify(check, reminder), false);
    assert.equal(verify(reminder, reminder), false);
    assert.equal(verify(reminder, check, check), false);
    assert.equal(verify(reminder, { ...check, attempt: 2 }), false);
    assert.equal(verify(reminder, { ...check, taskId: "other" }), false);
    assert.equal(
      verify(reminder, { ...check, remainingPhysicalRequests: 6 }),
      false,
    );
    assert.equal(
      verify(reminder, { ...check, issues: [{ ...issue, line: 9 }] }),
      false,
    );
    assert.equal(
      verify(reminder, {
        ...check,
        files: [
          { ...draft, status: "changed", digest: "sha256:" + "c".repeat(64) },
        ],
      }),
      false,
    );
    assert.equal(verify({ ...reminder, files: check.files }, check), false);
  }
});

test("terminal diagnostics distinguish malformed stdout, missing, duplicate, trailing and failed result events", () => {
  assert.equal(verifyAgentTerminal(stream([result])).failureCode, null);
  for (const [input, code] of [
    ["banner\n" + stream([result]), "stdout-not-ndjson"],
    [stream([{ type: "system", subtype: "init" }]), "no-result-event"],
    [stream([result, result]), "multiple-result-events"],
    [stream([result, { type: "tool_use" }]), "result-not-last"],
    [stream([{ ...result, is_error: true }]), "result-is-error"],
  ]) {
    const terminal = verifyAgentTerminal(input);
    assert.equal(terminal.terminalVerified, false);
    assert.equal(terminal.failureCode, code);
  }
  const noise = Array.from({ length: 10 }, () => "噪".repeat(100)).join("\n");
  const parsed = verifyAgentTerminal(noise + "\n" + stream([result]));
  assert.equal(parsed.stdoutNoise.count, 10);
  assert.equal(parsed.stdoutNoise.bytes, 3000);
  assert.equal(parsed.stdoutNoise.samples.length, 3);
  assert.equal(parsed.stdoutNoise.samples[0].text.length, 80);
  assert.equal(parsed.usage.inputTokens, 10);
  assert.equal(verifyAgentTerminal("null\n[]\n1\n").stdoutNoise.count, 3);
});

test("trace diagnostics retain tool counts and final output length even with stdout noise on Windows", () => {
  const raw =
    stream([
      {
        type: "tool_use",
        id: "r",
        tool: "read_file",
        args: { path: "SRC/A.JS" },
      },
      { type: "tool_result", id: "r", tool: "read_file", is_error: false },
      result,
    ]) + "banner\n";
  const normalized = inspectionStream(raw, "C:/TASK", "win32");
  const inspected = inspectModelTrace(
    normalized.stream,
    [],
    normalized.workspace,
  );
  assert.equal(inspected.pass, false);
  assert.equal(inspected.terminal.failureCode, "stdout-not-ndjson");
  assert.deepEqual(inspected.toolCallCounts, { read_file: 1 });
  assert.equal(inspected.lastRoundOutput.characters, null);
  assert.equal(inspected.lastRoundOutput.source, null);
  assert.equal(inspected.finalResultOutput.characters, 3);
  assert.equal(inspected.finalResultOutput.bytes, 10);
  assert.equal(inspectNativeChangeReview(raw).observed, false);
});

test("last model response sizes never come from the runtime's budget failure text", () => {
  const measured = {
    type: "model_response_summary",
    round: 20,
    characters: 0,
    bytes: 0,
    toolCallCount: 1,
    toolArgumentBytes: 130,
    finishReason: "tool_calls",
  };
  const inspected = inspectModelTrace(
    stream([
      measured,
      {
        ...result,
        subtype: "error_max_turns",
        is_error: true,
        result: "Runtime budget exhausted",
      },
    ]),
    [],
    ".",
  );
  assert.equal(inspected.pass, false);
  assert.deepEqual(inspected.lastRoundOutput, {
    source: "model_response_summary",
    round: 20,
    characters: 0,
    bytes: 0,
    toolCallCount: 1,
    toolArgumentBytes: 130,
    finishReason: "tool_calls",
  });
  assert.equal(
    inspected.finalResultOutput.bytes,
    Buffer.byteLength("Runtime budget exhausted"),
  );
});

test("JetBrains classifies physical exhaustion without hiding a successful checkpoint or an unrelated host failure", () => {
  const quota = {
    ok: false,
    physicalRequestBudget: 48,
    brokerStatus: { physicalRequestsStarted: 48 },
  };
  assert.equal(
    jetBrainsCheckpointFailureCode(quota),
    "budget-exhausted-without-checkpoint",
  );
  assert.equal(
    jetBrainsCheckpointFailureCode({
      ...quota,
      brokerStatus: { physicalRequestsStarted: 47 },
    }),
    null,
  );
  assert.equal(
    jetBrainsCheckpointFailureCode({ ...quota, stdout: stream([result]) }),
    null,
  );
  assert.equal(jetBrainsCheckpointFailureCode({ ...quota, ok: true }), null);
  assert.equal(
    jetBrainsCheckpointFailureCode({
      ok: false,
      stdout: stream([
        { ...result, subtype: "error_max_turns", is_error: true },
      ]),
    }),
    "budget-exhausted-without-checkpoint",
  );
});

function temporary(t, prefix) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  t.after(() => {
    assert.equal(path.dirname(root), fs.realpathSync(os.tmpdir()));
    fs.rmSync(root, { recursive: true, force: true });
  });
  return root;
}

test("install self-check executes only version/help and separates both startup failures", async (t) => {
  const root = temporary(t, "cc-self-check-");
  const cli = path.join(root, "cli.cjs");
  fs.writeFileSync(
    cli,
    "console.log(process.argv[2] === '--version' ? '1.2.3' : 'Usage: fixture');",
  );
  const calls = [];
  const run = async (name, args, cwd) => {
    calls.push(args[1]);
    return {
      ok: true,
      stdout: execFileSync(process.execPath, args, { cwd, encoding: "utf8" }),
    };
  };
  assert.equal(
    (await nativeCliSelfCheck(run, cli, "1.2.3", root)).passed,
    true,
  );
  assert.deepEqual(calls, ["--version", "--help"]);
  for (const fail of ["version", "help"])
    assert.deepEqual(
      (
        await nativeCliSelfCheck(
          async (name) => ({
            ok: !name.endsWith(fail),
            stdout: name.endsWith("version") ? "1.2.3" : "Usage: fixture",
          }),
          cli,
          "1.2.3",
          root,
        )
      ).checks,
      { version: fail !== "version", help: fail !== "help" },
    );
});

test("pre-restart snapshot preserves candidate bytes and rejects unsafe paths, secrets, oversized or missing files", (t) => {
  const root = temporary(t, "cc-checkpoint-");
  fs.writeFileSync(path.join(root, "test.js"), "candidate");
  fs.writeFileSync(path.join(root, "secret.js"), "test-capability");
  fs.writeFileSync(
    path.join(root, "big.js"),
    Buffer.alloc(4 * 1024 * 1024 + 1),
  );
  const checkpoint = snapshotNativeCandidates(
    root,
    ["test.js", "../escape", "secret.js", "big.js", "absent.js"],
    root,
    ["test-capability"],
  );
  const [saved, ...rejected] = checkpoint.files;
  assert.equal(saved.failureCode, undefined, JSON.stringify(saved));
  assert.equal(
    fs.readFileSync(path.join(root, saved.path), "utf8"),
    "candidate",
  );
  assert.match(checkpoint.files[0].digest, /^sha256:[a-f0-9]{64}$/u);
  assert.ok(
    rejected.every(
      (file) => file.failureCode === "candidate-snapshot-unavailable",
    ),
  );
  assert.deepEqual(
    rejected.map((file) => file.failureStage),
    ["resolve", "credentials", "inspect", "resolve"],
  );
  assert.equal(rejected.at(-1).errorCode, "ENOENT");
});

test("physical budget checkpoint is requested once, recorded, and cannot extend the broker allowance", async (t) => {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "cc-budget-checkpoint-")),
  );
  const requests = [];
  const broker = await createLkDiagnosticBroker({
    outputDir: path.join(root, "broker"),
    key: "test-key",
    allowedTaskIds: ["verify-33"],
    maximumRequestsPerTask: 3,
    budgetCheckpoint: true,
    requestImpl: async (body) => {
      requests.push(body);
      return {
        status: 200,
        raw: Buffer.from(
          JSON.stringify({
            model: LK_BROKER.model,
            choices: [
              {
                index: 0,
                message: { role: "assistant", content: "done" },
                finish_reason: "stop",
              },
            ],
            usage: {
              prompt_tokens: 10,
              completion_tokens: 2,
              total_tokens: 12,
            },
          }),
        ),
      };
    },
  });
  t.after(async () => {
    await broker.close();
    assert.equal(path.dirname(root), fs.realpathSync(os.tmpdir()));
    fs.rmSync(root, { recursive: true, force: true });
  });
  broker.beginTask("verify-33");
  const send = () =>
    fetch(broker.baseUrl + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${broker.childKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: LK_BROKER.model,
        messages: [{ role: "user", content: "task" }],
        tools: [{ type: "function", function: { name: "write_file" } }],
      }),
    });
  for (let i = 0; i < 3; i++) {
    const response = await send();
    assert.equal(response.status, 200);
    await response.text();
  }
  assert.equal(requests[0].messages.length, 1);
  assert.match(
    requests[1].messages.at(-1).content,
    /physical provider requests/u,
  );
  assert.equal(requests[2].messages.length, 1);
  assert.equal((await send()).status, 403);
  assert.equal(broker.taskStatus("verify-33").physicalRequestsStarted, 3);
  assert.equal(
    JSON.parse(
      fs.readFileSync(path.join(root, "broker/request-2.dispatch.json")),
    ).budgetCheckpoint.requested,
    true,
  );
});
