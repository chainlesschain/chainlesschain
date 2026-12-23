# ChainlessChain 编程助手实施与验收记录（2026-12-22）

[原实施方案](../plans/cli-ide-codex-claude-gap-review-2026-12-22.md) · [模型目录与首稿预检](../evidence/codex-claude-20261222/catalog-preflight.md) · [工具事件与持久化](../evidence/codex-claude-20261222/events.md) · [双 IDE 宿主记录](../evidence/codex-claude-20261222/ides.md)

**最初复现的三种审阅错位均已修复。** 同一文件提交 1、暂存 2、工作区 3 时，暂存区审阅从查找到行定位始终使用 2。工作区仍然使用 3。两个 IDE 可以单独发起只读快照审阅。长任务的重复读取折叠已有离线对照，默认关闭。

本次在 Windows、Node.js 22.20.0 的 `main` 工作树实施，基线为 `f5541671d823c935358d357922b30d8859471c4b`，CLI 源码版本为 `0.166.195`。对照版本沿用原方案的 Claude Code 2.1.354 和 Codex CLI 0.179.0。以下保留实施阶段的本地验证记录。后续候选包、外部验收和正式版本的差异见[真实 36+9 效果与发布验证](../evidence/codex-claude-20261222/release-validation.md)。

## 1. 实施结果与使用入口

| 项目         | 用户可见变化                                                                       | 验收范围与保留条件                                                          |
| ------------ | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| A · 审阅版本 | 多维审阅和 PR 行内意见共用只读快照，校验 Git 差异右侧坐标                          | 三处错位归零，工作区对照通过。部分结果有明确原因，过期锚点清空行号          |
| B · 模型目录 | 两个正式发布源与 Claude 说明页分开核对，加入 Opus 5.6 和 Sonnet 5.6 规格及标准价格 | 说明页仍落后一版，保留差异告警。用户原模型设置保持不变                      |
| C · 评论身份 | 同行不同问题分别定位，跨维度相同问题只复核一次                                     | 79、80、81 字符前缀和无标题对照通过。旧 ID 多义时要求重新定位               |
| D · 工具状态 | 晚到的开始或结果补到原调用，桌面历史能读回补充结果                                 | 两端六种顺序一致。缺乏可靠标识时显示待确认原因                              |
| E · 双 IDE   | 独立选择范围与路径，显示实际版本、跳过项、核验状态和评论 ID                        | 四种范围的两个渲染器输出一致，真实宿主另用模拟 CLI 验证。保留聊天和保存流程 |
| F · 首稿预检 | 对保存的 JS 测试提示能确认的缺失命名导出                                           | 支持的入口已重放。只提示，复杂依赖和权限不足显式跳过                        |
| G · 用量     | 提供逐请求统计与历史草稿复算脚本，可选折叠重复文件页                               | 合成样例中位数下降约 34.0%。真实模型首稿质量、费用和缓存收益待独立验证      |

### 从本地源码使用

以下 PowerShell 示例从仓库根目录运行。审阅会调用当前配置的模型，可能产生费用。每次只选择一个范围。路径相对于命令执行目录，建议在项目根目录运行。

```powershell
$cli = "packages/cli/bin/chainlesschain.js"
node $cli review --snapshot-json
node $cli review --snapshot-json --staged "--paths=src/中文 文件.js"
node $cli review --snapshot-json --base=main
node $cli review --snapshot-json --range=HEAD~1..HEAD --paths=--fix
node $cli context --sources --json
```

在可信工作区的 VS Code 命令面板或 JetBrains 的 Tools 菜单使用 **ChainlessChain: Review Git Snapshot (Read-Only)**。先保存希望纳入审阅的编辑器内容。原聊天 `/review` 仍按提示审阅工作区。旧 CLI 不识别参数时提示升级或手动使用聊天，不自动重发。新入口不执行保存、修复或评论发布。

## 2. A 与 C 的触发输入和回放

