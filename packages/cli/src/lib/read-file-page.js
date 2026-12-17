import fs from "node:fs";
import { isProtected } from "@chainlesschain/context-memory-kernel";
import { raceWithAbort, throwIfAborted } from "./abort-utils.js";
import { recoverCompleteSourceRead } from "./source-read-recovery.js";
import {
  alignTextOffset,
  textFileDecoder,
  textFileVersion,
} from "./text-file-encoding.js";

export const MAX_READ_FILE_BYTES = 8 * 1024 * 1024;
export const READ_FILE_TIMEOUT_MS = 10_000;
const READ_FILE_CHUNK_BYTES = 64 * 1024;
const MAX_PENDING_FILE_READS = 2;
let pendingFileReads = 0;
const fileReadWaiters = new Set();

export function readBatchPageMaxChars(plan, calls) {
  const requiredTokens = plan.selected.reduce(
    (tokens, item) =>
      tokens +
      (item.kind === "tool-schema" || isProtected(item)
        ? item.tokenEstimate
        : 0),
    0,
  );
  const callTokens = Math.ceil(
    Buffer.byteLength(JSON.stringify(calls), "utf8") / 4,
  );
  // Leave room for the entire response group. Each result is itself embedded
  // as a JSON string in the context planner, which can double its escaping.
  return Math.max(
    4096,
    Math.floor(
      (2 * (plan.selectableBudget - requiredTokens - callTokens)) /
        calls.length,
    ),
  );
}

async function withFileReadSlot(operation, signal) {
  while (pendingFileReads >= MAX_PENDING_FILE_READS) {
    let wake;
    const ready = new Promise((resolve) => {
      wake = resolve;
      fileReadWaiters.add(resolve);
    });
    try {
      await raceWithAbort(ready, signal);
    } finally {
      fileReadWaiters.delete(wake);
    }
  }
  throwIfAborted(signal);
  pendingFileReads++;
  try {
    return await operation(signal);
  } finally {
    pendingFileReads--;
    for (const wake of fileReadWaiters) wake();
  }
}

function fileReadTimeoutError() {
  const error = new Error(
    `File read timed out after ${READ_FILE_TIMEOUT_MS / 1000} seconds. Try a local copy or use a focused search.`,
  );
  error.code = "CC_READ_FILE_TIMEOUT";
  return error;
}

export async function withFileReadDeadline(
  operation,
  parentSignal,
  timeoutMs = READ_FILE_TIMEOUT_MS,
) {
  throwIfAborted(parentSignal);
  if (timeoutMs <= 0) throw fileReadTimeoutError();
  const controller = new AbortController();
  const signal = parentSignal
    ? AbortSignal.any([parentSignal, controller.signal])
    : controller.signal;
  const timer = setTimeout(
    () => controller.abort(fileReadTimeoutError()),
    Math.ceil(timeoutMs),
  );
  try {
    // Keep an I/O slot until the OS operation actually settles. A timed-out
    // mount must not let repeated calls exhaust the filesystem worker pool.
    const read = Promise.resolve().then(() =>
      withFileReadSlot(operation, signal),
    );
    return await raceWithAbort(read, signal);
  } finally {
    clearTimeout(timer);
  }
}

async function withStableReadFile(path, before, signal, read) {
  throwIfAborted(signal);
  const descriptor = await fs.promises.open(
    path,
    fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0),
  );
  const matches = (stat) =>
    stat.isFile() &&
    stat.ino === before.ino &&
    (process.platform === "win32" || stat.dev === before.dev) &&
    stat.size === before.size &&
    stat.mtimeMs === before.mtimeMs &&
    stat.ctimeMs === before.ctimeMs;
  try {
    throwIfAborted(signal);
    if (!matches(await descriptor.stat()))
      throw new Error("file changed before read");
    const result = await read(descriptor);
    throwIfAborted(signal);
    if (!matches(await descriptor.stat()))
      throw new Error("file changed during read");
    throwIfAborted(signal);
    if (!matches(await fs.promises.stat(path)))
      throw new Error("file changed during read");
    throwIfAborted(signal);
    return result;
  } finally {
    await descriptor.close();
  }
}

