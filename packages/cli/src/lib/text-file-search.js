import { Worker } from "node:worker_threads";

function deadlinePage(progress) {
  return {
    ...progress,
    error: "Text search deadline exceeded; the full file was not searched",
    code: "ERR_TEXT_SEARCH_TIMEOUT",
    truncated: true,
    hasMore: true,
    hint: "Use a simpler literal query or continue from nextOffset. Do not treat partial results as a complete search.",
  };
}

/** Search an already-authorized text file with bounded memory/output/time. */
export function searchTextFile(file, options = {}, { maxPageBytes } = {}) {
  const {
    pattern,
    regex = false,
    caseSensitive = false,
    offset = 0,
    maxMatches = 20,
    contextChars = 150,
    timeout = 5000,
    encoding,
  } = options;
  // Only the host can assign a batch budget. The tool's public arguments
  // cannot override it. Include the path fields added by executeTool.
  const pageBudget =
    maxPageBytes === undefined
      ? null
      : {
          maxPageBytes,
          readPathBytes:
            typeof options.path === "string"
              ? Buffer.byteLength(JSON.stringify({ path: options.path })) - 1
              : 0,
          deadlineBytes: Buffer.byteLength(
            JSON.stringify(
              deadlinePage({
                matches: [],
                nextOffset: Number.MAX_SAFE_INTEGER,
                path: file,
              }),
            ),
          ),
        };
  if (typeof pattern !== "string" || !pattern) {
    return Promise.resolve({
      error: "A nonempty pattern is required for text search",
      code: "ERR_TEXT_SEARCH_OPTIONS",
      hint: "Supply the text you want to find as pattern. To inspect a known file without a search term, use read_file with path, offset, and limit.",
    });
  }
  if (!Number.isSafeInteger(contextChars) || contextChars < 0) {
    const corrected = Number.isSafeInteger(contextChars) ? 0 : 150;
    const received = Number.isFinite(contextChars)
      ? ` (received ${contextChars})`
      : "";
    return Promise.resolve({
      error: "Invalid text search options",
      code: "ERR_TEXT_SEARCH_OPTIONS",
      invalidOption: "contextChars",
      hint: `contextChars requires a nonnegative safe integer${received}. Retry with contextChars set to ${corrected}, or omit it for the default of 150.`,
      suggestedArguments: { contextChars: corrected },
    });
  }
  if (
    pattern.length > 2048 ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(maxMatches) ||
    maxMatches < 1 ||
    maxMatches > 100 ||
    !Number.isSafeInteger(timeout) ||
    timeout < 1 ||
    timeout > 30000 ||
    (encoding !== undefined && !["utf8", "utf16le"].includes(encoding))
  ) {
    return Promise.resolve({
      error: "Invalid text search options",
      code: "ERR_TEXT_SEARCH_OPTIONS",
      hint: "Use a nonempty pattern (at most 2048 characters), offset as a nonnegative integer character position (default 0), maxMatches 1..100 (default 20), nonnegative integer contextChars (default 150), timeout 1..30000 milliseconds (default 5000), and encoding utf8 or utf16le. Omit optional values to use defaults; do not pass null or numeric strings. For a directory use directory plus content_search:true instead of path.",
    });
  }
  return runSearchWorker(
    new URL("./text-file-search-worker.js", import.meta.url),
    {
      file,
      pattern,
      regex,
      caseSensitive,
      offset,
      maxMatches,
      contextChars,
      encoding,
      pageBudget,
    },
    options.hostResourceBudget,
    timeout,
    deadlinePage,
  );
}

