# 98. IDE 桥接对标方案 (Claude-Code IDE Integration Parity v1.1)

<!-- current-public-release -->

### 会话审阅与保存结果

在普通会话输入 `/review` 时，路径和只读要求进入审阅提示。提示不会扩大文件权限。需要 Git 路径筛选和结构化完成状态时，使用 [CLI 审阅入口](../cli-runtime-current.md)。

批量接受要分别记录用户选中的文件与已核实保存的文件。若宿主拒绝其中一个文件的保存，保留已核实的结果并标出未保存项。例如选中两份、仅保存一份，应显示 `partial` 和 `1/2`。重试前先核对未保存的编辑器内容。

<!-- docs-code-git-sync-2026-10-29 -->

## 2026-10-30 历史 .132 公开范围

CLI **0.166.132** / Kernel **0.1.11** / Open VSX **0.37.170** / JetBrains **0.4.187** 已公开核验，发行源码 `772fcdbda85bcf91df95bfced5b476dcf4c74614`。本版增加响应终态完整性和当前真实任务保护；abbe 本机实际运行 **456+10**，后续仅修测试夹具，原 24 个运行时组件字节一致；最终源码的完整云端门禁见发行回执。自动 **34/45** 与辅助 **3 项**分别记账，原 broker 403、Memory 冷 SLO 与历史未决边界保留。PC / mobile **v5.0.3.143** 独立，Microsoft 暂缓。详见[本版设计](../release-runtime-update-2026-10-30-132.md)。

## 2026-10-29 历史 .131 公开范围

公开 CLI **0.166.131** / Kernel **0.1.11** / Open VSX **0.37.169** / JetBrains **0.4.186** 已核验，发行源码绑定 `c9d0bab231850697df38f2d476c2dd974cbcb6c0`，两个 IDE 推荐 `.131`；PC / mobile 保持独立 **v5.0.3.143**。准确提交完整发行门禁与公共制品回读已完成；真实任务仍为 **34/45（普通 27/36、首次安装 7/9）**，剩余 **11** 项，`.131` 续测计划已提交但尚未派发。Microsoft 暂缓，`NOT_PAID_READY / NOT_ADMITTED / HOLD` 保留。

两端内置 CLI 配对已核对；JetBrains 更新 `1206001` 已批准、列出且未隐藏。CLI 的本机协议恢复与 MCP 回环测试不替代双 IDE、真实模型及原生 Stop 验收。详见[来源、设计与验收边界](../release-runtime-update-2026-10-29-131.md)。下方日期记录保留历史范围。

## 2026-10-28 历史公开桥接与模型配置

> 历史核对（2026-10-28）：CLI **0.166.128** / Open VSX **0.37.166** / JetBrains **0.4.183**，均已公开并完成制品回读，两个 IDE 推荐 `.128`；产品 **v5.0.3.143** 的五平台构建、22 个资产与三套桌面更新元数据已核验。CLI、IDE 与产品分别冻结在 `dfa158e361`、`6551a06c2f`、`036d2b8be2`，Git 主线核对基线为 `d9f2511b95`。以下早期实施计划与旧日期记录保留其历史范围。[公开回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release128-public/publication.json)。

Open VSX **0.37.166** 与 JetBrains **0.4.183** 均推荐 CLI **0.166.128**。实际宿主、三系统浏览器与发行检查通过；公开 VSIX 与正式 CI 制品逐字节相同，JetBrains 公开 ZIP 的全部原始 payload 条目匹配。Microsoft Marketplace 仍未发布。

CLI 的 `llm-onboarding-catalog.json` 为新连接提供共享推荐；IDE 读取结果为 `configured / unconfigured / unavailable`。不可读取不能降格成未配置并覆盖旧设置。目录显式声明 `runtimeVerified: false` 与 `accountVerified: false`，不把预设选择当作账户可用性验证。

两端 `SessionModel` 对当前会话保存覆盖：`/model` 观察，`/model <id>` 切换，`/model --default` 恢复共享默认；其他会话和全局配置保持各自状态。CLI 模型循环、权限、预算、事件和 durable state 继续是执行权威，IDE 提交配置/运行意图。

配置诊断为本地读取；显式连接探测为受预算约束的模型请求，保留超时、输出上限、已知用量与脱敏边界。实现参考 `packages/vscode-extension/src/llm-config.js`、`src/chat/session-model.js`，以及 JetBrains 的 `LlmConfig.java`、`SessionModel.java`。

> **2026-10-04 历史状态**：公开 Open VSX **0.37.130@84f204db94** 推荐 CLI **0.166.85**；公开 JetBrains **0.4.146@d93c9c9766** 仍推荐 CLI **0.166.84**，`0.4.147` 未发布，源码 **0.4.149** 待完整验收。公开 VS Code 包含长回复与图片草稿页面实例隔离；`48fd92562a` 的图片帧/像素解码预算和两端文件快照为发布后源码。微软 Marketplace 未发行。精确发布门、停止回执和能力范围见 [最新运行时设计](../agent-runtime-update-2026-09-26.md)。下方 10 月 3 日候选和初版实施段落均为历史记录。

