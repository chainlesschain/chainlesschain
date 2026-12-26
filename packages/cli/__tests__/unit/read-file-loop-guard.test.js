import { describe, it, expect } from "vitest";
import { ReadFileLoopGuard } from "../../src/lib/read-file-loop-guard.js";
import { safeHostToolResultForModel } from "../../src/lib/tool-result-preview.js";
import {
  buildReadFilePage,
  buildReadFileOutline,
} from "../../src/lib/read-file-page.js";

const document = Array.from(
  { length: 40 },
  (_, i) => `line ${i + 1}: ${"x".repeat(50)}`,
).join("\n");
function fixture({ maxChars: defaultMaxChars = 2600 } = {}) {
  const guard = new ReadFileLoopGuard();
  const read = (
    args = {},
    content = document,
    version = "v1",
    maxChars = defaultMaxChars,
    toolCallId,
  ) => {
    const request = { path: "/work/report.md", ...args };
    const info = {
      filePath: request.path,
      fileVersion: version,
      maxChars,
      toolCallId,
    };
    const page = (options, budget = maxChars) =>
      buildReadFilePage(content, options, {
        ...info,
        maxChars: Math.min(maxChars, budget),
      });
    return guard.read(request, info, page, (charOffset) => {
      const prefix = content.slice(0, charOffset);
      return page({
        ...request,
        encoding: "utf8",
        offset: (prefix.match(/\n/g) || []).length + 1,
        column: charOffset - prefix.lastIndexOf("\n"),
        limit: 2000,
      });
    });
  };
  const batch = (args, content, version, discovery = false) => {
    guard.startBatch();
    const result = read(args, content, version);
    guard.record("read_file", result);
    if (discovery) guard.record("search_files", { matches: [] });
    guard.finishBatch();
    return result;
  };
  return { guard, read, batch };
}

