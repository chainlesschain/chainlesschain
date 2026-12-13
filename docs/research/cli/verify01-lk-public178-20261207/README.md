# CLI 0.166.178 与 IDE 插件的 VERIFY01 36+9

本轮使用正式发布的 CLI `0.166.178`、VS Code 插件 `0.37.214` 和 JetBrains 插件 `0.4.228`。模型为 LK 的 `gpt-6.2-sol`，冻结项目为 `a4ad6c7274bcb2e52260e0808785e1ea71c616af`。[包版本清单](../verify01-package-sets/2026-12-07-lk-public178.json)

| 样本     | 本轮成功生成 | 本轮通过独立验收 | 上轮通过独立验收 |
| -------- | -----------: | ---------------: | ---------------: |
| 整轮     |        23/45 |   14/45（31.1%） |   29/45（64.4%） |
| 普通样本 |        20/36 |   14/36（38.9%） |   25/36（69.4%） |
| 首次运行 |          3/9 |      0/9（0.0%） |     4/9（44.4%） |

原平台 31 项中，15 项成功生成，11 项通过独立验收。14 项 macOS 样本因等待运行器在启动前取消，使用同一版本、项目和验收规则在 Windows 补测，通过 3 项。[逐项结果](results.json) · [原平台验收报告](https://github.com/longfa/chainlesschain/actions/runs/47704060390/artifacts/16016030717) · [Windows 补测 47710896853](https://github.com/longfa/chainlesschain/actions/runs/47710896853) · [Windows 补测 47710897556](https://github.com/longfa/chainlesschain/actions/runs/47710897556) · [Windows 补测 47710897356](https://github.com/longfa/chainlesschain/actions/runs/47710897356)

同平台可比的 37 项中，本轮通过 12 项，上轮通过 24 项。本轮每次输出上限为 10,240 tokens，供应商代理按实际输入与输出之和强制执行 32,768 tokens 上限。上轮每次输出上限为 8,192 tokens，32,768 tokens 用于 CLI 规划。比较两轮分数时需考虑这些预算变化。[上轮逐项结果](../verify01-lk-public177-20261206/results.json)

## 修复与复验

23 项生成交付，9 项在独立验收时失败。另有 22 项按供应商计量值触发上下文上限。共享 CLI 根据同一会话的已结算用量校准输入估算，下一轮的三个入口和供应商代理统一使用 40,960 tokens 上下文及 10,240 tokens 单次输出。离线复放显示，22 项均保留了更多工具结果。候选修正的工程复验使用冻结实现和独立检查，首次验收按原结果记录。[失败原因、改动与工程复验](engineering-checks.json)
