# CLI 0.166.190 的 VERIFY01 36+9 验收

本轮使用 npm CLI `0.166.190`、Open VSX `0.37.226` 和 JetBrains Marketplace `0.4.240`。三份公开包绑定同一发布源 `bdba779cf3644753250d4c46a2368df1488cf6f9`。场次清单固定 LK 的 `gpt-6.2-sol`、供应商上下文策略、题目修订 17 和每个样本最多两次独立验收后纠正。36 道维护题与 9 项独立首装分别记账。[公开包回读](../../../cli/evidence/release190-public/publication.json) · [场次清单](../../../cli/verify01-package-sets/2026-12-17-lk-public190-errata17-v8.json)

## 宿主替换

首次运行的执行提交为 `5c3e5e1bb1a8816bee188a2e9ca074aa49b2c774`。macOS 任务未获分配宿主。取消这些任务前已确认原有 Windows 和 Linux 的 30 个交付工件都已上传。首次运行在取消过程中产出的独立回执也保留。原交付复验与替代场次的执行提交为 `28d02d5734a064f80261217130792a807ada2db4`。两提交之间只改动 JetBrains 的独立宿主冒烟测试，场次清单与验收逻辑一致。[首次运行](https://github.com/longfa/chainlesschain/actions/runs/50034930127)

| 原计划宿主与入口      | 实际宿主与入口                 | 槽位                                                                             | 回执                                                                            |
| --------------------- | ------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Windows，三个原生入口 | Windows 原交付，Linux 独立验收 | 原 Windows 15 项                                                                 | [原工件复验](https://github.com/longfa/chainlesschain/actions/runs/50045929077) |
| Linux，三个原生入口   | Linux 原交付，Linux 独立验收   | 原 Linux 15 项                                                                   | [原工件复验](https://github.com/longfa/chainlesschain/actions/runs/50045928954) |
| macOS CLI             | Linux CLI                      | `first-run-darwin-cli`、`verify-07`、`verify-16`、`verify-25`、`verify-34`       | [替换运行](https://github.com/longfa/chainlesschain/actions/runs/50045928865)   |
| macOS VS Code         | Linux VS Code                  | `first-run-darwin-vscode`、`verify-08`、`verify-17`、`verify-26`、`verify-35`    | [替换运行](https://github.com/longfa/chainlesschain/actions/runs/50045929242)   |
| macOS JetBrains       | Windows JetBrains              | `first-run-darwin-jetbrains`、`verify-09`、`verify-18`、`verify-27`、`verify-36` | [替换运行](https://github.com/longfa/chainlesschain/actions/runs/50045929051)   |

替换保留每个原始样本 ID、题目修订和公开包摘要。每个槽位只计一次。未获 macOS 宿主记录为环境中断，结果表中的替换宿主标识用于区分实际的平台覆盖。

## 首轮验收记录

截至 2026 年 12 月 17 日 20:42（北京时间），原始尝试与获准的替代宿主共留下 45 项回执。首个尝试有 28 项通过、10 项失败、7 项外部中断，按 38 项可计分结果计算为 73.7%。`verify-14` 的外部中断重跑通过，沿用同一槽位的首轮身份。其余外部中断仍待重跑结果。

| 首轮计入 `verify-14` 重跑后的类型 | 通过 | 失败 | 可计分 | 外部中断 |
| --------------------------------- | ---: | ---: | -----: | -------: |
| 普通维护                          |   24 |    8 |     32 |        4 |
| 独立首装                          |    5 |    2 |      7 |        2 |
| 合计                              |   29 |   10 |     39 |        6 |

截至该时点，首轮通过率为 74.4%。10 项有归因的失败均已进入同一原生入口的下一轮纠正。纠正凭证和分数仍待独立验收。

到 21:08，VS Code 替代首装的供应商重跑与 `verify-12` 的独立验收重跑均通过。首轮更新为 31 项通过、10 项失败、4 项外部中断。第一轮纠正已有 7 项独立结果，`verify-01`、`verify-08`、`verify-22` 和 `verify-31` 通过。Linux CLI 首装和 `verify-04` 已凭上一份失败回执进入第二轮纠正。公开版的 `verify-10` 仍保留 Windows 编辑故障结果。[Linux CLI 第二轮纠正](https://github.com/longfa/chainlesschain/actions/runs/50060476711)

到 21:15，外部中断均已补齐可计分回执。首轮最终为 32 项通过、13 项失败。已完成的第一轮纠正中有 6 项通过，其中包括 Windows JetBrains 首装。公开版累计通过 38 项。其余回执继续按原生入口和纠正轮次保留。

第二轮纠正中，`verify-04` 已通过，Linux CLI 首装仍因草稿对公开计价结果对象的断言失败。该首装已用完公开版允许的两次纠正。保留原场次分数，并在带有修正预检反馈的候选包上启动新的 Linux CLI 首装验收。[公开版第二轮回执](https://github.com/longfa/chainlesschain/actions/runs/50060476711) · [候选首装回放](https://github.com/longfa/chainlesschain/actions/runs/50065481799)

## 公开版结算

45 个槽位均已独立计分，累计 **42/45（93.3%）**。维护题通过 34/36，独立首装通过 8/9。首轮的 7 次外部中断按原槽位补齐回执，历史中断记录从通过率的分子和分母剔除。

| 阶段                 | 该轮可计分 | 该轮通过 | 累计通过 |
| -------------------- | ---------: | -------: | -------: |
| 首轮（含同槽位重跑） |         45 |       32 |    32/45 |
| 第一轮纠正           |         13 |        8 |    40/45 |
| 第二轮纠正           |          4 |        2 |    42/45 |

| 未通过的公开版槽位                        | 独立验收与工程结论                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-10`，Windows CLI                  | 第一次纠正触发原子写入 `EPERM`，暂存文件残留使交付越界。公开包该轮无法继续纠正。真实文件锁已在修复包上验证。 [公开版失败回执](https://github.com/longfa/chainlesschain/actions/runs/50047312339)                                                                                                                          |
| `verify-09`，Windows JetBrains 替代 macOS | 两次纠正均失败。最后一份草稿改了来源摘要却保留旧的条目规范摘要，输入先被规范化校验拒绝，未执行待测的来源匹配断言。现有 CLI 测试验证了有效条目与不匹配来源的两种路径。在主线运行历史、索引与分页相关回归，14 项通过。 [第二轮独立验收](https://github.com/longfa/chainlesschain/actions/runs/50053195383/job/154364486320) |
| `first-run-linux-cli`                     | 错误相对导入触发预检反馈缺失，修复已入主线。第二轮草稿仍因计价结果断言失败，两次纠正均已计分。 [第二轮独立验收](https://github.com/longfa/chainlesschain/actions/runs/50060476711)                                                                                                                                        |

## 已确认的触发样本

- `verify-10` 在 Windows CLI 的首轮交付中把写入初始记录后的首次索引查询当成热缓存。独立验收发现首次查询实际为 `rebuilt`。本地复现首次查询重建、第二次查询命中 `index`，两次返回同一页数据。已用原生 Windows CLI 和原始独立回执发起第一轮纠正。[首轮回执](https://github.com/longfa/chainlesschain/actions/runs/50034930127/artifacts/17109809787) · [纠正运行](https://github.com/longfa/chainlesschain/actions/runs/50047312339)
- `verify-10` 的第一轮纠正又触发 Windows CLI 的受限编辑故障。两次原子重命名返回 `EPERM`，生成目录多出两份同摘要的暂存文件。用本机 Windows 文件共享锁复现后，修复从同一份已验证的暂存文件重试替换，每次重试都核对原文件和暂存文件的身份与内容。实际锁释放后的回放成功且无暂存残留。并发修改原文件时，自动重试保留外部编辑。文件范围守卫回归在 Windows 通过 22 项。[失败工具回执](https://github.com/longfa/chainlesschain/actions/runs/50047312339/artifacts/17117386425) · [修复位置](../../../../../packages/cli/src/runtime/agent-core.js)
- `verify-01` 的首轮草稿把 LK 的旧目录估算来源写进了官方 OpenAI 端点的正对照。本地按公开包源码复核，官方端点返回 `official-model-docs`，LK 返回 `legacy-catalog`，两者都标记为未做运行时验证。纠正绑定原 Windows CLI 交付和单独运行的独立验收。[首轮验收](https://github.com/longfa/chainlesschain/actions/runs/50045929077/job/154286039390) · [纠正运行](https://github.com/longfa/chainlesschain/actions/runs/50052620435)
- `verify-11` 的首轮草稿在行为对照中让已有答复异常直接中止测试，验收未观察到针对所有权的断言失败。纠正沿用 Windows VS Code 和该次独立回执。[首轮验收](https://github.com/longfa/chainlesschain/actions/runs/50045929077/job/154286039422) · [纠正运行](https://github.com/longfa/chainlesschain/actions/runs/50053195504)
- `verify-14` 在 Linux VS Code 生成阶段收到 LK 流内 `upstream_error`，HTTP 状态为 200。Broker 记录 7 次请求、5 次完整用量和 1 次恢复。独立重跑已通过验收，计入同一槽位的首轮成绩。[中断回执](https://github.com/longfa/chainlesschain/actions/runs/50034930127/artifacts/17110455917) · [重跑验收](https://github.com/longfa/chainlesschain/actions/runs/50042905894)
- `verify-04` 的 Linux CLI 预检显示 Anthropic 计价样本误用了 OpenAI 的 30 分钟和 12 小时缓存写入字段。在冻结源码上复现，相同用量改用 Anthropic 的 5 分钟和 1 小时字段后成功计价。正式结果取独立验收回执。[首轮交付](https://github.com/longfa/chainlesschain/actions/runs/50034930127/artifacts/17109308949)
- `first-run-darwin-vscode` 已使用 Linux VS Code 替代。该替代运行在第 21 次请求收到 LK 流内 `upstream_error`，HTTP 状态为 200。重跑保留 Linux VS Code 入口与原首装槽位。[中断回执](https://github.com/longfa/chainlesschain/actions/runs/50045929242/artifacts/17114950327) · [独立重跑](https://github.com/longfa/chainlesschain/actions/runs/50049387716)
- `verify-09` 和 `verify-36` 的 Windows JetBrains 替代运行在第 11 和第 58 次请求收到 LK 流内 `upstream_error`。独立重跑沿用同一替代宿主和原样本 ID。[09 中断](https://github.com/longfa/chainlesschain/actions/runs/50045929051/artifacts/17114523860) · [36 中断](https://github.com/longfa/chainlesschain/actions/runs/50045929051/artifacts/17115168344) · [独立重跑](https://github.com/longfa/chainlesschain/actions/runs/50053195383)
- `first-run-darwin-jetbrains` 和 `verify-27` 的 Windows JetBrains 替代运行也在供应商请求阶段中断，分别沿用同宿主、同入口重跑。[首装重跑](https://github.com/longfa/chainlesschain/actions/runs/50053673971) · [27 重跑](https://github.com/longfa/chainlesschain/actions/runs/50054645932)
- `verify-12` 的候选已交付，独立验收在安装锁定依赖时因 npm 临时缓存文件冲突退出。保留候选并重做验收，无需再次调用模型。验收器已经增加针对临时缓存 `EEXIST` 的一次空缓存重试，持续出现同一错误时记录为基础设施中断。[设置回执](https://github.com/longfa/chainlesschain/actions/runs/50045929077/job/154286039454) · [仅重跑验收](https://github.com/longfa/chainlesschain/actions/runs/50054929358)

Linux CLI 首装交付使用了错误的相对导入。Vitest 能指出无法解析的模块与导入方，但原先的候选预检只返回测试文件和加载失败类别。已修正 CLI 预检，只在导入方是获准的候选测试文件时转达相对模块名，并验证绝对路径、包名和带查询参数的内容会被过滤。公开版的原始判定与纠正回执保留。[首轮验收](https://github.com/longfa/chainlesschain/actions/runs/50045928954/job/154286161367) · [同入口纠正](https://github.com/longfa/chainlesschain/actions/runs/50053754557)

带预检修复的候选包上，Linux CLI 首装顺利加载了测试。首轮草稿随后在模型能力目录中查找内嵌的 `pricingTerms.longContext`。目录确实包含 `gpt-6.1-terra`，该档位由共享 GPT-6 条件绑定到计价 API。直接调用 `lookupRate("openai", "gpt-6.1-terra")` 返回了 272,000 输入 token 的档位阈值。该首轮的另一项 LK 账单归一化断言通过。[候选首装回放](https://github.com/longfa/chainlesschain/actions/runs/50065481799)

第一轮纠正将 Anthropic 型号传给 OpenAI 的计价表，同时从聚合金额摘要读取仅在模型行提供的 `matched`。使用 LK 与 OpenAI 价表共有的 `gpt-6.1-terra` 单独核查，LK 离线账单保留净额 100 算力与退款 15 算力。两组各两次请求，各类 token 总数相同，重新分配用量后只有第二组跨阶梯。按内置费率独立计算，与聚合接口金额一致。固定未缓存输入并增加 1 个缓存 token 时，单次用量由 272,000 跨到 272,001。计价及模型定向回归共 38 项通过。[候选首轮纠正](https://github.com/longfa/chainlesschain/actions/runs/50065481799/job/154370368794)

候选包的 Linux CLI 首装已在第二轮原生纠正后通过独立验收，候选预检和文件范围检查均通过。复核回执与修复包清单摘要一致。本次是定向回放，公开版结算仍为 42/45。[候选第二轮独立验收](https://github.com/longfa/chainlesschain/actions/runs/50065481799/job/154377591459)

对照公开接口也复现了几处草稿假设差异。分段记忆提交的记录版本和存储版本独立递增，本地复现分别为 2 和 3。VS Code 的草稿图片视图返回数据和大小，磁盘文件名由存储层保管。分支历史投影已通过回调提供会话限定的能力，草稿再次包装该能力后触发了应有的校验。

Windows 锁冲突复现也用本地安装的候选 CLI 回放成功。候选打包源为 `3b4a79bacf64566756d58f11f7edea47002fbee4`，本地压缩包 SHA-256 为 `7403a83beea7a6444915072caf0b0e591d465b952cd4144a4e8aef16016d5c44`。安装后核对了执行模块的摘要。随后从同一提交完成 GitHub Actions 的三包构建，验证了归档和包内容摘要，托管 CLI 的执行模块与本地回放用的模块一致。候选回放与已发布包的 36+9 分数分别记录。[托管候选工件](https://github.com/longfa/chainlesschain/actions/runs/50057125579/artifacts/17121181594) · [候选场次清单](../../../cli/verify01-package-sets/2026-12-17-lk-candidate190-native-root-fixes-v8.json) · [Windows CLI 回放](https://github.com/longfa/chainlesschain/actions/runs/50062333997)

候选包 `verify-10` 的三份交付均通过文件范围检查。首轮和第一轮纠正交付摘要不同，两份草稿都在样本构造时把 104 字节的文件改成了 216 字节。第二轮草稿在分页对照中用每页 2 条读取 4 条记录，统一的辅助断言随后要求非整页末页。原题只要求至少一组缓存命中后的非整页末页。第二轮独立判定为草稿失败。用冻结项目、发布提交和主线字节一致的索引模块作工程对照，两次写入均为 65 字节并持有同一文件标识。冷查询重建，暖查询命中。覆盖写入后索引重建并返回新状态，删除后列表为空。[候选回放](https://github.com/longfa/chainlesschain/actions/runs/50062333997) · [候选第二轮独立验收](https://github.com/longfa/chainlesschain/actions/runs/50062333997/job/154364656188)

跨工作流的验收复跑还发现，纠正调度此前假定原生交付与独立验收在同一工作流。调度现在分别绑定原交付与独立验收的运行和提交，复核交付字节摘要后，才把经独立确认的失败反馈交给同一原生入口。发生环境中断时，可重跑原交付的独立验收，无需消耗候选纠正次数。[跨运行纠正回执](https://github.com/longfa/chainlesschain/actions/runs/50052620435)

## 三个未通过槽位的工程复验

用第二轮独立验收的两份原始错误回放 CLI 预检。`verify-09` 的条目摘要失效时，共用预检会指出规范化校验先于待测行为失败，VS Code 与 JetBrains 也会显示该原因。`verify-10` 的 `expected 0 to be greater than 0` 会在纠正反馈中保留两个数值及比较关系。回归覆盖了错误来源、非数值比较和附带任意文本的输入。原始回执的故障在工程回放中均已定位。[JetBrains 原回执](https://github.com/longfa/chainlesschain/actions/runs/50053195383/job/154364486320) · [Windows CLI 原回执](https://github.com/longfa/chainlesschain/actions/runs/50062333997/job/154364656188)

题目修订 18 给 `verify-09` 及对应的 `first-run-darwin-jetbrains` 首装明确了反例的两个摘要层次。修改来源摘要后，先重新生成条目摘要，再验证真实的来源拒绝行为。`verify-10` 明确只需一组缓存命中使用游标读到非空且不足一页的末页。其他阶段允许末页刚好填满，仍须核对全部公开字段、游标和合并结果。验收继续运行同一组基线和行为变异，既有回执绑定原修订。Windows 上相关的 CLI 索引、历史来源和原生交付回归共 149 项通过。[题目修订 18](../../../cli/verify01-project-revisions/2026-12-17-lk-task-edition-2-errata-18.json)

修订 18 的 Windows CLI 首轮草稿将无存活进程的 `running` 记录直接与分页输出比较。独立验收返回了 `lost`。工程复现确认，分页会按进程和心跳判定有效状态，`persist: false` 时也会在输出中显示 `lost`。工程回放另用终态夹具验证了实际新增、同文件等长修改、删除后的索引重建，以及缓存命中下的不足一页末页。修订 19 明确了分页的状态投影和原地写入条件。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/50091611873/artifacts/17135513834) · [题目修订 19](../../../cli/verify01-project-revisions/2026-12-18-lk-task-edition-2-errata-19.json)

Linux CLI 首装首轮草稿给 `claude-sonnet-4-5` 手工设置了 200,000 token 阈值，并绕过 `aggregateUsage` 自行建立分桶。冻结费率中的该型号没有长上下文阶梯。工程回放通过 `lookupRate` 核对费率，并验证 `aggregateUsage` 与 `priceRollup` 对两组相同总输入、不同请求级阶梯的结果。修订 19 把公开调用链同时写入 `verify-04` 和对应的 Linux CLI 首装，保留原有独立计价控制。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/50091651826/artifacts/17134368523)

### 候选包定向验收

使用构建 `50087161544` 的同一套候选安装包。修订 18 共复验四个槽位，首轮 1/4，通过后剩三项进入第一次纠正并通过 1/3，第二次纠正 0/2，累计 2/4。未通过的两项均有独立测试回执，无外部中断计入这些分母。[候选包清单](../../../cli/verify01-package-sets/2026-12-17-lk-candidate190-errata18-v8.json)

| 样本                         | 原生执行宿主与入口            | 修订 18 的最终结果                                                                                                                                                                                                                                                    |
| ---------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-09`                  | Windows JetBrains，替代 macOS | 首轮草稿多期待两条不在保留前缀中的消息。第一次纠正通过，击中四项来源与前缀变异。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/50091637193/artifacts/17140610619)                                                                                   |
| `first-run-darwin-jetbrains` | Windows JetBrains，替代 macOS | 首轮通过，击中同一组四项变异。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/50091637193/artifacts/17136293405)                                                                                                                                     |
| `verify-10`                  | Windows CLI                   | 第二次纠正仍将新增的无进程记录预期为 `running`，分页实际返回 `lost`。[第二次纠正](https://github.com/longfa/chainlesschain/actions/runs/50091611873/artifacts/17138292510) · [修订 19 复跑](https://github.com/longfa/chainlesschain/actions/runs/50100555527)        |
| `first-run-linux-cli`        | Linux CLI                     | 第二次纠正读取了用量归一化未提供的字段，计价也用了不符合公开返回结构的断言。[第二次纠正](https://github.com/longfa/chainlesschain/actions/runs/50091651826/artifacts/17138703054) · [修订 19 复跑](https://github.com/longfa/chainlesschain/actions/runs/50102897696) |

修订 19 的 `verify-10` 首轮草稿在初始状态中写入五条记录却断言只有四条。原 Windows CLI 入口纠正后通过独立验收，实际击中四项索引与分页变异，包括按文件名和大小误复用索引、缓存漏项及不足一页的末页漏项。[首轮回执](https://github.com/longfa/chainlesschain/actions/runs/50100555527/artifacts/17138667684) · [第一次纠正通过](https://github.com/longfa/chainlesschain/actions/runs/50100555527/artifacts/17141711853)

修订 19 的 Linux CLI 首装第一次纠正将计费用量放在 `assistant` 事件顶层，`aggregateUsage` 没有接收记录，后续读取了缺失的模型行。工程回放用同一模型和 token 用量验证了输入差异。原草稿形状的调用数为 0，使用 `token_usage` 与 `data.usage` 的调用数为 1，冻结费率成功匹配。[第一次纠正回执](https://github.com/longfa/chainlesschain/actions/runs/50102897696/artifacts/17144940296)

CLI `0.166.191`、VS Code `0.37.227` 和 JetBrains `0.4.241` 的候选工件已从同一提交构建并核对摘要。十三个公开 npm 依赖包的源码树、版本和归档摘要已核验。新版候选另有 Linux CLI 首装独立运行。[新版候选清单](../../../cli/verify01-package-sets/2026-12-18-lk-candidate191-errata19-v8.json) · [候选构建](https://github.com/longfa/chainlesschain/actions/runs/50108669735) · [新版首装](https://github.com/longfa/chainlesschain/actions/runs/50113546545)

新版候选的第一次 CLI CI 在审计 Windows 原子写入重试和原生验收独立回执绑定时，发现两项源码摘要沿用了旧版本。复核代码差异后更新了两项摘要和审查理由。本地同一审计命令重新识别了全部 88 个候选源码文件，分类完整。此记录只绑定审查后的源码字节。发布门禁另由 GitHub Actions 裁决。[第一次 CLI CI 审计](https://github.com/longfa/chainlesschain/actions/runs/50108656602/job/154503076352)

修订 19 的原 Linux CLI 首装在第二次纠正后通过独立验收，检出两项请求级计价变异与四项 LK 账单变异。至此，公开版未通过的三个槽位均有修复候选的独立通过回执。[Linux CLI 通过回执](https://github.com/longfa/chainlesschain/actions/runs/50102897696/artifacts/17145442672)

`0.166.191` 的同槽位单独抽样仍失败。第二次纠正稿把实际未越过阈值的一组请求预期为越过阈值，并从阶梯条款读取未定义的 `multiplier`，导致预期金额为 `NaN`。`0.166.191` 的完整 36+9 另行运行并保留原始结果。发布按指定提交的正式门禁执行，36+9 的通过率作为能力验收记录留档。[新版首装回执](https://github.com/longfa/chainlesschain/actions/runs/50113546545/artifacts/17149725639) · [新版完整 36+9](https://github.com/longfa/chainlesschain/actions/runs/50117061035) · [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50120276753) · [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50120289054)

## 0.166.191 完整候选验收

| 轮次       | 当轮通过 | 累计通过       | 外部中断 | 待验收 |
| ---------- | -------- | -------------- | -------- | ------ |
| 首轮       | 35/45    | 35/45（77.8%） | 0        | 0      |
| 第一次纠正 | 4/10     | 39/45（86.7%） | 0        | 0      |
| 第二次纠正 | 5/6      | 44/45（97.8%） | 0        | 0      |

最终为常规 35/36、首装 9/9。45 个槽位各计一次，macOS 替代槽位按报告保留原任务和实际宿主绑定。独立报告绑定候选包集合和任务修订 19，原公开版成绩仍按各自回执复现。[全量独立验收与回执摘要](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17159488870)

Linux CLI `verify-04` 的第二次纠正稿调用了未导出的 `aggregateSessionUsage`，两条计价断言在进入金额比较前即失败。独立复现使用 `session-usage.js` 的 `aggregateUsage` 和 `llm-pricing.js` 的 `priceRollup`，结果匹配冻结价表。该样本的独立失败回执摘要为 `sha256:227be4fd904458743a9b769146d44ab6e37af5ac7ba713f01b257be2372e4ee0`，保留两次纠正后的得分。[独立验收报告](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17159488870)

旧提交的 Windows 第 6 个单测分片中，Skill Registry 的 `after-pointer` 测试触发 90 秒门槛，记录耗时约 118 秒。本地同配置复跑分片通过 2,526 项，跳过 3 项。测试现用独立的初始化预算准备真实持久化存储，事务提前失败时返回实际错误，且始终等事务清理完成。修正后的专项测试 8/8 通过。修订提交仅包含验收笔记和测试修改，发布门禁重新绑定该提交。[原超时日志](https://github.com/chainlesschain/chainlesschain/actions/runs/50120276753/job/154569579960) · [新 CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50188463233) · [新 CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50188463289)

## 首轮复盘与下一轮修订

首轮得分为 35/45。逐份回看九个最终通过的纠正稿，并对照原先的独立失败判定。

| 样本                         | 最终通过的纠正确认了什么                                                                                                                                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `verify-01`                  | 固定同一 provider 和模型后只换端点，分别核对 `official-model-docs` 与该夹具的 `provider-default`。早先两个草稿轮流假定了默认窗口和旧目录来源。 [通过稿](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17158048122) |
| `verify-03`                  | 使用模型目录记录核对基础费率，分别验证实际计价和 LK 已折扣的单价。 [通过稿](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17158794398)                                                                             |
| `verify-06`                  | 保留真实 `addTask` 调用链，使用路由器公开的入站错误，并独立断言两个副作用均未发生。 [通过稿](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17153424174)                                                            |
| `verify-18`                  | 通过公开接口实际登记 PID 和未结算的进程树关闭证据。 [通过稿](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17157990749)                                                                                            |
| `verify-28`                  | 定位真正的问题字段，检查空占位选项、声明顺序及原生复选框值。 [通过稿](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17156782696)                                                                                   |
| `verify-35`                  | 核对备用后端返回的实际字段，同时保留准入失败禁止回退的对照。 [通过稿](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17155849231)                                                                                   |
| `first-run-win32-vscode`     | 价格核对来自目录，能力查询只断言其投影字段。 [通过稿](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17154259028)                                                                                                   |
| `first-run-win32-jetbrains`  | 分别核对日期别名及 Ark 第三方反例，按实际费率返回结构断言。 [通过稿](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17158244087)                                                                                    |
| `first-run-darwin-jetbrains` | 从另一合法记录取不同的来源摘要，重新归一化条目后才核对前缀拒绝。 [通过稿](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17159815817)                                                                               |

共同缺陷出在候选预检。Vitest 将导入调用转换成运行时表达式，旧过滤器只识别实现内部的普通方法调用。它把 `verify-04` 的错误简化成一条无法定位原因的行号；来源摘要格式错误以及近似金额和真假断言也失去了可操作信息。用原始回执通过同一分类器回放后，CLI 能给出导出检查和来源摘要格式提示，两个 IDE 能显示同样的分类，近似金额与真假断言保留安全的标量差异。检查继续限定在候选路径和公开错误种类。 [原始失败与修订 19 汇总](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17159488870)

失败交付的最后一次纠正使用了全部 72 次物理请求，其中 95 次文件读取、89 次搜索，发生了 29 次上下文压缩。提供商规划证据把 LK 自定义连接的 32,768 token 标为 `generic-default`，该数值是本地回退估算。当前记录还缺 LK 对该端点和型号的明确窗口上限。 [原生交付轨迹](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17158484742)

将 `verify-04` 原稿放回同一冻结源码的独立目录，工程回放复现了两条导入失败。仅换成实际导出的 `aggregateUsage` 后，两个金额预期仍为 `NaN`。原稿从查价结果读取了未返回的每 token 费率字段。按公开的每百万 token `in`、`out` 和缓存倍率独立计算后，原稿的三个场景均通过本地回放。原交付及其 44/45 独立成绩保持原样。 [原始交付](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17158484742)

修订 20 明确上述任务实际依赖的公开接口、字段和夹具前提，并将问题修订应用到复用任务的首装样本。独立验收规格、行为变异和交付路径与修订 19 相同。首轮达到 45/45 需要一份新运行的独立回执。 [题目修订 20](../../../cli/verify01-project-revisions/2026-12-18-lk-task-edition-2-errata-20.json)

### 修订 20 的独立首轮

新候选首轮为 **28/45（62.2%）**，其中常规任务 25/36、首装 3/9。45 项均已计分，外部中断和待计分均为 0。实际原生宿主分数为 Windows 9/15、Linux 11/15、macOS 8/15。上轮使用 15 个替代宿主。直接比较宿主与入口一致的 30 个槽位，修订 19 首轮通过 23/30，修订 20 首轮通过 20/30。 [本轮与独立回执](https://github.com/longfa/chainlesschain/actions/runs/50214438289) · [首轮收集与纠正计划](https://github.com/longfa/chainlesschain/actions/runs/50214438289/job/154941953754)

在原始 `verify-04` 草稿中，聚合和计价接口的导入及调用都已执行。草稿将 `{ total, byModel }` 聚合对象直接传给长度断言，预检只给了失败行号。`verify-03` 在精确型号查询返回空值后读取 `pricing`，Linux CLI 首装的计价断言拿到 `undefined`。使用原始独立回执复现三处丢失的原因。共用预检现能区分没有 `length` 的值、空值属性访问和缺失的数字结果。CLI、VS Code 和 JetBrains 会显示相应类别，反馈不包含测试数据中的属性名、原始对象或私有调用栈。该工程复放与本轮原生独立结果分别记录。

## 同期 JetBrains 宿主回归

Linux 上的 IntelliJ IDEA 2025.2 宿主测试在两阶段启动之间等待会话 ID 落盘失败。JetBrains 可能合并同一项目的异步 Save All 请求，调用返回时还无法确认会话已落盘。测试改用平台在关闭项目时使用的同步设置保存路径，显式检查保存结果与磁盘上的会话 ID，再运行重启后的会话恢复验证。首次修正还暴露了 Java 泛型推断导致的字符数组转换错误，已改为按对象读取保存状态。提交 `28d02d5734a064f80261217130792a807ada2db4` 的原宿主复测通过。[原失败](https://github.com/chainlesschain/chainlesschain/actions/runs/50033186116/job/154240766407) · [复测](https://github.com/longfa/chainlesschain/actions/runs/50043346693/job/154271359231)
