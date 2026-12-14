import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  AGENT_PROTOCOL_WORKSPACE_RELEASE,
  isNpmReleaseRefForVersion,
  NPM_RELEASE_AUTHORITY,
  verifyNpmReleaseProvenance,
} from "../../scripts/verify-npm-release-provenance.mjs";

const VERSION = "1.2.3";
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const REF = "refs/tags/v-npm-1-2-3";
const SHA512 = "ab".repeat(64);

function statement() {
  return {
    _type: "https://in-toto.io/Statement/v1",
    subject: [
      {
        name: `pkg:npm/chainlesschain@${VERSION}`,
        digest: { sha512: SHA512 },
      },
    ],
    predicateType: "https://slsa.dev/provenance/v1",
    predicate: {
      buildDefinition: {
        buildType:
          "https://slsa-framework.github.io/github-actions-buildtypes/workflow/v1",
        externalParameters: {
          workflow: {
            ref: REF,
            repository: NPM_RELEASE_AUTHORITY.repository,
            path: NPM_RELEASE_AUTHORITY.workflow,
          },
        },
        internalParameters: { github: { event_name: "push" } },
        resolvedDependencies: [
          {
            uri: `git+${NPM_RELEASE_AUTHORITY.repository}@${REF}`,
            digest: { gitCommit: COMMIT },
          },
        ],
      },
      runDetails: {
        builder: { id: NPM_RELEASE_AUTHORITY.builder },
        metadata: {
          invocationId: `${NPM_RELEASE_AUTHORITY.repository}/actions/runs/123456/attempts/2`,
        },
      },
    },
  };
}

function audit(payload = statement()) {
  return {
    invalid: [],
    missing: [],
    verified: [
      {
        name: "chainlesschain",
        version: VERSION,
        registry: NPM_RELEASE_AUTHORITY.registry,
        attestationBundles: [
          {
            predicateType: "https://slsa.dev/provenance/v1",
            bundle: {
              mediaType: "application/vnd.dev.sigstore.bundle.v0.3+json",
              dsseEnvelope: {
                payloadType: "application/vnd.in-toto+json",
                payload: Buffer.from(JSON.stringify(payload)).toString(
                  "base64",
                ),
                signatures: [{ sig: "verified-by-npm", keyid: "" }],
              },
            },
          },
        ],
      },
    ],
  };
}

function verify(value) {
  return verifyNpmReleaseProvenance(value, {
    version: VERSION,
    commit: COMMIT,
    ref: REF,
    sha512: SHA512,
  });
}

