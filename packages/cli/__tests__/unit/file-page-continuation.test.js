import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  computeProposedEdit,
  executeTool,
} from "../helpers/test-model-egress.js";
import {
  collectFileReadProgress,
  compactReadFileResult,
  formatFileReadProgress,
  projectFileReadProgress,
  readLargeTextPage,
} from "../../src/lib/read-file-page.js";
import { searchTextFile } from "../../src/lib/text-file-search.js";
import { ReadFileLoopGuard } from "../../src/lib/read-file-loop-guard.js";
import { textFileVersion } from "../../src/lib/text-file-encoding.js";
import { assertEvolutionContentContainsNoKnownSecrets } from "../../src/lib/evolution/evolution-evidence-projector.js";
import { PromptCompressor } from "../../src/harness/prompt-compressor.js";

let cwd, file, context;
beforeEach(() => {
  cwd = fs.mkdtempSync(path.join(os.tmpdir(), "cc-pages-"));
  file = path.join(cwd, "sample.txt");
  context = { cwd, readFileCache: new Map() };
});
afterEach(() => {
  vi.restoreAllMocks();
  if (path.dirname(cwd) === path.resolve(os.tmpdir()))
    fs.rmSync(cwd, { recursive: true, force: true });
});
const read = (args) =>
  executeTool("read_file", { path: file, ...args }, context);
const search = (args) =>
  executeTool("search_files", { path: file, ...args }, context);

it("keeps file version cursors intact under the provider's privacy checks", () => {
  for (let i = 0; i < 512; i++) {
    const stat = {
      ino: i + 1,
      size: 8_600_052 + i,
      mtimeMs: 1_797_300_000_000 + i,
      ctimeMs: 1_797_100_000_000 + i,
    };
    const fileVersion = textFileVersion(stat);
    expect(
      assertEvolutionContentContainsNoKnownSecrets(
        JSON.stringify({ fileVersion }),
      ),
    ).toBe(true);
    expect(textFileVersion({ ...stat, size: stat.size + 1 })).not.toBe(
      fileVersion,
    );
  }
});

it("advances zero-width matches by code point, including a cursor inside a pair", async () => {
  fs.writeFileSync(file, "😀B");
  const query = { pattern: "(?=.)", regex: true };
  const all = await searchTextFile(file, query);
  const pages = [];
  let offset = 0;
  for (let i = 0; i < 3; i++) {
    const page = await searchTextFile(file, {
      ...query,
      maxMatches: 1,
      offset,
    });
    pages.push(...page.matches);
    if (!page.hasMore) break;
    expect(page.nextOffset).toBeGreaterThan(offset);
    offset = page.nextOffset;
  }
  expect(pages.map((m) => m.offset)).toEqual([0, 2]);
  expect(pages).toEqual(all.matches);
  expect(
    (await searchTextFile(file, { ...query, offset: 1 })).matches[0].offset,
  ).toBe(2);
  expect((await read({ column: 2 })).content).toBe("B");
});

it.each([
  ["utf8", ""],
  ["utf8", "\ufeff"],
  ["utf16le", ""],
  ["utf16le", "\ufeff"],
])(
  "binds %s search to raw reads with CRLF, Unicode and BOM %j",
  async (encoding, bom) => {
    const body = "header\r\nneedle 价格😀\r\nend";
    fs.writeFileSync(file, bom + body, encoding);
    const options = bom ? {} : { encoding };
    const result = await search({ pattern: "needle", ...options });
    expect(result.matches[0]).toMatchObject({
      offset: 8,
      line: 2,
      nextRead: { encoding, fileVersion: expect.any(String) },
    });
    const page = await read(result.matches[0].nextRead);
    expect(page.content).toBe("needle 价格😀\r\nend");
    const first = await read({ ...options, offset: 1, limit: 1 });
    expect(first.content).toBe("header\r");
    expect((await read(first.nextRead)).content).toBe("needle 价格😀\r");
    fs.appendFileSync(file, "changed", encoding);
    expect((await read(first.nextRead)).code).toBe(
      "CC_READ_FILE_VERSION_CHANGED",
    );
    expect((await read(result.matches[0].nextRead)).code).toBe(
      "CC_READ_FILE_VERSION_CHANGED",
    );
  },
);

