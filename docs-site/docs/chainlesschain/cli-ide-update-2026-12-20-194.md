# CLI 0.166.194 和 IDE 插件升级指南

CLI **0.166.194** 与 Open VSX **0.37.230** 已发布。[JetBrains **0.4.244** 已上传](https://github.com/chainlesschain/chainlesschain/actions/runs/50596977875/job/156130641418)，商店公开核验完成前，下载链接仍指向 **0.4.243**，该版推荐 CLI **0.166.193**。下方命令适用于 CLI 和 VS Code 用户。新版桌面端区分并行工具调用，修复了循环错误对象导致日志处理失败的问题。

## 安装

```bash
npm i -g chainlesschain@0.166.194 --registry https://registry.npmjs.org
cc --version
cc doctor
```

重启终端或 IDE，确认版本为 `0.166.194`。如果系统把 `cc` 识别为 C 编译器，请改用 `chainlesschain --version` 和 `chainlesschain doctor`。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.194) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.230) · [JetBrains](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1239330) · [IDE 安装](./ide-plugin)

[桌面版 v5.0.3.148](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.148) 提供 Windows、Linux 和 macOS 安装包。macOS 请按 Intel 或 Apple Silicon 选择。Windows 安装包无发布者代码签名，macOS 安装包未启用 Apple Developer ID 签名和公证。移动端继续下载 [v5.0.3.145](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.145)。 [桌面发布配置](https://github.com/chainlesschain/chainlesschain/blob/e5f5a57a0e33d7452b7b1b625efdefd590239232/.github/workflows/release.yml)

## 运行时变化

在项目根目录运行 `chainlesschain review high --paths src/ --json`，可将差异输入限定在 `src/`，包括该目录内尚未跟踪的新文件。先核对退出码和 `complete`。如果审阅未完成，请查看 `failures`，即使 `findings` 为空也可能有文件未审阅。路径选项不改变工具权限。

两款 IDE 的 `/review` 会把指定范围交给聊天助手，并要求只读检查。需要由 Git 筛选差异时，请使用上面的 CLI 命令。VS Code 批量接受两份改动时，若只保存了一份，结果会显示 `partial` 和 `1/2`。请检查失败文件，在关闭编辑器前另存仍需保留的内容。

## 会话恢复

- 同名工具并行执行时，Web 和桌面端按调用标识展示结果。旧会话缺少标识、无法判断结果归属时，相关记录保留待确认状态。
- 上下文压缩后，可以从保留的文件游标续读。已授权修改的草稿若退出上下文，可在文件版本不变时恢复一次有界片段。若文件已经变化，请重新定位后再读。MCP 服务在发现工具时短暂失败，后续输入可触发重试。已执行的工具操作不会自动重放。

## 验证范围

本轮获授权的 VERIFY01 36+9 使用预发布包。合并两项补跑后，44 项已计分，首稿通过 **32/44**，首次修正后累计 **40/44**，第二次修正后累计 **44/44**。Linux CLI 首次安装在原轮耗尽 72 次请求未交稿，单列待定。[单题复测](https://github.com/longfa/chainlesschain/actions/runs/50587270351)使用修复包，第 6 次请求就保存了稿件，首稿被拒收，一修通过。两轮成绩分别记录。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [原始判定与补跑](https://github.com/longfa/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/cli-ide/evidence/codex-claude-20261220/release-validation.md) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-20-194.html)

[另外复测的 12 个任务](https://github.com/longfa/chainlesschain/blob/7b84280c747f5a661d3e383cc583dec000fc5c7f/docs/research/cli-ide/evidence/codex-claude-20261220/subset-review.md)都曾在原轮修改后通过。此次 7 个首稿通过，2 个一修通过，2 个二修通过，分支历史测试 `verify-08` 三修后仍未通过。这个子集只选了原来需要修改的任务。
