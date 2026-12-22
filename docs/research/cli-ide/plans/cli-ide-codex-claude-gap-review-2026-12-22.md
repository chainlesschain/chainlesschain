# ChainlessChain 对照 Claude Code 与 Codex 的差距与实施方案（2026-12-22）

[研究索引](../../README.md) · [上次方案](./cli-ide-codex-claude-gap-review-2026-12-20.md) · [上次实施与验收](../implementation/cli-ide-codex-claude-progress-2026-12-20.md) · [当前 CLI 和 IDE 配对](../../../../packages/cli/README.md)

> [本轮实施与验收记录](../implementation/cli-ide-codex-claude-progress-2026-12-22.md)汇总 A 至 G 的实现、复现命令、离线对照和未验证范围。下文保留改动前的基线。

**第一批建议修复审阅错位，并更新模型目录的核验方式。** 用户只想审阅暂存区的代码时，当前 CLI 可能把评论定位到尚未暂存的另一版代码。与此同时，Claude Code 已发布 2.1.354，本项目仍把两款 5.6 模型按 20 万 token 规划，且查不到标准价格。这两项都可以用确定性测试验收，无需等待新一轮模型评测。

第二批解决断线恢复时工具结果和历史记录不一致的问题，并把 CLI 的审阅范围、覆盖信息提供给两个 IDE。第三批优化首稿质量，优先减少能在本地发现的无效导入，再用逐请求用量衡量收益。

| 顺序   | 用户可见问题                                               | 证据强度                                                | 第一项验收                                         |
| ------ | ---------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------- |
| P0 · A | 暂存区、基线分支或区间审阅的评论可能指向工作区另一版代码   | 临时 Git 仓库，真实差异和锚点，模拟模型输出             | 三种范围均指向被审版本，越界行不会显示为有效       |
| P0 · B | 上游正式版可能无法识别，Claude 5.6 的窗口与价格缺少依据    | 官方快照、目录检查器和定价函数                          | 正式版可识别，官方端点两款模型均有准确规格和标准价 |
| P1 · C | 同行两条问题可能共用评论 ID，长标题还可能合并丢项          | 实际解析、去重和渲染函数                                | 两条独立问题可分别核验、撤销和定位                 |
| P1 · D | 乱序后有结果却一直待确认，重开历史可能与当前页面不同       | 注入同一事件流，真实 Web 和桌面消费代码，模拟连接与存储 | 两端和保存记录对同一调用给出一致结论               |
| P1 · E | VS Code、JetBrains 的聊天审阅缺少 CLI 同等的结构化范围回执 | 源码对照，未断言宿主发生误写                            | 两端能显示实际审阅版本、跳过原因和覆盖范围         |
| P1 · F | 首稿引用不存在的导出，静态预检无法指出                     | 独立验收历史和本地最小模块                              | 能确定的错误在交付前给出位置，不能确定时明确跳过   |
| P2 · G | 需要知道修正请求集中在哪里、哪些上下文值得保留             | 历史 CSV 复算，节省额度待验证                           | 按稿次分解请求与用量，可追溯到原回执               |

优先级依据错误对用户决策的影响、能否稳定复现和修复依赖制定。样例数量没有用于估算用户遇到这些问题的概率。

## 1. 比较基线与判断依据