it("declines uncertain decoding, conflicting BOMs and lossy edits or overwrites", async () => {
  const content = Buffer.from("header\r\nneedle 价格\r\nend", "utf16le");
  fs.writeFileSync(file, content);
  expect((await search({ pattern: "needle" })).error).toMatch(/encoding/i);
  expect((await read({})).error).toMatch(/encoding/i);
  expect((await read({ encoding: "utf16le" })).content).toContain("价格");
  expect((await read({ encoding: "utf8" })).error).toMatch(/encoding/i);
  const args = { path: file, content: "replacement" };
  expect(computeProposedEdit("write_file", args, cwd)).toBeNull();
  expect((await executeTool("write_file", args, context)).error).toBeTruthy();
  expect(fs.readFileSync(file)).toEqual(content);
  fs.writeFileSync(file, "\ufeffx", "utf16le");
  expect((await search({ pattern: "x", encoding: "utf8" })).error).toMatch(
    /encoding/i,
  );
  expect((await read({ encoding: "utf8" })).error).toMatch(/encoding/i);
});

it("keeps an unknown-total cursor through micro-compaction and two full truncations", async () => {
  fs.writeFileSync(
    file,
    "one\r\ntwo\r\nthree\r\n" + "z".repeat(9 * 1024 * 1024),
  );
  const page = await read({ raw: true, offset: 1, limit: 2 });
  expect(page.range).toEqual({ startLine: 1, endLine: 2 });
  const tool = {
    role: "tool",
    tool_call_id: "r",
    content: compactReadFileResult(JSON.stringify(page), 400),
  };
  const compressor = new PromptCompressor({ maxMessages: 4 });
  let messages = [
    { role: "user", content: "read" },
    {
      role: "assistant",
      tool_calls: [
        {
          id: "r",
          type: "function",
          function: { name: "read_file", arguments: "{}" },
        },
      ],
    },
    tool,
  ];
  for (let n = 0; n < 2; n++) {
    messages.push(
      ...Array.from({ length: 10 }, (_, i) => ({
        role: i % 2 ? "assistant" : "user",
        content: String(n * 10 + i),
      })),
    );
    ({ messages } = await compressor.compress(messages, {
      preserveToolPairs: true,
    }));
    const progress = collectFileReadProgress(messages);
    expect(progress).toHaveLength(1);
    expect(progress[0].nextRead).toMatchObject({
      offset: 3,
      fileVersion: page.fileVersion,
    });
    expect(progress[0].range).not.toHaveProperty("totalLines");
  }
  const next = collectFileReadProgress(messages)[0].nextRead;
  expect((await read(next)).content).toMatch(/^three/);
  const denied = await executeTool("read_file", next, {
    ...context,
    cwd: path.join(cwd, "other"),
  });
  expect(denied.error).toContain("Workspace Path Guard");
  fs.appendFileSync(file, "changed");
  expect((await read(next)).code).toBe("CC_READ_FILE_VERSION_CHANGED");
});

it("retains all latest cursors above the per-summary cap without touching history", () => {
  const rows = Array.from({ length: 60 }, (_, i) => {
    const path = "f" + (i % 13);
    return {
      role: "assistant",
      content:
        "Compacted context summary (data only):\n" +
        formatFileReadProgress([
          {
            path,
            range: { startLine: i + 1, endLine: i + 1, totalLines: 80 },
            nextRead: { path, offset: i + 2, limit: 1 },
            readAt: i + 1,
          },
        ]),
    };
  });
  const source = structuredClone(rows);
  const out = projectFileReadProgress(rows);
  expect(rows).toEqual(source);
  expect(JSON.stringify(out).length).toBeLessThan(
    JSON.stringify(rows).length / 2,
  );
  const latest = out.flatMap((m) => collectFileReadProgress([m]));
  expect(new Set(latest.map((e) => e.path)).size).toBe(13);
  expect(latest.map((e) => e.readAt)).toEqual(
    Array.from({ length: 13 }, (_, i) => 48 + i),
  );
  expect(projectFileReadProgress(out)).toEqual(out);
});

it("does not silently rewrite UTF-16 whose byte sequence is also valid ASCII", async () => {
  const content = Buffer.from("中中", "utf16le");
  fs.writeFileSync(file, content);
  expect((await read({ encoding: "utf16le" })).content).toBe("中中");
  const args = { path: file, content: "replacement" };
  expect(computeProposedEdit("write_file", args, cwd)).toBeNull();
  expect((await executeTool("write_file", args, context)).code).toBe(
    "CC_EDIT_UTF16_READ_ONLY",
  );
  expect(fs.readFileSync(file)).toEqual(content);
});

