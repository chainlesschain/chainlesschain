import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  parseReviewTests,
  PublicAssertionReporter,
} from "../scripts/verify01-review-runtime.mjs";

const failures = JSON.parse(
  fs.readFileSync(
    new URL(
      "./fixtures/verify01-46228995428-runner-failures.json",
      import.meta.url,
    ),
  ),
);

test("scalar assertion feedback includes the values beneath Vitest's difference headings", (t) => {
  let record;
  t.mock.method(process.stderr, "write", (text) => {
    record = JSON.parse(text.slice("VERIFY01_PUBLIC_DIFF ".length));
    return true;
  });
  new PublicAssertionReporter().onTestCaseResult({
    module: { moduleId: "profile.test.js" },
    fullName: "exact model",
    result: () => ({
      state: "failed",
      errors: [{ diff: "- Expected:\ntrue\n\n+ Received:\nundefined" }],
    }),
  });
  assert.match(record[2], /Expected:\ntrue[\s\S]+Received:\nundefined/u);
});

test("a long expected object cannot hide the actual null prefix in public feedback", (t) => {
  const diffs = [];
  t.mock.method(process.stderr, "write", (text) => {
    diffs.push(JSON.parse(text.slice("VERIFY01_PUBLIC_DIFF ".length))[2]);
    return true;
  });
  const reporter = new PublicAssertionReporter();
  const large = Array(32).fill("x".repeat(160)).join("\n");
  for (const [expected, actual] of [
    [large, "null"],
    ["null", large],
    [large, large],
  ]) {
    reporter.onTestCaseResult({
      module: { moduleId: "history.test.js" },
      fullName: "prefix",
      result: () => ({
        state: "failed",
        errors: [
          { diff: "- Expected:\n" + expected + "\n\n+ Received:\n" + actual },
        ],
      }),
    });
  }
  assert.equal(diffs.length, 3);
  assert.match(diffs[0], /\+ Received:\nnull$/u);
  assert.match(diffs[1], /^- Expected:\nnull/u);
  assert.ok(diffs.every((diff) => diff.length <= 1000));
  assert.ok(diffs.slice(1).every((diff) => diff.includes("+ Received:\nx")));
});

test("public diffs retain the unchanged neighbor needed to explain a moved field", (t) => {
  const diffs = [];
  t.mock.method(process.stderr, "write", (text) => {
    diffs.push(JSON.parse(text.slice("VERIFY01_PUBLIC_DIFF ".length))[2]);
    return true;
  });
  const testCase = {
    module: { moduleId: "form.test.js" },
    fullName: "renders fields in declaration order",
    result: () => ({
      state: "failed",
      errors: [
        {
          diff: [
            "- Expected",
            "+ Received",
            "",
            "  [",
            '    "Flavor",',
            '-   "Toppings",',
            '    "Confirmed",',
            '+   "Toppings",',
            "  ]",
          ].join("\n"),
        },
      ],
    }),
  };
  new PublicAssertionReporter().onTestCaseResult(testCase);
  const withContext = new PublicAssertionReporter();
  withContext.includeContext = true;
  withContext.onTestCaseResult(testCase);
  assert.equal(
    diffs[0],
    '- Expected\n+ Received\n-   "Toppings",\n+   "Toppings",',
  );
  assert.match(
    diffs[1],
    /-   "Toppings",\n    "Confirmed",\n\+   "Toppings",/u,
  );
  assert.ok(diffs[1].length <= 1000);
});

test("public Vitest differences bind to the failing file and case and stay out of behavior controls", () => {
  const file = "/workspace/candidate.test.js",
    suite = "launch profile",
    title = "restores argv";
  const failed = {
    title,
    ancestorTitles: [suite],
    fullName: suite + " " + title,
    status: "failed",
    failureMessages: ["AssertionError: mismatch"],
  };
  const diff = '- "--provider"\n+ "--permission-mode"';
  const stderr = (name, value) =>
    "VERIFY01_PUBLIC_DIFF " +
    JSON.stringify([name, suite + " > " + title, value]);
  const result = {
    status: 1,
    stdout: JSON.stringify({
      numTotalTests: 1,
      numPendingTests: 0,
      numFailedTests: 1,
      numPassedTests: 0,
      success: false,
      testResults: [{ name: file, assertionResults: [failed] }],
    }),
    stderr: [
      stderr(file, diff),
      stderr("/workspace/other.test.js", "wrong file"),
    ].join("\n"),
  };
  assert.throws(
    () => parseReviewTests(result),
    (e) => e.diagnostics.failedTests[0].difference === diff,
  );
  assert.throws(
    () => parseReviewTests(result, { baseline: true }),
    (e) => e.diagnostics.failedTests[0].difference === undefined,
  );
  assert.doesNotThrow(() => parseReviewTests(result, { mutant: true }));
});

