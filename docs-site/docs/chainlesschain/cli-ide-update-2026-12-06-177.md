# CLI 0.166.177 和 IDE 配套升级

## 概述

CLI **0.166.177** 与 Open VSX **0.37.213** 已公开。JetBrains **0.4.226** 已上架并通过下载核验。 两个新版插件都推荐此 CLI。 升级后重启 IDE，用 Doctor 确认它读取的 CLI 路径和版本。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.177) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.213) · [JetBrains 公开下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233095)

## 使用示例

```bash
npm i -g chainlesschain@0.166.177 --registry https://registry.npmjs.org
cc --version
cc doctor
```

本次使用 Windows 从 npm 官方仓库全新安装，`cc --version` 返回 `0.166.177`。公开安装包与正式构建制品的字节和签名来源均已核验。

## 核心特性

显式启用 VERIFY01 时，CLI 会在剩四轮时检查已保存的候选测试。晚保存的候选可在剩两轮时再检查。测试脚本中的常见 Vitest 全局变量可直接识别。在普通回调里使用 `await` 时，诊断会提示检查回调是否应该声明为 `async`。已经出现的修正指令会保留到最终可用轮次。

## 系统架构

配置隔离预检的 Linux 宿主用冻结项目检查候选，独立验收用原实现和行为对照判断结果。JetBrains 的 Sessions Workbench 在一项操作执行完成后，由同一个后台线程读取最新会话状态。

## 配置参考

用 `/model` 选择下一轮请求的模型。终端和 Open VSX 使用上面的安装示例，JetBrains 使用其插件版本对应的 CLI。

## 性能指标

正式 0.4.226 的 macOS 2025.2 宿主完成了 100 次观测，`needs_input` 可见延迟 P95 为 980 ms。 [正式宿主制品](https://github.com/longfa/chainlesschain/actions/runs/47656904849/artifacts/15991840938) macOS 2024.2 首次 P95 为 2016 ms。同一提交按相同的 100 次观测和 2000 ms 门槛复跑，P95 为 1259 ms。 [首次制品](https://github.com/longfa/chainlesschain/actions/runs/47656904849/artifacts/15991323412) · [复跑制品](https://github.com/longfa/chainlesschain/actions/runs/47656904849/artifacts/15993530776)

## 测试覆盖

上一正式版的 36+9 首次验收为 **24/45**，首次运行 **1/9**。其中 5 个原定 macOS JetBrains 样本由 Windows 进行功能验证。21 个未通过的候选在修正后使用原验收规则复跑，均通过。CLI 新流程使用同一份失败交付重放，提前两轮给出语法诊断。 [逐项结果](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-public176-20261206)

## 发布核验

精确发布提交通过两套 Linux 和 Windows 发布门禁。npm 门禁凭证记录了 CLI CI、CLI Strict Sandbox 因 Runner 容量延后的 macOS 检查。 [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/47646478822) · [npm 独立回读](https://github.com/longfa/chainlesschain/actions/runs/47648395791) · [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/47648561417) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/47656904849)

## 安全考虑

发行限制为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋升 `HOLD`。

## 故障排查

如果 IDE 仍显示旧版 CLI，重启 IDE 并在 Doctor 中核对 CLI 路径。终端中的 `cc` 如果指向系统 C 编译器，可运行 `chainlesschain --version` 检查 npm 安装。

## 关键文件

- `packages/cli/src/lib/native-delivery-recovery.js` 控制交付前的候选修正时机。
- `packages/cli/src/lib/native-candidate-static-preflight.js` 诊断 JavaScript 测试加载问题。

## 相关文档

- [CLI 安装指南](./installation)
- [IDE 插件指南](./ide-plugin)
- [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-06-177.html)
