import fs from "node:fs";
import {
  alignTextOffset,
  textFileDecoder,
  textFileVersion,
} from "./text-file-encoding.js";
import { parentPort, workerData } from "node:worker_threads";

// Large single lines are scanned in overlapping windows, never accumulated in
// full. Literal queries up to 2048 characters cross windows without omissions.
// Regex is explicitly window-scoped and isolated here so ReDoS cannot hang the
// agent. The parent enforces a deadline and a worker heap budget.
const WINDOW = 65536;
const OVERLAP = 4096;
const {
  file,
  pattern,
  regex,
  caseSensitive,
  offset,
  maxMatches,
  contextChars,
  encoding,
  pageBudget,
} = workerData;
const matches = [];
const PAGE_CHARS = 24000;
// Keep only what could fit on a result page, regardless of the requested radius.
const radius = Math.min(contextChars, PAGE_CHARS);
const lookahead = Math.max(OVERLAP, radius + 512);
let previous = "";
let outputChars = 0;
let outputBytes = 0;
let position = 0;
// A match can start in this window and consume part of the overlap. Keep
// its exclusive end in file coordinates even when no page break is needed.
let nextOffset = offset;
let line = 1;
let column = 1;
let pending = "";
let matcher;
let cursor;
try {
  const source = regex
    ? pattern
    : pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  matcher = new RegExp(source, caseSensitive ? "gmu" : "gimu");
} catch (error) {
  parentPort.postMessage({
    error: error.message,
    code: "ERR_TEXT_SEARCH_PATTERN",
  });
  process.exit(0);
}

function result(hasMore, nextOffset = null) {
  return {
    ...cursor,
    matches,
    count: matches.length,
    hasMore,
    nextOffset,
    ...(regex
      ? {
          regexWindowChars: WINDOW + OVERLAP,
          hint: "Regular expressions are evaluated in overlapping text windows; matches spanning more than 4096 characters across a window boundary may be omitted. Use a literal keyword to locate the section, then read its context.",
        }
      : {}),
  };
}

function measurePage(hit, cursorReserve = 0) {
  const json = JSON.stringify(hit);
  const chars = outputChars + json.length + cursorReserve;
  if (!pageBudget) return { chars, bytes: 0, fits: chars <= PAGE_CHARS };
  if (!outputBytes) {
    // The version and encoding are known only after opening and decoding
    // the file. Reserve both a successful and a deadline response envelope.
    const envelope = {
      ...result(true, Number.MAX_SAFE_INTEGER),
      count: maxMatches,
      path: file,
    };
    outputBytes = Math.max(
      Buffer.byteLength(JSON.stringify(envelope)),
      pageBudget.deadlineBytes,
    );
  }
  const bytes =
    outputBytes +
    Buffer.byteLength(json) +
    pageBudget.readPathBytes +
    cursorReserve +
    (matches.length ? 1 : 0);
  return {
    chars,
    bytes,
    fits: chars <= PAGE_CHARS && bytes <= pageBudget.maxPageBytes,
  };
}

function scan(text, committed, eof = false) {
  // Prevent ^ from treating the middle of a long line as a new line.
  const prefix = column > 1 ? "\u0001" : "";
  const searchable = prefix + text;
  matcher.lastIndex = alignTextOffset(
    searchable,
    Math.max(prefix.length, nextOffset - position + prefix.length),
  );
  let match;
  while ((match = matcher.exec(searchable)) !== null) {
    const start = match.index - prefix.length;
    if (start >= committed) break;
    const absolute = position + start;
    const before = text.slice(0, start);
    const newlines = (before.match(/\n/g) || []).length;
    const matchLine = line + newlines;
    const matchColumn = newlines
      ? start - before.lastIndexOf("\n")
      : column + start;
    const center = match[0].slice(
      0,
      alignTextOffset(match[0], 512) > 512 ? 511 : 512,
    );
    const rightStart = start + center.length;
    const excerpt = (size) => {
      const value =
        (start < size ? previous.slice(start - size) : "") +
        pending.slice(Math.max(0, start - size), rightStart + size);
      return value.replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/gu, "");
    };
    const hit = {
      line: matchLine,
      column: matchColumn,
      offset: absolute,
      text: center,
      context: excerpt(radius),
      ...(match[0].length > 512 ? { matchTruncated: true } : {}),
      nextRead: {
        ...cursor,
        offset: matchLine,
        column: Math.max(1, matchColumn - contextChars),
        limit: 5,
        raw: true,
      },
    };
    let measured = measurePage(hit);
    if (
      !measured.fits ||
      (contextChars > radius &&
        (absolute > radius || !eof || pending.length - rightStart > radius))
    ) {
      if (matches.length) return result(true, absolute);
      hit.contextTruncated = true;
      hit.contextStartOffset = Math.max(0, absolute - contextChars);
      hit.nextRead = { ...cursor, offset: 1, column: 1, limit: 80, raw: true };
      // Shrink only the optional context. Never split a match or lose its
      // read cursor. An escaped match may not fit twice, even at radius zero.
      let size = radius;
      measured = measurePage(hit, 32);
      while (!measured.fits) {
        if (size > 0) {
          size = Math.floor(size / 2);
          hit.context = excerpt(size);
        } else if (hit.context) {
          hit.context = "";
        } else {
          return {
            ...result(true, absolute),
            error:
              "One complete search hit exceeds the batch budget. Retry search_files separately from nextOffset.",
            code: "ERR_TEXT_SEARCH_PAGE_BUDGET",
          };
        }
        measured = measurePage(hit, 32);
      }
    }
    matches.push(hit);
    outputChars = measured.chars;
    outputBytes = measured.bytes;
    // RegExp.lastIndex does not advance after an empty match. Share one
    // Unicode-aware increment between in-window matching and page handoff.
    if (!match[0].length)
      matcher.lastIndex +=
        searchable.codePointAt(matcher.lastIndex) > 0xffff ? 2 : 1;
    nextOffset = position + matcher.lastIndex - prefix.length;
    if (hit.contextTruncated || matches.length >= maxMatches)
      return result(true, nextOffset);
  }
  return null;
}

