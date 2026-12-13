#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

export const REQUIRED_CLI_RELEASE_GATES = Object.freeze([
  {
    workflow: "cli-ci.yml",
    name: "CLI CI",
    platforms: ["linux", "windows", "macos"],
    optionalJobs: [/dry-run-publish/i],
  },
  {
    workflow: "cli-strict-sandbox.yml",
    name: "CLI Strict Sandbox",
    platforms: ["linux", "windows", "macos"],
  },
]);

const PLATFORM_PATTERNS = Object.freeze({
  linux: /ubuntu|linux/i,
  windows: /windows/i,
  macos: /macos|mac-/i,
});

const MACOS_DEFERRAL_MARKER =
  "Scoped documentation check (macOS deferred for npm) / Detect and validate scoped documentation";
const MACOS_DEFERRAL_SKIPS = Object.freeze({
  "cli-ci.yml": [
    "test-macos",
    "Test-only PM exploration recovery three-OS aggregate",
  ],
  "cli-strict-sandbox.yml": [
    "macOS native capability (macos-15)",
    "macos-latest-capability",
  ],
});
const REUSE_POLICY_FILES = new Set([
  ".github/cli-npm-verified-evidence.json",
  ".github/workflows/cli-ci.yml",
  ".github/workflows/cli-strict-sandbox.yml",
  ".github/workflows/npm-publish.yml",
  "AGENTS.md",
  "packages/cli/__tests__/unit/release-workflow-contract.test.js",
  "packages/cli/__tests__/unit/verify-release-gates.test.js",
  "packages/cli/scripts/budget-egress-reviewed-sources.json",
  "packages/cli/scripts/verify-release-gates.mjs",
]);

function assertString(value, name) {
  if (!value || typeof value !== "string") {
    throw new Error(`${name} is required`);
  }
  return value;
}

