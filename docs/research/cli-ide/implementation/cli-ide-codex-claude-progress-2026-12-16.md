# Web 消息与审批、大文件续读和原生交付验收（2026-12-16）

[实施计划](../plans/cli-ide-codex-claude-gap-review-2026-12-16.md) · [原始复现 A–D](../evidence/codex-claude-20261216/README.md) · [勘误十一历史结果](../../cli/evidence/verify01-task-edition-2-errata-11-20261215/reconciliation.md)

研究基线为 `8b2a8e8ff1`。实施期间主线合入 `4fc3a3a937` 的大批量读取修复。以下工程回放使用本机 Windows、Node 22.20.0 及工作区源码。原生计分只采用已绑定独立验收回执的结果，和本地回放分开列示。

[拒收、恢复和授权范围补测](https://github.com/longfa/chainlesschain/commit/87277ed3176fa538f4fbfbb4007c3def3b1546be)覆盖了重连、错误和授权持久化失败。Web 与会话协议首批修复见 [`d1f6ddd481`](https://github.com/longfa/chainlesschain/commit/d1f6ddd48172eec7b0ef3e777da27aafb23d2fcd)。CLI 和双 IDE 回放、分页、提示词钩子、评测策略见 [`c6ca9f2543`](https://github.com/longfa/chainlesschain/commit/c6ca9f2543626f7abfa337534ec609aade5398dd)。[旧配对的构建](https://github.com/longfa/chainlesschain/actions/runs/49685439368)沿用已上架的 IDE 版号。确认新版配对后已取消该排队构建，未用它计分。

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

**发布条件为同一组候选包的 45 个槽位全部独立通过。** 先核对 6 个定向样本，再对 36 个常规任务和 9 个首次安装任务做完整验收。允许按前一份独立失败回执在相同入口纠正至多两次，通过即停。分轮计分只采用可归因结果。外部中断保留失败阶段、原始回执及补测身份，不消耗纠正次数。即使已计分样本的通过率为 100%，只要仍有未通过的槽位，仍不能发布。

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

[macOS CLI 首轮](https://github.com/longfa/chainlesschain/actions/runs/49705543018/artifacts/16957613229)交付 5,155 字节，首次落盘前 7 次请求，31/31 份用量齐全。候选的向前分页循环报告重复游标，独立验收失败。

[macOS JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49705549844/job/153113569159)在 `host_preparation` 阶段中断。[交付记录](https://github.com/longfa/chainlesschain/actions/runs/49705549844/artifacts/16960191066)的 `prepare.log` 显示 `:compileUiTestJava` 下载 JUnit 5.10.2 与 Gson 2.10.1 时无法解析 `repo.maven.apache.org`，报 `nodename nor servname provided, or not known`。模型请求 0，原始占位文件未变，不计分，不消耗纠正。固定同一执行提交和包清单，[在 Intel Mac 原生 JetBrains 上重新执行相同 ID](https://github.com/longfa/chainlesschain/actions/runs/49712391836)。

工程回放另发现加载错误未附带文件名。用常规题的一修回执重建反馈即可复现。Vitest 仅提供文件名和错误，没有堆栈，旧策略忽略了文件名。新策略 `public-failure-callsites-v3` 只接受已登记候选文件，保留回执原有行列，不猜测位置。3 项新增测试修前失败，修后相关套件 43 项通过。用两份一修回执回放，常规题加载异常恢复了文件名，首装原有位置和断言不变。本轮仍按原清单的 v2 反馈计分，后续批次须另行显式选用 v3。

### 混合查找和重读的工程回放

使用 Windows 二修[首装交付](https://github.com/longfa/chainlesschain/actions/runs/49695480528/artifacts/16957544322)与[常规交付](https://github.com/longfa/chainlesschain/actions/runs/49695480528/artifacts/16958452898)中的 `model-stream.ndjson` 和实际派发的 `broker/request-*.effective.json` 逐项比对。98 次请求全部含有对应的原始纠正提示。按首批五个工具结果的 ID 核对下一请求，首装 4 次查找与 1 次读取仅保留 0/5，常规题 2 次查找与 3 次读取直接保留 3/5。另有 10 次请求引用了已经不可见的文件正文，分别是首装的第 7–11 次和常规题的第 29、30、32–34 次。无法据此断定所有断言错误均由上下文造成。

[修复提交 `41a1013656`](https://github.com/longfa/chainlesschain/commit/41a1013656b19c4fe5a583c29f5f0190a06eece0)让同批内置读取和文件搜索共享已有上下文预算。按包含路径与转义的实际字节分页，超大单条命中保留原偏移并提示单独检索。只有已经获准的重读才携带当前页正文，避免下一次压缩移除原页后留下空引用。未扩大读取权限。目录查找仍使用原有的目录结果规则。

- [真实循环回归](../../../../packages/cli/test-node/context-memory-kernel.node-test.mjs)使用两种五调用组合，以及 350 行和 450 行压力输入，修复前 4 项均失败。修复后四项及纯读取对照 5/5 通过。
- [共用入口回放](../../../../packages/cli/__tests__/e2e/_helpers/stream-file-continuation.js)修前 CLI 临时和持久会话的第二个请求均为 0/5。修后两种会话、VS Code 1.132.0 和 JetBrains Java 会话桥均完整收到 5 条，逐一核对 ID、顺序、正文和游标。两个 IDE 回放各有 18 次任务请求，9 次压缩，均从第 3 行续读成功并拒绝覆盖 UTF-16LE 文件。工程回放使用本地模型夹具，不抵扣独立失败。
- 本机 Vitest 28 个文件 1,047 项通过、2 项跳过。Node 23 个文件 393 项通过。源码出站复核 88 项通过。新代码单独[构建候选包](https://github.com/longfa/chainlesschain/actions/runs/49710646383)并重新计分。该提交的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49710759218) 和 [严格沙箱](https://github.com/chainlesschain/chainlesschain/actions/runs/49710767022)均指定完整平台，旧提交检查不计入此版本。严格沙箱 6/6 通过，[Context Memory Kernel CI](https://github.com/chainlesschain/chainlesschain/actions/runs/49710721360) 三平台通过。

### 分页题勘误十二

[修订登记](../../cli/verify01-project-revisions/2026-12-16-lk-task-edition-2-errata-12.json)保留冻结项目 `880aa659c923` 和原独立检查条件。比对 45 项，仅 `verify-07` 和 `first-run-darwin-cli` 的题面发生改变。用内存构造 7 条历史和 5 条增量，页长 3。误把方向名 `before` 用作参数，最新页 4、5、6 重复返回。正确传入 `cursor` 后依次得到 1、2、3 和 0。使用 `after` 查询增量得到 7、8、9 和 10、11。增量末页的 `hasMore` 为 false，同时保留可用于后续同步的游标。勘误明确区分两个参数和停止条件。勘误十一的验收与分数继续按原版本回读。[修订提交](https://github.com/longfa/chainlesschain/commit/d2a8fa61c3)的本地验收工作流 37 个套件 323 项通过。新计划摘要前缀 `549915a0`，独立行为检查摘要前缀仍为 `df2488c9`。

### 混合分页修复后的验收批次

[候选清单](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata12-mixed-pages-v8.json)绑定 [Actions 制品 16959219094](https://github.com/longfa/chainlesschain/actions/runs/49710646383/artifacts/16959219094)，源码 `41a1013656`，CLI SHA-256 前缀 `6dfcdb9e`。按文件校验 24 个 CLI 源码摘要。与 `869c029ded` 的产品对比中，JS 变化仅限 CLI 的 `agent-core.js`、`text-file-search.js` 和搜索工作线程。Linux ARM64 辅助进程重建后镜像摘要不同，源摘要前缀同为 `e920e24b`。VS Code 与 JetBrains 解包内容无差异。发布需要另核对正式构建和下载结果。

使用勘误十二、显式 v3 公开失败反馈、同一 LK 模型和请求额度，所有样本重新独立作答。旧批次成绩不带入。新增 Maven DNS 归因要求依赖下载错误、进程退出及清理记录、空模型流与零请求证据齐全，原日志摘要前缀 `6cfb9c2c`。缺少证据时保留未决。模拟和回放 52 项通过。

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
