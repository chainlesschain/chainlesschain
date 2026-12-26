"use strict";

const { getResolvedCli } = require("../cli-binary");
const { runCliResult } = require("../chat/introspect-commands");

const TITLE = "ChainlessChain · Review Git snapshot";
const SCOPES = [
  {
    label: "Working tree",
    description: "Saved changes, including new files",
    scope: "working",
  },
  { label: "Staged changes", description: "Git index", scope: "staged" },
  {
    label: "Compare with base",
    description: "Merge base to HEAD",
    scope: "base",
  },
  { label: "Revision range", description: "A..B", scope: "range" },
];

function invalidInput(scope, ref, path) {
  if (!SCOPES.some((item) => item.scope === scope))
    return "Unknown review scope.";
  if (scope === "base" || scope === "range") {
    if (!ref || display(ref) !== ref || ref.includes(" "))
      return "Enter a Git revision.";
    const parts = ref.split("..");
    if (
      parts.length !== (scope === "range" ? 2 : 1) ||
      ref.includes("...") ||
      parts.some((part) => !part.trim() || part.startsWith("-"))
    )
      return "Use a single revision for base, or A..B for a range.";
  }
  if (
    path &&
    (!path.trim() ||
      display(path) !== path ||
      /^[\\/]|^[a-z]:/iu.test(path) ||
      path.split(/[\\/]/u).includes(".."))
  )
    return "Enter one workspace-relative path.";
  return undefined;
}

function buildReviewArgs(scope, ref, path) {
  const error = invalidInput(scope, ref, path);
  if (error) throw new Error(error);
  const args = ["review", "--snapshot-json"];
  if (scope === "staged") args.push("--staged");
  if (scope === "base" || scope === "range")
    args.push("--" + scope + "=" + ref);
  if (path) args.push("--paths=" + path);
  return args;
}

// CLI output is untrusted text. Never render it as Markdown, HTML, or commands.
function display(value) {
  if (typeof value !== "string") throw new Error("Invalid review field");
  return value.replace(/[\p{Cc}\u2028-\u202e\u2066-\u2069]/gu, " ");
}

function renderReview(result, scope) {
  if (result.timedOut || result.signal || ![0, 1].includes(result.code)) {
    throw new Error("Review process failed");
  }
  const response = JSON.parse(result.stdout);
  const { snapshot, findings, failures, complete } = response;
  if (
    response.schema !== "chainlesschain.review/v1" ||
    response.scope !== scope ||
    complete !== (result.code === 0) ||
    !snapshot?.id ||
    !snapshot.left ||
    !snapshot.right ||
    !Array.isArray(snapshot.files) ||
    !Array.isArray(snapshot.skipped) ||
    !Array.isArray(findings) ||
    !Array.isArray(failures) ||
    (complete && (failures.length || snapshot.skipped.length))
  ) {
    throw new Error("Invalid snapshot review");
  }

  const lines = [
    complete ? "Review complete" : "Review incomplete",
    "Scope: " + scope,
    "Snapshot: " + display(snapshot.id),
    display(snapshot.left) + " → " + display(snapshot.right),
    "",
    "Reviewed files (" + snapshot.files.length + ")",
    ...snapshot.files.map((file) => "  " + display(file)),
  ];
  for (const row of snapshot.skipped)
    lines.push("Skipped " + display(row.path) + " · " + display(row.reason));
  for (const row of failures)
    lines.push("Failed " + display(row.stage) + " · " + display(row.code));
  lines.push("", "Findings (" + findings.length + ")");
  for (const item of findings) {
    const anchor = item.anchor;
    const current =
      anchor?.status === "current" &&
      anchor.line === item.line &&
      Number.isSafeInteger(item.line) &&
      item.line > 0 &&
      anchor.id;
    lines.push(
      "[" +
        display(item.severity) +
        "] " +
        display(item.path) +
        (current
          ? ":" + item.line + " · " + display(anchor.id)
          : " · file only") +
        (item.verified === true ? " · verified" : " · unverified"),
      "  " + display(item.failure_scenario),
      "  " + display(item.evidence),
    );
    if (
      current &&
      anchor.file === item.path &&
      snapshot.files.includes(item.path) &&
      /^[0-9a-f]{64}$/.test(anchor.baseHash) &&
      typeof anchor.anchorLine === "string"
    ) {
      lines.push(
        "  Snapshot line " +
          item.line +
          " | " +
          display(anchor.anchorLine).slice(0, 360),
      );
    }
  }
  return lines.join("\n");
}

