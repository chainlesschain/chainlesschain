/**
 * Chat panel (gap #7 P0) — verified WITHOUT a VS Code host:
 *   1. chat-events: NDJSON → UI-message mapping (delta tracking, dedupe of
 *      the final result text, error shapes).
 *   2. agent-session: child lifecycle + NDJSON marshaling with a fake child
 *      (chunk-boundary splits, raw lines, stderr, exit, spawn failure).
 *   3. a REAL node child speaking the protocol over real pipes.
 * The webview HTML builder gets a CSP/nonce smoke check.
 */
import { describe, it, expect, vi, beforeAll } from "vitest";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { spawn as realSpawn } from "node:child_process";

import {
  mapAgentEvent,
  createTurnState,
  summarizeToolArgs,
} from "../../../vscode-extension/src/chat/chat-events.js";
import { AgentChatSession } from "../../../vscode-extension/src/chat/agent-session.js";
import { buildChatHtml } from "../../../vscode-extension/src/chat/chat-html.js";

// ─── chat-events ─────────────────────────────────────────────────────────────

describe("mapAgentEvent", () => {
  it("shows the rejected candidate location from preflight without forwarding runner output", () => {
    const issue = {
      path: "tests/example.js",
      line: 44,
      code: "CANDIDATE_ASSERTION_FAILED",
      stdout: "private",
    };
    const project = (issue) =>
      mapAgentEvent(
        {
          type: "native_delivery_recovery",
          kind: "candidate-correction-failed",
          issues: [issue],
        },
        createTurnState(),
      );
    expect(project(issue)).toEqual({
      kind: "info",
      text: "Candidate preflight: Assertion failed at tests/example.js:44. Independent acceptance is pending.",
    });
    expect(project({ ...issue, path: "../outside" })).toBeNull();
    expect(
      project({ ...issue, lengths: { expected: 2, actual: 1 } }).text,
    ).toContain("Expected length 2, got 1.");
  });
  it("maps init / delta / tool / tool_done / info", () => {
    const st = createTurnState();
    expect(
      mapAgentEvent(
        { type: "system", subtype: "init", model: "m", provider: "p" },
        st,
      ),
    ).toMatchObject({ kind: "init", model: "m", provider: "p" });
    expect(
      mapAgentEvent(
        {
          type: "stream_event",
          event: {
            type: "content_block_delta",
            delta: { type: "text_delta", text: "hi" },
          },
        },
        st,
      ),
    ).toEqual({ kind: "delta", text: "hi" });
    // Extended-thinking reasoning delta → a separate "thinking" UI message.
    expect(
      mapAgentEvent(
        {
          type: "stream_event",
          event: {
            type: "content_block_delta",
            delta: { type: "thinking_delta", thinking: "let me reason…" },
          },
        },
        st,
      ),
    ).toEqual({ kind: "thinking", text: "let me reason…" });
    expect(
      mapAgentEvent(
        { type: "tool_use", tool: "read_file", args: { path: "a.js" } },
        st,
      ),
    ).toEqual({ kind: "tool", tool: "read_file", summary: "a.js" });
    expect(
      mapAgentEvent({ type: "tool_result", tool: "x", is_error: true }, st),
    ).toEqual({
      kind: "tool_done",
      tool: "x",
      isError: true,
      note: null,
      permissionDecision: null,
    });
    expect(
      mapAgentEvent(
        {
          type: "tool_result",
          tool: "run_shell",
          is_error: true,
          permission_decision: {
            id: "tu-1:perm:managed",
            decision: "deny",
            via: "managed",
            rule: "Bash(publish:*)",
            reason: "publishing is disabled",
          },
        },
        st,
      ),
    ).toMatchObject({
      kind: "tool_done",
      permissionDecision: {
        decision: "deny",
        via: "managed",
        reason: "publishing is disabled",
      },
    });
    expect(
      mapAgentEvent({ type: "compaction", stats: { saved: 42 } }, st),
    ).toEqual({ kind: "info", text: "compacted: saved 42 tokens" });
  });

  it("suppresses the final result text after deltas streamed (no dupes)", () => {
    const st = createTurnState();
    mapAgentEvent(
      {
        type: "stream_event",
        event: { delta: { type: "text_delta", text: "answer" } },
      },
      st,
    );
    const end = mapAgentEvent(
      { type: "result", subtype: "success", result: "answer" },
      st,
    );
    expect(end).toMatchObject({ kind: "turn_end", isError: false, text: null });
    // next turn WITHOUT deltas keeps the result text
    const end2 = mapAgentEvent(
      { type: "result", subtype: "success", result: "plain" },
      st,
    );
    expect(end2.text).toBe("plain");
  });

  it("maps errors and stays silent on UI-irrelevant events", () => {
    const st = createTurnState();
    expect(
      mapAgentEvent(
        { type: "result", subtype: "error", is_error: true, error: "boom" },
        st,
      ),
    ).toMatchObject({ kind: "turn_end", isError: true, text: "boom" });
    expect(
      mapAgentEvent({ type: "session_error", error: "no cc" }, st),
    ).toEqual({ kind: "error", text: "no cc" });
    // token_usage now feeds the live status-line tally (was UI-silent).
    expect(mapAgentEvent({ type: "token_usage", usage: {} }, st)).toEqual({
      kind: "usage",
      usage: {},
    });
    // iteration_budget_exhausted is an info line now (fixture-pinned) — the
    // remaining truly-silent representative is an unknown forward-compat type.
    expect(
      mapAgentEvent({ type: "iteration_budget_exhausted", budget: 25 }, st),
    ).toMatchObject({ kind: "info" });
    expect(mapAgentEvent({ type: "totally_new_event_v9" }, st)).toBe(null);
    expect(mapAgentEvent(null, st)).toBe(null);
  });

  it("maps successful session slash-command results to transcript output", () => {
    const st = createTurnState();
    expect(
      mapAgentEvent(
        {
          type: "slash_command_result",
          request_id: "slash-1",
          command: "status",
          ok: true,
          text: "session: ready",
        },
        st,
      ),
    ).toEqual({ kind: "pre", text: "session: ready" });
  });

  it("maps failed session slash-command results to visible errors", () => {
    const st = createTurnState();
    expect(
      mapAgentEvent(
        {
          type: "slash_command_result",
          request_id: "slash-2",
          command: "mcp",
          ok: false,
          error: { message: "MCP session is unavailable" },
        },
        st,
      ),
    ).toEqual({ kind: "error", text: "MCP session is unavailable" });
  });

  it("renders cc version-skew / provider-fallback notices as info lines (raw channel)", () => {
    // cc emits these reminders as type:"raw" so the shipped panel renders them
    // (its `raw` → info mapping) without a plugin rebuild. Extra structured
    // fields are ignored by the renderer.
    const st = createTurnState();
    expect(
      mapAgentEvent(
        {
          type: "raw",
          subtype: "version_skew",
          text: "⚠️ cc 已更新到 0.162.120（当前会话仍在运行 0.162.117）。",
          running_version: "0.162.117",
          installed_version: "0.162.120",
        },
        st,
      ),
    ).toEqual({
      kind: "info",
      text: "⚠️ cc 已更新到 0.162.120（当前会话仍在运行 0.162.117）。",
    });
    expect(
      mapAgentEvent(
        {
          type: "raw",
          subtype: "provider_fallback",
          text: "⚠️ volcengine 鉴权失败，已临时切换到 anthropic。",
          from: "volcengine",
          to: "anthropic",
          reason: "env-key",
        },
        st,
      ),
    ).toMatchObject({ kind: "info" });
  });

  it("summarizeToolArgs picks the salient arg and truncates", () => {
    expect(summarizeToolArgs({ path: "x.js" })).toBe("x.js");
    expect(summarizeToolArgs({ command: "ls -la" })).toBe("ls -la");
    expect(summarizeToolArgs({ code: "x".repeat(100) })).toMatch(/…$/);
    expect(summarizeToolArgs(null)).toBe("");
  });

  it("distinguishes read pages and keeps the range visible for long paths", () => {
    expect(
      summarizeToolArgs(
        { path: "x.md", offset: 1123, limit: 496 },
        "read_file",
      ),
    ).toBe("x.md (lines 1123-1618)");
    expect(summarizeToolArgs({ path: "x.md", limit: "20" }, "read_file")).toBe(
      "x.md (lines 1-20)",
    );
    expect(
      summarizeToolArgs({ path: "x.md", offset: 5, column: 100 }, "read_file"),
    ).toBe("x.md (lines 5+, column 100)");
    const event = mapAgentEvent(
      {
        type: "tool_use",
        tool: "read_file",
        args: {
          path: "x".repeat(120),
          offset: 101,
          limit: 100,
        },
      },
      createTurnState(),
    );
    expect(event.summary).toMatch(/… \(lines 101-200\)$/);
  });
});

