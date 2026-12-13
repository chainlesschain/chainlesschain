# CLI 0.166.177 候选测试预检时机

CLI **0.166.177** 与 Open VSX **0.37.213** 已公开。JetBrains **0.4.226** 已上架并通过下载核验。 两个新版插件都推荐此 CLI。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.177) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.213) · [JetBrains](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233095)

显式启用 VERIFY01 时，`native-delivery-recovery.js` 在剩余四轮和两轮时核对已声明的交付文件。只从已保存且摘要相符的候选读取诊断。已经发出候选修正指令时，后续通用收尾提醒不会覆盖它。

`native-candidate-static-preflight.js` 识别 Vitest 的标准全局变量，并为普通回调内的 `await` 提供具体诊断。配置隔离环境的 Linux 宿主沿用一次候选执行检查，继续校验候选文件摘要，使用固定镜像、断网容器和只读工作区。Windows 与 macOS 使用静态检查，独立验收依据冻结项目运行行为对照。

JetBrains `0.4.225` 的发布前实测在 macOS 2025.2 记录到 2347 ms 的 P95，超过 2000 ms 门槛。第 94 个样本在命令完成到下一次状态查询开始之间用时约 1590 ms。`0.4.226` 由执行动作的后台线程直接刷新权威投影，界面继续在 EDT 上应用快照。已有读取进行时，插件会在其完成后补一次刷新。正式 0.4.226 的 macOS 2025.2 宿主完成了 100 次观测，`needs_input` 可见延迟 P95 为 980 ms。 [正式宿主制品](https://github.com/longfa/chainlesschain/actions/runs/47656904849/artifacts/15991840938) macOS 2024.2 首次 P95 为 2016 ms。同一提交按相同的 100 次观测和 2000 ms 门槛复跑，P95 为 1259 ms。 [首次制品](https://github.com/longfa/chainlesschain/actions/runs/47656904849/artifacts/15991323412) · [复跑制品](https://github.com/longfa/chainlesschain/actions/runs/47656904849/artifacts/15993530776) [初次超限样本](https://github.com/longfa/chainlesschain/actions/runs/47648561928/artifacts/15988392619)

上一正式版 36+9 的首次验收为 **24/45**，首次运行 **1/9**。21 项失败候选修正后通过原规则复跑。回读的 897 个模型响应均完整结束，单次最高输出 2,449 tokens，现有模型、请求和输出预算继续适用。 [触发样本及回放](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-public176-20261206)

精确发布提交通过两套 Linux 和 Windows 发布门禁。npm 门禁凭证记录了 CLI CI、CLI Strict Sandbox 因 Runner 容量延后的 macOS 检查。 [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/47646478822) · [npm 独立回读](https://github.com/longfa/chainlesschain/actions/runs/47648395791) · [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/47648561417) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/47656904849)

发行限制为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋升 `HOLD`。 [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-06-177.html)
