// Offline replay of saved-file coverage, prompt visibility, and admission.
// No candidate code is loaded, written or executed. Only the trusted guard
// and page builder come from the repository.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { ReadFileLoopGuard } from "../../../../../packages/cli/src/lib/read-file-loop-guard.js";
import { buildReadFilePage } from "../../../../../packages/cli/src/lib/read-file-page.js";

const root = process.argv[2] || ".tmp/cc-finish-20261220/delivery-50565777962";
const id = "first-run-win32-jetbrains";
const artifacts = readdirSync(root).filter((entry) =>
  entry.startsWith("verify01-native-delivery-win32-jetbrains-" + id + "-"),
);
assert.equal(artifacts.length, 1);
const read = (f) => readFileSync(join(root, artifacts[0], id, f));
const hash = (b) => createHash("sha256").update(b).digest("hex");
const stream = read("model-stream.ndjson");
assert.equal(
  hash(stream),
  "b540fda1fea9c36e6093a3eea2ab4391f29cbacfb1c7306efe76c955bbc70030",
);
const events = stream
  .toString()
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const witness = createHash("sha256");
const requests = [],
  calls = [],
  pages = [];
for (let n = 1; n <= 47; n++) {
  const request = read("broker/request-" + n + ".effective.json");
  const response = read("broker/response-" + n + ".sse");
  witness.update(request).update(response);
  requests[n] = JSON.parse(request).messages;
  const parts = [];
  for (const line of response.toString().split("\n")) {
    if (!line.startsWith("data: {")) continue;
    const payload = JSON.parse(line.slice(6));
    for (const part of payload.choices?.[0]?.delta?.tool_calls ?? []) {
      const chunk = (parts[part.index ?? 0] ??= { id: part.id, text: "" });
      chunk.text += part.function?.arguments || "";
    }
  }
  for (const part of parts) {
    const args = JSON.parse(part.text);
    if (!args.path?.endsWith("verify-followup-03.test.js")) continue;
    calls[n] = args;
    pages[n] = events.find(
      (e) => e.type === "tool_result" && e.id === part.id,
    )?.result;
  }
}
assert.equal(
  witness.digest("hex"),
  "ebd0d8478e42983e688ae87cdc9b58655cc0a04fc08c659105a65ed351cc6f6f",
);
const text = calls[19].content;
assert.equal(
  hash(text),
  "def488900dfe56d76991dd45d0e9efa4d028569d5a7f905cbdc291bef8d5a267",
);
assert.equal(pages[19].success, true);
const { path: filePath, fileVersion } = pages[35];
assert.equal(text, pages[35].content);
for (const n of [43, 44, 45])
  assert.equal(pages[n].code, "CC_TOOL_RECOVERY_PAUSED");
assert.ok(JSON.stringify(requests[42]).includes("tokenDivisor"));
for (const n of [43, 44, 45, 46, 47])
  assert.ok(!JSON.stringify(requests[n]).includes("tokenDivisor"));

function replay(Guard, fixed) {
  const guard = new Guard();
  guard.invalidateFile(filePath, fileVersion);
  const info = { filePath, fileVersion, maxChars: 28000 };
  const page = (args, maxChars = info.maxChars) =>
    buildReadFilePage(text, args, { ...info, maxChars });
  // Recover the historical confirmed spans. The two initial responses were
  // shorter because the physical request contained other reads in the batch.
  for (let n = 20; n <= 44; n++) {
    guard.observeVisibleMessages(requests[n]);
    if (n === 43) assert.equal(guard.canContinue(filePath, calls[n]), false);
    if (![20, 21, 22, 24, 28, 30, 35].includes(n)) continue;
    const original = pages[n];
    const args = { ...calls[n], encoding: "utf8" };
    const result = guard.read(
      args,
      info,
      n === 20 || n === 21 ? () => structuredClone(original) : page,
      () => {
        throw Error("unexpected page advance");
      },
    );
    assert.equal(
      result.readRecovery?.action,
      original.readRecovery?.action,
      "historical action at " + n,
    );
    assert.ok(result.content === original.content, "historical bytes at " + n);
    assert.equal(
      result.readProgress.newContent,
      original.readProgress.newContent,
    );
  }
  const allowed = guard.canContinue(filePath, calls[44]);
  assert.equal(allowed, fixed);
  if (!allowed) return { allowed };
  const result = guard.read(
    { ...calls[44], encoding: "utf8" },
    info,
    page,
    () => assert.fail("unrelated page"),
  );
  assert.equal(result.readRecovery.action, "context-restore");
  assert.equal(result.readProgress.newContent, false);
  assert.equal(result.range.startLine, 1);
  assert.ok(result.range.endLine <= 80);
  assert.ok(
    result.content.includes("tokenDivisor") &&
      result.content.includes("inputPerMillion"),
  );
  assert.equal(result.nextRead.offset, result.range.endLine + 1);
  assert.equal(result.nextRead.fileVersion, fileVersion);
  guard.observeVisibleMessages([
    { role: "tool", content: JSON.stringify(result) },
  ]);
  assert.equal(guard.canContinue(filePath, calls[45]), false);
  guard.observeVisibleMessages([]);
  assert.equal(guard.canContinue(filePath, calls[45]), false);
  return {
    allowed,
    range: result.range,
    nextRead: result.nextRead.offset,
    sha256: hash(result.content),
    secondRead: false,
  };
}
const old = execFileSync(
  "git",
  [
    "show",
    "5e2cc9298c0fa7cff7522452104194c4b5c860ff:packages/cli/src/lib/read-file-loop-guard.js",
  ],
  { encoding: "utf8" },
);
const moduleSource = old.replaceAll(
  'from "./',
  'from "' + pathToFileURL("packages/cli/src/lib/").href,
);
const before = await import(
  "data:text/javascript;base64," + Buffer.from(moduleSource).toString("base64")
);
console.log(
  JSON.stringify({
    id,
    before: replay(before.ReadFileLoopGuard, false),
    after: replay(ReadFileLoopGuard, true),
  }),
);
