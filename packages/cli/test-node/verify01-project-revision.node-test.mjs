import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  loadNativeProjectRevision,
  nativeProjectArchivePaths,
  assertNativeRevisionProvider,
  assertNativeTaskEditionPair,
  NATIVE_TASK_EDITION_2,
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
} from "../scripts/verify01-project-revision.mjs";
import {
  createLkProjectRevision,
  lkFollowupGuidance,
  LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY,
} from "../scripts/verify01-lk-followup.mjs";
import {
  nativeTaskPrompt,
  selectNativeSamples,
  validateNativeProjectSelection,
} from "../scripts/verify01-native-task-campaign.mjs";
import {
  reviewSpecsForTaskEdition,
  VERIFY01_REVIEW_SPECS,
} from "../scripts/verify01-review-specs.mjs";
import {
  applyReviewMutation,
  checkRunbookContent,
  verifyDocument,
} from "../scripts/verify01-review-runtime.mjs";
import { outcomeDigest } from "../src/lib/eval/outcomes.js";
import { validateVerify01Bundle } from "../src/lib/eval/verify01-contracts.js";
import { prereleasePackageBinding } from "../scripts/verify01-prerelease-package-set.mjs";
import { assertNativePrereleaseProject } from "../scripts/verify01-native-provider-profile.mjs";
import { substitutedCampaignCells } from "../scripts/verify01-native-acceptance-report.mjs";

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const baseProjectCommit = "a".repeat(40);
const basePlanDigest = `sha256:${"b".repeat(64)}`;
const plan = {
  commitSha: baseProjectCommit,
  samples: [
    {
      id: "verify-08",
      taskId: "verify-08",
      stratum: "darwin-vscode-volcengine",
      costBudget: 2,
    },
    {
      id: "first-run-darwin-vscode",
      taskId: "verify-08",
      kind: "first-run",
      timeBudgetMs: 1000,
    },
    { id: "verify-13", taskId: "verify-13", stratum: "linux-cli-volcengine" },
  ],
};
const catalog = {
  projectCommit: baseProjectCommit,
  tasks: ["verify-08", "verify-13"].map((id) => ({
    id,
    prompt: `Unchanged ${id}`,
    sourcePaths: [`src/${id}.js`],
    expectedFiles: [`packages/cli/__tests__/${id}.test.js`],
    mutants: [{ name: "unchanged", find: "guard", replace: "false" }],
  })),
};
const manifest = () => ({
  schema: "chainlesschain.verify01-project-revision/v1",
  cohortId: "repaired-source-followup-137",
  parentProjectCommit: baseProjectCommit,
  parentPlanDigest: basePlanDigest,
  projectCommit: "c".repeat(40),
  selectedSampleIds: ["verify-08", "first-run-darwin-vscode"],
  taskDeliverables: {
    "verify-08": ["packages/cli/__tests__/repair137-verify-08.test.js"],
  },
  reason: "Independent follow-up on repaired source; frozen results unchanged.",
});
const options = { plan, catalog, baseProjectCommit, basePlanDigest };
function fixture(t) {
  const root = fs.mkdtempSync(path.join(repository, ".revision-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "revision.json");
  const relative = path.relative(repository, file).split(path.sep).join("/");
  return {
    root,
    file,
    relative,
    load(value = manifest()) {
      fs.writeFileSync(
        file,
        typeof value === "string" ? value : JSON.stringify(value),
      );
      return loadNativeProjectRevision({ ...options, revisionFile: relative });
    },
  };
}

test("no explicit revision preserves the frozen inputs and identity", () => {
  const result = loadNativeProjectRevision(options);
  assert.equal(result.plan, plan);
  assert.equal(result.catalog, catalog);
  assert.equal(result.projectCommit, baseProjectCommit);
  assert.equal(result.planDigest, basePlanDigest);
  assert.equal(result.revisionBinding, null);
  assert.throws(() =>
    loadNativeProjectRevision({ ...options, revisionFile: "" }),
  );
});

test("LK repaired source projects all 45 fresh deliverables and excludes old failure evidence", (t) => {
  const f = fixture(t);
  const base = new URL(
    "../../../docs/research/cli/verify01-plan-2026-10-13-volcengine/",
    import.meta.url,
  );
  const read = (name) => JSON.parse(fs.readFileSync(new URL(name, base)));
  const original = {
    plan: read("plan.json"),
    catalog: read("tasks.json"),
    bindings: read("comparison-bindings.json"),
  };
  const revision = createLkProjectRevision(
    "c".repeat(40),
    original.plan,
    original.catalog,
    null,
  );
  fs.writeFileSync(f.file, JSON.stringify(revision));
  const result = loadNativeProjectRevision({
    ...original,
    revisionFile: f.relative,
    baseProjectCommit: original.plan.commitSha,
    basePlanDigest: outcomeDigest(original.plan),
  });
  validateVerify01Bundle({ ...result, expectedPlanDigest: result.planDigest });
  assert.equal(result.plan.samples.length, 45);
  assert.equal(result.catalog.tasks.length, 36);
  for (const task of result.catalog.tasks) {
    const parent = original.catalog.tasks.find((t) => t.id === task.id);
    assert.equal(
      path.posix.dirname(task.expectedFiles[0]),
      path.posix.dirname(parent.expectedFiles[0]),
    );
    assert.notDeepEqual(task.expectedFiles, parent.expectedFiles);
    assert.equal(task.prompt, parent.prompt);
    assert.equal(
      task.expectedFiles[0].endsWith(".md"),
      parent.expectedFiles[0].endsWith(".md"),
    );
  }
  assertNativeRevisionProvider(result.revisionBinding, "lk");
  assert.throws(() =>
    assertNativeRevisionProvider(result.revisionBinding, "openai"),
  );
  validateNativeProjectSelection(result.revisionBinding, undefined);
  validateNativeProjectSelection(result.revisionBinding, ["verify-01"]);
  assert.throws(() =>
    validateNativeProjectSelection(result.revisionBinding, ["verify-99"]),
  );
  const paths = nativeProjectArchivePaths(result.revisionBinding);
  assert.ok(paths.includes(":(exclude)VERIFY01-*"));
  assert.ok(
    paths.includes(":(exclude)packages/cli/test-node/fixtures/verify01-*"),
  );
});

test("registered task edition rebinds all 36 tasks and nine native first runs", (t) => {
  const root = "docs/research/cli";
  const read = (relative) =>
    JSON.parse(fs.readFileSync(path.join(repository, root, relative)));
  const base = "verify01-plan-2026-10-13-volcengine";
  const plan = read(`${base}/plan.json`);
  const options = {
    plan,
    catalog: read(`${base}/tasks.json`),
    bindings: read(`${base}/comparison-bindings.json`),
    baseProjectCommit: plan.commitSha,
    basePlanDigest: outcomeDigest(plan),
  };
  const revisionDir = `${root}/verify01-project-revisions`;
  const previous = loadNativeProjectRevision({
    ...options,
    revisionFile: `${revisionDir}/2026-12-12-lk-public185.json`,
  });
  assert.equal(
    previous.planDigest,
    "sha256:b2da8540eef71234f32b28c337beacfa8080574f678af0e7104ed6435ba9df2f",
  );
  assert.equal(
    outcomeDigest(previous.catalog),
    "sha256:e874d4ad5cf7d36b0e1f7449388baae06687c1c34e4b7c0615d998b5319a6330",
  );
  const registeredFile = `${revisionDir}/2026-12-12-lk-pricing-fix-task-edition-2.json`;
  const revised = loadNativeProjectRevision({
    ...options,
    revisionFile: registeredFile,
  });
  assert.deepEqual(
    createLkProjectRevision(
      revised.projectCommit,
      plan,
      options.catalog,
      NATIVE_TASK_EDITION_2,
      null,
    ),
    JSON.parse(fs.readFileSync(path.join(repository, registeredFile))),
  );
  const profile = read(
    "verify01-package-sets/2026-12-12-lk-public185-task-edition-2.json",
  );
  assertNativeTaskEditionPair(profile, revised.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(profile, previous.revisionBinding),
  );
  const legacyProfile = read(
    "verify01-package-sets/2026-12-12-lk-public185-verified-repair.json",
  );
  assertNativeTaskEditionPair(legacyProfile, previous.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(legacyProfile, revised.revisionBinding),
  );
  for (const field of [
    "projectCommit",
    "projectSelection",
    "taskEdition",
    "taskReviewDigest",
  ]) {
    const changed = structuredClone(profile);
    changed.cohort[field] = "different";
    assert.throws(() =>
      assertNativeTaskEditionPair(changed, revised.revisionBinding),
    );
  }
  const sameProject = fixture(t);
  const oldManifest = JSON.parse(
    fs.readFileSync(path.join(repository, previous.revisionBinding.path)),
  );
  fs.writeFileSync(
    sameProject.file,
    JSON.stringify({
      ...oldManifest,
      taskEdition: revised.revisionBinding.taskEdition,
      taskReviewDigest: revised.revisionBinding.taskReviewDigest,
    }),
  );
  const isolated = loadNativeProjectRevision({
    ...options,
    revisionFile: sameProject.relative,
  });
  assert.equal(isolated.projectCommit, previous.projectCommit);
  assert.notEqual(
    outcomeDigest(isolated.catalog),
    outcomeDigest(previous.catalog),
  );
  assert.notEqual(isolated.planDigest, previous.planDigest);
  for (const [i, sample] of isolated.plan.samples.entries()) {
    assert.equal(sample.id, previous.plan.samples[i].id);
    assert.notEqual(
      sample.comparisonDigest,
      previous.plan.samples[i].comparisonDigest,
    );
  }
  validateVerify01Bundle({
    ...revised,
    expectedPlanDigest: revised.planDigest,
  });
  const covered = [];
  for (const platform of ["win32", "linux", "darwin"]) {
    for (const entry of ["cli", "vscode", "jetbrains"]) {
      const samples = selectNativeSamples(revised.plan, platform, entry);
      assert.equal(samples[0].kind, "first-run");
      assert.equal(samples[0].taskId, samples[1].taskId);
      assert.notEqual(samples[0].id, samples[1].id);
      for (const sample of samples) {
        covered.push(sample.id);
        const task = revised.catalog.tasks.find(
          (task) => task.id === sample.taskId,
        );
        const spec = VERIFY01_REVIEW_SPECS.find(
          (spec) => spec.taskId === task.id,
        );
        assert.ok(task.sourcePaths.includes(spec.sourcePath), task.id);
        assert.equal(task.taskEdition, "native-maintenance-36plus9/v2");
        const prompt = nativeTaskPrompt(task, spec, sample, {
          repairedSource: true,
          followupGuidance: lkFollowupGuidance(
            profile,
            "lk",
            task.id,
            sample.kind,
          ),
        });
        assert.ok(prompt.includes(task.prompt));
        assert.ok(prompt.includes(sample.id));
        assert.ok(prompt.includes(task.expectedFiles[0]));
        assert.doesNotMatch(prompt, /最小修复实现|提交补丁和实际验证记录/);
        if (spec.doc) {
          assert.match(prompt, /Markdown/);
          assert.match(prompt, /INSUFFICIENT_EVIDENCE/);
          assert.doesNotMatch(
            prompt,
            /Vitest|mock the external|candidate tests|write.*tests/i,
          );
        } else {
          assert.match(prompt, /源码和既有测试只读/);
          assert.match(prompt, /independent Vitest regression tests/);
        }
        if (task.id === "verify-03") {
          assert.match(prompt, /Opus、Sonnet、Haiku/);
          assert.match(prompt, /虚构数字代际/);
          assert.doesNotMatch(
            prompt,
            /claude-sonnet-4-6|unknown-opus-inherits-legacy-price/,
          );
        }
      }
    }
  }
  assert.deepEqual(
    covered.sort(),
    [...revised.revisionBinding.selectedSampleIds].sort(),
  );
  assert.equal(new Set(covered).size, 45);
  assert.throws(() => {
    fs.writeFileSync(
      sameProject.file,
      JSON.stringify({
        ...oldManifest,
        taskEdition: "unexpected",
        taskReviewDigest: revised.revisionBinding.taskReviewDigest,
      }),
    );
    loadNativeProjectRevision({
      ...options,
      revisionFile: sameProject.relative,
    });
  }, /unknown task edition/);
  fs.writeFileSync(
    sameProject.file,
    JSON.stringify({
      ...oldManifest,
      taskEdition: NATIVE_TASK_EDITION_2,
      taskReviewDigest: basePlanDigest,
    }),
  );
  assert.throws(
    () =>
      loadNativeProjectRevision({
        ...options,
        revisionFile: sameProject.relative,
      }),
    /review specification digest mismatch/,
  );
});

test("each errata changes only its selected assignments and first runs and keeps both registered profiles paired", (t) => {
  const root = "docs/research/cli";
  const base = root + "/verify01-plan-2026-10-13-volcengine";
  const read = (file) =>
    JSON.parse(fs.readFileSync(path.join(repository, file)));
  const plan = read(base + "/plan.json");
  const catalog = read(base + "/tasks.json");
  const options = {
    plan,
    catalog,
    bindings: read(base + "/comparison-bindings.json"),
    baseProjectCommit: plan.commitSha,
    basePlanDigest: outcomeDigest(plan),
  };
  const rev =
    root +
    "/verify01-project-revisions/2026-12-12-lk-pricing-fix-task-edition-2";
  const initial = loadNativeProjectRevision({
    ...options,
    revisionFile: rev + ".json",
  });
  const latest = loadNativeProjectRevision({
    ...options,
    revisionFile: rev + "-errata-1.json",
  });
  const errataTwo = loadNativeProjectRevision({
    ...options,
    revisionFile: rev + "-errata-2.json",
  });
  const errataThree = loadNativeProjectRevision({
    ...options,
    revisionFile: rev + "-errata-3.json",
  });
  const errataFour = loadNativeProjectRevision({
    ...options,
    revisionFile: rev + "-errata-4.json",
  });
  const errataFive = loadNativeProjectRevision({
    ...options,
    revisionFile: rev + "-errata-5.json",
  });
  assert.equal(errataFive.revisionBinding.taskErrata, NATIVE_TASK_ERRATA_5);
  assert.equal(errataFive.projectCommit, errataFour.projectCommit);
  assert.notEqual(errataFive.planDigest, errataFour.planDigest);
  assert.equal(
    errataFive.revisionBinding.taskReviewDigest,
    errataFour.revisionBinding.taskReviewDigest,
  );
  assert.deepEqual(
    createLkProjectRevision(
      errataFive.projectCommit,
      plan,
      catalog,
      NATIVE_TASK_EDITION_2,
      NATIVE_TASK_ERRATA_5,
    ),
    read(errataFive.revisionBinding.path),
  );
  validateVerify01Bundle({
    ...errataFive,
    expectedPlanDigest: errataFive.planDigest,
  });
  const errataSix = loadNativeProjectRevision({
    ...options,
    revisionFile:
      root +
      "/verify01-project-revisions/2026-12-13-lk-task-edition-2-errata-6.json",
  });
  const previousSpecs = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_5,
  );
  const nextSpecs = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_6,
  );
  assert.equal(errataSix.revisionBinding.taskErrata, NATIVE_TASK_ERRATA_6);
  assert.equal(errataSix.projectCommit, errataFive.projectCommit);
  assert.notEqual(errataSix.planDigest, errataFive.planDigest);
  assert.equal(
    errataFive.revisionBinding.taskReviewDigest,
    outcomeDigest(previousSpecs),
  );
  assert.equal(
    outcomeDigest(previousSpecs),
    "sha256:72227639f51ce6c6c8a49251f72108becde5965349b1cf139d5f0a0a424b20c7",
  );
  assert.equal(
    errataSix.revisionBinding.taskReviewDigest,
    outcomeDigest(nextSpecs),
  );
  assert.deepEqual(
    nextSpecs
      .filter(
        (spec, i) => outcomeDigest(spec) !== outcomeDigest(previousSpecs[i]),
      )
      .map(({ taskId }) => taskId),
    ["verify-05", "verify-08", "verify-11"],
  );
  for (const [i, spec] of nextSpecs.entries()) {
    assert.deepEqual(
      spec.mutants.slice(0, previousSpecs[i].mutants.length),
      previousSpecs[i].mutants,
    );
  }
  assert.deepEqual(
    createLkProjectRevision(errataSix.projectCommit, plan, catalog),
    read(errataSix.revisionBinding.path),
  );
  validateVerify01Bundle({
    ...errataSix,
    expectedPlanDigest: errataSix.planDigest,
  });
  const errataSeven = loadNativeProjectRevision({
    ...options,
    revisionFile:
      root +
      "/verify01-project-revisions/2026-12-13-lk-task-edition-2-errata-7.json",
  });
  assert.equal(errataSeven.revisionBinding.taskErrata, NATIVE_TASK_ERRATA_7);
  assert.equal(errataSeven.projectCommit, errataSix.projectCommit);
  assert.notEqual(errataSeven.planDigest, errataSix.planDigest);
  const allocation = ({ plan: { samples } }) =>
    samples.map(({ id, kind, taskId, stratum, costBudget, timeBudgetMs }) => ({
      id,
      kind,
      taskId,
      stratum,
      costBudget,
      timeBudgetMs,
    }));
  assert.deepEqual(allocation(errataSeven), allocation(errataSix));
  validateVerify01Bundle({
    ...errataSeven,
    expectedPlanDigest: errataSeven.planDigest,
  });
  const seventhManifest = read(
    root +
      "/verify01-package-sets/2026-12-13-lk-release186-task-edition-2-errata-7-v7.json",
  );
  const seventhPackages = prereleasePackageBinding(seventhManifest);
  assertNativeTaskEditionPair(seventhManifest, errataSeven.revisionBinding);
  assertNativePrereleaseProject(seventhPackages, {
    ...errataSeven,
    provider: "lk",
  });
  assert.throws(() =>
    assertNativePrereleaseProject(seventhPackages, {
      ...errataSix,
      provider: "lk",
    }),
  );
  assert.equal(
    errataSeven.revisionBinding.taskReviewDigest,
    errataSix.revisionBinding.taskReviewDigest,
  );
  assert.deepEqual(
    errataSeven.catalog.tasks
      .filter(
        (task, i) =>
          outcomeDigest(task) !== outcomeDigest(errataSix.catalog.tasks[i]),
      )
      .map(({ id }) => id),
    ["verify-06", "verify-09"],
  );
  const routingTask = errataSeven.catalog.tasks.find(
    ({ id }) => id === "verify-06",
  );
  const routingSpec = nextSpecs.find(({ taskId }) => taskId === routingTask.id);
  for (const id of ["verify-06", "first-run-linux-jetbrains"]) {
    const sample = errataSeven.plan.samples.find(
      ({ id: sampleId }) => sampleId === id,
    );
    assert.equal(sample.taskId, routingTask.id);
    const prompt = nativeTaskPrompt(routingTask, routingSpec, sample);
    assert.match(prompt, /使用两个独立配置/u);
    assert.match(prompt, /按 agent-router\.js 中已注册的类型/u);
    assert.match(prompt, /packages\/cli\/src\/lib\/agent-router\.js/u);
  }
  const authorityTask = errataSeven.catalog.tasks.find(
    ({ id }) => id === "verify-09",
  );
  const authoritySpec = nextSpecs.find(
    ({ taskId }) => taskId === authorityTask.id,
  );
  for (const id of ["verify-09", "first-run-darwin-jetbrains"]) {
    const sample = errataSeven.plan.samples.find(
      ({ id: sampleId }) => sampleId === id,
    );
    assert.equal(sample.taskId, authorityTask.id);
    const prompt = nativeTaskPrompt(authorityTask, authoritySpec, sample);
    assert.match(prompt, /从另一份实际权威历史重新生成匹配记录/u);
    assert.match(
      prompt,
      /仅让两个投影对象的来源摘要相同，不能建立新的权威来源/u,
    );
  }
  const unattended = loadNativeProjectRevision({
    ...options,
    revisionFile:
      root +
      "/verify01-project-revisions/2026-12-14-lk-task-edition-2-errata-8.json",
  });
  const unattendedProfile = read(
    root +
      "/verify01-package-sets/2026-12-14-lk-public185-task-edition-2-errata-8.json",
  );
  assertNativeTaskEditionPair(unattendedProfile, unattended.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(unattendedProfile, errataSeven.revisionBinding),
  );
  assert.notEqual(unattended.planDigest, errataSeven.planDigest);
  assert.deepEqual(allocation(unattended), allocation(errataSeven));
  assert.equal(unattended.revisionBinding.taskErrata, NATIVE_TASK_ERRATA_8);
  validateVerify01Bundle({
    ...unattended,
    expectedPlanDigest: unattended.planDigest,
  });
  const unattendedSpecs = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_8,
  );
  assert.deepEqual(
    unattendedSpecs,
    reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, NATIVE_TASK_ERRATA_7),
  );
  for (const sample of unattended.plan.samples) {
    const task = unattended.catalog.tasks.find(
      ({ id }) => id === sample.taskId,
    );
    const spec = unattendedSpecs.find(({ taskId }) => taskId === task.id);
    const prompt = nativeTaskPrompt(task, spec, sample, {
      repairedSource: true,
      verifiedRepairPolicy: true,
      maxCandidateCorrections: 2,
      modelTurns: unattendedProfile.lkFollowup.budgets.modelTurns,
      followupGuidance: lkFollowupGuidance(
        unattendedProfile,
        "lk",
        task.id,
        sample.kind,
      ),
    });
    assert.match(prompt, /收到任务后直接执行/u, sample.id);
    assert.match(
      prompt,
      /Execute the next authorized step yourself/u,
      sample.id,
    );
    assert.doesNotMatch(
      prompt,
      /previous candidate|^You have \d+ model turns/mu,
    );
    if (!spec.doc)
      assert.match(
        prompt,
        /each after a failed check of the immediately preceding delivery/u,
      );
  }
  const profileNine = read(
    root +
      "/verify01-package-sets/2026-12-15-lk-public188-task-edition-2-errata-9.json",
  );
  const errataNine = loadNativeProjectRevision({
    ...options,
    revisionFile: profileNine.cohort.projectSelection,
  });
  assert.equal(errataNine.revisionBinding.taskErrata, NATIVE_TASK_ERRATA_9);
  assertNativeTaskEditionPair(profileNine, errataNine.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(profileNine, unattended.revisionBinding),
  );
  assert.notEqual(errataNine.planDigest, unattended.planDigest);
  assert.deepEqual(allocation(errataNine), allocation(unattended));
  assert.deepEqual(
    reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, NATIVE_TASK_ERRATA_9),
    unattendedSpecs,
  );
  validateVerify01Bundle({
    ...errataNine,
    expectedPlanDigest: errataNine.planDigest,
  });
  const revisedQuestions = errataNine.catalog.tasks.filter(
    (task, index) => task.prompt !== unattended.catalog.tasks[index].prompt,
  );
  assert.deepEqual(
    revisedQuestions.map(({ id }) => id),
    ["verify-03", "verify-10", "verify-11"],
  );
  assert.match(revisedQuestions[1].prompt, /第一次分页读取时已经取代旧状态/u);
  assert.match(revisedQuestions[2].prompt, /跨会话恢复被拒绝/u);
  const pricingTask = errataNine.catalog.tasks.find(
    ({ id }) => id === "verify-03",
  );
  const pricingSpec = unattendedSpecs.find(
    ({ taskId }) => taskId === pricingTask.id,
  );
  for (const id of ["verify-03", "first-run-win32-jetbrains"]) {
    const sample = errataNine.plan.samples.find((s) => s.id === id);
    assert.equal(sample.taskId, pricingTask.id);
    const prompt = nativeTaskPrompt(pricingTask, pricingSpec, sample, {
      followupGuidance: lkFollowupGuidance(
        profileNine,
        "lk",
        pricingTask.id,
        sample.kind,
      ),
    });
    assert.match(prompt, /完整 ID 自带 pricing/u);
    assert.match(prompt, /最后一个斜杠之后的模型名须属于第三方家族/u);
    assert.match(prompt, /收到任务后直接执行/u);
  }
  assert.equal(
    errataNine.planDigest,
    "sha256:f754962d094544aab094814e0f6cde1ebb17049289f8081d3d9001830ea33c5a",
  );
  const profileTen = read(
    root +
      "/verify01-package-sets/2026-12-15-lk-public188-task-edition-2-errata-10.json",
  );
  const errataTen = loadNativeProjectRevision({
    ...options,
    revisionFile: profileTen.cohort.projectSelection,
  });
  assert.equal(errataTen.revisionBinding.taskErrata, NATIVE_TASK_ERRATA_10);
  assertNativeTaskEditionPair(profileTen, errataTen.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(profileNine, errataTen.revisionBinding),
  );
  assert.notEqual(errataTen.planDigest, errataNine.planDigest);
  assert.deepEqual(allocation(errataTen), allocation(errataNine));
  assert.deepEqual(
    profileTen.expectedPublicArtifacts,
    profileNine.expectedPublicArtifacts,
  );
  assert.deepEqual(profileTen.lkFollowup, profileNine.lkFollowup);
  const specsTen = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_10,
  );
  assert.deepEqual(specsTen, unattendedSpecs);
  validateVerify01Bundle({
    ...errataTen,
    expectedPlanDigest: errataTen.planDigest,
  });
  const changedTen = errataTen.catalog.tasks.filter(
    (task, index) => task.prompt !== errataNine.catalog.tasks[index].prompt,
  );
  assert.deepEqual(
    changedTen.map(({ id }) => id),
    ["verify-03", "verify-11", "verify-19"],
  );
  for (const [id, pattern] of [
    ["verify-03", /每百万令牌费率.*totalCost/u],
    ["first-run-win32-jetbrains", /每百万令牌费率.*totalCost/u],
    ["verify-11", /按实际 sessionId.*path 字段/u],
    ["verify-19", /审批回调返回后检查 options\.signal/u],
  ]) {
    const sample = errataTen.plan.samples.find((s) => s.id === id);
    const task = errataTen.catalog.tasks.find((t) => t.id === sample.taskId);
    const spec = specsTen.find((s) => s.taskId === task.id);
    const prompt = nativeTaskPrompt(task, spec, sample, {
      followupGuidance: lkFollowupGuidance(
        profileTen,
        "lk",
        task.id,
        sample.kind,
      ),
    });
    assert.match(prompt, pattern, id);
  }
  assert.equal(
    errataTen.planDigest,
    "sha256:154a8883b9b93dfcd14d627d68860286e4eb5a1b73ffb2d6d389c11768470843",
  );
  const revisionEleven =
    root +
    "/verify01-project-revisions/2026-12-15-lk-task-edition-2-errata-11.json";
  const errataEleven = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionEleven,
  });
  assert.equal(errataEleven.revisionBinding.taskErrata, NATIVE_TASK_ERRATA_11);
  assert.deepEqual(allocation(errataEleven), allocation(errataTen));
  assert.deepEqual(
    reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, NATIVE_TASK_ERRATA_11),
    specsTen,
  );
  assert.deepEqual(
    errataEleven.catalog.tasks
      .filter(
        (task, index) => task.prompt !== errataTen.catalog.tasks[index].prompt,
      )
      .map(({ id }) => id),
    ["verify-03", "verify-07", "verify-09"],
  );
  const profileEleven = {
    ...profileTen,
    cohort: {
      ...profileTen.cohort,
      taskErrata: NATIVE_TASK_ERRATA_11,
    },
  };
  validateVerify01Bundle({
    ...errataEleven,
    expectedPlanDigest: errataEleven.planDigest,
  });
  for (const [id, pattern] of [
    ["verify-03", /\.\.\/src\/lib\/.*estimateCost\(\{/u],
    ["first-run-win32-jetbrains", /\.\.\/src\/lib\/.*estimateCost\(\{/u],
    ["verify-07", /before.*拼在前面.*after.*拼在后面/u],
    ["verify-09", /compact 原地.*branchPrefix/u],
    ["first-run-darwin-jetbrains", /compact 原地.*branchPrefix/u],
    [
      "first-run-linux-jetbrains",
      /agentRouter dependency.*task-scoped ingress/u,
    ],
  ]) {
    const sample = errataEleven.plan.samples.find((s) => s.id === id);
    const task = errataEleven.catalog.tasks.find((t) => t.id === sample.taskId);
    const spec = specsTen.find((s) => s.taskId === task.id);
    const guidance = lkFollowupGuidance(
      profileEleven,
      "lk",
      task.id,
      sample.kind,
    );
    const prompt = nativeTaskPrompt(task, spec, sample, {
      followupGuidance: guidance,
    });
    assert.doesNotMatch(prompt, /undefined在|\[object Object\]/u);
    assert.match(prompt, pattern, id);
  }
  assert.equal(
    errataEleven.planDigest,
    "sha256:3c1ff5f03d9023d2e98c616165af015e055de6e82dbfb64388ed883c33218ece",
  );
  const revisionTwelve =
    root +
    "/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-12.json";
  const errataTwelve = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionTwelve,
  });
  const nextErrata = NATIVE_TASK_ERRATA_12;
  assert.equal(errataTwelve.revisionBinding.taskErrata, nextErrata);
  assert.equal(
    errataTwelve.planDigest,
    "sha256:549915a0d4813751b44d034324251572eb274c5a78c96b83042991b56ace9984",
  );
  assert.equal(errataTwelve.projectCommit, errataEleven.projectCommit);
  assert.deepEqual(allocation(errataTwelve), allocation(errataEleven));
  assert.deepEqual(
    reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, nextErrata),
    specsTen,
  );
  validateVerify01Bundle({
    ...errataTwelve,
    expectedPlanDigest: errataTwelve.planDigest,
  });
  const oldCandidate = read(
    root +
      "/verify01-package-sets/2026-12-16-lk-candidate189-errata11-release-v8.json",
  );
  const candidate = structuredClone(oldCandidate);
  candidate.cohort.taskErrata = nextErrata;
  candidate.cohort.projectSelection = revisionTwelve;
  candidate.lkFollowup.failureFeedbackPolicy =
    LK_PUBLIC_LOAD_FAILURE_FEEDBACK_POLICY;
  candidate.prepublication.comparisonProject.planDigest =
    errataTwelve.planDigest;
  assertNativeTaskEditionPair(candidate, errataTwelve.revisionBinding);
  assertNativePrereleaseProject(prereleasePackageBinding(candidate), {
    ...errataTwelve,
    provider: "lk",
  });
  assert.throws(() =>
    assertNativeTaskEditionPair(oldCandidate, errataTwelve.revisionBinding),
  );
  assert.throws(() =>
    assertNativeTaskEditionPair(candidate, errataEleven.revisionBinding),
  );
  const promptFor = (project, profile, sample, specs = specsTen) => {
    const spec = specs.find((s) => s.taskId === sample.taskId);
    const task = project.catalog.tasks.find((t) => t.id === sample.taskId);
    return nativeTaskPrompt(task, spec, sample, {
      followupGuidance: lkFollowupGuidance(profile, "lk", task.id, sample.kind),
    });
  };
  const changed = [];
  for (const sample of errataTwelve.plan.samples) {
    const before = promptFor(errataEleven, oldCandidate, sample);
    const after = promptFor(errataTwelve, candidate, sample);
    if (before === after) continue;
    changed.push(sample.id);
    assert.match(after, /before.*回溯方向.*cursor 参数.*nextCursor.*null/u);
    assert.match(after, /after 参数.*hasMore.*false.*nextCursor.*后续同步/u);
    assert.match(after, /ordinal.*拼在前面.*拼在后面/u);
    assert.doesNotMatch(
      after,
      /repeat-before-cursor-boundary|skip-after-cursor-first-row/u,
    );
  }
  assert.deepEqual(changed, ["verify-07", "first-run-darwin-cli"]);
  const revisionThirteen =
    root +
    "/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-13.json";
  const errataThirteen = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionThirteen,
  });
  assert.equal(
    errataThirteen.revisionBinding.taskErrata,
    NATIVE_TASK_ERRATA_13,
  );
  assert.equal(errataThirteen.projectCommit, errataTwelve.projectCommit);
  assert.deepEqual(allocation(errataThirteen), allocation(errataTwelve));
  assert.deepEqual(
    reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, NATIVE_TASK_ERRATA_13),
    specsTen,
  );
  validateVerify01Bundle({
    ...errataThirteen,
    expectedPlanDigest:
      "sha256:cd17da96d83b173694d1cd17c431f088e86b3b4bcd52dc6bb8def40b6cc26ad7",
  });
  const profileTwelve = read(
    root +
      "/verify01-package-sets/2026-12-16-lk-candidate189-errata12-mixed-pages-v8.json",
  );
  const profileThirteen = structuredClone(profileTwelve);
  profileThirteen.cohort.taskErrata = NATIVE_TASK_ERRATA_13;
  profileThirteen.cohort.projectSelection = revisionThirteen;
  profileThirteen.prepublication.comparisonProject.planDigest =
    errataThirteen.planDigest;
  assertNativeTaskEditionPair(profileTwelve, errataTwelve.revisionBinding);
  assertNativeTaskEditionPair(profileThirteen, errataThirteen.revisionBinding);
  assertNativePrereleaseProject(prereleasePackageBinding(profileThirteen), {
    ...errataThirteen,
    provider: "lk",
  });
  assert.throws(() =>
    assertNativeTaskEditionPair(profileTwelve, errataThirteen.revisionBinding),
  );
  assert.throws(() =>
    assertNativeTaskEditionPair(profileThirteen, errataTwelve.revisionBinding),
  );
  const originChanges = [];
  for (const sample of errataThirteen.plan.samples) {
    const before = promptFor(errataTwelve, profileTwelve, sample);
    const after = promptFor(errataThirteen, profileThirteen, sample);
    if (before === after) continue;
    originChanges.push(sample.id);
    assert.match(before, /只有失配项.*可信来源/u);
    assert.match(before, /metadata of individual items/u);
    assert.doesNotMatch(
      after,
      /只有失配项|metadata of individual items|trust-tampered-source-digest/u,
    );
    assert.match(after, /公开归一化接口.*两组记录都可还原为相同的消息/u);
    assert.match(
      after,
      /branchPrefix.*截止位置.*请求保留.*每条消息的可信来源/u,
    );
    assert.match(after, /仅一条记录的来源证据失配.*同一前缀请求被整体拒绝/u);
    assert.match(after, /snapshot.*compact 原地.*各用独立的历史对象/u);
    assert.match(
      after,
      /each returned message.*request is rejected as a whole/u,
    );
    assert.match(after, /well-formed but inconsistent source digest/u);
  }
  assert.deepEqual(originChanges, ["verify-09", "first-run-darwin-jetbrains"]);
  const revisionFourteen =
    root +
    "/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-14.json";
  const errataFourteen = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionFourteen,
  });
  assert.equal(
    errataFourteen.revisionBinding.taskErrata,
    NATIVE_TASK_ERRATA_14,
  );
  assert.equal(errataFourteen.projectCommit, errataThirteen.projectCommit);
  assert.deepEqual(allocation(errataFourteen), allocation(errataThirteen));
  assert.deepEqual(
    reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, NATIVE_TASK_ERRATA_14),
    specsTen,
  );
  validateVerify01Bundle({
    ...errataFourteen,
    expectedPlanDigest:
      "sha256:358f08c8541c7e7167b8f635371aa25c73856ab6dad15308feb8531004f0f5ca",
  });
  const directoryProfile = read(
    root +
      "/verify01-package-sets/2026-12-16-lk-candidate189-errata13-directory-v8.json",
  );
  const profileFourteen = structuredClone(directoryProfile);
  profileFourteen.cohort.executionId = "lk-sol62-candidate189-errata14-test-v8";
  profileFourteen.cohort.taskErrata = NATIVE_TASK_ERRATA_14;
  profileFourteen.cohort.projectSelection = revisionFourteen;
  profileFourteen.prepublication.comparisonProject.planDigest =
    errataFourteen.planDigest;
  assertNativeTaskEditionPair(directoryProfile, errataThirteen.revisionBinding);
  assertNativeTaskEditionPair(profileFourteen, errataFourteen.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(
      directoryProfile,
      errataFourteen.revisionBinding,
    ),
  );
  assert.throws(() =>
    assertNativeTaskEditionPair(
      profileFourteen,
      errataThirteen.revisionBinding,
    ),
  );
  const replacements = (project, profile) =>
    substitutedCampaignCells(
      { bytes: Buffer.from(JSON.stringify(profile)) },
      project.plan,
      project.revisionBinding,
    );
  const cells = replacements(errataFourteen, profileFourteen);
  assert.equal(cells.size, 45);
  assert.equal(
    [...cells.values()].filter((c) => c.substitute_platform).length,
    15,
  );
  assert.deepEqual(cells, replacements(errataThirteen, directoryProfile));
  const oldPrompts = [];
  const pricingChanges = [];
  for (const sample of errataFourteen.plan.samples) {
    const before = promptFor(errataThirteen, directoryProfile, sample);
    const after = promptFor(errataFourteen, profileFourteen, sample);
    oldPrompts.push(before);
    if (before === after) continue;
    pricingChanges.push(sample.id);
    assert.match(after, /三项 Anthropic 反例.*claude.*家族名.*数字主版本/u);
    assert.match(
      after,
      /three Anthropic negative controls.*family name.*major version/u,
    );
    assert.doesNotMatch(
      after,
      /claude-(?:99-|(?:opus|sonnet|haiku)-99)|inherits-legacy-price/u,
    );
  }
  assert.deepEqual(pricingChanges, ["verify-03", "first-run-win32-jetbrains"]);
  assert.equal(
    outcomeDigest(oldPrompts),
    "sha256:5d81edb09ba226e230fa34ba17a8afb7bca08a58ccff58c876655e44d24e0d59",
  );
  assert.equal(
    outcomeDigest(errataThirteen.catalog),
    "sha256:d1a0403e050378408537d348b5aa68a723a777f10b925c3e0fc4829effbf5ec9",
  );
  const revisionFifteen =
    root +
    "/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-15.json";
  const errataFifteen = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionFifteen,
  });
  assert.equal(
    outcomeDigest(errataFourteen.catalog),
    "sha256:1d4721734d23954ed9e9bc47107f4036671c4aff564ed77d1a18779bfdb8e8aa",
  );
  assert.equal(errataFifteen.revisionBinding.taskErrata, NATIVE_TASK_ERRATA_15);
  assert.equal(errataFifteen.projectCommit, errataFourteen.projectCommit);
  assert.deepEqual(allocation(errataFifteen), allocation(errataFourteen));
  validateVerify01Bundle({
    ...errataFifteen,
    expectedPlanDigest:
      "sha256:01077aa2fb6a3ebe210ad19c7ebdf689cf92ded7435aa3b46b5b21967eb40b7e",
  });
  const specsFifteen = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_15,
  );
  const profileFifteen = structuredClone(profileFourteen);
  Object.assign(profileFifteen.cohort, {
    executionId: "lk-sol62-candidate189-errata15-test-v8",
    taskErrata: NATIVE_TASK_ERRATA_15,
    projectSelection: revisionFifteen,
    taskReviewDigest: outcomeDigest(specsFifteen),
  });
  profileFifteen.prepublication.comparisonProject.planDigest =
    errataFifteen.planDigest;
  assertNativeTaskEditionPair(profileFifteen, errataFifteen.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(profileFourteen, errataFifteen.revisionBinding),
  );
  assert.throws(() =>
    assertNativeTaskEditionPair(profileFifteen, errataFourteen.revisionBinding),
  );
  assert.deepEqual(cells, replacements(errataFifteen, profileFifteen));
  const clarifications = [];
  const requirements = {
    "verify-01": /LK 聚合目录.*相同的原厂 provider.*只改变 baseUrl/u,
    "verify-02": /LK 聚合目录.*官方端点记录/u,
    "verify-03":
      /离线 LK pricing.*normalizeLkAccountPart.*不能重复打折.*原厂美元估算.*两个独立反例/su,
    "verify-04":
      /离线 LK usage.*normalizeLkAccountPart.*不重复扣退款.*原厂美元估算.*内置费率.*不预填 requestInputTokens.*写入时长分量/su,
    "verify-09": /非空的严格前缀.*用户轮次之前.*重新从权威历史/u,
    "verify-10":
      /同名等字节.*indexObserver.*listBackgroundAgentsPage.*不足一页/u,
    "verify-30": /仅触及所测约束.*额外回退画布.*decodedPixels/u,
    "verify-34": /单独说明.*进程退出码.*不能把 exitCode 写成报告 JSON 字段/u,
  };
  for (const sample of errataFifteen.plan.samples) {
    const before = promptFor(errataFourteen, profileFourteen, sample);
    const after = promptFor(
      errataFifteen,
      profileFifteen,
      sample,
      specsFifteen,
    );
    if (before === after) continue;
    clarifications.push(sample.id);
    assert.match(after, requirements[sample.taskId]);
    const spec = specsFifteen.find((s) => s.taskId === sample.taskId);
    for (const mutation of spec.mutants) {
      assert.ok(!after.includes(mutation.name));
      if (mutation.sourcePath) assert.ok(after.includes(mutation.sourcePath));
    }
  }
  assert.deepEqual(clarifications, [
    "verify-01",
    "verify-02",
    "verify-03",
    "verify-04",
    "verify-09",
    "verify-10",
    "verify-30",
    "verify-34",
    "first-run-win32-cli",
    "first-run-win32-vscode",
    "first-run-win32-jetbrains",
    "first-run-linux-cli",
    "first-run-darwin-jetbrains",
  ]);
  assert.deepEqual(
    specsFifteen
      .filter((s, i) => outcomeDigest(s) !== outcomeDigest(specsTen[i]))
      .map((s) => s.taskId),
    [
      "verify-03",
      "verify-04",
      "verify-09",
      "verify-10",
      "verify-30",
      "verify-34",
    ],
  );
  const revisionSixteen =
    root +
    "/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-16.json";
  const errataSixteen = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionSixteen,
  });
  assert.equal(
    outcomeDigest(errataFifteen.catalog),
    "sha256:5171b14911cdf62ab48b4e17514f7c10e240a11b60f2d13cb295fdb4bfd20658",
  );
  assert.equal(
    outcomeDigest(specsFifteen),
    "sha256:d0e151cccb21dc159fdd5b9259c4bdf352d0a78ad2c92c975a0d225551c35b2f",
  );
  assert.equal(errataSixteen.revisionBinding.taskErrata, NATIVE_TASK_ERRATA_16);
  assert.equal(errataSixteen.projectCommit, errataFifteen.projectCommit);
  assert.deepEqual(allocation(errataSixteen), allocation(errataFifteen));
  validateVerify01Bundle({
    ...errataSixteen,
    expectedPlanDigest:
      "sha256:4ae52e7bbaf7e5b18bb2928fbded6fe56b0da42e0d9a93d50ddf6c95bf53a64a",
  });
  const specsSixteen = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_16,
  );
  const profileSixteen = structuredClone(profileFifteen);
  Object.assign(profileSixteen.cohort, {
    executionId: "lk-sol62-candidate189-errata16-test-v8",
    taskErrata: NATIVE_TASK_ERRATA_16,
    projectSelection: revisionSixteen,
    taskReviewDigest: outcomeDigest(specsSixteen),
  });
  profileSixteen.prepublication.comparisonProject.planDigest =
    errataSixteen.planDigest;
  assertNativeTaskEditionPair(profileSixteen, errataSixteen.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(profileFifteen, errataSixteen.revisionBinding),
  );
  assert.throws(() =>
    assertNativeTaskEditionPair(profileSixteen, errataFifteen.revisionBinding),
  );
  assert.deepEqual(cells, replacements(errataSixteen, profileSixteen));
  assert.deepEqual(
    specsSixteen
      .filter((s, i) => outcomeDigest(s) !== outcomeDigest(specsFifteen[i]))
      .map((s) => s.taskId),
    ["verify-03", "verify-04"],
  );
  const changedBillingPrompts = [];
  for (const sample of errataSixteen.plan.samples) {
    const before = promptFor(
      errataFifteen,
      profileFifteen,
      sample,
      specsFifteen,
    );
    const after = promptFor(
      errataSixteen,
      profileSixteen,
      sample,
      specsSixteen,
    );
    if (after === before) continue;
    changedBillingPrompts.push(sample.id);
    assert.match(
      after,
      sample.taskId === "verify-03"
        ? /完整型号、算力单位.*输入、输出单价/u
        : /完整 ID、算力单位.*实扣和退款金额.*单次对照.*同一公开聚合计价流程.*区域处理/su,
    );
    const spec = specsSixteen.find((s) => s.taskId === sample.taskId);
    for (const mutation of spec.mutants)
      assert.ok(!after.includes(mutation.name));
  }
  assert.deepEqual(changedBillingPrompts, [
    "verify-03",
    "verify-04",
    "first-run-win32-jetbrains",
    "first-run-linux-cli",
  ]);
  const revisionSeventeen =
    root +
    "/verify01-project-revisions/2026-12-17-lk-task-edition-2-errata-17.json";
  const errataSeventeen = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionSeventeen,
  });
  const specsSeventeen = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_17,
  );
  assert.equal(
    outcomeDigest(errataSixteen.catalog),
    "sha256:f4f9420bb2494e393bef9d08db97772a0b1ade2f56904951b88cb7bc19e5a430",
  );
  assert.equal(
    outcomeDigest(specsSixteen),
    "sha256:799009038cc4290d948e5b108fe20b0205dfb36acd5181a8133b08ff127caab1",
  );
  assert.equal(
    errataSeventeen.revisionBinding.taskErrata,
    NATIVE_TASK_ERRATA_17,
  );
  assert.equal(errataSeventeen.projectCommit, errataSixteen.projectCommit);
  assert.deepEqual(allocation(errataSeventeen), allocation(errataSixteen));
  validateVerify01Bundle({
    ...errataSeventeen,
    expectedPlanDigest:
      "sha256:79002fcae7f35a84a2a96928a3a7598b3000d31799b4ac1b65c380685563f43b",
  });
  const profileSeventeen = structuredClone(profileSixteen);
  Object.assign(profileSeventeen.cohort, {
    executionId: "lk-sol62-candidate189-errata17-test-v8",
    taskErrata: NATIVE_TASK_ERRATA_17,
    projectSelection: revisionSeventeen,
    taskReviewDigest: outcomeDigest(specsSeventeen),
  });
  profileSeventeen.prepublication.comparisonProject.planDigest =
    errataSeventeen.planDigest;
  assertNativeTaskEditionPair(
    profileSeventeen,
    errataSeventeen.revisionBinding,
  );
  assert.throws(() =>
    assertNativeTaskEditionPair(
      profileSixteen,
      errataSeventeen.revisionBinding,
    ),
  );
  assert.throws(() =>
    assertNativeTaskEditionPair(
      profileSeventeen,
      errataSixteen.revisionBinding,
    ),
  );
  assert.deepEqual(cells, replacements(errataSeventeen, profileSeventeen));
  assert.deepEqual(
    specsSeventeen.filter((spec) => spec.taskId !== "verify-16"),
    specsSixteen
      .filter((spec) => spec.taskId !== "verify-16")
      .map((spec) =>
        spec.taskId === "verify-34"
          ? {
              ...spec,
              runbookContract: "frozen-report-commands-and-outcomes/v4",
            }
          : spec,
      ),
  );
  const changedSeventeen = [];
  for (const sample of errataSeventeen.plan.samples) {
    const before = promptFor(
      errataSixteen,
      profileSixteen,
      sample,
      specsSixteen,
    );
    const after = promptFor(
      errataSeventeen,
      profileSeventeen,
      sample,
      specsSeventeen,
    );
    if (after === before) continue;
    changedSeventeen.push(sample.id);
    if (sample.id === "verify-16") {
      assert.match(
        after,
        /settings-loader\.cjs.*权限投影.*重新观察并投影.*Vitest expect 或 Node assert/su,
      );
      continue;
    }
    assert.match(
      after,
      /36 个 task 和 9 个 first-run.*两个 sh 代码块.*reportExitCode = N.*json 代码块.*原对象层级和数据类型/su,
    );
    assert.doesNotMatch(after, /reportExitCode\s*=\s*2|NOT_EVALUATED/u);
  }
  assert.deepEqual(changedSeventeen, ["verify-16", "verify-34"]);
  const revisionEighteen =
    root +
    "/verify01-project-revisions/2026-12-17-lk-task-edition-2-errata-18.json";
  const errataEighteen = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionEighteen,
  });
  const specsEighteen = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_18,
  );
  assert.deepEqual(specsEighteen, specsSeventeen);
  assert.deepEqual(allocation(errataEighteen), allocation(errataSeventeen));
  assert.equal(errataEighteen.projectCommit, errataSeventeen.projectCommit);
  assert.notEqual(errataEighteen.planDigest, errataSeventeen.planDigest);
  validateVerify01Bundle({
    ...errataEighteen,
    expectedPlanDigest: errataEighteen.planDigest,
  });
  const profileEighteen = structuredClone(profileSeventeen);
  Object.assign(profileEighteen.cohort, {
    executionId: "lk-sol62-candidate190-errata18-test-v8",
    taskErrata: NATIVE_TASK_ERRATA_18,
    projectSelection: revisionEighteen,
  });
  profileEighteen.prepublication.comparisonProject.planDigest =
    errataEighteen.planDigest;
  assertNativeTaskEditionPair(profileEighteen, errataEighteen.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(
      profileSeventeen,
      errataEighteen.revisionBinding,
    ),
  );
  const changedEighteen = [];
  for (const sample of errataEighteen.plan.samples) {
    const before = promptFor(
      errataSeventeen,
      profileSeventeen,
      sample,
      specsSeventeen,
    );
    const after = promptFor(
      errataEighteen,
      profileEighteen,
      sample,
      specsEighteen,
    );
    if (after === before) continue;
    changedEighteen.push(sample.id);
    assert.match(
      after,
      sample.taskId === "verify-09"
        ? /sourceRef\.digest.*移除原条目的 digest.*normalizeContextItem.*来源匹配阶段被拒绝/u
        : /同一文件.*相同记录数.*indexObserver.*至少一个命中缓存的场景.*其余场景可以恰好填满末页/su,
    );
    const { mutants } = specsEighteen.find((s) => s.taskId === sample.taskId);
    for (const mutation of mutants) assert.ok(!after.includes(mutation.name));
  }
  assert.deepEqual(changedEighteen, [
    "verify-09",
    "verify-10",
    "first-run-darwin-jetbrains",
  ]);
  const revisionNineteen =
    root +
    "/verify01-project-revisions/2026-12-18-lk-task-edition-2-errata-19.json";
  const errataNineteen = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionNineteen,
  });
  const specsNineteen = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_19,
  );
  assert.deepEqual(specsNineteen, specsEighteen);
  assert.deepEqual(allocation(errataNineteen), allocation(errataEighteen));
  const changedNineteen = errataNineteen.plan.samples.filter(({ taskId }) => {
    const before = errataEighteen.catalog.tasks.find(
      (task) => task.id === taskId,
    );
    const after = errataNineteen.catalog.tasks.find(
      (task) => task.id === taskId,
    );
    if (before.prompt === after.prompt) return false;
    assert.match(
      after.prompt,
      taskId === "verify-04"
        ? /lookupRate.*terms\.longContext.*aggregateUsage.*priceRollup/u
        : /心跳重新判定运行状态.*保留原文件身份.*原子替换文件/u,
    );
    return true;
  });
  assert.deepEqual(
    changedNineteen.map(({ id }) => id),
    ["verify-04", "verify-10", "first-run-linux-cli"],
  );
  const errataTwenty = loadNativeProjectRevision({
    ...options,
    revisionFile:
      root +
      "/verify01-project-revisions/2026-12-18-lk-task-edition-2-errata-20.json",
  });
  const specsTwenty = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_20,
  );
  assert.deepEqual(specsTwenty, specsNineteen);
  assert.deepEqual(allocation(errataTwenty), allocation(errataNineteen));
  assert.notEqual(errataTwenty.planDigest, errataNineteen.planDigest);
  const revisedIds = errataTwenty.plan.samples
    .filter(({ taskId }) => {
      const before = errataNineteen.catalog.tasks.find(
        ({ id }) => id === taskId,
      );
      const after = errataTwenty.catalog.tasks.find(({ id }) => id === taskId);
      assert.deepEqual(before.expectedFiles, after.expectedFiles);
      return before.prompt !== after.prompt;
    })
    .map(({ id }) => id);
  assert.deepEqual(revisedIds, [
    "verify-01",
    "verify-02",
    "verify-03",
    "verify-04",
    "verify-06",
    "verify-09",
    "verify-18",
    "verify-28",
    "verify-35",
    "first-run-win32-cli",
    "first-run-win32-vscode",
    "first-run-win32-jetbrains",
    "first-run-linux-cli",
    "first-run-linux-jetbrains",
    "first-run-darwin-jetbrains",
  ]);
  const errataTwentyOne = loadNativeProjectRevision({
    ...options,
    revisionFile:
      root +
      "/verify01-project-revisions/2026-12-18-lk-task-edition-2-errata-21.json",
  });
  assert.deepEqual(allocation(errataTwentyOne), allocation(errataTwenty));
  assert.notEqual(errataTwentyOne.planDigest, errataTwenty.planDigest);
  const specsTwentyOne = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_21,
  );
  for (const spec of specsTwentyOne) {
    const before = specsTwenty.find(({ taskId }) => taskId === spec.taskId);
    if (spec.taskId === "verify-19") {
      assert.equal(
        spec.mutants.at(-1).name,
        "stale-decision-settles-next-approval",
      );
      assert.deepEqual({ ...spec, mutants: spec.mutants.slice(0, -1) }, before);
    } else assert.deepEqual(spec, before);
  }
  const clarified = new Map([
    [
      "verify-03",
      /normalizeLkAccountPart\('pricing', data\).*data\.channel_groups/u,
    ],
    ["verify-07", /最旧页可能少于 limit/u],
    ["verify-19", /approval_request.*输入迭代器的消费进度/u],
    ["verify-27", /crypto\.randomUUID\(\).*通过 register 和 save/u],
  ]);
  assert.deepEqual(
    errataTwentyOne.plan.samples
      .filter(({ taskId }) => clarified.has(taskId))
      .map(({ id }) => id),
    [
      "verify-03",
      "verify-07",
      "verify-19",
      "verify-27",
      "first-run-win32-jetbrains",
      "first-run-darwin-cli",
    ],
  );
  for (const after of errataTwentyOne.catalog.tasks) {
    const before = errataTwenty.catalog.tasks.find(({ id }) => id === after.id);
    assert.deepEqual(after.expectedFiles, before.expectedFiles);
    if (clarified.has(after.id))
      assert.match(after.prompt, clarified.get(after.id));
    else assert.equal(after.prompt, before.prompt);
  }
  const errataTwentyTwo = loadNativeProjectRevision({
    ...options,
    revisionFile:
      root +
      "/verify01-project-revisions/2026-12-19-lk-task-edition-2-errata-22.json",
  });
  assert.deepEqual(allocation(errataTwentyTwo), allocation(errataTwentyOne));
  assert.notEqual(errataTwentyTwo.planDigest, errataTwentyOne.planDigest);
  assert.deepEqual(
    reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, NATIVE_TASK_ERRATA_22),
    specsTwentyOne,
  );
  const reproduced = new Map([
    ["verify-04", /仅改变已缓存输入.*最终计价/u],
    ["verify-09", /compact .*undefined.*rewind/u],
    ["verify-28", /可选 select .*提交时省略/u],
  ]);
  assert.deepEqual(
    errataTwentyTwo.plan.samples
      .filter(({ taskId }) => reproduced.has(taskId))
      .map(({ id }) => id),
    [
      "verify-04",
      "verify-09",
      "verify-28",
      "first-run-linux-cli",
      "first-run-darwin-jetbrains",
    ],
  );
  for (const after of errataTwentyTwo.catalog.tasks) {
    const before = errataTwentyOne.catalog.tasks.find(
      ({ id }) => id === after.id,
    );
    assert.deepEqual(after.expectedFiles, before.expectedFiles);
    const requirement = reproduced.get(after.id);
    if (requirement) assert.match(after.prompt, requirement);
    else assert.equal(after.prompt, before.prompt);
  }
  const errataTwentyThree = loadNativeProjectRevision({
    ...options,
    revisionFile:
      root +
      "/verify01-project-revisions/2026-12-19-lk-task-edition-2-errata-23.json",
  });
  assert.deepEqual(allocation(errataTwentyThree), allocation(errataTwentyTwo));
  assert.notEqual(errataTwentyThree.planDigest, errataTwentyTwo.planDigest);
  const specsTwentyThree = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_23,
  );
  assert.ok(
    specsTwentyThree.every(({ publicDiffContext }) => publicDiffContext),
  );
  assert.deepEqual(
    specsTwentyThree.map(({ publicDiffContext, ...spec }) => spec),
    specsTwentyOne,
  );
  const updatedContracts = new Map([
    ["verify-09", /sourceMessageCount 是压缩后的可见消息数.*新的历史序号上界/u],
    ["verify-28", /elicitation: true.*字段行和行内控件.*各渲染一个 checkbox/u],
  ]);
  assert.deepEqual(
    errataTwentyThree.plan.samples
      .filter(({ taskId }) => updatedContracts.has(taskId))
      .map(({ id }) => id),
    ["verify-09", "verify-28", "first-run-darwin-jetbrains"],
  );
  for (const after of errataTwentyThree.catalog.tasks) {
    const before = errataTwentyTwo.catalog.tasks.find(
      ({ id }) => id === after.id,
    );
    assert.deepEqual(after.expectedFiles, before.expectedFiles);
    const requirement = updatedContracts.get(after.id);
    if (requirement) assert.match(after.prompt, requirement);
    else assert.equal(after.prompt, before.prompt);
  }
  const revisionTwentyFour =
    root +
    "/verify01-project-revisions/2026-12-20-lk-task-edition-2-errata-24.json";
  const errataTwentyFour = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionTwentyFour,
  });
  assert.deepEqual(allocation(errataTwentyFour), allocation(errataTwentyThree));
  assert.notEqual(errataTwentyFour.planDigest, errataTwentyThree.planDigest);
  assert.notEqual(
    errataTwentyFour.revisionBinding.taskReviewDigest,
    errataTwentyThree.revisionBinding.taskReviewDigest,
  );
  const specsTwentyFour = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_24,
  );
  const profile23 = read(
    root +
      "/verify01-package-sets/2026-12-20-lk-candidate194-errata23-v8-three-corrections.json",
  );
  const profile24 = structuredClone(profile23);
  profile24.cohort.taskErrata = NATIVE_TASK_ERRATA_24;
  profile24.cohort.taskReviewDigest =
    errataTwentyFour.revisionBinding.taskReviewDigest;
  profile24.cohort.projectSelection = revisionTwentyFour;
  profile24.prepublication.comparisonProject.planDigest =
    errataTwentyFour.planDigest;
  assertNativeTaskEditionPair(profile24, errataTwentyFour.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(profile23, errataTwentyFour.revisionBinding),
  );
  const changed24 = [];
  for (const sample of errataTwentyFour.plan.samples) {
    const before = promptFor(
      errataTwentyThree,
      profile23,
      sample,
      specsTwentyThree,
    );
    const after = promptFor(
      errataTwentyFour,
      profile24,
      sample,
      specsTwentyFour,
    );
    if (before === after) continue;
    changed24.push(sample.id);
    assert.match(after, /保留 Orchestrator 自身的分解与分派方法/u);
    assert.match(after, /分别断言分解阶段.*开始通知/u);
    assert.match(after, /You may stub downstream agentRouter\.dispatch/u);
    assert.doesNotMatch(
      after,
      /skip-admitted-|Keep the real task decomposition/u,
    );
    assert.match(before, /Keep the real task decomposition/u);
  }
  assert.deepEqual(changed24, ["verify-06", "first-run-linux-jetbrains"]);
  assert.deepEqual(
    specsTwentyFour.filter((s) => s.taskId !== "verify-06"),
    specsTwentyThree.filter((s) => s.taskId !== "verify-06"),
  );
  const revisionTwentyFive =
    root +
    "/verify01-project-revisions/2026-12-20-lk-task-edition-2-errata-25.json";
  const errataTwentyFive = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionTwentyFive,
  });
  assert.deepEqual(allocation(errataTwentyFive), allocation(errataTwentyFour));
  assert.notEqual(errataTwentyFive.planDigest, errataTwentyFour.planDigest);
  const specsTwentyFive = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_25,
  );
  const unchanged25 = (s) => !["verify-08", "verify-28"].includes(s.taskId);
  assert.deepEqual(
    specsTwentyFive.filter(unchanged25),
    specsTwentyFour.filter(unchanged25),
  );
  const branch = specsTwentyFive.find((s) => s.taskId === "verify-08");
  assert.deepEqual(
    { ...branch, mutants: branch.mutants.slice(0, -1) },
    specsTwentyFour.find((s) => s.taskId === branch.taskId),
  );
  assert.equal(
    branch.mutants.at(-1).name,
    "include-parent-history-beyond-cutoff",
  );
  const profile25 = structuredClone(profile24);
  profile25.cohort.taskErrata = NATIVE_TASK_ERRATA_25;
  profile25.cohort.taskReviewDigest =
    errataTwentyFive.revisionBinding.taskReviewDigest;
  profile25.cohort.projectSelection = revisionTwentyFive;
  profile25.prepublication.comparisonProject.planDigest =
    errataTwentyFive.planDigest;
  assertNativeTaskEditionPair(profile25, errataTwentyFive.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(profile24, errataTwentyFive.revisionBinding),
  );
  const changed25 = [];
  for (const sample of errataTwentyFive.plan.samples) {
    const before = promptFor(
      errataTwentyFour,
      profile24,
      sample,
      specsTwentyFour,
    );
    const after = promptFor(
      errataTwentyFive,
      profile25,
      sample,
      specsTwentyFive,
    );
    if (before === after) continue;
    changed25.push(sample.id);
    if (sample.taskId === "verify-08") {
      assert.match(
        after,
        /下一条用户消息之前截断.*非空且短于完整父历史的前缀/u,
      );
      assert.match(after, /不含截止位置之后的父消息/u);
      assert.match(after, /session-transcript-history\.js/u);
      assert.match(after, /nonempty strict prefix/u);
      assert.doesNotMatch(
        after,
        /include-parent-history-beyond-cutoff|rewind\(prefix\.cutoff\)/u,
      );
      continue;
    }
    assert.match(before, /空占位项只显示在 DOM 中/u);
    assert.match(after, /草稿 fields 可以保存控件空值.*最终答案/u);
    assert.match(after, /elicitation-form\.js/u);
    assert.match(after, /Exercise the production form renderer/u);
    assert.doesNotMatch(
      after,
      /空占位项只显示在 DOM 中|submit-empty-optional-select|lose-selected-optional-value/u,
    );
  }
  assert.deepEqual(changed25, [
    "verify-08",
    "verify-28",
    "first-run-darwin-vscode",
  ]);
  const revisionTwentySix =
    root +
    "/verify01-project-revisions/2026-12-24-lk-task-edition-2-errata-26.json";
  const errataTwentySix = loadNativeProjectRevision({
    ...options,
    revisionFile: revisionTwentySix,
  });
  assert.deepEqual(allocation(errataTwentySix), allocation(errataTwentyFive));
  assert.notEqual(errataTwentySix.planDigest, errataTwentyFive.planDigest);
  const specsTwentySix = reviewSpecsForTaskEdition(
    NATIVE_TASK_EDITION_2,
    NATIVE_TASK_ERRATA_26,
  );
  assert.deepEqual(specsTwentySix, specsTwentyFive);
  const profile26 = structuredClone(profile25);
  profile26.cohort.taskErrata = NATIVE_TASK_ERRATA_26;
  profile26.cohort.taskReviewDigest =
    errataTwentySix.revisionBinding.taskReviewDigest;
  profile26.cohort.projectSelection = revisionTwentySix;
  profile26.prepublication.comparisonProject.planDigest =
    errataTwentySix.planDigest;
  assertNativeTaskEditionPair(profile26, errataTwentySix.revisionBinding);
  assert.throws(() =>
    assertNativeTaskEditionPair(profile25, errataTwentySix.revisionBinding),
  );
  const changed26 = [];
  for (const sample of errataTwentySix.plan.samples) {
    const before = promptFor(
      errataTwentyFive,
      profile25,
      sample,
      specsTwentyFive,
    );
    const after = promptFor(errataTwentySix, profile26, sample, specsTwentySix);
    if (before === after) continue;
    changed26.push(sample.id);
    assert.match(after, /第一条被排除的消息必须是用户消息/u);
    assert.match(after, /历史凭据非空/u);
    assert.match(after, /non-null history capability/u);
    assert.doesNotMatch(
      after,
      /hide-branch-local-messages|include-parent-history-beyond-cutoff/u,
    );
  }
  assert.deepEqual(changed26, ["verify-08", "first-run-darwin-vscode"]);
  for (const [target, flags] of [
    [errataFour, ["--edition-two-errata-four"]],
    [errataFive, ["--edition-two-errata-five"]],
    [errataSix, []],
    [errataSeven, ["--edition-two-errata-seven"]],
    [unattended, ["--edition-two-errata-eight"]],
    [errataNine, ["--edition-two-errata-nine"]],
    [errataTen, ["--edition-two-errata-ten"]],
    [errataEleven, ["--edition-two-errata-eleven"]],
    [errataTwelve, ["--edition-two-errata-twelve"]],
    [errataThirteen, ["--edition-two-errata-thirteen"]],
    [errataFourteen, ["--edition-two-errata-fourteen"]],
    [errataFifteen, ["--edition-two-errata-fifteen"]],
    [errataSixteen, ["--edition-two-errata-sixteen"]],
    [errataSeventeen, ["--edition-two-errata-seventeen"]],
    [errataEighteen, ["--edition-two-errata-eighteen"]],
    [errataNineteen, ["--edition-two-errata-nineteen"]],
    [errataTwenty, ["--edition-two-errata-twenty"]],
    [errataTwentyTwo, ["--edition-two-errata-twenty-two"]],
    [errataTwentyThree, ["--edition-two-errata-twenty-three"]],
    [errataTwentyFour, ["--edition-two-errata-twenty-four"]],
    [errataTwentyFive, ["--edition-two-errata-twenty-five"]],
    [errataTwentySix, ["--edition-two-errata-twenty-six"]],
  ]) {
    const output = fixture(t).file;
    const generated = spawnSync(
      process.execPath,
      [
        "packages/cli/scripts/verify01-lk-followup.mjs",
        "--project-commit",
        target.projectCommit,
        "--output-file",
        output,
        ...flags,
      ],
      { cwd: repository, encoding: "utf8" },
    );
    assert.equal(generated.status, 0, generated.stderr);
    assert.deepEqual(
      JSON.parse(fs.readFileSync(output)),
      read(target.revisionBinding.path),
    );
  }
  const auditFour = read(
    root + "/evidence/verify01-task-edition-2-errata-4-20261212/audit.json",
  );
  assert.equal(auditFour.previousPlanDigest, errataThree.planDigest);
  assert.notEqual(errataFour.planDigest, errataThree.planDigest);
  assert.equal(auditFour.planDigest, errataFour.planDigest);
  assert.equal(auditFour.catalogDigest, outcomeDigest(errataFour.catalog));
  assert.equal(
    auditFour.reviewDigest,
    errataThree.revisionBinding.taskReviewDigest,
  );
  assert.equal(
    errataFour.revisionBinding.taskReviewDigest,
    auditFour.reviewDigest,
  );
  assert.equal(auditFour.registeredProject, errataFour.revisionBinding.path);
  assert.deepEqual(
    createLkProjectRevision(
      errataThree.projectCommit,
      plan,
      catalog,
      NATIVE_TASK_EDITION_2,
      NATIVE_TASK_ERRATA_4,
    ),
    read(auditFour.registeredProject),
  );
  validateVerify01Bundle({
    ...errataFour,
    expectedPlanDigest: auditFour.planDigest,
  });
  const auditThree = read(
    root + "/evidence/verify01-task-edition-2-errata-3-20261212/audit.json",
  );
  assert.equal(auditThree.previousPlanDigest, errataTwo.planDigest);
  assert.equal(auditThree.planDigest, errataThree.planDigest);
  assert.equal(auditThree.catalogDigest, outcomeDigest(errataThree.catalog));
  assert.equal(
    auditThree.reviewDigest,
    errataThree.revisionBinding.taskReviewDigest,
  );
  assert.equal(auditThree.registeredProject, errataThree.revisionBinding.path);
  assert.deepEqual(
    createLkProjectRevision(
      errataThree.projectCommit,
      plan,
      catalog,
      NATIVE_TASK_EDITION_2,
      NATIVE_TASK_ERRATA_3,
    ),
    read(auditThree.registeredProject),
  );
  validateVerify01Bundle({
    ...errataThree,
    expectedPlanDigest: auditThree.planDigest,
  });
  assert.equal(
    latest.planDigest,
    "sha256:03d46e5689f652eadcd29552a93842a47801b6b37f132b321bdbdf52877efd6a",
  );
  assert.equal(
    errataTwo.revisionBinding.taskReviewDigest,
    latest.revisionBinding.taskReviewDigest,
  );
  assert.deepEqual(
    createLkProjectRevision(
      errataTwo.projectCommit,
      plan,
      catalog,
      NATIVE_TASK_EDITION_2,
      NATIVE_TASK_ERRATA_2,
    ),
    read(errataTwo.revisionBinding.path),
  );
  validateVerify01Bundle({
    ...errataTwo,
    expectedPlanDigest: errataTwo.planDigest,
  });
  for (const [round, revision] of [
    [1, latest],
    [2, errataTwo],
  ]) {
    const evidenceDir =
      root + `/evidence/verify01-task-edition-2-errata-${round}-20261212`;
    const audit = read(evidenceDir + "/audit.json");
    const runbook = read(evidenceDir + "/runbook-replay.json");
    assert.equal(audit.planDigest, revision.planDigest);
    assert.equal(audit.catalogDigest, outcomeDigest(revision.catalog));
    assert.equal(
      runbook.projectRevision.digest,
      revision.revisionBinding.digest,
    );
    assert.equal(runbook.pack.planDigest, revision.planDigest);
    assert.equal(
      runbook.pack.specsDigest,
      revision.revisionBinding.taskReviewDigest,
    );
  }
  assert.equal(
    initial.planDigest,
    "sha256:89d646fed09d804e366afcf7a61c055bcc0a48d609648fe387b69ab2bf875bc8",
  );
  assert.equal(
    outcomeDigest(initial.catalog),
    "sha256:213f980f858b435e0847abe73ce3d89b6680bc1b3a9cfe26ce6f13ac4f07de6e",
  );
  assert.notEqual(initial.planDigest, latest.planDigest);
  assert.notEqual(
    outcomeDigest(initial.catalog),
    outcomeDigest(latest.catalog),
  );
  assert.equal(
    initial.revisionBinding.taskReviewDigest,
    latest.revisionBinding.taskReviewDigest,
  );
  assert.deepEqual(
    createLkProjectRevision(
      latest.projectCommit,
      plan,
      catalog,
      NATIVE_TASK_EDITION_2,
      NATIVE_TASK_ERRATA_1,
    ),
    read(latest.revisionBinding.path),
  );
  validateVerify01Bundle({ ...latest, expectedPlanDigest: latest.planDigest });
  const packagePrefix = root + "/verify01-package-sets/2026-12-12-lk-";
  const digest = (text) =>
    "sha256:" + createHash("sha256").update(text).digest("hex");
  for (const population of ["public185", "candidate185"]) {
    const file = packagePrefix + population + "-task-edition-2";
    const old = read(file + ".json"),
      current = read(file + "-errata-1.json");
    const next = read(file + "-errata-2.json");
    const third = structuredClone(next);
    third.cohort.taskErrata = auditThree.errata;
    third.cohort.projectSelection = auditThree.registeredProject;
    const fourth = structuredClone(third);
    fourth.cohort.taskErrata = auditFour.errata;
    fourth.cohort.projectSelection = auditFour.registeredProject;
    const fifth = structuredClone(fourth);
    fifth.cohort.taskErrata = NATIVE_TASK_ERRATA_5;
    fifth.cohort.projectSelection = errataFive.revisionBinding.path;
    assertNativeTaskEditionPair(fifth, errataFive.revisionBinding);
    const sixth = structuredClone(fifth);
    sixth.cohort.taskErrata = NATIVE_TASK_ERRATA_6;
    sixth.cohort.projectSelection = errataSix.revisionBinding.path;
    assert.throws(
      () => assertNativeTaskEditionPair(sixth, errataSix.revisionBinding),
      /review/,
    );
    sixth.cohort.taskReviewDigest = errataSix.revisionBinding.taskReviewDigest;
    assertNativeTaskEditionPair(sixth, errataSix.revisionBinding);
    assert.throws(
      () => assertNativeTaskEditionPair(fourth, errataFive.revisionBinding),
      /errata/,
    );
    assertNativeTaskEditionPair(fourth, errataFour.revisionBinding);
    assert.throws(
      () => assertNativeTaskEditionPair(third, errataFour.revisionBinding),
      /errata/,
    );
    assertNativeTaskEditionPair(third, errataThree.revisionBinding);
    assert.throws(
      () => assertNativeTaskEditionPair(next, errataThree.revisionBinding),
      /errata/,
    );
    assertNativeTaskEditionPair(next, errataTwo.revisionBinding);
    assert.throws(
      () => assertNativeTaskEditionPair(current, errataTwo.revisionBinding),
      /errata/,
    );
    assert.throws(
      () => assertNativeTaskEditionPair(next, latest.revisionBinding),
      /errata/,
    );
    if (population === "candidate185") {
      const binding = prereleasePackageBinding(next);
      assert.equal(binding.runId, 48952624578);
      assert.equal(binding.artifactId, 16608340272);
      assert.equal(
        binding.sourceCommit,
        "776ab890e734fd1ffeed49973a4dd196cfb7ec0a",
      );
      assertNativePrereleaseProject(binding, { provider: "lk", ...errataTwo });
      assert.throws(() =>
        assertNativePrereleaseProject(binding, { provider: "lk", ...latest }),
      );
    } else {
      assert.equal(next.prepublication, undefined);
      const expected = structuredClone(current);
      for (const key of ["projectSelection", "executionId", "taskErrata"])
        expected.cohort[key] = next.cohort[key];
      assert.deepEqual(next, expected);
    }
    assertNativeTaskEditionPair(old, initial.revisionBinding);
    assertNativeTaskEditionPair(current, latest.revisionBinding);
    assert.throws(
      () => assertNativeTaskEditionPair(old, latest.revisionBinding),
      /errata/,
    );
    assert.throws(
      () => assertNativeTaskEditionPair(current, initial.revisionBinding),
      /errata/,
    );
    const allowedChanges = structuredClone(old);
    for (const key of ["projectSelection", "executionId", "taskErrata"])
      allowedChanges.cohort[key] = current.cohort[key];
    assert.deepEqual(current, allowedChanges);
    const changed = [],
      changedInTwo = [],
      changedInFour = [],
      changedInFive = [],
      changedInSix = [];
    for (const sample of latest.plan.samples) {
      const selected = selectNativeSamples(
        latest.plan,
        ...sample.stratum.replace(/-volcengine$/u, "").split("-"),
      ).find((x) => x.id === sample.id);
      const id = selected.taskId;
      const rendered = (bundle, profile) => {
        const task = bundle.catalog.tasks.find((x) => x.id === id);
        const spec = reviewSpecsForTaskEdition(
          bundle.revisionBinding.taskEdition,
          bundle.revisionBinding.taskErrata,
        ).find((x) => x.taskId === id);
        return nativeTaskPrompt(task, spec, selected, {
          repairedSource: true,
          modelTurns: 60,
          verifiedRepairPolicy: true,
          maxCandidateCorrections: 2,
          followupGuidance: lkFollowupGuidance(profile, "lk", id, sample.kind),
        });
      };
      const prompt = rendered(latest, current);
      const nextPrompt = rendered(errataTwo, next);
      const thirdPrompt = rendered(errataThree, third);
      const fourthPrompt = rendered(errataFour, fourth);
      const fifthPrompt = rendered(errataFive, fifth);
      const sixthPrompt = rendered(errataSix, sixth);
      if (sixthPrompt !== fifthPrompt) changedInSix.push(sample.id);
      if (fifthPrompt !== fourthPrompt) {
        changedInFive.push(sample.id);
        if (id === "verify-03") {
          assert.match(
            fifthPrompt,
            /CONTEXT_WINDOWS 和 LEGACY_MODEL_PROVIDERS/,
          );
          assert.match(fifthPrompt, /complete ID differs from its billing key/);
          assert.match(
            fifthPrompt,
            /Ark through the frozen volcengine provider/,
          );
        } else if (id === "verify-04") {
          assert.match(fifthPrompt, /每条原始请求的费用再求和/);
          assert.match(
            fifthPrompt,
            /equal request counts and equal totals for each token category/,
          );
          assert.match(fifthPrompt, /Count each cache input once/);
          assert.match(fifthPrompt, /combine multiple requests/);
        } else {
          assert.equal(id, "verify-07");
          assert.match(
            fifthPrompt,
            /最新页的 syncCursor 表示当时全部历史的末端/,
          );
          assert.match(
            fifthPrompt,
            /Append new messages after obtaining that cursor/,
          );
        }
      }
      const receipt = auditFour.samples.find(
        (row) => row.sampleId === sample.id,
      );
      assert.equal(receipt.previousPrompt, digest(thirdPrompt));
      assert.equal(
        receipt.previousPrompt,
        auditThree.samples.find((row) => row.sampleId === sample.id)
          .currentPrompt,
      );
      assert.equal(receipt.currentPrompt, digest(fourthPrompt));
      assert.equal(receipt.changed, fourthPrompt !== thirdPrompt);
      if (fourthPrompt !== thirdPrompt) {
        changedInFour.push(sample.id);
        assert.equal(id, "verify-05");
        assert.match(thirdPrompt, /whether the launch callback ran/);
        assert.match(thirdPrompt, /Follow a real admitted object/);
        assert.match(fourthPrompt, /调用 assertDispatchAvailable\(\)/);
        assert.match(
          fourthPrompt,
          /use your own test callback after preflight/,
        );
        assert.match(
          fourthPrompt,
          /No evolution ingress or model call is needed/,
        );
        assert.doesNotMatch(
          fourthPrompt,
          /target-dispatch path|Follow a real admitted object/,
        );
      }
      assert.equal(thirdPrompt !== nextPrompt, sample.id === "verify-33");
      if (id === "verify-33") {
        assert.match(nextPrompt, /host validation handshake/);
        assert.match(thirdPrompt, /checkImageEnvelope/);
        assert.match(thirdPrompt, /one byte above/);
        assert.doesNotMatch(
          thirdPrompt,
          /host validation handshake|preview state|test dispatch/,
        );
      }
      if (nextPrompt !== prompt) {
        changedInTwo.push(sample.id);
        assert.match(nextPrompt, /完整模型 ID 单独声明输入、输出费率/);
        assert.match(nextPrompt, /完整标识与适用的计价键不同/);
        assert.match(nextPrompt, /GPT-5 数字小版本/);
        assert.match(nextPrompt, /complete ID differs from its billing key/);
      }
      if (rendered(initial, old) === prompt) continue;
      changed.push(sample.id);
      if (id === "verify-03") {
        assert.match(prompt, /lookupRate 和 estimateCost/);
        assert.match(prompt, /子串的数量与顺序/);
        assert.doesNotMatch(
          prompt,
          /absent from both the catalog and the explicit provider price patterns|Assert the actual matched pattern/,
        );
      } else if (id === "verify-06") {
        assert.match(prompt, /原生 API 后端/);
        assert.match(prompt, /addTask Promise 应以准入错误拒绝/);
        assert.match(prompt, /NotificationManager\.add/);
        assert.match(prompt, /isConfigured 是只读 getter/);
        assert.match(prompt, /正常返回 failed/);
      } else {
        assert.equal(id, "verify-09");
        assert.match(prompt, /messagesToContextItems/);
        assert.match(prompt, /相同的 sessionId/);
        assert.match(prompt, /保持权威来源/);
      }
    }
    assert.deepEqual(changedInSix.sort(), [
      "first-run-darwin-vscode",
      "first-run-linux-vscode",
      "verify-05",
      "verify-08",
      "verify-11",
    ]);
    assert.deepEqual(changedInFive.sort(), [
      "first-run-darwin-cli",
      "first-run-linux-cli",
      "first-run-win32-jetbrains",
      "verify-03",
      "verify-04",
      "verify-07",
    ]);
    assert.deepEqual(changedInFour.sort(), [
      "first-run-linux-vscode",
      "verify-05",
    ]);
    assert.deepEqual(
      changed.sort(),
      [
        "verify-03",
        "verify-06",
        "verify-09",
        "first-run-win32-jetbrains",
        "first-run-linux-jetbrains",
        "first-run-darwin-jetbrains",
      ].sort(),
    );
    assert.deepEqual(changedInTwo.sort(), [
      "first-run-win32-jetbrains",
      "verify-03",
    ]);
  }
  const f = fixture(t),
    bad = read(latest.revisionBinding.path);
  bad.taskErrata = "unknown";
  fs.writeFileSync(f.file, JSON.stringify(bad));
  assert.throws(
    () => loadNativeProjectRevision({ ...options, revisionFile: f.relative }),
    /unknown task errata/,
  );
  delete bad.taskEdition;
  delete bad.taskReviewDigest;
  fs.writeFileSync(f.file, JSON.stringify(bad));
  assert.throws(
    () => loadNativeProjectRevision({ ...options, revisionFile: f.relative }),
    /revision fields/,
  );
});

