import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { parse } from "acorn";

export const FILE_IMPORT_LIMITS = Object.freeze({
  contentBytes: 256 * 1024,
  references: 64,
  specifierChars: 512,
  moduleBytes: 64 * 1024,
  modulePages: 8,
  moduleTokens: 16384,
  exportNames: 128,
});

const JS_EXTENSION = /\.(?:js|mjs|cjs)$/;

const nameDigest = (name) => createHash("sha256").update(name).digest("base64");

// Only the small set of name digests outlives the already delivered text.
// Reject the whole summary if even one declaration could hide another name.
export function summarizeDirectExports(content) {
  if (
    typeof content !== "string" ||
    Buffer.byteLength(content) > FILE_IMPORT_LIMITS.moduleBytes
  )
    return null;
  try {
    let tokens = 0;
    const { body } = parse(content, {
      ecmaVersion: "latest",
      sourceType: "module",
      onToken(token) {
        if (
          ++tokens > FILE_IMPORT_LIMITS.moduleTokens ||
          (token.type.label === "name" &&
            ["module", "exports", "require"].includes(token.value))
        )
          throw new Error("Unsupported module");
      },
    });
    const names = new Set();
    for (const node of body) {
      if (node.type === "ExportAllDeclaration") return null;
      if (node.type !== "ExportNamedDeclaration") continue;
      // This check intentionally does not trace local bindings or re-exports.
      if (node.source || !node.declaration) return null;
      for (const item of node.declaration.declarations ?? [node.declaration]) {
        if (item.id?.type !== "Identifier") return null;
        names.add(nameDigest(item.id.name));
        if (names.size > FILE_IMPORT_LIMITS.exportNames) return null;
      }
    }
    return names.size ? names : null;
  } catch {
    return null;
  }
}

