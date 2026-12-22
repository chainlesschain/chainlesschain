"use strict";

// Run as --extensionTestsPath with this driver as --extensionDevelopmentPath.
// Use a fresh empty workspace. The editor, edits, saves and reopened documents
// belong to VS Code. Only the choice in the confirmation prompt is automated.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");
const vscode = require("vscode");
const { createVscodeEditorFacade } = require("../../../src/vscode-facade.js");

exports.run = async () => {
  const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
  const files = ["a", "b"].map((name) => {
    const file = path.join(root, name + ".txt");
    fs.writeFileSync(file, "old", { flag: "wx" });
    return { path: file, originalText: "old", modifiedText: "new-" + name };
  });
  const host = Object.create(vscode);
  const window = Object.create(vscode.window);
  let onPrompt = async () => "Accept all";
  Object.defineProperty(window, "showInformationMessage", {
    value: () => onPrompt(),
  });
  Object.defineProperty(host, "window", { value: window });
  const facade = createVscodeEditorFacade(host);
  const result = await facade.openMultiDiff({ files });
  assert.equal(result.outcome, "accepted", JSON.stringify(result));
  assert.equal(result.selected, 2);
  assert.equal(result.applied, 2);
  for (const file of files) {
    assert.equal(fs.readFileSync(file.path, "utf8"), file.modifiedText);
    await vscode.window.showTextDocument(vscode.Uri.file(file.path));
    await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    const doc = await vscode.workspace.openTextDocument(
      vscode.Uri.file(file.path),
    );
    assert.equal(doc.isDirty, false);
    assert.equal(doc.getText(), file.modifiedText);
  }
  // A proposal bound to an older snapshot must leave a user's live buffer alone.
  const original = files[0];
  const uri = vscode.Uri.file(original.path);
  const live = await vscode.workspace.openTextDocument(uri);
  onPrompt = async () => {
    const edit = new vscode.WorkspaceEdit();
    edit.insert(uri, live.positionAt(live.getText().length), "-user-change");
    assert.equal(await vscode.workspace.applyEdit(edit), true);
    return "Accept";
  };
  const stale = await facade.openDiff({
    path: original.path,
    originalText: original.modifiedText,
    modifiedText: "obsolete",
    requireFreshBaseline: true,
  });
  assert.equal(stale.outcome, "rejected");
  assert.equal(stale.reason, "disk-drifted");
  assert.equal(live.getText(), original.modifiedText + "-user-change");
  assert.equal(fs.readFileSync(original.path, "utf8"), original.modifiedText);
  await vscode.window.showTextDocument(live);
  await vscode.commands.executeCommand("workbench.action.files.revert");
  fs.writeFileSync(path.join(root, "result.json"), JSON.stringify(result), {
    flag: "wx",
  });
};
