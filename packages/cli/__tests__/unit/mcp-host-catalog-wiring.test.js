import { afterEach, beforeEach, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runAgentHeadless } from "../helpers/test-model-egress.js";
import { runAgentHeadlessStream } from "../../src/runtime/headless-stream.js";
import { setupMcpFromConfig } from "../../src/runtime/mcp-config.js";
import { _deps } from "../../src/harness/mcp-client.js";
import { readMcpToolCatalog } from "../../src/lib/mcp-tool-catalog-authority.js";

let root, cwd;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-mcp-host-catalog-"));
  cwd = path.join(root, "workspace");
  fs.mkdirSync(cwd);
  vi.stubEnv("CHAINLESSCHAIN_HOME", path.join(root, "state"));
  vi.stubEnv("CHAINLESSCHAIN_SECURITY_ANCHOR_HOME", path.join(root, "anchors"));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});

it("binds recovered tools on the next user turn without a manual connect or a replay", async () => {
  let attempts = 0;
  let calls = 0;
  const observed = [];
  vi.spyOn(_deps, "sleep").mockResolvedValue();
  vi.spyOn(_deps, "fetch").mockImplementation(async (_url, options) => {
    if (!options.body) return new Response(null, { status: 204 });
    const { id, method } = JSON.parse(options.body);
    if (method === "tools/call") calls++;
    if (method === "initialize") {
      attempts++;
      if (!observed.length) return new Response("busy", { status: 503 });
    }
    if (id == null) return new Response(null, { status: 202 });
    const result =
      method === "initialize"
        ? {
            protocolVersion: "2025-11-25",
            serverInfo: { name: "demo", version: "1" },
            capabilities: { tools: {} },
          }
        : { tools: [{ name: "lookup", inputSchema: { type: "object" } }] };
    return Response.json({ jsonrpc: "2.0", id, result });
  });
  const result = await runAgentHeadlessStream(
    { cwd, ephemeral: true, projectMemory: false, useRegisteredMcp: false },
    {
      bootstrap: async () => ({ db: null }),
      getApprovalGate: async () => null,
      resolveAgentMcp: () =>
        setupMcpFromConfig({
          demo: {
            url: "https://fixture.invalid/mcp",
            headers: { Authorization: "fixture" },
          },
        }),
      writeOut: () => {},
      writeErr: () => {},
      input: (async function* () {
        for (const content of ["one", "two", "three"])
          yield JSON.stringify({ type: "user", content }) + "\n";
      })(),
      agentLoop: async function* (_messages, options) {
        const view = readMcpToolCatalog(options.mcpToolCatalog);
        observed.push([attempts, Object.keys(view.externalToolExecutors)]);
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      },
    },
  );
  expect(result).toMatchObject({ exitCode: 0, turns: 3 });
  expect(observed).toEqual([
    [3, []],
    [4, ["mcp__demo__lookup"]],
    [4, ["mcp__demo__lookup"]],
  ]);
  expect(calls).toBe(0);
});

it.each(["headless", "stream"])(
  "%s forwards the live catalog even when no MCP server is ready",
  async (entry) => {
    const mcp = await setupMcpFromConfig(
      {},
      { createClient: () => ({ servers: new Map() }) },
    );
    const observed = [];
    const options = {
      cwd,
      ephemeral: true,
      projectMemory: false,
      useRegisteredMcp: false,
    };
    const deps = {
      bootstrap: async () => ({ db: null }),
      getApprovalGate: async () => null,
      resolveAgentMcp: async () => mcp,
      writeOut: () => {},
      writeErr: () => {},
      agentLoop: async function* (_messages, loopOptions) {
        observed.push(loopOptions.mcpToolCatalog);
        yield { type: "response-complete", content: "done" };
        yield { type: "run-ended", reason: "complete" };
      },
    };
    const result =
      entry === "stream"
        ? await runAgentHeadlessStream(options, {
            ...deps,
            input: (async function* () {
              yield JSON.stringify({ type: "user", content: "test" }) + "\n";
            })(),
          })
        : await runAgentHeadless(
            { ...options, prompt: "test", outputFormat: "json" },
            deps,
          );
    expect(result.exitCode, JSON.stringify(result)).toBe(0);
    expect(observed).toEqual([mcp.mcpToolCatalog]);
  },
);
