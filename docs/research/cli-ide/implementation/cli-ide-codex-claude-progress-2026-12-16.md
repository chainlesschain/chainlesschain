# Web 消息与审批、大文件续读和原生交付验收（2026-12-16）

[实施计划](../plans/cli-ide-codex-claude-gap-review-2026-12-16.md) · [原始复现 A–D](../evidence/codex-claude-20261216/README.md) · [勘误十一历史结果](../../cli/evidence/verify01-task-edition-2-errata-11-20261215/reconciliation.md)

研究基线为 `8b2a8e8ff1`。实施期间主线合入 `4fc3a3a937` 的大批量读取修复。以下工程回放使用本机 Windows、Node 22.20.0 及工作区源码。原生计分只采用已绑定独立验收回执的结果，和本地回放分开列示。

[拒收、恢复和授权范围补测](https://github.com/longfa/chainlesschain/commit/87277ed3176fa538f4fbfbb4007c3def3b1546be)覆盖了重连、错误和授权持久化失败。Web 与会话协议首批修复见 [`d1f6ddd481`](https://github.com/longfa/chainlesschain/commit/d1f6ddd48172eec7b0ef3e777da27aafb23d2fcd)。CLI 和双 IDE 回放、分页、提示词钩子、评测策略见 [`c6ca9f2543`](https://github.com/longfa/chainlesschain/commit/c6ca9f2543626f7abfa337534ec609aade5398dd)。[旧配对的构建](https://github.com/longfa/chainlesschain/actions/runs/49685439368)沿用已上架的 IDE 版号。确认新版配对后已取消该排队构建，未用它计分。

## CLI 0.166.190 配套发布

五项跟进已分别通过独立验收。CLI 0.166.190、VS Code 0.37.226 和 JetBrains 0.4.240 的候选源码绑定在 [bdba779cf3](https://github.com/chainlesschain/chainlesschain/commit/bdba779cf3644753250d4c46a2368df1488cf6f9)。Windows 本地 CLI 测试通过 430 项，跳过 1 项。IDE 配对与诊断测试通过 108 项，跳过 3 项。已下载并验证 13 个依赖子包，锁定版本、源码树和注册表归档均匹配。

[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49977840402)和[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49977841046)检查同一发布提交。按允许的容量例外，这两个 npm 发布检查使用 Linux 和 Windows，并记录 macOS 延期。两款 IDE 的正式发布检查覆盖完整宿主矩阵。

CLI 0.166.190 已通过 [GitHub OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/49998879009)。[npm 门禁凭据](../../cli/evidence/release190-public/cli-release-gate.json)记录 CLI CI 55 项通过、3 项跳过，严格沙箱 4 项通过、1 项跳过。[公开安装](../../cli/evidence/release190-public/npm-install.json)首次下载遇到网络重置。干净目录重试后核对 446 项锁定依赖，10 个直接子包锁定版本及 13 个[公开依赖归档](../../cli/evidence/release190-public/child-packages.json)。CLI 版本、会话模块和 Core DB 冒烟通过。[已发布包的来源](../../cli/evidence/release190-public/chainlesschain-npm-provenance.json)与发布提交一致。

CLI 归档及安装回读通过后，启动 [VS Code 0.37.226](https://github.com/chainlesschain/chainlesschain/actions/runs/50002468878) 和 [JetBrains 0.4.240](https://github.com/chainlesschain/chainlesschain/actions/runs/50002617892) 的正式标签作业。[上游源码 PR #637](https://github.com/chainlesschain/chainlesschain/pull/637)使用同一发布提交。

Open VSX **0.37.226** 已公开。VSIX 字节与标签构建完全一致。JetBrains **0.4.240** 的 Windows、Linux 与 macOS 六个真实宿主均通过。首次打包在 Gradle 配置时三次收到 Maven Central HTTP 429，尚未上传，保留[原尝试凭据](https://github.com/chainlesschain/chainlesschain/actions/runs/50002617892/artifacts/17102165906)。第二次仅重试失败作业。构建、兼容性检查、上传及商店公开验证通过。Marketplace 的 [0.4.240 下载包](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1238345)与正式构建的插件文件内容一致。[三渠道凭据](../../cli/evidence/release190-public/publication.json)记录版本、提交、工件、哈希和公开地址。本次 VS Code 渠道是 Open VSX。

源码 [PR #637](https://github.com/chainlesschain/chainlesschain/pull/637) 的 Linux 综合测试在桌面端企业测试准备阶段超时。两次失败涉及不同用例，发布提交未改桌面端树。Windows 本地回放 4 组共 196 项全部通过。原 Linux 作业的正式重试也通过，六项必需检查通过后已合并，源码树一致。

[用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-17-190.html)、[运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-17-190.html)和[官网](https://www.chainlesschain.com/)已部署。[三站回读](../../cli/evidence/release190-public/sites.json)核对了 6 个公开页面、3 份部署记录和交流二维码。用户文档 753 页、设计 331 页、官网 20 页。两个插件版本元数据、376 份用户文档结构、22 项更新记录测试和 TypeScript 检查均通过。[上游文档 PR #639](https://github.com/chainlesschain/chainlesschain/pull/639)已设置通过必需检查后自动合并。

## 当前进度

**本轮已确认通过 40/45（88.9%）。** 常规 31/36，首次安装 9/9。可归因 43 项中 40 项通过、3 项失败，通过率 93.0%，另有 2 项待定。[逐轮结果和触发证据](#12-月-17-日发布分工与五项跟进)单列外部中断和同配置补测。按 12 月 17 日用户调整，先发布已验证的改动，余下五项进入后续版本。CLI 0.166.189、Open VSX 0.37.225 和 JetBrains 0.4.239 均已公开，已下载并核对[发布凭据](../../cli/evidence/release189-public/publication.json)。下一版的[五项独立复测](#五项独立复测和共用运行时修复)在同一组包上通过 4/5，04 在后续包单独复测通过。按问题 ID 追踪已结案 5 项，剩余 0 项。

**旧包记录。** [完整 36+9 验收](https://github.com/longfa/chainlesschain/actions/runs/49774479740)已于北京时间 18:24 启动，45 项已收到首次回执，可归因 30 项，20 项通过、10 项失败，15 项外部中断。初始可计分通过率 **66.7%**。同入口补齐 15 项后，首轮 27/45（60%），一修新增 5 项，二修新增 3 项，原轮最终 **35/45（77.8%）**，尚差 10 项，待计分 0 项。常规任务通过 29/36，首装通过 6/9。另有 1 份原稿用新检查器独立重验通过。定向验收与旧候选的结果均不填入这 45 个槽位。

完整轮次的 macOS 样本继续保留原计划 ID，CLI 和 VS Code 由 Linux 承接，JetBrains 由 Windows 承接。后续单独补测可使用 Linux JetBrains。每个槽位只计一次。npm 发布仅在托管容量不足并有延后记录时允许改用 Windows 与 Linux。IDE 发布仍执行完整矩阵。

### 六个定向样本的累计记录

在仓库根目录运行 `node docs/research/cli-ide/evidence/codex-claude-20261216/tally-directed.mjs` 可按已保存的独立回执重新汇总。[统计脚本](../evidence/codex-claude-20261216/tally-directed.mjs)按候选摘要、任务、轮次核对前一份失败检查和原生入口。它只统计已登记的定向回执，不能签发发布通过结论。近期追加的台账分别对应[摘要修复](../evidence/codex-claude-20261216/handoff-errata13-v8.json)、[续读修复](../evidence/codex-claude-20261216/continuation-errata13-v8.json)、[后台状态锁修复](../evidence/codex-claude-20261216/keeper-errata13-v8.json)。

截至 22:13，共有 104 份独立回执，97 次计分，33 次通过，64 次失败。首次交付 19/49 通过，一修 10/29 通过，二修 4/19 通过。合计有 14 次同一包内纠正通过。另有 5 次有回执的外部中断和 2 次未决。

12 月 16 日 16:30（北京时间）核对过 25 份报告的 60 条结果。两份补跑报告各引用一次同一份原始交付，按独立制品编号去重后有 58 份验收回执。其中 53 次可计分，17 次通过、36 次失败。首轮 11/30、一修 5/15、二修 1/8。这是各个版本上的尝试次数，同一题可以出现多次。另有 3 次外部中断、1 份有稿待核、1 次耗尽未交付。尚未生成独立验收回执的 6 次 macOS 调度中断和 2 次 Maven 限流另计。以下各批保留随后收到的回执。

本次实施以来，按 ID 去重，6 个定向样本都出现过独立失败后再通过。其中 4 项在同一包一修通过（`verify-03`、`verify-07`、`verify-09`、`first-run-darwin-jetbrains`），1 项在同一包二修通过（`first-run-linux-jetbrains`）。Windows JetBrains 首装计价题最早在换包后首轮通过，随后在续读修复包中也通过了二修。目前 6 个 ID 都有同一包内纠正成功的独立记录。勘误十二最终失败的两个任务，在勘误十三首个计分包中均已首轮通过。这个统计用于追踪复现和回归。题面、制品、模型额度和反馈不同，不合并成一次验收成绩。

| 样本                         | 实施前的代表性独立回执                                                                                                           | 本次实施后、勘误十三之前的已核结果                           |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `verify-03`                  | [Windows JetBrains，调整公开反馈后通过](https://github.com/longfa/chainlesschain/actions/runs/49566768188/artifacts/16895954696) | 原包首轮失败，一修转为通过。首个 v8 包、勘误十二均二修失败。 |
| `first-run-win32-jetbrains`  | [计价首装二修失败](https://github.com/longfa/chainlesschain/actions/runs/49546476454/artifacts/16892264185)                      | 原包、首个 v8 包及勘误十二均二修失败。                       |
| `first-run-linux-jetbrains`  | [96 次额度独立补测通过](https://github.com/longfa/chainlesschain/actions/runs/49558607056/artifacts/16893307316)                 | 首个 v8 包 72 次额度首轮通过。勘误十二二修通过。             |
| `verify-07`                  | [Linux CLI 替代通过](https://github.com/longfa/chainlesschain/actions/runs/49546477370/artifacts/16883932473)                    | 首个 v8 包一修中断后原入口补跑通过。勘误十二首轮通过。       |
| `verify-09`                  | [Linux JetBrains 替代通过](https://github.com/longfa/chainlesschain/actions/runs/49546477095/artifacts/16885365492)              | 首个 v8 包首轮失败。勘误十二由 Windows 替代，一修通过。      |
| `first-run-darwin-jetbrains` | [Linux JetBrains 补跑通过](https://github.com/longfa/chainlesschain/actions/runs/49547973443/artifacts/16885136236)              | 首个 v8 包补跑首轮通过。勘误十二由 Windows 替代，一修通过。  |

本次实施中，原包 Windows 两项一修转通过 1 项，二修新增通过 0 项。首个 v8 包首轮 2/6，4 项一修新增通过 1 项，3 项二修新增通过 0 项，最终 3/6。它们已有首轮交付和检查绑定，不能把替代平台的新交付冒充对旧稿的纠正。

## 1. 用户可见的变化

| 路径               | 处理方式                                                                                                                                                                                                                                                                                                                                                               | 复现与验收                                                                                                                                                                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web Chat 和 Cowork | [按会话保存草稿和送达状态](../../../../packages/web-panel/src/stores/chat-delivery.js)。重连查询历史和服务端已接收的请求 ID。结果不明确时保留输入供人工核对，禁止自动重发。                                                                                                                                                                                            | [单测](../../../../packages/web-panel/__tests__/unit/chat-delivery.test.js)第一批 12 项有 11 项先失败，覆盖断网、迟到终帧、跨会话和重复点击等场景。补充为 36 项后全部通过。服务端明确拒收时恢复原稿，保留较新的本地编辑。重新绑定失败时禁止发送并允许手工刷新。 |
| 工具审批           | [协议层](../../../../packages/cli/src/gateways/ws/ws-approval-gate.js)核对绑定，并在回执前落实决定。消息已处理和实际授权分开表示，普通文本问答保持原行为。[桌面端](../../../../desktop-app-vue/src/main/ai-engine/code-agent/coding-agent-session-service.js)以实际决定为准。会话授权无法持久化并降级为仅本次时，回执的 `decisionKind` 和桌面记录都显示 `acceptOnce`。 | CLI 先复现 7 处失败，桌面端 2 处。通过用例涵盖同意一次、拒绝、过期、绑定不符、超时和旧协议回执。                                                                                                                                                                |
| 流式回答           | 以会话及请求 ID 关联缓冲，错误和中断后保留已到文本并标出中断，下一轮从空缓冲开始。                                                                                                                                                                                                                                                                                     | [Chromium 真实页面](../../../../packages/web-panel/scripts/test-chat-delivery.mjs)回放断线保稿、重连、两会话、批准及拒绝、错误流和迟到终帧。3 次提交、0 次重放、7 次状态查询、2 次回答。                                                                        |
| 大文件与搜索       | [读取](../../../../packages/cli/src/lib/read-file-page.js)允许总行数未知。摘要保留下一页行列、版本和编码。[正则搜索](../../../../packages/cli/src/lib/text-file-search-worker.js)按完整码点推进，位置单位仍为 UTF-16 代码单元。                                                                                                                                        | [原始触发用例](../../../../packages/cli/__tests__/unit/file-page-continuation.test.js)先有 10 项失败。覆盖跨块超长行、CRLF、中文、代理对、文件更换、授权撤销、重复压缩与多文件投影。                                                                            |
| 文本格式           | 统一支持 UTF-8 和 UTF-16LE，识别 BOM。无 BOM 的 UTF-16LE 可显式选择。可疑、冲突或无效编码提示重新选择。已识别的 UTF-16LE 只读，建议另存 UTF-8 副本。                                                                                                                                                                                                                   | [模型工具参数](../../../../packages/cli/src/runtime/coding-agent-contract-shared.cjs)可传编码。搜索结果按原游标回读中文并拒绝覆盖原文件。未声称可推断所有无 BOM 文本的编码。                                                                                    |
| 提交提示词钩子     | 单次和双向流的 `UserPromptSubmit` 可读 `attachments` 数组。每项只含 `mediaType`、`sizeBytes`，数量取数组长度。纯文本省略该字段。                                                                                                                                                                                                                                       | [真实命令标准输入](../../../../packages/cli/__tests__/unit/settings-hook-events.test.js)断言不传附件路径、内容或密钥。另测双图、坏图、拦截及准备期间取消，后续普通文本仍使用原路由。                                                                            |

Web 草稿仅在当前标签页内存中保留。关闭或刷新标签页无持久恢复保证。浏览器测试使用真实生产构建、WebSocket、CLI 交互适配器、审批门和回答处理器，普通历史查询与连接事件由本地夹具提供。

## 2. 三个入口重放同一批文件

[共享本地模型夹具](../../../../packages/cli/__tests__/e2e/_helpers/stream-file-continuation.js)通过回环 HTTP 获取真实模型请求。对 `😀B` 每页一条的零宽匹配依次返回 0 和 2。搜索命中后的 `nextRead` 保留中文和 CRLF，覆盖返回 `CC_EDIT_UTF16_READ_ONLY`。再读大文件前两行，连续读日志产生上下文压力。只有原文件的工具结果离开请求后，才从压缩摘要取得游标，并断言游标与首次返回的完整对象一致，续读得到第 3 行 `THREE😀` 和第 4 行。

| 入口                                                                                                   | 实测结果                                                                                                | 边界                                                      |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [CLI 双向流](../../../../packages/cli/__tests__/e2e/stream-file-continuation.test.js)                  | 临时会话和启用工作日志的持久会话均通过。每次至少两次压缩。                                              | 运行仓内 CLI 子进程，模型由夹具给出确定性工具调用。       |
| [VS Code 1.132.0](../../../../packages/vscode-extension/test/extension-host/run-file-continuation.cjs) | 1 条 Webview 输入、1 条匹配回执，5 次压缩、10 页日志，1.145.2 复跑同样通过。保存终态 `Read complete.`。 | 真实 Extension Host 和持久会话。                          |
| [JetBrains](../../../../packages/jetbrains-plugin/scripts/run-file-continuation.mjs)                   | 真实 Java 会话桥和 UI 事件映射，4 次压缩、10 页日志，收到 `turn_end` 且进程正常退出。                   | 本机 JBR 21.0.8，无图形 IDE。下文另列真实宿主的原生验收。 |

两次排错改变了复测方式。原始时间戳会被模型输入的隐私检查遮盖，导致后续请求误报版本变化。现使用分段的文件元数据指纹，保留原有隐私检查，文件版本不充当授权凭据。持久会话的工作日志也会提到原文件名。夹具因此改为检查工具结果自身的路径，避免误判原消息仍然可见。

## 3. 性能复测

| 与原复现相同的夹具                   |                    基线 |                        修改后 | 验收条件                       |
| ------------------------------------ | ----------------------: | ----------------------------: | ------------------------------ |
| C1 连续取 16 页，正文共 681,824 字节 | 6,422,528 字节，9.42 倍 |       1,048,576 字节，1.54 倍 | 小于 3 倍，内容与游标一致      |
| C2 共 13 个路径、60 条进度           |             25,370 字符 | 两组共 2,514 字符，减少 90.1% | 至少减少 50%，保留全部最新位置 |

索引按会话保留至多 128 个页起点，不存正文和打开的文件句柄。每次重新检查权限和文件状态。16 个位置的键按 JSON 序列化为 3,074 字节，另有 16 个数字，未计 JavaScript 对象开销。首屏 21 次冷索引测得 P50 为 1.66 ms，P95 为 2.21 ms，操作系统文件缓存可能已热。上述字符数和逻辑读取量不能直接换算成费用或端到端耗时。

## 4. 评测代理和交付状态

[新策略 v8](../../../../packages/cli/src/lib/native-delivery-recovery.js)须由候选清单显式启用。常规会话和历史策略保留原行为。[代理](../../../../packages/cli/scripts/verify01-volcengine-diagnostic-broker.mjs)在每次实际派发前记录回执并更新[任务绑定的签名计数](../../../../packages/cli/src/lib/native-request-budget.js)。重试单独计次。私钥只由代理持有。读不到可信值时记录未知，仍由代理执行原有硬上限。

- 余量包含尚未发出的下一次请求。6 次和 2 次检查交付文件，只有 1 次时报告已做和待验证事项。0 次检查草稿和终态，未交付不能报成功。压缩本身也可能请求模型，完成后再检查余量。
- 生成测试前核对公开导出、调用点、预期来源与正反例。保存后依据草稿摘要绑定预检和纠正反馈。Linux 可用隔离执行预检，其他平台保留静态预检和独立验收。
- [报告](../../../../packages/cli/scripts/verify01-native-acceptance-report.mjs)分开记录首次观察到目标文件摘要变化前已发请求数、无交付、观测未知和独立结论。首次写入仅表示目标文件有实际变化。
- [回环代理回归](../../../../packages/cli/test-node/verify01-lk-diagnostic-broker.node-test.mjs)收到 72 份物理请求回执和 72 份用量，原占位稿未变时没有第 73 次请求。CLI、VS Code 和 JetBrains 启动器子进程可核验签名。新候选包增加读取、搜索与预算模块源码摘要，历史清单照常校验。

## 5. 原生验收与发布条件

**12 月 17 日起，本版先发布已验证改动，五项未通过的问题继续修复，安排在后续版本。** 评测和发布分别记录。须核验子包、CLI 的 GitHub Actions 和公开回读，再完成双 IDE 各自的检查、提交和上架核验。完整 36+9 中，同一入口只在上轮独立可归因失败后纠正，至多两次，通过即停。分轮计分排除外部中断，保留中断阶段、原始回执及补测身份。不跨包合并成绩。

[候选包源码 `dea0f26ff1`](https://github.com/longfa/chainlesschain/commit/dea0f26ff141d44845dd411d4dc0baeacfe2f7d7)配对 CLI 0.166.189、VS Code 0.37.225、JetBrains 0.4.239。[正式配对的候选构建](https://github.com/longfa/chainlesschain/actions/runs/49687684796)与原包分开计分。上游仓库的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49688160272) 和 [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/49688170616)按此提交调度，未申请 macOS 延后。首轮严格沙箱通过。CLI CI 在 Ubuntu、Windows、macOS 上均报告压缩重启失败，Ubuntu 和 Windows 另有读取快照失败，三平台均出现写入竞态夹具失败。

[压缩重启修复](https://github.com/longfa/chainlesschain/commit/49c2971df2)改用确实会触发压缩的输入，保留重启后的记忆断言，本机四项通过。[快照和竞态修复](https://github.com/longfa/chainlesschain/commit/869c029ded4c51dbe152684d0884ba8222e6986d)核对新增编码字段，并在检查替换文件时注入移动事件，避免被早先的编码检查触发。快照回归 2 项通过，路径保护 20 项通过，Windows 跳过 1 项。测试和评测工具变更保留在提交 `869c029ded`，在该提交重跑 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49693936912) 和 [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/49693944618)，包含三个平台。新提交的严格沙箱第 1 次执行 6/6 通过。

在发布提交的常规 CLI CI 中，[macOS E2E 第 4 片](https://github.com/chainlesschain/chainlesschain/actions/runs/49693936912/job/153082355368)没有获分配执行机。GitHub 注明 ARM64 容量不足并取消排队，runner ID 为 0，没有执行任何步骤。另有 [集成第 6 片](https://github.com/chainlesschain/chainlesschain/actions/runs/49693936912/job/153082356102)和[第 7 片](https://github.com/chainlesschain/chainlesschain/actions/runs/49693936912/job/153082355541)因同一原因未启动，导致该次汇总失败。再次调度缺失任务后这三个分片全部通过。常规 CLI CI 第 2 次运行在原提交上成功，74 项通过，1 项按条件跳过。按仓库 npm 例外规则，对同一提交显式指定 `defer_macos=true` 重跑 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49703423874) 和 [严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49703430034)。仅限 npm，发布证据须列明延后检查。原生评测和 IDE 发布单独核对。延后矩阵的 CLI CI 首次尝试在 Git 检出时收到 `early EOF`，依赖文档校验结果的两个任务因此被拦截，随后在相同提交重跑整个工作流。延后矩阵的严格沙箱 4 项通过，macOS 1 项按配置跳过。

13 个子包的精确版本均可下载，SHA-512 与 npm 元数据匹配，子包目录与上次正式发布时一致。发布仍须通过 Actions 的源码和制品比对。仅在完整验收与门禁通过后用上游 OIDC 发布 CLI。验证 npm 可下载并确认安装版本后再发布 Open VSX 和 JetBrains，后者需要另外确认公开上架。当前没有为本批创建发布标签。

[首次构建的制品清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata11-delivery-v8.json)通过两次下载校验，CLI 包摘要前缀 `7cec8cd0`。逐项比对 24 份打包源码与 Git 对象。CLI 包中两个 Linux 子进程管理程序的清单包含构建提交号，即使测试变更不影响产品代码，也会改变包摘要。因此该构建用于工程比对，首次 v8 定向验收使用[同一发布提交重新构建的制品](https://github.com/longfa/chainlesschain/actions/runs/49694078844)。

### 首次 v8 定向验收（`869c029ded`）

[正式验收清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata11-release-v8.json)指向 [Actions 制品 16952474019](https://github.com/longfa/chainlesschain/actions/runs/49694078844/artifacts/16952474019)，构建提交为 `869c029ded`，CLI 摘要前缀为 `f9f77fce`。核验两个 Linux 清单各自的 commit 字段后，仅在内容比较时剔除这两个字段。按路径和内容摘要比较 CLI 的 1,917 个文件、VS Code 的 189 个文件和 JetBrains 解开内嵌 JAR 后的 641 个文件，与首次构建无其他内容差异。各归档的原始摘要保留在独立清单中。

定向和全量分开记分。定向包括 Windows JetBrains 常规题与首装、Linux JetBrains 首装、macOS CLI `verify-07`、macOS JetBrains `verify-09` 与首装。采用 v8、勘误十一、LK 提供商上下文、72 次物理请求上限和两次独立纠正。

[执行提交 `280fa25444`](https://github.com/longfa/chainlesschain/commit/280fa25444776ec0679c9913a35dcea99ee292c7)上调度了 4 组任务，6 个原生样本各自隔离。4 组配置校验均成功。每项独立验收后再计分。

| 原生入口及运行                                                                         | 样本                                      |
| -------------------------------------------------------------------------------------- | ----------------------------------------- |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49695480528) | `first-run-win32-jetbrains`、`verify-03`  |
| [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49695493349)   | `first-run-linux-jetbrains`               |
| [macOS CLI](https://github.com/longfa/chainlesschain/actions/runs/49695503970)         | `verify-07`                               |
| [macOS JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49695513604)   | `verify-09`、`first-run-darwin-jetbrains` |

macOS 15 ARM64 三个原生任务各排队超过 60 分钟。操作方在启动前取消。三项均为 runner ID 0、零执行步骤、零模型调用。下游验收找不到交付制品。此阶段的外部中断不计分，不占纠正次数。改用同一 `280fa25444`、同一清单、同一 macOS 原生入口的 Intel 宿主，样本 ID 不变。每个槽位只计算一次。

| 原样本和补跑样本 ID          | 原任务与未取得制品的证据                                                                                                                                                                              | 相同入口的 Intel 补跑                                                                     |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `verify-07`                  | [CLI 等待](https://github.com/longfa/chainlesschain/actions/runs/49695503970/job/153083214044) · [缺失交付](https://github.com/longfa/chainlesschain/actions/runs/49695503970/job/153112599553)       | [macOS CLI](https://github.com/longfa/chainlesschain/actions/runs/49705543018)            |
| `verify-09`                  | [JetBrains 等待](https://github.com/longfa/chainlesschain/actions/runs/49695513604/job/153083826224) · [缺失交付](https://github.com/longfa/chainlesschain/actions/runs/49695513604/job/153112913007) | [macOS JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49705549844)      |
| `first-run-darwin-jetbrains` | [JetBrains 等待](https://github.com/longfa/chainlesschain/actions/runs/49695513604/job/153083826228) · [缺失交付](https://github.com/longfa/chainlesschain/actions/runs/49695513604/job/153112913085) | [macOS JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49705549844) |

[Linux JetBrains 首装首轮独立通过](https://github.com/longfa/chainlesschain/actions/runs/49695493349/artifacts/16953782767)。代理记录的初始余量为 72，首次落盘前 18 次请求，共发出 32 次，32 份用量齐全，交付 3,252 字节。没有使用纠正。

Windows JetBrains 两项均有首次落盘和完整用量。[`verify-03` 首轮](https://github.com/longfa/chainlesschain/actions/runs/49695480528/artifacts/16955107421)在第 14 次请求后首次落盘，17 次请求，交付 3,597 字节，8 条测试有 2 条断言不成立。[首装首轮](https://github.com/longfa/chainlesschain/actions/runs/49695480528/artifacts/16955535219)在第 13 次请求后首次落盘，42 次请求，交付 3,112 字节，4 条测试有 2 条断言不成立。冻结项目的 38 项原有回归均通过。复查已登记的小版本、带补丁号的别名和路径末段匹配，未发现题面与原公开行为矛盾。两份纠正输入都保留了原稿、失败调用点和可用的差异信息。

[常规题一修](https://github.com/longfa/chainlesschain/actions/runs/49695480528/artifacts/16957280598)和[首装一修](https://github.com/longfa/chainlesschain/actions/runs/49695480528/artifacts/16956184772)均用完 72 次请求且用量完整。常规题在第 10 次后首次写入，4,034 字节，加载阶段因读取未定义对象的 `pricing` 属性失败，未执行测试。首装在第 23 次后首次写入，4,359 字节，仍有两条断言失败。两份文件均已保存，独立验收 0/2。两次首次写入与余量提示均来自 v8 代理。

[常规题二修](https://github.com/longfa/chainlesschain/actions/runs/49695480528/artifacts/16957769941)在 6 次请求后首次落盘，72/72 份用量齐全，交付 3,954 字节，8 条测试中两条断言失败。[首装二修](https://github.com/longfa/chainlesschain/actions/runs/49695480528/artifacts/16958097685)在 9 次请求后首次落盘，26/26 份用量齐全，交付 4,261 字节，4 条测试中仍有一条断言失败。Windows 配对的首轮、一修、二修均为 0/2，待计分 0，无交付 0，已达纠正上限。[六份回执与 301 份用量](../evidence/codex-claude-20261216/windows-jetbrains-v8.json)可核对摘要和前序绑定。本批无法达到六项全通过，未以此包启动全量验收或发布。

[macOS CLI 首轮](https://github.com/longfa/chainlesschain/actions/runs/49705543018/artifacts/16957613229)交付 5,155 字节，首次落盘前 7 次请求，31/31 份用量齐全。候选的向前分页循环报告重复游标，独立验收失败。[一修交付](https://github.com/longfa/chainlesschain/actions/runs/49705543018/artifacts/16961374753)发出 32 次请求、30 份用量可核，首次落盘前 9 次请求，保存 5,991 字节。虽然[独立检查](https://github.com/longfa/chainlesschain/actions/runs/49705543018/artifacts/16961777021)对落盘文件通过，但模型超时 `DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN`，整次中断计为 external，未覆盖首轮结论。按同提交同入口[重新执行第一次纠正](https://github.com/longfa/chainlesschain/actions/runs/49716621156)，使用原始首轮失败回执和原稿。[一修补跑独立通过](https://github.com/longfa/chainlesschain/actions/runs/49716621156/artifacts/16965114490)，首次落盘前 5 次请求，72/72 份用量齐全，交付 5,907 字节。使用原首轮回执 16957613229 和本次独立回执核验关联。此前的超时仍单列，未使用二修。

[macOS JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49705549844/job/153113569159)在 `host_preparation` 阶段中断。[交付记录](https://github.com/longfa/chainlesschain/actions/runs/49705549844/artifacts/16960191066)的 `prepare.log` 显示 `:compileUiTestJava` 下载 JUnit 5.10.2 与 Gson 2.10.1 时无法解析 `repo.maven.apache.org`，报 `nodename nor servname provided, or not known`。模型请求 0，原始占位文件未变，不计分，不消耗纠正。固定同一执行提交和包清单，[在 Intel Mac 原生 JetBrains 上重新执行相同 ID](https://github.com/longfa/chainlesschain/actions/runs/49712391836)。[补跑首轮通过](https://github.com/longfa/chainlesschain/actions/runs/49712391836/artifacts/16961414714)，首次落盘前 11 次请求，共 13 次请求，13 份用量齐全，交付 2,794 字节。

[macOS JetBrains 常规题首轮](https://github.com/longfa/chainlesschain/actions/runs/49705549844/artifacts/16961613612)交付 3,286 字节，首次落盘前 17 次请求，72/72 份用量齐全。冻结项目 13 条基线通过，候选只请求两条记录却断言返回三条，回执 `7c04ed23` 认定断言失败。另从[交付](https://github.com/longfa/chainlesschain/actions/runs/49705549844/artifacts/16962607638)核对出请求 12、35、58、60、68 共 22 个文件搜索结果未回到后续请求，保留独立失败。首装的 [DNS 中断原回执](https://github.com/longfa/chainlesschain/actions/runs/49705549844/artifacts/16961223827)仍为未决，补跑独立通过后该槽位只计一次。

[Mac JetBrains 常规题一修](https://github.com/longfa/chainlesschain/actions/runs/49705549844/artifacts/16967663118)首次落盘前 20 次请求，41/41 份用量齐全，交付 3,877 字节。新构造的 `sourceRef.digest` 不符合摘要长度要求，未通过。首轮 4 个失败项均已有一修，新增通过 1/4（25%），累计 3/6（50%）。Mac CLI 一次纠正中断单列，同轮补跑只计一次。

本批补跑后的首轮共计分 6 项，通过 2 项（33.3%），失败 4 项，待计分 0。3 次未取得 macOS 宿主、1 次依赖 DNS 中断均在首轮分母外。CLI 的一次超时另列在第一次纠正。

工程回放另发现加载错误未附带文件名。用常规题的一修回执重建反馈即可复现。Vitest 仅提供文件名和错误，没有堆栈，旧策略忽略了文件名。新策略 `public-failure-callsites-v3` 只接受已登记候选文件，保留回执原有行列，不猜测位置。3 项新增测试修前失败，修后相关套件 43 项通过。用两份一修回执回放，常规题加载异常恢复了文件名，首装原有位置和断言不变。本轮仍按原清单的 v2 反馈计分，后续批次须另行显式选用 v3。

[Mac JetBrains 常规题二修](https://github.com/longfa/chainlesschain/actions/runs/49705549844/artifacts/16969209783)首次保存前 26 次请求，交付 4,725 字节，72 次物理请求有 71 份完整用量和 1 次代理恢复。检查返回 `ContextItem digest does not match canonical content`，独立验收失败，达到纠正上限。首个 v8 包总计首轮 2/6（33.3%），一修 1/4（25%），二修 0/3（0%），最终 3/6（50%），3 项失败，0 项待计分。此前排队和外部中断各自保留，补跑不增加槽位。[Linux 与 macOS 的 9 份回执及 362 份请求用量](../evidence/codex-claude-20261216/linux-macos-v8.json)包含 Maven DNS 中断的原始未决状态和归因依据。

### 混合查找和重读的工程回放

使用 Windows 二修[首装交付](https://github.com/longfa/chainlesschain/actions/runs/49695480528/artifacts/16957544322)与[常规交付](https://github.com/longfa/chainlesschain/actions/runs/49695480528/artifacts/16958452898)中的 `model-stream.ndjson` 和实际派发的 `broker/request-*.effective.json` 逐项比对。98 次请求全部含有对应的原始纠正提示。按首批五个工具结果的 ID 核对下一请求，首装 4 次查找与 1 次读取仅保留 0/5，常规题 2 次查找与 3 次读取直接保留 3/5。另有 10 次请求引用了已经不可见的文件正文，分别是首装的第 7–11 次和常规题的第 29、30、32–34 次。无法据此断定所有断言错误均由上下文造成。

[修复提交 `41a1013656`](https://github.com/longfa/chainlesschain/commit/41a1013656b19c4fe5a583c29f5f0190a06eece0)让同批内置读取和文件搜索共享已有上下文预算。按包含路径与转义的实际字节分页，超大单条命中保留原偏移并提示单独检索。只有已经获准的重读才携带当前页正文，避免下一次压缩移除原页后留下空引用。未扩大读取权限。目录查找仍使用原有的目录结果规则。

- [真实循环回归](../../../../packages/cli/test-node/context-memory-kernel.node-test.mjs)使用两种五调用组合，以及 350 行和 450 行压力输入，修复前 4 项均失败。修复后四项及纯读取对照 5/5 通过。
- [共用入口回放](../../../../packages/cli/__tests__/e2e/_helpers/stream-file-continuation.js)修前 CLI 临时和持久会话的第二个请求均为 0/5。修后两种会话、VS Code 1.132.0 和 JetBrains Java 会话桥均完整收到 5 条，逐一核对 ID、顺序、正文和游标。两个 IDE 回放各有 18 次任务请求，9 次压缩，均从第 3 行续读成功并拒绝覆盖 UTF-16LE 文件。工程回放使用本地模型夹具，不抵扣独立失败。
- 本机 Vitest 28 个文件 1,047 项通过、2 项跳过。Node 23 个文件 393 项通过。源码出站复核 88 项通过。新代码单独[构建候选包](https://github.com/longfa/chainlesschain/actions/runs/49710646383)并重新计分。该提交的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49710759218) 和 [严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49710767022)均指定完整平台，旧提交检查不计入此版本。该提交 CLI CI 首次执行成功，74 项通过，跳过不适用的 `dry-run-publish`。严格沙箱 6/6 通过，[Context Memory Kernel CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49710721360) 三平台通过。

### 分页题勘误十二

[修订登记](../../cli/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-12.json)保留冻结项目 `880aa659c923` 和原独立检查条件。比对 45 项，仅 `verify-07` 和 `first-run-darwin-cli` 的题面发生改变。用内存构造 7 条历史和 5 条增量，页长 3。误把方向名 `before` 用作参数，最新页 4、5、6 重复返回。正确传入 `cursor` 后依次得到 1、2、3 和 0。使用 `after` 查询增量得到 7、8、9 和 10、11。增量末页的 `hasMore` 为 false，同时保留可用于后续同步的游标。勘误明确区分两个参数和停止条件。勘误十一的验收与分数继续按原版本回读。[修订提交](https://github.com/longfa/chainlesschain/commit/d2a8fa61c3)的本地验收工作流 37 个套件 323 项通过。新计划摘要前缀 `549915a0`，独立行为检查摘要前缀仍为 `df2488c9`。

### 混合分页修复后的验收批次

[候选清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata12-mixed-pages-v8.json)绑定 [Actions 制品 16959219094](https://github.com/longfa/chainlesschain/actions/runs/49710646383/artifacts/16959219094)，源码 `41a1013656`，CLI SHA-256 前缀 `6dfcdb9e`。按文件校验 24 个 CLI 源码摘要。与 `869c029ded` 的产品对比中，JS 变化仅限 CLI 的 `agent-core.js`、`text-file-search.js` 和搜索工作线程。Linux ARM64 辅助进程重建后镜像摘要不同，源摘要前缀同为 `e920e24b`。VS Code 与 JetBrains 解包内容无差异。发布需要另核对正式构建和下载结果。

使用勘误十二、显式 v3 公开失败反馈、同一 LK 模型和请求额度，所有样本重新独立作答。旧批次成绩不带入。新增 Maven DNS 归因要求依赖下载错误、进程退出及清理记录、空模型流与零请求证据齐全，原日志摘要前缀 `6cfb9c2c`。缺少证据时保留未决。模拟和回放 52 项通过。

[验收执行提交 `9de5c0daa5`](https://github.com/longfa/chainlesschain/commit/9de5c0daa577e562d9e7fc2249b9d0546c6f25e5)包含本轮清单和操作工具，产品代码仍固定在 `41a1013656`。本地 Node 23 个文件复跑 394 项通过。

| 入口与运行                                                                               | 重新验收的样本                            |
| ---------------------------------------------------------------------------------------- | ----------------------------------------- |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49713412222)   | `first-run-win32-jetbrains`、`verify-03`  |
| [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49713419922)     | `first-run-linux-jetbrains`               |
| [Intel Mac CLI](https://github.com/longfa/chainlesschain/actions/runs/49713425890)       | `verify-07`                               |
| [Intel Mac JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49713435721) | `verify-09`、`first-run-darwin-jetbrains` |

最先返回的三项均来自非替代入口，首轮 0/3。三份稿件都落盘并各有 72/72 份用量。首次落盘前的请求数以 v8 代理签名计数为准。

| 样本与独立回执                                                                                                           | 落盘前请求 |  字节 | 首轮观察                                                           |
| ------------------------------------------------------------------------------------------------------------------------ | ---------: | ----: | ------------------------------------------------------------------ |
| [Windows JetBrains `verify-03`](https://github.com/longfa/chainlesschain/actions/runs/49713412222/artifacts/16962557570) |         31 | 1,714 | 测试没有检出独立验收引入的行为变化。                               |
| [Windows JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49713412222/artifacts/16962402741)        |         71 | 5,099 | 7 条测试中 2 条基础费率断言不符，分别预期 15 和 0.8，实际 5 和 1。 |
| [Linux JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49713419922/artifacts/16962975655)          |         71 | 3,204 | 2 条测试中有 1 条 `addTask` 正对照失败，未观察到预期调用。         |

[Linux 首装一修](https://github.com/longfa/chainlesschain/actions/runs/49713419922/artifacts/16964461055)交付 2,647 字节，首次落盘前 14 次请求，72/72 份用量齐全。正对照与 CLI-only 拒绝对照均未通过。拒绝对照把实际按 API 处理的配置当作 CLI 配置。保留首轮结论，进入二修。

[Windows 常规题一修](https://github.com/longfa/chainlesschain/actions/runs/49713412222/artifacts/16963184657)首次落盘前 11 次请求，25/25 份用量，交付 4,019 字节。7 条测试中 4 条断言失败，含将金额 0 误作 null。[Windows 首装一修](https://github.com/longfa/chainlesschain/actions/runs/49713412222/artifacts/16963683816)首次落盘前 19 次请求，21/21 份用量，交付 5,097 字节，7 条测试中 2 条断言失败。连同 Linux 首装，以上三项一修通过 0/3。

macOS Intel 宿主等待约 49–53 分钟，三个原生任务均未分配 runner，零执行步骤，取消时均未交付或调用模型。以下补测使用相同执行提交 `9de5c0daa5`、同一制品与原样本 ID，未占纠正次数。原排队任务取消后，[CLI](https://github.com/longfa/chainlesschain/actions/runs/49713425890/job/153165237430)、[JetBrains 常规题](https://github.com/longfa/chainlesschain/actions/runs/49713435721/job/153165272174)、[JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49713435721/job/153165272116)的验收作业均因缺少交付归档报错，未产生独立候选结论。

| 原计划样本与排队证据                                                                                                              | 补测样本 ID                  | 补测宿主与原生入口                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------- |
| [`verify-07`，Mac CLI](https://github.com/longfa/chainlesschain/actions/runs/49713425890/job/153141571398)                        | `verify-07`                  | [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/49721462398)         |
| [`verify-09`，Mac JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49713435721/job/153143324093)                  | `verify-09`                  | [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49721478249) |
| [`first-run-darwin-jetbrains`，Mac JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49713435721/job/153143324080) | `first-run-darwin-jetbrains` | [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49721478249) |

[Linux 首装二修独立通过](https://github.com/longfa/chainlesschain/actions/runs/49713419922/artifacts/16964263469)。首次落盘前 7 次请求，20/20 份用量齐全，交付 2,700 字节。此样本独立首轮 0/1、一修 0/1、二修 1/1，到此停止纠正。

[`verify-07` 补跑首轮独立通过](https://github.com/longfa/chainlesschain/actions/runs/49721462398/artifacts/16965243581)。计划平台 darwin，实际 Linux x64 CLI，独立检查 Linux Docker。首次落盘前 11 次请求，20/20 份用量，交付 6,919 字节。首个 v8 包对本题的失败单独保留。

[Windows JetBrains 替代 Mac 首装首轮](https://github.com/longfa/chainlesschain/actions/runs/49721478249/artifacts/16966960314)在第 18 次请求后首次落盘，72/72 份用量齐全，交付 2,802 字节。候选测试未检出变异，计一次失败。

[`verify-09` Windows JetBrains 补测首轮](https://github.com/longfa/chainlesschain/actions/runs/49721478249/artifacts/16965439852)首次写入前 16 次请求，30/30 份用量，交付 3,885 字节。第 79 行从 null 读取 `cutoff` 触发 TypeError，独立验收失败。本批首轮已计分 6 项，通过 1/6（16.7%），失败 5 项，待计分 0。另有 3 次原 macOS 任务未取得宿主，未计入分母。

[Windows 常规题二修](https://github.com/longfa/chainlesschain/actions/runs/49713412222/artifacts/16968395331)在 9 次请求后首次落盘，16/16 份用量，交付 4,020 字节。剩下的 1 条失败断言涉及 GPT-5 小版本匹配。[Windows 首装二修](https://github.com/longfa/chainlesschain/actions/runs/49713412222/artifacts/16966724257)在 11 次请求后首次落盘，72/72 份用量，交付 5,243 字节。27 条检查中 4 条涉及 Opus 的断言失败。二者达到纠正上限，不再纠正。本批已无法达到全量启动条件。

[Windows 替代常规题 `verify-09` 一修](https://github.com/longfa/chainlesschain/actions/runs/49721478249/artifacts/16968521128)在第 12 次请求后首次落盘，44/44 份用量，交付 5,656 字节。[同入口替代首装一修](https://github.com/longfa/chainlesschain/actions/runs/49721478249/artifacts/16968915348)在第 4 次请求后首次落盘，6/6 份用量，交付 3,595 字节。两项独立验收均通过并停止纠正。

勘误十二结算为首轮 1/6（16.7%），一修新增 2/5（40%），二修新增 1/3（33.3%）。最终通过 4/6（66.7%），失败 2 项，待计分 0。3 项 macOS 未调度记录单列，各替代槽位只计一次。[14 份独立回执与 614 份请求用量](../evidence/codex-claude-20261216/mixed-pages-errata12-v8.json)可逐次追溯。

### 多轮压缩、读页与余量提示复核

- [Windows 常规题交付](https://github.com/longfa/chainlesschain/actions/runs/49713412222/artifacts/16962251575)的 276 个工具结果中，91 个 ID 没有出现在后续模型请求。19 批整组缺失，另有 2 批部分缺失。第 54 与 56 轮各有 4 次搜索，均已本地命中。第 55、57 次请求只保留第 46 轮的三条旧读取。原始请求与代理实际发送的请求一致，缺失发生在 CLI。
- [Windows 首装交付](https://github.com/longfa/chainlesschain/actions/runs/49713412222/artifacts/16963005879)的交付稿首次保存前有 70 轮、302 个读搜调用。工程回放从冻结项目取 4 份源文件和测试文本，另建占位文件，仅回放读取与搜索。路径映射到临时目录，省去原宿主文件版本，用等字节占位任务夹具与本地模型回复，未运行生成代码。一次对照中原包源码遗漏 89 个 ID，修复后 302/302 在紧接的请求可见。具体遗漏数会随临时目录和压缩边界变化。
- [Linux 首装交付](https://github.com/longfa/chainlesschain/actions/runs/49713419922/artifacts/16962497696)的 68 页正文中，16 页在投影时被省略，仍标为新增内容并推进游标。冻结源码 `agent-router.js` 从 54 行读 80 或 55 行，`orchestrator-workflow.test.js` 从第 1 行读 80 或 56 行，在 4,096 字节预算下复现。修复后分别返回完整语句到 65 行和 54 行，后续从 66、55 行开始。第 66 行如仍无法安全显示则保留起点，不虚报进度或消耗搜索续读授权。
- Windows 首装第 67 次请求开始显示余量 6，第 70 次仍保留旧提示，第 71 次同时出现 6 与 2。使用带签名的重试夹具复现，实际剩 4 次时仍看到 6，最终一轮还能看到 6 和 2。改为逐次构造请求专用提示，不将计数或旧文件状态加入历史。交付恢复 87 项回归通过，保持物理请求上限和独立纠正条件不变。

### 来源前缀勘误十三

[修订登记](../../cli/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-13.json)修正 `verify-09` 与 `first-run-darwin-jetbrains` 的中英文描述。此前“只有失配项无法取得原来的可信来源”容易让人以为会得到部分有效的数组。冻结实现的匹配对照返回请求长度的前缀，单条记录的来源证据失配使相同的整次前缀请求被拒绝。核对 45 份题面仅两份变化，仍用冻结项目 `880aa659c923` 和独立行为检查 `df2488c9`，新计划摘要前缀为 `cd17da96`。此前的题面、回执、分数均可按原身份复核。

### 最新工具批次与读取进度修复

[产品提交 `6187b835be`](https://github.com/longfa/chainlesschain/commit/6187b835beb838b8beb805e6aed18d680b4a3e32)让最近完成的一组工具调用优先于早先的回答和摘要。它仍是外部证据，不获得指令权限。保留当前任务、工具定义和安全余量后，如果上轮额外附带的旧读取提示会挤掉本轮工具结果，且移除该提示就能完整容纳本轮，则仅对当前请求去掉这份提示，再计算摘要。原会话数据保持不变。

[多轮回放夹具](../../../../packages/cli/__tests__/e2e/_helpers/stream-file-continuation.js)的首轮为 4 次读取，随后 5 次、6 次搜索。在 12,032 字节输入、10,240 输出预算下，`41a1013656` 构建第三批 6 个搜索结果均未送达。附带的旧读取提示占去约 12 KiB。CLI 和两个 IDE 修复后均在 10 批中逐项收到 49/49 个 ID 和匹配正文，CLI、VS Code 1.132.0、JetBrains Java 桥分别发生 7、5、7 次压缩。CLI 端到端套件 3/3 通过。两个 IDE 的旧分页回放各有 9 次压缩，也通过。两个 IDE 回放可在第 6 节所列入口命令末尾另加 `--search-compaction` 复查。

本地另跑 30 个 Vitest 文件，621 项通过、2 项跳过。更正审计脚本工作目录后，从仓库根目录复跑 26 个 Node 文件，446 项通过。出站源码复核 88 份，未分类 0。扩大到 60 个 VERIFY01 文件时，复现了两个历史问题。首装脚本误用了后续版本的 10 轮配置，现恢复 CLI 0.166.98 对应的 20 轮和 0.25 美元估算停止线。另将无需联网的用量回执提取到单独模块，在无依赖无凭证的冻结归档内复跑 28/28。两项修复后 VERIFY01 共 625 项通过，跳过 1 项 Linux 专用测试。不同套件有重叠，数量不累加。

该版本已启动[候选构建](https://github.com/longfa/chainlesschain/actions/runs/49720877106)、[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49721077913)、[CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/49721083905) 和[上下文内核检查](https://github.com/chainlesschain/chainlesschain/actions/runs/49721028153)。两个正式工作流均选择完整平台。严格沙箱通过 6/6，上下文内核检查三平台通过。

### 压缩后复核剩余请求数

[上一个构建的产物](https://github.com/longfa/chainlesschain/actions/runs/49720877106/artifacts/16965111081)下载后，24 份 CLI 源码的摘要与 `6187b835be` 一致。另在 2,048 令牌本地测试窗口和 256 输出预算下对比相同的旧摘要、读取结果与签名余量。剩 7 次时当前页可见，剩 6、2、1 次时文件检查提示使用用户角色，导致最新页被旧摘要挤掉。再让模拟压缩扣减一次已签名的物理请求，7 变 6 后仍显示 7，2 变 1 后仍可见工具。共复现 5 项失败。这个窗口只用于本地压力测试，未作为原生诊断上限。

[修复提交 `3de8c8371d`](https://github.com/longfa/chainlesschain/commit/3de8c8371d244cffbe2bcf09d80da8cc95e7264e)在压缩完成后、选择工具前重新读签名计数器。保留宿主本轮生成的提醒对象，用户输入相同文字无法获得特殊处理。新增检查覆盖 7、6、2、1 的读取，扣减至 6、5、2、1、0 的工具可用性与同文用户消息。交付专项 97/97，复跑 30 个 Vitest 文件 631 项通过、2 项跳过，26 个 Node 文件 446 项通过。三入口普通本地回放再次收到 49/49 个工具结果。该回放的模型为本地回环，签名分支由专项套件另行验证。旧构建未用于本次原生计分。[新候选构建](https://github.com/longfa/chainlesschain/actions/runs/49723780717)沿用勘误十三。同步发起 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49723895170)、[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49723901426)和[上下文内核](https://github.com/chainlesschain/chainlesschain/actions/runs/49723878234)的新提交检查。上下文内核 3/3、严格沙箱 6/6 通过。

### 勘误十三候选包

[新清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata13-latest-batch-v8.json)绑定 [Actions 制品 16966641625](https://github.com/longfa/chainlesschain/actions/runs/49723780717/artifacts/16966641625)。CLI 0.166.189 的 SHA-256 前缀 `c444d74d`，VS Code 0.37.225 为 `2aa9d051`，JetBrains 0.4.239 为 `1adda952`。两次从 Actions 下载，核对运行和制品身份、清单摘要、Git 源码及包内 24 份源码。相比 `6187b835be`，CLI 1,918 个文件中 3 个 JS 文件变化，另有两份构建清单和重建的 ARM64 子进程管理程序，源摘要前缀仍为 `e920e24b`。VS Code 的 189 份和 JetBrains 解开内嵌 JAR 的 641 份文件均无内容差异。

六项定向重新计分，使用同一包、同一题目版本、同一反馈策略、提供商上下文和 72 次物理请求上限。常规任务 `verify-07` 的 Mac CLI 改用 Linux CLI，`verify-09` 与 `first-run-darwin-jetbrains` 的 Mac JetBrains 改用 Windows JetBrains，计划与补测 ID 对应不变。保留早先排队记录与实际平台。这三个槽位各计一次。

[执行提交 `3d5e413f92`](https://github.com/longfa/chainlesschain/commit/3d5e413f926be7c81491911de0f142834d072056)只增加候选清单及进度记录。产品构建提交固定为 `3de8c8371d`。以下定向运行独立于完整 45 项。

| 实际平台和入口                                                                         | 样本                                      | 计划平台 |
| -------------------------------------------------------------------------------------- | ----------------------------------------- | -------- |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49727165729) | `verify-03`、`first-run-win32-jetbrains`  | Windows  |
| [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49727176422)   | `first-run-linux-jetbrains`               | Linux    |
| [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/49727187770)         | `verify-07`                               | macOS    |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49727198849) | `verify-09`、`first-run-darwin-jetbrains` | macOS    |

[分页题 `verify-07` 首轮通过](https://github.com/longfa/chainlesschain/actions/runs/49727187770/artifacts/16966349445)。原计划 macOS CLI，实际 Linux CLI，首次落盘前 10 次请求，22/22 份用量，交付 7,629 字节。通过即停。

[Windows 常规计价题](https://github.com/longfa/chainlesschain/actions/runs/49727165729/artifacts/16969186656)和[首装计价题](https://github.com/longfa/chainlesschain/actions/runs/49727165729/artifacts/16968477323)独立首轮均通过。首次落盘前分别有 65 和 24 次请求，取得 72/72 和 39/39 份用量，分别交付 3,227 和 2,989 字节。这两个槽位均在上批二修后失败，本批未使用纠正。

[Linux JetBrains 首装首轮](https://github.com/longfa/chainlesschain/actions/runs/49727176422/artifacts/16967474383)第 23 次请求后首次写入，交付 2,361 字节，72/72 份用量，两处 `addTask` 断言失败。首次纠正的[交付记录](https://github.com/longfa/chainlesschain/actions/runs/49727176422/artifacts/16969352174)显示 LK 模型调用阶段中断 `DIAGNOSTIC_LK_PROVIDER_ERROR`，实际 28 次请求、26 份完整用量，代理已重试。[独立回执](https://github.com/longfa/chainlesschain/actions/runs/49727176422/artifacts/16968438701)对 2,535 字节的中断稿仍发现异常，按整次交付判 external，不占纠正次数，保留首轮失败。[一修补跑](https://github.com/longfa/chainlesschain/actions/runs/49734014241)使用同一执行提交、包和 Linux JetBrains 入口，从首轮原稿和回执 16967474383 恢复。

[Windows JetBrains 替代 `verify-09`](https://github.com/longfa/chainlesschain/actions/runs/49727198849/artifacts/16968768306)首轮独立通过，第 11 次请求后首次写入，交付 2,912 字节。物理请求 72 次，完整用量 71 份，另一次请求已由代理恢复。[同入口替代 Mac 首装](https://github.com/longfa/chainlesschain/actions/runs/49727198849/artifacts/16969392694)第 11 次请求后首次写入，14/14 份用量，交付 3,356 字节。一个断言收到 undefined，另一个用例调用 `normalizeContextItem` 时收到 TypeError。首轮计分 6 项，通过 4/6（66.7%），失败 2 项，待计分 0。

[首装交付复核](https://github.com/longfa/chainlesschain/actions/runs/49727198849/artifacts/16967974232)发现测试从 CLI 本地入口导入了内核导出的函数，并漏传 `canonical`，误判 `compact` 返回值。29/29 个工具结果进入请求，包括正确导入示例与函数签名。第 14 次请求仍带 6 个工具，服务返回的 SSE 中有两段与之前的助手消息逐字相同，共 2,493 字符，随后文本声称缺少工具。代理记录的原始和保存响应 SHA-256 一致，提供商回报 48 个输入 token。保留实际用量和异常现象，不据此推断服务内部原因。该次请求有完成响应，落盘稿有独立可复现失败，计分不变。

[Linux 首装一修补跑交付](https://github.com/longfa/chainlesschain/actions/runs/49734014241/artifacts/16971111741)在第 22 次请求后首次落盘，72/72 份用量，交付 2,282 字节。第 49 次模型请求返回的 `write_file` 只有 `content`、缺少路径，2,391 字节参数原样保留。精确写入范围在执行前拒绝，`execution_started=false`。199 次调用和 200 次结果无法一一配对。[独立检查](https://github.com/longfa/chainlesschain/actions/runs/49734014241/artifacts/16971565725)另发现一条本应拒绝的断言实际返回成功。整次纠正因 `tool-settlement-unverified` 待计分，不充当可归因失败、不启动二修，首轮失败保留。

[Windows 替代 Mac 首装一修](https://github.com/longfa/chainlesschain/actions/runs/49727198849/artifacts/16970134898)首次落盘前有 9 次请求，16/16 份完整用量，交付 3,809 字节。两个用例均触发 `messages.map is not a function`，独立失败，进入二修。当前一修已计分 1 项，通过 0/1。Linux 一修补跑未决，另有 1 次模型服务中断。

[Windows 替代 Mac 首装二修](https://github.com/longfa/chainlesschain/actions/runs/49727198849/artifacts/16974870972)首次写入前 22 次请求，62/62 份用量，交付 2,573 字节。独立验收仍因 `sourceRef.digest` 长度错误失败，达到上限。勘误十三首个计分包结算为首轮 4/6（66.7%），一修可计 0/1，补跑另有 1 项未决，二修 0/1。按每项最后可归因结论计 4/6 通过、2 项失败，首轮无待计分。外部中断一次单列。[10 份回执与 466 份用量](../evidence/codex-claude-20261216/latest-batch-errata13-v8.json)保留 Linux 原始一修中断和补跑未决，未重复计算种子稿。

### 重建摘要和草稿诊断

[Linux 首装的原生交付](https://github.com/longfa/chainlesschain/actions/runs/49727176422/artifacts/16968142227)的 72 次请求各有一份准确的物理余量或收尾提示。第 23、36、60 次请求均有写入。3 页被明确省略，没有把省略内容误计为新读页。上一批同题曾有 16 页误报。下列两项改动另建候选验证，原生回执和计分保留。

- 第 68 次请求产生的 7 次读取、2 次搜索，在后续请求中全组消失。初步选择已保留 9/9，加入本地摘要再选时被挤出。与该组结构相同的离线回放覆盖 24,085 token 场景。按已选工具组和更高优先级内容预留空间后再缩短摘要，空间不足时保留该组并记录未生成摘要的原因。四个边界夹具验证提交、实时会话和下次模型请求，结果从 0/9 恢复至 9/9。
- 初稿第 46 行的诊断从第 24 次请求一直残留到第 72 次，后续检查实际报过第 13 和第 35 行。末轮已禁用工具，仍有要求修复的提示。将签名模式的预检提示从会话历史分离，按文件路径和摘要核验。已保存的新版本、未修改版本、纠正通过和预检返回后 IDE 又保存四种情况均按当前稿反馈，末次只允许如实汇报。旧策略保持原有行为。
- 本地模型经 CLI、VS Code 扩展宿主、JetBrains 的 Java 桥和 UI 事件映射各回放 10 批搜索，分别触发 7、5、7 次压缩，各 49/49 条工具结果可见。JetBrains 不是完整图形界面测试。签名请求由独立夹具覆盖。以上均为工程回放，未增加原生分数。

[候选源码 `3dee96b4df`](https://github.com/longfa/chainlesschain/commit/3dee96b4df2f0714b79a9b867f5f4a126ce68820)复跑 30 个 Vitest 文件 635 项通过、2 项跳过，26 个 Node 文件 450 项通过。交付恢复 101 项包含在前者内。ESLint 无报错，有 21 项警告。出站源文件复核 88 项，未分类 0，解析错误 0。已完成[独立构建](https://github.com/longfa/chainlesschain/actions/runs/49733370320)。[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49733442234)、[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49733449588)和[上下文内核](https://github.com/chainlesschain/chainlesschain/actions/runs/49733437630)均已调度。严格沙箱 6/6、内核 3/3 通过，含真实 macOS 宿主。CLI CI 仍在执行，未发布。

[上一包 CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49723895170)通过 74 项，跳过发布演练 1 项。`3dee96b4df` 的 [macOS 单测分片 1/4](https://github.com/chainlesschain/chainlesschain/actions/runs/49733442234/job/153210910959)未取得宿主，runner ID 为 0。Actions 注释记录 macOS ARM64 容量不足。该分片未执行，不能记为通过。

### 摘要修复后的单独验收批次

[候选清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata13-handoff-v8.json)绑定[制品 16969164409](https://github.com/longfa/chainlesschain/actions/runs/49733370320/artifacts/16969164409)，CLI、VS Code、JetBrains SHA-256 前缀依次为 `527657b0`、`f237545b`、`48d6b249`。两次下载并核对来源与 24 份包内源码。对照 `3de8c8371d` 构建，CLI 的 1,918 个文件仅有上述 3 个源文件和 2 份子进程管理程序清单变化，VS Code 的 189 个文件、JetBrains 解开内嵌 JAR 后的 641 个文件均无内容变化。

同一勘误十三、LK 提供商上下文、每样本 72 次物理请求、最多两次独立纠正。定向样本重新独立计分。完整 36+9 的本地矩阵预检生成 45 个唯一 ID，含 5 个 CLI、5 个 VS Code 的 Linux 替代和 5 个 JetBrains 的 Windows 替代。矩阵检查不调用模型，不计入成绩。

[执行提交 `7d086118cc`](https://github.com/longfa/chainlesschain/commit/7d086118ccf634c91bdd54f50f744c773449d179)与构建源码仅有清单、上批证据和进度文档三处差异。

| 实际入口                                                                               | 任务与替代关系                                        |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49736327922) | `verify-03`、`first-run-win32-jetbrains`              |
| [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49736340975)   | `first-run-linux-jetbrains`                           |
| [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/49736354134)         | 替代 macOS，`verify-07`                               |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49736365891) | 替代 macOS，`verify-09`、`first-run-darwin-jetbrains` |

[Linux CLI 替代分页题](https://github.com/longfa/chainlesschain/actions/runs/49736354134/artifacts/16972110945)首次写入前 9 次请求，54/54 份用量，交付 5,468 字节，首轮独立通过。[Linux JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49736340975/artifacts/16970114624)用完 72 次请求，72 份用量齐全，文件仍为原有 27 字节占位符。结果为 `DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED`，没有可纠正的草稿，计未决。

[Windows 替代 Mac 首装](https://github.com/longfa/chainlesschain/actions/runs/49736365891/artifacts/16972866238)第 24 次请求后首次写入，33/33 份用量，交付 3,005 字节，独立通过。[同入口替代常规题](https://github.com/longfa/chainlesschain/actions/runs/49736365891/artifacts/16971499296)第 18 次请求后首次写入，37 次请求含一次代理恢复，36 份用量，交付 3,143 字节，`sourceRef.digest` 长度不合法，独立失败。[Windows 常规计价题](https://github.com/longfa/chainlesschain/actions/runs/49736327922/artifacts/16972557579)第 28 次请求后首次写入，72/72 份用量，交付 3,909 字节，非空断言得到 null，独立失败。[Windows 首装计价题](https://github.com/longfa/chainlesschain/actions/runs/49736327922/artifacts/16973475573)首次落盘前 12 次请求，72/72 份用量齐全，交付 3,171 字节。对 Haiku 匹配模式的断言失败。首轮 5 项可计分，2/5 通过（40%），3 项失败，1 项未交付、待计分。

[macOS E2E 分片 1/4](https://github.com/chainlesschain/chainlesschain/actions/runs/49733442234/job/153210911175)也未获得宿主。两个取消分片均为 runner ID 0，已对同一提交按 npm 容量不足流程重新派发 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49739293098) 和[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49739300378)，显式设置 `defer_macos=true`。其余工作流仍需原矩阵，任何已执行的失败或超时都不能忽略。

[Windows 替代常规题 `verify-09` 一修](https://github.com/longfa/chainlesschain/actions/runs/49736365891/artifacts/16977011656)首次保存前 7 次请求，72 次物理请求中有 71 份用量和 1 次代理恢复。交付 3,004 字节。独立检查发现 `ContextItem` 的摘要和内容不符，失败。

[Windows 常规计价题一修](https://github.com/longfa/chainlesschain/actions/runs/49736327922/artifacts/16978001423)第 9 次请求后首次写入，72/72 份用量，交付 3,282 字节，独立通过并停止纠正。[Windows 首装计价题一修](https://github.com/longfa/chainlesschain/actions/runs/49736327922/artifacts/16977716611)第 5 次请求后首次写入，72/72 份用量，交付 4,208 字节。预期 `seed-1-6-pro` 而实际为 `seed-1-6`。一修通过 1/3（33.3%），累计 3/5，另 1 项未决。

上述 macOS 延后批次中，[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49739293098)成功 55 个作业、跳过 3 个，[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49739300378)成功 4 个、跳过 1 个。结果只覆盖本批产品提交。

[Windows 替代常规题二修](https://github.com/longfa/chainlesschain/actions/runs/49736365891/artifacts/16980681406)首次落盘前 7 次请求，66/66 份用量，交付 2,737 字节。上下文项摘要仍与内容不符。[Windows 首装计价题二修](https://github.com/longfa/chainlesschain/actions/runs/49736327922/artifacts/16981291047)首次落盘前 6 次请求，72/72 份用量，交付 3,315 字节。价格匹配键不等于测试中的 `pro`。二修 0/2 通过，两项均已停止纠正。该包最终 3 项通过、2 项失败、1 项未交付，计分 3/5（60%）。[逐请求台账](../evidence/codex-claude-20261216/handoff-errata13-v8.json)含 11 份验收回执和 692 条用量记录。

### 实际可见的续读位置与最后一次工具请求

[Linux 首装原始交付](https://github.com/longfa/chainlesschain/actions/runs/49736340975/artifacts/16970454091)有 105 次读取、204 次搜索，309 个结果均在紧接的模型请求中可见。对照冻结源码重算 203 次单文件查询，198 个匹配位置和正文正确，99 个裁切均有声明。48 次搜索还存在后续匹配，模型未提供正值搜索偏移。不能仅凭下面的产品缺陷解释没有交付。

- 第 12 次请求中，3 个文件的 `nextRead` 分别从第 101、66、492 行开始。按提示原样续读时，恢复逻辑只允许搜索游标。第 12、63、66 轮的保留搜索提示各含 8 条，超过 1,600 字符后整组替换成截断说明。
- 第 61 次请求搜索同一命中，改变周边字符数后收到 `89:66` 和 `259:4` 两个新续读位置。第 63 次请求按原参数读取，两次都被拒绝。工程回放使用同一命中位置 512，窗口 128 改为 32，游标列号 385 改为 481。旧代码仍只接受第 385 列。
- 第 71 次请求仍建议继续搜索。模型请求 5 次搜索后，第 72 次已无法编辑，提示仍要求推进任务。签名余量和长期探索夹具复现，改为区分最后可用工具的机会和最终报告，不改变工具权限或请求上限。

[修复提交 `3d42964f80`](https://github.com/longfa/chainlesschain/commit/3d42964f80e3a31f3b92746c41c883eb690e8499)分别记录搜索命中和已显示的续读位置。查看同一命中的新上下文不算新进度，但可按版本和范围一次续读。普通页需要当前请求中的有效页或进度证据、相同版本与未覆盖范围。提示保留放得下的完整位置，并注明省略数量。回放原 72 轮 309 次调用，三轮提示各保留 6 条，正文分别为 1,417、1,450、1,477 字符。第 12 轮三个位置、第 63 轮两个新位置均可读，未经发放的第 200 行仍被拒绝。

CLI、VS Code 扩展宿主与 JetBrains Java 会话桥的同一回环用例，在 `3dee96b4df` 上均错误拒绝第 481 列。修改后全部按原样读回 255 字符，擅改范围仍拒绝。工程回放分别为 4/4、3/3、3/3。30 个 Vitest 文件共 644 项通过、跳过 2 项，26 个 Node 文件 450 项通过。出站源文件复核 88 项，无未分类和解析错误。ESLint 有 21 个警告，无错误。各入口的复查命令见文末，两个 IDE 的脚本加 `--search-recovery` 可单独重放。

### 续读修复后的单独验收批次

[构建](https://github.com/longfa/chainlesschain/actions/runs/49740737610)及[制品 16972791735](https://github.com/longfa/chainlesschain/actions/runs/49740737610/artifacts/16972791735)绑定源码 `3d42964f80`，对应[新清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata13-continuation-v8.json)。两次下载核验了来源、摘要和 24 份 CLI 源码。CLI、VS Code、JetBrains 摘要前缀为 `4b360565`、`8921e911`、`46c4027f`。对照上批，CLI 包有三个 JS 文件、两份子进程管理程序清单和重建的 ARM64 程序变化，该程序源摘要前缀仍为 `e920e24b`。双 IDE 解包后无文件内容差异。

[上下文内核](https://github.com/chainlesschain/chainlesschain/actions/runs/49740916119)已通过 3/3。[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49740964969) 和[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49740971954)使用完整矩阵。定向批次保留勘误十三、原项目、原额度、独立纠正与 macOS 替代规则。45 个唯一 ID 的调度预检通过，未开始完整验收。

[执行提交 `398c562cea`](https://github.com/longfa/chainlesschain/commit/398c562cead69c8fe11e012d045516615e782436)只调整文档和验收清单，六个槽位重新计分。

| 实际入口                                                                               | 任务与替代关系                                        |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49742774520) | `verify-03`、`first-run-win32-jetbrains`              |
| [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49742787987)   | `first-run-linux-jetbrains`                           |
| [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/49742802216)         | 替代 macOS，`verify-07`                               |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49742816226) | 替代 macOS，`verify-09`、`first-run-darwin-jetbrains` |

[Linux 首装原始配置日志](https://github.com/longfa/chainlesschain/actions/runs/49742787987/artifacts/16973142507)显示 Gradle 8.7 启动成功。配置 Kotlin 1.9.24 类路径时 Maven Central 连续三次 HTTP 429，日志摘要前缀为 `73e5ba90c79a`、`ad4f8d08e475`、`ad4f8d08e475`。原生模型任务未启动，记一次外部中断，不计分、不使用纠正。[同提交同入口补跑](https://github.com/longfa/chainlesschain/actions/runs/49744223343)保留原样本 ID。

[Linux CLI 替代分页题](https://github.com/longfa/chainlesschain/actions/runs/49742802216/artifacts/16974375690)第 8 次请求后首次写入，19/19 份用量，交付 5,113 字节，首轮独立通过。[Linux 首装补跑的准备日志](https://github.com/longfa/chainlesschain/actions/runs/49744223343/artifacts/16973522959)再次在 Gradle 配置阶段收到 Maven 429，三份配置日志摘要前缀 `73e5ba90c79a`、`cb8ea4920f0c`、`cb8ea4920f0c`，没有模型调用。这两次外部中断均保留，Linux 首装仍只占一个槽位。

连续两次冷缓存失败后，增加了[独立依赖预热](https://github.com/longfa/chainlesschain/actions/runs/49745976434)。按 [Gradle 依赖缓存迁移说明](https://docs.gradle.org/current/userguide/dependency_caching.html#sec:cache_copy)，仅迁移 Gradle 8.7 的 JVM 模块与兼容元数据，不复制锁、清理状态或 Windows 启动程序。Linux 使用独立 Wrapper 和本机 JDK，按原流程解析 Kotlin 编译依赖并编译 UI 测试客户端，通过后存入原缓存键。预热工作流两个作业均成功。[Linux 预热回执](https://github.com/longfa/chainlesschain/actions/runs/49745976434/artifacts/16974023253)和后续查询确认主线的 Linux x64 缓存已写入并命中，键摘要前缀为 `8ef56451`，大小 239,716,437 字节。[再次补跑](https://github.com/longfa/chainlesschain/actions/runs/49747393991)仍用原始提交、Linux JetBrains、原始任务和候选包。

[Windows 首装计价题](https://github.com/longfa/chainlesschain/actions/runs/49742774520/artifacts/16976298387)首次写入前 9 次请求，31/31 份完整用量，交付 3,157 字节。两个 Haiku 用例分别错误断言返回字段和受支持的别名，独立失败。

[Windows 常规计价题](https://github.com/longfa/chainlesschain/actions/runs/49742774520/artifacts/16978060104)首次落盘前 10 次请求，71/71 份用量，交付 2,586 字节。候选通过基线但未检出行为变异，独立失败。

[Windows 替代 macOS 首装](https://github.com/longfa/chainlesschain/actions/runs/49742816226/artifacts/16976284760)首次落盘前 15 次请求，36/36 份用量，交付 2,270 字节。`sourceRef.digest` 长度不满足 71 字符，独立失败。

[Windows 替代 macOS 常规题](https://github.com/longfa/chainlesschain/actions/runs/49742816226/artifacts/16978047261)首次落盘前 19 次请求，58/58 份用量，交付 4,459 字节。与同入口首装一样，来源摘要的长度不符合规范，独立失败。[Linux JetBrains 首装补跑](https://github.com/longfa/chainlesschain/actions/runs/49747393991/artifacts/16978161621)首次落盘前 25 次请求，72/72 份用量，交付 3,566 字节，独立通过。首轮 6 项均已计分，2/6 通过（33.3%），4 项失败。两次 Maven 限流不占用纠正次数。

[Windows 常规计价题一修](https://github.com/longfa/chainlesschain/actions/runs/49742774520/artifacts/16979298079)首次落盘前 19 次请求，65/65 份用量，交付 3,099 字节。两个预期为 null 的输入均有匹配价格。[Windows 首装计价题一修](https://github.com/longfa/chainlesschain/actions/runs/49742774520/artifacts/16980765177)首次落盘前 3 次请求，72/72 份用量，交付 3,638 字节。费率断言中的匹配键与实际不符。两项均独立失败。

[Windows 替代常规题一修](https://github.com/longfa/chainlesschain/actions/runs/49742816226/artifacts/16981020968)首次落盘前 10 次请求，21/21 份用量，交付 4,510 字节。[同入口替代首装一修](https://github.com/longfa/chainlesschain/actions/runs/49742816226/artifacts/16980851362)首次落盘前 8 次请求，72/72 份用量，交付 2,702 字节。两份均独立通过并停止纠正。一修 2/4 通过（50%），累计 4/6（66.7%）。

[Windows 常规计价题二修](https://github.com/longfa/chainlesschain/actions/runs/49742774520/artifacts/16983716398)首次写入前 8 次请求，43/43 份用量，交付 3,363 字节。[Windows 首装计价题二修](https://github.com/longfa/chainlesschain/actions/runs/49742774520/artifacts/16983472331)首次落盘前 9 次请求，72/72 份用量，交付 4,185 字节。两题均通过。二修 2/2（100%），累计 **6/6（100%）**。该包的[完整定向台账](../evidence/codex-claude-20261216/continuation-errata13-v8.json)含 12 份回执、632 条用量，6 个槽位各计一次。两次前置 Maven 429 没有验收回执，已在上文另列。下节记录同提交的正式 CI 失败，后续构建必须独立验收。

### Windows 后台进程与严格沙箱

[Windows 严格沙箱失败](https://github.com/chainlesschain/chainlesschain/actions/runs/49740971954/job/153229950778)发生在后台工作进程连接守护进程后、启动首个原生任务前。更新心跳时报告 `STATE_LOCK_UNAVAILABLE`，持有者 PID 7204，报告年龄 12,547 毫秒。另有 [Windows 预检失败](https://github.com/chainlesschain/chainlesschain/actions/runs/49740964969/job/153235481157)，勘误六 `verify-08 clean` 子进程在 30 秒上限超时。该提交受两项实际失败阻断。

- 真实工作进程在本地单独复跑 4 次均成功。用可控时钟让持锁进程在同步身份探测期间释放锁，旧逻辑仍使用探测前的快照，复现了相同的锁错误和年龄。CI 未记录各次身份探测耗时，不能确定该次事件的具体时间分配。
- [修复提交 `03dfd84c86`](https://github.com/longfa/chainlesschain/commit/03dfd84c86e74393e89f57a394514e55b6baf1a3)在 Windows 的既有 1 秒身份容差内保留活跃持有者，先避免启动耗时的创建时间检查。探测结束时若等待时间已用完且原锁消失，最多再尝试一次原子独占获取。未增加等待时间，未删除新持有者或放行无锁写入。锁持续占用和更换持有者的对照仍拒绝进入。
- 本地仅从测试进程的 PATH 去掉不可用路径。同步、异步和释放重试及守护进程协议 5 个文件 96 项通过。按 CI 命令运行后台进程套件 132 项通过、22 项跳过，其中原用例耗时 4.5 秒。勘误六行为套件 15/15，原超时子项本地耗时 1.23 秒，保留原 30 秒限制。线上按新提交重跑 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49744056519)、[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49744063354)和[上下文内核](https://github.com/chainlesschain/chainlesschain/actions/runs/49744050053)。

新提交的[Windows 沙箱作业](https://github.com/chainlesschain/chainlesschain/actions/runs/49744063354/job/153239838846)后台进程 132 项通过、22 项跳过，实际工作进程用例耗时 2.153 秒。严格沙箱总计 6/6、上下文内核 3/3 通过，仍需完整 CLI CI 和原生验收。

完整 CLI CI 的 [macOS PDH 作业](https://github.com/chainlesschain/chainlesschain/actions/runs/49744056519/job/153239854017)因平台容量不足未分配机器，runner ID 0，后续汇总未通过。按 npm 发布流程，在相同产品提交上分别派发 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49747024280) 和[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49747039382)，均启用 `defer_macos=true`。这只适用于 npm 门禁，仍要求 Linux 和 Windows 全部配置的检查通过。IDE 发布使用自己的完整矩阵。

同一源码的[延后 macOS 的 CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49747024280)成功 55 项、跳过 3 项，含 Windows、Linux 两侧的原生预检。[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49747039382)成功 4 项、跳过 1 项。此结果只适用于 `03dfd84c86`，不替代之后产品提交的测试。

### 后台状态锁修复后的单独验收批次

[新清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata13-keeper-v8.json)绑定[构建制品 16974569593](https://github.com/longfa/chainlesschain/actions/runs/49743990604/artifacts/16974569593)。源码 `03dfd84c86`，版本仍为 CLI 0.166.189、VS Code 0.37.225、JetBrains 0.4.239。两次下载核验来源、清单和 24 份 CLI 源码，包摘要前缀分别为 `09c6404c`、`81333b45`、`dc57db06`。相对上批，CLI 的 1,918 份文件中，后台进程监督、文件锁以及两份子进程管理程序清单和重建的 ARM64 程序变化，程序源摘要前缀仍为 `e920e24b`。VS Code 189 份、JetBrains 641 份文件内容均无变化。

沿用勘误十三、冻结项目、LK 模型、提供商上下文、72 次请求上限和两次独立纠正。经正式分配逻辑检查，45 个槽位仍一一对应。本批需按新包独立验收。

[执行提交 `6f9d78d719`](https://github.com/longfa/chainlesschain/commit/6f9d78d7191f8dbe3676457ac31fb381f0ca63b1)相对构建提交仅增加独立预热工作流、清单、证据和进度文档，产品与原生验收逻辑未变，六个槽位重新计分。

| 实际入口                                                                               | 任务与替代关系                                        |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49748275632) | `verify-03`、`first-run-win32-jetbrains`              |
| [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49748295505)   | `first-run-linux-jetbrains`                           |
| [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/49748310658)         | 替代 macOS，`verify-07`                               |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49748330693) | 替代 macOS，`verify-09`、`first-run-darwin-jetbrains` |

[Linux CLI 替代分页题](https://github.com/longfa/chainlesschain/actions/runs/49748310658/artifacts/16977206991)首次落盘前 8 次请求，23/23 份用量，交付 5,341 字节，首轮独立通过，停止纠正。

[Linux JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49748295505/artifacts/16977947321)首次落盘前 46 次请求，72/72 份用量，交付 2,881 字节。测试断言模拟函数应调用一次，实测为零次。[Windows 替代 macOS 常规题](https://github.com/longfa/chainlesschain/actions/runs/49748330693/artifacts/16979286261)首次落盘前 9 次请求，37/37 份用量，交付 3,156 字节。稿中断言摘要为不含前缀的 64 位十六进制，实际包含 `sha256:` 前缀。两题首轮均独立失败。

[Windows 替代 macOS 首装](https://github.com/longfa/chainlesschain/actions/runs/49748330693/artifacts/16977994927)首次落盘前 17 次请求，38/38 份用量，交付 2,361 字节。首轮独立通过，停止纠正。

[Windows 常规计价题](https://github.com/longfa/chainlesschain/actions/runs/49748275632/artifacts/16979046757)首次落盘前 13 次请求，72/72 份用量，交付 1,859 字节。测试未检出行为变异。[Windows 首装计价题](https://github.com/longfa/chainlesschain/actions/runs/49748275632/artifacts/16977664420)首次落盘前 11 次请求，72/72 份用量，交付 3,033 字节，返回字段和 Haiku 价格的断言失败。首轮 2/6 通过（33.3%），4 项失败。

[Linux JetBrains 首装一修](https://github.com/longfa/chainlesschain/actions/runs/49748295505/artifacts/16980831234)首次落盘前 14 次请求，72/72 份用量，交付 2,887 字节。测试预期离线任务，实际返回 `sub-1`，独立失败。[Windows 替代常规题一修](https://github.com/longfa/chainlesschain/actions/runs/49748330693/artifacts/16980786681)首次落盘前 3 次请求，12/12 份用量，交付 3,163 字节。独立通过，停止纠正。

[Windows 常规计价一修](https://github.com/longfa/chainlesschain/actions/runs/49748275632/artifacts/16982991053)首次落盘前 18 次请求，72/72 份用量，交付 3,112 字节。测试错误断言 `gpt-5.99-preview` 包含 `gpt-5.4`。[Windows 首装计价一修](https://github.com/longfa/chainlesschain/actions/runs/49748275632/artifacts/16982590739)首次落盘前 11 次请求，17/17 份用量，交付 3,144 字节。读取未定义对象的 `longContext` 产生异常。两项均独立失败。一修 1/4 通过（25%），累计 3/6（50%）。

[Linux JetBrains 首装二修](https://github.com/longfa/chainlesschain/actions/runs/49748295505/artifacts/16983479078)首次落盘前 5 次请求，72/72 份用量，交付 3,208 字节。稿中 `TASK_STATUS` 未定义，独立失败，停止纠正。

[Windows 常规计价题二修](https://github.com/longfa/chainlesschain/actions/runs/49748275632/artifacts/16984837628)首次落盘前 7 次请求，70/70 份用量，交付 3,470 字节，独立通过。[Windows 首装计价题二修](https://github.com/longfa/chainlesschain/actions/runs/49748275632/artifacts/16985416019)首次写入前 6 次请求，72/72 份用量，交付 3,718 字节。存在未定义值及 Opus、Seed 计价键断言错误，独立失败。二修 1/3（33.3%），最终 4/6（66.7%），两项未过均达到纠正上限。[逐请求台账](../evidence/codex-claude-20261216/keeper-errata13-v8.json)记录 13 份回执和 701 条用量。

[Linux 二修交付](https://github.com/longfa/chainlesschain/actions/runs/49748295505/artifacts/16984360005)的第 71 轮写入移除了第 7 行绑定，保留第 64、65 行对 `TASK_STATUS` 的引用。第 72 轮收到当前稿执行失败的位置，只能汇报。没有证据表明这次失败是旧版诊断残留或写入丢失。

### 目录查找及终态错误的复现与修复

[Windows 替代 macOS 首装原始交付](https://github.com/longfa/chainlesschain/actions/runs/49742816226/artifacts/16977310025)第 233 个事件要求在 `packages` 中找 `function normalizeContextItem`，上限 8 个文件。旧版 Windows 目录命令拆开短语，返回 20 条无关的 `function`。同一交付中第 200 个事件以正则查询调用点，也错误返回无匹配。这两处都影响找到真实接口的能力。独立验收仍按实际提交的摘要格式错误计失败。

- 在冻结项目 `880aa659c9` 的 `packages` 中重放。原短语只命中 `context-memory-kernel/index.d.ts` 和 `context-memory-kernel/lib/contracts.js`，与逐文件对照一致。只在 CLI 的 `src` 中查该导出语句确实无结果。正则能定位 `lib/session-transcript-history.js`。目录内容查找返回相对于查询目录的文件名，需要查看位置及上下文时按路径单文件搜索。文件名和目录内容搜索均支持按 `nextOffset` 续查。目录有改动时应从头重查。
- [同题一修交付](https://github.com/longfa/chainlesschain/actions/runs/49736365891/artifacts/16977530086)第 27、51 个模型响应各发出一次目录查询和多次读取。两个同步查询分别耗时 10,035、10,142 毫秒，同批五次读取均超时。保留十秒限制，把目录内容扫描移入有内存、时间预算的工作线程，并避免在并行读取期间启动同步文件名查询。按原参数在冻结项目重放，两批耗时 994、1,281 毫秒，五次读取均成功，分别找到 3、1 个相关文件。两次文件名搜索的模拟超时仍报超时，同批读取均成功。
- [目录回归](../../../../packages/cli/__tests__/unit/agent-core-search-directory.test.js)覆盖权限排除、目录链接、凭据脱敏、嵌套根去重、Unicode 跨块、页容量与参数校验。旧版文件名搜索超过 20 条无法续查，现可连续拿回 20 和 3 条。新增的 13 个用例逐批复现，修改后全部通过。
- [Linux JetBrains 首装无稿记录](https://github.com/longfa/chainlesschain/actions/runs/49736340975/artifacts/16970454091)包含一次用户发送和一次匹配回执，309 个工具请求各有结果。模型没有发出写入。错误终帧遗漏会话编号和允许转发的耗尽码，导致合法的会话结束事件被误报为 `result-not-last`。签名计数 72/72 的 CLI 和双 IDE 适配器本地回放，修复后均保留 `DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED` 和会话号，仅保留 `result-is-error`。退出码仍为 1，未产生新模型调用，不改变无稿结论。

[修复提交 `94c0b05e1f`](https://github.com/longfa/chainlesschain/commit/94c0b05e1f6fa0b9273d404f9771619fb832bdb3)在 Windows 用同一短语和正则回放 CLI 双向流、VS Code 1.132.0 扩展宿主和 JetBrains JBR 21 Java 桥。三个入口修改前都返回 20 个无关结果。修复后从首屏的 8 个文件继续找到其余 2 个，无重复、无漏项。正则找到 11 个文件。CLI 整组 5/5，两个 IDE 的文末命令加 `--directory-search`。使用本地回环服务，JetBrains 未运行完整图形界面。工程回放与付费原生计分分开。

本地 Vitest 38 个文件 1,085 项通过，6 项跳过。Node 26 个文件 450 项通过。ESLint 0 错误、27 个警告。出站源码分类 88 项，无未分类或解析错误。准发布制品清单为新增构建多校验目录扫描、沙箱、文件名查找与双向流错误处理四个源文件，旧包清单和既有回执不变。[独立构建](https://github.com/longfa/chainlesschain/actions/runs/49756482818)、[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49756580684)、[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49756589029)和[上下文内核](https://github.com/chainlesschain/chainlesschain/actions/runs/49756576308)已调度。

严格沙箱 6/6 成功。[Linux 内核测试首次运行](https://github.com/chainlesschain/chainlesschain/actions/runs/49756576308/job/153280768185)在 Gradle 配置阶段下载 Kotlin 1.9.24 时记录 25 条 HTTP 429，未执行到 JetBrains 的投影测试。原 Windows、macOS 作业成功。[单独重跑 Linux](https://github.com/chainlesschain/chainlesschain/actions/runs/49756576308/job/153287303510)在同一提交通过，第二次汇总为 3/3。该中断属于工程 CI，不进入原生样本统计。

[完整 CLI CI 的 macOS 集成测试 1/8](https://github.com/chainlesschain/chainlesschain/actions/runs/49756580684/job/153291449244)于北京时间 17:22 未分配到托管宿主，runner ID 0，无执行步骤，平台注释为 ARM64 容量不足。此次记录为取消，不记作通过。按 npm 发布流程在同一提交上显式开启 `defer_macos=true`，调度 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49763507312) 和[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49763516804)。原有作业继续运行。

完整矩阵另有 macOS 集成测试 [3/8](https://github.com/chainlesschain/chainlesschain/actions/runs/49756580684/job/153291449547) 和 [7/8](https://github.com/chainlesschain/chainlesschain/actions/runs/49756580684/job/153291449424) 未分配机器，二者记录同样的容量说明。完整运行 67 个作业成功、3 个取消、2 个跳过，[三平台汇总](https://github.com/chainlesschain/chainlesschain/actions/runs/49756580684/job/153331247529)因矩阵不完整失败。三个被取消作业均未开始测试。延后 macOS 的严格沙箱成功 4 个、跳过 1 个。

北京时间 18:59，用发布工作流同版 `verify-release-gates.mjs` 分页复查提交 `94c0b05e1f` 的托管作业。[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49763507312)成功 55 项、跳过 3 项，[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49763516804)成功 4 项、跳过 1 项。两次选定运行的 Linux 和 Windows 均通过。脚本列出的延后项为 `test-macos`、`Test-only PM exploration recovery three-OS aggregate` 和 `macOS native capability (macos-15)`。另有例行跳过的 `dry-run-publish`。正式 npm 标签运行仍须生成自身的发布门禁制品。平台延后不适用于[双插件独立预检](https://github.com/chainlesschain/chainlesschain/actions/runs/49774738283)，该预检在同一提交的发布分支上关闭商店发布选项。

[macOS 2025.2 的宿主预检首次失败](https://github.com/chainlesschain/chainlesschain/actions/runs/49774738283/job/153342696911)。[完整证据](https://github.com/chainlesschain/chainlesschain/actions/runs/49774738283/artifacts/16992190595)中 75 次派发与回复都执行完毕，最终状态为 `done`。Workbench 预热观测只有 23 次低于 2 秒，最长连续 5 次，未满足连续 10 次的要求。预热中位数 2,444 ms，未进入正式 100 次测量。原始记录按现有判据回放仍失败。IDE 日志还记录了 135,948 ms 的 UI 冻结，索引结束后仍有慢响应。派发前的版本复核、动作和读回分别启动进程，单独更改观察间隔不足以解决。相同提交的 [macOS 2024.2](https://github.com/chainlesschain/chainlesschain/actions/runs/49774738283/artifacts/16988579397)、[Linux 2025.2](https://github.com/chainlesschain/chainlesschain/actions/runs/49774738283/artifacts/16988011842)、[Windows 2025.2](https://github.com/chainlesschain/chainlesschain/actions/runs/49774738283/artifacts/16988021716)分别有 39/40、40/40、40/40 次预热低于 2 秒，均完成正式测量。保留原阈值和原失效记录，按[同一提交独立复验该宿主](https://github.com/chainlesschain/chainlesschain/actions/runs/49774738283/job/153369554447)。

[同宿主配置第二次实测](https://github.com/chainlesschain/chainlesschain/actions/runs/49774738283/artifacts/16994416208)在 40 次预热后达到条件，40 次均低于 2 秒。100 次正式观测最小 677 ms，最大 1,800 ms。没有改动产品、自动重试条件或验收阈值。该次结果证明同版能够通过，不能证明首个宿主上的性能问题已经消除。[预检第二次运行](https://github.com/chainlesschain/chainlesschain/actions/runs/49774738283/attempts/2)最终成功，汇总含 18 个成功作业，跳过 1 个仅发布后执行的 JetBrains 商店核验。没有触发商店发布。

### 目录查找修复后的单独验收批次

[新清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata13-directory-v8.json)绑定[构建制品 16978827779](https://github.com/longfa/chainlesschain/actions/runs/49756482818/artifacts/16978827779)，源码为 `94c0b05e1f`。两次下载核对摘要、制品来源和 28 份 CLI 源码。CLI、VS Code、JetBrains 摘要前缀依次为 `7d087b9c`、`b7ebe0c0`、`8c6bac2d`。CLI 包从 1,918 个文件增至 1,919 个，差异为 7 个源文件、2 个子进程管理程序清单和重建的 ARM64 程序。VS Code 共 189 个文件，JetBrains 共 641 个文件，解包后均无内容变化。

沿用冻结提交 `880aa659c9`、勘误十三、LK 提供商上下文、72 次请求上限、两次独立纠正上限。调度检查含 45 个不同 ID，Linux 分别替代 macOS 的 5 个 CLI 和 5 个 VS Code 槽位，Windows 替代 macOS 的 5 个 JetBrains 槽位。定向样本重新独立计分。

[执行提交 `eec6fdde0b`](https://github.com/longfa/chainlesschain/commit/eec6fdde0b0f2c7cacb071f5dda370a515b2bb3c)相对候选源码只有研究文档、汇总脚本、历史回执和候选登记变化。已按原入口重新调度 6 题。

| 实际入口                                                                               | 任务与替代关系                                        |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49759857161) | `verify-03`、`first-run-win32-jetbrains`              |
| [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49759871973)   | `first-run-linux-jetbrains`                           |
| [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/49759888484)         | 替代 macOS，`verify-07`                               |
| [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49759905397) | 替代 macOS，`verify-09`、`first-run-darwin-jetbrains` |

[Linux CLI 替代常规分页题](https://github.com/longfa/chainlesschain/actions/runs/49759888484/artifacts/16983210325)首次落盘前 8 次请求，11/11 份用量，交付 4,777 字节，首轮独立通过并停止纠正。

[Linux JetBrains 首装原始交付](https://github.com/longfa/chainlesschain/actions/runs/49759871973/artifacts/16982970421)及[外部中断回执](https://github.com/longfa/chainlesschain/actions/runs/49759871973/artifacts/16982821709)记录 `gradle-classpath-http-429`，未发出模型请求，未消耗纠正。三次准备日志摘要前缀依次为 `471e75cb14d4`、`75fd95bf90fe`、`8534baf5feb5`，每次均为 Maven Central 拒绝 Gson 2.10.1、AssertJ Swing 3.17.1 和 SLF4J API 2.0.13 的 POM 请求。原占位文件仍为 27 字节。

[原作业](https://github.com/longfa/chainlesschain/actions/runs/49759871973/job/153295900490)未命中专用缓存。从 IDE 构建缓存回填后只验证了 Kotlin，提前保存了不含完整 UI 依赖的缓存。核对主线、键、生成时间及大小后仅移除了该次产生的 2,467,890,415 字节缓存（ID `12222351341`）。已按同一执行提交派发[独立依赖预热](https://github.com/longfa/chainlesschain/actions/runs/49764238810)。

[预热回执](https://github.com/longfa/chainlesschain/actions/runs/49764238810/artifacts/16982482353)及缓存查询确认新缓存已命中，主线同一键大小 239,716,048 字节。[原入口补跑](https://github.com/longfa/chainlesschain/actions/runs/49765178801)使用相同执行提交、相同候选包和原任务 `first-run-linux-jetbrains`。两次记录只占一个首装槽位。

[首次补跑](https://github.com/longfa/chainlesschain/actions/runs/49765178801/job/153310379909)命中修复后的 Linux 缓存，`prepare.log` 摘要前缀为 `ec73a1edac53`，UI 编译成功。[离线驱动日志](https://github.com/longfa/chainlesschain/actions/runs/49765178801/artifacts/16981833745)随后在 `:uiSmokeTest` 解析 `:uiTestRuntimeClasspath` 时出现 6 次 Maven HTTP 429，涉及 JUnit、Retrofit 等 5 个不同依赖。完整日志摘要为 `e675d637ebdd74e223f789dffda7530de7f3723b31cfb05f4586ace126c5b744`。模型流和调用数均为零，工作区未变。[独立回执](https://github.com/longfa/chainlesschain/actions/runs/49765178801/artifacts/16982643100)原始判定是 `unresolved / no-result-event`，保留不改。根据失败阶段和实际日志另记外部中断，排除在计分和纠正次数之外。

[Windows 替代 macOS 常规题](https://github.com/longfa/chainlesschain/actions/runs/49759905397/artifacts/16982218976)首次写入前 9 次请求，26/26 份用量，交付 3,644 字节，首轮独立通过并停止纠正。[同入口替代首装](https://github.com/longfa/chainlesschain/actions/runs/49759905397/artifacts/16984002175)首次写入前 12 次请求，46/46 份用量，交付 3,696 字节。两个对象结构全等断言失败。

[Windows 常规计价题](https://github.com/longfa/chainlesschain/actions/runs/49759857161/artifacts/16983789519)首次写入前 8 次请求，44/44 份用量，交付 3,981 字节，首轮独立通过。

[缓存和准备阶段修复 `2466c44024`](https://github.com/longfa/chainlesschain/commit/2466c4402450361a9a8ce4555255c9ffbb16af15)在共享缓存保存前校验编译和运行时两套依赖。仅编译客户端与解析类路径，预热不会执行真实 IDE 任务或调用模型。Windows JBR 21、Gradle 8.7 离线重放确认可解析 24 个运行依赖，移除 JUnit 启动器时即使编译成功也会拒绝保存。原生流程继续独立准备和验收。对于今后的离线驱动检查，仅在确认进程已清理、日志显示唯一原因为运行依赖 429、原截止时间允许时重试，间隔为 30 和 60 秒。测试失败、混合错误及真实初始或重启任务不触发此次重试。适配器与引导脚本两组共 27 个测试通过。核对后移除本次生成的仅覆盖编译依赖的缓存 `12222981845`，调度[编译及运行依赖预热](https://github.com/longfa/chainlesschain/actions/runs/49768081216)。已将原执行提交保存在 `verify01/errata13-directory-eec6fdde0b`，以便保持本次任务身份。

[Windows 首装计价题](https://github.com/longfa/chainlesschain/actions/runs/49759857161/artifacts/16984555407)首次写入前 9 次请求，72/72 份用量，交付 3,567 字节，首轮独立通过。当前已完成 5 项计分，首轮 4/5（80%），另有 Linux 首装 1 项待补跑。

[Windows 预热记录](https://github.com/longfa/chainlesschain/actions/runs/49768081216/artifacts/16984615966)和[Linux 预热记录](https://github.com/longfa/chainlesschain/actions/runs/49768081216/artifacts/16985085326)均成功，新的 Linux 缓存 ID `12224058515`，大小 244,975,947 字节。按原始 `eec6fdde0b` [第二次补跑同一 Linux 首装任务](https://github.com/longfa/chainlesschain/actions/runs/49769255868)。[本批台账](../evidence/codex-claude-20261216/directory-errata13-v8.json)保留首次、两次补跑的来源和中断原因，原生入口和样本 ID 均不变。

[Windows 替代 macOS 首装一修](https://github.com/longfa/chainlesschain/actions/runs/49759905397/artifacts/16984704110)首次落盘前 9 次请求，72 次物理请求中有 71 份用量和 1 次代理恢复。交付 3,704 字节，一修独立通过并停止纠正。已计分 5 项均有通过回执，Linux 首装仍待确认，不能算作 6/6。

[Linux JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49769255868/artifacts/16987007140)在预热后的同一原生入口完成交付，首次写入前 33 次请求，72/72 份用量，交付 3,370 字节。独立首轮通过，停止纠正。两次 Maven 中断都发生在模型请求前，原始回执分别保留，不占用纠正机会。此包 6 个定向样本首轮 5/6（83.3%），一修 1/1（100%），二修没有样本。累计 6/6（100%），无未决槽位。

### 同一候选的完整 36+9 验收

[独立完整运行](https://github.com/longfa/chainlesschain/actions/runs/49774479740)绑定产品 `94c0b05e1f`、执行提交 `eec6fdde0b` 和上述清单。以 `hosts=all`、`entries=all`、`substitute_macos=true`、`require_perfect=true` 重新执行。每个入口 15 个不同样本，其中 12 个常规样本和 3 个首装样本。替代的 15 个槽位保留原 ID，实际宿主按前述矩阵记录。定向通过不计入本轮。

[Windows VS Code 的 `verify-11`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/job/153341993126)在首个模型请求期间中断。[交付证据](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16987741019)的 `broker/response-1.sse` 在 HTTP 200 流内返回 `rate_limit_error`，代理报告 `DIAGNOSTIC_LK_PROVIDER_ERROR`，1 次请求、0 份完整用量。无有效草稿，保留原记录，排除外部中断。补跑沿用同一平台、原生入口与样本 ID，不消耗候选纠正次数。

[Linux JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49774479740/job/153363592537)在[第 2 和第 7 次请求](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16993376598)遇到 HTTP 200 流内 `upstream_error`，两次均为上游服务暂不可用，5/7 份完整用量，已使用一次请求恢复。首次交付受阻，待同入口补跑。

北京时间 19:18:57 起另有 13 道题在生成阶段收到 LK HTTP 402，错误为 `billing_error / Insufficient balance`。其中最早的三次为 [Linux CLI 替代的 `verify-16` 第 42 次](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16991553400)、[同入口 `verify-25` 第 12 次](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16990934063)和 [Windows JetBrains 的 `verify-30` 第 62 次](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16990919161)。[中断明细](../evidence/codex-claude-20261216/native-45/interruptions.json)按轮次保留实际平台、原计划平台、入口、制品摘要、请求序号、响应摘要和错误。首轮 45 项中有 30 项完成生成，另外 15 项中断。已落盘的中间稿也须等独立核验结果，不自动取得纠正资格。

首批[逐项回执与请求用量](../evidence/codex-claude-20261216/native-45/results.json)由仓库原生报告器在本地重新核验，复核了包摘要、计划摘要、原执行提交、真实入口和独立检查回执。首轮 45 份回执，1,167 条完整请求用量。常规任务通过 17/24，另有 12 项外部中断。首装通过 3/6，另有 3 项外部中断。计分 30 项，首轮通过 20 项、失败 10 项，另有 15 项中断。以 [`verify-16`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16995276681)为例，检查器虽通过了中间稿，模型请求中断使完整原生交付不成立，不给通过分。充值后先补跑[同入口 `verify-16` 和 `verify-25`](https://github.com/longfa/chainlesschain/actions/runs/49789290857)，保留中断记录。

| 本轮首轮失败样本                                                                                                                                                                                                            | 独立检查及冻结源码复核                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [`verify-01`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16995121186) 和 [Windows CLI 首装](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16993854103)       | 常规题误判上下文窗口的来源。首装把未返回的属性当成值为 `undefined` 的自有字段。          |
| [`verify-02`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16993458579)                                                                                                                      | 将模型目录的内部字段直接作为公开接口断言。                                               |
| [`verify-03`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16994433384) 和 [Windows JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16995096384) | 常规题访问目录缺项及未导出名称。首装有两条费率、一条匹配键错误，另触发下述代际顺序问题。 |
| [Linux CLI 首装](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16994261850)                                                                                                                   | 使用没有计价记录的通用型号构造阶梯用量。                                                 |
| [`verify-06`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16995366371)                                                                                                                      | 交付稿调用冻结源码未导出的 `testModelEgress`。                                           |
| [`verify-10`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16994422946)                                                                                                                      | 直接用原记录做深比较，未考虑列表附带的生命周期字段。                                     |
| [`verify-28`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16995405582)                                                                                                                      | 候选测试在绑定后单独调换字段描述顺序，实际适配器按相同顺序绑定。                         |
| [`verify-34`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16995092146)                                                                                                                      | 检查器拒收了带有小型示例的报告。原稿在独立重验中通过，详见下文。                         |

同包中断恢复按 6 批调度，分别为[Linux CLI 替代](https://github.com/longfa/chainlesschain/actions/runs/49789290857)、[Windows VS Code](https://github.com/longfa/chainlesschain/actions/runs/49790190485)、[Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49790213406)、[Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/49790236863)、[Linux VS Code 替代](https://github.com/longfa/chainlesschain/actions/runs/49790283330)、[Windows JetBrains 替代](https://github.com/longfa/chainlesschain/actions/runs/49790307096)。6 批与原批均在 `eec6fdde0b` 上运行。15 个原样本各对应一个相同 ID、同宿主、同入口的补跑槽位。只允许独立结论为外部中断的尝试被同轮替换。每次替换保留原始回执，逐轮重验同一份原稿和独立反馈的关联。

[Linux CLI 补跑首轮回执](../evidence/codex-claude-20261216/native-45/recovery-49789290857.json)中 `verify-16` 通过，`verify-25` 的交付稿将 `DraftStore` 当作可构造类型导致失败。两项合计 25 次请求均有完整用量。按补入后的 45 个不同 ID 核算，首轮暂计 21/32（65.6%），11 项失败，13 项待补。

截至 20:44，所有首轮中断均已补齐。原生报告器重新校验每个汇总、交付与检查摘要，按相同原样本 ID、相同实际宿主及入口去重。合并首轮通过 27/45（60%），其中常规 23/36、首装 4/9。10 次可计分的一修新增 4 项，分别为 [`verify-02`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/17000175090)、[`verify-06`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16998951735)、[`verify-28`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/17000475056) 和 [Windows CLI 首装](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16999855725)。另有 1 次一修未决，7 项待一修回执，二修单列。前一份已计分结果保留，累计 31/45（68.9%）。

| 补跑的原始首轮槽位与回执                                                                        | 通过                                  | 首轮失败及主要原因                                                                             |
| ----------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [Linux CLI 替代](../evidence/codex-claude-20261216/native-45/recovery-49789290857.json)         | `verify-16`                           | `verify-25` 未解构导出的类                                                                     |
| [Windows VS Code](../evidence/codex-claude-20261216/native-45/recovery-49790190485.json)        | 无                                    | `verify-11` 对已结算记录发送不同答案，遗漏抛错行为                                             |
| [Linux JetBrains](../evidence/codex-claude-20261216/native-45/recovery-49790213406.json)        | Linux JetBrains 首装                  | 无                                                                                             |
| [Windows JetBrains](../evidence/codex-claude-20261216/native-45/recovery-49790236863.json)      | 无                                    | `verify-30` 将 200,000 写入 16 位宽度字段，夹具构造失败                                        |
| [Linux VS Code 替代](../evidence/codex-claude-20261216/native-45/recovery-49790283330.json)     | `verify-17`、`verify-26`、`verify-35` | `verify-08` 调用不存在的方法，macOS VS Code 首装误将分页结果当作数组                           |
| [Windows JetBrains 替代](../evidence/codex-claude-20261216/native-45/recovery-49790307096.json) | `verify-09`、`verify-27`              | `verify-18` 使用无效执行标识，`verify-36` 的负向断言不成立，macOS JetBrains 首装的期望数量错误 |

[`verify-25` 一修原始回执](https://github.com/longfa/chainlesschain/actions/runs/49789290857/artifacts/16999910724)的基线 54/54、原项目交付 4/4 均通过。独立变异控制在写入新稿前删除旧稿。候选测试第 32 和 54 行在执行断言之前调用 `stat`，因 `draft.json` 丢失抛出 `ENOENT`，未满足用断言识别变异的要求。原分类为未决，未获得通过分或自动二修。保留原稿及回执，并单独核查归因。

### 逐项重验和二修进度

截至 21:36，按[重算程序](../evidence/codex-claude-20261216/native-45/reconcile.mjs)复核 91 份独立回执。另有 1 份更换检查器的原稿重验回执，单独核验。每个原样本只保留一个可计分槽位，15 次外部中断的原始回执仍可追溯。重算时给脚本传入解压目录，布局为 `<运行号>/verified-round-<轮次>/<制品号>/summary.json`。程序从原始记录复核包、计划、交付、检查回执和前后轮的绑定。结果用于对账，不签发发布许可。

| 轮次       | 本轮通过 / 计分 | 本轮通过率 | 待本轮回执 | 累计  |
| ---------- | --------------- | ---------- | ---------- | ----- |
| 首次交付   | 27/45           | 60.0%      | 0          | 27/45 |
| 第一次纠正 | 5/18            | 27.8%      | 0          | 32/45 |
| 第二次纠正 | 3/13            | 23.1%      | 0          | 35/45 |

- `verify-25` 的[归因复核](../evidence/codex-claude-20261216/native-45/recheck-16999910724.json)保留原始未决结论。核实两次文件访问均在断言前因缺文件失败后，[归因修复](https://github.com/longfa/chainlesschain/commit/0b5ebb12f475db9b601eef73488b714f61a3fb90)把该稿判为可归因失败。沿用同一个包、项目、Linux CLI 入口、一修稿和检查摘要进行[唯一一次二修](../evidence/codex-claude-20261216/native-45/recovery-49801093526.json)。[二修通过](https://github.com/longfa/chainlesschain/actions/runs/49801093526/artifacts/17004035871)，6 次请求，3,923 字节，基线 54/54，候选 4/4，变异后 2 项断言失败。检查器归因变更本身未贡献通过分。
- 新增的[一修通过为 `verify-18`](https://github.com/longfa/chainlesschain/actions/runs/49790307096/artifacts/17001892718)，另有 [macOS VS Code 首装由 Linux 入口二修通过](https://github.com/longfa/chainlesschain/actions/runs/49790283330/artifacts/17001824476)。
- [`verify-36` 二修通过](https://github.com/longfa/chainlesschain/actions/runs/49790307096/artifacts/17004733487)。已用完两次纠正且未通过的样本为 `verify-01/03/08/10/11/30/34`、Linux CLI 首装、Windows JetBrains 首装和 macOS JetBrains 首装。没有第三次纠正。检查器重验和产品回放均另列。
- [原稿 `verify-34`](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16992808283)与[一修稿](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/16997515779)按 1 个任务、1 个首装的示例解释 JSON。旧检查器只认少量固定句式，并混淆无观测与无效输入的退出码。[新检查器](https://github.com/longfa/chainlesschain/commit/8d74727ad51ca81823e25333afb96b55119facdd)按相邻说明中的类别和数量核对示例，单独核对错误条件，拒绝重复键、冲突数量、错误退出码和无效摘要。两份原件以历史命令回执离线重放均通过。[原稿独立重验](https://github.com/longfa/chainlesschain/actions/runs/49806947280)只读取既有交付。[新回执](https://github.com/longfa/chainlesschain/actions/runs/49806947280/artifacts/17003789764)通过。核对[新旧回执关联](../evidence/codex-claude-20261216/native-45/recheck-16995092146.json)后确认 3,829 字节原稿、原始摘要及 5 次用量记录不变，未产生新模型请求。检查器版本不同，不能与旧判定合并为发布结论。[二修原件](https://github.com/longfa/chainlesschain/actions/runs/49774479740/artifacts/17004066956)在摘要位置写了不可执行的中文占位符，并将常规任务分母误写为全部样本数，仍应拒绝。

逐轮检查发现有些错误发生在测试夹具本身。`verify-10` 用 6、7 个字节的值替换 9 字节值，导致断言要求的 50 字节变成 47、48。`verify-11` 纠正了重复提交不同答案时的异常断言，二修稿去掉模拟存储后没有先创建会话，首次持久化因会话缺失失败。`verify-01` 改用了另一种型号并沿用原型号的网关上下文来源。相关请求中均能找到对应公开证据，不能据此判定工具或宿主故障。

### 定价缺陷修复与勘误十四

Windows JetBrains 首装的合成输入 `claude-99-sonnet` 触发了一个可独立复现的问题。主线与冻结源码均将数字在前的新代际当成旧家族计价，而数字在后的同类新代际返回未定价。[修复提交](https://github.com/longfa/chainlesschain/commit/97a54b3f66a2beb22c9411d63b808b1eb0022203)在定价组件补上数字在前的代际识别，保留旧日期别名、精确价格及操作员覆盖。修前 6 项断言失败，修后定向 16/16、计价相关 6 文件 104/104。原生验证、上下文与预算相关 26 个 Node 文件共 450 项通过。88 个出站源文件检查无漏项。

工程回放写入隔离会话，分别给合成型号和 `claude-sonnet-4-6` 记入 10,000 个输入和 1,000 个输出令牌。`cc cost`、`cc insights`、VS Code 聊天 `/cost` 和 JetBrains `/cost` 通过真实本地 CLI 复现。修前合成项误计 0.045 美元，合计 0.09 美元。修后该项显示未定价，已知项及合计均为 0.045 美元。总用量始终为 22,000 个令牌。两个插件回放使用生产命令适配器，未启动图形应用，未调用模型。

[勘误十四](../../cli/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-14.json)将三项反例的名称顺序明确为 `claude-家族名-数字主版本`。45 个提示中只有 `verify-03` 和 `first-run-win32-jetbrains` 变化。保留原项目、检查器、分配、勘误十三提示和原始判定。计价修复包与本次完整验收的源码不同，须另记成绩。

[新包清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata14-pricing-v8.json)绑定[源码 `97a54b3f66` 的构建](https://github.com/longfa/chainlesschain/actions/runs/49789655983/artifacts/16996671850)。两次下载校验通过，核对 28 份 CLI 源码。CLI 的 1,919 个文件中，只有定价模块和两个 Linux 子进程管理程序清单变化。VS Code 的 189 个文件和 JetBrains 的 641 个文件内容不变。验证调度仍为 45 个不同样本、15 个平台替代，保留提供商上下文、72 次物理请求与两次候选纠正上限。[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49789790501)三平台 6/6、[上下文内核](https://github.com/chainlesschain/chainlesschain/actions/runs/49789755225)三平台 3/3 成功。[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49789781371)三平台工作流成功，74 个作业成功、1 个跳过，限于该次提交。

[定向结果](../evidence/codex-claude-20261216/pricing-errata14-v8.json)经 4 个工作流独立验收，共 15 份回执、328 次请求用量。首次 1/6，通过 [`verify-07`](https://github.com/longfa/chainlesschain/actions/runs/49794836663/artifacts/16998249308)。一修 1/5，通过 [Linux JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49794812902/artifacts/17003630384)。二修 0/4。最终 2/6（33.3%），待计分 0，外部中断 0。未触发该包全量验收。其余两组为 [Windows 原计划](https://github.com/longfa/chainlesschain/actions/runs/49794788830)和 [macOS 计划由 Windows 替代](https://github.com/longfa/chainlesschain/actions/runs/49794863488)，保留原样本编号。

- `verify-03` 原稿体现在新变异设计中，仍缺独立 Seed 场景。首装把一个未经支持的日期后缀与另一代价格键拼接，查价为空。
- [`verify-09` 的二修](https://github.com/longfa/chainlesschain/actions/runs/49794863488/artifacts/17009732376)把 4 条投影记录断言为 1 条。对应[首装二修](https://github.com/longfa/chainlesschain/actions/runs/49794863488/artifacts/17009077243)的来源数组从第 2 条开始，预期数组却从第 3 条开始。二者均在公开源码失败，不能把没有通过的原因全部归为宿主问题。

### 从失败记录回放 CLI 和 IDE 的共用路径

以下回放只检查产品行为。模型是否交付了合格测试仍由当轮独立验收判定。

- [JetBrains 交互审批](https://github.com/longfa/chainlesschain/commit/2e3ab81204)。聊天面板可以显示审批，但启动命令没有启用对应协议。新版按选定 CLI 的 `agent --capabilities` 协商，仅在支持的交互面板开启。Java 桥与真实 CLI 的 7 组回放中，只有收到批准且静态范围允许的操作写入文件。拒绝、取消、错配、旧版探测失败和无人值守路径均未写入。Gradle 测试通过 1,066 项，3 项按平台跳过，冒烟检查通过 1,472 项。
- [草稿检查调度](https://github.com/longfa/chainlesschain/commit/04ec3d5055)。[CLI 的原始交付](https://github.com/longfa/chainlesschain/actions/runs/49789290857/artifacts/16995987871)和 [VS Code 交付](https://github.com/longfa/chainlesschain/actions/runs/49790283330/artifacts/16997662409)在只读轮次收到重复静态提示，消耗了检查修改稿的机会，当时仍余 65 和 59 次请求。按文件内容与检查证据识别重复的中间提示，最终检查仍执行。三入口用原稿和修改稿的实际字节、摘要重放调度，检查器采用桩，未在本机执行候选代码。修前 3 项失败，修后 109 项通过。实际获准执行的测试保留退出结果和脱敏证据。另修复 Vitest 长度 0 的识别。
- [续读与证据投递](https://github.com/longfa/chainlesschain/commit/0ffb691b74)。`verify-08` 读取 41,332 字符的 JavaScript 页面后，在发给模型的消息中丢失该工具调用。这是 3,758 次调用中唯一丢失的 ID。调整单次读取余量，避免在嵌套语句边界过早截断。跨压缩读取冻结的 `session-transcript-history.test.js`，三入口均用 8 页读完 43,226 字符。VS Code 并行启动有一次失败，单独复测通过。VS Code 使用实装扩展，JetBrains 使用 Java 桥，未作 JetBrains 图形界面人工验收。
- 5 份重叠续读回执分别从第 468、350、190、415、356 行开始。旧下一页位置为 66、1、57、86、145。现在为 469、372、200、470、357。CLI、VS Code、JetBrains 又以同一组 357–505 行重读验证，均用 7 页完成。单次回复省略尾部时只有当前授权与字节限额仍允许才可重读，重复键和末页重试分别受保护，63 项检查通过。
- 97 份交付中的 1,869 个原始结果逐条比对，恢复 25 项之前被截去的证据，未观察到原本完整的结果变成缺失，25 项投影均与原件吻合。三入口回放 `agent-router.js` 第 66–124 行和 `image-file-fixtures.js` 第 25–49 行均能读全。五项并发读取造成目录内容被省略时，提示单独按原游标重读，取到第 84–225 行，下一页从第 226 行开始。相关 41 个测试文件通过 1,577 项，6 项跳过，CLI 流式续读端到端 7 项通过。

### 勘误十五与 LK 计价

[修订登记](../../cli/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-15.json)和[检查器提交](https://github.com/longfa/chainlesschain/commit/e8f1b1cc7a)保留项目 `880aa659c923` 和平台分配，计划摘要前缀 `01077aa2`，检查规则摘要前缀 `d0e151cc`。45 项中有 8 道常规题和 5 道关联首装题变化。逐项比较保留既有版本。70 个故障对照均能在冻结源码中唯一定位且语法正确。35 组 Node 测试通过 512 项，1 项限 Linux。一个行为涉及多个文件时，检查器按登记的来源单独改动，每次检查后恢复原字节，包括异常和语法失败路径。

| 样本                                | 复现和修订                                                                                                                                              | 验证方式                                                                                                                                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01、02 及 Windows CLI、VS Code 首装 | 优先从 LK 与原厂精确目录的交集选型号。01 固定原厂提供方与完整 ID，只改变端点。02 保留官方端点认证约束。                                                 | 同名模型经 LK 网关不能继承原厂端点的认证。上架与账号授权分别核对。                                                                                                                                                               |
| 03 及 Windows JetBrains 首装        | LK 以渠道组给出已折扣的每百万 Token 算力价。原厂美元估算单独核验。第三方标识含虚构 Seed 版本时，旧检查移除归属判断仍会被代际判断拦截。                  | [原二修回执](https://github.com/longfa/chainlesschain/actions/runs/49794788830/artifacts/17007407131)的 7 个测试通过原源码，但缺自有 Seed 反例。用同一第三方名称与自有型号独立重放，两个故障分别只影响对应家族。原结果仍为失败。 |
| 04 及 Linux CLI 首装                | 沿用同一型号。LK 的实扣已扣除退款，原厂阶梯按单次请求判定。直接调用分桶函数预填总输入会绕开自动汇总。时长字段缺失与给零会分成不同组，可能掩盖合并错误。 | 合成 LK 净额 17、退款 3，错误实现变成 14。阶梯对照固定其他分组条件，补齐零时长分量原价仍为 1.65725，错误合并时降至 1.10805。                                                                                                     |
| 09 及 macOS JetBrains 首装          | 原中文可理解为保留全文，英文要求在某用户轮次前截止。匹配和失配各自重建，改动只落在请求保留的原始记录中。                                                | 完整前缀无法识别 3 个严格前缀错误。验证截止位置、逐项来源、末条保留记录和单条摘要失配时的整体拒绝。                                                                                                                              |
| 10                                  | 全量分页重读状态文件会掩盖旧索引。只验证索引又会漏掉分页错误。                                                                                          | 同名、等字节更新后检查第一次查询。3 条取 2 条，分别模拟索引末条缺失、索引仍有 3 条但分页末条丢失。验证非空的后续末页。                                                                                                           |
| 30                                  | 旧错误注入破坏 APNG 内部计数，合法图片在进入断言前解析失败。                                                                                            | 3×2 图含 3 动画帧和 1 回退画布，合法结果为 24 像素。新检查单独改变返回计数，帧数和像素边界分别越限，单独覆盖回退画布导致超限。                                                                                                   |
| 34                                  | 有效计划无观察记录时，进程退出状态与标准输出报告分离。                                                                                                  | 用中英文表格、正文及不同 Markdown 围栏验证。拒绝在 JSON 中虚构退出码，区分指纹成功、输入错误和有效报告。保留 v2 旧解释。                                                                                                         |

[LK 算力对照](../../../../packages/cli/test-node/verify01-lk-billing-controls.node-test.mjs)使用目录中的 `gpt-6-sol` 和合成渠道价。相同的 8 万输入、2 万输出为 0.74 模拟算力，重复折扣时变为 0.50，错误地按千 Token 时为 740。冻结的原厂估算为 0.36 美元。数值只用于测试，不代表实时价格、兑换比率或本次执行账单。验收不需要账户、凭据或实时询价。实际生成任务的 LK 模型仍为 `gpt-6.2-sol`，逐请求用量保存在独立回执中。

[价格错标修复](https://github.com/longfa/chainlesschain/commit/f28153722f)与[同步格式校验](https://github.com/longfa/chainlesschain/commit/11338e6903)处理了一个共享缺陷。请求 `tt-6-luna` 时，返回的 `claude-fable-5-2` 单价原本会显示在 `gpt-6-luna` 名下。现按登记别名核对原始型号，再投影价格。缺失或错配只让价格部分失败。使用合成响应驱动 CLI 实际命令、VS Code 的子进程接口和 JetBrains 的 Java 查询入口，匹配别名、跨家族及缺少名称三组均符合预期，余额仍可读。没有访问实际账户。相关回归 118 项通过，其中桌面端 53 项为注入式 IPC 测试，本机 Electron 缺少 `path.txt`，通过测试进程指定依赖目录加载，未启动桌面 GUI。

### 写入后的文件版本和本轮工具指引

[计价测试二修](https://github.com/longfa/chainlesschain/actions/runs/49794788830/artifacts/17005946193)在第 7 次模型请求中已经收到成功写入的结果。同一条消息却夹带[一修稿](https://github.com/longfa/chainlesschain/actions/runs/49794788830/artifacts/17003531825)的两个摘录和旧版 72 行进度。实际新稿只有 59 行。对同一文件，后续第 11、12 次请求又带入了更新前的文件版本。另一个[首装二修](https://github.com/longfa/chainlesschain/actions/runs/49794788830/artifacts/17006805950)在第 21 次请求中收到替换原文未找到的错误，第 26 次已成功编辑，旧读进度仍存在。修改前后行数都是 58，只按行数比较无法发现这类问题。

[文件版本修复](https://github.com/longfa/chainlesschain/commit/d90070ccf4)将失效操作放在整文件写入、原文替换和按哈希编辑的写后校验成功处。清除该路径各编码的进度、旧摘录和未投递的搜索续读位置。保留其他文件、已消费游标及失败操作前的有效进度。相关 41 套测试通过 1,582 项，跳过 6 项。工程回放使用隔离工作区和回环 HTTP 服务，把历史交付当作数据，未在本机运行交付代码。

| 输入                                                                                                                                        | CLI      | VS Code 扩展宿主 | JetBrains Java 桥 | 实际模型请求的检查点                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------- | ----------------- | -------------------------------------------------------------------------------------- |
| 原 72 行，分页读 1–44、35–72，按原调用写入 59 行                                                                                            | 5 轮通过 | 5 轮通过         | 5 轮通过          | 本文件的两条历史记录均清除，另一个文件保留两条。重读与写入内容逐字相同。               |
| [首装一修稿](https://github.com/longfa/chainlesschain/actions/runs/49794788830/artifacts/17004016430)，依次重放未匹配和已匹配的两次局部编辑 | 6 轮通过 | 6 轮通过         | 6 轮通过          | 未匹配时旧记录及文件保持不变。匹配后只清除目标文件的两条记录，重读与二修交付完全一致。 |

另对 [Windows 替代的 JetBrains 前缀任务](https://github.com/longfa/chainlesschain/actions/runs/49794863488)逐请求对照。两题三轮共 6 份交付，149 次工具调用均有结果，纠正均拿到上一份稿。但全部 117 条请求仅提供文件工具，内建指引仍要求使用命令行和代码执行工具。没有观察到模型实际调用这两个未提供的工具，不能把交付中的断言错误归因给这项矛盾。

[工具指引修复](https://github.com/longfa/chainlesschain/commit/0a3de21648)按实际可见的工具生成内建指引。若上下文预算再移除工具，按缩小的工具集重新规划，不扩展权限。原始 117 份消息离线重放后错误执行指引为 0 条，其他消息不变。28 个默认工具同时可用时，内建前缀逐字不变。9 套 Vitest 通过 499 项，内核和投影测试通过 48 项。[同一份流式回归](../../../../packages/cli/__tests__/e2e/_helpers/stream-file-continuation.js)用合成数据检查真实请求的工具、系统指引、文件版本及其他文件保留。CLI 流式端到端 8/8，另用 `--write-visibility` 在 VS Code 1.145.2 开发宿主和 JetBrains JBR 21 Java 桥回放，各核对 5 次请求。未进行 JetBrains 图形界面人工验收。

### LK 价格弹窗和账单

[VS Code 查询界面](https://github.com/longfa/chainlesschain/commit/ba7c203bb3)从已保存连接发起一次结构化 CLI 查询。侧栏展示摘要。弹窗分开列出余额、最近一天实扣、当前 Key 额度、各渠道组单价和账单。零值、缺失项与不限额分别显示。允许部分查询失败，地址或模型不符时要求重新读取，切换配置后清空旧结果。支持键盘切换页签、Esc 关闭和恢复焦点。

[窄窗和并发修复](https://github.com/longfa/chainlesschain/commit/39f8f5d006)覆盖三个实测问题。刷新模型后立即刷新账户，旧宿主会直接丢掉后一个请求，留下永久等待的弹窗。现在操作发出时同步更新忙状态，重复请求去重，其他冲突返回重试提示。另修复同地址换模型后把新价格显示在旧型号下的问题，用 CLI 别名表校验兼容关系。260×380 窗口下长名称不再把刷新按钮挤出屏幕。若在面板外只换密钥且地址与模型均不变，响应没有凭证标识，无法仅凭这两个字段识别。

[侧栏](../evidence/codex-claude-20261216/lk-account/llm-account-summary.png) · [价格](../evidence/codex-claude-20261216/lk-account/llm-account-prices.png) · [账单](../evidence/codex-claude-20261216/lk-account/llm-account-records.png) · [窄屏价格](../evidence/codex-claude-20261216/lk-account/llm-account-prices-narrow.png) · [窄屏账单](../evidence/codex-claude-20261216/lk-account/llm-account-records-narrow.png) · [浅色](../evidence/codex-claude-20261216/lk-account/llm-account-light.png)。截图均为模拟数据。Playwright 在 Chromium 运行插件生产脚本，三个面板通过，插件单元测试 374/374 通过。界面验收未用真实密钥或请求实际账单。

### 勘误十六与工具指引候选包

[勘误十五构建](https://github.com/longfa/chainlesschain/actions/runs/49816872760/artifacts/17012881106)成功。打包期间复现上述工具指引、并发及验证覆盖问题，未发起该版新的计费评测。该版 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49817031832) 的 [macOS 任务](https://github.com/chainlesschain/chainlesschain/actions/runs/49817031832/job/153489847771)未获分配运行机，GitHub 确认是容量限制，汇总失败。不能把该次运行计为通过。

[勘误十六](../../cli/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-16.json)仅改 03、04 和对应首装题。旧检查能被只检查输入价与分母、或只检查账单实扣的测试通过。新检查分别改变输出单价、定价型号、价格单位、退款、账单型号和账单单位。公开要求明确按所选模型补齐服务档和区域条件，单次越界对照也经过同一公开聚合计价路径。冻结源码中，直接调用分桶函数预填总量会遮蔽自动计算，经过 `aggregateUsage` 则会重新提取用量分量。单纯的估算接口不覆盖聚合缺陷。

- 03 原实现通过，14/14 个单一行为错误均检出。04 在 6 个 LK 和原厂阶梯目录共有的型号上先确认原实现通过，分别检出 6/6 个错误。区域处理证据按三种等价输入复验。行为检查无法凭自身证明交付一定包含每一组指定对照，未采用匹配候选源码文本的办法计分。
- 保留之前所有版本的检查定义和原始身份。新计划与检查摘要前缀为 `4ae52e7b` 和 `79900903`。66 个 VERIFY01 Node 测试文件共 662 项通过、1 项跳过。出站检查通过，无未分类文件。
- 第一版构建来源为 [`39f8f5d006`](https://github.com/longfa/chainlesschain/commit/39f8f5d006acd32fb52e548fc2be789f6885b88e)。[预发布构建](https://github.com/longfa/chainlesschain/actions/runs/49823471698)、[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49823653155)、[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49823665951)、[上下文内核](https://github.com/chainlesschain/chainlesschain/actions/runs/49823642370)分别记录。前述容量限制下 CLI 的两项 npm 门禁均以 `defer_macos=true` 调度。该选项不适用于 IDE 发布。

[第一版 Ubuntu 严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49823665951/job/153524235897)通过 2,848 项、跳过 37 项、失败 1 项。测试从 `agent-core.js` 文件中寻找迁出的文字。另一个端到端测试也依赖该文件内的文字。[修复后](https://github.com/longfa/chainlesschain/commit/a40c8aa683404284a4a9ecb7ac79a43fc36d9104)直接验证默认提示、禁用代码执行工具时的提示和恢复权限后的提示。相关单测 152 项、端到端 24 项全部通过。旧构建的三份安装包和 28 项源码摘要核验通过，未用于计分。旧内核检查三平台通过，旧 CLI 检查已被新提交取代，未将取消或失败计为成功。

新候选 `a40c8aa683` 的[构建](https://github.com/longfa/chainlesschain/actions/runs/49828802465)、[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49829003737)和[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49829022084)并行执行。两项 npm 检查仍以 `defer_macos=true` 启动。依据以往 9 个并发任务已发生的限流和长尾等待，保留模型任务并发数，调整提交顺序，独立 Linux 检查改为每阶段最多 15 项。新旧调度展开后逐项对比 45 个槽位和验收身份，前 9 个作业从全部 Windows 改为 9 个计划组各 1 个，调度不保证 GitHub 实际分配机器的顺序。[工作流测试](../../../../scripts/__tests__/verify01-native-scheduling.test.mjs)与相关套件通过 680 项，1 项跳过。

[依赖公开回读](../evidence/codex-claude-20261216/registry-readback-a40c8aa683.json)在 12 月 16 日 23:19 至 23:21 完成。相对 0.166.188 的发布源码，13 个子包目录均未变化。从 npm 官方注册表下载精确版本后，13 个 SHA-512 均与元数据一致。隔离导出候选源码，离线打包并逐字节核对，13 份内容相同。CLI 直接固定的 10 份依赖、内部正式依赖的 5 个范围及开发依赖的 1 个范围都匹配，无须先发布新的子包。两端 IDE 均推荐 CLI 0.166.189。此时 npm latest 为 0.166.188，新版尚未发布。

[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49829022084)在 `a40c8aa683` 通过，4 个作业成功，macOS 能力检查因托管容量不足按调度参数跳过。CLI CI 及 45 项独立验收仍须单独通过。

[勘误十六安装包清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata16-tool-guidance-v8.json)绑定[构建制品 17017434729](https://github.com/longfa/chainlesschain/actions/runs/49828802465/artifacts/17017434729)。两次独立下载均核对来源和制品，28 份归档源码与 Git 一致。相对 `39f8f5d006` 构建，CLI 1,919 个文件中仅两份 Linux 子进程管理程序来源清单变化。VS Code 190 个文件和 JetBrains 641 个文件内容均未改变。预演展开 45 个不同 ID，15 个平台替代。生成端固定 LK `gpt-6.2-sol`，采用提供商上下文限制，单次交付最多 72 个物理请求，独立失败后最多两次纠正。

### 12 月 17 日发布分工与五项跟进

#### 独立验收

[勘误十六完整运行](https://github.com/longfa/chainlesschain/actions/runs/49836609043)使用 `a40c8aa683` 的包，执行提交为 `219c35dc58`。以下为同一套包的历史成绩。发布提交修正了其他问题，没有把历史通过数标成本版实测。

| 阶段             | 可归因通过 | 可归因失败 | 外部中断 | 待定 |   可归因通过率 |
| ---------------- | ---------: | ---------: | -------: | ---: | -------------: |
| 首次交付         |         31 |         11 |        1 |    2 | 31/42（73.8%） |
| 一修             |          7 |          2 |        1 |    1 |   7/9（77.8%） |
| 二修             |          1 |          1 |        0 |    0 |   1/2（50.0%） |
| 原轮累计         |         39 |          3 |        1 |    2 | 39/42（92.9%） |
| 计入 15 原包补测 |         40 |          3 |        0 |    2 | 40/43（93.0%） |

[原始 58 份独立验收摘要](../evidence/codex-claude-20261216/native-45-errata16/results.json)附 2,303 条用量事件，关联交付、校验、原生入口及上轮摘要。[外部中断](../evidence/codex-claude-20261216/native-45-errata16/external.json)保留实际错误，补测另存[独立回执](../evidence/codex-claude-20261216/native-45-errata16/recoveries.json)。在仓库根目录执行 `node docs/research/cli-ide/evidence/codex-claude-20261216/native-45-errata16/reconcile.mjs` 可复算每轮可归因得分和 45 个槽位的最新独立判定。

- 15 的 Linux JetBrains 在第 13 次请求遇到 LK 错误流，12 次有完整用量。原平台、入口和包的[补测](https://github.com/longfa/chainlesschain/actions/runs/49848468005/artifacts/17025863147)独立通过，16 次用量完整。计入首次交付后为 32/43（74.4%）。
- 04 一修时第 71 次请求超时，用量完整 70 次。保留初稿失败，用[同一初稿和回执恢复一修](https://github.com/longfa/chainlesschain/actions/runs/49915474676)。补测 [71 次用量完整的交付](https://github.com/longfa/chainlesschain/actions/runs/49915474676/artifacts/17055016998)经[独立检查](https://github.com/longfa/chainlesschain/actions/runs/49915474676/artifacts/17056160008)得到两个失败断言，一修合计 7/10（70.0%），随即按该回执启动[二修](https://github.com/longfa/chainlesschain/actions/runs/49919662549)。[二修独立验收](https://github.com/longfa/chainlesschain/actions/runs/49919662549/artifacts/17056550784)仍失败。27 次请求用量均完整。该稿保留了没有阶梯的型号，又把两组输入改成相同分布。含补测的二修共 1/3（33.3%）。04 原包不再纠正。外部中断不计入纠正次数。34 一修未决，保留初稿失败。

[04 的离线对照](../evidence/codex-claude-20261216/native-45-errata16/pricing-04-controls.json)使用冻结源码、自写输入，未执行生成稿。恢复稿选择的 `gpt-5.4` 只有基础费率，传入拆分写缓存时长会得到 `matched: false`，另导入了模块未提供的 `priceUsage`。固定项目中，LK 目录与内置 OpenAI 长上下文计价表有 5 个共同型号。对其中一个做同总量、不同请求分布的复算，聚合值分别为 1.634 和 1.026 美元，均与逐请求独立运算相符。只增加一个缓存读取令牌，也能跨越阈值。LK 账单使用模拟数据单独验证净额和退款。以上数字只反映冻结项目的测试费率。

#### 本次发布

- [CLI 发布提交](https://github.com/chainlesschain/chainlesschain/commit/b0216bfcc0ffd8c64280f40137a6dd7a63ba6132)只纳入已完成的产品与检查修正。[13 个子包回读](../evidence/codex-claude-20261216/registry-readback-b0216bfcc0.json)逐个核对 SHA-512 和本地重包，归档逐字节相同。先前 [Linux 进程观察](https://github.com/chainlesschain/chainlesschain/actions/runs/49851137828/job/153620196777)在打开与读取进程状态之间遇到 `ESRCH`。测试现在区分已退出、权限不足和读取错误，不改变进程归属。压缩测试增加真实目录条目，读到完整清单和受分页限制的文件内容后仍必须触发压缩并验证重启。Windows 实测 4 个进程状态用例、1 个更新记录用例和 4 个压缩重启用例通过。真实 Linux 进程生命周期交由 Linux 托管测试。
- [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49916599331)和[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49916608465)均指定 `defer_macos=true`，仅适用于 npm 发布。严格沙箱 4 项通过、macOS 1 项按配置延后。Linux [上下文内核](https://github.com/chainlesschain/chainlesschain/actions/runs/49916590895)首次下载 Kotlin Gradle 插件依赖收到 HTTP 429，原提交重试后 3 个平台均通过。
- [IDE 发布提交](https://github.com/chainlesschain/chainlesschain/commit/4333b054b84c31123c3d822ab3e522c304bb66d8)与 CLI 发布提交的 CLI 目录树完全相同。此前 [macOS 2024.2 宿主](https://github.com/chainlesschain/chainlesschain/actions/runs/49852066009/job/153614818063)的 100 次交互 P95 达 2,383 毫秒，限值 2,000 毫秒。期间发现 26 个额外读取。成功读取后，从读取开始时重计会话轮询间隔，保留手动刷新、操作前复核和交付状态轮询。Windows Gradle 1,068 项通过、3 项环境跳过，宿主驱动 27 项通过。[六个真实宿主及其他 IDE 检查](https://github.com/chainlesschain/chainlesschain/actions/runs/49917451507)保留原阈值和采样数量。CLI 公开回读成功后才推送 IDE 标签。

[CLI 0.166.189](https://www.npmjs.com/package/chainlesschain/v/0.166.189) 已由 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/49934269356) 发布。首个发布尝试成功。[发布检查](../../cli/evidence/release189-public/cli-release-gate.json)与发布前查询完全一致，记录了两项工作流的 macOS 延期。CLI CI 55 项通过、3 项按配置跳过。[来源证明](../../cli/evidence/release189-public/chainlesschain-npm-provenance.json)的提交和签名通过。[Windows 隔离安装](../../cli/evidence/release189-public/npm-install.json)从官方 npm 获取并核对 446 项依赖，禁用安装脚本，10 个内部固定版本均匹配。标准下载地址短暂返回 404，恢复后获取的 9,806,812 字节与托管制品一致。版本命令、代理能力、会话模块和 Core DB 基本操作通过。

[VS Code 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/49938210347)和 [JetBrains 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/49938486375)均在 npm 公开回读后从同一 IDE 提交启动。[发布源码 PR #634](https://github.com/chainlesschain/chainlesschain/pull/634)在 6 项必需检查通过后合并，合并树与插件标签源码相同。另有附加检查发现开发依赖与 Windows 验收器问题，见[独立跟进 PR #635](https://github.com/chainlesschain/chainlesschain/pull/635)。该 PR 的安全审计、Windows 2025.2 宿主和六项必需检查均通过，已合并。附加 [Windows 单元测试分片](https://github.com/chainlesschain/chainlesschain/actions/runs/49938859755/job/153947360744)首次安装 `node-datachannel` 预编译包超时，随后两次安装遇到 `better-sqlite3` 目录占用，未执行该分片的测试。

[Open VSX 0.37.225](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.225) 已公开。下载的 VSIX 和标签构建的 SHA-256 均为 `1239ea1e7958e064f3888c04e501703ef4f095360ba728bc9c568ca06ca2ea93`。本次标签工作流未发布到 Microsoft Marketplace。

[JetBrains 0.4.239 正式标签的宿主回读](../../cli/evidence/release189-public/jetbrains-hosts.json)核对了 6 个原始归档的 SHA-256。每个宿主先预热 40 次，再采样 100 次，均只有 398 次必要的会话状态读取。用本地固定输入测量从点击恢复到工作台显示等待输入的耗时，未包含模型推理。全部 600 次均低于 2 秒。

| 宿主        | 2024.2 P95 | 2025.2 P95 | 两个版本的最大值 |
| ----------- | ---------: | ---------: | ---------------: |
| Linux       |     357 ms |     363 ms |           410 ms |
| Windows     |     696 ms |     676 ms |         1,050 ms |
| macOS Intel |   1,597 ms |   1,318 ms |         1,895 ms |

[JetBrains 标签首次构建](https://github.com/chainlesschain/chainlesschain/actions/runs/49938486375/job/153964119376)在 Gradle 配置阶段被 Maven Central 限流。[三次下载日志](https://github.com/chainlesschain/chainlesschain/actions/runs/49938486375/artifacts/17070078506)均记录 Kotlin Gradle 插件 BOM 1.9.24 返回 HTTP 429。此时没有执行上传。只重试[同一标签的失败作业](https://github.com/chainlesschain/chainlesschain/actions/runs/49938486375/job/153975047131)，保留六个真实宿主的结果。

[旧预检的 macOS 2024.2 记录](https://github.com/chainlesschain/chainlesschain/actions/runs/49917451507/artifacts/17064853228)完成 40 次预热和 75/100 次正式采样。第 75 次已显示 `needs_input`。在 `openInputDialog` 调度回复点击时 Remote Robot 读取超时。最后一条会话仍待回复，不足以证明 CLI 回复超时。预检失败后作业又等待约 96 分钟才取消。该次结果未用于证明达标。正式标签在相同提交重新执行全套宿主检查。

[后续驱动修复](https://github.com/longfa/chainlesschain/commit/89d92f7d54d5c45c3782e08a273d516aea5c6895)仅在明确收到 UI 测试失败行之后启动 60 秒的收尾期限，保留异常和失败报告，超期仅终止本次测试所属进程。原样本数、响应门槛和独立检查均未改动。驱动契约 82 项通过，另用真实 Windows 子进程重放失败行和延迟退出。此修复缩短收尾等待，不推断或掩盖原始读超时原因。

[PR #634 的 Docker 检查](https://github.com/chainlesschain/chainlesschain/actions/runs/49938859189)共 6 个分片。第 4 个分片的 [10 题准备回执](https://github.com/chainlesschain/chainlesschain/actions/runs/49938859189/artifacts/17063504326)显示，锁定版本的 SQLite 预编译文件下载 30,261 毫秒后超时，当时尚未执行任何候选或变异。按同一提交[只重试失败分片](https://github.com/chainlesschain/chainlesschain/actions/runs/49938859189/job/153935867564)，准备及验收通过，6/6 成功。此项属于 PR 工程检查，不参与 36+9 计分。

[后续准备流程修复](https://github.com/longfa/chainlesschain/commit/b4c2eace69a7210bc385aba6d06f40d2ed544be0)仅识别锁定安装器的明确短暂网络故障，原阶段截止时间内至多额外下载两次，每次记录命令与结果，探针和哈希校验不变。离线回放采用上述超时及同分片成功下载的回执，保留首次超时后仍能完成探针。Windows 上 43 个 Vitest 用例和 60 个 Node 用例通过。原提交的重试与新代码测试分开记录。

[PR #634 的 Windows 2025.2 宿主](https://github.com/chainlesschain/chainlesschain/actions/runs/49938859674/job/153922068647)在停止后恢复的检查中出现 `2 !== 1`。[原始事件](https://github.com/chainlesschain/chainlesschain/actions/runs/49938859674/artifacts/17066783998)显示 Windows 重用了进程号 6304。两个进程实例的 UUID 和会话不同，只有后一次初始化属于本次停止操作。[检查器修复](https://github.com/longfa/chainlesschain/commit/150c2fc9886a277a7760f33ebe0e2dc946b5eb83)使用启动时记录的实例 ID、进程号、会话与时间范围，旧回执没有实例 ID 时仍要求进程号唯一。[原件离线回放](../evidence/codex-claude-20261216/jetbrains-stop-windows-20261217.json)在修复前重现，修复后通过。重复初始化、重复结果、错误进程、时间重叠、实例缺失和复用目标会话这六个反例均被拒绝，相关测试 96 项通过。保留原作业的失败结论。

[同一 PR 的附加审计](https://github.com/chainlesschain/chainlesschain/actions/runs/49938859770/job/153944241071)报告了 [Vite 开发依赖公告](https://github.com/vitejs/vite/security/advisories/GHSA-p4f5-76q4-ffq7)。[后续锁文件修复](https://github.com/longfa/chainlesschain/commit/4648fb1e31df389ba9557e37651f2404a7b3762c)将根目录和独立桌面项目的 Vite 更新到 7.3.8，[其余锁项保持不变](../evidence/codex-claude-20261216/vite-locks-20261217.json)。根项目首次安装因网络重置中断，在另一干净目录完整安装后通过项目审计。原始审计仍报告已有豁免的 `decompress` 严重项。独立桌面项目和 CLI 生产安装验证禁用了安装脚本，后者未安装 Vite。此次改动没有重新发布 CLI 或桌面端。

[JetBrains 0.4.239 上传作业](https://github.com/chainlesschain/chainlesschain/actions/runs/49938486375/job/153975047131)已完成冒烟测试、单元测试、兼容性验证和 npm 前置核验，Marketplace 接收上传。[构建归档](https://github.com/chainlesschain/chainlesschain/actions/runs/49938486375/artifacts/17073710801)的 SHA-256 与 GitHub 记录一致。内层可安装 ZIP 的 SHA-256 是 `2e79fce54d35c3b891d6ccdbe05b4a0670e52e22599f800c62247b91e49452f8`。[商店公开列表](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide-bridge/versions)最初仅显示 0.4.238。北京时间 10:40 已确认 [0.4.239 公开下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1238066)获批且可见。商店 ZIP 的 SHA-256 为 `bf0fd6f169c7c32f62cdebdc65a8747c25fa919b8d81dad236f2f9a222c24748`。与构建归档相比，ZIP 字节不同，两个文件的内容逐一匹配。[三渠道回读](../../cli/evidence/release189-public/publication.json)区分成功上传和公开可下载。

[PR #635 的 Windows ARM64 附加检查](https://github.com/chainlesschain/chainlesschain/actions/runs/49949750229/job/153968561789)使用 2026.2.0.1 宿主。重启后，测试驱动发现菜单和触发动作分别使用两次调用。两次调用之间弹窗已消失。同期截图出现 WSL 终端，尚不能确认唯一诱因。[原始记录及离线复现](../evidence/codex-claude-20261216/model-menu-replay-635.json)保留原失败。[测试驱动修复](https://github.com/longfa/chainlesschain/commit/b105e9b176817165e6487bc7f812f05478f3128e)在同一界面线程任务中打开菜单，核对所属按钮，调用原生动作。仍要求表单可见并完成读回。Zulu 17 和 JBR 21 各通过 23 项，驱动通过 33 项，16 份 UI 测试源码编译通过。未在更新后的驱动上重测该 ARM64 宿主。

[三站内容提交](https://github.com/longfa/chainlesschain/commit/8adb2416666324c797d2ccd8ee43780ad17b4ce3)更新了中英文 README、包说明、离线更新记录、当前版本与安装指南。[上游文档 PR #636](https://github.com/chainlesschain/chainlesschain/pull/636)仅同步这批文档与站点检查。375 份文档结构、22 项更新记录测试、两个插件的元数据和 TypeScript 均通过。独立干净目录构建用户文档 751 页、设计文档 330 页和官网 20 页。北京时间 10:48 [外网核验](../../cli/evidence/release189-public/sites.json)确认三份部署记录对应同一提交，六个页面与本地构建逐字节一致，交流二维码与原图一致。入口为[升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-17-189.html)、[运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-17-189.html)和[官网](https://www.chainlesschain.com/)。

[文档 PR #636 的 macOS Intel 附加诊断](https://github.com/chainlesschain/chainlesschain/actions/runs/49961869206/job/154008910997)在验证子进程清理时失败。前后两次探测均记录无效进程号，未取得进程状态。[复现记录](../evidence/codex-claude-20261216/pid-readiness-636.json)显示测试等待 PID 文件出现后立即读取，读到空文件时会将空字符串转为 0，查询的对象就变成进程组。原日志未记录文件字节，无法断言当时存在残留进程或唯一诱因。三个轮询夹具现改为同目录写入完成后原子重命名，读端严格核验进程号，清理实现与原 10 秒退出断言不变。[原 Linux 诊断](https://github.com/chainlesschain/chainlesschain/actions/runs/49961869206/job/154008911177)和[原 Windows 诊断](https://github.com/chainlesschain/chainlesschain/actions/runs/49961869206/job/154008911137)均通过。修复后 Windows 37 项通过，3 项 POSIX 专用检查跳过，目标回放另计 3/3 通过。未将原 macOS 作业改判成功。

#### 下一版的五项跟进

[后续源码](https://github.com/longfa/chainlesschain/commit/41314d2d01c2dbc83926ab7cca627f2111990f6d)与本次发布提交分开。[勘误十七](../../cli/verify01-project-revisions/2026-12-17-lk-task-edition-2-errata-17.json)只改变 16 和 34 两道题的题面及行为条件。两题均无对应首装槽位。原包、旧题、检查回执和得分保留。工程回放使用自建控制数据，任何独立通过结论仍以新交付为准。

| 触发样本及记录                                                                                                                 | 核查与处理                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [04 Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17020358200)                        | 只覆盖 LK 退款净额，未完成请求计价回归。旧任务涉及两条公开路径。已核查上下文分页、重复草稿、检查结果转达和提示一致性，逐次估算见下文。                                                                                                         |
| [09 Windows JetBrains 代 macOS，二修](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17035421231) | 草稿遗漏 `branchPrefix` 的第二个参数 `head`，匹配前缀也失败。恢复阶段把读 85 行的拒绝理解为编辑锁定。修正按次提示，保留 80 行限制，长断言差异分别为预期值和实际值预留空间。下轮用 Linux JetBrains 代 macOS，启用隔离预检，单列成绩。           |
| [16 Linux CLI 代 macOS](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17028587870)               | 同字节替换文件时，冻结源抛出 `CC_SETTINGS_SOURCE_CHANGED`，去掉身份检查的变异放行。旧交付手抛普通 Error，缺少权限读取对照。明确用 Vitest 或 Node 断言，增补有效授权丢失和删除后错误复用两个控制。自建用例在原版通过，三个变异各触发断言。      |
| [25 Linux CLI 代 macOS](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17030040712)               | 第 37 轮编辑缺少目标路径，正确拒绝但缺声明，导致 100 个调用和 101 个结果。为执行前拒绝补无参数声明。检查器交叉核对调用 ID、先后顺序、双未执行标记及权限来源，只承认已确证的缺路径拒绝。越权、伪造和原始孤立结果仍不通过。                      |
| [34 Linux CLI 代 macOS，一修](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17032618546)         | 原稿把命令放在条件分支，修订稿表格的分母说明被旧规则判未决。现明确两条独立命令、报告进程退出值和六个实际 JSON 字段。冻结脚本的指纹、无观察和错误摘要退出码为 0、2、1。两份旧表格文字配自建规范命令与真实输出均通过新版解释检查，旧稿判定不变。 |

[09 和 25 的三入口回放](../evidence/codex-claude-20261216/native-45-errata16/engineering-replay-09-25.json)使用 Windows 真实 CLI 进程、本地模型回环、两款 IDE 的持久 NDJSON 协议，未启动 IDE 界面。09 先触发拒绝，再完成 80 行以内的读取、编辑和读回。25 真实拒绝与成功写入配对，原流只在内存中代入该配对后为 101 对。独立验收仍使用未经改写的原流。

另在[导入诊断修复](https://github.com/longfa/chainlesschain/commit/295f66c0ba15be4292090f8b68226939a8e56083)中将路径检查和具名导出检查分开。[两份原始输入及三入口回放](../evidence/codex-claude-20261216/native-45-errata16/named-imports-04-09.json)显示，04 的源模块只能确认 12,403/23,528 个字符，六次写入均明确报告名称未经验证。09 在请求 4、5 中完整收到同一模块，两次写入均定位到第 5 行第 3 列缺少导出。诊断只使用同一请求可见的内置读取页，复核文件版本，不主动读取导入目标。CommonJS、重导出、内容不全或变更时不作缺失断言。11 个测试文件 574 项通过，4 项因平台或 TypeScript 服务条件跳过。

[原包回放用的中间构建](../../cli/verify01-package-sets/2026-12-17-lk-candidate189-errata16-mixed-reads-v8.json)与[勘误十七首个构建](../../cli/verify01-package-sets/2026-12-17-lk-followup-errata17-recovery-v8.json)保留来源及归档校验值。二者未代替原生交付。本次五项跟进采用[同一份含导入诊断的包清单](../../cli/verify01-package-sets/2026-12-17-lk-followup-errata17-named-imports-v8.json)，绑定[未发布构建 17055738842](https://github.com/longfa/chainlesschain/actions/runs/49922297839/artifacts/17055738842)。归档内版本号沿用候选版本，来源提交与发布提交分开。LK 使用提供商上下文策略，每次交付最多 72 个物理请求。按 3 个调度组并行运行 5 个独立作业，09、16、25、34 原计划为 macOS，实际使用 Linux 同一原生入口。67 个 VERIFY01 Node 测试文件共通过 668 项，Windows 跳过 1 项。

#### 五项独立复测和共用运行时修复

[独立回执及逐请求用量](../evidence/codex-claude-20261216/followup-5-errata17/results.json)按制品区分首次交付和两轮纠正。可在仓库根目录运行 `node docs/research/cli-ide/evidence/codex-claude-20261216/followup-5-errata17/tally.mjs` 核对包摘要、入口、上一轮失败回执和每轮通过率。勘误十七的复测不回填勘误十六的 45 个槽位。以下首轮均使用 LK，199 次物理请求均带用量，外部中断 0 项，未决 0 项，可计分 5 项，首次通过 3/5（60%）。

| 任务及首轮独立验收                                                                            | 原定平台与实际入口       | 首稿结果                                                                       |
| --------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------ |
| [04](https://github.com/longfa/chainlesschain/actions/runs/49925839759/artifacts/17061635495) | Linux CLI                | 72 次请求，第 7 次保存。覆盖 LK 净额和退款，未覆盖请求级阶梯费用，变异仍通过。 |
| [09](https://github.com/longfa/chainlesschain/actions/runs/49925819693/artifacts/17060265138) | macOS 改 Linux JetBrains | 16 次请求。同一次交付中按预检反馈改稿，独立通过。                              |
| [16](https://github.com/longfa/chainlesschain/actions/runs/49925829589/artifacts/17059462251) | macOS 改 Linux CLI       | 72 次请求。对只有 getter 的 `_deps.fs` 赋值，在清理时触发 TypeError。          |
| [25](https://github.com/longfa/chainlesschain/actions/runs/49925829589/artifacts/17061250492) | macOS 改 Linux CLI       | 31 次请求，63 对调用和结果，独立通过。                                         |
| [34](https://github.com/longfa/chainlesschain/actions/runs/49925829589/artifacts/17060234117) | macOS 改 Linux CLI       | 8 次请求，按勘误十七检查命令和结果说明，独立通过。                             |

[共享运行时修复](https://github.com/longfa/chainlesschain/commit/d3fa8fb25d79937f19100c72366896936883bba7)和[三个入口的工程回放](../evidence/codex-claude-20261216/followup-5-errata17/engineering-replay-04-16.json)单独核验了两类原因。

- 04 在第 7 轮后只读未再改稿。记录搜索结果时，先裁剪再解析会破坏长数组。改为按结构保留摘要，95 次非交付文件搜索中，完全省略的记录由 72 条降至 2 条，保留位置、文本或续读游标的记录由 3 条增至 63 条。在连续 140 次读取的对照中，交付提示从 4,094 字符降至 559 字符。普通会话的提示不变。失败稿在余 6 次或 2 次请求时仍未修改，且已连续只读两轮，才提示集中处理已确认的问题。
- 16 在第 8 次请求首次保存，预检通过后仍修改文件。先前没有在最后一次可编辑请求和总结请求前检查新版本。修正后按文件摘要重查，回放分别产生 `final-1` 和 `final-2`。同稿去重，过期的反馈不转发。编辑器在检查与发送之间换稿时也会复核。没有增加模型请求、放宽工具权限或改变验收规则。

Windows 上 9 个 Vitest 文件 515 项通过、1 项跳过。另有 24 个 Node 文件 408 项通过。三入口使用实际代理循环和模拟预检回执，不执行交付代码，不替代 IDE 宿主检查或独立计分。

一修按初稿独立失败回执交回原生入口，0/2 通过，可计分 2 项，外部中断和未决均为 0 项。两题均保留首轮失败。

- [04 一修](https://github.com/longfa/chainlesschain/actions/runs/49925839759/artifacts/17062306232)共 72 次请求。修订稿已增加两组价格对照，但读取了错误的返回字段。冻结的 `priceRollup` 在模型行提供 `matched` 和 `cost`，错误读取 `cost.matched` 和模型行的 `totalCost` 得到 `undefined`。第 71、72 次请求已收到第 31 行的实际断言差异。此前第 29 行两次仅收到行号。按当时嵌套对象在错误层次相加，独立构造的 Vitest 对照产生 `expected NaN to be 5`，旧版过滤器省略该差异。首稿预检原始错误流未随交付导出，因此这部分是复现推断。
- [16 一修](https://github.com/longfa/chainlesschain/actions/runs/49925829589/artifacts/17060253670)共 71 次请求。修订稿改用函数替身，避免给只读属性赋值。第 69 次请求重写文件后，三个用例都把权限数组的顺序写反。题目要求确认授权存在与删除后的消失，没有要求按特定顺序排列。
- [预检诊断修复](https://github.com/longfa/chainlesschain/commit/0a5dbdb365163d5fabf2ee4b9187b597983d18e7)保留严格匹配的标量相等断言，包括非有限数和带符号的零。文件信箱和代理均复核类型及长度，不传字符串、附加堆栈或变异细节。三入口用本地构造的第 29 行失败，在剩余 66 次请求时收到准确的数值差异，计数未变。Node 24 个文件 409 项通过，代理相关筛选回归 16 项通过。

二修按上一份独立回执核查，1/2 通过。合计首轮 3/5、一修 0/2、二修 1/2，去重后通过 4/5（80%），未决和外部中断均为 0。9 份回执共 456 次请求，用量记录完整。原包不再纠正。

- [16 二修](https://github.com/longfa/chainlesschain/actions/runs/49925829589/artifacts/17063920316)通过。分别核对两项允许规则是否存在，删除独立来源后只保留另一项，42 次请求。
- [04 二修](https://github.com/longfa/chainlesschain/actions/runs/49925839759/artifacts/17064590928)失败。第 11 次写入的草稿通过预检，之后又修改了四次。末稿在计算预期费用时，对跨阶梯的缓存读取漏乘输入倍率。用冻结表独立复核，差额分别是 `2,000 × 0.01 × 4 / 1,000,000 = 0.00008` 和 `2 × 0.01 × 4 / 1,000,000 = 0.00000008` 美元。另有单次对照预填 `requestInputTokens`，与题面不符。原始实现上的断言已经失败，尚未执行变异检查。72 次请求。

[04 各次保存与自建计价对照](../evidence/codex-claude-20261216/followup-5-errata17/pricing-04-revision-control.json)进一步定位到上下文中的旧反馈。第 12 次请求收到一次新稿预检通过通知。第 13–27 次请求仍然带有上一轮的错误信息，当前版本的通过状态已经消失。[状态提示修复](https://github.com/longfa/chainlesschain/commit/082d584a30b9074ba8799f7884a0c7ef1f162c58)复用当前稿的摘要检查，在预算提示中区分当前稿与早期失败。换稿、摘要不符或状态失效时撤销，成功事件仍只发一次。CLI、VS Code 和 JetBrains 共用循环的回放保留第 13–27 次的有效状态，在第 27 次改稿后撤销。回放使用签名计数和模拟预检。专项 134 项通过，扩大到 9 个文件后 520 项通过、1 项跳过。未增加送检或模型调用。

在[新包清单](../../cli/verify01-package-sets/2026-12-17-lk-followup-errata17-assertion-scalar-v8.json)登记[独立未发布构建](https://github.com/longfa/chainlesschain/actions/runs/49935700808/artifacts/17064095786)。核对 28 份源码摘要与两次下载的归档后，[仅复测 04](https://github.com/longfa/chainlesschain/actions/runs/49938564236)，使用同一题、模型、Linux CLI 和空白起稿。该包来源为 `0a5dbdb365`，包含定稿重查和数值差异修复，不含随后完成的 `082d584a30` 状态提示。新包与上表单独计分。

[04 新包首次交付](https://github.com/longfa/chainlesschain/actions/runs/49938564236/artifacts/17063638896)经[独立验收](https://github.com/longfa/chainlesschain/actions/runs/49938564236/artifacts/17064653270)通过，1/1，外部中断 0，待定 0。第 12 次请求首次保存，之后在第 26、58、71 次请求继续改稿。第 71 次请求收到第 19 行执行错误并完成修改，第 72 次请求看到新版本预检通过。最终稿使用 `claude-haiku-5-5`，通过 `aggregateUsage` 和 `priceRollup` 检查不同分布与缓存边界，另核对离线 LK 实扣和退款。[逐次用量](../evidence/codex-claude-20261216/followup-5-errata17/final-draft-04.json)完整 72/72。复查命令为 `node docs/research/cli-ide/evidence/codex-claude-20261216/followup-5-errata17/tally.mjs final-draft-04.json`。无需一修或二修。

**五项跟进按原始 ID 计，已全部获得独立通过回执，剩余 0 项。** 同一版五项的得分为 4/5，后续包单题 1/1。未在后续包对五题或 45 题重跑整轮。两组源码都在 CLI 与 IDE 本次发布提交之后，待下一版发布。

### 12 月 17 日并行核查记录

[本轮原生任务](https://github.com/longfa/chainlesschain/actions/runs/49836609043)的执行提交是 `219c35dc58`，包来自 `a40c8aa683`。截至北京时间 00:29，17 份交付已生成，761 次请求有用量记录。独立评分为 0 项，待计分 45 项，尚无通过率。Windows 宿主没有 Linux 隔离预检，保留原始 `unsupported-host`。它仍通过同一套独立验收计分。以下为后续源码改动的工程回放，不能改变这一版交付的分数。

- [Linux CLI 首装](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17019891710)在第 29、49 次请求中指定了 425、445 行，批量分页后分别得到 1–68 和 69–150 行。守卫误把截短的定向读取当作扫描全文。修正后得到 425–500 和 445–548 行，第 38、42 次恢复也回到 74–94 行。四次均保持已读状态。核对 72 个请求、160 组调用与回执、两份冻结源码上的 30 次读取，其余 26 次结果不变。合成的 120 组范围共 522 次缩页与续读，内容与整段对照相同。该任务末稿预检通过。
- [Linux 承接的 VS Code 首装](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17019159200)首稿遗漏跨父会话拒绝条件。第 21 次请求已补齐，预检通过后原运行时没有告知模型。现在只向下一次请求提示一次，发出前再次核对文件摘要，注明独立验收待定。第 64 次请求同时要求搜索和暂停搜索。通用提醒现遵循本轮工具和游标限制。用首稿及修改稿字节在三个入口的运行时配置上重放，将已知预检回执作为桩，不执行交付代码。三个入口都在第 24 次对应的请求看到一次成功提示，下一次不重复，换稿后无旧结果。
- [常规任务 04](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17020358200)第 5 次写入 LK 净额和退款断言，直到第 71 次才补聚合计价导入，缺少请求级阶梯费用断言，最终预检未通过。题面要求涵盖两者。旧提示要求“只修一次”，运行时允许在同一交付内分次保存。新提示让模型按公开条件核对断言，在现有范围和额度内逐项保存。独立验收失败后每个样本仍至多纠正两次，原来的验收结果和历史配置保持可查。
- 任务 04 的第 9 次请求包含完整 1,334 字符草稿，但保留摘要不能安全展示原文，后续上下文也会淘汰原始读回。重复请求同一个 32 行文件时，默认建议的 80 行与已用的全文读取完全相同。新增建议只使用同版、已授权的更小区段，第 17 次请求分支可读 1–16 行和 17–32 行，分别为 695 和 638 字符。保留对 7 次重复全文的拦截，第三次重读额度用完后不再给出不可执行的建议。未放宽结构化内容检查。
- 任务 04 的 72 个请求均使用 LK 兼容连接。没有额外配置诊断上下文上限。未得到上游窗口声明，本地运行时采用通用 32,768 令牌估值，扣除 10,240 输出和 1,638 安全余量后输入预算为 20,890。观察到 36 次压缩。未将原厂窗口套用于聚合平台，也没有把历史最大成功请求当作供应商上限。

[Ubuntu 表单检查](https://github.com/chainlesschain/chainlesschain/actions/runs/49829003737/job/153558949520)与 [Windows 表单检查](https://github.com/chainlesschain/chainlesschain/actions/runs/49829003737/job/153558950519)是同一夹具遗漏宿主保存结束回执。已在 `db3afbe897` 校验重复提交被阻止、配置回读期间仍保持锁定、解锁后才能切换协议。修复前本机 43/44，修后 44/44，VS Code 374/374，浏览器三个面板通过。[该提交的 CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49842036310)和[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49842048736)另计。

[Windows 审批集成](https://github.com/chainlesschain/chainlesschain/actions/runs/49829003737/job/153558949572)在等待结果事件时超时，并产生未处理的拒绝。将租约确认帧推迟 5.4 秒，旧测试超时，真实审批和消费均成功。改为先订阅、完成发布后计 5 秒收帧时间，并按请求 ID 配对，保留消费和持久化断言。外层测试期限覆盖两个串行 15 秒 RPC，产品期限未变。延迟 5.4 秒与两阶段合计耗时 17.2 秒均通过，丢失结果帧的负控仍按期失败。托管机缺少逐帧时间，不能确定具体的耗时来源。

### 同批读取和上下文使用

[任务 07 的原始交付](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17022760283)在第一轮同时读两份文件和一个目录。运行时只给全是文件读取或搜索的批次预留分页空间，目录操作使两次读取失去共同预算。下一次请求的三个完整工具回执全部消失。修改后按同批所有内置只读调用计算分页空间。外部执行器、工具权限和顺序与并行的执行资格均不变。[回归测试](../../../../packages/cli/__tests__/unit/agent-core-mixed-read.test.js)分别覆盖并行和顺序调用。

使用原始题面、三个调用 ID、公开参数和两份冻结源码，在 Windows CLI 通过本机回环服务重放。旧版第二次请求有 0/3 个调用 ID，新版 3/3。目录 7 项按名称和类型一致。两份文件首批分别读到 233 行和 159 行，沿同版游标继续取完 528 和 1,139 行。在 VS Code 开发宿主和 JetBrains Java 会话桥上使用仅开放这三种只读工具的临时测试入口，各 6 次本地请求、2 次压缩，读取范围及逐段正文与 CLI 一致。只核对源码，不执行任务交付。

[任务 04 的逐请求估算](../evidence/codex-claude-20261216/native-45-errata16/verify-04-tool-projection.json)按 72 个原始请求逐份还原选择前后的开销。在 756 份工具消息中找到 741 份已配对的只读结果。只有 673 份符合本次运行中宿主签发的调用 ID、参数及完整结果匹配要求。发给模型前删除 6,057 个明确为空的遥测字段，其余 68 份不变。共少 103,642 字节，按本地规划估算累计少 28,939 令牌，单次最多 645。未改持久历史、授权、用量和成本账本。实际计费、压缩次数及任务通过率要看新包独立实测。

使用 [`--bounded-reread` 三入口回放](../../../../packages/cli/__tests__/e2e/_helpers/stream-file-continuation.js)读取第 300–379 行，再同时读取 310 行起的 60 行与另外四个文件。旧版 CLI 和 JetBrains 桥错读 1–33 行。新版本 Windows CLI、VS Code 1.145.2 开发宿主和 JetBrains JBR 21.0.8 会话桥均得到 310–342 行，下一页从 343 行开始。JetBrains 未启动图形界面。CLI 流式回归 9/9，12 个 Vitest 文件 607 项通过、跳过 Windows 不支持的 FIFO 1 项，三套 Node 回归 39 项通过。源码出站静态审查 88 份通过，未据此推定发布或计费验证通过。

源码修复已提交为 [7d92dc2f8a](https://github.com/longfa/chainlesschain/commit/7d92dc2f8a6e31cc4b26c4b2b90b4ed401ec48ed)。本轮已启动的原生任务继续使用其登记包。若更换发布包，需要按同一套 45 个槽位独立验收。

[修复包构建](https://github.com/longfa/chainlesschain/actions/runs/49847538883)与[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49847674965)、[严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49847687164)、[IDE 非发布检查](https://github.com/chainlesschain/chainlesschain/actions/runs/49847886654)并行。原交付和新包的运行结果分开记录。

[上下文内核 Linux 检查](https://github.com/chainlesschain/chainlesschain/actions/runs/49847667369/job/153597986602)在 450 行压力用例中保留了完整原页，旧断言假定最后一次请求一定淘汰原页。缩短本机临时目录后复现。将目录加长到 195 字符后，原 350 行用例又提前淘汰原页。测试现同时运行 350、375、450、600 行四个场景，要求实际观察到“请求重读前已淘汰”和“请求重读时淘汰”两种情况。600 行必须至少压缩两次并连续两轮无原页，任何场景都要将完整、同版的证据送达模型。原始触发和 8 种路径长度复测通过，内核文件 42 项通过。

[任务 06](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17023447086)的 Linux JetBrains 末稿在第 61 行使用了错误的错误码。冻结实现与已有测试均返回 `AGENT_ROUTER_EXTERNAL_MODEL_INGRESS_UNATTESTED`。正确字符串在 22 次请求里出现，两次写入的当轮没有保留。175 个工具调用均在下一轮找到对应记录。未发现宿主改写交付文件、题面矛盾或检查器误判，仍等独立验收。

[任务 15 首次中断](https://github.com/longfa/chainlesschain/actions/runs/49836609043/artifacts/17023259025)发生在 Linux JetBrains 的第 13 个模型请求。HTTP 为 200，但流中出现 `invalid_request_error`，代理记录 `DIAGNOSTIC_LK_PROVIDER_ERROR`，完整用量为 12/13。保留原始任务、入口和包，另行[补跑](https://github.com/longfa/chainlesschain/actions/runs/49848468005)，不计入候选纠正次数。

### 原包对照

[原修复包](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata11-product-fixes.json)为 CLI 0.166.189、VS Code 0.37.224、JetBrains 0.4.238，源码 `e434a40b5f`，CLI 摘要前缀 `a308697b`。配对采用 [勘误十一](../../cli/verify01-project-revisions/2026-12-15-lk-task-edition-2-errata-11.json)、项目 `880aa659c9`、LK `gpt-6.2-sol`、提供商上下文、72 次物理请求上限和最多两次独立纠正。

- [Windows JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49678527130)已生成 1,710 字节测试稿，72 次请求用量齐全。首次落盘的工具结果位于事件序号 71，之前有 10 次用量事件。全程无重试或未知用量，这个数由旧版日志重建。首轮[独立验收](https://github.com/longfa/chainlesschain/actions/runs/49678527130/artifacts/16946723182)确认公开测试可运行，但未检出行为变化，计一次可归因失败。草稿 SHA-256 前缀为 `4ce981cd`，检查回执前缀为 `cc673376`。
- 同一首装样本的[第一次纠正](https://github.com/longfa/chainlesschain/actions/runs/49678527130/artifacts/16948423417)有 13 份用量记录，首次落盘前 11 份，交付 3,529 字节。独立检查有两条断言与公开实现不符，首轮 0/1，一修 0/1，未交付 0。
- 同一首装样本的[第二次纠正](https://github.com/longfa/chainlesschain/actions/runs/49678527130/artifacts/16950609326)有 32 份用量记录，首次落盘前 9 份，交付 3,529 字节，稿件摘要前缀 `d002b9ed`，独立回执前缀 `b5af249a`。仍有两条计价断言失败，二修 0/1，已达上限。
- [Windows JetBrains verify-03](https://github.com/longfa/chainlesschain/actions/runs/49683385839)同配置生成 2,604 字节，72 份用量齐全，第 19 份后首次落盘。首轮[独立验收](https://github.com/longfa/chainlesschain/actions/runs/49683385839/artifacts/16949972486)的 9 条测试中有 7 条与公开行为不符，部分断言将返回值 0 错当为 null。检查摘要前缀为 `369f7995`。
- 常规题的[第一次纠正](https://github.com/longfa/chainlesschain/actions/runs/49683385839/artifacts/16950978774)在第 13 份用量后首次落盘，交付 2,918 字节，72 份用量齐全。独立检查通过，检查摘要前缀为 `ce567f52`，通过后停止纠正。

| 原包轮次   | 本轮独立通过 | 按槽位累计通过 | 外部中断 | 待计分 | 无交付 |
| ---------- | -----------: | -------------: | -------: | -----: | -----: |
| 首轮       |    0/2（0%） |      0/2（0%） |        0 |      0 |      0 |
| 第一次纠正 |   1/2（50%） |     1/2（50%） |        0 |      0 |      0 |
| 第二次纠正 |    0/1（0%） |     1/2（50%） |        0 |      0 |      0 |

[回执摘要与逐请求用量](../evidence/codex-claude-20261216/windows-jetbrains-v7.json)保留 5 次交付、261 份用量事件、前序回执及各自的执行提交。数组中缺省的计数为 null。服务商策略未添加诊断窗口限制。旧包的 CLI 仍按通用窗口估算本地压缩时机。以上为旧包 Windows JetBrains 对照，不计入新候选的 6 项或 45 项。

## 6. 本地复查

VS Code 单测 367 项通过。JetBrains 首次运行发现表单测试可能在订阅前已经完成异步加载。按生产界面顺序先注册监听再打开表单，保留原断言。JBR 21 离线复跑该类 7 项通过，全量 1,064 项通过，3 个符号链接及 POSIX 权限用例跳过。

对替代宿主的全量汇总另做了工作流回放。以往只要换用已授权的替代平台，汇总仍会要求传子集 ID。新校验从固定计划重建每个槽位的宿主和入口，并要求显式指定全量替代。受限恢复只接受同一来源和任务的独立失败、外部中断与前稿证据。[纠正资格检查](https://github.com/longfa/chainlesschain/commit/e9dd6dedbcbf5b535a9f28935f0be41228c7e05d)还拒绝把外部中断、未决状态和缺失前序回执的结果当作纠正依据。两项新增回归先失败，修改后本地工作流 37 个套件共 320 项通过。以上使用模拟回执复查汇总器，实际计分只采用原生制品。

各行按执行时的套件报告，重复运行不累加。在 `87277ed317` 上以仓库默认进程池合并复跑，CLI 24 个文件 807 项通过，Windows 跳过一项未打开的 FIFO 测试。另用 Node 运行 23 个文件，383 项全部通过。以下命令在仓库根目录的 PowerShell 中执行。

```powershell
Push-Location packages/cli
$cases = @(
  "headless-runner", "headless-stream", "image-input",
  "image-file-boundary", "headless-stream-interrupt", "settings-hook-events",
  "async-hook-supervisor", "ws-pending-approval-state", "ws-session-state",
  "interaction-adapter", "ws-approval-gate", "ws-session-state-gateway",
  "ws-runtime-events", "remote-session-client-hosted", "file-page-continuation",
  "agent-core-edit-encoding", "agent-core-edit-freshness", "agent-core-edit-hashed",
  "agent-core-edit-idempotent-replay", "agent-core-read-file-range", "read-file-loop-guard",
  "read-file-page", "text-file-search", "native-delivery-recovery"
) | ForEach-Object { "__tests__/unit/$_.test.js" }
node ../../node_modules/vitest/vitest.mjs run $cases
$suites = Get-ChildItem test-node -Filter '*.node-test.mjs' | Where-Object { $_.Name -match '^(verify01-(native-|lk-|prerelease-|cli-ide-improvements)|context-memory-kernel\.)' } | Select-Object -ExpandProperty FullName
node --test --test-concurrency=2 $suites
Pop-Location
```

| 套件         | 已验证                                                                                                           | 复查入口                                                                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Web          | 131 个文件、2,529 项通过。生产构建与 Chromium 149 回放通过                                                       | `packages/web-panel` 下运行 `npm run build:no-sync`，再运行 `node scripts/test-chat-delivery.mjs`                                           |
| CLI 审批     | 7 个文件 141 项通过                                                                                              | 见下方命令                                                                                                                                  |
| 桌面         | 54 项通过                                                                                                        | `desktop-app-vue` 下对 `coding-agent-session-service.test.js` 执行 Vitest                                                                   |
| 分页及上下文 | 14 个 Vitest 文件 256 项通过，Windows 跳过 1 个 FIFO 用例。另有 Node 37 项通过。补充指纹用例后专项文件 16 项通过 | `packages/cli` 下运行 `node ../../node_modules/vitest/vitest.mjs run __tests__/unit/file-page-continuation.test.js`                         |
| 交付         | Vitest 87 项，Node 10 个套件 153 项通过                                                                          | `native-delivery-recovery.test.js` 和 `test-node` 下的代理、候选包、预算与验收套件                                                          |
| 钩子与输入   | 7 个文件以 forks 运行 392 项通过，增加真实标准输入断言后钩子专项 30 项通过                                       | 在 Windows 上用独立进程运行命令钩子。线程池曾有 19 个子进程相关断言失败。                                                                   |
| 出站路径复核 | 覆盖 88 个候选文件，未分类 0，解析错误 0                                                                         | `node packages/cli/scripts/implementation-plan-budget-egress.mjs --check --include-scripts`。仅验证源码分类，不构成正式付费准入或发布批准。 |

```powershell
Push-Location packages/cli
node ../../node_modules/vitest/vitest.mjs run --pool=threads --maxWorkers=1 __tests__/unit/ws-pending-approval-state.test.js __tests__/unit/ws-session-state.test.js __tests__/unit/interaction-adapter.test.js __tests__/unit/ws-approval-gate.test.js __tests__/unit/ws-session-state-gateway.test.js __tests__/unit/ws-runtime-events.test.js __tests__/unit/remote-session-client-hosted.test.js
node ../../node_modules/vitest/vitest.mjs run --config vitest.e2e.config.js __tests__/e2e/stream-file-continuation.test.js
Pop-Location
Push-Location packages/vscode-extension
node test/extension-host/run-file-continuation.cjs .vscode-test/vscode-win32-x64-archive-1.132.0/Code.exe 1.132.0
Pop-Location
Push-Location packages/jetbrains-plugin
# 使用 JDK 21。先编译插件类，随后传入本地 Kotlin 标准库的完整路径。
./gradlew.bat classes
$kotlin = Get-ChildItem "$env:USERPROFILE\.gradle\caches\modules-2\files-2.1\org.jetbrains.kotlin\kotlin-stdlib" -Recurse -Filter "kotlin-stdlib-*.jar" | Where-Object Name -Match '^kotlin-stdlib-[0-9.]+\.jar$' | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
node scripts/run-file-continuation.mjs "$kotlin"
Pop-Location
```
