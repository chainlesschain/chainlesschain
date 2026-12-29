---
name: code-change-verification
description: Select ChainlessChain checks for a change spanning agent streams, generated SDK bindings and IDE or desktop consumers.
---

Identify the producer and every consumer of the changed field. Test missing optional fields, sequence order and replay after restart. Use `npm test -w packages/agent-protocol` for protocol fixtures and `npm test -w packages/agent-sdk` for real CLI transport with the local model fixture.

For vendored code run `npm --prefix packages/vscode-extension run check:agent-sdk` and `npm --prefix packages/vscode-extension run test:unit`. Run the JetBrains wrapper with `smokeTest test` for JVM changes. Record each trigger, observable result and any infrastructure interruption separately.
