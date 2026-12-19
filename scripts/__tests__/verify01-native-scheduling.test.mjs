import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { nativeProviderCells } from "../../packages/cli/scripts/verify01-native-round-matrix.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const workflow = readFileSync(
  join(root, ".github/workflows/verify01-native-task-campaign.yml"),
  "utf8",
).replaceAll("\r\n", "\n");

test("the LK full run round-robins hosts without changing any generation or acceptance binding", (t) => {
  const script = workflow.match(
    /node --input-type=module <<'NODE'\n([\s\S]*?)\n          NODE/u,
  )?.[1];
  assert.ok(script);
  const dir = mkdtempSync(join(tmpdir(), "cc-schedule-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const output = join(dir, "matrix.txt");
  const run = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", script],
    {
      cwd: root,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        ...(process.platform === "win32"
          ? { SystemRoot: process.env.SystemRoot }
          : {}),
        NATIVE_PROVIDER: "lk",
        LK_CREDENTIAL_PRESENT: "true",
        HOST_SELECTION: "all",
        ENTRY_SELECTION: "all",
        REQUIRE_PERFECT: "true",
        SUBSTITUTE_MACOS: "true",
        PACKAGE_SET_SELECTION: "prerelease",
        NATIVE_PACKAGE_SET_FILE:
          "docs/research/cli/verify01-package-sets/2026-12-16-lk-candidate189-errata14-pricing-v8.json",
        NATIVE_PROJECT_REVISION_FILE:
          "docs/research/cli/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-14.json",
        GITHUB_OUTPUT: output,
        GITHUB_RUN_ATTEMPT: "1",
      },
    },
  );
  assert.equal(run.status, 0, run.stderr);
  const summary = readFileSync(output, "utf8");
  const cells = JSON.parse(/^matrix=(.+)$/mu.exec(summary)[1]).include;
  const acceptance = JSON.parse(
    /^acceptance_matrix=(.+)$/mu.exec(summary)[1],
  ).include;
  const plan = JSON.parse(
    readFileSync(
      join(
        root,
        "docs/research/cli/verify01-plan-2026-10-13-volcengine/plan.json",
      ),
      "utf8",
    ),
  );
  const rows = [
    ["win32", "windows-latest"],
    ["linux", "ubuntu-24.04"],
    ["darwin", "macos-15"],
  ].flatMap(([platform, os]) =>
    ["cli", "vscode", "jetbrains"].map((entry) => ({
      os,
      entry,
      group: platform + "-" + entry,
    })),
  );
  const expected = nativeProviderCells(rows, plan, undefined, "lk", {
    isolateAllSamples: true,
    replaceMacosInFullCampaign: true,
  });
  const byId = (a, b) => a.cell_id.localeCompare(b.cell_id);
  assert.equal(cells.length, 45);
  assert.deepEqual(cells.toSorted(byId), expected.toSorted(byId));
  assert.deepEqual(
    acceptance,
    cells.map(({ group, cell_id, sample_ids, substitute_platform }) => ({
      group,
      cell_id,
      sample_ids,
      ...(substitute_platform ? { substitute_platform } : {}),
    })),
  );
  for (let i = 0; i < cells.length; i += 9) {
    const wave = cells.slice(i, i + 9);
    assert.equal(
      new Set(
        wave.map((row) =>
          row.substitute_platform ? "darwin-" + row.entry : row.group,
        ),
      ).size,
      9,
    );
    assert.equal(wave.filter((row) => row.entry === "jetbrains").length, 3);
  }
  assert.match(summary, /^verified_repair=true$/mu);
  assert.match(summary, /^second_repair=true$/mu);
});

test("higher parallelism is limited to offline Linux acceptance", () => {
  for (const name of [
    "generate",
    "repair",
    "second_repair",
    "accept",
    "accept_repair",
    "accept_second_repair",
  ]) {
    const block = workflow
      .split("\n  " + name + ":\n")[1]
      .split(/\n  \w+:\n/u)[0];
    const limit = block.match(/max-parallel: (.+)/u)[1];
    if (name.startsWith("accept")) {
      assert.match(block, /runs-on: ubuntu-24\.04/u);
      assert.equal(
        limit,
        "${{ inputs.require_perfect && inputs.substitute_macos && inputs.provider == 'lk' && 15 || 9 }}",
      );
    } else assert.equal(limit, "9");
  }
});

test("an original delivery can resume from a separately bound first-pass checker", (t) => {
  const script = workflow.match(
    /node --input-type=module <<'NODE'\n([\s\S]*?)\n          NODE/u,
  )?.[1];
  assert.ok(script);
  const dir = mkdtempSync(join(tmpdir(), "cc-repair-checker-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const output = join(dir, "matrix.txt");
  const env = {
    PATH: process.env.PATH,
    ...(process.platform === "win32"
      ? { SystemRoot: process.env.SystemRoot }
      : {}),
    NATIVE_PROVIDER: "lk",
    LK_CREDENTIAL_PRESENT: "true",
    HOST_SELECTION: "linux",
    ENTRY_SELECTION: "cli",
    SAMPLE_SELECTION: "verify-04",
    RESUME_ROUND: "1",
    REPAIR_RUN: "123",
    REPAIR_COMMIT: "a".repeat(40),
    REPAIR_FULL_DELIVERY: "true",
    REPAIR_CHECKER_RUN: "124",
    REPAIR_CHECKER_COMMIT: "b".repeat(40),
    PACKAGE_SET_SELECTION: "latest",
    NATIVE_PACKAGE_SET_FILE:
      "docs/research/cli/verify01-package-sets/2026-12-17-lk-public190-errata17-v8.json",
    NATIVE_PROJECT_REVISION_FILE:
      "docs/research/cli/verify01-project-revisions/2026-12-17-lk-task-edition-2-errata-17.json",
    GITHUB_OUTPUT: output,
  };
  const validate = (overrides = {}) =>
    spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: root,
      encoding: "utf8",
      env: { ...env, ...overrides },
    });
  const run = validate();
  assert.equal(run.status, 0, run.stderr);
  const matrix = readFileSync(output, "utf8");
  const { include } = JSON.parse(/^matrix=(.+)$/mu.exec(matrix)[1]);
  assert.deepEqual(
    include.map(({ cell_id }) => cell_id),
    ["linux-cli-verify-04"],
  );
  assert.match(matrix, /^verified_repair=false$/mu);
  for (const overrides of [
    { REPAIR_CHECKER_COMMIT: "" },
    { REPAIR_CHECKER_RUN: "123" },
    { RESUME_ROUND: "2" },
    { REPAIR_FULL_DELIVERY: "false" },
  ]) {
    assert.match(
      validate(overrides).stderr,
      /A separate checker requires its run and commit/,
    );
  }
});
