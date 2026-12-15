# VERIFY01 第十版定向复测

复测选取第九版最后仍失败或待计分的四个样本，使用同一冻结项目 `880aa659c923a313bf682a87a854adaa36b76866`、CLI 0.166.188、VS Code 0.37.224 和 JetBrains 0.4.238。第十版计划摘要为 `sha256:154a8883b9b93dfcd14d627d68860286e4eb5a1b73ffb2d6d389c11768470843`。验收变异与第九版一致。 [第九版回执与分数](../verify01-task-edition-2-errata-9-20261215/reconciliation.md) · [第十版登记](../../verify01-project-revisions/2026-12-15-lk-task-edition-2-errata-10.json) · [公开包绑定](../../verify01-package-sets/2026-12-15-lk-public188-task-edition-2-errata-10.json)

## Astra 6.3 工程回放

| 样本与入口                                      | 原稿与修正结果             | 归因                                                                                                                                                                                                                   | 第九版记录                                                                                                                                                                                                |
| ----------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-19` · Windows CLI                       | 2/3 → 3/3，检出 1/1 项变异 | 模拟迭代器收到中断后仍报告成功。在等待审批返回后响应本轮信号，才会发出中断结果并进入下一轮。冻结实现的审批基线通过 21/21。                                                                                             | [二修交付](https://github.com/longfa/chainlesschain/actions/runs/49472771331/artifacts/16849912719) · [二修回执](https://github.com/longfa/chainlesschain/actions/runs/49472771331/artifacts/16848274822) |
| `verify-03` · Windows JetBrains                 | 6/7 → 7/7，检出 9/9 项变异 | 误把长上下文费用折合的费率写进目录基础费率断言。修正为精确目录费率，费用按实际令牌量及适用档位计算。                                                                                                                   | [二修交付](https://github.com/longfa/chainlesschain/actions/runs/49472801870/artifacts/16852017026) · [二修回执](https://github.com/longfa/chainlesschain/actions/runs/49472801870/artifacts/16852057442) |
| `first-run-win32-jetbrains` · Windows JetBrains | 7/8 → 8/8，检出 9/9 项变异 | 百万输入令牌触发了 Haiku 的长上下文档位。基础费用对照改为各 1 万输入和输出令牌，并按比例使用近似断言。                                                                                                                 | [二修交付](https://github.com/longfa/chainlesschain/actions/runs/49472801870/artifacts/16851054161) · [二修回执](https://github.com/longfa/chainlesschain/actions/runs/49472801870/artifacts/16851748805) |
| `verify-11` · Windows VS Code                   | 1/2 → 2/2                  | 模拟持久化日志按会话分开。跨会话恢复快照按 `INTERACTION_JOURNAL_CORRUPT` 验证，跨会话重放已完成答案按 `INTERACTION_BINDING_MISMATCH` 验证。原生流另有一次缺少 `path` 的 `edit_file` 被执行前拦截，按原规则判为待计分。 | [交付](https://github.com/longfa/chainlesschain/actions/runs/49472784615/artifacts/16848173826) · [回执](https://github.com/longfa/chainlesschain/actions/runs/49472784615/artifacts/16849495388)         |

前三份原稿的 SHA-256 依次为 `4c3c0bb34dce27f1e733c37858e47cf432e2fa76d7730b4aa1a5c373ee09df27`、`21d02796ad91640ed32f7c63cdb2a38222a4490fc9130882744e03a5ef1755e9` 和 `6a0adc974e4fb39e3d18ff2a2f59ebe098c1a79d808135dce6591958e4361f2c`。第四份为 `50341386f37555f1e7f885639420dcbab6b3783f018534accfaa4bd5a2a9010a`。

`verify-11` 流包含 49 次工具调用与 50 条工具结果。原始流 SHA-256 为 `a4324ab441743695cc403d9f8cf35e8f4cf17f068c591026da9cf543d606e99d`。第 34 次供应商响应 SHA-256 为 `dc3b66b0e3bd22370a1028b7b75d632e51e3f483044c5953d1180c72d28ce808`，其唯一调用缺少 `path`，对应宿主凭据记录了 `invalid-path` 与执行未开始。更改决策 ID、执行标记、结果状态、工具名或拒绝原因以及复制结果的七项对照均被验收拒绝。

登记回归重建了第九版计划摘要，确认第十版只修改三道题的内容，并让对应的 JetBrains 首装使用相同计价要求。工程回放与后续原生首轮、修正轮分别登记。

## 原生独立复测

评测源码为 `6af694254cf92f001f012b606ce95f7a9cdc3393`。原生生成沿用第九版的 LK `gpt-6.2-sol` 配置，用于对照题目修正的效果。

| 入口              | 样本                                     | GitHub Actions                                                                |
| ----------------- | ---------------------------------------- | ----------------------------------------------------------------------------- |
| Windows CLI       | `verify-19`                              | [运行回执](https://github.com/longfa/chainlesschain/actions/runs/49489397932) |
| Windows VS Code   | `verify-11`                              | [运行回执](https://github.com/longfa/chainlesschain/actions/runs/49489396261) |
| Windows JetBrains | `verify-03`、`first-run-win32-jetbrains` | [运行回执](https://github.com/longfa/chainlesschain/actions/runs/49489396431) |

Windows VS Code 的 `verify-11` 首轮完成交付并通过独立验收，修正工作流按通过结果结束。 [独立回执](https://github.com/longfa/chainlesschain/actions/runs/49489396261/artifacts/16855303426)

Windows CLI 的 `verify-19` 首轮完成交付并通过独立验收。 [独立回执](https://github.com/longfa/chainlesschain/actions/runs/49489397932/artifacts/16855734827)

Windows JetBrains 两项首轮都完成原生交付。 `verify-03` 从 `__tests__` 误用 `../../src/lib/model-context-catalog.js` 导入目录，测试加载失败。首装候选则把无价格的模型当成精确正例，另将 Ark 的 Doubao Lite 费率写错，触发两条断言失败。工作流使用各自的首轮独立回执启动修正。 [`verify-03` 回执](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16857856933) · [首装回执](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16857677478)

Astra 6.3 再次回放了这两份原稿。 `verify-03` 只修正导入路径时通过 6/8，修改目录查询和 Ark 费率后通过 8/8。首装候选把 `claude-sonnet-5-5-20260501` 当成受支持别名，且按 `lite` 费率核对 `ark/doubao/doubao-lite`。用实际登记的别名和匹配的 `doubao` 费率后通过 7/7。合计检出 18/18 项行为变异。 [`verify-03` 交付](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16856860760) · [首装交付](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16857567186)

本次定向复测首轮通过 2/4，第一次修正通过 0/2。第二次修正中 JetBrains 首装完成交付，候选测试通过 1/5，独立结果仍为失败。 `verify-03` 出现请求超时且用量不完整，回执记录 `DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN`，第二次修正保留为中断，汇总沿用该样本第一次修正的失败。当前可归因汇总仍为 2/4。 [`verify-03` 一修](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16858743317) · [首装一修](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16859800726) · [`verify-03` 二修](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16861932788) · [首装二修](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16860359695)

Astra 6.3 核对了二修交付。 `verify-03` 的第 72 次请求等待 180 秒后超时，前 71 次用量完整。残留候选把 Ark 路径下仍以 Doubao 开头的型号当作不支持的第三方型号，工程修正从 7/8 提升至 8/8。首装候选误用了目录价格、查价返回对象和费用估算接口，工程修正从 1/5 提升至 5/5。两份工程回放合计检出 18/18 项登记变异。 [`verify-03` 二修交付](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16861913436) · [首装二修交付](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16862660592)
