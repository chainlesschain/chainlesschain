import crypto from "node:crypto";
import path from "node:path";
import { getHomeDir } from "./paths.js";
import {
  mutateSecurityStore,
  readSecurityStore,
} from "./durable-security-store.js";
import { stableStringify } from "./hook-runtime-contract.js";

export const HOOK_AUDIT_STORE_SCHEMA =
  "chainlesschain.hook-runtime-audit-store/v1";
export const HOOK_AUDIT_RECORD_SCHEMA = "chainlesschain.hook-runtime-audit/v1";
export const DEFAULT_MAX_HOOK_AUDIT_RECORDS = 10000;

function sha256(label, value) {
  return crypto
    .createHash("sha256")
    .update(`${label}\0`, "utf8")
    .update(String(value), "utf8")
    .digest("hex");
}

function safeToken(value, max = 256) {
  if (value == null) return null;
  const text = String(value);
  return text.length <= max ? text : text.slice(0, max);
}

function digestToken(value) {
  if (value == null || value === "") return null;
  const text = String(value);
  return /^[a-f0-9]{64}$/iu.test(text)
    ? text.toLowerCase()
    : sha256("chainlesschain.hook-audit-token.v1", text);
}

export function hookInputSnapshot(input) {
  const hash = (value) => sha256("hook-input.v1", stableStringify(value));
  try {
    const fields = new Map(
      Object.entries(input ?? {}).map(([key, value]) => [key, hash(value)]),
    );
    return { hash: hash(input), fields };
  } catch {
    return { hash: null, fields: new Map() };
  }
}

export function hookChangeEvidence(before, after) {
  const keys = new Set([...before.fields.keys(), ...after.fields.keys()]);
  const changedFields = [...keys]
    .filter((k) => before.fields.get(k) !== after.fields.get(k))
    .map((k) =>
      [
        "command",
        "path",
        "file_path",
        "url",
        "content",
        "args",
        "tool_input",
        "tool_name",
        "input",
        "prompt",
        "model",
        "permissionMode",
      ].includes(k)
        ? k
        : "[other]",
    );
  return {
    inputHash: before.hash,
    outputHash: after.hash,
    changedFields: [...new Set(changedFields)].sort(),
  };
}

function normalizeRecord(record = {}) {
  const normalized = {
    schema: HOOK_AUDIT_RECORD_SCHEMA,
    timestamp: safeToken(record.timestamp || new Date().toISOString(), 64),
    phase: safeToken(record.phase, 32),
    ...(record.sessionId && record.phase === "hook-result"
      ? {
          sessionDigest: sha256("hook-session.v1", record.sessionId),
          inputHash: digestToken(record.inputHash),
          outputHash: digestToken(record.outputHash),
          changedFields: record.changedFields ?? [],
          exitCode: Number.isInteger(record.exitCode) ? record.exitCode : null,
          timeout: record.timeout === true,
        }
      : {}),
    event: safeToken(record.event, 96),
    eventId: digestToken(record.eventId),
    executionId: digestToken(record.executionId),
    hookId: digestToken(record.hookId),
    hookDigest: digestToken(record.hookDigest),
    sourceKind: safeToken(record.sourceKind, 32),
    sourceDigest: digestToken(record.sourceDigest),
    trustStatus: safeToken(record.trustStatus, 64),
    priority: Number.isFinite(Number(record.priority))
      ? Number(record.priority)
      : null,
    executionMode: safeToken(record.executionMode, 32),
    status: safeToken(record.status, 32),
    decision: safeToken(record.decision, 32),
    durationMs: Number.isFinite(Number(record.durationMs))
      ? Math.max(0, Math.floor(Number(record.durationMs)))
      : null,
    errorCode: safeToken(record.errorCode, 96),
  };
  if (record.phase === "no-hooks") {
    normalized.firstTimestamp = safeToken(
      record.firstTimestamp || normalized.timestamp,
      64,
    );
    normalized.occurrences = Math.max(
      1,
      Math.min(
        Number.MAX_SAFE_INTEGER,
        Number.isSafeInteger(Number(record.occurrences))
          ? Number(record.occurrences)
          : 1,
      ),
    );
    normalized.eventDigest = digestToken(record.eventDigest || record.eventId);
  }
  return normalized;
}

function hashRecord(prevHash, record) {
  return sha256(
    "chainlesschain.hook-audit-chain.v1",
    `${prevHash || "genesis"}\n${stableStringify(record)}`,
  );
}

function extendNoHookEventDigest(current, eventId) {
  return sha256(
    "chainlesschain.hook-audit-no-hooks.v1",
    `${current || "genesis"}\n${eventId || "unknown"}`,
  );
}

function validateStore(store) {
  if (Object.keys(store).length === 0) {
    return {
      schema: HOOK_AUDIT_STORE_SCHEMA,
      anchorHash: null,
      headHash: null,
      records: [],
    };
  }
  if (
    store.schema !== HOOK_AUDIT_STORE_SCHEMA ||
    !Array.isArray(store.records) ||
    (store.anchorHash != null && typeof store.anchorHash !== "string") ||
    (store.headHash != null && typeof store.headHash !== "string")
  ) {
    const error = new Error("Hook audit store has an invalid schema");
    error.code = "CC_HOOK_AUDIT_STORE_INVALID";
    throw error;
  }
  return store;
}

