# CLI 与 IDE 插件改进清单（基于运行 46228995428）

下一版以 `0.166.182` 的 36+9 结果为基线，跟进任务交付完成率、候选测试质量与故障诊断。见 [下一版优化方向](./verify01-lk-public182-20261209/README.md#下一版优化方向)。

分三部分：A. CLI 专属问题；B. IDE 插件（VS Code / JetBrains）专属问题；C. 两端共用的 agent 执行层。

统计口径与失败类型见 [verify01-36-plus-9-failure-analysis.md](./verify01-36-plus-9-failure-analysis.md)。本文件只写证据支持的问题，证据不足的标「待取证」。

2026-11-30 实施审计：以下 A–D 保留原建议及当时的假设；已核实的原因、实现和剩余验收见 E。原轮 23/45 不因本次修改而改变，下面的本地回归也不代表新轮模型实跑成绩。

---

## A. CLI（6/15）

### A.1 逐样本实况

| 宿主   | 样本                 | 阶段判定            | 失败信息                                                                             |
| ------ | -------------------- | ------------------- | ------------------------------------------------------------------------------------ |
| win32  | first-run-win32-cli  | 生成失败            | candidate unchanged from initial workspace: packages/cli/**tests**/verify-01.test.js |
| win32  | verify-10            | 验收失败            | candidate tests did not reject the behavioral mutant                                 |
| win32  | verify-19            | 验收失败            | candidate tests did not reject the behavioral mutant                                 |
| win32  | verify-28            | 验收失败            | candidate or baseline regression failed                                              |
| linux  | first-run-linux-cli  | 验收失败            | candidate or baseline regression failed                                              |
| linux  | verify-04            | 生成失败 + 验收失败 | candidate or baseline regression failed                                              |
| linux  | verify-13            | 验收失败            | candidate tests did not reject the behavioral mutant                                 |
| darwin | first-run-darwin-cli | 验收失败            | test runner did not emit one valid JSON report                                       |
| darwin | verify-07            | 验收失败            | candidate tests did not reject the behavioral mutant                                 |

通过：win32 verify-01；linux verify-22、verify-31；darwin verify-16、verify-25、verify-34。

### A.2 CLI 问题的三个特有成因

**A.2.1 one-shot 方言没有第二次机会，且失败不可续**

`packages/cli/scripts/verify01-native-task-checker.mjs` 的 `assessNativeGeneration` 把 CLI 归为 `dialect: "one-shot"`，并以 `allowSessionEnd: false` 调用 `packages/cli/src/lib/eval/stream-terminal.js` 的 `verifyAgentTerminal`。该文件里 `sessionEnded` 只有在 `allowSessionEnd` 为真时才算数，因此 CLI 的终态判定要求 `result` 事件必须是最后一行、`subtype === "success"`、`is_error === false`、且全程无 `error` 事件。

后果：CLI 一旦提前结束（first-run-win32-cli 只发了 5 次请求、输出 861 token），既不能像 IDE 那样「重启后续跑」，也没有中间态被记录——该样本 `setup` 与 `check` 都是 null，只剩一句 `failure`。

- 改进 1：在 CLI 分支为「模型已结束但 expectedFiles 未变更」增加一次**有界续跑**（同一 session、固定 1 次、计入物理请求数）。判据不变：仍要求候选与初始树不同、仍要过验收。续跑本身要写进 result，不能伪装成一次通过。
- 改进 2：无论是否续跑，都要把「模型调用了哪些工具、最后一轮输出长度」写进 result。现在只能靠 `inputTokens/outputTokens` 反推。

**A.2.2 终端判定对 stdout 噪声零容忍且无失败原因**

`verifyAgentTerminal` 把整段 stdout 逐行 `JSON.parse`，任意一行不是 JSON 就进 `catch`，返回 `terminalVerified: false`、`usage: null`，不保留任何原因。CLI 的 stdout 与依赖日志、进度条、banner 共用一条管道，一次噪声就会把整个样本判成「终态未验证」，与「模型没干活」无法区分。

- 改进 3：把非 JSON 行改为可计数、可留样的容忍项（例如记录前 3 条非 JSON 行的前 80 字符与其字节数），并新增独立的失败码 `stdout-not-ndjson`，与 `no-result-event`、`result-not-last`、`result-is-error` 分开。判据不放松——仍然是「没有合法终态就不通过」，只是把失败原因可分辨。

**A.2.3 first-run 与任务样本共用一条 CLI 路径**

first-run 的三个 CLI 样本 0/3（win32 未写文件、linux 基线回归、darwin runner JSON 无法解析）。`verify01-native-task-campaign.yml` 的首装样本走首次安装 + 一次任务，但 CLI 侧没有「安装后自检」这一步的证据。

- 改进 4：CLI 首装样本增加一条**安装后自检**（只读 `--version` 与 `--help`，不派发模型请求），自检失败时首装直接判失败并输出原因，避免把安装问题和模型问题混在一个 `passed=false` 里。
- 前提：先读 last-run 中 first-run 的 delivery 产物，确认现有流程是否已含该自检；已含则不改。

### A.3 CLI 侧的「待取证」

- verify-04 的生成失败原因未知（需读 delivery protocol），不能判定是预算、崩溃还是提前结束。
- darwin first-run-darwin-cli 的 `test runner did not emit one valid JSON report` 指向验收侧，但也可能由 CLI 安装产物污染测试输出导致；需读 `check.stdout.log` 才能归到 CLI 还是验收器。

---

## B. IDE 插件（VS Code 11/15、JetBrains 6/15）

### B.1 逐样本实况

VS Code：

| 宿主   | 样本                 | 阶段                 | 失败信息                                |
| ------ | -------------------- | -------------------- | --------------------------------------- |
| darwin | 全 5 项              | —                    | 5/5 通过                                |
| linux  | verify-05、verify-32 | 验收                 | candidate or baseline regression failed |
| win32  | verify-11            | 生成                 | candidate or baseline regression failed |
| win32  | verify-29            | 生成（验收单项通过） | 生成终态不可验证                        |

JetBrains：

| 宿主   | 样本                                 | 阶段                 | 失败信息                                             |
| ------ | ------------------------------------ | -------------------- | ---------------------------------------------------- |
| darwin | verify-09、verify-27                 | 验收                 | candidate or baseline regression failed              |
| darwin | verify-36                            | 生成（验收单项通过） | 生成终态不可验证                                     |
| linux  | first-run-linux-jetbrains、verify-06 | 生成 + 验收          | candidate or baseline regression failed              |
| linux  | verify-15                            | 验收                 | acceptance requires executed test cases              |
| linux  | verify-33                            | 生成                 | 20 次请求耗尽，`host.restartRequired: true`          |
| win32  | first-run-win32-jetbrains            | 验收                 | candidate or baseline regression failed              |
| win32  | verify-30                            | 验收                 | candidate tests did not reject the behavioral mutant |

VS Code 通过 11/15，是本轮最好的入口；JetBrains 6/15，是插件侧主要待改对象。

### B.2 IDE 插件特有成因

**B.2.1 JetBrains 的「可重启终态」在预算耗尽时不成立（verify-33）**

证据：verify-33 的 `host.passed=false`、`host.failure="model task failed before a restartable result"`、`host.restartRequired=true`、`brokerStatus.physicalRequestsStarted=20`、`usageCompleteRequests=20`、`terminal.terminalVerified=false`、`totalCostUsd=null`。

`packages/jetbrains-plugin/scripts/verify01-native-task-adapter.mjs` 依赖 `launchLogged / requireSuccess / stopOwned / preserveFailureDuringCleanup` 这套进程工具，IDE 侧只有在拿到可重启结果时才走 restart。20 次请求用满后没有产出可重启结果，restart 分支拿不到输入。

- 改进 5：把「预算将尽」变成一个明确的主动收尾点——在剩余请求 ≤ 2 时由适配器请求一次收尾（写入已完成文件 + 发出 result 事件），并把它作为可重启结果的来源；收尾失败则记录 `budget-exhausted-without-checkpoint`，与现在的笼统文案分开。
- 改进 6：适配器在 restart 之前，把已经写到磁盘的候选文件快照下来并记入 result，使「重启未发生」不等于「没有任何证据」。

**B.2.2 JetBrains 会话结束语义在 Linux 上不稳（verify-15）**

证据：verify-15 生成通过、验收报 `acceptance requires executed test cases`，说明候选文件存在但测试进程没有被收集到用例。IDE 侧走 `persistent-IDE-with-validated-session-end`，`verifyAgentTerminal` 只有 `allowSessionEnd: true` 时才认 `system/end` 事件，且要求 session_id/trace_id/seq/turn 严格连续、`system.end` 恰好一条。

- 改进 7：先取证——读 verify-15 的 `check.stdout.log`/`check.stderr.log`，区分「候选测试为空/被 skip」（模型问题）与「runner 在无显示环境下没收集到用例」（插件/环境问题）。取证前不改代码。
- 若确认是环境：在 JetBrains 的 Linux 运行配置里显式声明 headless 与 JVM 参数，并在适配器中断言这些参数存在。

**B.2.3 Linux 的 JetBrains 两连败可能不是模型问题**

first-run-linux-jetbrains 与 verify-06 同时「生成失败 + 基线回归失败」，而同一任务的 darwin/win32 表现不同（verify-06 只在 linux 失败）。这是**宿主相关**的信号，不是模型随机性。

- 改进 8：先做一次宿主对照取证——读这两项的 delivery protocol 与 IDE 日志，确认是 IDE 启动/索引未完成就派发任务（Linux 上索引更慢），还是真的模型失败。若是前者，适配器需要在派发前等待「索引完成 / dumb mode 结束」信号，而不是固定 sleep。

**B.2.4 VS Code 侧的问题集中在生成期，不在插件交互**

VS Code 11/15，失败 4 项中 2 项是生成失败（verify-11、verify-29），2 项是基线回归（verify-05、verify-32），没有一项是「插件 UI 打不开 / 会话没结束」。且 verify-29 的候选验收单项通过，说明插件把交付物送出来了。

- 改进 9：VS Code 侧本轮不需要改动插件交互逻辑；把 `test/extension-host/driver/verify01.cjs`、`verify01-composer.cjs` 的既有断言保留，作为回归护栏。不要为了「一并优化」去改这条已经跑通的链路。

---

## C. 两端共用执行层（影响 A 与 B 的最大单一因素）

证据：全部 45 个样本的 `model.init.tools` 与 `model.plannedTools` 都只有 6 个文件工具——`read_file`、`search_files`、`list_dir`、`write_file`、`edit_file`、`edit_file_hashed`，且 `assessNativeGeneration` 把 `fileOnlyToolSurface === true` 作为通过的必要条件。

这直接解释了最大的两类失败：

- 5 项 `did not reject the behavioral mutant`：模型无法把实现改坏再跑一遍，只能凭猜测写「反例」。
- 12 项 `candidate or baseline regression failed`：模型无法运行基线，交付前没有任何执行反馈。

**改进 10（收益最大，风险也最大）**：为 native 样本增加一个受控的测试执行能力——例如只允许执行该任务 `acceptance` 中声明的测试命令，在冻结工作区内运行，输出按现有 stderr 脱敏规则限制字节数；同时把 `fileOnlyToolSurface` 的必要条件改为 `fileAndAllowlistedTestCommands`，并要求工具调用留在 `sourceScopePassed` 的检查范围内。

- 需要同步改动：`verify01-native-provider-profile.mjs`（工具面画像）、`verify01-native-task-campaign.mjs`（工具白名单与 prompt）、`verify01-native-task-checker.mjs`（`assessNativeGeneration` 的必要条件）、以及 provider 侧的允许工具集合。
- 不能顺手放松的：`sourceScopePassed`、`unexpectedChanges`、`settled`、`scoped`、候选与初始树不同的判据。
- 若暂不做改进 10，替代方案见步骤 B（变异体契约）：把行为类别写进 prompt，让模型在**无执行反馈**条件下也有明确目标。两者不冲突，可以都做。

---

## D. 优先级与落地顺序

| 优先级 | 项                                        | 涉及文件                                                                                                                          | 验证方式                                                                         |
| ------ | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| P0     | 改进 10 或步骤 B 变异体契约（二选一必做） | `verify01-native-provider-profile.mjs`、`verify01-native-task-campaign.mjs`、`verify01-native-task-checker.mjs` / 新版 tasks.json | 重跑 verify-07、-10、-13、-19、-30，看 `check.mutations` 是否转为型变体被拒      |
| P1     | 改进 5/6 JetBrains 预算收尾               | `packages/jetbrains-plugin/scripts/verify01-native-task-adapter.mjs`                                                              | 重跑 verify-33，期望 `host.restartRequired` 有可重启结果或明确 checkpoint 失败码 |
| P1     | 改进 3 CLI 终端判定可分辨                 | `packages/cli/src/lib/eval/stream-terminal.js`                                                                                    | 单测：合法 NDJSON、夹杂噪声行、多条 result、缺 result 四种输入分别得到不同失败码 |
| P2     | 改进 1 CLI 有界续跑                       | `verify01-native-task-campaign.mjs` + checker                                                                                     | 重跑 first-run-win32-cli，期望续跑运行记录存在且判据不变                         |
| P2     | 改进 7/8 取证（JetBrains linux）          | 产物 only                                                                                                                         | 更新分析文件，不承诺代码改动                                                     |

## E. 实施与验收记录（2026-11-30）

原 delivery 的六个触发样本、产物 ID、协议/摘要/日志 SHA-256 和实际请求数已记录在 [直接取证摘要](./evidence/verify01-cli-ide-original-delivery-2026-11-30.json)。这补齐了首装自检前提、verify-04 终态和 Linux JetBrains 取证；原始失败保持失败。

首版 v2 恢复源码固定为 `4acfaf0f1af0f1adf7dddce88f1c4a7e3e7162d0`。[Actions 候选构建 46417194249](https://github.com/longfa/chainlesschain/actions/runs/46417194249) 已成功；CLI / VS Code / JetBrains 的原始产物及 18 个源码摘要已通过[下载校验](./evidence/verify01-cli-ide-runtime-v2-candidate-validation.json)。此次专用 [package-set](./verify01-package-sets/2026-11-30-lk-cli-ide-runtime-v2-candidate.json) 和 [project revision](./verify01-project-revisions/2026-11-30-lk-cli-ide-runtime-v2.json) 绑定同一源码，保留原 45 个样本分配和验收要求，先独立复测 D 指定的七个触发样本；不与此前 bbed 源码候选或 public167 结果合并计分。

| 项          | 当前实现 / 取证结论                                                                                                                                                                                                                                                                                                                    | 验收边界                                                                                                                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1           | `native-delivery-recovery.js` 在同一个 agent loop 内比对实际文件 digest；模型结束时仍有未变更交付则最多追加一次续跑指令。保留原始任务与会话，消耗同一个 iteration budget 和 broker 物理额度；生成日志记录 `native_delivery_recovery`，checker 独立要求策略握手且续跑不超过一次                                                         | 本地真实文件工具与 headless NDJSON 回归覆盖成功、持续未交付、预算耗尽及越界写入；first-run-win32-cli 原生生成及独立验收通过；本次交付未触发续跑，受控安装包回归另证其有界行为                  |
| 2           | `inspectModelTrace` 新增 `toolCallCounts`、`lastRoundOutput` 和 `recovery`；输出长度由 provider 响应边界的 `model_response_summary` 记录 Unicode 字符数、UTF-8 文本及工具参数字节数；旧日志无该事件则为 null，最终 result 文本另存 `finalResultOutput`                                                                                 | 有噪声与失败终态仍保留可解析的工具和用量证据；不把最终文本长度冒充 token 数或账单                                                                                                              |
| 3           | `parseAgentStream` 跳过并累计非事件行，最多保存 3 条、每条前 80 字符及字节数；`verifyAgentTerminal` 区分 `stdout-not-ndjson`、`no-result-event`、`multiple-result-events`、`result-not-last`、`result-is-error`、`error-event`                                                                                                         | 噪声仍使终态失败，但不再清空合法 usage；Windows 路径归一化和 review 观察不再先抛异常遮蔽终态诊断；原 IDE session/end 身份与序号断言保留                                                        |
| 4           | 原 campaign 安装分支已有 `cli-identity --version`，没有 `--help`。新增首装 CLI 的独立 `selfCheck`，仅执行 `--version`、`--help`，在创建 broker / 派发任务之前判定，失败码 `cli-install-self-check-failed`                                                                                                                              | 本地覆盖两项检查；已回读 artifact 15298620066，原 cli-identity 明确仅有 --version（成功），没有 help 命令，满足先取证的前提                                                                    |
| 5           | 显式启用恢复策略的 CLI / JetBrains runtime 剩余模型轮次 ≤ 2 时主动请求一次收尾；LK broker 剩余物理请求 ≤ 2 时也注入一次收尾并写入 original/effective/dispatch 收据。均不增加额度。适配器在没有合法终态时，把模型轮次耗尽或已核实的物理请求额度耗尽归为 `budget-exhausted-without-checkpoint`；合法终态之后的其他重启故障不改归预算故障 | 本地验证只有一次请求、额度之外请求被拒、耗尽仍失败；verify-33 原生宿主、重启与快照通过，剩余 2 轮时收尾；候选测试断言错误单独保留                                                              |
| 6           | JetBrains 在 initial 阶段清理 IDE、进入 restart 之前，保存 `pre-restart-candidate/` 文件及 digest/字节数到 `host.candidateCheckpoint`；initial 测试失败也尝试保留证据                                                                                                                                                                  | 拒绝路径越界、文件别名、过大文件和凭据内容；失败文件显式记录 `candidate-snapshot-unavailable`，不影响原失败判定                                                                                |
| 7           | verify-15 原收据是 `Cannot find module '../../src/lib/scoped-permission-store.js'`，0 用例；属于候选模块导入失败                                                                                                                                                                                                                       | 原始失败夹具回放继续失败，标为 `TEST_LOAD_FAILED`；没有 headless/JVM 故障证据，不改 JVM 配置                                                                                                   |
| 8           | first-run-linux-jetbrains / verify-06 均为 `error_max_turns`，分别有 21 / 20 次物理请求；验收 baseline 先通过，候选分别失败于异步 mock rejection 期望及错误拒绝码                                                                                                                                                                      | 已回读原 delivery protocol 和 initial IDE/UI 日志，实际记录了模型与文件工具执行，initial UI 测试 BUILD SUCCESSFUL；未发现索引故障的直接证据，不加 sleep 或索引等待                             |
| 9           | VS Code 的 driver/composer 交互断言保留，没有修改插件 UI 逻辑                                                                                                                                                                                                                                                                          | 已有 composer 与 session/end 回归保留在 CI                                                                                                                                                     |
| 10 / 步骤 B | 按 D 的二选一要求采用已实施的行为契约指导：`verify01-lk-followup.mjs` 为 verify-07/10/13/19/30 明确正反对照及全部行为类别，保留六文件工具、全部变异和原 source/scope/settlement 判据                                                                                                                                                   | 本次不增加模型测试执行工具；新执行档与旧轮独立，不合并成绩。verify-07/10、修复后的 verify-13、verify-30 已通过独立验收并拒绝目标变异；verify-19 契约复测已拒绝变异，但生成耗尽轮数，整体仍失败 |

启用恢复策略时，在**新的、已绑定准确软件包版本与证据的** package-set manifest 根节点声明 `"nativeDeliveryRecovery": "native-delivery-recovery-v1"`。现有 public167 manifest 不变：167 公开包没有这个 runtime，不能用本地实现冒充已经发布的能力。campaign 在任何模型请求前检查所选安装包是否包含恢复模块，并在生成后核验 runtime 握手；checker 再核对逐样本策略与 manifest。当前该执行策略限定 LK，VS Code 交互保持原路径。

本地复测命令：

```powershell
node --test packages/cli/test-node/verify01-cli-ide-improvements.node-test.mjs packages/cli/test-node/verify01-ide-terminal.node-test.mjs packages/cli/test-node/verify01-volcengine-task-diagnostic.node-test.mjs packages/cli/test-node/verify01-native-task-campaign.node-test.mjs packages/cli/test-node/verify01-native-task-checker.node-test.mjs packages/cli/test-node/verify01-lk-diagnostic-broker.node-test.mjs packages/cli/test-node/verify01-volcengine-diagnostic-broker.node-test.mjs packages/jetbrains-plugin/scripts/verify01-native-task-adapter.test.mjs packages/cli/test-node/verify01-lk-followup.node-test.mjs packages/cli/test-node/verify01-native-provider-profile.node-test.mjs
# 在 packages/cli 下执行：
node ../../node_modules/vitest/vitest.mjs run __tests__/unit/native-delivery-recovery.test.js __tests__/unit/headless-runner.test.js __tests__/unit/headless-stream.test.js __tests__/unit/agent-core-formal-entry-scope.test.js __tests__/unit/agent-core-exact-file-mutation-tool-schema.test.js --config vitest.config.js
```

首轮 Node 组合 89 项通过。扩展 Vitest 首次被沙箱 `EPERM: realpath 'C:\Users\admin'` 阻断，随后在沙箱外重跑，5 个文件共 250 项全部通过（553.81 秒）；首轮恢复专项 8 项通过。后续补齐实际模型响应长度与物理额度耗尽诊断后，Node 组合为 92 项通过，恢复专项 9 项通过（包括真实核心循环到 persistent IDE NDJSON 的响应尺寸证据）；更新后的五文件兼容性组合共 251 项通过（586.36 秒）。定向 ESLint 和 `git diff --check` 通过，原计划指纹未变。

已提交恢复实现 `d1c0a3e3aa` 并创建 [PR #54](https://github.com/longfa/chainlesschain/pull/54)。2026-11-30 沙箱内 GitHub 查询返回 `401 Unauthorized`；用户提示后改在沙箱外使用现有 keyring 登录，查询和创建 PR 均成功，认证阻断已解除。

剩余外部验收：当前修复提交的 GitHub CLI CI / Strict Sandbox 三平台结果，以及新版包上的 first-run-win32-cli、verify-33 和五项变异触发样本。七个触发样本已按原宿主和入口发起；继续核对精确提交的平台验证，并按照仓库 OIDC 与上游优先规则准备所需软件包。未取得完整收据的验收项保持未完成。

首个 v2 原生结果：Linux CLI `verify-13` 在执行提交 `c2480aeaac` 上生成通过，7 次物理请求均有完整用量，终态及交付范围验证通过；独立 Linux 验收的 15 项基线全部通过，但候选 4 项中 1 项失败，未进入变异阶段。原因是模型把 `fs.Stats` 展开为普通对象，丢失原型上的 `isFile()`，产生 `before.isFile is not a function`。[原始失败与诊断证据](./evidence/verify01-cli-ide-v2-verify13-fixture-failure.json) 保留原候选摘要及两份 Actions 产物身份。本地回放复现原错，仅保留 Stats 原型后候选及基线 19 项通过；这是夹具诊断，不是模型或变异验收通过。夹具构造指导已在执行提交 4014a55117 修复；单项原生复测 46429977543 的 15 项基线及 5 项新候选测试全部通过，两个目标变异均被拒绝，原始收据、交付字节及身份摘要已交叉核验。原失败继续保留，不拼接为新一轮成绩。

Windows 首装 CLI 子样本在运行 46423884356 的独立验收中通过：75 项基线、6 项候选测试均通过，目标变异被拒绝（验收产物 15384688679）。安装后的独立自检收据确认在模型请求为 0 时完成 --version 和 --help。本次模型在交付后正常结束，恢复日志只有策略配置事件；不声称发生过未交付续跑。Windows verify-10 的独立验收也通过：2 项基线、2 项候选测试通过，原状态更新变异被拒绝（产物 15385995244）。这些是子样本结果，不代表共享 workflow 中所有样本通过。

Linux JetBrains verify-33 在运行 46424013359 中实际完成宿主/重启链路：40 次请求均有完整用量，剩余 2 轮时记录 budget-checkpoint-requested；重启前候选快照 3,643 字节，SHA-256 为 5b1afb6a740516a49852f562694baa0f4e676eaba57dd3e2e23f8d75b5510de3，与实际文件及最终候选一致，host.passed=true、restartRequired=true（交付产物 15383791902）。独立验收的 18 项基线通过，候选 4 项中 3 项因错误查找 DOM img 而失败；当前实现使用经过 worker 验证的 canvas 预览。该候选失败保留，未宣称任务全通过，也未改动既有 VS Code 交互。

Windows verify-19 首次独立验收的 21 项基线及 5 项候选测试通过，但未拒绝取消清理变异（产物 15385305416）。候选覆盖的是协议 turn interrupt，遗漏了调用方 AbortSignal 触发的会话清理路径。独立副本诊断中，两个现有调用方取消测试在原源码上通过，关键返回值断言在变异副本上失败；生产源码不变。[原始失败及修复记录](./evidence/verify01-cli-ide-v2-verify19-cancellation-coverage.json) 保留候选身份，指导已明确区分两种取消路径并要求核对实际返回给受阻工具的拒绝值；后续复测及预算问题见下。

macOS CLI verify-07 在运行 46423944320 中完成原生生成与独立验收：40 项基线、2 项候选测试通过，两个游标边界变异均被拒绝（验收产物 15389417395，收据 sha256:07615509ed5db1f2106aa0be4ae92f0fbc076fad1bb327049607af92dd643e12）。Windows JetBrains verify-30 在运行 46423992029 中通过 21 项基线、8 项候选测试及两个累计/帧数和 fallback 像素变异（验收产物 15386935748）。这仍是分样本、分尝试证据，不合并成绩。

verify-19 契约复测 46433042230 的 21 项基线及 10 项候选测试通过，取消变异被拒绝；但第 40 轮仍在调用工具，没有合法终态，整体严格保持失败。[轮数耗尽证据](./evidence/verify01-cli-ide-v2-verify19-turn-budget.json) 分开记录真实模型输出与运行时错误文本。原因是已有临近预算收尾只对 JetBrains 启用；本次将同一有界机制扩展至显式恢复策略下的 CLI，并同步开启原有物理额度收尾，不增加任何轮次或请求额度。真实 headless 回归在修复前以预算错误退出，修复后在原三轮预算内两次请求完成；12 项恢复测试及 181 项 native preflight 通过，忽略收尾的负例仍按原上限失败。新运行时代码必须重新构建不可变 Actions 候选并绑定新源码，再单独重跑 verify-19；旧 v2 包不作为新修复的验证。

发布准备还修复了两项实际 CI 问题：[根 CHANGELOG 与内置数据遗漏](./evidence/release168-changelog-preflight-failure.json) 导致 CLI CI 在矩阵展开前失败；VS Code README 缺少 Current release 标题导致 Marketplace 概览测试失败。已恢复准确的当前公开版本区块，保留候选配对说明，19 项概览测试通过；changelog 四文件 22 项测试及 28 项发布契约测试通过。正式发布仍等待新提交的完整 Actions CLI CI / Strict Sandbox 和 IDE 门禁，未发布 CLI168 或 IDE204/217。

新版候选构建 46441233219 已通过；源码 f85983da701ddf8f117c5e9604ef999c9462b8e1 的 CLI168 / VS Code204 / JetBrains217 原始字节及 18 项源码摘要已核验。新 [v3 候选证明](https://github.com/longfa/chainlesschain/blob/fe1a457a8da4c9bfba612e698a158c0fcd47c11d/docs/research/cli/evidence/verify01-cli-ide-runtime-v3-candidate-validation.json) 及清单绑定在独立证据执行提交 fe1a457a8da4c9bfba612e698a158c0fcd47c11d，包与工作流源码没有额外修改。Windows CLI verify19 已按原 40 轮/48 请求上限发起单独复测 46445024351，结果待核验。

CLI CI 46441014864 的 changelog 检查通过后，源码出口审计发现 3 项旧摘要，阻断主矩阵展开。已定位各自最后准确审核版本，逐项核对 agentLoop 有界续跑、campaign 的显式恢复与首装自检，以及 broker 收尾提示在原请求槽及 token 预留中的处理；仅更新既有 MODEL_REQUEST 分类的三个摘要与理由，保留所有出口扫描、拒绝与额度规则。[审计失败与复验记录](./evidence/release168-egress-source-review-failure.json) 保留原始 3 项 STALE；同一命令修复后覆盖 88 个候选、0 项未分类、0 个解析错误，20 项审计回归通过，paidReady/runtimeCoverageVerified 仍为 false。本次清单修正不改变已绑定 v3 候选的可执行代码或在途原生复测身份；正式发布仍要求随后准确发行提交的新完整 Actions 门禁。
