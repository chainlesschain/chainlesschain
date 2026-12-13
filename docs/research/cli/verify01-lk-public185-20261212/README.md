# CLI 0.166.185 正式包 36+9 复测

本轮核验了 CLI `0.166.185`、Open VSX `0.37.221` 和 JetBrains Marketplace `0.4.235` 的公开安装包，将任务项目固定在发布提交 `3faa8ef57a9d953c1b8bf12d98aaf4bfca1fdb70`。候选由 Windows、Linux 和 macOS 的 CLI、VS Code、JetBrains 三类入口生成，保留独立首次安装样本。LK Sol 6.2 使用提供方上下文上限，逐请求保留用量和错误回执。 [执行配置](../verify01-package-sets/2026-12-12-lk-public185-verified-repair.json) · [正式包核验](../evidence/release185-public/publication.json) · [全量运行](https://github.com/longfa/chainlesschain/actions/runs/48910826680)

## 首轮独立验收

首轮 45 个样本均生成候选并取得独立验收回执，包含因提供方和宿主故障而进行的单项补跑。严格通过 24/45，其中维护任务 19/36，独立首次安装 5/9。Windows 通过 10/15，Linux 通过 8/15，macOS 通过 6/15。汇总使用仓库验收器校验了全部 45 份回执，无缺项。 [逐样本结果](results.json) · [逐请求用量和错误回执](requests.jsonl)

## 修正阶段结果

全轮严格通过 37/45（82.2%），其中 13 项通过了修正后的独立验收。维护任务通过 30/36，首次安装通过 7/9。Windows、Linux、macOS 分别通过 13/15、12/15、12/15。21 项首轮未通过的样本均取得修正验收回执，最终有 8 项未通过。本轮按每个样本一次候选修正计分，基础设施中断单独补跑。 [最后一项独立验收](https://github.com/longfa/chainlesschain/actions/runs/48924479699/artifacts/16596315916)

所有尝试共记录 2,402 次物理请求。2,387 次 HTTP 200 有用量，15 次 HTTP 402 有错误回执。已记录的输入令牌为 55,404,658，输出令牌为 481,447。本地 263 项工作流回归和 10 项 Gradle 引导测试通过。 [逐样本结果](results.json) · [逐请求回执](requests.jsonl)

## 修正流程复验

- Windows CLI `verify-10`、Windows VS Code `verify-02` 和 `verify-11`、Linux CLI `verify-04` 的原生修正在加载草稿时退出，退出码为 13，未发出模型请求。Windows 上用同一 CLI 入口复现了未完成的顶层等待。提交 `bf83680111` 将归档校验移到两条路径共用的模块，解除循环导入，并让新运行可以校验和复用已有草稿及其首轮验收。离线复验后入口可以写出诊断回执，线上 `verify-10` 的修正通过了独立验收。 [原触发](https://github.com/longfa/chainlesschain/actions/runs/48913586382/job/150449251544) · [修正提交](https://github.com/longfa/chainlesschain/commit/bf836801116a6b27b349c2d629e1437623d881e4) · [线上复验](https://github.com/longfa/chainlesschain/actions/runs/48919126340/artifacts/16592818962)
- Linux JetBrains 首次安装的有效失败回执是作业筛出的唯一归档。下载动作把它写到目标根目录，旧计划器只查找归档名子目录，导致未安排修正。提交 `a92e4ce6f6` 支持两种布局。用原始回执复验后，计划器输出恰好一个样本。后续原生续跑完成生成，独立验收仍因候选使用的运行时对象未通过类型校验而失败。 [原计划日志](https://github.com/longfa/chainlesschain/actions/runs/48915687007/job/150451504803) · [原始回执](https://github.com/longfa/chainlesschain/actions/runs/48915687007/artifacts/16592104452) · [修正验收](https://github.com/longfa/chainlesschain/actions/runs/48919274350/artifacts/16594391346)
- Linux JetBrains `verify-06` 的修正首次在候选预检阶段安装锁定的 SQLite 预编译依赖失败。补跑越过了该阶段，在 `:compileKotlin` 解析 `:kotlinCompilerClasspath` 时收到 Maven Central HTTP 429。两次均未发出模型请求。提交 `b620be73c6` 将已有限次退避接入这一依赖解析阶段。使用相同候选和首轮回执复验，原生入口完成依赖准备，60 次请求均返回 HTTP 200 并记录用量。模型耗尽轮次时仍未产生可重启结果。 [SQLite 失败](https://github.com/longfa/chainlesschain/actions/runs/48922312084/artifacts/16593961971) · [Gradle 准备日志归档](https://github.com/longfa/chainlesschain/actions/runs/48923415620/artifacts/16594489505) · [修正后交付](https://github.com/longfa/chainlesschain/actions/runs/48924479699/artifacts/16595773021)

## 供应商阻断样本

首轮从 UTC 01:20:54 起出现 HTTP 402，错误码为 `billing_error`，响应为 `Insufficient balance`。以下请求回执将阻断定位到模型生成阶段。已按入口补跑这些样本，沿用同一批公开安装包、项目提交和模型配置。

| 样本                        | 触发位置     | 回执                                                                                                                  |
| --------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------- |
| `verify-28`                 | 第 18 次请求 | [Windows CLI](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589036806)                |
| `verify-19`                 | 第 17 次请求 | [Windows CLI](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589181153)                |
| `verify-10`                 | 第 4 次请求  | [Windows CLI](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16588229993)                |
| `verify-02`                 | 第 17 次请求 | [Windows VS Code](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16588369862)            |
| `verify-11`                 | 第 33 次请求 | [Windows VS Code](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589007119)            |
| `verify-20`                 | 第 1 次请求  | [Windows VS Code](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589670364)            |
| `first-run-win32-vscode`    | 第 1 次请求  | [Windows VS Code 首次安装](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589640827)   |
| `first-run-linux-cli`       | 第 1 次请求  | [Linux CLI 首次安装](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16590085427)         |
| `verify-04`                 | 第 1 次请求  | [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589715514)                  |
| `verify-29`                 | 第 1 次请求  | [Windows VS Code](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589008234)            |
| `verify-13`                 | 第 1 次请求  | [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16590215896)                  |
| `verify-22`                 | 第 1 次请求  | [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16590040686)                  |
| `verify-12`                 | 第 1 次请求  | [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589671832)          |
| `verify-03`                 | 第 1 次请求  | [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589361406)          |
| `first-run-win32-jetbrains` | 第 1 次请求  | [Windows JetBrains 首次安装](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589561524) |

补跑回执见 GitHub Actions。 [Windows CLI](https://github.com/longfa/chainlesschain/actions/runs/48913586382) · [Windows VS Code 第一批](https://github.com/longfa/chainlesschain/actions/runs/48913586423) · [Windows VS Code 第二批](https://github.com/longfa/chainlesschain/actions/runs/48913801017) · [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/48913801035) · [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/48913801618)

恢复余额后，Windows JetBrains 的 `verify-21` 已生成候选，34 次模型请求均返回 HTTP 200，且全部有用量回执。 [候选交付回执](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16590443767)

## 运行器依赖阻断

`first-run-linux-jetbrains` 在 `Bootstrap exact Gradle` 阶段成功启动 Gradle 8.7。随后三次项目配置都在解析 `:classpath` 时收到 Maven Central 的 HTTP 429，包括 Kotlin Gradle 插件 BOM `1.9.24`。该样本停在测试环境准备阶段。同组任务完成依赖准备并保存 Linux x64 Gradle 缓存后，已单独补跑该样本。 [任务日志](https://github.com/longfa/chainlesschain/actions/runs/48910826680/job/150435023012) · [Gradle 回执](https://github.com/longfa/chainlesschain/actions/runs/48910826680/artifacts/16589844386) · [补跑](https://github.com/longfa/chainlesschain/actions/runs/48915687007)

`verify-15` 在相同阶段也遇到 Maven Central HTTP 429，已单独补跑。 [任务日志](https://github.com/longfa/chainlesschain/actions/runs/48910826680/job/150437974364) · [补跑](https://github.com/longfa/chainlesschain/actions/runs/48915840518)

## 提前验收

`verify-01` 和 `first-run-win32-cli` 在余额错误出现前已生成候选。两者都通过了 Linux Docker 的独立验收，复用这一轮 Windows CLI 的交付归档，无新增模型请求。 [常规样本](https://github.com/longfa/chainlesschain/actions/runs/48912610425/artifacts/16589422046) · [首次安装样本](https://github.com/longfa/chainlesschain/actions/runs/48912610425/artifacts/16590012733)

## 补跑候选的首轮验收

| 样本        | 候选失败位置                                                                                                 | 回执                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `verify-02` | 候选测试在 `verify-followup-02.test.js` 对空值调用 `Object.hasOwn`，出现 10 个非断言失败。                   | [候选验收](https://github.com/longfa/chainlesschain/actions/runs/48913586423/artifacts/16591177975) |
| `verify-11` | 候选的跨会话恢复断言未触发预期异常，另一用例写入后台交互日志时出现 `BackgroundInteractionPersistenceError`。 | [候选验收](https://github.com/longfa/chainlesschain/actions/runs/48913586423/artifacts/16592045479) |

## 修正后未通过的候选

| 样本                         | 独立验收结果                                                                                                                                 | 回执                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `verify-02`                  | 三个 GPT-6 型号的能力对象均不符合候选预期。                                                                                                  | [验收](https://github.com/longfa/chainlesschain/actions/runs/48919142855/artifacts/16594207085) |
| `verify-03`                  | 计价候选未检出独立行为对照中的变化。                                                                                                         | [验收](https://github.com/longfa/chainlesschain/actions/runs/48922305059/artifacts/16595886665) |
| `verify-04`                  | 修正耗尽模型轮次，交付中的请求桶断言仍期望两条记录，实际只有一条。                                                                           | [验收](https://github.com/longfa/chainlesschain/actions/runs/48919161802/artifacts/16593731719) |
| `verify-06`                  | 依赖准备恢复后，模型耗尽轮次时仍未产生可重启结果。独立验收中，候选期望后台任务完成，实际状态为失败，另一用例期望调用被拒绝但得到了正常返回。 | [验收](https://github.com/longfa/chainlesschain/actions/runs/48924479699/artifacts/16596315916) |
| `verify-09`                  | 候选的摘要格式和会话历史预期不匹配，历史前缀用例还调用了不存在的函数。                                                                       | [验收](https://github.com/longfa/chainlesschain/actions/runs/48922336812/artifacts/16595048438) |
| `verify-36`                  | 后台启动策略保存和恢复的两条用例均断言了不同的命令参数。                                                                                     | [验收](https://github.com/longfa/chainlesschain/actions/runs/48922336812/artifacts/16596016084) |
| `first-run-linux-jetbrains`  | 演化运行时对象未通过候选测试入口的类型校验。                                                                                                 | [验收](https://github.com/longfa/chainlesschain/actions/runs/48919274350/artifacts/16594391346) |
| `first-run-darwin-jetbrains` | 来源摘要不匹配用例断言返回 `null`，实际返回 `undefined`。                                                                                    | [验收](https://github.com/longfa/chainlesschain/actions/runs/48922336812/artifacts/16594913297) |

## 失败回执与产品修复的离线复验

8 个最终失败样本中，7 项在公开源码上运行候选测试时出现断言或夹具错误，`verify-03` 在公开源码上通过，但漏检独立计价行为对照。Windows 和 macOS 的 5 个失败样本在原生生成期间没有本地执行预检。Linux 的 `verify-04` 和 `verify-06` 都在剩余 4 个模型回合时收到修改稿仍失败的预检反馈，最终用满 60 个回合。Linux JetBrains 首装样本则在收到预检失败后，交付了与该失败回执摘要相同的文件。 [逐样本回执](results.json)

这 8 次修正生成共出现 70 次单文件检索参数错误，均由 `contextChars` 超过 1000 触发，原请求范围为 1100 至 3500 字符。按表中样本顺序，次数分别为 7、5、18、13、2、4、17、4。使用冻结项目源码及搜索当时的候选草稿，向修改后的 CLI 重放相同工具参数。66 次命中，4 次正常无匹配，70 次均完成。对同一命中比较，66 次有命中的搜索都比限定每侧 1000 字符返回了更多上下文。10 次返回了下一页匹配的位置。 [单文件检索回归](../../../../packages/cli/__tests__/unit/text-file-search.test.js)

CLI 现在接受按需指定的检索上下文，大段内容按页读取。8 次生成另记录了 33 个因循环恢复暂停的读取调用，回执没有保留被拒绝调用的参数。针对可验证的需要，回归用例覆盖恢复期间执行一次搜索命中给出的精确续读，以及同批次无关读取仍须经原有检查。超过 8 MiB 的文件可通过原始文本行、列游标分段读取。 [读取恢复回归](../../../../packages/cli/__tests__/unit/native-delivery-recovery.test.js)

对失败草稿的反馈保留候选文件位置并合并重复堆栈。启用保存草稿预检时，CLI 可以在修改后停止编辑或尝试结束时提前取得复验结果。VS Code 和 JetBrains 显示预检失败的位置和已知的长度差异。原生修正的工具调用和预检事件见生成归档。 [Windows VS Code](https://github.com/longfa/chainlesschain/actions/runs/48919142855/artifacts/16592949937) · [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/48919161802/artifacts/16593312118) · [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/48924479699/artifacts/16595773021)

本地验证通过 296 项 Vitest、267 项 Node 验收工作流回归以及 42 项 JetBrains JUnit 用例。Windows 跳过了仅适用于 Unix 的 FIFO 用例。本轮已发布版本的 36+9 独立验收仍为 37/45。 [修正回执回归](../../../../packages/cli/test-node/verify01-native-verified-repair.node-test.mjs) · [JetBrains 事件回归](../../../../packages/jetbrains-plugin/src/test/java/com/chainlesschain/ide/ChatEventsTest.java)
