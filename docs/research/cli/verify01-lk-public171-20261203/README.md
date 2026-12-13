# VERIFY01 36+9 公开版 0.166.171

本轮重新执行 36 项项目任务和 9 次独立首次安装。公开包为 npm CLI `0.166.171`、Open VSX `0.37.207` 和 JetBrains Marketplace `0.4.219`。三个包均来自 `5c8d1d1ab902ff9c11486d119aa5d133e5b5106c`，公开下载已和发布记录中的哈希核对。[包身份](../verify01-package-sets/2026-12-03-lk-public171.json) · [发布证据](../evidence/release171-public/publication.json)

任务项目仍为 `a4ad6c7274bcb2e52260e0808785e1ea71c616af`。生成使用 LK `gpt-6.2-sol`，沿用上轮的提示词、行为对照、每项 40 个模型轮次、48 次实际请求和 8,192 个输出 token 上限。每项生成和独立验收使用不同的运行阶段。[冻结项目身份](../verify01-project-revisions/2026-12-02-lk-public170.json) · [0.166.170 对照结果](../verify01-lk-public170-20261202/README.md)

## 本轮结果

45 项均有原生执行或功能补测的交付回执，以及对应的独立验收结论。41 项完成生成，26 项严格通过。常规任务严格通过 23/36，首次运行严格通过 3/9。严格通过同时要求生成成功和独立候选验收通过。[逐项结果与产物身份](results.json)

| 实际执行与计划范围     | 样本数 | 生成 | 严格通过 |
| ---------------------- | -----: | ---: | -------: |
| Windows 原生计划       |     15 |   14 |        9 |
| Linux 原生计划         |     15 |   14 |        9 |
| macOS JetBrains 原生   |      5 |    4 |        2 |
| Windows CLI 功能补测   |      5 |    4 |        4 |
| Linux VS Code 功能补测 |      5 |    5 |        2 |

在原计划操作系统上完成 35 项，其中 20 项严格通过。10 项功能补测中严格通过 6 项。以相同样本和实际宿主对照上轮 `0.166.170`，严格通过数从 31/45 降到 26/45，其中 6 项由未通过转为通过，11 项由通过转为未通过。首次运行从 7/9 降到 3/9。

## 执行记录

运行提交为 `618d579858b5c46530eba484bf09defc1655b338`。macOS 从原生 Intel 运行器开始，三种入口各有五项样本。实际宿主、生成、对照验收和失败阶段按样本保留。

