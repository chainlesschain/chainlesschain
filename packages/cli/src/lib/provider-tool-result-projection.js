import { RETAINED_READ_EXCERPTS_HEADER } from "./retained-context-preview.js";

const READ_TOOLS = new Set(["read_file", "search_files", "list_dir"]);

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

export function projectProviderToolResults(messages) {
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
    let changed = false;
    for (const field of ["meta", "metadata"]) {
      const metadata = telemetry[field];
      if (!metadata || JSON.stringify(metadata.args) !== JSON.stringify(args))
        continue;
      delete metadata.args;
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
  }
  return projected;
}