test("all 19 recorded runner failures remain failures and identify their actual stage", () => {
  assert.equal(failures.length, 19);
  for (const fixture of failures) {
    let captured;
    assert.throws(() => {
      try {
        parseReviewTests(fixture.result, fixture.options);
      } catch (error) {
        captured = error;
        throw error;
      }
    });
    assert.equal(
      captured.diagnostics.code,
      fixture.expectedCode,
      fixture.sampleId,
    );
    if (fixture.sampleId === "first-run-darwin-cli") {
      assert.equal(captured.diagnostics.code, "TEST_RUNNER_INTERRUPTED");
      assert.equal(captured.diagnostics.exitCode, 124);
      assert.equal(captured.diagnostics.stage, "mutation");
    }
    if (fixture.sampleId === "verify-15") {
      assert.equal(captured.diagnostics.code, "TEST_LOAD_FAILED");
      assert.match(
        captured.diagnostics.fileFailures[0].message,
        /Cannot find module/,
      );
    }
    if (fixture.expectedCode === "CANDIDATE_REGRESSION") {
      assert.equal(captured.diagnostics.stage, "candidate");
      assert.ok(captured.diagnostics.failedTests.length > 0);
    }
  }
});

test("strict parser still rejects malformed, empty, skipped and failed baseline reports", () => {
  const cases = [
    [
      { status: 0, stdout: "noise", stderr: "runner detail" },
      {},
      "TEST_REPORT_INVALID",
    ],
    [
      { status: 0, stdout: '{"numTotalTests":0,"testResults":[]}' },
      {},
      "TEST_CASES_MISSING",
    ],
    [
      {
        status: 1,
        stdout: JSON.stringify({
          numTotalTests: 1,
          numFailedTests: 1,
          numPassedTests: 0,
          success: false,
          testResults: [
            {
              assertionResults: [
                {
                  fullName: "baseline behavior",
                  status: "failed",
                  failureMessages: ["AssertionError: mismatch"],
                },
              ],
            },
          ],
        }),
      },
      { baseline: true },
      "BASELINE_REGRESSION",
    ],
  ];
  for (const [result, options, code] of cases) {
    assert.throws(
      () => parseReviewTests(result, options),
      (error) => error.diagnostics.code === code,
    );
  }
});

test("operator diagnostics distinguish silent survival, exceptions and assertions", () => {
  const passed = { status: "passed" };
  const exception = {
    status: "failed",
    failureMessages: ["Error: ENOENT: cannot read draft"],
  };
  const assertion = {
    status: "failed",
    failureMessages: ["AssertionError: mismatch"],
  };
  for (const [cases, mutant, outcome, assertions, others] of [
    [[passed], true, "behavior_change_survived", 0, 0],
    [[exception], true, "non_assertion_failure", 0, 1],
    [[assertion], false, "assertion_failure", 1, 0],
    [[assertion, exception], false, "mixed_test_failures", 1, 1],
  ]) {
    const failed = assertions + others;
    const result = {
      status: failed ? 1 : 0,
      stdout: JSON.stringify({
        success: !failed,
        numTotalTests: cases.length,
        numPassedTests: cases.length - failed,
        numFailedTests: failed,
        numPendingTests: 0,
        testResults: [{ assertionResults: cases }],
      }),
    };
    assert.throws(
      () => parseReviewTests(result, { mutant }),
      (error) => {
        const d = error.diagnostics;
        assert.equal(
          d.code,
          mutant ? "MUTANT_NOT_REJECTED_BY_ASSERTION" : "CANDIDATE_REGRESSION",
        );
        assert.deepEqual(
          [d.outcome, d.assertionFailures, d.nonAssertionFailures],
          [outcome, assertions, others],
        );
        assert.deepEqual(
          d.failedTests.map((t) => t.outcome),
          cases
            .filter((t) => t.status === "failed")
            .map((t) =>
              t === assertion ? "assertion_failure" : "non_assertion_failure",
            ),
        );
        return true;
      },
    );
    if (cases[0] === assertion)
      assert.equal(parseReviewTests(result, { mutant: true }).failed, failed);
  }
});
