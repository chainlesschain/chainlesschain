/** Offline publication proof binding; artifact download verification stays separate. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { nativePluginArtifactBinding } from "./verify01-native-plugin-artifact.mjs";

const publicStatuses = ["verified-public", "previously-verified-public"];
const legacyPath =
  "docs/research/cli/evidence/release136-public/publication.json";
const digest = (bytes) =>
  `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

function verifiedIdeRelease(record, name) {
  if (record?.run === undefined && record?.public === undefined) return record;
  const { run, public: readback } = record;
  assert.equal(run?.status, "completed", `${name} release run is incomplete`);
  assert.equal(run.conclusion, "success", `${name} release run failed`);
  assert.ok(Number.isSafeInteger(run.databaseId) && run.databaseId > 0);
  assert.equal(readback?.listed, true, `${name} listing is unverified`);
  assert.equal(run.headBranch, `ide-${name}-v${readback.version}`);
  if (name === "vscode") {
    assert.equal(readback.channel, "open-vsx");
    assert.equal(readback.status, "ready");
    assert.equal(readback.downloadable, true);
    assert.match(readback.registryArchiveSha256 ?? "", /^[a-f0-9]{64}$/u);
    assert.equal(readback.registryArchiveSha256, readback.localArchiveSha256);
  } else {
    assert.equal(readback.status, "verified-public");
    assert.equal(readback.approved, true);
    assert.match(readback.archiveSha256 ?? "", /^[a-f0-9]{64}$/u);
    assert.ok(Number.isSafeInteger(readback.matchingOfficialFiles));
    assert.ok(readback.matchingOfficialFiles > 0);
  }
  return {
    version: readback.version,
    source: run.headSha,
    status: "verified-public",
    runId: run.databaseId,
    tag: run.headBranch,
  };
}

export function verifyPublicGeneratorPairing(manifest, proof) {
  const cli = proof?.cli;
  const vscode = verifiedIdeRelease(proof?.ide?.vscode, "vscode");
  const jetbrains = verifiedIdeRelease(proof?.ide?.jetbrains, "jetbrains");
  assert.equal(cli?.status, "verified-public", "CLI must be verified public");
  assert.ok(
    publicStatuses.includes(vscode?.status) ||
      (vscode?.status === "verified-public-by-official-release-workflow" &&
        vscode.officialWorkflowConclusion === "success"),
    "VS Code must have successful public release evidence",
  );
  for (const [name, record, sourceKey, source] of [
    ["cli", cli, "cli", cli?.source ?? proof?.source],
    ["vscode", vscode, "openVsx", vscode?.source],
    ["jetbrains", jetbrains, "jetbrains", jetbrains?.source],
  ]) {
    assert.match(record?.version ?? "", /^\d+\.\d+\.\d+$/u);
    assert.equal(
      record.version,
      manifest?.versions?.[name],
      `${name} version mismatch`,
    );
    assert.match(source ?? "", /^[a-f0-9]{40}$/u);
    assert.equal(
      source,
      manifest?.releaseSourceCommits?.[sourceKey],
      `${name} source mismatch`,
    );
  }
  const artifact = nativePluginArtifactBinding(manifest);
  const pending = jetbrains.status === "uploaded-pending-review";
  assert.ok(
    pending || publicStatuses.includes(jetbrains.status),
    "JetBrains release status is not supported",
  );
  if (pending) {
    assert.equal(jetbrains.marketplaceUploaded, true);
    assert.ok(
      artifact,
      "pending JetBrains release requires an official artifact binding",
    );
  }
  if (artifact) {
    assert.equal(artifact.sourceCommit, jetbrains.source);
    if (pending || jetbrains.runId !== undefined)
      assert.equal(artifact.runId, jetbrains.runId);
    if (pending || jetbrains.tag !== undefined)
      assert.equal(artifact.tag, jetbrains.tag);
    assert.equal(artifact.tag, `ide-jetbrains-v${jetbrains.version}`);
  }
  return {
    distribution: artifact ? "mixed-public-and-official-artifact" : "public",
    cliStatus: cli.status,
    vscodeStatus: vscode.status,
    jetbrainsStatus: jetbrains.status,
    jetbrainsMarketplacePending: pending,
    pluginArtifact: artifact,
  };
}

export function loadPublicGeneratorProof(manifest, { repositoryRoot }) {
  const declaration = manifest?.publicGeneratorProof;
  if (declaration === undefined) {
    assert.equal(
      manifest?.versions?.cli,
      "0.166.136",
      "explicit publication proof required",
    );
  } else {
    assert.ok(declaration && typeof declaration === "object");
    assert.match(declaration.digest ?? "", /^sha256:[a-f0-9]{64}$/u);
  }
  const proofPath = declaration === undefined ? legacyPath : declaration.path;
  assert.match(
    proofPath ?? "",
    /^docs\/research\/cli\/evidence\/release[1-9]\d*-public\/publication\.json$/u,
  );
  const root = fs.realpathSync(repositoryRoot);
  const file = fs.realpathSync(path.resolve(root, proofPath));
  const relative = path.relative(root, file);
  assert.ok(
    relative &&
      !relative.startsWith(`..${path.sep}`) &&
      relative !== ".." &&
      !path.isAbsolute(relative),
    "publication proof escapes repository",
  );
  const bytes = fs.readFileSync(file);
  const proofDigest = digest(bytes);
  if (declaration !== undefined)
    assert.equal(
      proofDigest,
      declaration.digest,
      "publication proof digest mismatch",
    );
  const proof = JSON.parse(bytes.toString("utf8"));
  const binding = verifyPublicGeneratorPairing(manifest, proof);
  return {
    proof,
    binding,
    proofPath,
    proofDigest,
    legacyFallback: declaration === undefined,
  };
}
