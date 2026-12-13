# VERIFY01 36+9 付费对照复测 0.166.174

公开安装包为 CLI 0.166.174、Open VSX 0.37.210 和 JetBrains 0.4.222。沿用上一轮的冻结项目、45 项样本、LK `gpt-6.2-sol`、提示词、独立验收和变异对照。每项最多 40 个模型轮次、48 次实际请求，输出上限沿用 8,192 token。新版启用一次原预算内的交付补交。报告保留实际执行宿主和原计划宿主。 [安装包及预算](../verify01-package-sets/2026-12-05-lk-public174.json) · [上一轮](../verify01-lk-public171-20261203/README.md) · [逐项结果](results.json)

## 结果对比

| 指标                     | 0.166.171 | 0.166.174 |
| ------------------------ | --------: | --------: |
| 首次生成成功             |     39/45 |     43/45 |
| 首次严格通过             |     24/45 |     35/45 |
| 最终严格通过             |     26/45 |     35/45 |
| 最终常规任务严格通过     |     23/36 |     30/36 |
| 最终独立首次运行严格通过 |       3/9 |       5/9 |
| 原计划宿主生成回执       |     35/45 |     45/45 |

逐项对照有 12 项从未通过转为通过，3 项从通过转为未通过。实际系统、架构和入口均一致的 35 项中，严格通过数为 20 → 29。

首轮严格通过达到上次复盘的 31/45 目标。首次运行严格通过 5/9，距 7/9 目标还有两项。下一轮重点是首次运行的夹具与错误字段核对，以及让负例通过可观察的断言识别变异。

| 计划平台与入口    | 0.166.171 严格通过 | 0.166.174 严格通过 | 0.166.174 原生回执 |
| ----------------- | -----------------: | -----------------: | -----------------: |
| Windows CLI       |                3/5 |                4/5 |                5/5 |
| Windows VS Code   |                4/5 |                4/5 |                5/5 |
| Windows JetBrains |                2/5 |                3/5 |                5/5 |
| Linux CLI         |                2/5 |                5/5 |                5/5 |
| Linux VS Code     |                3/5 |                5/5 |                5/5 |
| Linux JetBrains   |                4/5 |                4/5 |                5/5 |
| macOS CLI         |                4/5 |                4/5 |                5/5 |
| macOS VS Code     |                2/5 |                2/5 |                5/5 |
| macOS JetBrains   |                2/5 |                4/5 |                5/5 |

## 实际用量

1044 次实际模型请求，1043 次有完整用量。客户端观测到 33461604 个输入 token、293523 个输出 token 和 5576960 个缓存读取 token。
账单回执未返回实际金额。

## 工作流

- [linux all](https://github.com/longfa/chainlesschain/actions/runs/47443950271)，15 项，工作流结论为 failure。
- [macos cli（macos-26）](https://github.com/longfa/chainlesschain/actions/runs/47448585689)，5 项，工作流结论为 failure。
- [macos cli（macos-15-intel）](https://github.com/longfa/chainlesschain/actions/runs/47443965782)，5 项，工作流结论为 cancelled。
- [macos jetbrains（macos-15-intel）](https://github.com/longfa/chainlesschain/actions/runs/47443958491)，5 项，工作流结论为 failure。
- [macos vscode（macos-15-intel）](https://github.com/longfa/chainlesschain/actions/runs/47443973624)，5 项，工作流结论为 failure。
- [windows all](https://github.com/longfa/chainlesschain/actions/runs/47443944155)，15 项，工作流结论为 failure。

原 macOS CLI Intel 队列等待约 32 分钟。5 项任务均未分配运行器，工作流取消后沿用相同样本与预算提交到备用原生 macOS。执行源提交为 90968d7e62317ecbca80bb59202530967866fcb6，冻结项目提交为 a4ad6c7274bcb2e52260e0808785e1ea71c616af。

## 由未通过转为通过

- verify-09。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443958491/job/145448803025)
- verify-12。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145444086509)
- verify-14。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699263)
- verify-21。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145444086539)
- verify-22。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699295)
- verify-30。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145444086521)
- verify-31。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699256)
- verify-35。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443973624/job/145448195835)
- verify-36。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443958491/job/145448803050)
- first-run-win32-cli。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145444086445)
- first-run-linux-cli。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699264)
- first-run-linux-vscode。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699475)

