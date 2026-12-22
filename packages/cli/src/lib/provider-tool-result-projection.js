import { createHash } from "node:crypto";
import { RETAINED_READ_EXCERPTS_HEADER } from "./retained-context-preview.js";

const READ_TOOLS = new Set(["read_file", "search_files", "list_dir"]);
const recordedReads = new WeakMap();
const MAX_TRACKED_CALLS = 256;
const NULL_TELEMETRY_FIELDS = [
  "provider",
  "model",
  "strategy",
  "variant",
  "savedTokens",
  "originalTokens",
  "compressedTokens",
  "ratio",
  "toolName",
];

function readDigest(call, content) {
  const fn = call?.function;
  if (
    call?.type !== "function" ||
    !READ_TOOLS.has(fn?.name) ||
    typeof fn.arguments !== "string" ||
    typeof content !== "string"
  )
    return null;
  return createHash("sha256")
    .update(JSON.stringify([call.id, fn.name, fn.arguments, content]))
    .digest("hex");
}

// Only the host that dispatched a built-in read can attest its serialized
// result. Keep fingerprints per run. Resumed or edited history has no proof.
export function createReadTelemetryProjection() {
  const index = new Map();
  const tracker = Object.freeze({
    record(call, content) {
      const id = call?.id;
      if (typeof id !== "string" || !id || id.length > 256) return;
      // Clear any older binding at dispatch, including denied and external
      // calls that never reach the built-in result serializer.
      if (content === null) {
        index.delete(id);
        return;
      }
      if (index.has(id)) {
        index.set(id, null);
        return;
      }
      const digest = readDigest(call, content);
      if (!digest) return;
      if (index.size >= MAX_TRACKED_CALLS)
        index.delete(index.keys().next().value);
      index.set(id, digest);
    },
  });
  recordedReads.set(tracker, index);
  return tracker;
}

function uniqueReadDigests(messages, tracker) {
  const index = recordedReads.get(tracker);
  if (!index?.size) return;
  const eligible = new Map(index);
  const calls = new Set();
  const results = new Set();
  function observe(seen, id) {
    if (!eligible.get(id)) return;
    if (seen.has(id)) eligible.delete(id);
    seen.add(id);
  }
  for (const message of messages) {
    if (message?.role === "assistant" && Array.isArray(message.tool_calls)) {
      for (const call of message.tool_calls) observe(calls, call?.id);
    } else if (message?.role === "tool") observe(results, message.tool_call_id);
  }
  return eligible;
}

// Earlier tool messages can disappear during context planning. Elide only an
// excerpt already present in this same result, with its original provenance.
function deduplicatePageHint(hint, page) {
  if (
    typeof hint !== "string" ||
    !hint.startsWith(RETAINED_READ_EXCERPTS_HEADER) ||
    typeof page.path !== "string" ||
    typeof page.fileVersion !== "string" ||
    typeof page.content !== "string" ||
    page.contentOmitted
  )
    return hint;
  let entries;
  try {
    entries = JSON.parse(hint.slice(RETAINED_READ_EXCERPTS_HEADER.length));
  } catch {
    return hint;
  }
  if (!Array.isArray(entries)) return hint;
  let changed = false;
  const retained = entries.map((entry) => {
    if (
      entry?.path !== page.path ||
      entry.fileVersion !== page.fileVersion ||
      !Array.isArray(entry.excerpts)
    )
      return entry;
    const excerpts = entry.excerpts.filter((excerpt) => {
      if (
        !excerpt ||
        excerpt.contentOmitted ||
        typeof excerpt.content !== "string" ||
        !excerpt.content ||
        Object.keys(excerpt).some(
          (key) => !["range", "content", "contentTruncated"].includes(key),
        ) ||
        JSON.stringify(excerpt.range) !== JSON.stringify(page.range)
      )
        return true;
      return !(
        excerpt.content === page.content ||
        (excerpt.contentTruncated === true &&
          page.content.startsWith(excerpt.content))
      );
    });
    if (excerpts.length === entry.excerpts.length) return entry;
    changed = true;
    return { ...entry, excerpts };
  });
  return changed
    ? RETAINED_READ_EXCERPTS_HEADER + JSON.stringify(retained)
    : hint;
}

