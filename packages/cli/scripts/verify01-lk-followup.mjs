/** Explicit follow-up execution identity. Frozen task/score identities stay intact. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { outcomeDigest } from "../src/lib/eval/outcomes.js";
import {
  NATIVE_TASK_ERRATA_1,
  NATIVE_TASK_ERRATA_2,
  NATIVE_TASK_ERRATA_3,
  NATIVE_TASK_ERRATA_4,
  NATIVE_TASK_ERRATA_5,
  NATIVE_TASK_ERRATA_6,
  NATIVE_TASK_ERRATA_7,
  NATIVE_TASK_ERRATA_8,
  NATIVE_TASK_ERRATA_9,
  NATIVE_TASK_ERRATA_10,
  NATIVE_TASK_ERRATA_11,
  NATIVE_TASK_ERRATA_12,
  NATIVE_TASK_ERRATA_13,
  NATIVE_TASK_ERRATA_14,
  NATIVE_TASK_ERRATA_15,
  NATIVE_TASK_ERRATA_16,
  NATIVE_TASK_ERRATA_17,
  NATIVE_TASK_ERRATA_18,
  NATIVE_TASK_ERRATA_19,
  NATIVE_TASK_ERRATA_20,
  NATIVE_TASK_ERRATA_21,
  NATIVE_TASK_ERRATA_22,
  NATIVE_TASK_ERRATA_23,
  NATIVE_TASK_ERRATA_24,
  NATIVE_TASK_ERRATA_25,
  NATIVE_TASK_ERRATA_26,
  isUnattendedTaskErrata,
} from "./verify01-project-revision.mjs";
import {
  NATIVE_TASK_EDITION_2,
  reviewSpecsForTaskEdition,
} from "./verify01-review-specs.mjs";

export const LK_FOLLOWUP_ID = "lk-sol62-36plus9-recovery-20261130";
const ORIGINAL_PROMPT_POLICY = "source-verified-behavioral-controls-v1";
export const LK_CANDIDATE_PREFLIGHT_POLICY =
  "source-verified-behavioral-controls-v2";
export const LK_FIXTURE_READBACK_POLICY =
  "source-verified-behavioral-controls-v3";
export const LK_PUBLIC_ASSERTION_POLICY =
  "source-verified-behavioral-controls-v4";
export const LK_SOURCE_FIXTURE_POLICY =
  "source-verified-behavioral-controls-v5";
export const LK_DELIVERY_FIXTURE_POLICY =
  "source-verified-behavioral-controls-v6";
export const LK_BEHAVIOR_REPLAY_POLICY =
  "source-verified-behavioral-controls-v7";
export const LK_BEHAVIOR_CONTRAST_POLICY =
  "source-verified-behavioral-controls-v8";
export const LK_FIXTURE_VERDICT_POLICY =
  "source-verified-behavioral-controls-v9";
export const LK_BEHAVIOR_PREFLIGHT_POLICY =
  "source-verified-behavioral-controls-v10";
export const LK_CANDIDATE_CONTRACT_POLICY =
  "source-verified-candidate-contracts-v11";

export const LK_VERIFIED_REPAIR_POLICY = "source-verified-candidate-repair-v12";
export const LK_PUBLIC_FAILURE_FEEDBACK_POLICY = "public-failure-callsites-v2";
export const LK_PUBLIC_CASE_FEEDBACK_POLICY = "public-failure-callsites-v4";
export const LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY =
  "public-failure-callsites-v5";
export const LK_MUTATION_GUIDANCE =
  "Your tests passed on the unchanged source but missed a changed behavior. Trace each distinct public branch exercised by the draft. Pair a valid input for that branch with a nearby input that changes the observable result. Derive the expected result independently and identify any branch still untested.";
export const LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY =
  "public-failure-callsites-v3";

export function usesLkBehaviorPreflight(policy) {
  return (
    policy === LK_BEHAVIOR_PREFLIGHT_POLICY ||
    policy === LK_CANDIDATE_CONTRACT_POLICY ||
    policy === LK_VERIFIED_REPAIR_POLICY
  );
}
export const LK_FOLLOWUP_BUDGETS = Object.freeze({
  modelTurns: 40,
  physicalRequests: 48,
  outputTokens: 8192,
  ordinaryDeadlineMs: 2400000,
  firstRunDeadlineMs: 3600000,
});

export const LK_EXTENDED_OUTPUT_ID = "lk-sol62-36plus9-output10240-v1";
export const LK_ALIGNED_OUTPUT_ID = "lk-sol62-36plus9-output10240-aligned-v1";
export const LK_WIDER_CONTEXT_ID =
  "lk-sol62-36plus9-context40960-output10240-aligned-v1";
export const LK_CONTEXT_65536_ID =
  "lk-sol62-36plus9-context65536-output10240-aligned-v1";
export const LK_PROVIDER_CONTEXT_ID =
  "lk-sol62-36plus9-provider-context-output10240-v1";
export const LK_LONG_RUN_ID =
  "lk-sol62-36plus9-provider-context-output10240-turn60-v1";
export const LK_RECOVERABLE_RUN_ID =
  "lk-sol62-36plus9-provider-context-output10240-turn60-retry-v1";
export const LK_UNATTENDED_RUN_ID =
  "lk-sol62-36plus9-provider-context-unattended-v1";
export const LK_LINUX_JETBRAINS_RETRY_ID =
  "lk-sol62-verify06-linux-jetbrains-first-run-retry-v1";
export const LK_LINUX_JETBRAINS_RETRY_SAMPLE = "first-run-linux-jetbrains";
export const LK_SOL61_RUN_ID =
  "lk-sol61-36plus9-provider-context-output10240-turn60-retry-v1";
export const LK_SOL61_MODEL = "gpt-6.1-sol";
export const LK_EXTENDED_OUTPUT_BUDGETS = Object.freeze({
  ...LK_FOLLOWUP_BUDGETS,
  outputTokens: 10240,
});
export const LK_WIDER_CONTEXT_BUDGETS = Object.freeze({
  ...LK_EXTENDED_OUTPUT_BUDGETS,
  contextWindowTokens: 40960,
});
export const LK_CONTEXT_65536_BUDGETS = Object.freeze({
  ...LK_EXTENDED_OUTPUT_BUDGETS,
  contextWindowTokens: 65536,
});
export const LK_PROVIDER_CONTEXT_BUDGETS = Object.freeze({
  ...LK_EXTENDED_OUTPUT_BUDGETS,
  contextPolicy: "provider",
});
const LK_LONG_RUN_MANIFEST_BUDGETS = Object.freeze({
  ...LK_EXTENDED_OUTPUT_BUDGETS,
  modelTurns: 60,
  physicalRequests: 72,
  ordinaryDeadlineMs: 3600000,
  firstRunDeadlineMs: 5400000,
});
export const LK_LONG_RUN_BUDGETS = Object.freeze({
  ...LK_LONG_RUN_MANIFEST_BUDGETS,
  contextPolicy: "provider",
});
const LK_RECOVERABLE_RUN_MANIFEST_BUDGETS = Object.freeze({
  ...LK_LONG_RUN_MANIFEST_BUDGETS,
  providerRetries: 1,
});
export const LK_RECOVERABLE_RUN_BUDGETS = Object.freeze({
  ...LK_RECOVERABLE_RUN_MANIFEST_BUDGETS,
  contextPolicy: "provider",
});
const LK_UNATTENDED_RUN_MANIFEST_BUDGETS = Object.freeze({
  ...LK_RECOVERABLE_RUN_MANIFEST_BUDGETS,
  modelTurns: 0,
});
export const LK_UNATTENDED_RUN_BUDGETS = Object.freeze({
  ...LK_UNATTENDED_RUN_MANIFEST_BUDGETS,
  contextPolicy: "provider",
});
const LK_LINUX_JETBRAINS_RETRY_MANIFEST_BUDGETS = Object.freeze({
  ...LK_UNATTENDED_RUN_MANIFEST_BUDGETS,
  physicalRequests: 96,
});
export const LK_LINUX_JETBRAINS_RETRY_BUDGETS = Object.freeze({
  ...LK_LINUX_JETBRAINS_RETRY_MANIFEST_BUDGETS,
  contextPolicy: "provider",
});
export const LK_SOL61_RUN_BUDGETS = Object.freeze({
  ...LK_RECOVERABLE_RUN_BUDGETS,
  model: LK_SOL61_MODEL,
});

export function usesLkProviderContext(profileId) {
  return [
    LK_PROVIDER_CONTEXT_ID,
    LK_LONG_RUN_ID,
    LK_RECOVERABLE_RUN_ID,
    LK_UNATTENDED_RUN_ID,
    LK_LINUX_JETBRAINS_RETRY_ID,
    LK_SOL61_RUN_ID,
  ].includes(profileId);
}

export function assertVerify01IdeTurns(modelTurns, lkProfileId) {
  assert.ok(
    modelTurns === 20 ||
      modelTurns === 40 ||
      ([LK_UNATTENDED_RUN_ID, LK_LINUX_JETBRAINS_RETRY_ID].includes(
        lkProfileId,
      ) &&
        modelTurns === 0) ||
      ([LK_LONG_RUN_ID, LK_RECOVERABLE_RUN_ID, LK_SOL61_RUN_ID].includes(
        lkProfileId,
      ) &&
        modelTurns === LK_LONG_RUN_BUDGETS.modelTurns),
    "60 turns or unlimited turns require the matching LK profile",
  );
}

const explicitContextBudgets = new Map([
  [LK_WIDER_CONTEXT_ID, LK_WIDER_CONTEXT_BUDGETS],
  [LK_CONTEXT_65536_ID, LK_CONTEXT_65536_BUDGETS],
]);

export function lkPlanningContextWindow(profileId) {
  if (profileId === LK_ALIGNED_OUTPUT_ID) return 32768;
  return explicitContextBudgets.get(profileId)?.contextWindowTokens;
}

/** Only the aligned cohort explicitly reserves the broker's window and output cap in the installed CLI. */
export function lkAgentPlanningFlags(profileId) {
  if (
    profileId === undefined ||
    [LK_FOLLOWUP_ID, LK_EXTENDED_OUTPUT_ID].includes(profileId)
  )
    return [];
  const outputFlags = [
    "--max-output-tokens",
    String(LK_EXTENDED_OUTPUT_BUDGETS.outputTokens),
  ];
  if (usesLkProviderContext(profileId)) return outputFlags;
  const contextWindowTokens = lkPlanningContextWindow(profileId);
  assert.ok(contextWindowTokens, "unknown LK agent planning profile");
  return ["--context-window", String(contextWindowTokens), ...outputFlags];
}

