# CLI 0.166.171 的交付收尾与 IDE 停止诊断

CLI **0.166.171**、Open VSX **0.37.207** 和 JetBrains **0.4.219** 已公开。两个插件都推荐此 CLI。 CLI 和两款 IDE 的发行标签都绑定提交 `5c8d1d1ab902ff9c11486d119aa5d133e5b5106c`。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.171) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.207) · [JetBrains 0.4.219](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1231387)

## CLI 状态与轮次

`native-delivery-recovery.js` 在只读探索期间可以在剩余 6 轮时提示一次，并在文件仍未保存时于剩余 2 轮再次提示。每次复查使用工作区中预期文件的当前状态。

`agent-core.js` 在读取循环停滞或连续读取后只剩最后一轮时核对交付回执。只有本轮已改动全部预期文件且当前没有待完成的写入、子任务或其他需要继续执行的步骤，才可使用已有的一轮请求交付摘要。摘要请求隐藏工具。模型输出被截断、继续请求工具或者没有文字时，保留该任务的失败原因。

收尾请求沿用既有提供方、轮次、请求预算和用量结算。提示只加入固定指令和预期文件已有改动的判断。最近的工具结果可能随既有上下文到达已选提供方。工作区回执核实文件身份和改动状态，独立验收负责确定候选交付是否符合要求。

下一轮模型仍由正常的模型选择流程决定。用户可以在继续任务前用 `/model` 选择后续模型。

## IDE 投影

VS Code 宿主把已保存文件列表随停止诊断写入同一会话的转录。Webview 重新显示该会话时按转录恢复提示。准备继续按钮遵循现有草稿约束和显式发送操作。

JetBrains 把助手回复、终止诊断和轮次或费用状态分别映射到会话。带持久回复引用时，宿主保留事件映射已给出的交付诊断。共享协议回归对照最终的用户可见文本和顺序。

## 回归与发布证据

公开包的 VERIFY01 36+9 各有独立结果。严格通过 31 项，分为 24 个常规任务和 7 个首次运行。Windows JetBrains `verify-21` 与 Linux VS Code `verify-32` 在候选包上完成交付并通过独立复测。连续读取和最后一轮的边界由固定输入回放覆盖。[36+9 逐项结果](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/verify01-lk-public170-20261202/README.md) · [Linux VS Code 复测](https://github.com/longfa/chainlesschain/actions/runs/46924948839) · [Intel Mac JetBrains 复测](https://github.com/longfa/chainlesschain/actions/runs/46924951386)

CLI CI 与 Strict Sandbox 的 Linux、Windows 检查已通过。npm 门禁凭证记录了因宿主容量而暂缓的 macOS 检查。 [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/46963890259) · [来源与公开包回读](https://github.com/longfa/chainlesschain/actions/runs/46971665449) · [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/46972155218) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/46972154626) · [发行证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release171-public/publication.json)

付费准入状态为 `NOT_PAID_READY`，原生准入状态为 `NOT_ADMITTED`，自动晋升为 `HOLD`。

## 相关文档

- [CLI 与 IDE 升级说明](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-03-171.html)
- [CLI 当前运行设计](./cli-runtime-current)
