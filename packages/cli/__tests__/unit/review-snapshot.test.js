import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Command } from "commander";
import {
  runReview,
  runReviewComment,
  registerReviewCommand,
  parseFindings,
} from "../../src/commands/review.js";
import {
  buildReviewReport,
  findingKey,
} from "../../src/lib/review-pipeline.js";
import { reconcileComments } from "../../src/lib/review-comment-anchor.js";
import { executeTool } from "../../src/runtime/agent-core.js";

const root = fs.realpathSync(os.tmpdir());
let cwd;
function git(...args) {
  return execFileSync(
    "git",
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd, encoding: "utf8", stdio: "pipe" },
  ).trim();
}
function write(text, name = "a.js") {
  fs.writeFileSync(path.join(cwd, name), text);
}
const issue = {
  path: "a.js",
  line: 1,
  title: "A",
  body: "case A",
  severity: "High",
};
function runner(findings = [issue]) {
  return {
    loadConfig: () => ({}),
    applyConfigLlmDefaults: () => {},
    writeOut: vi.fn(),
    writeErr: vi.fn(),
    dimensions: [{ key: "correctness", label: "Correctness", hint: "bugs" }],
    runAgentHeadless: vi.fn(async ({ prompt }) => ({
      exitCode: 0,
      result: JSON.stringify(
        prompt.includes("SKEPTICAL")
          ? { reproduced: true, confidence: 0.9, reason: "fixture" }
          : findings,
      ),
    })),
  };
}
describe("read-only Git snapshot", () => {
  beforeEach(() => {
    cwd = fs.mkdtempSync(path.join(root, "cc-review-snapshot-"));
    git("init", "-q");
    git("config", "core.autocrlf", "false");
    write("const n = 1;\n");
    git("add", "a.js");
    git("commit", "-qm", "base");
    write("const n = 2;\n");
    git("add", "a.js");
    write("const n = 3;\n");
  });
  afterEach(() => {
    if (
      path.dirname(cwd) === root &&
      path.basename(cwd).startsWith("cc-review-snapshot-")
    )
      fs.rmSync(cwd, { recursive: true, force: true });
  });
  it.each([
    [{ staged: true }, 2],
    [{}, 3],
    [{ base: "HEAD~1" }, 2],
    [{ range: "HEAD~1..HEAD" }, 2],
    [{ range: "HEAD~1...HEAD" }, 2],
  ])(
    "binds finder, verifier, paged read_file and anchor to %j",
    async (scope, n) => {
      if (scope.base || scope.range) git("commit", "-qm", "staged");
      const deps = runner();
      const before = git("status", "--porcelain");
      const result = await runReview(
        {
          cwd,
          ...scope,
          effort: "high",
          paths: ["a.js"],
          outputFormat: "json",
        },
        deps,
      );
      const { snapshot, findings, complete } = JSON.parse(
        deps.writeOut.mock.calls[0][0],
      );
      expect(complete).toBe(true);
      expect(snapshot.files).toEqual(["a.js"]);
      const line = "const n = " + n + ";";
      expect(findings[0]).toMatchObject({
        verified: true,
        anchor: { anchorLine: line, status: "current" },
      });
      expect(result.snapshot.id).toBe(snapshot.id);
      expect(deps.runAgentHeadless).toHaveBeenCalledTimes(2);
      for (const [options] of deps.runAgentHeadless.mock.calls) {
        expect(options.prompt).toContain(line);
        expect(options.prompt).toContain(snapshot.id);
        expect(options.allowedTools).toEqual(["read_file"]);
        const context = { cwd, reviewSnapshotRead: options.reviewSnapshotRead };
        const page = await executeTool(
          "read_file",
          { path: "a.js", offset: 1, limit: 1 },
          context,
        );
        expect(page.content.trim()).toBe(line);
        expect(page.fileVersion).toBe(snapshot.id);
        expect(
          (await executeTool("read_file", { path: "other.js" }, context)).error,
        ).toBeTruthy();
      }
      expect(git("status", "--porcelain")).toBe(before);
    },
    20000,
  );
  it("rejects off-hunk, deleted, and unknown paths before verification", async () => {
    write("unchanged\n".repeat(25), "other.txt");
    git("add", "other.txt");
    git("commit", "-qm", "second");
    git("rm", "-fq", "a.js");
    write("changed\n" + "unchanged\n".repeat(24), "other.txt");
    const deps = runner([
      issue,
      { ...issue, path: "other.txt", line: 18 },
      { ...issue, path: "missing" },
    ]);
    const r = await runReview({ cwd, snapshotJson: true }, deps);
    expect(r.complete).toBe(false);
    expect(r.failures.map((f) => f.code)).toEqual([
      "outside-hunk",
      "outside-hunk",
      "outside-scope",
    ]);
    expect(deps.runAgentHeadless).toHaveBeenCalledTimes(1);
    expect(r.report.findings).toEqual([]);
  });
  it("marks an index changed during review stale without reading the new contents", async () => {
    const deps = runner();
    deps.runAgentHeadless.mockImplementationOnce(async () => {
      git("add", "a.js");
      return { result: JSON.stringify([issue]) };
    });
    const r = await runReview({ cwd, staged: true, snapshotJson: true }, deps);
    expect(r.complete).toBe(false);
    expect(r.report.findings[0].anchor).toMatchObject({
      anchorLine: "const n = 2;",
      status: "outdated",
      line: null,
    });
  });
  it("rejects late edits and a newly created untracked file while preserving the prior view", async () => {
    const deps = runner();
    deps.runAgentHeadless.mockImplementationOnce(async () => {
      write("const n = 4;\n");
      write("new", "new.js");
      return { result: JSON.stringify([issue]) };
    });
    const r = await runReview({ cwd, snapshotJson: true }, deps);
    expect(r.complete).toBe(false);
    expect(r.report.findings[0].anchor).toMatchObject({
      status: "outdated",
      anchorLine: "const n = 3;",
      line: null,
    });
    expect(r.snapshot.files).toEqual(["a.js"]);
  });
  it("excludes a patch which exceeds the budget and keeps other complete hunks", async () => {
    write("DO_NOT_SEND" + "x".repeat(200000), "0-large");
    git("add", "0-large");
    const deps = runner();
    const r = await runReview({ cwd, staged: true, snapshotJson: true }, deps);
    expect(r.complete).toBe(false);
    expect(r.snapshot.skipped).toContainEqual({
      path: "0-large",
      reason: "diff-truncated",
    });
    expect(r.report.findings).toHaveLength(1);
    expect(deps.runAgentHeadless.mock.calls[0][0].prompt).not.toContain(
      "DO_NOT_SEND",
    );
  });
  it("keeps valid adjacent findings but never accepts invalid coordinates", async () => {
    const deps = runner([issue, { ...issue, line: 99 }]);
    const result = await runReview(
      { cwd, staged: true, snapshotJson: true },
      deps,
    );
    expect(result.complete).toBe(false);
    expect(result.report.findings).toHaveLength(1);
    expect(result.failures[0].code).toBe("outside-hunk");
  });
  it("keeps Unicode rename target and rejects a PR head mismatch before dispatch", async () => {
    git("commit", "-qm", "staged changes before rename");
    git("mv", "a.js", "新 文件.js");
    const deps = runner([]);
    const r = await runReview({ cwd, staged: true, snapshotJson: true }, deps);
    expect(r.snapshot.files).toEqual(["新 文件.js"]);
    git("commit", "-qm", "rename");
    const pr = await runReviewComment(
      { cwd, base: "HEAD~1" },
      { ...deps, resolvePr: () => ({ headRefOid: "old" }) },
    );
    expect(pr.failure).toBe("pr-target-mismatch");
    expect(deps.runAgentHeadless).toHaveBeenCalledTimes(1);
  });
  it("uses the PR base commit even when the local branch has moved, rejecting a conflicting explicit range", async () => {
    git("commit", "-qm", "new head");
    const deps = {
      ...runner(),
      resolvePr: () => ({
        headRefOid: git("rev-parse", "HEAD"),
        baseRefName: "HEAD",
        baseRefOid: git("rev-parse", "HEAD~1"),
      }),
    };
    const good = await runReviewComment({ cwd }, deps);
    expect(good.complete).toBe(true);
    expect(good.findings).toHaveLength(1);
    const bad = await runReviewComment({ cwd, range: "HEAD..HEAD" }, deps);
    expect(bad.failure).toBe("pr-target-mismatch");
    expect(deps.runAgentHeadless).toHaveBeenCalledTimes(1);
  });
  it("skips a type change without misaligning the next patch", async () => {
    const oid = git("rev-parse", "HEAD:a.js");
    git("update-index", "--cacheinfo", "120000," + oid + ",a.js");
    write("export const ok = true;\n", "b.js");
    git("add", "b.js");
    const deps = runner([{ ...issue, path: "b.js" }]);
    const r = await runReview({ cwd, staged: true, snapshotJson: true }, deps);
    expect(r.complete).toBe(false);
    expect(r.snapshot.skipped).toContainEqual({
      path: "a.js",
      reason: "not-regular",
    });
    expect(r.report.findings[0].anchor.anchorLine).toBe(
      "export const ok = true;",
    );
    expect(deps.runAgentHeadless.mock.calls[0][0].prompt).not.toContain(
      "const n = 1;",
    );
  });
  it("omits both copies when a staged deletion is recreated untracked", async () => {
    git("rm", "-fq", "a.js");
    write("UNTRACKED_REPLACEMENT");
    write("KEEP_ME", "b.js");
    const deps = runner([]);
    const r = await runReview({ cwd, snapshotJson: true }, deps);
    expect(r.snapshot.skipped).toContainEqual({
      path: "a.js",
      reason: "ambiguous-path",
    });
    expect(r.snapshot.files).toEqual(["b.js"]);
    const prompt = deps.runAgentHeadless.mock.calls[0][0].prompt;
    expect(prompt).toContain("KEEP_ME");
    expect(prompt).not.toMatch(/UNTRACKED_REPLACEMENT|const n = 1;/u);
  });
  it("can snapshot a first staged file before the initial commit", async () => {
    git("symbolic-ref", "HEAD", "refs/heads/unborn");
    git("add", "a.js");
    const r = await runReview(
      { cwd, snapshotJson: true, staged: true },
      runner(),
    );
    expect(r.complete).toBe(true);
    expect(r.report.findings[0].anchor.anchorLine).toBe("const n = 3;");
  });
  it("never submits binary, secret or incomplete content as verified files", async () => {
    write("DO_NOT_SEND", ".env");
    write("\u0000DO_NOT_SEND", "binary");
    const deps = runner([]);
    const r = await runReview({ cwd, snapshotJson: true }, deps);
    expect(r.complete).toBe(false);
    expect(r.snapshot.skipped.map((s) => s.reason).sort()).toEqual([
      "binary",
      "sensitive",
    ]);
    expect(deps.runAgentHeadless.mock.calls[0][0].prompt).not.toContain(
      "DO_NOT_SEND",
    );
  });
  it("treats IDE scopes as literal paths, including flags and wildcard syntax", async () => {
    write("value", "--fix");
    const deps = runner([]);
    const r = await runReview(
      { cwd, snapshotJson: true, paths: ["--fix", "*.js"] },
      deps,
    );
    expect(r.snapshot.files).toEqual(["--fix"]);
    expect(r.complete).toBe(true);
    await expect(
      runReview({ cwd, snapshotJson: true, fix: true }, deps),
    ).rejects.toThrow("read-only");
    const program = new Command();
    registerReviewCommand(program);
    const cmd = program.commands[0];
    cmd.parseOptions(["--snapshot-json", "--paths=--fix", "--paths=*.js"]);
    expect(cmd.opts()).toMatchObject({
      snapshotJson: true,
      paths: ["--fix", "*.js"],
    });
  });
});
describe("stable finding identity", () => {
  it.each([79, 80, 81])("uses the entire title after %i characters", (n) => {
    const pair = ["A", "B"].map((s) => ({
      ...issue,
      title: "文".repeat(n) + s,
      category: "bugs",
    }));
    expect(parseFindings(JSON.stringify(pair))).toHaveLength(2);
    const opts = {
      fileContents: new Map([["a.js", "text"]]),
      snapshotId: "first",
    };
    const anchors = buildReviewReport(pair, opts).findings.map((f) => f.anchor);
    expect(anchors[0].id).not.toBe(anchors[1].id);
    expect(
      buildReviewReport(pair, { ...opts, snapshotId: "second" }).findings[0]
        .anchor.id,
    ).not.toBe(anchors[0].id);
    expect(
      reconcileComments(anchors, "text", { resolvedIds: [anchors[0].legacyId] })
        .ambiguous,
    ).toHaveLength(2);
    expect(
      reconcileComments(anchors, "text", { resolvedIds: [anchors[0].id] })
        .resolved,
    ).toHaveLength(1);
    const kept = buildReviewReport(pair, {
      ...opts,
      verdicts: { [findingKey(pair[0])]: { verified: false } },
    });
    expect(kept.findings.map((f) => f.anchor.id)).toEqual([anchors[1].id]);
  });
  it("keeps untitled issues distinct and unions evidence from separate finders", () => {
    expect(
      parseFindings(
        JSON.stringify(
          ["A", "B"].map((body) => ({ ...issue, title: "", body })),
        ),
      ),
    ).toHaveLength(2);
    expect(
      buildReviewReport([
        { ...issue, evidence: "x" },
        { ...issue, evidence: "y" },
      ]).findings.map((f) => f.evidence),
    ).toEqual(["x\ny"]);
  });
});
