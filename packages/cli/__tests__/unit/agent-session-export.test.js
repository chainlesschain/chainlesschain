/** agent-session-export — JSONL agent session → Markdown transcript. */
import { describe, it, expect } from "vitest";
import {
  renderAgentSessionMarkdown,
  TOOL_BLOCK_CAP,
} from "../../src/lib/agent-session-export.js";

const T0 = 1765432100000;

function ev(type, data, ts = T0) {
  return { type, timestamp: ts, data };
}

describe("renderAgentSessionMarkdown", () => {
  it("renders header meta, turns, tool blocks, compact note and totals", () => {
    const events = [
      ev("session_start", {
        title: "fix bug",
        provider: "ollama",
        model: "qwen3",
      }),
      ev("user_message", { role: "user", content: "fix the bug" }),
      ev("tool_call", { tool: "read_file", args: { path: "a.js" } }),
      ev("tool_result", { tool: "read_file", result: "const x = 1;" }),
      ev("compact", { savedTokens: 123 }),
      ev("assistant_message", { role: "assistant", content: "done" }),
      ev("token_usage", { inputTokens: 100, outputTokens: 20 }),
    ];
    const md = renderAgentSessionMarkdown("sess-1", events, {
      exportedAt: "2026-06-11T00:00:00.000Z",
    });
    expect(md).toContain("# Agent Session sess-1");
    expect(md).toContain("title: fix bug");
    expect(md).toContain("provider: ollama · model: qwen3");
    expect(md).toContain("## 👤 User\n\nfix the bug");
    expect(md).toContain("**🔧 tool_call — `read_file`**");
    expect(md).toContain('"path": "a.js"');
    expect(md).toContain("**↩ tool_result — `read_file`**");
    expect(md).toContain("> ⊟ context compacted — saved ~123 tokens");
    expect(md).toContain("## 🤖 Assistant\n\ndone");
    expect(md).toContain("1 user / 1 assistant turns · tokens in/out: 100/20");
    expect(md).toContain("exported: 2026-06-11T00:00:00.000Z");
  });

  it("caps oversized tool payloads and guards embedded fences", () => {
    const big = "x".repeat(TOOL_BLOCK_CAP + 50);
    const events = [
      ev("tool_result", { tool: "run_shell", result: big }),
      ev("tool_result", { tool: "run_shell", result: "has ``` inside" }),
    ];
    const md = renderAgentSessionMarkdown("s", events);
    expect(md).toContain("… [truncated]");
    expect(md).toContain("````\nhas ``` inside\n````");
  });

  it("stringifies non-string content (multimodal arrays) and skips unknown types", () => {
    const events = [
      ev("user_message", {
        role: "user",
        content: [{ type: "text", text: "hi" }],
      }),
      ev("totally_unknown", { whatever: true }),
    ];
    const md = renderAgentSessionMarkdown("s", events);
    expect(md).toContain('"type": "text"');
    expect(md).not.toContain("totally_unknown");
  });

  it("handles an empty event list without throwing", () => {
    const md = renderAgentSessionMarkdown("empty", []);
    expect(md).toContain("# Agent Session empty");
    expect(md).toContain("0 user / 0 assistant turns");
  });

  it("renders one atomic WebSocket turn as an alternating user/assistant pair", () => {
    const md = renderAgentSessionMarkdown("ws", [
      ev("ws_turn", {
        schemaVersion: 1,
        requestId: "req-export-1",
        outcome: "completed",
        user: { role: "user", content: "atomic question" },
        assistant: { role: "assistant", content: "atomic answer" },
      }),
    ]);

    expect(md.indexOf("atomic question")).toBeLessThan(
      md.indexOf("atomic answer"),
    );
    expect(md).toContain("1 user / 1 assistant turns");
    expect(md).not.toContain("req-export-1");
  });
});

it("accounts for external references without replaying their private body", async () => {
  const { createMcpTaskDeliveryData } =
    await import("../../src/lib/mcp-task-delivery-contract.js");
  const event = {
    type: "mcp_task_delivery",
    data: createMcpTaskDeliveryData({
      phase: "result_saved",
      resultEventHash: "a".repeat(64),
      localId: "00000000-0000-4000-8000-000000000001",
      sessionId: "demo",
      ledgerId: "ledger",
      serverName: "demo",
      toolName: "read",
      task: { taskId: "t" },
      result: { content: [{ type: "text", text: "demo-sentinel" }] },
    }),
  };
  const md = renderAgentSessionMarkdown("demo", [event]);
  expect(md).toContain("MCP task result delivered");
  expect(md).toContain("0 user / 0 assistant");
  expect(md).not.toContain("demo-sentinel");
  const { renderConversationMarkdown } =
    await import("../../src/repl/conversation-export.js");
  const message = event.data.message;
  for (const ref of [
    message,
    { role: "assistant", content: message.content },
  ]) {
    for (const doc of [
      renderConversationMarkdown([ref]),
      renderAgentSessionMarkdown("demo", [ev("compact", { messages: [ref] })]),
      renderAgentSessionMarkdown("demo", [ev("assistant_message", ref)]),
    ]) {
      expect(doc).toContain("MCP task result delivered");
      expect(doc).not.toContain("demo-sentinel");
      expect(doc).toContain("0 user / 0 assistant");
    }
  }
});

it.each(["compact", "checkpoint_timeline_commit"])(
  "does not export withdrawn turns before %s",
  (type) => {
    const markdown = renderAgentSessionMarkdown("scope", [
      ev("user_message", { content: "withdrawn-body" }),
      ev(type, {
        messages: [
          { role: "user", content: "retained-turn" },
          { role: "system", content: "private-system" },
        ],
      }),
      ev("assistant_message", { content: "after-rewind" }),
    ]);
    expect(markdown).not.toMatch(/withdrawn-body|private-system/);
    expect(markdown).toContain("retained-turn");
    expect(markdown).toContain("after-rewind");
    expect(markdown).toContain("Earlier history omitted");
  },
);

it.each(["compact", "checkpoint_timeline_commit"])(
  "exports complete tool evidence only inside the selected %s",
  (type) => {
    const call = {
      role: "assistant",
      content: "working",
      tool_calls: [
        { id: "read", function: { name: "read_file", arguments: "{}" } },
      ],
    };
    const result = {
      role: "tool",
      tool_call_id: "read",
      content: "visible result " + "Bearer " + "K".repeat(28),
    };
    const withdrawn = { ...result, content: "withdrawn result" };
    const md = renderAgentSessionMarkdown("demo", [
      ev("compact", { messages: [call, withdrawn] }),
      ev(type, {
        messages: [
          call,
          result,
          call,
          { ...result, tool_call_id: "wrong", content: "orphan result" },
        ],
      }),
    ]);
    expect(md).toContain("visible result");
    expect(md).toContain("Assistant tool calls");
    expect(md).not.toMatch(/withdrawn result|orphan result|KKKKKKKKKKKK/);
  },
);
