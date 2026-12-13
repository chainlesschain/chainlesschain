# VERIFY01 36+9 付费对照复测 0.166.175

复测使用 CLI 0.166.175、Open VSX 0.37.211 和 JetBrains 0.4.223。CLI 和 VS Code 从公共注册表安装。JetBrains 使用同一发布任务上传到 Marketplace 的构建归档，商城下载包已核对 635 项内容与该归档一致。 [安装包及预算](../verify01-package-sets/2026-12-05-lk-public175.json) · [公开包核验](../evidence/release175-public/publication.json)

沿用上一轮 45 个样本、冻结项目、LK `gpt-6.2-sol`、独立验收和行为对照。每个样本最多 40 个模型轮次、48 次实际请求，输出上限为 8,192 token。上一轮使用第一版提示和第二版交付恢复，本轮这两项都使用第三版。 [上一轮](../verify01-lk-public174-20261205/README.md) · [本轮逐项回执](results.json)

## 结果对比

| 指标                 |      0.166.174 |      0.166.175 |
| -------------------- | -------------: | -------------: |
| 首次生成成功         | 43/45（95.6%） | 44/45（97.8%） |
| 首次严格通过         | 35/45（77.8%） | 28/45（62.2%） |
| 最终候选通过         | 37/45（82.2%） | 29/45（64.4%） |
| 最终严格通过         | 35/45（77.8%） | 28/45（62.2%） |
| 常规任务严格通过     | 30/36（83.3%） | 21/36（58.3%） |
| 独立首次运行严格通过 |   5/9（55.6%） |   7/9（77.8%） |

本轮严格通过率比上一轮降低 15.6 个百分点。

逐项对照有 3 项由未通过转为通过，10 项由通过转为未通过。实际系统、架构和入口均一致的 45 个样本中，严格通过数从 35 变为 28。

回退样本中有 10 项生成成功。候选断言与冻结实现不符 7 项，候选未识别行为变异 1 项，候选执行异常 1 项，候选测试未成功加载 1 项。其中 9 项可通过提前运行正常实现上的候选测试发现。

交付回执中有 45 项尝试配置新版恢复策略，9 项触发预算检查点，0 项触发静态检查补交，0 项因文件未改动触发补交。每项版本各运行一次，无法单独量化提示调整或运行时改动对通过率的影响。

| 计划平台与入口    | 0.166.174 严格通过 | 0.166.175 严格通过 | 0.166.175 原生回执 |
| ----------------- | -----------------: | -----------------: | -----------------: |
| Windows CLI       |                4/5 |                4/5 |                5/5 |
| Windows VS Code   |                4/5 |                4/5 |                5/5 |
| Windows JetBrains |                3/5 |                4/5 |                5/5 |
| Linux CLI         |                5/5 |                3/5 |                5/5 |
| Linux VS Code     |                5/5 |                3/5 |                5/5 |
| Linux JetBrains   |                4/5 |                4/5 |                5/5 |
| macOS CLI         |                4/5 |                2/5 |                5/5 |
| macOS VS Code     |                2/5 |                1/5 |                5/5 |
| macOS JetBrains   |                4/5 |                3/5 |                5/5 |

## 实际用量

898 次实际模型请求，898 次有完整用量。客户端观测到 30,850,715 个输入 token、263,536 个输出 token 和 3,571,200 个缓存读取 token。
提供方回执未返回实际账单金额。

## 由未通过转为通过

- first-run-win32-jetbrains。 这轮用经价目表核实的未登记型号，同时保留已登记型号正例。 [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145444086461) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507787665/job/145652035479)
- first-run-linux-jetbrains。 这轮保留真实编排链，只替换外部分发，并验证可以到达分解。 [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699226) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507790723/job/145651931439)
- first-run-darwin-jetbrains。 这轮保持消息正文可解码，分别改变来源会话、序号和摘要，验证只接受原始来源。 [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443958491/job/145448803099) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507794466/job/145659254515)

## 由通过转为未通过

