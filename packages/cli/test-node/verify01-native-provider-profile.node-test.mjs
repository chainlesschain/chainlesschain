import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import {
  nativeProviderProfile,
  assertNativeProviderIdentity,
  assertNativePrereleaseProject,
} from "../scripts/verify01-native-provider-profile.mjs";
import { nativeEnvironment } from "../scripts/verify01-native-task-campaign.mjs";
import { resolveLlmConnection } from "../src/lib/llm-connection-resolution.js";
import { inspectModelTrace } from "../scripts/verify01-volcengine-task-diagnostic.mjs";
import { DIAGNOSTIC } from "../scripts/verify01-volcengine-task-diagnostic.mjs";
import { loadNativeProjectRevision } from "../scripts/verify01-project-revision.mjs";
import { validateNativePackageSetFile } from "../scripts/verify01-native-retest-plan.mjs";

test("LK candidate acceptance binds an explicit frozen-project subset independently of the runtime", () => {
  const packages = validateNativePackageSetFile(
    "docs/research/cli/verify01-package-sets/2026-11-24-lk-prerelease163.json",
  );
  const { prepublication } = JSON.parse(packages.bytes);
  const sourceSha = "d".repeat(40);
  const project = {
    projectCommit: DIAGNOSTIC.projectCommit,
    planDigest: DIAGNOSTIC.planDigest,
    revisionBinding: null,
  };
  assert.notEqual(prepublication.sourceCommit, project.projectCommit);
  const profile = nativeProviderProfile("lk");
  const hash = (value) =>
    `sha256:${createHash("sha256").update(value).digest("hex")}`;
  const modelTransport = {
    provider: profile.provider,
    runtimeProvider: profile.runtimeProvider,
    model: profile.model,
    endpoint: profile.policy.endpoint,
    policyDigest: hash(JSON.stringify(profile.policy)),
    defaultThinkingPreserved: true,
    formalSample: false,
  };
  const summary = {
    executionSourceCommit: sourceSha,
    projectCommit: project.projectCommit,
    planDigest: project.planDigest,
    cohortKind: profile.cohortKind,
    selectionScope: "operator-subset",
    selectedSampleIds: ["verify-04"],
    versions: packages.versions,
    packageSetDigest: packages.packageSetDigest,
    prepublication,
    modelTransport,
  };
  summary.executionIdentityDigest = hash(
    JSON.stringify({
      sourceSha,
      taskPlanDigest: project.planDigest,
      versions: packages.versions,
      packageSetDigest: packages.packageSetDigest,
      modelTransport,
    }),
  );
  assert.equal(
    assertNativeProviderIdentity(summary, "lk", sourceSha, packages, project),
    summary.executionIdentityDigest,
  );
  assert.throws(
    () =>
      assertNativeProviderIdentity(
        { ...summary, selectionScope: "full-native-group" },
        "lk",
        sourceSha,
        packages,
        project,
      ),
    /explicit samples/u,
  );
  assert.throws(() =>
    assertNativeProviderIdentity(
      {
        ...summary,
        prepublication: {
          ...prepublication,
          sourceCommit: project.projectCommit,
        },
      },
      "lk",
      sourceSha,
      packages,
      project,
    ),
  );

  const selected = { ...project, provider: "lk", sampleIds: ["verify-04"] };
  assert.throws(() =>
    assertNativePrereleaseProject(prepublication, {
      ...selected,
      revisionBinding: {},
    }),
  );
  assert.throws(() =>
    assertNativePrereleaseProject(prepublication, {
      ...selected,
      projectCommit: prepublication.sourceCommit,
    }),
  );
  const repaired = { ...selected, provider: "openai", revisionBinding: {} };
  assert.throws(
    () => assertNativePrereleaseProject(prepublication, repaired),
    /source must match/u,
  );
  assert.doesNotThrow(() =>
    assertNativePrereleaseProject(prepublication, {
      ...repaired,
      projectCommit: prepublication.sourceCommit,
    }),
  );
});