export function lkFollowupBudgets(manifest, provider) {
  const profile = manifest?.lkFollowup;
  if (profile === undefined) return null;
  assert.equal(provider, "lk", "LK follow-up is LK-only");
  const sol61 = profile.id === LK_SOL61_RUN_ID;
  const linuxJetBrainsRetry = profile.id === LK_LINUX_JETBRAINS_RETRY_ID;
  const unattended = profile.id === LK_UNATTENDED_RUN_ID || linuxJetBrainsRetry;
  if (linuxJetBrainsRetry)
    assert.equal(manifest.cohort?.taskErrata, NATIVE_TASK_ERRATA_11);
  if (unattended) {
    assert.ok(isUnattendedTaskErrata(manifest.cohort?.taskErrata));
    assert.equal(profile.promptPolicy, LK_VERIFIED_REPAIR_POLICY);
  }
  const recoverable =
    sol61 || unattended || profile.id === LK_RECOVERABLE_RUN_ID;
  const longRun = recoverable || profile.id === LK_LONG_RUN_ID;
  const providerContext = usesLkProviderContext(profile.id);
  const alignedWindow = lkPlanningContextWindow(profile.id);
  const extended =
    providerContext ||
    profile.id === LK_EXTENDED_OUTPUT_ID ||
    alignedWindow !== undefined;
  if (providerContext)
    assert.deepEqual(manifest.diagnosticExecution, {
      contextPolicy: "provider",
    });
  else if (extended)
    assert.equal(
      manifest.diagnosticExecution?.contextWindowTokens,
      alignedWindow ?? 32768,
    );
  else assert.equal(profile.id, LK_FOLLOWUP_ID);
  const unattendedBudgets = linuxJetBrainsRetry
    ? LK_LINUX_JETBRAINS_RETRY_MANIFEST_BUDGETS
    : LK_UNATTENDED_RUN_MANIFEST_BUDGETS;
  const budgets = unattended
    ? unattendedBudgets
    : recoverable
      ? LK_RECOVERABLE_RUN_MANIFEST_BUDGETS
      : longRun
        ? LK_LONG_RUN_MANIFEST_BUDGETS
        : extended
          ? LK_EXTENDED_OUTPUT_BUDGETS
          : LK_FOLLOWUP_BUDGETS;
  assert.equal(profile.baselineRunId, 46228995428);
  assert.equal(
    profile.baselineSource,
    "f23fe0c07e06866d93b1f9f89c92987c0f27040f",
  );
  assert.ok(
    [
      ORIGINAL_PROMPT_POLICY,
      LK_CANDIDATE_PREFLIGHT_POLICY,
      LK_FIXTURE_READBACK_POLICY,
      ...(extended ? [LK_PUBLIC_ASSERTION_POLICY] : []),
      ...(providerContext || profile.id === LK_CONTEXT_65536_ID
        ? [LK_SOURCE_FIXTURE_POLICY]
        : []),
      ...(providerContext
        ? [
            LK_DELIVERY_FIXTURE_POLICY,
            LK_BEHAVIOR_REPLAY_POLICY,
            LK_BEHAVIOR_CONTRAST_POLICY,
            ...(recoverable
              ? [
                  LK_FIXTURE_VERDICT_POLICY,
                  LK_BEHAVIOR_PREFLIGHT_POLICY,
                  LK_CANDIDATE_CONTRACT_POLICY,
                  LK_VERIFIED_REPAIR_POLICY,
                ]
              : []),
          ]
        : []),
    ].includes(profile.promptPolicy),
    "unknown LK follow-up prompt policy",
  );
  assert.deepEqual(profile.budgets, budgets);
  if (profile.maxCandidateCorrections !== undefined) {
    assert.equal(profile.promptPolicy, LK_VERIFIED_REPAIR_POLICY);
    assert.ok(
      [1, 2, 3].includes(profile.maxCandidateCorrections),
      "invalid candidate correction limit",
    );
  }
  assert.equal(manifest.cohort?.provider, "lk");
  if (profile.failureFeedbackPolicy !== undefined) {
    assert.equal(profile.promptPolicy, LK_VERIFIED_REPAIR_POLICY);
    assert.ok(
      [
        LK_PUBLIC_FAILURE_FEEDBACK_POLICY,
        LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY,
        LK_PUBLIC_CASE_FEEDBACK_POLICY,
        LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY,
      ].includes(profile.failureFeedbackPolicy),
      "unknown LK failure feedback policy",
    );
  }
  assert.equal(manifest.cohort?.id, profile.id);
  assert.equal(manifest.cohort?.model, sol61 ? LK_SOL61_MODEL : "gpt-6.2-sol");
  assert.equal(manifest.cohort?.historicalScoresUnchanged, true);
  for (const field of [
    "volcengineBudgetRetry",
    "volcengineFullRound",
    "volcengineGenerationRecovery",
  ])
    assert.equal(manifest[field], undefined, "conflicting execution profile");
  // Older manifests and their execution identities retain their original budgets.
  if (
    [LK_CANDIDATE_CONTRACT_POLICY, LK_VERIFIED_REPAIR_POLICY].includes(
      profile.promptPolicy,
    )
  )
    return Object.freeze({
      ...(unattended
        ? linuxJetBrainsRetry
          ? LK_LINUX_JETBRAINS_RETRY_BUDGETS
          : LK_UNATTENDED_RUN_BUDGETS
        : sol61
          ? LK_SOL61_RUN_BUDGETS
          : LK_RECOVERABLE_RUN_BUDGETS),
      incompleteStreamReplay: true,
    });
  if (sol61) return LK_SOL61_RUN_BUDGETS;
  if (recoverable) return LK_RECOVERABLE_RUN_BUDGETS;
  if (longRun) return LK_LONG_RUN_BUDGETS;
  return providerContext
    ? LK_PROVIDER_CONTEXT_BUDGETS
    : (explicitContextBudgets.get(profile.id) ?? budgets);
}

