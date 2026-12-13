# CLI 0.166.186 与 IDE 配套更新

CLI **0.166.186** 已在 npm 公开。独立回读确认下载字节和签名溯源均与正式制品匹配。配套插件是 Open VSX **0.37.222** 和 JetBrains **0.4.236**，两者都推荐此 CLI 版本。插件商店状态见发布记录。[npm 独立回读](https://github.com/longfa/chainlesschain/actions/runs/49061123177/artifacts/16653494073) · [发布记录](https://github.com/longfa/chainlesschain/tree/release/cli-0.166.186-docs/docs/research/cli/evidence/release186-public)

## 安装

```sh
npm i -g chainlesschain@0.166.186 --registry https://registry.npmjs.org
cc --version
cc doctor
```

安装后重启调用 CLI 的终端或编辑器。[npm](https://www.npmjs.com/package/chainlesschain/v/0.166.186) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.222) · [JetBrains Marketplace](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide-bridge)

## 运行时变化

CLI 支持分页搜索源码并恢复局部文件内容。上下文移除源文件片段后，读取保护会提示可恢复的范围。授权搜索还可在恢复提示中继续使用已有分页游标。两个 IDE 插件会显示更具体的交付预检错误。VERIFY01 会在结束前复查更新后的草稿，并可将独立拒绝的稿件交回同一入口修正，最多两次。

有一项 Linux CLI 首装回放发现，被压缩掉的搜索结果可能在送达模型前被计入重复记录。针对这一问题的 CLI 修复已进入 0.166.187 候选。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。[复现与修复](https://github.com/longfa/chainlesschain/commit/04676c05d7bb11895fe7ff2fb075902ca2f9eeef)

## 验收

36+9 共 45 个计划槽位，归因与原稿复验后通过 **38/44 个已计分样本（86.4%）**，有 6 项失败及 1 项因 Maven 限流中断。原生 macOS 样本位置由 Windows 或 Linux 的对应入口代跑。CLI 发布检查在 Linux 和 Windows 通过，npm 门禁回执记录了因托管容量延后的 macOS 作业。配套 IDE 的原提交通过独立的扩展验证。[逐项归因](https://github.com/longfa/chainlesschain/blob/release/cli-0.166.186-docs/docs/research/cli/evidence/release186-public/verify01-disposition.md) · [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/49010963560) · [Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/49010963990) · [IDE 验证](https://github.com/longfa/chainlesschain/actions/runs/49010908791)

[CLI 配置](./cli-setup) · [IDE 配置](./ide-plugin)
