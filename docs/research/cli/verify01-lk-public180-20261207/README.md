# CLI 0.166.180 与 IDE 插件的 VERIFY01 36+9

本轮实测 npm CLI `0.166.180`、Open VSX `0.37.216` 和 JetBrains Marketplace `0.4.230`，使用 LK `gpt-6.2-sol`。冻结项目为 `a4ad6c7274bcb2e52260e0808785e1ea71c616af`。每项最多 40 个模型轮次、48 次物理请求，每次输出上限 10,240 token，上下文遵循服务商限制。[正式版和下载校验](../evidence/release180-public/publication.json) · [包版本清单](../verify01-package-sets/2026-12-07-lk-public180.json)

| 样本         | 成功生成 |   通过独立验收 |
| ------------ | -------: | -------------: |
| 全部         |    43/45 | 30/45（66.7%） |
| 普通任务     |    34/36 | 24/36（66.7%） |
| 独立首次运行 |      9/9 |   6/9（66.7%） |

| 实际平台 | CLI | VS Code | JetBrains |
| -------- | --: | ------: | --------: |
| Linux    | 5/5 |     3/5 |       3/5 |
| Windows  | 3/5 |     3/5 |       3/5 |
| macOS    | 5/5 |     2/5 |       3/5 |

原工作流交付了 31 项，21 项通过独立验收。剩余 14 项在 macOS ARM runner 上未获分配，随后在 macOS Intel 按原任务逐项执行。一个 macOS 样本使用原 ARM runner。每项使用相同的正式版、冻结项目和验收规则。汇总只采用各样本首次实际执行的结果。[原工作流验收](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16063775882) · [47824781164](https://github.com/longfa/chainlesschain/actions/runs/47824781164) · [47825488927](https://github.com/longfa/chainlesschain/actions/runs/47825488927) · [47826141356](https://github.com/longfa/chainlesschain/actions/runs/47826141356) · [47826150154](https://github.com/longfa/chainlesschain/actions/runs/47826150154) · [47826158385](https://github.com/longfa/chainlesschain/actions/runs/47826158385)

上轮正式版总计 4/45，通过一致平台和入口比较的 31 项中，本轮通过 21 项，上轮通过 3 项。上轮有 14 项 macOS 计划样本在 Windows 补测，两轮同时调整了 CLI 版本和上下文策略。[上轮证据](../verify01-lk-public179-20261207/results.json) · [逐项结果](results.json)

归档 1712 次物理请求的计量记录，1712 次有完整的 token 用量。单次最高 36,645 token，样本为 `verify-19`。服务商错误 0 次。[逐请求计量与状态](metered-requests.jsonl)

## 未通过的样本

| 样本                       | 实际平台与入口   | 独立验收发现                                                | 证据                                                                                            |
| -------------------------- | ---------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| verify-03                  | win32-jetbrains  | 将目录已有的 Claude 5.5 当成未知型号                        | [交付](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16060086196) |
| verify-05                  | linux-vscode     | 缺少混合目标和 CLI-only 的分发断言                          | [交付](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16060750756) |
| verify-06                  | linux-jetbrains  | 用尽 40 轮，最后一轮写出候选，协议结果未结算                | [交付](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16061531440) |
| verify-08                  | darwin-vscode    | 候选断言未识别行为变体                                      | [交付](https://github.com/longfa/chainlesschain/actions/runs/47826150154/artifacts/16063563544) |
| verify-09                  | darwin-jetbrains | 正控已裁剪共享历史，后续断言仍使用旧的源消息数量            | [交付](https://github.com/longfa/chainlesschain/actions/runs/47826158385/artifacts/16065711325) |
| verify-10                  | win32-cli        | 候选漏传创建选项，初始会话未写入存储                        | [交付](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16059371181) |
| verify-11                  | win32-vscode     | 会话归属用例未识别一个行为变体                              | [交付](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16059856155) |
| verify-14                  | linux-vscode     | 候选预期坏图之后仍读取第三张，批次 API 遇首错即终止         | [交付](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16059664406) |
| verify-28                  | win32-cli        | 候选使用普通字段名，草稿接口使用序列化字段路径              | [交付](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16058188217) |
| verify-29                  | win32-vscode     | 候选把无关 ACK 后的等待状态写成 unconfirmed                 | [交付](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16058393728) |
| verify-33                  | linux-jetbrains  | 用尽 40 轮，测试未驱动宿主校验和 Webview 预览完成           | [交付](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16060789811) |
| verify-35                  | darwin-vscode    | 候选比较恢复结果的对象引用，实际返回包含路由信息的新对象    | [交付](https://github.com/longfa/chainlesschain/actions/runs/47826150154/artifacts/16064930527) |
| first-run-win32-jetbrains  | win32-jetbrains  | 未知 GPT-5 小版本命中旧费率，已在候选版修复                 | [交付](https://github.com/longfa/chainlesschain/actions/runs/47813962840/artifacts/16060446563) |
| first-run-darwin-vscode    | darwin-vscode    | 候选断言未识别行为变体                                      | [交付](https://github.com/longfa/chainlesschain/actions/runs/47826150154/artifacts/16063361759) |
| first-run-darwin-jetbrains | darwin-jetbrains | 摘要断言漏掉 sha256: 前缀，另一个用例修改内容后仍保留旧摘要 | [交付](https://github.com/longfa/chainlesschain/actions/runs/47826158385/artifacts/16066487321) |

## 问题复跑

- `first-run-win32-jetbrains` 的 GPT-5 计价用例从 4/5 复跑到 5/5。已根据官方价目显式匹配已知版本，并为未知数字版本保留 unpriced 结果。[OpenAI API 价目](https://developers.openai.com/api/docs/pricing) · [复跑记录](engineering-checks.json)
- `verify-03`、`verify-10`、`verify-28` 和 `verify-35` 在修正候选测试的数据或前提后分别通过 5/5、1/1、6/6 和 15/15。这些复跑单独记录，正式样本表保留原始验收分数。[复跑记录](engineering-checks.json)
- `verify-29` 按接口分别断言无关 ACK 后仍待确认、缺少 ACK 后无法确认，隔离复跑从 2/4 提高到 4/4。[复跑记录](engineering-checks.json)
- `verify-14` 按 CLI 的整批拒绝规则断言坏图位置，再用独立批次验证有效图，隔离复跑从 2/3 提高到 3/3。[复跑记录](engineering-checks.json)
- JetBrains 的两个 `verify-09` 样本原候选均为 0/1。给正反对照各用独立历史实例后，普通样本复跑通过。首次运行样本需要同时修正摘要格式和外层校验断言，隔离复跑通过。[复跑记录](engineering-checks.json)
- `verify-06` 和 `verify-33` 各发出 40 次 HTTP 200 请求，均用尽模型轮次。下一版预检更早运行，给候选修改与真实协议收尾留出时间。两款 IDE 的状态提示补充了 CLI 确认的审批策略。