// Keep the review read-only until a user selects a specific verified draft.
// Only original file-backed, clean working-tree documents may be edited.
function draftFor(response, index) {
  const item = response.findings?.[index],
    a = item?.anchor;
  if (
    response.scope !== "working" ||
    response.complete !== true ||
    !/^[a-f0-9]{64}$/.test(response.snapshot?.id) ||
    item?.verified !== true ||
    a?.status !== "current" ||
    !/^[a-f0-9]{64}$/.test(a.id) ||
    !/^[a-f0-9]{64}$/.test(a.baseHash) ||
    a.file !== item.path ||
    typeof item.path !== "string" ||
    !response.snapshot.files.includes(item.path) ||
    /[\\:\p{Cc}]/u.test(item.path) ||
    item.path
      .split("/")
      .some((p) => !p || /^\.{1,2}$|^\.git$|[ .]$/i.test(p)) ||
    !Number.isSafeInteger(item.line) ||
    item.line <= 0 ||
    a.line !== item.line ||
    typeof a.anchorLine !== "string" ||
    typeof item.replacement !== "string"
  )
    return null;
  const before = a.anchorLine.replace(/\r$/u, ""),
    after = item.replacement;
  if (
    !after.trim() ||
    before === after ||
    [before, after].some(
      (line) =>
        line.length > 500 ||
        /(?!\t)[\p{Cc}\u2028-\u202e\u2066-\u2069]/u.test(line),
    )
  )
    return null;
  return { file: item.path, line: item.line, before, after, hash: a.baseHash };
}

