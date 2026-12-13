import { describe, expect, it } from "vitest";
import {
  assertGateJobs,
  jobPlatform,
  verifyWorkflowGate,
} from "../../scripts/verify-release-gates.mjs";

const gate = {
  workflow: "cli-ci.yml",
  name: "CLI CI",
  platforms: ["linux", "windows", "macos"],
};

function job(name, labels = []) {
  return { name, labels, status: "completed", conclusion: "success" };
}

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

const marker =
  "Scoped documentation check (macOS deferred for npm) / Detect and validate scoped documentation";

function deferralFixture({
  event = "workflow_dispatch",
  mutate = (jobs) => jobs,
  fullRun = false,
} = {}) {
  const sha = "release-sha";
  const deferred = {
    id: 10,
    head_sha: sha,
    event,
    status: "completed",
    conclusion: "success",
    updated_at: "2026-12-01",
  };
  const jobs = [
    job(marker, ["ubuntu-latest"]),
    job("verify-cli (ubuntu-latest)", ["ubuntu-latest"]),
    job("verify-cli (windows-latest)", ["windows-latest"]),
    { ...job("test-macos"), conclusion: "skipped" },
    {
      ...job("Test-only PM exploration recovery three-OS aggregate"),
      conclusion: "skipped",
    },
  ].map((job) => ({ ...job, head_sha: sha }));
  const fetchImpl = async (url) => {
    if (url.includes("/workflows/"))
      return response({
        workflow_runs: fullRun
          ? [
              deferred,
              {
                ...deferred,
                id: 11,
                event: "pull_request",
                updated_at: "2026-11-30",
              },
            ]
          : [deferred],
      });
    if (url.includes("/runs/11/"))
      return response({
        jobs: [...jobs.slice(1, 3), job("mac", ["macos-15"])],
      });
    return response({ jobs: mutate(jobs) });
  };
  return {
    fetchImpl,
    repository: "org/repo",
    token: "test",
    sha,
    gate,
    allowMacosCapacityException: true,
  };
}

