import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  parseNativeSampleIds,
  selectNativeSamples,
} from "../scripts/verify01-native-task-campaign.mjs";
import {
  assertInterruptedCorrectionSetup,
  validateNativeSelection,
} from "../scripts/verify01-native-task-checker.mjs";
import { nativeProviderCells } from "../scripts/verify01-native-round-matrix.mjs";

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const plan = JSON.parse(
  fs.readFileSync(
    path.join(
      repository,
      "docs/research/cli/verify01-plan-2026-10-13-volcengine/plan.json",
    ),
    "utf8",
  ),
);

test("explicit unfinished sample selection does not add first-run or completed peers", () => {
  assert.deepEqual(
    selectNativeSamples(plan, "win32", "vscode", ["verify-20"]).map(
      (sample) => sample.id,
    ),
    ["verify-20"],
  );
  assert.deepEqual(
    selectNativeSamples(plan, "win32", "jetbrains", [
      "first-run-win32-jetbrains",
    ]).map((sample) => sample.id),
    ["first-run-win32-jetbrains"],
  );
  assert.equal(selectNativeSamples(plan, "win32", "vscode").length, 5);
  for (const ids of [
    [],
    ["verify-20", "verify-20"],
    ["verify-03"],
    ["unknown"],
  ]) {
    assert.throws(() => selectNativeSamples(plan, "win32", "vscode", ids));
  }
});

test("operator sample parser rejects empty and duplicate IDs before paid work", () => {
  assert.equal(parseNativeSampleIds(""), undefined);
  assert.equal(parseNativeSampleIds(undefined), undefined);
  assert.deepEqual(parseNativeSampleIds("verify-20, verify-29"), [
    "verify-20",
    "verify-29",
  ]);
  for (const value of [
    " ",
    "verify-20,",
    ",verify-20",
    "verify-20,verify-20",
    20,
  ])
    assert.throws(() => parseNativeSampleIds(value));
});

test("macOS functional substitutes keep the original task and bind the actual host in acceptance", () => {
  const ids = ["first-run-darwin-vscode", "verify-08"];
  for (const [host, os] of [
    ["linux", "ubuntu-24.04"],
    ["win32", "windows-latest"],
  ]) {
    const group = `${host}-vscode`;
    const rows = [{ group, os, entry: "vscode" }];
    const options = { substituteMacos: true };
    const cells = nativeProviderCells(rows, plan, ids, "lk", options);
    assert.deepEqual(
      cells.map(({ sample_ids, substitute_platform, cell_id }) => [
        sample_ids,
        substitute_platform,
        cell_id,
      ]),
      ids.map((id) => [id, host, `${group}-for-darwin-${id}`]),
    );
    const delivery = {
      ...source(ids),
      platform: host,
      actualPlatform: host,
      group,
      plannedPlatform: "darwin",
      modelTransport: { provider: "lk" },
    };
    assert.deepEqual(
      validateNativeSelection(plan, delivery, ids, host).map((sample) => [
        sample.kind,
        sample.taskId,
      ]),
      [
        ["first-run", "verify-08"],
        ["task", "verify-08"],
      ],
    );
    assert.throws(() => validateNativeSelection(plan, delivery, ids));
    assert.throws(() => validateNativeSelection(plan, delivery, ids, "darwin"));
    assert.throws(() =>
      nativeProviderCells(rows, plan, undefined, "lk", options),
    );
    assert.throws(() =>
      nativeProviderCells(rows, plan, ids, "openai", options),
    );
    assert.throws(() =>
      nativeProviderCells(rows, plan, ["verify-02"], "lk", options),
    );
  }
});

function source(ids) {
  return {
    platform: "win32",
    entry: "vscode",
    selectionScope: "operator-subset",
    selectedSampleIds: ids,
    samples: ids.map((sampleId) => ({ sampleId })),
  };
}

