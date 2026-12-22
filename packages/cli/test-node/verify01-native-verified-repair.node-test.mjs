import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { verifyAgentTerminal } from "../src/lib/eval/stream-terminal.js";
import { outcomeDigest } from "../src/lib/eval/outcomes.js";
import {
  attestBudgetRejection,
  testedDraft,
  candidateFailureMessages,
  passedCandidateCases,
  canContinueRejectedDraft,
  repairableCandidate,
  repairMatrix,
} from "../scripts/verify01-native-verified-repair.mjs";
import {
  collectNativeAcceptance,
  verifiedRepairOutcome,
} from "../scripts/verify01-native-acceptance-report.mjs";
import {
  LK_PUBLIC_FAILURE_FEEDBACK_POLICY,
  LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY,
  LK_PUBLIC_CASE_FEEDBACK_POLICY,
  LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY,
  lkFollowupGuidance,
  lkFollowupBudgets,
} from "../scripts/verify01-lk-followup.mjs";
import { parseReviewTests } from "../scripts/verify01-review-runtime.mjs";

const hash = (value) =>
  `sha256:${createHash("sha256").update(value).digest("hex")}`;

test("v3 identifies authorized load failures without inferring a line or changing legacy feedback", () => {
  const policy = LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY;
  const paths = ["tests/one.test.js", "tests/two.test.js"];
  const message = "Cannot read properties of undefined (reading 'value')";
  const failure = {
    stage: "candidate",
    code: "TEST_LOAD_FAILED",
    fileFailures: paths.map((file) => ({
      name: `/workspace/${file}`,
      message,
    })),
  };
  for (const legacy of [undefined, LK_PUBLIC_FAILURE_FEEDBACK_POLICY])
    assert.deepEqual(candidateFailureMessages(failure, paths, legacy), [
      message,
    ]);
  assert.deepEqual(
    candidateFailureMessages(failure, paths, policy),
    paths.map((file) => `${file} — ${message}`),
  );
  for (const stage of ["baseline", "mutation"])
    assert.deepEqual(
      candidateFailureMessages({ ...failure, stage }, paths, policy),
      [],
    );
});

test("v3 keeps real public load locations and excludes unrelated files and host paths", () => {
  const file = "tests/case.test.js";
  const name = `/workspace/${file}`;
  const failure = {
    stage: "candidate",
    code: "TEST_LOAD_FAILED",
    fileFailures: [
      {
        name,
        message:
          "TypeError: invalid value\n" +
          "    at /workspace/node_modules/private.js:9:4\n" +
          `    at fixture (file://${name}:12:6)\n` +
          `    at ${name}:20:3`,
      },
      { name, message: "Cannot import /private/host/config.js" },
      { name, message: `Transform failed\n${name}:8:0: ERROR: parse error` },
      { name, message: `TypeError\n    at ${name}:16` },
      { name: `/private${name}`, message: "unrelated" },
      { name: "/workspace/private.test.js", message: "unrelated" },
      { name: "/workspace/tests/../private.test.js", message: "unrelated" },
    ],
  };
  assert.deepEqual(
    candidateFailureMessages(
      failure,
      [file],
      LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY,
    ),
    [
      `${file}:12:6 <- ${file}:20:3 — TypeError: invalid value`,
      `${file} — Candidate test file failed to load.`,
      `${file}:8:0 — Transform failed`,
      `${file}:16 — TypeError`,
    ],
  );
});

test("LK accepts public load locations only through an explicit feedback policy", () => {
  const manifest = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../../docs/research/cli/verify01-package-sets/2026-12-16-lk-candidate189-errata11-release-v8.json",
        import.meta.url,
      ),
    ),
  );
  const previous = lkFollowupBudgets(manifest, "lk");
  manifest.lkFollowup.failureFeedbackPolicy = "public-failure-callsites-v3";
  assert.deepEqual(lkFollowupBudgets(manifest, "lk"), previous);
  manifest.lkFollowup.failureFeedbackPolicy = LK_PUBLIC_CASE_FEEDBACK_POLICY;
  assert.deepEqual(lkFollowupBudgets(manifest, "lk"), previous);
  manifest.lkFollowup.failureFeedbackPolicy =
    LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY;
  assert.deepEqual(lkFollowupBudgets(manifest, "lk"), previous);
  manifest.lkFollowup.failureFeedbackPolicy = "unknown";
  assert.throws(() => lkFollowupBudgets(manifest, "lk"));
});

test("opt-in feedback preserves distinct public call sites and a fifth failing test", () => {
  const file = "packages/cli/__tests__/verify-followup-03.test.js";
  const message = (line, col, detail) =>
    `${detail}\n    at runner (/workspace/node_modules/vitest/runner.js:5:1)\n` +
    `    at expectPriced (/workspace/${file}:11:19)\n    at /workspace/${file}:${line}:${col}`;
  const failure = {
    stage: "candidate",
    failedTests: [
      [42, 5, "dated alias", "expected 1 to be 0.8"],
      [51, 5, "Haiku control", "expected 1 to be 0.8"],
      [38, 41, "unknown OpenAI", "expected object to be null"],
      [38, 41, "unknown Ark", "expected object to be null"],
      [68, 5, "supported Ark fee", "expected doubao to be pro"],
    ].map(([line, col, name, detail]) => ({
      name,
      messages: [message(line, col, detail), message(line, col, detail)],
      difference: "actual vs expected\n".repeat(150),
    })),
  };
  assert.equal(candidateFailureMessages(failure, [file]).length, 3);
  const feedback = candidateFailureMessages(
    failure,
    [file],
    LK_PUBLIC_FAILURE_FEEDBACK_POLICY,
  );
  assert.equal(feedback.length, 5);
  assert.deepEqual(
    candidateFailureMessages(
      failure,
      [file],
      LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY,
    ),
    feedback,
  );
  assert.ok(feedback[0].includes(`${file}:11:19 <- ${file}:42:5`));
  assert.ok(feedback[1].includes(`${file}:11:19 <- ${file}:51:5`));
  assert.match(feedback[2], /^unknown OpenAI/u);
  assert.match(feedback[3], /^unknown Ark/u);
  assert.match(feedback[4], /^supported Ark fee/u);
  assert.doesNotMatch(feedback.join("\n"), /node_modules/u);
  assert.ok(feedback.join("\n").length <= 5924);
  const distinctValues = {
    ...failure,
    failedTests: [
      { ...failure.failedTests[0], difference: "actual 1, expected 0.8" },
      { ...failure.failedTests[0], difference: "actual 5, expected 2" },
    ],
  };
  assert.equal(
    candidateFailureMessages(
      distinctValues,
      [file],
      LK_PUBLIC_FAILURE_FEEDBACK_POLICY,
    ).length,
    2,
  );
  assert.deepEqual(
    candidateFailureMessages(
      { ...failure, stage: "mutation" },
      [file],
      LK_PUBLIC_FAILURE_FEEDBACK_POLICY,
    ),
    [],
  );
  const many = {
    ...failure,
    failedTests: Array.from({ length: 10 }, (_, i) => ({
      name: `public case ${i + 1}`,
      messages: [message(100 + i, 5, "assertion failure")],
      difference: "long diff\n".repeat(500),
    })),
  };
  const bounded = candidateFailureMessages(
    many,
    [file],
    LK_PUBLIC_FAILURE_FEEDBACK_POLICY,
  );
  assert.equal(bounded.at(-1), "2 additional public test failures omitted.");
  assert.ok(bounded.join("\n").length <= 5920);
});
test("public correction feedback keeps separate candidate sites below repeated runner frames", () => {
  const file = "tests/candidate.js";
  const message = (line) =>
    "TypeError: missing fixture\n" +
    "    at runner (/workspace/node_modules/runner.js:1:1)\n".repeat(12) +
    `    at /workspace/${file}:${line}:8`;
  const failure = {
    stage: "candidate",
    failedTests: [{ messages: [...Array(6).fill(message(21)), message(42)] }],
  };
  assert.deepEqual(candidateFailureMessages(failure, [file]), [
    "tests/candidate.js:21:8 — TypeError: missing fixture",
    "tests/candidate.js:42:8 — TypeError: missing fixture",
  ]);
  assert.deepEqual(
    candidateFailureMessages({ ...failure, stage: "mutation" }, [file]),
    [],
  );
});

