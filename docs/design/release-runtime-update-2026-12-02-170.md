# CLI 0.166.170 的交付检查点、请求诊断与 IDE 恢复

## 代码与发行对应关系

本页核对 GitHub 主线至 `437352a37c9aa7be648626cac33ae14f11c1ddc4`。CLI **0.166.170** 的发行来源为 `ecd3014052f2d52f2898eae395ddb372438760d6`。Open VSX **0.37.206** 与 JetBrains **0.4.218** 的发布标签指向 `a4ad6c7274bcb2e52260e0808785e1ea71c616af`，包含 VS Code 商店文档修复。 [恢复与诊断 PR](https://github.com/longfa/chainlesschain/pull/58) · [发行准备 PR](https://github.com/longfa/chainlesschain/pull/60) · [商店文档修复 PR](https://github.com/longfa/chainlesschain/pull/61)

三个版本均已公开，两个 IDE 插件推荐 CLI 0.166.170。 [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-02-170.html)

## 交付检查点与工作区收据

启用交付恢复的任务在预算约束内请求收尾。运行时将候选工作区文件与原快照对照，核验保存的文件并生成收据。IDE 可以展示已核验的文件、任务状态和恢复信息。收据记录实际文件，任务完成仍由运行时终态与独立验收确定。

| 责任                 | 代码                                                           |
| -------------------- | -------------------------------------------------------------- |
| 有界检查点与交付续接 | `packages/cli/src/lib/native-delivery-recovery.js`             |
| 核验保存的工作区文件 | `packages/cli/src/lib/workspace-delivery-receipt.js`           |
| 代理循环和无头终态   | `packages/cli/src/runtime/agent-core.js`、`headless-runner.js` |

## 请求阶段与恢复

自定义提供方的诊断保留 `stage` 与 `request_state`。收到 HTTP 响应时记录 `response_received`。确认连接在发送前失败时记为 `not_sent`，可以按已有策略自动重试。传输结果不明确时记为 `unknown`，保留诊断，交给用户决定是否重新发送。诊断投影采用受控错误类型及代码。 [传输错误处理](https://github.com/longfa/chainlesschain/blob/ecd3014052f2d52f2898eae395ddb372438760d6/packages/cli/src/lib/transport-error-details.js)

会话历史和实时流分别使用显示历史与实时游标。列表和聊天面板在恢复时沿用相应的投影，后台代理视图显示恢复阶段。JetBrains 在恢复宿主前保存可核验的交付文件。用户可使用 `/model` 为下一轮切换模型，并在 Doctor 中核对实际 CLI 路径。 [CLI 会话读取](https://github.com/longfa/chainlesschain/blob/ecd3014052f2d52f2898eae395ddb372438760d6/packages/cli/src/commands/session-show.js) · [VS Code 会话同步](https://github.com/longfa/chainlesschain/blob/a4ad6c7274bcb2e52260e0808785e1ea71c616af/packages/vscode-extension/src/chat/transcript-sync.js)

## 测试与发布证据

- CLI CI 和 Strict Sandbox 在准确发行提交的 Linux、Windows 上通过。npm Trusted Publishing 的门禁凭证逐项记录 macOS 容量延后，独立工作流复核了公共归档和签名来源。 [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/46849568711) · [Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/46849568755) · [npm 回读](https://github.com/longfa/chainlesschain/actions/runs/46879347910)
- Open VSX 与 JetBrains 的 Linux、Windows、macOS 宿主检查均已通过。Open VSX 商店下载与正式 VSIX 逐字节一致，JetBrains 公开包按归档条目核验。 [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/46879532961) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/46879533541) · [发布证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release170-public/publication.json)
- LK GPT-6.2 Sol 的公开 CLI .168 批次具有 45 条功能样本记录，其中 33 项在计划平台执行，12 项采用等价功能用例。同批产物修正基线判定后严格通过 **25/45**，含常规 **19/36**、首次运行 **6/9**。这批诊断引出了 0.166.170 的恢复与诊断改进，.170 的发行检查验证包和宿主。 [36+9 功能样本与逐项复验](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/verify01-lk-sol62-168-20261202/README.md)

付费准入为 **NOT_PAID_READY**，原生准入为 **NOT_ADMITTED**，自动晋升为 **HOLD**。

## 相关文档

- [当前 CLI Runtime](./cli-runtime-current)
- [CLI 0.166.168 交付与终态设计](./release-runtime-update-2026-11-30-168)
- [安装与故障排查](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-02-170.html)
