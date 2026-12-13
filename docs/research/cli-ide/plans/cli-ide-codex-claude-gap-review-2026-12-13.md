# ChainlessChain 对照 Codex 与 Claude Code 的差距与优化建议（2026-12-13）

[研究索引](../../README.md) · [上一轮复核](./cli-ide-codex-claude-gap-review-2026-11-27.md) · [本次离线复核与复现代码](../evidence/codex-claude-20261213/README.md)

**建议优先解决两件事。** 用户在自动压缩期间改变要求时，Agent 应在下一次模型调用前处理新输入。模型流已经失败时，追踪记录也应显示失败。这两项都在当前源码中用模拟输入复现，影响用户能否及时改变任务，以及团队能否从监控中看见故障。

提高交付率的首选切入点是**生成测试时核对公开接口和断言**。最近一批 45 个样本中，11 个最终未通过的样本消耗了 1,495 次请求，占全部请求的 51.5%。其中 9 个集中在前九道题及其首装版本。优先核对这组题能同时覆盖计价、分页、会话历史和测试夹具。

| 优先级 | 用户可能看到的现象                               | 本次证据                           | 建议从哪里改                             |
| ------ | ------------------------------------------------ | ---------------------------------- | ---------------------------------------- |
| P0     | 已追加限制，压缩后还按旧要求请求一次模型         | Agent 循环离线复现                 | 压缩完成后、下一次模型调用前检查等待输入 |
| P0     | 用户收到失败，监控中的模型调用却为成功           | 三组对照复现                       | 结束模型 span 前识别返回值里的流错误     |
| P1     | 新模型提前触发上下文压力提示，内置费率无法匹配   | 配置回退已复现，压缩频率影响待测   | 更新并核验端点、模型、协议和费率的组合   |
| P1     | 生成的测试能加载，却验证了错误的预期             | 历史原生验收，已有部分修复         | 让候选先核对公开行为，再按独立反馈修正   |
| P1     | Web 显示空队列，用户无法分辨查询失败和确实无任务 | 消息处理函数离线复现，另有源码证据 | 区分空、不可用和部分结果，统一任务状态   |
| P2     | 多会话清理、编辑审批和工具更新存在跨入口风险     | 仅有待验证场景                     | 用双会话、双 IDE 和可变 MCP 服务做回归   |

优先级按影响范围、是否能复现及可能造成的额外操作排序，供排期参考。下文把“本次复现”“历史回执”“待验证”分开标记。所有验收目标均为建议。

## 对照范围和基线

“Claude”按与本项目编程场景直接可比的 Claude Code 处理。覆盖 CLI、Agent 运行时、VS Code、JetBrains 和 Web 任务页，并检查桌面端的任务衔接。未评测通用聊天、移动端或模型智力，也没有用三款产品运行同一套付费题目。

