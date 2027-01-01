# IDE 插件使用指南（VS Code / JetBrains）

<!-- current-public-release -->

[CLI 0.166.203](https://www.npmjs.com/package/chainlesschain/v/0.166.203) 已发布。[Open VSX 0.37.238](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.238) 推荐 CLI **0.166.202**。VS Code 0.37.240 已通过宿主测试，尚未上架。商店公开版 [JetBrains 0.4.252](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1244545) 推荐 CLI **0.166.202**。JetBrains 0.4.254 已上传，等待商店审核。Microsoft Marketplace 本次未发布。 [升级指南](./cli-update-2027-01-01-203)

在同一对话里连续发送两条消息，插件会向 CLI 传递相同的任务标识。排查工具调用时，先按对话筛选记录，再按每次运行的追踪标识查看顺序。新建对话会更换任务标识。

在 VS Code 兼容编辑器的命令面板中搜索“审阅 Git 快照（只读）”。打开受信任的 Git 项目，保存文件，选择范围，可选填一个相对路径。结果显示在只读报告中。若已安装的插件没有快照命令，请在项目终端使用 `cc review --snapshot-json`。聊天中的 `/review` 仍按提示审阅工作区。 审阅可能调用收费模型，只读命令不会修改文件或发布 PR 评论。

首次安装请从[安装与首次配置](#安装与首次配置)开始。更新 CLI 后，重启 IDE 聊天宿主并在编辑器内核对实际使用的可执行文件。商店审核与 CLI 发布可能不同步，请按已安装插件的兼容提示选择 CLI。

## 重试前核对会话结果

任务历史需要 CLI 0.166.202 和 Open VSX 0.37.238 或 JetBrains 0.4.252。使用旧插件时可直接运行下方终端命令。

- 在原工作区打开会话，输入 `/task-history 1`，按时间顺序查看最多 20 条已核验的输入、审批、工具、用量和任务状态。下一页用 `/task-history 2`。终端等价命令是 `cc context <会话ID> --task-page 1`，追加 `--json` 可读取事件位置和下一页。缺少工作区归属或日志核验失败时不会返回历史。
- 收到“已接收，未再次执行”后，先确认原会话的结果。若最后一条只有审批请求，不能视为批准。查询失败时显示的是本次打开会话后上一次成功读取的时间，远端状态可能已变化。
- 用 `/mcp-tasks` 查看最近保存的远端状态、取消确认和交付进度。远端完成后仍需核对本地结果是否保存、是否交付。以上查询均不会再次提交工具。
- 用 `cc context <会话ID> --sources --json` 比较会话起始模型、最近用量记录中的模型、窗口来源和输出预留估算。用 `/requests 1` 查看逐次请求和缓存读写。缺失的计数表示未知。

## 候选版本的测试反馈和修复预览

12 月 26 日候选版本为 CLI **0.166.199**、VS Code **0.37.235** 和 JetBrains **0.4.249**。保存测试时分开显示命令结果和目标文件归属。两个插件支持 `/requests 2` 查看逐请求用量、`/mcp-tasks` 查看本地任务状态，审阅时可预览已验证的单行修改并确认应用。 [查看操作步骤与使用边界](./cli-update-2026-12-26-199)

## 编辑器内的模型配置与会话恢复

VS Code 的 LK「价格与账单」面板使用已保存的连接查询模型计价、账户余额和实际用量。报价和账单使用算力，本地 Token 估算单独显示。刷新前可在大模型配置页核对渠道和当前模型。[LK 账户配置](./cli-setup)

从 Open VSX **0.37.199** 和 JetBrains **0.4.214** 起，新聊天默认自动批准常规工具调用。用 `/normal` 切换到常规确认。组织策略、显式拒绝规则和计划批准范围继续生效。

## 历史发行与源码核对（2026-11-21）

已验证公开 **CLI 0.166.159 / Open VSX 0.37.194 / JetBrains 0.4.208**，两款 IDE 推荐 CLI .156；JetBrains 已审核公开，公开安装包已与正式候选核对。安装 `npm i -g chainlesschain@0.166.159 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`、`cc doctor`。
JetBrains **0.4.209** 已上传并等待 Marketplace 审批/上架；公开列表仍为 **0.4.208**。

LK 使用 `https://api.vv666.ai` 主地址和 `https://api.lk666.ai` 手动备用地址；OpenAI 兼容连接为 `/v1`、默认 `gpt-6.1-sol`。配套扩展可刷新公开目录，离线快照包含 `gpt-6.2-sol` 和 `gpt-6.2-astra`，聊天下拉按协议筛选；余额、动态分组价格与实际 API 账单通过已保存的 LK 连接读取，金额单位为算力，与本地 Token 统计分开。

文档核对源码 `fc49fd24e9d544352205b6785f37f560b834c574`；不可变发行来源 `2aa00100a73f9b170b719c7f79e986470643485f`。Git 标题中的“1.5.6”不代表可安装版本号，CLI 包的真实版本为 **0.166.159**。本轮不新增模型任务验收，**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。最后已核验历史客户端为 **v5.0.3.145**，旧安装包源目前返回 404，不能视为当前可下载；本轮不发布 PC/mobile 安装包。

[本轮安装与故障排查](./cli-ide-update-2026-11-21-159) · [设计与发行边界](https://design.chainlesschain.com/release-runtime-update-2026-11-21-159.html)。后续带日期记录保留各自历史范围。

## 历史发行核对（2026-11-15）

CLI **0.166.150** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/43642085522)，准确源码的完整 CLI CI / Strict Sandbox、公开包字节及签名来源均已核验。Open VSX **0.37.189** 已公开且与正式 VSIX 一致；JetBrains **0.4.204** 已公开核验。两款插件推荐 CLI **0.166.150**。

安装 `npm i -g chainlesschain@0.166.150 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`、`cc doctor`。在 `cc setup`、`cc ui` 或 IDE「配置大模型」选择 LK 渠道；已保存渠道（含火山）的 Key 会在切回时恢复，LK 主备和协议共用 Key。账户入口可刷新动态价格、余额、Key 额度和实际 API 账单，金额单位为“算力”，与本地 Token 估算分开展示。

[本轮安装、渠道状态与使用限制](./cli-ide-update-2026-11-14-150)。桌面源码已支持加密连接历史和账户查询，PC/mobile 公开安装包仍为 **v5.0.3.145**。Microsoft Marketplace 未由本批标签发布；既有生产权限和自动晋升边界保持。

## 历史发行核对（2026-11-14）

CLI **0.166.149** 已通过准确提交的 CLI CI **76/76**、Strict Sandbox **6/6** 和 [Actions OIDC 发布回读](https://github.com/chainlesschain/chainlesschain/actions/runs/43475425890)，公开 npm 包与正式制品逐字节一致。Open VSX **0.37.188** 已公开且与正式 VSIX 字节一致，推荐 CLI **0.166.149**。JetBrains **0.4.203** 推荐同一 CLI，已通过完整正式门禁并上传，待商店审核及公开下载核验。

当前已核验公开 JetBrains **0.4.202** 推荐 CLI **0.166.148**。安装新版本前以[当前升级与渠道状态](./cli-ide-update-2026-11-13-149)为准，升级后重启聊天宿主并运行 Doctor。Microsoft Marketplace 本轮仍不发布；PC/mobile 公开版保持 **v5.0.3.145**。自进化生产权限和运行时证据仍未具备，自动晋升 **HOLD**，本轮没有新增模型任务验收。

## 历史公开发行（2026-11-10）

CLI **0.166.146**、Protocol **0.1.13**、Agent SDK **0.2.18** 和 Memory Kernel **0.1.12** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/42758119265)，公开 npm 版本已核验。发行源码为 `daafda2cf7790580467dae8ce006ceaa1285d3b4`；官方工作流已完成准确源码门禁、公开字节与来源验证、仅 registry 的子包依赖安装。Session Core 保持 **0.3.27**。

配套 Open VSX **0.37.185** 与 JetBrains **0.4.199** 均已公开核验，两端推荐 CLI **0.166.146**。VS Code 兼容编辑器可通过 Open VSX 或版本化 VSIX 安装；Microsoft Marketplace 仍未发布。PC/mobile **v5.0.3.146** 尚未完整发行，公开客户端仍为 **v5.0.3.145**；Android 内置 CLI 版本对齐和全部产品资产核验完成前，不推荐 .146 客户端下载。IDE 发布、其他平台构建成功或 Android bundle 刷新任务启动，都不等于客户端已公开。

安装公开 CLI：`npm i -g chainlesschain@0.166.146 --registry https://registry.npmjs.org`，重启 CLI / IDE 宿主后运行 `cc --version`、`cc doctor`。[11-10 安装与升级指南](./cli-ide-update-2026-11-10-146)列出渠道、准确源码和客户端限制。本次发行不扩大多语质量、完整生命周期或付费准入结论；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。

## 历史公开组合与主线核对（2026-11-09）

公开组合 **CLI 0.166.145 / Session Core 0.3.27 / Open VSX 0.37.181 / JetBrains 0.4.198**，两款 IDE 推荐 CLI .145。Open VSX 下载突破 **7 万+**（项目方确认）。PC/mobile 仍为 **v5.0.3.145**；源码产品 .146 与 VS Code .182 不作为已发布下载推荐。

主线 `c34a664f42` 完善模型实际输入诊断、REPL 恢复、MCP Tasks、Memory、宿主故障定位和持久计费窗口。它们按各自源码及证据范围判断，不全部归入公开 .145。CLI .145 已含 `goal transfer-to-project`；原生导入需匹配新桌面并显式确认。发行源 CLI CI **75 成功、1 跳过** / Strict Sandbox **6 成功**；文档更新不新增模型任务验收。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留，历史 **2/4** 等成绩不合并为当前版本成绩。

[当前升级指南](./cli-ide-update-2026-11-09-145)。以下日期与版本段落保留历史范围。

<!-- docs-code-git-sync-2026-10-30 -->

> 2026-11-03 按 `main@d62866538c` 核对：公开 CLI **0.166.140** 修复损坏工具参数拒绝后的续接及可信图片/推理摘要误判；Open VSX **0.37.176** 已公开，JetBrains **0.4.193** 已上传但公开可用性未核验，当前已核验商店版 **0.4.192** 仍推荐 CLI **0.166.139**。客户端 **v5.0.3.144** 独立公开。后续读取恢复提示与 Web Panel bundle 修复不在 CLI .140 的不可变发行源中。火山 .140 全量 36+9 最终成绩尚未核验；历史 .138 **2/4**、原冻结项目 **41/45** 和跨版本修复项目的 Sol **45/45** 分别保留。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 不变。 安装、重启与诊断见[当前升级指南](./cli-ide-update-2026-11-03-140)。

CLI / Open VSX 发行源为 `e42ea07b6d`，JetBrains 为 `ef13d5238e`。公开 .138 四项复验 **2/4**，verify-08 与 verify-36 作者阶段轮次耗尽仍失败；历史 **41/45** 和前轮 .137 **0/5** 分别保留。下方带版本的段落保留各自历史范围。

## 0.166.132 配对的使用边界（历史）

升级 CLI 和插件后重启聊天宿主，使用 Doctor 核对实际 CLI 路径，避免会话继续加载旧进程。默认模型和已有会话模型配置不会被自动迁移；精确 `gpt-6.1-terra` 已有官方 Responses 合同支持，但目标账号可用性与真实账单仍需单独核验。

显式独立 Goal 验证通过 CLI `--goal-condition "verify:<manifest.json>"` 使用，先准备可信检查计划；它不是 IDE 默认模型 Goal 或 `--review-changes` 的自动升级，也不会自动接入 native generation。完整示例见[代理模式](./cli-agent)。

会话压缩后会重新读取目标工作区的项目规则与导入指令，运行中获准连接的 MCP 目录可在后续回合被发现，子任务仍受显式继承与独立发现缓存约束。Memory 和 Skill 取消继续区分已提交效果与尚未完成工作；停止后应核对实际状态，不据界面按钮认定所有外部 I/O 已回滚。

准确源码的发行门禁及公开归档回读已完成；完整性能 SLO、语义质量、真实原生模型任务和付费准入不是同一验收。累计任务仍为 **34/45**，历史未知请求与 `NOT_PAID_READY / NOT_ADMITTED / HOLD` 保留。见[升级指南](./cli-ide-update-2026-10-30-132)与[运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-10-30-132.html)。

## 0.37.166 / 0.4.183：模型配置与会话覆盖

VS Code 与 JetBrains 共享 CLI 的模型入门推荐目录，配置读取结果区分 `configured`、`unconfigured` 与 `unavailable`。遇到读取失败先检查 CLI 路径、配置目录和 Doctor，再重试；不要按“未配置”覆盖已有设置。推荐目录的 `runtimeVerified` 与 `accountVerified` 均为 `false`，选择预设不等于验证了当前账户。

在 IDE 聊天输入框中使用 `/model` 查看当前选择，`/model <model-id>` 设置本会话覆盖，`/model --default` 恢复共享默认。覆盖只影响当前会话，不重写全局默认或其他会话；新选择对后续请求生效，已在执行的请求继续使用原配置。模型 ID 最长 256 字符，需通过入口的字符校验。

配置状态读取不发送推理请求；显式连接测试会发送受原有预算约束的模型请求，可能产生费用。OpenAI 协议按能力配置使用相应编解码，错误和已知用量继续返回。

> 2026-10-18 实时核对：npm CLI **0.166.106**、Open VSX **0.37.151** 已公开，Open VSX 推荐 CLI `.106`，发行提交 `dca47fd91a`。JetBrains 当前已核验公开 **0.4.167**，仍推荐 CLI `.105`；`.168` 的公开上架与下载待核验。公开 `.105/.150/.167` 任务补测已收齐生成与独立验收各 **20/20**，新增 **6** 项候选及全流程通过；跨版本累计候选合格交付 **31/45**（普通 **26/36**、首次 **5/9**），剩余 **14** 项。`.106/.151/.168` 新轮模型补测尚未运行，累计覆盖不等于新版单轮成功率。Microsoft Marketplace 未发布。

详见[当前升级指南](./agent-platform-release)。以下带日期记录为历史快照。

> 2026-10-15 历史版本：Open VSX **0.37.145** 配对 CLI **0.166.101**；JetBrains Marketplace 列出 **0.4.162**，源码候选 `.163` 尚待公开核验。草稿恢复与连接诊断见[最新指南](./cli-ide-update-2026-10-15)。以下带日期的早期记录保留历史范围。

> 2026-10-13：CLI **0.166.100** 与 Open VSX **0.37.144** 已公开，发行源码 `6a8db627c8`，文档核对主线 `283634169a`。JetBrains **0.4.162** 已上传，公开上架与下载待核验；已核验公开 **0.4.161** 推荐 CLI `.99`。Session Core **0.3.19**、Kernel **0.1.9**、SDK **0.2.14**、PDH **0.4.64** 与产品 **v5.0.3.140** 保持独立版本。 参见[本轮升级与诊断](./cli-ide-update-2026-10-13)。正式 36+9 保持 **NOT_RUN**，完整 native review 为 **NOT_ADMITTED**，自动晋升 **HOLD**；预算 PR #436 未进入本次发行，仍为 **NOT_PAID_READY**。

## 历史安装与升级记录（CLI 0.166.150） {#安装与升级}

CLI **0.166.150** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/43642085522)，准确源码的完整 CLI CI / Strict Sandbox、公开包字节及签名来源均已核验。Open VSX **0.37.189** 已公开且与正式 VSIX 一致；JetBrains **0.4.204** 已公开核验。两款插件推荐 CLI **0.166.150**。

安装 `npm i -g chainlesschain@0.166.150 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`、`cc doctor`。在 `cc setup`、`cc ui` 或 IDE「配置大模型」选择 LK 渠道；已保存渠道（含火山）的 Key 会在切回时恢复，LK 主备和协议共用 Key。账户入口可刷新动态价格、余额、Key 额度和实际 API 账单，金额单位为“算力”，与本地 Token 估算分开展示。

[本轮安装、渠道状态与使用限制](./cli-ide-update-2026-11-14-150)。桌面源码已支持加密连接历史和账户查询，PC/mobile 公开安装包仍为 **v5.0.3.145**。Microsoft Marketplace 未由本批标签发布；既有生产权限和自动晋升边界保持。

## 重复调查与证据总结（公开 .93）

历史能力（CLI 0.166.93 起，0.166.96 继续包含）：公开 CLI 0.166.93 已包含重复 Git/GitHub 和 IDE 证据调查保护。有效进展重置相关重复状态；持续读相同证据时先给恢复指引，再提供一次禁止工具的总结机会，回答原问题并保留未知项。继续请求工具会以 CC_AGENT_INSPECTION_STALLED 结束，不标为任务成功。此修复已进入 CLI 0.166.93；按配对 IDE 版本升级并重启聊天宿主。

git merge-base --is-ancestor 退出码 1 是合法的 predicateResult:false，表示不是祖先；源码进展跟踪器保留它，避免误判为工具失败。见[最新设计](/design/governance-runtime-update-2026-10-08)。

## 图片草稿、长回复与诊断

粘贴或拖入图片后等待宿主验证与保存确认，分别检查文本和附件状态；验证失败时移除附件或换用符合限制的文件。切换会话、Reload Webviews 或重启后，确认恢复内容，再手动发送。恢复不会自动提交，旧页面或迟到 ACK 不能覆盖新页面草稿。

公开版使用有界文件快照、图片文件身份核对与解码预算，包含 Windows 长路径暂存修复；JetBrains 诊断 debounce/flush 重复提交的竞态修复已公开。长回复保持选区与向上阅读位置，结束后格式化，有选区时延后格式化。

## 公开版：Doctor 与慢初始化

公开 VS Code `0.37.135` / JetBrains `0.4.153` 提供基于实际会话能力的诊断：先检查版本和推荐 CLI，再区分 confirmed 与 degraded/unconfirmed。尚无会话观察时，静态配置不能证明功能实际可用；启动聊天宿主后重跑 Diagnose Bridge，检查报告中的会话能力和故障原因。

初始化超过 30 秒时继续等待，最多 120 秒；期限内握手完成才按当前会话提交。超时保留文本与附件草稿并取消本次提交，迟到 init 不补发。升级 CLI 后重启宿主；仍未就绪时保留草稿并查看诊断，检查实际会话诊断后再重新发送。见[最新设计](/design/agent-runtime-update-2026-10-05)。

## 公开版：JetBrains CLI 身份诊断与显式采集

JetBrains `0.4.153` 源码会检查发现的命令输出首个非空行是否以可选 v 和三段数字版本开头（允许后续说明）；系统 C 编译器也可能叫 `cc`，发现同名命令不代表 CLI 已安装。显式路径无效时不会自动切换 managed CLI。出现发现或版本探测错误时，在设置中明确选择 ChainlessChain CLI 路径，或按安装/修复提示配置后重试；设置页会显示探测状态。该改动已进入公开 Marketplace `0.4.153`。协议/UI 采集仍默认关闭，须显式配置。Open VSX `0.37.135` 已公开流式诊断边界、选区替换与过期帧修复；JetBrains `0.4.153` 标签发布成功，公共 API 确认批准公开并推荐 CLI `0.166.90`。源码诊断采集使用隔离 profile 与受控 peer，结果记录 commit、dirty 状态和关键文件 SHA-256，不证明公开 npm 安装或真实账号调用。

## 权限与评估边界

IDE 读取 CLI 投影并提交审阅决定，不持有 CLI writer、Skill 路由、评估或发布权限。公开 CLI 的显式 Linux 持久权限宿主需管理员配置；跨进程/Worker 为 100 ms 轮询，清理成功后才发接收方停止回执。普通 CLI 不自动开启；Windows/macOS 与任意外部编辑没有同等保证。下方带版本与日期的功能记录保留历史范围。

## 概述

ChainlessChain IDE 插件是 `cc` CLI 在编辑器内的完整工作台，由两层能力组成：

1. **桥接层（IDE-as-MCP-server）**：插件在编辑器内起一个 localhost MCP server，把选区、诊断、打开的文件、原生 diff 评审等编辑器能力暴露为 `mcp__ide__*` 工具；任何在集成终端里跑的 `cc agent` 自动发现并连上。桥接机制详见姊妹篇 [IDE 桥接](/chainlesschain/ide-bridge)。
2. **工作台层（本文重点）**：Chat 面板（多标签会话、流式回复、Plan 模式、审批卡、图片粘贴）、Plan Review 可编辑审阅文档、原生 Diff 评审（hunk 级部分接受 + 行锚点批注 + 用户修订回读）、CodeLens / 快速修复 / ghost-text 补全、App Preview、后台代理 / 团队监控 / 远程控制 / Worktree 任务等一整套面板。

两端严格遵循**纯核 + 胶水**分层：协议与业务逻辑是零编辑器依赖的纯模块（VS Code 侧纯 Node、JetBrains 侧纯 JDK），可在无编辑器宿主下测试并做过跨语言 interop 实证；只有薄薄一层 glue 碰编辑器 SDK。因此双端功能面长期保持对齐，会话经**共享 IDE 会话索引**（`~/.chainlesschain/ide/session-index.json`）跨 IDE 可见、可续接。

## 2026-09-27 运行时与决策边界更新

升级 CLI `0.166.77` 后，Git/CI 查询、保存日志解析和仓库调查会统一计入进度，避免包装命令绕过无进展恢复；上下文压缩保留已收集证据。Windows Bash 源码通过 stdin 执行，避免 Git Bash/WSL 误解本机临时路径。本版保留评测模块循环导入和并发文件锁交接修复，并将可选 Skill 决策请求与响应各限制为 256 KiB，未知模型用量不产生建议且阻断同一耐久会话后续决策调用。命令审批与沙箱边界保持不变。PM 效果计划和签名评测由 CLI/可信宿主管理，IDE 不获得评测或晋升 authority。

## 长任务、大文件与聚焦恢复

普通交互和无人值守任务默认不限模型轮次。IDE 的显式轮次、费用和会话设置继续生效。在集成终端也可以直接提交普通任务。

```bash
cc agent -p "逐个检查模块并更新迁移说明"
```

VS Code / VSCodium 扩展 `0.37.118` 支持 `chainlesschain.chat.maxTurns`。默认 `0` 跟随 CLI 交互默认；设为正整数可限制每条消息的模型轮次。设置改变后在下一个空闲回合重启聊天宿主并保留会话历史，不会打断正在执行的任务或待处理审批。它是 VS Code 设置，JetBrains `0.4.138` 没有同名设置。CLI `0.166.77` 继承读取游标恢复、重复输出抑制、长时间探索后的聚焦恢复、浏览器动作治理、可靠 Stop、受治理演进部署配置与默认关闭的 TypeSafe/Laya/System One 决策接入，并修复本地决策截止的观察与未知用量结算；IDE 交互会话仍不启用该决策模式。

当 IDE 显示 `Repeated file reads or identical large command outputs` 时，`0.166.77` 继承恢复暂停与真实观察分离的行为，不再将控制结果计入产生暂停的重复读取/输出计数；已知目标仍可用显式小范围继续读取。真正重复整段输出、无关远端枚举或连续六次真实无进展仍会停止，并明确保留“任务未完成”状态。

大文件按字节和行游标读取，超长 Unicode 单行也可以续读。上下文压缩保留最近读取位置；已读且未变化的页可复用，文件修改后缓存失效。因此续读不会把尚未读取的范围标成已读。慢命令运行时会话心跳继续处理；撤销或接管会话后，原宿主不能继续写入。

若任务提前结束，检查实际停止原因、`--max-turns`、`CC_ITERATION_BUDGET`、费用/会话预算及审批状态。升级 CLI 后重启 IDE 聊天宿主，使新进程加载新版运行时。模型上下文和显式预算继续生效。

## 安装与首次配置

需要两样东西：**`cc` CLI** + **编辑器插件**。

### 1. 安装 / 升级 `cc` CLI

```bash
npm i -g chainlesschain@latest --registry https://registry.npmjs.org # Node ≥ 22.12.0
cc --version
cc ide --help               # 确认有 ide 子命令
```

### 2. 安装编辑器插件

**VS Code 及兼容编辑器**（VSCodium / Cursor / Gitpod / 通义灵码 …）

- 通过 Open VSX 安装扩展 ID `chainlesschain.chainlesschain-ide`。配套版本及公开下载状态以发行记录为准。[Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide) · [本轮升级指南](./cli-ide-update-2026-12-18-191)
- 官方 VS Code 可下载商店已核验版本的 VSIX，再运行 **Extensions: Install from VSIX...**。

**JetBrains（IDEA / PyCharm / WebStorm / GoLand …，2024.2+）**

- 插件 ID 为 `com.chainlesschain.ide`。通过 _Settings → Plugins → Marketplace_ 搜 **ChainlessChain IDE**，按发行记录核对可下载版本。[JetBrains Marketplace](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide-bridge) · [本轮升级指南](./cli-ide-update-2026-12-18-191)
- 本地源码安装：`./gradlew buildPlugin` 生成 `build/distributions/*.zip`，通过 _Settings → Plugins → ⚙ → Install Plugin from Disk_ 安装；本地构建不是商店公开归档。

IDE 只提交审阅决定、读取有界投影，不拥有 CLI writer、评测、发布或 Skill 执行 authority。TypeSafe/Laya/System One 决策仍仅限耐久、单 prompt、headless CLI。下方带版本与日期的能力说明保留历史首次核对范围。

### 3. 配置大模型（首次）

- **VS Code**：命令面板跑 **ChainlessChain: Configure LLM**（或 Chat 面板标题栏 ⚙ 按钮）。
- **JetBrains**：**Tools → ChainlessChain: Configure LLM**。

向导列出十余家预设提供商（火山引擎 / Ollama / Anthropic / OpenAI / DeepSeek / 百炼 / Kimi / Gemini / Mistral / MiniMax …），选提供商 → 填模型 / API key / Base URL；普通配置经 `cc config set` 写入，schema secret 经 `cc config set-secret` 的隐藏输入与 OS 凭据库（或 owner-only fallback）保存，**key 不进 IDE 设置，也不再写入普通配置字段**。最后用 `cc llm test` 验证连通。图片识别用的视觉模型经 **Configure Vision Model** 单独配置。Chat 面板在未配置或连接失败时也会自动弹引导卡。

### 4. 验证

```bash
cc ide status       # 在编辑器集成终端里跑 → "In IDE terminal: yes"
cc ide doctor       # 发现失败时解释原因
```

装好后插件自动起桥接 server、写发现 lockfile、给新开的集成终端注入连接信息——之后不管是 Chat 面板还是终端里的 `cc agent`，都自动带上编辑器感知。

### 5. 使用 Skill 自进化工作台

IDE 插件不会自动生成或激活 Skill，它只消费 CLI/部署宿主提供的受治理投影。正式证书签发前，VS Code/VSCodium 与 JetBrains 的 **Configure Skill Evolution** 页面可选择测试部署宿主模块并一键生成/刷新明确标记的 TEST 环境；正式 descriptor 与 trust root 到位后，可从同一页面一键安全轮换为正式受管配置。该入口不会生成生产密钥，也不会解除 automatic promotion `HOLD`。完整的开启方式、替换步骤、profile 示例、候选触发、审核步骤和存储说明见[受治理的 Skill 自进化：IDE 插件如何使用](/chainlesschain/governed-skill-evolution#ide-插件如何使用-skill-自进化)。

最便捷的开启方式是使用插件内置配置页：

- VS Code/VSCodium：命令面板运行 **ChainlessChain: Configure Skill Evolution**，选择签名 descriptor 和 Ed25519 trust-root 公钥，点击“校验、保存并启用”。
- JetBrains：打开 **Settings → Tools → ChainlessChain IDE**，点击 **Governed Skill evolution**；也可从 Tools 菜单直接打开同名配置窗口。

两端调用同一个 CLI 校验与 owner-only profile，不在 IDE 设置中保存私钥。配置窗口可刷新签名状态、启用或停用；“启用”不会自动批准或发布候选，active promotion 始终保持 `HOLD`。

**VS Code / VSCodium** 有两种连接方式：

- 推荐由管理员提供 governed Workbench profile，并把机器级设置 `chainlesschain.evolution.workbench.profile` 指向该 JSON 的绝对路径。运行 **ChainlessChain: Evolution Workbench** 时也可从“配置演化工作台”选择 profile。
- 不配置 profile 时，可开启 `chainlesschain.appServer.pilot.enabled=true`，但还必须让 VS Code 进程继承签名 deployment descriptor 和 trust root。该设置只开启传输，不授予审核或发布权限。

**JetBrains** 无需 App Server pilot：插件直接运行 `cc evolution workbench ... --json`。在上述配置窗口保存后，从 **Tools → ChainlessChain：演化工作台** 进入即可。

候选仍由受治理 CLI/Agent/调度器产生。需要手动合成时，在具有 `learning` authority 的集成终端运行 `cc learning synthesize --json`，然后回 Workbench 刷新。Workbench 中先看 Evidence/Diff 和版本比较，再对 `pending` 候选填写理由并 Approve/Reject；批准不等于 active，Pilot/Promotion 仍由 CLI 宿主裁决。

## 核心特性

### 1. Chat 面板（编辑器内对话）

侧边栏（VS Code：Activity Bar → ChainlessChain IDE → Chat；JetBrains：右侧 **ChainlessChain** 工具窗）直接和 agent 对话，内部为每个会话维护一个长驻 `cc agent` stream-json 双工子进程：

- **多会话标签页**：每个 tab 独立进程，随开随切；标签、resume id、审批模式、思考档位**跨 IDE 重启持久化**，首条消息自动命名标签；**Reopen Closed** 按标题 / 日期搜索重开已关会话。
- **任务记录与新会话接力（VS Code 0.37.118 / JetBrains 0.4.138）**：运行事件自动写入 Context/Memory Kernel 检查点并投影为有界 `WORKLOG.md`。VS Code `↗` / **Continue in New Conversation with Task Notes** 与 JetBrains **Continue in new chat** 会先保存，再把已校验历史交给独立新会话；不复制完整聊天或临时权限。完整说明见[任务记录用户文档](/chainlesschain/ide-task-worklog)。
- **PM readiness 与恢复链（VS Code 0.37.118 / JetBrains 0.4.138）**：只读展示 CLI-owned 的预算、签名 authority、SQLite seal、transition recovery 与 snapshot-store 配置状态。插件不接收 runner、grader、数据库字节、Ledger 或 durability authority；`readyForExecution:false` 与 automatic promotion `HOLD` 仍是预期结果。
- **流式渲染**：逐 token 回复 + 实时工具调用轨迹；XSS 安全的 Markdown 渲染（代码块 / GFM 表格 / 任务列表），代码块带 **Copy / 插入编辑器** 按钮。
- **扩展思考**：`/think`、`/ultrathink`、`/think-off` 三档，推理过程以可折叠暗色块实时展示。
- **图片 / 视觉**：Ctrl/Cmd+V 粘贴截图或拖拽图片（单条最多 4 张），走独立视觉模型。
- **`@` 提及**：文件（排序下拉）、`@folder/`（递归目录树）、**类 / 方法符号**（按符号名找文件）、`@terminal`、`@selection` / `@diagnostics`；支持 `@file#L5-10` 行区间引用。
- **审批卡与提问卡**：危险动作（危险 shell、settings `ask` 规则）弹 Approve/Deny 卡片阻塞等裁决（默认 120s 超时回落拒绝）；agent 拿不准时经 `ask_user_question` 弹单选 / 多选 / 自由文本卡而不是瞎猜。
- **结构化授权（VS Code 0.37.93）**：单次批准仍是快速路径；展开后可选当前回合、当前会话、拒绝或取消。回合/会话 grant 只采用 CLI 请求中的 exact capability/scope/binding，Webview 不能扩权。
- **用量与重试可视化**：工作中实时 token 计数、回合结束 `in→out` 汇总、迭代预算预警、常驻**上下文窗口占用指示条**；CLI `0.162.184+` 还提供真实工具耗时、同轮观测重试，以及不含密钥/参数的流式 LLM retry 原因和实际 provider/model。CLI `0.166.49` / VS Code `0.37.99` 源码候选进一步使用实际请求窗口和主模型调用用量，排除子 Agent/语义压缩归因；回退值显示 `estimated`，完成状态保留 cache read/write。
- **后台 tab 信号**：非活动标签回合完成亮绿点、等待审批亮蓝点 + "Show" 提示，不抢焦点。
- **Context Center（VS Code 0.37.54+ / JetBrains 0.4.90+）**：只读展示 CLI-owned context envelope、included source、scope、freshness、token allocation、symbol/file evidence、Git diff、项目记忆、bounded diagnostics 与 metadata-only MCP resource evidence。未知、超限、跨版本或不可用来源显式失败闭合，不把 MCP payload 或凭据值复制进 IDE 投影。
- **权限与 Side-effect Center（VS Code 0.37.54+ / JetBrains 0.4.90+）**：解释 workspace-scoped authority、实际 filesystem/network/process/runtime/credential-name 资源、irreversibility、decision source、call chain、recovery coverage 与 unresolved resource。IDE 创建/撤销临时规则时只执行 CLI 提供、绑定 authority generation/rule revision 的 exact argv，不直接编辑 authority store。
- **Governed Automation Center**：展示 CLI-owned versioned flow/Routine projection、scope、execution preflight 与 history；run-now、失败重试、pause/resume、disable/delete 和 Routine create/edit 都会在确认前重读 revision，并只执行 CLI 提供的 exact argv。过期投影失败闭合，IDE 不直接写权威存储。
- **CLI-owned Sessions Workbench（公开版 VS Code 0.37.93 / JetBrains 0.4.120）**：会话列表只消费 CLI 生成的 immutable projection revision；resume、attach、delivery 与 remote-control 动作必须由该 revision 明确声明，过期按钮失败闭合。公开版显示跨会话消息的 delivered/refused/full/expired 结果，并包含分组、多选批量移动与 Focus View。
- **Evolution Workbench、部署配置与 Skill Retrieval（VS Code 0.37.93 / JetBrains 0.4.120）**：双端展示候选、证据、完整分页版本比较和检索排序，并通过 CLI 验签、保存或暂停部署 profile。IDE 不持有 mutation authority 或治理私钥，陈旧 revision、签名失败或摘要不一致时失败闭合。
- **生成事件与无正文协作投影（VS Code 0.37.93 / JetBrains 0.4.120）**：双端使用 Schema 生成的 known-event 类型并保留未知未来事件；VS Code 额外显示 canonical message/follow-up 与 custody handoff 计数。malformed、oversize 或 duplicate 可选投影失败闭合，发送、接收、ACK 与 handoff authority 始终留在 CLI-owned agent bridge。
- **可恢复交付与 rewind timeline（VS Code 0.37.50 / JetBrains 0.4.86）**：交付覆盖 GitHub、Gitee、configured remote 与 manual handoff，每步要求显式确认并校验 result/effect digest；`/rewind` 展开为绑定 session、workspace、repository head、checkpoint revision 与 manifest digest 的 detail/restore/fork 流程。
- **编辑器内联聊天与 ARM64 宿主门（VS Code 0.37.50）**：在当前选区旁打开独立浮层会话，逐字流式响应，代码块可复制、插入或替换；Explain / Refactor / Fix / Generate Docs / Generate Tests 六个 command 已进入 canonical IDE capability manifest。stable/minimum × 三系统 ARM64 的真实宿主与双端共享聚合证据继续保留。

**面板斜杠命令**（双端一致，输入 `/` 有自动补全）：

| 命令                                | 作用                                          |
| ----------------------------------- | --------------------------------------------- |
| `/new` / `/stop`                    | 新会话 / 中断当前回合（子进程存活）           |
| `/sessions`                         | 会话选择器（合并 CLI + 双 IDE 会话索引）      |
| `/plan` `/approve` `/reject`        | 进出 Plan 模式 / 裁决计划或审批卡             |
| `/review`                           | 审查当前未提交 git diff                       |
| `/rewind` / `/retry`                | 回退到检查点 / 重试上一轮                     |
| `/compact` / `/expand`              | 手动压缩 / 展开历史                           |
| `/cost` / `/context`                | 本会话花费 / 上下文占用                       |
| `/auto` `/bypass` `/normal`         | 切换审批模式（状态栏有指示）                  |
| `/think` `/ultrathink` `/think-off` | 扩展思考档位                                  |
| `/handoff`                          | 把会话交接给后台代理（`cc agent --bg`）继续跑 |
| `/help`                             | 命令帮助                                      |

### 2. Plan 模式与计划审阅

- **Plan 模式**：只读规划，被拦截的写操作聚成实时 plan 卡片（impact 着色 + 风险），Approve & run 解锁执行。
- **Plan Review 可编辑审阅文档**：计划以真实 Markdown editor tab 打开，每个条目自带 `comment:` 行可逐条批注，四个动作——**Approve / Reject / Request changes / Regenerate**；批准与拒绝把**审阅快照（含你的全部批注）写回会话转录**供审计回放。详见 [IDE 计划审阅与会话索引](/chainlesschain/ide-plan-review)。

### 3. 原生 Diff 评审（agent 改文件的安全闸）

agent 的文件编辑不直接落盘，而是弹**编辑器原生并排 diff**（左=原文只读 / 右=提案**可编辑**），阻塞到你裁决：

- **Accept**：右栏最终文本写盘——**你在 diff 里顺手改过的内容就是最终落盘的内容**，且 agent 能通过 `userAmendments`（-/+ 行级修订摘要，cc ≥ 0.162.157+）看到你改了什么。
- **Pick hunks…**：hunk 级部分接受，勾选的应用、未勾选的保留原文，Esc / 全不选 = 不写（fail-safe）。
- **Request changes…**：inline 批注发回 agent 要求修改；JetBrains 侧（0.4.55+）支持 **`12:` / `12-15:` 行锚点前缀**（全角冒号也认），批注精确挂到代码行。
- **Reject / 关闭标签**：文件不动（**绝不自动应用**）。
- **多文件批量评审**（`openMultiDiff`）：一次改动多个文件时打开批量视图，Accept all / 挑子集 / Reject。
- VS Code 快捷键：`Ctrl/Cmd+Enter` 接受、`Ctrl/Cmd+Shift+Backspace` 拒绝；并发多个评审 tab 可堆叠，裁决后过期 tab 自动关闭。

settings 权限规则对 `Write`/`Edit` 配了 `ask` 且在交互会话时，终端 y/N 确认自动升级为这套原生 diff 评审（`CC_IDE_DIFF_APPROVAL=0` 关闭）。

### 4. 编辑器智能

- **CodeLens**：函数 / 方法 / 类上方 ✨ **Explain / Refactor** 一键入 Chat（可关）。
- **快速修复**：诊断行上 **Fix with ChainlessChain**（VS Code 灯泡 / JetBrains Alt+Enter intention），把报错上下文种进 Chat。
- **右键菜单**：Explain Selection / Refactor Selection / Insert File Reference（`@file#L5-10`）。
- **Ghost-text 行内补全**：`Alt+\` 手动触发保持不变；当前公开版可另行启用默认关闭的自动路径。自动请求等待 650ms、继续输入即取消，按 exact context 去重并缓存，独立限制每小时请求数/上下文字数以及单次输出行数/字符数；超过 5 秒或质量不足时静默丢弃，不阻塞编辑。
- **项目记忆**：Generate Project Memory 生成 `cc.md`；Show Project Memory Files 查看记忆链（`cc.md` / `CLAUDE.md` / `AGENTS.md`）。
- **App Preview**：自动找 dev script 起服务、探测 URL，VS Code 嵌 Simple Browser / JetBrains 嵌 JCEF 面板，支持 HMR、崩溃恢复、一键 Restart，Stop 杀整棵进程树。

### 5. 实时上下文与诊断回喂（自动感知）

- **提交时自动共享**：每次发消息自动携带活动文件、打开的标签、选区（`<ide-context>` 块，只进在途消息不进持久化）。
- **编辑后诊断回喂**：agent 改完文件，等语言服务器消化（默认 600ms）后把新的 error/warning 附回工具结果——agent 在同一循环内看到自己刚引入的报错并修掉。
- **终端上下文**：`getTerminalOutput` 让 agent 读最近的终端命令 / 输出 / 退出码（VS Code 需 1.93+ shell integration；JetBrains 读终端缓冲）。
- **质量上下文 (`cc-ide-quality/v1`)**：有界发送最近测试结果、覆盖率摘要与调试器状态，并携带 Context v2 新鲜度元数据；过期快照会被标注而不是伪装成当前状态。
- **Notebook 实际上下文**：VS Code 侧 Jupyter 执行使用当前 notebook / cell 的真实上下文，不再只按普通文本编辑器推断。
- 总开关 `CC_IDE_CONTEXT=0`（IDE 工具本身仍可被显式调用）。

### 6. 插件生命周期与供应链信息

“Manage Plugins & MCP” 由 CLI runtime 执行实际变更，IDE 不维护第二份插件状态：

- 按 `user / project / local` scope 启用或禁用插件。升级先在 staging 重新校验 manifest 与签名 SBOM，再原子激活；复制、加载、post-install 或新增 capability 未获同意时自动恢复旧版本。
- IDE 解析受控的 `activated / rolled_back / unchanged` 结果，只在确认激活后重载当前会话；扩大 capability 前先展示新增能力并要求显式批准。
- 当前会话可重载插件状态；签名、SBOM、registry / Git / local 来源、managed-policy 来源与生效范围在同一视图展示。
- 来源元数据在展示前脱敏，不从不可信工作区目录探测 Node、Java 或 `cc`。
- Token Usage / session usage 可按插件 id/version 归因 plugin-bin 和插件提供的 MCP 调用，并显示有界耗时/重试摘要；不保存工具参数、输出或凭据。

命令行等价操作：

```bash
cc plugin installed
cc plugin enable <name> --scope user
cc plugin disable <name> --scope project
cc plugin upgrade <source> --scope user
```

### 7. 后台与协作面板

| 面板                  | 入口（命令面板 / Tools 菜单）        | 作用                                                                                                                                                                                    |
| --------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Background Agents** | ChainlessChain: Background Agents    | 列出 `cc agent --bg` 后台会话，追加指令 / 停止 / 重命名 / 续接                                                                                                                          |
| **Team Monitor**      | ChainlessChain: Team Monitor         | 只读观察 local v6 / queue v1 authority、任务图、lease、预算与进度；takeover、managed recovery 和副作用裁决携精确 digest/lease/evidence fence 交回 CLI，IDE 不直接改权威 JSON            |
| **Remote Control**    | ChainlessChain: Remote Control       | 起 `cc remote-control` 配对主机，IDE 内直接渲染一次性配对 URI 的 QR 码（0.37.12/0.4.56+，手机扫码即配对），relay（E2EE 跨网）可在 IDE 设置面配置，手机 / Web 观察-提问-审批-中断        |
| **Worktree Tasks**    | ChainlessChain: Worktree Tasks       | 新建受监督的隔离后台任务；显示 worktree 与 team/batch 协作记录的 owner/session、权限模式、资源预算、生命周期、副作用计数、变更足迹与冲突预览；仅 worktree 任务提供 Merge back / Discard |
| **Plugin & MCP 管理** | ChainlessChain: Manage Plugins & MCP | 分 scope 启停 / 升级 / 重载、签名与 SBOM 摘要、managed-policy 来源；MCP server 测试 / 移除，技能列表过滤                                                                                |
| **Chrome Connector**  | ChainlessChain: Chrome Connector     | 驱动 `cc browse chrome`，抓取页面 console / network / DOM / 截图成报告                                                                                                                  |
| **Token Usage**       | ChainlessChain: Show Token Usage     | 全时段 / 24h / 7d / 30d 用量、按模型汇总、Top 会话，以及工具耗时、观测重试和脱敏 LLM retry 归因                                                                                         |
| **Dashboard**         | ChainlessChain IDE: Open Dashboard   | 桥接状态卡 + 实时工具调用流 + Restart                                                                                                                                                   |
| **What's New**        | ChainlessChain: What's New           | 渲染 `cc changelog`，配合 CLI 版本检查 / 一键升级                                                                                                                                       |

Worktree 后台任务与 `cc team` / `cc batch` 协作单元都使用 durable 治理记录；协作记录不保存 prompt、argv、工具参数、输出或凭据。**managed** 表示治理状态可审计，不代表 team/batch 获得后台进程控制能力；只有真正拥有后台会话的 worktree 任务显示 attach/stop/Merge back/Discard。

Agent Team 的 human-control 与后台进程控制是两套 authority：IDE 可以针对当前 state/queue digest 发起 takeover、checkpoint recovery 或 side-effect adjudication，但实际 compare-and-swap 由 CLI 完成；过期 digest、lease 或 evidence 会失败关闭。原始团队状态仍是只读投影，不能通过编辑文件绕过 CLI 的迁移、预算或 fencing 规则。

### 8. Installation Doctor 与离线恢复

- VS Code / JetBrains Doctor 同时检查 `cc`、Node.js、Java、managed CLI 与插件 registry。
- managed CLI 损坏或 registry 暂时离线时会显示可恢复状态与操作建议；诊断不会从工作区目录执行同名程序。
- 远程 / WSL 环境继续检查桥接端口、远端 CLI 与网络模式；输出中的 token、路径型来源与凭据会脱敏。

### 9. 深链与本地化

- **深链**：`vscode://chainlesschain.chainlesschain-ide/open` / `jetbrains://…/chainlesschain/open`，参数 `prompt` / `session` / `file` / `line` / `workspace` / `mode`——prompt 只**预填不自动发送**，`mode` 永拒 `bypassPermissions`，异 workspace 链接被忽略（详见「安全考虑」）。
- **本地化**：界面按 IDE 语言呈现英文或中文（VS Code l10n / JetBrains `CcBundle` DynamicBundle），双语 key 齐平由测试门禁保证。

## 系统架构

```
┌──────────────────────────────────────────────┐
│            VS Code / JetBrains 插件           │
│                                              │
│  Chat 面板 ──每 tab 一个──▶ cc agent 子进程    │
│  (webview / Swing)   stream-json 双工 NDJSON  │
│         │                     │               │
│  Plan Review tab / 原生 Diff ◀─┘ (事件驱动)    │
│                                              │
│  ┌────────────────────────┐   MCP(HTTP+Bearer)│
│  │ 本地 MCP server         │◀───────────────── │──▶ 终端里的 cc agent
│  │ getSelection/Diagnostics│                  │    (mcp__ide__* 工具)
│  │ getOpenEditors/ActiveFile│                 │
│  │ openDiff/openMultiDiff  │                  │
│  │ getTerminalOutput/…     │                  │
│  └────────────────────────┘                  │
│  写 lockfile ~/.chainlesschain/ide/<port>.json │
│  写会话索引 ~/.chainlesschain/ide/session-index.json（跨 IDE 共享）
└──────────────────────────────────────────────┘
```

### IDE 工具面（agent 可调用的 `mcp__ide__*`）

| 工具                | 作用                                                                     | 端                     |
| ------------------- | ------------------------------------------------------------------------ | ---------------------- |
| `getSelection`      | 当前文件 + 选中范围 + 选中文本                                           | 双端                   |
| `getActiveFile`     | 活动文件路径 / 语言 / 脏状态 / 光标                                      | 双端                   |
| `getOpenEditors`    | 全部打开标签（含后台 + 未保存状态）                                      | 双端                   |
| `getDiagnostics`    | lint / 类型错（可按文件过滤）                                            | 双端                   |
| `openDiff`          | 原生并排 diff 阻塞评审（accept / reject / pick hunks / request changes） | 双端                   |
| `openMultiDiff`     | 多文件批量评审                                                           | 双端                   |
| `getTerminalOutput` | 最近终端命令 / 输出 / 退出码                                             | 双端                   |
| `getPreviewState`   | App Preview dev server 状态                                              | 双端                   |
| `executeCode`       | 在活跃 Jupyter kernel 执行代码（变量跨调用保持）                         | 仅 VS Code（条件暴露） |

### 纯核 + 胶水两层

| 端        | 纯核（无编辑器 SDK 依赖，可独立测试）                                                                                                                            | 胶水（唯一碰 SDK 的薄层）                                             |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| VS Code   | `mcp-http-server.js` / `ide-tools.js` / `lockfile.js` / `chat/*`（事件解析、会话索引、md-lite …）/ `vendor/agent-sdk`（Agent Protocol v1 argv + NDJSON framing） | `vscode-facade.js` / `extension.js`                                   |
| JetBrains | `com.chainlesschain.ide.*` 纯 JDK：`MiniJson` / `McpServer` / `IdeTools` / `ConversationManager` / `ReviewNote` / `AutoExecGuard` / `RemoteDoctor` …（40+ 类）   | `com.chainlesschain.ide.intellij.*`：facade / 工具窗 / actions / JCEF |

JetBrains 纯核在**无 IntelliJ SDK 的机器**上用 `javac --release 8` 编译并由真实 Node CLI MCPClient 驱动过全链路（interop 实证）；Chat 子进程协议以 `@chainlesschain/agent-sdk` 的 `PROTOCOL.md` 为单一契约来源，CLI / SDK / 双插件四端对齐。

## 配置参考

### VS Code 设置（`chainlesschain.*`）

| 设置                                                                             | 默认         | 作用                                        |
| -------------------------------------------------------------------------------- | ------------ | ------------------------------------------- |
| `chainlesschain.ide.enabled`                                                     | `true`       | 是否启动桥接 MCP server                     |
| `chainlesschain.cli.path`                                                        | `"cc"`       | `cc` CLI 路径（不在 PATH 时设绝对路径）     |
| `chainlesschain.chat.provider`                                                   | `""`         | Chat 面板 LLM 提供商（空 = 跟随 CLI 配置）  |
| `chainlesschain.chat.model`                                                      | `""`         | Chat 面板模型（空 = 跟随 CLI 配置）         |
| `chainlesschain.chat.contextIndicator`                                           | `true`       | Chat 下方常驻上下文窗口占用指示条           |
| `chainlesschain.codeLens.enabled`                                                | `true`       | 函数上方 ✨ Explain / Refactor CodeLens     |
| `chainlesschain.completion.enabled`                                              | `true`       | `Alt+\` 手动 ghost-text 补全                |
| `chainlesschain.completion.automatic.enabled`                                    | `false`      | 启用受治理自动 ghost-text；手动补全不受影响 |
| `chainlesschain.completion.automatic.debounceMs`                                 | `650`        | 停止输入后的自动请求延迟（100–3000ms）      |
| `chainlesschain.completion.automatic.maxRequestsPerHour`                         | `60`         | 自动路径每小时请求预算                      |
| `chainlesschain.completion.automatic.maxContextCharsPerHour`                     | `240000`     | 自动路径每小时上下文字符预算                |
| `chainlesschain.completion.automatic.cacheTtlMs`                                 | `30000`      | exact-context 缓存有效期                    |
| `chainlesschain.completion.automatic.maxCompletionChars` / `.maxCompletionLines` | `800` / `12` | 自动建议的字符与行数上限                    |

### JetBrains 设置（Settings → Tools → ChainlessChain IDE）

| 设置                   | 默认        | 作用                                                   |
| ---------------------- | ----------- | ------------------------------------------------------ |
| cc CLI path            | 空=自动探测 | `cc` / `chainlesschain` 不在 IDE PATH 时设绝对路径     |
| Show context indicator | `true`      | Chat 面板上下文窗口指示条                              |
| Automatic ghost text   | `false`     | 启用后可配置 debounce、请求/上下文预算、缓存和输出上限 |

> LLM 配置**不存 IDE 设置**——统一在 `~/.chainlesschain/config.json`（Configure LLM 向导写入，CLI 与双端插件共用）。

### 快捷键

| 功能                  | VS Code                                       | JetBrains              |
| --------------------- | --------------------------------------------- | ---------------------- |
| 聚焦 Chat 面板        | `Ctrl/Cmd+Escape`                             | 工具窗快捷键           |
| 新会话                | `Ctrl/Cmd+Alt+N`                              | `Ctrl/Cmd+Alt+Shift+D` |
| 重开已关会话          | `Ctrl/Cmd+Shift+T`（面板内）                  | `Ctrl/Cmd+Alt+Shift+R` |
| 插入 `@file` 引用     | `Ctrl/Cmd+Alt+K`                              | `Ctrl/Cmd+Alt+Shift+K` |
| 手动行内补全          | `Alt+\`                                       | `Alt+\`                |
| 接受 / 拒绝 Diff 评审 | `Ctrl/Cmd+Enter` / `Ctrl/Cmd+Shift+Backspace` | diff 视图按钮          |

### 环境变量与 CLI 旗标

| 变量 / 旗标               | 作用                                                        |
| ------------------------- | ----------------------------------------------------------- |
| `CC_IDE_CONTEXT=0`        | 关闭实时上下文注入 + 诊断回喂（工具仍可显式调用）           |
| `CC_IDE_DIFF_APPROVAL=0`  | 文件编辑 `ask` 不再升级为 IDE 原生 diff 评审                |
| `CC_IDE_DIAG_SETTLE_MS`   | 编辑后等语言服务器重新 lint 的延迟（默认 600，`0` 跳过）    |
| `CC_APPROVAL_TIMEOUT_MS`  | 审批卡超时（默认 120000，超时回落拒绝）                     |
| `CC_API_KEY`              | 面板子进程经 env（而非 argv）传 API key                     |
| `CC_TASK_WORKLOG=1`       | 插件自动注入，为持久 IDE 会话启用任务检查点与 Markdown 投影 |
| `cc agent --ide/--no-ide` | 外部终端强制启用 / 禁用 IDE 连接                            |

## 性能指标

| 维度             | 表现                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| 桥接发现         | 集成终端 env 直连亚毫秒；lockfile 扫描 < 数毫秒                                                                   |
| Chat 流式渲染    | 流事件合并到 60fps 批量渲染；转录上限 800 节点防长会话卡顿                                                        |
| 面板启动         | 首条消息才 spawn `cc agent` 子进程，空面板零开销                                                                  |
| Diff 评审阻塞    | 时长由用户决定；server 端挂起响应不受超时切断，一个阻塞评审不影响其它请求                                         |
| 补全             | 手动 `Alt+\` 保持 12 秒边界；自动路径默认关闭、5 秒失败静默，并记录至少 20 个样本后的滚动 P50/P95（目标 ≤2s/≤5s） |
| 资源占用         | 每窗口一个 localhost HTTP server + 每会话 tab 一个子进程；关 tab / Stop 即回收（Windows `taskkill /T /F` 树杀）   |
| 任务记录         | Markdown 最大 32 KiB；无额外模型总结调用；保存确认等待最长 60 秒，超时保留旧会话                                  |
| JetBrains 兼容性 | since-build 242（2024.2+）无硬上限，Plugin Verifier 对 2025.2 验证通过                                            |

## 测试覆盖

全部可在**无编辑器宿主**下运行：

| 端        | 套件                                                             | 规模                                                                                                                                                                                                                                                          |
| --------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VS Code   | `packages/cli/__tests__/unit/vscode-ext-*.test.js` 等 ~71 个文件 | **~596 用例**：桥接协议、Chat 面板 / 标签 / 事件 / 安全、diff（hunk / 多文件 / 快捷键 / 并发）、补全、CodeLens、l10n 门禁、auto-exec-guard、remote-doctor、uri-handler、plan-review、session-index、各面板；CI 含"逐命令激活 smoke"（每个注册命令都真调一遍） |
| JetBrains | JUnit 5（`./gradlew test`，纯核层）                              | **314 个 `@Test` / 40 个测试类**（含 `ReviewNoteTest` 等）                                                                                                                                                                                                    |
| JetBrains | `PureLogicSmokeMain`（`./gradlew smokeTest`，任一失败即 exit 1） | 静态 515 断言、运行时展开 **~795 项**；同时门禁中英 bundle key 齐平                                                                                                                                                                                           |
| 跨语言    | `InteropSmokeMain` + `interop-smoke.mjs`                         | 真实 Node CLI MCPClient 驱动纯 JDK server：列工具、调 `getSelection`/`openDiff`、错 token 被拒                                                                                                                                                                |

发布前另有解析级包验：`.vsix` 解包验模块存在性、JetBrains zip 解包验 `plugin.xml` 版本 / change-notes / 关键 class / 双语 bundle key。

任务记录增量另覆盖 9 个 CLI/IDE 回归文件共 77 条测试、Context/Memory Kernel 99 条测试与 JetBrains `AgentChatSessionTest` 13 条测试，包括重建、revision/digest、凭据遮盖、路径逃逸、图片消息、压缩与加载失败闭合。

## 安全考虑

### 网络与鉴权

- **localhost only**：MCP server 绑 `127.0.0.1`；每实例随机 Bearer token，**常数时间比较**（`timingSafeEqual`）防时序侧信道；token 永不显示（诊断输出脱敏为 `Bearer ***`）。
- 锁文件 `0600` / 目录 `0700`（POSIX），防同机其它用户读 token。

### 输入与执行安全

- **工作区信任门控**：VS Code 未信任的工作区里桥接保持禁用（`untrustedWorkspaces.supported=false`）。
- **Auto-exec 配置扫描**（Scan Workspace for Auto-Exec Config）：识别"打开即可能执行代码"的工作区文件——`.mcp.json`、git/husky hooks、shell profile、`.vscode/tasks.json` / `launch.json`、JetBrains run configs / `.idea/`——列出并让你显式 **Trust** 该工作区（按项目路径持久化）。
- **深链安全**：`prompt` 只预填**绝不自动发送**；`mode` 永拒 `bypassPermissions`；session id 形状校验；workspace 与当前打开目录不符即忽略。
- **Windows CWD 劫持防护**：spawn 全部注入 `NoDefaultCurrentDirectoryInExePath`，仓库里放个恶意 `cc.bat` 也不会被执行。
- **设置注入防护**：`chat.model` / `chat.provider` 过 shell 元字符消毒；MCP 请求体按 UTF-8 多字节重组防截断。
- **API key 走 env**：面板子进程经 `CC_API_KEY` 环境变量传 key，不进 argv（防进程列表泄露）。
- **插件策略失败闭合**：插件 hook、MCP、LSP、monitor、PTY、后台任务与原生 bin 都服从 CLI runtime 的 capability / sandbox policy；缺少声明、授权或隔离能力时 IDE 不提供绕过按钮。
- **供应链摘要不等于信任放行**：签名、SBOM 和来源只用于展示与策略判断；被组织策略禁用的插件仍可在管理视图中看见，但不能加载执行。

### fail-safe 语义

- Diff 评审 Reject / 关闭标签 / Esc 一律**不写文件**；Pick hunks 全不选 = 不写。
- 审批卡超时回落**拒绝**；Plan 的 Request changes 明确指示 agent 保持 Plan 模式、修订获批前不得执行写操作。
- headless（`cc agent -p`）保持 fail-closed，不弹 UI 评审。

## 故障排除

### 首选诊断命令

```bash
cc ide doctor          # 解释桥接发现为何成功/失败
cc ide status          # 此刻会连哪台 + MCP config（token 脱敏）
```

编辑器内：**Diagnose Bridge**（含 Node/Java、managed CLI、插件 registry 离线恢复及 **Remote / WSL Doctor**：WSL2 mirrored networking / 远端缺 cc / 桥接端口死掉，每项带可复制的修复命令）、**Show Bridge Status**、**Restart Bridge**、**Open Dashboard**（实时工具调用流）。

### 常见问题

| 现象                                   | 原因 / 处理                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 官方 VS Code 里搜不到扩展              | 官方 Marketplace 未上架——用 Open VSX 系编辑器（VSCodium / Cursor …）或 `.vsix` 本地装             |
| Chat 面板报 `cc` not found             | `npm i -g chainlesschain`；或设 `chainlesschain.cli.path` / JB Settings 的 cc CLI path 为绝对路径 |
| 面板能开但发消息无响应                 | LLM 未配置 / 连不通 → 跑 Configure LLM 向导，`cc llm test` 验证；看首次引导卡                     |
| 终端里 `cc agent` 没自动连             | 只有**插件启动后新开**的集成终端才有注入 env；或 `cc ide doctor` 看 lockfile 匹配原因             |
| WSL / Remote 下桥接连不上              | 跑 **Remote / WSL Doctor**：常见为 WSL2 需 mirrored networking、远端未装 cc、端口未通             |
| 旧会话不见了 / 想续接另一台 IDE 的会话 | `/sessions` 合并 CLI + 双 IDE 索引；跨 IDE 会话来自 `~/.chainlesschain/ide/session-index.json`    |
| Stop 后进程残留                        | 双端 Stop / 关 tab 都做进程树击杀；仍残留时重启桥接（Restart Bridge）                             |
| 深链点了没反应                         | 检查 workspace 参数是否与当前打开目录一致；`mode=bypassPermissions` 会被拒                        |
| JetBrains 装完菜单是英文               | 界面语言跟随 IDE：装中文语言包后重启即中文                                                        |
| 升级 CLI 后行为不一致                  | 命令面板 **Check for CLI Updates** / **Upgrade CLI**，插件与 CLI 版本步调见 What's New            |
| 接力按钮不可用或提示 CLI 过旧          | 升级到 CLI `0.166.77` 和配套插件；发送一条消息完成 init 后重试                                    |
| 接力等待超过 60 秒                     | 处理运行中的工具或权限卡后重试；保存成功前旧会话始终保留                                          |

## 关键文件

### VS Code 扩展（`packages/vscode-extension/`）

| 文件                                                                     | 作用                                                 |
| ------------------------------------------------------------------------ | ---------------------------------------------------- |
| `src/extension.js`                                                       | 激活、桥接生命周期、全部命令接线                     |
| `src/mcp-http-server.js` / `src/ide-tools.js`                            | localhost MCP server + `mcp__ide__*` 工具实现        |
| `src/chat/chat-view.js` / `chat-html.js`                                 | Chat 面板控制器 + webview                            |
| `src/chat/agent-session.js`                                              | 长驻 `cc agent` stream-json 子进程 + 树杀            |
| `src/chat/conversation-manager.js` / `ide-session-index.js`              | 多标签会话 + 跨 IDE 共享会话索引                     |
| `src/chat/chat-view.js`                                                  | 任务记录保存、60 秒超时、独立标签页与一次性历史引用  |
| `src/chat/plan-review.js` / `src/multi-diff.js` / `src/diff-hunks.js`    | Plan 审阅 tab / 多文件评审 / hunk 部分接受           |
| `src/auto-exec-guard.js` / `src/remote-doctor.js` / `src/uri-handler.js` | 安全扫描 / WSL 诊断 / 深链                           |
| `src/hardened-env.js`                                                    | 加固 spawn env（Windows CWD 劫持修复）               |
| `src/vendor/agent-sdk/`                                                  | vendored `@chainlesschain/agent-sdk`（协议单一来源） |

### JetBrains 插件（`packages/jetbrains-plugin/`）

| 文件                                                         | 作用                                                                                                                                   |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/java/com/chainlesschain/ide/*.java`                | 纯 JDK 核：`McpServer` / `IdeTools` / `ConversationManager` / `ReviewNote` / `AutoExecGuard` / `RemoteDoctor` / `DeepLink` …（40+ 类） |
| `src/main/java/com/chainlesschain/ide/intellij/*.java`       | IntelliJ glue：工具窗 / actions / facade / JCEF / 设置页                                                                               |
| `…/intellij/CcInlineCompletionProvider.kt`                   | 唯一 Kotlin：ghost-text 补全 provider                                                                                                  |
| `src/main/resources/META-INF/plugin.xml`                     | 插件清单（change-notes 构建时从 CHANGELOG 自动生成）                                                                                   |
| `src/main/resources/messages/CcBundle*.properties`           | 中英双语 bundle（key 齐平由 smoke 门禁）                                                                                               |
| `src/main/java/com/chainlesschain/ide/AgentChatSession.java` | stream-json 历史来源与新会话首条消息                                                                                                   |

### 发布 / 文档

| 文件                                        | 作用                                   |
| ------------------------------------------- | -------------------------------------- |
| `.github/workflows/ide-extensions.yml`      | 双端打包发布 CI（tag + secret 双门控） |
| `docs/internal/ide-extensions-releasing.md` | 发版与维护 runbook                     |

## 使用示例

### 日常：选中代码直接问

```text
1. 编辑器里选中一段代码
2. Ctrl/Cmd+Escape 聚焦 Chat（或右键 → Explain Selection）
3. 输入 "这段有并发问题吗"——选区自动随 prompt 带上，无需粘贴
```

### 让 agent 改文件并评审

```text
1. Chat 里说 "把这个函数改成异步"
2. 弹出原生 diff：右栏可编辑，顺手润色两行
3. Ctrl/Cmd+Enter 接受——落盘的是你润色后的版本，agent 也知道你改了什么
   （只想要一半改动 → Pick hunks…；想让它重改 → Request changes… 写 `12: 这里保留同步路径`）
```

### Plan 模式跑大改动

```text
1. 输入 /plan 进入只读规划
2. 计划出现 → 自动打开 Plan Review Markdown 文档
3. 在条目的 comment: 行逐条批注 → Request changes 让它修订
4. 满意后 Approve —— 审阅快照（含批注）写进会话转录，随后自动执行
```

### 后台跑长任务

```text
1. 会话进行中输入 /handoff → 交接给 cc agent --bg 后台继续
2. 关 IDE 都行；回来后 ChainlessChain: Background Agents 面板查看/追加指令/续接
```

### 从历史回复分叉并查看工作流

在 VS Code 中打开要分叉的聊天会话，通过命令面板运行 **ChainlessChain：分叉会话**（`ChainlessChain: Fork Session`）。选择一条已保存的助手回复作为历史截止点，或选择 **Fork entire session** 复制完整历史。新会话在另一标签中打开，源会话继续可用。两条会话分别保存后续回复及文件写入记录。

运行 **ChainlessChain：工作流地图**（`ChainlessChain: Workflow Map`）查看项目内活动的 Cowork 工作流。在同一项目目录运行 `cc tasks --json --active-only` 可读取对应的任务 ID、父任务 ID 和状态。

### 终端派（不开面板）

```bash
# 集成终端里直接跑，自动带 IDE 感知（选区/诊断/原生 diff 评审）：
cc agent -p "修一下我选中的这段代码"
cc agent --no-ide -p "..."     # 显式禁用
```

### 深链唤起

```text
vscode://chainlesschain.chainlesschain-ide/open?prompt=看下这个文件&file=src/app.ts&line=42
jetbrains://idea/chainlesschain/open?session=sess-xxxx
# prompt 只预填不发送；bypassPermissions 模式会被拒绝
```

## 相关文档

- [IDE 任务记录与新会话接力](/chainlesschain/ide-task-worklog) — 完整操作、架构、性能、安全和故障排查
- [IDE 桥接（IDE Bridge）](/chainlesschain/ide-bridge) — 桥接机制细节：发现协议 / lockfile / MCP 传输 / 保留名让位
- [IDE 计划审阅与会话索引](/chainlesschain/ide-plan-review) — Plan Review 文档审阅、共享会话索引、`getActiveFile` 的完整设计
- [`cc agent` 托管智能体](/chainlesschain/cli-agent) — 面板背后的 agent CLI 全量能力
- [Agent SDK](/chainlesschain/agent-sdk) — 面板 ⇆ CLI 的 stream-json 协议单一契约来源（`@chainlesschain/agent-sdk`）
- [MCP 集成](/chainlesschain/cli-mcp) — 桥接复用的 MCP client / transport / 鉴权基建
- [权限系统](/chainlesschain/permissions) — `ask` 规则如何升级为 IDE 原生 diff 评审
- [远程控制](/chainlesschain/remote-control) — Remote Control 配对面板的服务端
- 设计方案：[Module 98 IDE 桥接对标方案](/design/modules/98-ide-bridge)
