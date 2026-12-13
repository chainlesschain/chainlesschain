# CLI 0.166.184 候选 36+9 闭环记录

本轮验证提交 `81f6784161e40c795da5881af78c416405ca08f2` 构建的 CLI、Open VSX 和 JetBrains 候选包。冻结项目也使用同一提交。评测使用 LK 的上下文限制，每样本最多 60 个模型轮次和 72 次实际请求。新档位最多重试一次尚未交付给 CLI 的失败响应，保留两次请求的独立回执。 [候选包清单](../verify01-package-sets/2026-12-10-lk-candidate184.json) · [项目清单](../verify01-project-revisions/2026-12-10-lk-candidate184.json)

## 原问题回放

- 使用原始七份 LK 失败响应重放三次超时和四次上游流错误。每个回放收到两次物理请求回执，首次失败的用量状态和供应商报告值按原样区分。第二次响应使用离线夹具。 [LK 回放记录和 Gradle 回放记录](engineering-replay.json)
- 使用 Linux JetBrains 首次运行的三份原始 Gradle 429 日志回放配置阶段。第三次恢复的模拟场景通过，持续 429 的模拟场景在三次后结束并保留失败日志摘要。
- `claude-haiku-4-9` 和带供应商前缀的同类未知型号返回未匹配价格。已知 Haiku 4.5 及明确的运营者价格覆盖通过回归。模型回退会保留外层或异常链上的禁止重放标记。
- Linux 候选预检先检查原始实现，再检查一个行为对照。反馈只包含候选路径和固定诊断码。独立验收仍运行自己的基线、候选测试和完整行为对照。

## 托管复测

原 Windows 和 Linux 样本在计划宿主运行。macOS 计划样本使用 Windows 或 Linux 功能替代，实际宿主在每项报告中标记。