test("LK v2 repaired-source candidates bind the engine and project before a full round", () => {
  const base = new URL(
    "../../../docs/research/cli/verify01-plan-2026-10-13-volcengine/plan.json",
    import.meta.url,
  );
  const plan = JSON.parse(fs.readFileSync(base, "utf8"));
  const projectCommit = "c".repeat(40);
  const candidate = { sourceCommit: projectCommit };
  const revisionBinding = {
    schema: "chainlesschain.verify01-project-revision/v2",
    parentProjectCommit: DIAGNOSTIC.projectCommit,
    parentPlanDigest: DIAGNOSTIC.planDigest,
    projectCommit,
    selectedSampleIds: plan.samples.map((sample) => sample.id),
  };
  const project = { provider: "lk", projectCommit, revisionBinding };
  assert.doesNotThrow(() => assertNativePrereleaseProject(candidate, project));
  assert.doesNotThrow(() =>
    assertNativePrereleaseProject(candidate, {
      ...project,
      sampleIds: ["verify-04"],
    }),
  );
  for (const patch of [
    { projectCommit: "d".repeat(40) },
    { sampleIds: [] },
    { sampleIds: ["verify-99"] },
    { sampleIds: ["verify-04", "verify-04"] },
    { revisionBinding: { ...revisionBinding, projectCommit: "d".repeat(40) } },
    {
      revisionBinding: {
        ...revisionBinding,
        parentProjectCommit: "d".repeat(40),
      },
    },
    {
      revisionBinding: {
        ...revisionBinding,
        parentPlanDigest: "sha256:" + "d".repeat(64),
      },
    },
    {
      revisionBinding: { ...revisionBinding, selectedSampleIds: ["verify-04"] },
    },
    {
      revisionBinding: {
        ...revisionBinding,
        schema: "chainlesschain.verify01-project-revision/v1",
      },
    },
  ])
    assert.throws(() =>
      assertNativePrereleaseProject(candidate, { ...project, ...patch }),
    );
  assert.throws(() =>
    assertNativePrereleaseProject({ sourceCommit: "d".repeat(40) }, project),
  );

  const planDigest = `sha256:${"e".repeat(64)}`;
  const comparison = {
    sourceCommit: "d".repeat(40),
    comparisonProject: { commit: projectCommit, planDigest },
  };
  const frozenProject = { ...project, planDigest };
  assert.doesNotThrow(() =>
    assertNativePrereleaseProject(comparison, frozenProject),
  );
  for (const patch of [
    { provider: "openai" },
    { projectCommit: comparison.sourceCommit },
    { planDigest: DIAGNOSTIC.planDigest },
    { revisionBinding: null },
    {
      revisionBinding: { ...revisionBinding, selectedSampleIds: ["verify-03"] },
    },
    { sampleIds: ["verify-99"] },
  ]) {
    assert.throws(() =>
      assertNativePrereleaseProject(comparison, { ...frozenProject, ...patch }),
    );
  }
});

test("trace identity follows the selected provider and rejects mismatched usage", () => {
  const original = nativeProviderProfile();
  const selected = nativeProviderProfile("openai");
  const events = (profile) => [
    {
      type: "system",
      subtype: "init",
      provider: profile.provider,
      model: profile.model,
      permission_mode: "acceptEdits",
      tools: [],
    },
    {
      type: "token_usage",
      provider: profile.provider,
      model: profile.model,
      usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
    },
  ];
  const inspect = (rows, options) =>
    inspectModelTrace(
      rows.map((row) => JSON.stringify(row)).join("\n"),
      [],
      os.tmpdir(),
      options,
    );
  assert.equal(inspect(events(original)).identity, true);
  assert.equal(inspect(events(selected)).identity, false);
  const options = {
    expectedProvider: selected.provider,
    expectedModel: selected.model,
  };
  const matched = inspect(events(selected), options);
  assert.equal(matched.identity, true);
  assert.equal(
    matched.pass,
    false,
    "identity alone cannot replace terminal evidence",
  );
  for (const index of [0, 1]) {
    for (const field of ["provider", "model"]) {
      const mismatch = events(selected);
      mismatch[index][field] = original[field];
      assert.equal(inspect(mismatch, options).identity, false);
    }
  }
});

