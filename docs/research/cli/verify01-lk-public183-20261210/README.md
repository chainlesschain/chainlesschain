# CLI 0.166.183 与 IDE 插件的 VERIFY01 36+9

本轮使用公开 CLI `0.166.183`、Open VSX `0.37.219` 和 JetBrains `0.4.233`。冻结项目为正式发布提交 `b8922b06be1f1aedc864b2da8bba55b0a74f3164`，CLI 评测执行提交为 `2cee770c32d4db77b6063a514c86acae328782b6`，IDE 评测执行提交为 `fc07b826319b572dc86ff83a5857bdaa026b937d`。 [包清单](../verify01-package-sets/2026-12-10-lk-public183.json) · [项目清单](../verify01-project-revisions/2026-12-10-lk-public183.json)

LK `gpt-6.2-sol` 每项最多 60 个模型轮次、72 次实际请求，每次输出上限 10,240 token，上下文遵循供应商限制。候选指导使用 v8，要求已知有效的夹具和可区分正确、错误行为的断言。生成完成后，由独立 Linux 验收执行原始基线和行为对照。

## 验收结果

45 项均有独立验收回执。端到端通过 **26/45（57.8%）**，上一轮合并补跑后为 **27/45（60.0%）**。生成通过 **36/45**，候选独立验收通过 **27/45**。以同一样本、实际平台和入口配对的 34 项比较，通过数从 21 项变为 17 项。 [逐项结果](results.json) · [失败小结](failure-summary.md)

| 样本         | 生成通过 | 候选独立验收通过 | 端到端通过 |
| ------------ | -------: | ---------------: | ---------: |
| 正式任务     |    30/36 |            24/36 |      23/36 |
| 独立首次运行 |      6/9 |              3/9 |        3/9 |
| 合计         |    36/45 |            27/45 |      26/45 |

CLI 端到端通过 9/15，VS Code 通过 9/15，JetBrains 通过 8/15。8 个替代宿主样本全部完成生成，5 项端到端通过。生成和独立验收须同时通过，才计为端到端通过。

保留 1,466 次实际请求的记录，其中 1,459 次返回可核实的用量。7 次超时或响应流错误保留了失败码和空用量。 [逐请求回执](provider-usage.json)

## 执行工作流

| 生成宿主              | 入口      | 样本数 | 工作流                                                                           |
| --------------------- | --------- | -----: | -------------------------------------------------------------------------------- |
| Windows               | CLI       |      5 | [48481173036](https://github.com/longfa/chainlesschain/actions/runs/48481173036) |
| Linux                 | CLI       |      5 | [48481177741](https://github.com/longfa/chainlesschain/actions/runs/48481177741) |
| macOS Intel           | CLI       |      5 | [48481182237](https://github.com/longfa/chainlesschain/actions/runs/48481182237) |
| Windows               | VS Code   |      5 | [48482463220](https://github.com/longfa/chainlesschain/actions/runs/48482463220) |
| Windows               | JetBrains |      5 | [48482468938](https://github.com/longfa/chainlesschain/actions/runs/48482468938) |
| Linux                 | VS Code   |      5 | [48482474000](https://github.com/longfa/chainlesschain/actions/runs/48482474000) |
| Linux                 | JetBrains |      5 | [48482479435](https://github.com/longfa/chainlesschain/actions/runs/48482479435) |
| macOS Intel           | VS Code   |      2 | [48482484884](https://github.com/longfa/chainlesschain/actions/runs/48482484884) |
| Linux（替代 macOS）   | VS Code   |      3 | [48490609493](https://github.com/longfa/chainlesschain/actions/runs/48490609493) |
| Windows（替代 macOS） | JetBrains |      5 | [48489414998](https://github.com/longfa/chainlesschain/actions/runs/48489414998) |

上一轮公开 CLI `0.166.182` 合并补跑后，正式任务通过 24/36，独立首次运行通过 3/9。 [上一轮失败小结](../verify01-lk-public182-20261209/failure-summary.md)

## 评测启动修复

最初两个 Linux 样本 `verify-13` 和 `first-run-linux-cli` 在 `nativePublicPlanningContext` 预检中失败。旧逻辑没有识别 60 轮档位的 `contextPolicy`，共取消 5 个初始工作流。这些工作流没有模型请求、交付或验收回执。修复后以同一公开包重跑。 [首次 Linux 运行](https://github.com/longfa/chainlesschain/actions/runs/48480507282/job/148926971718) · [修复提交](https://github.com/longfa/chainlesschain/commit/2cee770c32d4db77b6063a514c86acae328782b6)

`verify-05` 的交付记录显示其安装和配置均通过，VS Code 适配器仍只接受 20 或 40 轮，并在首次模型请求前退出。JetBrains 的适配器和 UI 期限也有旧限制。修复将 60 轮配置传递到两个适配器及其宿主验证，保留原有档位。CLI 样本沿用已有运行，IDE 样本在修复提交上重新调度。 [首次失败制品](https://github.com/longfa/chainlesschain/actions/runs/48481177741/artifacts/16371210123) · [IDE 适配修复](https://github.com/longfa/chainlesschain/commit/fc07b826319b572dc86ff83a5857bdaa026b937d)

Linux CLI 的五项生成均已完成。原混合运行保留生成制品，停止排队中的旧 IDE 作业，五项 CLI 交付由同一源码提交上的独立工作流验收。 [Linux CLI 独立验收](https://github.com/longfa/chainlesschain/actions/runs/48485692988)

Windows CLI 也保留原运行的五项交付，转入同一源码提交上的独立验收。 [Windows CLI 独立验收](https://github.com/longfa/chainlesschain/actions/runs/48488039563)

JetBrains 的五个 macOS 作业通过预检后排队超过 25 分钟，均未分配宿主、未进入模型调用。原作业取消后，使用同一包清单、项目和样本在 Windows 进行功能补测。 [原 macOS 作业](https://github.com/longfa/chainlesschain/actions/runs/48482489940) · [Windows 补测](https://github.com/longfa/chainlesschain/actions/runs/48489414998)

macOS VS Code 保留已生成的 `verify-08` 和 `first-run-darwin-vscode`，由同一执行提交上的工作流独立验收。`verify-17`、`verify-26`、`verify-35` 排队超过 30 分钟而未分配宿主，取消后在 Linux 补测。 [原生样本验收](https://github.com/longfa/chainlesschain/actions/runs/48490600228) · [Linux 补测](https://github.com/longfa/chainlesschain/actions/runs/48490609493)
