import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

const prompt =
  "Check the encoded files. Test the overwrite guard on unicode.txt, then continue reading source.txt after several log pages.";
const marker = "[File read progress]\n";
const answer = (content) => ({ role: "assistant", content });

export function createHostFixture(workspace, mode) {
  if (mode === "--continuation-101")
    return createReadProgressFixture(workspace);
  if (mode === "--write-visibility")
    return createWriteVisibilityFixture(workspace);
  if (mode === "--directory-search")
    return createDirectorySearchFixture(workspace);
  if (mode === "--search-compaction")
    return createSearchCompactionFixture(workspace);
  if (mode === "--single-read") return createSingleReadFixture(workspace);
  if (mode === "--overlap-read") return createOverlapReadFixture(workspace);
  if (mode === "--bounded-reread") return createBoundedRereadFixture(workspace);
  if (mode === "--search-recovery")
    return createSearchRecoveryFixture(workspace);
  assert.equal(mode, undefined, "unknown file-continuation scenario");
  return createFileContinuationFixture(workspace);
}

// Only a compacted, versioned cursor may supply the second read. The CLI,
// VS Code extension host and Java bridge all use this loopback scenario.
export function createReadProgressFixture(workspace) {
  const path = "source.txt";
  const lines = Array.from(
    { length: 205 },
    (_, i) => "row " + (i + 1) + " " + "value ".repeat(26),
  );
  writeFileSync(
    join(workspace, path),
    lines.join("\n") + "\n" + "x".repeat(9 * 1024 * 1024),
    { flag: "wx" },
  );
  writeFileSync(
    join(workspace, "pressure.log"),
    Array.from({ length: 16 }, (_, i) => i + " " + "sample ".repeat(2400)).join(
      "\n",
    ),
    { flag: "wx" },
  );
  mkdirSync(join(workspace, "input"));
  writeFileSync(
    join(workspace, "input", "test.txt"),
    "const needle = true;\n",
    { encoding: "utf16le", flag: "wx" },
  );
  writeFileSync(
    join(workspace, "seam.txt"),
    "a".repeat(65535) + "---" + "b".repeat(5000),
    { flag: "wx" },
  );
  let pending, cursor, offset, rejected, skipped, seam;
  let pages = 0;
  const terminal = "Read progress confirmed.";
  const call = (id, name, args) => {
    pending = id;
    return {
      ...answer(""),
      tool_calls: [
        {
          id,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        },
      ],
    };
  };
  const diagnostics = () => ({
    pending,
    pages,
    offset,
    rejected,
    skipped,
    seam,
  });
  return serveCustom({
    prompt:
      "Read the first 100 lines of source.txt, inspect the logs and resume reading. Check the search results and file version.",
    terminal,
    minCompactions: 1,
    diagnostics,
    decide({ messages, tools }) {
      if (!tools?.length) return answer("Continue reading the source.");
      if (!pending)
        return call("start", "read_file", {
          path,
          offset: 1,
          limit: 100,
          raw: true,
        });
      const response = messages.findLast((m) => m.tool_call_id === pending);
      assert.ok(response, "missing result for " + pending);
      const page = JSON.parse(response.content.split("\n\n[Budget ")[0]);
      if (pending === "start") {
        cursor = page.nextRead;
        assert.equal(page.range.totalLines, undefined);
        assert.equal(cursor.offset, 101);
        assert.ok(cursor.fileVersion);
      }
      if (pending === "resume") {
        offset = page.range.startLine;
        assert.equal(offset, 101);
        assert.equal(page.content, lines.slice(100, 200).join("\n"));
        assert.equal(page.fileVersion, cursor.fileVersion);
        writeFileSync(join(workspace, path), "changed");
        return call("stale", "read_file", cursor);
      }
      if (pending === "stale") {
        rejected = page.code;
        assert.equal(rejected, "CC_READ_FILE_VERSION_CHANGED");
        return call("directory", "search_files", {
          directory: "input",
          content_search: true,
          pattern: "needle",
        });
      }
      if (pending === "directory") {
        skipped = page.undecodableFiles;
        assert.equal(page.code, "ERR_SEARCH_INCOMPLETE");
        assert.equal(skipped, 1);
        return call("encoding", "search_files", {
          path: "input/test.txt",
          encoding: "utf16le",
          pattern: "needle",
        });
      }
      if (pending === "encoding") {
        assert.equal(page.matches.length, 1);
        return call("seam", "search_files", {
          path: "seam.txt",
          pattern: "--",
        });
      }
      if (pending === "seam") {
        seam = page.matches.map((hit) => hit.offset);
        assert.deepEqual(seam, [65535]);
        return answer(terminal);
      }
      const retained = messages
        .filter((m) => m.role === "assistant" && m.content?.includes(marker))
        .flatMap((m) =>
          m.content
            .split(marker)
            .slice(1)
            .flatMap((part) => JSON.parse(part.split("\n")[0])),
        )
        .find((entry) => entry.path.endsWith(path));
      if (retained && !messages.some((m) => m.tool_call_id === "start")) {
        assert.deepEqual(retained.nextRead, cursor);
        return call("resume", "read_file", retained.nextRead);
      }
      assert.ok(pages < 16, "missing cursor after compaction");
      return call("pressure-" + ++pages, "read_file", {
        path: "pressure.log",
        offset: pages,
        limit: 1,
        raw: true,
      });
    },
    verify() {
      assert.equal(pending, "seam");
      assert.deepEqual(seam, [65535]);
      return diagnostics();
    },
  });
}

