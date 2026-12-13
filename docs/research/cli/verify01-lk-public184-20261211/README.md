# CLI 0.166.184 正式包 36+9 复测

[本轮 Actions](https://github.com/longfa/chainlesschain/actions/runs/48788641106) 使用 npm CLI `0.166.184`、Open VSX `0.37.220` 和 JetBrains Marketplace `0.4.234`。任务项目固定为产品发布提交 `f50dda1a2b4ac543755a0fe43dc0ffd621a0005d`，Windows、Linux 和 macOS 各执行 CLI、VS Code 和 JetBrains 三个入口。LK Sol 6.2 使用提供方上下文上限，每次物理请求保留用量和错误回执。独立验收验证候选产物和行为对照。[正式包下载核验](../evidence/release184-public/publication.json) · [执行配置](../verify01-package-sets/2026-12-11-lk-public184.json)

## 最终结果

45 项均完成生成和独立验收，28 项严格通过。维护任务通过 25/36，独立首次安装通过 3/9。通过的首次安装分别是 Windows CLI、Linux JetBrains 和 macOS VS Code。

| 计划宿主 | 严格通过                                       |
| -------- | ---------------------------------------------- |
| Windows  | 8/15                                           |
| Linux    | 10/15                                          |
| macOS    | 10/15，其中原生 macOS 9/14，Linux 功能补测 1/1 |

剩余 17 项中，14 项的候选断言、夹具或执行发生错误，3 项未检出独立行为对照。合计 1,118 次物理请求均有用量回执，输入 21,984,243 令牌，输出 218,714 令牌。重复的验收回执已按样本 ID 去重。

## 首轮结果

45 项均有独立验收结论，44 项完成生成，27 项严格通过。其中维护任务通过 24/36，独立首次安装通过 3/9。9 次首次安装均已交付候选。Windows 严格通过 8/15，Linux 严格通过 10/15，计划 macOS 组严格通过 9/15，其中原生 macOS 8/14、Linux 功能补测 1/1。`verify-17` 因 VS Code 扩展宿主启动超时结束，单项复跑记录见下文。

本轮的 1,109 次物理请求均有用量回执，合计输入 21,838,278 令牌和输出 215,696 令牌。另运行模型切换、请求重试、后台启动配置、分页和计价相关单元测试 296 项，及评测清单和执行策略测试 31 项，全部通过。

## Linux IDE 虚拟显示准备失败

Linux VS Code 的 `verify-05` 在 `Install Linux virtual display` 步骤结束。`apt-get update` 请求 runner 预配置的 `https://packages.microsoft.com/ubuntu/24.04/prod/dists/noble/InRelease` 时收到 HTTP `403 Forbidden`。样本尚未调用模型，也未提交候选。修正后的工作流在 `Xvfb`、`xvfb-run` 和 `xauth` 已安装时直接使用它们，需要安装时仅使用 runner 的 Ubuntu 签名软件源。[触发日志](https://github.com/longfa/chainlesschain/actions/runs/48788641106/job/150010715822)

保持三个正式包、任务源码和模型不变，`verify-05` 补跑通过了虚拟显示准备并完成生成，60 次请求均保留用量。独立验收中，候选模拟模块遗漏 `EvolutionEvidenceArtifactAdapter` 导出，两条测试在到达准入断言前均失败。[补跑](https://github.com/longfa/chainlesschain/actions/runs/48793447475) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/48793447475/artifacts/16528726316)

## Windows 独立验收

Windows 15 项均完成生成。使用主轮保存的产物提前执行了独立验收，8/15 通过，其中维护任务 7/12、首次安装 1/3。此次验收只读取已有模型产物。三种入口的首次安装均交付了候选，CLI 首次安装通过最终验收。[Windows 验收](https://github.com/longfa/chainlesschain/actions/runs/48795978731)

| 样本                        | 验收原因                                                                                                                                                                                                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-02`                 | 对未知后缀型号的候选断言要求存在值为 `undefined` 的 `reasoningEfforts` 键。实际返回对象省略该键。[回执](https://github.com/longfa/chainlesschain/actions/runs/48795978731/artifacts/16527782411)                                                                                    |
| `verify-03`                 | 候选误认 `gpt-5.4` 存在于能力目录，并用完整模型 ID 查找 Seed 计价表的短模式。直接复验确认 `gpt-5.7` 和 `doubao-seed-3-0-lite` 无匹配费率，已支持的 `doubao-seed-2-0-lite` 正常计价。[回执](https://github.com/longfa/chainlesschain/actions/runs/48795978731/artifacts/16528970293) |
| `verify-10`                 | 五条数据按每页两条分页时，合法末页只有一条。候选把快照的最后两条用作末页预期。[回执](https://github.com/longfa/chainlesschain/actions/runs/48795978731/artifacts/16527892405)                                                                                                       |
| `verify-19`                 | 候选在原实现和独立行为对照中均通过，尚未覆盖取消后的迟到回调语义。[回执](https://github.com/longfa/chainlesschain/actions/runs/48795978731/artifacts/16529050180)                                                                                                                   |
| `verify-21`                 | 候选调用实际对象没有的 `importSnapshot` 方法，进入断言前抛出 `TypeError`。[回执](https://github.com/longfa/chainlesschain/actions/runs/48795978731/artifacts/16527802852)                                                                                                           |
| `first-run-win32-vscode`    | 两条候选断言使用过时的上下文值，冻结源码对这两个精确型号均返回 `1050000`。[回执](https://github.com/longfa/chainlesschain/actions/runs/48795978731/artifacts/16528451006)                                                                                                           |
| `first-run-win32-jetbrains` | 候选将 `claude-sonnet-4-6` 当成能力目录的精确键。直接复验通过 Sonnet 模式对这个已支持别名计价，未知的 `claude-sonnet-99-1` 保持无匹配费率。[回执](https://github.com/longfa/chainlesschain/actions/runs/48795978731/artifacts/16529160712)                                          |

## Linux 独立验收

原运行和 `verify-05` 补跑合计完成 Linux 全部 15 项的生成和验收。10/15 通过，其中维护任务 9/12、首次安装 1/3。Linux 三个入口的首次安装均交付了候选，JetBrains 首次安装通过最终验收。[CLI 验收](https://github.com/longfa/chainlesschain/actions/runs/48798001818) · [VS Code 验收](https://github.com/longfa/chainlesschain/actions/runs/48798040435) · [JetBrains 验收](https://github.com/longfa/chainlesschain/actions/runs/48798275389)

| 样本                     | 验收原因                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify-04`              | 计价夹具未得到预期的请求级桶，候选对空值断言并调用了未定义字段的 `map`。[回执](https://github.com/longfa/chainlesschain/actions/runs/48798001818/artifacts/16529295267) |
| `verify-05`              | 虚拟显示准备问题已复验解决，候选模拟缺少导出。[回执](https://github.com/longfa/chainlesschain/actions/runs/48793447475/artifacts/16528726316)                           |
| `verify-06`              | 候选将通过预检后的多次模型调用断言为恰好一次。[回执](https://github.com/longfa/chainlesschain/actions/runs/48798275389/artifacts/16528417820)                           |
| `first-run-linux-cli`    | 缓存计价夹具的汇总输入断言与实际事件记录不一致。[回执](https://github.com/longfa/chainlesschain/actions/runs/48798001818/artifacts/16528582128)                         |
| `first-run-linux-vscode` | 候选使用普通对象作为演化入口夹具，触发入口对象的类型校验。[回执](https://github.com/longfa/chainlesschain/actions/runs/48798040435/artifacts/16528532370)               |

## macOS runner 分配

`first-run-darwin-cli` 在原生 macOS 上完成生成。`verify-07` 等待 `macos-15` runner 约 23 分钟后由 GitHub 取消，未分配 runner，也未调用模型。该项已提交到 `macos-26` 补跑，继续使用同一正式包、产品源码和模型。[原调度](https://github.com/longfa/chainlesschain/actions/runs/48788641106/job/150017566501) · [补跑](https://github.com/longfa/chainlesschain/actions/runs/48799098726)

`first-run-darwin-cli` 未通过独立验收。候选断言已读到包含两条正文的最新页，随后从空数组累计更早的页，最终比较时漏掉了已读的两条正文。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/48798848786/artifacts/16528859941)

`verify-16` 也在分配 `macos-15` runner 前被取消，已提交到原生 `macos-15-intel` 补跑。[原调度](https://github.com/longfa/chainlesschain/actions/runs/48788641106/job/150018990693) · [补跑](https://github.com/longfa/chainlesschain/actions/runs/48799618979)

Intel runner 完成 `verify-16` 生成后，核对原轮所有 Windows、Linux 产物及首个 macOS 产物已归档，结束剩余的未分配 macOS 作业。12 个尚未启动的样本转至 `macos-15-intel`。`verify-07` 的 `macos-26` 补跑也在未分配 runner 时结束，随后改用 Intel。所有补跑沿用正式包、冻结项目、LK 模型和独立验收器。原生 `macos-15` 的首次安装结果保留。[Intel CLI](https://github.com/longfa/chainlesschain/actions/runs/48800930227) · [Intel VS Code](https://github.com/longfa/chainlesschain/actions/runs/48800930258) · [Intel JetBrains](https://github.com/longfa/chainlesschain/actions/runs/48800929812) · [Intel verify-07](https://github.com/longfa/chainlesschain/actions/runs/48801336960)

`verify-16`、`verify-25` 和 `verify-34` 已在 Intel macOS 完成生成并通过独立验收。[verify-16](https://github.com/longfa/chainlesschain/actions/runs/48799618979/artifacts/16530227123) · [verify-25](https://github.com/longfa/chainlesschain/actions/runs/48800930227/artifacts/16531186025) · [verify-34](https://github.com/longfa/chainlesschain/actions/runs/48800930227/artifacts/16531206100)

`verify-07` 在 Intel 队列等待约 27 分钟仍未分配 runner。结束该未启动作业后，使用同一正式包在 Linux CLI 执行功能补测，记录原计划 macOS 与实际 Linux 宿主。[原生 Intel 调度](https://github.com/longfa/chainlesschain/actions/runs/48801336960) · [Linux 功能补测](https://github.com/longfa/chainlesschain/actions/runs/48806489309)

Linux CLI 功能补测 `verify-07` 通过了正文分页的独立验收，保留全部 56 次请求的用量。[独立验收](https://github.com/longfa/chainlesschain/actions/runs/48806489309/artifacts/16535307717)

复用已交付的 macOS IDE 候选执行独立验收，VS Code 首次安装通过。JetBrains 的 `verify-09` 和首次安装候选均未检出独立行为对照中的来源绑定错误。VS Code 的 `verify-26` 候选用含 `format: "password"` 的 schema 作为编译成功的正例，又用实际受支持的 `contentEncoding` 作为回退示例，两个断言都在检查持久化投影之前失败。[VS Code 首次安装](https://github.com/longfa/chainlesschain/actions/runs/48811386860/artifacts/16536862024) · [verify-09](https://github.com/longfa/chainlesschain/actions/runs/48811386676/artifacts/16537760630) · [JetBrains 首次安装](https://github.com/longfa/chainlesschain/actions/runs/48811386676/artifacts/16537359224) · [verify-26](https://github.com/longfa/chainlesschain/actions/runs/48811386860/artifacts/16537621930)

JetBrains 的 `verify-36` 候选期望启动配置一律采用格式版本 2。产品按配置内容选择格式，包含输出令牌上限时才采用版本 2。候选夹具没有设置该上限，按既有兼容行为保存为版本 1。[验收回执](https://github.com/longfa/chainlesschain/actions/runs/48800929812/artifacts/16537484835)

VS Code 的 `verify-17` 在 Intel macOS 已安装 VSIX，随后扩展宿主未写出启动或重启捕获，启动器在约 59 分钟后被截止时间终止。LK broker 记录了 0 次请求。首次执行的 `no-result-event` 保留在证据中，使用同一原生 Intel 配置单项复跑。[首次执行回执](https://github.com/longfa/chainlesschain/actions/runs/48800930258/artifacts/16538471676) · [复跑](https://github.com/longfa/chainlesschain/actions/runs/48815830192)

复跑完成生成并通过独立验收，9 次请求均有用量。另用已发布 CLI 在 Linux 容器直接复验两项行为，损坏的进程所有权日志会拒绝执行，合法待回收记录跨实例保留并继续阻断执行。[复跑验收](https://github.com/longfa/chainlesschain/actions/runs/48815830192/artifacts/16538603335)
