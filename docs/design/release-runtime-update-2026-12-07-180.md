# CLI 0.166.180 运行时与上下文预算

## 运行时

CLI 会从发送给模型的只读工具结果中去除可核对的重复内容。本轮 VERIFY01 使用供应商的上下文上限，并记录每次请求的计量用量。

## VERIFY01

CLI、VS Code 和 JetBrains 共用同一份运行清单。供应商决定可接收的实际上下文，代理保存完整计量回执，独立验收按同一清单验证断言。

公开 CLI 0.166.179 的 36+9 验收通过 4/45，独立首次运行通过 1/9。其中 36 项触发本轮的上下文上限。 [逐项结果与工程复验](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-public179-20261207)

## 发布与验证

CLI **0.166.180** 与 Open VSX **0.37.216** 已公开。JetBrains **0.4.230** 已公开上架并通过下载核验。 两个新版插件都推荐 CLI **0.166.180**。 精确发布提交通过 Linux、Windows、macOS 的 CLI CI 与 CLI Strict Sandbox。 [发布回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release180-public/publication.json) · [升级说明](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-07-180.html)

发行状态为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋升 `HOLD`。
