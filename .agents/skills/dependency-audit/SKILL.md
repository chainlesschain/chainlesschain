---
name: dependency-audit
description: Audit ChainlessChain workspace child versions and registry-only installation before promoting an npm or IDE build.
---

Read the child list in .github/workflows/npm-publish.yml. Compare each package.json with the root lockfile and the versions pinned by its consumers. Distinguish vendored SDK output from direct CLI dependencies. Inspect public tarballs and provenance for reused versions. Check a clean registry install with packages/cli/scripts/verify-cli-registry-install.mjs using the install root and CLI manifest. Keep local workspace links out of the evidence.
