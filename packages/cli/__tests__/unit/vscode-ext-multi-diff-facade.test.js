/**
 * openMultiDiff facade (slice 2) — batch multi-file review driving the REAL
 * createVscodeEditorFacade with a fake `vscode`: opens vscode.changes, prompts
 * a decision, and writes the chosen files on accept. Also checks buildIdeTools
 * exposes the tool only when the facade supports it.
 */
import { beforeEach, afterAll, describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createVscodeEditorFacade } from "../../../vscode-extension/src/vscode-facade.js";
import { buildIdeTools } from "../../../vscode-extension/src/ide-tools.js";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-multi-save-"));
const aFile = path.join(root, "a.js");
const bFile = path.join(root, "b.js");
beforeEach(() => {
  fs.writeFileSync(aFile, "1");
  fs.writeFileSync(bFile, "x\ny");
});
afterAll(() => {
  fs.unlinkSync(aFile);
  fs.unlinkSync(bFile);
  fs.rmdirSync(root);
});

function fakeVscode({ choice, picks, applyEditResult = true, save } = {}) {
  const documents = new Map();
  const writes = [];
  let untitled = 0;
  const changesCalls = [];
  const messages = [];
  const v = {
    l10n: {
      t: (m, ...a) =>
        String(m).replace(/\{(\d+)\}/g, (x, i) =>
          a[i] != null ? String(a[i]) : x,
        ),
    },
    Uri: {
      file: (p) => ({
        fsPath: p,
        scheme: "file",
        toString: () => "file://" + p,
      }),
    },
    workspace: {
      openTextDocument: async (arg) => {
        if (arg && typeof arg === "object" && "content" in arg) {
          const id = "untitled:U" + ++untitled;
          return {
            uri: { toString: () => id },
            getText: () => arg.content,
            positionAt: (n) => n,
            save: async () => true,
          };
        }
        const doc = {
          uri: arg,
          text: fs.readFileSync(arg.fsPath, "utf8"),
          isDirty: false,
          getText() {
            return this.text;
          },
          positionAt: (n) => n,
          async save() {
            if (save) return save(this);
            fs.writeFileSync(arg.fsPath, this.text);
            this.isDirty = false;
            return true;
          },
        };
        documents.set(arg.fsPath, doc);
        return doc;
      },
      applyEdit: async (edit) => {
        if (!applyEditResult) return false;
        const doc = documents.get(edit.uri.fsPath);
        doc.text = edit.text;
        doc.isDirty = true;
        return true;
      },
    },
    commands: {
      executeCommand: async (cmd, title, resources) => {
        if (cmd === "vscode.changes") changesCalls.push({ title, resources });
      },
    },
    window: {
      showInformationMessage: async (message) => {
        messages.push(message);
        return choice;
      },
      showQuickPick: async (items) =>
        typeof picks === "function" ? picks(items) : picks,
    },
    WorkspaceEdit: class {
      replace(uri, _range, text) {
        Object.assign(this, { uri, text });
        writes.push({ path: uri.fsPath, text });
      }
    },
    Range: class {},
  };
  return { vscode: v, writes, changesCalls, messages, documents };
}

const CHANGESET = [
  { path: aFile, originalText: "1", modifiedText: "2" },
  { path: bFile, originalText: "x\ny", modifiedText: "x\nY" },
  { path: "/ws/same.js", originalText: "k", modifiedText: "k" }, // no-op
];

