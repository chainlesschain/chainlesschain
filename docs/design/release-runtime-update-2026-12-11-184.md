# CLI 0.166.184 运行时更新

CLI **0.166.184** 与 Open VSX **0.37.220** 已公开并完成下载核验。JetBrains **0.4.234** 已上传商店，等待公开上架。两款配套插件均推荐 CLI `0.166.184`。 [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-11-184.html) · [JetBrains 商店回读](https://github.com/longfa/chainlesschain/actions/runs/48621593942/job/149484139329)

## LK 模型选择与请求边界

用户未设候补时，CLI Agent 从内置 LK 目录选取同系列、协议兼容的模型，同档位的近邻版本优先。`gpt-6.2-sol` 不可用时优先尝试 `gpt-6.1-sol`。切换使用当前 LK 连接，消耗当前任务的轮次额度，并为新模型创建独立的请求和用量记录。切换通知显示原模型和候补模型，供 CLI 和 IDE 呈现。 [候补选择](https://github.com/longfa/chainlesschain/blob/f50dda1a2b4ac543755a0fe43dc0ffd621a0005d/packages/cli/src/lib/llm-channel-presets.js) · [请求循环](https://github.com/longfa/chainlesschain/blob/f50dda1a2b4ac543755a0fe43dc0ffd621a0005d/packages/cli/src/runtime/agent-core.js)

已接收输出、工具调用片段或用量时，运行时提示手动选择候补。已完成的工具操作与会话记录可供续跑。备用地址重试可通过 `CC_LK_BACKUP_API_KEY` 配置独立凭据，LK 返回 `Retry-After` 时遵守服务端等待要求。 [LK 配置](https://github.com/longfa/chainlesschain/blob/main/docs/configuration/lk-api-channel.md)

## VERIFY01 与发布检查

12 月 10 日 VERIFY01 原批次独立验收为 **16/45**。后续定向复跑累计 **36/45**，部分 macOS 计划样本使用 Windows 或 Linux 替代宿主。付费准入、原生准入和自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [逐项记录](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/verify01-lk-candidate184-20261210/README.md)

发布提交 `f50dda1a2b4ac543755a0fe43dc0ffd621a0005d` 的 Linux 和 Windows CLI CI 与 Strict Sandbox 均通过，macOS 运行器容量延后记录在 npm 门禁回执。npm 回读核验了公开字节和签名溯源，Open VSX 回读确认公开 VSIX 与正式制品字节一致。 [npm 门禁](https://github.com/longfa/chainlesschain/actions/runs/48595130896/artifacts/16439558333) · [npm 回读](https://github.com/longfa/chainlesschain/actions/runs/48621284916) · [Open VSX 回读](https://github.com/longfa/chainlesschain/actions/runs/48621594559/job/149443126645)
