import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { EXPLORATION_TOOLS } from "./task-progress-tracker.js";
import { isToolRecoveryPaused } from "./tool-recovery-result.js";
import {
  FILE_IMPORT_LIMITS,
  summarizeDirectExports,
} from "./file-import-diagnostics.js";
import { textFileVersion } from "./text-file-encoding.js";
import { changedReadVersion } from "./read-file-page.js";
import {
  canProjectHostToolExcerpt,
  hostToolOutputIdentity,
  wouldOmitReadFileContent,
} from "./tool-result-preview.js";
import {
  RETAINED_READ_EXCERPTS_HEADER,
  serializeRetainedContext,
} from "./retained-context-preview.js";
const MAX_FILES = 12;
const MAX_UNDELIVERED_READS = 6;
const MAX_DELIVERY_SEARCH_OBSERVATIONS = 256;
const DELIVERY_REUSE_HINT_INTERVAL = 3;
const SEARCH_HINT_LIMIT = 1600;
const READ_PROGRESS_HEADER =
  "[Current run file read progress — survives context compaction]\n";
const DELIVERY_RETRY_LINES = 20;
const DELIVERY_RETRY_MAX_CHARS = 6000;

function lineNumberAt(text, offset) {
  let line = 1;
  for (let i = 0; i < offset; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

// Use exact context only to locate a readback. It never establishes an
// edit match. Limit the work even for large files or failed replacements.
function uniqueEditContextLine(content, oldString) {
  if (oldString.length > 8192) return;
  const lines = oldString.split(/\r?\n/u, 9);
  if (lines.length > 8) return;
  const field =
    lines.length === 1 &&
    /^[ \t]*([a-zA-Z_$][\w$]{7,127}[ \t]*:)/u.exec(oldString);
  let location;
  for (const [index, line] of lines.entries()) {
    const part = field ? field[1] : line;
    if (part.trim().length < 8 || !/[\p{L}\p{N}]/u.test(part)) continue;
    const pos = content.indexOf(part);
    if (pos < 0 || content.indexOf(part, pos + 1) >= 0) continue;
    const start = content.lastIndexOf("\n", pos - 1) + 1;
    if (!/^[ \t]*$/u.test(content.slice(start, pos))) continue;
    const end = pos + part.length;
    if (!field && end < content.length && !/[\r\n]/u.test(content[end]))
      continue;
    const actual = lineNumberAt(content, pos);
    if (location && location.line - location.index !== actual - index) return;
    location ??= { line: actual, index };
  }
  return location?.line;
}

// Locate a complete, unique block whose only differences are leading spaces
// and tabs. The result describes the mismatch without exposing source text.
function uniqueIndentationMismatch(content, oldString) {
  if (content.length > 262144 || oldString.length > 8192) return;
  const wanted = oldString.split("\n");
  const endsAtBoundary = oldString.endsWith("\n");
  if (endsAtBoundary) wanted.pop();
  if (
    wanted.length > 80 ||
    !wanted.some(
      (line) => line.trim().length >= 8 && /[\p{L}\p{N}]/u.test(line),
    )
  )
    return;
  const indentation = (line) => /^[ \t]*/u.exec(line)[0];
  const stripped = (line) => line.slice(indentation(line).length);
  const source = content.split("\n");
  const bodies = wanted.map(stripped);
  let match;
  for (let start = 0; start <= source.length - wanted.length; start++) {
    if (endsAtBoundary && start + wanted.length === source.length) break;
    if (
      !bodies.every((body, index) => stripped(source[start + index]) === body)
    )
      continue;
    if (match) return;
    match = { start };
  }
  if (!match) return;
  const { start } = match;
  const difference = wanted.findIndex(
    (line, index) => line !== source[start + index],
  );
  if (difference < 0) return;
  const describe = (prefix) => {
    const tabs = prefix.replaceAll(" ", "").length;
    const spaces = prefix.length - tabs;
    const spaceCount = `${spaces} space${spaces === 1 ? "" : "s"}`;
    return tabs
      ? `${tabs} tab${tabs === 1 ? "" : "s"}${spaces ? ` and ${spaceCount}` : ""}`
      : spaceCount;
  };
  return {
    line: start + 1,
    lines: wanted.length,
    hint: `Indentation differs at line ${start + difference + 1}: the saved draft has ${describe(indentation(source[start + difference]))}, and the requested text has ${describe(indentation(wanted[difference]))}. Read the current draft and use the exact text before editing.`,
  };
}

function keyFor(filePath, args) {
  return JSON.stringify([
    process.platform === "win32" ? filePath.toLowerCase() : filePath,
    args.hashed === true,
    args.raw === true,
    args.encoding ?? "utf8",
  ]);
}

function cursorKey(filePath, args) {
  return JSON.stringify([
    keyFor(filePath, args),
    args.fileVersion ?? null,
    args.offset,
    args.column ?? 1,
    args.limit,
  ]);
}

function mergeSpan(spans, span) {
  const sorted = [...spans, [span.start, span.end]].sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of sorted) {
    const last = merged.at(-1);
    if (last && interval[0] <= last[1])
      last[1] = Math.max(last[1], interval[1]);
    else merged.push([...interval]);
  }
  return merged;
}

function rereadFingerprint(span, restoring) {
  return (
    (restoring ? "restore:" : "review:") +
    createHash("sha256").update(JSON.stringify(span)).digest("hex")
  );
}

function pageFingerprint(page) {
  const { start, end, total } = page.readSpan;
  return createHash("sha256")
    .update(JSON.stringify([start, end, total]))
    .update(page.content)
    .digest("hex");
}

// Split one authorized readback only at a complete line, within its original
// requested range. Every subsequent page must reduce the remaining allowance.
function clippedReadTail(page, args, fileVersion) {
  if (
    !page.truncated ||
    page.sourceRecovery ||
    page.nextRead?.fileVersion !== fileVersion ||
    (page.nextRead.column ?? 1) !== 1 ||
    page.nextRead.offset !== page.range.endLine + 1 ||
    page.range.startLine !== args.offset ||
    !Number.isSafeInteger(page.range.totalLines)
  )
    return null;
  const last = Math.min(page.range.totalLines, args.offset + args.limit - 1);
  const remaining = last - page.range.endLine;
  if (remaining <= 0 || remaining >= args.limit) return null;
  page.nextRead = { ...page.nextRead, limit: remaining };
  return { cursor: { ...page.nextRead }, fingerprint: pageFingerprint(page) };
}

// Reassemble only exact, simultaneously visible built-in pages. Coverage
// counters, search results, assistant text and retained excerpts cannot prove
// a module's export surface. Never keep a source copy after this observation.
function summarizeVisibleModule(entry, visibleTools) {
  const pages = [];
  for (const [id, digest] of entry.modulePages) {
    const page = visibleTools.get(id);
    if (
      page?.path === entry.summary.path &&
      page.fileVersion === entry.fileVersion &&
      page.encoding === "utf8" &&
      page.hashed === false &&
      !page.contentOmitted &&
      !page.contentTruncated &&
      typeof page.content === "string" &&
      page.content.length <= entry.total &&
      page.content.isWellFormed() &&
      page.readSpan?.total === entry.total &&
      pageFingerprint(page) === digest
    )
      pages.push(page);
  }
  let text = "";
  for (const page of pages.sort(
    (a, b) => a.readSpan.start - b.readSpan.start,
  )) {
    if (page.readSpan.start !== text.length) continue;
    text += page.content;
    // A line-bounded page excludes the separator consumed by its readSpan.
    if (page.readSpan.end === text.length + 1) text += "\n";
    if (page.readSpan.end !== text.length) return null;
    if (text.length === entry.total) return summarizeDirectExports(text);
  }
  return undefined;
}

function boundedSection(offset, limit) {
  return (
    Number.isSafeInteger(offset) &&
    offset > 0 &&
    Number.isSafeInteger(limit) &&
    limit > 0 &&
    limit <= 80
  );
}

// A short file can make every suggested 80-line read identical to an
// already restored page. Probe at most two smaller sections, each usable
// on its own. Only an actual authorized read may spend a review slot.
function smallerRecoveryRead(page, args, entry, readPage, isVisible) {
  const { range, readSpan } = page;
  if (
    entry.rereads.size >= 3 ||
    page.truncated ||
    !range ||
    range.startLine !== args.offset ||
    (range.startColumn ?? 1) !== (args.column ?? 1) ||
    range.endLine - range.startLine >= args.limit ||
    wouldOmitReadFileContent(page)
  )
    return;
  const lines = range.endLine - range.startLine + 1;
  if (lines < 2) return;
  const first = Math.min(80, Math.ceil(lines / 2));
  for (const skip of [0, first]) {
    const request = {
      path: page.path,
      fileVersion: entry.fileVersion,
      encoding: page.encoding ?? args.encoding ?? "utf8",
      offset: range.startLine + skip,
      limit: Math.min(first, lines - skip),
      ...(skip === 0 && args.column ? { column: args.column } : {}),
      ...(args.raw === true ? { raw: true } : {}),
      ...(args.hashed === true ? { hashed: true } : {}),
    };
    const candidate = readPage(request);
    const span = candidate.readSpan;
    // Never split a rejected container or let source recovery expand the
    // proposed section. Both checks run on the original authorized snapshot.
    if (
      !span ||
      candidate.fileVersion !== entry.fileVersion ||
      candidate.encoding !== request.encoding ||
      span.start < readSpan.start ||
      span.end > readSpan.end ||
      span.end <= span.start ||
      candidate.truncated ||
      candidate.range?.startLine !== request.offset ||
      candidate.range.endLine !== request.offset + request.limit - 1 ||
      (candidate.range.startColumn ?? 1) !== (request.column ?? 1) ||
      wouldOmitReadFileContent(candidate)
    )
      return;
    if (
      !isVisible(candidate) &&
      !entry.rereads.has(rereadFingerprint(span, true)) &&
      !entry.rereads.has(rereadFingerprint(span, false))
    )
      return { request, candidate };
  }
}

function independentSection(entry, offset, limit) {
  if (!boundedSection(offset, limit)) return false;
  const endLine = offset + limit - 1;
  if (!Number.isSafeInteger(endLine)) return false;
  // A few overlapping context lines are useful. Require a majority of the
  // requested lines to be outside all earlier focused reads combined.
  const alreadyReviewed = new Set();
  for (const range of entry.rereads.values()) {
    if (!range) continue;
    // A one-column shift, or stepping one line past an earlier review, is not
    // an independently located section. Use the normal cursor for paging.
    if (
      limit === 1 &&
      offset >= range.startLine - 1 &&
      offset <= range.endLine + 1
    )
      return false;
    const last = Math.min(endLine, range.endLine);
    for (let line = Math.max(offset, range.startLine); line <= last; line++)
      alreadyReviewed.add(line);
    if (alreadyReviewed.size * 2 >= limit) return false;
  }
  return true;
}

function deliverySearchObservations(args, result) {
  if (!args || typeof result?.path !== "string") return [];
  let observations;
  if (result.code === "ERR_TEXT_SEARCH_OPTIONS" && result.invalidOption) {
    // Changing the search term cannot repair the same invalid option.
    observations = [
      [result.code, result.invalidOption, args[result.invalidOption]],
    ];
  } else if (!result.error && Array.isArray(result.matches)) {
    const file =
      process.platform === "win32" ? result.path.toLowerCase() : result.path;
    const encoding = result.encoding ?? args.encoding ?? "utf8";
    // A different page boundary or amount of surrounding context can show
    // the same match again. Track each source match so overlapping result
    // pages cannot turn previously seen evidence into progress.
    observations = result.matches.length
      ? result.matches.map(({ offset, line, column, text }) => [
          "match",
          file,
          result.fileVersion ?? null,
          encoding,
          offset,
          line,
          column,
          text,
        ])
      : [
          [
            "miss",
            file,
            result.fileVersion ?? null,
            encoding,
            args.pattern,
            args.regex === true,
            args.caseSensitive === true,
            args.offset ?? 0,
          ],
        ];
  } else return [];
  return observations.map((observation) =>
    createHash("sha256").update(JSON.stringify(observation)).digest("hex"),
  );
}

// Keep a small number of complete interface lines only after the exact page
// reached the provider. They cannot count toward read coverage or grant a cursor.
function rememberInterfaceLines(entry, page) {
  const range = page.range;
  if (
    !range ||
    !page.fileVersion ||
    page.contentTruncated ||
    page.contentOmitted ||
    typeof page.content !== "string" ||
    wouldOmitReadFileContent(page)
  )
    return;
  const lines = page.content.split(/\r?\n/u);
  const hints = (entry.interfaceLines ??= new Map());
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (
      !line ||
      line.length > 140 ||
      (i === 0 && range.startColumn > 1) ||
      (i === lines.length - 1 &&
        page.readSpan.end !== page.readSpan.total &&
        !(
          page.nextRead?.offset === range.endLine + 1 &&
          (page.nextRead.column ?? 1) === 1
        ))
    )
      continue;
    const kind = /^\.\w+\s*\(/u.test(line)
      ? "chain"
      : /^\w+\s*:\s*["'][^"']+["'],?$/u.test(line)
        ? "field"
        : /["'][A-Z][A-Z0-9]+_[A-Z_0-9]{3,}["']/u.test(line)
          ? "constant"
          : /\)\s*[!=]==\s*[\w.]+/u.test(line)
            ? "identity"
            : /\breturn\s+\{/u.test(line)
              ? "return"
              : null;
    if (!kind || hints.has(line)) continue;
    if ([...hints.values()].filter((x) => x.kind === kind).length >= 2)
      continue;
    hints.set(line, { kind, line: range.startLine + i });
  }
}

/** Per-run read coverage and recovery, independent of compacted transcripts. */
export class ReadFileLoopGuard {
  constructor({ retainInterface = false } = {}) {
    this.retainInterface = retainInterface;
    this.progress = new Map();
    this.repeatedBatches = 0;
    this.repeatedSearchBatches = 0;
    this.deliveryReuseBatches = 0;
    this.recoveryOfferedAt = 0;
    this.batch = null;
    this.largeOutputs = new Set();
    this.deliverySearches = new Set();
    this.pendingSearches = new Map();
    this.searchReadCursors = new Map();
    this.usedSearchReadCursors = new Set();
    this.editRecoveryReads = new Map();
    this.verifiedWrites = new Map();
    this.savedReadbacks = new Map();
    this.visiblePages = null;
    this.visiblePageCursors = new Map();
    this.visibleRequest = 0;
  }

  /** A verified write supersedes every rendering of the previous file. */
  invalidateFile(filePath, savedVersion, write) {
    const target = keyFor(filePath, {});
    this.verifiedWrites.delete(target);
    if (write) {
      const { version, edit } = write;
      const editLine = edit
        ? lineNumberAt(edit.content, edit.content.indexOf(edit.oldString))
        : undefined;
      this.verifiedWrites.set(target, { version, editLine });
      if (this.verifiedWrites.size > MAX_FILES)
        this.verifiedWrites.delete(this.verifiedWrites.keys().next().value);
    }
    this.savedReadbacks.delete(target);
    if (savedVersion) {
      // Only a verified exact-scope write registers a version. Never store
      // file bytes or derive permission to read from permission to write.
      this.savedReadbacks.set(target, { filePath, savedVersion });
      if (this.savedReadbacks.size > MAX_FILES)
        this.savedReadbacks.delete(this.savedReadbacks.keys().next().value);
    }
    const matches = (path) => keyFor(path, {}) === target;
    for (const [key, entry] of this.progress) {
      if (matches(entry.summary.path)) this.progress.delete(key);
    }
    // A later request can still include a pre-write search from this batch.
    // Retire its continuations without resetting consumed cursor identities.
    for (const cursors of [this.searchReadCursors, this.pendingSearches]) {
      for (const [key, entry] of cursors) {
        if (matches(entry.path)) cursors.delete(key);
      }
    }
    this.editRecoveryReads.delete(keyFor(filePath, { hashed: true }));
  }

  /** Observe only the request actually selected for the provider, not history. */
  observeVisibleMessages(messages) {
    this.visibleRequest++;
    this.visiblePages = [];
    this.visiblePageCursors.clear();
    const visibleTools = new Map();
    // These are visibility witnesses only. Authorization requires an exact
    // match to the cursor and source range confirmed by the reader below.
    const retainCursor = (
      { path, encoding, nextRead },
      lastReadRange,
      page,
    ) => {
      if (
        typeof path !== "string" ||
        !lastReadRange ||
        !nextRead?.fileVersion ||
        !encoding ||
        nextRead.encoding !== encoding
      )
        return;
      this.visiblePageCursors.set(cursorKey(path, nextRead), {
        cursor: { nextRead, lastReadRange },
        page,
      });
    };
    const retain = (value) => {
      if (
        typeof value?.path !== "string" ||
        typeof value.fileVersion !== "string"
      )
        return;
      if (typeof value.content === "string" && !value.contentOmitted) {
        this.visiblePages.push(value);
        if (
          !value.contentTruncated &&
          value.nextRead?.fileVersion === value.fileVersion &&
          value.readSpan
        )
          retainCursor(value, value.range, value);
      }
      for (const excerpt of Array.isArray(value.excerpts)
        ? value.excerpts
        : []) {
        if (typeof excerpt?.content === "string" && !excerpt.contentOmitted)
          this.visiblePages.push({
            ...excerpt,
            path: value.path,
            fileVersion: value.fileVersion,
            encoding: value.encoding,
          });
      }
    };
    const retainContext = (context) => {
      if (typeof context !== "string") return;
      try {
        if (context.startsWith(READ_PROGRESS_HEADER)) {
          const entries = JSON.parse(context.split("\n", 2)[1]);
          if (Array.isArray(entries)) {
            for (const entry of entries)
              if (entry?.reachedEnd === false)
                retainCursor(entry, entry.lastReadRange);
          }
          return;
        }
        if (!context.startsWith("[File excerpts retained across compaction"))
          return;
        const entries = JSON.parse(context.slice(context.indexOf("\n") + 1));
        if (Array.isArray(entries)) entries.forEach(retain);
      } catch {
        /* A truncated hint provides no confirmed source evidence. */
      }
    };
    for (const message of messages || []) {
      if (message.role === "assistant") retainContext(message.content);
      if (message.role !== "tool") continue;
      let value;
      try {
        value =
          typeof message.content === "string"
            ? JSON.parse(message.content.split("\n\n[Budget ")[0])
            : message.content;
      } catch {
        continue;
      }
      retain(value);
      const id = message.tool_call_id;
      if (typeof id === "string" && id.length <= 256)
        visibleTools.set(id, visibleTools.has(id) ? null : value);
      const pending = this.pendingSearches.get(message.tool_call_id);
      if (pending) {
        // Compaction may omit a whole tool batch or shorten a page. Only
        // confirm original observations still present under this call ID.
        const visible = deliverySearchObservations(pending.args, value);
        this.confirmSearches(visible.filter((key) => pending.keys.has(key)));
        for (const [index, key] of visible.entries()) {
          const cursor = pending.cursors.get(key);
          if (
            cursor &&
            value.path === pending.path &&
            value.fileVersion === cursor.fileVersion &&
            value.encoding === cursor.encoding &&
            isDeepStrictEqual(value.matches?.[index]?.nextRead, cursor)
          )
            this.recordSearchRead(pending.path, cursor);
        }
      }
      for (const context of Array.isArray(value?.retainedReadContext)
        ? value.retainedReadContext
        : []) {
        retainContext(context);
      }
    }
    this.pendingSearches.clear();
    for (const [key, entry] of this.progress) {
      for (const [cursor, offer] of entry.recoveryOffers ?? []) {
        const visible = visibleTools.get(offer.toolCallId);
        if (
          visible?.path === entry.summary?.path &&
          visible.fileVersion === entry.fileVersion &&
          visible.readRecovery?.action === "use-findings" &&
          visible.contentOmitted === true &&
          isDeepStrictEqual(visible.recoveryRead, offer.cursor)
        )
          offer.visible = true;
        else entry.recoveryOffers.delete(cursor);
      }
      let delivered = false;
      let undelivered = 0;
      for (const pending of entry.pendingPages) {
        if (this.isPageVisible(pending.page)) {
          delivered = true;
          if (this.retainInterface) rememberInterfaceLines(entry, pending.page);
          // Record the reader's own bounds only after delivery. A tool
          // message, retained excerpt or coverage counter cannot create them.
          if (pending.clippedReview && !entry.finishedReview)
            entry.clippedReview = pending.clippedReview;
          const saved = this.savedReadbacks.get(key);
          const range = pending.page.range;
          if (
            saved &&
            saved.savedVersion === entry.fileVersion &&
            range?.startLine === 1 &&
            (range.startColumn ?? 1) === 1 &&
            boundedSection(1, range.endLine) &&
            (pending.page.nextRead?.column ?? 1) === 1
          )
            saved.prefixLines = Math.max(saved.prefixLines ?? 0, range.endLine);
          if (pending.moduleCallId) {
            entry.modulePages ??= new Map();
            entry.modulePages.set(
              pending.moduleCallId,
              pageFingerprint(pending.page),
            );
            if (entry.modulePages.size > FILE_IMPORT_LIMITS.modulePages)
              entry.modulePages.delete(entry.modulePages.keys().next().value);
          }
          entry.confirmedSpans = mergeSpan(
            entry.confirmedSpans,
            pending.page.readSpan,
          );
          // The furthest read can be the file tail. Keep a separate line
          // boundary for the contiguous prefix actually sent to the model.
          const span = pending.page.readSpan;
          const cursor = pending.page.nextRead;
          if (
            entry.confirmedSpans[0][0] === 0 &&
            entry.confirmedSpans[0][1] === span.end &&
            cursor?.fileVersion === entry.fileVersion &&
            (cursor?.column ?? 1) === 1 &&
            cursor?.offset === range?.endLine + 1
          )
            entry.prefixBoundary = { end: span.end, line: cursor.offset };
          if (pending.page.readSpan.end >= entry.confirmedCursorEnd) {
            entry.confirmedCursorEnd = pending.page.readSpan.end;
            entry.confirmedPageFingerprint = pageFingerprint(pending.page);
            entry.confirmedCursor = {
              lastReadRange: pending.page.range,
              nextRead: pending.page.nextRead || null,
            };
          }
        } else {
          undelivered++;
          entry.lastUndeliveredSpan = pending.page.readSpan;
          if (pending.reread) entry.rereads.delete(pending.reread);
          if (pending.restoring) entry.contextRestoreOffered = false;
        }
      }
      // Reset the streak only when a pending read is visible to the provider.
      // An older page in the prompt cannot reset a failed new read.
      entry.undeliveredReads = delivered
        ? 0
        : entry.undeliveredReads + undelivered;
      if (delivered) {
        entry.lastUndeliveredSpan = null;
        entry.deliveryRetryOffered = false;
      }
      entry.pendingPages = [];
      // Execution reserves ranges synchronously for parallel reads. Only
      // source actually selected for the provider becomes historical coverage.
      entry.spans = entry.confirmedSpans.map((span) => [...span]);
      if (entry.summary) {
        const through =
          entry.confirmedSpans[0]?.[0] === 0 ? entry.confirmedSpans[0][1] : 0;
        entry.summary.readThrough = through;
        entry.summary.reachedEnd = through >= entry.total;
        if (delivered && entry.summary.reachedEnd && entry.modulePages) {
          entry.exportHashes = summarizeVisibleModule(entry, visibleTools);
          if (entry.exportHashes !== undefined) delete entry.modulePages;
        }
        entry.summary.pendingDelivery = false;
        if (entry.confirmedCursor)
          Object.assign(entry.summary, entry.confirmedCursor);
        else {
          delete entry.summary.lastReadRange;
          entry.summary.nextRead = null;
        }
      }
    }
  }

  namedExportEvidence(filePath, stat) {
    for (const raw of [false, true]) {
      const entry = this.progress.get(keyFor(filePath, { raw }));
      if (
        entry?.exportHashes &&
        entry.summary.path === filePath &&
        entry.device === stat.dev &&
        entry.fileVersion === textFileVersion(stat)
      )
        return entry.exportHashes;
    }
    return null;
  }

  isPageVisible(page) {
    return (
      this.visiblePages?.some(
        (visible) =>
          keyFor(visible.path, {}) === keyFor(page.path, {}) &&
          visible.fileVersion === page.fileVersion &&
          (visible.encoding ?? "utf8") === (page.encoding ?? "utf8") &&
          typeof page.content === "string" &&
          (page.content.length > 0 || page.readSpan?.total === 0) &&
          ((visible.readSpan &&
            page.readSpan &&
            visible.readSpan.total === page.readSpan.total &&
            visible.readSpan.start <= page.readSpan.start &&
            visible.readSpan.end >= page.readSpan.end &&
            visible.readSpan.end - visible.readSpan.start >=
              visible.content.length &&
            visible.readSpan.end - visible.readSpan.start <=
              visible.content.length + 1 &&
            page.readSpan.end - page.readSpan.start >= page.content.length &&
            page.readSpan.end - page.readSpan.start <=
              page.content.length + 1 &&
            visible.content.slice(
              page.readSpan.start - visible.readSpan.start,
              page.readSpan.start -
                visible.readSpan.start +
                page.content.length,
            ) === page.content) ||
            (!visible.readSpan &&
              !visible.contentTruncated &&
              JSON.stringify(visible.range) === JSON.stringify(page.range) &&
              visible.content === page.content)),
      ) === true
    );
  }

  // A small batch can clip a focused review even when the entire section
  // was read previously. Let one later request finish that exact section
  // after eviction, without opening overlapping reviews or whole-file scans.
  canFinishClippedReview(entry, args) {
    const clip = entry?.clippedReview;
    return Boolean(
      clip &&
      entry.rereads.size >= 3 &&
      !entry.finishedReview &&
      this.visiblePages &&
      args.offset === clip.offset &&
      args.limit === clip.limit &&
      (args.column ?? 1) === 1 &&
      (args.fileVersion === undefined ||
        args.fileVersion === entry.fileVersion) &&
      !this.visiblePages.some(
        (page) =>
          page.path === entry.summary.path &&
          page.fileVersion === entry.fileVersion &&
          (!page.range ||
            (page.range.startLine < clip.offset + clip.limit &&
              page.range.endLine >= clip.offset)),
      ),
    );
  }

  // Recovery can exhaust the normal review allowance before compaction
  // removes the saved draft. Permit one bounded, version-bound readback
  // only after the provider actually saw this version and lost its bytes.
  canRestoreSavedRead(filePath, args, entry) {
    if (
      !entry?.summary?.reachedEnd ||
      entry.rereads.size < 3 ||
      !boundedSection(args.offset, args.limit) ||
      (args.column ?? 1) !== 1 ||
      entry.lastReadRequest >= this.visibleRequest ||
      !this.visiblePages
    )
      return false;
    const key = keyFor(filePath, args);
    const saved = this.savedReadbacks.get(key);
    return (
      saved?.filePath === filePath &&
      saved.savedVersion === entry.fileVersion &&
      (args.fileVersion === undefined ||
        args.fileVersion === entry.fileVersion) &&
      (saved.section
        ? saved.section === cursorKey(filePath, args)
        : !this.visiblePages.some(
            (page) =>
              page.fileVersion === entry.fileVersion &&
              keyFor(page.path, page) === key,
          ))
    );
  }

  // Only suggest a bounded read of a revision saved by this run. Never
  // return snippets, retry an edit, or authorize access to file contents.
  literalEditRecovery(filePath, version, content, oldString, count) {
    const write = this.verifiedWrites.get(keyFor(filePath, {}));
    if (!write || write.version !== version || write.consumed) return {};
    const matchLines = [];
    let position = 0;
    for (let i = 0; i < Math.min(count, 4); i++) {
      const found = content.indexOf(oldString, position);
      if (found < 0) return {};
      matchLines.push(lineNumberAt(content, found));
      position = found + oldString.length;
    }
    const indentation =
      count === 0 && uniqueIndentationMismatch(content, oldString);
    let anchor = matchLines[0] || indentation?.line || write.editLine;
    // An unrelated start-of-file page cannot locate a lost edit in a long file.
    if (!anchor && lineNumberAt(content, content.length) > 80) {
      anchor = uniqueEditContextLine(content, oldString);
      if (!anchor) return {};
    }
    const recoveryRead = {
      path: filePath,
      offset: Math.max(
        1,
        (anchor || 1) - Math.min(10, 80 - (indentation?.lines ?? 0)),
      ),
      limit: 80,
      fileVersion: version,
      encoding: "utf8",
    };
    if (write.request && !isDeepStrictEqual(write.request, recoveryRead))
      return {};
    write.request = recoveryRead;
    return {
      ...(matchLines.length
        ? { matchLines }
        : indentation
          ? { contextLine: indentation.line }
          : write.editLine
            ? { lastEditLine: write.editLine }
            : anchor
              ? { contextLine: anchor }
              : {}),
      recoveryRead: { ...recoveryRead },
      hint: matchLines.length
        ? "Read the matching region and add unique surrounding context before editing."
        : (indentation?.hint ??
          "The saved revision no longer matches the requested text. Read the current draft before choosing a replacement."),
    };
  }

  get hasLiteralEditRecovery() {
    return [...this.verifiedWrites.values()].some(
      (write) =>
        write.request &&
        (!write.consumed ||
          this.visibleReadTail(write.request.path, write.tail)),
    );
  }

  recordEditRecovery(result) {
    if (result?.success === true && result.path) {
      this.editRecoveryReads.delete(keyFor(result.path, { hashed: true }));
      return;
    }
    const request = result?.recoveryRead;
    if (
      !request ||
      !["hash_mismatch", "content_mismatch"].includes(result.error)
    )
      return;
    const key = keyFor(request.path, { hashed: true });
    // One refresh per file until an edit succeeds. Repeating the failed edit
    // must not mint an unlimited read allowance.
    if (
      !this.editRecoveryReads.has(key) &&
      this.editRecoveryReads.size < MAX_FILES
    ) {
      this.editRecoveryReads.set(key, { ...request, used: false });
    }
  }

  get hasEditRecoveryReads() {
    return [...this.editRecoveryReads.values()].some((entry) => !entry.used);
  }

  get hasSearchRecoveryReads() {
    return this.searchReadCursors.size > 0;
  }

  canFollowSearch(filePath, args) {
    return this.searchReadCursors.has(cursorKey(filePath, args));
  }

  // A character cap can split a permitted bounded readback.
  // Its remainder is valid only while the actual first page is visible.
  savedReadTail(filePath, args) {
    const entry = this.progress.get(keyFor(filePath, args));
    const tail = entry?.savedTail;
    if (!tail || tail.cursor.fileVersion !== entry.fileVersion) return null;
    return this.visibleReadTail(filePath, tail);
  }

  visibleReadTail(filePath, tail) {
    if (!tail) return null;
    const visible = this.visiblePageCursors.get(
      cursorKey(filePath, tail.cursor),
    );
    if (
      !visible?.page ||
      !isDeepStrictEqual(visible.cursor.nextRead, tail.cursor) ||
      pageFingerprint(visible.page) !== tail.fingerprint
    )
      return null;
    return tail.cursor;
  }

  canFinishSavedRead(filePath, args) {
    const next = this.savedReadTail(filePath, args);
    return (
      !!next &&
      args.offset === next.offset &&
      args.limit === next.limit &&
      (args.column ?? 1) === 1 &&
      (args.fileVersion === undefined || args.fileVersion === next.fileVersion)
    );
  }

  get hasVisiblePageContinuation() {
    return [...this.progress.values()].some(
      (entry) =>
        this.savedReadTail(entry.summary.path, {}) ||
        (entry.confirmedCursor?.nextRead &&
          this.canFollowVisiblePage(
            entry.summary.path,
            entry.confirmedCursor.nextRead,
          )),
    );
  }

  // A recoveryRead offered by the authorized reader is also a precise
  // continuation. Require the actual tool result to survive provider context
  // selection and consume the exact offer before reading the file again.
  recordRecoveryRead(entry, filePath, cursor, toolCallId) {
    if (
      typeof toolCallId === "string" &&
      toolCallId.length > 0 &&
      toolCallId.length <= 256 &&
      typeof cursor.fileVersion === "string" &&
      cursor.fileVersion === entry.fileVersion &&
      boundedSection(cursor.offset, cursor.limit) &&
      this.progress.get(keyFor(filePath, cursor)) === entry
    ) {
      const offers = (entry.recoveryOffers ??= new Map());
      offers.set(cursorKey(filePath, cursor), {
        cursor: { ...cursor },
        toolCallId,
        visible: false,
      });
      if (offers.size > MAX_DELIVERY_SEARCH_OBSERVATIONS)
        offers.delete(offers.keys().next().value);
    }
  }

  get hasOfferedRecoveryRead() {
    return [...this.progress.values()].some(
      (entry) => entry.recoveryOffers?.size > 0,
    );
  }

  canFollowRecoveryRead(filePath, args) {
    const entry = this.progress.get(keyFor(filePath, args));
    return (
      entry?.recoveryOffers?.get(cursorKey(filePath, args))?.visible === true
    );
  }

  consumeRecoveryRead(filePath, args) {
    const entry = this.progress.get(keyFor(filePath, args));
    entry?.recoveryOffers?.delete(cursorKey(filePath, args));
  }

  // Recovery can point back to an existing tool result without granting a
  // read. Coverage counters and excerpts alone cannot establish visibility.
  visibleReadRange(filePath, args) {
    if (
      !boundedSection(args.offset, args.limit) ||
      (args.column ?? 1) !== 1 ||
      args.hashed ||
      args.raw
    )
      return null;
    const entry = this.progress.get(keyFor(filePath, args));
    if (
      !entry?.fileVersion ||
      (args.fileVersion !== undefined && args.fileVersion !== entry.fileVersion)
    )
      return null;
    for (const page of this.visiblePages ?? []) {
      const range = page.range;
      if (
        !range ||
        range.startLine > args.offset ||
        range.endLine < args.offset + args.limit - 1 ||
        (range.startColumn ?? 1) !== 1 ||
        (page.nextRead?.column ?? 1) !== 1 ||
        !page.readSpan ||
        page.truncated ||
        page.contentTruncated ||
        page.hashed !== false ||
        page.fileVersion !== entry.fileVersion ||
        page.path !== entry.summary.path ||
        page.encoding !== (args.encoding ?? "utf8")
      )
        continue;
      if (
        entry.excerpts.some(
          (excerpt) =>
            !excerpt.contentTruncated &&
            excerpt.content === page.content &&
            isDeepStrictEqual(excerpt.range, range),
        )
      )
        return { startLine: range.startLine, endLine: range.endLine };
    }
    return null;
  }

  canFollowVisiblePage(filePath, args = {}) {
    if (this.canFinishSavedRead(filePath, args)) return true;
    const entry = this.progress.get(keyFor(filePath, args));
    const cursor = entry?.confirmedCursor;
    const next = cursor?.nextRead;
    if (
      !next?.fileVersion ||
      next.fileVersion !== entry.fileVersion ||
      // The cursor key already treats an omitted encoding as UTF-8.
      // Do not infer any other encoding from a missing argument.
      next.encoding !==
        (args.encoding === undefined ? "utf8" : args.encoding) ||
      entry.summary.reachedEnd ||
      entry.confirmedCursorEnd >= entry.total ||
      !isDeepStrictEqual(next, entry.summary.nextRead)
    )
      return false;
    const key = cursorKey(filePath, args);
    const point = entry.confirmedCursorEnd;
    const visible = this.visiblePageCursors.get(key);
    return (
      key === cursorKey(filePath, next) &&
      isDeepStrictEqual(visible?.cursor, cursor) &&
      (!visible.page ||
        pageFingerprint(visible.page) === entry.confirmedPageFingerprint) &&
      entry.confirmedSpans.some(
        ([start, end]) => start < point && end === point,
      ) &&
      // The authorized reader reserves the range synchronously, including
      // parallel calls that have not reached the next provider request yet.
      !entry.spans.some(([start, end]) => start <= point && point < end)
    );
  }

  recordSearchRead(filePath, args) {
    const key = cursorKey(filePath, args);
    if (this.usedSearchReadCursors.has(key)) return;
    const { offset, column = 1, limit, raw, hashed } = args;
    this.searchReadCursors.delete(key);
    this.searchReadCursors.set(key, {
      path: filePath,
      offset,
      column,
      limit,
      ...(raw === true ? { raw: true } : {}),
      ...(hashed === true ? { hashed: true } : {}),
      ...(args.encoding ? { encoding: args.encoding } : {}),
      ...(args.fileVersion ? { fileVersion: args.fileVersion } : {}),
    });
    while (this.searchReadCursors.size > MAX_DELIVERY_SEARCH_OBSERVATIONS)
      this.searchReadCursors.delete(this.searchReadCursors.keys().next().value);
  }

  searchRecoveryReads(filePath, offset) {
    const reads = [...this.searchReadCursors.values()].reverse();
    const matching = filePath
      ? reads.filter((read) => keyFor(read.path, {}) === keyFor(filePath, {}))
      : reads;
    if (Number.isSafeInteger(offset) && offset > 0) {
      matching.sort(
        (a, b) => Math.abs(a.offset - offset) - Math.abs(b.offset - offset),
      );
    }
    return matching.slice(0, 8).map((read) => ({ ...read }));
  }

  // Offer only cursors that can actually be used during this recovery
  // turn. The visible page can survive compaction in retained progress
  // even when there are no search hits for this file.
  continuationReads(filePath, args) {
    const reads = this.searchRecoveryReads(filePath, args.offset);
    const offers = this.progress.get(keyFor(filePath, args))?.recoveryOffers;
    for (const offer of offers?.values() ?? []) {
      if (offer.visible) reads.unshift({ ...offer.cursor });
    }
    const edit = this.verifiedWrites.get(keyFor(filePath, args));
    if (edit?.request && !edit.consumed) reads.unshift({ ...edit.request });
    const editTail = this.visibleReadTail(filePath, edit?.tail);
    if (editTail) reads.unshift({ ...editTail });
    const next =
      this.savedReadTail(filePath, args) ??
      this.progress.get(keyFor(filePath, args))?.confirmedCursor?.nextRead;
    if (!next || !this.canFollowVisiblePage(filePath, next))
      return reads.slice(0, 8);
    const key = cursorKey(filePath, next);
    return [
      { ...next },
      ...reads.filter((read) => cursorKey(filePath, read) !== key),
    ].slice(0, 8);
  }

  get searchRecoveryHint() {
    if (!this.hasSearchRecoveryReads) return null;
    const header = "[Retained search continuation cursors]\n";
    const total = this.searchReadCursors.size;
    const cursors = [];
    let body = JSON.stringify({ cursors, omitted: total });
    for (const cursor of [...this.searchReadCursors.values()].reverse()) {
      if (cursors.length === 8) break;
      if (cursor.path.length > SEARCH_HINT_LIMIT) continue;
      const candidate = [...cursors, cursor];
      const omitted = total - candidate.length;
      const value = omitted ? { cursors: candidate, omitted } : candidate;
      const json = JSON.stringify(value);
      // Never advertise a truncated or sanitized path as a usable cursor.
      if (
        json.length > SEARCH_HINT_LIMIT ||
        serializeRetainedContext(value, SEARCH_HINT_LIMIT) !== json
      )
        continue;
      cursors.push(cursor);
      body = json;
    }
    return header + body;
  }

  completeSearchRead(filePath, args, page) {
    const key = cursorKey(filePath, args);
    if (
      page.error ||
      !this.searchReadCursors.has(key) ||
      wouldOmitReadFileContent(page)
    )
      return;
    this.searchReadCursors.delete(key);
    this.usedSearchReadCursors.add(key);
    while (this.usedSearchReadCursors.size > MAX_DELIVERY_SEARCH_OBSERVATIONS)
      this.usedSearchReadCursors.delete(
        this.usedSearchReadCursors.values().next().value,
      );
    const next = page.nextRead;
    if (
      next &&
      (next.offset > args.offset ||
        (next.offset === args.offset &&
          (next.column ?? 1) > (args.column ?? 1)))
    ) {
      this.recordSearchRead(filePath, next);
    }
  }

  canRecoverEdit(filePath, args = {}) {
    const key = keyFor(filePath, args);
    const write = this.verifiedWrites.get(key);
    if (
      write?.request &&
      !write.consumed &&
      (args.encoding === undefined || args.encoding === "utf8") &&
      cursorKey(filePath, args) === cursorKey(filePath, write.request)
    )
      return true;
    const tail = this.visibleReadTail(filePath, write?.tail);
    if (tail && cursorKey(filePath, args) === cursorKey(filePath, tail))
      return true;
    const entry = this.editRecoveryReads.get(key);
    return !!(
      entry &&
      !entry.used &&
      args.hashed === true &&
      args.raw !== true &&
      args.column == null &&
      args.offset === entry.offset &&
      args.limit === entry.limit
    );
  }

  startBatch() {
    this.batch = { duplicates: 0, advanced: false, substantive: false };
  }

  /**
   * Called ONLY inside the authorized read_file implementation, after its
   * fresh stat. Synchronous page selection/registration also orders concurrent
   * reads of the same file before hooks or result delivery can yield.
   * readPage accepts normal tool arguments; continuePage accepts a character
   * offset into the same rendered file and returns a bounded page there.
   */
  read(
    args,
    { filePath, fileVersion, toolCallId, device },
    readPage,
    continuePage,
  ) {
    const key = keyFor(filePath, args);
    let entry = this.progress.get(key);
    this.consumeRecoveryRead(filePath, args);
    const finishingSaved = this.canFinishSavedRead(filePath, args);
    if (finishingSaved) delete entry.savedTail;
    const savedReadback =
      finishingSaved || this.canRestoreSavedRead(filePath, args, entry);
    if (savedReadback && entry.fileVersion !== fileVersion) {
      this.savedReadbacks.delete(key);
      return changedReadVersion();
    }
    if (
      args.fileVersion !== undefined &&
      entry?.fileVersion !== fileVersion &&
      this.canFinishClippedReview(entry, args)
    ) {
      delete entry.clippedReview;
      return changedReadVersion();
    }
    if (!entry || entry.fileVersion !== fileVersion) {
      entry = {
        fileVersion,
        device,
        spans: [],
        confirmedSpans: [],
        pendingPages: [],
        undeliveredReads: 0,
        confirmedCursor: null,
        confirmedCursorEnd: 0,
        rereads: new Map(),
        summary: null,
        excerpts: [],
        contextRestoreOffered: false,
      };
    }
    let page = readPage(args);
    if (page.error || !page.readSpan) return page;
    if (savedReadback && !finishingSaved && page.sourceRecovery) {
      // Source-container recovery can expand a small request into a whole
      // draft. Rebuild the last confirmed bounded prefix with the same reader.
      const saved = this.savedReadbacks.get(key);
      const limit = saved.prefixLines;
      if (args.offset === 1 && limit && limit < args.limit)
        page = readPage({ ...args, limit });
      if (page.error || !page.readSpan) return page;
      // The requested end cut through a source container. Keep the single
      // readback reserved for an explicit, version-pinned request covering
      // the complete statement. Never return the wider page implicitly.
      const lines = page.range?.endLine - args.offset + 1;
      if (
        !saved.section &&
        page.sourceRecovery?.action === "complete-source-container" &&
        page.range?.startLine === args.offset &&
        lines > args.limit &&
        boundedSection(args.offset, lines)
      ) {
        const recoveryRead = {
          path: args.path,
          offset: args.offset,
          limit: lines,
          fileVersion,
          encoding: args.encoding ?? "utf8",
        };
        const exact = readPage(recoveryRead);
        if (
          !exact.error &&
          !exact.sourceRecovery &&
          !exact.truncated &&
          isDeepStrictEqual(exact.readSpan, page.readSpan) &&
          isDeepStrictEqual(exact.range, page.range) &&
          !wouldOmitReadFileContent(exact)
        ) {
          saved.section = cursorKey(filePath, recoveryRead);
          this.recordRecoveryRead(entry, filePath, recoveryRead, toolCallId);
          return {
            path: filePath,
            fileVersion,
            range: page.sourceRecovery.requestedRange,
            alreadyRead: true,
            contentOmitted: true,
            readProgress: { newContent: false },
            readRecovery: { action: "use-findings" },
            recoveryRead,
            hint: "The requested section ends inside a source statement. To review the complete statement, call read_file with the exact recoveryRead arguments once.",
          };
        }
      }
    }
    if (this.canRecoverEdit(filePath, args)) {
      const literal = this.verifiedWrites.get(key);
      if (literal) {
        if (literal.version !== fileVersion) {
          delete literal.tail;
          return changedReadVersion();
        }
        literal.consumed = true;
        literal.tail = clippedReadTail(page, args, fileVersion);
      } else this.editRecoveryReads.get(key).used = true;
      // The authorized read implementation has already refreshed stat/content.
      // Return the requested anchors even if ordinary coverage is exhausted.
      return {
        ...page,
        readRecovery: { action: "edit-anchor-refresh" },
        readProgress: { newContent: false },
      };
    }
    let deliveryRetry = false;
    if (entry.undeliveredReads >= MAX_UNDELIVERED_READS) {
      if (!entry.deliveryRetryOffered) {
        // The provider may be unable to fit the original page. Keep the
        // requested cursor and give a smaller (or different) section one
        // chance to be delivered before closing this file's retry allowance.
        const limit = Number(args.limit);
        const candidate = readPage(
          {
            ...args,
            offset: args.offset ?? 1,
            limit:
              Number.isSafeInteger(limit) && limit > 0
                ? Math.min(limit, DELIVERY_RETRY_LINES)
                : DELIVERY_RETRY_LINES,
          },
          DELIVERY_RETRY_MAX_CHARS,
        );
        const previous = entry.lastUndeliveredSpan;
        const next = candidate.readSpan;
        if (
          !candidate.error &&
          next &&
          next.end > next.start &&
          (next.start !== previous?.start || next.end !== previous?.end) &&
          !this.isPageVisible(candidate)
        ) {
          page = candidate;
          deliveryRetry = true;
        }
      }
      if (!deliveryRetry) {
        return {
          path: filePath,
          fileVersion,
          code: "CC_READ_SOURCE_NOT_DELIVERED",
          error:
            "The file content was not retained in the model request. Use a focused search for the missing section or continue with other evidence.",
          contentOmitted: true,
          reachedEnd: false,
          readRecovery: { action: "source-unavailable" },
        };
      }
    }
    let span = page.readSpan;
    let reread;
    let restoringPage = false;
    const covered = entry.spans.some(
      ([start, end]) => start <= span.start && end >= span.end,
    );
    const coveredPrefix = entry.spans.find(
      ([start, end]) => start <= span.start && end > span.start,
    );
    // size describes the requested text before paging. A smaller batch can
    // hide an unread suffix beyond this page, but a fully covered *section*
    // must use the review allowance instead of advancing an unrelated gap.
    const explicitRange = Number(args.offset) > 0 && Number(args.limit) > 0;
    const partialSection =
      explicitRange &&
      page.truncated &&
      coveredPrefix &&
      coveredPrefix[1] < span.start + page.size &&
      !wouldOmitReadFileContent(page);
    // A missing suffix can be a cut source container. If the caller actually
    // requested the whole file and it fits, allow the ordinary uncut read once
    // instead of forcing it back to the same missing excerpt. The provider
    // still has to receive the bytes before coverage can advance.
    const wholeFileRetry = Boolean(
      !covered &&
      coveredPrefix &&
      entry.undeliveredReads > 0 &&
      !entry.wholeFileRetryOffered &&
      args.offset == null &&
      args.limit == null &&
      args.column == null &&
      !page.range &&
      !page.truncated &&
      !page.nextRead &&
      span.start === 0 &&
      span.end === span.total &&
      canProjectHostToolExcerpt(page.content, "read_file"),
    );
    let targeted =
      (explicitRange && !partialSection) || deliveryRetry || wholeFileRetry;
    let newContent = !covered;
    const hadOutline = !!entry.summary?.outline;
    const canRestoreSection = (candidate, request) => {
      const range = candidate.range;
      const span = candidate.readSpan;
      return (
        entry.rereads.size >= 3 &&
        this.visiblePages !== null &&
        boundedSection(request.offset, request.limit) &&
        !candidate.truncated &&
        range &&
        span.end > span.start &&
        (span.start > 0 || span.end < span.total) &&
        independentSection(
          entry,
          range.startLine,
          range.endLine - range.startLine + 1,
        ) &&
        entry.confirmedSpans.some(
          ([start, end]) => start <= span.start && end >= span.end,
        ) &&
        !this.isPageVisible(candidate)
      );
    };
    // A planner can evict a read without compacting the transcript. Give one
    // bounded landing page for that version, then require explicit ranges.
    // Dropping the same evidence repeatedly must not reopen full-file scans.
    if (
      covered &&
      entry.summary?.reachedEnd === true &&
      !targeted &&
      this.visiblePages !== null &&
      entry.lastReadRequest < this.visibleRequest &&
      !this.isPageVisible(page) &&
      !entry.contextRestoreOffered &&
      entry.rereads.size < 3
    ) {
      const offset =
        Number.isSafeInteger(Number(args.offset)) && Number(args.offset) > 0
          ? Number(args.offset)
          : 1;
      const bounded = readPage({ ...args, offset, limit: 80 });
      if (!bounded.error && bounded.readSpan && !this.isPageVisible(bounded)) {
        page = bounded;
        span = page.readSpan;
        targeted = true;
        entry.contextRestoreOffered = true;
        restoringPage = true;
      }
    }
    if (covered || (coveredPrefix && !targeted)) {
      // Permit a bounded, explicit reread for editing or lost context. Broad
      // rescans and subsequent repeats recover automatically, including when
      // the model varies offset/limit inside an already covered region.
      const independentRestore = explicitRange && canRestoreSection(page, args);
      // Reserve synchronously, even if the safe reader cannot fit a complete
      // statement inside the requested section. Failed projections must not
      // turn into an unlimited retry channel.
      // Retained excerpts can reappear alongside the recovery hint. Honor
      // the one exact section already reserved, then consume it as usual.
      const reserved = savedReadback && this.savedReadbacks.get(key)?.section;
      if (savedReadback && !finishingSaved && !independentRestore)
        this.savedReadbacks.delete(key);
      const restoreSaved =
        savedReadback &&
        !independentRestore &&
        page.range?.startLine === args.offset &&
        page.range.endLine - args.offset < args.limit &&
        !wouldOmitReadFileContent(page) &&
        (reserved || !this.isPageVisible(page));
      const clip = entry.clippedReview;
      const finishReview =
        !restoreSaved &&
        !independentRestore &&
        this.canFinishClippedReview(entry, args) &&
        !page.truncated &&
        !page.sourceRecovery &&
        page.range?.startLine === args.offset &&
        page.range.endLine === args.offset + args.limit - 1 &&
        page.content?.length === clip.size &&
        span.start === clip.span.start &&
        span.total === clip.span.total &&
        entry.confirmedSpans.some(
          ([start, end]) => start <= span.start && end >= span.end,
        ) &&
        pageFingerprint({
          readSpan: clip.span,
          content: page.content.slice(0, clip.span.end - clip.span.start),
        }) === clip.fingerprint &&
        !wouldOmitReadFileContent(page);
      const restoring =
        finishReview ||
        independentRestore ||
        (this.visiblePages !== null &&
          entry.lastReadRequest < this.visibleRequest &&
          !this.isPageVisible(page));
      const fingerprint = rereadFingerprint(span, restoring);
      if (
        targeted &&
        (restoreSaved ||
          finishReview ||
          (!entry.rereads.has(fingerprint) &&
            (entry.rereads.size < 3 || independentRestore)))
      ) {
        // Split a single authorized readback at a complete line. Never
        // extend the requested range. Every clipped tail must get shorter.
        if (finishReview) {
          entry.finishedReview = true;
          delete entry.clippedReview;
        } else if (!restoreSaved) {
          entry.rereads.set(fingerprint, page.range);
          reread = fingerprint;
        }
        // The last ordinary context-restoration slot can also be clipped.
        // Preserve its exact remaining lines with the same visible-page
        // proof used for a reserved saved-file readback.
        if (restoreSaved) {
          entry.savedTail = clippedReadTail(page, args, fileVersion);
        } else if (
          restoring &&
          reread &&
          entry.rereads.size === 3 &&
          boundedSection(args.offset, args.limit) &&
          !args.hashed &&
          !args.raw &&
          (args.column ?? 1) === 1
        ) {
          const proposed = { ...page };
          const tail = clippedReadTail(proposed, args, fileVersion);
          if (tail) {
            const remainder = readPage(tail.cursor);
            const start = tail.cursor.offset;
            const end = start + tail.cursor.limit - 1;
            if (
              remainder.range?.startLine === start &&
              remainder.range.endLine <= end &&
              remainder.readSpan &&
              !wouldOmitReadFileContent(remainder)
            ) {
              page.nextRead = proposed.nextRead;
              entry.savedTail = tail;
            } else {
              page.recoveryBlockedRange = { startLine: start, endLine: end };
            }
          }
        }
        page.readRecovery = {
          action: restoring ? "context-restore" : "targeted-review",
        };
        if (restoring) page.readRecovery.fileVersion = fileVersion;
      } else {
        // A truncated request may straddle the end of a later section. Its
        // unread suffix takes priority over unrelated gaps near the file head.
        const unread =
          (!covered || partialSection) && coveredPrefix
            ? coveredPrefix[1]
            : entry.spans[0]?.[0] === 0
              ? entry.spans[0][1]
              : 0;
        if (
          unread < span.total &&
          (!explicitRange || partialSection) &&
          !deliveryRetry
        ) {
          const requestedRange = page.range;
          page = continuePage(unread);
          if (page.error || !page.readSpan) return page;
          // continuePage uses the normal scan limit. Rebuild a shorter
          // suffix with the authorized reader so the cursor and column
          // match the section's actual end, including mid-line starts.
          if (partialSection) {
            const { startLine, endLine, startColumn = 1 } = page.range;
            const lastLine = Number(args.offset) + Number(args.limit) - 1;
            if (endLine >= lastLine) {
              page = readPage({
                ...args,
                offset: startLine,
                column: startColumn,
                limit: lastLine - startLine + 1,
              });
              if (page.error || !page.readSpan) return page;
            }
          }
          page.readRecovery = {
            action: "continued",
            ...(requestedRange !== undefined ? { requestedRange } : {}),
            resumedRange: page.range,
          };
          newContent = true;
        } else {
          const confirmedEnd =
            entry.confirmedSpans[0]?.[0] === 0 ? entry.confirmedSpans[0][1] : 0;
          if (
            this.visiblePages !== null &&
            !entry.confirmedSpans.some(
              ([start, end]) => start <= span.start && end >= span.end,
            )
          ) {
            return {
              path: filePath,
              fileVersion,
              contentOmitted: true,
              reachedEnd: false,
              readProgress: { newContent: false },
              readRecovery: { action: "pending-delivery" },
              hint: "This range has a read pending in the current tool batch. Historical source coverage is recorded only after content reaches the model.",
            };
          }
          const scoped = explicitRange && restoring;
          const section = scoped
            ? smallerRecoveryRead(page, args, entry, readPage, (candidate) =>
                this.isPageVisible(candidate),
              )
            : null;
          const recoveryRead = scoped
            ? section?.request
            : {
                path: filePath,
                offset: explicitRange ? page.range.startLine : 1,
                limit: 80,
                fileVersion,
                encoding: page.encoding ?? args.encoding ?? "utf8",
                ...(args.hashed === true ? { hashed: true } : {}),
                ...(args.raw === true ? { raw: true } : {}),
              };
          const recoveryPage = scoped
            ? section?.candidate
            : readPage(recoveryRead);
          const validRecoveryPage =
            !!recoveryPage &&
            !recoveryPage.error &&
            !!recoveryPage.readSpan &&
            !recoveryPage.truncated &&
            !wouldOmitReadFileContent(recoveryPage);
          const recoveryCovered =
            validRecoveryPage &&
            entry.spans.some(
              ([start, end]) =>
                start <= recoveryPage.readSpan.start &&
                end >= recoveryPage.readSpan.end,
            );
          const independentRecovery =
            validRecoveryPage && canRestoreSection(recoveryPage, recoveryRead);
          const recoveryRestoring =
            independentRecovery ||
            (validRecoveryPage &&
              this.visiblePages !== null &&
              entry.lastReadRequest < this.visibleRequest &&
              !this.isPageVisible(recoveryPage));
          // A recovery hint is a contract. Do not prescribe a read that this
          // same guard would immediately omit again. This checks a pure page
          // from the already-authorized file without minting a new allowance.
          const visibleRange = this.visibleReadRange(filePath, args);
          const canRecover =
            !visibleRange &&
            validRecoveryPage &&
            !this.isPageVisible(recoveryPage) &&
            (!recoveryCovered ||
              ((entry.rereads.size < 3 || independentRecovery) &&
                !entry.rereads.has(
                  rereadFingerprint(recoveryPage.readSpan, recoveryRestoring),
                )));
          if (canRecover)
            this.recordRecoveryRead(entry, filePath, recoveryRead, toolCallId);
          return {
            path: filePath,
            fileVersion,
            ...(page.range !== undefined ? { range: page.range } : {}),
            hashed: args.hashed === true,
            alreadyRead: true,
            contentOmitted: true,
            reachedEnd: confirmedEnd >= span.total,
            readProgress: { newContent: false },
            readRecovery: { action: "use-findings" },
            ...(entry.summary?.outline
              ? { outline: entry.summary.outline }
              : {}),
            ...(visibleRange ? { visibleRange } : {}),
            ...(canRecover ? { recoveryRead } : {}),
            hint: visibleRange
              ? `The previous result for lines ${visibleRange.startLine}-${visibleRange.endLine} is still visible and covers this section. Reuse that result without repeating the read.`
              : canRecover
                ? "This requested range was read earlier, but historical coverage does not mean its source is visible now. Recover missing details with a focused search or the bounded recoveryRead. Reading the file is not task completion."
                : "This unchanged range cannot be reread within the remaining read allowance. Do not repeat it. Use source still visible in this request, or search_files for a precise symbol (set regex:true when using a regular expression). If required source is unavailable, report the limitation instead of guessing APIs.",
          };
        }
      }
    }
    if (deliveryRetry || wholeFileRetry) {
      if (wholeFileRetry) entry.wholeFileRetryOffered = true;
      else entry.deliveryRetryOffered = true;
      page.readRecovery = { action: "delivery-retry" };
    }
    // Report only a proven gap immediately before a fresh page. Never
    // count omitted content, partial columns or parallel reads as coverage.
    const through = entry.summary?.readThrough ?? 0;
    const gapStart =
      through && entry.prefixBoundary?.end === through
        ? entry.prefixBoundary.line
        : !through && entry.lastUndeliveredSpan?.start === 0
          ? 1
          : null;
    const unreadRange =
      gapStart &&
      fileVersion &&
      newContent &&
      (page.range?.startColumn ?? 1) === 1 &&
      page.range?.startLine > gapStart &&
      page.readSpan.start > through &&
      !entry.spans.some(
        ([start, end]) => start < page.readSpan.start && end > through,
      )
        ? { startLine: gapStart, endLine: page.range.startLine - 1 }
        : null;
    entry.spans = mergeSpan(entry.spans, page.readSpan);
    entry.total = page.readSpan.total;
    if (this.visiblePages === null) {
      // Direct tool consumers without provider selection keep synchronous
      // semantics. Agent runs observe the initial request before any reads.
      entry.confirmedSpans = entry.spans.map((span) => [...span]);
    } else {
      entry.pendingPages.push({
        moduleCallId:
          entry.exportHashes === undefined &&
          process.env.CC_EDIT_DIAGNOSTICS !== "0" &&
          typeof toolCallId === "string" &&
          toolCallId.length > 0 &&
          toolCallId.length <= 256 &&
          device !== undefined &&
          entry.device === device &&
          /\.(?:m?js)$/.test(filePath) &&
          page.encoding === "utf8" &&
          page.hashed === false &&
          page.readSpan.total <= FILE_IMPORT_LIMITS.moduleBytes
            ? toolCallId
            : null,
        page: {
          path: page.path,
          fileVersion: page.fileVersion,
          encoding: page.encoding,
          content: page.content,
          readSpan: { ...page.readSpan },
          ...(page.range ? { range: { ...page.range } } : {}),
          ...(page.nextRead ? { nextRead: { ...page.nextRead } } : {}),
        },
        reread,
        ...(reread &&
          fileVersion &&
          !entry.finishedReview &&
          !args.hashed &&
          !args.raw &&
          (args.column ?? 1) === 1 &&
          boundedSection(args.offset, args.limit) &&
          page.truncated &&
          !page.sourceRecovery &&
          page.range?.startLine === args.offset &&
          page.nextRead?.fileVersion === fileVersion &&
          (page.nextRead.column ?? 1) === 1 &&
          page.nextRead.offset === page.range.endLine + 1 &&
          page.nextRead.offset < args.offset + args.limit &&
          page.content?.endsWith("\n") && {
            clippedReview: {
              offset: args.offset,
              limit: args.limit,
              size: page.size,
              span: { ...page.readSpan },
              fingerprint: pageFingerprint(page),
            },
          }),
        restoring: restoringPage,
      });
    }
    entry.lastReadRequest = this.visibleRequest;
    const withheld = wouldOmitReadFileContent(page);
    // Other successful pages reset delivery retries, but cannot make an
    // identical rejected excerpt projectable. Remember only version-local
    // fingerprints for feedback. They never change read admission or coverage.
    let repeatedOmission = false;
    if (withheld && fileVersion && typeof page.content === "string") {
      const omitted = (entry.omittedPages ??= new Set());
      const fingerprint = pageFingerprint(page);
      repeatedOmission = omitted.has(fingerprint);
      omitted.add(fingerprint);
      if (omitted.size > 16) omitted.delete(omitted.values().next().value);
    }
    // Coverage alone cannot restore source code after compaction. Keep bounded
    // observed pages for every file type, not only large Markdown outlines.
    // Label truncation explicitly; a retained prefix is not the whole range.
    if (typeof page.content === "string" && page.content) {
      const excerpt = withheld
        ? {
            range: page.range,
            contentOmitted: true,
            contentOmittedChars: page.content.length,
          }
        : {
            range: page.range,
            content: page.content.slice(0, 3000),
            contentTruncated: page.content.length > 3000,
          };
      const rangeKey = JSON.stringify(page.range);
      const previous = entry.excerpts.filter(
        (item) => JSON.stringify(item.range) !== rangeKey,
      );
      // Keep the newest page, plus one previously delivered call/signature.
      // Do not copy text into another channel or revive withheld content.
      const anchor =
        this.retainInterface &&
        !withheld &&
        previous.find(
          (item) =>
            !item.contentOmitted &&
            /(?:\b(?:export|interface|function|class)\s+\w+|\.\w+\s*\()/.test(
              item.content || "",
            ),
        );
      entry.excerpts = anchor
        ? [anchor, excerpt]
        : [...previous, excerpt].slice(-2);
    }
    const allRead =
      entry.confirmedSpans[0]?.[0] === 0 &&
      entry.confirmedSpans[0][1] >= page.readSpan.total;
    // A read of the tail alone must never imply coverage of earlier sections.
    const previousEnd = entry.summary?.readThrough || 0;
    const updateCursor =
      this.visiblePages === null && page.readSpan.end >= previousEnd;
    entry.summary = {
      ...entry.summary,
      path: filePath,
      ...(page.encoding ? { encoding: page.encoding } : {}),
      ...(updateCursor
        ? {
            lastReadRange: page.range,
            readThrough: page.readSpan.end,
            nextRead: page.nextRead || null,
          }
        : {}),
      reachedEnd: allRead,
      ...(this.visiblePages !== null ? { pendingDelivery: true } : {}),
      ...(page.outline ? { outline: page.outline } : {}),
    };
    if (updateCursor) {
      entry.confirmedCursorEnd = page.readSpan.end;
      entry.confirmedCursor = {
        lastReadRange: page.range,
        nextRead: page.nextRead || null,
      };
    }
    this.progress.delete(key);
    this.progress.set(key, entry);
    // Discard pathological fragmented coverage instead of inventing coverage.
    if (entry.spans.length > 128) this.progress.delete(key);
    while (this.progress.size > MAX_FILES)
      this.progress.delete(this.progress.keys().next().value);
    // Later model calls receive the retained index once as source data; do
    // not also repeat it in every page's content.
    if (hadOutline) delete page.outline;
    // Preserve the exact page boundary, including truncated restored pages.
    // A position in an already delivered version is not always an admissible
    // review. Do not recommend a cursor that recovery would reject.
    if (
      allRead &&
      !newContent &&
      page.nextRead &&
      !isDeepStrictEqual(entry.savedTail?.cursor, page.nextRead) &&
      !this.canContinue(filePath, page.nextRead)
    ) {
      return {
        ...page,
        readProgress: { newContent: false, nextReadPaused: true },
        hint: page.recoveryBlockedRange
          ? `The remaining lines ${page.recoveryBlockedRange.startLine}-${page.recoveryBlockedRange.endLine} cannot be delivered as a complete source excerpt within this bounded recovery read. Use a focused search for a symbol or test description in that region. nextRead is paused.`
          : "This version was already delivered. nextRead marks the page boundary but this read would be paused during recovery. Use visible evidence or a focused search for a missing detail.",
      };
    }
    return {
      ...page,
      ...(unreadRange && !withheld
        ? {
            hint: `Earlier read_file results did not deliver lines ${unreadRange.startLine}-${unreadRange.endLine}. Check that section if needed. ${page.hint ?? ""}`.trim(),
          }
        : {}),
      readProgress: {
        newContent: !withheld && newContent,
        ...(unreadRange && !withheld ? { unreadRange } : {}),
        ...(repeatedOmission ? { repeatedOmission: true } : {}),
      },
    };
  }

  confirmSearches(keys) {
    for (const key of keys) this.deliverySearches.add(key);
    while (this.deliverySearches.size > MAX_DELIVERY_SEARCH_OBSERVATIONS)
      this.deliverySearches.delete(this.deliverySearches.values().next().value);
  }

  record(
    tool,
    result,
    actionable = true,
    deliverySearchArgs = null,
    callId = null,
  ) {
    // The runtime denied this call before execution. Counting its own denial
    // as another duplicate would immediately schedule another "one-turn"
    // pause and prevent read_file from ever becoming available again.
    if (isToolRecoveryPaused(result)) return;
    if (tool === "search_files" && this.batch && deliverySearchArgs) {
      const observations = deliverySearchObservations(
        deliverySearchArgs,
        result,
      );
      if (observations.length === 0) return;
      const unseen = observations.filter(
        (key) => !this.deliverySearches.has(key),
      );
      if (unseen.length === 0) {
        this.batch.repeatedSearch = true;
        if (result.matches?.length) this.batch.reusedEvidence = true;
      } else this.batch.freshSearch = true;
      // The same source match may carry a different, still valid page when
      // search context changes. Track its cursor separately from progress.
      const cursors = new Map();
      for (const [index, match] of (result.matches ?? []).entries()) {
        const next = match.nextRead;
        if (
          !next ||
          next.fileVersion !== result.fileVersion ||
          next.encoding !== result.encoding ||
          (!next.fileVersion && this.deliverySearches.has(observations[index]))
        )
          continue;
        if (this.visiblePages === null)
          this.recordSearchRead(result.path, next);
        else if (cursors.size < MAX_DELIVERY_SEARCH_OBSERVATIONS)
          cursors.set(observations[index], { ...next });
      }
      if (this.visiblePages === null) {
        this.confirmSearches(unseen);
      } else if (callId) {
        this.pendingSearches.set(callId, {
          args: deliverySearchArgs,
          keys: new Set(unseen.slice(-MAX_DELIVERY_SEARCH_OBSERVATIONS)),
          path: result.path,
          cursors,
        });
      }
      return;
    }
    if (
      tool === "read_file" &&
      result?.code === "CC_READ_SOURCE_NOT_DELIVERED"
    ) {
      // A delivery limit applies to one file. The rest of the batch can
      // still produce new source or complete an action.
      if (this.batch) this.batch.duplicates++;
      return;
    }
    if (
      !this.batch ||
      result?.error ||
      result?.success === false ||
      result?.isError === true ||
      result?.alreadyApplied === true ||
      result?.changed === false
    )
      return;
    if (tool === "read_file") {
      if (wouldOmitReadFileContent(result)) {
        this.batch.duplicates++;
        return;
      }
      if (result?.readRecovery?.action === "edit-anchor-refresh")
        this.batch.advanced = true;
      if (
        deliverySearchArgs &&
        result?.readRecovery?.action === "context-restore" &&
        result.readProgress?.newContent === false
      ) {
        // Restoring an evicted page is useful, but it is not new coverage.
        this.batch.restoredPage = true;
        this.batch.reusedEvidence = true;
        return;
      }
      if (result?.readRecovery?.action === "context-restore")
        this.batch.advanced = true;
      if (result?.readRecovery?.action === "delivery-retry")
        this.batch.advanced = true;
      if (result?.readProgress?.newContent === true) this.batch.advanced = true;
      if (result?.readProgress?.newContent === false) this.batch.duplicates++;
    } else if (
      tool === "run_code" ||
      tool === "run_shell" ||
      tool === "check_shell"
    ) {
      // Arbitrary code may just dump the same file again. Compare returned
      // evidence, not code spelling or timings. Never cache/skip execution:
      // identical stdout does not imply identical filesystem side effects.
      // Foreground shell output is normalized to `output`, while background
      // polling exposes the same evidence as stdout/stderr. Inspect all
      // supported fields so check_shell cannot bypass the repeated-output
      // backstop merely by using a different transport shape.
      const outputParts = [
        result?.output,
        result?.stdout,
        result?.stderr,
      ].filter((value) => typeof value === "string");
      const output = outputParts.length ? outputParts.join("\n") : null;
      const identity = hostToolOutputIdentity(result);
      // A JSON-cloned preview has no host-owned identity. Treat a short
      // untrusted preview as fresh evidence so it cannot preserve a previous
      // duplicate batch count or borrow the original output fingerprint.
      if (
        output !== null &&
        output.length < 8000 &&
        !(identity?.chars >= 8000)
      ) {
        this.batch.advanced = true;
      }
      if (
        output !== null &&
        (output.length >= 8000 || identity?.chars >= 8000)
      ) {
        const fingerprint = identity
          ? `${identity.chars}:${identity.digest}`
          : createHash("sha256").update(output).digest("hex");
        if (this.largeOutputs.has(fingerprint)) this.batch.duplicates++;
        else {
          this.largeOutputs.add(fingerprint);
          this.batch.advanced = true;
          while (this.largeOutputs.size > 64)
            this.largeOutputs.delete(this.largeOutputs.values().next().value);
        }
      }
    } else if (actionable && !EXPLORATION_TOOLS.has(tool)) {
      this.batch.substantive = true;
    }
  }

  finishBatch() {
    if (!this.batch) return;
    // Mixed searches can legitimately reveal new hits. A reminder after
    // sustained reuse is advisory only, independent of admission and stalls.
    this.deliveryReuseBatches =
      this.batch.reusedEvidence &&
      !this.batch.advanced &&
      !this.batch.substantive
        ? this.deliveryReuseBatches + 1
        : 0;
    // An authorized restore must still break the hard duplicate streak.
    if (
      this.batch.advanced ||
      this.batch.substantive ||
      this.batch.restoredPage
    ) {
      this.repeatedBatches = 0;
      this.repeatedSearchBatches = 0;
      this.recoveryOfferedAt = 0;
      if (this.batch.substantive) {
        this.largeOutputs.clear();
        this.deliverySearches.clear();
        this.pendingSearches.clear();
        for (const entry of this.progress.values()) entry.rereads.clear();
      }
    } else {
      if (this.batch.duplicates) this.repeatedBatches++;
      // Keep an existing repeat count across mixed search batches. A fresh
      // focused search can resume progress without erasing repeated work in
      // the same batch.
      if (this.batch.freshSearch && !this.batch.repeatedSearch)
        this.repeatedSearchBatches = 0;
      else if (this.batch.repeatedSearch && !this.batch.freshSearch)
        this.repeatedSearchBatches++;
      // New search findings reset a search loop, not a duplicate read loop.
      this.recoveryOfferedAt = Math.min(
        this.recoveryOfferedAt,
        this.repeatCount,
      );
    }
    this.batch = null;
  }

  get hasUnreadPages() {
    return [...this.progress.values()].some(
      (entry) => entry.summary?.reachedEnd === false,
    );
  }

  get hasRecoveryReads() {
    return (
      this.hasEditRecoveryReads ||
      this.hasUnreadPages ||
      [...this.progress.values()].some(
        (entry) =>
          entry.rereads.size < 3 ||
          (this.visiblePages !== null && entry.confirmedSpans.length > 0),
      )
    );
  }

  canContinue(filePath, args = {}) {
    if (
      this.canRecoverEdit(filePath, args) ||
      this.canFollowSearch(filePath, args) ||
      this.canFollowVisiblePage(filePath, args) ||
      this.canFollowRecoveryRead(filePath, args)
    )
      return true;
    const entry = this.progress.get(keyFor(filePath, args));
    const targeted = boundedSection(args.offset, args.limit);
    // Task recovery tells the model to replace broad discovery with a targeted
    // section read. That section may legitimately live in a file not observed
    // before recovery (for example, a referenced implementation note). Admit
    // the explicitly bounded request while continuing to reject whole-file
    // reads. Once registered, the authorized reader also checks visible bytes
    // and confirmed coverage before restoring a historically delivered region.
    if (!entry) return targeted;
    // A request past EOF cannot turn a previously reviewed suffix into
    // an independent section by inflating the requested line count.
    const totalLines = entry.summary?.lastReadRange?.totalLines;
    const available =
      targeted && Number.isSafeInteger(totalLines)
        ? Math.min(args.limit, totalLines - args.offset + 1)
        : args.limit;
    return (
      entry?.summary?.reachedEnd === false ||
      (entry.rereads.size < 3 && targeted) ||
      this.canRestoreSavedRead(filePath, args, entry) ||
      // A paused tool must pin the prior version. An ordinary, unpinned
      // read may see a new revision, which starts fresh coverage instead.
      (args.fileVersion !== undefined &&
        this.canFinishClippedReview(entry, args)) ||
      (this.visiblePages !== null &&
        independentSection(entry, args.offset, available))
    );
  }

  get recoveryHint() {
    if (
      this.deliveryReuseBatches > 0 &&
      this.deliveryReuseBatches % DELIVERY_REUSE_HINT_INTERVAL === 0
    )
      return "Several turns revisited source already delivered. If the evidence supports an authorized change, save a reviewable part now or correct the existing draft, then verify it. For missing facts use a focused lookup or the exact next page. Do not guess or claim unfinished work is complete.";
    if (this.repeatedSearchBatches && !this.repeatedBatches)
      return "The same file searches returned previously seen evidence. Use the matching source already in context to make the requested change or verify the saved work. If a fact is missing, identify it before another targeted lookup.";
    return this.repeatedBatches >= 1
      ? "Repeated file reads or identical large command outputs detected. Do not switch to run_code/run_shell to dump the same file again. Filter/count locally and print only relevant rows, totals and source line numbers, or use a focused search. The runtime continues unfinished read_file scans automatically and returns use-findings after EOF. Use source evidence actually visible in this request; recover missing details with a specific offset and limit of at most 80 lines. Do not restart a whole-file scan after context compaction; answer once the requested evidence is sufficient."
      : null;
  }

  takeRecoveryTurn() {
    const count = this.repeatCount;
    if (count < 2 || count <= this.recoveryOfferedAt) return false;
    this.recoveryOfferedAt = count;
    return true;
  }

  get progressHint() {
    const entries = [...this.progress.values()].map(({ summary }) => {
      const cursor = { ...summary };
      delete cursor.outline;
      delete cursor.readThrough;
      return cursor;
    });
    while (entries.length && JSON.stringify(entries).length > 6000)
      entries.shift();
    if (entries.length === 0) return null;
    const continuationHint = entries.some(
      (entry) => entry.reachedEnd === false && entry.nextRead,
    )
      ? "Use the supplied nextRead for unfinished scans. "
      : "";
    return (
      READ_PROGRESS_HEADER +
      serializeRetainedContext(entries, 6000) +
      "\n" +
      continuationHint +
      "reachedEnd describes file coverage. Use the findings, a focused search or a targeted read for a missing detail."
    );
  }

  get findingsHint() {
    const entries = [...this.progress.values()]
      .filter(({ summary, excerpts }) => summary?.outline || excerpts?.length)
      .map(({ summary, fileVersion, excerpts }) => ({
        path: summary.path,
        fileVersion,
        ...(summary.encoding ? { encoding: summary.encoding } : {}),
        ...(summary.outline ? { outline: summary.outline } : {}),
        ...(excerpts?.length ? { excerpts: [...excerpts] } : {}),
      }));
    const snippets = [];
    if (this.retainInterface) {
      for (const { summary, fileVersion, interfaceLines } of [
        ...this.progress.values(),
      ].reverse()) {
        if (!summary || !interfaceLines?.size) continue;
        const visible =
          this.visiblePages?.filter(
            (p) => p.path === summary.path && p.fileVersion === fileVersion,
          ) || [];
        const lines = [];
        const snippet = {
          path: summary.path,
          fileVersion,
          interfaceLines: lines,
        };
        for (const [content, { line }] of interfaceLines) {
          if (visible.some((p) => p.content?.includes(content))) continue;
          lines.push({ line, content });
          if (JSON.stringify([...snippets, snippet]).length > 3400) lines.pop();
        }
        if (lines.length) snippets.push(snippet);
      }
    }
    const budget =
      10000 - (snippets.length ? JSON.stringify(snippets).length + 1 : 0);
    while (entries.length && JSON.stringify(entries).length > budget) {
      if (entries.length === 1 && entries[0].excerpts?.length)
        entries[0].excerpts.shift();
      else entries.shift();
    }
    if (snippets.length) {
      // The serializer can omit an opaque or oversized excerpt. Deduplicate
      // against what can actually be sent, not a raw source buffer.
      const projected = serializeRetainedContext(entries, 10000);
      for (const snippet of snippets) {
        snippet.interfaceLines = snippet.interfaceLines.filter(
          ({ content }) =>
            !projected.includes(JSON.stringify(content).slice(1, -1)),
        );
        if (snippet.interfaceLines.length) entries.push(snippet);
      }
    }
    return entries.length
      ? RETAINED_READ_EXCERPTS_HEADER + serializeRetainedContext(entries, 10000)
      : null;
  }

  get stalled() {
    // Only a model that ignores both automatic continuation and the retained
    // findings reaches this backstop. Never label such a run completed.
    return this.repeatCount >= 6;
  }

  get repeatCount() {
    return Math.max(this.repeatedBatches, this.repeatedSearchBatches);
  }
}