| 计划样本        | 实际宿主 | 数量 | 工作流                                                                           |
| --------------- | -------- | ---: | -------------------------------------------------------------------------------- |
| Windows 三入口  | Windows  |   15 | [48520254943](https://github.com/longfa/chainlesschain/actions/runs/48520254943) |
| Linux 三入口    | Linux    |   15 | [48520311439](https://github.com/longfa/chainlesschain/actions/runs/48520311439) |
| macOS CLI       | Linux    |    5 | [48520318174](https://github.com/longfa/chainlesschain/actions/runs/48520318174) |
| macOS VS Code   | Linux    |    5 | [48520327553](https://github.com/longfa/chainlesschain/actions/runs/48520327553) |
| macOS JetBrains | Windows  |    5 | [48520338419](https://github.com/longfa/chainlesschain/actions/runs/48520338419) |

[候选打包](https://github.com/longfa/chainlesschain/actions/runs/48517604588) · [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/48518216271) · [CLI Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/48518216145)

## LK 上游故障与 Sol 6.1 复测

已有回执显示，Sol 6.2 的失败请求通常先收到 HTTP 200，随后在流内返回 `upstream_error`，部分响应的错误消息为 `Upstream service temporarily unavailable`。`verify-13` 两次收到 HTTP 200 后都等不到完整响应，首次约 180 秒，重试约 90 秒。回执可以确认故障发生在 LK 响应阶段，LK 未提供内部路由或模型服务的错误详情。收到的部分内容未交给 CLI，错误响应附带的用量仍按未确认记录。

| 样本                      | Sol 6.2 已确认失败                                                                                                                                                                                                                                                                  | Sol 6.1 复测                                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `verify-02`               | 请求 5 和重试 6 均收到流内错误。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520254943/artifacts/16394032174)                                                                                                                                                     | [Windows VS Code](https://github.com/longfa/chainlesschain/actions/runs/48526748432)                   |
| `verify-04`               | 请求 19 和重试 20 均在收到 HTTP 200 后响应超时。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520311439/artifacts/16395011940)                                                                                                                                     | [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/48527225284)                         |
| `verify-05`               | 请求 1 和重试 2 均收到流内错误。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520311439/artifacts/16394296923)                                                                                                                                                     | [Linux VS Code](https://github.com/longfa/chainlesschain/actions/runs/48526755645)                     |
| `verify-13`               | 请求 3 和重试 4 均响应超时。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520311439/artifacts/16395440904)                                                                                                                                                         | [Linux CLI](https://github.com/longfa/chainlesschain/actions/runs/48526764386)                         |
| `first-run-linux-vscode`  | 请求 9 和重试 10 均收到流内错误。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520311439/artifacts/16393944399)                                                                                                                                                    | [Linux VS Code](https://github.com/longfa/chainlesschain/actions/runs/48526824435)                     |
| `verify-23`               | 请求 5 超时，重试 6 成功。请求 8 再次收到流内错误，已用完该样本的重试额度。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520311439/artifacts/16397380027)                                                                                                          | [Linux VS Code](https://github.com/longfa/chainlesschain/actions/runs/48526824435)                     |
| `verify-26`               | 候选预检发现测试误把带 `format: "password"` 的 schema 当成结构化表单。冻结实现把该 schema 投影到敏感 JSON 回退，用例第 34 行预期了错误的字段。随后请求 35 和重试 36 均收到流内错误。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520327553/artifacts/16393394906) | [Linux VS Code 替代计划 macOS 宿主](https://github.com/longfa/chainlesschain/actions/runs/48526832046) |
| `verify-16`               | 请求 28 和重试 29 均在收到 HTTP 200 后响应超时。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520318174/artifacts/16397776934)                                                                                                                                     | [Linux CLI 替代计划 macOS 宿主](https://github.com/longfa/chainlesschain/actions/runs/48528964170)     |
| `first-run-darwin-vscode` | 请求 43 和重试 44 均在收到 HTTP 状态前超时。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520327553/artifacts/16397936820)                                                                                                                                         | [Linux VS Code 替代计划 macOS 宿主](https://github.com/longfa/chainlesschain/actions/runs/48528971955) |

Sol 6.1 复测复用同一候选包、冻结项目、实际宿主、入口、请求预算和独立验收标准，使用独立执行标识与按模型校验的请求及用量回执。Sol 6.2 原批次和复测分别统计。发布仍需完成独立验收和发布工作流。[Sol 6.1 清单](../verify01-package-sets/2026-12-10-lk-candidate184-sol61.json)

`verify-34` 的请求 11 和重试 12 均在收到 HTTP 200 后响应超时。Sol 6.1 复测沿用原批次的 Linux CLI 宿主，替代任务计划中的 macOS。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520318174/artifacts/16397937200) · [Sol 6.1 复测](https://github.com/longfa/chainlesschain/actions/runs/48529276309)

## 轮次耗尽

`verify-32` 的 60 次 LK 请求均有完整用量。工具轨迹包含 61 次搜索、47 次读取和 3 次写入。第 54 轮曾收到 Vitest 导入方式的静态预检诊断，第 59 轮提交修订，任务随后以轮次耗尽结束。相同 Linux VS Code 入口已提交 Sol 6.1 复测。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520311439/artifacts/16397404549) · [Sol 6.1 复测](https://github.com/longfa/chainlesschain/actions/runs/48531566368)

CLI 原先用完整命中列表、上下文片段和分页游标判断搜索是否重复。同一命中在改变上下文宽度或页大小后被记成新证据，混有新命中的批次又会清零计数。修复后按文件与具体匹配位置及内容记录证据，混合批次保留已累计的重复次数。对原始工具结果重放到第一次写入，原实现没有请求恢复，修复后第 28、33 和 35 轮完成时触发恢复。相关本地回归 134 项通过，真实入口与发布检查待重跑。

## LK 代理错误帧与 Gradle 准备失败

`verify-29` 和 Linux JetBrains 首次运行均收到 HTTP 200，随后出现独立的 `proxy.upstream_error` 帧。原解析器将它报为 `DIAGNOSTIC_LK_CHOICES_INVALID`。重放两份回执后，修复版按上游故障处理，保留未确认用量，符合条件的请求进入已有的一次重试。已经交付内容、工具调用或用量的 CLI 请求保留终止语义。[verify-29 回执](https://github.com/longfa/chainlesschain/actions/runs/48520254943/artifacts/16400975045) · [JetBrains 首次运行回执](https://github.com/longfa/chainlesschain/actions/runs/48520311439/artifacts/16400715469)

`verify-33` 下载到正确的 Gradle 分发包，配置项目时连续三次收到 Maven Central HTTP 429，未调用模型。`verify-24` 进入了 JetBrains 任务入口，LK 原请求和重试均未在允许时间内完成。两项需要用修复后候选包复测。[verify-33 准备回执](https://github.com/longfa/chainlesschain/actions/runs/48520311439/artifacts/16400365985) · [verify-24 回执](https://github.com/longfa/chainlesschain/actions/runs/48520311439/artifacts/16399519660)

同批 Linux JetBrains 首次运行和 `verify-24` 都成功完成了 Gradle 配置。两次作业后来因模型响应失败而跳过缓存保存，`verify-33` 随后再次向 Maven Central 请求依赖。工作流改为在 Gradle 配置成功后立即保存同一键的依赖缓存，缓存仍绑定平台、架构和 Gradle 配置文件。[JetBrains 首次运行日志](https://github.com/longfa/chainlesschain/actions/runs/48520311439/job/149080498728) · [verify-24 日志](https://github.com/longfa/chainlesschain/actions/runs/48520311439/job/149082042460)

`verify-09` 的第 38 个请求只收到部分内容、用量上报和 `[DONE]`，缺少 `finish_reason`，因此验收未接收该响应。该样本需要用修复后候选包复测。[回执](https://github.com/longfa/chainlesschain/actions/runs/48520338419/artifacts/16401220696)

Sol 6.1 的 `verify-26` 和 Linux VS Code 首次运行也收到 HTTP 200，但在部分响应帧后提前断开，缺少结束原因和用量。新评测档位允许诊断代理在内容仍处于缓冲区时重试一次。三份真实响应的离线回放均保留了原始失败回执，并在第二次收到完整模拟响应后继续。带用量的 `verify-09` 首次上报仍记为未确认，旧档位保留原有行为。[verify-26 回执](https://github.com/longfa/chainlesschain/actions/runs/48526832046/artifacts/16405320000) · [Linux VS Code 首次运行回执](https://github.com/longfa/chainlesschain/actions/runs/48526824435/artifacts/16402924919)

合并两项 CLI 修复的候选源码为 `9bfa5db731e9123a05b3637860844cc602b39f99`。该提交重新打包，并运行 Linux、Windows 和 macOS 的 CLI 发布检查。[候选包](https://github.com/longfa/chainlesschain/actions/runs/48534810172) · [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/48534972360) · [CLI Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/48534972745)

原 Sol 6.2 批次已结束。45 项中 29 项生成成功，16 项通过独立验收。Sol 6.1 单独复测 11 项，`verify-04`、`verify-13`、`verify-16`、`verify-23`、`verify-32`、`verify-34` 通过独立验收。`verify-02` 生成成功，候选中的三个未知型号断言未通过。`verify-05` 在 60 个有效请求后耗尽轮次，其余三项在 LK 响应阶段失败。[verify-02 独立验收](https://github.com/longfa/chainlesschain/actions/runs/48526748432/artifacts/16402159802) · [verify-05 生成回执](https://github.com/longfa/chainlesschain/actions/runs/48526755645/artifacts/16402954730)

新的候选包已校验归档 SHA-256 和三份内部交付物。IDE 三平台检查已通过。CLI 的两次完整验证中，`macos-15` 作业在无 runner 和无执行步骤时被取消，三平台汇总缺少 macOS 回执。对同一 CLI 源码启用仓库允许的 macOS 容量例外，重新运行 CLI 发布验证，保留所选 Linux 和 Windows 检查的结果。[Sol 6.2 清单](../verify01-package-sets/2026-12-10-lk-candidate184-search-recovery.json) · [Sol 6.1 清单](../verify01-package-sets/2026-12-10-lk-candidate184-search-recovery-sol61.json) · [IDE 三平台检查](https://github.com/longfa/chainlesschain/actions/runs/48522802103) · [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/48557953963) · [CLI Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/48557954739)

## Astra 审阅与修复复验

Astra 复核了 13 个已生成但未通过独立验收的候选，其中 12 个由候选夹具、断言或覆盖不足导致。Windows VS Code 首次运行对同一属性做了相互矛盾的断言。Sol 6.1 的 `verify-02` 把冻结源码默认的 128,000 令牌上下文写成 256,000。另一个 Windows JetBrains 样本同时暴露了真实计价缺陷和错误对照，价格目录无条目的 `claude-sonnet-4-7` 套用了 Sonnet 通用费率。修复后该型号返回无匹配费率，已支持型号与显式价格覆写仍可用。计价相关 57 项测试通过，42 个独立行为对照的源码锚点仍可定位。[计价修复](https://github.com/longfa/chainlesschain/commit/41385295ad3e56af262bc5453281c719ca95ac7a)

修复搜索停滞后的 Sol 6.2 `verify-32` 已在 Linux VS Code 完成生成和独立验收。包含计价修复的最新产品源码重新打包和验证。IDE 版本和配对元数据沿用已通过的三平台检查。[verify-32 独立验收](https://github.com/longfa/chainlesschain/actions/runs/48558296102/artifacts/16411247879) · [新候选打包](https://github.com/longfa/chainlesschain/actions/runs/48560488423) · [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/48560617534) · [CLI Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/48560617837)

新档位 `source-verified-candidate-contracts-v11` 提醒模型核对公开接口字段、实际默认值、真实夹具和同一对象上的断言一致性，同时提供缓冲区内响应提前结束的一次重试。任务和独立验收中的行为对照沿用原标准。Astra 用两份 `verify-02` 失败候选制作人工更正夹具，75 项原基线和 12 项夹具测试均通过。两份夹具各用 3 条断言拒绝了原有行为对照。原始模型成绩保持原记录。

`verify-29` 修复后完成了生成，59 次 LK 请求均有完整用量。独立验收发现候选虚构了模块导出 `createPermissionModeState`，两条测试均在真实 ACK 处理前抛出异常。新档位已增加对真实模块导出和宿主调用方式的核对提示。[生成回执](https://github.com/longfa/chainlesschain/actions/runs/48558305655/artifacts/16413576169) · [独立验收回执](https://github.com/longfa/chainlesschain/actions/runs/48558305655/artifacts/16411719179)

包含 Sonnet 计价修复的候选归档 SHA-256 和三份内部交付物已核验。两种模型的清单都使用 v11，冻结项目和候选包来自 `41385295ad3e56af262bc5453281c719ca95ac7a`。该提交的 CLI Strict Sandbox 已通过，CLI CI 仍在运行。[候选归档](https://github.com/longfa/chainlesschain/actions/runs/48560488423/artifacts/16412374020) · [Sol 6.2 清单](../verify01-package-sets/2026-12-10-lk-candidate184-pricing-recovery.json) · [Sol 6.1 清单](../verify01-package-sets/2026-12-10-lk-candidate184-pricing-recovery-sol61.json) · [冻结项目](../verify01-project-revisions/2026-12-10-lk-candidate184-pricing-recovery.json)

计价修复前的候选已有四个新增独立验收通过。Sol 6.1 的 `verify-05`、`verify-24` 和 `verify-33` 通过，Sol 6.2 的 Linux JetBrains 首次运行通过。此前反复收到 Maven 429 的 `verify-33` 完成了 Gradle 准备、生成和验收。[verify-05](https://github.com/longfa/chainlesschain/actions/runs/48558331546/artifacts/16413702779) · [verify-24](https://github.com/longfa/chainlesschain/actions/runs/48558322852/artifacts/16413572853) · [verify-33](https://github.com/longfa/chainlesschain/actions/runs/48558322852/artifacts/16414525873) · [Linux JetBrains 首次运行](https://github.com/longfa/chainlesschain/actions/runs/48558314396/artifacts/16414136554)

Sol 6.1 的 `verify-09` 收到了 59 次完整响应，但候选只写了导入和夹具，未注册测试，独立验收报 `TEST_LOAD_FAILED`。已用包含计价修复的候选和 v11 发起同入口复测。[生成回执](https://github.com/longfa/chainlesschain/actions/runs/48558339035/artifacts/16413323425) · [独立验收回执](https://github.com/longfa/chainlesschain/actions/runs/48558339035/artifacts/16413817818) · [新复测](https://github.com/longfa/chainlesschain/actions/runs/48565000196)

使用计价修复候选和 v11 的 Windows VS Code 组已完成三项独立验收。首次运行、`verify-02` 和 `verify-29` 均通过。三项使用同一版本的候选包和 Sol 6.1。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/48563831237)

`verify-06`、`verify-08` 和 `verify-30` 在 Sol 6.1 中均收到 HTTP 200 后的 `new_api_error`，结构化错误码是 `upstream_unavailable`。CLI 现将该明确组合识别为上游暂不可用，并按已有条件处理单次重试。已交付给 CLI 的内容、工具调用和用量仍会阻止重放。使用三份原始响应回放，v11 诊断代理为每份保留两次物理请求回执，第二次使用完整模拟响应。[verify-06](https://github.com/longfa/chainlesschain/actions/runs/48563968199/artifacts/16417043122) · [verify-08](https://github.com/longfa/chainlesschain/actions/runs/48564029726/artifacts/16417712752) · [verify-30](https://github.com/longfa/chainlesschain/actions/runs/48564007152/artifacts/16418466991)

Linux VS Code 首次运行的第 55 次请求也出现相同错误码。识别该错误码的源码已重新启动候选打包和 CLI 发布检查。v11 的 Windows JetBrains 首次运行已通过，`verify-03` 的候选仍用错默认能力和计价正例。Linux CLI 首次运行记录了 60 个完整响应，候选修订仍在加载阶段失败。[Linux VS Code 首次运行](https://github.com/longfa/chainlesschain/actions/runs/48563877830/artifacts/16417843218) · [verify-03 独立验收](https://github.com/longfa/chainlesschain/actions/runs/48563848696/artifacts/16417183343) · [Linux CLI 首次运行](https://github.com/longfa/chainlesschain/actions/runs/48563950483/artifacts/16419100310) · [新候选打包](https://github.com/longfa/chainlesschain/actions/runs/48573596828) · [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/48573765889) · [CLI Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/48573758047)

## LK 备用地址与候补模型

四份原始流均返回“模型服务暂时不可用”和请求 ID，未提供上游渠道或内部故障原因。`verify-30` 在诊断代理尚未转发的缓冲区还有工具调用片段。直接连接 LK 时，CLI 收到工具调用片段、输出或用量后会停止自动重放。

真实连通复测使用相同的 LK 凭据和 `gpt-6.1-sol`。主地址返回 HTTP 200 和完整用量，备用地址返回 HTTP 401 `invalid_api_key`。CLI 候选版只在配置 `CC_LK_BACKUP_API_KEY` 时使用备用地址，并在会话账本记录切换。故障注入覆盖主备地址、密钥隔离和已完成工具只运行一次。真实备用地址切换仍需可用的独立凭据验证。[LK 配置](../../../configuration/lk-api-channel.md)

同一 LK 主地址的 `gpt-6.1-sol`、`gpt-6.2-sol` 和 `gpt-6.2-astra` 已通过最小推理请求。Sol 6.1 和 Astra 可在模型故障时手动续跑。地址和模型共享 LK 服务的风险需要用另一家提供商的可用凭据与独立验收覆盖。