for (const { taskId, source, file, operation, exception, mutation } of [
  {
    taskId: "verify-11",
    source: "/workspace/packages/cli/src/lib/background-interaction-journal.js",
    file: "packages/cli/__tests__/verify-followup-11.test.js",
    operation: "rejectPendingBackgroundInteractions",
    exception: "Interaction request question is already settled",
    mutation: "expose-completed-records-as-pending",
  },
  {
    taskId: "verify-30",
    source:
      "/workspace/packages/vscode-extension/src/chat/image-decode-budget.js",
    file: "packages/vscode-extension/__tests__/verify-followup-30.test.js",
    operation: "inspectImageBudget",
    exception: "Incomplete PNG image or animation",
    mutation: "collapse-animation-frame-count-and-cumulative-budget",
  },
])
  test(`${taskId} requires executed receipt evidence to qualify an unasserted behavior failure for correction`, () => {
    const message = [
      `Error: ${exception}`,
      `    at ${operation} (${source}:728:20)`,
      `    at /workspace/${file}:99:59`,
    ].join("\n");
    const syntax = {
      command: ["node", "--check", source],
      exitCode: 0,
      signal: null,
      error: null,
    };
    const execution = {
      command: ["node", "/workspace/node_modules/vitest/vitest.mjs", "run"],
      exitCode: 1,
      signal: null,
      error: null,
      stderr: "",
      stdout: JSON.stringify({
        success: false,
        numTotalTests: 1,
        numPassedTests: 0,
        numFailedTests: 1,
        numPendingTests: 0,
        testResults: [
          {
            name: `/workspace/${file}`,
            assertionResults: [
              {
                title: "verify the public operation",
                status: "failed",
                failureMessages: [message],
              },
            ],
          },
        ],
      }),
    };
    let failure;
    assert.throws(
      () => parseReviewTests({ ...execution, status: 1 }, { mutant: true }),
      (error) => {
        failure = error.diagnostics;
        return failure.outcome === "non_assertion_failure";
      },
    );
    const row = {
      taskId,
      sourceScopePassed: true,
      generationPassed: true,
      setup: { pass: true },
      check: { pass: false, failure },
      candidateDelivery: { files: [{ file }] },
      passed: false,
    };
    const receipt = {
      taskId: row.taskId,
      stage: "check",
      pass: false,
      failedMutation: {
        name: mutation,
        sourceSha256: "a".repeat(64),
      },
      tests: ["baseline", "candidate"].map((kind) => ({
        kind,
        total: 1,
        passed: 1,
        failed: 0,
      })),
      executions: [syntax, execution],
    };
    assert.equal(repairableCandidate(row, receipt), true);
    for (const change of [
      { failedMutation: { name: "unrelated-control" } },
      { executions: [syntax, { ...execution, signal: "SIGTERM" }] },
      { executions: [syntax, { ...execution, stdout: "" }] },
      {
        executions: [
          syntax,
          {
            ...execution,
            stdout: execution.stdout.replace(exception, "fixture not found"),
          },
        ],
      },
      { tests: [receipt.tests[0]] },
    ]) {
      assert.equal(repairableCandidate(row, { ...receipt, ...change }), false);
    }
    assert.equal(repairableCandidate({ ...row, passed: true }, receipt), false);
    assert.deepEqual(candidateFailureMessages(failure, [file]), []);
  });

const draftFile =
  "packages/vscode-extension/__tests__/verify-followup-25.test.js";
const missingManifest = [
  "Error: ENOENT: no such file or directory, stat '/tmp/draft-test/6b04c3da-c1b5-4007-bd1a-c08241d1c5da/draft.json'",
  "    at Object.stat (node:internal/fs/promises:1032:18)",
  "    at /workspace/" + draftFile + ":32:12",
  "    at file:///workspace/node_modules/@vitest/runner/dist/chunk-artifact.js:1903:20",
].join("\n");

function draftMutationEvidence(messages = [missingManifest]) {
  const taskId = "verify-25";
  const command = [
    "node",
    "/workspace/node_modules/vitest/vitest.mjs",
    "run",
    "--config",
    "/review/vitest.config.mjs",
    "--configLoader",
    "native",
    "--reporter=json",
  ];
  const run = (argv, stdout = "", exitCode = 0) => ({
    command: [...argv],
    stdout,
    stderr: "",
    exitCode,
    signal: null,
    error: null,
  });
  const results = (file, errors = []) =>
    JSON.stringify({
      success: errors.length === 0,
      numTotalTests: 2,
      numPassedTests: 2 - errors.length,
      numFailedTests: errors.length,
      numPendingTests: 0,
      testResults: [
        {
          name: "/workspace/" + file,
          assertionResults: ["save", "prepare"].map((fullName, i) => ({
            fullName,
            status: errors[i] ? "failed" : "passed",
            failureMessages: errors[i] ? [errors[i]] : [],
          })),
        },
      ],
    });
  const changed = run(command, results(draftFile, messages), 1);
  let failure;
  assert.throws(
    () => parseReviewTests({ ...changed, status: 1 }, { mutant: true }),
    (error) => {
      failure = error.diagnostics;
      return failure.code === "MUTANT_NOT_REJECTED_BY_ASSERTION";
    },
  );
  const receipt = {
    taskId,
    stage: "check",
    pass: false,
    failure,
    tests: ["baseline", "candidate"].map((kind) => ({
      kind,
      total: 2,
      passed: 2,
      failed: 0,
    })),
    failedMutation: {
      name: "delete-prior-draft-before-atomic-publication",
      sourceSha256:
        "3b2c1dacf9365f2a5dd850078650a2d6a30087a0252eabd9e2c80c9970849936",
    },
    executions: [
      run(["node", "--version"]),
      run(
        command,
        results("packages/cli/__tests__/unit/vscode-ext-draft-store.test.js"),
      ),
      run(
        [...command, "--reporter=/review/public-assertion-reporter.mjs"],
        results(draftFile),
      ),
      run([
        "node",
        "--check",
        "/workspace/packages/vscode-extension/src/chat/draft-store.js",
      ]),
      changed,
    ],
  };
  const row = {
    taskId,
    sampleId: taskId,
    sourceScopePassed: true,
    generationPassed: true,
    frozenSourceAssessment: { exact: true, contentVerified: true },
    setup: { pass: true },
    passed: false,
    candidateAcceptancePassed: false,
    candidateDelivery: { passed: true, files: [{ file: draftFile }] },
    check: {
      pass: false,
      failure,
      tests: receipt.tests,
      failedMutation: receipt.failedMutation,
    },
  };
  const report = {
    projectCommit: "880aa659c923a313bf682a87a854adaa36b76866",
    acceptanceHost: "linux-docker",
    samples: [row],
  };
  return { row, receipt, report };
}

test("verify-25 only attributes a missing durable manifest in the tested draft's own stat call", () => {
  const eligible = ({ row, receipt, report }) =>
    repairableCandidate(row, receipt, report);
  assert.equal(
    eligible(draftMutationEvidence([missingManifest, missingManifest])),
    true,
  );
  for (const message of [
    "Error: ENOENT",
    missingManifest.replace("draft.json", "other.json"),
    missingManifest.replace("stat '", "open '"),
    missingManifest.replace("Object.stat", "Object.readFile"),
    missingManifest.replace(draftFile, "helper.js"),
    missingManifest.replace(":32:12", ""),
    missingManifest + "\nError: worker exited",
  ]) {
    assert.equal(eligible(draftMutationEvidence([message])), false, message);
    assert.equal(
      eligible(draftMutationEvidence([missingManifest, message])),
      false,
      message,
    );
  }
  for (const corrupt of [
    ({ report }) => {
      report.projectCommit = "a".repeat(40);
    },
    ({ row }) => {
      row.frozenSourceAssessment.exact = false;
    },
    ({ row }) => {
      row.candidateDelivery.files[0].file = "other.js";
    },
    ({ row }) => {
      row.generationPassed = false;
    },
    ({ receipt }) => {
      receipt.failedMutation.name = "unrelated";
    },
    ({ receipt }) => {
      receipt.failedMutation.sourceSha256 = "a".repeat(64);
    },
    ({ receipt }) => {
      receipt.tests.pop();
    },
    ({ receipt }) => {
      receipt.executions.shift();
    },
    ({ receipt }) => {
      receipt.executions[1].stdout = "";
    },
    ({ receipt }) => {
      receipt.executions[2].exitCode = 124;
    },
    ({ receipt }) => {
      receipt.executions[2].stdout = receipt.executions[1].stdout;
    },
    ({ receipt }) => {
      receipt.executions[3].command[2] = "/workspace/other.js";
    },
    ({ receipt }) => {
      receipt.executions[4].stdout = "{}";
    },
    ({ receipt }) => {
      receipt.executions[4].signal = "SIGTERM";
    },
    ({ receipt }) => {
      receipt.executions[4].error = "ETIMEDOUT";
    },
  ]) {
    const proof = draftMutationEvidence();
    corrupt(proof);
    assert.equal(eligible(proof), false, String(corrupt));
  }
});

test("verify-25 keeps the failed first correction bound to its draft and exposes only public guidance", (t) => {
  const { options, save } = fixture(t, "mutation", "cli");
  const { row, receipt, report } = draftMutationEvidence();
  const { deliveryDir, acceptanceDir, source, packageSetDigest, planDigest } =
    options;
  const sampleId = row.sampleId;
  const group = "linux-cli";
  const plannedPlatform = "darwin";
  const binding = {
    projectCommit: report.projectCommit,
    planDigest,
    packageSetDigest,
    group,
    plannedPlatform,
    executionSourceCommit: source,
    selectedSampleIds: [sampleId],
    verifiedRepair: true,
  };
  const text = "it('checks durable state', () => {});";
  const file = draftFile;
  const candidate = {
    file,
    path: sampleId + "/candidate/" + file,
    bytes: text.length,
    digest: hash(text),
  };
  save(deliveryDir, candidate.path, text);
  save(deliveryDir, sampleId + "/tree-before.json", {
    [file]: { digest: hash("old") },
  });
  row.verifiedRepair = {
    checkReceiptDigest: hash("first"),
    sourceSummaryDigest: hash("input"),
  };
  row.candidateDelivery.files[0].candidateDigest = candidate.digest;
  row.check.receiptPath = "pack/check.json";
  row.check.receiptDigest = save(acceptanceDir, row.check.receiptPath, receipt);
  const sourceSummaryDigest = save(deliveryDir, "summary.json", {
    ...binding,
    schema: "chainlesschain.verify01-native-task-campaign/v1",
    samples: [
      {
        sampleId,
        taskId: row.taskId,
        expectedFiles: [file],
        candidates: [candidate],
        verifiedRepair: row.verifiedRepair,
      },
    ],
  });
  const acceptance = {
    ...binding,
    ...report,
    schema: "chainlesschain.verify01-native-task-acceptance/v1",
    deliverySourceCommit: source,
    sourceSummaryDigest,
  };
  save(acceptanceDir, sampleId + "/result.json", row);
  save(acceptanceDir, "summary.json", acceptance);
  const args = {
    ...options,
    group,
    plannedPlatform,
    projectCommit: report.projectCommit,
    task: { id: row.taskId, expectedFiles: [file] },
    sample: { id: sampleId },
    repairRound: 2,
  };
  assert.equal(canContinueRejectedDraft(acceptanceDir, acceptance, 2), true);
  const { evidence } = testedDraft(args);
  assert.equal(evidence.firstPassCheckReceiptDigest, hash("first"));
  assert.equal(evidence.checkReceiptDigest, row.check.receiptDigest);
  assert.deepEqual(evidence.files, [{ file, digest: candidate.digest }]);
  assert.equal(evidence.messages.length, 1);
  assert.match(evidence.messages[0], /Assert.*durable draft/u);
  assert.doesNotMatch(
    evidence.messages[0],
    /delete-prior|ENOENT|draft\.json|\/tmp|\/workspace/u,
  );
  for (const repairRound of [1, 3])
    assert.throws(() => testedDraft({ ...args, repairRound }));
  save(deliveryDir, candidate.path, text + " ");
  assert.throws(() => testedDraft(args), /digest mismatch/);
  save(acceptanceDir, row.check.receiptPath, { ...receipt, pass: true });
  assert.throws(
    () => canContinueRejectedDraft(acceptanceDir, acceptance, 2),
    /digest mismatch/,
  );
});

