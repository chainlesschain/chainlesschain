# VERIFY01 勘误六独立验收回放

勘误六更新 `verify-05`、`verify-08`、`verify-11` 的题面和独立验收控制，并同步更新 `first-run-linux-vscode` 和 `first-run-darwin-vscode`。冻结源码为 `880aa659c923a313bf682a87a854adaa36b76866`。上一批正式结果为 34/45，原题和回执继续按原身份核对。[勘误六注册](../verify01-project-revisions/2026-12-13-lk-task-edition-2-errata-6.json) · [上一批正式结果](./verify01-release186-campaign-20261212.json)

| 样本        | 上一批验收回执 | 此次通过公开接口复现的遗漏                                                                                         |
| ----------- | -------------- | ------------------------------------------------------------------------------------------------------------------ |
| `verify-05` | `16623296213`  | 同时配置 API 和已安装的外部 CLI。新增三个独立对照分别复现混合路由被拒、外部 CLI 被标为可调度、API 被标为不可调度。 |
| `verify-08` | `16622980362`  | 创建两条分支并读取恢复后的完整显示正文。新增两个对照分别破坏继承正文、隐藏分支新增消息。                           |
| `verify-11` | `16625180810`  | 持久化后重载两个会话的不同答案，再重复提交已完成回复。新增两个对照分别丢失重载后的答案、再次交付已处理回复。       |

Windows 工程回放从冻结提交提取 `packages/cli/src` 及其包清单，核验 1,632 个 Git 文件对象，复用本地依赖。冻结源码与当前工作区均通过 `node --test packages/cli/test-node/verify01-errata-six-behavior.node-test.mjs`，各为 15/15，含三个正常对照、四个既有缺陷对照、七个新增缺陷对照和外层测试。每个缺陷对照只触发对应断言。七个新增对照均满足原有断言，复现了验收缺口。该工程回放用于检查验收有效性，下一批的正式原生验收另行产生回执。[回放脚本](../../../../packages/cli/test-node/verify01-errata-six-behavior.node-test.mjs)

计划摘要为 `sha256:c4439889b6b8a326f84a4ddc0feb24a1a42ec48620dbcad98ac275fbdfe63601`。独立验收规格摘要为 `sha256:df2488c94a6a660d9b6251538c5f15c1662a448033aa9f01184dc31f94136d34`。勘误五仍可生成其原有验收规格摘要 `sha256:72227639f51ce6c6c8a49251f72108becde5965349b1cf139d5f0a0a424b20c7`。生成的 `verify-34` 检查嵌入各自注册的计划，检查逻辑一致。