const controls = Object.freeze({
  "verify-03":
    "Exercise unknown model families against each independent provider-family guard present in the pricing implementation. A correct test for one provider does not cover another provider's fallback behavior.",
  "verify-04":
    "Build request-level pricing expectations from the frozen model's own pricing terms. Equal aggregate usage does not imply equal pricing buckets. Keep cache accounting and request-level long-context thresholds separate.",
  "verify-07":
    "Exercise both forward and backward pagination, including the first row after a cursor and the final body. Bound every cursor walk and fail on a repeated cursor or a page-count limit instead of looping indefinitely.",
  "verify-10":
    "Exercise an in-place authority state update as well as inventory additions/deletions. Compare the returned sequence with an independently constructed full snapshot; an unchanged file inventory must not hide a changed state.",
  "verify-11":
    "Use the same request ID in distinct sessions to test ownership. Check that the IDs used in record, settlement and readback assertions remain consistent; verify persisted snapshots independently.",
  "verify-13":
    "Use a valid small image as the positive control. Change only the opened handle's timestamps while preserving size, identity and valid content for the replacement control. Preserve fs.Stats type methods such as isFile when mocking fstatSync; object spread alone discards those methods. Confirm the injected I/O passes an unchanged-image positive control before introducing timestamp changes. Separately cover the pixel limit and resource closure.",
  "verify-19":
    "Cover caller/session abort and protocol turn interrupt as distinct cancellation paths. At a real pending-approval boundary, abort the caller-provided AbortSignal and independently assert that the blocked tool receives denial; an interrupted result or an approval_resolved event alone does not prove that return value. Separately interrupt an active turn, then replay its late acceptance while another request waits. A timeout alone does not exercise explicit cancellation.",
  "verify-27":
    "Derive draft field keys and admissible values from the actual request schema. A positive save/restore control must retain those fields before testing changed request, session or schema identity.",
  "verify-30":
    "Cover cumulative animation pixels separately from frame count, including formats with an additional fallback canvas. For each constraint test the accepted boundary and the first rejected value while other limits remain valid.",
  "verify-32":
    "Pass one decoded image result, rather than the whole batch, to a single-image drawing API. Cover cancellation and late completion separately from successful rendering.",
});

const sourceFixtureControls = Object.freeze({
  "verify-03":
    "Check the frozen provider catalog and price table together. Bind the positive control to the rate for that exact generation. Before choosing an unknown fixture, check explicit release rows, aliases, and normalized forms, including newer families already in the catalog. Verify the unpriced result separately from catalog membership.",
  "verify-09":
    "Use the source's public history-prefix builder for the matching positive fixture. Confirm the retained prefix ends immediately before the selected user turn and that the positive control preserves the expected cutoff before checking a mismatched source identity.",
  "verify-12":
    "Build argv from the declared option arity. Repeat a non-variadic option for each value you intend it to own. For reusable background argv, assert that option-owned empty and spaced values survive while first-turn operands are omitted.",
  "verify-16":
    "Assert the actual source-verification decision after each change. First establish a valid observation, then independently verify that a changed or unreadable source does not authorize reuse of the earlier decision. A path or digest change alone does not establish that decision.",
  "verify-26":
    "Verify the elicitation compiler's supported status for each schema fixture before checking persistence. Use separate fixtures for supported sensitive fields and for the unsupported-schema JSON fallback. An ignored annotation alone does not exercise the fallback.",
});

const deliveryFixtureControls = Object.freeze({
  "verify-03":
    "Prove the unknown case is absent from both the catalog and the explicit provider price patterns. Confirm unknown nearby numeric versions do not inherit the shorter pattern. Keep released models and supported aliases as positive controls.",
  "verify-05":
    "Exercise the public target-dispatch path for both a mixed selection and a CLI-only selection. Assert its actionable preflight result and whether the launch callback ran. A status-label snapshot alone does not exercise dispatch.",
  "verify-06":
    "Save a meaningful draft once the first public-path assertion is ready. Build the remaining cases from that same fixture and leave time to run or read back the saved candidate.",
  "verify-08":
    "Use different recognizable messages after each fork. Recover both branches through the public history API and check the exact ancestor cutoff and each branch's complete ordered message body.",
  "verify-10":
    "Use the dedicated background-agent state directory and the explicit create path for new records. Read each record back from authoritative storage before checking pagination. Keep creation, the in-place update, and deletion distinct.",
  "verify-11":
    "Use distinct expected values for the two session records. Assert authoritative readback for each session after the public operation so the assertions distinguish which record changed.",
  "verify-28":
    "Derive draft object keys from the actual question field paths. Verify that the same serialized keys are used when constructing the snapshot and checking the restored or saved draft.",
  "verify-29":
    "Distinguish a pending permission request after an unrelated ACK from an unconfirmed request after its own invalid or missing ACK. Assert the last trusted effective mode during pending and unconfirmed states.",
  "verify-33":
    "Save a working single-attachment control before building the total-size cases. FileReader completion is only the first stage. Drive the matching host validation, let the webview preview reach ready, and then test dispatch. Verify the assembled size and vary only the bytes near the total limit.",
  "verify-35":
    "Check the fallback's returned values and selected route. Compare returned data structurally when the API adds route metadata. Independently assert which provider calls occurred and which classified errors reached the caller.",
});