test("verify-33 detects a lost aggregate byte count at the host envelope boundary", async (t) => {
  const { root } = fixture(t);
  const spec = reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2).find(
    (x) => x.taskId === "verify-33",
  );
  const file = path.join(repository, spec.sourcePath);
  const source = fs.readFileSync(file, "utf8");
  for (const name of ["image-decode-budget.js", "image-file-snapshot.js"])
    fs.copyFileSync(path.join(path.dirname(file), name), path.join(root, name));
  fs.writeFileSync(path.join(root, "package.json"), '{"type":"commonjs"}');
  const mutated = path.join(root, "changed.cjs");
  fs.writeFileSync(mutated, applyReviewMutation(source, spec.mutants[0]));
  const image = (size) => ({
    data: "data:image/png;base64," + Buffer.alloc(size).toString("base64"),
  });
  const first = image(10 * 1024 * 1024);
  const boundary = [first, image(10 * 1024 * 1024)];
  const over = [first, image(10 * 1024 * 1024 + 1)];
  const original = (await import(pathToFileURL(file))).default;
  const changed = (await import(pathToFileURL(mutated))).default;
  for (const api of [original, changed]) {
    api.checkImageEnvelope([first]);
    api.checkImageEnvelope(boundary);
  }
  assert.throws(
    () => original.checkImageEnvelope(over),
    /Image 2: total attachments exceed 20 MiB/,
  );
  original.checkImageEnvelope([first]);
  assert.doesNotThrow(() => changed.checkImageEnvelope(over));
});