describe("openMultiDiff facade", () => {
  it.each([
    [2, "accepted"],
    [1, "partial"],
    [0, "rejected"],
  ])("counts only %i confirmed saves", async (count, outcome) => {
    let attempts = 0;
    const fx = fakeVscode({
      choice: "Accept all",
      save(doc) {
        if (attempts++ >= count) return false;
        fs.writeFileSync(doc.uri.fsPath, doc.text);
        doc.isDirty = false;
        return true;
      },
    });
    const res = await createVscodeEditorFacade(fx.vscode).openMultiDiff({
      files: CHANGESET,
    });
    expect(res).toMatchObject({
      outcome,
      selected: 2,
      applied: count,
      total: 2,
    });
    expect(res.appliedOperations).toHaveLength(count);
    expect((res.failedOperations || []).map((f) => f.path)).toEqual(
      [aFile, bFile].slice(count),
    );
    for (const [i, f] of CHANGESET.slice(0, 2).entries()) {
      expect(fs.readFileSync(f.path, "utf8")).toBe(
        i < count ? f.modifiedText : f.originalText,
      );
      expect(fx.documents.get(f.path).isDirty).toBe(i >= count);
    }
  });

  it.each(["throw", "dirty", "mismatch", "save-as", "format"])(
    "verifies the save outcome: %s",
    async (mode) => {
      const fx = fakeVscode({
        choice: "Accept all",
        save(doc) {
          if (mode === "throw") throw new Error("cancelled");
          if (mode === "dirty") return true;
          doc.isDirty = false;
          if (mode === "format") doc.text += "\n";
          if (mode === "save-as") doc.uri = { fsPath: bFile };
          fs.writeFileSync(
            doc.uri.fsPath,
            mode === "mismatch" ? "other" : doc.text,
          );
          return true;
        },
      });
      const res = await createVscodeEditorFacade(fx.vscode).openMultiDiff({
        files: CHANGESET.slice(0, 1),
      });
      if (mode === "format") {
        expect(res).toMatchObject({
          outcome: "accepted",
          applied: 1,
          appliedOperations: [{ changedOnSave: true }],
        });
        expect(fs.readFileSync(aFile, "utf8")).toBe("2\n");
      } else {
        expect(res).toMatchObject({
          outcome: "rejected",
          applied: 0,
          failedOperations: [{ path: aFile }],
        });
        expect(fs.readFileSync(aFile, "utf8")).toBe(
          mode === "mismatch" ? "other" : "1",
        );
      }
    },
  );

  it.each([false, true])(
    "only overwrites the revision confirmed at the prompt (drift again=%s)",
    async (drift) => {
      const fx = fakeVscode({ choice: "Accept all" });
      fs.writeFileSync(aFile, "revision 2");
      fx.vscode.window.showWarningMessage = async () => {
        if (drift) fs.writeFileSync(aFile, "revision 3");
        return "Overwrite";
      };
      const res = await createVscodeEditorFacade(fx.vscode).openMultiDiff({
        files: CHANGESET.slice(0, 1),
      });
      expect(res.applied).toBe(drift ? 0 : 1);
      expect(fs.readFileSync(aFile, "utf8")).toBe(drift ? "revision 3" : "2");
    },
  );

  it("opens vscode.changes for the changed files (skipping no-ops)", async () => {
    const fx = fakeVscode({ choice: "Reject" });
    const facade = createVscodeEditorFacade(fx.vscode);
    await facade.openMultiDiff({ files: CHANGESET, title: "T" });
    expect(fx.changesCalls).toHaveLength(1);
    expect(fx.changesCalls[0].title).toBe("T");
    expect(fx.changesCalls[0].resources).toHaveLength(2); // same.js dropped
  });

  it("Accept all writes every changed file", async () => {
    const fx = fakeVscode({ choice: "Accept all" });
    const facade = createVscodeEditorFacade(fx.vscode);
    const res = await facade.openMultiDiff({ files: CHANGESET });
    expect(res).toMatchObject({ outcome: "accepted", applied: 2, total: 2 });
    expect(fx.writes.map((w) => w.path).sort()).toEqual([aFile, bFile]);
  });

  it("Pick files… writes only the selected subset", async () => {
    const fx = fakeVscode({
      choice: "Pick files…",
      picks: (items) => items.filter((i) => i.path === bFile),
    });
    const facade = createVscodeEditorFacade(fx.vscode);
    const res = await facade.openMultiDiff({ files: CHANGESET });
    expect(res).toMatchObject({
      outcome: "accepted",
      applied: 1,
      files: [bFile],
    });
    expect(fx.writes.map((w) => w.path)).toEqual([bFile]);
  });

  it("Reject (and empty pick) writes nothing", async () => {
    const fx = fakeVscode({ choice: "Reject" });
    const facade = createVscodeEditorFacade(fx.vscode);
    expect(await facade.openMultiDiff({ files: CHANGESET })).toMatchObject({
      outcome: "rejected",
    });
    expect(fx.writes).toHaveLength(0);

    const fx2 = fakeVscode({ choice: "Pick files…", picks: [] });
    const facade2 = createVscodeEditorFacade(fx2.vscode);
    expect(await facade2.openMultiDiff({ files: CHANGESET })).toMatchObject({
      outcome: "rejected",
    });
    expect(fx2.writes).toHaveLength(0);
  });

  it("an all-no-op changeset is rejected without prompting", async () => {
    const fx = fakeVscode({ choice: "Accept all" });
    const facade = createVscodeEditorFacade(fx.vscode);
    const res = await facade.openMultiDiff({
      files: [{ path: "/ws/x", originalText: "a", modifiedText: "a" }],
    });
    expect(res).toMatchObject({ outcome: "rejected", reason: "no changes" });
    expect(fx.changesCalls).toHaveLength(0);
  });

  it("applies a mixed create/delete/rename/mode-change batch", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-multi-lifecycle-"));
    const removed = path.join(dir, "remove.txt");
    const source = path.join(dir, "old.txt");
    const target = path.join(dir, "new.txt");
    const created = path.join(dir, "created.txt");
    const modeFile = path.join(dir, "run.sh");
    fs.writeFileSync(removed, "remove");
    fs.writeFileSync(source, "move");
    fs.writeFileSync(modeFile, "echo ok");
    try {
      const fx = fakeVscode({
        choice: "Accept all",
        applyEditResult: false,
      });
      const facade = createVscodeEditorFacade(fx.vscode, {
        platform: "linux",
      });
      const res = await facade.openMultiDiff({
        files: [
          {
            path: removed,
            originalText: "remove",
            modifiedText: "",
            operation: "delete",
          },
          {
            path: source,
            targetPath: target,
            originalText: "move",
            modifiedText: "move",
            operation: "rename",
          },
          {
            path: created,
            originalText: "",
            modifiedText: "created",
            operation: "create",
          },
          {
            path: modeFile,
            originalText: "echo ok",
            modifiedText: "echo ok",
            operation: "mode-change",
            oldMode: "100644",
            newMode: "100755",
          },
        ],
      });
      expect(res).toMatchObject({
        outcome: "accepted",
        applied: 4,
        total: 4,
        appliedOperations: [
          { path: removed, operation: "delete" },
          { path: source, operation: "rename", targetPath: target },
          { path: created, operation: "create" },
          {
            path: modeFile,
            operation: "mode-change",
            oldMode: "100644",
            newMode: "100755",
          },
        ],
      });
      expect(fs.existsSync(removed)).toBe(false);
      expect(fs.existsSync(source)).toBe(false);
      expect(fs.readFileSync(target, "utf8")).toBe("move");
      expect(fs.readFileSync(created, "utf8")).toBe("created");
      expect(fx.messages[0]).toContain(`rename → ${target}`);
      expect(fx.messages[0]).toContain("mode 100644 → 100755");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reports a mixed lifecycle apply failure as partial without file content", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-multi-partial-"));
    const created = path.join(dir, "created.txt");
    const existing = path.join(dir, "existing.txt");
    fs.writeFileSync(existing, "keep");
    try {
      const fx = fakeVscode({ choice: "Accept all" });
      const facade = createVscodeEditorFacade(fx.vscode);
      const res = await facade.openMultiDiff({
        files: [
          {
            path: created,
            originalText: "",
            modifiedText: "new",
            operation: "create",
          },
          {
            path: existing,
            originalText: "keep",
            modifiedText: "do not overwrite",
            operation: "create",
          },
        ],
      });
      expect(res).toMatchObject({
        outcome: "partial",
        applied: 1,
        appliedOperations: [{ path: created, operation: "create" }],
        failedOperations: [{ path: existing, operation: "create" }],
      });
      expect(JSON.stringify(res.failedOperations)).not.toContain(
        "do not overwrite",
      );
      expect(fs.readFileSync(created, "utf8")).toBe("new");
      expect(fs.readFileSync(existing, "utf8")).toBe("keep");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reports mode changes as unsupported on Windows without prompting", async () => {
    const fx = fakeVscode({ choice: "Accept all" });
    const facade = createVscodeEditorFacade(fx.vscode, { platform: "win32" });
    const res = await facade.openMultiDiff({
      files: [
        {
          path: "/ws/run.sh",
          originalText: "echo ok",
          modifiedText: "echo ok",
          operation: "mode-change",
          oldMode: "100644",
          newMode: "100755",
        },
      ],
    });
    expect(res).toMatchObject({
      outcome: "rejected",
      degraded: true,
      skippedUnsupported: ["/ws/run.sh"],
      degradation: {
        skipped: [
          {
            path: "/ws/run.sh",
            kind: "unsupported-operation",
          },
        ],
      },
    });
    expect(fx.changesCalls).toHaveLength(0);
  });
});

