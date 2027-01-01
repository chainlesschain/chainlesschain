import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveOpenVsxSource } from "../verify-open-vsx-source.mjs";

const commit = "f".repeat(40);
const version = "1.2.3";
const cli = "0.7.9";
const tag = "ide-vscode-v" + version;
const env = {
  GITHUB_REPOSITORY: "chainlesschain/chainlesschain",
  GITHUB_EVENT_NAME: "workflow_dispatch",
  GITHUB_REF: "refs/heads/release/open-vsx-oidc-test",
  RECOVER_RUN: "451",
  MARKETPLACE: "false",
};
const base = "actions/runs/451";

function evidence() {
  const jobs = [
    "Public IDE capability manifest (drift gate)",
    "VS Code extension (immutable candidate)",
    "VS Code extension (Windows host gate)",
    "VS Code extension (macOS host gate)",
    "VS Code Remote-SSH container (scoped trusted cell)",
    "IDE roadmap evidence (trusted scoped aggregate)",
    "Browser evidence (linux)",
    "Browser evidence (windows)",
    "Browser evidence (macos)",
    "Browser evidence (three-OS required aggregate)",
    "VS Code extension (Linux host gate + publish)",
  ].map((name) => ({
    name,
    head_sha: commit,
    run_id: 451,
    conclusion: "success",
    status: "completed",
    started_at: "2027-01-01T00:02:00Z",
  }));
  const linux = jobs.at(-1);
  linux.conclusion = "failure";
  linux.steps = [
    "Verify immutable candidate manifest before Linux host gates",
    "Extension Host multi-root + multi-window journey (Linux stable)",
    "Extension Host multi-root + multi-window journey (Linux minimum 1.85.2)",
    "Upload Linux host journey evidence",
    "Verify immutable candidate manifest before publishing",
    "Require published CLI before VS Code release",
    "Publish to Open VSX",
  ].map((name) => ({
    name,
    conclusion: name === "Publish to Open VSX" ? "failure" : "success",
  }));
  const artifact = {
    name: "chainlesschain-ide-vscode-candidate",
    id: 21,
    expired: false,
    digest: "sha256:" + "a".repeat(64),
    workflow_run: { id: 451, head_sha: commit },
    created_at: "2027-01-01T00:01:00Z",
  };
  const run = {
    id: 451,
    repository: { full_name: env.GITHUB_REPOSITORY },
    head_repository: { full_name: env.GITHUB_REPOSITORY },
    event: "push",
    path: ".github/workflows/ide-extensions.yml",
    head_sha: commit,
    head_branch: tag,
    status: "completed",
    conclusion: "failure",
  };
  const ref = { sha: commit };
  const routes = {
    [base]: run,
    ["commits/refs/tags/" + tag]: ref,
    ["contents/packages/cli/package.json?ref=" + commit]: {
      content: Buffer.from(JSON.stringify({ version: cli })).toString("base64"),
    },
    [base + "/jobs?filter=latest&per_page=100"]: {
      jobs,
      total_count: jobs.length,
    },
    [base + "/artifacts?per_page=100"]: {
      artifacts: [artifact],
      total_count: 1,
    },
  };
  return { run, linux, jobs, artifact, ref, api: (path) => routes[path] };
}

test("recover only the failed Open VSX step of the original official release", () => {
  const original = evidence();
  assert.deepEqual(resolveOpenVsxSource(env, version, cli, original.api), {
    runId: "451",
    commit,
    version,
    cli,
    artifactId: 21,
  });
  for (const update of [
    { GITHUB_REPOSITORY: "fork/chainlesschain" },
    { GITHUB_REF: "refs/heads/other" },
    { GITHUB_EVENT_NAME: "pull_request" },
    { RECOVER_RUN: "../451" },
    { MARKETPLACE: "true" },
  ])
    assert.throws(() =>
      resolveOpenVsxSource({ ...env, ...update }, version, cli, original.api),
    );
  assert.throws(() => resolveOpenVsxSource(env, "1.2.4", cli, original.api));
  assert.throws(() =>
    resolveOpenVsxSource(env, version, "0.7.10", original.api),
  );
});

test("reject substitution and incomplete or failed host gates", () => {
  for (const mutate of [
    (e) => (e.run.path = "different.yml"),
    (e) => (e.run.event = "workflow_dispatch"),
    (e) => (e.run.head_repository.full_name = "fork/chainlesschain"),
    (e) => (e.ref.sha = "b".repeat(40)),
    (e) => (e.jobs[2].conclusion = "failure"),
    (e) => (e.jobs[3].conclusion = "skipped"),
    (e) => (e.jobs[4].conclusion = "timed_out"),
    (e) => (e.jobs[5].head_sha = "0".repeat(40)),
    (e) => e.jobs.pop(),
    (e) => (e.linux.steps[1].conclusion = "skipped"),
    (e) => (e.linux.steps[5].conclusion = "failure"),
    (e) => (e.linux.steps.at(-1).name = "Other failure"),
    (e) => (e.artifact.expired = true),
    (e) => (e.artifact.workflow_run.id = 999),
    (e) => (e.artifact.created_at = "2027-01-02T00:00:00Z"),
    (e) => (e.artifact.digest = ""),
    (e) => (e.artifact.id = 0),
  ]) {
    const original = evidence();
    mutate(original);
    assert.throws(
      () => resolveOpenVsxSource(env, version, cli, original.api),
      undefined,
      mutate.toString(),
    );
  }
});

test("new uploads require an exact version tag in the official repository", () => {
  const direct = {
    ...env,
    RECOVER_RUN: "",
    GITHUB_REF: "refs/tags/" + tag,
    GITHUB_SHA: commit,
    GITHUB_EVENT_NAME: "push",
    GITHUB_RUN_ID: "89",
    CANDIDATE_ID: "92",
  };
  const check = (update) =>
    resolveOpenVsxSource({ ...direct, ...update }, version, cli, () =>
      assert.fail("unexpected API request"),
    );
  assert.equal(check({}).commit, commit);
  assert.equal(
    check({ GITHUB_EVENT_NAME: "workflow_dispatch", MARKETPLACE: "true" })
      .runId,
    "89",
  );
  for (const update of [
    { CANDIDATE_ID: "" },
    { GITHUB_REF: "refs/heads/main" },
    { GITHUB_REF: "refs/tags/" + tag + "0" },
    { GITHUB_EVENT_NAME: "workflow_dispatch" },
    { GITHUB_EVENT_NAME: "pull_request" },
    { GITHUB_REPOSITORY: "example/chainlesschain" },
  ]) {
    assert.throws(() => check(update));
  }
});
