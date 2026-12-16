import { reactive, watch } from "vue";

// Drafts and outstanding submissions live in this tab. Never restore an
// approval from storage or resend an operation as a side effect of reconnect.
export function createChatDelivery(
  ws,
  { getMessages, streaming, currentSessionId, setSessionLoading },
) {
  const drafts = reactive(Object.create(null));
  const delivery = reactive(Object.create(null));
  const pendingQuestion = reactive(Object.create(null));
  const answerStatus = reactive(Object.create(null));
  const refreshing = reactive(Object.create(null));
  const active = new Map();
  const disconnected = new Set();
  const opened = new Set();
  const detached = new Set();
  const seenQuestions = new Map();

  function setDraft(id, text) {
    if (!id) return;
    drafts[id] = { text, version: (drafts[id]?.version ?? 0) + 1 };
  }

  function clearDraft(id, version) {
    if (drafts[id]?.version === version) setDraft(id, "");
  }

  function reviewDelivery(id, restore = false) {
    const entry = delivery[id];
    if (
      !entry ||
      refreshing[id] ||
      !["unknown", "unsent"].includes(entry.status)
    )
      return;
    if (restore) {
      if (drafts[id]?.text) return;
      setDraft(id, entry.content);
    }
    delete delivery[id];
  }

  function start(id, content, version) {
    if (
      active.has(id) ||
      refreshing[id] ||
      ["unknown", "unavailable"].includes(delivery[id]?.status) ||
      pendingQuestion[id]
    )
      return false;
    let requestId;
    try {
      requestId = ws.sendSessionMessage(id, content);
    } catch {
      delivery[id] = { status: "unsent", content, version };
      if (!drafts[id] || (drafts[id].version === version && !drafts[id].text))
        setDraft(id, content);
      return false;
    }
    opened.add(id);
    active.set(id, requestId);
    delete answerStatus[id];
    delivery[id] = { status: "pending", requestId, content, version };
    getMessages(id).push({
      role: "user",
      content,
      requestId,
      timestamp: Date.now(),
    });
    clearDraft(id, version);
    streaming[id] = { content: "", active: true };
    setSessionLoading(id, true);
    return true;
  }

  function finish(id, interrupted = false) {
    const partial = streaming[id]?.content;
    if (interrupted && partial) {
      getMessages(id).push({
        role: "assistant",
        content: partial,
        interrupted: true,
        timestamp: Date.now(),
      });
    }
    active.delete(id);
    streaming[id] = { content: "", active: false };
    setSessionLoading(id, false);
  }

  function acceptEvent(id, requestId, type) {
    // An untagged legacy stream can own the single active turn only.
    if (requestId && requestId !== active.get(id)) return false;
    if (!active.has(id)) return !requestId && type.startsWith("tool-");
    if (delivery[id]?.status === "pending") delivery[id].status = "delivered";
    return true;
  }

  async function refreshSession(id) {
    if (!id || refreshing[id]) return;
    refreshing[id] = true;
    try {
      await ws.resumeSession(id);
      opened.add(id);
      detached.delete(id);
      disconnected.delete(id);
    } catch {
      disconnected.add(id);
      if (pendingQuestion[id]) pendingQuestion[id].status = "unknown";
      if (!delivery[id]) delivery[id] = { status: "unavailable" };
    } finally {
      refreshing[id] = false;
    }
  }

  function reconcile(id, snapshot) {
    const entry = delivery[id];
    if (entry?.status === "unavailable") delete delivery[id];
    if (
      entry?.requestId &&
      snapshot?.lastAcceptedRequestId === entry.requestId
    ) {
      entry.status =
        snapshot.run?.status === "interrupted" ? "interrupted" : "delivered";
      if (
        snapshot.run?.status === "running" &&
        snapshot.run.requestId === entry.requestId
      ) {
        active.set(id, entry.requestId);
        setSessionLoading(id, true);
      } else if (active.get(id) === entry.requestId) {
        finish(id, true);
      }
    }
    const question = pendingQuestion[id];
    if (!question || !["unknown", "expired"].includes(question.status)) return;
    // A transport interruption may have eliminated the original resolver.
    // A historical approval record alone cannot authorize a fresh answer.
    if (
      question.status === "expired" ||
      (question.approval &&
        snapshot &&
        snapshot.pendingApproval?.requestId !== question.requestId)
    ) {
      answerStatus[id] = question.status === "expired" ? "expired" : "unknown";
      delete pendingQuestion[id];
    }
  }

  watch(
    () => ws.status,
    (status) => {
      if (status === "disconnected") {
        for (const id of opened) detached.add(id);
        if (currentSessionId.value) disconnected.add(currentSessionId.value);
        for (const id of active.keys()) {
          disconnected.add(id);
          delivery[id].status =
            delivery[id].status === "pending" ? "unknown" : "interrupted";
          finish(id, true);
        }
        for (const [id, question] of Object.entries(pendingQuestion)) {
          disconnected.add(id);
          question.status = "unknown";
        }
      } else if (status === "connected") {
        for (const id of disconnected) void refreshSession(id);
      }
    },
    { flush: "sync" },
  );

  function receiveQuestion(id, frame) {
    const requestId = frame.requestId || frame.id;
    if (!requestId) return;
    if (!seenQuestions.has(id)) seenQuestions.set(id, new Set());
    const seen = seenQuestions.get(id);
    if (seen.has(requestId)) return;
    seen.add(requestId);
    const approval = frame.approval;
    const isApproval =
      Boolean(approval) ||
      typeof frame.binding === "string" ||
      frame.type === "approval.requested";
    const validApproval =
      approval &&
      typeof approval.tool === "string" &&
      approval.tool.trim() &&
      typeof frame.binding === "string" &&
      /^ab_[a-f0-9]{32}$/.test(frame.binding) &&
      Array.isArray(approval.requestedPermissions) &&
      approval.requestedPermissions.length > 0 &&
      approval.requestedPermissions.every(
        (p) =>
          typeof p?.capability === "string" &&
          p.capability.trim() &&
          typeof p.scope === "string" &&
          p.scope.trim(),
      );
    pendingQuestion[id] = {
      requestId,
      question: frame.question || frame.message || "",
      choices: Array.isArray(frame.choices || frame.options)
        ? (frame.choices || frame.options).filter((x) => x != null)
        : [],
      approval: isApproval ? approval || {} : null,
      binding: frame.binding ?? null,
      status: isApproval && !validApproval ? "invalid" : "ready",
      draft: "",
    };
    delete answerStatus[id];
    setSessionLoading(id, false);
  }

  async function answerQuestion(id, answer, expectedRequestId) {
    const question = pendingQuestion[id];
    if (
      !question ||
      (expectedRequestId && question.requestId !== expectedRequestId) ||
      !["ready", "unsent"].includes(question.status)
    )
      return;
    if (question.approval) {
      if (!["acceptOnce", "decline"].includes(answer?.kind)) return;
      answer = { kind: answer.kind };
    }
    question.status = "sending";
    let response;
    try {
      response = await ws.answerQuestion(
        id,
        question.requestId,
        answer,
        question.binding,
      );
    } catch (error) {
      if (pendingQuestion[id] === question)
        question.status = error?.code === "NOT_SENT" ? "unsent" : "unknown";
      return;
    }
    if (pendingQuestion[id] !== question) return;
    if (response?.reason === "not_pending") {
      question.status = "expired";
      answerStatus[id] = "expired";
      await refreshSession(id);
      return;
    }
    if (response?.settled !== true || response.success === false) {
      question.status = response?.settled === false ? "rejected" : "unknown";
      return;
    }
    if (!question.approval) answerStatus[id] = "answered";
    else if (
      response.approved === false ||
      response.reason === "binding_mismatch_denied"
    )
      answerStatus[id] = "denied";
    else
      answerStatus[id] = response.approved === true ? "approved" : "unverified";
    delete pendingQuestion[id];
    setSessionLoading(id, active.has(id));
  }

  function reviewQuestion(id, requestId) {
    const question = pendingQuestion[id];
    if (
      question?.requestId !== requestId ||
      refreshing[id] ||
      !["unknown", "rejected", "expired", "invalid"].includes(question?.status)
    )
      return;
    answerStatus[id] = question.status;
    delete pendingQuestion[id];
    setSessionLoading(id, active.has(id));
  }

  function forget(id) {
    active.delete(id);
    disconnected.delete(id);
    opened.delete(id);
    detached.delete(id);
    seenQuestions.delete(id);
    for (const state of [
      delivery,
      pendingQuestion,
      answerStatus,
      drafts,
      refreshing,
    ])
      delete state[id];
  }

  return {
    drafts,
    delivery,
    refreshing,
    pendingQuestion,
    answerStatus,
    setDraft,
    clearDraft,
    start,
    finish,
    acceptEvent,
    receiveQuestion,
    answerQuestion,
    refreshSession,
    reconcile,
    reviewDelivery,
    reviewQuestion,
    forget,
    needsResume: (id) => detached.has(id),
  };
}
