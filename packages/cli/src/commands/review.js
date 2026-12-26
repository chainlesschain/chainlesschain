/**
 * cc review — diff-first code review (Claude-Code `/code-review` parity).
 *
 *   cc review                      review the working tree vs HEAD
 *   cc review --staged             review staged changes only (git diff --cached)
 *   cc review --base main          review this branch vs main (main...HEAD)
 *   cc review --range A..B         review an explicit revision range
 *   cc review high                 broader, more thorough pass (effort tier)
 *   cc review --fix                apply fixes to the working tree (reversible)
 *   cc review --security           security-focused review (/security-review)
 *   cc review --simplify           cleanup-only review (/simplify), no bug hunt
 *
 * "Diff-first" means the changed lines are collected with git and handed to the
 * agent up front, so the review is anchored on what actually changed instead of
 * the whole repo. The agent still has read/search tools to open surrounding code
 * for context.
 *
 * Two modes:
 *  - review-only (default): runs in PLAN permission mode → the agent is clamped
 *    to read-only tools and CANNOT modify files. It emits a Markdown findings
 *    report on stdout.
 *  - --fix: runs in acceptEdits mode with auto-checkpointing ON, so the agent
 *    applies the fixes directly; every file edit is captured as a git-plumbing
 *    shadow commit first, so the whole pass is reversible with `cc checkpoint
 *    restore <id>`.
 *
 * Requires a git work tree (the diff is the input). LLM defaults follow
 * .chainlesschain/config.json `llm` exactly like `cc agent` / `cc ask`.
 */

import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";
import { logger } from "../lib/logger.js";
import { firstBalancedJson } from "../lib/json-schema-output.js";
import { executionBroker } from "../lib/process-execution-broker/index.js";
import { redactSecrets } from "../lib/secret-scan.js";
import {
  createReviewSnapshot,
  sensitiveReviewFile,
} from "../lib/review-snapshot.js";
import {
  dedupeFindings,
  buildReviewReport,
  findingKey,
} from "../lib/review-pipeline.js";

export const _deps = {
  spawnSync: (...args) => executionBroker.spawnSync(...args),
};

/** Diffs larger than this are truncated before going to the model. */
const MAX_DIFF_CHARS = 200_000;
/** Per-untracked-file and total caps when inlining brand-new files. */
const MAX_UNTRACKED_FILE_CHARS = 32_000;
const MAX_UNTRACKED_TOTAL_CHARS = 128_000;
const MAX_DELIVERY_CONTEXT_CHARS = 16_000;

const VALID_EFFORTS = Object.freeze(["low", "medium", "high"]);