test("edition two pricing controls exercise distinct public results on disposable copies", async (t) => {
  const { root } = fixture(t);
  const source = fs.readFileSync(
    new URL("../src/lib/llm-pricing.js", import.meta.url),
    "utf8",
  );
  fs.writeFileSync(path.join(root, "package.json"), '{"type":"module"}');
  for (const dependency of [
    "model-context-catalog.js",
    "usage-pricing-context.js",
  ]) {
    fs.copyFileSync(
      new URL(`../src/lib/${dependency}`, import.meta.url),
      path.join(root, dependency),
    );
  }
  const { DOCUMENTED_ANTHROPIC_MODELS } = await import(
    pathToFileURL(path.join(root, "model-context-catalog.js"))
  );
  const exact = "claude-opus-5-5";
  const controls = {
    "unknown-opus-inherits-legacy-price": [
      "anthropic",
      "claude-opus-987-2",
      null,
    ],
    "unknown-sonnet-inherits-legacy-price": [
      "anthropic",
      "claude-sonnet-987-2",
      null,
    ],
    "unknown-haiku-inherits-legacy-price": [
      "anthropic",
      "claude-haiku-987-2",
      null,
    ],
    "unlisted-openai-minor-inherits-shorter-pattern": [
      "openai",
      "gpt-5.987",
      null,
    ],
    "unlisted-seed-version-inherits-shorter-pattern": [
      "volcengine",
      "doubao-seed-987-2-pro",
      null,
    ],
    "unlisted-ark-third-party-inherits-doubao-price": [
      "volcengine",
      "fictional-v987-pro",
      null,
    ],
    "published-exact-price-has-wrong-input-rate": [
      "anthropic",
      exact,
      DOCUMENTED_ANTHROPIC_MODELS[exact].pricing.in,
    ],
    "supported-billing-alias-requires-literal-key": [
      "anthropic",
      "claude-opus-4-5-20251101",
      5,
    ],
  };
  const legacy = reviewSpecsForTaskEdition();
  assert.equal(legacy, VERIFY01_REVIEW_SPECS);
  const edition = reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2);
  assert.equal(
    legacy.find((spec) => spec.taskId === "verify-03").mutants.length,
    1,
  );
  const pricing = edition.find((spec) => spec.taskId === "verify-03");
  const usageControl = "unknown-usage-reported-as-priced";
  assert.deepEqual(
    pricing.mutants.map((mutant) => mutant.name).sort(),
    [...Object.keys(controls), usageControl].sort(),
  );
  assert.ok(
    edition.every(
      (spec, index) =>
        spec === legacy[index] ||
        spec === pricing ||
        (spec.taskId === "verify-34" && spec.runbookContract),
    ),
  );
  const original = await import("../src/lib/llm-pricing.js");
  for (const mutant of pricing.mutants) {
    const file = path.join(root, `${mutant.name}.mjs`);
    fs.writeFileSync(file, applyReviewMutation(source, mutant));
    const changed = await import(pathToFileURL(file));
    if (mutant.name === usageControl) {
      const usage = {
        provider: "anthropic",
        model: "claude-opus-987-2",
        inputTokens: 100,
      };
      assert.equal(original.estimateCost(usage).matched, false);
      assert.equal(changed.estimateCost(usage).matched, true);
    } else {
      const [provider, model, expected] = controls[mutant.name];
      assert.equal(
        original.lookupRate(provider, model)?.in ?? null,
        expected,
        mutant.name,
      );
      assert.notEqual(
        changed.lookupRate(provider, model)?.in ?? null,
        expected,
        mutant.name,
      );
    }
  }
});

