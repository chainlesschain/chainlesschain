# VERIFY01 CLI / IDE 修复实施与下一轮验收

更新：2026-11-30。依据 [46228995428 失败分析](./verify01-36-plus-9-failure-analysis.md)。目标是提高下一次完整 36+9 单轮通过率；验收仍要求生成、候选、baseline、所有行为变异及证据绑定全部满足，不以调整分母或合并历史轮次达到 45/45。

本地检查及代码摘要记录在 [修复验证收据](./evidence/verify01-recovery-local-validation.json)。

## 1. 已实现的改动

| 问题/样本                                  | 实现文件                                                                                                                                                      | 实际行为与通过条件                                                                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 未知 Seed 计价 / first-run-win32-jetbrains | packages/cli/src/lib/llm-pricing.js                                                                                                                           | 未知版本化 Seed 不继承 seed、doubao、pro 等泛化费率；已知版本仍按显式条目匹配，用户价格 override 保持有效                            |
| 七项 error_max_turns                       | packages/cli/scripts/verify01-lk-followup.mjs；verify01-native-execution-budgets.mjs；verify01-lk-diagnostic-broker.mjs；verify01-native-provider-profile.mjs | 新 LK 档 40 轮、48 请求、每响应 8192 输出 token、普通 40 分钟、首装 60 分钟；broker 与终态身份同时绑定，原默认档不变                 |
| 读范围误解、错误正控及覆盖遗漏             | verify01-lk-followup.mjs；verify01-native-task-campaign.mjs                                                                                                   | 只在新档追加 source/fixture 指导，允许读取行为所属的关联实现；限制循环与重复读取，要求预算中途前先写出交付                           |
| 未变更候选过早终止                         | verify01-native-task-checker.mjs                                                                                                                              | 校验候选路径/尺寸/摘要后记录 initial/candidate 对照，执行可信 setup，再拒绝未修改候选；不执行候选测试，不放宽成功条件                |
| 笼统失败信息                               | verify01-review-runtime.mjs；verify01-native-task-checker.mjs                                                                                                 | 结构化 code/stage/exitCode/failedTests/fileFailures/stdoutTail/stderrTail 随收据回写 result                                          |
| 新源码难以进入 LK 测试                     | verify01-project-revision.mjs；verify01-native-provider-profile.mjs；workflow                                                                                 | 新增 v2 LK 修复源码身份，36 个 fresh deliverable，保留全部 45 样本分配与行为契约；v1 OpenAI 规则不变                                 |
| LK 无自动汇总                              | verify01-native-acceptance-report.mjs；.github/workflows/verify01-native-task-campaign.yml                                                                    | 完整 LK/OpenAI 运行即使样本失败也汇总；校验 source、project、plan、package、逐样本结果和收据 SHA-256；缺失报告 INSUFFICIENT_EVIDENCE |
| 扩容后单作业超时风险                       | 同一 workflow 的 validate matrix                                                                                                                              | 新 LK 档全部逐样本拆分为 45 个 job，保留 9 并发上限；旧运行矩阵不变                                                                  |

执行档：[2026-11-30-lk-public167-recovery.json](./verify01-package-sets/2026-11-30-lk-public167-recovery.json)。保留已核实的公开软件包版本，不把本次代码修复写成已发布 CLI。执行策略与 manifest 是新身份，旧任务目录、原轮结果均不改写。

## 2. 每类失败如何复测

| 范围            | 触发样本                                                 | 必须检查的变化                                                                                   |
| --------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 产品计价修复    | first-run-win32-jetbrains，verify-03                     | Seed 新家族为 unpriced；候选 baseline、candidate、所有验收变异都通过，不能只验证原两个用例       |
| 生成预算与交付  | verify-04、06、11、29、33、36、first-run-linux-jetbrains | generationPassed=true；成功终态、settled、delivered、scope 和 broker 完整收据，不只看请求数增加  |
| 读取范围        | first-run-win32-cli                                      | 实际读到 endpoint 行为实现，写出有变化的 expectedFiles，完成回读和终态                           |
| 变异覆盖        | verify-07、10、13、19、30                                | 每个要求的变异均被断言拒绝；mutation passed=0、failed>0；verify-07/30 不能只看已拒绝的前一个变异 |
| 模块加载        | verify-15                                                | import 相对新交付目录解析成功，真正执行正反用例                                                  |
| 变异阶段中断    | first-run-darwin-cli                                     | 循环有界，产出完整测试报告，由断言拒绝错误行为；超时不计通过                                     |
| 夹具与 API 使用 | 其余候选失败样本                                         | 正控先通过；反控只改变目标条件；按实际 API、schema、错误码、DOM realm、base64 字节数断言         |
| 汇总            | 整轮 45 项                                               | observed=45、missing=[]、complete=true、passed=45；任何缺失都留在分母内                          |

任务提示保留原始任务开头。新指导包含故障后归纳的行为与夹具规则，因此应称为“修复后指导策略的新轮次”，不能宣传为与旧提示完全同配置的独立对照。不给模型旧候选、变异源码或验收答案。

## 3. 本地验证

