// Replay source bytes and the bound readback receipt without running the candidate.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import AdmZip from "adm-zip";
import { ReadFileLoopGuard } from "../../../../../packages/cli/src/lib/read-file-loop-guard.js";
import { buildReadFilePage } from "../../../../../packages/cli/src/lib/read-file-page.js";
import {
  safeHostToolResultForModel,
  wouldOmitReadFileContent,
} from "../../../../../packages/cli/src/lib/tool-result-preview.js";
import { candidatePreflightPrompt } from "../../../../../packages/cli/src/lib/native-candidate-execution-preflight.js";
import { passedCandidateCases } from "../../../../../packages/cli/scripts/verify01-native-verified-repair.mjs";
import { LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY } from "../../../../../packages/cli/scripts/verify01-lk-followup.mjs";

const row = JSON.parse(
  fs.readFileSync(new URL("./verify01-verdicts.json", import.meta.url)),
).attempts.find((r) => r.id === "first-run-darwin-vscode" && r.round === 3);
const digest = (bytes) =>
  "sha256:" + createHash("sha256").update(bytes).digest("hex");
const archive = fs.readFileSync(process.argv[2]);
assert.equal(digest(archive), row.delivery.digest);
const zip = new AdmZip(archive);
const target = "packages/cli/__tests__/verify-followup-08.test.js";
const bytes = zip.readFile(`${row.id}/candidate/${target}`);
assert.equal(digest(bytes), row.delivery.files[0]);
const acceptedBytes = fs.readFileSync(process.argv[3]);
assert.equal(digest(acceptedBytes), row.acceptance.digest);
const acceptance = new AdmZip(acceptedBytes);
const checkEntry = acceptance
  .getEntries()
  .filter((e) =>
    /^pack\/acceptance-evidence\/verify-08-check-[\da-f-]+\.json$/.test(
      e.entryName,
    ),
  );
assert.equal(checkEntry.length, 1);
const checkBytes = checkEntry[0].getData();
assert.equal(digest(checkBytes), row.acceptance.check);
const check = JSON.parse(checkBytes);
assert.equal(check.failure.code, row.code);
assert.deepEqual(
  passedCandidateCases(check, [target], LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY),
  { total: 2, allPassed: true },
);
const feedback = candidatePreflightPrompt(
  { code: "CANDIDATE_BEHAVIOR_NOT_DETECTED", path: target },
  { incremental: true },
);
assert.match(feedback, /proves it reached the intended behavior/u);
assert.match(feedback, /fallback, early return or a different rejection path/u);
assert.ok(!feedback.includes(check.failedMutation.name));
const content = bytes.toString("utf8");
function recordedRead(request, offset, limit) {
  const messages = JSON.parse(
    zip.readAsText(`${row.id}/broker/request-${request}.effective.json`),
  ).messages;
  const call = messages
    .flatMap((m) => m.tool_calls ?? [])
    .findLast((c) => {
      const args = JSON.parse(c.function.arguments);
      return (
        c.function.name === "read_file" &&
        args.path === target &&
        args.offset === offset &&
        args.limit === limit
      );
    });
  assert.ok(call);
  return {
    args: JSON.parse(call.function.arguments),
    result: JSON.parse(
      messages.find((m) => m.tool_call_id === call.id).content,
    ),
  };
}
const { args, result: original } = recordedRead(48, 1, 65);
assert.equal(original.readRecovery.action, "context-restore");
assert.equal(original.readProgress.nextReadPaused, true);
assert.equal(original.range.endLine, 42);
assert.equal(original.content, content.slice(0, original.readSpan.end));
const { path: filePath, fileVersion } = original;
const info = { filePath, fileVersion };
const guard = new ReadFileLoopGuard();
const show = (page) => {
  guard.observeVisibleMessages([{ role: "tool", content: page }]);
  guard.observeVisibleMessages([]);
};
const readPage = (request, maxChars = 4896) =>
  buildReadFilePage(
    content,
    { ...request, encoding: "utf8" },
    { ...info, maxChars },
  );
guard.observeVisibleMessages([]);
guard.invalidateFile(filePath, fileVersion);
// Recreate an exhausted ordinary-review allowance on the archived bytes,
// preserving the final request and clipped page from the actual delivery.
for (const [request, offset, limit] of [
  [44, 1, 80],
  [29, 1, 46],
  [37, 45, 150],
]) {
  const { args, result } = recordedRead(request, offset, limit);
  assert.equal(result.fileVersion, fileVersion);
  assert.equal(
    result.content,
    content.slice(
      result.readSpan.start,
      result.readSpan.start + result.content.length,
    ),
  );
  show(guard.read(args, info, () => structuredClone(result)));
}
const clipped = guard.read(args, info, (request) => readPage(request));
assert.equal(clipped.content, original.content);
assert.equal(clipped.nextRead.offset, 43);
const remainderArgs = { ...original.nextRead, limit: 23 };
assert.equal(wouldOmitReadFileContent(readPage(remainderArgs)), true);
const remainder = readPage(remainderArgs, 16000);
assert.equal(remainder.sourceRecovery.action, "complete-source-container");
assert.ok(remainder.range.endLine > 65);
assert.deepEqual(clipped.recoveryBlockedRange, { startLine: 43, endLine: 65 });
assert.match(clipped.hint, /43-65.*complete source excerpt/u);
assert.equal(clipped.readProgress.nextReadPaused, true);
guard.observeVisibleMessages([{ role: "tool", content: clipped }]);
assert.equal(guard.canFollowVisiblePage(filePath, clipped.nextRead), false);
assert.equal(
  safeHostToolResultForModel("read_file", clipped).hint,
  clipped.hint,
);
console.log(
  JSON.stringify({
    sample: row.id,
    delivery: row.delivery.id,
    acceptance: row.acceptance.id,
    nativeOutcome: row.outcome,
    requestedTail: [43, 65],
    completeContainer: [remainder.range.startLine, remainder.range.endLine],
    blockedRange: clipped.recoveryBlockedRange,
    hint: clipped.hint,
  }),
);
