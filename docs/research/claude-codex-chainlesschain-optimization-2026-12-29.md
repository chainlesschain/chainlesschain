# Claude 与 Codex 能力对照及 ChainlessChain 优化实施方案

日期：2026-12-29

## 结论

ChainlessChain 已有 desktop-app-vue、backend（Spring Boot/FastAPI）、community-forum、移动端、signaling-server、tests 和 docs，并且 AGENTS.md 已规定 VERIFY01 证据、失败归因、候选修正上限、CLI/IDE 发布门禁和 npm OIDC Trusted Publishing。当前最值得做的不是单独切换 Claude 或 Codex，而是建立模型无关的 Agent Runtime，把任务、工具、权限、上下文、验证和证据统一起来。

优先级：P0 统一 Runtime/权限/事件协议，P0 分层仓库上下文与 skills，P0 可恢复执行闭环，P1 VERIFY01 持续回归，P1 CLI/VS Code/JetBrains/桌面端共用核心，P1 上下文检索与成本治理，P2 MCP 安全与发布证据自动化。

## 公开能力可迁移点

Claude Code 的长任务、MCP、项目级规则和模型分层适合跨文件分析、外部知识接入和按任务路由。Codex 的分层 AGENTS.md、sandbox、审批、worktree、skills、计划文件、结构化 exec 输出和代码审查规则，适合把计划、执行、验证、审查做成可重复流程。两者都不能直接作为 ChainlessChain 的安全边界，模型差异必须封装在 provider adapter 中，权限由服务端 Policy Engine 决定。

参考：

- https://developers.openai.com/cookbook/examples/codex/codex_prompting_guide
- https://developers.openai.com/cookbook/articles/codex_exec_plans
- https://developers.openai.com/learn/docs-mcp
- https://developers.openai.com/blog/custom-code-review-rules-for-codex
- https://developers.openai.com/blog/skills-agents-sdk
- https://learn.chatgpt.com/docs/changelog
- https://platform.claude.com/docs/en/models/overview

## 当前项目判断

优势：模块边界清晰，VERIFY01 已要求记录触发样本、证据、失败阶段、独立判定、修正轮次和外部中断。npm 发布顺序、GitHub Actions 矩阵、OIDC Trusted Publishing 与 CLI/IDE 门禁明确。仓库规范重视真实执行、用户可见反馈和成功交付。

Phase 0 必须从代码确认：是否有统一模型网关，是否共用任务 ID、工具协议、状态枚举和错误码，是否已有分目录 AGENTS.md、.agents/skills、计划模板、恢复 cursor 和结构化执行日志，是否能追溯用户动作到模型请求、检索上下文、工具参数、审批、实际副作用和用户可见状态，是否覆盖重复点击、取消、超时、provider 错误、审批拒绝和重复副作用，是否隔离权限、密钥和审计。

## 目标架构

入口（桌面端 / CLI / VS Code / JetBrains / 移动端）→ Entry Adapter + Streaming UI → Agent Runtime API → Task State、Model Router、Policy Engine、Context Service、Tool Gateway、Audit/Event Log、Evidence Store → Spring Boot 编排 / FastAPI AI → Claude、OpenAI、本地模型、MCP 和 native tools。

Runtime 提供 createTask、planTask、approve、streamTask、cancelTask、resumeTask、verifyTask、getEvidence。事件包括 task.created、plan.ready、model.started、tool.requested、approval.required、tool.completed、message.delta、verification.result、task.paused、task.failed、task.completed。事件带 taskId、单调序号、时间、来源、幂等键和脱敏摘要。

## 主要不足与方案

### 多入口分裂

后端提供版本化事件协议，入口只做适配和展示。CLI 提供稳定 JSON、退出码和 continuation cursor，IDE 与桌面端共享任务 ID。跨入口查看、取消、恢复结果必须一致，重复请求不得产生重复副作用。

### 长任务不可恢复

持久化计划、完成步骤、工具摘要、未决问题、上下文版本和恢复 cursor。进程重启、网络断开和 provider 超时后可恢复，成功副作用工具不得重跑。

