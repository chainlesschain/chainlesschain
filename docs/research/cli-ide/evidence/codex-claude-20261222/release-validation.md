# CLI 0.166.196 与双 IDE 改进效果

[实施记录](../../implementation/cli-ide-codex-claude-progress-2026-12-22.md) · [本轮主运行](https://github.com/longfa/chainlesschain/actions/runs/50940293400) · [上轮完整对照](../codex-claude-20261220/release-validation.md) · [CLI 与 VS Code 逐题分析](./first-pass-cli-vscode.md) · [JetBrains 逐题分析](./first-pass-jetbrains.md)

**首稿通过率下降。** 本轮 45 个样本均有首稿判定，23 个通过（51.11%）。上次完整 36+9 评测使用 CLI 0.166.194，32/44 通过（72.73%），另有 1 个未决。0.166.195 是紧邻的发布版本，完整对照采用有独立验收记录的 0.166.194。

在 39 个题目、验收规格、平台、入口均相同且两轮都能计分的样本中，首稿由 32/39 降至 21/39，下降 **28.21 个百分点**。20 项两轮都过，6 项两轮都未过。仅 `verify-02` 由失败转为通过，12 项由通过转为失败。首稿退步集中在 Windows 和 macOS，三个入口都有下降。

## 首稿对照

| 分组      | 上轮全部可计分 | 本轮全部可计分 | 上轮配对样本 | 本轮配对样本 |
| --------- | -------------: | -------------: | -----------: | -----------: |
| CLI       |          11/14 |           9/15 |        11/13 |         8/13 |
| VS Code   |          11/15 |           9/15 |        11/13 |         9/13 |
| JetBrains |          10/15 |           5/15 |        10/13 |         4/13 |
| Windows   |          10/15 |           5/15 |        10/14 |         4/14 |
| Linux     |          11/14 |          12/15 |        11/12 |        11/12 |
| macOS     |          11/15 |           6/15 |        11/13 |         6/13 |

两组分类分别切分同一批样本。36 个维护任务首稿通过 19 个，9 个首装任务首稿通过 4 个。上轮未判的 Linux CLI 首装此次首稿失败。题版由勘误 23 更新至 25，涉及 `verify-06`、`verify-08`、`verify-28`、Linux JetBrains 首装、macOS VS Code 首装。五项上轮首稿均失败，本轮 `verify-28` 和 Linux JetBrains 首装通过。这五项和上轮未判的一项均剔出配对比较。

12 项由过转失的样本为 Windows CLI 首装及 `verify-09/10/11/12/18/19/21/26/30/35/36`。代表性错误包括把消息数组参数传成数字、用不同字节长度的夹具检验等长变更、在计算持久化指纹前就修改对象、让另一个保护条件掩盖被测条件。单靠检查命名导出无法识别这些运行时错误。

## 工程效果和归因边界

- Git 同一文件同时具有三个版本时，原实现三种场景会把意见定位到当前工作区。四种范围已分别回放，暂存区、工作区、基线和区间均得到预期行。工具事件恢复、IDE 只读审阅、模型目录核对另有专项验证。36+9 的工作是给冻结项目编写可检查的交付，不能直接衡量这些界面的体验。
- Linux 的 15 份首稿都做了同镜像执行预检。首次检查 8 过、7 拒，其中 4 个修正到可通过，最终 12 过、3 拒。Windows 和 macOS 的测试类首稿缺少固定镜像，记录为 `image-not-pinned`。上轮也有相同限制。Windows JetBrains 的 `verify-03` 提前发现不存在的导出，最终稿已删除该引用，独立验收仍因计价假设和夹具错误失败。静态检查和执行检查的作用不同。
- 本轮发现 4 个项目 JS 文件含原始空字节。修复后将前 36 份交付中的 40 个目录搜索触发输入在三个入口重放，全部消除不完整提示。原查询的命中列表及分页保持一致，定向检索能找回漏掉的文件。[回放与范围](./search-replay.md)记录了模拟模型和真实宿主的边界。没有证据表明该问题造成首稿下降。
- 两轮都测试冻结项目 `880aa659c923a313bf682a87a854adaa36b76866`。本轮使用 LK、`gpt-6.2-sol` 和服务商上下文上限，未另加诊断上下文上限。模型采样、宿主与 CPU 架构可能变化。独立回执支持本次观察，无法从单轮对照推断某一产品改动造成了全部差异。重复读取折叠在此次隔离评测中未启用，合成样例的 34% 降幅不能当作真实收益。

## 评测包与发布提交

[候选构建](https://github.com/longfa/chainlesschain/actions/runs/50936558334)使用 `8492e90435`，版本为 CLI 0.166.196、VS Code 0.37.232、JetBrains 0.4.246。[固定清单](../../../cli/verify01-package-sets/2026-12-22-lk-candidate196-errata25-v8-three-corrections.json)随 `fb3c7d307d` 执行。[发布检查提交](https://github.com/longfa/chainlesschain/commit/5c1a0eb7c55fa3ae30cf58a88fed27fe97d84303)中的 CLI 运行时源码另含两个语义一致的空字节转义。测试、离线账本、评测清单和证据也有更新。分数归属于封存候选，未对正式分发包重复发起 36+9。

## 最终结果和成本

**修正后 43/45 通过（95.56%），45 项均有可归责结果。** 维护任务 35/36，首装任务 8/9。CLI 15/15，VS Code 和 JetBrains 各 14/15。Linux 15/15，Windows 和 macOS 各 14/15。39 个可比样本最终由 39/39 变为 38/39，只有 `verify-21` 仍未通过。另一项未过的 macOS VS Code 首装属于改题组。

| 阶段 | 交付 | 本轮通过 / 可计分 | 本轮通过率 | 未判 | 生成中断 | 累计通过 / 可计分 | 上轮累计 | 本轮生成耗时中位数 | 物理请求 | 已知 token |
| ---- | ---: | ----------------: | ---------: | ---: | -------: | ----------------: | -------: | -----------------: | -------: | ---------: |
| 首稿 |   45 |             23/45 |     51.11% |    0 |       10 |   23/45（51.11%） |    32/44 |         566.458 秒 |    1,338 | 27,590,537 |
| 一修 |   22 |             12/21 |     57.14% |    1 |        5 |   35/45（77.78%） |    40/44 |         506.633 秒 |      489 |  9,421,632 |
| 二修 |    9 |               6/9 |     66.67% |    0 |        0 |   41/45（91.11%） |    44/44 |         717.389 秒 |      281 |  5,844,956 |
| 三修 |    3 |               2/3 |     66.67% |    0 |        0 |   43/45（95.56%） |    44/44 |         329.240 秒 |       88 |  1,736,797 |

主运行的[原始汇总工件](https://github.com/longfa/chainlesschain/actions/runs/50940293400/artifacts/17514108607)为 `INSUFFICIENT_EVIDENCE`。该工作流结论为失败，原报告首稿 18/35、一修 26/35、二修及三修 29/35，缺 10 个槽位。表格按原入口和轮次合并同一评测的补跑，保留原始裁定和中断。没有换题凑分。首稿的 22 次失败中，19 次在正常实现上即未通过，3 次没能用断言区分变异。

94 次生成调度含 15 次外部中断，得到 79 份独立验收记录。其中 45 份首稿、34 份修正。修正前逐一核对[上一稿和反馈](./feedback-bindings.json)。一修有 1 稿未决，修正可计分 33 份，累计划分仍沿用该题已判的首稿。另有一次独立验收环境准备失败，只重验原字节。详见[执行器分配](./hosted-evidence.json)、[原入口修正](./correction-runners.json)、[启动中断](./startup-interruptions.json)和[原稿重验](./independent-retry.json)。

- 两轮全量物理请求由 2,521 降至 2,196。已知用量由 66,336,980 降至 44,593,922 个 token，本轮输入 44,142,223，输出 451,699。未知用量由 4 次降至 2 次，均为首稿的 `DIAGNOSTIC_LK_INCOMPLETE_STREAM`，在原尝试内恢复。未知保留为空，不按零计费。上轮与本轮任务覆盖、重试、缓存及计价可能不同，不能直接换算账单。
- 首稿生成耗时中位数由 612.303 降至 566.458 秒。按同一任务累加可计分的各稿，耗时中位数由 762.900 降至 757.038 秒，节约约 0.8%。这不含排队、独立验收、未决稿或外部重试。每项可计分修正数由 16/44 增至 33/45。首稿更快，但更多返工抵消了大部分时间收益。
- 在 39 道配对题中，仅对可计分的稿件求和，修正由 9 增至 25 次，请求由 1,794 降至 1,493，已知 token 由 46,969,347 降至 30,024,118。两轮分别有 3 次和 1 次用量未知。该口径不包含 `verify-21` 未决的一修，前面的全量用量包含。

## 为什么这轮错误更多

[首请求和交互轨迹](./first-request-comparison.md)核验了两轮 90 份首答和 3,100 次首稿请求。14 对 CLI 的首个有效请求正文逐字节相同，13 对返回的首轮工具或参数就有差异。比如 `verify-10` 的两份首包相同，首次确认写入时请求数从 50 降到 5，首稿共用 72 次和 26 次请求。这次候选制作的两个文件大小分别是 79 和 62 字节，无法检验等长变更。

| 配对首稿           | 样本量 |      总请求 | 每个样本的请求中位数 | 读文件次数中位数 | 搜索次数中位数 |
| ------------------ | -----: | ----------: | -------------------: | ---------------: | -------------: |
| 全部配对           |     39 | 1,383 → 963 |              29 → 18 |          30 → 18 |        15 → 10 |
| 上轮通过、本轮失败 |     12 |   631 → 308 |          67.5 → 20.5 |          52 → 23 |        39 → 11 |
| 两轮均通过         |     20 |   440 → 439 |            13 → 11.5 |          12 → 15 |        6 → 6.5 |

12 项退步中 9 项更早写入，只有 1 项本轮用完 72 次请求。早写与退步同时出现，不能据此要求每题多读或强制用完额度。两轮均通过的样本同样有不少很短的成功路径。12 项的题面和检查脚本一致，只有 2 项在首次写入前收到了这次新增的读取提示。

[9 个 IDE 退步样本的交付核对](./ide-delivery-audit.md)还显示，末次请求均正常结束，输出未触顶，工具可用，交付文件与独立验收字节一致。8 项在最后编辑后完整回读过。证据更支持候选对运行语义或对照条件的误判，未证实权限或宿主提前截断交付。不同首答并不能单独证明服务商更换后端，也不能排除后续工具反馈影响。

## 建议优先验证的改进

1. **先补齐跨平台执行预检。** 工作流对 Windows、macOS 仅读取管理员预置的镜像 ID。`image-not-pinned` 发生在 Docker 探测前，无法据此判断宿主有没有 Docker。可先在受信主机预置与验收相同的镜像，运行 `verify01-local-preflight-smoke.mjs <imageId>`，再配置对应平台的预置 ID。现有 `startNativeCandidatePreflight` 和 `requestCandidateVerdict` 已能校验本机执行结果、绑定文件摘要并反馈给原入口。先回放 `verify-10` 的字节长度和 `verify-11` 的持久化次序，以预检覆盖率、误拒率及独立首稿通过率验收。没有受信执行环境时继续显示跳过原因。现有 Linux 验收发生在交付后，若需在生成中跨主机反馈，须另行授权执行服务与材料传输。
2. **在交付前核对关键假设。** 对行为测试校验正负例只改变被测条件，优先暴露尚未执行的断言与未覆盖分支。用 `verify-35` 的准入保护、`verify-18` 的内存租约与 macOS VS Code 首装的父子分支作为回归例。提示不得透露独立验收的隐藏实现。
3. **在修正反馈中标出已过用例。** `verify-36` 首稿与一修都是 4/5，失败用例不同。当前 `nativeTaskPrompt` 已有通用保留提示，下一步可在 `verify01-native-verified-repair.mjs` 的 `testedDraft` 内从上一稿绑定的原始候选执行回执提取明确通过的用例序号。不从失败列表的缺席推断通过，不披露变异实现或原始日志。用单独的 `failureFeedbackPolicy` 登记，旧题版和历史用量保持可重放。用已过用例被改坏的占比和修正成功率验收。
4. **分离模型波动和产品改动。** 固定同题、同架构、同工具、同服务配置，先用已归档的响应离线重放不同版本的工具路径。新的付费评测另行授权。主指标为配对首稿通过率，同时跟踪修正次数、首个有效写入、每个成功样本的总请求和已知用量。

## 验收中断和未通过的样本

主运行保留自身的缺失与原判。首稿的 Linux JetBrains `verify-06` 在 Gradle 启动前遇到 Maven HTTP 429。另有 9 个 macOS 首稿和 4 个一修作业未获分配执行器。后者均无执行步骤，用 macOS Intel 重试相同入口、相同题目、相同轮次。每个槽位只计一次，未将基础设施中断作为候选错误。

- [Linux JetBrains 06](https://github.com/longfa/chainlesschain/actions/runs/50951355955)、[macOS CLI 07 和 16](https://github.com/longfa/chainlesschain/actions/runs/50961405789)、[25 和 34](https://github.com/longfa/chainlesschain/actions/runs/50961679668)、[VS Code 17](https://github.com/longfa/chainlesschain/actions/runs/50962518722)、[35](https://github.com/longfa/chainlesschain/actions/runs/50964616993)、[JetBrains 首装](https://github.com/longfa/chainlesschain/actions/runs/50966627243)、[09 和 27](https://github.com/longfa/chainlesschain/actions/runs/50968967445)为同槽首稿补跑。
- [macOS VS Code 08 和首装](https://github.com/longfa/chainlesschain/actions/runs/50976654373)与 [JetBrains 18 和 36](https://github.com/longfa/chainlesschain/actions/runs/50976741936)从首稿独立拒收回执恢复一修。`verify-36` 恢复时，Gradle 无法解析依赖仓库域名，IDE 未就绪。工件 `17514012570` 仅含首稿种子，请求数为零。[同槽一修再次恢复](https://github.com/longfa/chainlesschain/actions/runs/50980627766)。
- `verify-11` 一修交付 `17511003419`，初始验收 `17513060929` 未能安装 SQLite 预构件。新增[只验收原修正交付的入口](https://github.com/longfa/chainlesschain/commit/620d58636a3cecce2ebf918b02d90ba34bbca349)，核对题目、交付摘要、前稿独立检查与中断凭证。若已有检查结果便拒绝重验。[原字节重验](https://github.com/longfa/chainlesschain/actions/runs/50978471979)无模型请求，得到可归责的候选失败，回执 `17513663839`。[二修](https://github.com/longfa/chainlesschain/actions/runs/50979492510)通过，回执 `17515296057`。原一修只计一次，未抹掉安装中断。
- `verify-21` 一修在正常实现上通过 2/2。变异删除孤立分片后，候选在第 68 行读取文件时先抛出 `ENOENT`，没有执行用来证明行为的断言。独立验收 `17513020419` 归为 `unresolved`，没有继续修正资格。它不计入一修通过率，累计成绩沿用首稿失败。工程建议为先断言文件存在，再核对字节。
- macOS VS Code 首装在[二修](https://github.com/longfa/chainlesschain/actions/runs/50979459034)和[三修](https://github.com/longfa/chainlesschain/actions/runs/50981782309)后仍未通过。四次独立回执依次为 `17510620792`、`17513965946`、`17515045912`、`17515467570`。首稿未驱动历史投影，一修取错正文字段，二修换父会话时重建了绑定，三修又把子分支新消息放进父前缀，投影得到空绑定，父身份检查没有执行。同题普通槽 `verify-08` 一修仅投影真实祖先前缀，建分支后再追加新消息，检出全部 4 个变异。没有追加第四修或改写首稿。
- `verify-36` 在一修中正确拆分 `manual` 与 `acceptEdits` 的往返检查，却额外改错原已通过的无输出上限用例。冻结版本默认 v1，指定 `--max-output-tokens` 才升级为 v2。一修交付 `17516620266`、验收 `17515248527`，基线 14/14，候选 4/5。按该回执交回原入口[二修](https://github.com/longfa/chainlesschain/actions/runs/50985088288)。二修交付 `17518345016` 只改回一行版本预期，验收 `17518525000` 通过 5/5，检出 1/1 变异。

[修正前后的用例对照](./candidate-case-transitions.md)在 34 次修正中配对了 69 组同文件、同名且唯一的用例。42 个前稿已过的配对用例里，41 个仍通过，仅 `verify-36` 一修由过转失。另有 10 个前稿已过用例无法配对。修正中引入新失败确实发生过，解释不了首稿的普遍下降。

## 正式发布检查

[PR #645](https://github.com/chainlesschain/chainlesschain/pull/645) 已合入官方主分支。合并提交 `0111c455a4` 与发行提交 `5c1a0eb7c5` 的 Git 树均为 `4e150b3b9995de241491db2191c15de82bf78ff6`。对照已发布版本核验 13 个子包的归档与完整性后，使用同一发行提交的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50962892100)、[CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50987569348) 和 [IDE Extensions](https://github.com/chainlesschain/chainlesschain/actions/runs/50962891894)。三平台检查均通过。

- CLI CI 初次运行的 macOS 集成测试分片 7/8 未获执行器，无执行步骤。重试该分片及后续作业均通过。
- 等待期间启动过 macOS 延后流程。其中 [Windows 数据恢复用例](https://github.com/chainlesschain/chainlesschain/actions/runs/50985703730/job/157404659633) 在 30 秒超时。该流程未用于发布。[三平台 CLI CI 的同一用例](https://github.com/chainlesschain/chainlesschain/actions/runs/50962892100/job/157399766327) 用时 4.018 秒，288 个测试文件均通过。本地 Windows 分别用时 3.400、3.435、3.374 秒。未复现超时原因，保留原超时限制。

[GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50989435116)完成后，核验 [npm 上的 CLI 0.166.196](https://www.npmjs.com/package/chainlesschain/v/0.166.196) 与 [发行记录](../../../cli/evidence/release196-public/publication.json)。`latest` 已指向该版本。9,835,130 字节的归档与发行清单的 SHA-256、SHA-512 及 registry integrity 一致。npm 来源证明指向同一标签和工作流，签名验证缺失与无效项均为零。隔离安装后，`cc --version` 返回 `0.166.196`，`cc review --help` 含暂存、基线、区间和只读快照参数。

[Open VSX 0.37.232](https://github.com/chainlesschain/chainlesschain/actions/runs/50997251925) 与 [JetBrains 0.4.246](https://github.com/chainlesschain/chainlesschain/actions/runs/50997252836) 在 npm 回读通过后按发行提交触发。 [Open VSX 公开版本](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.232)已上架，`latest` 和插件清单为 0.37.232。商店归档与官方 VSIX 的 SHA-256 一致，见[下载核验](../../../cli/evidence/release196-public/open-vsx-public-readback.json)。未向 Microsoft Marketplace 发布。

JetBrains 的 [Linux 2024.2 作业](https://github.com/chainlesschain/chainlesschain/actions/runs/50997252836/job/157449004457)在解析 Kotlin Gradle 依赖时连续遇到 Maven HTTP 429。仅重试该作业和后续步骤，[同一标签的重试](https://github.com/chainlesschain/chainlesschain/actions/runs/50997252836/job/157475587629)通过。两个 IDE 版本在 Linux、Windows、macOS 上的六项 JetBrains 宿主检查均通过。[上传作业](https://github.com/chainlesschain/chainlesschain/actions/runs/50997252836/job/157482371260)于北京时间 2026 年 12 月 22 日 16:29 完成。已核验[官方插件包和上传回执](../../../cli/evidence/release196-public/jetbrains-upload.json)。16:32 检查时，商店仍未公开 0.4.246，审核字段未知，0.4.245 仍可见。

桌面版 v5.0.3.149 未发布。该版本的发布检查要求两个商店均可验证，JetBrains 上传回执不能替代公开上架记录。当前桌面版保持 v5.0.3.148，移动版保持 v5.0.3.145。

## 怎样复算

在仓库根目录按顺序核对[独立判定](./verify01-verdicts.json)、[逐请求用量](./verify01-usage.csv)和[配对差异](./compare-rounds.mjs)。

```powershell
$evidence = 'docs/research/cli-ide/evidence/codex-claude-20261222'
node docs/research/cli-ide/evidence/codex-claude-20261220/check-verdicts.mjs $evidence
node packages/cli/scripts/report-draft-usage.mjs $evidence --summary
node "$evidence/compare-rounds.mjs"
```

本地文件可复算统计和摘要绑定。核对原始请求或宿主日志仍需在 GitHub 工件保留期内访问相应运行。仓库未收录模型正文、凭据或工作区副本。
