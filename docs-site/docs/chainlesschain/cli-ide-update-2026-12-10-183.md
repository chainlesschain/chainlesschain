# CLI 0.166.183 与 IDE 配套更新

## 概述

CLI **0.166.183**、Open VSX **0.37.219** 和 JetBrains **0.4.233** 均已公开并完成下载核验。两个插件都推荐 CLI **0.166.183**。npm 下载包的 SHA-256 和 SHA-512 与发布制品一致，JetBrains 商店包内 637 项与正式构建一致。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.183) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.219) · [JetBrains Marketplace](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1234995) · [发布核验](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release183-public/publication.json)

## 使用示例

```sh
npm i -g chainlesschain@0.166.183 --registry https://registry.npmjs.org
chainlesschain --version
chainlesschain doctor
```

重启使用 CLI 的编辑器或终端，使已运行的进程加载新版本。`chainlesschain doctor` 可核对编辑器调用的 CLI 路径和版本。

## 核心特性

- **LK 响应超时**。CLI 在尚未输出可见内容且响应未完成时，可以重试一次超时的模型请求。
- **重复读取与搜索**。文件交付任务在重复获得相同证据时暂停重复搜索或读取，让代理根据已取得的证据继续写入、验证，或报告还缺少的信息。搜索上下文参数超限时会显示具体参数及允许范围。
- **任务工作日志**。同一个 Git 或子进程错误经过多条输出路径上报时，工作日志保留去重后的诊断，给不同的失败证据留出空间。

## 系统架构

模型请求层在当前模型步骤内重试。文件交付运行时按照是否发现新证据或写入文件判断进展。独立验收继续检查基线与行为对照，新增生成指导要求候选在行为被改变时触发有效断言。 [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-10-183.html)

## 配置参考

LK 默认等待 60 秒后重试符合条件的响应超时。启动 CLI 前设置 `CC_LK_RETRY_SECONDS=20` 可改为 20 秒。下一轮 VERIFY01 可显式选择 60 个模型轮次和 72 次实际请求的 LK 配置，上下文使用供应商限额。 [LK 配置](https://github.com/longfa/chainlesschain/blob/main/docs/configuration/lk-api-channel.md)

## 性能指标

`0.166.182` 的 36+9 测试合并替代宿主补跑后通过 **27/45**，其中正式任务 **24/36**，首次运行 **3/9**。`0.166.183` 的实际全量任务通过率待测。 [失败原因与回放](https://github.com/longfa/chainlesschain/blob/06ea303477d5137af69ef0e220107214ffd95812/docs/research/cli/verify01-lk-public182-20261209/failure-summary.md)

## 测试覆盖

CLI 发布提交为 `b8922b06be1f1aedc864b2da8bba55b0a74f3164`。Linux 和 Windows 的 CLI CI、CLI Strict Sandbox 均已通过。npm 门禁回执记录了因运行器容量延后的 macOS 检查。离线回放覆盖响应头超时、正文停滞、重试次数上限和可见输出保留。 [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/48442911070) · [CLI Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/48442910767) · [npm 门禁回执](https://github.com/longfa/chainlesschain/actions/runs/48456916545/artifacts/16360075517)

## 安全考虑

已完成的工具操作继续保留，超时尝试的用量在日志中标为未确认。发布状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。

## 故障排查

升级后 IDE 仍显示旧版本时，用 `chainlesschain doctor` 核对 CLI 路径，再重启 IDE。取消任务可结束等待中的 LK 重试。

## 关键文件

- `packages/cli/src/runtime/agent-core.js` 处理代理模式的请求重试和任务进展。
- `docs/research/cli/evidence/release183-public/publication.json` 记录发布提交、公开制品及验证结果。

## 相关文档

[CLI 运行时现状](./cli-runtime-current) · [IDE 任务记录](./ide-task-worklog)