## 由通过转为未通过

- verify-03。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145444086517)
- verify-17。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443973624/job/145448195832)
- first-run-win32-jetbrains。[新版独立验收](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145444086461)

## 未通过项

- verify-03 未通过。Windows JetBrains 返回模型成功，20 次请求均有用量，候选通过独立验收。重启时的 Gradle 构建成功，退出回执仍记录一个已核验的 Gradle Java 子进程。测试工具把优雅退出时限当成了最终清理时限。修复后在原总时限内只观察其自然退出。真实 Windows 进程回归已复现原失败并验证了修复，同时覆盖超时仍判失败。 [作业记录](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145432584080)
- verify-08 未通过。候选覆盖了各分支的正常恢复，独立验收仍未观察到它用断言拒绝行为变异。此前 Linux 功能补测也放过了错误来源。后续应保留合法分支正例，并明确覆盖内容来源被替换的负例。 [作业记录](https://github.com/longfa/chainlesschain/actions/runs/47443973624/job/145448195843)
- verify-10 未通过。候选测试调用 unlinkSync 时没有导入该函数，未执行到分页失效断言。后续应在交付前运行候选文件，并把加载失败和行为断言失败分开。 [作业记录](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145444086577)
- verify-11 未通过。17 条基线检查和 2 条候选测试均通过正常实现，但候选没有用断言拒绝行为变异。后续需要显式覆盖不同会话对同一请求标识的恢复拒绝。 [作业记录](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145444086571)
- verify-17 未通过。macOS VS Code 前 11 次请求均有完整用量，第 12 次请求在 HTTP 200 的流内返回 DIAGNOSTIC_LK_PROVIDER_ERROR，缺少用量。原始结果保留该中断。 [作业记录](https://github.com/longfa/chainlesschain/actions/runs/47443973624/job/145428997017)
- verify-25 未通过。macOS CLI 本次成功生成。变异删除旧草稿后，两条候选测试直接读取 draft.json，均因 ENOENT 在到达断言前终止。与上一轮 Windows 功能补测的失败机制相同。应先断言旧草稿仍存在，再检查保存内容和界面状态。 [作业记录](https://github.com/longfa/chainlesschain/actions/runs/47448585689/job/145452600833)
- first-run-win32-jetbrains 未通过。候选把三种已有专属价格条目的 Claude 型号当作未知型号。用冻结源码直接调用 lookupRate，三种型号的 pattern 都与模型名完全相同。后续应先核对精确价格表，再构造真正未登记的型号作为反例。 [作业记录](https://github.com/longfa/chainlesschain/actions/runs/47443944155/job/145444086461)
- first-run-linux-jetbrains 未通过。交付成功，31 条基线检查通过。候选在正例里替换了 _orchestrate，再断言由它调用的 _decompose 执行一次。模拟本身切断了调用路径。后续提示应要求模拟外部调用，并保留待验证的编排路径。 [作业记录](https://github.com/longfa/chainlesschain/actions/runs/47443950271/job/145437699226)
- first-run-darwin-vscode 未通过。来源被替换时，冻结实现拒绝恢复并把 SESSION_BRANCH_HISTORY_INVALID 放在 error.code。候选使用 toThrow(string) 检查错误正文，因而在已正确拒绝的路径失败。 [作业记录](https://github.com/longfa/chainlesschain/actions/runs/47443973624/job/145448195886)
- first-run-darwin-jetbrains 未通过。候选有不同会话的拒绝用例，但未能用断言拒绝独立验收中的行为变异。后续应验证错误来源被导入时的实际拒绝条件，避免泛化异常断言。 [作业记录](https://github.com/longfa/chainlesschain/actions/runs/47443958491/job/145448803099)