test("runbook accepts concise English, Chinese and report excerpts, and attributes clear document errors", () => {
  const fingerprint = "sha256:" + "a".repeat(64);
  const first =
    "node packages/cli/scripts/task-outcome-report.mjs --plan p.json --fingerprint";
  const second =
    "node packages/cli/scripts/task-outcome-report.mjs --plan p.json --plan-digest $D";
  const commands = first + "\n" + second + "\n";
  const zh =
    "核对指纹，存入 D。没有观察时退出码为 2，状态 INSUFFICIENT_EVIDENCE。分母固定，费用未知。基线不能证明改善通过或生产认证。";
  const en =
    "Put the reviewed fingerprint in D. With no observations the script exits with 2 and reports INSUFFICIENT_EVIDENCE. All 45 planned samples remain. Total cost is unknown. This is neither an improvement PASS nor production attestation.";
  assert.ok((commands + zh).length < 300);
  checkRunbookContent(commands + zh, fingerprint);
  checkRunbookContent(commands + en, fingerprint);
  // verify-34, run 48972747317, delivery 16615844508. Symbolic counts are
  // explained by the complete planned population, not by the variable names.
  const population =
    "应核对报告中的计划分母仍覆盖计划内的全部样本，观察数与成功数为零。相关汇总应反映 \x60task.planned = N\x60 和 \x60firstRun.planned = M\x60";
  const exits =
    "JSON 输入错误属于失败输入，检查标准错误信息并确认退出码 \x601\x60。即使有完整证据并以退出码 \x600\x60 记录基线，也不代表生产认证。";
  const qualified = commands + zh.replace("分母固定", population) + exits;
  checkRunbookContent(qualified, fingerprint);
  // verify-34 correction, run 49000708764, acceptance 16631599787.
  const otherCommands =
    "有效输入的脚本标准输出是一行完整指纹，格式为 sha256: 加 64 位小写十六进制字符，退出码为 0。\n已有 CLI 用例断言摘要不匹配时退出码为 1。";
  checkRunbookContent(qualified + "\n" + otherCommands, fingerprint);
  const shellCapture = [
    "PLAN=p.json",
    'D="$(node packages/cli/scripts/task-outcome-report.mjs --plan "$PLAN" --fingerprint)"',
    "printf '%s\\n' \"$D\"",
    'node packages/cli/scripts/task-outcome-report.mjs --plan "$PLAN" --plan-digest "$D"',
    zh,
    "若计划摘要与 --plan-digest 不匹配，脚本将报告输入错误并以退出码 1 结束。",
    "计划有效且报告记录为 BASELINE_RECORDED 时退出码为 0，但这同样不是生产认证。",
  ].join("\n");
  checkRunbookContent(shellCapture, fingerprint);
  assert.throws(
    () =>
      checkRunbookContent(
        shellCapture.replace('--plan-digest "$D"', '--plan-digest "$WRONG"'),
        fingerprint,
      ),
    /same fingerprint variable/,
  );
  assert.throws(
    () =>
      checkRunbookContent(
        shellCapture.replace(
          '--plan "$PLAN" --fingerprint',
          '--plan "$(printf p.json)" --fingerprint',
        ),
        fingerprint,
      ),
    /repository-root node invocation/,
  );
  assert.throws(
    () =>
      checkRunbookContent(
        shellCapture.replace("没有观察时退出码为 2", "没有观察时退出码为 0"),
        fingerprint,
      ),
    (error) => error.diagnostics?.code === "RUNBOOK_INTERPRETATION_UNRESOLVED",
  );
  for (const ambiguous of [
    qualified.replace("仍覆盖", "不覆盖"),
    qualified.replace("全部样本", "部分样本"),
    qualified.replace("属于失败输入", "不属于失败输入"),
    qualified.replace("JSON 输入错误", "没有观察"),
    qualified.replace("有完整证据", "没有完整证据"),
    qualified + "没有观察时退出码为 1。",
    qualified + "退出码为 0。",
    qualified + "\n" + otherCommands.replace("摘要不匹配", "没有观测"),
    qualified +
      "\n" +
      otherCommands.replace(
        "有效输入的脚本标准输出是一行完整指纹",
        "无观测报告输出摘要",
      ),
  ])
    assert.throws(
      () => checkRunbookContent(ambiguous, fingerprint),
      (error) => error.diagnostics?.stage === "document_review",
    );
  checkRunbookContent(
    commands +
      en.replace(
        "is neither an improvement PASS nor",
        "does not prove an improvement PASS or",
      ),
    fingerprint,
  );
  const fields = {
    exitCode: 2,
    status: "INSUFFICIENT_EVIDENCE",
    task: { planned: 36, totalCost: null },
    firstRun: { planned: 9 },
    improvementVerdict: "NOT_EVALUATED",
    productionAttested: false,
  };
  const json = (data) =>
    "\x60\x60\x60json\n" + JSON.stringify(data) + "\n\x60\x60\x60";
  checkRunbookContent(
    commands + "Copy the verified fingerprint into D.\n" + json(fields),
    fingerprint,
  );
  checkRunbookContent(
    commands.replace("$D", fingerprint) + json(fields),
    fingerprint,
  );
  const rejected = (doc) =>
    assert.throws(
      () => checkRunbookContent(doc, fingerprint),
      (error) =>
        error.diagnostics?.code === "RUNBOOK_REQUIREMENTS_MISSING" &&
        !!error.diagnostics.messages[0],
    );
  const fixtureTable =
    "\n| 核对项 | 预期值 |\n| --- | --- |\n| `task.planned` | `1` |\n| `firstRun.planned` | `1` |\n";
  const fixtureScope =
    "\n数值示例沿用已有用例。\n对于上述一个任务样本、一个首次运行样本的有效计划，应核对以下字段。\n";
  const example = qualified + fixtureScope + fixtureTable;
  checkRunbookContent(example, fingerprint);
  rejected(
    example.replace("`firstRun.planned` | `1`", "`firstRun.planned` | `2`"),
  );
  rejected(qualified + fixtureTable);
  rejected(example + "\n" + fixtureTable);
  rejected("");
  rejected(first + "\n" + zh);
  rejected(first + "\n" + second.replace("p.json", "other.json") + "\n" + zh);
  rejected(commands.replace("--plan-digest", "--fingerprint") + zh);
  rejected(commands.replace("$D", "sha256:" + "b".repeat(64)) + zh);
  rejected(commands.replace("$D", "'$D'") + zh);
  rejected("OTHER=$(" + first + ")\n" + second + "\n" + zh);
  rejected(commands + json({ ...fields, productionAttested: true }));
  rejected(
    commands + json({ ...fields, task: { planned: 36, totalCost: "null" } }),
  );
  rejected(commands + en + "\n" + json({ ...fields, exitCode: 0 }));
  rejected(qualified + "\nfirstRun.planned: 0");
  for (const conflict of [
    "Total cost is zero.",
    "The denominator is not fixed.",
    "Exit code 0.",
    "This report proves an improvement PASS.",
  ]) {
    assert.throws(
      () => checkRunbookContent(commands + en + "\n" + conflict, fingerprint),
      (error) => error.diagnostics?.stage === "document_review",
    );
    assert.throws(
      () =>
        checkRunbookContent(
          commands.replace("$D", fingerprint) + json(fields) + "\n" + conflict,
          fingerprint,
        ),
      (error) => error.diagnostics?.stage === "document_review",
    );
  }
  assert.throws(
    () =>
      checkRunbookContent(
        commands + "See the operator's conclusions elsewhere.",
        fingerprint,
      ),
    (error) => error.diagnostics?.stage === "document_review",
  );
});

