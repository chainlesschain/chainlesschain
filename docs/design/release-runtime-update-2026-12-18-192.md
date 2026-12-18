# CLI 0.166.192 草稿反馈与独立验收

配套版本为 Open VSX **0.37.228** 和 JetBrains **0.4.242**。 [发布源码](https://github.com/chainlesschain/chainlesschain/commit/57a3932083cc833e619948e4c66712e3ed64adca) · [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-18-192.html)

## 草稿预检

隔离运行器优先返回带有候选调用位置的可识别夹具错误。LK 诊断区分缺少第二个响应参数与计价对象缺少 `channel_groups`。CLI 和两款 IDE 显示固定诊断类别和经过校验的位置，原始堆栈和对象内容留在执行侧。 [预检判定](https://github.com/chainlesschain/chainlesschain/blob/57a3932083cc833e619948e4c66712e3ed64adca/packages/cli/scripts/verify01-native-candidate-preflight.mjs) · [CLI 反馈映射](https://github.com/chainlesschain/chainlesschain/blob/57a3932083cc833e619948e4c66712e3ed64adca/packages/cli/src/lib/native-candidate-execution-preflight.js)

运行期预检通过 Linux 隔离执行器运行。Windows 宿主可提交原生交付，最终独立验收统一由 Linux Docker 执行。 [Windows 替代交付及验收](https://github.com/longfa/chainlesschain/actions/runs/50306572541)

## 问题修订与回放

`v2-errata-21` 明确计价调用、最旧分页、审批同步点和草稿持久身份。审批新增一项独立行为检查，确保旧审批答复无法提前结束新请求。此前运行的任务、回执和评分仍按各自的清单复现。 [登记清单](https://github.com/chainlesschain/chainlesschain/blob/57a3932083cc833e619948e4c66712e3ed64adca/docs/research/cli/verify01-project-revisions/2026-12-18-lk-task-edition-2-errata-21.json) · [两轮复盘](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release192-public/verify01-review.md)

`v2-errata-22` 根据回放明确历史压缩的返回契约、可选表单字段的提交结果，以及缓存输入跨越计价阈值的对照。后续测试运行器将 VS Code 下载和安装命令放在独立进程执行，下载失败时关闭解压进程的输入管道。 [新版题目登记](https://github.com/longfa/chainlesschain/commit/f2bf5acd3fadf88f4f7f0aaa505f93ca411541dd) · [宿主运行器修正](https://github.com/longfa/chainlesschain/commit/e716a9b25a70373f6dd28bf94b6a7d29e68cbde0)

## 发布证据

CLI CI 和 CLI Strict Sandbox 的 Linux、Windows 检查通过。npm 门禁记录了 CLI CI、CLI Strict Sandbox 的 macOS 托管容量延后。 IDE 发布执行完整宿主矩阵。 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50315867645) · [Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50315876197)

VERIFY01 原生验收独立记录。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [npm 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50316157020) · [Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50348316704) · [JetBrains 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50348427738) · [VERIFY01 新一轮](https://github.com/longfa/chainlesschain/actions/runs/50311584890)
