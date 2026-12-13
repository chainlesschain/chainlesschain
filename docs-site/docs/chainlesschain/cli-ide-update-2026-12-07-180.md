# CLI 0.166.180 与 IDE 插件升级

## 概述

CLI **0.166.180** 与 Open VSX **0.37.216** 已公开。JetBrains **0.4.230** 已公开上架并通过下载核验。 两个新版插件都推荐 CLI **0.166.180**。 [发布凭证](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release180-public/publication.json)

## 使用示例

```bash
npm i -g chainlesschain@0.166.180 --registry https://registry.npmjs.org
chainlesschain --version
cc doctor
```

更新后重启编辑器，检查插件启动的 CLI 版本为 `0.166.180`。 [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.216) · [JetBrains 公开下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233464)

## 核心特性

CLI 会从发送给模型的只读工具结果中去除可核对的重复内容。本轮 VERIFY01 使用供应商的上下文上限，并记录每次请求的计量用量。

## 系统架构

三个入口共用 CLI 的请求规划。托管 VERIFY01 会在独立 Linux 容器验证候选，并将原始结果、Windows 替代样本和工程复验分别记录。[运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-07-180.html)

## 配置参考

本轮 VERIFY01 记录供应商报告的输入和输出用量。CLI、VS Code 与 JetBrains 共用相同的模型接入和独立验收流程。[运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-07-180.html)

## 性能指标

三个实际请求的离线回放分别减少了 1,950、2,754 和 1,980 字节的重复工具内容。[工程复验证据](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-public179-20261207)

## 测试覆盖

公开 CLI 0.166.179 的 36+9 验收通过 4/45，独立首次运行通过 1/9。其中 36 项触发本轮的上下文上限。 精确发布提交通过 Linux、Windows、macOS 的 CLI CI 与 CLI Strict Sandbox。 [验收报告](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-public179-20261207)

## 安全考虑

同一端点、型号和会话中的已结算用量用于本次对话的估算。发行状态为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋升 `HOLD`。

## 故障排查

确认报告的 CLI 路径、版本与插件推荐版本一致。如果仍然触发上下文限制，记录错误码、模型、显式上下文选项和发生错误的阶段。

## 关键文件

- `packages/cli/src/lib/provider-tool-result-projection.js` 处理重复的只读工具内容。
- `packages/cli/scripts/verify01-lk-followup.mjs` 声明供应商上下文配置。

## 相关文档

- [CLI 安装与初始化](./cli-setup)
- [IDE 插件使用说明](./ide-plugin)
- [发布回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release180-public/publication.json)
