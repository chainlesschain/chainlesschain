# CLI 0.166.181 与 IDE 候选版的 VERIFY01 36+9

本轮使用 Actions 制品验证 CLI `0.166.181`、VS Code `0.37.217` 和 JetBrains `0.4.231`。构建及冻结项目提交为 `e00b8015da71c6ff8365611d05abe6ec5aae93c7`。运行使用 LK `gpt-6.2-sol`，每项最多 40 个模型轮次和 48 次物理请求。输出上限为每次 10,240 token，上下文遵循服务商限制。[候选制品](https://github.com/longfa/chainlesschain/actions/runs/47831745595/artifacts/16065691818) · [版本和来源清单](../verify01-package-sets/2026-12-07-lk-candidate181.json)

| 样本         | 成功生成 |   通过独立验收 |
| ------------ | -------: | -------------: |
| 全部         |    42/45 | 30/45（66.7%） |
| 普通任务     |    35/36 | 27/36（75.0%） |
| 独立首次运行 |      7/9 |   3/9（33.3%） |

[逐项结果](results.json) · [原工作流独立验收](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16078072899) · 补测工作流 [47850053328](https://github.com/longfa/chainlesschain/actions/runs/47850053328) · [47850069086](https://github.com/longfa/chainlesschain/actions/runs/47850069086) · [47850084934](https://github.com/longfa/chainlesschain/actions/runs/47850084934)

原计划在 macOS 运行的 15 项未分配到 runner。CLI 和 VS Code 的 10 项在 Linux 执行，JetBrains 的 5 项在 Windows 执行。补测沿用同一候选包、冻结项目和任务计划，由工作流修订提交 `36468ad571034103e427fe99ae4f0cca9eaf925d` 调度。逐项结果记录了计划平台和实际平台。[工作流修订](https://github.com/longfa/chainlesschain/commit/36468ad571034103e427fe99ae4f0cca9eaf925d)

正式版 `0.166.180` 上轮也通过 30/45。普通任务从 24/36 升至 27/36，独立首次运行从 6/9 降至 3/9。在两轮实际平台和入口相同的 30 项中，候选版通过 21 项，上轮通过 20 项。候选轮次使用包含产品修复的冻结项目和新的测试指导，保留同一任务与独立验收规则。[上轮逐项结果](../verify01-lk-public180-20261207/results.json)

上轮耗尽 40 轮的 `verify-06` 和 `verify-33` 此次均在第 39 次物理请求完成交付。`verify-06` 通过验收。`verify-33` 只覆盖单图发送，缺少多附件累计计量断言，未通过验收。[verify-06](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16076685110) · [verify-33](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16076999780)

归档 1453 次物理请求，其中 1451 次带完整 token 用量。服务商错误 `DIAGNOSTIC_LK_PROVIDER_ERROR` 2 次。[逐请求计量与错误码](metered-requests.jsonl)

15 个未通过样本中，8 项生成的测试漏掉了行为对照，4 项存在夹具或断言问题，3 项受服务商或依赖下载故障影响。隔离复跑保留原样本分数。

## 未通过的样本

| 样本                       | 实际平台与入口  | 验收结果                                | 证据                                                                                            |
| -------------------------- | --------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------- |
| verify-03                  | win32-jetbrains | 候选断言未识别行为变体                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16070325171) |
| verify-08                  | linux-vscode    | 候选断言未识别行为变体                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47850069086/artifacts/16075905897) |
| verify-09                  | win32-jetbrains | 候选断言未识别行为变体                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47850084934/artifacts/16076690951) |
| verify-11                  | win32-vscode    | 候选断言未识别行为变体                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16066274878) |
| verify-25                  | linux-cli       | 候选断言未识别行为变体                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47850053328/artifacts/16075372205) |
| verify-28                  | win32-cli       | 候选断言或基线测试失败                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16068107475) |
| verify-30                  | win32-jetbrains | 服务商错误 DIAGNOSTIC_LK_PROVIDER_ERROR | [交付](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16071585176) |
| verify-33                  | linux-jetbrains | 候选断言未识别行为变体                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16070903745) |
| verify-35                  | linux-vscode    | 候选断言或基线测试失败                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47850069086/artifacts/16074628953) |
| first-run-win32-jetbrains  | win32-jetbrains | 候选断言或基线测试失败                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16068344902) |
| first-run-linux-cli        | linux-cli       | 候选断言未识别行为变体                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16070410830) |
| first-run-linux-vscode     | linux-vscode    | 服务商错误 DIAGNOSTIC_LK_PROVIDER_ERROR | [交付](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16069844144) |
| first-run-linux-jetbrains  | linux-jetbrains | Gradle 下载依赖时收到 HTTP 429          | [交付](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16071870829) |
| first-run-darwin-vscode    | linux-vscode    | 候选断言未识别行为变体                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47850069086/artifacts/16074942697) |
| first-run-darwin-jetbrains | win32-jetbrains | 候选断言未识别行为变体                  | [交付](https://github.com/longfa/chainlesschain/actions/runs/47850084934/artifacts/16077207780) |

## 夹具复核

Astra 复核了 `verify-28`。生成的表单消息缺少实际 VS Code 宿主附加的 `draftFields`。恢复该字段后，同一组断言由 0/4 变为 4/4。官方样本仍保留首次独立验收结果。[验收归档](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16073796211) · [工程复跑记录](engineering-checks.json)

Windows JetBrains 首次运行生成的定价测试假设 `estimateCost()` 返回 `unpriced` 布尔字段。按实际接口核对未知模型的 `matched`、`free`、`rate` 和 `totalCost` 后，原用例从 0/5 变为 5/5。已知型号费率和未知型号无匹配的断言均通过。[验收归档](https://github.com/longfa/chainlesschain/actions/runs/47834434465/artifacts/16074910561)

`verify-25` 在草稿已被移除的行为对照中，由 `fs.stat` 先抛出普通异常。补上草稿存在断言后，原实现仍为 3/3，对照中的两次异常都变为指向草稿丢失的断言失败。[验收归档](https://github.com/longfa/chainlesschain/actions/runs/47850053328/artifacts/16074559412)

`verify-35` 把模型端点的 HTTP 404 用作禁止回退的反控，违反该接口的既有约定。只将反控改为 HTTP 400 后，原有 27 条断言全部通过。[验收归档](https://github.com/longfa/chainlesschain/actions/runs/47850069086/artifacts/16077582185)

## 外部故障后的复跑

以下结果单独记录。上表使用原始 36+9 的独立验收成绩。

- `verify-30` 首次运行第 12 次请求出现 LK 上游流错误。隔离复跑未通过。原版基线 21/21，候选 4/4。行为对照触发普通异常，正向用例没有将该调用包在断言中。[复跑](https://github.com/longfa/chainlesschain/actions/runs/47844578274) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/47844578274/artifacts/16073161639)
- `first-run-linux-vscode` 首次运行第 35 次请求出现 LK 上游流错误。隔离复跑通过。[复跑](https://github.com/longfa/chainlesschain/actions/runs/47844596891) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/47844596891/artifacts/16072842513)
- `first-run-linux-jetbrains` 首次运行Gradle 下载依赖时连续收到 HTTP 429，模型未启动。隔离复跑未通过。原版基线 31/31。候选用例替换了整个分解方法，同时要求其内部模型回调发生，正向用例失败。[复跑](https://github.com/longfa/chainlesschain/actions/runs/47846037435) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/47846037435/artifacts/16073767883)

## 2026-12-09 工程复核

按上表的 15 个失败样本复核了原始交付、隔离复跑和行为对照。原轮成绩仍为 30/45。本次结果来自离线复跑和归档回放，完整 45 样本尚未重新运行。

| 触发样本                                  | 修复和复测结果                                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `verify-03`                               | 补齐已知模型和未列出的 Opus 代际。归档夹具修正后 4/4 通过，定价行为对照检出 1 条断言失败。                                                                                                 |
| `verify-08`、`first-run-darwin-vscode`    | 对同一个分支内容，核对匹配的父会话和另一个确实存在的父会话。当前 `verify-08.test.js` 覆盖两种来源。                                                                                        |
| `verify-09`、`first-run-darwin-jetbrains` | 保持内容和序号一致，单独改变压缩后的逐项来源摘要。归档夹具修正后分别为 4/4 和 2/2，行为对照各检出 1 条断言失败。                                                                           |
| `verify-11`                               | 同一个持久化快照在原会话成功恢复，在另一个会话被拒绝。当前源码两个对照均符合预期。                                                                                                         |
| `verify-25`                               | 正向夹具 3/3 通过。两种草稿丢失场景现在先检查草稿存在，按预期在对应断言失败。                                                                                                              |
| `verify-28`                               | 补齐 VS Code 实际发送的 `draftFields` 后从 0/4 提升到 4/4。迟到快照覆盖新编辑的对照检出 `input` 和 `change` 两个失败。                                                                     |
| `verify-30`                               | LK 第 12 次请求的流错误有本地回放覆盖。完整 APNG 夹具复核累计画布像素和备用画布帧数，基线 3/3，两种归档行为对照分别命中 1 条断言。                                                         |
| `verify-33`                               | 两张附件分别可用、合计恰好 20 MiB 和超出 1 字节的四个对照均符合预期。                                                                                                                      |
| `verify-35`                               | 将终止错误改为 HTTP 400，保留模型不存在时的回退对照。修正夹具 27/27 通过。                                                                                                                 |
| `first-run-win32-jetbrains`               | 按真实定价返回值检查 `matched`、`free`、费率和总价。夹具 5/5，行为对照检出 1 条断言失败。                                                                                                  |
| `first-run-linux-cli`                     | 补充 `aggregateUsage` 到 `priceRollup` 的公开调用回归。相同未缓存输入下，缓存变化使总输入在 272,000 上下分桶，两桶和实际费用均通过校验。                                                   |
| `first-run-linux-vscode`                  | 原始第 35 次请求在 LK 流内失败。归档隔离复跑通过，本地 broker 重放该错误并验证保留错误证据。                                                                                               |
| `first-run-linux-jetbrains`               | 回放三次 Gradle 准备日志，保留 `host_preparation`、`gradle-classpath-http-429` 和最终日志文件，模型请求数为 0。保留真实分解方法后，隔离复跑的候选夹具基线 2/2，行为对照检出 1 条断言失败。 |

后续 provider-context 清单可显式选择 `source-verified-behavioral-controls-v7` 作为 `lkFollowup.promptPolicy`。该策略使用服务商的上下文限制，沿用逐请求 usage 和服务商错误证据。
