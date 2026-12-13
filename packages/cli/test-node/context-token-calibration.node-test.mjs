import { createContextWindowObservations } from "../src/lib/context-memory-kernel/context-window-observations.js";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  compareContextTokenEstimates,
  observedInputTokens,
  assessCalibrationMatrix,
} from "../scripts/context-token-calibration.mjs";
import { parseLiveProbeArgs } from "../scripts/context-token-volcengine-live-probe.mjs";

test("matrix retains missing cells and duplicate requests cannot fill the denominator", () => {
  const matrix = {
    schema: "chainlesschain.context-token-calibration-matrix/v1",
    minimumDistinctRequestsPerCategory: 3,
    targets: [
      { provider: "openai", model: "gpt-6.1-sol" },
      { provider: "anthropic", model: "claude-sonnet-5-5" },
    ],
  };
  const row = {
    category: "code",
    provider: "openai",
    model: "gpt-6.1-sol",
    requestSha256: "same-capture",
  };
  const report = assessCalibrationMatrix([row, row, row], matrix);
  assert.equal(report.status, "INSUFFICIENT_EVIDENCE");
  assert.equal(report.cells.length, 8);
  assert.equal(
    report.cells.find((c) => c.provider === "openai" && c.category === "code")
      .missing,
    2,
  );
  assert.equal(report.realProviderAcceptance, false);
  assert.equal(report.taskSuccessAssessed, false);
  assert.throws(
    () =>
      assessCalibrationMatrix([], {
        ...matrix,
        targets: [matrix.targets[0], matrix.targets[0]],
      }),
    /duplicate/,
  );
});

test("complete capture coverage still does not claim real task or invoice acceptance", () => {
  const targets = [
    { provider: "openai", model: "gpt-6.1-sol" },
    { provider: "anthropic", model: "claude-sonnet-5-5" },
  ];
  const rows = targets.flatMap((target) =>
    ["chinese", "code", "emoji", "tool-schema"].map((category) => ({
      ...target,
      category,
      requestSha256: category,
    })),
  );
  const report = assessCalibrationMatrix(rows, {
    schema: "chainlesschain.context-token-calibration-matrix/v1",
    minimumDistinctRequestsPerCategory: 1,
    targets,
  });
  assert.equal(report.status, "CAPTURE_COVERAGE_COMPLETE");
  assert.equal(report.realProviderAcceptance, false);
  assert.equal(report.factualFidelityAssessed, false);
  assert.equal(report.estimatorChanged, false);
});

test("input usage includes Anthropic cache creation and read tokens", () => {
  assert.equal(
    observedInputTokens({
      input_tokens: 8,
      cache_creation_input_tokens: 12,
      cache_read_input_tokens: 20,
    }),
    40,
  );
  assert.equal(observedInputTokens({ prompt_tokens: 21 }), 21);
  assert.throws(
    () => observedInputTokens({ input_tokens: 8, prompt_tokens: 8 }),
    /exactly one/,
  );
  assert.throws(() => observedInputTokens({ input_tokens: -1 }), /nonnegative/);
});

test("report groups actual usage comparisons without exposing prompt text", () => {
  const rows = [
    {
      category: "chinese",
      provider: "openai",
      model: "gpt-6-sol",
      messages: [{ role: "user", content: "秘密提示：你好世界" }],
      toolDefinitions: [],
      usage: { input_tokens: 40 },
    },
    {
      category: "tool-schema",
      provider: "openai",
      model: "gpt-6-sol",
      messages: [{ role: "user", content: "Run tool" }],
      toolDefinitions: [
        {
          type: "function",
          function: { name: "search", parameters: { type: "object" } },
        },
      ],
      usage: { input_tokens: 60 },
    },
  ];
  const report = compareContextTokenEstimates(rows);
  assert.equal(report.total.samples, 2);
  assert.equal(report.groups.length, 2);
  assert.ok(report.requests[0].estimatedTokens > 0);
  assert.ok(
    report.requests[1].estimatedTokens > report.requests[0].estimatedTokens,
  );
  assert.match(report.requests[0].requestSha256, /^[a-f0-9]{64}$/u);
  assert.ok(!JSON.stringify(report).includes("秘密提示"));
  assert.ok(!JSON.stringify(report).includes("search"));
});

test("malformed captures cannot silently become calibration evidence", () => {
  const row = {
    category: "code",
    provider: "openai",
    model: "gpt-6-sol",
    messages: [],
    toolDefinitions: [],
    usage: { input_tokens: 10 },
  };
  assert.throws(() => compareContextTokenEstimates([]), /at least one/);
  assert.throws(
    () => compareContextTokenEstimates([{ ...row, category: "other" }]),
    /unknown category/,
  );
  assert.throws(
    () => compareContextTokenEstimates([{ ...row, usage: {} }]),
    /exactly one/,
  );
});

