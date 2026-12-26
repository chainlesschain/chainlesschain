// Read only archived, model-visible pages. Never execute or score a delivery.
// This measures the retention hint, not post-provider visibility or accuracy.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import AdmZip from "adm-zip";
import { ReadFileLoopGuard } from "../../../../../packages/cli/src/lib/read-file-loop-guard.js";

const { attempts } = JSON.parse(
  fs.readFileSync(new URL("./verify01-verdicts.json", import.meta.url)),
);
for (const [id, request, markers] of [
  ["verify-06", 64, ["notifyStart", "AGENT_ROUTER_"]],
  ["verify-03", 44, ["算力"]],
  ["verify-27", 8, ["this.getConversation(r.conv.id) === r.conv"]],
]) {
  const row = attempts.find((a) => a.id === id && a.round === 0);
  const bytes = fs.readFileSync(
    path.join(process.argv[2], "raw-" + row.run, row.delivery.id + ".zip"),
  );
  assert.equal(
    "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    row.delivery.digest,
  );
  const zip = new AdmZip(bytes);
  const guards = [false, true].map(
    (retainInterface) => new ReadFileLoopGuard({ retainInterface }),
  );
  const seen = new Set();
  let final = "",
    inputs = "";
  for (let n = 1; n <= request; n++) {
    const file = id + "/broker/request-" + n + ".effective.json";
    const messages = JSON.parse(zip.readAsText(file)).messages;
    final = messages
      .filter((m) => m.role === "tool")
      .map((m) => m.content)
      .join("\n");
    for (const m of messages) {
      if (m.role !== "tool" || seen.has(m.tool_call_id)) continue;
      seen.add(m.tool_call_id);
      let p;
      try {
        p = JSON.parse(m.content);
      } catch {
        continue;
      }
      if (
        !p?.path ||
        !p.range ||
        !p.readSpan ||
        !p.fileVersion ||
        typeof p.content !== "string" ||
        p.contentOmitted
      )
        continue;
      inputs += p.content + "\n";
      for (const g of guards) {
        g.read(
          {
            path: p.path,
            offset: p.range.startLine,
            limit: p.range.endLine - p.range.startLine + 1,
            encoding: p.encoding,
          },
          { filePath: p.path, fileVersion: p.fileVersion },
          () => structuredClone(p),
        );
      }
    }
    for (const g of guards) g.observeVisibleMessages(messages);
  }
  const coverage = (text) => markers.map((key) => text.includes(key));
  const reports = guards.map((g) => ({
    hint: coverage(g.findingsHint || ""),
    bytes: Buffer.byteLength(g.findingsHint || ""),
  }));
  for (const [i, seen] of coverage(inputs).entries()) {
    assert.ok(seen, "Archived source marker missing");
    assert.ok(
      coverage(final)[i] || reports[1].hint[i],
      "Missing retained evidence",
    );
  }
  console.log(
    JSON.stringify({
      id,
      artifact: row.delivery.id,
      request,
      seen: coverage(inputs),
      original: coverage(final),
      baseline: reports[0],
      experiment: reports[1],
    }),
  );
}
