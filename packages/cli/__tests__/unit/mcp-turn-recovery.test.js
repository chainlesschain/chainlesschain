import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { _deps } from "../../src/harness/mcp-client.js";
import {
  setupMcpFromConfig,
  loadMcpConfig,
  loadRegisteredMcp,
  loadIdeMcp,
  loadPdhMcp,
  loadProjectMcp,
  loadJetbrainsMcp,
  loadManagedMcp,
  loadPluginMcp,
  resolveAgentMcp,
} from "../../src/runtime/mcp-config.js";
import { retryMcpStartup } from "../../src/runtime/mcp-startup-retry.js";
import {
  readMcpToolCatalog,
  projectMcpToolCatalog,
  restrictMcpToolCatalog,
} from "../../src/lib/mcp-tool-catalog-authority.js";

const remote = (host = "demo") => ({
  url: `https://${host}.invalid/mcp`,
  headers: { Authorization: "test-only" },
});
const names = (m) =>
  Object.keys(readMcpToolCatalog(m.mcpToolCatalog).externalToolExecutors);
const saved = { fetch: _deps.fetch, sleep: _deps.sleep };
let status, stage, headers, mcp, requestLog;
const count = (method, host = "demo") =>
  requestLog.filter((x) => x.host === host && x.method === method).length;
