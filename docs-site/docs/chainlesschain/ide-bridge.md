# IDE 桥接（IDE Bridge）

## LK 渠道与账户查询（2026-11-19）

CLI **0.166.186** 配对 Open VSX **0.37.222** 和 JetBrains **0.4.236**。 [IDE 配对与商店状态](./cli-ide-update-2026-12-13-186)

从 Open VSX **0.37.199** 和 JetBrains **0.4.214** 起，新聊天默认自动批准常规工具调用。用 `/normal` 切换到常规确认。组织策略、显式拒绝规则和计划批准范围继续生效。

通过 `cc setup --skip-download --skip-services`、`cc ui` 的 LLM 配置或 IDE「配置大模型 / Configure LLM」选择 LK，再选择协议、端点和模型。主地址为 `https://api.vv666.ai`，备用为 `https://api.lk666.ai`，主备手动切换；LK 三种对话协议可恢复已保存的 LK Key。OpenAI 兼容连接使用 `https://api.vv666.ai/v1` 和 `gpt-6.1-sol`，不要填写具体 `/chat/completions` 请求路径。

新版会读取 LK 公共目录。离线快照包含 **205 项**，其中 89 个对话模型包括 `gpt-6.2-sol` 和 `gpt-6.2-astra`。聊天下拉仅显示所选协议兼容的对话模型；目录条目不保证当前 Key 权限或真实生成质量，媒体任务提交与轮询不在聊天配置内。旧别名 `tt-6.1-sol`、`tt-6-luna`、`fb-5-2`、`gem-3.8-flash` 分别迁移为 `gpt-6.1-sol`、`gpt-6-luna`、`claude-fable-5-2`、`gemini-3.8-flash`，未知自定义名称保留。

各渠道（含火山）的 Key 独立保存。恢复已保存连接时可留空 Key；首次配置其他服务必须提供该服务自己的凭证，不能复用 LK Key。[协议、地址与迁移指南](./cli-ide-update-2026-11-21-159)列出完整配置。

`cc llm account` 查询动态分组价格、余额、Key 额度、用量与实际 API 账单；`cc llm account --days 7 --scope user --limit 20 --offset 0 --json` 读取全部 Key 的 API 用量并分页。Web 和 IDE 账户刷新复用已保存的 LK 连接。账单单位为平台算力，没有 Token 数；本地 Token 估算单独显示，退款计入净额，Key 限额 0 表示不限额。

CLI 随附更新的 Web 面板；桌面源码的连接和账户设置与 CLI 分开保存。最后已核验历史客户端为 **v5.0.3.145**，当前旧安装包源返回 404，本轮不发布新的 PC/mobile 安装包。

> 历史核对（2026-11-06）：公开 CLI **0.166.143** 已完成准确提交三平台门禁、OIDC 发布及独立公开回读。Open VSX **0.37.179** 已公开且制品一致；JetBrains **0.4.196** 已获批且可下载，627 个原始 payload 文件与官方构建一致。两端均推荐 CLI `.143`；公开状态见[升级指南](./cli-ide-update-2026-11-06-143)。新增本地算力配置和待审创建请求；原生创建仍需匹配桌面实现与独立确认，本次不发布 PC/移动端。

> 2026-10-18 实时核对：npm CLI **0.166.106**、Open VSX **0.37.151** 已公开，Open VSX 推荐 CLI `.106`，发行提交 `dca47fd91a`。JetBrains 当前已核验公开 **0.4.167**，仍推荐 CLI `.105`；`.168` 的公开上架与下载待核验。公开 `.105/.150/.167` 任务补测已收齐生成与独立验收各 **20/20**，新增 **6** 项候选及全流程通过；跨版本累计候选合格交付 **31/45**（普通 **26/36**、首次 **5/9**），剩余 **14** 项。`.106/.151/.168` 新轮模型补测尚未运行，累计覆盖不等于新版单轮成功率。Microsoft Marketplace 未发布。

历史安装命令：`npm i -g chainlesschain@0.166.143 --registry https://registry.npmjs.org`。新版 IDE 公开核验后升级并重启宿主，运行 Doctor 核对实际 CLI。详见[本轮升级指南](./cli-ide-update-2026-11-06-143)。

以下带日期的发布和验收记录为历史快照。

> 2026-10-16 当前公开版本：CLI **0.166.103**、Open VSX **0.37.148**、JetBrains **0.4.165**；两个 IDE 均推荐 CLI `.103`。Session Core **0.3.19**、Kernel **0.1.10**、PDH **0.4.65**，原生产品 **v5.0.3.140** 独立发行。正式预算 **NOT_PAID_READY**，36+9 **NOT_RUN（0/36、0/9）**。 见[升级与故障排查](./cli-ide-update-2026-10-16)。以下带日期的早期记录保留历史范围。

