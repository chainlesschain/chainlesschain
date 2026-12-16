import fs from "node:fs";
import { isProtected } from "@chainlesschain/context-memory-kernel";
import { raceWithAbort, throwIfAborted } from "./abort-utils.js";
import { recoverCompleteSourceRead } from "./source-read-recovery.js";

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

export function readRegularFileForPages(path, before, signal) {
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
    return bytes.toString("utf8");
  });
}

/** Stream to a raw line/column cursor. Keep at most a chunk and one response page. */
export function readLargeTextPage(
  path,
  before,
  signal,
  args,
  maxChars,
  measureBytes = false,
) {
  return withStableReadFile(path, before, signal, async (descriptor) => {
    const buffer = Buffer.allocUnsafe(READ_FILE_CHUNK_BYTES);
    const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
    let position = 0,
      line = 1,
      skip = (args.column ?? 1) - 1,
      skipped = 0,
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
      position += bytesRead;
      const chunk = decoder.decode(buffer.subarray(0, bytesRead), {
        stream: position < before.size,
      });
      let start = 0;
      while (line < args.offset) {
        const newline = chunk.indexOf("\n", start);
        if (newline < 0) break;
        line++;
        start = newline + 1;
      }
      if (line < args.offset) continue;
      if (skip) {
        const newline = chunk.indexOf("\n", start);
        const count = Math.min(
          skip,
          (newline < 0 ? chunk.length : newline) - start,
        );
        start += count;
        skipped += count;
        skip = start === newline ? 0 : skip - count;
      }
      text += chunk.slice(start);
    }
    const page = buildReadFilePage(
      text,
      { ...args, offset: 1, column: 1 },
      { filePath: path, maxChars, measureBytes },
    );
    if (page.error) return page;
    // Totals in a bounded slice are local. Only report global lines we saw.
    page.fileVersion = `${before.size}:${before.mtimeMs}:${before.ctimeMs}`;
    delete page.readSpan;
    page.range.startLine += line - 1;
    page.range.endLine += line - 1;
    if (position === before.size) page.range.totalLines += line - 1;
    else delete page.range.totalLines;
    if (page.nextRead) {
      if (page.nextRead.offset === 1 && skipped)
        page.nextRead.column = (page.nextRead.column ?? 1) + skipped;
      page.nextRead.offset += line - 1;
    }
    return page;
  });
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
  const skipped = Math.min(column - 1, selected[0]?.length || 0);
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
  const recovered = recoverCompleteSourceRead(page, rendered, args, maxChars);
  return measureBytes &&
    recovered !== page &&
    serializedLength(recovered) > maxChars - 2048
    ? page
    : recovered;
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
    const value = {
      path: result.path,
      range: result.range,
      ...(result.toolTelemetryRecord?.timestamp
        ? { readAt: result.toolTelemetryRecord.timestamp }
        : {}),
      ...(result.nextRead ? { nextRead: result.nextRead } : {}),
      contentOmitted: true,
      hint: "File content compacted. Continue with nextRead; re-read only a needed earlier section.",
    };
    let summary = JSON.stringify(value);
    if (summary.length > maxChars) {
      delete value.hint;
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
  const summaries = new Map();
  const paths = new Set();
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
    summaries.set(index, message);
    for (const entry of entries) paths.add(entry.path);
  }
  if (summaries.size < 2) return messages;
  const entries = collectFileReadProgress(summaries.values());
  // The collector is bounded. Never remove a file's only surviving cursor.
  if (entries.length !== paths.size) return messages;
  const last = [...summaries.keys()].at(-1);
  return messages.flatMap((message, index) => {
    if (!summaries.has(index)) return [message];
    if (index !== last) return [];
    return [
      {
        role: "assistant",
        content: CANONICAL_SUMMARY_PREFIX + formatFileReadProgress(entries),
      },
    ];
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

/** Bounded historical cursors that survive full summarization and truncation. */
export function collectFileReadProgress(messages) {
  const byPath = new Map();
  const retain = (value) => {
    if (
      typeof value?.path !== "string" ||
      value.path.length > 1024 ||
      !Number.isSafeInteger(value.range?.startLine) ||
      !Number.isSafeInteger(value.range?.endLine) ||
      !Number.isSafeInteger(value.range?.totalLines)
    )
      return;
    const entry = {
      path: value.path,
      range: {
        startLine: value.range.startLine,
        endLine: value.range.endLine,
        totalLines: value.range.totalLines,
      },
      ...(value.nextRead ? { nextRead: value.nextRead } : {}),
      readAt: Number.isFinite(
        value.readAt ?? value.toolTelemetryRecord?.timestamp,
      )
        ? (value.readAt ?? value.toolTelemetryRecord.timestamp)
        : 0,
    };
    if (JSON.stringify(entry).length > 1400) return;
    // Kernel summaries are placed at the first dropped parent's position.
    // Older retained tool messages can therefore appear AFTER a newer cursor.
    if ((byPath.get(value.path)?.readAt || 0) > entry.readAt) return;
    byPath.delete(value.path);
    byPath.set(value.path, entry);
    if (byPath.size > 12) byPath.delete(byPath.keys().next().value);
  };
  for (const message of messages) {
    if (typeof message?.content !== "string") continue;
    try {
      if (message.role === "tool") {
        const value = JSON.parse(message.content.split("\n\n[Budget ")[0]);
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