| 对象                  | 截至评估日核到的基线                                                                                                                                                                                                                 | 与本次研究相关的变化                                                                                                                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenAI Codex          | [官方更新日志](https://learn.chatgpt.com/docs/changelog)列出的 12 月 11 日 [CLI 0.177.3](https://github.com/openai/codex/releases/tag/rust-v0.177.3)，同时查阅 [0.177.0](https://github.com/openai/codex/releases/tag/rust-v0.177.0) | 按服务商筛选可用选项，保留会话切换时的实时状态，修复压缩期间的追加输入                                                                                                                                                                        |
| Anthropic Claude Code | [官方更新日志](https://code.claude.com/docs/en/changelog)及 12 月 11 日 [v2.1.346](https://github.com/anthropics/claude-code/releases/tag/v2.1.346)                                                                                  | 补充错误追踪，修复中断后输入、共享工作树、VS Code 编辑保留和 MCP 工具刷新等问题                                                                                                                                                               |
| ChainlessChain        | GitHub `main` 提交 [8a66137a3e](https://github.com/longfa/chainlesschain/commit/8a66137a3ecf250f56febade2d4dd341600033a1)                                                                                                            | [根 README](../../../../README.md)记录的公开配对为 CLI `0.166.185`、VS Code `0.37.221`、JetBrains `0.4.235`。[CLI README](../../../../packages/cli/README.md)将 `0.166.186 / 0.37.222 / 0.4.236` 列为候选。本次按仓库记录区分版本，未重查商店 |

与 11 月报告相比，已有的分页搜索、会话恢复、工具边界交接、交付回读、后台命令失败展示和 MCP 延迟启动应继续复用。新增工作集中在这些能力相互衔接时发生的问题。上游修复只提供测试思路，不能直接证明本项目有同类缺陷。

## 1. 长任务中，让追加要求在下一次调用前生效

**本次复现。** 设想用户在压缩历史时补充“只分析，先别写文件”。[Codex 的回归测试说明](https://github.com/openai/codex/pull/66531)明确检验压缩后的第一个请求只含一次追加内容。[Claude Code 2.1.346](https://github.com/anthropics/claude-code/releases/tag/v2.1.346)也修复了取消压缩后下一条消息可能被忽略的情况。

项目中有三种不同的交互方式。

- [终端 REPL](../../../../packages/cli/src/repl/agent-repl.js)普通输入按顺序排到当前回合结束，另有独立压缩逻辑。
- [交互流](../../../../packages/cli/src/runtime/headless-stream.js)支持立即中断，也能在工具批次完成后通过 `shouldYieldToUser` 交还控制权。[已有测试](../../../../packages/cli/__tests__/unit/headless-stream-interrupt.test.js)覆盖后者。
- [App Server](../../../../packages/cli/src/lib/app-server/server.js)提供 `turn/start` 和 `turn/interrupt`。此次核对的请求表里没有独立的 `turn/steer`。

在 [agent-core.js](../../../../packages/cli/src/runtime/agent-core.js) 中，等待输入检查位于自动压缩之前。用六条消息和模拟压缩器对照，进入循环前已有输入时，模型调用为 0 次。在压缩器内把输入标为等待后，循环仍用原要求调用了 1 次模型。这个实验没有触发写文件，也没有证明消息永久丢失。

**改法与验收。** 在历史替换和用量结算完成后、发出下一次主模型请求前复查输入。若有新要求，先交还宿主，再由宿主带上新要求继续。界面清楚区分“排到下一轮”“调整当前任务”“立即停止”。用相同输入分别验证压缩成功、降级、中断和工具执行中四种时序。要求追加内容在首个可用请求中恰好出现一次，旧要求不额外触发调用，已完成工具不重跑，普通非交互流保持原有顺序。

## 2. 让模型调用记录与实际错误一致

**本次复现。** [Claude Code 2.1.346](https://github.com/anthropics/claude-code/releases/tag/v2.1.346)补充了错误类型和失败回合状态。[Codex 的错误分类改动](https://github.com/openai/codex/pull/65356)区分供应商错误子类，并检查其是否与最终错误相符。这为区分“某次请求失败”和“整个任务最终失败”提供了参考。

项目已有 [OpenTelemetry 记录器](../../../../packages/cli/src/lib/telemetry/span-recorder.js)与[请求用量台账](../../../../packages/cli/src/lib/runtime-usage-ledger.js)。问题发生在 [Agent 主循环](../../../../packages/cli/src/runtime/agent-core.js)的处理顺序。自定义服务的流缺少结束标志时，可以返回带 `streamFailure` 的部分结果。`_withSpan` 在调用返回时先结束追踪，外层稍后才抛出错误。

| 模拟调用           | 调用方结果     | `agent.model` 当前状态 | 预期    |
| ------------------ | -------------- | ---------------------- | ------- |
| 正常完成并返回用量 | 成功           | `ok`                   | `ok`    |
| 直接抛错           | 失败，用量未知 | `error`                | `error` |
| 部分结果携带流错误 | 失败，用量未知 | `ok`                   | `error` |

**改法与验收。** 在模型 span 结束前把明确的流失败映射到稳定错误类别，保留真实的用量结算状态。单独缺少用量时保留“未知”，不能据此推断请求失败或费用为零。用已有调用标识关联请求、重试和最终回合。补测“首请求失败，重试成功”与“已返回用量，随后流失败”，确保每次调用只结算一次，最终回合可成功。默认不导出提示词、原始错误正文或凭据。该观察只针对模型 span，未发现依据将其归因为历史交付失败。

## 3. 新模型的能力目录需要跟上发布节奏

**本次复现。** [Codex 0.177.3 的实现与测试](https://github.com/openai/codex/pull/67276)将 GPT‑6.3 Astra 加入内置目录，并针对 Bedrock 和 Vertex AI 分别过滤不受支持的选项。值得借鉴的是端点差异处理。

以 `provider=openai`、官方 `/v1` 地址、无窗口覆盖为条件，调用 [resolveModelCapabilityProfile](../../../../packages/cli/src/lib/model-capabilities.js) 和 [lookupRate](../../../../packages/cli/src/lib/llm-pricing.js) 得到以下结果。

| 模型                      | 项目规划窗口（token） | 选择的协议       | 内置费率 | 官方规格                                                                                          |
| ------------------------- | --------------------: | ---------------- | -------- | ------------------------------------------------------------------------------------------------- |
| `gpt-6.1-sol`（本地对照） |             1,050,000 | Responses        | 命中     | [已登记的本地目录](../../../../packages/cli/src/lib/model-context-catalog.js)                     |
| `gpt-6.2-sol`             |         128,000，估算 | Chat Completions | 未匹配   | [上下文 1,050,000，最大输出 128,000](https://developers.openai.com/api/docs/models/gpt-6.2-sol)   |
| `gpt-6.3-astra`           |         128,000，估算 | Chat Completions | 未匹配   | [上下文 1,050,000，最大输出 128,000](https://developers.openai.com/api/docs/models/gpt-6.3-astra) |

两个新模型都落到 `provider-default`。这会让规划器低估官方窗口，可能过早触发压缩。实际触发次数及工具兼容性仍需在线验证。官方窗口、输出上限和账户可用额度是三个不同的量。[LK 目录](../../../../packages/cli/src/lib/lk-model-catalog.json)已有 GPT‑6.2 Sol，但 LK 是独立通道，不能把本表外推到 LK 或据此解释 VERIFY01 的成绩。

**改法与验收。** 继续使用[现有周检](../../../../.github/workflows/model-catalog-review.yml)和[审核脚本](../../../../packages/cli/scripts/review-model-catalog.mjs)。当前脚本引用的[快照](../../../../packages/cli/__tests__/fixtures/model-catalog-review-2026-10-29.json)仍以 Codex `0.160.0`、Claude Code `2.1.289` 为参照。把新版提醒转成可核对的差异清单，逐项验证官方窗口、工具协议、输入类型、缓存价格与长上下文阶梯。CLI 和双 IDE 共同显示数值来源。回归覆盖官方直连、同名自定义网关、显式限制、未知后缀和渠道切换。只有已核验组合使用新规格，未定价继续显示未知。

## 4. 从 45 个样本判断哪些改进最值得投入

**历史原生验收。** [12 月 12 日结案记录](../../cli/evidence/verify01-release186-campaign-20261212.json)对应产品提交 `e934aec8ec`、冻结项目 `880aa659c9`、[勘误三与恢复策略 v5](../../cli/verify01-package-sets/2026-12-12-lk-release186-task-edition-2-errata-3.json)，模型为 LK 路由的 GPT‑6.2 Sol。这里复算该批独立结果。当前源码和同版本号的新候选均有后续改动。

| 轮次           | 通过 / 实际计分 | 本轮通过率 | 本轮未通过 | 待评 | 外部中断尝试 | 该轮请求 |
| -------------- | --------------: | ---------: | ---------: | ---: | -----------: | -------: |
| 首轮           |         30 / 45 |      66.7% |         15 |    0 |            1 |    1,678 |
| 第一次修正     |          2 / 15 |      13.3% |         13 |    0 |            0 |      655 |
| 第二次修正     |          2 / 13 |      15.4% |         11 |    0 |            0 |      569 |
| 最终按样本去重 |         34 / 45 |      75.6% |         11 |    0 |            1 |    2,902 |

- `first-run-linux-jetbrains` 在宿主准备阶段遇到 Gradle 依赖 HTTP 429，未发模型请求。中断尝试排除在分子、分母和修正次数之外，重试后计分。15 个原计划 macOS 的槽位因容量限制改由 Linux 承接 10 个、Windows 承接 5 个，保留原样本 ID 和入口，各计一次。该批没有提供 macOS 原机完成率。
- 入口首轮和最终分别为 CLI 11/15 → 12/15、VS Code 10/15 → 12/15、JetBrains 9/15 → 10/15。入口分配的题目不同，不能由此给 IDE 排名。
- 常规任务最终 29/36，独立首装 5/9。按[首装与常规题映射](../../cli/evidence/verify01-task-edition-2-errata-4-20261212/audit.json)匹配前九道常规题后，常规组首轮 3/9、最终 4/9，首装组首轮 4/9、最终 5/9。**直接用全部常规任务作对照会夸大首装问题。** 两组都没有通过的题目是 `verify-03`、`verify-04`、`verify-09`。
- 两轮修正共用 1,224 次请求，新增 4 个通过。2,902 次请求中有 2,899 次带用量。请求数可以衡量返工规模，不能直接换算费用。详细去重算法见[离线复核](../evidence/codex-claude-20261213/README.md)。

### 先让候选证明它理解了公开行为

[Claude Code 的验证建议](https://code.claude.com/docs/en/best-practices)把可执行检查、独立审查和运行证据分开。[Codex CLI](https://learn.chatgpt.com/docs/codex/cli)支持在同一工作流检查命令、差异和变更。ChainlessChain 已有独立验收和绑定草稿的反馈，还可把公开行为的核对提前到生成断言时。

| 原始失败样本                                          | 回执中的具体问题                                             | 建议增加的通用检查                                                                                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-03`、`verify-04` 及其两份首装                 | 精确费率与别名混用，按汇总桶套阶梯，重复扣除缓存             | 从公开实现提取单位和计费顺序。构造输入总量相同、单次请求分布不同的两组公开例子，先手算再核对                                                        |
| `verify-09` 及其首装、`verify-08`、`verify-07` 的首装 | 非法字段、摘要前缀缺失、遗漏分支自身正文、把页大小当增量游标 | 先用公开构造函数跑通正例，再只改一个字段验证反例。分别记录页大小、全量位置和分支写入                                                                |
| `verify-11`、`verify-21`                              | 误读更新返回值与恢复接口，缺少 `dirname` 导入                | 写断言前检查返回结构。保存后立即检查导入和实际执行的测试数，避免把未加载的测试当作已验证                                                            |
| `verify-05`                                           | 候选误判安装状态，旧题面也混淆了配置检查与认证派发           | [勘误四](../../cli/evidence/verify01-task-edition-2-errata-4-20261212/audit.json)修订后，常规与首装均首轮通过。保留新身份下的 2/2，原批次仍为 34/45 |

**已有进展。** [12 月 13 日复盘](../../cli/evidence/verify01-release186-postmortem-20261213.md)记录了计价匹配、提前静态检查和结束前提醒的工程回放。[勘误六候选](../../cli/verify01-package-sets/2026-12-13-lk-release186-task-edition-2-errata-6.json)已选用 `native-delivery-recovery-v6`。[恢复逻辑](../../../../packages/cli/src/lib/native-delivery-recovery.js)受 VERIFY01 策略和执行条件控制，[VS Code](../../../../packages/vscode-extension/src/chat/agent-diagnostics.js) 与 [JetBrains](../../../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/ChatEvents.java)已有对应提示。该清单只能证明候选配置。当前基线未见这套配置的新一批 45 项结案记录。

**下一步。** 用上述三对共同失败题做定向复测，再看其余原始失败。把可复用的检查做成普通编码任务可选的保存后验证，展示检查命令、对应文件版本、执行数、第一条有效错误和仍未验证的部分。只使用公开接口与已授权测试，不把题号、隐藏验收规则或特定答案写入运行时。先测首轮通过数、首次有效诊断前的请求数、相同失败重复次数，再看两轮修正的新增通过数。

后续完整批次继续沿用服务商上下文限制，保留逐请求用量与错误。只有上一份交付独立判失败后，才把该草稿及绑定反馈交由原入口修正，最多两次，每次独立复验，通过即停。外部中断单独重试。工程回放、勘误和新包结果各留原身份。

## 5. 让任务列表能够解释“为什么没有结果”

**本次复现及源码核对。** [Codex 的会话切换改动](https://github.com/openai/codex/pull/66555)保留活动会话的实时输出和编辑状态。[Claude Code Agent View](https://code.claude.com/docs/en/agent-view)把等待输入、运行和完成分组，并能进入对应会话。对 ChainlessChain 而言，第一步是让每个入口都知道查询覆盖了哪些任务。

- [CLI 任务命令](../../../../packages/cli/src/commands/tasks.js)通过 [TaskRecord](../../../../packages/cli/src/lib/task-record.js)汇总后台命令、MCP、Agent、调度与 Cowork。默认只从最近 100 个会话找 MCP 任务，读取失败的会话被跳过。`--session` 可指定会话，但全局响应没有说明缺失范围。
- [WebSocket 服务](../../../../packages/cli/src/gateways/ws/ws-server.js)的 `tasks-list` 查后台任务管理器。在模拟初始化异常和正常空列表两种情况下，实际都返回 `tasks: []`。[Web 面板](../../../../packages/web-panel/src/stores/tasks.js)会将这个空数组写入列表。用户可能误以为工作已经结束。
- [VS Code](../../../../packages/vscode-extension/src/ui/worktree-tasks-view.js) 与 [JetBrains](../../../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/WorktreeTasks.java)已有工作树任务入口。[桌面协调器](../../../../desktop-app-vue/src/main/ai-engine/agents/agent-coordinator.js)也有活动任务与持久记录。应先核对这些记录的来源和权限，再决定哪些任务能跨入口操作。

**改法与验收。** 复用 TaskRecord，先将“加载失败”“结果不完整”“确认无任务”分开，保留上次成功快照并标记时间。为获准查看的会话增加分页和续查，显示来源、等待原因与返回原会话的入口。动作仍由所属运行时核验。用 101 个会话、一个读取失败的来源、一条等待审批和一条后台失败任务验证。要求较早的活动任务可继续查到，断连重连不重复，单一来源失败不清空其余结果，等待审批的任务不会被误示为已完成。

## 6. 把上游近期修复变成三组回归场景

下列场景来自 [Claude Code 2.1.346 发布说明](https://github.com/anthropics/claude-code/releases/tag/v2.1.346)。本次仅核对相关代码和已有用例，**尚未证实本项目发生过相同故障**。

| 场景                     | 本项目已有基础                                                                                                                                                                                                                                                     | 建议的验收条件                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 多会话共享工作树         | [后台监督器](../../../../packages/cli/src/lib/background-agent-supervisor.js)检查活动进程、待审批和未决操作。[批量清理](../../../../packages/cli/src/harness/worktree-isolator.js)使用 [Git 状态检查](../../../../packages/cli/src/lib/worktree-cleanup-safety.js) | 两个会话引用同一工作树，结束一个后另一个仍可继续。分别测试干净目录、未提交变更、待回答和进程异常退出                      |
| IDE 预览期间发生并发修改 | 双 IDE 已有工作树与合并审查。普通文件编辑的审批路径需单独测                                                                                                                                                                                                        | 在 IDE 预览中手工修改文件，同时完成另一子任务，再在终端确认。保留用户编辑，旧预览失效时重新展示差异，确认只能作用于原请求 |
| MCP 服务运行中修改工具   | [MCP 客户端](../../../../packages/cli/src/harness/mcp-client.js)收到变更通知会刷新。[现有测试](../../../../packages/cli/__tests__/unit/mcp-client-list-changed.test.js)已覆盖未声明能力但实际发通知的服务                                                          | 另测完全不发通知、断连恢复、同名工具参数变化。显式刷新后只展示当前工具，旧参数不执行，结果未知的调用不自动重放            |

## 实施顺序与验收出口

1. **先修两个运行时问题。** 把[离线探针](../evidence/codex-claude-20261213/README.md)转为持续回归，覆盖模型派发、结算与追踪。用真实交互流重放压缩期间追加要求，再分别验收终端与双 IDE。
2. **同步更新模型目录与验证流程。** 对官方直连和自定义渠道分别测能力回退。在同一冻结项目、题面、模型与验收规格下比较改动前后结果，先看三对题，再看全量。更换勘误版本时另列成绩。
3. **统一任务状态，再开放跨端操作。** 先交付只读状态、完整性与续查，再验证工作树、审批和 MCP 并发场景。记录错归会话、重复执行、用户编辑丢失和查询失败误报为空的次数，目标均为零。

## 2026-12-13 实施记录

| 工作项       | 本轮已实现                                                                                                                                                           | 当前验证范围                                                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 追加输入     | Agent 在压缩与上下文准备结束后、开启请求用量记录前复查等待输入。终端提供 `/steer`，双 IDE 区分排队、调整与停止。                                                     | 压缩成功与降级均跳过旧请求。真实终端确认已完成的工具结果保留，调整先于普通排队输入。双向流的非交互调用仍保持到达顺序。                        |
| 流错误追踪   | `agent.model` span、重试记录和用量结算使用同一调用 ID。模型流在已有部分响应时失败，span 会在结算之前标记失败。                                                       | 重试后成功的调用只结算一次。带用量和用量未知的失败各产生一次结算，追踪保留固定文案和分类。                                                    |
| 模型目录     | 更新 GPT‑6.2 Sol 与 GPT‑6.3 Astra 的官方直连记录和周检快照。两个 IDE 的实时用量界面展示窗口来源                                                                      | 校验官方窗口、输出上限、缓存和长上下文费率，覆盖同名网关、显式限制和未知后缀。真实账户、时变 Ultrafast 费率与渠道权限待验证                   |
| 保存后检查   | `--check-saved-tests` 启用静态检查。`--saved-test-command` 额外执行用户指定的命令，沿用会话的 shell 权限和沙箱。回执记录命令、文件摘要、执行数、加载失败和首条诊断。 | 单次 JSON 和双向 NDJSON 分别在真实 CLI 入口验证。命令被拒绝、执行数未知、零测试或检查期间文件修改均有独立状态。三对历史失败题仍等待独立验收。 |
| 任务列表     | `cc tasks --json` 报告查询状态与续查游标。`--workspace-only` 按工作区过滤，双 IDE、Web 与桌面共享工作区查询。                                                        | CLI 夹具覆盖 101 个会话、读取失败、等待审批和后台失败。安装后的 CLI、Web 面板与完整桌面应用已重放工作区隔离及原会话读取。                     |
| 工作树与 MCP | 显式删除后台记录时检查同一工作树的其他持久会话引用，可用 `--keep-worktree` 保留工作树。终端支持 `/mcp --refresh <server>`                                            | 本地夹具覆盖共享引用和无通知的工具更新。Windows 双 IDE 已联合重放并发编辑与断线后的终端确认。                                                 |

本地验证在 Windows 完成。CLI 相关套件共通过 542 项。WebSocket 与后台 Agent 的整组测试最初因 PATH 中存在失效目录触发 Windows 沙箱错误，在测试进程内过滤失效目录后通过 198 项，22 项按条件跳过。VS Code 标准单测通过 366 项，JetBrains 会话事件、交付流程、差异应用和审批结算通过 67 项。Web 任务存储通过 8 项，独立目录安装锁定依赖后完成生产构建。

已归档的 34/45 对应原批次。新制品的正式复测需要独立回执，并按首轮和两轮修正分别记录。

### 工作区任务视图与并发审批

- CLI、双 IDE、Web 和桌面编码任务页使用同一查询。双 IDE 的入口为 **ChainlessChain 任务状态**。Web 后台任务页提供 **工作区任务**，桌面任务监控页提供 **编码任务**。列表显示来源、状态、等待原因与会话标识。双 IDE 和 Web 通过各自已有的会话入口打开会话。桌面提供 **查看原会话**，分页展示同一宿主和工作区已校验会话中的用户与助手消息。工作区查询涵盖可归属的后台命令、后台 Agent、MCP 与 Cowork。未绑定工作区的本机调度项仍可从 CLI 的本机列表查看。
- 工作区 MCP 任务只从校验过的会话日志投影，按不暴露会话 ID 的游标续查。查询在 WebSocket 后台线程运行。列表按来源和任务 ID 去重，区分确认无任务、分页或来源失败造成的部分结果以及查询不可用。刷新失败时保留上次读回记录。使用 101 个会话的 CLI 夹具、两份不同工作区的真实本地会话日志和 WebSocket 协议用例验证。
- 双 IDE 在应用绑定到会话、回合或工具调用的审批前复查磁盘和编辑器缓冲区。发现变化时拒绝旧提案，CLI 按原调用回传 `CC_IDE_DIFF_STALE`，Agent 读取当前内容后可发起新预览。VS Code 的审批命令要求聚焦该请求的差异标签页。IDE 中途失联时，CLI 在终端确认前后复查同一基线。共享工作树检查另一后台会话以工作树根目录或其子目录为工作目录的记录。定向回归覆盖干净目录、等待回答、已编辑文件及失败会话。
- Windows 本地 CLI 的审批与 Agent 套件通过 225 项，共享工作树定向测试 4 项通过。VS Code 任务视图及宿主运行器套件通过 60 项。JetBrains 的任务查询解析与续查测试 2 项通过。桌面 IPC 和任务工具测试 51 项通过，两个任务页面通过 Vue 单文件组件编译。桌面整页导入测试仍受本机依赖缺失影响。Web 生产构建通过。

使用干净的真实 Git 工作树重放时，发现另一后台会话从子目录启动会漏过共享引用检查。修复后，`cc daemon rm` 保留两个会话的记录、已登记的工作树和原文件。移除另一会话的记录后，原命令成功清理工作树。名称前缀相同的相邻目录不会阻止清理。相关工作树和后台 Agent 回归通过 36 项。[Windows 回读证据](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

### 本地候选制品回读

以下 Windows 回读制品由基线 `bcc9463e0077162946c76c06c3f44e4bd27825bc` 和本地实施改动构建，沿用候选版本号，并以文件 SHA-256 标识。登记的 VERIFY01 历史批次继续使用各自原清单。

| 制品                | SHA-256                                                            | 本次验证                                                                                                                         |
| ------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| CLI `0.166.186`     | `fad0acf5c316c83225f64e4c3ba9b41786e9ad427dc5a440046a2fa27912d163` | 从本地归档安装并启动实际服务。回环连接读取同一工作区的 20 + 2 条消息，并拒绝另一工作区的查询。两次分页报告同一会话的 23 个事件。 |
| VS Code `0.37.222`  | `04482d851dc2de51447f78c7a0e181f853b8ebcfd987826887ae6d3c757862b8` | VS Code 1.132.0 首装和重启激活通过。并发打开两条审批，另一条可正常应用，旧审批按原调用拒绝，用户未保存的编辑保留。               |
| JetBrains `0.4.236` | `82d6456d29367bfda9fa4be81fa4721842188570c652ee99acb2f11a2180e6f2` | IntelliJ IDEA 2024.2 安装态原生审批通过。旧预览保留未保存编辑，另一审批应用后，回执的最终文本与磁盘一致。                        |

本轮定向回归通过 CLI 审批、VS Code 差异保护、保存后检查、双向流中断与会话投影 92 项，以及桌面 IPC 与原会话分页 49 项。原会话抽屉及任务监控页均通过 Vue 单文件组件编译。VS Code 宿主重放复现了 Windows 路径大小写导致未保存编辑漏检的问题。改用平台路径语义比对后，使用新制品重放通过。[Windows 回读证据](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

JetBrains 宿主重放发现，工作线程在预览期间写入另一文件时，IDE 的虚拟文件缓存有时滞后，导致旧实现报告接受但磁盘仍是旧内容。审批前刷新目标文件，保存后回读实际文本。IntelliJ IDEA 2024.2 的新包重放通过，包括 IDE 保存时补齐换行的情况。[原生测试](../../../../packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/BoundDiffNativeJourneyTest.java)

Windows 上用 VS Code 1.132.0 和 IntelliJ IDEA 2024.2 的本地安装包联合重放了 CLI 终端审批。回环模型提出编辑后，两个宿主均显示原预览。操作期间保留了用户未保存的编辑。VS Code 同时批准另一文件的独立预览，JetBrains 在模态对话框仍打开时保留了另一任务夹具写入的文件。断开原审批的回环连接后，CLI 显示终端确认。在确认等待期间保存用户编辑，再回答同意，两次重放均核对到 CLI 回传 `CC_IDE_DIFF_STALE`。磁盘内容保持用户保存的版本，新预览使用该版本。VS Code 关闭差异时出现宿主渲染警告，本次断言全部通过。[Windows 原生回执](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

联合重放另发现两处启动阻塞。CLI 在 `--session` 给出的 ID 不存在时创建会话，随后却按恢复旧会话处理，导致 IDE 审批不可用。现在只恢复已通过启动校验的现有会话。JetBrains 的 `goToDefinition` 和 `findReferences` 用伪 JSON 描述返回形状，CLI 在请求模型前拒绝这些说明。将说明改为等义文字后，安装态桥接公告的 19 个工具定义均通过检查。CLI 的 194 项定向测试、1 项具名终端会话回放和 JetBrains 的 31 项语义工具测试通过。[Windows 原生回执](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

单次 JSON 和双向 NDJSON 使用同一条 `node --test --test-reporter=tap new.test.cjs` 命令，均在两次模拟模型请求之间执行一项实际测试。授权来自会话 Shell 规则。定向夹具还验证了加载失败的文件计入加载错误、执行数为零，权限拒绝返回 `denied`。Node TAP 和 Jest/Vitest JSON 报告可提供执行数，缺少完整可识别摘要时返回未知。复现时使用 `cc agent -p <prompt> --expect-deliverable new.test.cjs --saved-test-command "node --test --test-reporter=tap new.test.cjs"`，并按会话的正常权限规则授权同一命令。

回环 HTTP MCP 夹具在保持工具名不变且不发送通知的情况下更换参数。显式刷新后，CLI 按当前声明的顶层必填字段、可用字段和类型检查调用，旧字段和错误类型在派发前拒绝。模拟会话失效时，客户端重连并报告结果未知，保留原请求的唯一一次派发。恢复后只有显式新请求到达服务器。MCP 定向套件通过 83 项。[HTTP 恢复回归](../../../../packages/cli/__tests__/unit/mcp-client-http-session-recovery.test.js)

将同一工具的数组成员从 `legacyId` 换成 `documentId` 后，复现了顶层检查放行旧嵌套参数的问题。现在刷新后的结构检查覆盖嵌套对象和数组成员。显式刷新后，旧字段与错误类型均在派发前拒绝。断线重连后，旧字段仍被拒绝。结果未知的有效调用只派发一次，后续显式调用可继续。MCP 客户端回归通过 356 项。[HTTP 恢复回归](../../../../packages/cli/__tests__/unit/mcp-client-http-session-recovery.test.js)

模型流首个传输尝试失败、重试成功的夹具验证了追踪事件、重试回执和最终用量共用调用 ID。重试后最终只产生一次用量结算。末次失败时保留分类，追踪使用固定文案。追踪、重试、用量与持久化定向测试通过 119 项。[模型追踪回归](../../../../packages/cli/__tests__/unit/agent-core-telemetry.test.js)

桌面主进程、完整渲染器构建和 84 项 IPC、桥接与会话测试通过。补齐本机依赖后，Vite 完成了 8,021 个模块的转换。Electron 39.8.10 在实际任务监控页显示本工作区的任务并排除外部工作区。打开原会话后，两页共读回 21 条消息，已有消息没有重复。完整应用与定向窗口均通过重放。[原生旅程脚本](../../../../desktop-app-vue/scripts/test-workspace-task-journey.mjs) · [Windows 回读证据](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

从 Windows x64 的 NSIS 候选包提取并启动应用时，复现了主窗口初始化因缺少 `elicitation-schema` 中断的问题。Electron Builder 和 Forge 现将共享实现带入 `resources/packages`，Forge 同时补齐了编码 Agent 启动的 CLI 入口。主机并行打包时，另一次重放测得 CLI 约 19 秒才监听，而桌面桥接只等待约 15 秒。将重试等待预算延长到 45 秒后，桥接、会话和 Forge 制品布局的 89 项定向测试通过。[Windows 回读证据](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

修复后重新构建本地未签名 Windows x64 候选包 `5.0.3-alpha.146`。安装包、差量更新旁挂文件和 `latest.yml` 均通过检查，清单中的安装包字节数及 SHA-512 与实物一致。将 NSIS 的应用文件解到临时目录后，直接运行其中的 Electron 程序。内置 CLI 在编码 Agent 的默认工作区显示本工作区任务，原会话按 20 + 1 条读回，无重复。另一工作区任务未显示。[Windows 回读证据](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

已安装的 `cc ui` 加载重新构建的 Web 面板。修复任务列表项的组件注册后，浏览器重放看到本工作区任务名称，点击可打开原聊天并读到原始输入，另一工作区的任务未显示。[Windows 回读证据](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

### 运行中输入的验证

在终端直接发送会排队，`/steer <message>` 可以调整任务，`/interrupt` 停止当前回合。VS Code 与 JetBrains 在识别到支持相应协议的 CLI 后显示相同的动作。双向流用 `delivery` 表达排队或调整，调整可以越过明确排队的普通消息，已有控制事件按原顺序处理。持久回执将明确指定的投递方式绑定到输入摘要；省略该字段的历史输入沿用原摘要。[双向协议](../../../../packages/agent-sdk/docs/PROTOCOL.md)

真实终端重放使用回环模型。旧任务发出的 `write_file` 成功完成，调整内容在紧接的一次请求里出现一次，普通排队消息随后运行，总计三次请求。CLI 终端、双向流与压缩定向回归通过 180 项。VS Code 相关测试通过 105 项，JetBrains 编译、插件打包及会话定向测试 59 项通过。[终端重放](../../../../packages/cli/__tests__/e2e/repl-steering.test.js)

Windows 安装态验收使用 VS Code 1.132.0 的 VSIX 和 IntelliJ IDEA 2024.2 的插件 ZIP。启动本地 NDJSON 夹具并保持一个回合运行后，依次通过真实控件排队、调整和停止。两端分别在同一会话、同一子进程发出 `queue`、`steer` 和 `interrupt`。该用例验证控件与协议，模型派发顺序来自上面的回环终端及下面的 App Server 回归。[双 IDE 安装与协议散列](../evidence/codex-claude-20261213/windows-implementation-evidence.json) · [VS Code 驱动](../../../../packages/vscode-extension/test/extension-host/driver/steering.cjs) · [JetBrains 驱动](../../../../packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/IdeUiSmokeTest.java)

App Server 通过 `turn_steering` 能力协商开放 `turn/steer`。请求绑定原线程和回合，在可安全交接的位置记入同一回合并继续，`turn/interrupt` 会丢弃未处理的调整。VS Code App Server 试点提供对应命令。真实 Agent 循环和模拟模型覆盖压缩成功、降级、正在返回的回答及中断。独立启动 `cc serve --app-server` 验证了能力协商和不存在的回合返回 `-32004`。[App Server 回归](../../../../packages/cli/__tests__/unit/app-server-steering.test.js)

加入输入投递与 Web 修复后重新打包三份制品，散列单独记录。新 CLI tarball 在 Windows 用 `npm install --ignore-scripts` 完成新目录安装，实际读回两页会话且拒绝跨工作区查询。包内 Web 面板经浏览器重放打开了原会话。[候选包散列与回读证据](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

首个回读 tarball 的两次 Linux 容器安装停在依赖阶段。重建后的 tarball 在 Debian Bookworm x64 和 Node.js 22.12.0 上用锁文件完成安装。最初从容器根目录运行探针触发 `CONFIG_HOME_UNSAFE`，改用独立工作目录后重放通过，同一工作区读回 20 + 2 条消息，跨工作区查询被拒绝。独立发布矩阵仍待执行。[候选包回读证据](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

本地源码 `259a9b9d6f` 通过候选包流程的 106 项离线诊断与验收器测试，以及 92 项恢复与工作区证据测试。CLI 命令清单、帮助和补全与生成结果一致。VS Code 的 SDK 与表单 schema 与源码一致，JetBrains 版本配对检查通过。本轮未发模型请求，独立原生样本仍待计分。[Windows 回读证据](../evidence/codex-claude-20261213/windows-implementation-evidence.json)

三对历史失败题、全量 36+9、跨平台安装矩阵以及桌面签名发布包的安装流程仍待独立验收。对照批次需要固定新候选包的来源提交与三个制品散列，并沿用同一冻结项目、题面、模型和 checker。已结束的 Actions 作业属于旧候选，其 Linux 替代样本验收单列。[GitHub Actions 作业](https://github.com/longfa/chainlesschain/actions/runs/49039644154)

### 合并后的 VERIFY01 验收

后续 CLI 验收默认沿用已登记的 `0.166.187` 制品，直接执行生成、自检、验收及既定的纠正轮次。常规执行与可恢复的失败由批次自行处理，结束时汇总交付物、验收结果和实际阻塞。确认仅用于缺少授权、不可逆操作，或缺少会改变交付结果的必要信息。

发现题面或 checker 有缺陷时，同步修订对应题目的要求和验收规则，验证修订后的断言，再用同一 CLI 制品补跑受影响的样本。已完成的结果继续按原题目修订归档。

合并提交 `8529084255` 纳入了搜索结果交付与验收脚本两条分支。循环恢复只计入实际交给模型的搜索结果，运行手册验收按对应分支核对退出码。随后补齐了两个 VS Code 命令和一个 JetBrains 动作的能力清单登记。[合并提交](https://github.com/longfa/chainlesschain/commit/8529084255e431f2af99b06445899422df460d97) · [能力清单修复](https://github.com/longfa/chainlesschain/commit/8f534412464c027584fd6f284fbe7f73e701b44e)

新候选为 CLI `0.166.187`、VS Code `0.37.223` 和 JetBrains `0.4.237`，共同来源是 `1ff28b9dc6f975e015255cfb60413e176c411c56`。版本配对、锁文件和宿主元数据已通过本地检查，使用该提交重跑了 291 项批次前置测试和 106 项打包前置测试。Windows runner 构建的 JetBrains ZIP 已读回插件版本，Linux x64 与 ARM64 辅助程序构建完成。[候选包 Actions 作业](https://github.com/longfa/chainlesschain/actions/runs/49062182965)

完整批次使用 LK GPT‑6.2 Sol、服务商上下文上限、已登记的勘误七和冻结项目 `880aa659c923a313bf682a87a854adaa36b76866`。每项交付单独验收，按首轮和最多两轮纠正记录结果。三对重点题在同一批次内单列。勘误七较勘误三更新了 8 道题的题面和验收要求，45 项的宿主及入口分配一致。历史 `34/45` 保留勘误三的验收口径，新批次独立计分。[勘误七任务清单](../../cli/verify01-project-revisions/2026-12-13-lk-task-edition-2-errata-7.json) · [历史结果](../../cli/evidence/verify01-release186-campaign-20261212.json)

同提交的跨平台检查由 GitHub Actions 执行。桌面签名验收要求受保护的 `main` 及签名环境，当前仓库的 `main` 未启用保护。[CLI CI](https://github.com/longfa/chainlesschain/actions/runs/49062180328) · [严格沙箱](https://github.com/longfa/chainlesschain/actions/runs/49062180324) · [双 IDE](https://github.com/longfa/chainlesschain/actions/runs/49062180297) · [签名验收流程](../../../../.github/workflows/desktop-signed-skill-platform.yml)

三份制品的字节、SHA-256 和 SHA-512 已按 Actions 制品 16656235792 核验。[候选包清单](../../cli/verify01-package-sets/2026-12-13-lk-candidate187-codex-claude-gap-errata-7.json)

同一 CLI 制品已在 Windows 和 Debian Bookworm x64 的独立目录安装。两端均读回 `0.166.187`，在空工作区执行 `cc tasks --workspace-only --json` 均返回 `status: complete`、`scope: workspace` 和零条任务。Debian 容器直连 npm registry 超时，随后使用 Windows 安装生成的锁文件及已缓存依赖执行离线安装，回读通过。

完整 36+9 以 `aa859f9ee7ef1b6aab5218f13d18ec7b8181815d` 登记批次清单并启动，前置校验已通过。严格沙箱使用同一候选源码提交，在 Linux x64、Linux ARM64、Windows 和 macOS 均通过检查。独立样本结论随批次回执归档。[36+9 批次](https://github.com/longfa/chainlesschain/actions/runs/49065931210) · [严格沙箱作业](https://github.com/longfa/chainlesschain/actions/runs/49062180324)

Linux CLI 首装样本 `first-run-linux-cli` 对应 `verify-04`，首轮生成保存了一份测试草稿。剩余 54 轮时，草稿自检首次报告 `CANDIDATE_ASSERTION_FAILED`，后续自检仍报告断言失败。生成共发出 60 次请求，60 次均有用量回执，读取和搜索共 95 次，最终达到迭代上限。独立验收以保存的草稿为输入。[首轮生成作业](https://github.com/longfa/chainlesschain/actions/runs/49065931210/job/150936387446) · [交付制品](https://github.com/longfa/chainlesschain/actions/runs/49065931210/artifacts/16657029063)

Linux CLI 的 `verify-04` 常规样本同样保存了草稿并用完 60 轮，60 次请求均结算了用量。该样本在剩余 21 轮时收到首条断言失败，读取和搜索共 115 次。这对样本的首轮生成都能给出自检反馈，候选在剩余预算内仍未解决断言问题。[常规样本生成作业](https://github.com/longfa/chainlesschain/actions/runs/49065931210/job/150938822304)

Windows JetBrains 的 `verify-03` 常规和首装样本都在交付前耗尽 60 轮。两端分别执行了 194 和 231 次读取及搜索，60 次请求均结算了用量。两个样本的用量回执都记录 `contextWindow: 32768` 和 `windowSource: generic-default`，分别出现 37 次和 46 次普通压缩，以及 1 次和 2 次降级压缩。批次沿用服务商上下文策略，LK 经自定义网关接入时运行时仍采用通用估计值。LK 网关对该模型的实际窗口待核验，压缩频率与交付失败的关系需要单独回放。[常规样本生成作业](https://github.com/longfa/chainlesschain/actions/runs/49065931210/job/150932689742) · [首装样本生成作业](https://github.com/longfa/chainlesschain/actions/runs/49065931210/job/150931919565)

运行中已查到 `verify-12`、`verify-21`、`verify-23` 和 `verify-32` 在模型请求阶段收到 LK 上游 HTTP 402。代理回执保留了上游状态，其中 `verify-21` 的第一次请求即中断。按外部中断记录这些尝试，补跑沿用同一宿主、入口和样本身份。[36+9 批次](https://github.com/longfa/chainlesschain/actions/runs/49065931210)

候选提交的 CLI CI 在 Linux 单测分片中复现了 VS Code 会话切换断言失败。切换会话增加了 `userDelivery` 事件，发送按钮也改用支持投递模式的处理器。修订后的测试核对会话状态、消息读回与斜杠建议的执行顺序。MCP 桥接测试使用结构合法的重命名请求，验证服务端缺少目标路径时的错误回传及活动事件。相关 117 个测试文件共 1,475 项通过，修复涉及测试与记录，批次继续使用原候选包。[原作业](https://github.com/longfa/chainlesschain/actions/runs/49062180328/job/150937141308) · [测试修正](https://github.com/longfa/chainlesschain/commit/2e9ce1c46696de473b45b907bb7009ecd36a6e23) · [后续 CLI CI](https://github.com/longfa/chainlesschain/actions/runs/49073222767)
