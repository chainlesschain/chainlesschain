# CLI 0.166.177 与 IDE 插件的 VERIFY01 36+9

本轮使用正式发布的 CLI `0.166.177`、VS Code 插件 `0.37.213` 和 JetBrains 插件 `0.4.226`。冻结项目为 `a4ad6c7274bcb2e52260e0808785e1ea71c616af`，三种入口使用同一组 36 个普通样本和 9 个首跑样本。[包版本清单](../verify01-package-sets/2026-12-06-lk-public177.json)

| 验收项目 |           本轮 |           上轮 |
| -------- | -------------: | -------------: |
| 整轮     | 29/45（64.4%） | 24/45（53.3%） |
| 普通样本 |          25/36 |          23/36 |
| 首次运行 |            4/9 |            1/9 |

39 个原平台样本已生成交付或记录失败，25 个通过独立验收。6 个排队过久的 macOS 样本在开始前取消，使用同一组正式包和冻结项目在 Windows 补测，通过 4 个。逐项结果保留计划平台与实际平台。[逐项结果](results.json) · [原平台验收报告](https://github.com/longfa/chainlesschain/actions/runs/47663797452/artifacts/16000385674) · [Windows 补测 47673714951](https://github.com/longfa/chainlesschain/actions/runs/47673714951) · [Windows 补测 47673710158](https://github.com/longfa/chainlesschain/actions/runs/47673710158)

同平台可比的 44 个样本，本轮通过 28 个，上轮通过 23 个。两轮使用相同的冻结项目、验收规则和模型预算。包含 Windows 替代的汇总见逐项结果。[上轮逐项结果](../verify01-lk-public176-20261206/results.json)

## 修复与复验

候选修正使用原冻结项目和独立行为检查。修正复验保留自己的文件摘要和回执，原始评分按首次独立验收记录。已确认的产品问题包括 CLI 最后一轮的交付恢复、供应商凭据的端点绑定，以及 VS Code 空工作区的附件验证。下一轮可选的 LK 配置将单次输出上限设为 10,240 tokens，并保留 40 轮、48 次物理请求和 32,768 tokens 上下文。[故障复现与工程复验](engineering-checks.json)
