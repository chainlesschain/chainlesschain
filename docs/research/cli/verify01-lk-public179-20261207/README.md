# CLI 0.166.179 与 IDE 插件的 VERIFY01 36+9

本轮使用正式发布的 CLI `0.166.179`、VS Code 插件 `0.37.215` 与 JetBrains 插件 `0.4.229`。模型为 LK 的 `gpt-6.2-sol`，冻结项目为 `a4ad6c7274bcb2e52260e0808785e1ea71c616af`。[包版本清单](../verify01-package-sets/2026-12-07-lk-public179.json)

| 样本         | 本轮成功生成 | 本轮通过独立验收 | 上轮通过独立验收 |
| ------------ | -----------: | ---------------: | ---------------: |
| 整轮         |         9/45 |     4/45（8.9%） |   14/45（31.1%） |
| 普通任务     |         8/36 |     3/36（8.3%） |   14/36（38.9%） |
| 独立首次运行 |          1/9 |     1/9（11.1%） |      0/9（0.0%） |

原平台运行 31 项，通过 3 项。14 项未启动的 macOS 样本在 Windows 使用同一版本、项目和验收规则执行，通过 1 项。实际运行的 1 项 macOS 首次运行保留原结果。[逐项结果](results.json) · [原工作流验收](https://github.com/longfa/chainlesschain/actions/runs/47747085986/artifacts/16032815381) · [Windows 补测 47753586958](https://github.com/longfa/chainlesschain/actions/runs/47753586958) · [Windows 补测 47753588301](https://github.com/longfa/chainlesschain/actions/runs/47753588301) · [Windows 补测 47753587373](https://github.com/longfa/chainlesschain/actions/runs/47753587373)

两轮实际平台及入口一致的 45 项中，本轮通过 4 项，上轮通过 14 项。本轮使用每次请求 40,960 token 的计量上限和 10,240 token 的输出上限。[上轮逐项结果](../verify01-lk-public178-20261207/results.json)

36 项失败触发 LK 上下文上限。原平台 26 项、Windows 补测 10 项的计量记录已核实，最高单次用量 55,704 token。主分支已合入 CLI 工具请求去重及独立的 65,536 token 测试配置。两项修复的影响将通过后续实跑验证。[逐项原因和工程验证](engineering-checks.json)

`verify-12` 的原始候选复现了 4 项中 1 项失败。按照选项声明修正参数构造后，4 项全过，参数拆分反例仍触发预期断言。后续配置会提示核对选项接收的值数和首轮操作数。[候选文件来源](https://github.com/longfa/chainlesschain/actions/runs/47747085986/artifacts/16029144824)

`verify-03` 的候选为 Seed 1.6 使用了 Seed 2.0 的预期价格，并把目录中已有明确价格的三款 Claude 5.5 当作未知型号。用冻结目录修正测试数据后，4 项全过，仍能识别未知 Opus 被错误计价的行为。后续配置会提示逐项核对目录、价格表和别名。[候选文件来源](https://github.com/longfa/chainlesschain/actions/runs/47747085986/artifacts/16028994110)

Windows 补测另有 3 项在成功生成后未通过验收。历史来源用例的正对照选错了用户轮次。设置来源用例的断言没有覆盖最终验证决定。VS Code 敏感字段用例混用了受支持和不受支持的 schema 条件。后续配置会验证这些测试前提，正式通过率仍由独立验收决定。[逐项原因和工程验证](engineering-checks.json)