> 2026-10-13：CLI **0.166.100** 与 Open VSX **0.37.144** 已公开，发行源码 `6a8db627c8`，文档核对主线 `283634169a`。JetBrains **0.4.162** 已上传，公开上架与下载待核验；已核验公开 **0.4.161** 推荐 CLI `.99`。Session Core **0.3.19**、Kernel **0.1.9**、SDK **0.2.14**、PDH **0.4.64** 与产品 **v5.0.3.140** 保持独立版本。 参见[本轮升级与诊断](./cli-ide-update-2026-10-13)。正式 36+9 保持 **NOT_RUN**，完整 native review 为 **NOT_ADMITTED**，自动晋升 **HOLD**；预算 PR #436 未进入本次发行，仍为 **NOT_PAID_READY**。

> **历史更新 2026-10-07 | 当时公开 Open VSX `0.37.136` / JetBrains `0.4.154`**
>
> 2026-10-07 历史公开 CLI **0.166.91**（发行提交 `23afea300b`），Open VSX **0.37.136**、JetBrains **0.4.154**（IDE 发行提交 `5b78b8d828`），均推荐 CLI 0.166.91。Session Core **0.3.16**、PDH **0.4.64** 先行 OIDC 发布并下载核验。新增桌面目标/RRSI 按 `36ca503291` 主线源码范围理解，不在公开 CLI/IDE 或 v5.0.3.138 安装包内；详见[发布指南](./agent-platform-release)。
>
> 公开版已包含图片解码预算、有界快照、实际会话能力诊断与慢初始化草稿保护。显式协议/UI 采集与 JetBrains CLI 身份诊断已随配对公开版发行；Open VSX `0.37.135` 已公开流式诊断修复，JetBrains `0.4.153` 也已批准公开，标签发布成功。CLI/可信宿主持有执行、handoff、Skill 与 knowledge merge 权限；显式 Linux 持久权限宿主需管理员配置，跨进程/Worker 100 ms 轮询不构成即时停止。发布证据见[升级指南](./agent-platform-release)。

> 让 `cc` agent 在真实编辑器（VS Code / JetBrains）内读取当前选区、诊断、打开的文件，并以**编辑器原生 diff** 提交改动评审。核心洞察：**"IDE 桥接"本质就是一个 MCP server** —— 编辑器扩展内跑一个本地 MCP server，`cc` 作为 MCP client 自动连上，编辑器能力就成了 agent 可调用的工具。
>
> 📖 本页讲**桥接机制**（发现协议 / lockfile / MCP 传输 / 安全模型）。插件的**日常使用**（Chat 面板全功能、Plan 审阅、Diff 评审、各面板、快捷键、完整设置面）见 [IDE 插件使用指南](/chainlesschain/ide-plugin)。

## 概述

ChainlessChain 是独立应用，此前在编辑器里"零存在"。对照 Claude Code，唯一真正的结构性缺口就是 **IDE 集成**。IDE 桥接补齐这一缺口，且**复用项目已有的重型 MCP 管道**（client / 多 transport / OAuth / 工具注入），因此 90% 的能力已就绪，真缺的只是：

- **编辑器侧首方扩展**：在 VS Code / JetBrains 内跑一个本地 MCP server，暴露 IDE 工具。
- **CLI 侧发现层**：自动发现运行中的编辑器 server 并连接。

整套方案分七个阶段落地（Design Module 98）：

| Phase | 内容                                                                     | 提交           |
| ----- | ------------------------------------------------------------------------ | -------------- |
| **0** | CLI 发现层（lockfile + env 直连 + `cc ide` 命令 + 自动连接）             | `abe6c561d`    |
| **1** | VS Code 扩展 MVP（MCP server + 4 工具 + 终端 env 注入）                  | `3c36b2a79`    |
| **2** | `openDiff` 阻塞评审 + accept/reject 回传                                 | `b737e88ec`    |
| **3** | JetBrains 平价（纯 JDK 协议核 + IntelliJ glue）                          | `507b45c7d`    |
| **4** | 发布与维护基建（CI 管线 + 版本治理）+ 双 marketplace 上架                | `ab70095a7`    |
| **5** | IDE 实时感知（选区随 prompt 注入 + 编辑后诊断回喂 + @ 补全 + diff 审批） | `391a24767` 等 |
| **6** | Chat 面板（webview 驱动长驻 stream-json 双工 agent 子进程）              | `d412f9e8f`    |
| —     | 交互 REPL `--ide`/`--no-ide` 一致性                                      | `635b0ae0c`    |

## 核心特性

### 1. 双发现路径（env 直连优先，lockfile 扫描兜底）

- **路径 A — 集成终端 env 直连（主，确定性）**：扩展在它拥有的集成终端注入 `CHAINLESSCHAIN_IDE_PORT`（+ 可选 `CHAINLESSCHAIN_IDE_TOKEN`），CLI 直接锁定该端口的 server，**免扫描、免歧义**。等价 Claude Code 的 `CLAUDE_CODE_SSE_PORT`。
- **路径 B — lockfile 扫描（兜底）**：用户在外部终端手动 `cd` 进项目跑 `cc` 时，扫描 `~/.chainlesschain/ide/*.json`，按 `workspaceFolders[]` 与 `cwd` 的**最长前缀**匹配挑一条（多匹配取 `started_at` 最新）。

