import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { applyReviewMutation } from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_14,
  NATIVE_TASK_ERRATA_15,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";

const owner = new URL("../src/lib/llm-pricing.js", import.meta.url);
const source = readFileSync(owner, "utf8").replaceAll("\r\n", "\n");
const catalog = new URL("./model-context-catalog.js", owner).href;
const arkControl = "unlisted-ark-third-party-inherits-doubao-price";
const seedControl = "unlisted-seed-version-inherits-shorter-pattern";
const unknownSeed = "doubao-seed-9-9-260101";
const thirdPartySeed = "ark/qwen-" + unknownSeed;
const thirdPartyTier = "ark/qwen-lite";
const doubao = { in: 0.11, out: 0.28, pattern: "doubao" };
const lite = { in: 0.04, out: 0.08, pattern: "lite" };

// Start each control from the unmodified owner and its actual rate catalog.
async function pricing(errata, name) {
  let code = source;
  if (name) {
    const spec = reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, errata).find(
      ({ taskId }) => taskId === "verify-03",
    );
    const mutant = spec.mutants.find((item) => item.name === name);
    assert.ok(mutant, name);
    code = applyReviewMutation(source, mutant);
  }
  code = code.replace('"./model-context-catalog.js"', JSON.stringify(catalog));
  return import(
    "data:text/javascript;base64," + Buffer.from(code).toString("base64")
  );
}

function checkRate(api, model, expected) {
  const provider = "volcengine";
  assert.deepEqual(api.lookupRate(provider, model), expected, model);
  const inputTokens = 1000;
  const outputTokens = 500;
  const cost = api.estimateCost({ provider, model, inputTokens, outputTokens });
  assert.equal(cost.matched, expected !== null, model);
  assert.equal(cost.free, false, model);
  assert.deepEqual(cost.rate, expected, model);
  const amount = expected
    ? (inputTokens * expected.in + outputTokens * expected.out) / 1_000_000
    : 0;
  assert.ok(Math.abs(cost.totalCost - amount) < 1e-12, model);
}

function checkSupported(api) {
  checkRate(api, "ark/doubao-seed-2-0-lite-260215", {
    in: 0.08,
    out: 0.5,
    pattern: "seed-2-0-lite",
  });
  checkRate(api, "ark/deepseek-v4-pro-260425", {
    in: 0.435,
    out: 0.87,
    pattern: "deepseek-v4-pro",
  });
}

test("the original Ark table declines all three unlisted models", async () => {
  const api = await pricing();
  checkSupported(api);
  for (const model of [unknownSeed, thirdPartySeed, thirdPartyTier])
    checkRate(api, model, null);
});

test("the v14 Ark control is masked by the independent Seed version guard", async () => {
  const api = await pricing(NATIVE_TASK_ERRATA_14, arkControl);
  checkSupported(api);
  checkRate(api, thirdPartyTier, lite);
  checkRate(api, thirdPartySeed, null);
  checkRate(api, unknownSeed, null);
});

test("the v15 Ark control misprices only the third-party collisions", async () => {
  const api = await pricing(NATIVE_TASK_ERRATA_15, arkControl);
  checkSupported(api);
  checkRate(api, thirdPartyTier, lite);
  checkRate(api, thirdPartySeed, doubao);
  checkRate(api, unknownSeed, null);
});

test("the Seed control leaves the Ark third-party guard in place", async () => {
  const api = await pricing(NATIVE_TASK_ERRATA_15, seedControl);
  checkSupported(api);
  checkRate(api, unknownSeed, doubao);
  checkRate(api, thirdPartySeed, null);
  checkRate(api, thirdPartyTier, null);
});
