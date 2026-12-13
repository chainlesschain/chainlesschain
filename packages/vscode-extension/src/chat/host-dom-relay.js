"use strict";

const crypto = require("crypto");

const HOST_DOM_COMMAND = "chainlesschain.internal.hostDomCommand";
const HOST_DOM_DRIVER_COMMAND = "chainlesschainTests.runHostJourney";
const HOST_DOM_TOKEN_PATTERN = /^[a-f0-9]{64}$/u;
const HOST_DOM_ACTIONS = new Set([
  "snapshot",
  "send",
  "click",
  "editDraft",
  "switchTab",
  "setMode",
  "streamProfile",
  "attachImage",
  "removeAttachment",
]);
const HOST_DOM_CLICK_TARGETS = new Set([
  "planApprove",
  "stop",
  "steer",
  "latestApprovalApprove",
  "newTab",
]);

function normalizeHostDomToken(value) {
  return typeof value === "string" && HOST_DOM_TOKEN_PATTERN.test(value)
    ? value
    : null;
}

function hostDomTokensEqual(expected, actual) {
  const left = normalizeHostDomToken(expected);
  const right = normalizeHostDomToken(actual);
  if (!left || !right) return false;
  return crypto.timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

function validateHostDomRequest(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("host DOM request must be an object");
  }
  if (!HOST_DOM_ACTIONS.has(value.action)) {
    throw new TypeError(`unsupported host DOM action: ${String(value.action)}`);
  }
  if (value.action === "send" || value.action === "editDraft") {
    if (typeof value.text !== "string" || value.text.length > 512) {
      throw new TypeError(
        "host DOM send text must be a string of at most 512 characters",
      );
    }
    return { action: value.action, text: value.text };
  }
  if (value.action === "switchTab") {
    if (
      typeof value.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/u.test(value.id)
    )
      throw new TypeError("Invalid host DOM tab ID");
    return { action: "switchTab", id: value.id };
  }
  if (value.action === "setMode") {
    if (!["default", "acceptEdits", "bypassPermissions"].includes(value.mode))
      throw new TypeError("Unsupported host permission mode");
    return { action: "setMode", mode: value.mode };
  }
  if (value.action === "streamProfile") {
    if (![10_000, 100_000, 200_000].includes(value.chars))
      throw new TypeError("Unsupported streaming profile size");
    return { action: value.action, chars: value.chars };
  }
  if (value.action === "attachImage") {
    if (
      !["png", "gif", "malformed", "unsupported", "oversized"].includes(
        value.fixture,
      ) ||
      !["paste", "drop"].includes(value.via)
    )
      throw new TypeError("Unsupported host image fixture or event");
    return { action: value.action, fixture: value.fixture, via: value.via };
  }
  if (value.action === "removeAttachment") {
    if (!Number.isInteger(value.index) || value.index < 0 || value.index > 3)
      throw new TypeError("Invalid host attachment index");
    return { action: value.action, index: value.index };
  }
  if (value.action === "click") {
    if (!HOST_DOM_CLICK_TARGETS.has(value.target)) {
      throw new TypeError(
        `unsupported host DOM click target: ${String(value.target)}`,
      );
    }
    return { action: "click", target: value.target };
  }
  return { action: "snapshot" };
}

module.exports = {
  HOST_DOM_COMMAND,
  HOST_DOM_DRIVER_COMMAND,
  normalizeHostDomToken,
  hostDomTokensEqual,
  validateHostDomRequest,
};
