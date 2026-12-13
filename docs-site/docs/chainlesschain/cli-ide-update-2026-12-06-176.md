# CLI 0.166.176 和 IDE 配套升级

## 概述

CLI 0.166.176 与 Open VSX 0.37.212、JetBrains 0.4.224 配套。更新 CLI 后重启 IDE，用 Doctor 确认 IDE 连接的 CLI 路径与版本。

[npm](https://www.npmjs.com/package/chainlesschain/v/0.166.176) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.212) · [JetBrains 下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233021)

## 使用示例

```bash
npm i -g chainlesschain@0.166.176 --registry https://registry.npmjs.org
cc --version
cc doctor
```

## 核心特性

显式启用 VERIFY01 后，静态检查可定位已保存测试中的 CommonJS Vitest 加载错误。配置了隔离环境的 Linux 宿主可以用冻结项目执行候选测试，并反馈一次修正。最终结果由独立验收判断。

## 系统架构

独立验收使用固定项目快照和断网容器，记录候选测试在原实现和行为对照上的结果。JetBrains 0.4.224 将 Windows 桥接状态目录的创建与 ACL 校验合并到一次 PowerShell 调用中。

## 配置参考

用 `/model` 选择下一轮请求的模型。机器上有多个 CLI 副本时，用 IDE 的 Doctor 核对宿主实际使用的路径。

## 性能指标

候选测试预检和一次修正共用当前回合预算。配置隔离预检的 Linux 宿主会在交付前运行候选测试。

## 测试覆盖

上一公开版 0.166.175 首次严格通过 28/45，其中独立首次运行通过 7/9。离线预检识别了 10 个回退样本中的 9 个，剩余一项由独立验收的行为对照覆盖。

0.166.176 的付费预发布评测严格通过 **28/45**，其中独立首次运行通过 **3/9**。 [预发布评测配置](https://github.com/longfa/chainlesschain/blob/8a0b019c3b73ac6a127f191454d625ffbe0f3545/docs/research/cli/verify01-package-sets/2026-12-06-lk-prerelease176.json) · [上一轮失败复盘](https://github.com/longfa/chainlesschain/blob/e8d73d54d98e7d77b46ba70e6332f370d7657f33/docs/research/cli/verify01-lk-public175-20261205/README.md)

Windows 上的 `verify-03` 原生冷启动与重启均完成进程清理，两段日志均无 ACL 校验超时。两套 CLI 发布门禁均在相同提交上通过 Linux 和 Windows 检查。npm 发布凭证记录了 CLI CI、CLI Strict Sandbox 因 runner 容量延后的 macOS 检查。 [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/47615983497) · [npm 独立读回](https://github.com/longfa/chainlesschain/actions/runs/47617510558) · [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/47617724935) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/47617823564)

正式版 36+9 复测使用三份发布包和相同的冻结项目。 [正式版复测](https://github.com/longfa/chainlesschain/actions/runs/47620900493)

## 安全考虑

发行限制为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋升 `HOLD`。

## 故障排查

升级后如果 IDE 仍显示旧版本，重启 IDE 并在 Doctor 中核对 CLI 路径和版本。

## 关键文件

- `packages/cli/src/lib/native-candidate-static-preflight.js` 检查交付前的 JavaScript 测试。
- `packages/cli/scripts/verify01-native-candidate-preflight.mjs` 配置隔离候选测试预检。

## 相关文档

- [CLI 安装指南](./installation)
- [IDE 插件指南](./ide-plugin)
- [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-06-176.html)