/**
 * Keybinding-driven decisions also work for the batch review: the same
 * Accept/Reject commands (chainlesschainDiffActive) settle openMultiDiff, with
 * keyboard Accept mapping to "Accept all" and Reject to "Reject".
 */
function fakeVscodePending() {
  const fx = fakeVscode({ choice: new Promise(() => {}) });
  const ctx = [];
  fx.vscode.commands.executeCommand = async (cmd, key, value) => {
    if (cmd === "setContext" && key === "chainlesschainDiffActive")
      ctx.push(value);
  };
  return { ...fx, ctx };
}

async function until(cond, max = 50) {
  for (let i = 0; i < max && !cond(); i++) {
    await new Promise((r) => setImmediate(r));
  }
}

describe("openMultiDiff: keybinding-driven accept / reject", () => {
  const CS = [{ path: aFile, originalText: "1", modifiedText: "2" }];

  it("acceptActiveDiff applies all changes (maps to 'Accept all')", async () => {
    const fx = fakeVscodePending();
    const facade = createVscodeEditorFacade(fx.vscode);
    const p = facade.openMultiDiff({ files: CS });
    await until(() => fx.ctx.includes(true));
    expect(fx.ctx).toEqual([true]);

    expect(facade.acceptActiveDiff()).toBe(true);
    await expect(p).resolves.toMatchObject({ outcome: "accepted", applied: 1 });
    expect(fx.writes.map((w) => w.path)).toEqual([aFile]);
    expect(fx.ctx).toEqual([true, false]);
  });

  it("rejectActiveDiff writes nothing", async () => {
    const fx = fakeVscodePending();
    const facade = createVscodeEditorFacade(fx.vscode);
    const p = facade.openMultiDiff({ files: CS });
    await until(() => fx.ctx.includes(true));

    expect(facade.rejectActiveDiff()).toBe(true);
    await expect(p).resolves.toMatchObject({ outcome: "rejected" });
    expect(fx.writes).toHaveLength(0);
    expect(fx.ctx).toEqual([true, false]);
  });
});

