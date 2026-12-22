import path from "node:path";
import { hashContent } from "./review-comment-anchor.js";
import { scanSecrets } from "./secret-scan.js";

const MAX_CONTENT = 200_000;
const MAX_SNAPSHOT_CHARS = 8 * 1024 * 1024;
const OID = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;

// Pin both ends before collecting the patch. Never use a symbolic ref, a
// mutable :path or the worktree as a fallback for a missing object.
function revisions(scope, opts, git) {
  const commit = (ref) => {
    const oid = git([
      "rev-parse",
      "--verify",
      "--end-of-options",
      ref + "^{commit}",
    ]).trim();
    if (!OID.test(oid)) throw new Error("Invalid review revision");
    return oid;
  };
  if (scope === "staged" || scope === "working") {
    let left;
    try {
      left = commit("HEAD");
    } catch (error) {
      // A freshly initialized repository has an index but no HEAD.
      if (!git(["symbolic-ref", "-q", "HEAD"]).trim().startsWith("refs/heads/"))
        throw error;
      if (git(["rev-parse", "--revs-only", "HEAD"]).trim()) throw error;
      left = git(["hash-object", "-t", "tree", "--stdin"]).trim();
      if (!OID.test(left)) throw error;
    }
    return {
      left,
      right: scope === "staged" ? "index" : "worktree",
      args: [...(scope === "staged" ? ["--cached"] : []), left],
    };
  }
  const pair =
    scope === "base"
      ? [null, opts.base, "...", "HEAD"]
      : /^(.+?)(\.{2,3})(.+)$/u.exec(opts.range);
  if (!pair) throw new Error("Expected a review range A..B or A...B");
  let left = commit(pair[1]);
  const right = commit(pair[3]);
  if (pair[2] === "...") {
    left = git(["merge-base", "--all", left, right]).trim();
    if (!OID.test(left)) throw new Error("Review requires a unique merge base");
  }
  return { left, right, args: [left, right] };
}

// --raw -z gives the exact names (including whitespace, Unicode and newlines)
// and object IDs in the same Git invocation and order as the patch.
function parsePatch(raw) {
  if (!raw) return [];
  const end = raw.indexOf("\0\0");
  if (end < 0) throw new Error("Missing Git review metadata");
  const fields = raw.slice(0, end).split("\0");
  const patches = raw.slice(end + 2).split(/^(?=diff --git )/mu);
  const entries = [];
  let patchIndex = 0;
  for (let i = 0; i < fields.length;) {
    const match = /^:(\d{6}) (\d{6}) ([0-9a-f]+) ([0-9a-f]+) ([A-Z])\d*$/u.exec(
      fields[i++],
    );
    if (!match || !OID.test(match[3]) || !OID.test(match[4]))
      throw new Error("Unresolved or malformed review diff");
    const before = fields[i++];
    const file = /[RC]/u.test(match[5]) ? fields[i++] : before;
    const patch = patches[patchIndex++];
    if (!file || !patch?.startsWith("diff --git "))
      throw new Error("Cannot match Git review paths to patches");
    // Git emits a single T in --raw but a deletion and an addition in
    // --patch. Consume both so later files retain their original coordinates.
    if (match[5] === "T" && /^deleted file mode /mu.test(patch)) {
      if (!/^new file mode /mu.test(patches[patchIndex] || ""))
        throw new Error("Missing Git type-change patch");
      patchIndex++;
    }
    entries.push({
      file,
      before,
      patch,
      oldMode: match[1],
      mode: match[2],
      oid: match[4],
      status: match[5],
    });
  }
  if (patchIndex !== patches.length)
    throw new Error("Unmatched Git review patch");
  return entries;
}

// The new-side line numbers are the only valid coordinates for RIGHT comments.
function rightLines(patch) {
  const lines = new Map();
  let at = 0;
  for (const line of patch.split("\n")) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/u.exec(line);
    if (hunk) at = Number(hunk[1]);
    else if (at && (line.startsWith("+") || line.startsWith(" ")))
      lines.set(at++, line.slice(1).replace(/\r$/u, ""));
  }
  return lines;
}

export function sensitiveReviewFile(file, content) {
  return (
    /(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|\.netrc|\.pypirc|id_(?:rsa|ed25519)|[^/]*\.(?:pem|p12|pfx|key))$/iu.test(
      file,
    ) || scanSecrets(content).length > 0
  );
}

