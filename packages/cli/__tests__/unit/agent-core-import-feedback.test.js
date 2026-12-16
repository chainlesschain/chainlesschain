import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { executeTool } from "../../src/runtime/agent-core.js";
import { hashLine } from "../../src/lib/hashline.js";
import { ReadFileLoopGuard } from "../../src/lib/read-file-loop-guard.js";

const lsp = vi.hoisted(() => ({ probe: vi.fn(() => null) }));
vi.mock("../../src/lib/lsp/lsp-server-registry.js", () => ({
  languageIdForFile: lsp.probe,
  resolveServer: lsp.probe,
}));

describe("file mutation import feedback", () => {
  let root;
  let target;
  let context;
  const broken = 'import { value } from "../../src/value.js";\n';
  const correct = 'import { value } from "../src/value.js";\n';

  beforeEach(() => {
    root = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "cc-import-feedback-")),
    );
    fs.mkdirSync(path.join(root, "pkg", "src"), { recursive: true });
    fs.mkdirSync(path.join(root, "pkg", "tests"));
    fs.writeFileSync(
      path.join(root, "pkg", "src", "value.js"),
      "export const value = 1;\n",
    );
    target = path.join(root, "pkg", "tests", "spec.js");
    // Exact mutation authority is bound to an existing regular-file identity.
    fs.writeFileSync(target, "// authorized output\n");
    context = {
      cwd: root,
      hermeticExecution: true,
      fileMutationScope: {
        exact: true,
        worktreeRoot: root,
        allowedPaths: ["pkg/tests/spec.js"],
      },
    };
    lsp.probe.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("reports a persisted wrong-depth import in a hermetic write without launching LSP", async () => {
    const result = await executeTool(
      "write_file",
      { path: "pkg/tests/spec.js", content: broken },
      context,
    );
    expect(result.success, JSON.stringify(result)).toBe(true);
    expect(fs.readFileSync(target, "utf8")).toBe(broken);
    expect(result.newDiagnostics).toEqual([
      expect.objectContaining({
        code: "UNRESOLVED_RELATIVE_IMPORT",
        specifier: "../../src/value.js",
      }),
    ]);
    expect(result.validation).toMatchObject({
      persisted: true,
      testsExecuted: false,
      relativeImports: "checked",
      checkedReferences: 1,
    });
    expect(lsp.probe).not.toHaveBeenCalled();
  });

  it("literal edits inspect the replacement bytes and stop reporting an import after repair", async () => {
    await executeTool(
      "write_file",
      { path: "pkg/tests/spec.js", content: correct },
      context,
    );
    const brokenEdit = await executeTool(
      "edit_file",
      {
        path: "pkg/tests/spec.js",
        old_string: "../src/value.js",
        new_string: "../../src/value.js",
      },
      context,
    );
    expect(brokenEdit.success).toBe(true);
    expect(brokenEdit.newDiagnostics?.[0].code).toBe(
      "UNRESOLVED_RELATIVE_IMPORT",
    );
    const repaired = await executeTool(
      "edit_file",
      {
        path: "pkg/tests/spec.js",
        old_string: "../../src/value.js",
        new_string: "../src/value.js",
      },
      context,
    );
    expect(repaired.success).toBe(true);
    expect(repaired.newDiagnostics).toBeUndefined();
    expect(repaired.validation).toMatchObject({
      persisted: true,
      testsExecuted: false,
      relativeImports: "checked",
      checkedReferences: 1,
      uncheckedReferences: 0,
    });
    expect(repaired.validation.message).toContain("does not establish");
    expect(fs.readFileSync(target, "utf8")).toBe(correct);
    expect(lsp.probe).not.toHaveBeenCalled();
  });

  it("hashed edits also report mistakes from their newly persisted content", async () => {
    await executeTool(
      "write_file",
      { path: "pkg/tests/spec.js", content: correct },
      context,
    );
    const result = await executeTool(
      "edit_file_hashed",
      {
        path: "pkg/tests/spec.js",
        anchor_hash: hashLine(correct.trim()),
        expected_line: correct.trim(),
        new_line: broken.trim(),
      },
      context,
    );
    expect(result.success).toBe(true);
    expect(result.newDiagnostics?.[0].specifier).toBe("../../src/value.js");
    expect(fs.readFileSync(target, "utf8")).toContain(broken.trim());
  });

  it("keeps writes successful when syntax is unsupported and honors diagnostics opt-out", async () => {
    const unsupported = "export const view = <Widget />;\n";
    const first = await executeTool(
      "write_file",
      { path: "pkg/tests/spec.js", content: unsupported },
      context,
    );
    expect(first.success).toBe(true);
    expect(first.newDiagnostics).toBeUndefined();
    vi.stubEnv("CC_EDIT_DIAGNOSTICS", "0");
    const second = await executeTool(
      "write_file",
      { path: "pkg/tests/spec.js", content: broken },
      context,
    );
    expect(second.success).toBe(true);
    expect(second.newDiagnostics).toBeUndefined();
    expect(second.validation).toMatchObject({
      persisted: true,
      testsExecuted: false,
      relativeImports: "not-checked",
    });
    expect(fs.readFileSync(target, "utf8")).toBe(broken);
    expect(lsp.probe).not.toHaveBeenCalled();
  });

  it("retains the exact mutation boundary when diagnostics are enabled", async () => {
    const forbidden = path.join(root, "pkg", "tests", "other.js");
    const result = await executeTool(
      "write_file",
      { path: "pkg/tests/other.js", content: broken },
      context,
    );
    expect(result.policy).toMatchObject({
      decision: "deny",
      via: "exact-file-mutation-scope",
    });
    expect(fs.existsSync(forbidden)).toBe(false);
    expect(result.newDiagnostics).toBeUndefined();
    expect(result.validation).toBeUndefined();
  });

  const importLine =
    'import { value as ok, missing as use } from "../src/value.js";\n';
  const save = (content = importLine) =>
    executeTool("write_file", { path: "pkg/tests/spec.js", content }, context);
  const readSource = async (id, args = {}) => {
    const result = await executeTool(
      "read_file",
      { path: "pkg/src/value.js", ...args },
      { ...context, toolCallId: id },
    );
    expect(result.error).toBeUndefined();
    return { role: "tool", tool_call_id: id, content: JSON.stringify(result) };
  };
  function startGuard() {
    const guard = new ReadFileLoopGuard();
    context.readFileLoopGuard = guard;
    guard.observeVisibleMessages([]);
    return guard;
  }
  function expectPathOnly(result) {
    expect(result.success).toBe(true);
    expect(result.validation).toMatchObject({
      relativeImports: "checked",
      namedImports: "unverified",
      checkedNamedImports: 0,
      uncheckedNamedImports: 2,
    });
    expect(result.validation.message).toMatch(/paths only/i);
    expect(result.newDiagnostics).toBeUndefined();
  }

  it("checks imports from complete delivered pages after compaction without loading the dependency", async () => {
    const guard = startGuard();
    const source = path.join(root, "pkg/src/value.js");
    fs.writeFileSync(
      source,
      "export const value = 1;\nexport const privateFixtureName = 2;\n",
    );
    const first = await readSource("one", { offset: 1, limit: 1 });
    guard.observeVisibleMessages([first]);
    const last = await readSource("two", { offset: 2, limit: 2 });
    guard.observeVisibleMessages([first, last]);
    guard.observeVisibleMessages([]);
    const readSync = vi.spyOn(fs, "readFileSync");
    const readAsync = vi.spyOn(fs.promises, "readFile");
    const result = await save();
    for (const spy of [readSync, readAsync]) {
      expect(spy.mock.calls.some(([f]) => f === source)).toBe(false);
      spy.mockRestore();
    }
    expect(result.validation).toMatchObject({
      persisted: true,
      testsExecuted: false,
      namedImports: "checked",
      checkedNamedImports: 2,
      uncheckedNamedImports: 0,
    });
    expect(result.newDiagnostics).toEqual([
      expect.objectContaining({
        code: "MISSING_NAMED_EXPORT",
        specifier: "../src/value.js",
        name: "missing",
        line: 1,
        column: 23,
      }),
    ]);
    expect(JSON.stringify(result)).not.toContain("privateFixtureName");
    const fixed = await executeTool(
      "edit_file",
      {
        path: "pkg/tests/spec.js",
        old_string: "missing as use",
        new_string: "privateFixtureName as use",
      },
      context,
    );
    expect(fixed.validation.namedImports).toBe("checked");
    expect(fixed.newDiagnostics).toBeUndefined();
    expect(lsp.probe).not.toHaveBeenCalled();
  });

  it("can verify only some relative names and keeps existing path errors first", async () => {
    const guard = startGuard();
    guard.observeVisibleMessages([await readSource("source")]);
    const result = await save(
      importLine + 'import { maybe } from "../src/unread.js";\n',
    );
    expect(result.validation).toMatchObject({
      namedImports: "partial",
      checkedNamedImports: 2,
      uncheckedNamedImports: 1,
    });
    expect(result.newDiagnostics.map((d) => d.code)).toEqual([
      "UNRESOLVED_RELATIVE_IMPORT",
      "MISSING_NAMED_EXPORT",
    ]);
  });

  it("checks new named imports on a hashed edit", async () => {
    const guard = startGuard();
    guard.observeVisibleMessages([await readSource("source")]);
    await save(correct);
    const updated = await executeTool(
      "edit_file_hashed",
      {
        path: "pkg/tests/spec.js",
        anchor_hash: hashLine(correct.trim()),
        expected_line: correct.trim(),
        new_line: importLine.trim(),
      },
      context,
    );
    expect(updated.validation.namedImports).toBe("checked");
    expect(updated.newDiagnostics[0].code).toBe("MISSING_NAMED_EXPORT");
  });

  it("does not turn historical coverage into a source copy after compaction", async () => {
    const guard = startGuard();
    fs.writeFileSync(
      path.join(root, "pkg/src/value.js"),
      "export const value = 1;\nexport const other = 2;\n",
    );
    guard.observeVisibleMessages([
      await readSource("one", { offset: 1, limit: 1 }),
    ]);
    guard.observeVisibleMessages([
      await readSource("two", { offset: 2, limit: 2 }),
    ]);
    expectPathOnly(await save());
  });

  it.each([
    "none",
    "partial",
    "omitted",
    "wrong-id",
    "duplicate-id",
    "forged",
    "hashed",
    "changed",
    "invalidated",
    "utf16le",
  ])("reports path checks only for %s source evidence", async (mode) => {
    const guard = startGuard();
    const source = path.join(root, "pkg/src/value.js");
    fs.writeFileSync(
      source,
      "export const value = 1;\nexport const other = 2;",
      mode === "utf16le" ? "utf16le" : "utf8",
    );
    if (mode !== "none") {
      const message = await readSource("one", {
        ...(mode === "partial" ? { limit: 1 } : {}),
        ...(mode === "hashed" ? { hashed: true } : {}),
        ...(mode === "utf16le" ? { encoding: "utf16le" } : {}),
      });
      const value = JSON.parse(message.content);
      if (mode === "wrong-id") message.tool_call_id = "other";
      if (mode === "omitted") value.contentOmitted = true;
      if (mode === "forged")
        value.content = value.content.replace("other", "fakeX");
      guard.observeVisibleMessages([
        { ...message, content: JSON.stringify(value) },
        ...(mode === "duplicate-id" ? [message] : []),
      ]);
      if (mode === "changed")
        fs.appendFileSync(source, "\nexport const missing = 3;");
      if (mode === "invalidated") guard.invalidateFile(source);
    }
    expectPathOnly(await save());
  });

  it.each([
    "module.exports = { value: 1 };",
    "export const value = 1; module.exports = {};",
    "export * from './other.js';",
    "export { value } from './other.js';",
    "import { value } from './other.js'; export { value };",
    "export const { value } = source;",
    "export const value = ;",
  ])(
    "does not infer names from unsupported module syntax: %s",
    async (text) => {
      const guard = startGuard();
      fs.writeFileSync(path.join(root, "pkg/src/value.js"), text);
      guard.observeVisibleMessages([await readSource("one")]);
      expectPathOnly(await save());
    },
  );
});