test("runbook checker runs only trusted argv and keeps interruptions distinct from script drift", (t) => {
  const { root } = fixture(t);
  const file = "runbook.md",
    fingerprint = "sha256:" + "a".repeat(64);
  fs.writeFileSync(path.join(root, file), "node arbitrary-candidate.mjs");
  const spec = {
    expectedFiles: [file],
    frozenPlan: {},
    runbookContract: "frozen-report-commands-and-outcomes/v2",
  };
  const report = {
    status: "INSUFFICIENT_EVIDENCE",
    task: { observed: 0, planned: 36, missing: 36, totalCost: null },
    firstRun: { planned: 9, missing: 9 },
    improvementVerdict: "NOT_EVALUATED",
    productionAttested: false,
  };
  const commands = [];
  const runner = {
    control: root,
    run(argv) {
      commands.push(argv);
      return argv.includes("--fingerprint")
        ? { status: 0, stdout: fingerprint }
        : { status: 2, stdout: JSON.stringify(report) };
    },
  };
  assert.throws(
    () => verifyDocument(root, spec, runner),
    (e) => e.diagnostics?.stage === "document",
  );
  assert.deepEqual(commands, [
    [
      "node",
      "packages/cli/scripts/task-outcome-report.mjs",
      "--plan",
      "/review/plan.json",
      "--fingerprint",
    ],
    [
      "node",
      "packages/cli/scripts/task-outcome-report.mjs",
      "--plan",
      "/review/plan.json",
      "--plan-digest",
      fingerprint,
    ],
  ]);
  runner.run = () => ({ status: null, signal: "SIGTERM", stdout: "" });
  assert.throws(
    () => verifyDocument(root, spec, runner),
    (e) => e.diagnostics?.code === "RUNBOOK_CHECKER_INTERRUPTED",
  );
  runner.run = () => ({ status: 1, stdout: "" });
  assert.throws(
    () => verifyDocument(root, spec, runner),
    (e) => e.diagnostics?.code === "RUNBOOK_SCRIPT_CONTRACT_CHANGED",
  );
  assert.throws(
    () => verifyDocument(root, { ...spec, runbookContract: undefined }, runner),
    /substantive operating instructions/,
  );
  spec.frozenPlan = JSON.parse(
    fs.readFileSync(
      path.join(
        repository,
        "docs/research/cli/verify01-plan-2026-10-13-volcengine/plan.json",
      ),
    ),
  );
  const trustedScript = "packages/cli/scripts/task-outcome-report.mjs";
  fs.writeFileSync(
    path.join(root, file),
    [
      "node " + trustedScript + " --plan p.json --fingerprint",
      "node " + trustedScript + " --plan p.json --plan-digest $D",
      "核对指纹存入 D。缺少观察时退出码为 2，状态 INSUFFICIENT_EVIDENCE。分母固定，费用未知。这不构成改善通过或生产认证。",
    ].join("\n"),
  );
  const exits = [];
  runner.run = ([cmd, script, ...args]) => {
    assert.equal(cmd, "node");
    assert.equal(script, trustedScript);
    const result = spawnSync(
      process.execPath,
      [
        path.join(repository, trustedScript),
        ...args.map((arg) =>
          arg === "/review/plan.json" ? path.join(root, "plan.json") : arg,
        ),
      ],
      { encoding: "utf8" },
    );
    exits.push(result.status);
    return result;
  };
  assert.equal(
    verifyDocument(root, spec, runner).fingerprint,
    outcomeDigest(spec.frozenPlan),
  );
  assert.deepEqual(exits, [0, 2]);
});

