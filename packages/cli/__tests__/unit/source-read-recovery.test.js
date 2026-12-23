import { describe, expect, it } from "vitest";
import {
  buildReadFilePage,
  collectFileReadProgress,
  compactReadFileResult,
} from "../../src/lib/read-file-page.js";
import {
  safeHostToolResultForModel,
  boundedToolResultText,
} from "../../src/lib/tool-result-preview.js";
import { ReadFileLoopGuard } from "../../src/lib/read-file-loop-guard.js";

const source = [
  'import { check } from "./checks.js";',
  'describe("independent feature", () => {',
  "  const labels = [",
  '    "left",',
  '    "right",',
  "  ];",
  '  it.each(labels)("keeps %s independent", (label) => {',
  "    expect(check({ label, enabled: true })).toEqual({ label, enabled: true });",
  "  });",
  "});",
  'export const unrelated = "tail";',
].join("\n");
const read = (content, args = {}, maxChars = 12000, version = "v1") =>
  buildReadFilePage(
    content,
    { path: "feature.test.js", offset: 1, limit: 4, ...args },
    {
      filePath: "/work/feature.test.js",
      fileVersion: version,
      maxChars,
    },
  );

describe("complete JSON records from a cut read", () => {
  const filePath = "/work/records.json";
  const items = Array.from({ length: 16 }, (_, i) => ({
    name: "item-" + i,
    options: ["a", "b"],
  }));
  const query = (text, args = {}, maxChars = 6000) =>
    buildReadFilePage(
      text,
      { path: "records.json", encoding: "utf8", offset: 1, limit: 22, ...args },
      { filePath, fileVersion: "v1", maxChars },
    );
  it.each(["\n", "\r\n"])(
    "keeps original record bytes and a versioned next page with %j separators",
    (separator) => {
      const text = JSON.stringify({ metadata: 1, items }, null, 2).replaceAll(
        "\n",
        separator,
      );
      const result = query(text, { raw: true });
      expect(result.sourceRecovery).toMatchObject({
        action: "complete-json-records",
        requestedRange: { startLine: 1, endLine: 22 },
      });
      expect(result.range).toMatchObject({ startLine: 4, endLine: 17 });
      expect(result.content).toEqual(
        text.slice(result.readSpan.start, result.readSpan.end),
      );
      expect(result.content).toContain("item-0");
      expect(result.content).not.toContain("item-2");
      expect(result.nextRead).toMatchObject({
        path: "records.json",
        fileVersion: "v1",
        offset: 18,
        limit: 22,
        raw: true,
        encoding: "utf8",
      });
      expect(
        safeHostToolResultForModel("read_file", result).contentOmitted,
      ).toBeUndefined();
      const next = query(text, result.nextRead);
      expect(next.readSpan.start).toBe(result.readSpan.end);
      expect(next.content).toContain("item-2");
      expect(next.content).not.toContain("item-1");
    },
  );
  it("does not count omitted metadata or gaps as confirmed file coverage", () => {
    const guard = new ReadFileLoopGuard();
    const text = JSON.stringify({ metadata: 1, items }, null, 2);
    guard.observeVisibleMessages([]);
    const deliver = (args) => {
      const page = guard.read(
        args,
        { filePath, fileVersion: "v1" },
        (request) => query(text, request),
      );
      const safe = safeHostToolResultForModel("read_file", page);
      expect(safe.contentOmitted).toBeUndefined();
      guard.observeVisibleMessages([{ role: "tool", content: safe }]);
      return safe;
    };
    const first = deliver({
      path: "records.json",
      encoding: "utf8",
      offset: 1,
      limit: 22,
    });
    const next = deliver(first.nextRead);
    const entry = [...guard.progress.values()][0];
    expect(first.readSpan.start).toBeGreaterThan(0);
    expect(entry.confirmedSpans).toEqual([
      [first.readSpan.start, next.readSpan.end],
    ]);
    expect(entry.summary.readThrough).toBe(0);
    expect(entry.summary.reachedEnd).toBe(false);
  });

  it("never leaves the requested span when it starts inside a record", () => {
    const source = JSON.stringify(items, null, 2);
    const result = query(source, { offset: 6, limit: 19 });
    expect(result.sourceRecovery?.action).toBe("complete-json-records");
    expect(result.range).toMatchObject({ startLine: 9, endLine: 22 });
    expect(result.readSpan.start).toBeGreaterThanOrEqual(
      result.sourceRecovery.requestedSpan.start,
    );
    expect(result.readSpan.end).toBeLessThanOrEqual(
      result.sourceRecovery.requestedSpan.end,
    );
    expect(result.content).toEqual(
      source.slice(result.readSpan.start, result.readSpan.end),
    );
  });
  it("does not extract records from a rejected document or widen a single-line request", () => {
    const source = JSON.stringify({ metadata: 1, items }, null, 2);
    for (const text of [
      source.slice(0, -1),
      source + " garbage",
      source.replace('"metadata": 1,', '"metadata": 1, "metadata": 2,'),
      source + " ".repeat(512 * 1024),
    ]) {
      const result = query(text);
      expect(result.sourceRecovery).toBeUndefined();
      expect(
        safeHostToolResultForModel("read_file", result).contentOmitted,
      ).toBe(true);
    }
    for (const args of [
      { column: 2 },
      { hashed: true },
      { limit: 1 },
      { limit: 4 },
    ]) {
      expect(query(source, args).sourceRecovery).toBeUndefined();
    }
    expect(query(source, {}, 2200).sourceRecovery).toBeUndefined();
  });
});