相关 Node 检查为 79 项通过，覆盖新策略、broker 限额、原始失败诊断、候选阶段、汇总器、源码 projection 及原生入口兼容性。四个 Vitest 文件共 56 项通过。新增用例已加入 CLI CI 的两处 Node 测试清单。

```powershell
node --test packages/cli/test-node/verify01-lk-followup.node-test.mjs packages/cli/test-node/verify01-failure-diagnostics.node-test.mjs packages/cli/test-node/verify01-native-acceptance-report.node-test.mjs packages/cli/test-node/verify01-native-task-checker.node-test.mjs packages/cli/test-node/verify01-native-execution-budgets.node-test.mjs packages/cli/test-node/verify01-native-task-campaign.node-test.mjs packages/cli/test-node/verify01-native-provider-profile.node-test.mjs packages/cli/test-node/verify01-project-revision.node-test.mjs packages/cli/test-node/verify01-lk-diagnostic-broker.node-test.mjs packages/cli/test-node/verify01-native-preflight.node-test.mjs packages/cli/test-node/verify01-native-subset.node-test.mjs packages/cli/test-node/verify01-native-round-matrix.node-test.mjs
node docs/research/cli/verify01-plan-2026-10-13-volcengine/validate-plan.mjs
```

在 `packages/cli` 下执行 Vitest：

```powershell
node ../../node_modules/vitest/vitest.mjs run __tests__/unit/llm-pricing.test.js __tests__/unit/verify01-review-pack.test.js __tests__/unit/model-release-contract.test.js __tests__/unit/session-usage.test.js --config vitest.config.js
```

回读原轮所有收据的汇总命令（预期 23/45、37 个生成通过、25 个候选通过）：

```powershell
node packages/cli/scripts/verify01-native-acceptance-report.mjs --input-dir .tmp/v1acc-46228995428 --source f23fe0c07e06866d93b1f9f89c92987c0f27040f --package-set-file docs/research/cli/verify01-package-sets/2026-11-29-lk-public167.json --output-dir .tmp/verify01-fix-validation/baseline-report
```

计价触发样本的本地回放只调整了导入路径，两个用例通过。其余 19 份原始错误输出重放只验证诊断和失败守卫，没有冒充模型重跑。

补充 [macOS CLI 首装分页重放](./evidence/verify01-darwin-pagination-cycle.json) 已确认超时原因：原冻结源码正常遍历两页后结束，原变异让 `limit=1` 的游标重复停在 `before=1`，候选的无界循环不会退出。加入重复游标断言的分页控制允许正常实现、立即以 AssertionError 拒绝该变异，证明下一轮“循环有界”指导对应真实触发条件。重放未调用模型，不改原轮成绩，也不宣称通过该候选的其他变异要求。

## 4. 下一轮冻结与执行

修复产品源码必须纳入新的 projectCommit。只换预算 manifest 而不传源码 revision，会继续测试旧 b2aa3aba 项目，Seed 问题仍在。新 revision 使用精确 40 位提交哈希，改用独立交付路径，并从源码归档排除 docs/research、评测脚本、旧候选、失败分析与回放夹具。

已将隔离验证的修复提交 `f70f1fa483ec030e4aedae0644613defbfc99bad` 冻结到 [下轮源码身份](./verify01-project-revisions/2026-11-30-lk-recovery.json)。派生计划指纹为 `sha256:13291c10036383726cdcb40828b2193bdcd252927074d317859b8d400d2f0c25`，已通过 36 任务、45 样本的契约校验。

身份文件使用以下命令生成；它采用独占创建，已有文件不能覆盖。后续源码再次变化时须另建文件名和身份：

```powershell
node packages/cli/scripts/verify01-lk-followup.mjs --project-commit f70f1fa483ec030e4aedae0644613defbfc99bad --output-file docs/research/cli/verify01-project-revisions/2026-11-30-lk-recovery.json
```

上述公开 167 配置覆盖预算、指导与修复项目源码，不启用 `d1c0a3e3aa` 新增的交付恢复运行时。要把 Seed 修复、有界续跑和 JetBrains 收尾放到同一完整新轮中，应使用 Actions 预发布产物：`package_set=prerelease`，另建 manifest 并声明 `nativeDeliveryRecovery: "native-delivery-recovery-v1"`，同时另建 v2 源码身份。预发布包的 `sourceCommit`、v2 身份的 `projectCommit` 必须完全一致，恢复模块本身也必须列入 `cliSourceFiles` 摘要证明；完整运行只接受绑定的全部 45 个样本，子集不得越出身份范围。旧 LK 预发布包在原冻结项目上必须明确选择子集的限制保持不变。

这条组合入口已补回归：修改前会因旧规则要求 `revisionBinding=null` 而拒绝有效的新轮；修复后，同提交组合允许执行，旧源码/旧包错配、未知或重复样本、缺失恢复模块摘要均被拒绝。相关 provider、projection、预发布包及预算测试共 29 项通过。候选构建使用 `.github/workflows/verify01-prerelease-packages.yml`，只生成带原始字节摘要的 CLI/IDE 产物，不发布 npm 或插件商店；产物构建成功并校验后才能填写新的 runId、artifactId 和文件摘要，不能沿用旧公开包的身份。