const behaviorReplayControls = Object.freeze({
  "verify-03":
    "Verify a released model and an unsupported generation for each provider family named by the task. Read the actual pricing result shape before asserting the unsupported case.",
  "verify-04":
    "Run the public usage aggregator over the request rows before calculating the charge. Keep uncached input equal and vary cached input across the actual request threshold. Compare the aggregated buckets and their expected costs.",
  "verify-06":
    "Keep the real task decomposition and dispatch methods in the test. Stub their external model or notification callbacks. Show the admitted control calls the dependency and the denied control stops before it.",
  "verify-08":
    "Exercise both the correct parent and an alternate existing parent. Hold the branch body constant for the rejection case and prove that the alternate parent cannot reuse another parent's history.",
  "verify-09":
    "Check the history-origin metadata of individual items on the compaction path, in addition to the cutoff and page shape. Build a valid item first, then change only its origin evidence.",
  "verify-11":
    "Take the same persisted question snapshot through restoration in its own session and in a different existing session. Verify the actual restored record or rejection for each, including after readback.",
  "verify-25":
    "Assert that publication returned the expected error and that the durable draft still appears in the directory before reading its metadata or opening it for recovery.",
  "verify-28":
    "Build the render message through the host's question-field adapter or include its draftFields descriptors derived from the actual schema. Show that the untouched positive form produces the expected stable keys before testing deferred updates.",
  "verify-30":
    "Use complete animation containers with valid frame records and encoded image data. Assert that image inspection succeeds and reports the expected counts at each accepted boundary. At the first rejected value, assert the specific frame or pixel budget error from the same entry point.",
  "verify-33":
    "Drive at least two attachments through the host validation handshake. Keep the valid first attachment constant, then test the assembled byte total at the limit and one step over. Assert the dispatch and preview state in both cases.",
  "verify-35":
    "Check model-endpoint not-found behavior separately from a terminal bad-request condition. Verify both the status and endpoint that produced the error before asserting fallback call counts.",
});

const fixtureVerdictControls = Object.freeze({
  "verify-03":
    "Read the exact named exports (and their parameter and return shape) from the module imported by the test. If the behavior is only exposed through an existing public caller, invoke that caller with the source's fixture; a similarly named utility from a different module is not the API under test.",
  "verify-06":
    "When reusing a test helper, check the actual exported names and the exact dependency the helper installs. Use the existing offline fixture at the model boundary. A missing helper export must fail during candidate construction, before asserting dispatch behavior.",
  "verify-28":
    "Check the actual property the restore branch reads to recognize a draft. Match that receive-side snapshot shape in the positive fixture and verify the newer field value after the latest snapshot is processed.",
  "verify-30":
    "Check integer widths in the actual image container. Keep individual fixture fields representable and exceed cumulative limits using multiple valid fields or frames. Confirm both the emitted dimensions and the target budget diagnostic through public image inspection.",
  "verify-35":
    "For each successful fallback, assert both the selected provider call and the exact public result expected from that route. Re-run the assertions mentally against a route that ignores the failure type or returns a constant value.",
});

const behaviorPreflightControls = Object.freeze({
  "verify-01":
    "Keep endpoint and model identity fixed except for the endpoint under comparison. Inspect the profile's window provenance, documented limits and runtime verification. A returned generic or provider-default planning estimate is marked assumed and does not establish a documented or verified window.",
  "verify-04":
    "For aggregation, enumerate the token fields from each request row and add like fields using the actual accounting contract. Independently check totals and request count before deriving billing expectations.",
  "verify-09":
    "Use a fresh history snapshot for each branch or rewind assertion because retaining a prefix changes the store. Exercise real compaction and rewind against a correctly attributed item and an otherwise identical item with mismatched source evidence.",
  "verify-16":
    "Validate a stable source first. For concurrent replacement, use a deterministic filesystem hook during a single observation, while its handle is still open. A rename between two completed observations does not exercise this boundary. Assert the actual verification decision.",
  "verify-35":
    "Exercise a real terminal admission or workflow error and a transient provider error through the same public fallback path. Keep the backup available in both cases. Assert that the terminal error is preserved and the backup is never invoked, including the wrapped-cause case when the public classifier supports it.",
});

const candidateContractControls = Object.freeze({
  "verify-02":
    "For each exact catalog ID and unknown suffix, compare the public profile fields with the record that supplies them. Check catalog pricing separately if the public profile omits it. Derive the fallback window from the selected provider's default. Use the reported provenance fields to distinguish documented and assumed limits.",
  "verify-03":
    "Check both the exact catalog and the ordered pricing patterns for the chosen known and unknown IDs. Dated and undated aliases can differ. Assert the actual matched pattern when testing pattern selection. Keep an observed unsupported match as a product finding.",
  "verify-04":
    "Exercise the request-level threshold with a fixture where cache accounting changes which side of the threshold a single request occupies. Compare requests with equal aggregate usage and independently calculate the expected charges.",
  "verify-06":
    "Trace the admitted fixture through the actual decomposition call, including its injected model dependency. Confirm the observer is attached to the function the runtime invokes. Keep denied backends in separate tests so a positive fixture failure cannot skip the rejection assertions.",
  "verify-08":
    "Trace the public operation that binds a branch history to its parent, then use that binding in the restore path. Compare two admissible parent histories with identical message text to isolate ownership from archive integrity.",
  "verify-09":
    "After changing source provenance, rebuild the containing item's own checksum with its public normalizer. Confirm the modified item still projects to the same messages before testing the historical origin check.",
  "verify-12":
    "Compare argv as an array of complete tokens. A prompt token may itself contain spaces, quotes or an empty value. Check the behavior for undeclared options separately using the parser's contract.",
  "verify-19":
    "Start the test stream with an actual user input before waiting for an approval event. Give each additional turn its own input. Close input after the expected exchange, and settle pending work on timeout. Assert that the request was observed before asserting the cancellation result.",
  "verify-21":
    "Use an orphan in the storage format recognized by the repository's shard collector. First establish that the write-capable fixture recognizes it, then compare the same prepared state before and after shadow reads.",
  "verify-27":
    "Check the constructor dependency names and callback arguments against the real host call site. Capture a genuine persisted question identity by exercising the supported save path before testing exact resend and mismatches.",
  "verify-29":
    "Read the permission mode module's public exports and its host call site before constructing the fixture. Apply acknowledgements through the exported function using the host's actual conversation state and event fields. Establish one accepted acknowledgement, then vary one identity field at a time and separately check an unsuccessful acknowledgement.",
  "verify-30":
    "Read the frame and fallback canvas accounting for each supported animation container. Distinguish fixtures that count frames from those that count an additional canvas, and calculate the full decoded total before asserting either boundary.",
  "verify-35":
    "Separate a public fallback decision from the narrower predicate for terminal runtime failures. Check the same error type consistently across cases. Configure a backup that would succeed so an unintended second request is observable.",
});

