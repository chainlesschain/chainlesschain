import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { inspectNativeCandidate } from "../../src/lib/native-candidate-static-preflight.js";
import { checkDeclaredExports } from "../../src/lib/candidate-module-exports.js";
import { snapshotDelivery } from "../../src/lib/workspace-delivery-receipt.js";
import { agentLoop } from "../helpers/test-model-egress.js";
import { normalizeAgentSandbox } from "../../src/lib/agent-sandbox.js";

const file = "example.test.mjs";
const good = "import {start as renamed} from './lib.mjs'; renamed()";
const missing = "import {create as renamed} from './lib.mjs'; renamed()";
const digest = (content) =>
  "sha256:" + createHash("sha256").update(content).digest("hex");
let cwd;
function put(name, text) {
  fs.writeFileSync(path.join(cwd, name), text);
}
const check = (target, names) => checkDeclaredExports(cwd, target, names);
async function inspect(source, checkExports = check) {
  put(file, source);
  const importCoverage = [],
    inspected = [];
  const issues = await inspectNativeCandidate(
    cwd,
    [{ path: file, digest: digest(source), status: "changed" }],
    undefined,
    inspected,
    { checkExports, importCoverage },
  );
  return { issues, importCoverage, inspected };
}

beforeEach(() => {
  cwd = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "cc-import-check-")),
  );
  put("lib.mjs", "export const start = () => 1;");
});
afterEach(() => {
  expect(path.dirname(cwd)).toBe(fs.realpathSync(os.tmpdir()));
  expect(path.basename(cwd)).toMatch(/^cc-import-check-/);
  fs.rmSync(cwd, { recursive: true, force: true });
});

describe("ESM declaration checks", () => {
  it("binds the saved test and dependency without executing or exposing their contents", async () => {
    const content = "throw Error('private data'); export function start(){}";
    put("lib.mjs", content);
    const result = await inspect(missing);
    expect(result).toEqual({
      issues: [
        {
          code: "missing-named-export",
          path: file,
          line: 1,
          dependency: "lib.mjs",
          name: "create",
        },
      ],
      importCoverage: [
        {
          path: file,
          line: 1,
          status: "checked",
          dependency: "lib.mjs",
          digest: digest(content),
        },
      ],
      inspected: [{ path: file, digest: digest(missing) }],
    });
    expect((await inspect(good)).issues).toEqual([]);
  });
  it("diagnoses the session API names from the original example on a large real module", async () => {
    const cli = fileURLToPath(new URL("../../", import.meta.url));
    const result = await checkDeclaredExports(
      cli,
      "src/harness/jsonl-session-store.js",
      ["createSession", "startSession", "deleteSession"],
    );
    expect(result.missing).toEqual(["createSession", "deleteSession"]);
  });
  it.each([
    ["const foo=1; export {foo as start}"],
    ["export class start {}"],
    ["export async function start(){}"],
    ["import './example.test.mjs';export const start = true;"],
  ])("uses only static declarations in %s", async (text) => {
    put("lib.mjs", text);
    expect((await inspect(good)).issues).toEqual([]);
    expect((await inspect(missing)).issues[0]).toMatchObject({
      name: "create",
    });
  });
  it("does not mistake a named default function for a named export", async () => {
    put("lib.mjs", "export default function start(){}");
    expect((await inspect(good)).issues[0]).toMatchObject({ name: "start" });
    expect((await inspect("import start from './lib.mjs'")).issues).toEqual([]);
  });
  it.each([
    ["import {foo} from '../outside.mjs'", "unsupported-specifier"],
    ["import {foo} from '@/lib.js'", "unsupported-specifier"],
    ["import {foo} from './lib.cjs'", "unsupported-specifier"],
    ["import {foo} from './lib.generated.js'", "unsupported-specifier"],
    ["import {foo} from './node_modules/lib.js'", "unsupported-specifier"],
    ["import {foo} from './example.test.mjs'", "unsupported-specifier"],
    ["import {foo} from './lib.mjs?raw'", "unsupported-specifier"],
    ["import {default as foo} from './lib.mjs'", "unsupported-binding"],
    ["import * as x from './lib.mjs'", "unsupported-binding"],
    ["import('./lib.mjs')", "dynamic-import"],
    ["require('./lib.mjs')", "commonjs"],
  ])("skips %s before reading the target", async (source, reason) => {
    const reader = vi.fn();
    const result = await inspect(source, reader);
    expect(reader).not.toHaveBeenCalled();
    expect(result.importCoverage[0]).toMatchObject({
      status: "skipped",
      reason,
    });
    expect(result.issues).toEqual([]);
  });
  it.each([
    ["module.exports={create:1};", "unsupported-module"],
    ["export * from './other.js'", "re-export"],
    ["export {create} from './lib.mjs'", "re-export"],
    ["// @generated\nexport const start = 1;", "generated-module"],
    ["export const {start}=foo;", "binding-pattern"],
    ["export const ???", "unsupported-module"],
    [" ".repeat(512 * 1024 + 1), "resource-limit"],
  ])(
    "explains unavailable declaration coverage ($1)",
    async (source, reason) => {
      put("lib.mjs", source);
      const result = await inspect(missing);
      expect(result.importCoverage[0]).toMatchObject({
        status: "skipped",
        reason,
      });
      expect(result.issues).toEqual([]);
    },
  );
  it("keeps direct callers inside the test without an authorized dependency reader", async () => {
    const result = await inspect(missing, null);
    expect(result.issues).toEqual([]);
    expect(result.inspected).toHaveLength(1);
    expect(result.importCoverage[0]).toMatchObject({
      reason: "read-unavailable",
    });
  });
  it("discards a draft changed during the dependency digest recheck", async () => {
    const result = await inspect(missing, async (target, names) => {
      const snapshot = await check(target, names);
      if (!names) put(file, good);
      return snapshot;
    });
    expect(result.issues).toEqual([]);
    expect(result.importCoverage[0]).toMatchObject({ reason: "draft-changed" });
  });
  it("caps total dependency inspections", async () => {
    const reader = vi.fn(() => null);
    const source = Array.from(
      { length: 10 },
      (_, i) => "import {x" + i + "} from './lib" + i + ".mjs'",
    ).join("\n");
    const result = await inspect(source, reader);
    expect(reader).toHaveBeenCalledTimes(8);
    expect(result.importCoverage.at(-1)).toMatchObject({
      reason: "module-limit",
    });
  });
  it("rejects multiply linked dependencies", async () => {
    fs.linkSync(path.join(cwd, "lib.mjs"), path.join(cwd, "alias.mjs"));
    expect(await inspect(missing)).toMatchObject({
      issues: [],
      importCoverage: [{ reason: "unsupported-entry" }],
    });
  });
  it.each([
    ["lib.mjs", "dependency-changed"],
    [file, "draft-changed"],
  ])("discards stale advice if %s changes", async (target, reason) => {
    const result = await inspect(missing, async (...args) => {
      const snapshot = await check(...args);
      put(target, "export const create=1");
      return snapshot;
    });
    expect(result.issues).toEqual([]);
    expect(result.importCoverage[0]).toMatchObject({
      status: "skipped",
      reason,
    });
  });
});

