# 设计文档

<!-- current-public-release -->

从 [CLI 运行时](./cli-runtime-current.md) 进入会话、审阅与权限设计。浏览器入口见 [Web 管理界面](./modules/73_Web管理界面.md)，并行调用和断线恢复见 [Web 管理面板](./modules/75_Web管理面板.md)。下方版本号对应各次发行时的核对结果。

## 2026-11-19 历史发行、LK 与源码核对

公开组合为 **CLI 0.166.156 / Open VSX 0.37.192 / JetBrains 0.4.207**，两款 IDE 均推荐 CLI **0.166.156**。不可变发行源码为 `a8cae89288d3a6119b152e04b750e10d726a5c5f`；本次文档核对基线为 `8c937cbe9bc4b82f87479c124375401fa2fb3a72`，其提交标题 `1.5.6` 不改变 npm 实际版本。LK 目录快照为 **202 项 / 86 项对话模型**，旧别名按原模型规范化，主备渠道凭证恢复与账户查询沿用独立边界。动态价格和账单以算力计量，账单不返回 Token 数；目录不证明账户权限或真实请求成功。PC/mobile 最后已核验的历史客户端为 **v5.0.3.145**，当前下载源暂不可用；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。[本轮设计与公开证据](./release-runtime-update-2026-11-19-156.md)。

以下带日期的发行状态保留各自历史范围。

## 2026-11-15 历史发行与 LK 渠道

CLI **0.166.150**、Open VSX **0.37.189** 与 JetBrains **0.4.204** 均已公开核验，两款 IDE 推荐 CLI .150；准确发行源码为 `b2af25c65d34f1ee34cdddf308b5a8e57bb4f198`。LK 主备地址共用 Key，各渠道凭证切回可恢复（含火山）；197 项目录仅 83 项对话模型进入按协议筛选的聊天选择器。动态价格、余额、Key 额度与真实 API 账单使用平台算力，账单没有 Token 数。PC/mobile 公开安装包仍为 **v5.0.3.145**；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。[本轮设计与发行边界](./release-runtime-update-2026-11-15-150.md)。

## 2026-11-09 历史发行与主线核对

公开组合 **CLI 0.166.145 / Session Core 0.3.27 / Open VSX 0.37.181 / JetBrains 0.4.198**，两款 IDE 推荐 CLI .145。Open VSX 下载突破 **7 万+**（项目方确认）。PC/mobile 仍为 **v5.0.3.145**；源码产品 .146 与 VS Code .182 不作为已发布下载推荐。

主线 `c34a664f42` 完善模型实际输入诊断、REPL 恢复、MCP Tasks、Memory、宿主故障定位和持久计费窗口。它们按各自源码及证据范围判断，不全部归入公开 .145。CLI .145 已含 `goal transfer-to-project`；原生导入需匹配新桌面并显式确认。发行源 CLI CI **75 成功、1 跳过** / Strict Sandbox **6 成功**；文档更新不新增模型任务验收。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留，历史 **2/4** 等成绩不合并为当前版本成绩。

[本轮设计](./release-runtime-update-2026-11-09.md)

以下为历史核对记录。

## 2026-11-07 未发行源码进展

未发行源码进展：PR #539 新增 CLI 目标显式移交到原生个人项目、原字节备份/冻结及签名作废回执恢复。新目标保持暂停，不继承旧权限；需匹配分支的 CLI、Session Core 和桌面构建，公开 .143/.145 尚不包含。 [移交与签名回退设计](./cli-goal-transfer-source-2026-11-07.md)。

## 已公开版本与历史记录

> 历史核对（2026-11-06）：CLI **0.166.143**、Session Core **0.3.26**、Open VSX **0.37.179**、JetBrains **0.4.196** 已公开核验，两个 IDE 推荐 CLI .143。新增本地算力配置、端点凭据隔离、创建请求文件和独立 v6 待审授权；原生创建与逐次授权模型草稿需匹配的新桌面构建。客户端 **v5.0.3.145** 从较早源码独立发行，不能据此覆盖本批新原生功能。