// ─── agent-session (fake child) ──────────────────────────────────────────────

function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.stdin = new PassThrough();
  child.stdin.written = "";
  child.stdin.on("data", (c) => (child.stdin.written += c.toString()));
  child.exitCode = null;
  child.killed = false;
  child.kill = vi.fn(() => {
    child.killed = true;
  });
  return child;
}

describe("AgentChatSession (fake child)", () => {
  it("spawns with the duplex protocol flags and parses chunk-split NDJSON", async () => {
    const child = fakeChild();
    const spawnFn = vi.fn(() => child);
    const events = [];
    const s = new AgentChatSession({
      command: "cc",
      onEvent: (e) => events.push(e),
      deps: { spawn: spawnFn },
    }).start();

    expect(s.running).toBe(true);
    const [cmd, args] = spawnFn.mock.calls[0];
    expect(cmd).toBe("cc");
    expect(args).toEqual(
      expect.arrayContaining([
        "agent",
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
        "--include-partial-messages",
      ]),
    );

    // one event split across two chunks + one raw line
    child.stdout.write('{"type":"system","sub');
    child.stdout.write('type":"init"}\nnot json\n');
    await new Promise((r) => setImmediate(r));
    expect(events[0]).toEqual({ type: "system", subtype: "init" });
    expect(events[1]).toEqual({ type: "raw", text: "not json" });
  });

  it("send writes one NDJSON user event; refuses when not running", () => {
    const child = fakeChild();
    const s = new AgentChatSession({ deps: { spawn: () => child } }).start();
    expect(s.send("  hello world ")).toBe(true);
    expect(child.stdin.written).toBe(
      JSON.stringify({ type: "user", text: "  hello world " }) + "\n",
    );
    expect(s.send("   ")).toBe(false);
    s.stop();
    expect(s.send("after stop")).toBe(false);
    expect(child.kill).toHaveBeenCalled();
  });

  it("routes stderr lines and exit", async () => {
    const child = fakeChild();
    const errs = [];
    let exited = null;
    const s = new AgentChatSession({
      onStderr: (l) => errs.push(l),
      onExit: (e) => (exited = e),
      deps: { spawn: () => child },
    }).start();
    child.stderr.write("  mcp: ide (5 tools)\nError: x\n");
    await new Promise((r) => setImmediate(r));
    expect(errs).toEqual(["  mcp: ide (5 tools)", "Error: x"]);
    child.exitCode = 0;
    child.emit("close", 0, null);
    expect(exited).toMatchObject({ code: 0 });
    expect(s.running).toBe(false);
  });

  it("surfaces spawn failure as a session_error event", async () => {
    const child = fakeChild();
    const events = [];
    new AgentChatSession({
      onEvent: (e) => events.push(e),
      deps: { spawn: () => child },
    }).start();
    child.emit("error", new Error("ENOENT cc"));
    expect(events.pop()).toEqual({
      type: "session_error",
      error: "ENOENT cc",
    });
  });
});

// ─── agent-session (REAL node child over real pipes) ────────────────────────

