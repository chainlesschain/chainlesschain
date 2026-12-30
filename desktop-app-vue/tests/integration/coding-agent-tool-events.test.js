/* global window */
import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { useCodingAgentEvents } from "../../src/renderer/pages/useCodingAgentEvents.js";
import {
  parallelToolEvents,
  replayOrders,
  replayToolEvents,
} from "../../../packages/web-panel/__tests__/fixtures/parallel-tool-events.mjs";
import { restoreConversationMessages } from "../../src/renderer/pages/coding-agent-history.js";

vi.mock("ant-design-vue", () => ({
  message: {
    warning: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    loading: vi.fn(),
    destroy: vi.fn(),
    success: vi.fn(),
  },
}));
vi.mock("@/utils/logger", () => ({ createLogger: () => ({ error: vi.fn() }) }));
const {
  CodingAgentSessionService,
} = require("../../src/main/ai-engine/code-agent/coding-agent-session-service.js");
const {
  createCodingAgentEvent,
  CODING_AGENT_EVENT_CHANNEL,
} = require("../../src/main/ai-engine/code-agent/coding-agent-events.js");

function setup(conversationId = null) {
  const bridge = new EventEmitter();
  const messages = ref([]);
  const session = ref("s");
  const { handleCodingAgentEvent } = useCodingAgentEvents({
    messages,
    currentCodingAgentSessionId: session,
    agentMessageByRequestId: ref({}),
    processedCodingAgentEventIds: new Set(),
    activeConversationId: ref(conversationId),
    isThinking: ref(true),
  });
  const received = [];
  new CodingAgentSessionService({
    bridge,
    useSessionCoreApprovalGate: false,
    mainWindow: {
      isDestroyed: () => false,
      webContents: {
        send(channel, event) {
          if (channel === CODING_AGENT_EVENT_CHANNEL) {
            received.push(
              handleCodingAgentEvent(JSON.parse(JSON.stringify(event))),
            );
          }
        },
      },
    },
  });
  const send = ({ type, ...data }, eventId, requestId = "request") => {
    bridge.emit(
      "message",
      createCodingAgentEvent(type, data, {
        eventId,
        requestId,
        sessionId: session.value,
        source: "cli-runtime",
      }),
    );
  };
  return { bridge, session, messages, send, received };
}

