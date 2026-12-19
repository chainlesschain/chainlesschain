# CLI 0.166.193 和 IDE 插件升级指南

CLI **0.166.193** 配套 Open VSX **0.37.229** 和 JetBrains **0.4.243**。桌面版 **v5.0.3.147** 提供 Windows、macOS 和 Linux 安装包，移动端可继续下载 **v5.0.3.145**。

## 安装

```bash
npm i -g chainlesschain@0.166.193 --registry https://registry.npmjs.org
cc --version
cc doctor
```

重启终端或 IDE 后，确认 CLI 显示 `0.166.193`。如果 `cc` 指向系统 C 编译器，请运行 `chainlesschain --version`。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.193) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.229) · [JetBrains](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1239330) · [IDE 安装](./ide-plugin)

桌面包和移动包从各自的发行页下载。macOS 提供 Intel 和 Apple Silicon 安装文件。 [桌面安装包](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.147) · [移动端安装包](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.145)

Windows 和 macOS 安装包使用常规 CI 发行配置。Windows 安装包无发布者代码签名，macOS 安装包未启用 Apple Developer ID 签名和公证。 [桌面发布配置](https://github.com/chainlesschain/chainlesschain/blob/1fb18134dddf9b60b10ed955b9f266aaae547051/.github/workflows/release.yml)

## 运行时变化

- CLI、VS Code 和 JetBrains 共用的 VERIFY01 验收反馈保留差异处相邻的断言行。字段互换时，反馈同时显示移动的字段和相邻字段。
- 历史回退题面明确区分可见消息数、当前历史上界和回退后的截断位置。结构化表单题面明确字段顺序、枚举控件和可选字段。JetBrains 对应首次安装样本同步采用修订后的描述。
- 36+9 默认关闭。明确授权后，首轮交付独立计分。上一份交付被独立验收拒绝后，同一原生入口可按反馈修正，最多三次。供应商或基础设施中断单独记录和重试。

第 23 版的三个定向样本首轮通过 **2/3**，第二轮修正后累计 **3/3**。两个 Windows 原生入口的隔离预检处于 `unsupported-host`。本次发布未运行完整 36+9，自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [工程复盘与独立验收](https://github.com/longfa/chainlesschain/blob/1cb770ce3ca8cd880875dc5db57c8530e066eeb1/docs/research/cli/evidence/verify01-errata22-preflight-review.md) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-19-193.html)