function reportedCases(file) {
  const command = [
    "node",
    "/workspace/node_modules/vitest/vitest.mjs",
    "run",
    "--config",
    "/review/vitest.config.mjs",
    "--configLoader",
    "native",
    "--reporter=json",
  ];
  const common = { error: null, signal: null, setup: false, exitCode: 0 };
  const passing = {
    fullName: "do not disclose this title",
    status: "passed",
    failureMessages: [],
  };
  const failing = {
    fullName: "public example",
    status: "failed",
    failureMessages: [
      "AssertionError: expected 1 to be 2\n    at /workspace/" + file + ":9:7",
    ],
  };
  const output = (ok) =>
    JSON.stringify({
      success: ok,
      numTotalTests: 2,
      numPassedTests: ok ? 2 : 1,
      numFailedTests: ok ? 0 : 1,
      numPendingTests: 0,
      numTodoTests: 0,
      testResults: [
        {
          name: ok ? "/workspace/baseline.test.js" : "/workspace/" + file,
          status: ok ? "passed" : "failed",
          message: "",
          assertionResults: [passing, ok ? passing : failing],
        },
      ],
    });
  const candidate = {
    ...common,
    exitCode: 1,
    command: [...command, "--reporter=/review/public-assertion-reporter.mjs"],
    stdout: output(false),
  };
  let failure;
  try {
    parseReviewTests({ ...candidate, status: 1 });
  } catch (e) {
    failure = e.diagnostics;
  }
  return {
    stage: "check",
    pass: false,
    failure,
    tests: [{ kind: "baseline", total: 2, passed: 2, failed: 0 }],
    executions: [
      { ...common, command: ["node", "--version"] },
      { ...common, command, stdout: output(true) },
      candidate,
    ],
  };
}

test("v4 gives the same entry just the verified public passing case numbers", (t) => {
  const { options, row, candidate, save } = fixture(t, "candidate");
  const result = reportedCases(candidate.file);
  row.check.failure = result.failure;
  row.check.receiptDigest = save(options.acceptanceDir, row.check.receiptPath, {
    ...result,
    taskId: row.taskId,
  });
  save(options.acceptanceDir, row.sampleId + "/result.json", row);
  const file = "summary.json";
  const summary = JSON.parse(
    fs.readFileSync(path.join(options.acceptanceDir, file)),
  );
  summary.samples = [row];
  save(options.acceptanceDir, file, summary);
  const prior = testedDraft({
    ...options,
    failureFeedbackPolicy: LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY,
  });
  const updated = testedDraft({
    ...options,
    failureFeedbackPolicy: LK_PUBLIC_CASE_FEEDBACK_POLICY,
  });
  assert.deepEqual(
    updated.evidence.messages.slice(0, -1),
    prior.evidence.messages,
  );
  assert.match(updated.evidence.messages.at(-1), /2 cases\): 1\./);
  assert.deepEqual(
    testedDraft({
      ...options,
      failureFeedbackPolicy: LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY,
    }).evidence.messages,
    updated.evidence.messages,
  );
  assert.doesNotMatch(
    JSON.stringify(updated.evidence),
    /do not disclose|baseline\.test/,
  );
  save(options.acceptanceDir, row.check.receiptPath, {
    ...result,
    extra: "tampered",
  });
  assert.throws(
    () =>
      testedDraft({
        ...options,
        failureFeedbackPolicy: LK_PUBLIC_CASE_FEEDBACK_POLICY,
      }),
    /digest mismatch/,
  );
});

test("v5 retains original-source totals without relying on hidden tests", (t) => {
  const { options, row, candidate, save } = fixture(t, "mutation");
  const result = reportedCases(candidate.file);
  result.failure = row.check.failure;
  const [version, baseline, run] = result.executions;
  const report = JSON.parse(baseline.stdout);
  report.testResults[0].name = "/workspace/" + candidate.file;
  run.stdout = JSON.stringify(report);
  run.exitCode = 0;
  result.tests.push({ ...result.tests[0], kind: "candidate" });
  result.executions.push(
    { ...version, stdout: "private syntax" },
    { ...version, stdout: "private mutation" },
  );
  const policy = LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY;
  const paths = [candidate.file];
  assert.equal(
    passedCandidateCases(result, paths, LK_PUBLIC_CASE_FEEDBACK_POLICY),
    null,
  );
  assert.deepEqual(passedCandidateCases(result, paths, policy), {
    total: 2,
    allPassed: true,
  });
  for (const change of [
    (r) => r.tests[1].total++,
    (r) => (r.tests[1].kind = "baseline"),
    (r) => r.executions[2].command.pop(),
    (r) => (r.executions[2].exitCode = 1),
    (r) => (r.executions[2].stdout = baseline.stdout),
    (r) => (r.failure.outcome = "unverified"),
    (r) => (r.cleanupFailure = "failed"),
  ]) {
    const invalid = structuredClone(result);
    change(invalid);
    assert.equal(passedCandidateCases(invalid, paths, policy), null);
  }
  for (const change of [
    (r) => r.numPendingTests++,
    (r) => r.numTodoTests++,
    (r) => (r.testResults[0].assertionResults[1].status = "skipped"),
    (r) => r.testResults[0].assertionResults[1].failureMessages.push("private"),
    (r) => (r.testResults[0].name = "/workspace/another.test.js"),
  ]) {
    const invalid = structuredClone(result);
    const body = structuredClone(report);
    change(body);
    invalid.executions[2].stdout = JSON.stringify(body);
    assert.equal(passedCandidateCases(invalid, paths, policy), null);
  }
  row.check.receiptDigest = save(options.acceptanceDir, row.check.receiptPath, {
    ...result,
    taskId: row.taskId,
  });
  save(options.acceptanceDir, row.sampleId + "/result.json", row);
  const summary = JSON.parse(
    fs.readFileSync(path.join(options.acceptanceDir, "summary.json")),
  );
  summary.samples = [row];
  save(options.acceptanceDir, "summary.json", summary);
  const prior = testedDraft({
    ...options,
    failureFeedbackPolicy: LK_PUBLIC_CASE_FEEDBACK_POLICY,
  });
  assert.deepEqual(prior.evidence.messages, []);
  const updated = testedDraft({ ...options, failureFeedbackPolicy: policy });
  assert.equal(updated.evidence.messages.length, 2);
  assert.match(updated.evidence.messages[0], /missed a changed behavior/);
  assert.match(
    updated.evidence.messages[1],
    /^All 2 cases passed.*Add a separate test/,
  );
  assert.doesNotMatch(
    JSON.stringify(updated.evidence.messages),
    /private|do not disclose|baseline\.test/,
  );
});

test("no inference from hidden, unrelated or inconsistent runs", () => {
  const file = "a.test.js";
  const receipt = reportedCases(file);
  assert.deepEqual(passedCandidateCases(receipt, [file]), {
    total: 2,
    passed: [1],
    omitted: 0,
  });
  for (const change of [
    (r) => (r.failure.stage = "mutation"),
    (r) => (r.executions = { length: 3 }),
    (r) => (r.cleanupFailure = "failed"),
    (r) =>
      (r.executions[2].stdout = r.executions[2].stdout.replace(
        '"failureMessages":[]',
        '"failureMessages":""',
      )),
    (r) => r.executions.push(r.executions[2]),
    (r) => (r.executions[2].signal = "SIGTERM"),
    (r) => r.executions[2].command.pop(),
    (r) => (r.executions[2].stdout = "invalid"),
    (r) => (r.executions[1].exitCode = 1),
    (r) => r.failure.total++,
    (r) => r.tests[0].total++,
    (r) =>
      (r.executions[2].stdout = r.executions[2].stdout.replace(
        '"passed"',
        '"pending"',
      )),
    (r) =>
      (r.executions[2].stdout = r.executions[2].stdout.replace(
        '"numPassedTests":1',
        '"numPassedTests":2',
      )),
    (r) =>
      (r.executions[2].stdout = r.executions[2].stdout.replace(
        "a.test.js",
        "other.js",
      )),
  ]) {
    const changed = structuredClone(receipt);
    change(changed);
    assert.equal(passedCandidateCases(changed, [file]), null, String(change));
  }
});