describe("Coding Agent bridge through main → renderer tool steps", () => {
  it("projects receipts and scoped MCP progress without appending a fake answer", async () => {
    const { message } = await import("ant-design-vue");
    const { bridge, messages, received } = setup();
    for (const [sequence, done] of [
      [1, false],
      [2, true],
      [3, false],
    ]) {
      bridge.emit("message", {
        type: "mcp_tool_progress",
        trace_id: "run",
        session_id: "s",
        sequence,
        call: 1,
        percent: 25,
        done,
        version: 1,
      });
    }
    bridge.emit("message", {
      type: "result",
      session_id: "s",
      subtype: "input_already_accepted",
      is_error: false,
    });
    bridge.emit("message", {
      type: "result",
      session_id: "s",
      subtype: "error_input_receipt",
      acceptance: "unknown",
      is_error: true,
    });
    await Promise.all(received);
    expect(message.loading).toHaveBeenCalledTimes(1);
    expect(message.destroy).toHaveBeenCalledTimes(1);
    expect(message.info).toHaveBeenCalledWith(
      expect.stringContaining("未再次执行"),
    );
    expect(message.warning).toHaveBeenCalledWith(
      expect.stringContaining("状态未知"),
    );
    expect(messages.value).toHaveLength(0);
  });
  it.each(replayOrders)(
    "persists a single reconciled call and can reopen it (%s)",
    async (order) => {
      const { messages, send, received } = setup("conv");
      let stored;
      const addMessage = vi.fn(async (_conversation, row) => {
        await Promise.resolve();
        stored = structuredClone(row);
        return { success: true };
      });
      const updateMessage = vi.fn(
        async ({ id, conversationId, expectedAgentRevision, metadata }) => {
          if (
            stored.id !== id ||
            conversationId !== "conv" ||
            expectedAgentRevision !== stored.metadata.codingAgent.revision
          ) {
            return { success: false };
          }
          stored.metadata = structuredClone(metadata);
          return { success: true };
        },
      );
      const previous = window.electronAPI;
      try {
        window.electronAPI = { conversation: { addMessage, updateMessage } };
        for (const [i, event] of replayToolEvents(order).entries()) {
          send(event, "id-" + i);
        }
        await Promise.all(received);
        const [saved] = restoreConversationMessages({
          success: true,
          data: [stored],
        });
        expect(saved.steps).toEqual(messages.value[0].steps);
        expect(saved.steps).toHaveLength(1);
        expect(saved.steps[0]).toMatchObject({
          status: "completed",
          params: { path: "a" },
          result: "A",
          startSequence: expect.any(Number),
          resultSequence: expect.any(Number),
        });
        expect(addMessage).toHaveBeenCalledTimes(1);
        expect(updateMessage).toHaveBeenCalledTimes(
          ["SFE", "EFS"].includes(order) ? 1 : 0,
        );
        messages.value = [saved];
        const [start, end] = replayToolEvents("SE");
        send(start, "duplicate");
        send({ ...start, tool_use_id: "unknown" }, "new");
        send({ ...end, result: "duplicate" }, "other");
        await Promise.all(received);
        expect(messages.value).toHaveLength(1);
        expect(messages.value[0].steps).toHaveLength(1);
        expect(messages.value[0].steps[0].result).toBe("A");
      } finally {
        window.electronAPI = previous;
      }
    },
  );

  it.each(["insert", "update"])(
    "reports %s failure without duplicating an assistant message",
    async (operation) => {
      const { messages, send, received } = setup("conv");
      const addMessage = vi.fn(async () => ({
        success: operation !== "insert",
      }));
      const updateMessage = vi.fn(async () => ({ success: false }));
      const previous = window.electronAPI;
      try {
        window.electronAPI = { conversation: { addMessage, updateMessage } };
        for (const [i, event] of replayToolEvents("SFEF").entries()) {
          send(event, "id-" + i);
        }
        await Promise.all(received);
        expect(messages.value[0].syncFailed).toBe(true);
        expect(messages.value[0].steps[0].result).toBe("A");
        expect(addMessage).toHaveBeenCalledTimes(1);
        expect(updateMessage).toHaveBeenCalledTimes(
          operation === "update" ? 1 : 0,
        );
      } finally {
        window.electronAPI = previous;
      }
    },
  );

  it.each([
    [{ error: "failed" }, "failed", "failed"],
    [
      { permission_decision: { decision: "deny" } },
      "failed",
      "Permission denied",
    ],
    [{ type: "tool-skipped", reason: "skipped" }, "interrupted", "skipped"],
    [{ result: false }, "completed", null],
    [{ result: 0 }, "completed", null],
  ])(
    "keeps outcome and status on late input (%o)",
    async (end, status, error) => {
      const { messages, send, received } = setup();
      for (const [i, event] of replayToolEvents("EFS", end).entries()) {
        send(event, "id-" + i);
      }
      await Promise.all(received);
      expect(messages.value[0].steps[0]).toMatchObject({
        status,
        params: { path: "a" },
        result: end.result ?? "A",
        error,
      });
    },
  );
  it.each([false, true])(
    "pairs same-name parallel calls, duplicates and reused IDs (reverse=%s)",
    async (reverse) => {
      const { session, messages, send, received } = setup();
      for (const id of ["s", "other"]) {
        session.value = id;
        for (const [i, event] of parallelToolEvents(reverse).entries()) {
          send(event, "event-" + i);
          send(event, "event-" + i);
          send(event, "replay-" + i);
        }
        send({ type: "response-complete", content: "done" }, "final");
        await Promise.all(received);
        send(parallelToolEvents(reverse)[2], "late-replay");
      }
      await Promise.all(received);
      expect(messages.value.map((m) => m.sessionId)).toEqual(["s", "other"]);
      for (const { steps } of messages.value) {
        expect(steps.map((s) => [s.params.path, s.result, s.status])).toEqual([
          ["a", "A", "completed"],
          ["b", "B", "completed"],
          ["c", null, "failed"],
          ["d", false, "completed"],
          ["e", 0, "completed"],
          ["f", null, "failed"],
          ["g", { error: "cancelled" }, "failed"],
        ]);
        expect(steps[2].error).toBe("read failed");
        expect(steps[5].error).toBe("Permission denied");
      }
    },
  );

  it("preserves ambiguous legacy evidence and leaves incomplete steps pending", async () => {
    const { messages, send, received } = setup();
    const start = { type: "tool-executing", tool: "read_file" };
    send(start, "a");
    send(start, "b");
    send(
      { type: "tool-result", tool: "read_file", result: "unbound" },
      "result",
    );
    send({ ...start, tool: "search" }, "c");
    send({ type: "response-complete" }, "final");
    await Promise.all(received);
    expect(messages.value[0].steps.map((s) => [s.result, s.status])).toEqual([
      [null, "pending"],
      [null, "pending"],
      ["unbound", "pending"],
      [null, "pending"],
    ]);
  });

  it("reconciles a call after the runtime disconnects without adding a new step", async () => {
    const { bridge, messages, send, received } = setup();
    const [start, , end] = parallelToolEvents();
    send(start, "start");
    bridge.emit("server-stopped", {});
    expect(messages.value[0].steps[0].status).toBe("interrupted");
    bridge.emit("server-ready", {});
    send(start, "replay");
    send(end, "end");
    await Promise.all(received);
    expect(messages.value[0].steps).toHaveLength(1);
    expect(messages.value[0].steps[0]).toMatchObject({
      status: "completed",
      result: "A",
    });
  });

  it("uses the interrupted request, not the control request or another turn", async () => {
    const { messages, send, received } = setup();
    const start = {
      type: "tool-executing",
      tool: "read_file",
      tool_use_id: "call",
    };
    send(start, "a", "a");
    send(start, "b", "b");
    send(
      { type: "session-interrupted", interruptedRequestId: "b" },
      "interrupt",
      "control",
    );
    send(
      { type: "tool-result", tool: "read_file", result: "A" },
      "result",
      "a",
    );
    await Promise.all(received);
    expect(messages.value.map((m) => [m.requestId, m.steps[0].status])).toEqual(
      [
        ["a", "completed"],
        ["b", "interrupted"],
      ],
    );
  });
});