// Replay 49794788830 / 17005946193 with synthetic lines. The write succeeded,
// but the next provider request still marked the superseded 72 lines as read.
export function createWriteVisibilityFixture(workspace) {
  const draft = "draft.txt";
  const other = "notes.txt";
  const lines = (n, label) =>
    Array.from({ length: n }, (_, i) => label + " " + i).join("\n");
  const updated = lines(59, "updated");
  writeFileSync(join(workspace, draft), lines(72, "draft"), { flag: "wx" });
  writeFileSync(join(workspace, other), "first\nsecond", { flag: "wx" });
  const call = (id, name, args) => ({
    id,
    type: "function",
    function: { name, arguments: JSON.stringify(args) },
  });
  const batch = (...tool_calls) => ({ ...answer(""), tool_calls });
  const terminal = "Read context checked.";
  let turn = 0;
  const checks = [];
  return serveCustom({
    prompt:
      "Check the draft and notes. Replace the draft and verify its contents.",
    terminal,
    minCompactions: 0,
    diagnostics: () => ({ turn, checks }),
    decide({ messages, tools }) {
      const system = messages
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n");
      const names = tools.map((t) => t.function.name).sort();
      assert.deepEqual(names, ["read_file", "search_files", "write_file"]);
      // Verify the request, including turns after a mutation. The runtime
      // must not recommend tools excluded by the selected tool set.
      const unoffered =
        system.match(
          /\b(?:run_code|run_shell|check_shell|delete_file|move_file|web_search|web_fetch|code_intelligence|spawn_sub_agent|run_skill|list_skills)\b/g,
        ) ?? [];
      checks.push({
        unoffered: [...new Set(unoffered)],
        hasRead: system.includes("read_file"),
      });
      const result = (id) =>
        JSON.parse(
          messages
            .findLast((m) => m.tool_call_id === id)
            .content.split("\n\n[Budget ")[0],
        );
      const checkContext = (page, expected) => {
        if (expected !== null) assert.equal(page.range.totalLines, expected);
        const retained = page.retainedReadContext.filter(
          (t) =>
            t.startsWith("[Current run file read progress") ||
            t.startsWith("[File excerpts retained across compaction"),
        );
        assert.equal(retained.length, 2);
        for (const part of retained) {
          const entries = JSON.parse(part.split("\n")[1]);
          assert.ok(entries.some((row) => row.path.endsWith(other)));
          const entry = entries.find((row) => row.path.endsWith(draft));
          assert.equal(Boolean(entry), expected !== null);
          // The first read of the new version has no confirmed cursor yet.
          if (entry?.lastReadRange)
            assert.equal(entry.lastReadRange.totalLines, expected);
        }
      };
      switch (++turn) {
        case 1:
          return batch(
            call("initial", "read_file", { path: draft, offset: 1, limit: 44 }),
            call("notes", "read_file", { path: other, offset: 1, limit: 1 }),
          );
        case 2:
          return batch(
            call("tail", "read_file", { path: draft, offset: 35, limit: 50 }),
          );
        case 3:
          checkContext(result("tail"), 72);
          return batch(
            call("write", "write_file", { path: draft, content: updated }),
          );
        case 4:
          assert.equal(result("write").success, true);
          assert.equal(readFileSync(join(workspace, draft), "utf8"), updated);
          checkContext(result("write"), null);
          return batch(
            call("saved", "read_file", { path: draft, offset: 1, limit: 100 }),
          );
        case 5:
          checkContext(result("saved"), 59);
          assert.equal(result("saved").content, updated);
          return answer(terminal);
        default:
          throw Error("unexpected extra request");
      }
    },
    verify() {
      assert.equal(turn, 5);
      for (const check of checks)
        assert.deepEqual(check, { unoffered: [], hasRead: true });
      return { verifiedRequests: turn, savedLines: 59 };
    },
  });
}

