# Changelog — ChainlessChain IDE Bridge (VS Code)

## [0.37.238] - 2026-12-30

- Pair with CLI 0.166.202. Use `/task-history 1` to review verified local events. Show the last successful read when the CLI is unavailable and distinguish duplicate input from execution failure.

## [0.37.237] - 2026-12-29

- Pair with CLI 0.166.201. Persist stable task IDs and project task lifecycle, approval, tool and verification events for recoverable IDE sessions.

## [0.37.236] - 2026-12-27

- Pair with CLI 0.166.200. Keep edited answers when a late question snapshot arrives. Restore selections and checkboxes by field identity.

## [0.37.235] - 2026-12-26

- Pair with CLI 0.166.199. Show command totals separately from target coverage and display paused reads and multiple diagnostics.
- Restore local MCP task status, inspect request usage and preview verified one-line fixes before applying.

## [0.37.234] - 2026-12-24

- Explain how to check positive fixtures and negative controls when test preflight misses a behavior change.
- Recommend CLI 0.166.198 for bounded readback continuation and improved preflight feedback.

## [0.37.233] - 2026-12-23

- Show incomplete directory searches and their retained result counts in chat.
- Recommend CLI 0.166.197 for interrupted approval settlement and saved-draft read recovery.
- Explain non-callable object methods and expected exceptions that were never thrown using the verified candidate call site.

## [0.37.232] - 2026-12-22

- Run **Review Git Snapshot (Read-Only)** from the Command Palette to review working tree changes, staged changes, a base branch or a revision range. The report identifies skipped files and unverified findings.
- Show the missing JavaScript export and its module when the CLI flags an invalid import during draft checks.
- Recommend CLI 0.166.196 for snapshot review and draft checks.

## [0.37.231] - 2026-12-21

- Recommend CLI 0.166.195 for installation and upgrades.

## [0.37.230] - 2026-12-20

- Count verified saves in multi-file reviews and preserve unsaved buffers when a save fails.
- Pass the requested review scope to chat. Recommend CLI 0.166.194.

## [0.37.229] - 2026-12-19

- Align the recommended CLI with 0.166.193 and retain the established bridge compatibility.

## [0.37.228] - 2026-12-18

- Explain missing return fields and invalid LK pricing responses in draft preflight. Recommend CLI 0.166.192.

## [0.37.227] - 2026-12-18

- Show canonical context digest failures in draft preflight and recommend CLI 0.166.191.

## [0.37.226] - 2026-12-17

- Recommend CLI 0.166.190 for named-import diagnostics and verification of updated drafts.

## [0.37.225] - 2026-12-17

- Show LK balance, usage and model rates in the account panel. Ignore responses from a previous connection or model.

- Recommend CLI 0.166.189 for resuming large file reads after context compaction. The CLI preserves the next page, file version and encoding.
- Verify Unicode search offsets, UTF-16LE readback and overwrite protection through the VS Code chat panel and a local CLI process.

## [0.37.224] - 2026-12-14

- Recommend CLI 0.166.188 for unattended task execution and checklist continuation.

## [0.37.223] - Candidate

- Add live turn steering and a workspace task status command.
- Preserve user edits when a pending diff review becomes stale.
- Recommend CLI 0.166.187.

## [0.37.222] - Candidate

- Show test fixture and Promise failure reasons with the candidate source location in chat.
- Recommend CLI 0.166.186.

## [0.37.221] - Candidate

- Show failed shell commands with exit information and focused test output in chat.
- Recommend CLI 0.166.185.

## [0.37.220] - Candidate

- Pair with CLI 0.166.184 for bounded LK response retries and earlier delivery diagnostics.

## [0.37.219] - Candidate

- Pair with CLI 0.166.183 for LK response-timeout recovery and focused file delivery.

## [0.37.218] - Candidate

- Pair with CLI 0.166.182 for LK outage recovery and bounded source reads.

## [0.37.217] - Candidate

- Distinguish requested and confirmed approval policies in the status bar.
- Recommend CLI 0.166.181 for the next release.

## [0.37.216] - Candidate

- Use the paired CLI provider-context projection in agent sessions.
- Recommend CLI 0.166.180.

## [0.37.215] - Candidate

- Use the paired CLI context planning and test-fixture guidance in agent sessions.
- Recommend CLI 0.166.179.

## [0.37.214] - Candidate

- Validate, preview and send images in windows without workspace draft storage.
- Recommend CLI 0.166.178.

## [0.37.213] - Candidate

- Recommend CLI 0.166.177 to preserve saved-test correction instructions through the last available turn in opted-in verification sessions.

## [0.37.212] - Candidate

- Recommend CLI 0.166.176 for opted-in verification with saved-test diagnostics and one bounded correction.

## [0.37.211] - Candidate

- Explain unconfirmed model usage after a provider stream interruption and identify the request as unretried.
- Pause recurring chat input when an interrupted request's usage cannot be confirmed.
- Recommend CLI `0.166.175`.

## [0.37.210] - Candidate

- Recover approval mode changes when an agent confirms shutdown after a wait deadline. Wait for shutdown before dispatching a newly submitted message.
- Speed up agent startup with scoped credential reads in the recommended CLI.
- Show queued, accepted, and unconfirmed inputs. Check for a missing durable receipt after 30 seconds without resending the input.
- Show which expected delivery files are missing, unchanged, or unavailable and retain the partial reply.
- Recommend CLI `0.166.174`.

## [0.37.208] - Candidate

- Show when a turn reaches its turn limit or spend limit, including after reopening a conversation.
- Preserve partial replies alongside the stop message and saved file list.
- Recommend CLI `0.166.172`.

## [0.37.207] - Candidate

- Keep the saved file list visible when switching back to a conversation that stopped at its turn limit.
- Recommend CLI `0.166.171` for delivery recovery after repeated reads.

## [0.37.206] - Candidate

- Show saved workspace files after a turn exhausts its budget and prepare a continuation for review in the composer.
- Show requests with unknown outcomes, actionable saved history errors, and accessible draft feedback.

## [0.37.205] - Candidate

- Announce local image attachment errors through the conversation's screen-reader status region.

## [0.37.204] - CLI 0.166.168 pairing (2026-11-30)

- Recommend CLI `0.166.168` for pricing and task diagnostic fixes.
- Preserve the existing extension interaction flow; publish only after the paired CLI is publicly verified.

## [0.37.203] - CLI 0.166.167 pairing (candidate, 2026-11-28)

- Show verified conversation recovery and pending questions or unresolved MCP calls.
- Provide a retry path for saved history loading failures.

## [0.37.201] - CLI 0.166.166 pairing (candidate, 2026-11-27)

- Show workspace delivery verification and distinguish it from independent checks.

## [0.37.200] - CLI 0.166.165 pairing (candidate, 2026-11-26)

- Recommend CLI `0.166.165` for the terminal Esc fix.

## [0.37.199] - CLI 0.166.164 pairing (candidate, 2026-11-26)

- Automatically approve routine tool use in new chats. Managed policy determines the effective mode and `/normal` restores regular approval prompts.
- Recommend CLI `0.166.164`.

## [0.37.198] - CLI 0.166.163 pairing (candidate, 2026-11-24)

- Recommend CLI `0.166.163` for improved search diagnostics and recovery from a timed-out Windows credential read.

## [0.37.197] - CLI 0.166.162 pairing (candidate, 2026-11-23)

- Open a session fork in a separate chat tab so the source conversation remains available.
- Pair with CLI `0.166.162` for persisted approval profiles and machine-readable failure receipts.

## [0.37.196] - CLI 0.166.161 pairing (candidate, 2026-11-23)

- Fetch and refresh the latest LK models while preserving edits. The offline list includes GPT-6.2 Sol and GPT-6.2 Astra.
- Pair with CLI `0.166.161` and include the session fork and workflow-map improvements.

## [0.37.195] - CLI 0.166.160 pairing (candidate, 2026-11-22)

- Add session fork and workflow-map commands backed by the existing session workbench.
- Add configurable context usage thresholding and pair the extension with CLI `0.166.160`.
- Publish only after the exact VS Code host, browser, Remote SSH, packaging and Open VSX gates pass.

## [0.37.194] - CLI 0.166.159 pairing (candidate, 2026-11-21)

- Pair the DMM-09 business acceptance drill with CLI `0.166.159`.
- Publish only after the exact CLI release gates, VS Code host matrix and Open VSX readback pass.

## [0.37.193] - CLI 0.166.157 pairing (2026-11-20)

- Pair with public CLI `0.166.157` after its verified public npm release.
- Refresh LK model choices from the documented Skills API. Use `gpt-6.1-sol` and current protocol-specific IDs, keeping retired aliases in the same model family.
- Validate saved LK pricing, balance, usage and billing through the paired CLI. Require complete host and browser gates before Open VSX publication.

## [0.37.192] - Current LK API models and billing (public, 2026-11-18)

- Pair with public CLI `0.166.156`; this remains the latest verified IDE pairing until the 0.37.193 tag passes.

## [0.37.191] - CLI recovery pairing (candidate, 2026-11-16)

- Pair with candidate CLI `0.166.154`, which bounds repeated background stdout/stderr recovery loops.
- Publish only after CLI `0.166.154` is publicly verified and the exact IDE source passes its host, packaging and Open VSX gates; public `0.37.189` remains the verified pairing until then.

## [0.37.189] - LK aggregator model configuration (candidate, 2026-11-14)

- Add the LK aggregator with documented primary/backup addresses, exact model aliases and protocol-aware selection. The shared catalog contains 83 chat models plus 114 media entries; media task execution is not included. Preserve saved aliases and keep credentials scoped to the selected endpoint. Three tiny live protocol probes and authenticated pricing queries succeeded; this does not certify the whole model catalog.
- Recommend CLI 0.166.150; publish only after its verified npm availability.
- Add read-only refresh of LK dynamic model prices, account balance, Key quota and actual API charges through the saved CLI connection. Keep platform credits separate from local token-cost estimates.

All notable changes to this extension are documented here.

## [0.37.188] - retained-history CLI pairing (candidate, 2026-11-13)

- Recommend CLI 0.166.149 and pair with JetBrains 0.4.203 after verified CLI publication.
- Carry the CLI's original manifest directory boundary checks into retained-history reports; preserve the existing CLI-owned capability view and host behavior.
- Require exact-source native, Remote-SSH, browser and public VSIX readback gates. Local storage checks do not establish runtime evidence, model-task gains or automatic promotion.

## [0.37.187] - CLI-owned self-evolution capability status (candidate, 2026-11-13)

- Surface the CLI-owned self-evolution capability projection in the deployment configuration panel, including wired/verified/default-enabled state and explicit production-authority and promotion boundaries.
- Pair the release candidate with CLI `0.166.148` and JetBrains `0.4.202`; public artifact and host-gate verification remain required before publication.

## [0.37.186] - evolved CLI pairing candidate (2026-11-11)

- Recommend CLI 0.166.147 for original manifest component ownership and the new source-bound 36+9 retest preparation.
- Retain existing extension behavior and host gates; this pairing does not establish model-task improvements or automatic promotion.
- Publish only after the CLI is public and the exact-source native host, Remote-SSH and browser checks pass.

## [0.37.185] - bounded Remote-SSH container bootstrap candidate (2026-11-10)

- Retain CLI 0.166.146 pairing and the existing extension payload behavior.
- Keep the pinned container's official Ubuntu sources and native package verification, with finite APT connection/read timeouts, retries and IPv4 transport.
- Stop on failed index refresh or package installation, record each bootstrap phase separately, and retain the original ten-minute total bootstrap deadline.
- Candidate only: all VS Code host, Remote-SSH and browser evidence gates plus public artifact readback remain required before publication. The earlier 0.37.184 tag and failed infrastructure attempts remain unchanged.

## [0.37.184] - canonical Memory correction and retained diagnostics (2026-11-09)

- Recommend CLI 0.166.146 and pair with JetBrains 0.4.199 after verified Agent Protocol 0.1.13, Agent SDK 0.2.18, Context/Memory Kernel 0.1.12 and CLI publication.
- Invalidate cached Memory rows and recall projections on revision-checked corrections; notifications contain predecessor identities without Memory bodies.
- Retain model-input diagnostics during stream sessions and the JetBrains restored tool trace.
- Require exact-source host matrices and public artifact readback. Full lifecycle, multilingual quality and paid admission remain incomplete.

## [0.37.181] - Memory authority and diagnostics release candidate (2026-11-08)

- Recommend CLI 0.166.145 and pair with JetBrains 0.4.198 after verified Session Core 0.3.27 and CLI publication.
- Include the read-only model-input diagnostics entry in the canonical public IDE capability contract and generated documentation.
- Retain strict host matrices and upstream readback. Package publication does not grant native GUI, real-model or paid readiness.

## [0.37.180] - goal transfer release candidate (2026-11-08)

- Recommend CLI 0.166.144 and pair with the other IDE 0.4.197 after verified Session Core 0.3.27 and CLI publication.
- Carry explicit goal transfer, signed rollback and the native canonical Graph host boundary through the matching CLI source.
- Enable Windows Git long paths before CI checkout so immutable native acceptance artifacts do not prevent checks from starting.
- Candidate only: exact-source release gates and public package readback remain required; no desktop installer or new business acceptance is claimed.

## [0.37.179] - local compute and pending task creation (2026-11-06)

- Recommend CLI 0.166.143; publish after verified Session Core 0.3.26 and CLI, pairing with the other IDE 0.4.196.
- Add a distinct Local compute / OpenAI compatible option for LEXDATA, vLLM and SGLang, custom platform model IDs, optional platform keys, explicit HTTP consent and atomic CLI readback.
- Keep relay protocol selection separate, never reuse an old endpoint key for a new keyless platform, and verify saved credentials only when required or explicitly supplied.
- Add explicit task-creation request-file and v6 pending-draft controls for admitted scenario packages; matching desktop native consent and confirmation remain required.
- Actual LEXDATA inference, real IDE GUI and business-effect assessment remain unverified; the supplied LEXDATA discovery connection was reset.

## [0.37.178] - authorized goal events and retained history (2026-11-05)

- Recommend CLI 0.166.142 and pair with JetBrains 0.4.195 after verified upstream publication.
- Add explicit desktop event observation and retained-history recovery with native connection/checkpoint selection, bounded plain-text results, cancellation and host-bound next-page controls.
- Use CLI exit zero plus protocol validation to confirm checkpoint commit; interruption retains an unknown checkpoint outcome.
- Support the admitted project-delivery-assistant 0.2.0 scenario through existing evidence and pending-description controls. Native consent remains required.

## [0.37.177] - complete source preview recovery pairing (2026-11-04)

- Recommend CLI 0.166.141 and pair with JetBrains 0.4.194 after verified CLI publication.
- Carry the shared runtime repair that preserves legitimate source spread expressions in file-read previews and keeps recovery instructions actionable.
- Align the CLI and IDE entry boundaries in launcher-owned hermetic evaluations without changing ordinary interactive permissions or the IDE protocol.
- Retain historical model results and finite diagnostic budgets. This release performs no additional paid model-task retests.

## [0.37.176] - rejected tool argument recovery pairing (candidate, 2026-11-03)

- Recommend CLI 0.166.140 and pair with JetBrains 0.4.193 after verified upstream publication.
- Carry pre-execution argument rejection and model-only recovery of uniquely paired invalid tool requests, preserving original history and strict evolution projection.
- Require complete exact-source IDE host gates. The two bounded Volcengine recovery checks cover this defect; historical task acceptance and Marketplace approval retain their separate scopes.

## [0.37.175] - CLI author/review completion repair (candidate, 2026-11-02)

- Recommend CLI 0.166.139 and pair with JetBrains 0.4.192 after verified upstream publication.
- Carry bounded complete-source recovery and shared author/review request scheduling through the installed CLI.
- No new model-task acceptance is claimed by packaging or engineering tests.

## [0.37.174] - CLI .138 and durable diagnostic recovery (candidate, 2026-11-01)

- Recommend CLI 0.166.138 and pair with JetBrains 0.4.190 only after verified upstream publication. Kernel remains 0.1.11.
- Retain actionable compaction/provider diagnostics in chat, preserve saved tool-result identity across reload and reconciliation, and prevent loss of completed tool output during transcript updates.
- Carry CLI source-delivery coverage and terminal Responses compaction failure repairs. Historical model acceptance remains 41/45; engineering checks do not rescore the image candidate.
- Require complete exact-source IDE host gates and public VSIX readback. Microsoft Marketplace remains deferred.

## [0.37.172] - CLI .134 Responses recovery pairing (candidate, 2026-10-31)

- Recommend CLI 0.166.134 and pair with JetBrains 0.4.189 after upstream publication is verified. Kernel remains 0.1.11.
- Carry CLI disconnect recovery, bounded request/reader settlement and preserved launch policy. The native host diagnostic now gives cleanup its own bounded deadline without adding model calls or changing task acceptance.
- Historical OpenAI task acceptance remains 39/45. Publication and controlled regressions do not add accepted model tasks.

## [0.37.171] - CLI .133 model compatibility and scoped mutation pairing (published, 2026-10-30)

- Recommend public CLI 0.166.133; pair with public JetBrains 0.4.188. Kernel remains 0.1.11.
- Carry the CLI fixes for required empty Responses reasoning summaries, optional self-evolution across cc ui, and custom OpenAI-compatible local/LAN model platforms with optional API keys. Preserve configured endpoints and model aliases, including localhost gateways.
- Carry the CLI's generic scoped mutation path schema fix, preserving execution-time scope and file-identity checks. The new provider-wire suite passed 10/10 tests; the combined related suites passed 34 tests, with 1 existing Windows skip. No independent IDE UI change or new real-model task acceptance is claimed.
- CLI and Open VSX publication and public artifact readbacks passed for source 2eb0c5b1e048509362f9d980f94acee55c2ffa9f. JetBrains is approved, listed and publicly downloadable, with its original payload verified against the official build. Microsoft Marketplace remains deferred.

## [0.37.170] - CLI .132 pairing (unreleased candidate, 2026-10-30)

- Recommend CLI 0.166.132; pair with JetBrains 0.4.187. Kernel remains 0.1.11.
- CLI candidate work preserves truncated provider responses, prevents tool execution from them, and allows at most one budgeted replan after complete usage settlement; private testing remains in progress. No independent IDE UI changes.
- This is unpublished source preparation, not a claim that the original broker evaluation is repaired. Require verified upstream CLI publication, exact-source IDE checks and public artifact readback.

## [0.37.169] - CLI .131 runtime pairing (candidate, 2026-10-29)

- Recommend CLI 0.166.131 and pair with JetBrains 0.4.186 after the required CLI and kernel releases are public and verified.
- Carry the new Goal verification, Memory consistency/cancellation/recovery and temporary-worktree boundaries through the paired CLI. Preserve existing host isolation, configuration and approval behavior.
- This source candidate is unpublished; exact-source host gates and public artifact readback remain required. Microsoft Marketplace is deferred.

## [0.37.168] - Goal evidence and budget CLI pairing (candidate, 2026-10-29)

- Recommend CLI 0.166.130 and pair with JetBrains 0.4.185.
- Carry the shared Goal budget, cancellation and workspace-evidence fixes through the paired CLI; preserve existing host isolation and recovery checks.
- Require verified public CLI installation, exact-source IDE gates and marketplace artifact readback before claiming publication.

## [0.37.167] - CLI pairing and onboarding validation (candidate, 2026-10-28)

- Recommend CLI 0.166.129 and pair with JetBrains 0.4.184.
- Retain shared model configuration, conversation isolation, and clean-home onboarding validation.
- Publish after verified public CLI installation and exact-source IDE gates; require public VSIX readback.

## [0.37.166] - Model configuration and conversation isolation (candidate, 2026-10-27)

- Distinguish configured, missing and unreadable LLM settings; protect configuration views from late results and show the scope of global connection changes.
- Reuse the CLI's shared model recommendation catalog and protocol-aware connection probes without replacing existing aliases.
- Add conversation-local `/model` selection and reset, retaining task/tab restoration and guarding context responses by process generation.
- Recommend CLI 0.166.128 and pair with JetBrains 0.4.183. Publish only after verified public CLI release and exact-source IDE gates; marketplace readback remains required.

## [0.37.165] - Optional self-evolution (2026-10-27)

- Add a self-evolution enable/disable control that works before a deployment exists and shares the CLI `evolution.enabled` setting with cc ui and JetBrains.
- Default fresh and automatically created local deployments to off; preserve explicit deployment opt-ins. Restart running Agent sessions after switching.
- Recommend CLI 0.166.127 and pair with JetBrains 0.4.181. Publication follows the CLI's verified public release and exact-source IDE checks.
- Repair the Marketplace overview's source pairing and historical public metadata contract. Version 0.37.164 stopped before publication; its immutable tag is retained.

## [0.37.164] - Stopped before publication (2026-10-27)

- The Marketplace overview metadata check rejected the candidate before VSIX packaging. No public extension was released from this tag.

## [0.37.163] - Saved input attachment protection (public, 2026-10-26)

- Preserve saved inputs and attachments while their Agent is running, preparing input, or awaiting confirmed termination, including partial pipe failures and failed stops.
- Recheck page and conversation identity when a queued discard reaches storage and before publishing its manifest change.
- Recommend public CLI 0.166.125. Exact-source checks and public archive readback passed; the verified publication is recorded in the CLI 0.166.126 follow-up evidence.

## [0.37.161] - CLI ingress display text recovery (candidate, 2026-10-25)

- Recommend CLI 0.166.121 and pair with JetBrains 0.4.178.
- The paired CLI accepts bounded Git, shell, Markdown and log display markers without mistaking them for malformed JSON; sensitive keys and malformed structured evidence still fail closed.
- Preserve the prior input delivery and Windows draft recovery fixes. Publication requires the paired public CLI, exact-source IDE gates and marketplace readback.

## [0.37.160] - Input delivery and draft recovery (unreleased candidate, 2026-10-24)

- Reject writes after input pipe failure, stdin end or process exit while retaining buffered final receipts and results.
- Preserve unknown durable delivery and return the actual dispatch outcome.
- Recover Windows draft publication from temporary sharing locks with bounded retries and page identity checks.
- Vendor Agent SDK 0.2.16; pair with JetBrains 0.4.177 and recommend CLI 0.166.118. Exact-source release gates and publication are pending; SDK and CLI publication precede the IDEs.

