# ChainlessChain CLI 与 IDE 改进方案 · 对照 Claude Code 和 Codex

2026-12-26（北京时间） · 源码 `main@0c86199a2f` · 面向 CLI、VS Code、JetBrains 和测试维护者

[查看实施进度、真实模型复验与待验证项](./cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-26.md)

## 一、建议先做什么

**下一版先解决用户能否相信“已通过、已读完、已导出”这三个判断。** 同时修复项目指令超出预算的问题。再用已失败的交付验证首稿预检和上下文改进，最后扩展长任务体验。

| 顺序   | 用户目前会遇到什么                                                 | 建议交付                                                   | 依据                             |
| ------ | ------------------------------------------------------------------ | ---------------------------------------------------------- | -------------------------------- |
| P0 · A | 包装命令吞掉失败退出码后，失败套件可能显示通过。跑错文件也缺少提示 | 分开报告命令、目标测试文件和独立验收的结果                 | 真实 Vitest 报告回放             |
| P0 · B | 工具显示成功，但仍缺 43–65 行。多条预检问题只显示首条              | 两个 IDE 同步显示读取状态和多条诊断                        | 两端实际映射函数回放             |
| P0 · C | 导出当前对话可能保留令牌，导出持久会话可能遗漏异步工具结果         | 默认脱敏，列明范围和遗漏，失败保留旧文件                   | 合成凭据与 MCP 事件回放          |
| P0 · D | 项目规则可超过总预算，截断时可能损坏中文                           | 按剩余字节读取，区分本轮加载和目录预览                     | 内存文件系统与本仓库实测         |
| P1 · E | 首稿到独立验收才暴露夹具或接口错误                                 | 对可运行的草稿尽早反馈，优先补 Windows 和 macOS 的隔离预检 | 36+9 原始裁定与平台配置          |
| P1 · F | 早期读过的接口在首次写入时已不可见，用户难以定位消耗               | 有限保留公开接口证据，按请求查看上下文变化                 | 历史轨迹、三页读取回放、用量复算 |
| P2 · G | 等待长任务时缺少连续反馈，迁移权限配置时可能误解生效范围           | 增量进度、配置兼容提示、只读定位                           | 源码核对与配置实验               |

P0 可以独立修复和验收。**若目标是提高首稿通过率，优先验证 E 和 F**。B 改善人的判断，不能由此推断模型首稿成绩会上升。

## 二、版本、对标范围与已有能力

