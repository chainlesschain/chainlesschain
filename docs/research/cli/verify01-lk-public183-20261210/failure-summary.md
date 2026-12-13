# VERIFY01 36+9 失败小结

CLI `0.166.183`、Open VSX `0.37.219`、JetBrains `0.4.233` 共 45 项有独立验收记录。端到端 **26/45** 通过，19 项未通过。9 项生成阶段未通过，另外 10 项生成通过后未通过独立验收。 [逐项记录](results.json) · [工作流与包清单](README.md)

| 主要阶段                 | 数量 | 证据                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------ | ---: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LK 响应超时、用量未确认  |    3 | `verify-01`、`verify-10`、`verify-19` 分别在第 1、2、46 次请求超时。前面的成功请求仍保有各自用量。 [verify-01](https://github.com/longfa/chainlesschain/actions/runs/48481173036/artifacts/16370009455) · [verify-10](https://github.com/longfa/chainlesschain/actions/runs/48481173036/artifacts/16369814090) · [verify-19](https://github.com/longfa/chainlesschain/actions/runs/48481173036/artifacts/16372250747) |
| LK 上游响应流报错        |    4 | `verify-05`、`verify-20`、Windows 和 Linux 的 VS Code 首次运行。Linux 两项均收到 HTTP 200，但响应流明确报告 `upstream_error`，失败请求无用量。 [verify-05](https://github.com/longfa/chainlesschain/actions/runs/48482474000/artifacts/16373190760) · [Linux VS Code 首次运行](https://github.com/longfa/chainlesschain/actions/runs/48482474000/artifacts/16372243433)                                               |
| JetBrains 宿主准备       |    1 | Linux JetBrains 首次运行在 Gradle 类路径下载重试后仍收到 HTTP 429，发出 0 次模型请求。 [交付记录](https://github.com/longfa/chainlesschain/actions/runs/48482479435/artifacts/16373781222)                                                                                                                                                                                                                            |
| 生成终态耗尽轮次         |    1 | `verify-23` 的候选通过了独立验收，生成在 60 轮结束时仍为 `error_max_turns`。 [独立验收](https://github.com/longfa/chainlesschain/actions/runs/48482474000/artifacts/16372999040)                                                                                                                                                                                                                                      |
| 候选断言无法识别行为变化 |    3 | `verify-16`、`verify-35`、原定 macOS 的 JetBrains 首次运行未用有效断言拒绝行为对照。 [verify-16 验收](https://github.com/longfa/chainlesschain/actions/runs/48481182237/artifacts/16373496997)                                                                                                                                                                                                                        |
| 候选正向运行失败         |    7 | `verify-03`、`verify-06` 调用了未导出的函数。其余样本涉及历史前缀、延迟恢复、图像尺寸、用量夹具和定价 API。 [测试名、错误及产物编号](results.json)                                                                                                                                                                                                                                                                    |

Linux CLI 首次运行把两笔用量的合计断言为 220。按候选自己给出的记录，第一笔为 130，第二笔为 110。对冻结实现重放得到 240，错误来自候选夹具与断言的口径。 [首次运行验收](https://github.com/longfa/chainlesschain/actions/runs/48485692988/artifacts/16374181038)

## 已复现的进展

- `verify-04` 与 `verify-07` 均在第 59 个模型轮次完成生成，并通过独立验收。`verify-04` 在上一轮曾因 LK 超时停止。 [verify-04](https://github.com/longfa/chainlesschain/actions/runs/48485692988/artifacts/16372738611) · [verify-07](https://github.com/longfa/chainlesschain/actions/runs/48481182237/artifacts/16374346919)
- `verify-15` 上一轮出现反复读取、候选未交付。本轮完成了 23 次实际请求并通过独立验收。 [交付](https://github.com/longfa/chainlesschain/actions/runs/48482479435/artifacts/16374073301) · [验收](https://github.com/longfa/chainlesschain/actions/runs/48482479435/artifacts/16373764637)

诊断代理将上游超时和响应流错误记录为模型请求失败。CLI 0.166.183 的直连超时重试有独立的离线回放覆盖。本轮下一步应优先复核代理保留用量证据时的超时传递、候选对正向夹具的本地校验，以及已落盘候选在到达轮次上限前的终态确认。 [逐请求用量和错误](provider-usage.json) · [上一轮失败小结](../verify01-lk-public182-20261209/failure-summary.md)

## 通过数下降复核

两轮端到端结果为 27/45 和 26/45。34 个样本在两轮使用同一实际平台和入口，其中 9 项从通过变为失败，5 项从失败变为通过，净少 4 项。其余 11 项的通过数从 6 项变为 9 项。 [0.166.183 逐项回执](results.json) · [0.166.182 汇总](../verify01-lk-public182-20261209/README.md)

| 由通过变为失败   | 样本                                                                        | 复核结论                                                                                                                                                                          |
| ---------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LK 请求中断（5） | `verify-01`、`verify-05`、`verify-20`、Windows 和 Linux 的 VS Code 首次运行 | `verify-01` 的响应体超时，其余四项在响应流内收到 `upstream_error`。代理在转发完整响应前已看到这些错误。                                                                           |
| 生成终态（1）    | `verify-23`                                                                 | 第 58 轮提交前后字节相同的编辑，CLI 记录为已写入。第二次预检仍在第 107 行失败，旧 CLI 只保留布尔值。第 60 轮才真正修正候选并通过后续独立验收，生成在最后的工具调用后耗尽轮次。    |
| 候选测试（3）    | `verify-28`、`verify-30`、`verify-35`                                       | `verify-28` 的草稿夹具传了 `questionState`，恢复分支读取 `state`。`verify-30` 在 16 位字段写入 `100000`，夹具在被测入口前报错。`verify-35` 的断言未识别行为对照所改变的返回结果。 |

由失败变为通过的是 `verify-04`、`verify-15`、`verify-26`、`verify-29` 和 `verify-33`。配对使用两版各自的冻结源码、模型响应和生成指导。 [逐项回执](results.json)

## 后续修正

- CLI 对内容相同的 `edit_file` 保持原文件字节，明确报告零处替换。候选预检保留与当前候选摘要匹配的失败位置，供剩余轮次修复。独立验收仍以自己的回执为准。 [verify-23 独立验收](https://github.com/longfa/chainlesschain/actions/runs/48482474000/artifacts/16372999040)
- CLI 直连 LK 在响应尚未交付文本、工具或结算的情况下，让早期 `upstream_error` 与超时共用一次响应重试额度。评测代理的新档位可对尚未交给 CLI 的失败响应重试一次，重试计入 72 次实际请求上限。每次请求分别写回执。错误后收到的供应商用量单独记录为待确认。 [重测包清单](../verify01-package-sets/2026-12-10-lk-public183-recovery.json)
- 本次候选夹具错误用于 v9 生成提示，覆盖导出名、草稿状态字段、容器字段位宽和可识别错误行为的断言。Linux JetBrains 首次运行的 Gradle 配置下载曾返回 HTTP 429，失败发生在模型和插件任务启动前。 [JetBrains 交付](https://github.com/longfa/chainlesschain/actions/runs/48482479435/artifacts/16373781222)

## 定向复测

- 把本轮四份 `upstream_error` 原始响应送入新评测代理，用离线响应模拟恢复。每组保留两次实际请求回执。首个回执保留失败码和错误后报告的 token 数，确认用量保持为空。
- Linux VS Code `verify-05` 使用正式包和新评测代理，21 次模型请求的用量均已确认，生成与独立验收均通过，无重试。 [独立验收](https://github.com/longfa/chainlesschain/actions/runs/48508809635/artifacts/16385825956)
- Windows CLI `verify-01` 使用正式包和新评测代理，23 次模型请求的用量均已确认，生成通过，无重试。候选把未列入目录的模型规划值断言为 `null`，实际返回 `32768`，并带有 `windowSource: "generic-default"`、`windowAssumed: true`。独立验收报告 `CANDIDATE_REGRESSION`，端到端仍未通过。 [独立验收](https://github.com/longfa/chainlesschain/actions/runs/48508311680/artifacts/16385762126)
- 修复提交的未发布 CLI、VS Code 和 JetBrains 包已通过候选构建。下载归档与 GitHub Actions 的 SHA-256 匹配，各包与构建清单的摘要匹配。 [候选包清单](../verify01-package-sets/2026-12-10-lk-public183-fix-candidate.json) · [构建及测试](https://github.com/longfa/chainlesschain/actions/runs/48508311439)
- Linux VS Code `verify-23` 使用修复候选和同一个冻结项目，第 43 轮返回 `success`。43 次请求均有确认用量，无重试。候选通过预检和独立验收。此次预检直接通过，第二次预检反馈分支由离线回归覆盖。 [原生交付](https://github.com/longfa/chainlesschain/actions/runs/48512763881/artifacts/16385933822) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/48512763881/artifacts/16387168720)

以上是三项原样本的定向复测。全量通过数仍引用本轮 45 项原始结果。
