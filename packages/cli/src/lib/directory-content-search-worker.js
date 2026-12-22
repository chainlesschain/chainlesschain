import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import { credentialFileReason } from "./credential-guard.js";
import { alignTextOffset, textFileDecoder } from "./text-file-encoding.js";

// Scan one authorized directory page in an isolated worker. Return paths only.
// A single slow regular expression must not consume sibling read deadlines.
const {
  roots,
  denied,
  pattern,
  regex,
  caseSensitive,
  offset,
  maxMatches,
  maxPageBytes = 24000,
} = workerData;
const matches = [],
  failures = [];
const buffer = Buffer.allocUnsafe(65536);
let visited = 0,
  pageBytes = 0,
  undecodableFiles = 0;
let matcher;
try {
  const source = regex
    ? pattern
    : pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  matcher = new RegExp(source, caseSensitive ? "gmu" : "gimu");
} catch {
  parentPort.postMessage({
    matches,
    failures: [{ code: "ERR_TEXT_SEARCH_PATTERN", exitCode: 2 }],
  });
  process.exit(0);
}

// Classify only a failed decode. A NUL is also common in unmarked UTF-16LE.
// Do not silently infer an encoding or publish the name of a skipped file.
function candidateText(file, bytes) {
  if (
    /\.(?:bin|png|jpe?g|gif|webp|ico|zip|gz|pdf|exe|dll|wasm|class|jar)$/i.test(
      file,
    )
  )
    return false;
  const sample = bytes.subarray(0, 8000);
  const wide = sample.includes(0);
  const text = sample.toString(wide ? "utf16le" : "latin1");
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 9 || (code > 13 && code < 32)) return false;
  }
  return !wide || /[\t\n\r -~]/.test(text);
}

// A NUL can be part of a valid JavaScript string. For path-only search,
// accept that case only after parsing a complete, bounded, strict UTF-8
// source file. Never execute a module or loosen the shared text decoder.
function javascriptWithLiteralNul(file, bytes) {
  if (
    !/\.[cm]?js$/iu.test(file) ||
    !bytes.includes(0) ||
    credentialFileReason(file)
  )
    return null;
  try {
    const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    for (const char of source) {
      const code = char.charCodeAt(0);
      if ((code > 0 && code < 9) || (code > 13 && code < 32) || code === 127)
        return null;
    }
    let next = source.indexOf("\0");
    // Load the parser only on this exceptional path.
    const { parse, tokTypes } = createRequire(import.meta.url)("acorn");
    parse(source, {
      ecmaVersion: "latest",
      sourceType: /\.cjs$/iu.test(file) ? "script" : "module",
      onToken(token) {
        if (token.type !== tokTypes.string) return;
        while (next > token.start && next < token.end - 1)
          next = source.indexOf("\0", next + 1);
      },
    });
    return next === -1 ? source : null;
  } catch {
    return null;
  }
}

// Retain a leading character and a lookahead at interior boundaries so ^ and
// $ do not turn a chunk boundary into a line boundary. Literal queries fit
// inside the overlap, just as in single-file search.
function contains(file) {
  const fd = fs.openSync(
    file,
    fs.constants.O_RDONLY |
      (fs.constants.O_NOFOLLOW || 0) |
      (fs.constants.O_NONBLOCK || 0),
  );
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) return false;
    let decoder;
    let pending = "",
      prefix = 0;
    const window = 65536,
      overlap = 4096;
    for (;;) {
      const count = fs.readSync(fd, buffer);
      const bytes = buffer.subarray(0, count);
      decoder ??= textFileDecoder(bytes);
      try {
        pending += decoder.decode(bytes, count > 0);
      } catch (error) {
        if (error.code !== "CC_TEXT_FILE_ENCODING") throw error;
        if (count === stat.size && count > 0 && decoder.encoding === "utf8") {
          const source = javascriptWithLiteralNul(file, bytes);
          if (source !== null) {
            matcher.lastIndex = 0;
            return matcher.test(source);
          }
        }
        if (!credentialFileReason(file) && candidateText(file, bytes))
          undecodableFiles++;
        return false;
      }
      matcher.lastIndex = prefix;
      if (!count) return matcher.test(pending);
      if (pending.length > window + overlap) {
        const hit = matcher.exec(pending);
        if (hit && hit.index < window) return true;
        // Keep the real preceding code point for assertions at the seam.
        let start = window - 1;
        if (/[\uDC00-\uDFFF]/u.test(pending[start])) start--;
        prefix = alignTextOffset(pending, window) - start;
        pending = pending.slice(start);
      }
    }
  } finally {
    fs.closeSync(fd);
  }
}

function page(hasMore) {
  return {
    matches,
    hasMore,
    nextOffset: hasMore ? offset + matches.length : null,
    ...(undecodableFiles ? { undecodableFiles } : {}),
    ...(failures.length ? { failures } : {}),
  };
}

function failure(root, error) {
  if (failures.length < 8)
    failures.push({ root, code: error.code || "ERR_SEARCH_PROCESS" });
}

const visitedRoots = [];
function within(file, root) {
  const relative = path.relative(root, file);
  return (
    relative !== ".." &&
    !relative.startsWith(".." + path.sep) &&
    !path.isAbsolute(relative)
  );
}

function walk(root, directory) {
  if (visitedRoots.some((previous) => within(directory, previous)))
    return false;
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const file = path.join(directory, entry.name);
    if (denied.some((blocked) => within(file, blocked))) continue;
    try {
      if (entry.isDirectory()) {
        if (walk(root, file)) return true;
        continue;
      }
      if (!entry.isFile() || !contains(file)) continue;
      if (visited++ < offset) continue;
      if (matches.length >= maxMatches) return true;
      const relative = path.relative(root, file);
      const label = roots.length > 1 ? root + ": " + relative : relative;
      const hit = credentialFileReason(file)
        ? "<credential file " +
          label +
          ": matches redacted — use read_file (requires confirmation) to view>"
        : label;
      const bytes = Buffer.byteLength(JSON.stringify(hit)) + 1;
      if (pageBytes + bytes > maxPageBytes) {
        if (!matches.length)
          failures.push({ root, code: "ERR_TEXT_SEARCH_PAGE_BUDGET" });
        return true;
      }
      pageBytes += bytes;
      matches.push(hit);
      parentPort.postMessage({ progress: page(true) });
    } catch (error) {
      failure(root, error);
    }
  }
  return false;
}

let more = false;
for (const requested of new Set(roots)) {
  try {
    const root = fs.realpathSync.native(requested);
    if (denied.some((blocked) => within(root, blocked))) continue;
    if (walk(root, root)) {
      more = true;
      break;
    }
    visitedRoots.push(root);
  } catch (error) {
    failure(requested, error);
  }
}
parentPort.postMessage(page(more));