### 2. IDE 工具（`mcp__ide__*`）

编辑器 server 以保留名 **`ide`** 接入，工具自动进入 agent 循环。最初的核心 5 工具如下；后续已扩展到 **9+**（新增 `getActiveFile` / `openMultiDiff` / `getTerminalOutput` / `getPreviewState`，完整工具表见 [IDE 插件使用指南](/chainlesschain/ide-plugin)「系统架构」节）：

| 工具             | 作用                                                                                                                                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getSelection`   | 当前文件 + 选中范围 + 选中文本（无编辑器返回 null）                                                                                                                                                            |
| `getDiagnostics` | lint / 类型错（可按文件 `path` 过滤）                                                                                                                                                                          |
| `getOpenEditors` | 打开的标签页，标记当前活动文件                                                                                                                                                                                 |
| `openDiff`       | 打开原生并排 diff 供评审，**阻塞**到用户 accept/reject                                                                                                                                                         |
| `executeCode`    | 在活跃 Jupyter notebook 的 **kernel** 里执行代码并取回输出（变量跨调用保持）。仅 VS Code 端、需 `ms-toolsai.jupyter` + 运行中 kernel；**条件暴露**——不支持 notebook 的宿主（如 JetBrains 插件）保持 4 工具不变 |

### 3. openDiff 阻塞评审 + accept/reject 回传

`openDiff` 打开编辑器原生 diff（左=原文只读 / 右=提案**可编辑**），**阻塞到用户裁决**再返回：

- **Accept** → 读右侧最终文本（含用户改动）→ 写回目标文件 → 返回 `{ outcome:"accepted", path, finalText }`。
- **Pick hunks…**(0.12.0)→ 原生多选 QuickPick 列出改动块,勾选的应用、未勾选的保留原文,Esc/全不选=不写(fail-safe);超大 diff 自动退化为整体接受/拒绝。
- **Reject / 关闭提示** → 不改文件，返回 `{ outcome:"rejected", path }`（**fail-safe，绝不自动应用**）。

### 4. 双编辑器，CLI 零改动

VS Code 与 JetBrains 写**同一份 lockfile**、说**同一套 MCP 协议**，只有 `ide` 字段不同（`"vscode"` / `"jetbrains"`）。CLI 发现层**编辑器无关**，新增编辑器无需改 CLI 一行。

### 5. 保留名让位 + 安全默认

- 保留名 `ide`：若用户已 `cc mcp add ide` 自建同名 server，**用户显式注册优先**，IDE 自动发现让位并打印一次 WARN。
- localhost 绑定 + 每实例随机 Bearer token + 锁文件 `0600` / 目录 `0700`，防同机其它进程/用户劫持。

### 6. IDE 实时上下文 + 编辑后诊断回喂（自动感知）

桥接连上后 agent 不只是"有工具可调"，还会**主动感知编辑器**（对标 Claude Code 的 at-submit selection sharing 与 diagnostics sharing）：

- **提交时自动共享选区/打开文件**：每次提交 prompt（headless 单轮、stream 每轮、REPL 每条），CLI 自动取一次当前选区 + 打开的标签页，作为 `<ide-context>` 块附进**本轮**用户消息——模型无须自己决定调 `getSelection`。该块**短暂存在**：只进在途消息、不写会话持久化（`--resume` 回放的是你的原话，不是过期的编辑器快照）；IDE 无响应 1.5s 超时放弃，绝不阻塞回合。
- **编辑后诊断自动回喂**：`write_file`/`edit_file` 成功后，CLI 等语言服务器消化变更（默认 600ms），拉取该文件的 **error/warning** 诊断附在工具结果里——模型在**同一循环**内看到自己刚引入的报错并修掉。

两者共用开关 `CC_IDE_CONTEXT=0`（IDE 工具本身仍可被模型显式调用）。

### 7. 编辑审批走 IDE 原生 diff（ask → openDiff accept/reject）

settings 权限规则对 `Write`/`Edit` 配了 `ask`、会话是**交互 REPL**（headless 保持
fail-closed）、IDE 已连时，文件编辑的确认从终端 y/N 升级为**编辑器原生 diff 评审**：

- **Accept** → IDE 自己把（可能被你在右侧顺手改过的）最终文本写盘，**工具自身的写入被跳
  过**——审批替代执行，从机制上杜绝"IDE 写一次、工具又写一次"的双写冲突；结果带
  `appliedVia:"ide-diff"`（你改过则再带 `userEdited:true`）。
- **Reject / 关闭** → 拒绝执行，文件不动（fail-safe）。
- **IDE 中途挂掉 / 拟议内容无法计算**（如 `old_string` 不命中）→ 自动回落终端确认，工具
  照常产出自己的诊断。

`CC_IDE_DIFF_APPROVAL=0` 关闭此路由。

> **PreToolUse hook 的 `ask` 同样走此路由（v0.162.40+）**：settings.json hooks 对文件编辑工具返回 `ask` 决策时，与权限规则 `ask` 一致升级为 IDE 原生 diff 评审，同样的 Accept 替代执行 / Reject fail-safe / IDE 掉线回落终端语义。

### 8. Chat 面板（编辑器内对话,0.4.0+）

Activity Bar → **ChainlessChain IDE → Chat**:不开终端直接和 agent 对话。面板内部维护
**一个长驻 `cc agent` 双工子进程**(`--input/output-format stream-json
--include-partial-messages`),逐 token 流式渲染回复 + 实时工具调用轨迹 + 多轮上下文。
子进程继承本窗口桥接的 env,因此**实时感知/诊断回喂/IDE diff 审批在面板里自动全部生效**。
需要 `cc` CLI 在 PATH(`npm i -g chainlesschain`,或设 `chainlesschain.cli.path`);
首条消息才启动子进程,Stop 杀进程,下条消息自动重启;**New** 按钮开全新会话。
**会话跨重启续接**(cc ≥ 0.162.40):面板记住本 workspace 的会话,重载窗口/子进程退出后
自动 `--resume` 续上(面板提示 "resumed previous conversation (N messages)")。
**Plan 模式**(cc ≥ 0.162.43):Plan 按钮进入只读规划,被拦截的写操作聚成实时 plan 卡片
(impact 着色+风险),Approve & run 解锁并立即执行,Reject 丢弃。
**中断单轮**(cc ≥ 0.162.44):Stop 按钮/Esc 键只中断进行中的回合(取消 LLM 调用,显示
⏹ interrupted),会话与子进程存活,下条消息继续;杀进程移到 New。
**会话选择器**(0.10.0):`/sessions` 弹原生 QuickPick 列出已存会话(`cc session list`),
选中即切换续接。
**危险操作审批卡**(cc ≥ 0.162.45):confirm 级动作(危险 shell、settings `ask` 规则)不再
静默拒绝——面板弹 Approve/Deny 卡片(工具+命令+风险等级),工具阻塞等你裁决,120s 超时
回落拒绝(`CC_APPROVAL_TIMEOUT_MS` 可调);IDE 已连时文件编辑的 ask 仍优先走原生 diff。
**面板斜杠命令**(扩展 0.9.0+):输入框支持 `/new`(新会话)、`/plan`(进出 Plan 模式)、
`/approve` / `/reject`(裁决当前 plan 或审批卡)、`/stop`(中断回合)、`/help`,与按钮等价、键盘流不离手。
面板的 LLM 可经 `chainlesschain.chat.provider` / `chainlesschain.chat.model` 设置单独指定
(留空 = 跟随 CLI 自身配置)。

### 9. 结构化授权、payload union 与事件投影（0.37.92 / 0.4.119）

- **审批选择**：单次批准仍是快速路径；展开后可选「当前回合」、「当前会话」、拒绝或取消。回合/会话授权只复用 CLI 请求中绑定的 exact `capability` / `scope` / `binding`，Webview 不能扩大范围。
- **兼容性**：CLI 新协议使用 canonical `ApprovalDecision`；旧的 boolean `approval_done` 事件仍保持原形，只有 CLI 发出结构化决定时才增加 `decisionKind`，避免旧宿主被新字段误伤。
- **Team Monitor**：在 TeamMailbox v3 之外显示 canonical message/follow-up 和 custody handoff 的状态计数。消息正文/摘要、attempt/agent 身份、artifact id 与 authority digest 都不进入 Webview；元数据超限或格式不符时该可选投影失败闭合，不影响任务图。

### 10. App Server pilot（VS Code，默认关闭）

设置 `chainlesschain.appServer.pilot.enabled` 后，VS Code 可通过 SDK `AppServerPilotClient` 试用固定的 Thread/Turn 方法。该客户端不提供任意 JSON-RPC request；审批 UI 未接入时一律 canonical decline，不能回退为自动批准。pilot 失败不会绕过 CLI 权限、sandbox 或 Process Broker，也不表示所有 IDE 会话已经从现有 bridge 切换到 App Server。

## 安装

需要两样东西:**`cc` CLI**(命令行 agent) + **编辑器扩展**(桥接)。

**1. 安装/升级 `cc` CLI**(实时感知/diff 审批需 ≥ 0.162.39):

```bash
npm i -g chainlesschain@0.166.105 --registry https://registry.npmjs.org
cc --version          # 当前公开 0.166.105；该桥接路径最低 0.162.39
cc ide --help         # 确认有 ide 子命令
```

**2. 安装编辑器扩展（本轮 IDE 发布中）:**

**VS Code 及兼容编辑器**（VSCodium / Cursor / Gitpod / 通义灵码 …）

- **通过 [Open VSX Registry](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide)**。版本 `0.37.150` 正在发布，公开核验后在扩展面板搜 **ChainlessChain IDE** 安装。
  > 官方 VS Code Marketplace 暂未上架(发布受 Azure 订阅限制),所以**官方版 VS Code 里搜不到**——用上面那些兼容编辑器,或本地 `.vsix` 装(见下)。
- _（官方 VS Code）_ 不要使用 Open VSX 页面的通用 **Install** 链接（它会跳到未上架的 Microsoft Marketplace）。待版本公开后下载 [0.37.150 VSIX](https://open-vsx.org/api/chainlesschain/chainlesschain-ide/0.37.150/file/chainlesschain.chainlesschain-ide-0.37.150.vsix)，再运行 **Extensions: Install from VSIX...**。
- _（源码 / 离线）_ 从源码打本地 `.vsix` 安装：
  ```bash
  cd packages/vscode-extension
  npx @vscode/vsce package --no-dependencies
  code --install-extension chainlesschain-ide-*.vsix
  ```

**JetBrains（IDEA / PyCharm / WebStorm …）**

- **通过 JetBrains Marketplace**（`com.chainlesschain.ide`）：版本 `0.4.167` 正在发布，确认批准、上架及 ZIP 公开下载后，在 IDE 的 _Settings → Plugins → Marketplace_ 搜 **ChainlessChain IDE** 安装（2024.2+），或访问 [plugin 32208](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide-bridge)。
- 离线/源码装:`./gradlew buildPlugin` 出 `build/distributions/*.zip` → _Settings → Plugins → ⚙ → Install Plugin from Disk_。

**3. 配置大模型(首次)**:VS Code 系用**命令面板**跑 **ChainlessChain: Configure LLM**
(或 Chat 面板标题栏的 **⚙** 按钮);JetBrains 系用 **Tools → ChainlessChain: Configure LLM(配置大模型)** —— 选提供商
(火山引擎/Ollama/Anthropic/OpenAI/DeepSeek/百炼/Kimi/Gemini/Mistral/MiniMax 十预设)
→ 模型/API key/Base URL(预填默认),向导经 `cc config set` 写入
`~/.chainlesschain/config.json`(CLI 与面板共用,key 不进 VS Code 设置)并用
`cc llm test` 验证连通。Chat 面板在未配置或连接失败时也会自动弹引导卡。

**4. 验证:**

```bash
cc ide status         # 在编辑器集成终端里跑 → "In IDE terminal: yes" + 会连的端口
cc ide doctor         # 发现失败时解释原因
```

装好后,扩展会自动起一个 localhost MCP server、写发现 lockfile、并给**新开**的集成终端注入连接信息——之后 `cc agent` 在编辑器里就自动连上了(用法见下「使用示例」)。

## 系统架构

### 整体架构图（IDE-as-MCP-server）

```
┌─────────────────────────────┐         ┌──────────────────────────────┐
│  VS Code / JetBrains 扩展    │         │  cc agent (CLI, MCP client)  │
│  ┌───────────────────────┐  │  MCP    │                              │
│  │ 本地 MCP server (HTTP) │◀─┼─(HTTP)─▶│  resolveAgentMcp             │
│  │  getSelection          │  │ +Bearer │  → mcp__ide__* 工具进 loop   │
│  │  getDiagnostics        │  │  token  │                              │
│  │  getOpenEditors        │  │         │  agent 读选区/诊断、         │
│  │  openDiff (阻塞评审)    │  │         │  把编辑以 openDiff 提交评审  │
│  └───────────────────────┘  │         │                              │
│  写 lockfile ───────────────┼─────────┼─▶ ide-bridge 发现 + 自动连接  │
│  注入终端 env ──────────────┼─env──────┼─▶ CHAINLESSCHAIN_IDE_PORT    │
└─────────────────────────────┘ file    └──────────────────────────────┘
        ~/.chainlesschain/ide/<port>.json
```

- **方向 1（IDE → agent）**：扩展暴露选区/诊断 → agent 上下文。
- **方向 2（agent → IDE）**：agent 调 `openDiff` → 编辑器弹原生 diff → 用户 accept/reject → 结果回 agent。

### 传输协议：Streamable HTTP

CLI 的 MCP client 对 `sse`/`http` 都走 **POST JSON-RPC 读 `application/json`**（捕获 `Mcp-Session-Id` 头），因此编辑器 server 只需处理 POST（`initialize` / `notifications/initialized` / `tools/list` / `tools/call`），**无需持久 SSE GET 通道**。

> ⚠️ CLI client 当前**不支持 `ws` transport**（仅 stdio / http / sse），故 lockfile 的 `transport` 只接受 `sse`/`http`。

### 发现协议：lockfile

每个运行中的编辑器实例写一个 `~/.chainlesschain/ide/<port>.json`：

```jsonc
{
  "ide": "vscode", // "vscode" | "jetbrains"
  "version": 1,
  "transport": "http", // "sse" | "http"（ws 暂不支持）
  "url": "http://127.0.0.1:53690/mcp",
  "port": 53690,
  "workspaceFolders": ["/abs/ws"], // 多根工作区，数组
  "token": "<random-bearer>", // 每实例随机，localhost 鉴权
  "pid": 12345,
  "started_at": 1718000000000,
}
```

### 两层结构（以 JetBrains 插件为例）

| 层              | 内容                                                                                             | IntelliJ SDK 依赖                  |
| --------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------- |
| **协议核**      | `MiniJson` / `McpServer`（HTTP MCP）/ `LockfileWriter` / `IdeTools` / `EditorFacade`             | ❌ 纯 JDK，可独立编译 + 跨语言验证 |
| **编辑器 glue** | `IntellijEditorFacade` / `IdeBridgeService` / `IdeBridgeStartup` / `IdeBridgeTerminalCustomizer` | ✅ 需 SDK 构建                     |

VS Code 扩展同理：`mcp-http-server.js` / `lockfile.js` / `ide-tools.js` 纯 Node 无 `vscode` 依赖，`vscode-facade.js` / `extension.js` 是唯二碰 `vscode` API 的薄层。

## 配置参考

### CLI 旗标

| 旗标                | 作用                                                     |
| ------------------- | -------------------------------------------------------- |
| 默认（无旗标）      | 在 IDE 集成终端内**自动**发现并连接                      |
| `cc agent --ide`    | **强制启用**（即便检测不到终端标记，用于外部终端手动接） |
| `cc agent --no-ide` | **禁用** IDE 自动连接                                    |

> headless（`cc agent -p`）与交互 REPL（`cc agent`）行为一致。

### 环境变量

| 变量                       | 由谁设置                   | 作用                                                          |
| -------------------------- | -------------------------- | ------------------------------------------------------------- |
| `CHAINLESSCHAIN_IDE_PORT`  | 编辑器扩展（注入集成终端） | env 直连发现的端口                                            |
| `CHAINLESSCHAIN_IDE_TOKEN` | 编辑器扩展（可选）         | Bearer token（也可从 lockfile 读）                            |
| `CHAINLESSCHAIN_IDE`       | 用户                       | 手动标记"在 IDE 终端内"                                       |
| `CC_IDE_CONTEXT`           | 用户                       | `0`/`false`/`off` 关闭实时上下文注入 + 诊断回喂（工具仍可用） |
| `CC_IDE_DIAG_SETTLE_MS`    | 用户                       | 编辑后等语言服务器重新 lint 的延迟，默认 `600`，`0` 跳过等待  |

### 终端检测信号（`isInIdeTerminal`）

满足任一即视为"在 IDE 终端内"：`CHAINLESSCHAIN_IDE_PORT` 存在 / `TERM_PROGRAM=vscode` / `TERMINAL_EMULATOR=JetBrains-JediTerm` / `CHAINLESSCHAIN_IDE`。

### VS Code 扩展设置

| 设置                         | 默认   | 作用                    |
| ---------------------------- | ------ | ----------------------- |
| `chainlesschain.ide.enabled` | `true` | 是否启动桥接 MCP server |

### lockfile 字段约束

- `url` host 必须是 `127.0.0.1` / `::1`，非本地一律忽略。
- `transport` 仅接受 `sse` / `http`；未知值（如 `ws`）跳过该锁。
- `pid` 不存活**且**文件 mtime 超 30s TTL → 视为 stale 跳过。

## 性能指标

| 维度              | 表现                                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **发现延迟**      | env 直连 = 一次 env 读 + 一次文件读（亚毫秒）；lockfile 扫描 = 一次目录扫 + 每锁一次解析/校验，通常 < 数毫秒（IDE 实例数极少）                |
| **连接建立**      | 一次 `initialize` + `tools/list` 往返（localhost HTTP）；跨语言 interop 实测近瞬时                                                            |
| **工具调用开销**  | 一次 localhost HTTP POST + JSON 编解码；`getSelection`/`getDiagnostics` 受编辑器线程编组约束，非热路径                                        |
| **openDiff 阻塞** | 时长由**用户**决定（非系统）；CLI HTTP 路径**无 client 超时**（仅 stdio 有 30s），server 端置 `requestTimeout=0`/`timeout=0` 使响应挂起不被切 |
| **并发**          | server 用 cached thread pool（JetBrains）/ Node 异步事件循环（VS Code），一个阻塞的 `openDiff` 不会拖住 `initialize` 等其它请求               |
| **资源占用**      | 单个 localhost HTTP server + 一个锁文件；无后台轮询、无持久连接                                                                               |

## 测试覆盖

IDE 桥接共 **58+ 专项测试**，全部可在**无编辑器宿主**下运行：

| 测试文件                          | 数量 | 覆盖                                                                                                                                            |
| --------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `ide-bridge.test.js`              | 26   | env/扫描发现、localhost·transport·stale 过滤、多根最长前缀匹配、config 生成、`diagnoseIde`                                                      |
| `mcp-config-ide.test.js`          | 8    | `resolveAgentMcp` IDE 门控、`loadIdeMcp` 连接 + 保留名让位                                                                                      |
| `ide-command.test.js`             | 6    | `cc ide list/status/doctor`（含 token 脱敏不泄）                                                                                                |
| `vscode-ext-ide-bridge.test.js`   | 13   | **真 CLI MCPClient 驱动扩展 server**（initialize→tools/list→tools/call 全 4 工具 + 鉴权拒绝 + openDiff 阻塞回传）+ lockfile↔Phase-0 reader 往返 |
| `ide-bridge-jetbrains.test.js`    | 4    | `ide:"jetbrains"` lock 与 vscode 发现/映射一致（CLI 零改动证明）                                                                                |
| `agent-policy-mcp-config.test.js` | +1   | `--ide`/`--no-ide` 三态经 policy 白名单到达 REPL                                                                                                |
| `ide-context.test.js`             | 31   | 实时上下文模块（收集/格式化/截断/超时/kill-switch）+ headless/stream 接线 + `executeTool` 诊断回喂接线                                          |
| `ide-context-interop.test.js`     | 4    | **真扩展 MCP server ⇆ 真 MCPClient** 全链路：`<ide-context>` 渲染、write_file→诊断回传、kill-switch、死 server 降级                             |
| `ide-context-e2e.test.js`         | 2    | **真 spawn 的 `cc agent -p`**：lockfile/env 发现→Bearer 连接→捕获式假 LLM 证明选区进了模型请求                                                  |

### 跨语言 interop 实证（JetBrains）

本机无 IntelliJ SDK / 无 Kotlin 的情况下，用 `javac --release 8` 编译纯 JDK 协议核，启动 **Java MCP server**，再用**真实 Node CLI MCPClient** 驱动：列全 4 工具、调用 `getSelection`/`openDiff`、错 token 被拒 —— 全通。这证明非-Node 编辑器服务端满足同一协议（复现见 `packages/jetbrains-plugin/README.md` + `interop-smoke.mjs`）。

## 安全考虑

### 网络与鉴权

- **localhost only**：MCP server 绑 `127.0.0.1`，lockfile 的 `url` 非本地一律忽略（防远程伪造）。
- **每实例 Bearer token**：连接注入 `Authorization: Bearer <token>`，server 校验；错 token 直接 401。
- **文件权限**：锁文件 `0600` / 目录 `0700`（POSIX），防同机其它用户读 token 劫持本地 server。

### 防滥用 / fail-safe

- **保留名让位**：用户显式 `cc mcp add ide` 优先，防本地伪 `ide` 锁静默顶替用户配置。
- **openDiff 绝不自动应用**：用户 Reject 或关闭提示（undefined）一律视为拒绝，不动文件。
- **token 脱敏**：`cc ide list/status/doctor` 的 JSON 输出剥去原始 token（只留 `hasToken`），`status` 的 MCP config 头显示 `Bearer ***`。
- **transport 受限**：只接受 client 已实现且可信的 `sse`/`http`。

### 优先级（headless）

权限判定 most-restrictive-wins：settings deny → host deny → settings ask → settings allow；IDE 工具同受 `permission-rules` 治理。

## 故障排除

### 首选：`cc ide doctor`

自动连接是静默的，排查第一步永远是：

```bash
cc ide doctor          # 解释发现为何成功/失败
cc ide doctor --ide    # 以 --ide（强制）的视角诊断
cc ide list            # 列出发现到的 IDE server（token 不显）
cc ide status          # 此刻会连哪台 + 它的 MCP config（token 脱敏）
```

### 常见问题

| 现象                                               | 原因 / 处理                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `no live IDE lockfiles`                            | 编辑器扩展未运行 / 已禁用（VS Code 查 `chainlesschain.ide.enabled`）/ 锁已 stale            |
| `lockfiles present but none match cwd's workspace` | `cwd` 不在任一 `workspaceFolders` 下 → `cd` 进工作区，或 `cc agent --ide` 强制取最新        |
| 不在 IDE 终端却想连                                | 用 `cc agent --ide` 强制                                                                    |
| 锁存在但连不上                                     | 端口被占/扩展重启 → 端口变（Phase 0 启动时一次性解析，中途重启 IDE 需重跑 `cc agent`）      |
| Windows 上 workspace 不匹配                        | 真扩展写原生路径（`C:\...`）；若手写锁用了 MSYS 路径（`/c/...`）会与 `process.cwd()` 不匹配 |
| `cc mcp add ide` 后 IDE 不自动连                   | 设计如此——显式注册优先，看 WARN                                                             |

### 调试

- `cc ide doctor --json` 输出 `inIdeTerminal` / `locks[].matchScore` / `reason`，定位匹配失败点。
- VS Code：命令面板 _ChainlessChain IDE: Show Bridge Status_ / _Restart Bridge_；输出面板 "ChainlessChain IDE" 频道。
- JetBrains：Tools 菜单 _ChainlessChain IDE: Show Bridge Status_。

## 关键文件

### CLI 侧（`packages/cli/`）

| 文件                                   | 作用                                                           |
| -------------------------------------- | -------------------------------------------------------------- |
| `src/lib/ide-bridge.js`                | 发现层：env 直连 + lockfile 扫描 + 过滤 + 匹配 + `diagnoseIde` |
| `src/runtime/mcp-config.js`            | `loadIdeMcp` + `resolveAgentMcp` 第三步（门控 + 保留名让位）   |
| `src/commands/ide.js`                  | `cc ide list/status/doctor`                                    |
| `src/commands/agent.js`                | `--ide`/`--no-ide` 旗标 + 透传                                 |
| `src/runtime/policies/agent-policy.js` | 把 IDE 三态带进交互 REPL                                       |

### VS Code 扩展（`packages/vscode-extension/`）

| 文件                                        | 作用                                                  |
| ------------------------------------------- | ----------------------------------------------------- |
| `src/mcp-http-server.js`                    | Streamable-HTTP MCP server（纯 Node，无 vscode 依赖） |
| `src/lockfile.js`                           | 写/删 lockfile                                        |
| `src/ide-tools.js`                          | 4 工具（注入 editor facade）                          |
| `src/vscode-facade.js` / `src/extension.js` | 唯二碰 vscode API 的薄层                              |

### JetBrains 插件（`packages/jetbrains-plugin/`）

| 文件                                                   | 作用                                                        |
| ------------------------------------------------------ | ----------------------------------------------------------- |
| `src/main/java/com/chainlesschain/ide/*.java`          | 纯 JDK 协议核（MiniJson/McpServer/LockfileWriter/IdeTools） |
| `src/main/java/com/chainlesschain/ide/intellij/*.java` | IntelliJ glue（facade/service/startup/terminal）            |
| `src/main/resources/META-INF/plugin.xml`               | 插件清单                                                    |
| `build.gradle.kts`                                     | IntelliJ Platform Gradle 构建                               |

### 发布 / 文档

| 文件                                        | 作用                                      |
| ------------------------------------------- | ----------------------------------------- |
| `.github/workflows/ide-extensions.yml`      | 两扩展打包/发布 CI（tag + secret 双门控） |
| `docs/internal/ide-extensions-releasing.md` | 发版与维护 runbook                        |
| `docs/design/modules/98_IDE桥接对标方案.md` | 设计方案（五 Phase）                      |

## 使用示例

### 在 IDE 集成终端内（最常见）

```bash
# 装好编辑器扩展后，在 VS Code / JetBrains 的集成终端里：
cc ide status                         # 确认桥接已起、会连哪台
cc agent -p "修一下我选中的这段代码"    # 自动连接，agent 能看到选区/诊断
```

### 外部终端手动连接

```bash
cd /path/to/project
cc agent --ide -p "看下当前打开的文件有没有类型错误"   # 强制启用 + workspace 匹配
cc agent --no-ide -p "..."                          # 显式禁用
```

### 让 agent 提交一次原生 diff 评审

```text
# agent 内部调用 openDiff，编辑器弹出原生 diff：
#   左=原文（只读）  右=提案（可编辑）
# 你 Accept → 改动写入文件并返回 finalText
# 你 Reject → 文件不变，agent 收到 rejected
```

### 排查与可见性

```bash
cc ide list --json      # 机读：发现到的 server（token 脱敏）
cc ide doctor           # 解释发现成功/失败的原因
```

### 打包扩展（发布）

```bash
# VS Code
cd packages/vscode-extension && npx @vscode/vsce package --no-dependencies   # → .vsix

# JetBrains（需 IntelliJ SDK）
cd packages/jetbrains-plugin && ./gradlew buildPlugin                        # → plugin .zip
```

## 相关文档

- [Agent Protocol：单一 Schema 与多语言生成](/chainlesschain/agent-protocol) — IDE、SDK 与 native 宿主共用的 wire contract、validator 和兼容基线
- [IDE 插件使用指南](/chainlesschain/ide-plugin) — **使用篇**：Chat 面板全功能、Plan 审阅、Diff 评审、后台/协作面板、快捷键与完整设置面（本页是机制篇）
- [IDE 计划审阅与共享会话索引](/chainlesschain/ide-plan-review) — 桥接之上的 IDE 原生工作流：Plan Review 可编辑 Markdown 审阅文档（inline comments + 批准/拒绝/要求修改/重新生成）、跨 IDE 共享会话索引、`getActiveFile` 工具
- [PDH Bridge 个人数据 IDE 桥接](/chainlesschain/pdh-bridge) — **姊妹方案**：同样的 App/IDE-as-MCP-server 反转模式，把桥接搬到安卓手机的设备数据采集（module 101）
- [设计方案 · Module 98 IDE 桥接对标方案](/design/modules/98-ide-bridge) — 五 Phase 完整设计
- [`cc agent` 托管智能体](/chainlesschain/cli-agent) — agent CLI 与 `## IDE Bridge` / `## PDH 桥接` 章节
- [MCP 集成](/chainlesschain/cli-mcp) — 复用的 MCP client / 多 transport / Bearer 鉴权基建
- [Cowork 多智能体协作](/chainlesschain/cowork) — 桌面侧 worktree 批量评审（与 IDE 内增量评审互补）
- 发版 runbook：`docs/internal/ide-extensions-releasing.md`