test("subset acceptance requires the exact independent operator selection", () => {
  const delivery = source(["verify-20"]);
  assert.equal(
    validateNativeSelection(plan, delivery, ["verify-20"]).length,
    1,
  );
  assert.throws(
    () => validateNativeSelection(plan, delivery),
    /explicit operator/,
  );
  assert.throws(
    () => validateNativeSelection(plan, delivery, ["verify-29"]),
    /differs/,
  );
  assert.throws(() =>
    validateNativeSelection(
      plan,
      {
        ...delivery,
        samples: [{ sampleId: "verify-20" }, { sampleId: "verify-20" }],
      },
      ["verify-20"],
    ),
  );
  assert.throws(
    () =>
      validateNativeSelection(
        plan,
        { ...delivery, selectionScope: "full-native-group" },
        ["verify-20"],
      ),
    /relabeled/,
  );
  assert.throws(() =>
    validateNativeSelection(plan, { ...delivery, selectionScope: "unknown" }, [
      "verify-20",
    ]),
  );
});

test("legacy full-group deliveries remain strict and cannot silently omit samples", () => {
  const samples = selectNativeSamples(plan, "win32", "vscode").map(
    (sample) => ({ sampleId: sample.id }),
  );
  const delivery = { platform: "win32", entry: "vscode", samples };
  assert.equal(validateNativeSelection(plan, delivery).length, 5);
  assert.throws(() =>
    validateNativeSelection(plan, { ...delivery, samples: samples.slice(1) }),
  );
  assert.throws(() =>
    validateNativeSelection(plan, {
      ...delivery,
      selectedSampleIds: ["verify-20"],
    }),
  );
});