| 宿主       | 样本数 | 运行                                                                                                                                                                                                                                                                                |
| ---------- | -----: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows    |     15 | [CLI、VS Code、JetBrains](https://github.com/longfa/chainlesschain/actions/runs/46989767391)                                                                                                                                                                                        |
| Linux      |     15 | [CLI、VS Code、JetBrains](https://github.com/longfa/chainlesschain/actions/runs/46989774186)                                                                                                                                                                                        |
| macOS 计划 |     15 | [Windows CLI 功能补测](https://github.com/longfa/chainlesschain/actions/runs/47001401480) · [Linux VS Code 功能补测](https://github.com/longfa/chainlesschain/actions/runs/47001402141) · [原生 Intel JetBrains](https://github.com/longfa/chainlesschain/actions/runs/46989781318) |

macOS CLI 的 5 项在 Intel 队列等待超过 30 分钟，取消后确认每项执行器 ID 为 0、执行步骤为 0。相同样本随后提交到原生 `macos-26`。[取消的 Intel 队列](https://github.com/longfa/chainlesschain/actions/runs/46989788167)

macOS VS Code 的 5 项在 Intel 队列等待超过 44 分钟，取消后同样确认执行器 ID 和执行步骤均为 0。原样本随后提交到原生 `macos-15`。[取消的 Intel 队列](https://github.com/longfa/chainlesschain/actions/runs/46989794840)

CLI 与 VS Code 在两次原生队列累计分别等待约 61 分钟。取消后再次确认 10 项的执行器 ID 和执行步骤均为 0。功能补测保留样本 ID、冻结项目、公开包、模型、预算和独立验收，按实际宿主记录。JetBrains 的 5 项继续在原生 Intel Mac 执行。[CLI 第二次原生排队](https://github.com/longfa/chainlesschain/actions/runs/46996838690) · [VS Code 第二次原生排队](https://github.com/longfa/chainlesschain/actions/runs/46998856000)

## 触发与修复

### CLI 和 JetBrains 的重复读取停止诊断

历史 Windows JetBrains `verify-21` 已保存候选测试，随后重复读取保护结束了本轮。在实际 `model-stream.ndjson` 中，最后的错误报告了重复读取原因，结构化 CLI 事件省略了保护返回的 `CC_AGENT_REPEATED_FILE_READ`。在 `0.166.171` 对应源码上，用相同的停止类型分别回放一次性 JSON、一次性流式 JSON 和 IDE 输入流，三条路径均复现错误码缺失，退出码均为 1。[原始触发作业](https://github.com/longfa/chainlesschain/actions/runs/46900235363/job/143538264292)

两个 CLI 包装器现在保留这一个本地停止码。复测三种输出均返回 `subtype: "error"` 和 `code: "CC_AGENT_REPEATED_FILE_READ"`，退出码仍为 1。JetBrains 将这条状态作为停止诊断显示，保留已经流式输出的助手内容。`headless-stream.test.js` 和 `ChatEventsTest.java` 固定重放了各自的结果投影。

本轮原生 macOS JetBrains `verify-36` 再次触发同一保护。15 个请求均有完整用量，交付仍是 27 字节占位文件。`0.166.171` 的终态缺少 `code`。从产物 `15668038563` 提取同一原始错误说明，用公开 npm 安装包与修复源码离线回放。两个版本的退出码均为 1，修复版三种输出均返回 `CC_AGENT_REPEATED_FILE_READ`。样本的生成失败仍计入本轮。[本轮触发作业](https://github.com/longfa/chainlesschain/actions/runs/46989781318/job/143860192681)

### CLI 上下文压缩保留最新工具结果

`verify-36` 在第 9 至 14 轮后连续压缩上下文。第 12 轮的 4 条成功读取均未进入第 13 次供应商请求，较早的读取仍在请求中。第 15 轮再次读取时，4 条结果都返回 `CC_READ_SOURCE_NOT_DELIVERED`。压缩器继承了内核工具证据分区的 14% 上限。模型在同轮发出的工具调用及结果必须完整保留，较大的新批次会被整体淘汰。

CLI 的本地压缩和供应商请求规划现在使用相同的工具证据上限，整个请求仍受总输入预算和恢复预留约束。取第 12 次实际请求的历史，加入原始 4 条读取结果进行离线回放。在同一压缩预算下，公开包在压缩和请求规划后均保留 0 条，修复源码均保留 4 条且内容一致。仓库内回归同时验证超出总预算的工具批次会被淘汰，最新可容纳的批次和当前用户任务仍能提交至会话。[原始产物](https://github.com/longfa/chainlesschain/actions/runs/46989781318/artifacts/15668038563)

### VS Code 预算停止状态及部分回复

回放带部分回复的 `error_max_turns` 和 `error_max_budget`。公开版在有持久化回复引用时同时把相同回复写入助手行和错误行，两种停止都会在缺少继续提示时显示 `ready`。修复后状态栏显示实际预算停止原因，部分回复作为助手内容仅显示一次，保存文件提示继续随停止诊断保留。回归还覆盖旧 CLI 缺少回复引用时仍能显示部分回复。见 `vscode-ext-transcript-sync.test.js`。

Windows 上，CLI 与 VS Code 的诊断回归通过 146 项，CLI 的压缩与读取恢复回归通过 160 项，VS Code 扩展单测通过 360 项，JetBrains 事件映射与共享协议回归通过 47 项。源码出站审计和三个入口的本地打包均已通过。

## Linux JetBrains 准备阶段重跑

`verify-06`、`verify-24` 和 `first-run-linux-jetbrains` 在 Gradle 解析项目插件依赖时遇到 Maven Central HTTP 429。原始准备和自动重试均出现相同的限流。三项的 broker 回执都记录 0 次模型请求，模型事件流为空。`verify-15` 与 `verify-33` 在相同发布包和 Linux 宿主配置下完成了准备和生成。三个受限样本使用原有 Git 提交、公开包和请求预算逐项重跑，保留原始失败记录。

| 样本                        | 原始失败                                                                                       | 定向重跑                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `verify-06`                 | [准备日志](https://github.com/longfa/chainlesschain/actions/runs/46989774186/job/143866753337) | [重跑](https://github.com/longfa/chainlesschain/actions/runs/46995443518) |
| `verify-24`                 | [准备日志](https://github.com/longfa/chainlesschain/actions/runs/46989774186/job/143868072441) | [重跑](https://github.com/longfa/chainlesschain/actions/runs/46996282812) |
| `first-run-linux-jetbrains` | [准备日志](https://github.com/longfa/chainlesschain/actions/runs/46989774186/job/143866746853) | [重跑](https://github.com/longfa/chainlesschain/actions/runs/46996072875) |

`verify-06` 和 `verify-24` 重跑均通过独立验收。首次运行重跑完成了 Gradle 准备。26 次模型请求均有完整用量，交付文件仍为 27 字节占位内容，CLI 返回 `CC_DELIVERABLE_UNVERIFIED`。

## 候选验收发现

- Linux VS Code `verify-14` 的候选覆盖了全合法附件。两条混合输入测试把 `imageFsFixture` 的缓冲区句柄当作数字句柄，并在 EOF 探针中忽略读取位置。有效首项因此被视为读入期间发生变化，测试还未到达预期的损坏项。冻结实现会拒绝读入期间增长的文件。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/46989774186/job/143876055355)
- Linux CLI `verify-22` 的失败测试读取未定义的内存记录属性。另一条提交后同步失败测试通过。Linux CLI `verify-31` 的快照失败夹具尝试监视 ESM 模块命名空间中的 `open`，在到达清理断言前即抛异常。[内存验收](https://github.com/longfa/chainlesschain/actions/runs/46989774186/job/143876055352) · [图片快照验收](https://github.com/longfa/chainlesschain/actions/runs/46989774186/job/143876055348)
- Linux CLI 首次运行的候选断言使用 `requestInputTokens`，实际返回字段为 `inputTokens`。Linux VS Code 首次运行的变异对照因候选辅助函数抛普通异常而失败，验收要求由测试断言识别变异。[CLI 首次运行](https://github.com/longfa/chainlesschain/actions/runs/46989774186/job/143876055398) · [VS Code 首次运行](https://github.com/longfa/chainlesschain/actions/runs/46989774186/job/143876055286)
- Windows JetBrains `verify-12` 的候选通过第三个参数传入已验证目录，实际接口从第二个参数读取目录配置，断言中的 `--add-dir` 因此未加入。`verify-21` 用 39 次请求完成生成，候选把内存内核的 `kernel.json` 用作目录，触发 `ENOTDIR`。两项保留候选验收失败。[Windows 执行和验收](https://github.com/longfa/chainlesschain/actions/runs/46989767391)
- 上轮触发读取保护的 Linux VS Code `verify-32` 在本轮用 40 次请求正常结束并通过独立验收。第 40 次请求仍带有文件工具。[Linux 执行和验收](https://github.com/longfa/chainlesschain/actions/runs/46989774186)
- Windows CLI 功能补测 `verify-25` 用完 40 次模型请求，均有完整用量，终态为 `error_max_turns`。候选测试在删除旧草稿的变异对照中直接读取已删除的 `draft.json`，抛出 `ENOENT`，因此未按要求以断言识别变异。[补测执行](https://github.com/longfa/chainlesschain/actions/runs/47001401480/job/143895136929) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/47001401480/job/143901478520)
- Linux VS Code 功能补测的 `verify-08` 和首次运行候选均通过基本测试，也放过了接受错误历史来源的变异对照。`verify-35` 的候选把 HTTP 503 只放进 `cause.status`，再要求顶层重试分类返回 `true`，10 条断言在冻结实现上失败。[补测执行与验收](https://github.com/longfa/chainlesschain/actions/runs/47001402141)
- 原生 macOS JetBrains `verify-09` 的候选仅选取首条历史，随后要求恢复三条。首次运行候选缺少持久化来源，还在拒绝用例里传入了不符合 `sha256:` 格式的摘要。[原生执行与验收](https://github.com/longfa/chainlesschain/actions/runs/46989781318)

## 提供方中断

Windows JetBrains `verify-30` 前 27 个请求有完整用量，第 28 个请求收到 HTTP 200，SSE 内报告 `upstream_error`，用量未知。候选文件仍为 27 字节占位内容。该项保留 28 次请求和生成失败状态。[原生样本](https://github.com/longfa/chainlesschain/actions/runs/46989767391/job/143867482279)

## 下一版本的首次通过率优化

按 `samples[].attempts[0]` 重算，首次实际尝试有 39/45 完成生成，**24/45 严格通过**，其中常规任务 21/36，首次运行 3/9。`verify-06` 和 `verify-24` 在定向重跑后通过，计入最终 26/45。另有 10 项使用功能补测宿主，其中首次严格通过 6 项。首轮报告应同时展示实际宿主和原计划宿主。 [首次尝试及重跑回执](results.json)

| 优先级 | 首次失败样本与证据                                                                                                                                                                              | 下一版本改动与验收                                                                                                                                                                                                                                        |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0     | 15 项完成生成但未通过独立验收。首次运行中，Windows CLI、Linux CLI、Linux VS Code、macOS VS Code 和 macOS JetBrains 共 5 项属于这类。                                                            | 在首次运行预检中核对实际协议字段、持久化来源和变异断言。先复跑 `first-run-linux-cli` 的 `inputTokens`、`first-run-linux-vscode` 的断言型负例，以及两个 macOS IDE 首次运行的真实历史来源。保持独立验收和变异检查。                                         |
| P0     | `first-run-linux-jetbrains` 先遇到 Maven 429，重跑能启动，但仍以 `CC_DELIVERABLE_UNVERIFIED` 结束。`verify-25` 用完预算，`verify-36` 在读取循环后留下占位文件。                                 | 保持模型、物理请求和 token 上限。在同一轮尚有预算时，指出尚未改动的预期文件，允许一次受现有文件范围约束的补交。两个插件显示逐文件状态。缺失文件由预检拦截，补交后仍未改动的结果继续判为失败。三入口用相同占位文件复跑，并验证补交最多一次及预算用尽行为。 |
| P1     | `verify-06`、`verify-24` 和 `first-run-linux-jetbrains` 的首次尝试在 Maven 限流时均发出 0 次模型请求。                                                                                          | 在 GitHub Actions 构建和宿主断言之前预热 Gradle 项目依赖，仅对已经识别的官方仓库 429 有界退避。重新收集 Linux JetBrains 冷启动的准备耗时、尝试次数和失败日志。                                                                                            |
| P1     | `verify-08` 和 macOS VS Code 首次运行放过错误历史来源变异。`verify-09`、`verify-12`、`verify-14`、`verify-21`、`verify-22`、`verify-31` 和 `verify-35` 的候选还暴露了来源、夹具和协议形状问题。 | 先用不计入正式样本的固定回放验证入口、字段和候选测试可执行性。对变异结果检查实际断言，保留加载失败、普通异常和验收失败各自的记录。                                                                                                                        |
| P2     | `verify-30` 在第 28 次请求遇到提供方 SSE 中断，用量未知。原生 macOS CLI 和 VS Code 另有 10 项未获宿主。                                                                                         | 保留中断前的交付状态与提供方阶段。未知计费的请求由人工核对后继续。提前核对原生宿主容量，功能补测另列。                                                                                                                                                    |

下一轮维持同一 36+9 样本、预算、模型和独立验收。建议以 **首次严格通过至少 31/45、首次运行至少 7/9** 作为优化目标，同时报告生成通过数、重跑后通过数，以及原计划宿主上的通过数。定向回放用于确认修复；这些结果单列于正式 45 项之外。