export function createReviewSnapshot({
  cwd,
  git,
  scope,
  opts,
  untracked,
  readFile,
  maxDiffChars,
}) {
  const run = (args) => git(args, { cwd });
  const target = revisions(scope, opts, run);
  const args = [
    "diff",
    "--raw",
    "-z",
    "--patch",
    "--no-abbrev",
    "--full-index",
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "--relative",
    "--find-renames",
    "--unified=3",
    ...target.args,
    "--",
    ...opts.paths,
  ];
  const raw = run(args);
  const entries = parsePatch(raw);
  const skipped = [...untracked.skipped];
  const files = new Map();
  const contents = new Map();
  let total = 0;
  let diff = "";
  let truncated = false;
  const skip = (file, reason) => skipped.push({ path: file, reason });
  const untrackedPaths = new Set([
    ...untracked.files,
    ...untracked.skipped.map((row) => row.path),
  ]);
  const ambiguous = new Set();
  for (const { file, before, patch, mode, oldMode, oid, status } of entries) {
    if (untrackedPaths.has(file)) {
      ambiguous.add(file);
      skip(file, "ambiguous-path");
      continue;
    }
    if (
      file.includes("\uFFFD") ||
      before.includes("\uFFFD") ||
      files.has(file)
    ) {
      skip(file, "unsafe-path");
      continue;
    }
    if (
      ![mode, oldMode].every((m) => ["100644", "100755", "000000"].includes(m))
    ) {
      skip(file, "not-regular");
      continue;
    }
    if (
      /^Binary files /mu.test(patch) ||
      patch.includes("\0") ||
      patch.includes("\uFFFD")
    ) {
      skip(file, "binary");
      continue;
    }
    if (patch.length + diff.length > maxDiffChars) {
      truncated = true;
      skip(file, "diff-truncated");
      continue;
    }
    if (sensitiveReviewFile(file, patch) || sensitiveReviewFile(before, "")) {
      skip(file, "sensitive");
      continue;
    }
    const lines = rightLines(patch);
    let content;
    if (status !== "D" && target.right === "worktree") {
      try {
        const result = readFile(file, MAX_CONTENT);
        if (result.reason || result.truncated) {
          skip(file, result.reason || "file-too-large");
          continue;
        }
        content = result.text;
      } catch {
        skip(file, "unreadable");
        continue;
      }
      if (sensitiveReviewFile(file, content)) {
        skip(file, "sensitive");
        continue;
      }
      const actual = content.split(/\r?\n/u);
      if ([...lines].some(([n, text]) => actual[n - 1] !== text)) {
        skip(file, "changed");
        continue;
      }
      if (total + content.length > MAX_SNAPSHOT_CHARS) {
        skip(file, "budget");
        continue;
      }
      total += content.length;
      contents.set(file, content);
    }
    files.set(file, { lines, oid, status });
    diff += patch;
  }
  for (const [file, content] of untracked.contents || []) {
    if (ambiguous.has(file)) continue;
    const lines = content.split(/\r?\n/u);
    if (lines.at(-1) === "") lines.pop();
    files.set(file, {
      lines: new Map(lines.map((s, i) => [i + 1, s])),
      status: "?",
    });
    contents.set(file, content);
  }
  const id = hashContent(
    JSON.stringify([target.left, target.right, diff, [...contents], skipped]),
  );
  const info = {
    id,
    left: target.left,
    right: target.right,
    files: [...files.keys()],
    skipped,
  };
  // Read immutable blobs only for files actually requested. Size first, then
  // verify the bytes that will supply the anchor against the patch.
  function get(file) {
    const entry = files.get(file);
    if (!entry || entry.status === "D") return null;
    if (contents.has(file)) return contents.get(file);
    let content = null;
    try {
      const bytes = Number(run(["cat-file", "-s", entry.oid]).trim());
      if (
        Number.isSafeInteger(bytes) &&
        bytes >= 0 &&
        bytes <= MAX_CONTENT * 4 &&
        total + bytes <= MAX_SNAPSHOT_CHARS
      ) {
        const text = run(["cat-file", "blob", entry.oid]);
        const actual = text.split(/\r?\n/u);
        if (
          text.length <= MAX_CONTENT &&
          !text.includes("\0") &&
          !text.includes("\uFFFD") &&
          !sensitiveReviewFile(file, text) &&
          [...entry.lines].every(([n, line]) => actual[n - 1] === line)
        ) {
          total += text.length;
          content = text;
        }
      }
    } catch {
      // Missing objects cannot be replaced with the checkout's current bytes.
    }
    contents.set(file, content);
    if (content === null) skip(file, "snapshot-unavailable");
    return content;
  }
  function validate(f) {
    const entry = files.get(f.path);
    if (!entry) return "outside-scope";
    if (!entry.lines.has(f.line)) return "outside-hunk";
    if (get(f.path) === null) return "snapshot-unavailable";
    return null;
  }
  function current() {
    try {
      const latest = revisions(scope, opts, run);
      if (latest.left !== target.left || latest.right !== target.right)
        return false;
      if (target.right === "worktree" || target.right === "index") {
        if (run(args) !== raw) return false;
        if (target.right === "index") return true;
        if (untracked.current && !untracked.current()) return false;
        for (const [file, content] of contents) {
          const result = readFile(file, MAX_CONTENT);
          if (result.reason || result.truncated || result.text !== content)
            return false;
        }
      }
      return true;
    } catch {
      return false;
    }
  }
  function read(filePath) {
    const file = path.relative(cwd, filePath).split(path.sep).join("/");
    const content = get(file);
    if (content === null) return null;
    return { content, fileVersion: id };
  }
  return {
    info,
    contents,
    validate,
    read,
    current,
    diff,
    truncated,
    line: (f) => files.get(f.path)?.lines.get(f.line),
  };
}
