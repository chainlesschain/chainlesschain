# VERIFY01 第十一版失败样本验证

先验证仍失败的项目和复用相同题目的待计分项。六个目标样本均有独立通过回执后，再启动完整的 36+9。生成使用 LK 聚合平台的 `gpt-6.2-sol`，独立验收规格沿用第十版。第十一版计划摘要为 `sha256:3c1ff5f03d9023d2e98c616165af015e055de6e82dbfb64388ed883c33218ece`。 [第十一版登记](../../verify01-project-revisions/2026-12-15-lk-task-edition-2-errata-11.json) · [原轮和补测](../verify01-task-edition-2-errata-9-20261215/reconciliation.md) · [第十版结果](../verify01-task-edition-2-errata-10-20261215/reconciliation.md)

| 原样本                                    | 工程回放与登记修正                                                                                                                                                                                                                                                    | 触发回执                                                                                                                                                                                              |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-03`、`first-run-win32-jetbrains`  | Astra 6.3 按冻结接口修正两份末轮草稿，共通过 13/13 并检出 18/18 项变异。明确测试文件的相对导入、费率返回字段、估算参数和 Ark 最后一段的归属。                                                                                                                         | [常规题](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16861932788) · [首装](https://github.com/longfa/chainlesschain/actions/runs/49489396431/artifacts/16860359695)   |
| `verify-07`                               | 回放复现早页和晚页的边界比较反向。修正比较顺序并明确页内序号递增、早页前置和晚页后置的公开行为。                                                                                                                                                                      | [原交付](https://github.com/longfa/chainlesschain/actions/runs/49419426464/artifacts/16828785351)                                                                                                     |
| `first-run-linux-jetbrains`               | 候选注入的路由未被 Orchestrator 使用，两组配置都落到自动探测。Astra 6.3 改用实际的 `agentRouter`、注册后端及已有离线入口夹具，原稿 0/2 修正后 2/2，检出 1/1 项变异，冻结基线 31/31。题目保持原行为，执行提示补充注入位置。第一次原生修正在 Gradle HTTP 429 阶段中断。 | [首轮](https://github.com/longfa/chainlesschain/actions/runs/49467332230/artifacts/16846756301) · [修正中断](https://github.com/longfa/chainlesschain/actions/runs/49467332230/artifacts/16847855343) |
| `verify-09`、`first-run-darwin-jetbrains` | 首装候选调用不存在的 `rewindFromItems`，并在负例同时改动正文和来源证据。Astra 6.3 按 `snapshot`、`compact`、`branchPrefix` 回放，只改来源摘要并重建条目完整性，冻结基线 13/13、修正稿 1/1、检出 1/1 项变异。普通题与首装同步采用同一接口说明。                        | [普通题复跑](https://github.com/longfa/chainlesschain/actions/runs/49468454555) · [首装替代回执](https://github.com/longfa/chainlesschain/actions/runs/49467315652/artifacts/16848982638)             |

四份 Astra 修正稿 SHA-256 依次为 `952185940e434449565e06781990256cc55b2105143aa502989e891d0f685a68`、`2ef3dad87b1778fb8d57d1e8d18bace2c584b8e82fcf35c424192daecc63f30a`、`6049e87ca11e153debc7245a98706df082f150f1881494281b72d77bb9c5cd0d` 和 `550d2040e6c9196220600ce4ebc20507449547d8f8ebe9fbbc8acf0b18ef4960`。工程回放和原生分数分别记录。

第十版 `verify-03` 二修中断后用同一题目和包重试。LK 再次返回 `DIAGNOSTIC_LK_PROVIDER_ERROR`，35 次已开始请求中 33 次有完整用量，宿主未记录成功终态。残留草稿仍有 Ark 反例费率断言错误，作为诊断保留。第十版已经独立计分的失败仍有效。 [重试验收回执](https://github.com/longfa/chainlesschain/actions/runs/49535285046/artifacts/16878073339)

第十一版使用 CLI 0.166.189 候选包与同一构建中的 VS Code 0.37.224 和 JetBrains 0.4.238。候选源码为 `837f6ead9a992dbcbca2d2e955279f69adea59fb`，CLI 包摘要为 `sha256:984d5d21917f2c24fef007cb40b7c2dc1f2bcb5c3e96838038e5c5733851d981`。GitHub Actions 从原构建制品回读后核对了三份包的长度和 SHA-256。Linux 原生入口启用已隔离的保存稿测试反馈，最终成绩由独立验收判定。 [构建制品](https://github.com/longfa/chainlesschain/actions/runs/49541145197/artifacts/16879579128) · [回读](https://github.com/longfa/chainlesschain/actions/runs/49544981512) · [候选包登记](../../verify01-package-sets/2026-12-15-lk-candidate189-task-edition-2-errata-11.json)

| 复测入口                   | 原样本                                    | 独立验收运行                                                              |
| -------------------------- | ----------------------------------------- | ------------------------------------------------------------------------- |
| Windows JetBrains          | `verify-03`、`first-run-win32-jetbrains`  | [运行](https://github.com/longfa/chainlesschain/actions/runs/49546476454) |
| Linux CLI 替代 macOS       | `verify-07`                               | [运行](https://github.com/longfa/chainlesschain/actions/runs/49546477370) |
| Linux JetBrains 替代 macOS | `verify-09`、`first-run-darwin-jetbrains` | [运行](https://github.com/longfa/chainlesschain/actions/runs/49546477095) |
| Linux JetBrains            | `first-run-linux-jetbrains`               | [运行](https://github.com/longfa/chainlesschain/actions/runs/49546477441) |

Linux 上替代 macOS 的 JetBrains 首装在模型调用前因 Gradle 配置失败而中断。保持同一个候选包、题目、样本 ID 和 Linux 入口补跑一次。补跑已通过 Gradle 准备阶段，第一个中断仍保留在原记录中。 [Gradle 回执](https://github.com/longfa/chainlesschain/actions/runs/49546477095/artifacts/16881479332) · [首装补跑](https://github.com/longfa/chainlesschain/actions/runs/49547973443)

`verify-09` 在 Linux JetBrains 替代入口首轮取得独立通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/49546477095/artifacts/16885365492)

`verify-07` 在 Linux CLI 替代入口首轮通过。macOS JetBrains 首装的 Linux 补跑也在首次有效交付中通过，原 Gradle 中断与结果保持独立。 [分页回执](https://github.com/longfa/chainlesschain/actions/runs/49546477370/artifacts/16883932473) · [首装补跑回执](https://github.com/longfa/chainlesschain/actions/runs/49547973443/artifacts/16885136236)

Windows JetBrains 常规计价原稿通过 3/8，主要是 Haiku、Opus、Seed 与 Doubao 的费率或匹配键断言错误。首装原稿的六个反例通过，但缺少独立精确型号和受支持别名的正例，两个相应变异仍能存活。Astra 6.3 修正这两份当轮原稿后通过 16/16，检出 18/18 项变异。独立原生首轮的两项失败保留。 [常规题回执](https://github.com/longfa/chainlesschain/actions/runs/49546476454/artifacts/16885723259) · [首装回执](https://github.com/longfa/chainlesschain/actions/runs/49546476454/artifacts/16885553472)

Linux JetBrains 后台路由首装的 72 次请求均有完整用量。保存稿预检找出未绑定的 `TASK_STATUS`，独立验收还复现了注入的分解回调未被真实路径调用。模型到最后一次请求才定位到两个原因，后续保存稿修正请求被诊断额度拒绝，原尝试待计分。单样本重试给这项保留 96 次请求，继续使用服务商上下文、同一候选包和第十一版验收，并提示检查冻结集成测试已有的离线注入夹具。 [原生交付](https://github.com/longfa/chainlesschain/actions/runs/49546477441/artifacts/16885749297) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/49546477441/artifacts/16886120549) · [单样本重试登记](../../verify01-package-sets/2026-12-15-lk-candidate189-retry-verify06-errata-11.json)

Astra 6.3 用原始独立回执复现了修正反馈遗漏。旧反馈只给出首装一修的前四个公开失败，漏掉第 48 行的 Ark 费率，还将常规题中来自不同调用行的相同断言合并。显式启用的新反馈带上公开用例名、候选助手位置和调用位置，按原有总长度预算传递更多独立失败。复放通告包含首装五条公开失败及常规题两处调用行，隐藏变异阶段依然只提供已有判定。 [首装一修回执](https://github.com/longfa/chainlesschain/actions/runs/49546476454/artifacts/16888795877) · [常规题一修回执](https://github.com/longfa/chainlesschain/actions/runs/49546476454/artifacts/16888726028) · [新反馈配置](../../verify01-package-sets/2026-12-15-lk-candidate189-errata11-public-failure-callsites.json)

后台路由首装在单样本重试中完成交付并独立通过。Windows JetBrains 两项原生二修完成交付，但独立验收仍失败。截至这两轮结束，六个定向槽位已有四项独立通过。 [后台路由补跑回执](https://github.com/longfa/chainlesschain/actions/runs/49558607056/artifacts/16893307316) · [常规计价二修](https://github.com/longfa/chainlesschain/actions/runs/49546476454/artifacts/16892579002) · [计价首装二修](https://github.com/longfa/chainlesschain/actions/runs/49546476454/artifacts/16892264185)

新的公开失败反馈在计价和后台路由的七份已下载失败回执上回放，保留了调用位置和额外断言。回归测试还验证了同一位置、同一标题而实际差异不同的断言，以及超过八条时的省略说明。两项 Windows JetBrains 计价使用此反馈策略重新进行定向验证。 [定向复测](https://github.com/longfa/chainlesschain/actions/runs/49566768188)

定向复测中，Windows JetBrains 的常规计价 `verify-03` 首轮独立通过。首装 `first-run-win32-jetbrains` 的 72 次请求均收到完整用量，模型执行了 89 次读取和 86 次搜索，未写入交付文件。最后一次响应以文本结束，独立验收没有拿到完整交付。旧候选的六个定向样本已有五项独立通过，首装仍待验证。 [常规题验收](https://github.com/longfa/chainlesschain/actions/runs/49566768188/artifacts/16895954696) · [首装原生交付](https://github.com/longfa/chainlesschain/actions/runs/49566768188/artifacts/16895847836) · [首装验收](https://github.com/longfa/chainlesschain/actions/runs/49566768188/artifacts/16897170768)

首装的最后一次请求为五个文件发送了 16 条读取进度摘要。CLI 提交 `a93eb33ee3661e87cdc99a6fbef99e7e59d6a670` 在构建发给服务商的请求时合并独立的历史进度，保留每个文件最新的分页位置。离线回放了全部 72 次请求，其中 61 次缩小，最后一次的读取进度摘要由 12,974 字符降至 1,907 字符。原始历史和工具调用组逐条核对一致。常规回归通过 101/101，默认和 canonical 模式的模拟服务商均收到了合并结果。

同一首装回执还复现了 JetBrains 的错误显示问题。CLI 在模型停下后检测到交付文件还是占位符，随即尝试继续执行，但诊断请求已用完。插件正确显示任务已停止，同时把 HTTP 403 直接拼到了已有的流式正文末尾。JetBrains 提交 `07ab0aea22f1b8a2eea16059aeaafec8e5a8ab8b` 复用终态诊断，单独显示请求错误，保留流式正文和重试提示。真实事件回放符合预期，`ChatEventsTest` 在 JBR 21 上通过 45/45。两处产品修复进入同一次待发构建。 [构建](https://github.com/longfa/chainlesschain/actions/runs/49580522674)

新候选包通过 Actions 回读，并在 Windows JetBrains 原生入口启动首装复跑。Astra 6.3 独立复核建议比对实际送达模型的读取结果、写入调用和终态。旧回执前两次发给模型的请求逐字相同，期间 CLI 已完成五次文件读取，但第二次请求遗漏了整批结果。全程 175 次工具调用均为读取或搜索。CLI 以 32,768 token 的通用窗口进行了 34 次压缩，LK 第 72 次请求接受了 44,248 个输入 token。LK 模型接口和公开目录未提供该模型的精确窗口。 [构建回读](https://github.com/longfa/chainlesschain/actions/runs/49677789023) · [首装复跑](https://github.com/longfa/chainlesschain/actions/runs/49678527130)

用同一 CLI 执行循环和模拟服务商复现了该缺陷。五个约 28 KB 的文件均完成读取，第二次请求收到 0 个工具结果。修复按已有的上下文计划给批量读取分配页大小。修改后第二次请求收到 5 个配对的工具结果，每个文件都有可继续读取的分页位置。此回放未消耗模型请求，原首装验收记录保留。 [CLI 回归用例](../../../../../packages/cli/test-node/context-memory-kernel.node-test.mjs)