评估时间为北京时间 2026-12-22 上午。代码基线为 GitHub [main f5541671d8](https://github.com/longfa/chainlesschain/commit/f5541671d823c935358d357922b30d8859471c4b)。仓库记录的配对为 CLI **0.166.195**、Open VSX **0.37.231**、JetBrains **0.4.245**。本次聚焦编程助手，覆盖 CLI、两个 IDE、Web 面板和 Electron 的相关路径。未重新下载商店包，未测试移动、钱包、论坛等独立业务，也未对三家产品做同题模型排名。

| 官方依据                                                                                                                                                                                          | 可借鉴的具体行为                                                                                                                                     | 对本项目的意义                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Anthropic [Claude Code v2.1.354](https://github.com/anthropics/claude-code/releases/tag/v2.1.354)，UTC 12 月 21 日发布，北京时间 12 月 22 日 03:35                                                | 修复指定基线时审错分支、云会话中断后重复发起工具调用等问题。新增 Opus 5.6、Sonnet 5.6，组织和渠道的可用性有差别                                      | 对比差异、核验和定位所用的版本。恢复时区分“已启动但结果未知”和“未启动”。模型规格与账户权限分开 |
| Anthropic [Code Review](https://code.claude.com/docs/en/code-review) 与 [上下文窗口](https://code.claude.com/docs/en/context-window)                                                              | 托管 PR 审阅包含多方查找、复核、去重、行内评论。上下文随指令、工具、文件读取和压缩变化                                                               | 将审阅分阶段验收。逐请求评估输入开销，避免用最后一次窗口快照代表整个任务                       |
| OpenAI [Codex CLI 0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0) 与 [12 月 17 日更新日志](https://learn.chatgpt.com/docs/changelog)                                         | 可展开单条命令，临时失败的 MCP 服务可在后续轮次恢复。重连时处理被后续回复取代的残留文本，详见 [PR 67796](https://github.com/openai/codex/pull/67796) | 一次调用要有可追溯的状态。重放历史、恢复工具发现和重新执行工具需要不同处理                     |
| OpenAI [CLI 命令](https://learn.chatgpt.com/docs/developer-commands?surface=cli)、[代码审阅](https://learn.chatgpt.com/docs/code-review) 与 [Skills](https://learn.chatgpt.com/docs/build-skills) | CLI 可查看差异和审阅工作区。桌面能结合改动、评论和检查查看 PR。技能按需载入正文                                                                      | 让用户看到正在审阅哪一版，按需要加载信息。桌面插件能力与 CLI 功能分别比较                      |

版本取两家官方 GitHub 最新正式发行，并与 npm 的 `@anthropic-ai/claude-code` 和 `@openai/codex` 的 `latest` 交叉核对。抓取时 [Claude Code 更新日志](https://code.claude.com/docs/en/changelog) 仍显示 2.1.353，详见 B。上游修复用于选取测试场景，项目结论来自下文独立复现。

**已有能力继续保留。** [12 月 20 日实施记录](../implementation/cli-ide-codex-claude-progress-2026-12-20.md)已有按路径过滤未跟踪文件、批量保存逐项确认、并行调用按 ID 配对、MCP 后续轮重试和压缩后续读。[0.166.195 记录](../evidence/codex-claude-20261220/subset-review.md)进一步修正了对不可用游标的提示。下文只讨论仍可触发的边界和下一步改进。

## 2. 先让审阅结果指向正确的代码

### A · 把差异、复核和评论绑定到同一版文件

**触发样例。** 在临时仓库提交仅含 `const n = 1;` 的 `a.js`，暂存改为 2 的版本，再把工作区改成 3。调用 [runReview](../../../../packages/cli/src/commands/review.js)，指定 `effort=high`、`paths=["a.js"]`，模拟查找器返回第 1 行的问题，模拟核验器确认。随后只提交已暂存的 2，保留工作区的 3，再检查分支和区间。Git、提示词生成、文件读取和报告均使用仓库实现。

| 测试范围                    | 查找器收到的新增行 | 报告的 anchorLine | status  | 判断     |
| --------------------------- | ------------------ | ----------------- | ------- | -------- |
| 暂存区                      | `const n = 2;`     | `const n = 3;`    | current | 错位     |
| 工作区对 HEAD，第二次提交前 | `const n = 3;`     | `const n = 3;`    | current | 对照通过 |
| 基线 `HEAD~1`               | `const n = 2;`     | `const n = 3;`    | current | 错位     |
| 区间 `HEAD~1..HEAD`         | `const n = 2;`     | `const n = 3;`    | current | 错位     |

另外让查找器返回同一文件第 99 行。四种范围均得到 `finding.line=99`、`anchor.line=null`、`status=current`、`complete=true`。这证明输出校验有缺口。真实模型是否会生成这条错误评论、远端是否接受它，本次没有测试。

**原因。** `resolveDiffArgs` 选对了 Git 差异。`scopedFindings` 检查路径，未校验行号是否在本次可评论的差异中。`runMultiFinderReview` 到输出时重新读取工作区，`buildVerifierPrompt` 没有携带对应版本的代码片段。[makeCommentAnchor](../../../../packages/cli/src/lib/review-comment-anchor.js) 对越界行也返回 `current`。只改锚点文案仍会留下核验对象不一致的问题。

**实施步骤**

1. 在 `collectReviewDiff` 阶段生成只读审阅快照，保存范围、左右版本、仓库相对路径、右侧文件标识和可评论的行段。暂存区取本次索引对应的 blob，基线取合并基点与固定的 HEAD，区间解析实际右端提交。工作区和新文件使用已授权的有界读取，前后内容变化时报告已过期。禁止为审阅切换分支、写索引或覆盖用户文件。
2. 查找器、核验器和报告共用同一份快照。核验提示包含版本、行段及必要上下文。工具读取同一路径时解析到该快照，无法提供一致视图时标记未核验。保留现有路径、二进制、符号链接和大小限制，缺失版本时禁止改用工作区填补。
3. 依据统一差异右侧行段验证报告。删除行、越界行、已截断区域单列原因，必要时降为文件级意见，影响完整性时返回 `complete=false`。写入行内评论前复核目标提交，版本变化后重新定位或提示过期。
4. 在 [review-command 测试](../../../../packages/cli/__tests__/unit/review-command.test.js) 和 [多维审阅测试](../../../../packages/cli/__tests__/unit/review-multi-finder.test.js) 固化上表，增加重命名、删除、中文空格路径、评审中编辑和仅修改索引。验收要求三种错位归零，工作区对照不退化，无效坐标进入行内发布的次数为零。

### C · 分开处理问题去重与评论身份

[review-pipeline.js](../../../../packages/cli/src/lib/review-pipeline.js) 的 `normTitle` 只保留前 80 个字符。固定文件和行号，给两条标题加 79 个相同的 ASCII 字符，再分别追加 A、B，`parseFindings` 返回两条。改成 80 个相同前缀字符后只剩一条。标题短且不同的两条意见也能产生两个完全相同的 `a.js:1:correctness` 锚点 ID。已确认的是报告身份冲突，下游覆盖尚未实测。

- 用完整规范化标题、路径及行段构造问题键，保留现有跨维度合并。同一位置无标题时用规范化正文兜底。展示摘要可截短，身份计算保留全量差异。
- 评论 ID 绑定审阅快照和问题键。意见合并时保留各来源证据，核验结果按新键匹配。兼容读取旧 ID，映射到多条时要求重新定位。
- 验收覆盖 79/80/81 字符、中文、无标题、同一问题跨维度重复、同一行两个问题。否定第一条后第二条仍可单独打开，重复意见只核验一次。

## 3. B · 让模型目录跟上正式发布

### 两个独立的失效点

[现有工作流](../../../../.github/workflows/model-catalog-review.yml) 已在定时和手工运行中取上游快照。Codex 取 GitHub Releases API，Claude 取 [changelog.md](https://code.claude.com/docs/en/changelog.md)。[检查器](../../../../packages/cli/src/lib/model-catalog-review.js) 的 Claude 分支只识别 `<Update label="…"` 或二级标题。用 [12 月 20 日基准](../../../../packages/cli/__tests__/fixtures/model-catalog-review-2026-12-20.json) 实测得到以下结果。

| 输入                                                                                             | 实际结果                                                           |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| 只运行本地 `review-model-catalog.mjs`                                                            | 本地契约通过，`upstream=[]`。此模式没有检查外部更新                |
| Codex GitHub 正式版 JSON                                                                         | 已复核版本与观测版本均为 0.179.0                                   |
| Claude 完整 Markdown 和最小输入 `**2.1.353**`                                                    | 均报 `Cannot identify the claude release in the official snapshot` |
| 对照输入 `## 2.1.353` 与 `## 2.1.354`                                                            | 前者无需更新，后者 `reviewRequired=true`                           |
| [Claude GitHub 正式版 JSON](https://api.github.com/repos/anthropics/claude-code/releases/latest) | 实际发布标签 `v2.1.354`，时间 `2026-12-21T19:35:06Z`               |

完整 Markdown 为 1,731,730 字节，SHA-256 为 `e0a8e3b8cd8630f891609270c95b843722ad1e3c996f36be43cd2f5d1ae45d22`。一次另行下载在 22 秒超时，未用其残片判定。按工作流 60 秒限制重新完整获取后仍可复现解析错误。以上是本机函数结果，未推断某次 GitHub Actions 的运行状态。

在 `provider=anthropic`、`baseUrl=https://api.anthropic.com/v1` 下调用 [resolveModelCapabilityProfile](../../../../packages/cli/src/lib/model-capabilities.js) 和 [lookupRate](../../../../packages/cli/src/lib/llm-pricing.js)。标准价按每百万 token 的美元输入价 / 输出价列示，核对 [Anthropic 模型规格](https://platform.claude.com/docs/en/models/overview) 与 [定价表](https://platform.claude.com/docs/en/about-claude/pricing)。

| 精确模型 ID         | 本地规划窗口 | 本地标称最大输出 | 本地标准价 | 需要登记的官方值           |
| ------------------- | -----------: | ---------------: | ---------- | -------------------------- |
| `claude-opus-5-5`   |    1,000,000 |          128,000 | 4 / 20     | 保留历史对照               |
| `claude-sonnet-5-5` |    1,000,000 |          128,000 | 2 / 10     | 保留历史对照               |
| `claude-opus-5-6`   |      200,000 |             null | null       | 1M 窗口、128K 输出、4 / 20 |
| `claude-sonnet-5-6` |      200,000 |             null | null       | 1M 窗口、128K 输出、2 / 10 |

这会让依赖该档案的规划偏保守，标准费用估算缺少单价。`null` 表示未知。没有向供应商发请求，无法据此判断真实扣费、账号权限或实际压缩次数。

### 建议拆成两个可独立回退的改动

1. **先恢复发现能力。** 复用现有流程，以 Anthropic 官方仓库最新稳定版 JSON 为版本依据，校验仓库 URL、标签、草稿和预发布标记。保留 Markdown 作为说明和历史输入，兼容带日期的粗体标题。快照分别保存来源、取回时间和摘要。来源不一致时同时展示双方版本并提示复核，无法识别时保留明确错误。禁止自动切换用户模型。
2. **再补能力数据。** 在 [model-context-catalog.js](../../../../packages/cli/src/lib/model-context-catalog.js) 增加两个精确 ID、复核日期、来源及标准价格，核对缓存读取倍率 0.05。价格表已从该目录生成。新增带日期的复核夹具，同步 [检查脚本](../../../../packages/cli/scripts/review-model-catalog.mjs) 的默认输入与源码绑定清单。保留旧夹具、5.5 配置与用户显式输出上限。128K 是模型规格，不能直接替换每次请求的默认输出预算。
3. **验收。** 粗体格式、旧标题、预发布、错误仓库、文档滞后和离线均有独立用例。两款官方模型应为 `official-model-docs`、`runtimeVerified=false`，输入与输出各 100 万 token 的分项标准价分别相加为 24、12 美元，仅作单价算术测试。缓存、快速模式、自定义价格单测分开。自定义端点保留原有来源判定，未知后缀不得套价。LK、Bedrock 和企业部署需按各自可用性单独核对。若以后调整新手默认值，通过 [同步脚本](../../../../packages/cli/scripts/sync-llm-onboarding.mjs) 更新 IDE，本批保留已有选择。

## 4. D · 让工具状态在重连后保持一致

沿用[上一轮的 Web 与桌面测试方法](../evidence/codex-claude-20261220/README.md)，使用真实 Pinia、Web 消息处理器和桌面 `useCodingAgentEvents`，模拟 WebSocket、通知和存储。桌面 `addMessage` 收到的参数立即深拷贝，防止后续内存变化污染保存记录。每种序列使用独立会话环境，固定同一请求、轮次、`read_file` 调用 ID，每帧有不同事件 ID。

- S 表示 `tool.call.started`，参数为 `path=a`。
- E 表示 `tool.call.completed`，结果为 `A`。
- F 表示 `assistant.final`，内容为 `done`。

| 通知到达顺序  | Web                     | 桌面内存       | 桌面保存调用收到的内容 |
| ------------- | ----------------------- | -------------- | ---------------------- |
| S → E → F     | a 完成，A               | a 完成，A      | a 完成，A              |
| E → S → F     | 路径缺失，pending，有 A | 同左           | 同左                   |
| E → S → E → F | 仍缺路径，pending，有 A | 同左           | 同左                   |
| S → F → E     | a 为 pending，无结果    | a 已完成，有 A | a 为 pending，无结果   |
| S → E → F → S | 只保留一条完成记录      | 同左           | 同左                   |

[共享配对函数](../../../../packages/web-panel/src/shared/tool-event-pairing.mjs) 把先到的结果单列为 `unpaired`，随后把带同一 ID 的开始事件当作重复。[Web 交付处理](../../../../packages/web-panel/src/stores/chat-delivery.js) 在 F 时移除活动请求，晚到的 E 被过滤。[桌面处理](../../../../desktop-app-vue/src/renderer/pages/useCodingAgentEvents.js) 能找到旧消息更新内存，但这次更新没有送到模拟保存接口。这里只证明指定顺序下消费者会出现分歧，未证明常规传输会乱序，也未做真实数据库重启测试。

**实施方案**

1. 先明确协议对终态和历史重放的约定，记录是否有序号与缺帧。用会话、请求、轮次、调用 ID 和工具名定位一次调用，事件 ID 仅负责帧去重。先到的结果允许后到的开始事件补齐参数，保留原结果和失败信息。无 ID 且多条候选时继续维持待确认。
2. F 关闭文本流。仅对已知、未结算且身份完整的调用开放有限的迟到结果更新。若协议禁止 F 后更新，改为按权威历史核对，不能直接信任迟到帧。任何路径都不能重新打开旧的提问、审批或触发业务重试。
3. 桌面为已保存消息保留稳定标识，按版本更新对应步骤。落盘失败标注“当前结果尚未同步”，不重复插入整条消息。Web 和桌面共用同一份状态转换测试数据。
4. 在[现有并行样例](../../../../packages/web-panel/__tests__/fixtures/parallel-tool-events.mjs)追加上表、失败、拒绝、`false`、`0`、跨会话重用 ID 和旧请求晚到。先跑消费者测试，再跑 [Web 浏览器](../../../../packages/web-panel/scripts/test-chat-tool-events.mjs) 与 [Electron IPC](../../../../desktop-app-vue/tests/ipc/coding-agent-tool-events/run.mjs)，增加关闭重开。目标为有效结果只结算一次、内存与重开一致、无额外工具执行。若协议无法确认结果，两端都显示待确认及原因。

## 5. E · 在两个 IDE 中显示实际审阅范围

[VS Code 的 reviewPrompt](../../../../packages/vscode-extension/src/chat/slash-commands.js) 和 [JetBrains 的 reviewPrompt](../../../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/SlashCommands.java) 都把本地 `/review` 转成只读聊天请求，要求列清单、报告遗漏，并把范围当数据。[CLI 的 REPL 参数解析](../../../../packages/cli/src/repl/review-args.js) 则支持 `--staged`、`--base` 等显式选项。用户在不同入口输入相似文字时，实际执行路径不同。这个观察不能据此推断双 IDE 缺少其他权限控制。

- **第一步** 在聊天入口清楚显示“按提示审阅工作区”。增加显式的结构化审阅操作，分别选择工作区、暂存区、基线和路径。保留旧聊天语义，禁止把用户的范围文本拼成可执行参数。
- **第二步** 复用 A、C 的快照和问题身份，通过已有 CLI 连接传递只读请求。返回实际版本、已检查文件、跳过原因、是否完整、可定位意见和核验状态。旧 CLI 不支持时明确降级为聊天审阅。保存、修复、发布评论仍需分别发起。
- **宿主验收** 两端分别测试中文与空格路径、字面量 `--fix`、未跟踪文件、同一文件暂存与未暂存并存、打开差异后继续输入。比对 CLI 回执，确认接受前版本变化会阻止过期修改。复用 [VS Code 宿主用例](../../../../packages/vscode-extension/test/extension-host/driver/multi-diff-save.cjs) 和 [JetBrains 原生旅程](../../../../packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/ReviewNativeJourneyTest.java)，继续覆盖取消保存与部分成功。

## 6. F 与 G · 把首稿质量和请求成本一起看

### 历史数据能说明什么

以下来自[原轮复盘](../evidence/codex-claude-20261220/first-pass-review.md)、[独立复测与中断记录](../evidence/codex-claude-20261220/subset-review.md)、[12 题逐稿回执](../evidence/codex-claude-20261220/rerun-twelve/verify01-verdicts.json)和[逐请求用量](../evidence/codex-claude-20261220/rerun-twelve/verify01-usage.csv)。评测使用早期候选包，数据不能当作 0.166.195 的首稿成绩。

| 组别                          | 首稿          | 一修本轮     | 二修本轮    | 三修本轮 | 累计与待定                          |
| ----------------------------- | ------------- | ------------ | ----------- | -------- | ----------------------------------- |
| 勘误 23 原轮 45 个槽位        | 32/44，72.73% | 8/12，66.67% | 4/4，100%   | 无待修   | 44/44，另 1 个 Linux CLI 首装未交付 |
| Linux CLI 首装单独复测        | 0/1           | 1/1          | —           | —        | 1/1，待定 0                         |
| 勘误 24 选取曾修正的 12 题    | 7/12，58.33%  | 2/5，40%     | 2/3，66.67% | 0/1，0%  | 11/12，91.67%，待定 0               |
| 勘误 25 的 verify-08 单独复测 | 0/1           | 1/1          | —           | —        | 1/1，待定 0                         |

原轮三次外部中断单列。12 题中 `verify-27` 原 macOS JetBrains 没有分配 runner，Linux JetBrains 同 ID 替补计一次。`first-run-win32-jetbrains` 一修在独立验收准备阶段出现 `locked SQLite native prebuild installation failed`，重试同一交付，不消耗修正。原始和替补运行链接、工件及摘要见上方复测记录。不同题版、候选包和定向复测保留各自分母，不能拼成一次 45/45。

**新增复算。** 对勘误 24 的 935 条请求按 `round`、`sample` 分组，所有行均有用量。首稿 623 次、13,708,180 token。一至三修依次为 132 次 / 2,831,170，151 次 / 3,210,831，29 次 / 638,409。共 312 次修正请求，6,680,410 token，占该组总量 **32.77%**。其中 `verify-08` 和 `verify-28` 的修正分别用了 2,438,792 和 2,012,529 token，合占修正用量 **66.63%**。建议先研究这两条路径。该数值无法直接换算成可节省的费用，缓存、输出价格和成功率均会影响实际收益。

### F · 在已有预检中指出能确认的导入错误

[勘误 25 单题记录](../evidence/codex-claude-20261220/rerun-verify08-errata25/verify01-verdicts.json)对应的首稿调用未导出的 `createSession`、`deleteSession`，一修改用 `startSession` 后独立通过。两份稿件合计 144 次请求、3,219,907 token。勘误 24 同名样本还涉及父子历史和截止位置语义，不能把这些问题归为同一原因。

本地用 [captureGoalWorkspace](../../../../packages/cli/src/lib/goal-workspace-evidence.js) 取得真实草稿摘要，把 `status=changed` 的 `a.test.mjs` 交给 [inspectNativeCandidate](../../../../packages/cli/src/lib/native-candidate-static-preflight.js)。被导入文件 `lib.mjs` 只有 `export const start = () => 1;`。三次均确认 inspected 数为 1，使用 Node 单独运行自建样例作对照。

| 草稿                                            | 静态预检           | Node 对照                        |
| ----------------------------------------------- | ------------------ | -------------------------------- |
| `import { start } from './lib.mjs'; start();`   | 无问题             | 正常                             |
| `import { create } from './lib.mjs'; create();` | 无问题             | SyntaxError，模块没有导出 create |
| `unknownLocal()`                                | unbound-identifier | ReferenceError                   |

当前实现检查语法和未绑定标识符，导入的局部名称在语法上已经绑定。这是静态检查的覆盖边界。另有[可选的执行预检](../../../../packages/cli/src/lib/native-delivery-recovery.js)，本样例没有测试它能否发现该错误。

1. 首版只覆盖已启用预检的 JS 测试、字面量相对路径、可确定的本地 ESM 命名导出。沿用 AST 和现有工作区读取授权，固定测试与依赖文件摘要。禁止执行目标模块，避免为预检新增网络或越界读取。
2. 遇到动态导入、复杂转导出、CJS、别名、生成文件、读取受限或摘要变化时返回“未覆盖”及原因。候选提示仅包含相对路径、行号、所需名称和公开声明依据。文件变化后丢弃旧提示。首版只提示，不阻断保存或替代独立验收。
3. 回归加入具名别名、默认导出、循环引用和变更中读取。已知缺失样例全部命中，合法对照误报为零。另为 `verify-28` 所代表的表单场景检查真实提交与草稿差异，保留空值、显式选择和未选择三种对照，避免把特定题目答案注入生产提示。

### G · 在长任务中验证哪些输入值得保留

已有 [cc context](../../../../packages/cli/src/commands/context.js)、[来源账本](../../../../packages/cli/src/lib/context-source-ledger.js)和 [Skills/MCP 分解](../../../../packages/cli/src/lib/context-breakdown.js)。12 题输入量为 20,179,589 / 20,388,590，约 98.97%。输入占比本身不能证明有重复浪费。

- 将请求序号、重试关系、首次保存、预检结论、压缩点和独立验收结果按任务及草稿摘要关联。区分供应商报告用量、缓存命中、本地估算、未知值与错误。只记录脱敏元数据，不留原始提示、文件正文或凭据。
- 在本地合成大仓库场景对比两组策略。基线保持现状，实验组只折叠同版本重复读取，保留最近一次失败、已核实导出、用户约束和有效续读位置。遇到文件变化立即撤销旧摘要，允许授权范围内继续翻页。分别测小窗口、长窗口和自定义端点。
- 建议试验目标为固定样例中位输入量下降至少 10%，首稿可执行率不降，关键证据丢失为零。用配对样例报告中位数、P95 和样本量。未达标就保留观测并关闭折叠。正式验收需另行授权，不能拿离线重放代替模型效果。

## 7. 交付顺序、估算与回退

以下为建议工程人日，含局部测试和回归，未计外部审查、托管资源排队和商店审核。两名熟悉 CLI 与客户端的工程师可并行推进，具体时间按第一批结果调整。

| 批次 | 工作与建议负责模块     | 人日 | 依赖与退出条件                                       | 回退方式                                   |
| ---- | ---------------------- | ---: | ---------------------------------------------------- | ------------------------------------------ |
| 1    | A + C，CLI 审阅与报告  |  5–7 | 先冻结复现，再共用快照。范围、行段、身份对照全部通过 | 快照不可用时显示未定位，暂停对应行内操作   |
| 1    | B，模型目录与 CI       |  2–3 | 与审阅独立。新旧格式和官方、代理端点分开验收         | 回退新条目，保留未知价与来源告警           |
| 2    | D，Web、桌面和消息存储 |  4–6 | 先确认协议，再验证浏览器、IPC、重开及跨会话          | 关闭迟到更新，保留待确认状态和重新核对入口 |
| 2    | E，CLI 连接与两个 IDE  |  5–8 | 依赖 A + C 的字段稳定。旧 CLI 和新 CLI 均验收        | 关闭结构化入口，恢复原聊天请求             |
| 3    | F，CLI 草稿预检        |  3–5 | 可先独立实现，三端均重放支持和跳过样例               | 单独关闭导出检查，保留现有语法与执行预检   |
| 3    | G，上下文与度量        |  3–5 | 先采集基线，后评估折叠收益                           | 保留统计，关闭实验策略                     |

合计 **22–34 人日**。资源只够首批时，建议投入 **7–10 人日**，优先解决评论所指代码和模型规格可信度。暂缓扩大默认并发、自动迁移所有模型和新增自动发布条件。

每项修复保留触发输入、修复前后输出、代码提交和宿主测试记录。CLI 与两个 IDE 各自在受影响的原生入口重放。工程重放、隔离预检、独立原生判定分别记录。若进入发布阶段，沿用 [AGENTS.md](../../../../AGENTS.md) 的 GitHub Actions、OIDC 和发布顺序，CLI CI 与 CLI Strict Sandbox 以发布提交的门禁结果为准。当前自动晋级状态仍为 `NOT_PAID_READY / NOT_ADMITTED / HOLD`。

本次未发起 VERIFY01 36+9。后续只有获得单独明确授权才手工以 `confirm_live=true` 调度，使用供应商上下文上限，保留逐请求用量与供应商错误。每个样本只有上一稿独立验收可归因失败时，才将该稿和绑定反馈交给原入口修正，最多三次，通过即停。外部中断单独重试，不占修正次数。各轮分别列出新增通过、累计、计分数、待定和中断，保留原始题版及回执。

## 附录 · 本机复核方法

Windows，Node.js 22.20.0。从仓库根目录运行以下命令。三组依次为 6 个文件 297 项、5 个文件 167 项、2 个文件 54 项，合计 **13 个文件、518 项通过**。这些是现有定向测试，上文新样例单独执行，未计入 518 项。没有跑全量 CI 或付费模型。

```powershell
npm.cmd --prefix packages/cli run test -- __tests__/unit/review-command.test.js __tests__/unit/review-multi-finder.test.js __tests__/unit/review-pipeline.test.js __tests__/unit/review-comment-anchor.test.js __tests__/unit/native-delivery-recovery.test.js __tests__/unit/vscode-ext-multi-diff-facade.test.js --pool=threads --maxWorkers=2
npm.cmd --prefix packages/cli run test -- __tests__/unit/model-capabilities.test.js __tests__/unit/llm-pricing.test.js __tests__/unit/model-catalog-review.test.js __tests__/unit/cost-budget.test.js __tests__/unit/context-source-ledger.test.js --pool=threads --maxWorkers=2
npm.cmd --prefix packages/web-panel run test -- __tests__/unit/chat-store.test.js __tests__/unit/chat-delivery.test.js --pool=threads --maxWorkers=1
```

### 复现 A、C 的范围与身份问题

下列脚本只在新建的系统临时目录中提交样例，替换模型和配置加载，不调用远程服务。输出依次包含审阅范围、新增行、完整性标记和每条意见的坐标与定位状态。

```powershell
@'
import { runReview, parseFindings } from "./packages/cli/src/commands/review.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
const root = fs.realpathSync(os.tmpdir()),
  cwd = fs.mkdtempSync(path.join(root, "cc-research-"));
const put = (file, str) => fs.writeFileSync(path.join(cwd, file), str);
const git = (...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
try {
  git("init", "-q");
  put("a.js", "const n = 1;\n");
  git("add", "a.js");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "base",
  );
  put("a.js", "const n = 2;\n");
  git("add", "a.js");
  put("a.js", "const n = 3;\n");
  const one = { path: "a.js", line: 1, title: "issue A", body: "case A", severity: "High" };
  const two = { ...one, title: "issue B", body: "case B" };
  const cases = [{ staged: true }, {}, { base: "HEAD~1" }, { range: "HEAD~1..HEAD" }];
  for (const n of [79, 80]) {
    const rows = [one, two].map((f) => ({ ...f, title: "x".repeat(n) + f.title.at(-1) }));
    console.log("prefix", n, parseFindings(JSON.stringify(rows)).length);
  }
  for (const options of cases) {
    if (options.base) {
      git(
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-qm",
        "staged",
      );
    }
    let prompts = [];
    const deps = {
      loadConfig: () => ({}),
      applyConfigLlmDefaults: () => {},
      writeOut: () => {},
      dimensions: [{ key: "correctness", label: "Correctness", hint: "bugs" }],
      runAgentHeadless: async ({ prompt }) => {
        prompts.push(prompt);
        const data =
          prompts.length === 1
            ? [one, two, { ...one, line: 99 }]
            : { reproduced: true, confidence: 0.9, reason: "fixture" };
        return { exitCode: 0, result: JSON.stringify(data) };
      },
    };
    const r = await runReview(
      { cwd, effort: "high", outputFormat: "json", paths: ["a.js"], ...options },
      deps,
    );
    console.log(
      options,
      prompts[0].match(/\+const n .+/g),
      r.complete,
      r.report.findings.map((f) => [
        f.line,
        f.anchor?.id,
        f.anchor?.line,
        f.anchor?.anchorLine,
        f.anchor?.status,
      ]),
    );
  }
} finally {
  if (path.dirname(cwd) === root && path.basename(cwd).startsWith("cc-research-"))
    fs.rmSync(cwd, { recursive: true, force: true });
}
'@ | node --input-type=module
```

### 复现 B 的目录与格式差异

```powershell
@'
import { resolveModelCapabilityProfile as profile } from "./packages/cli/src/lib/model-capabilities.js";
import { lookupRate } from "./packages/cli/src/lib/llm-pricing.js";
import { reviewModelCatalog } from "./packages/cli/src/lib/model-catalog-review.js";
import fs from "node:fs";
const file = "./packages/cli/__tests__/fixtures/model-catalog-review-2026-12-20.json";
const review = JSON.parse(fs.readFileSync(file));
for (const claude of ["**2.1.353**", "## 2.1.353", "## 2.1.354"]) {
  try {
    console.log(reviewModelCatalog(review, { claude }).upstream);
  } catch (e) {
    console.log(e.message);
  }
}
for (const model of [
  "claude-opus-5-5",
  "claude-sonnet-5-5",
  "claude-opus-5-6",
  "claude-sonnet-5-6",
]) {
  const p = profile({ provider: "anthropic", model, baseUrl: "https://api.anthropic.com/v1" });
  console.log(
    model,
    p.windowSource,
    p.contextWindowTokens,
    p.advertisedMaxOutputTokens,
    lookupRate("anthropic", model),
  );
}
'@ | node --input-type=module
```

### 复算 G 的逐轮用量

```powershell
$rows = Import-Csv docs/research/cli-ide/evidence/codex-claude-20261220/rerun-twelve/verify01-usage.csv
$rows | Group-Object round | ForEach-Object {
  [pscustomobject]@{ Round = $_.Name; Requests = $_.Count; Tokens = ($_.Group | Measure-Object totalTokens -Sum).Sum }
}
$rows | Where-Object { $_.round -ne "0" } | Group-Object sample | ForEach-Object {
  [pscustomobject]@{ Sample = $_.Name; Requests = $_.Count; Tokens = ($_.Group | Measure-Object totalTokens -Sum).Sum }
}
```