export class HookAuditStore {
  constructor({ filePath, maxRecords, now } = {}) {
    this.filePath =
      filePath ||
      process.env.CC_HOOK_AUDIT_FILE ||
      path.join(getHomeDir(), "audit", "hook-runtime-v1.json");
    this.maxRecords = Math.max(
      100,
      Math.min(100000, Number(maxRecords) || DEFAULT_MAX_HOOK_AUDIT_RECORDS),
    );
    this.now = typeof now === "function" ? now : () => new Date().toISOString();
  }

  append(record) {
    let normalized = normalizeRecord({
      ...record,
      timestamp: record?.timestamp || this.now(),
    });
    if (normalized.phase === "no-hooks") {
      normalized = {
        ...normalized,
        eventDigest: extendNoHookEventDigest(null, normalized.eventId),
      };
    }
    return mutateSecurityStore(this.filePath, "Hook runtime audit", (draft) => {
      const store = validateStore(draft);
      if (Object.keys(draft).length === 0) Object.assign(draft, store);
      const last = draft.records.at(-1);
      if (
        normalized.phase === "no-hooks" &&
        last?.record?.phase === "no-hooks" &&
        last.record.event === normalized.event &&
        last.record.status === normalized.status &&
        last.record.decision === normalized.decision
      ) {
        const coalesced = {
          ...normalized,
          firstTimestamp:
            last.record.firstTimestamp ||
            last.record.timestamp ||
            normalized.timestamp,
          occurrences: Math.min(
            Number.MAX_SAFE_INTEGER,
            Math.max(1, Number(last.record.occurrences) || 1) + 1,
          ),
          eventDigest: extendNoHookEventDigest(
            last.record.eventDigest,
            normalized.eventId,
          ),
        };
        const hash = hashRecord(last.prevHash || null, coalesced);
        draft.records[draft.records.length - 1] = {
          record: coalesced,
          prevHash: last.prevHash || null,
          hash,
        };
        draft.headHash = hash;
        return Object.freeze({
          ...coalesced,
          prevHash: last.prevHash || null,
          hash,
        });
      }
      const prevHash = draft.headHash || draft.anchorHash || null;
      const hash = hashRecord(prevHash, normalized);
      draft.records.push({ record: normalized, prevHash, hash });
      draft.headHash = hash;
      if (draft.records.length > this.maxRecords) {
        const removeCount = draft.records.length - this.maxRecords;
        const removed = draft.records.splice(0, removeCount);
        draft.anchorHash =
          removed[removed.length - 1]?.hash || draft.anchorHash;
      }
      return Object.freeze({ ...normalized, prevHash, hash });
    });
  }

  list({ limit = 100 } = {}) {
    const store = validateStore(
      readSecurityStore(this.filePath, "Hook runtime audit"),
    );
    return store.records.slice(-Math.max(0, Number(limit) || 0));
  }

  trace(sessionId, { page = 1, eventId } = {}) {
    if (
      typeof sessionId !== "string" ||
      !sessionId.trim() ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 999999
    )
      throw new Error("Invalid trace session or page");
    if (
      eventId !== undefined &&
      (typeof eventId !== "string" || !eventId.trim())
    )
      throw new Error("Invalid event");
    const store = validateStore(
      readSecurityStore(this.filePath, "Hook runtime audit"),
    );
    if (!this.#verifySnapshot(store).ok)
      throw new Error("Hook audit integrity check failed");
    const sessionDigest = sha256("hook-session.v1", sessionId);
    const id = digestToken(eventId);
    const rows = store.records
      .map((e) => e.record)
      .filter(
        (r) =>
          r.phase === "hook-result" &&
          r.sessionDigest === sessionDigest &&
          (!id || r.eventId === id),
      );
    if (id && !rows.length)
      throw new Error("No recorded event for this session");
    const items = rows.slice((page - 1) * 20, page * 20).map((r) => ({
      eventId: r.eventId,
      hookId: r.hookId,
      hookVersion: r.hookDigest,
      event: r.event,
      inputHash: r.inputHash,
      outputHash: r.outputHash,
      changedFields: r.changedFields,
      status: r.timeout ? "timeout" : (r.status ?? "unknown"),
      decision: r.decision,
      durationMs: r.durationMs,
      exitCode: r.exitCode,
      timeout: r.timeout,
    }));
    return {
      schema: "hook.trace.v1",
      dryRun: true,
      executed: false,
      page,
      total: rows.length,
      nextPage: rows.length > page * 20 ? page + 1 : null,
      items,
    };
  }

  verify() {
    return this.#verifySnapshot(
      validateStore(readSecurityStore(this.filePath, "Hook runtime audit")),
    );
  }

  #verifySnapshot(store) {
    let prev = store.anchorHash || null;
    for (let index = 0; index < store.records.length; index += 1) {
      const entry = store.records[index];
      if (!entry || entry.prevHash !== prev) {
        return { ok: false, length: store.records.length, brokenAt: index };
      }
      const expected = hashRecord(prev, entry.record);
      if (entry.hash !== expected) {
        return { ok: false, length: store.records.length, brokenAt: index };
      }
      prev = entry.hash;
    }
    return {
      ok: prev === (store.headHash || store.anchorHash || null),
      length: store.records.length,
      brokenAt:
        prev === (store.headHash || store.anchorHash || null)
          ? -1
          : store.records.length,
      headHash: store.headHash || null,
    };
  }
}

let defaultStore;
export function getDefaultHookAuditStore() {
  if (!defaultStore) defaultStore = new HookAuditStore();
  return defaultStore;
}

export function _resetDefaultHookAuditStore() {
  defaultStore = undefined;
}
