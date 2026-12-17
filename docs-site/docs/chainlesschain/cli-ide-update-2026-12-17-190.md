# CLI 0.166.190 与 IDE 升级指南

CLI **0.166.190** 配套 Open VSX **0.37.226** 和 JetBrains **0.4.240**。渠道状态已于 2026-12-17 核对。

## 安装

```sh
npm i -g chainlesschain@0.166.190 --registry https://registry.npmjs.org
cc --version
cc doctor
```

确认版本为 `0.166.190`。如果 `cc` 指向系统编译器，改用 `chainlesschain --version`。插件更新后请重启编辑器，在集成终端再次检查版本。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.190)

| 渠道                  | 配套版本 | 状态   | 入口                                                                                                                                                                                                                           |
| --------------------- | -------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Open VSX              | 0.37.226 | 已公开 | [已核验下载](https://open-vsx.org/api/chainlesschain/chainlesschain-ide/0.37.226/file/chainlesschain.chainlesschain-ide-0.37.226.vsix) · [发布记录](https://github.com/chainlesschain/chainlesschain/actions/runs/50002468878) |
| JetBrains Marketplace | 0.4.240  | 已公开 | [已核验下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1238345) · [发布记录](https://github.com/chainlesschain/chainlesschain/actions/runs/50002617892)                                                  |

本次 VS Code 扩展通过 Open VSX 发布。使用微软扩展商店的编辑器也可从上表下载 VSIX，再运行“从 VSIX 安装”。

## 运行时变化

- 文件读取和搜索结果可供后续工具继续使用。CLI 核对最新草稿并保留带符号的零和非有限数等预检诊断。 最新草稿发生变化后，Agent 会重新预检。写入被拒绝时，提示会说明对应的工具调用。

- 大文件搜索和读取可以分页。上下文压缩后，Agent 能从上次的游标继续读取。无 BOM 的 UTF-16LE 文件需要指定 `encoding: "utf16le"`，编辑前请另存为 UTF-8。
- Web 聊天和 Cowork 会在当前标签页保留发送失败的草稿。连接中断且无法确认是否送达时，请先核对会话记录，再决定是否重发。
- VS Code 的 LK 账户面板可查看余额、用量和模型价格。JetBrains 将服务商错误与已生成的回答分开显示，方便定位失败原因。

## 验证范围

[发布凭据](https://github.com/chainlesschain/chainlesschain/actions/runs/49998879009/artifacts/17091112592)

CLI CI 和 CLI Strict Sandbox 的 Linux 与 Windows 检查全部通过，macOS 检查因托管容量不足延后，延期项已记入 npm 发布凭据。 [CLI 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/49998879009) · [npm 回读](https://github.com/chainlesschain/chainlesschain/actions/runs/49998879009/artifacts/17091112592) · [发布门禁](https://github.com/chainlesschain/chainlesschain/actions/runs/49998879009/artifacts/17089884149)

五项后续任务均已通过独立验收。本版包含对应修复。原 VERIFY01 候选包保留 40/45，后续通过回执对应两组构建。 [验收记录](https://github.com/longfa/chainlesschain/blob/0817ef3a6de56a5eac102d4efb180570f252b511/docs/research/cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-16.md)

自动晋升保持 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [CLI 配置](./cli-setup) · [IDE 配置](./ide-plugin) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-17-190.html)
