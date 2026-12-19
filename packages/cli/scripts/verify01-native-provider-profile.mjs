import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DIAGNOSTIC } from "./verify01-volcengine-task-diagnostic.mjs";
import { prereleasePackageBinding } from "./verify01-prerelease-package-set.mjs";
import {
  createVolcengineDiagnosticBroker,
  volcengineBudgetRetryPolicy,
} from "./verify01-volcengine-diagnostic-broker.mjs";
import {
  OPENAI_BROKER,
  createOpenAiDiagnosticBroker,
} from "./verify01-openai-diagnostic-broker.mjs";
import {
  lkDiagnosticPolicy,
  createLkDiagnosticBroker,
} from "./verify01-lk-diagnostic-broker.mjs";
import { LK_VERIFIED_REPAIR_POLICY } from "./verify01-lk-followup.mjs";
import { nativeExecutionBudgets } from "./verify01-native-execution-budgets.mjs";
import { runtimeRepairBinding } from "./verify01-volcengine-historical-retry.mjs";
import { assertNativeRevisionProvider } from "./verify01-project-revision.mjs";

/** Operator selection only; existing Volcengine cohorts retain their policy. */
export function nativeProviderProfile(
  provider = DIAGNOSTIC.provider,
  { budgets } = {},
) {
  assert.ok(
    ["volcengine", "openai", "lk"].includes(provider),
    "unsupported diagnostic provider",
  );
  if (provider === "lk") {
    const policy = lkDiagnosticPolicy(budgets);
    return Object.freeze({
      provider,
      runtimeProvider: "custom",
      cohortKind: "lk-native-diagnostic",
      model: policy.model,
      keyEnvironment: "CC_API_KEY",
      policy,
      createBroker: createLkDiagnosticBroker,
      defaultThinkingPreserved: true,
    });
  }
  return provider === "openai"
    ? Object.freeze({
        provider,
        model: OPENAI_BROKER.model,
        keyEnvironment: "OPENAI_API_KEY",
        policy: OPENAI_BROKER,
        createBroker: createOpenAiDiagnosticBroker,
        defaultThinkingPreserved: true,
      })
    : Object.freeze({
        provider,
        model: DIAGNOSTIC.model,
        keyEnvironment: "VOLCENGINE_API_KEY",
        policy: volcengineBudgetRetryPolicy(budgets),
        createBroker:
          budgets?.modelTurns === 40
            ? (options) =>
                createVolcengineDiagnosticBroker({
                  ...options,
                  executionBudgets: budgets,
                  maximumRequestsPerTask: budgets.physicalRequests,
                })
            : createVolcengineDiagnosticBroker,
        defaultThinkingPreserved: false,
      });
}

export function assertNativePrereleaseProject(
  candidate,
  {
    provider,
    projectCommit,
    planDigest,
    revisionBinding,
    runtimeRepair,
    sampleIds,
  },
) {
  if (!candidate) return;
  const comparison = candidate.comparisonProject;
  if (comparison) {
    assert.equal(provider, "lk");
    assert.ok(!runtimeRepair, "conflicting candidate comparison and repair");
    assert.equal(
      revisionBinding?.schema,
      "chainlesschain.verify01-project-revision/v2",
    );
  }
  if (runtimeRepair) return;
  if (provider === "lk") {
    if (
      revisionBinding?.schema === "chainlesschain.verify01-project-revision/v2"
    ) {
      assertNativeRevisionProvider(revisionBinding, provider);
      assert.equal(
        revisionBinding.parentProjectCommit,
        DIAGNOSTIC.projectCommit,
      );
      assert.equal(revisionBinding.parentPlanDigest, DIAGNOSTIC.planDigest);
      assert.equal(revisionBinding.projectCommit, projectCommit);
      const allowed = revisionBinding.selectedSampleIds;
      assert.ok(Array.isArray(allowed) && allowed.length > 0);
      assert.equal(new Set(allowed).size, allowed.length);
      if (comparison) {
        // Keep the previously scored project and plan fixed when comparing packages.
        assert.equal(comparison.commit, projectCommit);
        assert.equal(comparison.planDigest, planDigest);
        assert.equal(
          allowed.length,
          45,
          "comparison requires all 45 bound samples",
        );
      } else {
        assert.equal(
          candidate.sourceCommit,
          projectCommit,
          "candidate engine and repaired project source must match",
        );
      }
      if (sampleIds === undefined) {
        assert.equal(
          allowed.length,
          45,
          "full LK candidate round requires all 45 bound samples",
        );
      } else {
        assert.ok(Array.isArray(sampleIds) && sampleIds.length > 0);
        assert.equal(new Set(sampleIds).size, sampleIds.length);
        assert.ok(
          sampleIds.every((id) => allowed.includes(id)),
          "candidate sample selection is outside the repaired-source cohort",
        );
      }
      return;
    }
    assert.equal(revisionBinding, null);
    assert.equal(projectCommit, DIAGNOSTIC.projectCommit);
    assert.ok(sampleIds?.length, "LK prerelease requires explicit samples");
    return;
  }
  assert.ok(
    revisionBinding,
    "candidate generation requires an explicit repaired project",
  );
  assert.equal(
    candidate.sourceCommit,
    projectCommit,
    "candidate engine and repaired project source must match",
  );
  assert.equal(provider, "openai");
}

