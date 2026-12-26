import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { scanSecrets, redactSecrets } from "./secret-scan.js";

export function createMarkdownExport({ redact = true, onRedacted } = {}) {
  let findings = 0,
    truncated = 0;
  function clean(text) {
    if (!redact) return text;
    const count = scanSecrets(text).length;
    if (!count) return text;
    findings += count;
    const safe = redactSecrets(text);
    if (scanSecrets(safe).length)
      throw new Error("Cannot safely redact transcript");
    return safe;
  }
  return {
    fence(value, lang = "") {
      // Mask before clipping: a cut token may no longer match the scanner.
      let body = clean(value);
      if (body.length > 4000) {
        truncated++;
        body = body.slice(0, 4000) + "\n… [truncated]";
      }
      const guard = "`".repeat(
        Math.max(3, ...(body.match(/`+/g) || []).map((s) => s.length + 1)),
      );
      return guard + lang + "\n" + body + "\n" + guard;
    },
    finish(markdown, scope, omitted = 0) {
      const safe = clean(markdown);
      if (findings) onRedacted?.(findings);
      const header =
        "> Scope: " +
        scope +
        " · truncated blocks: " +
        truncated +
        " · unrendered records: " +
        omitted +
        " · redactions: " +
        (redact ? findings : "disabled");
      return safe.replace("\n", "\n\n" + header + "\n");
    },
  };
}

export function writeMarkdownExport(file, markdown) {
  const temp = path.join(
    path.dirname(file),
    ".cc-export-" + randomUUID() + ".tmp",
  );
  const fd = fs.openSync(temp, "wx", 0o600);
  try {
    try {
      fs.writeFileSync(fd, markdown, "utf8");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, file);
  } catch (error) {
    try {
      fs.unlinkSync(temp);
    } catch {
      /* Preserve the original write or replacement error. */
    }
    throw error;
  }
}
