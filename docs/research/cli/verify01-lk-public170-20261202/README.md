# VERIFY01 36+9 公开版 0.166.170

本轮使用 npm CLI `0.166.170`、Open VSX `0.37.206` 和 JetBrains Marketplace `0.4.218`。冻结 36 个项目任务和 9 个独立首次运行样本，沿用 Windows、Linux 和 macOS 的原定分配。生成使用 LK `gpt-6.2-sol`，每个样本上限为 40 个模型轮次和 48 次实际请求。生成结束后由独立验收检查候选文件和任务约束。[公开包身份](../verify01-package-sets/2026-12-02-lk-public170.json) · [项目修订](../verify01-project-revisions/2026-12-02-lk-public170.json) · [36+9 运行](https://github.com/longfa/chainlesschain/actions/runs/46900235363)

45 项均有生成结果和独立验收回执。40 项完成生成，31 项严格通过，其中常规任务 24/36，首次运行 7/9。35 项在原计划的操作系统上运行，严格通过 24 项。10 项 macOS CLI 和 VS Code 功能用例改用 Windows 或 Linux，严格通过 7 项。后续重试与新版候选复测单独记录。[逐项结果、宿主和产物摘要](results.json)

Windows 和 Linux 的 30 个原生产物已全部取得独立验收结果。26 个完成生成，Windows 严格通过 13/15，Linux 严格通过 9/15，合计 22/30。原工作流取消后仍排队的重复验收已清理。[Windows 验收](https://github.com/longfa/chainlesschain/actions/runs/46915839149) · [Linux 验收](https://github.com/longfa/chainlesschain/actions/runs/46915837295)

## 复现与修复

| 入口      | 触发条件与修复前证据                                                                                                                                                                             | 修复后的同条件回归                                                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CLI       | 固定回复连续执行七轮只读工具，第八轮写入 `test.js`。原实现只在剩余 6 轮时发提醒，即使文件尚未保存也跳过最后检查。此测试复现了上一轮 `verify-18` 观察到的持续探索。                               | 第一次提醒后再检查磁盘。仍未保存时分别在剩余 6 轮和 2 轮提醒，已经写入时只发第一次。两种路径均保持 9 次请求并保留交付文件。见 `native-delivery-recovery.test.js`。                                        |
| VS Code   | 注入带 `tests/saved.test.js` 的真实事件格式 `error_max_turns`，重新显示同一会话。宿主发出的转录只有预算耗尽原因，已保存文件提示只存在于原来的 Webview。                                          | 宿主将文件提示随停止原因放入转录，恢复同一会话后仍显示。继续按钮可以预填空白草稿，现有草稿与发送操作仍由用户掌控。见 `vscode-ext-transcript-sync.test.js`。                                               |
| JetBrains | 固定输入包含部分回复的轮次或费用耗尽事件。原映射在无持久化回复引用时把停止原因写入助手回复。费用耗尽时，状态播报仍显示 `ready`。有引用时宿主另有预算提示逻辑，但会覆盖映射层已经给出的交付诊断。 | 统一由事件映射提供预算诊断与状态。宿主分别显示助手文本和停止原因，带持久化引用的成功结果也保留交付核实提示。共享协议夹具检查用户可见文本的顺序。见 `ChatEventsTest.java` 和 `ProtocolFixturesTest.java`。 |

Windows 本地通过 1,482 项 CLI 和 VS Code Vitest 用例。JetBrains Gradle 全量套件 1,047 项通过、3 项跳过。正式样本结果以公开包运行的独立验收为准。[修复候选包构建](https://github.com/longfa/chainlesschain/actions/runs/46903286306)

二进制回放也复现了三项差异。已安装的 CLI `0.166.170` 仅在剩余 6 轮时提醒，修复源码在剩余 6 轮和 2 轮各提醒一次。已发布 VSIX 的转录只保留停止原因，本地打包的 `0.37.207` VSIX 也保留 `tests/saved.test.js`。Marketplace `0.4.218` 的映射把费用耗尽写进回复，本地候选 JAR 独立提供停止诊断和实际状态。VSIX 通过 18 项包检查，JetBrains 公开 ZIP 的 SHA-256 与公开读取凭据一致。

## 候选包复测

三端候选包构建通过。原定 Windows VS Code `verify-02`、Windows JetBrains `verify-03` 及 macOS JetBrains `verify-18` 曾在前轮遇到过轮次耗尽，用这三个样本复测候选包。候选包与其任务项目使用同一修复提交 `704219f7aab198287c6430fbd41134a6e636566a`，沿用 40 轮和 48 次请求上限。候选运行按现有工作流配置使用 32,768 token 规划窗口。PR 另将 VS Code 版本递增到 `0.37.207` 以满足版本检查。[候选包身份](../verify01-package-sets/2026-12-02-lk-public170-fix-candidate.json) · [候选项目修订](../verify01-project-revisions/2026-12-02-lk-public170-fix-candidate.json)

Windows VS Code `verify-02` 和 Windows JetBrains `verify-03` 均完成候选生成并通过独立验收。[VS Code 复测](https://github.com/longfa/chainlesschain/actions/runs/46906344492) · [JetBrains 复测](https://github.com/longfa/chainlesschain/actions/runs/46906345243)

## 本轮发现的问题

公开版 Windows JetBrains `verify-21` 在第 22 次模型响应后触发 `CC_AGENT_REPEATED_FILE_READ`。运行期间先写出了 3,500 字节的 `verify-followup-21.test.js`，随后六批重复读取未取得进展。重启前快照与最终交付副本的 SHA-256 一致，均为 `914c70f0fafc7e692b3dccefb1d9063d342b294fe9edac761456d865f4bd51d8`。候选通过独立验收，严格结果仍保留原生生成失败。[失败任务](https://github.com/longfa/chainlesschain/actions/runs/46900235363/job/143538264292) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/46915839149/job/143588408240)

Linux VS Code `verify-32` 在第 35 次模型响应后触发同一保护。运行已写出 2,922 字节的 `verify-followup-32.test.js`，文件 SHA-256 为 `c962eb02d0eefdc909ac516e2596f1cdb93dbea6d6e5b53ebddd7a9d67de294c`。候选通过独立检查，严格结果仍保留原生生成失败。[失败任务](https://github.com/longfa/chainlesschain/actions/runs/46900235363/job/143557073540) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/46915837295/job/143587929550)

CLI 在已确认预期文件被本轮改动、没有待处理写入的情况下，允许用当前预算内的一轮生成交付摘要。该轮隐藏所有工具。文件仍是占位内容，或模型继续请求工具、输出被截断、没有正文时，循环保留失败状态。`agent-core-read-file-range.test.js` 固定回复重放了已保存、未修改和模型尝试继续写入三个分支。读取循环与交付恢复共 95 项通过、1 项跳过。[新候选包构建](https://github.com/longfa/chainlesschain/actions/runs/46910503949) · [候选包身份](../verify01-package-sets/2026-12-02-lk-public170-read-loop-candidate.json)

Windows JetBrains `verify-21` 在读取循环修复候选上用 39 次模型响应完成生成并通过独立验收。该次复测正常结束，未触发摘要分支。摘要分支另由固定输入重放验证。[复测及验收](https://github.com/longfa/chainlesschain/actions/runs/46914228069)

`verify-32` 候选复测在第 23 轮已保存交付，最后 8 轮仍持续搜索或读取，最终用尽 40 轮。CLI 现在可在至少六轮连续读取并确认预期文件已有本轮改动后，把最后一个模型轮次用于无工具摘要。模型继续请求工具时，保持预算耗尽结果。两条用例先在旧代码上复现最后请求仍携带工具，修复后对应回归共 97 项通过、1 项跳过。[复测失败任务](https://github.com/longfa/chainlesschain/actions/runs/46914225046/job/143579031525)

CLI `0.166.171`、VS Code `0.37.207` 和 JetBrains `0.4.219` 候选包绑定同一源码 `cffb5260f7b044ee115f71ac4d3b06b2d72d2f34`。该产物用于复测 `verify-32` 和 `verify-18`，以覆盖最后一个模型轮次的交付摘要与 macOS JetBrains 上的历史预算耗尽场景。[候选包构建](https://github.com/longfa/chainlesschain/actions/runs/46920111816) · [候选包身份](../verify01-package-sets/2026-12-02-lk-public170-release171-candidate.json)

Linux VS Code `verify-32` 用此候选包在 6 次模型响应后正常结束，候选测试与变异检查通过。固定输入回放验证最后轮次才保留摘要的分支。[新版候选复测](https://github.com/longfa/chainlesschain/actions/runs/46924948839)

原生 Intel Mac 上的 JetBrains `verify-18` 用同一候选包在 5 次模型响应后完成交付，并通过独立验收。[macOS 候选复测](https://github.com/longfa/chainlesschain/actions/runs/46924951386)

## 候选验收问题

Linux CLI `verify-04` 完成生成，候选的计价分组断言失败。它构造了两个各 272,001 token 的同档请求，却要求出现两个分组。用相同输入复查现有实现，结果是一个长上下文分组、两次调用、合计 544,002 token。边界对照的三次调用也归入一个标准分组。错误位于候选断言，本轮保留该样本失败。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/46915837295/job/143587929219)

Linux VS Code `verify-14` 的候选对同一组合法 GIF 与损坏 PNG 提出了冲突的断言，一处要求 `resolveImages` 报告 `Image 2` 并拒绝该组，另一处要求调用成功返回 GIF。实际接口在派发前拒绝整个组合，并报告损坏项位置。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/46915837295/job/143587929352)

Windows VS Code `verify-11` 的原实现与候选检查通过。变异版把已完成的交互暴露为待处理状态，候选在到达断言前因交互已结算而抛出异常。验收要求候选通过断言识别变异，本样本按 `MUTANT_NOT_REJECTED_BY_ASSERTION` 记录失败。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/46915839149/job/143588408386)

Linux JetBrains `verify-33` 完成生成，候选文件使用未定义的 `iit`。Vitest 在收集时加载失败，执行测试数为零，按 `TEST_LOAD_FAILED` 记录。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/46915837295/job/143587929566)

macOS 计划中的 `verify-08` 和 VS Code 首次运行均在 Linux 补测中完成生成。两份候选通过了原实现的基线和测试，但都漏掉了父分支归属校验的变异，记录为 `MUTANT_NOT_REJECTED_BY_ASSERTION`。[常规任务验收](https://github.com/longfa/chainlesschain/actions/runs/46932811707/job/143648048929) · [首次运行验收](https://github.com/longfa/chainlesschain/actions/runs/46932811707/job/143648049077)

macOS 计划中的 `verify-16` 在 Windows CLI 补测中完成生成。候选的两项设置来源测试均能通过，但漏掉了打开后的来源身份变化检查，记录为 `MUTANT_NOT_REJECTED_BY_ASSERTION`。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/46932811593/job/143649139573)

原生 macOS JetBrains 的 `verify-09` 与首次运行都顺利生成。各自通过了 12 项基线与 2 项候选测试，但候选漏掉了来源摘要真实性检查的变异，记录为 `MUTANT_NOT_REJECTED_BY_ASSERTION`。[常规任务验收](https://github.com/longfa/chainlesschain/actions/runs/46916596395/job/143650242788) · [首次运行验收](https://github.com/longfa/chainlesschain/actions/runs/46916596395/job/143650242786)

## 宿主准备失败

- Linux JetBrains `verify-15` 在 Gradle 配置阶段从 Maven Central 拉取 Kotlin BOM 等依赖时收到 HTTP 429，宿主自动重试仍受限。两个准备阶段都早于模型生成。[原始任务](https://github.com/longfa/chainlesschain/actions/runs/46900235363/job/143562233712)
- Linux JetBrains `verify-24` 的 Gradle 日志显示无法解析 Kotlin BOM、JetBrains `structure-base` 等依赖。运行停在宿主准备，尚未开始模型生成。[原始任务](https://github.com/longfa/chainlesschain/actions/runs/46900235363/job/143563485468)

两项均用同一公开包和原 Linux JetBrains 宿主配置重试。[宿主重试](https://github.com/longfa/chainlesschain/actions/runs/46912475421)

`verify-15` 在重试中完成原生生成并通过独立验收。`verify-24` 重试时 Gradle 准备成功，随后模型提供方返回 `HTTP 403 / DIAGNOSTIC_LK_PROVIDER_ERROR`，运行仍失败。两次 `verify-24` 的失败分别发生在宿主准备和提供方请求阶段。[重试通过任务](https://github.com/longfa/chainlesschain/actions/runs/46912475421/job/143581098442) · [重试失败任务](https://github.com/longfa/chainlesschain/actions/runs/46912475421/job/143572713327)

原生 macOS JetBrains `verify-36` 的第 12 次请求收到 HTTP 200，流读取在 180 秒后仍未获得完整用量，报 `DIAGNOSTIC_TIMEOUT_USAGE_UNKNOWN`。此前 11 次请求有用量记录，工作区已保存 2,790 字节的候选。候选通过独立验收的 14 项基线与 5 项候选测试。严格结果保留原生生成失败。[原生任务](https://github.com/longfa/chainlesschain/actions/runs/46916596395/job/143593380386) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/46916596395/job/143650242791)

默认 macOS 执行器长时间未分配。同仓库 `macos-15-intel` 已完成 VS Code 宿主诊断，也已分配 JetBrains 诊断宿主。将未启动的 15 个样本改用该原生执行器，按实际 `darwin/x64` 记录。[宿主诊断](https://github.com/longfa/chainlesschain/actions/runs/46903964191) · [CLI 样本](https://github.com/longfa/chainlesschain/actions/runs/46916597257) · [VS Code 样本](https://github.com/longfa/chainlesschain/actions/runs/46916598305) · [JetBrains 样本](https://github.com/longfa/chainlesschain/actions/runs/46916596395)

其中 CLI 与 VS Code 的 10 个 Intel 作业排队超过 90 分钟。取消后逐项确认执行器 ID 为 0、执行步骤为 0。对同一批样本用 Windows CLI 与 Linux VS Code 补测，保留样本 ID、冻结项目、公开包、模型和预算，仍逐项独立验收。这 10 项的 macOS 原生执行记录保留为宿主未分配。JetBrains 的 5 项继续使用原生 Intel Mac。[Windows CLI 功能补测](https://github.com/longfa/chainlesschain/actions/runs/46932811593) · [Linux VS Code 功能补测](https://github.com/longfa/chainlesschain/actions/runs/46932811707)

Windows CLI 功能补测严格通过 4/5，Linux VS Code 功能补测严格通过 3/5。原生 Intel Mac 的 JetBrains 严格通过 2/5，`verify-18` 和 `verify-27` 均通过。[原生 JetBrains 验收](https://github.com/longfa/chainlesschain/actions/runs/46916596395)

## 发布前检查

草稿 PR 的 Windows CLI CI 在个人数据中心并发测试中触发 30 秒超时。原用例使用 500 条持久化事件来维持两个同步请求的重叠，且在第二个请求成功时也能通过。用受控的健康检查保持第一个同步请求进行中，每个适配器各处理一条事件。测试现在验证第一个进行中时第二个请求会被拒绝，并可在第一个完成后成功同步。本地 Windows 使用相同的 SQLCipher 版本通过该测试文件全部 21 项。[Windows CI 失败任务](https://github.com/longfa/chainlesschain/actions/runs/46924168560/job/143623200311)

macOS 的 PDH 预检在独立安装 CLI 运行依赖时从 npm 收到 `ETARGET`。即使指定 `--omit=dev`，npm 仍会解析开发依赖，`@yao-pkg/pkg` 间接引用了缺少匹配版本的 `@babel/code-frame@^7.29.17`。只在 PDH 临时源码副本中移除 CLI 的开发依赖字段。使用同一份 CLI 清单与 npm 注册表，修改前的解析重现了相同错误，修改后的解析成功。[macOS CI 失败任务](https://github.com/longfa/chainlesschain/actions/runs/46924168560/job/143623200255)

源码审计曾报告 `agent-core.js` 摘要过期。独立审核确认收尾摘要沿用现有轮次、提供方和结算逻辑，最近的工具结果仍可能随保留上下文发送给已选提供方。更新该文件的审计摘要和审核说明后，扫描的 88 个候选文件均已分类，20 项审计回归全部通过。付费和原生准入由各自的门禁决定。[源码审计失败任务](https://github.com/longfa/chainlesschain/actions/runs/46924168560/job/143623200437)

候选发布源码 `72fb6d210a3e42824ea283f97b46ed5f6b68181f` 包含上述预检修复，重新执行完整的 CLI CI 和 CLI Strict Sandbox 矩阵。[CLI CI](https://github.com/longfa/chainlesschain/actions/runs/46933693693) · [CLI Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/46933693512)

该提交的 Linux 集成分片发现一条进程恢复夹具会在子进程到达检查点前耗尽一秒租约。测试现在给实际子进程和恢复端注入同一初始时钟，保留真实进程终止与数据库恢复，并在恢复端从库内读取原租约截止时间后推进时钟。四条恢复和隔离旧进程的用例在本地通过，修复后的发布提交通过同一 Linux 集成分片。[失败分片](https://github.com/longfa/chainlesschain/actions/runs/46935141337/job/143657657211) · [发布提交分片](https://github.com/longfa/chainlesschain/actions/runs/46937996826/job/143696884790)
