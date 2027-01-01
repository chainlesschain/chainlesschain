# ChainlessChain IDE Bridge (JetBrains)

## Release compatibility

Plugin **0.4.254** recommends `chainlesschain@0.166.203`. Install with `npm i -g chainlesschain@0.166.203 --registry https://registry.npmjs.org`, restart the IDE and run `cc doctor`. Inspect usage with `/requests 2` and local task status with `/mcp-tasks`. Verified working-tree findings can offer one-line drafts for explicit review and application. Staged and revision snapshots remain read-only. Use `/task-history 1` to check the original outcome before retrying an interrupted turn.

## Marketplace availability

[JetBrains 0.4.252](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1244545) is available on Marketplace and recommends CLI **0.166.202**. JetBrains 0.4.254 awaits Marketplace review. [0.4.254 release run](https://github.com/chainlesschain/chainlesschain/actions/runs/53107472458)

### Previous releases

[JetBrains 0.4.251](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1243445) is available on Marketplace and recommends CLI **0.166.201**. [Release run](https://github.com/chainlesschain/chainlesschain/actions/runs/52454482670) · [Marketplace](https://plugins.jetbrains.com/plugin/32208)

## Git snapshot review in 0.4.246

In a trusted project, select **Tools → ChainlessChain: Review Git Snapshot (Read-Only)**. Choose the working tree, staged changes, a base branch or a revision range such as `HEAD~1..HEAD`. Enter one literal file or folder relative to the project, or leave the path empty for all changes in that scope. Unsaved editor edits are excluded.

This action uses the configured CLI model and can consume tokens. The report shows the snapshot, files, skipped paths, failures and verification status. It does not apply edits or publish comments. If your CLI lacks `review --snapshot-json`, use `/review` in chat for a prompt-based working tree review. The plugin never resends your request automatically.

## Previous public release 0.4.246

Plugin **0.4.246** recommends `chainlesschain@0.166.196`. [Download 0.4.246](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1240378) · [Publication](https://github.com/chainlesschain/chainlesschain/actions/runs/50997252836/attempts/2) · [CLI upgrade guide](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-22-196.html)

## Previous public release 0.4.245

Plugin **0.4.245** recommends `chainlesschain@0.166.195`. [Download 0.4.245](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1240159) · [Publication](https://github.com/chainlesschain/chainlesschain/actions/runs/50837263492) · [CLI upgrade guide](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-20-195.html)

## Previous public release 0.4.244

Plugin **0.4.244** recommends `chainlesschain@0.166.194`. [Download 0.4.244](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1239550) · [Publication](https://github.com/chainlesschain/chainlesschain/actions/runs/50596977875)

This build forwards the requested scope in `/review` to chat. It compares saved contents with the editor document and reports save failures. Check the editor buffer before retrying a failed save. [Upgrade guide](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-20-194.html)

## Previous public release 0.4.243

Plugin **0.4.243** recommends `chainlesschain@0.166.193`. Install with `npm i -g chainlesschain@0.166.193 --registry https://registry.npmjs.org`, restart the IDE, and run `cc doctor`. [Download 0.4.243](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1239330) · [Publication evidence](https://github.com/chainlesschain/chainlesschain/actions/runs/50439803895/attempts/2)

## Previous public release 0.4.242

JetBrains **0.4.242** pairs with public CLI **0.166.192**. The release passed the required host checks. [Download plugin](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1239200) · [Publication evidence](https://github.com/chainlesschain/chainlesschain/actions/runs/50348427738)

## Previous public release 0.4.241

JetBrains **0.4.241** pairs with public CLI **0.166.191**. All six tested IDE and operating system combinations passed. [Download plugin](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1238862) · [Publication evidence](https://github.com/chainlesschain/chainlesschain/actions/runs/50213776127)

## Previous public release 0.4.240

JetBrains **0.4.240** pairs with public CLI **0.166.190**. [Download plugin](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1238345) · [Publication evidence](https://github.com/chainlesschain/chainlesschain/actions/runs/50002617892)

## Previous public release 0.4.239

JetBrains **0.4.239** pairs with public CLI **0.166.189**. [Download plugin](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1238066) · [Publication evidence](https://github.com/longfa/chainlesschain/blob/804701a6074952558872ad420f7e8e1f6d7480c1/docs/research/cli/evidence/release189-public/publication.json)

## Previous public release 0.4.238

JetBrains **0.4.238** pairs with public CLI **0.166.188**. [Verified download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1236821) · [Publication evidence](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release188-public/publication.json)

## Previous public release 0.4.235

JetBrains **0.4.235** pairs with public CLI **0.166.185**. [Verified download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1235884) · [Publication evidence](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release185-public/publication.json)

## Previous public release 0.4.231

JetBrains **0.4.231** is listed and its download has been verified. [JetBrains public download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233689)

## Previous public release 0.4.230

JetBrains **0.4.230** is listed and its download has been verified. [JetBrains public download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233464)

## Previous public release 0.4.229

JetBrains **0.4.229** is public and its download has been verified. [Public download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233314) · [Publication workflow](https://github.com/longfa/chainlesschain/actions/runs/47739193707)

## Previous public release 0.4.228

JetBrains **0.4.228** is listed and its public download has been verified. It recommends CLI **0.166.178**. [Public download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233227) · [Publication workflow](https://github.com/longfa/chainlesschain/actions/runs/47697127200)

## Previous public release 0.4.226

JetBrains **0.4.226** is listed and its public download has been verified. It recommends CLI **0.166.177**. [Public download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233095) · [Publication workflow](https://github.com/longfa/chainlesschain/actions/runs/47656904849)

## Previous public release 0.4.224

JetBrains **0.4.224** recommends CLI **0.166.176** and its Marketplace download was independently verified. [Public download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233021)

## Previous public release 0.4.223

JetBrains **0.4.223** is approved, listed, and publicly downloadable. It recommends CLI **0.166.175**. [Public download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1232700) · [Publication workflow](https://github.com/longfa/chainlesschain/actions/runs/47501415511)

## Previous public release 0.4.222

JetBrains **0.4.222** is approved, listed, and publicly downloadable. It recommends CLI **0.166.174** and shows file-verification status alongside the partial assistant reply. Restart the IDE and run Doctor after installing. [Public download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1232330) · [Publication workflow](https://github.com/longfa/chainlesschain/actions/runs/47389255253)

## Previously verified Marketplace release

JetBrains **0.4.216** is approved, listed and publicly downloadable (updateId 1229477). It recommends CLI **0.166.166**. All 634 package entries match the official build; the Marketplace ZIP container bytes differ. [Publication workflow](https://github.com/longfa/chainlesschain/actions/runs/46054329426)

JetBrains Marketplace **0.4.219** recommends CLI **0.166.171** for delivery recovery after repeated reads and clearer budget-stop diagnostics. Restart the IDE and run Doctor after installing.

## Previous public release 0.4.215

JetBrains **0.4.215** is listed and publicly downloadable. It recommends CLI **0.166.165**. Install with `npm i -g chainlesschain@0.166.165 --registry https://registry.npmjs.org`, restart the IDE, and check the CLI in Doctor. Use `/normal` for ordinary confirmation prompts. [Public download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1229060) · [Publication workflow](https://github.com/longfa/chainlesschain/actions/runs/45887849007)

## Previous public release 0.4.211

JetBrains **0.4.211** is approved, listed, and publicly downloadable. It recommends CLI **0.166.161**, as verified in the published ZIP. [Download 0.4.211](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1226836)

Install its recommended CLI with `npm i -g chainlesschain@0.166.161 --registry https://registry.npmjs.org`, restart the IDE, and verify `cc --version`.

## Historical candidate 0.4.210 / CLI 0.166.160

The immutable candidate tag is `ide-jetbrains-v0.4.210`. Its macOS IntelliJ 2025.2 host gate failed before upload. The candidate recommends public CLI **0.166.160**. [Release workflow](https://github.com/longfa/chainlesschain/actions/runs/45020514604)

## Previous release 0.4.204 / CLI 0.166.150

The [official tag workflow](https://github.com/chainlesschain/chainlesschain/actions/runs/43646453588) passed the complete host, browser, build and compatibility gates. JetBrains **0.4.204** is publicly verified. It recommends public CLI **0.166.150**. Install `npm i -g chainlesschain@0.166.150 --registry https://registry.npmjs.org`, restart the host, then run `cc --version` and `cc doctor`.

Open **Configure LLM** to select LK, protocol, endpoint and model, restore a saved channel, or refresh the saved LK account. Amounts use platform credits (绠楀姏); actual bill records have no Token counts. Media task submission/polling is outside these chat settings.

[LK setup and limits](../../docs/configuration/lk-api-channel.md) 路 [Publication evidence](../../docs/research/cli/evidence/release150-public/publication.json).

## Previous release 0.4.203 / CLI 0.166.149 (2026-11-14)

The [official tag workflow](https://github.com/chainlesschain/chainlesschain/actions/runs/43478484313) passed its complete Windows/Linux/macOS host, browser, unit, build and compatibility gates. JetBrains **0.4.203** has been uploaded and awaits Marketplace approval and public download verification. It recommends CLI **0.166.149**. Verified public **0.4.202** remains paired with CLI **0.166.148** until the new version is approved and publicly verified. [Publication evidence](../../docs/research/cli/evidence/release149-public/jetbrains.json).

CLI **0.166.149** is public through Actions OIDC. Install `npm i -g chainlesschain@0.166.149 --registry https://registry.npmjs.org`, restart the host, then run `cc --version` and `cc doctor`. Self-evolution checks cover local original-directory metadata; production authority/runtime evidence remain false and automatic promotion remains **HOLD**.

## 宸ヤ綔鏍戞柊澧烇細鏈湴绠楀姏骞冲彴锛堝緟鍙戝竷锛?

鍦ㄢ€滈厤缃ぇ妯″瀷 / Configure LLM鈥濋€夋嫨 **Local compute / OpenAI compatible (LEXDATA / vLLM / SGLang)**锛屽～鍐欏钩鍙?Base URL 涓?API 妯″瀷 ID銆傚姏鏁版埅鍥剧粰鍑虹殑绀轰緥涓?`http://192.168.31.79:8889/v1`銆乣glm5.3-flash-tensorfold`锛涙ā鍨?ID 浠嶄互骞冲彴 `/v1/models` 涓哄噯銆侫PI Key 鎸夊钩鍙拌姹傚～鍐欙紝鍙暀绌猴紱HTTP 灞€鍩熺綉鍦板潃椤绘樉寮忓嬀閫夊厑璁搞€備笉瑕佸～鍐欏叿浣?`/chat/completions` 璺緞鎴栧鐢ㄤ簯绔瘑閽ャ€?
璇ラ€夐」浣跨敤 CLI 鐨?`custom`OpenAI Chat Completions 璺緞锛屽師瀛愪繚瀛樺苟鍥炶锛屽凡鏈変腑杞珯鍗忚閫夐」淇濈暀銆備繚瀛樺悗鍙樉寮忔祴璇曡繛鎺ワ紝鑱婂ぉ涓嬩竴鏉℃秷鎭娇鐢ㄦ柊閰嶇疆锛涚幇鏈?CLI 绛惧悕閮ㄧ讲绛夊墠缃潯浠剁户缁敓鏁堛€傛棤瀵嗛挜鏈満鎺ュ彛宸查€氳繃鐪熷疄 CLI 瀛愯繘绋嬪洖褰掞紝鍔涙暟瀹炴満`/models`妫€鏌ュ綋鍓嶄负`ECONNRESET`锛屽皻鏈獙璇佸叾瀹為檯鏉冮噸鎺ㄧ悊銆傜湡瀹?IDE GUI 灏氭湭杩愯锛屾湰鑺傛弿杩版湭鍙戝竷宸ヤ綔鏍戣兘鍔涖€?

## Previous public release (.200 / CLI .146)

JetBrains **0.4.200** is approved, listed and publicly downloadable. It recommends
CLI **0.166.146** alongside Open VSX **0.37.185**.
[Marketplace listing](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide-bridge).

## Task-creation request files (source-only)

Matching local CLI, Session Core and IDE builds add **Export task creation
request鈥?*. Select `goal-task-creator` or the admitted combined
`project-delivery-assistant` 0.3.0. Native dialogs choose a goal connection,
current creation source ID, task type, description and new output file. The
bounded child runner accepts only zero exit, valid UTF-8 and a matching creation
export result; timeouts, invalid or oversized output do not confirm success.
An interrupted export may have written its output file; inspect that file before
trying again, keeping its identity for adoption recovery.

Desktop per-file adoption reviews the full description and task type. A second
native confirmation after the current preview is still required to create the
pending task. Upgrading from combined package 0.2.0 needs trust for 0.3.0 and new
creation capability consent. Online v3 grants remain description-only. The public
IDE version is unchanged; real GUI and model drafting remain
pending.

## Online pending task creation (source-only)

Matching source builds add **Export online creation access鈥?*, _*Submit pending
creation鈥?* and \**Look up creation receipt鈥?_. Select an admitted
`goal-task-creator` or combined assistant 0.3.0. Export access, then obtain a
separate native v6 creation connection in the desktop. v3 description grants
cannot authorize creation. Native file/source/type controls fix the selected
connection, current source, task type, UTF-8 body and new submission reference.

Creation RPC capture is limited to 16 KiB stdout / 64 KiB stderr and 30 seconds,
requires valid UTF-8 stdout and zero exit, and validates separate creation
schemas, action, goal/plugin/grant identity, paths and request identity. A saved
pending draft still requires a current desktop preview and individual native
confirmation before task creation. It does not execute the created task.

After interruption or `unknown`, preserve the selected reference and use *_Look up creation receipt鈥?_ with the same grant's current v6 connection.
`not-found` never automatically resubmits. Closing, refreshing or selecting a
different plugin discards late UI results; a dispatched operation may still
save its draft. No reference is deleted or replaced to recover an outcome.
This remains unpublished source functionality; real GUI and independent
business-effect acceptance have not run.

## Retained goal history (.195)

The matching local CLI also ships the combined
[`project-delivery-assistant` 0.2.0 scenario](../cli/src/lib/plugin-runtime/examples/project-delivery-assistant/README.md).
Select that admitted plugin to use the existing evidence, event, replay and
pending-description controls. Each surface keeps its separate desktop connection;
installing the package starts no automatic work. Task creation and real GUI
acceptance remain pending.

In the plugin manager select the admitted `goal-project-observer` plugin and
choose **Recover retained history鈥?*. Native dialogs select the separately
authorized v5 `goal.event-history` connection, desktop goal ID, and either a new
checkpoint or the original existing checkpoint. Results appear as plain text in
**Retained history** after the CLI exits zero and the bounded result passes
validation. The IDE never reads credentials or checkpoint contents.

**Read next page / check again** performs one explicit page, scanning at most
20 events, with the captured target/plugin binding and original checkpoint.
There is no automatic loop or retry. Event IDs identify potential duplicates
under at-least-once delivery. **Cancel and clear**, refresh, plugin selection
or operations and closing the dialog invalidate continuation and cancel the
owned CLI process. Keep the checkpoint after interruption: it may already have
advanced. Explicitly resume to continue. Retention gaps, database regression and
binding changes are not reset automatically. Only the newest 1000 instrumented
events are retained, with no earlier-history backfill. Use matching local Session
Core, CLI and desktop builds; older public pairings below predate this feature.
Real JetBrains GUI and cross-platform acceptance remain pending.

## Desktop goal event observer (.195)

In the plugin manager select the installed, trusted/consented
`goal-project-observer` extension and choose **Observe desktop events鈥?*. Select
a separately authorized v4 `goal.events` connection using the native file picker,
then enter the goal ID shown in the desktop. Read-only results appear in the
**Goal events** tab with **Stop and clear**. Use matching local CLI and desktop
builds; the older public pairings below predate this addition.

The observer runs `goal watch` for at most 60 seconds, retains the latest 50 plain
text observations and checks each record against the initial target/plugin
binding. Stop, refresh, plugin selection or operations, and closing the dialog
cancel the owned CLI process; delayed callbacks cannot restore cleared results.
Credentials and raw stderr stay out of the UI. Polling may miss changes and has
no durable cursor or history replay; observations do not prove current business
outcomes. Compilation and real process lifecycle tests do not replace the pending
real JetBrains GUI journey.

## Previous CLI 0.166.141 / verified public pairing

CLI **0.166.141** is public through GitHub Actions OIDC. Open VSX **0.37.177** and JetBrains **0.4.194** are public and both recommend CLI **0.166.141**. CLI public bytes, signed provenance, registry-only `--ignore-scripts` installation and the Agent capability startup probe passed. Both public IDE payloads match their official builds.

Exact release source锛歚df9295e33ad04aec0aa74cab4dd242766d5556a4`銆侰LI CI **76/76** / Strict Sandbox **6/6** passed across Linux, Windows and macOS.

This release preserves valid spread expressions in complete source previews, keeps read recovery actionable, and shares launcher-owned exact file scope across CLI and IDE evaluations. The diagnostic broker rejects a formal budget scope before reading options. Existing interactive permissions, IDE protocol and finite diagnostic limits remain.

Install `npm i -g chainlesschain@0.166.141 --registry https://registry.npmjs.org`; restart CLI / IDE chat hosts, then run `cc --version` and `cc doctor`.

No additional model-task retests were run. Volcengine corrected .140 round: generation **39/45**, strict acceptance **24/45**; historical automatic-deliverable union **36/45**, with **9** remaining and the verify-06 candidate-only qualification preserved. Sol original frozen-project history **41/45**, cross-version coverage including repaired sources **45/45**, and the separate .140 repaired-project four-case result **2/4** retain distinct scopes.

[Publication evidence](../../docs/research/cli/evidence/release141-public/README.md) 路 [45-task ledger](../../docs/research/cli/verify01-36-plus-9-task-list.md)

SDK **0.2.17**, Protocol **0.1.12**, Kernel **0.1.11** and child npm versions are unchanged; public child bytes and dependency installation were verified before CLI publication. PC/mobile **v5.0.3.144** remain independent. Microsoft Marketplace is deferred. NOT_PAID_READY / NOT_ADMITTED / HOLD remain.

## Previous release snapshot (.193 / .140)

<!-- release140-current:start -->

## CLI 0.166.140 / rejected tool argument recovery

As checked at **2026-11-03T11:42:31.329Z**, CLI **0.166.140** is verified public through [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/41610020835) from exact source `e2a91bf54332ff3d252c40ecc25c5887e0f0430d`. Public npm bytes, signed provenance, installation and startup have been verified. The same source passed every configured Linux, Windows and macOS CLI CI / CLI Strict Sandbox job.

Open VSX **0.37.176** is public, listed and downloadable; its VSIX matches the official build byte for byte. JetBrains **0.4.193** has been uploaded and awaits Marketplace review or public indexing; public availability has not been verified. The previously verified public JetBrains release remains **0.4.192**, whose recommendation is CLI **0.166.139**. Both new IDE versions recommend CLI **0.166.140**.

[Publication and channel receipts](../../docs/research/cli/evidence/release140-public/publication-readback.json) 路 [Exact-source gates](../../docs/research/cli/evidence/release140-public/gates.json) 路 [CLI public readback](../../docs/research/cli/evidence/release140-public/cli.json) 路 [Open VSX readback](../../docs/research/cli/evidence/release140-public/open-vsx.json) 路 [JetBrains status](../../docs/research/cli/evidence/release140-public/jetbrains.json)

Install `npm i -g chainlesschain@0.166.140 --registry https://registry.npmjs.org`, restart the CLI and IDE chat hosts, then run `cc --version` and `cc doctor`.

Malformed provider tool arguments are rejected before tool execution. A uniquely paired pre-execution rejection produces a model-only placeholder so the next turn can continue through strict self-evolution projection. Legacy run_code snapshot rejections can resume without replaying the rejected call; original durable history stays unchanged. Valid object arguments, duplicate-key rejection, nested JSON checks, redaction and decoding budgets retain their existing boundaries.

Agent projection v10 also prevents genuine image and reasoning transport SHA-256 digests from being mistaken for phone numbers. Only authenticated protocol metadata uses the scan view; the original digest and byte-length restoration binding is unchanged. Real phone numbers, user-supplied digest-like text and forged markers retain their existing checks, and v1鈥搗9 historical rules are preserved.

The focused Windows checks passed **129 tests**. The earlier v9 recovery check used **five real Volcengine requests and 6,401 tokens**; its first scenario explicitly injected the exact logged malformed argument into one inbound model response. [Original scoped evidence](../../docs/research/cli/evidence/tool-argument-recovery-20261103/live-volcengine.json). The separate v10 check passed both recovery scenarios with **five real Volcengine requests and 6,501 tokens**, with runtime source hashes matching this release. [Additional scoped evidence](../../docs/research/cli/evidence/tool-argument-recovery-20261103/live-volcengine-v10.json). The complete related projector/agent-model tests passed **393/393**. These runs remain separate and add no historical model-task acceptance.

Earlier candidate `eb0fe7a8a1` failed at the Windows ArtifactStore post-index integrity guard, then passed a complete three-OS loopback rerun. The exact rejected condition remains unresolved; the guard stays enforced. The [original failure](../../docs/research/cli/evidence/tool-argument-recovery-20261103/windows-eb-trajectory-attempt1-failure.json) and [complete rerun](../../docs/research/cli/evidence/tool-argument-recovery-20261103/windows-eb-trajectory-attempt2-aggregate.json) retain their historical source scope. The final release source separately passed 100 loopback runs on each of three operating systems; these 300 structural-envelope-only runs are not paid-provider task acceptance or a replacement for CLI CI / Strict Sandbox. Local composition runs timed out on both the v10 source and the earlier baseline and are not counted as passing.

Agent SDK **0.2.17**, Protocol **0.1.12**, Kernel **0.1.11** and the other child packages retain their published versions; required upstream packages were fetched and dependency alignment verified before CLI publication. Microsoft Marketplace remains deferred. PC/mobile **v5.0.3.144** is already public as an independent release; this CLI/IDE follow-up does not republish clients. Historical .138 **2/4**, .137 **0/5** and cumulative **41/45** retain separate scopes.

Immutable tag `ide-jetbrains-v0.4.193` identifies source `e2a91bf54332ff3d252c40ecc25c5887e0f0430d`. [Official release workflow](https://github.com/chainlesschain/chainlesschain/actions/runs/41614441190). This upload receipt does not establish public availability.

<!-- release140-current:end -->

<!-- release138-current:start -->

## Historical release pairing: 0.4.191 (publication-time snapshot)

JetBrains **0.4.191** is uploaded and awaiting Marketplace approval/listing. It recommends published CLI **0.166.138** and pairs with public Open VSX **0.37.174**. CLI **0.166.138** and upstream SDK **0.2.17** passed official OIDC publication and public byte/provenance/startup checks before the IDE release tags were created. [Publication evidence](../../docs/research/cli/evidence/release138-public/README.md).

Main also contains the later standalone WebSocket host-model-policy repair (`2e97ce3d79`), awaiting its own fully validated CLI release. The published CLI 0.166.138 remains bound to its verified release source.

<!-- release138-current:end -->

## Self-evolution switch

瀹屾暣涓枃閰嶇疆涓庢帓鏌ユ楠よ[CLI 涓?IDE 鑷繘鍖栧紑鍏抽厤缃甝(../../docs/cli/SELF_EVOLUTION_CONFIGURATION.md)銆?
Open *_Skill 鑷繘鍖栭厤缃?_ through ChainlessChain settings/actions to enable or disable self-evolution. The switch shares the CLI user `config.json` field `evolution.enabled`, defaults to off, and can initialize the local signed runtime on explicit enable. Disabling preserves deployment data and ordinary Agent functionality. Stop and restart a running Agent session after changing it. These controls require CLI 0.166.127 and the paired plugin version below.

Phase 3 of the IDE bridge (`docs/design/modules/98_IDE妗ユ帴瀵规爣鏂规.md`). The
JetBrains counterpart of the [VS Code extension](../vscode-extension/): it lets
the ChainlessChain **`cc` agent CLI** read editor context and propose native
diffs inside IntelliJ-platform IDEs (IDEA, PyCharm, WebStorm, 鈥?.

## Previous public release: 0.4.189

Immutable tag `ide-jetbrains-v0.4.189` selects source `82aa6d703a8695721a7ccf0793a435853bc2bbf2`. Marketplace update 1208498 is approved, listed and visible. Both JAR payloads match its official Actions build; ZIP container hashes differ. It recommends CLI 0.166.135. [Verified public evidence](../../docs/research/cli/evidence/release136-public/README.md).

## Previous public release: 0.4.188

JetBrains **0.4.188** is approved, listed, visible and publicly downloadable. It recommends CLI **0.166.133** and pairs with Open VSX **0.37.171**. Public [update 1208135](https://plugins.jetbrains.com/files/32208/1208135/chainlesschain-ide-bridge-0.4.188.zip) preserves all original official payloads. [Verified readback](../../docs/research/cli/evidence/release133-public/jetbrains.json). The newer CLI **0.166.135** and Open VSX **0.37.173** are already verified public; their availability does not imply approval of JetBrains 0.4.189.

## Previous public release: 0.4.187

JetBrains **0.4.187** is approved and listed, recommends public CLI **0.166.132**, and pairs with Open VSX **0.37.170**. Install the CLI with `npm i -g chainlesschain@0.166.132 --registry https://registry.npmjs.org`, restart the chat host, then run `cc --version` and `cc doctor`.

Immutable tag `ide-jetbrains-v0.4.187` selects [source 772fcdbda85bcf91df95bfced5b476dcf4c74614](https://github.com/longfa/chainlesschain/commit/772fcdbda85bcf91df95bfced5b476dcf4c74614). The [release run](https://github.com/chainlesschain/chainlesschain/actions/runs/40987418150) passed. Public [update 1206433](https://plugins.jetbrains.com/files/32208/1206433/chainlesschain-ide-bridge-0.4.187.zip) preserves all **2** original payload entries from [official candidate artifact 12948179434](https://github.com/chainlesschain/chainlesschain/actions/runs/40987418150/artifacts/12948179434). [Public ZIP readback](https://github.com/longfa/chainlesschain/blob/0d57ebfea919ae941a36a1f11a9ee10964722120/docs/research/cli/evidence/release132-public/jetbrains.json) 路 [validation gates](https://github.com/longfa/chainlesschain/blob/0d57ebfea919ae941a36a1f11a9ee10964722120/docs/research/cli/evidence/release132-public/gates.json) 路 [publication evidence](https://github.com/longfa/chainlesschain/blob/0d57ebfea919ae941a36a1f11a9ee10964722120/docs/research/cli/evidence/release132-public/publication.json). This pairing carries CLI response completion and current-task protections; there is no independent IDE UI change.

At historical source `abbe13ad3658ff9e2e100989a4cfefc409d9261c`, the combined local suite actually ran **456 tests across 18 files + 10 real CLI tests across 3 files**, with no skips. Subsequent fixture and native-preflight repairs compared the selected runtime components byte for byte; release source `772fcdbda85bcf91df95bfced5b476dcf4c74614` did **not** repeat that combined local suite. [Component scope evidence](https://github.com/longfa/chainlesschain/blob/0d57ebfea919ae941a36a1f11a9ee10964722120/docs/research/cli/evidence/release132-native-preflight-2026-10-30/review.json) and the release source's [cloud gates](https://github.com/longfa/chainlesschain/blob/0d57ebfea919ae941a36a1f11a9ee10964722120/docs/research/cli/evidence/release132-public/gates.json) retain this distinction. Failed source `40753f179a3dc18760bd64a754b28a46ba718f57` and the earlier superseded `7f8ef64b4bd8b429f97d2e121c440143ed7ddf3b` remain historical; their successful checks do not transfer to this release.

Automatic acceptance remains **34/45**, with **11** unfinished; **3 assisted deliveries** are recorded separately and are not added to that total. The original broker **403** and Memory cold SLO remain unresolved. Publication adds no task acceptance or paid/native admission: **NOT_PAID_READY / NOT_ADMITTED / HOLD** remain. Microsoft Marketplace remains deferred. PC/mobile **v5.0.3.143** remain independent.

## Previous public release: 0.4.186

Plugin **0.4.186** is approved, listed, visible and publicly downloadable. It recommends CLI **0.166.131** and pairs with Open VSX **0.37.169**. Exact-source release [40866846685](https://github.com/chainlesschain/chainlesschain/actions/runs/40866846685) passed; public update **1206001** matches all **2** official ZIP payload entries from artifact **12896140907**, with no added members. [Public ZIP](https://plugins.jetbrains.com/files/32208/1206001/chainlesschain-ide-bridge-0.4.186.zip) 路 [Readback](../../docs/research/cli/evidence/release131-public/jetbrains.json). Install CLI with `npm i -g chainlesschain@0.166.131 --registry https://registry.npmjs.org`, restart the host and run `cc --version` and `cc doctor`. Acceptance remains **34/45**; full Memory, semantic and paid/native admission limits remain. Older notes below retain their historical scope.

## Previous public release: 0.4.185

Plugin **0.4.185** was the previous public release. It recommends CLI **`0.166.130`** and pairs with public Open VSX **0.37.168**. It is approved, listed, not hidden and publicly downloadable. Immutable tag `ide-jetbrains-v0.4.185` selects source `f3015e799624b81af564aaaa1b7701c0a5c70e26`; the exact-source [release workflow](https://github.com/chainlesschain/chainlesschain/actions/runs/40800404557) passed, including real host and browser journeys. Clean-home onboarding validates the actual IDE configuration root.

The public [plugin ZIP](https://plugins.jetbrains.com/files/32208/1205656/chainlesschain-ide-bridge-0.4.185.zip) contains plugin **0.4.185** and compiled CLI recommendation **0.166.130**. All **2** original ZIP payload entries match tagged CI, with no added entries. Public SHA-256: `28724dd6d05401acea944a8fc1cfb8c7cc894b3fa8c0c29215db21fafd95f3f6`, **1,561,088 bytes**. [Archive readback](../../docs/research/cli/evidence/release130-public/jetbrains.json) 路 [Publication evidence](../../docs/research/cli/evidence/release130-public/publication.json).

Install `npm i -g chainlesschain@0.166.130 --registry https://registry.npmjs.org`, restart the chat host and check `cc --version`, `cc doctor` and the actual CLI path. Historical cumulative accepted deliverables remain **34/45** (ordinary **27/36**, first-run **7/9**), with **11** unfinished. The frozen formal evaluation remains **NOT_RUN (0/36, 0/9)**. Publication and CI add no task acceptance; **NOT_PAID_READY / NOT_ADMITTED / HOLD** remain. Public `.130` pins `@chainlesschain/context-memory-kernel@0.1.10`. Later main-branch kernel `0.1.11`, independent `verify:` Goal checks, Memory disk cancellation/cache changes and Terra capability/billing work are unreleased and require a separate release with child publication and fresh exact-source gates. [Current upgrade guide](../../docs-site/docs/chainlesschain/agent-platform-release.md).

### Previous verified release (.184 / .129)

JetBrains **0.4.184** is approved, listed, not hidden and publicly downloadable. It recommends CLI **`0.166.129`** and pairs with public Open VSX **0.37.167**. Immutable tag `ide-jetbrains-v0.4.184` selects source `800e9cc99711f9f02eb3bbd78eb14600406bdba5`; the exact-source [release workflow](https://github.com/chainlesschain/chainlesschain/actions/runs/40724923599) passed. This release retains shared model configuration and conversation-local overrides, and includes clean-home onboarding validation of the actual IDE configuration root.

The public [plugin ZIP](https://plugins.jetbrains.com/files/32208/1205524/chainlesschain-ide-bridge-0.4.184.zip) contains plugin **0.4.184** and compiled CLI recommendation **0.166.129**. All ZIP member bytes match the CI payload; the outer ZIP bytes differ. Public SHA-256: `eed876bdf005856215200a353af952a76234ea5e62043d0b23b6dc1b3cf4ffe3`, **1,560,992 bytes**. [Publication evidence](../../docs/research/cli/evidence/release129-public/publication.json) 路 [Archive readback](../../docs/research/cli/evidence/implementation-plan-2026-10-15/task-campaign-2026-10-18/next-package-128-review-20261028/supersession/package-readback.json).

Install the paired CLI with `npm i -g chainlesschain@0.166.129 --registry https://registry.npmjs.org`. Restart the chat host and check `cc --version`, `cc doctor` and the actual CLI path. Cumulative task acceptance remains **34/45**, with **11** unfinished; **NOT_PAID_READY / NOT_ADMITTED / HOLD** remain. Later main-branch Goal, Memory and Terra changes are not part of these public packages. [Upgrade guide](../../docs-site/docs/chainlesschain/cli-ide-update-2026-10-29.md). Microsoft distribution is deferred.

### Previous verified release (.183 / .128)

Plugin **0.4.183** is public, recommends CLI **`0.166.128`** and pairs with public Open VSX **0.37.166**. It adds tri-state connection diagnostics, shared model recommendations and conversation-local `/model` selection. Exact-source host, browser, JUnit, build and compatibility gates passed in [40557015160](https://github.com/chainlesschain/chainlesschain/actions/runs/40557015160). Public approval, listing and ZIP payload readback are verified.

JetBrains **0.4.183** is approved, listed and publicly downloadable. Immutable tag `ide-jetbrains-v0.4.183` selects source `6551a06c2f694bb93d0197fa8b82becd25a83173`. The public [plugin ZIP](https://plugins.jetbrains.com/files/32208/1204580/chainlesschain-ide-bridge-0.4.183.zip) contains version **0.4.183** and compiled CLI recommendation **0.166.128**. All four original ZIP entries match the formal CI payload; no entries were added. Its outer ZIP was repackaged by the marketplace: public SHA-256 `5461e2c103a4b27384f0e0658a2d3a5c228fd9fc1996f22f3b16b2cecb7e1344`, 1,561,065 bytes. [Public readback](../../docs/research/cli/evidence/release128-public/jetbrains-public-readback.json). Install the paired CLI with `npm i -g chainlesschain@0.166.128 --registry https://registry.npmjs.org`.

### Previous verified release (.182 / .127)

<!-- release182-status -->

JetBrains **0.4.182** is approved, listed and publicly downloadable. The immutable `ide-jetbrains-v0.4.182` tag selects source `abc3450c13a7f5b2ba8111973bfea6e9d8090dde`. All six real IDE host tests, three-system browser checks, full JUnit, build and compatibility checks passed in the [release workflow](https://github.com/chainlesschain/chainlesschain/actions/runs/40409875752).

The public [plugin ZIP](https://plugins.jetbrains.com/files/32208/1203654/chainlesschain-ide-bridge-0.4.182.zip) contains plugin **0.4.182** and compiled CLI recommendation **0.166.127**. All original candidate payload entries match. The public archive is 1,555,711 bytes with SHA256 `62798d61a8ff2efd3ac3f783b12b8bd2ef5996d1ad8f85a408bcb034a83b3323`. [Publication evidence](../../docs/research/cli/evidence/release127-public/publication.json). Install CLI with `npm i -g chainlesschain@0.166.127 --registry https://registry.npmjs.org`.

No new live model-task acceptance is claimed: **32/45**, **13** unfinished, **NOT_PAID_READY / NOT_ADMITTED / HOLD** remain.

### Previous verified release (.178 / .121)

<!-- release178-status -->

JetBrains **0.4.178** was uploaded successfully through its [release workflow](https://github.com/chainlesschain/chainlesschain/actions/runs/40227329241). The immutable `ide-jetbrains-v0.4.178` tag selects source `4a7e5adc5e6a241434ecfa906a272e34b5ea6d2a`. The real IDE host gates, build and compatibility checks passed. The downloaded CI ZIP contains plugin version **0.4.178** and compiled CLI recommendation **0.166.121**.

Marketplace status is **approved, listed and publicly downloadable**. The public [plugin ZIP](https://plugins.jetbrains.com/files/32208/1202806/chainlesschain-ide-bridge-0.4.178.zip) contains version **0.4.178** and compiled CLI recommendation **0.166.121**. Every candidate inner JAR entry matches the public package, with no added entries. The public ZIP is 1,555,713 bytes with SHA-256 `70490fb98dca0db1b8ddc7c6f3e166911ec4f6b07be6f2b46f7e2c4b5ccbe43b`; raw ZIP bytes differ from the CI candidate. [Publication evidence](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release121-public/publication.json).

CLI **0.166.121** and Open VSX **0.37.161** are public and independently verified. Install the CLI with `npm i -g chainlesschain@0.166.121 --registry https://registry.npmjs.org`. No new live model-task acceptance was run: cumulative acceptance remains **32/45**, with **13** unfinished; **NOT_PAID_READY**, **NOT_ADMITTED** and automatic promotion **HOLD** remain. Microsoft Marketplace remains unpublished.

## Previous verified public release (.176 / .159 / .117)

<!-- release176-status -->

JetBrains **0.4.176** is approved, publicly listed and its public ZIP version and compiled CLI recommendation have been verified. It recommends public CLI `0.166.117`. The immutable `ide-jetbrains-v0.4.176` tag selects source `ab31677d6691b4fdd5390e16fae60de5a5895cf1`; its [release workflow](https://github.com/chainlesschain/chainlesschain/actions/runs/39852149118) passed both IDE versions across Linux, Windows and macOS, the JDK 21 unit/build/compatibility gates and Marketplace upload. The plugin version and CLI recommendation passed the exact-source metadata and JDK 21 checks. [Publication evidence](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release117-public/publication.json).

Open VSX **0.37.159** is publicly downloadable and recommends the same CLI. Install the paired CLI with `npm i -g chainlesschain@0.166.117 --registry https://registry.npmjs.org`. Restart the IDE and run Doctor after upgrading.

No new live model-task acceptance was run. Historical acceptance remains **31/45** across versions, with **14** unaccepted; **NOT_PAID_READY**, **NOT_ADMITTED** and automatic promotion **HOLD** remain. Microsoft Marketplace remains unpublished. Native product **v5.0.3.140** is a separate release.

## Previous verified release (.172 / .155 / .112)

<!-- release172-status -->

JetBrains Marketplace **0.4.172** is approved, publicly listed and downloadable. It recommends public CLI `0.166.112`. Configure an explicit CLI path when system `cc` is a C compiler.

Checked on **2026-10-22**: npm CLI **0.166.112**, Open VSX **0.37.155** and JetBrains Marketplace **0.4.172** are public and downloadable. Both IDE artifacts recommend CLI **0.166.112**.

npm publication used GitHub Actions OIDC from source `35a2508d156152a61d74fbf8135fcfa1225fe235` ([publish run](https://github.com/chainlesschain/chainlesschain/actions/runs/39661868416)); all 71 CLI CI jobs and all 5 Strict Sandbox jobs passed on that exact source. The public tarball integrity and npm provenance source/run binding were read back. Session Core **0.3.21** was available before CLI publication.

The IDE tags `ide-vscode-v0.37.155` and `ide-jetbrains-v0.4.172` point to `ae27ef6dfc8cf1e45bf084030816b02c77dc2a34`. [Open VSX publication](https://github.com/chainlesschain/chainlesschain/actions/runs/39673804362) passed. [JetBrains publication, attempt 2](https://github.com/chainlesschain/chainlesschain/actions/runs/39676899944/attempts/2) passed after one bounded macOS 2024.2 rerun; the original performance failure is retained. JetBrains now reports `approve=true`, `listed=true`, `hidden=false`. Both public IDE archives were downloaded and their embedded version and CLI pairing checked. [Public readback evidence](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release112-public/publication.json).

Plugin **0.4.172** is the current public release. It recommends `chainlesschain@0.166.112`. The immutable `ide-jetbrains-v0.4.172` tag passed the exact-source IDE gates and Marketplace upload; public readback confirms approval and listing. Session Core `0.3.21` was published before the paired CLI; Context/Memory Kernel `0.1.10` is unchanged. Restart the IDE and run Doctor after upgrading. Native task quality and restart acceptance still require separate published-package evidence.

No new model-task retest was run for this release; local Ollama model validation is left to the user after upgrading. Historical cross-version accepted deliveries remain **31/45** (**26/36** ordinary, **5/9** first-run), with **14** unaccepted. This is not a .112 single-round success rate. **NOT_PAID_READY**, **NOT_ADMITTED** and automatic promotion **HOLD** remain. Microsoft VS Code Marketplace remains unpublished; stock VS Code users can install the public Open VSX VSIX. Native product **v5.0.3.140** is a separate release; desktop integration requires matching builds, authorization and native confirmation.

## Previous verified release (.170 / .153 / .108)

<!-- release108-status -->

JetBrains Marketplace plugin **0.4.170** recommends public CLI `0.166.108`. Configure an explicit CLI path when system `cc` is a C compiler.

Checked on 2026-10-21:

npm CLI **0.166.108**: public; exact-source gates and public artifact readback verified; source `e77c7ba85783576ac523dd73bc760bda63d91f3b`; [Actions 1](https://github.com/chainlesschain/chainlesschain/actions/runs/39484583983); [receipt](https://github.com/longfa/chainlesschain/blob/08ffc589ec0f0c7ad5af87eb54c5efcce739a2f9/docs/research/cli/evidence/release108-public/publication.json).

Open VSX **0.37.153**: public; exact-source gates and public artifact readback verified; source `e77c7ba85783576ac523dd73bc760bda63d91f3b`; [Actions 1](https://github.com/chainlesschain/chainlesschain/actions/runs/39486919504); [receipt](https://github.com/longfa/chainlesschain/blob/08ffc589ec0f0c7ad5af87eb54c5efcce739a2f9/docs/research/cli/evidence/release108-public/publication.json).

JetBrains Marketplace **0.4.170**: public; exact-source gates and public artifact readback verified; source `e77c7ba85783576ac523dd73bc760bda63d91f3b`; [Actions 1](https://github.com/chainlesschain/chainlesschain/actions/runs/39486921296/attempts/2); [receipt](https://github.com/longfa/chainlesschain/blob/08ffc589ec0f0c7ad5af87eb54c5efcce739a2f9/docs/research/cli/evidence/release108-public/publication.json).

No new model-task retest was run for this release. Historical `.105/.150/.167` generation and independent acceptance each collected **20/20** records and added **6** passes. Cumulative cross-version accepted deliveries remain **31/45** (**26/36** ordinary, **5/9** first-run), with **14** unaccepted; this is not a .108 single-round success rate. **NOT_PAID_READY**, **NOT_ADMITTED** and automatic promotion **HOLD** remain. Microsoft Marketplace remains unpublished. Native product **v5.0.3.140** is a separate release; desktop integration still requires matching builds, desktop authorization and native confirmation.

<details>
<summary>Public snapshot before .108 (historical)</summary>

Checked on 2026-10-20: npm CLI **0.166.107**, Session Core **0.3.20**, Open VSX **0.37.152** and JetBrains **0.4.169** are public. Both IDEs recommend CLI `.107`. CLI release source is `6775d7a2de`; IDE source is `94429fada4`. Complete release gates and public artifact readback passed. The historical `.105/.150/.167` retest collected **20/20** generation and independent acceptance records and added **6** passes. Cumulative cross-version accepted deliveries are **31/45** (**26/36** ordinary, **5/9** first-run), with **14** unaccepted. This release has no new model task retest; cumulative coverage is not a .107 single-round success rate. Microsoft Marketplace remains unpublished.

The public 0.4.169 release recommends CLI 0.166.107. Restart the IDE and run Doctor after upgrading. Native task and restart acceptance still require published-package retesting.

</details>

[Task notes and fresh-conversation handoff](../../docs/features/ide-task-worklog-user-guide.md) explains automatic Markdown checkpoints and `Continue in new chat`, introduced in `0.4.126`.

[Approval mode confirmation and agent replacement](docs/APPROVAL_MODE_LIFECYCLE.md)
describes requested/effective mode status, stop confirmation, and the limits of
observed process-tree termination in the current development branch.

[Chat draft recovery](docs/CHAT_DRAFT_RECOVERY.md) describes persistent composer
text, attachment snapshots, saved input review, and CLI acceptance receipts in
the current development branch.

**The bridge needs no IDE-specific CLI transport fork** 鈥?this plugin writes
the _same_ lockfile and speaks the _same_ MCP protocol as the VS Code
extension; only `ide` differs (`"jetbrains"`). Feature controls still require
the corresponding exact-gated CLI command, as documented below.

Install the paired CLI with `npm i -g chainlesschain@0.166.132 --registry https://registry.npmjs.org`.
See the [verified publication evidence](https://github.com/longfa/chainlesschain/blob/0d57ebfea919ae941a36a1f11a9ee10964722120/docs/research/cli/evidence/release132-public/publication.json).

## Approval prompts

Use `/normal` to require regular approval prompts. The installed plugin displays its recommended CLI in Doctor.

## Previous candidates and development notes

JetBrains Marketplace has approved and listed **0.4.212**. The files in the public ZIP match the tagged build. [Marketplace download](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1227765) · [Tagged build](https://github.com/longfa/chainlesschain/actions/runs/45309426991)

Install the paired CLI with `npm i -g chainlesschain@0.166.162 --registry https://registry.npmjs.org`. Goal transfer and native Graph features require matching desktop support and explicit native authorization. [CLI publication](https://github.com/longfa/chainlesschain/actions/runs/45306343051)

Candidate `0.4.165` recommends CLI `0.166.103` for persistent Personal Data Hub
projection recovery, consumer retirement, and bounded cleanup of historical
receipts. Its `cc project risk-evaluate --snapshot <file>` and
`cc project task-description-preview --snapshot <file>` commands use explicit
offline source data. Incomplete risk data remains distinct from zero matching
signals; a task-description preview performs no write.

The plugin retains opt-in ordered raw protocol capture, bounded slow-start draft
recovery, strict ChainlessChain command identity during setup and updates, and
live receipt/mode capability reports in Doctor.

Candidate release `0.4.165` pairs with CLI `0.166.103` after the CLI is published
and this IDE commit passes its release gates. The paired CLI freezes unattended
policy and tool limits, checks WebSocket host revisions, and revokes active
shell authority when an official settings rule write starts in the same runtime.
Official scoped permission additions and revocations also latch active shell
revocation before durable writes in the same CLI runtime. Restored rules cannot
revive an old permit, and uncertain persistence remains unavailable.
The paired CLI offers an explicit cooperative Linux authority host for durable
cross-process settings/scoped revocation. It is not enabled by default in IDE
sessions; other platforms and uncooperative external edits remain outside that
guarantee. Attachment file reads now use one bounded open-file snapshot. Settings
environments retain CLI storage roots; malformed and reserved plugin defaults
are rejected while ordinary tool environment values remain available.

Upgrade the CLI to retain the investigation recovery fixes in IDE chat. Issue queries,
artifact downloads, and saved-log inspection count toward its investigation
budget; equivalent GitHub Issue reads across web, CLI, and API share one loop
target. Failed-test assertions, source locations, and suite verdicts survive
colored log extraction, context compaction, process restart, and task-note
handoff. A successful log download retains the failed test inside it. The CLI
also corrects GitHub commands sent to the Git tool and preserves the original
evidence after unrelated command errors.

The paired CLI retains Plan and approval policy revision handling during active
Docker egress commands. The plugin creates its Windows bridge directory and empty lockfile with protected
owner-only ACLs before writing the bearer token, including when an elevated
token would otherwise assign Administrators as the default owner. It retains
the previous release's recovery of configuration reads after Stop and resume,
and bounds optional Skill decision
requests and streamed responses at 256 KiB.
When model usage is missing or malformed, the CLI withholds Skill suggestions
and blocks later decision calls in the same durable session, including after
verified JSONL resume. The CLI also supports
recovery from repeated Git/CI queries and saved-log parsing without resetting
the investigation budget. Evidence survives compaction, and Windows Bash
scripts use stdin to avoid native temporary-path errors. Updated guidance
covers Git arguments, explicit PowerShell selection, and saved JSON BOMs.
The release also retains
signed, offline PM effect evidence, frozen cohort slots, conservative unresolved
denominators, and signed usage totals. Target-environment PM/Pilot outcomes and
complete costs remain unverified. Local Skill decisions remain limited to
durable, single-prompt headless CLI sessions; interactive IDE sessions do not
expose `shadow` or `suggest`, and the plugin stores no decision-model credentials.
It retains verified task-note handoff, stale-edit repair recovery, and bounded
diagnostics for the next repair step.
The bridge remains a bounded CLI client: trust, approval, publication, and
command construction stay in the CLI host. Marketplace upload follows only
after this exact IDE commit passes its gates.

### Retained web discovery and recovery

- **Search before reading.** The paired CLI supports keyword web discovery,
  saved-page keyword search and offline chunk reads, and streamed long-file
  matches with exact positions and focused read cursors.

- **Restore web fetch and recover repeated CI-log requests.** CLI `0.166.34`
  fixes Node 22 hostname lookups, bounds fetch duration, and reports HTTP/network
  failures with retry guidance. The Agent retains useful evidence across compaction
  and offers recovery before stopping persistent repeated downloads.
- Recommend `chainlesschain@0.166.103` for older installations, including when the
  npm lookup is unavailable. Status queries and fresh log evidence remain available.

### Retained task-recovery and governance safeguards

- **Long-running work recovers from non-delivery exploration.** Public CLI
  `0.166.34` counts source inspection separately from implementation progress,
  then preserves task context while directing recovery toward focused edits and
  validation.
- The paired CLI requires exact-commit release checks and public registry
  readback before this plugin release; older installations then receive update
  guidance.

- **Long-document tasks use focused reads and local counting.** CLI `0.166.34`
  reports truncated script output, reuses large output already in context, and
  detects repeated file dumps through code/shell across compaction.

- **Slow foreground commands no longer make the persistent IDE Agent appear
  dead.** CLI `0.166.34` keeps the host lease heartbeat responsive and permits
  the unchanged live owner to recover safely after an event-loop stall.
- If npm lookup is unavailable or stale, the plugin still treats `0.166.103` as
  the recommended upgrade target and shows
  `npm i -g chainlesschain@latest` to users on an older CLI.

- **Evolution Workbench** presents CLI-owned candidate history, evidence and
  diffs, and sends only exact, explicitly confirmed review or rollback argv.
- **Pre-production Evolution setup** lets an operator select a single-file
  development host and ask the CLI to generate/refresh clearly marked local
  TEST credentials. The same dialog rotates that TEST root to the managed
  descriptor/trust root when issued; the plugin never stores either private key.
- **Skill Retrieval** displays the canonical CLI search result with witnessed
  outcome/vector evidence and preserves a visible abstain state for ambiguous
  matches.
- The paired **CLI 0.166.34** adds encrypted tenant-scoped evolution knowledge,
  durable human merge decisions, reviewer-key revocation, and dependency
  settlement. Trust, approval, and publication authority stay in the CLI host;
  the plugin receives bounded projections only.

Plugin **0.4.165** was the previous release that re-certified the read-only
Context Center, canonical Context/Memory projection, and runtime
permission/side-effect evidence while carrying
forward governed automatic ghost-text completion and the Automation Center for
CLI-owned, versioned Automation and Routine projections. It shows preflight and history, then routes
run-now, failed-run retry, pause/resume, disable, delete, and revision-CAS
create/edit operations through exact CLI-issued arguments. Cron, one-shot,
webhook, and GitHub triggers share the same fail-closed surface.

Candidate CLI `0.166.34` routes Graph, Team, distributed-team, Cowork, Scheduler,
and App Server entry points through persisted Graph Kernel cutover authority.
It fences stale writers and takeover/recovery receipts, preserves explicitly
read-only legacy history, and fails closed on retired mutation paths. It also
carries forward the bounded Agent IPC child-process admission, pending
interactions, outbound requests, JSONL frames, stderr diagnostics, and stdin
backpressure. Structured overload responses include retry hints, and all
initialization, heartbeat, disconnect, and late-response paths have finite
cleanup fences.

The recommended CLI pairing is `chainlesschain@0.166.103`. Candidate CLI
`0.166.34` contains the governed Automation/Routine commands, Automation Center
v3 projection, scoped permission and side-effect authority, and shared
permission/budget enforcement. Version `0.4.165` accepts only the exact
v2/schemaVersion 2 or v3/schemaVersion 3 pair; unknown and cross-paired versions
fail closed. With v3 it shows sanitized run incidents and bounded live scheduler
occurrences. Incident retry/cancel and cooperative occurrence pause/resume
appear only when the CLI supplies an exact revision/fence-gated action preview.
The plugin refreshes the projection and rechecks that preview before execution;
it never derives argv from display data or imports scheduler payload, authority,
or checkpoint evidence.

Version `0.4.165` also consumes only strict, CLI-issued multi-agent merge-review
evidence. It displays stable file/hunk choices, persistent conflict explanations,
and exact apply/rollback previews, then refreshes the evidence before executing
the exact argv. It never runs or derives `git merge`, `merge-tree`, or
history-rewriting rollback commands. Candidate CLI `0.166.34` provides the
governed `team merge-review` command and exact evidence contract.

Candidate CLI `0.166.34` contains the audited Artifact access, managed-copy
deletion settlement, orphan recovery, and durable workflow authorities used by
`0.4.165`. The plugin continues to fail closed when an older CLI cannot provide
the exact projection or refreshed action evidence.

Public CLI `0.166.34` supersedes `0.166.18`, whose public npm dependency graph
could report `unknown command 'agent'` because Session Core's structured
evolution-memory export was absent from the immutable `0.3.9` package. The
fixed release publishes `@chainlesschain/session-core@0.3.10` first and proves
`cc agent --capabilities` from a fresh registry install. It also retains the
earlier fix for startup that could incorrectly require an available Docker
sandbox and could select Docker
Desktop's extensionless POSIX shim before `docker.exe`. The fixed release
restores Docker-optional normal startup, resolves native `PATHEXT` executables
first, and preserves fail-closed behavior for explicit sandbox and
managed-policy requests. It also pairs the CLI with
`@chainlesschain/session-core@0.3.10`, including the published
`./runtime-claims` and `./structured-evolution-memory` entry points.

Candidate CLI `0.166.34` also adds lease-bound real-time teammate send/receive/ack and
follow-up tools with durable, retry-safe TeamMailbox v3 receipts. The native
Team Monitor reports only bounded delivery health (retained, pending,
processed, dead-letter, follow-up, recipient, byte, and pressure metadata);
message subjects/bodies and attempt credentials are never retained or rendered.

## Governed ghost-text completion

Press **Alt+\\** for an explicit completion at the caret. Automatic ghost text
is independently opt-in under **Settings 鈫?Tools 鈫?ChainlessChain IDE** and is
off by default to prevent surprise model cost. Once enabled it uses a 650 ms
debounce, platform cancellation, exact-context in-flight dedupe and TTL cache,
bounded local context, independent hourly request/context-character budgets,
and length/line/prose quality fallback. Rolling metrics evaluate a fixed
P50 <= 2 s / P95 <= 5 s visible-latency SLO after 20 samples; results slower
than five seconds fail quiet and do not interrupt editing or the main Agent.

## Automatic awareness (cc 鈮?0.162.39)

With a current `cc` CLI the agent doesn't just _have_ the bridge tools 鈥?it
uses them on its own:

- **Your selection rides along with every prompt** as an ephemeral
  `<ide-context>` block (active file, open tabs, selected text); never written
  into the saved session.
- **Post-edit diagnostics feed back into the loop** 鈥?after the agent edits a
  file, the IDE's fresh errors/warnings are attached to the tool result so the
  model fixes what it just broke in the same run.
- **REPL `@` tab-completion prefers your open tabs.**
- **`@context` expands the live `cc-context-center/v1` projection** with a
  deterministic 4,096-token budget, per-chip source/scope/freshness/range,
  allocation status, and inclusion reason. `@selection`, `@diagnostics`, and
  `@terminal` remain available for focused references.
- **Tools 鈫?ChainlessChain: Context Center** opens the project chip list with
  pin/unpin, remove/restore, refresh, and fixed-budget controls. Preferences
  persist in project state and become the default for `getContextCenter`. The
  list includes VCS change-list hunks, bounded project instruction files, and
  connected MCP resource metadata; it never reads MCP resource bodies
  automatically.

Set `CC_IDE_CONTEXT=0` to turn the automatic sharing off.

## Remote Control network exposure

Tools 鈫?**ChainlessChain: Remote Control** starts direct mode on loopback by
default. Its local-only URI is shown as local pairing details and is not
rendered as a phone QR. To pair another device, open *_Connection settings鈥?_
and configure an E2EE relay, or explicitly choose **Allow LAN (trusted
networks only)**. The LAN choice is off by default, persists application-wide,
and is the only IDE setting that adds `--allow-lan`; direct LAN transport uses
plaintext `ws://` and may require a firewall rule.

## Project memory & REPL steering (cc 鈮?0.162.41)

The bridge injects `CHAINLESSCHAIN_IDE_PORT/TOKEN` into the IDE terminal, so
the CLI's 0.162.41 batch works there with zero plugin changes:

- **Project memory**: `chainlesschain init` inventories the project into a
  `cc.md` that every `chainlesschain agent` run auto-loads (`cc.md` >
  `CLAUDE.md` > `AGENTS.md` + path-scoped `.claude/rules`); inspect the chain
  with `chainlesschain memory files`.
- **REPL steering**: queued input while a turn runs, Esc interrupt,
  `/rewind` + idle double-Esc conversation rewind, `! <cmd>` bash
  passthrough, `# <note>` quick-memorize into cc.md, `/` command TAB
  completion, offline resume recap.
- **Scripted runs**: `chainlesschain agent -p --json-schema <file>` returns
  schema-validated JSON only; `chainlesschain mcp serve` exposes local file
  tools to other MCP clients.

## Configure the LLM (first run)

Tools 鈫?**ChainlessChain: Configure LLM** 鈥?pick a provider (10 presets),
enter model/API key/base URL (defaults prefilled); the wizard writes
`~/.chainlesschain/config.json` via `cc config set` and verifies with
`cc llm test`. One config shared by the CLI, this plugin, and the VS Code
extension; the key never enters IDE settings.

## Architecture

The code is split into two layers:

| Layer         | Package                           | IntelliJ SDK?      | Verified                        |
| ------------- | --------------------------------- | ------------------ | ------------------------------- |
| Protocol core | `com.chainlesschain.ide`          | **No 鈥?pure JDK** | compiled + interop-tested       |
| Editor glue   | `com.chainlesschain.ide.intellij` | Yes                | Gradle test/smoke/package gates |

**Wire contract**: the protocol core implements Agent Protocol v1 as
documented in [`packages/agent-sdk/docs/PROTOCOL.md`](../agent-sdk/docs/PROTOCOL.md)
鈥?the same contract the TypeScript consumers (VS Code extension, web-panel)
get as types from `@chainlesschain/agent-sdk`. Kotlin/Java consumes the
protocol directly; the protocol document, not the SDK, is the compatibility
surface. `AgentChatSession` / `ChatEvents` must track that document.

- **`MiniJson`** 鈥?dependency-free JSON parse/serialize.
- **`McpServer`** 鈥?Streamable-HTTP MCP server (`com.sun.net.httpserver`), the
  same wire protocol the CLI MCP client POSTs (initialize / tools/list /
  tools/call) + bearer auth.
- **`LockfileWriter`** 鈥?writes `~/.chainlesschain/ide/<port>.json` (0600/0700,
  `ide:"jetbrains"`), read by the CLI's Phase-0 discovery.
- **`IdeTools` / `EditorFacade`** 鈥?the editor bridge tools against an editor
  facade; the complete tool-to-feature map is pinned by the generated public
  capability contract below.
- **`intellij.*`** 鈥?`IntellijEditorFacade` (Editor/PSI/Diff APIs),
  `IdeBridgeService` (lifecycle), `IdeBridgeStartup` (postStartupActivity),
  `IdeBridgeTerminalCustomizer` (env injection), `ShowStatusAction`.

## Verification

The protocol core is **not** taken on faith. On a machine with no IntelliJ SDK
(and no Kotlin), it was compiled with `javac --release 17` and driven by the
**real Node CLI MCP client** as a cross-language interop probe:

```bash
# from packages/jetbrains-plugin/
OUT=$(mktemp -d)
javac -encoding UTF-8 --release 17 -d "$OUT" src/main/java/com/chainlesschain/ide/*.java
javac -encoding UTF-8 --release 17 -cp "$OUT" -d "$OUT" src/test/java/com/chainlesschain/ide/InteropSmokeMain.java
java -cp "$OUT" com.chainlesschain.ide.InteropSmokeMain   # prints PORT=/TOKEN=/READY
node interop-smoke.mjs <port> <token>                     # drives it with the CLI client
```

Result: the core interop probe lists and calls its baseline tools (including
`getSelection` and `openDiff`) and rejects an invalid bearer credential. The
full registered capability surface is guarded separately by the generated
manifest below.

## Building the plugin (needs the IntelliJ SDK)

```bash
./gradlew buildPlugin     # downloads the IntelliJ Platform SDK, produces a .zip
./gradlew runIde          # launch a sandbox IDE with the plugin
```

The editor-glue layer (`com.chainlesschain.ide.intellij`) compiles against the
SDK downloaded by Gradle. Repository release gates run the unit/smoke suites,
package the plugin, verify the archive, and run a deterministic production-path
chat/control plus canonical Sessions Workbench journey in stock IntelliJ
2024.2 and 2025.2 across Windows, Linux, and macOS. The gate closes the first
IDE, launches a second process, and verifies persisted artifact/PR recovery.
The same native-host journey edits and saves model settings, reopens the form,
discards unsaved edits, tests the saved connection, and verifies the existing
chat and restarted IDE use the saved text/vision models. Fixture evidence
checks the same conversation switched processes and only one save occurred.
Live-provider and remote-host journeys remain separate release-environment
checks.

## Status

- Protocol core (server/lockfile/tools/JSON): covered by unit and cross-language
  interop tests against the CLI client.
- IntelliJ glue (facade/lifecycle/actions): covered by Gradle build, smoke and
  plugin-package verification gates.
- Stock-IDE chat/control, Workbench lifecycle, and restart recovery are a
  required real-host matrix with immutable evidence. Remote Development,
  Marketplace installation, live-provider, Diff, and Preview journeys are not
  replaced by that deterministic test.

<!-- chainlesschain-public-ide-capabilities:start -->

## Public capability contract (generated)

This summary is pinned to the repository's versioned, secret-free
[`PUBLIC_IDE_CAPABILITY_MANIFEST.generated.json`](../../docs/cli/PUBLIC_IDE_CAPABILITY_MANIFEST.generated.json).
The base IDE/Doctor contract requires `cc >= 0.162.190`; feature-specific sections below may require a newer CLI.

- JetBrains actions: **41** registered entries
- Doctor entries: `chainlesschain.ide.DiagnoseBridge`
- Bridge capability schema: **v1** (20 mapped tools)
- Drift check: `npm run ide:capabilities:check` from the repository root

<details><summary>JetBrains actions</summary>

- `chainlesschain.ide.ShowStatus`
- `chainlesschain.ide.ShowActivity`
- `chainlesschain.ide.OpenDashboard`
- `chainlesschain.review.Snapshot`
- `chainlesschain.team.Monitor`
- `chainlesschain.session.PrStatus`
- `chainlesschain.session.ModelInputs`
- `chainlesschain.bg.Agents`
- `chainlesschain.remote.Control`
- `chainlesschain.sessions.Workbench`
- `chainlesschain.automation.Center`
- `chainlesschain.usage.Show`
- `chainlesschain.artifacts.Browse`
- `chainlesschain.policy.Viewer`
- `chainlesschain.context.Center`
- `chainlesschain.plugins.Manage`
- `chainlesschain.skills.Retrieve`
- `chainlesschain.evolution.Workbench`
- `chainlesschain.evolution.Configure`
- `chainlesschain.worktree.Tasks`
- `chainlesschain.tasks.Status`
- `chainlesschain.chrome.Connector`
- `chainlesschain.workspace.ScanAutoExec`
- `chainlesschain.managedCli.Install`
- `chainlesschain.managedCli.Rollback`
- `chainlesschain.ide.DiagnoseBridge`
- `chainlesschain.ide.ExportDiagnostics`
- `chainlesschain.ide.RestartBridge`
- `chainlesschain.cli.whatsNew`
- `chainlesschain.ide.ConfigureLlm`
- `chainlesschain.ide.ConfigureVisionModel`
- `chainlesschain.chat.newConversation`
- `chainlesschain.chat.reopenClosedConversation`
- `chainlesschain.completion.trigger`
- `chainlesschain.chat.explainSelection`
- `chainlesschain.chat.refactorSelection`
- `chainlesschain.chat.insertFileReference`
- `chainlesschain.memory.init`
- `chainlesschain.memory.files`
- `chainlesschain.preview.start`
- `chainlesschain.preview.stop`

</details>
<!-- chainlesschain-public-ide-capabilities:end -->

### VERIFY01 task capture (operator initiated)

`ConversationView` can observe its real CLI protocol when the IDE JVM is launched with
`-Dchainlesschain.verify01.captureRoot=<absolute existing directory>`. Ordinary launches
do not record protocol. The directory must be outside the task workspace. Each session
writes exclusive `protocol-<generation>.jsonl`; a write failure invalidates the capture
and emits a `capture-error-*` marker where possible. These records can contain task
content and tool results; choose an operator-controlled directory.

The existing `runIdeForUiTests` / `uiSmokeTest` tasks now support a single real task using
these **explicit** system properties on both Gradle invocations:

| Property                     | Value                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- |
| `ui.verify01.captureRoot`    | Fresh existing evidence directory, absolute and outside the task checkout                                |
| `ui.verify01.workspace`      | Prepared frozen task checkout; the launcher does not add `hello.txt`                                     |
| `ui.verify01.home`           | Existing isolated home with the authorized CLI configuration in `.chainlesschain`                        |
| `ui.verify01.sampleId`       | Frozen sample ID, such as `verify-03`                                                                    |
| `ui.verify01.promptFile`     | Absolute UTF-8 file containing the exact frozen prompt                                                   |
| `ui.verify01.deadlineMs`     | Required absolute Unix epoch milliseconds; same deadline across both phases, at most 1200000 ms ahead    |
| `ui.verify01.permissionMode` | Required frozen mode; selected using the normal composer `/auto`, `/normal` or `/bypass` before the task |
| `ui.journey.phase`           | `initial`, then `restart`                                                                                |

Keep the same `-PuiJourneyRunId=<unique-run-id>`, host version, project, home and IDE
sandbox across both phases. Start `runIdeForUiTests`, then run `uiSmokeTest` against its
loopback Robot server. The initial phase uses native composer/tab controls, saves raw
protocol plus the observed UI steps, closes the real child's stdin, and waits for its
actual drained exit. After `restart-state.json` is written and Save All completes,
close/reopen the IDE using the same launch arguments; invoke `uiSmokeTest` with phase
`restart`. The restart phase requires a different IDE process and the same profile,
session, canonical assistant text and rendered text. It never submits another prompt.
An explicit model error preserves only the observed UI prefix in `ui.json`; there is
no fabricated reload or success. Driver failures leave `driver-failure-*.json` and
the completed `action-*.json` observations.

This path uses the configured real CLI and may incur provider charges when deliberately
run. It does not select an account, approve a task budget, authenticate a public install,
or execute the separately reviewed setup/check. The packaged plugin installed by the
Gradle sandbox is a local artifact, not proof of a Marketplace installation. The outer
operator still must bind host/package/source identity, run setup/check, scan full diffs,
enforce the task-wide deadline across both phases, and generate the capture manifest for
`verify01-host-import.mjs`. Compilation and deterministic core tests do not constitute a
real GUI/provider or formal 36+9 result.

For a **keyless engineering diagnostic** on Windows, Linux or macOS, use:

```sh
node scripts/verify01-diagnostic.mjs --ide-version 2024.2 --artifact-dir build/reports/verify01-new-attempt
```

Use JDK 21 and Node >=22.12.0; on headless Linux prefix the command with
`xvfb-run --auto-servernum --server-args="-screen 0 1920x1080x24"`. The runner
builds/installs the local plugin, creates an isolated fixture CLI and canonical store,
then opens the real IDE twice with the same profile. Preparation has a 30-minute bound;
both task phases share a 12-minute deadline. It refuses an occupied Robot port or an
existing artifact directory, records failures, and waits for owned process cleanup.
`CC_JETBRAINS_GRADLE_EXECUTABLE` and `CC_JETBRAINS_IDE_LOCAL_PATH` can select an
existing Gradle/IDE installation. IDE profiles remain in the reported temporary
location; the archive contains capture files and logs, excluding profile sockets.

The repository's `VERIFY01 Host Diagnostics` workflow drives this entry and the VS Code
equivalent on Linux, Windows and macOS with Node 22.12.0. Its results are deterministic
host-driver diagnostics, with `formalSample:false` and `providerAssessed:false`.
They do not change the frozen model/first-install samples or prove a public installation.