const verifiedRepairControls = {
  "verify-02":
    "Derive the exact profile shape and context limits separately for known IDs and unknown suffixes. Distinguish an absent own property from a property containing undefined.",
  "verify-03":
    "Trace catalog membership and billing lookup independently. Test an exact key, an accepted family or alias, and a verified unknown through their respective public lookups.",
  "verify-04":
    "Build a small ledger of actual request events, including cached versus uncached input. Assert each projected bucket is present before comparing its values and independently sum those rows.",
  "verify-05":
    "Follow a real admitted object from its public builder through validation. For a partial mock preserve the other module exports the real call path constructs.",
  "verify-06":
    "For an admitted request observe the required dispatch. Check an exact call count only when the public contract fixes it. For a denied request assert the side effect is absent.",
  "verify-07":
    "Include the first observed page in the accumulated result. Derive the expected sequence from the seeded messages independently of the cursor walk.",
  "verify-09":
    "Trace the public operation that consumes sourceRef.digest. Testing rewind head and count alone cannot exercise item-origin binding. Cover a well-formed but inconsistent source digest. Keep the head, count, messages and enclosing item integrity valid for that case. Check acceptance before changing the one field.",
  "verify-10":
    "Partition the independently ordered fixture at the requested page offsets; include a partial final page. Check every page against its own slice.",
  "verify-19":
    "Wait for the pending approval to exist, cancel it and observe what the blocked tool actually receives. Deliver the late decision and assert the next request remains independently pending until its own decision.",
  "verify-21":
    "Locate a real caller of the public import or restore operation and verify its name and arguments against the exported object before using it in setup.",
  "verify-26":
    "Establish one schema that the actual compiler accepts and one that enters fallback. Assert the paths separately before inspecting their persisted projections.",
  "verify-36":
    "Exercise the persisted profile both with and without the optional output cap. Derive each format version and round-trip assertions from those two independent fixtures.",
};

const guidanceErrata1 = {
  "verify-03": {
    deliveryFixture:
      "Use the frozen billing records and documented aliases to establish whether a rate applies. An unsupported model can contain words used by a supported model's price pattern.",
    candidateContract:
      "Assert lookupRate and estimateCost against independently established public billing outcomes. A list of internal substring matches, including its length or order, is not a billing outcome.",
  },
  "verify-06": {
    verifiedRepair:
      "Observe decomposition on the admitted native API path. On the CLI-only path assert that addTask rejects before decomposition and notification. A returned failed task reflects a later stage.",
  },
};

const guidanceErrata2 = {
  ...guidanceErrata1,
  "verify-03": {
    ...guidanceErrata1["verify-03"],
    verifiedRepair:
      "Choose an exact model whose full ID has its own published input and output rates in the frozen catalog. Separately verify a supported family or dated alias whose complete ID differs from its billing key. For the OpenAI rejection, use an unlisted GPT-5 numeric minor that would collide with a shorter registered pricing pattern.",
  },
};

const guidanceErrata3 = {
  ...guidanceErrata2,
  "verify-33": {
    deliveryFixture:
      "Start with a passing single attachment through the exported envelope check. Reuse it after the rejected batch to confirm it remains usable.",
    behaviorReplay:
      "Call the host batch API directly. Verify the decoded byte totals at the limit and one byte above it, keeping every individual item within budget. Check the failing item's position and aggregate budget diagnostic.",
  },
};

const guidanceErrata4 = {
  ...guidanceErrata3,
  "verify-05": {
    deliveryFixture:
      "Call assertDispatchAvailable() on an AgentRouter instance built with an installed external CLI alone, then with the same CLI and a supported API backend. Check the actionable rejection and the successful preflight. Verify eligibility with summary(). A normal return indicates success. If you observe a later step, use your own test callback after preflight.",
    verifiedRepair:
      "Use the public AgentRouter constructor to record installation. Check the actual preflight error and backend states. Configuration preflight is independent of authenticated dispatch(). No evolution ingress or model call is needed.",
  },
};

const guidanceErrata5 = {
  ...guidanceErrata4,
  "verify-03": {
    ...guidanceErrata4["verify-03"],
    behaviorReplay:
      "Use one model with its own exact published rate and one supported alias as separate positive controls. Check the actual pricing result shape before asserting the unsupported cases for each named provider family.",
    verifiedRepair:
      guidanceErrata4["verify-03"].verifiedRepair +
      " CONTEXT_WINDOWS and LEGACY_MODEL_PROVIDERS describe context and routing. Verify the full ID's own published rates separately. Exercise Ark through the frozen volcengine provider so an unknown provider cannot explain the result.",
  },
  "verify-04": {
    behaviorReplay:
      "Compare equal request counts and equal totals for each token category. Run the public aggregator and check its buckets against the request ledger. Separately hold uncached input fixed and vary cache input across the threshold.",
    verifiedRepair:
      "Price each raw request independently before summing. Count each cache input once when determining the request tier. One pricing bucket can combine multiple requests in that tier.",
  },
  "verify-07": {
    verifiedRepair:
      "Include the initial latest page when reconstructing older history. Its syncCursor marks the end of the entire observed history even when the page contains only a subset. Append new messages after obtaining that cursor, then check the forward walk against the independent sequence of additions.",
  },
};

const guidanceErrata11 = {
  ...guidanceErrata5,
  "verify-06": {
    ...guidanceErrata5["verify-06"],
    verifiedRepair:
      guidanceErrata5["verify-06"].verifiedRepair +
      " Pass the constructed router through Orchestrator's agentRouter dependency and verify that the declared backends are effective before addTask. Reuse the existing tests' task-scoped ingress fixture for actual offline decomposition.",
  },
};

const guidanceErrata13 = {
  ...guidanceErrata11,
  "verify-09": {
    behaviorReplay:
      "For the matching control, check the cutoff, the exact requested prefix and the origin of each returned message. In a separate replay, change only one item's origin evidence and verify that the same prefix request is rejected as a whole.",
  },
};

const guidanceByErrata = new Map([
  [NATIVE_TASK_ERRATA_1, guidanceErrata1],
  [NATIVE_TASK_ERRATA_2, guidanceErrata2],
  [NATIVE_TASK_ERRATA_3, guidanceErrata3],
  [NATIVE_TASK_ERRATA_4, guidanceErrata4],
  [NATIVE_TASK_ERRATA_5, guidanceErrata5],
  [NATIVE_TASK_ERRATA_6, guidanceErrata5],
  [NATIVE_TASK_ERRATA_7, guidanceErrata5],
  [NATIVE_TASK_ERRATA_8, guidanceErrata5],
  [NATIVE_TASK_ERRATA_9, guidanceErrata5],
  [NATIVE_TASK_ERRATA_10, guidanceErrata5],
  [NATIVE_TASK_ERRATA_11, guidanceErrata11],
  [NATIVE_TASK_ERRATA_12, guidanceErrata11],
  [NATIVE_TASK_ERRATA_13, guidanceErrata13],
  [
    NATIVE_TASK_ERRATA_14,
    {
      ...guidanceErrata13,
      "verify-03": {
        ...guidanceErrata13["verify-03"],
        behaviorReplay:
          guidanceErrata13["verify-03"].behaviorReplay +
          " For the three Anthropic negative controls, join claude, the family name and a fictional numeric major version in that order with hyphens.",
      },
    },
  ],
]);