beforeEach(() => {
  status = 503;
  stage = "initialize";
  headers = {};
  requestLog = [];
  _deps.sleep = vi.fn();
  _deps.fetch = async (url, options) => {
    if (!options.body) return new Response(null, { status: 204 });
    const host = new URL(url).hostname.split(".")[0];
    const { id, method } = JSON.parse(options.body);
    requestLog.push({ host, method });
    if (method === stage && host === "demo" && status)
      return new Response("PRIVATE", { status, headers });
    if (id == null) return new Response(null, { status: 202 });
    const result =
      method === "initialize"
        ? {
            protocolVersion: "2025-11-25",
            serverInfo: { name: host, version: "1" },
            capabilities: { tools: {} },
          }
        : method === "tools/list"
          ? { tools: [{ name: "lookup", inputSchema: { type: "object" } }] }
          : {};
    return Response.json({ jsonrpc: "2.0", id, result });
  };
});
afterEach(async () => {
  await mcp?.mcpClient.disconnectAll();
  mcp = null;
  Object.assign(_deps, saved);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("HTTP discovery between user turns", () => {
  it.each([408, 429, 500, 502, 503, 504])(
    "recovers after %i once, without replaying operations or expanding child selection",
    async (code) => {
      status = code;
      mcp = await setupMcpFromConfig({
        demo: remote(),
        other: remote("other"),
      });
      const child = projectMcpToolCatalog(mcp.mcpToolCatalog, (snapshot) =>
        restrictMcpToolCatalog(snapshot, ["mcp__other__lookup"]),
      );
      const initial = count(stage);
      expect(names(mcp)).toEqual(["mcp__other__lookup"]);
      expect(count(stage)).toBe(initial);
      status = 0;
      await Promise.all([retryMcpStartup(mcp), retryMcpStartup(mcp)]);
      await retryMcpStartup(mcp);
      expect(names(mcp).sort()).toEqual([
        "mcp__demo__lookup",
        "mcp__other__lookup",
      ]);
      expect(count(stage)).toBe(initial + 1);
      expect(count(stage, "other")).toBe(1);
      expect(count("tools/call")).toBe(0);
      expect(mcp.connected.filter((c) => c.server === "demo")).toHaveLength(1);
      expect(
        Object.keys(readMcpToolCatalog(child).externalToolExecutors),
      ).toEqual(["mcp__other__lookup"]);
    },
  );
  it("retries tools/list on its original session", async () => {
    stage = "tools/list";
    mcp = await setupMcpFromConfig({ demo: remote() });
    expect(names(mcp)).toEqual([]);
    status = 0;
    await retryMcpStartup(mcp);
    expect(count("initialize")).toBe(1);
    expect(names(mcp)).toEqual(["mcp__demo__lookup"]);
    expect(mcp.connected).toEqual([
      expect.objectContaining({ server: "demo", tools: 1 }),
    ]);
  });
  it("keeps the discovery budget across an initialize to list failure", async () => {
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    mcp = await setupMcpFromConfig({ demo: remote() });
    const initial = count("initialize");
    stage = "tools/list";
    headers = { "Retry-After": new Date(now + 8000).toUTCString() };
    status = 429;
    await retryMcpStartup(mcp);
    expect(names(mcp)).toEqual([]);
    status = 0;
    now += 4000;
    await retryMcpStartup(mcp);
    expect(count(stage)).toBe(1);
    now += 4000;
    await retryMcpStartup(mcp);
    expect(count("initialize")).toBe(initial + 1);
    expect(count(stage)).toBe(2);
    expect(names(mcp)).toEqual(["mcp__demo__lookup"]);
  });

  it("does not hold the turn open for stalled policy or connect after timeout", async () => {
    const permission = Promise.withResolvers();
    mcp = await setupMcpFromConfig(
      { demo: remote() },
      { currentMcpPolicy: () => permission.promise },
    );
    const initial = count(stage);
    status = 0;
    await retryMcpStartup(mcp, { timeoutMs: 30 });
    permission.resolve({});
    await new Promise((resolve) => setImmediate(resolve));
    await retryMcpStartup(mcp);
    expect(count(stage)).toBe(initial);
  });
  it.each([400, 401, 403, 404, 501])(
    "does not retry permanent HTTP %i at a turn boundary",
    async (code) => {
      status = code;
      mcp = await setupMcpFromConfig({ demo: remote() });
      const before = count(stage);
      status = 0;
      await retryMcpStartup(mcp);
      expect(count(stage)).toBe(before);
    },
  );
  it("observes Retry-After and stops after three bounded attempts", async () => {
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    headers = { "Retry-After": "10" };
    mcp = await setupMcpFromConfig({ demo: remote() });
    expect(count(stage)).toBe(1);
    await retryMcpStartup(mcp);
    expect(count(stage)).toBe(1);
    headers = {};
    for (const dt of [10000, 0, 1000, 2000, 60000]) {
      now += dt;
      await retryMcpStartup(mcp);
    }
    expect(count(stage)).toBe(4);
  });
  it("does not restart an explicitly disconnected server", async () => {
    mcp = await setupMcpFromConfig({ demo: remote() });
    const before = count(stage);
    await mcp.mcpClient.disconnect("demo");
    status = 0;
    await retryMcpStartup(mcp);
    expect(count(stage)).toBe(before);
  });
  it("does not revive discovery after shutdown while a child still has a lease", async () => {
    mcp = await setupMcpFromConfig({ demo: remote() });
    const before = count(stage);
    const release = mcp.mcpClient.retainSubagentTransport();
    const closed = mcp.mcpClient.disconnectAll();
    try {
      status = 0;
      await retryMcpStartup(mcp);
      expect(count(stage)).toBe(before);
    } finally {
      await release();
      await closed;
    }
  });
  it("cancels a pending request without publishing a late tool", async () => {
    mcp = await setupMcpFromConfig({ demo: remote() });
    const started = Promise.withResolvers();
    const controller = new AbortController();
    _deps.fetch = (_url, { signal }) =>
      new Promise((resolve, reject) => {
        started.resolve();
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        });
      });
    const recovery = retryMcpStartup(mcp, { signal: controller.signal });
    await started.promise;
    controller.abort();
    await recovery;
    expect(names(mcp)).toEqual([]);
    await vi.waitFor(() =>
      expect(mcp.mcpClient.servers.has("demo")).toBe(false),
    );
  });
  it("skips when disabled or no time remains", async () => {
    mcp = await setupMcpFromConfig({ demo: remote() });
    status = 0;
    const initial = count(stage);
    await retryMcpStartup(mcp, { timeoutMs: 0 });
    vi.stubEnv("CC_MCP_STARTUP_RETRY", "0");
    await retryMcpStartup(mcp);
    expect(count(stage)).toBe(initial);
  });
  it("stops on an intervening auth failure during tools/list", async () => {
    stage = "tools/list";
    mcp = await setupMcpFromConfig({ demo: remote() });
    status = 401;
    await mcp.mcpClient.refreshTools("demo");
    const before = count(stage);
    status = 0;
    await retryMcpStartup(mcp);
    expect(count(stage)).toBe(before);
    expect(names(mcp)).toEqual([]);
  });
  it.each([
    "file",
    "policy",
    "registered",
    ...["ide", "pdh", "idea"].flatMap((bridge) =>
      ["port", "credential", "revoked"].map((change) => bridge + ":" + change),
    ),
    "managed",
    "project",
    "trust",
    "plugin",
  ])("requires the originally approved %s source", async (scenario) => {
    const [mode, change] = scenario.split(":");
    let config = remote();
    let trusted = true;
    const policy = {};
    const readFile = () => JSON.stringify({ mcpServers: { demo: config } });
    if (mode === "file")
      mcp = await loadMcpConfig("example.json", { readFile });
    if (mode === "policy")
      mcp = await resolveAgentMcp(
        { strict: true, mcpConfigPath: "example.json" },
        { readFile, mcpPolicy: policy },
      );
    if (mode === "registered")
      mcp = await loadRegisteredMcp(
        {},
        {
          makeServerConfig: () => ({
            getAutoConnect: () => [{ name: "demo", ...config }],
          }),
        },
      );
    if (mode === "project" || mode === "trust")
      mcp = await loadProjectMcp(
        { env: { CC_PROJECT_MCP: "1" } },
        {
          fileExists: () => true,
          readFile,
          projectMcpTrust: {
            checkProjectMcpTrust: () => ({
              status: trusted ? "trusted" : "changed",
            }),
          },
        },
      );
    if (mode === "managed")
      mcp = await loadManagedMcp(
        { managedMcpServers: { demo: config } },
        {
          currentMcpPolicy: () => ({ managedMcpServers: { demo: config } }),
        },
      );
    if (mode === "plugin")
      mcp = await loadPluginMcp(
        {},
        { collect: () => ({ servers: { demo: config } }) },
      );
    if (mode === "idea")
      mcp = await loadJetbrainsMcp(
        {},
        {
          discoverJetbrainsServer: () => config,
          jetbrainsServerToMcpConfig: (lock) => lock,
        },
      );
    if (mode === "ide")
      mcp = await loadIdeMcp(
        {},
        {
          discoverIdeServer: () => config,
          ideServerToMcpConfig: (lock) => lock,
        },
      );
    if (mode === "pdh")
      mcp = await loadPdhMcp(
        {},
        {
          discoverPdhServer: () => config,
          pdhServerToMcpConfig: (lock) => lock,
        },
      );
    expect(count(stage)).toBeGreaterThan(0);
    const before = requestLog.length;
    if (mode === "policy") policy.deniedMcpServers = ["demo"];
    else if (mode === "trust") trusted = false;
    else if (change === "revoked") config = null;
    else if (change === "port")
      config = { ...config, url: "https://demo.invalid:8443/mcp" };
    else if (change === "credential")
      config = { ...config, headers: { Authorization: "rotated" } };
    else config = remote("changed");
    status = 0;
    await retryMcpStartup(mcp);
    expect(requestLog).toHaveLength(before);
    expect(names(mcp)).toEqual([]);
  });
});