[命令实现](../../../../packages/cli/src/commands/review.js)在分派前建立[只读快照](../../../../packages/cli/src/lib/review-snapshot.js)。基线取唯一合并基点，区间固定两端，暂存区读取 Git 记录里的对象，工作区和未跟踪文件进行有界读取及结束复查。工具仍需通过路径授权。审阅仅开放快照的 `read_file`，不会用当前磁盘内容替代不可用对象。原有普通单轮文字审阅与显式修复保留各自行为。

在临时 Git 仓库里，先提交 `const n = 1;`，暂存 `const n = 2;`，再将工作区改成 `const n = 3;`。前两项在第二次提交前运行，后两项只提交暂存内容后运行。

| 选择范围          | 原行定位 | 本次查找器、核验器、分页读取与行定位 | 故意追加第 99 行  |
| ----------------- | -------: | -----------------------------------: | ----------------- |
| 暂存区            |        3 |                                    2 | 拒绝，保留第 1 行 |
| 工作区            |        3 |                                    3 | 拒绝，保留第 1 行 |
| 基线 HEAD~1       |        3 |                                    2 | 拒绝，保留第 1 行 |
| 区间 HEAD~1..HEAD |        3 |                                    2 | 拒绝，保留第 1 行 |

- 结构化回执使用 `chainlesschain.review/v1`。消费方先检查退出码、`complete`、`failures` 和 `snapshot.skipped`。第 99 行返回 `outside-hunk` 和 `complete=false`，不生成错误行锚点。复查时内容变化会产生 `snapshot-changed`，旧意见标为 `outdated`，`anchor.line=null`。空范围无需调用模型。
- [真实 Git 用例](../../../../packages/cli/__tests__/unit/review-snapshot.test.js)另覆盖初次提交前、中文空格重命名、删除、工作区或索引中途变化、二进制、敏感文件和长度截断。文件类型变化的两段补丁一并跳过。删除后同名重建的两份内容均不进入提示。PR 使用远端基线和目标提交，显式范围须与实际 PR 一致，发布前再次检查两端提交及仓库。仅验证本地构造的 PR 信息，未向 GitHub 发评论。
- [独立 CLI 进程测试](../../../../packages/cli/test-node/review-snapshot-process.node-test.mjs)通过本机 HTTP 模拟模型收到六个请求。四个查找器提交同一问题，核验器调用一次 `read_file` 再返回结论。六次请求只有读取工具，全部看到 2，没有收到 3。回执中只保留一条已核验意见。工作区仍为 3。
- [去重逻辑](../../../../packages/cli/src/lib/review-pipeline.js)使用路径、行段、规范化完整标题，无标题时使用正文。合并时汇集证据。评论 ID 绑定快照和问题键，同行两个问题分别保留。否定其中一个不改变另一个的 ID。[旧 ID 兼容](../../../../packages/cli/src/lib/review-comment-anchor.js)只在能唯一匹配时标为已解决，多义时保留待定位状态。

## 3. B、D、E、F 的验证边界

**模型目录。** [规格与发布源记录](../evidence/codex-claude-20261222/catalog-preflight.md)保留官方来源、时间和原始摘要。官方端点的两款 5.6 模型按 100 万上下文、12.8 万标称输出规划，默认请求上限仍为 8192。按输入、输出各 100 万 token 的标准价算术分别得到 24 和 12 美元。没有核实账户开通或实际计费。Claude 正式发布为 2.1.354，说明页为 2.1.353，同时输入时 `--fail-on-drift` 按预期退出 2。本地目录契约通过。该差异不触发自动启用。

**工具状态。** [浏览器与桌面记录](../evidence/codex-claude-20261222/events.md)包含六组顺序、重放和回归命令。Web 140 项、桌面 84 项、网关与事件 92 项通过。Chromium 10 个会话共 10 次提交，两次断线恢复。Electron 39.8.10 经真实 preload 与 IPC 回放 116 帧，六组分别关闭再打开 SQLite，旧版本写入被拒绝。使用独立最小表，未测完整桌面应用重启或 SQLCipher 迁移。Web 关闭标签页后依赖服务端历史，旧版本已丢失的内容无法恢复。