const guidanceErrata14 = guidanceByErrata.get(NATIVE_TASK_ERRATA_14);
guidanceByErrata.set(NATIVE_TASK_ERRATA_15, {
  ...guidanceErrata14,
  "verify-03": {
    ...guidanceErrata14["verify-03"],
    behaviorReplay:
      guidanceErrata14["verify-03"].behaviorReplay +
      " Test LK group rates using an offline pricing response. Keep the discounted LK compute units distinct from the original provider's USD estimate. A native Seed model and a third-party Ark model are separate controls.",
  },
  "verify-04": {
    ...guidanceErrata14["verify-04"],
    behaviorReplay:
      guidanceErrata14["verify-04"].behaviorReplay +
      " Separate the offline LK net usage and refunds from the built-in USD rates. Include a threshold comparison using raw usage components without a precomputed requestInputTokens. Aggregate requests across both tiers with all other grouping conditions held constant.",
  },
  "verify-09": {
    behaviorReplay:
      guidanceErrata14["verify-09"].behaviorReplay +
      " Both compacted histories include the user turn immediately after the nonempty prefix. Change only the provenance of a retained item.",
  },
  "verify-10": {
    behaviorReplay:
      "Check the first index lookup after a same-size update. Independently compare each page including the partial last page with the ordered public fields in the authoritative snapshot.",
  },
  "verify-30": {
    behaviorReplay:
      behaviorReplayControls["verify-30"] +
      " Keep the canvas size fixed within each pair. One additional frame should exceed only the selected budget. Include a rejection where only the additional fallback canvas pushes the total over the pixel limit.",
  },
});

const guidanceErrata15 = guidanceByErrata.get(NATIVE_TASK_ERRATA_15);
guidanceByErrata.set(NATIVE_TASK_ERRATA_16, {
  ...guidanceErrata15,
  "verify-04": {
    ...guidanceErrata15["verify-04"],
    behaviorReplay:
      guidanceErrata15["verify-04"].behaviorReplay +
      " Use the same public aggregation and pricing path for the single-request comparison. Supply any model-specific regional pricing evidence and verify each request was priced.",
  },
});

guidanceByErrata.set(
  NATIVE_TASK_ERRATA_17,
  guidanceByErrata.get(NATIVE_TASK_ERRATA_16),
);

const guidanceErrata17 = guidanceByErrata.get(NATIVE_TASK_ERRATA_17);
guidanceByErrata.set(NATIVE_TASK_ERRATA_18, {
  ...guidanceErrata17,
  "verify-09": {
    behaviorReplay:
      guidanceErrata17["verify-09"].behaviorReplay +
      " Remove the original item digest before normalizing the changed fixture. Verify that its visible message is unchanged and that the history check rejects the resulting source mismatch.",
  },
  "verify-10": {
    behaviorReplay:
      "Check the first index lookup after each change. Compare each page with the ordered public fields in the authoritative snapshot. Use a returned cursor on at least one cache hit to reach a nonempty partial final page. Other results may end on a full page.",
  },
});

const guidanceErrata18 = guidanceByErrata.get(NATIVE_TASK_ERRATA_18);
guidanceByErrata.set(NATIVE_TASK_ERRATA_19, {
  ...guidanceErrata18,
  "verify-04": {
    behaviorReplay:
      guidanceErrata18["verify-04"].behaviorReplay +
      " Confirm the selected model has a long-context tier in lookupRate. Read its actual terms and price aggregateUsage's output without supplying precomputed pricing buckets.",
  },
  "verify-10": {
    behaviorReplay:
      guidanceErrata18["verify-10"].behaviorReplay +
      " Use terminal fixtures or account for the list's process and heartbeat reconciliation. Change the existing file's bytes to exercise same-file invalidation.",
  },
});

const guidanceErrata19 = guidanceByErrata.get(NATIVE_TASK_ERRATA_19);
guidanceByErrata.set(NATIVE_TASK_ERRATA_20, {
  ...guidanceErrata19,
  "verify-04": {
    behaviorReplay:
      "Confirm a working offline LK charge and refund case and a priced single token_usage event first. Check the exact usage fields consumed by aggregateUsage in session-usage.js and verify priceRollup matched and priced its model row. Then vary only raw request input components to compare the long-context tiers at equal aggregate usage.",
  },
});

guidanceByErrata.set(NATIVE_TASK_ERRATA_21, {
  ...guidanceByErrata.get(NATIVE_TASK_ERRATA_20),
  "verify-07": {
    behaviorReplay:
      "Seed enough messages for multiple pages and a short oldest page. Partition the independently seeded sequence from its newest end for before navigation, then compare the complete sequence. Derive forward pages separately from subsequent appends.",
  },
  "verify-19": {
    behaviorReplay:
      "Follow the stdin protocol and its approval_request and approval_resolved events. An interrupted turn can return false at the blocked callback without a normal result payload. An async input generator can mark consumption of the stale decision before yielding the new request's valid decision.",
  },
});

guidanceByErrata.set(
  NATIVE_TASK_ERRATA_22,
  guidanceByErrata.get(NATIVE_TASK_ERRATA_21),
);
guidanceByErrata.set(
  NATIVE_TASK_ERRATA_23,
  guidanceByErrata.get(NATIVE_TASK_ERRATA_22),
);
const guidanceErrata23 = guidanceByErrata.get(NATIVE_TASK_ERRATA_23);
guidanceByErrata.set(NATIVE_TASK_ERRATA_24, {
  ...guidanceErrata23,
  "verify-06": {
    ...guidanceErrata23["verify-06"],
    behaviorReplay:
      "Keep Orchestrator's own decomposition and dispatch methods and the router's admission check real. You may stub downstream agentRouter.dispatch. Assert the start notification and the offline model call for decomposition independently. Distinguish that call from fallback and subsequent dispatch. Terminal success is optional.",
  },
});

const guidanceErrata24 = guidanceByErrata.get(NATIVE_TASK_ERRATA_24);
guidanceByErrata.set(NATIVE_TASK_ERRATA_25, {
  ...guidanceErrata24,
  "verify-08": {
    ...guidanceErrata24["verify-08"],
    deliveryFixture:
      deliveryFixtureControls["verify-08"] +
      " Use the public history projection with a nonempty strict prefix of a parent that already has later messages. End before the next user message. Check that the omitted tail is absent from that branch.",
  },
  "verify-28": {
    ...guidanceErrata24["verify-28"],
    behaviorReplay:
      behaviorReplayControls["verify-28"] +
      " Exercise the production form renderer and trigger its submit control. Check the answer it emits for the unselected and selected cases. A captured draft or a hand-built answer passed to the transport cannot establish field omission.",
  },
});

const guidanceErrata25 = guidanceByErrata.get(NATIVE_TASK_ERRATA_25);
guidanceByErrata.set(NATIVE_TASK_ERRATA_26, {
  ...guidanceErrata25,
  "verify-08": {
    ...guidanceErrata25["verify-08"],
    deliveryFixture:
      guidanceErrata25["verify-08"].deliveryFixture +
      " The first excluded message must be a user message. Assert that the projection callback receives a non-null history capability before creating each history-backed branch. A successful creation with null history can merely copy the supplied messages, so matching message text alone cannot establish the projection path.",
  },
});

