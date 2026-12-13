# CLI 0.166.179 与 IDE 插件升级

## 概述

CLI **0.166.179** 与 Open VSX **0.37.215** 已公开。JetBrains **0.4.229** 已公开上架并完成下载核验。 两个新版插件都推荐 CLI **0.166.179**。 [发布凭证](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release179-public/publication.json)

## 使用示例

```bash
npm i -g chainlesschain@0.166.179 --registry https://registry.npmjs.org
chainlesschain --version
cc doctor
```

从 Open VSX 更新 VS Code 插件，从 JetBrains Marketplace 更新 JetBrains 插件。更新后重启编辑器，检查插件启动的 CLI 版本为 `0.166.179`。 [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.215) · [JetBrains 公开下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233314)

## 核心特性

为自定义 Chat Completions 端点配置上下文窗口后，CLI 会用同一会话中已结算的输入用量校准后续请求。共享的编码引导会核对测试夹具是否合法、异步流程如何完成，以及断言是否覆盖用户要求的行为。

## 系统架构

三个入口共用 CLI 的请求规划。托管 VERIFY01 会在独立 Linux 容器验证候选，并将原始结果、Windows 替代样本和工程复验分别记录。[运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-07-179.html)

## 配置参考

本轮 VERIFY01 显式采用 40,960 tokens 的上下文窗口和 10,240 tokens 的单次输出上限。该配置沿用 40 轮及 48 次物理请求上限。普通会话可按供应商契约显式设置 `--context-window` 和 `--max-output-tokens`。 [本轮验证](https://github.com/longfa/chainlesschain/actions/runs/47747085986)

## 性能指标

上一版的 22 项上下文超限请求在离线复放中，从 111 条增至 227 条保留的工具结果。这些数字反映规划复放中保留的上下文。 [逐项证据](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-public178-20261207)

## 测试覆盖

公开 CLI 0.166.179 的 36+9 验收通过 4/45，独立首次运行通过 1/9。其中 36 项触发本轮的上下文上限。 下一轮 VERIFY01 使用供应商的上下文上限，并记录每次请求的计量用量。 [逐项结果](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-public179-20261207)

上一版 36+9 首次验收通过 14/45，其中普通任务 14/36，独立首次运行 0/9。精确发布提交通过 Linux 和 Windows 的 CLI CI 与 CLI Strict Sandbox。npm 凭证记录了 CLI CI 和 CLI Strict Sandbox 因 Runner 容量延后的 macOS 检查。 [验收报告](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-public178-20261207)

JetBrains 0.4.229 的 macOS 2025.2 宿主测试首次未达到测量就绪条件。同一提交按原门槛复跑通过，100 次正式测量的 P95 为 1.28 秒。 [首次运行](https://github.com/longfa/chainlesschain/actions/runs/47739193707/attempts/1) · [正式上传前的复跑](https://github.com/longfa/chainlesschain/actions/runs/47739193707/job/146379603839)

## 安全考虑

同一端点、型号和会话中的已结算用量用于本次对话的估算。发行状态为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋升 `HOLD`。

## 故障排查

确认报告的 CLI 路径、版本与插件推荐版本一致。如果仍然触发上下文限制，记录错误码、模型、显式上下文选项和发生错误的阶段。

## 关键文件

- `packages/cli/src/lib/context-memory-kernel/context-window-observations.js` 记录同一会话的用量估算差异。
- `packages/cli/scripts/verify01-lk-followup.mjs` 声明新一轮显式额度。

## 相关文档

- [CLI 安装与初始化](./cli-setup)
- [IDE 插件使用说明](./ide-plugin)
- [发布回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release179-public/publication.json)