describe("complete source recovery from the current read snapshot", () => {
  it("recovers a cut object from the same cursor on a standalone call", () => {
    const snapshot = [
      "const title = 1;",
      "export const rows = Object.freeze({",
      '  "entries": [',
      ...Array.from(
        { length: 75 },
        (_, i) => `    { "id": ${i}, "value": "${"x".repeat(25)}" },`,
      ),
      "  ],",
      "});",
      "const tail = 1;",
    ].join("\n");
    const args = { offset: 2, limit: 200, encoding: "utf8" };
    const first = safeHostToolResultForModel(
      "read_file",
      read(snapshot, args, 4096),
    );
    expect(first.contentOmitted).toBe(true);
    expect(first.nextRead).toMatchObject({ ...args, fileVersion: "v1" });
    expect(first.hint).toContain("read_file alone");
    const retry = safeHostToolResultForModel(
      "read_file",
      read(snapshot, first.nextRead, 15000),
    );
    expect(retry.contentOmitted).toBeUndefined();
    expect(retry.content).toBe(snapshot.slice(snapshot.indexOf("export")));
  });

  it("pages an oversized callback only at complete statement boundaries", () => {
    const snapshot = [
      'withEntries("catalog", () => {',
      '  start("ready");',
      ...Array.from({ length: 20 }, (_, index) => [
        "  record([",
        `    "row ${index}",`,
        `    "value-${"x".repeat(160)}",`,
        "  ]);",
      ]).flat(),
      "});",
    ].join("\n");
    let cursor = { offset: 1, limit: 2000, encoding: "utf8", raw: true };
    let seen = "";
    for (let i = 0; i < 8 && cursor; i++) {
      const page = safeHostToolResultForModel(
        "read_file",
        read(snapshot, cursor, 4096),
      );
      expect(page.contentOmitted).toBeUndefined();
      expect(page.readSpan.start).toBe(seen.length);
      expect(Buffer.byteLength(JSON.stringify(page))).toBeLessThanOrEqual(4096);
      seen += page.content;
      if (seen.length < snapshot.length) {
        expect(page.truncated).toBe(true);
        expect(page.content).toMatch(/;\n$/);
        expect(page.nextRead).toMatchObject({
          offset: page.range.endLine + 1,
          encoding: "utf8",
          fileVersion: "v1",
          raw: true,
        });
      }
      cursor = page.nextRead;
    }
    expect(seen).toBe(snapshot);

    // A later ambiguous value must block extraction of this callback's head.
    const rejected = snapshot.replace(
      "});",
      '  const record = {"id":1,"id":2};\n});',
    );
    const unsafe = read(rejected, { offset: 1, limit: 2000 }, 4096);
    expect(safeHostToolResultForModel("read_file", unsafe).contentOmitted).toBe(
      true,
    );
  });

  it.each([
    [
      "starts inside an earlier statement",
      ["function pre() {", "  return 1;", "}", "const visible = true;"],
      2,
      ["const payload = {", '  "value": 1,', '  "value": 2,', "};"],
    ],
    [
      "ends inside an oversized statement",
      ['export const tag = "🚀";', "export const seen = true;"],
      1,
      ["const values = [", '  "one",', "  // " + "界".repeat(1200), "];"],
    ],
  ])(
    "delivers only the contiguous projectable prefix when the page %s",
    (_name, head, offset, tail) => {
      const snapshot = [...head, ...tail].join("\n");
      const args = {
        path: "feature.js",
        offset,
        limit: 80,
        encoding: "utf8",
        raw: true,
      };
      const file = { filePath: "/work/feature.js", fileVersion: "v1" };
      const guard = new ReadFileLoopGuard();
      guard.observeVisibleMessages([]);
      const page = guard.read(
        args,
        file,
        () =>
          buildReadFilePage(snapshot, args, {
            ...file,
            maxChars: 4096,
            measureBytes: true,
          }),
        () => {
          throw new Error("Unexpected continuation");
        },
      );
      const visible = safeHostToolResultForModel("read_file", page);
      const messages = [{ role: "tool", content: JSON.stringify(visible) }];
      expect(visible.contentOmitted).toBeUndefined();
      expect(visible.content).toBe(head.slice(offset - 1).join("\n") + "\n");
      expect(visible.range).toEqual({
        startLine: offset,
        endLine: head.length,
        totalLines: head.length + tail.length,
      });
      expect(visible.readSpan.end).toBe(snapshot.indexOf(tail[0]));
      expect(visible.readSpan.start).toBe(snapshot.indexOf(head[offset - 1]));
      expect(visible.nextRead).toMatchObject({
        ...args,
        offset: head.length + 1,
        fileVersion: file.fileVersion,
      });
      expect(visible.readProgress.newContent).toBe(true);
      expect(Buffer.byteLength(messages[0].content)).toBeLessThanOrEqual(4096);
      guard.observeVisibleMessages(messages);
      expect([...guard.progress.values()][0].confirmedSpans).toEqual([
        [visible.readSpan.start, visible.readSpan.end],
      ]);
      expect(collectFileReadProgress(messages)[0].nextRead).toEqual(
        visible.nextRead,
      );
    },
  );

  it("keeps the same cursor for an omitted page without treating it as read", () => {
    const snapshot = [
      "const previous = 0;",
      "function inspect() {",
      "  const safe = 1;",
      '  const value = {"id":1,"id":2};',
      "}",
      "const following = 2;",
    ].join("\n");
    const args = { offset: 2, limit: 4, raw: true, encoding: "utf16le" };
    const raw = read(snapshot, args);
    const visible = safeHostToolResultForModel("read_file", {
      ...raw,
      readProgress: { newContent: true },
    });
    expect(raw.nextRead.offset).toBe(6);
    expect(visible.contentOmitted).toBe(true);
    expect(visible.content).not.toContain("const safe");
    expect(visible.nextRead).toMatchObject({
      ...args,
      path: "feature.test.js",
      fileVersion: "v1",
    });
    expect(visible.readProgress.newContent).toBe(false);
    expect(visible.hint).toContain("same");
    const content = JSON.stringify(visible);
    const compacted = compactReadFileResult(content, 400);
    for (const body of [content, compacted]) {
      expect(
        collectFileReadProgress([{ role: "tool", content: body }]),
      ).toEqual([]);
    }
  });

  it("does not record a projection omission at EOF as successful coverage", () => {
    const page = read('const value = {"id":1,"id":2};');
    const visible = safeHostToolResultForModel("read_file", page);
    expect(visible.contentOmitted).toBe(true);
    expect(visible.hint).toContain("line 1, column 1");
    const content = JSON.stringify(visible);
    for (const body of [content, compactReadFileResult(content, 400)]) {
      expect(
        collectFileReadProgress([{ role: "tool", content: body }]),
      ).toEqual([]);
    }
  });

  it.each([
    ["/* start", "hidden", "*/", "const safe = 1;"],
    ["const value = `start", "hidden", "end`;", "const safe = 1;"],
    ['const data = {"id":1,"id":2,', "  hidden: 3,", "};", "const safe = 1;"],
  ])("does not isolate a fragment inside %s", (...head) => {
    const snapshot = [...head, 'const rejected = {"id":1,"id":2};'].join("\n");
    const page = read(snapshot, { offset: 2, limit: 80 });
    const visible = safeHostToolResultForModel("read_file", page);
    expect(visible.contentOmitted).toBe(true);
    expect(visible.content).not.toContain("hidden");
    expect(visible.readProgress.newContent).toBe(false);
  });

  it.each([
    'const page = expectRestored(id, ["ancestor question", "ancestor answer", ...body]);',
    'const expected = new Map([["left", [...common, ...expectedPair("left body", "left answer")]], [parent, [...common, ...second]]]);',
  ])("preserves complete source with spread expressions: %s", (snapshot) => {
    const page = read(snapshot, { offset: 1, limit: 80 });
    const visible = JSON.parse(
      boundedToolResultText(
        JSON.stringify(safeHostToolResultForModel("read_file", page)),
        12000,
      ),
    );
    expect(visible.contentOmitted).toBeUndefined();
    expect(visible.content).toBe(snapshot);
    const guard = new ReadFileLoopGuard();
    guard.observeVisibleMessages([]);
    guard.read(
      { offset: 1, limit: 80 },
      { filePath: page.path, fileVersion: page.fileVersion },
      () => page,
      () => {
        throw new Error("Unexpected continuation of a complete source file");
      },
    );
    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(visible) },
    ]);
    const entry = [...guard.progress.values()][0];
    expect(entry.confirmedSpans).toEqual([[0, snapshot.length]]);
    expect(entry.undeliveredReads).toBe(0);
  });

  it("delivers the surrounding call without a second read when a page cuts its callback", () => {
    const page = read(source);
    const visible = safeHostToolResultForModel("read_file", page);
    expect(visible.contentOmitted).toBeUndefined();
    expect(visible.content).toBe(
      source.split("\n").slice(0, 10).join("\n") + "\n",
    );
    expect(visible.content).not.toContain("unrelated");
    expect(visible.range).toEqual({
      startLine: 1,
      endLine: 10,
      totalLines: 11,
    });
    expect(visible.sourceRecovery).toMatchObject({
      action: "complete-source-container",
      fileVersion: "v1",
      requestedRange: { startLine: 1, endLine: 4, totalLines: 11 },
    });
    expect(visible.content).toBe(
      source.slice(visible.readSpan.start, visible.readSpan.end),
    );
    expect(visible.nextRead.offset).toBe(11);
    expect(JSON.stringify(visible).length).toBeLessThanOrEqual(12000);
  });

  it("recovers an interior range with its ancestors and resets after a file change", () => {
    const page = read(source, { offset: 3, limit: 2 });
    expect(page.range.startLine).toBe(2);
    expect(page.range.endLine).toBe(10);
    expect(page.sourceRecovery.requestedRange).toMatchObject({
      startLine: 3,
      endLine: 4,
    });
    const nextSource = source.replace("enabled: true", "enabled: false");
    const next = read(nextSource, { offset: 3, limit: 2 }, 12000, "v2");
    expect(next.fileVersion).toBe("v2");
    expect(next.content).toBe(
      nextSource.slice(next.readSpan.start, next.readSpan.end),
    );
    expect(next.content).toContain("enabled: false");
    expect(next.content).not.toBe(page.content);
  });

  it("does not turn recovered source into historical coverage before provider delivery", () => {
    const guard = new ReadFileLoopGuard();
    guard.observeVisibleMessages([]);
    const page = guard.read(
      { offset: 1, limit: 5 },
      { filePath: "/work/feature.test.js", fileVersion: "v1" },
      () => read(source),
      () => {
        throw new Error("Unexpected range substitution");
      },
    );
    const entry = [...guard.progress.values()][0];
    expect(entry.confirmedSpans).toEqual([]);
    guard.observeVisibleMessages([
      {
        role: "tool",
        content: JSON.stringify(safeHostToolResultForModel("read_file", page)),
      },
    ]);
    expect(entry.confirmedSpans).toEqual([
      [page.readSpan.start, page.readSpan.end],
    ]);
    expect(entry.summary.reachedEnd).toBe(false);
    expect(entry.undeliveredReads).toBe(0);
  });

  it.each([
    ['const payload = {"value":1,"value":2};', { offset: 1, limit: 1 }],
    ['const payload = {"value": [1, 2};', { offset: 1, limit: 1 }],
    [
      'function read() {\n  const payload = {"value": 1, "value": 2};\n}',
      { offset: 1, limit: 2 },
    ],
  ])(
    "retains strict omission for ambiguous or malformed structures",
    (text, args) => {
      const page = read(text, args);
      expect(page.sourceRecovery).toBeUndefined();
      expect(safeHostToolResultForModel("read_file", page).contentOmitted).toBe(
        true,
      );
    },
  );

  it("keeps the ordinary page when complete surrounding source exceeds the output bound", () => {
    const large = source.replace(
      "  const labels",
      `  // ${"padding ".repeat(600)}\n  const labels`,
    );
    const page = read(large, { offset: 4, limit: 2 }, 2600);
    expect(page.sourceRecovery).toBeUndefined();
    expect(JSON.stringify(page).length).toBeLessThanOrEqual(2600);
  });

  it("does not reinterpret non-source or hashed reads", () => {
    const hashed = read(source, { hashed: true });
    expect(hashed.sourceRecovery).toBeUndefined();
    const text = buildReadFilePage(
      source,
      { path: "data.txt", offset: 1, limit: 5 },
      {
        filePath: "/work/data.txt",
        fileVersion: "v1",
        maxChars: 12000,
      },
    );
    expect(text.sourceRecovery).toBeUndefined();
    expect(text.range.endLine).toBe(5);
  });

  it.each([46000, 49340])(
    "leaves metadata headroom through the final provider cap (%i comment chars)",
    (padding) => {
      const snapshot = [
        'describe("feature", () => {',
        "  const labels = [",
        '    "left",',
        '    "right",',
        "  ];",
        `  // ${"x".repeat(padding)}`,
        "});",
      ].join("\n");
      const guard = new ReadFileLoopGuard();
      guard.observeVisibleMessages([]);
      const page = guard.read(
        { offset: 1, limit: 4 },
        { filePath: "/work/feature.test.js", fileVersion: "v1" },
        () => read(snapshot, {}, 50000),
        () => {
          throw new Error("Unexpected range substitution");
        },
      );
      const withTelemetry = {
        ...page,
        toolTelemetryRecord: { host: "metadata".repeat(100) },
      };
      const visible = JSON.parse(
        boundedToolResultText(
          JSON.stringify(
            safeHostToolResultForModel("read_file", withTelemetry),
          ),
          50000,
        ),
      );
      guard.observeVisibleMessages([
        { role: "tool", content: JSON.stringify(visible) },
      ]);
      const entry = [...guard.progress.values()][0];
      if (padding === 46000) {
        expect(visible.content).toBe(snapshot);
        expect(visible.sourceRecovery?.action).toBe(
          "complete-source-container",
        );
        expect(visible.contentOmitted).toBeUndefined();
        expect(entry.summary.reachedEnd).toBe(true);
      } else {
        expect(visible.sourceRecovery).toBeUndefined();
        expect(visible.contentOmitted).toBe(true);
        expect(entry.confirmedSpans).toEqual([]);
        expect(entry.undeliveredReads).toBe(1);
      }
      expect(JSON.stringify(visible).length).toBeLessThanOrEqual(50000);
    },
  );
});
