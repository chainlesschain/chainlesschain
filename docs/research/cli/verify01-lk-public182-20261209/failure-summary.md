# VERIFY01 36+9 失败小结

CLI `0.166.182`、LK `gpt-6.2-sol` 原轮共 45 项，21 项端到端通过，13 项有验收记录但未通过，11 项缺证。正式任务通过 18/36，首次运行通过 3/9。在实际宿主和入口相同的 30 项中，`0.166.181` 候选版通过 21 项，本轮通过 19 项。两轮使用各自版本的冻结源码。[原轮验收](https://github.com/longfa/chainlesschain/actions/runs/48343783012/artifacts/16316449378) · [上轮逐项记录](../verify01-lk-candidate181-20261207/results.json)

| 数量 | 样本                                                                   | 失败原因                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---: | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|    2 | `verify-04`、`verify-19`                                               | LK 分别在第 9、7 次请求等待约 180 秒后超时，最后一次请求用量未知。 [04 交付](https://github.com/longfa/chainlesschain/actions/runs/48343783012/artifacts/16307842906) · [19 交付](https://github.com/longfa/chainlesschain/actions/runs/48343783012/artifacts/16306193182)                                                                                                                                                               |
|    1 | `verify-15`                                                            | 35 次请求用量齐全，恢复提示后仍有连续六批读取或查询无进展，目标文件停在占位状态。 [交付](https://github.com/longfa/chainlesschain/actions/runs/48343783012/artifacts/16310932748)                                                                                                                                                                                                                                                        |
|    3 | `verify-06`、`verify-29`、Linux JetBrains 首次运行                     | 三项均耗尽 40 轮，期间反复提交无效搜索参数。`verify-29` 已保存候选且通过独立验收，生成阶段耗尽轮次后结束。 [06 交付](https://github.com/longfa/chainlesschain/actions/runs/48343783012/artifacts/16309013992) · [29 交付](https://github.com/longfa/chainlesschain/actions/runs/48343783012/artifacts/16306769280) · [首次运行交付](https://github.com/longfa/chainlesschain/actions/runs/48343783012/artifacts/16310837684)             |
|    2 | `verify-03`、Windows JetBrains 首次运行                                | 候选定价测试在行为改变后仍通过，断言缺少有效对照。 [原轮验收](https://github.com/longfa/chainlesschain/actions/runs/48343783012/artifacts/16316449378)                                                                                                                                                                                                                                                                                   |
|    5 | `verify-09`、`verify-10`、`verify-33`、`verify-36`、Linux CLI 首次运行 | 候选测试失败点依次为来源断言不符、无效后台代理 ID、PNG 夹具无效、后台任务数量断言不符、定价返回 `null`。产品归因需要对应的控制回放。 [原轮验收](https://github.com/longfa/chainlesschain/actions/runs/48343783012/artifacts/16316449378)                                                                                                                                                                                                 |
|   11 | macOS CLI 和 VS Code 各 4 项，另有 3 项首次运行                        | macOS arm64 托管作业未获 runner 分配。已在 Linux 和 Windows 提交功能补测。 [作业注释](https://github.com/longfa/chainlesschain/actions/runs/48343783012/job/148487852524) · [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/48436754349) · [Linux VS Code](https://github.com/longfa/chainlesschain/actions/runs/48436754426) · [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/48436754213) |

## 替代宿主补跑结果

11 个缺证样本改用 Windows 和 Linux 补跑，全部完成生成，6 项通过独立验收。合并补跑后，`0.166.182` 共 **27/45** 项端到端通过，正式任务 **24/36**，首次运行 **3/9**。本轮生成通过 39 项，独立候选验收通过 28 项。

合并补跑后，两轮有 41 项的样本、实际宿主和入口相同。`0.166.181` 候选版通过 27 项，`0.166.182` 通过 25 项。 [上轮逐项记录](../verify01-lk-candidate181-20261207/results.json)

| 计划入口        | 实际宿主 | 通过 | 未通过 |
| --------------- | -------- | ---: | -----: |
| macOS CLI       | Linux    |  3/5 |      2 |
| macOS VS Code   | Linux    |  3/5 |      2 |
| macOS JetBrains | Windows  |  0/1 |      1 |

- Linux CLI 首次运行的分页断言与实际边界不符。`verify-16` 的候选测试未识别预期行为变化。 [首次运行验收](https://github.com/longfa/chainlesschain/actions/runs/48436754349/artifacts/16352690091) · [verify-16 验收](https://github.com/longfa/chainlesschain/actions/runs/48436754349/artifacts/16351067199)
- Linux VS Code 首次运行的夹具调用了不存在的 `store.appendMessage`。`verify-26` 的敏感字段投影用例在正向断言失败。 [首次运行验收](https://github.com/longfa/chainlesschain/actions/runs/48436754426/artifacts/16350712255) · [verify-26 验收](https://github.com/longfa/chainlesschain/actions/runs/48436754426/artifacts/16350886923)
- Windows JetBrains 首次运行的两个候选测试都在合法历史前缀的正向断言处失败，期望 `2`，实际 `null`。 [首次运行验收](https://github.com/longfa/chainlesschain/actions/runs/48436754213/artifacts/16352707064)

## 下一版修复

- **LK 超时。** CLI 的 LK 请求收到响应头后停滞且尚未交付输出时，可以按 LK 重试间隔再发一次。已经显示的输出和已完成的工具步骤会被保留。失败尝试在重试记录中保留超时和用量未确认状态。离线回放覆盖正文停滞、响应头未到、连续超时和部分响应已显示。
- **重复操作与轮次。** 交付模式下识别无进展的反复搜索和读取，引导下一轮复用现有证据来落盘或者明确报告仍缺什么。搜索参数错误指出具体字段和范围。新评测档位提供 60 个模型轮次、72 次实际请求和 10,240 token 的单次输出上限，上下文跟随提供商限制。
- **候选测试。** 新候选指导增加已知有效夹具的预检，以及对调预期结果或返回固定值时的断言检查。独立验收继续执行基线和行为对照。新指导的效果以新一轮独立验收衡量。
- **实际工作日志。** API 项目和 ChainlessChain 的日志重复记录过同一条 Git 诊断，挤占摘要长度。工作日志去重已加入回归测试。ERP 和 ChainlessChain 的重复读取记录支持优先修复操作停滞。营销项目中的命令拒绝和阻塞记录纳入后续复核。

[下一版优化清单](README.md#下一版优化方向)