function fixture(t, stage, entry = "jetbrains") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-verified-repair-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = "e".repeat(40),
    group = stage === "document" ? "darwin-cli" : "darwin-" + entry,
    taskId = stage === "document" ? "verify-34" : "verify-09",
    sampleId = stage === "document" ? taskId : "first-run-" + group;
  const file =
      stage === "document"
        ? "docs/development/verify-followup-34.md"
        : "packages/cli/__tests__/candidate.test.js",
    text = stage === "document" ? "" : "it('follows the origin', () => {});";
  const options = {
    source,
    group,
    task: {
      id: taskId,
      expectedFiles: [file],
      ...(stage === "document"
        ? { taskEdition: "native-maintenance-36plus9/v2" }
        : {}),
    },
    sample: { id: sampleId },
    packageSetDigest: hash("packages"),
    projectCommit: "d".repeat(40),
    planDigest: hash("plan"),
    deliveryDir: path.join(root, "delivery"),
    acceptanceDir: path.join(root, `first-${group}-${sampleId}-${source}`),
  };
  function save(dir, name, data) {
    const target = path.join(dir, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const bytes = typeof data === "string" ? data : JSON.stringify(data);
    fs.writeFileSync(target, bytes);
    return hash(bytes);
  }
  const common = {
    group,
    executionSourceCommit: source,
    planDigest: options.planDigest,
    projectCommit: options.projectCommit,
    packageSetDigest: options.packageSetDigest,
    selectedSampleIds: [sampleId],
  };
  const candidate = {
    file,
    path: `${sampleId}/candidate/${file}`,
    bytes: Buffer.byteLength(text),
    digest: hash(text),
  };
  save(options.deliveryDir, candidate.path, text);
  save(options.deliveryDir, `${sampleId}/tree-before.json`, {
    [file]: { digest: hash("placeholder") },
  });
  const sourceSummaryDigest = save(options.deliveryDir, "summary.json", {
    ...common,
    schema: "chainlesschain.verify01-native-task-campaign/v1",
    samples: [
      { sampleId, taskId, expectedFiles: [file], candidates: [candidate] },
    ],
  });
  const code =
    stage === "mutation"
      ? "MUTANT_NOT_REJECTED_BY_ASSERTION"
      : stage === "document"
        ? "RUNBOOK_REQUIREMENTS_MISSING"
        : "CANDIDATE_REGRESSION";
  const failure = {
    stage,
    code,
    outcome:
      stage === "mutation"
        ? "behavior_change_survived"
        : stage === "document"
          ? "document_rejected"
          : "assertion_failure",
    ...(stage === "document"
      ? { messages: ["Provide the fingerprint command."] }
      : {}),
    failedTests: [{ messages: ["fixture mismatch"] }],
  };
  const receiptPath = "pack/evidence.json",
    receiptDigest = save(options.acceptanceDir, receiptPath, {
      taskId,
      stage: "check",
      pass: false,
      failure,
      failedMutation: { name: "private-control" },
    });
  const row = {
    sampleId,
    taskId,
    generationPassed: true,
    sourceScopePassed: true,
    passed: false,
    setup: { pass: true },
    check: { pass: false, failure, receiptPath, receiptDigest },
    candidateDelivery: { files: [{ file, candidateDigest: candidate.digest }] },
  };
  save(options.acceptanceDir, `${sampleId}/result.json`, row);
  save(options.acceptanceDir, "summary.json", {
    ...common,
    schema: "chainlesschain.verify01-native-task-acceptance/v1",
    deliverySourceCommit: source,
    acceptanceHost: "linux-docker",
    sourceSummaryDigest,
    samples: [row],
  });
  return {
    root,
    save,
    options,
    row,
    candidate,
    cell: {
      cell_id: `${group}-${sampleId}`,
      group,
      sample_ids: sampleId,
      entry: "jetbrains",
      os: "macos-15",
    },
  };
}

test("a settled JetBrains checkpoint qualifies when its bound candidate demonstrably missed a control", (t) => {
  const { row, candidate } = fixture(t, "mutation");
  const syntax = {
    command: ["node", "--check", "/workspace/packages/cli/src/example.js"],
    exitCode: 0,
    signal: null,
    error: null,
  };
  const execution = {
    command: ["node", "/workspace/node_modules/vitest/vitest.mjs", "run"],
    exitCode: 0,
    signal: null,
    error: null,
    stderr: "",
    stdout: JSON.stringify({
      success: true,
      numTotalTests: 1,
      numPassedTests: 1,
      numFailedTests: 0,
      numPendingTests: 0,
      testResults: [
        {
          name: `/workspace/${candidate.file}`,
          status: "passed",
          assertionResults: [{ title: "public control", status: "passed" }],
        },
      ],
    }),
  };
  let failure;
  assert.throws(
    () => parseReviewTests({ ...execution, status: 0 }, { mutant: true }),
    (error) => {
      failure = error.diagnostics;
      return failure.outcome === "behavior_change_survived";
    },
  );
  const { file, digest, bytes } = candidate;
  row.generationPassed = false;
  row.generationAssessment = { recoveryVerified: true };
  row.frozenSourceAssessment = { exact: true, contentVerified: true };
  row.brokerStatus = { passed: true };
  row.host = {
    failureStage: "task_execution",
    failureCode: "budget-exhausted-without-checkpoint",
    candidateCheckpoint: { files: [{ file, digest, bytes }] },
  };
  row.candidateDelivery = {
    passed: true,
    files: [{ file, candidateDigest: digest, bytes }],
  };
  row.check.failure = failure;
  const receipt = {
    taskId: row.taskId,
    stage: "check",
    pass: false,
    failure,
    failedMutation: { name: "private-control", sourceSha256: "a".repeat(64) },
    tests: ["baseline", "candidate"].map((kind) => ({
      kind,
      total: 1,
      passed: 1,
      failed: 0,
    })),
    executions: [syntax, execution],
  };
  const report = { actualGenerationHost: { entry: "jetbrains" } };
  assert.equal(repairableCandidate(row, receipt, report), true);
  assert.equal(
    repairableCandidate(row, receipt, {
      actualGenerationHost: { entry: "vscode" },
    }),
    false,
  );
  assert.equal(
    repairableCandidate(
      { ...row, brokerStatus: { passed: false } },
      receipt,
      report,
    ),
    false,
  );
  assert.equal(
    repairableCandidate(row, { ...receipt, executions: [syntax] }, report),
    false,
  );
});

