# CLI 0.166.182 与 IDE 插件升级

## 概述

CLI **0.166.182**、Open VSX **0.37.218** 和 JetBrains **0.4.232** 均已公开并完成下载核验。两个插件都推荐 CLI **0.166.182**。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.182) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.218) · [JetBrains](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1234840)

## 使用示例

```bash
npm i -g chainlesschain@0.166.182 --registry https://registry.npmjs.org
cc --version
cc doctor
```

重启 IDE 后，核对插件启动的 CLI 版本和路径。

## 核心特性

- LK 连接尚未建立或返回 HTTP 503、529 时，CLI 会等待后重新发起当前模型请求，保留任务进度和已确认的工具结果。
- 单个文件的读取结果无法交付时，CLI 会请求较短的版本化片段，再从已确认的任务进度继续。跨文件有进展的任务可以继续执行。
- 上下文仍能覆盖当前任务时，CLI 跳过会产生同样内容的自动压缩。Windows 上也会处理继承的不可用盘符，减少命令和停止钩子因 PATH 初始化失败而中断。

## 系统架构

IDE 使用同一 CLI 处理模型请求、任务恢复和工具执行。部署到指定域名时，CLI 会从项目脚本、配置或 SSH 别名解析服务器与应用，通过已知 SSH 主机执行部署，再通过指定域名验证应用。[SSH 修改](https://github.com/longfa/chainlesschain/commit/077aa2c364)

主线 `2370a82ce3` 在恢复任务时优先检索相关文件的位置、片段范围和版本。公开版 CLI 的构建提交为 `1ca0bf1604`。 [任务记录和恢复](./ide-task-worklog)

## 配置参考

LK 默认每隔 60 秒重试符合条件的请求。在启动 CLI 前设置 `CC_LK_RETRY_SECONDS=20` 可改为 20 秒。服务端返回更长的 `Retry-After` 时，以服务端为准。[LK 配置](https://github.com/longfa/chainlesschain/blob/main/docs/configuration/lk-api-channel.md)

## 性能指标

对四个实际项目的 66 份会话账本复查发现，1,402 条压缩记录中有 205 条产出完全相同的内容，约占用 26.4 MiB 重复账本空间。此版跳过符合该条件的自动压缩。

## 测试覆盖

CLI 精确发布提交通过 Linux 与 Windows 的 CLI CI 和 Strict Sandbox。npm 发布回执记录因运行器容量延后的 macOS 检查。两款 IDE 插件均通过 Linux、Windows 和 macOS 验证。 [发布回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release182-public/publication.json)

上一轮 VERIFY01 历史结果为 30/45，其中普通任务 27/36，独立首次运行 3/9。本轮复查了 15 个失败样本，修正了可复现的用例和验收问题，并记录了 LK 流式失败及 JetBrains Gradle 限流的具体阶段。当前保留逐项复验结果和上一轮全量成绩，未执行新的付费 45 项全量评测。新评测使用服务商的上下文限额并保留每次请求的用量和错误。[复核与重放证据](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-candidate181-20261207)

## 安全考虑

CLI 仅自动重试连接尚未建立或收到明确临时错误的 LK 请求。已发出的流式请求中途断开时，CLI 保留失败阶段和已确认的进度。SSH 核对服务器主机身份。发布状态为 `NOT_PAID_READY`、`NOT_ADMITTED`、`HOLD`。

## 故障排查

取消任务会结束等待中的 LK 重试。使用 `cc doctor` 核对 IDE 调用的 CLI。如果 `cc` 指向系统的 C 编译器，使用 `chainlesschain --version` 查看完整命令的版本。

## 关键文件

- `docs/configuration/lk-api-channel.md` 说明 LK 连接、重试和用量查询。
- `docs/research/cli/evidence/release182-public/publication.json` 记录公开包、签名与各平台验证。

## 相关文档

- [CLI 安装与初始化](./cli-setup)
- [IDE 插件使用说明](./ide-plugin)
- [发布回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release182-public/publication.json)