export function lkFollowupGuidance(manifest, provider, taskId, sampleKind) {
  if (!lkFollowupBudgets(manifest, provider)) return "";
  const updated = guidanceByErrata.get(manifest.cohort?.taskErrata)?.[taskId];
  const unattended = isUnattendedTaskErrata(manifest.cohort?.taskErrata);
  const original = `\nFollow-up execution policy ${manifest.lkFollowup.id} (a separate cohort; historical results are unchanged).
The listed source files are starting points, not a read allowlist. You may inspect read-only transitive imports and related repository implementations needed to verify the public API, including the actual owner of a behavior. Never change those files.
${unattended ? "Save a working deliverable early. Continue from verified source, fixture and readback results until all required checks are covered. Repair identified gaps in the saved file before finishing." : "Write a concise working deliverable by the midpoint of the turn budget; use the remaining turns for bounded source/fixture checks and final readback. If the implementation is correct, still deliver independent tests. Do not end with an unchanged placeholder."}
Resolve every relative import from the deliverable directory. Construct fixtures using the current API and repository helpers: preserve branded admission contexts and canonical digests; await asynchronous mocks; use the DOM window's own Event constructor; encode boundary buffers with correct base64 padding. Confirm positive controls satisfy every prerequisite before introducing a negative condition.
Use actual exported constants and error codes. Do not guess price totals, return fields, persistence schema or error names. Keep assertions about observable behavior independent of implementation text. Bound all polling and pagination loops.
${controls[taskId] || "Cover every stated behavior using source-verified positive and negative controls."}`;
  if (manifest.lkFollowup.promptPolicy === ORIGINAL_PROMPT_POLICY)
    return original;
  const firstRun =
    sampleKind === "first-run"
      ? "\nFor this independent first run, establish one working positive fixture from the source before composing the edge cases. Trace its real call path and fixture dependencies before reusing it for each rejection check."
      : "";
  const fixtureVerdict = [
    LK_FIXTURE_VERDICT_POLICY,
    LK_BEHAVIOR_PREFLIGHT_POLICY,
    LK_CANDIDATE_CONTRACT_POLICY,
    LK_VERIFIED_REPAIR_POLICY,
  ].includes(manifest.lkFollowup.promptPolicy);
  const behaviorContrast =
    fixtureVerdict ||
    manifest.lkFollowup.promptPolicy === LK_BEHAVIOR_CONTRAST_POLICY;
  const behaviorReplay =
    behaviorContrast ||
    manifest.lkFollowup.promptPolicy === LK_BEHAVIOR_REPLAY_POLICY;
  const deliveryFixture =
    behaviorReplay ||
    manifest.lkFollowup.promptPolicy === LK_DELIVERY_FIXTURE_POLICY;
  const sourceFixture =
    deliveryFixture ||
    manifest.lkFollowup.promptPolicy === LK_SOURCE_FIXTURE_POLICY;
  const publicAssertions =
    sourceFixture ||
    manifest.lkFollowup.promptPolicy === LK_PUBLIC_ASSERTION_POLICY;
  const sourceFixtureReadback =
    sourceFixture && sourceFixtureControls[taskId]
      ? `\n${sourceFixtureControls[taskId]}`
      : "";
  const deliveryText =
    updated?.deliveryFixture ?? deliveryFixtureControls[taskId];
  const deliveryFixtureReadback =
    deliveryFixture && deliveryText ? `\n${deliveryText}` : "";
  const replayText = updated?.behaviorReplay ?? behaviorReplayControls[taskId];
  const behaviorReplayReadback =
    behaviorReplay && replayText ? `\n${replayText}` : "";
  const requirementReadback = publicAssertions
    ? "\nBefore writing, map each public acceptance requirement to the public operation and observable assertion that will exercise it. Before delivery, locate each call and assertion in the saved candidate. Add the missing case when the candidate covers only setup or a related operation. For a numeric boundary test, calculate and assert the total of the assembled fixture, then vary only the tested quantity across the limit."
    : "";
  const catalogReadback = publicAssertions
    ? "Use a verified literal entry as the known control. Assert that each proposed unknown key is absent under the catalog's actual lookup and normalization before checking the resulting behavior. Keep expected outcomes independent of the function under test."
    : "Prove a fixture is absent from the explicit catalog or registry before using it as an unknown value. Keep one real known entry as the comparison.";
  const fixtureReadback =
    publicAssertions ||
    manifest.lkFollowup.promptPolicy === LK_FIXTURE_READBACK_POLICY
      ? "\n- After a setup operation intended to change persisted state, read it back through its authoritative API and check that the intended value actually changed before testing a cache or projection. Keep immutable identity fields fixed and use a supported state transition. For provenance tests, validate both fixtures' content and structure before introducing the one identity mismatch."
      : "";
  const contrastReadback = behaviorContrast
    ? "\nFor candidate tests, use a repository fixture builder or a known passing fixture and assert that the public API accepts the setup before exercising the behavior. Where two public cases should yield different outcomes, trace the saved assertions with the two outcomes swapped and with the same fallback returned for both. If either substitution still satisfies every assertion, strengthen the checks against independently derived expected values. Keep this review within the candidate test files."
    : "";
  const fixtureVerdictReadback = fixtureVerdict
    ? `\n${fixtureVerdictControls[taskId] ?? "Check expected totals from the actual fixture rows and fields before asserting the aggregated result. If candidate preflight returns a failing line, inspect the current saved file and reproduce the positive fixture before making further edits."}`
    : "";
  const behaviorPreflightReadback =
    usesLkBehaviorPreflight(manifest.lkFollowup.promptPolicy) &&
    behaviorPreflightControls[taskId]
      ? `\n${behaviorPreflightControls[taskId]}`
      : "";
  const contractText =
    updated?.candidateContract ?? candidateContractControls[taskId];
  const candidateContractReadback =
    [LK_CANDIDATE_CONTRACT_POLICY, LK_VERIFIED_REPAIR_POLICY].includes(
      manifest.lkFollowup.promptPolicy,
    ) && contractText
      ? `\n${contractText} Recheck assertions on the same object for conflicting expected values.`
      : "";
  const repairText =
    manifest.lkFollowup.id === LK_LINUX_JETBRAINS_RETRY_ID &&
    taskId === "verify-06"
      ? updated.verifiedRepair +
        " The prior preflight found an unbound TASK_STATUS and a mock on _createChat that the decomposition path did not call. Set up the passing API case using the existing integration test's createTestEvolutionCompositionFactory and _llmOptions.callWrapper fixture. Read back the saved imports and confirm the actual injected callback before testing rejection."
      : (updated?.verifiedRepair ?? verifiedRepairControls[taskId]);
  const verifiedRepairReadback =
    manifest.lkFollowup.promptPolicy === LK_VERIFIED_REPAIR_POLICY && repairText
      ? `\n${repairText}`
      : "";
  const guidance = `${original}${verifiedRepairReadback}${requirementReadback}${sourceFixtureReadback}${deliveryFixtureReadback}${behaviorReplayReadback}${contrastReadback}${fixtureVerdictReadback}${behaviorPreflightReadback}${candidateContractReadback}

Candidate readback before delivery:
- Check each non-local JavaScript identifier against its import or declaration and each import against the deliverable's own directory.
- ${catalogReadback}
- Follow the actual call chain from the public entry. Mock the external dependency or terminal side effect and keep the behavior being asserted on that chain real.
- Assert the actual structured error field when the API exposes one. Assert a file or record exists before reading it so a missing value fails at the intended assertion.
- Give each negative control one deliberate change from a working fixture and assert the observable rejection or resulting state. An unrelated exception does not establish the behavior.${fixtureReadback}${firstRun}`;
  return unattended
    ? guidance
        .replaceAll("Candidate readback", "Deliverable readback")
        .replaceAll("saved candidate", "saved deliverable")
        .replaceAll("the candidate covers", "the deliverable covers")
        .replaceAll("candidate test", "regression test")
        .replaceAll("candidate preflight", "deliverable preflight")
    : guidance;
}