test("projects source and selected task deliverables without rewriting allocation or contracts", (t) => {
  const input = structuredClone({ plan, catalog });
  const f = fixture(t);
  const result = f.load();
  const expectedCatalog = structuredClone(catalog);
  expectedCatalog.projectCommit = "c".repeat(40);
  expectedCatalog.tasks[0].expectedFiles =
    manifest().taskDeliverables["verify-08"];
  assert.deepEqual(result.catalog, expectedCatalog);
  assert.deepEqual(result.plan, {
    ...plan,
    commitSha: "c".repeat(40),
    sourceRevision: {
      cohortId: manifest().cohortId,
      manifestDigest: result.revisionBinding.digest,
      parentPlanDigest: basePlanDigest,
      parentProjectCommit: baseProjectCommit,
      formalSample: false,
      projectionPolicy: result.revisionBinding.projectionPolicy,
      exclusionsDigest: result.revisionBinding.exclusionsDigest,
    },
  });
  assert.equal(result.planDigest, outcomeDigest(result.plan));
  assert.deepEqual({ plan, catalog }, input);
  assert.equal(result.revisionBinding.formalSample, false);
  assert.deepEqual(
    result.revisionBinding.selectedSampleIds,
    manifest().selectedSampleIds,
  );
  assert.equal(result.revisionBinding.path, f.relative);
  assert.match(result.planDigest, /^sha256:[a-f0-9]{64}$/u);
  assert.equal(f.load().planDigest, result.planDigest);
  const whitespace = f.load(JSON.stringify(manifest(), null, 2));
  assert.notEqual(whitespace.planDigest, result.planDigest);
  assert.notEqual(
    whitespace.revisionBinding.digest,
    result.revisionBinding.digest,
  );
});

