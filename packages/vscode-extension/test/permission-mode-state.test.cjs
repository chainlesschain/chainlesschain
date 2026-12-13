"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  acceptModeAcknowledgement,
} = require("../src/chat/permission-mode-state");
const { createModeStatusBar } = require("../src/ui/status-bar");

function pendingConversation() {
  return {
    sessionId: "session-current",
    modeRequestId: "request-current",
    mode: "auto",
    effectiveMode: "default",
    modeStatus: "pending",
    policyRevision: "a".repeat(16),
    modeError: "awaiting acknowledgement",
  };
}

function acknowledgement(sessionId) {
  return {
    session_id: sessionId,
    permission_mode_state: {
      correlation_id: "request-current",
      requested: "auto",
      effective: "auto",
      policy_revision: "b".repeat(16),
    },
  };
}

test("rejects a foreign-session ACK even when request and mode match", () => {
  const conv = pendingConversation();
  const before = { ...conv };

  assert.equal(
    acceptModeAcknowledgement(conv, acknowledgement("session-foreign")),
    false,
  );
  assert.deepEqual(conv, before);
});

test("accepts the same ACK when it belongs to the current session", () => {
  const conv = pendingConversation();

  assert.equal(
    acceptModeAcknowledgement(conv, acknowledgement("session-current")),
    true,
  );
  assert.equal(conv.effectiveMode, "auto");
  assert.equal(conv.modeStatus, "effective");
  assert.equal(conv.policyRevision, "b".repeat(16));
  assert.equal(conv.modeError, "");
});

test("status bar distinguishes the requested and confirmed policies", () => {
  const statusBar = createModeStatusBar({
    StatusBarAlignment: { Right: 2 },
    window: { createStatusBarItem: () => ({ show() {} }) },
    l10n: { t: (value, arg) => value.replace("{0}", arg) },
  });
  const labels = {
    default: /\) approvals$/,
    plan: /plan mode/,
    auto: /automatic approvals/,
    dontAsk: /approvals without prompts/,
  };
  for (const [effective, label] of Object.entries(labels)) {
    statusBar.render({
      requested: "acceptEdits",
      effective,
      status: "effective",
      policyRevision: "a".repeat(16),
    });
    assert.match(statusBar.item.text, label);
    assert.match(statusBar.item.tooltip, /Requested: acceptEdits/);
    assert.ok(statusBar.item.tooltip.includes(`Effective: ${effective}`));
  }
  statusBar.render({
    requested: "plan",
    effective: "default",
    status: "pending",
  });
  assert.match(statusBar.item.tooltip, /Last confirmed: default/);
});