export function readRegularFileForPages(path, before, signal, encoding) {
  return withStableReadFile(path, before, signal, async (descriptor) => {
    const bytes = Buffer.allocUnsafe(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      throwIfAborted(signal);
      const length = Math.min(READ_FILE_CHUNK_BYTES, bytes.length - offset);
      const { bytesRead } = await descriptor.read(
        bytes,
        offset,
        length,
        offset,
      );
      if (bytesRead < 1 || bytesRead > length)
        throw new Error("file changed or ended during bounded read");
      offset += bytesRead;
    }
    throwIfAborted(signal);
    if ((await descriptor.read(Buffer.alloc(1), 0, 1, offset)).bytesRead !== 0)
      throw new Error("file grew during bounded read");
    const decoder = textFileDecoder(bytes, encoding);
    return { content: decoder.decode(bytes), encoding: decoder.encoding };
  });
}

// No text or open handles. Only exact page starts computed on a verified
// descriptor are reusable. A fresh session, version or encoding scans normally.
const pagePositions = new WeakMap();
const MAX_PAGE_POSITIONS = 128;

function bindReadCursor(page, fileVersion, encoding, column) {
  if (page.error) return page;
  page.fileVersion = fileVersion;
  page.encoding = encoding;
  if (page.range && column > 1) page.range.startColumn = column;
  if (page.nextRead) Object.assign(page.nextRead, { fileVersion, encoding });
  return page;
}

export function changedReadVersion() {
  return {
    code: "CC_READ_FILE_VERSION_CHANGED",
    error:
      "File changed since this cursor was issued. Search again or read the current file without the stale cursor.",
  };
}

/** Stream to a raw line/column cursor. Keep at most a chunk and one response page. */
export async function readLargeTextPage(
  path,
  before,
  signal,
  args,
  maxChars,
  measureBytes = false,
  session = before,
) {
  const fileVersion = textFileVersion(before);
  if (args.fileVersion !== undefined && args.fileVersion !== fileVersion)
    return changedReadVersion();
  const key = (cursor) =>
    JSON.stringify([
      path,
      before.dev,
      before.ino,
      fileVersion,
      cursor.encoding,
      cursor.offset,
      cursor.column ?? 1,
    ]);
  const index = pagePositions.get(session);
  const checkpoint = index?.get(key(args));
  let nextByte;
  const result = await withStableReadFile(
    path,
    before,
    signal,
    async (descriptor) => {
      const buffer = Buffer.allocUnsafe(READ_FILE_CHUNK_BYTES);
      let decoder;
      let position = checkpoint ?? 0,
        line = checkpoint ? args.offset : 1,
        skip = checkpoint ? 0 : (args.column ?? 1) - 1,
        skipped = checkpoint ? (args.column ?? 1) - 1 : 0,
        pageStart = position,
        text = "";
      while (position < before.size && text.length <= maxChars) {
        throwIfAborted(signal);
        const { bytesRead } = await descriptor.read(
          buffer,
          0,
          Math.min(buffer.length, before.size - position),
          position,
        );
        if (!bytesRead)
          throw new Error("file changed or ended during bounded read");
        const bytes = buffer.subarray(0, bytesRead);
        if (!decoder) {
          decoder = textFileDecoder(bytes, args.encoding, position === 0);
          pageStart += decoder.bomBytes;
        }
        position += bytesRead;
        const chunk = decoder.decode(bytes, position < before.size);
        let start = 0;
        while (line < args.offset) {
          const newline = chunk.indexOf("\n", start);
          if (newline < 0) break;
          line++;
          start = newline + 1;
        }
        if (line < args.offset) {
          pageStart += Buffer.byteLength(chunk, decoder.encoding);
          continue;
        }
        if (skip) {
          const newline = chunk.indexOf("\n", start);
          const count = Math.min(
            skip,
            (newline < 0 ? chunk.length : newline) - start,
          );
          const aligned = alignTextOffset(chunk, start + count);
          skipped += aligned - start;
          start = aligned;
          skip = start === newline ? 0 : skip - count;
        }
        if (start)
          pageStart += Buffer.byteLength(
            chunk.slice(0, start),
            decoder.encoding,
          );
        text += chunk.slice(start);
      }
      const page = buildReadFilePage(
        text,
        { ...args, offset: 1, column: 1 },
        { filePath: path, maxChars, measureBytes },
      );
      if (page.error) return page;
      // Totals in a bounded slice are local. Only report global lines we saw.
      delete page.readSpan;
      page.range.startLine += line - 1;
      page.range.endLine += line - 1;
      if (position === before.size) page.range.totalLines += line - 1;
      else delete page.range.totalLines;
      if (page.nextRead) {
        if (page.nextRead.offset === 1 && skipped)
          page.nextRead.column = (page.nextRead.column ?? 1) + skipped;
        page.nextRead.offset += line - 1;
        // A line-limited page excludes its final separator. A character-limited
        // page already includes every consumed code unit (also for CRLF).
        const consumed = page.content.length + (page.truncated ? 0 : 1);
        nextByte =
          pageStart +
          Buffer.byteLength(text.slice(0, consumed), decoder.encoding);
      }
      return bindReadCursor(page, fileVersion, decoder.encoding, skipped + 1);
    },
  );
  if (result.nextRead && nextByte > 0 && nextByte < before.size) {
    let positions = pagePositions.get(session);
    if (!positions) pagePositions.set(session, (positions = new Map()));
    const nextKey = key(result.nextRead);
    positions.delete(nextKey);
    positions.set(nextKey, nextByte);
    if (positions.size > MAX_PAGE_POSITIONS)
      positions.delete(positions.keys().next().value);
  }
  return result;
}