function inside(root, target) {
  const relative = path.relative(root, target);
  return (
    relative === "" ||
    (!path.isAbsolute(relative) &&
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`))
  );
}

// Inspect each component before descending. Never stat/realpath a link, read
// target contents, enumerate directories, or include OS errors in feedback.
// As with other path-based Node APIs, this is not atomic against directory
// replacement by another process. The caller supplies its authorized root.
function inspectPath(root, target, onFile) {
  if (!inside(root, target)) return "outside-workspace";
  const components = path
    .relative(root, target)
    .split(path.sep)
    .filter(Boolean);
  let current = root;
  for (let index = -1; index < components.length; index++) {
    if (index >= 0) current = path.join(current, components[index]);
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      return error?.code === "ENOENT" ? "missing" : "unavailable";
    }
    if (stat.isSymbolicLink()) return "symbolic-link";
    if (index < components.length - 1 && !stat.isDirectory()) {
      return "missing";
    }
    if (index === components.length - 1) {
      if (!stat.isFile()) return "not-file";
      onFile?.(stat);
      return "file";
    }
  }
  return "not-file";
}

function inspectReference(root, target, kind, onFile) {
  const state = inspectPath(root, target, onFile);
  if (kind !== "require") return state;
  // CommonJS can load directories and append extensions even when a request
  // already has a suffix. Do not claim those uncertain cases are unresolved.
  if (state === "not-file") return "commonjs-resolution";
  if (state === "missing") {
    for (const extension of [".js", ".json", ".node"]) {
      const fallback = inspectPath(root, target + extension);
      if (fallback !== "missing" && fallback !== "not-file") {
        return "commonjs-resolution";
      }
    }
  }
  return state;
}

function parseSource(content, extension) {
  const options = { ecmaVersion: "latest", locations: true };
  if (extension === ".cjs") {
    return parse(content, {
      ...options,
      sourceType: "script",
      allowReturnOutsideFunction: true,
    });
  }
  try {
    return parse(content, { ...options, sourceType: "module" });
  } catch (error) {
    if (extension === ".mjs") throw error;
    return parse(content, {
      ...options,
      sourceType: "script",
      allowReturnOutsideFunction: true,
    });
  }
}

function collectReferences(ast) {
  const references = [];
  const pending = [{ node: ast, parent: null }];
  let uncertainRequire = false;
  let truncated = false;
  while (pending.length) {
    const { node, parent } = pending.pop();
    // Conservative across the whole file: local bindings, assignments, and
    // indirect uses make require's meaning uncertain. Imports remain useful.
    if (
      (node.type === "Identifier" &&
        node.name === "require" &&
        !(parent?.type === "CallExpression" && parent.callee === node)) ||
      node.type === "WithStatement" ||
      (node.type === "CallExpression" && node.callee?.name === "eval")
    ) {
      uncertainRequire = true;
    }
    let source;
    let kind;
    if (
      node.type === "ImportDeclaration" ||
      node.type === "ExportNamedDeclaration" ||
      node.type === "ExportAllDeclaration" ||
      node.type === "ImportExpression"
    ) {
      source = node.source;
      kind = "import";
    } else if (
      node.type === "CallExpression" &&
      !node.optional &&
      node.callee?.type === "Identifier" &&
      node.callee.name === "require" &&
      node.arguments.length === 1
    ) {
      source = node.arguments[0];
      kind = "require";
    }
    if (
      source?.type === "Literal" &&
      typeof source.value === "string" &&
      /^\.{1,2}\//.test(source.value) &&
      JS_EXTENSION.test(source.value) &&
      !/[\\%?#:]|\p{Cc}/u.test(source.value)
    ) {
      if (references.length < FILE_IMPORT_LIMITS.references) {
        const named =
          node.type === "ImportDeclaration"
            ? node.specifiers.filter((s) => s.type === "ImportSpecifier")
            : [];
        references.push({ source, kind, named });
      } else {
        truncated = true;
      }
    }
    const children = [];
    for (const value of Object.values(node)) {
      if (value?.type) children.push(value);
      else if (Array.isArray(value)) {
        for (const child of value) if (child?.type) children.push(child);
      }
    }
    for (let index = children.length - 1; index >= 0; index--) {
      pending.push({ node: children[index], parent: node });
    }
  }
  return { references, uncertainRequire, truncated };
}

/**
 * Best-effort feedback after an authorized write. Only explicit JS relative
 * runtime references are checked, using supplied content and metadata inside
 * workspaceRoot. This does not run code, resolve packages, or prove tests pass.
 * Missing/inaccessible inputs and unsupported syntax never throw to the writer.
 * line/column are one-based. uncheckedReferences never disclose resolved paths.
 */
export function collectFileImportDiagnostics(input) {
  const result = {
    status: "skipped",
    diagnostics: [],
    checkedReferences: 0,
    uncheckedReferences: [],
    checkedNamedImports: 0,
    uncheckedNamedImports: 0,
    truncated: false,
  };
  const skip = (reason) => ({ ...result, reason });
  try {
    const { filePath, content, workspaceRoot } = input ?? {};
    if (
      typeof filePath !== "string" ||
      !filePath ||
      filePath.length > 4096 ||
      typeof workspaceRoot !== "string" ||
      !workspaceRoot ||
      workspaceRoot.length > 4096 ||
      !path.isAbsolute(workspaceRoot) ||
      typeof content !== "string"
    ) {
      return skip("invalid-input");
    }
    if (!JS_EXTENSION.test(filePath)) return skip("unsupported-file");
    if (
      content.length > FILE_IMPORT_LIMITS.contentBytes ||
      Buffer.byteLength(content, "utf8") > FILE_IMPORT_LIMITS.contentBytes
    ) {
      return skip("content-limit");
    }
    const root = path.resolve(workspaceRoot);
    const file = path.resolve(root, filePath);
    if (!inside(root, file)) return skip("outside-workspace");
    const fileState = inspectPath(root, file);
    if (fileState !== "file") return skip(fileState);
    let ast;
    try {
      ast = parseSource(content, path.extname(file));
    } catch {
      return skip("unsupported-syntax");
    }
    const { references, uncertainRequire, truncated } = collectReferences(ast);
    result.status = "checked";
    result.truncated = truncated;
    const warnings = [];
    for (const { source, kind, named } of references) {
      const location = {
        specifier: source.value.slice(0, FILE_IMPORT_LIMITS.specifierChars),
        line: source.loc.start.line,
        column: source.loc.start.column + 1,
      };
      let state;
      let exportHashes;
      if (source.value.length > FILE_IMPORT_LIMITS.specifierChars) {
        state = "specifier-limit";
      } else if (kind === "require" && uncertainRequire) {
        state = "uncertain-require";
      } else {
        const target = path.resolve(path.dirname(file), source.value);
        state = inspectReference(root, target, kind, (stat) => {
          // Reuse the final lstat. Never open an imported file or probe
          // another path just to obtain name evidence.
          if (named.length)
            exportHashes = input.namedExportEvidence?.(target, stat);
        });
      }
      if (state === "file" || state === "missing" || state === "not-file") {
        result.checkedReferences++;
        if (state !== "file") {
          result.diagnostics.push({
            source: "relative-import",
            code: "UNRESOLVED_RELATIVE_IMPORT",
            severity: "error",
            filePath: file,
            ...location,
            message: `Relative import ${JSON.stringify(location.specifier)} does not point to an existing file from this file's directory. Verify the importing file's location before running tests.`,
          });
        }
      } else {
        result.uncheckedReferences.push({ ...location, reason: state });
      }
      for (const { imported } of named) {
        if (
          !exportHashes?.size ||
          imported.type !== "Identifier" ||
          imported.name === "default" ||
          !/^[A-Za-z_$][\w$]{0,127}$/u.test(imported.name) ||
          result.checkedNamedImports >= FILE_IMPORT_LIMITS.references
        ) {
          result.uncheckedNamedImports++;
          continue;
        }
        result.checkedNamedImports++;
        if (!exportHashes.has(nameDigest(imported.name))) {
          warnings.push({
            source: "relative-import",
            code: "MISSING_NAMED_EXPORT",
            severity: "warning",
            filePath: file,
            specifier: location.specifier,
            name: imported.name,
            line: imported.loc.start.line,
            column: imported.loc.start.column + 1,
            message: `No named export "${imported.name}" in the fully read version of ${JSON.stringify(location.specifier)}. Verify the imported name.`,
          });
        }
      }
    }
    // Preserve priority for path errors in the bounded tool response.
    result.diagnostics.push(...warnings);
    return result;
  } catch {
    // Do not allow optional feedback to turn a completed mutation into failure.
    return skip("unavailable");
  }
}
