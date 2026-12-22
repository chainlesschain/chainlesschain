# CLI 与 VS Code 首稿失败复核

这份记录只覆盖已核验的首稿，保留独立验收原判。JetBrains、后续修正和无交付的中断另计。两个入口共 30 个计划槽位，本次本地快照已有 30 份独立回执，其中 18 份通过、12 份失败。此处仅报告两个入口的首稿结果。

对照 CLI 0.166.194、VS Code 0.37.230 与候选 CLI 0.166.196、VS Code 0.37.232。两轮维护的项目均为 `880aa659c923a313bf682a87a854adaa36b76866`。每份独立回执均核对 ZIP 和检查摘要、交付摘要与候选文件摘要。未执行候选代码。[逐稿证据](./first-pass-cli-vscode.json)保留脱敏工件号与摘要。

## 与上一轮比较

在题目和验收规格一致、平台与入口相同、两轮都能计分的样本中，首稿通过从 22/26 变为 17/26。下表只对照当前已有回执的共同样本，硬件架构可能不同。

| 入口    | 本轮全部首稿 | 共同样本上轮 | 共同样本本轮 |
| ------- | -----------: | -----------: | -----------: |
| CLI     |         9/15 |        11/13 |         8/13 |
| VS Code |         9/15 |        11/13 |         9/13 |

- 同题由失败转为通过的样本为 `verify-02`。
- 同一题面、平台和入口从通过转为失败的有 6 个槽位，包括 `first-run-win32-cli`、`verify-10`、`verify-11`、`verify-19`、`verify-26`、`verify-35`。这些槽位均在两轮记录中缺少固定的预检镜像。两轮均有该限制，无法单独据此解释变化。
- 由通过转失败的样本合计物理请求由 368 次变为 198 次，其中 `verify-19` 记录到本轮请求次数耗尽。仅由请求次数变化无法确定交付质量变化原因。
- `verify-11` 有 12 次读取暂停和 5 次搜索不完整。第 13 条工具结果已返回更新前取快照指纹的线索，末次写入前共匹配 13 次。因此，读取暂停不足以单独解释本次错误。
- `first-run-darwin-vscode`、`verify-08` 采用修订题面，分别保留原判。`verify-28` 本轮通过，但题面同样修订，未计入共同样本。Linux CLI 首装上一轮因请求次数耗尽未决，本轮已有独立判定，不能算作通过转失败。
- 两轮都失败不代表同一缺陷复发。以 `first-run-win32-vscode` 为例，上轮导入了未导出的映射，本轮导入有效，错误发生在具体型号和可选字段。两轮 `verify-07` 均有数量矛盾，上轮错在末页序号，本轮错在总条数。
- `verify-04` 上轮遗漏区域和合并条件，本轮构造了非法输入。`verify-08` 上轮混淆模块导出与实例方法，`first-run-darwin-vscode` 上轮额外断言缺失会话必须抛错，本轮两者都未驱动投影回放。上轮判据见 `docs/research/cli-ide/evidence/codex-claude-20261220/first-pass-review.md`。
- 所有下列失败都发生在既有基线全部通过之后。独立检查区分了断言失败、候选执行异常与行为变异漏检。表中“断言 / 异常”是候选测试失败数，变异漏检另列。

## 首稿回执与触发点