// 49742816226 / 16977310025, event 233. Windows split the literal phrase
// into two alternatives and filled the result with unrelated functions.
export async function createDirectorySearchFixture(workspace) {
  const query = {
    directory: "packages",
    content_search: true,
    pattern: "function normalizeContextItem",
    maxMatches: 8,
  };
  const root = join(workspace, query.directory);
  mkdirSync(root);
  const write = (name, text) =>
    writeFileSync(join(root, name), text + "\n", { flag: "wx" });
  for (let i = 0; i < 21; i++)
    write("noise-" + i + ".js", "export function unrelated" + i + "() {}");
  write("split.js", "export function\nnormalizeContextItem() {}");
  write("suffix.js", "export function expandContextItemExtra() {}");
  const targets = Array.from({ length: 10 }, (_, i) => "target-" + i + ".js");
  for (const name of targets)
    write(
      name,
      "export function normalizeContextItem() {}\n// function normalizeContextItem()",
    );
  write("variant.js", "export function expandContextItem() {}");

  const terminal = "Directory search complete.";
  let pending;
  const search = (id, args) => {
    pending = id;
    return {
      ...answer(""),
      tool_calls: [
        {
          id,
          type: "function",
          function: { name: "search_files", arguments: JSON.stringify(args) },
        },
      ],
    };
  };
  const pages = [];
  const diagnostics = () =>
    pages.map(({ matches, hasMore, nextOffset, code }) => ({
      count: matches?.length,
      unrelated: matches?.filter((hit) => String(hit).includes("noise-"))
        .length,
      first: matches?.[0],
      hasMore,
      nextOffset,
      code,
    }));
  return serveCustom({
    prompt:
      "Search packages for the complete function declarations and check all pages.",
    terminal,
    minCompactions: 0,
    diagnostics,
    decide({ messages }) {
      if (!pending) return search("phrase", query);
      const rows = messages.filter(
        (m) => m.role === "tool" && m.tool_call_id === pending,
      );
      assert.equal(rows.length, 1, pending);
      const page = JSON.parse(rows[0].content.split("\n\n[Budget ")[0]);
      pages.push(page);
      if (pending === "phrase" && page.hasMore)
        return search("continuation", { ...query, offset: page.nextOffset });
      if (pending === "regex") return answer(terminal);
      return search("regex", {
        ...query,
        regex: true,
        pattern:
          "function normalizeContextItem\\(|function expandContextItem\\(",
        maxMatches: 20,
      });
    },
    verify() {
      const [first, second, regex] = pages;
      const names = (page) => {
        assert.equal(page.error, undefined);
        assert.ok(Array.isArray(page.matches), JSON.stringify(diagnostics()));
        return page.matches.map((hit) => {
          assert.equal(typeof hit, "string");
          // Some backends include the line number and text, others only the path.
          const match = hit.match(/^(.+\.js)(?::(\d+):.*)?$/u);
          assert.ok(match, hit);
          if (match[2]) assert.equal(match[2], "1", hit);
          return match[1].split(/[\\/]/).at(-1);
        });
      };
      const firstNames = names(first);
      assert.equal(
        firstNames.length,
        query.maxMatches,
        JSON.stringify(diagnostics()),
      );
      assert.equal(first.hasMore, true);
      assert.ok(Number.isSafeInteger(first.nextOffset) && first.nextOffset > 0);
      assert.equal(pages.length, 3);
      assert.equal(second.hasMore, false);
      assert.deepEqual([...firstNames, ...names(second)].sort(), targets);
      assert.equal(regex.hasMore, false);
      assert.deepEqual(names(regex).sort(), [...targets, "variant.js"]);
      return diagnostics();
    },
  });
}

