import { Parser } from "acorn";
import { analyze } from "eslint-scope";
import { captureGoalWorkspace } from "./goal-workspace-evidence.js";

const TEST_GLOBALS = new Set([
  ...Object.getOwnPropertyNames(globalThis),
  "arguments",
  "exports",
  "module",
  "require",
  "__dirname",
  "__filename",
  "afterAll",
  "afterEach",
  "aroundAll",
  "aroundEach",
  "assert",
  "assertType",
  "beforeAll",
  "beforeEach",
  "bench",
  "chai",
  "describe",
  "expect",
  "expectTypeOf",
  "it",
  "onTestFailed",
  "onTestFinished",
  "suite",
  "test",
  "vi",
  "vitest",
]);
const MAX_TEST_BYTES = 128 * 1024;
const MAX_ISSUES = 8;

class CandidateParser extends Parser {
  vitestRequires = new Set();

  finishNode(node, type) {
    const parsed = super.finishNode(node, type);
    if (
      type === "CallExpression" &&
      parsed.callee.type === "Identifier" &&
      parsed.callee.name === "require" &&
      parsed.arguments[0]?.type === "Literal" &&
      parsed.arguments[0].value === "vitest"
    ) {
      this.vitestRequires.add(parsed.callee);
    }
    return parsed;
  }
}

function inspectSource(source, file) {
  const sourceType = file.endsWith(".cjs") ? "script" : "module";
  const parser = new CandidateParser(
    {
      ecmaVersion: 2024,
      sourceType,
      locations: true,
      ranges: true,
      allowHashBang: true,
      allowReturnOutsideFunction: sourceType === "script",
    },
    source,
  );
  let ast;
  try {
    ast = parser.parse();
  } catch (error) {
    if (!(error instanceof SyntaxError)) return [];
    const issue = { code: "javascript-syntax", line: error.loc.line };
    if (
      error.message.startsWith(
        "Cannot use keyword 'await' outside an async function",
      )
    ) {
      issue.hint =
        "Use an async function for the callback that awaits this operation.";
    }
    return [issue];
  }
  const { globalScope } = analyze(ast, {
    ecmaVersion: 2024,
    sourceType,
    ignoreEval: true,
    nodejsScope: sourceType === "script",
  });
  const issues = new Map();
  for (const { identifier } of globalScope.through) {
    const { name, loc } = identifier;
    if (parser.vitestRequires.has(identifier)) {
      const code = "vitest-commonjs-require";
      if (!issues.has(code)) issues.set(code, { code, line: loc.start.line });
    } else if (
      !TEST_GLOBALS.has(name) &&
      /^[a-zA-Z_$][\w$]{0,63}$/u.test(name)
    ) {
      if (!issues.has(name)) {
        issues.set(name, {
          code: "unbound-identifier",
          name,
          line: loc.start.line,
        });
      }
    }
    if (issues.size === MAX_ISSUES) break;
  }
  return [...issues.values()];
}

/** Inspect only exact changed JS tests after a fenced, bounded workspace read. */
export async function inspectNativeCandidate(cwd, files, signal, inspected) {
  const issues = [];
  for (const file of files) {
    if (signal?.aborted || issues.length >= MAX_ISSUES) break;
    if (
      file.status !== "changed" ||
      !/\.(?:test|spec)\.[cm]?js$/u.test(file.path)
    )
      continue;
    try {
      const snapshot = await captureGoalWorkspace(
        cwd,
        { tool: "read_file", args: { path: file.path } },
        {
          signal,
          limits: { maxFileBytes: MAX_TEST_BYTES, maxMs: 1000 },
          retainArtifactBytes: true,
        },
      );
      if (snapshot.artifacts?.[0]?.digest !== file.digest) continue;
      const source = new TextDecoder("utf-8", { fatal: true }).decode(
        snapshot.artifactBytes,
      );
      const found = inspectSource(source, file.path);
      inspected?.push({ path: file.path, digest: file.digest });
      issues.push(...found.map((issue) => ({ path: file.path, ...issue })));
    } catch {
      // An unsupported or unstable file is left for independent acceptance.
    }
  }
  return issues.slice(0, MAX_ISSUES);
}