it.each(["allow", "no-read-tool", "policy-denied", "disabled"])(
  "honors read_file tool availability (%s) in the normal saved-test path",
  async (mode) => {
    const deliveryCheckpointSnapshot = await snapshotDelivery(cwd, [file]);
    const events = [];
    const args = JSON.stringify({ path: file, content: missing });
    const chatFn = vi
      .fn()
      .mockResolvedValueOnce({
        message: {
          role: "assistant",
          content: "",
          tool_calls: [
            {
              id: "save",
              type: "function",
              function: { name: "write_file", arguments: args },
            },
          ],
        },
      })
      .mockResolvedValue({ message: { role: "assistant", content: "Done" } });
    for await (const event of agentLoop(
      [{ role: "user", content: "Write test" }],
      {
        provider: "ollama",
        model: "test-model",
        cwd,
        chatFn,
        deliveryCheckpointSnapshot,
        checkSavedTests: true,
        enabledToolNames:
          mode === "no-read-tool"
            ? ["write_file"]
            : ["read_file", "write_file"],
        checkSavedTestExports: mode !== "disabled",
        sandbox:
          mode === "policy-denied"
            ? normalizeAgentSandbox(true, {
                cwd,
                settings: {
                  filesystem: { denyRead: [path.join(cwd, "lib.mjs")] },
                },
              })
            : null,
      },
    ))
      events.push(event);
    const receipt = events.find((event) => event.type === "saved-test-check");
    expect(receipt.testExecution).toBe("not-run");
    if (mode === "allow") {
      expect(receipt.firstIssue).toMatchObject({
        name: "create",
        dependency: "lib.mjs",
      });
      expect(receipt.importCoverage[0]).toMatchObject({ status: "checked" });
      expect(
        events.some(
          (e) =>
            e.type === "iteration-warning" &&
            e.message.includes("missing-named-export"),
        ),
      ).toBe(true);
    } else {
      expect(receipt.firstIssue).toBeNull();
      expect(receipt.importCoverage[0]).toMatchObject({
        status: "skipped",
        reason: mode === "disabled" ? "disabled" : "read-unavailable",
      });
    }
  },
);