Windows 隔离 npm 安装已通过，实际安装包的 lock integrity、18 个源码摘要、恢复模块加载、`--version` 和 `--help` 均已核实；原 Seed 候选的两个用例只修改导入到该安装包后再次通过。[候选验证收据](./evidence/verify01-runtime-bbed-candidate-validation.json) 记录了产物来源、源码身份、安装命令与输出摘要。安装使用 `--ignore-scripts`，不代表原生模块构建或完整首装通过。

正式派发前应核对该修复提交的 GitHub 三平台 CLI CI / Strict Sandbox 结果。所选模型和平台的完整 45 项实跑才是最终验证，本地通过不能替代平台结果。若需要发布软件包，继续使用 GitHub Actions OIDC，并遵循子包 → CLI → IDE → 移动/PC 的既有发布顺序。

已构建的组合候选绑定到 `bbed2dd6dbea711b763a87654d35fef174a96175`：[预发布 manifest](./verify01-package-sets/2026-11-30-lk-runtime-candidate.json) 与 [对应源码身份](./verify01-project-revisions/2026-11-30-lk-runtime-recovery.json)。[Actions 46414791109](https://github.com/longfa/chainlesschain/actions/runs/46414791109) 的三个构建作业成功，实际产物为 CLI `0.166.167`、VS Code `0.37.203`、JetBrains `0.4.217`，均未发布。已下载并验证三个文件的 SHA-256、SHA-512、大小和构建来源，18 个 CLI 源文件摘要与该提交逐一一致，包含恢复模块；36 任务、45 样本的派生契约及 42 个变异锚点均校验通过。派生计划指纹为 `sha256:ff0711481754b650d22208886aab4d2a57ae4f465368782a41cd50e65216f47e`。这批冻结产物不包含后续 `4acfaf0f1a` 的逐响应尺寸与物理配额诊断；验证后续改动时必须使用另一批同提交产物，不能复用本批身份。

两个方案的 workflow_dispatch 参数如下；组合候选用于同时验证源码修复和恢复运行时：

| 参数                                                        | 公开 167 + 修复项目源码                                                       | 组合预发布候选                                                                   |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| provider                                                    | lk                                                                            | lk                                                                               |
| confirm_live                                                | true                                                                          | true                                                                             |
| hosts / entries                                             | all / all                                                                     | all / all                                                                        |
| package_set                                                 | latest                                                                        | prerelease                                                                       |
| package_set_file                                            | docs/research/cli/verify01-package-sets/2026-11-30-lk-public167-recovery.json | docs/research/cli/verify01-package-sets/2026-11-30-lk-runtime-candidate.json     |
| project_revision_file                                       | docs/research/cli/verify01-project-revisions/2026-11-30-lk-recovery.json      | docs/research/cli/verify01-project-revisions/2026-11-30-lk-runtime-recovery.json |
| sample_ids                                                  | 空；全轮 45 项，矩阵自动拆分                                                  | 空；全轮 45 项，矩阵自动拆分                                                     |
| fresh_volcengine_round / fetch_diagnostics / review_changes | false / false / false                                                         | false / false / false                                                            |
| accept_existing_run / accept_existing_commit                | 空                                                                            | 空                                                                               |

首次安装和普通任务继续使用独立 workspace/profile。不得把 first-run 的成功替代同名普通任务，也不得从旧轮补齐失败项后称作“单轮 45/45”。通用汇总收据名为 `verify01-native-acceptance-report-<execution SHA>`；其证据范围是独立验收产物和摘要绑定的收据，不宣称重新验证原始 delivery 归档。

## 5. 当前状态与剩余验证

- 上表实现已落地；模型侧五项行为覆盖和预算/提示效果尚待新轮实跑。修复后的实际账单未知，不给出通过率或费用保证。
- 当前尚未派发付费模型请求，尚无新一轮 45/45 或 GitHub 当前修复提交的三平台通过证明。
- 修复分支为 `feature/verify01-36plus9-recovery`，代码提交 `f70f1fa483`、报告及身份提交 `bd645bb33f`，以及 CLI/IDE 恢复提交 `d1c0a3e3aa` 已推送至 GitHub/Gitee。GitHub 登录已恢复，[PR #54](https://github.com/longfa/chainlesschain/pull/54) 已存在，尚未合并或发布。为防止同分支的后续提交取消验证，已从精确候选提交 `bbed2dd6db` 建立固定验证分支，分别派发 [CLI CI 46415856146](https://github.com/longfa/chainlesschain/actions/runs/46415856146) 与 [CLI Strict Sandbox 46415856047](https://github.com/longfa/chainlesschain/actions/runs/46415856047)。正在运行或排队的矩阵不算通过；被后续提交取消的旧 PR 检查也不算通过。
- 下一轮如被平台、provider 或网络阻断，记录 sampleId、失败 stage、退出码/错误码和原始收据；保持缺失项在分母内，不能将阻断改成通过。
