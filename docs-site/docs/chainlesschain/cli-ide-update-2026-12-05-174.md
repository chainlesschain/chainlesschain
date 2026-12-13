# CLI 0.166.174 与 IDE 升级说明

## 概述

CLI **0.166.174** 与 Open VSX **0.37.210**、JetBrains **0.4.222** 配对，三个版本均已公开并核验。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.174) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.210) · [JetBrains 下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1232330)

## 使用示例

```sh
npm i -g chainlesschain@0.166.174 --registry https://registry.npmjs.org
cc --version
cc doctor
```

升级插件后重启 IDE，在 Doctor 中核对宿主使用的 CLI 路径和版本。

## 核心特性

- CLI 和 IDE Agent 首次启动只读取当前模型所需的密钥。
- VS Code 在旧 Agent 确认退出后恢复审批模式切换。新提交的消息会等待切换完成，保留原会话。
- VS Code 区分输入排队、已接收和待确认。30 秒后仍缺少回执时，插件只读查询该条输入的持久记录，保留草稿。
- 显式启用新版 VERIFY01 恢复策略的任务，可以在现有预算内就已授权但尚未改动的预期文件继续一次。

## 系统架构

两个 IDE 插件通过 CLI 的 JSON 行协议启动 Agent。CLI 复用已解析的连接配置。VS Code 根据 CLI 的持久回执更新输入状态，并把待确认的输入保存在本地草稿中。

## 配置参考

在聊天中输入 `/model` 可为下一轮选择模型。安装了多个 CLI 副本时，以 IDE Doctor 显示的路径为准。

## 性能指标

在 Windows 隔离环境中，每次模拟密钥读取延迟 120 毫秒。JetBrains 会话桥接器的三次冷启动测量中，初始化中位数从 4.22 秒降至 2.29 秒，密钥读取从 16 次降至 1 次。该测量覆盖 Agent 会话初始化。

## 测试覆盖

公开 CLI 0.166.174 的 VERIFY01 严格通过 **35/45**，其中常规任务 **30/36**，独立首次运行 **5/9**。与 0.166.171 相比，实际系统、架构和入口均一致的 35 项中，通过数由 **20/35** 增至 **29/35**。未通过的 10 项中，8 项涉及候选测试，1 项发生在 Windows 宿主清理阶段，1 项因供应商响应流中断。 [逐项结果与宿主对照](https://github.com/longfa/chainlesschain/blob/0e1c7df0ae023d5b739754643a26a89ad4343679/docs/research/cli/verify01-lk-public174-20261205/README.md)

CLI **0.166.175**、VS Code **0.37.211** 和 JetBrains **0.4.223** 是提交 `c0883f9ee59a9176b72e297e6b5316810f7d7bb1` 的源码候选。候选改动涵盖交付前测试检查、宿主清理和用量未确认时的错误提示。 [候选变更与验证范围](https://github.com/longfa/chainlesschain/blob/c0883f9ee59a9176b72e297e6b5316810f7d7bb1/docs/research/cli/verify01-lk-public174-20261205/next-release.md) · [候选打包工作流](https://github.com/longfa/chainlesschain/actions/runs/47460933488)

两套 npm 门禁的 Linux、Windows 作业通过，发布凭证记录了因托管容量暂缓的 macOS 作业。 [npm OIDC 发布](https://github.com/longfa/chainlesschain/actions/runs/47381593989) · [npm 独立回读](https://github.com/longfa/chainlesschain/actions/runs/47388437284) · [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/47389000658) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/47389255253) · [发布凭证](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release174-public/publication.json)

## 安全考虑

发行限制为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋升 `HOLD`。交付继续沿用原任务的授权文件范围和预算。

## 故障排查

- 升级后仍显示旧版本时，重启 IDE 并检查 Doctor 显示的 CLI 路径。
- VS Code 显示输入待确认时，先在原会话中检查回执和本地草稿。

## 关键文件

- `packages/cli/src/lib/config-manager.js` 管理连接配置和密钥读取。
- `packages/vscode-extension/src/chat/chat-view.js` 处理输入状态与会话回执。
- `packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/AgentChatSession.java` 管理 JetBrains 的 Agent 会话桥接。

## 相关文档

- [CLI 安装指南](./installation)
- [IDE 插件指南](./ide-plugin)
- [冷启动与 IDE 输入回执设计](https://design.chainlesschain.com/release-runtime-update-2026-12-05-174.html)
