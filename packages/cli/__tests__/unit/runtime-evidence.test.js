import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MemoryRolloutStore } from "../../src/lib/app-server/rollout-store.js";
import { readRuntimePage } from "../../src/lib/app-server/runtime-page.js";
import { HookAuditStore } from "../../src/lib/hook-audit-store.js";
import { HooksV2Runtime } from "../../src/lib/hooks-v2-runtime.js";
import {
  getSubAgentProfile,
  loadSubAgentProfiles,
  resetToBuiltins,
} from "../../src/lib/sub-agent-profiles.js";
import { contextEvidence } from "../../src/lib/context-evidence.js";
import { requestPage } from "../../src/lib/context-request-usage.js";
import { projectRuntimeUsageBoundary } from "../../src/lib/runtime-usage-ledger.js";

import { describeSessionCapabilities } from "../../src/lib/headless-manifest.js";
describe("runtime evidence", () => {
  it("distinguishes disabled tools and configuration from unknown state", () => {
    const caps = describeSessionCapabilities({
      options: { useRegisteredMcp: false },
      enabledToolNames: [],
      model: "test",
    });
    expect(caps).toMatchObject({
      model: "test",
      tools: [],
      subagents: false,
      mcp_servers: [],
      max_concurrency: null,
      disabled_features: expect.arrayContaining([
        "mcp:disabled-by-configuration",
        "subagents:tool-unavailable",
      ]),
    });
    expect(describeSessionCapabilities({}).subagents).toBeNull();
  });
  it("does not retain removed file profiles and reports actual sources", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "profiles-"));
    try {
      const f = path.join(root, ".chainlesschain", "agents", "role.yaml");
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, "name: scope\nsystemPrompt: test\nsource: forged\n");
      loadSubAgentProfiles({ cwd: root, homeDir: root });
      expect(getSubAgentProfile("scope").source).toBe(f);
      fs.unlinkSync(f);
      loadSubAgentProfiles({ cwd: root, homeDir: root });
      expect(getSubAgentProfile("scope")).toBeNull();
    } finally {
      resetToBuiltins();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("projects a real Hook decision without calling it again or exposing arguments", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "audit-"));
    try {
      const filePath = path.join(root, "audit.json"),
        auditStore = new HookAuditStore({ filePath });
      const runtime = new HooksV2Runtime(root, {
        auditStore,
        workspaceRoot: root,
      });
      const handler = vi.fn(() => ({ updatedInput: { path: "secret-after" } }));
      runtime.registerHook({
        id: "reader",
        event: "PreToolUse",
        type: "js",
        handler,
      });
      await runtime.emitEvent("PreToolUse", {
        session_id: "session",
        event_id: "one",
        tool_input: { path: "secret-before" },
        tool_name: "read_file",
      });
      const replay = auditStore.trace("session", { eventId: "one" });
      expect(replay.items[0]).toMatchObject({
        changedFields: ["path"],
        status: "success",
      });
      expect(replay.items[0].inputHash).not.toBe(replay.items[0].outputHash);
      expect(
        auditStore.trace("session", { eventId: replay.items[0].eventId }),
      ).toEqual(replay);
      expect(handler).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(replay)).not.toContain("secret");
      expect(() => auditStore.trace("other", { eventId: "one" })).toThrow();
      const state = JSON.parse(fs.readFileSync(filePath, "utf8"));
      state.records[0].record.status = "modified";
      fs.writeFileSync(filePath, JSON.stringify(state));
      expect(() => auditStore.trace("session")).toThrow();
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("separates model input from provider counters without exporting text", () => {
    const evidence = contextEvidence([
      { role: "user", content: "sensitive-text" },
    ]);
    const data = projectRuntimeUsageBoundary(
      {
        callId: "call-1",
        provider: "openai",
        model: "demo",
        source: "model",
        contextEvidence: { ...evidence, extra: "secret" },
      },
      "started",
    );
    const page = requestPage(
      [
        { type: "model_usage_started", data },
        {
          type: "token_usage",
          data: {
            callId: "call-1",
            usage: { input_tokens: 20, output_tokens: 2 },
          },
        },
      ],
      1,
    );
    expect(page.items[0]).toMatchObject({
      contextEvidence: evidence,
      inputTokens: 20,
      cacheReadTokens: null,
    });
    expect(JSON.stringify(page)).not.toMatch(/sensitive-text|secret/);
  });

  it.each([10, 100, 1000, 10000])(
    "resumes %i events without gaps and rejects mixed cursors",
    (n) => {
      const store = new MemoryRolloutStore(),
        threadId = "thread";
      store.start({ threadId });
      for (let i = 1; i < n; i++)
        store.append({
          threadId,
          eventType: "tool.requested",
          payload: { args: "secret" },
        });
      const first = readRuntimePage(store, threadId, { limit: 5 });
      const next = readRuntimePage(store, threadId, {
        cursor: first.cursor,
        limit: 5,
      });
      expect(next.events.map((e) => e.sequence)).toEqual([6, 7, 8, 9, 10]);
      expect(next.events[0].parentEventId).toBe(first.cursor.eventId);
      expect(JSON.stringify(first)).not.toContain("secret");
      expect(() =>
        readRuntimePage(store, threadId, {
          cursor: { ...first.cursor, eventId: "sha256:" + "0".repeat(64) },
        }),
      ).toThrow();
      expect(
        readRuntimePage(store, threadId, { afterEventSeq: n }).events,
      ).toEqual([]);
    },
  );
});

it("stamps tool outcomes independently from the tool call and respects negotiation", async () => {
  const { createStreamCoalescer } =
    await import("../../src/runtime/headless-stream.js");
  const lines = [],
    fieldGate = {};
  const stream = createStreamCoalescer({
    traceId: "trace",
    writeOut: (text) => lines.push(JSON.parse(text)),
    fieldGate,
  });
  const tool = {
    type: "tool_result",
    id: "tu-7",
    tool: "write_file",
    is_error: false,
    result: { status: "unknown" },
  };
  stream.emit(tool);
  stream.emit(tool);
  expect(lines[0]).toMatchObject({
    seq: 1,
    id: "tu-7",
    event_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
  });
  expect(lines[1].event_id).not.toBe(lines[0].event_id);
  fieldGate.seq = false;
  stream.emit(tool);
  expect(lines[2]).not.toHaveProperty("event_id");
});

it("retains explicitly unknown and legacy tool outcomes in read-only recovery", () => {
  const store = new MemoryRolloutStore();
  const threadId = "tool-status";
  store.start({ threadId });
  for (const payload of [
    { isError: false, result: { status: "unknown" } },
    { isError: false, outcomeUnknown: true },
    {},
    { isError: false },
    { isError: true },
  ]) {
    store.append({ threadId, eventType: "tool.result", payload });
  }
  expect(
    readRuntimePage(store, threadId)
      .events.slice(1)
      .map((row) => row.outcome),
  ).toEqual(["unknown", "unknown", "unknown", "completed", "failed"]);
});