describe("AgentChatSession (real child process)", () => {
  it("round-trips a user turn through a real protocol-speaking child", async () => {
    // A stand-in for `cc agent --input/output-format stream-json`: emits init,
    // then per stdin line emits a delta + a success result echoing the text.
    const SCRIPT = `
      process.stdout.write(JSON.stringify({type:"system",subtype:"init",model:"fake"})+"\\n");
      let buf="";
      process.stdin.on("data",(c)=>{ buf+=c;
        let i; while((i=buf.indexOf("\\n"))>=0){ const line=buf.slice(0,i); buf=buf.slice(i+1);
          const evt=JSON.parse(line);
          process.stdout.write(JSON.stringify({type:"stream_event",event:{type:"content_block_delta",delta:{type:"text_delta",text:"echo:"}}})+"\\n");
          process.stdout.write(JSON.stringify({type:"result",subtype:"success",is_error:false,result:"echo:"+evt.text})+"\\n");
        }});
      process.stdin.on("end",()=>process.exit(0));
    `;
    const events = [];
    let exited = null;
    const s = new AgentChatSession({
      onEvent: (e) => events.push(e),
      onExit: (e) => (exited = e),
      deps: { spawn: () => realSpawn(process.execPath, ["-e", SCRIPT]) },
    }).start();

    // waitFor's default 1s timeout expires before a node child can even boot
    // when the box is loaded (trap #31: readiness budgets vs cold start under
    // load — seen live at 100% CPU from parallel test runs). Budget each wait
    // from the test's own 20s ceiling instead.
    const WAIT = { timeout: 15000 };
    await vi.waitFor(
      () => expect(events.some((e) => e.subtype === "init")).toBe(true),
      WAIT,
    );
    expect(s.send("ping")).toBe(true);
    await vi.waitFor(
      () => expect(events.some((e) => e.type === "result")).toBe(true),
      WAIT,
    );
    const result = events.find((e) => e.type === "result");
    expect(result.result).toBe("echo:ping");
    s.end(); // graceful: close stdin → child exits 0
    await vi.waitFor(() => expect(exited).not.toBe(null), WAIT);
    expect(exited.code).toBe(0);
  }, 60000);
});

// ─── webview html smoke ──────────────────────────────────────────────────────

describe("buildChatHtml", () => {
  it("emits a CSP-locked page wired to the message vocabulary", () => {
    const html = buildChatHtml({ cspSource: "vscode-resource:", nonce: "N1" });
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("nonce-N1");
    expect(html).toContain("acquireVsCodeApi");
    for (const kind of ["delta", "tool", "turn_end", "exited", "error"]) {
      expect(html).toContain(`case "${kind}"`);
    }
  });

  it("coalesces streaming deltas into one render per frame (Claude-Code 2.1.191 CPU fix)", () => {
    const html = buildChatHtml({ cspSource: "vscode-resource:", nonce: "N1" });
    // The deferred-render scaffolding is present and frame-driven.
    expect(html).toContain("requestAnimationFrame");
    expect(html).toContain("cancelAnimationFrame");
    for (const fn of [
      "scheduleStreamRender",
      "flushStream",
      "cancelStreamFrame",
      "renderStreamNow",
    ]) {
      expect(html).toContain(fn);
    }
    // The delta handler must SCHEDULE a coalesced render — not re-parse the whole
    // markdown string + reflow innerHTML on every single token (the old hotspot).
    const deltaCase = html.slice(
      html.indexOf('case "delta"'),
      html.indexOf('case "thinking"'),
    );
    expect(deltaCase).toContain("scheduleStreamRender()");
    expect(deltaCase).not.toContain("mdLite(streamRaw)");
    // A stream block must be flushed synchronously before it is closed, so the
    // final tokens are never lost to a still-pending frame.
    expect(html).toMatch(/flushStream\(\);[^\n]*\n\s*streamEl = null;/);
    // Discarded blocks (reset / tab switch) cancel the pending frame instead.
    expect(html).toContain("cancelStreamFrame(); // drop a pending render");
  });

  it("caps the transcript so long sessions don't grow #log without bound (Claude-Code 2.1.191 memory fix)", () => {
    const html = buildChatHtml({ cspSource: "vscode-resource:", nonce: "N1" });
    // A finite node cap exists and the trimmer drops the OLDEST (firstChild).
    expect(html).toContain("MAX_LOG_NODES");
    expect(html).toMatch(/MAX_LOG_NODES\s*=\s*\d+/);
    expect(html).toContain("function trimLog()");
    expect(html).toContain("log.removeChild(log.firstChild)");
    // The cap is enforced on every append: add() calls trimLog().
    const addFn = html.slice(
      html.indexOf("function add(cls, text)"),
      html.indexOf("return el;", html.indexOf("function add(cls, text)")),
    );
    expect(addFn).toContain("trimLog()");
  });

  it("wires /compact to a compact control message (Claude-Code IDE parity)", () => {
    const html = buildChatHtml({ cspSource: "vscode-resource:", nonce: "N1" });
    // The SLASH map posts a compact control message …
    expect(html).toContain('"/compact"');
    expect(html).toContain('type: "compact"');
    // … and /compact is advertised by the shared manifest immediately after
    // /stop (the manifest now drives both /help and autocomplete).
    expect(html.indexOf('name: "/compact"')).toBeGreaterThan(
      html.indexOf('name: "/stop"'),
    );
    expect(html).toContain("compact the conversation history");
  });
});

describe("resolveChatLlm — panel uses the user's cc config provider (bug fix)", () => {
  let resolveChatLlm;
  beforeAll(async () => {
    ({ resolveChatLlm } =
      await import("../../../vscode-extension/src/chat/chat-events.js"));
  });

  it("a non-empty panel override wins (provider + model); a DIFFERENT provider carries no config key/baseUrl", () => {
    const out = resolveChatLlm(
      { provider: " anthropic ", model: " opus " },
      () => ({
        provider: "volcengine",
        model: "doubao",
        baseUrl: "https://ark…",
        apiKey: "sk-volc",
      }),
    );
    // override provider != config provider → must NOT mix volcengine's key/url
    expect(out).toEqual({
      provider: "anthropic",
      model: "opus",
      baseUrl: "",
      apiKey: "",
    });
  });

  it("empty override adopts the non-secret config block", () => {
    const out = resolveChatLlm({ provider: "", model: "" }, () => ({
      provider: "volcengine",
      model: "doubao-seed-1-6",
      baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
      apiKey: "sk-volc",
    }));
    // Pin non-secret settings; the CLI resolves the key from secure config.
    expect(out).toEqual({
      provider: "volcengine",
      model: "doubao-seed-1-6",
      baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
      apiKey: "",
    });
  });

  it("a matching explicit provider carries baseUrl but never apiKey", () => {
    const out = resolveChatLlm({ provider: "volcengine", model: "" }, () => ({
      provider: "volcengine",
      model: "doubao-x",
      baseUrl: "https://ark…",
      apiKey: "",
    }));
    expect(out).toEqual({
      provider: "volcengine",
      model: "doubao-x",
      baseUrl: "https://ark…",
      apiKey: "",
    });
  });

  it("keeps an explicit panel model even when provider falls back", () => {
    const out = resolveChatLlm({ provider: "", model: "my-model" }, () => ({
      provider: "volcengine",
      model: "doubao",
    }));
    expect(out).toEqual({
      provider: "volcengine",
      model: "my-model",
      baseUrl: "",
      apiKey: "",
    });
  });

  it("returns empty (let the CLI decide) when neither override nor config has a provider", () => {
    expect(resolveChatLlm({ provider: "", model: "" }, () => ({}))).toEqual({
      provider: "",
      model: "",
      baseUrl: "",
      apiKey: "",
    });
  });
});