| 对象           | 本次核对                                                                                                                                                                                                                                                                                                                  | 对产品决策的影响                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code    | [2.1.358 正式版](https://github.com/anthropics/claude-code/releases/tag/v2.1.358)，12 月 24 日。查询时 [npm 标签](https://registry.npmjs.org/-/package/@anthropic-ai%2fclaude-code/dist-tags) 为 `latest=2.1.358`、`stable=2.1.352`，默认渠道为 [latest](https://code.claude.com/docs/en/setup#configure-release-channel) | 新版明确改进 Windows Git Bash 下隐含删除目标的判断。将它转为跨平台权限测试。规则追踪、上下文检查及 IDE 审阅取自持续更新的官方文档 |
| Codex CLI      | [0.180.0 正式版](https://github.com/openai/codex/releases/tag/rust-v0.180.0)，12 月 23 日，[npm latest](https://registry.npmjs.org/-/package/@openai%2fcodex/dist-tags) 一致                                                                                                                                              | 重点看部分历史导出、提交前压缩、MCP 长任务。`exec` 和 `review` 也增加推理强度选项，接入前需区分模型推理强度和评审流程深度         |
| ChainlessChain | [发布回执](./cli/evidence/release198-public/publication.json)为 CLI `0.166.198`、VS Code `0.37.234`、JetBrains `0.4.248`。CLI 发布提交 `fdc8c4af`，插件提交 `be1f63a5`                                                                                                                                                    | 本次复现使用上方主线源码。历史评测另有冻结构建，见第三节                                                                          |

对标采用两家公开发布记录、官方文档和已合入的变更说明。未对两款外部产品运行同题测评。CLI 版本号只适用于对应命令行产品。本文不据此推断模型、桌面端或扩展版本，也不作跨产品通过率排名。

相较[12 月 22 日方案](./cli-ide/plans/cli-ide-codex-claude-gap-review-2026-12-22.md)，项目已完成四种 Git 范围的快照审阅与行号校验、评论去重、双 IDE 只读审阅、工具事件恢复、JS 命名导出预检和逐请求用量统计。[实施记录](./cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-22.md)中的重复读取折叠仍属可选实验，合成样例约 34% 的降幅不能换算成真实费用节省。

后续版本也已修复可安全投递的截断余页，补充受阻区间及预检复核，并更新首装题勘误。[最后一题回放](./cli-ide/evidence/verify01-retest-20261222/cli-tool-fixes.md#L97)保留了原始失败。下文从这些修复之后仍可观察到的问题出发。

## 三、用失败任务决定优先级

### 先分清两批样本

两批候选都标为 `0.166.196`，构建和抽样不同。下表每格依次为**本轮通过数 / 可计分数（通过率），未判定数，外部生成中断次数**。外部中断不进入分子或分母。

| 冻结样本                                                                                         | 首稿                  | 一修                 | 二修               | 三修               | 最终累计       |
| ------------------------------------------------------------------------------------------------ | --------------------- | -------------------- | ------------------ | ------------------ | -------------- |
| [完整 36+9](./cli-ide/evidence/codex-claude-20261222/release-validation.md) · `8492e90435`       | 23/45（51.1%），0，10 | 12/21（57.1%），1，5 | 6/9（66.7%），0，0 | 2/3（66.7%），0，0 | 43/45（95.6%） |
| [前次首稿失败的 22 题复测](./cli-ide/evidence/verify01-retest-20261222/README.md) · `038279ad94` | 6/22（27.3%），0，12  | 7/16（43.8%），0，8  | 6/9（66.7%），0，1 | 2/3（66.7%），0，0 | 21/22（95.5%） |

完整组一修有 1 项未判，累计沿用之前有效裁定。另有一次独立验收环境准备失败，重验原稿。两组最终均有全部槽位的可归责结果。子集未重做另外 23 题，不能与完整组拼接。**尚无 `0.166.198` 完整 36+9 分数。**

- **先验证原实现能否跑通。** 完整组首稿 22 次失败中，19 次在原实现上已失败，3 次漏检变异。和 `0.166.194` 配对的 39 题，首稿从 32/39 降至 21/39。Linux 均为 11/12，Windows 从 10/14 降至 4/14，macOS 从 11/13 降至 6/13。平台是复查线索，不能单独解释退步。
- **先研究首稿，再决定是否加请求。** 复测首稿失败的 16 题中只有 5 题用满 72 次请求。[逐题记录](./cli-ide/evidence/verify01-retest-20261222/astra-review.md)表明既有读取后遗忘，也有写入时源码仍在、却模拟错对象的情况。

### 首稿之后的修正消耗了多少请求和 token

**完整 45 题。** [全组用量账本](./cli-ide/evidence/codex-claude-20261222/verify01-usage.csv)共 2,196 次请求，2 次用量未知。三轮修正占 858 次请求，已知 token 为 17,003,385 / 44,593,922，占 **38.13%**。

**失败题子集。** 下表只统计[另一次 22 题复测的用量账本](./cli-ide/evidence/verify01-retest-20261222/verify01-usage.csv)。两批均按 `round` 分组，每行按一次物理请求计，保留重试。仅累加实际返回的 `totalTokens`，缺失单列。

| 阶段 |  请求 | 用量未知 | 已知 token |
| ---- | ----: | -------: | ---------: |
| 首稿 | 1,027 |        2 | 23,872,320 |
| 一修 |   746 |        0 | 16,714,326 |
| 二修 |   492 |        2 | 11,264,810 |
| 三修 |   148 |        0 |  3,063,545 |
| 合计 | 2,413 |        4 | 54,915,001 |

子集三轮修正共 1,386 次请求，消耗 31,042,681 个已知 token，占 **56.53%**。两批题目构成不同，不能把比例差解释为版本退步。

对复测的修正按 `sample` 汇总，`first-run-darwin-vscode`、`first-run-linux-cli` 和 `verify-03` 合计 13,138,008，占修正已知用量的 **42.32%**。优先回放这三题，分别观察历史前缀、返回字段和计价别名。统计沿用原槽位标签，含替代入口，不能按标签推算操作系统成本。用量包含重复输入，不等同于账单或可节省金额。

## 四、P0 · 下一版可独立验证的四项修复

### A. 让“测试通过”对应到交付文件

**触发条件。** 普通 headless 会话显式使用 [`--expect-deliverable`、`--check-saved-tests` 和 `--saved-test-command`](../../packages/cli/src/commands/agent.js#L565)。[摘要解析器](../../packages/cli/src/lib/saved-test-execution.js#L3)读取用例计数和部分运行错误计数，未采纳 `success`、`numFailedTestSuites` 和各套件状态。[运行时](../../packages/cli/src/runtime/agent-core.js#L16649)检查声明文件运行前后的版本，却未比对实际执行的套件路径。

在独立临时目录用 Vitest 4.1.10 和 `--globals --reporter=json` 实跑。`other.test.js` 包含一条通过的测试，`target.test.js` 在加载时抛错。声明的交付目标始终为 `target.test.js`。

| 输入                                                                    | 现状                          | 期望                                          |
| ----------------------------------------------------------------------- | ----------------------------- | --------------------------------------------- |
| 两文件实跑，退出码 1，`success=false`，1 条通过、0 条失败、1 个失败套件 | `failed`                      | 保持失败                                      |
| 相同真实报告，仅模拟包装器把退出码变成 0                                | `passed`                      | 报告明确失败，显示套件加载失败                |
| 只运行 `other.test.js`，实际退出码 0                                    | 命令 `passed`，无目标归属判断 | 命令成功，目标 `unverified`，提示缺少哪个文件 |

**改动顺序**

1. 先在 [agent-saved-test-check.test.js](../../packages/cli/__tests__/unit/agent-saved-test-check.test.js)固定上表。解析完整报告时，明确失败优先于成功计数，保留拒绝、清理结果未知、文件变化等已有状态。输出截断、零用例、字段歧义不能推断成功。
2. 保留命令级 `execution.status`，新增版本化 `testScope`，写入目标状态、已覆盖和未证实的工作区相对路径及原因码。只认可同一工作区、同一文件版本且确有执行用例的报告。处理 Windows 路径、链接、重复文件名和部分运行。TAP 只有总数时照常显示命令结果。
3. 同步修改模型反馈、终端和 [`saved_test_check` 事件](../../packages/cli/src/runtime/headless-stream.js#L1311)。例如“命令执行成功，目标测试未确认运行”。旧客户端只识别总状态时，缺少目标证据的顶层结论降为 `unverified`。新增事件字段不得带原始日志。

**验收** · 上表和全绿对照均符合预期，截断、拒绝、并发改稿、只有跳过用例时误报通过数为 0。此路径与 [VERIFY01 隔离预检](../../packages/cli/src/lib/native-delivery-recovery.js#L118)分离，不能用命令结果替代独立验收。

### B. 两个 IDE 展示完整的读取状态和预检问题

[CLI 读取逻辑](../../packages/cli/src/lib/read-file-loop-guard.js#L1782)已区分未读范围和受阻续读，[流式出口](../../packages/cli/src/runtime/headless-stream.js#L1174)传递结果。向 VS Code 的 [chat-events.js](../../packages/vscode-extension/src/chat/chat-events.js#L203) 和用 JDK 21 编译的 JetBrains [ChatEvents.java](../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/ChatEvents.java#L339) 输入相同事件，两端结果一致。

| 输入                                                                                                | 两端实际结果                         | 目标文案或行为                                                    |
| --------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------- |
| `read_file` 成功，`readProgress.nextReadPaused=true`，`recoveryBlockedRange=43–65`，仍有 `nextRead` | `tool_done` 成功，没有范围说明       | “第 43–65 行未返回。续读已暂停，可在该范围搜索符号。”禁用直接续读 |
| 预检依次包含第 2 行缺声明、第 4 行缺命名导出                                                        | 只显示第 2 行，交换顺序只显示第 4 行 | 概要显示 2 项，展开列出两处位置                                   |
| 第一条未知，第二条有效                                                                              | 两端均无提示                         | 跳过未知项，保留有效项                                            |

**边界。** 目前[静态检查器](../../packages/cli/src/lib/native-candidate-static-preflight.js#L130)只扫描符合条件的已改动 JS 测试，最多返回 8 项。多问题回放使用显式开启的 `native_delivery_recovery` 检查点。普通聊天不会自动开启这套评测流程。普通保存检查目前只发 `firstIssue`，要支持多条需由 CLI 新增可选 `issues` 并保留旧字段。

**实施**

- 在两个映射器先区分执行错误、已暂停、存在 `readProgress.unreadRange`、可以继续、没有额外信息。仅使用合法正整数范围和固定文案，不转发源文件、任意 `hint` 或工具原文。出现可用游标时按原授权分页，续读前由 CLI 复核版本和权限。
- 修改 [VS Code 诊断映射](../../packages/vscode-extension/src/chat/agent-diagnostics.js#L171)和 [JetBrains 诊断映射](../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/ChatEvents.java#L192)。逐项校验路径、行号和已知错误码，在同一草稿版本内按位置、错误码和符号去重。上限 8 条，不能从 8 条推断还有多少。文件变化后将旧结果标为过期。
- 共用一组 JSON 固件，覆盖 0、1、2、8、超限、非法首项、重复及旧版事件。在两个真实宿主补测折叠、键盘导航、取消和乱序。验收要求有效项零丢失、暂停状态零错误续读。

**与历史样本的关系。** `first-run-darwin-vscode` 三修由 Linux VS Code 替代。第 47 次请求只收到 1–42 行，43–65 行需要扩至 43–194 行才构成完整源码。保持暂停符合读取约束。该稿还因移除的首条消息为助手回复而得到空历史凭据，普通复制也能通过断言。应同时回放合法前缀和空凭据两种路径，不能将漏检变异归因于提示缺失。[原交付与验收](./cli-ide/evidence/verify01-retest-20261222/cli-tool-fixes.md#L99)

### C. 对话导出默认脱敏，标明范围和缺失项

Codex 在 [#68976](https://github.com/openai/codex/pull/68976) 处理了分页历史缺口，无法确认完整时保留原文件和剪贴板。项目中有两种合理的导出范围，风险出现在各自的输出处理环节。

- [REPL `/export`](../../packages/cli/src/repl/agent-repl.js#L9681)直接写入[当前工作消息](../../packages/cli/src/repl/conversation-export.js)，[`cc session export`](../../packages/cli/src/commands/session.js#L828)读取持久事件且默认脱敏。将纯合成的 `'Bearer ' + 'X'.repeat(24)` 放入用户消息，前者渲染结果仍含原串。现有扫描器命中 1 处，调用脱敏器后原串消失。
- 用[正式构造函数](../../packages/cli/src/lib/mcp-task-delivery-contract.js#L126)构造包含 `demo-sentinel` 的 `mcp_task_delivery`。该事件可投影为外部参考消息，[历史视图](../../packages/cli/src/lib/session-transcript-history.js#L38)有对应分支。[持久导出渲染器](../../packages/cli/src/lib/agent-session-export.js#L41)单独收到该事件时只有标题与零轮次统计，未出现结果或省略说明。

**实施与验收。** 两条路径复用 [secret-scan.js](../../packages/cli/src/lib/secret-scan.js)，默认脱敏后再次扫描。保留现有显式 `--no-redact` 语义。文件头写明“当前工作上下文”或“已保存会话”，给出截断、脱敏与未呈现事件数。MCP 结果按外部参考单独标识，默认只给安全摘要，不增加助手轮次。按既有权限处理分支和撤回，禁止为补齐内容恢复不可见正文。完整导出遇到无法验证的缺页时停止覆盖，允许明确选择带缺口标记的部分导出。

在[导出端到端测试](../../packages/cli/__tests__/e2e/session-export-redact.test.js)增加两入口同一语料、跨截断边界的合成凭据、MCP、压缩、回退、损坏记录和写盘中断。临时文件只写脱敏后内容，验证成功再替换。预期测试凭据原文残留 0，受支持事件静默遗漏 0，失败后旧文件摘要不变。

### D. 项目指令严格按预算加载，并让用户看到实际来源

Claude Code 提供 [InstructionsLoaded 追踪](https://code.claude.com/docs/en/memory)和[上下文检查](https://code.claude.com/docs/en/context-window)。本项目已有 [onInstructionsLoaded](../../packages/cli/src/runtime/system-prompt.js#L96)，可直接复用。

**复现一。** [project-instructions.js](../../packages/cli/src/lib/project-instructions.js#L344)整文件读取后裁至 48 KiB，只在下一个文件开始前检查 192 KiB 总量。依次提供 `cc.md`、`cc.local.md` 和 `.claude/rules/` 下三份按名称排序的规则，ASCII 正文长度依次为 49,152、49,152、49,152、49,151、49,152 字节。实际加载 **245,759 字节**，超过 196,608 字节上限 **49,151 字节**，告警为 0。另以 49,151 个 ASCII 字符后接“汉”，末尾出现 `U+FFFD`。

**复现二。** 在本仓库根目录指定空的用户记忆目录，用 `composeSystemPrompt` 回调统计文件正文。完整模式 7 个文件、22,260 字节，精简模式 1 个、12,759 字节，关闭模式为 0。这里统计项目记忆部分，未计提示模板和其他系统规则。[VS Code](../../packages/vscode-extension/src/chat/chat-view.js#L2524)与 [JetBrains](../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/intellij/ConversationView.java#L2224)可传 `lean`。[`cc context --sources`](../../packages/cli/src/commands/context.js#L206)会从当前目录重新发现指令，不能据此证明历史轮次使用了哪些文件。

**实施与验收**

1. 用 `min(单文件上限, 剩余预算)` 限制读入，最多多探测 1 字节判定截断。只保留完整 UTF-8 字符，截断的导入行不解析，规则头不完整时跳过该规则并告警。分别记录源字节、采纳字节、提示模板开销，在最终渲染处再校验承诺的总上限。
2. 从已有回调记录模式、工作区相对来源、实际字节、截断及跳过原因。用户目录来源用别名。只保存必要元数据，区分“本轮已加载”“当前目录预览”“历史无记录”。不为统计额外读取被排除的文件。
3. 在 [project-instructions.test.js](../../packages/cli/__tests__/unit/project-instructions.test.js)覆盖最后一文件越界、零剩余、中文与四字节字符、嵌套导入、排除路径和精简模式。有效 UTF-8 输入不得因截断产生替代符，任何加载顺序均不得超预算，CLI 和 IDE 报告与实际回调一致。

## 五、P1 · 用失败交付改进首稿

### E. 提前运行可验证的草稿，先补齐平台可用性

[完整评测记录](./cli-ide/evidence/codex-claude-20261222/release-validation.md#L26)中，Linux 15 份首稿都进行了同镜像执行预检，首次 8 过、7 拒，其中 4 份随后达到预检要求。Windows、macOS 测试类首稿记录为 `image-not-pinned`。[工作流](../../.github/workflows/verify01-native-task-campaign.yml#L661)支持预置镜像 ID，[预检器](../../packages/cli/scripts/verify01-native-candidate-preflight.mjs#L403)还会检查本地引擎、时限与隔离条件。单一的镜像缺失原因不足以证明其余条件已满足。

| 取自[失败轨迹](./cli-ide/evidence/verify01-retest-20261222/astra-review.md)的样本 | 最小触发                                                                   | 新增回放应检查什么                                                                 |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `verify-10`                                                                       | 声称替换前后均为 141 字节，写出紧凑 JSON 后实际为 109                      | 在原实现执行，反馈实际与期望数值及草稿行号。等字节正对照应通过                     |
| `verify-11`                                                                       | 从空事件序列模拟已有会话，缺 `session_start`                               | 验证夹具初始化失败能否在最终提交前出现。加入合法起始事件作对照                     |
| `first-run-linux-cli`                                                             | 读过字段定义仍断言 `usage.amount`，公开接口返回 `cost`                     | 在已授权源码中核对返回结构和适用模型的计价能力，验证失败位置能否促成下一次有效编辑 |
| `verify-06`                                                                       | 请求 2 见过 `notifyStart`，请求 64 才写稿，用成 `notify`，错误码前缀也遗漏 | 同时检查方法调用和错误前缀。用 F 的可见性记录区分证据被裁剪与已见但误用            |
| `first-run-darwin-vscode`                                                         | 空凭据进入普通复制，原实现上的用例仍全绿                                   | 对照真实历史前缀和空前缀，保留独立变异判定，禁止将隐藏变异内容传给候选             |

**实施顺序**

1. 从[本地预检烟测](../../packages/cli/scripts/verify01-local-preflight-smoke.mjs)开始。每个平台分别记录镜像摘要、引擎类型、版本、启动耗时和跳过原因。优先使用已有隔离环境，Windows 和 macOS 分开确认 Docker Desktop 的 Linux 引擎。缺镜像、引擎不符、超时均为 `unchecked`，不回退到直接在宿主执行候选代码。
2. 复用已有保存检查和终稿复核。仅在完整落盘、版本变化且还有编辑机会时调度早期检查。以草稿摘要、公开依赖版本、运行环境和策略为缓存条件。检查结束时重新验证版本和权限，迟到的旧结果不能覆盖新稿。只返回允许公开的类别、位置和有限数值。
3. 为每个原稿建立修复对照，同一输入经过 CLI、VS Code、JetBrains 各受影响入口。分别记录“可运行、执行通过、独立验收通过”。普通会话只运行用户指定且已获授权的命令。已获授权的读写范围继续有效，增量能力走原审批流程。

**验收** · 受支持的失败、通过、环境不可用三类固定样例全部分对。按平台单列“实际执行数 / 符合条件的稿数”和“仍可编辑时收到有效反馈的次数 / 可归责预检失败次数”。先验证反馈能否提前到达，再评估首稿收益。

### F. 在相同上下文预算下，让首次写入仍能看到关键依据

Codex [#68618](https://github.com/openai/codex/pull/68618) 将新输入计入提交前的压力估算，只压缩旧历史，后台摘要完成后再次计算。Claude Code 的[上下文说明](https://code.claude.com/docs/en/context-window)列出了压缩后重新加载的内容。本项目已有[用户任务与预算保护](../../packages/cli/src/lib/context-memory-kernel/provider-context.js#L263)、[回合结束压缩](../../packages/cli/src/repl/agent-repl.js#L10987)和[按请求统计](../../packages/cli/src/lib/context-request-usage.js)。下一步应比较首次写入前最终送出的内容。

**可复现实验。** 同一版本的三行文件依次为 `router.notifyStart();`、`helper.second();`、`helper.third();`。通过 `ReadFileLoopGuard.read` 每次只读一行。备用摘录 `findingsHint` 是否含首行依次为真、真、假，第三次摘录只有 357 字符。[当前实现](../../packages/cli/src/lib/read-file-loop-guard.js#L1718)每个文件仅保留最近两页，每页最多 3,000 字符，[合并预算](../../packages/cli/src/lib/read-file-loop-guard.js#L2103)为 10,000 字符。这个实验只证明备用摘录的替换行为。正常对话历史可能仍含首行。

**实施和回退**

- 在原有预算内比较“最近两页”与“最近页加已读取的相关接口位置”。优先保留与当前修改直接相关的公开签名、返回值或错误码所在行，附版本、行号与截断标记。来源仍按不可信数据处理。切换工作区、文件变化或撤权即失效。禁止从未投递、已遮蔽或独立验收内容中提取线索。
- 在[提交上下文](../../packages/cli/src/runtime/agent-core.js#L17868)前估算新输入、受保护历史、工具描述与保留输出的总量。只对旧历史执行一次必要压缩。若新输入自身已触及软限制，提示可行的拆分范围，避免反复摘要。用最终发送的消息验证可见性，不能用“曾读过”替代。
- 将 `cc context <id> --sources --json` 已有的 `requestUsage` 投影接到 [VS Code](../../packages/vscode-extension/src/chat/introspect-commands.js#L17) 和 [JetBrains](../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/IntrospectArgs.java#L25)。点开用量后按页显示首次写入、重试、压缩、缓存读写及未知用量。只传计数和原因码，保留当前摘要作为旧版回退。
- 先离线回放 `verify-06`、`verify-03` 以及“证据仍在但用错”的 `verify-27` 对照。在[现有可见性测试](../../packages/cli/__tests__/unit/read-file-loop-guard.test.js#L1984)覆盖第三页、换版、跨入口、供应商裁剪和大段粘贴。新增保留策略先关闭，若旧证据误用、重复注入或预算超限，立即恢复原策略。

**比较指标** · 分母为在首次写入前已合法读到指定证据的样本，分子为该证据在首次写入决策对应的最终请求里仍可见的样本。没有发生写入的样本另列。固定三页样例要求首行证据可用，撤权和换版后旧证据可见数为 0。同步比较首次写入请求序号、输入 token 中位数和 P95、同版本重复页、缓存命中及独立首稿结果。

## 六、P2 · 复用现有能力完善交互

### G1. 长任务进度与恢复

Codex 的 [MCP 任务跟踪](https://github.com/openai/codex/pull/68372)和[进度展示](https://github.com/openai/codex/pull/68972)把更新关联回原始调用。项目已有实验性的 HTTP(S) 持久任务。[运行时 watch](../../packages/cli/src/lib/mcp-task-runtime.js#L432)有 `onUpdate`、租约、超时和结果投递，而 [`cc mcp tasks watch`](../../packages/cli/src/commands/mcp-tasks.js#L145)只等最终结果，未绑定该回调。

- 先增加可选 `--progress`，人读进度写入标准错误，`--json` 的标准输出仍只有一个最终对象。再由 CLI 按协商能力投递带会话、任务、原调用标识和序号的事件。两个插件只更新原任务卡，断线重连查询现有状态。
- 明确区分停止观察、已请求远端取消、远端已取消。等待输入时只展示当前协议支持的操作，禁止自动批准或重新执行原始工具。只有真实上报的进度才显示百分比。
- 用[运行时测试](../../packages/cli/__tests__/unit/mcp-task-runtime.test.js)和[命令连接测试](../../packages/cli/__tests__/unit/mcp-task-cli-connector.test.js)模拟超时、断线、重复、乱序和丢失租约。目标为原始调用 1 次、成功结果投递最多 1 次、结束后无迟到更新，不支持新事件的插件仍能读到终态。

### G2. 配置迁移与 IDE 审阅

- **权限。** Claude Code 的 [`sandbox.filesystem.ask`](https://code.claude.com/docs/en/settings-reference#sandbox-filesystem-ask)用于沙箱内命令，有独立的适用条件。本地把 `{filesystem:{ask:["docs"]}}` 和空对象分别传入 [normalizeSandboxPolicy](../../packages/cli/src/lib/agent-sandbox.js#L283)，结果相同。这只能证明该字段在此处未生效。建议先由 `doctor` 标示不支持的字段，并展示实际执行后端与生效规则。再为 Windows Git Bash 中目录变化、通配符和隐含目标增加纯解析测试，禁止真实删除。目标无法确定时沿用现有审批和拒绝规则。
- **审阅。** 参考 [Claude Code 的 VS Code 审阅流程](https://code.claude.com/docs/en/vs-code)，将 [VS Code 输出报告](../../packages/vscode-extension/src/ui/snapshot-review.js#L166)和 [JetBrains 只读对话框](../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/intellij/SnapshotReviewAction.java#L98)升级为可定位的只读列表。定位前核对快照对象、路径和差异片段。同名工作区文件已变化时只打开原快照。用户选择修复时先生成草稿，另行确认应用。
- **模型控制。** 保留 [`cc review --effort`](../../packages/cli/src/commands/review.js#L1570) 的评审深度和 [`cc agent --think`](../../packages/cli/src/commands/agent.js#L361) 的模型选项。IDE 分别显示用户选择、实际采用值和未生效原因。切换模型时按提供商能力校验，不静默提高成本或审批权限。

## 七、实施排期与验收

以下为研发估算。假设一位 CLI 维护者、一位插件维护者并行，测试与基础设施有人协助。按工作日计算，不含等待外部运行器、商店审核或另行授权的在线测评。

| 时间        | 牵头与依赖                                 | 可独立合并的交付                                                     | 退出条件                                                                         |
| ----------- | ------------------------------------------ | -------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 第 1–2 天   | CLI 与两端插件                             | A 的报告样本、B 的共享事件、C 的合成凭据与导出样本、D 的字节边界测试 | 先在基线重现，固定输入、源码版本、预期和实际输出                                 |
| 第 3–5 天   | CLI 运行时、插件并行                       | A 的目标归属，B 的读取及诊断映射，C 的统一脱敏，D 的剩余预算         | 每项原触发和正对照通过。旧 CLI 配新插件及新 CLI 配旧插件均能工作                 |
| 第 6–8 天   | 插件与测试，依赖 A–D                       | 两个原生宿主验收、实际加载记录、三平台预检能力表                     | 四项 P0 逐条附回放记录，列出未验证的平台和具体原因                               |
| 第 9–13 天  | 运行时与测试，依赖 E 的环境检查和 D 的计量 | E 的失败稿与对照回放，F 的上下文策略开关和逐请求查看                 | 同一输入对照可复算，实际覆盖与跳过分列，未证明收益的策略保持关闭                 |
| 第 14–18 天 | MCP、CLI 及插件                            | G1 的命令进度和插件卡片，G2 的配置提示、定位原型                     | 断线不重复执行，过期定位不误跳，配置不支持时有明确提示。新增后端授权能力另行评估 |

**交付与回退。** 先在协议中增加可选字段和共享样例，再接入插件。可关闭新的展示与上下文策略，保留原有命令和事件。对于测试结果证据缺失或脱敏失败，回退到“未确认”或停止导出。禁止回退到误报通过或静默明文写出。

**效果验证分两层**

1. **现在可以做的工程回放。** 每个问题保留样本或最小输入、平台、入口、代码版本、执行阶段、实际与期望、修复提交和同入口复验。原生交付裁定与工程复验分栏。优先比较首稿在原实现上的错误数、变异漏检数和每题首次有效反馈时间。固定对照要求 P0 零误报、已授权可续读路径不退化、旧版格式仍可读。
2. **另行授权后的 VERIFY01。** 仅在明确授权后手动使用 `confirm_live=true`。冻结包摘要、模型、题目、验收器和入口，采用提供商上下文上限，保留每个请求的用量与错误。每题最多三次候选修正，必须有上一稿独立验收的可归责失败，同入口接收已核验草稿和绑定反馈，通过即停。基础设施与供应商中断单独重试，不消耗修正。替代槽位记录原样本、替代样本、两边平台和入口、原因及回执，只计一次。题意修订需同步注册题目、受影响的检查器与对应首装样本，保留历史身份和裁定。

**建议的试验目标。** 相对另行冻结的当前基准，在同题、同规格、同平台和同入口的配对样本中，首稿通过率争取提高 10 个百分点，最终累计通过数不降，每题已知 token 中位数不升。若有 45 个有效配对，净增加 5 个首稿通过相当于 11.1 个百分点。逐轮报告通过、失败、未判、外部中断和实际计分数，另列过转失、失转过和用量缺失比例。样本或用量覆盖不同则说明限制，不能据单轮波动宣称稳定收益。

**发布边界。** 在线评测独立于发布门禁。若后续决定发版，按 [仓库发布约定](../../AGENTS.md)核验依赖子包、CLI、双 IDE 的先后顺序和精确提交矩阵。CLI 使用 GitHub Actions OIDC、CLI CI 与 CLI Strict Sandbox，插件分别执行原有发布检查。同步 CLI 与根 README、官网、设计和用户文档。

## 附录 · 如何复核本次发现

本次使用 Windows、Node.js 22.20.0、Vitest 4.1.10 和 JDK 21.0.8。A 使用临时测试项目，B 使用 VS Code 映射模块及重新编译的 JetBrains `ChatEvents.java`，C、D、F 为函数级回放。没有启动真实 IDE 窗口，没有对外部产品做性能测试，也没有发起新一轮 36+9。以下示例从仓库根目录运行，不请求模型。

### 检查命令报告、导出和读取状态

将下列代码交给 `node --input-type=module` 的标准输入。为便于复制，第一例使用真实报告的最小字段集。预期旧版依次出现 `failed`、`passed` 的矛盾结果，脱敏前后为 `1 true false`，读取事件没有 `note` 内容。

```js
import { createRequire } from "node:module";
import { summarizeSavedTestExecution } from "./packages/cli/src/lib/saved-test-execution.js";
import { renderConversationMarkdown } from "./packages/cli/src/repl/conversation-export.js";
import {
  scanSecrets,
  redactSecrets,
} from "./packages/cli/src/lib/secret-scan.js";

const stdout = JSON.stringify({
  success: false,
  numPassedTests: 1,
  numFailedTests: 0,
  numFailedTestSuites: 1,
  testResults: [
    { name: "other.test.js", status: "passed" },
    { name: "target.test.js", status: "failed" },
  ],
});
for (const exitCode of [1, 0]) {
  const r = summarizeSavedTestExecution("vitest run --reporter=json", {
    stdout,
    exitCode,
  });
  console.log(exitCode, r.status);
}

const sample = "Bearer " + "X".repeat(24);
const md = renderConversationMarkdown([{ role: "user", content: sample }]);
console.log(
  scanSecrets(md).length,
  md.includes(sample),
  redactSecrets(md).includes(sample),
);

const require = createRequire(import.meta.url);
const {
  mapAgentEvent,
  createTurnState,
} = require("./packages/vscode-extension/src/chat/chat-events.js");
console.log(
  mapAgentEvent(
    {
      type: "tool_result",
      tool: "read_file",
      is_error: false,
      result: {
        nextRead: { offset: 43, limit: 23 },
        readProgress: { nextReadPaused: true },
        recoveryBlockedRange: { startLine: 43, endLine: 65 },
      },
    },
    createTurnState(),
  ),
);
```

### 复算修正用量

以下三个仓库脚本已在本次调研中离线运行，分别检查完整组回执、共同样本和失败题复测。它们不会重新执行候选。

```powershell
node docs/research/cli-ide/evidence/codex-claude-20261220/check-verdicts.mjs docs/research/cli-ide/evidence/codex-claude-20261222
node docs/research/cli-ide/evidence/codex-claude-20261222/compare-rounds.mjs
node docs/research/cli-ide/evidence/verify01-retest-20261222/check-retest.mjs
```

用 `python -` 执行以下标准库脚本，输出物理请求数、用量缺失数、已知总量、修正已知量及前三个槽位。将路径中的 `verify01-retest-20261222` 换为 `codex-claude-20261222` 可核对完整组。

```python
import csv
from collections import Counter

path = "docs/research/cli-ide/evidence/verify01-retest-20261222/verify01-usage.csv"
with open(path, encoding="utf-8", newline="") as src:
    rows = list(csv.DictReader(src))
known = [r for r in rows if r["totalTokens"]]
corrections = Counter()
for row in known:
    if row["round"] in {"1", "2", "3"}:
        corrections[row["sample"]] += int(row["totalTokens"])
print(len(rows), len(rows) - len(known), sum(int(r["totalTokens"]) for r in known))
print(sum(corrections.values()), corrections.most_common(3))
```