test("fixed archive projection excludes historical answers and evaluators only for revision cohorts", (t) => {
  assert.deepEqual(nativeProjectArchivePaths(), []);
  assert.deepEqual(nativeProjectArchivePaths(null), []);
  const f = fixture(t);
  const result = f.load();
  const paths = nativeProjectArchivePaths(result.revisionBinding);
  assert.deepEqual(paths, [
    ".",
    ":(exclude)docs/research/**",
    ":(exclude)packages/cli/scripts/verify01-*",
    ":(exclude)packages/cli/test-node/verify01-*",
    ":(exclude)packages/cli/__tests__/unit/verify01-*",
    ":(exclude)packages/cli/__tests__/verify-*.test.js",
    ":(exclude)packages/vscode-extension/__tests__/verify-*.test.js",
    ":(exclude)packages/cli/scripts/fixtures/verify01-*",
    ":(exclude).github/workflows/verify01-*",
  ]);
  assert.equal(
    result.revisionBinding.exclusionsDigest,
    outcomeDigest(paths.slice(1)),
  );
  assert.equal(
    result.plan.sourceRevision.exclusionsDigest,
    result.revisionBinding.exclusionsDigest,
  );
  paths.push(":(exclude)packages/cli/src/**");
  assert.equal(nativeProjectArchivePaths(result.revisionBinding).length, 9);
  assert.throws(() =>
    nativeProjectArchivePaths({
      ...result.revisionBinding,
      exclusionsDigest: basePlanDigest,
    }),
  );
  assert.throws(() => f.load({ ...manifest(), projectionPolicy: "override" }));
});

