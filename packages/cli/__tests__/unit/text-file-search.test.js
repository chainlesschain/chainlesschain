import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { searchTextFile } from "../../src/lib/text-file-search.js";
import {
  executeTool,
  _agentToolProcessDeps,
} from "../../src/runtime/agent-core.js";

const dirs = [];
function fixture(content, name = "long.txt") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-text-search-test-"));
  dirs.push(dir);
  const file = path.join(dir, name);
  fs.writeFileSync(file, content);
  return { dir, file };
}
afterEach(() => {
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

describe("long text file keyword search", () => {
  it("distinguishes invalid directory content patterns from native no-match results", async () => {
    const { dir } = fixture("needle");
    const searchDirectory = (pattern) =>
      executeTool(
        "search_files",
        { directory: dir, pattern, content_search: true, regex: true },
        { cwd: dir },
      );

    expect(await searchDirectory("needle")).toMatchObject({
      matches: [expect.stringContaining("long.txt")],
    });
    expect(await searchDirectory("absent-word")).toMatchObject({
      files: [],
      message: "No matches found",
    });
    expect(await searchDirectory("[")).toMatchObject({
      code: "ERR_SEARCH_INCOMPLETE",
      matches: [],
      failures: [expect.objectContaining({ exitCode: 2 })],
    });
  });

  it("does not report a timed-out directory search as no matches", async () => {
    const { dir } = fixture("needle");
    const spy = vi
      .spyOn(_agentToolProcessDeps, "runSearch")
      .mockImplementation(() => {
        throw Object.assign(new Error("timed out"), {
          code: "ETIMEDOUT",
          status: null,
        });
      });
    try {
      const result = await executeTool(
        "search_files",
        { directory: dir, pattern: "needle", content_search: true },
        { cwd: dir },
      );
      expect(result).toMatchObject({
        code: "ERR_SEARCH_INCOMPLETE",
        truncated: true,
        matches: [],
      });
      expect(result.failures[0].code).toBe("ETIMEDOUT");
      expect(result.message).not.toBe("No matches found");
    } finally {
      spy.mockRestore();
    }
  });

  it("distinguishes a filename miss from a content search", async () => {
    const { dir } = fixture("needle");
    const spy = vi
      .spyOn(_agentToolProcessDeps, "runSearch")
      .mockImplementation(() => {
        throw Object.assign(new Error("no matches"), { status: 1 });
      });
    try {
      const result = await executeTool(
        "search_files",
        { directory: dir, pattern: "needle" },
        { cwd: dir },
      );
      expect(result.error).toBeUndefined();
      expect(result.hint).toContain("filenames only");
    } finally {
      spy.mockRestore();
    }
  });

  it("provides a concrete content-search correction for a directory passed as path", async () => {
    const { dir } = fixture("Verify CI gate integrity contracts");
    const result = await executeTool(
      "search_files",
      {
        path: dir,
        pattern: "Verify CI gate integrity",
      },
      { cwd: dir },
    );
    expect(result).toMatchObject({
      code: "ERR_TEXT_SEARCH_DIRECTORY",
      suggestedArguments: {
        directory: dir,
        pattern: "Verify CI gate integrity",
        content_search: true,
      },
    });
    expect(result.hint).toContain("filenames only");
  });

  it("explains how to correct invalid text-search options", async () => {
    const { file } = fixture("needle");
    const result = await searchTextFile(file, {
      pattern: "needle",
      maxMatches: null,
    });
    expect(result.code).toBe("ERR_TEXT_SEARCH_OPTIONS");
    expect(result.hint).toContain("maxMatches 1..100");
    expect(result.hint).toContain("do not pass null");
    expect((await searchTextFile(file, { pattern: "needle" })).count).toBe(1);
  });

  it.each([1200, 2000, 3500])(
    "returns the requested context across scan windows (%i)",
    async (contextChars) => {
      const text =
        "x".repeat(65530) +
        "needle" +
        "x".repeat(20) +
        "needle" +
        "y".repeat(70000);
      const { file } = fixture(text);
      const args = { pattern: "needle", contextChars };
      const result = await searchTextFile(file, args);
      expect(result.count).toBe(2);
      for (const hit of result.matches)
        expect(hit.context).toBe(
          text.slice(hit.offset - contextChars, hit.offset + 6 + contextChars),
        );
    },
  );

  it("directs empty single-file searches to paged reads without searching", async () => {
    const { dir } = fixture("needle");
    const result = await executeTool(
      "search_files",
      { path: "long.txt", pattern: "" },
      { cwd: dir },
    );
    expect(result).toMatchObject({
      code: "ERR_TEXT_SEARCH_OPTIONS",
      hint: expect.stringContaining(
        "use read_file with path, offset, and limit",
      ),
    });
    expect(result.matches).toBeUndefined();
  });

  it("uses bounded excerpts in the same single-file tool call when the requested context is oversized", async () => {
    const { dir } = fixture(
      "x".repeat(2500) + "needle" + "y".repeat(2500) + "needle",
    );
    const search = (contextChars) =>
      executeTool(
        "search_files",
        { path: "long.txt", pattern: "needle", maxMatches: 1, contextChars },
        { cwd: dir },
      );
    const oversized = await search(1800);
    expect(oversized.matches[0].context).toHaveLength(3606);
    expect(oversized.nextOffset).toBe(2506);
    for (const value of [null, -1, "1800", 1800.5]) {
      expect((await search(value)).code).toBe("ERR_TEXT_SEARCH_OPTIONS");
    }
  });

  it("continues a page-sized excerpt at the requested start, including escaped text", async () => {
    const prefix = "abc\n".repeat(20000) + "x".repeat(120);
    const text = prefix + "needle" + "\u0001".repeat(50000);
    const { dir } = fixture(text);
    for (const radius of [50008, Number.MAX_SAFE_INTEGER]) {
      const result = await executeTool(
        "search_files",
        { path: "long.txt", pattern: "needle", contextChars: radius },
        { cwd: dir },
      );
      const [hit] = result.matches;
      expect(hit.contextTruncated).toBe(true);
      expect(JSON.stringify(hit).length).toBeLessThanOrEqual(24000);
      const start = Math.max(0, prefix.length - radius);
      expect(hit.contextStartOffset).toBe(start);
      const page = await executeTool("read_file", hit.nextRead, { cwd: dir });
      expect(page.readSpan.start).toBe(start);
      expect(page.content.startsWith(text.slice(start, start + 30))).toBe(true);
    }
  });

  it("can follow a search cursor in a file larger than the whole-file read limit", async () => {
    const { dir } = fixture(
      "z".repeat(9 * 1024 * 1024) +
        "\n" +
        "a".repeat(60_000) +
        "needle" +
        "b".repeat(60_000),
    );
    const run = (tool, args) => executeTool(tool, args, { cwd: dir });
    const result = await run("search_files", {
      path: "long.txt",
      pattern: "needle",
      contextChars: 55_000,
    });
    const [hit] = result.matches;
    expect(hit.nextRead).toMatchObject({ offset: 2, column: 5001, raw: true });
    let page = await run("read_file", hit.nextRead),
      content = page.content;
    while (page.nextRead) {
      expect(page.content.length).toBeGreaterThan(0);
      page = await run("read_file", page.nextRead);
      content += page.content;
    }
    expect(content).toBe("a".repeat(55_000) + "needle" + "b".repeat(60_000));
  });

  it("explains literal alternation misses without silently changing search semantics", async () => {
    const { file } = fixture(
      "const startService = () => {};\nconst waitForLine = () => {};",
    );
    const literal = await searchTextFile(file, {
      pattern: "startService|waitForLine",
    });
    expect(literal.matches).toHaveLength(0);
    expect(literal.hint).toContain("regex: true");
    const regex = await searchTextFile(file, {
      pattern: "startService|waitForLine",
      regex: true,
    });
    expect(regex.matches).toHaveLength(2);
    const exact = await searchTextFile(file, { pattern: "startService" });
    expect(exact.matches).toHaveLength(1);
    expect(exact.hint || "").not.toContain("No literal matches");
  });
  it("respects host concurrency admission and releases its worker lease", async () => {
    const { file } = fixture("needle");
    const release = vi.fn();
    const admitTool = vi.fn(() => ({ release }));
    expect(
      (
        await searchTextFile(file, {
          pattern: "needle",
          hostResourceBudget: { admitTool },
        })
      ).count,
    ).toBe(1);
    expect(admitTool).toHaveBeenCalledWith({ kind: "text-search" });
    expect(release).toHaveBeenCalledOnce();
    const denied = await searchTextFile(file, {
      pattern: "needle",
      hostResourceBudget: {
        admitTool() {
          throw Object.assign(new Error("busy"), {
            budgetReason: "concurrency",
          });
        },
      },
    });
    expect(denied).toMatchObject({
      code: "ERR_HOST_RESOURCE_BUDGET",
      reason: "concurrency",
    });
  });

  it("finds a late match in a multi-megabyte file with exact line/column and context", async () => {
    const { file } = fixture(
      "ordinary line\n".repeat(400000) + "before 关键字🙂 after\n",
    );
    const r = await searchTextFile(file, { pattern: "关键字🙂" });
    expect(r.error).toBeUndefined();
    expect(r.hasMore).toBe(false);
    expect(r.matches).toHaveLength(1);
    expect(r.matches[0]).toMatchObject({
      line: 400001,
      column: 8,
      text: "关键字🙂",
    });
    expect(r.matches[0].context).toContain("before 关键字🙂 after");
  });

  it("finds literal matches across scan windows in a large single line", async () => {
    const text =
      "x".repeat(65534) + "跨界🙂keyword" + "y".repeat(80000) + "跨界🙂keyword";
    const { file } = fixture(text);
    const first = await searchTextFile(file, {
      pattern: "跨界🙂keyword",
      maxMatches: 1,
    });
    expect(first.matches[0]).toMatchObject({
      offset: 65534,
      line: 1,
      column: 65535,
    });
    const next = await searchTextFile(file, {
      pattern: "跨界🙂keyword",
      offset: first.nextOffset,
    });
    expect(next.matches).toHaveLength(1);
    expect(next.matches[0].offset).toBe(text.lastIndexOf("跨界🙂keyword"));
  });

  it("supports bounded regex, case sensitivity and literal shell metacharacters", async () => {
    const { file } = fixture("alpha\nALPHA\nFAIL E123\nx'; $(echo secret)\n");
    expect((await searchTextFile(file, { pattern: "alpha" })).count).toBe(2);
    expect(
      (await searchTextFile(file, { pattern: "alpha", caseSensitive: true }))
        .count,
    ).toBe(1);
    expect(
      (await searchTextFile(file, { pattern: "FAIL E[0-9]+", regex: true }))
        .matches[0].line,
    ).toBe(3);
    expect(
      (await searchTextFile(file, { pattern: "x'; $(echo secret)" })).count,
    ).toBe(1);
    expect(
      (await searchTextFile(file, { pattern: "[", regex: true })).code,
    ).toBe("ERR_TEXT_SEARCH_PATTERN");
  });

  it("bounds pathological regular expressions with a worker deadline", async () => {
    const { file } = fixture("a".repeat(100000) + "!");
    const r = await searchTextFile(file, {
      pattern: "(a+)+$",
      regex: true,
      timeout: 200,
    });
    expect(r.code).toBe("ERR_TEXT_SEARCH_TIMEOUT");
    expect(r.truncated).toBe(true);
  });

  it("routes search hits into read_file and preserves credential/path guards", async () => {
    const { dir, file } = fixture("first\nneedle here\nlast");
    const r = await executeTool(
      "search_files",
      { path: file, pattern: "needle" },
      { cwd: dir },
    );
    expect(r.error).toBeUndefined();
    const read = await executeTool("read_file", r.matches[0].nextRead, {
      cwd: dir,
    });
    expect(read.content).toContain("needle here");
    fs.writeFileSync(path.join(dir, ".env"), "TOP_SECRET=needle");
    const blocked = await executeTool(
      "search_files",
      { path: ".env", pattern: "needle" },
      { cwd: dir },
    );
    expect(blocked.error).toBeTruthy();
    expect(JSON.stringify(blocked)).not.toContain("TOP_SECRET");
    const outside = await executeTool(
      "search_files",
      { path: file, pattern: "needle" },
      { cwd: path.join(dir, "subdir") },
    );
    expect(outside.error).toContain("Workspace Path Guard");
  });
});
