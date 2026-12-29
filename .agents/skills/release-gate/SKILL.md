---
name: release-gate
description: Check ChainlessChain npm provenance, exact release commit gates and CLI to IDE publication ordering.
---

Resolve the repository from the package manifest and last successful signed workflow. Compare with the push remote before creating any tag. Check CLI CI and CLI Strict Sandbox against the release commit in that repository. Follow the root macOS capacity policy and preserve the gate artifact.

For an authorized release use npm-publish.yml and its immutable version tag. Check the child archive audit, installed dependencies and CLI registry bytes before creating IDE tags. Verify the VSIX manifest and JetBrains listing separately. Report store review and public download status separately. Stop downstream publication on missing evidence.
