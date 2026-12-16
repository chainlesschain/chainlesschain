import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useChatStore } from "../../src/stores/chat.js";
import { useWsStore } from "../../src/stores/ws.js";

let chat, ws, socket;
class Socket {
  static CONNECTING = 0;
  static OPEN = 1;
  readyState = 0;
  sent = [];
  constructor() {
    socket = this;
  }
  open() {
    this.readyState = 1;
    this.onopen();
  }
  close() {
    this.readyState = 3;
    this.onclose();
  }
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  emit(type, requestId, payload = {}, sessionId = "s") {
    this.onmessage({
      data: JSON.stringify({ type, sessionId, requestId, payload }),
    });
  }
}

async function resume(sessionId = "s", payload = {}) {
  await vi.advanceTimersByTimeAsync(0);
  const frame = socket.sent.findLast(
    (f) => f.type === "session-resume" && f.sessionId === sessionId,
  );
  expect(frame).toBeDefined();
  socket.emit(
    "session.resumed",
    frame.id,
    { history: [], ...payload },
    sessionId,
  );
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", Socket);
  setActivePinia(createPinia());
  ws = useWsStore();
  chat = useChatStore();
  ws.connect();
  socket.open();
  const first = chat.switchSession("s");
  await resume();
  await first;
});

afterEach(() => {
  ws.disconnect();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("session delivery over the panel socket", () => {
  it.each(["closed", "throws"])(
    "retains an unsent draft if transport %s",
    async (failure) => {
      if (failure === "closed") socket.close();
      else
        socket.send = () => {
          throw new Error("send failed");
        };
      await chat.submitUserInput("s", "draft");
      expect(chat.messages.s).toEqual([]);
      expect(chat.drafts.s.text).toBe("draft");
      expect(chat.delivery.s.status).toBe("unsent");
      expect(chat.getIsLoading("s")).toBe(false);
      expect(chat.streaming.s.active).toBe(false);
    },
  );

  it.each([true, false])(
    "looks up a disconnected turn without replay, matched=%s",
    async (match) => {
      await chat.submitUserInput("s", "same");
      const request = socket.sent.at(-1);
      expect(chat.delivery.s.status).toBe("pending");
      await chat.submitUserInput("s", "same");
      expect(
        socket.sent.filter((f) => f.type === "session-message"),
      ).toHaveLength(1);
      chat.setDraft("s", "new edit");
      socket.close();
      expect(chat.getIsLoading("s")).toBe(false);
      await vi.advanceTimersByTimeAsync(1000);
      socket.open();
      await resume("s", {
        history: [{ role: "user", content: "same" }],
        stateSnapshot: {
          lastAcceptedRequestId: match ? request.id : "other",
          run: { status: "idle" },
        },
      });
      expect(socket.sent.map((f) => f.type)).toEqual(["session-resume"]);
      expect(chat.delivery.s.status).toBe(match ? "delivered" : "unknown");
      expect(chat.drafts.s.text).toBe("new edit");
      expect(chat.messages.s.filter((m) => m.role === "user")).toHaveLength(1);
      if (!match) {
        chat.reviewDelivery("s");
        expect(chat.drafts.s.text).toBe("new edit");
      }
    },
  );

  it("archives interrupted content and ignores an old delta and final in a new turn", async () => {
    await chat.submitUserInput("s", "first");
    const first = socket.sent.at(-1).id;
    socket.emit("assistant.delta", first, { token: "OLD-" });
    socket.emit("error", first, { message: "interrupted" });
    expect(chat.messages.s.at(-2)).toMatchObject({
      interrupted: true,
      content: "OLD-",
    });
    expect(chat.messages.s.at(-1)).toMatchObject({ role: "system" });
    await chat.submitUserInput("s", "second");
    const second = socket.sent.at(-1).id;
    expect(second).not.toBe(first);
    socket.emit("assistant.delta", second, { token: "NEW" });
    socket.emit("assistant.delta", first, { token: "late" });
    socket.emit("assistant.final", first, { content: "late final" });
    expect(chat.streaming.s).toMatchObject({ active: true, content: "NEW" });
    socket.emit("assistant.final", second, { content: "NEW" });
    socket.emit("assistant.final", second, { content: "duplicate" });
    expect(chat.messages.s.at(-1).content).toBe("NEW");
  });

  it("keeps sessions separate, including untagged legacy replies", async () => {
    await chat.submitUserInput("s", "start");
    const id = socket.sent.at(-1).id;
    chat.setDraft("s", "first draft");
    const second = chat.switchSession("t");
    await resume("t");
    await second;
    await chat.submitUserInput("t", "other");
    socket.emit("assistant.delta", id, { token: "wrong" }, "t");
    socket.emit("response-token", null, { token: "right" }, "t");
    socket.emit("assistant.final", id, { content: "answer" });
    expect(chat.streaming.t.content).toBe("right");
    expect(chat.drafts.s.text).toBe("first draft");
    expect(chat.currentSessionId).toBe("t");
  });

  it("resumes a matching active turn, accepting only its final response", async () => {
    await chat.submitUserInput("s", "hello");
    const requestId = socket.sent.at(-1).id;
    socket.close();
    await vi.advanceTimersByTimeAsync(1000);
    socket.open();
    await resume("s", {
      history: [{ role: "user", content: "hello" }],
      stateSnapshot: {
        lastAcceptedRequestId: requestId,
        run: { status: "running", requestId },
      },
    });
    expect(chat.delivery.s.status).toBe("delivered");
    expect(chat.getIsLoading("s")).toBe(true);
    socket.emit("assistant.final", "other", { content: "wrong" });
    expect(chat.getIsLoading("s")).toBe(true);
    socket.emit("assistant.final", requestId, { content: "right" });
    expect(chat.getIsLoading("s")).toBe(false);
    expect(chat.messages.s.map((row) => row.content)).toEqual([
      "hello",
      "right",
    ]);
  });

  it("keeps a newer draft while an older intent is being checked", async () => {
    chat.setContextMode("project");
    chat.setIntentEnabled(true);
    chat.setDraft("s", "first");
    const pending = chat.submitUserInput("s", "first");
    const check = socket.sent.at(-1);
    chat.setDraft("s", "newer");
    socket.emit("chat.intent.understand-stream.result", check.id, {
      result: { success: false },
    });
    await pending;
    expect(chat.drafts.s.text).toBe("newer");
    expect(socket.sent.at(-1)).toMatchObject({
      type: "session-message",
      content: "first",
    });
  });

  it("allows manual draft restoration after ambiguous history and never overwrites edits", async () => {
    chat.setDraft("s", "original");
    await chat.submitUserInput("s", "original");
    socket.close();
    await vi.advanceTimersByTimeAsync(1000);
    socket.open();
    await resume("s", { history: [{ role: "user", content: "original" }] });
    chat.setDraft("s", "replacement");
    chat.reviewDelivery("s", true);
    expect(chat.drafts.s.text).toBe("replacement");
    expect(chat.delivery.s.status).toBe("unknown");
    chat.setDraft("s", "");
    chat.reviewDelivery("s", true);
    expect(chat.drafts.s.text).toBe("original");
    expect(socket.sent.map((f) => f.type)).toEqual(["session-resume"]);
  });

  it("handles a legacy envelope event ID independently from the message request ID", async () => {
    await chat.submitUserInput("s", "first");
    socket.onmessage({
      data: JSON.stringify({
        type: "assistant.final",
        sessionId: "s",
        requestId: null,
        id: "event1",
        eventId: "event1",
        payload: { content: "legacy" },
      }),
    });
    expect(chat.messages.s.at(-1).content).toBe("legacy");
    expect(chat.getIsLoading("s")).toBe(false);
  });
});

const approval = {
  questionType: "confirm",
  question: "Approve read?",
  approval: {
    tool: "read_file",
    requestedPermissions: [{ capability: "tool:read_file", scope: "demo.txt" }],
  },
  binding: "ab_" + "a".repeat(32),
};

describe("session-answer receipts", () => {
  it.each([true, false])(
    "keeps the exact approval binding and awaits one verdict, approved=%s",
    async (approved) => {
      socket.emit("question", "q", approval);
      await chat.answerQuestion("s", "yes");
      expect(socket.sent.at(-1).type).not.toBe("session-answer");
      const answer = { kind: approved ? "acceptOnce" : "decline" };
      const ack = chat.answerQuestion("s", answer);
      await chat.answerQuestion("s", answer);
      expect(
        socket.sent.filter((f) => f.type === "session-answer"),
      ).toHaveLength(1);
      const frame = socket.sent.at(-1);
      expect(frame).toMatchObject({
        requestId: "q",
        binding: approval.binding,
        answer,
      });
      expect(frame.id).not.toBe("q");
      expect(chat.pendingQuestion.s.status).toBe("sending");
      socket.emit("command.response", frame.id, {
        success: true,
        settled: true,
        approved,
      });
      await ack;
      expect(chat.pendingQuestion.s).toBeUndefined();
      expect(chat.answerStatus.s).toBe(approved ? "approved" : "denied");
    },
  );

  it("treats a binding rejection as denied even if the answer was settled", async () => {
    socket.emit("question", "q", approval);
    const ack = chat.answerQuestion("s", { kind: "acceptOnce" });
    socket.emit("command.response", socket.sent.at(-1).id, {
      settled: true,
      reason: "binding_mismatch_denied",
    });
    await ack;
    expect(chat.answerStatus.s).toBe("denied");
  });

  it("retains ordinary object bindings and does not clear a newer question", async () => {
    const binding = { turnId: "first" };
    socket.emit("question", "old", { binding });
    const ack = chat.answerQuestion("s", "yes");
    const frame = socket.sent.at(-1);
    expect(frame.binding).toEqual(binding);
    socket.emit("question", "new");
    socket.emit("command.response", frame.id, { success: true, settled: true });
    await ack;
    expect(chat.pendingQuestion.s.requestId).toBe("new");
  });

  it("does not reopen an expired approval and refreshes state", async () => {
    socket.emit("question", "expired", approval);
    const ack = chat.answerQuestion("s", { kind: "acceptOnce" });
    socket.emit("command.response", socket.sent.at(-1).id, {
      success: false,
      settled: false,
      reason: "not_pending",
    });
    await resume();
    await ack;
    expect(chat.answerStatus.s).toBe("expired");
    await chat.answerQuestion("s", { kind: "acceptOnce" });
    expect(socket.sent.filter((f) => f.type === "session-answer")).toHaveLength(
      1,
    );
  });

  it("preserves unanswered questions offline and does not auto-replay a timed-out answer", async () => {
    socket.emit("question", "t", { question: "Colour?" });
    const ack = chat.answerQuestion("s", "blue");
    await vi.advanceTimersByTimeAsync(16000);
    await ack;
    expect(chat.pendingQuestion.s).toMatchObject({
      requestId: "t",
      status: "unknown",
    });
    socket.emit("question", "u", { question: "More?" });
    socket.close();
    await chat.answerQuestion("s", "yes");
    expect(chat.pendingQuestion.s.requestId).toBe("u");
    expect(socket.sent.filter((f) => f.type === "session-answer")).toHaveLength(
      1,
    );
  });

  it("does not mistake a legacy receipt or mismatched session for an approval", async () => {
    socket.emit("question", "q", approval);
    const ack = chat.answerQuestion("s", { kind: "acceptOnce" });
    const frame = socket.sent.at(-1);
    socket.emit(
      "command.response",
      frame.id,
      { settled: true, approved: true },
      "other",
    );
    socket.emit("command.response", "q", { settled: true, approved: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(chat.pendingQuestion.s.status).toBe("sending");
    socket.emit("command.response", frame.id, { success: true, settled: true });
    await ack;
    expect(chat.answerStatus.s).toBe("unverified");
  });

  it("blocks stale UI callbacks, incomplete approvals and duplicate question frames", async () => {
    socket.emit("question", "incomplete", { ...approval, binding: undefined });
    await chat.answerQuestion("s", { kind: "acceptOnce" });
    expect(chat.pendingQuestion.s.status).toBe("invalid");
    socket.emit("question", "new", approval);
    await chat.answerQuestion("s", { kind: "acceptOnce" }, "incomplete");
    expect(socket.sent.at(-1).type).not.toBe("session-answer");
    const ack = chat.answerQuestion("s", { kind: "decline" }, "new");
    socket.emit("command.response", socket.sent.at(-1).id, {
      settled: true,
      approved: false,
    });
    await ack;
    socket.emit("question", "new", approval);
    expect(chat.pendingQuestion.s).toBeUndefined();
  });

  it("keeps an ordinary question editable after a synchronous transport failure", async () => {
    const binding = {
      sessionId: "s",
      turnId: "turn",
      toolUseId: "tool",
      sequence: 1,
    };
    socket.emit("question_request", "q", { question: "Colour?", binding });
    chat.pendingQuestion.s.draft = "green";
    const send = socket.send;
    socket.send = () => {
      throw new Error("closed");
    };
    await chat.answerQuestion("s", "green");
    expect(chat.pendingQuestion.s).toMatchObject({
      status: "unsent",
      draft: "green",
    });
    socket.send = send;
    const ack = chat.answerQuestion("s", "green");
    const frame = socket.sent.at(-1);
    expect(frame).toMatchObject({ answer: "green", binding });
    socket.emit("command.response", frame.id, { success: true, settled: true });
    await ack;
    expect(chat.answerStatus.s).toBe("answered");
  });

  it("requires review after a disconnect while answering and does not resubmit", async () => {
    socket.emit("question", "q", approval);
    const ack = chat.answerQuestion("s", { kind: "acceptOnce" });
    socket.close();
    await ack;
    expect(chat.pendingQuestion.s.status).toBe("unknown");
    await vi.advanceTimersByTimeAsync(1000);
    socket.open();
    await resume("s", { stateSnapshot: { pendingApproval: null } });
    expect(chat.answerStatus.s).toBe("unknown");
    expect(chat.pendingQuestion.s).toBeUndefined();
    expect(socket.sent.map((f) => f.type)).toEqual(["session-resume"]);
  });
});
