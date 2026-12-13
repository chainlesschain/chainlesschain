# CLI 0.166.171 与 IDE 升级说明

## 概述

CLI **0.166.171**、Open VSX **0.37.207** 和 JetBrains **0.4.219** 已公开。两个插件都推荐此 CLI。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.171) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.207) · [JetBrains 0.4.219](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1231387)

## 使用示例

```sh
npm i -g chainlesschain@0.166.171 --registry https://registry.npmjs.org
cc --version
cc doctor
```

更新插件后重启 IDE。在插件的 Doctor 界面核对实际运行的 CLI 路径和版本。 [独立核验](https://github.com/longfa/chainlesschain/actions/runs/46971665449)

在聊天中输入 `/model` 可为下一轮选择模型。继续预算停止的任务前，可以先在原会话中检查已保存的文件。

## 核心特性

- 长任务连续读取文件时，CLI 会根据剩余轮次提醒保存。如果预期文件已由当前任务修改，CLI 可在已有预算内请求一次交付摘要。这次请求只生成文字。
- VS Code 会把已保存文件的提示和停止原因一起显示。切回同一会话时仍能看到这些文件。选择准备继续可以填入空白草稿，检查后再发送。
- JetBrains 会分别展示助手的部分回复和预算停止原因。使用轮次或费用额度结束时，可以在同一会话中核对状态和诊断。

## 系统架构

CLI 在工作区检查预期文件的改动。VS Code 将文件清单和停止原因写入会话转录。JetBrains 按事件分别展示回复、诊断和任务状态。

## 配置参考

如果有多个 CLI 安装，按 IDE 的 Doctor 显示的路径找到实际运行的副本。在对话中使用 `/model` 只改变下一轮的模型选择。

## 性能指标

交付摘要最多使用当前任务已有的一轮，请求不开放工具。已核验的 npm 压缩包为 9,729,715 字节。

## 测试覆盖

公开版 CLI 0.166.170 的 VERIFY01 共 45 项，40 项完成生成，31 项严格通过。35 项在原计划操作系统上执行。10 项计划在 macOS 上执行的 CLI 和 VS Code 用例在 Windows 或 Linux 补测。修复候选复测了 Windows JetBrains 和 Linux VS Code 的读取循环，两项均完成生成和独立验收。 [36+9 逐项结果](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/verify01-lk-public170-20261202/README.md) · [Linux VS Code 复测](https://github.com/longfa/chainlesschain/actions/runs/46924948839) · [Intel Mac JetBrains 复测](https://github.com/longfa/chainlesschain/actions/runs/46924951386)

两个 IDE 发布工作流均通过 Linux、Windows 和 macOS 宿主测试。

CLI CI 与 Strict Sandbox 的 Linux、Windows 检查已通过。npm 门禁凭证记录了因宿主容量而暂缓的 macOS 检查。 [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/46963890259) · [来源与公开包回读](https://github.com/longfa/chainlesschain/actions/runs/46971665449) · [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/46972155218) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/46972154626) · [发行证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release171-public/publication.json)

## 安全考虑

付费准入状态为 `NOT_PAID_READY`，原生准入状态为 `NOT_ADMITTED`，自动晋升为 `HOLD`。

## 故障排查

- 升级后仍显示旧版本时，重启宿主并检查 Doctor 中的 CLI 路径。
- 继续预算停止的任务前，检查原会话列出的文件、差异和本地验证结果。测试结果以实际执行回执为准。

## 关键文件

- `packages/cli/src/lib/native-delivery-recovery.js` 检查长任务的保存进度。
- `packages/vscode-extension/src/chat/transcript-sync.js` 同步会话转录。
- `packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/ChatEvents.java` 映射 IDE 中的任务事件。

## 相关文档

- [CLI 安装指南](./installation)
- [IDE 插件指南](./ide-plugin)
- [任务输入与恢复](./agent-input-and-recovery)
- [交付恢复与 IDE 诊断设计](https://design.chainlesschain.com/release-runtime-update-2026-12-03-171.html)
