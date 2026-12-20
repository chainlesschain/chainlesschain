import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { useCodingAgentEvents } from "../../src/renderer/pages/useCodingAgentEvents.js";
import { parallelToolEvents } from "../../../packages/web-panel/__tests__/fixtures/parallel-tool-events.mjs";

vi.mock("ant-design-vue", () => ({
  message: { warning: vi.fn(), error: vi.fn() },
}));
vi.mock("@/utils/logger", () => ({ createLogger: () => ({ error: vi.fn() }) }));
const {
  CodingAgentSessionService,
} = require("../../src/main/ai-engine/code-agent/coding-agent-session-service.js");
const {
  createCodingAgentEvent,
  CODING_AGENT_EVENT_CHANNEL,
} = require("../../src/main/ai-engine/code-agent/coding-agent-events.js");

function setup() {
  const bridge = new EventEmitter();
  const messages = ref([]);
  const session = ref("s");
  const { handleCodingAgentEvent } = useCodingAgentEvents({
    messages,
    currentCodingAgentSessionId: session,
    agentMessageByRequestId: ref({}),
    processedCodingAgentEventIds: new Set(),
    activeConversationId: ref(null),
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