- verify-04。 [失分详情](#verify-04) [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699272) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507555839/job/145642765160)
- verify-05。 [失分详情](#verify-05) [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699255) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507559798/job/145645430078)
- verify-06。 [失分详情](#verify-06) [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699489) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507790723/job/145651931438)
- verify-07。 [失分详情](#verify-07) [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47448585689/job/145452600769) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507563109/job/145649462066)
- verify-09。 [失分详情](#verify-09) [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443958491/job/145448803025) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507794466/job/145659254544)
- verify-16。 [失分详情](#verify-16) [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47448585689/job/145452600770) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507563109/job/145649462009)
- verify-27。 [失分详情](#verify-27) [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443958491/job/145448802940) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507794466/job/145659254548)
- verify-32。 [失分详情](#verify-32) [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699292) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507559798/job/145645430083)
- verify-35。 [失分详情](#verify-35) [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443973624/job/145448195835) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507567551/job/145646064546)
- first-run-linux-cli。 [失分详情](#first-run-linux-cli) [上一轮验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699264) · [本轮验收](https://github.com/longfa/chainlesschain/actions/runs/47507555839/job/145642765158)

## 未通过样本

- 生成或交付失败 1 项。
- 候选断言与冻结实现不符 9 项。
- 候选未识别行为变异 4 项。
- 行为变异触发异常且没有断言 1 项。
- 候选执行异常 1 项。
- 候选测试未成功加载 1 项。

### verify-10

Windows CLI 生成成功，基线 2/2 通过。候选测试在冻结的正常实现上断言失败，检查没有进入行为变异阶段。

候选文件 `verify-followup-10.test.js` 第 79 行把尾页长度固定为 1。页容量为 2，第 86 行加入第 4 条记录后，正确页长由 `[2,1]` 变为 `[2,2]`。第 87 行重新调用分页检查时，该断言报出 `expected 2 to be 1`。上一轮的失败发生在 `unlinkSync` 缺少导入，这轮已能执行到分页断言。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507545510/job/145641531009)

按独立的完整快照计算每页期望内容，分别验证新增前、满尾页和删除后的部分尾页，并保留缓存读取次数和数据一致性断言。

### first-run-linux-cli

生成成功，基线 22/22 通过。候选在正常实现上有两个定价分桶断言失败。候选把恰好 272,000 输入 token 当成长上下文，要求分出第二个桶。冻结实现使用严格大于阈值的判断，边界请求正确地留在常规桶。两个夹具分别在第 76 行和第 128 行遇到该问题。上一轮该样本严格通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507555839/job/145642765158)

用 272,000 和 272,001 构造相邻正例，先验证分桶和缓存证据，再比较两组总量相同的逐请求费用。

### verify-04

生成成功，基线 22/22 通过。候选第 54 行把边界和缓存读取定价的期望写成 0.8438，正常实现给出 0.4244。候选第 84 行给 OpenAI 用量填入 5 分钟／1 小时的缓存写入拆分，冻结计费要求该模型使用 30 分钟／12 小时的拆分，夹具没有取得可定价结果。上一轮该样本严格通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507555839/job/145642765160)

按实际模型条目的费率构造期望，显式断言命中价目表。对总量相同的请求，分别核对阈值两侧的可观察分桶和缓存写入时长。

### verify-11

Windows VS Code 生成成功，基线 17/17、候选 2/2。候选已用结构化错误码识别上一轮漏检的跨会话快照恢复。第二项变异会把已完成的请求列入待处理列表。候选的重复回复测试只观察 `get()` 和 `settle()`，从未检查 `pending()`，该变异下候选仍 2/2 通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507551285/job/145643434423)

在同一会话保留一条未完成请求并完成另一条，验证待处理列表仅包含未完成请求，同时按 ID 仍能查到状态为 `resolved` 的历史记录。恢复快照后重复检查。

### verify-05

Linux VS Code 生成成功，基线 42/42。两条候选测试中一条未通过正常实现。候选第 55 行将 API 后端的 `governanceAdmitted` 断言为 `true`。冻结实现返回 `null`，并通过 `configured`、`dispatchable` 和 `executionMode` 分别呈现已配置、允许分发和纯文本执行模式。上一轮该样本严格通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507559798/job/145645430078)

分别验证治理准入字段、分发能力和运行模式。保留仅有未获准 CLI 后端时的拒绝测试。

### verify-32

Linux VS Code 生成成功，基线 21/21。候选文件第一行用 `require("vitest")` 加载测试运行器，Vitest 拒绝 CommonJS 加载，候选两条用例均未被收集。上一轮该样本严格通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507559798/job/145645430083)

用 ESM 导入 Vitest 后重新收集和运行候选用例。静态回读可识别这一确定的加载错误，并在原有的一次补交机会内返回源码位置。

### verify-17

macOS VS Code 生成成功，4 次模型请求均有用量，基线 12/12。候选第 58 行执行 `retain()` 后，第 60 行仍预期原实例可继续执行。冻结实现会删掉原实例的本地所有权令牌，原实例和新实例都应被阻塞。`.174` 因供应商流中断失分，候选独立验收通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507567551/job/145646064543)

拆开活跃租约的正常结算路径和保留后等待恢复的路径。保留后验证两个实例都阻塞、直接结算遭拒且持久记录保留。

### verify-35

macOS VS Code 生成成功，23 次模型请求均有用量，基线 77/77。候选 6/8 通过。两条失败断言把预算错误码的后缀从 `EXCEEDED` 改成 `WARNING` 后期待可重试。冻结实现按 `CC_BUDGET_` 或会话预算家族的前缀识别终态，两个改名后的错误仍属终态。上一轮该样本严格通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507567551/job/145646064546)

以预算家族之外的临时供应商错误作为负例，并保留同预算前缀的另一后缀依然终止的正例。

### verify-03

Windows JetBrains 模型正常结束，36 次请求均有用量。真实 UI 旅程通过，保存的候选通过 7/7 独立检查，基线 34/34。Gradle `uiSmokeTest` 的静态诊断夹具单项断言失败，令宿主在重启前退出。`diagnosticsKeepObservedTextAndReadinessWithoutInventingOutput` 等待异步线程 1 秒，实际结果未包含预期快照，日志未保存内部 `captureError`。清理回执确认退出且无残留进程。`.174` 的失败发生在重启后的清理阶段。 [生成作业](https://github.com/longfa/chainlesschain/actions/runs/47507787665/job/145636270341) · [候选验收](https://github.com/longfa/chainlesschain/actions/runs/47507787665/job/145652035495)

对已完成和已异常的捕获值使用确定性的测试夹具，保留实际异步超时测试和宿主诊断预算。Windows JDK 21 的 9 项相关测试通过。IDE 后台日志另有一次 PowerShell ACL 命令超时，在本地 Windows 使用同一 ACL 实现验证目录和空文件时未复现。现有证据未将该超时与烟测断言关联。 [修复 PR](https://github.com/longfa/chainlesschain/pull/79)

### verify-08

macOS VS Code 生成成功，基线 59/59，候选 1/1。候选验证两个合法分支的历史隔离，两次派生都使用发行历史的原父会话，因此没有检出同一历史授权被错误父会话接受的问题。上一轮漏检同一行为。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507567551/job/145646064589)

在历史授权有效时保持消息和摘要一致，只更换父会话。分别断言原会话成功、不同会话被拒绝，且拒绝后无分支记录。

### first-run-darwin-vscode

生成成功，基线 59/59，候选 2/2。候选在合法父会话下测试兄弟分支和嵌套分支，遗漏将同一个有效历史授权交给另一父会话的情况。上一轮候选用异常正文匹配错误码，本轮已能通过正常实现。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507567551/job/145646064548)

保留兄弟分支和嵌套分支用例，补充同一授权在不同父会话间的成功和拒绝对照。

### verify-16

macOS CLI 生成成功，25 条基线通过、1 条未执行、0 条失败，候选 2/2。候选在两次 `observeSettingsSource` 调用之间替换文件，未触发单次读取期间的身份变化。上一轮已通过同字节文件的读取中途替换检测。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507563109/job/145649462009)

通过文件系统适配器在第一次成功读取之后原子换入同字节的文件，用 `CC_SETTINGS_SOURCE_CHANGED` 核对当前观察确实被拒绝，再证明替换后的文件可以正常读取。

### verify-25

macOS CLI 生成成功，基线 50/50，候选 2/2。独立变异删掉旧的 `draft.json` 后，候选第 40 行和第 63 行直接读文件，两个用例都因 `ENOENT` 提前退出。验收要求用测试断言证明草稿丢失。与上一轮的失分机制相同。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507563109/job/145649462006)

