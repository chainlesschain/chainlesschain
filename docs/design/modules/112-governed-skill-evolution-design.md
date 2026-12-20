# 112 受治理的 Skill 自进化设计

<!-- current-public-release -->

> 2026-11-19 历史核对：CLI **0.166.156**、Open VSX **0.37.192** 和 JetBrains **0.4.207** 已公开，两款 IDE 均推荐 CLI `.156`，发行源码为 `a8cae89288d3a6119b152e04b750e10d726a5c5f`。本次文档按源码 `8c937cbe9bc4b82f87479c124375401fa2fb3a72` 核对，不将相同版本字段当作相同发行 tree。PC/mobile 最后已核验的历史客户端为 **v5.0.3.145**，当前下载源暂不可用；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。[运行时设计与公开证据](../release-runtime-update-2026-11-19-156.md)。

LK 渠道配置、模型目录和只读账户查询属于模型接入层，不新增本模块的 Eval、review、promotion 或 release authority。主备 `api.vv666.ai / api.lk666.ai` 共用 LK 渠道凭证身份，其它端点保持凭证隔离；202 项目录中 86 项对话模型按协议筛选，精确旧别名迁移不跨模型替换。目录继续声明 `runtimeVerified:false / accountVerified:false`，余额、Key 额度、动态价格与 API 账单以算力计量，账单不提供 Token 数，也不自动成为一次运行的计费或效果证据。

重复输出恢复仅维护工具观察与重复计数边界；IDE 动作仍要求当前有效的 `freshPreview`，不能由旧 UI 状态或渠道配置推导执行授权。RRSI 各段局部证明仍按原记录范围读取，不因本次发行或站点部署升级为完整存储图、生产准入、A/B 收益或自动晋升证明。下文带日期的版本与验收记录均保留其历史范围。

> 2026-10-23 历史核对：CLI **0.166.117**、Open VSX **0.37.159** 和 JetBrains **0.4.176** 均已公开，两个 IDE 均推荐 CLI `.117`。Session Core **0.3.22**、Personal Data Hub **0.4.66** 已先行发布。新增代码输入兼容、独立图片预算、完整 JSON 预览和异常退出工具轮次结算；本轮未新增真实模型任务验收，自动晋升继续 **HOLD**。

详见[本轮运行时设计](../release-runtime-update-2026-10-23.md)。文本输入快照 1 MiB、模型可见投影 896 KiB，图片单消息 20 MiB、单请求 40 MiB，视觉 token 预留与实际 usage 分别处理。持久图片消息包须与 JSONL 一起备份。

## 历史架构与发行记录

> **2026-09-28 历史核对**：源码 `main@c2ff6d036e`；公开 CLI `0.166.78@3400318446`、Open VSX `0.37.119@3400318446`、JetBrains `0.4.140@3400318446`。`24f0cb6fb1` 的逐槽签名最终回执与 PM 分母对账已进入公开 CLI 的源码身份，但只核验提交给接口的回执，不构成生产晋升资格；真实 PM 收益、启动覆盖和总成本仍待独立验收。PM 效果证据、Eval 启动准入/cohort 登记及运行时修复见[增量设计](../agent-runtime-update-2026-09-26.md)。下文较早的版本与证据按历史时点阅读。

> 2026-09-20 增量：公开 CLI 已升至 `0.166.68@815fdbc0c4`，Open VSX `0.37.110@5860f1e4a4` 与 JetBrains `0.4.131@5860f1e4a4` 已公开并推荐该 CLI。浏览器观察、导航、标签、历史、键盘与下载均要求显式 action authority；下载字节进入带跨进程锁、认证保留/撤销、崩溃恢复、到期清理与可审计销毁的耐久隔离区。PM runner/reviewer/grader 的证据与恢复快照绑定有界子进程和受治理上下文。Session Core `0.3.13`、Context/Memory Kernel `0.1.5` 与 Personal Data Hub `0.4.62` 已先于 CLI 发布；13 个子包全部通过公共 tarball 字节审计。`readyForExecution:false`、`qualifiesForPromotion:false` 和 automatic promotion `HOLD` 不变。
>
> 2026-09-19 增量：公开 CLI `0.166.65@17509017a2` 将恢复控制结果与真实工具观察分开，允许已知目标的显式有界续读，并阻止合成暂停反向推进重复读取/相同大输出计数；真实重复、无关远端发现、策略拒绝和六次真实无进展仍失败闭合。

> 2026-09-15 增量：公开 CLI 已升至 `0.166.56@d55de4810e`，Open VSX `0.37.103` 与 JetBrains `0.4.124` 均已公开并推荐该 CLI。部署 profile v5 新增明确的 `managed/test` 模式和受约束的测试私钥路径；`init-test` 通过正常验签/原子写入链创建本机 TEST 环境，`replace-test` 以 root-rotation proof 轮换到正式 descriptor/trust root。TEST 身份不获得审核或发布权限，automatic active promotion 继续 `HOLD`。

> 2026-09-13 增量：公开 CLI 为 `0.166.46@b15104ebbe`。普通 Agent 在未配置演进部署时可以聊天；受治理配置一旦生效仍执行认证入口校验，失败不降级。Run/Wiki 证据绑定、候选摘要隔离与最新保留边界见 [Agent 运行时增量设计](../agent-runtime-update-2026-09-13.md)。下方 2026-09-11 状态为历史记录。

