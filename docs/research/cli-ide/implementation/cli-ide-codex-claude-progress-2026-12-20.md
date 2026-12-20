# 编程助手改进实施与验收记录（2026-12-20）

[原实施方案](../plans/cli-ide-codex-claude-gap-review-2026-12-20.md) · [A 至 H 基线与复现代码](../evidence/codex-claude-20261220/README.md) · [同稿核对结果](../evidence/codex-claude-20261220/same-draft.json) · [候选包与发布前复核](../evidence/codex-claude-20261220/release-validation.md)

**两条 P0 路径已修复。** 只选 `src/` 且仅根目录有新文件时，模型调用从 1 次降到 0 次。批量接受两份修改、第二份保存失败时，VS Code 返回 `partial` 和 1/2，保留未保存的编辑器内容。真实 VS Code 重开两份文件验证了成功路径，VS Code 的失败路径由模拟宿主覆盖。IntelliJ IDEA 在真实工作台否决其中一次保存，结果同样为 `partial` 和 1/2。

**候选 A** 为 [`7c7ede68db2a5985dbb82d2c7a1a81b56119d407`](https://github.com/longfa/chainlesschain/commit/7c7ede68db2a5985dbb82d2c7a1a81b56119d407)，对应 CLI `0.166.194`、VS Code 扩展 `0.37.230` 和 JetBrains 插件 `0.4.244`。复现基线为 [`7ccfa419c4`](https://github.com/longfa/chainlesschain/commit/7ccfa419c4da63276bc314030dcbf3145225685b)。下文汇总 Windows 上的工程重放和候选验证。模型回复、HTTP 故障与 IDE 授权变化使用测试数据。用户已授权本轮 VERIFY01 36+9，线上独立判定另行记录。历史成绩、工程检查与本轮线上结果分开统计。

**发布前 36+9 结果**为首稿通过 32/44，一修后 40/44，二修后 44/44。45 个槽位中，Linux CLI 首装用尽 72 个物理请求仍未交稿，单列待定。主工作流缺少两项已补跑的成绩，原汇总为 `INSUFFICIENT_EVIDENCE`。详见[工作流原判、合并口径和重放边界](../evidence/codex-claude-20261220/release-validation.md#结论)及[逐项回执](../evidence/codex-claude-20261220/verify01-verdicts.json)。后续修复了反复读取旧证据缺少提醒、供应商超限的证据归因，以及占位稿提醒后首次保存漏检。

**两次授权复测**分别验证了缺交样本和原来经过修正的 12 个样本。Linux CLI 首装单题一修通过，至此原 45 个槽位均有独立通过记录。12 题首稿 7/12，累计 11/12，三修后仍有 `verify-08` 失败。复测发现续读提示推荐已被拒绝的页，并且 `verify-28` 未检出绕过表单构造答案的测试。详见[复测回执、工程修复和新题版](../evidence/codex-claude-20261220/subset-review.md)。

[12 个拒收首稿的逐项复盘](../evidence/codex-claude-20261220/first-pass-review.md)记录一修通过的 8 项、二修通过的 4 项、各次修正依据及产品和验收检查。

## 1. 哪些行为变了

| 样例       | 修复后可观察的结果                                                                                                                                                     | 入口与边界                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| A 审阅范围 | 加入 `src/new.js` 后，medium 的 1 次和 high 的 4 次请求均只包含范围内的连续标记。四个合法空数组返回 `complete: true` 和退出码 0，四个截断响应返回 4 个错误和退出码 1。 | 真实 Git 和替代模型。两款 IDE 的 `/review` 仍走普通聊天，范围依赖提示词执行。                 |
| B 保存     | 两份保存结果分别为全成功、仅一份成功、均失败时，得到 `accepted 2/2`、`partial 1/2`、`rejected 0/2`。失败项不进入成功列表。                                             | VS Code 1.145.2 真实保存并重开。IntelliJ IDEA 2024.2 真实工作台验证单文件拒绝和批量部分成功。 |
| C 工具结果 | 两次同名读取按正序和逆序结束，a 得到 A，b 得到 B。失败单列，重复帧不再新增记录，保留合法的 `0` 和 `false`。                                                            | 旧帧缺少调用 ID 时，仅回填唯一待结算项。无法区分时保留结果，标记待核对。                      |
| D MCP      | 无手动重连的三轮会话中，累计初始化次数为 3、4、4，可见工具数为 0、1、1，`tools/call` 次数均为 0。                                                                      | 本机流式入口和 HTTP 替身。端口、令牌、信任或策略变化时停止被动恢复。                          |
| E 搜索     | 65,535 个 a 后的三个短横线，对 `--` 的非重叠搜索在两种分页下都只返回 65535。无 BOM 的疑似文本解码失败时返回 `ERR_SEARCH_INCOMPLETE` 和 `undecodableFiles: 1`。         | 编码判断为启发式，匹配失败时不自动猜编码。原有正则窗口限制仍适用。                            |
| F 压缩续读 | 淘汰一组读取后仍能续读第 101 行，持久会话恢复可取到游标。约 9 MiB 的文件变更后，原游标返回 `CC_READ_FILE_VERSION_CHANGED`。                                            | CLI 流式会话、VS Code 扩展宿主和 JetBrains Java 桥均重放了第 101 行及版本变化。               |
| G 预检     | 13 份原稿可以核验字节，5 份能配对历史判定。Windows Docker Desktop 本机隔离探针通过，未提供候选稿，交付状态为 `unchecked`。                                             | macOS Docker Desktop 适配仅做模拟验证。独立判定仍在 Linux 执行。                              |
| H 模型     | 官方 Claude Fable 5.2、Opus 5.5、Sonnet 5.5、Haiku 5.5 均为 1,000,000 上下文、128,000 标称最大输出。                                                                   | 模拟自定义网关的 Claude 保持 200,000，标称输出未知。官方和网关均未标记运行时验证。            |

## 2. 实现和使用

### 审阅与保存

[CLI 审阅](../../../../packages/cli/src/commands/review.js)共用 Git 路径参数。先筛选后读取新文件，按 NUL 分隔，接受中文和空格。跳过非普通文件、路径别名、二进制或超出预算的部分时，汇总原因并报告未完成。枚举失败不会被解释为没有变更。限定路径的多路复核和 PR 草稿还会校验模型返回的文件名。生成评论定位信息时，普通文件只在工作目录内限量读取。

- 只读审阅可使用 `chainlesschain review high --paths src/ --json`。先看退出码和 `complete`，再看 `findings`。遇到 `failures` 时按 `stage`、`dimension` 和 `code` 定位。无效草稿、输入截断或执行失败会阻止发布评论。工具已有权限仍然有效，路径参数只约束差异输入与相关结果校验。
- 需要修改时使用 `chainlesschain review high --single --fix`。REPL 使用 `/review medium --fix`。多路修复及评论与修复组合会在派发前被拒绝。单路保留原有检查点机制。
- [VS Code](../../../../packages/vscode-extension/src/chat/slash-commands.js) 和 [JetBrains](../../../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/SlashCommands.java) 保留用户输入的范围，要求先列文件、只读检查并报告遗漏。该提示没有改变聊天工具的底层权限。
- [VS Code 写入](../../../../packages/vscode-extension/src/vscode-facade.js)在用户选择覆盖后再次核对磁盘和文档，保存后检查返回值、脏状态与回读。保存钩子改变内容时记录 `changedOnSave`。对照 `selected`、`applied`、`appliedOperations` 和 `failedOperations` 即可定位差异。失败时从编辑器检查并另存未保存的内容，避免直接覆盖。另有[JetBrains 保存检查](../../../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/DiffApplyGuard.java)。

### 工具事件与服务恢复

[WS 网关](../../../../packages/cli/src/gateways/ws/ws-agent-handler.js)保留 `turn_id` 和 `tool_use_id`。[Web](../../../../packages/web-panel/src/stores/chat.js)与[桌面](../../../../desktop-app-vue/src/renderer/pages/useCodingAgentEvents.js)共用[配对函数](../../../../packages/web-panel/src/shared/tool-event-pairing.mjs)。先按会话和请求分组，再按轮次和调用识别。帧标识用于去重。结束时缺失结果的调用保留待确认或中断状态。CLI 的[隔离构建脚本](../../../../packages/cli/scripts/build-web-panel.mjs)原本就复制 Web 的 `src/` 并对其内容计算哈希，因此新模块随源码一起构建。CLI、Web 和桌面回归复用[同一组工具事件](../../../../packages/web-panel/__tests__/fixtures/parallel-tool-events.mjs)。

[配置层](../../../../packages/cli/src/runtime/mcp-config.js)只为初始化、无状态发现或工具枚举期间的 HTTP 408、429、500、502、503、504 保留[后续轮次重试](../../../../packages/cli/src/runtime/mcp-startup-retry.js)。在流式会话或 REPL 的后续用户输入时重试，并发等待合并。已有会话只补取工具清单，成功后更新工具目录和搜索索引。子代理的授权子集保持不变。

本次选择每个服务最多增加 3 次尝试，每轮所有服务共享最多 3 秒。首次追加尝试失败后等待至少 1 秒，下一次失败后至少 2 秒，同时遵守较晚的 `Retry-After`。401、403、显式断开、禁用、尝试被替换和授权来源变化会阻止通用自动重试。恢复只覆盖发现流程，未知结果的操作仍需核对。可设置 `CC_MCP_STARTUP_RETRY=0` 关闭。更换端口或凭据后显式重新连接或重启会话。

### 搜索、压缩和模型配置

[搜索工作线程](../../../../packages/cli/src/lib/text-file-search-worker.js)按文件中的匹配结束位置跨窗口推进。[目录搜索](../../../../packages/cli/src/lib/directory-content-search-worker.js)报告无法解码的疑似文本数量，避免暴露受限文件名。[上下文内核](../../../../packages/cli/src/lib/context-memory-kernel/live-compaction.js)在淘汰旧分区且常规摘要未生成时提取版本化续读参数。更新版本、后续读取或 EOF 可以淘汰旧记录。仅使用剩余预算，容纳不下时记录 `readProgressOmitted` 和 `input_budget`。遇到文件变更时只对受影响的文件重新定位。

[能力目录](../../../../packages/cli/src/lib/model-context-catalog.js)和[目录审核快照](../../../../packages/cli/__tests__/fixtures/model-catalog-review-2026-12-20.json)依据 [Anthropic 模型总览](https://platform.claude.com/docs/en/models/overview)与[定价说明](https://platform.claude.com/docs/en/about-claude/pricing)更新。前三款 Claude 的默认请求上限仍为 8,192，Haiku 为 4,096。GPT-6.3 Astra 在官方端点为 1,050,000，在模拟网关为 128,000。显式覆盖仍优先。[Web 连接设置](../../../../packages/web-panel/src/composables/useLlmConfiguration.js)显示已保存配置的来源，编辑连接时隐藏旧信息。费用按供应商和模型估算，具体账单取决于实际服务。

[退役提示](../../../../packages/cli/src/lib/model-deprecation.js)按精确标识、服务和日期匹配。Opus 4.1 的 Claude API 日期为 2026-08-05，Vertex AI 为 2026-09-14，Bedrock 为 2027-01-08。未知兼容端点提示向供应商核实，保留用户选择。依据为 [Claude API 退役表](https://platform.claude.com/docs/en/about-claude/model-deprecations)、[Claude Code 2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353) 和 [Amazon Bedrock 模型说明](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-anthropic-claude-opus-4-1.html)。

## 3. 首稿预检能说明什么

[同稿核对脚本](../evidence/codex-claude-20261220/same-draft.mjs)逐份校验源码、题版、包组合、交付文件、检查策略和独立回执摘要。使用[原归档](../../cli/evidence/release192-public/verify01-verdicts.json)的题版 21 和候选 CLI 0.166.191。历史样本名称中的系统名有时与实际执行平台不同，统计使用回执的实际平台。

| 轮次 | 有原稿 / 该轮交付 | 缺稿 | Windows 当时未检 | Linux 同稿可配对 | 检出 / 已知失败 | 误拒 / 已知通过 |
| ---- | ----------------: | ---: | ---------------: | ---------------: | --------------: | --------------: |
| 首稿 |              5/45 |   40 |                3 |                2 |             1/1 |             0/1 |
| 一修 |              0/17 |   17 |                0 |                0 |          无对照 |          无对照 |
| 二修 |               8/8 |    0 |                5 |                3 |             0/1 |             0/2 |

历史预检检出了 `first-run-darwin-vscode` 首稿的错误，却放过了 `first-run-linux-cli` 的二修稿。后者在原实现上所有断言均通过，却遗漏了缓存输入跨阈值的情况。[后续题版修订](../../cli/evidence/verify01-errata22-preflight-review.md)记录了对应诊断的变更。可配对的通过稿只有 3 份，现有数据不足以推断整体误拒率或交付提速。没有原始耗时记录，保留空值。此次没有重新执行历史候选，也没有把这些结果计入当前版本。

[预检入口](../../../../packages/cli/scripts/verify01-native-candidate-preflight.mjs)和[执行器](../../../../packages/cli/scripts/verify01-review-runtime.mjs)保留原生生成及修正路径。Windows 和 macOS 的本机预检只覆盖已有策略允许的 JavaScript 测试交付。[工作流](../../../../.github/workflows/verify01-native-task-campaign.yml)分别读取 `CC_VERIFY01_WINDOWS_PREFLIGHT_IMAGE_ID` 与 `CC_VERIFY01_MACOS_PREFLIGHT_IMAGE_ID`，核对事先固定的本机 `node:22.12.0-bookworm` 完整镜像 ID。仅连接本机 Docker Desktop Linux 引擎，预检不会自动拉取镜像。缺失或不一致时返回 `unchecked` 和原因。依赖准备沿用锁定安装策略，此时没有候选文件。运行候选时断网、只读挂载，不在宿主执行，不传到远程服务。

**Windows Docker Desktop 28.4.0 的[隔离探针](../../../../packages/cli/scripts/verify01-local-preflight-smoke.mjs)通过。** 未指定镜像时，能力探测返回 `unavailable / image-not-pinned / unchecked`。固定镜像后，首次人为将时限缩短至 120 秒，冷启动超时。确认容器已清理后，以默认 10 分钟时限重试，耗时 73,469 毫秒。容器内 Node 为 22.12.0，UID 和 GID 均为 1000，只有回环接口 `lo`，`NoNewPrivs=1`，有效能力为空。`/`、`/workspace` 和 `/review` 均为只读，`/tmp` 可写。探针仅执行内置测试，没有候选稿，故环境检查为 `passed`，交付仍为 `unchecked`。

macOS Docker Desktop 适配通过模拟测试，尚缺真实主机回执。模拟测试覆盖加载失败、断言失败、超时、取消、回执过期、草稿变化和不合格隔离环境。独立判定仍由 Linux 执行。[本轮同稿与历史同题对照](../evidence/codex-claude-20261220/release-validation.md#第二次修正与同题对照)中，16 份有绑定预检的计分稿件都与独立验收一致。额外的 [Windows 完整交付重放](../evidence/codex-claude-20261220/release-validation.md#windows-本机隔离重放的限制)在锁定依赖准备阶段中断，保留未检查。

## 4. 如何复核

从仓库根目录执行，环境为 Node.js 22.20.0 和 npm 10.9.3。各组单独报告，避免把重复执行或重叠用例相加。以下命令均不触发线上活动。

| 检查组                             |             最终通过 | 证据                                                                                                                                                                                                                                                                                                                |
| ---------------------------------- | -------------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 审阅、MCP、流式会话及权限          |              814/814 | 55 个 Vitest 文件，包括[三轮会话](../../../../packages/cli/__tests__/unit/mcp-host-catalog-wiring.test.js)和[来源变化及冷却](../../../../packages/cli/__tests__/unit/mcp-turn-recovery.test.js)                                                                                                                     |
| 交付、恢复和调用记录               |              269/269 | 8 个 Vitest 文件                                                                                                                                                                                                                                                                                                    |
| 网关、VS Code、Web 构建契约        |              140/140 | 7 个 Vitest 文件，包括[保存失败矩阵](../../../../packages/cli/__tests__/unit/vscode-ext-multi-diff-facade.test.js)                                                                                                                                                                                                  |
| 搜索、分页、提示与 VS Code 命令    |              111/111 | 7 个 Vitest 文件                                                                                                                                                                                                                                                                                                    |
| 上下文内核与 CLI 流式端到端        |         46/46、10/10 | [内核](../../../../packages/cli/test-node/context-memory-kernel.node-test.mjs)与[三入口共用场景](../../../../packages/cli/__tests__/e2e/_helpers/stream-file-continuation.js)                                                                                                                                       |
| Web 全量与桌面定向回归             | 2,678/2,678、124/124 | Web 137 个测试文件，含[消息投递](../../../../packages/web-panel/__tests__/unit/chat-delivery.test.js)。桌面 3 个文件，含[主进程与渲染器集成](../../../../desktop-app-vue/tests/integration/coding-agent-tool-events.test.js)。                                                                                      |
| VS Code 扩展单元测试               |              374/374 | 候选扩展 `0.37.230` 的 `test:unit`。                                                                                                                                                                                                                                                                                |
| JetBrains 保存、批量差异和命令     |           46/46、3/3 | Gradle 离线单测含 `SlashCommandsTest` 的 14 项。另在 IntelliJ IDEA 工作台运行 [ReviewNativeJourneyTest](../../../../packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/ReviewNativeJourneyTest.java)。                                                                                         |
| 候选预检、修正和评测配置，另列邮箱 |         130/130、3/3 | 10 个 Node 测试文件，含[隔离检查](../../../../packages/cli/test-node/verify01-local-preflight.node-test.mjs)与[交付修正绑定](../../../../packages/cli/test-node/verify01-native-verified-repair.node-test.mjs)。另有[邮箱测试](../../../../packages/cli/__tests__/unit/native-delivery-preflight-mailbox.test.js)。 |
| 模型能力、费用、审核与 Web 配置    |  280/280、9/9、13/13 | 11 个 CLI Vitest 文件、Node 审核测试、Web 配置测试                                                                                                                                                                                                                                                                  |
| 网络请求来源与进程清单             |      20/20，清单一致 | 已复核并更新 3 份源文件摘要。重新生成的进程清单也包含基线上已有的行号漂移。                                                                                                                                                                                                                                         |

Web 消息定向测试 54 项和 Web 配置测试 13 项均已计入 Web 全量结果。交付修正绑定 26 项已计入上述 130 项。改动的 JS、MJS、CJS 和 Vue 文件通过 Prettier 检查，ESLint 未报告错误。发布门禁和线上样本分别按对应回执核对。

### CLI、会话和宿主检查

```powershell
npm --prefix packages/cli run test -- __tests__/unit/mcp-client- __tests__/unit/mcp-turn-recovery.test.js __tests__/unit/mcp-config- __tests__/unit/agent-mcp-config.test.js __tests__/unit/mcp-host-catalog-wiring.test.js __tests__/unit/mcp-tool-catalog-authority.test.js __tests__/unit/headless-stream-session-slash.test.js __tests__/unit/review- __tests__/unit/mcp-client.test.js __tests__/unit/mcp-tool-search.test.js __tests__/unit/mcp-lifecycle- __tests__/unit/subagent-mcp-discovery.test.js __tests__/unit/agent-policy-mcp-config.test.js --pool=threads --maxWorkers=3
npm --prefix packages/cli run test -- __tests__/unit/delivery-production- __tests__/unit/native-delivery-recovery.test.js __tests__/unit/mcp-call-ledger __tests__/unit/mcp-task-delivery __tests__/unit/agent-repl-mcp __tests__/unit/mcp-http --pool=threads --maxWorkers=2
npm --prefix packages/cli run test -- __tests__/unit/ws-agent-handler.test.js __tests__/unit/vscode-ext-multi-diff-facade.test.js __tests__/unit/vscode-ext-diff-apply-guard.test.js __tests__/unit/vscode-ext-apply-text-fallback.test.js __tests__/unit/vscode-ext-diff-lifecycle.test.js __tests__/unit/vscode-ext-diff-close-reject.test.js __tests__/unit/web-panel-build-contract.test.js --pool=threads --maxWorkers=2
npm --prefix packages/cli run test -- __tests__/unit/vscode-ext-slash-commands.test.js __tests__/unit/text-file-search.test.js __tests__/unit/agent-core-search-directory.test.js __tests__/unit/file-page-continuation.test.js __tests__/unit/read-file-page.test.js __tests__/unit/prompt-compressor-toolpairs.test.js __tests__/unit/prompt-compressor-structured-handoff.test.js --pool=threads --maxWorkers=2
node --test packages/cli/test-node/context-memory-kernel.node-test.mjs
npm --prefix packages/cli run test -- --config vitest.e2e.config.js __tests__/e2e/stream-file-continuation.test.js
npm --prefix packages/web-panel run test -- __tests__/unit/chat-store.test.js __tests__/unit/chat-delivery.test.js --pool=threads --maxWorkers=1
npm --prefix packages/vscode-extension run test:unit
npm --prefix desktop-app-vue run test -- tests/integration/coding-agent-tool-events.test.js src/main/ai-engine/code-agent/__tests__/coding-agent-session-service.test.js tests/unit/pages/AIChatPage.test.js --pool=threads --maxWorkers=1
```

真实 IDE 续读使用本机安装的 VS Code 及已编译的 JetBrains 插件，JBR 21.0.3。给 [VS Code 脚本](../../../../packages/vscode-extension/test/extension-host/run-file-continuation.cjs)传入可执行文件路径、版本和 `--continuation-101`。给 [Java 桥脚本](../../../../packages/jetbrains-plugin/scripts/run-file-continuation.mjs)传入 Kotlin 标准库路径和同一场景参数。VS Code 的[保存测试驱动](../../../../packages/vscode-extension/test/extension-host/driver/multi-diff-save.cjs)在独立用户目录和空工作区中自动选择接受全部，再读取磁盘、关闭编辑器并重新打开。

**IntelliJ IDEA Community 2024.2 工作台通过 3 项检查。** 宿主为 `#IC-242.20224.300`，JBR 21.0.3，加载 JetBrains 插件 `0.4.244`。测试使用隔离项目、Remote Robot 与模拟 CLI。保存否决器拦截单文件保存后，结果为 `rejected`，磁盘保留原文。批量接受两个文件后，只有允许保存的文件进入 `written`，返回 `selected=2`、`count=1` 和 `partial`。普通聊天中的 `/review "src/中文 目录" --fix` 保留了路径和 `--fix` 文本，传给模拟 CLI 的提示要求只读审阅，并明确将范围作为数据。该项只核验聊天输入，不推断真实模型是否遵循提示。

### 客户端实测

**Web 构建与浏览器。** 从候选 A 的 Git 快照强制构建，Vite 7.3.1 转换 4,089 个模块。除 CLI 的 `.build-hash`，`packages/web-panel/dist/` 与 `packages/cli/src/assets/web-panel/` 中的 257 份文件逐字节相同，均包含配对模块。强制构建会改写这两处已跟踪的 `index.html` 内的入口、vendor 和 icons 资源名，因此在临时快照中核验，实际工作树不受影响。

[浏览器脚本](../../../../packages/web-panel/scripts/test-chat-tool-events.mjs)加载上述 CLI 产物，用本机 WebSocket 服务、CLI 实际事件适配器和 Playwright Chromium 149.0.7827.55 检查 Pinia 状态与卡片。4 个会话共提交 4 次。正序、逆序各 7 行，重复投递后数量不变。缺 ID 的旧协议中，4 行有歧义的记录保留待确认状态，唯一可匹配的一项正常完成。断线后显示中断，重连后同一调用只有一行完成记录。页面和 Vue 错误计数均为 0。

**Electron 原生 IPC。** [独立驱动](../../../../desktop-app-vue/tests/ipc/coding-agent-tool-events/run.mjs)在 Windows x64 上使用 Electron 39.8.10、独立用户目录与隐藏窗口。[主进程](../../../../desktop-app-vue/tests/ipc/coding-agent-tool-events/main.cjs)通过真实 `CodingAgentSessionService` 和 `webContents.send` 投递，经过项目的[沙箱 preload](../../../../desktop-app-vue/src/preload/index.js)、Pinia、`useCodingAgentEvents` 到达[渲染器](../../../../desktop-app-vue/tests/ipc/coding-agent-tool-events/renderer.mjs)中的 `StepDisplay`。**96 帧全部到达**。正序、逆序各 7 行均正确，覆盖同帧重复、新帧 ID 重放、跨会话复用调用 ID、失败、拒绝、取消、`false` 与 `0`。旧协议 4 行保持待确认。中断的 a 在恢复后保留同一行，状态为 `completed`，结果为 A。事件源为本地 `EventEmitter`，覆盖原生 IPC 与真实组件，范围不含完整桌面应用、外部 CLI 进程和模型服务。

首次下载 Electron 整包超时，随后从[官方发布包](https://github.com/electron/electron/releases/tag/v39.8.10)分段续传，按 npm 包与发布资产共同记录的 SHA-256 核验后执行。另一次并行桌面构建遇到 esbuild 服务中断，单独构建 `AIChatPage.vue` 和 Chromium 挂载组件的正、逆序 14 行检查通过。该渲染器检查与原生 IPC 分开记录。

**Web 全量复跑环境。** 较早一次运行中，面板启动检查返回 `ECONNREFUSED`，终端路由的子进程报告 `CHAINLESSCHAIN_HOME` 与工作树路径冲突。复跑时过滤进程 `PATH` 中的失效目录，将 `CHAINLESSCHAIN_HOME` 和 `CHAINLESSCHAIN_SECURITY_ANCHOR_HOME` 分别指向 `%LOCALAPPDATA%\cc-web-194-<guid>\state` 与同级的 `anchors`。沿用默认超时，137 个文件全部通过。

复核需 Playwright Chromium、Electron 39.8.10、JDK 21 和本地 Gradle 依赖缓存。下列命令中的构建步骤应在可重新生成产物的副本执行。已有产物时，直接把 CLI 面板目录的绝对路径传给浏览器脚本。Electron 驱动默认读取本机 npm 依赖，也可将同版可执行文件的绝对路径作为第一个参数。

```powershell
node packages/cli/scripts/build-web-panel.mjs --force
$panel = (Resolve-Path packages/cli/src/assets/web-panel).Path
Push-Location packages/web-panel
try {
  node scripts/test-chat-tool-events.mjs $panel
  node node_modules/vitest/vitest.mjs run --pool=threads --maxWorkers=2 --silent=passed-only --reporter=default
} finally {
  Pop-Location
}
node desktop-app-vue/tests/ipc/coding-agent-tool-events/run.mjs
Push-Location packages/jetbrains-plugin
try {
  .\gradlew.bat --offline --no-configuration-cache test --tests com.chainlesschain.ide.DiffApplyGuardTest --tests com.chainlesschain.ide.MultiDiffTest --tests com.chainlesschain.ide.SlashCommandsTest --console plain
} finally {
  Pop-Location
}
```

IntelliJ 图形回归需要先启动带 Remote Robot、模拟 CLI 和临时 `hello.txt` 项目的测试工作台。在 `packages/jetbrains-plugin` 下运行 `uiSmokeTest`，选择 `com.chainlesschain.ide.uitest.ReviewNativeJourneyTest`，指定 `-Dui.diff.enabled=true`、该工作台的 `-Dui.robot.url` 和与 `CC_UI_FIXTURE_TRACE` 一致的 `-Dui.steering.trace`。普通 Gradle 单测不会自动执行这三项。

### 预检、模型与清单

```powershell
node --test packages/cli/test-node/verify01-local-preflight.node-test.mjs packages/cli/test-node/verify01-cli-ide-improvements.node-test.mjs packages/cli/test-node/verify01-failure-diagnostics.node-test.mjs packages/cli/test-node/verify01-native-task-checker.node-test.mjs packages/cli/test-node/verify01-prerelease-package-set.node-test.mjs packages/cli/test-node/verify01-native-verified-repair.node-test.mjs packages/cli/test-node/verify01-lk-followup.node-test.mjs packages/cli/test-node/verify01-project-revision.node-test.mjs packages/cli/test-node/verify01-native-round-matrix.node-test.mjs packages/cli/test-node/verify01-native-provider-profile.node-test.mjs
npm --prefix packages/cli run test -- __tests__/unit/native-delivery-preflight-mailbox.test.js --pool=threads
node packages/cli/scripts/verify01-local-preflight-smoke.mjs sha256:0e910f435308c36ea60b4cfd7b80208044d77a074d16b768a81901ce938a62dc
node docs/research/cli-ide/evidence/codex-claude-20261220/same-draft.mjs
npm --prefix packages/cli run test -- __tests__/unit/model-capabilities.test.js __tests__/unit/llm-pricing.test.js __tests__/unit/model-catalog-review.test.js __tests__/unit/model-release-contract.test.js __tests__/unit/model-terra-contract.test.js __tests__/unit/model-service-tier.test.js __tests__/unit/model-october-contract.test.js __tests__/unit/llm-connection-config.test.js __tests__/unit/llm-capabilities.test.js __tests__/unit/haiku-55-contract.test.js src/lib/__tests__/model-deprecation.test.js --pool=threads --maxWorkers=2
npm --prefix packages/web-panel run test -- __tests__/unit/lk-configuration.test.js --pool=threads --maxWorkers=1
node --test packages/cli/test-node/model-catalog-review-evidence.node-test.mjs
node --test packages/cli/test-node/budget-egress-inventory.node-test.mjs
npm --prefix packages/cli run docs:spawn-inventory:check
```

同稿脚本默认读取 `.tmp/verify01-errata21-*`，也可传入这些解压目录的上级路径。原稿未纳入版本库，缺少交付物时会列入 `missingDelivery`。复核本次统计需要相同的本地归档。脚本不下载文件，也不修改历史回执。
