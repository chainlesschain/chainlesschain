import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  LK_BEHAVIOR_PREFLIGHT_POLICY,
  LK_CANDIDATE_CONTRACT_POLICY,
  LK_FIXTURE_VERDICT_POLICY,
  LK_RECOVERABLE_RUN_BUDGETS,
  LK_SOL61_RUN_BUDGETS,
  lkFollowupBudgets,
  lkFollowupGuidance,
  usesLkBehaviorPreflight,
} from "../scripts/verify01-lk-followup.mjs";

function manifest(name) {
  return JSON.parse(
    readFileSync(
      new URL(
        `../../../docs/research/cli/verify01-package-sets/${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}

for (const [suffix, historicalBudgets] of [
  ["", LK_RECOVERABLE_RUN_BUDGETS],
  ["-sol61", LK_SOL61_RUN_BUDGETS],
]) {
  test(`only opted-in candidate contract runs add incomplete stream replay (${suffix || "sol62"})`, () => {
    const previous = manifest(`2026-12-10-lk-candidate184${suffix}`);
    assert.equal(
      previous.lkFollowup.promptPolicy,
      LK_BEHAVIOR_PREFLIGHT_POLICY,
    );
    assert.deepEqual(lkFollowupBudgets(previous, "lk"), historicalBudgets);
    const current = structuredClone(previous);
    current.lkFollowup.promptPolicy = LK_CANDIDATE_CONTRACT_POLICY;
    assert.deepEqual(lkFollowupBudgets(current, "lk"), {
      ...historicalBudgets,
      incompleteStreamReplay: true,
    });
    for (const kind of ["task", "first-run"]) {
      const previousGuidance = lkFollowupGuidance(
        previous,
        "lk",
        "verify-02",
        kind,
      );
      const currentGuidance = lkFollowupGuidance(
        current,
        "lk",
        "verify-02",
        kind,
      );
      assert.doesNotMatch(previousGuidance, /public profile omits it/);
      assert.match(currentGuidance, /public profile omits it/);
      assert.match(currentGuidance, /provider's default/);
      assert.match(currentGuidance, /conflicting expected values/);
    }
    const previousPermissionGuidance = lkFollowupGuidance(
      previous,
      "lk",
      "verify-29",
    );
    const permissionGuidance = lkFollowupGuidance(current, "lk", "verify-29");
    assert.doesNotMatch(previousPermissionGuidance, /public exports/);
    assert.match(permissionGuidance, /public exports and its host call site/);
    assert.match(permissionGuidance, /conversation state and event fields/);
  });
}

test("v11 keeps the independent behavior check and rejects a historical nonrecoverable profile", () => {
  assert.equal(usesLkBehaviorPreflight(LK_BEHAVIOR_PREFLIGHT_POLICY), true);
  assert.equal(usesLkBehaviorPreflight(LK_CANDIDATE_CONTRACT_POLICY), true);
  assert.equal(usesLkBehaviorPreflight(LK_FIXTURE_VERDICT_POLICY), false);
  const historical = manifest("2026-12-10-lk-public183");
  historical.lkFollowup.promptPolicy = LK_CANDIDATE_CONTRACT_POLICY;
  assert.throws(
    () => lkFollowupBudgets(historical, "lk"),
    /unknown LK follow-up prompt policy/,
  );
});
