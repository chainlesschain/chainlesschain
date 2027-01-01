#!/usr/bin/env node
// OIDC recovery consumes the immutable VSIX from the original release. No
// release code is built or executed from the downloaded artifact.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyVsixReleaseArtifact } from "../packages/vscode-extension/scripts/vsix-release-artifact.mjs";

const repository = "chainlesschain/chainlesschain";
const workflow = ".github/workflows/ide-extensions.yml";
const packageName = "chainlesschain-ide-vscode-candidate";
const requiredJobs = [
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
];

function github(route) {
  return JSON.parse(
    execFileSync("gh", ["api", "repos/" + repository + "/" + route], {
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
    }),
  );
}

function exactlyOne(entries, name) {
  const found = entries.filter((entry) => entry.name === name);
  assert.equal(
    found.length,
    1,
    "Missing or ambiguous release evidence for " + name,
  );
  return found[0];
}

function checkNumericId(value) {
  assert.match(value, /^[1-9][0-9]{0,15}$/u);
  assert.ok(
    Number.isSafeInteger(Number(value)),
    "Invalid workflow run or artifact ID",
  );
}

export function resolveOpenVsxSource(env, version, cli, api = github) {
  assert.equal(env.GITHUB_REPOSITORY, repository);
  for (const v of [version, cli]) assert.match(v, /^\d+\.\d+\.\d+$/u);
  const tag = "ide-vscode-v" + version;
  const recovery = env.RECOVER_RUN || "";
  const runId = recovery || env.GITHUB_RUN_ID;
  checkNumericId(runId);
  if (!recovery) {
    assert.equal(env.GITHUB_REF, "refs/tags/" + tag);
    assert.ok(
      env.GITHUB_EVENT_NAME === "push" ||
        (env.GITHUB_EVENT_NAME === "workflow_dispatch" &&
          env.MARKETPLACE === "true"),
    );
    assert.match(env.GITHUB_SHA, /^[a-f0-9]{40}$/u);
    checkNumericId(env.CANDIDATE_ID);
    return {
      runId,
      commit: env.GITHUB_SHA,
      version,
      cli,
      artifactId: Number(env.CANDIDATE_ID),
    };
  }
  assert.equal(env.GITHUB_EVENT_NAME, "workflow_dispatch");
  assert.match(
    env.GITHUB_REF,
    /^refs\/heads\/(?:main|release\/open-vsx-oidc-[a-z0-9-]+)$/u,
  );
  assert.equal(
    env.MARKETPLACE,
    "false",
    "Recovery cannot also target Microsoft",
  );
  const base = "actions/runs/" + runId;
  const run = api(base);
  assert.equal(String(run.id), runId);
  assert.equal(run.repository.full_name, repository);
  assert.equal(run.head_repository.full_name, repository);
  assert.equal(run.event, "push");
  assert.equal(run.path, workflow);
  assert.equal(run.head_branch, tag);
  assert.equal(run.status, "completed");
  assert.equal(run.conclusion, "failure");
  const commit = run.head_sha;
  assert.match(commit, /^[a-f0-9]{40}$/u);
  assert.equal(
    api("commits/refs/tags/" + tag).sha,
    commit,
    "Release tag moved",
  );
  const pkg = api("contents/packages/cli/package.json?ref=" + commit);
  assert.equal(
    JSON.parse(Buffer.from(pkg.content, "base64").toString()).version,
    cli,
    "Paired CLI changed since the tag",
  );
  const { jobs, total_count: count } = api(
    base + "/jobs?filter=latest&per_page=100",
  );
  assert.equal(count, jobs.length, "Incomplete job evidence");
  for (const job of jobs) {
    assert.equal(job.head_sha, commit);
    assert.equal(job.run_id, run.id);
    assert.equal(job.status, "completed");
    assert.ok(
      ["success", "skipped", "failure"].includes(job.conclusion),
      "Interrupted gate",
    );
  }
  for (const name of requiredJobs) {
    assert.equal(exactlyOne(jobs, name).conclusion, "success", name);
  }
  const linux = exactlyOne(
    jobs,
    "VS Code extension (Linux host gate + publish)",
  );
  assert.equal(linux.conclusion, "failure");
  assert.equal(jobs.filter((j) => j.conclusion === "failure").length, 1);
  for (const step of [
    "Verify immutable candidate manifest before Linux host gates",
    "Extension Host multi-root + multi-window journey (Linux stable)",
    "Extension Host multi-root + multi-window journey (Linux minimum 1.85.2)",
    "Upload Linux host journey evidence",
    "Verify immutable candidate manifest before publishing",
    "Require published CLI before VS Code release",
  ])
    assert.equal(exactlyOne(linux.steps, step).conclusion, "success", step);
  assert.deepEqual(
    linux.steps.filter((s) => s.conclusion === "failure").map((s) => s.name),
    ["Publish to Open VSX"],
    "Only an interrupted Open VSX upload can be recovered",
  );
  const receipt = api(base + "/artifacts?per_page=100");
  assert.equal(
    receipt.total_count,
    receipt.artifacts.length,
    "Incomplete artifact evidence",
  );
  const artifact = exactlyOne(receipt.artifacts, packageName);
  assert.equal(artifact.expired, false);
  assert.equal(artifact.workflow_run.id, run.id);
  assert.equal(artifact.workflow_run.head_sha, commit);
  assert.match(artifact.digest, /^sha256:[0-9a-f]{64}$/u);
  for (const name of [
    requiredJobs[2],
    requiredJobs[3],
    requiredJobs[4],
    linux.name,
  ]) {
    assert.ok(
      Date.parse(artifact.created_at) <=
        Date.parse(exactlyOne(jobs, name).started_at),
      "Candidate replaced after host gates started",
    );
  }
  assert.ok(Number.isSafeInteger(artifact.id) && artifact.id > 0);
  return { runId, commit, version, cli, artifactId: artifact.id };
}

export function verifyCandidate(directory, { runId, commit, version }) {
  checkNumericId(runId);
  assert.match(commit, /^[a-f0-9]{40}$/u);
  assert.match(version, /^\d+\.\d+\.\d+$/u);
  const manifest = JSON.parse(
    fs.readFileSync(path.join(directory, "manifest.json"), "utf8"),
  );
  verifyVsixReleaseArtifact(
    path.join(directory, "chainlesschain-ide.vsix"),
    manifest,
    {
      commit,
      version,
      publisher: "chainlesschain",
      packageName: "chainlesschain-ide",
      workflowRun:
        "https://github.com/" + repository + "/actions/runs/" + runId,
    },
  );
  return manifest.sha256;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const env = process.env;
  const [command, directory] = process.argv.slice(2);
  if (command === "resolve") {
    const readVersion = (pkg) =>
      JSON.parse(fs.readFileSync("packages/" + pkg + "/package.json", "utf8"))
        .version;
    const source = resolveOpenVsxSource(
      env,
      readVersion("vscode-extension"),
      readVersion("cli"),
    );
    console.log(JSON.stringify(source));
    for (const [key, value] of Object.entries(source)) {
      fs.appendFileSync(env.GITHUB_OUTPUT, key + "=" + value + "\n");
    }
  } else {
    assert.equal(command, "verify");
    const sha256 = verifyCandidate(directory, {
      runId: env.SOURCE_RUN,
      commit: env.SOURCE_COMMIT,
      version: env.SOURCE_VERSION,
    });
    console.log("Verified " + env.SOURCE_VERSION + " SHA-256 " + sha256);
    fs.appendFileSync(env.GITHUB_OUTPUT, "sha256=" + sha256 + "\n");
  }
}
