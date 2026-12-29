# Claude / Codex 优化方案实施状态

2026-12-29 · 发行提交 [53ad73904e](https://github.com/chainlesschain/chainlesschain/commit/53ad73904effdf4f989f48fc2136257e78080a34) · [原方案](./claude-codex-chainlesschain-optimization-2026-12-29.md) · [回放模板](./agent-task-verification-template.md)

## 本轮交付范围

- Agent SDK 0.2.20 增加 TaskRuntimeStore 和 JsonFileTaskPersistence。单写入者按任务串行提交，持久化失败时内存保持上一次成功快照。事件有单调序号、幂等键和分页游标，工具、用量、验证、外部中断分别记录。AgentSession 通过 runtime 选项启用，flushRuntime() 可确认前序事件持久化并报告错误。
- CLI 0.166.201 从 CC_AGENT_TASK_ID 读取宿主标识，在 stream-json 中附加 agent_task_id。未提供、格式无效或协商禁用 trace 时省略。单次进程的 trace_id 和 seq 保留各自含义。任务 ID 不授予权限。
- VS Code 0.37.237 与 JetBrains 0.4.251 在会话启动时传递对话标识，并在协议观察记录中提供 taskId。桌面端在规范事件元数据中保留该字段。桌面端与 VS Code 的 SDK 副本同步并校验。不同入口要使用相同标识才能关联，未自动合并不同会话。
- packages/AGENTS.md、.agents/skills/ 下五个工作流及回放模板已建立。覆盖代码验证、VERIFY01 工程回放、发布门禁、依赖审计和事故复现。五份技能通过 quick_validate.py。
- 复用 CLI 的 agent-tool-admission、host-tool-policy-authority、project-mcp-trust 和 mcp-sandbox-policy。复用 cli-context-engineering 的 BM25 笔记检索、前缀缓存与压缩，context-source-ledger 的来源记录，以及 event-runtime-store 的租约与 checkpoint-store 的恢复能力。

## 发现、修复与复验

| 触发                  | 发现及对应改动                                                                                                                                                                                                             | 回放结果                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 纯文本结果与后续轮次  | planning 不能直接结束，第二轮仍处于终态。允许无工具完成，并为新一轮重建活动状态                                                                                                                                            | 两轮纯文本均完成，三轮真实 CLI 对接本地模拟模型也通过 |
| 工具事件与 token 用量 | 重复发出工具请求，数值 token 被误判为凭证。合并请求、按调用 ID 去重并只保留已知数值计数                                                                                                                                    | 单次工具请求只记录一次，输入 3、输出 5 可读           |
| 存储拒写或并发写入    | 先改内存会误报成功，并发读改写可能相互覆盖。改用按任务排队和写后更新                                                                                                                                                       | 拒写后仍是 queued，并发四条记录的序号连续             |
| JetBrains 输入 /re    | [上一版发布失败](https://github.com/chainlesschain/chainlesschain/actions/runs/52126235165)，JDK 21 本地复现 1477 通过、1 失败。两个菜单均已含 /requests，原断言只检查五项                                                 | 改为精确检查六项及顺序，smokeTest 1478 通过           |
| npm 签名来源          | [镜像首次尝试](https://github.com/longfa/chainlesschain/actions/runs/52404914972) 在仓库校验失败，[镜像重试](https://github.com/longfa/chainlesschain/actions/runs/52405426065) 在切换 CI 运行时失败。两次均未到达 publish | 恢复签名仓库元数据，在正式仓库重新验证发行提交        |

## 20 项工程样本

本表按测试文件和触发条件索引。它们是可重放的工程回归，不计入任何 VERIFY01 活动。

| 编号 | 输入或条件                         | 检查结果                         | 测试文件                             |
| ---- | ---------------------------------- | -------------------------------- | ------------------------------------ |
| 01   | 创建含 apiKey 的任务               | 首事件为 1，敏感字段遮盖         | task-runtime.test.ts                 |
| 02   | 从 queued 直接完成                 | 拒绝非法转换                     | task-runtime.test.ts                 |
| 03   | 重用转换幂等键                     | 修订号不增加                     | task-runtime.test.ts                 |
| 04   | 游标 1，页长 2                     | 返回序号 2、3 和后续页提示       | task-runtime.test.ts                 |
| 05   | 任务重启                           | 从磁盘恢复状态和游标             | task-runtime.test.ts                 |
| 06   | 并发重复工具结果                   | 一条工具证据，保留数值用量       | task-runtime.test.ts                 |
| 07   | 存储拒写                           | 不提前确认                       | task-runtime.test.ts                 |
| 08   | 模型超时、恢复、取消               | 中断阶段可查，终态为 cancelled   | task-runtime.test.ts                 |
| 09   | 连续两轮文本                       | 两个完成事件，答案正文不入库     | agent-session.test.ts                |
| 10   | 管道背压                           | 排队一次                         | agent-session.test.ts                |
| 11   | 审批回调无效                       | 拒绝执行                         | agent-session.test.ts                |
| 12   | 本地模拟模型、批准写文件、重新连接 | 同一任务三轮完成，一次写工具成功 | e2e-agent-session.test.ts            |
| 13   | 任务 ID 含换行或超长               | 丢弃 ID，保留独立 trace          | headless-stream-coalesce.test.js     |
| 14   | VS Code 聊天中断                   | 对话 ID 贯通，观察事件标记取消   | agent-session-utf8.test.cjs          |
| 15   | 桌面审批事件                       | 关联任务且保留审批绑定           | coding-agent-session-service.test.js |
| 16   | 扩展工具缺任一准入条件             | 指明拒绝原因                     | agent-tool-admission.test.js         |
| 17   | MCP 信任状态损坏                   | 保留原记录，禁止执行             | project-mcp-trust.test.js            |
| 18   | 上下文条目替换                     | 旧会话清理不影响新来源           | context-source-ledger.test.js        |
| 19   | 租约过期重新领取                   | 2 次尝试、1 次副作用             | event-runtime-recovery-drill.mjs     |
| 20   | 只有旧提交成功或矩阵缺项           | 发布门禁拒绝                     | verify-release-gates.test.js         |

## 本地验证

- Agent SDK 全套 108 项、Agent Protocol 21 项、CLI 定向 275 项、运行时收敛 11 项、IDE 发布前置 14 项、VS Code 381 项、桌面会话 54 项全部通过。
- JetBrains 使用 Android Studio 附带的 JDK 21.0.8。Gradle smokeTest 与 test 成功。JUnit XML 中 1088 项，跳过 3 项，失败和错误均为 0。
- SDK 双构建、协议生成一致性、SDK 副本哈希、CLI 源码审核、IDE 能力清单、两个插件的版本检查、提交和推送前检查均通过。

## 范围限制

JSON 快照按任务保留完整历史，适合单写入者。凭证字段会被遮盖，自由文本须由调用方先脱敏。事件去重不能保证外部工具只产生一次副作用。此次回放验证的是已有 CLI 租约恢复机制及本地写入样本。

路线图中的 Spring Boot / FastAPI 统一编排、跨进程事务、桌面数据库适配、所有入口共享控制与证据界面、全仓增量符号索引、全工具统一 dry-run 和移动端策略尚未全部实现。尚无生产负载下恢复率和延迟达标的证据。未启动需要单独授权的 VERIFY01 36+9 活动。

## 正式发布记录

[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/52437852383) · [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/52437864266)

GitHub 托管 macOS ARM 容量不足，仅对 npm 发行使用 defer_macos=true。原始容量诊断见[托管作业](https://github.com/longfa/chainlesschain/actions/runs/52405337774/job/162105676750)。IDE 发布仍使用完整门禁。

[npm](https://github.com/chainlesschain/chainlesschain/actions/runs/52449782636) · [Open VSX](https://github.com/chainlesschain/chainlesschain/actions/runs/52454474426) · [JetBrains](https://github.com/chainlesschain/chainlesschain/actions/runs/52454482670)

- npm 标签 `v-npm-0-166-201-r2`。[门禁回执](https://github.com/chainlesschain/chainlesschain/actions/runs/52449782636/artifacts/18115680218) 确认 CLI CI 和 Strict Sandbox 均通过 Linux 与 Windows 检查。macOS 延期记录包含 test-macos、三系统 PM 恢复汇总和 macOS 原生能力测试。
- [注册表回读与签名](https://github.com/chainlesschain/chainlesschain/actions/runs/52449782636/artifacts/18114724378) 确认 Agent SDK 0.2.20 的签名核验于北京时间 12:50:48 完成。13 个子包全部完成归档比对，10 个 CLI 直接子依赖经公开注册表安装检查。随后 CLI 0.166.201 于 13:02:13 完成签名核验。两者的本地下载包 SHA-512 均与回执一致。
- VS Code 标签 `ide-vscode-v0.37.237`。公开清单推荐 CLI 0.166.201。Microsoft Marketplace 未发布。
- JetBrains 标签 `ide-jetbrains-v0.4.251`。Windows、Linux、macOS 各通过 2024.2 及 2025.2 两个宿主版本。[上传](https://github.com/chainlesschain/chainlesschain/actions/runs/52454482670/job/162282878191) 成功，[公开状态](https://github.com/chainlesschain/chainlesschain/actions/runs/52454482670/job/162285131389) 在 12 次查询后为 pending。[构建归档](https://github.com/chainlesschain/chainlesschain/actions/runs/52454482670/artifacts/18118557694) 已下载并解析，插件 ID 为 com.chainlesschain.ide，版本为 0.4.251。
- 12 月 29 日晚复查，[商店更新 1243445](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1243445) 已获批准并可公开下载。商店 ZIP 的 SHA-256 为 `b63c8be0c07614f88441097ceb74cb3bde588b2acf7d62dca08dd3a260e97e3a`，与构建归档的整包哈希不同。解压后 4 个条目的路径和内容均一致，插件清单显示版本 0.4.251，推荐 CLI 0.166.201。
