# VERIFY01 failure fixes

Date: 2026-12-27

This record keeps the original failure identities from the authorized 36+9
campaign. It does not replace the campaign score with a local test result.

## Triggered product fixes

| Sample      | Failure                                                                                                      | Owning component                   | Fix                                                                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-13` | A same-size image mutation could change the body after the header read while stat metadata stayed unchanged  | CLI image boundary                 | Read a bounded pre-image, reread the descriptor, compare the complete bytes, and reject any mismatch                                                                                           |
| `verify-28` | A delayed VS Code elicitation snapshot restored controls by index, losing multi-select and boolean values    | VS Code webview draft recovery     | Annotate controls with field identity, group controls by identity, and restore array, boolean, and select values without overwriting a dirty form                                              |
| `verify-11` | A structured late background response with a reused request ID was not classified against its owning session | CLI background interaction journal | Accept the structured `{requestId, binding, outcome}` envelope and preserve the existing positional API. The result exposes the compatibility `deliver` field only for the structured envelope |

## Preserved contracts and checker findings

The following candidate failures were replayed locally and were not changed as
product behavior because they contradict existing frozen tests or use a test
fixture that is outside the current runtime contract.

- `first-run-win32-vscode` expects an unregistered OpenAI model to report
  `runtimeProtocol: openai-responses` and `windowAssumed: false`. The current
  model capability contract requires provider defaults to remain assumed and
  uses `chat-completions` for that unregistered model. Existing capability
  tests cover this behavior.
- `first-run-darwin-jetbrains` expects `branchPrefix` to return the requested
  head count as its cutoff even when only a shorter retained prefix is passed.
  Existing history tests define the cutoff as the first removed message.
- `verify-06` first-run positive controls pass an unbranded evolution
  composition. The current orchestrator intentionally requires the branded
  runtime composition used by the test boundary.
- `verify-29` already passed the independent permission ACK replay after the
  session and correlation checks were applied.

These cases should be corrected in the registered question or checker if the
public contract is intended to change. They are not evidence for a product
regression in this commit.

## Verification

The following command passed locally with 93 tests across 8 files. The `.tmp`
archive is excluded because it contains historical candidate deliveries.

```text
npx vitest run --exclude '.tmp/**' \
  packages/cli/__tests__/unit/vscode-ext-chat-webview-protocol.test.js \
  packages/cli/__tests__/unit/vscode-ext-question-drafts.test.js \
  packages/cli/__tests__/unit/background-interaction-journal.test.js \
  packages/cli/__tests__/unit/image-file-boundary.test.js \
  packages/cli/__tests__/unit/image-pinned-handle-regression.test.js \
  packages/cli/__tests__/verify-04.test.js \
  packages/cli/__tests__/verify-09.test.js \
  packages/cli/__tests__/verify-36.test.js
```

The authorized original run `51902907760` remains `INSUFFICIENT_EVIDENCE` with
30 scored samples, 19 initial passes, 11 initial failures, and 15 pending
samples. The correctly dispatched macOS substitution run `51977726374` did not
produce a clean aggregate because several substituted deliveries were rejected
as unchanged candidate workspaces. Its results remain separate evidence and
are not added to the score.
