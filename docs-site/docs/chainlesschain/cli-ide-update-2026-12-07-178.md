# CLI 0.166.178 与 IDE 插件升级说明

## 概述

CLI **0.166.178** 与 Open VSX **0.37.214** 已公开。JetBrains **0.4.228** 已上架并通过下载核验。 两个新版插件都推荐 CLI **0.166.178**。

## 使用示例

```sh
npm i -g chainlesschain@0.166.178 --registry https://registry.npmjs.org
cc doctor
```

安装后重启编辑器或终端宿主。Windows 全新安装验证返回 `0.166.178`，并核对了直接依赖版本。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.178) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.214) · [JetBrains 公开下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233227)

## 核心特性

- 明确启用 VERIFY01 后，CLI 可复核修正后的候选文件。冻结检查通过且文件摘要一致时，最后一轮用于提交结果。重复搜索会触发定向修正，已声明文件仍可读写。
- VS Code 在空工作区也能校验图片附件、生成预览并发送。宿主使用与保存草稿相同的图片校验，并按当前页签和修订关联结果。

## 系统架构

CLI 将候选消息和文件摘要交给配置好的隔离宿主复核，独立验收在冻结项目中执行。VS Code 将图片校验回执关联到当前页签、草稿键和图片修订。 [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-07-178.html)

## 配置参考

使用自定义 API 网关时，为所选连接保存网关凭据，或通过显式连接参数提供。VERIFY01 可选的 LK 配置使用 10,240 tokens 单次输出上限、40 轮、48 次物理请求和 32,768 tokens 上下文。

## 性能指标

Open VSX 0.37.214 的正式 macOS stable 宿主在 100 次交互中测得 `needs_input` 可见延迟 P95 为 978 ms。 [正式宿主制品](https://github.com/longfa/chainlesschain/actions/runs/47693916271/artifacts/16007225637)

## 测试覆盖

上一轮正式包 0.166.177 的 36+9 独立验收通过 29/45。16 个失败样本均有触发证据和工程复验记录。0.166.178 的整轮数据由后续独立验收产生。 [上一轮逐项结果](https://github.com/longfa/chainlesschain/tree/3c99fbe7dc18ff16c021f7f0d84cb2da2a3cb4bd/docs/research/cli/verify01-lk-public177-20261206)

精确发布提交通过 Linux 和 Windows 的 CLI CI 与 CLI Strict Sandbox。npm 凭证记录了 CLI CI 和 CLI Strict Sandbox 因 Runner 容量延后的 macOS 检查。 [发布回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release178-public/publication.json)

## 安全考虑

供应商的隐式环境凭据会按已注册端点解析。发布状态仍为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。

## 故障排查

IDE 显示旧版 CLI 时，在 Doctor 中核对宿主读取的路径。若终端的 `cc` 指向系统 C 编译器，使用 `chainlesschain --version` 确认 npm 安装版本。

## 关键文件

- `packages/cli/src/lib/native-delivery-recovery.js` 处理交付前复核。
- `docs/research/cli/verify01-package-sets/2026-12-07-lk-public178.json` 记录独立验收所用版本和样本。

## 相关文档

- [CLI 安装指南](./installation)
- [IDE 插件指南](./ide-plugin)