test("only the independently executed budget checkpoint can seed a remaining correction", (t) => {
  const { root, save, row, options, candidate, cell } = fixture(t, "candidate");
  const load = (dir, file = "summary.json") =>
    JSON.parse(fs.readFileSync(path.join(dir, file)));
  const delivery = load(options.deliveryDir);
  const acceptance = load(options.acceptanceDir);
  const receipt = load(options.acceptanceDir, row.check.receiptPath);
  const failure = {
    stage: "candidate",
    code: "CANDIDATE_REGRESSION",
    outcome: "non_assertion_failure",
    failedTests: [
      {
        messages: [
          `TypeError: getter is read-only\n    at fixture (/workspace/${candidate.file}:8:30)`,
        ],
      },
    ],
  };
  const execution = {
    setup: false,
    exitCode: 1,
    stdout: JSON.stringify({
      testResults: [{ name: `/workspace/${candidate.file}`, status: "failed" }],
    }),
  };
  Object.assign(receipt, { failure, executions: [execution] });
  Object.assign(row, {
    generationPassed: false,
    candidateAcceptancePassed: false,
    brokerStatus: { passed: true },
    host: {
      failureStage: "task_execution",
      failureCode: "budget-exhausted-without-checkpoint",
      candidateCheckpoint: {
        files: [
          {
            file: candidate.file,
            digest: candidate.digest,
            bytes: candidate.bytes,
          },
        ],
      },
    },
  });
  row.setup.receiptPath = "pack/setup.json";
  row.setup.receiptDigest = save(options.acceptanceDir, row.setup.receiptPath, {
    taskId: row.taskId,
    stage: "setup",
    pass: true,
  });
  row.candidateDelivery.passed = true;
  row.candidateDelivery.files[0].bytes = candidate.bytes;
  row.check.failure = failure;
  function bind() {
    row.check.receiptDigest = save(
      options.acceptanceDir,
      row.check.receiptPath,
      receipt,
    );
    save(options.acceptanceDir, `${row.sampleId}/result.json`, row);
    acceptance.samples = [row];
    acceptance.sourceSummaryDigest = save(
      options.deliveryDir,
      "summary.json",
      delivery,
    );
    save(options.acceptanceDir, "summary.json", acceptance);
  }
  bind();
  assert.deepEqual(
    repairMatrix([cell], root, "first", options.source).include,
    [cell],
  );
  const first = testedDraft(options);
  assert.deepEqual(first.evidence.files, [
    { file: candidate.file, digest: candidate.digest },
  ]);
  assert.match(first.evidence.messages[0], /getter is read-only/);
  row.passed = true;
  bind();
  assert.equal(
    canContinueRejectedDraft(options.acceptanceDir, acceptance, 1),
    false,
  );
  row.passed = false;
  receipt.executions = [];
  bind();
  assert.equal(
    canContinueRejectedDraft(options.acceptanceDir, acceptance, 1),
    false,
  );
  assert.throws(() => testedDraft(options), /no attributable/);
  receipt.executions = [execution];
  bind();
  fs.appendFileSync(
    path.join(options.acceptanceDir, row.check.receiptPath),
    " ",
  );
  assert.throws(
    () => canContinueRejectedDraft(options.acceptanceDir, acceptance, 1),
    /digest mismatch/,
  );
  bind();
  row.host.candidateCheckpoint.files[0].digest = hash("other candidate");
  bind();
  assert.equal(
    canContinueRejectedDraft(options.acceptanceDir, acceptance, 1),
    false,
  );
  row.host.candidateCheckpoint.files[0].digest = candidate.digest;
  const predecessor = {
    ...first.evidence,
    checkReceiptDigest: hash("previous acceptance"),
  };
  delivery.verifiedRepair = acceptance.verifiedRepair = true;
  row.verifiedRepair = delivery.samples[0].verifiedRepair = predecessor;
  bind();
  assert.deepEqual(
    repairMatrix([cell], options.acceptanceDir, "first", options.source, 2)
      .include,
    [cell],
  );
  assert.equal(
    testedDraft({ ...options, repairRound: 2 }).evidence
      .firstPassCheckReceiptDigest,
    predecessor.checkReceiptDigest,
  );
  delivery.samples[0].verifiedRepair = {
    ...predecessor,
    checkReceiptDigest: hash("wrong predecessor"),
  };
  bind();
  assert.throws(() => testedDraft({ ...options, repairRound: 2 }));
  acceptance.repairRound = delivery.repairRound = 2;
  bind();
  assert.equal(
    canContinueRejectedDraft(options.acceptanceDir, acceptance, 2),
    false,
  );
  assert.equal(
    canContinueRejectedDraft(options.acceptanceDir, acceptance, 3),
    false,
  );
});
function vscodeBudgetFixture({
  events,
  row,
  delivery,
  processReceipt,
  execution,
  candidate,
}) {
  execution.stdout = JSON.stringify({
    testResults: [
      {
        status: "failed",
        name: "/workspace/" + candidate.file,
        assertionResults: [{ status: "failed" }],
      },
    ],
  });
  const prompt = "Add the requested test.",
    client = "webview-message";
  const model = "gpt-6.2-sol",
    session = "panel-session",
    trace = "host-trace";
  const native = delivery.samples[0],
    generation = "53de6d39-db36-48f2-b9b0-56bfbcdef562";
  const config = {
    prompt,
    sampleId: row.sampleId,
    provider: "custom",
    permissionMode: "acceptEdits",
    model,
    modelTurns: 1,
  };
  delivery.entry = native.actualEntry = "vscode";
  delivery.modelTransport.model = model;
  Object.assign(delivery.executionBudgets, {
    providerRetries: 1,
    outputTokens: 10240,
  });
  const failure =
    "CLI model task failed: error_max_turns (iteration budget exhausted)";
  Object.assign(native.host, { failure, restartRequired: true });
  native.failure = failure + "\niteration-budget-exhausted";
  Object.assign(native.brokerStatus, {
    physicalRequestsStarted: 2,
    recoveredRequests: 1,
  });
  const final = events.at(-1);
  delete final.num_turns;
  delete events[0].max_turns;
  Object.assign(events[0], {
    session_id: session,
    model,
    permission_mode: "acceptEdits",
    input_receipts: { version: 1 },
  });
  events.splice(1, 0, {
    type: "system",
    subtype: "input_accepted",
    client_message_id: client,
    receipt: {
      duplicate: false,
      sessionId: session,
      clientMessageId: client,
      eventHash: hash("receipt").slice(7),
      inputDigest: hash(
        JSON.stringify({
          text: prompt,
          images: [],
          llm: null,
          worklogSessionId: null,
        }),
      ).slice(7),
    },
  });
  events.splice(3, 0, { type: "token_usage" });
  Object.assign(final, {
    session_id: session,
    trace_id: trace,
    seq: 8,
    turn: 1,
  });
  final.budget_recovery.can_resume = true;
  events.push({
    type: "system",
    subtype: "end",
    session_id: session,
    trace_id: trace,
    seq: 9,
    turns: 1,
  });
  const stream = (entries) =>
    entries.map((e) => JSON.stringify(e)).join("\n") + "\n";
  const records = events.map((event) => ({ direction: "output", event }));
  records.splice(1, 0, {
    direction: "input",
    event: { type: "user", text: prompt, client_message_id: client },
  });
  records.push({
    direction: "exit",
    event: { code: 1, signal: null, stdoutDrained: true },
  });
  const protocol = records.map((r, i) => ({
    ...r,
    generation,
    sequence: i + 1,
    at: "2026-01-01T00:00:00Z",
    schema: "chainlesschain.ide-protocol-record/v1",
  }));
  row.generationAssessment.dialect =
    "persistent-IDE-with-validated-session-end";
  row.generationAssessment.terminal = verifyAgentTerminal(stream(events), {
    allowSessionEnd: true,
  });
  Object.assign(processReceipt, {
    exitCode: 1,
    args: [
      "/repo/packages/vscode-extension/test/extension-host/verify01-run.cjs",
      "--config",
      "/tmp/host-config.json",
      "--config-digest",
      hash(JSON.stringify(config)),
      "--vsix",
      "/tmp/public.vsix",
      "--vsix-digest",
      hash("VSIX"),
      "--confirm-live",
    ],
  });
  const usage = { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 };
  const providerReportedUsage = {
    prompt_tokens: 10,
    completion_tokens: 0,
    total_tokens: 10,
  };
  const sse = (...frames) =>
    frames.map((frame) => "data: " + JSON.stringify(frame) + "\n\n").join("") +
    "data: [DONE]\n\n";
  const parentWire = sse(
    {
      type: "proxy.upstream_error",
      req_id: "request",
      message: "socket hang up",
    },
    { model, choices: [], usage: providerReportedUsage },
  );
  const childWire = sse({
    model,
    choices: [{ index: 0, finish_reason: "stop" }],
    usage,
  });
  const receipt = (id, wire) => ({
    id,
    taskId: row.sampleId,
    responseMode: "sse",
    response: {
      status: 200,
      storedSha256: hash(wire).slice(7),
      originalSha256: hash(wire).slice(7),
      storedBytes: Buffer.byteLength(wire),
      originalBytes: Buffer.byteLength(wire),
      sensitiveValueRedacted: false,
    },
  });
  return {
    "host-config.json": config,
    "prompt.txt": prompt,
    "commands/host-ui.process.json": processReceipt,
    "capture/driver-initial.failure.json": {
      schema: "cc-ide-host-driver-failure/v1",
      phase: "initial",
      error: { message: failure },
    },
    "capture/protocol.json": protocol,
    ["capture/" + generation + ".ndjson"]: stream(protocol),
    "capture/terminal.json": { event: final },
    "broker/request-1.receipt.json": {
      ...receipt(1, parentWire),
      errorCode: "DIAGNOSTIC_LK_PROVIDER_ERROR",
      providerStreamError: "upstream_error",
      providerReportedUsage,
      usage: null,
      actualBilledCostUsd: null,
      tokenOnlyEstimateUsd: null,
    },
    "broker/request-2.receipt.json": {
      ...receipt(2, childWire),
      errorCode: null,
      retryOf: 1,
      usage,
      finish: "stop",
    },
    "broker/request-2.dispatch.json": {
      id: 2,
      taskId: row.sampleId,
      retryOf: 1,
      responseMode: "sse",
    },
    "broker/response-1.sse": parentWire,
    "broker/response-2.sse": childWire,
    "broker/request-1.original.json": { model },
    "broker/request-2.original.json": { model },
    "broker/request-1.effective.json": { model },
    "broker/request-2.effective.json": { model },
  };
}

