# CLI 0.166.188 原生评测归因与补测

原始 `v2-errata-8` 首轮为 13/19，6 项失败、2 项外部中断、24 项尚无可计分结论。原生第一修正轮新增 `verify-02` 通过。历史报告、包清单和交付保持原样。以下工程回放使用冻结项目 `880aa659c923a313bf682a87a854adaa36b76866`。 [原始独立验收](https://github.com/longfa/chainlesschain/actions/runs/49419426464/artifacts/16833703735)

## 交付回放与题面修订

- `verify-02`、`verify-03` 和 Windows JetBrains 首装的原始交付分别涉及能力字段、Ark 型号名称和精确费率断言。冻结实现回放验证了字段与费率，`verify-03` 工程对照检出 9 个变异。第九版勘误补充对应题目及首装要求。 [目录与费率回放](./catalog-replay.md)
- `verify-07` 将较早的分页结果拼到前面后，仍按相反的方向比较相邻页。修正为较新页的第一条序号等于较早页最后一条加一。 `verify-11` 在首次提交前修改了待处理日志，触发了版本冲突。工程回放先提交待处理状态，复查完成后的迟到答案及相同快照在原会话和其他会话的恢复行为。两个样本合计原稿通过 0/3 项测试，工程修正后通过 3/3，检出 4/4 项行为变异。第九版题面明确了 `verify-11` 的恢复范围。 [07 交付](https://github.com/longfa/chainlesschain/actions/runs/49419426464/artifacts/16828785351) · [11 交付](https://github.com/longfa/chainlesschain/actions/runs/49419426464/artifacts/16823254060)
- `verify-10` 原稿把 `bg-b` 从 `waiting` 改为 `running` 后，先和旧快照比较，随后才读取更新后的权威文件。候选 SHA-256 为 `d5a4bbea1dbc641b3cdf8ea6462befccc15fa7230dd0fc4bbd2e23772a092ac3`。在与冻结项目逐字节一致的索引实现上，原稿复现相同失败，去掉旧快照断言后通过，恢复「复用旧索引」变异后再次失败。第九版题面明确每一步比较索引与同一时点的权威快照。 [原始运行](https://github.com/longfa/chainlesschain/actions/runs/49419426464)
- Linux CLI 替代样本 `verify-34` 已给出报告命令，但旧验收器拒绝了末尾的 `|| report_exit=$?`，也将明确标注的 1+1 JSON 示例当成正式分母。修复后同一 Markdown 原稿通过本地验收器复放，附加其他命令和示例计数矛盾仍会被拒绝。验收器只解析文档中的调用，从不执行该文档提供的命令。原独立验收失败保留，新实现的工程结果单列。 [替代样本运行](https://github.com/longfa/chainlesschain/actions/runs/49467291945)

## 诊断和计分修复

`verify-09` 与 `verify-32` 都在 npm 安装阶段中断，分别为 tarball HTTP 404 和网络读取超时。旧验收在读取缺少的恢复策略时退出。修复后生成器在安装前记录恢复策略，并保留安装原始失败类别。离线回放两个归档的 stderr 和早期失败分支，均能产生 `host_preparation` 的外部中断结论。 [09 验收日志](https://github.com/longfa/chainlesschain/actions/runs/49419426464/job/152169133714) · [32 验收日志](https://github.com/longfa/chainlesschain/actions/runs/49419426464/job/152169129723)

两份 Windows CLI 归档的 144 对物理请求与响应在本地回放。两项第 73 次请求均由评测 broker 拒绝，其前 72 次请求都有用量。其余 12 份相关交付归档也记录了同类拒绝或对应的宿主错误。后续回执将记录 `diagnostic_budget` 和 `DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED`，保留已有用量。第九版在剩余 6 次时提醒保存与回读，并保留最后一次请求用于文本交付。第八版继续使用原先的提醒。补测或修正中断时，汇总保留该槽位已有的可归因验收结论，并单列中断的修正轮次。 [验收报告](https://github.com/longfa/chainlesschain/actions/runs/49419426464/artifacts/16833703735)

这 14 项是 `verify-01`、`verify-06`、`verify-12`、`verify-18`、`verify-19`、`verify-21`、`verify-22`、`verify-27`、`verify-30`、`verify-31`、`verify-35`、`first-run-win32-cli`、`first-run-win32-vscode` 和 `first-run-linux-cli`。

## 同一轮的补测槽位

下列补测使用与原轮完全相同的公开包和第八版题目。macOS runner 容量不足的 8 个槽位使用同类 CLI、VS Code 或 JetBrains 入口补跑，功能验收时保留原样本 ID。补测平台只代表该平台上的执行证据。

| 原槽位                                                        | 补测平台与入口    | 补测首轮 | 原因与运行记录                                                                                                                                             |
| ------------------------------------------------------------- | ----------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-16`、`verify-25`、`verify-34`、`first-run-darwin-cli` | Linux CLI         | 3/4      | macOS runner 未分配。 [补测](https://github.com/longfa/chainlesschain/actions/runs/49467291945)                                                            |
| `verify-08`、`verify-17`、`first-run-darwin-vscode`           | Linux VS Code     | 3/3      | macOS runner 未分配。 [补测](https://github.com/longfa/chainlesschain/actions/runs/49467305616)                                                            |
| `first-run-darwin-jetbrains`                                  | Windows JetBrains | 0/1      | macOS runner 未分配。 [补测](https://github.com/longfa/chainlesschain/actions/runs/49467315652)                                                            |
| `verify-24`、`first-run-linux-jetbrains`                      | Linux JetBrains   | 1/2      | Gradle HTTP 429。 [原平台复跑](https://github.com/longfa/chainlesschain/actions/runs/49467332230)                                                          |
| `verify-32`                                                   | Linux VS Code     | 1/1      | npm 下载超时。 [原平台复跑](https://github.com/longfa/chainlesschain/actions/runs/49468431661)                                                             |
| `verify-09`                                                   | macOS JetBrains   | 待计分   | npm tarball HTTP 404。复跑完成安装后用完 72 次评测请求，候选测试未能加载。 [原平台复跑](https://github.com/longfa/chainlesschain/actions/runs/49468454555) |

按槽位汇总首轮为 21/30（70.0%），45 个槽位中有 30 个已计分，其余 15 个待计分。8 个 macOS 替代槽位全部有独立结论，首轮 6/8。两项原先因 Gradle 限流中断的槽位均已在原平台取得后续结论。每个槽位仅计一次。

Windows JetBrains 替代的 macOS 首装样本在两轮修正后仍未通过。首轮和两份修正都能交付，分别因读取不存在的记录字段、调用不存在的 `origins.list()` 和调用不存在的 `authority.rewindFromItems()` 未通过回归测试。 [首轮](https://github.com/longfa/chainlesschain/actions/runs/49467315652/artifacts/16845637645) · [第一次修正](https://github.com/longfa/chainlesschain/actions/runs/49467315652/artifacts/16848265377) · [第二次修正](https://github.com/longfa/chainlesschain/actions/runs/49467315652/artifacts/16848982638)

修复 `verify-34` 验收器后，在 GitHub Actions 以原交付、原题目和新验收器独立复验，结果 1/1。交付文件 SHA-256 为 `5d81a3041b89f9e5b8dce16ee6f64e4ef7fd2eb1815ca9299cfb8246fc8c1a78`。保留首轮记录，复验结果单独登记。 [独立复验回执](https://github.com/longfa/chainlesschain/actions/runs/49473485552/artifacts/16847698908)

## 第九版定向复测

| 原生入口          | 样本                                            | 运行记录                                                                      |
| ----------------- | ----------------------------------------------- | ----------------------------------------------------------------------------- |
| Windows CLI       | `verify-10`、`verify-19`、`first-run-win32-cli` | [独立复测](https://github.com/longfa/chainlesschain/actions/runs/49472771331) |
| Windows VS Code   | `verify-11`                                     | [独立复测](https://github.com/longfa/chainlesschain/actions/runs/49472784615) |
| Windows JetBrains | `verify-03`、`first-run-win32-jetbrains`        | [独立复测](https://github.com/longfa/chainlesschain/actions/runs/49472801870) |

- `first-run-win32-cli` 首轮完成原生交付并通过验收。相同槽位在第八版用完请求后未成功交付。 [回执](https://github.com/longfa/chainlesschain/actions/runs/49472771331/artifacts/16849350504)
- `verify-10` 首轮已改用新快照，但用 7 字节的 `running` 和 8 字节的 `finished` 构造等长修改，独立验收复现 46 与 47 字节的差异。工程回放改用等长的 `waiting` 后通过。原生第一次修正也已通过独立验收。 [首轮](https://github.com/longfa/chainlesschain/actions/runs/49472771331/artifacts/16847899511) · [修正](https://github.com/longfa/chainlesschain/actions/runs/49472771331/artifacts/16849960983)
- `verify-19` 完成了原生交付。两轮原生修正都没有通过「取消后发出第二条审批」的断言。首轮模拟迭代器收到中断后仍返回成功，测试因此等不到第二条审批。冻结实现上复现 2/3 项通过。在模拟迭代器返回结果前调用 `options.signal.throwIfAborted()` 后，原有三个测试均通过。 [首轮](https://github.com/longfa/chainlesschain/actions/runs/49472771331/artifacts/16849120692) · [第二次修正](https://github.com/longfa/chainlesschain/actions/runs/49472771331/artifacts/16848274822)
- `verify-11` 首轮试图执行一次未提供路径的 `edit_file`，运行时在执行前拒绝，评测记为 `tool-settlement-unverified`。候选测试还将不同会话的存储接到了同一份模拟日志，触发 `Invalid background interaction journal record`。工程回放按会话键分开日志，用公开的 `INTERACTION_BINDING_MISMATCH` 错误验证已完成记录的跨会话拒绝，原有两项候选测试均通过。独立验收仍为待计分。 [回执](https://github.com/longfa/chainlesschain/actions/runs/49472784615/artifacts/16849495388)

这三份第九版候选在冻结实现的工程回放中合计通过 6/6 个测试，分别应用登记的行为变异后检出 4/4。回放使用 `verify-10` 候选摘要 `75818810e745fef8e741bc75e3ebb4d7a1d530ca3902845d8f1708317b939f18`、`verify-11` 摘要 `50341386f37555f1e7f885639420dcbab6b3783f018534accfaa4bd5a2a9010a` 和 `verify-19` 摘要 `0c8550bad6f114e4958705c8aafcf6ee9826c5ebb0a3affda8b5fbdade7f8d36`。

定向复测计划 6 项，首轮 1/5，1 项待计分。第一次修正通过 1/4，汇总升至 2/5。第二次修正通过 0/3，最终仍为 2/5，待计分 1 项。两项 JetBrains 修正最终分别在基础费率与长上下文费率的断言上失败。对触发样本的工程回放记录在模型目录页。 [`verify-03` 第二次修正](https://github.com/longfa/chainlesschain/actions/runs/49472801870/artifacts/16852057442) · [JetBrains 首装第二次修正](https://github.com/longfa/chainlesschain/actions/runs/49472801870/artifacts/16851748805) · [模型目录回放](./catalog-replay.md)
