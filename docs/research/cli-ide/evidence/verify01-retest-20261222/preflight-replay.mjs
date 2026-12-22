// Offline schedule replay. Candidate source stays in memory as text.
// Scratch files hold only digests. Unchecked revisions use a simulated
// rejection to exercise continued review, never a new acceptance verdict.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import AdmZip from "adm-zip";
import { createNativeDeliveryRecovery } from "../../../../../packages/cli/src/lib/native-delivery-recovery.js";
import {
  candidatePreflightIssue,
  candidatePreflightPrompt,
} from "../../../../../packages/cli/src/lib/native-candidate-execution-preflight.js";
import { candidateExecutionDiagnostic } from "../../../../../packages/cli/scripts/verify01-native-candidate-preflight.mjs";
const { attempts } = JSON.parse(
  fs.readFileSync(new URL("./verify01-verdicts.json", import.meta.url)),
);
const hash = (text) =>
  "sha256:" + createHash("sha256").update(text).digest("hex");
function open(row, artifact) {
  const bytes = fs.readFileSync(
    path.join(
      process.argv[2],
      "raw-" + (artifact.run || row.run),
      artifact.id + ".zip",
    ),
  );
  assert.equal(hash(bytes), artifact.digest);
  const zip = new AdmZip(bytes);
  return (file) => JSON.parse(zip.readAsText(file));
}
const first = "first-run-linux-cli";
const repair = attempts.find((a) => a.id === first && a.round === 1);
const { check } = open(repair, repair.acceptance)(first + "/result.json");
const file = "packages/cli/__tests__/verify-followup-04.test.js";
assert.equal(check.failure.code, "CANDIDATE_REGRESSION");
const diagnostic = candidateExecutionDiagnostic(
  { stage: "candidate-preflight", failure: check.failure },
  [file],
);
const issue = candidatePreflightIssue(diagnostic, [{ path: file }]);
assert.equal(issue.line, 104);
assert.equal(issue.difference, "array index 0, expected 100000 to equal 99998");
console.log(repair.acceptance.id, issue.difference);
const substitute = "first-run-darwin-vscode";
const substituteFile = "packages/cli/__tests__/verify-followup-08.test.js";
const substituteRepair = attempts.find(
  (a) => a.id === substitute && a.round === 1 && a.acceptance,
);
assert.equal(substituteRepair.platform, "linux");
assert.equal(substituteRepair.plannedPlatform, "darwin");
const substituteCheck = open(
  substituteRepair,
  substituteRepair.acceptance,
)(substitute + "/result.json").check;
const substituteIssue = candidatePreflightIssue(
  candidateExecutionDiagnostic(
    { stage: "candidate-preflight", failure: substituteCheck.failure },
    [substituteFile],
  ),
  [{ path: substituteFile }],
);
assert.deepEqual(substituteIssue, {
  code: "CANDIDATE_EXECUTION_FAILED",
  path: substituteFile,
  line: 130,
  reason: "candidate-method-not-callable",
});
assert.doesNotMatch(
  candidatePreflightPrompt(substituteIssue),
  /store\.readSession/u,
);
console.log(substituteRepair.acceptance.id, substituteIssue.reason);
const throwRepair = attempts.find(
  (a) => a.id === "verify-08" && a.round === 1 && a.acceptance,
);
assert.equal(throwRepair.platform, "linux");
assert.equal(throwRepair.plannedPlatform, "darwin");
const throwCheck = open(
  throwRepair,
  throwRepair.acceptance,
)("verify-08/result.json").check;
const throwIssue = candidatePreflightIssue(
  candidateExecutionDiagnostic(
    { stage: "candidate-preflight", failure: throwCheck.failure },
    [substituteFile],
  ),
  [{ path: substituteFile }],
);
assert.deepEqual(throwIssue, {
  code: "CANDIDATE_ASSERTION_FAILED",
  path: substituteFile,
  line: 117,
  reason: "expected-error-not-thrown",
});
assert.match(candidatePreflightPrompt(throwIssue), /intended rejection path/u);
assert.doesNotMatch(
  candidatePreflightPrompt(throwIssue),
  /session-history-origins|rewind/u,
);
console.log(throwRepair.acceptance.id, throwIssue.reason);
const directThrow = attempts.find((a) => a.id === "verify-18" && a.round === 0);
const directThrowFile = "packages/cli/__tests__/verify-followup-18.test.js";
const directThrowCheck = open(
  directThrow,
  directThrow.acceptance,
)("verify-18/result.json").check;
assert.deepEqual(
  candidateExecutionDiagnostic(
    { stage: "candidate-preflight", failure: directThrowCheck.failure },
    [directThrowFile],
  ),
  {
    status: "candidate-failed",
    code: "CANDIDATE_ASSERTION_FAILED",
    path: directThrowFile,
    line: 145,
    reason: "expected-error-not-thrown",
  },
);
console.log(directThrow.acceptance.id, "expected-error-not-thrown");
for (const [id, round, target, expectedEdits, expectedProbes] of [
  [
    first,
    0,
    file,
    [13, 18, 26, 34, 56, 61, 70],
    [
      [13, 20],
      [20, 30],
      [28, "simulated"],
      [66, "simulated"],
      [70, 49],
    ],
  ],
  [
    "verify-04",
    0,
    file,
    [29, 30, 31, 32, 39, 43, 52],
    [
      [29, "load"],
      [34, 36],
      [41, "simulated"],
      [66, 65],
    ],
  ],
  [
    substitute,
    1,
    substituteFile,
    [9, 19, 66],
    [
      [9, "load"],
      [21, "load"],
      [66, 130],
    ],
  ],
]) {
  const row = attempts.find((a) => a.id === id && a.round === round);
  const read = open(row, row.delivery);
  const pre = read("summary.json").samples[0].candidatePreflight;
  const known = new Map(
    [pre, pre.correction, ...pre.finalChecks].map((p) => [
      p.files[0].digest,
      p,
    ]),
  );
  const edits = new Map();
  let text = "";
  for (let n = 1; n < row.usage.physical; n++) {
    const { messages } = read(
      id + "/broker/request-" + (n + 1) + ".effective.json",
    );
    const assistant = messages.findLast(
      (m) => m.role === "assistant" && m.tool_calls?.length,
    );
    for (const c of assistant?.tool_calls ?? []) {
      const tool = c.function.name;
      if (!["write_file", "edit_file"].includes(tool)) continue;
      const response = messages.find((m) => m.tool_call_id === c.id);
      if (!response || !JSON.parse(response.content).success) continue;
      const args = JSON.parse(c.function.arguments);
      assert.equal(args.path, target);
      if (tool === "write_file") text = args.content;
      else {
        assert.ok(text.includes(args.old_string));
        text = text.replace(args.old_string, () => args.new_string);
      }
      edits.set(n, hash(text));
    }
  }
  assert.deepEqual([...edits.keys()], expectedEdits);
  assert.equal(hash(text), row.delivery.files[0]);
  for (const key of known.keys()) assert.ok([...edits.values()].includes(key));
  for (const entry of ["cli", "vscode", "jetbrains"]) {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-review-"));
    const cwd = path.join(temp, "work"),
      box = path.join(temp, "operator"),
      name = "draft.test.js";
    fs.mkdirSync(cwd);
    const paths = [
      "",
      "correction",
      "final-1",
      "final-2",
      "final-3",
      "final-4",
    ].map((s) => path.join(box, s));
    for (const p of paths) fs.mkdirSync(p);
    const signal = AbortSignal.timeout(10000);
    const state = await createNativeDeliveryRecovery(
      {
        cwd,
        hermeticExecution: true,
        exactToolNames: true,
        signal,
        fileMutationScope: { allowedPaths: [name] },
      },
      {
        CC_VERIFY01_RECOVERY_POLICY: "native-delivery-recovery-v8",
        CC_VERIFY01_RECOVERY_ENTRY: entry,
        CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR: box,
        CC_VERIFY01_CHECK_SAVED_DRAFT: "1",
      },
    );
    let current,
      n = 0;
    const probes = [];
    const timer = setInterval(() => {
      for (const p of paths) {
        const req = path.join(p, "request.json"),
          res = path.join(p, "response.json");
        if (!fs.existsSync(req) || fs.existsSync(res)) continue;
        const request = JSON.parse(fs.readFileSync(req));
        assert.equal(request.files[0].digest, hash("// " + current + "\n"));
        const actual = known.get(current);
        probes.push([n, actual?.line ?? (actual ? "load" : "simulated")]);
        fs.writeFileSync(
          res,
          JSON.stringify({
            id: request.id,
            status: "candidate-failed",
            code: actual?.code ?? "CANDIDATE_EXECUTION_FAILED",
            line: actual?.line,
            path: name,
          }),
        );
      }
    }, 10);
    try {
      let idle = 0;
      for (n = 1; n < 72; n++) {
        if (edits.has(n)) {
          current = edits.get(n);
          fs.writeFileSync(path.join(cwd, name), "// " + current + "\n");
          idle = 0;
        } else idle++;
        if (!current) continue;
        const remaining = 72 - n;
        if (n === edits.keys().next().value)
          await state.checkpoint(remaining, 0, true);
        if (
          state.shouldCheckEarlyCorrection(remaining, idle) ||
          remaining === 1
        ) {
          const files = [{ path: name, digest: hash("// " + current + "\n") }];
          await state.checkCorrection({ status: "verified", files }, remaining);
        }
        signal.throwIfAborted();
      }
      console.log(id, entry, JSON.stringify(probes));
      assert.deepEqual(probes, expectedProbes);
    } finally {
      clearInterval(timer);
      fs.rmSync(temp, { recursive: true, force: true });
    }
  }
}