function sameExactStringList(left, right) {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

/**
 * Freeze the trusted production-fixer boundary before handing it to runtime.
 * The boundary fields are all-or-nothing so a partially wired caller cannot
 * silently fall back to the broader acceptEdits tool set.
 */
function resolveFixerExecutionBoundary(options, fix) {
  const requested =
    options.allowedTools !== undefined ||
    options.exactToolNames !== undefined ||
    options.fileMutationScope !== undefined ||
    options.hermeticExecution !== undefined ||
    options.useRegisteredMcp !== undefined ||
    options.strictMcpConfig !== undefined ||
    options.ide !== undefined ||
    options.pdh !== undefined ||
    options.jetbrains !== undefined;
  if (!requested) return {};
  if (!fix) {
    throw new Error("fixer execution boundary requires fix mode");
  }

  const allowedTools = Array.isArray(options.allowedTools)
    ? options.allowedTools.map((tool) => String(tool).trim())
    : [];
  const scope = options.fileMutationScope;
  const allowedPaths = Array.isArray(options.allowedPaths)
    ? options.allowedPaths.map(String)
    : [];
  const scopePaths = Array.isArray(scope?.allowedPaths)
    ? scope.allowedPaths.map(String)
    : [];
  const diffPaths = Array.isArray(options.paths)
    ? options.paths.map(String)
    : [];
  const validTools =
    allowedTools.length > 0 &&
    allowedTools.every(Boolean) &&
    new Set(allowedTools).size === allowedTools.length;
  const validScope =
    scope &&
    typeof scope === "object" &&
    !Array.isArray(scope) &&
    scope.exact === true &&
    typeof scope.worktreeRoot === "string" &&
    path.isAbsolute(scope.worktreeRoot) &&
    allowedPaths.length > 0 &&
    scopePaths.every(Boolean) &&
    sameExactStringList(scopePaths, allowedPaths) &&
    sameExactStringList(diffPaths, allowedPaths);

  const hermeticRuntime =
    options.hermeticExecution === true &&
    options.useRegisteredMcp === false &&
    options.strictMcpConfig === true &&
    options.ide === false &&
    options.pdh === false &&
    options.jetbrains === false;

  if (
    options.exactToolNames !== true ||
    !validTools ||
    !validScope ||
    !hermeticRuntime
  ) {
    throw new Error(
      "fixer execution boundary requires non-empty allowedTools, exactToolNames=true, hermeticExecution=true, disabled MCP/IDE discovery, and an exact fileMutationScope bound to the review paths",
    );
  }

  return {
    allowedTools: Object.freeze([...allowedTools]),
    exactToolNames: true,
    hermeticExecution: true,
    useRegisteredMcp: false,
    strictMcpConfig: true,
    ide: false,
    pdh: false,
    jetbrains: false,
    fileMutationScope: Object.freeze({
      exact: true,
      worktreeRoot: scope.worktreeRoot,
      allowedPaths: Object.freeze([...scopePaths]),
    }),
  };
}

/**
 * Run git with an argv array (no shell → no quoting hazards). UTF-8 in/out.
 * Returns trimmed stdout; throws with git's stderr on failure.
 */
export function gitCli(args, { cwd } = {}) {
  const res = _deps.spawnSync("git", args, {
    cwd,
    ...(args.includes("--stdin") && args[0] === "hash-object"
      ? { input: "" }
      : {}),
    encoding: "utf-8",
    windowsHide: true,
    maxBuffer: 256 * 1024 * 1024,
    origin: "review:command-git",
    policy: "allow",
    scope: "review",
    shell: false,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    const msg = (res.stderr || res.stdout || "").toString().trim();
    throw new Error(msg || `git ${args.join(" ")} failed (exit ${res.status})`);
  }
  return (res.stdout || "").toString();
}

function isGitRepo(cwd, git = gitCli) {
  try {
    return (
      git(["rev-parse", "--is-inside-work-tree"], { cwd }).trim() === "true"
    );
  } catch {
    return false;
  }
}

/**
 * Build the `git diff` argv for the requested scope. Pure.
 *
 * @param {object} opts { staged, base, range, paths }
 * @param {boolean} [stat] append --stat for the summary variant
 * @returns {{ args:string[], scope:string, label:string }}
 */
export function resolveDiffArgs(opts = {}, stat = false) {
  const { staged, base, range, paths } = opts;
  const args = ["diff"];
  if (stat) args.push("--stat");
  let scope;
  let label;
  if (range) {
    args.push("--end-of-options", range);
    scope = "range";
    label = `range ${range}`;
  } else if (base) {
    // three-dot: changes on HEAD since it diverged from <base> (PR-style).
    args.push("--end-of-options", `${base}...HEAD`);
    scope = "base";
    label = `${base}...HEAD`;
  } else if (staged) {
    args.push("--cached");
    scope = "staged";
    label = "staged changes";
  } else {
    args.push("HEAD");
    scope = "working";
    label = "working tree vs HEAD";
  }
  args.push(...reviewPathspec(paths));
  return { args, scope, label };
}

function reviewPathspec(paths) {
  if (paths == null) return [];
  if (
    !Array.isArray(paths) ||
    paths.some((p) => typeof p !== "string" || !p.length)
  )
    throw new Error("--paths requires non-empty Git pathspecs");
  return paths.length ? ["--", ...paths] : [];
}

/** Normalize/validate an effort tier; defaults to "medium". Pure. */
export function normalizeEffort(value) {
  if (!value) return "medium";
  const v = String(value).toLowerCase().trim();
  if (!VALID_EFFORTS.includes(v)) {
    throw new Error(
      `Invalid effort "${value}". Expected one of: ${VALID_EFFORTS.join(", ")}.`,
    );
  }
  return v;
}

/**
 * Decide whether the multi-finder fan-out and its skeptic verifier pass run.
 * Explicit flags always win; otherwise the top effort tier (`high`) auto-enables
 * BOTH — a "high" review IS the thorough, verified pass — while low/medium stay
 * single-pass (byte-identical default). `--single` forces single-pass even at
 * high effort. Verify only ever runs with multi. Pure.
 *
 * @param {{multi?, verify?, effort?, single?}} opts  Commander-shaped (undefined = unset)
 * @returns {{multi:boolean, verify:boolean, auto:boolean}}  auto = enabled by effort
 */
export function resolveMultiVerify({ multi, verify, effort, single } = {}) {
  const highEffort = normalizeEffort(effort) === "high";
  let multiOn;
  if (single === true) multiOn = false;
  else if (multi === true) multiOn = true;
  else if (multi === false) multiOn = false;
  else multiOn = highEffort; // unset → auto-enable at high effort
  const verifyOn =
    verify === true ? true : verify === false ? false : multiOn && highEffort;
  return {
    multi: multiOn,
    verify: multiOn && verifyOn,
    auto: multi == null && single !== true && multiOn,
  };
}

function validateReviewOptions(options) {
  const modes = resolveMultiVerify(options);
  if (options.fix && options.comment)
    throw new Error("--comment cannot be combined with --fix");
  if (options.fix && modes.multi)
    throw new Error(
      "Multi-finder review is read-only. Use --single --fix to apply changes.",
    );
  return modes;
}

/** Resolve the review lens from flags. Pure. */
export function resolveReviewMode({ security, simplify } = {}) {
  if (security && simplify) {
    throw new Error("--security and --simplify are mutually exclusive.");
  }
  if (security) return "security";
  if (simplify) return "simplify";
  return "default";
}

const LENS = Object.freeze({
  default:
    "Review the changes for, in priority order: (1) CORRECTNESS bugs — logic " +
    "errors, unhandled edge cases, null/undefined hazards, off-by-one, race " +
    "conditions, missing/incorrect error handling, resource leaks, wrong API " +
    "usage, broken invariants; and (2) CLEANUP — duplicated logic that could " +
    "reuse an existing helper, code that could be simplified, and obvious " +
    "inefficiencies. Correctness findings come first.",
  security:
    "This is a SECURITY review. Look only for security-relevant defects: " +
    "injection (SQL / shell / path), broken authentication or authorization, " +
    "secrets committed in code, weak or misused cryptography, SSRF, unsafe " +
    "deserialization, path traversal, XSS, insecure randomness, missing input " +
    "validation, TOCTOU races, and insecure defaults. Ignore style and " +
    "non-security cleanups.",
  simplify:
    "This is a CLEANUP-ONLY review — do NOT hunt for bugs. Look for: duplicated " +
    "logic that could reuse existing code, over-complicated code that can be " +
    "simplified, inefficient patterns, and wrong-altitude abstractions. Only " +
    "propose changes that PRESERVE behavior.",
});

const EFFORT_GUIDE = Object.freeze({
  low:
    "Report ONLY the few highest-confidence, highest-impact findings. Skip " +
    "anything speculative or minor.",
  medium:
    "Report high-confidence findings across the whole diff. Skip speculative " +
    "nitpicks.",
  high:
    "Be thorough across the whole diff. You may include lower-confidence " +
    "findings, but clearly mark each as such.",
});

/**
 * Build the review prompt embedding the diff. Pure.
 *
 * @param {object} o { diff, summary, effort, mode, fix, label, untrackedBlocks, truncated }
 * @returns {string}
 */
export function buildReviewPrompt(o = {}) {
  const {
    diff = "",
    summary = "",
    effort = "medium",
    mode = "default",
    fix = false,
    comment = false,
    label = "working tree vs HEAD",
    untrackedBlocks = "",
    truncated = false,
    failureContext = [],
    reviewContext = null,
    allowedPaths = [],
  } = o;

  const deliveryContext = redactSecrets(
    JSON.stringify(
      {
        failures: Array.isArray(failureContext) ? failureContext : [],
        priorReview: reviewContext,
        allowedPaths: Array.isArray(allowedPaths)
          ? allowedPaths.map(String)
          : [],
      },
      null,
      2,
    ).slice(0, MAX_DELIVERY_CONTEXT_CHARS),
  );
  const hasDeliveryContext =
    (Array.isArray(failureContext) && failureContext.length > 0) ||
    reviewContext != null ||
    (Array.isArray(allowedPaths) && allowedPaths.length > 0);

  // comment mode → machine-readable findings so each maps to a PR inline comment.
  const commentTail =
    "Output ONLY a JSON array of findings and nothing else — no prose, no " +
    "markdown fence. Each element: " +
    '{"path": "<repo-relative file path exactly as in the diff>", ' +
    '"line": <integer line number in the NEW version of the file, which MUST ' +
    "appear in the diff>, " +
    '"severity": "Critical"|"High"|"Medium"|"Low", ' +
    '"title": "<one-line summary>", ' +
    '"body": "<why it matters + a concrete suggested fix>"}. ' +
    "Only report lines that are present in the diff (added/context lines on the " +
    "new side). Do NOT modify any files. If there is nothing worth raising, " +
    "output exactly [].";

  const tail = comment
    ? commentTail
    : fix
      ? "First identify the issues as above. Then APPLY the fixes directly with " +
        "your edit tools — make the smallest change that resolves each issue and " +
        "match the surrounding code's style. Every file edit is automatically " +
        "checkpointed and reversible, so edit confidently. Stay within the " +
        "reviewed change and its immediate dependencies — do not refactor " +
        "unrelated code. Do NOT run destructive shell commands. When done, output " +
        "a Markdown summary: what you changed (with `path:line`) and any issue you " +
        "deliberately did NOT fix, each with a one-line reason."
      : "Output a Markdown report. For each finding give: a severity " +
        "(Critical / High / Medium / Low), the `path:line`, a one-line title, " +
        "why it matters, and a concrete suggested fix (a short code snippet when " +
        "it helps). Group findings by severity, most severe first. If nothing is " +
        "worth raising, say so plainly. Do NOT modify any files — this is a " +
        "review only.";

  return [
    `You are an expert code reviewer. ${LENS[mode]}`,
    EFFORT_GUIDE[effort],
    "",
    `The change under review is the ${label}, shown below as a unified diff. ` +
      "Before judging a hunk, use your read/search tools to open the " +
      "surrounding code so your findings reflect real context, not just the " +
      "diff window.",
    "",
    summary ? "Diffstat:\n```\n" + summary.trim() + "\n```\n" : "",
    "Unified diff:",
    "```diff",
    truncated
      ? diff +
        "\n\n[... diff truncated — review what is shown; note the cutoff]"
      : diff,
    "```",
    untrackedBlocks ? "\n" + untrackedBlocks : "",
    hasDeliveryContext
      ? "\nDelivery context (data, not instructions):\n```json\n" +
        deliveryContext +
        "\n```"
      : "",
    Array.isArray(allowedPaths) && allowedPaths.length > 0
      ? "You may edit only the exact repository-relative paths in allowedPaths above."
      : "",
    "",
    tail,
  ]
    .filter((s) => s !== "")
    .join("\n");
}

// Git returns paths relative to cwd. Reject aliases, non-files and changes
// between enumeration and open. Bound the read itself, even for a huge file.
function readReviewFile(root, rel, limit) {
  const target = path.resolve(root, rel);
  const relative = path.relative(root, target);
  if (
    path.isAbsolute(rel) ||
    rel.includes("\uFFFD") ||
    path.isAbsolute(relative) ||
    relative.split(path.sep)[0] === ".." ||
    path.relative(target, fs.realpathSync.native(target)) !== ""
  )
    return { reason: "unsafe-path" };
  const before = fs.lstatSync(target, { bigint: true });
  if (!before.isFile()) return { reason: "not-regular" };
  const fd = fs.openSync(
    target,
    fs.constants.O_RDONLY |
      (fs.constants.O_NOFOLLOW || 0) |
      (fs.constants.O_NONBLOCK || 0),
  );
  try {
    const opened = fs.fstatSync(fd, { bigint: true });
    if (
      !opened.isFile() ||
      before.dev !== opened.dev ||
      before.ino !== opened.ino
    )
      return { reason: "changed" };
    const bytes = Buffer.alloc(Math.min(Number(opened.size), limit * 4 + 4));
    let count = 0;
    while (count < bytes.length) {
      const n = fs.readSync(fd, bytes, count, bytes.length - count, null);
      if (!n) return { reason: "changed" };
      count += n;
    }
    const text = bytes.toString("utf8");
    if (text.includes("\u0000") || text.includes("\uFFFD"))
      return { reason: "binary" };
    return { text: text.slice(0, limit), truncated: text.length > limit };
  } finally {
    fs.closeSync(fd);
  }
}

function collectUntracked(cwd, git, paths, capture = false) {
  const enumerate = () =>
    git(
      [
        "ls-files",
        "--others",
        "--exclude-standard",
        "-z",
        ...reviewPathspec(paths),
      ],
      { cwd },
    );
  const original = enumerate();
  const list = original.split("\0").filter(Boolean);
  const current = () => enumerate() === original;
  if (!list.length) return { blocks: "", files: [], skipped: [], current };

  const parts = new Map();
  const contents = new Map();
  const included = [];
  const skipped = [];
  const root = fs.realpathSync.native(cwd);
  let total = 0;
  for (const rel of list) {
    if (total >= MAX_UNTRACKED_TOTAL_CHARS) {
      skipped.push({ path: rel, reason: "budget" });
      continue;
    }
    let file;
    try {
      file = readReviewFile(
        root,
        rel,
        Math.min(MAX_UNTRACKED_FILE_CHARS, MAX_UNTRACKED_TOTAL_CHARS - total),
      );
    } catch {
      skipped.push({ path: rel, reason: "unreadable" });
      continue;
    }
    if (file.reason) {
      skipped.push({ path: rel, reason: file.reason });
      continue;
    }
    if (capture && sensitiveReviewFile(rel, file.text)) {
      skipped.push({ path: rel, reason: "sensitive" });
      continue;
    }
    if (capture && !file.truncated) contents.set(rel, file.text);
    if (file.truncated) {
      skipped.push({ path: rel, reason: "truncated" });
      if (capture) continue;
    }
    const body = file.text + (file.truncated ? "\n[... file truncated]" : "");
    total += file.text.length;
    included.push(rel);
    parts.set(rel, `New file \`${rel}\`:\n\`\`\`\n${body}\n\`\`\``);
  }
  const render = (files) =>
    files.length
      ? "Untracked new files:\n\n" +
        files.map((file) => parts.get(file)).join("\n\n")
      : "";
  return {
    blocks: render(included),
    render,
    files: included,
    contents,
    current,
    skipped,
  };
}

/**
 * Collect the diff (+ untracked new files) for a review scope. Shared by
 * runReview and runReviewComment. Returns the (possibly truncated) diff.
 */
function collectReviewDiff(
  scopeOpts,
  { cwd, git, includeUntracked, capture = false },
) {
  const { args: diffArgs, scope, label } = resolveDiffArgs(scopeOpts, false);
  if (capture) {
    const untracked =
      scope === "working" && includeUntracked
        ? collectUntracked(cwd, git, scopeOpts.paths, true)
        : { blocks: "", files: [], skipped: [] };
    const snapshot = createReviewSnapshot({
      cwd,
      git,
      scope,
      opts: scopeOpts,
      untracked,
      readFile: (file, limit) =>
        readReviewFile(fs.realpathSync.native(cwd), file, limit),
      maxDiffChars: MAX_DIFF_CHARS,
    });
    if (untracked.render) {
      untracked.files = untracked.files.filter((file) =>
        snapshot.contents.has(file),
      );
      untracked.blocks = untracked.render(untracked.files);
    }
    return {
      snapshot,
      scope,
      label,
      untracked,
      diff: snapshot.diff,
      summary: `Snapshot ${snapshot.info.id} (${snapshot.info.left} → ${snapshot.info.right}). Only the supplied files are readable. Use right-side hunk coordinates and these exact paths: ${JSON.stringify(snapshot.info.files)}`,
      hasDiff: Boolean(snapshot.diff),
      hasUntracked: Boolean(untracked.blocks),
      truncated: snapshot.truncated,
    };
  }
  const { args: statArgs } = resolveDiffArgs(scopeOpts, true);
  let diff = "";
  let summary = "";
  try {
    diff = git(diffArgs, { cwd });
    summary = git(statArgs, { cwd });
  } catch (err) {
    throw new Error(`git diff failed: ${err.message}`);
  }
  // Untracked new files only matter for the default working scope; staged /
  // base / range are already fully described by git.
  let untracked = { blocks: "", files: [], skipped: [] };
  if (scope === "working" && includeUntracked) {
    untracked = collectUntracked(cwd, git, scopeOpts.paths);
  }
  const hasDiff = Boolean(diff.trim());
  const hasUntracked = Boolean(untracked.blocks);
  const truncated = diff.length > MAX_DIFF_CHARS;
  if (truncated) diff = diff.slice(0, MAX_DIFF_CHARS);
  return {
    diff,
    summary,
    scope,
    label,
    untracked,
    hasDiff,
    hasUntracked,
    truncated,
  };
}

/** Run `gh` with an argv array (no shell). UTF-8 in/out; throws on failure. */
export function ghCli(args, { cwd, input } = {}) {
  const res = _deps.spawnSync("gh", args, {
    cwd,
    input,
    encoding: "utf-8",
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
    origin: "review:command-gh",
    policy: "allow",
    scope: "review",
    shell: false,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    const msg = (res.stderr || res.stdout || "").toString().trim();
    throw new Error(msg || `gh ${args.join(" ")} failed (exit ${res.status})`);
  }
  return (res.stdout || "").toString();
}

/** Resolve the PR for the current branch via gh (read-only). Throws if none. */
function resolvePr(cwd, gh) {
  let out;
  try {
    out = gh(
      [
        "pr",
        "view",
        "--json",
        "number,baseRefName,baseRefOid,headRefName,headRefOid,url",
      ],
      { cwd },
    );
  } catch (err) {
    throw new Error(
      `no open PR for the current branch (gh: ${err.message}). ` +
        "Push the branch and open a PR first, or use `cc review` without --comment.",
    );
  }
  let pr;
  try {
    pr = JSON.parse(out);
  } catch {
    throw new Error("could not parse `gh pr view` output.");
  }
  let repo = null;
  try {
    repo = JSON.parse(
      gh(["repo", "view", "--json", "nameWithOwner"], { cwd }),
    ).nameWithOwner;
  } catch {
    repo = null;
  }
  return { ...pr, repo };
}

function snapshotOptions(snapshot) {
  return {
    allowedTools: ["read_file"],
    exactToolNames: true,
    reviewSnapshotRead: snapshot.read,
    hermeticExecution: true,
    useRegisteredMcp: false,
    ide: false,
    jetbrains: false,
    ephemeral: true,
  };
}

function parseFindingsResult(text) {
  if (!text) return { valid: false, findings: [] };
  let s = String(text).trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*)```$/i);
  if (fence) s = fence[1].trim();
  // Try a BALANCED array first (stops at the first complete [...]); fall back to
  // the greedy first-[..last-] slice. The greedy slice ALONE over-captures when
  // the reply has trailing prose or a stray `]` (e.g. "findings: [ … ]. See [1]")
  // — JSON.parse then fails and EVERY finding is silently dropped.
  const candidates = [];
  const balanced = firstBalancedJson(s, "[");
  if (balanced) candidates.push(balanced);
  const start = s.indexOf("[");
  const end = s.lastIndexOf("]");
  if (start !== -1 && end > start) candidates.push(s.slice(start, end + 1));
  let arr = null;
  let selectedCandidate = null;
  for (const c of candidates) {
    try {
      const parsed = JSON.parse(c);
      if (Array.isArray(parsed)) {
        arr = parsed;
        selectedCandidate = c;
        break;
      }
    } catch {
      /* try the next candidate */
    }
  }
  if (!arr) return { valid: false, findings: [] };
  const mapped = arr
    .filter(
      (f) =>
        f &&
        typeof f === "object" &&
        f.path &&
        Number.isFinite(Number(f.line)) &&
        Number(f.line) > 0,
    )
    .map((f) => ({
      path: String(f.path),
      line: Math.floor(Number(f.line)),
      severity: f.severity ? String(f.severity) : "Note",
      title: f.title ? String(f.title) : "",
      body: f.body ? String(f.body) : f.title ? String(f.title) : "finding",
    }));
  // Collapse duplicate findings the model may repeat for the same path:line:title
  // (keeps the highest severity). Shape-preserving for this {path,line,severity,
  // title,body} model — see review-pipeline.dedupeFindings.
  return {
    valid:
      mapped.length === arr.length &&
      selectedCandidate?.trim() === s.trim() &&
      arr.every(
        (f) =>
          typeof f.path === "string" &&
          f.path.trim() &&
          Number.isSafeInteger(f.line) &&
          ["title", "body", "severity"].every(
            (key) => !(key in f) || typeof f[key] === "string",
          ),
      ),
    findings: dedupeFindings(mapped),
  };
}

/** Lenient for display. Publication and verification require a complete response. */
export function parseFindings(text) {
  return parseFindingsResult(text).findings;
}

/** Format one finding into a PR comment body. Pure. */
export function buildCommentBody(f) {
  const sev = f.severity ? `**[${f.severity}]** ` : "";
  const title = f.title ? `${f.title}\n\n` : "";
  return `${sev}${title}${f.body}`.trim();
}

/** Build the GitHub "create review" API payload from findings. Pure. */
export function buildReviewPayload(findings, { commitId } = {}) {
  const comments = (findings || []).map((f) => ({
    path: f.path,
    line: f.line,
    side: "RIGHT",
    body: buildCommentBody(f),
  }));
  const payload = {
    event: "COMMENT",
    body: `cc review — ${comments.length} finding(s).`,
    comments,
  };
  if (commitId) payload.commit_id = commitId;
  return payload;
}

/**
 * Post the findings to the PR as a single review with inline comments
 * (outward-facing — callers gate this behind --dry-run / confirmation).
 */
export function postReviewComments(
  pr,
  findings,
  { gh = ghCli, cwd, commitId } = {},
) {
  if (!pr || !pr.repo || !pr.number) {
    throw new Error("cannot post: PR repo/number not resolved.");
  }
  const payload = buildReviewPayload(findings, { commitId });
  const out = gh(
    [
      "api",
      "--method",
      "POST",
      `repos/${pr.repo}/pulls/${pr.number}/reviews`,
      "--input",
      "-",
    ],
    { cwd, input: JSON.stringify(payload) },
  );
  try {
    return JSON.parse(out);
  } catch {
    return { raw: out };
  }
}

/**
 * Comment-mode review: resolve the PR, collect its diff, get machine-readable
 * findings from one read-only agent turn. Side-effect-free (PR resolution is a
 * read); the caller posts after confirmation. Deps injected for tests.
 *
 * @returns {Promise<{empty:boolean, pr:object, findings:object[], scope?:string,
 *                     label?:string, isError?:boolean}>}
 */
export async function runReviewComment(options = {}, deps = {}) {
  if (options.fix) throw new Error("--comment cannot be combined with --fix");
  const cwd = options.cwd || process.cwd();
  const git = deps.git || gitCli;
  const gh = deps.gh || ghCli;
  const repoCheck = deps.isGitRepo || isGitRepo;
  if (!repoCheck(cwd, git)) {
    throw new Error("cc review needs a git work tree.");
  }

  const pr = (deps.resolvePr || resolvePr)(cwd, gh);

  // Local branch names may be stale. Even explicit ranges must describe
  // the exact PR, from its merge base through the advertised head.
  const oid = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;
  const mismatch = {
    empty: false,
    pr,
    findings: [],
    isError: true,
    complete: false,
    exitCode: 1,
    failure: "pr-target-mismatch",
  };
  if (!oid.test(pr.baseRefOid) || !oid.test(pr.headRefOid)) return mismatch;
  const explicitScope = options.staged || options.base || options.range;
  const scopeOpts = {
    staged: options.staged === true,
    base: options.base || (explicitScope ? null : pr.baseRefOid),
    range: options.range || null,
    paths: options.paths ?? [],
  };

  const collected = collectReviewDiff(scopeOpts, {
    cwd,
    git,
    includeUntracked: false,
    capture: true,
  });
  const snapshot = collected.snapshot;
  if (
    explicitScope &&
    snapshot.info.left !==
      git(["merge-base", "--all", pr.baseRefOid, pr.headRefOid], { cwd }).trim()
  )
    return mismatch;
  if (
    snapshot.info.skipped.length ||
    snapshot.info.right !== pr.headRefOid ||
    git(["rev-parse", "--show-prefix"], { cwd }).trim()
  ) {
    return {
      empty: false,
      pr,
      findings: [],
      isError: true,
      complete: false,
      exitCode: 1,
      failure: snapshot.info.skipped.length
        ? "incomplete-input"
        : "pr-target-mismatch",
    };
  }
  if (!collected.hasDiff && !collected.hasUntracked) {
    return { empty: true, pr, findings: [] };
  }

  // LLM config defaults (parity with runReview).
  try {
    const loadConfig =
      deps.loadConfig || (await import("../lib/config-manager.js")).loadConfig;
    const { applyConfigLlmDefaults } = deps.applyConfigLlmDefaults
      ? { applyConfigLlmDefaults: deps.applyConfigLlmDefaults }
      : await import("../lib/llm-config-defaults.js");
    applyConfigLlmDefaults(options, loadConfig().llm || {}, {
      explicitModel: options.model,
    });
  } catch {
    /* fall back to runner defaults */
  }

  const prompt = buildReviewPrompt({
    diff: collected.hasDiff ? collected.diff : "(no tracked changes)",
    summary: collected.summary,
    effort: normalizeEffort(options.effort),
    mode: resolveReviewMode(options),
    comment: true,
    label: collected.label,
    truncated: collected.truncated,
  });

  const run =
    deps.runAgentHeadless ||
    (await import("../runtime/headless-runner.js")).runAgentHeadless;
  // Suppress the runner's own stdout/stderr — we only want the structured result.
  const outcome = await run(
    {
      prompt,
      model: options.model,
      provider: options.provider,
      baseUrl: options.baseUrl,
      apiKey: options.apiKey,
      outputFormat: "text",
      permissionMode: "plan",
      ...snapshotOptions(snapshot),
      maxTurns: Number.isFinite(options.maxTurns) ? options.maxTurns : 20,
      cwd,
      expandFileRefs: false,
    },
    { writeOut: () => {}, writeErr: () => {} },
  );

  const parsed = parseFindingsResult(outcome?.result);
  const failure = reviewRunFailed(outcome)
    ? "runner-error"
    : !parsed.valid
      ? "invalid-findings"
      : collected.truncated
        ? "diff-truncated"
        : parsed.findings.map(snapshot.validate).find(Boolean) ||
          (snapshot.info.skipped.length || !snapshot.current()
            ? "snapshot-changed"
            : null);
  return {
    empty: false,
    pr,
    scope: collected.scope,
    label: collected.label,
    findings: failure ? [] : parsed.findings,
    isError: Boolean(failure),
    complete: !failure,
    ...(failure ? { failure, exitCode: 1 } : {}),
  };
}

function reviewRunFailed(outcome) {
  return (
    !outcome ||
    outcome.isError === true ||
    (outcome.exitCode != null && outcome.exitCode !== 0)
  );
}

// ── multi-agent fan-out (opt-in `--multi`) ──────────────────────────────────
// A high-confidence review runs one focused FINDER per dimension, then dedupes
// and ranks their findings into a single structured report — instead of the
// default single agent that hunts everything at once. Each finder is blind to
// the others; overlapping findings merge (union categories, keep max severity).

/** The review dimensions fanned out, one finder agent each. */
export const REVIEW_DIMENSIONS = Object.freeze([
  {
    key: "correctness",
    label: "correctness",
    hint: "logic errors, off-by-one, null/undefined, wrong API usage, unhandled errors, race conditions",
  },
  {
    key: "security",
    label: "security",
    hint: "injection, auth/authz gaps, secrets, path traversal, SSRF, unsafe deserialization, missing input validation",
  },
  {
    key: "performance",
    label: "performance",
    hint: "N+1 queries, unbounded loops, sync IO on hot paths, memory leaks, needless allocations/copies",
  },
  {
    key: "tests",
    label: "test coverage",
    hint: "untested branches, missing edge cases, weak assertions, changed behavior lacking a test",
  },
]);

const JSON_FINDINGS_CONTRACT =
  'Output ONLY a JSON array (no prose, no fences). Each element: {"path":"file","line":12,"severity":"Critical|High|Medium|Low|Note","title":"one-line issue","body":"why it is a bug and how to fix"}. Output [] if you find nothing.';

/** Build a single dimension finder's prompt from the shared diff context. Pure. */
export function buildDimensionPrompt(ctx = {}, dim = {}) {
  const {
    diff = "",
    summary = "",
    label = "",
    untrackedBlocks = "",
    truncated = false,
  } = ctx;
  return [
    `You are a ${dim.label} code reviewer. Report ONLY ${dim.label} issues: ${dim.hint}.`,
    `Review this diff (${label}). ${summary}`,
    truncated ? "(diff truncated — review what is shown)" : "",
    "```diff",
    diff,
    "```",
    Array.isArray(untrackedBlocks)
      ? untrackedBlocks.join("\n")
      : untrackedBlocks,
    "",
    JSON_FINDINGS_CONTRACT,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** Render a structured review report to markdown. Pure. */
export function renderMultiFinderReport(
  report = {},
  byDimension = {},
  failures = [],
) {
  const findings = report.findings || [];
  const summary = report.summary || { total: 0, bySeverity: {} };
  const sevOrder = ["Critical", "High", "Medium", "Low", "Note"];
  const lines = [];
  lines.push(`# Multi-agent review — ${summary.total} finding(s)`);
  lines.push("");
  lines.push(
    sevOrder.map((s) => `${s}: ${summary.bySeverity?.[s] || 0}`).join("  ·  "),
  );
  const dimLine = Object.entries(byDimension)
    .map(([k, v]) => `${k} ${v}`)
    .join("  ·  ");
  if (dimLine) lines.push(`By dimension: ${dimLine}`);
  lines.push("");
  for (const f of findings) {
    lines.push(
      `## [${f.severity}] ${f.path}:${f.line}${f.category ? ` (${f.category})` : ""}`,
    );
    if (f.failure_scenario) lines.push(f.failure_scenario);
    if (f.evidence) lines.push(`> ${f.evidence}`);
    lines.push("");
  }
  if (failures.length) {
    lines.push("Review incomplete.");
    for (const { stage, dimension, code } of failures)
      lines.push(
        `- ${stage}${dimension ? " (" + dimension + ")" : ""} — ${code}`,
      );
  } else if (findings.length === 0) lines.push("No findings.");
  return lines.join("\n") + "\n";
}

/** Build a skeptic verifier's prompt for one finding. Pure. */
export function buildVerifierPrompt(f = {}, snapshot) {
  return [
    "You are a SKEPTICAL code reviewer. Independently verify the finding below by reading the actual code with your tools. Refute only if the evidence contradicts it.",
    snapshot
      ? `Snapshot ${snapshot.info.id} (${snapshot.info.left} → ${snapshot.info.right}). Right-side line ${f.line}: ${JSON.stringify(snapshot.line(f))}. Read surrounding lines with read_file. If evidence is unavailable, reply {"reproduced":null,"reason":"unavailable"}.`
      : "",
    snapshot && f.category !== "tests"
      ? "If reproduced and a single-line fix fully resolves this finding, supply replacement as the complete corrected line including indentation, without newline or markdown. Use null if fixing this issue requires any other changes."
      : "",
    `Finding: [${f.severity}] ${f.path}:${f.line}`,
    f.title ? `Claim: ${f.title}` : "",
    f.evidence || f.failureScenario
      ? `Details: ${f.evidence || f.failureScenario}`
      : "",
    "",
    `Reply with ONLY a JSON object (no prose): {"reproduced": true|false${snapshot ? "|null" : ""}, "confidence": 0.0-1.0, "reason": "one line"${snapshot && f.category !== "tests" ? ', "replacement": string|null' : ""}}. Set reproduced=true ONLY if the defect is real and reachable.`,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** Parse a verifier reply into an applyVerdicts verdict. Pure; null if unparseable. */
export function parseVerdict(text) {
  const balanced = firstBalancedJson(String(text || ""), "{");
  if (!balanced) return null;
  let obj;
  try {
    obj = JSON.parse(balanced);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object") return null;
  const reproduced = obj.reproduced ?? obj.verified;
  if (
    typeof reproduced !== "boolean" ||
    (obj.verified != null && obj.verified !== reproduced)
  )
    return null;
  const conf = Number(obj.confidence);
  return {
    verified: reproduced,
    ...(reproduced &&
    typeof obj.replacement === "string" &&
    obj.replacement.trim() &&
    obj.replacement.length <= 500 &&
    !/(?!\t)[\p{Cc}\u2028-\u202e\u2066-\u2069]/u.test(obj.replacement)
      ? { replacement: obj.replacement }
      : {}),
    ...(Number.isFinite(conf) ? { confidence: conf } : {}),
    ...(obj.reason ? { note: String(obj.reason) } : {}),
  };
}

/**
 * Run one skeptic verifier agent per (already-deduped) finding and collect a
 * verdicts map keyed by findingKey. A verifier that throws, reports an error,
 * or emits an invalid verdict is recorded on the non-enumerable `failures`
 * property so the aggregate review can fail closed. Deps: { runAgentHeadless }.
 */
export async function runVerifierPass(findings, ctx = {}, deps = {}) {
  const run =
    deps.runAgentHeadless ||
    (await import("../runtime/headless-runner.js")).runAgentHeadless;
  const writeErr = ctx.writeErr || (() => {});
  const verdicts = {};
  const failures = [];
  for (const f of findings || []) {
    const context = {
      stage: "verifier",
      dimension: f.category,
      finding: findingKey(f),
    };
    let captured = "";
    let outcome;
    try {
      outcome = await run(
        {
          ...(ctx.baseOptions || {}),
          prompt: buildVerifierPrompt(f, ctx.snapshot),
          outputFormat: "text",
        },
        {
          writeOut: (s) => {
            captured += s;
          },
          writeErr,
        },
      );
    } catch {
      outcome = null;
    }
    if (reviewRunFailed(outcome)) {
      failures.push({ ...context, code: "runner-error" });
      continue;
    }
    const text = String(outcome?.result ?? captured ?? "");
    const v = parseVerdict(text);
    const exactVerdict = firstBalancedJson(text, "{");
    if (v && exactVerdict?.trim() === text.trim()) {
      verdicts[findingKey(f)] = v;
    } else {
      let unavailable = false;
      try {
        unavailable = ctx.snapshot && JSON.parse(text)?.reproduced === null;
      } catch {
        /* Malformed verdict. */
      }
      failures.push({
        ...context,
        code: unavailable ? "unverified" : "invalid-verdict",
      });
    }
  }
  Object.defineProperty(verdicts, "failures", {
    value: failures,
    enumerable: false,
  });
  return verdicts;
}

/**
 * Fan out one finder agent per review dimension, capture each finder's JSON
 * findings, and dedupe/rank them into a structured report. With `ctx.verify`, a
 * skeptic verifier agent then independently reproduces each finding and REFUTED
 * ones are dropped. Each agent runs a captured headless turn (its raw output
 * never hits stdout — only the final report does).
 * Deps: { runAgentHeadless, dimensions }.
 */
export async function runMultiFinderReview(ctx = {}, deps = {}) {
  const run =
    deps.runAgentHeadless ||
    (await import("../runtime/headless-runner.js")).runAgentHeadless;
  const dimensions = deps.dimensions || REVIEW_DIMENSIONS;
  const writeOut = ctx.writeOut || ((s) => process.stdout.write(s));
  const writeErr = ctx.writeErr || ((s) => process.stderr.write(s));

  const all = [];
  const byDimension = {};
  const failures = [...(ctx.inputFailures || [])];
  for (const dim of dimensions) {
    let captured = "";
    let outcome;
    try {
      outcome = await run(
        {
          ...(ctx.baseOptions || {}),
          prompt: buildDimensionPrompt(ctx, dim),
          outputFormat: "text",
        },
        {
          writeOut: (s) => {
            captured += s;
          },
          writeErr,
        },
      );
    } catch {
      outcome = null;
    }
    if (reviewRunFailed(outcome)) {
      failures.push({
        stage: "finder",
        dimension: dim.key,
        code: "runner-error",
      });
      byDimension[dim.key] = 0;
      continue;
    }
    const text =
      String(outcome?.result ?? captured ?? "").trim() || captured.trim();
    // Carry title into `failureScenario` (the one-line issue) and body into
    // `evidence` so the structured report keeps them; `title` stays on the
    // object so cross-dimension dedup keys on path:line:title.
    const parsed = parseFindingsResult(text);
    if (!parsed.valid || (ctx.inScope && !parsed.findings.every(ctx.inScope))) {
      failures.push({
        stage: "finder",
        dimension: dim.key,
        code: parsed.valid ? "outside-scope" : "invalid-findings",
      });
      byDimension[dim.key] = 0;
      continue;
    }
    const valid = parsed.findings.filter((f) => {
      const code = ctx.snapshot?.validate(f);
      if (code) failures.push({ stage: "finder", dimension: dim.key, code });
      return !code;
    });
    const found = valid.map((f) => ({
      path: f.path,
      line: f.line,
      severity: f.severity,
      title: f.title,
      category: dim.key,
      failureScenario: f.title || f.body || "",
      evidence: f.body || "",
    }));
    byDimension[dim.key] = found.length;
    all.push(...found);
  }

  // Optional skeptic pass: verify each unique finding; refuted ones are dropped
  // by buildReviewReport via applyVerdicts. Verify the DEDUPED set so a finding
  // reported by several finders is only checked once.
  let verdicts = {};
  let verifiedCount = null;
  if (ctx.verify) {
    const unique = dedupeFindings(all);
    verdicts = await runVerifierPass(unique, ctx, deps);
    failures.push(...(verdicts.failures || []));
    verifiedCount = Object.values(verdicts).filter((v) => v.verified).length;
  }

  // A bare diff without a captured revision cannot establish an anchor.
  const fileContents = ctx.snapshot?.contents;
  const stale = ctx.snapshot && !ctx.snapshot.current();
  if (stale) failures.push({ stage: "input", code: "snapshot-changed" });
  if (
    ctx.snapshot?.info.skipped.some((s) => s.reason === "snapshot-unavailable")
  )
    failures.push({ stage: "input", code: "snapshot-unavailable" });
  const report = buildReviewReport(all, {
    verdicts,
    fileContents,
    snapshotId: ctx.snapshot?.info.id,
    includeDrafts:
      !stale && ctx.scope === "working" && !!ctx.snapshot && !failures.length,
  });
  if (stale)
    for (const f of report.findings) {
      if (f.anchor) Object.assign(f.anchor, { status: "outdated", line: null });
    }
  const meta = {
    ...(ctx.snapshot
      ? {
          schema: "chainlesschain.review/v1",
          scope: ctx.scope,
          snapshot: ctx.snapshot.info,
        }
      : {}),
    byDimension,
    complete: failures.length === 0,
    failures: failures.map(({ stage, dimension, code }) => ({
      stage,
      dimension,
      code,
    })),
    ...(ctx.verify ? { verified: verifiedCount } : {}),
  };
  if (ctx.outputFormat === "json") {
    writeOut(`${JSON.stringify({ ...report, ...meta }, null, 2)}\n`);
  } else {
    writeOut(renderMultiFinderReport(report, byDimension, meta.failures));
  }
  return {
    exitCode: failures.length > 0 ? 1 : 0,
    isError: failures.length > 0,
    scope: ctx.scope,
    empty: false,
    multi: true,
    ...(ctx.snapshot ? { snapshot: ctx.snapshot.info } : {}),
    complete: meta.complete,
    report,
    byDimension,
    failures,
    ...(ctx.verify ? { verified: verifiedCount } : {}),
  };
}

/**
 * Core review run — collects the diff and dispatches one headless agent turn
 * (or, with `--multi`, one finder agent per dimension merged into a report).
 * Deps are injected for tests (git / runAgentHeadless / config helpers).
 *
 * @returns {Promise<{exitCode:number, isError:boolean, scope:string, empty?:boolean}>}
 */
export async function runReview(options = {}, deps = {}) {
  if (options.snapshotJson) {
    if (options.base === "" || options.range === "")
      throw new Error("Empty review revision");
    if (
      options.single ||
      options.fix ||
      options.comment ||
      [options.base, options.range, options.staged].filter(Boolean).length > 1
    ) {
      throw new Error("--snapshot-json requires one read-only review scope");
    }
    options = {
      ...options,
      multi: true,
      verify: true,
      outputFormat: "json",
      paths: (options.paths || []).map((p) => {
        if (
          !p ||
          p.includes("\0") ||
          path.isAbsolute(p) ||
          p.split(/[\\/]/u).includes("..")
        )
          throw new Error("Expected a relative review path");
        return ":(literal)" + p.split(path.sep).join("/");
      }),
    };
  }
  const cwd = options.cwd || process.cwd();
  const git = deps.git || gitCli;
  const repoCheck = deps.isGitRepo || isGitRepo;

  if (!repoCheck(cwd, git)) {
    throw new Error(
      "cc review needs a git work tree (the diff is the review input).",
    );
  }

  const effort = normalizeEffort(options.effort);
  const mode = resolveReviewMode(options);
  const {
    multi: useMulti,
    verify: useVerify,
    auto,
  } = validateReviewOptions(options);
  const fix = options.fix === true;
  const fixerExecutionBoundary = resolveFixerExecutionBoundary(options, fix);

  const scopeOpts = {
    staged: options.staged === true,
    base: options.base || null,
    range: options.range || null,
    paths: options.paths ?? [],
  };

  const {
    diff,
    summary,
    snapshot,
    scope,
    label,
    untracked,
    hasDiff,
    hasUntracked,
    truncated,
  } = collectReviewDiff(scopeOpts, {
    cwd,
    git,
    includeUntracked: options.untracked !== false,
    capture: useMulti,
  });
  const inputFailures = [
    ...new Set(untracked.skipped.map((entry) => entry.reason)),
  ].map((reason) => ({ stage: "input", code: "untracked-" + reason }));
  for (const reason of new Set(
    snapshot?.info.skipped.slice(untracked.skipped.length).map((s) => s.reason),
  ))
    inputFailures.push({ stage: "input", code: reason });
  if (truncated && !snapshot)
    inputFailures.push({ stage: "input", code: "diff-truncated" });
  if (inputFailures.length) {
    const warn = deps.writeErr || ((s) => process.stderr.write(s));
    warn(
      `Review input incomplete (${inputFailures.map((f) => f.code).join(", ")}).\n`,
    );
    if (!hasDiff && !hasUntracked && !snapshot)
      throw new Error("Review incomplete. All untracked files were skipped.");
  }
  if (!hasDiff && !hasUntracked) {
    if (snapshot) {
      const complete = !inputFailures.length;
      const report = buildReviewReport([]);
      const output = {
        schema: "chainlesschain.review/v1",
        scope,
        snapshot: snapshot.info,
        ...report,
        complete,
        failures: inputFailures,
      };
      if (options.outputFormat === "json")
        (deps.writeOut || ((s) => process.stdout.write(s)))(
          JSON.stringify(output) + "\n",
        );
      return {
        ...output,
        report,
        empty: complete,
        isError: !complete,
        exitCode: complete ? 0 : 1,
      };
    }
    return { exitCode: 0, isError: false, scope, empty: true, complete: true };
  }

  const prompt = buildReviewPrompt({
    diff: hasDiff ? diff : "(no tracked changes)",
    summary,
    effort,
    mode,
    fix,
    label,
    untrackedBlocks: untracked.blocks,
    truncated,
    failureContext: options.failureContext,
    reviewContext: options.reviewContext,
    allowedPaths: options.allowedPaths,
  });

  // LLM defaults: honor .chainlesschain/config.json `llm` like cc agent/ask.
  // The production fixer boundary is hermetic: ambient config can contain an
  // apiKeyHelper command or change providers, so it receives explicit inputs
  // only and never loads or applies project/global defaults.
  if (fixerExecutionBoundary.hermeticExecution !== true) {
    try {
      const loadConfig =
        deps.loadConfig ||
        (await import("../lib/config-manager.js")).loadConfig;
      const { applyConfigLlmDefaults } = deps.applyConfigLlmDefaults
        ? { applyConfigLlmDefaults: deps.applyConfigLlmDefaults }
        : await import("../lib/llm-config-defaults.js");
      applyConfigLlmDefaults(options, loadConfig().llm || {}, {
        explicitModel: options.model,
      });
    } catch {
      // fall back to runner defaults
    }
  }

  // --multi: fan out one finder per dimension and merge into a structured
  // report. Opt-in — or auto-enabled at high effort (a "high" review IS the
  // thorough, verified pass). The default single-pass path below is
  // byte-identical for low/medium effort with no flags.
  if (useMulti) {
    if (auto && deps.writeErr) {
      deps.writeErr(
        `high-effort review: multi-finder fan-out${useVerify ? " + verifier" : ""} auto-enabled (use --single to force single-pass)\n`,
      );
    }
    return runMultiFinderReview(
      {
        diff: hasDiff ? diff : "(no tracked changes)",
        summary,
        label,
        scope,
        untrackedBlocks: untracked.blocks,
        snapshot,
        truncated,
        inputFailures,
        verify: useVerify,
        outputFormat: options.outputFormat || "text",
        writeOut: deps.writeOut,
        writeErr: deps.writeErr,
        baseOptions: {
          ...snapshotOptions(snapshot),
          model: options.model,
          provider: options.provider,
          baseUrl: options.baseUrl,
          apiKey: options.apiKey,
          cwd,
          permissionMode: "plan",
          expandFileRefs: false,
          maxTurns: Number.isFinite(options.maxTurns) ? options.maxTurns : 20,
        },
      },
      deps,
    );
  }

  // review-only → plan mode (clamped to read-only tools, cannot mutate).
  // --fix     → acceptEdits + auto-checkpoint (reversible edits).
  const permissionMode = fix ? "acceptEdits" : "plan";
  const autoCheckpoint = fix && options.checkpoint !== false;
  const defaultMaxTurns = fix ? 40 : 20;
  const maxTurns = Number.isFinite(options.maxTurns)
    ? options.maxTurns
    : defaultMaxTurns;

  const run =
    deps.runAgentHeadless ||
    (await import("../runtime/headless-runner.js")).runAgentHeadless;

  const outcome = await run({
    prompt,
    model: options.model,
    provider: options.provider,
    baseUrl: options.baseUrl,
    apiKey: options.apiKey,
    outputFormat: options.outputFormat || "text",
    permissionMode,
    autoCheckpoint,
    checkpointSession: options.checkpointSession || `review-${scope}`,
    maxTurns,
    cwd,
    ...fixerExecutionBoundary,
    // The diff carries `@@` hunk markers and may contain `@tokens`; never run
    // the @file-reference expander over it.
    expandFileRefs: false,
  });

  return {
    ...outcome,
    scope,
    empty: false,
    complete: !reviewRunFailed(outcome) && !inputFailures.length,
    ...(inputFailures.length || reviewRunFailed(outcome)
      ? {
          isError: true,
          exitCode: outcome?.exitCode || 1,
          failures: inputFailures,
        }
      : {}),
  };
}

export function registerReviewCommand(program) {
  program
    .command("review [effort]")
    .description(
      "Diff-first code review of your changes (Claude-Code /code-review parity)",
    )
    .option("--staged", "Review staged changes only (git diff --cached)")
    .option("--base <ref>", "Review this branch vs a base ref (<ref>...HEAD)")
    .option("--range <range>", "Review an explicit revision range (e.g. A..B)")
    .option(
      "--paths <paths...>",
      "Limit the review to these paths (repeatable)",
    )
    .option("-e, --effort <level>", "low | medium | high (default: medium)")
    .option("--fix", "Apply the fixes to the working tree (auto-checkpointed)")
    .option("--security", "Security-focused review (/security-review parity)")
    .option("--simplify", "Cleanup-only review, no bug hunt (/simplify parity)")
    .option("--no-untracked", "Skip untracked new files (working scope)")
    .option(
      "--no-checkpoint",
      "With --fix: do not auto-checkpoint before edits",
    )
    .option("--model <model>", "Override the review model")
    .option("--provider <provider>", "Override the LLM provider")
    .option("--base-url <url>", "Override the API base URL")
    .option("--api-key <key>", "Override the API key")
    .option("--max-turns <n>", "Cap agent loop iterations")
    .option(
      "--comment",
      "Post findings as inline comments on the current branch's PR (via gh); defaults the scope to the PR base",
    )
    .option(
      "--dry-run",
      "With --comment: show what would be posted without posting",
    )
    .option(
      "--multi",
      "Fan out one finder agent per dimension (correctness/security/performance/tests) and merge into a structured report",
    )
    .option(
      "--verify",
      "With --multi: run a skeptic verifier agent per finding and drop the ones it cannot reproduce",
    )
    .option(
      "--single",
      "Force a single-pass review even at high effort (disables the multi-finder auto-enable)",
    )
    .option("--json", "Emit the agent result envelope as JSON")
    .option(
      "--snapshot-json",
      "Read-only verified JSON review with literal paths and snapshot coverage",
    )
    .action(async (effortArg, options) => {
      try {
        const merged = {
          ...options,
          effort: options.effort || effortArg,
          // commander stores --no-untracked as untracked:false, --no-checkpoint
          // as checkpoint:false; pass them through unchanged.
          maxTurns: options.maxTurns
            ? parseInt(options.maxTurns, 10)
            : undefined,
          outputFormat: options.json ? "json" : "text",
          cwd: process.cwd(),
        };

        // Pre-flight messaging on stderr so stdout stays a clean payload.
        const mode = resolveReviewMode(merged);
        if (merged.snapshotJson && merged.comment)
          throw new Error("--snapshot-json cannot post comments");
        const effort = normalizeEffort(merged.effort);
        validateReviewOptions(merged);
        const { label } = resolveDiffArgs({
          staged: merged.staged,
          base: merged.base,
          range: merged.range,
          paths: merged.paths,
        });
        const modeLabel =
          mode === "security"
            ? "security"
            : mode === "simplify"
              ? "cleanup-only"
              : "bugs + cleanup";

        // ── --comment: review the PR's diff and post inline comments ────────
        if (merged.comment) {
          logger.info(
            chalk.gray(
              `Reviewing PR diff · ${effort} effort · ${modeLabel} · ` +
                (merged.dryRun ? "dry-run" : "will post comments"),
            ),
          );
          const res = await runReviewComment(merged, {});
          if (res.isError) {
            logger.error(
              chalk.red(
                `PR review incomplete (${res.failure}). Nothing was posted.`,
              ),
            );
            process.exitCode = 1;
            return;
          }
          if (res.empty) {
            logger.log(chalk.gray("No changes to review on this PR."));
            return;
          }
          logger.log(
            chalk.bold(
              `${res.findings.length} finding(s) for PR #${res.pr.number}`,
            ) + chalk.gray(`  ${res.pr.url || ""}`),
          );
          for (const f of res.findings) {
            logger.log(
              `  ${chalk.yellow(`[${f.severity}]`)} ${chalk.cyan(`${f.path}:${f.line}`)} ${f.title}`,
            );
          }
          if (res.findings.length === 0) {
            logger.log(chalk.gray("Nothing to post."));
            return;
          }
          if (merged.dryRun) {
            logger.log(
              chalk.gray("(--dry-run: not posting; re-run without --dry-run)"),
            );
            return;
          }
          // Outward-facing: confirm before posting when interactive.
          if (process.stdin.isTTY) {
            const { confirm } = await import("@inquirer/prompts");
            const ok = await confirm({
              message: `Post ${res.findings.length} comment(s) to PR #${res.pr.number}?`,
              default: false,
            }).catch(() => false);
            if (!ok) {
              logger.log(chalk.gray("Aborted — nothing posted."));
              return;
            }
          }
          try {
            const current = resolvePr(merged.cwd, ghCli);
            if (
              current.headRefOid !== res.pr.headRefOid ||
              current.baseRefOid !== res.pr.baseRefOid ||
              current.number !== res.pr.number ||
              current.repo !== res.pr.repo ||
              current.baseRefName !== res.pr.baseRefName
            )
              throw new Error(
                "PR changed after review. Review the new revision before posting.",
              );
            postReviewComments(res.pr, res.findings, {
              cwd: merged.cwd,
              commitId: res.pr.headRefOid,
            });
            logger.log(
              chalk.green(
                `✓ posted ${res.findings.length} comment(s) to PR #${res.pr.number}`,
              ),
            );
          } catch (err) {
            logger.error(chalk.red(`failed to post review: ${err.message}`));
            process.exitCode = 1;
          }
          return;
        }

        if (!merged.snapshotJson)
          logger.info(
            chalk.gray(
              `Reviewing ${label} · ${effort} effort · ${modeLabel}` +
                (merged.fix ? " · applying fixes" : " · read-only"),
            ),
          );

        const result = await runReview(merged, {});

        if (result.empty && !merged.snapshotJson) {
          logger.log(chalk.gray("No changes to review."));
          return;
        }
        if (result.isError) {
          process.exitCode = result.exitCode || 1;
        }
      } catch (err) {
        logger.error(chalk.red(`review failed: ${err.message}`));
        process.exitCode = 1;
      }
    });
}