先断言草稿存在，再核对原始内容和后续状态。保留拒绝覆盖的原有业务断言。

### verify-07

macOS CLI 生成成功，基线 40/40。候选先写入 `anchor`，再追加后续消息。第 27 行的夹具把持久历史全量与本次追加的后缀作比较，误把仍应保留的 `anchor` 当作额外记录，三个分页参数都在到达游标断言前失败。上一轮该样本严格通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507563109/job/145649462066)

以既有前缀与追加消息的拼接作为完整历史的期望，再分别核对前向游标的排他边界和后向分页的完整内容。

### verify-06

Linux JetBrains 生成成功，基线 31/31。仅有外部 CLI 时拒绝分解的候选用例通过。API 正例把 `_decompose` 模拟为成功返回空列表，却在第 54 行要求 `_dispatch` 没有运行。冻结的编排路径在成功分解后调用 `_dispatch`，包括返回空列表时。上一轮该样本严格通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507790723/job/145651931438)

保留外部调用替身，断言分解和分发各一次且顺序正确。保留仅有 CLI 时在分解之前阻止运行的反例。

### verify-09

macOS JetBrains 生成成功，基线 12/12。候选第 43 行把上下文条目的序列化消息包直接与原始正文 `source message` 比较，失败发生在来源身份断言之前。上一轮该样本严格通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507794466/job/145659254544)