test("workflow validates a single matching host and entry before subset dispatch", (t) => {
  const workflow = fs.readFileSync(
    path.join(
      repository,
      ".github/workflows/verify01-native-task-campaign.yml",
    ),
    "utf8",
  );
  const script = workflow.match(
    /node --input-type=module <<'NODE'\n([\s\S]*?)\n {10}NODE/,
  )?.[1];
  assert.ok(script, "workflow selector script is required");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "native-subset-select-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const output = path.join(root, "output.txt");
  const env = {
    ...process.env,
    NATIVE_PROVIDER: "volcengine",
    NATIVE_PROJECT_REVISION_FILE: "",
    GITHUB_OUTPUT: output,
    HOST_SELECTION: "windows",
    ENTRY_SELECTION: "jetbrains",
    SAMPLE_SELECTION: "first-run-win32-jetbrains",
    DELIVERY_RUN: "10",
    DELIVERY_COMMIT: "a".repeat(40),
  };
  const run = (override = {}) =>
    spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: repository,
      encoding: "utf8",
      env: { ...env, ...override },
    });
  const valid = run();
  assert.equal(valid.status, 0, valid.stderr);
  const groups = fs
    .readFileSync(output, "utf8")
    .trim()
    .split("\n")
    .find((line) => line.startsWith("groups="));
  assert.deepEqual(JSON.parse(groups.slice("groups=".length)), [
    "win32-jetbrains",
  ]);
  assert.notEqual(run({ HOST_SELECTION: "all" }).status, 0);
  assert.notEqual(run({ ENTRY_SELECTION: "all" }).status, 0);
  assert.notEqual(run({ SAMPLE_SELECTION: "verify-20" }).status, 0);
  assert.equal(run({ PACKAGE_SET_SELECTION: "frozen" }).status, 0);
  assert.notEqual(run({ NATIVE_PROVIDER: "unknown" }).status, 0);
  assert.notEqual(
    run({ NATIVE_PROVIDER: "openai", PACKAGE_SET_SELECTION: "frozen" }).status,
    0,
  );
  assert.notEqual(run({ PACKAGE_SET_SELECTION: "unknown" }).status, 0);
  const comparison = {
    NATIVE_PROVIDER: "lk",
    NATIVE_PACKAGE_SET_FILE:
      "docs/research/cli/verify01-package-sets/2026-12-12-lk-release186-task-edition-2-errata-2.json",
    NATIVE_PROJECT_REVISION_FILE:
      "docs/research/cli/verify01-project-revisions/2026-12-12-lk-pricing-fix-task-edition-2-errata-2.json",
    PACKAGE_SET_SELECTION: "prerelease",
    LK_CREDENTIAL_PRESENT: "true",
    DELIVERY_RUN: "",
    DELIVERY_COMMIT: "",
    HOST_SELECTION: "linux",
    ENTRY_SELECTION: "vscode",
    SAMPLE_SELECTION: "first-run-darwin-vscode",
    SUBSTITUTE_MACOS: "true",
  };
  const substitute = run(comparison);
  assert.equal(substitute.status, 0, substitute.stderr);
  const substituteMatrix = fs
    .readFileSync(output, "utf8")
    .trim()
    .split("\n")
    .filter((line) => line.startsWith("matrix="))
    .at(-1);
  assert.deepEqual(
    JSON.parse(substituteMatrix.slice("matrix=".length)).include,
    [
      {
        group: "linux-vscode",
        os: "ubuntu-24.04",
        entry: "vscode",
        cell_id: "linux-vscode-for-darwin-first-run-darwin-vscode",
        substitute_platform: "linux",
        sample_ids: "first-run-darwin-vscode",
        sample_count: 1,
      },
    ],
  );
  assert.notEqual(
    run({ ...comparison, SAMPLE_SELECTION: "verify-05" }).status,
    0,
  );
  assert.notEqual(
    run({ ...comparison, NATIVE_PROJECT_REVISION_FILE: "" }).status,
    0,
  );
  const resume = {
    ...comparison,
    REPAIR_RUN: "10",
    REPAIR_COMMIT: "b".repeat(40),
    RESUME_ROUND: "2",
  };
  const repairedSubstitute = run(resume);
  assert.equal(repairedSubstitute.status, 0, repairedSubstitute.stderr);
  assert.notEqual(run({ ...resume, REPAIR_FULL_DELIVERY: "true" }).status, 0);
  const sameCampaign = {
    ...resume,
    REPAIR_FULL_DELIVERY: "true",
    GITHUB_SHA: resume.REPAIR_COMMIT,
    NATIVE_PACKAGE_SET_FILE:
      "docs/research/cli/verify01-package-sets/2026-12-16-lk-candidate189-errata11-product-fixes.json",
    NATIVE_PROJECT_REVISION_FILE:
      "docs/research/cli/verify01-project-revisions/2026-12-15-lk-task-edition-2-errata-11.json",
  };
  const authorized = run(sameCampaign);
  assert.equal(authorized.status, 0, authorized.stderr);
  for (const change of [
    { HOST_SELECTION: "windows" },
    { GITHUB_SHA: "c".repeat(40) },
    { SAMPLE_SELECTION: "first-run-darwin-vscode,verify-08" },
  ])
    assert.notEqual(run({ ...sameCampaign, ...change }).status, 0);
  assert.notEqual(
    run({
      PACKAGE_SET_SELECTION: "frozen",
      DELIVERY_RUN: "",
      DELIVERY_COMMIT: "",
    }).status,
    0,
  );
  // The correction replay selects exactly one existing artifact pair without
  // LK credentials. The generator and every automatic correction stay off.
  const retry = {
    NATIVE_PROVIDER: "lk",
    PACKAGE_SET_SELECTION: "prerelease",
    NATIVE_PACKAGE_SET_FILE:
      "docs/research/cli/verify01-package-sets/2026-12-22-lk-candidate196-errata25-v8-three-corrections.json",
    NATIVE_PROJECT_REVISION_FILE:
      "docs/research/cli/verify01-project-revisions/2026-12-20-lk-task-edition-2-errata-25.json",
    ENTRY_SELECTION: "vscode",
    SAMPLE_SELECTION: "verify-11",
    ACCEPT_ROUND: "1",
    EXISTING_FULL_DELIVERY: "true",
    LK_CREDENTIAL_PRESENT: "false",
  };
  assert.match(
    workflow,
    /generate:\s+needs: validate\s+if: inputs.accept_existing_run == ''/u,
  );
  assert.match(workflow, /if: needs.validate.outputs.accept_correction != ''/u);
  assert.ok(
    workflow.split("\npermissions:")[0].match(/^      \w+:$/gmu).length <= 25,
  );
  for (const round of ["1", "2", "3"]) {
    fs.writeFileSync(output, "");
    const checked = run({ ...retry, ACCEPT_ROUND: round });
    assert.equal(checked.status, 0, checked.stderr);
    const selected = fs.readFileSync(output, "utf8");
    assert.ok(selected.includes(`accept_correction=${round}\n`));
    for (const flag of ["verified_repair", "second_repair", "third_repair"])
      assert.ok(selected.includes(`${flag}=false\n`));
    assert.deepEqual(
      JSON.parse(selected.match(/^acceptance_matrix=(.*)$/mu)[1]).include,
      [
        {
          group: "win32-vscode",
          cell_id: "win32-vscode-verify-11",
          sample_ids: "verify-11",
        },
      ],
    );
  }
  for (const change of [
    { ACCEPT_ROUND: "4" },
    {
      DELIVERY_RUN: "",
      DELIVERY_COMMIT: "",
      LK_CREDENTIAL_PRESENT: "true",
      EXISTING_FULL_DELIVERY: "false",
    },
    { SAMPLE_SELECTION: "verify-11,verify-20" },
    { ENTRY_SELECTION: "jetbrains" },
    { HOST_SELECTION: "linux" },
    { REPAIR_RUN: "20", REPAIR_COMMIT: "b".repeat(40) },
    {
      NATIVE_PACKAGE_SET_FILE: comparison.NATIVE_PACKAGE_SET_FILE,
      NATIVE_PROJECT_REVISION_FILE: comparison.NATIVE_PROJECT_REVISION_FILE,
    },
  ])
    assert.notEqual(run({ ...retry, ...change }).status, 0);
  const resumeChecked = {
    ...retry,
    ACCEPT_ROUND: "0",
    DELIVERY_RUN: "",
    DELIVERY_COMMIT: "",
    EXISTING_FULL_DELIVERY: "false",
    LK_CREDENTIAL_PRESENT: "true",
    REPAIR_RUN: "10",
    REPAIR_COMMIT: "a".repeat(40),
    REPAIR_FULL_DELIVERY: "true",
    REPAIR_CHECKER_RUN: "20",
    REPAIR_CHECKER_COMMIT: "b".repeat(40),
  };
  for (const RESUME_ROUND of ["2", "3"]) {
    const resume = run({ ...resumeChecked, RESUME_ROUND });
    assert.equal(resume.status, 0, resume.stderr);
  }
  for (const change of [
    { REPAIR_CHECKER_RUN: "10" },
    { REPAIR_CHECKER_COMMIT: "" },
    { LK_CREDENTIAL_PRESENT: "false" },
    { SAMPLE_SELECTION: "verify-11,verify-20" },
  ])
    assert.notEqual(
      run({ ...resumeChecked, RESUME_ROUND: "2", ...change }).status,
      0,
    );
  const policy = JSON.parse(
    fs.readFileSync(
      path.join(
        repository,
        "docs/research/cli/evidence/implementation-plan-2026-10-15/task-campaign-2026-10-18/recharge-round.json",
      ),
      "utf8",
    ),
  ).futureRetryPolicy;
  if (policy?.explicitSampleIdsRequiredForFurtherModelRequests) {
    assert.notEqual(
      run({ SAMPLE_SELECTION: "", DELIVERY_RUN: "", DELIVERY_COMMIT: "" })
        .status,
      0,
    );
    assert.notEqual(
      run({
        ENTRY_SELECTION: "vscode",
        SAMPLE_SELECTION: "first-run-win32-vscode",
        DELIVERY_RUN: "",
        DELIVERY_COMMIT: "",
      }).status,
      0,
    );
  }
});

