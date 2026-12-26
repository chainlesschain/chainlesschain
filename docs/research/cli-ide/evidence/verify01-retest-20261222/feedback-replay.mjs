// Offline only. Verify both original archives before projecting check failures.
// Optional stdout contains only bounded product events for JetBrains replay.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import AdmZip from "adm-zip";
import { candidateExecutionDiagnostic } from "../../../../../packages/cli/scripts/verify01-native-candidate-preflight.mjs";
import {
  candidatePreflightIssue,
  candidatePreflightPrompt,
} from "../../../../../packages/cli/src/lib/native-candidate-execution-preflight.js";
import events from "../../../../../packages/vscode-extension/src/chat/chat-events.js";

const { attempts } = JSON.parse(
  fs.readFileSync(new URL("./verify01-verdicts.json", import.meta.url)),
);
function read(row, artifact, file) {
  const bytes = fs.readFileSync(
    path.join(
      process.argv[2],
      "raw-" + (artifact.run || row.run),
      artifact.id + ".zip",
    ),
  );
  assert.equal(
    "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    artifact.digest,
  );
  return JSON.parse(new AdmZip(bytes).readAsText(file));
}

const samples = [
  [
    "verify-10",
    [
      [100, "expected 109 to be 141", "Expected 141, got 109."],
      [100, "expected 112 to be 141", "Expected 141, got 112."],
    ],
  ],
  [
    "verify-11",
    [[61, "journal-session-start-count", "exactly one session_start"]],
  ],
  ["verify-06", [[33, "method-not-callable", "fixture implements"]]],
  [
    "first-run-linux-cli",
    [
      [49, "property-receiver-missing", "null or undefined"],
      [
        104,
        "array index 0, expected 100000 to equal 99998",
        "Array index 0. Expected 99998, got 100000.",
      ],
      [80, "numeric-assertion-missing", "numeric assertion"],
    ],
  ],
];
const projected = [];
for (const [id, failures] of samples) {
  for (let round = 0; round <= failures.length; round++) {
    const row = attempts.find((r) => r.id === id && r.round === round);
    const { check } = read(row, row.acceptance, id + "/result.json");
    const { expectedFiles } = read(row, row.delivery, "summary.json")
      .samples[0];
    const diagnostic = candidateExecutionDiagnostic(
      {
        stage: "candidate-preflight",
        pass: check.pass,
        failure: check.failure,
      },
      expectedFiles,
    );
    if (round === failures.length) {
      assert.equal(check.pass, true);
      assert.deepEqual(diagnostic, { status: "passed" });
      continue;
    }
    assert.equal(check.pass, false);
    const issue = candidatePreflightIssue(
      diagnostic,
      expectedFiles.map((path) => ({ path })),
    );
    const [line, key, fragment] = failures[round];
    assert.equal(issue.line, line);
    assert.equal(issue.reason ?? issue.difference, key);
    const message = candidatePreflightPrompt(issue, { incremental: true });
    assert.ok(message.includes(key));
    const event = {
      type: "native_delivery_recovery",
      kind: "candidate-execution-preflight-continuation",
      issues: [issue],
    };
    const notice = events.mapAgentEvent(event, events.createTurnState());
    assert.ok(notice.text.includes(fragment), notice.text);
    assert.ok(notice.text.includes(":" + line + "."));
    assert.doesNotMatch(
      notice.text + message,
      /session-alpha|\/workspace\/|node_modules|BackgroundInteractionPersistenceError/u,
    );
    projected.push(event);
  }
}
assert.equal(projected.length, 7);
console.log(
  process.argv.includes("--events")
    ? JSON.stringify(projected)
    : "Verified 7 original failures and 4 passing controls.",
);
