# VERIFY01 勘误版未通过项复验

本次复验使用含 Ark 计价修复的项目 `880aa659`、同一提交构建的未发布 CLI 与 IDE 包，以及第二版勘误一。每项由原平台的 JetBrains 入口独立生成新草稿。题面、项目、模型和包标识与各次回执一起保存。旧题的原始成绩单独归档。[注册清单](../verify01-package-sets/2026-12-12-lk-candidate185-task-edition-2-errata-1.json) · [实际题面和计划摘要](../evidence/verify01-task-edition-2-errata-1-20261212/audit.json) · [旧题定向复测](../verify01-lk-candidate185-rejected-20261212/README.md)

## 原生复测成绩

勘误版的三个目标样本使用真实 JetBrains 宿主，最终通过 1/3（33.3%）。首次交付通过 1/3（33.3%），第一次修正新增 0 项（2 项实际受验），第二次修正新增 0 项（2 项实际受验）。完整历史 36+9 仍为 37/45，此处的三个样本另行统计。[按轮回执](./results.json) · [逐请求用量](./requests.jsonl)

| 样本                                   | 首次交付                                                                                          | 第一次修正                                                                                        | 第二次修正                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Windows 定价 `verify-03`               | [未通过](https://github.com/longfa/chainlesschain/actions/runs/48946792192/artifacts/16605479930) | [未通过](https://github.com/longfa/chainlesschain/actions/runs/48946792192/artifacts/16606762057) | [未通过](https://github.com/longfa/chainlesschain/actions/runs/48946792192/artifacts/16608615197) |
| Linux 首装 `first-run-linux-jetbrains` | [未通过](https://github.com/longfa/chainlesschain/actions/runs/48946799724/artifacts/16605972020) | [未通过](https://github.com/longfa/chainlesschain/actions/runs/48949115971/artifacts/16607316214) | [未通过](https://github.com/longfa/chainlesschain/actions/runs/48951335015/artifacts/16608161166) |
| macOS 历史回退 `verify-09`             | [通过](https://github.com/longfa/chainlesschain/actions/runs/48949335591/artifacts/16607470033)   | —                                                                                                 | —                                                                                                 |

本次有 277 次模型请求，277 次均返回 HTTP 200 并附带用量。输入 6,714,851 tokens，输出 62,996 tokens。两个最终拒绝均来自对原始候选的独立执行。Windows 候选读错模型目录中的费率字段，期望 `undefined`，查价接口对已登记型号实际返回 4/20。Linux 候选在模型轮次耗尽前保存了 1,983 字节，验收核对原件后发现两个用例均在给不存在的 `_createEvolutionComposition` 安装 spy 时失败。

直接用两份最终原稿做工程复验。Windows 在保留金额精度和已知别名断言的前提下，改为读取实际的 `pricing.in` 与 `pricing.out`，再加入一个可能继承较短价格模式的未知小版本。最终 9/9 个候选用例通过，并检出 9/9 个行为变异。Linux 改用公开依赖注入和路由器导出的拒绝码，最终 2/2 个候选用例通过，并检出 1/1 个准入顺序变异。两项均在原来的独立检查器上运行，两份工程稿均未计入原生成绩。[Windows 最终原稿逐步复验](./windows-final-fixture-replay.json) · [Linux 最终原稿逐步复验](./linux-final-fixture-replay.json)

## CLI 与插件验证

修复后的 CLI、VS Code 扩展和 JetBrains 插件在同一提交 `776ab890e7` 上完成未发布构建。重新下载三份安装包，核对 SHA-256、SHA-512 及版本，验证 CLI 包内运行代码与 Git 内容一致。直接使用 VSIX 内的 JavaScript 和 JetBrains 安装包内的 Java 类重放四条诊断，两个面板的原因及行号均与源码验证一致。VS Code 扩展单元测试 366 项通过，聊天面板集成测试 56 项通过。JetBrains 本地离线构建成功，JUnit 1060 项通过、3 项跳过。上述三项原生复测沿用开跑时的 `880aa659` 安装包。[安装包验证记录](./unpublished-package-verification.json) · [未发布构建](https://github.com/longfa/chainlesschain/actions/runs/48952624578)

## 工程复验

提交项目清单时，格式化改变了清单字节及派生计划指纹。线上实际使用的计划为 `03d46e56…`。重新生成验收包并逐字节比对后，第 03、06、09 题的 setup 和 check 脚本与下列工程实测脚本完全相同。第 34 题的脚本内嵌计划，已按正式清单重新运行正反例。[第 03、09 题两包对照](./check-equivalence.json) · [第 06 题两包对照](./linux-first-run-fixture-pack-binding.json) · [第 34 题复验](../evidence/verify01-task-edition-2-errata-1-20261212/runbook-replay.json)

### Windows JetBrains 第 03 题

在修复后的项目上，用勘误版检查器运行旧题第二稿的原始字节，复现了两条错误的内部价格表断言。工程修订保留了查价、费用估算及未计价汇总的公共行为断言，改用登记价格、受支持别名和虚构代际作对照。实际运行通过 38 个公开基线用例及 10 个工程候选用例。9 次独立行为变异均触发断言失败。工程候选和验收证据存于研究目录，原生模型的工作区排除了该目录。[独立验收](./ark-second-fixture-replay.json) · [经验证的候选原始字节](./ark-second-fixture-engineering.test.js.txt)

勘误版 Windows 首稿把 Seed 1.6 的输入和输出费率都写成了 0.15，冻结源码的值分别为 0.11 和 0.28。按原始工具参数回放，首次读完整文件时已返回这两个数值。三次聚焦重读后，第 85 个事件请求第 105–156 行，旧 CLI 省略了正文。修复后的共享读取逻辑在模拟上下文丢失时返回这个独立区段，在完整原文仍然可见时继续抑制重复读取。原始模型请求正文未留存，无法确定该次省略对候选断言的影响。Windows 相关测试 1002 项通过，Linux 容器 85 项通过，包含 Windows 跳过的 FIFO 用例。该修复在本轮冻结安装包构建之后完成。[工具序列及修复前后回放](./pricing-focused-read-replay.json)

对勘误版第一次修正的原件分步复验。原件有 1/8 个候选用例因浮点尾差失败。改用适当精度比较金额后，8/8 通过，但只检出前三个行为对照。补入未登记小版本、再补入已登记型号的精确费率对照后，依次检出 6 个、9 个变异。最终候选 9/9 通过，所有阶段的公开基线均为 38/38。[四阶段候选原文、独立回执及九项行为对照](./windows-errata-fixture-replay.json)

### Linux JetBrains 首装第 06 题

旧题第二稿在修复项目上仍有四个用例因给只读 `isConfigured` 赋值而失败。工程候选从构造参数注入通知与离线模型传输，沿真实的路由、准入和任务分解路径运行。合法正例实际触发分解及开始通知。三个 CLI-only 反例都在调用这两项依赖前遭拒。公开基线 31/31、工程候选 4/4 通过。改变准入顺序后，三个反例全部检出错误，合法正例仍通过。[包含原件、修订件和独立验收的回执](./linux-first-run-fixture-replay.json)

勘误版 Linux 首稿的第 35 行用 Vitest 的调用次数断言检查普通异步方法，原生入口只收到了执行失败和行号。对同一份候选的预检回放验证，新的诊断能向模型说明需要检查被监视的方法。旧题遇到的四个只读属性赋值错误也能得到各自的行号和原因。两项诊断只传固定类别，来自私有变异的报错不会进入模型上下文。78 项 Node 测试和 84 项 Vitest 测试通过。本次独立验收还记录了一项期望 Promise 拒绝却实际成功的断言。[候选与回执对照](./candidate-diagnostic-replay.json)

Linux 的第一次原生修正随后在第 18 行给对象上并不存在的 `_decomposeTask` 安装监视器，两项用例均在初始化时抛错。回放已送达的候选与独立回执后，预检现在能明确指出监视器目标不存在，并给出候选直接调用该方法的位置。78 项 Node 和 85 项 Vitest 测试通过。[第一次修正的真实回执及诊断回放](./missing-spy-target-replay.json)

对 Linux 第一次原生修正做分步工程复验。原稿两例均未运行到断言。改为观察公开事件后，正例未调用注入的模型方法，负例的 Promise 意外成功。改用已注册的 CLI 后端类型后，负例通过。为正例接入项目的认证测试上下文、有效的任务分解和离线传输后，两例全部通过，且负例能够检出任务准入顺序被改变。四次均实跑相同的 31 项公开基线。[四步回放、候选原文及回执](./linux-errata-fixture-replay.json)

VS Code 和 JetBrains 的聊天面板另有一处展示问题。原生第 208、340 个事件已包含 Promise 实际成功的原因，两个面板都只显示泛化的断言失败。现在面板按受支持的错误类别显示原因和候选行号。使用同一批事件在 Node 和 Java 映射入口回放，两个面板的输出逐字相同。额外核验的两件历史候选分别对应普通方法被当成 spy 和 spy 目标不存在。[两种插件修复前后的真实事件回放](./ide-notice-replay.json)

### macOS JetBrains 第 09 题

使用旧题第一次修正的原文件，复现了全部 3 个候选用例失败。其中两个正例选取的回退边界不能保留预期前缀，另一例依赖了该模块未导出的归一化函数。工程候选使用可回退至用户消息的有效切点，从实际模块导入归一化函数，并让匹配与失配记录共享同一份权威历史。公开基线 13/13、工程候选 3/3 通过。移除来源校验后，两个断言均失败。该项复验只调整夹具。[独立验收](./history-first-fixture-replay.json) · [经验证的候选原始字节](./history-first-fixture-engineering.test.js.txt)

旧题最后一次修正的 3,279 字节原稿也在同一检查器上重跑。它把三条历史压缩成一条，却将来源条数设为三，并试图保留唯一剩余项。第 67 行再次得到 `null`，原稿通过 1/2 个候选用例。工程修订例通过 3/3 个用例，其中两个断言能检出真实的来源校验变异。两次的公开基线均为 13/13。[最终原稿与工程修订例的复验](./history-final-fixture-replay.json)

## 原生运行环境

第一次启动时，工作流的自测要求项目配置位于单行并包含旧版默认值。两项都在生成前停止，模型请求数为 0。提交 `8c6a0e1f84` 改为核对配置优先级及各个包清单对应的项目，完整工作流入口的 274 项本地测试通过。两项在修复后的入口重新启动。[Windows 启动记录](https://github.com/longfa/chainlesschain/actions/runs/48945757827) · [Linux 启动记录](https://github.com/longfa/chainlesschain/actions/runs/48945767299) · [Windows 修复后运行](https://github.com/longfa/chainlesschain/actions/runs/48946792192) · [Linux 修复后运行](https://github.com/longfa/chainlesschain/actions/runs/48946799724)

Linux 首稿用完模型轮次时，已经保存了 2,024 字节的候选。独立验收在公开基线 31/31 通过后运行了该文件并拒绝了两个用例，旧计划器未安排修正。提交 `4250d53053` 让恢复入口验证同一份候选和紧邻回执。首稿摘要 `0d1eaa56…`、验收摘要 `a53970ea…` 均已核实，后续沿 Linux JetBrains 入口进行第一次修正。[首稿独立验收](https://github.com/longfa/chainlesschain/actions/runs/48946799724/artifacts/16605972020) · [第一次修正运行](https://github.com/longfa/chainlesschain/actions/runs/48949115971)

Linux 第一次修正的独立回执为 `8e50d308…`，两个用例均因对不存在的方法调用 `vi.spyOn` 而失败。第二次修正以上一轮的交付和回执恢复，沿同一项目、题面、安装包、提供方和原生宿主执行。[第一次修正独立验收](https://github.com/longfa/chainlesschain/actions/runs/48949115971/artifacts/16607316214) · [第二次修正运行](https://github.com/longfa/chainlesschain/actions/runs/48951335015)

Windows 第一次修正已采用登记费率，38 个公开基线全部通过。候选对费用小数使用精确相等，输出费用期望 `0.00028`，实际为 `0.00028000000000000003`，总额也出现同量级的浮点尾差。8 个候选用例中 7 个通过。该回执及候选字节已交给原生入口进行第二次修正。[第一次修正独立验收](https://github.com/longfa/chainlesschain/actions/runs/48946792192/artifacts/16606762057)

macOS 历史回退样本在旧题第二次修正终判后，使用同一份新题本、项目和安装包启动首次交付。[macOS 原生运行](https://github.com/longfa/chainlesschain/actions/runs/48949335591)
