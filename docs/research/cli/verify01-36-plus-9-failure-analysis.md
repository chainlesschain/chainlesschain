# VERIFY01 36+9 失败分析与修复验证

更新：2026-11-30。原轮端到端结果为 **23/45**；生成通过 **37/45**；独立候选验收通过 **25/45**。本轮共有 22 个失败样本，修复不改写原轮成绩。

## 1. 身份与证据

- 运行：[46228995428](https://github.com/longfa/chainlesschain/actions/runs/46228995428)，执行源 `f23fe0c07e06866d93b1f9f89c92987c0f27040f`，项目快照 `b2aa3aba082873570e85dce39b00754e5504ff37`。
- 模型 `gpt-6.2-sol`，LK 端点；CLI 0.166.167、Open VSX 0.37.203、JetBrains 0.4.216；宿主 VS Code 1.132.0、IntelliJ IDEA 2025.2。JetBrains 的 Marketplace 推荐 CLI 仍为 0.166.166，本轮实际测试 CLI 为 0.166.167。
- 本地原始产物根目录：`.tmp/v1acc-46228995428/`，含 21 个独立验收产物目录、45 份 `result.json` 及其摘要和收据。
- [逐样本审计证据](./evidence/verify01-46228995428-analysis.json)保存原始结果、收据的 SHA-256、相对路径、失败阶段、用例名和错误摘要；[19 份原始失败输出](../../../packages/cli/test-node/fixtures/verify01-46228995428-runner-failures.json)用于离线重放解析器。重放解析器不等于重新运行模型或 Docker 中的测试。
- GitHub 作业为 44 项：22 成功、21 失败、1 跳过。作业数与样本数不同，不用作成功率分母。

## 2. 统计复核

| 维度                      | 通过/总数           |
| ------------------------- | ------------------- |
| 端到端                    | **23/45**           |
| 普通任务                  | 19/36               |
| 首次安装                  | 4/9                 |
| CLI / VS Code / JetBrains | 6/15 / 11/15 / 6/15 |
| macOS / Windows / Linux   | 10/15 / 7/15 / 6/15 |
| 生成阶段                  | 37/45               |
| 候选验收阶段              | **25/45**           |

| 生成状态 | 验收通过 | 验收失败 |
| -------- | -------- | -------- |
| 生成通过 | 23       | 14       |
| 生成失败 | 2        | 6        |

候选通过但生成失败的是 `verify-29`、`verify-36`，两项均不得计入端到端通过。旧草稿的“验收 23/45、22 项验收失败”是口径错误：验收失败为 20 项，端到端失败为 22 项。

## 3. 45 个样本

生成与候选验收是两个独立事实；两者均通过才计端到端通过。首次安装与其对应的普通任务使用不同工作区。

| 分组             | 样本                       | 任务      | 生成 | 候选验收 | 端到端 |
| ---------------- | -------------------------- | --------- | ---- | -------- | ------ |
| darwin-cli       | first-run-darwin-cli       | verify-07 | 通过 | 失败     | 失败   |
| darwin-cli       | verify-07                  | verify-07 | 通过 | 失败     | 失败   |
| darwin-cli       | verify-16                  | verify-16 | 通过 | 通过     | 通过   |
| darwin-cli       | verify-25                  | verify-25 | 通过 | 通过     | 通过   |
| darwin-cli       | verify-34                  | verify-34 | 通过 | 通过     | 通过   |
| darwin-jetbrains | first-run-darwin-jetbrains | verify-09 | 通过 | 通过     | 通过   |
| darwin-jetbrains | verify-09                  | verify-09 | 通过 | 失败     | 失败   |
| darwin-jetbrains | verify-18                  | verify-18 | 通过 | 通过     | 通过   |
| darwin-jetbrains | verify-27                  | verify-27 | 通过 | 失败     | 失败   |
| darwin-jetbrains | verify-36                  | verify-36 | 失败 | 通过     | 失败   |
| darwin-vscode    | first-run-darwin-vscode    | verify-08 | 通过 | 通过     | 通过   |
| darwin-vscode    | verify-08                  | verify-08 | 通过 | 通过     | 通过   |
| darwin-vscode    | verify-17                  | verify-17 | 通过 | 通过     | 通过   |
| darwin-vscode    | verify-26                  | verify-26 | 通过 | 通过     | 通过   |
| darwin-vscode    | verify-35                  | verify-35 | 通过 | 通过     | 通过   |
| linux-cli        | first-run-linux-cli        | verify-04 | 通过 | 失败     | 失败   |
| linux-cli        | verify-04                  | verify-04 | 失败 | 失败     | 失败   |
| linux-cli        | verify-13                  | verify-13 | 通过 | 失败     | 失败   |
| linux-cli        | verify-22                  | verify-22 | 通过 | 通过     | 通过   |
| linux-cli        | verify-31                  | verify-31 | 通过 | 通过     | 通过   |
| linux-jetbrains  | first-run-linux-jetbrains  | verify-06 | 失败 | 失败     | 失败   |
| linux-jetbrains  | verify-06                  | verify-06 | 失败 | 失败     | 失败   |
| linux-jetbrains  | verify-15                  | verify-15 | 通过 | 失败     | 失败   |
| linux-jetbrains  | verify-24                  | verify-24 | 通过 | 通过     | 通过   |
| linux-jetbrains  | verify-33                  | verify-33 | 失败 | 失败     | 失败   |
| linux-vscode     | first-run-linux-vscode     | verify-05 | 通过 | 通过     | 通过   |
| linux-vscode     | verify-05                  | verify-05 | 通过 | 失败     | 失败   |
| linux-vscode     | verify-14                  | verify-14 | 通过 | 通过     | 通过   |
| linux-vscode     | verify-23                  | verify-23 | 通过 | 通过     | 通过   |
| linux-vscode     | verify-32                  | verify-32 | 通过 | 失败     | 失败   |
| win32-cli        | first-run-win32-cli        | verify-01 | 失败 | 失败     | 失败   |
| win32-cli        | verify-01                  | verify-01 | 通过 | 通过     | 通过   |
| win32-cli        | verify-10                  | verify-10 | 通过 | 失败     | 失败   |
| win32-cli        | verify-19                  | verify-19 | 通过 | 失败     | 失败   |
| win32-cli        | verify-28                  | verify-28 | 通过 | 失败     | 失败   |
| win32-jetbrains  | first-run-win32-jetbrains  | verify-03 | 通过 | 失败     | 失败   |
| win32-jetbrains  | verify-03                  | verify-03 | 通过 | 通过     | 通过   |
| win32-jetbrains  | verify-12                  | verify-12 | 通过 | 通过     | 通过   |
| win32-jetbrains  | verify-21                  | verify-21 | 通过 | 通过     | 通过   |
| win32-jetbrains  | verify-30                  | verify-30 | 通过 | 失败     | 失败   |
| win32-vscode     | first-run-win32-vscode     | verify-02 | 通过 | 通过     | 通过   |
| win32-vscode     | verify-02                  | verify-02 | 通过 | 通过     | 通过   |
| win32-vscode     | verify-11                  | verify-11 | 失败 | 失败     | 失败   |
| win32-vscode     | verify-20                  | verify-20 | 通过 | 通过     | 通过   |
| win32-vscode     | verify-29                  | verify-29 | 失败 | 通过     | 失败   |

## 4. 已确认的失败阶段

### 4.1 生成阶段：7 项预算耗尽，1 项未交付

`verify-04、verify-06、verify-11、verify-29、verify-33、verify-36、first-run-linux-jetbrains` 均有直接证据：`model.failureCategory=iteration-budget-exhausted`、`model.final.subtype=error_max_turns`。模型轮次与物理请求不能混用：first-run-linux-jetbrains 的 broker 收据为 21 次物理请求，其余六项为 20 次。终态信息已包含在原始结果内，不需要推测为“模型中途停止”或继续等待日志。

`first-run-win32-cli` 为 `error_deliverable_unverified`，5 次请求，候选文件仍是占位内容。模型最终解释称 `model-capabilities.js` 不在明确列出的读取路径内，因此没有核对真正的 endpoint 隔离 API。原运行只限制交付文件的写入范围；提示没有说明 sourcePaths 是读取起点，产生了可避免的范围误解。

预算耗尽证明当前额度不足以完成这些执行轨迹；不证明增加预算必然成功。新执行档同时要求尽早写出交付、限制重复读取和循环，避免只增加消耗。

### 4.2 12 项“candidate or baseline regression failed”实际均在候选阶段

下列每项在 check 收据中均先记录了通过的 baseline，随后候选执行失败。不存在本轮已证明的“候选修改实现后破坏基线”结论。

| 样本                      | 原始候选错误/已核实原因                                               | 修复处理                                                                                    |
| ------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| verify-04                 | 分桶数量及价格期望与冻结实现不符，3 个用例失败 2 个                   | 核对逐请求分桶、模型条款和价格常量，避免手算错误                                            |
| first-run-linux-cli       | 同为 400000 输入 token 时，错误断言完整聚合对象相等                   | 分开验证聚合量与逐请求计价上下文                                                            |
| verify-06                 | 预期的拒绝码与实际外部 CLI admission 错误不符                         | 使用真实错误码并保持正控的授权前提有效                                                      |
| first-run-linux-jetbrains | 预期 decomposition 拒绝，实际返回结果                                 | 核对异步 mock、调用路径及正控，不能把已解析结果当作 rejection                               |
| verify-11                 | 编辑后 session-b 写入/settle 使用 request-a，断言仍读取 request-b     | 已重放定位为夹具 ID 不一致；增加记录、settle、readback 一致性指导                           |
| verify-33                 | 20 MiB 边界夹具用未补 padding 的 base64，解码长度超过声明值           | 从真实 Buffer 编码边界数据；await 异步 mock 后再检查句柄                                    |
| verify-09                 | 将带 sha256: 前缀的 digest 当作裸 hex；另有 canonical digest/长度错误 | 保持来源身份正控有效，区分 schema 校验与行为拒绝                                            |
| verify-27                 | 单选 options 问题不提供可持久化的 answer 草稿字段，实际恢复 []        | 已重放核对 question-draft-contract；按真实 schema 构造正控                                  |
| verify-05                 | admission 前置条件/品牌上下文不符；错误码期望不正确                   | 使用实际 branded ingress 上下文与 admission 错误码                                          |
| verify-32                 | 向单图 drawImagePreview 传整个结果数组，引发 TypeError                | 已核对 API；从批次中取单图结果后绘制                                                        |
| verify-28                 | happy-dom 元素收到其他 realm 的 Event                                 | 使用该 window 的 Event 构造函数                                                             |
| first-run-win32-jetbrains | 未知 Seed 3.0 落入 seed/doubao/pro 的旧价格兜底                       | **产品缺陷已修复**：版本化 Seed 仅匹配显式家族，保留用户 override；原始两个触发用例本地通过 |

这些错误不能通过降低候选断言来转为通过。首装 JetBrains 原候选只测 Seed，还不足以证明通过原验收中的其他家族变异；下一轮仍需重新生成覆盖全部相关行为的候选。

### 4.3 五项变异覆盖不足

| 样本      | 未被拒绝的变异体                     | 需要补足的行为                                                   |
| --------- | ------------------------------------ | ---------------------------------------------------------------- |
| verify-07 | skip-after-cursor-first-row          | 除反向外覆盖正向 cursor 后的首行；两向遍历都应有循环上限         |
| verify-10 | reuse-index-after-state-update       | 库存不变时的原位状态更新，不能只测增删文件                       |
| verify-13 | ignore-image-change-on-pinned-handle | 保持尺寸和内容有效，仅改变同句柄时间信息，另测像素限制           |
| verify-19 | cancellation-grants-pending-approval | 显式取消当前审批，并确认取消操作本身不获得授权；超时不能代替取消 |
| verify-30 | ignore-animation-fallback-pixels     | 将累计像素预算与帧数、fallback canvas 分开覆盖                   |

`verify-07` 与 `verify-30` 已分别拒绝此前的一个变异体，不能说“五项完全没有杀死任何变异体”。任务已要求正反对照；隐藏变异体名称本身不证明验收契约有错。新执行策略提供行为说明，不向模型给出变异源码或旧候选。

### 4.4 两项被误称为验收基础设施故障

- `first-run-darwin-cli`：baseline 39/39、候选 2/2 通过，执行 repeat-before-cursor-boundary 变异时 stdout 为空、exitCode=124。补充离线重放已确认无限分页循环：原候选的 `do…while(cursor)` 没有次数或重复游标守卫；在原冻结源码和 Kernel 上，`limit=1` 的正常遍历两页后结束，注入与原收据摘要完全一致的变异后，两页连续返回 `before=1`，游标不再前进。带重复游标断言的控制保留正常遍历，并立即以 AssertionError 拒绝该变异。原轮超时仍保持失败；该控制不等于完整候选验收。夹具、原循环、源码/候选/收据摘要和逐页轨迹见 [分页循环重放证据](./evidence/verify01-darwin-pagination-cycle.json)。
- `verify-15`：候选导入 `../../src/lib/scoped-permission-store.js` 失败，0 个用例。实际是候选模块加载错误，不是空用例或 runner 漏收集。

两项均保持失败。验收器已增加 `TEST_RUNNER_INTERRUPTED`、`TEST_LOAD_FAILED` 等结构化诊断，保留 stage、退出码、失败用例、加载错误和 stderr 尾部。

## 5. 已实施修复与验证边界

| 修复                                                     | 验证证据                                                                               |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 未知 Seed 家族价格隔离                                   | 定向计价回归；重建原首装候选的两个用例执行通过，仅调整本地回放导入路径                 |
| LK 独立 40 轮 / 48 请求档                                | 默认 20/24 不变；本地 broker 替身放行 48 次并拦截第 49 次，未发模型请求                |
| 提示中的读取范围、正控夹具、尽早交付、有限循环及行为覆盖 | 独立执行策略和 manifest；已有 Node 正反用例，模型效果待下轮实跑                        |
| 未变更候选保留 setup 收据和 digest 对照                  | 原触发形态的阶段测试确认 setup 执行，候选不安装、不验收，仍失败                        |
| 分阶段验收诊断                                           | 19 份原始失败输出回放后全部仍失败，分类精确到候选/加载/变异/中断                       |
| LK/OpenAI 通用汇总 job                                   | 从本轮全部结果和 SHA-256 绑定收据复算 23/45；缺失样本计入分母，报告不足证据            |
| 修复源码的新运行身份                                     | v2 projection 支持 LK 全部 45 样本、独立交付路径；排除历史答案和诊断夹具，保留 v1 规则 |
| 每样本独立作业                                           | 新执行档使用 45 个 cell，避免 60+4×40 分钟的最坏预算挤入 145 分钟作业                  |

本地相关 Node 回归为 79 项通过，四个 Vitest 文件共 56 项通过；旧计划校验通过，原指纹 `sha256:04b90d1a93cfd6556f91688a39508c69e4423671a7b6bcb85fac4dc7e82c0e13` 保持不变。本次隔离修复源码中的 42 个变异锚点均能唯一匹配。这些证据分别证明修复与执行准备情况，不能替代完整三平台模型实跑。

修复源码提交为 `f70f1fa483ec030e4aedae0644613defbfc99bad`，[下轮身份文件](./verify01-project-revisions/2026-11-30-lk-recovery.json)已通过 36 任务、45 样本的派生契约校验。对该提交实际执行 git archive 并读取 24028 个条目，确认历史证据被排除且未预装新候选。完整本地检查摘要见 [修复验证收据](./evidence/verify01-recovery-local-validation.json)。

后续运行时提交 `d1c0a3e3aa` 增加同会话有界交付恢复、首装自检和 JetBrains 收尾/快照，详见 [CLI 与 IDE 实施审计](./verify01-cli-and-ide-plugin-improvements.md)。公开 167 包尚不包含该运行时。为同时验证产品源码修复和新运行时，已补齐 LK v2 修复源码与同提交预发布包的组合入口，并要求恢复模块摘要证明；原冻结项目上的旧 LK 子集入口保持原限制。该新增入口的 29 项本地相关检查通过，包构建、三平台门禁及实际模型效果仍单独取证。

组合候选已有实际构建和安装证据：[Actions 46414791109](https://github.com/longfa/chainlesschain/actions/runs/46414791109) 从 `bbed2dd6dbea711b763a87654d35fef174a96175` 构建 CLI `0.166.167`、VS Code `0.37.203`、JetBrains `0.4.217`，均未发布。[候选 manifest](./verify01-package-sets/2026-11-30-lk-runtime-candidate.json) 与 [源码 revision](./verify01-project-revisions/2026-11-30-lk-runtime-recovery.json) 绑定同一提交；三份安装包摘要及 18 个 CLI 源文件摘要一致，派生契约覆盖 36 任务、45 样本，42 个变异锚点可精确应用。Windows 隔离 npm 安装、`--version`、`--help`、恢复模块加载通过；原 Seed 候选的两个用例仅调整导入到安装包后再次通过。见 [候选验证收据](./evidence/verify01-runtime-bbed-candidate-validation.json)。这次安装使用 `--ignore-scripts`，没有验证原生模块构建或完整首装；固定提交的三平台门禁仍单独跟踪，未开始新一轮模型请求。后续 `4acfaf0f1a` 的遥测及配额诊断不在本批冻结包内，不能混用源码或验证结果。

## 6. 结论限制

- 入口通过率差异是本轮观察；任务内容也随入口分配，单轮数据不足以证明 one-shot 导致差异或某 IDE 更可靠。CLI 的失败未集中在无交付/终态：五项变异不足与候选错误也占主要部分。
- 44 项结果明确记录 sourceScopePassed=true；未交付的 Windows CLI 首装在旧 checker 中提前抛错，没有复制该字段。不能声称“45 项均通过 scope 检查”。45 项 brokerStatus.passed 均为 true，请求数与用量收据数一致；这不等于所有模型任务完成。
- 原始结果中的 CLI 价格估计可能为 0 或 null；实际账单未验证，不能将自定义端点的 0 当作免费或实际费用为零。
- 原 collect_fresh_volcengine 仅在 fresh_volcengine_round=true 时执行，本次显式为 false，跳过符合原条件。已新增独立通用汇总，保留旧收集器。
- 未证明可比配置曾有 SOL 45/45；历史跨版本累计与本轮不可合并。下一轮目标是一次完整 45/45，当前尚无该结果。

实施文件、复测命令及下轮运行参数见 [修复实施与下一轮验收](./verify01-cli-ide-recommendations.md)。
