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
  }
  return lines.join("\n");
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
    const result = await window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: TITLE + " · " + pick.label,
      },
      () =>
        run({
          command: getResolvedCli(configured),
          cwd: folder.uri.fsPath,
          args: buildReviewArgs(scope, ref, path),
          timeoutMs: 600000,
          strictUtf8: true,
          maxBufferBytes: 2 * 1024 * 1024,
        }),
    );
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
  } catch {
    return window.showErrorMessage(
      "Could not verify the snapshot review. Check the Git scope and CLI configuration or try a narrower path.",
    );
  }
}

module.exports = { buildReviewArgs, renderReview, reviewSnapshot };