describe("ReadFileLoopGuard recovery", () => {
  it("marks skipped lines after an undelivered prefix, without moving the cursor", () => {
    const { guard, read } = fixture({ maxChars: 16000 });
    const text = [
      'const invalid = {"q":1,"q":2};',
      "// skipped",
      "const done=true;",
      "done;",
    ].join("\n");
    guard.observeVisibleMessages([]);
    const denied = safeHostToolResultForModel(
      "read_file",
      read({ offset: 1, limit: 1, encoding: "utf8" }, text),
    );
    expect(denied.contentOmitted).toBe(true);
    guard.observeVisibleMessages([{ role: "tool", content: denied }]);
    const next = read({ offset: 3, limit: 1, encoding: "utf8" }, text);
    expect(next.readProgress.unreadRange).toEqual({ startLine: 1, endLine: 2 });
    expect(next.nextRead.offset).toBe(4);
    expect(next.hint).toContain("1-2");
    expect(next.content).toBe("const done=true;");
    expect(
      read({ offset: 3, limit: 1, encoding: "utf8" }, text, "v2").readProgress
        .unreadRange,
    ).toBeUndefined();
  });
  it("tracks a confirmed prefix independently of tail reads and partial lines", () => {
    const { guard, read } = fixture({ maxChars: 16000 });
    const show = (page) =>
      guard.observeVisibleMessages([{ role: "tool", content: page }]);
    const page = (offset, limit) => read({ offset, limit, encoding: "utf8" });
    guard.observeVisibleMessages([]);
    show(page(1, 6));
    show(page(32, 9));
    show(page(7, 6));
    const next = page(21, 4);
    expect(next.readProgress.unreadRange).toEqual({
      startLine: 13,
      endLine: 20,
    });
    expect(next.nextRead.offset).toBe(25);
    show(next);
    expect(page(26, 2).readProgress.unreadRange).toBeUndefined();
    const other = fixture();
    other.guard.observeVisibleMessages([]);
    const clip = other.read(
      { offset: 1, limit: 4, encoding: "utf8" },
      document,
      "v1",
      2060,
    );
    expect(clip.nextRead.column).toBeGreaterThan(1);
    other.guard.observeVisibleMessages([{ role: "tool", content: clip }]);
    expect(
      other.read({ offset: 5, limit: 1, encoding: "utf8" }).readProgress
        .unreadRange,
    ).toBeUndefined();
  });

  it("identifies a paused section only inside a visible, intact read of the same version", () => {
    const { guard, read } = fixture({ maxChars: 16000 });
    const args = { offset: 64, limit: 18, encoding: "utf8" };
    const text = Array.from({ length: 98 }, (_, i) => "line " + (i + 1)).join(
      "\n",
    );
    guard.observeVisibleMessages([]);
    const page = read(args, text);
    const visible = (value) =>
      guard.observeVisibleMessages([{ role: "tool", content: value }]);
    const match = (changes = {}) =>
      guard.visibleReadRange(page.path, { offset: 64, limit: 16, ...changes });
    expect(match()).toBeNull();
    visible(page);
    for (const [offset, limit] of [
      [64, 16],
      [64, 18],
      [68, 12],
    ]) {
      expect(match({ offset, limit })).toEqual({ startLine: 64, endLine: 81 });
    }
    for (const changed of [
      { offset: 61, limit: 22 },
      { limit: 19 },
      { column: 2 },
      { fileVersion: "old" },
      { encoding: "utf16le" },
      { hashed: true },
      { raw: true },
      { offset: undefined },
    ])
      expect(match(changed)).toBeNull();
    for (const changed of [
      { content: "altered" },
      { contentOmitted: true },
      { contentTruncated: true },
      { truncated: true },
      { readSpan: undefined },
      { hashed: true },
      { fileVersion: "old" },
      { nextRead: { ...page.nextRead, column: 9 } },
    ]) {
      visible({ ...page, ...changed });
      expect(match()).toBeNull();
    }
    guard.observeVisibleMessages([]);
    expect(match()).toBeNull();
    visible(page);
    guard.invalidateFile(page.path);
    expect(match()).toBeNull();
  });

  const sections = Array.from(
    { length: 600 },
    (_, i) => `line ${i + 1} ${"x".repeat(90)}`,
  ).join("\n");

  it.each([true, false])(
    "keeps a covered explicit section when its batch budget shrinks (evicted: %s)",
    (evicted) => {
      const { guard, read } = fixture({ maxChars: 16000 });
      const show = (page) => {
        guard.observeVisibleMessages([{ role: "tool", content: page }]);
        if (evicted) guard.observeVisibleMessages([]);
      };
      guard.observeVisibleMessages([]);
      const history = read({ offset: 300, limit: 80 }, sections);
      show(history);
      const args = { offset: 310, limit: 60 };
      const focused = read(args, sections, "v1", 5200);
      expect(focused).toMatchObject({
        range: { startLine: 310, endLine: 340 },
        truncated: true,
        nextRead: { offset: 341, limit: 60 },
        readRecovery: {
          action: evicted ? "context-restore" : "targeted-review",
        },
        readProgress: { newContent: false },
      });
      expect(focused.content).toBe(
        sections.split("\n").slice(309, 340).join("\n") + "\n",
      );
      show(focused);
      const repeated = read(args, sections, "v1", 5200);
      expect(repeated).toMatchObject({
        contentOmitted: true,
        range: focused.range,
        readRecovery: { action: "use-findings" },
        readProgress: { newContent: false },
      });
      expect(repeated.recoveryRead).toBeUndefined();
      expect(read(args, sections, "v2", 5200).readProgress.newContent).toBe(
        true,
      );
    },
  );

  it.each([344, 350])(
    "ends a resumed section exactly at line %i, even at the page boundary",
    (endLine) => {
      const { read } = fixture({ maxChars: 5200 });
      const previous = read({ offset: 300, limit: 20 }, sections);
      const next = read({ offset: 310, limit: endLine - 309 }, sections);
      expect(next).toMatchObject({
        range: { startLine: 320, endLine },
        readSpan: { start: previous.readSpan.end },
        readRecovery: { action: "continued" },
        readProgress: { newContent: true },
        nextRead: { offset: endLine + 1 },
      });
      expect(next.content).toBe(
        sections.split("\n").slice(319, endLine).join("\n"),
      );
      expect(read(next.nextRead, sections).readSpan.start).toBe(
        next.readSpan.end,
      );
    },
  );

  it("finds the remaining requested lines beyond a fully covered first page", () => {
    const { read } = fixture({ maxChars: 5200 });
    const args = { offset: 310, limit: 72 };
    const one = read(args, sections);
    const two = read(args, sections);
    const three = read(args, sections);
    expect(two.readSpan.start).toBe(one.readSpan.end);
    expect(three.readSpan.start).toBe(two.readSpan.end);
    expect(three.range.endLine).toBe(381);
    expect(three.nextRead.offset).toBe(382);
    expect(one.content + two.content + three.content).toBe(
      sections.split("\n").slice(309, 381).join("\n"),
    );
    expect(read(args, sections).readProgress.newContent).toBe(false);
  });

  it("preserves the column while continuing a truncated overlap on one line", () => {
    const { read } = fixture();
    const source = ["prefix", "a".repeat(3400), "next section"].join("\n");
    const offset = { offset: 2, limit: 1 };
    const previous = read(offset, source, "v1", 4800);
    const next = read({ ...offset, column: 2400 }, source, "v1", 2900);
    expect(next.readSpan.start).toBe(previous.readSpan.end);
    expect(next.content).toBe(
      source.slice(previous.readSpan.end).split("\n")[0],
    );
    expect(next.range.endLine).toBe(2);
    expect(next.nextRead.offset).toBe(3);
  });

  it("never splits a withheld truncated section to skip an earlier visible line", () => {
    const { guard, read } = fixture();
    const source = [
      "const visible = 1;",
      'const payload = {"key": 1, "key": 2};',
      "x".repeat(1000),
    ].join("\n");
    guard.observeVisibleMessages([]);
    const first = read({ offset: 1, limit: 1 }, source);
    guard.observeVisibleMessages([{ role: "tool", content: first }]);
    const page = read({ offset: 1, limit: 3 }, source);
    expect(page.range.startLine).toBe(1);
    expect(page.readProgress.newContent).toBe(false);
    const withheld = safeHostToolResultForModel("read_file", page);
    expect(withheld.contentOmitted).toBe(true);
    guard.observeVisibleMessages([{ role: "tool", content: withheld }]);
    expect([...guard.progress.values()][0].confirmedSpans).toEqual([
      [first.readSpan.start, first.readSpan.end],
    ]);
  });

  it.each([0, 30])(
    "continues a truncated overlap at its own gap with %i earlier lines read",
    (prefix) => {
      const { read } = fixture({ maxChars: 5800 });
      const lines = Array.from(
        { length: 600 },
        (_, i) => "section " + (i + 1) + " " + "x".repeat(90),
      );
      const source = lines.join("\n");
      if (prefix) read({ offset: 1, limit: prefix }, source);
      const section = read({ offset: 300, limit: 20 }, source);
      expect(section.range.endLine).toBe(319);
      const request = { offset: 319, limit: 150 };
      const overlap = read(request, source);
      expect(overlap.readRecovery).toMatchObject({
        action: "continued",
        requestedRange: { startLine: 319 },
        resumedRange: { startLine: 320 },
      });
      expect(overlap.readSpan.start).toBe(section.readSpan.end);
      expect(overlap.content.startsWith(lines[319])).toBe(true);
      expect(overlap.readProgress.newContent).toBe(true);
      const next = read(overlap.nextRead, source);
      expect(next.readSpan.start).toBe(overlap.readSpan.end);
      const gap = read({ offset: 40, limit: 8 }, source);
      expect(gap.content.startsWith(lines[39])).toBe(true);
      const changed = read(request, source, "v2");
      expect(changed.range.startLine).toBe(319);
      expect(changed.readRecovery).toBeUndefined();
    },
  );

  it("admits a distinct visible cursor for the same search hit without resetting repeated progress", () => {
    const guard = new ReadFileLoopGuard();
    guard.observeVisibleMessages([]);
    const path = "/work/report.md";
    const version = { fileVersion: "v1", encoding: "utf8" };
    const first = {
      path: "report.md",
      ...version,
      raw: true,
      offset: 90,
      column: 1,
      limit: 5,
    };
    const other = { ...first, offset: 89, column: 66, limit: 80 };
    function search(id, cursor) {
      const result = {
        path,
        ...version,
        matches: [
          { line: 92, column: 9, offset: 5650, text: "line", nextRead: cursor },
        ],
      };
      guard.startBatch();
      guard.record("search_files", result, false, { pattern: "line" }, id);
      guard.finishBatch();
      return {
        role: "tool",
        tool_call_id: id,
        content: structuredClone(result),
      };
    }
    guard.observeVisibleMessages([search("first", first)]);
    expect(guard.canFollowSearch(path, first)).toBe(true);
    const wrongId = search("new-context", other);
    guard.observeVisibleMessages([{ ...wrongId, tool_call_id: "other-call" }]);
    expect(guard.canFollowSearch(path, other)).toBe(false);
    const altered = search("changed", other);
    altered.content.matches[0].nextRead.limit++;
    guard.observeVisibleMessages([altered]);
    expect(guard.canFollowSearch(path, other)).toBe(false);
    expect(guard.canFollowSearch(path, { ...other, limit: 81 })).toBe(false);
    const visible = search("visible", other);
    expect(guard.canFollowSearch(path, other)).toBe(false);
    guard.observeVisibleMessages([visible]);
    expect(guard.repeatCount).toBe(3);
    expect(guard.canFollowSearch(path, other)).toBe(true);
    expect(guard.canFollowSearch("/work/other.md", other)).toBe(false);
    for (const change of [
      { offset: 90 },
      { column: 1 },
      { limit: 81 },
      { raw: false },
      { encoding: "utf16le" },
      { fileVersion: "v2" },
    ])
      expect(guard.canFollowSearch(path, { ...other, ...change })).toBe(false);
    guard.completeSearchRead(path, other, { content: "source" });
    guard.observeVisibleMessages([search("repeat", other)]);
    expect(guard.canFollowSearch(path, other)).toBe(false);
    expect(guard.canFollowSearch(path, first)).toBe(true);
    expect(guard.repeatCount).toBe(4);
  });

  it("keeps complete recent search cursors and an omission count within the hint budget", () => {
    const guard = new ReadFileLoopGuard();
    const hint = () => JSON.parse(guard.searchRecoveryHint.split("\n")[1]);
    for (let i = 1; i <= 8; i++) {
      guard.recordSearchRead("/work/" + "source/".repeat(18) + i + ".js", {
        offset: i,
        column: 66,
        limit: 80,
        raw: true,
        encoding: "utf8",
        fileVersion: "v1",
      });
      if (i === 1) expect(hint()).toEqual(guard.searchRecoveryReads());
    }
    const { cursors, omitted } = hint();
    expect(cursors?.length).toBeGreaterThan(0);
    expect(omitted).toBeGreaterThan(0);
    expect(cursors.length + omitted).toBe(8);
    expect(cursors).toEqual(
      guard.searchRecoveryReads().slice(0, cursors.length),
    );
    expect(guard.searchRecoveryHint.split("\n")[1].length).toBeLessThanOrEqual(
      1600,
    );
    for (const cursor of cursors)
      expect(guard.canFollowSearch(cursor.path, cursor)).toBe(true);
  });

  it("skips oversized and unprojectable search paths without inventing replacements", () => {
    const guard = new ReadFileLoopGuard();
    const cursor = { offset: 5, column: 1, limit: 80, raw: true };
    const path = "/work/view.js";
    guard.recordSearchRead(path, cursor);
    for (let i = 0; i < 8; i++)
      guard.recordSearchRead("/work/" + "dir/".repeat(400) + i, cursor);
    guard.recordSearchRead('/work/{"unfinished":[', cursor);
    expect(JSON.parse(guard.searchRecoveryHint.split("\n")[1])).toEqual({
      cursors: [{ path, ...cursor }],
      omitted: 9,
    });
  });

  it("admits only the visible next page of a confirmed read once, including retained progress", () => {
    const { guard, read } = fixture();
    guard.observeVisibleMessages([]);
    const page = read({ offset: 1, limit: 300, encoding: "utf8" });
    const { path, nextRead } = page;
    expect(guard.hasVisiblePageContinuation).toBe(false);
    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(page) },
    ]);
    expect(guard.hasVisiblePageContinuation).toBe(true);
    expect(guard.canFollowVisiblePage(path, nextRead)).toBe(true);
    expect(guard.canContinue(path, nextRead)).toBe(true);
    const implicit = { ...nextRead, encoding: undefined };
    expect(guard.canFollowVisiblePage(path, implicit)).toBe(true);
    expect(
      guard.canFollowVisiblePage(path, { ...nextRead, encoding: null }),
    ).toBe(false);
    expect(guard.canFollowVisiblePage("/work/other.md", nextRead)).toBe(false);
    for (const change of [
      { offset: nextRead.offset + 1 },
      { column: 2 },
      { limit: 301 },
      { raw: true },
      { hashed: true },
      { encoding: "utf16le" },
      { fileVersion: undefined },
      { fileVersion: "v2" },
    ])
      expect(guard.canFollowVisiblePage(path, { ...nextRead, ...change })).toBe(
        false,
      );
    const hint = guard.progressHint;
    const context = (text) => ({
      role: "tool",
      content: JSON.stringify({ retainedReadContext: [text] }),
    });
    guard.observeVisibleMessages([]);
    expect(guard.hasVisiblePageContinuation).toBe(false);
    guard.observeVisibleMessages([
      context(hint.replace('"limit":300', '"limit":301')),
    ]);
    expect(guard.hasVisiblePageContinuation).toBe(false);
    guard.observeVisibleMessages([context(hint)]);
    expect(guard.canFollowVisiblePage(path, implicit)).toBe(true);
    expect(guard.canFollowVisiblePage(path, nextRead)).toBe(true);
    const second = read(nextRead);
    expect(guard.canFollowVisiblePage(path, nextRead)).toBe(false);
    guard.observeVisibleMessages([
      { role: "tool", content: second },
      context(hint),
    ]);
    expect(guard.canFollowVisiblePage(path, nextRead)).toBe(false);
    expect(guard.canFollowVisiblePage(path, second.nextRead)).toBe(true);
    read({}, document, "v2");
    expect(guard.hasVisiblePageContinuation).toBe(false);
  });

  it("requires delivered source even if a cursor is visible and retains the last confirmed range after a dropped overlap", () => {
    const { guard, read } = fixture();
    const args = { encoding: "utf16le", raw: true, offset: 1, limit: 4 };
    const tool = (content) => ({ role: "tool", content });
    guard.observeVisibleMessages([]);
    const hidden = read(args);
    guard.observeVisibleMessages([
      tool({
        ...hidden,
        content: hidden.content.slice(0, 20),
        contentTruncated: true,
      }),
    ]);
    expect(guard.hasVisiblePageContinuation).toBe(false);
    const page = read(args);
    guard.observeVisibleMessages([tool(page)]);
    expect(guard.canFollowVisiblePage(page.path, page.nextRead)).toBe(true);
    expect(
      guard.canFollowVisiblePage(page.path, {
        ...page.nextRead,
        encoding: undefined,
      }),
    ).toBe(false);
    const overlap = read({ ...args, offset: 4 });
    const pending = guard.progressHint;
    expect(guard.canFollowVisiblePage(page.path, page.nextRead)).toBe(false);
    guard.observeVisibleMessages([tool({ retainedReadContext: [pending] })]);
    expect(guard.canFollowVisiblePage(page.path, page.nextRead)).toBe(true);
    expect(guard.canFollowVisiblePage(page.path, overlap.nextRead)).toBe(false);
    guard.observeVisibleMessages([
      tool({
        ...page,
        readSpan: { ...page.readSpan, start: 1, end: page.readSpan.end + 1 },
      }),
    ]);
    expect(guard.hasVisiblePageContinuation).toBe(false);
  });

  it("keeps a search allowance at the omitted page without counting raw bytes as progress", () => {
    const { guard, read } = fixture();
    const path = "/work/report.md";
    const cursor = {
      path,
      offset: 2,
      column: 1,
      limit: 2,
      raw: true,
      encoding: "utf8",
      fileVersion: "v1",
    };
    guard.observeVisibleMessages([]);
    guard.recordSearchRead(path, cursor);
    guard.startBatch();
    const page = read(cursor, 'first\n{"value": [\n"hidden",\n"last"]}\nnext');
    expect(page.nextRead.offset).toBe(4);
    guard.completeSearchRead(path, cursor, page);
    expect(guard.canFollowSearch(path, cursor)).toBe(true);
    expect(guard.canFollowSearch(path, page.nextRead)).toBe(false);
    expect(guard.canFollowSearch(path, { ...cursor, column: 2 })).toBe(false);
    expect(page.readProgress.newContent).toBe(false);
    guard.record("read_file", page);
    guard.finishBatch();
    expect(guard.repeatCount).toBe(1);
    const shown = safeHostToolResultForModel("read_file", page);
    expect(shown.nextRead).toEqual(cursor);
    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(shown) },
    ]);
    const entry = [...guard.progress.values()][0];
    expect(entry.excerpts).toEqual([
      {
        range: page.range,
        contentOmitted: true,
        contentOmittedChars: page.content.length,
      },
    ]);
    expect(guard.findingsHint).not.toContain("hidden");
    expect(entry.confirmedSpans).toEqual([]);
    expect(entry.undeliveredReads).toBe(1);
  });

  it("does not advance on an omitted streaming page or a withheld recovery", () => {
    const guard = new ReadFileLoopGuard();
    const cursor = {
      path: "/work/log.json",
      offset: 4,
      column: 8,
      limit: 1,
      raw: true,
      encoding: "utf16le",
      fileVersion: "v1",
    };
    const raw = {
      path: cursor.path,
      fileVersion: cursor.fileVersion,
      encoding: cursor.encoding,
      range: { startLine: 4, endLine: 4, startColumn: 8 },
      content: '{"unfinished": [',
      nextRead: { ...cursor, column: 24 },
    };
    guard.recordSearchRead(cursor.path, cursor);
    guard.completeSearchRead(cursor.path, cursor, raw);
    expect(guard.searchRecoveryReads()).toEqual([cursor]);
    expect(safeHostToolResultForModel("read_file", raw).nextRead).toEqual(
      cursor,
    );
    guard.startBatch();
    guard.record("read_file", {
      ...raw,
      readRecovery: { action: "delivery-retry" },
      readProgress: { newContent: true },
    });
    guard.finishBatch();
    expect(guard.repeatCount).toBe(1);
  });

  it("admits the returned search cursor once while the authorized reader still verifies the file", () => {
    const { guard, read } = fixture();
    const args = { offset: 15, column: 1, limit: 5 };
    const file = "/work/report.md";
    const record = () => {
      guard.startBatch();
      guard.record(
        "search_files",
        {
          path: file,
          matches: [
            { offset: 935, line: 15, column: 1, text: "line", nextRead: args },
          ],
        },
        false,
        { pattern: "line" },
      );
      guard.finishBatch();
    };
    record();
    expect(guard.canFollowSearch(file, args)).toBe(true);
    const offered = guard.searchRecoveryReads(file);
    expect(offered).toEqual([{ path: file, ...args }]);
    offered[0].offset = 32;
    expect(guard.searchRecoveryReads(file)).toEqual([{ path: file, ...args }]);
    expect(guard.searchRecoveryReads("/work/other")).toEqual([]);
    expect(guard.canFollowSearch(file, { ...args, limit: 1000 })).toBe(false);
    expect(guard.canFollowSearch("/work/other", args)).toBe(false);
    const page = read(args);
    guard.completeSearchRead(file, args, page);
    expect(guard.canFollowSearch(file, page.nextRead)).toBe(true);
    record();
    expect(guard.canFollowSearch(file, args)).toBe(false);
    expect(guard.searchRecoveryReads(file)).toEqual([
      { path: file, column: 1, ...page.nextRead },
    ]);
  });
  it("keeps delivery restores separate from duplicate and new evidence", () => {
    const guard = new ReadFileLoopGuard();
    const path = "/work/view.js";
    const hit = { offset: 10, line: 2, column: 1, text: "value" };
    function search(fileVersion, match = hit) {
      guard.startBatch();
      guard.record(
        "search_files",
        { path, fileVersion, matches: [match] },
        false,
        { path, pattern: "value" },
      );
      guard.finishBatch();
    }
    search("v1");
    search("v1");
    expect(guard.repeatCount).toBe(1);
    // One repeated search plus two restores yields a reminder, not a pause.
    for (let i = 0; i < 2; i++) {
      guard.startBatch();
      guard.record(
        "read_file",
        {
          path,
          fileVersion: "v1",
          content: "value",
          readRecovery: { action: "context-restore" },
          readProgress: { newContent: false },
        },
        false,
        { path, offset: i + 1, limit: 1 },
      );
      guard.finishBatch();
      expect(guard.repeatCount).toBe(0);
      expect(guard.takeRecoveryTurn()).toBe(false);
      expect(guard.stalled).toBe(false);
    }
    expect(guard.recoveryHint).toContain("reviewable");
    search("v2");
    expect(guard.repeatCount).toBe(0);
    expect(guard.recoveryHint).toBeNull();
    search("v2");
    expect(guard.repeatCount).toBe(1);
    search("v2", { ...hit, offset: 72, line: 10 });
    expect(guard.repeatCount).toBe(0);
  });

  it("does not suggest edits on read-only restores or when a new page advances delivery", () => {
    const guard = new ReadFileLoopGuard();
    const page = {
      path: "/work/report.md",
      content: "first",
      readRecovery: { action: "context-restore" },
      readProgress: { newContent: false },
    };
    for (let i = 0; i < 3; i++) {
      guard.startBatch();
      guard.record("read_file", page, false);
      guard.finishBatch();
    }
    expect(guard.recoveryHint).toBeNull();
    const args = { path: page.path, offset: 1, limit: 1 };
    for (let i = 0; i < 3; i++) {
      guard.startBatch();
      guard.record("read_file", page, false, args);
      if (i === 2) {
        guard.record(
          "read_file",
          {
            path: page.path,
            content: "second",
            readProgress: { newContent: true },
          },
          false,
          { ...args, offset: 2 },
        );
      }
      guard.finishBatch();
    }
    expect(guard.recoveryHint).toBeNull();
    expect(guard.takeRecoveryTurn()).toBe(false);
  });

  it("recognizes the same search hits across result caps and context widths", () => {
    const guard = new ReadFileLoopGuard();
    const first = { offset: 9401, line: 275, column: 1, text: "drawPreview" };
    const second = { offset: 9555, line: 280, column: 4, text: "drawPreview" };
    const additional = {
      offset: 9800,
      line: 290,
      column: 6,
      text: "drawPreview",
    };
    const search = (matches, contextChars, nextOffset) =>
      guard.record(
        "search_files",
        {
          path: "/work/view.js",
          nextOffset,
          matches: matches.map((match) => ({
            ...match,
            context: ".".repeat(contextChars),
            nextRead: { offset: match.line, limit: contextChars },
          })),
        },
        false,
        { pattern: "drawPreview", contextChars, maxMatches: matches.length },
      );

    guard.startBatch();
    search([first, second], 1000, null);
    guard.finishBatch();
    guard.startBatch();
    search([first], 220, 9426);
    guard.finishBatch();
    guard.startBatch();
    search([second], 500, null);
    search([additional], 500, null);
    guard.finishBatch();
    expect(guard.takeRecoveryTurn()).toBe(false);
    guard.startBatch();
    search([first, additional], 50, 9900);
    guard.finishBatch();
    expect(guard.takeRecoveryTurn()).toBe(true);

    guard.startBatch();
    search([{ ...additional, offset: 9990, line: 298 }], 500, null);
    guard.finishBatch();
    expect(guard.repeatCount).toBe(0);
  });

  it("does not count a compacted search page as delivered before its first visible retry", () => {
    const guard = new ReadFileLoopGuard();
    const path = "/work/session-usage.test.js";
    const hit = (offset, line) => ({
      offset,
      line,
      column: 19,
      text: "aggregateUsage([",
    });
    const first = hit(2239, 85);
    const second = hit(3552, 137);
    const search = (id, matches, nextOffset) => {
      const result = { path, matches, nextOffset };
      guard.startBatch();
      guard.record(
        "search_files",
        result,
        false,
        {
          pattern: first.text,
          maxMatches: matches.length,
        },
        id,
      );
      guard.finishBatch();
      return {
        role: "tool",
        tool_call_id: id,
        content: JSON.stringify(result),
      };
    };

    guard.observeVisibleMessages([]);
    const omitted = search("batch-21", [first, second], 3568);
    // A summary or the same JSON under another call is not this tool result.
    guard.observeVisibleMessages([
      { ...omitted, role: "assistant" },
      { ...omitted, tool_call_id: "unrelated" },
    ]);
    const retry = search("batch-22", [first], 2255);
    expect(guard.repeatCount).toBe(0);
    guard.observeVisibleMessages([
      {
        ...retry,
        content: retry.content + "\n\n[Budget Warning] 4 iterations remaining.",
      },
    ]);
    for (let i = 1; i <= 6; i++) {
      const repeated = search(`repeat-${i}`, [first], 2255);
      expect(guard.stalled).toBe(i === 6);
      guard.observeVisibleMessages([repeated]);
    }
  });

  it("confirms only search hits included in the provider's selected page", () => {
    const guard = new ReadFileLoopGuard();
    const path = "/work/view.js";
    const first = { offset: 10, line: 2, column: 1, text: "test" };
    const second = { offset: 20, line: 3, column: 1, text: "test" };
    const record = (id, matches) => {
      guard.startBatch();
      guard.record(
        "search_files",
        { path, matches },
        false,
        { pattern: "test" },
        id,
      );
      guard.finishBatch();
    };
    guard.observeVisibleMessages([]);
    record("original", [first, second]);
    guard.observeVisibleMessages([
      {
        role: "tool",
        tool_call_id: "original",
        content: JSON.stringify({ path, matches: [first] }),
      },
    ]);
    record("seen", [first]);
    expect(guard.repeatCount).toBe(1);
    guard.observeVisibleMessages([]);
    record("unseen", [second]);
    expect(guard.repeatCount).toBe(0);
  });

  it("recognizes repeated bad search options across terms while preserving new evidence and corrected searches", () => {
    const guard = new ReadFileLoopGuard();
    const search = (pattern, contextChars, matches) => {
      guard.startBatch();
      guard.record(
        "search_files",
        {
          path: "/work/test.js",
          ...(matches
            ? { matches }
            : {
                error: "Invalid text search options",
                code: "ERR_TEXT_SEARCH_OPTIONS",
                invalidOption: "contextChars",
              }),
        },
        false,
        { pattern, contextChars },
      );
      guard.finishBatch();
    };
    search("a", 1200);
    search("b", 1200);
    search("c", 1200);
    expect(guard.takeRecoveryTurn()).toBe(true);
    for (const term of ["a", "b", "c", "d", "e", "f"]) search(term, 1000, []);
    expect(guard.takeRecoveryTurn()).toBe(false);
    expect(guard.stalled).toBe(false);
    search("f", 1000, []);
    search("f", 1000, []);
    expect(guard.takeRecoveryTurn()).toBe(true);
    search("f", 1000, [{ line: 1, text: "f", context: "new source" }]);
    expect(guard.takeRecoveryTurn()).toBe(false);
  });

  it("does not prescribe an impossible reread after the allowance is exhausted and source is evicted", () => {
    const { guard, read } = fixture();
    const visible = (page) => ({ role: "tool", content: JSON.stringify(page) });
    guard.observeVisibleMessages([]);
    const original = read({ offset: 1, limit: 80 });
    guard.observeVisibleMessages([visible(original)]);
    for (const offset of [1, 2, 3]) {
      const review = read({ offset, limit: 1 });
      expect(review.contentOmitted).not.toBe(true);
      guard.observeVisibleMessages([visible(original), visible(review)]);
    }
    guard.observeVisibleMessages([
      { role: "user", content: "Continue after compaction." },
    ]);
    const blocked = read({ offset: 4, limit: 1 });
    expect(blocked.contentOmitted).toBe(true);
    expect(blocked.recoveryRead).toBeUndefined();
    expect(blocked.hint).toContain("search_files");
    expect([...guard.progress.values()][0].rereads.size).toBe(3);
  });

  it("offers only a bounded recovery request that can actually return source", () => {
    const { guard, read } = fixture({ maxChars: 10000 });
    const visible = (page) => ({ role: "tool", content: JSON.stringify(page) });
    guard.observeVisibleMessages([]);
    const original = read({ offset: 1, limit: 1 });
    guard.observeVisibleMessages([visible(original)]);
    const review = read({ offset: 1, limit: 1 });
    guard.observeVisibleMessages([visible(original), visible(review)]);
    const blocked = read({ offset: 1, limit: 1 });
    expect(blocked.contentOmitted).toBe(true);
    expect(blocked.recoveryRead).toMatchObject({ offset: 1, limit: 80 });
    const recovered = read(blocked.recoveryRead);
    expect(recovered.content).toBe(document);
    guard.observeVisibleMessages([visible(original), visible(recovered)]);
    const fullReview = read({ offset: 1, limit: 80 });
    guard.observeVisibleMessages([visible(recovered), visible(fullReview)]);
    const again = read({ offset: 1, limit: 80 });
    expect(again.contentOmitted).toBe(true);
    expect(again.recoveryRead).toBeUndefined();
  });

  it("offers a different readable section after a restored file leaves the request", () => {
    const { guard, read } = fixture({ maxChars: 10000 });
    const path = "/work/rows.js";
    const args = { path, offset: 1, limit: 80, encoding: "utf8" };
    const rows = Array.from(
      { length: 32 },
      (_, i) => `const row${i} = { 'kind': true, };`,
    );
    const source = rows.join("\n");
    const showThenEvict = (page) => {
      const visible = safeHostToolResultForModel("read_file", page);
      expect(visible.contentOmitted).not.toBe(true);
      guard.observeVisibleMessages([{ role: "tool", content: visible }]);
      // The original paired source passed ingress. The retained copy must
      // also be safe in a prose envelope and is deliberately omitted.
      expect(guard.findingsHint).toContain("Excerpt omitted");
      guard.observeVisibleMessages([
        {
          role: "tool",
          content: { retainedReadContext: [guard.findingsHint] },
        },
      ]);
      expect(guard.isPageVisible(page)).toBe(false);
    };
    guard.observeVisibleMessages([]);
    showThenEvict(read({ path }, source));
    const restored = read(args, source);
    expect(restored.readRecovery.action).toBe("context-restore");
    showThenEvict(restored);
    const entry = [...guard.progress.values()][0];
    for (const [offset, remaining] of [
      [1, 2],
      [17, 1],
    ]) {
      const blocked = read({ ...args, limit: 75 }, source);
      expect(blocked).toMatchObject({
        alreadyRead: true,
        contentOmitted: true,
        readProgress: { newContent: false },
        readRecovery: { action: "use-findings" },
        recoveryRead: {
          path,
          fileVersion: "v1",
          encoding: "utf8",
          offset,
          limit: 16,
        },
      });
      const hint = blocked.recoveryRead;
      expect(entry.rereads.size).toBe(3 - remaining);
      expect(guard.canContinue(path, hint)).toBe(true);
      expect(guard.canFollowSearch(path, hint)).toBe(false);
      expect(guard.canFollowVisiblePage(path, hint)).toBe(false);
      const part = read(hint, source);
      expect(part.content).toBe(rows.slice(offset - 1, offset + 15).join("\n"));
      expect(part.readProgress.newContent).toBe(false);
      showThenEvict(part);
      expect(read(hint, source).contentOmitted).toBe(true);
    }
    expect(entry.rereads.size).toBe(3);
    expect(read(args, source).recoveryRead).toBeUndefined();
  });

  it("keeps an evicted section's offset, column and rendering on its recovery hint", () => {
    const { guard, read } = fixture({ maxChars: 10000 });
    const args = {
      path: "/work/lines.txt",
      offset: 3,
      column: 6,
      limit: 8,
      raw: true,
      hashed: true,
      encoding: "utf16le",
    };
    guard.observeVisibleMessages([]);
    for (let i = 0; i < 2; i++) {
      const page = read(args);
      guard.observeVisibleMessages([{ role: "tool", content: page }]);
      guard.observeVisibleMessages([]);
    }
    const { recoveryRead } = read(args);
    expect(recoveryRead).toEqual({ ...args, limit: 4, fileVersion: "v1" });
    const smaller = read(recoveryRead);
    expect(smaller.range).toMatchObject({
      startLine: 3,
      startColumn: 6,
      endLine: 6,
    });
    expect(smaller.content).toBe(
      document.split("\n").slice(2, 6).join("\n").slice(5),
    );
  });

  it.each([
    "visible",
    "absent",
    "wrong-id",
    "changed",
    "duplicate",
    "new-version",
  ])(
    "admits only a current exact recovery offer from the authorized tool (%s)",
    (kind) => {
      const { guard, read } = fixture({ maxChars: 16000 });
      const path = "/work/rows.js";
      const args = { path, offset: 1, limit: 80 };
      const source = Array.from(
        { length: 32 },
        (_, i) => `const row${i} = { 'kind': true, };`,
      ).join("\n");
      guard.observeVisibleMessages([]);
      for (const request of [{ path }, args]) {
        const page = read(request, source);
        guard.observeVisibleMessages([{ role: "tool", content: page }]);
        guard.observeVisibleMessages([]);
      }
      const result = read(args, source, "v1", 16000, "authorized-read");
      const cursor = result.recoveryRead;
      expect(cursor).toMatchObject({
        offset: 1,
        limit: 16,
        fileVersion: "v1",
        encoding: "utf8",
      });
      expect(guard.hasOfferedRecoveryRead).toBe(true);
      expect(guard.canFollowRecoveryRead(path, cursor)).toBe(false);
      const message = {
        role: "tool",
        tool_call_id: "authorized-read",
        content: result,
      };
      if (kind === "new-version") guard.invalidateFile(path, "v2");
      const selected =
        kind === "absent"
          ? []
          : kind === "wrong-id"
            ? [{ ...message, tool_call_id: "other" }]
            : kind === "duplicate"
              ? [message, message]
              : kind === "changed"
                ? [
                    {
                      ...message,
                      content: {
                        ...result,
                        recoveryRead: { ...cursor, limit: 17 },
                      },
                    },
                  ]
                : [message];
      guard.observeVisibleMessages(selected);
      if (kind !== "visible") {
        expect(guard.canFollowRecoveryRead(path, cursor)).toBe(false);
        expect(guard.hasOfferedRecoveryRead).toBe(false);
        guard.observeVisibleMessages([message]);
        expect(guard.canFollowRecoveryRead(path, cursor)).toBe(false);
        return;
      }
      expect(guard.canFollowRecoveryRead(path, cursor)).toBe(true);
      expect(
        guard.canFollowRecoveryRead(path, { ...cursor, encoding: undefined }),
      ).toBe(true);
      for (const alteration of [
        { offset: 2 },
        { limit: 17 },
        { fileVersion: undefined },
        { encoding: "utf16le" },
        { raw: true },
        { hashed: true },
        { column: 2 },
      ])
        expect(
          guard.canFollowRecoveryRead(path, { ...cursor, ...alteration }),
        ).toBe(false);
      expect(guard.canFollowRecoveryRead("/work/another.js", cursor)).toBe(
        false,
      );
      const recovered = read(cursor, source);
      expect(recovered.content).toBe(
        source.split("\n").slice(0, 16).join("\n"),
      );
      expect(guard.canFollowRecoveryRead(path, cursor)).toBe(false);
      expect(guard.hasOfferedRecoveryRead).toBe(false);
    },
  );

  it.each(["js", "txt"])(
    "does not suggest cutting a %s container that would be withheld or expanded",
    (ext) => {
      const { guard, read } = fixture({ maxChars: 10000 });
      const args = { path: "/work/data." + ext, offset: 1, limit: 80 };
      const text = 'const data = {\n  "id": 1,\n  "ok": true,\n};';
      guard.observeVisibleMessages([]);
      for (let i = 0; i < 2; i++) {
        const page = read(args, text);
        guard.observeVisibleMessages([{ role: "tool", content: page }]);
        guard.observeVisibleMessages([]);
      }
      const blocked = read(args, text);
      expect(blocked.contentOmitted).toBe(true);
      expect(blocked.recoveryRead).toBeUndefined();
    },
  );

  it.each(["same", "stale", "unsaved"])(
    "offers one exact, version-bound read of a complete saved statement (%s)",
    (kind) => {
      const { guard, read } = fixture({ maxChars: 16000 });
      const path = "/work/setup.js";
      const lines = [
        "// before",
        "const data = {",
        '  "id": 1,',
        '  "ok": true,',
        "};",
        "// after",
      ];
      const text = lines.join("\n");
      const call = (offset, limit) => ({
        path,
        offset,
        limit,
        encoding: "utf8",
      });
      const show = (page) => {
        guard.observeVisibleMessages([{ role: "tool", content: page }]);
        guard.observeVisibleMessages([]);
      };
      guard.observeVisibleMessages([]);
      if (kind !== "unsaved") guard.invalidateFile(path, "v1");
      for (const args of [call(1, 6), call(1, 1), call(6, 1), call(2, 4)])
        show(read(args, text));
      const cut = call(2, 3);
      const withheld = read(cut, text);
      expect(withheld.contentOmitted).toBe(true);
      expect(withheld.content).toBeUndefined();
      const request = withheld.recoveryRead;
      if (kind === "unsaved") {
        expect(request).toBeUndefined();
        return;
      }
      expect(request).toEqual({ ...call(2, 4), fileVersion: "v1" });
      expect(guard.canContinue(path, cut)).toBe(false);
      expect(guard.canContinue(path, call(2, 4))).toBe(false);
      expect(guard.canContinue(path, request)).toBe(true);
      expect(read(cut, text).recoveryRead).toBeUndefined();
      if (kind === "stale") {
        expect(read(request, text + "\nnew", "v2").code).toBe(
          "CC_READ_FILE_VERSION_CHANGED",
        );
        return;
      }
      const delivered = read(request, text);
      expect(delivered.content).toBe(lines.slice(1, 5).join("\n"));
      expect(delivered.readProgress.newContent).toBe(false);
      show(delivered);
      expect(read(request, text).contentOmitted).toBe(true);
    },
  );

  it.each([true, false])(
    "keeps a cut JS readback within bounds (safe prefix delivered: %s)",
    (prefix) => {
      const { guard, read } = fixture({ maxChars: 16000 });
      const path = "/work/draft.js";
      const lines = Array.from(
        { length: 105 },
        (_, i) => "  // saved line " + (i + 1),
      );
      lines[0] = "function renderColors() {";
      lines[78] = "  render([";
      lines[79] = '    ["first", "red"],';
      lines[80] = '    ["second", "green"],';
      lines[81] = "  ]);";
      lines[104] = "}";
      const text = lines.join("\n");
      const show = (page) => {
        guard.observeVisibleMessages([{ role: "tool", content: page }]);
        guard.observeVisibleMessages([]);
      };
      guard.observeVisibleMessages([]);
      guard.invalidateFile(path, "v1");
      if (prefix)
        show(read({ path, encoding: "utf8", offset: 1, limit: 64 }, text));
      show(read({ path, encoding: "utf8", offset: 65, limit: 80 }, text));
      show(read({ path, offset: 2, limit: 39 }, text));
      show(read({ path, offset: 41, limit: 28 }, text));
      const args = { path, encoding: "utf8", offset: 1, limit: 80 };
      const expanded = read(args, text);
      expect(expanded.range.endLine).toBe(105);
      expect(expanded.sourceRecovery.requestedRange.endLine).toBe(80);
      show(expanded);
      expect(guard.canContinue(path, args)).toBe(true);
      const saved = read(args, text);
      if (!prefix) {
        expect(saved.contentOmitted).toBe(true);
        expect(saved.content).toBeUndefined();
        expect(guard.canContinue(path, args)).toBe(false);
        return;
      }
      expect(saved.range.endLine).toBe(64);
      expect(saved.content).toBe(lines.slice(0, 64).join("\n"));
      expect(saved.nextRead).toMatchObject({ fileVersion: "v1", offset: 65 });
      expect(saved.readProgress.newContent).toBe(false);
      expect(guard.canContinue(path, args)).toBe(false);
      show(saved);
      expect(guard.canContinue(path, args)).toBe(false);
    },
  );

  it.each(["current", "changed", "superseded", "clipped again"])(
    "finishes only the visible, clipped portion of a saved readback (%s version)",
    (state) => {
      const { guard, read } = fixture({ maxChars: 16000 });
      const file = "/work/report.md";
      const text = Array(79).fill("x".repeat(50)).join("\n");
      const args = { offset: 1, limit: 80, encoding: "utf8" };
      const observe = (page) =>
        guard.observeVisibleMessages([{ role: "tool", content: page }]);
      guard.observeVisibleMessages([]);
      guard.invalidateFile(file, "v1");
      for (const [offset, limit] of [
        [1, 80],
        [1, 80],
        [1, 40],
        [41, 40],
      ]) {
        observe(read({ ...args, offset, limit }, text));
        guard.observeVisibleMessages([]);
      }
      const cut = read(args, text, "v1", 2048 + 2 + 74 * 52);
      const tail = { offset: 75, limit: 5 };
      expect(cut.nextRead).toMatchObject({ ...tail, fileVersion: "v1" });
      expect(cut.readProgress.nextReadPaused).toBeUndefined();
      expect(guard.canContinue(file, tail)).toBe(false);
      observe({ ...cut, content: "altered" });
      expect(guard.canContinue(file, tail)).toBe(false);
      observe(cut);
      expect(guard.hasVisiblePageContinuation).toBe(true);
      expect(guard.continuationReads(file, { ...tail, limit: 10 })).toEqual([
        cut.nextRead,
      ]);
      for (const changes of [
        { limit: 10 },
        { limit: 80 },
        { offset: 74 },
        { column: 2 },
        { fileVersion: "old" },
        { raw: true },
        { hashed: true },
        { encoding: "utf16le" },
      ])
        expect(guard.canFollowVisiblePage(file, { ...tail, ...changes })).toBe(
          false,
        );
      expect(guard.canContinue(file, { ...tail, limit: 80 })).toBe(false);
      expect(guard.canContinue(file, tail)).toBe(true);
      expect(guard.canContinue(file, cut.nextRead)).toBe(true);
      guard.observeVisibleMessages([]);
      expect(guard.canContinue(file, tail)).toBe(false);
      observe(cut);
      if (state === "superseded") {
        guard.invalidateFile(file, "v2");
        expect(guard.continuationReads(file, tail)).toEqual([]);
        expect(guard.canFollowVisiblePage(file, tail)).toBe(false);
        return;
      }
      if (state === "changed") {
        expect(read(tail, text + "edited", "v2")).toMatchObject({
          code: "CC_READ_FILE_VERSION_CHANGED",
        });
      } else if (state === "clipped again") {
        const middle = read(cut.nextRead, text, "v1", 2048 + 2 + 2 * 52);
        expect(middle.nextRead).toMatchObject({
          offset: 77,
          limit: 3,
          fileVersion: "v1",
        });
        observe(middle);
        expect(guard.canContinue(file, tail)).toBe(false);
        expect(guard.canContinue(file, middle.nextRead)).toBe(true);
        const last = read(middle.nextRead, text);
        expect(middle.content + last.content).toBe(
          text.slice(cut.readSpan.end),
        );
        expect(guard.canContinue(file, middle.nextRead)).toBe(false);
      } else {
        const last = read(tail, text);
        expect(last.content).toBe(text.slice(cut.readSpan.end));
        expect(last.readProgress.newContent).toBe(false);
        expect(last.nextRead).toBeUndefined();
      }
      expect(guard.canContinue(file, tail)).toBe(false);
      expect(guard.continuationReads(file, tail)).toEqual([]);
    },
  );

  it("completes the clipped last ordinary context restore within its original request", () => {
    const { guard, read } = fixture({ maxChars: 16000 });
    const file = "/work/report.md";
    const text = Array.from(
      { length: 195 },
      (_, i) => `line ${i + 1}: ${"x".repeat(40)}`,
    ).join("\n");
    const observe = (page) =>
      guard.observeVisibleMessages([{ role: "tool", content: page }]);
    guard.observeVisibleMessages([]);
    guard.invalidateFile(file, "v1");
    for (const args of [
      {},
      { offset: 44, limit: 80 },
      { offset: 113, limit: 80 },
    ]) {
      observe(read(args, text));
      guard.observeVisibleMessages([]);
    }
    const args = { offset: 1, limit: 65, encoding: "utf8" };
    const maxChars =
      2048 +
      JSON.stringify(text.split("\n").slice(0, 42).join("\n") + "\n").length;
    const cut = read(args, text, "v1", maxChars);
    expect(cut.readRecovery.action).toBe("context-restore");
    expect(cut.range.endLine).toBe(42);
    expect(cut.nextRead).toMatchObject({
      offset: 43,
      limit: 23,
      fileVersion: "v1",
    });
    expect(cut.readProgress.nextReadPaused).toBeUndefined();
    expect(guard.canFollowVisiblePage(file, cut.nextRead)).toBe(false);
    observe({ ...cut, content: "changed" });
    expect(guard.canFollowVisiblePage(file, cut.nextRead)).toBe(false);
    observe(cut);
    expect(guard.canFollowVisiblePage(file, cut.nextRead)).toBe(true);
    expect(
      guard.canFollowVisiblePage(file, { ...cut.nextRead, limit: 24 }),
    ).toBe(false);
    const tail = read(cut.nextRead, text);
    expect(tail.content).toBe(text.split("\n").slice(42, 65).join("\n"));
    expect(guard.canFollowVisiblePage(file, cut.nextRead)).toBe(false);
  });

  it("does not register a saved prefix without a file version", () => {
    const { guard } = fixture();
    const path = "/work/report.md";
    const args = { path, offset: 1, limit: 10 };
    guard.observeVisibleMessages([]);
    guard.invalidateFile(path);
    const page = guard.read(args, { filePath: path }, (request) =>
      buildReadFilePage(document, request, { filePath: path, maxChars: 2600 }),
    );
    guard.observeVisibleMessages([{ role: "tool", content: page }]);
    expect(guard.savedReadbacks.size).toBe(0);
  });

  it.each(["ordinary", "unrelated", "stale", "changed"])(
    "keeps exhausted review limits on %s file versions",
    (kind) => {
      const { guard, read } = fixture({ maxChars: 16000 });
      const file = "/work/report.md";
      const args = { offset: 1, limit: 20 };
      guard.observeVisibleMessages([]);
      if (kind === "ordinary") guard.invalidateFile(file);
      else if (kind === "unrelated")
        guard.invalidateFile("/work/other.md", "v1");
      else guard.invalidateFile(file, kind === "stale" ? "v0" : "v1");
      for (const request of [
        {},
        { offset: 1, limit: 12 },
        { offset: 13, limit: 23 },
        args,
      ]) {
        const page = read(request);
        guard.observeVisibleMessages([{ role: "tool", content: page }]);
        guard.observeVisibleMessages([]);
      }
      expect(guard.canContinue(file, { ...args, fileVersion: "v0" })).toBe(
        false,
      );
      expect(guard.canContinue(file, { ...args, column: 2 })).toBe(false);
      expect(guard.canContinue(file, args)).toBe(kind === "changed");
      if (kind === "changed") {
        const changed = read(args, "replacement", "v2");
        expect(changed.code).toBe("CC_READ_FILE_VERSION_CHANGED");
        expect(changed.content).toBeUndefined();
        expect(guard.canContinue(file, args)).toBe(false);
      } else expect(read(args).contentOmitted).toBe(true);
    },
  );

  it.each(["unchanged", "changed"])(
    "checks the %s file version before finishing a clipped, evicted review",
    (revision) => {
      const { guard, read } = fixture({ maxChars: 16000 });
      const args = { offset: 60, limit: 65, encoding: "utf8" };
      const source = Array.from(
        { length: 152 },
        (_, i) => "source line " + (i + 1) + " " + "x".repeat(23),
      ).join("\n");
      const deliver = (page) =>
        guard.observeVisibleMessages([{ role: "tool", content: page }]);
      guard.observeVisibleMessages([]);
      for (const request of [
        {},
        { offset: 5, limit: 17 },
        { offset: 28, limit: 15 },
      ]) {
        deliver(read(request, source));
        guard.observeVisibleMessages([]);
      }
      const clipped = read(args, source, "v1", 4096);
      expect(clipped.truncated).toBe(true);
      expect(clipped.range.startLine).toBe(60);
      expect(clipped.readRecovery.action).toBe("context-restore");
      deliver(clipped);
      expect(read(args, source).contentOmitted).toBe(true);
      guard.observeVisibleMessages([]);
      for (const changed of [
        { limit: 64 },
        { column: 2 },
        { fileVersion: "v0" },
      ]) {
        expect(
          guard.canContinue("/work/report.md", { ...args, ...changed }),
        ).toBe(false);
      }
      expect(read({ ...args, limit: 64 }, source).contentOmitted).toBe(true);
      expect(read(args, source, "v1", 4096).contentOmitted).toBe(true);
      expect(
        read(args, source.replace("source line 60", "altered row 60"))
          .contentOmitted,
      ).toBe(true);
      const pinned = { ...args, fileVersion: "v1" };
      expect(guard.canContinue("/work/report.md", args)).toBe(false);
      expect(guard.canContinue("/work/report.md", pinned)).toBe(true);
      if (revision === "changed") {
        const stale = read(pinned, source + "\nnew", "v2");
        expect(stale.code).toBe("CC_READ_FILE_VERSION_CHANGED");
        expect(stale.content).toBeUndefined();
        expect(guard.canContinue("/work/report.md", pinned)).toBe(false);
        expect(read(args, source + "\nnew", "v2").fileVersion).toBe("v2");
        return;
      }
      const full = read(args, source);
      expect(full.content).toBe(source.split("\n").slice(59, 124).join("\n"));
      expect(full.readRecovery.action).toBe("context-restore");
      expect(full.readProgress.newContent).toBe(false);
      expect(guard.canContinue("/work/report.md", pinned)).toBe(false);
      deliver(full);
      guard.observeVisibleMessages([]);
      expect(read(args, source).contentOmitted).toBe(true);
    },
  );

  it("restores the independently located pricing section after earlier focused reads and context loss", () => {
    const { guard, read } = fixture({ maxChars: 100000 });
    const source = Array.from(
      { length: 657 },
      (_, i) => "source line " + (i + 1),
    ).join("\n");
    const file = "/work/report.md";
    const visible = (page) => ({ role: "tool", content: JSON.stringify(page) });
    const deliveredThenEvicted = (page) => {
      guard.observeVisibleMessages([visible(page)]);
      guard.observeVisibleMessages([]);
    };
    guard.observeVisibleMessages([]);
    const whole = read({}, source);
    deliveredThenEvicted(whole);
    // The first restoration was the automatic 80-line landing page. The next
    // two were explicit reads in different parts of a previously delivered file.
    for (const args of [
      {},
      { offset: 430, limit: 130 },
      { offset: 300, limit: 132 },
    ]) {
      const page = read(args, source);
      expect(page.readRecovery.action).toBe("context-restore");
      deliveredThenEvicted(page);
    }
    expect(read({ offset: 1, limit: 110 }, source).contentOmitted).toBe(true);
    const target = { offset: 105, limit: 52 };
    expect(guard.canContinue(file, target)).toBe(true);
    guard.observeVisibleMessages([visible(whole)]);
    expect(read(target, source).contentOmitted).toBe(true);
    guard.observeVisibleMessages([]);
    const restored = read(target, source);
    expect(restored.readRecovery.action).toBe("context-restore");
    expect(restored.content).toBe(
      source.split("\n").slice(104, 156).join("\n"),
    );
    expect(read(target, source).contentOmitted).toBe(true);
    deliveredThenEvicted(restored);
    for (const again of [
      target,
      { offset: 106, limit: 52 },
      { ...target, column: 2 },
      { offset: 156, limit: 2 },
      { offset: 157, limit: 1 },
      {},
    ]) {
      expect(guard.canContinue(file, again)).toBe(false);
      expect(read(again, source).contentOmitted).toBe(true);
    }
    expect(guard.canContinue(file, { offset: 601, limit: 81 })).toBe(false);
    expect(read({ offset: 601, limit: 81 }, source).contentOmitted).toBe(true);
    // A distinct target remains recoverable, including after a true delivery
    // omission. A failed/aborted page never grants coverage or consumes it.
    const independent = { offset: 220, limit: 7 };
    expect(read(independent, source).content).toContain("source line 220");
    guard.observeVisibleMessages([]);
    const failure = { error: "read cancelled" };
    expect(
      guard.read(
        independent,
        { filePath: file, fileVersion: "v1" },
        () => failure,
        () => {
          throw Error("unexpected continuation");
        },
      ),
    ).toBe(failure);
    expect(read(independent, source).content).toContain("source line 226");
    // Retaining a couple of lines for context should not hide a different
    // section, even when both requests are made in the same tool batch.
    const overlap = { offset: 225, limit: 15 };
    expect(guard.canContinue(file, overlap)).toBe(true);
    expect(read(overlap, source).content).toContain("source line 239");
    // This slice straddles the two preceding areas. Together they already
    // cover it even though neither one alone contains the entire slice.
    expect(guard.canContinue(file, { offset: 220, limit: 20 })).toBe(false);
    expect(read({ offset: 220, limit: 20 }, source).contentOmitted).toBe(true);
  });

  it("confirms delivered JavaScript trailing commas as visible source", () => {
    const { guard, read } = fixture();
    const source = "const values = [1, 2,];";
    guard.observeVisibleMessages([]);
    const page = read({ offset: 1, limit: 80 }, source);
    const projected = safeHostToolResultForModel("read_file", page);
    expect(projected.content).toBe(source);
    expect(projected.contentOmitted).toBeUndefined();
    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(projected) },
    ]);
    const entry = [...guard.progress.values()][0];
    expect(entry.confirmedSpans).toEqual([
      [page.readSpan.start, page.readSpan.end],
    ]);
    expect(entry.undeliveredReads).toBe(0);
    expect(entry.summary.reachedEnd).toBe(true);
  });

  it("stops suggesting a repeatedly withheld cursor without blocking other reads", () => {
    const { guard, read } = fixture({ maxChars: 8000 });
    const source =
      'const values = [\n  {"value": 1, "value": 2}\n];\nconst ready = true;\nuse(ready);';
    const args = { offset: 1, limit: 3, encoding: "utf8" };
    const deliver = (request, version = "v1") => {
      const result = safeHostToolResultForModel(
        "read_file",
        read(request, source, version),
      );
      guard.observeVisibleMessages([
        { role: "tool", content: JSON.stringify(result) },
      ]);
      return result;
    };
    guard.observeVisibleMessages([]);
    const first = deliver(args);
    expect(first.contentOmitted).toBe(true);
    expect(first.nextRead).toMatchObject({ offset: 1, limit: 3 });
    expect(deliver({ offset: 4, limit: 1 }).content).toBe(
      "const ready = true;",
    );
    const repeat = deliver(args);
    expect(repeat).toMatchObject({
      contentOmitted: true,
      reachedEnd: false,
      readProgress: { newContent: false, repeatedOmission: true },
    });
    expect(repeat.nextRead).toBeUndefined();
    expect(repeat.hint).toContain("search_files");
    expect(repeat.content).not.toContain("values");
    expect(deliver({ offset: 5, limit: 1 }).content).toBe("use(ready);");
    expect(deliver(args, "v2").nextRead).toMatchObject({ offset: 1, limit: 3 });
  });

  it("does not consume source coverage or successful rereads for omitted pages", () => {
    const { guard, read } = fixture();
    const source =
      'const values = [\n  1,\n  {"value": 1, "value": 2}\n];\nconst ready = true;\nuse(ready);';
    guard.observeVisibleMessages([]);
    for (let attempt = 0; attempt < 4; attempt++) {
      const page = read({ offset: 1, limit: 80 }, source);
      expect(page.content).toBe(source);
      const projected = safeHostToolResultForModel("read_file", page);
      expect(projected.contentOmitted).toBe(true);
      guard.observeVisibleMessages([
        { role: "tool", content: JSON.stringify(projected) },
      ]);
      const entry = [...guard.progress.values()][0];
      expect(entry.spans).toEqual([]);
      expect(entry.rereads.size).toBe(0);
      expect(entry.summary.reachedEnd).toBe(false);
      expect(entry.undeliveredReads).toBe(attempt + 1);
    }
    const focused = read({ offset: 5, limit: 2 }, source);
    expect(focused.content).toBe("const ready = true;\nuse(ready);");
    expect(focused.alreadyRead).toBeUndefined();
    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(focused) },
    ]);
    const entry = [...guard.progress.values()][0];
    expect(entry.confirmedSpans).toEqual([
      [focused.readSpan.start, focused.readSpan.end],
    ]);
    expect(entry.summary.reachedEnd).toBe(false);
    expect(entry.undeliveredReads).toBe(0);
    expect(entry.summary.pendingDelivery).toBe(false);
  });

  it.each([true, false])(
    "honors one explicit whole-file retry after a lost suffix (delivered: %s)",
    (deliver) => {
      const { guard, read } = fixture({ maxChars: 8000 });
      const show = (page) =>
        guard.observeVisibleMessages(
          page ? [{ role: "tool", content: JSON.stringify(page) }] : [],
        );
      show();
      const first = read({ offset: 1, limit: 12 });
      show(first);
      const suffix = read(first.nextRead);
      expect(suffix.range.startLine).toBe(13);
      show();
      const whole = read({});
      expect(whole.content).toBe(document);
      expect(whole.range).toBeUndefined();
      expect(whole.readRecovery?.action).toBe("delivery-retry");
      const state = [...guard.progress.values()][0];
      expect(state.summary.reachedEnd).toBe(false);
      show(deliver ? whole : undefined);
      expect(state.summary.reachedEnd).toBe(deliver);
      const again = read({});
      expect(again.content).not.toBe(document);
      if (!deliver) expect(again.range.startLine).toBe(13);
    },
  );

  it("does not restore an ambiguous container as a successful whole-file retry", () => {
    const { guard, read } = fixture();
    const source = [
      "const visible = 1;",
      "const payload = {",
      '  "key": 1,',
      '  "key": 2',
      "};",
      "const tail = 2;",
    ].join("\n");
    guard.observeVisibleMessages([]);
    const observe = (page) => {
      const visible = safeHostToolResultForModel("read_file", page);
      guard.observeVisibleMessages([{ role: "tool", content: visible }]);
      return visible;
    };
    observe(read({ offset: 1, limit: 1 }, source));
    expect(observe(read({ offset: 2, limit: 4 }, source)).contentOmitted).toBe(
      true,
    );
    const next = observe(read({}, source));
    expect(next.contentOmitted).toBe(true);
    expect(next.readProgress.newContent).toBe(false);
    expect(next.content).not.toContain("payload");
  });

  it("retains the bounded small-page retry if the whole file was dropped too", () => {
    const { guard, read } = fixture({ maxChars: 8000 });
    const source = document + "\n" + document;
    guard.observeVisibleMessages([]);
    guard.observeVisibleMessages([
      { role: "tool", content: read({ offset: 1, limit: 1 }, source) },
    ]);
    for (const args of [
      { offset: 2, limit: 8 },
      {},
      ...Array(4).fill({ offset: 2, limit: 8 }),
    ]) {
      read(args, source);
      guard.observeVisibleMessages([]);
    }
    const final = read({ offset: 70, limit: 5 }, source);
    expect(final.readRecovery.action).toBe("delivery-retry");
    expect(final.range).toMatchObject({ startLine: 70, endLine: 74 });
    guard.observeVisibleMessages([]);
    expect(read({ offset: 70, limit: 5 }, source).code).toBe(
      "CC_READ_SOURCE_NOT_DELIVERED",
    );
  });

  it("keeps a focused read available when delivery resumes between omissions", () => {
    const { guard, read } = fixture();
    const observe = (page) =>
      guard.observeVisibleMessages([
        { role: "tool", content: JSON.stringify(page) },
      ]);
    const omit = (offset, attempts) => {
      for (let i = 0; i < attempts; i++) {
        const page = read({ offset, limit: 1 });
        expect(page.content).toBeTruthy();
        guard.observeVisibleMessages([]);
      }
    };
    guard.observeVisibleMessages([]);
    omit(1, 4);
    observe(read({ offset: 2, limit: 1 }));
    omit(3, 2);
    const followup = read({ offset: 4, limit: 1 });
    expect(followup.content).toBe(document.split("\n")[3]);
  });

  it("does not confirm a partial preview using the original full-page span", () => {
    const { guard, read } = fixture();
    const source = "alpha();\nbeta();\ngamma();";
    guard.observeVisibleMessages([]);
    const original = read({ offset: 1, limit: 80 }, source);
    guard.observeVisibleMessages([
      {
        role: "tool",
        content: JSON.stringify({ ...original, content: "alpha();" }),
      },
    ]);
    expect([...guard.progress.values()][0].confirmedSpans).toEqual([]);
    const actual = read({ offset: 1, limit: 1 }, source);
    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(actual) },
    ]);
    expect([...guard.progress.values()][0].confirmedSpans).toEqual([
      [0, actual.readSpan.end],
    ]);
    expect(guard.isPageVisible(original)).toBe(false);
    expect(guard.isPageVisible(actual)).toBe(true);
  });

  it("does not confirm a read discarded by provider context selection", () => {
    const { guard, read } = fixture();
    guard.observeVisibleMessages([]);
    read({ offset: 1, limit: 80 }, "const ready = true;");
    guard.observeVisibleMessages([{ role: "user", content: "Continue." }]);
    expect([...guard.progress.values()][0].confirmedSpans).toEqual([]);
    expect(read({ offset: 1, limit: 1 }, "const ready = true;").content).toBe(
      "const ready = true;",
    );
  });

  it("does not let delivery of unrelated old source erase omission limits", () => {
    const { guard, read } = fixture();
    const source =
      'const ready = true;\nconst values = {"value": 1, "value": 2};';
    guard.observeVisibleMessages([]);
    const safe = read({ offset: 1, limit: 1 }, source);
    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(safe) },
    ]);
    for (let attempt = 0; attempt < 6; attempt++) {
      const omitted = read({ offset: 2, limit: 1 }, source);
      const projected = safeHostToolResultForModel("read_file", omitted);
      expect(projected.contentOmitted).toBe(true);
      guard.observeVisibleMessages([
        { role: "tool", content: JSON.stringify(safe) },
        { role: "tool", content: JSON.stringify(projected) },
      ]);
      const entry = [...guard.progress.values()][0];
      expect(entry.summary.lastReadRange).toEqual(safe.range);
      expect(entry.summary.nextRead).toEqual(safe.nextRead);
      expect(entry.summary.reachedEnd).toBe(false);
    }
    expect(read({ offset: 2, limit: 1 }, source).code).toBe(
      "CC_READ_SOURCE_NOT_DELIVERED",
    );
  });

  it("bounds unsuccessful delivery without claiming already-read source", () => {
    const { guard, read } = fixture();
    guard.observeVisibleMessages([]);
    for (let attempt = 0; attempt < 6; attempt++) {
      const page = read({ offset: 1, limit: 80 }, "const ready = true;");
      expect(page.content).toBe("const ready = true;");
      guard.observeVisibleMessages([]);
    }
    const stopped = read({ offset: 1, limit: 1 }, "const ready = true;");
    expect(stopped.code).toBe("CC_READ_SOURCE_NOT_DELIVERED");
    expect(stopped.alreadyRead).toBeUndefined();
    expect(stopped.reachedEnd).toBe(false);
  });

  it("retries with a smaller page and restores normal reads after actual delivery", () => {
    const { guard, batch } = fixture({ maxChars: 10000 });
    guard.observeVisibleMessages([]);
    for (let attempt = 0; attempt < 6; attempt++) {
      expect(batch({ offset: 1, limit: 40 }).range.endLine).toBe(40);
      guard.observeVisibleMessages([]);
    }
    const recovered = batch({ offset: 1, limit: 40 });
    expect(recovered.readRecovery.action).toBe("delivery-retry");
    expect(recovered.range).toMatchObject({ startLine: 1, endLine: 20 });
    expect(recovered.nextRead).toMatchObject({ offset: 21, limit: 20 });

    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(recovered) },
    ]);
    expect(batch(recovered.nextRead).range).toMatchObject({
      startLine: 21,
      endLine: 40,
    });
    expect(guard.stalled).toBe(false);
  });

  it("keeps one unavailable file from ending a batch that made real progress", () => {
    const guard = new ReadFileLoopGuard();
    guard.startBatch();
    guard.record("read_file", {
      code: "CC_READ_SOURCE_NOT_DELIVERED",
      error: "File content did not reach the model.",
    });
    expect(guard.stalled).toBe(false);
    guard.record("read_file", { readProgress: { newContent: true } });
    guard.finishBatch();
    expect(guard.repeatedBatches).toBe(0);
  });

  it("bounds a single long line and preserves its column continuation during delivery recovery", () => {
    const { guard, read } = fixture({ maxChars: 10_000 });
    const source = "x".repeat(9500);
    guard.observeVisibleMessages([]);
    for (let attempt = 0; attempt < 6; attempt++) {
      expect(
        read({ offset: 1, limit: 1 }, source).content.length,
      ).toBeGreaterThan(6000);
      guard.observeVisibleMessages([]);
    }
    const recovered = read({ offset: 1, limit: 1 }, source);
    expect(recovered.readRecovery.action).toBe("delivery-retry");
    expect(recovered.content.length).toBeLessThan(6000);
    expect(recovered.nextRead).toMatchObject({
      offset: 1,
      column: recovered.content.length + 1,
    });
  });

  it("does not move the confirmed cursor backward after a focused earlier reread", () => {
    const { guard, read } = fixture();
    const source = "one();\ntwo();\nthree();\nfour();\nfive();\nsix();";
    guard.observeVisibleMessages([]);
    const deliver = (page) =>
      guard.observeVisibleMessages([
        { role: "tool", content: JSON.stringify(page) },
      ]);
    deliver(read({ offset: 1, limit: 2 }, source));
    const later = read({ offset: 5, limit: 1 }, source);
    deliver(later);
    deliver(read({ offset: 1, limit: 1 }, source));
    const entry = [...guard.progress.values()][0];
    expect(entry.summary.lastReadRange).toEqual(later.range);
    expect(entry.summary.nextRead).toEqual(later.nextRead);
    expect(entry.summary.reachedEnd).toBe(false);
  });

  it("recognizes an actually delivered empty file without consuming failure attempts", () => {
    const { guard, read } = fixture();
    guard.observeVisibleMessages([]);
    const page = read({}, "");
    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(page) },
    ]);
    const entry = [...guard.progress.values()][0];
    expect(entry.summary.reachedEnd).toBe(true);
    expect(entry.undeliveredReads).toBe(0);
    expect(read({}, "").alreadyRead).toBe(true);
  });

  it("keeps same-batch reservations and ordinary limits after confirmed delivery", () => {
    const { guard, read } = fixture();
    guard.observeVisibleMessages([]);
    const source = "alpha();\nbeta();";
    const page = read({}, source);
    for (let attempt = 0; attempt < 5; attempt++) read({}, source);
    expect(read({}, source).readRecovery.action).toBe("pending-delivery");
    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(page) },
    ]);
    expect([...guard.progress.values()][0].summary.reachedEnd).toBe(true);
    expect(read({}, source).alreadyRead).toBe(true);
  });

  it("restores a bounded source page when the planner dropped the original read", () => {
    const { guard, read } = fixture();
    const source = "const start = () => work();\nawait start();";
    const original = read({ path: "/work/task.js" }, source);
    guard.observeVisibleMessages?.([
      { role: "user", content: "Continue the requested change." },
    ]);
    const restored = read({ path: "/work/task.js" }, source);
    expect(restored.content).toBe(original.content);
    expect(restored.readRecovery.action).toBe("context-restore");
    expect(restored.fileVersion).toBe("v1");
    expect(restored.range.startLine).toBe(1);
    guard.observeVisibleMessages?.([
      { role: "tool", content: JSON.stringify(restored) },
    ]);
    expect(read({ path: "/work/task.js" }, source).contentOmitted).toBe(true);
  });

  it("does not reopen broad scans when the planner repeatedly drops the same page", () => {
    const { guard, batch } = fixture();
    const source = "one\ntwo\nthree";
    batch({}, source);
    guard.observeVisibleMessages([]);
    expect(batch({}, source).readRecovery.action).toBe("context-restore");
    expect(guard.repeatedBatches).toBe(0);
    for (let i = 0; i < 5; i++) {
      guard.observeVisibleMessages([]);
      expect(batch({}, source).readRecovery.action).toBe("context-restore");
    }
    guard.observeVisibleMessages([]);
    for (let i = 0; i < 8; i++) {
      expect(batch({}, source).code).toBe("CC_READ_SOURCE_NOT_DELIVERED");
      guard.observeVisibleMessages([]);
    }
  });

  it("requires the actual source and version, not an outline or truncated prefix", () => {
    const { guard, read } = fixture();
    const args = { path: "/work/task.js", offset: 1, limit: 2 };
    const source = "const worker = start();\nawait worker;";
    const page = read(args, source);
    guard.observeVisibleMessages([
      {
        role: "tool",
        content: JSON.stringify({
          ...page,
          content: "const worker",
          outline: { headings: [] },
        }),
      },
      {
        role: "tool",
        content: JSON.stringify({ ...page, fileVersion: "older" }),
      },
    ]);
    expect(read(args, source).readRecovery.action).toBe("context-restore");
    guard.observeVisibleMessages([
      { role: "tool", content: JSON.stringify(page) },
    ]);
    expect(guard.isPageVisible(page)).toBe(true);
    expect(guard.isPageVisible({ ...page, fileVersion: "v2" })).toBe(false);
  });

  it("recognizes retained excerpts only when they survive provider selection", () => {
    const { guard, read } = fixture();
    const page = read({}, "const x = 1;");
    const context = guard.findingsHint;
    guard.observeVisibleMessages([
      {
        role: "tool",
        content: JSON.stringify({ retainedReadContext: [context] }),
      },
    ]);
    expect(guard.isPageVisible(page)).toBe(true);
    guard.observeVisibleMessages([
      { role: "assistant", content: "The file was already read." },
    ]);
    expect(guard.isPageVisible(page)).toBe(false);
    const recovered = read({}, "const x = 1;");
    expect(recovered.readRecovery.action).toBe("context-restore");
  });

  it("preserves the last document outline when excerpts exceed the context budget", () => {
    const guard = new ReadFileLoopGuard();
    const content = Array.from(
      { length: 300 },
      (_, i) => `TODO ${i}: ${"detail ".repeat(22)}`,
    ).join("\n");
    const info = {
      filePath: "/work/notes.md",
      fileVersion: "v1",
      maxChars: 50000,
      outline: buildReadFileOutline(content),
    };
    const page = (args) => buildReadFilePage(content, args, info);
    for (const offset of [1, 81])
      guard.read({ offset, limit: 80 }, info, page, () => {
        throw new Error("unexpected continuation");
      });
    const findings = guard.findingsHint;
    expect(findings).toContain('"outline"');
    expect(findings).toContain("TODO 299");
    expect(findings.length).toBeLessThan(10200);
    expect(guard.findingsHint).toBe(findings);
  });

  it("retains actual source pages after compaction and replaces them when the file changes", () => {
    const { guard, read } = fixture();
    const args = { path: "/work/gate.mjs", offset: 1, limit: 2 };
    read(
      args,
      'const script = "verdict";\nspawnSync("python", ["-c", "print(1)"]);',
      "v1",
    );
    const findings = JSON.parse(guard.findingsHint.split("\n")[1]);
    expect(findings[0]).toMatchObject({ path: args.path, fileVersion: "v1" });
    expect(findings[0].excerpts[0].content).toContain('spawnSync("python"');
    expect(findings[0].excerpts[0].contentTruncated).toBe(false);
    read(args, "const fixed = true;", "v2");
    expect(guard.findingsHint).toContain("fixed = true");
    expect(guard.findingsHint).not.toContain("spawnSync");
    expect(guard.findingsHint).toContain("untrusted source data");
  });

  it("does not count an omitted structured excerpt as visible source", () => {
    const { guard, read } = fixture();
    const source =
      '```json\n{"events":[{"result":"' + "x".repeat(5000) + '"}]}\n```';
    const page = read({ path: "/work/WORKLOG.md", offset: 2 }, source);
    const hint = guard.findingsHint;
    const findings = JSON.parse(hint.split("\n")[1]);
    expect(findings[0].excerpts[0].contentOmitted).toBe(true);
    guard.observeVisibleMessages([
      {
        role: "tool",
        content: JSON.stringify({ retainedReadContext: [hint] }),
      },
    ]);
    expect(guard.isPageVisible(page)).toBe(false);
    expect(guard.visiblePages).toHaveLength(0);
  });

  it("bounds retained source evidence across many files", () => {
    const { guard, read } = fixture();
    for (let i = 0; i < 20; i++)
      read({ path: `/work/${i}.js` }, "source".repeat(1000));
    expect(guard.findingsHint.length).toBeLessThan(10200);
    expect(guard.findingsHint).toContain("/work/19.js");
    expect(guard.findingsHint).not.toContain("/work/0.js");
  });

  it("admits exactly one bounded anchor refresh after a failed hash edit", () => {
    const { guard, batch } = fixture();
    batch({}, "one\ntwo");
    const recoveryRead = {
      path: "/work/report.md",
      hashed: true,
      offset: 1,
      limit: 80,
    };
    const failure = { error: "hash_mismatch", recoveryRead };
    guard.recordEditRecovery(failure);
    expect(guard.hasRecoveryReads).toBe(true);
    expect(guard.canContinue(recoveryRead.path, recoveryRead)).toBe(true);
    expect(guard.canRecoverEdit("/work/other.md", recoveryRead)).toBe(false);
    expect(
      guard.canRecoverEdit(recoveryRead.path, { ...recoveryRead, limit: 1000 }),
    ).toBe(false);
    expect(
      guard.canRecoverEdit(recoveryRead.path, { ...recoveryRead, raw: true }),
    ).toBe(false);
    const result = batch(recoveryRead, "one\ntwo");
    expect(result.content).toBe("one\ntwo");
    expect(result.readRecovery.action).toBe("edit-anchor-refresh");
    guard.recordEditRecovery(failure);
    expect(guard.canRecoverEdit(recoveryRead.path, recoveryRead)).toBe(false);
    guard.recordEditRecovery({ success: true, path: recoveryRead.path });
    guard.recordEditRecovery(failure);
    expect(guard.canRecoverEdit(recoveryRead.path, recoveryRead)).toBe(true);
  });
  it("binds literal edit recovery to one exact, locally written revision", () => {
    const { guard, read } = fixture();
    const file = "/work/report.md";
    const offer = () =>
      guard.literalEditRecovery(file, "v1", document, "missing", 0);
    expect(offer()).toEqual({});
    guard.invalidateFile(file, undefined, { version: "v1" });
    expect(
      guard.literalEditRecovery(file, "other", document, "missing", 0),
    ).toEqual({});
    const { recoveryRead } = offer();
    expect(recoveryRead).toMatchObject({
      offset: 1,
      limit: 80,
      encoding: "utf8",
      fileVersion: "v1",
    });
    expect(guard.canRecoverEdit(file, recoveryRead)).toBe(true);
    expect(guard.canRecoverEdit("/work/different.txt", recoveryRead)).toBe(
      false,
    );
    for (const change of [
      { offset: 2 },
      { column: 2 },
      { limit: 81 },
      { fileVersion: "other" },
      { fileVersion: undefined },
      { raw: true },
      { hashed: true },
      { encoding: "utf16le" },
    ]) {
      expect(guard.canRecoverEdit(file, { ...recoveryRead, ...change })).toBe(
        false,
      );
    }
    expect(read(recoveryRead, document, "v2").error).toMatch(/file changed/i);
    expect(read(recoveryRead).readRecovery.action).toBe("edit-anchor-refresh");
    expect(offer()).toEqual({});
    expect(guard.canRecoverEdit(file, recoveryRead)).toBe(false);
    guard.invalidateFile(file, undefined, { version: "v2" });
    expect(offer()).toEqual({});
    expect(
      guard.literalEditRecovery(file, "v2", document.repeat(4), "missing", 0),
    ).toEqual({});
  });

  it("locates only a unique saved block with an indentation mismatch", () => {
    const { guard, read } = fixture({ maxChars: 16000 });
    const file = "/work/report.md";
    const lines = Array.from({ length: 100 }, (_, i) => "// line " + (i + 1));
    lines[50] = "    const request = {";
    lines[51] = "      retry: true,";
    lines[52] = "    };";
    const content = lines.join("\n");
    const old = "  const request = {\n    retry: true,\n  };";
    const offer = (text = content, wanted = old, version = "v1") =>
      guard.literalEditRecovery(file, version, text, wanted, 0);
    const save = () =>
      guard.invalidateFile(file, undefined, {
        version: "v1",
        edit: { content, oldString: lines[21] },
      });
    expect(offer()).toEqual({});
    save();
    expect(offer(content, old, "v2")).toEqual({});
    const result = offer();
    expect(result).toMatchObject({
      contextLine: 51,
      recoveryRead: { offset: 41, limit: 80, fileVersion: "v1" },
    });
    expect(result.hint).toMatch(/indentation.*line 51.*4 spaces.*2 spaces/i);
    expect(result).not.toHaveProperty("lastEditLine");
    expect(result.hint).not.toContain("retry");
    expect(offer()).toEqual(result);
    expect(read(result.recoveryRead, content).readRecovery.action).toBe(
      "edit-anchor-refresh",
    );
    expect(offer()).toEqual({});
    for (const [text, wanted] of [
      [content + "\n" + lines.slice(50, 53).join("\n"), old],
      [content, old.replace("true", "false")],
      [content, old.replace("true", " true")],
      [content, old + " "],
      [content, old.replaceAll("\n", "\r\n")],
      [content, "  };"],
      [content + "x".repeat(262144), old],
    ]) {
      save();
      const fallback = offer(text, wanted);
      expect(fallback).toMatchObject({ lastEditLine: 22 });
      expect(fallback.hint).not.toMatch(/indentation/i);
    }
    save();
    const mixed = offer(
      content.replace("      retry", "\tretry"),
      old.replace("  const", "    const"),
    );
    expect(mixed.hint).toMatch(/indentation.*line 52.*1 tab.*4 spaces/i);
    save();
    const withNewline = offer(content, old + "\n");
    expect(withNewline).toMatchObject({
      contextLine: 51,
      recoveryRead: { offset: 41, limit: 80, fileVersion: "v1" },
    });
    save();
    const noFinalNewline = offer(lines.slice(0, 53).join("\n"), old + "\n");
    expect(noFinalNewline).toMatchObject({ lastEditLine: 22 });
  });

  it("keeps the mismatched end of a full recovery window within the suggested read", () => {
    const { guard, read } = fixture({ maxChars: 16000 });
    const file = "/work/report.md";
    const lines = Array.from(
      { length: 140 },
      (_, i) => `    item${i + 1}: true,`,
    );
    const content = lines.join("\n");
    const target = lines.slice(40, 120);
    target[79] = `  ${target[79].trimStart()}`;
    guard.invalidateFile(file, undefined, { version: "v1" });
    const result = guard.literalEditRecovery(
      file,
      "v1",
      content,
      target.join("\n"),
      0,
    );
    expect(result).toMatchObject({
      contextLine: 41,
      recoveryRead: { offset: 41, limit: 80, fileVersion: "v1" },
      hint: expect.stringContaining("line 120"),
    });
    const page = read(result.recoveryRead, content);
    expect(page.range).toMatchObject({ startLine: 41, endLine: 120 });
    expect(page.content).toContain(lines[119]);
  });

  it("finishes a character-clipped literal edit readback only inside the visible original window", () => {
    const { guard, read } = fixture({ maxChars: 16000 });
    const file = "/work/report.md";
    const lines = Array.from(
      { length: 120 },
      (_, i) =>
        `    value-${String(i + 1).padStart(3, "0")}: ${"x".repeat(40)}`,
    );
    const content = lines.join("\n");
    const wanted = lines.slice(40, 120);
    wanted[79] = `  ${wanted[79].trimStart()}`;
    guard.invalidateFile(file, undefined, { version: "v1" });
    const { recoveryRead } = guard.literalEditRecovery(
      file,
      "v1",
      content,
      wanted.join("\n"),
      0,
    );
    const first = read(
      recoveryRead,
      content,
      "v1",
      2048 + 2 + 40 * (lines[40].length + 2),
    );
    expect(first.readRecovery.action).toBe("edit-anchor-refresh");
    expect(first.range.endLine).toBeLessThan(120);
    const tail = first.nextRead;
    expect(tail).toMatchObject({
      offset: first.range.endLine + 1,
      limit: 120 - first.range.endLine,
      fileVersion: "v1",
    });
    expect(guard.canRecoverEdit(file, tail)).toBe(false);
    guard.observeVisibleMessages([
      { role: "tool", content: { ...first, content: "changed" } },
    ]);
    expect(guard.canRecoverEdit(file, tail)).toBe(false);
    guard.observeVisibleMessages([{ role: "tool", content: first }]);
    expect(guard.hasLiteralEditRecovery).toBe(true);
    expect(guard.canRecoverEdit(file, recoveryRead)).toBe(false);
    expect(guard.canRecoverEdit(file, { ...tail, limit: tail.limit + 1 })).toBe(
      false,
    );
    expect(guard.canRecoverEdit(file, { ...tail, fileVersion: "v2" })).toBe(
      false,
    );
    expect(guard.continuationReads(file, tail)).toContainEqual(tail);
    const last = read(tail, content);
    expect(last.readRecovery.action).toBe("edit-anchor-refresh");
    expect(last.range.endLine).toBe(120);
    expect(last.content).toContain(lines[119]);
    expect(guard.canRecoverEdit(file, tail)).toBe(false);
  });

  it("uses only consistent, unique context on a long saved revision", () => {
    const { guard, read } = fixture({ maxChars: 16000 });
    const path = "/work/report.md";
    const lines = Array.from({ length: 128 }, (_, i) => "// line " + (i + 1));
    lines[53] = "    deliveryQuantity: actual,";
    lines[92] = "    await checkValue(";
    lines[93] = "      currentItem,";
    const content = lines.join("\n");
    const field = "deliveryQuantity: previous,";
    const block = ["// renamed", lines[92], lines[93]].join("\n");
    const offer = (old, text = content) =>
      guard.literalEditRecovery(path, "v1", text, old, 0);
    expect(offer(field)).toEqual({});
    guard.invalidateFile(path, undefined, { version: "v1" });
    expect(offer(field, content + "\n  deliveryQuantity: other,")).toEqual({});
    expect(offer("Quantity: previous,")).toEqual({});
    expect(offer("short: previous,")).toEqual({});
    expect(offer("...........\nmissing")).toEqual({});
    expect(offer(lines[53] + "\n" + lines[92])).toEqual({});
    expect(offer("x".repeat(8193))).toEqual({});
    const result = offer(field);
    expect(result).toMatchObject({
      contextLine: 54,
      recoveryRead: { offset: 44, limit: 80, fileVersion: "v1" },
    });
    expect(offer(field)).toEqual(result);
    expect(offer(block)).toEqual({});
    expect(guard.canRecoverEdit(path, result.recoveryRead)).toBe(true);
    expect(read(result.recoveryRead, content).readRecovery.action).toBe(
      "edit-anchor-refresh",
    );
    expect(offer(field)).toEqual({});
    guard.invalidateFile(path, undefined, { version: "v1" });
    expect(offer(block)).toMatchObject({
      contextLine: 93,
      recoveryRead: { offset: 83, limit: 80 },
    });
  });

  it("admits a small missing detail during task recovery but bounds the allowance", () => {
    const { guard, batch } = fixture();
    const content = "one\ntwo\nthree\nfour";
    batch({}, content);
    const file = "/work/report.md";
    expect(guard.hasRecoveryReads).toBe(true);
    expect(guard.canContinue(file, { offset: 1, limit: 2 })).toBe(true);
    expect(guard.canContinue(file, {})).toBe(false);
    expect(guard.canContinue(file, { offset: 1, limit: 200 })).toBe(false);
    for (let limit = 1; limit <= 3; limit++)
      batch({ offset: 1, limit }, content);
    expect(guard.canContinue(file, { offset: 2, limit: 1 })).toBe(false);
  });
  it.each([
    { lines: 117, limit: 58, end: 58, maxChars: 20000 },
    { lines: 241, limit: 80, end: 57, maxChars: 2048 + 2 + 57 * 52 },
  ])(
    "keeps a restored page within its authorized range after lines 1–$end",
    ({ lines, limit, end, maxChars }) => {
      const { guard, read } = fixture({ maxChars: 20000 });
      const source = Array(lines).fill("x".repeat(50)).join("\n");
      const file = "/work/report.md";
      const show = (page) => {
        guard.observeVisibleMessages([{ role: "tool", content: page }]);
        guard.observeVisibleMessages([]);
      };
      guard.observeVisibleMessages([]);
      const args = { offset: 1, limit, encoding: "utf8" };
      show(read({ ...args, limit: lines }, source));
      show(read({ offset: 60, limit: 24 }, source));
      show(read({ offset: 84, limit: 24 }, source));

      const restored = read(args, source, "v1", maxChars);
      const next = { ...args, path: file, offset: end + 1, fileVersion: "v1" };
      expect(restored).toMatchObject({
        range: { startLine: 1, endLine: end },
        readRecovery: { action: "context-restore" },
        readProgress: { newContent: false },
      });
      expect(guard.canContinue(file, next)).toBe(false);
      if (end < limit) {
        expect(restored.nextRead).toMatchObject({
          ...next,
          limit: limit - end,
        });
        expect(restored.readProgress.nextReadPaused).toBeUndefined();
        guard.observeVisibleMessages([{ role: "tool", content: restored }]);
        expect(guard.canFollowVisiblePage(file, restored.nextRead)).toBe(true);
        const tail = read(restored.nextRead, source);
        expect(tail.range).toMatchObject({
          startLine: end + 1,
          endLine: limit,
        });
        expect(guard.canFollowVisiblePage(file, restored.nextRead)).toBe(false);
        show(tail);
      } else {
        expect(restored.nextRead).toMatchObject(next);
        expect(restored.readProgress.nextReadPaused).toBe(true);
        expect(restored.hint).toContain("paused during recovery");
        show(restored);
      }
      expect(guard.canContinue(file, next)).toBe(false);

      const fresh = read(args, source, "v2", maxChars);
      expect(fresh.nextRead).toMatchObject({ ...next, fileVersion: "v2" });
      expect(fresh.readProgress.nextReadPaused).toBeUndefined();
      show(fresh);
      expect(guard.canContinue(file, fresh.nextRead)).toBe(true);
    },
  );

  it("keeps the cursor for an independent review after full delivery", () => {
    const { guard, read } = fixture({ maxChars: 20000 });
    const show = (page) => {
      guard.observeVisibleMessages([{ role: "tool", content: page }]);
      guard.observeVisibleMessages([]);
    };
    guard.observeVisibleMessages([]);
    show(read());
    show(read({ offset: 25, limit: 5 }));
    show(read({ offset: 31, limit: 5 }));
    const restored = read({ offset: 1, limit: 5, encoding: "utf8" });
    expect(restored.nextRead).toMatchObject({ offset: 6, limit: 5 });
    expect(guard.canContinue(restored.path, restored.nextRead)).toBe(true);
    expect(restored.readProgress.nextReadPaused).toBeUndefined();
  });

  it("admits a bounded target section in a new file during task recovery", () => {
    const guard = new ReadFileLoopGuard();
    const file = "/work/referenced-implementation.md";
    expect(guard.canContinue(file, { offset: 1, limit: 80 })).toBe(true);
    expect(guard.canContinue(file, { offset: 40, limit: 12 })).toBe(true);
    expect(guard.canContinue(file, {})).toBe(false);
    expect(guard.canContinue(file, { offset: 1, limit: 81 })).toBe(false);
    expect(guard.canContinue(file, { offset: 0, limit: 20 })).toBe(false);
  });
  it("varying a covered range does not reset duplicate recovery", () => {
    const { guard, batch } = fixture();
    const content = "one\ntwo\nthree\nfour\nfive";
    batch({}, content);
    for (let limit = 1; limit <= 4; limit++)
      batch({ offset: 1, limit }, content);
    expect(guard.repeatedBatches).toBe(4);
    expect(guard.takeRecoveryTurn()).toBe(true);
  });

  it("does not turn a synthetic one-turn pause into another duplicate batch", () => {
    const { guard, batch } = fixture();
    batch({}, "small");
    batch({}, "small");
    batch({}, "small");
    expect(guard.takeRecoveryTurn()).toBe(true);

    guard.startBatch();
    guard.record("read_file", {
      code: "CC_TOOL_RECOVERY_PAUSED",
      error: "paused",
    });
    guard.finishBatch();

    expect(guard.repeatedBatches).toBe(2);
    expect(guard.takeRecoveryTurn()).toBe(false);
    expect(guard.stalled).toBe(false);
  });
  it.each(["todo_write", "spawn_sub_agent", "notify", "tool_search"])(
    "%s cannot erase repeated reads or reopen targeted reread allowances",
    (tool) => {
      const { guard, batch } = fixture();
      batch({}, "small");
      for (let i = 0; i < 6; i++) {
        batch({}, "small");
        guard.startBatch();
        guard.record(tool, { success: true });
        guard.finishBatch();
      }
      expect(guard.repeatedBatches).toBe(6);
      expect(guard.stalled).toBe(true);
    },
  );

  it("failed and already-applied edits do not clear a read loop", () => {
    const { guard, batch } = fixture();
    batch({}, "small");
    batch({}, "small");
    for (const result of [
      { success: false },
      { success: true, alreadyApplied: true },
      { success: true, changed: false },
    ]) {
      guard.startBatch();
      guard.record("edit_file", result);
      guard.finishBatch();
      expect(guard.repeatedBatches).toBe(1);
    }
  });

  it("detects repeated large dumps across code/shell and timing changes", () => {
    const guard = new ReadFileLoopGuard();
    const output = "same document\n".repeat(1000);
    const batch = (tool, result) => {
      guard.startBatch();
      guard.record(tool, result);
      guard.finishBatch();
    };
    batch("run_code", { output });
    for (let i = 0; i < 6; i++) {
      batch(i % 2 ? "run_shell" : "run_code", { output, duration: `${i}ms` });
      batch("search_files", { matches: [] });
    }
    expect(guard.stalled).toBe(true);
    expect(guard.recoveryHint).toMatch(/filter\/count/i);
    expect(guard.takeRecoveryTurn()).toBe(true);
    batch("run_code", { output: output + "new section" });
    expect(guard.stalled).toBe(false);
    batch("write_file", { success: true });
    batch("run_code", { output });
    expect(guard.repeatedBatches).toBe(0);
    expect(guard.largeOutputs.size).toBe(1);
  });

  it("detects repeated large background output exposed as stdout", () => {
    const guard = new ReadFileLoopGuard();
    const output = "same background document\n".repeat(1000);
    for (let i = 0; i < 7; i++) {
      guard.startBatch();
      guard.record("check_shell", { stdout: output });
      guard.finishBatch();
    }
    expect(guard.stalled).toBe(true);
    expect(guard.recoveryHint).toMatch(/filter\/count/i);
  });

  it("does not penalize small computed summaries or distinct large pages", () => {
    const guard = new ReadFileLoopGuard();
    for (let i = 0; i < 70; i++) {
      guard.startBatch();
      guard.record("run_code", { output: `page ${i}: ${"x".repeat(9000)}` });
      guard.finishBatch();
    }
    expect(guard.largeOutputs.size).toBe(64);
    for (let i = 0; i < 8; i++) {
      guard.startBatch();
      guard.record("run_code", { output: "6 remaining" });
      guard.finishBatch();
    }
    expect(guard.stalled).toBe(false);
  });

  it("automatically reaches EOF for identical broad requests without repeated content", () => {
    const { guard, batch } = fixture();
    let end = 0;
    let pages = 0;
    while (end < document.length) {
      const result = batch({});
      expect(result.readSpan.start).toBe(end);
      expect(result.readSpan.end).toBeGreaterThan(end);
      end = result.readSpan.end;
      expect(++pages).toBeLessThan(15);
    }
    const eof = batch({});
    expect(eof).toMatchObject({
      alreadyRead: true,
      reachedEnd: true,
      readRecovery: { action: "use-findings" },
    });
    expect(eof.content).toBeUndefined();
    expect(guard.stalled).toBe(false);
  });

  it("allows distinct targeted reviews without substituting an unrelated unread range", () => {
    const { batch } = fixture();
    const first = batch({ offset: 1, limit: 5 });
    expect(batch({ offset: 1, limit: 5 }).content).toBe(first.content);
    // A different already-covered window may be needed for an edit.
    batch({ offset: 2, limit: 2 });
    expect(batch({ offset: 3, limit: 1 }).readRecovery.action).toBe(
      "targeted-review",
    );
    const resumed = batch({ offset: 2, limit: 2 });
    expect(resumed.readRecovery.action).toBe("use-findings");
    expect(resumed.range).toMatchObject({ startLine: 2, endLine: 3 });
    expect(resumed.reachedEnd).toBe(false);
    expect(resumed.contentOmitted).toBe(true);
    // The fixed 80-line hint would be truncated and cannot honor this range.
    expect(resumed.recoveryRead).toBeUndefined();
    expect(resumed.hint).toContain("search_files");
  });

  it("honors a complete explicit 240-line range after another section was read", () => {
    const { batch } = fixture({ maxChars: 8000 });
    const source = Array.from({ length: 1200 }, (_, i) => `${i + 1}`).join(
      "\n",
    );
    const first = batch({ offset: 1, limit: 240 }, source);
    const next = batch({ offset: 200, limit: 240 }, source);
    expect(first.range).toMatchObject({ startLine: 1, endLine: 240 });
    expect(next.range).toMatchObject({ startLine: 200, endLine: 439 });
    expect(next.content).toBe(source.split("\n").slice(199, 439).join("\n"));
    expect(next.readRecovery?.action).not.toBe("continued");
  });

  it("does not mistake tail coverage for a full read and fills the missing prefix", () => {
    const { guard, batch } = fixture();
    batch({ offset: 40, limit: 1 });
    expect(guard.progressHint).toContain('"reachedEnd":false');
    expect(guard.progressHint).toContain('"nextRead":null');
    expect(guard.progressHint).not.toMatch(/use (?:the supplied )?nextRead/i);
    const prefix = batch({});
    expect(prefix.readSpan.start).toBe(0);
    expect(guard.progressHint).toContain('"reachedEnd":false');
    const next = batch({});
    expect(next.readSpan.start).toBe(prefix.readSpan.end);

    const { guard: prefixGuard, read: readPrefix } = fixture();
    expect(readPrefix({ offset: 1, limit: 5 }).nextRead.offset).toBe(6);
    expect(prefixGuard.progressHint).toContain("Use the supplied nextRead");
  });

  it("keeps notebook/raw and hashed renderings independent and resets after edits", () => {
    const { batch } = fixture();
    const first = batch({});
    expect(batch({ raw: true }).readSpan.start).toBe(0);
    expect(batch({ hashed: true }).readSpan.start).toBe(0);
    const edited = batch({}, "changed\n" + document, "v2");
    expect(edited.readSpan.start).toBe(0);
    expect(edited.content).toContain("changed");
    expect(edited.readProgress.newContent).toBe(true);
    expect(first.fileVersion).not.toBe(edited.fileVersion);
  });

  it("keeps long-line column progress and Unicode intact", () => {
    const { batch } = fixture();
    const content = "汉😀字".repeat(1000);
    let restored = "";
    while (restored.length < content.length) {
      const page = batch({}, content);
      expect(page.readSpan.start).toBe(restored.length);
      restored += page.content;
    }
    expect(restored).toBe(content);
    expect(batch({}, content).reachedEnd).toBe(true);
  });

  it("discovery cannot clear stalled reading; successful work can", () => {
    const { guard, batch } = fixture();
    batch({}, "small");
    batch({}, "small", "v1", true);
    guard.startBatch();
    guard.record("search_files", { matches: [] });
    guard.finishBatch();
    expect(guard.repeatedBatches).toBe(1);
    for (let i = 0; i < 5; i++) batch({}, "small", "v1", true);
    expect(guard.stalled).toBe(true);
    guard.startBatch();
    guard.record("write_file", { success: true });
    guard.record("read_file", { readProgress: { newContent: false } });
    guard.finishBatch();
    expect(guard.stalled).toBe(false);
  });

  it("bounds navigation excerpts and samples markers from the file tail", () => {
    const content = Array.from(
      { length: 300 },
      (_, i) => `# Heading ${i}\n- [ ] TODO ${i}: ${"detail ".repeat(60)}`,
    ).join("\n");
    const outline = buildReadFileOutline(content);
    expect(JSON.stringify(outline).length).toBeLessThanOrEqual(6000);
    expect(outline.totalMarkers).toBe(300);
    expect(outline.markers.at(-1).text).toContain("TODO 299");
    const page = buildReadFilePage(
      content,
      { path: "notes.md" },
      { filePath: "/notes.md", fileVersion: "v1", maxChars: 50000, outline },
    );
    expect(JSON.stringify(page).length).toBeLessThan(50000);
  });
});