test("correction acceptance binds the original setup interruption and candidate digests", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "native-interrupted-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const hash = (data) =>
    "sha256:" + createHash("sha256").update(data).digest("hex");
  const sid = "verify-11",
    group = "win32-vscode";
  fs.mkdirSync(path.join(dir, sid));
  const receipt = JSON.stringify({ taskId: sid, stage: "setup", pass: false });
  fs.writeFileSync(path.join(dir, "setup.json"), receipt);
  const draft = {
    sampleId: sid,
    taskId: sid,
    verifiedRepair: {
      sourceSummaryDigest: hash("original"),
      checkReceiptDigest: hash("rejected"),
    },
  };
  const prior = {
    ...draft,
    generationPassed: true,
    sourceScopePassed: true,
    passed: false,
    candidateDelivery: {
      passed: true,
      files: [{ file: "test.js", candidateDigest: hash("candidate") }],
    },
    setup: {
      pass: false,
      receiptPath: "setup.json",
      receiptDigest: hash(receipt),
    },
  };
  const identity = {
    verifiedRepair: true,
    executionSourceCommit: "a".repeat(40),
    selectedSampleIds: [sid],
    packageSetDigest: hash("manifest"),
    projectCommit: "b".repeat(40),
    planDigest: hash("plan"),
    group,
  };
  const delivery = Buffer.from(
    JSON.stringify({
      ...identity,
      samples: [
        {
          ...draft,
          actualEntry: "vscode",
          actualPlatform: "win32",
          candidates: [{ file: "test.js", digest: hash("candidate") }],
        },
      ],
    }),
  );
  const check = (row = prior, round = 1, bytes = delivery) => {
    fs.writeFileSync(path.join(dir, sid, "result.json"), JSON.stringify(row));
    fs.writeFileSync(
      path.join(dir, "summary.json"),
      JSON.stringify({
        ...identity,
        schema: "chainlesschain.verify01-native-task-acceptance/v1",
        deliverySourceCommit: identity.executionSourceCommit,
        acceptanceHost: "linux-docker",
        sourceSummaryDigest: hash(delivery),
        samples: [row],
        passed: false,
        finishedAt: "2026-12-22T04:50:38Z",
      }),
    );
    assertInterruptedCorrectionSetup(bytes, dir, round, group, sid);
  };
  check();
  assert.throws(() => check(prior, 2));
  assert.throws(() =>
    check(prior, 1, Buffer.concat([delivery, Buffer.from("\n")])),
  );
  for (const change of [
    { check: { pass: false } },
    { check: { pass: true } },
    { setup: { pass: true } },
    { setup: { ...prior.setup, receiptDigest: hash("wrong") } },
    { candidateDelivery: { passed: true, files: [] } },
    {
      verifiedRepair: {
        ...draft.verifiedRepair,
        checkReceiptDigest: hash("wrong"),
      },
    },
  ])
    assert.throws(() => check({ ...prior, ...change }));
});