describe("openMultiDiff closes its review tab after a button decision", () => {
  const CS = [{ path: aFile, originalText: "1", modifiedText: "2" }];

  function fakeWithTabs(choice) {
    const closed = [];
    const activeTab = { id: "multi-diff-tab" };
    const base = fakeVscode({ choice });
    base.vscode.window.tabGroups = {
      activeTabGroup: { activeTab },
      close: async (tab) => {
        closed.push(tab);
      },
      // present but never fires → the CLOSED-by-user path isn't taken
      onDidChangeTabs: () => ({ dispose() {} }),
    };
    return { vscode: base.vscode, closed, activeTab };
  }

  it("closes the multi-diff tab on Accept all", async () => {
    const fx = fakeWithTabs("Accept all");
    const facade = createVscodeEditorFacade(fx.vscode);
    await facade.openMultiDiff({ files: CS });
    expect(fx.closed).toEqual([fx.activeTab]);
  });

  it("closes the multi-diff tab on Reject", async () => {
    const fx = fakeWithTabs("Reject");
    const facade = createVscodeEditorFacade(fx.vscode);
    await facade.openMultiDiff({ files: CS });
    expect(fx.closed).toEqual([fx.activeTab]);
  });
});

describe("openMultiDiff diff-apply-guard wiring", () => {
  it("drops binary entries from the reviewable set (they are never written)", async () => {
    const NUL = String.fromCharCode(0);
    const fx = fakeVscode({ choice: "Accept all" });
    const facade = createVscodeEditorFacade(fx.vscode);
    const res = await facade.openMultiDiff({
      files: [
        { path: aFile, originalText: "1", modifiedText: "2" },
        {
          path: "/ws/logo.png",
          originalText: "x" + NUL,
          modifiedText: "y" + NUL,
        },
      ],
    });
    expect(res).toMatchObject({
      outcome: "accepted",
      applied: 1,
      skippedBinary: ["/ws/logo.png"],
    });
    expect(fx.writes.map((w) => w.path)).toEqual([aFile]);
  });
});