| 样本和实际入口                            | .194 → .196 |                                                                                           本轮验收工件 | 基线通过 | 断言 / 异常 | 触发点                                                                                                                     |
| ----------------------------------------- | ----------- | -----------------------------------------------------------------------------------------------------: | -------: | ----------: | -------------------------------------------------------------------------------------------------------------------------- |
| `first-run-darwin-vscode` · darwin-vscode | 失败 → 失败 | [17510620792](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17510620792) |    59/59 |       2 / 0 | 仅创建历史投影，未驱动事件回放和结束回调。第 56、75 行均读到空数组，预期各有 4 条消息。                                    |
| `first-run-linux-cli` · linux-cli         | 未决 → 失败 | [17510180773](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17510180773) |    22/22 |       2 / 0 | 第 84 行把 gpt-6.1-sol 的缓存读倍率写成 0.1。冻结目录实际为 0.05，导致第 114 行的价格核对也失败。                          |
| `first-run-win32-cli` · win32-cli         | 通过 → 失败 | [17509633271](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17509633271) |    75/75 |       1 / 0 | 第 42 行把自定义网关的窗口来源限定为 provider-default。所选 gpt-4o 命中旧目录，实际为 legacy-catalog，仍属于估算。         |
| `first-run-win32-vscode` · win32-vscode   | 失败 → 失败 | [17508354837](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17508354837) |    75/75 |       1 / 2 | 第 18 行使用未登记的 Astra 标识。第 27 行直接展开 Sol、Luna 未提供的 serviceTiers，两次抛出 TypeError。                    |
| `verify-04` · linux-cli                   | 失败 → 失败 | [17509868744](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17509868744) |    22/22 |       0 / 1 | 第 48 行把 200 减去所选型号的阈值 100000 作为第二笔输入，得到负数。第 49 行汇总触发非法 inputTokens。                      |
| `verify-07` · darwin-cli                  | 失败 → 失败 | [17507805838](https://github.com/longfa/chainlesschain/actions/runs/50961405789/artifacts/17507805838) |    40/40 |       1 / 0 | 独立夹具先写 8 条、再写 7 条，完整序列校验后在第 117 行额外要求 16 条，实际 15 条。                                        |
| `verify-08` · darwin-vscode               | 失败 → 失败 | [17510136772](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17510136772) |    59/59 |       2 / 0 | 第 43、68 行只创建历史投影，未回放输入完成回调。第 46 行分支创建结果和第 73 行执行标记均为 undefined。                     |
| `verify-10` · win32-cli                   | 通过 → 失败 | [17509282553](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17509282553) |      2/2 |       1 / 0 | 第 90 行要求覆盖后文件字节数不变。原状态文件 79 字节，改写用紧凑 JSON 得到 62 字节，未形成等长对照。                       |
| `verify-11` · win32-vscode                | 通过 → 失败 | [17510500341](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17510500341) |    17/17 |       0 / 1 | 第 65 行先修改本地日志，第 71 行才调用更新入口。未落盘的新指纹与持久化快照不符，在写入保护处抛错。                         |
| `verify-19` · win32-cli                   | 通过 → 失败 | [17508943119](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17508943119) |    21/21 |       2 / 0 | 第 8 行同时发送旧式批准布尔值与字符串 decision。结构化校验拒绝该字符串，第 98、176 行的正例均未获准。                      |
| `verify-26` · darwin-vscode               | 通过 → 失败 | [17510655604](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17510655604) |    14/14 |       2 / 0 | 第 27 行在不支持的 schema 回退中寻找普通字段。第 44 行按原字段名查找，未采用受支持字段的 JSON 数组键。两次均为 undefined。 |
| `verify-35` · darwin-vscode               | 通过 → 失败 | [17509050671](https://github.com/longfa/chainlesschain/actions/runs/50964616993/artifacts/17509050671) |    81/81 |       0 / 0 | 原实现上候选 3/3 通过。可重试正例使用 503，但直接和 cause 包装的准入拒绝都缺少可重试条件，移除准入保护后仍未回退。         |

## 与产品改动的关系

- 两轮使用同一个冻结项目。该快照上的计数、费率、审批协议和持久化约束没有随生成器升级而改变。当前证据能确认候选夹具或断言问题，不能把个别稿件变化直接归因于生成器更新。
- 10 个失败槽位因 `image-not-pinned` 没有执行预检。新加的导入检查只能核验可解析的模块与导出，无法验证目录记录、状态指纹、事件回调或测试对照是否正确。Linux 样本 `first-run-linux-cli`、`verify-04` 的末稿预检已有与独立验收相符的错误，属于检出后未修好。
- `first-run-darwin-vscode`、`verify-08`、`verify-11`、`verify-26` 曾收到目录搜索不完整提示。冻结项目的字面 NUL 会影响检索完整性，但没有证据表明其直接造成这些特定断言失败。请求数和读取暂停次数只作关联线索。
- 交付前能否看到相关源码可由成功读取或单文件检索命中记录交叉核对。10 个失败槽位在末次写入前已经返回对应的实现线索。逐稿证据中 `sourceCue` 的位置按工具结果从 1 起计，仅证明该片段曾返回，不保证它留在最后一次模型上下文。未匹配特定片段也不能证明模型从未获得相关信息。
- `verify-35` 的验收要求能识别准入保护被移除。题面已要求每个负例对有效夹具只作一项改变。两种拒绝若未保留正例的可重试条件，即便移除准入保护也不会发起回退，无法证明保护生效。保留原判。

## 分项判断

- `first-run-darwin-vscode`（投影未消费）。创建投影对象不会自行建立分支。题面和验收已修订，不能与 .194 当作同题变化。 依据为 `session-transcript-history.js:484–509`。
- `first-run-linux-cli`（型号费率）。同系列不同型号的费率不同。上轮此槽未决，本轮有独立失败，不能据此称为通过转失败。 依据为 `model-context-catalog.js:154–158、llm-pricing.js:67–76`。
- `first-run-win32-cli`（目录回退）。题面明确允许两种估算分支。未见模型身份认证错误。 依据为 `model-capabilities.js:162–181`。
- `first-run-win32-vscode`（目录字段）。题面要求精确型号并按型号核对可选字段。静态导入校验无法证明具体目录条目和字段存在。 依据为 `model-context-catalog.js，DOCUMENTED_OPENAI_MODELS`。
- `verify-04`（非法计价夹具）。原计价接口拒绝负输入。该组样本未到达长短请求定价断言。 依据为 `model-context-catalog.js:228–245、usage-pricing-context.js:227`。
- `verify-07`（计数断言）。分页接口按已有记录返回。未见游标漏项证据。本次在 macOS Intel 同入口补跑。 依据为 `session-transcript-history.js:108–122、504–509`。
- `verify-08`（投影未消费）。与对应的 macOS VS Code 首装同一错误。题版 25 修订了历史前缀与分支正文核对，不能按原题评价增减。 依据为 `session-transcript-history.js:484–509`。
- `verify-10`（夹具编码）。原实现以两空格缩进持久化。测试在检查索引失效前就失败，没有证据表明索引错误。 依据为 `background-agent-supervisor.js:1287`。
- `verify-11`（持久化顺序）。更新入口先对传入对象取指纹，变更应在回调中完成。未见跨会话恢复错误。 依据为 `background-interaction-journal.js:509–530、584–598`。
- `verify-19`（审批协议）。有效的结构化批准需要带 kind 的对象和对应绑定。未见迟到请求越权。 依据为 `headless-stream.js:673–712、2773–2849`。
- `verify-26`（字段映射）。回退仅提供受保护的 answer-json。两项断言均未证明敏感字段被持久化。 依据为 `question-draft-contract.js:60–117`。
- `verify-35`（变异未检出）。任务要求负例只改动有效夹具的一项条件，直接和 cause 包装拒绝均需保持备用端可用。夹具同时移除了可重试信号，破坏对照。未见题面或检查器缺陷。 依据为 `model-failure-policy.js:16–35、fallback-model.js:106–124、verify01-lk-followup.mjs（对照要求）`。

本记录不含请求正文、模型回答、候选代码、用户数据或工作区路径。
