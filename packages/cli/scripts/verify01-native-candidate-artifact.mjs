import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isEditionTwoRunbook } from "./verify01-project-revision.mjs";

export function artifactFile(root, relative) {
  assert.ok(
    typeof relative === "string" &&
      relative.length > 0 &&
      !/[\\:\0]/u.test(relative) &&
      relative.split("/").every((p) => p && p !== "." && p !== ".."),
    "unsafe artifact path",
  );
  let file = root;
  for (const part of relative.split("/")) {
    file = path.join(file, part);
    assert.ok(!fs.lstatSync(file).isSymbolicLink(), "linked artifact path");
  }
  const stat = fs.statSync(file);
  assert.ok(
    stat.isFile() && stat.nlink === 1 && stat.size <= 32 * 1024 * 1024,
    "artifact must be a bounded regular file",
  );
  return file;
}

export function validateNativeCandidate(
  root,
  row,
  task,
  initialTree,
  { deferUnchanged = false } = {},
) {
  assert.deepEqual(row.expectedFiles, task.expectedFiles);
  assert.equal(
    row.candidates.length,
    task.expectedFiles.length,
    "missing or duplicate delivery",
  );
  return task.expectedFiles.map((file) => {
    const matches = row.candidates.filter((c) => c.file === file);
    assert.equal(matches.length, 1);
    const candidate = matches[0];
    assert.equal(candidate.path, `${row.sampleId}/candidate/${file}`);
    const bytes = fs.readFileSync(artifactFile(root, candidate.path));
    const digest = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
    assert.equal(digest, candidate.digest, "candidate digest mismatch");
    assert.equal(bytes.length, candidate.bytes);
    if (!deferUnchanged)
      assert.notEqual(
        initialTree?.[file]?.digest,
        candidate.digest,
        `candidate unchanged from initial workspace: ${file}`,
      );
    assert.ok(
      (isEditionTwoRunbook(task) || bytes.length > 0) &&
        bytes.length <= 1024 * 1024,
      "invalid candidate size",
    );
    return { file, bytes, digest: candidate.digest };
  });
}
