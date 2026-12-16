import fs from "node:fs";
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
  pageBytes = 0;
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
    if (!fs.fstatSync(fd).isFile()) return false;
    let decoder;
    let pending = "",
      prefix = 0;
    const window = 65536,
      overlap = 4096;
    for (;;) {
      const count = fs.readSync(fd, buffer);
      const bytes = buffer.subarray(0, count);
      decoder ??= textFileDecoder(bytes);
      pending += decoder.decode(bytes, count > 0);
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
  } catch (error) {
    if (error.code === "CC_TEXT_FILE_ENCODING") return false;
    throw error;
  } finally {
    fs.closeSync(fd);
  }
}

function page(hasMore) {
  return {
    matches,
    hasMore,
    nextOffset: hasMore ? offset + matches.length : null,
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