describe("mapAgentEvent — compaction (manual /compact result)", () => {
  it("renders the compaction stats as an info line", () => {
    const st = createTurnState();
    expect(
      mapAgentEvent({ type: "compaction", stats: { saved: 1234 } }, st),
    ).toMatchObject({ kind: "info", text: "compacted: saved 1234 tokens" });
  });
});

describe("buildSessionArgs (P1: model/provider settings)", async () => {
  const { buildSessionArgs } =
    await import("../../../vscode-extension/src/chat/chat-events.js");
  it("maps non-empty settings to CLI flags, skips blanks", () => {
    expect(
      buildSessionArgs({ provider: "volcengine", model: "doubao-x" }),
    ).toEqual(["--provider", "volcengine", "--model", "doubao-x"]);
    expect(buildSessionArgs({ provider: " ", model: "" })).toEqual([]);
    expect(buildSessionArgs({})).toEqual([]);
    expect(buildSessionArgs()).toEqual([]);
  });

  it("passes baseUrl but never exposes apiKey in process arguments", () => {
    expect(
      buildSessionArgs({
        provider: "volcengine",
        model: "doubao-x",
        baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
        apiKey: "sk-volc",
      }),
    ).toEqual([
      "--provider",
      "volcengine",
      "--model",
      "doubao-x",
      "--base-url",
      "https://ark.cn-beijing.volces.com/api/v3",
    ]);
    // blank baseUrl is skipped (back-compat with provider/model-only)
    expect(
      buildSessionArgs({ provider: "ollama", baseUrl: "", apiKey: "  " }),
    ).toEqual(["--provider", "ollama"]);
  });
});

describe("buildSessionArgs resume (P1: session resume)", async () => {
  const { buildSessionArgs } =
    await import("../../../vscode-extension/src/chat/chat-events.js");
  it("adds --resume for a stored session id, skips blanks/null", () => {
    expect(buildSessionArgs({ resume: "chat-ws-1" })).toEqual([
      "--resume",
      "chat-ws-1",
    ]);
    expect(buildSessionArgs({ resume: "" })).toEqual([]);
    expect(buildSessionArgs({ resume: null })).toEqual([]);
    expect(buildSessionArgs({ provider: "ollama", resume: "s1" })).toEqual([
      "--provider",
      "ollama",
      "--resume",
      "s1",
    ]);
  });
});

describe("plan-mode UI plumbing (P1)", async () => {
  const { mapAgentEvent: mapEvt, createTurnState: mkState } =
    await import("../../../vscode-extension/src/chat/chat-events.js");
  it("maps plan_update to the plan card message", () => {
    const st = mkState();
    const m = mapEvt(
      {
        type: "plan_update",
        active: true,
        state: "analyzing",
        items: [
          { title: "write_file: a.js", tool: "write_file", impact: "medium" },
        ],
        risk: { level: "medium", totalScore: 3 },
      },
      st,
    );
    expect(m).toMatchObject({
      kind: "plan",
      active: true,
      state: "analyzing",
      risk: { level: "medium" },
    });
    expect(m.items).toHaveLength(1);
    expect(
      mapEvt({ type: "plan_update", active: false, items: [] }, st),
    ).toMatchObject({ kind: "plan", active: false });
  });

  it("sendEvent writes arbitrary NDJSON controls (plan approve)", () => {
    const child = fakeChild();
    const s = new AgentChatSession({ deps: { spawn: () => child } }).start();
    expect(s.sendEvent({ type: "plan", action: "approve" })).toBe(true);
    expect(child.stdin.written).toBe(
      JSON.stringify({ type: "plan", action: "approve" }) + "\n",
    );
    s.stop();
    expect(s.sendEvent({ type: "plan", action: "enter" })).toBe(false);
  });

  it("chat html carries the plan card + controls", async () => {
    const { buildChatHtml: html } =
      await import("../../../vscode-extension/src/chat/chat-html.js");
    const page = html({ cspSource: "x:", nonce: "N" });
    expect(page).toContain('id="plan-toggle"');
    expect(page).toContain('id="planApprove"');
    expect(page).toContain('case "plan"');
  });
});

describe("approval routing plumbing (P1)", async () => {
  const { mapAgentEvent: mapA, createTurnState: mkA } =
    await import("../../../vscode-extension/src/chat/chat-events.js");
  it("maps approval_request and approval_resolved", () => {
    const st = mkA();
    expect(
      mapA(
        {
          type: "approval_request",
          id: "appr-1",
          tool: "run_shell",
          command: "npm test",
          risk: "medium",
          binding: "sha256:exact-call",
        },
        st,
      ),
    ).toMatchObject({
      kind: "approval",
      id: "appr-1",
      tool: "run_shell",
      command: "npm test",
      risk: "medium",
      binding: "sha256:exact-call",
    });
    expect(
      mapA(
        {
          type: "approval_resolved",
          id: "appr-1",
          approved: true,
          via: "user-approve",
        },
        st,
      ),
    ).toEqual({
      kind: "approval_done",
      id: "appr-1",
      approved: true,
      via: "user-approve",
    });
  });

  it("chat html renders approval cards and the panel forwards verdicts", async () => {
    const { buildChatHtml: htmlA } =
      await import("../../../vscode-extension/src/chat/chat-html.js");
    const page = htmlA({ cspSource: "x:", nonce: "N" });
    expect(page).toContain('case "approval"');
    expect(page).toContain('case "approval_done"');
    expect(page).toContain('typeof m.binding === "string"');
    expect(page).toContain("Approve");
  });
});