describe("buildIdeTools exposes openMultiDiff conditionally", () => {
  it("present when the facade supports it; absent otherwise", () => {
    const withIt = buildIdeTools({
      getSelection: () => null,
      getDiagnostics: () => [],
      getOpenEditors: () => [],
      openDiff: () => ({}),
      openMultiDiff: () => ({}),
    });
    expect(withIt.map((t) => t.name)).toContain("openMultiDiff");
    const multi = withIt.find((t) => t.name === "openMultiDiff");
    expect(
      multi.inputSchema.properties.files.items.properties.operation.enum,
    ).toEqual(["modify", "create", "delete", "rename", "mode-change"]);

    const without = buildIdeTools({
      getSelection: () => null,
      getDiagnostics: () => [],
      getOpenEditors: () => [],
      openDiff: () => ({}),
    });
    expect(without.map((t) => t.name)).not.toContain("openMultiDiff");
  });
});

/**
 * Closing the multi-diff tab rejects (parity with openDiff): the agent unblocks
 * immediately as rejected instead of waiting for the notification to also be
 * dismissed. The tab is captured by reference (activeTabGroup.activeTab).
 */
function fakeVscodeWithTab() {
  let untitled = 0;
  const closeListeners = [];
  const tab = { id: "multidiff-tab" }; // the captured multi-diff tab (by ref)
  const v = {
    l10n: {
      t: (m, ...a) =>
        String(m).replace(/\{(\d+)\}/g, (x, i) =>
          a[i] != null ? String(a[i]) : x,
        ),
    },
    Uri: {
      file: (p) => ({
        fsPath: p,
        scheme: "file",
        toString: () => "file://" + p,
      }),
    },
    workspace: {
      openTextDocument: async (arg) => ({
        uri: {
          toString: () =>
            arg && "content" in arg ? "untitled:U" + ++untitled : "f",
        },
        getText: () => (arg && arg.content) || "",
        positionAt: (n) => n,
        save: async () => true,
      }),
      applyEdit: async () => true,
    },
    commands: { executeCommand: async () => {} },
    window: {
      showInformationMessage: () => new Promise(() => {}), // only tab-close settles
      showQuickPick: async () => null,
      tabGroups: {
        activeTabGroup: { activeTab: tab },
        onDidChangeTabs: (cb) => {
          closeListeners.push(cb);
          return { dispose: () => {} };
        },
      },
    },
    WorkspaceEdit: class {
      replace() {}
    },
    Range: class {},
  };
  return {
    vscode: v,
    tab,
    listenerCount: () => closeListeners.length,
    fireClose: (t) => closeListeners.forEach((cb) => cb({ closed: [t] })),
  };
}

describe("openMultiDiff: closing the tab rejects", () => {
  const CS = [{ path: aFile, originalText: "1", modifiedText: "2" }];

  it("resolves rejected (+closedDiff) when the captured tab closes", async () => {
    const fx = fakeVscodeWithTab();
    const facade = createVscodeEditorFacade(fx.vscode);
    const p = facade.openMultiDiff({ files: CS });
    await until(() => fx.listenerCount() > 0); // watcher registered

    fx.fireClose(fx.tab);
    await expect(p).resolves.toMatchObject({
      outcome: "rejected",
      closedDiff: true,
    });
  });

  it("ignores an unrelated tab closing", async () => {
    const fx = fakeVscodeWithTab();
    const facade = createVscodeEditorFacade(fx.vscode);
    const p = facade.openMultiDiff({ files: CS });
    await until(() => fx.listenerCount() > 0);

    fx.fireClose({ id: "some-other-tab" });
    let done = false;
    p.then(() => {
      done = true;
    });
    await new Promise((r) => setImmediate(r));
    expect(done).toBe(false); // still blocked on the reviewer

    fx.fireClose(fx.tab); // the real one settles it
    await expect(p).resolves.toMatchObject({ outcome: "rejected" });
  });
});
