# CLI 0.166.168：交付核对、终态诊断与 IDE 检查点

## 代码与发行范围

CLI **0.166.168**、Open VSX **0.37.204** 和 JetBrains **0.4.217** 均已公开。两个插件都推荐该 CLI。运行 `npm i -g chainlesschain@0.166.168 --registry https://registry.npmjs.org` 安装，重启聊天宿主后执行 `cc --version` 和 `cc doctor`。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.168) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.204) · [JetBrains](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide/versions)

CLI 发布提交为 `53c6bf14167284cf51ebbdd8cf69ae9701bfb914`。仓库核对了它与已测提交 `74a9ea88a71fe6b02fb65a3f762f0ac956d1e1db` 之间的差异，产品文件逐字节一致。复用的 Linux 和 Windows 测试分片以及三平台 Strict Sandbox 已通过。CLI CI 的 macOS 容量取消项和未执行的后置 CLI 验收记录在发布凭证中。公开归档和签名来源通过独立回读。 [npm 回读](https://github.com/longfa/chainlesschain/actions/runs/46706850424)

首版恢复实现的验证源码为 `4acfaf0f1af0f1adf7dddce88f1c4a7e3e7162d0`；后续 CLI 临近轮数上限收尾修复源码为 `f85983da701ddf8f117c5e9604ef999c9462b8e1`，其全新不可变候选构建 46441233219 和 verify19 独立复测 46445024351 已完成并通过。上一发行准备提交为 `3ada453f33c91dfdf1d8f26a3189f8583360678c`，在后续源审计清单修正之外，仅增加 JetBrains 测试驱动修复及回归证据；18 个绑定运行时文件、10 个执行/工作流/配对文件与四个完整产品源码树均确认字节一致。各次原生复验使用同源码绑定的 Actions 候选包，旧包证据不替代新运行时。发行提交与测试来源的关系记录在发布凭证中。

普通终端的 `/model`、Esc、会话恢复和既有授权约定继续适用。本轮恢复策略通过验证活动的明确配置启用，不改变普通会话的默认权限，也不增加模型的工具范围。

## 交付核对与一次有界续跑

`native-delivery-recovery.js` 在任务开始时记录声明交付文件的实际状态。模型结束时重新核对文件内容摘要；只有仍存在未交付文件时，才在同一个 Agent 循环内追加最多一次续跑指令。

续跑保留任务、会话、文件范围和原有轮次预算，继续消耗同一个 broker 的物理请求额度。它不新建一个独立任务，也不重新发放预算。策略配置、续跑和收尾事件写入 NDJSON，由独立检查器再次核对。

文件摘要变化只能证明交付内容发生变化。生成阶段的成功结果仍不等于候选测试已执行通过；独立验收另行检查源码、文件范围、候选字节、基线与行为变异。持续未交付或原有额度耗尽时仍应失败。

## 模型输出与终态证据

实际 provider 响应边界记录 `model_response_summary`：模型轮次、Unicode 字符数、UTF-8 文本字节数、工具参数字节数、工具调用数量及结束原因。摘要不保存模型正文或工具参数内容。

诊断中的 `lastRoundOutput` 来自该模型响应事件，运行时最终结果另记为 `finalResultOutput`。因此预算错误或交付失败说明不会被冒充为模型最后输出。旧日志缺少响应摘要时保留未知值。字节数和字符数不等于 token 数，更不能作为服务商账单。

终态解析保留可解析事件和用量，同时统计非 NDJSON 行，并仅保留有限条数和长度的样本。噪声、缺少结果、多结果、结果不是最后事件及错误结果分别归因；保留诊断不意味着噪声流可以通过严格验收。

## 交互终端启动就绪

终端就绪修复提交为 `74a9ea88a71fe6b02fb65a3f762f0ac956d1e1db`。旧实现可能在异步初始化期间先显示 Ready，输入处理器此时尚未安装，立即提交的完整首轮输入会丢失。真实 ConPTY 在受控延迟 500ms 时复现该问题。现在先显示 Starting，输入和关闭处理器均安装完成后才显示 Ready。同一四步排队及中断探针在原 120 秒上限内通过，新增真实 PTY 回归及 194 项相关本地测试通过。

这次改动改变交互 REPL 及内置 changelog 的字节。原 18 项原生运行时和 10 项支持源码仍未变，三个其他产品源码树一致；不把旧候选视为整棵新 CLI src 的相同制品，也不新增原生成绩。原 Windows GHA 失败、受控复现和修复收据分别保留，最终公开包回读已通过。

## 预算收尾与 IDE 检查点

显式启用恢复策略的 CLI 与 JetBrains 验证会话在剩余模型轮次或物理请求额度接近阈值时，请求一次主动收尾。请求本身继续受原预算约束；它只促使模型保存已有工作并形成合法终态，不保证模型一定完成任务。

适配器在停止初次 IDE、进入重启之前保存候选文件快照、摘要和字节数。路径、文件类型、别名、大小和凭据内容检查继续有效；初次执行失败时也尝试保留已有文件，无法保存的条目明确记录原因。

只有在已核实的模型/物理额度耗尽且没有合法检查点时，才归因 `budget-exhausted-without-checkpoint`。合法终态之后发生的其他 UI 或重启故障不能改记成预算故障。检查点、宿主恢复与候选测试结果分别报告。

## 首装检查与独立验收

首装 CLI 在 broker 创建和模型请求之前，独立执行 `--version`、`--help`。自检收据记录两项结果，并明确没有使用模型额度；自检失败直接归为 `cli-install-self-check-failed`。

原生生成和 Linux 独立验收具有不同收据。验收绑定执行提交、冻结项目、候选软件包、交付内容和原始摘要，再执行基线、候选及既定变异；任何失败保持失败，不能用后续单项通过覆盖原始结果。

## 行为测试契约

本轮采用原计划允许的行为契约指导方案，保留六个文件工具，没有新增模型测试执行工具。指导要求依据真实公开 API 构造正反对照、验证相对导入、保留异步与数据类型前提，并限定所有轮询和游标遍历。

原生复验进一步定位了两类测试构造问题：对象展开会丢失 `fs.Stats` 原型上的类型方法；协议 turn interrupt 与调用方 AbortSignal 引起的会话清理是不同路径。后者必须观察实际返回给受阻工具的拒绝值，不能只看拒绝事件或中断结果。Stats 指导修复后的新原生尝试已通过候选与变异验收。取消路径指导修复后的新尝试通过基线、候选及目标变异，但模型耗尽原有 40 轮而没有合法终态，整体仍失败；这触发了将已有预算收尾扩展至显式 CLI 验证会话的修复。新运行时绑定新候选后的独立尝试已在 34 次完整记账请求后正常结束，并通过 21 项基线、3 项候选测试及取消变异。该次提前自然结束，没有实际触发预算提示；原候选及失败收据继续保留。

## 已验证证据与限制

逐样本结果及原始失败记录在 [原生证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/verify01-cli-ide-runtime-v2-native-validation.json) 和 [实施验收清单](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/verify01-cli-and-ide-plugin-improvements.md)。首装、verify-07/10、Stats 修复后的 verify-13 及 verify-30 已有独立验收通过的分项证据。verify-33 的宿主、收尾与重启通过，生成的预览测试仍记为失败。新运行时 verify19 的生成及独立验收均已通过。 [v3 独立复测](https://github.com/longfa/chainlesschain/actions/runs/46445024351)

单项复验、不同执行提交以及历史轮次分别保留，不拼接为新的完整 45/45，也不把受控接口测试算成真实模型成绩。模型测试写错 DOM 预览形态可以导致候选失败，即使同一次 IDE 的预算收尾、快照与重启已经通过。

Windows 实际安装的 v3 CLI 包另通过四项受控接口回归：一次续跑后交付、持续未交付仍失败、原三轮预算内收尾完成、忽略收尾仍在原上限失败。安装锁和 18 项实际源码摘要已核验，版本与帮助自检在创建 provider 前完成。它们不使用付费模型，也不替代原生成绩或最终发行门禁。

发行宿主检查还发现测试驱动直接调用菜单项 `doClick()`，导致调用方菜单在模型设置对话框下仍保持活动。真实 Rhino/Swing 回放复现该状态；改用原生菜单动作后，21 项 Swing 回归和 76 项宿主/恢复/记录契约测试通过。此次仅修改测试驱动，产品 UI 与既有 45 秒断言不变。上一准备提交 R5 的 IDE 主工作流 46459034421 已通过全部 18 项必需检查，包括六项 JetBrains 真实宿主和三个系统上的 VS Code 稳定版、最低支持版检查。Windows 与 macOS 2025.2 的新宿主产物各核验两个完整初始/恢复清单、104 项文件摘要，以及每阶段实际执行的 17 项宿主测试和 21 项 Swing 回归。原 macOS EDT 冻结与 Windows Maven403 证据继续保留；新宿主通过不证明旧冻结的全部成因。补充 ARM64、P0-S 与完整 CLI 发行门禁仍须各自通过。

本轮没有新增速度、吞吐或费用基准。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保持不变。原生客户端仍以最后已核验历史版本 **v5.0.3.145** 为准，旧下载源不可用，源码 **v5.0.3.146** 不代表新安装包；本轮不新增客户端发行。

## 发布与文档来源

两个 IDE 的正式发布工作流均通过，包含 macOS 宿主检查。Open VSX 公开 VSIX 的 SHA-256 与正式制品相同。JetBrains 公开 ZIP 的封装摘要不同，解压后的 634 个文件（含 JAR）均与正式制品一致。 [发布凭证](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release168-public/publication.json)

CLI 与 IDE 制品来源记在发布凭证中。本文源文件位于 `docs/design/`，由仓库同步脚本生成用户文档与设计站副本。

## 关键文件

- `packages/cli/src/lib/native-delivery-recovery.js`：交付核对、模型输出摘要与有界恢复。
- `packages/cli/src/runtime/agent-core.js`：实际模型响应边界及同一循环续跑。
- `packages/cli/src/runtime/headless-runner.js`、`headless-stream.js`：协议事件投影。
- `packages/cli/src/lib/eval/stream-terminal.js`：终态验证和诊断。
- `packages/cli/scripts/verify01-native-task-campaign.mjs`：首装检查及原生执行。
- `packages/jetbrains-plugin/scripts/verify01-native-task-adapter.mjs`：重启前快照与失败归因。
- `packages/cli/scripts/verify01-lk-followup.mjs`：源代码核实后的行为契约指导。

## 相关文档

- [用户升级与故障排查](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-30-168.html)
- [上一轮发行设计](./release-runtime-update-2026-11-29-167)
- [当前运行时总览](./cli-runtime-current)
