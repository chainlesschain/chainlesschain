import { parse } from "acorn";
import { canProjectHostToolExcerpt } from "./tool-result-preview.js";

/**
 * A cut source container is not safe evidence. Recover its complete top-level
 * statements from the very same read snapshot, with explicit range metadata.
 * This does not exempt source from either projection or provider sanitization.
 */
export function recoverCompleteSourceRead(
  page,
  source,
  args,
  maxChars,
  serializedLength = (value) => JSON.stringify(value).length,
) {
  if (
    typeof page?.content !== "string" ||
    typeof page.fileVersion !== "string" ||
    !/\.(?:[cm]?js)$/iu.test(page.path || "") ||
    args.hashed === true ||
    !page.range ||
    !page.readSpan ||
    source.length > 512 * 1024 ||
    canProjectHostToolExcerpt(page.content, "read_file")
  )
    return page;

  let program;
  let tokens = 0;
  let insideToken = false;
  const from = page.readSpan.start;
  try {
    program = parse(source, {
      ecmaVersion: "latest",
      sourceType: "module",
      allowReturnOutsideFunction: true,
      onToken({ start, end }) {
        if (++tokens > 32768)
          throw new RangeError("Source recovery token bound");
        if (start < from && from < end) insideToken = true;
      },
      onComment(_block, _text, start, end) {
        if (start < from && from < end) insideToken = true;
      },
    });
  } catch {
    // Malformed or oversized source retains the ordinary omission boundary.
    return page;
  }
  const statements = program.body.filter(
    (node) => node.start < page.readSpan.end && node.end > page.readSpan.start,
  );
  if (!statements.length) return page;
  const start = Math.min(
    page.readSpan.start,
    source.lastIndexOf("\n", statements[0].start - 1) + 1,
  );
  const followingNewline = source.indexOf("\n", statements.at(-1).end);
  const end = Math.max(
    page.readSpan.end,
    followingNewline < 0 ? source.length : followingNewline + 1,
  );
  const content = source.slice(start, end);
  if (content !== page.content) {
    const recovered = surroundingStatements(
      page,
      source,
      args,
      start,
      end,
      content,
    );
    // Keep the same headroom for the guard, telemetry and delivery envelope.
    if (
      serializedLength(recovered) <= Math.max(0, maxChars - 2048) &&
      canProjectHostToolExcerpt(content, "read_file")
    )
      return recovered;
  }

  // Try bounded statement boundaries. Never project separate lines from a
  // rejected container or cut a literal/comment.
  if (insideToken || (from && source[from - 1] !== "\n")) return page;
  let boundaries = statements.slice(-12).reverse();
  let enclosingStart = start;
  if (statements.length === 1 && content !== page.content) {
    // A single large function or callback may span many pages. Only split it
    // after validating the whole enclosing statement from this file version.
    const nested = blockBoundaries(statements[0], from, page.readSpan.end);
    if (nested.length && canProjectHostToolExcerpt(content, "read_file")) {
      enclosingStart = Math.min(from, nested[0].start);
      // Also try the first child when a page starts inside that statement.
      boundaries =
        nested.length > 12
          ? [...nested.slice(-11).reverse(), nested[0]]
          : nested.reverse();
    }
  }
  for (const node of boundaries) {
    const cut = source.indexOf("\n", node.end) + 1;
    if (!cut || cut >= page.readSpan.end || source.slice(node.end, cut).trim())
      continue;
    const prefix = source.slice(from, cut);
    const lines = (prefix.match(/\n/gu) || []).length;
    if (lines < 2) break;
    // For a read beginning inside an earlier statement also validate the
    // enclosing source, so a hidden fragment cannot become its own evidence.
    if (
      !canProjectHostToolExcerpt(prefix, "read_file") ||
      (enclosingStart < from &&
        !canProjectHostToolExcerpt(
          source.slice(enclosingStart, cut),
          "read_file",
        ))
    )
      continue;
    const endLine = page.range.startLine + lines - 1;
    return {
      ...page,
      content: prefix,
      truncated: true,
      size: page.size ?? page.content.length,
      range: { ...page.range, endLine },
      readSpan: { ...page.readSpan, end: cut },
      nextRead: {
        path: args.path,
        offset: endLine + 1,
        limit: page.nextRead?.limit ?? args.limit ?? 2000,
        ...(args.raw === true ? { raw: true } : {}),
      },
      hint: "Only a complete source prefix was returned. Continue with nextRead at the first unseen line.",
    };
  }
  return page;
}

function blockBoundaries(statement, from, end) {
  const call = statement.expression;
  const fn =
    call?.type === "CallExpression" ? call.arguments.at(-1) : statement;
  if (
    ![
      "FunctionDeclaration",
      "FunctionExpression",
      "ArrowFunctionExpression",
    ].includes(fn?.type) ||
    fn.body.type !== "BlockStatement"
  )
    return [];
  return fn.body.body.filter((node) => node.end > from && node.end < end);
}

function surroundingStatements(page, source, args, start, end, content) {
  const startLine = 1 + (source.slice(0, start).match(/\n/gu) || []).length;
  const endLine =
    startLine +
    (content.match(/\n/gu) || []).length -
    (content.endsWith("\n") ? 1 : 0);
  const recovered = {
    ...page,
    content,
    range: { startLine, endLine, totalLines: page.range.totalLines },
    readSpan: { start, end, total: source.length },
    sourceRecovery: {
      action: "complete-source-container",
      fileVersion: page.fileVersion,
      requestedRange: { ...page.range },
      requestedSpan: { ...page.readSpan },
      note: "The requested excerpt cut a source container. These complete surrounding statements come from the same file version; the range and readSpan describe the content actually returned.",
    },
  };
  delete recovered.truncated;
  delete recovered.size;
  delete recovered.nextRead;
  delete recovered.hint;
  if (end < source.length) {
    recovered.nextRead = { ...args, offset: endLine + 1, column: 1 };
    recovered.hint = "Continue with nextRead only if more source is needed.";
  }
  return recovered;
}
