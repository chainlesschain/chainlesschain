# CLI 0.166.192 与 IDE 升级指南

CLI **0.166.192**、Open VSX **0.37.228** 和 JetBrains **0.4.242** 已公开。两款插件均推荐 CLI 0.166.192。 [npm 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50316157020) · [Open VSX](https://open-vsx.org/api/chainlesschain/chainlesschain-ide/0.37.228/file/chainlesschain.chainlesschain-ide-0.37.228.vsix) · [下载 JetBrains 插件](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1239200)

## 安装

```sh
npm i -g chainlesschain@0.166.192 --registry https://registry.npmjs.org
cc --version
cc doctor
```

确认 CLI 版本为 `0.166.192`。如果系统将 `cc` 解析为 C 编译器，运行 `chainlesschain --version`。安装插件后重启编辑器。 [CLI 安装配置](./cli-setup) · [IDE 安装配置](./ide-plugin)

## 运行时变化

- 诊断会指出结果缺少字段、读取空值属性，以及 LK 计价接口传参不符的调用位置。
- 预检将可识别的夹具错误提前反馈给 CLI 和两款 IDE。修改后复查失败调用的签名和数据形状，并保留已通过的断言。
- VERIFY01 的独立验收继续检查最终交付。审批回归增加了迟到答复的行为检查，分页和草稿恢复题面补充了短页和持久身份条件。 [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-18-192.html)

## 验证和限制

CLI CI 和 CLI Strict Sandbox 的 Linux、Windows 检查通过。npm 门禁记录了 CLI CI、CLI Strict Sandbox 的 macOS 托管容量延后。 IDE 发布执行完整宿主矩阵。 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50315867645) · [Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50315876197)

Open VSX 和 JetBrains 的安装包已按对应发布任务验证。 [Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50348316704) · [JetBrains 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50348427738)

VERIFY01 用于发现可复现问题和度量改进。新一轮首轮独立验收通过 28/45，第一轮修正后通过 37/45，第二轮修正后通过 42/45。45 个样本均已计分。审批和首次安装的分页样本在首轮通过。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [上一轮复盘与替代回执](https://github.com/longfa/chainlesschain/blob/15b1b08b4e82fc69fc5143b40b447830f4611772/docs/research/cli/evidence/verify01-errata20-correction-review.md) · [新一轮验收](https://github.com/longfa/chainlesschain/actions/runs/50311584890)