function runSearchWorker(
  url,
  workerData,
  hostResourceBudget,
  timeout,
  onTimeout,
) {
  const { pattern, regex, offset } = workerData;
  let toolLease = null;
  if (hostResourceBudget) {
    try {
      toolLease = hostResourceBudget.admitTool({ kind: "text-search" });
    } catch (error) {
      return Promise.resolve({
        error: "Text search unavailable: host resource budget",
        code: "ERR_HOST_RESOURCE_BUDGET",
        reason: String(error?.budgetReason || "unavailable").slice(0, 128),
      });
    }
  }
  return new Promise((resolve) => {
    let worker;
    let timer;
    let settled = false;
    let progress = { matches: [], nextOffset: offset };
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (
        !result.error &&
        !regex &&
        result.matches?.length === 0 &&
        /[|^$]|\\[bdsw]|\.\*/i.test(pattern)
      ) {
        result = {
          ...result,
          hint: "No literal matches. This pattern contains regex syntax, but this search used literal matching. If alternation or regex was intended, set regex: true; otherwise search one exact symbol. Do not infer that the symbols are absent from this result.",
        };
      }
      clearTimeout(timer);
      Promise.resolve(worker?.terminate())
        .catch(() => {})
        .finally(() => {
          try {
            toolLease?.release();
          } finally {
            resolve(result);
          }
        });
    };
    try {
      worker = new Worker(url, {
        workerData,
        execArgv: [],
        resourceLimits: { maxOldGenerationSizeMb: 64 },
      });
      worker.on("message", (message) => {
        if (message.progress) progress = message.progress;
        else finish(message);
      });
      worker.on("error", (error) =>
        finish({ error: error.message, code: "ERR_TEXT_SEARCH" }),
      );
      worker.on("exit", () =>
        finish({
          error: "Text search worker stopped before completion",
          code: "ERR_TEXT_SEARCH",
        }),
      );
      timer = setTimeout(() => finish(onTimeout(progress)), timeout);
    } catch (error) {
      finish({ error: error.message, code: "ERR_TEXT_SEARCH" });
    }
  });
}

/** Only the caller supplies the authorized roots, page budget and deadline. */
export async function searchDirectoryContents(
  roots,
  args,
  { hostResourceBudget, maxPageBytes, timeout = 10000, denied = [] } = {},
) {
  const {
    pattern,
    regex = false,
    caseSensitive = false,
    offset = 0,
    maxMatches = 20,
  } = args;
  if (typeof pattern !== "string" || !pattern)
    return { error: "search_files requires a non-empty string pattern" };
  if (/[\r\n]/.test(pattern))
    return {
      error:
        "Directory content search requires a single-line pattern. Use path for multiline search in a file.",
    };
  if (
    pattern.length > 2048 ||
    typeof regex !== "boolean" ||
    typeof caseSensitive !== "boolean" ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(maxMatches) ||
    maxMatches < 1 ||
    maxMatches > 100
  )
    return {
      code: "ERR_TEXT_SEARCH_OPTIONS",
      error:
        "Use a pattern of at most 2048 characters, boolean regex and caseSensitive, a nonnegative integer offset, and maxMatches 1..100.",
    };
  const page = await runSearchWorker(
    new URL("./directory-content-search-worker.js", import.meta.url),
    {
      roots,
      denied,
      pattern,
      regex,
      caseSensitive,
      offset,
      maxMatches,
      maxPageBytes,
    },
    hostResourceBudget,
    timeout,
    (progress) => ({
      ...(progress.matches.length ? progress : { matches: [] }),
      failures: [...(progress.failures || []), { code: "ETIMEDOUT" }],
    }),
  );
  if (page.error) return page;
  if (page.failures?.some((f) => f.code === "ERR_TEXT_SEARCH_PAGE_BUDGET"))
    return {
      matches: [],
      code: "ERR_TEXT_SEARCH_PAGE_BUDGET",
      truncated: true,
      error:
        "A matching path exceeds the page budget. Retry this search separately or scope it to a narrower directory.",
    };
  if (page.failures?.length || page.undecodableFiles)
    return {
      ...page,
      error: "Search did not complete; returned hits may be partial",
      code: "ERR_SEARCH_INCOMPLETE",
      truncated: true,
      hint: page.undecodableFiles
        ? "Some candidate text files could not be decoded. Binary files are skipped. Continue with nextOffset if present. Retry a known file with path and explicit encoding (utf8 or utf16le). A partial search cannot establish absence."
        : "Narrow directory or use path for a known file. A partial search cannot establish absence.",
    };
  if (!page.matches.length)
    return {
      files: [],
      message: offset ? "No further matches" : "No matches found",
      hasMore: false,
      nextOffset: null,
      ...(page.hint ? { hint: page.hint } : {}),
    };
  return page;
}
