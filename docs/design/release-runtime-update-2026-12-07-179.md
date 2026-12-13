# CLI 0.166.179 运行时与上下文预算

## 运行时

带显式上下文窗口的自定义 Chat Completions 请求，使用同一运行、同一端点和同一模型中完整结算的用量校准后续输入估算。CLI 最多保留最近四次有效样本，需要至少两次有效观测确定修正量。请求规划保留系统指令、工具定义和完整工具调用组。

## VERIFY01

本轮清单绑定 40,960 tokens 的计量上下文窗口及 10,240 tokens 的单次输出上限。CLI、VS Code 与 JetBrains 启动参数和供应商代理使用同一窗口。验收器按同一清单独立重算代理策略摘要。模型轮次和物理请求上限分别为 40 与 48。 [本轮验证](https://github.com/longfa/chainlesschain/actions/runs/47747085986)

上一版 22 项因 32,768 tokens 上限中止。离线复放对照中，40,960 档保留 227 条工具结果，32,768 档保留 111 条。已归档的正式分数为 14/45，包含 Windows 替代 macOS 的样本。 [逐项结果与工程复验](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-public178-20261207)

公开 CLI 0.166.179 的 36+9 验收通过 4/45，独立首次运行通过 1/9。其中 36 项触发本轮的上下文上限。 下一轮 VERIFY01 使用供应商的上下文上限，并记录每次请求的计量用量。 [逐项结果](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-public179-20261207)

## 发布与验证

CLI **0.166.179** 与 Open VSX **0.37.215** 已公开。JetBrains **0.4.229** 已公开上架并完成下载核验。 两个新版插件都推荐 CLI **0.166.179**。 精确发布提交通过 Linux 和 Windows 的 CLI CI 与 CLI Strict Sandbox。npm 凭证记录了 CLI CI 和 CLI Strict Sandbox 因 Runner 容量延后的 macOS 检查。 [发布回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release179-public/publication.json) · [升级说明](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-07-179.html)

本次发行的治理状态为 `NOT_PAID_READY`、`NOT_ADMITTED`，自动晋升状态为 `HOLD`。