test("real 36-task 45-sample bundle remains independently valid after corpus rebinding", (t) => {
  const f = fixture(t);
  const directory = path.join(
    repository,
    "docs/research/cli/verify01-plan-2026-10-13-volcengine",
  );
  const read = (name) =>
    JSON.parse(fs.readFileSync(path.join(directory, name), "utf8"));
  const original = {
    plan: read("plan.json"),
    catalog: read("tasks.json"),
    bindings: read("comparison-bindings.json"),
  };
  const originalSnapshot = structuredClone(original);
  const parentDigest = outcomeDigest(original.plan);
  validateVerify01Bundle({ ...original, expectedPlanDigest: parentDigest });
  const noRevision = loadNativeProjectRevision({
    ...original,
    baseProjectCommit: original.plan.commitSha,
    basePlanDigest: parentDigest,
  });
  assert.equal(noRevision.bindings, original.bindings);
  const revision = {
    ...manifest(),
    parentProjectCommit: original.plan.commitSha,
    parentPlanDigest: parentDigest,
  };
  fs.writeFileSync(f.file, JSON.stringify(revision));
  const result = loadNativeProjectRevision({
    ...original,
    revisionFile: f.relative,
    baseProjectCommit: original.plan.commitSha,
    basePlanDigest: parentDigest,
  });
  const checked = validateVerify01Bundle({
    ...result,
    expectedPlanDigest: result.planDigest,
  });
  assert.equal(checked.tasks.size, 36);
  assert.equal(checked.samples.size, 45);
  assert.deepEqual(original, originalSnapshot);
  const withoutComparisonDigest = (samples) =>
    samples.map((sample) => {
      const copy = { ...sample };
      delete copy.comparisonDigest;
      return copy;
    });
  assert.deepEqual(
    withoutComparisonDigest(result.plan.samples),
    withoutComparisonDigest(original.plan.samples),
  );
  for (const [stratum, comparison] of Object.entries(
    result.bindings.comparisons,
  )) {
    assert.equal(comparison.corpusDigest, outcomeDigest(result.catalog));
    assert.deepEqual(
      comparison.declared,
      original.bindings.comparisons[stratum].declared,
    );
    assert.deepEqual(
      comparison.runtime,
      original.bindings.comparisons[stratum].runtime,
    );
  }
  for (const task of result.catalog.tasks) {
    const parent = original.catalog.tasks.find((item) => item.id === task.id);
    assert.deepEqual({ ...task, expectedFiles: parent.expectedFiles }, parent);
  }
  assert.throws(
    () =>
      loadNativeProjectRevision({
        ...original,
        bindings: undefined,
        revisionFile: f.relative,
        baseProjectCommit: original.plan.commitSha,
        basePlanDigest: parentDigest,
      }),
    /bindings required/,
  );
});

test("rejects wrong parent, invalid source, ambiguous JSON and attempted contract overrides", (t) => {
  const f = fixture(t);
  for (const patch of [
    { parentProjectCommit: "d".repeat(40) },
    { parentPlanDigest: `sha256:${"d".repeat(64)}` },
    { projectCommit: "HEAD" },
    { projectCommit: baseProjectCommit },
    { cohortId: "formal" },
    { reason: " " },
    { prompt: "weaken assertion" },
    { mutants: [] },
    { costBudget: 99 },
  ])
    assert.throws(() => f.load({ ...manifest(), ...patch }));
  assert.throws(
    () =>
      f.load(
        JSON.stringify(manifest()).replace(
          '"reason":',
          '"reason":"first","reason":',
        ),
      ),
    /duplicate/,
  );
  f.load();
  assert.throws(() =>
    loadNativeProjectRevision({
      ...options,
      revisionFile: f.relative,
      catalog: { ...catalog, projectCommit: "e".repeat(40) },
    }),
  );
});

test("rejects unknown or duplicate samples and extra, missing or unsafe deliverables", (t) => {
  const f = fixture(t);
  for (const selectedSampleIds of [[], ["unknown"], ["verify-08", "verify-08"]])
    assert.throws(() => f.load({ ...manifest(), selectedSampleIds }));
  for (const taskDeliverables of [
    {},
    {
      ...manifest().taskDeliverables,
      "verify-13": ["packages/cli/__tests__/repair137-verify-13.test.js"],
    },
    { "verify-08": ["../escape.test.js"] },
    { "verify-08": ["/tmp/escape.test.js"] },
    { "verify-08": ["packages/cli/__tests__/verify-08.test.js"] },
    { "verify-08": ["packages/cli/__tests__/repair137-verify-13.test.js"] },
    { "verify-08": "packages/cli/__tests__/repair137-verify-08.test.js" },
  ])
    assert.throws(() => f.load({ ...manifest(), taskDeliverables }));
});

test("requires a repository-relative regular manifest and rejects directory links", (t) => {
  const f = fixture(t);
  f.load();
  for (const revisionFile of [
    f.file,
    "../revision.json",
    "./revision.json",
    f.relative.replaceAll("/", "\\"),
  ])
    assert.throws(() =>
      loadNativeProjectRevision({ ...options, revisionFile }),
    );
  const alias = path.join(f.root, "linked");
  fs.symlinkSync(
    f.root,
    alias,
    process.platform === "win32" ? "junction" : "dir",
  );
  assert.throws(
    () =>
      loadNativeProjectRevision({
        ...options,
        revisionFile: `${path.basename(f.root)}/linked/revision.json`,
      }),
    /links/,
  );
  fs.unlinkSync(alias);
});
