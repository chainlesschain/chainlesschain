import path from "node:path";
import { nativeRequestReader } from "./native-request-budget.js";
import {
  DELIVERY_UNVERIFIED,
  DELIVERY_UNVERIFIED_MESSAGE,
  snapshotDelivery,
  verifyDelivery,
} from "./workspace-delivery-receipt.js";

export const NATIVE_DELIVERY_RECOVERY_POLICY = "native-delivery-recovery-v1";
export const NATIVE_DELIVERY_FIRST_PASS_POLICY = "native-delivery-recovery-v2";
export const NATIVE_DELIVERY_STATIC_PREFLIGHT_POLICY =
  "native-delivery-recovery-v3";
export const NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY =
  "native-delivery-recovery-v4";
export const NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY =
  "native-delivery-recovery-v5";
export const NATIVE_DELIVERY_SAVED_TEST_PREFLIGHT_POLICY =
  "native-delivery-recovery-v6";
export const NATIVE_DELIVERY_FINAL_DRAFT_PREFLIGHT_POLICY =
  "native-delivery-recovery-v7";
export const NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY =
  "native-delivery-recovery-v8";
export const NATIVE_DELIVERY_RECOVERY_ENTRIES = Object.freeze([
  "cli",
  "jetbrains",
  "vscode",
]);

export function isNativeDeliveryRecoveryPolicy(policy) {
  return (
    policy === NATIVE_DELIVERY_RECOVERY_POLICY ||
    policy === NATIVE_DELIVERY_FIRST_PASS_POLICY ||
    usesCandidateStaticPreflight(policy)
  );
}

export function canContinueNativeDelivery(policy, entry) {
  return policy === NATIVE_DELIVERY_FIRST_PASS_POLICY ||
    usesCandidateStaticPreflight(policy)
    ? NATIVE_DELIVERY_RECOVERY_ENTRIES.includes(entry)
    : policy === NATIVE_DELIVERY_RECOVERY_POLICY && entry === "cli";
}

export function usesCandidateStaticPreflight(policy) {
  return (
    policy === NATIVE_DELIVERY_STATIC_PREFLIGHT_POLICY ||
    usesCandidateExecutionPreflight(policy)
  );
}

export function usesCandidateExecutionPreflight(policy) {
  return (
    policy === NATIVE_DELIVERY_EXECUTION_PREFLIGHT_POLICY ||
    policy === NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY ||
    policy === NATIVE_DELIVERY_SAVED_TEST_PREFLIGHT_POLICY ||
    policy === NATIVE_DELIVERY_FINAL_DRAFT_PREFLIGHT_POLICY ||
    policy === NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY
  );
}

/** Record sizes at the provider boundary, without retaining text or arguments. */
export function summarizeNativeModelResponse(message, round, finishReason) {
  const text =
    typeof message?.content === "string"
      ? message.content
      : message && message.content == null
        ? ""
        : null;
  const calls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];
  return {
    round,
    finishReason: finishReason ?? null,
    characters: text === null ? null : [...text].length,
    bytes: text === null ? null : Buffer.byteLength(text),
    toolCallCount: calls.length,
    toolArgumentBytes: calls.every(
      (call) => typeof call.function?.arguments === "string",
    )
      ? calls.reduce(
          (sum, call) => sum + Buffer.byteLength(call.function.arguments),
          0,
        )
      : null,
  };
}