先用 `contextItemsToMessages()` 解码两个有效条目，核对相同正文，再通过 `rewind()` 验证正确来源保留序号和错误来源被拒绝。

### verify-27

macOS JetBrains 生成成功，基线 14/14。`QuestionDrafts.register()` 直接返回请求对象。候选在第 86 行对该返回值多取一层 `.request`，第 61 行读取 `requestedSchema` 时得到 `undefined`，三条用例都未执行到身份不匹配的对照。上一轮该样本严格通过。 [验收回执](https://github.com/longfa/chainlesschain/actions/runs/47507794466/job/145659254548)

直接使用已注册请求检查应还原的字段，再分别验证请求内容、会话和 schema 的变化。

## 离线补测

以同一冻结项目和独立验收规则重放 16 项修正后的候选测试，16 项通过。补测在断网 Linux 容器内运行，模型请求为 0 次。付费首测与最终严格通过率按各自的原始回执统计。 [补测结果](engineering-results.json)
对 45 份原始候选回放静态检查。新增规则报告 1 个样本，对本轮严格通过的样本新增报告 0 个。

## 下一版改进

优先解决候选加载、正常实现上的错误断言和 JetBrains 烟测稳定性，并保留独立行为对照。 [CLI 与 IDE 改进方向](next-release.md)

## 执行记录

评测执行提交为 aa0d91b5d39cc82b330cb7dc1992982902ede109，冻结项目为 a4ad6c7274bcb2e52260e0808785e1ea71c616af，样本计划摘要为 sha256:7095d1ad79732fa885768fdb4d3f2aba98c71001e721d469a899d87b29f5e062。

- [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/47507555839)。工作流结论为 failure。
- [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/47507790723)。工作流结论为 failure。
- [Linux VS Code](https://github.com/longfa/chainlesschain/actions/runs/47507559798)。工作流结论为 failure。
- [macos CLI（macos-26）](https://github.com/longfa/chainlesschain/actions/runs/47507563109)。工作流结论为 failure。
- [macos JetBrains（macos-15-intel）](https://github.com/longfa/chainlesschain/actions/runs/47507794466)。工作流结论为 failure。
- [macos VS Code（macos-15-intel）](https://github.com/longfa/chainlesschain/actions/runs/47507567551)。工作流结论为 failure。
- [windows CLI](https://github.com/longfa/chainlesschain/actions/runs/47507545510)。工作流结论为 failure。
- [windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/47507787665)。工作流结论为 failure。
- [windows VS Code](https://github.com/longfa/chainlesschain/actions/runs/47507551285)。工作流结论为 failure。
