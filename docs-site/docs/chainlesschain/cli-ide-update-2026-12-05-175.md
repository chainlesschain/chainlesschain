# CLI 0.166.175 和 IDE 配套升级

## 概述

CLI **0.166.175**、Open VSX **0.37.211** 和 JetBrains **0.4.223** 已公开。两个插件都推荐 CLI 0.166.175。

[npm](https://www.npmjs.com/package/chainlesschain/v/0.166.175) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.211) · [JetBrains 下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1232700)

## 使用示例

```bash
npm i -g chainlesschain@0.166.175 --registry https://registry.npmjs.org
cc --version
cc doctor
```

更新 CLI 后重启 IDE，在 Doctor 中核对宿主实际使用的可执行文件路径和版本。

## 核心特性

- 供应商响应流中断且未返回用量时，CLI 和配对的 VS Code 插件会提示用量未确认。中断的请求不会自动重发。
- VS Code 会暂停循环发送并保留会话。
- 显式启用 VERIFY01 的会话在交付前检查已保存的 JavaScript 测试。Windows 验收宿主在原有时限内等待已经核验的子进程退出。

## 系统架构

CLI 与插件通过 JSON 行协议交换运行状态。交付预检按文件内容检查 JavaScript 语法和未声明标识符。独立验收记录普通异常、断言失败以及测试漏掉行为变化的结果。

## 配置参考

输入 `/model` 可以选择下一轮请求的模型。配置了多个 CLI 副本时，以对应 IDE 的 Doctor 输出为准。

## 性能指标

交付预检和一次修正共用当前回合预算。完整 36+9 首次通过率和端到端耗时将在相同宿主与任务条件下复测。

## 测试覆盖

公开 CLI 0.166.174 的 36+9 评测首次严格通过 35/45，独立首次运行通过 5/9。八项候选测试修复在断网 Docker 回放中全部通过。0.166.175 的下一轮完整首过结果待实测。

两套 npm 门禁的 Linux、Windows 和 macOS 作业均通过。 [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/47499252810) · [npm 独立回读](https://github.com/longfa/chainlesschain/actions/runs/47501202511) · [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/47501415812) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/47501415511)

## 安全考虑

发行限制为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋升 `HOLD`。

## 故障排查

- 升级后仍显示旧版本时，重启 IDE 并检查 Doctor 的版本和路径。
- VS Code 提示用量未确认时，先在原会话查看请求状态，确认后再决定是否重新提交。

## 关键文件

- `packages/cli/src/lib/native-candidate-static-preflight.js` 检查待交付测试。
- `packages/cli/src/lib/native-delivery-recovery.js` 处理回合预算内的交付恢复。
- `packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/AgentChatSession.java` 管理 JetBrains 的 Agent 会话。

## 相关文档

- [CLI 安装指南](./installation)
- [IDE 插件指南](./ide-plugin)
- [交付预检与供应商中断设计](https://design.chainlesschain.com/release-runtime-update-2026-12-05-175.html)