## [0.37.159] - CLI 0.166.117 pairing (2026-10-23)

- Pair with public CLI 0.166.117 and JetBrains 0.4.176.
- Keep release checks aligned with the configured CLI recommendation. The unpublished 0.37.158 / 0.4.175 candidates were retired after IDE preflight found a stale JetBrains Doctor test assertion; their immutable tags are retained.

## [0.37.158] - Unpublished candidate (2026-10-23)

- Recommend CLI 0.166.117 for source and command evidence projection, complete bounded JSON tool previews, cumulative evidence budgets, and separate image and provider token accounting.
- Update the package version and CLI pairing. Release verification uses the exact source commit and public artifact readback after the paired CLI and its dependencies are available.

## [0.37.157] - CLI 0.166.115 pairing (candidate, 2026-10-22)

- Recommend CLI 0.166.115 for JSON-compatible Agent tool evidence after Git, shell, code and slash commands.
- Source candidate; exact-source gates and public artifact verification are pending.

## [0.37.156] - CLI 0.166.114 pairing (2026-10-22)

- Recommend CLI 0.166.114 for Quick Ask waiting and terminal error reporting, cancellation, bounded governed chat setup, and local signed Evolution recovery.
- Published to Open VSX and publicly downloaded with the exact candidate hash. The paired CLI .114 still has the Agent tool-evidence error addressed in .115. Microsoft Marketplace was not published.

## [0.37.155] - CLI 0.166.112 pairing (2026-10-22)