async function previewDraft(vscode, folder, draft) {
  const fs = require("node:fs"),
    path = require("node:path");
  const { workspace, window } = vscode;
  const root = folder.uri.fsPath;
  if (!workspace.isTrusted || folder.uri.scheme !== "file") return;
  const file = path.join(root, draft.file);
  function sameFile() {
    if (
      !workspace.isTrusted ||
      !workspace.workspaceFolders?.some((f) => f.uri.fsPath === root)
    )
      return false;
    const target = path.join(fs.realpathSync(root), draft.file);
    const stat = fs.lstatSync(file);
    return (
      stat.isFile() &&
      stat.nlink === 1 &&
      stat.size <= 2 * 1024 * 1024 &&
      fs.realpathSync(file) === target &&
      require("node:crypto")
        .createHash("sha256")
        .update(fs.readFileSync(file))
        .digest("hex") === draft.hash
    );
  }
  const stale = () =>
    window.showWarningMessage(
      "Draft unavailable. Check trust, path and file version, then review again.",
    );
  if (!sameFile()) return stale();
  const doc = await workspace.openTextDocument(vscode.Uri.file(file));
  const version = doc.version;
  const matches = () =>
    !doc.isClosed &&
    doc.version === version &&
    !doc.isDirty &&
    doc.uri.fsPath === file &&
    doc.lineCount >= draft.line &&
    doc.lineAt(draft.line - 1).text === draft.before &&
    sameFile();
  if (!matches()) return stale();
  const apply = "Apply to editor";
  const answer = await window.showWarningMessage(
    "Apply this suggested change?",
    {
      modal: true,
      detail:
        draft.file +
        ":" +
        draft.line +
        "\n− " +
        draft.before +
        "\n+ " +
        draft.after,
    },
    apply,
  );
  if (answer !== apply) return;
  if (!matches()) return stale();
  const editor = await window.showTextDocument(doc);
  if (editor.document !== doc || !matches()) return stale();
  const ok = await editor.edit((builder) =>
    builder.replace(doc.lineAt(draft.line - 1).range, draft.after),
  );
  if (!ok) return stale();
}
async function reviewSnapshot(vscode, output, run = runCliResult) {
  const { workspace, window } = vscode;
  const folders = workspace.workspaceFolders;
  if (!workspace.isTrusted || !folders?.length) {
    return window.showWarningMessage(
      "Open a trusted workspace to review Git changes.",
    );
  }
  const folder =
    folders.length === 1 ? folders[0] : await window.showWorkspaceFolderPick();
  if (!folder) return;
  const pick = await window.showQuickPick(SCOPES, {
    title: TITLE,
    placeHolder:
      "Read-only review through your CLI model. Unsaved edits are excluded.",
  });
  if (!pick) return;
  const { scope } = pick;
  let ref = "";
  if (scope === "base" || scope === "range") {
    ref = await window.showInputBox({
      title: TITLE,
      prompt:
        scope === "base" ? "Base branch or revision" : "Revision range (A..B)",
      validateInput: (value) => invalidInput(scope, value, ""),
    });
    if (ref == null) return;
  }
  const path = await window.showInputBox({
    title: TITLE + " · " + pick.label,
    prompt:
      "Optional literal path relative to " +
      folder.name +
      ". Press Enter to review this scope.",
    placeHolder: "Leave empty for all changed files",
    validateInput: (value) => invalidInput(scope, ref, value),
  });
  if (path == null || !workspace.isTrusted) return;
  const configured = workspace
    .getConfiguration("chainlesschain.cli", folder.uri)
    .get("path");
  try {
    const controller = new AbortController();
    const result = await window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        cancellable: true,
        title: TITLE + " · " + pick.label,
      },
      async (_, token) => {
        const listener = token?.onCancellationRequested(() =>
          controller.abort(),
        );
        try {
          return await run({
            signal: controller.signal,
            command: getResolvedCli(configured),
            cwd: folder.uri.fsPath,
            args: buildReviewArgs(scope, ref, path),
            timeoutMs: 600000,
            strictUtf8: true,
            maxBufferBytes: 2 * 1024 * 1024,
          });
        } finally {
          listener?.dispose();
        }
      },
    );
    if (controller.signal.aborted || !workspace.isTrusted) return;
    if (result.timedOut)
      return window.showWarningMessage("Snapshot review timed out.");
    if (
      result.code !== 0 &&
      /unknown option.*--snapshot-json/i.test(result.stderr)
    ) {
      return window.showWarningMessage(
        "Update the CLI for snapshot reviews. Use /review in chat for a prompt-based working tree review. No request was resent.",
      );
    }
    const text = renderReview(result, scope);
    output.replace(text);
    output.show(true);
    // Select within the immutable report. Never reopen a checkout path as a
    // substitute for the index or another revision.
    const entries = text.split(/\n(?=\[)/u);
    if (entries.length > 1) {
      const selected = await window.showQuickPick(
        entries.slice(1).map((body, i) => ({
          index: i,
          label: "Finding " + (i + 1),
          description: body.split("\n", 1)[0],
          body,
        })),
        {
          title: TITLE + " · Inspect a finding",
          placeHolder: "Esc keeps the complete report",
        },
      );
      if (selected && workspace.isTrusted) {
        output.replace(
          entries[0] + "\n" + selected.body + "\n\nFull report\n" + text,
        );
        output.show(true);
        const draft = draftFor(JSON.parse(result.stdout), selected.index);
        if (
          draft &&
          (await window.showInformationMessage(
            "One-line fix available for " + draft.file,
            "Preview fix",
          )) === "Preview fix"
        )
          await previewDraft(vscode, folder, draft);
      }
    }
  } catch {
    return window.showErrorMessage(
      "Could not verify the snapshot review. Check the Git scope and CLI configuration or try a narrower path.",
    );
  }
}

module.exports = {
  buildReviewArgs,
  renderReview,
  reviewSnapshot,
  draftFor,
  previewDraft,
};