- [本轮设计：CLI .143 本地算力与受控创建草稿](./release-runtime-update-2026-11-06-143.md)。后文带日期段落保留历史范围。

> 2026-11-02 核对：CLI **0.166.138** / Agent SDK **0.2.17** 已公开；Open VSX **0.37.174** 正式发布与公开 VSIX 核验通过，JetBrains **0.4.191** 商店已批准上架，公开包负载核验待完成，两个新 IDE 推荐 CLI .138。发行源 `e42ea07b6d` 的三系统 CLI CI / Strict Sandbox、OIDC 与公共包核验通过。公开 .138 四项复验 **2/4**，verify-08、verify-36 因作者阶段 20/20 轮耗尽仍失败；前轮 .137 **0/5**、历史累计 **41/45** 各自保留。主分支 `2e97ce3d79` 的独立 WebSocket 模型策略修复尚未发布。PC / mobile **v5.0.3.143** 独立，**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。

- 历史核对：[CLI .138 源码交付、任务保留与公开包复验](./release-runtime-update-2026-11-02-138.md)。

> 2026-10-30 历史公开：CLI **0.166.132** / Kernel **0.1.11** / Open VSX **0.37.170** / JetBrains **0.4.187** 已公开核验，发行源码 `772fcdbda85bcf91df95bfced5b476dcf4c74614`。本版增加响应终态完整性和当前真实任务保护；abbe 本机实际运行 **456+10**，后续仅修测试夹具，原 24 个运行时组件字节一致；最终源码的完整云端门禁见发行回执。自动 **34/45** 与辅助 **3 项**分别记账，原 broker 403、Memory 冷 SLO 与历史未决边界保留。PC / mobile **v5.0.3.143** 独立，Microsoft 暂缓。

- 10 月 30 日历史核对：[CLI .132 终态与当前任务保护](./release-runtime-update-2026-10-30-132.md)。

> 2026-10-29 历史公开：公开 CLI **0.166.131** / Kernel **0.1.11** / Open VSX **0.37.169** / JetBrains **0.4.186** 已核验，发行源码绑定 `c9d0bab231850697df38f2d476c2dd974cbcb6c0`，两个 IDE 推荐 `.131`；PC / mobile 保持独立 **v5.0.3.143**。准确提交完整发行门禁与公共制品回读已完成；真实任务仍为 **34/45（普通 27/36、首次安装 7/9）**，剩余 **11** 项，`.131` 续测计划已提交但尚未派发。Microsoft 暂缓，`NOT_PAID_READY / NOT_ADMITTED / HOLD` 保留。

- 10 月 29 日历史核对：[CLI .131 / Kernel .11 / 配对 IDE：独立验收、Memory 与运行时生命周期](./release-runtime-update-2026-10-29-131.md)。
- [CLI Runtime 当前架构与实现](./cli-runtime-current.md)。