describe("exact-SHA CLI release gates", () => {
  it("classifies runner labels and requires all three platforms", () => {
    expect(jobPlatform(job("test", ["ubuntu-latest"]))).toBe("linux");
    expect(jobPlatform(job("test", ["windows-latest"]))).toBe("windows");
    expect(jobPlatform(job("verify-cli (macos-15)"))).toBe("macos");
    expect(
      assertGateJobs(gate, [
        job("linux", ["ubuntu-latest"]),
        job("windows", ["windows-latest"]),
        job("mac", ["macos-15"]),
      ]),
    ).toEqual(["linux", "macos", "windows"]);
  });

  it("rejects skipped/failed jobs and an incomplete matrix", () => {
    expect(() =>
      assertGateJobs(gate, [
        job("linux", ["ubuntu-latest"]),
        { ...job("windows", ["windows-latest"]), conclusion: "skipped" },
        job("mac", ["macos-15"]),
      ]),
    ).toThrow(/non-success jobs/);
    expect(() =>
      assertGateJobs(gate, [
        job("linux", ["ubuntu-latest"]),
        job("windows", ["windows-latest"]),
      ]),
    ).toThrow(/missing required platform jobs: macos/);
  });

  it("permits only explicitly optional skipped jobs", () => {
    expect(
      assertGateJobs({ ...gate, optionalJobs: [/dry-run-publish/i] }, [
        job("linux", ["ubuntu-latest"]),
        job("windows", ["windows-latest"]),
        job("mac", ["macos-15"]),
        {
          ...job("dry-run-publish", ["ubuntu-latest"]),
          conclusion: "skipped",
        },
      ]),
    ).toEqual(["linux", "macos", "windows"]);
  });

  it("selects only a successful run attached to the exact release SHA", async () => {
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      if (url.includes("/workflows/")) {
        return response({
          workflow_runs: [
            { id: 1, head_sha: "old", conclusion: "success" },
            {
              id: 2,
              head_sha: "release-sha",
              conclusion: "success",
              updated_at: "2026-08-01T00:00:00Z",
              html_url: "https://example.test/runs/2",
            },
          ],
        });
      }
      return response({
        jobs: [
          job("linux", ["ubuntu-latest"]),
          job("windows", ["windows-latest"]),
          job("mac", ["macos-15"]),
        ],
      });
    };
    await expect(
      verifyWorkflowGate({
        fetchImpl,
        apiUrl: "https://api.example.test",
        repository: "org/repo",
        token: "test",
        sha: "release-sha",
        gate,
      }),
    ).resolves.toMatchObject({ sha: "release-sha", runId: 2 });
    expect(calls[1]).toContain("/actions/runs/2/jobs");
    expect(calls[1]).toContain("filter=latest");
  });

  it("checks failures on later pages of the latest run attempt", async () => {
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      if (url.includes("/workflows/")) {
        return response({
          workflow_runs: [
            { id: 7, head_sha: "release-sha", conclusion: "success" },
          ],
        });
      }
      const firstPage = url.includes("page=1");
      return response({
        total_count: 21,
        jobs: firstPage
          ? [
              job("linux", ["ubuntu-latest"]),
              job("windows", ["windows-latest"]),
              job("mac", ["macos-15"]),
              ...Array.from({ length: 17 }, (_, i) => job(`job-${i}`)),
            ]
          : [{ ...job("late failure"), conclusion: "failure" }],
      });
    };
    await expect(
      verifyWorkflowGate({
        fetchImpl,
        repository: "org/repo",
        token: "test",
        sha: "release-sha",
        gate,
      }),
    ).rejects.toThrow(/late failure=completed\/failure/);
    expect(calls).toHaveLength(3);
    expect(calls[2]).toContain("filter=latest&per_page=20&page=2");
  });

  it("rejects an incomplete latest-attempt job listing", async () => {
    const fetchImpl = async (url) =>
      url.includes("/workflows/")
        ? response({
            workflow_runs: [
              { id: 8, head_sha: "release-sha", conclusion: "success" },
            ],
          })
        : response({
            total_count: 21,
            jobs: [
              job("linux", ["ubuntu-latest"]),
              job("windows", ["windows-latest"]),
              job("mac", ["macos-15"]),
            ],
          });
    await expect(
      verifyWorkflowGate({
        fetchImpl,
        repository: "org/repo",
        token: "test",
        sha: "release-sha",
        gate,
      }),
    ).rejects.toThrow(/returned 3 of 21 latest jobs/);
  });

  it("rejects a green run belonging only to an older SHA", async () => {
    const fetchImpl = async () =>
      response({
        workflow_runs: [{ id: 1, head_sha: "old", conclusion: "success" }],
      });
    await expect(
      verifyWorkflowGate({
        fetchImpl,
        repository: "org/repo",
        token: "test",
        sha: "release-sha",
        gate,
      }),
    ).rejects.toThrow(/no successful completed run for exact SHA release-sha/);
  });

  it("waits for an active retry instead of failing on an older failed run", async () => {
    let runPolls = 0;
    const fetchImpl = async (url) => {
      if (!url.includes("/workflows/")) {
        return response({
          jobs: [
            job("linux", ["ubuntu-latest"]),
            job("windows", ["windows-latest"]),
            job("mac", ["macos-15"]),
          ],
        });
      }
      runPolls += 1;
      return response({
        workflow_runs:
          runPolls === 1
            ? [
                {
                  id: 4,
                  head_sha: "release-sha",
                  status: "completed",
                  conclusion: "failure",
                },
                {
                  id: 5,
                  head_sha: "release-sha",
                  status: "in_progress",
                  conclusion: null,
                },
              ]
            : [
                {
                  id: 5,
                  head_sha: "release-sha",
                  status: "completed",
                  conclusion: "success",
                },
              ],
      });
    };
    await expect(
      verifyWorkflowGate({
        fetchImpl,
        repository: "org/repo",
        token: "test",
        sha: "release-sha",
        gate,
        waitMs: 60_000,
        pollMs: 1,
        sleep: async () => {},
      }),
    ).resolves.toMatchObject({ runId: 5 });
  });

  it("records explicit macOS deferral without waiting for a three-platform run", async () => {
    await expect(verifyWorkflowGate(deferralFixture())).resolves.toMatchObject({
      runId: 10,
      sha: "release-sha",
      platforms: ["linux", "windows"],
      deferredPlatforms: ["macos"],
      deferredJobs: [
        "test-macos",
        "Test-only PM exploration recovery three-OS aggregate",
      ],
    });
  });

  it("preserves full-matrix verification when npm deferral is disabled", async () => {
    await expect(
      verifyWorkflowGate({
        ...deferralFixture({ fullRun: true }),
        allowMacosCapacityException: false,
      }),
    ).resolves.toMatchObject({
      runId: 11,
      platforms: ["linux", "macos", "windows"],
    });
  });

  it.each([
    ["an unmarked run", { mutate: (jobs) => jobs.slice(1) }],
    ["a non-dispatch event", { event: "pull_request" }],
    [
      "a missing Windows result",
      { mutate: (jobs) => jobs.filter((job) => !job.name.includes("windows")) },
    ],
    [
      "a skipped Linux result",
      {
        mutate: (jobs) =>
          jobs.map((job) =>
            job.name.startsWith("verify-cli (ubuntu")
              ? { ...job, conclusion: "skipped" }
              : job,
          ),
      },
    ],
    [
      "a failed or timed-out required job",
      {
        mutate: (jobs) =>
          jobs.map((job) =>
            job.name.startsWith("verify-cli (windows")
              ? { ...job, conclusion: "timed_out" }
              : job,
          ),
      },
    ],
    [
      "a failure in the deferred aggregate",
      {
        mutate: (jobs) =>
          jobs.map((job) =>
            job.name.includes("aggregate")
              ? { ...job, conclusion: "failure" }
              : job,
          ),
      },
    ],
    [
      "a job from a different source",
      {
        mutate: (jobs) =>
          jobs.map((job) =>
            job.name.startsWith("verify-cli (windows")
              ? { ...job, head_sha: "old" }
              : job,
          ),
      },
    ],
  ])("rejects macOS deferral with %s", async (_name, options) => {
    await expect(
      verifyWorkflowGate(deferralFixture(options)),
    ).rejects.toThrow();
  });
});