> ## 当时发布状态（2026-10-03）
>
> - **VS Code / VSCodium**：`chainlesschain.chainlesschain-ide` **0.37.126** 已在 [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide) 公开并回读可下载；Microsoft VS Code Marketplace 仍未发布。
> - **JetBrains**：`com.chainlesschain.ide` **0.4.146** 已在 [JetBrains Marketplace](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide-bridge) 公开并回读。
> - **当时配套 CLI**：公开 CLI 为 **0.166.84**，两端均推荐该版本；CLI、VSIX 和 ZIP 的发布提交均为 `d93c9c9766`，保持各自独立制品身份。两端延续 Workbench、会话恢复及 CLI-authoritative 投影，UI 只提交有界意图，不能成为 authority writer。
> - **App Server 边界**：固定能力客户端只暴露允许的 Thread/Turn 与 lifecycle 方法，不提供任意 request；审批 UI 不可用时 canonical decline，IDE 不得绕过 CLI-owned policy、sandbox、audit 或 durable state。
> - **源码与市场边界**：VS Code **0.37.127** 正在整合后续 CLI 修复，最新冻结提交与完整门结果见[共享实施状态](https://github.com/longfa/chainlesschain/blob/feature/cli-ide-gap-completion-2026-10-02/docs/research/cli-ide-gap-implementation-2026-09-27.md)，尚未打发布 tag，继续推荐 CLI **0.166.84**。历史 `96cbf6ba56` 的 Strict Sandbox **5/5**、IDE Extensions **18 成功 / 1 正常跳过**已通过，但 CLI CI 的 Windows worker 同提交重跑仍失败；历史成功不转移到新候选，不能标为已发布。本轮未准备新的 JetBrains 生产版本。
> - **P2-16 协作控制**：两端只读观察本地 Agent Team schema v6 与分布式 queue schema v1；takeover、managed checkpoint recovery 和 side-effect adjudication 必须携带 CLI authority digest、lease/evidence fence，并由 CLI-owned compare-and-swap 路径执行。IDE 文件监听和刷新不能直接改写 authority state。
>
> 下文主体仍是 2026-06-10 起的 Phase 0–7 初版实施记录。首发版本、当时的待审状态和早期缺口仅作历史追溯；判断当前能力与发布状态时以上述区块及增量权威文档为准。

### 2026-10-03 增量设计：长回复显示与真实宿主测量

VS Code `0.37.127` 候选按有界文本节点追加流式正文，并保留用户选区及上滚后的阅读位置；回到末尾后可恢复跟随。生成期间不重复解析 Markdown，回复结束后才格式化并添加代码操作按钮；有选区时延后格式化。此处记录候选行为，不作为公开渠道已升级的证明。

Windows 实际 VS Code **1.132.0** 的安装旅程已测量 10K / 100K / 200K 文本、选区和滚动行为，并分别记录完成时的 Markdown、代码按钮与跟随布局耗时。JetBrains 的 `8460b786a8` 实际 ZIP 在 Windows / IntelliJ **2024.2** 中完成原生 transcript 测量、canonical recovery 和重启；该批新增探针仅用于测试，没有进入插件包或改变 JetBrains 发布版本。

原始样本、准确提交及独立回读见 [CLI / IDE 差距实施记录](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli-ide/plans/cli-ide-gap-implementation-2026-09-27.md) 的 IDE-STREAM 与 JetBrains 原生 transcript 段落。VS Code 测量保留 `performanceGate=false`，JetBrains 为 `sloStatus=not-evaluated`；目标硬件、其余宿主及结束长任务仍待验收。JetBrains EDT Timer / 可见区域 paint 与 Chromium 帧间隔不是同一指标，不能直接排名或据此承诺固定性能。

### 2026-08-26 增量设计：宿主信任的授权决定与内容隔离投影

1. **决定权在宿主**：CLI 通过 `approval_request` 传入已绑定的 `requested_permissions[]` 与操作 `binding`。Extension Host 保留该有界快照；Webview 只能选择宿主展示的决定类型，不得提交新 capability/scope/binding。
2. **授权不扩张**：`approve_once` 只结算当前请求；`approve_turn` / `approve_session` 仅复用 CLI 提供的 exact grant。过期、绑定不符或未知决定均 fail closed。
3. **N-1 wire 兼容**：旧 boolean `approval_done` 事件保持二值形状；只在 CLI 确实返回结构化决定时增加 `decisionKind`，避免旧宿主把新字段当作协议必填项。
4. **协作数据最小化**：CLI-owned `chainlesschain.team-graph-projection/v1` 进入 Extension Host 后只归约为 message/follow-up/handoff/custody-edge 计数。payload/digest、attempt/agent id、artifact id 和 authority digest 在 host/Webview 边界前被剔除；数量超界、schema 不符或状态非法时只关闭该可选投影。

> ## ⚠️ 状态迁移（2026-07-13 校准）
>
> **本文档是 IDE 桥接的初版规划方案（v1.1，2026-06-10），记录 Phase 0–7 首轮落地。它已不再反映现状——请勿把下方 §1.2 缺口表当作当前状态。**
>
> - **当前权威**：[`docs/research/ide/CLAUDE_CODE_IDE_INCREMENTAL_GAP_ANALYSIS_2026-07-13.md`](https://github.com/longfa/chainlesschain/blob/main/docs/research/ide/CLAUDE_CODE_IDE_INCREMENTAL_GAP_ANALYSIS_2026-07-13.md)（增量差距与优化建议）。IDE 落地状态另见 [`docs/research/ide/CLAUDE_CODE_IDE_GAP_ANALYSIS_2026-07-10.md`](https://github.com/longfa/chainlesschain/blob/main/docs/research/ide/CLAUDE_CODE_IDE_GAP_ANALYSIS_2026-07-10.md) 与 [`docs/research/ide/CLAUDE_CODE_IDE_GAP_ANALYSIS.md`](https://github.com/longfa/chainlesschain/blob/main/docs/research/ide/CLAUDE_CODE_IDE_GAP_ANALYSIS.md)。
> - **版本指针**：VS Code 扩展 **0.37.71**（Open VSX live）；JetBrains 插件 **0.4.100**（Marketplace live），源码/上传为 **0.4.102**；正文出现的 `0.2.x` / `0.1.0` 是首发版本号，不是当前版本。
> - **§1.2 缺口表（下方）是实施前的原始基线**（2026-06-10）；表中"无 / HIGH"等判断均已在 Phase 0–7 及后续 7 个月的批次中落地，逐行 ✅ 标注见表内。
> - **2026-06-10 之后落地、本文 Phase 日志未覆盖的主要能力**：Session Workbench / Sessions Index、Remote Handoff / Remote QR、IDE Diff Review（逐 hunk / 行批注 / openMultiDiff）、Browser State / Browser Action、managed CLI（检测 + 一键升级）、Artifacts / Policy / Quality 面板、Artifact access/deletion settlement、语义工具（VS symbol / JB PSI）、Capability 双向协商 + N/N-1 降级、跨事件 `trace_id`、事件 `seq` / replay / 背压、remote URI/path mapping、隐式上下文脱敏、操作指纹审批、后台 Agent 面板与 durable workflow recovery 源码增量。

> **历史里程碑状态（2026-06-14 快照，非当前发布状态）**: ✅ 全 7 Phase 落地 + 双端已上架 — Phase 0 ✅（CLI 发现层 `abe6c561d`）· Phase 1 ✅（VS Code 扩展 `3c36b2a79`）· Phase 2 ✅（openDiff accept/reject `b737e88ec`）· Phase 3 ✅（JetBrains:协议核+interop 实证 `507b45c7d`,IntelliJ glue 已 against 真 SDK 构建出 `.zip`）· Phase 4 ✅（已发布:**VS Code 扩展上架 Open VSX** `chainlesschain.chainlesschain-ide`;**JetBrains 插件上传 Marketplace** v0.1.0 待审）· Phase 6 ✅（Chat Panel P0:webview 驱动长驻 stream-json 双工子进程,实时感知/diff 审批自动组合生效)· Phase 5 ✅（IDE 实时感知:提交时 `<ide-context>` 选区/打开文件自动注入 + 编辑后诊断回喂 `391a24767`+`2fbb03b1a`）· Phase 7 ✅（Fix with ChainlessChain 诊断 QuickFix 灯泡 0.19.0 + Explain/Refactor 选区右键 + `/cost`·`/context` 面板命令 0.20.0 + workspace symbol @-mention 0.21.0,2026-06-14;面板 `@` 三类来源齐全,gap D 收口）— v1.1 细化:env 直连发现 / 多根 workspace / transport 实况(无 ws) / openDiff 阻塞 / 生命周期 / 端到端自验 / 安全权限
> **日期**: 2026-06-10
> **作用范围**: `packages/cli`（Phase 0，CLI 发现层）+ 未来独立 VS Code / JetBrains 扩展包（Phase 1+）
> **对标对象**: Claude Code IDE Integration（VS Code / JetBrains 扩展 + `~/.claude/ide/<port>.lock` 发现协议 + IDE-as-MCP-server）
> **关联文档**: [88. Open-Agents 对标补齐方案](./88_OpenAgents对标补齐方案.md) · [91. Managed Agents 对标计划](./91_Managed_Agents对标计划.md) · [97. 桌面版 UI ClaudeDesktop 重构计划](./97_桌面版UI_ClaudeDesktop重构计划.md) · CLI MCP OAuth（memory `cli_mcp_oauth`）

---

## 1. 概述

### 1.1 背景

ChainlessChain 的 `cc` CLI 与 `desktop-app-vue` 已对齐 Claude Code 的绝大多数 CLI / 桌面能力（permissions / hooks / subagents / output styles / status line / web_search / extended thinking / 多模态 / MCP OAuth；桌面有 worktree 隔离评审 + 多套 rollback）。对照 Claude Code **desktop/IDE** 维度,逐项核实后,唯一**真结构性缺口**是 **IDE 集成**：在真实编辑器(VS Code / JetBrains)内,让 agent 读当前选区 + 诊断、把编辑以**编辑器原生 diff** 提交评审。项目目前是**独立 Electron 应用**,在编辑器里零存在。

**关键洞察:Claude Code 的"IDE bridge"本质就是一个 MCP server。** IDE 扩展内部跑一个本地 MCP server(暴露 `getSelection`/`getDiagnostics`/`openDiff` 等"IDE 工具"),`claude` CLI 作为 MCP **client** 连上去,这些工具就进了 agent 循环;再加一点 CLI 侧的**发现**(`~/.claude/ide/<port>.lock` + 终端环境检测)。

**项目的重型 MCP 管道已全部就绪**,因此 bridge 的 90% 已存在,真缺的只是:**编辑器侧首方扩展**(内部跑 IDE-MCP-server)+ **CLI 自动发现**。本方案把发现层(Phase 0,纯 CLI、可单测、零扩展)与扩展层(Phase 1+,新产品面)分离,先落 Phase 0 把协议与接口定死。

### 1.2 对标差距总览

> ⚠️ **下表为 2026-06-10 实施前的基线快照**。所有行均已落地（见上方「状态迁移」块 + §3 Phase 日志）；末列 `✅ 现状` 为 2026-07-13 校准，请勿再把"差距等级 / 现状"列当作当前状态。

| 维度                        | Claude Code                                                  | ChainlessChain 现状（2026-06-10 基线）                                                | 差距等级               | 方案          | ✅ 现状（2026-07）                                         |
| --------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ---------------------- | ------------- | ---------------------------------------------------------- |
| **IDE-as-MCP-server 协议**  | IDE 扩展跑 MCP server,暴露 IDE 工具                          | MCP client/transport(stdio+http+sse+ws)、`setupMcpFromConfig`、`cc mcp scaffold` 全有 | **LOW**(管道现成)      | 复用,不重写   | ✅ 双端 MCP server 上线 + Capability 双向协商              |
| **lockfile 发现协议**       | `~/.claude/ide/<port>.lock`(port+workspaceFolders+authToken) | **无**任何 IDE 发现约定                                                               | **HIGH**               | **Phase 0**   | ✅ `~/.chainlesschain/ide/<port>.json` + owner-only ACL    |
| **集成终端 env 直连**       | 扩展在它拥有的集成终端注入端口 env,CLI 直连(免扫描/免猜)     | **无**                                                                                | **HIGH**               | **Phase 0**   | ✅ `CHAINLESSCHAIN_IDE_PORT/_TOKEN` 注入                   |
| **终端内 IDE 检测**         | CLI 检测 VS Code 集成终端自动连                              | **无**(`TERM_PROGRAM`/env 零判断)                                                     | **HIGH**               | **Phase 0**   | ✅ `isInIdeTerminal` + `--ide`/`--no-ide`                  |
| **IDE 工具:getSelection**   | 当前选区(file/range/text)注入 agent                          | 无                                                                                    | **MEDIUM**             | Phase 1(扩展) | ✅ 选区 + 实时 `<ide-context>` 注入                        |
| **IDE 工具:getDiagnostics** | lint/类型错注入                                              | 无                                                                                    | **MEDIUM**             | Phase 1(扩展) | ✅ 诊断注入 + 编辑后回喂                                   |
| **IDE 工具:openDiff(评审)** | 编辑器原生 diff,用户 accept/reject                           | 桌面有 worktree 批量评审;编辑器内无                                                   | **HIGH**(IDE 核心价值) | Phase 1(扩展) | ✅ 原生 diff + 逐 hunk + 行批注 + 乐观并发/二进制守卫      |
| **VS Code 扩展包**          | 官方扩展(marketplace)                                        | 无(仅 Chrome `browser-extension/`)                                                    | **HIGH**               | Phase 1       | ✅ `0.37.48` on Open VSX（Microsoft Marketplace 仍未发布） |
| **JetBrains 扩展包**        | 官方插件                                                     | 无                                                                                    | **HIGH**               | Phase 3(后置) | ✅ `0.4.84` on JetBrains Marketplace                       |

### 1.3 已有优势(复用,不重复造轮子)

- **MCP client transport**:`harness/mcp-client.js` 支持 stdio + http/https + **SSE**(`isHttpTransport`)—— 扩展内的 IDE-MCP-server 用 **SSE**,CLI 用现成 client 连,**零新 transport**。⚠️ **`ws` 当前 client 未实现**(`connect` 仅路由 HTTP-family / stdio,其余 throw "not supported");DB schema 虽列 ws 但运行时不通。故本方案 **Phase 0/1 一律 SSE**;若要真·Claude-Code ws 平价,需先给 client 加 ws transport(列为 Phase 3+ 可选项,非阻塞)。
- **工具注入 agent 循环**:`setupMcpFromConfig` 把任意 MCP server 的工具命名空间化(`mcp__<server>__<tool>`)注入 agent loop —— IDE 工具自动可被 LLM 调用。
- **MCP scaffold**:`cc mcp scaffold` 已能生成 http+SSE / stdio MCP server 模板 —— 扩展内 server 复用此骨架。
- **MCP OAuth / Bearer**:刚落地的 `mcp-oauth.js` + connect 时注入 `Authorization: Bearer` —— **直接当扩展↔CLI 的本地 token 鉴权**(防同机进程劫持本地 server)。
- **权限/审批**:`permission-rules` + `--permission-prompt-tool` —— IDE 工具同样受权限网关治理。

---

## 2. 架构

### 2.1 总体(IDE-as-MCP-server)

```
┌─────────────────────────────┐         ┌──────────────────────────────┐
│  VS Code / JetBrains 扩展    │         │  cc agent (CLI, MCP client)  │
│  ┌───────────────────────┐  │  MCP    │                              │
│  │ 本地 MCP server (SSE)  │◀─┼─(SSE)──▶│  setupMcpFromConfig          │
│  │  ide_getSelection      │  │  +Bearer│  → mcp__ide__* 工具进 loop   │
│  │  ide_getDiagnostics    │  │  token  │                              │
│  │  ide_getOpenEditors    │  │         │  agent 读选区/诊断、         │
│  │  ide_openDiff (评审)    │  │         │  把编辑以 openDiff 提交评审  │
│  └───────────────────────┘  │         │                              │
│  写 lockfile ───────────────┼─────────┼─▶ ide-bridge 发现 + 自动连接  │
└─────────────────────────────┘ file    └──────────────────────────────┘
        ~/.chainlesschain/ide/<port>.json
```

- **方向 1(IDE → agent)**:扩展暴露选区/诊断 → agent 上下文。
- **方向 2(agent → IDE)**:agent 调 `ide_openDiff` → 编辑器原生 diff 弹出 → 用户 accept/reject → 结果回 agent。
- CLI 侧只多两件事:**读 lockfile** + **把它当一个 MCP server 连上**(其余全复用)。

### 2.2 Lockfile 协议(Phase 0 定死,供未来扩展遵循)

目录 `~/.chainlesschain/ide/`(**`0700`**),每个运行中的 IDE 实例写一个 `<port>.json`(**`0600`**):

```jsonc
{
  "ide": "vscode", // "vscode" | "jetbrains" | …
  "version": 1,
  "transport": "sse", // 当前仅 "sse"/"http"(client 已支持);ws 待 client 补
  "url": "http://127.0.0.1:53690/sse",
  "port": 53690,
  "workspaceFolders": [
    // 多根工作区(VS Code 可多 folder),数组
    "/abs/workspace/path",
  ],
  "token": "<random-bearer>", // 每实例随机,localhost 鉴权(走 MCP OAuth Bearer 基建)
  "pid": 12345,
  "started_at": 1718000000000,
}
```

约定:

- **localhost only**:`url` host 必须是 `127.0.0.1`/`::1`;非本地一律忽略(防远程伪造)。
- **transport 受限**:只接受 client 已实现的 `sse`/`http`(见 1.3);`ws` 等未知值 → 跳过该锁(不 throw,best-effort)。
- **token 必带 + 文件权限**:CLI 连接注入 `Authorization: Bearer <token>`;扩展侧 server 校验。锁文件 `0600` + 目录 `0700`,防同机他用户读 token 劫持本地 server(共享机器关键)。
- **stale 清理**:`pid` 不存活(`process.kill(pid,0)` 跨平台)**或** mtime 超 TTL(默认 30s,防 pid 复用误判)→ CLI 视为失效跳过(扩展退出应自删,此为兜底)。
- **多根 workspace 匹配**:CLI 选 `cwd` **相等或落在任一 `workspaceFolders[]` 下**的锁;多匹配先按**最长前缀**(最具体的 folder)、再按 `started_at` 最新。

### 2.3 发现的两条路径(env 直连优先,lockfile 扫描兜底)

**路径 A — 集成终端 env 直连(主,确定性):** 扩展拥有它 spawn 的集成终端,在其 env 注入 `CHAINLESSCHAIN_IDE_PORT`(+ `CHAINLESSCHAIN_IDE_TOKEN` 可选,亦可仍从该 port 的锁文件读 token)。CLI 见到 env → **直接锁定该 port 的锁文件**,免扫描、免 workspace 猜测、免多实例歧义。这是最可靠信号,等价 Claude Code 的 `CLAUDE_CODE_SSE_PORT`。

**路径 B — lockfile 扫描(兜底):** 无 env(如用户在外部终端手动 `cd` 进项目跑 `cc`)→ 扫 `~/.chainlesschain/ide/` 按 2.2 的 workspace 匹配挑一条。

新增 `packages/cli/src/lib/ide-bridge.js`(`_deps` 注入 fs/homedir/now/processAlive,可单测):

- `ideLockDir()` → `~/.chainlesschain/ide/`。
- `readIdeLocks()` → 扫目录,解析 `*.json`,丢弃畸形 / 非 localhost / 不支持 transport / stale。
- `isInIdeTerminal(env)` → `env.CHAINLESSCHAIN_IDE_PORT` 存在,或 `TERM_PROGRAM==='vscode'`,或 JetBrains 标记(`TERMINAL_EMULATOR=JetBrains-JediTerm`)。
- `discoverIdeServer({cwd, env})` → **先 env 直连(路径 A)**,否则 workspace 匹配(路径 B),返回一条锁或 null。
- `ideServerToMcpConfig(lock)` → `{ url, transport, headers:{ Authorization:'Bearer '+token } }`,喂给 `setupMcpFromConfig`。

### 2.4 自动连接(Phase 0,接 MCP 解析口)

`resolveAgentMcp`(`runtime/mcp-config.js`)现把 `--mcp-config` 文件经 `loadMcpConfig` → `cc mcp add` 注册经 `loadRegisteredMcp(into:result)` 串联累加。新增**第三步 `loadIdeMcp(into:result)`**:`discoverIdeServer` 命中 → `ideServerToMcpConfig` → 合并进同一 `mcpClient`(沿用现成的 `into` 累加器 seam,零改既有两路)。触发:

- 默认:在 IDE 集成终端内(`isInIdeTerminal`)自动发现并连接;
- `cc agent --ide`:强制启用(即便检测不到终端标记,用于外部终端手动接);
- `cc agent --no-ide`:禁用 IDE 自动连接(兜底)。

**保留名 `ide`**:IDE server 命名固定 `ide`,工具即 `mcp__ide__getSelection` 等,受 permission-rules 治理。若用户已 `cc mcp add ide` 自建同名 server → **用户显式注册优先,IDE 发现让位并打印一次 WARN**(避免本地伪 `ide` 锁静默顶替用户配置)。

### 2.5 两个运行期约束(早定,免返工)

- **`openDiff` 是长阻塞工具调用**:`ide_openDiff` 弹出原生 diff 后 **阻塞到用户 accept/reject**(可能数分钟)。agent 工具循环若对每个工具调用设了超时,会误杀 IDE 评审。约定:**IDE 工具(`mcp__ide__*`)豁免/放宽工具调用超时**(或扩展侧立即返回 `pending` + 后续事件回传,二选一,Phase 1 实测定)。Phase 0 在 `setupMcpFromConfig` 注入 IDE 源时给该 server 标 `longRunning: true` 元数据,供循环识别。
- **IDE 重启 → port 变 → 连接失效**:lockfile 的 port 随 IDE 进程生命周期变化;会话中途 IDE 重启会让已建连接悬空。Phase 0 限定:**连接在 agent 启动时一次性解析**(重启 IDE 需重跑 `cc agent`);自动重发现/热重连列为 Phase 2 增强,文档显式声明此边界,避免用户误期。

---

## 3. 分期实施

### Phase 0 — CLI 发现 + 自动连接(纯 CLI,本方案先落地)

| 项                                             | 内容                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/ide-bridge.js`                        | env 直连 + lockfile 读取 + localhost/transport/stale 过滤 + 终端检测 + 多根 workspace 匹配 + → MCP config(`_deps` 注入)                                                                                                                                                                                                           |
| `resolveAgentMcp` 接线                         | 第三步 `loadIdeMcp(into:result)` 合并;`--ide`/`--no-ide` flag;保留名 `ide` 让位用户显式注册                                                                                                                                                                                                                                       |
| `cc ide status\|list\|doctor` 命令             | `list` 列发现到的 IDE server + 产出的 MCP config;**`doctor`** 解释发现**为何失败**(无锁 / 全 stale / workspace 不匹配 / transport 不支持 / 不在 IDE 终端)——自动连接静默失败极难排查,doctor 是必需可见性                                                                                                                           |
| **交互 REPL `/ide` 命令 ✅ 已落 (2026-06-13)** | `chainlesschain agent` 会话内 `/ide` 显示**本会话**桥接状态:已连→编辑器/端口/工作区 + `mcp__ide__*` 工具;未连→`diagnoseIde` 诊断 + 连接指引。纯函数 `src/repl/ide-status.js`(`ideToolNames`/`renderIdeStatus`,8 测试),REPL handler 紧邻 `/mcp` + 补全列表 + `/help`。等价 `cc ide doctor` 的会话内即时版(Claude-Code `/ide` 平价) |
| 测试                                           | env 直连 / 扫描兜底 / localhost·transport·stale 过滤 / 多根+最长前缀匹配 / config 生成 纯函数单测;`resolveAgentMcp` 注入 IDE 源 + 保留名让位 的接线测试                                                                                                                                                                           |
| **端到端自验(免扩展)**                         | **无需任何扩展即可全链路验证**:`cc mcp scaffold` 生成一个 SSE MCP server 当"假 IDE",手写一条 `<port>.json` 锁指向它 → 跑 `cc agent --ide` → 确认 `mcp__ide__*` 工具真进 loop 且 Bearer 鉴权通。把整条 connect 路径在扩展存在前就焊死。                                                                                            |
| 文档                                           | `docs/cli/managed-agents.md` 记 `cc ide` + lockfile 协议 + env 约定                                                                                                                                                                                                                                                               |

**价值**:即便扩展未出,Phase 0 独立有用 —— 用户能 `cc mcp add` 任意第三方 IDE-MCP-server,并让 cc 自动发现;同时把 lockfile 协议 + env 约定 + 接口冻结,扩展只需"遵循协议写文件 + 跑 server"。**零扩展依赖、零风险、可单测、可端到端自验。**

### Phase 1 — VS Code 扩展 MVP(新 package,净增)✅ 已落 MVP

落地于 `packages/vscode-extension/`(非 workspace 包,零运行时 npm 依赖)。激活时起本地
**Streamable-HTTP MCP server**(`mcp-http-server.js`,纯 Node `http`,Bearer 鉴权)+ 写 lockfile
(`lockfile.js`,0600/0700)+ 注入终端 env(`CHAINLESSCHAIN_IDE_PORT`/`_TOKEN`)+ 暴露 4 工具
`getSelection`/`getDiagnostics`/`getOpenEditors`/**`openDiff`**(命名空间 `mcp__ide__*`)。工具逻辑
(`ide-tools.js`)经注入 `editor` facade 与 `vscode` API 解耦,facade(`vscode-facade.js`)+ 入口
(`extension.js`)是唯二碰 `vscode` 的薄层。

**免 VS Code host 全验证**:`packages/cli/__tests__/unit/vscode-ext-ide-bridge.test.js`(10 测试)用
**真 CLI `MCPClient` 驱动扩展的 MCP server**(initialize→tools/list→tools/call 全 4 工具 + 鉴权拒绝

- tool error→isError)+ lockfile↔Phase-0 reader 往返契约。这就是 §2 设计的"端到端自验"落地。

**注**:CLI 的 "SSE" 支持实为 **Streamable HTTP POST**(client `_sendHttpRequest` 对 sse/http 都
POST JSON-RPC 读 `application/json`),故 server 走 HTTP POST 即通,无需持久 SSE GET 通道。`openDiff`
的 accept/reject 回传已在 Phase 2 落地(见下)。**剩**:vsce 打包(Phase 4)。

**附带(低成本复用)`@selection`/`@diagnostics` 引用 ✅ 已落 (2026-06-13)**:CLI 已有 `@file` 引用展开(`file-ref-expander`)。现加 `@selection`/`@diagnostics` 伪引用 → 展开时调 `mcp__ide__getSelection`/`mcp__ide__getDiagnostics` 把当前选区 / **整个 workspace 的 error/warning** 注入 prompt(等价 Claude Code 的 at-mention)。纯 CLI 侧增量(`lib/ide-context.js` 加 `findIdeMentions`/`expandIdeMentions` + 两个 formatter),三入口(headless-runner / headless-stream / agent-repl)在 ambient `<ide-context>` 注入处一并展开,不需扩展再改。与 `@path` 同一边界(邮箱/glued 不误匹配),展开短暂(只进在途消息),**不受 `CC_IDE_CONTEXT=0` 影响**(显式请求 > ambient)。未连 IDE / 无选区 / 无问题 → 原样留文 + `@ide:` 警告。17 单测 `ide-mentions.test.js`。

**键盘快捷键(VS Code 0.18.0,Claude-Code 平价)✅ 已落 (2026-06-13)**:此前扩展零绑键,全靠命令面板。现加两个 keybinding —— `Ctrl/Cmd+Esc` 聚焦 Chat 面板(绑自动生成的 `chainlesschainIdeChat.focus`),`Ctrl/Cmd+Alt+K`(editor 聚焦时)把活跃文件作为 `@<path>` 引用插进 Chat 输入框(CLI 端 server-side 展开)。新命令 `chainlesschain.chat.insertReference`(纯函数 `insert-reference.js` 算 ref + `ChatViewProvider.insertReference` 揭示面板;webview 加 `ready` 信号,面板未加载完前插入的引用入队、ready 后 flush,无首开竞速)。11 单测 `vscode-ext-insert-reference.test.js`。

### Phase 2 — openDiff accept/reject 回传 ✅ 已落

`openDiff` 现**阻塞到用户裁决**再返回 `{outcome:"accepted"|"rejected", path, finalText?}`:

- **server 侧**(`mcp-http-server.js`):`start()` 置 `requestTimeout=0`/`timeout=0`,长评审(数分钟)的
  HTTP 响应**保持挂起不被切**(localhost+Bearer 可信;CLI HTTP 路径本就无 client 超时,仅 stdio 有 30s)。
- **facade 侧**(`vscode-facade.js`):原生 diff 左=原文(只读)/右=提案(**可编辑**);弹非模态
  `showInformationMessage(Accept/Reject)` 阻塞;**Accept** → 读右侧最终文本(含用户改动)→ WorkspaceEdit
  全量替换目标文件 + save(失败回退 `fs.writeFileSync`)→ 返 `accepted`+`finalText`;**Reject/关闭**(undefined)
  → 不改文件,返 `rejected`(fail-safe 绝不自动应用)。
- **免 host 验证**(同测试文件 +3,共 13):facade `openDiff` 延迟 resolve 模拟用户耗时 → 真 CLI MCPClient
  调用**实测等待 ≥150ms 才拿到 `accepted`+finalText**(坐实响应挂起不被切)+ reject 路径 + server 超时已禁断言。

与桌面 worktree 评审的关系:IDE 内**单文件增量**评审 vs 桌面 worktree **批量**评审,二者互补(附录 A)。
**剩(后续打磨)**:~~部分接受(hunk 级)~~(✅ 0.12.0,见 Phase 6)、~~diff 关闭即视为 reject 的事件钩子~~
(✅ 0.14.0,2026-06-12:`tabGroups.onDidChangeTabs` 监听评审 tab 关闭,与按钮竞速单 settle——关 tab
立即解除工具阻塞返 `rejected`+`closedDiff:true`,遗留 toast 的迟到点击被忽略绝不再应用;<1.67 无
tabGroups 的宿主保持按钮兜底。fake-vscode 驱动真 facade headless 测 6 项)。

**热重连 ✅ 已落 (2026-06-12)**:窗口 reload / 扩展升级会让编辑器 MCP server 换 **新端口+新 token** 重启,
此前 CLI 只在启动时解析一次 → 之后整个 session 的 `mcp__ide__*` 工具与选区/诊断注入**静默死亡**。
现 `MCPClient` 加通用 **reconnector 钩子**(`setReconnector(name, fn)`,harness 保持 IDE 无关):
`callTool` 失败且错误为连接形(`isLikelyConnectionError`:fetch failed/ECONNREFUSED/401·403·404/
not found·not connected)→ 调 reconnector 重取 config → disconnect+connect → **重试一次**;
并发失败调用**单飞**共享同一次重连(ide-context 并行 getSelection+getOpenEditors 不会双 connect)。
`loadIdeMcp` 注册 IDE 专属 reconnector = **lockfile 重扫描**(stale env 端口自然 fall through 到
workspace 扫描,正好命中重启后的新实例)。工具级错误(isError/JSON-RPC error)不触发重连。
测试 11(单元 9:重试一次/401 轮换/单飞/null 不重试/tool error 不重连/自愈 + 集成 2:**真 IdeMcpServer
A 停 → B 新端口新 token + lock 换写 → callTool 透明重连**),`ide-hot-reconnect.test.js`。

### Phase 3 — JetBrains 平价 ✅ 协议核+glue 已落(真 SDK 构建通过,marketplace 已上架)

落地于 `packages/jetbrains-plugin/`。**分两层**:

- **协议核**(`com.chainlesschain.ide`,**纯 JDK 无 IntelliJ 依赖**):`MiniJson`(零依赖 JSON)+ `McpServer`
  (`com.sun.net.httpserver` 跑同一 Streamable-HTTP MCP 协议 + Bearer)+ `LockfileWriter`(写
  `<port>.json`,`ide:"jetbrains"`,0600/0700)+ `IdeTools`/`EditorFacade`(同 4 工具,注入 facade)。
- **IntelliJ glue**(`com.chainlesschain.ide.intellij`,SDK-bound):`IntellijEditorFacade`(Editor/PSI/Diff
  API)+ `IdeBridgeService`(生命周期)+ `IdeBridgeStartup`(postStartupActivity)+
  `IdeBridgeTerminalCustomizer`(注入终端 env)+ `ShowStatusAction`;`plugin.xml` + `build.gradle.kts`
  (`org.jetbrains.intellij.platform`)。

**"CLI 侧零改动" 已被实证(双重)**:① CLI 单测 `ide-bridge-jetbrains.test.js`(4 测试)证 `ide:"jetbrains"`
lock 被 Phase-0 发现/映射与 vscode 完全一致(含 vscode/jetbrains 共存取最新)。② **跨语言 interop 实跑**
(本机无 IntelliJ SDK / 无 Kotlin):`javac --release 8` 编译纯 JDK 协议核 → `InteropSmokeMain` 起 Java
MCP server → **真 Node CLI `MCPClient` 驱动**列 4 工具 + call getSelection/openDiff + 错 token 拒,全通(见
`packages/jetbrains-plugin/README.md` 复现步骤 + `interop-smoke.mjs`)。

~~剩:IntelliJ glue 层需 JetBrains SDK 构建~~(✅ 2026-06-11 真 SDK `buildPlugin` 通过 + marketplace 上架,
见 memory `vscode_ext_publish_openvsx` JetBrains 节)。

**Chat 工具窗第一片 ✅ (0.3.0,2026-06-12)** — JetBrains 侧开始追 VS Code 面板(Phase 6)平价:

- **纯 JDK 会话核**(headless 可测,镜像 VS Code `agent-session.js`/`chat-events.js` 同协议同词表):
  `AgentChatSession`(ProcessBuilder 跑 `cc agent --input/--output-format stream-json
--include-partial-messages`,NDJSON 双向 marshal,reader 线程 try/catch-Throwable 防 EOF race,
  send/sendEvent/interrupt/end/stop,Win 经 cmd.exe 跑 .cmd shim)+ `ChatEvents`(事件→UI 词表映射,
  **delta 去重**同款:流过 delta 则 result 文本置 null;buildSessionArgs provider/model/resume)。
- **glue** `ChatToolWindowFactory`(右停靠 "ChainlessChain" 工具窗,Swing 转写:流式 delta/工具 trace/
  Stop=interrupt 中断单轮/New=重起会话;child 注入本窗口 bridge port/token → 选区/诊断/diff 评审自动点亮)。
- **验证**:`ChatSmokeMain` headless 冒烟 14 项全过(javac --release 8,真 ProcessBuilder ⇆ Node 假
  agent:init/工具/delta/result 双轮 + end() 退出 0 + 死后 send 拒);`buildPlugin` 真 2024.2 SDK 出
  0.3.0.zip,jar 含全部新类 + toolWindow 注册。
- **剩(后续切片)**:plan 卡/审批路由(`--interactive-approvals`)/会话续接持久化(workspaceState 等价物)
  /slash 命令/富文本渲染——对齐 VS Code 面板 0.4.1→0.13.0 的演进路径。

### Phase 4 — 发布与维护 ✅ 已发布（历史首发记录）

> 本节保留 2026-06-10 首发时的制品尺寸、版本和审核过程，不代表当前版本。当前双端公开版本与精确发布证据见页首“当前发布状态”。

**两端均已上架**(2026-06-10):

- **VS Code 扩展** → **Open VSX Registry**:[`chainlesschain.chainlesschain-ide`](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide) v0.2.1,VSCodium / Cursor / Gitpod / 通义灵码 等可直接搜装。**官方 VS Code Marketplace 被挡**(发布需 Azure DevOps org,而建 org 现强制要 Azure 订阅,无),故主渠道走 Open VSX。
- **JetBrains 插件** → **JetBrains Marketplace**:`com.chainlesschain.ide` v0.1.0 已上传(`gradlew publishPlugin`,token 有效、无需签名),**待 JetBrains 人工审核**(首发 1–2 天)。

发布管线 + 版本治理 + 维护文档:

- **CI** `.github/workflows/ide-extensions.yml`:VS Code job(`@vscode/vsce package` → `.vsix` 产物上传;
  tag `ide-vscode-v*` + `VSCE_PAT` 才 `vsce publish`)+ JetBrains job(`./gradlew buildPlugin` → 插件 zip;
  tag `ide-jetbrains-v*` + `JETBRAINS_PUBLISH_TOKEN` 才 `publishPlugin`)。**普通 push 只 build+上传产物,
  publish 仅 tag+secret 双门控**;缺 secret 显式 fail-fast(不静默"成功");不建 GitHub Release(避开
  immutable-release/tag-burn 陷阱);无 `continue-on-error` 假绿。
- **VS Code 打包本机实证**:`npx @vscode/vsce package --no-dependencies` 真出 **13.3 KB `.vsix`**(11 文件:
  manifest+LICENSE+CHANGELOG+README+5 src,无 node_modules/tests)。
- **JetBrains**:vendored gradle wrapper(8.7,复用 android 仓的 jar)+ `build.gradle.kts` 加 publishing/signing
  token(读 env secret);buildPlugin 需 IntelliJ SDK 故只在 CI runner 构建。
- **版本治理 + 维护文档**:`docs/internal/ide-extensions-releasing.md`(版本/CHANGELOG/tag/secret/marketplace
  注册/陷阱清单)+ 各扩展 LICENSE(MIT)+ CHANGELOG。

**自动发布**:本机已存 `OVSX_PAT` + `JETBRAINS_PUBLISH_TOKEN` 用户环境变量(`npm run publish:ovsx` /
`gradlew publishPlugin` 自动认证);CI `ide-extensions.yml` tag `ide-vscode-v*` 触发 Open VSX(+官方
marketplace iff 有 `VSCE_PAT`)、`ide-jetbrains-v*` 触发 JetBrains。升级新版只需 bump version + CHANGELOG。
**历史时点剩余项**:官方 VS Code Marketplace（需 Azure 订阅,见上,可选）;JetBrains 当时仍待审核。当前 JetBrains 0.4.84 已审核通过并公开，官方 Microsoft VS Code Marketplace 仍未在本页宣称发布。

### Phase 6 — Chat Panel(编辑器内原生对话面板)✅ P0 已落 (2026-06-11)

对标 Claude Code 当前主形态(VS Code sidebar 对话面板)。**核心洞察:CLI 已有完整的
SDK 式双工**(`--input-format stream-json` 多轮 stdin + `--output-format stream-json
--include-partial-messages` 逐 token NDJSON)——面板不需要任何新协议,就是一个 webview
驱动一个长驻 `cc agent` 子进程;且子进程 env 注入本窗口的
`CHAINLESSCHAIN_IDE_PORT/_TOKEN` 后,**Phase 5 的全部实时感知(选区注入/诊断回喂)与
gap #4 的 IDE diff 审批自动点亮**——三个 feature 在面板里零额外代码组合生效。

**P0 实现**(`packages/vscode-extension/src/chat/`,0.4.0):

- `agent-session.js`(纯 Node,`deps.spawn` 注入):长驻子进程生命周期 + NDJSON 双向
  marshal(chunk 边界拼接、非 JSON 行降级 raw 事件、stderr 行回调、spawn 失败 →
  `session_error` 事件);`send()` 写一行 user 事件,`end()` 关 stdin 优雅收场,
  `stop()` 硬杀。Win 上 `shell:true`(npm 全局 shim 是 .cmd)。
- `chat-events.js`(纯函数):NDJSON 事件 → UI 消息小词表(init/delta/tool/tool_done/
  info/turn_end/error);**delta 去重**——本轮流过 delta 则 final result 文本置 null,
  防止答案渲染两遍。
- `chat-html.js`:自包含 webview HTML(严格 CSP+nonce、零外部资源、VS Code CSS 变量
  主题适配);`chat-view.js`(唯一碰 vscode 的 glue):WebviewViewProvider,**懒生成**
  (首条消息才 spawn,退出后下条消息自动重启),dispose 杀子进程。
- 接线:Activity Bar 容器新增 `Chat` webview view;`chainlesschain.cli.path` 配置
  (默认 PATH 上的 `cc`)。
- **测试 11**:`vscode-ext-chat-panel.test.js` 10(事件映射全词表 + 假子进程
  chunk-split/stderr/exit/spawn-fail + **真 node 子进程**管道往返 + HTML CSP smoke)
  - `chat-panel-e2e.test.js` 1(**真 cc bin** ⇆ 流式假 ollama:init → 逐 token
    delta → 双轮 result → `end()` 退出码 0)。
- **P1 首切片已落**(0.4.1):New 会话按钮 + `chainlesschain.chat.provider/model` 设置
  (buildSessionArgs 纯函数映射,空值回落 CLI 配置)。
- **P1 会话续接已落**(0.5.0 + CLI stream 持久化):显式 session id опt-in JSONL
  持久化(镜像 runner 的 store seam,匿名运行零变化),resume 重建历史(新 system
  prompt 领跑、丢持久化 system 轮),init 事件带 resumed_messages;面板存 workspaceState
  自动 --resume,New 清除。e2e 实证跨进程续接(子进程 #2 的 LLM 请求含 #1 轮次)。
- **P1 plan-mode UI 已落**(0.6.0):stream plan 控制事件(enter/approve/reject)+
  plan_update 快照,approve 注入 [PLAN APPROVED] 后自跑续轮;面板 Plan 卡片。
- **P1 停止单轮已落**(0.7.0 + CLI 并发 stdin 泵):stream 输入改为与 turn 并发消费,
  {type:interrupt} 即时 abort 当前轮的 AbortController(信号贯穿到 LLM fetch),
  emit result subtype:interrupted(非错误),会话存活;面板 Stop/Esc 触发,杀进程移到 New。
  e2e 实证:慢响应挂 60s 被中断秒断、同一子进程下一轮正常应答。
- **P1 审批路由已落**(0.9.0 + CLI 0.162.45 `--interactive-approvals`):confirm 级
  决策(ApprovalGate 危险 shell + settings/hook ask)opt-in 变成 approval_request/
  {type:approval} 双工往返(走 interrupt 同款并发泵,阻塞工具等裁决,timeout/stdin-close
  fail-closed);面板 Approve/Deny 卡片。CI/管道不加 flag 仍 fail-closed 不变。e2e:真 CLI
  批准→文件落盘 / 拒绝→不写。
- **P1 会话选择器已落**(0.10.0):/sessions QuickPick(经 cc session list --json,
  不复刻 home 解析);面板 slash 命令已落(0.9.0)。
- **hunk 级部分接受已落**(0.12.0):openDiff 评审加 Pick hunks…(纯函数 diff-hunks.js
  LCS 行 diff→可勾选块,双不变量 apply-all==proposal/apply-none==original,超大 diff
  size-guard 退化整块);原生 QuickPick 多选,零自绘编辑器。CLI 零改动(仍 accepted+finalText)。
- **LLM 配置引导已落(双端)**(VS Code 0.11.x + JetBrains 0.2.0):用户反馈"无配置
  引导/便捷入口"。统一模式=编辑器只做薄向导壳:10 提供商预设(id 对齐 CLI
  BUILT_IN_PROVIDERS),写入一律走 `cc config set llm.*`(单一真相 config.json,key 不进
  编辑器设置),`cc llm test` 验证连通;Windows 经 shell 跑 .cmd shim 无法可靠引号→不安全
  字符前置拒绝。入口:VS Code 命令面板+Chat 面板 ⚙+未配置/连接失败自动弹引导卡;
  JetBrains Tools 菜单(纯 JDK 核 LlmConfig+SDK 薄对话框,smoke 35 项含真 cc 往返)。
- **hunk 挑块真机验证**(0.12.1):VSCodium 实测全链路;**教训:阻塞型 QuickPick 必须
  ignoreFocusOut**(用户截图/切窗即失焦取消,连吞三轮演示)。
- **剩(P1+)**:diff 按钮内联化(长期)。

### Phase 5 — IDE 实时感知(自动上下文 + 诊断回喂)✅ 已落 (2026-06-10)

桥接从"被动工具箱"升级为"主动感知"(对标 Claude Code 的 at-submit selection sharing 与
automatic diagnostics sharing),纯 CLI 侧增量、扩展零改动:

- **提交时 `<ide-context>` 注入**(`391a24767`):`src/lib/ide-context.js` 新模块;三入口
  (headless-runner / headless-stream / agent-repl)在 UserPromptSubmit hook 注入点之后、
  user 消息入列之前调 `buildIdePromptContext(mcp)` —— 自动取 `getSelection` + `getOpenEditors`
  拼为 `<ide-context>` 块(选区截断 2000 字符 / 最多列 10 个 tab)。**Ephemeral 设计**:
  只进在途消息,持久化存的是用户原话(headless persist 在 MCP 解析之前;REPL 持久化
  `effectivePrompt` 而非 `userContent`),`--resume` 不回放过期编辑器快照。1.5s 超时、
  全程 never-throw,IDE 死掉绝不拖垮回合。多模态兼容(`appendTextToContent` 对 `--image`
  的 content 数组追加 text part)。
- **编辑后诊断回喂**(`2fbb03b1a`):agent-core `executeTool` wrapper 在
  `write_file`/`edit_file`/`edit_file_hashed` 成功后,等语言服务器消化(默认 600ms,
  `CC_IDE_DIAG_SETTLE_MS` 覆盖)再拉该文件 **error/warning**(info/hint 过滤,cap 10)
  → `toolResult.ideDiagnostics`,与 PostToolUse `hookFeedback` 同通道回喂模型 ——
  同一循环内自修刚引入的报错。
- **开关**:`CC_IDE_CONTEXT=0` 一并禁用两者(`mcp__ide__*` 工具仍可显式调用)。
- **测试 37**(`7c6b6266a`):单测 31(模块 + headless/stream/executeTool 接线)+ 集成 4
  (真扩展 MCP server ⇆ 真 MCPClient 全链路)+ e2e 2(**真 spawn `cc agent -p`** + lockfile
  发现 + 捕获式假 ollama 证明选区抵达模型请求;教训:假 server 在 vitest 进程内时必须
  **异步 spawn**,`spawnSync` 阻塞事件循环 → 死锁)。

---

### Phase 7 — Fix with ChainlessChain(诊断快速修复)✅ 已落 (2026-06-14)

对标 Claude Code IDE 的"灯泡/快速修复"affordance:任意 error/warning 上出现 QuickFix
灯泡,选 **Fix with ChainlessChain** → 唤起 Chat 面板并把输入框种入一条**作用域限定**
的修复请求(文件以 `@<path>` 引用让 CLI 附带内容 + 该处的诊断列表,severity 标签、
1-based 行号、上限 10 条),用户审阅/编辑后 Send。补上的是面板此前唯一缺的 IDE 原生
入口(选区/诊断已能注入,但没有"从问题直接发起修复"的一键路径)。

**实现**(VS Code 0.19.0,纯 vscode-free + 薄 glue,延续本模块"只有 extension.js 碰
vscode"的纪律):

- `src/chat/fix-with-cc.js`(纯函数,可单测):`formatFixPrompt`(`@ref` 头 + 诊断
  bullet,多行消息折叠/截断、cap 10 + "…and N more")、`buildFixActionTitle`(单数 vs
  计数)、`formatDiagnosticLine`(`- [Error] line 13: <msg> (ts 2304)`,`{value}` code
  归一)。
- `src/code-actions.js`(经注入 `vscode` 句柄,假 vscode 可测):
  `createFixCodeActionProvider` 仅在 range 携诊断时给一个 QuickFix,命令载荷
  `{uri, diagnostics}` 走 JSON 边界(无 vscode 对象穿过);`collectActiveDiagnostics`
  为命令面板/右键路径(无灯泡参数)按 选区→光标行→全文 兜底收集活动编辑器的问题。
- `chat-view.js` 加 `seedInput(text)`(复用 insertReference 的 reveal+queue/flush
  路径,命名表意);`extension.js` 注册 provider + `chainlesschain.chat.fixDiagnostics`
  命令;`package.json` 加命令 + 编辑器右键菜单条目 + 灯泡。
- **测试 20**(`vscode-ext-fix-with-cc.test.js`):格式化全分支 + provider 载荷
  JSON round-trip + 无诊断不出动作 + 无参兜底的 选区/光标行/全文 scoping +
  `seedInput` reveal/queue/即时 post。

**Phase 7 续 — 选区动作 + 面板内省命令 ✅ (VS Code 0.20.0,2026-06-14)**:补面板剩余的
两类原生入口。

- **Explain / Refactor selection**(右键选区 → 种入 `@selection` 请求 + 文件/行号指针):
  `src/chat/selection-actions.js` 纯 `formatSelectionPrompt`(explain 收尾 `\n` 即可发送;
  refactor 收尾 `: ` 留光标让用户描述);extension.js `seedSelectionAction` 读活动编辑器
  选区(空选区给提示)+ 两命令 + 编辑器右键菜单(`when: editorHasSelection`)。`@selection`
  由 headless-stream `expandIdeMentions` 在发送时展开为实时选区(无需嵌入代码、无时序耦合)。
- **`/cost` + `/context` 面板命令**(对标 REPL):不在 webview 里重算定价/上下文窗口,而是
  `src/chat/introspect-commands.js`(`buildIntrospectArgs` + 永不 reject 的 `runCliText`)
  defer 到 CLI 真相源 `cc cost <id>` / `cc context <id>`(本面板 session id),与 `/sessions`
  defer `cc session list` 同构;chat-view `_runIntrospect`(`_deps.runCliText` 可注入)→
  新 `pre` 消息种类(`.mono` 等宽块,`.msg` 已 `white-space:pre-wrap` 保留对齐);无 session
  先提示发消息。
- **测试 +21**(`vscode-ext-selection-actions.test.js` 9 + `vscode-ext-introspect-commands.test.js`
  12,含 args 构造/runner stdout·stderr·失败回退/`_runIntrospect` 无 session·成功·空回退/
  webview parse gate)。

**Phase 7 末 — workspace symbol @-mention ✅ (VS Code 0.21.0,2026-06-14,gap D)**:补面板 `@`-补全
最后一类来源——**按符号名找文件**(对标 Claude Code 不止文件、也能 @ 函数/类)。CLI 的 `@`
展开只认 `@<path>`(无 `@file:line` 语法,已核 file-ref-expander `TOKEN_RE`),故选中符号
**插入其所在文件**为 `@<path>`(零 CLI 改动);搜索按符号名命中文件名不同的文件即价值所在。

- `src/chat/symbol-mentions.js`(纯,host-only):`formatSymbolItems`(SymbolInformation →
  `{label:"<kind> <name> · <relpath>",value:relpath}`,SymbolKind 数字枚举映射,root 相对 +
  反斜杠归一 + cap)+ `dedupeMentionItems`(按 value 去重保序——符号文件已被路径搜索命中则不重复出行)。
- `at-mention.js`(webview+node):`mentionLabel`/`mentionValue` 统一读"字符串项 | `{label,value}`
  对象项",`applyMention` 仍插 value;chat-html `renderSug` 显 label、`acceptSug` 插 value。
- `chat-view.js`:`_listWorkspaceSymbols`(≥2 字符才查,经 `vscode.executeWorkspaceSymbolProvider`,
  never-throw)+ `files` 处理改 `Promise.all([files,symbols])` 合并去重(ideMentions→files→symbols)。
- **测试 +20**(`vscode-ext-symbol-mentions.test.js`)。**gap D 收口** → 面板 `@` 三类来源(IDE 伪
  mention / 文件 / 符号)齐全;ws transport 仍有意 defer。

---

## 4. 交付范围与风险（初版记录）

| 阶段    | 交付范围                                           |
| ------- | -------------------------------------------------- |
| Phase 0 | CLI 复用 MCP client/OAuth 与单元校验               |
| Phase 1 | VS Code 激活、MCP server、工具、打包与扩展宿主测试 |
| Phase 2 | 原生 diff 评审交互                                 |
| Phase 3 | JetBrains 插件与宿主验证                           |
| Phase 4 | 市场发行和持续维护                                 |

**风险/取舍**:

- **新产品面**:VS Code 扩展是独立工具链(vsce / `engines.vscode` / 扩展测试宿主)+ marketplace + 长期维护 —— **Phase 1+ 是新方向,不是补丁**。
- **安全**:本地 MCP server 必须 token 鉴权 + 绑 `127.0.0.1` + 锁文件 `0600`/目录 `0700`(防同机他用户读 token 劫持)—— 复用 MCP OAuth Bearer 基建。保留名 `ide` 让位用户显式注册,防伪锁静默顶替。
- **transport 限制**:client 当前无 `ws`,Phase 0/1 走 SSE;真 ws 平价需先补 client transport(Phase 3+ 可选,不阻塞)。
- **长阻塞工具**:`openDiff` 阻塞数分钟,需循环超时豁免(见 2.5),否则误杀评审。
- **生命周期**:IDE 中途重启 → 连接悬空,Phase 0 限"启动时一次性解析"。✅ 热重连已落(2026-06-12,见 Phase 2 节):MCPClient reconnector + lockfile 重扫描,失败调用透明重连重试一次。
- **JetBrains 平价**翻倍(第二扩展);WSL/Windows 跨边界(`runningInWindows` + 路径翻译)是另一独立工作面。
- **测试**:Phase 0 全可单测 + 可用 `cc mcp scaffold` 假 IDE 端到端自验;扩展侧需 VS Code 扩展宿主,CI 上跑 headless 是额外活。

---

## 5. 决策建议

- **Phase 0 先落**:纯 CLI、可单测、零扩展风险,且**冻结 lockfile 协议 + 接口**,独立可用。**本方案据此开工。**
- **Phase 1+ 视产品意愿**:若有意做 IDE 集成产品线 → MVP 现实(Phase 0 ~2 天 + Phase 1+2 ~2–3 周出能用版本);若只为"对齐功能" → Phase 1+ 超纲,可暂缓,并在文档说明"IDE bridge 协议即 MCP,第三方 IDE-MCP-server 现可手动 `cc mcp add` 接入"。

---

## 附录 A — 不做项(明确边界)

- ❌ 不重写 MCP client / transport / 工具注入(全复用)。
- ❌ Phase 0 不给 client 加 `ws` transport(SSE 够用;ws 仅为真·Claude-Code 字节级平价,列 Phase 3+ 可选)。
- ❌ 不动桌面 worktree 评审(IDE 内 diff 是另一交互维度,互补不替代)。
- ❌ Phase 0 不含任何扩展代码、不引 VS Code 依赖。
- ❌ Phase 0 不做 IDE 热重连(重启 IDE 重跑 `cc agent`)、不做 WSL↔Windows 路径翻译(JetBrains/WSL 是后置独立面)。

---

## 附录 B — 相对 Claude Code 的有意分歧

| 点             | Claude Code            | 本方案                    | 理由                                            |
| -------------- | ---------------------- | ------------------------- | ----------------------------------------------- |
| 锁文件名       | `<port>.lock`          | `<port>.json`             | 内容即 JSON,扩展名表意;无互操作需求(双方均首方) |
| 锁目录         | `~/.claude/ide/`       | `~/.chainlesschain/ide/`  | 品牌隔离,避免与已装 Claude Code 串台            |
| 终端 env       | `CLAUDE_CODE_SSE_PORT` | `CHAINLESSCHAIN_IDE_PORT` | 同上;语义一致                                   |
| 默认 transport | WebSocket              | SSE                       | client 现支持 SSE 不支持 ws,SSE 零新增          |

> 互操作备注:因目录/env 命名分歧,本 CLI **不会**误连用户机上已装的真 Claude Code IDE 扩展(反之亦然)——这是有意的隔离,非缺陷。

## 附录：规范章节补全（v5.0.3.108）

> 本文为系统设计子文档。为对齐项目文档标准结构，下列章节以 `见正文` 指引或简述方式补齐若干视角，不重复正文细节。

### 1. 概述

见正文「模块概述 / 功能描述」。IDE 桥接对标方案（Claude-Code IDE Integration Parity v1.1）：IDE 集成桥接。

### 2. 核心特性

IDE 桥接 / VS Code / JetBrains / MCP server。

### 3. 系统架构

见正文「架构设计」。

### 4. 系统定位

ChainlessChain 的「IDE 桥接对标方案」。

### 5. 核心功能

见正文模块概述与各节。

### 6. 技术架构

见正文实现章节。

### 7. 系统特点

见正文（状态 / 版本 / 特性）。

### 8. 应用场景

见正文应用场景 / 背景。

### 9. 竞品对比

见正文对比（如有）。

### 10. 配置参考

见正文配置 / 参数章节。

### 11. 性能指标

见正文性能 / 指标章节。

### 12. 测试覆盖

见正文测试章节。

### 13. 安全考虑

见正文安全 / 权限章节。

### 14. 故障排除

见正文故障 / 已知限制章节。

### 15. 关键文件

见正文实现位置 / 关键文件章节。

### 16. 使用示例

见正文使用 / API 示例。

### 17. 相关文档

[系统设计主文档](../系统设计_主文档.md)、`docs-site` 对应功能页。
