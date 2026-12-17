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

- **导入提示。** 如果编辑后看到某个名称未导出的提示，检查相对路径、目标文件和导出的名称。命名导入诊断依赖目标模块已有的完整授权读取记录。修正后运行项目实际的测试或类型检查。
- **写入被拒绝。** 查看提示中对应的文件和工具调用，确认请求的操作与工作区授权范围。需要扩大范围时，可在 IDE 中对该次操作明确授权。
- **草稿预检。** 启用签名预检的 VERIFY01 任务会重新检查修改后的草稿，并为当前文件版本保留检查结果。计价诊断保留带符号的零和非有限数，独立验收时应以最终交付文件为准。
- **大文件续读。** 可以沿用上一页的游标继续搜索和读取，显式指定的行范围会保留。无 BOM 的 UTF-16LE 文件需要指定 `encoding: "utf16le"`，编辑前请另存为 UTF-8。
- Web 聊天和 Cowork 会在当前标签页保留发送失败的草稿。连接中断且无法确认是否送达时，请先核对会话记录，再决定是否重发。
- VS Code 的 LK 账户面板可查看余额、用量和模型价格。JetBrains 将服务商错误与已生成的回答分开显示，方便定位失败原因。

## 验证范围

[三渠道下载核验](https://github.com/longfa/chainlesschain/blob/3f5491ef090b20759470b64c3cb09fbadc5bb453/docs/research/cli/evidence/release190-public/publication.json)

CLI CI 和 CLI Strict Sandbox 的 Linux 与 Windows 检查全部通过，npm 凭据记录了 macOS 延期。两款 IDE 通过完整平台检查，JetBrains 另外通过六个真实宿主的会话和停止测试。[CLI 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/49998879009) · [发布门禁](https://github.com/chainlesschain/chainlesschain/actions/runs/49998879009/artifacts/17089884149)

五项后续任务分两组构建完成独立验收，修复随本版发布。原 VERIFY01 候选的完整轮次为 40/45，其中独立首装 9/9。[验收记录](https://github.com/longfa/chainlesschain/blob/3f5491ef090b20759470b64c3cb09fbadc5bb453/docs/research/cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-16.md#五项独立复测和共用运行时修复)

自动晋升保持 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [CLI 配置](./cli-setup) · [IDE 配置](./ide-plugin) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-17-190.html)
