# CLI 0.166.188 与 IDE 配套更新

> 这是 0.166.188 的历史记录。[查看 0.166.189 的更新与验证范围](./cli-ide-update-2026-12-17-189)

CLI **0.166.188** 已在 npm 公开。GitHub Actions 核验了下载包和来源签名，Linux 和 Windows 发布门禁已通过。由于 GitHub 托管 macOS runner 容量不足，CLI npm 发布的 macOS 检查已按流程延期。Agent Protocol **0.1.14** 和 Agent SDK **0.2.19** 沿用已验证的公开包。[CLI 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/49312126592) · [npm 回读](https://github.com/chainlesschain/chainlesschain/actions/runs/49312126592/artifacts/16791659469) · [发布门禁](https://github.com/chainlesschain/chainlesschain/actions/runs/49312126592/artifacts/16788419736)

## 安装

```sh
npm i -g chainlesschain@0.166.188 --registry https://registry.npmjs.org
cc --version
cc doctor
```

安装后重启调用 CLI 的终端或编辑器。两个配套扩展均已公开且可下载，推荐使用 CLI `0.166.188`。[npm](https://www.npmjs.com/package/chainlesschain/v/0.166.188)

| 插件             | 配套版本 | 发布记录                                                                                    | 商店                                                                                          |
| ---------------- | -------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| VS Code 兼容扩展 | 0.37.224 | [GitHub Actions](https://github.com/chainlesschain/chainlesschain/actions/runs/49356656822) | [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide)                  |
| JetBrains 插件   | 0.4.238  | [GitHub Actions](https://github.com/chainlesschain/chainlesschain/actions/runs/49356656869) | [JetBrains Marketplace](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide-bridge) |

## 运行时变化

普通 CLI Agent 任务默认不限模型轮次。输入任务后，Agent 自动执行下一项已授权操作。任务有检查清单时，Agent 按清单推进并核验交付，遇到阻塞会报告未完成项。显式轮次、费用、会话预算和权限设置继续生效。

VERIFY01 更新了 36 道普通任务和 9 道首次安装任务，以自动推进和最终交付证据为验收依据。诊断保留独立的请求次数和时间限制，只有独立验收确认失败后才将交付交回原入口修正。新题全量模型验收待测，发布状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。

[CLI 配置](./cli-setup) · [IDE 配置](./ide-plugin) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-15-188.html)
