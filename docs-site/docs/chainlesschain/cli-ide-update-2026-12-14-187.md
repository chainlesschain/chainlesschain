# CLI 0.166.187 与 IDE 配套更新

CLI **0.166.187** 已在 npm 公开。上游 GitHub Actions 在同一提交上验证了 Linux、Windows 和 macOS 的发布门禁，并回读了 npm 下载字节和签名。Agent Protocol **0.1.14** 和 Agent SDK **0.2.19** 已通过公开下载和签名验证。[CLI 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/49200567277) · [npm 回读](https://github.com/chainlesschain/chainlesschain/actions/runs/49200567277/artifacts/16720427093)

## 安装

```sh
npm i -g chainlesschain@0.166.187 --registry https://registry.npmjs.org
cc --version
cc doctor
```

安装后重启调用 CLI 的终端或编辑器。配套插件推荐使用此 CLI 版本。按下方工作流和商店页面核对公开安装状态。[npm](https://www.npmjs.com/package/chainlesschain/v/0.166.187)

| 插件             | 配套版本 | 发布记录                                                                                    | 商店                                                                                          |
| ---------------- | -------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| VS Code 兼容扩展 | 0.37.223 | [GitHub Actions](https://github.com/chainlesschain/chainlesschain/actions/runs/49234521868) | [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide)                  |
| JetBrains 插件   | 0.4.237  | [GitHub Actions](https://github.com/chainlesschain/chainlesschain/actions/runs/49234522093) | [JetBrains Marketplace](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide-bridge) |

## 运行时变化

在 IDE 中可以给仍在运行的轮次发送引导消息，分页查看当前工作区的任务，以及在差异审批过时时保留期间的编辑。CLI 搜索恢复只把已实际交给模型的结果计入重复检测。主动启用 VERIFY01 的运行可以独立验收已保存的测试稿，并在每次独立拒绝后交回原入口修正，最多两次。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。

[CLI 配置](./cli-setup) · [IDE 配置](./ide-plugin)
