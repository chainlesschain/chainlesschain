import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

function workflow(name) {
  return fs.readFileSync(
    path.join(repositoryRoot, ".github", "workflows", name),
    "utf8",
  );
}

function workflowJob(text, name) {
  const lines = text.split(/\r?\n/u);
  const start = lines.indexOf(`  ${name}:`, lines.indexOf("jobs:") + 1);
  expect(start, `missing workflow job: ${name}`).toBeGreaterThan(-1);
  const next = lines.findIndex(
    (line, index) => index > start && /^ {2}[\w-]+:\s*$/u.test(line),
  );
  return lines.slice(start, next === -1 ? undefined : next).join("\n");
}

function literalRunBlocks(text) {
  const lines = text.split(/\r?\n/u);
  const blocks = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^(\s*)run:\s*(.*?)\s*$/u.exec(lines[index]);
    if (!match) continue;
    if (!/^[|>][+-]?\d*$/u.test(match[2])) {
      blocks.push(match[2]);
      continue;
    }
    const indent = match[1].length;
    const block = [];
    for (index += 1; index < lines.length; index += 1) {
      const line = lines[index];
      const lineIndent = /^\s*/u.exec(line)[0].length;
      if (line.trim() && lineIndent <= indent) {
        index -= 1;
        break;
      }
      block.push(line);
    }
    blocks.push(block.join("\n"));
  }
  return blocks;
}