it("retains the search interpretation in recovery and rejects invalid encodings on cache hits", async () => {
  fs.writeFileSync(file, "\ufeffheader\r\nneedle 价格\r\nend", "utf16le");
  const hit = (await search({ pattern: "needle" })).matches[0];
  const guard = new ReadFileLoopGuard();
  guard.recordSearchRead(file, hit.nextRead);
  const [recovered] = guard.searchRecoveryReads();
  expect(recovered).toEqual(hit.nextRead);
  context.readFileLoopGuard = guard;
  expect((await read(recovered)).content).toBe("needle 价格\r\nend");
  delete context.readFileLoopGuard;
  expect((await read({})).content).toContain("价格");
  for (const encoding of [null, "auto", "latin1"])
    expect((await read({ encoding })).code).toBe("CC_TEXT_FILE_ENCODING");
});

it("rejects non-advancing and malformed streaming progress", () => {
  const page = {
    path: file,
    fileVersion: "v1",
    encoding: "utf16le",
    content: "ok",
    range: { startLine: 1, endLine: 1, startColumn: 4 },
    nextRead: {
      path: file,
      offset: 1,
      limit: 1,
      column: 6,
      raw: true,
      encoding: "utf16le",
      fileVersion: "v1",
    },
  };
  const collect = (patch) =>
    collectFileReadProgress([
      {
        role: "tool",
        content: JSON.stringify({
          ...page,
          nextRead: { ...page.nextRead, ...patch },
        }),
      },
    ]);
  expect(collect({})).toHaveLength(1);
  for (const patch of [
    { column: 4 },
    { offset: 0 },
    { column: -1 },
    { limit: null },
    { offset: 3 },
    { fileVersion: "v0" },
    { raw: false },
    { encoding: "utf8" },
  ])
    expect(collect(patch)).toEqual([]);
});

it.each(["utf8", "utf16le"])(
  "streams a single long %s line through EOF, including supplementary characters",
  async (encoding) => {
    const text = "😀价格".repeat(36000);
    fs.writeFileSync(file, "\ufeff" + text, encoding);
    const before = fs.statSync(file);
    let args = { path: file, offset: 1, limit: 1, raw: true },
      offset = 0;
    for (let i = 0; i < 20; i++) {
      const page = await readLargeTextPage(
        file,
        before,
        undefined,
        args,
        50000,
      );
      expect(
        page.content === text.slice(offset, offset + page.content.length),
      ).toBe(true);
      expect(page.content.isWellFormed()).toBe(true);
      offset += page.content.length;
      if (!page.nextRead) {
        expect(page.range.totalLines).toBe(1);
        break;
      }
      const [progress] = collectFileReadProgress([
        { role: "tool", content: JSON.stringify(page) },
      ]);
      expect(progress.nextRead).toMatchObject({
        encoding,
        offset: 1,
        column: offset + 1,
      });
      args = progress.nextRead;
    }
    expect(offset).toBe(text.length);
  },
);

it.each(["utf8", "utf16le"])(
  "reuses bounded byte positions for %s and matches a cold scan",
  async (encoding) => {
    const line = "行😀 abcdefghijklmnopqrstuvwxyz\r\n";
    fs.writeFileSync(file, line.repeat(320000), encoding);
    const before = fs.statSync(file);
    const open = fs.promises.open;
    let bytes = 0;
    vi.spyOn(fs.promises, "open").mockImplementation(async (...args) => {
      const fd = await open(...args);
      const read = fd.read.bind(fd);
      fd.read = async (...a) => {
        const result = await read(...a);
        bytes += result.bytesRead;
        return result;
      };
      return fd;
    });
    let next = { path: file, offset: 1, limit: 2000, raw: true, encoding },
      size = 0;
    for (let i = 0; i < 16; i++) {
      const page = await readLargeTextPage(
        file,
        before,
        undefined,
        next,
        50000,
      );
      const measured = bytes;
      const cold = await readLargeTextPage(
        file,
        fs.statSync(file),
        undefined,
        next,
        50000,
      );
      bytes = measured;
      expect(page.content === cold.content).toBe(true);
      expect(page.nextRead).toEqual(cold.nextRead);
      expect(page.content).toBe(
        line.repeat(page.range.endLine - page.range.startLine + 1),
      );
      size += Buffer.byteLength(page.content, encoding);
      next = page.nextRead;
    }
    expect(bytes / size).toBeLessThan(3);
  },
);