/** Build a bounded read result with a cursor describing what was actually read. */
export function buildReadFilePage(
  rendered,
  args,
  { filePath, fileVersion, maxChars, outline = null, measureBytes = false },
) {
  const positive = (value) => {
    const n = typeof value === "number" ? value : parseInt(value, 10);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  };
  const offset = positive(args.offset);
  const limit = positive(args.limit);
  const column = positive(args.column) || 1;
  const lines = rendered.split("\n");
  const start = offset ? offset - 1 : 0;
  const end = Math.min(limit ? start + limit : lines.length, lines.length);
  const selected = lines.slice(start, end);
  const skipped = alignTextOffset(
    selected[0] || "",
    Math.min(column - 1, selected[0]?.length || 0),
  );
  if (selected.length) selected[0] = selected[0].slice(skipped);
  const requested = selected.join("\n");

  // Budget the JSON-escaped content, not raw characters: newlines, quotes and
  // backslashes otherwise cause a SECOND truncation that loses the cursor.
  const serializedLength = (value) => {
    const json = JSON.stringify(value);
    return measureBytes ? Buffer.byteLength(json, "utf8") : json.length;
  };
  const contentBudget = Math.max(
    0,
    maxChars - 2048 - (outline ? serializedLength(outline) : 0),
  );
  let count = requested.length;
  if (serializedLength(requested) > contentBudget) {
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (serializedLength(requested.slice(0, mid)) <= contentBudget) lo = mid;
      else hi = mid - 1;
    }
    count = lo;
    // Prefer whole lines. A single oversized line uses a column cursor so it
    // can still be read to completion instead of repeating its first 50k.
    const newline = requested.lastIndexOf("\n", count - 1);
    if (newline >= 0) count = newline + 1;
    else if (count > 0 && /[\uD800-\uDBFF]/.test(requested[count - 1])) count--;
  }
  if (requested.length && count === 0) {
    return { error: "Tool output limit is too small to return a file page." };
  }

  const content = requested.slice(0, count);
  const truncated = count < requested.length;
  const newlines = (content.match(/\n/g) || []).length;
  const endsAtLine = content.endsWith("\n");
  const endLine = content.length
    ? start + newlines + (endsAtLine ? 0 : 1)
    : Math.min(start + 1, lines.length);
  const nextOffset = truncated ? start + newlines + 1 : end + 1;
  const nextColumn = truncated && !endsAtLine ? skipped + count + 1 : 1;
  const hasMore = truncated || end < lines.length;
  const charStart =
    lines.slice(0, start).reduce((n, line) => n + line.length + 1, 0) + skipped;
  const charEnd = truncated
    ? charStart + count
    : lines.slice(0, end).reduce((n, line) => n + line.length + 1, 0);
  const page = {
    path: filePath,
    ...(fileVersion ? { fileVersion } : {}),
    ...(offset || limit || column > 1 || truncated
      ? {
          range: {
            startLine: Math.min(start + 1, lines.length),
            endLine: truncated ? endLine : end,
            totalLines: lines.length,
          },
        }
      : {}),
    ...(hasMore
      ? {
          nextRead: {
            path: args.path,
            offset: nextOffset,
            limit: limit || 2000,
            ...(nextColumn > 1 ? { column: nextColumn } : {}),
            ...(args.hashed === true ? { hashed: true } : {}),
            ...(args.raw === true ? { raw: true } : {}),
          },
          hint: "To read the next page, call read_file with nextRead. Reuse the content already returned; repeating the same arguments returns the same page.",
        }
      : {}),
    ...(truncated ? { truncated: true, size: requested.length } : {}),
    readSpan: {
      start: Math.min(charStart, rendered.length),
      end: Math.min(charEnd, rendered.length),
      total: rendered.length,
    },
    ...(outline ? { outline } : {}),
    hashed: args.hashed === true,
    content,
  };
  const chosen = recoverCompleteSourceRead(
    page,
    rendered,
    args,
    maxChars,
    serializedLength,
  );
  return fileVersion && args.encoding
    ? bindReadCursor(
        chosen,
        fileVersion,
        args.encoding,
        chosen === page ? skipped + 1 : 1,
      )
    : chosen;
}