test("OpenAI selection binds the model, endpoint and key slot without changing the original provider", () => {
  const original = nativeProviderProfile();
  assert.equal(original.provider, "volcengine");
  assert.equal(original.keyEnvironment, "VOLCENGINE_API_KEY");
  const selected = nativeProviderProfile("openai");
  assert.equal(selected.provider, "openai");
  assert.equal(selected.model, "gpt-6.1-sol");
  assert.equal(selected.keyEnvironment, "OPENAI_API_KEY");
  assert.equal(selected.policy.endpoint, "https://api.openai.com/v1/responses");
  assert.equal(selected.policy.formalSample, false);
  assert.equal(selected.defaultThinkingPreserved, true);
  assert.equal(nativeProviderProfile().provider, "volcengine");
  assert.throws(
    () => nativeProviderProfile("custom"),
    /unsupported diagnostic provider/u,
  );
});

test("isolated OpenAI children receive only their broker capability in the correct provider slot", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-openai-env-"));
  try {
    const home = path.join(root, "home");
    const profile = path.join(home, ".chainlesschain");
    fs.mkdirSync(profile, { recursive: true });
    const env = nativeEnvironment(
      root,
      home,
      profile,
      ["test/fixture.test.js"],
      "scoped-offline-capability",
      "openai",
    );
    assert.equal(env.OPENAI_API_KEY, "scoped-offline-capability");
    assert.equal(env.VOLCENGINE_API_KEY, undefined);
    assert.equal(env.CC_API_KEY, undefined);
    assert.equal(env.CC_FORMAL_QUALITY_EVAL_PROVIDER, "openai");
    assert.equal(
      env.CC_FORMAL_QUALITY_EVAL_ALLOWED_FILES,
      '["test/fixture.test.js"]',
    );
    assert.equal(env.CHAINLESSCHAIN_HOME, profile);
    assert.equal(env.CC_MAX_RETRIES, "0");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a native child can use its explicit capability at the operator broker", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-broker-env-"));
  try {
    const home = path.join(root, "home");
    const profile = path.join(home, ".chainlesschain");
    fs.mkdirSync(profile, { recursive: true });
    const capability = "scoped-offline-capability";
    const env = nativeEnvironment(
      root,
      home,
      profile,
      [],
      capability,
      "volcengine",
    );
    const options = {
      provider: "volcengine",
      baseUrl: "http://127.0.0.1:3100/v1",
    };
    assert.equal(env.VOLCENGINE_API_KEY, capability);
    assert.equal(env.OPENAI_API_KEY, undefined);
    assert.equal(resolveLlmConnection(options, [], { env }).apiKey, capability);
    assert.equal(
      resolveLlmConnection(options, [], {
        env: { VOLCENGINE_API_KEY: capability },
      }).apiKey,
      null,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("acceptance rejects a different provider, source, policy or package identity", () => {
  const sha = "a".repeat(40);
  const hash = (value) =>
    `sha256:${createHash("sha256").update(value).digest("hex")}`;
  const profile = nativeProviderProfile("openai");
  const packageBinding = {
    versions: { cli: "0.166.133" },
    packageSetDigest: "sha256:offline-package",
  };
  const summary = {
    executionSourceCommit: sha,
    cohortKind: "new-openai-provider-diagnostic",
    planDigest: "sha256:offline-task-catalogue",
    ...packageBinding,
    modelTransport: {
      provider: profile.provider,
      model: profile.model,
      endpoint: profile.policy.endpoint,
      policyDigest: hash(JSON.stringify(profile.policy)),
      defaultThinkingPreserved: true,
      formalSample: false,
    },
  };
  summary.executionIdentityDigest = hash(
    JSON.stringify({
      sourceSha: sha,
      taskPlanDigest: summary.planDigest,
      versions: summary.versions,
      packageSetDigest: summary.packageSetDigest,
      modelTransport: summary.modelTransport,
    }),
  );
  assert.equal(
    assertNativeProviderIdentity(summary, "openai", sha, packageBinding),
    summary.executionIdentityDigest,
  );
  for (const mutate of [
    (value) => {
      value.modelTransport.provider = "volcengine";
    },
    (value) => {
      value.modelTransport.policyDigest = "sha256:substituted";
    },
    (value) => {
      value.modelTransport.formalSample = true;
    },
    (value) => {
      value.executionSourceCommit = "b".repeat(40);
    },
    (value) => {
      value.versions.cli = "0.166.132";
    },
    (value) => {
      value.cohortKind = "original-frozen-evaluation";
    },
    (value) => {
      value.executionIdentityDigest = "sha256:substituted";
    },
  ]) {
    const tampered = structuredClone(summary);
    mutate(tampered);
    assert.throws(() =>
      assertNativeProviderIdentity(tampered, "openai", sha, packageBinding),
    );
  }
});

test("LK workflow dispatch selects the registered project and requires an explicit prerelease manifest", (t) => {
  const repository = fileURLToPath(new URL("../../../", import.meta.url));
  const workflow = fs.readFileSync(
    path.join(
      repository,
      ".github/workflows/verify01-native-task-campaign.yml",
    ),
    "utf8",
  );
  // The hosted workflow runs these Node tests with only the operator's
  // production workspaces installed. Read the folded expressions and their
  // dispatch defaults directly so the test needs no YAML dev dependency.
  const inputBlock = workflow.match(
    /^    inputs:\r?\n((?: +[^\n]*\r?\n|\r?\n)+)/mu,
  )?.[1];
  assert.ok(inputBlock, "workflow dispatch inputs exist");
  const defaults = Object.fromEntries(
    [...inputBlock.matchAll(/^      (\w+):\r?\n((?: {8}[^\n]*\r?\n)+)/gmu)].map(
      ([, key, definition]) => {
        const value = definition.match(/^        default: (\S+)\s*$/mu)?.[1];
        return [key, value === '""' ? "" : value];
      },
    ),
  );
  assert.equal(defaults.package_set, "latest");
  assert.equal(defaults.confirm_live, "false");
  assert.match(workflow, /^on:\r?\n  workflow_dispatch:/mu);
  assert.equal(defaults.package_set_file, "");
  assert.equal(defaults.project_revision_file, "");
  assert.equal(defaults.accept_existing_run, "");
  const selector = workflow.match(
    /^        id: select\r?\n[\s\S]*?<<'NODE'\r?\n([\s\S]+?)^          NODE\s*$/mu,
  )?.[1];
  assert.ok(selector, "execute the exact workflow selection step");
  const folder = fs.mkdtempSync(
    path.join(os.tmpdir(), "cc-lk-workflow-selection-"),
  );
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const packageDir = "docs/research/cli/verify01-package-sets/";
  const publicFile =
    packageDir + "2026-12-12-lk-public185-task-edition-2-errata-2.json";
  const unattendedPublic =
    packageDir + "2026-12-14-lk-public185-task-edition-2-errata-8.json";
  const threeCorrections =
    packageDir + "2026-12-19-lk-public192-errata23-v8-three-corrections.json";
  const candidateFile = publicFile.replace("public185", "candidate185");
  const releaseFile = publicFile.replace("public185", "release186");
  const olderPublic = publicFile.replace("errata-2", "errata-1");
  const olderCandidate = candidateFile.replace("errata-2", "errata-1");
  const baseLatest = packageDir + "2026-10-18-latest.json";
  const projectFor = (file) =>
    JSON.parse(fs.readFileSync(path.join(repository, file), "utf8")).cohort
      .projectSelection;
  function check(choices, expectedPackage, expectedRevision, error) {
    const inputs = { ...defaults, provider: "lk", ...choices };
    // These two GitHub expressions use string inputs, comparisons, && and ||.
    function evaluate(key) {
      const lines = workflow.match(
        new RegExp(`^  ${key}: >-\\r?\\n((?: {4}[^\\n]+\\r?\\n)+)`, "mu"),
      )?.[1];
      const expression = lines
        ?.trim()
        .match(/^\$\{\{\s*([\s\S]*?)\s*\}\}$/u)?.[1];
      assert.ok(expression, `expected a folded workflow expression for ${key}`);
      return runInNewContext(expression, { inputs });
    }
    const packageFile = evaluate("NATIVE_PACKAGE_SET_FILE");
    const revisionFile = evaluate("NATIVE_PROJECT_REVISION_FILE");
    assert.equal(packageFile, expectedPackage);
    assert.equal(revisionFile, expectedRevision);
    const output = path.join(folder, "output");
    fs.writeFileSync(output, "");
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", selector],
      {
        cwd: repository,
        encoding: "utf8",
        env: {
          ...process.env,
          NATIVE_PROVIDER: "lk",
          NATIVE_PACKAGE_SET_FILE: packageFile,
          NATIVE_PROJECT_REVISION_FILE: revisionFile,
          PACKAGE_SET_SELECTION: inputs.package_set,
          HOST_SELECTION: "windows",
          ENTRY_SELECTION: "jetbrains",
          SAMPLE_SELECTION: "verify-03",
          LK_CREDENTIAL_PRESENT: "true",
          DELIVERY_RUN: inputs.accept_existing_run,
          DELIVERY_COMMIT: inputs.accept_existing_commit,
          GITHUB_OUTPUT: output,
          FRESH_VOLCENGINE_ROUND: "false",
          REPAIR_RUN: inputs.repair_existing_run || "",
          REPAIR_COMMIT: inputs.repair_existing_commit || "",
          RESUME_ROUND: choices.repair_existing_round || "1",
        },
      },
    );
    if (error) {
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, error);
    } else {
      assert.equal(result.status, 0, result.stderr);
      const enabled =
        !inputs.accept_existing_run && packageFile === threeCorrections;
      assert.match(
        fs.readFileSync(output, "utf8"),
        new RegExp(`^third_repair=${enabled}$`, "mu"),
      );
    }
  }
  check({}, threeCorrections, projectFor(threeCorrections));
  const twoCorrections = threeCorrections.replace("-three-corrections", "");
  check(
    { package_set_file: twoCorrections },
    twoCorrections,
    projectFor(twoCorrections),
  );
  const resumeThird = {
    repair_existing_run: "48946792192",
    repair_existing_commit: "8c6a0e1f8475fe41386fb1b08b95856bbbd6eb15",
    repair_existing_round: "3",
  };
  check(
    { ...resumeThird, package_set_file: threeCorrections },
    threeCorrections,
    projectFor(threeCorrections),
  );
  check(
    { ...resumeThird, package_set_file: twoCorrections },
    twoCorrections,
    projectFor(twoCorrections),
    /resuming a later correction requires an authorized correction round/,
  );
  check(
    { package_set_file: unattendedPublic },
    unattendedPublic,
    projectFor(unattendedPublic),
  );
  check({ package_set_file: publicFile }, publicFile, projectFor(publicFile));
  check(
    { package_set: "prerelease", package_set_file: candidateFile },
    candidateFile,
    projectFor(candidateFile),
  );
  check(
    {
      package_set: "prerelease",
      package_set_file: releaseFile,
      project_revision_file: projectFor(releaseFile),
    },
    releaseFile,
    projectFor(releaseFile),
  );
  for (const file of [
    olderPublic,
    publicFile.replace("-errata-2", ""),
    packageDir + "2026-12-12-lk-public184-verified-repair.json",
  ])
    check({ package_set_file: file }, file, projectFor(file));
  for (const file of [olderCandidate, candidateFile.replace("-errata-2", "")])
    check(
      { package_set: "prerelease", package_set_file: file },
      file,
      projectFor(file),
    );
  check(
    { package_set: "prerelease" },
    "",
    "",
    /prerelease selection requires an explicit committed candidate package identity/,
  );
  const receipt = {
    accept_existing_run: "48946792192",
    accept_existing_commit: "8c6a0e1f8475fe41386fb1b08b95856bbbd6eb15",
  };
  check(receipt, baseLatest, "");
  check(
    {
      ...receipt,
      package_set_file: olderPublic,
      project_revision_file: projectFor(olderPublic),
    },
    olderPublic,
    projectFor(olderPublic),
  );
});

