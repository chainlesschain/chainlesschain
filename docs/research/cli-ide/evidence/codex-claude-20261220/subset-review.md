# Linux CLI 首装与原 12 个修正样本的独立复测

原轮补齐三次外部中断后，首稿通过 32/44，一修后 40/44，二修后 44/44，另有 1 个首装槽位没交付。[原始回执](./verify01-verdicts.json)和[原题复盘](./first-pass-review.md)保留当时的结果。修复后，单题复测补齐了第 45 个独立通过记录。另选的 12 个曾修正样本有 11 个再次通过。两个子集均为诊断样本，不能合成一次 45/45，也不能用刻意选出的难题估计所有任务首稿通过率。

## 复测条件

使用[候选包构建 50585805751](https://github.com/longfa/chainlesschain/actions/runs/50585805751) 的工件 17349837592。生成器来自 [4adc1048b5](https://github.com/longfa/chainlesschain/commit/4adc1048b5c5847cfe56300bcdd101e59b7bf35a)，冻结目标为 `880aa659c923a313bf682a87a854adaa36b76866`。CLI 0.166.194、VS Code 0.37.230、JetBrains 0.4.244。与[发布提交](https://github.com/chainlesschain/chainlesschain/commit/f303342f7ad0e421e8334459bfd29cdb337fd2c1)之间只调整了出站审查清单。每稿最多 72 个物理请求，上下文由供应商限制。只对刚获独立失败回执的交付放行下一稿，沿用该原生入口，最多三修。

## 第 45 个槽位

[Linux CLI 首装运行 50587270351](https://github.com/longfa/chainlesschain/actions/runs/50587270351)沿用[勘误 23](../../../cli/verify01-package-sets/2026-12-20-lk-candidate194-4adc104-errata23-v8-three-corrections.json)。原轮 72 次请求耗尽、没有写入。复测首稿第 6 次请求写入，交付 6,810 字节。测试误把逐模型明细里的 `matched` 当成汇总对象上的数值，发生两处非断言错误。首稿 0/1，一修 1/1，最终计分 1、待定 0。一修交付 8,089 字节，基线 22/22、新增 3/3，检出全部 6 个变异。两稿合计 143 个物理请求、3,565,662 个已知 token。

[逐稿回执](./rerun-single/verify01-verdicts.json) · [逐请求用量](./rerun-single/verify01-usage.csv)

## 原一修和二修的 12 个样本

[勘误 24 的包清单](../../../cli/verify01-package-sets/2026-12-20-lk-candidate194-4adc104-errata24-v8-three-corrections.json) · [逐稿回执](./rerun-twelve/verify01-verdicts.json) · [逐请求用量](./rerun-twelve/verify01-usage.csv)

| 稿次 | 本次通过 / 计分 | 通过率 | 累计通过 / 计分 | 累计待定 |
| ---- | --------------: | -----: | --------------: | -------: |
| 首稿 |            7/12 | 58.33% |            7/12 |        0 |
| 一修 |             2/5 | 40.00% |            9/12 |        0 |
| 二修 |             2/3 | 66.67% |           11/12 |        0 |
| 三修 |             0/1 |  0.00% |           11/12 |        0 |

| 样本                        | 原来首次通过 | 本次首次通过 | 原生入口与运行                                                                                    |
| --------------------------- | ------------ | ------------ | ------------------------------------------------------------------------------------------------- |
| `verify-02`                 | 一修         | 首稿         | [Windows VS Code](https://github.com/longfa/chainlesschain/actions/runs/50589503725)              |
| `verify-03`                 | 一修         | 一修         | [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/50589484988)            |
| `verify-04`                 | 一修         | 首稿         | [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/50589517144)                    |
| `verify-06`                 | 一修         | 首稿         | [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/50589473091)              |
| `verify-07`                 | 一修         | 首稿         | [macOS CLI](https://github.com/longfa/chainlesschain/actions/runs/50589537592)                    |
| `verify-08`                 | 一修         | 三修仍失败   | [macOS VS Code](https://github.com/longfa/chainlesschain/actions/runs/50589462016)                |
| `verify-27`                 | 一修         | 首稿         | [Linux JetBrains 替补](https://github.com/longfa/chainlesschain/actions/runs/50591626397)         |
| `verify-28`                 | 二修         | 二修         | [Windows CLI](https://github.com/longfa/chainlesschain/actions/runs/50589562560)                  |
| `first-run-darwin-vscode`   | 二修         | 首稿         | [macOS VS Code](https://github.com/longfa/chainlesschain/actions/runs/50589462016)                |
| `first-run-linux-jetbrains` | 一修         | 首稿         | [Linux JetBrains](https://github.com/longfa/chainlesschain/actions/runs/50589473091)              |
| `first-run-win32-jetbrains` | 二修         | 一修         | [Windows JetBrains](https://github.com/longfa/chainlesschain/actions/runs/50589484988/attempts/2) |
| `first-run-win32-vscode`    | 二修         | 二修         | [Windows VS Code](https://github.com/longfa/chainlesschain/actions/runs/50589503725)              |

共 21 份交付，含 9 份修正，935 次请求均有用量，输入 20,179,589、输出 209,001，合计 20,388,590 个 token。勘误 24 调整了 `verify-06` 及对应首装题，两题首稿均通过。其余题面未变的 10 题首稿通过 5 题，其中同平台同入口为 4/9。复测更换了生成器，无法从单次结果推断某项修复的独立收益。

- `verify-27` [原 macOS 任务](https://github.com/longfa/chainlesschain/actions/runs/50589550564/job/156103016178)一直没有分配 runner，在首次模型调用前取消。Linux 替补保留相同样本 ID 和 JetBrains 入口，槽位只算一次。
- `first-run-win32-jetbrains` 一修的[独立验收](https://github.com/longfa/chainlesschain/actions/runs/50589484988/job/156116792164)在环境准备时报 `locked SQLite native prebuild installation failed`。工件 17353491422 没有判稿。[重试验收](https://github.com/longfa/chainlesschain/actions/runs/50589484988/job/156119617312)的工件 17353473127 绑定同一份交付摘要 `73f252c7bfad`，验收通过。没有重生成或多计修正。中断与重试的摘要见 `acceptanceRetries`。

## 五个首稿失败样本的处理

- `verify-03` 和对应的 Windows JetBrains 首装题都假定自行拼接的 Sonnet 5.5 日期标识有价格。冻结实现只对登记的标识精确匹配，两份交付在保存前均读过该条件。一修均通过，保留原判。
- Windows VS Code 首装题先漏掉未知模型的估算说明，随后把该说明也加到已知模型分支。二修区分两个分支后通过，75 个基线测试和 3 个新增测试通过。
- `verify-28` 的首稿选择器先命中标签，一修仍混淆草稿字段与最终提交答案。二修通过旧检查，但手工拼装答案绕过了真实表单。复核交付工件 17351994748 和验收工件 17352089659 后，用独立对照重现了两种漏检。新[勘误 25](../../../cli/verify01-project-revisions/2026-12-20-lk-task-edition-2-errata-25.json)要求实际提交表单，允许草稿保留空值，分别检查未选择和显式选择的答案。[回归测试](../../../../../packages/cli/test-node/verify01-elicitation-controls.node-test.mjs)覆盖空字段进入答案和已选值丢失。没有对应的首装槽位。保留勘误 24 的二修通过回执 `6af15da97170`。
- `verify-08` 的四份稿件均通过 59 项原始基线，在新增测试阶段失败。首稿和一修将分支新增消息混进父历史投影，导致上下文摘要不符。二修保留父前缀但没有另行写入子消息，断言失败。三修又把子消息放回创建参数。分支历史的归属校验保持不变。原轮通过记录和本次失败并存，三次修正已用完。

### 分支截止位置的验收

四份稿件中的负例同时更换父会话和消息，导致只校验消息内容也能拒绝。独立对照固定了消息内容，只更换父会话。删除归属校验后，只有这个对照能发现误放行。原始实现正确拒绝了不同父会话的复用。

另一个问题在于，两个分支都继承父会话的全部消息时，即使继承过程忽略了截止位置，原有三项变异也不能暴露遗漏。冻结项目上分别截取 5 条父消息中的前 2、4 条，各自追加 1 条后应还原 3、5 条。故意把截止点移到结尾后，两边都出现了 6 条。勘误 25 明确要求至少一例在合法轮次边界提前截断，并为 `verify-08` 和对应的 `first-run-darwin-vscode` 增加第四项检查。[独立回归](../../../../../packages/cli/test-node/verify01-branch-controls.node-test.mjs)同时验证仅覆盖完整父历史的用例会漏检、覆盖提前截断的用例能检出，以及勘误 24 仍使用原来的三项检查。

## 已读页面的提示修复

另一个可复现的问题来自 `verify-08` 二修。第 31、55、57 次请求返回的已读分页提示分别建议从第 59、81、58 行继续。恢复检查在提示发出时已经拒绝完整游标。下一次实际请求省略部分元数据，即使补齐也会被拒绝。[CLI 修复 df8c2d7ebd](https://github.com/longfa/chainlesschain/commit/df8c2d7ebdee4ce07b04af6dac4e24c33adb3cca)保留原有位置、文件版本、准入规则和防重复限制，并在已完整送达且不能继续的页面标记 `readProgress.nextReadPaused`。重复内容折叠后仍保留提醒。三处原始输入的离线重放都不再推荐受阻游标。现有证据无法证明该提示是分支测试失败的原因。

在 Windows 隔离目录从公开 npm 安装 0.166.194，以上三次推荐均可复现。修正后分别用单 worker 和双 worker 运行四套 CLI 测试，两次均为 183 项通过、1 项平台跳过。首次并行运行的远程读循环用例曾触发 90 秒超时，之后以原时限复跑通过。另有 20 项出站调用清单测试通过。

提示修复与勘误 25 均晚于 CLI 0.166.194 的发布提交。工程重放使用受信任的代码读取保存事件，没有执行模型稿件，也没有给原稿改分。

## 离线复核

在本目录运行下列命令。[核对脚本](./check-subsets.mjs)复算分数、请求用量、修正链和替补归属。复核原始内容另需访问对应工作流工件。回放时依次提供运行 50589462016 已解包的交付工件根目录和受信任的 CLI 包目录，旧版省略 `--fixed`。

```sh
node check-subsets.mjs rerun-single
node check-subsets.mjs rerun-twelve
node replay-nextread.mjs /path/to/delivery-50589462016 /path/to/fixed-cli --fixed
```