describe("panel slash commands (P1)", async () => {
  it("the webview maps /commands to the existing controls", async () => {
    const { buildChatHtml: htmlS } =
      await import("../../../vscode-extension/src/chat/chat-html.js");
    const page = htmlS({ cspSource: "x:", nonce: "N" });
    for (const cmd of [
      '"/new"',
      '"/plan"',
      '"/approve"',
      '"/reject"',
      '"/stop"',
    ]) {
      expect(page).toContain(cmd);
    }
    expect(page).toContain("/help");
  });

  it("the Send button accepts the highlighted slash suggestion before routing", async () => {
    const { buildChatHtml: htmlS } =
      await import("../../../vscode-extension/src/chat/chat-html.js");
    const page = htmlS({ cspSource: "x:", nonce: "N" });
    const sendStart = page.indexOf("function send(");
    expect(sendStart).toBeGreaterThanOrEqual(0);
    const sendEnd = page.indexOf(
      'const sendButton = document.getElementById("send");',
      sendStart,
    );
    expect(sendEnd).toBeGreaterThan(sendStart);
    expect(page.slice(sendEnd)).toContain(
      'sendButton.addEventListener("click", () => send());',
    );
    const sendBody = page.slice(sendStart, sendEnd);

    expect(sendBody).toContain(
      'if (sug.mode === "slash" && sug.items.length) acceptSug();',
    );
    expect(sendBody.indexOf("acceptSug()")).toBeLessThan(
      sendBody.indexOf("const text = input.value.trim()"),
    );
    expect(sendBody).toContain("text.split(/\\s+/)");
    expect(sendBody).not.toContain("text.split(/s+/)");
  });
});

describe("session picker (P1)", async () => {
  const { parseSessionList, listSessions } =
    await import("../../../vscode-extension/src/chat/session-list.js");
  it("parses cc session list --json tolerantly", () => {
    const out = JSON.stringify([
      { id: "s1", title: "fix bug", updated_at: "2026-06-11", _store: "jsonl" },
      { id: "s2", _store: "db" },
      { title: "no id — dropped" },
    ]);
    expect(parseSessionList(out)).toEqual([
      { id: "s1", title: "fix bug", updatedAt: "2026-06-11", store: "agent" },
      { id: "s2", title: "", updatedAt: null, store: "chat" },
    ]);
    expect(parseSessionList("not json")).toEqual([]);
    expect(parseSessionList(JSON.stringify({ nope: 1 }))).toEqual([]);
  });

  it("listSessions spawns the CLI and resolves [] on failure", async () => {
    const calls = [];
    const fakeExec = (cmd, args, opts, cb) => {
      calls.push({ cmd, args });
      cb(null, JSON.stringify([{ id: "s9", _store: "jsonl" }]));
    };
    const items = await listSessions({
      command: "cc",
      limit: 5,
      deps: { execFile: fakeExec },
    });
    expect(calls[0].args).toEqual(["session", "list", "--json", "-n", "5"]);
    expect(items[0].id).toBe("s9");
    const failed = await listSessions({
      deps: { execFile: (c, a, o, cb) => cb(new Error("no cc")) },
    });
    expect(failed).toEqual([]);
  });

  it("webview wires /sessions and /resume to the picker", async () => {
    const { buildChatHtml: htmlP } =
      await import("../../../vscode-extension/src/chat/chat-html.js");
    const page = htmlP({ cspSource: "x:", nonce: "N" });
    expect(page).toContain('"/sessions"');
    expect(page).toContain('"/resume"');
    expect(page).toContain("pickSession");
  });
});

describe("webview script integrity (regression: template-literal escapes)", async () => {
  it("the generated inline script PARSES — listeners can actually attach", async () => {
    // 0.9.0/0.10.0 shipped a dead panel: a "\n" inside the page's template
    // literal became a REAL newline in the generated script, breaking a
    // string literal → load-time SyntaxError → Send did nothing. Substring
    // smoke tests can't catch that; parsing the extracted script does.
    const { buildChatHtml: htmlI } =
      await import("../../../vscode-extension/src/chat/chat-html.js");
    const page = htmlI({ cspSource: "x:", nonce: "N" });
    const m = /<script nonce="N">([\s\S]*?)<\/script>/.exec(page);
    expect(m).toBeTruthy();
    expect(() => new Function(m[1])).not.toThrow();
  });
});

describe("IME composition guard (CJK Esc/Enter regression)", async () => {
  it("Esc dismissing an IME candidate window does not interrupt the turn", async () => {
    // Claude Code 2.1.178 fixed the same bug for VS Code: a CJK user pressing
    // Esc to close the IME candidate window also cancelled the running turn.
    // We guard the document-level Esc→interrupt with a composition flag +
    // event.isComposing/keyCode 229; Enter confirming a candidate must not send.
    const { buildChatHtml: htmlIme } =
      await import("../../../vscode-extension/src/chat/chat-html.js");
    const page = htmlIme({ cspSource: "x:", nonce: "N" });
    // The page has several nonce'd <script> blocks (md-lite, at-mention, …);
    // the handler markers live only in the main one — assert against the page.
    expect(page).toContain("compositionstart");
    expect(page).toContain("compositionend");
    expect(page).toContain("imeComposing");
    // the interrupt path bails while composing
    expect(page).toMatch(
      /imeComposing\s*\|\|\s*e\.isComposing\s*\|\|\s*e\.keyCode === 229/,
    );
    // Enter submit is likewise gated on not-composing
    expect(page).toMatch(
      /!imeComposing\s*&&\s*!e\.isComposing\s*&&\s*e\.keyCode !== 229/,
    );
    // and the main handler script still parses (regression: template escapes)
    const blocks = [
      ...page.matchAll(/<script nonce="N">([\s\S]*?)<\/script>/g),
    ];
    const main = blocks
      .map((b) => b[1])
      .find((s) => s.includes("imeComposing"));
    expect(main).toBeTruthy();
    expect(() => new Function(main)).not.toThrow();
  });
});