test("the real acceptance workflow binds explicit repaired source and rejects substituted identities", (t) => {
  const repository = fileURLToPath(new URL("../../../", import.meta.url));
  const workflow = fs.readFileSync(
    path.join(
      repository,
      ".github/workflows/verify01-native-task-campaign.yml",
    ),
    "utf8",
  );
  const step = workflow
    .split("- name: Bind fresh provider delivery identity before acceptance")[1]
    .split("- name: Pin independent Linux checker image")[0];
  const script = step.match(/<<'NODE'\r?\n([\s\S]+?)\r?\n\s+NODE/u)?.[1];
  assert.ok(script, "execute the exact workflow identity step");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-provider-identity-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const delivery = path.join(root, "native-delivery");
  fs.mkdirSync(delivery);
  const sourceSha = "a".repeat(40);
  const packageFile =
    "docs/research/cli/verify01-package-sets/2026-10-31-openai-136.json";
  const packages = validateNativePackageSetFile(packageFile);
  const hash = (value) =>
    `sha256:${createHash("sha256").update(value).digest("hex")}`;
  const planRoot = path.join(
    repository,
    "docs/research/cli/verify01-plan-2026-10-13-volcengine",
  );
  const read = (name) =>
    JSON.parse(fs.readFileSync(path.join(planRoot, name), "utf8"));
  for (const [provider, revisionFile] of [
    ["openai", undefined],
    ["openai", "docs/research/cli/verify01-openai-137/project-revision.json"],
    ["volcengine", undefined],
  ]) {
    const profile = nativeProviderProfile(provider);
    const project = loadNativeProjectRevision({
      revisionFile,
      plan: read("plan.json"),
      catalog: read("tasks.json"),
      bindings: read("comparison-bindings.json"),
      baseProjectCommit: DIAGNOSTIC.projectCommit,
      basePlanDigest: DIAGNOSTIC.planDigest,
    });
    const summary = {
      executionSourceCommit: sourceSha,
      cohortKind: project.revisionBinding
        ? "repaired-source-followup"
        : provider === "openai"
          ? "new-openai-provider-diagnostic"
          : "volcengine-native-diagnostic",
      projectCommit: project.projectCommit,
      planDigest: project.planDigest,
      ...(project.revisionBinding
        ? { projectRevision: project.revisionBinding }
        : {}),
      ...packages,
      modelTransport: {
        provider: profile.provider,
        model: profile.model,
        endpoint: profile.policy.endpoint,
        policyDigest: hash(JSON.stringify(profile.policy)),
        defaultThinkingPreserved: profile.defaultThinkingPreserved,
        formalSample: false,
      },
    };
    summary.executionIdentityDigest = hash(
      JSON.stringify({
        sourceSha,
        taskPlanDigest: summary.planDigest,
        versions: summary.versions,
        packageSetDigest: summary.packageSetDigest,
        modelTransport: summary.modelTransport,
      }),
    );
    const run = (value, selectedRevision = revisionFile) => {
      fs.writeFileSync(
        path.join(delivery, "summary.json"),
        JSON.stringify(value),
      );
      return spawnSync(
        process.execPath,
        ["--input-type=module", "-e", script],
        {
          cwd: repository,
          windowsHide: true,
          encoding: "utf8",
          timeout: 20000,
          env: {
            ...process.env,
            RUNNER_TEMP: root,
            EXPECTED_DELIVERY_SHA: sourceSha,
            NATIVE_PACKAGE_SET_FILE: packageFile,
            NATIVE_PROVIDER: provider,
            NATIVE_PROJECT_REVISION_FILE: selectedRevision || "",
          },
        },
      );
    };
    const result = run(summary);
    assert.equal(result.status, 0, result.stderr);
    for (const mutate of [
      (s) => {
        s.projectCommit = "b".repeat(40);
      },
      (s) => {
        s.planDigest = `sha256:${"c".repeat(64)}`;
      },
      (s) => {
        s.projectRevision = { substituted: true };
      },
      (s) => {
        s.cohortKind = "original-frozen-evaluation";
      },
      (s) => {
        s.executionIdentityDigest = "sha256:substituted";
      },
    ]) {
      const changed = structuredClone(summary);
      mutate(changed);
      assert.notEqual(run(changed).status, 0, "substituted identity must fail");
    }
    if (project.revisionBinding) {
      assert.throws(() =>
        assertNativeProviderIdentity(summary, "openai", sourceSha, packages),
      );
      assert.notEqual(
        run(summary, "").status,
        0,
        "repaired source requires explicit operator revision",
      );
    }
  }
});
