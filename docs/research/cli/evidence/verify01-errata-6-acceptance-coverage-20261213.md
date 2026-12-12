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