test("the command reports usage without echoing prompts or malformed input", () => {
  const directory = mkdtempSync(join(tmpdir(), "cc-token-calibration-"));
  const input = join(directory, "requests.jsonl");
  const command = fileURLToPath(
    new URL("../scripts/context-token-calibration.mjs", import.meta.url),
  );
  try {
    writeFileSync(
      input,
      `${JSON.stringify({
        category: "emoji",
        provider: "openai",
        model: "gpt-6-sol",
        messages: [{ role: "user", content: "PRIVATE_PROMPT_SENTINEL 😀" }],
        toolDefinitions: [],
        usage: { input_tokens: 30 },
      })}\n`,
    );
    const valid = spawnSync(process.execPath, [command, "--input", input], {
      encoding: "utf8",
    });
    assert.equal(valid.status, 0);
    assert.equal(JSON.parse(valid.stdout).total.observedTokens, 30);
    assert.ok(!valid.stdout.includes("PRIVATE_PROMPT_SENTINEL"));

    writeFileSync(input, '{"content":"PRIVATE_PROMPT_SENTINEL",}\n');
    const result = spawnSync(process.execPath, [command, "--input", input], {
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /invalid input or request shape/u);
    assert.ok(!result.stderr.includes("PRIVATE_PROMPT_SENTINEL"));
    assert.equal(result.stdout, "");
  } finally {
    unlinkSync(input);
    rmdirSync(directory);
  }
});

test("live calibration requires an explicit paid-call flag", () => {
  const command = fileURLToPath(
    new URL(
      "../scripts/context-token-volcengine-live-probe.mjs",
      import.meta.url,
    ),
  );
  const result = spawnSync(process.execPath, [command], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /live probe failed/u);
});

test("live calibration caps paid sampling at five variants per category", () => {
  assert.equal(parseLiveProbeArgs(["--confirm-live"]), 1);
  assert.equal(parseLiveProbeArgs(["--confirm-live", "--repeats", "5"]), 5);
  for (const args of [
    ["--repeats", "5"],
    ["--confirm-live", "--repeats", "0"],
    ["--confirm-live", "--repeats", "6"],
    ["--confirm-live", "--repeats", "5", "extra"],
  ]) {
    assert.throws(() => parseLiveProbeArgs(args));
  }
});

const customTarget = {
  provider: "custom",
  model: "fixture",
  baseUrl: "https://fixture.invalid/v1",
  contextMemoryModelWindowTokens: 32768,
};

function settleInputSample(tracker, estimated, input) {
  const turn = tracker.begin();
  const result = {
    finishReason: "tool_calls",
    providerTerminationComplete: true,
    usage: {
      input_tokens: input - 10,
      cache_read_input_tokens: 10,
      output_tokens: 1,
    },
  };
  turn.complete(result, estimated);
  turn.settle(result);
  turn.settle(result);
}

test("uses two settled rounds to reserve input for the reported context overflows", () => {
  for (const [samples, nextEstimate, expectedMargin] of [
    [
      [
        [4514, 9850],
        [14995, 23016],
        [19881, 28980],
        [17427, 24726],
        [23785, 26665],
        [24176, 27603],
      ],
      23897,
      7299,
    ],
    [
      [
        [6729, 12023],
        [16540, 23802],
        [22353, 20874],
        [24355, 22871],
      ],
      25371,
      5294,
    ],
    [
      [
        [6670, 5885],
        [16348, 23872],
        [23472, 21826],
        [23295, 21679],
      ],
      24705,
      1646,
    ],
    [
      [
        [4597, 3954],
        [11067, 9734],
        [11551, 18234],
        [21880, 21074],
        [23651, 22798],
      ],
      25080,
      1333,
    ],
  ]) {
    const tracker = createContextWindowObservations(customTarget);
    for (const [i, [estimate, input]] of samples.entries()) {
      settleInputSample(tracker, estimate, input);
      if (i === 0) assert.equal(tracker.marginFor(customTarget), 0);
    }
    assert.equal(tracker.marginFor(customTarget), expectedMargin);
    const revisedBudget = 27034 - expectedMargin;
    assert.ok(revisedBudget - Math.floor(revisedBudget * 0.05) < nextEstimate);
    assert.equal(tracker.marginFor({ ...customTarget, model: "other" }), 0);
    assert.equal(
      tracker.marginFor({
        ...customTarget,
        baseUrl: "https://other.invalid/v1",
      }),
      0,
    );
    assert.equal(
      tracker.marginFor({
        ...customTarget,
        contextMemoryModelWindowTokens: 8192,
      }),
      0,
    );
  }
});

test("ignores incomplete, unmatched, or redirected observations and bounds repeated overestimates", () => {
  assert.equal(
    createContextWindowObservations({
      ...customTarget,
      contextMemoryModelWindowTokens: null,
    }),
    null,
  );
  const tracker = createContextWindowObservations(customTarget);
  const turn = tracker.begin();
  assert.equal(
    turn.estimate(
      { ...customTarget, baseUrl: "https://other.invalid/v1" },
      [],
      [],
    ),
    null,
  );
  for (const altered of [
    { usage: { input_tokens: 20000 } },
    { finishReason: "content_filter" },
    { providerTerminationComplete: false },
  ]) {
    const result = {
      finishReason: "stop",
      providerTerminationComplete: true,
      usage: { input_tokens: 20000, output_tokens: 1 },
      ...altered,
    };
    turn.complete(result, 1);
    turn.settle(result);
  }
  const result = {
    finishReason: "stop",
    providerTerminationComplete: true,
    usage: { input_tokens: 20000, output_tokens: 1 },
  };
  turn.complete(result, 1);
  turn.settle({ ...result });
  settleInputSample(tracker, 1, 30000);
  assert.equal(tracker.marginFor(customTarget), 0);
  settleInputSample(tracker, 1, 30000);
  assert.equal(tracker.marginFor(customTarget), 8192);
  for (let i = 0; i < 4; i++) settleInputSample(tracker, 8000, 7500);
  assert.equal(tracker.marginFor(customTarget), 0);
});
