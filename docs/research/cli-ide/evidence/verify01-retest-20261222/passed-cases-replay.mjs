// Check only the public original-source result bound to each acceptance.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import AdmZip from "adm-zip";
import { passedCandidateCases } from "../../../../../packages/cli/scripts/verify01-native-verified-repair.mjs";
import {
  LK_PUBLIC_CASE_FEEDBACK_POLICY,
  LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY,
} from "../../../../../packages/cli/scripts/verify01-lk-followup.mjs";
const digest = (data) =>
  "sha256:" + createHash("sha256").update(data).digest("hex");
const { attempts } = JSON.parse(
  fs.readFileSync(new URL("./verify01-verdicts.json", import.meta.url)),
);
for (const [id, round, target, total] of [
  ["verify-03", 1, "packages/cli/__tests__/verify-followup-03.test.js", 7],
  [
    "first-run-darwin-vscode",
    0,
    "packages/cli/__tests__/verify-followup-08.test.js",
    2,
  ],
]) {
  const row = attempts.find((x) => x.id === id && x.round === round);
  const a = row.acceptance;
  assert.equal(row.code, "MUTANT_NOT_REJECTED_BY_ASSERTION");
  assert.equal(a.deliverySummary, row.delivery.summaryDigest);
  assert.deepEqual(a.checkedFiles, row.delivery.files);
  const bytes = fs.readFileSync(
    path.join(process.argv[2], "raw-" + a.run, a.id + ".zip"),
  );
  assert.equal(digest(bytes), a.digest);
  const zip = new AdmZip(bytes);
  const receipt = zip
    .getEntries()
    .filter((f) =>
      /^pack\/acceptance-evidence\/[\w-]+-check-[\da-f-]+\.json$/.test(
        f.entryName,
      ),
    );
  assert.equal(receipt.length, 1);
  const raw = receipt[0].getData();
  assert.equal(digest(raw), a.check);
  const check = JSON.parse(raw);
  assert.equal(
    passedCandidateCases(check, [target], LK_PUBLIC_CASE_FEEDBACK_POLICY),
    null,
  );
  assert.deepEqual(
    passedCandidateCases(
      check,
      [target],
      LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY,
    ),
    { allPassed: true, total },
  );
  assert.equal(
    passedCandidateCases(
      check,
      ["wrong.test.js"],
      LK_PUBLIC_PRESERVATION_FEEDBACK_POLICY,
    ),
    null,
  );
  console.log(JSON.stringify({ id, round, receipt: a.id, total }));
}