async function serve(server) {
  server.keepAliveTimeout = 120000;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    baseUrl: "http://127.0.0.1:" + server.address().port,
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

// Regression for 49713412222 / verify-03. The older three tool results could
// survive repeated compactions while the entire newest search batch vanished.
// Check the next HTTP request, since the local tool trace still contained hits.
export async function createSearchCompactionFixture(workspace) {
  const prompt =
    "Find the requested references and check each matching passage.\n" +
    "Read the frozen project notes before reporting progress. "
      .repeat(210)
      .trimEnd();
  // Seed four incomplete file cursors. With searches alone the old build
  // never accumulated the same history and all subsequent requests passed.
  const rounds = 10;
  const batchSize = (round) => [4, 5, 6][round % 3];
  const batches = Array.from({ length: rounds }, (_, round) =>
    Array.from({ length: batchSize(round) }, (_, index) => {
      const key = `r${round}-lane${index}`;
      const path = "evidence-" + index + ".txt";
      return {
        id: "call_" + key,
        type: "function",
        function: {
          name: round ? "search_files" : "read_file",
          arguments: JSON.stringify(
            round
              ? { path, pattern: "target-" + key, contextChars: 1200 }
              : { path, offset: 1, limit: 1, raw: true },
          ),
        },
      };
    }),
  );
  for (let index = 0; index < 6; index++) {
    const lines = batches.map((_, round) => {
      const key = `r${round}-lane${index}`;
      const detail = "context ".repeat(170);
      return `${detail}target-${key} value-${key} ${detail}`;
    });
    writeFileSync(
      join(workspace, "evidence-" + index + ".txt"),
      lines.join("\n"),
      {
        flag: "wx",
      },
    );
  }
  let turn = 0;
  let confirmed = 0;
  let lastRequest;
  const decide = ({ messages, tools, max_tokens }) => {
    if (!tools?.length) return answer("Continue checking the references.");
    assert.equal(max_tokens, 10240);
    if (turn > 0) {
      const expected = batches[turn - 1];
      const required = expected.map((call) => call.id);
      const calls = messages.findLast((m) => m.tool_calls?.length)?.tool_calls;
      const results = messages.filter((m) => m.role === "tool");
      lastRequest = {
        turn,
        required,
        received: results.map((m) => m.tool_call_id),
        resultBytes: results.reduce(
          (total, m) => total + Buffer.byteLength(m.content),
          0,
        ),
      };
      assert.deepEqual(
        calls?.map((call) => call.id),
        required,
        JSON.stringify(lastRequest),
      );
      for (const { id, function: fn } of expected) {
        const matching = results.filter((m) => m.tool_call_id === id);
        assert.equal(matching.length, 1, id);
        const page = JSON.parse(matching[0].content.split("\n\n[Budget ")[0]);
        const proof = "value-" + id.slice(5);
        if (fn.name === "read_file") {
          assert.equal(page.nextRead?.offset, 2, id);
          assert.ok(page.content.includes(proof), id);
          confirmed++;
          continue;
        }
        const { pattern } = JSON.parse(fn.arguments);
        assert.equal(page.matches?.length, 1, id);
        assert.equal(page.matches[0].text, pattern, id);
        assert.ok(page.matches[0].context.includes(proof), id);
        confirmed++;
      }
    }
    if (turn === rounds) return answer("Search complete.");
    return { ...answer(""), tool_calls: batches[turn++] };
  };
  return serveCustom({
    prompt,
    terminal: "Search complete.",
    decide,
    diagnostics: () => lastRequest,
    verify() {
      assert.equal(
        confirmed,
        batches.flat().length,
        JSON.stringify(lastRequest),
      );
      return { rounds, confirmed, promptBytes: Buffer.byteLength(prompt) };
    },
  });
}

// 49790283330 / 16997662409. A repeated short read triggered a long
// continuation. Compaction dropped the entire successful tool response.
export async function createSingleReadFixture(workspace) {
  const path = "catalog.js";
  const lines = [
    ...Array.from(
      { length: 60 },
      (_, i) => `const entry${i} = "chapter ${i} — 示例 📖";`,
    ),
    'withEntries("catalog", () => {',
    '  start("ready");',
    ...Array.from({ length: 259 }, (_, i) => [
      "  record([",
      `    "chapter ${i} — 示例 📖",`,
      `    "detail ${i} — ${"notes 📚 ".repeat(9)}",`,
      "  ]);",
    ]).flat(),
    '  finish("done");',
    "});",
  ];
  return readPageScenario(workspace, path, lines, [
    { offset: 1, limit: 60 },
    { offset: 0, limit: 55 },
  ]);
}

// The overlap is with the second range. A gap after the first range must not
// redirect continuation to line 145, outside the requested section.
export async function createOverlapReadFixture(workspace) {
  const lines = Array.from({ length: 505 }, (_, i) =>
    i < 356 ? `row ${i + 1}` : `row ${i + 1} ${"示例 📚 ".repeat(37)}`,
  );
  return readPageScenario(workspace, "catalog.txt", lines, [
    { offset: 1, limit: 144 },
    { offset: 300, limit: 57 },
    { offset: 356, limit: 150 },
  ]);
}

// A smaller per-call budget in a batch must not move an explicitly requested
// section to the first unread part of the file (line 1 in this fixture).
export function createBoundedRereadFixture(workspace) {
  const path = "catalog.txt";
  const lines = Array.from(
    { length: 600 },
    (_, i) => `row ${i + 1} ${"catalog entry ".repeat(9)}`,
  );
  writeFileSync(join(workspace, path), lines.join("\n"), { flag: "wx" });
  const notes = ["north", "south", "east", "west"];
  for (const note of notes)
    writeFileSync(join(workspace, note + ".txt"), note, { flag: "wx" });
  const read = (id, path, offset, limit) => ({
    id,
    type: "function",
    function: {
      name: "read_file",
      arguments: JSON.stringify({ path, offset, limit }),
    },
  });
  const terminal = "Section confirmed.";
  let turn = 0;
  let initial;
  let focused;
  return serveCustom({
    prompt:
      "Read catalog rows 300–379. Recheck rows 310–369 alongside the four notes.",
    terminal,
    minCompactions: 0,
    diagnostics: () => ({
      turn,
      initial: initial?.range,
      focused: focused?.range,
    }),
    decide({ messages }) {
      const result = (id) => {
        const hits = messages.filter(
          (m) => m.role === "tool" && m.tool_call_id === id,
        );
        assert.equal(hits.length, 1, "Missing or duplicate result for " + id);
        return JSON.parse(hits[0].content.split("\n\n[Budget ")[0]);
      };
      switch (++turn) {
        case 1:
          return {
            ...answer(""),
            tool_calls: [read("initial", path, 300, 80)],
          };
        case 2:
          initial = result("initial");
          assert.equal(initial.range.startLine, 300);
          assert.equal(initial.range.endLine, 379);
          assert.equal(initial.content, lines.slice(299, 379).join("\n"));
          assert.ok(initial.fileVersion);
          return {
            ...answer(""),
            tool_calls: [
              read("focused", path, 310, 60),
              ...notes.map((note) => read(note, note + ".txt", 1, 1)),
            ],
          };
        case 3: {
          focused = result("focused");
          const { startLine, endLine } = focused.range;
          assert.equal(startLine, 310);
          assert.equal(focused.truncated, true);
          assert.ok(endLine >= startLine && endLine < 369);
          assert.equal(
            focused.content,
            lines.slice(309, endLine).join("\n") + "\n",
          );
          assert.equal(focused.fileVersion, initial.fileVersion);
          assert.equal(focused.readProgress.newContent, false);
          // The built-in result can shed empty host telemetry on the wire.
          // The original result and its paging contract stay intact.
          assert.equal(focused.toolTelemetryRecord.status, "completed");
          assert.equal(
            Object.hasOwn(focused.toolTelemetryRecord, "savedTokens"),
            false,
          );
          assert.equal(focused.nextRead.offset, endLine + 1);
          assert.equal(focused.nextRead.fileVersion, initial.fileVersion);
          for (const note of notes) assert.equal(result(note).content, note);
          return answer(terminal);
        }
        default:
          throw Error("unexpected extra request");
      }
    },
    verify() {
      assert.equal(turn, 3);
      return {
        initial: initial.range,
        focused: focused.range,
        nextOffset: focused.nextRead.offset,
      };
    },
  });
}

function readPageScenario(workspace, path, lines, initialReads) {
  writeFileSync(join(workspace, path), lines.join("\n"), { flag: "wx" });
  let turn = 0;
  let seen = 0;
  let version;
  let lastRequest;
  let continuedAt;
  const terminal = "Catalog complete.";
  const decide = ({ messages, tools, max_tokens }) => {
    if (!tools?.length) return answer("Continue reading the catalog.");
    assert.equal(max_tokens, 10240);
    let args = { path, ...initialReads[turn] };
    if (turn) {
      const id = "call_read_" + turn;
      const results = messages.filter((m) => m.role === "tool");
      lastRequest = { id, seen, received: results.map((m) => m.tool_call_id) };
      const current = results.filter((m) => m.tool_call_id === id);
      assert.equal(current.length, 1, JSON.stringify(lastRequest));
      const page = JSON.parse(current[0].content.split("\n\n[Budget ")[0]);
      version ??= page.fileVersion;
      assert.ok(version);
      assert.equal(page.fileVersion, version);
      if (turn < initialReads.length) {
        const { offset, limit } = initialReads[turn - 1];
        seen = offset - 1;
        assert.equal(page.range.endLine, seen + limit);
      } else if (turn === initialReads.length) {
        assert.equal(page.readRecovery?.action, "continued");
        continuedAt = page.range.startLine;
        assert.ok(page.nextRead, "expected a bounded continuation page");
      }
      assert.equal(page.range.startLine, seen + 1, JSON.stringify(lastRequest));
      assert.ok(page.range.endLine > seen);
      assert.equal(
        page.content.replace(/\n$/, ""),
        lines.slice(seen, page.range.endLine).join("\n"),
      );
      seen = page.range.endLine;
      if (seen === lines.length) {
        assert.equal(page.nextRead, undefined);
        return answer(terminal);
      }
      assert.equal(page.nextRead?.offset, seen + 1);
      assert.equal(page.nextRead.fileVersion, version);
      // After triggering automatic continuation use only the actual cursor.
      if (turn >= initialReads.length) args = page.nextRead;
    }
    return {
      ...answer(""),
      tool_calls: [
        {
          id: "call_read_" + ++turn,
          type: "function",
          function: { name: "read_file", arguments: JSON.stringify(args) },
        },
      ],
    };
  };
  return serveCustom({
    prompt:
      `Read ${path} and check the requested sections.\n` +
      "Retain the original row order and all Unicode text. "
        .repeat(215)
        .trimEnd(),
    terminal,
    // Budgeting can prevent compaction entirely. The assertion is delivery
    // of each new page in the immediate HTTP request, even after eviction.
    minCompactions: 0,
    decide,
    diagnostics: () => lastRequest,
    verify() {
      assert.equal(seen, lines.length);
      assert.ok(turn > initialReads.length);
      return { pages: turn, continuedAt, endLine: seen };
    },
  });
}

// A repeated match is old evidence, but changing the context radius can
// produce a new, valid read cursor. Use only the cursor seen over HTTP.
export async function createSearchRecoveryFixture(workspace) {
  const prompt =
    "Save a draft in draft.txt. Search evidence.txt for needle, compare a narrower excerpt, and follow its exact cursor to confirm the line ending.";
  const path = "evidence.txt";
  const source =
    "a".repeat(512) + "needle" + "b".repeat(200) + " confirmed ending";
  writeFileSync(join(workspace, path), source, { flag: "wx" });
  const draft = "Checking the matching passage.";
  const terminal = "Cursor verified.";
  const call = (id, name, args) => ({
    id,
    type: "function",
    function: { name, arguments: JSON.stringify(args) },
  });
  const batch = (...tool_calls) => ({ ...answer(""), tool_calls });
  const search = (id, contextChars) =>
    batch(call(id, "search_files", { path, pattern: "needle", contextChars }));
  let requests = 0;
  let broad;
  let narrow;
  let denied;
  let recovered;
  const diagnostics = () => ({
    requests,
    broadColumn: broad?.column,
    narrowColumn: narrow?.column,
    denied: denied?.code,
    offeredColumns: denied?.nextReads?.map((cursor) => cursor.column),
    recovery: recovered?.code,
    contentLength: recovered?.content?.length,
  });
  return serveCustom({
    prompt,
    terminal,
    minCompactions: 0,
    diagnostics,
    decide({ messages, tools }) {
      const result = (id) => {
        const rows = messages.filter(
          (m) => m.role === "tool" && m.tool_call_id === id,
        );
        assert.equal(rows.length, 1, id);
        return JSON.parse(rows[0].content.split("\n\n[Budget ")[0]);
      };
      const cursor = (id) => {
        const page = result(id);
        assert.equal(page.matches?.length, 1, id);
        const [match] = page.matches;
        assert.equal(match.text, "needle");
        assert.equal(match.offset, 512);
        assert.ok(!match.context.includes("confirmed ending"));
        assert.ok(match.nextRead?.fileVersion);
        return match.nextRead;
      };
      switch (++requests) {
        case 1:
          // A successful workspace change starts delivery recovery in ordinary
          // CLI and IDE sessions without an evaluation-only policy.
          return batch(
            call("draft", "write_file", { path: "draft.txt", content: draft }),
          );
        case 2:
          assert.equal(result("draft").success, true);
          assert.equal(
            readFileSync(join(workspace, "draft.txt"), "utf8"),
            draft,
          );
          return search("wide", 128);
        case 3:
          broad = cursor("wide");
          assert.equal(broad.column, 385);
          return search("narrow", 32);
        case 4:
          narrow = cursor("narrow");
          assert.deepEqual(narrow, { ...broad, column: broad.column + 96 });
          return search("repeat", 32);
        case 5: {
          assert.deepEqual(cursor("repeat"), narrow);
          const names = tools.map((tool) => tool.function.name);
          assert.ok(
            names.includes("read_file") && !names.includes("search_files"),
          );
          assert.ok(
            messages.some(
              (m) =>
                m.role === "system" &&
                m.content.includes("read_file only accepts an exact cursor"),
            ),
          );
          return batch(
            call("altered", "read_file", {
              ...narrow,
              limit: narrow.limit + 1,
            }),
            call("exact", "read_file", narrow),
          );
        }
        case 6:
          denied = result("altered");
          recovered = result("exact");
          assert.equal(denied.code, "CC_TOOL_RECOVERY_PAUSED");
          assert.equal(denied.content, undefined);
          assert.equal(
            recovered.content,
            source.slice(narrow.column - 1),
            JSON.stringify(diagnostics()),
          );
          assert.equal(recovered.fileVersion, narrow.fileVersion);
          return answer(terminal);
        default:
          assert.fail("unexpected extra recovery request");
      }
    },
    verify() {
      assert.equal(requests, 6);
      return diagnostics();
    },
  });
}

async function serveCustom({ decide, verify, ...scenario }) {
  let failure;
  let sequence = 0;
  const server = createServer(async (request, response) => {
    if (request.url !== "/v1/chat/completions")
      return response.writeHead(404).end();
    let message;
    let body = "";
    let payload;
    try {
      request.setEncoding("utf8");
      for await (const chunk of request) body += chunk;
      payload = JSON.parse(body);
      message = decide(payload);
    } catch (error) {
      failure ??= error;
      message = answer("Fixture stopped.");
    }
    const usage = {
      prompt_tokens: 12000,
      completion_tokens: 200,
      total_tokens: 12200,
    };
    const finish_reason = message.tool_calls ? "tool_calls" : "stop";
    const base = {
      id: "chatcmpl-" + ++sequence,
      model: payload?.model,
      created: 1,
    };
    if (!payload?.stream) {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          ...base,
          choices: [{ index: 0, message, finish_reason }],
          usage,
        }),
      );
      return;
    }
    const delta = {
      ...message,
      tool_calls: message.tool_calls?.map((call, index) => ({
        index,
        ...call,
      })),
    };
    response.setHeader("Content-Type", "text/event-stream");
    const frames = [
      { choices: [{ index: 0, delta, finish_reason: null }] },
      { choices: [{ index: 0, delta: {}, finish_reason }] },
      { choices: [], usage },
    ];
    response.end(
      frames
        .map(
          (frame) =>
            "data: " +
            JSON.stringify({
              ...base,
              object: "chat.completion.chunk",
              ...frame,
            }) +
            "\n\n",
        )
        .join("") + "data: [DONE]\n\n",
    );
  });
  const { baseUrl, close } = await serve(server);
  return {
    ...scenario,
    provider: "custom",
    baseUrl: baseUrl + "/v1",
    close,
    flags: ["--max-output-tokens", "10240"],
    // The native runner uses a plain profile with the work log disabled.
    env: {
      CC_API_KEY: "local-fixture",
      CC_TASK_WORKLOG: "0",
      CHAINLESSCHAIN_EVOLUTION_DEPLOYMENT_DESCRIPTOR: undefined,
      CHAINLESSCHAIN_EVOLUTION_DEPLOYMENT_TRUST_ROOT: undefined,
    },
    verify() {
      if (failure) throw failure;
      return verify();
    },
  };
}