export function projectProviderToolResults(messages, tracker, readProof) {
  const digests = uniqueReadDigests(messages, tracker);
  let calls = [];
  let projected = messages;
  for (const [index, message] of messages.entries()) {
    if (message?.role !== "tool") {
      calls =
        message?.role === "assistant" && Array.isArray(message.tool_calls)
          ? message.tool_calls
          : [];
      continue;
    }
    if (
      typeof message.tool_call_id !== "string" ||
      typeof message.content !== "string"
    )
      continue;
    const matches = calls.filter((call) => call?.id === message.tool_call_id);
    if (matches.length !== 1) continue;
    const fn = matches[0].function;
    if (!READ_TOOLS.has(fn?.name) || typeof fn.arguments !== "string") continue;
    let value, args;
    try {
      value = JSON.parse(message.content);
      args = JSON.parse(fn.arguments);
    } catch {
      continue;
    }
    const telemetry = value?.toolTelemetryRecord;
    if (
      message.is_error === true ||
      value?.error ||
      value?.is_error === true ||
      !args ||
      typeof args !== "object" ||
      Array.isArray(args) ||
      telemetry?.kind !== "tool-execution" ||
      telemetry.source !== "runtime" ||
      telemetry.status !== "completed"
    )
      continue;
    const recorded = digests?.get(message.tool_call_id);
    const expectedArgs = JSON.stringify(args);
    const repeated = ["meta", "metadata"].filter(
      (key) => JSON.stringify(telemetry[key]?.args) === expectedArgs,
    );
    let changed = false;
    const trustedRead =
      recorded &&
      value.success !== false &&
      recorded === readDigest(matches[0], message.content);
    if (
      trustedRead &&
      (telemetry.toolName === null || telemetry.toolName === fn.name) &&
      repeated.length === 2 &&
      JSON.stringify(value) === message.content
    ) {
      for (const field of NULL_TELEMETRY_FIELDS) {
        if (telemetry[field] !== null) continue;
        delete telemetry[field];
        changed = true;
      }
    }
    for (const field of repeated) {
      delete telemetry[field].args;
      changed = true;
    }
    if (fn.name === "read_file" && Array.isArray(value.retainedReadContext)) {
      value.retainedReadContext = value.retainedReadContext.map((hint) => {
        const result = deduplicatePageHint(hint, value);
        if (result !== hint) changed = true;
        return result;
      });
    }
    if (changed) {
      if (projected === messages) projected = messages.slice();
      projected[index] = { ...message, content: JSON.stringify(value) };
    }
    if (readProof && trustedRead && fn.name === "read_file") {
      readProof.set(
        message.tool_call_id,
        readDigest(matches[0], projected[index].content),
      );
    }
  }
  return projected;
}

// Run only AFTER selection: an earlier page may have been evicted. Keep the
// canonical transcript, tool pairs, newest content, navigation and outcomes
// intact. A page from another turn or an unproven call breaks the chain.
export function foldSelectedReadPages(messages, proof) {
  if (!proof?.size) return messages;
  const pages = new Map();
  const versions = new Map();
  const duplicates = [];
  let calls = [];
  for (const [i, message] of messages.entries()) {
    if (message.role === "assistant") {
      calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
      continue;
    }
    if (message.role !== "tool") {
      calls = [];
      pages.clear();
      versions.clear();
      continue;
    }
    const call = calls.find((entry) => entry?.id === message.tool_call_id);
    if (
      !call ||
      call.function?.name !== "read_file" ||
      message.is_error ||
      !proof.has(call.id) ||
      proof.get(call.id) !== readDigest(call, message.content)
    ) {
      pages.clear();
      continue;
    }
    const page = JSON.parse(message.content);
    if (
      !page.path ||
      !page.fileVersion ||
      page.subtreeInstructions?.length ||
      page.contentOmitted ||
      typeof page.content !== "string"
    ) {
      pages.clear();
      continue;
    }
    if (versions.has(page.path) && versions.get(page.path) !== page.fileVersion)
      pages.clear();
    versions.set(page.path, page.fileVersion);
    if (page.content.length < 512) continue;
    const key = JSON.stringify([
      page.path,
      page.fileVersion,
      page.range,
      page.readSpan,
      page.encoding,
      page.hashed,
      page.content,
    ]);
    const group = pages.get(key) || {};
    if (group.last) duplicates.push({ ...group.last, group });
    group.last = { index: i, page, id: call.id };
    pages.set(key, group);
  }
  if (!duplicates.length) return messages;
  const result = messages.slice();
  for (const { index, page, group } of duplicates) {
    result[index] = {
      ...messages[index],
      content: JSON.stringify({
        ...page,
        content: undefined,
        contentOmitted: true,
        samePageToolCallId: group.last.id,
      }),
    };
  }
  return result;
}