describe("LLM config wizard plumbing (onboarding)", async () => {
  const llmCfg = await import("../../../vscode-extension/src/llm-config.js");

  it("presets cover the CLI's built-in providers with sane defaults", () => {
    const ids = llmCfg.PROVIDER_PRESETS.map((p) => p.id);
    for (const id of [
      "ollama",
      "volcengine",
      "anthropic",
      "openai",
      "deepseek",
      "dashscope",
      "kimi",
      "gemini",
      "mistral",
      "minimax",
      "custom",
    ]) {
      expect(ids).toContain(id);
    }
    for (const p of llmCfg.PROVIDER_PRESETS) {
      if (p.id === "custom") {
        expect(p.baseUrl).toBe("");
        expect(p.defaultModel).toBe("");
        expect(p.needsKey).toBe(false);
        continue;
      }
      expect(p.baseUrl).toMatch(/^https?:\/\//);
      expect(p.defaultModel.length).toBeGreaterThan(0);
    }
    expect(
      llmCfg.PROVIDER_PRESETS.find((p) => p.id === "ollama").needsKey,
    ).toBe(false);
    expect(
      llmCfg.PROVIDER_PRESETS.find((p) => p.id === "volcengine").defaultModel,
    ).toBe("deepseek-v4-1-flash-economy-261017");
  });

  it("buildConfigSetArgs emits only non-secret cc config set commands", () => {
    expect(
      llmCfg.buildConfigSetArgs({
        provider: "volcengine",
        model: "m",
        apiKey: "k",
        baseUrl: "https://x",
      }),
    ).toEqual([
      ["config", "set", "llm.provider", "volcengine"],
      ["config", "set", "llm.model", "m"],
      ["config", "set", "llm.baseUrl", "https://x"],
    ]);
    expect(llmCfg.buildConfigSetArgs({ provider: "ollama" })).toEqual([
      ["config", "set", "llm.provider", "ollama"],
    ]);
  });

  it("buildConfigSetArgs writes llm.visionModel only when provided", () => {
    expect(
      llmCfg.buildConfigSetArgs({
        provider: "volcengine",
        model: "doubao-seed-1-6",
        visionModel: "doubao-seed-1-6-vision-250815",
      }),
    ).toEqual([
      ["config", "set", "llm.provider", "volcengine"],
      ["config", "set", "llm.model", "doubao-seed-1-6"],
      ["config", "set", "llm.visionModel", "doubao-seed-1-6-vision-250815"],
    ]);
    // blank vision model → omitted (reuse text model / CLI default)
    expect(
      llmCfg.buildConfigSetArgs({ provider: "ollama", visionModel: "" }),
    ).toEqual([["config", "set", "llm.provider", "ollama"]]);
  });

  it("suggestVisionModel: matches the CLI default vision model for volcengine, blank otherwise", () => {
    // Must equal the CLI's DEFAULT_VISION_MODEL (image-input.js) so the IDE
    // prefill is what `cc agent --image` would actually use.
    expect(llmCfg.suggestVisionModel("volcengine")).toBe(
      "doubao-seed-2-0-lite-260215",
    );
    expect(llmCfg.suggestVisionModel("ollama")).toBe("");
    expect(llmCfg.suggestVisionModel("anthropic")).toBe("");
  });

  it("suggestVisionModel stays in sync with the CLI's DEFAULT_VISION_MODEL (drift guard)", async () => {
    const { DEFAULT_VISION_MODEL } =
      await import("../../src/lib/image-input.js");
    expect(llmCfg.suggestVisionModel("volcengine")).toBe(DEFAULT_VISION_MODEL);
  });

  it("looksLikeLlmConfigError: catches auth but not billing/model-access 403s", () => {
    // The original bug class — these must surface the setup card even without
    // the literal "api key" text the old regex required.
    expect(llmCfg.looksLikeLlmConfigError("Anthropic error: 401")).toBe(true);
    expect(llmCfg.looksLikeLlmConfigError("403 Forbidden")).toBe(false);
    expect(
      llmCfg.looksLikeLlmConfigError(
        "HTTP 403 — authentication failed: API key missing or invalid",
      ),
    ).toBe(true);
    expect(
      llmCfg.looksLikeLlmConfigError(
        "HTTP 403 — AccountOverdueError: overdue balance",
      ),
    ).toBe(false);
    expect(
      llmCfg.looksLikeLlmConfigError(
        "HTTP 403 — check model access permissions",
      ),
    ).toBe(false);
    expect(llmCfg.looksLikeLlmConfigError("Unauthorized")).toBe(true);
    expect(llmCfg.looksLikeLlmConfigError("authentication failed")).toBe(true);
    expect(llmCfg.looksLikeLlmConfigError("ANTHROPIC_API_KEY required")).toBe(
      true,
    );
    // not an auth/config problem
    expect(llmCfg.looksLikeLlmConfigError("network timeout")).toBe(false);
    expect(llmCfg.looksLikeLlmConfigError("")).toBe(false);
    expect(llmCfg.looksLikeLlmConfigError(null)).toBe(false);
  });

  it("withLlmErrorGuidance adds the billing/model-access caveat to legacy 403s", () => {
    const guided = llmCfg.withLlmErrorGuidance(
      "HTTP 403 — authentication failed",
    );
    expect(guided).toMatch(/billing\/account balance/i);
    expect(guided).toMatch(/model-access permission/i);
    expect(llmCfg.withLlmErrorGuidance("HTTP 401")).toBe("HTTP 401");
    expect(
      llmCfg.withLlmErrorGuidance(
        "HTTP 403 — AccountOverdueError: overdue balance",
      ),
    ).not.toMatch(/can also mean/);
  });

  it("setVisionModel: writes llm.visionModel, blank clears, unsafe rejected", async () => {
    const calls = [];
    const deps = {
      execFile: (c, a, o, cb) => {
        calls.push(a);
        cb(null, "");
      },
    };
    // a value → cc config set llm.visionModel <value>
    const ok = await llmCfg.setVisionModel({
      visionModel: "doubao-seed-1-6-vision-250815",
      deps,
    });
    expect(ok.ok).toBe(true);
    expect(calls.at(-1)).toEqual([
      "config",
      "set",
      "llm.visionModel",
      "doubao-seed-1-6-vision-250815",
    ]);
    // blank → still writes (clears to empty string)
    await llmCfg.setVisionModel({ visionModel: "", deps });
    expect(calls.at(-1)).toEqual(["config", "set", "llm.visionModel", ""]);
    // unsafe value → rejected without spawning
    const bad = await llmCfg.setVisionModel({
      visionModel: "a b",
      deps: {
        execFile: () => {
          throw new Error("must not spawn");
        },
      },
    });
    expect(bad.ok).toBe(false);
    expect(bad.error).toMatch(/unsafe characters/);
  });

  it("getConfiguredVisionModel parses output and maps unset to null", async () => {
    // No config.json (readFileSync throws) → detection falls back to `cc config
    // get`, exercising the CLI-output parsing these cases assert.
    const mk = (out, err) => ({
      homedir: () => "/no/home",
      readFileSync: () => {
        throw new Error("ENOENT: no config file");
      },
      execFile: (c, a, o, cb) => cb(err || null, out || ""),
    });
    expect(
      await llmCfg.getConfiguredVisionModel({
        deps: mk("llm.visionModel = doubao-vision"),
      }),
    ).toBe("doubao-vision");
    expect(
      await llmCfg.getConfiguredVisionModel({ deps: mk("undefined") }),
    ).toBe(null);
    expect(
      await llmCfg.getConfiguredVisionModel({
        deps: mk("", new Error("cli missing")),
      }),
    ).toBe(null);
  });

  it("getConfiguredModel/getConfiguredBaseUrl parse output and map unset to null (wizard pre-fill)", async () => {
    // No config.json (readFileSync throws) → detection falls back to `cc config
    // get`, exercising the CLI-output parsing these cases assert.
    const mk = (out, err) => ({
      homedir: () => "/no/home",
      readFileSync: () => {
        throw new Error("ENOENT: no config file");
      },
      execFile: (c, a, o, cb) => cb(err || null, out || ""),
    });
    expect(
      await llmCfg.getConfiguredModel({ deps: mk("llm.model = doubao-x") }),
    ).toBe("doubao-x");
    expect(await llmCfg.getConfiguredModel({ deps: mk("undefined") })).toBe(
      null,
    );
    expect(
      await llmCfg.getConfiguredBaseUrl({ deps: mk("https://ark.example/v3") }),
    ).toBe("https://ark.example/v3");
    expect(
      await llmCfg.getConfiguredBaseUrl({ deps: mk("", new Error("no cc")) }),
    ).toBe(null);
  });

  it("hasConfiguredApiKey: true when a key is stored, false when unset / cli missing", async () => {
    // No config.json (readFileSync throws) → detection falls back to `cc config
    // get`, exercising the CLI-output parsing these cases assert.
    const mk = (out, err) => ({
      homedir: () => "/no/home",
      readFileSync: () => {
        throw new Error("ENOENT: no config file");
      },
      execFile: (c, a, o, cb) => cb(err || null, out || ""),
    });
    // present (value never surfaced — only presence matters)
    expect(await llmCfg.hasConfiguredApiKey({ deps: mk("sk-abc123") })).toBe(
      true,
    );
    expect(await llmCfg.hasConfiguredApiKey({ deps: mk("undefined") })).toBe(
      false,
    );
    expect(await llmCfg.hasConfiguredApiKey({ deps: mk("") })).toBe(false);
    expect(
      await llmCfg.hasConfiguredApiKey({ deps: mk("", new Error("no cc")) }),
    ).toBe(false);
  });

  it("blank apiKey KEEPS the existing key (the '更新后又要重配key' fix)", () => {
    // The wizard passes apiKey:"" when the user leaves it blank to keep the
    // stored key; buildConfigSetArgs must NOT emit llm.apiKey so cc never
    // overwrites it with empty. Model/baseUrl still update.
    expect(
      llmCfg.buildConfigSetArgs({
        provider: "volcengine",
        model: "doubao-seed-1-6-251015",
        apiKey: "",
        baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
      }),
    ).toEqual([
      ["config", "set", "llm.provider", "volcengine"],
      ["config", "set", "llm.model", "doubao-seed-1-6-251015"],
      [
        "config",
        "set",
        "llm.baseUrl",
        "https://ark.cn-beijing.volces.com/api/v3",
      ],
    ]);
  });

  it("rejects shell-unsafe non-secret values before writing", async () => {
    expect(llmCfg.hasUnsafeShellChars("ok-key_123/=+")).toBe(false);
    expect(llmCfg.hasUnsafeShellChars("has space")).toBe(true);
    expect(llmCfg.hasUnsafeShellChars("a&b")).toBe(true);
    const r = await llmCfg.applyLlmConfig({
      answers: { model: "bad model" },
      deps: {
        execFile: () => {
          throw new Error("must not spawn");
        },
      },
    });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/unsafe characters/);
  });

  it("writes API keys through set-secret stdin and never exposes them in argv", async () => {
    const calls = [];
    let secretInput = null;
    const apiKey = "key with & shell characters";
    const r = await llmCfg.applyLlmConfig({
      answers: { apiKey },
      deps: {
        execFile: (command, args, options, callback) => {
          calls.push(args);
          return {
            stdin: {
              on: () => {},
              end: (value) => {
                secretInput = value;
                callback(null, "Set");
              },
            },
          };
        },
      },
    });
    expect(r.ok).toBe(true);
    expect(calls).toEqual([["config", "set-secret", "llm.apiKey"]]);
    expect(calls.flat()).not.toContain(apiKey);
    expect(secretInput).toBe(apiKey);
  });

  it("getConfiguredProvider parses both output styles and maps unset to null", async () => {
    // No config.json (readFileSync throws) → detection falls back to `cc config
    // get`, exercising the CLI-output parsing these cases assert.
    const mk = (out, err) => ({
      homedir: () => "/no/home",
      readFileSync: () => {
        throw new Error("ENOENT: no config file");
      },
      execFile: (c, a, o, cb) => cb(err || null, out || ""),
    });
    expect(
      await llmCfg.getConfiguredProvider({
        deps: mk("llm.provider = volcengine\n"),
      }),
    ).toBe("volcengine");
    expect(await llmCfg.getConfiguredProvider({ deps: mk("ollama\n") })).toBe(
      "ollama",
    );
    expect(
      await llmCfg.getConfiguredProvider({ deps: mk("undefined\n") }),
    ).toBe(null);
    expect(
      await llmCfg.getConfiguredProvider({ deps: mk("", new Error("no cc")) }),
    ).toBe(null);
  });

  it("applyLlmConfig runs the set sequence and fail-fasts; testLlm summarizes", async () => {
    const calls = [];
    const ok = await llmCfg.applyLlmConfig({
      answers: { provider: "deepseek", model: "deepseek-chat" },
      deps: {
        execFile: (c, a, o, cb) => {
          calls.push(a.join(" "));
          cb(null, "Set");
        },
      },
    });
    expect(ok.ok).toBe(true);
    expect(calls).toEqual([
      "config set llm.provider deepseek",
      "config set llm.model deepseek-chat",
    ]);
    const failed = await llmCfg.applyLlmConfig({
      answers: { provider: "x" },
      deps: { execFile: (c, a, o, cb) => cb(new Error("boom")) },
    });
    expect(failed.ok).toBe(false);
    const t = await llmCfg.testLlm({
      deps: { execFile: (c, a, o, cb) => cb(null, "line1\nconnect ok\n") },
    });
    expect(t).toMatchObject({ ok: true });
    expect(t.detail).toContain("connect ok");
  });

  it("webview renders the setup card and wires the configure button", async () => {
    const { buildChatHtml: htmlC } =
      await import("../../../vscode-extension/src/chat/chat-html.js");
    const page = htmlC({ cspSource: "x:", nonce: "N" });
    expect(page).toContain('case "setup"');
    expect(page).toContain("configureLlm");
    // integrity: the script must still PARSE after this addition
    const m = /<script nonce="N">([\s\S]*?)<\/script>/.exec(page);
    expect(() => new Function(m[1])).not.toThrow();
  });
});

