# Agent Platform 发布与升级指南

<!-- current-public-release -->

本轮核验了 CLI 的 Linux、Windows 和 macOS 门禁、双 IDE 公开下载和桌面资产。13 个工作区 npm 子包沿用已核验版本。完整 36+9 按需授权，发布流程默认关闭。

## CLI 0.166.191（2026-12-18）

Linux、Windows 和 macOS 的两项 CLI 发布门禁均通过。VERIFY01 候选独立首轮为 35/45，第二次纠正后为 44/45，首装 9/9。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [正式 npm 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50210625422) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17159488870)

## CLI 0.166.190（2026-12-17）

本版完善导入诊断、写入拒绝提示和 VERIFY01 草稿预检。源码、三个下载包及各平台检查记录已核对。桌面与移动端可单独从上游发行页获取 **v5.0.3.145**。[三渠道下载核验](https://github.com/longfa/chainlesschain/blob/3f5491ef090b20759470b64c3cb09fbadc5bb453/docs/research/cli/evidence/release190-public/publication.json) · [客户端发行](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.145)

## 历史发行

<!-- release167-public -->

## CLI 0.166.168（2026-12-02）

修复交互终端过早显示 Ready 导致首条输入丢失。显式启用的验证会话可在原预算内核对交付、请求收尾，并在 JetBrains 重启前保存交付文件。发行限制为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋级 `HOLD`。 [升级指南](./cli-ide-update-2026-11-30-168) · [设计说明](https://design.chainlesschain.com/release-runtime-update-2026-11-30-168.html)

## CLI 0.166.167（2026-11-29）

CLI **0.166.167** 与 Open VSX **0.37.203** 已公开，插件推荐同一 CLI。运行 `npm i -g chainlesschain@0.166.167 --registry https://registry.npmjs.org` 安装，重启聊天宿主后执行 `cc --version` 和 `cc doctor`。[npm 发布](https://github.com/longfa/chainlesschain/actions/runs/46220283123) · [公共包与签名来源回读](https://github.com/longfa/chainlesschain/actions/runs/46222395221) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.203)。

CLI 源码 `d50c557204cd0a390037f81129ef99beccd0a67c` 已通过 Linux、Windows、macOS 完整 CLI CI 与 Strict Sandbox。IDE 标签绑定 `c1748d7362235e04e0117ea325a4f3f8af67dc11`，公共 VSIX 内容已与正式候选核对。JetBrains **0.4.217** 仍为独立候选，本次未发布。

付费准入、原生准入和自动晋升仍分别为 `NOT_PAID_READY`、`NOT_ADMITTED`、`HOLD`；本次发行不增加 36+9 模型任务实测成绩。

本版完善读取超时与取消、恢复会话范围校验、终端交互问题和历史错误详情。macOS 测试中的 `/var` 别名与 `/private/var` 规范路径不匹配问题已修复，原失败分片已复测通过。[发布证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release167-public/publication.json)。

## CLI 0.166.166（2026-11-28）

CLI **0.166.166** 已在 npm 发布。Open VSX **0.37.201** 已上架，推荐 CLI **0.166.166**。JetBrains **0.4.216** 已上传，商店当前提供 **0.4.215**，配对 CLI **0.166.165**。 运行 `npm i -g chainlesschain@0.166.166 --registry https://registry.npmjs.org` 安装，再用 `cc --version` 和 `cc doctor` 核对。 [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/46047860034) · [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/46054328636) · [JetBrains 上传](https://github.com/longfa/chainlesschain/actions/runs/46054329426)

本次更新可核对声明的交付文件，并对供应商流错误分类。Windows 目标写入遇到短暂共享冲突时会重试。 三系统 CLI 门禁通过，已使用公网包回放两条 VERIFY01 场景和 Windows 文件共享冲突。

付费准入、原生客户端准入和自动晋级分别为 `NOT_PAID_READY`、`NOT_ADMITTED` 和 `HOLD`。本次发行未增加 36+9 模型任务实测成绩。

## CLI 0.166.165（2026-11-27）

CLI **0.166.165** 和 Open VSX **0.37.200** 已公开。JetBrains **0.4.215** 已上架，推荐 CLI **0.166.165**。 全屏终端可在任务期间编辑输入、排队发送消息，并用 `/model` 切换下一轮模型。按 Esc 关闭模型选择器或中断当前轮次。新交互会话默认自动批准常规工具调用。 [升级指南](./cli-ide-update-2026-11-26-164) · [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/45885605925)

## CLI 0.166.164（2026-11-26）

CLI **0.166.164** 与 Open VSX **0.37.199** 已公开。JetBrains **0.4.214** 已上架并通过下载核验，推荐 CLI **0.166.164**。 运行 `cc agent` 打开全屏终端。任务期间可继续输入、排队发送消息和使用 `/model` 切换下一轮的模型。新交互会话默认自动批准常规工具调用。 [升级指南](./cli-ide-update-2026-11-26-164) · [npm 发布记录](https://github.com/longfa/chainlesschain/actions/runs/45781019483) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-11-26-164.html)

## CLI 0.166.163（2026-11-25）

CLI **0.166.163** 是 npm `latest`。发布标签 `v-npm-0-166-163` 绑定源码 `b06b3bfe0f1bf91d40617f3a0c83d918795d4fe6`。CLI CI 的 74 个必需作业、Strict Sandbox 的 6 个作业和六目标原生验证均通过。公开归档和签名来源由 OIDC 发布工作流核验。 [发布证据](https://github.com/longfa/chainlesschain/actions/runs/45535193598)

运行 `npm i -g chainlesschain@0.166.163 --registry https://registry.npmjs.org` 安装。重启 CLI 和 IDE 宿主后，用 `cc --version` 确认版本，再运行 `cc doctor` 核对实际加载的 CLI。

本版修复文件正文已经送达时的读取保护、超预算的本地压缩交接和轮次中断后的审批清理。Chat Completions 的流错误会终止该轮。配套 Open VSX **0.37.198** 已公开，商店 VSIX 内容与标签制品一致。JetBrains **0.4.213** 推荐同一 CLI，发布工作流正在运行。 [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide) · [发布验证](https://github.com/longfa/chainlesschain/actions/runs/45537934622) · [JetBrains 工作流](https://github.com/longfa/chainlesschain/actions/runs/45537935036)

发行边界为付费准入 `NOT_PAID_READY`、原生准入 `NOT_ADMITTED` 和自动晋级 `HOLD`。 [本版升级指南](./cli-ide-update-2026-11-25-163) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-11-25-163.html)

## 历史公开版本与源码核对（2026-11-19）

已验证公开 **CLI 0.166.159 / Open VSX 0.37.194 / JetBrains 0.4.208**，两款 IDE 推荐 CLI .156；JetBrains 已审核公开，公开安装包已与正式候选核对。安装 `npm i -g chainlesschain@0.166.159 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`、`cc doctor`。
JetBrains **0.4.209** 已上传并等待 Marketplace 审批/上架；公开列表仍为 **0.4.208**。

LK 使用 `https://api.vv666.ai` 主地址和 `https://api.lk666.ai` 手动备用地址；OpenAI 兼容连接为 `/v1`、默认 `gpt-6.1-sol`。目录为 **202 项 / 86 项对话模型**，聊天下拉按协议筛选；余额、动态分组价格与实际 API 账单通过已保存的 LK 连接读取，金额单位为算力，与本地 Token 统计分开。

文档核对源码 `fc49fd24e9d544352205b6785f37f560b834c574`；不可变发行来源 `2aa00100a73f9b170b719c7f79e986470643485f`。Git 标题中的“1.5.6”不代表可安装版本号，CLI 包的真实版本为 **0.166.159**。本轮不新增模型任务验收，**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。最后已核验历史客户端为 **v5.0.3.145**，旧安装包源目前返回 404，不能视为当前可下载；本轮不发布 PC/mobile 安装包。

[本轮安装与故障排查](./cli-ide-update-2026-11-21-159) · [设计与发行边界](https://design.chainlesschain.com/release-runtime-update-2026-11-21-159.html)。后续带日期记录保留各自历史范围。

## 历史：2026-11-10 CLI / IDE 已公开，客户端仍待完整发行

CLI **0.166.146**、Protocol **0.1.13**、Agent SDK **0.2.18** 和 Memory Kernel **0.1.12** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/42758119265)，公开 npm 版本已核验。发行源码为 `daafda2cf7790580467dae8ce006ceaa1285d3b4`；官方工作流已完成准确源码门禁、公开字节与来源验证、仅 registry 的子包依赖安装。Session Core 保持 **0.3.27**。

配套 Open VSX **0.37.185** 与 JetBrains **0.4.199** 均已公开核验，两端推荐 CLI **0.166.146**。VS Code 兼容编辑器可通过 Open VSX 或版本化 VSIX 安装；Microsoft Marketplace 仍未发布。PC/mobile **v5.0.3.146** 尚未完整发行，公开客户端仍为 **v5.0.3.145**；Android 内置 CLI 版本对齐和全部产品资产核验完成前，不推荐 .146 客户端下载。IDE 发布、其他平台构建成功或 Android bundle 刷新任务启动，都不等于客户端已公开。

安装公开 CLI：`npm i -g chainlesschain@0.166.146 --registry https://registry.npmjs.org`，重启 CLI / IDE 宿主后运行 `cc --version`、`cc doctor`。[11-10 安装与升级指南](./cli-ide-update-2026-11-10-146)列出渠道、准确源码和客户端限制。本次发行不扩大多语质量、完整生命周期或付费准入结论；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。

## 历史公开组合与主线核对（2026-11-09）

公开组合 **CLI 0.166.145 / Session Core 0.3.27 / Open VSX 0.37.181 / JetBrains 0.4.198**，两款 IDE 推荐 CLI .145。Open VSX 下载突破 **7 万+**（项目方确认）。PC/mobile 仍为 **v5.0.3.145**；源码产品 .146 与 VS Code .182 不作为已发布下载推荐。

主线 `c34a664f42` 完善模型实际输入诊断、REPL 恢复、MCP Tasks、Memory、宿主故障定位和持久计费窗口。它们按各自源码及证据范围判断，不全部归入公开 .145。CLI .145 已含 `goal transfer-to-project`；原生导入需匹配新桌面并显式确认。发行源 CLI CI **75 成功、1 跳过** / Strict Sandbox **6 成功**；文档更新不新增模型任务验收。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留，历史 **2/4** 等成绩不合并为当前版本成绩。

[当前升级指南](./cli-ide-update-2026-11-09-145)。以下日期与版本段落保留历史范围。

## 历史：当前发行与读取恢复（2026-11-05）

CLI **0.166.142** 已通过 GitHub Actions OIDC 发布；Open VSX **0.37.178** 和 JetBrains **0.4.195** 均已公开，均推荐 CLI **0.166.142**。CLI 公开字节与签名来源、仅 registry 的 `--ignore-scripts` 安装及 Agent capability 启动探测已核验；两款插件公开 payload 与正式构建一致。

本次增加另行授权的目标事件、保留历史单页重放和最小组合交付场景；Session Core 为 **0.3.25**。原生 v5 历史入口需匹配新版桌面端，客户端 **v5.0.3.145** 尚未完整发行，当前公开下载仍为 **v5.0.3.144**。安装插件不会自动创建或执行任务，原生确认和真实业务验收仍独立进行。

本版保留完整源码预览中的合法展开表达式，提供与实际可恢复范围一致的读取提示，并统一正式隔离评测中 CLI 与 IDE 的文件范围。诊断 broker 在读取预算选项前拒绝正式预算作用域；普通交互权限、IDE 协议与有限预算策略保持既有行为。

安装 `npm i -g chainlesschain@0.166.142 --registry https://registry.npmjs.org`，重启聊天宿主后运行 `cc --version`、`cc doctor`。遇到 `Text omitted` 时按仍有效的 `recoveryRead` 参数有界重读；额度耗尽后按精确符号搜索，必要正文仍不可得时报告限制。不要把工具调用成功当作正文已送达或任务完成。详见[当前升级指南](./cli-ide-update-2026-11-05-142)。

下文带日期章节保留历史版本与验证范围。

<!-- release140-current:start -->

## 历史发行快照：CLI 0.166.140 / IDE 恢复补丁

截至 **2026-11-03T11:42:31.329Z**，CLI **0.166.140** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/41610020835) 公开发布，准确发行源码为 `e2a91bf54332ff3d252c40ecc25c5887e0f0430d`。公开 npm 字节、来源签名、安装与启动均已核验；同一源码的 Linux、Windows、macOS CLI CI / CLI Strict Sandbox 全部配置作业通过。

Open VSX **0.37.176** 已公开列出且可下载，VSIX 与正式构建逐字节一致。JetBrains **0.4.193** 已上传，等待商店审核或公开索引；公开可用性未核验。上一已核验公开版仍为 **0.4.192**，其推荐标记为 CLI **0.166.139**。 两个新 IDE 版本均推荐 CLI **0.166.140**。

[发行与各渠道回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release140-public/publication-readback.json) · [准确源码门禁](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release140-public/gates.json) · [CLI 公开回读](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release140-public/cli.json) · [Open VSX 回读](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release140-public/open-vsx.json) · [JetBrains 状态](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release140-public/jetbrains.json)

安装：`npm i -g chainlesschain@0.166.140 --registry https://registry.npmjs.org`，重启 CLI 与 IDE 聊天宿主，再运行 `cc --version`、`cc doctor`。

修复模型返回损坏工具参数后自进化解析退出的问题：非法参数在执行前被拒绝，后续请求只为唯一配对、明确未执行的记录生成临时占位；原始会话历史保持完整，旧版失败调用不会被重放。有效对象、重复键与嵌套 JSON 校验、脱敏和预算边界继续生效。

内部投影规则 v10 同时修复图片及推理传输块的内部 SHA-256 摘要被手机号扫描误判的问题。仅可信传输元数据使用扫描视图，原始摘要与字节长度绑定不变。真实手机号、用户文本中的摘要样字符串和伪造标记继续接受原有检查，v1–v9 历史规则保留。

Windows 聚焦检查 **129 项通过**。较早 v9 恢复实测共 **5 次真实火山请求 / 6,401 tokens**，首个场景明确向一次模型响应注入日志中的损坏参数，见[原始实测](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/tool-argument-recovery-20261103/live-volcengine.json)。独立 v10 复测再次通过两条恢复路径，共 **5 次请求 / 6,501 tokens**，运行时源码哈希与本次发行一致，见[追加实测](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/tool-argument-recovery-20261103/live-volcengine-v10.json)。完整相关投影测试 **393/393 通过**。两轮实测独立记录，不合并为历史大任务验收成绩。

旧候选 `eb0fe7a8a1` 曾在 Windows ArtifactStore post-index 完整性组合校验处失败，随后完整三平台回环复测通过；具体拒绝子条件仍未知，校验继续生效。[原始失败](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/tool-argument-recovery-20261103/windows-eb-trajectory-attempt1-failure.json)与[完整复测](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/tool-argument-recovery-20261103/windows-eb-trajectory-attempt2-aggregate.json)保留历史源码范围。最终发行源码另有三平台各 100 次回环通过，共 300 次仅覆盖结构封套，不代表付费模型任务验收，也不替代 CLI CI / Strict Sandbox。本地 composition 在 v10 源码与较早基线上均出现超时，未计为通过。

Agent SDK **0.2.17**、Protocol **0.1.12**、Kernel **0.1.11** 和其他子包沿用已公开版本；CLI 发布前已回读必需上游包并核验依赖对齐。Microsoft Marketplace 继续暂缓。PC/移动端 **v5.0.3.144** 已独立公开，本次 CLI/IDE 后续不重复发布客户端。历史 .138 **2/4**、.137 **0/5**、累计 **41/45** 各自范围保留。

<!-- release140-current:end -->

<!-- release139-previous:start -->

## 历史公开 CLI：0.166.139（2026-11-02）

CLI **0.166.139** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/41431711290)，准确源码为 `eec8b97b6040d19004670bfead0bec1b8a27b71b`。同一提交的 CLI CI **76/76**、Strict Sandbox **6/6** 覆盖全部配置平台并通过；公开 npm 归档字节、来源签名和安装启动均已核验。安装：`npm i -g chainlesschain@0.166.139 --registry https://registry.npmjs.org`，升级后重启 CLI 与 IDE 聊天宿主，再运行 `cc --version`、`cc doctor`。

配套 Open VSX **0.37.175** 与 JetBrains **0.4.192** 均已公开并回读验证；JetBrains 商店 ZIP 内的两个 JAR 与[正式构建](https://github.com/chainlesschain/chainlesschain/actions/runs/41434982670)一致，ZIP 容器字节不同。两款插件均推荐 CLI **0.166.139**。上游 Agent SDK **0.2.17**、Kernel **0.1.11** 保持不变。移动端与 PC **[v5.0.3.144](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.144)** 已于 **2026-11-03** 公开并设为最新版本，五平台构建、六项必需检查和全部 22 个资产校验通过。Windows/macOS 包未签名，macOS 未公证；iOS 为面向已注册设备的 Ad Hoc 签名 IPA，本次未发布到 App Store 或 Google Play。Microsoft Marketplace 继续暂缓。[客户端与 JetBrains 公开证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release144-public/publication.json)。

此版在原有总预算内预留作者、独立复核和最终报告的工作，并从同一文件快照恢复完整 JavaScript 语句，保留聚焦读取的原始范围；同时包含独立 WebSocket 模型策略修复。CLI .138 的独立复验仍为 **2/4**，历史累计 **41/45**、.137 **0/5** 分别保留；本次工程验证和发布没有新增模型任务验收成绩。

[发行证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release139-public/publication.json) · [准确源码门禁](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release139-public/gates.json) · [Open VSX 公开核验](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release139-public/open-vsx.json)。

<!-- release139-previous:end -->

<!-- release138-current:start -->

## 历史：上一公开版本 CLI 0.166.138（2026-11-02 核对）

CLI **0.166.138** 与上游 Agent SDK **0.2.17** 已通过 GitHub Actions OIDC 发布。安装：`npm i -g chainlesschain@0.166.138 --registry https://registry.npmjs.org`，升级后重启 `cc ui` 与 IDE 聊天宿主，并运行 `cc --version`、`cc doctor`。Open VSX **0.37.174** 发布工作流成功，推荐 CLI **0.166.138**。JetBrains **0.4.191** 已获 Marketplace 批准并公开列出（update `1209507`）；公开 ZIP 与正式构建的负载一致性仍待核验。两个新插件均推荐 CLI **0.166.138**。

准确源码 `e42ea07b6da7ab2c3eb709002448b32d5fedf535` 通过完整三平台 CLI CI（75 项必需任务成功，1 项可选 PR 演练跳过）及 Strict Sandbox（6/6）。[正式 OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/41313099948)包含 SDK 与 CLI 的公开重新下载、不可变字节、安装启动及来源签名核验；完成这些步骤后才创建 IDE 发布标签。SDK 0.2.17 修正整棵源码树的版本/签名对应关系，运行时代码未改变。

本版修复源码被省略后误记已读、压缩丢失原始任务等问题。公开 .138 四项复验 **2/4** 通过：首次 VS Code 运行与 verify-13 通过；verify-08、verify-36 虽通过独立候选测试，但作者阶段耗尽 **20/20** 轮，未进入独立审阅，仍失败。**80/80** 个物理请求用量完整，已通过项后续跳过。前轮 .137 **0/5**、历史 **41/45** 与图像单项 **0/1** 分别保留，不混算为本版完整成功率。Kernel **0.1.11**；Microsoft Marketplace 暂缓，PC/mobile 保持独立 **v5.0.3.143**。[本版升级指南](./cli-ide-update-2026-11-02-138) · [原始复验记录](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/verify01-openai-138/README.md)。

[发行证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release138-public/README.md) · [Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/41316653600)。

主分支另有后续合入的独立 WebSocket 模型策略修复（`2e97ce3d79`），仍待下一版 CLI 通过完整验证后发行。本次已公开的 CLI 0.166.138 仍绑定其原始已验证发行源码。

<!-- release138-current:end -->

## 历史公开 CLI：0.166.136（2026-11-01）

安装 `npm i -g chainlesschain@0.166.136 --registry https://registry.npmjs.org` 后重启 `cc ui` 与 IDE 聊天宿主。完整历史分叉和后台策略恢复已修复。来源 `539e4da6ef89e5142a3f3bb90e2d6123c6afb15e` 通过 CLI CI 76 项、Strict Sandbox 6 项、OIDC 发布与独立公开字节/签名回读。IDE 沿用 Open VSX 0.37.173 与 JetBrains 0.4.189 官方构建，推荐标记仍为 CLI 0.166.135；JetBrains 已审核公开，其全部 JAR 与正式构建逐字节一致，ZIP 容器哈希不同并单独记录。Kernel 0.1.11，PC/mobile 不属于此次发布。五项复测 1/5 通过，跨版本累计 41/45。三项冻结实现缺口在已发布 .136 上已复验；图像单项复测 0/1，仍漏仅元数据变化的对照。另修复源码省略后误记已读的问题，109 项工程回归通过；该读取修复尚未发布。工程结果不改写原冻结验收。

[发布回执](https://github.com/chainlesschain/chainlesschain/actions/runs/41206368406) · [独立公共回读](https://github.com/chainlesschain/chainlesschain/actions/runs/41241946884)。

<!-- docs-code-git-sync-2026-10-30 -->

## 历史公开 CLI：0.166.135（2026-10-31）

CLI **0.166.135** 与 Open VSX **0.37.173** 已公开并完成制品核验。JetBrains **0.4.189** 已通过完整测试并成功上传，仍待 Marketplace 审核/上架；现有公开 **0.4.188** 仍推荐 CLI **0.166.133**。Kernel 保持 **0.1.11**。本版修复 Responses 断连与取消结算、完成后等待 EOF、上下文摘要预算，以及启动恢复的空白名单与非法配置问题。安装 `npm i -g chainlesschain@0.166.135 --registry https://registry.npmjs.org` 后重启已有聊天宿主。[本版升级指南](./cli-ide-update-2026-10-31-135) · [实际发行状态](https://github.com/longfa/chainlesschain/blob/feature/fix-openai-turn-termination/docs/research/cli/evidence/release135-public/publication.json)。PR #513 等待 JetBrains 公开核验后再合并。Microsoft Marketplace 暂缓，PC/mobile 保持 **v5.0.3.143**。

上一轮 OpenAI 36+9 已完成独立验收 **39/45**；原火山历史 **34/45** 单列。工程回归和发行不改写两组模型任务结果。

用户随后授权有可测试包即可开始，不等待 JetBrains 审核，并限定先重测失败的 **6 项**。本轮 **1/6** 通过（`verify-26`），其余 **5** 项仍未通过独立验收；跨版本累计 **40/45**，不是新版完整 45 项重跑的成功率。[完整结果](https://github.com/longfa/chainlesschain/blob/feature/fix-openai-turn-termination/docs/research/cli/verify01-openai-135/retest-six-99b93fc209/REPORT.md)记录 100/100 完整用量、约 **$5.880530** token 估算和已完成的临时密钥清理，实际账单未知。

## 历史公开 CLI：0.166.133（2026-10-30）

安装：`npm i -g chainlesschain@0.166.133 --registry https://registry.npmjs.org`。Open VSX **0.37.171** / JetBrains **0.4.188** 均已公开并完成制品核验，两个 IDE 均推荐 CLI **0.166.133**，Kernel 保持 **0.1.11**。升级后重启聊天宿主，运行 `cc --version` 与 `cc doctor`。

本版修复 OpenAI Responses 工具续接丢失空 `reasoning.summary` 导致的 HTTP 400，统一 `cc ui` 各模型入口的自进化开关读取，并支持不限于 Ollama 的自定义 OpenAI 兼容本机 / 局域网模型平台。准确发行源码 `2eb0c5b1e048509362f9d980f94acee55c2ffa9f` 通过三系统 CLI CI / Strict Sandbox；[OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/41073612529)与[独立公开回读](https://github.com/chainlesschain/chainlesschain/actions/runs/41075409835)均通过。

[本版升级指南](./cli-ide-update-2026-10-30-133)说明修复、安装与限制。真实任务历史自动累计 **34/45**；发行与回归不增加任务通过数，OpenAI 36+9 在配套包公开核验后另行执行。Microsoft Marketplace 暂缓，PC/mobile **v5.0.3.143** 独立发行；正式付费 / 原生生产准入保持原有边界。

## 历史公开 CLI：0.166.132（2026-10-30）

安装：`npm i -g chainlesschain@0.166.132 --registry https://registry.npmjs.org`。Open VSX **0.37.170** / JetBrains **0.4.187** 均已公开并推荐 CLI **0.166.132**，Kernel 保持 **0.1.11**。升级后重启聊天宿主，运行 `cc --version` 与 `cc doctor`。准确发行源码为 `772fcdbda85bcf91df95bfced5b476dcf4c74614`；[实际发行回执](https://github.com/longfa/chainlesschain/blob/0d57ebfea919ae941a36a1f11a9ee10964722120/docs/research/cli/evidence/release132-public/publication.json)与[本版升级指南](./cli-ide-update-2026-10-30-132)记录三系统门禁、OIDC 与三包公开字节核验。

本版在截断、过滤或显式不完整终态下保护当前任务，不执行相关工具，也不误报完成；截断后仅在完整用量入账且预算允许时，最多重新规划一次。配对 IDE 推荐同一 CLI，没有独立界面改动。自动验收仍 **34/45**，已安装辅助回归 **3 项**另计；新原生计划仅已准备、尚未派发。原 broker 403、Memory 冷 SLO 与历史未决边界保留，**NOT_PAID_READY / NOT_ADMITTED / HOLD** 不变。Microsoft Marketplace 暂缓，PC/mobile **v5.0.3.143** 独立发行。

## 历史公开 CLI：0.166.131（2026-10-29）

安装：`npm i -g chainlesschain@0.166.131 --registry https://registry.npmjs.org`。Kernel **0.1.11** 已先行公开。升级后重启聊天宿主，运行 `cc --version` 与 `cc doctor`。Open VSX **0.37.169** / JetBrains **0.4.186** 均已公开并通过官方制品比对，均推荐 CLI **0.166.131**。Microsoft Marketplace 暂缓。

本版包含显式独立 Goal `verify:` 检查、Memory 目录身份与取消修复、MCP 子任务与晚连接隔离、Skills 下载取消、压缩前后规则刷新和临时 worktree 生命周期修复，并更新 Terra 能力与计费合同。完整三系统 CLI / Strict / Kernel 检查已通过；[OIDC 发行](https://github.com/chainlesschain/chainlesschain/actions/runs/40862685540)与[独立公开回读](https://github.com/chainlesschain/chainlesschain/actions/runs/40866417524)确认不可变包和签名来源；[发行证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release131-public/publication.json)。

真实任务累计仍为 **34/45**，剩余 **11** 项；发行和本地测试不增加任务完成数。完整 Memory SLO、真实语义与双 IDE 验收仍待完成，`verify:` 不会自动进入当前 native 生成流程；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。PC / 移动端继续使用独立 **v5.0.3.143**。下方旧版本说明保留历史范围。

## 历史公开配对（2026-10-29）：CLI 0.166.130

安装：`npm i -g chainlesschain@0.166.130 --registry https://registry.npmjs.org`。Open VSX **0.37.168** 与 JetBrains **0.4.185** 已公开并推荐 CLI **0.166.130**；升级后重启聊天宿主，运行 `cc --version` 和 `cc doctor`。Microsoft Marketplace 仍未发布，VS Code 可安装 [Open VSX 的版本化 VSIX](https://open-vsx.org/api/chainlesschain/chainlesschain-ide/0.37.168/file/chainlesschain.chainlesschain-ide-0.37.168.vsix)。

本版将 Goal 模型复查纳入原请求预算、取消和输出限制，并以当前工作区字节绑定完成证据；未知用量、不完整覆盖或外部修改阻止完成声明。修复安全测试映射摘要和审计工作流的 checkout 性能，保留原断言与门禁。CLI 与双 IDE 均来自不可变源码 `f3015e799624b81af564aaaa1b7701c0a5c70e26`；完整三系统 CLI CI / Strict Sandbox、IDE 宿主门禁、OIDC 发布与公开制品回读通过。JetBrains 已批准、列出且可下载。[发行证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release130-public/publication.json) · [IDE 安装](./ide-plugin)。

公开 `.130` 固定使用 `@chainlesschain/context-memory-kernel@0.1.10`；主分支后续的 kernel `0.1.11`、独立 `verify:` Goal checker、Memory 磁盘取消 / 缓存和 Terra 能力 / 计费改动尚未发布，需另行完成子包发布与精确源码门禁。

历史累计合格交付 **34/45**（普通 **27/36**、首次入口 **7/9**），剩余 **11** 项；冻结正式评测仍为 **NOT_RUN（0/36、0/9）**。发布与 CI 不增加任务验收，**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。 [36+9 任务实际完成表](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/verify01-36-plus-9-task-list.md)。PC / 移动端保留独立发行 **v5.0.3.143**，本轮未发布客户端。下方带版本章节为历史记录。

## 历史发布（2026-10-29）：CLI 0.166.129

CLI **0.166.129**、Open VSX **0.37.167**、JetBrains **0.4.184** 已公开并完成归档回读，两个 IDE 均推荐 `.129`。CLI 准确发行源 `fd8a21637a` 的三系统 CLI CI / Strict Sandbox、OIDC 和独立回读通过；IDE 发行源为 `800e9cc997`。PC / 移动端仍为独立发行的 **v5.0.3.143**。

安装 `npm i -g chainlesschain@0.166.129 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version` 和 `cc doctor`。本版加强复查上下文隔离并统一实验性 Codex App Server 兼容清单，两者默认关闭。后续主分支的独立 Goal checker、Memory 磁盘 / 缓存修复和 Terra 能力 / 计费尚未发布。

[.129 历史升级指南](./cli-ide-update-2026-10-29) · [公开回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release129-public/publication.json)。跨版本累计 **34/45**、**11** 项未完成，不是 `.129` 单轮成功率；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。Microsoft Marketplace 暂缓，VS Code 可使用版本化 VSIX。下方带日期记录保留历史范围。

## 历史发布（2026-10-28）：CLI 0.166.128

CLI **0.166.128**、Open VSX **0.37.166**、JetBrains **0.4.183**；两个 IDE 均推荐 CLI `.128`，移动/PC **v5.0.3.143** 已公开。CLI 发行源为 `dfa158e361`，IDE 发行源为 `6551a06c2f`，客户端冻结源为 `036d2b8be2`；默认分支的文档与未提交复测工具不作为已发布代码。CLI 三系统双门禁、OIDC、制品与签名来源回读，IDE 公开下载，以及客户端 22 个资产与三套桌面更新元数据均已核验。

安装 `npm i -g chainlesschain@0.166.128 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version` 与 `cc doctor`。本版包含 Goal 证据与检查点可靠性、默认关闭的交付复查、会话模型覆盖、MCP/Skills 多语言发现和 Memory 索引候选优化。

[升级指南](./cli-ide-update-2026-10-28) · [Agent 选项](./cli-agent) · [IDE 模型配置](./ide-plugin) · [发布回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release128-public/publication.json)。累计验收仍为 **32/45**、**13** 项未完成，**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留；Microsoft Marketplace 未发布。

## 历史发布（2026-10-27）：CLI 0.166.127

2026-10-27 当前公开：CLI **0.166.127**、Open VSX **0.37.165**、JetBrains **0.4.182**，两个 IDE 推荐 `.127`；移动与 PC 产品 **v5.0.3.142** 已公开，22 个资产通过回读。自进化改为可选开启，新安装与旧自动本地部署默认关闭。跨版本累计 **32/45**、**13** 项未完成，本轮未新增模型任务验收；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。

安装：`npm i -g chainlesschain@0.166.127 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`、`cc doctor`。详见[本轮升级指南](./cli-ide-update-2026-10-27)与[自进化开关](./self-evolution-configuration)。Open VSX 和 JetBrains 已公开且均推荐 .127；Microsoft Marketplace 仍未发布。以下章节是历史发行记录。

## 历史发布（2026-10-26）：CLI 0.166.125

CLI **0.166.125** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/40274009347) 公开发布。修复 Python `["git", *args]` 成功执行后，下一轮历史投影误报损坏 JSON 并退出的问题，同时覆盖已知代码路径中的 JavaScript 展开、对象解包及部分运算表达式。严格 JSON 校验、脱敏、预算及历史证据验证继续生效。

安装：`npm i -g chainlesschain@0.166.125 --registry https://registry.npmjs.org`，随后重启 CLI、`cc ui` 或 IDE 聊天宿主，运行 `cc --version` 和 `cc doctor`。精确提交 `4285a55c2f4dfb0c0eddb7cb8f63fc73f2ff1a2b` 的 Linux、Windows、macOS CLI CI 与 Strict Sandbox 均通过；公开归档与不可变 CI 制品逐字节一致，签名来源、十个子依赖版本和离线变更日志身份已核验。[发布证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release125-public/publication.json)。

当前公开插件为 Open VSX **0.37.162** / JetBrains **0.4.179**，推荐标记仍为 CLI **0.166.123**。本次只发布 CLI，子包版本不变；候选 `.124` 被 CI 拦截且未发布，标签保留。未新增真实模型任务验收，累计仍为 **32/45**、**13** 项未完成，**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。详见 [CLI .125 升级指南](./cli-ide-update-2026-10-26)。

## 历史发布（2026-10-26）：CLI 0.166.123

CLI **0.166.123** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/40251206428) 公开发布，Session Core **0.3.24** 已先行发布并核验。修复命令行模型设置串用造成的火山引擎 404、Windows 首字前的 ACL 进程启动开销，以及 Python f-string 表格标签被误判为损坏 JSON 导致 Agent 退出。权限检查仍逐次验证，超时使用单调时钟，临时项目目录可正常清理；历史投影证据继续可验证。

安装：`npm i -g chainlesschain@0.166.123 --registry https://registry.npmjs.org`，随后重启 CLI、`cc ui` 或 IDE Agent 会话。源提交 `8096acf1ec0bc5e7b25810f5cc08128ba90aca3b` 的三平台 CLI CI 与 Strict Sandbox 均通过，公共包与不可变 CI 制品一致，npm provenance 和十个直接子依赖版本已核验。[发布记录](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release123-public/publication.json)。

现有 IDE 版本为 Open VSX **0.37.161** / JetBrains **0.4.178**，其推荐标记仍是 CLI **0.166.121**；本次未发布 IDE 或原生产品。真实模型任务验收仍为 **32/45**，**13** 项未完成，**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保持。候选 `.122` 未通过 CI，未发布；其源标签保留。

## 历史发布（2026-10-23）

CLI **0.166.117** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/39845469661) 发布到 npm，并完成公共制品、签名来源和独立安装回读。修复 Python/JavaScript 代码字面量被 Evolution ingress 误判为损坏 JSON、异常退出时遗漏已完成工具轮次结算，以及图片与文本预算混算和长工具输出截断的问题。Session Core **0.3.22** 与 Personal Data Hub **0.4.66** 已先于 CLI 发布。安装命令：`npm i -g chainlesschain@0.166.117 --registry https://registry.npmjs.org`。Open VSX **0.37.159** 已公开并验证下载；JetBrains **0.4.176** 已批准并验证公开下载。两者推荐 CLI **0.166.117**。[发布证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release117-public/publication.json)。本次未新增真实模型任务验收；下方历史发行记录与限制继续保留。

当前操作见[CLI .117 升级指南](./cli-ide-update-2026-10-23)与[输入、图片预算和恢复](./agent-input-and-recovery)。

<!-- release112-status -->

## 历史已验证版本：CLI .112 / IDE .155 与 .172

2026-10-22 历史回读：npm CLI **0.166.112**、Open VSX **0.37.155** 与 JetBrains Marketplace **0.4.172** 均已公开下载验证；两个 IDE 均推荐 CLI **0.166.112**。

CLI 历史发行源码为 `35a2508d156152a61d74fbf8135fcfa1225fe235`；准确提交的 CLI CI **71** 项和 Strict Sandbox **5** 项作业通过，随后经 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/39661868416) 发布。公共 tarball 完整性、npm provenance 的源码与 run 绑定已核验；Session Core **0.3.21** 先于 CLI 发布。

两个历史 IDE 标签 `ide-vscode-v0.37.155` 与 `ide-jetbrains-v0.4.172` 均绑定源码 `ae27ef6dfc8cf1e45bf084030816b02c77dc2a34`。[Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/39673804362)和 [JetBrains 发布 attempt 2](https://github.com/chainlesschain/chainlesschain/actions/runs/39676899944/attempts/2)门禁通过，JetBrains 公开状态为 `approve=true`、`listed=true`、`hidden=false`。公开制品的版本与 CLI 推荐值已核验，见[历史发行证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release112-public/publication.json)。

CLI .112 resolves saved model provider settings, native Gemini/Anthropic protocol routing, Ollama URL normalization, and generated local signing-key paths.

```bash
npm i -g chainlesschain@0.166.112 --registry https://registry.npmjs.org
cc --version
cc doctor
```

该历史发行没有新增真实模型任务验收；本地 Ollama 验证由用户升级后进行。跨版本历史合格交付 **31/45**（普通 **26/36**、首次 **5/9**），剩余 **14** 项；累计值不代表 .112 的单轮成功率。**NOT_PAID_READY**、**NOT_ADMITTED** 与自动晋升 **HOLD** 保留。Microsoft Marketplace 未发行；原生产品 **v5.0.3.140** 独立安装、授权和验收。

## Previous verified release: CLI .108 / IDE .153 and .170

<!-- release108-status -->

## 2026-10-21 CLI .108 / IDE .153 与 .170 状态

2026-10-21 核对：

npm CLI **0.166.108**: 已公开，精确提交发行门与公开制品回读通过; source `e77c7ba85783576ac523dd73bc760bda63d91f3b`; [Actions 1](https://github.com/chainlesschain/chainlesschain/actions/runs/39484583983); [receipt](https://github.com/longfa/chainlesschain/blob/08ffc589ec0f0c7ad5af87eb54c5efcce739a2f9/docs/research/cli/evidence/release108-public/publication.json).

Open VSX **0.37.153**: 已公开，精确提交发行门与公开制品回读通过; source `e77c7ba85783576ac523dd73bc760bda63d91f3b`; [Actions 1](https://github.com/chainlesschain/chainlesschain/actions/runs/39486919504); [receipt](https://github.com/longfa/chainlesschain/blob/08ffc589ec0f0c7ad5af87eb54c5efcce739a2f9/docs/research/cli/evidence/release108-public/publication.json).

JetBrains Marketplace **0.4.170**: 已公开，精确提交发行门与公开制品回读通过; source `e77c7ba85783576ac523dd73bc760bda63d91f3b`; [Actions 1](https://github.com/chainlesschain/chainlesschain/actions/runs/39486921296/attempts/2); [receipt](https://github.com/longfa/chainlesschain/blob/08ffc589ec0f0c7ad5af87eb54c5efcce739a2f9/docs/research/cli/evidence/release108-public/publication.json).

本轮没有新的模型任务补测。历史 `.105/.150/.167` 轮生成和独立验收各 **20/20**，新增通过 **6** 项；跨版本累计候选合格交付 **31/45**（普通 **26/36**、首次 **5/9**），剩余 **14** 项；这不是 .108 单轮成功率。**NOT_PAID_READY**、**NOT_ADMITTED** 与自动晋升 **HOLD** 保留。Microsoft Marketplace 未发行。原生产品 **v5.0.3.140** 独立发行；桌面互通仍需匹配构建、桌面授权和原生确认。

CLI .108 在会话恢复与压缩时保留完整工具轮次，提供有界重复读取提示，并在状态锁竞争时持久保存后台 worker 的终态。IDE .153 / .170 配对 CLI .108。仓库 Python 调度诊断不包含在 npm 包中。子包版本不变：Agent SDK 0.2.15、Session Core 0.3.20、Context/Memory Kernel 0.1.10、Personal Data Hub 0.4.65。

已公开的 Open VSX 0.37.153 与 JetBrains Marketplace 0.4.170 均推荐已公开 CLI 0.166.108。三个渠道均通过精确提交发行门与公开制品回读验证。

```bash
npm i -g chainlesschain@0.166.108 --registry https://registry.npmjs.org
cc --version
cc doctor
```

升级后重启宿主并运行 Doctor。下方保留各日期的历史状态与原始证据。

## 历史：2026-10-20 CLI .107 / IDE .152 与 .169 已公开

2026-10-20 核对：npm CLI **0.166.107**、Session Core **0.3.20**、Open VSX **0.37.152** 与 JetBrains **0.4.169** 已公开，两个 IDE 均推荐 CLI `.107`。CLI 发行源码为 `6775d7a2de`，IDE 为 `94429fada4`，完整发行门与公开制品回读通过。历史 `.105/.150/.167` 补测生成和独立验收各 **20/20**，新增通过 **6** 项；跨版本累计候选合格交付 **31/45**（普通 **26/36**、首次 **5/9**），剩余 **14** 项。本轮未运行新的模型任务补测，累计覆盖不是 .107 单轮成功率。Microsoft Marketplace 未发行。

```bash
npm i -g chainlesschain@0.166.107 --registry https://registry.npmjs.org
cc --version
cc doctor
```

升级 Open VSX .152 或 JetBrains .169 后重启宿主并运行 Doctor。目标互通还需匹配桌面源码构建、独立授权和原生确认；原生产品 .140 单独发行。见[当前升级指南](./cli-ide-update-2026-10-20)与[目标草稿指南](./goal-drafts-current)。下方记录保留各日期的历史范围。

## 2026-10-16 发布与升级（历史快照）

2026-10-16：公开 CLI **0.166.103**、Open VSX **0.37.148** 与 JetBrains **0.4.165**，两个 IDE 均推荐 CLI `.103`。CLI 发行提交 `b235ac8068`，VS Code `c8a64caa92`，JetBrains `fa64840216`；主线核对至 `920f263e3f`。Session Core **0.3.19**、Kernel **0.1.10**、PDH **0.4.65**；原生产品 **v5.0.3.140** 独立发行。正式预算保持 **NOT_PAID_READY**，36+9 **NOT_RUN（0/36、0/9）**、native **NOT_ADMITTED**、自动晋升 **HOLD**。

安装 CLI .103，升级 Open VSX .148 或 JetBrains .165，重启聊天宿主后运行 Doctor。两条 IDE 发行分别使用独立准确提交，Microsoft Marketplace 尚未发行。128 会话草稿容量回收已在公开 .148；模型层级、引用快照、预算错误与草稿处理见[本轮指南](./cli-ide-update-2026-10-16)及[增量设计](/design/release-runtime-update-2026-10-16)。

## 2026-10-15 发布与升级（历史快照）

公开 CLI **0.166.101**、Open VSX **0.37.145** 与 Context/Memory Kernel **0.1.10**；标签 `v-npm-0-166-101` 指向 `6752b49e1e`，该提交的 CLI CI 和 Strict Sandbox 成功。JetBrains Marketplace API 已列出 **0.4.162**，源码候选 **0.4.163** 的公开状态仍待核验。原生产品继续为独立 **v5.0.3.140**。安装、压缩错误和草稿恢复步骤见[本轮指南](./cli-ide-update-2026-10-15)。

耐久正式预算 authority 代码已包含在本轮源码中，但仍 **NOT_PAID_READY**，正式付费评测拒绝启动。正式 36+9 **NOT_RUN**、完整 native review **NOT_ADMITTED**、自动晋升 **HOLD**。不要把 CLI、IDE 或网站发行等同于这些验收。

## 2026-10-13 发布与升级（历史快照）

2026-10-13：CLI **0.166.100** 与 Open VSX **0.37.144** 已公开，发行源码 `6a8db627c8`，文档核对主线 `283634169a`。JetBrains **0.4.162** 已上传，公开上架与下载待核验；已核验公开 **0.4.161** 推荐 CLI `.99`。Session Core **0.3.19**、Kernel **0.1.9**、SDK **0.2.14**、PDH **0.4.64** 与产品 **v5.0.3.140** 保持独立版本。

安装 `chainlesschain@0.166.100` 与 Open VSX .144 后，重启聊天宿主并运行 Doctor。JetBrains .162 已上传，公开上架与下载尚待核验，不能把宿主门禁通过当作 Marketplace 已公开；已核验 .161 的推荐 CLI 为 .99。详见[逐步升级与故障排查](./cli-ide-update-2026-10-13)及[本轮设计](/design/release-runtime-update-2026-10-13)。

本轮包含有界流式重试、可见输出防重放、Chat 回调传递、工作树登记重读及 IDE 刷新修复；还承接 .97–.99 的私有存储诊断、任务交付和文件字节保护。CLI 与 Open VSX 已完成准确发行源码的 Actions 门禁、发布和公开制品核对。Session Core .19 / Kernel .9 使用已发布子包，SDK、PDH 和产品 .140 不因此重新发行。

正式 36+9 保持 **NOT_RUN**，完整 native review 为 **NOT_ADMITTED**，自动晋升 **HOLD**；预算 PR #436 未进入本次发行，仍为 **NOT_PAID_READY**。 原始失败和历史诊断仍保留，局部真实模型 smoke 不作为正式样本或完整费用结论。

## 2026-10-10 发布与升级（历史快照）

2026-10-10 公开回读：CLI **0.166.96**、Agent SDK **0.2.14**、Open VSX **0.37.140**、JetBrains **0.4.158** 已公开，两个 IDE 均推荐 CLI `0.166.96`，准确发行提交 `da91e730d8`。Session Core **0.3.18**、Context/Memory Kernel **0.1.8**、PDH **0.4.64** 保持独立版本；产品 **v5.0.3.140** 仍来自 `f733f92cb9`。源码核对至 `main@2650447476`。本轮改善并发权限设置、JetBrains 审批卡片布局与失败诊断，补齐 Windows 私有工具链和清理取证；正式 36+9 评测保持 NOT_RUN，完整 native review 保持 NOT_ADMITTED，自动晋升 HOLD。

安装 `chainlesschain@0.166.96`（官方 registry），核对 `cc --version` 与 `cc doctor`，升级 Open VSX 0.37.140 或 JetBrains 0.4.158 后重启聊天宿主。详见[逐步升级与故障排查](./cli-ide-update-2026-10-10)及[本轮设计](/design/release-runtime-update-2026-10-10)。SDK 0.2.14 先于 CLI 经过既有 OIDC 发布；`.95` 复用检查失败没有发布，失败标签保留。

发行提交的 CLI CI 71/71、Strict 5/5、IDE 18 成功/1 条件跳过、ARM64 10/10 已归档；后续文档头 Windows Scheduler 非必需 smoke 曾失败，根因未确认，不能用发行通过记录覆盖。正式 36+9、完整 native review 与长时验收保持开放。

## 2026-10-08 发布与升级（历史快照）

2026-10-08 最新回读：公开 CLI **0.166.93**、Open VSX **0.37.138**、JetBrains **0.4.156**，IDE 推荐 CLI `0.166.93`；Session Core **0.3.18**、Context/Memory Kernel **0.1.8**、PDH **0.4.64**。CLI/IDE 发行提交 `65e8c21d3a`；独立产品 **v5.0.3.140** 来自 `f733f92cb9`，已公开桌面、Android 与 iOS 制品。源码核对至 `1e5477aebe`。组织目标、授权记忆、站内通知、IDE 调查恢复与 RRSI 有界读取已进入本轮对应制品；后续 Windows 冻结工具链及 Node runtime 验证仍是实验，未获生产准入。

| 组件                               | 公开版本                | 核验状态                                                             |
| ---------------------------------- | ----------------------- | -------------------------------------------------------------------- |
| npm CLI                            | 0.166.93                | 准确提交 CLI CI 71 成功、Strict 5/5、OIDC；公开归档 SRI 和包身份通过 |
| Session Core / Memory Kernel / PDH | 0.3.18 / 0.1.8 / 0.4.64 | 公开归档可获取；CLI 精确依赖已对齐                                   |
| Open VSX / JetBrains               | 0.37.138 / 0.4.156      | 官方 API 与实际归档回读；均推荐 CLI .93                              |
| Desktop / Android / iOS            | v5.0.3.140              | 全平台公开资产；原生签名与渠道独立核验                               |

1. 关闭客户端并备份持久数据，SQLite 与其 WAL / SHM 文件一并保留。
2. 执行 `npm i -g chainlesschain@0.166.93 --registry https://registry.npmjs.org`，再用 `cc --version` 核对实际版本。
3. 升级 Open VSX `0.37.138` 或 JetBrains `0.4.156`，重启聊天宿主并通过 Doctor 检查实际 CLI 路径。Microsoft Marketplace 状态独立。
4. 从[产品 .140 下载页](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.140)安装对应平台客户端。Android 提供三种 APK 和 AAB；AAB 用于商店提交。iOS ad hoc IPA 仅适用于描述文件授权设备，App Store / TestFlight 另行审核。

桌面 Windows / macOS 公开资产沿用未代码签名分发，macOS 未公证；Android release 签名和 iOS ad hoc 签名不代表桌面代码签名。发布流程继续使用 GitHub Actions OIDC，产品标签不触发 workspace npm 发布。

CLI [CI](https://github.com/chainlesschain/chainlesschain/actions/runs/37702363181)、[Strict](https://github.com/chainlesschain/chainlesschain/actions/runs/37702364146)与[OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/37711516449)来自同一 `65e8c21d3a`。产品经 [Actions 最终发布 37745138373](https://github.com/chainlesschain/chainlesschain/actions/runs/37745138373) 复核来源及完整资产后成功公开。原 Release 与中间恢复失败记录保留，不能写为原工作流全绿；最终发布未替换制品或移动产品标签。

本次公开回读核对四个 npm 归档、实际 VSIX / ZIP、IDE 版本配对和产品清单；没有重新执行全套产品安装或业务回归。Windows runtime 胶囊仅为源码实验，RRSI 效果实验和自动晋升保持 NOT_RUN / HOLD。见[最新设计](/design/release-runtime-update-2026-10-08-latest)。

## 前次核对（.92 / .139 历史快照）

> 2026-10-07 核对：CLI **0.166.92**、Session Core **0.3.17**、Context Memory Kernel **0.1.7** 已按子包 → CLI 顺序通过 GitHub Actions OIDC 发布，公开归档、精确依赖和签名来源均已回读。Open VSX **0.37.137** 与 JetBrains **0.4.155** 已公开并完成实际制品下载与 CLI `0.166.92` 配对核验。本轮四个标签均指向 `e812a89952`；[产品 **v5.0.3.139**](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.139) 已公开 Windows、macOS、Linux、Android 与 iOS 制品。当前状态见[本轮公开回读记录](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release-publication-0.166.92-e812.json)。

## 前次 2026-10-08 源码核对与升级范围

2026-10-08 核对：公开 CLI **0.166.92**、Open VSX **0.37.137**、JetBrains **0.4.155**，两个 IDE 均推荐 CLI `0.166.92`；Session Core **0.3.17**、Context/Memory Kernel **0.1.7**、PDH **0.4.64**。发行提交 `e812a89952`，产品 **v5.0.3.139** 已公开。主线核对至 `381f8018ef`：产品已包含个人目标巡检/动作/独立验收与组织任务工作台；个人记忆面板、组织转移/风险/共享目标/巡检/验收/记忆、站内通知和 IDE 调查循环恢复属于后续源码。

共享目标/通知和循环恢复尚未进入以上公开制品。产品 .139 已包含个人目标巡检/动作/验收和组织任务工作台；个人记忆核心存在但没有操作面板。主线还新增组织转移、风险、目标与共享记忆 UI。实际能力需核对安装包发行树或源码宿主，不能由版本数字推断。

[公共回读](https://github.com/longfa/chainlesschain/blob/97dca564a65abac777bd8680610c953f4db48b33/docs/research/cli/evidence/documentation-release-status-2026-10-08.json)重新检查 npm 归档 SRI、精确子包依赖、公开商店和准确发行提交的 GitHub Actions；后续源码未因此取得发行资格。详见[设计增量](/design/governance-runtime-update-2026-10-08)。

## 2026-10-07 本轮发布状态

下表逐组件列出实际发布状态与签名方式。各渠道的公开制品、版本配对和产品构建结果分别核对。

| 组件                  | 本轮版本                          | 已验证状态与证据                                                                |
| --------------------- | --------------------------------- | ------------------------------------------------------------------------------- |
| Session Core          | `0.3.17`                          | OIDC 发布、公开归档下载及精确提交签名来源核验通过                               |
| Context/Memory Kernel | `0.1.7`                           | 三平台 CI、OIDC 发布、公开归档及精确提交签名来源核验通过                        |
| npm CLI               | `0.166.92`                        | CLI CI 70 成功 / 1 条件跳过、Strict 5/5；公开字节、来源与精确子包依赖核验通过   |
| VS Code / VSCodium    | `0.37.137`                        | Open VSX 已公开、可下载；本地与公开 VSIX SHA256 一致                            |
| JetBrains             | `0.4.155`                         | Marketplace 已审核公开；公开 ZIP 版本、plugin ID 与推荐 CLI `0.166.92` 核验通过 |
| 产品 / Desktop        | `5.0.3.139` / `5.0.3-alpha.139`   | Windows / macOS / Linux 制品已公开；Windows、macOS 未代码签名，macOS 未公证     |
| Android               | `5.0.3.139`，versionCode `503139` | release 签名 arm64、armeabi、通用 APK 与 AAB 已公开                             |
| iOS                   | `5.0.3`，build `139`              | ad hoc 签名 `ChainlessChain.ipa` 已公开，设备须在描述文件授权范围内             |

发布顺序为子 npm 包 → CLI → IDE 插件 → 移动端和桌面端。每个 npm 包通过 GitHub Actions OIDC 发布后，先核对公开下载及下游精确依赖，再进入下一阶段。桌面与移动端排在 IDE 插件之后，按独立产品流程核对构建、签名与制品；App Store、Google Play 和 TestFlight 状态另行列示。

精确发行提交的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/37619216418)、[Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/37619282422) 和 [npm OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37626685269) 已成功。[Open VSX](https://github.com/chainlesschain/chainlesschain/actions/runs/37632727157) 与 [JetBrains](https://github.com/chainlesschain/chainlesschain/actions/runs/37632727660) 发布及官方回读成功，产品进度见[独立 Release 流程](https://github.com/chainlesschain/chainlesschain/actions/runs/37637876986)。

本轮修复包括 Session Core 调度数据库在 Windows WAL/SHM 文件权限保护前完成实际初始化，以及 record/replay 对规范摘要的 PII 误报处理；捕获内容仍接受密钥和 PII 扫描。桌面打包与 RRSI 证据夹具的验证修复不代表新增用户功能已获得独立验收。JetBrains 安装 ZIP 测试宿主关闭开发自动插件重载，精确发行提交的 Linux、macOS、Windows 真实宿主与重启验证已通过。

RRSI 目录和 marker 文件保留完整 64 位物理身份，修复 Windows 大整数被舍入后将不同对象判为同一对象的问题；身份不匹配仍会 HOLD，不会自动改写已认证记录。产品发布流程在所有平台构建前核验独立发布的 CLI 与公开可下载子包，已移除 npm token 回退路径；依赖缺失时停止并先完成 OIDC npm 发布。

CLI `0.166.92`、Open VSX `0.37.137` 与 JetBrains `0.4.155` 已公开，可按以下顺序升级：

1. 如涉及存储迁移，先备份并停止旧 writer；旧 Memory v2 reader 可能拒绝新索引 descriptor，降级须使用兼容快照，默认 shadow 不触发迁移。
2. 安装 `npm i -g chainlesschain@0.166.92 --registry https://registry.npmjs.org`，通过 `cc --version` 核对实际 CLI。
3. 安装对应的 Open VSX `0.37.137` 或 JetBrains `0.4.155`，重启聊天宿主或 IDE，并通过 Doctor 核对运行时身份与能力。版本配对不能替代实际能力观察。
4. 从[产品下载页](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.139)选择对应的桌面或移动端安装包，核对原生应用与其实际使用的 CLI 版本。复制 SQLite 数据前先关闭桌面客户端，并保留 WAL/SHM 文件。Windows、macOS 制品未代码签名，macOS 未公证；Android 使用 release 签名。iOS 本轮使用 ad hoc 签名 IPA，安装设备须在描述文件授权范围内，App Store 与 TestFlight 是独立分发渠道。

## CLI 0.166.91 历史公开版与当时主线范围（2026-10-07）

安装 `npm i -g chainlesschain@0.166.91 --registry https://registry.npmjs.org`，核对 `cc --version`，升级 IDE 后重启聊天宿主。Open VSX 0.37.136、JetBrains 0.4.154 均推荐该版本；Microsoft Marketplace 未发行。

CLI 发行 SHA 为 `23afea300b`，其 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/37531434920) 70 成功/1 条件跳过、[Strict](https://github.com/chainlesschain/chainlesschain/actions/runs/37531486827) 5/5、[OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37545002224)成功。子包 Session Core 0.3.16、PDH 0.4.64 先行发布，公开归档 SRI、版本、CLI 精确依赖及 provenance 声明已回读。IDE SHA `5b78b8d828` 的 [宿主门](https://github.com/chainlesschain/chainlesschain/actions/runs/37537061385) 18 成功/1 条件跳过；双市场发布工作流成功，JetBrains API 确认公开批准。

主线新增目标/巡检/验收和 RRSI 合同不在上述 CLI/IDE 制品内；桌面新工作区需运行源码，v5.0.3.138 安装包独立。见[目标操作](./project-goals-current)、[RRSI](./rrsi-current)及[公开回读证据](https://github.com/longfa/chainlesschain/blob/ba2d56a289/docs/research/cli/evidence/documentation-release-status-2026-10-07.json)。下面的 0.166.90 段落是上一轮发布记录。

## 概述

本指南分别列出公共 npm、IDE 商店与桌面产品的安装状态，提供升级和本轮新增功能的使用入口。

## 0.166.90 历史公开版本

| 组件                     | 当时公开版本                 | 来源与配对                                    |
| ------------------------ | ---------------------------- | --------------------------------------------- |
| npm CLI                  | **0.166.90**                 | `v-npm-0-166-90` → `28cff6adc8`               |
| VS Code / VSCodium       | **Open VSX 0.37.135**        | 推荐 CLI `0.166.90`；同一发行提交             |
| JetBrains                | **Marketplace 0.4.153**      | 已批准公开；推荐 CLI `0.166.90`；同一发行提交 |
| Session Core / SDK / PDH | **0.3.15 / 0.2.13 / 0.4.63** | OIDC 发布及公开归档核验成功                   |
| Desktop / Android / iOS  | **v5.0.3.138**               | 独立产品发行                                  |

准确发行提交 `28cff6adc8` 的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/37407644585)（70 成功）、[Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/37407644409)（5/5）和 [IDE 宿主门](https://github.com/chainlesschain/chainlesschain/actions/runs/37407686847)（18 成功）通过；条件跳过项不计为通过。[质量与安全](https://github.com/chainlesschain/chainlesschain/actions/runs/37407644385)（9/9）、[npm OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37413002340)及 [Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37414359683)成功。PDH 原生完整测试在 Linux、Windows、macOS 各 4482 项通过、0 失败，125 项显式停用的历史用例跳过；Session Core 各 709 项、SDK 各 83 项通过且无跳过。CLI 公开归档精确依赖 Session Core `0.3.15` 与 PDH `0.4.63`，签名来源绑定本次标签、提交和发布工作流。

JetBrains `0.4.153` 的[标签发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37414370365)成功；公共 API 确认 `approve/listed=true`、`hidden=false`。独立下载 ZIP 的版本和 plugin ID 已核验，CI 归档原始文件内容全部与公开 ZIP 一致；压缩归档的整体字节不同，不据此声称作者签名已配置。Microsoft Marketplace 未发行；官方 VS Code 从 Open VSX 下载 VSIX 后使用“从 VSIX 安装”。

## 0.166.90 升级步骤

```bash
npm i -g chainlesschain@0.166.90 --registry https://registry.npmjs.org
cc --version
```

Open VSX 用户升级插件至 `0.37.135`，然后重启 IDE 聊天宿主。在 Diagnose Bridge 核对实际 CLI 身份与会话能力；静态版本匹配不能替代运行时观察。JetBrains 用户升级插件至 `0.4.153`，与 CLI `0.166.90` 配对后重启宿主。

旧 Memory v2 reader 可能拒绝新索引 descriptor。切换前备份、停止旧 writer；降级需兼容快照。默认 shadow 不触发迁移。

## 核心特性

- **PDH 公开版**：实体与投影意图同事务保存，KG/BM25 分别确认；支持积压查询、分批重试及退休临时 consumer 回执维护。当前宿主使用内存索引，没有连接向量目的地；未知 running 不自动重放。
- **CLI 公开版**：新增离线项目风险评估和任务描述预览，不认证 JSON 身份、不执行真实任务动作。结构化审计脱敏和 RAG 更新/删除顺序已加固。
- **桌面源码**：个人项目待办描述支持预览、原生确认和原子回执；风险只检查逾期与直接依赖。该工作区尚未随公开 `v5.0.3.138` 安装包发行。自动化模拟、低代码设计发布和不支持的 SCIM 出站分别显示真实状态。
- **IDE**：Open VSX `0.37.135` 已公开流式诊断范围、选区替换与过期帧修复；JetBrains `0.4.153` 的标签发布与公共审批回读均已完成。Microsoft Marketplace 未发行。

公开版继续包含 Memory v2 索引分页、冻结评估、Linux cgroup2 恢复、会话能力 Doctor 与慢初始化草稿保护。协议/UI 采集默认关闭；显式采集的原始材料可能包含任务、工具和模型输出。初始化最多等待 120 秒，超时保留草稿并取消本次发送，迟到 init 不补发。

## 显式 Linux 权限宿主与恢复

持久权限宿主须管理员配置私有持久域、固定描述符及官方 writer，普通 CLI 不默认开启。跨进程/Worker 撤销按 100 ms 轮询，清理成功才发停止回执；恢复规则不复活旧许可。cgroup2 恢复重验 boot/inode/所有权，清理确认的遗留进程后才准入，不重放原命令。见[受控宿主说明](https://github.com/longfa/chainlesschain/blob/main/docs/cli/NET02_CONTROLLED_HOST.md)。

## 发布证据与验收边界

本轮按子 npm 包 → CLI → IDE 顺序执行，公共 CLI 精确锁定 Session Core `0.3.15` 与 PDH `0.4.63`。SDK `0.2.13` 升级 Vitest `4.1.11`，工作区 proxy-addr 升级至 `2.0.8`。失败或取消的历史候选不授予本轮发行资格；这里引用的是 `28cff6adc8` 的完整门禁和发布结果。

正式 36+9 样本、真实账号/费用、独立人工签核、真人辅助技术与 8h/24h SLO 仍开放；自动 active Skill 晋升保持 HOLD。静态文档部署不等于 npm、IDE 或桌面产品发版。详细操作见[用户指南](./data-actions-current)与[增量设计](/design/data-actions-update-2026-10-06)，公共观察见[发布后记录](https://github.com/longfa/chainlesschain/blob/feature/docs-release-sync-20261006/docs/research/cli/evidence/documentation-release-status-2026-10-06-final.json)。

## 0.166.84 历史：作用域权限同步撤销

2026-10-02 公开 CLI 为 `0.166.84@d93c9c9766`，当时配套 Open VSX `0.37.126` 与 JetBrains `0.4.146` 均推荐 `0.166.84`。scoped 官方写口在同一运行时、落盘前撤销旧许可；该历史验收不能替代当前源码的持久跨进程/Docker 验收。

## 0.166.83 继承的运行时修复

WS 宿主 owner/revision 与 ABA 变化、文本/JSON/JSONL/stream/REPL 无人值守入口、首次异步检查前冻结的配置及父子工具上限、官方 settings `addRule()` 同步撤销均已进入公开版。launcher 存储根在 settings 环境应用前固定；非法 plugin 环境名称被拒绝，保留变量不会被默认配置覆盖。只读加载不会提前建立 ESM 写桥；Windows 原生 ACL 验证保留完整目录检查与足够预算。

## 0.166.84 历史：设置来源观察与事务基础

严格只读观察包含完整有序候选、缺失文件、别名、未贡献权限的来源、文件身份与摘要，不创建文件、外锚、generation 或权限。显式 Linux settings-authority API 已具备外部目录绑定、guard/prepared/ready 事务与按 transactionId 恢复，但尚未接入默认 permission admission 或官方 settings writer，也没有普通用户启用开关。该基础不能视为默认跨进程权限闭环，Windows 等平台尚未提供等价持久屏障。详见[增量设计](/design/agent-runtime-update-2026-09-26)。

## 0.166.82 继承的调查恢复

Issue 查询、artifact 下载和保存日志解析统一计入调查预算。同一 Issue 跨网页、CLI/API 读取共享目标，关联 PR 与 workflow run 保持独立。失败断言、源码位置和 suite verdict 在压缩、重启及任务交接中保留；日志下载成功不会改写失败结论。调查停滞时保留 Issue、PR、run ID 与失败断言，围绕实际断言做定向复现。

## 0.166.79–0.166.80 Docker 出站增量

`docker-egress` 是 Agent shell 的显式可选后端，只支持 Linux x64/arm64。settings 中须提供 `sandbox.engine: "docker-egress"`、`sandbox.network.allowedDomains` 或 `deniedDomains` 的明确域名规则，以及按 SHA-256 摘要固定的 `image` 和 `relayImage`；启动时另需显式开启 `--sandbox-network`。不能与 `strict` 模式、排除命令或细粒度额外文件路径组合。CLI 仍先完成命令审批，再在无网络容器与独立策略代理之间建立受限通道。代理不可用或策略身份变化时失败闭合，撤销运行中的连接和 shell；结果或清理无法确认时不要自动重试。macOS/Windows、普通 Docker 引擎和所有网络协议均不在此域名出站承诺内。配置细节与源码限制见[运行时增量设计](/design/agent-runtime-update-2026-09-26)。

公开 Open VSX `0.37.126` 已继承 Agent 初始化超时回收修复和模式选择器；上下文校准与真实 provider 轨迹仍是工程诊断证据，不能外推正式质量或全部 provider 验证。

## 0.166.73–0.166.78 历史增量

| 增量           | 用户可见行为                                                                          |
| -------------- | ------------------------------------------------------------------------------------- |
| PM 效果证据    | 先冻结对照计划和 cohort 槽位，复算报告与签名证据；缺失/失败不能从分母删除             |
| Eval 启动准入  | 管理员可在 suite resolver 前接入签名、Ledger CAS 与耐久回读，并绑定 cohort 登记       |
| 调查循环恢复   | Git/CI 查询和日志解析统一计入进展，压缩后保留已收集证据；Windows Bash 经 stdin 执行   |
| 评测导入修复   | 无依赖合同模块避免循环导入读取尚未初始化的 attestation purpose                        |
| 文件锁交接修复 | 保留接替 owner 的锁，已提交事务不再因交接清理误报 ownership 丢失                      |
| Skill 决策边界 | 请求/响应各限 256 KiB；未知模型用量不产生建议，恢复同一会话也阻断后续决策调用         |
| 会话与宿主恢复 | CLI/IDE 分页读取已提交历史并恢复草稿；Stop 与重启后重新对齐权威记录，后台进程清理有界 |

上述范围按提交记录描述，不代表每个中间版本都完成 npm 发行；本节保留 `0.166.90` 的历史范围，当前安装版本请参照页首公开版说明。逐槽签名 PM 回执对账已进入公开 CLI 源码，但仅校验提交给接口的回执；完整启动覆盖、真实收益与总成本仍未认证。离线操作见 [PM 效果评测指南](./pm-effect-evaluation)，实现与限制见[增量设计](/design/agent-runtime-update-2026-09-26)。

## v5.0.3.138 桌面与移动端产品发行

[GitHub Release v5.0.3.138](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.138) 已公开，标签对应 `eb48ffa31139a826796f4e292135493cd93d88d0`。[产品发行工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/35891791525)完成 Windows Setup/Portable、macOS Intel/Apple Silicon DMG、Linux AppImage/deb/rpm、Android release 签名的三种 APK 与 AAB，以及签名 iOS ad-hoc IPA，共 18 个资产。Windows、macOS、Linux 的公开自动更新清单已回读为 `5.0.3-alpha.138`。产品工作流还重新验证了 CLI `0.166.72` 的 npm provenance、标签及精确提交 CI 门禁，但产品标签不能替代独立 npm/IDE 发行身份。

Android 用户应从 GitHub Release 选择对应架构的 APK；AAB 仅供开发者提交 Google Play，本次没有商店上架证明。iOS IPA 通过 ad-hoc 证书导出，只能安装到 provisioning profile 已登记的设备；未通过 App Store 或 TestFlight 分发。Android 应用版本为 `5.0.3.138`，内置 `cc-cli.tgz` 仍固定到 `binariesVersion=20260711` 的内部二进制清单，不等同于独立安装的 npm CLI `0.166.72`。桌面安装包公开也不意味着生产 KMS/PKI、独立 witness/grader 或 automatic active Skill 晋升已具备。

## 0.166.72 历史增量

### 本地 Skill 决策截止与离线评测

本地决策请求达到配置的截止时间时，CLI 记录 `provider-timeout`、未知用量和观察事件，并保留原有 Skill 路由。用户取消和账本结算失败仍会终止请求。离线评测对误建议率使用单侧 95% 精确二项上界，缺少有效分母不能通过质量门。上述工程修复不等于模型效果合格，`--decision-mode` 默认仍为 `off`。

[Laya 本地真实权重联调记录](https://github.com/longfa/chainlesschain/blob/main/docs/research/agents/jev-laya-local-probe-2026-09-23.md)显示，完整 CLI 请求的英文候选元数据会让短中文任务路由到英文权重；该 CPU 环境热请求约需 7–11 秒，超过默认 800 ms 截止。TypeSafe 真实 API、冻结数据集质量、目标环境延迟与费用评测仍未完成。

## 0.166.71 历史增量

### 可选择的 Skill 决策提供方

`cc agent` 支持 `--decision-provider typesafe|laya|system-one`、`--decision-mode off|shadow|suggest`、`--decision-model`、`--decision-base-url` 与 `--decision-timeout-ms`。非 `off` 模式只接受耐久、单 prompt、headless 会话，不能与 `--ephemeral`、交互 REPL 或 `--input-format stream-json` 组合。

现有 Skill 检索与准入先执行，再将最多五个已准入候选的有界摘要交给所选 `/v1/systemone` provider。`shadow` 只持久记录对照观察；`suggest` 仅附加 `routing.decisionSuggestion`，不替换原 `selectedDigest`，也不加载或执行 Skill。TypeSafe 从 `TYPESAFE_API_KEY` 或受管 credential transport 读取凭据；Laya 与通用 System One 服务需要认证时可使用 `DECISION_API_KEY`，不会读取 TypeSafe 凭据。Laya 仅接受 loopback 地址，其他提供方只接受 HTTPS 或 loopback。

当前维护环境尚未完成真实 TypeSafe API 联调，也未完成任何模型在冻结数据集上的质量、目标环境延迟或费用评测，因此默认继续为 `off`。Laya 单题本地联调只验证真实权重路径，并暴露中文路由与 CPU 截止问题。先按[Skill 决策层用户指南](/chainlesschain/jev-decision-layer)使用 `shadow` 收集证据；拟议放量门和 IDE 不扩权边界见[模块 114](/design/modules/114-jev-decision-layer-design)。

## 0.166.68 历史增量

### 浏览器动作与下载隔离

浏览器 observation、navigation、tab creation、history traversal、keyboard action 和 download 分别通过显式 action authority。只读观察授权不能自动升级为导航、按键或下载权限，恢复轮次也不能从旧结果推导新授权。

下载内容以流方式进入耐久 filesystem quarantine，不会直接落入可信工作区。隔离记录绑定来源、摘要、创建/到期时间与 custody 状态；跨进程锁、认证 retain/revoke、崩溃恢复、到期 sweep 和可审计 dispose 防止同一下载被重复裁决或在结果未知时误用。管理员应先审查并明确保留，之后再把文件移动到项目目录。

### PM 隔离与发布顺序

PM exploration runner、reviewer 与 grader 运行在有界子进程中，输入摘要、预算、egress decision、recovery snapshot、benchmark receipt 和退出状态都绑定本轮 governed execution context。该变化不把本地/合成证据升级为生产 authority，Desktop readiness 与 automatic promotion `HOLD` 不变。

发布工作流先构建确定性生成物，再逐一审计 13 个子 npm 包。源码变化但版本未递增、公共 tarball 漂移、标签/Git tree/provenance 不闭合时会在 CLI publish 前停止。本轮先发布 Session Core `0.3.13`、Context/Memory Kernel `0.1.5`、Personal Data Hub `0.4.62`，完成公共回读后再发布 CLI `0.166.68`。

精确 SHA 的完整 CLI CI 与 Strict Sandbox 可由发布标签复用，因此不重复执行整套测试；本地、部分矩阵、超时、取消或旧提交结果不能满足发布门。IDE 必须在 CLI 公共回读后发布。ARM64 failed-job rerun 聚合会按矩阵单元选择最新 attempt，同时保留其他单元在早先 attempt 的成功证据。

## 0.166.64–0.166.65 本次增量

`0.166.64` 允许恢复中的 `read_file` 对已知目标使用显式 offset 与最多 80 行的 limit，避免恢复指引要求“定位后读取”却又被全局恢复暂停拦截。它不允许重新整文件转储，也不开放未知目标。

`0.166.65` 将 `CC_TOOL_RECOVERY_PAUSED` 等合成控制结果与真实工具观察分开：暂停轮次不会推进重复文件读取、远端相同大输出或失败重试计数；下一次模型请求可按恢复建议继续。全局无进展上限与六次真实尝试上限保留，已知远端目标只能在自身较窄 guard 下继续，无关发现继续暂停。

### 0.166.63 受治理 PM 证据与恢复链

PM 场景现在具备训练分区投影、Broad 分支与 Deep 串行轮次、宿主强制 token/tool/墙钟预算，以及 execution/grader/merge/evaluator 四角色 Ed25519 回执。Volcengine adapter 以供应商返回 usage 计量并生成脱敏费用 settlement；settlement 必须经外部 durability retain/resolve 后才能进入签名 execution receipt、evidence bundle 与 PM Ledger。独立业务 grader 回读本轮新建文件或品牌化 Desktop outcome source，不接受模型自评。

Desktop outcome reader 只执行绑定 plan/environment/task、签名数据库路径与 source digest 的固定参数化 `SELECT`。每轮先核对 SQLite backup seal，成功后绑定 execution/grader receipt 与 post-run seal，失败后捕获 failure seal 并永久 taint 当前 host。窄化 transition committer 要求认证、耐久、回读确认；重启时固定 recovery 端口重建最后链头。snapshot-backed 路径先保留并精确回读成功 post-run 或失败 pre-run SQLite backup，再提交绑定快照确认的迁移。

公开 Desktop readiness 继续固定 `readyForExecution:false`、`runtimeVerified:false`、`authenticated:false`、`qualifiesForPromotion:false`。测试使用本地或合成 durability authority，不能替代生产 PKI/KMS、远端故障域、workspace snapshot、原子 restore、真实 Electron DID/RBAC PM E2E 或物理断电验收。详见[受治理 Skill 演进](/chainlesschain/governed-skill-evolution)。

Windows 运行时规范化恢复临时路径、保留存活状态锁，并对 ACL 查询/设置的瞬态超时做有界重试；调度 soak lease 改为有界窗口，避免慢平台因租约提前失效产生误报。这些可靠性修复不扩大 sandbox、promotion 或 Desktop 安装包的发布范围。

Context/Memory Kernel 将任务目标、文件证据、失败、修改、计划和压缩边界写入带 session、revision 与 digest 的权威检查点。CLI 将已验证状态投影为 `.chainlesschain/sessions/<session-id>/WORKLOG.md`；Markdown 缺失或被修改时可以重建，不能通过手工编辑获得权限或覆盖权威状态。

VS Code 标签栏 `↗` / 命令 **Continue in New Conversation with Task Notes** 与 JetBrains **Continue in new chat** 会先等待完整工具边界并保存记录，再打开独立会话。接力只传递已校验记录引用，不复制完整聊天、不继承临时权限或未完成工具；加载失败时不调用模型。使用步骤见[IDE 任务记录与新会话接力](/chainlesschain/ide-task-worklog)。

`TaskCheckpoint` 已同步到 Agent Protocol `0.1.11`、TypeScript Agent SDK `0.2.11`、Python Agent SDK `0.2.9` 及生成的 Kotlin/Swift 投影。

## 0.166.51–0.166.56 历史增量

请求级容量按实际 provider、model、endpoint 与 `contextMemoryModelWindowTokens` 覆盖解析，并让 planner、自动压缩器、会话 ledger、REPL、`cc context --json` 与 IDE 指示条复用同一上下文窗口。主指示只消费主模型调用；子 Agent 或语义压缩调用不会覆盖它。IDE 有真实请求用量时显示 input/output/cache read/cache write，没有时明确标记 transcript `estimated`。大窗口主要按 token 压力压缩，小窗口仍保留消息数保护。

Evolution 部署新增 `init-test` 和 `replace-test`，可在正式 PKI/KMS 未到位时创建明确标记的本机 TEST 环境，再用受限 root-rotation proof 原子切换为正式 descriptor/trust root。macOS 凭据目录使用实体路径，不受 `/var`/`/private/var` 别名影响。TEST 部署不提供审核、发布、witness 或 grader authority；完整命令和替换步骤见[受治理 Skill 演进](/chainlesschain/governed-skill-evolution)。

升级或固定安装：

```bash
npm i -g chainlesschain@0.166.84 --registry https://registry.npmjs.org
cc --version
cc evolution deployment status --json
```

## 2026-09-13 主分支新增能力与使用方式

以下增量已经进入 `v-npm-0-166-47` 的提交祖先链。CLI、IDE 与 Desktop 仍按各自制品验证，不能把 npm 发布证明外推到原生客户端。

| 能力           | 操作与行为                                                         | 保留边界                                                                        |
| -------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| 模型能力诊断   | `cc llm capabilities --json` 显示窗口、输出预算、目录版本与 digest | 不访问凭据、不联网、不写配置；`runtimeVerified:false` 是静态诊断的预期状态      |
| 原生 Responses | 精确官方 endpoint 与目录明确标记的模型由 profile 选择协议          | 第三方兼容网关保留 Chat Completions；不代表真实账号认证                         |
| 延后回答       | 偏好和补充信息问题可保持 pending，Agent 继续独立工作               | 独立 Headless 问题可跨进程重启恢复；决定/授权仍需等待，答案一次消费且过期不授权 |
| 中文记忆召回   | Context Memory Kernel 新增受治理中文词法检索                       | 召回仍按作用域和治理状态过滤                                                    |
| 沙箱能力报告   | `cc sandbox capabilities --no-probe --json`                        | 查询时 applied 为空；成功启动子进程后才报告实际应用                             |
| 插件评测与容量 | control/candidate 绑定评测；持久 Memory/后台状态基准               | 已有有界分页索引与权威全扫回退；不自动激活插件，不构成性能 SLO                  |

新建 Volcengine 文本配置延续 DeepSeek V4 Flash GA 默认值；已有配置不迁移。Responses 使用 `store:false`，不完整工具调用不会进入执行器，加密 reasoning item 仅用于协议连续性。

普通聊天报 `CC_AGENT_EVOLUTION_INGRESS_FAILED` 时先确认已升级 `0.166.84`；若配置了治理部署，应检查描述符、trust root、摘要及授权范围。不要为普通聊天部署测试 authority。普通 Docker/bubblewrap 沙箱不提供可强制执行的域名级 allow/deny；新增 Linux `docker-egress` 路径要求显式配置与固定镜像，仍不支持细粒度文件规则或命令排除。

完整源码边界见[运行时增量设计](/design/agent-runtime-update-2026-09-13)。

## 核心特性

- 统一 Agent ingress 持久化 UserPrompt、工具调用和真实终态。
- Skill 变更坚持 candidate-first，并以评估、证据、人工复核、lease/CAS 与 release registry 约束晋升。
- Wiki Maintainer、四层结构化 Memory、PostCompact 与 policy/semantic receipt 共用耐久账本。
- 旧 candidate/release/state/ledger 可迁移、可对账，异常身份或不完整证据会失败闭合。
- Workbench 可列出候选、比较版本并提交 approve/reject/rollback 请求；客户端没有 mutation authority。
- `cc skill search` 使用 canonical digest、索引 witness、可选独立向量和 verified outcome evidence 排序。
- 加密知识冲突只暴露删节投影，认证 merge plan 经 trust ledger、撤销依赖结算和持久发布恢复后生效。
- `cc llm configure` 从有界 stdin JSON 原子保存模型连接，凭据不进入 argv；`cc llm test` 按 OpenAI-compatible、Anthropic、Gemini 与 Ollama 原生协议探测。
- Workbench 默认打开状态总览与版本列表，Skill Library 提供只读筛选与分页；长任务在持续探索无交付时进入聚焦恢复。
- CLI direct stream、意图识别、WebSocket chat、Hub 分析/Skill/实体解析共享宿主注入的治理 Run；模型身份漂移、不完整 stream 或治理失败均失败闭合。
- Evolution witness 使用不可变 256 条分段和有界 tail，authority trust epoch 改变时 verified summary 失效。
- VS Code/JetBrains 在显示保存成功前重新读取脱敏配置；推理模型连接测试使用有界 1,024-token 输出预算。

## 系统架构

```text
REPL / headless / stream / AgentRuntime
                  │
                  ▼
       EvolutionRun composition
        ├─ Candidate + Eval
        ├─ Evidence + Ledger
        ├─ Human review registry
        ├─ Wiki + Memory producers
        ├─ Workbench + Skill Retrieval
        ├─ Governed knowledge merge
        └─ Release / LKG / rollback
                  │
                  ▼
       host-owned policy and authority
```

客户端只能提交有界意图。candidate、证据或 capability 都不能自行成为 active writer；最终状态转换必须由宿主拥有的 policy 与 authority 完成。

## 历史公开组合（2026-09-09）

下表保留 0.166.38 发布时点记录；当前 CLI 安装使用 0.166.90，IDE 与其他组件的商店版本需按各自发布渠道核对。

| 组件                  | 公开版本   | 获取渠道              |
| --------------------- | ---------- | --------------------- |
| CLI                   | `0.166.38` | npm                   |
| Core DB               | `0.1.5`    | npm                   |
| Context/Memory Kernel | `0.1.1`    | npm                   |
| Session Core          | `0.3.12`   | npm                   |
| Agent Protocol        | `0.1.9`    | npm                   |
| TypeScript Agent SDK  | `0.2.9`    | npm                   |
| Python Agent SDK      | `0.2.8`    | PyPI                  |
| VS Code IDE Bridge    | `0.37.92`  | Open VSX              |
| JetBrains IDE Bridge  | `0.4.119`  | JetBrains Marketplace |
| Personal Data Hub     | `0.4.60`   | npm                   |

Open VSX `0.37.92` 与 JetBrains Marketplace `0.4.119` 已公开并推荐 CLI `0.166.38`。Microsoft VS Code Marketplace 尚未公开该扩展，stock VS Code 用户应从 Open VSX 下载 VSIX。

## 历史增量（0.166.38）

- **模型入口治理**：direct stream、intent、legacy/canonical WebSocket 与 Hub 模型调用在 provider I/O 前绑定认证 Run、provider 和 model；终态与证据持久化完成后才报告成功。
- **Desktop Hub IPC**：源码 `8c1772ba6c` 将 resolver drain 与分析 Skill 绑定到主进程 opaque host；每次调用创建 scoped wrapper，不向 renderer 暴露 composition factory，也不改写缓存 Hub 的全局模型 client。
- **Desktop Web Shell 与后台入口**：源码 `1fd9e684f2` 把内嵌 Web Shell 的 WebSocket server 绑定到同一 main-process-only factory；`5e3ee29808` / `4f61109dcf` 完成并记录后台入口审计；`22b23a0335` 固定 Desktop Coding Agent bridge 对部署环境的继承测试。CLI-owned background、Agenda、Routine、detached worker 和该 `cc serve` bridge 均经 canonical CLI 入口，但不外推到第三方命令或自行直连 provider 的 SDK worker。
- **Legacy ImageGen 入口**：源码 `a238e6c245` 使 15 个 Desktop ImageGen IPC 的内容调用在缓存、provider 选择和 fallback 前失败闭合；管理器、Stable Diffusion 与 DALL·E client 不会在拒绝后继续发起内容请求。
- **失败不降级**：不完整 provider stream、模型身份变化和治理错误不会被 Skill commentary、intent fallback 或 Hub fallback 吞掉。
- **witness 分段**：历史 witness 前缀固化为 256 条不可变 segment，只重写有界 tail；读取重验 segment hash，trust epoch 改变时清除已验证摘要。
- **可靠模型配置**：IDE 原子提交连接并用脱敏 readback 比对 provider、endpoint 与 text/vision model；连接测试给 reasoning model 足够但有界的输出预算。
- **子包协调发布**：Agent Protocol `0.1.9` 增加知识撤销 prepare/publish schema 与 Kotlin/Swift binding；Context Memory Kernel `0.1.1` 把 LLM selector 纳入 writer inventory。

- **大网页只下载一次**：`web_fetch` 将 10 MB 原始下载预算与默认 20,000 字符返回预算分离；完整但过长的提取文本写入有界本地快照，可按 `snapshotId`、`nextOffset` 继续读取。
- **长文本检索**：`web_search` 负责关键词发现；已保存网页和本地长文本由隔离 worker 流式搜索，返回位置、上下文和续读游标，正则、并发与输出均有上限。
- **结构化失败**：HTTP、超时、响应超限、验证挑战和不完整下载明确标记，IDE 保留错误码与恢复建议，不把前缀或部分下载称为完整页面。
- **最低 Node 兼容**：恢复 Node.js `22.12.0` 下使用项目自带 SQLite 驱动的完整发布套件，并保留并发恢复失败诊断。

- **原子模型连接**：`cc llm configure` 同一把锁内绑定 provider、Base URL、模型与 credential，切换目标地址时不复用旧密钥；stdin 最大 32 KiB，远程 HTTP 需显式确认，URL 不接受内嵌凭据、query 或 fragment。
- **原生协议探测**：`cc llm test` 对 OpenAI-compatible、Anthropic、Gemini、Ollama 构造各自协议请求，拒绝 redirect，20 秒超时且必须取得非空模型文本。
- **页面化 IDE**：VS Code `0.37.87` 的 Workbench 先展示状态与版本列表，Skill Library 支持筛选/分页；决定仍要求 capability 与 fresh-state 复核。自定义连接页面不回显密钥，先保存再测试。
- **任务恢复**：`0.166.25–0.166.29` 保留跨压缩读取位置，避免重复整页/整段输出，在长期探索没有实现进展时收敛到搜索、编辑和验证；IDE Stop 先中断，5 秒无响应后终止，再次 Stop 立即终止。

- **长任务聊天**：交互式流式 Agent 不再因默认 50 次模型调用上限中断长任务；显式轮次、费用和会话预算继续生效，无人值守任务仍保留默认上限。大文件读取按字节/行游标分页，压缩后保留最新读取位置，未变化页避免重复注入；慢命令期间 IDE 会话继续保活。
- **治理恢复**：受治理演进补齐持久 Workbench 审核/回滚与启动恢复、知识候选独立隔离/拒绝、跨 Wiki 多级来源撤销和 tombstone 恢复、Skill/Prompt/Hook 制品发布与受控市场候选安装。启动仅补记已发生的效果，未执行计划保持待处理；候选安装不会直接激活 Skill。真实身份、签名、策略、KMS/PKI、witness、grader 和目标环境验收仍由部署方提供。
- **依赖安装**：Session Core `0.3.12` 补齐 `evolvable-artifact` 出口，Core DB `0.1.5` 修复命名参数绑定；CLI 固定对应依赖。
- **Node 兼容**：沙箱与独立 Eval 子进程按 Node 22.12 支持的权限标志启动。

- **公共安装启动修复**：`cc`、`cc agent` 和 `cc agent --capabilities` 可从官方 npm 的全新安装加载完整命令图。
- **持久 Agent ingress**：交互 REPL、单轮 headless、stream headless 与 `AgentRuntime` 可由可信宿主注入 `EvolutionRun` composition；UserPrompt、tool request/result 和真实终态在继续执行前持久确认。
- **受治理 Skill 生命周期**：candidate、目标矩阵 Eval、认证 evidence、human-review quorum、tenant release、lease/CAS promotion、LKG 与 rollback 共同约束 active 变化。
- **Wiki 与 Memory**：Wiki revision、四层结构化 Memory、PostCompact、promotion/policy/semantic receipt 使用 ArtifactPorts + Ledger，支持响应丢失幂等和新实例恢复。
- **旧状态迁移**：legacy candidate/release/state ledger 通过计划、journal、baseline/current projection 和启动 reconciliation 迁移；歧义或认证失败时保留现场并失败关闭。
- **registry transition**：Candidate/Eval/HumanTask request/attempt/settlement 事件驱动 evaluated + human-reviewed control plane；capability 不进入持久状态，commit/settlement crash 可恢复。
- **Evolution Workbench**：`list`、`compare`、`review` 与精确 from→to `rollback` 只通过 branded trusted deployment host 执行；Desktop 和 IDE 消费同一有界投影。
- **Skill Retrieval**：四类来源统一进入 canonical router；digest、索引 witness、向量 authority 与 invocation outcome 证据不一致时 abstain。
- **加密知识治理**：持久冲突、认证人工 merge、AES-256-GCM/Ed25519、RBAC、trust ledger、撤销依赖处置和 response-loss/crash recovery 组成完整事务链。
- **旧壳退役**：不可达 Phase 100 simulator 和未注册 IPC 已移除；公式训练路径只保留 metrics。

上述能力不代表默认开启无人值守 active promotion。Workbench/Knowledge UI 是受信宿主的有界审阅面，不是 authority 本身；目标环境 KMS/HSM/PKI/identity/policy/witness/scheduler/transition authority、真实跨平台 grader、kill-switch/canary 运营和生产灾备演练仍是部署条件。

## 使用示例

全新安装后先核对版本与能力面，再按需进入交互 Agent：

```bash
npm install --global chainlesschain@0.166.132 --registry https://registry.npmjs.org
cc --version
cc agent --capabilities
cc agent
```

## 安装与升级

### CLI

```bash
npm install --global chainlesschain@0.166.132 --registry https://registry.npmjs.org
cc --version
cc agent --capabilities
```

`cc --version` 预期输出 `0.166.132`。`cc agent --capabilities` 应能执行，但其中某项显示 disabled/unavailable 可能只是当前宿主没有注入生产 authority，不应以测试密钥或环境变量绕过。

### SDK 与协议

```bash
npm install @chainlesschain/agent-sdk@0.2.13
npm install @chainlesschain/agent-protocol@0.1.12
python -m pip install chainlesschain-agent-sdk==0.2.9
```

### IDE

- Open VSX：在扩展页选择当前公开的 `chainlesschain.chainlesschain-ide` 版本。
- 官方 VS Code：从 [Open VSX 扩展页](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide) 下载 VSIX，运行 **Extensions: Install from VSIX...**。
- JetBrains 2024.2+：在 Marketplace 搜索 **ChainlessChain IDE**，按公开版本安装。不要把源码版本当作商店已发布版本。

## 配置参考

| 目标           | 配置或命令                                              | 当前边界                                                              |
| -------------- | ------------------------------------------------------- | --------------------------------------------------------------------- |
| 普通本地 Agent | `cc agent`                                              | 默认禁网 `workspace-write`，不探测 Docker                             |
| 显式容器隔离   | CLI flag、settings 或 managed policy                    | 引擎不可用时失败关闭                                                  |
| Skill 候选合成 | `cc learning synthesize --json`                         | 缺可信 LLM/store/evaluator/active roots 时 unavailable                |
| Workbench      | `cc evolution workbench ...`                            | 缺 trusted deployment host 时 unavailable                             |
| 知识冲突审核   | `cc evolution knowledge ...`                            | 只返回删节投影；merge 由宿主复核                                      |
| Skill 检索     | `cc skill search ...`                                   | 命中不等于安装或晋升                                                  |
| Jev 决策试点   | `cc agent --session <id> --decision-mode shadow -p ...` | 默认关闭；需要 TypeSafe 凭据；shadow 不改变路由                       |
| Agent 能力     | `cc agent --capabilities`                               | 显示能力不等于 production composition 已启用                          |
| IDE 安装       | Open VSX / JetBrains Marketplace                        | Open VSX `0.37.170` 与 JetBrains `0.4.187` 均推荐公开 CLI `0.166.132` |
| 更新检查       | `npm view chainlesschain version`                       | 应从官方 npm registry 回读                                            |

- candidate 创建、Wiki 更新或 Memory 接受都不授予 active 写权限。
- 客户端 option、环境变量和本地测试密钥不能创建 production composition。
- Ledger 断链、witness 不一致、receipt substitution、陈旧 revision 或跨 tenant 输入会阻止 mutation。
- npm CLI 包不包含 Electron Desktop 字节；历史 Desktop qualification 不等于当前 native fresh-install/upgrade/rollback 已发行。

## 性能指标

本版本不把本地单测耗时或 CI wall time 承诺为用户 SLA。运行时保持有界队列、容量限制、超时、lease/fence 和恢复语义；生产部署应按目标 provider、存储、网络与 grader 重新建立延迟、吞吐和恢复时间基线。

## 测试覆盖

本轮 `.130` 与配套 IDE 的精确源码门禁和公开制品回读已通过，详见页面顶部的发行回执。工程测试与发布不增加 36+9 冻结正式任务的验收数。

### 历史测试覆盖（CLI 0.166.90）

以下保留 CLI `0.166.90@28cff6adc8` 当时的完整矩阵与 OIDC 发布证据；本轮 `.130` 的准确来源与门禁见页面顶部的发行回执：

| 门禁           | Actions / 公共渠道                                                                       | 状态                                           |
| -------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------- |
| CLI CI         | [37407644585](https://github.com/chainlesschain/chainlesschain/actions/runs/37407644585) | 三平台全矩阵；70 成功，条件跳过单独记录        |
| Strict Sandbox | [37407644409](https://github.com/chainlesschain/chainlesschain/actions/runs/37407644409) | Linux x64/ARM64、Windows、macOS 15/latest；5/5 |
| IDE 宿主门     | [37407686847](https://github.com/chainlesschain/chainlesschain/actions/runs/37407686847) | 18 成功，标签专用步骤按条件跳过                |
| 质量与安全     | [37407644385](https://github.com/chainlesschain/chainlesschain/actions/runs/37407644385) | 9/9；依赖安全更新通过                          |
| npm OIDC 发布  | [37413002340](https://github.com/chainlesschain/chainlesschain/actions/runs/37413002340) | 子包、CLI 发布与公开归档核验成功               |
| Open VSX       | [37414359683](https://github.com/chainlesschain/chainlesschain/actions/runs/37414359683) | 0.37.135 已公开；推荐 CLI 0.166.90             |
| JetBrains      | [37414370365](https://github.com/chainlesschain/chainlesschain/actions/runs/37414370365) | 0.4.153 发布成功且批准公开；推荐 CLI 0.166.90  |

PDH 三平台各 4482 项通过、0 失败，125 项显式停用的历史测试跳过；Session Core 各 709 项、SDK 各 83 项通过且无跳过。公开 CLI 的签名来源绑定 `28cff6adc8`、本次 npm 标签及发布工作流。npm、IDE、桌面产品仍分别验收。

## 安全考虑

- 保持默认禁网 `workspace-write`；不要以测试密钥、环境变量或 UI 输入伪造生产 authority。
- promotion、rollback、kill-switch 与 canary 必须复核 tenant、candidate、active revision、policy 和 evidence binding。
- Ledger 断链、witness 分歧、陈旧 lease、receipt substitution 或迁移歧义都应中止状态变更并保留现场。
- Desktop、IDE、SDK 和 CLI 是不同发布制品；一个渠道的成功证据不能授权另一个渠道。

## 故障排查

**`unknown command 'agent'`**：这通常是旧版公共安装与 Session Core 导出不匹配。升级到本轮公开 CLI `0.166.132`，再运行 `cc agent --capabilities`。

**npm 镜像返回 E404**：显式使用官方 registry：

```bash
npm install --global chainlesschain@0.166.132 --registry https://registry.npmjs.org
```

**官方 VS Code 搜不到扩展**：Microsoft Marketplace 尚未公开；从 Open VSX 下载 `0.37.170` VSIX。

**JetBrains 版本过旧**：本轮已核验公开版本为 `0.4.187`；若本机搜索仍显示旧版，刷新插件列表并确认 IDE 版本至少为 2024.2。

**普通启动仍检查 Docker**：确认 `cc --version` 为 `0.166.132`，再检查 CLI flag、settings 或 managed policy 是否显式选择容器隔离。

**Workbench/Knowledge 提示 trusted deployment host required**：当前进程未接入部署治理宿主。保持失败闭合，由管理员配置 identity/policy/ledger/KMS authority；不要回退到本地直写。

**能力显示 unavailable**：这通常表示宿主没有配置可信 adapter 或 authority。保持失败关闭，由管理员按部署设计补齐，不要复制 candidate 到 active 目录。

## 关键文件

- `packages/cli/package.json`：CLI 公共版本与打包入口。
- `packages/session-core/package.json`：Session Core 版本与导出边界。
- `packages/cli/src/lib/agent-evolution-runtime-composition.js`：受治理进化的组合入口。
- `packages/cli/src/lib/evolution-run-store.js`：耐久 EvolutionRun 状态。
- `packages/cli/src/lib/evolution-ledger.js`：防篡改事件账本。
- `packages/cli/src/lib/decision-layer/`：Jev 类型化请求、provider、runtime 与 benchmark。
- `docs/design/modules/114-jev-decision-layer-design.md`：Jev 决策层架构、评测门和 IDE 边界。
- `docs/design/modules/112-governed-skill-evolution-design.md`：完整设计与生产缺口。
- `docs/design/modules/113-governed-desktop-model-ingress-design.md`：Desktop 模型入口、失败闭合和缓存/witness 设计。

## 相关文档

- [受治理的 Skill 自进化](/chainlesschain/governed-skill-evolution)
- [CLI Runtime 当前实现](/chainlesschain/cli-runtime-current)
- [自进化 CLI 命令](/chainlesschain/cli-evolution)
- [Context/Memory Kernel](/chainlesschain/context-memory)
- [IDE 插件完整指南](/chainlesschain/ide-plugin)
- [IDE 任务记录与新会话接力](/chainlesschain/ide-task-worklog)
- [Desktop 模型治理与失败闭合](/chainlesschain/desktop-model-governance)
- [设计文档：受治理的 Skill 自进化](/design/modules/112-governed-skill-evolution-design)
- [设计文档：Agent Platform 发布与运行时边界](/design/modules/110-agent-platform-release-boundaries)