> 2026-10-27 历史公开：CLI **0.166.127**、Open VSX **0.37.165**、JetBrains **0.4.182**，两个 IDE 推荐 `.127`；移动与 PC 产品 **v5.0.3.142** 已公开，22 个资产通过回读。自进化改为可选开启，新安装与旧自动本地部署默认关闭。跨版本累计 **32/45**、**13** 项未完成，本轮未新增模型任务验收；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。 详见[本轮设计](./release-runtime-update-2026-10-27.md)与[开关配置](https://docs.chainlesschain.com/chainlesschain/self-evolution-configuration.html)。下方较早日期内容保留历史范围。

- 10 月 27 日历史核对：[CLI .127 / Open VSX .165 / JetBrains .182：可选自进化与完整恢复摘要](./release-runtime-update-2026-10-27.md)。

- 10 月 23 日历史核对：[CLI .117 / Open VSX .159 / JetBrains .176：Evolution 输入、图片预算与工具轮次恢复](./release-runtime-update-2026-10-23.md)。

- 10 月 18 日历史核对：[CLI .106 / Open VSX .151 / JetBrains .167、目标草稿互通与存储边界](./release-runtime-update-2026-10-18.md)。

- 10 月 17 日历史核对：[CLI .104 / Open VSX .149 / JetBrains .166、会话预算恢复](./release-runtime-update-2026-10-17.md)。

- 10 月 16 日历史核对：[CLI .103 / Open VSX .148 / JetBrains .165、预算边界与草稿容量](./release-runtime-update-2026-10-16.md)。

- 10 月 10 日历史核对：[CLI .96 / SDK .14 / 配对 IDE 与 Windows 取证](./release-runtime-update-2026-10-10.md)。

- 10 月 8 日历史核对：[CLI .93 / 产品 .140 与 Windows 验证增量](./release-runtime-update-2026-10-08-latest.md)。

- 10 月 8 日组织治理增量：[组织目标、授权记忆与运行时保护（2026-10-08）](governance-runtime-update-2026-10-08.md)。
- 2026-10-07 历史增量：[持久项目目标、受控动作与 RRSI（2026-10-07）](project-goals-rrsi-update-2026-10-07.md)。

> 2026-10-06 历史核对：npm CLI **0.166.90** 与 Open VSX **0.37.135** 已公开，发行标签绑定 `28cff6adc8`，Open VSX 推荐 CLI `0.166.90`。Session Core **0.3.15**、Agent SDK **0.2.13**、PDH **0.4.63** 已先于 CLI 经 OIDC 发布并下载核验。JetBrains **0.4.153** 也已批准公开上架（`approve/listed=true`、`hidden=false`），推荐 CLI `0.166.90`，发行标签同样绑定 `28cff6adc8`，标签发布工作流成功。文档核对源码为 `main@2b4de8bcd7`；桌面与移动端产品包保持独立 **v5.0.3.138**，新增桌面任务工作区须运行本轮源码，不能从 npm/IDE 发布推断已进入该安装包。 投影恢复、任务动作与风险规则见[最新设计](data-actions-update-2026-10-06.md)。较早带日期段落保留其历史范围。

## 当前重点

- [2026-10-06 数据投影恢复、项目受控动作和风险检查](./data-actions-update-2026-10-06.md)：PDH 耐久回执、consumer 保留、原生确认、离线边界和企业能力状态。

- CLI Agent Runtime、Cowork Runtime、Web Panel、Hooks、Workflow 等主线设计仍以 `docs/design/modules/` 为准。
- P2-14 已按限定范围完成：Process Broker 为其管理的声明 workspace writer 提供持久 checkpoint、分层 coverage 与 fenced rollback/recovery；外部副作用不在回滚承诺内。
- P2-16 已完成本地 Agent Team v6 authority、分布式 queue v1、预算/lease/wall fencing、两阶段 worktree 清理、交互式裁决与三平台长期 soak；10k task / 64 worker 是单进程规模验证，长期 soak 使用 2 个真实 OS worker。
- Agent Platform `0.166.5` 首次公开 Schema 生成事件；`0.166.7` 完成 Graph authoritative entry cutover；`0.166.14` 公开 Context/Memory、Hooks v2 与 P0 执行安全；`0.166.24` 公开受治理 Evolution Workbench、Skill Retrieval 与知识冲突审核/合并；`0.166.30` 增加原子模型连接与页面化工作台；`0.166.34` 增加有界网页快照与长文本检索；`0.166.70` 新增默认关闭的 Jev 类型化 Skill 决策试点，`0.166.71` 扩展为可选 TypeSafe、Laya 或通用 System One 提供方，仍仅限耐久、单 prompt、headless CLI。
- 单一协议 Schema 与多语言 codegen 已提升为独立模块 107：canonical JSON Schema 同源生成 TS/Python/Kotlin/Swift 与 VS Code/Desktop vendor；跨端 causal conformance 固定并行工具交错、审批 binding 与终态投影，未知未来事件仍由 transport 无损透传。
- 上下文构建、压缩与记忆生命周期已提升为独立模块 108：先冻结 ContextItem、MemoryRecord、compaction rollout 和删除 receipt，再以无副作用 shadow 推进 CLI、Desktop、IDE 的单一 writer 切换；当前仍是提案，不冒充 authoritative cutover 已完成。
- 前序精确发布 SHA `2f5b0f263a` 的 Protocol、Python SDK、CLI CI、Strict Sandbox、IDE、Android、iOS、Desktop、E2E、Full/Code Quality 与 1,800 秒 App Server overload/RSS soak 均通过；Protocol `0.1.5`、TS/Python SDK `0.2.4`、CLI `0.166.5` 和 Open VSX `0.37.70` 已完成公网回读。该长期 soak 继续作为前序证据，不归因到 `0.166.7@19834a1845`。
- Desktop 与 VS Code 已接入默认关闭、仅暴露固定 Thread/Turn 方法的 `AppServerPilotClient`；审批 UI 未接入前保持 canonical decline，Desktop 子进程继续经过 Process Broker。
- App Server 新增实验 WebSocket：固定 `/app-server` 与 `chainlesschain.app-server.experimental.v1` 子协议，所有绑定要求至少 32 字节 token，非 loopback 还要求显式远程授权与 TLS；连接、payload、请求、输出、buffer 和清理时间全部有界。
- 公开 CLI `0.166.86@8458a0a502`、Open VSX `0.37.131` 和 JetBrains `0.4.149` 已完成发行门及公开版本回读；两端推荐 CLI `0.166.86`。Session Core `0.3.14`、Context/Memory Kernel `0.1.6`、PDH `0.4.62`、SDK TS/Python `0.2.12/0.2.9` 与 Protocol `0.1.12` 保持独立版本。
- Desktop 源码继续提供只读 Graph Run Debugger、外部 Skill Ed25519/摘要/隔离 Worker、内置 Handler 能力目录与网络/文件/环境/进程/凭据 Broker；同一 exact SHA 新增 macOS entitlement/notarization 钩子、签名安装/启动探针与 Desktop Skill qualification producer。这些是 Desktop/native 源码和资格证据，不是 npm CLI 包字节，也不自动证明公共 native 分发完成。
- 早期 `233e1bdc` source-only 演化快照已由 `0.166.24` 中的持久 composition、Workbench、digest-bound Retrieval、知识 merge authority、向量隔离 worker 与 trust ledger 取代。仓库闭环仍不等于目标环境已部署 KMS/PKI/witness/grader 或允许客户端绕过治理。
- Record & Replay 真实 Playwright driver 只执行审阅过的 `observe/click/type/select/assert`，拒绝 filesystem、HTTP(S)、WebSocket 与环境漂移，receipt 不保留 selector、输入值、页面正文、URL 或截图本体；Codex App Server adapter 只允许显式验证过的上游 patch，未知版本在 turn admission 前回退稳定 JSONL 路径。
- PDH `0.4.59` 将 `better-sqlite3-multiple-ciphers` 降为可选依赖；无 Python/编译器/原生预构建时 npm 可跳过 native addon，CLI 继续使用内置 `sql.js` WASM。该降级只解决首次安装可移植性，不扩大 native SQLite 能力声明。
- Agenda、Routine、Cowork、Automation 与 Loop 继续共用 revision-bound permission/budget authority；三系统 72 小时 scheduler campaign、keeper formal aggregate、macOS 受保护 helper 和签名 native 分发仍未关闭。
- Checkpoint 的直接恢复与 timeline restore 共用 hash-chained CAS saga，并新增 `cc checkpoint recovery list|show|abort|resume|rollback|release`。恢复动作绑定 workspace prestate、owner/owner absence、seq/head fence 与持久 Git/copy engine；它仍只是文件恢复闭包，不是通用多资源事务。
- 公开 Open VSX `0.37.130@84f204db94` 推荐 CLI `0.166.85`；JetBrains `0.4.146@d93c9c9766` 仍推荐 `0.166.84`。当时的源码候选 `0.37.131` / `0.4.149` 待独立发布门；决策凭据、路由及执行权限留在 CLI。Microsoft Marketplace 未发行。
- Managed Agents 对标已新增独立模块 `91_Managed_Agents对标计划.md`，底层能力沉到共享包 `@chainlesschain/session-core`。
- `session-core` 当前已覆盖 SessionHandle、TraceStore、SessionManager、IdleParker、AgentGroup、SharedTaskList、MemoryStore、MemoryConsolidator、ApprovalGate、BetaFlags、StreamRouter、file-adapters。
- CLI 已接入 `memory recall/store`、`session policy`、`config beta list|enable|disable`；Desktop 仍处于 shim + 后续收口阶段。

## 最新文档对齐

### `modules/114-jev-decision-layer-design.md`

- 固定 `off / shadow / suggest` 的 CLI 契约、候选摘要绑定、TypeSafe provider、预算/取消/用量结算和失败闭合语义。
- 明确只在耐久、单 prompt、headless CLI 中启用；`shadow` 不改变 Agent 可见路由，`suggest` 只附加建议且不执行 Skill。
- 记录当前没有真实 TypeSafe 凭据或模型效果结论，并冻结从 shadow 进入受控 suggest 所需的召回、误建议、端到端、延迟与费用门槛。
- 明确 VS Code/JetBrains 不保存凭据、不获得路由或执行 authority；IDE 配套发行不等于 IDE 对话直接支持 Jev。

### `cli-runtime-current.md`

- 历史基线：Agent Platform CLI `0.166.38@de8ec4e5c8`；Open VSX `0.37.92`、JetBrains Marketplace `0.4.119`、TS/Python SDK `0.2.9/0.2.8`、Session Core `0.3.12` 与 Protocol `0.1.9` 已分别按公共回读记录。
- 新增 CLI/Hub 模型入口固定、Desktop Personal Data Hub resolver/Skill 与 Web Shell 的主进程 opaque authority 接线、后台 worker 入口审计、provider stream 终态校验、治理失败传播、256 条 witness 分段与 IDE 模型配置脱敏 readback 的设计边界。
- 新增 durable Graph review/recovery、UI replay、Codex compatibility、签名 Desktop Skill qualification 与候选/公开制品边界核对。
- 补充类型化 secret 配置、MCP `ws/wss` 与恢复裁决、canonical session/budget、受控 Skill 子 Agent、checkpoint restore saga 与保守 recovery CLI。
- 明确 `CHAINLESSCHAIN_HOME` 是完整运行目录覆盖值，测试夹具不得写入真实 home。
- 补充 process-execution-broker 的非秘密会话标识 allowlist 与默认凭据过滤边界。
- 明确 production `run_skill` 不 import `handler.js`，隔离 Skill 只获得三个只读文件工具；历史 `shell-exec` metadata 不产生 process authority，无消费方的 `skill-process-broker` façade 已删除。
- 记录 CLI-Anything/CLI Pack legacy handler 仍可生成但不会由 production `run_skill` 执行；未来恢复前必须重新满足可执行身份、完整进程树、宿主 dispose 与三平台门禁。
- 记录异步 hook 的 POSIX 进程组 / Windows `taskkill` + 后代快照 fallback 设计。
- 记录 unit / integration / E2E 三平台分层门禁、P2-14/P2-16 专项门、打包/启动校验，以及 `0.166.5@2f5b0f263a` 的 exact-SHA、不可变制品、provenance、App Server 1,800 秒 overload/RSS soak 与 registry 回读边界。

### `modules/103_Agent_SDK平台化方案.md`

- 从早期 stream-json SDK 方案升级为 Agent Platform 总体设计，覆盖 canonical Schema、多语言 codegen、CC App Server 与 Graph Kernel。
- 记录 `cc serve --app-server`、`cc team graph inspect|diff|eval`、有界队列、rollout/fork、Effect/reconcile 与 HumanTask 安全不变量。
- 明确公开 CLI/SDK/Protocol 与后续源码候选、产品入口迁移、真实 provider 旅程和长期 soak 的证据边界。

### `modules/107_单一协议Schema与自动代码生成.md`

- 独立定义 canonical Schema 所有权、wire/package/consumer 三层版本身份与生成物矩阵。
- 记录 additive/breaking change 规则、v1 baseline、共享 fixtures、跨语言 conformance、三平台 CI 和 npm 发布闭环。
- 明确 `cc codegen` 是用户代码生成 Agent，不是协议 codegen；37 类 discriminator 与 payload union、跨端 causal conformance 已完成，未知事件仍须无损透传；全部产品 authoritative adapter 切换仍不得写成已完成。

### `modules/104_CC_App_Server设计.md`

- 单独记录 stdio JSON-RPC、Thread/Turn/Item/Approval 状态机、有界请求/输出队列、hash-chain rollout、fork 与物理中断结算。
- 明确 App Server 是产品集成入口，不复制 Agent Kernel 或 Graph Kernel 的状态机；stdio 是稳定默认入口，带强制 token、loopback/远程 TLS 边界和全链路容量上限的 WebSocket 仍标 experimental。

### `modules/105_Graph_Kernel设计.md`

- 单独记录 GraphDefinition 编译、GraphRun、Task/Attempt、lease/fence、Message、Effect、Handoff、HumanTask、trace/diff/eval 与 adapter cutover。
- 明确 GraphRun 只是 identity/authority/budget/revision envelope；Task Graph 是控制面，Agent Tree 是动态执行拓扑，Artifact/Trace Graph 是只读证据投影，三者不能互相代替。
- 记录 `0.166.7` 已完成 CLI graph、Team、distributed-team、Cowork、Scheduler 与 App Server entry 的 authoritative writer 迁移，同时保持 Desktop/Browser/IDE 独立验收。
- 记录 `0.166.24` 的 canonical Graph ingress、Workbench、Retrieval 与 governed knowledge 接线缝及 fresh-main 外部证据边界；宿主 factory 存在不等于目标部署已注入真实 authority。

### `modules/109_Desktop_Cowork_Skill_Execution_Security.md`

- 定义 bundled / external / prompt-only 三类 Skill 信任分层，以及执行前稳定重读、Ed25519、摘要、可信 key 和显式能力清单。
- 记录一次性隔离 Worker、有界 JSONL 协议、宿主 Capability Broker、生成能力目录和 Handler byte-drift 门禁。
- 记录固定域名、动态公网、媒体/模型、loopback 本地服务与网络诊断 Broker 的 SSRF、shell、秘密环境和资源上限不变量。
- 记录 `0.166.24` 的 evidence projector、签名 append-only EvolutionLedger、Workbench/knowledge host、三模式 ingress 和 migration/transition composition，同时明确 Desktop 默认 launcher 与生产 authority 验收仍独立。

### `modules/110-agent-platform-release-boundaries.md`

- 记录 CLI/Protocol/SDK/IDE/Desktop 的 Git、registry 与 Marketplace 身份矩阵，禁止用 tag 或构建成功替代公网回读。
- 设计真实 Playwright UI replay 的能力词汇、网络/文件隔离、content-free receipt 与三平台 aggregate。
- 设计 Codex App Server exact-version admission、独立 JSONL fallback、Graph retirement/HumanTask、Team fairness、审批 CAS 与签名 Desktop 资格边界。
- 分离 `0.166.30@87ddf8b126`、IDE 公共 listing、`main@5db62db246` Desktop ingress 源码与历史 Desktop/native 资格证据，并列出目标环境仍需的 authority、grader 与 fresh-main 外部证据。

### `modules/113-governed-desktop-model-ingress-design.md`

- 定义 Desktop 普通/流式/工具/多模态模型请求共用 `EvolutionRun` 的入口、终态与缓存 receipt 绑定。
- 记录 embedding、reranker、媒体、项目、文档和 legacy RAG 旧直连在网络发送前失败闭合，以及 Volcengine 健康检查不再产生模型调用。
- 记录 trust-epoch witness 验签缓存的撤销语义、千事件实测与仍待处理的 history JSON 线性读写成本。

### `modules/106_Agent_Kernel设计.md`

- 单独记录模型/工具主循环、runtime policy、权限、沙箱、预算、输出背压、中断和有界 cleanup。
- 说明 CLI、SDK、WebSocket 与 App Server 如何复用同一内核，以及 Agent Kernel 与 Graph authority 的结算边界。

### `modules/108_Context_Memory_Kernel设计.md`

- 单独记录上下文预算、压缩状态机、记忆作用域与生命周期、来源/敏感度传播、外置内容引用、删除对账和跨端等价性。
- 明确现有 CLI/Desktop/session-core 多套实现只是迁移输入；共享契约、shadow、canonical writer、legacy fenced/retired 必须分阶段验收。

### `CLAUDE_CODE_CLI_PARITY_OPTIMIZATION_PLAN.md`

- P2-14 保持“限定范围完成”，不把 Process Broker coverage 扩写成宿主机所有写入保证。
- P2-16 保持“完成”，同时区分单进程 10k/64 规模证据和双进程三平台长期 soak。
- 增加实现、正式 release 与原生 validation 的分层证据，避免把 unsigned native 门误写成签名发行闭环。

### `modules/98_IDE桥接对标方案.md`

- 模块原始公开口径记录了 Open VSX VS Code `0.37.92` 与 JetBrains Marketplace `0.4.119` 的历史状态；当前公开版本见本页顶部。Microsoft VS Marketplace 未完成公开回读，不能用 Open VSX 状态替代。
- 记录 Automation Center、CLI-owned Sessions Workbench、可恢复交付、canonical rewind/branch timeline、VS Code 内联聊天，以及五类 session 的 reply/artifact/PR/重启恢复真实宿主 journey；这些能力已进入公开稳定版。
- 初版 Phase 0–7、`0.2.x` / `0.1.0` 和当时的 Marketplace 待审状态继续保留为历史首发记录，不再冒充当前版本。

### `modules/91_Managed_Agents对标计划.md`

- 状态更新为 `Phase A-F 已落地`
- `session-core` 测试数更新为 `293/293`
- CLI 接入状态更新为：
  - `memory recall/store` 已落地并持久化到 `memory-store.json`
  - `config beta list|enable|disable` 已落地并持久化到 `beta-flags.json`
  - `session policy` 已落地并持久化到 `approval-policies.json`
- 后续工作明确收敛到：
  - Phase G: CLI 主运行路径收口
  - Phase H: Desktop 主进程 / IPC 收口

### 相关增量模块

- `modules/85_Hermes_Agent对标实施方案.md`
- `modules/86_Web_Cowork日常任务协作系统.md`
- `modules/88_OpenAgents对标补齐方案.md`
- `modules/91_Managed_Agents对标计划.md`

这些模块共同构成当前 Agent Runtime 对标与收口主线。

## 推荐阅读路径

### Agent Runtime / 对标主线

1. `modules/103_Agent_SDK平台化方案.md`
2. `modules/107_单一协议Schema与自动代码生成.md`
3. `modules/104_CC_App_Server设计.md`
4. `modules/106_Agent_Kernel设计.md`
5. `modules/108_Context_Memory_Kernel设计.md`
6. `modules/105_Graph_Kernel设计.md`
7. `modules/109_Desktop_Cowork_Skill_Execution_Security.md`
8. `modules/114-jev-decision-layer-design.md`
9. `modules/78_CLI_Agent_Runtime重构实施计划.md`
10. `modules/82_CLI_Runtime收口路线图.md`
11. `modules/85_Hermes_Agent对标实施方案.md`
12. `modules/88_OpenAgents对标补齐方案.md`
13. `modules/91_Managed_Agents对标计划.md`

### Desktop / Web / 协议联动

- `modules/69_WebSocket服务器接口.md`
- `modules/73_Web管理界面.md`
- `modules/75_Web管理面板.md`
- `modules/77_Agent架构优化系统.md`
- `modules/79_Coding_Agent系统.md`

## 当前验证摘要

近期与本目录直接相关的新增验证包括：

- CLI `0.166.5@2f5b0f263a` exact-SHA：CLI CI、CLI Strict Sandbox、Agent Protocol、Python SDK、IDE Roadmap、Android、iOS、E2E、Code Quality、IDE Extensions/ARM64、Full Test Suite 与 macOS launcher 的权威门均通过
- App Server 同一候选的 1,800.21 秒 soak：2,427,887 次请求，51,236 次成功、2,376,651 次预期过载、0 次非预期错误、0 个 drain 残留，RSS 增长 0.762%
- Agent SDK `0.2.4` / Agent Protocol `0.1.5`：TypeScript npm、Python PyPI、payload union、跨端 causal fixtures 与公网安装回读通过
- CLI/IDE `19834a1845`：Linux/Windows/macOS CLI CI 与 Strict Sandbox、npm Trusted Publishing/provenance、Open VSX `0.37.72` 与 JetBrains `0.4.103` 公网回读均成功

- `@chainlesschain/session-core`: `293/293`
- CLI unit: `session-core-singletons.test.js` `4/4`
- CLI unit: `cli-context-engineering.test.js` `55/55`
- CLI unit: `command-registration.test.js` `26/26`
- CLI integration: `managed-agents-cli.integration.test.js` `3/3`
- CLI E2E: `managed-agents-commands.test.js` `6/6`

## 文档同步说明

- 共享设计源文件在 `docs/design/`，不要直接修改生成镜像。
- 用户文档站镜像在 `docs-site/docs/design/`，同步脚本为 `docs-site/scripts/sync-design-docs.js`。
- 设计文档站镜像在 `docs-site-design/docs/`，同步脚本为 `docs-site-design/scripts/sync-docs.js`；其自定义 `index.md` 与 `.vitepress/` 不会被覆盖。
- 中文源文件名到两个站点 ASCII 文件名的单一映射位于 `docs/design/_filename-map.json`。
- 新增模块如果需要在文档站展示，必须同时补齐 `_filename-map.json` 与两个站点相应 `.vitepress/config.js` 的导航入口；只运行同步脚本不会自动生成 sidebar。

## 目录说明

- `README.md`: 本目录入口和当前状态说明
- `系统设计_主文档.md`: 总体设计
- `实施总结与附录.md`: 阶段总结与附录
- `modules/`: 各阶段模块设计与实施计划

## 附录：规范章节补全（v5.0.3.108）

> 本文为设计文档。为对齐项目文档标准结构，下列章节以 `见正文` 指引或简述方式补齐若干视角，不重复正文细节。

### 1. 概述

见正文头部。设计文档目录 README：docs/design 设计文档索引。

### 2. 核心特性

设计文档索引 / 导航。

### 3. 系统架构

见正文架构 / 设计章节。

### 4. 系统定位

ChainlessChain 的「设计文档索引」。

### 5. 核心功能

见正文功能 / 设计章节。

### 6. 技术架构

见正文实现 / 技术章节。

### 7. 系统特点

见正文（状态 / 版本 / 特性）。

### 8. 应用场景

见正文应用场景 / 背景。

### 9. 竞品对比

见正文对比 / 借鉴（如有）。

### 10. 配置参考

见正文配置 / 参数章节。

### 11. 性能指标

见正文性能 / 指标章节。

### 12. 测试覆盖

见正文测试 / E2E 章节。

### 13. 安全考虑

见正文安全 / 权限章节。

### 14. 故障排除

见正文故障 / trap / 已知限制章节。

### 15. 关键文件

见正文实现位置 / 关键文件章节。

### 16. 使用示例

见正文使用 / 命令 / API 示例。

### 17. 相关文档

[系统设计主文档](./系统设计_主文档.md)、相关设计文档。
