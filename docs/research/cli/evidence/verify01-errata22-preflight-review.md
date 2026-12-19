# VERIFY01 两轮修正与草稿预检复盘

`v2-errata-21` 首轮独立验收通过 28/45。第一轮修正通过 9/17，累计 37/45。第二轮修正通过 5/8，累计 42/45。审批、分页等首轮通过项和修正后通过项见逐样本回执。 [原始工作流](https://github.com/longfa/chainlesschain/actions/runs/50311584890) · [逐样本回执](./release192-public/verify01-verdicts.json)

首轮 17 个失败回执中，14 个在原实现上报 `CANDIDATE_REGRESSION`，1 个测试无法加载，2 个未检测到登记的行为更改。9 个首次安装样本中，4 个首轮通过，4 个在第一轮修正后通过。交付前既需要运行原实现上的候选用例，也需要检查登记的独立行为对照。 [发布版复盘](./release192-public/verify01-review.md)

| 样本                  | 第一轮修正                                                           | 第二轮修正                                                                                                    |
| --------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `first-run-linux-cli` | 增加了多请求混合阶梯对照，缺少缓存输入跨阈值对照。                   | 同一覆盖缺口持续存在。最终草稿的在线预检与原始实现上的 5 项断言都通过，独立验收发现缓存阈值回归时仍全部通过。 |
| `verify-09`           | 断言 `compact()` 返回 `true`，测试在执行来源摘要正反例前就失败。     | 保留相同断言，未抵达 `rewind` 的核验路径。Windows JetBrains 运行记录的隔离预检状态为 `unsupported-host`。     |
| `verify-28`           | 解决了初稿的表单元素定位问题，仍把未选中的空占位项写进预期提交对象。 | 同样的提交对象断言再次失败。Windows CLI 运行记录的隔离预检状态为 `unsupported-host`。                         |

Linux 样本复现了预检的通用覆盖缺口。检查器只选择第一个行为对照，因此互相独立的后续分支直到独立验收才被检查。`v2-errata-22` 给启用行为预检的任务选取完整对照集，由有截止时间的隔离检查器执行。模型和 IDE 接收通用的缺少行为覆盖提示。独立验收签发自己的回执，历史题版按原注册身份复现。

原始第二轮 Linux 草稿按回执中的摘要回放。未改实现上 5 项通过，首个对照能触发断言失败，新增的后续检查发现了它遗漏的缓存分量。改好的夹具通过 6 项断言，能识别该题登记的 6 个独立行为更改。两项 Windows 交付的工程回放确认公开契约分别是更新后通过 `rewind` 核验和省略未选中的可选字段。新的题目修订覆盖对应首次安装样本。 [题目登记](../verify01-project-revisions/2026-12-19-lk-task-edition-2-errata-22.json)

公开包的验证入口原来只读取扁平的 IDE 发布记录。用 0.166.192 的实际嵌套工作流与回读记录复现了读取失败。现在可绑定两种记录，同时校验版本、源码、标签、工作流结果和公开包证据。新一轮可用发布源绑定的三款公开包原生执行。 [包组合](../verify01-package-sets/2026-12-19-lk-public192-errata22-v8.json) · [发布回执](./release192-public/publication.json)

## 三个样本的原生复跑

`v2-errata-22` 使用 CLI 0.166.192、Open VSX 0.37.228、JetBrains 0.4.242。三项首次独立验收全部计分，通过 1/3。Windows JetBrains 恢复了一次提供方请求并完成交付。三个样本在上一题版的首轮都未通过。36+9 历史评分按各题版回执复现。

| 样本及原生入口                                      | 首次独立验收                              | 回执                                                                            |
| --------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------- |
| `first-run-linux-cli`，Linux CLI                    | 通过，4 个候选用例检测了 6 个登记行为更改 | [`f4f1ca50`](https://github.com/longfa/chainlesschain/actions/runs/50399639723) |
| `verify-28`，Windows CLI                            | 失败，启用结构化表单后查询不存在的文本框  | [`9f7934fc`](https://github.com/longfa/chainlesschain/actions/runs/50399653819) |
| `verify-09`，Windows JetBrains，替代计划 macOS 宿主 | 失败，压缩后的回退凭据用了压缩前的消息数  | [`9f163c63`](https://github.com/longfa/chainlesschain/actions/runs/50399646313) |

Linux CLI 在首次交付前收到计价桶数量和金额差异提示，最终保存稿通过完整预检并提交独立验收。首次交付的摘要 `sha256:2a70c0c8f381babdc76f9912869d76c429c89a728ccadd6d161288a41a12aabf` 与通过预检的稿件一致。两项 Windows 运行记录的执行预检状态为 `unsupported-host`。

`verify-28` 第一轮修正改用正确的控件时丢掉了 `elicitation` 标志，回执摘要以 `c985de06` 开头。第二轮恢复标志，却更换了 schema 顺序，预期标签和草稿字段表没有跟随这次更改，回执摘要以 `30d53934` 开头。工程回放让 schema、草稿字段和断言使用同一顺序，并按渲染结果计数。两项用例通过，迟到快照覆盖用户输入的行为更改触发了断言失败。正式记录为两轮修正后仍失败。 [Windows CLI 工作流](https://github.com/longfa/chainlesschain/actions/runs/50399653819)

`verify-09` 工程回放核对了压缩后可见消息数与原始历史序号上界两个量。前者进入回退凭据，后者用于校验保留条目对应的历史位置。工程稿通过正常来源对照，忽略来源摘要的行为更改触发了断言失败。 [Windows JetBrains 工作流](https://github.com/longfa/chainlesschain/actions/runs/50399646313)

`verify-09` 第一轮原生修正改用了压缩后的消息数，继续将保留条目数传给 `branchPrefix`。压缩后的条目仍携带稀疏的原始历史序号，校验需要原始序号边界。独立验收在下一处断言收到 `null`，回执摘要为 `sha256:80a1fc84d127803ebfe68c951caa2b3d95681644a1d76930c474d3facd2ecf48`。 [第一轮独立验收](https://github.com/longfa/chainlesschain/actions/runs/50399646313)

`verify-09` 第二轮原生修正通过了 `rewind` 的断言。回退完成后，保留条目已是完整的当前上下文，`branchPrefix` 返回传入的上界。草稿传入回退前的 `5` 并断言回退后的 `4`，独立验收回执为 `sha256:bcf2cc014fdf90438373b30befc72f7ec7955fd9b525b943dceee6fccd8753aa`。工程回放将已验证的回退位置传入这一处调用后通过，并确认忽略来源摘要会触发失败。 [第二轮独立验收](https://github.com/longfa/chainlesschain/actions/runs/50399646313/job/155535145038)

两项 Windows 样本的初稿和两轮原生修正均按原交付稿在冻结源码 `880aa659c923a313bf682a87a854adaa36b76866` 上回放，复现了六份独立回执的失败。两份工程稿共通过 3 项用例，各自检测到对应的行为更改。正式分数以原生交付的独立验收为准。

| 阶段       | 本阶段通过 | 已通过样本 |
| ---------- | ---------: | ---------: |
| 首轮       |        1/3 |        1/3 |
| 第一轮修正 |        0/2 |        1/3 |
| 第二轮修正 |        0/2 |        1/3 |

三个复跑样本全部计分，外部中断和待验收均为 0。

## 第 23 版修订

重新运行 `verify-28` 第二轮的原交付时，Vitest 报告 `Toppings` 和 `Confirmed` 的位置互换。公共差异报告删掉了中间的 `Confirmed`，回执只剩一行删除和一行新增，两行都是 `Toppings`。这一格式化规则由 CLI、VS Code 和 JetBrains 的独立验收共用。第 23 版保留差异行相邻的上下文。用原交付再次回放，反馈显示了字段的移动，原实现上的断言仍判失败。 [触发回执](https://github.com/longfa/chainlesschain/actions/runs/50399653819)

`verify-09` 的题面区分压缩后可见消息数、当前历史序号上界和 `rewind` 返回的截断位置。`verify-28` 明确结构化表单标志、字段顺序以及枚举选项对应的独立控件。对应首次安装的 JetBrains 样本使用同一份修订题面。验收沿用原登记的行为检查。在冻结源码上，修正后的工程稿通过 3 项原实现用例，检测到了两题的全部 5 个行为更改。 [题目登记](../verify01-project-revisions/2026-12-19-lk-task-edition-2-errata-23.json) · [包组合](../verify01-package-sets/2026-12-19-lk-public192-errata23-v8.json)

第 23 版使用同一组公开包定向复跑。三项均完成首次独立验收，首轮得分为 2/3。

| 样本与原生入口                                     | 首轮独立验收                     | 回执                                                                            |
| -------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------- |
| `verify-09`，Windows JetBrains 替代计划 macOS 宿主 | 通过，2 个用例检出 4 个行为更改  | [`23acc94e`](https://github.com/longfa/chainlesschain/actions/runs/50412342683) |
| `first-run-darwin-jetbrains`，Linux JetBrains 替代 | 通过，2 个用例检出 4 个行为更改  | [`5c41af48`](https://github.com/longfa/chainlesschain/actions/runs/50412342686) |
| `verify-28`，Windows CLI                           | 失败，可选字段预期与 schema 不符 | [`58c187e0`](https://github.com/longfa/chainlesschain/actions/runs/50412342709) |

Linux JetBrains 做首次交付前，预检在第 27 行发现 `compact` 的入参结构错误。按预检摘要回放初稿复现了两个 `map` 调用错误。Agent 将投影后的消息放进 `messages`，将规范条目放进 `canonical.outputItems`，同一原生运行里的预检复查通过。正式提交的摘要 `sha256:3bff056f99bd8a089a890af3a64e299b006b587c8d336975e3cc1bf77b917c3d` 与成功的预检复查一致。

Windows 表单首轮把 schema 里的两个可选选项组当成一必填一可选，独立验收显示漏算了 `speed` 的空占位项，且错误期待未选择的 `speed` 出现在提交对象中。按真实 schema 和 DOM 控件数修正工程稿后，两项用例通过，迟到快照覆盖用户输入仍触发断言失败。 [Windows CLI 工作流](https://github.com/longfa/chainlesschain/actions/runs/50412342709)

第一轮原生修正收到相邻差异行和原稿调用点，修正了空占位和提交对象断言。独立验收随后发现控件总数断言仍把结构化表单里不存在的辅助输入框计入，预期 7 个而实际有 6 个。回执为 `sha256:5eefaceb6a10a5bf79f98ef2667f64db7c271cff3416b329134492da46948006`，原交付稿回放复现了该差异。 [第一轮独立验收](https://github.com/longfa/chainlesschain/actions/runs/50412342709)

第二轮原生修正按实际渲染的 schema 控件核对数量和顺序，保留了占位项和提交行为的断言。独立验收通过全部 14 项基线、2 项候选用例及迟到快照行为对照。回执为 `sha256:b410a299a0447656c6fb0a34c607ae808fdff87b5cdd826ed3683e8782fc5adc`，绑定首轮和第一轮修正的失败回执。 [第二轮独立验收](https://github.com/longfa/chainlesschain/actions/runs/50412342709/job/155562090634)

| 第 23 版定向复跑 | 本阶段通过 | 累计通过 |
| ---------------- | ---------: | -------: |
| 首轮             |        2/3 |      2/3 |
| 第一轮修正       |        0/1 |      2/3 |
| 第二轮修正       |        1/1 |      3/3 |

三个定向样本全部计分，外部中断和待验收均为 0。两个 Windows 原生入口的隔离预检状态为 `unsupported-host`。
