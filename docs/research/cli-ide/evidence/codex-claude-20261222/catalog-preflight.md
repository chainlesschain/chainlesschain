# 模型目录与保存后导入检查（2026-12-22）

对应[差距复核中的 B 与 F](../../plans/cli-ide-codex-claude-gap-review-2026-12-22.md)。基于 `f5541671d8` 的本地工作树验证，Windows、Node.js 22.20.0。没有发布包、调用付费模型或运行 VERIFY01 活动。

## B · 正式发布、说明页与模型规格分别核对

[旧夹具](../../../../../packages/cli/__tests__/fixtures/model-catalog-review-2026-12-20.json)保留。原检查器对 `**2.1.353**` 报无法识别。修复后兼容粗体、二级标题和 MDX。工作流以两个官方 GitHub 仓库的稳定发布 JSON 识别版本，另外取 Claude Markdown 交叉核对，留存时间、来源和原始字节摘要。错误仓库、预发布及不可识别的输入仍会失败。使用[新夹具](../../../../../packages/cli/__tests__/fixtures/model-catalog-review-2026-12-22.json)在本地复算通过，未自动切换模型。

以下是本次完整快照的本地读入记录，时间均为 2026-12-21 UTC。

| 来源                                                                                    | 时间         |    字节 | 观测版本 | SHA-256                                                            |
| --------------------------------------------------------------------------------------- | ------------ | ------: | -------- | ------------------------------------------------------------------ |
| [Codex 发布](https://api.github.com/repos/openai/codex/releases/latest)                 | 23:59:55.727 |  345285 | 0.179.0  | `37d0d19422350dc6eb3993912c57c95a7f5b62e160b2b11fd9550c7d83dc7b45` |
| [Claude Code 发布](https://api.github.com/repos/anthropics/claude-code/releases/latest) | 23:59:55.728 |   45027 | 2.1.354  | `315fbe22aaa7858e162646b53532d4bc2adb5b027a5dda73f2ed3a498483fc66` |
| [Claude Code 说明页](https://code.claude.com/docs/en/changelog.md)                      | 23:59:55.733 | 1731730 | 2.1.353  | `e0a8e3b8cd8630f891609270c95b843722ad1e3c996f36be43cd2f5d1ae45d22` |

**实际告警仍在。** 带三个上游输入和 `--fail-on-drift` 的检查返回 2，`sourcesDisagree=true`、`reviewRequired=true`、`automaticEnablement=false`。说明页版本与正式版不一致，检查器已准确报告。普通本地契约检查返回 0。未调度远程 CI。

依据 [Anthropic 规格](https://platform.claude.com/docs/en/models/overview)和[标准计费与缓存](https://platform.claude.com/docs/en/about-claude/pricing)，官方端点的 `claude-opus-5-6` 与 `claude-sonnet-5-6` 从 200000 的推定窗口、未知输出上限和未知单价，变为 1000000 窗口、128000 标称输出。默认请求上限仍为 8192，保留 5.5 与显式设置。单价算术对照分别为 24、12 美元，缓存读倍率 0.05，5 分钟与 1 小时写入倍率 1.25 和 2。未证实快速模式、账户权限或实际扣费。测试还覆盖自定义端点、未知后缀、覆盖价格和缓存证据不全。

## F · 导入检查与草稿有效期

原样例 `lib.mjs` 仅导出 `start`，草稿导入 `create`，旧静态预检没有问题记录。新检查由已开启的保存后预检触发。只检查授权范围内、显式相对路径的本地 ESM 命名导入。依赖通过现有 `read_file` 的工具和路径准入，在内部读取并解析，不运行模块。最多检查 64 条引用、8 个模块，每个模块最多 512 KiB。检查覆盖记录绑定草稿和模块的内容摘要。依赖变化时丢弃旧导出提示，保留原有独立语法检查。

- [模块用例](../../../../../packages/cli/__tests__/unit/candidate-module-exports.test.js)中错误导入得到 `missing-named-export`、相对路径和行号，合法别名未误报。直接对仓库的 JSONL 会话存储检查，`startSession` 可见，`createSession`、`deleteSession` 缺失。模块正文及无关标识符不会进入模型提示。
- 禁用读取、沙箱拒绝、超限、复杂转导出、生成文件、动态导入、CJS 等记录为跳过。直接调用 `inspectNativeCandidate` 时若没有传入获准的 `checkExports`，只进行草稿内的静态检查，`importCoverage` 显示 `read-unavailable`。可通过 `CC_SAVED_TEST_EXPORTS=0` 单独关闭导出检查。
- [三个入口重放](../../../../../packages/cli/__tests__/unit/native-delivery-recovery.test.js)使用 CLI 的 `runAgentHeadless` 与 VS Code、JetBrains 的 `runAgentHeadlessStream`、真实保存及 v8 预算流程，供应商响应由测试替代。错误草稿触发一次缺失导出警告，动态导入记录为跳过。保存合法版本后下一次请求不再携带该警告。两个 IDE 分别测试消息映射及非法路径过滤。没有启动真实 GUI 或从商店安装扩展。
- [历史独立结果](../codex-claude-20261220/subset-review.md)保持不变。勘误 25 的 `verify-08` 首稿 0/1，一修累计 1/1。此次仅做工程重放。另跑 `verify-28` 的真实表单提交对照，覆盖空值、未选择和显式选择，未把题目或答案写入生产提示。

## 本地回归

从仓库根目录运行。以下数字分组统计，其他重复运行的用例未叠加。

```powershell
node packages/cli/scripts/review-model-catalog.mjs
node --test packages/cli/test-node/model-catalog-review-evidence.node-test.mjs
npm.cmd --prefix packages/cli run test -- __tests__/unit/model-terra-contract.test.js __tests__/unit/model-catalog-review.test.js __tests__/unit/usage-pricing-context.test.js __tests__/unit/model-capabilities.test.js __tests__/unit/llm-pricing.test.js __tests__/unit/agent-core-openai-responses.test.js __tests__/unit/llm-connection-probe.test.js __tests__/unit/model-service-tier.test.js __tests__/unit/cost-budget.test.js --pool=threads --maxWorkers=2
npm.cmd --prefix packages/cli run test -- __tests__/unit/candidate-module-exports.test.js __tests__/unit/native-delivery-recovery.test.js __tests__/unit/agent-saved-test-check.test.js --pool=threads --maxWorkers=2 __tests__/unit/agent-core-workspace-path-guard.test.js __tests__/unit/file-import-diagnostics.test.js
node --test --experimental-test-isolation=none --test-name-pattern="^(preflight recognizes Vitest|saved tests with await|a stale candidate|a preflight pass|new draft preflight|behavior preflight|public candidate|Vitest|execution diagnostics|public diffs|public Vitest|scalar assertion|a long expected|all 19|strict parser|operator diagnostics)" packages/cli/test-node/verify01-cli-ide-improvements.node-test.mjs packages/cli/test-node/verify01-failure-diagnostics.node-test.mjs
node --test packages/cli/test-node/verify01-elicitation-controls.node-test.mjs packages/cli/test-node/verify01-branch-controls.node-test.mjs
node --test packages/vscode-extension/test/agent-diagnostics.test.cjs
Push-Location packages/jetbrains-plugin
.\gradlew.bat --offline --no-configuration-cache --console=plain test --tests 'com.chainlesschain.ide.ChatEventsTest'
Pop-Location
```

模型证据 10/10，模型与计费相关 Vitest 9 个文件 309/309。预检与路径保护 Vitest 5 个文件 257 通过、1 个非 Windows 条件用例跳过。其他 Node 预检 17/17，分支和表单对照 7/7，VS Code 消息映射 6/6，JetBrains `ChatEventsTest` 46/46（使用本机 IntelliJ 2024.2 的 JBR）。首轮发现一处过度清除旧语法诊断，现已改为仅撤销依赖失效的导出提示。测试中的工具白名单也已改为使用运行时实际读取的 `enabledToolNames`，并加入沙箱拒绝对照。
