# CLI 0.166.176 与 IDE 插件的 VERIFY01 36+9

本轮使用已发布的 CLI `0.166.176`、VS Code 插件 `0.37.212` 和 JetBrains 插件 `0.4.224`。执行提交为 `463bfa423dd8a402ef262e605f792b6bda3ccbf8`，冻结项目为 `a4ad6c7274bcb2e52260e0808785e1ea71c616af`，沿用上一正式版本的样本及 Linux、Windows、macOS 入口安排。 [全量工作流](https://github.com/longfa/chainlesschain/actions/runs/47620900493) · [包版本清单](../verify01-package-sets/2026-12-06-lk-public176.json) · [发布回读](../evidence/release176-public/public-readback.json)

macOS 的 CLI 和 VS Code 共 10 项完成了原生生成。JetBrains 的 5 项持续等待 Runner，在启动前停止排队，改用 Windows 进行功能验证。切换前核对并保留了原工作流中 40 份交付归档，其中 39 项完成生成，1 项记录 Maven 限流。原工作流使用已保留的交付执行独立验收。Windows 补跑沿用相同的正式包和冻结项目，回执记录计划平台 `darwin` 和实际平台 `win32`。 [Windows 补跑](https://github.com/longfa/chainlesschain/actions/runs/47629546997)

## 正式版结果

全轮 45 项完成验收，**24/45** 通过，首次运行 **1/9**。原工作流的 40 项中通过 20 项，Windows JetBrains 补跑的 5 项中通过 4 项。在 39 项同平台且完成生成的配对样本中，0.166.175 通过 24 项，0.166.176 通过 20 项。 [逐项结果](results.json) · [原平台验收报告](https://github.com/longfa/chainlesschain/actions/runs/47620900493/artifacts/15979603125) · [Windows 验收](https://github.com/longfa/chainlesschain/actions/runs/47629546997) · [上一正式版结果](../verify01-lk-public175-20261205/results.json)

21 项未通过样本的触发原因均已记录。修正后的 21 项逐项使用同一冻结项目和独立规则复跑，均通过。Maven 限流的原始复跑与候选补测回执已保存。 [逐项修复回执摘要](engineering-checks.json)

897 条模型回执中没有输出截断，单次最高输出为 2,449 tokens，上限为 8,192。`verify-04` 和 `first-run-linux-vscode` 各使用了 40 轮，最后一轮均正常结束。全轮使用相同的 48 次物理请求上限，未出现触顶。 [预算回读](engineering-checks.json)

## 正式包修复的局部复核

- Linux CLI 的 `verify-04` 通过候选预检。同一份正式交付使用冻结项目单独复核，22 项基线和 2 项候选测试均通过，并检出两种错误计价行为。 [正式交付](https://github.com/longfa/chainlesschain/actions/runs/47620900493/artifacts/15976946044)
- Windows JetBrains 的 `verify-03` 完成首次启动和重启，两次清理均确认无遗留进程。正式交付在隔离复核中通过 34 项基线和 6 项候选测试，并检出错误的模型定价继承。 [正式交付](https://github.com/longfa/chainlesschain/actions/runs/47620900493/artifacts/15976538493)

上一个正式版本的这两项首次独立验收均未通过。本轮的局部复核覆盖原始正式候选，整轮结论以完整独立验收为准。 [0.166.175 逐项回执](../verify01-lk-public175-20261205/results.json)

## 已确认的问题和复验

`first-run-linux-vscode` 暴露了 CLI 的提示顺序问题。第 39 次请求附带第 48 行的语法诊断，并要求修正。第 40 次请求保留了这条指令，又追加了结束修改并总结的通用提示。最终交付文件的摘要与诊断时相同，独立验收在加载测试时失败。CLI 修正会在已经发出候选修正指令后抑制该通用提示，保留原有的一次续接和请求预算。 [正式交付](https://github.com/longfa/chainlesschain/actions/runs/47620900493/artifacts/15977036918) · [独立验收回执](https://github.com/longfa/chainlesschain/actions/runs/47620900493/artifacts/15980205205)

本轮 8 项原平台首次运行都在第 8 至 17 轮保存了第一个候选。Linux VS Code 的语法诊断到剩 2 轮才送达。CLI、VS Code 和 JetBrains 共用的流程现改为在剩 4 轮检查已保存候选，在剩 2 轮检查晚保存或其后改动的语法。配置隔离执行的宿主仍以原预算执行一次。已保存测试在普通回调内使用 `await` 时，诊断会提示检查回调是否应声明为 `async`。用原始交付的同一份文件重放后，新流程提前两轮给出具体诊断，最后一轮继续保留修正指令。这次重放没有发出模型请求。 [回放摘要](engineering-checks.json)

额外的 CLI 回归复现发现，静态预检会将 Vitest 4.1.10 支持的 `chai` 识别为未绑定变量。修正后，`chai`、`expectTypeOf`、`assertType`、`aroundEach` 和 `aroundAll` 均可通过静态检查；把 `chai` 拼成 `chii` 时仍会报告相应行号。 [复现和回归摘要](engineering-checks.json)

| 样本                         | 触发与证据                                                                                                                                                                                                                                 | 修正与复验                                                                                                                                                                                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-33`，Linux JetBrains | Gradle 解析根项目类路径时，原始准备和重试日志各有 25 条 Maven Central HTTP 429。IDE 尚未启动，模型请求为 0。 [原始日志](https://github.com/longfa/chainlesschain/actions/runs/47620900493/artifacts/15977169398)                           | `267b0b20f8` 将已确认的类路径限流退避调整为 30 秒和 60 秒，沿用原有截止时间。20 项回归测试通过，两份原始日志均触发了预期的退避。相同正式包的单项复跑已通过生成阶段。 [修复提交](https://github.com/longfa/chainlesschain/commit/267b0b20f8) · [原包复跑](https://github.com/longfa/chainlesschain/actions/runs/47626298039) |
| `verify-23`，Linux VS Code   | CLI 预检识别初稿断言失败，触发一次修正。最终交付的 2 项候选测试均通过，但缺失样本的逐行 `cost` 从 `null` 变成 `0` 后，汇总断言仍通过。 [正式交付](https://github.com/longfa/chainlesschain/actions/runs/47620900493/artifacts/15976634070) | 补测同时断言已知零费用、已知正费用及缺失样本的 `null`。隔离复跑通过 30 项基线测试和 2 项候选测试，检出两种错误行为。                                                                                                                                                                                                        |
| `first-run-linux-jetbrains`  | CLI 预检触发一次修正。最终交付的通知 mock 仍返回 `undefined`，支持的模型后端在开始通知的 `.catch()` 处失败。 [正式交付](https://github.com/longfa/chainlesschain/actions/runs/47620900493/artifacts/15977123670)                           | 模拟实际异步通知的 Promise 返回值，并在测试中关闭可选 CI 命令。隔离复跑通过 31 项基线测试和 2 项候选测试，检出绕过后端准入的对照变异。                                                                                                                                                                                      |

`verify-33` 的 Linux 复跑使用同一套正式包、冻结项目和执行预算，33 次模型请求均有完整用量。GitHub 独立验收确认，已有断言覆盖 Webview 的图片限制，缺少对扩展宿主累计字节数的验证。补上宿主总量恰好达限和超出一字节的断言后，18 项基线和 3 项候选测试均通过，并检出逐图重置累计量的错误行为。 [复跑交付](https://github.com/longfa/chainlesschain/actions/runs/47626298039/artifacts/15978382076) · [独立验收回执](https://github.com/longfa/chainlesschain/actions/runs/47626298039/artifacts/15978977512)

候选修正在同一冻结项目的断网 Linux 容器中复验，模型请求为 0。原始交付与补测使用各自的文件摘要和回执。 [工程复验记录](engineering-checks.json)