export function createDeliveryCheckpoint(cwd, before, signal) {
  let earlyRequested = false;
  let finalChecked = false;
  return async (remaining, consecutiveReadOnlyRounds) => {
    const finalWindow = remaining <= 2;
    if (finalChecked || remaining > 6) return null;
    if (!finalWindow && (earlyRequested || consecutiveReadOnlyRounds < 3)) {
      return null;
    }
    const receipt = await verifyDelivery(cwd, before, { signal }).catch(
      () => null,
    );
    const changed = receipt?.status === "verified";
    if (finalWindow) {
      finalChecked = true;
      if (earlyRequested && changed) return null;
    } else {
      if (!receipt || changed) return null;
      earlyRequested = true;
    }
    return {
      kind: "budget-checkpoint-requested",
      remainingModelTurns: remaining,
      prompt: changed
        ? "The task budget is nearly exhausted. The expected files contain saved changes. Stop exploration and summarize the work. Report incomplete work and checks you have not run."
        : "The task budget is nearly exhausted. Stop exploration now. Write the completed candidate files in this request, then finish with a concise final response in the remaining budget. Report any incomplete work explicitly; do not claim unrun tests passed.",
    };
  };
}

/** Opt-in native campaign policy; never increases the loop or broker budgets. */
export async function createNativeDeliveryRecovery(
  options,
  env = process.env,
  checkExports,
) {
  const entry = env.CC_VERIFY01_RECOVERY_ENTRY;
  const policy = env.CC_VERIFY01_RECOVERY_POLICY;
  if (
    !isNativeDeliveryRecoveryPolicy(policy) ||
    !NATIVE_DELIVERY_RECOVERY_ENTRIES.includes(entry) ||
    options.hermeticExecution !== true ||
    options.exactToolNames !== true ||
    !options.fileMutationScope?.allowedPaths?.length
  )
    return null;
  const cwd = options.cwd || process.cwd();
  const preflightDirectory = env.CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR;
  const executionPreflight =
    usesCandidateExecutionPreflight(policy) &&
    Boolean(preflightDirectory && path.isAbsolute(preflightDirectory));
  const physicalBudget = policy === NATIVE_DELIVERY_PHYSICAL_BUDGET_POLICY;
  const readBudget = physicalBudget ? nativeRequestReader(cwd, env) : null;
  const finalDraftPreflight =
    policy === NATIVE_DELIVERY_FINAL_DRAFT_PREFLIGHT_POLICY || physicalBudget;
  const savedTestPreflight =
    finalDraftPreflight ||
    policy === NATIVE_DELIVERY_SAVED_TEST_PREFLIGHT_POLICY;
  const earlyPreflight =
    savedTestPreflight || policy === NATIVE_DELIVERY_EARLY_PREFLIGHT_POLICY;
  // New operators opt in. Historical v5 profiles keep their original checkpoints.
  const checkSavedDraft =
    earlyPreflight &&
    executionPreflight &&
    env.CC_VERIFY01_CHECK_SAVED_DRAFT === "1";
  const feedbackOptions = { incremental: physicalBudget && checkSavedDraft };
  const before = await snapshotDelivery(
    cwd,
    options.fileMutationScope.allowedPaths,
    options.signal,
  );
  let continuationKind = null;
  let executionRequested = false;
  let rejectedFiles;
  let repairIssuedWithTurns;
  let repairLocation;
  let correctionChecked = false;
  let checkedCorrection = null;
  let finalCheckFiles;
  let failedDraft;
  // Only a fresh operator reply can schedule a one-turn notification. Reusing
  // a cached verdict to close a delivery must not announce the pass again.
  let passedDraft;
  function recordDraftCheck(files, verdict) {
    finalCheckFiles = files;
    if (physicalBudget) {
      passedDraft = verdict?.passed ? files : undefined;
      failedDraft = verdict?.issue ? files : undefined;
    }
  }
  let finalCheckNumber = 0;
  let lastFinalCheck;
  let terminalReminderIssued = false;
  let staticCheckFiles;
  let staticWarningFiles;
  const importChecks = [];
  async function inspectDraft(files) {
    const { inspectNativeCandidate } =
      await import("./native-candidate-static-preflight.js");
    const importCoverage = [];
    const issues = await inspectNativeCandidate(
      cwd,
      files,
      options.signal,
      undefined,
      {
        checkExports,
        importCoverage,
      },
    );
    if (importCoverage.length)
      importChecks.push({
        type: "native-delivery-recovery",
        kind: "candidate-import-coverage",
        files,
        importCoverage: structuredClone(importCoverage),
      });
    return {
      issues,
      ...(issues.some((issue) => issue.dependency) && { importCoverage }),
    };
  }
  let observedWrite = false;
  let initialCheckpoint = false;
  let checkedLateEdit = false;
  let finalCheckpoint = false;
  let finalStatusRequested = false;
  let exhaustedReported = false;
  const snapshot = () =>
    verifyDelivery(cwd, before, { signal: options.signal });
  const physicalState = (turns) => {
    const state = readBudget?.();
    return (
      state && {
        ...state,
        remainingModelTurns: Number.isFinite(turns) ? turns : null,
      }
    );
  };

  // Only host-owned counters can establish exhaustion. Missing data leaves the
  // original iteration policy and the broker's hard cap in force.
  async function* observeBudget(
    turns,
    { changed = false, finalAnswer = false } = {},
  ) {
    const state = physicalState(turns);
    const exhausted = state?.remainingPhysicalRequests === 0;
    if (!exhausted && (!changed || observedWrite)) return;
    const receipt = await snapshot();
    options.signal?.throwIfAborted();
    const files = receipt.files;
    const writes = files.filter((f) => f.status === "changed");
    if (changed && !observedWrite && writes.length) {
      observedWrite = true;
      yield {
        type: "native-delivery-recovery",
        kind: "first-verified-write",
        ...state,
        requestsBeforeWrite: state?.physicalRequestsStarted ?? null,
        files: writes,
      };
    }
    if (!exhausted) return;
    const saved = receipt.status === "verified";
    if (!exhaustedReported) {
      exhaustedReported = true;
      yield {
        type: "native-delivery-recovery",
        kind: "physical-budget-exhausted",
        stage: "diagnostic_budget",
        ...state,
        files,
        reason: !saved
          ? "delivery-unverified"
          : finalAnswer
            ? "saved-pending-acceptance"
            : "final-response-missing",
      };
    }
    if (saved && finalAnswer) return;
    throw Object.assign(
      new Error(
        "Physical request allowance exhausted. Delivery incomplete. Review saved files before resuming.",
      ),
      { code: "DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED" },
    );
  }

  async function physicalCheckpoint(
    state,
    consecutiveReadOnlyRounds = 0,
    saved = false,
  ) {
    const remaining = state.remainingPhysicalRequests;
    if (remaining === 0 || remaining > 6) return null;
    const final = remaining === 1;
    // A late edit can fix a rejected draft or invalidate a pass. Check one
    // changed revision while there is still time to inspect and repair it.
    const checkEdit =
      saved &&
      checkSavedDraft &&
      finalCheckFiles &&
      !checkedLateEdit &&
      remaining > 2 &&
      remaining < 6;
    const repeatNotice = remaining > 2 && initialCheckpoint;
    if (final && finalStatusRequested) return null;
    if (final) finalStatusRequested = true;
    if (!final) {
      if (repeatNotice && !checkEdit) return null;
      if (remaining === 2 && finalCheckpoint) return null;
      initialCheckpoint = true;
      if (remaining === 2) finalCheckpoint = true;
    }
    const receipt = await snapshot();
    const { files } = receipt;
    const revised =
      receipt.status === "verified" && !sameDraft(files, finalCheckFiles);
    if (repeatNotice && !revised) return null;
    const pending = files
      .filter((f) => f.status !== "changed")
      .map((f) => f.path);
    let evidence = pending.length
      ? "Files without verified changes: " + JSON.stringify(pending) + "."
      : "All expected files have saved changes. Independent acceptance is pending.";
    const focusRepair =
      (remaining === 6 || remaining === 2) &&
      consecutiveReadOnlyRounds >= 2 &&
      receipt.status === "verified" &&
      sameDraft(files, failedDraft);
    // The last tool turn can produce either a revision or the first complete
    // draft. The latter still needs the initial mailbox, not final-1.
    const firstCheck = final && !executionRequested && !finalCheckFiles;
    let feedback;
    if (
      (remaining <= 2 || checkEdit) &&
      checkSavedDraft &&
      revised &&
      (firstCheck || finalCheckFiles)
    ) {
      if (checkEdit) checkedLateEdit = true;
      const verdict = await checkFinalDraft(receipt, remaining, firstCheck);
      options.signal?.throwIfAborted();
      if (verdict?.issue) {
        const { candidatePreflightPrompt } =
          await import("./native-candidate-execution-preflight.js");
        feedback = {
          issues: [verdict.issue],
          feedbackPrompt: candidatePreflightPrompt(
            verdict.issue,
            feedbackOptions,
          ),
        };
      } else if (!verdict?.passed) {
        evidence +=
          " Preflight could not verify the current draft. Earlier results do not cover these changes.";
      }
    }
    let action;
    if (pending.length) {
      action =
        remaining === 2
          ? "Save a complete draft now if supported by the evidence. Otherwise report the specific blocker."
          : "Save a complete draft now. If blocked, identify the smallest missing public fact and use a focused search or the next authorized page.";
    } else if (focusRepair) {
      action =
        "Use the retained evidence to repair any confirmed preflight failure now. Avoid repeated readbacks and broad searches. If unresolved, report the specific blocker.";
    } else if (
      sameDraft(files, finalCheckFiles) &&
      !sameDraft(files, failedDraft)
    ) {
      action =
        "If the task requirements are covered, summarize the saved work. Make further edits only for a specific unmet requirement.";
    } else {
      action =
        remaining === 2
          ? "Apply any confirmed fix now or verify the saved files."
          : "Read back the draft and check imports and assertions against public sources. Repair verified issues.";
    }
    return {
      kind: final ? "physical-final-status" : "physical-delivery-checkpoint",
      ...state,
      ...feedback,
      files,
      prompt:
        evidence +
        (final
          ? " This is the final text-only request. Report observed checks, missing evidence and unfinished work accurately."
          : " " +
            remaining +
            " physical requests remain including this one. " +
            (remaining === 2
              ? "This is the last opportunity to use tools. " +
                action +
                " New search or read results will arrive too late for another edit."
              : action) +
            " Reserve the final request for text."),
    };
  }
  const sameDraft = (files, checked) =>
    checked?.length === files.length &&
    files.every(
      (file, index) =>
        file.path === checked[index].path &&
        file.digest === checked[index].digest,
    );
  const candidateChanged = (files) =>
    rejectedFiles?.some(
      (previous) =>
        files.find((file) => file.path === previous.path)?.digest !==
        previous.digest,
    );
  const deliveryCheckpoint = createDeliveryCheckpoint(
    cwd,
    before,
    options.signal,
  );
  const refreshRejectedDraft = () =>
    finalDraftPreflight &&
    checkSavedDraft &&
    Boolean(checkedCorrection?.verdict.issue);

  // A long review can span several edits. Refresh a rejected revision after
  // two read-only turns, spacing extra checks by eight physical requests.
  // Keep the six-request checkpoint and both final checks independent.
  const canRefreshDuringReview = (remaining) =>
    physicalBudget &&
    refreshRejectedDraft() &&
    failedDraft &&
    (remaining === 6 ||
      (remaining > 6 &&
        (!lastFinalCheck || lastFinalCheck.remaining - remaining >= 8)));

  // Review, completion and final checks share sequential final-N mailboxes.
  // A stale or unavailable reply cannot authorize synthesis.
  async function checkFinalDraft(receipt, remaining, firstCheck = false) {
    const refresh =
      refreshRejectedDraft() || (physicalBudget && checkSavedDraft);
    if (refresh && lastFinalCheck) {
      if (sameDraft(receipt.files, lastFinalCheck.files))
        return lastFinalCheck.verdict;
      if (remaining <= 2 && lastFinalCheck.remaining === remaining) return null;
    }
    if (refresh)
      lastFinalCheck = { files: receipt.files, remaining, verdict: null };
    const { requestCandidateVerdict } =
      await import("./native-candidate-execution-preflight.js");
    if (firstCheck) executionRequested = true;
    const box = firstCheck
      ? preflightDirectory
      : path.join(preflightDirectory, `final-${++finalCheckNumber}`);
    const verdict = await requestCandidateVerdict(
      box,
      receipt.files,
      options.signal,
    );
    if ((!verdict?.passed && !verdict?.issue) || options.signal?.aborted)
      return null;
    if (!refresh) recordDraftCheck(receipt.files, verdict);
    if (refresh || verdict.issue) {
      const current = await verifyDelivery(cwd, before, {
        signal: options.signal,
      });
      if (
        current.status !== "verified" ||
        !sameDraft(current.files, receipt.files)
      )
        return null;
    }
    if (refresh) {
      lastFinalCheck.verdict = verdict;
      recordDraftCheck(receipt.files, verdict);
    }
    return verdict;
  }
  async function checkCorrection(receipt, remaining) {
    if (checkedCorrection) {
      if (canRefreshDuringReview(remaining)) {
        if (
          !candidateChanged(receipt.files) ||
          sameDraft(receipt.files, checkedCorrection.files) ||
          sameDraft(receipt.files, lastFinalCheck?.files)
        )
          return null;
        return checkFinalDraft(receipt, remaining);
      }
      if (sameDraft(receipt.files, checkedCorrection.files))
        return checkedCorrection.verdict;
      if (!refreshRejectedDraft() || (remaining !== 2 && remaining !== 1))
        return null;
      return checkFinalDraft(receipt, remaining);
    }
    if (correctionChecked || !candidateChanged(receipt.files)) return null;
    correctionChecked = true;
    const { requestCandidateCorrection } =
      await import("./native-candidate-execution-preflight.js");
    const verdict = await requestCandidateCorrection(
      preflightDirectory,
      receipt.files,
      options.signal,
    );
    if (!verdict?.passed && !verdict?.issue) return null;
    const current = await verifyDelivery(cwd, before, {
      signal: options.signal,
    });
    if (
      current.status !== "verified" ||
      current.files.some(
        (file, index) => file.digest !== receipt.files[index].digest,
      )
    )
      return null;
    checkedCorrection = { files: receipt.files, verdict };
    if (checkSavedDraft) recordDraftCheck(receipt.files, verdict);
    return verdict;
  }
  async function continuation(remaining, completeOnly = false) {
    if (!canContinueNativeDelivery(policy, entry) || remaining < 1) return null;
    const state = physicalState(remaining);
    if (state) {
      if (state.remainingPhysicalRequests === 0) return null;
      if (state.remainingPhysicalRequests === 1) {
        if (completeOnly || (await snapshot()).status === "verified")
          return null;
        return physicalCheckpoint(state);
      }
      remaining = Math.min(remaining, state.remainingPhysicalRequests);
    }
    if (!completeOnly && finalCheckFiles) {
      const receipt = await verifyDelivery(cwd, before, {
        signal: options.signal,
      });
      if (receipt.status !== "verified") return null;
      if (sameDraft(receipt.files, finalCheckFiles)) {
        const checked =
          (refreshRejectedDraft() || (physicalBudget && checkSavedDraft)) &&
          sameDraft(receipt.files, lastFinalCheck?.files)
            ? lastFinalCheck
            : checkedCorrection;
        const issue = checked?.verdict?.issue;
        if (
          !savedTestPreflight ||
          terminalReminderIssued ||
          !issue ||
          !sameDraft(receipt.files, checked.files)
        )
          return null;
        const { candidatePreflightPrompt } =
          await import("./native-candidate-execution-preflight.js");
        if (options.signal?.aborted) return null;
        terminalReminderIssued = true;
        return {
          kind: "candidate-unresolved-at-completion",
          remainingModelTurns: remaining,
          files: receipt.files,
          issues: [issue],
          prompt: candidatePreflightPrompt(issue, feedbackOptions),
        };
      }
      const verdict = await checkFinalDraft(receipt, remaining);
      if (!verdict?.issue || options.signal?.aborted) return null;
      const { candidatePreflightPrompt } =
        await import("./native-candidate-execution-preflight.js");
      return {
        kind: "candidate-unresolved-at-completion",
        remainingModelTurns: remaining,
        files: receipt.files,
        issues: [verdict.issue],
        prompt: candidatePreflightPrompt(verdict.issue, feedbackOptions),
      };
    }
    // A placeholder reminder uses the one unchanged-file continuation. It
    // does not check a draft. On v8 the next verified save is still eligible.
    const afterPlaceholder =
      physicalBudget &&
      checkSavedDraft &&
      continuationKind === "unchanged-delivery-continuation";
    if (continuationKind && !afterPlaceholder) {
      if (
        completeOnly ||
        !checkSavedDraft ||
        !repairLocation ||
        (terminalReminderIssued && !physicalBudget) ||
        correctionChecked
      )
        return null;
      const receipt = await verifyDelivery(cwd, before, {
        signal: options.signal,
      });
      if (receipt.status !== "verified") return null;
      // A reminder about the original rejection may have prompted the
      // first edit. Check those new bytes even on immediate completion.
      if (terminalReminderIssued && !candidateChanged(receipt.files))
        return null;
      // A model may finish immediately after an edit, or after reading the
      // unchanged rejected draft. Bind either reminder to the current bytes.
      const issue = candidateChanged(receipt.files)
        ? (await checkCorrection(receipt))?.issue
        : repairLocation;
      if (!issue || options.signal?.aborted) return null;
      terminalReminderIssued = true;
      return {
        kind: "candidate-unresolved-at-completion",
        remainingModelTurns: remaining,
        ...(state && { files: receipt.files }),
        issues: [issue],
        prompt: `The saved candidate still has this preflight failure: ${JSON.stringify(issue)}. Use its public source and fixture to correct the cause if established. If it remains unresolved, explain the failing case in your final response. Independent acceptance is pending.`,
      };
    }
    const receipt = await verifyDelivery(cwd, before, {
      signal: options.signal,
    });
    if ((completeOnly || afterPlaceholder) && receipt.status !== "verified")
      return null;
    const firstPass = policy !== NATIVE_DELIVERY_RECOVERY_POLICY;
    const pending = receipt.files.filter(
      ({ status }) => status === "unchanged",
    );
    if (!pending.length) {
      if (!usesCandidateStaticPreflight(policy)) return null;
      // A read-only turn after a save can revisit the same warning. It is
      // not a completion attempt and must not spend the one continuation
      // needed to check the edited draft. A real completion still checks it.
      if (
        completeOnly &&
        physicalBudget &&
        sameDraft(receipt.files, staticWarningFiles)
      )
        return null;
      const inspection = await inspectDraft(receipt.files);
      const { issues } = inspection;
      if (options.signal?.aborted) return null;
      if (!issues.length) {
        if (
          !executionPreflight ||
          executionRequested ||
          receipt.status !== "verified"
        )
          return null;
        const {
          CANDIDATE_PREFLIGHT_CONTINUATION,
          candidatePreflightPrompt,
          requestCandidateVerdict,
        } = await import("./native-candidate-execution-preflight.js");
        executionRequested = true;
        const verdict = await requestCandidateVerdict(
          preflightDirectory,
          receipt.files,
          options.signal,
        );
        const issue = verdict?.issue;
        if (
          (!issue && !(checkSavedDraft && verdict?.passed)) ||
          options.signal?.aborted
        )
          return null;
        const current = await verifyDelivery(cwd, before, {
          signal: options.signal,
        });
        if (
          current.status !== "verified" ||
          current.files.some(
            (file, index) => file.digest !== receipt.files[index].digest,
          )
        )
          return null;
        if (!issue) {
          recordDraftCheck(current.files, verdict);
          return null;
        }
        rejectedFiles = current.files.filter(
          (file) =>
            issue.code === "CANDIDATE_BEHAVIOR_NOT_DETECTED" ||
            file.path === issue.path,
        );
        if (physicalBudget) failedDraft = current.files;
        repairIssuedWithTurns = remaining;
        repairLocation = issue;
        continuationKind = CANDIDATE_PREFLIGHT_CONTINUATION;
        return {
          kind: continuationKind,
          attempt: 1,
          remainingModelTurns: remaining,
          files: receipt.files,
          issues: [issue],
          prompt:
            candidatePreflightPrompt(issue, feedbackOptions) +
            (earlyPreflight
              ? " Save a confirmed repair before the last model turn so the operator can check the revised files. Reserve the last turn for a truthful summary."
              : ""),
        };
      }
      continuationKind = "candidate-static-preflight-continuation";
      return {
        kind: continuationKind,
        attempt: 1,
        remainingModelTurns: remaining,
        files: receipt.files,
        ...inspection,
        prompt: `Static readback found potential syntax, declaration, or test loading issues in the expected test files: ${JSON.stringify(issues)}. For vitest-commonjs-require, use an ESM import or dynamic import of Vitest. Check the indicated lines and correct confirmed issues using the existing tools and write scope, then finish this same task. Tests have not run.`,
      };
    }
    continuationKind = "unchanged-delivery-continuation";
    return {
      kind: continuationKind,
      attempt: 1,
      remainingModelTurns: remaining,
      files: receipt.files,
      prompt: firstPass
        ? `Delivery check found these expected files unchanged: ${JSON.stringify(pending.map(({ path }) => path))}. Continue this same task once within the remaining budget. Check the current tool definitions, even if an earlier response reported missing tools. Save the first supported change now using the authorized file tools. If an operation is blocked, identify the specific missing capability or denial. Report incomplete work and checks you did not run.`
        : "The expected deliverable still has unchanged placeholder content. Continue this same task once within the remaining budget. Inspect the read-only implementation as needed, write the expected files, then give your final response. Do not claim tests ran or weaken the task requirements.",
    };
  }
  async function checkFinalDelivery(remaining) {
    const next = await continuation(remaining);
    if (next || remaining < 1) return next;
    if (physicalState(remaining)?.remainingPhysicalRequests === 0) return null;
    // A model can stop twice well before exhaustion without writing a file.
    // Report this separately from exhaustion, without inventing more work.
    const receipt = await snapshot();
    if (receipt.status !== "verified")
      throw Object.assign(new Error(DELIVERY_UNVERIFIED_MESSAGE), {
        code: DELIVERY_UNVERIFIED,
        files: receipt.files,
      });
    return null;
  }
  return {
    policy,
    before,
    takeImportChecks: () => importChecks.splice(0),
    ...(physicalBudget && {
      observeBudget,
      physicalState,
      takePassedDraft() {
        const files = passedDraft;
        passedDraft = undefined;
        return files;
      },
      async matchesDraft(files, importCoverage) {
        if (importCoverage?.length) {
          const { refreshImportCoverage } =
            await import("./candidate-module-exports.js");
          if (!(await refreshImportCoverage(importCoverage, checkExports)))
            return false;
        }
        const current = await snapshot();
        return current.status === "verified" && sameDraft(current.files, files);
      },
    }),
    get correctionPending() {
      return Boolean(rejectedFiles?.length);
    },
    shouldCheckEarlyCorrection(remaining, consecutiveReadOnlyRounds) {
      if (remaining === 2 && refreshRejectedDraft()) return true;
      if (
        canRefreshDuringReview(remaining) &&
        (remaining === 6 || consecutiveReadOnlyRounds === 2)
      )
        return true;
      return (
        earlyPreflight &&
        rejectedFiles?.length > 0 &&
        !correctionChecked &&
        ((remaining === 4 && consecutiveReadOnlyRounds >= 2) ||
          (checkSavedDraft && remaining > 4 && consecutiveReadOnlyRounds === 2))
      );
    },
    checkCorrection,
    async checkpoint(
      remaining,
      consecutiveReadOnlyRounds,
      hasFileContentChanges = false,
    ) {
      const state = physicalState(remaining);
      if (state) {
        remaining = Math.min(remaining, state.remainingPhysicalRequests);
        if (state.remainingPhysicalRequests <= 1)
          return physicalCheckpoint(state);
      }
      if (
        savedTestPreflight &&
        hasFileContentChanges &&
        remaining > 1 &&
        consecutiveReadOnlyRounds === 0
      ) {
        const receipt = await verifyDelivery(cwd, before, {
          signal: options.signal,
        });
        if (
          receipt.status === "verified" &&
          !sameDraft(receipt.files, staticCheckFiles)
        ) {
          const inspection = await inspectDraft(receipt.files);
          const { issues } = inspection;
          if (options.signal?.aborted) return null;
          staticCheckFiles = receipt.files;
          staticWarningFiles = issues.length ? receipt.files : undefined;
          if (issues.length) {
            return {
              kind: "candidate-static-preflight-checkpoint",
              remainingModelTurns: remaining,
              files: receipt.files,
              ...inspection,
              prompt: `Static readback of the saved candidate found ${JSON.stringify(issues)}. Check the indicated declarations and imports in the saved files, repair confirmed issues, and read back the edit before completing this task. Tests have not run.`,
            };
          }
        }
      }
      if (
        !physicalBudget &&
        rejectedFiles?.length > 0 &&
        (remaining === 2 || (earlyPreflight && remaining === 4)) &&
        repairIssuedWithTurns - remaining >= 2 &&
        consecutiveReadOnlyRounds >= 2
      ) {
        const current = await verifyDelivery(cwd, before, {
          signal: options.signal,
        });
        if (current.status === "verified" && !candidateChanged(current.files)) {
          const beforeFinalTurn = earlyPreflight && remaining === 2;
          return {
            kind: beforeFinalTurn
              ? "candidate-repair-before-final"
              : "candidate-repair-focus",
            remainingModelTurns: remaining,
            prompt: beforeFinalTurn
              ? `The diagnosed candidate is still unchanged. Diagnostic: ${JSON.stringify(repairLocation)}. Use the retained evidence to save a confirmed repair this turn so the operator can check it before your final response. Reading and discovery are paused for this request. If the repair is unresolved, report it accurately.`
              : `The diagnosed candidate has not changed after two read-only turns. Diagnostic: ${JSON.stringify(repairLocation)}. Use the retained source evidence and targeted file reads to correct the confirmed issue now. Broad searches and directory listings are paused for this request. If the repair is unresolved, report it accurately.`,
          };
        }
      }
      const saved = hasFileContentChanges && consecutiveReadOnlyRounds === 0;
      if (
        continuationKind &&
        continuationKind !== "unchanged-delivery-continuation"
      )
        return state
          ? physicalCheckpoint(state, consecutiveReadOnlyRounds, saved)
          : null;
      // Leave time for a repair, and catch a draft saved after the first check.
      if (
        usesCandidateExecutionPreflight(policy) &&
        (remaining === 4 ||
          remaining === 2 ||
          (earlyPreflight && remaining === 6) ||
          (checkSavedDraft &&
            hasFileContentChanges &&
            !executionRequested &&
            (remaining > 6 || (state && saved))))
      ) {
        const repair = await continuation(remaining, true);
        if (repair) return repair;
      }
      return state
        ? physicalCheckpoint(state, consecutiveReadOnlyRounds, saved)
        : deliveryCheckpoint(remaining, consecutiveReadOnlyRounds);
    },
    continuation: physicalBudget ? checkFinalDelivery : continuation,
  };
}
