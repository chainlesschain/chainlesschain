# CLI 0.166.185 与 IDE 配套更新

## 概述

CLI **0.166.185** 已在 npm 公开。独立回读确认公开安装包与正式制品字节一致，签名溯源与发布提交匹配。Open VSX **0.37.221** 已上架，公开下载与正式 VSIX 字节一致。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.185) · [npm 独立回读](https://github.com/longfa/chainlesschain/actions/runs/48895043949/artifacts/16579349458) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.221)

Open VSX **0.37.221** 和 JetBrains **0.4.235** 均推荐 CLI `0.166.185`。JetBrains **0.4.235** 已在 Marketplace 上架，公开下载中的插件文件与正式制品内容一致。 [JetBrains 下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1235884) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/48895170069)

## 使用示例

```sh
npm i -g chainlesschain@0.166.185 --registry https://registry.npmjs.org
cc --version
cc doctor
```

安装后重启正在调用 CLI 的终端或编辑器。

## 核心特性

CLI 在后台命令非零退出时返回退出信息，命令输出仍可分页读取。VS Code 和 JetBrains 插件在聊天面板显示命令失败和关键输出。

## 系统架构

CLI 通过 `check_shell` 返回后台进程的状态、退出码和分页输出。两个插件将工具结果映射为聊天事件。搭配旧 CLI 时，插件仍可根据进程状态识别失败。

## 配置参考

命令失败显示随配套版本启用。可以在 IDE 设置中指定 CLI 的可执行文件路径。 [CLI 配置](./cli-setup) · [IDE 插件](./ide-plugin)

## 测试覆盖

CLI 发布提交 `3faa8ef57a9d953c1b8bf12d98aaf4bfca1fdb70` 的 CLI CI 和 Strict Sandbox 均通过 Linux、Windows 检查。macOS 作业因托管运行器容量延后，具体作业已记录在 npm 发布门禁回执。 [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/48878019675) · [Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/48878019638) · [门禁回执](https://github.com/longfa/chainlesschain/actions/runs/48873483765/artifacts/16577926199)

JetBrains 的 macOS 首轮验收测得等待输入状态显示 P95 为 2,437 毫秒（2024.2）和 2,120 毫秒（2025.2），均超出 2,000 毫秒门限。使用原提交和同一门限复跑，结果分别为 1,568 和 1,512 毫秒，恢复与停止验证也均通过。 [2024.2 复跑回执](https://github.com/longfa/chainlesschain/actions/runs/48895170069/artifacts/16584423361) · [2025.2 复跑回执](https://github.com/longfa/chainlesschain/actions/runs/48895170069/artifacts/16583194538)

## 性能指标

VERIFY01 独立验收可把失败反馈交给原宿主修正一次，并复验修订版。最近一次全量实测使用 CLI **0.166.184**，严格通过 **28/45**，其中维护任务 **25/36**，独立首次安装 **3/9**。CLI **0.166.185** 全量结果待测，自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [逐项复验](https://github.com/longfa/chainlesschain/blob/138a698812/docs/research/cli/verify01-lk-public184-20261211/repair-20261212.md)

## 安全考虑

命令获准后发生的启动错误保留系统错误码，沙箱拦截则保留拒绝原因。IDE 聊天面板显示有长度上限的命令输出。

## 故障排查

若宿主显示旧版本，使用 `cc doctor` 核对实际调用的可执行文件路径。测试返回非零退出码时，查看面板中的输出定位失败断言。看到沙箱拒绝时，查看权限提示和对应的拒绝原因。

## 关键文件

[CLI 命令执行](https://github.com/longfa/chainlesschain/blob/3faa8ef57a9d953c1b8bf12d98aaf4bfca1fdb70/packages/cli/src/runtime/agent-core.js) · [VS Code 聊天事件](https://github.com/longfa/chainlesschain/blob/3faa8ef57a9d953c1b8bf12d98aaf4bfca1fdb70/packages/vscode-extension/src/chat/chat-events.js) · [JetBrains 聊天事件](https://github.com/longfa/chainlesschain/blob/3faa8ef57a9d953c1b8bf12d98aaf4bfca1fdb70/packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/ChatEvents.java)

## 相关文档

[安装指南](./installation) · [CLI Agent](./cli-agent)
