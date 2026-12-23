import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { executeTool } from "../../src/runtime/agent-core.js";

const roots = [];
function workspace() {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "cc-directory-search-"));
  roots.push(cwd);
  return cwd;
}
afterEach(() => {
  for (const root of roots.splice(0))
    fs.rmSync(root, { recursive: true, force: true });
});
function search(cwd, args, options) {
  return executeTool(
    "search_files",
    { content_search: true, ...args },
    { cwd, ...options },
  );
}

describe("directory content search", () => {
  it.each([true, false])(
    "filters denied descendants before pagination (content %s)",
    async (content_search) => {
      const root = workspace();
      fs.mkdirSync(path.join(root, "private"));
      fs.writeFileSync(path.join(root, "private", "entry-a.js"), "entry");
      fs.writeFileSync(path.join(root, "entry-b.js"), "entry");
      fs.writeFileSync(path.join(root, "entry-c.js"), "entry");
      const options = {
        sandbox: { policy: { denyRead: ["private", "entry-b.js"] } },
      };
      const page = await search(
        root,
        { content_search, pattern: "entry", maxMatches: 1 },
        options,
      );
      expect(page.matches ?? page.files).toEqual([
        expect.stringContaining("entry-c.js"),
      ]);
      expect(page.hasMore).toBe(false);
    },
  );

  it("counts a matching file only once across nested roots", async () => {
    const root = workspace(),
      sub = path.join(root, "sub");
    fs.mkdirSync(sub);
    fs.writeFileSync(path.join(sub, "example.js"), "marker");
    const page = await search(
      root,
      { pattern: "marker", maxMatches: 1 },
      { additionalDirectories: [sub] },
    );
    expect(page.matches).toHaveLength(1);
    expect(page.hasMore).toBe(false);
  });

  it("does not invent line starts at a surrogate pair in the overlap", async () => {
    const root = workspace();
    fs.writeFileSync(
      path.join(root, "sample.txt"),
      "x".repeat(65535) + "💡Needle" + "b".repeat(91763),
    );
    const args = { pattern: "^💡Needle", regex: true };
    expect((await search(root, args)).files).toEqual([]);
    expect((await search(root, { pattern: "💡Needle" })).matches).toEqual([
      "sample.txt",
    ]);
  });

  it("does not suggest a stalled cursor for an oversized result", async () => {
    const root = workspace();
    fs.writeFileSync(path.join(root, "example.js"), "marker");
    const page = await search(
      root,
      { pattern: "marker" },
      { readFilePageMaxChars: 200 },
    );
    expect(page.code).toBe("ERR_TEXT_SEARCH_PAGE_BUDGET");
    expect(page.nextOffset).toBeUndefined();
  });

  it("can continue filename results beyond the old 20-hit cap", async () => {
    const root = workspace();
    for (let i = 0; i < 23; i++)
      fs.writeFileSync(path.join(root, "part-" + i + ".txt"), "");
    const run = (offset) =>
      executeTool("search_files", { pattern: "part-", offset }, { cwd: root });
    const first = await run(0);
    expect(first.files).toHaveLength(20);
    expect(first.nextOffset).toBe(20);
    const second = await run(first.nextOffset);
    expect(second.files).toHaveLength(3);
    expect(second.hasMore).toBe(false);
    expect(new Set([...first.files, ...second.files]).size).toBe(23);
  });

  it("resumes a deterministic page of matching files across authorized roots", async () => {
    const root = workspace(),
      extra = workspace();
    for (const dir of [root, extra]) {
      for (const file of ["b.txt", "a.txt"])
        fs.writeFileSync(path.join(dir, file), "one needle\ntwo needles");
    }
    const args = { pattern: "needle", maxMatches: 2 };
    const opts = { additionalDirectories: [extra] };
    const first = await search(root, args, opts);
    expect(first).toMatchObject({ hasMore: true, nextOffset: 2 });
    const second = await search(
      root,
      { ...args, offset: first.nextOffset },
      opts,
    );
    expect(second).toMatchObject({ hasMore: false, nextOffset: null });
    expect([...first.matches, ...second.matches]).toEqual(
      [root, extra].flatMap((dir) =>
        ["a.txt", "b.txt"].map((name) =>
          expect.stringContaining(dir + ": " + name),
        ),
      ),
    );
    const limited = await search(root, { ...args, directory: "." }, opts);
    expect(limited.hasMore).toBe(false);
    expect(JSON.stringify(limited.matches)).not.toContain(extra);
  });

  it("matches Unicode across a chunk boundary, with a BOM and on a long line", async () => {
    const root = workspace();
    fs.writeFileSync(
      path.join(root, "split.txt"),
      "a".repeat(65531) + "分页😀查找",
    );
    fs.writeFileSync(
      path.join(root, "bom.txt"),
      "\ufeff分页😀查找\n",
      "utf16le",
    );
    const result = await search(root, { pattern: "分页😀查找" });
    expect(result.matches).toEqual([
      expect.stringContaining("bom.txt"),
      expect.stringContaining("split.txt"),
    ]);
    expect(JSON.stringify(result).length).toBeLessThan(4096);
  });

  it("searches a complete JS program containing a literal NUL without loading it", async () => {
    const root = workspace();
    const put = (name, source) =>
      fs.writeFileSync(path.join(root, name), source);
    put(
      "a.js",
      'const needle=["a","b"].join("\0"); throw new Error("never run");',
    );
    put("b.cjs", 'module.exports = "SQLite format 3\0"; // needle');
    put("c.mjs", '\ufeffexport const marker = "a\0b\0c";');
    const first = await search(root, { pattern: "needle", maxMatches: 1 });
    expect(first.error).toBeUndefined();
    expect(first).toMatchObject({
      matches: ["a.js"],
      hasMore: true,
      nextOffset: 1,
    });
    const last = await search(root, {
      pattern: "needle",
      maxMatches: 1,
      offset: first.nextOffset,
    });
    expect(last).toMatchObject({
      matches: ["b.cjs"],
      hasMore: false,
      nextOffset: null,
    });
    expect(last.error).toBeUndefined();
    expect(
      await search(root, { pattern: "export const marker" }),
    ).toMatchObject({ matches: ["c.mjs"] });
    const miss = await search(root, { pattern: "no-such-export" });
    expect(miss).toMatchObject({ files: [], hasMore: false });
    expect(miss.error).toBeUndefined();
    const denied = await search(
      root,
      { pattern: "needle" },
      { sandbox: { policy: { denyRead: ["a.js"] } } },
    );
    expect(denied.matches).toEqual(["b.cjs"]);
    expect(JSON.stringify(denied)).not.toContain("never run");
  });

  it("keeps binary, malformed and ambiguous files out of JS recovery", async () => {
    const root = workspace();
    const text = 'const needle="a\0";';
    for (const [name, body] of Object.entries({
      "comment.js": "// needle \0\nconst value=1;",
      "broken.js": text + " const",
      "unmarked.js": Buffer.from("const needle=1;", "utf16le"),
      "binary.js": Buffer.from("needle\0\x01\x02"),
      "invalid.js": Buffer.concat([Buffer.from(text), Buffer.from([255])]),
      "other.txt": text,
      "large.js": text + " ".repeat(65536),
      "mixed.js": text + " // \0",
      "invalid-later.js": text + '"\0";\0',
    }))
      fs.writeFileSync(path.join(root, name), body);
    const page = await search(root, { pattern: "needle" });
    expect(page).toMatchObject({
      matches: [],
      code: "ERR_SEARCH_INCOMPLETE",
      truncated: true,
    });
    expect(JSON.stringify(page)).not.toMatch(
      /comment.js|broken.js|binary.js|other.txt|large.js/,
    );
  });

  it("distinguishes undecodable text from a miss without listing skipped files", async () => {
    const root = workspace();
    const body = "const needle = true;\n";
    fs.writeFileSync(path.join(root, "sample.txt"), body, "utf16le");
    const page = await search(root, { pattern: "needle" });
    expect(page).toMatchObject({
      matches: [],
      code: "ERR_SEARCH_INCOMPLETE",
      truncated: true,
      undecodableFiles: 1,
      hasMore: false,
      nextOffset: null,
    });
    expect(page.hint).toMatch(/utf16le/);
    expect(JSON.stringify(page)).not.toContain("sample.txt");
    const forced = await executeTool(
      "search_files",
      {
        path: "sample.txt",
        pattern: "needle",
        encoding: "utf16le",
      },
      { cwd: root },
    );
    expect(forced.matches).toHaveLength(1);
  });

  it("keeps valid hits and page offsets while counting only authorized undecodable text", async () => {
    const root = workspace();
    const body = "needle";
    const unmarked = Buffer.from(body, "utf16le");
    const write = (name, bytes) =>
      fs.writeFileSync(path.join(root, name), bytes);
    write("a.bin", Buffer.from([0, 1, 2, 3, 255]));
    write("b", Buffer.from([0, 0, 2, 3, 255]));
    write("c-private.txt", unmarked);
    write("d.txt", body);
    write("secrets.yaml", unmarked);
    write("z.txt", Buffer.from("\ufeff" + body, "utf16le"));
    const args = { pattern: body, maxMatches: 1 };
    const options = { sandbox: { policy: { denyRead: ["c-private.txt"] } } };
    const clean = await search(root, args, options);
    expect(clean.error).toBeUndefined();
    expect(clean.undecodableFiles).toBeUndefined();
    write("e.txt", unmarked);
    write("f.txt", Buffer.from([0x61, 0x62, 0xff]));
    const first = await search(root, args, options);
    const last = await search(
      root,
      { ...args, offset: first.nextOffset },
      options,
    );
    expect(first).toMatchObject({
      matches: ["d.txt"],
      hasMore: true,
      nextOffset: 1,
    });
    expect(last).toMatchObject({
      matches: ["z.txt"],
      hasMore: false,
      nextOffset: null,
    });
    for (const page of [first, last]) {
      expect(page).toMatchObject({
        code: "ERR_SEARCH_INCOMPLETE",
        undecodableFiles: 2,
      });
      expect(JSON.stringify(page)).not.toMatch(
        /c-private|secrets\.yaml|e\.txt|f\.txt/,
      );
    }
  });

  it("skips linked trees and keeps credential content out of every page", async () => {
    const root = workspace(),
      elsewhere = workspace();
    fs.writeFileSync(path.join(elsewhere, "outside.js"), "never expose needle");
    fs.symlinkSync(elsewhere, path.join(root, "other"), "junction");
    fs.writeFileSync(path.join(root, "secrets.yaml"), "needle: do not expose");
    fs.writeFileSync(path.join(root, "visible.txt"), "needle");
    const result = await search(root, { pattern: "needle" });
    expect(result.matches).toHaveLength(2);
    expect(JSON.stringify(result)).toMatch(/secrets\.yaml.*redacted/);
    expect(JSON.stringify(result)).not.toMatch(/expose|outside\.js/);
  });

  it.each([
    { offset: -1 },
    { maxMatches: 0 },
    { maxMatches: 101 },
    { offset: "2" },
  ])("rejects invalid page arguments %j", async (args) => {
    const result = await search(workspace(), { pattern: "text", ...args });
    expect(result.code).toBe("ERR_TEXT_SEARCH_OPTIONS");
  });
});
