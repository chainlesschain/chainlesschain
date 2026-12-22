import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useChatStore } from "../../src/stores/chat.js";
import { useWsStore } from "../../src/stores/ws.js";
import {
  parallelToolEvents,
  replayOrders,
  replayToolEvents,
} from "../fixtures/parallel-tool-events.mjs";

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
  it.each(replayOrders)("settles a reordered call once (%s)", async (order) => {
    await chat.submitUserInput("s", "read");
    const id = socket.sent.at(-1).id;
    const count = socket.sent.length;
    for (const { type, ...payload } of replayToolEvents(order))
      socket.emit(type, id, payload);
    const tools = chat.messages.s.filter((row) => row.role === "tool");
    expect(tools).toHaveLength(1);
    expect(tools[0]).toMatchObject({
      status: "done",
      input: { path: "a" },
      result: "A",
    });
    expect(tools[0].unpaired).toBeFalsy();
    expect(chat.getIsLoading("s")).toBe(false);
    expect(socket.sent).toHaveLength(count);
  });

  it.each([
    [{ error: "failed" }, "failed", "failed"],
    [
      { permission_decision: { decision: "deny" } },
      "failed",
      "Permission denied",
    ],
    [{ type: "tool-skipped", reason: "skipped" }, "interrupted", "skipped"],
    [{ result: false }, "done", null],
    [{ result: 0 }, "done", null],
  ])(
    "keeps the original result on late input (%o)",
    async (end, status, error) => {
      await chat.submitUserInput("s", "read");
      const id = socket.sent.at(-1).id;
      for (const { type, ...payload } of replayToolEvents("EFS", end))
        socket.emit(type, id, payload);
      expect(chat.messages.s[1]).toMatchObject({
        status,
        input: { path: "a" },
        result: end.result ?? "A",
        error,
      });
    },
  );

  it("limits late results to missing evidence on an exact call, leaving a newer turn alone", async () => {
    await chat.submitUserInput("s", "read");
    const id = socket.sent.at(-1).id;
    const [start, end, final] = replayToolEvents("SEF");
    const emit = ({ type, ...payload }) => socket.emit(type, id, payload);
    emit(start);
    emit(final);
    await chat.submitUserInput("s", "next");
    const next = socket.sent.at(-1).id;
    emit({ ...start, tool_use_id: "new" });
    emit({ ...end, tool_use_id: "new" });
    emit({ ...end, tool_use_id: undefined });
    emit({ ...end, turn_id: undefined });
    emit({ ...end, turn_id: "t2" });
    emit({ ...end, tool: "different" });
    expect(chat.messages.s[1].status).toBe("pending");
    emit(end);
    emit({ ...end, result: "replayed" });
    expect(chat.messages.s.filter((r) => r.role === "tool")).toHaveLength(1);
    expect(chat.messages.s[1]).toMatchObject({ status: "done", result: "A" });
    expect(chat.delivery.s).toMatchObject({
      requestId: next,
      status: "pending",
    });
    expect(chat.getIsLoading("s")).toBe(true);
    expect(
      socket.sent.filter((f) => f.type === "session-message"),
    ).toHaveLength(2);
  });

  it.each([false, true])(
    "settles each call once, including failures and falsy outputs (reverse=%s)",
    async (reverse) => {
      await chat.submitUserInput("s", "read");
      const id = socket.sent.at(-1).id;
      for (const [index, { type, ...payload }] of parallelToolEvents(
        reverse,
      ).entries()) {
        const frame = {
          type:
            type === "tool-executing"
              ? "tool.call.started"
              : "tool.call.completed",
          eventId: "evt-" + index,
          requestId: id,
          sessionId: "s",
          payload,
        };
        for (const duplicate of [
          frame,
          frame,
          { ...frame, eventId: "replay-" + index },
        ]) {
          socket.onmessage({ data: JSON.stringify(duplicate) });
        }
      }
      socket.emit("assistant.final", id, { content: "done" });
      const tools = chat.messages.s.filter((r) => r.role === "tool");
      expect(tools.map((r) => [r.input.path, r.status, r.result])).toEqual([
        ["a", "done", "A"],
        ["b", "done", "B"],
        ["c", "failed", null],
        ["d", "done", false],
        ["e", "done", 0],
        ["f", "failed", null],
        ["g", "failed", { error: "cancelled" }],
      ]);
      expect(tools[2].error).toBe("read failed");
      expect(tools[5].error).toBe("Permission denied");
    },
  );

  it("keeps ambiguous legacy results separate and leaves unfinished calls unconfirmed", async () => {
    await chat.submitUserInput("s", "read");
    const id = socket.sent.at(-1).id;
    for (const path of ["a", "b"])
      socket.emit("tool-executing", id, { tool: "read_file", args: { path } });
    socket.emit("tool-result", id, { tool: "read_file", result: "A" });
    socket.emit("tool-result", id, { tool: "read_file", result: "B" });
    socket.emit("tool-executing", id, { tool: "search" });
    socket.emit("assistant.final", id, { content: "done" });
    expect(
      chat.messages.s
        .filter((r) => r.role === "tool")
        .map((r) => [r.status, r.result]),
    ).toEqual([
      ["pending", undefined],
      ["pending", undefined],
      ["pending", "A"],
      ["pending", "B"],
      ["pending", undefined],
    ]);
  });

  it("resumes an interrupted call without restarting it or consuming another turn's result", async () => {
    await chat.submitUserInput("s", "read");
    const id = socket.sent.at(-1).id;
    const call = { tool: "read_file", turn_id: "t1", tool_use_id: "read" };
    socket.emit("tool.call.started", id, call);
    socket.close();
    expect(chat.messages.s.at(-1).status).toBe("interrupted");
    await vi.advanceTimersByTimeAsync(1000);
    socket.open();
    await resume("s", {
      stateSnapshot: {
        lastAcceptedRequestId: id,
        run: { status: "running", requestId: id },
      },
    });
    socket.emit("tool.call.started", id, call);
    socket.emit("tool.call.started", id, { ...call, turn_id: "t2" });
    socket.emit("tool.call.completed", id, {
      ...call,
      turn_id: "t2",
      result: 2,
    });
    socket.emit("tool.call.completed", id, { ...call, result: 1 });
    expect(
      chat.messages.s.filter((r) => r.role === "tool").map((r) => r.result),
    ).toEqual([1, 2]);
    expect(socket.sent.map((f) => f.type)).toEqual(["session-resume"]);
  });

  it("retains observed calls once if the reply completes during a disconnect", async () => {
    await chat.submitUserInput("s", "read");
    const id = socket.sent.at(-1).id;
    const call = { tool: "read_file", turn_id: "t1", tool_use_id: "read" };
    socket.emit("tool.call.started", id, call);
    socket.emit("tool.call.completed", id, { ...call, result: "ok" });
    socket.emit("tool.call.started", id, {
      ...call,
      tool_use_id: "outstanding",
    });
    socket.close();
    await vi.advanceTimersByTimeAsync(1000);
    socket.open();
    await resume("s", {
      history: [
        { role: "user", content: "read" },
        { role: "assistant", content: "done" },
      ],
      stateSnapshot: {
        lastAcceptedRequestId: id,
        run: { status: "completed", requestId: id },
      },
    });
    socket.emit("tool.call.completed", id, { ...call, result: "duplicate" });
    expect(chat.messages.s.map((row) => row.role)).toEqual([
      "user",
      "tool",
      "tool",
      "assistant",
    ]);
    expect(chat.messages.s[1]).toMatchObject({ result: "ok", status: "done" });
    expect(chat.messages.s[2].status).toBe("interrupted");
    expect(socket.sent.map((f) => f.type)).toEqual(["session-resume"]);
  });

  it("keeps reused tool and frame IDs separate between active sessions", async () => {
    await chat.submitUserInput("s", "read");
    const first = socket.sent.at(-1).id;
    const other = chat.switchSession("t");
    await resume("t");
    await other;
    await chat.submitUserInput("t", "read");
    const second = socket.sent.at(-1).id;
    const call = { tool: "read_file", turn_id: "t1", tool_use_id: "shared" };
    for (const [sessionId, requestId] of [
      ["s", first],
      ["t", second],
    ]) {
      for (const type of ["tool.call.started", "tool.call.completed"]) {
        socket.onmessage({
          data: JSON.stringify({
            sessionId,
            requestId,
            type,
            eventId: type,
            payload: { ...call, result: sessionId },
          }),
        });
      }
    }
    expect(chat.messages.s.at(-1).result).toBe("s");
    expect(chat.messages.t.at(-1).result).toBe("t");
  });

  it("marks open calls interrupted by the session control response", async () => {
    await chat.submitUserInput("s", "read");
    const requestId = socket.sent.at(-1).id;
    socket.emit("tool.call.started", requestId, { tool: "read_file" });
    socket.emit("session.interrupted", "control", {
      interruptedRequestId: requestId,
    });
    expect(chat.messages.s.at(-1).status).toBe("interrupted");
    expect(chat.getIsLoading("s")).toBe(false);
  });

  it.each(["SESSION_NOT_FOUND", "REVIEW_BLOCKING", "BUSY"])(
    "restores the rejected submission and rolls back only its optimistic row on %s",
    async (code) => {
      await chat.submitUserInput("s", "repeat");
      socket.emit("assistant.final", socket.sent.at(-1).id, { content: "ok" });
      chat.setDraft("s", "repeat");
      await chat.submitUserInput("s", "repeat");
      const id = socket.sent.at(-1).id;
      socket.emit("error", id, { code, message: "not accepted" });
      expect(chat.delivery.s).toMatchObject({
        status: "unsent",
        requestId: id,
        content: "repeat",
      });
      expect(chat.drafts.s.text).toBe("repeat");
      expect(chat.messages.s.map((row) => row.role)).toEqual([
        "user",
        "assistant",
        "system",
      ]);
      expect(chat.messages.s.at(-1).content).toContain("not accepted");
      expect(chat.getIsLoading("s")).toBe(false);
    },
  );

  it.each(["newer", ""])(
    "protects newer edits after a rejection, draft=%j",
    async (text) => {
      chat.setDraft("s", "first");
      await chat.submitUserInput("s", "first");
      const id = socket.sent.at(-1).id;
      chat.setDraft("s", text);
      socket.emit("error", id, { code: "BUSY" });
      expect(chat.drafts.s.text).toBe(text);
      expect(chat.delivery.s).toMatchObject({
        status: "unsent",
        content: "first",
      });
    },
  );

  it.each(["CHAT_ERROR", "MESSAGE_FAILED"])(
    "retains acceptance on execution failure %s",
    async (code) => {
      chat.setDraft("s", "sent");
      await chat.submitUserInput("s", "sent");
      const id = socket.sent.at(-1).id;
      socket.emit("error", "another", { code: "BUSY" });
      expect(chat.delivery.s.status).toBe("pending");
      socket.emit("error", id, { code });
      expect(chat.delivery.s.status).toBe("delivered");
      expect(chat.drafts.s.text).toBe("");
      expect(chat.messages.s.map((row) => row.role)).toEqual([
        "user",
        "system",
      ]);
    },
  );

  it("requires a successful manual refresh after a failed resume, keeping previous receipts", async () => {
    await chat.submitUserInput("s", "sent");
    socket.emit("assistant.final", socket.sent.at(-1).id, { content: "done" });
    socket.close();
    await vi.advanceTimersByTimeAsync(1000);
    socket.open();
    await vi.advanceTimersByTimeAsync(0);
    const frame = socket.sent.at(-1);
    expect(frame.type).toBe("session-resume");
    socket.emit("error", frame.id, { code: "SESSION_RESUME_FAILED" });
    await vi.advanceTimersByTimeAsync(0);
    expect(chat.delivery.s.status).toBe("delivered");
    expect(chat.unavailable.s).toBe(true);
    chat.setDraft("s", "next");
    expect(await chat.submitUserInput("s", "next")).toBe(false);
    expect(await chat.sendMessage("s", "direct")).toBe(false);
    expect(chat.drafts.s.text).toBe("next");
    expect(socket.sent.map((f) => f.type)).toEqual(["session-resume"]);
    const refreshing = chat.refreshSession("s");
    await resume();
    await refreshing;
    expect(chat.unavailable.s).toBeFalsy();
    expect(await chat.submitUserInput("s", "next")).toBe(true);
    expect(socket.sent.map((f) => f.type)).toEqual([
      "session-resume",
      "session-resume",
      "session-message",
    ]);
  });

  it.each(["error", "assistant.final"])(
    "keeps a matching interrupted fragment through resume until %s",
    async (type) => {
      await chat.submitUserInput("s", "hello");
      const requestId = socket.sent.at(-1).id;
      socket.emit("assistant.delta", requestId, { token: "partial" });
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
      expect(chat.messages.s.at(-1)).toMatchObject({
        interrupted: true,
        content: "partial",
        requestId,
      });
      socket.emit("assistant.final", "unrelated", { content: "ignore" });
      socket.emit(type, requestId, {
        code: "CHAT_ERROR",
        message: "failed",
        content: "partial completed",
      });
      const replies = chat.messages.s.filter((row) => row.role === "assistant");
      expect(replies).toHaveLength(1);
      if (type === "error") {
        expect(replies[0]).toMatchObject({
          interrupted: true,
          content: "partial",
        });
        expect(chat.messages.s.at(-1).content).toContain("failed");
      } else {
        expect(replies[0].content).toBe("partial completed");
        expect(replies[0].interrupted).toBeFalsy();
      }
    },
  );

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
  it("does not expose invalid permission entries to the renderer or send a decision", async () => {
    socket.emit("question", "invalid", {
      ...approval,
      approval: { tool: "read_file", requestedPermissions: [null] },
    });
    expect(chat.pendingQuestion.s.status).toBe("invalid");
    expect(
      chat.pendingQuestion.s.approval.requestedPermissions,
    ).toBeUndefined();
    await chat.answerQuestion("s", { kind: "acceptOnce" });
    expect(socket.sent.some((frame) => frame.type === "session-answer")).toBe(
      false,
    );
  });

  it("leaves explicitly deferred questions open after a terminal response", async () => {
    await chat.submitUserInput("s", "first");
    const first = socket.sent.at(-1).id;
    socket.emit("question_request", "q", {
      question: "Later?",
      mode: "deferred",
      blocking: false,
    });
    socket.emit("assistant.final", first, { content: "done" });
    expect(chat.pendingQuestion.s).toMatchObject({
      requestId: "q",
      status: "ready",
    });
  });

  it.each(["assistant.final", "error"])(
    "expires only an unanswered question belonging to the turn that ends with %s",
    async (type) => {
      await chat.submitUserInput("s", "first");
      const first = socket.sent.at(-1).id;
      socket.emit("question", "q", approval);
      socket.emit(type, first, { content: "ended", message: "ended" });
      expect(chat.pendingQuestion.s).toBeUndefined();
      expect(chat.answerStatus.s).toBe("expired");
      expect(await chat.submitUserInput("s", "next")).toBe(true);
      socket.emit("question", "new", approval);
      socket.emit("assistant.final", first, { content: "late" });
      expect(chat.pendingQuestion.s).toMatchObject({
        requestId: "new",
        status: "ready",
      });
    },
  );

  it("keeps the in-flight approval until its own receipt even if the turn ends first", async () => {
    await chat.submitUserInput("s", "first");
    const first = socket.sent.at(-1).id;
    socket.emit("question", "q", approval);
    const ack = chat.answerQuestion("s", { kind: "acceptOnce" });
    const frame = socket.sent.at(-1);
    socket.emit("assistant.final", first, { content: "ended" });
    expect(chat.pendingQuestion.s.status).toBe("sending");
    socket.emit("command.response", frame.id, {
      success: true,
      settled: true,
      approved: false,
    });
    await ack;
    expect(chat.answerStatus.s).toBe("denied");
    expect(chat.getIsLoading("s")).toBe(false);
  });

  it("keeps pending questions for manual review on a transport interruption", async () => {
    await chat.submitUserInput("s", "first");
    socket.emit("question", "q", approval);
    socket.close();
    expect(chat.pendingQuestion.s).toMatchObject({
      requestId: "q",
      status: "unknown",
    });
    expect(chat.answerStatus.s).toBeUndefined();
  });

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