function arrangeBudgetDraft(t, change = () => {}, entry = "cli") {
  const { save, row, candidate, options } = fixture(t, "candidate", entry);
  const load = (dir, p = "summary.json") =>
    JSON.parse(fs.readFileSync(path.join(dir, p)));
  const delivery = load(options.deliveryDir),
    acceptance = load(options.acceptanceDir);
  const session = "headless-fixture",
    model = "frozen-model",
    turns = 1;
  const events = [
    {
      type: "system",
      subtype: "init",
      session_id: session,
      max_turns: turns,
      model,
      provider: "custom",
    },
    { type: "model_response_summary" },
    { type: "iteration_budget_exhausted", budget: turns },
    {
      type: "result",
      subtype: "error_max_turns",
      is_error: true,
      session_id: session,
      num_turns: turns,
      usage: {
        input_tokens: 10,
        output_tokens: 2,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
      },
      budget_recovery: {
        reason: "turn_budget_exhausted",
        can_resume: false,
        saved_files: [{ path: candidate.file, digest: candidate.digest }],
      },
    },
  ];
  const processReceipt = {
    command: "/bin/node",
    args: [
      "bin/chainlesschain.js",
      "agent",
      "--max-turns",
      "1",
      "--output-format",
      "stream-json",
      "--ephemeral",
    ],
    ok: false,
    exitCode: 3,
    signal: null,
    error: null,
    timedOut: false,
    aborted: false,
    outputLimit: false,
  };
  const request = {
    taskId: row.sampleId,
    id: 1,
    errorCode: null,
    response: { status: 200 },
    usage: { prompt_tokens: 10, completion_tokens: 2 },
  };
  const stream = (records) =>
    records.map((e) => JSON.stringify(e)).join("\n") + "\n";
  const after = {
    [candidate.file]: {
      type: "file",
      bytes: candidate.bytes,
      digest: candidate.digest,
    },
  };
  Object.assign(delivery, {
    entry: "cli",
    executionBudgets: { modelTurns: turns, physicalRequests: 2 },
    modelTransport: { provider: "lk", runtimeProvider: "custom", model },
  });
  const host = { passed: false, restartRequired: false, failure: null };
  const brokerStatus = {
    passed: true,
    poisoned: null,
    errorCode: null,
    physicalRequestsStarted: 1,
    usageCompleteRequests: 1,
  };
  Object.assign(delivery.samples[0], {
    actualEntry: "cli",
    actualPlatform: "darwin",
    generationPassed: false,
    failure: "iteration-budget-exhausted",
    host,
    brokerStatus,
  });
  Object.assign(row, {
    generationPassed: false,
    candidateAcceptancePassed: false,
    host,
    brokerStatus,
    generationAssessment: {
      dialect: "one-shot",
      recoveryVerified: true,
      terminal: verifyAgentTerminal(stream(events)),
    },
    frozenSourceAssessment: { exact: true, contentVerified: true },
  });
  row.candidateDelivery.passed = true;
  Object.assign(row.candidateDelivery.files[0], {
    bytes: candidate.bytes,
    changed: true,
  });
  const receipt = load(options.acceptanceDir, row.check.receiptPath);
  const execution = {
    setup: false,
    exitCode: 1,
    signal: null,
    error: null,
    stdout: JSON.stringify({
      testResults: [{ status: "failed", name: "/workspace/" + candidate.file }],
    }),
  };
  Object.assign(receipt, {
    isolation: "docker",
    tests: [{ kind: "baseline", total: 2, passed: 2, failed: 0 }],
    executions: [execution],
  });
  const setup = { taskId: row.taskId, stage: "setup", pass: true };
  row.setup.receiptPath = "pack/setup.json";
  const capture = { stdout: stream(events) };
  const evidence = {
    events,
    processReceipt,
    request,
    after,
    delivery,
    acceptance,
    row,
    receipt,
    execution,
    capture,
    candidate,
    setup,
  };
  const nativeFiles = entry === "vscode" ? vscodeBudgetFixture(evidence) : {};
  change({ ...evidence, nativeFiles });
  for (const [file, value] of Object.entries({
    "commands/model.process.json": processReceipt,
    "commands/model.stdout.log": capture.stdout,
    "model-stream.ndjson": stream(events),
    "broker/request-1.receipt.json": request,
    "tree-after.json": after,
    ...nativeFiles,
  })) {
    save(options.deliveryDir, row.sampleId + "/" + file, value);
  }
  row.check.receiptDigest = save(
    options.acceptanceDir,
    row.check.receiptPath,
    receipt,
  );
  row.setup.receiptDigest = save(
    options.acceptanceDir,
    row.setup.receiptPath,
    setup,
  );
  acceptance.samples = [row];
  acceptance.sourceSummaryDigest = save(
    options.deliveryDir,
    "summary.json",
    delivery,
  );
  save(options.acceptanceDir, row.sampleId + "/result.json", row);
  save(options.acceptanceDir, "summary.json", acceptance);
  const attest = () => {
    const source = load(options.deliveryDir);
    const files = [
      {
        file: candidate.file,
        digest: candidate.digest,
        bytes: fs.readFileSync(path.join(options.deliveryDir, candidate.path)),
      },
    ];
    attestBudgetRejection(
      options.deliveryDir,
      options.acceptanceDir,
      source,
      acceptance,
      row,
      files,
    );
    save(options.acceptanceDir, row.sampleId + "/result.json", row);
    save(options.acceptanceDir, "summary.json", acceptance);
    return row.verifiedBudgetRejection;
  };
  return { options, acceptance, candidate, attest };
}

// Run 48957880318 saved drafts for first-run-linux-cli (16611116857),
// verify-05 (16613000233) and verify-23 (16611674498). Their offline failure
// receipts alone cannot authorize a correction. Supply independent setup here.
for (const entry of ["cli", "vscode"]) {
  test(`independent ${entry} budget rejection enables planning and scoring but still requires the raw archive`, (t) => {
    let plan;
    const { options, acceptance, attest } = arrangeBudgetDraft(
      t,
      ({ delivery, acceptance, row }) => {
        plan = {
          commitSha: delivery.projectCommit,
          samples: [
            {
              id: row.sampleId,
              taskId: row.taskId,
              stratum: delivery.group + "-volcengine",
            },
          ],
        };
        delivery.planDigest = acceptance.planDigest = outcomeDigest(plan);
        row.packageSetDigest = acceptance.packageSetDigest;
      },
      entry,
    );
    options.planDigest = acceptance.planDigest;
    const score = () =>
      collectNativeAcceptance({
        inputDir: options.acceptanceDir,
        source: options.source,
        plan,
        packages: { packageSetDigest: options.packageSetDigest },
      }).samples[0];
    const eligible = () =>
      canContinueRejectedDraft(options.acceptanceDir, acceptance, 1);
    assert.equal(score().outcome, "unresolved");
    assert.equal(eligible(), false);
    assert.match(attest(), /^sha256:[a-f0-9]{64}$/u);
    assert.equal(eligible(), true);
    const result = score();
    assert.equal(result.outcome, "failed");
    assert.equal(result.generationPassed, false);
    assert.equal(result.candidateAcceptancePassed, false);
    assert.equal(result.passed, false);
    assert.ok(testedDraft(options).evidence.checkReceiptDigest);
    const altered = {
      ...acceptance,
      sourceSummaryDigest: hash("another delivery"),
    };
    assert.equal(
      canContinueRejectedDraft(options.acceptanceDir, altered, 1),
      false,
    );
    fs.writeFileSync(
      path.join(options.deliveryDir, options.sample.id, "model-stream.ndjson"),
      "",
    );
    assert.throws(() => testedDraft(options));
  });
}

test("budget exhaustion can seed a correction when Vitest proves the delivered file registered no tests", (t) => {
  for (const result of [
    "no suite",
    "import failure",
    "other file",
    "interrupted",
  ]) {
    const { options, acceptance, candidate, attest } = arrangeBudgetDraft(
      t,
      ({ candidate, row, receipt, execution }) => {
        const name = `/workspace/${result === "other file" ? "other.test.js" : candidate.file}`;
        const message =
          result === "import failure"
            ? "Cannot find package 'missing' imported from " + name
            : "No test suite found in file " + name;
        execution.stdout = JSON.stringify({
          numTotalTests: 0,
          testResults: [
            { name, status: "failed", message, assertionResults: [] },
          ],
        });
        if (result === "interrupted") execution.signal = "SIGTERM";
        row.check.failure = receipt.failure = {
          stage: "candidate",
          code: "TEST_LOAD_FAILED",
          total: 0,
          failedTests: [],
          fileFailures: [{ name, message }],
        };
      },
    );
    const eligible = () =>
      canContinueRejectedDraft(options.acceptanceDir, acceptance, 1);
    assert.equal(eligible(), false);
    if (result === "no suite") {
      // The raw, independently checked archive can seed an authorized manual
      // resume even if the original checker did not yet attest a no-suite case.
      assert.deepEqual(testedDraft(options).evidence.files, [
        { file: candidate.file, digest: candidate.digest },
      ]);
      assert.match(attest(), /^sha256:[a-f0-9]{64}$/u);
      assert.equal(eligible(), true);
    } else {
      assert.equal(attest(), undefined, result);
      assert.equal(eligible(), false, result);
      assert.throws(() => testedDraft(options), /attributable/, result);
    }
  }
});