**双 IDE。** [宿主记录](../evidence/codex-claude-20261222/ides.md)区分了真实 CLI 的固定答复和真实 IDE 的模拟 CLI。VS Code 1.145.2 验证选择范围、版本漂移与保存重开，单元测试 378 项通过。IntelliJ IDEA 2024.2 在原生工作台通过 6 项旅程，覆盖保存否决、部分成功和未保存文字保护。JetBrains 快照单元测试 3 项、驱动测试 34 项通过。宿主结束时的清理日志见记录。没有验证商店安装包、Linux 或 macOS。

**保存后导入检查。** [导入检查实现](../../../../packages/cli/src/lib/candidate-module-exports.js)只在已有预检启用并获准读取时分析声明。对 JSONL 存储模块，`startSession` 有效，`createSession` 与 `deleteSession` 触发缺失导出提示。变更草稿或依赖后丢弃过期提示。复杂转导出、动态导入、生成文件及未授权读取标明跳过原因。新增检查不执行目标模块。可通过 `CC_SAVED_TEST_EXPORTS=0` 单独关闭。CLI 和两个 IDE 流式入口的保存重放、模拟模型及各端诊断测试见[预检证据](../evidence/codex-claude-20261222/catalog-preflight.md)。

## 4. G 的计量、离线对照与开关

[会话统计](../../../../packages/cli/src/lib/context-request-usage.js)在 `context [会话 ID] --sources --json` 下增加 `requestUsage`。输出请求序号、来源、账本中的输入输出和缓存计数、未知状态、重试、首次成功写入及压缩位置。新字段不回显原始调用 ID、文件内容或异常文本。缺少的计数显示为 `null`。旧账本可能已把缺失缓存值归零，不能据此证明没有缓存命中。通过真实 JSONL 写入和另一个 CLI 进程读取进行了核对，普通 `--json` 保持原结构。

### 复算历史草稿

```powershell
$archive = "docs/research/cli-ide/evidence/codex-claude-20261220"
node packages/cli/scripts/report-draft-usage.mjs "$archive/rerun-twelve" --summary
```

[离线脚本](../../../../packages/cli/scripts/report-draft-usage.mjs)按运行、样本、轮次关联请求与交付摘要，校验请求序号、重试目标、用量及可用的验收摘要和文件清单。移除 `--summary` 可逐稿检查。历史主轮的 63 条记录缺少验收方回指的交付摘要，标为 `legacy-attempt-only`。另三组复测可按交付摘要关联。四组均能复算，未匹配请求为零。历史数据没有记录的压缩点、缓存或原始调用关联不作推断。

| 历史 12 题复测 | 草稿记录 | 请求 | 已知输入与输出合计 token |
| -------------- | -------: | ---: | -----------------------: |
| 首稿           |       12 |  623 |               13,708,180 |
| 一修           |        5 |  132 |                2,831,170 |
| 二修           |        3 |  151 |                3,210,831 |
| 三修           |        1 |   29 |                  638,409 |
| 合计           |       21 |  935 |               20,388,590 |

表中是请求开销，包含有消费的中断尝试。每轮计分分母和独立结果沿用[历史验收记录](../evidence/codex-claude-20261220/subset-review.md)，本次没有重打分。

### 同版重复读取实验

[折叠逻辑](../../../../packages/cli/src/lib/provider-tool-result-projection.js)只处理本次运行可证实的内置读取。[上下文选择](../../../../packages/cli/src/lib/context-memory-kernel/provider-context.js)完成后，对同一轮内路径、版本、行段、内容及编码相同的较长页面保留最新正文，较早结果保留调用关联、状态和翻页位置。用户新输入、未证实调用、失败或版本变化隔断复用。原始会话不改写。

[配对测试](../../../../packages/cli/test-node/context-request-usage.node-test.mjs)使用相同的 20 组输入重放三种配置。每组两次读取相同页面，统计最终请求的本地估算 token，分位数采用最近秩。三种窗口均能容纳这些样例，所以结果相同。自定义端点只用于本地规划。