it("keeps bounded diagnostics and read gaps without forwarding arbitrary text", () => {
  const issue = {
    path: "tests/x.test.js",
    line: 2,
    code: "unbound-identifier",
  };
  const issues = [{}, issue, issue, { ...issue, line: 4 }];
  const map = (e) => mapAgentEvent(e, createTurnState());
  const text = map({
    type: "native_delivery_recovery",
    kind: "candidate-static-preflight-checkpoint",
    issues,
  }).text;
  expect(text.match(/x.test.js:/g)).toHaveLength(2);
  expect(text).toContain(":4");
  expect(
    map({ type: "saved_test_check", issues, testExecution: "unverified" }).text,
  ).toMatch(/unverified/);
  const result = {
    readProgress: { nextReadPaused: true },
    recoveryBlockedRange: { startLine: 43, endLine: 65 },
    hint: "private",
    nextRead: { offset: 43 },
  };
  const note = map({ type: "tool_result", tool: "read_file", result }).note;
  expect(note).toContain("43-65");
  expect(note).not.toContain("private");
});

it("shows only a bounded initial thinking plan", () => {
  const project = (mode) =>
    mapAgentEvent(
      {
        type: "system",
        subtype: "init",
        thinking_plan: { mode, requested: "hard" },
      },
      createTurnState(),
    );
  expect(project("unsupported-provider").thinkingPlan).toContain(
    "unsupported-provider",
  );
  expect(project("raw payload").thinkingPlan).toBeUndefined();
});