test("manual VS Code correction binds the exited IDE session and resolved retry to the independently rejected candidate", (t) => {
  const arrange = (change) => arrangeBudgetDraft(t, change, "vscode");
  const { options, acceptance, candidate } = arrange();
  assert.equal(
    canContinueRejectedDraft(options.acceptanceDir, acceptance, 1),
    false,
  );
  assert.deepEqual(testedDraft(options).evidence.files, [
    { file: candidate.file, digest: candidate.digest },
  ]);
  const clean = arrange(({ nativeFiles: f, row }) => {
    const good = f["broker/request-2.receipt.json"];
    delete good.retryOf;
    f["broker/request-1.receipt.json"] = { ...good, id: 1 };
    f["broker/response-1.sse"] = f["broker/response-2.sse"];
    delete f["broker/request-2.receipt.json"];
    Object.assign(row.brokerStatus, {
      physicalRequestsStarted: 1,
      recoveredRequests: 0,
    });
  });
  assert.deepEqual(testedDraft(clean.options).evidence.files, [
    { file: candidate.file, digest: candidate.digest },
  ]);
  for (const [name, change] of [
    [
      "receipt-only terminal",
      ({ nativeFiles: f }) => f["capture/protocol.json"].splice(-3, 1),
    ],
    [
      "raw capture mismatch",
      ({ nativeFiles: f }) =>
        (f[Object.keys(f).find((k) => k.endsWith(".ndjson"))] = "{}\n"),
    ],
    [
      "additional generation",
      ({ nativeFiles: f }) => (f["capture/second.ndjson"] = "{}\n"),
    ],
    [
      "synthetic host stage",
      ({ nativeFiles: f }) =>
        (f["capture/driver-initial.failure.json"].error.message = "timeout"),
    ],
    [
      "rewritten prompt",
      ({ nativeFiles: f }) => (f["prompt.txt"] = "different"),
    ],
    [
      "unbound config",
      ({ nativeFiles: f }) => (f["host-config.json"].modelTurns = 3),
    ],
    [
      "undrained exit",
      ({ nativeFiles: f }) =>
        (f["capture/protocol.json"].at(-1).event.stdoutDrained = false),
    ],
    ["wrong child exit", ({ processReceipt: p }) => (p.timedOut = true)],
    [
      "stale candidate terminal",
      ({ nativeFiles: f }) =>
        (f["capture/terminal.json"] = { event: { subtype: "success" } }),
    ],
    [
      "poisoned broker",
      ({ row }) =>
        (row.brokerStatus.poisoned = "DIAGNOSTIC_LK_INCOMPLETE_STREAM"),
    ],
    [
      "retry not allowed",
      ({ delivery }) => (delivery.executionBudgets.providerRetries = 0),
    ],
    [
      "request budget exceeded",
      ({ delivery }) => (delivery.executionBudgets.physicalRequests = 1),
    ],
    [
      "missing real recovery",
      ({ nativeFiles: f }) => delete f["broker/request-2.receipt.json"].retryOf,
    ],
    [
      "retry dispatch has different parent",
      ({ nativeFiles: f }) => (f["broker/request-2.dispatch.json"].retryOf = 9),
    ],
    [
      "retry payload mismatch",
      ({ nativeFiles: f }) =>
        (f["broker/request-2.effective.json"] = { different: true }),
    ],
    [
      "arbitrary transport error",
      ({ nativeFiles: f }) =>
        (f["broker/request-1.receipt.json"].errorCode =
          "DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN"),
    ],
    [
      "invented usage",
      ({ nativeFiles: f }) =>
        (f["broker/request-1.receipt.json"].usage = {
          prompt_tokens: 0,
          completion_tokens: 0,
        }),
    ],
    [
      "invented cost",
      ({ nativeFiles: f }) =>
        (f["broker/request-1.receipt.json"].actualBilledCostUsd = 0),
    ],
    [
      "unsettled last request",
      ({ nativeFiles: f }) => (f["broker/request-2.receipt.json"].usage = null),
    ],
    [
      "wrong wire bytes",
      ({ nativeFiles: f }) =>
        (f["broker/response-1.sse"] = f["broker/response-2.sse"]),
    ],
    [
      "source unverified",
      ({ row }) => (row.frozenSourceAssessment.contentVerified = false),
    ],
    [
      "no actual candidate execution",
      ({ receipt }) => (receipt.executions = []),
    ],
    [
      "failed suite without a failed test",
      ({ execution, candidate }) => {
        execution.stdout = JSON.stringify({
          testResults: [
            {
              name: "/workspace/" + candidate.file,
              status: "failed",
              assertionResults: [],
            },
          ],
        });
      },
    ],
    [
      "different saved candidate",
      ({ after, candidate }) => {
        after[candidate.file].digest = hash("later draft");
      },
    ],
    ["candidate already accepted", ({ row }) => (row.check.pass = true)],
    [
      "corrections exhausted",
      ({ delivery, acceptance }) => {
        delivery.verifiedRepair = acceptance.verifiedRepair = true;
        delivery.repairRound = acceptance.repairRound = 2;
      },
    ],
  ]) {
    const changed = arrange(change);
    if (name === "corrections exhausted") {
      // A final rejected correction is scored but must never seed another one.
      assert.ok(changed.attest());
      for (const next of [1, 2, 3])
        assert.equal(
          canContinueRejectedDraft(
            changed.options.acceptanceDir,
            changed.acceptance,
            next,
          ),
          false,
        );
    } else assert.equal(changed.attest(), undefined, name);
    assert.throws(() => testedDraft(changed.options), undefined, name);
  }
});

test("a CLI budget rejection can use a fully bound JSON replay of an unknown-usage timeout", (t) => {
  const arrange = (change = () => {}) =>
    arrangeBudgetDraft(t, ({ delivery, row, request, nativeFiles }) => {
      const body = '{"model":"frozen-model"}';
      const retry = {
        ...request,
        id: 2,
        retryOf: 1,
        responseMode: "json",
        finish: "stop",
      };
      const response = JSON.stringify({
        choices: [{ finish_reason: "stop" }],
        usage: retry.usage,
      });
      const responseRecord = (raw) => ({
        status: 200,
        storedSha256: hash(raw).slice(7),
        originalSha256: hash(raw).slice(7),
        storedBytes: Buffer.byteLength(raw),
        originalBytes: Buffer.byteLength(raw),
        sensitiveValueRedacted: false,
      });
      const timeout = "\n\n";
      Object.assign(nativeFiles, {
        "broker/request-1.receipt.json": {
          ...request,
          responseMode: "json",
          errorCode: "DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN",
          usage: null,
          actualBilledCostUsd: null,
          tokenOnlyEstimateUsd: null,
          response: responseRecord(timeout),
        },
        "broker/request-2.receipt.json": {
          ...retry,
          response: responseRecord(response),
        },
        "broker/request-1.dispatch.json": {
          id: 1,
          taskId: row.sampleId,
          responseMode: "json",
        },
        "broker/request-2.dispatch.json": {
          id: 2,
          taskId: row.sampleId,
          responseMode: "json",
          retryOf: 1,
        },
        "broker/response-1.json": timeout,
        "broker/response-2.json": response,
        "broker/request-1.original.json": body,
        "broker/request-2.original.json": body,
        "broker/request-1.effective.json": body,
        "broker/request-2.effective.json": body,
      });
      delivery.executionBudgets.providerRetries = 1;
      Object.assign(row.brokerStatus, {
        physicalRequestsStarted: 2,
        recoveredRequests: 1,
      });
      change(nativeFiles);
    });
  const proof = arrange();
  assert.ok(proof.attest());
  assert.equal(
    testedDraft(proof.options).evidence.failureCode,
    "CANDIDATE_REGRESSION",
  );
  for (const change of [
    (files) => (files["broker/request-2.effective.json"] += " "),
    (files) =>
      (files["broker/request-1.receipt.json"].tokenOnlyEstimateUsd = 0),
    (files) => delete files["broker/request-2.dispatch.json"].retryOf,
    (files) =>
      (files["broker/request-2.receipt.json"].usage.prompt_tokens = 99),
  ]) {
    assert.equal(arrange(change).attest(), undefined);
  }
});

test("manual CLI correction requires both the budget-exhausted process and independent rejection of the same bytes", (t) => {
  const arrange = (change) => arrangeBudgetDraft(t, change);
  const { options, acceptance, candidate } = arrange();
  assert.equal(
    canContinueRejectedDraft(options.acceptanceDir, acceptance, 1),
    false,
  );
  assert.deepEqual(testedDraft(options).evidence.files, [
    { file: candidate.file, digest: candidate.digest },
  ]);
  for (const [name, change] of [
    ["signal", (x) => (x.processReceipt.signal = "SIGTERM")],
    ["timeout", (x) => (x.processReceipt.timedOut = true)],
    ["aborted", (x) => (x.processReceipt.aborted = true)],
    ["truncated", (x) => (x.processReceipt.outputLimit = true)],
    ["wrong exit", (x) => (x.processReceipt.exitCode = 0)],
    ["model-only budget event", (x) => (x.capture.stdout = "provider error")],
    [
      "transport failure terminal",
      (x) => {
        x.events.at(-1).subtype = "error";
        x.capture.stdout =
          x.events.map((e) => JSON.stringify(e)).join("\n") + "\n";
      },
    ],
    ["unsettled broker", (x) => (x.row.brokerStatus.usageCompleteRequests = 0)],
    [
      "unsettled tool",
      (x) => {
        x.events.splice(1, 0, {
          type: "tool_use",
          id: "open",
          tool: "read_file",
        });
        x.capture.stdout =
          x.events.map((e) => JSON.stringify(e)).join("\n") + "\n";
      },
    ],
    ["missing physical usage", (x) => (x.request.usage = null)],
    ["provider error", (x) => (x.request.response.status = 503)],
    [
      "changed final tree",
      (x) => (x.after[x.candidate.file].digest = hash("later")),
    ],
    [
      "wrong declared saved digest",
      (x) => {
        x.events.at(-1).budget_recovery.saved_files[0].digest = hash("other");
        x.capture.stdout =
          x.events.map((e) => JSON.stringify(e)).join("\n") + "\n";
      },
    ],
    ["different native entry", (x) => (x.delivery.entry = "vscode")],
    ["frozen source unchecked", (x) => delete x.row.frozenSourceAssessment],
    ["setup not verified", (x) => (x.row.setup.pass = false)],
    ["missing baseline", (x) => (x.receipt.tests = [])],
    ["candidate not run", (x) => (x.receipt.executions = [])],
    [
      "another failing suite",
      (x) =>
        (x.execution.stdout = JSON.stringify({
          testResults: [{ name: "/workspace/other.test.js", status: "failed" }],
        })),
    ],
    [
      "candidate passed",
      (x) => {
        x.row.check.pass = true;
        x.row.candidateAcceptancePassed = true;
        x.receipt.pass = true;
      },
    ],
    [
      "cleanup failure",
      (x) => {
        x.receipt.cleanupFailure = x.row.check.cleanupFailure =
          "worker cleanup";
      },
    ],
  ]) {
    const fixture = arrange(change);
    assert.equal(fixture.attest(), undefined, name);
    assert.throws(() => testedDraft(fixture.options), undefined, name);
  }
  fs.appendFileSync(path.join(options.deliveryDir, candidate.path), "changed");
  assert.throws(() => testedDraft(options), /digest mismatch/);
  const finished = arrange((x) => {
    x.delivery.verifiedRepair = x.acceptance.verifiedRepair = true;
    x.delivery.repairRound = x.acceptance.repairRound = 2;
  });
  assert.throws(
    () => testedDraft({ ...finished.options, repairRound: 2 }),
    /second correction requires/,
  );
  assert.throws(
    () => testedDraft({ ...finished.options, repairRound: 4 }),
    /invalid correction round/,
  );
});
for (const stage of ["candidate", "mutation", "document"])
  test(`same-entry repair verifies ${stage} receipts and draft bytes`, (t) => {
    const { root, options, row, candidate, cell } = fixture(t, stage);
    assert.deepEqual(repairMatrix([cell], root, "first", options.source), {
      include: [cell],
    });
    assert.deepEqual(
      repairMatrix([cell], options.acceptanceDir, "first", options.source),
      { include: [cell] },
    );
    assert.throws(
      () => repairMatrix([], options.acceptanceDir, "first", options.source),
      /outside the repair matrix/,
    );
    const { evidence } = testedDraft(options);
    assert.deepEqual(
      evidence.messages,
      stage === "candidate"
        ? ["fixture mismatch"]
        : stage === "document"
          ? ["Provide the fingerprint command."]
          : [],
    );
    assert.doesNotMatch(JSON.stringify(evidence), /private-control/);
    assert.throws(() => testedDraft({ ...options, group: "win32-cli" }));
    fs.appendFileSync(path.join(options.deliveryDir, candidate.path), " ");
    assert.throws(() => testedDraft(options), /digest mismatch/);
    for (const changed of [
      { passed: true },
      { generationPassed: false },
      { setup: { pass: false } },
      { check: { pass: false, failure: { stage: "baseline" } } },
    ])
      assert.equal(repairableCandidate({ ...row, ...changed }), false);
  });
