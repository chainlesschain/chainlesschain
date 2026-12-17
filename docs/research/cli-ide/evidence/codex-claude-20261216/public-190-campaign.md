# CLI 0.166.190 的 VERIFY01 36+9 验收

本轮使用 npm CLI `0.166.190`、Open VSX `0.37.226` 和 JetBrains Marketplace `0.4.240`。三份公开包绑定同一发布源 `bdba779cf3644753250d4c46a2368df1488cf6f9`。场次清单固定 LK 的 `gpt-6.2-sol`、供应商上下文策略、题目修订 17 和每个样本最多两次独立验收后纠正。36 道维护题与 9 项独立首装分别记账。[公开包回读](../../../cli/evidence/release190-public/publication.json) · [场次清单](../../../cli/verify01-package-sets/2026-12-17-lk-public190-errata17-v8.json)

## 宿主替换

首次运行的执行提交为 `5c3e5e1bb1a8816bee188a2e9ca074aa49b2c774`。macOS 任务未获分配宿主。取消这些任务前已确认原有 Windows 和 Linux 的 30 个交付工件都已上传。首次运行在取消过程中产出的独立回执也保留。原交付复验与替代场次的执行提交为 `28d02d5734a064f80261217130792a807ada2db4`。两提交之间只改动 JetBrains 的独立宿主冒烟测试，场次清单与验收逻辑一致。[首次运行](https://github.com/longfa/chainlesschain/actions/runs/50034930127)

| 原计划宿主与入口      | 实际宿主与入口                 | 槽位                                                                             | 回执                                                                            |
| --------------------- | ------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Windows，三个原生入口 | Windows 原交付，Linux 独立验收 | 原 Windows 15 项                                                                 | [原工件复验](https://github.com/longfa/chainlesschain/actions/runs/50045929077) |
| Linux，三个原生入口   | Linux 原交付，Linux 独立验收   | 原 Linux 15 项                                                                   | [原工件复验](https://github.com/longfa/chainlesschain/actions/runs/50045928954) |
| macOS CLI             | Linux CLI                      | `first-run-darwin-cli`、`verify-07`、`verify-16`、`verify-25`、`verify-34`       | [替换运行](https://github.com/longfa/chainlesschain/actions/runs/50045928865)   |
| macOS VS Code         | Linux VS Code                  | `first-run-darwin-vscode`、`verify-08`、`verify-17`、`verify-26`、`verify-35`    | [替换运行](https://github.com/longfa/chainlesschain/actions/runs/50045929242)   |
| macOS JetBrains       | Windows JetBrains              | `first-run-darwin-jetbrains`、`verify-09`、`verify-18`、`verify-27`、`verify-36` | [替换运行](https://github.com/longfa/chainlesschain/actions/runs/50045929051)   |

替换保留每个原始样本 ID、题目修订和公开包摘要。每个槽位只计一次。未获 macOS 宿主记录为环境中断，结果表中的替换宿主标识用于区分实际的平台覆盖。

## 已确认的触发样本

- `verify-10` 在 Windows CLI 的首轮交付中把写入初始记录后的首次索引查询当成热缓存。独立验收发现首次查询实际为 `rebuilt`。本地复现首次查询重建、第二次查询命中 `index`，两次返回同一页数据。已用原生 Windows CLI 和原始独立回执发起第一轮纠正。[首轮回执](https://github.com/longfa/chainlesschain/actions/runs/50034930127/artifacts/17109809787) · [纠正运行](https://github.com/longfa/chainlesschain/actions/runs/50047312339)
- `verify-14` 在 Linux VS Code 生成阶段收到 LK 流内 `upstream_error`，HTTP 状态为 200。Broker 记录 7 次请求、5 次完整用量和 1 次恢复。该中断独立重跑，原样本与重跑仍共用一个槽位。[中断回执](https://github.com/longfa/chainlesschain/actions/runs/50034930127/artifacts/17110455917) · [独立重跑](https://github.com/longfa/chainlesschain/actions/runs/50042905894)
- `verify-04` 的 Linux CLI 预检显示 Anthropic 计价样本误用了 OpenAI 的 30 分钟和 12 小时缓存写入字段。在冻结源码上复现，相同用量改用 Anthropic 的 5 分钟和 1 小时字段后成功计价。正式结果取独立验收回执。[首轮交付](https://github.com/longfa/chainlesschain/actions/runs/50034930127/artifacts/17109308949)

## 同期 JetBrains 宿主回归

Linux 上的 IntelliJ IDEA 2025.2 宿主测试在两阶段启动之间等待会话 ID 落盘失败。JetBrains 可能合并同一项目的异步 Save All 请求，调用返回时还无法确认会话已落盘。测试改用平台在关闭项目时使用的同步设置保存路径，显式检查保存结果与磁盘上的会话 ID，再运行重启后的会话恢复验证。首次修正还暴露了 Java 泛型推断导致的字符数组转换错误，已改为按对象读取保存状态。提交 `28d02d5734a064f80261217130792a807ada2db4` 的原宿主复测通过。[原失败](https://github.com/chainlesschain/chainlesschain/actions/runs/50033186116/job/154240766407) · [复测](https://github.com/longfa/chainlesschain/actions/runs/50043346693/job/154271359231)