### 上下文和成本不透明

增加 Context Service，维护文件索引、符号/依赖图、文档索引、测试清单和任务摘要。记录候选片段、入选理由、输入输出 token、检索耗时和 provider 错误。超限时降级并显示原因。

### 验证不足

验证器是一等工具，修改阶段运行适用单测、lint、类型检查或 smoke test。独立验收器读取交付物，不使用模型自评作为结论。最多三轮候选修正，每轮绑定上一轮可归因失败，保存首轮、修正、独立判定、失败证据和外部中断。

### 权限、MCP 和反馈

统一 capability、审批、sandbox、网络和密钥策略。MCP server 使用项目级 allowlist，记录版本、来源、权限和健康状态。命令、路径、URL、SQL 和发布目标由服务端校验。工具支持幂等键、超时、dry-run 和审计。统一 queued、planning、waiting_approval、running_tool、verifying、paused、blocked_external、failed、completed 状态，不能把计划生成显示为已完成。

### 发布证据

建立 Release Evidence Service，记录 release commit、tested commit、Actions 矩阵、macOS deferral、包版本、依赖解析和发布后 fetch。缺证据包不得推进下游发布。

## 实施计划

Phase 0（1 周）：扫描入口、模型调用、工具注册、状态枚举、错误处理和数据流。建立 20 个样本，覆盖重复动作、取消、超时、审批、工具失败、恢复和发布验证。

Phase 1（2 至 3 周）：定义 task/event/tool/approval/error/evidence schema，确定 Spring Boot/FastAPI 编排边界，实现流式事件、cursor、幂等、取消和恢复，先接桌面端与 CLI。

Phase 2（2 周）：统一 capability、审批、sandbox、MCP allowlist，给文件、命令、网络、数据库和发布工具加 schema 校验、dry-run、超时、幂等和脱敏测试。

Phase 3（2 至 3 周）：增加分目录 AGENTS.md、.agents/skills 和计划模板。优先实现 code-change-verification、verify01-replay、release-gate、dependency-audit、incident-replay。增加代码索引、增量检索、上下文预算和缓存。

Phase 4（2 周）：CLI、VS Code、JetBrains 和桌面端统一 Runtime API 与任务 ID。CLI 提供 JSON/退出码，IDE 支持 diff、审批、测试和 evidence，移动端只开放低风险能力。

Phase 5（持续）：按平台、入口、模型、工具和权限 profile 建回归集。保存原始触发、独立判定、最多三轮修正、外部中断和替代样本。发布证据、包 fetch、CLI/IDE 启动和 smoke test 接入 GitHub Actions。

## 初始指标

| 指标                             |       目标 |
| -------------------------------- | ---------: |
| 非破坏性任务可恢复率             |       ≥99% |
| 重试造成重复副作用               |          0 |
| 工具调用有用户可见状态           |       100% |
| 失败有可执行原因                 |       ≥95% |
| 代码变更运行适用校验器           |       100% |
| 未授权高风险工具成功率           |          0 |
| 首个进度事件                     | P95 < 2 秒 |
| 每任务 token/模型/工具成本有记录 |       100% |

## 首批提交

1. feat(agent): define task event and evidence schemas
2. feat(agent): add idempotent task state store and continuation cursor
3. feat(policy): centralize capability and approval evaluation
4. feat(tools): add validated tool gateway with dry-run support
5. feat(context): add repository index and bounded context profiles
6. feat(skills): add code-change-verification and verify01-replay
7. feat(cli): expose stable json events and exit codes
8. feat(ide): share runtime client across vscode and jetbrains
9. test(agent): add cancellation recovery and duplicate-side-effect cases
10. ci(release): publish release evidence artifact and post-publish fetch checks

代码核查、复现样本、发布证据和未覆盖项见[实施状态](./claude-codex-implementation-status-2026-12-29.md)。以上架构和指标是路线图，实际覆盖范围以该记录为准。