test("workflow permits public generators for an explicit repaired project but keeps default and cohort boundaries strict", (t) => {
  const workflow = fs.readFileSync(
    path.join(
      repository,
      ".github/workflows/verify01-native-task-campaign.yml",
    ),
    "utf8",
  );
  const script = workflow.match(
    /node --input-type=module <<'NODE'\n([\s\S]*?)\n {10}NODE/,
  )?.[1];
  assert.ok(script);
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), "native-repaired-select-"),
  );
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const output = path.join(root, "output.txt");
  const env = {
    ...process.env,
    NATIVE_PROVIDER: "openai",
    OPENAI_API_KEY: "fixture-only-not-a-live-key",
    NATIVE_PACKAGE_SET_FILE:
      "docs/research/cli/verify01-package-sets/2026-10-31-openai-136.json",
    NATIVE_PROJECT_REVISION_FILE:
      "docs/research/cli/verify01-openai-137/project-revision.json",
    PACKAGE_SET_SELECTION: "latest",
    GITHUB_OUTPUT: output,
    HOST_SELECTION: "windows",
    ENTRY_SELECTION: "cli",
    SAMPLE_SELECTION: "verify-19",
    DELIVERY_RUN: "",
    DELIVERY_COMMIT: "",
    GITHUB_RUN_ATTEMPT: "1",
  };
  const run = (override = {}, latest = "0.166.136") =>
    spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `globalThis.fetch = async (url) => {
      if(url !== "https://registry.npmjs.org/chainlesschain/latest") throw new Error("Unexpected network request");
      return {ok:true,json:async()=>({version:${JSON.stringify(latest)}})};
    };\n${script}`,
      ],
      { cwd: repository, encoding: "utf8", env: { ...env, ...override } },
    );
  const valid = run();
  assert.equal(valid.status, 0, valid.stderr);
  const matrix = fs
    .readFileSync(output, "utf8")
    .split("\n")
    .find((line) => line.startsWith("matrix="));
  const rows = JSON.parse(matrix.slice("matrix=".length)).include;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].group, "win32-cli");
  assert.equal(run({ NATIVE_PROJECT_REVISION_FILE: "" }).status, 1);
  assert.equal(run({ SAMPLE_SELECTION: "verify-20" }).status, 1);
  assert.equal(run({}, "0.166.999").status, 1);
});
