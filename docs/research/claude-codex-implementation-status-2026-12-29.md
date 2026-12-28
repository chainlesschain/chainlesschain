# Claude/Codex 优化方案实施状态

日期：2026-12-29

## 本轮已完成

- 在 `packages/agent-sdk` 增加统一任务状态机。
- 增加版本内事件序号、continuation cursor 和幂等键。
- 增加模型、工具、验证和外部中断 evidence。
- 增加敏感字段脱敏。
- 增加原子 JSON 任务持久化适配器。
- `AgentSession` 支持可选 Runtime 投影，按因果顺序记录 init、工具、审批、结果、用量和失败事件。
- VS Code 和 JetBrains 会话记录加入稳定 `taskId`，由对话 tab ID 传入，协议 capture 与 IDE task observer 可跨入口关联同一任务。
- 更新 SDK 导出和使用文档。

## 复用的现有能力

仓库扫描确认 CLI 已有这些方案对应的实现，因此本轮没有重复创建第二套：

- `packages/cli/src/lib/event-runtime-store.js` 提供持久事件队列、租约、恢复和主机心跳。
- `packages/cli/src/lib/cli-context-engineering.js`、`context-source-ledger.js` 和 `model-context-window.js` 提供上下文工程和来源追踪。
- `packages/cli/src/lib/agent-execution-policy.js`、`host-tool-policy-authority.js` 和 sandbox policy 提供权限边界。
- `packages/cli/src/lib/checkpoint-store.js` 及相关 recovery 模块提供 checkpoint 和恢复。
- `.claude/skills/` 已有 CLI、后端、桌面端和测试规则。
- `packages/agent-protocol` 已有跨语言 schema、审批、流事件、图协议和兼容性测试。

## 验证结果

- Agent Runtime 新增测试 5/5 通过。
- AgentSession Runtime 投影测试通过。
- Agent SDK 非 E2E 测试 102/102 通过。
- Agent Protocol 测试 21/21 通过。
- Agent SDK TypeScript 双构建通过。
- CLI runtime convergence 11/11 通过。
- CLI event runtime recovery drill 通过。
- VS Code protocol capture 与 UTF-8/session 测试 6/6 通过。

## 设计取舍

Runtime 投影是 `AgentSession` 的可选能力，默认行为保持不变。桌面端、CLI 和 IDE 可以共用任务状态协议，也可以继续使用已有 CLI 权威存储。没有直接改写 CLI 的核心执行器或 IDE UI，避免在已有成熟权限、恢复和发布门禁上引入平行实现。

## 后续接线点

1. 桌面端创建 `TaskRuntimeStore` 时使用项目数据库实现 `TaskPersistence`。
2. 将已有 CLI `event-runtime-store` 的 evidence 投影到 SDK `TaskEvidence`。
3. 将 VERIFY01 回放器读取 Runtime cursor 和 evidence，而不是只读取最终分数。

JetBrains Gradle 全量测试本次被 Java 11/Java 17 插件变体冲突阻断，错误来自 `intellij-platform-gradle-plugin:2.7.2` 的构建环境，不是本次源码编译诊断。