function invokeVerifier(payload, repository, { trustedAnchor = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-npm-authority-"));
  try {
    const input = path.join(root, "audit.json");
    const output = path.join(root, "verified.json");
    fs.writeFileSync(input, JSON.stringify(audit(payload)));
    const environment = { ...process.env, CC_NPM_PROVENANCE_OUTPUT: output };
    delete environment.CC_NPM_RELEASE_REPOSITORY;
    if (repository) environment.CC_NPM_RELEASE_REPOSITORY = repository;
    const args = trustedAnchor
      ? ["--trusted-anchor", input, VERSION, SHA512, "chainlesschain"]
      : [input, VERSION, COMMIT, REF, SHA512];
    const result = spawnSync(
      process.execPath,
      [
        fileURLToPath(
          new URL(
            "../../scripts/verify-npm-release-provenance.mjs",
            import.meta.url,
          ),
        ),
        ...args,
      ],
      { env: environment, encoding: "utf8", windowsHide: true, timeout: 10000 },
    );
    return {
      ...result,
      verification: fs.existsSync(output)
        ? JSON.parse(fs.readFileSync(output, "utf8"))
        : null,
    };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

describe("CLI repository migration authority", () => {
  const replacement = "https://github.com/longfa/chainlesschain";
  const migratedStatement = () =>
    JSON.parse(
      JSON.stringify(statement()).replaceAll(
        NPM_RELEASE_AUTHORITY.repository,
        replacement,
      ),
    );

  it("accepts the replacement publisher only when explicitly pinned by the workflow", () => {
    const result = invokeVerifier(migratedStatement(), replacement);
    expect(result.status, result.stderr).toBe(0);
    expect(result.verification).toMatchObject({
      repository: replacement,
      commit: COMMIT,
      ref: REF,
    });
    const unpinned = invokeVerifier(migratedStatement());
    expect(unpinned.status).not.toBe(0);
    expect(unpinned.verification).toBeNull();
  });

  it("rejects legacy provenance when the new release expects the replacement repository", () => {
    const result = invokeVerifier(statement(), replacement);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/workflow repository mismatch/);
    expect(result.verification).toBeNull();
  });

  it("rejects an unrecognized repository override before emitting a receipt", () => {
    const result = invokeVerifier(
      statement(),
      "https://github.com/attacker/repo",
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(
      /Publishing repository is outside the authorized release repositories/,
    );
    expect(result.verification).toBeNull();
  });

  it("retains the legacy authority for reused immutable packages under a migrated environment", () => {
    const result = invokeVerifier(statement(), replacement, {
      trustedAnchor: true,
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.verification).toMatchObject({
      repository: NPM_RELEASE_AUTHORITY.repository,
      anchorMode: "trusted-reuse",
    });
  });
});

describe("verified npm release provenance", () => {
  it("binds the fork release to its own signed repository without changing legacy authority", () => {
    const repository = "https://github.com/longfa/chainlesschain";
    const payload = statement();
    payload.predicate.buildDefinition.externalParameters.workflow.repository =
      repository;
    payload.predicate.buildDefinition.resolvedDependencies[0].uri = `git+${repository}@${REF}`;
    payload.predicate.runDetails.metadata.invocationId = `${repository}/actions/runs/123456/attempts/2`;
    expect(() => verify(audit(payload))).toThrow(/repository mismatch/);
    expect(
      verifyNpmReleaseProvenance(audit(payload), {
        version: VERSION,
        commit: COMMIT,
        ref: REF,
        sha512: SHA512,
        repository,
      }),
    ).toMatchObject({ repository, anchorMode: "exact-release" });
    expect(verify(audit()).repository).toBe(NPM_RELEASE_AUTHORITY.repository);
  });
  it("binds npm's verified SLSA bundle to the exact release authority", () => {
    expect(verify(audit())).toMatchObject({
      package: "chainlesschain",
      version: VERSION,
      commit: COMMIT,
      ref: REF,
      sha512: SHA512,
      runId: 123456,
      attempt: 2,
      verifier: "npm audit signatures --include-attestations",
      audit: { invalid: 0, missing: 0 },
    });
  });

  it("verifies another package published by the same trusted workflow", () => {
    const packageName = "@chainlesschain/agent-sdk";
    const payload = statement();
    payload.subject[0].name = `pkg:npm/%40chainlesschain/agent-sdk@${VERSION}`;
    const value = audit(payload);
    value.verified[0].name = packageName;

    expect(
      verifyNpmReleaseProvenance(value, {
        packageName,
        version: VERSION,
        commit: COMMIT,
        ref: REF,
        sha512: SHA512,
      }),
    ).toMatchObject({ package: packageName, version: VERSION });
  });

  it("resolves a prior trusted release anchor for an unchanged reused package", () => {
    const priorCommit = "89abcdef0123456789abcdef0123456789abcdef";
    const priorRef = "refs/tags/v-npm-1-2-2";
    const payload = statement();
    payload.predicate.buildDefinition.externalParameters.workflow.ref =
      priorRef;
    payload.predicate.buildDefinition.resolvedDependencies[0] = {
      uri: `git+${NPM_RELEASE_AUTHORITY.repository}@${priorRef}`,
      digest: { gitCommit: priorCommit },
    };

    expect(
      verifyNpmReleaseProvenance(audit(payload), {
        version: VERSION,
        sha512: SHA512,
        allowTrustedReleaseAnchor: true,
      }),
    ).toMatchObject({
      anchorMode: "trusted-reuse",
      commit: priorCommit,
      ref: priorRef,
    });
  });

  it("reuses only the pinned Agent Protocol workspace publication", () => {
    const anchor = AGENT_PROTOCOL_WORKSPACE_RELEASE;
    const payload = statement();
    payload.subject[0] = {
      name: "pkg:npm/%40chainlesschain/agent-protocol@0.1.14",
      digest: { sha512: anchor.sha512 },
    };
    const definition = payload.predicate.buildDefinition;
    Object.assign(definition.externalParameters.workflow, {
      path: anchor.workflow,
      ref: anchor.ref,
    });
    definition.internalParameters.github.event_name = "workflow_dispatch";
    definition.resolvedDependencies[0] = {
      uri: `git+${anchor.repository}@${anchor.ref}`,
      digest: { gitCommit: anchor.commit },
    };
    payload.predicate.runDetails.metadata.invocationId = `${anchor.repository}/actions/runs/${anchor.runId}/attempts/${anchor.attempt}`;
    const verifyAnchor = () => {
      const value = audit(payload);
      Object.assign(value.verified[0], {
        name: anchor.package,
        version: anchor.version,
      });
      return verifyNpmReleaseProvenance(value, {
        packageName: anchor.package,
        version: anchor.version,
        sha512: anchor.sha512,
        allowTrustedReleaseAnchor: true,
      });
    };
    expect(verifyAnchor()).toMatchObject(anchor);
    definition.resolvedDependencies[0].digest.gitCommit = COMMIT;
    expect(verifyAnchor).toThrow(/workspace publication commit mismatch/);
  });

  it("binds retry tags to the exact CLI version", () => {
    expect(isNpmReleaseRefForVersion(REF + "-r2", VERSION)).toBe(true);
    expect(isNpmReleaseRefForVersion(REF + "-r2-extra", VERSION)).toBe(false);
    expect(isNpmReleaseRefForVersion(REF + "-r2", "1.2.4")).toBe(false);
  });

  it("rejects a mutable branch as a reused package provenance anchor", () => {
    const payload = statement();
    const branch = "refs/heads/main";
    payload.predicate.buildDefinition.externalParameters.workflow.ref = branch;
    payload.predicate.buildDefinition.resolvedDependencies[0].uri = `git+${NPM_RELEASE_AUTHORITY.repository}@${branch}`;

    expect(() =>
      verifyNpmReleaseProvenance(audit(payload), {
        version: VERSION,
        sha512: SHA512,
        allowTrustedReleaseAnchor: true,
      }),
    ).toThrow(/immutable v-npm tag/);
  });

  it.each([
    [
      "package digest",
      (value) => (value.subject[0].digest.sha512 = "cd".repeat(64)),
      /sha512 mismatch/,
    ],
    [
      "workflow ref",
      (value) =>
        (value.predicate.buildDefinition.externalParameters.workflow.ref =
          "refs/tags/v-npm-9-9-9"),
      /workflow ref mismatch/,
    ],
    [
      "workflow path",
      (value) =>
        (value.predicate.buildDefinition.externalParameters.workflow.path =
          ".github/workflows/other.yml"),
      /workflow path mismatch/,
    ],
    [
      "repository",
      (value) =>
        (value.predicate.buildDefinition.externalParameters.workflow.repository =
          "https://github.com/attacker/repo"),
      /workflow repository mismatch/,
    ],
    [
      "source commit",
      (value) =>
        (value.predicate.buildDefinition.resolvedDependencies[0].digest.gitCommit =
          "f".repeat(40)),
      /source Git commit mismatch/,
    ],
    [
      "source ref",
      (value) =>
        (value.predicate.buildDefinition.resolvedDependencies[0].uri =
          "git+https://github.com/chainlesschain/chainlesschain@refs/heads/main"),
      /source repository ref mismatch/,
    ],
    [
      "builder",
      (value) =>
        (value.predicate.runDetails.builder.id =
          "https://example.invalid/runner"),
      /SLSA builder mismatch/,
    ],
    [
      "invocation",
      (value) =>
        (value.predicate.runDetails.metadata.invocationId =
          "https://github.com/attacker/repo/actions/runs/1/attempts/1"),
      /invocation id is outside/,
    ],
  ])("rejects a mismatched %s", (_name, mutate, message) => {
    const payload = statement();
    mutate(payload);
    expect(() => verify(audit(payload))).toThrow(message);
  });

  it("rejects target attestations that npm did not verify", () => {
    const value = audit();
    value.verified = [];
    value.missing = [{ name: "chainlesschain", version: VERSION }];
    expect(() => verify(value)).toThrow(/has no verified npm attestation/);
  });

  it("fails closed when npm reports any invalid package signature", () => {
    const value = audit();
    value.invalid = [{ name: "dependency", version: "9.9.9" }];
    expect(() => verify(value)).toThrow(/invalid package signatures/);
  });

  it("rejects malformed DSSE payloads before parsing provenance", () => {
    const value = audit();
    value.verified[0].attestationBundles[0].bundle.dsseEnvelope.payload = "%%%";
    expect(() => verify(value)).toThrow(/canonical base64/);
  });
});