it("retains a delivered interface under the two page limit until invalidated", () => {
  const content = "router.notifyStart();\nhelper.second();\nhelper.third();";
  const info = {
    filePath: "/work/file.mjs",
    fileVersion: "v1",
    maxChars: 2600,
  };
  for (const retainInterface of [true, false]) {
    const guard = new ReadFileLoopGuard({ retainInterface });
    for (const offset of [1, 2, 3])
      guard.read({ path: info.filePath, offset, limit: 1 }, info, (opts) =>
        buildReadFilePage(content, opts, info),
      );
    expect(guard.findingsHint.includes("notifyStart")).toBe(retainInterface);
    expect(guard.findingsHint).toContain("third");
    guard.invalidateFile(info.filePath);
    expect(guard.findingsHint).toBeNull();
  }
});

it("keeps only delivered interface lines after eviction and drops them on invalidation", () => {
  const guard = new ReadFileLoopGuard({ retainInterface: true });
  const info = {
    filePath: "/work/policy.js",
    fileVersion: "v1",
    maxChars: 2600,
  };
  const content =
    "  code: 'boundary-value',\n" + "// filler\n".repeat(200) + "// final";
  guard.observeVisibleMessages([]);
  const read = (offset) =>
    guard.read({ path: info.filePath, offset, limit: 1 }, info, (opts) =>
      buildReadFilePage(content, opts, info),
    );
  const page = read(1);
  guard.observeVisibleMessages([
    {
      role: "tool",
      tool_call_id: "read",
      content: JSON.stringify({
        ...page,
        path: info.filePath,
        fileVersion: "v1",
      }),
    },
  ]);
  for (const offset of [2, 3, 4]) read(offset);
  guard.observeVisibleMessages([]);
  expect(guard.findingsHint).toContain("boundary-value");
  guard.invalidateFile(info.filePath);
  expect(guard.findingsHint).toBeNull();
  read(1);
  guard.observeVisibleMessages([]);
  for (const offset of [2, 3, 4]) read(offset);
  expect(guard.findingsHint || "").not.toContain("boundary-value");
});