首次托管预检在读取冻结提交的 `windows-sandbox-adapter-temp-root.js` 时中断。预检工作区使用浅检出，缺少该 Git 对象。涉及真实冻结对象的验收包测试移到使用完整历史的 CLI CI，题面绑定仍在原预检验证。这次中断发生在模型调用前，计分和修正次数均为零。[预检日志](https://github.com/longfa/chainlesschain/actions/runs/48998264622/job/150708556752)

`first-run-darwin-cli` 在 Linux CLI 上用完 60 个模型轮次。全部请求已结算，原始交付留下了一份仅有测试辅助函数的草稿。冻结源码上的 Vitest 工程回放以状态 1 退出，报告 0 个测试和原交付路径的 `No test suite found in file`。修正入口现在认定这类明确的独立拒绝可以作为修正依据，并继续核对基线、原生终端、结算、精确文件摘要及独立回执。依赖加载错误、进程中断和其他文件的失败仍不能授权修正。工程回放单独记录，正式结论以独立验收为准。[原始交付运行](https://github.com/longfa/chainlesschain/actions/runs/48998696751) · [原始交付产物](https://github.com/longfa/chainlesschain/actions/runs/48998696751/artifacts/16627753088)

首次 npm 专用 CLI CI 在 Ubuntu 单测分片发现发布契约的预检清单少了新增回放。契约已同步实际执行清单。原有失败回执保留，发布门禁由修正后的精确提交重新运行。[原门禁失败日志](https://github.com/longfa/chainlesschain/actions/runs/48998123784/job/150717202034)

`verify-02` 的 LK HTTP 流返回了两次 `upstream_error`。第 58 次请求和第 59 次重试都收到 HTTP 200 外层响应，但都没有成功结算，终态为 `DIAGNOSTIC_LK_PROVIDER_ERROR`。汇总器已将这种供应商流中断纳入排除规则，要求供应商阶段和未结算用量相匹配。独立重试仍使用 Windows VS Code 入口。[原生交付产物](https://github.com/longfa/chainlesschain/actions/runs/48998697662/artifacts/16629771236)

`verify-26` 在 Linux VS Code 替代入口的第 14 轮收到对草稿 `2797dcb8…` 的失败反馈。到第 58 轮已有新草稿 `51e93522…`，但后续预检仍沿用较早的记录。第 60 轮才保存正确的 `b5beda64…`，原生终态为 `error_max_turns`。这份最终草稿通过独立基线、候选测试和两个行为对照，原生交付仍未通过。后续候选采用新的可选恢复策略，按最新摘要在结束前进行有限复检，并保留 v6 的原始判定。[原生交付](https://github.com/longfa/chainlesschain/actions/runs/48998697463/artifacts/16628889476) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/48998697463/artifacts/16630729686)

`verify-34` 重试交付的首稿按仓库用例中的 1+1 示例列数，并说明实际计划保留各类全部样本。第一次修正的文档分别记录指纹成功退出 0、摘要不匹配退出 1、无观察报告退出 2。旧解析把示例数值当成实际计划总数，并把其他命令的退出码误当成无观察报告的退出码。修正后的解析只接受明确限定范围且数值一致的示例和退出场景。两份原文按回执摘要复放均通过内容检查，原回执保留。正式复验重用首稿的原生交付，无模型调用。[首轮验收](https://github.com/longfa/chainlesschain/actions/runs/49000708764/artifacts/16631388545) · [第一次修正验收](https://github.com/longfa/chainlesschain/actions/runs/49000708764/artifacts/16631599787)

修正后的托管验收对 `verify-34` 原首稿给出 **1/1 通过**。源交付提交为 `d7c3b19f52093f56b09d616c1b402a41c991ef94`，验收提交为 `37a2098d93c58133e80983d898b6207d67e14741`，验收回执为 `sha256:bbb757fe657bd0d4338073614031d06abeb361dbed229205ab25b13c9fb509f1`。这是同一候选和同一交付的独立复验，未使用候选修正次数。原评分和回执按原验收提交保留。[复验产物](https://github.com/longfa/chainlesschain/actions/runs/49011657159/artifacts/16633489009)

`first-run-linux-cli` 的两个早期预检各自绑定当时的草稿。第 57 轮草稿仍要求超过 100,000 token 阈值的请求分桶同时等于 80,000，第 58 和 59 轮未修改草稿。第 60 轮才保存正确稿，摘要为 `sha256:517e7689aa5c479696314553abd8db016cb5063b70252aaaf6607e36b1a16db8`。冻结源的独立回执记录基线 22/22、候选 2/2、行为对照检出 2/2，原生流程用尽轮次。v7 可在还剩两轮时对已修改的当前草稿复验并返回实际失败原因。仍需在原生入口验证修正与终稿能否在预算内都完成。[原生交付](https://github.com/longfa/chainlesschain/actions/runs/48998697619/artifacts/16630505209) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/48998697619/artifacts/16631752373)

`verify-11` 首稿的第二个测试先在内存中添加记录，再把已修改的快照传给从当前持久化状态开始的更新函数。独立验收因此收到 `INTERACTION_JOURNAL_STALE`。冻结实现的会话绑定和过期快照保护符合题意。当前 Windows 基线的 17 个交互日志测试均通过。该首稿失败归于候选测试的初始化，后续修正仍由原生入口提交并接受独立验收。[首稿](https://github.com/longfa/chainlesschain/actions/runs/48998697662/artifacts/16629288112) · [验收](https://github.com/longfa/chainlesschain/actions/runs/48998697662/artifacts/16633409125)

v7 候选的 `verify-26` 首次执行在启动隔离预检时中断，原因为 `pin the candidate preflight checker image`。工作流原先只为 v4 至 v6 导出镜像 ID。提交 `88e25400a212b2842a3699b9ccbda2e0533ee68b` 改用运行时的同一策略判断，新增的测试直接执行工作流步骤，并核对 v3、v6、v7 的镜像选择。原触发没有模型请求或候选修正。新执行使用相同候选包、问题、计划和原生入口，Linux 批次重试各计划样本只计一次。[中断产物](https://github.com/longfa/chainlesschain/actions/runs/49014006002/artifacts/16634172179) · [修复后的执行](https://github.com/longfa/chainlesschain/actions/runs/49015862617)

旧候选的 macOS JetBrains 样本在 Windows 原生入口完成第一次修正交付。下表四份回执的候选摘要均与原生保存记录一致，冻结基线均通过，候选在基线源码上失败。第二次修正仍由原生入口执行。

| 样本                         | 冻结基线 | 第一次修正的失败原因                                                                                                                                                                |
| ---------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-09`                  | 13/13    | 测试把原地更新的 `compact()` 当成返回历史对象的操作，在读取 `entries` 时出错。[回执](https://github.com/longfa/chainlesschain/actions/runs/48998697431/artifacts/16635180869)       |
| `first-run-darwin-jetbrains` | 13/13    | 修改来源摘要后仍使用旧的外层内容摘要，公开接口在验证内容时已拒绝。[回执](https://github.com/longfa/chainlesschain/actions/runs/48998697431/artifacts/16634949081)                   |
| `verify-27`                  | 14/14    | 测试使用不符合格式的草稿键，五个断言都在重载前被草稿身份校验拦下。[回执](https://github.com/longfa/chainlesschain/actions/runs/48998697431/artifacts/16635587532)                   |
| `verify-36`                  | 14/14    | 四项候选测试通过三项。剩余测试对未设置输出上限的配置断言版本 2，冻结实现使用版本 1。[回执](https://github.com/longfa/chainlesschain/actions/runs/48998697431/artifacts/16634839227) |

v7 的 Windows VS Code `verify-11` 首稿通过冻结基线 17/17 和候选 1/1。在检查已完成记录不会重返待处理项时，回放进入候选测试，公开恢复操作抛出 `already settled`，其后的断言未执行。原始独立回执仍为非断言失败。修正规则现在要求原基线和候选结果、缺陷对照源码的语法检查、完整 Vitest 记录和候选调用位置都可复核，才允许同一原生入口修正这一情况。原稿和独立回执摘要均保持原值，通过条件仍要求独立断言。35 项相关测试和原两份归档绑定检查均通过。[原生交付](https://github.com/longfa/chainlesschain/actions/runs/49014271477/artifacts/16634928921) · [独立回执](https://github.com/longfa/chainlesschain/actions/runs/49014271477/artifacts/16639917752)

v7 的 Windows JetBrains 首装在第 59 轮首次保存候选，第 60 轮回读后到达轮次上限。候选测试通过 8/8，独立验收发现精确价格条目的缺陷对照未被检出。工程回放也得到相同结果。修正规则现在要求 JetBrains 原始检查点的字节与独立运行的候选一致，原生恢复和用量结算有效，缺陷对照的完整测试报告可复核，才允许此类候选交回原入口。原生终态和原独立回执均保留。包含此项的 36 个相关测试和两组原归档绑定检查均通过。[原生交付](https://github.com/longfa/chainlesschain/actions/runs/49014271477/artifacts/16637354816) · [独立回执](https://github.com/longfa/chainlesschain/actions/runs/49014271477/artifacts/16640251621)

v7 的 `first-run-darwin-cli` 在 Linux CLI 用完 60 个模型轮次。第 12 条物理请求超时且用量未知，第 13 条请求对完全相同的原始和实际请求体完成重试。两条均留在 62 条物理请求记录中，另有一条语义压缩用量。独立回执指出候选误要求相邻分页互相重复边界消息。修正规则现在核对 JSON 超时响应、紧随其后的原请求重试以及响应和用量记录，再验证相同候选确实被独立拒绝。超时费用仍记为未知，模型轮次上限保持 60。[原生交付](https://github.com/longfa/chainlesschain/actions/runs/49015862785/artifacts/16638944957) · [独立回执](https://github.com/longfa/chainlesschain/actions/runs/49015862785/artifacts/16639424800)

v7 的 Windows JetBrains `verify-30` 通过冻结基线 21/21 和候选 4/4。运行缺陷对照时，四个候选用例均在公开图像检查调用处抛出业务异常，候选未显式断言该调用可以成功。执行记录和候选位置均已核对，可以用原始拒绝回执交回同一入口。修正仍必须通过独立测试和缺陷对照。两个新增条件及前两次修正规则共通过 38 项相关测试，并用四组原始归档重新核对修正资格。[原生交付](https://github.com/longfa/chainlesschain/actions/runs/49014271477/artifacts/16638518274) · [独立回执](https://github.com/longfa/chainlesschain/actions/runs/49014271477/artifacts/16640371305)

v7 的 Linux JetBrains `verify-33` 在原生 UI 准备时遇到 Maven Central HTTP 429，失败在 `compileUiTestJava` 解析 `uiTestCompileClasspath` 依赖时发生。原运行尚未调用模型。准备阶段的重试规则已包含这条依赖路径，并沿用原有截止时间和退避。已用原始日志回放，仍将其他编译失败以及非受信任源的错误保留为各自的失败。原中断不占计分及候选修正次数。[原生准备记录](https://github.com/longfa/chainlesschain/actions/runs/49015862591/artifacts/16640088464)

`verify-33` 的基础设施重跑在更早的 Gradle 项目配置阶段结束。固定版本的 wrapper 已启动，根项目 classpath 的三次解析均遭 HTTP 429。三份原始日志的摘要与引导记录一致，未进入模型执行。在 Linux 原生 JetBrains 专用缓存未命中时，工作流现在用与 IDE 构建相同的 Java Action 查询完全匹配的 Gradle 缓存，并把 wrapper 和模块依赖复制到隔离的 Gradle 目录。固定版本的引导和独立验收仍正常执行。[重跑引导记录](https://github.com/longfa/chainlesschain/actions/runs/49031564390/artifacts/16642163211)

v7 的 `verify-34` 原首稿用带引号的 POSIX 命令替换捕获计划指纹，输出指纹供核对，再用同一个变量运行报告。旧解析没有识别带引号的捕获形式，并把明确限定在摘要不匹配和已记录基线上的退出码当作无观察报告的退出码。修正后验收器能辨识这两种场景，仍只分析文档中的命令并运行固定的核验脚本。首稿按摘要复放通过解释检查。原工作流已生成一份修正稿，其原始回执保留。重新核对首稿的独立验收不调用模型。[原首稿](https://github.com/longfa/chainlesschain/actions/runs/49015862785/artifacts/16638914965) · [原验收](https://github.com/longfa/chainlesschain/actions/runs/49015862785/artifacts/16640582118) · [修正稿](https://github.com/longfa/chainlesschain/actions/runs/49015862785/artifacts/16640807496)

`verify-34` 的独立复验通过，复验和原始错误回执绑定同一原生交付摘要 `sha256:2f02108d5c3ed8943fd5d88c6d3d72d9efe1954b809b7efc8c2899ad98d28e79`。更新后的本轮统计以原稿复验为准。先前按错误拒绝生成的修正稿及其回执仍可查询。[独立复验](https://github.com/longfa/chainlesschain/actions/runs/49032427226/artifacts/16642122455)

Linux JetBrains 首装的 `verify-06` 在 31 轮模型回复和一次上下文压缩后触发重复读取保护。请求全部结算，27 字节的占位符没有改动。回放确认重复的搜索命中仍附有后续精确读取建议，轨迹没有请求丢失的分页。该样本计为可归因失败，没有可交回原生入口的候选稿。同题的 Linux JetBrains 维护样本有独立拒绝稿，原因是选用了路由器不认可的后端类型，并替换了分解路径没有调用的 `_chat`。[首装交付](https://github.com/longfa/chainlesschain/actions/runs/49015862591/artifacts/16639424619) · [首装验收](https://github.com/longfa/chainlesschain/actions/runs/49015862591/artifacts/16642245436) · [维护验收](https://github.com/longfa/chainlesschain/actions/runs/49015862591/artifacts/16641333783)

下一轮 `verify-06` 和对应首装的题面列出实际路由实现，明确用两个独立配置验证类别，并把离线依赖绑定到分解实际执行的调用点。既有准入顺序、通知断言和独立验收规格保持原合同。[注册勘误](../verify01-project-revisions/2026-12-13-lk-task-edition-2-errata-7.json)

Linux VS Code `verify-23` 在轮次用完前保存了 3,446 字节的候选。独立基线通过 30/30，候选读取冻结报告没有定义的 `platforms.linux` 后抛出 `TypeError`。Linux CLI 首装的价格候选也已落盘，基线通过 22/22，候选把长上下文缓存和输出单价用于所有请求，两条断言失败。两份候选都通过修正规则对原稿与失败回执的检查，可以分别交回各自的原生入口修正。[`verify-23` 回执](https://github.com/longfa/chainlesschain/actions/runs/49015862591/artifacts/16641292500) · [Linux CLI 首装回执](https://github.com/longfa/chainlesschain/actions/runs/49015862591/artifacts/16641172780)

`verify-09` 首装的原稿和第一次修正都把两份投影改成相同来源摘要，然后期待回放成功。冻结实现从实际权威历史推导摘要。调用公开接口复放时，原历史的匹配记录可恢复至位置 2，仅修改一个或两个投影对象均返回 `null`，使用实际变更后的历史重新生成匹配记录可再次恢复至位置 2。维护样本第一次修正还在更改来源后沿用了旧外层摘要，归一化按合同拒绝。第七版勘误把权威历史和投影对象写清楚，并明确要重新计算修改后的记录摘要。两处入口使用同一修订，保留原验收规格、原回执及原分数。[首装首轮回执](https://github.com/longfa/chainlesschain/actions/runs/49014272339/artifacts/16637719459) · [首装第一次修正回执](https://github.com/longfa/chainlesschain/actions/runs/49014272339/artifacts/16642163313) · [维护回执](https://github.com/longfa/chainlesschain/actions/runs/49014272339/artifacts/16641469949) · [注册勘误](../verify01-project-revisions/2026-12-13-lk-task-edition-2-errata-7.json)

Linux VS Code 替代入口的 `verify-08` 第一次修正在合并的依赖安装与宿主下载步骤停留超过 20 分钟。取消前的 GitHub 记录显示，原生任务步骤仍未启动。工作流现在把固定版本的驱动依赖和宿主下载拆成两个有期限的步骤，以便区分中断位置。原生首稿和独立拒绝继续作为同一修正的输入。[原始验收](https://github.com/longfa/chainlesschain/actions/runs/49015862535/artifacts/16641615209) · [准备停滞的作业](https://github.com/longfa/chainlesschain/actions/runs/49015862535/job/150820313907)

第七版题面的 `verify-08` 再次中断时，分开的准备日志显示首个下载被中止，随后同一固定版本已下载解压，准备进程仍未退出。原生任务没有启动。单独的下载进程现在在安装完成并核对可执行文件后退出。用保留活动句柄的下载替身复现了旧命令的停滞，并验证新命令在安装成功、下载失败和找不到可执行文件时都返回正确退出状态。[宿主准备作业](https://github.com/longfa/chainlesschain/actions/runs/49037138604/job/150836539234)