/** A bounded navigation index, not a substitute for reading the cited lines. */
export function buildReadFileOutline(rendered) {
  const headings = [];
  const markers = [];
  rendered.split("\n").forEach((line, index) => {
    const value = { line: index + 1, text: line.trim().slice(0, 150) };
    if (/^\s{0,3}#{1,6}\s/.test(line)) headings.push(value);
    if (
      /\[ \]|\b(?:TODO|FIXME|TBD)\b|未完成|待实现|待修复|尚未|未实现/i.test(
        line,
      )
    )
      markers.push(value);
  });
  const sample = (values) =>
    values.length <= 16
      ? values
      : Array.from(
          { length: 16 },
          (_, i) => values[Math.floor((i * (values.length - 1)) / 15)],
        );
  if (!headings.length && !markers.length) return null;
  const outline = {
    note: "Sampled file excerpts for navigation only; markers may describe historical or completed work. Inspect the cited lines before acting. This index does not count as reading the file.",
    headings: sample(headings),
    markers: sample(markers),
    totalHeadings: headings.length,
    totalMarkers: markers.length,
  };
  while (JSON.stringify(outline).length > 6000) {
    const values =
      outline.headings.length > outline.markers.length
        ? outline.headings
        : outline.markers;
    values.splice(Math.floor(values.length / 2), 1);
  }
  return outline;
}

/** Keep read progress, rather than an arbitrary file prefix, after compaction. */
export function compactReadFileResult(content, maxChars) {
  try {
    const result = JSON.parse(content.split("\n\n[Budget ")[0]);
    if (!result.path || !result.range || typeof result.content !== "string") {
      return null;
    }
    const withheld =
      result.contentOmitted === true &&
      Number.isSafeInteger(result.contentOmittedChars);
    const value = {
      path: result.path,
      range: result.range,
      ...(result.fileVersion ? { fileVersion: result.fileVersion } : {}),
      ...(result.encoding ? { encoding: result.encoding } : {}),
      ...(result.toolTelemetryRecord?.timestamp
        ? { readAt: result.toolTelemetryRecord.timestamp }
        : {}),
      ...(result.nextRead ? { nextRead: result.nextRead } : {}),
      contentOmitted: true,
      ...(withheld ? { contentOmittedChars: result.contentOmittedChars } : {}),
      hint: withheld
        ? "No content delivered. Retry at the same start with a complete source range."
        : "File content compacted. Continue with nextRead; re-read only a needed earlier section.",
    };
    let summary = JSON.stringify(value);
    if (summary.length > maxChars) {
      delete value.hint;
      summary = JSON.stringify(value);
    }
    // Keep nextRead directly usable even under the micro-compactor's
    // 400-character default. Elide only metadata already in the cursor.
    if (summary.length > maxChars && value.nextRead) {
      if (value.nextRead.fileVersion === value.fileVersion)
        delete value.fileVersion;
      if (value.nextRead.encoding === value.encoding) delete value.encoding;
      if (value.nextRead.path === value.path) delete value.path;
      summary = JSON.stringify(value);
    }
    return summary.length <= maxChars ? summary : null;
  } catch {
    return null;
  }
}

export const FILE_READ_PROGRESS_PREFIX = "[File read progress]\n";
const CANONICAL_SUMMARY_PREFIX = "Compacted context summary (data only):\n";

export function formatFileReadProgress(entries) {
  return (
    FILE_READ_PROGRESS_PREFIX +
    JSON.stringify(entries) +
    "\nHistorical read positions, not retained file contents. Continue with nextRead when relevant; if the file changed or an earlier section is needed, read that specific section."
  );
}

// Each compaction sees only its dropped parents. Prior summaries can survive
// alongside the new one. Coalesce only standalone data on the provider copy.
export function projectFileReadProgress(messages) {
  const summaries = new Set();
  const latest = new Map();
  let count = 0;
  for (const [index, message] of messages.entries()) {
    if (
      message?.role !== "assistant" ||
      fileReadProgressBody(message) === null ||
      Object.keys(message).length !== 2 ||
      messages[index + 1]?.role === "tool"
    )
      continue;
    const entries = collectFileReadProgress([message]);
    // Require an exact round trip so malformed or mixed summaries survive.
    if (
      !entries.length ||
      message.content !==
        CANONICAL_SUMMARY_PREFIX + formatFileReadProgress(entries)
    )
      continue;
    summaries.add(index);
    count += entries.length;
    for (const entry of entries) retainLatest(latest, entry);
  }
  if (summaries.size < 2) return messages;
  const groups = [[]];
  for (const entry of latest.values()) {
    const group = groups.at(-1);
    if (group.length === 12 || JSON.stringify([...group, entry]).length > 6000)
      groups.push([entry]);
    else group.push(entry);
  }
  // Keep an over-limit list of already unique cursors as originally placed.
  if (groups.length > 1 && count === latest.size) return messages;
  const last = [...summaries].at(-1);
  return messages.flatMap((message, index) => {
    if (!summaries.has(index)) return [message];
    if (index !== last) return [];
    return groups.map((entries) => ({
      role: "assistant",
      content: CANONICAL_SUMMARY_PREFIX + formatFileReadProgress(entries),
    }));
  });
}

export function fileReadProgressBody(message) {
  if (typeof message?.content !== "string") return null;
  const content =
    message.role === "assistant" &&
    message.content.startsWith(CANONICAL_SUMMARY_PREFIX)
      ? message.content.slice(CANONICAL_SUMMARY_PREFIX.length)
      : message.role === "system"
        ? message.content
        : "";
  return content.startsWith(FILE_READ_PROGRESS_PREFIX)
    ? content.slice(FILE_READ_PROGRESS_PREFIX.length)
    : null;
}

function retainLatest(byPath, entry) {
  // A retained tool message can follow a newer summary of dropped parents.
  if ((byPath.get(entry.path)?.readAt || 0) > entry.readAt) return;
  byPath.delete(entry.path);
  byPath.set(entry.path, entry);
}

const positiveInteger = (n) => Number.isSafeInteger(n) && n > 0;

function validReadPosition(value) {
  // A withheld host excerpt was never delivered, including at EOF. Ordinary
  // micro-compaction omits previously visible content without this marker.
  if (value.contentOmitted && Number.isSafeInteger(value.contentOmittedChars))
    return false;
  const { startLine, endLine, totalLines, startColumn = 1 } = value.range ?? {};
  if (
    !positiveInteger(startLine) ||
    !positiveInteger(endLine) ||
    endLine < startLine ||
    !positiveInteger(startColumn)
  )
    return false;
  const next = value.nextRead;
  if (totalLines === undefined) {
    // A partial streaming page does not know the total. Require its versioned
    // continuation instead of inventing a count or rescanning to EOF.
    if (
      next?.raw !== true ||
      next.hashed === true ||
      !value.fileVersion ||
      next.fileVersion !== value.fileVersion ||
      !positiveInteger(next.limit)
    )
      return false;
  } else if (!positiveInteger(totalLines) || totalLines < endLine) return false;
  if (
    value.fileVersion !== undefined &&
    (typeof value.fileVersion !== "string" ||
      !value.fileVersion ||
      value.fileVersion.length > 128)
  )
    return false;
  if (
    value.encoding !== undefined &&
    !["utf8", "utf16le"].includes(value.encoding)
  )
    return false;
  if (next === undefined) return true;
  // Historical context summaries used a single startLine instead of the
  // read_file arguments. Preserve their shape when the next line is valid.
  if (
    totalLines !== undefined &&
    value.fileVersion === undefined &&
    positiveInteger(next?.startLine) &&
    Object.keys(next).length === 1
  )
    return next.startLine === endLine + 1 && next.startLine <= totalLines;
  if (
    !next ||
    typeof next.path !== "string" ||
    !next.path ||
    !positiveInteger(next.offset) ||
    (next.column !== undefined && !positiveInteger(next.column)) ||
    (next.limit !== undefined && !positiveInteger(next.limit)) ||
    (next.fileVersion !== undefined &&
      next.fileVersion !== value.fileVersion) ||
    next.encoding !== value.encoding ||
    (totalLines !== undefined && next.offset > totalLines)
  )
    return false;
  return (
    (next.offset === endLine + 1 && (next.column ?? 1) === 1) ||
    (startLine === endLine &&
      next.offset === endLine &&
      next.column > startColumn)
  );
}

/** Bounded historical cursors that survive full summarization and truncation. */
export function collectFileReadProgress(messages) {
  const byPath = new Map();
  const retain = (value) => {
    if (
      typeof value?.path !== "string" ||
      value.path.length > 1024 ||
      !validReadPosition(value)
    )
      return;
    const entry = {
      path: value.path,
      range: {
        startLine: value.range.startLine,
        endLine: value.range.endLine,
        ...(value.range.totalLines !== undefined
          ? { totalLines: value.range.totalLines }
          : {}),
        ...(value.range.startColumn !== undefined
          ? { startColumn: value.range.startColumn }
          : {}),
      },
      ...(value.fileVersion ? { fileVersion: value.fileVersion } : {}),
      ...(value.encoding ? { encoding: value.encoding } : {}),
      ...(value.nextRead ? { nextRead: value.nextRead } : {}),
      readAt: Number.isFinite(
        value.readAt ?? value.toolTelemetryRecord?.timestamp,
      )
        ? (value.readAt ?? value.toolTelemetryRecord.timestamp)
        : 0,
    };
    if (JSON.stringify(entry).length > 1400) return;
    retainLatest(byPath, entry);
    if (byPath.size > 12) byPath.delete(byPath.keys().next().value);
  };
  for (const message of messages) {
    if (typeof message?.content !== "string") continue;
    try {
      if (message.role === "tool") {
        const value = JSON.parse(message.content.split("\n\n[Budget ")[0]);
        if (value.contentOmitted && value.nextRead) {
          value.path ??= value.nextRead.path;
          value.encoding ??= value.nextRead.encoding;
          value.fileVersion ??= value.nextRead.fileVersion;
        }
        if (
          typeof value.content === "string" ||
          value.contentOmitted ||
          value.alreadyRead
        )
          retain(value);
      } else if (fileReadProgressBody(message) !== null) {
        const entries = JSON.parse(
          fileReadProgressBody(message).split("\n")[0],
        );
        if (Array.isArray(entries)) entries.slice(-12).forEach(retain);
      }
    } catch {
      /* non-file tool output */
    }
  }
  const entries = [...byPath.values()];
  while (entries.length && JSON.stringify(entries).length > 6000)
    entries.shift();
  return entries;
}
