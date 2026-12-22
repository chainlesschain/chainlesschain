import path from "node:path";
import { parse } from "acorn";
import { captureGoalWorkspace } from "./goal-workspace-evidence.js";

// The repository's JSONL session module is ~250 KiB. Bound this separate
// opt-in read, never change the read_file page budget or the draft size limit.
const MAX_MODULE_BYTES = 512 * 1024;
const MAX_MODULES = 8;
const MAX_IMPORTS = 64;
const IDENTIFIER = /^[A-Za-z_$][\w$]{0,127}$/u;

function relativeModule(file, source) {
  if (
    typeof source !== "string" ||
    source.length > 512 ||
    !/^\.{1,2}\//u.test(source) ||
    /[\\%?#:]|\p{Cc}/u.test(source) ||
    !/\.m?js$/u.test(source)
  )
    return null;
  const target = path.posix.join(path.posix.dirname(file), source);
  if (
    target.startsWith("../") ||
    path.posix.isAbsolute(target) ||
    /(?:^|\/)(?:node_modules|\.git)(?:\/|$)/iu.test(target)
  )
    return null;
  return target;
}

// Resolve the public shape statically. Do not follow import/re-export graphs,
// infer CommonJS properties or invoke a resolver, loader or module.
function declaredNames(source) {
  if (
    /(?:@generated|auto[- ]generated|do not edit)/iu.test(source.slice(0, 1024))
  )
    return { reason: "generated-module" };
  const names = new Set();
  let esm = false;
  let tokens = 0;
  const { body } = parse(source, {
    ecmaVersion: "latest",
    sourceType: "module",
    allowHashBang: true,
    onToken(token) {
      if (
        ++tokens > 128000 ||
        (token.type.label === "name" &&
          ["module", "exports", "require"].includes(token.value))
      )
        throw new Error("Unsupported module");
    },
  });
  for (const node of body) {
    if (
      node.type === "ExportAllDeclaration" ||
      (node.type === "ExportNamedDeclaration" && node.source)
    )
      return { reason: "re-export" };
    if (node.type === "ExportDefaultDeclaration") {
      esm = true;
      names.add("default");
    }
    if (node.type !== "ExportNamedDeclaration") continue;
    esm = true;
    for (const item of node.specifiers)
      names.add(item.exported.name ?? item.exported.value);
    const declaration = node.declaration;
    if (!declaration) continue;
    for (const item of declaration.declarations ?? [declaration]) {
      if (item.id?.type !== "Identifier") return { reason: "binding-pattern" };
      names.add(item.id.name);
    }
  }
  return esm ? { names } : { reason: "unknown-module-format" };
}

/**
 * Invoked inside read_file after admission. Return only requested name facts
 * and their version. Never put module contents or unrelated names in a prompt.
 */
export async function checkDeclaredExports(cwd, target, requested, signal) {
  try {
    const snapshot = await captureGoalWorkspace(
      cwd,
      { tool: "read_file", args: { path: target } },
      {
        signal,
        limits: { maxFileBytes: MAX_MODULE_BYTES, maxMs: 1000 },
        retainArtifactBytes: Boolean(requested),
      },
    );
    const artifact = snapshot.artifacts?.[0];
    if (!artifact || artifact.path !== target)
      return { reason: snapshot.reason || "unavailable" };
    if (!requested)
      return { digest: artifact.digest, workspaceId: snapshot.workspaceId };
    const source = new TextDecoder("utf-8", { fatal: true }).decode(
      snapshot.artifactBytes,
    );
    const { names, reason } = declaredNames(source);
    if (reason) return { reason };
    return {
      digest: artifact.digest,
      workspaceId: snapshot.workspaceId,
      missing: requested.filter((name) => !names.has(name)),
    };
  } catch {
    return { reason: "unsupported-module" };
  }
}

export function createImportInspector(check, coverage) {
  let count = 0,
    modules = 0;
  return async function inspect(file, workspaceId, imports) {
    const groups = new Map();
    const issues = [];
    for (const node of imports) {
      const line = node.loc.start.line;
      const skip = (reason) =>
        coverage.push({ path: file.path, line, status: "skipped", reason });
      if (++count > MAX_IMPORTS) {
        if (count === MAX_IMPORTS + 1) skip("import-limit");
        break;
      }
      if (node.type !== "ImportDeclaration") {
        skip(node.type === "ImportExpression" ? "dynamic-import" : "commonjs");
        continue;
      }
      const dependency = relativeModule(file.path, node.source.value);
      if (
        !dependency ||
        dependency === file.path ||
        /\.generated\.m?js$/iu.test(dependency)
      ) {
        skip("unsupported-specifier");
        continue;
      }
      const named = node.specifiers.filter(
        (item) =>
          item.type === "ImportSpecifier" &&
          item.imported.type === "Identifier" &&
          item.imported.name !== "default" &&
          IDENTIFIER.test(item.imported.name),
      );
      if (!named.length || named.length !== node.specifiers.length)
        skip("unsupported-binding");
      if (!named.length) continue;
      if (
        named.length > MAX_IMPORTS ||
        count + named.length - 1 > MAX_IMPORTS
      ) {
        skip("import-limit");
        continue;
      }
      count += named.length - 1;
      if (!groups.has(dependency)) groups.set(dependency, []);
      groups.get(dependency).push(
        ...named.map((item) => ({
          name: item.imported.name,
          line: item.imported.loc.start.line,
        })),
      );
    }
    for (const [dependency, requested] of groups) {
      const base = { path: file.path, line: requested[0].line };
      const skip = (reason) =>
        coverage.push({ ...base, status: "skipped", reason });
      if (++modules > MAX_MODULES) {
        skip("module-limit");
        continue;
      }
      const result = await check?.(
        dependency,
        requested.map((item) => item.name),
      );
      if (!result?.digest || !Array.isArray(result.missing)) {
        skip(result?.reason || "read-unavailable");
        continue;
      }
      if (result.workspaceId !== workspaceId) {
        skip("workspace-changed");
        continue;
      }
      coverage.push({
        ...base,
        dependency,
        digest: result.digest,
        status: "checked",
      });
      for (const item of requested) {
        if (result.missing.includes(item.name))
          issues.push({ ...item, dependency, code: "missing-named-export" });
      }
    }
    return issues;
  };
}

// Revalidate after the last dependency lookup, before dispatching a pending
// hint, and following an opt-in test command which may have edited the inputs.
export async function refreshImportCoverage(coverage, check) {
  let current = true;
  for (const row of coverage ?? []) {
    if (row.status !== "checked") continue;
    const result = await check?.(row.dependency, null);
    if (!result?.digest || row.digest !== result.digest) {
      current = false;
      row.status = "skipped";
      row.reason = "dependency-changed";
    }
  }
  return current;
}