/** Local Ollama endpoint shared by CLI and IDE native stream-JSON journeys. */
export async function createFileContinuationFixture(workspace) {
  const source = join(workspace, "unicode.txt");
  const text = "😀B\r\nneedle 价格\r\nlast";
  const target = join(workspace, "source.txt");
  writeFileSync(source, text, { encoding: "utf16le", flag: "wx" });
  writeFileSync(
    target,
    "\ufeffONE\r\nTWO\r\nTHREE😀\r\nFOUR\r\n" + "z".repeat(4_300_000),
    { encoding: "utf16le", flag: "wx" },
  );
  writeFileSync(
    join(workspace, "pressure.log"),
    Array.from({ length: 26 }, (_, i) => i + " " + "abcd ".repeat(3650)).join(
      "\n",
    ),
    { flag: "wx" },
  );
  // The provider must see the five results together, before it decides
  // what to read next. A saved transcript alone cannot prove that.
  const batch = Array.from({ length: 5 }, (_, index) => {
    const path = "batch-" + index + ".txt";
    writeFileSync(
      join(workspace, path),
      ("batch-" + index + " 😀 " + "sample ".repeat(83) + "\n").repeat(120),
      { flag: "wx" },
    );
    const search = index !== 2;
    return {
      id: "mixed-" + index,
      type: "function",
      function: {
        name: search ? "search_files" : "read_file",
        arguments: JSON.stringify(
          search
            ? {
                path,
                pattern: "batch-" + index,
                maxMatches: 80,
                contextChars: 420,
              }
            : { path, raw: true },
        ),
      },
    };
  });
  let sentBatch = false;
  let mixedResults = 0;
  let turn = 0;
  const received = [];
  let cursor;
  let resumed;
  let pages = 0;
  let lastRequest;
  const query = {
    path: "unicode.txt",
    pattern: "(?=.)",
    regex: true,
    encoding: "utf16le",
    maxMatches: 1,
    contextChars: 0,
  };
  const call = (name, args) => ({
    ...answer(""),
    tool_calls: [
      {
        id: "fixture-" + turn,
        type: "function",
        function: { name, arguments: JSON.stringify(args) },
      },
    ],
  });
  const decide = ({ messages, tools }) => {
    if (!tools?.length) {
      return answer(
        JSON.stringify({
          objective: "Read files",
          constraints: [],
          keyDecisions: [],
          changedFiles: [],
          tests: [],
          unresolvedSideEffects: [],
          checkpoints: [],
          blockers: [],
          nextSteps: ["Resume reading"],
        }),
      );
    }
    if (!sentBatch) {
      sentBatch = true;
      return { ...answer(""), tool_calls: batch };
    }
    if (!turn) {
      const results = messages.filter((m) => m.role === "tool");
      assert.equal(
        results.length,
        batch.length,
        "provider lost a mixed file batch",
      );
      const calls = messages.findLast(
        (m) => m.role === "assistant",
      )?.tool_calls;
      assert.deepEqual(
        calls?.map((c) => c.function.name),
        batch.map((c) => c.function.name),
      );
      assert.equal(new Set(calls.map((c) => c.id)).size, batch.length);
      for (const [index, item] of results.entries()) {
        assert.ok(item.tool_call_id);
        assert.equal(item.tool_call_id, calls[index].id);
        const page = JSON.parse(item.content.split("\n\n[Budget ")[0]);
        assert.equal(
          page.path.split(/[\\/]/).at(-1),
          "batch-" + index + ".txt",
        );
        if (index === 2) {
          assert.ok(page.nextRead.offset > 1);
          assert.match(page.content, /^batch-2 /u);
        } else {
          assert.ok(page.hasMore && page.nextOffset > 0);
          assert.equal(page.matches[0].text, "batch-" + index);
          assert.ok(
            page.matches[0].nextRead.path.endsWith("batch-" + index + ".txt"),
          );
        }
        mixedResults++;
      }
    }
    const last = messages.findLast((m) => m.role === "tool");
    const result = last && JSON.parse(last.content.split("\n\n[Budget ")[0]);
    const retained = messages
      .filter(
        (m) =>
          m.role !== "tool" &&
          typeof m.content === "string" &&
          m.content.includes(marker),
      )
      .flatMap((m) =>
        m.content
          .split(marker)
          .slice(1)
          .flatMap((part) => JSON.parse(part.split("\n")[0])),
      )
      .find((entry) => entry.path.endsWith("source.txt"));
    // IDE sessions enable CC_TASK_WORKLOG. A pressure.log tool result can
    // mention source.txt in retainedReadContext long after its own result
    // was dropped. Check the tool's own file identity, never the whole JSON.
    const sourceMentions = messages
      .filter((m) => m.role === "tool" && m.content?.includes("source.txt"))
      .map((m) => {
        const value = JSON.parse(m.content.split("\n\n[Budget ")[0]);
        return {
          tool: m.name,
          id: m.tool_call_id,
          path: value.path?.split(/[\\/]/).at(-1),
          worklog: value.retainedReadContext?.some((hint) =>
            hint.includes("source.txt"),
          ),
        };
      });
    lastRequest = {
      turn,
      retained: retained?.nextRead?.offset ?? null,
      sourceMentions,
    };
    received.push(result);
    turn++;
    if (turn === 1) {
      for (const name of ["read_file", "search_files"]) {
        const contract = tools.find((tool) => tool.function.name === name)
          .function.parameters;
        assert.ok(contract.properties.encoding.enum.includes("utf16le"));
      }
      return call("search_files", query);
    }
    if (turn === 2)
      return call("search_files", { ...query, offset: result.nextOffset });
    if (turn === 3) return call("read_file", result.matches[0].nextRead);
    if (turn === 4)
      return call("write_file", { path: "unicode.txt", content: "overwrite" });
    if (turn === 5)
      return call("read_file", {
        path: "source.txt",
        raw: true,
        offset: 1,
        limit: 2,
      });
    if (turn === 6) cursor = result?.nextRead;
    if (resumed) return answer("Read complete.");
    // Only the compressed history may supply the next read, after the
    // original tool result has actually left the provider request.
    if (
      retained?.nextRead &&
      pages >= 10 &&
      !sourceMentions.some(({ path }) => path === "source.txt")
    ) {
      resumed = retained.nextRead;
      return call("read_file", retained.nextRead);
    }
    if (pages >= 24) return answer("Missing cursor.");
    return call("read_file", {
      path: "pressure.log",
      offset: ++pages,
      limit: 1,
      raw: true,
    });
  };
  let failure;
  const server = createServer(async (request, response) => {
    if (request.url !== "/api/chat") return response.writeHead(404).end();
    let message;
    try {
      let body = "";
      request.setEncoding("utf8");
      for await (const chunk of request) body += chunk;
      message = decide(JSON.parse(body));
    } catch (error) {
      failure ??= error;
      message = answer("Fixture stopped.");
    }
    response.writeHead(200, {
      "Content-Type": "application/json",
      Connection: "close",
    });
    response.end(
      JSON.stringify({
        message,
        done: true,
        prompt_eval_count: 10,
        eval_count: 2,
      }) + "\n",
    );
  });
  return {
    ...(await serve(server)),
    prompt,
    provider: "ollama",
    terminal: "Read complete.",
    flags: [],
    diagnostics: () => lastRequest,
    verify() {
      if (failure) throw failure;
      assert.equal(received[1].matches[0].offset, 0);
      assert.equal(received[1].nextOffset, 2);
      assert.equal(received[2].matches[0].offset, 2);
      assert.equal(received[3].content, "B\r\nneedle 价格\r\nlast");
      assert.equal(received[4].code, "CC_EDIT_UTF16_READ_ONLY");
      assert.equal(readFileSync(source, "utf16le"), text);
      assert.equal(cursor.offset, 3);
      assert.equal(cursor.encoding, "utf16le");
      assert.match(cursor.fileVersion, /^[0-9a-f]{8}(\.[0-9a-f]{8}){3}$/);
      assert.deepEqual(resumed, cursor, JSON.stringify(lastRequest));
      assert.equal(received.at(-1).content, "THREE😀\r\nFOUR\r");
      return {
        requests: turn + 1,
        mixedResults,
        logPages: pages,
        offsets: [0, 2],
        resumedOffset: resumed.offset,
        writeCode: received[4].code,
      };
    },
  };
}
