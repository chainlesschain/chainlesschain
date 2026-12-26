# 研究与差距分析

[返回文档中心](../README.md)

报告按研究对象分类。阅读时结合文内评估日期、代码基线和后续实施记录判断结论适用范围。

跨 CLI / IDE 的计划、实施、验收和发布记录统一收录于 [CLI / IDE 联合实施与验证](./cli-ide/README.md)。

[2026-12-26 Claude Code 与 Codex 对照及实施方案](./cli-ide-codex-claude-gap-review-2026-12-26.md)复核了测试结果、双 IDE 诊断、对话导出和项目指令预算，分别统计完整 36+9 与失败题复测的修正用量，附复现代码和分期验收条件。另见[实施进度与真实模型复验](./cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-26.md)。

[2026-12-22 Claude Code 与 Codex 对照及实施方案](./cli-ide/plans/cli-ide-codex-claude-gap-review-2026-12-22.md)复核了审阅版本与评论定位、Claude 5.6 规格、工具事件乱序和首稿预检，附复现步骤与分批验收条件。

最新进展见 [2026-12-22 实施与验收记录](./cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-22.md)。包含快照审阅用法、双 IDE 与浏览器重放、桌面历史恢复和请求用量对照。

上轮的 [2026-12-20 编程助手实施与验收记录](./cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-20.md)覆盖 CLI 审阅、IDE 保存、并行工具结果、搜索与续读、MCP 恢复、模型配置和隔离预检。可对照[原实施方案](./cli-ide/plans/cli-ide-codex-claude-gap-review-2026-12-20.md)与[基线复现和历史验收复算](./cli-ide/evidence/codex-claude-20261220/README.md)。

[2026-12-16 对照报告](./cli-ide/plans/cli-ide-codex-claude-gap-review-2026-12-16.md)覆盖 Web 消息与审批、大文件续读和原生交付，并附[复现代码与测试结果](./cli-ide/evidence/codex-claude-20261216/README.md)和[实施与原生验收记录](./cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-16.md)。

[2026-12-13 对照报告](./cli-ide/plans/cli-ide-codex-claude-gap-review-2026-12-13.md)复算了 45 个原生验收样本，并附[模型配置、追加输入、错误追踪和 Web 任务列表的离线复核](./cli-ide/evidence/codex-claude-20261213/README.md)。

历史分项分析见 [2026-09-27 CLI 分析](./cli/cli-claude-code-codex-gap-analysis-2026-09-27.md) 和 [2026-09-27 IDE 分析](./ide/ide-claude-code-codex-gap-analysis-2026-09-27.md)。

后续进度：[CLI / IDE 共享实施状态](./cli-ide/plans/cli-ide-gap-implementation-2026-09-27.md)，逐项区分局部实现、本地验证与真实环境验收。

10 月实施记录见 [10 月 15 日计划](./cli-ide/plans/cli-ide-codex-claude-implementation-plan-2026-10-15.md) · [10 月 26 日保存输入删除与恢复续做](./cli-ide/implementation/cli-ide-recovery-progress-2026-10-26.md) · [10 月 23 日 CLI / 双 IDE 输入交付与草稿恢复](./cli-ide/implementation/cli-ide-recovery-progress-2026-10-23.md)。

| 分类                                                                      | 内容                                               |
| ------------------------------------------------------------------------- | -------------------------------------------------- |
| [CLI](./cli/README.md)                                                    | Claude Code CLI 对照、增量差距和优化方向           |
| [IDE](./ide/README.md)                                                    | IDE 插件、宿主能力与协作体验对照                   |
| [CLI / IDE 联合实施与验证](./cli-ide/README.md)                           | 共享计划、功能实施进度、验收复测、发布与文档同步   |
| [Agent 与自进化](./agents/README.md)                                      | Claude Code / Codex 综合差距、开源架构和自进化分析 |
| [浏览器自动化](./browser/README.md)                                       | OpenClaw 浏览器控制分析与集成方案                  |
| [Palantir](./palantir/chainlesschain-palantir-gap-analysis-2026-10-06.md) | 平台能力差距、优化建议与实施进度                   |
| [RSI Agent 研究与实施](../reports/rsiagent/README.md)                     | 同一系列的差距分析、项目经验与批次交付             |

## 其他研究

- [ChainlessChain 对照 Palantir 的能力差距与优化建议](./palantir/chainlesschain-palantir-gap-analysis-2026-10-06.md)：结合官方平台文档、12 个相关 GitHub 仓库及当前源码，区分局部复现、架构建议与真实业务验收。
- [Palantir 对照改进实施进度](./palantir/palantir-gap-implementation-progress-2026-10-06.md)：任务进度表、本地验证与后续批次。
- [Deep Agents Deploy 落地速查](./agents/DEEP_AGENTS_DEPLOY_QUICK_REF_ZH.md)
- [OpenClaw 浏览器控制分析](./browser/OPENCLAW_BROWSER_CONTROL_ANALYSIS.md)

## 相关记录

- [Claude Code / Codex 差距实施报告](../reports/implementation/claude-code-codex/README.md)
- [实施计划与架构决策](../implementation-plans/)