function expectExternalActionsPinned(text) {
  const actions = [...text.matchAll(/^\s*(?:-\s+)?uses:\s+([^\s#]+)/gmu)].map(
    (match) => match[1],
  );
  expect(actions.length).toBeGreaterThan(0);
  for (const action of actions) {
    if (action.startsWith("./")) continue;
    expect(action, `unpinned action: ${action}`).toMatch(/@[0-9a-f]{40}$/u);
  }
}

function occurrences(text, needle) {
  return text.split(needle).length - 1;
}

describe("CLI release workflow contracts", () => {
  it("gates PDH release source on all three native hosts without filtered suites", () => {
    const text = workflow("cli-ci.yml");
    const job = workflowJob(text, "pdh-native-tests");
    expect(job).toContain("os: [ubuntu-latest, windows-latest, macos-15]");
    expect(job).toContain("fail-fast: false");
    expect(job).toContain("timeout-minutes: 25");
    expect(job).toContain(
      "ref: ${{ github.event.pull_request.head.sha || github.sha }}",
    );
    expect(job).toContain('test "$(git rev-parse HEAD)" = "$PDH_EXPECTED_SHA"');
    expect(job).toContain("bash .github/scripts/ci-test-pdh.sh");
    expect(job).toContain("uses: actions/setup-python@v6");
    expect(job).toContain('python-version: "3.12"');
    // Runner context is unavailable in job-level env, only after job scheduling.
    expect(job.split("    steps:")[0]).not.toContain("runner.temp");
    expect(job).toMatch(
      /Test complete PDH suite with host-native drivers\s+if: \$\{\{ needs\.docs-scope\.result == 'success' && needs\.docs-scope\.outputs\.docs_only == 'false' \}\}\s+shell: bash\s+env:\s+PDH_EVIDENCE_DIR: \$\{\{ runner\.temp \}\}\/pdh-native-evidence/u,
    );
    expect(job).not.toContain("continue-on-error");
    expect(job).toContain("needs: [docs-scope]");
    expect(job).toContain("if: ${{ always() && !cancelled() }}");
    expect(job).toMatch(
      /Enforce exact-source documentation decision\s+if: always\(\)/u,
    );
    for (const binding of [
      "DOCS_RESULT: ${{ needs.docs-scope.result }}",
      "DOCS_ONLY: ${{ needs.docs-scope.outputs.docs_only }}",
      "DOCS_VALIDATED: ${{ needs.docs-scope.outputs.docs_validated }}",
      "DOCS_TARGET: ${{ needs.docs-scope.outputs.target_sha }}",
      "EXPECTED_TARGET: ${{ github.event.pull_request.head.sha || github.sha }}",
    ]) {
      expect(job).toContain(binding);
    }
    expect(job).toContain(
      "e.DOCS_RESULT !== 'success' || e.DOCS_TARGET !== e.EXPECTED_TARGET",
    );
    expect(job).toContain("!['true', 'false'].includes(e.DOCS_ONLY)");
    expect(job).toContain(
      "(e.DOCS_ONLY === 'true' && e.DOCS_VALIDATED !== 'true')",
    );
    expect(job).toContain(
      "throw new Error('Missing, failed or wrong-source documentation decision')",
    );
    for (const trigger of ["push", "pull_request"]) {
      const paths = text.split(`\n  ${trigger}:`)[1].split(/\n {2}\w/u)[0];
      for (const input of [
        "packages/personal-data-hub/**",
        "packages/personal-data-hub-bridge/**",
        ".github/scripts/ci-test-pdh.sh",
        ".github/scripts/ci-install-cli-production-deps.sh",
        ".github/scripts/ci-npm-retry.sh",
        "scripts/android/pdh-sqlite-leaf-salvage.js",
        "docs/internal/pdh-app-data-catalog.json",
      ])
        expect(paths).toContain(input);
    }
    const script = fs.readFileSync(
      path.join(repositoryRoot, ".github/scripts/ci-test-pdh.sh"),
      "utf8",
    );
    expect(script).toContain("set -euo pipefail");
    expect(script).toContain(
      'test "$(git rev-parse HEAD)" = "$PDH_EXPECTED_SHA"',
    );
    expect(script).toContain('mktemp -d "${RUNNER_TEMP}/pdh-native.XXXXXX"');
    expect(script).toContain('PDH_SCRATCH=$(cd "$PDH_SCRATCH" && pwd -P)');
    expect(script).not.toMatch(/rm\s+-rf/u);
    expect(script).toContain(
      "['better-sqlite3-multiple-ciphers', 'better-sqlite3']",
    );
    expect(script).toContain("new Database(':memory:')");
    expect(script).toContain(
      "drivers[name] = require(`${name}/package.json`).version",
    );
    expect(script).toContain("commit: process.env.PDH_EXPECTED_SHA");
    expect(script).toContain(
      "npm install --legacy-peer-deps --include=optional --no-save --no-audit --no-fund --loglevel=warn",
    );
    expect(script).toContain(
      "better-sqlite3-multiple-ciphers@12.11.1 better-sqlite3@11.10.0",
    );
    expect(script).toContain("--pool=forks --maxWorkers=2");
    expect(script).toContain("git archive HEAD");
    expect(script).toContain("packages/personal-data-hub-bridge");
    expect(script).toContain(
      'GITHUB_WORKSPACE="$PDH_SCRATCH" bash "$PDH_SCRATCH/.github/scripts/ci-install-cli-production-deps.sh"',
    );
    expect(script).toContain("import forensics_bridge.ipc_server");
    for (const suite of [
      "e2e/local-data-adapters-cli.e2e.test.js",
      "sidecar-supervisor.test.js",
      "sidecar-contacts-cross-validate.test.js",
      "vault-derivation.test.js",
      "registry-derivation.test.js",
      "integration/derivation-projections.test.js",
    ])
      expect(script).toContain(`'${suite}'`);
    expect(script).toContain(
      "result.assertionResults.some((test) => test.status !== 'passed')",
    );
    for (const module of [
      "knowledge-graph.js",
      "bm25-search.js",
      "host-adb-bridge.js",
    ]) {
      expect(script).toContain(`await import('../cli/src/lib/${module}')`);
    }
    expect(script).toContain(
      "VITEST_ARGS=(--reporter=default --reporter=json)",
    );
    expect(script).not.toContain("VITEST_ARGS=()");
    expect(script).toContain('npx vitest run "${VITEST_ARGS[@]}"');
    expect(script).not.toMatch(
      /--(?:exclude|testNamePattern|passWithNoTests)|\|\| true/u,
    );
    expect(script.indexOf("new Database(':memory:')")).toBeLessThan(
      script.indexOf("npx vitest run"),
    );
  });

  it("stages the fixed helper before the actual Linux packaging dry-run", () => {
    const dryRun = workflow("cli-ci.yml")
      .split("\n  pack-linux-dryrun:")[1]
      .split("\n  dry-run-publish:")[0];
    expect(dryRun).toMatch(
      /Build fixed Linux process supervision asset for dry-run[\s\S]*?build-linux-subreaper\.mjs[\s\S]*?--out packages\/cli\/src\/assets\/linux-subreaper[\s\S]*?--commit "\$\{\{ github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}"[\s\S]*?cc pack --dry-run for linux-x64/u,
    );
  });

  it("keeps Desktop cache composition fixtures runnable on minimum Node without experimental SQLite", () => {
    const source = fs.readFileSync(
      path.join(
        import.meta.dirname,
        "agent-evolution-runtime-composition.test.js",
      ),
      "utf8",
    );
    expect(source).not.toMatch(/require\(["']node:sqlite["']\)/u);
    expect(occurrences(source, 'require("better-sqlite3")')).toBe(2);
    expect(source).toContain(
      'new Database(path.join(f.root, "desktop-cache.sqlite"))',
    );
    expect(source).toContain(
      'new Database(path.join(f.root, "concurrent-cache.sqlite"))',
    );
    const text = workflow("npm-publish.yml");
    const testJob = text.slice(
      text.indexOf("\n  test:"),
      text.indexOf("\n  exact-sha-gate:"),
    );
    expect(testJob).toContain('node-version: "22.12.0"');
    expect(testJob).not.toContain("--experimental-sqlite");
  });

  it("verifies public child archives and clean registry dependency installation before publishing CLI", () => {
    const text = workflow("npm-publish.yml");
    const start = text.indexOf(
      "- name: Verify public child bytes and registry-only dependencies before CLI publish",
    );
    const publish = text.indexOf('- name: "Publish chainlesschain (CLI)"');
    expect(start).toBeGreaterThan(0);
    expect(start).toBeLessThan(publish);
    const gate = text.slice(start, publish);
    expect(gate).toContain("set -euo pipefail");
    expect(gate).toContain('cmp "$LOCAL_TARBALL" "$REGISTRY_TARBALL"');
    expect(gate).toContain('if [ "$CHILD" = "agent-sdk" ]; then');
    expect(gate).toContain("npm run --workspace packages/agent-sdk build");
    expect(gate).toContain(
      "printf 'package\\tversion\\tsha512\\n' > \"$AUDIT_FILE\"",
    );
    for (const child of [
      "agent-protocol",
      "core-env",
      "core-mtc",
      "core-multisig",
      "core-settlement",
      "shared-logger",
      "core-config",
      "core-db",
      "core-infra",
      "session-core",
      "context-memory-kernel",
      "agent-sdk",
      "personal-data-hub",
    ]) {
      expect(gate).toContain(`            ${child}`);
    }
    expect(gate).toContain("--registry=https://registry.npmjs.org");
    expect(gate).toContain("verify-cli-registry-install.mjs");
    expect(gate).toContain("npm-release-artifact.mjs verify");
    expect(gate).toContain("node_modules/.bin/cc agent --capabilities");
    expect(gate).toContain("@chainlesschain/session-core/evolvable-artifact");
    expect(gate).toContain("smoke-installed-core-db.mjs");
    expect(gate).not.toContain("continue-on-error");
    expect(gate).not.toContain("if: steps.");
    expect(gate).not.toContain("--pack-candidates");
    for (const child of ["core-db", "session-core"]) {
      const childStart = text.indexOf(
        `- name: "Publish @chainlesschain/${child}"`,
      );
      const childEnd = text.indexOf("\n      - name:", childStart + 1);
      expect(childStart).toBeLessThan(start);
      const childStep = text.slice(childStart, childEnd);
      expect(childStep).toContain("npm pack --ignore-scripts");
      expect(childStep).toContain('npm publish "$CHILD_TARBALL"');
    }
    expect(text).toContain("release-artifacts/cli-public-child-install.json");
  });

  it("requires both native Linux no-compiler cells before packing the release", () => {
    const reusable = workflow("_cli-linux-subreaper.yml");
    expectExternalActionsPinned(reusable);
    expect(reusable).toContain("runner: ubuntu-24.04");
    expect(reusable).toContain("runner: ubuntu-24.04-arm");
    expect(reusable).toContain("arch: x64");
    expect(reusable).toContain("arch: arm64");
    expect(reusable).toContain("ref: ${{ inputs.commit_sha }}");
    expect(reusable).toContain(
      'test "$(git rev-parse HEAD)" = "$EXPECTED_COMMIT"',
    );
    expect(reusable).toContain("--require-no-compiler");
    expect(reusable).toContain("npm pack --ignore-scripts --json");
    expect(reusable).toContain("subreaper-npm/installed/package:/package:ro");
    expect(reusable).toContain("docker run --rm --network none");
    // The archived npm bytes must be the same bytes extracted for the smoke
    // test and named in its digest record, so a reviewer can read them back.
    expect(reusable).toContain(
      'tar -xzf "$RUNNER_TEMP/linux-subreaper-tested.tgz"',
    );
    expect(reusable).toContain(
      'sha256sum "$RUNNER_TEMP/linux-subreaper-tested.tgz"',
    );
    expect(reusable).toContain("${{ runner.temp }}/linux-subreaper-tested.tgz");
    expect(reusable).not.toContain("continue-on-error");
    const release = workflow("npm-publish.yml");
    const packageJob = workflowJob(release, "package-cli");
    expect(packageJob).toContain("needs: [exact-sha-gate, linux-subreaper]");
    expect(packageJob).toContain("needs.linux-subreaper.result == 'success'");
    for (const arch of ["x64", "arm64"]) {
      const identity = `name: linux-subreaper-${arch}-\u0024{{ github.sha }}`;
      expect(packageJob).toContain(identity);
      expect(packageJob.indexOf(identity)).toBeLessThan(
        packageJob.indexOf("npm pack --json"),
      );
    }
    const cliCi = workflow("cli-ci.yml");
    expect(cliCi).toContain(
      "uses: ./.github/workflows/_cli-linux-subreaper.yml",
    );
    const pmAggregate = workflowJob(cliCi, "pm-exploration-recovery-aggregate");
    expect(pmAggregate).toContain("needs: [docs-scope, verify-cli]");
    expect(pmAggregate).toContain(
      "if: ${{ needs.docs-scope.result == 'success' && needs.docs-scope.outputs.docs_only == 'false' && (always() && (github.event_name == 'workflow_dispatch' || !cancelled())) && !(github.event_name == 'workflow_dispatch' && inputs.defer_macos) }}",
    );
    expect(pmAggregate).toContain("if: needs.verify-cli.result != 'success'");
    expect(pmAggregate).toContain(
      "At least one test-only PM recovery platform failed or did not finish",
    );
  });

  it("gates npm production on exact-SHA matrices and one immutable tarball", () => {
    const text = workflow("npm-publish.yml");
    expectExternalActionsPinned(text);
    expect(text).not.toContain("skip_tests");
    expect(text).toContain('- "v-npm-*"');
    expect(text).not.toContain('- "v*"');
    expect(text).not.toContain('- "v-packages-*"');
    expect(text).toContain("verify-release-gates.mjs");
    expect(text).toContain("Verify immutable npm tag identity");
    expect(text).toContain('EXPECTED_REF="refs/tags/v-npm-${VERSION//./-}"');
    expect(text).toContain('[ "$GITHUB_REF" != "$EXPECTED_REF" ]');
    expect(text).toContain("CC_RELEASE_GATE_WAIT_MS");
    expect(text).toContain("npm-release-artifact.mjs create");
    expect(text).toContain('npm publish "$TARBALL"');
    expect(text).toContain("--provenance --access public");
    expect(text).toContain('npm pack "chainlesschain@$PKG_VER"');
    expect(text).not.toContain("${{ inputs.");
    expect(text).toContain("if: ${{ github.event_name == 'push' }}");
    expect(text).toContain(
      "if: ${{ github.event_name == 'workflow_dispatch' && needs.test.result == 'success' }}",
    );
    expect(text).toMatch(/dry-run:[\s\S]*permissions:\s*\n\s*contents: read/);
    for (const block of literalRunBlocks(text)) {
      expect(block).not.toContain("${{ inputs.");
    }

    const exactShaJob = text.slice(
      text.indexOf("  exact-sha-gate:"),
      text.indexOf("\n  package-cli:"),
    );
    const dryRunJob = text.slice(
      text.indexOf("  dry-run:"),
      text.indexOf("\n  publish:"),
    );
    const publishJob = text.slice(text.indexOf("  publish:"));
    expect(exactShaJob).toContain("if: ${{ github.event_name == 'push' }}");

    const provenanceStep = text.slice(
      text.indexOf("- name: Verify published CLI npm provenance"),
      text.indexOf("- name: Upload public npm readback evidence"),
    );
    const normalizedProvenanceStep = provenanceStep
      .replace(/\\\r?\n\s*/g, " ")
      .replace(/\s+/g, " ");
    const installCommand =
      'npm install --ignore-scripts --no-audit --no-fund --prefer-online --registry=https://registry.npmjs.org "chainlesschain@$VERSION"';
    expect(normalizedProvenanceStep).toContain(installCommand);
    expect(
      normalizedProvenanceStep.indexOf("for ATTEMPT in {1..30}"),
    ).toBeLessThan(normalizedProvenanceStep.indexOf(installCommand));
    expect(provenanceStep).toContain(
      "Published chainlesschain@$VERSION is not installable yet",
    );
    expect(provenanceStep).toContain(
      "node_modules/.bin/cc agent --capabilities",
    );
    expect(provenanceStep).toContain(
      "Published chainlesschain@$VERSION cannot start the Agent command",
    );
    expect(dryRunJob).toContain(
      "if: ${{ github.event_name == 'workflow_dispatch' && needs.test.result == 'success' }}",
    );
    expect(publishJob).toContain(
      "if: ${{ github.event_name == 'push' && needs.exact-sha-gate.result == 'success' && needs.package-cli.result == 'success' }}",
    );
    expect(publishJob).not.toContain("needs.test.result");

    const packageJobStart = text.indexOf("  package-cli:");
    const packageJob = text.slice(
      packageJobStart,
      text.indexOf("\n  dry-run:", packageJobStart),
    );
    const beforePack = packageJob.slice(
      0,
      packageJob.indexOf("npm pack --json"),
    );
    const packageCommands = beforePack
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter(Boolean);
    const cliPackage = JSON.parse(
      fs.readFileSync(
        path.join(repositoryRoot, "packages", "cli", "package.json"),
        "utf8",
      ),
    );
    const prepublishCommands = cliPackage.scripts.prepublishOnly
      .split(/\s*&&\s*/u)
      .filter(Boolean);
    expect(prepublishCommands).toContain("npm run build:web-panel");
    for (const command of prepublishCommands) {
      if (command === "npm run build:web-panel") continue;
      expect(packageCommands).toContain(command);
    }
    expect(packageCommands).toContain("npm run build:web-panel:force");
    expect(packageCommands).not.toContain("npm run build:web-panel");
    expect(packageJob.indexOf("npm run build:web-panel:force")).toBeLessThan(
      packageJob.indexOf("npm pack --json"),
    );
    expect(packageJob).toContain("ci-install-cli-production-deps.sh");
    expect(packageJob).toContain("--pack-candidates");
    expect(packageJob).toContain('INTERNAL_CANDIDATES+=("$candidate")');
    expect(packageJob).toContain("--no-audit --no-fund");
    expect(packageJob.indexOf("--pack-candidates")).toBeLessThan(
      packageJob.lastIndexOf("npm sbom --package-lock-only"),
    );
    expect(packageJob.indexOf("npm pack --json")).toBeLessThan(
      packageJob.indexOf("npm-release-artifact.mjs create"),
    );
    expect(packageJob).toContain("PACK_METADATA=$(mktemp)");
    expect(packageJob).toContain(
      "VERSION=$(node -p \"require('./packages/cli/package.json').version\")",
    );
    expect(packageJob).toContain('readFileSync(process.argv[1], "utf8")');
    expect(packageJob).not.toContain("JSON.parse(process.argv[1])");

    const cliPublish = text.slice(
      text.indexOf('- name: "Publish chainlesschain (CLI)"'),
      text.indexOf("      - name: Publish summary"),
    );
    const cliReadbackLoop = "for ATTEMPT in {1..90}; do";
    expect(cliPublish).toContain('find "$GITHUB_WORKSPACE/release-artifacts"');
    expect(cliPublish).not.toContain("TARBALL=$(find release-artifacts");
    expect(cliPublish).toContain(cliReadbackLoop);
    expect(cliPublish).toContain("after 90 attempts");
    expect(cliPublish).toContain(
      "Registry has not exposed chainlesschain@$PKG_VER yet",
    );
    expect(cliPublish).toContain('test -n "$REGISTRY_TARBALL"');
    expect(cliPublish.indexOf("npm-release-artifact.mjs verify")).toBeLessThan(
      cliPublish.indexOf('npm publish "$TARBALL"'),
    );
    expect(cliPublish.indexOf('npm publish "$TARBALL"')).toBeLessThan(
      cliPublish.indexOf(cliReadbackLoop),
    );
    expect(cliPublish.indexOf(cliReadbackLoop)).toBeLessThan(
      cliPublish.lastIndexOf("npm-release-artifact.mjs verify"),
    );
    expect(text).toContain("Verify published CLI npm provenance");
    expect(text).toContain(
      "Verify published Agent SDK registry bytes and npm provenance",
    );
    expect(text).toContain(
      "Verify published Session Core registry bytes and npm provenance",
    );
    expect(text).toContain(
      "Verify Agent Protocol registry bytes and npm provenance",
    );
    expect(text).not.toContain(
      "if: steps.agent-sdk-publish.outputs.published == 'true'",
    );
    expect(text).not.toContain(
      "if: steps.context-memory-kernel-publish.outputs.published == 'true'",
    );
    expect(text).toContain(
      '"$AUDIT_JSON" "$SDK_VERSION" "$GITHUB_SHA" "$EXPECTED_REF" "$SDK_SHA512" "$SDK_NAME"',
    );
    expect(text).toContain("agent-protocol-npm-provenance.json");
    expect(text).toContain("agent-sdk-npm-provenance.json");
    expect(text).toContain(
      "npm audit signatures --include-attestations --json",
    );
    expect(text).toContain("verify-npm-release-provenance.mjs");
    expect(text.match(/--trusted-anchor/gu)).toHaveLength(4);
    expect(text.match(/verify-npm-reused-package-tree\.mjs/gu)).toHaveLength(4);
    expect(
      text.match(/if \[ "\$PUBLISHED" = "false" \]; then MAX_ATTEMPTS=1; fi/gu),
    ).toHaveLength(4);
    expect(text).toContain("id: agent-protocol-publish");
    for (const packagePath of [
      "packages/agent-protocol",
      "packages/session-core",
      "packages/context-memory-kernel",
      "packages/agent-sdk",
    ]) {
      expect(text).toContain(
        `"$PROVENANCE_OUTPUT" "$GITHUB_SHA" ${packagePath}`,
      );
    }
    expect(text).toContain("chainlesschain-npm-readback-${{ github.sha }}");
  });

  it("runs authoritative release gates with ref-safe CLI concurrency", () => {
    const cliCi = workflow("cli-ci.yml");
    expect(cliCi).not.toContain('- "v-npm-*"');
    expect(cliCi).not.toContain('- "cli-v*"');
    expect(cliCi).not.toContain('- "v*"');
    expect(cliCi).toContain(
      "github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number)",
    );
    expect(cliCi).toContain(
      "github.event_name == 'push' && format('branch-{0}', github.ref)",
    );
    expect(cliCi).not.toContain("format('tag-{0}', github.ref)");
    expect(cliCi).toContain("format('run-{0}', github.run_id)");
    expect(cliCi).not.toContain(
      "group: ${{ github.workflow }}-${{ github.event.pull_request.head.sha || github.sha }}",
    );

    const strict = workflow("cli-strict-sandbox.yml");
    expect(strict).not.toContain('- "v*"');
    expect(strict).not.toContain('- "cli-v*"');
  });

  it("allows enough time for the full exact-SHA CI matrix before publishing", () => {
    expect(workflow("npm-publish.yml")).toContain(
      'CC_RELEASE_GATE_WAIT_MS: "10800000"',
    );
  });

  it("keeps ancestor test reuse local to the npm release gate", () => {
    const npm = workflowJob(workflow("npm-publish.yml"), "exact-sha-gate");
    expect(npm).toContain("fetch-depth: 0");
    expect(npm).toContain("checks: read");
    expect(npm).toContain(
      "CC_RELEASE_REUSE_EVIDENCE: .github/cli-npm-verified-evidence.json",
    );
    expect(workflow("cli-native-release.yml")).not.toContain(
      "CC_RELEASE_REUSE_EVIDENCE",
    );
  });

  it("lets the npm release operator start Linux and Windows checks without waiting on macOS", () => {
    const enable =
      "github.event_name == 'workflow_dispatch' && inputs.defer_macos";
    const cli = workflow("cli-ci.yml");
    const strict = workflow("cli-strict-sandbox.yml");
    for (const text of [cli, strict]) {
      expect(text).toContain("defer_macos:");
      expect(text).toContain(`os: \${{ ${enable} && 'macos-15' || '' }}`);
      expect(workflowJob(text, "docs-scope")).toContain(
        "Scoped documentation check (macOS deferred for npm)",
      );
    }
    const verify = workflowJob(cli, "verify-cli");
    expect(verify).toContain("needs.test-ubuntu.result == 'success'");
    expect(verify).toContain("needs.test-windows.result == 'success'");
    expect(workflowJob(cli, "test-macos")).toContain(`!(${enable})`);
    expect(workflowJob(strict, "macos-latest-capability")).toContain(
      `!(${enable})`,
    );
    expect(
      workflowJob(workflow("npm-publish.yml"), "exact-sha-gate"),
    ).toContain('CC_RELEASE_ALLOW_MACOS_CAPACITY_EXCEPTION: "true"');
  });

  it("checks out and verifies the exact event commit in both CLI release gates", () => {
    const eventSha = "${{ github.event.pull_request.head.sha || github.sha }}";
    const cliCi = workflow("cli-ci.yml");
    const reusable = workflow("_cli-test.yml");
    const strict = workflow("cli-strict-sandbox.yml");

    expect(cliCi.split(`commit_sha: ${eventSha}`)).toHaveLength(5);
    expect(cliCi.split(`ref: ${eventSha}`)).toHaveLength(7);
    expect(cliCi.match(/name: Verify exact source identity/gu)).toHaveLength(7);
    expect(cliCi).toContain(`CC_PM_RECOVERY_EXPECTED_SHA: ${eventSha}`);
    expect(cliCi).toContain("ref: ${{ env.CC_PM_RECOVERY_EXPECTED_SHA }}");

    expect(reusable).toContain("commit_sha:\n");
    expect(reusable).toContain('description: "Exact full caller commit SHA"');
    expect(
      reusable.match(/ref: \$\{\{ inputs\.commit_sha \}\}/gu),
    ).toHaveLength(3);
    expect(reusable.match(/name: Verify exact source identity/gu)).toHaveLength(
      3,
    );

    expect(strict.split(`ref: ${eventSha}`)).toHaveLength(4);
    expect(strict.match(/name: Verify exact source identity/gu)).toHaveLength(
      3,
    );
    expect(strict).toContain("runs-on: ubuntu-24.04-arm");
    expect(strict).toContain('test "$RUNNER_ARCH" = ARM64');
  });

  it("enables Windows long paths before the CLI documentation preflight checks out the repository", () => {
    for (const name of ["cli-ci.yml", "cli-strict-sandbox.yml"]) {
      expect(workflowJob(workflow(name), "docs-scope")).toContain(
        "use_windows_runner: true",
      );
    }
    const preflight = workflowJob(
      workflow("_scoped-docs-check.yml"),
      "validate",
    );
    expect(preflight).toContain(
      "runs-on: ${{ inputs.use_windows_runner && 'windows-latest' || 'ubuntu-latest' }}",
    );
    expect(preflight).toMatch(
      /if: runner\.os == 'Windows'\n\s+run: git config --global core\.longpaths true\n\s+- uses: actions\/checkout@/u,
    );
  });

  it("runs the complete native campaign contract on three hosts before CLI test fan-out", () => {
    const ci = workflow("cli-ci.yml");
    const preflight = workflowJob(ci, "native-campaign-preflight");
    expect(preflight).toContain("needs: [docs-scope, pdh-native-tests]");
    expect(preflight).toContain("needs.docs-scope.result == 'success'");
    expect(preflight).toContain("needs.pdh-native-tests.result == 'success'");
    expect(preflight).toContain(
      "needs.docs-scope.outputs.docs_only == 'false'",
    );
    expect(preflight).toContain("fail-fast: false");
    expect(preflight).toContain("os: [ubuntu-latest, windows-latest]");
    expect(preflight).toContain("runs-on: ${{ matrix.os }}");
    expect(preflight).toContain(
      "ref: ${{ github.event.pull_request.head.sha || github.sha }}",
    );
    expect(preflight).toContain("fetch-depth: 0");
    expect(preflight).toContain("name: Verify exact source identity");
    expect(preflight).toContain('node-version: "22.22.2"');
    expect(preflight).toContain("distribution: temurin");
    expect(preflight).toContain('java-version: "21"');
    expect(preflight).toContain("actions/setup-python@v6");
    expect(preflight).toContain('python-version: "3.12"');
    expect(preflight).toContain("uses: ./.github/actions/setup-node-deps");
    expect(preflight).not.toContain("continue-on-error:");
    const commands = literalRunBlocks(preflight).filter(
      (run) =>
        run.trim().startsWith("node --test") &&
        run.includes(
          "packages/cli/test-node/verify01-native-task-campaign.node-test.mjs",
        ),
    );
    expect(commands).toHaveLength(1);
    expect(commands[0].trim().split(/\s+/u)).toEqual([
      "node",
      "--test",
      "packages/cli/test-node/verify01-native-task-campaign.node-test.mjs",
      "packages/cli/test-node/verify01-release-candidate-replay.node-test.mjs",
      "packages/cli/test-node/verify01-project-revision.node-test.mjs",
      "packages/cli/test-node/verify01-errata-six-behavior.node-test.mjs",
      "packages/cli/test-node/verify01-prerelease-package-set.node-test.mjs",
      "packages/cli/test-node/verify01-native-subset.node-test.mjs",
      "packages/cli/test-node/verify01-native-retest-plan.node-test.mjs",
      "packages/cli/test-node/verify01-native-retest-round.node-test.mjs",
      "packages/cli/test-node/verify01-native-retest-supersession.node-test.mjs",
      "packages/cli/test-node/verify01-native-task-checker.node-test.mjs",
      "packages/cli/test-node/verify01-lk-followup.node-test.mjs",
      "packages/cli/test-node/verify01-failure-diagnostics.node-test.mjs",
      "packages/cli/test-node/verify01-native-acceptance-report.node-test.mjs",
      "packages/cli/test-node/verify01-fetch-diagnostics.node-test.mjs",
      "packages/cli/test-node/verify01-legacy-windows-tar.node-test.mjs",
      "packages/cli/test-node/verify01-vscode-composer.node-test.mjs",
      "packages/cli/test-node/verify01-ide-terminal.node-test.mjs",
      "packages/cli/test-node/verify01-cli-ide-improvements.node-test.mjs",
      "packages/cli/test-node/verify01-volcengine-diagnostic-broker.node-test.mjs",
      "packages/cli/test-node/verify01-volcengine-output-limits.node-test.mjs",
      "packages/cli/test-node/verify01-volcengine-generation-recovery.node-test.mjs",
      "packages/cli/test-node/verify01-sol-relative-token-budget.node-test.mjs",
      "packages/jetbrains-plugin/scripts/verify01-native-task-adapter.test.mjs",
      "scripts/__tests__/verify01-gradle-bootstrap.test.mjs",
    ]);
    expect(
      occurrences(
        ci,
        "Verify native campaign dispatch and acceptance preflight without provider execution",
      ),
    ).toBe(1);
    expect(ci).toContain(
      "Verify macOS native campaign dispatch and acceptance preflight",
    );
    expect(workflowJob(ci, "verify-cli")).not.toContain(
      "verify01-native-task-campaign.node-test.mjs",
    );
    for (const job of ["test-ubuntu", "test-windows", "test-macos"]) {
      const caller = workflowJob(ci, job);
      expect(caller).toContain(
        "needs: [docs-scope, source-review-preflight, native-campaign-preflight]",
      );
      expect(caller).toContain(
        "needs.source-review-preflight.result == 'success'",
      );
      expect(caller).toContain(
        "needs.native-campaign-preflight.result == 'success'",
      );
      expect(caller).not.toContain("continue-on-error:");
    }
  });

  it("runs all installed assisted regressions on the three exact-source hosts", () => {
    const verification = workflowJob(workflow("cli-ci.yml"), "verify-cli");
    expect(verification).toContain(
      "os: [ubuntu-latest, windows-latest, macos-15]",
    );
    expect(verification).toContain(
      "ref: ${{ github.event.pull_request.head.sha || github.sha }}",
    );
    const step = verification
      .split(
        "- name: Verify assisted pricing, pagination, history, attachment and launch policy regressions",
      )[1]
      ?.split(/\n {6}- /u)[0];
    expect(step).toBeDefined();
    expect(step).toContain("working-directory: packages/cli");
    expect(step).toContain("npx vitest run");
    for (const id of ["04", "07", "08", "09", "10", "13", "36"]) {
      expect(step).toContain(`__tests__/verify-${id}.test.js`);
      expect(
        fs.existsSync(
          path.join(
            repositoryRoot,
            `packages/cli/__tests__/verify-${id}.test.js`,
          ),
        ),
      ).toBe(true);
    }
    expect(step).not.toMatch(
      /continue-on-error|--passWithNoTests|--testNamePattern/u,
    );
  });

  it("gates Core DB and Session Core on all exact-SHA CLI verification platforms", () => {
    const ci = workflow("cli-ci.yml");
    const verification = ci
      .split("  verify-cli:")[1]
      .split("  pack-linux-dryrun:")[0];
    expect(verification).toContain(
      "os: [ubuntu-latest, windows-latest, macos-15]",
    );
    expect(verification).toContain(
      "ref: ${{ github.event.pull_request.head.sha || github.sha }}",
    );
    for (const name of ["core-db", "session-core"]) {
      expect(verification).toContain(
        `working-directory: packages/${name}\n        run: npm test -- --maxWorkers=1`,
      );
      expect(ci.split(`- "packages/${name}/**"`)).toHaveLength(3);
    }
    expect(verification).not.toContain("continue-on-error:");
  });

  it("keeps the CLI child release pins and workspace lock metadata consistent", () => {
    const read = (relative) =>
      JSON.parse(fs.readFileSync(path.join(repositoryRoot, relative), "utf8"));
    const cli = read("packages/cli/package.json");
    const lock = read("package-lock.json");
    expect(lock.packages["packages/cli"].version).toBe(cli.version);
    for (const dir of ["core-db", "session-core"]) {
      const child = read(`packages/${dir}/package.json`);
      expect(cli.dependencies[child.name]).toBe(child.version);
      expect(lock.packages["packages/cli"].dependencies[child.name]).toBe(
        child.version,
      );
      expect(lock.packages[`packages/${dir}`].version).toBe(child.version);
    }
  });

  it("keeps generic workspace publishing outside the CLI release authority", () => {
    const generic = workflow("workspace-npm-publish.yml");
    const detector = fs.readFileSync(
      path.join(
        repositoryRoot,
        "scripts",
        "ci",
        "detect-publishable-packages.mjs",
      ),
      "utf8",
    );

    expect(generic).toContain("name: Publish workspace packages to npm");
    expect(generic).toContain('- "v-packages-*"');
    expect(generic).toContain('- "v[0-9]*.*.*"');
    expect(generic).not.toContain('- "v*"');
    expect(generic).toContain('[ "$pkg_dir" = "cli" ]');
    expect(generic).toContain('[ "$PKG_NAME" = "chainlesschain" ]');
    expect(generic).toContain('[ "$pkg_dir" = "agent-sdk" ]');
    expect(generic).toContain('[ "$PKG_NAME" = "@chainlesschain/agent-sdk" ]');
    expect(generic).toContain('[ "$pkg_dir" = "context-memory-kernel" ]');
    expect(generic).toContain(
      '[ "$PKG_NAME" = "@chainlesschain/context-memory-kernel" ]',
    );
    expect(detector).toContain('"@chainlesschain/agent-sdk",');
    expect(detector).toContain('"@chainlesschain/context-memory-kernel",');
    expect(detector).toContain('"context-memory-kernel",');
    expect(detector).toContain(
      "must use the dedicated exact-SHA CLI/Agent SDK/Context Memory release workflow",
    );
  });

  it("allows PyPI's public index to converge before failing release smoke", () => {
    const smoke = workflow("python-agent-sdk-pypi-smoke.yml");
    expect(smoke).toContain("timeout-minutes: 10");
    expect(smoke).toContain("for attempt in $(seq 1 18)");
    expect(smoke).toContain("--no-cache-dir");
    expect(smoke).toContain('if [[ "$attempt" == "18" ]]');
  });

  it("makes product releases consume, never create, an authorized CLI release", () => {
    const product = workflow("release.yml");
    expect(product).toContain("verify-cli-release:");
    expect(product).toContain("Verify authorized CLI release precondition");
    expect(product).toContain('TAG="v-npm-${VERSION//./-}"');
    expect(product).toContain('git show "${TAG}:packages/cli/package.json"');
    expect(product).toContain('git checkout --detach "$TAG_SHA"');
    expect(product).toContain('GITHUB_SHA="$TAG_SHA"');
    expect(product).toContain("verify-release-gates.mjs");
    expect(product).toContain("npm audit signatures --include-attestations");
    expect(product).toContain("verify-npm-release-provenance.mjs");
    expect(product).toContain("cli-npm-provenance.json");
    const precondition = workflowJob(product, "verify-cli-release");
    expect(precondition).toContain(
      "Require public paired IDE releases before mobile and PC builds",
    );
    expect(precondition).toContain("scripts/verify-ide-marketplace.mjs");
    expect(precondition).toContain("['open-vsx', vscode.version");
    expect(precondition).toContain("['jetbrains', jetbrainsVersion");
    expect(precondition).not.toContain("--allow-pending");
    expect(workflowJob(product, "publish-deps")).toContain(
      "needs: [verify-cli-release]",
    );
    expect(product).not.toContain("Registry gitHead does not match");
    expect(product).not.toContain(
      'npm view "chainlesschain@${VERSION}" gitHead',
    );
    expect(product).toContain(
      "needs: [create-release, verify-cli-release, update-changelog]",
    );
    expect(product).not.toContain("publish-cli:");
    expect(product).not.toContain("- name: Publish CLI to npm");
    expect(product).not.toContain("skip_tests");
  });

  it("revalidates public npm bytes against the immutable attested run", () => {
    const readback = workflow("cli-npm-release-readback.yml");
    expectExternalActionsPinned(readback);
    expect(readback).toContain("workflow_dispatch:");
    expect(readback).toContain("pull_request:");
    expect(readback).toContain("actions: read");
    expect(readback).toContain(
      'if [ "${{ github.event_name }}" = "pull_request" ]',
    );
    expect(readback).toContain("npm view chainlesschain version");
    expect(readback).toContain(
      "npm audit signatures --include-attestations --json",
    );
    expect(readback).toContain("verify-npm-release-provenance.mjs");
    expect(readback).toContain(
      "actions/download-artifact@018cc2cf5baa6db3ef3c5f8a56943fffe632ef53",
    );
    expect(readback).toContain("REQUESTED_VERSION: ${{ inputs.version }}");
    expect(readback).not.toContain('VERSION="${{ inputs.version }}"');
    for (const block of literalRunBlocks(readback)) {
      expect(block).not.toContain("${{ inputs.version }}");
    }
    expect(readback).toContain(
      "run-id: ${{ steps.provenance.outputs.run_id }}",
    );
    expect(readback).toContain("verify-npm-registry-readback.mjs");
    expect(readback).toContain('CC_RELEASE_COMMIT="$TAG_SHA"');
    expect(readback).toContain("chainlesschain-npm-readback.json");
    expect(readback).not.toContain("NPM_TOKEN");
  });

  it("binds independent npm readback to the publishing repository and signed tag commit", () => {
    const readback = workflowJob(
      workflow("cli-npm-release-readback.yml"),
      "public-readback",
    );
    const provenance = readback
      .split(
        "      - name: Verify public registry bytes and signed provenance",
      )[1]
      ?.split("      - name:")[0];
    expect(provenance).toBeTypeOf("string");
    const environment = readback.match(/^ {4}env:\n((?: {6}.*\n)+)/mu)?.[1];
    expect(environment).toContain(
      "CC_NPM_RELEASE_REPOSITORY: https://github.com/${{ github.repository }}",
    );
    expect(provenance).toContain(
      "npm audit signatures --include-attestations --json",
    );
    expect(provenance).toContain(
      '"$AUDIT_ROOT/npm-signatures.json" "$VERSION" "$TAG_SHA" "refs/tags/$TAG" "$REGISTRY_SHA512"',
    );
    expect(provenance).not.toContain("--trusted-anchor");
    expect(readback).toContain('TAG_SHA=$(git rev-parse "${TAG}^{commit}")');
    expect(readback).toContain("repository: ${{ github.repository }}");
    expect(readback).toContain(
      "run-id: ${{ steps.provenance.outputs.run_id }}",
    );
    expect(readback.match(/CC_NPM_RELEASE_REPOSITORY:/gu)).toHaveLength(1);
    const byteReadback = readback
      .split(
        "      - name: Prove registry tarball is the immutable workflow artifact",
      )[1]
      ?.split("      - name:")[0];
    expect(byteReadback).toContain('CC_RELEASE_COMMIT="$TAG_SHA"');
    expect(byteReadback).toContain("verify-npm-registry-readback.mjs");
    expect(byteReadback).toContain(
      "readback/chainlesschain-npm-provenance.json",
    );
  });

  it("keeps local generic publish scripts outside the CLI authority", () => {
    for (const name of ["npm-publish.js", "npm-publish.mjs"]) {
      const source = fs.readFileSync(
        path.join(repositoryRoot, "scripts", name),
        "utf8",
      );
      const order = source.match(/const publishOrder = \[([\s\S]*?)\];/u)?.[1];
      expect(order, name).toBeTypeOf("string");
      expect(order, name).not.toMatch(/["']cli["']/u);
      expect(source, name).toContain("protected-cli-package");
      expect(source, name).toContain("v-npm exact-SHA workflow");
    }
  });

  it("excludes the CLI, Agent SDK, and Context Memory Kernel from generic publishing", () => {
    const tempRoot = fs.realpathSync.native(
      fs.mkdtempSync(path.join(os.tmpdir(), "cc-generic-publish-")),
    );

    try {
      const scriptDir = path.join(tempRoot, "scripts", "ci");
      const cliDir = path.join(tempRoot, "packages", "cli");
      const agentSdkDir = path.join(tempRoot, "packages", "agent-sdk");
      const contextMemoryDir = path.join(
        tempRoot,
        "packages",
        "context-memory-kernel",
      );
      const coreDir = path.join(tempRoot, "packages", "core-env");
      fs.mkdirSync(scriptDir, { recursive: true });
      fs.mkdirSync(cliDir, { recursive: true });
      fs.mkdirSync(agentSdkDir, { recursive: true });
      fs.mkdirSync(contextMemoryDir, { recursive: true });
      fs.mkdirSync(coreDir, { recursive: true });
      fs.copyFileSync(
        path.join(
          repositoryRoot,
          "scripts",
          "ci",
          "detect-publishable-packages.mjs",
        ),
        path.join(scriptDir, "detect-publishable-packages.mjs"),
      );
      fs.writeFileSync(
        path.join(cliDir, "package.json"),
        JSON.stringify({ name: "chainlesschain", version: "9.9.9" }),
      );
      fs.writeFileSync(
        path.join(agentSdkDir, "package.json"),
        JSON.stringify({
          name: "@chainlesschain/agent-sdk",
          version: "9.9.9",
        }),
      );
      fs.writeFileSync(
        path.join(contextMemoryDir, "package.json"),
        JSON.stringify({
          name: "@chainlesschain/context-memory-kernel",
          version: "9.9.9",
        }),
      );
      fs.writeFileSync(
        path.join(coreDir, "package.json"),
        JSON.stringify({ name: "@chainlesschain/core-env", version: "9.9.9" }),
      );

      const script = path.join(scriptDir, "detect-publishable-packages.mjs");
      const tagRun = spawnSync(process.execPath, [script], {
        cwd: tempRoot,
        encoding: "utf8",
        env: {
          ...process.env,
          GITHUB_REF: "refs/tags/v-packages-smoke",
          GITHUB_OUTPUT: path.join(tempRoot, "tag-output.txt"),
        },
      });
      expect(tagRun.status, tagRun.stderr).toBe(0);
      expect(
        fs.readFileSync(path.join(tempRoot, ".publish-order.txt"), "utf8"),
      ).toBe("core-env\n");
      expect(tagRun.stdout).not.toContain("chainlesschain@9.9.9");
      expect(tagRun.stdout).not.toContain("@chainlesschain/agent-sdk@9.9.9");
      expect(tagRun.stdout).not.toContain(
        "@chainlesschain/context-memory-kernel@9.9.9",
      );

      for (const [index, requested] of [
        "chainlesschain@9.9.9",
        "@chainlesschain/agent-sdk@9.9.9",
        "@chainlesschain/context-memory-kernel@9.9.9",
      ].entries()) {
        const explicitRun = spawnSync(process.execPath, [script], {
          cwd: tempRoot,
          encoding: "utf8",
          env: {
            ...process.env,
            GITHUB_REF: "refs/heads/main",
            GITHUB_OUTPUT: path.join(tempRoot, `manual-output-${index}.txt`),
            INPUT_VERSION: requested,
          },
        });
        expect(explicitRun.status, requested).toBe(1);
        expect(explicitRun.stderr, requested).toContain(
          "must use the dedicated exact-SHA CLI/Agent SDK/Context Memory release workflow",
        );
      }
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  }, 15_000);

  it("runs the complete MCP recovery authority matrix in the strict gate", () => {
    const text = workflow("cli-strict-sandbox.yml");
    const jobsStart = text.indexOf("\njobs:");
    expect(jobsStart).toBeGreaterThan(0);
    const triggers = text.slice(0, jobsStart);
    const jobs = text.slice(jobsStart);

    for (const source of [
      "packages/cli/src/lib/mcp-call-ledger-store.js",
      "packages/cli/src/lib/mcp-call-ledger.js",
      "packages/cli/src/lib/mcp-host-recovery-runtime.js",
      "packages/cli/src/lib/mcp-ledger-recovery-admission.js",
      "packages/cli/src/lib/mcp-recovery-adjudication.js",
      "packages/cli/src/lib/session-host-lease.js",
      "packages/cli/__tests__/fixtures/session-host-lease-child.mjs",
      "packages/cli/src/lib/cowork-task-runner.js",
      "packages/cli/src/commands/session.js",
      "packages/cli/src/commands/session-mcp-recovery.js",
      "packages/cli/src/runtime/agent-core.js",
      "packages/cli/src/repl/agent-repl.js",
      "packages/cli/src/gateways/ws/session-protocol.js",
      "packages/cli/src/gateways/ws/ws-agent-handler.js",
    ]) {
      expect(triggers).toContain(`- "${source}"`);
    }

    for (const testFile of [
      "__tests__/unit/mcp-call-ledger.test.js",
      "__tests__/unit/mcp-call-ledger-store.test.js",
      "__tests__/unit/mcp-host-recovery-runtime.test.js",
      "__tests__/unit/mcp-ledger-recovery-admission.test.js",
      "__tests__/unit/mcp-recovery-adjudication.test.js",
      "__tests__/unit/mcp-recovery-adjudication-store.test.js",
      "__tests__/unit/session-host-lease.test.js",
      "__tests__/unit/session-mcp-recovery.test.js",
      "__tests__/unit/agent-core-mcp-ledger.test.js",
      "__tests__/unit/agent-repl.test.js",
      "__tests__/unit/headless-runner-mcp-ledger.test.js",
      "__tests__/unit/cowork-task-runner.test.js",
      "__tests__/unit/ws-runtime-events.test.js",
      "__tests__/integration/ws-bridge-side-effect-resume.test.js",
      "__tests__/integration/parity-mcp-invoke.test.js",
    ]) {
      expect(triggers).toContain(`packages/cli/${testFile}`);
      expect(jobs).toContain(testFile);
    }
  });

  it("runs the materialized MCP capsule live chain in the strict gate", () => {
    const text = workflow("cli-strict-sandbox.yml");
    const jobsStart = text.indexOf("\njobs:");
    expect(jobsStart).toBeGreaterThan(0);
    const triggers = text.slice(0, jobsStart);
    const pullRequestStart = triggers.indexOf("\n  pull_request:");
    const dispatchStart = triggers.indexOf("\n  workflow_dispatch:");
    expect(pullRequestStart).toBeGreaterThan(0);
    expect(dispatchStart).toBeGreaterThan(pullRequestStart);
    const pushTriggers = triggers.slice(0, pullRequestStart);
    const pullRequestTriggers = triggers.slice(pullRequestStart, dispatchStart);

    for (const source of [
      "packages/cli/__tests__/integration/mcp-materialized-capsule-sandbox-live.test.js",
      "packages/cli/__tests__/fixtures/mcp-materialized-capsule-live-server.cjs",
      "packages/cli/__tests__/fixtures/mcp-materialized-capsule-child-contract.cjs",
    ]) {
      expect(pushTriggers.split(`- "${source}"`).length - 1).toBe(1);
      expect(pullRequestTriggers.split(`- "${source}"`).length - 1).toBe(1);
    }

    const strictJobStart = text.indexOf("\n  strict-platform:", jobsStart);
    expect(strictJobStart).toBeGreaterThan(jobsStart);
    const strictJob = text.slice(strictJobStart);
    expect(strictJob).toContain("os: [ubuntu-24.04, macos-15, windows-latest]");
    const stepStart = strictJob.indexOf(
      "\n      - name: Run native ProcessExecutionBroker strict boundary",
    );
    expect(stepStart).toBeGreaterThan(0);
    const nextStepStart = strictJob.indexOf("\n      - name:", stepStart + 1);
    expect(nextStepStart).toBeGreaterThan(stepStart);
    const liveStep = strictJob.slice(stepStart, nextStepStart);
    expect(liveStep).toContain("id: strict-native-boundary");
    expect(liveStep).toContain("working-directory: packages/cli");
    expect(liveStep).toContain('CC_SANDBOX_LIVE: "1"');
    expect(liveStep).not.toMatch(/^\s+if:/m);
    expect(liveStep).toContain(
      "__tests__/integration/mcp-materialized-capsule-sandbox-live.test.js",
    );
  });

  it("triggers the strict gate when either native loader fixture changes", () => {
    const text = workflow("cli-strict-sandbox.yml");
    const jobsStart = text.indexOf("\njobs:");
    expect(jobsStart).toBeGreaterThan(0);
    const triggers = text.slice(0, jobsStart);
    const pullRequestStart = triggers.indexOf("\n  pull_request:");
    const dispatchStart = triggers.indexOf("\n  workflow_dispatch:");
    expect(pullRequestStart).toBeGreaterThan(0);
    expect(dispatchStart).toBeGreaterThan(pullRequestStart);
    const pushTriggers = triggers.slice(0, pullRequestStart);
    const pullRequestTriggers = triggers.slice(pullRequestStart, dispatchStart);

    for (const fixture of [
      "packages/cli/__tests__/fixtures/process-broker-linux-bwrap-native-live.c",
      "packages/cli/__tests__/fixtures/process-broker-linux-bwrap-native-dlopen-library.c",
    ]) {
      expect(pushTriggers.split(`- "${fixture}"`).length - 1).toBe(1);
      expect(pullRequestTriggers.split(`- "${fixture}"`).length - 1).toBe(1);
    }
  });

  it("runs the session resource budget authority in the strict gate", () => {
    const text = workflow("cli-strict-sandbox.yml");
    const jobsStart = text.indexOf("\njobs:");
    expect(jobsStart).toBeGreaterThan(0);
    const triggers = text.slice(0, jobsStart);
    const jobs = text.slice(jobsStart);
    const pullRequestStart = triggers.indexOf("\n  pull_request:");
    const dispatchStart = triggers.indexOf("\n  workflow_dispatch:");
    expect(pullRequestStart).toBeGreaterThan(0);
    expect(dispatchStart).toBeGreaterThan(pullRequestStart);
    const pushTriggers = triggers.slice(0, pullRequestStart);
    const pullRequestTriggers = triggers.slice(pullRequestStart, dispatchStart);

    for (const source of [
      "packages/cli/src/lib/session-resource-budget.js",
      "packages/cli/src/lib/cost-budget.js",
      "packages/cli/src/lib/llm-pricing.js",
      "packages/cli/src/lib/sub-agent-context.js",
      "packages/cli/src/lib/sub-agent-registry.js",
      "packages/cli/src/lib/agent-team/team-runner.js",
      "packages/cli/src/harness/background-task-manager.js",
      "packages/cli/src/runtime/agent-core.js",
    ]) {
      expect(pushTriggers).toContain(`- "${source}"`);
      expect(pullRequestTriggers).toContain(`- "${source}"`);
    }

    for (const testFile of [
      "__tests__/unit/session-resource-budget.test.js",
      "__tests__/unit/sub-agent-session-budget.test.js",
      "__tests__/unit/background-task-manager.test.js",
      "__tests__/unit/background-task-session-budget.test.js",
      "__tests__/unit/sub-agent-registry.test.js",
      "__tests__/unit/team-runner-session-budget.test.js",
      "__tests__/unit/agent-core.test.js",
    ]) {
      expect(pushTriggers).toContain(`packages/cli/${testFile}`);
      expect(pullRequestTriggers).toContain(`packages/cli/${testFile}`);
      expect(jobs).toContain(testFile);
    }
  });

  it("requires all six signed native targets before publishing", () => {
    const text = workflow("cli-native-release.yml");
    expect(text).toMatch(
      /Build standalone CLI with trusted update key\s+shell: bash\s+env:\s+PKG_CACHE_PATH: \$\{\{ runner\.temp \}\}\/pkg-cache\s+TEMP: \$\{\{ runner\.temp \}\}\s+TMP: \$\{\{ runner\.temp \}\}/u,
    );
    expect(text).toMatch(
      /Build fixed Linux process supervision asset\s+if: runner\.os == 'Linux'[\s\S]*?build-linux-subreaper\.mjs[\s\S]*?--out packages\/cli\/src\/assets\/linux-subreaper[\s\S]*?--commit "\$\{\{ github\.sha \}\}"[\s\S]*?Build standalone CLI with trusted update key/u,
    );
    const signedInstallGate = fs.readFileSync(
      path.join(
        repositoryRoot,
        "packages",
        "cli",
        "scripts",
        "native-signed-install-gate.mjs",
      ),
      "utf8",
    );
    for (const target of [
      "node22-linux-x64",
      "node22-linux-arm64",
      "node22-win-x64",
      "node22-win-arm64",
      "node22-macos-x64",
      "node22-macos-arm64",
    ]) {
      expect(text).toContain(target);
    }
    for (const runner of [
      "ubuntu-latest",
      "ubuntu-24.04-arm",
      "windows-latest",
      "windows-11-arm",
      "macos-15-intel",
      "macos-15",
    ]) {
      expect(text).toContain(`os: ${runner}`);
    }
    expect(text).toContain("Verify real native target host");
    expect(text).toContain("Require a published pkg base binary");
    expect(text).toContain("--node-range node22");
    expect(text).toContain("--force-fetch");
    expect(text).not.toContain("node20-");
    expect(text).toContain("Smoke-test executable on its matching real host");
    expect(text).toContain('["status", "--json"]');
    expect(text).not.toContain("host smoke test skipped");
    expect(text).toContain("verify-release-gates.mjs");
    expect(text).toContain("signtool.exe");
    expect(text).toContain("codesign --verify");
    expect(text).toContain("xcrun notarytool submit");
    expect(text).toContain('result.status !== "Accepted"');
    expect(text).toContain("spctl --assess --type execute");
    expect(text).toContain("CLI_MACOS_NOTARY_APPLE_ID");
    expect(text).toContain("CLI_MACOS_NOTARY_TEAM_ID");
    expect(text).toContain("CLI_MACOS_NOTARY_APP_PASSWORD");
    expect(text).toContain("codesign+notarized+sigstore");
    expect(text).toContain("cosign sign-blob --yes");
    expect(
      occurrences(
        text,
        "sigstore/cosign-installer@398d4b0eeef1380460a10c8013a76f728fb906ac",
      ),
    ).toBe(4);
    expect(text).not.toContain(
      "sigstore/cosign-installer@f713795cb21599bc4e5c4b58cbad1da852d7eeb9",
    );
    expect(text).toContain("CLI_UPDATE_ED25519_PRIVATE_KEY_B64");
    expect(text).toContain("assertNativeReleaseIdentity");
    expect(text).toContain(
      "native stable release tags must use x.y.z without prerelease/build metadata",
    );
    expect(text).toContain('test "$(git rev-list -n 1 "$TAG")"');
    expect(text).not.toContain("releases/latest");
    expect(text).toContain("releases/download/cli-stable");
    expect(text).toContain("group: cli-native-release-stable");
    expect(text).toContain(
      "blocked-pending-signing-and-public-distribution-evidence",
    );
    expect(text).not.toContain("blocked-pending-native-host-matrix");
    expect(text).toMatch(
      /build:\s*\n\s*needs: \[release-readiness, exact-sha-gate\]/,
    );
    expect(text).toMatch(
      /publish-versioned:\s*\n\s*needs: \[release-readiness, exact-sha-gate, build\]/,
    );
    expect(text).toContain("verify-stable-channel-promotion.mjs");
    expect(text).toContain("PUBLISHED_AT=$(git show -s --format=%cI");
    expect(text).toContain("create-native-release-sbom.mjs");
    expect(text).toContain(
      "cmp native-assets/chainlesschain-cli-sbom.cdx.json",
    );
    expect(text).toContain("CC_RELEASE_SBOM_LOCK_SHA256");
    expect(text).toContain("CC_RELEASE_SBOM_RUNTIME_REFS_SHA256");
    expect(text).toContain("npm ci --workspace packages/cli");
    expect(text).not.toContain("npm install --package-lock-only");
    expect(text).toContain("ChainlessChain.ChainlessChainCLI.yaml");
    expect(text).toContain(
      "ChainlessChain.ChainlessChainCLI.locale.en-US.yaml",
    );
    expect(text).toContain("ChainlessChain.ChainlessChainCLI.installer.yaml");
    expect(text).toContain(
      'gh release edit "$TAG" --draft=false --latest=false',
    );
    expect(text).toContain("RELEASE_REF_PROTECTED");
    expect(text).toContain("environment: native-production");
    expect(text).toContain("CLI_WINDOWS_SIGNING_CERT_SHA256");
    expect(text).toContain("CLI_WINDOWS_TIMESTAMP_SUBJECT");
    expect(text).toContain("CLI_MACOS_TEAM_IDENTIFIER");
    expect(text).toContain("CLI_MACOS_DEVELOPER_ID_AUTHORITY");
    expect(text).toContain("CLI_MACOS_DESIGNATED_REQUIREMENT");
    expect(text).toContain(
      'test "$MAC_NOTARY_TEAM_ID" = "$MAC_TEAM_IDENTIFIER"',
    );
    expect(text).toContain("--certificate-github-workflow-repository");
    expect(text).toContain("--certificate-github-workflow-ref");
    expect(text).toContain("--certificate-github-workflow-sha");
    expect(text).toContain("--certificate-github-workflow-trigger push");
    const nativeCosignVerifyCount = occurrences(text, "cosign verify-blob");
    expect(nativeCosignVerifyCount).toBe(3);
    for (const flag of [
      "--certificate-github-workflow-repository",
      "--certificate-github-workflow-ref",
      "--certificate-github-workflow-sha",
      "--certificate-github-workflow-trigger push",
    ]) {
      expect(occurrences(text, flag), flag).toBe(nativeCosignVerifyCount);
    }
    expect(literalRunBlocks(text).join("\n")).not.toContain(
      "${{ github.ref_name }}",
    );
    expect(text).toMatch(
      /versioned-public-readback-gate:[\s\S]*needs: publish-versioned[\s\S]*uses: \.\/\.github\/workflows\/cli-native-release-readback\.yml[\s\S]*verify_stable: false/u,
    );
    expect(text).toMatch(
      /signed-install-transaction:[\s\S]*needs: versioned-public-readback-gate/u,
    );
    expect(text).toMatch(
      /signed-install-aggregate:[\s\S]*needs: signed-install-transaction/u,
    );
    expect(text).toMatch(
      /promote-stable:[\s\S]*needs: signed-install-aggregate/u,
    );
    expect(text).toMatch(
      /stable-public-readback-gate:[\s\S]*needs: promote-stable[\s\S]*uses: \.\/\.github\/workflows\/cli-native-release-readback\.yml[\s\S]*verify_stable: true/u,
    );
    expect(text).toContain("stable-readback-failure-containment:");
    expect(text).toContain(
      "needs.promote-stable.outputs.mutation_started == 'true'",
    );
    expect(text).toContain(
      "needs.stable-public-readback-gate.result != 'success'",
    );
    expect(text).toContain(
      "Stable activation/readback failed; the active cli-stable manifest was withdrawn.",
    );
    const containment = text.slice(
      text.indexOf("  stable-readback-failure-containment:"),
    );
    expect(containment).toContain(
      "cli-stable changed outside this transaction; refusing to withdraw another release pointer",
    );
    expect(containment).toContain(
      '"$RUNNER_TEMP/containment-versioned/chainlesschain-update.json"',
    );
    expect(containment.indexOf("cmp -s")).toBeLessThan(
      containment.indexOf(
        'gh release delete-asset "$CHANNEL_TAG" chainlesschain-update.json --yes',
      ),
    );
    const versionedGate = text.indexOf("versioned-public-readback-gate:");
    const signedInstall = text.indexOf("signed-install-transaction:");
    const signedAggregate = text.indexOf("signed-install-aggregate:");
    const stablePromotionJob = text.indexOf("promote-stable:");
    const stableGate = text.indexOf("stable-public-readback-gate:");
    expect(versionedGate).toBeGreaterThan(text.indexOf("publish-versioned:"));
    expect(signedInstall).toBeGreaterThan(versionedGate);
    expect(signedAggregate).toBeGreaterThan(signedInstall);
    expect(stablePromotionJob).toBeGreaterThan(signedAggregate);
    expect(stableGate).toBeGreaterThan(stablePromotionJob);
    expect(text).toContain("CLI_NATIVE_PREVIOUS_TAG");
    expect(text).toContain("native-signed-install-gate.mjs");
    expect(text).toContain(
      "Prove signed fresh install, upgrade, and crash rollback",
    );
    expect(text).toContain("Aggregate six-target signed install transactions");
    expect(text).toMatch(
      /- name: Prove signed fresh install, upgrade, and crash rollback\s+shell: bash\s+env:\s+EVIDENCE_FILE: \$\{\{ runner\.temp \}\}\/native-signed-install-\$\{\{ matrix\.target \}\}\.json/u,
    );
    expect(text).toMatch(
      /- name: Verify one complete trusted workflow attempt\s+shell: bash\s+env:\s+EVIDENCE_ROOT: \$\{\{ runner\.temp \}\}\/native-signed-install-evidence\s+AGGREGATE_FILE: \$\{\{ runner\.temp \}\}\/native-signed-install-aggregate\.json/u,
    );
    expect(occurrences(text, "${{ runner.temp }}")).toBeGreaterThan(0);
    expect(signedInstallGate).toContain("CC_CLI_INSTALL_CRASH_AFTER_PHASE");
    expect(signedInstallGate).toContain("CC_CLI_INSTALL_RECOVERY_ONLY");
    expectExternalActionsPinned(text);
    expect(text).not.toContain("--clobber");

    const versionedStart = text.indexOf(
      "- name: Publish only after every platform and signature succeeds",
    );
    const stableStart = text.indexOf(
      "- name: Authenticate the previous stable pointer and plan promotion",
    );
    const versioned = text.slice(versionedStart, stableStart);
    const stable = text.slice(stableStart);

    expect(versioned).toContain(
      "Existing versioned release lacks one complete signed manifest pair",
    );
    expect(versioned).toContain("cosign verify-blob");
    expect(versioned).toContain('result.action!=="idempotent"');
    expect(versioned).toContain(
      'cmp -s "native-assets/$asset" "$VERSIONED_ASSET_DIR/$asset"',
    );
    expect(versioned.indexOf("gh release download")).toBeLessThan(
      versioned.indexOf('cmp -s "native-assets/$asset"'),
    );
    expect(versioned.indexOf("cosign verify-blob")).toBeLessThan(
      versioned.indexOf("verify-stable-channel-promotion.mjs"),
    );
    expect(
      versioned.indexOf("verify-stable-channel-promotion.mjs"),
    ).toBeLessThan(versioned.indexOf('gh release upload "$TAG"'));

    expect(stable).toContain(
      "Existing stable channel lacks one complete signed manifest pair",
    );
    expect(stable).toContain(
      "Stable channel lookup failed without an authoritative not-found response",
    );
    expect(stable).toContain("HTTP 404");
    expect(stable).toContain("--signing-identity");
    expect(stable).toContain(
      'git fetch --no-tags --force "https://github.com/$OLD_REPOSITORY.git" "$OLD_REF"',
    );
    expect(stable).toContain(
      'REMOTE_OLD_COMMIT=$(git rev-parse "FETCH_HEAD^{commit}")',
    );
    expect(stable).toContain('--certificate-identity "$OLD_IDENTITY"');
    expect(stable).toContain(
      '--certificate-github-workflow-repository "$OLD_REPOSITORY"',
    );
    expect(stable).toContain('--certificate-github-workflow-ref "$OLD_REF"');
    expect(stable).toContain('--certificate-github-workflow-sha "$OLD_COMMIT"');
    expect(stable).not.toContain("recoverable interrupted promotion");
    expect(stable).toContain(
      'gh release delete-asset "$CHANNEL_TAG" chainlesschain-update.json --yes',
    );
    expect(stable).toContain(
      'echo "mutation_started=true" >> "$GITHUB_OUTPUT"',
    );
    expect(stable.indexOf('echo "mutation_started=true"')).toBeLessThan(
      stable.indexOf('gh release create "$CHANNEL_TAG"'),
    );
    expect(stable.indexOf('echo "mutation_started=true"')).toBeLessThan(
      stable.indexOf(
        'gh release delete-asset "$CHANNEL_TAG" chainlesschain-update.json --yes',
      ),
    );
    expect(stable).toContain('PROMOTION_ACTION" = "idempotent"');
    expect(stable).toContain(
      'cmp -s "native-assets/$asset" "$CHANNEL_ASSET_DIR/$asset"',
    );
    expect(stable.indexOf("cosign verify-blob")).toBeLessThan(
      stable.indexOf('cmp -s "native-assets/$asset"'),
    );
    expect(stable.indexOf("REMOTE_OLD_COMMIT=")).toBeLessThan(
      stable.indexOf("cosign verify-blob"),
    );
    expect(stable.indexOf("verify-stable-channel-promotion.mjs")).toBeLessThan(
      stable.indexOf('gh release upload "$CHANNEL_TAG"'),
    );
    expect(
      stable.lastIndexOf(
        "native-assets/chainlesschain-update.json.sigstore.json",
      ),
    ).toBeLessThan(
      stable.lastIndexOf("native-assets/chainlesschain-update.json"),
    );
  });

  it("keeps native public readback exact-SHA, anonymous, and fail-closed", () => {
    const text = workflow("cli-native-release-readback.yml");
    expect(text).toContain("workflow_dispatch:");
    expect(text).toContain("workflow_call:");
    expect(text).toContain("pull_request:");
    expect(text).toContain("expected_sha:");
    expect(text).toContain("EXPECTED_REPOSITORY: ${{ github.repository }}");
    expect(text).toContain("CALLER_WORKFLOW_REF: ${{ github.workflow_ref }}");
    expect(text).toContain("CALLER_WORKFLOW_SHA: ${{ github.workflow_sha }}");
    expect(text).toContain("JOB_CONTEXT: ${{ toJSON(job) }}");
    expect(text).toContain("const readbackPrefix =");
    expect(text).toContain("const releasePrefix =");
    expect(text).toContain(
      'job.workflow_file_path !== ".github/workflows/cli-native-release-readback.yml"',
    );
    expect(text).toContain(
      "job.workflow_ref !== `${readbackPrefix}${env.REF}`",
    );
    expect(text).toContain("job.workflow_sha !== env.SHA");
    expect(text).not.toContain("${{ job.workflow_ref }}");
    expect(text).not.toContain("ref: ${{ needs.identity.outputs.commit }}");
    expect(text).toContain('env.EVENT_NAME === "push"');
    expect(text).toContain('env.REF_PROTECTED !== "true"');
    expect(text).toContain(
      "env.CALLER_WORKFLOW_REF !== `${releasePrefix}${env.REF}`",
    );
    expect(text).toContain('[[ "$EXPECTED_SHA" =~ ^[0-9a-f]{40}$ ]]');
    expect(text).toContain(
      'TAG_SHA=$(git rev-parse "refs/tags/$RELEASE_TAG^{commit}")',
    );
    expect(text).toContain('test "$TAG_SHA" = "$EXPECTED_SHA"');
    expect(text).toContain("release.target_commitish !== commit");
    expect(text).toContain(
      '"https://api.github.com/repos/$GITHUB_REPOSITORY/releases/tags/$RELEASE_TAG"',
    );
    expect(text).toContain("download_public_metadata cli-stable");
    for (const artifactName of [
      "cli-native-readback-core-${{ needs.identity.outputs.verify_stable }}-${{ needs.identity.outputs.commit }}",
      "cli-native-winget-validation-${{ needs.identity.outputs.verify_stable }}-${{ needs.identity.outputs.commit }}",
      "cli-native-platform-readback-${{ matrix.target }}-${{ needs.identity.outputs.verify_stable }}-${{ needs.identity.outputs.commit }}",
      "cli-native-platform-readback-*-${{ needs.identity.outputs.verify_stable }}-${{ needs.identity.outputs.commit }}",
      "cli-native-public-readback-${{ needs.identity.outputs.verify_stable }}-${{ needs.identity.outputs.commit }}",
    ]) {
      expect(text).toContain(artifactName);
    }
    expect(
      occurrences(
        text,
        "cli-native-readback-core-${{ needs.identity.outputs.verify_stable }}-${{ needs.identity.outputs.commit }}",
      ),
    ).toBe(2);
    expect(
      occurrences(
        text,
        "cli-native-winget-validation-${{ needs.identity.outputs.verify_stable }}-${{ needs.identity.outputs.commit }}",
      ),
    ).toBe(2);
    expect(text).not.toContain("GH_TOKEN:");
    expect(text).not.toContain(
      'gh api "repos/$GITHUB_REPOSITORY/releases/tags/',
    );
    expect(text).toContain("browser_download_url !== expected");
    expect(text).toContain("download-public-release-file.mjs");
    expect(text).toContain('--certificate-identity "$IDENTITY"');
    expect(text).toContain("https://token.actions.githubusercontent.com");
    expect(text).toContain("--certificate-github-workflow-repository");
    expect(text).toContain("--certificate-github-workflow-ref");
    expect(text).toContain("--certificate-github-workflow-sha");
    expect(text).toContain("--certificate-github-workflow-trigger push");
    const readbackCosignVerifyCount = occurrences(text, "cosign verify-blob");
    expect(readbackCosignVerifyCount).toBe(1);
    for (const flag of [
      "--certificate-github-workflow-repository",
      "--certificate-github-workflow-ref",
      "--certificate-github-workflow-sha",
      "--certificate-github-workflow-trigger push",
    ]) {
      expect(occurrences(text, flag), flag).toBe(readbackCosignVerifyCount);
    }
    expect(text).toContain("verify-native-release-readback.mjs");
    expect(text).toContain("Get-AuthenticodeSignature");
    expect(text).toContain("SignerCertificate.Subject -cne");
    expect(text).toContain("TimeStamperCertificate.Subject -cne");
    expect(text).toContain("codesign --verify --strict");
    expect(text).toContain("spctl --assess --type execute");
    expect(text).toContain('test "$TEAM" = "$MAC_TEAM_IDENTIFIER"');
    expect(text).toContain('test "$AUTHORITY" = "$MAC_DEVELOPER_ID_AUTHORITY"');
    expect(text).toContain(
      'test "$REQUIREMENT" = "$MAC_DESIGNATED_REQUIREMENT"',
    );
    expect(text).toContain("winget validate --manifest");
    expect(text).toContain("validatorVersion");
    const wingetJob = text.slice(
      text.indexOf("  winget-official-validation:"),
      text.indexOf("\n  platform-signature-readback:"),
    );
    expect(wingetJob).toContain("runs-on: windows-2025");
    expect(wingetJob).toContain("Get-Command winget.exe");
    expect(wingetJob).toContain('.readFileSync("winget-version.txt", "utf8")');
    expect(text).toContain(
      "sigstore/cosign-installer@398d4b0eeef1380460a10c8013a76f728fb906ac",
    );
    expect(text).not.toContain(
      "sigstore/cosign-installer@f713795cb21599bc4e5c4b58cbad1da852d7eeb9",
    );
    expect(text).toContain(
      "actions/attest-build-provenance@977bb373ede98d70efdf65b84cb5f73e068dcc2a",
    );
    expect(text).not.toContain(
      "actions/attest-build-provenance@43d14bc2b83dec42d39ecae14e916627a18bb661",
    );
    expect(text).toContain("create-native-release-sbom.mjs");
    expect(text).toContain("CC_NATIVE_RELEASE_REBUILT_SBOM");
    expect(text).toContain("record.artifact !== target.artifact");
    expect(text).toContain("const coreEvidenceSha256 = crypto");
    expect(text).toContain(
      'fs.readFileSync(\n            "readback/cli-native-public-readback.json"',
    );
    expect(text).toContain("coreEvidenceSha256,");
    expect(text).toContain("targets: core.targets,");
    expect(text).toContain("packageManagerAssets: core.packageManagerAssets,");
    expect(text.indexOf("targets: core.targets,")).toBeLessThan(
      text.indexOf("actions/attest-build-provenance@"),
    );
    expect(text).toContain("releaseEligible: false");
    expect(text).toContain(
      "does not claim signed install/upgrade/rollback or Homebrew/WinGet catalog publication",
    );
    expect(literalRunBlocks(text).join("\n")).not.toContain(
      "${{ github.ref_name }}",
    );
    expectExternalActionsPinned(text);
    expect(text).not.toContain("--clobber");

    const downloader = fs.readFileSync(
      path.join(
        repositoryRoot,
        "packages",
        "cli",
        "scripts",
        "download-public-release-file.mjs",
      ),
      "utf8",
    );
    expect(downloader).toContain("release-assets.githubusercontent.com");
    expect(downloader).toContain("resolvePublicRedirect(");
    expect(downloader).toContain("validatePublicDownloadUrl(");
    expect(downloader).toContain("maximumBytes");

    const cliCi = workflow("cli-ci.yml");
    const readbackPath =
      '- ".github/workflows/cli-native-release-readback.yml"';
    expect(cliCi.split(readbackPath)).toHaveLength(3);
  });

  it("collects six-target native host evidence without granting release authority", () => {
    const text = workflow("cli-native-validation.yml");
    expect(text).toMatch(
      /Build standalone CLI on its matching native host\s+shell: bash\s+env:\s+PKG_CACHE_PATH: \$\{\{ runner\.temp \}\}\/pkg-cache\s+(?:#[^\n]*\n\s*)*TEMP: \$\{\{ runner\.temp \}\}\s+TMP: \$\{\{ runner\.temp \}\}/u,
    );
    expect(text).toMatch(
      /Build fixed Linux process supervision asset\s+if: runner\.os == 'Linux'[\s\S]*?build-linux-subreaper\.mjs[\s\S]*?--out packages\/cli\/src\/assets\/linux-subreaper[\s\S]*?--commit "\$CLI_NATIVE_VALIDATION_SHA"[\s\S]*?Build standalone CLI on its matching native host/u,
    );
    const setupAction = fs.readFileSync(
      path.join(
        repositoryRoot,
        ".github",
        "actions",
        "setup-node-deps",
        "action.yml",
      ),
      "utf8",
    );
    for (const target of [
      "node22-linux-x64",
      "node22-linux-arm64",
      "node22-win-x64",
      "node22-win-arm64",
      "node22-macos-x64",
      "node22-macos-arm64",
    ]) {
      expect(text).toContain(target);
    }
    for (const runner of [
      "ubuntu-latest",
      "ubuntu-24.04-arm",
      "windows-latest",
      "windows-11-arm",
      "macos-15-intel",
      "macos-15",
    ]) {
      expect(text).toContain(`os: ${runner}`);
    }
    expect(text).toContain("workflow_dispatch:");
    expect(text).not.toMatch(/push:\s*\n\s*tags:/u);
    expect(text).toContain("Verify exact source and matching native host");
    expect(text).toContain(
      "install-command: npm ci --workspace packages/cli --include-workspace-root=false --legacy-peer-deps --ignore-scripts",
    );
    expect(text).toContain("install-workspace: packages/cli");
    expect(setupAction).toContain("INSTALL_WORKSPACE");
    expect(setupAction).toContain('--workspace "$INSTALL_WORKSPACE"');
    expect(text).toContain("Require a published pkg base binary");
    expect(text).toContain("--node-range node22");
    expect(text).toContain("--force-fetch");
    expect(text).not.toContain("node20-");
    expect(text).toContain(
      "Execute binary version and status on the matching host",
    );
    expect(text).toContain('["status", "--json"]');
    expect(text).toContain("native-installers-transaction.test.js");
    expect(text).toContain("packer-pack-update-applier.test.js");
    expect(text).toContain("chainlesschain.cli-native-validation.v1");
    expect(text).toContain("Aggregate six-target native validation evidence");
    expect(text).toContain("releaseEligible: false");
    expect(text).toContain("signed: false");
    expect(text).not.toContain("CLI_NATIVE_RELEASE_IMPLEMENTATION_STATUS");
    expect(text).not.toContain("gh release");
    expect(text).not.toContain("contents: write");
    expect(text).not.toContain("id-token: write");
    for (const rollupBinary of [
      "@rollup/rollup-linux-x64-gnu",
      "@rollup/rollup-linux-arm64-gnu",
      "@rollup/rollup-win32-x64-msvc",
      "@rollup/rollup-win32-arm64-msvc",
      "@rollup/rollup-darwin-x64",
      "@rollup/rollup-darwin-arm64",
    ]) {
      expect(setupAction).toContain(rollupBinary);
    }
  });

  it("binds signed macOS helper evidence to a live inherited-fd sweep", () => {
    const text = workflow("cli-macos-mcp-launcher-release.yml");
    const liveGate = fs.readFileSync(
      path.join(
        repositoryRoot,
        "packages",
        "cli",
        "scripts",
        "macos-mcp-launcher-live-test.mjs",
      ),
      "utf8",
    );
    const capsuleContractStart = liveGate.indexOf(
      "function normalizedCapsuleContract(",
    );
    const capsuleContractEnd = liveGate.indexOf(
      "\nfunction ",
      capsuleContractStart + 1,
    );
    expect(capsuleContractStart).toBeGreaterThan(0);
    expect(capsuleContractEnd).toBeGreaterThan(capsuleContractStart);
    expect(liveGate.slice(capsuleContractStart, capsuleContractEnd)).toContain(
      "nativeCodePolicy: MCP_STDIO_CAPSULE_NATIVE_CODE_POLICY",
    );
    const boundaryStart = liveGate.indexOf("const requiredBoundaries =");
    const boundaryEnd = liveGate.indexOf("]);", boundaryStart) + 3;
    expect(boundaryStart).toBeGreaterThan(0);
    expect(boundaryEnd).toBeGreaterThan(boundaryStart);
    expect(liveGate.slice(boundaryStart, boundaryEnd)).toContain(
      "SANDBOX_BOUNDARIES.NATIVE_ADDON_LOADING",
    );
    const probeStart = liveGate.indexOf(
      "function verifyInstalledProbeClosesInheritedSentinelFd()",
    );
    const probeEnd = liveGate.indexOf("\nfunction ", probeStart + 1);
    expect(probeStart).toBeGreaterThan(0);
    expect(probeEnd).toBeGreaterThan(probeStart);
    const probeBlock = liveGate.slice(probeStart, probeEnd);
    expect(probeBlock).toContain('["--probe-v1", nonce]');
    expect(probeBlock).toMatch(
      /stdio:\s*\[\s*"ignore",\s*"pipe",\s*"pipe",\s*"ignore",\s*"ignore",\s*"ignore",\s*"ignore",\s*"ignore",\s*"ignore",\s*sentinelFd,\s*\/\/ fd 9[^\n]*\n\s*\]/u,
    );
    expect(probeBlock).toContain(
      'probe.schema === "chainlesschain.macos-mcp-launcher-probe.v1"',
    );
    expect(liveGate).toMatch(
      /const probeSentinelFd9ClosedAndNoResidual\s*=\s*verifyInstalledProbeClosesInheritedSentinelFd\(\);/u,
    );
    expect(liveGate).toContain("probeSentinelFd9ClosedAndNoResidual,");
    expect(
      occurrences(text, "live.probeSentinelFd9ClosedAndNoResidual !== true"),
    ).toBe(2);
  });
});