function advance(count) {
  const consumed = pending.slice(0, count);
  previous = consumed.slice(Math.max(0, consumed.length - radius));
  const newlines = (consumed.match(/\n/g) || []).length;
  if (newlines) {
    line += newlines;
    column = count - consumed.lastIndexOf("\n");
  } else column += count;
  position += count;
  pending = pending.slice(count);
}

async function* chunksFrom(handle) {
  const buffer = Buffer.allocUnsafe(65536);
  let decoder;
  let offset = 0;
  for (;;) {
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, offset);
    const bytes = buffer.subarray(0, bytesRead);
    if (!decoder) {
      decoder = textFileDecoder(bytes, encoding);
      cursor.encoding = decoder.encoding;
    }
    if (!bytesRead) break;
    offset += bytesRead;
    yield decoder.decode(bytes, true);
  }
  const tail = decoder.decode();
  if (tail) yield tail;
}

// A wide excerpt can start before the retained window. Locate the read_file
// cursor on the same open file without retaining its prefix or a line index.
async function sendResult(page, handle) {
  const clipped = page.matches.find((hit) => hit.contextTruncated);
  if (clipped?.contextStartOffset > 0) {
    let remaining = clipped.contextStartOffset;
    let row = 1;
    let col = 1;
    for await (const chunk of chunksFrom(handle)) {
      const part = chunk.slice(0, alignTextOffset(chunk, remaining));
      const last = part.lastIndexOf("\n");
      row += (part.match(/\n/g) || []).length;
      col = last < 0 ? col + part.length : part.length - last;
      remaining -= part.length;
      if (remaining <= 0) break;
    }
    // alignTextOffset advances by one unit if the requested boundary
    // bisects a surrogate pair. Report the same position as nextRead.
    if (remaining < 0) clipped.contextStartOffset -= remaining;
    clipped.nextRead = {
      ...cursor,
      offset: row,
      column: col,
      limit: 80,
      raw: true,
    };
  }
  if (textFileVersion(await handle.stat()) !== cursor.fileVersion)
    throw new Error(
      "File changed during search. Search again to refresh the read positions.",
    );
  parentPort.postMessage(page);
}

function scanWindows(eof) {
  // Extra lookahead is for display only. The matcher always sees the same
  // overlapping windows, including the final drain after the stream ends.
  while (pending.length >= WINDOW + (eof ? OVERLAP : lookahead)) {
    let committed = WINDOW;
    if (/[\uD800-\uDBFF]/.test(pending[committed - 1])) committed--;
    const found =
      position + committed > nextOffset
        ? scan(pending.slice(0, committed + OVERLAP), committed, eof)
        : null;
    if (found) return found;
    advance(committed);
    nextOffset = Math.max(nextOffset, position);
    parentPort.postMessage({
      progress: { matches, nextOffset },
    });
  }
  return eof ? scan(pending, pending.length + 1, true) : null;
}

let handle;
try {
  handle = await fs.promises.open(file, "r");
  cursor = { fileVersion: textFileVersion(await handle.stat()) };
  let found;
  for await (const chunk of chunksFrom(handle)) {
    pending += chunk;
    found = scanWindows(false);
    if (found) break;
  }
  await sendResult(found || scanWindows(true) || result(false), handle);
} catch (error) {
  parentPort.postMessage({
    error: error.message,
    code:
      error.code === "CC_TEXT_FILE_ENCODING" ? error.code : "ERR_TEXT_SEARCH",
  });
} finally {
  await handle?.close();
}