- Recommend CLI 0.166.112 for native Gemini and Anthropic Quick Ask routing and provider URL normalization.
- Release tag: `ide-vscode-v0.37.155`. Public after the exact-source IDE gates and [publication workflow](https://github.com/chainlesschain/chainlesschain/actions/runs/39673804362) passed; the public archive and paired CLI version were read back.

## [0.37.154] - CLI 0.166.109 pairing (2026-10-21)

- Recommend CLI 0.166.109, which fixes saved LLM settings routing for Web Panel Quick Ask. This extension release updates its compatible CLI recommendation; it does not change extension runtime behavior.
- Release tag: `ide-vscode-v0.37.154`. The exact-source IDE gates and Open VSX artifact readback are recorded by the tagged workflow.

## [0.37.153] - Session recovery and CLI 0.166.108 (2026-10-21)

<!-- release108-status -->

- CLI 0.166.108 preserves complete tool rounds during session recovery and compaction, adds bounded repeated-read guidance, and persists background-worker terminal results under state-lock contention. IDE 0.37.153 / 0.4.170 pair with CLI 0.166.108. Repository Python dispatch diagnostics are excluded from the npm package. Child versions remain unchanged: Agent SDK 0.2.15, Session Core 0.3.20, Context/Memory Kernel 0.1.10 and Personal Data Hub 0.4.65.
- Channel status: **public; exact-source gates and public artifact readback verified**. CLI status: **public; exact-source gates and public artifact readback verified**.
- Source `e77c7ba85783576ac523dd73bc760bda63d91f3b`; [Actions](https://github.com/chainlesschain/chainlesschain/actions/runs/39486919504); [immutable receipt](https://github.com/chainlesschain/chainlesschain/blob/08ffc589ec0f0c7ad5af87eb54c5efcce739a2f9/docs/research/cli/evidence/release108-public/publication.json).
- No new model-task retest was run for this release. Historical `.105/.150/.167` generation and independent acceptance each collected **20/20** records and added **6** passes. Cumulative cross-version accepted deliveries remain **31/45** (**26/36** ordinary, **5/9** first-run), with **14** unaccepted; this is not a .108 single-round success rate. **NOT_PAID_READY**, **NOT_ADMITTED** and automatic promotion **HOLD** remain. Microsoft Marketplace remains unpublished. Native product **v5.0.3.140** is a separate release; desktop integration still requires matching builds, desktop authorization and native confirmation.

## [0.37.152] - Governed goal workflows and CLI 0.166.107 (2026-10-19)

- Add CLI goal snapshots to the plugin manager. Browse goals through a paged picker or select an explicit desktop goal connection, then view bounded text panels from trusted and consented plugins.
- Add goal-description handoff actions: export a proposal request for native desktop review, or use a separately authorized draft connection to select a native proposal, submit a pending draft, and look up its receipt. Keep the submission record to reconcile an unknown result; task changes still require desktop preview and confirmation.
- Use `deepseek-v4-1-flash-260910` as the default Volcengine model for new extension configurations.
- Pair with CLI `0.166.107` (using Session Core `0.3.20`) for the goal catalog, panels, draft commands, and faster Wiki pruning journal recovery.

## [0.37.151] - Task-delivery follow-up release (2026-10-18)

- Recommend public CLI 0.166.106 for brief action guidance, complete file writes in bounded segments, and accurate reasons for explicit HTTP 403 errors outside authentication or billing.
- Historical public pairing on 2026-10-18: CLI 0.166.106, Open VSX 0.37.151 and JetBrains 0.4.168, all strictly read back. Source `dca47fd91a209642b6536afd5bc9e99ec74c7d06` passed CLI CI 71/71, Strict 5/5, IDE 18/18 and ARM64 10/10; CLI npm OIDC publication preceded IDE publication. Microsoft Marketplace remains unpublished.
- Cumulative acceptance remains 31/45 across versions (ordinary 26/36, first-use 5/9); the remaining 14 tasks have not been retested on this pairing. Old failures remain recorded; release checks do not establish task acceptance.
- Historical evidence: [exact-source gates](https://github.com/chainlesschain/chainlesschain/blob/380d9926c2930045834e73b5025465f4d7414903/docs/research/cli/evidence/implementation-plan-2026-10-15/task-campaign-2026-10-18/next-release-validation/followup-106-final-gates-review.json) and [public artifact readback](https://github.com/chainlesschain/chainlesschain/blob/380d9926c2930045834e73b5025465f4d7414903/docs/research/cli/evidence/implementation-plan-2026-10-15/task-campaign-2026-10-18/next-release-validation/followup-106-public-package-set-review.json).

## [0.37.150] - Task-quality candidate (2026-10-18)

- Recommend CLI 0.166.105 for coding guidance, static import feedback and truthful completion with safe transport diagnostics.
- Pending exact-commit CLI/IDE/ARM64 gates, npm OIDC publication and public CLI availability. Published-package retesting follows release.
- Existing failures remain failures; this candidate does not claim all 36+9 samples passed.

## [0.37.149] - Session recovery and CLI 0.166.104 pairing (2026-10-17)

- Recommend CLI `0.166.104` after its exact-commit npm release and readback.
- Restart a failed Agent process before resending saved input, and preserve
  split UTF-8 output and bounded diagnostics through the shared SDK vendor.
- Keep formal paid evaluation unavailable; this release does not claim a
  completed 36-task or nine-install result.

## [0.37.148] - Recover draft storage capacity (2026-10-16)

- Reclaim empty records and recovery copies containing only accepted inputs
  when the 128-conversation limit is reached, including existing installations.
- Preserve unsent text, attachments, saved question answers and submissions
  whose acceptance is unknown or rejected. Keep unreadable records intact.
- Allow clearing empty composers at capacity and updating or discarding existing
  drafts in legacy stores over the limit. Explain how to recover space when all
  remaining records contain saved input.
- Retain the published CLI `0.166.103` recommendation.

## [0.37.147] - Formal budget boundary pairing (2026-10-16)

- Recommend CLI `0.166.103` after its exact-commit npm release and readback.
- Keep formal paid evaluation unavailable until account, host and budget
  evidence is accepted; the extension does not claim a completed 36+9 run.

## [0.37.146] - Session pricing and runtime pairing (2026-10-15)

- Recommend CLI `0.166.102` after its public npm release and the exact commit's
  complete CLI, IDE and ARM64 release gates.
- Pair with repaired session pricing validation and the reviewed model tiers,
  runtime reliability improvements and citation source snapshots.
- Display aggregate token usage when detailed input/output counts are absent.

## [0.37.145] - Restore chat drafts and correct connection checks (2026-10-14)

- Load the new composer after resetting or resuming a chat and after closing
  its last tab, fixing the persistent wait for saved attachments before send.
- Offer a retry when saved draft loading fails, preserving local text and
  attachment validation. Refresh retained Webviews with the updated protocol.
- Test LLM connections using the chat panel's current CLI selection. Report
  missing CLI dependencies as a launcher failure before connection testing.

- Recommend CLI `0.166.101` and Context Memory Kernel `0.1.10` after child
  publication, public CLI verification and the final commit's complete CLI,
  IDE and ARM64 release gates.
- Pair with compaction refusal when the selection plan would empty a nonempty
  context or discard its newly derived summary. Rejection preserves the session
  context and head while retaining settled provider usage.
- Retain the bridge compatibility floor and separate formal/native acceptance.

## [0.37.144] - Bounded stream retry pairing (2026-10-13)

- Recommend CLI `0.166.100` after its public npm release and this exact
  commit's complete CLI, IDE and ARM64 release gates.
- Pair with cancellable Retry-After handling capped at 60 seconds, terminal
  error and visible-output replay guards, and corrected chat token callbacks.
- Retain the bridge compatibility floor; formal evaluation and native/durable
  acceptance remain separately evidenced.

## [0.37.143] - Model and runtime safety pairing (2026-10-12)

- Recommend CLI `0.166.99` after it is public and this exact release commit’s
  CLI, IDE and ARM64 gates pass.
- Defer periodic Workbench reads during actions and discard older projection
  results. Keep fresh authority/revision checks and post-mutation canonical reads.
- Scope refresh and action bookkeeping to each panel so closing/reopening cannot
  inherit a pending operation or suppress the new panel’s timer.
- Keep real-host performance and formal/native acceptance separate from local
  regressions; preserve existing deadlines and original failure evidence.

## [0.37.142] - Pair with live-task delivery and cost fixes (2026-10-11)

- Recommend CLI `0.166.98` after its public npm release and the final source
  CLI, IDE and ARM64 validation gates pass.
- Align Doctor and upgrade guidance with the paired CLI's task scope, budget
  recovery, authentication usage and first-run diagnostic fixes.
- Retain the bridge compatibility floor and separate experimental native
  recovery and formal evaluation from this paired release.

## [0.37.141] - Pair with retained CLI diagnostic evidence (2026-10-10)

- Recommend CLI `0.166.97` after its public npm release and this extension's
  exact-commit release gates pass.
- Reuse the unchanged Agent SDK 0.2.14 vendor output and preserve the existing
  bridge compatibility floor.
- Keep experimental native-review and formal-evaluation acceptance separate
  from this paired release.

## [0.37.140] - Pair with CLI model review and diagnostic evidence (2026-10-09)

- Recommend CLI `0.166.96` after its public npm release and this extension's
  exact-commit release gates pass.
- Include explicit regressions for foreign-session mode acknowledgments and
  APNG decoded pixel limits in the extension unit gate.
- Retain the compatibility floor and runtime capability diagnostics; experimental
  native review and durable Windows/macOS recovery remain outside release acceptance.

## [0.37.139] - Pair with strict settings write fairness (2026-10-08)

- Recommend CLI `0.166.94` after its public npm release and this extension's
  exact-commit release gates pass.
- The paired CLI reduces contention between concurrent permission-rule writes
  while retaining the two-second lock deadline, synchronous revocation and
  unknown-commit handling.
- Retain the base bridge compatibility floor and live input receipt/mode
  capability diagnostics.

## [0.37.138] - Pair with bounded investigation recovery (2026-10-08)

- Recommend CLI `0.166.93`, Session Core `0.3.18`, and Context Memory Kernel
  `0.1.8` after their public
  npm release and the extension's exact-commit release gates pass.
- The paired CLI bounds repeated evidence inspections and authenticated
  artifact reads, and includes organization goal and notification services.
- Install checked-out verifier dependencies before combining accessibility
  and performance evidence from Linux, Windows, and macOS.

## [0.37.137] - Candidate runtime and release validation fixes (2026-10-07)

- Recommend CLI `0.166.92` after its public npm release and the extension's
  exact-commit release gates pass; this entry does not establish publication.
- Pair with Session Core `0.3.17` and Context/Memory Kernel `0.1.7`, including
  Windows scheduler sidecar ACL initialization and record/replay digest handling
  that retains secret and PII checks for captured content.
- Refresh versioned installation and upgrade guidance while retaining the
  base compatibility floor and runtime capability checks.

## [0.37.136] - Pair with cross-platform CLI fixes (2026-10-06)

- Recommend CLI `0.166.91` after its public npm release and the extension's
  exact-commit release gates pass.
- Include the current IDE source changes with the Windows native evaluator
  compatibility fixes and refreshed Session Core and Personal Data Hub packages.

## [0.37.135] - Pair with CLI project and data recovery tools (2026-10-06)

- Recommend CLI `0.166.90` after its public npm release and the extension's
  exact-commit release gates pass.
- The paired CLI persists Personal Data Hub projection recovery and provides
  explicit consumer retirement and bounded cleanup of historical receipts.
- Use the CLI's `project risk-evaluate` and `project task-description-preview`
  commands with explicit offline snapshots. Risk checks distinguish incomplete
  source data from zero matching rule signals; description previews do not write.

## [0.37.134] - Wire real panel capture and restart diagnostics (2026-10-05)

- Connect explicit protocol capture to the actual chat panel and preserve raw
  input, output and drained exit records through the host relay.
- Add bounded initial/restart host diagnostics with immutable attempt archives
  and process-tree cleanup confirmation. Recommend CLI `0.166.89`.

## [0.37.133] - Capture optional raw session evidence (2026-10-05)

- Add an optional protocol observer for input attempts, output and drained process
  exits, with session generations and ordered records for evaluation import.
- Keep observation disabled by default; ordinary chat does not create capture files.
- Recommend CLI `0.166.88`, which validates host evidence and explicit failures
  through the existing Eval/outcome contracts. Real GUI/provider acceptance remains open.

## [0.37.132] - Diagnose actual session capabilities (2026-10-05)

- Report input acceptance receipts and the confirmed approval mode from the
  active session. A compatible CLI version alone no longer implies full readiness.
- Show the minimum bridge version and recommended CLI pairing separately;
  retain draft recovery and avoid replaying inputs with unknown delivery.
- Recommend CLI `0.166.87` for October model contracts and indexed memory queries.

## [0.37.131] - Bound image decoding and file snapshots (2026-10-04)

- Preserve image draft saving on Windows when private staging paths exceed the
  legacy 260-character limit; keep the same validation and cleanup boundaries.
- Validate supported image container structures, cumulative frame work and frame
  counts before creating previews; cancel or terminate stalled decoding Workers.
- Render only validated 40px frame bitmaps, release retired frames, and read
  attachment bytes through one bounded file handle. Original bytes stay intact.
- Recommend CLI `0.166.86`; final publication requires the complete release gates.

## [0.37.130] - Isolate drafts across Webview reloads (2026-10-04)

- Bind draft saves and acknowledgements to each page execution, including when
  the editor reloads cached HTML. Ignore retired pages and delayed responses.
- Refuse obsolete image writes before publishing their manifest, finish image
  cleanup after discarding an empty draft, and retain recovery error feedback.
- Generate page IDs with cryptographic random bytes in both Webviews and browser
  validation environments that do not expose the secure-context UUID API.
- Include the image draft recovery improvements prepared in the unpublished
  0.37.129 candidate and retain the CLI `0.166.85` recommendation.

## [0.37.129] - Validated image draft recovery (unreleased candidate, 2026-10-04)

- Keep image save acknowledgements tied to the current attachment revision;
  text-only saves cannot hide image validation errors.
- Bind saves and acknowledgements to each Webview instance so a delayed response
  or image preparation from a replaced page cannot approve or overwrite a new draft.
- Show host-validated attachment previews and refresh draft status after reads.
- Exercise paste/drop, validation refusal, removal, session switching, and full
  process recovery with image hashes and zero automatic image submission.
- Retain original Extension Host failure diagnostics for reproducible failures.
- Recommend CLI `0.166.85` after its public npm release.

## [0.37.128] - Resume the streaming performance release (2026-10-03)

- Include the bounded streaming layout and selection improvements prepared in
  0.37.127, retaining the published CLI 0.166.84 pairing.
- Use a new release tag after 0.37.127 was tagged on a commit with failing CLI
  checks. Restore native validation and fix disabled-client IPC cleanup before
  rerunning the complete release gates.

## [0.37.127] - Bound streaming layout work (unreleased candidate, 2026-10-03)

- Append streaming text to adjacent nodes capped at 4096 UTF-16 characters,
  retaining the selected prefix and preserving text without added whitespace.
- Keep surrogate pairs together, including pairs completed in a later chunk.
- Cache selection state on selectionchange to reduce layout work while following
  a growing reply; completed replies still render Markdown once.
- Add token-gated measurements using the installed Webview and production
  renderer for 10K, 100K and 200K replies, with raw timing and selection checks.
- Recommend the published CLI 0.166.84; no new CLI dependency is required.

## [0.37.126] - Pair with CLI 0.166.84 scoped permission revocation (2026-10-02)

- Recommend CLI `0.166.84`, including when npm lookup is unavailable or stale.
- In the paired CLI, official scoped permission mutations synchronously revoke
  active shell permits before durable writes in the same runtime. Restoring the
  rules cannot revive a stale permit; late results cannot report success.
- Preserve storage targets during callbacks, reject reentrant authority reads
  and writes, and retain fail-closed persistence outcomes.
- Cross-process notification and external file edits remain under development.
- Retain the existing editor controls, compatibility floor, and draft recovery.

## [0.37.125] - Pair with CLI 0.166.83 execution authority fixes (2026-10-01)

- Recommend `chainlesschain@0.166.83`, including when npm lookup is unavailable
  or stale; publish this extension only after that CLI is publicly available.
- Carry the CLI's unattended policy wiring, frozen execution inputs, WebSocket
  policy revisions, and same-runtime official settings-write revocation into
  IDE chat. Cross-process settings generations remain under development.
- Preserve CLI storage roots when applying settings environments and reject
  malformed or reserved plugin defaults without blocking ordinary tool values.
- Retain investigation recovery, saved failure evidence, and draft recovery
  from the previous pairing.

## [0.37.124] - Pair with CLI 0.166.82 investigation recovery (2026-10-01)

- Recommend the published `chainlesschain@0.166.82` CLI, including when npm
  lookup is unavailable or returns an older version.
- Count Issue queries, artifact downloads, and saved-log inspection as
  investigation. Repeated reads of the same GitHub Issue across web, CLI, and
  API routes share a recovery budget while linked PRs remain distinct.
- Preserve failed-test assertions, source locations, and suite verdicts from
  colored CI logs, including when downloading the failed log succeeds.
- Retain the original failure evidence through context compaction, restart,
  and task-note handoff into a fresh conversation.
- Correct GitHub CLI commands routed to the Git tool and keep established
  evidence after unrelated command errors. CLI regression coverage exercises
  mixed investigation, repeated compaction, edits, and real verification.
- Upgrade the paired CLI to receive these runtime recovery fixes in IDE chat.

## [0.37.123] - Pair with CLI 0.166.81 policy revisions (2026-09-30)

- Recommend the published `chainlesschain@0.166.81` CLI.
- Capture Plan and approval snapshots before asynchronous shell permission
  checks. During an active Docker egress command, committed policy revisions
  revoke the broker and target container instead of allowing stale authority.
- Use Session Core `0.3.14` for monotonic per-session approval revisions. This
  covers supported in-process changes; external settings and policy writes
  still require a unified revision mechanism.
- Keep Plan snapshot reads free of state changes, so inspecting a plan does
  not change its revision or invalidate an active command.
- Keep editor controls, capability floor, and saved-draft recovery behavior.

## [0.37.122] - Pair with CLI 0.166.80 Docker revocation candidate (2026-09-29)

- Recommend `chainlesschain@0.166.80` after its exact-commit CLI matrix and
  public npm readback pass. Runtime Docker egress revocation stays in the CLI;
  the editor receives only the bounded command outcome.
- Retain the `0.37.121` cold initialization and saved-draft recovery fix.
- Recycle an agent that remains uninitialized after the two-minute deadline;
  an explicit resend starts a fresh child instead of waiting on the stalled one.

## [0.37.121] - Allow slow CLI initialization before chat dispatch (2026-09-29)

- Wait up to two minutes for the CLI's `system/init` handshake when a first
  persisted session is bootstrapping or running startup hooks. Saved input is
  sent once after initialization; a timeout still leaves it recoverable.
- Fail the pending input promptly if the CLI reports an initialization error,
  including an error that arrives before the input waiter is registered.
- Continue recommending the publicly available `chainlesschain@0.166.79` CLI.

## [0.37.120] - Pair with CLI 0.166.79 Docker egress candidate (2026-09-29)

- Recommend `chainlesschain@0.166.79` after its exact-commit release checks and
  public npm readback complete.
- Keep Docker domain egress and command approval in the CLI host; the editor
  receives only the CLI capability report and command outcome.

## [0.37.119] - Pair with CLI 0.166.78 recovery candidate (2026-09-28)

- Recommend `chainlesschain@0.166.78` after its exact-commit release checks and
  public npm readback complete.
- Preserve verified history, draft, and interruption state through host reloads;
  avoid a redundant workbench quit during managed macOS multi-window tests.
- Keep host authority, approval, and sandbox enforcement in the paired CLI.

## [0.37.118] - Pair with CLI 0.166.77 bounded Skill decisions (2026-09-27)

- Recommend `chainlesschain@0.166.77` in runtime upgrade guidance and release
  metadata, including when npm lookup is unavailable.
- Carry the CLI's 256 KiB request/response limits for optional local Skill
  decisions and its fail-closed handling of unknown model usage across durable
  session resume. The extension does not invoke decision modes in IDE chat.
- Keep approval, sandbox, and editor bridge authority in the CLI host.

## [0.37.117] - Pair with CLI 0.166.76 state lock and evaluation fixes (2026-09-26)

- Recommend `chainlesschain@0.166.76` in runtime upgrade guidance and release
  metadata, including when the npm version lookup is unavailable.
- Include the paired CLI's concurrent state lock handoff fix, preserving a
  replacement owner's lock and recognizing completed release handoffs.
- Include the paired CLI's fix for circular evaluation module imports that
  could fail before evaluation, evidence, supervision, or promotion initialized.
- Keep existing execution approval, sandbox boundaries, and bridge compatibility;
  the runtime fix is delivered by upgrading the CLI.

## [0.37.116] - Recover stalled investigations with CLI 0.166.74 (2026-09-25)

- Recommend `chainlesschain@0.166.74` in runtime upgrade guidance, Marketplace
  metadata, and installation instructions.
- Include the paired CLI's recovery for repeated Git/CI queries and saved-log
  parsing, retained evidence across compaction, Windows Bash stdin execution,
  and guidance for Git arguments, PowerShell selection, and JSON BOMs.
- Acknowledge every accepted chat send immediately, including follow-ups queued
  in a persistent session. An acknowledgement timeout no longer diagnoses a
  missing CLI or marks an active request as finished.
- Retain the CLI's offline PM effect evidence and existing execution approval
  and sandbox boundaries.

## [0.37.115] - Pair with CLI 0.166.73 PM evidence workflow (2026-09-24)

- Recommend `chainlesschain@0.166.73` in runtime upgrade guidance and installation instructions.
- Pair with the CLI's offline, signed PM effect evidence and conservative cohort accounting. Target-environment PM/Pilot outcomes and complete costs remain unverified.
- Keep Eval authority and provider credentials in the CLI host; the extension gains no new execution authority.

## [0.37.114] - Pair with CLI 0.166.72 decision timeout fix (2026-09-23)

- Recommend the publicly verified `chainlesschain@0.166.72` release in runtime
  upgrade guidance, Marketplace metadata, and installation instructions.
- Describe the CLI's local Skill decision timeout as a recorded
  `provider-timeout` with unknown usage; the CLI also tightens offline quality
  checks with one-sided 95% exact binomial bounds.
- Keep decision modes limited to durable, single-prompt headless CLI sessions.
  The extension gains no decision-model credentials, routing, or execution
  authority.

## [0.37.113] - Pair with governed CLI 0.166.71 (2026-09-23)

- Recommend the publicly verified `chainlesschain@0.166.71` release in runtime
  upgrade guidance, marketplace metadata, and installation instructions.
- Pair with the CLI's optional local Skill decision provider selection while
  keeping its default `off`, durable-session, candidate,
  budget, and fail-closed endpoint boundaries in the CLI.
- Keep decision-model credentials and routing authority out of interactive IDE
  sessions and the extension.

## [0.37.112] - Pair with governed CLI 0.166.70 (2026-09-22)

- Recommend the publicly verified `chainlesschain@0.166.70` release in runtime
  upgrade guidance, marketplace metadata, and installation instructions.
- Pair with the CLI's optional typed Jev Skill-routing pilot while keeping its
  `off` default, durable-session requirement, budget ledger, and fail-closed
  provider boundary in the CLI host.
- Keep `shadow` and `suggest` unavailable in interactive IDE sessions until
  separate IDE controls and evidence gates are implemented; this release does
  not add decision-model credentials or execution authority to the extension.

## [0.37.111] - Pair with governed CLI 0.166.69 (2026-09-21)

- Recommend the publicly verified `chainlesschain@0.166.69` release in runtime
  upgrade guidance, marketplace metadata, and installation instructions.
- Carry policy-bound Volcengine function requests, durable replay and revocation
  decisions, supervised child execution, and signer-status rollback protection
  into IDE-driven Agent sessions while authority remains in the CLI host.
- Keep the extension a bounded CLI client; it receives fixed projections and
  does not gain function execution, revocation, or publication authority.

## [0.37.110] - Pair with governed CLI 0.166.68 (2026-09-20)

- Recommend the publicly verified `chainlesschain@0.166.68` release in runtime
  upgrade guidance, marketplace metadata, and installation instructions.
- Carry the CLI's governed browser actions, durable download quarantine, and
  corrected cross-platform path and byte-stream handling into IDE-driven Agent
  sessions while keeping execution authority in the CLI host.
- Pair only after Session Core `0.3.13`, Context/Memory Kernel `0.1.5`, and
  Personal Data Hub `0.4.62` were published with provenance and every child
  archive passed the public npm byte audit.

## [0.37.109] - Recover bounded Agent loops with CLI 0.166.65 (2026-09-19)

- Recommend the publicly verified `chainlesschain@0.166.65` release in runtime
  upgrade guidance, marketplace metadata, and installation instructions.
- Carry the CLI fix that keeps recovery-generated pause turns out of repeated
  file-read and identical large-output retry counters, so recovery guidance
  cannot itself trigger the same six-batch no-progress guard.
- Apply the same bounded semantics to remote and post-compaction recovery while
  real repeated reads, unrelated remote discovery, and policy rejection loops
  remain fail closed in the CLI host.
- Keep the extension a bounded CLI client; execution and recovery authority
  remain in the exact-gated CLI release.

## [0.37.108] - Pair with CLI 0.166.63 governed evolution (2026-09-19)

- Pair with the publicly verified `chainlesschain@0.166.63` release in runtime
  upgrade guidance, marketplace metadata, and installation instructions.
- Carry the CLI's governed RSIAgent evolution batches 9-23 into IDE-driven
  Agent sessions: budget executor with signed receipts and execution host,
  volcengine provider adapter with usage settlement and live probe, signed
  provider settlement, standalone PM business grader with signed task binding,
  desktop read-only outcome reader with DB identity hardening and signed DB
  path binding, pre-run seal gate and sealed state-migration chain, failure
  state seal and tainted host gate, durable transition committer, authenticated
  chain-head recovery, and SQLite recovery-snapshot durability retention.
- Keep the IDE bridge a bounded CLI client; this pairing changes neither
  execution authority nor the extension's compatibility floor.

## [0.37.107] - Correct CLI pairing for 0.166.62 (2026-09-18)

- Recommend the publicly verified `chainlesschain@0.166.62` release in runtime
  upgrade guidance, marketplace metadata, and installation instructions.
- Keep the IDE bridge a bounded CLI client; this correction changes neither
  execution authority nor the extension's compatibility floor.

## [0.37.106] - Pair with governed PM exploration recovery (2026-09-17)

- Pair with `chainlesschain@0.166.60` after its exact-SHA CLI and strict-sandbox
  matrices and public npm readback complete.
- Carry the CLI-owned bounded Broad/Deep PM exploration plans, independent
  result grading, and authenticated recovery evidence into IDE-driven Agent
  sessions without granting the extension execution or promotion authority.
- Keep production qualification, durable authority, and fail-closed recovery
  decisions in the CLI host; this release adds no editor-owned bypass.

## [0.37.105] - Continue long tasks with durable notes (2026-09-16)

- Pair with `chainlesschain@0.166.59` and Context/Memory Kernel `0.1.4`.
- Save bounded task goals, file evidence, failures, changes, and next steps to a
  workspace-local Markdown projection throughout long IDE conversations.
- Add **Continue in New Conversation with Task Notes** so a completed tool
  boundary can hand verified notes to a fresh chat without copying the full
  prior transcript or inheriting temporary permissions.
- Rebuild missing or altered Markdown from canonical session checkpoints and
  surface save/load failures without silently starting the task from scratch.

## [0.37.104] - Recover IDE repair tasks with CLI 0.166.58 (2026-09-16)

- Pair with the publicly verified `chainlesschain@0.166.58` release.
- Recover IDE-driven repair tasks from stale hash-edit snapshots and completed
  tool batches without discarding the active diagnostic context.
- Preserve bounded foreground, background, and remote CI diagnostics across
  paging and compaction so follow-up repairs receive the actual failure evidence.
- Carry the CLI's normalized eval outcome metrics and bounded retry for transient
  Windows session-state sharing conflicts without replaying message mutations.

## [0.37.103] - One-click TEST deployment for Skill evolution (2026-09-15)

- Pair with the publicly verified `chainlesschain@0.166.56` release.
- Provide the Configure Skill Evolution entry point for generating or refreshing
  a local TEST credential before a formal certificate exists, then replacing it
  with the formal certificate through the same governed deployment flow.

## [0.37.102] - Pair with CLI 0.166.52 (2026-09-15)

- Pair with `chainlesschain@0.166.52`, whose npm release gate waits for the
  authoritative exact-SHA matrix rather than failing while hosted runners queue.

## [0.37.101] - Pair with CLI 0.166.51 (2026-09-15)

- Superseded by the 0.37.102 / CLI 0.166.52 release pairing.

## [0.37.99] - Accurate chat context usage (2026-09-14)

- Pair with `chainlesschain@0.166.49`, which reports the actual request context
  window for custom endpoints and configured overrides.
- Show the primary model request's context use in the chat panel, excluding
  sub-agent and semantic-compaction calls; transcript estimates remain labeled.
- Retain cache-read and cache-write totals after a chat turn completes.

## [0.37.98] - Pair with CLI 0.166.48 (2026-09-14)

- Recommend the publicly verified `chainlesschain@0.166.48` OIDC release.
- Pair with repeated balanced plugin evaluation samples, confidence intervals,
  and reviewer-owned holdout suites in the CLI.
- Carry the CLI's restart-safe Headless deferred questions with binding checks
  and one-time answer consumption, plus indexed paged background-session status.
- Pair with host-supplied semantic recall candidates bound to revision/digest,
  lifecycle, scope, expiry, and sink enforcement in Context Memory Kernel 0.1.3.
- Synchronize the vendored Agent SDK 0.2.10 Context/Memory protocol projection.
  Runtime authority remains with the CLI; no new editor controls are implied
  for CLI-only evaluation options or Headless workflows.

## [0.37.97] - Pair with CLI 0.166.47 (2026-09-13)

- Recommend the publicly verified `chainlesschain@0.166.47` release after its
  npm publication and exact-SHA CLI and sandbox gates.
- Surface the paired CLI's governed Evolution/wiki revalidation, native
  Responses transport, plugin evaluation/deferred-question flow, and paginated
  background-session access without adding editor-owned authority.
- Retain the bounded CLI bridge while pairing with reliable background
  keeper/worker heartbeat coordination and explicit `shell: false` command
  execution.

## [0.37.96] - Separate chat composer controls (2026-09-13)

- Add a clear vertical gap between the chat message input and its Send, Plan,
  Stop, and New control row.
- Continue recommending the published `chainlesschain@0.166.46` CLI release.

## [0.37.95] - Governed context and chat usability (2026-09-12)

- Keep protected context within the CLI compaction budget instead of failing an
  oversized IDE conversation before compacting it.
- Put the chat message field on its own row and group controls beneath it.
- Allow sufficient Windows cold-start time for the owner-only bridge lockfile
  publisher without adding an insecure permission fallback.
- Recommend the exact-gated `chainlesschain@0.166.45` CLI release.

## [0.37.94] - Use the DeepSeek V4 Flash GA default (2026-09-11)

- Use `deepseek-v4-flash-ga-260731` as the Volcengine text-model default in
  the connection wizard.
- Keep the previous `deepseek-v4-flash-260425` model available for existing
  installations and explicit configurations.
- Recommend the exact-gated `chainlesschain@0.166.44` CLI release that carries
  the same default for terminal and bundled runtimes.

## [0.37.93] - Configure governed Skill evolution (2026-09-10)

- Add **ChainlessChain: Configure Skill Evolution**, with native descriptor and
  trust-root file pickers, signature verification, persisted enable/disable
  controls, and an explicit effective deployment status.
- Keep automatic active promotion on `HOLD`; the extension delegates all
  verification and profile writes to CLI `0.166.43` and never stores governance
  keys or grants release authority.
- Recommend CLI `0.166.43` and share its owner-only deployment profile with the
  terminal, JetBrains plugin, and `cc ui`.

## [0.37.92] - Pair with CLI 0.166.38 (2026-09-09)

- Recommend CLI `0.166.38` after its npm publication, including when npm version lookup is unavailable.
- Preserve verified model-setting saves and connection-test behavior while adopting the latest CLI fixes.

## [0.37.91] - Verify model connection writes (2026-09-08)

- Recommend CLI `0.166.36` and prompt older installations to upgrade, including
  when npm lookup is unavailable. Publish this plugin after CLI registry verification.
- Compare the saved provider, address and models with the submitted form before
  confirming a save or refreshing chat configuration. Report an unconfirmed write
  when the CLI exits successfully but readback still contains different values.
- Use CLI `0.166.36` for reasoning-model connection tests, with isolated CLI/IDE
  regression coverage for key retention, vision clearing and endpoint replacement.

## [0.37.90] - Recoverable Evolution Workbench and complete version history (2026-09-08)

- Recover from stalled CLI pipes, disconnects and read timeouts; ignore responses
  from replaced connections and allow refresh after failed initialization.
- Verify all CLI pages before displaying counts, searching or reviewing versions,
  with up to 10,000 candidates and 25 rows per displayed page.
- Show unavailable counts and Pilot governance status accurately, and retain loading
  state when a Webview reconnects.
- Add a three-platform browser journey using a real signed local-test CLI deployment
  for approval, rollback and restart persistence. Production deployment gates remain required.

## [0.37.89] - Downloaded webpage chunks and visible fetch errors (2026-09-08)

- Recommend CLI `0.166.34` for large-page downloads and local snapshot paging.
- Support keyword web discovery, local saved-page search and long-file match
  navigation through the CLI, with clear tool traces and protected read boundaries.
- Show the actual tool error, error code and recovery guidance in chat instead
  of only a generic `web_fetch failed` or `run_shell failed` line.
- Read subsequent webpage chunks from the downloaded snapshot without
  repeating remote requests; distinguish partial downloads from complete pages.

## [0.37.88] - Reliable web fetch and CI-log recovery (2026-09-07)

- Recommend `chainlesschain@0.166.32` and prompt older CLI installations to upgrade.
- Consume the CLI's Node 22 DNS fix, bounded fetch duration and structured
  HTTP/network errors with retry guidance.
- Recover repeated failed downloads and unchanged GitHub Actions logs while
  retaining useful evidence through context compaction and preserving status queries.
- Keep the existing IDE permission, bridge and execution boundaries.

## [0.37.87] - Page-first workspaces and custom LLM connections (2026-09-07)

- Recommend CLI `0.166.30` for atomic custom-connection configuration and
  protocol-correct connection tests.
- Open Evolution Workbench on a status overview and version list, with a return
  path from details, capability checks and fresh-state confirmation for mutations.
- Open Skills on a browsable, filterable, paginated library instead of an input
  prompt. Preserve canonical retrieval evidence and keep all catalog actions read-only.
- Configure official providers or custom relays in one form, including protocol,
  base URL, arbitrary model aliases, optional vision model and a scoped API key.
- Keep saved credentials out of the Webview and argv; save before testing and
  require a separate key when changing destinations.
- Support isolated Workbench profiles with an explicit local-test label. Real
  governed operation still requires a trusted deployment, identity and approvals.

## [0.37.86] - Reliable long-running task recovery (2026-09-06)

- Recommend the publicly verified `chainlesschain@0.166.29` release.
- Recover sustained exploration that makes no implementation progress, while
  preserving focused search, edits, validation, and the current task context.
- Make **Stop** reliable when chat state is stale: interrupt first, terminate
  an unresponsive process after five seconds, and terminate immediately on a
  second click. Late output from the stopped process is ignored.

## [0.37.85] - Efficient long-document tasks (2026-09-06)

- Show the requested line range and long-line column in file-read traces so
  forward paging can be distinguished from repeatedly reading the same page.
- Recommend `chainlesschain@0.166.28`, which directs task-count questions to
  current status sections and local aggregation instead of full-document dumps.
- Reuse identical large command output already in context, explicitly report
  truncated script output, and detect repeated code/shell dumps across compaction.
- Preserve normal paging, rereads after edits, and execution of every authorized
  command while bounding no-progress output loops.

## [0.37.84] - Durable long-running chat tasks (2026-09-06)

- Recommend the exact-gated public `chainlesschain@0.166.24` release and let
  interactive streamed Agent turns continue until completion or an explicit
  stop. Explicit turn, cost, environment, and session budgets remain
  authoritative; unattended runs retain their conservative default ceiling.
- Add `chainlesschain.chat.maxTurns`; `0` follows the CLI's unlimited
  interactive default, while a positive value applies an explicit per-message
  cap without discarding the current session history.
- Preserve exact large-file read cursors across context compression, including
  oversized single lines, and avoid reinjecting unchanged pages while still
  invalidating cached results after a file changes.
- Keep normal startup Docker-optional. Explicit sandbox and managed-policy
  requests continue to fail closed when their required runtime is unavailable.

## [0.37.83] - CLI 0.166.22 session lease recovery (2026-09-05)

- Recommend the exact-gated `chainlesschain@0.166.22` release, which keeps
  persistent IDE Agent hosts responsive while slow foreground commands run and
  permits the unchanged live lease owner to recover after an event-loop stall.
- Compare the installed CLI with the extension's exact recommended release at
  startup, even before the best-effort npm lookup, and offer
  `npm i -g chainlesschain@latest` when an older CLI is detected.
- Preserve the existing base bridge protocol floor and all fail-closed
  capability checks while publishing a new immutable VSIX.

## [0.37.82] - Workbench capability preflight (2026-09-04)

- Check the App Server's declared Evolution Workbench capability before
  issuing any Workbench RPC, preventing the command failure shown when the
  installed CLI has no governed Workbench host configured.
- Explain disabled and unavailable deployments in the editor while keeping
  review and rollback safely unavailable; read-only deployments expose only
  the methods explicitly advertised by the CLI.
- This patch does not provision a Workbench host, identity, PKI, promotion
  writer, or rollback authority; those remain deployment-owned prerequisites.
- Add the Workbench regression suite to the immutable VSIX release gate.

## [0.37.81] - Governed evolution review and retrieval (2026-09-04)

- Add native, read-only Evolution Workbench and Skill Retrieval surfaces backed
  by strict CLI-issued projections and exact digest validation.
- Add governed knowledge conflict review through the canonical App Server
  bridge without granting the extension approval or publication authority.
- Recommend the exact-gated `chainlesschain@0.166.21` release and publish only
  after the shared CLI, sandbox, host, and immutable VSIX gates pass.

## [0.37.80] - Collision-safe CLI startup (2026-09-03)

- Prevent the first chat turn from racing asynchronous CLI discovery during
  extension activation.
- Prefer the unambiguous `chainlesschain` executable before the shorter npm
  aliases, so an unrelated system `cc` cannot receive `cc agent` arguments.
- Recommend the exact-gated public `chainlesschain@0.166.20` release and retain
  fallback support for installations where only the valid `cc` alias exists.
- Pair with `@chainlesschain/session-core@0.3.10`, whose published structured
  evolution-memory export restores public-install Agent startup.

## [0.37.79] - Reviewed App Server approvals (2026-09-02)

- Add a bounded native review flow for App Server permission requests with
  approve-once, exact requested-permissions-for-turn, and decline decisions.
- Bind every decision to the exact thread, turn, item, operation, policy
  digests, nonce, and expiry supplied by the CLI-owned request.
- Fail closed on expired, oversized, malformed, or dismissed requests without
  granting the extension independent permission authority.

## [0.37.78] - CLI 0.166.16 release-evidence hardening (2026-09-01)

- Recommend the exact-gated `chainlesschain@0.166.16` release and align the
  packaged Open VSX overview, install command, immutable tag, and VSIX links.
- Pair the extension with the CLI's authenticated, commit-bound qualification
  evidence and pinned Node.js 22.22.2 qualification runtime without changing IDE
  bridge behavior or authority.
- Expand only the final Linux host-and-publish job budget to 210 minutes while
  retaining exact 25-minute host-journey deadlines and 70-minute Windows/macOS
  job budgets.
- Publish only after the exact shared release SHA completes CLI, Strict
  Sandbox, IDE, and protected qualification gates.

## [0.37.77] - CLI 0.166.15 formal quality hotfix (2026-08-31)

- Recommend the exact-gated `chainlesschain@0.166.15` hotfix and align the
  packaged Open VSX overview, install command, immutable tag, and VSIX links.
- Keep the IDE bridge behavior unchanged while the CLI restores formal
  single-Agent/Graph quality evaluation startup without widening shell,
  network, MCP, plugin, IDE, or sub-agent authority.
- Publish only after the exact shared release SHA completes CLI, Strict
  Sandbox, IDE, and protected formal-quality gates.

## [0.37.76] - CLI 0.166.14 Windows startup hotfix (2026-08-31)

- Recommend the fully gated public `chainlesschain@0.166.14` release and align
  the packaged Open VSX Overview, install command, immutable tag, and direct
  VSIX links with this compatibility update.
- Restore Docker-optional normal agent startup while keeping explicit sandbox
  and managed-policy requests fail closed; on Windows, resolve native
  `PATHEXT` executables before Docker Desktop's extensionless POSIX shim.
- Require the exact CLI release SHA to pass CLI CI and Strict Sandbox on Linux,
  Windows, and macOS before publishing this extension candidate.

## [0.37.75] - Canonical Context/Memory projection (2026-08-30)

- Project the CLI-owned Context/Memory stage and bounded context-plan changes
  into chat without granting the Webview independent memory-write authority.
- Consume the generated Agent SDK `0.2.7` Context/Memory and App Server pilot
  contracts, rejecting stale or malformed authority projections.
- Pair the candidate with CLI `0.166.12` and require the complete exact-SHA
  Linux, Windows, macOS, Remote-SSH, browser, and ARM64 gates before Open VSX
  publication.

## [0.37.73] - Durable Graph review and settlement (2026-08-29)

- Project bounded CLI-owned Graph history, revision diff, and time-travel
  evidence without importing event payloads or mutation authority into the
  Webview.
- Bind approval grants and terminal decisions to the exact operation,
  revision, attempt, and settlement winner; stale or duplicate UI responses
  fail closed.
- Vendor Agent SDK `0.2.5` and pair the candidate with CLI `0.166.9`; require
  the complete exact-SHA IDE host matrix before publication.

## [0.37.72] - CLI 0.166.7 Graph Kernel compatibility (2026-08-28)

- Re-certify the packaged extension against `chainlesschain@0.166.7` and its
  authoritative Graph Kernel entry routing, durable cutover ledger, fenced
  recovery, and fail-closed legacy mutation boundaries.
- Keep IDE projections read-only and CLI-authoritative while carrying forward
  the generated Agent SDK `0.2.4` payload contract and all governed action
  previews from `0.37.71`.
- Require the immutable VSIX and the exact candidate to pass the Linux,
  Windows, macOS, Remote-SSH, browser-evidence, and native ARM64 gates before
  marketplace publication.

## [0.37.71] - Marketplace Overview coherence (2026-08-27)

- Align the packaged Open VSX Overview, marketplace description, immutable tag,
  direct VSIX links, verification example, and install command with extension
  `0.37.71` and the fully gated CLI `0.166.6` pairing.
- Add a release gate that derives the expected extension and CLI versions from
  their package manifests and rejects stale Overview metadata before packaging.
- Document CLI `0.166.6` bounded Agent IPC child-process flow control while
  retaining the generated Agent SDK `0.2.4` payload contract from `0.37.70`.

## [0.37.70] - Generated Agent stream payload contract (2026-08-26)

- Vendor Agent SDK `0.2.4` and its generated 37-variant canonical payload
  union plus strict known-event validator.
- Route the production chat mapper's known-event admission through the
  generated discriminator inventory instead of maintaining a duplicate list.
- Replay the shared causal fixture in both legal parallel-tool orders and
  require identical UI projections, approval binding, and terminal result.
- Preserve additive future events at the transport boundary and keep them
  UI-silent until the extension explicitly supports their projection.

## [0.37.69] - Canonical Agent stream event inventory (2026-08-26)

- Vendor Agent SDK `0.2.3`, including the schema-generated known stream-event
  validator and discriminator inventory while preserving unknown future events.
- Pair the release with Agent Protocol `0.1.4` and CLI `0.166.4`; publication
  remains gated by the exact candidate's full IDE host matrix.

## [0.37.68] - Approval event compatibility fix (2026-08-26)

- Preserve the legacy binary `approval_done` event shape by emitting
  `decisionKind` only for CLI-issued structured approval decisions.

## [0.37.67] - CLI 0.166.3 scoped approvals and durable collaboration (2026-08-26)

- Recommend the fully gated public `chainlesschain@0.166.3` CLI and the
  canonical Agent Protocol `0.1.2` / Agent SDK `0.2.2` approval contract.
- Add native, explicitly reviewed approval choices for one operation, the
  current turn, or the current session, plus deny/cancel. Turn/session grants
  reuse only the exact capability, scope, and binding supplied by the pending
  CLI request; Webview messages cannot widen them.
- Project CLI 0.166.3's durable canonical Message/Handoff graph into Team
  Monitor as bounded status counters for follow-up deliveries and custody
  handoffs. Message payloads/digests, attempt and agent identities, artifact
  IDs, and authority digests never cross into the Webview.
- Clarify stock Microsoft VS Code installation on the Open VSX Overview: use
  the versioned VSIX download instead of the generic Install URI, because the
  extension remains intentionally absent from the Microsoft Marketplace.

## [0.37.66] - CLI 0.166.2 real-time team messaging (2026-08-25)

- Recommend the fully gated public `chainlesschain@0.166.2` CLI and its
  lease-, attempt-, and fence-bound `team_send`, `team_receive`, `team_ack`,
  and `team_followup` tools for real `cc team --agent` children.
- Project bounded TeamMailbox v3 health into Team Monitor: retained messages,
  pending target deliveries, follow-ups, processed/dead-letter totals,
  recipient count, delivery attempts, bytes, and backpressure level.
- Keep message subjects, bodies, payload digests, consumer keys, failure
  reasons, bridge credentials, and attempt bindings out of the Webview. Unknown,
  oversized, duplicate, or malformed mailbox metadata fails only that optional
  projection closed; the task graph remains available and older CLIs keep the
  established monitor behavior.
- Exclude local Extension Host evidence under `build/` from the VSIX instead of
  shipping dozens of development-only reports and diagnostics to every user.

## [0.37.65] - Recommended CLI 0.165.10 pairing (2026-08-24)

- Recommend the public `chainlesschain@0.165.10` CLI after its exact release
  commit passed the complete Linux, Windows, and macOS CLI CI and Strict
  Sandbox matrices, npm publication, and public-registry readback.
- Document the Windows startup hotfix: normal agent startup no longer requires
  Docker unless container sandboxing is explicitly selected, while explicit
  sandbox and managed-policy requests continue to fail closed when isolation
  is unavailable.
- Pair with `@chainlesschain/session-core@0.3.6`, which publishes the required
  `./runtime-claims` entry point. CLI `0.165.10` supersedes the broken
  `0.165.9` default-startup behavior. There are no extension runtime changes
  from 0.37.64.

## [0.37.64] - Recommended CLI 0.165.8 pairing (2026-08-24)

- Prefer the public `chainlesschain@0.165.8` CLI after compatibility testing
  with the IDE bridge and successful exact-commit Linux, Windows, and macOS
  CLI CI, Strict Sandbox, npm publication, and public-registry readback.
- Document the paired CLI's bounded durable-session backlogs and sidecars,
  converged local/remote execution state, more reliable browser evidence, and
  isolated release-gate HOME, application-data, workspace, and security-anchor
  roots. The unpublished `0.165.7` candidate is fully superseded by `0.165.8`.
- Refresh the packaged Open VSX Overview, install command, release tag, and
  VSIX verification example for the new pairing. There are no extension
  runtime changes from 0.37.63.

## [0.37.63] - Marketplace Overview refresh (2026-08-22)

- Refresh the packaged Open VSX Overview so its current-release table, CLI
  pairing, install example, immutable tag link, and verification command all
  describe this release and the public `chainlesschain@0.165.6` CLI.
- There are no runtime changes from 0.37.62.

## [0.37.62] - Scalable IDE sessions and evidence (2026-08-21)

- Add durable session groups, keyboard multi-selection and bulk moves, plus a
  Focus View that keeps pending questions, live tools, todos, and settled
  answers visible without reconstructing CLI authority in the extension.
- Keep diagnostics and workspace mentions responsive with versioned,
  cancellable snapshots and bounded 100k-path metadata indexes.
- Bind local browser actions, origins, DOM, console/network observations,
  screenshots, downloads, replay state, and secret scans into canonical
  session/revision/diff/test evidence.

## [0.37.61] - Marketplace changelog repair (2026-08-21)

- Republish the exact 0.37.60 runtime with its omitted release notes included
  in the immutable extension package; there are no additional runtime changes.

## [0.37.60] - Secure remote control and session continuity (2026-08-21)

- Keep Remote Control loopback-only by default, require an explicit LAN
  opt-in, and bind approvals and interrupts to separately granted scopes.
- Surface durable cross-session messages and their delivered, refused, full,
  and expired outcomes without reconstructing CLI authority in the extension.
- Separate transcript announcements from the visual stream, deduplicate
  assistant/status/tool-error events, and preserve stable turn headings and
  keyboard focus during long streaming replies.

## [0.37.59] - Durable recovery and editor continuity (2026-08-20)

- Surface CLI-owned durable workflow controls and session recovery state
  without reconstructing authority or executable arguments in the extension.
- Recover orphaned Artifact operations through bounded CLI projections and
  keep preview, open, reveal, download, and removal actions bound to refreshed
  access/deletion evidence.
- Restore keyboard focus across chat and workbench transitions, and rehydrate
  pending interactions after host or Webview recovery without duplicating an
  approval or answering a stale prompt.
- Add deterministic Remote-SSH and dev-container host-recovery coverage while
  preserving exact extension-host, transport, workspace, and release-commit
  evidence.

## [0.37.58] - Restore interactive approvals and questions (2026-08-20)

- Repair the generated chat Webview script so authorization and
  `ask_user_question` cards load again instead of leaving the CLI blocked on an
  invisible prompt.
- Treat every routed agent event as activity before dispatch, preventing the
  startup-response timer from reporting a false timeout during a long turn.
- Keep every unresolved approval/question in host-owned arrival order until
  the CLI emits the matching resolved event. Tab switches and Webview rebuilds
  now rehydrate the cards without duplicating them or losing parallel prompts.
- Echo the CLI's exact approval binding through the Webview verdict so newer
  CLIs can reject stale, cross-tool, or parameter-substituted approvals without
  breaking the IDE interaction flow.

## [0.37.57] - Audited artifact access and deletion settlement (2026-08-19)

- Recommend the fully gated public CLI `chainlesschain@0.165.2` for existing
  stable IDE surfaces. That npm release predates the paired Artifact audit and
  deletion-settlement commands below, so these new actions intentionally fail
  closed until a subsequent exact-gated CLI release contains them.
- Route preview, browser-open, copy-path, reveal, and download actions through
  the CLI's audited `artifacts access` authority before exposing stored bytes.
  Missing, stale, malformed, or out-of-store paths now fail closed.
- Give every artifact removal a stable client-scoped deletion identifier and
  report it when settlement is uncertain, so a retry can recover the accepted
  deletion without issuing a second destructive operation.
- Paired CLI change: `artifacts access`/`access-log` now revalidate the unique
  current index row, safe managed filename, regular single-link bytes, size,
  SHA-256, and lineage before returning a path, and first append a content-free
  hash-chained audit event. An exact stable access-id retry returns that event.
- Paired CLI change: `artifacts remove --client --deletion-id` records a
  prepared event before index mutation and a terminal event only after the
  managed path is absent; `deletion-log` exposes the settlement and an exact-id
  retry recovers either crash window. This removes only the managed copy and
  does not claim secure erasure of external hardlinks, backups, or snapshots.

## [0.37.56] - Secure LLM setup repair (2026-08-18)

- Write API keys only through `cc config set-secret llm.apiKey` on stdin, so
  credentials never enter command arguments, process listings, or shell
  history. The CLI stores them in the OS credential store when available and
  keeps only an opaque reference in `config.json`.
- Reuse the CLI binary already validated during extension activation, including
  the `chainlesschain`/`clc` aliases and managed-CLI fallback. LLM setup no
  longer retries a stale global `cc.cmd` that points at a removed npm install.
- Require CLI `0.162.190`, the first compatible secure-config release, and
  explain in the wizard that API keys are not saved as plaintext IDE settings.
- Use `deepseek-v4-flash-260425` as the Volcengine text-model default and stop
  forwarding configured API keys into child-process arguments or environment.

## [0.37.55] - Trusted Remote-SSH release certification (2026-08-17)

- Publish a maintenance build with no intentional user-facing runtime behavior
  changes from 0.37.54.
- Add a fail-closed Remote-SSH/container release cell that binds the immutable
  VSIX, pinned transport and install bytes, host key, remote extension-host
  identity, workspace roots, container marker bytes, and retained diagnostics
  into one exact-commit evidence envelope.
- Re-certify stable/minimum VS Code hosts, the 11-cell native ARM64 aggregate,
  and the paired JetBrains artifact after hardening Marketplace artifact
  readback and release-evidence containment.
- Recommend the fully gated public CLI `chainlesschain@0.164.0`, which supplies
  Automation Center v3, governed permission activity/scoped rules, and the
  multi-agent merge-review commands consumed by the existing IDE surfaces.

## [0.37.54] - Context and side-effect centers (2026-08-16)

- Add an interactive Context Center backed by a deterministic, versioned
  CLI/IDE contract. It shows context source, scope, freshness, token allocation,
  and inclusion reason while persisting explicit per-workspace pin/remove
  choices.
- Collect bounded Git diff, project-memory, and metadata-only MCP resource
  evidence for the Context Center without importing MCP payloads or credential
  values into the IDE projection.
- Add extension-side support for a bounded Permission and Side-effect Center
  that can display CLI-authoritative filesystem, network, process/runtime,
  credential-name, irreversibility, decision-source, call-chain, and
  per-resource recovery evidence.
- Add extension-side workspace-scoped permission controls that create or revoke
  rules only through validated CLI commands bound to the expected authority
  generation and rule revision; the extension never edits the authority file
  directly.
- Keep those new activity and scoped-permission surfaces unavailable with a
  fail-soft warning until a subsequent exact-gated CLI release provides their
  authority contracts and commands. Public CLI `0.163.8` continues to support
  the existing policy view and Context Center.
- Keep unknown, malformed, oversized, and cross-version projections fail closed
  across the extension host and Webview boundary.

## [0.37.53] - Governed multi-agent merge review (2026-08-14)

- Add a CLI-authoritative multi-agent merge review surface with stable file
  and hunk selections, exact revision/digest-bound action previews, and a
  single fast-forward publication commit across selected branches.
- Persist bounded conflict evidence for explanation and recovery, and expose
  only the CLI-issued retained-history rollback action after a fresh evidence
  recheck; the extension never derives merge or reset commands itself.
- Fail closed on stale or malformed evidence, changed refs, oversized
  selections, unknown actions, and any exact-argv mismatch. These controls
  require a subsequent exact-gated CLI release containing `team merge-review`.

## [0.37.52] - Governed runtime recovery (2026-08-14)

- Accept only the exact released Automation Center v2/schemaVersion 2 pair or
  the new v3/schemaVersion 3 pair. CLI `0.163.7` keeps the existing v2 Center
  and item actions; v2 projects empty incidents/runtime and no new controls.
- On v3, validate bounded sanitized incidents and live runtime occurrences,
  then expose only CLI-issued incident retry/cancel and cooperative occurrence
  pause/resume actions after a fresh revision/fence/control-revision recheck.
- Reject cross-paired/unknown schemas, duplicate identifiers, malformed or
  unknown actions, and payload/authority/checkpoint fields crossing the IDE
  boundary. V3 controls require a subsequent exact-gated CLI release.

## [0.37.51] - Governed automatic ghost text (2026-08-12)

- Add default-off governed automatic ghost text while preserving Alt+\\ manual
  completion. Automatic requests debounce and cancel on continued typing,
  deduplicate/cache exact contexts, use independent hourly request and context
  budgets, bound local context/output, and fail quiet on low-quality results.
- Record rolling P50/P95 latency evidence against a P50 <= 2 s / P95 <= 5 s
  SLO after 20 samples. Automatic backend calls stop at five seconds so stale
  results never appear; manual completion keeps its existing 12-second bound.
- Consume only the canonical `chainlesschain.automation-center/v3` projection,
  validate and render bounded sanitized run incidents, and keep them read-only
  unless a future CLI projection supplies an exact action preview.

## [0.37.50] - Governed Automation Center (2026-08-12)

- Add a native Automation Center for CLI-owned, versioned automation
  projections with scope, preflight, run history, run-now, failed-run retry,
  pause/resume, disable, and transactional deletion controls.
- Mutations re-read the target revision and execute only the exact argv signed
  by the CLI; stale projections fail closed before an action is confirmed.
- Display cron, one-shot, webhook, and GitHub-triggered Routines through the
  same fail-closed control surface. Routine creation and edits use revision
  CAS with bounded JSON stdin.
- Harden macOS real-host activation with in-memory secret storage, bounded
  process cleanup, and one fresh-profile retry; the immutable VSIX remains
  gated by stable/minimum hosts and the exact native ARM64 aggregate.
- Recommend the fully gated public CLI `chainlesschain@0.163.5` for its durable
  scheduler runtime, Routine/Agenda/Cowork migration, fencing, recovery, and
  durable compaction. The new Automation Center controls additionally require
  a CLI release that contains the governed Automation/Routine commands;
  `0.163.5` predates those commands and continues to support the existing chat
  and IDE bridge surfaces.

## [0.37.49] - Latest-main maintenance certification (2026-08-11)

- Publish a maintenance build with no intentional user-facing IDE behavior
  changes from 0.37.48.
- Refresh the packaged Marketplace overview and recommended fully gated CLI
  baseline to `chainlesschain@0.163.4`.
- Highlight the companion CLI's immutable MCP capsule build inputs,
  platform-bound live capsule evidence, durable revision-CAS scheduler storage
  foundation, and delivery/recovery hardening. CLI 0.163.4 also carries forward
  0.163.3's default background-agent worktree isolation and fenced ownership.
- Re-certify the immutable VSIX and its paired JetBrains artifact from the same
  latest-main commit under the fail-closed cross-platform and native ARM64
  release gates.

## [0.37.48] - Fail-closed maintenance certification (2026-08-09)

- Publish a maintenance build with no intentional user-facing IDE behavior
  changes from 0.37.47.
- Re-certify the immutable VSIX and its paired JetBrains artifact from the same
  latest-main commit under the fail-closed cross-platform and native ARM64
  release gates.
- Refresh the packaged Marketplace overview and recommended stable CLI baseline
  to `chainlesschain@0.163.2`.

## [0.37.47] - Deterministic native ARM64 release gate (2026-08-09)

- Carry forward the 0.37.46 native ARM64 host certification after that
  immutable tag was canceled before upload when the exact merge-commit matrix
  exposed a JetBrains Stop/resume fixture race.
- Require the shared Windows ARM64 journey to observe the fixture's in-flight
  Stop response before exercising the second-click force-stop path, so restart
  recovery is asserted from a deterministic persisted turn.
- Retain the fail-closed stable/minimum VS Code host proof and the exact 11-cell
  aggregate without moving or reusing the canceled 0.37.46 tag.

## [0.37.46] - Native ARM64 release-host certification (2026-08-08)

- Validate the same architecture-neutral VSIX on native Linux, Windows, and
  macOS ARM64 runners across stable VS Code and the minimum supported 1.85.2
  host, including multi-root, multi-window, control, and restart journeys.
- Bind the VS Code evidence into the exact 11-cell IDE ARM64 aggregate alongside
  the JetBrains host matrix so incomplete or mismatched release evidence fails
  closed.
- Keep the macOS stable host gate compatible with a successfully dispatched
  activity-view command whose Promise remains pending, while requiring the
  downstream real-DOM journey to prove that the view actually opened.

## [0.37.45] - Multi-window release-host gate (2026-08-07)

- Launch a second real VS Code workspace window from the same clean profile
  and installed immutable VSIX, then require distinct Extension Host process,
  bridge port, and bridge token identities with both ports listening at once.
- Bind sanitized multi-window evidence to the immutable host journey and make
  it part of every stable/minimum Windows, Linux, and macOS release gate.
- Keep the inherited companion test driver passive after activation and clear
  the fresh-profile reload notification so only the primary window can settle
  the process-wide real-host journey.

## [0.37.44] - Canonical Workbench host journey (2026-08-06)

- Render canonical owner, worktree, pending-input, artifact, and pull-request
  bindings in Sessions Workbench without giving the IDE direct write authority.
- Route background-session replies through the CLI-owned authenticated
  transport with projection and item revision rechecks.
- Exercise local, background, remote, team, and workflow projections through
  real VS Code controls, including dispatch, `needs_input`, reply, artifact/PR,
  and full IDE restart recovery on Windows, Linux, and macOS.

## [0.37.43] - Rewind host-journey closure (2026-08-05)

- Drive all six CLI-authored rewind actions through native VS Code timeline,
  action, preview, and confirmation controls in the real Windows/Linux host
  gate, including explicit partial-coverage and irreversible-effect warnings.
- Preserve structured checkpoint submissions across Windows npm `.cmd` shims
  with an explicit, fail-closed `cmd.exe` invocation instead of lossy shell
  argument serialization.
- Attach current VS Code workbench targets through the browser Target domain
  while retaining minimum-host compatibility and bounded diagnostics.

## [0.37.42] - Bootstrap retry race fix (2026-08-05)

- Preserve a prompt sent before the first chat tab identity arrives, so
  `/retry` cannot lose that prompt during bootstrap tab activation.
- Keep Open VSX tag releases independent while requiring an explicit exact-tag
  workflow dispatch to backfill the Microsoft VS Code Marketplace.

## [0.37.41] - Auditable macOS host journey (2026-08-05)

- Add a one-launch, 256-bit-token-gated Webview message relay for the real
  installed-VSIX host journey; only fixed snapshot, send, and semantic click
  actions are accepted, and normal product launches keep the relay inert.
- Activate the test-only macOS journey through one contributed fixed command
  after product activation, deduplicate fallback and standard test entrypoints,
  and settle result files before bounded Extension Host shutdown.
- Remove the obsolete debugger bootstrap from the macOS relay launch and retain
  phase-scoped progress, DOM snapshots, protocol trace, and fail-closed evidence.
- Foreground the isolated macOS host, wait for real Chat focus, and allow a
  cold signed Webview five seconds to complete its protocol handshake before a
  one-time stale-DOM rebuild.
- Keep fresh token-gated Webviews free of stale-DOM reloads while retaining the
  bounded relay deadline, and collect minimum-host evidence even after a stable
  host failure.
- Retain verbose Webview/service-worker diagnostics for the isolated macOS host
  journey without disabling the renderer used by current VS Code builds.
- Keep the isolated macOS host on VS Code's in-memory test secret storage so a
  headless Keychain request cannot block current stable before Webview startup.

## [0.37.40] - Inline chat and release-host hardening (2026-08-04)

- Add an editor-native inline chat panel with selection-aware prompts,
  streaming responses, and copy/insert/replace actions while keeping its
  session isolated from the sidebar conversation.
- Add localized commands and keybindings for explain, refactor, fix,
  documentation, and test-generation flows.
- Repair the cross-platform release gate so its asynchronous downloaded-host
  version probe is awaited before the packaged VSIX host journeys run.

## [0.37.38] - Canonical session delivery and rewind (2026-08-03)

- Project the CLI-owned session graph into Sessions Workbench and expose only
  actions advertised by the exact immutable projection revision, so stale
  resume, attach, delivery, and remote-control actions fail closed.
- Add a resumable delivery workflow for GitHub, Gitee, configured remotes, and
  manual handoff, with explicit confirmation and result/effect digest checks at
  every step.
- Expand `/rewind` into the canonical checkpoint and branch timeline, including
  detail, restore, and fork flows bound to the current session, workspace,
  repository head, checkpoint revision, and manifest digests.
- Gate release artifacts with a real installed-VSIX DOM journey that exercises
  streaming, retry, plan and permission approval, interruption, and session
  resume across fresh VS Code hosts on the supported OS/version matrix.

## [0.37.37] - Distributed Agent Team controls (2026-07-31)

- Observe current local Agent Team schema v6 authority and separate distributed
  queue schema v1 snapshots; legacy local v5 state must first pass through the
  CLI-owned resume migration.
- Route takeover, managed checkpoint recovery, and side-effect adjudication
  through the resolved CLI with exact state or queue authority digests plus
  lease and evidence fences, so stale UI actions fail closed.
- Keep raw Agent Team and queue JSON read-only in the IDE: file watching and
  refresh update projections, while all authoritative mutations remain
  CLI-owned compare-and-swap operations.
- Version 0.37.37 is public on Open VSX. Tag `ide-vscode-v0.37.37` points to
  exact commit `33e4d512d319bc771190f672bcc7847fb4099835`; the
  [release workflow](https://github.com/chainlesschain/chainlesschain/actions/runs/30616688007)
  passed packaging, stable/minimum Extension Host smoke, publication, and
  registry readback. The Microsoft VS Code Marketplace remains unpublished.

## [0.37.36] - Retry, collaboration, and plugin recovery governance (2026-07-28)

- Show measured tool duration, observed tool retries, and controlled streaming
  LLM retry attribution from the CLI's authoritative usage report.
- Project durable team/batch owner, session, permission, budget, lifecycle, and
  bounded side-effect state alongside background worktree tasks without
  granting background process controls to collaboration units.
- Consume transactional plugin upgrade results, reload live sessions only
  after confirmed activation, and show the restored version when automatic
  recovery runs.
- Present widened capabilities before offering an explicit retry with
  `--grant-capabilities`; unreadable or rolled-back results fail closed.

## [0.37.35] - IDE quality and governed plugin/worktree operations (2026-07-27)

- Add bounded Test API, coverage, debugger, and notebook execution context to
  the negotiated IDE bridge without exposing launch arguments or environment
  variables.
- Extend Installation Doctor with Node/Java probes and offline managed-CLI /
  registry-cache recovery status.
- Complete plugin enable/disable/upgrade/details and live-session reload
  controls, including source, signature, SBOM, and managed-policy provenance.
- Attribute plugin-provided tool usage in the shared usage report.
- Start isolated IDE tasks through the background worktree supervisor and show
  lifecycle, permission mode, resource budget, and side-effect summaries.

## [0.37.34] - Durable runtime and plugin controls (2026-07-26)

- Surface durable background-agent recovery, pending human questions, and
  context attribution from the shared Agent SDK in the chat and agent views.
- Add plugin version switching, capability-consent status, and browser-evidence
  details to the plugin manager without weakening the CLI's authority.
- Serialize the shared VS Code / JetBrains session index with an atomic
  cross-process directory lock, fail closed on lock contention or corrupt JSON,
  and preserve the prior index when a durable write cannot complete.

## [0.37.33] - Provider 403 diagnosis hotfix (2026-07-25)

- Stop treating every provider HTTP 403 as an invalid API key.
- Preserve billing/account and model-access guidance from the shared CLI, and
  add a billing/permission caveat when an older CLI emits the legacy auth text.
- Keep the Configure LLM card for confirmed key/authentication failures.

## [0.37.32] - MCP elicitation and packaged schema (2026-07-24)

- Render MCP form-elicitation requests directly in chat with the shared
  restricted-schema compiler, typed controls, client-side validation, and
  structured accept/decline/cancel replies.
- Restrict lockfile permission downgrades to the branded managed-policy result;
  caller-controlled booleans can no longer weaken owner-only publication.
- Vendor the shared elicitation schema inside the VSIX so activation never
  depends on a monorepo-only sibling path, and verify both source parity and
  packaged presence before the Extension Host release gates run.

## [0.37.31] - CLI 0.162.177 compatibility release (2026-07-23)

- Align the packaged compatibility fixtures with CLI 0.162.177, whose generated
  skill subprocesses now run through the host-owned Process Broker.
- Keep the existing minimum CLI version and IDE bridge protocol unchanged; this
  is a coordinated patch release with no workspace migration required.
- Re-run the packaged VSIX metadata verifier and real Extension Host release
  gates before publishing.

## [0.37.30] - Slash send and secure release gates (2026-07-23)

- Preserve the whitespace regular expression inside the generated Webview
  script, so choosing `/status` from a partial `/sta` input no longer parses
  the command as a bare `/`.
- Resolve only exact or unique slash-command prefixes in the trusted Extension
  Host as a defense-in-depth fallback; ambiguous or unknown input is rejected.
- Publish owner-only bridge lockfiles asynchronously and construct exact,
  protected Windows DACLs without PowerShell module-autoload dependencies.
- Keep bearer tokens off process arguments, normalize ownership only when
  needed, and verify the final directory, temporary-file, and final-file ACLs
  before making the bridge discoverable.
- Offer a one-time, per-window **Reload Window** prompt after an extension
  version change so retained Webview scripts are recreated safely without an
  automatic cross-extension reload.
- Gate the packaged VSIX in real VS Code hosts on Windows Stable, the minimum
  supported VS Code 1.85.2, and Linux Xvfb, using Node.js 22.12.0.

## [0.37.29] - Slash suggestions and Webview restart safety (2026-07-23)

- Clicking the blue Send button while a slash-command suggestion is highlighted
  now accepts that suggestion before submitting, matching the Enter key.
- This prevents a visible `/status` suggestion from accidentally sending the
  still-partial `/sta` input and reporting `unknown command`.
- Added a versioned UI/Extension Host handshake so a retained legacy Webview is
  rebuilt after an Extension Host restart instead of processing newer messages
  with stale scripts.

## [0.37.28] - Current CLI release notes (2026-07-23)

- Compare What's New data with the installed `cc --version`; stale non-empty
  changelog artifacts can no longer be presented as current.
- Fall back to bundled data when `cc changelog --json` returns an empty list,
  and mark the installed release in the rendered heading.

## [0.37.27] - Live session slash commands (2026-07-23)

- Route `/status`, `/doctor`, `/mcp`, `/hooks`, `/permissions`, `/agents`,
  `/tasks`, and `/memory` through the active agent session instead of unrelated
  top-level CLI commands.
- Keep slash completion, `/help`, aliases, and execution on one manifest.
- Preserve arguments and structured failures, isolate stale async results
  across tabs/session resets, and harden read-only `/plugin` subcommands.

## [0.37.26] - What's New fallback (2026-07-22)

- When an older Windows `cc` wrapper returns an empty changelog because it
  discovers an unrelated system `CHANGELOG.md`, the IDE now reads the
  changelog artifact bundled in the installed CLI package.

## [0.37.25] - Security and runtime diagnostics (2026-07-22)

- Made IDE bridge lockfile permission verification fail-closed by default,
  including the temporary token file; managed policy is the only downgrade.
- Added runtime compatibility details to the IDE Doctor report.
- Added session-level extension-tool admission and attribution plumbing.

## [0.37.24] - Render CLI slash-command output (2026-07-22)

- Fixed `/status`, `/doctor`, `/mcp`, and related commands returning output that
  the Webview silently dropped.

## [0.37.23] - Slash input edge-case fix (2026-07-22)

- Fixed sending a bare `/` being reported as `unknown command /`.

## [0.37.22] - Claude Code slash-command parity (2026-07-22)

- Added `/goal` and `/loop` plus the shared diagnostic command catalog.
- Added CLI-backed `/status`, `/doctor`, `/init`, `/mcp`, `/hooks`,
  `/permissions`, `/agents`, `/tasks`, `/memory`, `/plugin`, and
  `/release-notes` panel commands.

## [0.37.21] - IDE capability manifest and bridge contract tests (2026-07-22)

- **Added runtime IDE capability negotiation metadata.** The MCP `initialize`
  response now advertises the tools and optional host features actually
  registered by this VS Code bridge under `chainlesschain.ide`.
- **Added a capability manifest contract test** so optional features such as
  multi-file diff, notebook execution, and semantic tools are not assumed when
  unavailable on the host.

## [0.37.20] - Doubao coding model default update (2026-07-20)

- **Updated the Volcengine/Doubao default text model** to `doubao-seed-evolving`.

## [0.37.19] - Open VSX changelog visibility refresh (2026-07-19)

- **Republished the Windows lockfile ACL fix with visible release notes.** The
  0.37.18 VSIX was present on Open VSX, but its packaged changelog still opened
  at 0.37.17. This release carries the same Windows `icacls` lockfile fix with
  the corrected changelog included in the published artifact.

## [0.37.18] — Windows lockfile ACL PowerShell string interpolation fix (2026-07-19)

- **Fixed Windows lockfile ACL script.** The PowerShell ACL script used
  `"\${account}:F"` string interpolation which added an unintended leading
  backslash to the account name, causing `icacls` to fail when setting
  owner-only permissions on the lockfile. Changed to string concatenation
  (`$account + ":F"`) for correct account name resolution.

## [0.37.17] — uncertain-side-effect visibility, cmd.exe hardening, MCP-stop & leak fixes, checkpoint trace (2026-07-18)

- **`uncertain_side_effect` blocked agents are visible.** cc 0.162.169's
  supervisor parks a resumed turn on `phase:"uncertain_side_effect"` when it
  finds irreversible ops with unknown outcome. The panel now classifies it as
  blocked-on-human everywhere (summary card, row badge, Sessions Workbench sort)
  via a single shared predicate — no more reading as a healthy "running" row.
  The pending question (`needs_input`) and uncertain-side-effect count now show
  in the badge instead of a bare phase label.
- **Answer a blocked background agent with no pipe.** A running session blocked
  on a human but without an interactive transport (no Attach) had no unblock
  path; it now offers an **Answer** button (`cc daemon resume`).
- **Windows cmd.exe hardening — two more surfaces.** The Sessions Workbench
  rename/continue runner and the shared introspection runner (Plugin Manager's
  free-form plugin source/registry) now cmd-escape argv under the Windows shell,
  closing the same `&`/`|`/`%` mangling/injection class fixed in 0.37.16.
- **Restart Bridge no longer blocks on a pending diff.** The MCP server's
  `stop()` now force-closes live connections; before, with request/socket
  timeouts disabled and an `openDiff` response held open for the review,
  Restart Bridge / window close would hang until the human answered the diff.
- **Pasted-image temps cleaned on a failed send.** When a send couldn't reach
  the `cc` process, the temp PNGs written for it were never unlinked (no
  `result` event fires) and leaked in tmp for the panel's lifetime.
- **Checkpoint snapshots are traced.** The `checkpoint` stream event (an
  auto-snapshot before a mutating tool) now renders a terse
  `📸 snapshot before <tool>` line instead of being silently dropped, giving
  `/rewind` a visible anchor.

## [0.37.16] — Windows cmd.exe hardening, blocked-agent visibility, bug-sweep + stream-event parity (2026-07-16)

- **Windows cmd.exe argv hardening.** Every `cc` spawn on Windows goes through
  a shell (`.cmd` shim), and Node joins argv with plain spaces — so user-typed
  text with `&`/`|`/quotes (a `/handoff` prompt like `verify & deploy`, a
  background-agent rename/resume prompt, relay settings) was mangled or
  executed as a second command. All such tokens are now cmd-escaped
  (cross-spawn algorithm), round-trip-proven against a real cmd.exe + `.cmd`
  shim including CJK and injection payloads.
- **Ghost-text cancel really cancels.** Dismissing an inline completion now
  `taskkill /T`s the process tree; before, only the cmd.exe wrapper died and
  the orphaned `cc complete` still ran the full LLM call (tokens burned per
  dismissed suggestion) and held the SQLite lock.
- **Deep-link file containment.** `vscode://…/open?file=…` is untrusted; the
  target must now resolve inside the open workspace (UNC, `..` escapes and
  outside absolute paths — e.g. `?file=C:\Users\me\.ssh\id_rsa` — are refused
  instead of opened).
- **Plugin manager Trust/Untrust fixed.** The panel now passes the plugin row's
  `--scope`; before, the CLI defaulted to project scope, so Trust errored for
  user-scope installs and **Untrust silently succeeded without revoking**.
- **Blocked background agents are visible.** `waiting_permission` /
  `needs_input` phases and `pendingApprovals` (produced by cc ≥ 0.162.168)
  render an orange "⏸ waiting for you (N approvals pending)" badge plus a
  summary card, and the Sessions workbench sorts blocked agents first.
- **Budget/retry stream events surface.** Mid-stream API reconnects
  (`stream_retry`) and turn/cost budget stops render as info lines with the
  stop reason instead of a silent stall — and a budget stop no longer repaints
  the entire streamed answer in red.
- **Crash-safe resume notice (with cc ≥ next release).** A chat session killed
  mid-irreversible-operation (git push, publish, opaque shell) now surfaces a
  "N interrupted side-effect(s) need verification" notice on resume — the
  CLI-side ledger now covers the panel's stream path.
- Fixed: MCP bridge oversize-request crash window (a body chunk arriving after
  the 413 could throw an uncaught exception in the extension host) and an
  O(n²) byte-count on large bodies; a rapid double attach in Background Agents
  leaking a pipe handle and log timer; the background list poll stalling the
  extension host with a synchronous `wmic` probe (cache TTL 10s→60s).

## [0.37.15] — Lean chat context: trim project memory re-sent every turn (2026-07-13)

- **Lean context (new setting `chainlesschain.chat.leanContext`, ON by default).**
  The chat panel now injects `CC_PROJECT_MEMORY=lean` into the `cc agent` child so
  the system prompt keeps only the primary **entry** instruction file
  (`cc.md` › `CLAUDE.md` › `AGENTS.md`, first match) and sheds the heavy
  companions — `CLAUDE.local.md` (gitignored personal status), `.claude/rules/*.md`,
  and `.chainlesschain/rules.md`. In a doc-heavy repo that block is re-sent on
  **every** turn (often ~8k+ tokens = real cost on a paid provider); the agent can
  still `read` those files with its tools when a task actually needs them. Measured
  ~12k → ~5k tokens of project memory per turn on a large monorepo, entry file kept.
- **Version-safe by design.** Delivered as an environment variable, **not** a CLI
  flag, so an older `cc` that predates lean mode simply falls back to full memory
  (no crash, no unknown-flag error) — the shedding needs `cc ≥ 0.162.165`. Scoped to
  this panel's child only; the terminal `cc` is untouched. Turn the setting OFF to
  always inject full project memory.

## [0.37.14] — Protocol hardening, diff/connection safety, capability negotiation (2026-07-12)

- **Diff-apply safety.** Optimistic-concurrency guard (a target file that
  drifted on disk _or_ in an unsaved editor buffer during review is
  re-compared and, by default, cancelled rather than blindly overwritten —
  content comparison, so edit-then-undo does not false-positive) plus a
  binary-file guard (NUL probe; UTF-8 中文 never misflagged). `extensionKind:
["workspace"]` pins the extension and its injected terminal to the repo host
  for deterministic Remote/WSL/Dev-Container behavior.
- **Connection safety.** MCP tool-path boundary guard rejects `..`, UNC,
  out-of-workspace and prefix-confusion paths; the Windows lockfile carrying
  the bridge bearer token is written owner-only (icacls ACL, fail-open).
- **Protocol v1 hardening (additive — older CLIs degrade gracefully).** The
  event→UI mapping is now machine-enforced against a cross-language fixture
  contract shared with the JetBrains panel. The vendored Agent Protocol SDK
  (0.1.5) carries the additive per-line fields (`tool_use_id`, event `seq`,
  run-scoped `trace_id`), bg-\* WS relay event-seq gap detection + replay and
  outbound backpressure, and **bidirectional capability negotiation with
  N/N-1 downgrade** (a client `hello` narrows the wire features / protocol
  version; the CLI echoes `system/negotiated` and steps down on disagreement).
  `PROTOCOL_VERSION` stays 1; consumers ignore fields they do not use.

## [0.37.13] — Sessions workbench, semantic tools, managed CLI, artifacts/policy/quality panels (2026-07-11)

- **Sessions Workbench (`ChainlessChain: Sessions Workbench`).** One panel
  aggregating chat sessions, cross-IDE session index, background agents and
  remote-control hosts: search, status pills, waiting-approval-first sort,
  per-kind actions (resume into the chat view, attach via the Background
  Agents panel, daemon resume/stop/rename, remote stop). A failing source
  degrades to a warning row instead of a blank panel; auto-refresh only while
  visible.
- **Semantic tools for the agent.** The IDE bridge now advertises 12 new
  `mcp__ide__*` tools — `getHover`, `goToDefinition`, `findReferences`,
  `renamePreview` (reference-derived, never mutates), `getCallHierarchy`,
  `getSymbolInfo`, `getProjectModel` and friends — so `cc` can navigate
  symbols and project structure instead of only reading files. 1-based
  line/column contract documented per tool; results capped (200 refs /
  100 hierarchy nodes / 8k hover chars).
- **Managed CLI runtime.** When no usable global `cc` exists the extension
  can download, integrity-verify (sha512), cache and roll back its own copy
  of the `chainlesschain` npm package under global storage — first-start
  usable without touching PATH. An explicitly configured `chainlesschain.cli.path`
  is never silently replaced (a broken one surfaces an error and managed is
  only _offered_); exact diagnostics for managed-disabled / no-node-on-PATH /
  node-too-old. New setting `chainlesschain.cli.managed.enabled` (default on),
  commands `Install Managed CLI` / `Roll Back Managed CLI`.
- **Artifacts drawer (`ChainlessChain: Artifacts`).** Browse `cc` artifacts
  with kind filter and mime-aware preview (markdown preview, images inline,
  HTML only via external browser, SVG deliberately as text), plus download /
  copy path / reveal / remove. Only metadata is listed — bodies are never
  inlined.
- **Permissions & Policy viewer (`ChainlessChain: Permissions & Policy`).**
  Read-only visualization of what the agent may do and why: allow/ask/deny
  rules with source file + managed badge, recent denials, auto-mode
  risk→decision matrix with fine-grained rules and the precedence chain,
  and MCP servers when the CLI database is available.
- **Plugin/LSP quality board.** The Plugin & MCP manager gains a Quality
  section: per-plugin contributed component counts, broken (validate
  errors), LSP available/unavailable/unknown from the `cc code-intel`
  probe — unknown is reported honestly, never fabricated — and a
  conservative unused flag that never fires on LSP-only plugins.
- **Remote/WSL Doctor one-click fixes.** Diagnosis now offers a Fix… flow:
  safe fixes apply after one explicit confirmation (allowlisted npm upgrade,
  bridge restart) in a visible terminal; admin-required Windows Firewall
  fixes generate a reviewable `.ps1` (elevation header + idempotency guard,
  hostile check text can never reach the script); `.wslconfig` changes are
  copy-only. The extension never executes admin operations itself.
- **Usage report: attribution + cost hints.** With a new-enough CLI the
  usage report breaks tokens down by origin (main/sub-agent/skill), skill,
  sub-agent and tool/MCP-server call rollups, and adds actionable hints
  (sub-agent-heavy, cache-miss ratio, long-context average) — only when the
  underlying fields actually exist. With an older CLI the report is
  byte-identical to before.
- **CI hardening.** Every packaged `.vsix` now passes a 17-check metadata
  parse gate (publisher/name/version coherence, icon/README/LICENSE/main
  actually packed, vsixmanifest Identity agreement) before it can be
  uploaded or published; the verifier's own selftest runs first.

## [0.37.12] — Remote Control: in-IDE pairing QR + relay settings (2026-07-10)

- **In-IDE pairing QR.** The Remote Control pairing notice gains a "Show QR"
  button and the menu a "Show pairing QR" item: the one-time pairing URI is
  rendered as a QR code right in the IDE (static no-script webview) — no more
  switching to a CLI terminal or pasting the URI by hand to pair a phone.
  The extension ships no QR library, so this adds a self-contained pure
  encoder (byte mode, ECC M, auto version 1–40, ISO 18004 masking), decode-
  verified against the independent jsQR decoder and cross-checked against the
  reference npm `qrcode` implementation; the JetBrains twin asserts the same
  fixtures, so both IDEs render identical symbols. The QR stays black-on-white
  in both themes (scanners need the contrast), the URI is HTML-escaped, and
  the panel closes automatically when the host stops or dies — a stale
  one-time URI never stays scannable. URIs beyond QR capacity fall back to
  copy guidance.
- **Relay (E2EE cross-network) settings.** New `chainlesschain.remote.relayUrl`
  and `chainlesschain.remote.peerId` settings (en/zh descriptions): pairing
  across networks no longer requires CLI env/config. Values are read at each
  host start (a settings change applies to the next start, no reload) and are
  passed as `--relay-url`/`--peer-id`; blank values defer to the CLI's own
  resolution chain (`CC_REMOTE_SESSION_RELAY_URL` → `remoteControl.relayUrl`),
  and the peer id works independently of the relay URL (the relay may come
  from env/config).

## [0.37.11] — P2 hardening: deep-link parity, Remote/WSL Doctor, auto-exec config guard (2026-07-10)

- **Deep link parity — full parameter set (P2 #11).**
  `vscode://chainlesschain.chainlesschain-ide/open` now accepts `session`
  (resume), `file`, `line`, `workspace` and `mode` on top of `prompt` — a doc,
  script or the CLI can hand off into the chat at an exact file/line and resume a
  specific conversation. Security: the prompt is only SEEDED (never auto-sent);
  `mode` accepts only the safe approval modes and NEVER `bypassPermissions` (an
  untrusted link, e.g. from a web page, can't arm auto-approval); the session id
  is shape-validated and `workspace` is checked against the open folder (a link
  for another repo is ignored). Windows / 中文 / space paths round-trip verbatim.
- **Auto-exec config guard (P2 #13).** New `ChainlessChain: Scan Workspace for
Auto-Exec Config` command + a one-time-per-workspace advisory on activation:
  recognizes workspace files that can run code without an explicit action — MCP
  configs (`.mcp.json`), git/husky hooks, shell profiles, `.vscode/tasks.json`
  and `launch.json`/`settings.json`, `.idea/` run configs — and lets you Trust
  the workspace (persisted). The cc agent's own per-write gates still apply; this
  is the heads-up that the freshly-opened workspace already CONTAINS such files
  (which the agent could trigger via tasks/hooks/MCP).
- **Remote / WSL Doctor (P2 #12).** New `ChainlessChain: Remote / WSL Doctor`
  command: diagnoses the environment signals that make the bridge flaky on
  WSL2 / Remote / SSH — mirrored networking, a missing/outdated cc on the remote
  host, a stopped or unreachable bridge port — each with a copyable fix, written
  to the output channel (with a Copy report action).
- **Deprecated-API audit (2026-07-10) — clean, no code change.** Prompted by
  the JetBrains twin's 0.4.53 Marketplace verifier flag, the extension was
  audited for the same class of problem: zero usages of deprecated VS Code
  APIs (`rootPath`, `extensionPath`/`storagePath`/`logPath`, `scm.inputBox`,
  `TextEditor.show/hide`, legacy `Task` constructor), no proposed APIs, and no
  deprecated Node runtime APIs (`new Buffer()`, `url.parse`, `crypto.createCipher`,
  `fs.rmdir`) across `src/**` including the vendored agent-sdk. The
  shell-integration events (stable since VS Code 1.93 > engines ^1.85.0) remain
  behind an existence guard and degrade gracefully on older IDEs.

## [0.37.10] — IDE workflows: plan review, session manager, handoff, managers, Chrome connector (2026-07-10)

- **Chrome Connector (ChainlessChain: Chrome Connector).** Drives the new
  `cc browse chrome` CLI surface: launch a debuggable Chrome (a DEDICATED
  profile — sign in once there and the login state persists; unlike
  `browse fetch` this sees your logged-in pages), then capture the active
  tab's state — console messages and failed/4xx-5xx requests observed over
  a watch window (use "Capture with reload" for load-time output), DOM
  snapshot size, and a screenshot — as a markdown report. The report names
  the exact CLI command so the agent can reproduce the same context itself
  (needs a cc with `browse chrome`, unreleased at the time of writing).
- **Worktree Tasks panel (ChainlessChain: Worktree Tasks).** Lists the
  repo's agent task worktrees (cc-agent-_ / batch/_ / agent/\*) with change
  footprint (+ins −del, commits ahead), a working/dirty state, and a
  merge-conflict preview computed with `git merge-tree --write-tree` (the
  same plumbing the CLI uses; older git shows "?" instead of guessing).
  Actions: **New isolated task…** (runs `cc agent --worktree -p …` in the
  integrated terminal — watchable and interruptible), **Merge** back into
  the main checkout (a conflicted merge is aborted immediately so your tree
  never stays half-merged), and **Discard** (worktree remove + branch
  delete, with a modal warning that unmerged commits are lost). (JetBrains
  twin: Tools → Worktree Tasks, dialog form.)
- **Plugin & MCP manager (ChainlessChain: Manage Plugins & MCP).** A webview
  over the CLI's --json surface: runtime plugins with scope badges and
  manifest validity (Trust / Untrust / Uninstall — per-row scope, confirmed —
  / Add from a local directory or a --registry source), MCP servers with
  policy annotations (Test connect / Remove), and a filterable read-only
  skills listing. Every action shells out to the CLI and re-lists, so the
  CLI store stays the single source of truth. (JetBrains twin: Tools →
  Manage Plugins & MCP, dialog form.)
- **Inline completion hardening (parity audit).** Cancelling a completion
  (typing on / dismissing) now KILLS the in-flight `cc complete` child
  instead of letting it finish an LLM call nobody will render; and the
  reply now goes through the same defensive clean as the JetBrains twin
  (strip accidental markdown fences and `<CURSOR>` echoes, 2 000-char cap,
  trailing-whitespace trim — leading indentation preserved). Trigger stays
  manual-only; the context sent is still only ±4 000 chars of the current
  document around the caret (no selection, no other files).
- **Token Usage report (ChainlessChain: Show Token Usage).** A markdown
  report joining `cc session usage --json` with the session list: all-time
  totals, activity-window buckets (last 24 h / 7 d / 30 d — bucketed by each
  session's last activity, stated openly as an approximation), per-provider/
  model rollup and top sessions with titles. Per-skill/plugin attribution
  needs CLI-side event tagging and is noted as such.
- **`getPreviewState` bridge tool.** The agent can now read the App
  Preview dev server's state — running flag, served URL, npm script, last
  exit code and the recent server output tail (16k; build/runtime errors
  keep being captured after the URL is detected) — so it diagnoses the
  preview and fetches the page itself instead of asking you to paste the
  terminal. (JetBrains twin ships the same tool.)
- **Bridge hardening (payload/token/trust audit).** The MCP bridge's bearer
  token is now compared in constant time (`crypto.timingSafeEqual`, matching
  the JetBrains twin); a client that disconnects during a long blocking
  `openDiff` no longer surfaces an unhandled rejection; and the extension
  now explicitly declares `capabilities.untrustedWorkspaces: false` — the
  bridge stays off until you trust the workspace (this was already the
  effective default; now it's declared).
- **`/handoff` — hand a conversation off to a background agent.** Stops the
  panel child and relaunches the SAME session detached (`cc agent --bg
--resume <id>`), so it keeps running without the IDE and can be continued
  from the web panel's Background Agents view (browser/phone), `cc attach
<id>`, or the IDE's Background Agents panel. Pick the session again later
  to re-attach it to a tab.
- **Remote Control command (ChainlessChain: Remote Control).** Starts a
  `cc remote-control` pairing host as a long-running child of this window,
  surfaces the one-time pairing URI (copy to clipboard) so a phone or web
  panel can pair and drive this machine's agent sessions
  (observe/prompt/approve/interrupt), lists discovered hosts
  (`status --json --prune`), and stops them gracefully (CLI stop first,
  taskkill tree fallback). If the host dies unexpectedly you're told —
  restarting issues a fresh pairing URI.
- **Plan Review as a real editor tab.** A `plan_update` now opens (and keeps
  in sync) an editable Markdown review document instead of only a chat card.
  Editor-title actions: Approve, Request changes, Regenerate, Reject.
  Approve/Reject sends a review snapshot (`{type:"plan",action,review}`)
  that the CLI writes into the session transcript for audit/replay;
  Request-changes/Regenerate feed your edited review text back to the agent
  as revision instructions. (JetBrains twin ships the same workflow.)
- **Shared IDE session index + session manager picker.** VS Code and
  JetBrains both maintain `~/.chainlesschain/ide/session-index.json`
  (metadata only), so `/sessions` now merges CLI sessions with sessions
  started in either IDE — including status (`running`, `waiting_approval`,
  `errored`, `stopped`, `completed`) and workspace, both searchable in the
  picker for cross-workspace lookup. Picking a session now offers
  **Resume / Rename / Delete**: rename overlays a title via the shared index
  (works for CLI-only sessions too — the CLI has no rename command), delete
  runs `cc session delete --force`, prunes the shared index and clears any
  tab still pointing at the deleted id (with a modal confirm first).
- **`getActiveFile` bridge tool.** The IDE MCP bridge now exposes the active
  file's path, language, dirty state and cursor position directly, so the
  agent no longer has to infer them from the selection. (Also in JetBrains.)

## [0.37.9] — Background Agents panel (2026-07-10)

- **Background Agents panel (ChainlessChain: Background Agents).** A new
  webview lists the `cc agent --bg` supervisor sessions read straight from
  the state dir (display-only stale-heartbeat / dead-pid correction,
  phase/turn/elapsed, and a live log tail). Attach to a session to send a
  follow-up prompt or stop the current turn over the session transport — the
  same NDJSON pipe protocol `cc attach` speaks, via the vendored
  `@chainlesschain/agent-sdk` client — with 500 ms log-delta streaming; stop
  / rename / resume go through `cc daemon … --json`. Run it from the command
  palette (`chainlesschain.background.agents`). Mirrored by the JetBrains
  0.4.52 twin (dialog form there).

## [0.37.8] — first conversation survives an IDE reload (2026-07-10)

- **Fix: the first conversation now survives an IDE reload.** Anonymous
  stream sessions are persistence-free by CLI design, so a chat tab's FIRST
  conversation (spawned with no session id) was never written to the session
  store — after a window reload the panel's `--resume` of the id captured
  from `system/init` silently started an EMPTY session, losing all
  pre-reload context. The panel now declares a `panel-<ts>-<rand>` session
  id on the very first spawn, so the CLI creates and persists the
  transcript from turn one. (Uncovered by the new agent-sdk real-CLI e2e;
  same fix in the JetBrains twin.)
- **Internal: protocol argv + NDJSON stream framing now come from the
  vendored `@chainlesschain/agent-sdk`** (`src/vendor/agent-sdk/`, synced by
  `scripts/sync-agent-sdk.mjs`) instead of hand-rolled copies — one contract
  (Agent Protocol v1) shared with web-panel and documented for JetBrains.

## [0.37.7] — inline ghost-text completion (2026-07-09)

- **Inline ghost-text completion (manual trigger).** Press **Alt+\\** (or run
  "ChainlessChain: Trigger Inline Completion") to get an inline suggestion at the
  caret, generated by `cc complete` using your configured LLM. It's manual-only
  by design — typing never calls the model, so there's no per-keystroke latency
  or cost; a fast local FIM model (e.g. ollama `qwen2.5-coder`) makes it snappier
  but any configured provider works. Turn it off with
  `chainlesschain.completion.enabled`. Needs a `cc` that has the `complete`
  command; on an older CLI the trigger simply yields no suggestion (no error).
- **Localization residuals swept.** A few user-facing strings still showed
  hardcoded Chinese regardless of the IDE language: the single-file hunk-picker
  prompt, the "could not read cc release notes" notice, the LLM unsafe-character
  errors, and the hunk-header label. The two glue-layer strings now go through
  `vscode.l10n.t` (with their translations added to the bundle, guarded by the
  `vscode-ext-l10n.test.js` gate); the pure/CLI-shared modules (`llm-config`,
  `diff-hunks`) emit clean English, matching the "one language per IDE" pass.

## [0.37.6] — proper localization: one language per IDE (2026-07-08)

- **Proper localization — the UI now follows your IDE language.** The extension's
  chrome no longer mixes English and Chinese. Command titles, settings labels,
  the sidebar/status-bar, and every dialog/notification/input are now localized:
  an English VS Code shows clean English, a 中文 VS Code shows 中文 — the old
  "English (中文)" double-labels are gone. Command/setting strings move to
  `package.nls.json` + `package.nls.zh-cn.json`; runtime messages go through
  `vscode.l10n.t` with an `l10n/bundle.l10n.zh-cn.json` translation bundle. A
  new test gate (`vscode-ext-l10n.test.js`) fails if a user-facing string is
  ever added without its translation. The webview panels — the chat setup card
  and the bridge dashboard — are localized too: since a webview can't call
  `vscode.l10n.t`, the host resolves the strings and injects them into the page
  (`CC_L10N` / the dashboard's `L`), so the chat setup card and dashboard chrome
  follow the IDE language along with everything else. No mixed-language UI
  remains.

## [0.37.5] — feature batch: IDE affordances (2026-07-08)

New IDE-side capabilities surfacing the `cc` CLI's newer features and closing
Copilot/Claude-Code affordance gaps. All shipped with tests (vscode-ext suite
55 files / 488 green).

- **`/rewind` previews the diff before restoring.** Picking a checkpoint now
  opens its diff (`cc checkpoint show --diff`) in a read-only editor tab and
  asks for a modal confirmation before touching your files — the old flow
  restored the instant you picked, with no way to see what would change.
  Cancel writes nothing; your current state is still snapshotted first, so a
  confirmed restore stays undoable.
- **Team Monitor (read-only).** New command "ChainlessChain: Team Monitor
  (团队任务监控)" watches a `cc team run --state <file>` snapshot in a webview:
  the task graph with per-task status, lease holder, dependencies and retry
  count, plus progress and live/stale-lease counts. Auto-refreshes when the
  file changes (the CLI rewrites it atomically after each task settles) —
  the CLI runs the team, this window watches. The picked file is remembered
  per workspace.
- **✨ Explain / Refactor CodeLens.** Functions, methods and classes get a
  one-click lens (via the language's own symbol provider — every language with
  document symbols, no CLI spawn): it selects the symbol's full range and seeds
  the same `@selection` prompt as the context-menu actions. Capped at 30
  symbols per file; `chainlesschain.codeLens.enabled` turns it off (applies to
  open editors without a reload).
- **Diagnose Bridge.** New command "ChainlessChain IDE: Diagnose Bridge
  (诊断桥接)" renders this window's bridge state plus the CLI's own discovery
  view (`cc ide status` + `cc ide doctor`) as one report — when a terminal
  `cc agent` won't auto-connect, the WHY lives on the CLI side and used to be
  invisible from the IDE.
- **Insert at Cursor on chat code blocks.** Every fenced code block in a reply
  now has an **Insert** button next to Copy: it splices the snippet into the
  active editor at the caret (replacing a non-empty selection) — no full agent
  edit turn needed (Copilot-Chat / Claude-Code parity).
- **perf: the context-window indicator no longer cold-spawns the CLI after
  every turn.** The live context size is derived locally from the stream's own
  `token_usage` events; `cc context --json` is probed ONCE per model (to learn
  the window size) and re-probed only after an LLM reconfigure. On Windows each
  cold `cc` spawn cost seconds per turn. Providers that emit no `token_usage`
  keep the old per-turn probe.

## [0.37.4] — fix: security + correctness audit batch (P0/P1/P2) + performance

### P0/P1

- **A repo can no longer run its own `cc.bat` when you open the chat panel
  (Windows).** Every `cc`/`npm` child is spawned through a shell, and cmd.exe
  resolves a bare command name from the current directory (the open workspace
  root) before PATH — so a cloned/untrusted repo shipping `cc.bat`/`cc.cmd` at
  its root was executed just by opening the panel or a version probe. All spawn
  sites now set `NoDefaultCurrentDirectoryInExePath`, so only PATH is searched.
- **Malicious workspace settings can't inject shell commands.** The
  window-scoped `chainlesschain.chat.model` / `.provider` settings (overridable
  in a workspace `.vscode/settings.json`) flowed unsanitized into a `shell:true`
  argv that runs after every turn — a value like `x & calc` would execute
  `calc`. Values with shell metacharacters are now dropped (the CLI default is
  used) with a one-time warning.
- **Chinese (multi-byte) content in large MCP payloads is no longer corrupted.**
  The MCP request body is decoded as UTF-8 across socket chunks, so a CJK
  character split at a 64KB boundary in an `openDiff` body is reassembled
  instead of being written to disk as `�` on Accept.
- **A question in a background chat tab no longer hangs the agent.** An
  `ask_user_question` that arrives while you're viewing another tab now flags
  that tab (dot + toast) and re-surfaces the card when you switch to it, instead
  of being silently dropped until the agent's answer-timeout.
- **A `/sessions` resume survives a window reload.** The picked session id is
  persisted immediately, so reloading before the next message no longer restores
  the tab's old session.
- **Configure-LLM now applies to every tab.** Running the wizard restarts every
  tab's child (they all shared the stale global config), not just the active
  tab's.

### P2

- **Reasoning no longer bleeds between tabs.** Switching tabs while one is
  mid-"thinking" stream used to append the incoming tab's reasoning into the
  outgoing tab's (now detached) block; the reasoning-block pointers are reset on
  switch.
- **`/retry` regenerates THIS tab's last prompt**, not whichever prompt was last
  typed in any tab (the last-prompt memory is now per-tab).
- **"New" lets the fresh chat re-name itself.** A new conversation started with
  "New" no longer keeps the previous conversation's auto-title — the title resets
  to a default so it re-derives from the new first message.
- **The "What's New" toast no longer fires on a downgrade.** Installing an older
  `cc` no longer shows "cc CLI updated → <older>" (and offers notes the older CLI
  can't produce); the nudge fires only on an actual version increase.
- **More conversation tabs survive a reload** (the restore bound was raised well
  above realistic tab counts, so tabs are no longer silently dropped).
- **A stdin write to a just-crashed agent can't take down the extension host.**
  An async `EPIPE` on the child's stdin is now handled instead of thrown
  uncaught.
- **A terminal killed mid-capture no longer leaks its buffered output** — the
  in-flight capture entry is dropped when the terminal closes.

### Performance

- **Faster activation.** `cc --version` is probed once per binary and shared
  across the startup checks (binary resolution + the missing/outdated/latest
  notices + the What's-New nudge), instead of up to ~5 cold ~12s-capped spawns.
- **Batch diff reviews no longer pile up editor tabs** — `openMultiDiff` closes
  its review tab after a decision, like the single-file `openDiff`.
- **The bridge dashboard coalesces updates.** A busy agent turn (a full snapshot
  per tool call) now rebuilds the activity table once per animation frame rather
  than on every event.

## [0.37.3] — feat: reload-surviving tabs, auto-named tabs, What's New panel + bug-sweep batch

- **Conversation tabs survive window reloads.** All tabs — title, resume id,
  approval mode, thinking level, and which one was active — are persisted per
  workspace and rebuilt on the next open (they used to collapse into a single
  tab). Each restored tab resumes its own session on its first message.
- **Tabs name themselves.** A tab's title becomes the first message you send
  in it (30-char cap) instead of staying "Chat N"; deliberate titles are never
  overwritten.
- **"What's New in cc CLI" panel.** `ChainlessChain: What's New` renders the
  CLI's own offline release notes (`cc changelog --json`, cc ≥ 0.162.151) as a
  markdown preview, and after a cc upgrade a one-shot toast offers it.
- **`@`-mention completion picks up new files.** The workspace file cache now
  refreshes after 30s instead of living for the whole session, so files
  created mid-conversation appear without hitting "New".

Also in this release — bug-sweep batch (keyboard diff review, process
cleanup, silent-failure hardening):

- **Diff Accept/Reject keybindings actually work.** The command callbacks
  referenced a variable scoped inside `startBridge()` — every keypress threw a
  `ReferenceError` (buttons were unaffected). Now wired through module state,
  with a new activation smoke test that invokes every registered command so
  this whole bug class fails in CI.
- **Stopping the chat agent kills the whole process tree on Windows.** The
  child is a `cmd.exe` shim; a plain `kill()` orphaned the real `cc` process,
  which kept running its turn (burning tokens, holding the SQLite lock). Now
  `taskkill /T /F`, same as the preview pane.
- **"Accepted" always means "on disk".** `applyEdit` rejections (e.g.
  read-only docs) resolve `false` without throwing; that used to be reported
  as `accepted` with no write — now it forces the direct file-write fallback.
- **App-preview URL detection survives chunk splits.** Dev-server output is
  now line-framed with per-stream carry buffers, so a URL straddling a stdout
  chunk boundary no longer leaves the preview stuck on "starting".
- **Concurrent diff reviews (multi-tab chat) no longer clobber each other.**
  Reviews stack; the Accept/Reject keys prefer the review whose diff tab is
  focused, and the keybinding context stays active while any review is open.
- **Pasted-image temp files are cleaned up** when the turn completes (and on
  panel dispose) instead of accumulating in the OS temp dir forever.
- **API key now also rides the child environment (`CC_API_KEY`)** instead of
  only argv (visible to every same-user process). `--api-key` is still passed
  for older CLIs; it will be dropped once the minimum CLI version includes the
  env fallback.
- **Dashboard CSP nonce is now actually random** (was a deterministic
  constant), and a bridge restart no longer stacks duplicate terminal-capture
  listeners. A truncated final output line from the agent (no trailing
  newline) is flushed instead of dropped.

## [0.37.2] — feat: live token tally + iteration warnings in the chat panel

- **Live token counter while the agent works.** Each LLM call's usage now
  accumulates into the status line — `thinking… · 12.3k→456 tokens (900
cached)` — instead of being invisible until the turn ends; the final
  `ready · in→out tokens` line uses the same compact formatting.
- **Iteration-budget warnings are visible.** When a turn approaches its
  iteration limit the CLI's warning now renders as a `⚠` line in the
  transcript instead of being silently dropped.

## [0.37.1] — chore: maintenance republish

- No functional changes since `0.37.0`. Version bumped to re-run the
  marketplace publish pipeline (Open VSX primary, VS Code Marketplace if
  configured) via the `ide-vscode-v0.37.1` release tag.

## [0.37.0] — feat: Claude Code chat parity (folder mentions, drag-drop, deep links)

A batch of chat-panel parity features aligning the bridge with the Claude Code
IDE experience:

- **`@folder/` mentions.** The chat `@`-picker now offers workspace folders
  (not just files); selecting one inserts `@path/` which the `cc` CLI expands to
  a depth-capped recursive tree, so you can hand the agent a whole subtree in one
  reference. (Needs `cc` ≥ 0.162.143, already published.)
- **Drag-and-drop images.** Drop an image file onto the chat to attach it for a
  vision turn — no need to type the path.
- **Session search.** The "Reopen Closed Chat" picker now matches on title and
  date, so you can find an old conversation by typing instead of scrolling.
- **Approval-mode status bar.** A status-bar item shows the chat's current
  approval mode (`approvals` / `auto-accept edits` / `bypass approvals`), with a
  warning background when approvals are bypassed; click it to switch.
- **Expand/collapse all reasoning.** `Ctrl/Cmd+O` (or the `/expand` chat command)
  toggles every reasoning block at once, instead of one at a time.
- **URI deep links.** `vscode://chainlesschain.chainlesschain-ide/open` focuses
  the chat; add `?prompt=…` to also seed the input. Lets other tools and docs
  link straight into a ChainlessChain chat.

## [0.36.16] — chore: attempt to publish to the official VS Code Marketplace

- **No functional changes** — same code as 0.36.15. This version was intended to
  publish the extension to the **official VS Code Marketplace**
  (marketplace.visualstudio.com), in addition to Open VSX.
- **⚠️ Correction (2026-07-13):** the publish to the official Microsoft VS Code
  Marketplace **never actually happened**. No `VSCE_PAT` secret was ever
  configured (creating the Azure DevOps org requires an Azure subscription the
  project does not maintain), so the Marketplace publish step in CI is _skipped_,
  not executed — a live gallery-API check returns **0 results** for this
  extension. **Open VSX remains the only channel**; stock Microsoft VS Code users
  must install the `.vsix` from Open VSX manually. See `README.md` (Install) and
  `docs/internal/ide-extensions-releasing.md` for the authoritative status.

## [0.36.15] — fix: stopping App Preview kills the whole dev-server tree

- **Stopping App Preview (or closing the editor) now terminates the actual dev
  server, not just the `npm` wrapper.** `npm run dev` launches the dev server as
  a grandchild (`cmd`/`sh` → `npm` → `node`), so the previous `child.kill()` left
  it orphaned — still holding the port, causing "port already in use" on the next
  start and leaking `node` processes. The dev server is now spawned in its own
  process group (POSIX) and killed by tree: `taskkill /T /F` on Windows,
  `process.kill(-pid)` on POSIX. Tree-kill is an injected seam (defaults to
  `child.kill()`), so the controller stays host-free testable.

## [0.36.14] — fix: clean up lockfiles left by crashed instances

- **Stale IDE lockfiles from crashed or force-killed editor instances are now
  swept on bridge start.** Normal shutdown removes its lockfile, but a crash
  leaves it behind — and since each run binds an ephemeral port, those orphans
  (`~/.chainlesschain/ide/<port>.json`) accumulated indefinitely. `startBridge`
  now prunes any lockfile whose owning process is gone (or whose file is corrupt),
  while preserving a live sibling editor's bridge. Mirrors Claude Code's automatic
  cleanup of leaked registrations.

## [0.36.13] — fix: a late bridge-server error can't crash the extension

- **A server error after the bridge is listening no longer risks taking down the
  extension.** The start path removes its one-shot error listener once `listen()`
  succeeds, which left the HTTP server with no `error` handler — and Node throws
  an `'error'` event with no listener as an _uncaught_ exception. A persistent
  guard now absorbs any later server error (and surfaces it through the new
  `onError` hook, logged to the bridge output channel). Defensive hardening; the
  localhost ephemeral-port server rarely errors post-listen, but it must not be
  able to crash the host when it does.

## [0.36.12] — fix: the chat panel keeps its conversation when you switch sidebar views

- **The chat panel no longer loses its transcript when you switch to another
  sidebar view (Explorer, Source Control, …) and back.** The webview view provider
  is now registered with `retainContextWhenHidden`, so the panel's DOM is kept
  alive while hidden instead of being torn down and rebuilt empty (the panel never
  replayed the transcript, so the visible conversation just vanished). Also avoids
  re-running the view setup on every re-show. Retained memory stays bounded by the
  transcript node cap added in 0.36.5.

## [0.36.11] — fix: closing the multi-file review tab now rejects

- **Closing the multi-file review tab now unblocks the agent as rejected**,
  matching single-file `openDiff`. Previously `openMultiDiff` only resolved via
  the notification buttons (or the new keybindings), so closing the multi-diff
  editor left the agent waiting until you _also_ dismissed the notification. The
  tab is captured by reference when it opens, so closing it settles the review as
  rejected. Degrades to the previous button-only behavior on hosts without the
  `tabGroups` API.

## [0.36.10] — feat: keyboard accept/reject also covers the multi-file review

- **The Accept/Reject keybindings now work for the batch multi-file review
  (`openMultiDiff`), not just single-file diffs.** 0.36.9 only wired the
  single-file `openDiff`; a multi-file changeset still required clicking the
  notification button. `openMultiDiff` now registers on the same
  `chainlesschainDiffActive` handle, so **Cmd/Ctrl+Enter applies all** and
  **Cmd/Ctrl+Shift+Backspace rejects** the whole changeset. No new keys or
  commands — the existing bindings just cover both review types now.

## [0.36.9] — feat: keyboard accept/reject for diff review

- **You can now decide a diff review from the keyboard** instead of clicking the
  notification button: **Cmd/Ctrl+Enter accepts**, **Cmd/Ctrl+Shift+Backspace
  rejects** (mirrors Claude Code IDE). Both are scoped to a new
  `chainlesschainDiffActive` context key, so they're inert unless a review is
  actually open, and they're modifier-qualified so a bare Enter/Backspace still
  edits the (editable) proposal pane normally. Closing the diff tab still rejects,
  and the notification buttons still work — this just adds the keyboard path.
  Also available as the `ChainlessChain: Accept/Reject Diff Review` commands.

## [0.36.8] — fix: getOpenEditors lists all open tabs, not just visible ones

- **`getOpenEditors` now enumerates every open editor tab** (including background
  tabs) instead of only the split-visible editors. It previously read
  `visibleTextEditors`, which is just the 1–3 editors currently on screen, so the
  agent couldn't see the rest of the files you have open. It now walks
  `tabGroups.all` (VS Code 1.67+) and resolves each tab's `languageId`/`isDirty`
  from the matching open document — matching the JetBrains panel's `getOpenFiles`
  and Claude Code IDE. Non-text tabs (diff / webview / image) are skipped; older
  hosts without `tabGroups` fall back to the visible editors.

## [0.36.7] — feat: surface unsaved-buffer state in getOpenEditors

- **The `getOpenEditors` tool now reports `isDirty` per editor** so the agent can
  tell that a file has unsaved changes in the editor — meaning the on-disk copy it
  would read is stale. Previously it only returned `{ file, active, languageId }`,
  so the agent could silently read a stale file while you had unsaved edits open.
  Mirrors Claude Code IDE's `checkDocumentDirty`. Backward-compatible (a new field;
  always a boolean even on hosts that don't report dirtiness), and the tool
  description now tells the agent to read from the editor or ask you to save when a
  file is dirty.

## [0.36.6] — fix: close the stale diff tab after a button decision

- **Fix: a review diff tab is now closed once you decide via a button (Accept /
  Reject / Pick hunks… / Request changes…), not just when you close the tab
  yourself.** Previously only the close-the-tab gesture removed the diff; clicking
  a button left the now-stale side-by-side comparison open, so diff tabs piled up
  across a multi-edit agent session (the reason Claude Code ships
  `closeAllDiffTabs`). The cleanup runs in a `finally` **after** the chosen path
  has read the (possibly user-edited) right pane and applied it, so no in-pane
  edit is lost; "Request changes…" stays open while you annotate and closes once
  the notes are collected. Falls back to a no-op on editors without the
  `tabGroups` API.

## [0.36.5] — perf: cap the chat transcript to bound long-session memory

- **Perf: the chat panel now keeps at most the 800 most-recent transcript nodes
  instead of growing `#log` (and each tab's detached buffer) without bound.** A
  long session used to accumulate every message, stream block, tool line and card
  as a DOM node forever — steadily increasing memory and slowing scroll/reflow.
  `add()` now trims the oldest off-screen nodes once the cap is exceeded
  (`trimLog()` drops from the front), mirroring Claude Code 2.1.191's "reduced
  long-session memory growth". The webview is purely a view — conversation state
  for resume lives in the CLI — so this only trims old visual scrollback; nothing
  functional is lost. Because `add()` always re-pins to the bottom, trimming the
  oldest nodes never shifts what you're reading (no scroll jump), and the active
  stream block plus any pending approval/question card are always the newest
  nodes, so they're never removed.

## [0.36.4] — perf: coalesce streaming deltas to cut chat-panel CPU

- **Perf: the chat panel now renders streamed assistant text at most once per
  animation frame instead of once per token.** Each delta used to re-parse the
  entire growing markdown string (`mdLite`) and replace `innerHTML` — O(n²) work
  plus a DOM reflow on every token, which pinned CPU on fast streams. Deltas are
  now accumulated synchronously and the expensive render is batched into one
  `requestAnimationFrame` per burst (~60fps), mirroring Claude Code 2.1.191's
  "reduced CPU during streaming via text update coalescing". The block is flushed
  synchronously before it closes (tool call / question / approval / turn end /
  exit) so the final tokens are never lost, and a pending render is cancelled when
  its block is discarded (new conversation / tab switch). Output is byte-identical;
  only the render cadence changed.

## [0.36.3] — fix: pass the full LLM block so cloud providers don't fall through to ollama

- **Fix: the chat panel now passes your endpoint + API key (`--base-url` /
  `--api-key`), not just `--provider` / `--model`.** Pinning only provider/model
  made the CLI drop a cloud provider's baseUrl + key (it skips config resolution
  when `--provider` is explicit), so a volcengine / openai / … setup fell through
  to local ollama → "provider 配置与 baseUrl 不一致，已按 baseUrl 切换到
  ollama → fetch failed", recurring no matter what you configured. `resolveChatLlm`
  now resolves the **full `llm` block** from `~/.chainlesschain/config.json`
  (provider / model / baseUrl / apiKey) when the effective provider matches your
  config; a different explicit provider override carries neither (you own that
  endpoint/key). Pairs with the CLI's 0.162.122 self-heal as a complete fix.

## [0.36.2] — docs: publish the 0.36.1 changelog entry that was omitted

- No code change — 0.36.1 shipped without its changelog entry. This re-release
  carries the 0.36.1 entry below.

## [0.36.1] — fix: LLM stays configured across `cc` / npm updates

- **Fix: the panel no longer asks you to re-configure the LLM after every
  `npm i -g chainlesschain` update.** "Is the LLM configured?" used to be
  detected by running `cc config get llm.provider`. Right after a CLI update,
  `cc` is frequently broken for a moment (native-module rebuild / `EBUSY` file
  lock / PATH shim), so that command exits non-zero — and the extension wrongly
  concluded "not configured", popped the setup card, and made you re-enter
  provider / model / key, **even though `~/.chainlesschain/config.json` was
  completely intact**. Detection now reads that config file **directly** (the
  same file `cc config set` writes), and only falls back to `cc config get`
  when the file is missing. A transient `cc` failure can no longer wipe the
  panel's view of your configuration. Also fixes base-URL / API-key values
  that contain `=` being truncated by the old parser.

## [0.36.0] — default Volcengine model updated to doubao-seed-2-1-pro-260628

- **The Configure-LLM wizard now defaults the Volcengine (火山引擎/豆包) text
  model to `doubao-seed-2-1-pro-260628`** instead of the older
  `doubao-seed-1-6-251015`. New setups pick the current pro model out of the
  box; existing configs are untouched. The vision model default
  (`doubao-seed-2-0-lite-260215`) is unchanged.

## [0.35.0] — clearer setup: install guidance names the Node.js floor

- **Install / missing-`cc` messages now state the Node.js requirement
  (>= 22.12.0).** `npm i -g chainlesschain` aborts on older Node with an
  unexplained `EBADENGINE` error, so every "cc isn't installed / couldn't read
  the cc version / couldn't reach the agent" surface now spells out the floor.
- The **Configure-LLM wizard** now detects a "cc not found" write-failure and
  shows actionable install guidance (with the Node floor) instead of the raw
  shell error.
- New `version-check` helpers `MIN_NODE_VERSION` / `INSTALL_COMMAND` /
  `installGuidance` / `looksLikeMissingCli` (single source of truth), unit-tested.

## [0.34.0] — fix: Configure LLM pre-fills your config — no more re-typing model+key

- **Fix: re-running "Configure LLM" no longer makes you re-enter everything.**
  The wizard now pre-fills the **current model, base URL, and vision model**, and
  surfaces your **current provider first** (marked `✓ 当前`). When you keep the
  same provider, the **API-key box can be left blank to keep the stored key** —
  it's only required when there's no key yet or you switch to a new keyed
  provider. The key value is never read into the UI (only its presence), so
  "blank = keep" stays secure.
- **Why:** previously every reconfigure reset model/baseUrl to preset defaults
  and forced re-typing the API key — the reported "更新后又要重新配置模型和key"
  pain. Note the config itself was never lost (it lives in
  `~/.chainlesschain/config.json` and survives CLI updates); the wizard just
  didn't pre-fill it.
- New `llm-config` helpers `getConfiguredModel` / `getConfiguredBaseUrl` /
  `hasConfiguredApiKey`; `buildConfigSetArgs` already omits a blank key so the
  stored one is preserved. +3 tests.

## [0.33.9] — 2026-06-20 — fix: the question prompt now shows IN the panel

- **Fix: `ask_user_question` is answered with an in-panel card, not a native
  popup.** 0.33.7 used a native QuickPick/input box, which renders at the top of
  the window and **could silently fail to appear when the chat panel had focus**
  — leaving the agent stuck "thinking…". The question now renders as a card right
  in the chat (like the approval cards): clickable **option buttons** (single),
  **checkboxes + Submit** (multi-select), or a **text input** (free-text), plus a
  **Skip** button. Always visible, no focus dependency. Your click sends the
  answer back and the agent continues.

## [0.33.8] — 2026-06-20 — robust `cc` resolution (cc-name conflict) + cold-start

- **The panel no longer breaks when `cc` is shadowed by another tool.** `cc` is
  also the C compiler's name, so on a PATH where `cc` = gcc/clang the extension
  would spawn the wrong binary / mis-detect the CLI. It now **resolves the binary
  with fallback** — tries `cc` → `chainlesschain` → `clc` → `clchain` at
  activation and uses the first whose `--version` is a real chainlesschain
  version (a bare semver, not a compiler banner), for both the chat spawn and
  every probe. An explicit `chainlesschain.cli.path` still wins.
- **Fixed a false "cc not installed" on cold starts** — the version probe timed
  out at 5s (a cold Windows `cc` cold-start can take longer); bumped to 12s, and
  the missing-cc check now requires a bare chainlesschain version so a compiler
  `cc` isn't mistaken for the CLI. (Mirrors JetBrains 0.4.26.)

- **`ask_user_question` is now interactive.** Previously the panel couldn't
  answer the agent's questions, so it degraded to "proceeding autonomously"
  (0.33.6 just stopped showing that as an error). Now, when the agent asks, the
  panel pops a native **QuickPick** (multi-select supported) — or an input box
  for free-text — and sends your answer back, so the agent can clarify instead
  of guessing. The question is echoed into the transcript; cancelling (Esc) or
  not answering simply lets the agent proceed (no hang). **Requires `cc`
  ≥ 0.162.95** for the round-trip; an older `cc` keeps the graceful 0.33.6
  behavior (the panel opts in via `CC_INTERACTIVE_QUESTIONS`, which old `cc`
  ignores).

- **Fix.** When the agent tried to ask you a clarifying question, the panel
  showed a red **`✗ ask_user_question failed`** even though nothing actually
  broke — the panel has no interactive question round-trip yet, so the CLI
  degrades gracefully (`user_not_reachable`) and the model just proceeds on its
  own. That benign degradation (and `user_timeout`) is no longer rendered as a
  tool failure; instead you get a quiet note: _"couldn't ask interactively in the
  panel — proceeding autonomously"_. Real tool errors still show as failures.

## [0.33.5] — 2026-06-20 — check-version button + "cc not installed" warning

- **New command + button: "Check for CLI Updates".** The 0.33.4 update notice
  only fired automatically on startup; now there's a manual trigger in the chat
  view's title `⋯` menu (and the command palette) that **always** reports — tells
  you `cc X is up to date` or offers a one-click **Upgrade cc** — and ignores the
  once-per-version throttle / "don't show again". The existing **Upgrade CLI**
  command is now surfaced in the same menu too, so checking and upgrading the
  `cc` CLI no longer requires hunting through the command palette.
- **The panel now warns up front when `cc` isn't installed.** The chat panel
  needs the `cc` CLI on PATH; previously a missing CLI only surfaced when you
  sent your first message (spawn failure). On activation it now detects a
  missing/unusable `cc` and offers **Install cc** (`npm i -g chainlesschain`),
  **Set CLI path** (jumps to the `chainlesschain.cli.path` setting), or
  **Don't show again**.

## [0.33.4] — 2026-06-20 — notify when a newer cc CLI is available

- **You're now told when a newer `cc` is published.** The extension and the
  `chainlesschain` CLI ship on independent tracks (Open VSX vs npm), so a
  working-but-old `cc` would silently miss newer panel features. On activation
  the extension now checks the npm `latest` release against your installed `cc`
  and, if you're behind, shows a one-click **Upgrade cc** notification (runs
  `npm i -g chainlesschain@latest` in a terminal). Shown at most once per new
  version; **Don't show again** silences it for good. Best-effort and offline-
  safe — any probe/network failure stays quiet. (The existing hard-floor check —
  "your cc is too old for this extension" — is unchanged and takes priority.)

## [0.33.3] — 2026-06-20 — fix: Configure-LLM now restarts running chats

- **Fix.** After you reconfigured the LLM (⚙ provider / model / API key), the
  chat tab you were already in kept using the **old** config — a `cc` child is
  spawned with the LLM settings pinned at start, so it would keep erroring (e.g.
  `401`) until you opened a _new_ conversation. Now, once the Configure-LLM
  wizard closes, the panel stops every running child so the next message in each
  tab respawns with the fresh config. No more "I configured it but it still
  errors / only a new chat works."

## [0.33.2] — 2026-06-20 — `/review` panel command (review the current diff)

- **New `/review` slash command in the chat panel.** Type `/review` to ask the
  agent to review your uncommitted git changes — it inspects the working-tree
  diff (`git diff` / `git diff --staged`) with this window's IDE context
  (selection, diagnostics, open editors) riding along, flags correctness bugs
  first and simplifications/cleanups second, and cites `file:line`. It does not
  edit files unless you ask. Like `/retry`, it's local sugar that seeds a turn
  (no new control plumbing); discoverable in the `/` autocomplete and `/help`.
  Brings the panel closer to Claude Code's IDE review affordance.

## [0.33.1] — 2026-06-19 — fix: suggested vision model matches the CLI default

- **Fix.** The vision-model entry prefilled `doubao-seed-1-6-vision-250815`, but
  the CLI's actual default is `doubao-seed-2-0-lite-260215` (a newer,
  natively-multimodal model). The suggestion now mirrors the CLI (with a test
  guarding against future drift), so the prefilled value equals what
  `cc agent --image` would use. Verified live: the new model works and is faster
  / more accurate than the old one.

## [0.33.0] — 2026-06-19 — dedicated vision-model entry

- **You can now set the image-recognition (vision) model on its own.** It used
  to only appear as the last step of the full Configure-LLM wizard, so changing
  it meant re-walking provider → model → API key → base URL. New command
  **ChainlessChain: Configure Vision Model** (command palette, and in the chat
  view's title `⋯` menu) writes just `llm.visionModel` — prefilled with the
  current value (or the configured provider's suggestion); leave it blank to
  clear it. No API-key re-entry. (Matches the JetBrains 0.4.18 ⚙ LLM menu.)

## [0.32.1] — 2026-06-19 — guided-setup card now triggers on bare auth failures

- **Fix: a bare `401`/`403`/`Unauthorized`/`authentication failed` now surfaces
  the guided-setup card** (Configure LLM) instead of a raw error. The trigger
  previously only matched connection failures or messages containing the literal
  "api key", so a wrong/expired key that reported just `Anthropic error: 401`
  slipped through as a bare error. The detector (`looksLikeLlmConfigError`) now
  mirrors the JetBrains panel, so both editors react to the same failures.

## [0.32.0] — 2026-06-18 — configurable image-recognition (vision) model

- **Separate vision model.** The Configure-LLM wizard now has a dedicated
  image-recognition (vision) model step, written to `llm.visionModel`, so the
  text model and the vision model no longer have to be the same — e.g. a text
  LLM plus `doubao-seed-1-6-vision` for screenshots. The panel already switches
  to the vision model automatically when you paste a screenshot; this lets you
  pick which one. Leave it blank to reuse the text model / the CLI default.
  (Matches the JetBrains 0.4.16 wizard.)

## [0.31.1] — 2026-06-18 — fix: chat panel uses your configured LLM provider

- **Fix: the chat panel now deterministically uses the provider you configured
  (`cc config` / Configure LLM), instead of occasionally falling back to a
  different provider and failing with a cryptic `Anthropic error: 401`.** When
  the panel's own `chainlesschain.chat.provider` setting is empty, the panel now
  reads `~/.chainlesschain/config.json` and passes the provider/model
  **explicitly** to `cc agent` (`--provider`/`--model`), so it always matches the
  terminal `cc` and can't drift to a stale ambient default. A non-empty panel
  override still wins.

## [0.31.0] — 2026-06-18

- **`/compact` — manual conversation compaction in the chat panel (Claude-Code
  IDE parity).** Long conversations can now be trimmed on demand: typing
  `/compact` shortens large old tool results in the live history (preserving
  recent turns and tool pairs, no extra LLM call) and reports
  `compacted: saved <N> tokens`. Added to the slash-command autocomplete and
  `/help`. Built on a new `{type:"compact"}` control event in the CLI streaming
  protocol, so the compaction happens in the panel's `cc agent` child between
  turns without ending the conversation.

## [0.30.1] — 2026-06-16

- **Fix: CJK IME composition no longer cancels or submits mid-compose
  (Claude-Code 2.1.178 parity).** Pressing **Esc** to dismiss the IME candidate
  window used to also interrupt the running turn, and pressing **Enter** to
  confirm a candidate used to submit a half-composed message. The chat panel
  now tracks composition (`compositionstart`/`compositionend` plus
  `event.isComposing`/`keyCode 229`) and skips the Esc→interrupt and Enter→send
  paths while an IME composition is active. Affects Chinese/Japanese/Korean
  input.

## [0.30.0] — 2026-06-15

- **Approval-mode selector — `/auto`, `/bypass`, `/normal` (Claude-Code parity).**
  The chat panel can now run the agent hands-off. `/auto` auto-accepts file edits
  (`--permission-mode acceptEdits`), `/bypass` skips all approvals
  (`--permission-mode bypassPermissions`), and `/normal` returns to the default
  per-action approval flow. The mode is per-conversation; because the flag is set
  at spawn time, switching mode stops the live agent child and the next message
  respawns it with the new mode — resuming the same session so context carries
  over. Plan mode is unchanged (`/plan` still drives it live). All three are in
  the `/` autocomplete and `/help`.
- **New-conversation & reopen-closed keyboard shortcuts (Claude-Code parity).**
  `Cmd/Ctrl+Alt+N` reveals the panel and opens a fresh conversation tab from
  anywhere; `Cmd/Ctrl+Shift+T` (when the chat view is focused) reopens the most
  recently closed tab, **resuming its session** so you can pick the conversation
  back up. Both are also in the command palette, and a **＋** button now sits in
  the chat view's title bar. (`Ctrl+Shift+Esc` was avoided on Windows — the OS
  reserves it for Task Manager.)
- **Persistent context-window indicator (Claude-Code parity).** A subtle line
  under the chat now shows how full the model's context window is —
  `⊟ context 12.3k / 200k (6%)` — refreshed after every turn. It reuses the
  CLI's authoritative window math (`cc context --json`, same as `/context`), so
  it never diverges, and turns red with an "over, compaction needed" note on
  overflow. Disable with `chainlesschain.chat.contextIndicator: false`.
- **Extended-thinking toggle — `/think`, `/ultrathink`, `/think-off` (Claude-Code
  parity).** Turn on Anthropic extended thinking for the conversation: `/think`
  enables it, `/ultrathink` uses the maximum budget, `/think-off` turns it back
  off. Per-conversation; like the approval mode it takes effect on the next
  message (the agent child respawns with `--think`/`--ultrathink`, resuming the
  same session). Non-Anthropic providers ignore it. In the `/` autocomplete and
  `/help`. **The reasoning now renders** as a dimmed, italic **collapsible**
  block (a `▾ thinking` disclosure) above the answer, streamed live; it
  auto-collapses once the action/answer arrives and clicks open again — so you
  can glance at the reasoning or tuck it away.
- **Pending-approval tab indicator (Claude-Code parity).** When an approval
  request lands in a chat tab you're not looking at — the agent is blocked
  waiting on you — that tab now shows a **blue** dot (distinct from the green
  "finished in the background" dot) plus a toast. Switching to the tab
  re-surfaces the approval card (background-tab events were otherwise gated out),
  so you can actually act on it.
- **`@file#L5-10` line-range references (Claude-Code parity).** Insert File
  Reference (`Ctrl/Cmd+Alt+K`) now appends the selected line range — e.g.
  `@src/app.ts#L5-10` (or `#L7` for one line) — when you have a selection, and
  the CLI expands **just those lines** into the prompt instead of the whole file
  (needs cc ≥ 0.162.71). Plain `@file` (no selection) still pulls the full file.

## [0.29.0] — 2026-06-15

- **`/retry` — regenerate the last prompt.** A `/retry` panel command (in the
  slash menu) re-sends your last message as a fresh turn, so you can get another
  answer without retyping it.
- **Copy button on code blocks (Claude-Code panel parity).** Every fenced code
  block in an assistant reply now shows a hover **Copy** button (top-right) that
  copies the block's text to the clipboard. Added at the DOM level after rendering,
  so the markdown renderer stays a pure escape-first whitelist (XSS-safe).
- **`/` slash-command autocomplete in the chat panel.** Typing `/` now opens a
  completion dropdown of the panel commands (`/new`, `/sessions`, `/plan`,
  `/approve`, `/reject`, `/stop`, `/cost`, `/context`, `/rewind`, `/help`) with a
  one-line description each — filtered as you type, ↑/↓ to move, Tab/Enter to fill,
  Esc to dismiss. Reuses the same dropdown as `@`-mentions; the slash commands were
  previously invisible until you ran `/help`.
- **`/rewind` — roll back to an agent checkpoint (Claude-Code parity).** The chat
  panel now snapshots the work tree before each file-mutating tool (auto-checkpoint,
  needs **cc ≥ 0.162.70**) and a new `/rewind` command lists this session's
  checkpoints in a native QuickPick — pick one and the work tree is restored
  (`cc checkpoint restore`, which auto-snapshots the current state first, so a
  rewind is itself undoable). Scoped to the panel's own session, so it only offers
  this conversation's checkpoints. Uses the git shadow-commit engine (zero
  working-tree pollution; a no-op outside a git repo).
  - CLI side (cc 0.162.70): the streaming runner (`--input/output-format
stream-json`, which the panel drives) now threads `autoCheckpoint` through —
    previously only the one-shot `-p` and REPL paths checkpointed, so panel
    sessions never had restore points.

## [0.28.0] — 2026-06-15

- **Background-tab completion signal** — now that each conversation tab owns its
  own `cc agent` process, a turn finishing in a tab you are **not** looking at is
  no longer silent. The tab grows a green **● dot** (and its title goes bold), and
  a dismissible toast — `ChainlessChain · "<title>" finished` — offers a **Show**
  action that switches to that tab and reveals the panel. The dot clears the moment
  you switch to the tab. The active tab never flags itself (you're already watching
  it), and the toast is best-effort (never blocks the agent loop).

## [0.27.0] — 2026-06-15

- **`@terminal` mention** — the chat panel's `@`-completion now offers `@terminal`
  alongside `@selection`/`@diagnostics`. It pulls the recent integrated-terminal
  commands + output into your prompt on demand (needs cc ≥ 0.162.67).
- **App Preview crash recovery** — if the dev server exits on its own, the preview
  now reports it as a crash and offers a one-click **Restart** (instead of silently
  going quiet).

## [0.26.0] — 2026-06-15

- **`ChainlessChain: Upgrade CLI` command** — a command-palette action that runs
  `npm i -g chainlesschain@latest` in a terminal, so you can update the `cc` CLI
  from the IDE **on demand** — any time, not only when the version-sync check
  detects you're below the minimum.

## [0.25.0] — 2026-06-15

- **Fix: conversation tabs keep interactive cards alive across switches.** Each
  inactive tab's transcript is now retained as detached DOM nodes instead of an
  `innerHTML` string, so a pending approval card's Approve/Deny (and other in-place
  buttons) still work after you switch tabs and come back.

## [0.24.0] — 2026-06-15

- **CLI version-sync** — the extension and the `chainlesschain` CLI ship on
  separate tracks (Open VSX vs npm), and newer panel features need a recent
  enough `cc`. On activation the extension now checks `cc --version`; if it's
  older than the extension needs, it offers a one-click **Upgrade cc** (runs
  `npm i -g chainlesschain@latest` in a terminal) or **Don't show again**.
  Best-effort and quiet when `cc` is up to date, missing, or unreadable.

## [0.23.0] — 2026-06-15

- **Terminal-context sharing (Claude Code parity)** — a new `getTerminalOutput`
  IDE tool (`mcp__ide__getTerminalOutput`). The agent can see the recent commands
  you ran in the integrated terminal — their output and exit code — so it knows
  what just happened (and how it failed) without you pasting it. Backed by VS
  Code's shell-integration API (VS Code 1.93+; on older hosts the tool simply
  returns nothing). Output is capped to the most recent chars per command (errors
  live at the end), keeping the last few commands.

## [0.22.1] — 2026-06-15

- **Docs only (no code change)** — refreshes the Open VSX listing:
  - Clarify the extension is published to **Open VSX only**, **not** the Microsoft
    VS Code Marketplace, with install instructions (VSCodium/Cursor/… search, or
    install the `.vsix` in stock VS Code).
  - Bring the README feature list up to date with 0.22.0 (conversation tabs, App
    Preview, "Request changes…" inline diff comments, `openMultiDiff` multi-file
    diff, plus the 0.18–0.21 additions) and fix the tool count (6, incl.
    `openMultiDiff`).

## [0.22.0] — 2026-06-14

- **Conversation tabs (Claude Code parity)**: the chat panel now holds multiple
  conversations at once. A tab bar shows each one with a title and a close (×);
  `+` opens a fresh tab. Each tab owns its own `cc agent` process and resume id,
  switching tabs restores that conversation's transcript, and a background tab's
  output never bleeds into the visible one. Closing a tab activates a neighbor
  and the panel is never left empty.
- **App Preview (Claude Code preview-pane parity)**: **Start App Preview** finds
  your project's dev script (`dev` / `start` / `serve` … or any script running
  vite/next/cra/webpack/astro/…), runs it, detects the served URL, and opens it
  in VS Code's built-in Simple Browser — the dev server's own HMR handles live
  reload on edits. **Stop App Preview** kills it.
- **Inline diff comments (Claude Code parity)**: the native diff review now has a
  third choice beyond Accept/Reject — **Request changes…** — to annotate specific
  lines with revision notes. The file isn't written; your line-anchored notes go
  back to the agent so it revises and re-proposes.
- **Batch multi-file diff (`openMultiDiff`)**: the agent can now present a whole
  changeset spanning several files in one native multi-file diff for review —
  **Accept all**, pick a subset, or reject — instead of one file at a time.

## [0.21.0] — 2026-06-14

- **Workspace symbol @-mentions (Claude Code parity)**: typing `@` in the chat
  input now also suggests workspace symbols (functions, classes, methods, …),
  not just files — so you can find the right file by a symbol's name even when
  the filename differs. Picking a symbol inserts the file that contains it as an
  `@<path>` reference (the CLI expands `@path` server-side), labelled
  `<kind> <name> · <path>` in the dropdown. Suggestions are gated to ≥2 typed
  characters and deduped by the inserted path, so a symbol whose file already
  matched by path search doesn't show twice.

## [0.20.0] — 2026-06-14

- **Explain / Refactor selection (Claude Code parity)**: select code and
  right-click → **Explain Selection** or **Refactor Selection** seeds the chat
  panel with a request referencing `@selection` (the CLI expands it to the live
  editor selection through the bridge) plus a pointer to the file and lines.
  Explain is ready to send; Refactor leaves the caret ready for you to describe
  the change. Both also appear in the command palette; the context-menu items
  show only when there is a selection.
- **`/cost` and `/context` panel commands (REPL parity)**: type `/cost` for this
  conversation's estimated token spend + cost, or `/context` for its
  context-window usage. Both defer to the CLI (`cc cost <id>` / `cc context
<id>`) for this panel's session — the same source of truth the REPL uses —
  and render in a monospaced block. `/help` now lists them.

## [0.19.0] — 2026-06-14

- **Fix with ChainlessChain (Claude Code parity)**: a QuickFix lightbulb now
  appears on any error or warning. Choosing **Fix with ChainlessChain** reveals
  the chat panel and seeds the input with a fix request scoped to that file
  (referenced as `@<path>`, so the CLI attaches its contents) and those exact
  problems (severity-labelled, 1-based line numbers, capped at 10). The same
  command is on the editor right-click menu and the command palette — with no
  lightbulb args it gathers the active editor's problems near the cursor or
  selection. You review/edit the seeded prompt, then hit Send.

## [0.18.0] — 2026-06-13

- **Keyboard shortcuts (Claude Code parity)**: `Ctrl/Cmd+Esc` focuses the chat
  panel from anywhere, and `Ctrl/Cmd+Alt+K` (with the editor focused) inserts
  the active file as an `@<path>` reference into the chat input — the CLI then
  expands it server-side. New command **ChainlessChain: Insert File Reference
  into Chat (@file)** is also available from the command palette. The webview
  now posts a `ready` signal so a reference inserted before the panel finishes
  loading is queued and flushed (no first-open race).
- **`@selection` / `@diagnostics` completions in the chat input**: typing `@`
  now suggests the two IDE pseudo-mentions (ranked ahead of files) — the CLI
  expands `@selection` to the active selection and `@diagnostics` to the whole
  workspace's problems — so the feature is discoverable, not just typeable.
- **Editor right-click → Insert File Reference into Chat**: the
  insert-reference command is now also on the editor context menu (mouse parity
  with the keybinding).

## [0.17.1] — 2026-06-12

- Docs only: the marketplace README now covers everything shipped today —
  markdown replies + GFM tables/task lists, diff-tab-close = reject,
  `@` file mentions, screenshot paste (vision), and mid-session IDE
  hot-reconnect. No code changes.

## [0.17.0] — 2026-06-12

- **Markdown tables & task lists in chat** (md-lite GFM extensions):
  `| a | b |` tables render as bordered grids (cells keep inline formatting
  and escaping), and `- [ ]` / `- [x]` task items render as ☐ / ☑. The
  whitelist invariant is unchanged — output is still attribute-less tags
  over escaped text, so the panel stays XSS-safe by construction.

## [0.16.0] — 2026-06-12 (requires cc ≥ 0.162.47)

- **Paste images into the chat** (vision input): paste a screenshot into the
  input box — it shows as a removable 📷 chip and rides the next message.
  The extension writes attachments to temp files and the CLI feeds them
  through the same pipeline as `cc agent --image` (up to 4 per message;
  data-URL whitelist, junk is dropped). Requires a vision-capable chat model
  (`chainlesschain.chat.model` or `cc config set llm.visionModel …`) and
  cc ≥ 0.162.47 (stream-json `images` support) — older CLIs silently drop
  pasted images: `npm i -g chainlesschain` to update.

## [0.15.0] — 2026-06-12

- **@file mentions in the chat input**: typing `@` (at start of a word) pops
  a ranked dropdown of workspace files — basename-prefix hits first, then
  path-prefix, then substring. Arrow keys navigate, Tab/Enter accepts
  (inserting `@relative/path `), Esc closes the dropdown without
  interrupting the running turn. The CLI already expands `@path` references
  in stream-json turns server-side, so the inserted mention pulls the file's
  content into the conversation with zero protocol changes. The workspace is
  scanned once per session (5k files cap, heavy dirs excluded) and filtered
  per keystroke; **New** rescans.

## [0.14.0] — 2026-06-12

- **Closing the diff tab now rejects the review immediately.** Closing the
  openDiff review tab is how most reviewers say no — the blocked tool call
  now unblocks at once as `rejected` (with `closedDiff: true`) instead of
  waiting for the lingering notification toast to also be dismissed. A late
  click on that stale toast is ignored (single-settle, fail-safe: nothing is
  ever applied after a close). Hosts older than VS Code 1.67 (no `tabGroups`
  API) keep the previous button-only behavior.

## [0.13.0] — 2026-06-12

- **Markdown rendering in the chat panel**: assistant replies now render
  fenced code blocks, inline code, bold/italic and headings (md-lite, a
  built-in whitelist renderer — escape-first, attribute-less tags only, so
  it is XSS-safe by construction under the panel's strict CSP). Streaming
  re-renders live; user messages, tool traces and errors stay plain text.

## [0.12.1] — 2026-06-11

- Fix: the **Pick hunks…** list no longer cancels when the window loses
  focus (alt-tab to compare code, screenshots). Found live — a screenshot
  killed the pick. Only OK or Esc ends the review now (ignoreFocusOut).

## [0.12.0] — 2026-06-11

- **Hunk-level partial accept** — the last roadmap item: the openDiff review
  prompt gains **Pick hunks…**, a native multi-select QuickPick of the
  change blocks (computed against the possibly user-edited right pane).
  Checked blocks are applied, unchecked ones keep the original text; Esc or
  an empty selection applies nothing (fail-safe). Pathologically large
  diffs collapse to a single all-or-nothing block instead of hanging.

## [0.11.1] — 2026-06-11

- Discoverability: a **⚙ gear button on the Chat panel title bar** opens the
  Configure-LLM wizard (it was command-palette-only, and easy to miss from
  the Settings page, which only lists plain settings).

## [0.11.0] — 2026-06-11

- **Guided LLM setup** — the missing onboarding: command
  `ChainlessChain: Configure LLM` walks provider → model → API key →
  base URL (10 presets: volcengine/doubao, Ollama, Anthropic, OpenAI,
  DeepSeek, DashScope, Kimi, Gemini, Mistral, MiniMax), writes through
  `cc config set` (single source of truth: ~/.chainlesschain/config.json,
  shared by CLI and panel; the key never enters VS Code settings) and
  verifies with `cc llm test`. The chat panel shows a setup card on first
  run when nothing is configured and whenever a turn fails with a
  connection error — one click opens the wizard.

## [0.10.1] — 2026-06-11

- **Hotfix: the chat panel was dead in 0.9.0/0.10.0** (Send did nothing,
  no message rendered). A
  inside the page template became a real
  newline in the generated webview script — a load-time SyntaxError, so no
  event listener ever attached. Fixed; now guarded by a regression test
  that PARSES the generated script (substring smoke tests cannot catch
  this class of bug).

## [0.10.0] — 2026-06-11

- **Session picker**: `/sessions` (or `/resume`) opens a native QuickPick of
  saved conversations (`cc session list`) — pick one and the panel resumes
  it with full history on your next message. Complements the automatic
  per-workspace resume.

## [0.9.0] — 2026-06-11

- **Approve/Deny cards for risky actions** (cc >= 0.162.45): with the new
  `--interactive-approvals` the agent no longer silently denies confirm-tier
  actions (risky shell commands, settings `ask` rules) — the panel shows an
  inline approval card (tool + command + risk level) and the blocked tool
  waits for your verdict. Times out fail-closed after 120s
  (CC_APPROVAL_TIMEOUT_MS). With the IDE bridge connected, file-edit asks
  still prefer the native diff review.
- Panel slash commands: `/new` `/plan` `/approve` `/reject` `/stop` `/help`
  in the input box map to the existing controls.

## [0.8.0] — 2026-06-11

- **Project memory commands** (pairs with cc ≥ 0.162.41): palette
  **"ChainlessChain: Generate Project Memory (cc.md)"** runs
  `chainlesschain init` in the shared terminal (offline inventory, optional
  `--ai` refine via QuickPick), and **"ChainlessChain: Show Project Memory
  Files"** runs `chainlesschain memory files` — the chain (`cc.md` >
  `CLAUDE.md` > `AGENTS.md` + path-scoped rules) the agent auto-loads.
- README documents the 0.162.41 batch usable in the integrated terminal
  as-is: REPL steering (queued input / Esc interrupt / `/rewind` double-Esc),
  `!` bash passthrough, `#` quick-memorize, `/` TAB completion,
  `--json-schema` structured output.

## [0.7.0] — 2026-06-11

- **Interrupt the current turn** (cc >= 0.162.44): the **Stop** button (and
  the Esc key) now aborts the in-flight turn only — the LLM call is
  cancelled, a "⏹ interrupted" marker is shown, and the SAME conversation
  keeps going with your next message. Killing the whole agent process moved
  to **New**. Claude-Code Esc parity.

## [0.6.0] — 2026-06-11

- **Plan mode in the chat panel** (cc >= 0.162.43): the **Plan** button puts
  the agent in read-only planning — its blocked write/execute attempts
  collect into a live plan card (items colored by impact, risk level shown).
  **Approve & run** unlocks the tools and the agent executes immediately;
  **Reject** discards the plan. Mirrors the REPL /plan verbs over the same
  stream protocol.
- Panel LLM now follows the CLI config defaults: with cc >= 0.162.43 a bare
  panel session uses your configured provider (e.g. volcengine/doubao)
  instead of assuming local ollama — fixes "fetch failed" on cloud setups.

## [0.5.0] — 2026-06-11

- **Chat session resume** (needs cc >= 0.162.40): the panel remembers this
  workspace's conversation and continues it across panel reloads, child
  exits, and editor restarts — the agent child is spawned with --resume and
  the CLI replays the persisted history. A small "resumed previous
  conversation (N messages)" note shows what came back. **New** still starts
  a clean session (and forgets the stored one).

## [0.4.2] — 2026-06-11

- Docs-only: refresh the marketplace README — the Status section had gone
  stale (JetBrains parity + marketplace publish shipped long ago; 5 tools,
  live awareness, diff approvals, and the chat panel are all ✅ now).

## [0.4.1] — 2026-06-11

- Chat panel polish: **New** button starts a fresh conversation (drops the
  agent child + clears the log); `chainlesschain.chat.provider` /
  `chainlesschain.chat.model` settings pick the panel's LLM (empty = the
  CLI's configured default).

## [0.4.0] — 2026-06-11

- **Chat panel** (sidebar → ChainlessChain IDE → Chat): talk to the agent
  without leaving the editor. The panel drives ONE persistent
  `cc agent --input/output-format stream-json --include-partial-messages`
  child over its pipes — streaming token-by-token replies, a live tool-call
  trace, and multi-turn conversation state in the same process. The child
  inherits this window's bridge port/token, so the agent automatically sees
  your selection/open tabs, feeds diagnostics back after edits, and (with
  `ask` permission rules) reviews edits as native diffs — the full live-
  awareness stack, now one sidebar away. Requires the `cc` CLI on PATH
  (`npm i -g chainlesschain`; override via `chainlesschain.cli.path`).
  Lazy spawn on first message; Stop kills the child; the next message
  restarts it.

## [0.3.0] — 2026-06-11

- New tool **`executeCode`** (Claude-Code `mcp__ide__executeCode` parity):
  execute code in the ACTIVE Jupyter notebook's kernel via the Jupyter
  extension's Kernel API and stream the outputs back to the agent. Kernel
  state persists across calls. Requires `ms-toolsai.jupyter` + a running
  kernel (and one-time kernel-access consent if prompted); fails with clear,
  actionable errors otherwise. Cancellable via `timeout_ms` (default 120s).
  The tool is exposed conditionally — hosts without notebook support (e.g.
  the JetBrains plugin) keep the classic 4-tool surface unchanged.

## [0.2.2] — 2026-06-11

- Document the CLI's new **automatic awareness** behaviors that pair with this
  bridge (cc ≥ 0.162.39): the editor selection / open tabs are shared with
  every prompt as an ephemeral `<ide-context>` block, post-edit diagnostics
  flow back into the agent loop, and REPL `@` tab-completion ranks open tabs
  first. `CC_IDE_CONTEXT=0` opts out. No functional change in the extension
  itself — the existing `getSelection` / `getOpenEditors` / `getDiagnostics`
  tools now get called automatically by the CLI.

## [0.2.1] — 2026-06-10

- Add the ChainlessChain brand logo as the extension icon (`media/logo.png`),
  and a monochrome version of the logo glyph for the Activity Bar
  (`media/logo-mark.png`, since VS Code tints Activity Bar icons).
- **First published release** — available on the
  [Open VSX Registry](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide)
  (`chainlesschain.chainlesschain-ide`), installable in VS Code-compatible
  editors (VSCodium / Cursor / Gitpod / …).

## [0.2.0] — 2026-06-10

Visualization — the bridge now has a UI instead of being terminal-only:

- **Status bar** indicator (bottom-right): running state + port + tool-call
  count; briefly flashes the active tool on each call. Click → dashboard.
- **Sidebar tree view** (Activity Bar → ChainlessChain IDE): status, workspace
  folders, the 4 tools, and a live recent-tool-call log.
- **Webview dashboard** (_Open Dashboard_): status cards (port / tool calls /
  connections / errors) + a live tool-call stream + a Restart action.
- Driven by a shared in-memory activity log fed by a new `onActivity` hook on
  the MCP server (emits on connect + every tool call). The token is never shown.

## [0.1.0] — 2026-06-10

Initial release. Bridges the ChainlessChain `cc` agent CLI to VS Code.

- Localhost MCP server (Streamable HTTP + bearer auth) advertised via a lockfile
  (`~/.chainlesschain/ide/<port>.json`) and integrated-terminal env vars
  (`CHAINLESSCHAIN_IDE_PORT` / `CHAINLESSCHAIN_IDE_TOKEN`).
- Four tools exposed to the agent as `mcp__ide__*`: `getSelection`,
  `getDiagnostics`, `getOpenEditors`, `openDiff`.
- `openDiff` opens a native diff with an editable proposal pane and blocks until
  the user accepts (applies the change) or rejects.
- Commands: _Show Bridge Status_, _Restart Bridge_; setting
  `chainlesschain.ide.enabled`.
