# VERIFY01 首稿失败的 22 题复测与产品修复

2026-12-22 启动，统计截至 2026-12-23 05:18（北京时间）。当前记录按已取得的独立验收结算。

**首稿 6/22（27.3%），累计 21/22（95.5%）。** 选取的是上次完整 36+9 首稿失败的 22 题。上次该子集首稿为 0/22，三修后累计 20/22。上次全组首稿 23/45，累计 43/45。其余 23 题本次没有重新生成，不能据此估算新版本完整 45 题的成绩。

真实交付由 [038279ad94 构建](https://github.com/longfa/chainlesschain/actions/runs/51069929503)，[冻结清单](../../../cli/verify01-package-sets/2026-12-22-lk-candidate196-recovery-038279a.json)随 `88e5d7252c` 提交。CLI 0.166.196、VS Code 0.37.232 和 JetBrains 0.4.246 均为未发布候选，与之前同版本号的公开包按摘要区分。沿用修订 25 和冻结项目 `880aa659c9`，LK 聚合平台 `gpt-6.2-sol`，使用提供方上下文，每稿最多 72 次物理请求、每请求最多输出 10,240 token。每次修正都必须以上一稿独立验收中可归责的失败为依据，沿用原入口，最多三次，通过即停止。

这次实测覆盖[前一批修复](../codex-claude-20261222/cli-recovery-fixes.md)。在实测期间新发现并修复的文件工具、审批中断、预检时机和数值差异问题，另见[复现、修复与工程回放](./cli-tool-fixes.md)。当前成绩不包含这些后续改动。

## 每轮实际判定

| 阶段 |       上次同组 |          本次 | 计划 | 未判定 | 外部中断次数 | 累计通过/已判定 | 模型请求 | 失败稿用满 72 次 |
| ---- | -------------: | ------------: | ---: | -----: | -----------: | --------------: | -------: | ---------------: |
| 首稿 |   0/22（0.0%） | 6/22（27.3%） |   22 |      0 |           12 |            6/22 |     1027 |             5/16 |
| 一修 | 12/21（57.1%） | 7/16（43.8%） |   16 |      0 |            8 |           13/22 |      746 |              5/9 |
| 二修 |   6/9（66.7%） |  6/9（66.7%） |    9 |      0 |            1 |           19/22 |      492 |              0/3 |
| 三修 |   2/3（66.7%） |  2/3（66.7%） |    3 |      0 |            0 |           21/22 |      148 |              0/1 |

上次 `verify-21` 一修未决，上一轮记录仍为失败，没有进入二修。两次复测每轮实际需要修正的题目不同。只有对同一批样本的累计结果和逐题转变才可直接对照，各轮条件通过率受进入该轮的题目影响。

## 是否提高轮次

首稿失败 16 份，达到 72 次上限的是 5 份，分别为 `first-run-darwin-vscode`、`first-run-linux-cli`、`verify-04`、`verify-06`、`verify-18`。其余 11 份失败时还有请求余额。物理请求包括提供方重试，达到上限也不能证明增加请求就能通过。

建议保留三次修正和当前上限，先看修复后错误反馈是否赶得上可编辑的请求。若仍出现“最后才拿到可操作的错误，已无法编辑”，可在另行获准的对照实验中只针对这组任务提高请求预算，同时比较通过率、请求成本和用时。对未用满就结束的任务，优先核对接口、夹具与断言是否真正覆盖了题意。

## 逐题结果

单元格中数字为物理请求次数。待判定稿及外部中断不计分。上次首稿均未通过。

| 样本                        | 平台与入口         | 上次通过阶段 | 首稿                 | 一修                 | 二修                 | 三修                 | 上次总请求 | 本次总请求 |
| --------------------------- | ------------------ | ------------ | -------------------- | -------------------- | -------------------- | -------------------- | ---------: | ---------: |
| `first-run-darwin-vscode`   | darwin / vscode    | 未通过       | 失败 72              | 失败 72（linux替代） | 失败 71（linux替代） | 失败 71（linux替代） |        162 |        286 |
| `first-run-linux-cli`       | linux / cli        | 一修         | 失败 72              | 失败 72              | 失败 71              | 通过 71              |         90 |        286 |
| `first-run-win32-cli`       | win32 / cli        | 一修         | 失败 47              | 通过 6               | —                    | —                    |         30 |         53 |
| `first-run-win32-jetbrains` | win32 / jetbrains  | 二修         | 失败 58              | 失败 72              | 通过 19              | —                    |         40 |        149 |
| `first-run-win32-vscode`    | win32 / vscode     | 一修         | 通过 33              | —                    | —                    | —                    |         19 |         33 |
| `verify-03`                 | win32 / jetbrains  | 二修         | 失败 70              | 失败 72              | 失败 63              | 通过 6               |         76 |        211 |
| `verify-04`                 | linux / cli        | 二修         | 失败 72              | 失败 72              | 通过 59              | —                    |        216 |        203 |
| `verify-06`                 | linux / jetbrains  | 三修         | 失败 72              | 通过 72              | —                    | —                    |        257 |        144 |
| `verify-07`                 | darwin / cli       | 一修         | 通过 16              | —                    | —                    | —                    |         41 |         16 |
| `verify-08`                 | darwin / vscode    | 一修         | 失败 33              | 失败 60（linux替代） | 通过 72（linux替代） | —                    |         82 |        180 |
| `verify-09`                 | darwin / jetbrains | 一修         | 通过 41              | —                    | —                    | —                    |         19 |         41 |
| `verify-10`                 | win32 / cli        | 一修         | 失败 29              | 失败 10              | 通过 11              | —                    |         37 |         50 |
| `verify-11`                 | win32 / vscode     | 二修         | 失败 20              | 通过 7               | —                    | —                    |        116 |         27 |
| `verify-12`                 | win32 / jetbrains  | 一修         | 通过 62              | —                    | —                    | —                    |         18 |         62 |
| `verify-18`                 | darwin / jetbrains | 一修         | 失败 72（win32替代） | 通过 30（win32替代） | —                    | —                    |         62 |        102 |
| `verify-19`                 | win32 / cli        | 一修         | 失败 69              | 失败 8               | 通过 72              | —                    |         81 |        149 |
| `verify-21`                 | win32 / jetbrains  | 未通过       | 失败 39              | 通过 50              | —                    | —                    |         48 |         89 |
| `verify-26`                 | darwin / vscode    | 一修         | 失败 15              | 通过 71（linux替代） | —                    | —                    |         21 |         86 |
| `verify-27`                 | darwin / jetbrains | 二修         | 失败 18              | 通过 60              | —                    | —                    |         39 |         78 |
| `verify-30`                 | win32 / jetbrains  | 一修         | 失败 15              | 失败 12              | 通过 39              | —                    |         38 |         66 |
| `verify-35`                 | darwin / vscode    | 三修         | 通过 30              | —                    | —                    | —                    |         74 |         30 |
| `verify-36`                 | darwin / jetbrains | 二修         | 通过 72（win32替代） | —                    | —                    | —                    |         52 |         72 |

## 原生运行与外部中断

各组均以 `confirm_live=true` 手动派发。没有运行另一整套 36+9。用同一平台及原生入口补跑未启动的样本，每个样本只计一次。运行器和依赖下载失败不消耗候选修正。

本次最后五个已授权的 macOS 中断槽位，用 Windows / Linux 同原生入口替代，每个槽位只计一次。

| 平台与入口                        | 样本                                                                  | GitHub Actions                                                                   |
| --------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| macos / vscode macos-15-intel     | first-run-darwin-vscode、verify-08、verify-26、verify-35              | [51074977400](https://github.com/longfa/chainlesschain/actions/runs/51074977400) |
| windows / jetbrains               | first-run-win32-jetbrains、verify-03、verify-12、verify-21、verify-30 | [51075014119](https://github.com/longfa/chainlesschain/actions/runs/51075014119) |
| linux / cli                       | first-run-linux-cli、verify-04                                        | [51075036842](https://github.com/longfa/chainlesschain/actions/runs/51075036842) |
| macos / jetbrains macos-15-intel  | verify-09、verify-18、verify-27、verify-36                            | [51075070614](https://github.com/longfa/chainlesschain/actions/runs/51075070614) |
| windows / cli                     | first-run-win32-cli、verify-10、verify-19                             | [51075103894](https://github.com/longfa/chainlesschain/actions/runs/51075103894) |
| linux / jetbrains                 | verify-06                                                             | [51075142248](https://github.com/longfa/chainlesschain/actions/runs/51075142248) |
| windows / vscode                  | first-run-win32-vscode、verify-11                                     | [51075166429](https://github.com/longfa/chainlesschain/actions/runs/51075166429) |
| macos / cli macos-15-intel        | verify-07                                                             | [51075204670](https://github.com/longfa/chainlesschain/actions/runs/51075204670) |
| linux / jetbrains                 | verify-06                                                             | [51080164930](https://github.com/longfa/chainlesschain/actions/runs/51080164930) |
| macos / vscode macos-15-intel     | verify-26                                                             | [51093774230](https://github.com/longfa/chainlesschain/actions/runs/51093774230) |
| macos / vscode macos-15-intel     | verify-35                                                             | [51093837212](https://github.com/longfa/chainlesschain/actions/runs/51093837212) |
| macos / vscode macos-15-intel     | first-run-darwin-vscode                                               | [51094447779](https://github.com/longfa/chainlesschain/actions/runs/51094447779) |
| macos / jetbrains macos-15        | verify-18                                                             | [51094687945](https://github.com/longfa/chainlesschain/actions/runs/51094687945) |
| macos / jetbrains macos-15        | verify-36                                                             | [51094755897](https://github.com/longfa/chainlesschain/actions/runs/51094755897) |
| macos / vscode macos-15           | verify-08（从一修继续）                                               | [51100425721](https://github.com/longfa/chainlesschain/actions/runs/51100425721) |
| macos / jetbrains macos-26        | verify-18                                                             | [51101323162](https://github.com/longfa/chainlesschain/actions/runs/51101323162) |
| macos / jetbrains macos-26        | verify-36                                                             | [51101389495](https://github.com/longfa/chainlesschain/actions/runs/51101389495) |
| macos / vscode macos-26           | verify-26（从一修继续）                                               | [51102132989](https://github.com/longfa/chainlesschain/actions/runs/51102132989) |
| macos / jetbrains macos-15-intel  | verify-18                                                             | [51151957782](https://github.com/longfa/chainlesschain/actions/runs/51151957782) |
| macos / jetbrains macos-15-intel  | verify-36                                                             | [51152012790](https://github.com/longfa/chainlesschain/actions/runs/51152012790) |
| macos / vscode macos-15           | first-run-darwin-vscode（从一修继续）                                 | [51152064719](https://github.com/longfa/chainlesschain/actions/runs/51152064719) |
| macos / vscode macos-15-intel     | verify-08（从一修继续）                                               | [51152103005](https://github.com/longfa/chainlesschain/actions/runs/51152103005) |
| macos / vscode macos-15-intel     | verify-26（从一修继续）                                               | [51152159680](https://github.com/longfa/chainlesschain/actions/runs/51152159680) |
| windows / jetbrains（替代 macOS） | verify-18                                                             | [51155805710](https://github.com/longfa/chainlesschain/actions/runs/51155805710) |
| windows / jetbrains（替代 macOS） | verify-36                                                             | [51155834341](https://github.com/longfa/chainlesschain/actions/runs/51155834341) |
| linux / vscode（替代 macOS）      | first-run-darwin-vscode（从一修继续）                                 | [51155887301](https://github.com/longfa/chainlesschain/actions/runs/51155887301) |
| linux / vscode（替代 macOS）      | verify-08（从一修继续）                                               | [51155929414](https://github.com/longfa/chainlesschain/actions/runs/51155929414) |
| linux / vscode（替代 macOS）      | verify-26（从一修继续）                                               | [51155988522](https://github.com/longfa/chainlesschain/actions/runs/51155988522) |
| linux / vscode（替代 macOS）      | first-run-darwin-vscode（从二修继续）                                 | [51161925395](https://github.com/longfa/chainlesschain/actions/runs/51161925395) |
| linux / vscode（替代 macOS）      | verify-08（从二修继续）                                               | [51163529908](https://github.com/longfa/chainlesschain/actions/runs/51163529908) |
| linux / vscode（替代 macOS）      | first-run-darwin-vscode（从三修继续）                                 | [51167226818](https://github.com/longfa/chainlesschain/actions/runs/51167226818) |
| linux / vscode（替代 macOS）      | verify-08（从二修继续）                                               | [51168055058](https://github.com/longfa/chainlesschain/actions/runs/51168055058) |

| 样本及阶段                       | 中断作业                                                                                           | 原因                                  | 单项重试                                                                         |
| -------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------- |
| `verify-06` / 首稿               | [157710196707](https://github.com/longfa/chainlesschain/actions/runs/51075142248/job/157710196707) | Gradle 下载 Maven 依赖收到 HTTP 429   | [51080164930](https://github.com/longfa/chainlesschain/actions/runs/51080164930) |
| `verify-26` / 首稿               | [157705696044](https://github.com/longfa/chainlesschain/actions/runs/51074977400/job/157705696044) | 未分到 macOS 运行器（macos-15-intel） | [51093774230](https://github.com/longfa/chainlesschain/actions/runs/51093774230) |
| `verify-35` / 首稿               | [157705696237](https://github.com/longfa/chainlesschain/actions/runs/51074977400/job/157705696237) | 未分到 macOS 运行器（macos-15-intel） | [51093837212](https://github.com/longfa/chainlesschain/actions/runs/51093837212) |
| `first-run-darwin-vscode` / 首稿 | [157705696327](https://github.com/longfa/chainlesschain/actions/runs/51074977400/job/157705696327) | 未分到 macOS 运行器（macos-15-intel） | [51094447779](https://github.com/longfa/chainlesschain/actions/runs/51094447779) |
| `verify-18` / 首稿               | [157706314751](https://github.com/longfa/chainlesschain/actions/runs/51075070614/job/157706314751) | 未分到 macOS 运行器（macos-15-intel） | [51094687945](https://github.com/longfa/chainlesschain/actions/runs/51094687945) |
| `verify-36` / 首稿               | [157706314541](https://github.com/longfa/chainlesschain/actions/runs/51075070614/job/157706314541) | 未分到 macOS 运行器（macos-15-intel） | [51094755897](https://github.com/longfa/chainlesschain/actions/runs/51094755897) |
| `verify-08` / 一修               | [157772998366](https://github.com/longfa/chainlesschain/actions/runs/51074977400/job/157772998366) | 未分到 macOS 运行器（macos-15-intel） | [51100425721](https://github.com/longfa/chainlesschain/actions/runs/51100425721) |
| `verify-18` / 首稿               | [157774549751](https://github.com/longfa/chainlesschain/actions/runs/51094687945/job/157774549751) | 未分到 macOS 运行器（macos-15）       | [51101323162](https://github.com/longfa/chainlesschain/actions/runs/51101323162) |
| `verify-36` / 首稿               | [157774720835](https://github.com/longfa/chainlesschain/actions/runs/51094755897/job/157774720835) | 未分到 macOS 运行器（macos-15）       | [51101389495](https://github.com/longfa/chainlesschain/actions/runs/51101389495) |
| `verify-26` / 一修               | [157783795809](https://github.com/longfa/chainlesschain/actions/runs/51093774230/job/157783795809) | 未分到 macOS 运行器（macos-15-intel） | [51102132989](https://github.com/longfa/chainlesschain/actions/runs/51102132989) |
| `verify-18` / 首稿               | [157797906936](https://github.com/longfa/chainlesschain/actions/runs/51101323162/job/157797906936) | 未分到 macOS 运行器（macos-26）       | [51151957782](https://github.com/longfa/chainlesschain/actions/runs/51151957782) |
| `verify-36` / 首稿               | [157798616814](https://github.com/longfa/chainlesschain/actions/runs/51101389495/job/157798616814) | 未分到 macOS 运行器（macos-26）       | [51152012790](https://github.com/longfa/chainlesschain/actions/runs/51152012790) |
| `first-run-darwin-vscode` / 一修 | [157795877378](https://github.com/longfa/chainlesschain/actions/runs/51094447779/job/157795877378) | 未分到 macOS 运行器（macos-15-intel） | [51152064719](https://github.com/longfa/chainlesschain/actions/runs/51152064719) |
| `verify-08` / 一修               | [157794661101](https://github.com/longfa/chainlesschain/actions/runs/51100425721/job/157794661101) | 未分到 macOS 运行器（macos-15）       | [51152103005](https://github.com/longfa/chainlesschain/actions/runs/51152103005) |
| `verify-26` / 一修               | [157800498278](https://github.com/longfa/chainlesschain/actions/runs/51102132989/job/157800498278) | 未分到 macOS 运行器（macos-26）       | [51152159680](https://github.com/longfa/chainlesschain/actions/runs/51152159680) |
| `verify-18` / 首稿               | [157975373946](https://github.com/longfa/chainlesschain/actions/runs/51151957782/job/157975373946) | 未获运行器，按授权切换至 win32        | [51155805710](https://github.com/longfa/chainlesschain/actions/runs/51155805710) |
| `verify-36` / 首稿               | [157975603449](https://github.com/longfa/chainlesschain/actions/runs/51152012790/job/157975603449) | 未获运行器，按授权切换至 win32        | [51155834341](https://github.com/longfa/chainlesschain/actions/runs/51155834341) |
| `first-run-darwin-vscode` / 一修 | [157975601929](https://github.com/longfa/chainlesschain/actions/runs/51152064719/job/157975601929) | 未获运行器，按授权切换至 linux        | [51155887301](https://github.com/longfa/chainlesschain/actions/runs/51155887301) |
| `verify-08` / 一修               | [157975816367](https://github.com/longfa/chainlesschain/actions/runs/51152103005/job/157975816367) | 未获运行器，按授权切换至 linux        | [51155929414](https://github.com/longfa/chainlesschain/actions/runs/51155929414) |
| `verify-26` / 一修               | [157976104105](https://github.com/longfa/chainlesschain/actions/runs/51152159680/job/157976104105) | 未获运行器，按授权切换至 linux        | [51155988522](https://github.com/longfa/chainlesschain/actions/runs/51155988522) |

| 提供方中断槽位                                                      | 原交付与独立验收                                                                               | 重试同轮运行                                                                     |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `verify-08` / linux / vscode / 二修，`DIAGNOSTIC_LK_PROVIDER_ERROR` | [17592318280 / 17591084819](https://github.com/longfa/chainlesschain/actions/runs/51163529908) | [51168055058](https://github.com/longfa/chainlesschain/actions/runs/51168055058) |

29 份修正交付中，26 份在首次模型请求中找到了全部绑定反馈消息，另有 3 份确认收到原实现通过的通用通知。累计 2413 次物理请求，4 次没有完整用量。提供方错误按请求统计为 `DIAGNOSTIC_LK_PROVIDER_ERROR` 4 次。同一稿内重试不算候选修正，未获用量的请求保留空值。

在没有固定隔离镜像的宿主上，`image-not-pinned` 表示交付前无法执行本地预检。独立验收仍在 Linux 上执行，未把预检跳过当成通过或失败。

核对[上一组判定](../codex-claude-20261222/verify01-verdicts.json)、[本次交付、验收与前序绑定](./verify01-verdicts.json)、[逐请求用量和错误](./verify01-usage.csv)、[Astra 逐稿分析](./astra-review.md)及[工作区真实模型小测试](./real-model-smoke.json)。在仓库根目录运行以下命令可以离线复算公开记录的分母、请求总数和回执关联。原生工件的 SHA-256、脚本输出与逐次工件核对另行保留，离线复算不执行候选。

```powershell
node docs/research/cli-ide/evidence/verify01-retest-20261222/check-retest.mjs
```
