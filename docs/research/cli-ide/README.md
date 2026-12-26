# CLI / IDE 联合实施与验证

[返回研究索引](../README.md) · [CLI 研究](../cli/README.md) · [IDE 研究](../ide/README.md)

收录跨 CLI、VS Code 与 JetBrains 的共享计划、功能实施、验收复测和发布记录。结论以各记录中的日期、源码基线与验收范围为准。

本目录根目录仅保留导航；后续记录按下表归入对应子目录，并更新分类索引。CLI、IDE 各自的研究报告及现有证据目录继续由各自索引导航。

## 分类导航

| 分类                                       | 记录数 | 内容                                            |
| ------------------------------------------ | -----: | ----------------------------------------------- |
| [计划与差距复核](./plans/README.md)        |     13 | 共享计划、差距分析与整体实施状态                |
| [功能实施进度](./implementation/README.md) |     58 | 输入恢复、Goal、模型配置、MCP、Memory 与 Skills |
| [验收与复测](./validation/README.md)       |     15 | 原生任务、辅助修复、验收与回归复测              |
| [发布与文档同步](./releases/README.md)     |     16 | 发行候选、发布门禁、公开配对与文档同步          |

## 常用入口

- [对照 Claude Code 与 Codex 的差距与实施方案（2026-12-26）](../cli-ide-codex-claude-gap-review-2026-12-26.md) · [实施与真实模型复验](./implementation/cli-ide-codex-claude-progress-2026-12-26.md)
- [VERIFY01 上次首稿失败的 22 题复测与 CLI、IDE 修复（2026-12-22 启动）](./evidence/verify01-retest-20261222/README.md) · [工具问题与回放](./evidence/verify01-retest-20261222/cli-tool-fixes.md)
- [对照 Claude Code 与 Codex 的差距与实施方案（2026-12-22）](./plans/cli-ide-codex-claude-gap-review-2026-12-22.md) · [实施与验收记录](./implementation/cli-ide-codex-claude-progress-2026-12-22.md)
- [对照 Claude Code 与 Codex 的差距与实施方案（2026-12-20）](./plans/cli-ide-codex-claude-gap-review-2026-12-20.md) · [离线复现与历史验收复算](./evidence/codex-claude-20261220/README.md) · [实施与验收记录](./implementation/cli-ide-codex-claude-progress-2026-12-20.md)
- [对照 Claude Code 与 Codex 的差距与实施计划（2026-12-16）](./plans/cli-ide-codex-claude-gap-review-2026-12-16.md) · [复现代码与测试结果](./evidence/codex-claude-20261216/README.md) · [实施与验收记录](./implementation/cli-ide-codex-claude-progress-2026-12-16.md)
- [对照 Codex 与 Claude Code 的差距与优化建议（2026-12-13）](./plans/cli-ide-codex-claude-gap-review-2026-12-13.md) · [离线复核](./evidence/codex-claude-20261213/README.md)
- [ChainlessChain 借鉴 Codex 和 Claude Code 的实施计划](./plans/cli-ide-codex-claude-implementation-plan-2026-10-15.md)
- [ChainlessChain 对照最新 Claude Code / Codex 的差距与优化建议](./plans/cli-ide-codex-claude-gap-review-2026-10-27.md)
- [36+9 任务总账](../cli/verify01-36-plus-9-task-list.md)
