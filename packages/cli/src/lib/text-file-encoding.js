import { createHash } from "node:crypto";

// A stable metadata fingerprint, not a content digest or access grant.
// Raw millisecond timestamps look like payment-card numbers during provider
// redaction. Keep the version opaque and avoid long decimal runs entirely.
export function textFileVersion(stat) {
  const hash = createHash("sha256")
    .update(`${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`)
    .digest("hex");
  return hash.slice(0, 32).match(/.{8}/g).join(".");
}

/** Search and read cursors count UTF-16 code units, excluding any leading BOM. */
export function alignTextOffset(text, offset) {
  return offset > 0 &&
    offset < text.length &&
    text.charCodeAt(offset) >= 0xdc00 &&
    text.charCodeAt(offset) <= 0xdfff &&
    text.charCodeAt(offset - 1) >= 0xd800 &&
    text.charCodeAt(offset - 1) <= 0xdbff
    ? offset + 1
    : offset;
}

function encodingError() {
  return Object.assign(
    new Error(
      "Cannot decode this text safely. Check its encoding and specify utf8 or utf16le (required for UTF-16LE without a BOM).",
    ),
    { code: "CC_TEXT_FILE_ENCODING" },
  );
}

/** At a trusted byte position inside a file any U+FEFF is literal content. */
export function textFileDecoder(bytes, requested, atStart = true) {
  const bom = !atStart
    ? null
    : bytes[0] === 0xff && bytes[1] === 0xfe
      ? "utf16le"
      : bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
        ? "utf8"
        : null;
  const encoding = requested === undefined ? bom || "utf8" : requested;
  if (!["utf8", "utf16le"].includes(encoding) || (bom && bom !== encoding))
    throw encodingError();
  const decoder = new TextDecoder(
    encoding === "utf16le" ? "utf-16le" : "utf-8",
    {
      fatal: true,
      ignoreBOM: !atStart,
    },
  );
  return {
    encoding,
    bomBytes: bom === "utf16le" ? 2 : bom === "utf8" ? 3 : 0,
    decode(chunk, stream = false) {
      let text;
      try {
        text = decoder.decode(chunk, { stream });
      } catch {
        throw encodingError();
      }
      // NULs in otherwise valid ASCII often mean unmarked UTF-16 or binary.
      if (encoding === "utf8" && text.includes("\0")) throw encodingError();
      return text;
    },
  };
}