it("limits tool progress to numeric local call updates", () => {
  const event = {
    type: "mcp_tool_progress",
    version: 1,
    call: 1,
    percent: 25,
    done: false,
    message: "private",
  };
  expect(mapAgentEvent(event, createTurnState())).toEqual({
    kind: "mcp_progress",
    call: 1,
    percent: 25,
    done: false,
  });
  expect(
    mapAgentEvent({ ...event, percent: 101 }, createTurnState()),
  ).toBeNull();
});

it("projects preflight numbers in expected/actual order and only known hints", () => {
  const show = (issue) =>
    mapAgentEvent(
      {
        type: "native_delivery_recovery",
        kind: "candidate-execution-preflight-continuation",
        issues: [
          {
            path: "tests/order.js",
            line: 61,
            code: "CANDIDATE_ASSERTION_FAILED",
            ...issue,
          },
        ],
      },
      createTurnState(),
    ).text;
  expect(show({ difference: "expected 109 to be 141" })).toContain(
    "Expected 141, got 109.",
  );
  expect(
    show({ difference: "array index 0, expected 100000 to equal 99998" }),
  ).toContain("Array index 0. Expected 99998, got 100000.");
  for (const difference of [
    "expected 109 to be 141 private",
    "expected 1234567890 to be 1",
    ["expected 109 to be 141"],
  ])
    expect(show({ difference })).toBe(show({}));
  for (const [reason, fragment] of [
    ["journal-session-start-count", "exactly one session_start"],
    ["numeric-assertion-missing", "numeric assertion"],
  ]) {
    expect(show({ reason, code: "CANDIDATE_EXECUTION_FAILED" })).toContain(
      fragment,
    );
    expect(show({ reason })).toBe(show({}));
  }
});

it("shows bounded failure details from saved tests without echoing untrusted output", () => {
  const display = (fields) =>
    mapAgentEvent(
      {
        type: "saved_test_check",
        testExecution: "failed",
        execution: {
          status: "failed",
          executed: 9,
          failed: 1,
          firstError: "private",
          ...fields,
        },
      },
      createTurnState(),
    ).text;
  const summary = "Saved tests: failed. 9 executed, 1 failed.";
  expect(display({ assertion: { expected: "false", actual: "true" } })).toBe(
    summary + " Expected false, actual true.",
  );
  expect(display({})).toBe(summary);
  for (const actual of ["1234567890", "private", "true\n", ["false"], null]) {
    expect(display({ assertion: { expected: "false", actual } })).toBe(summary);
  }
  for (const failed of [0, 10, 0.5, "1"])
    expect(display({ failed })).toBe("Saved tests: failed.");
});

it("preserves the command result even when coverage cannot be confirmed", () => {
  const evt = {
    type: "saved_test_check",
    testExecution: "unverified",
    execution: {
      status: "passed",
      executed: 7,
      testScope: { reason: "aggregate-only" },
      command: "private",
    },
  };
  expect(mapAgentEvent(evt, createTurnState()).text).toBe(
    "Test command passed (7 tests). Target files unverified. The report contains totals only.",
  );
});

it("restores saved task summaries without accepting stale, foreign or post-terminal progress", () => {
  const state = createTurnState();
  const init = mapAgentEvent(
    {
      type: "system",
      subtype: "init",
      session_id: "s",
      saved_mcp_tasks: [
        "private",
        "12345678-1234-1234-1234-123456789012 cancellation_requested",
      ],
    },
    state,
  );
  expect(init.savedTasks).toContain("cancellation_requested");
  expect(init.savedTasks).not.toContain("private");
  const e = {
    type: "mcp_tool_progress",
    version: 1,
    call: 4,
    sequence: 2,
    percent: 25,
    done: false,
    session_id: "s",
  };
  expect(mapAgentEvent({ ...e, session_id: "t" }, state)).toBeNull();
  expect(mapAgentEvent(e, state)).toMatchObject({ percent: 25 });
  expect(mapAgentEvent({ ...e, sequence: 1, percent: 50 }, state)).toBeNull();
  expect(mapAgentEvent({ ...e, sequence: 3, done: true }, state)).toMatchObject(
    { done: true },
  );
  expect(mapAgentEvent({ ...e, sequence: 4, percent: 90 }, state)).toBeNull();
  expect(
    mapAgentEvent(
      {
        type: "thinking_selection",
        version: 1,
        mode: "adaptive",
        effort: "high",
      },
      state,
    ).text,
  ).toBe("Thinking request · adaptive · effort high");
});
