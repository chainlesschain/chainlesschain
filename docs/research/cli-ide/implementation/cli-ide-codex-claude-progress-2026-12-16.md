# Web 消息与审批、大文件续读和原生交付验收（2026-12-16）

[实施计划](../plans/cli-ide-codex-claude-gap-review-2026-12-16.md) · [原始复现 A–D](../evidence/codex-claude-20261216/README.md) · [勘误十一历史结果](../../cli/evidence/verify01-task-edition-2-errata-11-20261215/reconciliation.md)

研究基线为 `8b2a8e8ff1`。实施期间主线合入 `4fc3a3a937` 的大批量读取修复。以下工程回放使用本机 Windows、Node 22.20.0 及工作区源码。原生计分只采用已绑定独立验收回执的结果，和本地回放分开列示。

Web 与会话协议首批修复见 [`d1f6ddd481`](https://github.com/longfa/chainlesschain/commit/d1f6ddd48172eec7b0ef3e777da27aafb23d2fcd)。CLI 和双 IDE 回放、分页、提示词钩子、评测策略见 [`c6ca9f2543`](https://github.com/longfa/chainlesschain/commit/c6ca9f2543626f7abfa337534ec609aade5398dd)。[候选构建](https://github.com/longfa/chainlesschain/actions/runs/49685439368)用于诊断，不发布到 npm 或扩展市场。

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

## 5. 原生验收

[原修复包](../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata11-product-fixes.json)为 CLI 0.166.189、VS Code 0.37.224、JetBrains 0.4.238，源码 `e434a40b5f`，CLI 摘要前缀 `a308697b`。配对采用 [勘误十一](../../cli/verify01-project-revisions/2026-12-15-lk-task-edition-2-errata-11.json)、项目 `880aa659c9`、LK `gpt-6.2-sol`、提供商上下文、72 次物理请求上限和最多两次独立纠正。

- [Windows JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/49678527130)已生成 1,710 字节测试稿，72 次请求用量齐全。首轮[独立验收](https://github.com/longfa/chainlesschain/actions/runs/49678527130/artifacts/16946723182)确认公开测试可运行，但未检出行为变化，计一次可归因失败。草稿 SHA-256 前缀为 `4ce981cd`，检查回执前缀为 `cc673376`。
- [Windows JetBrains verify-03](https://github.com/longfa/chainlesschain/actions/runs/49683385839)按同一配置独立重放。

## 6. 本地复查

各行按执行时的套件报告，重复运行不累加。定位命令在仓库根目录的 PowerShell 执行。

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
