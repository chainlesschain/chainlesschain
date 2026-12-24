# CLI 0.166.198 有界读回与预检反馈设计

## 触发样本

此前冻结 CLI 0.166.196 的 22 题复测为首稿 6/22、三修累计 21/22；本版工程修复采用原始工件回放和回归测试验证，尚未在新发行包上进行完整 36+9。 最后一道 macOS VS Code 首装题（Linux 替代）三修交付 17591934973、验收 17595276902。候选错误地将第一条被排除的消息设为助手回复，公开投影返回空历史凭据，普通复制路径仍能创建分支。原行为变异未被候选测试检出。勘误 26 明确公开 API 的严格前缀及非空凭据要求，保留原有的四项独立行为检查。

## 运行时职责

| 环节                         | 处理                                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------------- |
| 已授权普通回读被字符上限截断 | 以实际送达的首段、文件版本和内容证明约束余页。精确范围可安全投递才登记续读。每次余页只能缩短。 |
| 未投递的源码容器             | 显示剩余阻塞范围，提示聚焦搜索。原始交付的第 43–65 行涉及第 43–194 行源码容器。                |
| 草稿复检失败                 | 依据公开诊断帮助模型核对有效正例、回退分支及负例断言。失败后的复检沿用同一诊断。               |
| 双 IDE 显示                  | VS Code 与 JetBrains 根据固定公开错误码选择提示。                                              |

工具读取及写入继续核对权限和版本。预检不披露隐藏变异或日志。源问题和验收的历史身份保留。

## 发行核验

CLI 0.166.198 使用发行提交 `fdc8c4afde7e00df797e7539dee9b1fbeaa848c4`。IDE 使用发行提交 `be1f63a5c64afe7330fcc78ea13d2bfb59913318`。CLI CI 和 CLI Strict Sandbox 均通过发行提交的 Linux 与 Windows 门禁，npm 门禁回执记录 macOS 容量延后检查。

[Open VSX **0.37.234**](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.234) 推荐 CLI **0.166.198**。[JetBrains **0.4.247**](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1240746) 推荐 CLI **0.166.197**。JetBrains 0.4.248 已完成上传，等待商店公开核验。[上传记录](https://github.com/chainlesschain/chainlesschain/actions/runs/51638539667) Microsoft Marketplace 本次未发布。

[发行记录](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release198-public/publication.json) · [npm 工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/51634811392) · [VS Code 工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/51638521540) · [JetBrains 工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/51638539667) · [VERIFY01 修复与回放](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli-ide/evidence/verify01-retest-20261222/cli-tool-fixes.md)

工程测试与模型任务独立计分。自动晋级保持 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。
