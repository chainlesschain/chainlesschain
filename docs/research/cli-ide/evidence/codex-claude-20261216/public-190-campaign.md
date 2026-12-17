# CLI 0.166.190 的 VERIFY01 36+9 验收

本轮使用 npm CLI `0.166.190`、Open VSX `0.37.226` 和 JetBrains Marketplace `0.4.240`。三份公开包绑定同一发布源 `bdba779cf3644753250d4c46a2368df1488cf6f9`。场次清单固定 LK 的 `gpt-6.2-sol`、供应商上下文策略、题目修订 17 和每个样本最多两次独立验收后纠正。36 道维护题与 9 项独立首装分别记账。[公开包回读](../../../cli/evidence/release190-public/publication.json) · [场次清单](../../../cli/verify01-package-sets/2026-12-17-lk-public190-errata17-v8.json)

## 宿主替换

首次运行的执行提交为 `5c3e5e1bb1a8816bee188a2e9ca074aa49b2c774`。macOS 任务未获分配宿主。取消这些任务前已确认原有 Windows 和 Linux 的 30 个交付工件都已上传。首次运行在取消过程中产出的独立回执也保留。原交付复验与替代场次的执行提交为 `28d02d5734a064f80261217130792a807ada2db4`。两提交之间只改动 JetBrains 的独立宿主冒烟测试，场次清单与验收逻辑一致。[首次运行](https://github.com/longfa/chainlesschain/actions/runs/50034930127)

| 原计划宿主与入口      | 实际宿主与入口                 | 槽位                                                                             | 回执                                                                            |
| --------------------- | ------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Windows，三个原生入口 | Windows 原交付，Linux 独立验收 | 原 Windows 15 项                                                                 | [原工件复验](https://github.com/longfa/chainlesschain/actions/runs/50045929077) |
| Linux，三个原生入口   | Linux 原交付，Linux 独立验收   | 原 Linux 15 项                                                                   | [原工件复验](https://github.com/longfa/chainlesschain/actions/runs/50045928954) |
| macOS CLI             | Linux CLI                      | `first-run-darwin-cli`、`verify-07`、`verify-16`、`verify-25`、`verify-34`       | [替换运行](https://github.com/longfa/chainlesschain/actions/runs/50045928865)   |
| macOS VS Code         | Linux VS Code                  | `first-run-darwin-vscode`、`verify-08`、`verify-17`、`verify-26`、`verify-35`    | [替换运行](https://github.com/longfa/chainlesschain/actions/runs/50045929242)   |
| macOS JetBrains       | Windows JetBrains              | `first-run-darwin-jetbrains`、`verify-09`、`verify-18`、`verify-27`、`verify-36` | [替换运行](https://github.com/longfa/chainlesschain/actions/runs/50045929051)   |

替换保留每个原始样本 ID、题目修订和公开包摘要。每个槽位只计一次。未获 macOS 宿主记录为环境中断，结果表中的替换宿主标识用于区分实际的平台覆盖。

## 首轮验收记录

截至 2026 年 12 月 17 日 20:42（北京时间），原始尝试与获准的替代宿主共留下 45 项回执。首个尝试有 28 项通过、10 项失败、7 项外部中断，按 38 项可计分结果计算为 73.7%。`verify-14` 的外部中断重跑通过，沿用同一槽位的首轮身份。其余外部中断仍待重跑结果。

| 首轮计入 `verify-14` 重跑后的类型 | 通过 | 失败 | 可计分 | 外部中断 |
| --------------------------------- | ---: | ---: | -----: | -------: |
| 普通维护                          |   24 |    8 |     32 |        4 |
| 独立首装                          |    5 |    2 |      7 |        2 |
| 合计                              |   29 |   10 |     39 |        6 |

截至该时点，首轮通过率为 74.4%。10 项有归因的失败均已进入同一原生入口的下一轮纠正。纠正凭证和分数仍待独立验收。

到 21:08，VS Code 替代首装的供应商重跑与 `verify-12` 的独立验收重跑均通过。首轮更新为 31 项通过、10 项失败、4 项外部中断。第一轮纠正已有 7 项独立结果，`verify-01`、`verify-08`、`verify-22` 和 `verify-31` 通过。Linux CLI 首装和 `verify-04` 已凭上一份失败回执进入第二轮纠正。公开版的 `verify-10` 仍保留 Windows 编辑故障结果。[Linux CLI 第二轮纠正](https://github.com/longfa/chainlesschain/actions/runs/50060476711)

到 21:15，外部中断均已补齐可计分回执。首轮最终为 32 项通过、13 项失败。已完成的第一轮纠正中有 6 项通过，其中包括 Windows JetBrains 首装。公开版累计通过 38 项。其余回执继续按原生入口和纠正轮次保留。

## 已确认的触发样本

- `verify-10` 在 Windows CLI 的首轮交付中把写入初始记录后的首次索引查询当成热缓存。独立验收发现首次查询实际为 `rebuilt`。本地复现首次查询重建、第二次查询命中 `index`，两次返回同一页数据。已用原生 Windows CLI 和原始独立回执发起第一轮纠正。[首轮回执](https://github.com/longfa/chainlesschain/actions/runs/50034930127/artifacts/17109809787) · [纠正运行](https://github.com/longfa/chainlesschain/actions/runs/50047312339)
- `verify-10` 的第一轮纠正又触发 Windows CLI 的受限编辑故障。两次原子重命名返回 `EPERM`，生成目录多出两份同摘要的暂存文件。用本机 Windows 文件共享锁复现后，修复从同一份已验证的暂存文件重试替换，每次重试都核对原文件和暂存文件的身份与内容。实际锁释放后的回放成功且无暂存残留。并发修改原文件时，自动重试保留外部编辑。文件范围守卫回归在 Windows 通过 22 项。[失败工具回执](https://github.com/longfa/chainlesschain/actions/runs/50047312339/artifacts/17117386425) · [修复位置](../../../../../packages/cli/src/runtime/agent-core.js)
- `verify-01` 的首轮草稿把 LK 的旧目录估算来源写进了官方 OpenAI 端点的正对照。本地按公开包源码复核，官方端点返回 `official-model-docs`，LK 返回 `legacy-catalog`，两者都标记为未做运行时验证。纠正绑定原 Windows CLI 交付和单独运行的独立验收。[首轮验收](https://github.com/longfa/chainlesschain/actions/runs/50045929077/job/154286039390) · [纠正运行](https://github.com/longfa/chainlesschain/actions/runs/50052620435)
- `verify-11` 的首轮草稿在行为对照中让已有答复异常直接中止测试，验收未观察到针对所有权的断言失败。纠正沿用 Windows VS Code 和该次独立回执。[首轮验收](https://github.com/longfa/chainlesschain/actions/runs/50045929077/job/154286039422) · [纠正运行](https://github.com/longfa/chainlesschain/actions/runs/50053195504)
- `verify-14` 在 Linux VS Code 生成阶段收到 LK 流内 `upstream_error`，HTTP 状态为 200。Broker 记录 7 次请求、5 次完整用量和 1 次恢复。独立重跑已通过验收，计入同一槽位的首轮成绩。[中断回执](https://github.com/longfa/chainlesschain/actions/runs/50034930127/artifacts/17110455917) · [重跑验收](https://github.com/longfa/chainlesschain/actions/runs/50042905894)
- `verify-04` 的 Linux CLI 预检显示 Anthropic 计价样本误用了 OpenAI 的 30 分钟和 12 小时缓存写入字段。在冻结源码上复现，相同用量改用 Anthropic 的 5 分钟和 1 小时字段后成功计价。正式结果取独立验收回执。[首轮交付](https://github.com/longfa/chainlesschain/actions/runs/50034930127/artifacts/17109308949)
- `first-run-darwin-vscode` 已使用 Linux VS Code 替代。该替代运行在第 21 次请求收到 LK 流内 `upstream_error`，HTTP 状态为 200。重跑保留 Linux VS Code 入口与原首装槽位。[中断回执](https://github.com/longfa/chainlesschain/actions/runs/50045929242/artifacts/17114950327) · [独立重跑](https://github.com/longfa/chainlesschain/actions/runs/50049387716)
- `verify-09` 和 `verify-36` 的 Windows JetBrains 替代运行在第 11 和第 58 次请求收到 LK 流内 `upstream_error`。独立重跑沿用同一替代宿主和原样本 ID。[09 中断](https://github.com/longfa/chainlesschain/actions/runs/50045929051/artifacts/17114523860) · [36 中断](https://github.com/longfa/chainlesschain/actions/runs/50045929051/artifacts/17115168344) · [独立重跑](https://github.com/longfa/chainlesschain/actions/runs/50053195383)
- `first-run-darwin-jetbrains` 和 `verify-27` 的 Windows JetBrains 替代运行也在供应商请求阶段中断，分别沿用同宿主、同入口重跑。[首装重跑](https://github.com/longfa/chainlesschain/actions/runs/50053673971) · [27 重跑](https://github.com/longfa/chainlesschain/actions/runs/50054645932)
- `verify-12` 的候选已交付，独立验收在安装锁定依赖时因 npm 临时缓存文件冲突退出。保留候选并重做验收，无需再次调用模型。验收器已经增加针对临时缓存 `EEXIST` 的一次空缓存重试，持续出现同一错误时记录为基础设施中断。[设置回执](https://github.com/longfa/chainlesschain/actions/runs/50045929077/job/154286039454) · [仅重跑验收](https://github.com/longfa/chainlesschain/actions/runs/50054929358)

Linux CLI 首装交付使用了错误的相对导入。Vitest 能指出无法解析的模块与导入方，但原先的候选预检只返回测试文件和加载失败类别。已修正 CLI 预检，只在导入方是获准的候选测试文件时转达相对模块名，并验证绝对路径、包名和带查询参数的内容会被过滤。公开版的原始判定与纠正回执保留。[首轮验收](https://github.com/longfa/chainlesschain/actions/runs/50045928954/job/154286161367) · [同入口纠正](https://github.com/longfa/chainlesschain/actions/runs/50053754557)

对照公开接口也复现了几处草稿假设差异。分段记忆提交的记录版本和存储版本独立递增，本地复现分别为 2 和 3。VS Code 的草稿图片视图返回数据和大小，磁盘文件名由存储层保管。分支历史投影已通过回调提供会话限定的能力，草稿再次包装该能力后触发了应有的校验。

Windows 锁冲突复现也用本地安装的候选 CLI 回放成功。候选打包源为 `3b4a79bacf64566756d58f11f7edea47002fbee4`，本地压缩包 SHA-256 为 `7403a83beea7a6444915072caf0b0e591d465b952cd4144a4e8aef16016d5c44`。安装后核对了执行模块的摘要。随后从同一提交完成 GitHub Actions 的三包构建，验证了归档和包内容摘要，托管 CLI 的执行模块与本地回放用的模块一致。候选回放与已发布包的 36+9 分数分别记录。[托管候选工件](https://github.com/longfa/chainlesschain/actions/runs/50057125579/artifacts/17121181594) · [候选场次清单](../../../cli/verify01-package-sets/2026-12-17-lk-candidate190-native-root-fixes-v8.json)

## 同期 JetBrains 宿主回归

Linux 上的 IntelliJ IDEA 2025.2 宿主测试在两阶段启动之间等待会话 ID 落盘失败。JetBrains 可能合并同一项目的异步 Save All 请求，调用返回时还无法确认会话已落盘。测试改用平台在关闭项目时使用的同步设置保存路径，显式检查保存结果与磁盘上的会话 ID，再运行重启后的会话恢复验证。首次修正还暴露了 Java 泛型推断导致的字符数组转换错误，已改为按对象读取保存状态。提交 `28d02d5734a064f80261217130792a807ada2db4` 的原宿主复测通过。[原失败](https://github.com/chainlesschain/chainlesschain/actions/runs/50033186116/job/154240766407) · [复测](https://github.com/longfa/chainlesschain/actions/runs/50043346693/job/154271359231)