> 状态：2026-09-11 核对，公开 npm CLI 为 `0.166.44@0651cbcb7d`；candidate/Eval/evidence/ledger/promotion/release、持久化 `EvolutionRun`、Wiki/Memory、页面化 Evolution Workbench、Skill Retrieval、受治理知识同步及签名部署配置仍保持原有 authority 边界。源码另加入 EvolutionLedger 批量写入、增量前缀重验与 v2 manifest head 持久 CAS；目标环境 authority 和 automatic active promotion 继续保持 HOLD
>
> 适用范围：`packages/cli/src/lib/evolution/`、CLI learning writers、Desktop Skill Creator/Sync/Workbench、App Server、IDE 受治理投影与有界请求
>
> 用户文档：[受治理的 Skill 自进化](https://docs.chainlesschain.com/chainlesschain/governed-skill-evolution.html)

### 2026-09-20 浏览器动作、下载隔离与发布证据

浏览器工具不再把“已连接浏览器”视为所有动作的隐式授权。observation、navigation、tab creation、history traversal、keyboard action 和 download 使用不同 action class；每次副作用在调度前验证 authority、scope、目标和上下文 binding。只读观察不能升级为导航或下载，恢复流程也不能凭旧工具结果重建授权。

下载采用流式写入并先进入 filesystem quarantine。记录绑定来源、字节摘要、创建与到期时间、custody 状态及 retain/revoke 决定。跨进程锁保证同一条目只能由一个恢复、保留、撤销、过期或销毁事务推进；崩溃后只能从已认证状态继续，未完成字节不会进入工作区或作为可信 PM 证据。销毁结果写入审计记录，不能用“文件不存在”替代已完成处置证明。

PM exploration 的 runner、reviewer 和 grader 运行在有界子进程中。它们的输入摘要、预算、egress decision、recovery snapshot、benchmark receipt 和退出状态绑定 governed execution context；父进程只能接受匹配本轮 identity 与 digest 的结果。该隔离提高测试与恢复证据质量，不提供生产 runner、grader、PKI/KMS 或 promotion authority。

发布链按依赖拓扑执行。工作流先构建确定性生成物并审计 13 个子包；源码有变化但版本未递增、公共 tarball 不一致或 provenance/标签/Git tree 无法闭合时，在 CLI publish 前停止。有变化的 Session Core `0.3.13`、Context/Memory Kernel `0.1.5` 与 Personal Data Hub `0.4.62` 完成公共回读后，才发布 `chainlesschain@0.166.68`。发布标签复用 exact-SHA 的完整三平台 CLI CI 与 Strict Sandbox，不重复整套测试，也不接受本地、部分或旧提交结果。

IDE 在 CLI 公共回读之后发布。failed-job rerun 的 ARM64 聚合按矩阵 key 从全部 attempt 选择最新证据，未重跑的成功单元保留早先 attempt；缺格、重复、SHA/架构/版本或 digest 不匹配仍失败关闭。最终 `45557d27dc` 的 11 单元矩阵与聚合全部成功。

### 2026-09-19 循环恢复语义

恢复阶段的读取准入使用窄化条件：目标必须已经由诊断或索引确定，请求必须携带显式 offset，limit 不得超过 80 行。该路径只用于取回完成修改所需的局部证据，不允许重新扫描整文件，也不把未知路径发现包装成目标读取。

`CC_TOOL_RECOVERY_PAUSED` 一类结果属于运行时控制帧，不是文件、命令或远端端点的新观察，因此不写入对应工具的 duplicate/failure counter。暂停在下一次模型请求后失效；顶层 task-progress tracker 仍计算无进展模型尝试，六次真实工具尝试和全局上限仍可终止停滞任务。远端恢复只放行已知目标并继续受更窄的 remote guard 约束，无关 discovery 与 policy rejection 不会借此绕过。

发布证明绑定 `v-npm-0-166-65@17509017a2` 的三平台 CLI CI、Strict Sandbox 和 npm 公共安装回读。IDE 只消费这一 CLI-owned 语义；`0.37.109/0.4.130@063d491dab` 不获得新的执行、审批或 promotion authority。

## 1. 概述（背景与决策）

旧的 learning、Skill Creator、Skill Improver 和 Skill Sync 路径能够生成或修改 Skill 内容，但“产生内容”“持久候选”“通过评测”和“进入 active”之间缺少统一的权威边界。模块 112 将 Skill 变化视为软件发布，而不是普通文件写入：所有自动 writer 先进入 candidate，独立角色生成验证证据，最后由受信 promotion/release 事务决定 active 指针。

核心决策是 fail closed：任何依赖、证据、租户身份、文件身份、状态 revision 或 durable adapter 不完整时，不产生 active mutation，也不返回幻影成功。

## 2. 目标与非目标

### 2.1 目标

- 冻结未登记的 active Skill writer，并建立 candidate-only/diff-only 边界。
- 提供 tenant-scoped immutable candidate/release registry。
- 将执行清单、依赖锁、runtime、权限与目标矩阵规范化并绑定摘要。
- 让 proposer 与 target/grader/safety/verifier 权力分离。
- 提供可验签、可撤销、可回读的 Eval/Artifact/Ledger receipt。
- 使用 lease、CAS、journal 和 recovery 支持原子 promotion、LKG 与 rollback。
- 为 CLI、Desktop、Graph、Evolution Workbench、IDE 受治理投影与有界请求提供共同基础。
- 让跨设备/团队/组织知识在加密传输、RBAC 审批、人工冲突合并、撤销依赖处置和发布恢复中保持同一证据身份。

### 2.2 非目标

- 不把公式化 accuracy 增长或模型自评包装成真实训练/Skill 改善。
- 不在 `0.166.30` 默认启用无人值守 active mutation。
- 不把单机内存 Map、普通目录写入或本地测试结果当作生产 durable authority。
- 不用平均分替代缺失的目标平台 cell，也不用 LLM judge 替代确定性测试。
- 不授予 Desktop、sync peer、candidate evaluator 或 marketplace active-layer 写权限。

## 3. 核心特性

| 能力         | 核心组件                                                         | 设计语义                                                              |
| ------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| Candidate    | `SkillCandidateRegistry`                                         | tenant-scoped、content-addressed、不可变                              |
| Manifest     | `SkillExecutionManifest`                                         | dependency/runtime/permission/matrix 规范绑定                         |
| Eval         | `EvolutionEvalGate`                                              | target/grader/safety/supervisor/verifier 分权                         |
| Matrix       | `SkillTargetMatrixEval`                                          | signed plan、reserve/finalize、all-cell conjunction                   |
| Projection   | `EvolutionEvidenceProjector`                                     | raw 与 model-visible 证据分层                                         |
| Ledger       | `EvolutionLedger`                                                | 签名 append-only、witness、receipt/verify                             |
| Authority    | `SkillMutationAuthority`                                         | operation 与 transition subject 精确绑定                              |
| Promotion    | `SkillPromotionController`                                       | lease、CAS、journal、commit-unknown recovery                          |
| Release      | `SkillReleaseRegistry`                                           | release/active/LKG/rollback 基础                                      |
| Ports        | artifact/ledger ports                                            | durable adapter 的严格写入/回读契约                                   |
| Run ingress  | `AgentEvolutionIngress` / `EvolutionRunLedgerAdapter`            | CLI、Graph、legacy WebSocket 的 pre-model/pre-tool 持久证据           |
| Wiki         | `EvidenceBackedWikiMaintainer` / `WikiMaintainerLedgerAdapter`   | 证据驱动 revision、CAS、幂等恢复和认证触发                            |
| Review       | `SkillPromotionReview` / review ledger adapter                   | 持久 packet、非自动 quorum、content-risk acknowledgement              |
| Workbench    | `EvolutionWorkbenchCliHost` / version control / metrics          | digest-bound 检索、比较、逐项审阅、回滚与冷热指标留存                 |
| Retrieval    | outcome index / vector authority / canonical router              | 只消费已验证 invocation outcome 与独立向量证据，歧义时 abstain        |
| Knowledge    | governed sync / conflict reader / merge executor / trust ledger  | ciphertext-only 同步、人工合并、RBAC/密钥生命周期、撤销依赖与崩溃恢复 |
| Memory       | `StructuredMemory*` adapters                                     | episodic/semantic/procedural/policy 四层权力分离                      |
| Migration    | candidate/release/state migration adapters                       | 计划、journal、故障恢复和 legacy 文件退休                             |
| Composition  | `createAgentEvolutionRuntimeComposition()`                       | 显式注入 KMS/PKI/policy/witness 的 branded 生产根                     |
| Deployment   | signed descriptor / owner-only profile / exact-byte loader       | 验签后持久选择部署宿主；环境变量可覆盖；自动晋升固定为 HOLD           |
| PM execution | budget executor / signed receipts / provider settlement / grader | 预算、四角色签名、真实 usage 结算与独立业务结果回读                   |
| PM recovery  | SQLite seals / transition committer / recovery snapshot store    | 执行前后状态绑定、失败污染、认证链头恢复与恢复介质留存                |

## 4. 系统架构

```text
Sources
 trajectory | manual creator | sync import | improvement | agent/scheduler
      │
      ▼
Candidate-only adapters ── writer inventory / mutation freeze
      │
      ▼
Tenant Candidate Registry ── canonical manifest + artifact digest
      │
      ├──────────────► Independent Target Matrix Eval
      │                 target / grader / safety / verifier
      │
      └──────────────► Evidence Projection / Artifact Ports
                              │
                              ▼
          EvolutionRun / Wiki / Memory / Review artifacts
                              │
                              ▼
                    Tamper-evident Ledger
                              │
                              ▼
                 Mutation Authority Decision
                              │
                              ▼
              Promotion Controller (lease + CAS)
                              │
                              ▼
             Release Registry / Active / LKG / Rollback
```

领域对象通过 canonical digest 关联，调用者传入的自然语言、路径或内存对象身份不是 authority。

## 5. 领域模型与 schema

候选至少绑定 `tenantId`、`skillId`、`candidateDigest`、版本、source/derivation evidence、dependency lock、runtime manifest、permission profile 和 target matrix。Eval receipt 额外绑定 plan、cell、target/grader/safety identity、输入/输出摘要、deadline、撤销与 settlement。

mutation transition subject 对以下元组做规范绑定：

```text
tenant + operation + candidate/rollback target + dependency lock
+ runtime/matrix decision + expected active revision + policy/permission digest
```

任何一个字段变化都必须重新授权和评测，旧 receipt 不能重放。

## 6. 生命周期与状态机

```text
PROPOSED → CANDIDATE → EVALUATING → VALIDATED → PROMOTING → ACTIVE
                │           │                     │           │
                └→ REJECTED ├→ NEEDS_MORE_EVIDENCE├→ ABORTED  └→ ROLLED_BACK
                            └→ REVOKED
```

- Candidate 创建不修改 active。
- Matrix 只有全部必需 cell 完整且通过才可形成 validated decision。
- Promotion 读取 expected active revision 并获取 lease；CAS 失败返回冲突。
- commit 结果未知时进入 recovery，不自动重复副作用。
- Rollback 只接受绑定 release/LKG digest 的授权目标。

上述是既有领域状态的合并视图。`0.166.24` 已实现外层 release-train、持久阶段输出及跨进程恢复；以下是跨域生命周期视图，不能据此推断目标部署已启用每个阶段：

```text
NEEDS_EVIDENCE → CANDIDATE → PRECHECK → EVALUATING → VALIDATED
→ REVIEW_PENDING → SHADOW → CANARY[n] → ACTIVE_PROBATION → STABLE

REJECTED | QUARANTINED | ROLLED_BACK | RECONCILIATION_REQUIRED
```

`RECONCILIATION_REQUIRED` 表示存在已 prepare/commit 但尚未完成持久 settlement 的可恢复事务，不能投影为成功。`ACTIVE_PROBATION` 期间继续保留上一稳定 LKG；只有预注册 soak window 与全部安全/质量/成本门通过后才进入 `STABLE`，并成为后续演化 baseline。Canary 百分比不固定为 `1%`：低流量租户按固定 N 个显式 opt-in subject，高流量租户按 risk-tier policy 使用有统计功效的预注册阶梯。

## 7. Candidate 与租户隔离

registry root 必须位于 tenant namespace，tenant marker 与调用 authority 一致。父目录可以经过已存在的宿主别名规范化，但新建叶节点必须是非 link 的真实目录/文件并绑定文件系统身份。候选内容使用 exclusive create，避免覆盖已有 digest/version。

legacy migration 必须显式执行；不能把旧 active 树直接声明成 candidate root，也不能以相同相对路径跨 tenant 共享 release。

## 8. 独立 Eval 与目标矩阵

Eval Gate 把 target 执行、grader 判定、安全检查、监督终止和 receipt 验证分成最小角色。目标矩阵维度覆盖 model family/version、OS/arch、tool/API、permission profile 与 domain/data version。

matrix plan 必须签名并持久 reserve；每个 cell 返回完整 child receipt，finalize 对有序摘要根、时间线和 attestation 做合取。缺 cell、重复/越权 cell、角色密钥复用、超时、撤销、后验不一致或 settlement 超限均拒绝。

## 9. 证据、账本与持久端口

Raw evidence 与 model-visible projection 分离。Artifact Port 校验 schema、签名、TTL、retention、authority 和 canonical bytes，并要求 adapter 写入后回读与 receipt 相同。Ledger 使用签名 append-only hash chain 和独立 witness；状态转换事件绑定精确 subject，缺失或不一致时失败关闭。

仓库已提供真实文件 Ledger、durable witness、ArtifactPorts、索引/快照、旧 candidate/release/state migration 与重启恢复组合，并由 branded resolver 限制读取边界；它们仍不等于目标环境已经部署跨主机 PKI/KMS/WORM authority。真实部署必须提供独立 trust root、密钥轮换/撤销、ACL、备份恢复、容量门和跨故障域 witness。

## 10. Writer 接线

- `SkillSynthesizer` 需要 LLM、candidate registry、candidate evaluator 与 active roots；候选评测、持久化和 trajectory 标记按顺序执行。
- `SkillImprover` 只写隔离候选或返回 diff-only，审计失败会使操作失败。
- Desktop Skill Creator 的 create/optimize 返回内存 proposal、diff 和 evidence，不写 active。
- Desktop Skill Sync 验证包后调用 host-owned candidate store，并对创建 receipt 与 readback 做 digest/schema 绑定。
- CLI Agent 的 REPL、单轮 headless、stream headless 与 `AgentRuntime` 可通过 branded composition 注入持久 `EvolutionRun` ingress；UserPrompt、tool request/result 与真实终态在继续执行前确认。
- canonical Graph App Server 和 Desktop direct Coding Agent 的 legacy WebSocket 路径提供宿主 factory 接线缝，拒绝客户端替换 ingress。
- Agent completion 与真实 `SchedulerStore` occurrence 可经独立 authority 形成 Wiki maintenance trigger；trigger、revision 与 settlement 通过 Ledger 队列幂等恢复。
- Candidate/Eval/HumanTask 三事件链通过 registry transition adapter 驱动 evaluated + human-reviewed control plane，commit/settlement 响应丢失可恢复。
- `EvolutionWorkbenchCliHost` 只接收 branded source/projection/transition/metrics authority；CLI、Desktop、VS Code 与 JetBrains 只能提交绑定 packet digest 的审阅或回滚请求，不能替换 identity、receipt 或 active writer。
- `cc skill search`、Agent runtime 与 Desktop/IDE Skill Retrieval 共用 canonical router。BM25、可选向量和 verified outcome 的 source、query、模型、索引及结果摘要必须一致；向量 provider/verifier 在独立、无 shell、无继承环境的 worker 中运行。
- 受治理知识同步先持久 local/remote/conflict，再传输 ciphertext-only envelope。并发写进入人工冲突队列；合并绑定当前 baseline/vector clock、人工 receipt 与发布 plan，按 Ledger prepare → 幂等 publish → settlement 恢复响应丢失或进程崩溃。
- reviewer 注册/撤销与 approval receipt 由持久 trust ledger 见证；密钥轮换必须先撤销旧 key，撤销依赖按 rollback/quarantine/reject/tombstone 分项结算且不得重复副作用。
- 旧 Phase 100 simulator 与未注册 IPC 已退役；公式化训练路径只保留 metrics，不再宣称真实训练或 active mutation。
- writer inventory 维护潜在 mutation 点；未知 active writer 应阻断 capability/publish gate。

## 11. 接口与错误语义

基础库返回结构化状态/错误码，调用面必须同时检查异常、状态、receipt 和最终 readback。典型错误包括 unavailable、authority denied、signature invalid、artifact expired、integrity failed、revision conflict、matrix `needs-more-evidence` 与 persistence failed。

API 不允许“日志写失败但 mutation 成功”或“候选未落盘但报告 created”。未知字段、Proxy/getter、非 plain object、超界 payload、路径逃逸和不稳定文件身份均按输入无效处理。

## 12. 配置与部署边界

可信宿主至少要配置：tenant root/marker authority、candidate/release durable adapter、ledger/PKI authority、target/grader/safety callable descriptor、全 run deadline、资源上限、permission/policy digest、active/LKG store 和 kill switch。

`0.166.43` 将部署选择冻结为两个版本化 schema：`chainlesschain.evolution-deployment-descriptor/v1` 描述签名模块，`chainlesschain.evolution-deployment-profile/v1` 只保存启用状态与 descriptor/trust-root 的绝对路径。`configure` 必须先验证严格字段集、单调 revision、命令白名单、Ed25519 签名、trust-root 摘要、模块摘要和 4 MiB 模块上限，随后以 owner-only 临时文件和原子 rename 写入 profile。loader 执行的是已验摘要的精确模块字节，而不是再次按路径 import，避免验签后路径替换窗口。

`0.166.53` 的 profile v5 在上述权威链上增加 `deploymentMode: managed|test` 和 `testPrivateKeyPath`。`init-test` 仅使用 Node 内置 Ed25519 生成 owner-only 的本机测试材料，仍须通过 descriptor schema、模块摘要、trust-root 和签名验证；已有 managed profile 或 `CHAINLESSCHAIN_EVOLUTION_DEPLOYMENT_*` 环境覆盖时必须拒绝。`replace-test` 验证当前测试根/私钥绑定和新的正式 descriptor，用受限 root-rotation proof 保证切换来源，成功后 profile 必须是 `managed + verified`。`0.166.54` 进一步将凭据目录/文件解析为实体路径，阻断 macOS `/var` 与 `/private/var` 别名造成的路径身份漂移。CLI、`cc ui`、VS Code 和 JetBrains 必须持续显示 TEST 标记，不得将测试密钥解释为生产 KMS/PKI、reviewer、publisher、witness 或 grader authority。

环境变量仅选择已认证部署，不赋予调用者 authority；当环境变量与 profile 同时存在时环境变量优先，且 descriptor/trust-root 必须成对提供。损坏或过期的持久 profile 不会启动治理能力，但仍允许 `status`、`configure` 和 `disable` 进入恢复路径。Workbench 与 Knowledge 命令虽已公开注册，缺少可信 host 时仍明确 unavailable，不能回退到测试密钥、内存 authority 或未认证目录。`cc ui` 的配置 topic 只接受 loopback 或 token 保护的控制面，并限制为有界单行路径与布尔开关。

## 13. 性能与容量

Artifact Port 对 canonical artifact、envelope、index entries 和 index bytes 设硬上限；Eval Gate 对 deadline、并发、输出、终止和 settlement 设界。Ledger 已增加私有 O(1) event 索引、有界 `queryMany()`、witness-bound snapshot 与 single-current retention；生产接线仍需按真实账本规模、authority 延迟和故障域执行容量与长时故障注入。

性能资格必须绑定 exact fixture/plan/ledger 与目标机器。Team 10,000-task/64-worker 门证明调度优化，不等同于 evolution promotion SLA。

## 14. 测试策略

测试分为 canonical/schema、candidate/release/promotion、authority、artifact/ledger、Eval Gate、target matrix、writer freeze、三端 ingress、Wiki/Memory、migration/recovery、registry transition、Workbench、Retrieval、governed knowledge 与路径攻击。负向用例覆盖：篡改、缺证、陈旧 revision、跨 tenant、链接/父逃逸、角色混用、receipt 重放、commit unknown、超时/撤销、缺 cell、无效 adapter 回读、进程退出重开、journal 四阶段故障、伪造向量/outcome、陈旧知识 baseline、双裁决和 marketplace candidate fetch。

发布只能引用 exact release SHA 的 Linux/Windows/macOS 工作流；本地或旧 SHA 结果不得代替当前门禁。

## 15. 安全与威胁模型

主要威胁是候选逃逸到 active、跨租户制品混用、有效 receipt 被换用于另一 transition、评测者与提议者串权、软超时后进程继续运行、adapter 幻影持久化、日志重写，以及同步/marketplace 内容绕过候选门。

控制措施包括真实路径/文件身份绑定、strict schema、域隔离摘要、签名与 witness、角色密钥分离、deadline/termination、lease/CAS、readback verification、journal/recovery 和 fail-closed capability projection。

## 16. 可观测性与审计

生产事件应至少公开非敏感的 run/candidate/release/operation/tenant 摘要、状态、cell 计数、deadline、decision、revision 和 error code。原始 trajectory、秘密、PII、grader chain-of-thought 与凭据不得进入普通日志。所有 active mutation 必须可从 release digest 反查 candidate、Eval、approval 与 ledger receipt。

## 17. 限制与后续计划

仓库内已经关闭 canonical `EvolutionRun`、Raw/Wiki/Skill 投影、Wiki Maintainer、单 Skill proposer、四层 Memory、`SkillInvocationReceipt`、有界评分改进循环、持久 human-review authority、旧状态迁移和 registry transition 的主要组合缺口。`0.166.21` 又补齐 Workbench 多端审阅、证据排序 Skill Retrieval，以及 governed knowledge 的持久冲突、认证合并、加密/RBAC、trust ledger、撤销依赖和持久发布恢复。目标矩阵采用全 cell 合取与 Bonferroni family-wise confidence 校正。

仓库已有进程 Eval supervisor、隔离 target、签名子回执、progressive canary traffic worker、外部 watchdog 和持久 Workbench 工厂。仍未关闭的是目标环境真实 grader/runner/kill 权限、生产 KMS/HSM/PKI/身份/policy/witness/scheduler/transition authority 接线、默认 launcher 及实际 IDE 验收、Pilot 运营、两机离线与物理删除传播 E2E、跨主机灾备和生产规模演练。现有 Workbench/Knowledge UI 是受信 host 的有界审阅面，不等于生产 authority 已部署。关闭这些条件前，production auto-promotion 必须保持 HOLD。

## 18. 生产闭环设计与实现进展

### 18.1 Evolution Release Train

增加薄的 `EvolutionReleaseTrain` 编排层，复用而不是替换现有 Maintainer、Proposer、Candidate Registry、Eval、Review、Pilot、Promotion 和 Wiki adapter。每次 run 先持久化签名 `EvolutionPlan`，至少绑定：

```text
tenant + artifact type/id + baseline release + candidate + Wiki revision
+ eval suite/target matrix + risk tier + rollout/metric policy
+ permission/policy digest + root budget + expiry
```

trigger 只能消费认证 `EvolutionRun`/InvocationReceipt：重复 procedure failure、跨来源成功模式或明确用户纠正达到预注册 evidence 门后才可生成候选。provider/MCP transient、sandbox unavailable、permission/policy denial 和数据缺失默认不归因于 Skill。编排器只持有推进状态机的 capability，不获得 grader、human reviewer、active writer 或 KMS 密钥；每一步的完整 receipt 必须由下一步重新解析和认证。

### 18.2 Eval 与可复现 Benchmark

生产 Eval adapter 必须提供 attested descriptor-to-callable loader、固定依赖环境、版本化 regression corpus、hidden holdout、独立 grader/safety/verifier 和 OS 进程或容器级 hard kill。Linux/Windows/macOS cell 绑定真实 model/tool/API/permission/domain fingerprint，缺 cell 或运行环境漂移进入 `needs-more-evidence`，不能用其他 cell 平均分补齐。

外部论文数字与 ChainlessChain 自测使用不同 provenance namespace。正式 benchmark artifact 必须固定 model checkpoint/digest、推理参数和 seed、容器/vLLM/硬件、数据集版本和逐题 split ID、工具/API、prompt、Skill/Wiki、runner 与 Git SHA；保存逐题 trace/result、grader receipt、失败分类、成本和时延。no-skill/skill 至少执行 3 个独立 run，报告均值、95% CI，并在比较优势时使用预注册 paired bootstrap/multiple-comparison policy。官网和 README 只从已签名、不可变、可从零复跑的报告生成数字；否则标记 `external-paper-only / HOLD`。

### 18.3 统计化 Canary 与稳定化

生产 traffic authority 使用服务端稳定 hash 与签名 assignment receipt，客户端不能选择 cohort。Shadow/Canary observation 必须绑定同期 baseline/candidate、subject、model segment、Skill digest、permission/runtime fingerprint 和 outcome grader；质量门使用 paired delta 置信下界或预注册序贯检验，成本、tool-call 数和 p95/p99 latency 使用非劣门。任何 security/permission event 都是硬停止；独立 watchdog 必须能在主宿主失联时触发 kill switch 和 LKG rollback。

promotion 只产生新的 release/outcome evidence，不直接把 Wiki pattern 标成 truth。Maintainer 根据多 trust-domain evidence、样本量和观察窗口决定 `hypothesis → corroborated/actionable`；reject/rollback/revoke 必须沿依赖图使 Wiki、Memory、retrieval index 与 marketplace badge 进入 contradicted/stale/quarantine/revalidation。release、Wiki 和 settlement 任一位置 crash 后，应由新进程按同一 operation digest 幂等收敛。

### 18.4 类型化 EvolvableArtifact

Skill、Prompt、Hook 与 Knowledge 可共享最小制品 envelope：tenant/type/content digest、parent、lineage、dependency lock、runtime/permission manifest、candidate/release、Eval/review/promotion receipt 与 active/LKG；但 admission、evaluator、activation、rollback 和 quorum 按类型注册，不能用统一抽象降低权限门。Hook/脚本属于高风险 executable，额外强制签名、SBOM、沙箱、网络出口策略和双人审批；Knowledge merge 不获得 Skill active writer；Prompt 的输入样本与输出 projection 必须服从脱敏、retention 和 anti-leak policy。

### 18.5 增量交付顺序与门禁

| 顺序 | 执行包                                        | 关闭条件                                                                                                                                           |
| ---- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `EVO-OPT-1` benchmark truth gate              | 外部结果与本项目结果分栏；实验制品可从零复跑，正式文案不能手抄数字                                                                                 |
| 2    | `EVO-OPT-2/3` Release Train + production Eval | 同一 EvolutionPlan 串联全链；跨平台真实 runner、hard kill、PKI 和 regression corpus 通过负测                                                       |
| 3    | `EVO-OPT-4` mandatory Pilot                   | 无 authenticated/durable/statistically-qualified Pilot receipt 不得 active；稳定分桶、渐进 Canary、probation/stable、watchdog 与 rollback 演练通过 |
| 4    | `EVO-OPT-5` Wiki reconciliation               | Active/Stable/reject/rollback/revoke 全部进入证据链，三处强杀后新进程幂等收敛且依赖失效传播正确                                                    |
| 5    | `EVO-OPT-7` deployment composition            | 公共 npm 入口装载真实 branded host；KMS/HSM、PKI/身份/policy、独立 witness、scheduler、traffic、metrics 和灾备通过目标环境验收                     |
| 6    | `EVO-OPT-6` multi-artifact governance         | Prompt/Hook/Knowledge 合同测试证明不能绕过 candidate gate，类型专属安全门和依赖重评测有效                                                          |

统一硬门包括：`100%` active/stable lineage 可回溯、未授权 active writer 与 security/permission violation 为 `0`、paired quality 置信下界通过、成本和 p95/p99 非劣、reconciliation backlog/age 有上限、rollback MTTR 达标，以及 Wiki contradiction/stale/删除传播可观测。详细任务和状态以 [Agent 自进化差距与优化建议](https://github.com/longfa/chainlesschain/blob/main/docs/research/agents/AGENT_SELF_EVOLUTION_GAP_ANALYSIS_2026-09-01.md) §13 为准。在目标部署验收完成前，production auto-promotion 继续 HOLD。

## 18.6 2026-09-06 实现核对：持久治理运行时

本节依据 `0b497ce521..eb7cc93dce` Git 增量核对。CLI 发布为 `0.166.24@9cf9c7bfd7`；VS Code `0.37.84@eb7cc93dce` 与 JetBrains `0.4.111@9a06eb722b` 是独立制品。Desktop 下述入口仅描述当前源码。

| 域               | 已实现行为                                                                                                  | 部署边界                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Release Train    | proposal/candidate 分阶段持久输出、真实域控制器、checkpoint 与跨进程重放；结果可影响下一轮 proposal         | 真实 authority、业务输入和评测环境仍需部署                    |
| Eval / Benchmark | 进程 supervisor、隔离 target、持久子回执，配对 WikiSkill 执行、签名 bundle 与 CLI report                    | 代码和测试不产生生产模型分数                                  |
| Canary           | 统计门、流量 worker、独立 watchdog、跨进程 reservation 与恢复                                               | operator 提供实际 cohort、密钥、deadline 和回滚运营           |
| Typed artifacts  | Skill/Prompt/Hook/Knowledge 依赖重验、持久 transition 与 active 内容恢复；Desktop 只加载受治理 release 字节 | Hook/Skill 隔离与高风险审批仍须完整                           |
| Workbench        | 认证当前 Registry、人工 review/rollback 效果持久化、双实例回读、异步启动工厂                                | 不创建默认 reviewer 或成功回执                                |
| Knowledge / Wiki | 准入 fence、候选 quarantine/reject、真实 Skill 回滚、多级跨 Wiki provenance 与定点 tombstone 联合结算       | 不等于物理删除或两机离线传播验收                              |
| Marketplace      | 实际候选包安装、目标适配与清单校验、状态恢复、只读 Eval 徽章发布；Desktop 同一治理宿主                      | 外部 catalog、PKI、Eval/Pilot/Release 与公网 TLS 仍由部署提供 |

### 持久 Workbench 装配顺序

1. 签名 loader 固定单文件模块字节与 command allowlist；`openEvolutionWorkbenchFileResources` 打开 Artifact、Ledger/witness、ReleaseRegistry，并独立重开校验实例。
2. `createEvolutionWorkbenchControlPorts` 用同账本 audit/nonce ports 组装 mutation authority 和 rollback controller。它仅消费实际 preparation 对应的一次性进程内上下文，克隆 JSON、跨实例或重复请求不能借权。
3. 等待 `createEvolutionWorkbenchRuntime`：验证 Review/rollback 适配器 → 补记已发生审核效果 → 补记已发生回滚效果 → 认证当前完整 Registry → 返回 host。
4. `evolution` 返回 `{ workbenchHost }`；`serve --app-server` 返回 `{ evolutionWorkbenchHost: workbenchHost }`。工厂失败时不通过兼容回退隐藏为 unknown command。

启动 `reconcileCommitted()` 不等于显式 `resume()`：只有已经落账的决策/Registry mutation 可以补 settlement，尚无效果的 preparation 保持 deferred。过期计划不重新取得当前有效性；当前撤销或伪造证据仍拒绝启动。跨两个域的补账不是全或无事务，前域成功后域失败时保留已有 settlement，并阻止宿主开放。

### 撤销和多级 Wiki 来源

Knowledge revocation 绑定已 prepare 的 dependency action、tenant、来源摘要及历史 Wiki checkpoint。跨 Wiki 追踪认证每跳 provenance，而不把当前 head 当成历史证明；对派生 Skill 的回滚、候选 quarantine/reject 与目标 Wiki tombstone 分项执行、独立回读后结算。候选隔离具有独立 disposition 与 receipt，不能等价替换为 reject。准入和真实 Wiki commit 处都检查来源撤销，阻止后续写入或晋升复活旧知识。

Wiki pruning 的计划、授权 checkpoint、维护结果、检索投影和 wiki-only dependency effects 持久恢复。模型入口对正常/辅助模型、fallback chain 与结构化 JSON 使用受验证的持久投影；长文本分段有界且敏感字段脱敏。原始证据删除 tombstone 不证明备份或设备介质已物理擦除。

### 验证与来源

仓库回归覆盖真实文件账本、进程退出/SIGKILL 窗口、双实例恢复、超期人工 preparation、来源撤销、候选包损坏和徽章 HTTP 只读边界。测试中的签名身份、grader 和文件系统适配器明确属于 TEST fixture，不是生产 PKI、实际用户 IDE 或断电演练。

- [Workbench 启动合同](https://github.com/longfa/chainlesschain/blob/main/docs/features/evolution-workbench/EVOLUTION_WORKBENCH_STARTUP.md)
- [审核持久化合同](https://github.com/longfa/chainlesschain/blob/main/docs/features/evolution-workbench/EVOLUTION_WORKBENCH_REVIEW_RUNTIME.md)
- [回滚持久化合同](https://github.com/longfa/chainlesschain/blob/main/docs/features/evolution-workbench/EVOLUTION_WORKBENCH_ROLLBACK_RUNTIME.md)
- [市场候选与徽章合同](https://github.com/longfa/chainlesschain/blob/main/docs/cli/GOVERNED_SKILL_MARKETPLACE_CLI.md)

## 18.7 2026-09-07 源码核对：Desktop 模型入口与 witness 性能

本节只描述 `main@5db62db246`，晚于公共 CLI `0.166.30@87ddf8b126`。Desktop 的 OpenAI、Anthropic、Gemini、Ollama、函数工具循环、response cache 与多模态模型请求现通过 branded host 进入同一个 `EvolutionRun`；用户输入、tool request/result、provider 终态与缓存回放必须保持 tenant、request 和 receipt 绑定。嵌套摘要复用父 Run，不能创建脱离父 lineage 的第二条记录。

已识别的图像/语音/视频、embedding、reranker、项目、文档、planner 和 legacy RAG opaque backend 在没有受治理 bridge 时于网络发送前失败闭合。`CC_AGENT_EVOLUTION_INGRESS_FAILED` 必须越过 cache、关键词降级与 provider fallback 返回调用方，不能被改写为普通服务不可用。Volcengine health check 只检查配置完整性，不再用真实模型调用充当探测。

`EvolutionFileWitness` 新增可选的认证 trust epoch。只有 verifier 在同一次读取前后给出稳定 epoch 才复用逐记录验签；撤销导致 epoch 改变后必须重新验证完整 history，未实现端口或 epoch 异常时保留逐签名校验。1,000-event 演练把验签约从 2,017,022 次降到 1,002 次，但 seed 仍约 1,021 秒，说明完整 history JSON 的 parse/serialize/fsync O(n²) 成本尚未关闭。

详细入口、协议适配、旧路径处置矩阵与生产缺口见[模块 113：Desktop 受治理模型入口](./113-governed-desktop-model-ingress-design.md)。

## 18.8 2026-09-10 发布核对：签名部署配置与多端控制面

`0.166.43@7528bfb81d` 把原先依赖进程环境变量的部署选择补成可审计、可暂停、可恢复的持久配置。CLI 暴露 `cc evolution deployment status/configure/enable/disable`；VS Code `0.37.93`、JetBrains `0.4.120` 与 `cc ui` 只调用同一 CLI-owned 配置接口，不自行验签、不保存治理私钥，也不获得 review、promotion 或 release authority。

```text
CLI / IDE / cc ui
        │ bounded configure/status/toggle
        ▼
deployment-profile/v1 (owner-only, atomic replace)
        │ environment override has precedence
        ▼
descriptor/v1 + Ed25519 trust root
        │ strict schema + signature + trust/module digest
        ▼
authenticated single-file ESM bytes
        │ command allowlist + digest-bound built-in factories
        ▼
deployment-owned branded dependencies
        │
        └── automatic active promotion = HOLD
```

状态投影固定公开 `source`、`effectiveEnabled`、`profileEnabled`、`verified`、路径、revision、module digest、命令白名单、错误与 `autoPromotion: "hold"`。`disable` 只停用持久 profile；显式环境覆盖仍优先，因此运维系统需要先移除环境覆盖才能用本机开关停机。`enable` 不跳过重新验签，配置文件或其引用制品失效后能力继续失败闭合。

发布证据绑定同一 SHA：CLI CI `34476406749`、CLI Strict Sandbox `34476405180`、IDE Extensions `34476405124` 和 npm Trusted Publishing/公共回读 `34479754264` 均成功；npm `0.166.43`、Open VSX `0.37.93` 与 JetBrains Marketplace `0.4.120` 已公开。后续普通 push matrix 曾因 Windows 依赖安装失败产生一次红灯，不改写上述精确 release gate 的成功事实；相关锁竞争测试已继续加固，部署文案不把单次环境故障描述为功能退化。

## 18.9 2026-09-11 源码核对：账本可靠性与 v2 manifest checkpoint

`df93a5aa17` 将账本的容量整改从“只可离线验证的 manifest 链”继续推进到可恢复的 v2 checkpoint 组合，但没有把 v2 静默切换成现有 v1 生产后端。`EvolutionLedger.appendBatch()` 与 `appendDomainEventBatch()` 最多接受 1,024 条事件：先对整批输入执行 schema、重复 ID、artifact、Wiki admission 与签名规划，再开始落盘，避免后续条目校验失败时留下“看似成功”的前缀。每条记录仍经历 segment、anchor、directory durability、witness、HEAD 与重新加载验证；返回的 batch receipt 明确记录 sequence 范围、每条 receipt、最终 head 和 witness digest。

热路径现在可以复用已认证的前缀索引，但不会盲目信任缓存：目录、文件身份、内容摘要和同长度原地篡改均会在读取前重新核验，发现变化即按 `CC_EVOLUTION_LEDGER_CORRUPT` 失败闭合。这个改动改善重复读取与追加的成本边界，不构成 10,000 或 250,000 event 容量门已通过的声明。

v2 manifest backend 新增 `createEvolutionLedgerFileManifestHeadBackend()`。它把 `manifest-head.json` 置于 owner-only 目录，以跨进程文件锁执行 compare-and-set，并在临时文件 fsync、rename、目录 fsync 后重新读取；符号链接、硬链接、超限、文件身份漂移、无效 UTF-8/JSON 与 readback 不一致都会拒绝。backend 继续要求 manifest catalog、head 与 witness checkpoint 三者相互绑定，出现部分提交或 CAS 冲突时要求 reopen/recovery，不能把未知提交当作成功。

该实现仍是本地文件后端与测试组合的一部分：生产 KMS/HSM、独立 witness fault domain、真实事件导入、v1→v2 journaled migration、断电/磁盘写满演练和容量门仍需由部署及后续验收完成。

## 18.10 2026-09-18 发布核对：受治理 PM 探索与恢复

`e9a4ca5836..77572e7355` 把 PM 场景从离线 benchmark/grader 基线推进为可恢复、可审计但默认不可执行的受治理探索组合，并随 npm `chainlesschain@0.166.62` 发布。VS Code `0.37.107` 与 JetBrains `0.4.128` 在独立源码边界 `6edebc8b25` 对齐推荐 CLI；IDE 不接收 PM 探索写权限，也不从 release pairing 推导 production authority。

```text
训练分区 + 冻结 Plan
        │
        ▼
Broad 分支 Journal ── checkpoint ──┐
        │                          │
        └── authenticated merge ──┤
                                   ▼
                         Deep 串行 Journal
                                   │ quiescent snapshot
                                   ▼
local ArtifactPorts → durability authority → Evolution Ledger + witness
        ▲                 │                    │
        └── cache cross-check                  └── verified replay / CAS recovery
```

### 轮次、评分与权限边界

- Plan 只投影训练任务和冻结摘要；validation/test 任务、私有答案、grader identity 与原始分组值不能进入 Actor 工作区。Broad 可跨分支并行但单分支只有一个活动轮次，Deep 全局串行；预算、连续无收益停止与最大轮数不会因切换阶段重置。
- 每轮绑定 execution/grader receipt、输出 Memory 和资源计量。仓库的独立只读 grader 会回读实际导出文件、项目状态和看板成员集合，而不是接受模型自评；当前 PM checkpoint 中的业务 receipt 仍标记 `snapshotAuthenticated:false`，未接入生产签名 grader。
- 只有没有活动轮次的静止点才能导出恢复快照。恢复不直接信任序列化状态，而是从 Plan 重放 Broad checkpoint、merge、Deep checkpoint 与 freeze，再逐项比较摘要。
- 候选 Memory 只在当前 Journal 内推进，不能直接写入四层 Memory、active Skill 或发布 registry。Review、Pilot、Release 和 automatic active promotion 继续为 `HOLD`。

### 持久化、恢复与 Desktop 接线

PM adapter 先发布 canonical artifact，再由独立 durability authority 保留并回读，最后以当前 Ledger HEAD/sequence 做 CAS 追加。`retention:"ledger"` 的记录在 authority 超时、断连或返回无效 receipt 时必须失败闭合；即使本地缓存字节完整也不能降级为成功。witness 前写入失败恢复为空历史，witness 已提交而调用结果未知时则从认证历史恢复，避免把已提交操作重复执行。

签名 Desktop deployment 可以构造真实 PM Ledger adapter，但 loader 会立即收窄为不可枚举、只读 `load` capability。readiness 只报告配置和可回读状态，固定保持 `readyForExecution:false`；renderer、IPC、模型和普通 WebSocket 都拿不到 `commitJournal`、Ledger、artifact authority、密钥或目录。

CLI CI 在精确提交 `77572e7355` 上完成 Linux、Windows、macOS 全矩阵与 PM recovery aggregate。恢复演练覆盖 31 个独立子进程、并发 CAS、强制退出、缓存丢失、synthetic `EROFS`/`ENOSPC` 以及 authority timeout/reset/invalid receipt，并明确保留 `qualifiesForProduction:false`。这些证据验证业务状态机，不验证真实只读挂载、小容量文件系统、远端 authority、设备缓存或物理断电；生产环境必须使用独立 Schema 和目标部署证据重新验收。

同一发布链随后补齐 Windows 恢复临时路径规范化、存活状态锁保护和 ACL 瞬态超时重试上限；npm 发布工作流还会校验复用子包的 provenance 与字节未漂移。上述可靠性修复不会扩大 PM Explorer、Skill promotion 或 Desktop native 安装包的发布范围。

实施证据见[第一批基线](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-first-batch-implementation-2026-09-17.md)、[第二批轮次合同](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-second-batch-implementation-2026-09-17.md)、[第三至第五批持久化与 Desktop 接线](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-fifth-batch-implementation-2026-09-17.md)、[第六至第七批恢复门禁](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-seventh-batch-implementation-2026-09-17.md)和[第八批故障关闭](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-eighth-batch-implementation-2026-09-17.md)。

## 18.11 2026-09-19 发布核对：签名执行证据与 SQLite 恢复链

`fb1dce58f6..fbc828c622` 将 18.10 中“默认不可执行的恢复合同”继续推进为可由签名 Desktop deployment 组装的窄化执行、评分、结算和状态恢复能力；CLI 制品边界为 `f98797e8b5`。这些对象只可由 loader 提供的品牌化 factory 创建，Desktop 捕获用途单一的私有端口，不取得通用 signer、Ledger、ArtifactStore、任意 SQL、数据库字节或 durability authority。

```text
signed execution manifest
  ├─ plan/environment + tool allow-list + hard budgets
  ├─ execution/grader/merge/evaluator public authorities
  ├─ provider settlement + business outcome source digests
  └─ database path + initial pre-run SQLite seal
                │
                ▼
pre-run backup seal → Actor/provider/tool broker → independent grader
                │               │                    │
                │               └─ usage/cost settlement ─┐
                └──────── execution + grader receipts ────┤
                                                         ▼
post-run/failure seal → transition evidence → retain snapshot
                                                         │ exact readback
                                                         ▼
authenticated transition commit → recover chain head on restart
```

### 执行、provider 与评分合同

- `PmExplorationBudgetExecutor` 以 `AbortSignal` 强制墙钟、token、工具次数和工具白名单；capability 在结束后关闭，迟到回调不能继续计费或调用工具。execution、grader、merge、evaluator 使用不同 authority ID 与 Ed25519 公钥，receipt 精确绑定 plan、environment、round、task、Memory、计量和前序摘要。
- Volcengine adapter 只接受内置方舟 endpoint 与受治理 ingress，以供应商返回的 input/output/cache usage 计量和估算费用；脱敏 settlement 先经 ArtifactPorts、外部 retain 与精确字节 resolve，再绑定 execution receipt、evidence bundle 和 PM Ledger。真实网络探针证明本机 TEST deployment 的 endpoint/usage 链可用，不是 operator production qualification 或供应商账单审计。
- 业务 grader 在 Actor 前冻结文件基线，或从品牌化 outcome source 读取项目/看板实际状态。Desktop reader 只执行固定参数化 `SELECT`，并绑定 plan、environment、task allow-list、签名数据库路径摘要和 outcome source digest；Actor 不能提供期望答案、数据库 ID 或任意 SQL。

### SQLite 状态链与失败关闭

- execution manifest v2 签入初始 `preRunSealDigest`。Desktop 使用 `DatabaseManager.backup()` 取得一致 SQLite 视图，seal 绑定规范数据库路径、backup 内容摘要、字节数与捕获方法；不匹配时 Actor、grader、provider 和工具 broker 均不运行。
- 成功 round 在同一串行 lane 内形成 `pre seal → execution/grader receipts → post seal → stateTransitionDigest`，下一轮必须从上一轮 post seal 和 transition digest 继续。失败、回执异常或 post seal 异常会捕获 failure-state seal、生成失败证据并永久 taint 当前 host；未完成认证恢复前，排队及后续 round 都在任何副作用前拒绝。
- 品牌化 transition committer 仅接受固定 success/failure 证据，并要求 `authenticated + durable + readbackVerified` 的绑定确认。commit 结果未知时不追加相互矛盾的失败事件；重启后由同一 committer 的固定 recovery 请求回读最后一个认证链头，恢复成功链的下一个 seal，或从失败链头重建 taint。
- recovery snapshot store 从与 seal 同一次 SQLite backup 取得真实字节。成功迁移保留 post-run snapshot，失败迁移保留 pre-run snapshot；必须先 retain/resolve 快照，再提交绑定 `snapshotAckDigest` 的 transition。反向顺序被禁止，避免产生“链头已提交但无恢复介质”的窗口。

### Readiness、验证与剩余边界

Desktop readiness 新增签名 pre-run seal、未污染 execution host、transition committer、认证 transition recovery 与耐久 database recovery snapshot 检查；配置检查通过也只说明能力可装载，不证明一次真实运行已产生证据。公开投影继续固定：

```text
readyForExecution: false
runtimeVerified: false
authenticated: false
qualifiesForPromotion: false
autoPromotion: hold
```

第 23 批最终定向回归为 Desktop seal/reader/deployment/readiness `65 passed`，CLI PM/snapshot store/loader/签名 TEST fixture `184 passed`；精确 CLI 发布提交的 Linux、Windows、macOS CLI CI 与 Strict Sandbox 均通过。这些测试使用本地或合成 durability authority，不能外推生产 PKI/KMS、远端故障域、父目录 fsync/物理断电、8 GiB 大库内存预算、workspace/外部服务恢复、关闭连接后的原子文件替换、taint 解除或真实 Electron DID/RBAC 工具旅程。

实施证据见[第九批预算与签名回执](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-ninth-batch-implementation-2026-09-18.md)、[第十至十四批 provider 与 settlement](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-fourteenth-batch-implementation-2026-09-18.md)、[第十五批业务 grader](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-fifteenth-batch-implementation-2026-09-18.md)、[第十六至十七批 Desktop 只读结果源](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-seventeenth-batch-implementation-2026-09-18.md)、[第十八至二十批 SQLite seal 与 taint](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-twentieth-batch-implementation-2026-09-18.md)、[第二十一批耐久提交](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-twenty-first-batch-implementation-2026-09-18.md)、[第二十二批链头恢复](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-twenty-second-batch-implementation-2026-09-18.md)和[第二十三批恢复快照](https://github.com/longfa/chainlesschain/blob/main/docs/reports/rsiagent/rsiagent-twenty-third-batch-implementation-2026-09-18.md)。

## 19. 关键文件

- `packages/cli/src/lib/evolution/skill-candidate-registry.js`
- `packages/cli/src/lib/evolution/skill-execution-manifest.js`
- `packages/cli/src/lib/evolution/evolution-eval-gate.js`
- `packages/cli/src/lib/evolution/skill-target-matrix-eval.js`
- `packages/cli/src/lib/evolution/evolution-evidence-projector.js`
- `packages/cli/src/lib/evolution/evolution-ledger.js`
- `packages/cli/src/lib/evolution/evolution-ledger-file-manifest-head-store.js`
- `packages/cli/src/lib/evolution/evolution-ledger-v2-manifest-backend.js`
- `packages/cli/src/lib/evolution/evolution-run-ledger-adapter.js`
- `packages/cli/src/lib/evolution/agent-evolution-ingress.js`
- `packages/cli/src/lib/evolution/agent-evolution-runtime-composition.js`
- `packages/cli/src/lib/evolution/evolution-deployment-config.js`
- `packages/cli/src/lib/evolution/evolution-deployment-profile.js`
- `packages/cli/src/lib/evolution/evolution-deployment-loader.js`
- `packages/cli/src/commands/evolution-deployment.js`
- `packages/cli/src/gateways/ws/evolution-deployment-topic-handlers.js`
- `packages/cli/src/lib/evolution/evidence-backed-wiki-maintainer.js`
- `packages/cli/src/lib/evolution/wiki-maintainer-ledger-adapter.js`
- `packages/cli/src/lib/evolution/structured-memory-agent-control-plane.js`
- `packages/cli/src/lib/evolution/skill-promotion-review-ledger-adapter.js`
- `packages/cli/src/lib/evolution/skill-registry-transition-ledger-adapter.js`
- `packages/cli/src/lib/evolution/evolution-workbench-cli-host.js`
- `packages/cli/src/lib/evolution/evolution-workbench-version-control.js`
- `packages/cli/src/lib/evolution/evolution-workbench-metrics-ledger-adapter.js`
- `packages/cli/src/lib/evolution/governed-knowledge-sync-ledger-adapter.js`
- `packages/cli/src/lib/evolution/governed-knowledge-merge-ledger-executor.js`
- `packages/cli/src/lib/evolution/governed-knowledge-sync-merge-publisher.js`
- `packages/cli/src/lib/evolution/governed-knowledge-trust-ledger.js`
- `packages/cli/src/commands/skill.js`
- `packages/cli/src/lib/skill-retrieval-router.js`
- `packages/cli/src/lib/skill-outcome-authority.js`
- `packages/cli/src/lib/evolution/skill-outcome-index-authority.js`
- `packages/cli/src/lib/skill-vector-authority.js`
- `packages/cli/src/lib/skill-vector-process-authority.js`
- `packages/cli/src/lib/evolution/evolution-artifact-ports.js`
- `packages/cli/src/lib/evolution/evolution-ledger-ports.js`
- `packages/cli/src/lib/evolution/pm-exploration-benchmark.js`
- `packages/cli/src/lib/evolution/pm-exploration-rounds.js`
- `packages/cli/src/lib/evolution/pm-exploration-ledger-adapter.js`
- `packages/cli/src/lib/evolution/pm-result-grader.cjs`
- `packages/cli/scripts/pm-exploration-recovery-drill.mjs`
- `desktop-app-vue/src/main/evolution/desktop-pm-exploration-readiness.js`
- `packages/cli/src/lib/evolution/skill-mutation-authority.js`
- `packages/cli/src/lib/evolution/skill-promotion-controller.js`
- `packages/cli/src/lib/evolution/skill-release-registry.js`

## 20. 相关文档

- [Agent 自进化差距与实施状态](https://github.com/longfa/chainlesschain/blob/main/docs/research/agents/AGENT_SELF_EVOLUTION_GAP_ANALYSIS_2026-09-01.md)
- [模块 65：自进化 AI 系统](./65_自进化AI系统.md)
- [Desktop Cowork Skill 执行安全](./109_Desktop_Cowork_Skill_Execution_Security.md)
- [Agent Platform 发布与证据边界](./110-agent-platform-release-boundaries.md)
- [Record & Replay → Skill](./111-record-replay-skill-design.md)
- [Desktop 受治理模型入口](./113-governed-desktop-model-ingress-design.md)

## 2026-11-13 CLI/IDE 能力状态投影更新

Release commit `146b3fbd438eece981aa14327d9481156683acd4` centralizes deployment status projection in a CLI-owned contract. CLI `evolution deployment status`, the VS Code panel, and the JetBrains action expose the same boundary; IDEs do not duplicate governance logic or receive signing, review, publication, or production authority.

The contract separates code wiring from runtime verification: `sourceWiring` records whether the configuration surface is connected, while `verified` can become true only after deployment and runtime evidence are complete. This release provides source-level wiring evidence only, so runtime evidence remains false.

```json
{
  "automaticPromotion": "hold",
  "productionAuthority": false,
  "runtimeEvidence": false
}
```

The UI state must not be interpreted as a production producer/storage graph, A/B result, business-effect acceptance, or promotion authorization. Any future change requires independent runtime evidence, protected deployment records, and readback verification.

## 2026-11-13 RRSI 历史报告的原始 manifest 目录复核

v2 journal 保存实际 factory backend 的私有关联，observed-text 历史报告沿原组合捕获 catalog/head 目录能力，在 retained history 回读与最终 head 校验前后重新检查。`manifestDirectoryBoundaryDigest` 使用独立摘要域并绑定两个组件角色；`manifestDirectoryBoundaryRechecked` 与 `manifestBoundaryScope` 明确限定为原始 catalog/head 两目录。合法追加和同目录独立重开不改变该目录摘要，目录同字节替换则沿现有错误链 HOLD。

自定义或包装端口不取得原工厂所有权，其报告给出 null 摘要与 false 复核标志，原读写合同继续保留。已有签名、CAS、持久 index/anchor 与 `localCompositionDigest` 不变；这是临时报告新增的局部证明，不是全图原子快照、安装认可、跨进程防回滚或 producer 因果来源证明。完整图、真实 A/B/C 和生产自动晋级仍待闭环。实施与验证范围见 [RRSI 进度第 39 节](https://github.com/chainlesschain/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/agents/rrsi-implementation-progress-2026-10-07.md)。

## 原始 witness 目录进入保留历史（2026-11-14，未发布源码）

source journal 与 v2 manifest 使用不同的 witness，分别沿 file backend 与 manifest witness adapter → v2 backend → journal 的私有所有权关系捕获。能力只来自原 file witness 已拥有的 physical reader，不从公开路径或同名方法重建。结构副本、转发包装和代理不能获得原始所有权；纯品牌探针不执行 getter、回调或 I/O。

保留历史在回读前后及最终 journal verification 前后分别重验两套 witness。临时 snapshot 与签名 anchor history 检查增加 `sourceWitnessDirectoryBoundaryDigest` / `sourceWitnessDirectoryBoundaryRechecked` / `sourceWitnessBoundaryScope`，以及对应的 `manifestWitness*` 三字段。两角色使用不同摘要域。目录复制替换、丢失、别名或精度回退均拒绝，不通过修复或重新认领目录继续验证。

原 witness 已捕获分段 reader 时，scope 为 `original-witness-state-and-segment-directories`；旧单文件 witness 的分段 reader 尚不存在时，只报告 `original-witness-state-directory`，不会为了收集能力创建目录或补获调用者新建的路径。由 witness 自身正常写入首次创建并捕获分段 reader 后，可获得新的两目录能力。自定义 manifest witness 保留原读写合同，但其三字段为 null / false / null。

本批没有修改持久 index、anchor、witness 状态格式、签名、CAS 或 `localCompositionDigest`。目录能力既不读取叶字节，也不认证完整 retention/inventory、独立安装或生产权限。`fullPhysicalStorageGraphVerified=false` 与 `storageGraphDigestVerified=false` 保持；真实 A/B/C、模型任务增益与自动晋升仍未完成。实现与本地验证见 [RRSI 进度第 40 节](https://github.com/chainlesschain/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/agents/rrsi-implementation-progress-2026-10-07.md)。本节不代表已公开 CLI 0.166.149 包含本次未发布改动。

## 本地 retention 副本读取与历史目录复核（2026-11-15，未发布源码）

`createEvolutionFileRetainedSegmentBackend` 为外部 retention authority 的本地副本提供文件适配器。宿主显式提供已有的规范绝对目录、文件系统端口及 `retain` publisher；构造和读取不会创建目录、修复权限、签发证明或安装生产权限。publisher 负责发布 `<segmentRef 的 SHA-256 hex>.json`，内容为 `{bytes: 标准带 padding 的 base64, proof: 原保留证明}`。真正 immutable segment port 继续认证 scope、摘要、保留期限、版本与独立 proof verifier，目录能力不替代这些检查。

适配器复用 physical state reader：捕获原目录完整 BigInt 身份，每次读取以 path/fd 的完整元数据检查稳定窗口，限制编码文件至多 90 MiB、解码 segment 至多 64 MiB，分块读取并探测 EOF，拒绝链接、缺失、读取中变化及非 canonical base64，失败关闭 fd。POSIX 目录必须已有 0700 权限；Windows 沿用底层文件身份规则，没有新增 ACL authority。publisher 前后同样复核原目录。这些顺序检查不构成原子文件系统事务。

原 file backend → immutable segment port → v2 manifest backend → journal 的私有关联，将本地目录能力传入 observed-text retained replay 和最终 head verification 前后的检查。临时历史报告新增 `retainedSegmentDirectoryBoundaryDigest`、`retainedSegmentDirectoryBoundaryRechecked`、`retainedSegmentBoundaryScope`，独立摘要域为 `chainlesschain.rrsi-retained-segment-directory-boundary/v1`。真实本地适配器的 scope 为 `original-local-retained-segment-directory`；既有外部或包装端口维持原行为，三字段为 null / false / null。持久 index、anchor、签名、CAS 和 `localCompositionDigest` 不变。

这只认证原组合中的本地目录与逐次读取窗口，不认证外部 WORM、完整 inventory/storage graph、文件系统端口真实性、安装认可、受保护 pin/高水位或 producer 来源。`fullPhysicalStorageGraphVerified=false`、`storageGraphDigestVerified=false` 与生产自动晋升 HOLD 保持。实现及本地测试范围见 [RRSI 进度第 41 节](https://github.com/chainlesschain/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/agents/rrsi-implementation-progress-2026-10-07.md)。

## Manifest 引用的分段清单（2026-11-15，未发布源码）

`captureEvolutionLedgerV2JournalReferencedSegmentInventory()` 沿原 journal/backend 私有关联读取当前 catalog、head 与 witness，验证完整 manifest 链及每个实际 retained payload/proof 后，生成 `chainlesschain.evolution-ledger-referenced-segment-inventory/v1`。清单固定链作用域、authority/store 描述符和完整 head；各项按 manifest sequence 排列，记录 manifest/content 摘要、segmentRef、storageVersion、序号区间、要求/实际保留期限、proofDigest 与实际解码 payload 字节数。`inventoryDigest` 采用 schema 加 NUL 的独立域，确定性绑定以上内容。旧 verify/readEvents API 的返回格式保持不变。

工厂捕获入口只接受原 backend/journal，不接受调用者提供的清单或替代 head；纯链检查 helper 只验证其显式提供的链，不能据此认领部署当前状态。工厂读取前后比较 coherent checkpoint，末尾重验已捕获的原目录；不调用 checkpoint recovery，也不补写缺失 witness。`recheck()` 重新认证全部引用并比较 inventoryDigest，追加或同 head 下合法更新 proof 都使旧清单失效。检查最多 4096 个 manifest 引用，超限在 resolve 前拒绝；单段读取沿用既有上限，`totalPayloadBytes` 是该次已验证 payload 的实际大小总和，不是整条运行链累计 I/O 上限。

observed-text snapshot 与签名 anchor history 的临时结果增加 `retainedSegmentInventoryDigest`、`retainedSegmentInventoryVerified`、`retainedSegmentInventoryScope`、`retainedSegmentInventoryCount` 与 `retainedSegmentInventoryPayloadBytes`。清单须与 observed history 的 sequence/event head 一致；其复验先于最后一次 journal head 验证。清单 scope 为 `authenticated-manifest-referenced-segments`，不枚举磁盘中的未提交 orphan；`directoryInventoryVerified=false`，完整物理图、安装/路由权威和自动晋升仍未认证。上述顺序复查不是原子多文件快照或任意 ABA 防御。持久 index/anchor、签名、CAS 与 `localCompositionDigest` 均不变，详见 [RRSI 进度第 42 节](https://github.com/chainlesschain/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/agents/rrsi-implementation-progress-2026-10-07.md)。

## Observed 文本的产物依赖清单（2026-11-15，未发布源码）

`captureRrsiObservedTextArtifactInventory()` 只接受原 observed-text index。在完整历史回读中汇总实际认证的 restriction record、文本 manifest、全部间接 chunk，以及关联 preparation 的声明链产物，生成 `chainlesschain.rrsi-observed-artifact-inventory/v1`。按 canonical ref 排序，对共享引用仅计一次大小；同一引用每次实际使用时仍重新认证，不因元数据去重跳过权限检查。摘要绑定 tenant、indexId、真实 journal checkpoint、artifactTenant/audience/purpose 和每项 ref/digest、类型、ledger retention 与 canonical record 字节数。输出不含原始文本、base64 正文或随时间变化的 resolution receiptDigest。

历史快照及签名 anchor history 的临时检查增加 `observedArtifactInventoryDigest`、`observedArtifactInventoryVerified`、`observedArtifactInventoryScope`、`observedArtifactInventoryCount`、`observedArtifactInventoryPayloadBytes`。复验保持原 journal head 提示，在分段清单检查后重新读取每个已捕获产物，并重新校验当前 authority、真实 bytes/digest、类型、scope、retention 与 canonical 编码，最后再次检查 journal head 和原目录。间接 chunk 删除、篡改或撤销即使没有改变 journal head，也必须拒绝；恢复原文件或测试 authority 后可重新认证，不缓存上次成功。

scope 为 `observed-text-and-associated-preparation-artifacts`。未被该文本及其关联声明链引用的有效产物不加入清单；普通 ArtifactStore、其它业务事件和磁盘 orphan 未被本清单穷举。唯一项数沿用 ArtifactPorts 的 10000 项上限，单次解析沿用 1 MiB 上限；`totalPayloadBytes` 是唯一 canonical 产物的大小总和，不是原始文本长度或整个验证流程的累计 I/O。目录和文件窗口仍是顺序检查，没有新增原子快照、跨调用 leaf inode pin、独立安装/路由或 producer authority。`artifactStoreInventoryVerified=false`、完整存储图与生产自动晋升 HOLD 保持；持久 index/anchor、签名、CAS 与 `localCompositionDigest` 不变。实现与本地验证见 [RRSI 进度第 43 节](https://github.com/chainlesschain/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/agents/rrsi-implementation-progress-2026-10-07.md)。

## 本地 retention 全目录显式审计（2026-11-15，未发布源码）

`captureEvolutionLedgerV2JournalLocalRetentionInventory()` 沿原 journal/backend/store 打开独立只读审计。与普通 referenced replay 分开，它枚举原 retention 目录的所有名称，逐个通过完整 BigInt 身份/稳定 descriptor 读取、原 immutable store 的内容摘要、签名与 scope 验证，再与当前已验签 manifest 链绑定。未知或重复名称、非单链接 regular file、目录或文件变化、缺失引用、错误证明或预算耗尽均拒绝；不创建、修复、删除、启用文件，也不执行 checkpoint recovery。自定义/外部 retention 端口返回 null，不认领本地目录。

低层 `chainlesschain.evolution-local-retained-file-inventory/v1` 固定原目录、store 描述符、每个文件的原身份/元数据、编码字节数与 SHA-256，以及实际 payload 大小和经验证的 proofDigest/版本/序号/保留期限。该层既验证引用文件也验证残留文件的签名 scope，残留的原保留声明不等于已满足任何将来的发布计划。高层 `chainlesschain.evolution-local-retention-audit/v1` 将全部文件与当前 manifest head 和 referenced inventory 摘要合并，分别标记 `referenced` 与 `unreferenced-retained`；未引用文件的 manifestDigest 为 null。auditDigest 用 schema/NUL 域计算。它不证明 source WAL 已完全同步到该 manifest head。

每次目录扫描默认最多 4096 文件、256 MiB 累计编码读取预算，可在构造时缩小，不能放大；仍受原单文件 90 MiB/解码 64 MiB 限制。预算为每文件 EOF probe 另预留一字节，后续文件使用真实剩余量，不重置默认上限。`totalEncodedBytes` 只计成功读到的正文，probe 的实际 EOF 返回为零；解码大小另行汇总。完整审计和 `recheck()` 还包含 manifest 引用验证及额外扫描，因此 256 MiB 是每次目录扫描的预算，不是整条调用的所有 I/O 上限。

全部签名/验证回调完成后重新枚举目录、核对早先文件的完整元数据与原目录。物理快照复验不再次执行 signer/verifier 回调；它不能代替下一次完整认证。顺序检查不是原子文件系统快照或统一 authority epoch，不防任意 ABA；所注入 fsImpl 的真实性、外部 WORM、其它目录、独立安装/跨进程防回滚、生产权限与自动晋升仍未认证。`localDirectoryInventoryVerified` 仅表示这条原本地目录的审计通过，`externalWormVerified=false`、`fullPhysicalStorageGraphVerified=false` 与 HOLD 保持。既有普通 history/index/anchor 格式不变，相关实现见 [RRSI 进度第 44 节](https://github.com/chainlesschain/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/agents/rrsi-implementation-progress-2026-10-07.md)。

## ArtifactStore 全索引/文件对应审计（2026-11-15，未发布源码）

`captureEvolutionArtifactStoreLocalInventory()` 为原 `EvolutionArtifactPorts` 增加显式只读操作。它要求仓库默认 ArtifactStore 的原读取方法，复用 bounded index、sealed root/files 目录窗口和原认证/授权/内容验证链；自定义 store hook 或 subclass 不获得完整目录声明。普通 publish/resolve/history 行为保持；新审计不初始化目录、不修复索引、不清理过期或未索引文件。

读取完整可信 index，先检查所有 id/file/recordDigest 唯一性与预算，再要求 root 仅含 `files`/`index.jsonl`，且 `files/` 名称与全部 index row 严格一一对应。未知 root 项、未索引文件、缺失文件、普通 unsigned row、跨 tenant row 或失效签名/当前权限均拒绝，不过滤成一个“已验证子集”。每项仍由自己的已签 purpose/type/retention 认证；不同合法 purpose 可以共存，过期 TTL 不能因这是审计而绕过原门禁。回读完成后复核所有授权 lease，再检查原 index 元数据/字节快照、全部目录项及早先 payload 的完整 BigInt 身份，拒绝后续 callback 中的同字节换 inode 或 concurrent publication。

constructor 可用 `maximumInventoryFiles` / `maximumInventoryBytes` 缩小默认的 10000 文件/256 MiB payload 累计预算，不允许放大。按全部可信 row 的实际 size 加每文件一字节 EOF probe 预先计量，超限在任何 authority callback/payload read 前拒绝；实际读取仍须精确等于签名记录大小并受单文件 1 MiB 限制。index 的有界读取沿用 64 MiB 上限，不计入 payload 预算；`recheck()` 是新一次完整扫描，不把多轮 I/O 称为单次预算。

`chainlesschain.evolution-local-artifact-store-inventory/v1` 固定原目录能力、index 完整身份和 raw bytes 摘要，以及有序文件元数据。每项含 ref/digest、envelopeDigest、type/purpose/retention、实际 canonical record 大小与物理身份，不包含正文或临时 resolution/authority receipt。`entriesDigest` 对排序后的逐项 canonical JSON 做数量/长度 framing；schema/NUL 域的 inventoryDigest 绑定 metadata 和该 entriesDigest，避免给 10000 项结果误施整个数组的单产物 JSON 节点/大小限制。

`localIndexFileCorrespondenceVerified` 与 `signaturesAndCurrentAuthorityVerified` 只覆盖该原 store 的这次顺序扫描；原嵌套目录能力仍保持自己的局部证明标志。这不是跨目录原子快照、统一 authority epoch、全 source journal/Wiki/运行图或独立安装认可。`fullPhysicalStorageGraphVerified=false`、`externalWormVerified=false`、生产自动晋升 HOLD 保持；详见 [RRSI 进度第 45 节](https://github.com/chainlesschain/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/agents/rrsi-implementation-progress-2026-10-07.md)。

## 不恢复的 source WAL / v2 一致性审计（2026-11-15，未发布源码）

普通 `EvolutionLedger.read/verify` 与 v2 journal 读取承担既有 recovery 职责，不能作为“只读总审计”的无副作用前提。新增 `getEvolutionLedgerReadOnlyHistoryReader()` 沿原 ledger 私有关联取得 cold reader：不取得 writer lock、不调用 signer、不初始化 witness、不准备/修复 witness 文件权限、不清理 debris、不使用 incremental/state-snapshot fallback，也不更新普通状态缓存。每次完整验证当前 source identity、store marker、anchor/event 链与实际已提交 witness；需要 bootstrap、HEAD 补齐、未见证 tail 或孤立 segment 清理时直接拒绝，并保留原文件供单独恢复流程处理。

source cold reader 上限为 10000 个事件，超过时拒绝，不返回截断前缀；普通 ledger 的既有容量保持。读取仍受原单文件/历史上限约束，没有新增整个调用的更小累计 I/O 预算。末尾复核当前 witness/HEAD、anchor/segment 名称和所有实际读取文件的完整 BigInt 元数据，覆盖后续读取或验证回调对早先文件的修改。它不是 source 目录中所有 snapshot/其它文件的完整 inventory。原 file witness 的独立只读入口同样拒绝 missing/absent checkpoint；分段读取不调用 `ensurePrivateFile`，POSIX 已有文件必须 0600，否则保持错误权限并拒绝。Windows 不新增 ACL authority。

`captureEvolutionLedgerV2JournalSourceConsistency()` 捕获原 source 与原 v2 backend；v2 使用已有原 catalog/head、原 file witness 和原本地 retention 的只读读取，不进入 recovery。按 source → v2 → source 的顺序要求 frontier 保持，逐事件比较完整 canonical payload，而非只比较数量或客户端 digest。source WAL 已提交但尚未 finalize 到 v2 时必须拒绝，不在审计中补写；恢复仍需显式调用既有流程。原组件被包装/自定义而缺少这种只读能力时返回 null，不回退普通读取。

`chainlesschain.evolution-source-v2-consistency/v1` 记录 source frontier、全部事件的 framing 摘要、当前 manifest head/count 和 eventCount，以 schema/NUL 域绑定 consistencyDigest，不输出事件正文。`sourceEventsExactlyMirrored` 仅证明这两条原认证日志在本次顺序窗口相等，`artifactCurrentAuthorityVerified=false`、`fullPhysicalStorageGraphVerified=false`；它尚未与第 44/45 节的完整目录审计合为生产运行图，也不认证独立安装、高水位或自动晋升。旧 witness 两个 schema 常量抽到无工厂依赖的 `evolution-witness-contracts.js` 并从原 ledger 继续导出，持久格式和签名字节保持。详见 [RRSI 进度第 46 节](https://github.com/chainlesschain/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/agents/rrsi-implementation-progress-2026-10-07.md)。
