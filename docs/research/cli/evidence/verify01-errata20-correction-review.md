# VERIFY01 errata 20 两轮纠正复盘

复盘对象为 [原生 36+9 运行 50214438289](https://github.com/longfa/chainlesschain/actions/runs/50214438289) 和它的[独立验收汇总](https://github.com/longfa/chainlesschain/actions/runs/50214438289/artifacts/17208322493)。任务冻结源码为 `880aa659c923a313bf682a87a854adaa36b76866`。

首轮通过 28/45，17 个失败交付进入第一轮纠正。第一轮实际独立验收 16 个，通过 9 个，另有 1 个因 runner 未分配而中断。累计 37/45。第二轮实际独立验收 6 个，通过 4 个，另有 1 个同样在 runner 分配阶段中断。原始独立验收累计 41/45，其中正式任务 34/36，首次安装 7/9。两次中断各自保留前一轮的可归因结果。

| 样本                        | 首轮                                                             | 第一次纠正                                                                     | 第二次纠正                                                             |
| --------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `verify-02`                 | 能力投影的布尔断言与实际值不符                                   | 对多个型号用了同一套目录证据和投影字段，Astra 记录缺失，Sol 的档位列表也不符   | 按型号核对公开字段后通过                                               |
| `verify-03`                 | 把支持的计价别名当成能力目录精确键，读取 `.pricing` 时失败       | 通过                                                                           |                                                                        |
| `verify-04`                 | 把聚合结果对象当数组比较长度                                     | 把此事件的未缓存输入当成总量并扣掉缓存，错判阶梯，算得 `0.5434`，实际 `1.0943` | 用独立分量计算请求阈值后通过                                           |
| `verify-06`                 | 正向准入后，分解路径读取缺失的夹具字段                           | 通过                                                                           |                                                                        |
| `verify-08`                 | 原实现通过，独立变异检查发现分支隔离断言漏检                     | 通过                                                                           |                                                                        |
| `verify-09`                 | 来源隔离的正例得不到预期投影，截断位置的前置记录也缺失           | 通过                                                                           |                                                                        |
| `verify-11`                 | 用整对象相等比较带有额外公开字段的已解决记录                     | 同一断言仍漏掉 `error: null`                                                   | 核对 `error: null` 以及待处理和已完成的快照后通过                      |
| `verify-19`                 | 取消时等待普通拒绝结果，且把真实回调收到的 `[false]` 断言成 `[]` | 去掉错误的普通结果断言，仍把 `[false]` 断言成 `[]`                             | 修正为 `[false]`，随后错误地等待流从未发出的 `user_message` 作为同步点 |
| `verify-26`                 | 敏感字段夹具的布尔断言失败                                       | 通过                                                                           |                                                                        |
| `verify-27`                 | 草稿存储在进入恢复测试前就拒绝了 `draft-key-1`                   | macOS runner 未分配，未产出纠正回执                                            |                                                                        |
| `verify-35`                 | 备用后端返回使用公开投影，整对象比较包含投影之外的字段           | 通过                                                                           |                                                                        |
| `first-run-win32-vscode`    | 从能力投影读取未定义的数值字段                                   | 通过                                                                           |                                                                        |
| `first-run-win32-jetbrains` | LK 定价响应形状错误，目录查价也对缺失记录直接取 `.pricing`       | LK 定价用例已通过，缺失目录键仍失败                                            | 目录断言修好，重写了已通过的 LK 夹具，将两参数改成了单个对象           |
| `first-run-linux-cli`       | 逐请求计价从错误字段读取费用，得到 `undefined`                   | 通过                                                                           |                                                                        |
| `first-run-linux-jetbrains` | spy 未观察到实际分解路径，错误码与真实准入入口不符               | 正反夹具都在未公开的 `agentRouter.backends` 上调用 `.map()`                    | 改用公开的 `summary()` 后通过                                          |
| `first-run-darwin-cli`      | 以测试设定的序号断言偏移，实际 `7`、预期 `10`                    | 完整正文已重建，仍把两条的最旧页写成固定三条                                   | macOS runner 未分配，未产出纠正回执                                    |
| `first-run-darwin-vscode`   | 分支历史能力绑定被真实恢复路径拒绝                               | 通过                                                                           |                                                                        |

## 冻结源码工程回放

- Windows CLI `verify-19`。逐条送入真实 `runAgentHeadlessStream`，用输入迭代器恢复执行证明上一条迟到答复已经消费。确认第一个回调返回 `false`、第二个仍待决，并由第二个请求自己的绑定授权。原始最终交付 [17208610545](https://github.com/longfa/chainlesschain/actions/runs/50214438289/artifacts/17208610545)。
- Windows JetBrains `first-run-win32-jetbrains`。保留同一份已扣折扣的 LK 响应和美元计价断言，改用冻结源码的 `normalizeLkAccountPart("pricing", data)`。原始最终交付 [17208428362](https://github.com/longfa/chainlesschain/actions/runs/50214438289/artifacts/17208428362)。
- VS Code 草稿恢复 `verify-27`。使用宿主认可的 UUID 键，通过 `register`、`save`、`restore` 从真实持久记录验证匹配，校验不同请求 ID、会话和仍可存值的不同 schema。原生交付入口为 macOS JetBrains，冻结编辑器逻辑在 Windows 本地回放。原始交付 [17198624706](https://github.com/longfa/chainlesschain/actions/runs/50214438289/artifacts/17198624706)。
- CLI 分页 `first-run-darwin-cli`。按独立写入的完整序列推导最旧页长度，保留双向游标、序号连续、全量正文及无重复断言。原生交付入口为 macOS CLI，冻结逻辑在 Windows 本地回放。原第一次纠正交付 [17200857958](https://github.com/longfa/chainlesschain/actions/runs/50214438289/artifacts/17200857958)。

四份原交付的归因错误在冻结源码上重现。修正后的工程回放共通过 12 条用例，独立断言拦住这四题的 19 个行为变异。工程结果与原运行的独立原生验收分别记录。

## 修正与替代回执

题面修订登记为 `v2-errata-21`，覆盖 LK 调用签名、分页短页、审批异步同步点和草稿存储身份。相应首次安装样本使用同一修订题面。新验收为 `verify-19` 增加迟到答复提前结束下一请求的行为变异。CLI 和两个 IDE 的草稿预检会优先给出带有明确调用点的夹具错误，并区分 LK 响应参数错误和缺少 `channel_groups`。纠正提示要求保留已工作的夹具和断言。

运行期预检由 Linux 隔离执行器提供。Windows JetBrains 替代交付将预检记录为 `unsupported-host`，交付后的独立验收仍由 Linux Docker 执行。[Windows 替代交付 17233460252](https://github.com/longfa/chainlesschain/actions/runs/50306572541/artifacts/17233460252)

| 原计划槽位                        | 替代执行                          | 中断回执                                                                                                       | 独立替代运行                                                                                                                               |
| --------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `verify-27`，macOS JetBrains      | `verify-27`，Windows JetBrains    | [纠正 runner 154942277341](https://github.com/longfa/chainlesschain/actions/runs/50214438289/job/154942277341) | 首次交付通过，Linux Docker [独立回执 17233585557](https://github.com/longfa/chainlesschain/actions/runs/50306572541/artifacts/17233585557) |
| `first-run-darwin-cli`，macOS CLI | `first-run-darwin-cli`，Linux CLI | [纠正 runner 154992098266](https://github.com/longfa/chainlesschain/actions/runs/50214438289/job/154992098266) | 首次交付通过，Linux Docker [独立回执 17232077788](https://github.com/longfa/chainlesschain/actions/runs/50306582001/artifacts/17232077788) |

替代运行保持原样本 ID 与原生入口，使用实际宿主重新生成并验收。每个原槽位计一次。纳入两个独立替代结果后，实际验收通过 43/45，正式任务 35/36，首次安装 8/9。原运行首轮 28/45、两轮纠正后 41/45 的历史成绩保留。`verify-19` 和 `first-run-win32-jetbrains` 的修正版已通过本地工程回放，等待新原生交付验收。