async function githubJson(fetchImpl, url, token) {
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status} for ${url}`);
  }
  return response.json();
}

export function jobPlatform(job) {
  const haystack = [job?.name, ...(job?.labels || [])]
    .filter(Boolean)
    .join(" ");
  for (const [platform, pattern] of Object.entries(PLATFORM_PATTERNS)) {
    if (pattern.test(haystack)) return platform;
  }
  return null;
}

export function assertGateJobs(gate, jobs) {
  const isOptional = (job) =>
    (gate.optionalJobs || []).some((pattern) => pattern.test(job?.name || ""));
  const requiredJobs = (jobs || []).filter((job) => !isOptional(job));
  const failures = requiredJobs.filter(
    (job) => job.status !== "completed" || job.conclusion !== "success",
  );
  if (failures.length > 0) {
    throw new Error(
      `${gate.name} contains non-success jobs: ${failures
        .map((job) => `${job.name}=${job.status}/${job.conclusion}`)
        .join(", ")}`,
    );
  }
  const observed = new Set(requiredJobs.map(jobPlatform).filter(Boolean));
  const missing = gate.platforms.filter((platform) => !observed.has(platform));
  if (missing.length > 0) {
    throw new Error(
      `${gate.name} is missing required platform jobs: ${missing.join(", ")}`,
    );
  }
  return [...observed].sort();
}

async function readJobs(get, endpoint, gate) {
  // Preserve the latest result of each job across reruns and read every page.
  const pageSize = 20;
  const jobs = [];
  let totalCount;
  for (let page = 1; ; page += 1) {
    const separator = endpoint.includes("?") ? "&" : "?";
    const payload = await get(
      `${endpoint}${separator}per_page=${pageSize}&page=${page}`,
    );
    const pageJobs = payload.jobs || [];
    totalCount ??= payload.total_count;
    jobs.push(...pageJobs);
    if (
      (totalCount !== undefined && jobs.length >= totalCount) ||
      pageJobs.length < pageSize
    )
      break;
  }
  if (totalCount !== undefined && jobs.length !== totalCount) {
    throw new Error(
      `${gate.name} returned ${jobs.length} of ${totalCount} latest jobs`,
    );
  }
  return jobs;
}

function reusableEvidence(sha, filename) {
  const cwd = fileURLToPath(new URL("../../../", import.meta.url));
  const fullSha = /^[a-f0-9]{40}$/;
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", timeout: 30000 });
  const evidence = JSON.parse(
    fs.readFileSync(path.resolve(cwd, filename), "utf8"),
  );
  if (!fullSha.test(sha))
    throw new Error(
      "Reusable release evidence requires an exact release commit",
    );
  const version = JSON.parse(
    git("show", `${sha}:packages/cli/package.json`),
  ).version;
  if (evidence.version !== version) return null;
  if (!fullSha.test(evidence.source) || sha === evidence.source) {
    throw new Error(
      "Reusable release evidence requires a distinct exact ancestor commit",
    );
  }
  git("merge-base", "--is-ancestor", evidence.source, sha);
  const changed = git(
    "diff",
    "--no-renames",
    "--name-only",
    "-z",
    evidence.source,
    sha,
    "--",
  )
    .split("\0")
    .filter(Boolean);
  const productChanges = changed.filter(
    (file) => !REUSE_POLICY_FILES.has(file),
  );
  if (productChanges.length) {
    throw new Error(
      `Reusable release evidence has product changes: ${productChanges.join(", ")}`,
    );
  }
  return { ...evidence, policyChanges: changed };
}

async function verifyHistoricalCapacityRun(get, gate, jobs) {
  const capacity = jobs.filter(
    (job) =>
      job.conclusion === "cancelled" &&
      job.runner_id === 0 &&
      job.steps?.length === 0 &&
      job.labels?.includes("macos-15"),
  );
  if (!capacity.length)
    throw new Error("No historical macOS capacity cancellations");
  await Promise.all(
    capacity.map(async (job) => {
      const annotations = await get(
        `check-runs/${job.id}/annotations?per_page=100`,
      );
      const messages = annotations.map(
        (annotation) => annotation.message || "",
      );
      if (
        !messages.some((message) =>
          message.includes("The job was not acquired by Runner of type hosted"),
        ) ||
        !messages.some((message) =>
          message.includes(
            "Due to capacity constraints, jobs targeting macOS arm64 runners",
          ),
        )
      ) {
        throw new Error(`Unverified capacity cancellation: ${job.name}`);
      }
    }),
  );
  const downstream = jobs.filter((job) => {
    if (job.name === "verify-cli") return job.conclusion === "skipped";
    if (
      job.name !== "Test-only PM exploration recovery three-OS aggregate" ||
      job.conclusion !== "failure"
    )
      return false;
    const failedSteps =
      job.steps?.filter((step) => step.conclusion === "failure") ?? [];
    return (
      failedSteps.length === 1 &&
      failedSteps[0].name === "Refuse an incomplete PM recovery platform matrix"
    );
  });
  const required = jobs.filter(
    (job) =>
      !capacity.includes(job) &&
      !downstream.includes(job) &&
      !(job.name === "dry-run-publish" && job.conclusion === "skipped"),
  );
  assertGateJobs(
    { ...gate, optionalJobs: [], platforms: ["linux", "windows"] },
    required,
  );

  const names = new Set(required.map((job) => job.name));
  for (const [call, runner, unit] of [
    ["ubuntu", "ubuntu-latest", 4],
    ["windows", "windows-latest", 16],
  ]) {
    const expected = [
      `PDH native release tests (${runner})`,
      `Native campaign preflight (${runner})`,
    ];
    for (const [suite, count] of [
      ["unit", unit],
      ["integration", 8],
      ["e2e", 4],
    ]) {
      for (let shard = 1; shard <= count; shard += 1)
        expected.push(
          `test-${call} / ${suite} (${runner}, shard ${shard}/${count})`,
        );
    }
    const missing = expected.filter((name) => !names.has(name));
    if (missing.length)
      throw new Error(`Missing historical jobs: ${missing.join(", ")}`);
  }
  if (!names.has("pack-linux-dryrun"))
    throw new Error("Missing historical Linux package validation");
  return {
    platforms: ["linux", "windows"],
    deferredPlatforms: ["macos"],
    deferredJobs: [...capacity, ...downstream].map((job) => job.name),
  };
}

async function verifyReusedWorkflow(options, sha, gate, evidence) {
  const entry = evidence.runs[gate.workflow];
  if (
    !entry ||
    !Number.isSafeInteger(entry.id) ||
    entry.id < 1 ||
    !Number.isSafeInteger(entry.attempt) ||
    entry.attempt < 1
  ) {
    throw new Error(`Missing immutable run and attempt for ${gate.name}`);
  }
  const {
    fetchImpl = fetch,
    apiUrl = "https://api.github.com",
    repository,
    token,
  } = options;
  const get = (endpoint) =>
    githubJson(fetchImpl, `${apiUrl}/repos/${repository}/${endpoint}`, token);
  const endpoint = `actions/runs/${entry.id}/attempts/${entry.attempt}`;
  const run = await get(endpoint);
  if (
    run.id !== entry.id ||
    run.run_attempt !== entry.attempt ||
    run.head_sha !== evidence.source ||
    run.path !== `.github/workflows/${gate.workflow}` ||
    run.status !== "completed"
  ) {
    throw new Error(`Historical evidence identity mismatch for ${gate.name}`);
  }
  const jobs = await readJobs(get, `${endpoint}/jobs`, gate);
  if (
    new Set(jobs.map((job) => job.id)).size !== jobs.length ||
    jobs.some(
      (job) => job.head_sha !== evidence.source || job.status !== "completed",
    )
  ) {
    throw new Error(
      `Historical job source or status mismatch for ${gate.name}`,
    );
  }
  let result;
  if (run.conclusion === "success") {
    result = { platforms: assertGateJobs(gate, jobs) };
  } else if (
    options.allowMacosCapacityException &&
    entry.macosCapacityDeferred === true &&
    gate.workflow === "cli-ci.yml" &&
    run.event === "workflow_dispatch" &&
    run.conclusion === "failure"
  ) {
    result = await verifyHistoricalCapacityRun(get, gate, jobs);
  } else {
    throw new Error(`Historical run did not pass ${gate.name}`);
  }
  return {
    workflow: gate.workflow,
    name: gate.name,
    sha,
    evidenceSha: evidence.source,
    runId: entry.id,
    runAttempt: entry.attempt,
    runUrl: run.html_url || null,
    conclusion: run.conclusion,
    ...result,
  };
}

function verifyMacosDeferral(gate, run, jobs, sha) {
  const allowed = MACOS_DEFERRAL_SKIPS[gate.workflow];
  const markers = jobs.filter((job) => job.name === MACOS_DEFERRAL_MARKER);
  if (
    !allowed ||
    run.event !== "workflow_dispatch" ||
    run.status !== "completed" ||
    markers.length !== 1 ||
    markers[0].conclusion !== "success" ||
    jobs.some((job) => job.head_sha !== sha || job.status !== "completed")
  ) {
    throw new Error(
      `${gate.name} has invalid exact-source macOS deferral evidence`,
    );
  }
  const isAllowedSkip = (job) =>
    job.conclusion === "skipped" &&
    (allowed.includes(job.name) ||
      gate.optionalJobs?.some((pattern) => pattern.test(job.name)));
  const required = jobs.filter(
    (job) => job !== markers[0] && !isAllowedSkip(job),
  );
  const platforms = assertGateJobs(
    {
      ...gate,
      optionalJobs: [],
      platforms: gate.platforms.filter((platform) => platform !== "macos"),
    },
    required,
  );
  return {
    platforms,
    deferredPlatforms: ["macos"],
    deferredJobs: jobs
      .filter(
        (job) => job.conclusion === "skipped" && allowed.includes(job.name),
      )
      .map((job) => job.name),
  };
}

export async function verifyWorkflowGate(options) {
  const {
    fetchImpl = fetch,
    apiUrl = "https://api.github.com",
    repository,
    token,
    sha,
    gate,
    allowMacosCapacityException = false,
    waitMs = Number(process.env.CC_RELEASE_GATE_WAIT_MS || 0),
    pollMs = Number(process.env.CC_RELEASE_GATE_POLL_MS || 30000),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = options;
  assertString(repository, "repository");
  assertString(token, "token");
  assertString(sha, "sha");
  const runsUrl =
    `${apiUrl}/repos/${repository}/actions/workflows/${gate.workflow}/runs` +
    `?head_sha=${encodeURIComponent(sha)}&per_page=100`;
  const deadline = Date.now() + Math.max(0, waitMs);
  const get = (endpoint) =>
    githubJson(fetchImpl, `${apiUrl}/repos/${repository}/${endpoint}`, token);
  for (;;) {
    const runPayload = await githubJson(fetchImpl, runsUrl, token);
    const exactRuns = (runPayload.workflow_runs || []).filter(
      (candidate) => candidate.head_sha === sha,
    );
    const successfulRuns = exactRuns
      .filter((candidate) => candidate.conclusion === "success")
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    for (const run of successfulRuns) {
      const jobs = await readJobs(
        get,
        `actions/runs/${run.id}/jobs?filter=latest`,
        gate,
      );
      const deferred = jobs.some((job) => job.name === MACOS_DEFERRAL_MARKER);
      if (deferred && !allowMacosCapacityException) continue;
      const result = deferred
        ? verifyMacosDeferral(gate, run, jobs, sha)
        : { platforms: assertGateJobs(gate, jobs) };
      return {
        workflow: gate.workflow,
        name: gate.name,
        sha,
        runId: run.id,
        runUrl: run.html_url || null,
        conclusion: run.conclusion,
        ...result,
      };
    }
    const activeRun = exactRuns.some(
      (candidate) => candidate.status !== "completed",
    );
    const terminalFailure = exactRuns.find(
      (candidate) =>
        candidate.status === "completed" &&
        candidate.conclusion &&
        candidate.conclusion !== "success",
    );
    if ((!activeRun && terminalFailure) || Date.now() >= deadline) {
      const observed = exactRuns
        .map(
          (candidate) =>
            `${candidate.id}:${candidate.conclusion || candidate.status}`,
        )
        .join(", ");
      throw new Error(
        `${gate.name} has no successful completed run for exact SHA ${sha}` +
          (observed ? ` (observed ${observed})` : ""),
      );
    }
    await sleep(Math.max(1000, pollMs));
  }
}

export async function verifyCliReleaseGates(options = {}) {
  const sha = assertString(options.sha || process.env.GITHUB_SHA, "GITHUB_SHA");
  const repository = assertString(
    options.repository || process.env.GITHUB_REPOSITORY,
    "GITHUB_REPOSITORY",
  );
  const token = assertString(
    options.token || process.env.GITHUB_TOKEN,
    "GITHUB_TOKEN",
  );
  const results = [];
  const evidenceFile = options.reuseEvidenceFile;
  const evidence =
    evidenceFile && fs.existsSync(evidenceFile)
      ? reusableEvidence(sha, evidenceFile)
      : null;
  for (const gate of options.gates || REQUIRED_CLI_RELEASE_GATES) {
    if (evidence) {
      results.push(
        await verifyReusedWorkflow(
          { ...options, repository, token },
          sha,
          gate,
          evidence,
        ),
      );
      continue;
    }
    results.push(
      await verifyWorkflowGate({
        ...options,
        repository,
        token,
        sha,
        gate,
      }),
    );
  }
  return {
    schema: 1,
    verifiedAt: new Date().toISOString(),
    repository,
    sha,
    gates: results,
    ...(evidence && {
      reusedEvidence: {
        source: evidence.source,
        policyChanges: evidence.policyChanges,
      },
    }),
  };
}

async function main() {
  const result = await verifyCliReleaseGates({
    allowMacosCapacityException:
      process.env.CC_RELEASE_ALLOW_MACOS_CAPACITY_EXCEPTION === "true",
    reuseEvidenceFile: process.env.CC_RELEASE_REUSE_EVIDENCE,
  });
  const output = path.resolve(
    process.env.CC_RELEASE_GATE_OUTPUT || "cli-release-gate.json",
  );
  fs.writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  process.stdout.write(
    `Verified ${result.gates.length} CLI release gates for exact SHA ${result.sha}\n`,
  );
  for (const gate of result.gates) {
    if (gate.deferredPlatforms?.includes("macos")) {
      process.stdout.write(`${gate.name} recorded explicit macOS deferral\n`);
    }
  }
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  main().catch((error) => {
    process.stderr.write(`CLI release gate failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
