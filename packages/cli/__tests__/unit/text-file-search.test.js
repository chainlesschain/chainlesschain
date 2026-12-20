import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { Worker } from "node:worker_threads";
import {
  searchTextFile,
  searchDirectoryContents,
} from "../../src/lib/text-file-search.js";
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

// executeTool decorates the authorized result with the resolved file and
// the original argument on each nextRead before sending it to the model.
function toolPageBytes(file, args, result) {
  return Buffer.byteLength(
    JSON.stringify({
      ...result,
      path: file,
      matches: result.matches.map((hit) => ({
        ...hit,
        nextRead: { path: args.path, ...hit.nextRead },
      })),
    }),
  );
}

describe("long text file keyword search", () => {
  it.each([
    [65534, "--", "---", false],
    [65535, "--", "---", false],
    [65536, "--", "---", false],
    [65534, "😀😀", "😀😀😀", false],
    [65535, "(?=😀)", "😀😀", true],
  ])(
    "keeps non-overlapping %s / %s hits across windows and page sizes",
    async (n, pattern, run, regex) => {
      const text =
        "a".repeat(n) +
        run +
        "b".repeat(65536 - run.length) +
        run +
        "c".repeat(5000);
      const { file } = fixture(text);
      const expected = [...text.matchAll(new RegExp(pattern, "gu"))].map(
        (m) => m.index,
      );
      for (const maxMatches of [1, 2, 20]) {
        let offset = 0;
        const hits = [];
        for (;;) {
          const page = await searchTextFile(file, {
            pattern,
            regex,
            offset,
            maxMatches,
            contextChars: 0,
          });
          expect(page.error).toBeUndefined();
          hits.push(...page.matches.map((m) => m.offset));
          if (!page.hasMore) break;
          expect(page.nextOffset).toBeGreaterThan(offset);
          expect(hits.length).toBeLessThanOrEqual(expected.length);
          offset = page.nextOffset;
        }
        expect(hits).toEqual(expected);
      }
    },
  );

  it("resumes a deadline checkpoint past the entire match that crossed a window", async () => {
    const { file } = fixture(
      "a".repeat(65535) + "---" + "b".repeat(65535) + "--",
    );
    const options = {
      pattern: "--",
      offset: 0,
      maxMatches: 20,
      contextChars: 0,
    };
    // Stop at the first progress event consumed by the deadline handler.
    // A wall-clock timeout could instead fire before the worker starts.
    const worker = new Worker(
      new URL("../../src/lib/text-file-search-worker.js", import.meta.url),
      {
        workerData: { file, ...options },
        execArgv: [],
      },
    );
    let progress;
    try {
      [{ progress }] = await once(worker, "message");
    } finally {
      await worker.terminate();
    }
    expect(progress.nextOffset).toBe(65537);
    const rest = await searchTextFile(file, {
      ...options,
      offset: progress.nextOffset,
    });
    expect([...progress.matches, ...rest.matches].map((m) => m.offset)).toEqual(
      [65535, 131073],
    );
  });

  it.each([
    {
      pattern: "命中🙂",
      text: ("汉字".repeat(38) + '命中🙂\t"\\\n').repeat(18),
      contextChars: 96,
    },
    { pattern: "(?=.)", text: "🙂B".repeat(18), contextChars: 0, regex: true },
  ])(
    "returns complete ordered hits across byte-limited pages for $pattern",
    async ({ text, ...query }) => {
      const { file } = fixture(text);
      const args = { path: "目录\\页🙂.txt", maxMatches: 80, ...query };
      const baseline = await searchTextFile(file, args);
      expect(baseline.hasMore).toBe(false);
      expect(toolPageBytes(file, args, baseline)).toBeGreaterThan(4096);
      const all = [];
      let offset = 0;
      for (let i = 0; i < baseline.count; i++) {
        const page = await searchTextFile(
          file,
          { ...args, offset, maxPageBytes: 50_000 },
          { maxPageBytes: 4096 },
        );
        expect(page.error).toBeUndefined();
        expect(toolPageBytes(file, args, page)).toBeLessThanOrEqual(4096);
        expect(page.count).toBeGreaterThan(0);
        all.push(...page.matches);
        if (!page.hasMore) {
          expect(page.nextOffset).toBeNull();
          break;
        }
        expect(page.nextOffset).toBeGreaterThan(offset);
        expect(page.nextOffset).toBe(baseline.matches[all.length].offset);
        offset = page.nextOffset;
      }
      expect(all).toEqual(baseline.matches);
      expect(
        await searchTextFile(file, { ...args, maxPageBytes: 4096 }),
      ).toEqual(baseline);
    },
  );

  it("keeps the first hit intact when JSON escaping alone consumes its batch budget", async () => {
    const pattern = "\u0001".repeat(512);
    const prefix = "甲🙂".repeat(120);
    const { file, dir } = fixture(
      Buffer.from("\ufeff" + prefix + pattern + "尾", "utf16le"),
    );
    const args = { path: "long.txt", pattern, contextChars: 60 };
    const page = await searchTextFile(file, args, { maxPageBytes: 4096 });
    expect(toolPageBytes(file, args, page)).toBeLessThanOrEqual(4096);
    expect(page).toMatchObject({
      count: 1,
      nextOffset: prefix.length + pattern.length,
      hasMore: true,
      matches: [
        {
          offset: prefix.length,
          text: pattern,
          contextTruncated: true,
          nextRead: {
            encoding: "utf16le",
            fileVersion: page.fileVersion,
            raw: true,
          },
        },
      ],
    });
    const restored = await executeTool(
      "read_file",
      { path: args.path, ...page.matches[0].nextRead },
      { cwd: dir },
    );
    expect(restored.content).toBe(prefix.slice(-60) + pattern + "尾");
  });

  it("charges repeated path decorations and keeps a usable search cursor on the real tool", async () => {
    const { dir } = fixture("x".repeat(65535) + "🔍文本".repeat(20));
    const args = {
      path: "./".repeat(70) + "long.txt",
      pattern: "🔍文本",
      contextChars: 25,
      maxPageBytes: 50_000,
    };
    const run = (offset) =>
      executeTool(
        "search_files",
        { ...args, offset },
        {
          cwd: dir,
          readFilePageMaxChars: 4096,
        },
      );
    const first = await run(0);
    expect(first.matches[0].offset).toBe(65535);
    expect(first.hasMore).toBe(true);
    expect(first.nextOffset).toBe(65535 + first.count * args.pattern.length);
    const second = await run(first.nextOffset);
    expect(second.matches[0].offset).toBe(first.nextOffset);
    for (const page of [first, second]) {
      expect(Buffer.byteLength(JSON.stringify(page))).toBeLessThanOrEqual(4096);
      for (const hit of page.matches) {
        expect(hit.text).toBe(args.pattern);
        expect(hit.nextRead.path).toBe(args.path);
        expect(hit.nextRead.fileVersion).toBe(first.fileVersion);
      }
    }
  });

  it("reports an irreducible hit instead of splitting it or silently skipping the first result", async () => {
    const { file } = fixture("one needle");
    const args = { path: "./".repeat(2048) + "long.txt", pattern: "needle" };
    const page = await searchTextFile(file, args, { maxPageBytes: 4096 });
    expect(page).toMatchObject({
      code: "ERR_TEXT_SEARCH_PAGE_BUDGET",
      nextOffset: 4,
      hasMore: true,
      matches: [],
    });
    expect(toolPageBytes(file, args, page)).toBeLessThanOrEqual(4096);
    const retry = await searchTextFile(file, {
      ...args,
      offset: page.nextOffset,
    });
    expect(retry.matches[0]).toMatchObject({ offset: 4, text: args.pattern });
  });

  it("aligns a clipped context cursor that would start inside a surrogate pair", async () => {
    const prefix = "x".repeat(65535) + "🔍";
    const body = prefix + "测".repeat(1999) + "needle";
    const { file, dir } = fixture(body);
    const args = { path: "long.txt", pattern: "needle", contextChars: 2000 };
    const page = await searchTextFile(file, args, { maxPageBytes: 4096 });
    const [first] = page.matches;
    expect(first.contextTruncated).toBe(true);
    const restored = await executeTool(
      "read_file",
      { path: args.path, ...first.nextRead },
      { cwd: dir },
    );
    expect(first.contextStartOffset).toBe(prefix.length);
    expect(restored.readSpan.start).toBe(first.contextStartOffset);
    expect(restored.content).toBe(body.slice(prefix.length));
  });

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

  it("does not report a directory content worker deadline as no matches", async () => {
    const { dir } = fixture("needle".repeat(200000));
    const result = await searchDirectoryContents(
      [dir],
      { pattern: "absent" },
      { timeout: 1 },
    );
    expect(result).toMatchObject({
      code: "ERR_SEARCH_INCOMPLETE",
      truncated: true,
      matches: [],
      failures: [{ code: "ETIMEDOUT" }],
    });
    expect(result.message).not.toBe("No matches found");
  });

  it("does not report a timed-out filename search as no matches", async () => {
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
        { directory: dir, pattern: "needle" },
        { cwd: dir },
      );
      expect(result).toMatchObject({
        code: "ERR_SEARCH_INCOMPLETE",
        truncated: true,
        files: [],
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