| 窗口配置           | 配对数 | 中位数，常规 → 折叠 | P95，常规 → 折叠 |
| ------------------ | -----: | ------------------: | ---------------: |
| 4,096              |     20 |         1,387 → 915 |    1,837 → 1,140 |
| 1,000,000          |     20 |         1,387 → 915 |    1,837 → 1,140 |
| 32,768，自定义端点 |     20 |         1,387 → 915 |    1,837 → 1,140 |

所有配对都保留用户约束、最近失败、导出声明与续读位置。另用一个 5 万行合成模块验证原生分页，折叠后从第 41 行继续读取。固定模板生成的首稿在两组各执行成功 1 次。该对照只检验信息保留，无法推算真实模型首稿通过率。**保持默认关闭**。在非隔离运行中可显式设置 `CC_FOLD_DUPLICATE_READS=1` 试用，取消该变量即可回退。未启用上下文选择时不折叠。

## 5. 验证命令与发布状态

在仓库根目录运行以下两组。第一组 17 个文件 678 项通过，Windows 跳过 1 项 FIFO 测试。第二组 93 项全部通过。专项记录中的测试有重叠，不合并累计。

```powershell
npm.cmd --prefix packages/cli run test -- __tests__/unit/review- __tests__/unit/context-breakdown.test.js __tests__/unit/agent-core-read-file-range.test.js __tests__/unit/read-file-loop-guard.test.js __tests__/unit/provider-context-image-transport.test.js __tests__/unit/llm-pricing.test.js __tests__/unit/cost-budget.test.js __tests__/unit/model-capabilities.test.js __tests__/unit/model-catalog-review.test.js __tests__/unit/native-delivery-recovery.test.js __tests__/unit/candidate-module-exports.test.js --pool=threads --maxWorkers=2
node --test packages/cli/test-node/context-request-usage.node-test.mjs packages/cli/test-node/review-snapshot-process.node-test.mjs packages/cli/test-node/provider-tool-result-projection.node-test.mjs packages/cli/test-node/context-memory-kernel.node-test.mjs packages/cli/test-node/budget-egress-inventory.node-test.mjs packages/cli/test-node/model-catalog-review-evidence.node-test.mjs
node packages/cli/scripts/implementation-plan-budget-egress.mjs --check --include-scripts
node packages/cli/scripts/gen-command-manifest.mjs --check
node packages/cli/scripts/gen-command-help-index.mjs --check
node packages/cli/scripts/gen-shell-completions.mjs --check
git diff --check
```

CLI 变更脚本的 ESLint 和 Prettier 检查通过。命令清单、帮助、补全均为最新。复核了运行时新增的本地读取与请求内容选择，更新对应的源码摘要，外发清单检查 88 个候选文件，未分类和解析错误均为零。该检查不授予执行权限，`paidReady=false`、`runtimeCoverageVerified=false`。

实施后按授权执行了一次 VERIFY01 36+9。首稿 23/45 通过，可比的 39 题从 32 题通过降至 21 题通过。已将同一轮的独立修正、基础设施重试和工程回放分开记录。自动晋级仍为 `NOT_PAID_READY / NOT_ADMITTED / HOLD`。发布沿用仓库已有门禁。

## 6. 失败任务复测与通用运行时修复

对完整评测中首稿失败的 22 项继续进行同入口复测和最多三次有独立验收依据的修正。详细结果、请求用量、外部中断与逐题回执持续记录于 [22 题复测](../evidence/verify01-retest-20261222/README.md)。

根据实际调用轨迹修复已送达页面定位、截断余页、完整 JSON 记录分页、已保存文件的精确编辑定位和缩进反馈、审批静默退出时的中断终态、缺失行段提示，以及物理请求预算下的草稿预检时机和公开数值断言反馈。每项触发样本及修复回放见 [CLI 和 IDE 共用工具](../evidence/verify01-retest-20261222/cli-tool-fixes.md)。修正反馈新增可选 V5，保留独立回执确认的通过用例数量；本轮冻结的 V4 仍可复现。Astra 复核结果及衍生边界缺陷见 [独立分析](../evidence/verify01-retest-20261222/astra-review.md)。
