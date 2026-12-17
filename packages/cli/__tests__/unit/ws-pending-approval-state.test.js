import { describe, expect, it, vi } from "vitest";
import { WebSocketInteractionAdapter } from "../../src/lib/interaction-adapter.js";
import { buildWsApprovalConfirmer } from "../../src/gateways/ws/ws-approval-gate.js";
import { handleSessionAnswer } from "../../src/gateways/ws/session-protocol.js";

describe("WebSocket pending approval persistence hook", () => {
  it.each([
    ["plain text", "yes", true, false],
    ["single grant", { kind: "acceptOnce" }, true, true],
    ["unpersisted session grant", { kind: "acceptForSession" }, true, true],
    ["explicit decline", { decision: { kind: "decline" } }, true, false],
    ["missing binding", true, false, false],
    [
      "unrelated permission",
      {
        kind: "acceptForTurn",
        permissions: [{ capability: "tool:list_dir", scope: "elsewhere" }],
      },
      true,
      false,
    ],
    [
      "invalid permissions",
      { kind: "acceptForSession", permissions: null },
      true,
      false,
    ],
  ])(
    "keeps command, journal and actual decision consistent for %s",
    async (_, answer, echo, expected) => {
      const changes = [];
      let question;
      const ws = {
        OPEN: 1,
        readyState: 1,
        send: (data) => {
          question = JSON.parse(data);
        },
      };
      const interaction = new WebSocketInteractionAdapter(ws, "session", {
        onPendingApprovalChange: (change) => changes.push(change),
      });
      const ask = buildWsApprovalConfirmer({
        interaction,
        sessionId: "session",
      });
      const pending = ask({ tool: "read_file", args: { path: "demo.txt" } });
      const frames = [];
      const server = {
        sessionManager: { getSession: () => ({ interaction }) },
        _send: (_, frame) => frames.push(frame),
      };
      const input = {
        sessionId: "session",
        requestId: question.requestId,
        answer,
        ...(echo ? { binding: question.binding } : {}),
      };
      handleSessionAnswer(server, "reply-1", ws, input);
      handleSessionAnswer(server, "reply-2", ws, input);
      await expect(pending).resolves.toBe(expected);
      expect(changes.map((c) => c.type)).toEqual([
        "approval.requested",
        "approval.settled",
      ]);
      expect(changes.at(-1).payload.reason).toBe(
        expected ? "approved" : "denied",
      );
      expect(frames[0]).toMatchObject({
        requestId: "reply-1",
        payload: {
          settled: true,
          approved: expected,
          decisionKind: expected ? "acceptOnce" : "decline",
        },
      });
      expect(frames[1].payload).toEqual({
        success: false,
        settled: false,
        reason: "not_pending",
      });
    },
  );

  it("records before send, settles on answer, and keeps the wire frame compatible", async () => {
    const order = [];
    const changes = [];
    const ws = {
      OPEN: 1,
      readyState: 1,
      send: vi.fn((serialized) => {
        order.push("send");
        ws.last = JSON.parse(serialized);
      }),
    };
    const adapter = new WebSocketInteractionAdapter(ws, "sess-approval", {
      onPendingApprovalChange: (change) => {
        order.push("persist");
        changes.push(change);
      },
    });

    const answer = adapter.askConfirm("Approve command?", {
      default: false,
      binding: "binding-digest",
      approval: {
        tool: "run_command",
        command: "secret-bearing command must not be persisted",
        risk: "high",
        rule: "confirm",
      },
    });

    expect(order.slice(0, 2)).toEqual(["persist", "send"]);
    expect(changes[0]).toEqual({
      type: "approval.requested",
      payload: expect.objectContaining({
        requestId: ws.last.requestId,
        status: "pending",
        binding: "binding-digest",
        tool: "run_command",
        risk: "high",
        rule: "confirm",
      }),
    });
    expect(changes[0].payload).not.toHaveProperty("command");
    expect(ws.last).toMatchObject({
      type: "question",
      questionType: "confirm",
      question: "Approve command?",
      sessionId: "sess-approval",
      requestId: expect.any(String),
      binding: "binding-digest",
      approval: {
        tool: "run_command",
        command: "secret-bearing command must not be persisted",
        risk: "high",
        rule: "confirm",
      },
    });

    adapter.resolveAnswer(ws.last.requestId, true, "binding-digest");
    await expect(answer).resolves.toBe(true);
    expect(changes.at(-1)).toEqual({
      type: "approval.settled",
      payload: {
        requestId: ws.last.requestId,
        reason: "approved",
      },
    });
  });

  it("settles a pending approval when an interrupt rejects all questions", async () => {
    const changes = [];
    const ws = {
      OPEN: 1,
      readyState: 1,
      send: vi.fn(),
    };
    const adapter = new WebSocketInteractionAdapter(ws, "sess-interrupt", {
      onPendingApprovalChange: (change) => changes.push(change),
    });
    const answer = adapter.askConfirm("Approve?", {
      default: false,
      binding: "binding-digest",
      approval: { tool: "write_file", risk: "high" },
    });

    adapter.rejectAllPending(new Error("stopped"));

    await expect(answer).rejects.toThrow("stopped");
    expect(changes.map((change) => change.type)).toEqual([
      "approval.requested",
      "approval.settled",
    ]);
    expect(changes.at(-1).payload.reason).toBe("interrupted");
  });
});