test("a macOS substitute correction keeps both its planned and execution host", (t) => {
  const { options } = fixture(t, "candidate");
  const deliveryPath = path.join(options.deliveryDir, "summary.json");
  const acceptancePath = path.join(options.acceptanceDir, "summary.json");
  const delivery = JSON.parse(fs.readFileSync(deliveryPath, "utf8"));
  const acceptance = JSON.parse(fs.readFileSync(acceptancePath, "utf8"));
  delivery.group = acceptance.group = "win32-jetbrains";
  delivery.plannedPlatform = acceptance.plannedPlatform = "darwin";
  const bytes = JSON.stringify(delivery);
  acceptance.sourceSummaryDigest = hash(bytes);
  fs.writeFileSync(deliveryPath, bytes);
  fs.writeFileSync(acceptancePath, JSON.stringify(acceptance));
  const substitute = {
    ...options,
    group: delivery.group,
    plannedPlatform: "darwin",
  };
  assert.ok(testedDraft(substitute).evidence.checkReceiptDigest);
  assert.throws(() => testedDraft({ ...substitute, group: "linux-jetbrains" }));
  assert.throws(() =>
    testedDraft({ ...substitute, plannedPlatform: undefined }),
  );
});

test("an explicit cross-host correction reuses the independently checked native macOS draft", (t) => {
  const { options } = fixture(t, "candidate");
  const deliveryPath = path.join(options.deliveryDir, "summary.json");
  const acceptancePath = path.join(options.acceptanceDir, "summary.json");
  const delivery = JSON.parse(fs.readFileSync(deliveryPath, "utf8"));
  const acceptance = JSON.parse(fs.readFileSync(acceptancePath, "utf8"));
  delivery.group = acceptance.group = "darwin-jetbrains";
  const bytes = JSON.stringify(delivery);
  acceptance.sourceSummaryDigest = hash(bytes);
  fs.writeFileSync(deliveryPath, bytes);
  fs.writeFileSync(acceptancePath, JSON.stringify(acceptance));
  const substitute = {
    ...options,
    group: "win32-jetbrains",
    plannedPlatform: "darwin",
    repairFromMacos: true,
  };
  const draft = testedDraft(substitute);
  assert.equal(draft.evidence.sourceGroup, "darwin-jetbrains");
  assert.equal(
    draft.evidence.sourceSummaryDigest,
    acceptance.sourceSummaryDigest,
  );
  assert.throws(() => testedDraft({ ...substitute, repairFromMacos: false }));
  assert.throws(() => testedDraft({ ...substitute, group: "linux-vscode" }));
  assert.throws(() =>
    testedDraft({ ...substitute, plannedPlatform: undefined }),
  );
});

test("a corrected result must be bound to its failed first-pass receipt", () => {
  const prior = {
      sampleId: "verify-09",
      passed: false,
      checkReceiptDigest: hash("original"),
    },
    row = {
      sampleId: prior.sampleId,
      passed: true,
      firstPassCheckReceiptDigest: prior.checkReceiptDigest,
    };
  const original = { passed: 28, total: 45, samples: [prior] },
    corrections = { complete: true, samples: [row] };
  assert.equal(
    verifiedRepairOutcome(original, corrections).passedAfterRepair,
    29,
  );
  assert.throws(() =>
    verifiedRepairOutcome(original, {
      ...corrections,
      samples: [{ ...row, firstPassCheckReceiptDigest: hash("other") }],
    }),
  );
});
for (const stage of ["candidate", "document"])
  test(`later ${stage} corrections require the immediately preceding independent rejection`, (t) => {
    const { options, row, cell } = fixture(t, stage);
    assert.throws(() => testedDraft({ ...options, repairRound: 2 }));
    const firstPass = testedDraft(options).evidence;
    const read = (dir) =>
      JSON.parse(fs.readFileSync(path.join(dir, "summary.json")));
    const write = (dir, name, value) =>
      fs.writeFileSync(path.join(dir, name), JSON.stringify(value));
    const delivery = read(options.deliveryDir),
      acceptance = read(options.acceptanceDir);
    delivery.verifiedRepair = acceptance.verifiedRepair = true;
    firstPass.checkReceiptDigest = hash("earlier rejection");
    delivery.samples[0].verifiedRepair = firstPass;
    row.verifiedRepair = firstPass;
    acceptance.samples = [row];
    write(options.acceptanceDir, `${row.sampleId}/result.json`, row);
    function bind() {
      write(options.deliveryDir, "summary.json", delivery);
      acceptance.sourceSummaryDigest = hash(JSON.stringify(delivery));
      write(options.acceptanceDir, "summary.json", acceptance);
    }
    bind();
    assert.throws(() => testedDraft(options), /first-pass/);
    const { evidence } = testedDraft({ ...options, repairRound: 2 });
    assert.equal(
      evidence.firstPassCheckReceiptDigest,
      firstPass.checkReceiptDigest,
    );
    assert.equal(evidence.checkReceiptDigest, row.check.receiptDigest);
    assert.throws(() => testedDraft({ ...options, repairRound: 3 }));
    const second = {
      ...evidence,
      checkReceiptDigest: hash("second seed rejection"),
    };
    delivery.repairRound = acceptance.repairRound = 2;
    row.verifiedRepair = delivery.samples[0].verifiedRepair = second;
    write(options.acceptanceDir, `${row.sampleId}/result.json`, row);
    bind();
    assert.throws(
      () => testedDraft({ ...options, repairRound: 2 }),
      /requires a first correction/,
    );
    assert.deepEqual(
      repairMatrix([cell], options.acceptanceDir, "repair2", options.source, 3)
        .include,
      [cell],
    );
    const third = testedDraft({ ...options, repairRound: 3 }).evidence;
    assert.equal(third.repairRound, 3);
    assert.equal(
      third.firstPassCheckReceiptDigest,
      firstPass.checkReceiptDigest,
    );
    assert.equal(third.checkReceiptDigest, row.check.receiptDigest);
    assert.equal(
      canContinueRejectedDraft(options.acceptanceDir, acceptance, 4),
      false,
    );
    delete second.firstPassCheckReceiptDigest;
    write(options.acceptanceDir, `${row.sampleId}/result.json`, row);
    bind();
    assert.throws(
      () => testedDraft({ ...options, repairRound: 3 }),
      /requires a second correction/,
    );
  });
test("two-round results preserve first pass, bind consecutive checks and reject corrections after a pass", () => {
  const sampleId = "verify-04",
    initial = hash("first"),
    previous = hash("next");
  const original = {
    total: 8,
    passed: 7,
    samples: [{ sampleId, passed: false, checkReceiptDigest: initial }],
  };
  const first = {
    complete: true,
    samples: [
      {
        sampleId,
        passed: false,
        firstPassCheckReceiptDigest: initial,
        checkReceiptDigest: previous,
      },
    ],
  };
  const second = {
    complete: true,
    samples: [
      {
        sampleId,
        passed: true,
        firstPassCheckReceiptDigest: initial,
        precedingCheckReceiptDigest: previous,
      },
    ],
  };
  const outcome = verifiedRepairOutcome(original, first, second);
  assert.deepEqual(
    [
      outcome.firstPassPassed,
      outcome.passedAfterFirstCorrection,
      outcome.passedAfterRepair,
    ],
    [7, 7, 8],
  );
  second.samples[0].precedingCheckReceiptDigest = initial;
  assert.throws(
    () => verifiedRepairOutcome(original, first, second),
    /another draft/,
  );
  first.samples[0].passed = true;
  assert.throws(
    () => verifiedRepairOutcome(original, first, second),
    /unexpected second correction/,
  );
});
test("fresh native and first-run guidance checks digest binding and caller cancellation without changing the v11 profile", () => {
  const manifest = (name) =>
    JSON.parse(
      fs.readFileSync(
        new URL(
          `../../../docs/research/cli/verify01-package-sets/${name}.json`,
          import.meta.url,
        ),
      ),
    );
  const before = manifest("2026-12-11-lk-public184"),
    after = manifest("2026-12-12-lk-public184-verified-repair");
  assert.deepEqual(
    lkFollowupBudgets(after, "lk"),
    lkFollowupBudgets(before, "lk"),
  );
  for (const kind of ["task", "first-run"]) {
    assert.match(
      lkFollowupGuidance(after, "lk", "verify-09", kind),
      /public operation that consumes sourceRef.digest/,
    );
    assert.doesNotMatch(
      lkFollowupGuidance(before, "lk", "verify-09", kind),
      /public operation that consumes sourceRef.digest/,
    );
    assert.match(
      lkFollowupGuidance(after, "lk", "verify-19", kind),
      /what the blocked tool actually receives/,
    );
  }
});
