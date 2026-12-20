# 0.166.194 候选包、验证与发布记录

[实施进展](../../implementation/cli-ide-codex-claude-progress-2026-12-20.md) · [逐项首稿复盘](./first-pass-review.md) · [工程重放](./README.md) · [候选包清单](../../../cli/verify01-package-sets/2026-12-20-lk-candidate194-errata23-v8-three-corrections.json) · [第 23 次题版勘误](../../../cli/verify01-project-revisions/2026-12-19-lk-task-edition-2-errata-23.json)

[三站逐章检查与修订记录](./docs-audit.md) · [发行回执](../../../cli/evidence/release194-public/publication-upload.json)

## 公开发行与上传

发行提交 `f303342f7a` 的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50586538864) 与 [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50586542810) 在 Linux、Windows、macOS 上均通过。核对 13 个已发布子包后，由 [GitHub Actions](https://github.com/chainlesschain/chainlesschain/actions/runs/50594801631) 使用 OIDC 发布 CLI 0.166.194。已从 npm 安装并核验版本，再核对 [Open VSX 0.37.230](https://github.com/chainlesschain/chainlesschain/actions/runs/50596977097) 的公开下载。

[JetBrains 0.4.244 上传成功](https://github.com/chainlesschain/chainlesschain/actions/runs/50596977875/job/156130641418)。此次[桌面版 v5.0.3.148](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.148) 发布接受对应的上传回执。商店审核单独进行，最近核验可下载的组合仍为 JetBrains 0.4.243 与 CLI 0.166.193。桌面版 17 项资产与构建清单一致，移动版仍为 v5.0.3.145。后续主分支的读取续页提示、钱包与技能包修复以及第 25 版勘误均未包含在发行提交中。

## 结论

**45 个槽位现均有独立通过记录。** 原轮计分 44 个，缺交的 Linux CLI 首装在修复包上单独复测，一修通过。另外复测的 12 个原修正样本首稿通过 7 个，三修后累计通过 11 个，`verify-08` 未通过。详见[两组复测的结果、问题与修正](./subset-review.md)。以下保留原轮口径。

已计分样本首稿通过 32/44，第一次修正后为 40/44，第二次修正后为 44/44。未交付的 `first-run-linux-cli` 耗尽了 72 次请求，保留待定。候选包 A 的线上结果与后续两次 CLI 修复的工程重放分别记录。

| 阶段       | 本轮通过 / 计分 | 本轮通过率 | 累计通过 / 计分 | 累计通过率 | 累计待定 | 外部中断次数 | 本轮生成耗时中位数 |
| ---------- | --------------: | ---------: | --------------: | ---------: | -------: | -----------: | -----------------: |
| 首稿       |         32 / 44 |     72.73% |         32 / 44 |     72.73% |        1 |            3 |         612.303 秒 |
| 首次修正   |          8 / 12 |     66.67% |         40 / 44 |     90.91% |        1 |            0 |         600.507 秒 |
| 第二次修正 |           4 / 4 |       100% |         44 / 44 |       100% |        1 |            0 |        997.2575 秒 |
| 第三次修正 |           0 / 0 | 无适用样本 |         44 / 44 |       100% |        1 |            0 |                 无 |

在 44 个已计分任务中，32 个无需修正，8 个修正一次，4 个修正两次。共 16 次，平均每个已计分任务 0.364 次。按任务汇总各次已计分稿件的生成耗时，中位数为 762.8995 秒。只取每个任务最终通过的那次生成，中位数为 564.129 秒。两种口径均不含排队、独立验收和外部中断后的额外等待。维护任务最终通过 36/36，首装任务通过 8/8，另 1 项待定。

### 主工作流与合并结果

[主轮汇总作业](https://github.com/longfa/chainlesschain/actions/runs/50565777962/job/156080291790)以代码 2 结束，GitHub 主工作流为 `failure`。原始报告为 `INSUFFICIENT_EVIDENCE`，首稿 30/42、一修后 38/42、二修后 42/42。原报告缺 `verify-05`，且 `verify-13` 与 Linux CLI 首装未判定。独立归档的两个补跑通过结果仅在本次离线合并中计入。核对[汇总工件 17348079025](https://github.com/longfa/chainlesschain/actions/runs/50565777962/artifacts/17348079025)及其 `results.json` 的 SHA-256 后，主轮 60 份原判、准备和检查摘要均与分项一致。三轮纠错计划按上一稿独立拒收生成，第三轮无符合条件的样本。

共 64 次生成调度、63 份交付阶段记录和 63 份验收记录。计分稿件 60 份，覆盖 44 个任务。2,521 个物理请求中，2,517 次可复算用量，已知输入 65,683,726、输出 653,254，共 66,336,980 个 token。4 次供应商错误的未知用量保留空白，均在原尝试内重试成功。另 2 次供应商输出超限的用量已知，计入用量清单，对应尝试不计入成绩。

[回执与原判摘要](./verify01-verdicts.json)保留每次尝试的平台、入口、工件号、摘要、检查与前稿绑定、请求统计和预检。无交付中断单列 `interrupted`。原汇总保留在 `mainReport`。使用[逐请求用量](./verify01-usage.csv)和[离线复算脚本](./check-verdicts.mjs)核对轮次、去重、修正链和用量。两份精简记录可复算统计，不能替代限期保留的原始 GitHub 工件。未提交模型原文、请求正文或工作区副本。

```powershell
node docs/research/cli-ide/evidence/codex-claude-20261220/check-verdicts.mjs
```

## 验证对象

[构包任务 50563460923](https://github.com/longfa/chainlesschain/actions/runs/50563460923) 使用 [7c7ede68db](https://github.com/longfa/chainlesschain/commit/7c7ede68db2a5985dbb82d2c7a1a81b56119d407)。下载工件 17341415501 后，先核对 GitHub 记录的压缩包 SHA-256 `e63aa32be15d35622e0e21a4515bf5ea774dc4413cfb6d0694805ff0ca9e6bd6`，再核对三份归档的长度与摘要。CLI 内 29 份关键源码与提交内容逐一匹配。以下为验证用预发布包，公开渠道另行核验。

| 组件              |    字节数 | SHA-256                                                            |
| ----------------- | --------: | ------------------------------------------------------------------ |
| CLI 0.166.194     | 9,820,980 | `81f144f0bd4e72129263379e3dd4e7cf355909c5faaa52fa6c8244ff75da3f84` |
| VS Code 0.37.230  |   804,301 | `40547401f1f2ae5c2633d5728798b407585fa424fa8393dd2d178790d644dde7` |
| JetBrains 0.4.244 | 1,650,683 | `441190ae275965ef58fa6d14e5ca44dd71e76f27efbc711766bea30567a808ca` |

## 发布前 36+9 验证

本次授权对应[手动执行 50565777962](https://github.com/longfa/chainlesschain/actions/runs/50565777962)。执行提交 [5a02f7c7ee](https://github.com/longfa/chainlesschain/commit/5a02f7c7ee2608d48d3ee9a5c9e43f280f483b27) 仅新增候选包清单。固定维护对象为 `880aa659c923a313bf682a87a854adaa36b76866`，计划摘要为 `sha256:f11f6b88ea079dbe29ca855fc8b525d9eba98983567027d859bf9857dcaab101`。在 GitHub Actions 中手动选择 `confirm_live=true`、`provider=lk`、`package_set=prerelease`、全部平台和入口，指定上述清单与题版。保留供应商上下文窗口，模型为 `gpt-6.2-sol`。

首轮包含 36 个维护任务和 9 个独立首次安装任务。只有上一稿经独立判定为可归责失败时，才向同一原生入口返回该稿及绑定的检查反馈。最多三轮修正，样本通过即止。中断只计入尝试记录，按原轮次重试。累计成绩取每个槽位最近一次可归责判定，后续中断不会抹去已有结果。候选预检、单元测试和工程重放均单列。

### 首轮独立判定

**通过 32/44，72.73%，另 1 项待定。** 维护任务通过 28/36，首次安装通过 4/8。按入口拆分，CLI 为 11/14、VS Code 为 11/15、JetBrains 为 10/15。按平台拆分，Linux 为 11/14、Windows 为 10/15、macOS 为 11/15。44 项已计分交付的生成耗时中位数为 612.303 秒，按单次任务启动至交付计算，包含本次准备和预检，未包含排队、另一次尝试和独立验收。

12 个候选失败均为 `CANDIDATE_REGRESSION`。以两份 Windows VS Code 稿为例，`verify-02` 将 `windowSource` 误写为 `official-catalog`，冻结实现返回 `official-model-docs`。`first-run-win32-vscode` 引用没有导出的 `MODEL_CONTEXT_WINDOWS`。两份回执的原有基线都是 75/75，候选测试未能在原实现通过。两份原稿分别回到各自的 VS Code 入口修正。

已计分的 44 份首稿中，43 份为支持预检的测试文件，13 份获得绑定最终交付字节的预检结论，覆盖率 30.23%。其中 11 份独立通过，无误拒。两份独立失败的 `verify-04` 和 `verify-06` 均已被预检检出，但最终稿仍未通过。这 13 份全部来自 Linux。不能据此推断其他平台的检出率，也不能把预检告警计为已修复。未检的 31 份中，29 份没有固定镜像、1 份未发起预检、1 份为不支持的交付类型。

### 首稿失败复核

下表保留原始样本，按题版 23 对照维护提交 `880aa659c9`。同题首装和维护任务分别验收，本次没有据此改题。表中行号指交付文件。

| 样本                                     | 可复核的差异                                                                                                                           |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-02`、`first-run-win32-vscode`    | 分别为第 29 行断言错误与第 3 行导入错误，见上文。                                                                                      |
| `verify-03`、`first-run-win32-jetbrains` | 普通任务第 62 行把带日期的 Haiku 5.5 当作支持的别名。首装稿使用 `denominator`、`input/output`，冻结实现使用 `tokenDivisor`、`in/out`。 |
| `verify-04`                              | 第 127 行缺少区域参数。相同条件下多次请求还会合并计价。第一次错误反馈在第 32 次请求已经可见，第 71 次请求才再次改稿。                  |
| `verify-06`                              | 第 65 行假定聊天桩只调用一次，实际分解和分派各调用一次。第 22 次后的草稿曾通过预检，后续编辑改变了草稿。                               |
| `first-run-linux-jetbrains`              | 第 81 行期望 `completed`，成功桩缺 `runtimeClaims` 和 `terminalEvidence`，已准入的任务仍可返回 `failed`。另有下述预检问题。            |
| `verify-07`                              | 写入 11 条、页长为 4，第 71 行期望序号 8 至 10，实际是 7 至 10。                                                                       |
| `verify-08`、`first-run-darwin-vscode`   | 普通任务在 JSONL store 上调用了由 `session-transcript-history.js` 导出的函数。首装稿要求未创建的会话读取时报错，冻结实现返回空数组。   |
| `verify-27`、`verify-28`                 | 前者第 61 行深比较遗漏 `kind: "text"`，后者第 72 行用了 `field.enum`，归一化结果为 `field.options`。                                   |

`verify-04` 与 `verify-06` 都在第 71 次请求后修改。最新错误在只允许文字回答的第 72 次送达。两项仍可参加独立拒收后的修正。下文记录提前复查的工程结果，保留原始拒收判定。

### 第一次修正

12 份独立拒收的首稿均由同一平台和入口提交修正版。8/12 通过，4 份仍有断言失败，分别是 `verify-28`、`first-run-win32-vscode`、`first-run-win32-jetbrains`、`first-run-darwin-vscode`。本轮交付生成耗时中位数 600.507 秒。3 份预检与独立验收均通过，另 9 份没有固定镜像。462 次物理请求中 461 次可核对用量。`verify-08` 第 37 次请求在 HTTP 200 下发生供应商错误，原参数第 38 次重试后恢复。

### 第二次修正与同题对照

4 份二次修正稿均通过。287 次请求用量齐全，4 份均因未固定镜像而未执行交付前预检。全部 60 份计分稿件中，16 份有同稿预检结论，14 份独立通过、2 份独立失败，未发现误拒。其余 44 份均有未检查原因。样本只覆盖 Linux 上实际发出预检的稿件。

重新核对[题版 23 公开包 0.166.192 的定向记录](../../../cli/evidence/verify01-errata22-preflight-review.md#第-23-版修订)与本轮同题、同入口的三个槽位。旧配对为 VS Code 0.37.228 和 JetBrains 0.4.242。两次均为首稿 2/3，一修 0/1，二修 1/1。每组每个已计分任务平均修正 2/3 次。首稿生成中位数分别为 773.395 秒、627.381 秒。

| 同题槽位                                                                                          | 0.166.192 实际平台、首稿秒数 | 0.166.194 实际平台、首稿秒数 | 两轮首稿结果 |
| ------------------------------------------------------------------------------------------------- | ---------------------------- | ---------------------------- | ------------ |
| [`verify-09`](https://github.com/longfa/chainlesschain/actions/runs/50412342683)                  | Windows JetBrains，988.819   | macOS JetBrains，1,185.657   | 均通过       |
| [`first-run-darwin-jetbrains`](https://github.com/longfa/chainlesschain/actions/runs/50412342686) | Linux JetBrains，528.523     | macOS JetBrains，627.381     | 均通过       |
| [`verify-28`](https://github.com/longfa/chainlesschain/actions/runs/50412342709)                  | Windows CLI，773.395         | Windows CLI，527.451         | 均需二修     |

只有 `verify-28` 同时满足同平台。累计三稿生成分别耗时 1,882.507 秒和 1,815.801 秒。旧组两项使用替代宿主，题量有限，不能由此断言预检缩短了用户等待时间。题版 21 的 45 题也不与本轮合并。

### 首轮触发与归因

45 个槽位在原定平台和原生入口执行，无跨平台替换。首轮共调度 48 次生成，1 次准备宿主时中断，留下 47 份生成记录，其中 44 份有可判稿件。3 次外部中断涉及 2 个槽位。`verify-05` 原轮的[验收作业](https://github.com/longfa/chainlesschain/actions/runs/50565777962/job/156060867296)因没有交付工件而失败，与生成阶段的超时合并记录。

首轮 1,772 次物理请求中，1,769 次用量可逐条验证。未执行预检的 34 次生成尝试都有原因，分别为 29 次未固定镜像、1 次交付类型不支持、4 次未发起预检。后者包含两次供应商超限、一次未写入和一次保存后漏检。

- `verify-05`，Linux / VS Code，首次[准备宿主](https://github.com/longfa/chainlesschain/actions/runs/50565777962/job/156038185183)在解析固定版本时出现 `AggregateError [ETIMEDOUT]`，未进入模型调用。[同槽重试](https://github.com/longfa/chainlesschain/actions/runs/50570106891)独立通过，检查摘要为 `sha256:ad23f45d3a48ffb74245def7beb75da19ddd5c4c1bce607acd8fea3bad5c0d88`。计入首轮一次。
- `verify-29`（Windows / VS Code）、`first-run-darwin-jetbrains`（macOS / JetBrains）、`verify-35`（macOS / VS Code）分别在第 9、10、61 个物理请求收到 `DIAGNOSTIC_LK_PROVIDER_ERROR`。第 10、11、62 个请求逐一与前一个请求的原始及有效参数比对，确认是同一尝试内的重试。三次均已恢复，故障请求的未知用量保留空值。
- `verify-13`，Linux / CLI，[主轮](https://github.com/longfa/chainlesschain/actions/runs/50565777962/job/156034307694)和[第一次重试](https://github.com/longfa/chainlesschain/actions/runs/50569267659)在第 5 个请求收到 `DIAGNOSTIC_LK_OUTPUT_LIMIT_EXCEEDED`。两次 `max_tokens` 都是 10,240，实际输出分别是 10,538 和 11,117。输入分别为 72,728 和 77,824，合计用量分别为 83,266 和 88,941，推理用量已包含在输出中。原始响应 SHA-256 分别为 `d947eaab5e01c7087ed4152141837daff93c4ed7eb463a764b67b4b87fb201f0` 与 `bcfd9dfd07615b87494d6736ee52ee49d0a36945402341f335c58a178b2177db`。两次均未修改占位稿。主轮与第一次重试的独立验收仅准备成功，原判均为 `unresolved`。保留原判，另按交付原件和独立验收包核对后归为外部中断。[第二次重试](https://github.com/longfa/chainlesschain/actions/runs/50571552405)使用原执行提交。本次生成使用 61 次请求，用量齐全，独立判定通过。检查摘要为 `sha256:9f80745b618c7ccf69f0b7a7a85b52a7fce50e57e07ac71e0629a77908e94205`。

### 未交付的 Linux CLI 首装任务

`first-run-linux-cli` 对应维护题 `verify-04`。[原生任务](https://github.com/longfa/chainlesschain/actions/runs/50565777962/job/156032741172)的 72 次物理请求均返回了完整用量。模型发起 112 次读取和 145 次搜索，没有调用任何写入或编辑工具。读取中 98 次成功，14 次被防重复机制暂停。100 次搜索返回了下一页，显式提供偏移量的 12 次均为零。工作区内的 `packages/cli/__tests__/verify-followup-04.test.js` 仍是 27 字节的占位稿。

逐次复核有效请求，目标路径在 72 次请求中都可见。前 71 次均提供 `write_file` 和 `edit_file`，没有写入被拒的记录。第 67 和 71 次都显示保存提醒。第 70 次仍发出 10 次搜索。第 71 次是最后一次可用工具的机会，模型以文字说明仍无法确定 LK 用量返回结构、阶梯价格与缓存输入的计费方式。第 72 次只允许文字收尾。

两份同题轨迹都有 32 次上下文压缩。维护题的读取也被暂停过 23 次，仍在第 31 次请求写入，第 71 次请求编辑，首次修正后独立通过。由此只能确认首装稿在反复检索后没有保存，无法将结果单独归因于压缩或读取保护。

[独立验收](https://github.com/longfa/chainlesschain/actions/runs/50565777962/job/156060865820)只完成了环境准备。[主轮汇总](https://github.com/longfa/chainlesschain/actions/runs/50565777962/artifacts/17348079025)将其归为 `diagnostic_budget / DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED`，原判 `unresolved`。无可判稿件，因此保留待定，不消耗纠错次数，也不按供应商故障重试。

### 根据真实输入修正并离线复核

[修正提交 521ce696a1](https://github.com/chainlesschain/chainlesschain/commit/521ce696a1c360b5ec8fdbb6642eef465b792c37)包含以下两项。首轮任务、原始成绩和后续候选修正仍绑定原构包。

1. [读取保护逻辑](../../../../../packages/cli/src/lib/read-file-loop-guard.js)将上下文恢复与新增覆盖分开计量，搜索结果按文件版本区分。交付任务连续三批复用旧证据后，提醒先保存可核对的部分，保留授权、重读和正常分页。原轨迹中 `first-run-linux-cli` 的暂停点为第 27、38 轮，重放增加提醒的位置为第 16、35、45、59、62 轮。同题 `verify-04` 之前在第 31、71 轮发出写入和编辑调用，暂停点为第 17、57 轮，重放增加提醒的位置为第 10、52、69 轮。两组暂停点均未改变。使用模拟模型验证 CLI 和两款 IDE 的执行入口，5 个测试文件共 367 项通过，Windows 跳过 1 项 Unix FIFO 测试。重放仅验证提醒和保护行为，无法据此推断新模型交付是否通过。
2. [超限证据复核](../../../../../packages/cli/scripts/verify01-lk-output-interruption.mjs)校验同一请求的原始与有效参数、响应字节、用量、交付与验收身份。v1 仅针对 JSON 记录完整、没有已恢复请求、无冲突的宿主故障、准备通过且尚无可判稿件的情形。旧回执没有新证明时保留原算法。以 `verify-13` 两次中断的真实回执重放，主轮与第一次重试的证明绑定摘要分别为 `sha256:4ea058ff3763c7661dffd73e410029bc853187703400fddf0e513cf84f5fc59c` 和 `sha256:a4809244df4c38156cf0552d68c6f584c47e07f9956c0784260c1d424147018f`。检查器、修正规划、报告和代理等 404 项关联测试通过。

复核提醒时，在目录下保留两份交付工件的原始目录名，运行[离线重放脚本](./replay-delivery-guard.mjs)。脚本先后核对事件流与各 72 份有效请求的组合摘要，只打印摘要统计。原始请求、模型输出与工作区文件不提交到版本库。

```powershell
node docs/research/cli-ide/evidence/codex-claude-20261220/replay-delivery-guard.mjs <交付工件解压目录>
```

### 首次保存后的预检

`first-run-linux-jetbrains` 的[原始交付](https://github.com/longfa/chainlesschain/actions/runs/50565777962)在第 42 次请求后尝试结束，预期文件仍是占位稿。提醒后第 43 次写入、第 69 次重写、第 71 次编辑，预检最终为 `no-request`。独立验收在原实现上出现 1 条断言失败，检查摘要为 `sha256:b1766c649591d5e3aa3831a19ad67c78dbb30800c936c22c674602ba57f0e39c`。

[修复 5e2cc9298c](https://github.com/longfa/chainlesschain/commit/5e2cc9298c0fa7cff7522452104194c4b5c860ff) 调整了[交付恢复逻辑](../../../../../packages/cli/src/lib/native-delivery-recovery.js)。在 v8 已启用保存稿检查时，未写入提醒仍只能使用一次，但完整文件保存后可发起首次预检。若最后一个工具回合才保存，则在最终文字报告前使用首次检查通道。不能增加请求或重新开放工具。旧版 v7、文件未变、过期回执、最后一轮首次写入、写后立即结束等由 2 个测试文件覆盖，149 项通过。

[重放脚本](./replay-saved-draft.mjs)校验两份原事件流、各次写入的文件摘要和请求顺序。只还原文件并模拟预检通信，不执行草稿或调用模型。以下结果在 CLI、VS Code、JetBrains 三种入口配置下均一致。

- `first-run-linux-jetbrains` 的原包未发起检查。提交 `5e2cc9298c` 在第 43、70、71 次请求后检查相应版本。后续复盘修复把第二次检查提前至第 69 次。三次均由模拟器返回通过，用于检查流程与字节绑定。
- `verify-06` 的第 22 次写入曾通过旧预检。第 67 次编辑产生的版本到第 70 次请求后才送检，第 71 次请求收到第 46 行的错误，只有这一次编辑机会。修复后在第 67 次编辑后就送检，第 68 次收到同一诊断，尚可编辑 4 次。按原轨迹继续，第 71 次写出的另一处错误仍在第 72 次才可见。脚本按文件摘要复用原诊断，不预测模型会如何修改。
- 对启用保存稿预检和物理预算的任务，剩 3 至 5 次请求时首次保存就送检。此前通过的草稿在这段时间被改写，至多提前检查一个新版本。未变稿件不重复检查，保留最后的确认机会。过期结果不能证明后续稿件通过，最终请求始终仅能提交文字。独立验收与候选修正次数不变。

```powershell
node docs/research/cli-ide/evidence/codex-claude-20261220/replay-saved-draft.mjs <交付工件解压目录> <原包的package目录> --baseline
node docs/research/cli-ide/evidence/codex-claude-20261220/replay-saved-draft.mjs <交付工件解压目录> <5e2cc9298c的package目录> --prior
node docs/research/cli-ide/evidence/codex-claude-20261220/replay-saved-draft.mjs <交付工件解压目录> <修正版的package目录>
```

### 修正版安装包

[修正版构包 50571189305](https://github.com/longfa/chainlesschain/actions/runs/50571189305)的工件 17343153796 通过 SHA-256 核验，摘要为 `7c84d90258dcdeef972ea5353e37956cb1a6ddb3009b12d7316da048ede60305`。CLI 归档为 9,821,450 字节，SHA-256 为 `719550d7cc35c1606ba2ff8b22b215af90132bbd6c311719062d81b548e7d3c7`。与首轮包的 1,920 个文件逐一比较，差异只有读取保护模块和两份 Linux 子进程清理程序的构建清单。两个 IDE 的解包内容一致，压缩包本身的哈希不同。

用独立安装目录和 `npm install --ignore-scripts` 安装修正版归档，输出版本 `0.166.194`。真实 Git 工作区只有范围外的 `note.txt` 时，执行 `review --json --paths src/` 得到 `No changes to review.`。从已安装包导入读取保护模块，对两份原始事件重放得到上文相同结果。安装时跳过生命周期脚本，本次检查仅覆盖这些入口。

### 预检修正版安装包

[构包 50578764650](https://github.com/longfa/chainlesschain/actions/runs/50578764650)对应 `5e2cc9298c0fa7cff7522452104194c4b5c860ff`。工件 17347187262 的 SHA-256 为 `0ad0ef4c5fb2d1561622af4012df361ce19a27f927f3b5c294d5ae8454f2e4bd`。CLI 归档共 9,821,601 字节，SHA-256 为 `cc131309130cd6cf19fb652fd191dffb356f103cdcc071c3df2aa6d57865d896`。与前一修正版相比，1,920 份文件只改变了交付恢复模块和两份 Linux 子进程清理程序的构建清单。核对 29 份 CLI 源码与 Git 内容一致。VS Code 的 190 份文件及 JetBrains 递归解包后的 641 份文件均与首轮一致。

单独目录使用 `npm install --offline --ignore-scripts` 安装，回读 `0.166.194`。范围外新文件仍得到 `No changes to review.`。从安装包运行上述保存稿重放，三入口的检查轮次与源码运行相同。安装验证未运行生命周期脚本。这一构包的重放不改变候选 A 的模型交付和独立判定。

## CLI 入口与发布检查

13 个依赖子包的源码与 `v-npm-0-166-193` 一致，实际下载的 13 份 npm 归档均通过 SHA-512 校验。核对了子包版本和下游依赖约束。

[首轮 CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50564024606) 在 Linux、Windows 和 macOS 的 E2E 第 2 分片均命中相同问题。[测试](../../../../../packages/cli/__tests__/e2e/agent-enhancements.test.js)仍只允许 `maybeWarnDeprecatedModel({ model: next })`，新实现同时传递 `provider` 与 `baseUrl`，以区分官方服务和自定义网关。[修正提交 f0292b5a37](https://github.com/chainlesschain/chainlesschain/commit/f0292b5a37d2219aacd153c94f6a618f965815bb) 要求两个模型切换入口都经过携带完整上下文的检查。本地按 E2E 配置重跑 24/24，退役策略单测 21/21。首次本地重跑的子进程 PATH 缺少 Git Bash，补齐后通过。与构包提交相比仅增加清单并更改测试。原提交的[严格沙箱检查](https://github.com/chainlesschain/chainlesschain/actions/runs/50564033388)全部通过。

[读取保护修正 521ce696a1](https://github.com/chainlesschain/chainlesschain/commit/521ce696a1c360b5ec8fdbb6642eef465b792c37) 的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50571239074) 通过 74 项，跳过 1 项。[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/50571245676) 通过 6/6。以该提交运行发布门禁复核，两项工作流均为 `success`。后续改动交付恢复代码，需按新提交重新检查。

## JetBrains 工作台实测

macOS 15 Intel 与 IDEA 2024.2 的[首次实机任务](https://github.com/longfa/chainlesschain/actions/runs/50563434626/job/156022664493)未满足 `needs_input` 可见性 P95 小于 2,000 毫秒的要求。[同一提交复跑](https://github.com/longfa/chainlesschain/actions/runs/50563434626/job/156041538668)维持原门槛，包含恢复和停止流程，[IDE 整体工作流第二次通过](https://github.com/longfa/chainlesschain/actions/runs/50563434626/attempts/2)。

| 正式采样 | 样本数 |        P50 |      P95 | 最大延迟 | 至少 2 秒 |
| -------- | -----: | ---------: | -------: | -------: | --------: |
| 首次     |    100 | 1,623.5 ms | 2,611 ms | 4,282 ms |        20 |
| 复跑     |    100 |   922.5 ms | 1,177 ms | 1,349 ms |         0 |

工件 17343236228 和 17344452383 来自不同的 runner，使用同一系统镜像。两轮插件解包后 641 个文件逐字节一致。每次操作启动三个独立进程，从启动到夹具登记命令的区间合计均值由 1,210.5 毫秒降至 568.6 毫秒。该区间还包含系统调度、Node 加载和夹具读写。结果显示宿主延迟存在波动，复跑通过不能证明已消除风险。保留动作前的授权复查与执行后的状态重读。

## Windows 本机隔离重放的限制

[隔离探针](../../implementation/cli-ide-codex-claude-progress-2026-12-20.md)在 Docker Desktop 28.4.0 通过，只证明了运行环境。额外使用 `first-run-linux-jetbrains` 的交付记录做离线工程复核，冻结归档 SHA-256 为 `c540ab5251be4782101d83b6cd8965b15b1e1f4193f1662ddcedaef0407d0271`，与交付记录一致。使用相同的 `node:22.12.0-bookworm` 本机镜像 ID `sha256:0e910f435308c36ea60b4cfd7b80208044d77a074d16b768a81901ce938a62dc`。

工作区临时目录、系统临时目录及单独的 npm 缓存三次均在 `setup` 报 `locked dependency installation failed`。第三次缓存按冻结锁文件的 SHA-512 核对 2,104 份包内容，仍未在安装阶段取得成功回执。检测发生在复制交付文件前，未在宿主执行模型稿件。此次本机结果为 `unchecked`，不更改独立 Linux 判定。建议先测量 Docker Desktop 文件挂载下的安装与清理耗时，再评估是否在更多机器上启用该路径。

## Windows 桌面回归

首轮 1,689 个文件中 18 个失败。复查时保留失败输入和配置差异，未调整产品超时，也未降低性能阈值。

- Windows 测试环境原有绝对路径 `/tmp` 使安全存储用例相互影响。改为各自创建和清理临时目录，打乱顺序复测 109/109。
- 还原锁定版本的加密 SQLite 原生绑定、ffprobe 以及 ASAR 依赖。SQLite 相关 10 个文件 237/237，打包、原生模块、网络和 Web Shell 等另 6 个文件 57/57。Playwright 需要完整 Chromium 149.0.7827.55，安装后原生下载拦截和弹窗关闭场景通过。
- Excel 与随机端口服务隔离复跑分别为 43/43、22/22。热点分析的旧测试在整个工作仓库执行，Git 子进程触发超时。改用有两次真实提交的临时仓库后，核对两个文件的修改次数为 2、1。另用真实子进程复现 `error.error === error`，修复日志递归后保留 `ETIMEDOUT` 和循环标记，回归 5/5。
- 第二轮只剩性能模拟器的稳定性检查失败。模拟器删除项目时遗留文件，25,000 次创建和删除后仍多出 25,000 个文件。补上按项目清理和保留其他项目文件的断言。用两个 5 秒窗口累加耗时，避免采样列表随吞吐量增长。保留 10 秒负载、15 秒超时、后半段平均耗时低于前半段的 1.5 倍。独立复跑两次均为 16/16。

[桌面修正 cd6954454d](https://github.com/longfa/chainlesschain/commit/cd6954454dc38e575ae3c328b3eb2f1a14d60d47) 对应的第三轮在隔离应用目录中运行。工作目录为 `desktop-app-vue`，Node 22.20.0，Vitest 4.1.10，Electron 39.8.10。命令为 `node ../node_modules/vitest/vitest.mjs run --maxWorkers=4 --reporter=default --silent=passed-only`，另写 JUnit 报告。用时 506.99 秒，1,673 个文件通过、16 个文件跳过，32,856 项测试通过、597 项跳过，0 项失败。各次独立复跑不计入这一总数。