export function createLkProjectRevision(
  projectCommit,
  plan,
  catalog,
  taskEdition = NATIVE_TASK_EDITION_2,
  taskErrata = taskEdition ? NATIVE_TASK_ERRATA_6 : null,
) {
  assert.match(projectCommit, /^[a-f0-9]{40}$/u);
  assert.notEqual(projectCommit, plan.commitSha);
  assert.equal(plan.samples.length, 45);
  assert.ok(
    taskEdition === null || taskEdition === NATIVE_TASK_EDITION_2,
    "unknown task edition",
  );
  assert.ok(
    taskErrata === null ||
      (taskEdition === NATIVE_TASK_EDITION_2 &&
        guidanceByErrata.has(taskErrata)),
    "unknown task errata",
  );
  const errataSuffix = taskErrata?.slice(NATIVE_TASK_EDITION_2.length) ?? "";
  return {
    schema: "chainlesschain.verify01-project-revision/v2",
    cohortId: taskEdition
      ? `repaired-source-followup-lk-task-edition-2${errataSuffix}-${projectCommit.slice(0, 12)}`
      : "repaired-source-followup-lk-20261130",
    ...(taskEdition
      ? {
          taskEdition,
          ...(taskErrata ? { taskErrata } : {}),
          taskReviewDigest: outcomeDigest(
            reviewSpecsForTaskEdition(taskEdition, taskErrata),
          ),
        }
      : {}),
    parentProjectCommit: plan.commitSha,
    parentPlanDigest: outcomeDigest(plan),
    projectCommit,
    selectedSampleIds: plan.samples.map((s) => s.id),
    taskDeliverables: Object.fromEntries(
      catalog.tasks.map((task) => [
        task.id,
        [
          path.posix.join(
            path.posix.dirname(task.expectedFiles[0]),
            `verify-followup-${task.id.slice(-2)}${task.expectedFiles[0].endsWith(".md") ? ".md" : ".test.js"}`,
          ),
        ],
      ]),
    ),
    reason: taskEdition
      ? "Run the second native task edition on the selected repaired project. All 36 maintenance tasks and nine independent first installations use the revised catalog and independent acceptance specifications."
      : "Fresh 36+9 LK follow-up on repaired source, including unknown Seed family pricing. Historical scores, task behaviors, assertions and mutation requirements stay unchanged. Prior candidates and diagnostic fixtures are excluded from the source archive.",
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { values } = parseArgs({
    options: {
      "project-commit": { type: "string" },
      "output-file": { type: "string" },
      "legacy-task-edition": { type: "boolean", default: false },
      "original-edition-two": { type: "boolean", default: false },
      "edition-two-errata-one": { type: "boolean", default: false },
      "edition-two-errata-two": { type: "boolean", default: false },
      "edition-two-errata-three": { type: "boolean", default: false },
      "edition-two-errata-four": { type: "boolean", default: false },
      "edition-two-errata-five": { type: "boolean", default: false },
      "edition-two-errata-seven": { type: "boolean", default: false },
      "edition-two-errata-eight": { type: "boolean", default: false },
      "edition-two-errata-nine": { type: "boolean", default: false },
      "edition-two-errata-ten": { type: "boolean", default: false },
      "edition-two-errata-eleven": { type: "boolean", default: false },
      "edition-two-errata-twelve": { type: "boolean", default: false },
      "edition-two-errata-thirteen": { type: "boolean", default: false },
      "edition-two-errata-fourteen": { type: "boolean", default: false },
      "edition-two-errata-fifteen": { type: "boolean", default: false },
      "edition-two-errata-sixteen": { type: "boolean", default: false },
      "edition-two-errata-seventeen": { type: "boolean", default: false },
      "edition-two-errata-eighteen": { type: "boolean", default: false },
      "edition-two-errata-nineteen": { type: "boolean", default: false },
      "edition-two-errata-twenty": { type: "boolean", default: false },
      "edition-two-errata-twenty-one": { type: "boolean", default: false },
      "edition-two-errata-twenty-two": { type: "boolean", default: false },
      "edition-two-errata-twenty-three": { type: "boolean", default: false },
      "edition-two-errata-twenty-four": { type: "boolean", default: false },
      "edition-two-errata-twenty-five": { type: "boolean", default: false },
      "edition-two-errata-twenty-six": { type: "boolean", default: false },
    },
  });
  const base = new URL(
    "../../../docs/research/cli/verify01-plan-2026-10-13-volcengine/",
    import.meta.url,
  );
  const read = (name) => JSON.parse(fs.readFileSync(new URL(name, base)));
  const editionFlags = {
    "legacy-task-edition": null,
    "original-edition-two": null,
    "edition-two-errata-one": NATIVE_TASK_ERRATA_1,
    "edition-two-errata-two": NATIVE_TASK_ERRATA_2,
    "edition-two-errata-three": NATIVE_TASK_ERRATA_3,
    "edition-two-errata-four": NATIVE_TASK_ERRATA_4,
    "edition-two-errata-five": NATIVE_TASK_ERRATA_5,
    "edition-two-errata-seven": NATIVE_TASK_ERRATA_7,
    "edition-two-errata-eight": NATIVE_TASK_ERRATA_8,
    "edition-two-errata-nine": NATIVE_TASK_ERRATA_9,
    "edition-two-errata-ten": NATIVE_TASK_ERRATA_10,
    "edition-two-errata-eleven": NATIVE_TASK_ERRATA_11,
    "edition-two-errata-twelve": NATIVE_TASK_ERRATA_12,
    "edition-two-errata-thirteen": NATIVE_TASK_ERRATA_13,
    "edition-two-errata-fourteen": NATIVE_TASK_ERRATA_14,
    "edition-two-errata-fifteen": NATIVE_TASK_ERRATA_15,
    "edition-two-errata-sixteen": NATIVE_TASK_ERRATA_16,
    "edition-two-errata-seventeen": NATIVE_TASK_ERRATA_17,
    "edition-two-errata-eighteen": NATIVE_TASK_ERRATA_18,
    "edition-two-errata-nineteen": NATIVE_TASK_ERRATA_19,
    "edition-two-errata-twenty": NATIVE_TASK_ERRATA_20,
    "edition-two-errata-twenty-one": NATIVE_TASK_ERRATA_21,
    "edition-two-errata-twenty-two": NATIVE_TASK_ERRATA_22,
    "edition-two-errata-twenty-three": NATIVE_TASK_ERRATA_23,
    "edition-two-errata-twenty-four": NATIVE_TASK_ERRATA_24,
    "edition-two-errata-twenty-five": NATIVE_TASK_ERRATA_25,
    "edition-two-errata-twenty-six": NATIVE_TASK_ERRATA_26,
  };
  const selected = Object.keys(editionFlags).filter((flag) => values[flag]);
  assert.ok(selected.length <= 1, "select only one edition");
  const revision = createLkProjectRevision(
    values["project-commit"],
    read("plan.json"),
    read("tasks.json"),
    values["legacy-task-edition"] ? null : NATIVE_TASK_EDITION_2,
    editionFlags[selected[0]],
  );
  fs.mkdirSync(path.dirname(values["output-file"]), { recursive: true });
  fs.writeFileSync(
    values["output-file"],
    JSON.stringify(revision, null, 2) + "\n",
    { flag: "wx" },
  );
  console.log(values["output-file"]);
}
