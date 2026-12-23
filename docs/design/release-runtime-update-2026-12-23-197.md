# CLI 0.166.197 文件恢复与 IDE 运行时设计

## 触发证据

从上次完整 VERIFY01 36+9 选取的 22 个首稿失败样本，冻结候选 0.166.196 的复测首稿 6/22，最多三修累计 21/22（95.5%）。剩余 `first-run-darwin-vscode` 使用 Linux 替代宿主，第三次修正独立验收仍返回 `MUTANT_NOT_REJECTED_BY_ASSERTION`。待判定 0 项，外部中断 21 次独立记录。后续工具修复通过原始轨迹回放和独立真实模型小测试验证。

[原生判定、逐请求用量与触发回放](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli-ide/evidence/verify01-retest-20261222/README.md)

## 运行时变化

| 问题                               | 运行时处理                                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------------------------- |
| 已送达的原文仍可见                 | 精确核对路径、版本、范围与内容摘要，返回可复用行号。                                               |
| 已保存草稿或精确编辑回读被截断     | 续读绑定实际送达首段、文件版本与原请求剩余行数。每次余页缩短，已消费的页无法重复使用。             |
| JSON 容器被分页切断                | 对完整、受检查的 JSON 文档识别同一数组中完整对象记录，保留原始分隔符和行号。                       |
| 字面编辑失败                       | 仅对当前运行已核实的文件版本定位唯一完整段落，指出缩进差异并提供一次有界读回。编辑执行仍校验原文。 |
| 审批取消后执行器直接结束           | CLI 流式宿主将其送入中断结算，两个 IDE 映射到中断终态。                                            |
| 草稿已修改但预检反馈过晚           | 在物理请求预算内提前复核新版本，保持最后检查机会；短数值数组差异只投影第一个不一致项。             |
| 候选直接调用不可用对象方法         | 根据有界错误类型和获准候选文件的首栈位置提供固定原因，CLI 与双 IDE 共享该诊断语义。                |
| 候选预期同步抛错但正常返回         | 对已观察到的两类 Vitest 断言栈输出固定诊断，提示先验证有效对照及拒绝路径。                         |
| 循环恢复门控拒绝实际发出的回读建议 | 绑定原工具调用 ID、可见回执和精确版本范围，兑现一次已获授权的回读游标。                            |

文件工具保留已有读取权限、写入权限、版本检查和内容投递检查。候选反馈只使用上一稿独立回执确认的公开事实。V5 策略可选，旧冻结配置与历史验收可复现。

## 发布与核验

CLI 0.166.197 使用提交 `c1b7fe266d1602b382702c22515fd93d16ccacda`。[npm 工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/51205006163)

CLI CI 和 CLI Strict Sandbox 均通过发行提交的 Linux 与 Windows 门禁。按仓库发布规则记录 macOS 容量延后检查。

IDE 发行使用提交 `38d3d5180ef912d598f9d909b43fb4d02755fd91`。VS Code 通过三平台宿主门禁，公开 VSIX 与 CI 成品哈希一致。JetBrains 的六个真实宿主组合均通过，首次构建遭遇 Maven Central HTTP 429，重试同一标签后构建、兼容性检查和上传均成功。[VS Code 工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/51211401838) · [JetBrains 工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/51211402038)

[Open VSX **0.37.233**](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.233) 推荐 CLI **0.166.197**。[JetBrains **0.4.246**](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1240378) 推荐 CLI **0.166.196**。JetBrains 0.4.247 已上传，等待商店审核或上架，配套 CLI 0.166.197。[上传记录](https://github.com/chainlesschain/chainlesschain/actions/runs/51211402038) Microsoft Marketplace 本次未发布。

工程验证和模型任务独立计分继续保留原回执。自动晋级为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。
