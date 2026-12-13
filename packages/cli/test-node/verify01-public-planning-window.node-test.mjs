import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { nativePublicPlanningContext } from "../scripts/verify01-native-task-campaign.mjs";
import {
  LK_CONTEXT_65536_ID,
  LK_PROVIDER_CONTEXT_ID,
  LK_WIDER_CONTEXT_ID,
} from "../scripts/verify01-lk-followup.mjs";

test("old public manifests keep their original launcher options", () => {
  assert.deepEqual(nativePublicPlanningContext(null), {});
  assert.deepEqual(
    nativePublicPlanningContext({ versions: { cli: "0.166.136" } }),
    {},
  );
});

test("an explicitly bound released CLI retains the 32768-token planning window", () => {
  const manifest = {
    versions: { cli: "0.166.138" },
    publicGeneratorProof: { path: "proof.json", digest: "bound elsewhere" },
    diagnosticExecution: { contextWindowTokens: 32768 },
  };
  assert.deepEqual(nativePublicPlanningContext(manifest), {
    contextWindowTokens: 32768,
  });
  for (const tokens of [16384, 40960, 65536, "32768", null]) {
    assert.throws(() =>
      nativePublicPlanningContext({
        ...manifest,
        diagnosticExecution: { contextWindowTokens: tokens },
      }),
    );
  }
  assert.throws(() =>
    nativePublicPlanningContext({
      ...manifest,
      publicGeneratorProof: undefined,
    }),
  );
  assert.throws(() =>
    nativePublicPlanningContext({
      ...manifest,
      versions: { cli: "0.166.136" },
    }),
  );
  assert.throws(() =>
    nativePublicPlanningContext({
      ...manifest,
      diagnosticExecution: { contextWindowTokens: 32768, modelTurns: 100 },
    }),
  );
});

test("each explicit LK profile selects only its own wider public planning window", () => {
  for (const [id, contextWindowTokens] of [
    [LK_WIDER_CONTEXT_ID, 40960],
    [LK_CONTEXT_65536_ID, 65536],
  ]) {
    const manifest = {
      versions: { cli: "0.166.179" },
      publicGeneratorProof: { path: "proof.json", digest: "bound elsewhere" },
      lkFollowup: { id },
      diagnosticExecution: { contextWindowTokens },
    };
    assert.deepEqual(nativePublicPlanningContext(manifest), {
      contextWindowTokens,
    });
    assert.throws(() =>
      nativePublicPlanningContext({
        ...manifest,
        diagnosticExecution: { contextWindowTokens: 32768 },
      }),
    );
  }
});

test("the provider context profile requires explicit source and public package evidence", () => {
  const manifest = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../../docs/research/cli/verify01-package-sets/2026-12-07-lk-public179.json",
        import.meta.url,
      ),
    ),
  );
  manifest.lkFollowup.id = manifest.cohort.id = LK_PROVIDER_CONTEXT_ID;
  manifest.diagnosticExecution = { contextPolicy: "provider" };
  assert.deepEqual(nativePublicPlanningContext(manifest), {});
  assert.throws(
    () =>
      nativePublicPlanningContext({
        ...manifest,
        publicGeneratorProof: undefined,
      }),
    /public proof/,
  );
  for (const diagnosticExecution of [
    undefined,
    {},
    { contextWindowTokens: 65536 },
    { contextPolicy: "provider", contextWindowTokens: 65536 },
  ]) {
    assert.throws(() =>
      nativePublicPlanningContext({ ...manifest, diagnosticExecution }),
    );
  }
});

test("the public CLI 0.166.183 campaign uses provider context with 60 turns", () => {
  const manifest = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../../docs/research/cli/verify01-package-sets/2026-12-10-lk-public183.json",
        import.meta.url,
      ),
    ),
  );
  assert.equal(manifest.lkFollowup.budgets.modelTurns, 60);
  assert.deepEqual(nativePublicPlanningContext(manifest), {});
  assert.throws(() =>
    nativePublicPlanningContext({
      ...manifest,
      diagnosticExecution: { contextWindowTokens: 65536 },
    }),
  );
});