export function assertNativeMacosSubstitutePackageSet(
  candidate,
  manifest,
  { projectCommit, planDigest },
) {
  assert.ok(
    candidate
      ? candidate.sourceCommit === projectCommit ||
          (candidate.comparisonProject?.commit === projectCommit &&
            candidate.comparisonProject.planDigest === planDigest)
      : manifest?.expectedPublicArtifacts,
    "macOS substitution requires pinned public packages or LK candidate packages bound to this project and plan",
  );
}

/** Validate a new provider cohort before its deliveries reach acceptance. */
export function assertNativeProviderIdentity(
  summary,
  provider,
  sourceSha,
  packageBinding,
  projectIdentity,
) {
  const manifest = packageBinding?.bytes
    ? JSON.parse(packageBinding.bytes.toString("utf8"))
    : null;
  if (summary.verifiedRepair !== undefined) {
    assert.equal(summary.verifiedRepair, true);
    assert.equal(manifest?.lkFollowup?.promptPolicy, LK_VERIFIED_REPAIR_POLICY);
  }
  if (summary.repairRound !== undefined) {
    assert.ok([2, 3].includes(summary.repairRound));
    assert.equal(summary.verifiedRepair, true);
    assert.ok(
      summary.repairRound <= manifest?.lkFollowup?.maxCandidateCorrections,
      "correction round outside the selected profile",
    );
  }
  const budgets = nativeExecutionBudgets(manifest, provider);
  const profile = nativeProviderProfile(provider, { budgets });
  if (
    manifest?.volcengineBudgetRetry ||
    manifest?.volcengineFullRound ||
    manifest?.volcengineGenerationRecovery ||
    manifest?.lkFollowup
  )
    assert.deepEqual(summary.executionBudgets, budgets);
  const hash = (value) =>
    `sha256:${createHash("sha256").update(value).digest("hex")}`;
  assert.match(sourceSha, /^[a-f0-9]{40}$/u);
  assert.equal(summary.executionSourceCommit, sourceSha);
  const revision = projectIdentity?.revisionBinding ?? null;
  const runtimeRepair = runtimeRepairBinding(manifest, {
    provider,
    projectCommit: projectIdentity?.projectCommit,
    revisionBinding: revision,
  });
  assert.deepEqual(summary.runtimeRepair ?? null, runtimeRepair);
  assert.deepEqual(summary.projectRevision ?? null, revision);
  if (projectIdentity) {
    assert.equal(summary.projectCommit, projectIdentity.projectCommit);
    assert.equal(summary.planDigest, projectIdentity.planDigest);
  }
  assertNativeRevisionProvider(revision, provider);
  assert.equal(
    summary.cohortKind,
    runtimeRepair
      ? "volcengine-runtime-repair-frozen-project"
      : revision
        ? "repaired-source-followup"
        : (profile.cohortKind ??
          (provider === "openai"
            ? "new-openai-provider-diagnostic"
            : "volcengine-native-diagnostic")),
  );
  assert.deepEqual(summary.modelTransport, {
    provider: profile.provider,
    ...(profile.runtimeProvider
      ? { runtimeProvider: profile.runtimeProvider }
      : {}),
    model: profile.model,
    endpoint: profile.policy.endpoint,
    policyDigest: hash(JSON.stringify(profile.policy)),
    defaultThinkingPreserved: profile.defaultThinkingPreserved,
    formalSample: false,
  });
  if (packageBinding) {
    assert.deepEqual(summary.versions, packageBinding.versions);
    assert.equal(summary.packageSetDigest, packageBinding.packageSetDigest);
    const candidate = packageBinding.bytes
      ? prereleasePackageBinding(
          JSON.parse(packageBinding.bytes.toString("utf8")),
        )
      : null;
    assert.deepEqual(summary.prepublication ?? null, candidate);
    assertNativePrereleaseProject(candidate, {
      provider,
      projectCommit: projectIdentity?.projectCommit,
      planDigest: projectIdentity?.planDigest,
      revisionBinding: revision,
      runtimeRepair,
      sampleIds:
        summary.selectionScope === "operator-subset"
          ? summary.selectedSampleIds
          : undefined,
    });
  }
  assert.equal(
    summary.executionIdentityDigest,
    hash(
      JSON.stringify({
        sourceSha,
        taskPlanDigest: summary.planDigest,
        ...(summary.verifiedRepair === true ? { verifiedRepair: true } : {}),
        ...(summary.repairRound > 1
          ? { repairRound: summary.repairRound }
          : {}),
        versions: summary.versions,
        packageSetDigest: summary.packageSetDigest || null,
        modelTransport: summary.modelTransport,
      }),
    ),
  );
  return summary.executionIdentityDigest;
}
