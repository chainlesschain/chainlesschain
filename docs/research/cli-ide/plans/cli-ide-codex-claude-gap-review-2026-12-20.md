# ChainlessChain 对照 Claude Code 与 Codex 的差距与实施方案（2026-12-20）

[研究索引](../../README.md) · [上次复核](./cli-ide-codex-claude-gap-review-2026-12-16.md) · [本次复现代码、环境与测试结果](../evidence/codex-claude-20261220/README.md)

> **实施进展**见[修复结果、验证命令与环境限制](../implementation/cli-ide-codex-claude-progress-2026-12-20.md)。下文保留实施前的观察、工作量估算和验收条件，源码行号以 `7ccfa419c4` 为准。

**建议第一批同时修两条用户路径。** 用户指定只审阅 `src/` 时，要保证其他目录的新文件不会进入审阅提示词。用户在 VS Code 接受两份修改时，要能看出实际保存了几份。这两项影响用户对代码范围和交付结果的判断，现有实现已有可复用的路径过滤和单文件保存校验，适合先做小范围修复。

随后把同一次工具调用的输入和结果在 Web、桌面端正确配对，再补长任务续读、MCP 恢复和模型配置。表中优先级依据影响和复现条件提出，没有用样本数推算线上发生率。

| 优先级 | 用户遇到的情况                                          | 当前证据                                                                                                                                              | 首个验收条件                                       |
| ------ | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| P0     | 只审阅 `src/`，仍把 `note.txt` 放进提示词               | [A · 临时 Git 仓库](../evidence/codex-claude-20261220/README.md#a-cli-审阅)                                                                           | 仅范围外有改动时，模型调用为 0                     |
| P0     | 批量“接受全部”后两份文件均未保存，仍报告 2/2            | [B · 真实临时文件和模拟宿主](../evidence/codex-claude-20261220/README.md#b-vs-code-多文件保存)                                                        | 仅一份保存时报告 partial、1/2，指出另一份          |
| P1     | 并行读取 a、b 后，桌面把 A、B 对调，Web 仍显示 a 运行中 | [C · 同一组事件](../evidence/codex-claude-20261220/README.md#c-并行工具结果)                                                                          | 两端均为 a→A、b→B，失败单列                        |
| P1     | MCP 启动时遇到 503，服务恢复后第二轮仍看不到工具        | [D · 三轮流式会话](../evidence/codex-claude-20261220/README.md#d-mcp-服务恢复)                                                                        | 恢复发现能力，业务调用不自动重放                   |
| P1     | 换页后命中数变化，压缩后找不到下一页位置                | [E · 搜索](../evidence/codex-claude-20261220/README.md#e-搜索结果与分页) · [F · 压缩](../evidence/codex-claude-20261220/README.md#f-压缩后的续读位置) | 翻页前后偏移相同，可从第 101 行续读                |
| P1     | 首稿常在加载或原实现断言阶段失败，部分宿主缺少执行预检  | [G · 历史回执](../evidence/codex-claude-20261220/README.md#g-历史回执复算)                                                                            | 同一交付在各宿主有可核对的预检结果或明确未检查原因 |
| P2     | 官方模型窗口、输出规格和退役提示更新不同步              | [H · 配置函数](../evidence/codex-claude-20261220/README.md#h-模型配置)                                                                                | 官方配置匹配文档，自定义地址保留独立判断           |

## 1. 对照范围和版本

以编程助手的工作流程为主，检查 CLI、VS Code、JetBrains、Web 和 Electron 桌面相关实现。对移动设备只讨论已存在的 PDH 桥接。未做通用模型能力排名，也未评估论坛、支付或移动端完整功能。

| 核验对象       | 2026-12-20 可查的依据                                                                                                                                                                                                                                                                                  | 本次采用的做法                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Claude Code    | Anthropic [v2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353) 于 12 月 18 日发布，另查[更新日志](https://code.claude.com/docs/en/changelog)。涉及保存期间的用户改动、逐次拒绝、MCP 断连和重复调用、压缩失败提示。                                                              | 把用户选择、执行结果和可以恢复的状态分开验证。MCP 服务提供 Skills 已正式可用，先保证原有工具能恢复。   |
| Codex          | [OpenAI 更新日志](https://learn.chatgpt.com/docs/changelog)与 [Codex CLI 0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0) 均标注 12 月 17 日。可单独展开命令，后续轮次可恢复暂时不可用的 MCP 服务，另修复了 Cloud 重连重复回复。                                                   | 先给每次调用稳定身份，区分恢复发现和重新执行。Cloud 修复用于选取测试场景，不能证明本项目也有相同问题。 |
| ChainlessChain | GitHub [main 7ccfa419c4](https://github.com/longfa/chainlesschain/commit/7ccfa419c4da63276bc314030dcbf3145225685b)。按[发行记录](../../../design/release-runtime-update-2026-12-19-193.md)和[根 README](../../../../README.md)，CLI 0.166.193、Open VSX 0.37.229、JetBrains 0.4.243、桌面 v5.0.3.147。 | 对当前源码做离线复核，发布版本取自仓库记录。没有重新下载商店包或在真实 IDE 上运行本轮样例。            |

[12 月 16 日之后的实施记录](../implementation/cli-ide-codex-claude-progress-2026-12-16.md)已有 Web 草稿与审批、错误后流式清理、大文件续读、图片钩子等修复。本次使用新的触发条件检查这些能力在不同入口组合时的表现。[四组现有定向测试](../evidence/codex-claude-20261220/README.md#i-定向回归)共 325 项通过，新增复现与历史验收单列。

## 2. 先确保审阅范围和落盘结果可信

### 2.1 CLI 限定目录后仍收集范围外的新文件

[Codex 本地审阅](https://learn.chatgpt.com/docs/code-review)支持选择待审差异，默认给出审阅意见，保持工作区不变。[Claude Code 的 GitHub 审阅](https://code.claude.com/docs/en/code-review)把多路检查、验证和汇总分开。两者适用入口不同。本项目已经有多维度检查和复核，当前优先修正它们读到的输入和输出结论。

[CLI README](../../../../packages/cli/README.md#L3084)给出 `chainlesschain review high --paths src/`。在一个空提交上只新增根目录的 `note.txt`，选择 `src/` 后 medium 仍调用一次，提示词包含该文件正文。加入 `src/new.js` 后，high 的四个提示词都包含两份文件，两个标记均被拆成逐字符换行。[复现 A](../evidence/codex-claude-20261220/README.md#a-cli-审阅)在模型入口截获提示词，没有向外部供应商发送内容。该结论限定在审阅输入，不把 `--paths` 当作操作系统沙箱。

**建议拆成两个可独立合入的改动。**

1. **固定输入范围。** [resolveDiffArgs](../../../../packages/cli/src/commands/review.js#L215)已给 diff 传路径，[collectUntracked](../../../../packages/cli/src/commands/review.js#L410)只执行全量枚举。让 [collectReviewDiff](../../../../packages/cli/src/commands/review.js#L476)传下同一组 Git 路径参数，以参数数组执行 `git ls-files --others --exclude-standard -z -- <paths...>`，按 NUL 分割，保留中文和空格。先过滤再读，跳过符号链接、不可读或超预算文件时记录原因。枚举异常不得伪装成空差异。让 [buildDimensionPrompt](../../../../packages/cli/src/commands/review.js#L813)和单路共用一个文本块，消除字符串展开。
2. **让结果能区分没有发现和没检查完。** 四路合法空数组和四路截断文本生成完全相同的 JSON，退出码已分别为 0、1。[多路报告](../../../../packages/cli/src/commands/review.js#L1067)应同步输出 `complete`、失败阶段、维度和脱敏错误码，保留原有 findings 和退出码。[评论草拟](../../../../packages/cli/src/commands/review.js#L754)复用 [parseFindingsResult.valid](../../../../packages/cli/src/commands/review.js#L553)，[发布前](../../../../packages/cli/src/commands/review.js#L1339)遇到无效结果或执行错误即停止，禁止将已解析的部分意见直接发布。

另一个容易误解的组合是 `review high --fix`。[启动提示](../../../../packages/cli/src/commands/review.js#L1396)显示将应用修复，[多路分支](../../../../packages/cli/src/commands/review.js#L1186)却提前返回，实测四次均为 plan。首版建议在派发前明确拒绝多路与修复组合，提示 CLI 使用 `--single --fix`。REPL 只支持[参数子集](../../../../packages/cli/src/repl/review-args.js)，应提示其支持的单路写法。后续若需要多路修复，可将用户确认的发现交给单一写入者，并保留原有检查点。

**回归验收。** 在 [review-command](../../../../packages/cli/__tests__/unit/review-command.test.js) 和 [review-multi-finder](../../../../packages/cli/__tests__/unit/review-multi-finder.test.js) 固定 A。验证范围内新文件每个提示词连续出现一次，范围外标记出现零次。覆盖多目录、中文空格、仅暂存、base、range、无变更和 `--no-untracked`。无效 JSON、单维失败、验证失败必须可见，评论发送次数为零。CLI 的 [REPL](../../../../packages/cli/src/repl/agent-repl.js#L8586) 调用同一实现。[VS Code](../../../../packages/vscode-extension/src/chat/chat-html.js#L816) 与 [JetBrains](../../../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/intellij/ConversationView.java#L1017) 的 `/review` 当前发送普通会话提示，两端应独立验收。可先显示各自审阅的文件列表，再评估是否共用只读差异收集器。

### 2.2 VS Code 批量接受与保存成功需要分别计数

用户对两个文件选择“接受全部”，编辑器接受修改，但第二次 `save()` 返回 false。[复现 B](../evidence/codex-claude-20261220/README.md#b-vs-code-多文件保存)看到磁盘为 new、old，第二个缓冲区尚未保存，返回仍是 `accepted 2/2`。两次保存都失败时依然是 2/2。这说明工具可能错误报告完成，未证明真实宿主丢失文件。

[批量修改分支](../../../../packages/vscode-extension/src/vscode-facade.js#L934)调用 `applyTextToFile` 时未传单文件审阅上下文。[保存校验](../../../../packages/vscode-extension/src/vscode-facade.js#L2178)受该上下文控制。现有[汇总函数](../../../../packages/vscode-extension/src/vscode-facade.js#L966)已经支持 partial 和 rejected。

- 抽出单文件、批量修改共用的保存校验。写入前重验用户实际接受的基线，处理已确认的覆盖选择及其后再次发生的变更。写入后校验保存返回值、脏状态、磁盘内容与当前文档。格式化或保存钩子引起的差异应可见。
- 对明确的保存失败保留编辑器缓冲区，禁止直接覆盖磁盘兜底。成功才加入 `appliedOperations`，失败加入 `failedOperations`。分别表达用户选中数和实际完成数。创建、删除、重命名和权限修改保留各自的校验，另做回归。
- [批量审阅测试](../../../../packages/cli/__tests__/unit/vscode-ext-multi-diff-facade.test.js#L48)应让模拟保存明确返回布尔值。B 三组应依次得到 accepted 2/2、partial 1/2、rejected 0/2。再测保存抛错、保存成功但仍脏、回读不同、用户中途另存。真实 VS Code 重开文件后核对内容，另查 JetBrains 自己的保存路径。

## 3. 让用户能追踪每一次工具调用

### 3.1 Web 和桌面端的同名调用会串结果

[Codex 的命令分组改动](https://github.com/openai/codex/pull/68270)让用户能单独展开一条命令，加载历史时保留关注位置。[Claude Code 2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353)修复了拒绝一次调用却误报其他调用也被拒绝的问题。这两种交互都需要区分同一轮中的不同操作。

[复现 C](../evidence/codex-claude-20261220/README.md#c-并行工具结果)按正常顺序投递四帧就能触发错误，无需乱序或掉线。两次 `read_file` 依次开始，随后依次返回 A 和 B。Web 将两次结果写到最后一行。桌面端把 A 放到最近启动的 b，再把 B 放到 a。再给 Web 投递一次带错误的读取，状态仍是 done。

| 层次     | 已定位的行为                                                                                                                                                                                                                                                       | 建议改动                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| CLI 核心 | 满足[并行只读条件](../../../../packages/cli/src/runtime/agent-core.js#L19097)时先发所有开始事件。[开始](../../../../packages/cli/src/runtime/agent-core.js#L19144)与[结果](../../../../packages/cli/src/runtime/agent-core.js#L19257)已有 `turn_id`、`tool_use_id` | 保留并发与原始 ID，补齐取消、拒绝和失败样例                                                  |
| WS 网关  | [开始](../../../../packages/cli/src/gateways/ws/ws-agent-handler.js#L1723)与[结果](../../../../packages/cli/src/gateways/ws/ws-agent-handler.js#L1770)转发了 requestId 和工具名，遗漏调用标识                                                                      | 在现有 payload 向后兼容地透传两项 ID，沿用事件 ID 去重，保留失败信息                         |
| Web      | [chat.js](../../../../packages/web-panel/src/stores/chat.js#L416)倒序找最后一个同名工具，[视图](../../../../packages/web-panel/src/views/Chat.vue#L488)仅区分执行中与已完成                                                                                        | 按会话、请求、轮次和调用 ID 更新对应行，显示失败与中断，使用空值判断保留 false、0 等合法结果 |
| 桌面     | [useCodingAgentEvents](../../../../desktop-app-vue/src/renderer/pages/useCodingAgentEvents.js#L104)按同名倒序找 running，结束时还会统一收尾                                                                                                                        | 同步更新步骤索引和收尾逻辑。缺少结束证据的步骤保留“结果待确认”，禁止改成成功                 |

可参考 [VS Code 的唯一匹配逻辑](../../../../packages/vscode-extension/src/chat/transcript-cache.js#L32)。旧帧缺少调用 ID 时，仅在当前请求中只有一个同名未结算调用时回填。有歧义则保留原帧和待核对状态，避免猜测。重连后先核对已知操作，不自动重新执行。

**验收。** 复用一组事件跑 CLI 网关、Web、Electron 主进程到渲染进程。覆盖 A/B 正序与逆序完成、重复帧、一项失败、不同会话复用 ID、断线重连、旧协议缺 ID。完整事件下两端结果错配、漏结算、重复记录均为 0。C 已验证两个消费函数，浏览器和 Electron 实机仍需补测。

### 3.2 MCP 启动重试耗尽后的恢复

[Codex #67948](https://github.com/openai/codex/pull/67948)在后续普通轮次绑定工具前重试符合条件的临时 HTTP 错误，并测试了正常服务不重复初始化。Claude Code [2.1.353 的 MCP 修复](https://github.com/anthropics/claude-code/releases/tag/v2.1.353)还涉及重连时工具重复执行的风险。这里应分开处理服务发现与业务操作。

本项目已有[发现阶段重试](../../../../packages/cli/__tests__/unit/mcp-client-discovery-retry.test.js)、[运行中调用恢复](../../../../packages/cli/src/harness/mcp-client.js#L3909)、[PDH 重新发现](../../../../packages/cli/src/runtime/mcp-config.js#L1320)和[调用记录](../../../../packages/cli/src/lib/mcp-call-ledger.js)。缺口出现在还没拿到任何工具时。[连接失败分支](../../../../packages/cli/src/runtime/mcp-config.js#L750)记录错误后返回，[目录刷新](../../../../packages/cli/src/runtime/mcp-agent-catalog.js#L191)只读现有连接。实测第一轮三次初始化均为 503，模拟服务随后恢复，第二轮仍为空。显式连接后第三轮出现 `mcp__demo__lookup`，全程业务调用为 0。[复现 D](../evidence/codex-claude-20261220/README.md#d-mcp-服务恢复)

**实施步骤。**

1. 在配置层保留失败阶段、HTTP 状态、已授权来源引用和下次可试时间。只针对临时错误，如 408、429、选定的 5xx。授权失效、配置错误、禁用和主动取消分别提示处理，不被动循环。不得把令牌写入诊断。
2. 在[流式会话](../../../../packages/cli/src/runtime/headless-stream.js#L3683)下一次用户输入进入工具绑定前，按服务合并并发重连，遵守退避、Retry-After 和本轮剩余时间。[核心循环](../../../../packages/cli/src/runtime/agent-core.js#L16637)每次读取快照时保持无网络操作。重新核对策略和原配置来源，禁止同名低优先级服务接管。
3. 成功后经[现有目录发布器](../../../../packages/cli/src/lib/mcp-tool-catalog-authority.js#L42)一次性更新工具和搜索索引。子代理只能看到已授权子集。结果未知的写操作留在原有核对流程，恢复目录不得触发 `tools/call`。

**验收。** 去掉 D 的手动连接，增加可控时钟。冷却结束后的首个符合条件轮次应出现工具。正常服务仅初始化一次，401/403 不进入通用重试，取消后不复活，结果未知时业务重放次数为 0。再用 IDE 和 PDH 桥接分别回放端口变化、授权撤销，后两者目前只做了源码核对。

## 4. 让长任务取得一致的检索结果并保留进度

[Claude Code 的检查点文档](https://code.claude.com/docs/en/checkpointing)区分会话压缩、恢复对话、恢复文件，最新发行还处理了反复压缩和压缩失败无提示的问题。对 ChainlessChain，建议把验收落在用户能否继续读到正确内容。

### 4.1 同一查询的结果不应随页大小变化

[复现 E](../evidence/codex-claude-20261220/README.md#e-搜索结果与分页)用 65,535 个 a、三个短横线和 5,000 个 b，搜索字面量 `--`。整串非重叠匹配和每页 1 条拼接均为偏移 65535，每页 20 条却多报 65536。前缀长度改为 65534 或 65536 后差异消失。

[窗口内匹配](../../../../packages/cli/src/lib/text-file-search-worker.js#L99)会算出下一偏移，但[跨窗推进](../../../../packages/cli/src/lib/text-file-search-worker.js#L255)只推进已提交窗口长度。保留已消费匹配的绝对末位，窗口起点、分页位置和超时进度都不得倒退，零宽匹配沿用现有 Unicode 步进。[测试](../../../../packages/cli/__tests__/unit/text-file-search.test.js)应将单页、每页 1/2/20 条拼接与整串基准比对，覆盖多窗重复、代理对、零宽、超时续搜。对无限长正则单列现有限制。

### 4.2 区分没有命中和没有读懂

同一文件保存为无 BOM 的 UTF-16LE，目录搜索返回“没有匹配”，单文件读取则能说明编码错误，显式指定 `utf16le` 后命中。[目录扫描](../../../../packages/cli/src/lib/directory-content-search-worker.js#L73)把解码错误当成未命中，[上层](../../../../packages/cli/src/lib/text-file-search.js#L235)已有报告部分结果的能力。

建议保留已命中条目及分页位置，另报无法解码的候选文本数。明确二进制文件按既定规则跳过，无法判定的文本提示用户指定单文件编码，避免对整个目录给出确定的否定。只统计获准检查的文件，不暴露受限路径。给[目录搜索测试](../../../../packages/cli/__tests__/unit/agent-core-search-directory.test.js#L132)增加混合目录、BOM、无 BOM、二进制、排除项和分页对照。

### 4.3 只淘汰一组工具消息时的续读位置

[复现 F](../evidence/codex-claude-20261220/README.md#f-压缩后的续读位置)读完旧文件的前 100 行，再读完一个短文件。压缩提交后从返回消息只能提取短文件记录，第 101 行指针消失。相同预算下淘汰两组旧读取时，降级路径反而保留了两个 101。

当被淘汰的分区只有一组调用与结果时，[压缩器](../../../../packages/cli/src/harness/prompt-compressor.js#L434)在收集文件进度前提前返回。[内核](../../../../packages/cli/src/lib/context-memory-kernel/live-compaction.js#L631)仅在消息条数或用量下降时生成摘要。运行中[临时请求副本](../../../../packages/cli/src/runtime/agent-core.js#L17696)还可能补充进度。本次证据仅说明压缩输出有缺口，未证明所有入口重启后都会丢失进度。

**建议**在内核选定淘汰分区后单独提取有界进度，按文件版本和读取范围去重。只保留有效的下一步参数，沿用现有授权、版本校验和上下文预算。空间不足时优先保留用户任务和最新完整工具组，记录未能保留进度的原因。对 0、1、2 组旧页以及超过 8 MiB 的未知总行数文件，验收压缩、持久恢复及 CLI 和双 IDE 实际读取第 101 行。文件变动时应拒绝旧位置并提示重新定位。

## 5. 从真实交付看首稿质量

**最近一组完整回执里，17 次首轮失败中有 15 次卡在加载或原实现断言。** 45 份首稿之后又提交了 25 份修正稿，最终多通过 14 项。优先验证能否在首次交付前发现这类问题，减少用户等待修正的次数。

[独立判定文件](../../cli/evidence/release192-public/verify01-verdicts.json)归档在 release192-public 下，但其 `packageSetDigest` 对应[候选包清单](../../cli/verify01-package-sets/2026-12-18-lk-candidate191-errata21-v8.json)。[复算 G](../evidence/codex-claude-20261220/README.md#g-历史回执复算)核对包和题面摘要、每轮样本唯一性及修正集合。实际为 **CLI 0.166.191、VS Code 0.37.227、JetBrains 0.4.241**，LK、gpt-6.2-sol、题版 21，标记为非正式观察。不能用这组数据给当前 0.166.193 打分。

| 阶段       | 该轮通过 / 可归因 | 该轮通过率 |       累计通过 | 外部中断 / 待定 |
| ---------- | ----------------: | ---------: | -------------: | --------------: |
| 首次交付   |             28/45 |      62.2% |          28/45 |             0/0 |
| 第一次修正 |              9/17 |      52.9% |          37/45 |             0/0 |
| 第二次修正 |               5/8 |      62.5% | 42/45（93.3%） |             0/0 |

- 首轮 14 项在原实现失败、1 项加载失败、2 项未能检出行为变化。二修后剩 `verify-09`、`verify-28`、`first-run-linux-cli`。工程回放单独保存。
- 常规任务首轮 24/36，首次安装 4/9。只比较与首装同题的 9 项常规样本，也是 4/9。两组只在 02 和 08 的通过方向相反，现有证据不足以把差距归因于首装流程。
- [题版 23 的定向复跑](../../cli/evidence/verify01-errata22-preflight-review.md#第-23-版修订)使用公开 0.166.192 配对。样本为 `verify-09`、`first-run-darwin-jetbrains`、`verify-28`，分别按记录在 Windows JetBrains、Linux JetBrains、Windows CLI 执行。首轮 2/3，一修 0/1，二修 1/1，累计 3/3，各轮外部中断和待定均为 0。题版、包及样本集合已变，不回填旧分数。
- [0.166.193 发布说明](../../../design/release-runtime-update-2026-12-19-193.md#verify01-验收反馈和修正规则)已记录断言上下文修复和最多三次修正。该版没有运行完整 36+9，发布门禁与可选评估分开。

### 5.1 先做同稿对照，再决定跨宿主投入

[候选预检](../../../../packages/cli/scripts/verify01-native-task-campaign.mjs#L1671)和[镜像准备](../../../../.github/workflows/verify01-native-task-campaign.yml#L626)当前仅在 Linux 执行该类隔离预检，[实现](../../../../packages/cli/scripts/verify01-native-candidate-preflight.mjs#L385)还要求交付为匹配的 JavaScript 测试文件。该限制只适用于[按策略启用的评估流程](../../../../packages/cli/src/lib/native-delivery-recovery.js#L117)。题版 23 的 Linux JetBrains 在交付前发现了 `compact` 参数结构错误，两个 Windows 入口都报告 `unsupported-host`，其中一个首轮通过、一个二修通过。样本量不足以认定宿主造成失败。

1. **先测收益。** 从可取得的历史交付中按摘要选取已知失败和通过的对照稿，保持源码、题版、草稿和检查策略不变。统计可回放数、首稿错误检出数、误报、检查耗时与无法检查原因。缺少原稿的槽位保留缺失标记。若无法稳定检出已知错误，优先修预检诊断。
2. **再做隔离适配。** 保留原生生成与修正入口。复用现有预检请求和回执格式，按能力选择同等隔离的本机执行器。先支持 Windows 的两条已知路径，再评估 macOS。没有合格隔离环境时明确报告未检查，禁止直接在宿主执行候选文件或默认把项目上传到远端。已有[诊断过滤](../../../../packages/cli/src/lib/native-candidate-execution-preflight.js#L98)继续生效，只反馈允许公开的错误位置和差异，保留隐藏检查的独立性。
3. **验收与计量。** 相同输入至少覆盖可通过、加载失败、断言失败、超时、取消、旧回执、草稿改变七类。必须拒绝旧摘要，检查出错不得标成通过。目标为已有通过对照零误拒，预检未执行原因覆盖率 100%。后续比较同题、同入口的首轮通过率、每个已计分样本的修正次数和交付耗时中位数，按题版与包组合分别报告。若预检增加的等待时间抵消了减少修正的收益，先优化耗时再扩大适用范围。

制定方案时未运行线上活动。用户随后授权本次发布前的 VERIFY01 36+9 验证，执行记录见[实施进展](../implementation/cli-ide-codex-claude-progress-2026-12-20.md)。本轮按[仓库规则](../../../../AGENTS.md)手动设置 `confirm_live=true`，使用供应商上下文窗口，保留逐请求用量和错误。每次修正只针对上一份独立失败交付，将原稿和绑定反馈带回同一原生入口，最多三次，通过即停。外部中断独立重试，不占修正次数、不计入分子分母，保留先前有效结果。发生替代时登记原样本、替代样本、实际平台、入口、原因和回执，每个槽位只计一次。

## 6. 更新模型能力和退役提示

[Anthropic 模型总览](https://platform.claude.com/docs/en/models/overview)列出 Fable 5.2、Opus 5.5、Sonnet 5.5 与 Haiku 5.5 的 1M 上下文和 128K 标称最大输出。[OpenAI 模型选择指南](https://learn.chatgpt.com/docs/models)说明 Codex 中具体可用模型受账号和工作区影响。这里对照的是本地配置规划值，未实测账号额度或模型性能。

| 核验项                     | 本项目当前返回值                                                                                                                                                                                    | 实施和验收                                                                                                                                                                                                                                                                               |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fable 5.2                  | [LK 列表](../../../../packages/cli/src/lib/lk-model-catalog.json#L100)已有 ID。[官方能力目录](../../../../packages/cli/src/lib/model-context-catalog.js#L263)缺对应条目，默认官方地址回落到 200,000 | 为官方地址增加精确条目、来源、复核日和版本。只在明确已核对时写入定价条款，检查对 [llm-pricing](../../../../packages/cli/src/lib/llm-pricing.js#L39) 的联动                                                                                                                               |
| Opus 和 Sonnet 5.5         | 官方配置均为 1,000,000，标称输出为空。Haiku 5.5 已有 128,000                                                                                                                                        | 补齐标称值，单独验证[实际请求上限](../../../../packages/cli/src/lib/model-capabilities.js#L91)。目录更新不得自动扩大请求或预算                                                                                                                                                           |
| GPT-6.3 Astra 及自定义网关 | [复现 H](../evidence/codex-claude-20261220/README.md#h-模型配置)中 GPT-6.3 Astra 官方配置已命中，模拟网关地址使用默认值，运行时验证标记均为 false                                                   | 保留[端点判定和显式覆盖](../../../../packages/cli/src/lib/model-capabilities.js#L146)。配置页标明“官方文档”“用户指定”“默认估算”，不得把官方窗口套用到 LK 或任意兼容网关                                                                                                                  |
| Opus 4.1                   | [告警表](../../../../packages/cli/src/lib/model-deprecation.js#L49)和[测试](../../../../packages/cli/src/lib/__tests__/model-deprecation.test.js#L36)仍使用 deprecated                              | [Claude API 退役表](https://platform.claude.com/docs/en/about-claude/model-deprecations)已列为 2026-08-05 退役。[Claude Code 2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353)给出不同云平台日期。按端点、精确 ID 和生效日判断，未知网关提示核查，禁止自动换模型 |

给 [model-capabilities 测试](../../../../packages/cli/__tests__/unit/model-capabilities.test.js)增加官方地址、兼容地址、显式覆盖、未知别名四组对照。保留旧目录版本和历史回执。每次更新目录时记录来源日期、能力字段和请求参数的差异，避免文档更新意外改变运行行为。

## 7. 迭代顺序与退出条件

以下是拆分工作包的初步工程估算，单位为人日，包含定向自动化测试。不同组件可以并行，不含商店审核、等待宿主资源或另行授权的线上评估。

| 顺序     | 负责组件与交付物                             | 估算 | 放行与回退                                                                       |
| -------- | -------------------------------------------- | ---: | -------------------------------------------------------------------------------- |
| 1A       | CLI 审阅收集器、结果协议、修复参数互斥       |  2–3 | A 全部通过。若未跟踪文件过滤失效，暂停纳入这类文件并明确提示，禁止退回全目录读取 |
| 1B       | VS Code 多文件写入、失败明细和真实宿主复查   |  2–3 | B 与真实文件重开内容一致。异常时保留单文件审阅，禁用批量写入                     |
| 2A       | CLI 网关先透传 ID，Web 与桌面随后分别消费    |  3–5 | C 通过，新旧协议互通。旧数据不能唯一配对时显示待核对                             |
| 2B       | CLI 搜索、编码提示、内核续读与持久会话恢复   |  3–5 | E、F 加三入口重放。游标失效时只重新定位受影响文件，不扩大访问范围                |
| 2C       | MCP 配置、流式会话与目录更新                 |  2–4 | D 加权限、撤销和重连对照。可关闭自动重试，保留显式重连                           |
| 并行小项 | 模型目录与退役告警                           |  1–2 | H 与费用、请求上限回归通过，可回退到前一目录版本                                 |
| 独立试验 | 验收工具先整理同稿样本和诊断，再决定隔离后端 |  2–3 | G 仍可复算。给出实际覆盖和检出数据再估算宿主适配，缺能力则标记未检查             |

**第一批完成的判断标准**是同一个临时项目的两条记录可以独立核实。只选择 `src/`，审阅输入确实只含选中的改动。接受两份修改、模拟一份无法保存，报告只确认一份，编辑器中另一份内容仍可找回。每项修复都要保存原触发输入、修复提交、各受影响入口的重放结果和未覆盖范围。后续如需发布，执行仓库既有发布门禁，本文不签发发布或晋升结论。
