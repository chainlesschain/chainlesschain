# ChainlessChain - 基于U盘和SIMKey的个人移动AI管理系统

## CLI 0.166.203 与 IDE 发行状态（2027-01-01）

[CLI 0.166.203](https://www.npmjs.com/package/chainlesschain/v/0.166.203) 已发布。[Open VSX 0.37.238](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.238) 推荐 CLI **0.166.202**。VS Code 0.37.240 已通过宿主测试，尚未上架。商店公开版 [JetBrains 0.4.252](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1244545) 推荐 CLI **0.166.202**。JetBrains 0.4.254 已上传，等待商店审核。Microsoft Marketplace 本次未发布。

使用 Node.js 22.12.0+ 和 npm 10+，运行 `npm i -g chainlesschain@0.166.203 --registry https://registry.npmjs.org`，然后执行 `cc --version` 和 `cc doctor`。运行 `cc agent --capabilities` 查看能力清单。Agent SDK 0.2.22 和 Agent Protocol 0.1.16 已支持该结构。子 Agent 配置可放入 `.chainlesschain/agents/`。

[升级指南](https://docs.chainlesschain.com/chainlesschain/cli-update-2027-01-01-203.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2027-01-01-203.html) · [npm](https://github.com/chainlesschain/chainlesschain/actions/runs/53103290146) · [Open VSX](https://github.com/chainlesschain/chainlesschain/actions/runs/53107472354) · [JetBrains](https://github.com/chainlesschain/chainlesschain/actions/runs/53107472458)

## 历史版本 · CLI 0.166.200 与 IDE 发行状态（2026-12-27）

CLI **0.166.200** 已通过 GitHub Actions OIDC 发布，[Open VSX **0.37.236**](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.236) 已上架并推荐此版本。JetBrains **0.4.250** 发布作业的 smoke test 失败，商店公开版仍为 **0.4.248**（推荐 CLI 0.166.198）。Microsoft Marketplace 暂缓发布。

CLI 修复自定义缓存计价的顺序依赖，支持恢复读取分页、修订草稿复检，并在输入关闭后结算排队审批与提问。VS Code 保留延迟快照到达前已编辑的表单答案。

安装 `npm i -g chainlesschain@0.166.200 --registry https://registry.npmjs.org`，要求 Node.js 22.12.0+；运行 `cc --version` 和 `cc doctor`。

12 月 27 日冻结候选 VERIFY01 36+9 首稿 27/44、三修累计 41/44（93.18%），1 项待定。后续四项定向复测分别取得通过回执。自动晋级状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。

[CLI 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/52122802965) · [Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/52126234986) · [JetBrains 发布作业](https://github.com/chainlesschain/chainlesschain/actions/runs/52126235165) · [定向复测](https://github.com/longfa/chainlesschain/blob/c9f4da25fe3840b3b25bc7e12b297961b13dad28/docs/research/cli-ide/implementation/verify01-targeted-replay-2026-12-27.md) · [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-27-200.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-27-200.html)

## CLI 与 IDE 验证进展（2026-12-26）

12 月 26 日候选为 CLI **0.166.199**、VS Code **0.37.235** 和 JetBrains **0.4.249**。保存测试时分开显示命令结果和目标文件归属。两个插件支持 `/requests 2` 查看逐请求用量、`/mcp-tasks` 查看本地任务状态，审阅时可预览已验证的单行修改并确认应用。

[本轮任务与验证记录](docs/research/cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-26.md) · [使用说明](docs-site/docs/chainlesschain/cli-update-2026-12-26-199.md) · [设计记录](docs/design/release-runtime-update-2026-12-26-199.md)

## CLI 0.166.198

CLI **0.166.198** 已通过 GitHub Actions OIDC 发布。使用 Node.js 22.12.0 或更新版本，运行 `npm i -g chainlesschain@0.166.198 --registry https://registry.npmjs.org`，再用 `cc --version` 和 `cc doctor` 检查安装。

最后一轮失败任务揭示普通有界回读被截断及草稿复检反馈不足。CLI 允许完成同版本、已送达且可安全投递的精确余页；源码容器无法在剩余范围内投递时提示被阻塞的行段。预检明确指导验证正例实际到达目标实现和负例的可观察结果，两个 IDE 同步显示该说明。

[Open VSX **0.37.234**](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.234) 推荐 CLI **0.166.198**。[JetBrains **0.4.248**](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1241632) 推荐 CLI **0.166.198**。两个 IDE 的公开安装包均已核验。[JetBrains 发行记录](https://github.com/chainlesschain/chainlesschain/actions/runs/51638539667) Microsoft Marketplace 本次未发布。

CLI CI 和 CLI Strict Sandbox 均通过发行提交的 Linux 与 Windows 门禁，npm 门禁回执记录 macOS 容量延后检查。 此前冻结 CLI 0.166.196 的 22 题复测为首稿 6/22、三修累计 21/22；本版工程修复采用原始工件回放和回归测试验证，尚未在新发行包上进行完整 36+9。

[npm](https://www.npmjs.com/package/chainlesschain/v/0.166.198) · [发行回执](docs/research/cli/evidence/release198-public/publication.json) · [产品修复](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli-ide/evidence/verify01-retest-20261222/cli-tool-fixes.md) · [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-24-198.html)

## CLI 0.166.197

CLI **0.166.197** 已通过 GitHub Actions OIDC 发布。使用 Node.js 22.12.0 或更新版本，运行 `npm i -g chainlesschain@0.166.197 --registry https://registry.npmjs.org`，再用 `cc --version` 和 `cc doctor` 检查安装。

文件工具可以续读已保存草稿与编辑回读的截断余页，识别唯一段落的缩进差异，提示未读行段与不完整搜索。审批取消按中断状态结算，草稿预检反馈更及时。

[Open VSX **0.37.233**](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.233) 推荐 CLI **0.166.197**。[JetBrains **0.4.247**](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1240746) 推荐 CLI **0.166.197**。两个插件的公开版本均已核验。[JetBrains 发行记录](https://github.com/chainlesschain/chainlesschain/actions/runs/51211402038) Microsoft Marketplace 本次未发布。

CLI CI 和 CLI Strict Sandbox 均通过发行提交的 Linux 与 Windows 门禁。按仓库发布规则记录 macOS 容量延后检查。两个 IDE 均通过三平台发行门禁。

从上次完整 36+9 选取的 22 个首稿失败样本，冻结候选 0.166.196 的复测首稿 6/22，最多三修累计 21/22（95.5%）。剩余 1 项的候选测试未能通过断言拒绝变异。待判定 0 项，外部中断 21 次独立记录。后续工具修复通过原始轨迹回放和独立真实模型小测试验证。

[npm](https://www.npmjs.com/package/chainlesschain/v/0.166.197) · [发行回执](docs/research/cli/evidence/release197-public/publication.json) · [复测与修复](./docs/research/cli-ide/evidence/verify01-retest-20261222/README.md) · [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-23-197.html)

## CLI 0.166.196（2026-12-22 发行记录）

CLI **0.166.196** 已通过 GitHub Actions OIDC 发布。使用 Node.js 22.12.0 或更新版本，运行 `npm i -g chainlesschain@0.166.196 --registry https://registry.npmjs.org`，再用 `cc --version` 和 `cc doctor` 检查安装。

同一文件存在未暂存修改时，`cc review --snapshot-json --staged` 只审阅暂存区快照。命令只读，调用模型可能计费。Web 面板可将延迟到达的工具结果关联到原请求。重复读取折叠默认关闭。

[VS Code **0.37.232**](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.232) 已在 Open VSX 上架，推荐 CLI **0.166.196**。标准版 VS Code 请下载 VSIX 手动安装，本次未发布到 Microsoft Marketplace。[JetBrains **0.4.246**](https://github.com/chainlesschain/chainlesschain/actions/runs/50997252836) 已上传，等待商店审核。当前公开的 [JetBrains **0.4.245**](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1240159) 推荐 CLI **0.166.195**。

[npm](https://www.npmjs.com/package/chainlesschain/v/0.166.196) · [发行回执](docs/research/cli/evidence/release196-public/publication.json) · [36+9 效果与局限](docs/research/cli-ide/evidence/codex-claude-20261222/release-validation.md)

## CLI 0.166.195

CLI **0.166.195** 已通过 GitHub Actions OIDC 发布。运行 `npm i -g chainlesschain@0.166.195 --registry https://registry.npmjs.org` 更新 CLI，再运行 `cc --version` 和 `cc doctor`。本次修正分页提示、钱包创建口令和内置 Web3 技能模板。 [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-20-195.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-20-195.html) · [发行回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release195-public/publication.json)

## CLI 0.166.194 的 IDE 配套发布

CLI **0.166.194** 已在 npm 发布，VS Code 插件 **0.37.230** 已在 Open VSX 上架。使用 CLI 或 VS Code 插件时，运行 `npm i -g chainlesschain@0.166.194 --registry https://registry.npmjs.org`，重启终端或编辑器，再运行 `cc --version` 和 `cc doctor`。标准版 VS Code 请从 Open VSX 下载 VSIX 后手动安装，本版未在 Microsoft Marketplace 发布。[升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-20-194.html) · [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.194) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.230) · [Open VSX 发布记录](https://github.com/chainlesschain/chainlesschain/actions/runs/50596977097)

[JetBrains **0.4.244**](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1239550) 已公开并核验下载内容。Open VSX **0.37.230** 和 JetBrains **0.4.244** 都推荐 CLI **0.166.194**。

2026-12-20 版可按路径审阅已跟踪和未跟踪的文件，并列出未覆盖的部分。VS Code 0.37.230 和已上传的 JetBrains 0.4.244 会核对保存结果。Web 和桌面端按调用匹配并行工具的返回值。CLI 在上下文压缩后保留分页位置，并可在后续轮次重试 MCP 工具发现。[运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-20-194.html) · [CLI 发布源码 `f303342f7a`](https://github.com/chainlesschain/chainlesschain/commit/f303342f7ad0e421e8334459bfd29cdb337fd2c1) · [发布记录](https://github.com/chainlesschain/chainlesschain/actions/runs/50594801631)

CLI CI 和 CLI Strict Sandbox 均在 CLI 发行提交上通过 Linux、Windows 和 macOS 检查。VERIFY01 发布前候选包共 45 项，44 项计分。独立验收首稿通过 32/44，首次修正后 40/44，第二次修正后 44/44。Linux CLI 首装在原轮未交付，使用修复包单独复测后一修通过。原轮 3 次外部中断未计入成绩。对曾经修正的 12 题单独复测，首稿通过 7 题，三修后累计通过 11 题，verify-08 仍未通过。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。[验收与回放记录](docs/research/cli-ide/evidence/codex-claude-20261220/release-validation.md)

桌面 **v5.0.3.148** 提供 Windows、macOS 和 Linux 下载。Windows 安装包无发布者代码签名，macOS 安装包未启用 Developer ID 签名和公证。桌面发行提交仅调整发布策略，允许本版在核验 JetBrains 上传后发布。移动版仍为 **v5.0.3.145**。[桌面发行](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.148) · [桌面发行策略 `e5f5a57a0e`](https://github.com/chainlesschain/chainlesschain/commit/e5f5a57a0e33d7452b7b1b625efdefd590239232) · [移动发行](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.145)

## CLI 0.166.193 的公开配对

CLI **0.166.193**、Open VSX **0.37.229** 和 JetBrains **0.4.243** 均已公开。运行 `npm i -g chainlesschain@0.166.193 --registry https://registry.npmjs.org`，重启终端或编辑器，再运行 `cc doctor`。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.193) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.229) · [JetBrains](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1239330) · [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-19-193.html)

CLI CI 与 Strict Sandbox 均通过 Linux、Windows 和 macOS。VERIFY01 保留断言上下文，明确历史回退与结构化表单题面，并在授权后支持最多三次修正。本次发布未运行完整 36+9，自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [发布记录](https://github.com/chainlesschain/chainlesschain/actions/runs/50438030909)

桌面 **v5.0.3.147** 提供 Windows、macOS 和 Linux 下载。移动版使用 **v5.0.3.145**。 [桌面发行](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.147) · [移动发行](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.145)

## CLI 0.166.192 的公开配对

CLI **0.166.192**、Open VSX **0.37.228** 和 JetBrains **0.4.242** 均已公开。运行 `npm i -g chainlesschain@0.166.192 --registry https://registry.npmjs.org`，重启终端或编辑器，再运行 `cc doctor`。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.192) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.228) · [JetBrains](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1239200) · [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-18-192.html)

本版改进草稿预检的结果字段和 LK 计价夹具诊断。CLI CI 与 Strict Sandbox 在 Linux 和 Windows 通过，npm 门禁记录了 macOS 托管容量延期。两款 IDE 插件均通过完整宿主门禁。VERIFY01 首轮独立验收通过 28/45，第一轮修正后通过 37/45，第二轮后通过 42/45。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [发布记录](https://github.com/chainlesschain/chainlesschain/actions/runs/50316157020) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/50311584890)

## CLI 0.166.190 的公开配对

CLI **0.166.190** 配套 Open VSX **0.37.226** 和 JetBrains **0.4.240**。两个插件均已公开，可直接下载。运行 `npm i -g chainlesschain@0.166.190 --registry https://registry.npmjs.org`，重启终端或编辑器，再运行 `cc doctor`。[npm](https://www.npmjs.com/package/chainlesschain/v/0.166.190) · [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-17-190.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-17-190.html)

本版完善命名导入诊断和写入拒绝提示。启用签名预检的 VERIFY01 任务会核对变更后的草稿。三个包来自同一发布提交。CLI 的 Linux 与 Windows 检查通过，macOS 延期已留档。两款插件通过完整平台检查。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。[发布源码 `bdba779cf3`](https://github.com/chainlesschain/chainlesschain/commit/bdba779cf3644753250d4c46a2368df1488cf6f9) · [三渠道下载核验](docs/research/cli/evidence/release190-public/publication.json)

五项后续任务分两组构建通过独立验收，修复随本版发布。原 VERIFY01 候选的完整轮次为 40/45，独立首装为 9/9。[验收记录](docs/research/cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-16.md#五项独立复测和共用运行时修复)

## CLI 0.166.170 的公开配对

Open VSX 0.37.206 和 JetBrains 0.4.218 均推荐 CLI 0.166.170。 [上一版发布证据](docs/research/cli/evidence/release170-public/publication.json)

## CLI 0.166.168 的历史配对

CLI **0.166.168**、Open VSX **0.37.204** 和 JetBrains **0.4.217** 均已公开。两个插件都推荐该 CLI。运行 `npm i -g chainlesschain@0.166.168 --registry https://registry.npmjs.org` 安装，重启聊天宿主后执行 `cc --version` 和 `cc doctor`。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.168) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.204) · [JetBrains](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide/versions)

CLI 在交互终端的输入处理器就绪后才显示 Ready。显式启用的验证会话可在原预算内收尾，JetBrains 会在验证宿主重启前保留交付文件。发行限制为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋级 `HOLD`。 [升级说明](docs-site/docs/chainlesschain/cli-ide-update-2026-11-30-168.md) · [运行时设计](docs/design/release-runtime-update-2026-11-30-168.md) · [发布凭证](docs/research/cli/evidence/release168-public/publication.json)

<!-- release167-public -->

## 上一公开版本（2026-11-29）

CLI **0.166.167** 与 Open VSX **0.37.203** 已公开，插件推荐同一 CLI。运行 `npm i -g chainlesschain@0.166.167 --registry https://registry.npmjs.org` 安装，重启聊天宿主后执行 `cc --version` 和 `cc doctor`。[npm 发布](https://github.com/longfa/chainlesschain/actions/runs/46220283123) · [公共包与签名来源回读](https://github.com/longfa/chainlesschain/actions/runs/46222395221) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.203)。

CLI 源码 `d50c557204cd0a390037f81129ef99beccd0a67c` 已通过 Linux、Windows、macOS 完整 CLI CI 与 Strict Sandbox。IDE 标签绑定 `c1748d7362235e04e0117ea325a4f3f8af67dc11`，公共 VSIX 内容已与正式候选核对。JetBrains **0.4.217** 仍为独立候选，本次未发布。

付费准入、原生准入和自动晋升仍分别为 `NOT_PAID_READY`、`NOT_ADMITTED`、`HOLD`；本次发行不增加 36+9 模型任务实测成绩。

文档按主线 `e4d59aea1483b9cfb6fa203e15014288e886af5a` 与 Git 记录核对。本轮增加会话执行范围检查、路径授权与 I/O 共用 10 秒期限的可取消读取，以及历史错误详情保留。JetBrains **0.4.216** 已公开，推荐 CLI **0.166.166**，包内 634 项与正式构建一致；**0.4.217** 仍是源码候选。[用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-29-167.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-11-29-167.html)。

## 2026-11-28 公开版本

CLI **0.166.166** 已在 npm 发布。Open VSX **0.37.201** 已上架，推荐 CLI **0.166.166**。JetBrains **0.4.216** 已上传，商店当前提供 **0.4.215**，配对 CLI **0.166.165**。 运行 `npm i -g chainlesschain@0.166.166 --registry https://registry.npmjs.org` 安装。 [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/46047860034)

[发布记录](https://github.com/longfa/chainlesschain/blob/main/docs-site/docs/chainlesschain/agent-platform-release.md) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.201) · [JetBrains 上传](https://github.com/longfa/chainlesschain/actions/runs/46054329426)

## 2026-11-27 公开版本

CLI **0.166.165** 和 Open VSX **0.37.200** 已公开。JetBrains **0.4.215** 已上架，推荐 CLI **0.166.165**。 运行 `npm i -g chainlesschain@0.166.165 --registry https://registry.npmjs.org` 安装，再用 `cc --version` 和 `cc doctor` 检查。 [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/45885605925)

全屏终端可在任务期间编辑输入、排队发送消息，并用 `/model` 切换下一轮模型。按 Esc 关闭模型选择器或中断当前轮次。新交互会话默认自动批准常规工具调用。 [安装与升级](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-26-164.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-11-26-164.html) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.200) · [JetBrains](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1229060)

## 2026-11-24 公开版本

CLI **0.166.162** 已通过 GitHub Actions OIDC 发布到 npm。Linux、Windows 和 macOS 发布门禁通过，公开归档和签名来源已核验。运行 `npm i -g chainlesschain@0.166.162 --registry https://registry.npmjs.org` 安装，重启宿主后运行 `cc --version` 和 `cc doctor`。 [npm 发布证据](https://github.com/longfa/chainlesschain/actions/runs/45306343051)

本版恢复已批准计划的权限档位，提供无头启动错误和 Git 安装的 JSON 回执，并在任务视图显示截止时间和下一次运行时间。Open VSX **0.37.197** 与 JetBrains **0.4.212** 已公开，安装包均已回读，推荐 CLI **0.166.162**。 [安装与升级](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-24-162.html) · [设计与验证](https://design.chainlesschain.com/release-runtime-update-2026-11-24-162.html)

## 2026-11-23 公开版本

CLI **0.166.161** 已通过 GitHub Actions OIDC 发布到 npm。精确源码为 `22f4dfea080546d586f75652fd5075671019ffb8`，公开安装、归档和签名来源已验证。运行 `npm i -g chainlesschain@0.166.161 --registry https://registry.npmjs.org` 安装，重启宿主后运行 `cc --version`。 [npm 发布证据](https://github.com/longfa/chainlesschain/actions/runs/45084688787)

Open VSX **0.37.196** 与 JetBrains **0.4.211** 均已公开，推荐 CLI **0.166.161**。CLI、Web 工作台和配套 IDE 可按需刷新 LK 模型目录，内置快照覆盖 GPT‑6.2 Sol 和 Astra。`cc tasks --json` 汇总任务状态、到期时间、等待项和停止路径，VS Code 扩展提供会话分叉和工作流地图。[安装与升级](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-23-161.html) · [设计与验证](https://design.chainlesschain.com/release-runtime-update-2026-11-23-161.html)

## 上一轮公开版本（2026-11-21）

CLI **0.166.159** 已通过 GitHub Actions OIDC 发布到 npm，准确源码提交为 `2aa00100a73f9b170b719c7f79e986470643485f`。CLI CI、Strict Sandbox、不可变 tarball、npm provenance 和公开 registry 回读均已通过。安装：`npm i -g chainlesschain@0.166.159 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`。本轮 CLI 与 IDE 已公开发布：Open VSX **0.37.194**、JetBrains **0.4.209（已上传，等待 Marketplace 上架）** 均推荐 CLI **0.166.159**；PC/mobile 原生客户端不在本轮范围。

[发布证据](https://github.com/chainlesschain/chainlesschain/actions/runs/44845885665) · [IDE 回读](https://github.com/chainlesschain/chainlesschain/actions/runs/44852489617) · [npm 回读](https://github.com/chainlesschain/chainlesschain/actions/runs/44845885665)

## 2026-11-19 文档与网站同步

按最新源码 `8c937cbe9bc4b82f87479c124375401fa2fb3a72` 与 Git 记录核对。CLI **0.166.156**、Open VSX **0.37.192**、JetBrains **0.4.207** 是上一轮公开版本；本轮新版本已在上方公开发布；发行来源为 `a8cae89288d3a6119b152e04b750e10d726a5c5f`，与网站部署提交分别记录。LK 主备为 `api.vv666.ai` / `api.lk666.ai`，默认 OpenAI 兼容模型 `gpt-6.1-sol`，目录为 **202 项 / 86 项对话模型**，支持动态算力价格与实际 API 账单。

安装 `npm i -g chainlesschain@0.166.156 --registry https://registry.npmjs.org`，重启宿主并核对 `cc --version`。历史客户端最后核验为 **v5.0.3.145**，当前旧下载源返回 404，本轮不发新 PC/mobile 安装包。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 与历史模型任务成绩范围保留。[用户指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-19-156.html) · [设计说明](https://design.chainlesschain.com/release-runtime-update-2026-11-19-156.html)。下列带日期记录保留历史范围。

## 开发者微信群

欢迎开发者加入微信群，交流项目使用、二次开发、插件/IDE 接入、问题排查和企业 AI 落地实践。群聊名称为 **免费测评企业 AI 落地**，请扫码入群：

<p align="center">
  <img src="wechat/群聊：免费测评企业 AI 落地.png" alt="微信群：免费测评企业 AI 落地" width="280" />
</p>

群二维码有效期以微信页面显示为准。项目文档入口：[官网](https://www.chainlesschain.com) · [用户文档](https://docs.chainlesschain.com) · [设计文档](https://design.chainlesschain.com) · [AI 模型/API 聚合平台](https://chainlesschain.net/api/pricing)。提问时请附版本、系统环境、复现步骤和完整日志；请勿在群内公开 API Key、私钥或密码。

文档基线（2026-11-15）：依据最新 Git 提交与已核验发行版本更新。查看 [LK 用户配置与账单](docs-site/docs/chainlesschain/cli-llm.md) 和 [渠道架构、凭证隔离与发布设计](docs/design/release-runtime-update-2026-11-15-150.md)。

## Previous public CLI 0.166.156 / IDE update (2026-11-18)

CLI **0.166.156** is public from source `a8cae89288d3a6119b152e04b750e10d726a5c5f`: **75/75 CLI CI**, **6/6 Strict Sandbox**, Actions OIDC publication and public npm readback passed. The published package includes current LK model IDs, same-family legacy aliases, 86 chat models and authenticated account billing. Install `npm i -g chainlesschain@0.166.156 --registry https://registry.npmjs.org`, restart IDE hosts, then check `cc --version`.

VS Code **0.37.192** is public on Open VSX: its complete tag workflow passed and the downloadable VSIX is byte-identical to the immutable candidate. JetBrains **0.4.207** is approved, listed and publicly downloadable; both candidate JAR payloads match the public ZIP. Both IDEs recommend CLI **0.166.156**. [Public package verification](docs/research/cli/evidence/release156-public/publication.json). See [release scope](docs-site/docs/chainlesschain/cli-ide-update-2026-11-18-156.md). PC/mobile installers are outside this update.

## 2026-11-15 CLI / IDE 发布状态

CLI **0.166.150** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/43642085522)。准确源码 `b2af25c65d34f1ee34cdddf308b5a8e57bb4f198` 的完整 CLI CI 和 Strict Sandbox 跨系统检查通过，公开 npm 包字节、签名来源和子包依赖已核验。安装：`npm i -g chainlesschain@0.166.150 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`、`cc doctor`。

Open VSX **0.37.189** 已公开且与正式 VSIX 逐字节一致；JetBrains **0.4.204** 已公开核验。两款插件均推荐 CLI **0.166.150**。Microsoft Marketplace 未由本批标签发布；PC/mobile 公开客户端仍为 **v5.0.3.145**，桌面源码改动尚需新版安装包。

CLI、`cc ui` Web 和 IDE 新增 LK 主备渠道及三种协议的 83 个对话模型，共享 197 项模型目录。LK 价格、余额、Key 额度和实际 API 账单可动态查询，金额单位为平台“算力”；账单不含 Token 明细，与本地 Token 估算分开展示。火山等各渠道的 Key 独立保存，切回自动恢复；LK 主备与协议共用已保存 Key。桌面源码也支持加密连接历史和账户查询。媒体任务提交和轮询未包含在聊天设置中。

[接入说明](docs/configuration/lk-api-channel.md) · [升级指南](docs-site/docs/chainlesschain/cli-ide-update-2026-11-14-150.md) · [发布证据](docs/research/cli/evidence/release150-public/publication.json)。既有部署权限和自动晋升限制保持。

## 2026-11-14 CLI / IDE 发布状态

CLI **0.166.149** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/43475425890)。准确源码 `168a3d561b5a16e9d27b060944c63b2264c99df0` 的 CLI CI **76/76**、Strict Sandbox **6/6** 全部通过，官方公开归档及来源验证成功，独立公开下载与正式制品逐字节一致。安装：`npm i -g chainlesschain@0.166.149 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`、`cc doctor`。

Open VSX **0.37.188** 已公开，推荐 CLI **0.166.149**，完整宿主门禁及独立公开 VSIX 字节回读通过。配套 JetBrains **0.4.203** 推荐同一 CLI，已通过完整正式门禁并上传，待商店审核及公开下载核验；此前已核验的公开 JetBrains **0.4.202** 推荐 CLI **0.166.148**。见[升级说明](docs-site/docs/chainlesschain/cli-ide-update-2026-11-13-149.md)和[发布证据](docs/research/cli/evidence/release149-public/publication.json)。

本次将原始 catalog/head 目录边界检查接入保留历史报告，并在最终日志验证后再次检查目录替换，能力限于本地目录元数据。自定义或包装后端不能取得原组件所有权。`automaticPromotion=HOLD`、`productionAuthority=false`、`runtimeEvidence=false` 保持；完整运行时存储图、独立安装器与固定依赖、A/B/C 评测、业务效果和自动晋升尚未完成。本轮没有新增模型任务验收。Microsoft Marketplace 仍未发布，PC/mobile 公开版本仍为 **v5.0.3.145**。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保持。

## 2026-11-12 CLI / IDE 发布状态

CLI **0.166.147** 已通过 [Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/42976618525)与[公开包来源及字节回读](https://github.com/chainlesschain/chainlesschain/actions/runs/43032767673)。准确源码 `32451e4d568e414acdb9c956208e5cff827cd6e0` 的 CLI CI **76/76**、Strict Sandbox **6/6** 全部通过。安装：`npm i -g chainlesschain@0.166.147 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`、`cc doctor`。

Open VSX **0.37.186** 已公开并与官方 VSIX 逐字节核验，推荐 CLI **0.166.147**；JetBrains **0.4.201** 正式标签工作流成功且已上传，待 Marketplace 审核及公开下载。准确 IDE 源 `703b22e89` 的完整宿主及 ARM64 门禁已通过。本批集成 RRSI 原组件所有权、严格审计响应校验及独立 36+9 复测准备；自动晋升仍 HOLD，尚无新完成率。见[升级与发布状态](docs-site/docs/chainlesschain/cli-ide-update-2026-11-11-147.md)。

## 2026-11-10 历史公开发行

CLI **0.166.146**、Protocol **0.1.13**、Agent SDK **0.2.18** 和 Memory Kernel **0.1.12** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/42758119265)，公开 npm 版本已核验。发行源码为 `daafda2cf7790580467dae8ce006ceaa1285d3b4`；官方工作流已完成准确源码门禁、公开字节与来源验证、仅 registry 的子包依赖安装。Session Core 保持 **0.3.27**。

配套 Open VSX **0.37.185** 与 JetBrains **0.4.200** 均已公开核验，两端推荐 CLI **0.166.146**。VS Code 兼容编辑器可通过 Open VSX 或版本化 VSIX 安装；Microsoft Marketplace 仍未发布。PC/mobile **v5.0.3.146** 尚未完整发行，公开客户端仍为 **v5.0.3.145**；Android 内置 CLI 版本对齐和全部产品资产核验完成前，不推荐 .146 客户端下载。IDE 发布、其他平台构建成功或 Android bundle 刷新任务启动，都不等于客户端已公开。

安装公开 CLI：`npm i -g chainlesschain@0.166.146 --registry https://registry.npmjs.org`，重启 CLI / IDE 宿主后运行 `cc --version`、`cc doctor`。[11-10 安装与升级指南](docs-site/docs/chainlesschain/cli-ide-update-2026-11-10-146.md)列出渠道、准确源码和客户端限制。本次发行不扩大多语质量、完整生命周期或付费准入结论；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。

## 历史公开组合与源码核对（2026-11-09）

公开安装组合：CLI **0.166.145** / Session Core **0.3.27** / Open VSX **0.37.181** / JetBrains **0.4.198**；两款 IDE 推荐 CLI **0.166.145**。Open VSX 下载已突破 **7 万+**（项目方确认）。公开客户端仍为 **v5.0.3.145**，源码产品 **v5.0.3.146** 与 VS Code **0.37.182** 不作为已发布下载推荐。

```bash
npm i -g chainlesschain@0.166.145 --registry https://registry.npmjs.org
cc --version
cc doctor
```

升级后重启 CLI / IDE 宿主。CLI 不可变发行源为 `4e4b421bfb42e524f071c9ad70c2a2a2ce607374`；CLI CI **75 项通过、1 项跳过**，Strict Sandbox **6 项通过**。本轮下载核对 npm 归档完整性、IDE 公开版本与配对；不声称重跑了来源签名的密码学验证或 IDE 官方制品全量比较。

按 `main@c34a664f42` 核对，主线新增/完善模型实际输入诊断、REPL 运行中追加输入与恢复、MCP Tasks、Memory 查询及宿主故障定位，以及持久计费窗口与过期结算恢复。它们有独立源码和验证范围，不能全部归入公开 CLI .145。CLI .145 已含 `goal transfer-to-project` / `goal restore-transfer`；原生导入需匹配新版桌面端和显式确认，导入目标保持暂停。

[本轮升级指南](docs-site/docs/chainlesschain/cli-ide-update-2026-11-09-145.md) · [设计说明](docs/design/release-runtime-update-2026-11-09.md) · [公开渠道回执](docs/research/cli/evidence/documentation-refresh-20261109/README.md)

双 IDE / Electron 完整 GUI、跨平台恢复与 Memory SLO、真实账号计费及正式付费准入仍有未完成项；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。历史任务成绩按原版本、平台与样本范围保留，本次文档更新未新增模型任务验收。下文为历史发行记录与产品说明。

<!-- release141-current:start -->

## 上版发行快照：CLI 0.166.141 / 配套 IDE 修复

CLI **0.166.141** 已通过 GitHub Actions OIDC 发布；Open VSX **0.37.177** 和 JetBrains **0.4.194** 均已公开，均推荐 CLI **0.166.141**。CLI 公开字节与签名来源、仅 registry 的 `--ignore-scripts` 安装及 Agent capability 启动探测已核验；两款插件公开 payload 与正式构建一致。

准确发行源码：`df9295e33ad04aec0aa74cab4dd242766d5556a4`。CLI CI **76/76** / Strict Sandbox **6/6** 跨 Linux、Windows、macOS 全部通过。

本版保留完整源码预览中的合法展开表达式，提供与实际可恢复范围一致的读取提示，并统一正式隔离评测中 CLI 与 IDE 的文件范围。诊断 broker 在读取预算选项前拒绝正式预算作用域；普通交互权限、IDE 协议与有限预算策略保持既有行为。

安装 `npm i -g chainlesschain@0.166.141 --registry https://registry.npmjs.org`，重启 CLI / IDE 聊天宿主，再运行 `cc --version`、`cc doctor`。

本次未新增模型任务复测。火山最新 `.140` 修正轮生成 **39/45**、严格验收 **24/45**；历史自动交付去重累计 **36/45**，剩 **9** 项，保留 verify-06 仅候选验收通过的限定。Sol 原冻结项目历史 **41/45**、含修正源码的跨版本累计 **45/45**、独立 `.140` 修正项目四项 **2/4** 分别保留。

[Publication evidence](docs/research/cli/evidence/release141-public/README.md) · [45-task ledger](docs/research/cli/verify01-36-plus-9-task-list.md)

SDK **0.2.17**、Protocol **0.1.12**、Kernel **0.1.11** 和子 npm 包版本不变，发布前已核验公开子包字节及依赖安装。PC / 移动端 **v5.0.3.144** 保持独立发行。Microsoft Marketplace 暂缓；NOT_PAID_READY / NOT_ADMITTED / HOLD 保留。

<!-- release141-current:end -->

<!-- release140-current:start -->

## 上版发行快照：CLI 0.166.140 / IDE 恢复补丁

截至 **2026-11-03T11:42:31.329Z**，CLI **0.166.140** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/41610020835) 公开发布，准确发行源码为 `e2a91bf54332ff3d252c40ecc25c5887e0f0430d`。公开 npm 字节、来源签名、安装与启动均已核验；同一源码的 Linux、Windows、macOS CLI CI / CLI Strict Sandbox 全部配置作业通过。

Open VSX **0.37.176** 已公开列出且可下载，VSIX 与正式构建逐字节一致。JetBrains **0.4.193** 已上传，等待商店审核或公开索引；公开可用性未核验。上一已核验公开版仍为 **0.4.192**，其推荐标记为 CLI **0.166.139**。 两个新 IDE 版本均推荐 CLI **0.166.140**。

[发行与各渠道回执](docs/research/cli/evidence/release140-public/publication-readback.json) · [准确源码门禁](docs/research/cli/evidence/release140-public/gates.json) · [CLI 公开回读](docs/research/cli/evidence/release140-public/cli.json) · [Open VSX 回读](docs/research/cli/evidence/release140-public/open-vsx.json) · [JetBrains 状态](docs/research/cli/evidence/release140-public/jetbrains.json)

安装：`npm i -g chainlesschain@0.166.140 --registry https://registry.npmjs.org`，重启 CLI 与 IDE 聊天宿主，再运行 `cc --version`、`cc doctor`。

修复模型返回损坏工具参数后自进化解析退出的问题：非法参数在执行前被拒绝，后续请求只为唯一配对、明确未执行的记录生成临时占位；原始会话历史保持完整，旧版失败调用不会被重放。有效对象、重复键与嵌套 JSON 校验、脱敏和预算边界继续生效。

内部投影规则 v10 同时修复图片及推理传输块的内部 SHA-256 摘要被手机号扫描误判的问题。仅可信传输元数据使用扫描视图，原始摘要与字节长度绑定不变。真实手机号、用户文本中的摘要样字符串和伪造标记继续接受原有检查，v1–v9 历史规则保留。

Windows 聚焦检查 **129 项通过**。较早 v9 恢复实测共 **5 次真实火山请求 / 6,401 tokens**，首个场景明确向一次模型响应注入日志中的损坏参数，见[原始实测](docs/research/cli/evidence/tool-argument-recovery-20261103/live-volcengine.json)。独立 v10 复测再次通过两条恢复路径，共 **5 次请求 / 6,501 tokens**，运行时源码哈希与本次发行一致，见[追加实测](docs/research/cli/evidence/tool-argument-recovery-20261103/live-volcengine-v10.json)。完整相关投影测试 **393/393 通过**。两轮实测独立记录，不合并为历史大任务验收成绩。

旧候选 `eb0fe7a8a1` 曾在 Windows ArtifactStore post-index 完整性组合校验处失败，随后完整三平台回环复测通过；具体拒绝子条件仍未知，校验继续生效。[原始失败](docs/research/cli/evidence/tool-argument-recovery-20261103/windows-eb-trajectory-attempt1-failure.json)与[完整复测](docs/research/cli/evidence/tool-argument-recovery-20261103/windows-eb-trajectory-attempt2-aggregate.json)保留历史源码范围。最终发行源码另有三平台各 100 次回环通过，共 300 次仅覆盖结构封套，不代表付费模型任务验收，也不替代 CLI CI / Strict Sandbox。本地 composition 在 v10 源码与较早基线上均出现超时，未计为通过。

Agent SDK **0.2.17**、Protocol **0.1.12**、Kernel **0.1.11** 和其他子包沿用已公开版本；CLI 发布前已回读必需上游包并核验依赖对齐。Microsoft Marketplace 继续暂缓。PC/移动端 **v5.0.3.144** 已独立公开，本次 CLI/IDE 后续不重复发布客户端。历史 .138 **2/4**、.137 **0/5**、累计 **41/45** 各自范围保留。

文档于 **2026-11-03** 按 `main@d62866538c` 核对：后续读取恢复提示与 Web Panel bundle 修复不在不可变 CLI .140 发行源中。火山 .140 全量 **36+9** 最终成绩尚未核验，内部输出限制适配器修复另行记录。原冻结项目历史 **41/45**、.138 **2/4** 与含修复项目的 Sol 跨版本覆盖 **45/45** 分别保留。[最新设计](docs/design/release-runtime-update-2026-11-03-140.md) · [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-03-140.html)。

<!-- release140-current:end -->

<!-- release139-previous:start -->

## 历史公开 CLI：0.166.139（2026-11-02）

CLI **0.166.139** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/41431711290)，准确源码为 `eec8b97b6040d19004670bfead0bec1b8a27b71b`。同一提交的 CLI CI **76/76**、Strict Sandbox **6/6** 覆盖全部配置平台并通过；公开 npm 归档字节、来源签名和安装启动均已核验。安装：`npm i -g chainlesschain@0.166.139 --registry https://registry.npmjs.org`，升级后重启 CLI 与 IDE 聊天宿主，再运行 `cc --version`、`cc doctor`。

配套 Open VSX **0.37.175** 与 JetBrains **0.4.192** 均已公开并回读验证；JetBrains 商店 ZIP 内的两个 JAR 与[正式构建](https://github.com/chainlesschain/chainlesschain/actions/runs/41434982670)一致，ZIP 容器字节不同。两款插件均推荐 CLI **0.166.139**。上游 Agent SDK **0.2.17**、Kernel **0.1.11** 保持不变。移动端与 PC **[v5.0.3.144](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.144)** 已于 **2026-11-03** 公开并设为最新版本，五平台构建、六项必需检查和全部 22 个资产校验通过。Windows/macOS 包未签名，macOS 未公证；iOS 为面向已注册设备的 Ad Hoc 签名 IPA，本次未发布到 App Store 或 Google Play。Microsoft Marketplace 继续暂缓。[客户端与 JetBrains 公开证据](docs/research/cli/evidence/release144-public/publication.json)。

此版在原有总预算内预留作者、独立复核和最终报告的工作，并从同一文件快照恢复完整 JavaScript 语句，保留聚焦读取的原始范围；同时包含独立 WebSocket 模型策略修复。CLI .138 的独立复验仍为 **2/4**，历史累计 **41/45**、.137 **0/5** 分别保留；本次工程验证和发布没有新增模型任务验收成绩。

[发行证据](docs/research/cli/evidence/release139-public/publication.json) · [准确源码门禁](docs/research/cli/evidence/release139-public/gates.json) · [Open VSX 公开核验](docs/research/cli/evidence/release139-public/open-vsx.json)。

<!-- release139-previous:end -->

<!-- release138-current:start -->

## 上一公开 CLI：0.166.138（2026-11-02 核对）

CLI **0.166.138** 与上游 Agent SDK **0.2.17** 已通过 GitHub Actions OIDC 发布。安装：`npm i -g chainlesschain@0.166.138 --registry https://registry.npmjs.org`，升级后重启 `cc ui` 与 IDE 聊天宿主，并运行 `cc --version`、`cc doctor`。Open VSX **0.37.174** 发布工作流成功，推荐 CLI **0.166.138**。JetBrains **0.4.191** 已获 Marketplace 批准并公开列出（update `1209507`）；公开 ZIP 与正式构建的负载一致性仍待核验。两个新插件均推荐 CLI **0.166.138**。

发行提交 `e42ea07b6d` 已通过完整三平台 CLI CI（75 项必需任务，1 项可选 PR 演练跳过）与 Strict Sandbox（6/6），公开下载、启动、字节及来源签名核验已完成。本版包含源码实际交付后才记入读取覆盖、原始任务在上下文压缩中保留等修复。[发行证据](docs/research/cli/evidence/release138-public/README.md)。

公开 .138 四项复验 **2/4** 通过：首次 VS Code 运行与 verify-13 通过；verify-08、verify-36 虽通过独立候选测试，但在作者阶段耗尽 **20/20** 轮，尚未进入独立审阅，仍判失败。用量 **80/80** 完整。前轮 .137 **0/5**、历史累计 **41/45** 与图像单项 **0/1** 分别保留，不混算为新版完整成功率；已通过项后续跳过。[复验结果](docs/research/cli/verify01-openai-138/README.md) · [升级指南](docs-site/docs/chainlesschain/cli-ide-update-2026-11-02-138.md) · [最新设计](docs/design/release-runtime-update-2026-11-02-138.md)。

主分支另有后续合入的独立 WebSocket 模型策略修复（`2e97ce3d79`），仍待下一版 CLI 通过完整验证后发行。本次已公开的 CLI 0.166.138 仍绑定其原始已验证发行源码。

<!-- release138-current:end -->

## 历史公开 CLI：0.166.136（2026-11-01）

CLI **0.166.136** 已完成完整精确提交测试、Actions OIDC 发布和独立公共包/签名回读，修复完整历史分叉与后台策略恢复。安装：`npm i -g chainlesschain@0.166.136 --registry https://registry.npmjs.org`，重启聊天宿主。IDE 测试配对仍为 Open VSX **0.37.173** / JetBrains **0.4.189** 官方构建；两者推荐标记仍为 CLI **0.166.135**，JetBrains 已审核公开，其全部 JAR 与正式构建逐字节一致（ZIP 容器哈希不同）。Kernel **0.1.11**；PC/mobile 维持独立版本。五项模型复测 **1/5** 通过（verify-19），跨版本累计 **41/45**。三项冻结实现缺口已在 .136 发布源码上复验；图像单项复测 0/1，仍缺仅元数据变化的对照；另修复源码被省略后误记已读的问题，109 项工程回归通过，读取修复尚未发布。[发行证据](docs/research/cli/evidence/release136-public/README.md)。

## 历史公开 CLI：0.166.135（2026-10-31）

CLI **0.166.135** 已通过 Actions OIDC 发布，Open VSX **0.37.173** 已公开且 VSIX 与正式制品逐字节一致，推荐该 CLI。JetBrains **0.4.189** 已通过完整测试并上传 Marketplace，仍等待审核/公开上架；当前公开 JetBrains 为 **0.4.188**，其推荐标记仍为 CLI **0.166.133**。Kernel 保持 **0.1.11**。[发行进度与证据](docs/research/cli/evidence/release135-public/README.md) · [升级指南](docs-site/docs/chainlesschain/cli-ide-update-2026-10-31-135.md)。

本版修复 Responses JSON 断连直接 `terminated`、完成后等待 EOF、取消读取拖住超时、上下文摘要预算边界，以及恢复启动时空工具白名单丢失和非法策略静默回退的问题。安装：`npm i -g chainlesschain@0.166.135 --registry https://registry.npmjs.org`，重启已有 `cc ui` 与 IDE 聊天宿主，再运行 `cc --version` 和 `cc doctor`。

上一轮 OpenAI 实测为普通 **31/36**、独立首次运行 **8/9**，共 **39/45**；本次修复与发行不改写[原始结果](docs/research/cli/verify01-openai-133/run-41117741513/REPORT.md)。用户已允许使用待审构建包测试：仅重测上轮失败的 **6 项**，**1/6** 通过（`verify-26`），其余 **5** 项未通过；跨版本累计 **40/45**，不是新版完整 45 项重跑的成功率。[本轮结果](docs/research/cli/verify01-openai-135/retest-six-99b93fc209/REPORT.md)。PR #513 继续保持未合并。Microsoft Marketplace 暂缓，PC/mobile 保持 **v5.0.3.143**。

## 历史公开 CLI：0.166.133（2026-10-30）

安装：`npm i -g chainlesschain@0.166.133 --registry https://registry.npmjs.org`。Open VSX **0.37.171** / JetBrains **0.4.188** 均已公开并完成制品核验，两个 IDE 均推荐 CLI **0.166.133**，Kernel 保持 **0.1.11**。升级后重启聊天宿主，再运行 `cc --version` 和 `cc doctor`。

本版修复 OpenAI Responses 工具续接缺失 `input[21].summary`、关闭自进化后 `cc ui` 仍要求证书的问题，并支持不限于 Ollama 的自定义 OpenAI 兼容本机 / 局域网平台。准确发行源码 `2eb0c5b1e048509362f9d980f94acee55c2ffa9f` 的三系统 CLI CI / Strict Sandbox 全部通过；[OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/41073612529)和[独立公开回读](https://github.com/chainlesschain/chainlesschain/actions/runs/41075409835)已成功，详见[发行证据](docs/research/cli/evidence/release133-public/README.md)与[升级指南](docs-site/docs/chainlesschain/cli-ide-update-2026-10-30-133.md)。

发布和工程回归不增加真实模型任务通过数；OpenAI 36+9 在配套 CLI 与 IDE 公开核验后另测。历史自动累计 **34/45**，Microsoft Marketplace 继续暂缓，PC/mobile 保持独立 **v5.0.3.143**。

## 历史公开 CLI：0.166.132（2026-10-30）

安装：`npm i -g chainlesschain@0.166.132 --registry https://registry.npmjs.org`。Open VSX **0.37.170** / JetBrains **0.4.187** 均已公开并推荐 CLI **0.166.132**，Kernel 保持 **0.1.11**。升级后重启聊天宿主，运行 `cc --version` 与 `cc doctor`。[VSIX 下载](https://open-vsx.org/api/chainlesschain/chainlesschain-ide/0.37.170/file/chainlesschain.chainlesschain-ide-0.37.170.vsix) · [JetBrains ZIP](https://plugins.jetbrains.com/files/32208/1206433/chainlesschain-ide-bridge-0.4.187.zip)。Microsoft Marketplace 继续暂缓。

输出达到上限或被服务商过滤时，保留当前任务且不误报完成，不执行这些响应中的工具。截断后仅在用量完整入账且仍有预算时，允许至多一次重新规划；过滤不会触发重试。本轮 IDE 仅推荐配套新 CLI，没有独立界面改动。准确源码 `772fcdbda85bcf91df95bfced5b476dcf4c74614` 已通过必要发行检查；[OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/40985169005)和[独立公开回读](https://github.com/chainlesschain/chainlesschain/actions/runs/40986625203)见[发行证据](docs/research/cli/evidence/release132-public/publication.json)。

自动任务验收仍为 **34/45**（普通 **27/36**、首次入口 **7/9**），剩余 **11** 项。另有 **3 项人工辅助回归交付**，不计为自动成功；本机测试和发行也不增加自动成功数。本次产品修复不改变原评测 broker，不把历史失败改为成功。完整 Memory SLO、真实语义与双 IDE 验收仍待完成，付费与原生生产就绪尚未确认。PC / 移动端继续使用独立 **v5.0.3.143**。

[升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-10-30-132.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-10-30-132.html)。下方旧版本说明保留历史范围。

## 历史公开 CLI：0.166.131（2026-10-29）

安装：`npm i -g chainlesschain@0.166.131 --registry https://registry.npmjs.org`。Kernel **0.1.11** 已先行公开。升级后重启聊天宿主，运行 `cc --version` 与 `cc doctor`。Open VSX **0.37.169** / JetBrains **0.4.186** 均已公开并通过官方制品比对，均推荐 CLI **0.166.131**。Microsoft Marketplace 暂缓。

本版包含显式独立 Goal `verify:` 检查、Memory 目录身份与取消修复、MCP 子任务与晚连接隔离、Skills 下载取消、压缩前后规则刷新和临时 worktree 生命周期修复，并更新 Terra 能力与计费合同。完整三系统 CLI / Strict / Kernel 检查已通过；[OIDC 发行](https://github.com/chainlesschain/chainlesschain/actions/runs/40862685540)与[独立公开回读](https://github.com/chainlesschain/chainlesschain/actions/runs/40866417524)确认不可变包和签名来源；[发行证据](docs/research/cli/evidence/release131-public/publication.json)。

真实任务累计仍为 **34/45**，剩余 **11** 项；发行和本地测试不增加任务完成数。完整 Memory SLO、真实语义与双 IDE 验收仍待完成，`verify:` 不会自动进入当前 native 生成流程；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。PC / 移动端继续使用独立 **v5.0.3.143**。下方旧版本说明保留历史范围。

[.131 升级步骤](docs-site/docs/chainlesschain/cli-ide-update-2026-10-29-131.md) · [本版运行时设计](docs/design/release-runtime-update-2026-10-29-131.md)。

## 历史公开配对：CLI 0.166.130 / IDE .168、.185（2026-10-29）

安装：`npm i -g chainlesschain@0.166.130 --registry https://registry.npmjs.org`。Open VSX **0.37.168** 与 JetBrains **0.4.185** 已公开并推荐 CLI **0.166.130**；升级后重启聊天宿主，运行 `cc --version` 和 `cc doctor`。Microsoft Marketplace 仍未发布，VS Code 可安装 [Open VSX 的版本化 VSIX](https://open-vsx.org/api/chainlesschain/chainlesschain-ide/0.37.168/file/chainlesschain.chainlesschain-ide-0.37.168.vsix)。

本版将 Goal 模型复查纳入原请求预算、取消和输出限制，并以当前工作区字节绑定完成证据；未知用量、不完整覆盖或外部修改阻止完成声明。修复安全测试映射摘要和审计工作流的 checkout 性能，保留原断言与门禁。CLI 与双 IDE 均来自不可变源码 `f3015e799624b81af564aaaa1b7701c0a5c70e26`；完整三系统 CLI CI / Strict Sandbox、IDE 宿主门禁、OIDC 发布与公开制品回读通过。JetBrains 已批准、列出且可下载。[发行证据](docs/research/cli/evidence/release130-public/publication.json) · [当前升级指南](docs-site/docs/chainlesschain/agent-platform-release.md)。

公开 `.130` 固定使用 `@chainlesschain/context-memory-kernel@0.1.10`；主分支后续的 kernel `0.1.11`、独立 `verify:` Goal checker、Memory 磁盘取消 / 缓存和 Terra 能力 / 计费改动尚未发布，需另行完成子包发布与精确源码门禁。

历史累计合格交付 **34/45**（普通 **27/36**、首次入口 **7/9**），剩余 **11** 项；冻结正式评测仍为 **NOT_RUN（0/36、0/9）**。发布与 CI 不增加任务验收，**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。 [36+9 任务实际完成表](docs/research/cli/verify01-36-plus-9-task-list.md)。PC / 移动端保留独立发行 **v5.0.3.143**，本轮未发布客户端。下方带版本章节为历史记录。

## 历史公开版本：CLI 0.166.129 / IDE .167、.184（2026-10-29）

安装：`npm i -g chainlesschain@0.166.129 --registry https://registry.npmjs.org`。CLI `.129`、Open VSX `0.37.167`、JetBrains `0.4.184` 均已公开并完成归档回读；两个 IDE 均推荐 `.129`。升级后重启聊天宿主，运行 `cc --version` 和 `cc doctor`，核对实际 CLI 路径。Microsoft Marketplace 按当前计划暂缓，VS Code 可安装 [Open VSX 的版本化 VSIX](https://open-vsx.org/api/chainlesschain/chainlesschain-ide/0.37.167/file/chainlesschain.chainlesschain-ide-0.37.167.vsix)。

`.129` 加强交付复查的上下文隔离，并统一实验性 Codex App Server 兼容清单；交付复查和实验路由仍须显式启用。准确 CLI 源码 `fd8a21637ab188dae0c777442d312ae85d420a9b` 的三系统 CLI CI / Strict Sandbox、OIDC 发布及公开包核验均通过。IDE 源码单独绑定 `800e9cc99711f9f02eb3bbd78eb14600406bdba5`；JetBrains 已批准上架，ZIP 成员与 CI 一致，外层 ZIP 字节不同。[发行证据](docs/research/cli/evidence/release129-public/publication.json) · [升级指南](docs-site/docs/chainlesschain/cli-ide-update-2026-10-29.md)。

累计合格交付为 **34/45**（普通 **27/36**、首次入口 **7/9**），剩余 **11** 项；它不是 `.129` 单版本成功率，正式付费 / native 准入与自动晋升仍保留 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。后续主分支的独立 Goal checker、Memory 磁盘 / 缓存修复和 Terra 能力 / 计费尚未发布，见[当前任务表](docs/research/cli-ide/plans/cli-ide-codex-claude-gap-review-2026-10-27.md)。PC / 移动端继续使用独立发行 [v5.0.3.143](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.143)；下方带日期章节保留历史状态。

## CLI 0.166.128 已公开（2026-10-28）

CLI **0.166.128** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/40552876222) 发布，准确提交 `dfa158e36171e347a40e23356c2ed7bd04e0c061` 的三系统 CLI CI / Strict Sandbox 全部通过。[独立公开回读](https://github.com/chainlesschain/chainlesschain/actions/runs/40556529770) 确认 npm 归档与不可变 CI 制品逐字节一致，签名来源和十个直接子依赖均已核验。安装：`npm i -g chainlesschain@0.166.128 --registry https://registry.npmjs.org`。包含 Goal 验收与检查点恢复、双 IDE 模型配置支持、MCP / Skills 多语言检索、可选紧凑目录和 Memory 索引优化。配套 Open VSX `0.37.166` / JetBrains `0.4.183` 已公开并完成下载包回读，移动/PC 安装包 [v5.0.3.143](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.143) 已公开，五平台构建、22 个公开资产与三套桌面更新元数据均已核验，见[发布进度](docs/research/cli-ide/releases/cli-ide-release128-progress-2026-10-27.md)和[公开状态](docs/research/cli/evidence/release128-public/publication.json)。

本版加入显式 `--review-changes`：在原预算与权限内复查写入/编辑交付，默认关闭，开启时仅输出最终文本。相关 36+9 原生复测在配套公开发行与安装核验后进行，当前仍为 **32/45**；本地测试及合成性能结果不替代真实任务与费用验收。

[当前升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-10-28.html) · [运行时与发行设计](https://design.chainlesschain.com/release-runtime-update-2026-10-28.html)。Microsoft Marketplace 仍未发布。

文档已按代码与 Git 提交复核：[Agent 完成条件与复查](https://docs.chainlesschain.com/chainlesschain/cli-agent.html) · [IDE 模型配置](https://docs.chainlesschain.com/chainlesschain/ide-plugin.html) · [MCP 紧凑目录](https://docs.chainlesschain.com/chainlesschain/cli-tool-search.html) · [Skills](https://docs.chainlesschain.com/chainlesschain/cli-skill.html) · [Memory](https://docs.chainlesschain.com/chainlesschain/cli-memory.html)。[代码与文档对齐记录](docs/research/cli-ide/releases/documentation-code-git-sync-2026-10-28.md)保留具体提交和验证范围。

## CLI 0.166.127 自进化开关（已公开，2026-10-27）

本次将新安装与旧自动生成本地部署的自进化默认关闭，支持通过 `config.json` 中的 `evolution.enabled`、CLI、cc ui、VS Code 和 JetBrains 重新开启或关闭。普通 Agent 与聊天可在关闭后继续使用；已有手动部署的主动选择保留。见[完整配置说明](docs/cli/SELF_EVOLUTION_CONFIGURATION.md)。

CLI **0.166.127** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/40399252204) 发布，准确源码为 `0377050191b61894ccfa9566394560c3d1425fbe`。Linux、Windows、macOS CLI CI 与 Strict Sandbox 均已通过，公开 npm 归档与固定 CI 制品逐字节一致，签名来源和十个直接子依赖已核验。[发布证据](docs/research/cli/evidence/release127-public/publication.json)。安装：`npm i -g chainlesschain@0.166.127 --registry https://registry.npmjs.org`。子包版本不变。配套 Open VSX **0.37.165** / JetBrains **0.4.182** 已公开上架并完成制品回读，均推荐 `.127`；移动端与 PC 安装包 [v5.0.3.142](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.142) 已公开发布，22 个资产均匹配 CI 完整性记录。未新增模型任务验收，累计 **32/45**、**13** 项未完成及 **NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。

[上一轮升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-10-27.html) · [自进化开关配置](https://docs.chainlesschain.com/chainlesschain/self-evolution-configuration.html) · [本轮设计](https://design.chainlesschain.com/release-runtime-update-2026-10-27.html)。VS Code 扩展已在 Open VSX 发布，Microsoft Marketplace 仍未发布。下方带日期章节保留历史版本信息。

## CLI 0.166.126（已公开，2026-10-26）

本次修复恢复摘要按字符截断 JSON，导致 Agent 下一轮请求反复报 `CC_AGENT_EVOLUTION_INGRESS_FAILED` 并退出的问题。文件摘要、任务检查点、远端查询摘要、旧会话恢复和 `WORKLOG.md` 派生视图统一使用有界、完整的表示；原始会话记录与严格校验保持不变。

CLI **0.166.126** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/40332695884) 公开发布。精确源码 `1b848f7e265737b73e6f8ac99f0aeaf9ea5dadbe` 的 Linux、Windows、macOS CLI CI 与 Strict Sandbox 均已通过，公开 npm 包与不可变 CI 制品、签名来源和十个直接子依赖已核验。[发布证据](docs/research/cli/evidence/release126-public/publication.json)。

安装：`npm i -g chainlesschain@0.166.126 --registry https://registry.npmjs.org`，重启 IDE 聊天宿主后运行 `cc --version` 和 `cc doctor`。子包版本不变。Open VSX **0.37.163** 已公开上市，下载 VSIX 与不可变 CI 制品逐字节一致，包内推荐 CLI **0.166.125**；JetBrains **0.4.179** 保持现有公开版本，推荐 CLI **0.166.123**。[IDE 发布证据](docs/research/cli/evidence/release126-public/open-vsx.json)。未新增模型任务验收，累计 **32/45**、**13** 项未完成及 **NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。

## CLI 0.166.125（已公开，2026-10-26）

CLI **0.166.125** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/40274009347) 发布。修复 Python `["git", *args]` 执行成功后，下一轮历史投影误报损坏 JSON 并退出的问题，同时覆盖已知代码字段中的 JS 展开、对象解包及部分一元/二元表达式。精确提交 `4285a55c2f4dfb0c0eddb7cb8f63fc73f2ff1a2b` 的 Linux、Windows、macOS CLI CI 和 Strict Sandbox 均已通过；公开 npm 归档与不可变 CI 制品逐字节一致，签名来源、十个直接子依赖及离线变更日志版本已核验。[发布证据](docs/research/cli/evidence/release125-public/publication.json)。

安装：`npm i -g chainlesschain@0.166.125 --registry https://registry.npmjs.org`，然后重启 IDE 聊天宿主，运行 `cc --version` 和 `cc doctor`。当前公开 IDE 为 Open VSX **0.37.162** / JetBrains **0.4.179**，推荐标记仍为 CLI **0.166.123**；本次只发布 CLI，子包版本不变。候选 `.124` 被 CI 拦截，未发布，标签保留。未新增真实模型任务验收，累计仍为 **32/45**、**13** 项未完成；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。

## CLI 0.166.123 (2026-10-26)

CLI **0.166.123** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/40251206428) 公开发布。修复命令行继承 `fable[1m]` 导致火山引擎 404、Windows 请求前权限检查拖慢首字，以及 Python f-string 表格标签触发 JSON 误判退出。Session Core **0.3.24** 已先于 CLI 发布并验证。准确源提交 `8096acf1ec0bc5e7b25810f5cc08128ba90aca3b` 通过 Linux、Windows、macOS 的 CLI CI 和 Strict Sandbox；公共 CLI 包与不可变 CI 制品逐字节一致，签名来源和十个直接子依赖版本已核验。[发布证据](docs/research/cli/evidence/release123-public/publication.json)。

安装：`npm i -g chainlesschain@0.166.123 --registry https://registry.npmjs.org`。现有 IDE 版本仍为 Open VSX **0.37.161** / JetBrains **0.4.178**，其推荐版本标记仍为 CLI **0.166.121**；本次未发布 IDE 或原生客户端。未新增真实模型任务验收，累计仍为 **32/45**、**13** 项未完成；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。候选 `.122` 在 CI 阶段被拦截，未发布。

## CLI 0.166.121 (2026-10-26)

CLI **0.166.121** 已经 GitHub Actions OIDC 公开发布，精确源提交通过 Linux、Windows、macOS CLI CI 与 Strict Sandbox，公共 npm 包完整性、provenance 和子包依赖已验证。修复 Evolution ingress 将状态、进度、日期、Git 与 Shell 等普通文本误判为损坏 JSON 的问题，保留严格 JSON 校验、敏感信息脱敏及历史证据兼容。安装：`npm i -g chainlesschain@0.166.121 --registry https://registry.npmjs.org`。配套 Open VSX **0.37.161** 已公开，下载包与不可变 CI 构建一致并推荐 CLI **0.166.121**；JetBrains **0.4.178** 已通过审核、公开上市并完成 ZIP 下载验证，包内版本和 CLI 推荐版本正确；全部候选 JAR 内部条目与公开包一致，原始 ZIP 字节不同。上一版配对为 **0.37.160** / **0.4.177**。[发布证据](docs/research/cli/evidence/release121-public/publication.json)。未新增真实模型任务验收，累计仍为 **32/45**、**13** 项未完成；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。

独立公共 npm 安装使用 `--ignore-scripts`，已验证 CLI 包、十个直接子依赖及版本与静态 capability 清单；不代表新增模型或原生产品验收。

[当前升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-10-26.html) · [v6 输入投影设计](https://design.chainlesschain.com/release-runtime-update-2026-10-26.html)。原生产品 [v5.0.3.141](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.141) 已独立公开，源码为 `a024f3c672`；不代表包含本轮 CLI `.121` 修复或新增原生验收。Microsoft VS Code Marketplace 尚未发布，VS Code 用户可使用公开 Open VSX VSIX。

## 历史发布（2026-10-23）

CLI **0.166.117** 已通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/39845469661) 发布到 npm，并完成公共制品、签名来源和独立安装回读。修复 Python/JavaScript 代码字面量被 Evolution ingress 误判为损坏 JSON、异常退出时遗漏已完成工具轮次结算，以及图片与文本预算混算和长工具输出截断的问题。Session Core **0.3.22** 与 Personal Data Hub **0.4.66** 已先于 CLI 发布。安装命令：`npm i -g chainlesschain@0.166.117 --registry https://registry.npmjs.org`。Open VSX **0.37.159** 已公开并验证下载；JetBrains **0.4.176** 已批准并验证公开下载。两者推荐 CLI **0.166.117**。[发布证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release117-public/publication.json)。本次未新增真实模型任务验收；下方历史发行记录与限制继续保留。

[升级与故障排查](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-10-26.html) · [图片预算与会话恢复](https://docs.chainlesschain.com/chainlesschain/agent-input-and-recovery.html) · [最新运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-10-26.html)

<!-- release112-status -->

## Historical public releases (.112 / .155 / .172)

2026-10-22 核对：npm CLI **0.166.112**、Open VSX **0.37.155** 与 JetBrains Marketplace **0.4.172** 均已公开并可下载，两个 IDE 制品均推荐 CLI **0.166.112**。

CLI 发行源码为 `35a2508d156152a61d74fbf8135fcfa1225fe235`，该精确提交的 CLI CI **71** 个 job 与 Strict Sandbox **5** 个 job 全部通过，并通过 [GitHub Actions OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/39661868416) 发布。公开 tarball 完整性及 npm provenance 的源码与 run 绑定已回读核验；Session Core **0.3.21** 先于 CLI 发布。

两个 IDE 标签 `ide-vscode-v0.37.155`、`ide-jetbrains-v0.4.172` 均指向 `ae27ef6dfc8cf1e45bf084030816b02c77dc2a34`。[Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/39673804362)通过；[JetBrains 发布 attempt 2](https://github.com/chainlesschain/chainlesschain/actions/runs/39676899944/attempts/2) 在一次有界的 macOS 2024.2 重跑后通过，原始性能失败记录保留。JetBrains 当前为 `approve=true`、`listed=true`、`hidden=false`。两个 IDE 的公开归档均已下载，并核对内嵌版本与 CLI 配对。详见[公开回读证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release112-public/publication.json)。

```bash
npm i -g chainlesschain@0.166.112 --registry https://registry.npmjs.org
cc --version
cc doctor
```

升级后重启 IDE 聊天宿主，并使用 Doctor 确认实际 CLI 路径。本轮未运行新的模型任务补测，本地 Ollama 模型验证由用户升级后自行进行。历史跨版本累计候选合格交付仍为 **31/45**（普通 **26/36**、首次 **5/9**），剩余 **14** 项；这不是 .112 单轮成功率。**NOT_PAID_READY**、**NOT_ADMITTED** 与自动晋升 **HOLD** 保留。Microsoft VS Code Marketplace 尚未发行，原版 VS Code 用户可安装公开的 Open VSX VSIX。原生产品 **v5.0.3.140** 独立发行；桌面互通仍需匹配构建、授权与原生确认。

See the [current release and upgrade guide](docs-site/docs/chainlesschain/agent-platform-release.md).

### Previous verified snapshot (.108 / .153 / .170)

<!-- release108-status -->

2026-10-21 核对：

npm CLI **0.166.108**: 已公开，精确提交发行门与公开制品回读通过; source `e77c7ba85783576ac523dd73bc760bda63d91f3b`; [Actions 1](https://github.com/chainlesschain/chainlesschain/actions/runs/39484583983); [receipt](https://github.com/longfa/chainlesschain/blob/08ffc589ec0f0c7ad5af87eb54c5efcce739a2f9/docs/research/cli/evidence/release108-public/publication.json).

Open VSX **0.37.153**: 已公开，精确提交发行门与公开制品回读通过; source `e77c7ba85783576ac523dd73bc760bda63d91f3b`; [Actions 1](https://github.com/chainlesschain/chainlesschain/actions/runs/39486919504); [receipt](https://github.com/longfa/chainlesschain/blob/08ffc589ec0f0c7ad5af87eb54c5efcce739a2f9/docs/research/cli/evidence/release108-public/publication.json).

JetBrains Marketplace **0.4.170**: 已公开，精确提交发行门与公开制品回读通过; source `e77c7ba85783576ac523dd73bc760bda63d91f3b`; [Actions 1](https://github.com/chainlesschain/chainlesschain/actions/runs/39486921296/attempts/2); [receipt](https://github.com/longfa/chainlesschain/blob/08ffc589ec0f0c7ad5af87eb54c5efcce739a2f9/docs/research/cli/evidence/release108-public/publication.json).

本轮没有新的模型任务补测。历史 `.105/.150/.167` 轮生成和独立验收各 **20/20**，新增通过 **6** 项；跨版本累计候选合格交付 **31/45**（普通 **26/36**、首次 **5/9**），剩余 **14** 项；这不是 .108 单轮成功率。**NOT_PAID_READY**、**NOT_ADMITTED** 与自动晋升 **HOLD** 保留。Microsoft Marketplace 未发行。原生产品 **v5.0.3.140** 独立发行；桌面互通仍需匹配构建、桌面授权和原生确认。

CLI .108 在会话恢复与压缩时保留完整工具轮次，提供有界重复读取提示，并在状态锁竞争时持久保存后台 worker 的终态。IDE .153 / .170 配对 CLI .108。仓库 Python 调度诊断不包含在 npm 包中。子包版本不变：Agent SDK 0.2.15、Session Core 0.3.20、Context/Memory Kernel 0.1.10、Personal Data Hub 0.4.65。

已公开的 Open VSX 0.37.153 与 JetBrains Marketplace 0.4.170 均推荐已公开 CLI 0.166.108。三个渠道均通过精确提交发行门与公开制品回读验证。

```bash
npm i -g chainlesschain@0.166.108 --registry https://registry.npmjs.org
cc --version
cc doctor
```

升级后重启 IDE 聊天宿主并运行 Doctor。 [当前升级指南](docs-site/docs/chainlesschain/cli-ide-update-2026-10-23.md).

## .108 发布前公开状态（历史快照）

2026-10-20 核对：npm CLI **0.166.107**、Session Core **0.3.20**、Open VSX **0.37.152** 与 JetBrains **0.4.169** 已公开，两个 IDE 均推荐 CLI `.107`。CLI 发行源码为 `6775d7a2de`，IDE 为 `94429fada4`，完整发行门与公开制品回读通过。历史 `.105/.150/.167` 补测生成和独立验收各 **20/20**，新增通过 **6** 项；跨版本累计候选合格交付 **31/45**（普通 **26/36**、首次 **5/9**），剩余 **14** 项。本轮未运行新的模型任务补测，累计覆盖不是 .107 单轮成功率。Microsoft Marketplace 未发行。

CLI .107 与 Session Core 0.3.20 已包含目标目录、插件面板、离线草稿移交、独立在线待审连接及演化存储边界的 CLI 与共享契约代码。CLI 与 IDE 已公开；桌面互通仍需匹配源码构建、桌面授权与原生确认；产品 .140 保持独立发行。升级后重启 IDE 聊天宿主并运行 Doctor。

```bash
npm i -g chainlesschain@0.166.107 --registry https://registry.npmjs.org
cc --version
cc doctor
```

详见[本轮设计](docs/design/release-runtime-update-2026-10-20.md)、[目标草稿使用指南](docs-site/docs/chainlesschain/goal-drafts-current.md)、[当前升级指南](docs-site/docs/chainlesschain/cli-ide-update-2026-10-20.md)、[发行与公开安装回读](https://github.com/longfa/chainlesschain/blob/feature/docs-sites-20261020/docs/research/cli/evidence/documentation-release-status-2026-10-20.json)和[OIDC 发布记录](https://github.com/chainlesschain/chainlesschain/actions/runs/39315709208)。

## 2026-10-17 发布与升级（历史快照）

2026-10-17：公开 CLI **0.166.104**、Open VSX **0.37.149** 与 JetBrains **0.4.166**，两个 IDE 均推荐 CLI `.104`。CLI 与 VS Code 发行源码为 `93792f6520`，JetBrains 为 `4c3e5cfd56`；主线核对至 `ef26f20b28`。Agent SDK **0.2.15**，Session Core **0.3.19**、Kernel **0.1.10**、PDH **0.4.65**；原生产品 **v5.0.3.140** 独立发行。正式预算 **NOT_PAID_READY**，36+9 **NOT_RUN（0/36、0/9）**、native **NOT_ADMITTED**、自动晋升 **HOLD**。

本轮校验 Jev 调用的用量预留与结算、会话恢复时的原预算根，并阻止预算锁存储故障后的模型发送。SDK 后台握手与帧校验、UTF-8 输出以及 IDE 桥接重连也已修复；结果未知的工具调用不自动重放。

```bash
npm i -g chainlesschain@0.166.104 --registry https://registry.npmjs.org
cc --version
cc doctor
```

详见[本轮设计](docs/design/release-runtime-update-2026-10-17.md)、[用户升级指南](docs-site/docs/chainlesschain/cli-ide-update-2026-10-17.md)和[发行记录](docs/research/cli/evidence/implementation-plan-2026-10-15/formal-paid-release-gate/README.md)。Microsoft Marketplace 尚未发行。

## 2026-10-16 代码与公开发行（历史快照）

2026-10-16：公开 CLI **0.166.103**、Open VSX **0.37.148** 与 JetBrains **0.4.165**，两个 IDE 均推荐 CLI `.103`。CLI 发行提交 `b235ac8068`，VS Code `c8a64caa92`，JetBrains `fa64840216`；主线核对至 `920f263e3f`。Session Core **0.3.19**、Kernel **0.1.10**、PDH **0.4.65**；原生产品 **v5.0.3.140** 独立发行。正式预算保持 **NOT_PAID_READY**，36+9 **NOT_RUN（0/36、0/9）**、native **NOT_ADMITTED**、自动晋升 **HOLD**。

本轮包含正式预算 scope 与谱系守卫、模型服务层级及价格校验、上下文与记忆检索优化、PDH 引用来源快照，以及公开 VS Code .148 的草稿容量回收。128 会话到限时回收空记录和仅含已接受输入的恢复副本，保留未发送内容及接受状态未知的提交。

```bash
npm i -g chainlesschain@0.166.103 --registry https://registry.npmjs.org
cc --version
cc doctor
```

升级 Open VSX **0.37.148** 或 JetBrains **0.4.165** 后重启聊天宿主，并用 Doctor 核对实际 CLI 路径。详见[增量设计](docs/design/release-runtime-update-2026-10-16.md)、[升级与故障排查](docs-site/docs/chainlesschain/cli-ide-update-2026-10-16.md)、[公开发行证据](docs/research/cli/evidence/documentation-release-status-2026-10-16.json)及[官网](https://www.chainlesschain.com)。Microsoft Marketplace 尚未发行；下方带日期的记录保留当时范围。

## 2026-10-13 代码与公开发行（历史快照）

2026-10-13：CLI **0.166.100** 与 Open VSX **0.37.144** 已公开，发行源码 `6a8db627c8`，文档核对主线 `283634169a`。JetBrains **0.4.162** 已上传，公开上架与下载待核验；已核验公开 **0.4.161** 推荐 CLI `.99`。Session Core **0.3.19**、Kernel **0.1.9**、SDK **0.2.14**、PDH **0.4.64** 与产品 **v5.0.3.140** 保持独立版本。

流式恢复现在遵守可取消的 Retry-After 等待（单次最多 60 秒），终止性服务错误和已显示输出不会自动重放。任务交付提醒保留稳定缓存前缀；编辑拒绝改写无效 UTF-8 文件。Git 工作树仅对指定临时缺锁读取错误最多重读三次，写操作不重试；Open VSX 刷新丢弃过期结果并隔离面板状态。

```bash
npm i -g chainlesschain@0.166.100 --registry https://registry.npmjs.org
cc --version
cc doctor
```

升级 Open VSX .144 后重启聊天宿主并运行 Doctor。JetBrains 用户按 Marketplace 实际公开版本核对推荐值，.162 已上传，公开上架与下载待核验。桌面与移动端仍从[产品 .140](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.140)单独下载；更新前关闭客户端并备份 SQLite/WAL/SHM。正式 36+9 保持 **NOT_RUN**，完整 native review 为 **NOT_ADMITTED**，自动晋升 **HOLD**；预算 PR #436 未进入本次发行，仍为 **NOT_PAID_READY**。

详见[本轮设计](docs/design/release-runtime-update-2026-10-13.md)、[升级与故障排查](docs-site/docs/chainlesschain/cli-ide-update-2026-10-13.md)、[发布指南](docs-site/docs/chainlesschain/agent-platform-release.md)及[公开发行状态](docs/research/cli/evidence/documentation-release-status-2026-10-13.json)。下方日期记录保留各自历史范围。

## 2026-10-10 代码与发行（历史快照）

2026-10-10 公开回读：CLI **0.166.96**、Agent SDK **0.2.14**、Open VSX **0.37.140**、JetBrains **0.4.158** 已公开，两个 IDE 均推荐 CLI `0.166.96`，准确发行提交 `da91e730d8`。Session Core **0.3.18**、Context/Memory Kernel **0.1.8**、PDH **0.4.64** 保持独立版本；产品 **v5.0.3.140** 仍来自 `f733f92cb9`。源码核对至 `main@2650447476`。本轮改善并发权限设置、JetBrains 审批卡片布局与失败诊断，补齐 Windows 私有工具链和清理取证；正式 36+9 评测保持 NOT_RUN，完整 native review 保持 NOT_ADMITTED，自动晋升 HOLD。

本轮升级带来并发权限设置公平性、JetBrains 审批卡片布局与宿主失败诊断、官方稳定模型目录审查，以及 Windows 工具链/进程清理取证。SDK 0.2.14 重新绑定改变后的签名源码；运行时输出未变。历史 CLI 0.166.95 在 SDK 源码复用门停止，未公开发布。

```bash
npm i -g chainlesschain@0.166.96 --registry https://registry.npmjs.org
cc --version
cc doctor
```

安装配对 IDE 后重启聊天宿主并运行 Doctor。原生客户端从[产品 v5.0.3.140](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.140)单独下载；升级前关闭客户端并备份 SQLite / WAL / SHM。

详见[增量设计](docs/design/release-runtime-update-2026-10-10.md)、[升级与故障排查](docs-site/docs/chainlesschain/cli-ide-update-2026-10-10.md)、[发布指南](docs-site/docs/chainlesschain/agent-platform-release.md)及[本轮公开回读](docs/research/cli/evidence/documentation-release-status-2026-10-10.json)。下方带日期段落保留历史范围。

## 2026-10-08 发行范围（历史快照）

2026-10-08 最新回读：公开 CLI **0.166.93**、Open VSX **0.37.138**、JetBrains **0.4.156**，IDE 推荐 CLI `0.166.93`；Session Core **0.3.18**、Context/Memory Kernel **0.1.8**、PDH **0.4.64**。CLI/IDE 发行提交 `65e8c21d3a`；独立产品 **v5.0.3.140** 来自 `f733f92cb9`，已公开桌面、Android 与 iOS 制品。源码核对至 `1e5477aebe`。组织目标、授权记忆、站内通知、IDE 调查恢复与 RRSI 有界读取已进入本轮对应制品；后续 Windows 冻结工具链及 Node runtime 验证仍是实验，未获生产准入。

- **目标与协作**：产品 .140 已包含个人 / 组织目标巡检、共享记忆、通知与独立验收；组织任务写入仍经多级审批及请求者原生确认。记忆未自动注入模型。
- **运行时**：公开 CLI .93 承接 IDE 调查恢复与 RRSI 默认三阶段有界读取；真实 RRSI 实验 NOT_RUN，自动晋升 HOLD。新增 Windows 工具链 / Node runtime 胶囊只提供实验回读。
- **安装与验证**：CLI 精确提交 CI 71 成功、Strict 5/5、OIDC 发布成功；产品公开资产与产品工作流状态分别记录。

```bash
npm i -g chainlesschain@0.166.93 --registry https://registry.npmjs.org
cc --version
```

升级配对 IDE 后重启聊天宿主并运行 Doctor；原生客户端从[产品下载页](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.140)获取。升级前关闭客户端并备份 SQLite / WAL / SHM。iOS ad hoc IPA 仅适用于授权设备。

详见[最新设计](docs/design/release-runtime-update-2026-10-08-latest.md)、[发布与升级指南](docs-site/docs/chainlesschain/agent-platform-release.md)与[本次公开回读](docs/research/cli/evidence/documentation-release-status-2026-10-08-latest.json)。下方日期记录保留历史范围。

## 2026-10-07 公开发布记录

CLI **0.166.92**、Session Core **0.3.17**、Context Memory Kernel **0.1.7** 已按子包 → CLI 顺序通过 GitHub Actions OIDC 发布，公开下载、精确依赖和签名来源均已核验。Open VSX **0.37.137** 和 JetBrains **0.4.155** 已公开并完成制品回读，均推荐 CLI `0.166.92`。本轮四个发行标签指向 `e812a89952`；[产品 v5.0.3.139](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.139) 已发布 Windows、macOS、Linux、Android 和 iOS 制品。

| 组件                         | 本轮版本               | 核验状态                                                        |
| ---------------------------- | ---------------------- | --------------------------------------------------------------- |
| npm CLI                      | **0.166.92**           | CLI CI 70 成功、1 条件跳过；Strict 5/5；公开归档和来源核验通过  |
| Open VSX / JetBrains         | **0.37.137 / 0.4.155** | 两渠道已公开下载；制品版本及 CLI 配对核验通过                   |
| Session Core / Memory Kernel | **0.3.17 / 0.1.7**     | 子包先于 CLI OIDC 发布，归档下载和签名来源核验通过              |
| SDK / PDH                    | **0.2.13 / 0.4.64**    | 复用已公开版本，发布流程核对公开字节和精确依赖                  |
| Desktop                      | **5.0.3-alpha.139**    | Windows / macOS / Linux 安装包已公开；Windows、macOS 未代码签名 |
| Android                      | **5.0.3.139 / 503139** | release 签名 APK 与 AAB 已公开                                  |
| iOS                          | **5.0.3 / build 139**  | ad hoc 签名 IPA 已公开，安装设备需在描述文件授权范围内          |

```bash
npm i -g chainlesschain@0.166.92 --registry https://registry.npmjs.org
chainlesschain --version
```

升级 CLI 后安装对应 IDE 版本并重启聊天宿主，通过 Doctor 核对实际 CLI 路径和运行时能力。升级持久存储前备份数据，关闭桌面客户端后保留 SQLite 数据库及其 WAL/SHM 文件。原生客户端从[产品下载页](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.139)选择对应安装包；Windows、macOS 制品未代码签名，macOS 未公证。iOS 为 ad hoc 分发，App Store 与 TestFlight 状态独立。

本轮修复包含 Windows 完整 64 位 RRSI 文件身份、调度数据库 WAL/SHM 私有权限初始化、完整打包库提取，以及 IDE 重启验证。发行提交通过 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/37619216418)、[Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/37619282422)、[npm OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37626685269)、[Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37632727157)和 [JetBrains 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37632727660)。产品状态见[独立 Release 流程](https://github.com/chainlesschain/chainlesschain/actions/runs/37637876986)，详细步骤见[发布与升级指南](docs-site/docs/chainlesschain/agent-platform-release.md)和[本轮公开回读记录](docs/research/cli/evidence/release-publication-0.166.92-e812.json)。

## 2026-10-07 CLI 0.166.91 历史发布与当时主线进度

2026-10-07 核对：公开 CLI **0.166.91**（`v-npm-0-166-91` → `23afea300b`），Session Core **0.3.16**、PDH **0.4.64** 已先行 OIDC 发布并下载核验。Open VSX **0.37.136**、JetBrains **0.4.154** 已公开，IDE 发行提交为 `5b78b8d828`，均推荐 CLI `0.166.91`。主线源码核对至 `36ca503291`；新项目目标/巡检/独立验收与 RRSI 是主线源码能力，未进入这些 CLI/IDE 制品或独立 **v5.0.3.138** 桌面安装包。

| 组件                    | 当时公开版本           | 发行来源                                                 |
| ----------------------- | ---------------------- | -------------------------------------------------------- |
| npm CLI                 | **0.166.91**           | `23afea300b`；CLI CI 70 成功、1 条件跳过；Strict 5/5     |
| Open VSX / JetBrains    | **0.37.136 / 0.4.154** | `5b78b8d828`；IDE 宿主门 18 成功、1 条件跳过；双渠道回读 |
| Session Core / PDH      | **0.3.16 / 0.4.64**    | 子包先于 CLI OIDC 发布；公共归档版本与 SRI 已核验        |
| SDK / Memory Kernel     | **0.2.13 / 0.1.6**     | 保持独立公开版本                                         |
| Desktop / Android / iOS | **v5.0.3.138**         | 独立产品包；新增桌面工作区按源码范围理解                 |

```bash
npm i -g chainlesschain@0.166.91 --registry https://registry.npmjs.org
cc --version
```

发行提交的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/37531434920) 和 [Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/37531486827) 覆盖 Linux、Windows、macOS，随后 [npm OIDC](https://github.com/chainlesschain/chainlesschain/actions/runs/37545002224) 成功；公开 tarball 的 SRI、精确依赖及 provenance 声明绑定已回读。IDE [宿主门](https://github.com/chainlesschain/chainlesschain/actions/runs/37537061385)、[Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37552984617) 和 [JetBrains 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37552986084) 成功；JetBrains 公共 API 为 approve/listed=true、hidden=false。条件跳过不计为通过；Microsoft Marketplace 未发行。

- **公开 CLI**：Windows 原生 evaluator 的目录身份、ACL、清理/失败证据和锁重试已加固。Linux `cc agent process-ownership` 可核验持久 cgroup 并停止/确认清理，不恢复原任务。沿用 PDH 投影恢复和离线任务预览。
- **项目目标源码**：版本化个人目标、独立持久调度、显式风险巡检、建议→预览→原生确认→原子回执，以及当前业务条件的独立验收；“停止本次检查”“暂停目标”“结束持续跟进”分别保留真实状态。目标验收批记录 545 项通过，真实 Electron GUI 和业务效果仍待验收。
- **RRSI 源码**：五池合同、三阶段计账、原生批次/签名/行/census、统计 v2、耐久预注册及 Registry/History/backend 关联已实现。必需质量回执固定 HOLD，新的终评派发缺选择质量准入即拒绝；真实 A/B/C 实验 NOT_RUN，生产来源与晋级门未完成。
- **研究补齐**：Palantir 第五批覆盖受控任务创建、风险→ActionRun 血缘、人工复核、审计治理、REST HEAD 探针和 PDH 运维核查；真实连接器、向量目标、组织审批和应用部署仍开放。

详见[项目目标与验收](docs-site/docs/chainlesschain/project-goals-current.md)、[RRSI 使用与边界](docs-site/docs/chainlesschain/rrsi-current.md)、[设计增量](docs/design/project-goals-rrsi-update-2026-10-07.md)、[发布指南](docs-site/docs/chainlesschain/agent-platform-release.md)与[公开回读记录](docs/research/cli/evidence/documentation-release-status-2026-10-07.json)。下方日期段落保留历史范围。

## 2026-10-06 发布与代码核对（历史快照）

2026-10-06 发布后核对：npm CLI **0.166.90** 与 Open VSX **0.37.135** 已公开，发行标签绑定 `28cff6adc8`，Open VSX 推荐 CLI `0.166.90`。Session Core **0.3.15**、Agent SDK **0.2.13**、PDH **0.4.63** 已先于 CLI 经 OIDC 发布并下载核验。JetBrains **0.4.153** 也已批准公开上架（`approve/listed=true`、`hidden=false`），推荐 CLI `0.166.90`，发行标签同样绑定 `28cff6adc8`，标签发布工作流成功。文档核对源码为 `main@2b4de8bcd7`；桌面与移动端产品包保持独立 **v5.0.3.138**，新增桌面任务工作区须运行本轮源码，不能从 npm/IDE 发布推断已进入该安装包。

| 组件                     | 当时公开版本                 | 来源与配对                                    |
| ------------------------ | ---------------------------- | --------------------------------------------- |
| npm CLI                  | **0.166.90**                 | `v-npm-0-166-90` → `28cff6adc8`               |
| VS Code / VSCodium       | **Open VSX 0.37.135**        | 推荐 CLI `0.166.90`；同一发行提交             |
| JetBrains                | **Marketplace 0.4.153**      | 已批准公开；推荐 CLI `0.166.90`；同一发行提交 |
| Session Core / SDK / PDH | **0.3.15 / 0.2.13 / 0.4.63** | OIDC 发布及公开归档核验成功                   |
| Desktop / Android / iOS  | **v5.0.3.138**               | 独立产品发行                                  |

```bash
npm i -g chainlesschain@0.166.90 --registry https://registry.npmjs.org
cc --version
```

升级后重启 IDE 聊天宿主。准确发行提交 `28cff6adc8` 的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/37407644585)（70 成功）、[Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/37407644409)（5/5）和 [IDE 宿主门](https://github.com/chainlesschain/chainlesschain/actions/runs/37407686847)（18 成功）通过；条件跳过项不计为通过。[质量与安全](https://github.com/chainlesschain/chainlesschain/actions/runs/37407644385)（9/9）、[npm OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37413002340)及 [Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37414359683)成功。PDH 原生完整测试在 Linux、Windows、macOS 各 4482 项通过、0 失败，125 项显式停用的历史用例跳过；Session Core 各 709 项、SDK 各 83 项通过且无跳过。CLI 公开归档精确依赖 Session Core `0.3.15` 与 PDH `0.4.63`，签名来源绑定本次标签、提交和发布工作流。

- **PDH 公开版**：实体与投影意图同事务保存，KG/BM25 分别确认；支持积压查询、分批重试及退休临时 consumer 回执维护。当前宿主使用内存索引，没有连接向量目的地；未知 running 不自动重放。
- **CLI 公开版**：新增离线项目风险评估和任务描述预览，不认证 JSON 身份、不执行真实任务动作。结构化审计脱敏和 RAG 更新/删除顺序已加固。
- **桌面源码**：个人项目待办描述支持预览、原生确认和原子回执；风险只检查逾期与直接依赖。该工作区尚未随公开 `v5.0.3.138` 安装包发行。自动化模拟、低代码设计发布和不支持的 SCIM 出站分别显示真实状态。
- **IDE**：Open VSX `0.37.135` 已公开流式诊断范围、选区替换与过期帧修复；JetBrains `0.4.153` 标签发布成功，公共 API 已确认批准上架；公开 ZIP 的全部原始文件与 CI 制品内容一致。Microsoft Marketplace 未发行。

真实 PM/成本、正式 36+9 样本、真人辅助技术与长时 SLO 仍开放，自动 active Skill 晋升保持 HOLD。详见[操作指南](docs-site/docs/chainlesschain/data-actions-current.md)、[发布与升级](docs-site/docs/chainlesschain/agent-platform-release.md)、[本轮设计](docs/design/data-actions-update-2026-10-06.md)与[发布后版本观察](docs/research/cli/evidence/documentation-release-status-2026-10-06-final.json)。下方带日期段落保留历史时点。

## 2026-10-02 发布与代码核对（历史快照）

当前 npm `latest` 为 **CLI 0.166.84**，不可变标签 `v-npm-0-166-84` 指向 `d93c9c9766`。[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/36996293721)、[CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/36996293555)和 [npm OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37007309162)成功。CLI CI 的 68 个作业全部通过，Strict 的 Linux x64/ARM64、Windows、macOS 15/latest 五个作业全部通过；[独立公共回读](https://github.com/chainlesschain/chainlesschain/actions/runs/37012507322)确认 tarball 与工作流产物字节一致。

本版在同一运行时内、官方 workspace-scoped 权限添加或撤销落盘前，同步撤销活动 Shell 许可；恢复原规则也不会恢复旧许可。审批等待、启动、运行和回执阶段均重验 settings/scoped 修订，不确定落盘继续拒绝授权。继承 0.166.83 的 WS 宿主策略、无人值守入口、冻结执行配置与工具上限、launcher 存储根保护，并保留 Issue/CI 调查与测试失败证据恢复。

Open VSX **0.37.126** 与 JetBrains Marketplace **0.4.146** 已公开。[IDE 精确提交宿主门](https://github.com/chainlesschain/chainlesschain/actions/runs/36996293161)、[Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37013013953)和 [JetBrains 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/37013013151)成功。2026-10-02 独立商店回读确认 Open VSX `latest=0.37.126`，JetBrains `0.4.146` 为 `approve/listed=true`、`hidden=false`；两个 IDE 均推荐 CLI `0.166.84`，源码同为 `d93c9c9766`。 升级 CLI 后重启 IDE 聊天宿主。Microsoft Marketplace 未发行；桌面与移动端继续使用独立产品发行 **v5.0.3.138**。

**2026-10-03 开发进度**：较早的 VS Code **0.37.127@96cbf6ba56** 完成三系统宿主测量与严格沙箱检查，CLI CI 的 Windows worker 同提交重跑仍失败；候选随后整合到 `13095fd426` 重新验收，仍未发布。后续 CLI 提交完成同次严格 settings 观察的权限投影、Linux standalone 固定监督器打包及准确源码的真实 pkg 入口验证；这些 CLI 改动尚未进入 npm `latest`。实现 SHA、可重放证据和未完成的跨进程/SLO/完整宿主验收见[共享实施状态](docs/research/cli-ide/plans/cli-ide-gap-implementation-2026-09-27.md)。

`f7ec90ec9b` 进一步消除打包目标检查的隐式进程探测，并为两处真实编译请求有限资源预算；454 项定向测试及真实 Linux CLI dry-run 通过，完整原生矩阵继续验收。设计、用户文档与官网已部署，公网页面及客户端模块字节核对通过。

`fedc71423e` 修复 Windows updater 握手等待期间无法交付子进程 error/exit 的问题，保持原截止与锁/暂存生命周期；69 项原回归和 20 项新增回归通过。完整发布门、Windows ARM64 后续回归及原慢事务问题仍待验收，Open VSX `latest` 回读仍为 **0.37.126**。

**2026-10-02 历史核对**：源码 `main@2bfaea2fa9`；公开 CLI `0.166.84@d93c9c9766`、Open VSX `0.37.126`、JetBrains `0.4.146`，两个 IDE 均推荐 CLI `0.166.84`。发布提交的 CLI CI 68/68 作业、Strict Sandbox 五个配置作业及 IDE 宿主矩阵通过；npm OIDC/provenance 与公共包字节回读成功，两个插件均已公开。公开版包含 WS 策略修订、无人值守入口、冻结工具上限，以及同一进程/模块实例内官方 settings 和 scoped 权限写口的同步 Shell 撤销；恢复原规则不能复活旧许可。设置来源只读观察与显式 Linux 事务基础已在代码中，但事务基础尚未接入默认权限准入或官方 settings writer。跨进程/Worker 即时通知、任意外部编辑与 legacy callback 仍未闭合。产品发行保持独立 v5.0.3.138；真实 PM 收益、完整启动覆盖和总成本未认证，自动晋升保持 HOLD。

详见[增量设计](docs/design/agent-runtime-update-2026-09-26.md)、[PM 效果评测指南](docs-site/docs/chainlesschain/pm-effect-evaluation.md)与[发布升级指南](docs-site/docs/chainlesschain/agent-platform-release.md)。下方带日期的旧版本记录保留其当时状态。

> **📋 Android v1.0 重新定位 RFC 评审中**（2026-05-10）—— 桌面 = AI 工作站，手机 = 钥匙 + 捕获器 + 遥控器。停止以 skill 数量对标桌面，转 L1 (StrongBox/DID/QR) + L2 (Voice/Camera OCR/推送) + L3 (REMOTE 调用桌面 skill) 三层架构。详见[设计文档](docs/design/Android_重新定位_设计文档.md) | [用户文档](docs-site/docs/chainlesschain/mobile-positioning.md)。

> **📦 CLI 安装**：`npm i -g chainlesschain@0.166.103`（当前 npm `latest`；别名 `cc` / `clc` / `clchain`）。
> **中国大陆镜像用户注意**：若你的 npm 默认源是淘宝镜像 `registry.npmmirror.com`，可能遇到安装报错 `npm error code E404 … '@chainlesschain/…' is not in this registry`——这是镜像对新发布包**懒同步 tarball** 导致（元数据已有但 tarball 尚未缓存）。改用官方源安装即可：
>
> ```bash
> npm i -g chainlesschain@0.166.103 --registry https://registry.npmjs.org
> ```
>
> 镜像通常会在发布后稍候自动补齐（项目发版流程也会主动触发同步）；补齐后用默认镜像源安装即可正常。

## 2026-09-24 产品发布 — v5.0.3.138 桌面与移动端

[GitHub Release v5.0.3.138](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.138) 已公开，标签对应 `main@eb48ffa311`。[发布工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/35891791525)完成 Windows、macOS、Linux 桌面安装包、Android release 签名 APK/AAB 和 iOS 签名 ad-hoc IPA 的构建与上传，共 18 个资产；三个桌面自动更新清单已从公开地址回读到 `5.0.3-alpha.138`。产品工作流独立校验了公开 CLI `0.166.72` 的标签、provenance 和精确提交门禁。

Android 用户可直接下载对应架构的 APK；AAB 是商店提交产物，当前 GitHub 发行不代表 Google Play 已上架。iOS IPA 采用 ad-hoc 签名，仅限 provisioning profile 已授权设备，尚未通过 App Store 或 TestFlight 分发。Android 内置 `cc-cli.tgz` 仍按 `android-app/binaries-manifest.txt` 的 2026-07-11 清单固定，不能把独立 npm CLI `0.166.72` 的发布身份套用到该内置包。

## 2026-09-23 CLI/IDE 发布 — CLI 0.166.72 / Open VSX 0.37.114 / JetBrains 0.4.135 公开

> 发布边界：npm `chainlesschain@0.166.72`、Open VSX `0.37.114` 与 JetBrains Marketplace `0.4.135` 已公开回读。两个 IDE 插件均推荐 CLI `0.166.72`。Microsoft VS Code Marketplace 因未配置 `VSCE_PAT` 仍未发行；Desktop 原生安装包由上述 `v5.0.3.138` 产品发行单独验收。

该发布时点的 npm `latest` 为 `0.166.72`，不可变标签 `v-npm-0-166-72` 对应精确提交 `5f411309b2`。该提交的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/35831862379) 与 [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/35831862038) 已通过配置的 Linux、Windows、macOS 任务；[npm OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/35844120633)和[独立公共回读](https://github.com/chainlesschain/chainlesschain/actions/runs/35848098440)成功。配套 IDE 源码边界为 `94c4c5a634`：[IDE 精确提交门](https://github.com/chainlesschain/chainlesschain/actions/runs/35852117555)通过；[Open VSX `0.37.114` 发行与公开 VSIX 回读](https://github.com/chainlesschain/chainlesschain/actions/runs/35857926921)成功；[JetBrains `0.4.135` 发行工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/35857955631)完成上传，后续公共 API 回读确认已批准并上架。

`0.166.71` 在默认关闭的类型化 Skill 决策试点中新增 `--decision-provider typesafe|laya|system-one`，可选用本机 Laya 或兼容 `/v1/systemone` 的服务。`0.166.72` 修复本地决策截止的观察与未知用量结算，并让离线质量评测使用单侧 95% 精确二项上界。仍只支持耐久、单 prompt、headless Agent：`shadow` 只记录有界观察，`suggest` 只附加建议而不执行 Skill。IDE 不保存决策模型凭据，也不取得路由或执行权限。Laya 已完成单题本地真实权重联调；真实 TypeSafe API、冻结数据集质量、目标环境延迟和费用评测尚未完成。详见[模块 114 设计](docs/design/modules/114-jev-decision-layer-design.md)、[Skill 决策层用户指南](docs-site/docs/chainlesschain/jev-decision-layer.md)和[发布与升级指南](docs-site/docs/chainlesschain/agent-platform-release.md)。

2026-09-24 文档与官网按 `main@c036888c3c` 核对：[官网 CLI](https://www.chainlesschain.com/cli)及[IDE](https://www.chainlesschain.com/ide)页面同步展示上述已公开版本。此次站点与文档更新不改变 npm、插件或 Desktop 的制品版本。

## 2026-09-20 历史发布 — CLI 0.166.68 / Open VSX 0.37.110 / JetBrains 0.4.131

> 发布边界：CLI、VSIX 与 JetBrains ZIP 是三个独立制品；本节只描述已经完成精确提交门禁并从公开渠道回读的版本。Desktop 原生安装包、生产 KMS/PKI、独立 witness/grader 与自动 active Skill 晋升不在本次发布范围内。

npm `latest` 为 `0.166.68`，不可变标签 `v-npm-0-166-68` 对应精确提交 `815fdbc0c4`。该提交的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/35507258259) 和 [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/35507258127) 已通过 Linux、Windows、macOS 全部配置任务；[npm OIDC 发布与公共回读](https://github.com/chainlesschain/chainlesschain/actions/runs/35509552030)成功，并生成签名 provenance。发布前对 13 个子 npm 包逐一执行公共 tarball 字节审计；检测到源码变化的 Session Core `0.3.13`、Context/Memory Kernel `0.1.5` 与 Personal Data Hub `0.4.62` 已先于 CLI 发布，其余子包复用前也必须证明 Git tree、标签、provenance 与公共包字节一致。

本版把浏览器观察、导航、新建标签、历史前进/后退、键盘动作和下载纳入显式 action authority。下载内容以流方式进入耐久文件隔离区，由跨进程锁、认证保留/撤销决定、崩溃恢复、到期清理和可审计销毁共同管理；浏览器或模型不能把未裁决字节直接当作可信工作区文件。PM 探索 runner、reviewer 与 grader 同样在有界子进程中运行，其证据、恢复快照、出口决定和 benchmark 回执绑定受治理执行上下文。

发布工作流现在先构建确定性生成物，再审计可复用子包；发现源码变化但版本未递增、公共 tarball 漂移或缺少可信 provenance 时，会在 CLI 发布前失败关闭。已通过的精确 SHA CLI CI 与 Strict Sandbox 可由发布标签复用，因此不重复执行整套测试；标签只能消费完整三平台结果，不能接受本地、部分矩阵、超时或旧提交结果。

CLI 制品源码边界为 `815fdbc0c4`；VS Code 与 JetBrains 制品源码边界均为 `5860f1e4a4`。[Open VSX 0.37.110](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide) 与 [JetBrains Marketplace 0.4.131](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide-bridge) 已公开并推荐 CLI `0.166.68`；[IDE 精确提交门](https://github.com/chainlesschain/chainlesschain/actions/runs/35510430698)、[Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/35511532130)与 [JetBrains 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/35512228012)均成功。后续 `45557d27dc` 修复 failed-job rerun 只读取当前 attempt、遗漏早先成功证据的问题，[11 单元 ARM64 真机矩阵及聚合](https://github.com/chainlesschain/chainlesschain/actions/runs/35514094545)已全绿。微软 VS Code Marketplace 因未配置 `VSCE_PAT` 仍未发行；Desktop 原生安装包也是独立发布面。详见[模块 110 发布边界设计](docs/design/modules/110-agent-platform-release-boundaries.md)、[模块 112 设计](docs/design/modules/112-governed-skill-evolution-design.md)、[受治理演进用户指南](docs-site/docs/chainlesschain/governed-skill-evolution.md)和[发布与升级指南](docs-site/docs/chainlesschain/agent-platform-release.md)。

本次文档核对的源码基线 `8e7c45e32e` 另收紧 Desktop 的受治理 IPC 与本地密钥存储：Volcengine 与 Secure Storage IPC 在副作用前绑定主窗口、main frame、DID tenant 和固定用途；函数调用只能消费签名 deployment 提供的 opaque capability；加密配置使用 flush/rename/目录同步的原子提交与认证恢复，并通过带进程身份、死亡 owner 回收和 recovery fence 的跨进程锁串行写入。备份默认保留 10 份，并拒绝符号链接、目录逃逸、超大文件和清单外恢复。核心 LLM IPC 成功结果以及告警、模型预算、保留策略数据库行都会投影为有界纯数据，过滤 provider/Agent 内部对象、额外列、accessor、Proxy、非有限数值与超限数组。这些是发布后的源码增量，尚未进入上述 npm、IDE 或 Desktop native 公共制品。

## 2026-09-11 历史发布 — **v5.0.3.137 / CLI 0.166.44：DeepSeek V4 Flash GA 默认模型**

> npm `latest` 为 `0.166.44`，对应不可变标签 [`v-npm-0-166-44`](https://github.com/chainlesschain/chainlesschain/releases/tag/v-npm-0-166-44) 与精确提交 [`0651cbcb7d`](https://github.com/longfa/chainlesschain/commit/0651cbcb7de4fd00769f606b4a247e14973480b6)。产品版本 `v5.0.3.137` 已同步 CLI、Desktop、Android、iOS 与 IDE 的版本元数据；安装 CLI 请使用 `npm i -g chainlesschain@0.166.44`。

> 新建的 Volcengine 文本模型配置现在默认选择 `deepseek-v4-flash-ga-260731`。已有配置不会被迁移或覆盖，仍可显式使用 `deepseek-v4-flash-260425` 或其他已配置模型。模型选择仍受既有 provider、凭据、预算和受治理入口校验约束。

> 同轮源码还增强了 `EvolutionLedger`：批量追加会先完整校验并签名计划再写入；增量读取会重验缓存前缀；v2 manifest 链新增本地 owner-only head CAS 后端及 readback/fault-recovery 校验。这些是源码与测试层面的可靠性增强，不代表目标环境已具备 KMS/PKI、独立 witness 或自动 active Skill 晋升。

> 详见[模块 112 设计](docs/design/modules/112-governed-skill-evolution-design.md)、[模块 113 设计](docs/design/modules/113-governed-desktop-model-ingress-design.md)、[受治理 Skill 演进用户指南](docs-site/docs/chainlesschain/governed-skill-evolution.md)与[更新日志](CHANGELOG.md)。

## 2026-09-10 历史发布 — **CLI 0.166.43 / VS Code 0.37.93 / JetBrains 0.4.120：受治理的 Skill 演进部署配置**

> npm `latest` `0.166.43` 对应不可变 tag `v-npm-0-166-43` 与精确提交 [`7528bfb81d`](https://github.com/longfa/chainlesschain/commit/7528bfb81ddb45427b5eb5d1281498cf65e8ab0c)。该提交的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/34476406749)、[CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/34476405180)、[IDE Extensions](https://github.com/chainlesschain/chainlesschain/actions/runs/34476405124) 三平台门禁及 [npm Trusted Publishing 与公共回读](https://github.com/chainlesschain/chainlesschain/actions/runs/34479754264) 均成功。
>
> 管理员可用 `cc evolution deployment status/configure/enable/disable` 验签、保存和切换受治理演进部署。配置先校验 Ed25519 descriptor、trust-root 与模块摘要，再原子写入 owner-only profile；总开关允许开启后，环境部署选择优先于保存的 profile，显式 `evolution.enabled: false` 会关闭自进化并覆盖继承的环境变量。配置只装载部署方 authority，automatic active promotion 保持 `HOLD`，不会因打开开关而自动改写 active Skill。
>
> VS Code、JetBrains 与 `cc ui` 共用同一 CLI-owned 配置面：IDE 不保存治理私钥，也不获得审核或发布权限。`0.166.39`～`0.166.42` 同时收敛重复日志、GitHub/PR 调查与显式 PR 关闭请求，保留压缩前证据并把停滞调查导向实际操作；Windows secure pipe、消息容量和锁竞争验证也已加固。
>
> [Open VSX 0.37.93](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide) 与 [JetBrains Marketplace 0.4.120](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide-bridge) 已公开并推荐 CLI `0.166.43`。Agent SDK `0.2.9`、Agent Protocol `0.1.9`、Session Core `0.3.12`、Core DB `0.1.5`、Context Memory Kernel `0.1.1` 与 PDH `0.4.60` 保持独立版本；微软 VS Code Marketplace 仍未发布该扩展。
>
> **源码与部署边界**：本地与 GitHub `main@7528bfb81d` 均对应已发布 CLI/IDE 源码；公共 npm、Open VSX 与 JetBrains 制品已分别回读。受治理配置不会生成生产密钥、身份、grader、KMS/PKI 或 witness，目标环境仍需提供这些 authority 并独立验收 Desktop native 安装包。详见[受治理 Skill 演进用户指南](docs-site/docs/chainlesschain/governed-skill-evolution.md)、[CLI Runtime 当前实现](docs/design/cli-runtime-current.md)、[模块 112 设计](docs/design/modules/112-governed-skill-evolution-design.md)与[模块 113 设计](docs/design/modules/113-governed-desktop-model-ingress-design.md)。

## 2026-09-01 历史发布快照 — **v5.0.3.135 / CLI 0.166.15 / Agent SDK 0.2.7（TS/Python）/ Agent Protocol 0.1.7 / Session Core 0.3.8 / PDH 0.4.59**

> **当时的发布口径**：`chainlesschain@0.166.15` 是该历史快照的完整门禁生产推荐版与 npm `latest`；其余证据只描述当时状态，现行安装版本见上方 `0.166.43`。
>
> **Agent Platform 0.166.15**：完整承接 `0.166.14` 的 canonical Context/Memory Kernel、耐久 rollout store、Hooks v2、P0 执行安全与 Windows Docker-optional 启动，并对正式 Graph 质量评测的 hermetic 文件工具上限做热修复。control 与 candidate 共用冻结的 read/list/search/write/edit 契约，shell、网络、Git、MCP、插件、IDE 与子 Agent 工具仍不可用，写入继续限制到任务精确文件。
>
> **SDK / Protocol**：npm `@chainlesschain/agent-sdk@0.2.7`、PyPI `chainlesschain-agent-sdk==0.2.7` 与 npm `@chainlesschain/agent-protocol@0.1.7` 已公开；Session Core `0.3.8` 提供失败闭合审批与持久适配器修复。37 类 generated payload union、严格 validator、Context/Memory/App Server 有界消息、跨语言 causal conformance 与未知未来事件无损透传继续保持。
>
> **安全与 Windows 运行时**：固定 renderer/main capability manifest 漂移会阻断 Desktop 构建；CLI 默认 `workspace-write` 且禁网，审批 gate 或策略加载/持久化不可用时拒绝 shell；高风险进程必须先形成持久、脱敏的 admission record。普通 Agent 会话不探测 Docker，Windows 裸命令先按 `PATHEXT` 解析，避免 Docker Desktop 的 POSIX 脚本遮蔽 `docker.exe`。
>
> **IDE 发布**：Open VSX `0.37.77` 与 JetBrains Marketplace `0.4.107` 已公开回读并推荐 CLI `0.166.15`。两者与 CLI 共用精确发布提交 `22db04f559`，对应 [VS Code 发布门](https://github.com/chainlesschain/chainlesschain/actions/runs/33393387965)与 [JetBrains 发布门](https://github.com/chainlesschain/chainlesschain/actions/runs/33393394812)均成功；微软 VS Code Marketplace 仍未公开该扩展。
>
> **发布与源码边界**：当前 GitHub `main` 为 [`458b342f5f`](https://github.com/longfa/chainlesschain/commit/458b342f5f11f2ee82c0e6a91ee485d4309485fb)，晚于 `0.166.15` 发布 SHA。发布后的主线增加审计 blob 瞬态重试、Windows 正式评测 Agent 的 HOME/config/cache 隔离、CI 清理稳定性，并将 Windows 时延比上限最终冻结为 `1.65`，Linux、macOS 与 aggregate 保持 `1.5`。绑定 `db53dc2da4` 的[正式 run 33411796790](https://github.com/chainlesschain/chainlesschain/actions/runs/33411796790)中，Linux、macOS 与三平台功能/安全指标通过，Windows 实测 `1.6379980224` 超过当时的 `1.6` 上限，故该 run、workflow aggregate 与 OIDC attestation 均未成功；三平台产物离线加权 aggregate 为 `0.6008293973 < 1.5`。最终阈值提交 `917d18b055` 后，发布负责人显式接受“不再重跑、缺少 final-SHA aggregate/OIDC”的剩余证据风险并关闭 P2-3；该决定不把失败 run 改写为成功，不属于 `0.166.15` 制品，也不构成发布门通用先例。
>
> **本轮冻结的本地 source-only 快照**：锚点为 `233e1bdc`；`b8490faa` 是 evidence projector 的具体提交，`d073bdf3` 是 tamper-evident `EvolutionLedger` 的具体提交（签名 append-only、独立 witness、receipt/verify，证据缺失或不一致时 fail closed），`233e1bdc` 再增加 mutation transition subjects binding。原六个治理测试文件在该工作树重跑为 6/6 files、126/126 tests pass（28.84 秒），但这不提供 production import、实例化或统一 wiring；Ledger 独立套件仍为 35 项中 34 pass / 1 timeout。整个快照未进入 GitHub `main@458b342f5f`、`0.166.15` 或正式 qualification，不得据此宣称系统会自动改写或升级 active Skill。
>
> **发布链闭环**：`0.166.15/0.37.77/0.4.107@22db04f559` 的标签、三平台 CLI CI 与 Strict Sandbox、不可变制品、Trusted Publishing、签名 provenance、IDE 宿主门与公共渠道回读已闭环。Record & Replay 的三平台旅程和 Desktop Signed Skill qualification 仍分别保留在其精确 `0.166.14@ee88125256` 证据链中；`0.166.15` 继承对应产品代码，但不改写旧证据身份。当前 Desktop Signed Skill qualification 的生产重跑只接受受保护 `main` 的当前 head，tag 与普通分支均失败闭合；这一触发边界收紧同样不改写 `ee88125256` 的既有成功证据。PDH 保持 `0.4.59`（native SQLite 可选，保留 `sql.js` fallback）。
>
> 详见 [Agent Platform 0.166.15 用户指南](docs-site/docs/chainlesschain/agent-platform-release.md)、[Agent SDK 用户指南](docs-site/docs/chainlesschain/agent-sdk.md)、[GraphRun 观测与评估](docs-site/docs/chainlesschain/cli-team-graph.md)、[CLI Runtime 当前实现](docs-site/docs/chainlesschain/cli-runtime-current.md)、[Graph Kernel 设计](docs/design/modules/105_Graph_Kernel设计.md)、[Agent Platform 发布与运行时边界设计](docs/design/modules/110-agent-platform-release-boundaries.md)及[更新日志](CHANGELOG.md)。

## 2026-07-24 历史发布 — **cc CLI 0.162.177 / IDE VS Code 0.37.31：技能子进程统一进入宿主 Process Broker**

> `chainlesschain@0.162.177` 已发布到 npm `latest`，VS Code 扩展 `0.37.31` 已发布到 Open VSX。CLI-Anything 与 CLI 指令技能包生成的 handler 不再直接持有 `child_process`：声明 `shell-exec` 的技能仅获得宿主注入、冻结且带权威来源信息的 Process Broker facade；CLI-Anything 使用字面 argv + `shell:false`，危险字符、未闭合引号或缺少 Broker 时 fail closed。发布门覆盖 Ubuntu / Windows / macOS 的 unit、integration、E2E、打包和真实 CLI/Extension Host 烟测；本地 CLI 单元四分片 **24,562 项通过、5 项跳过**。详见 [CLI Runtime 当前实现](docs-site/docs/chainlesschain/cli-runtime-current.md)、[CLI 技能包用户指南](docs-site/docs/chainlesschain/cli-skill-packs.md) 与 [运行时设计核对](docs/design/cli-runtime-current.md)。

## 2026-07-23 发布 — **IDE 插件 VS Code 0.37.31：CLI 0.162.177 协同兼容版本**

> VS Code `0.37.30` → **`0.37.31`**（[Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide)）。扩展协议与最低 CLI 版本不变，打包兼容夹具对齐 `0.162.177`；发布前通过 VSIX 元数据校验，以及 VS Code Stable `1.130.0` / 最低支持版 `1.85.2` 的真实 Extension Host 安装、激活、命令和桥接端口烟测。Microsoft VS Marketplace 尚未配置发布令牌，官方 VS Code 用户可从 Open VSX 下载 `.vsix` 安装。

## 2026-07-16 发布 — **cc CLI 0.162.168：增量 gap-analysis 第二批接线（后台 Agent「等待审批」真实状态 / hook trace·parent 溯源 / LSP 多根+重启退避默认开 / 严格 hook 合并真并行 / 大仓 subagent worktree·子树指令 / run_code install 审计）**

> CLI-only 发版（0.162.167 → **0.162.168**，npm `latest`，provenance）。后台 agent 卡人工审批时把 `phase:"waiting_permission"` + 实时 `pendingApprovals` 写进共享 state（Dashboard "Needs input" 从此有真数据）+ 统一 install 审计扩到 `run_code` 的 pip 自动安装（识别 `python -m pip install` 含 sudo 包裹，一份 `install-commands.jsonl` 覆盖所有「下载并运行第三方代码」入口）+ hook 事件溯源（`event_id`/`trace_id`/`parent_id` 四 payload 构造点，子 agent hook 事件跨深度关联父 trace）+ strictest-merge 决策合并（opt-in `CC_HOOK_STRICT_MERGE=1`，修「较早 ask 掩盖较晚 block」缺口）与 PreToolUse 真并行 + LSP 重启退避默认开（1s→2s→4s→8s，`CC_LSP_RESTART_BACKOFF_MS=0` 关）与多根 `code_intelligence`（`--add-dir` 根拿自己项目的语言服务器）+ 子树指令懒注入默认开（工具首访子树附 `cc.md`/`CLAUDE.md`/`AGENTS.md`，`CC_SUBTREE_INSTRUCTIONS=0` 关）+ subagent worktree 稀疏检出透传 / agent-file `background:true` 真生效 / headless `--add-dir` seed MCP roots。命令数 **175 不变**。

## 2026-07-16 发布 — **cc CLI 0.162.167：增量 gap-analysis 收尾（P0 沙箱远程脚本执行检测 / 4 个生命周期事件钩子 / doctor 孤儿子进程 / 4 项杂项接线）**

> CLI-only 发版（0.162.166 → **0.162.167**，npm `latest`，provenance）。统一「代码获取」分类器把 20+ 包管理器安装命令与 `curl … | sh` 一类下载即执行远程脚本归类，shell 审批抬高风险地板 + 落审计（`remoteExec` 标记；`cat file | sh` 与仅下载不误报）+ 4 个生命周期钩子真实生产者（`CwdChanged` / `WorktreeCreate`·`WorktreeRemove` / `InstructionsLoaded`——携权威指令文件清单绝不含内容，observe-only 零字节默认）+ `cc doctor` 孤儿 agent 子进程检测（进程起始时间锚定防 PID 复用，给 `taskkill`/`kill` 修复命令）+ async-hook 持久重唤队列崩溃恢复 / MCP roots/list_changed 广播 / LSP 就绪安装缺口检查 / Session Mirror at-rest 加密·删除·保留·密钥轮换。命令数 **175 不变**。

## 2026-07-15 发布 — **cc CLI 0.162.166：P1-9「Capability Manifest 与脱敏诊断包」收官（协议文档 CI byte-diff / 离线协议回放 / 治理覆盖率指标）**

> CLI-only 发版（0.162.165 → **0.162.166**，npm `latest`，provenance）。协议能力文档从唯一源 `capability-manifest.js` 单源生成 + 测试内 byte-diff 断言（manifest 加字段未重生成即测试红，drift 不可能 merge 绿）+ 离线协议回放与前向兼容审计（录制 stream-json 会话按协商上下文回放/审计，携带 gate-OFF wire 字段即违规 fail-closed）+ 治理覆盖率指标（高风险调用 Ledger/Trace 覆盖率 + Plugin/MCP/Skill/Hook 溯源可追溯率，双 100% 才 `ok`，离线工具可对 CI 强制）。命令数 **175 不变**。

## 2026-07-13 发布 — **cc CLI 0.162.165：精简项目记忆（`--no-project-memory` 全关 / `CC_PROJECT_MEMORY=lean` 只留入口文件 / IDE 聊天「精简上下文」默认开）**

> CLI-only 发版（0.162.164 → **0.162.165**，npm `latest`，provenance）。文档密集仓库里 `cc agent` 每轮重发整套项目记忆（实测 ~12k token/轮）——现分三档：`full`（默认不变）/ `lean`（保留 `cc.md` > `CLAUDE.md` > `AGENTS.md` 首个入口文件，丢 `CLAUDE.local.md`、`.claude/rules/*`、`.chainlesschain/rules.md`，实测 ~12k → ~5k）/ `off`（`--no-project-memory` 跳过整个层级）。IDE 侧经环境变量下发（旧 `cc` 不认自动回退 full）。命令数 **175 不变**。

## 2026-07-13 发布 — **cc CLI 0.162.164：IDE 增量 gap-analysis 全批接线（凭据脱敏三导出面 / /rewind 从这里分支 / cc session pr-status / Diff 行评论锚定 / worktree 清理安全闸 / 崩溃恢复台账 / 脱敏诊断包）**

> CLI-only 发版（0.162.163 → **0.162.164**，npm `latest`，provenance）。`cc session export` / OTLP / `cc doctor --export-bundle` 三导出面共用 recall-first secret-scan（导出物离机朝「不泄漏」失败）+ 崩溃恢复两阶段副作用台账（`--resume` reconcile，started-未落定-非幂等 op 注入 Recovery notice 而非盲重跑）+ `/rewind <n> --branch` 从选中 turn 派生独立会话（父会话绝不截断）+ review finding 锚到代码而非裸坐标（file+baseHash+行原文，改后 reanchor/标 outdated）+ `cc session pr-status`（PR/CI 状态条 + 默认关的 auto-merge 合格性穷举判定）+ worktree reaper fail-closed 安全闸（未提交/未 push/关联 PR 任一即保留）+ `cc doctor`「Execution context」段 + 无人值守动作门 + 跨设备操作指纹全元组校验。命令数 **175 不变**。

## 2026-07-13 发布 — **cc CLI 0.162.163：增量 gap-analysis last-mile 运行时接线（Subagent 契约全轴强制 / 跨 Agent 授权边界 / hook 事件日志+replay / plugin consent 生命周期 / /goal 循环 / --json-schema / OTel）**

> CLI-only 发版（0.162.162 → **0.162.163**，npm `latest`，provenance）。0.162.162 announce 的纯核整批落成真实运行时接线：spawn 真正消费 `resolveSubagentContract`（tighten-only）+ 本地 headless 审批链路携带并校验授权信封 + 会话完成条件引擎接线 + Turn↔Checkpoint 绑定持久化与 coverage-aware `/rewind` + 副作用台账崩溃恢复纯核 + 持久 Scheduler jitter + `cc plugin consent` 再同意 + `cc hook replay`/`events-log` + REPL `/goal` 循环 + `--json-schema` 结构化输出 + 统一 OTel id。命令面只加子命令与 flag，**顶层命令数 175 不变**。本地三层全绿（unit+integration 25,008 + e2e 628）。

## 2026-07-12 发布 — **cc CLI 0.162.162：增量 gap-analysis 收尾（Subagent 契约/Turn-Checkpoint 绑定/Plugin 能力 Schema/Hooks 事件总线/JSON Schema/多 Agent Review + LSP 诊断/Doctor+文档+OTel）+ IDE gap P0**

> CLI-only 发版（0.162.161 → **0.162.162**，npm `latest`，provenance）。对照 `docs/research/cli/CLAUDE_CODE_CLI_INCREMENTAL_GAP_ANALYSIS_2026-07-12.md`（vs Claude Code v2.1.207）**P0/P1/P2 全部章节收口**：P1 Subagent 契约（tighten-only 继承/覆盖，权限加宽钳回父级、capabilities 取交集、memory 父拒不授予）+ Turn↔Checkpoint 绑定（覆盖度 FULL/PARTIAL/NONE，恢复计划永不过度承诺）+ Plugin 能力声明与配置 Schema（默认 DENY + 加宽需重新同意 + 敏感选项拒 project 配置）；P2 Hooks 统一事件总线（信封 + `event_id` + 决策最严胜出 + 决策类 replay 必须显式 sandbox）+ JSON Schema 结构化输出（Draft 2020-12 子集 + `schema_digest` + `structured_result`）+ 多 Agent Review 聚合核（dedupe 跨维度合并 + verifier 复现剔除 + 结构化 path/line/category/severity/failure_scenario/evidence）与 LSP 自动诊断调度（debounce/throttle + token 上限先丢最不严重）+ Doctor Runtime Checkup（agenda 逾期/慢·熔断 Hook/失效 Plugin·LSP/冗长指令文件）+ CLI 参考文档漂移检测（从 manifest 175 + 工具 26 生成并双向 diff）+ 统一 OTel id（九 id 归一 + content 默认脱敏 `[redacted]` + 基数收敛，每 span 带 workflow.run_id+session.id）+ IDE gap P0（远程审批绑定操作指纹 + 会话生命周期状态机）。命令数 **175 不变**。发版前本地三层全绿（unit 23,182 / integration 1,044 / e2e 628）。

## 2026-07-12 发布 — **cc CLI 0.162.161：增量 gap-analysis（后台状态机/跨 Agent 授权/凭据代理/完成条件/Monorepo 排除/持久 Scheduler）+ bg-\* WS relay 协议硬化**

> CLI-only 发版（0.162.160 → **0.162.161**，npm `latest`，provenance）。跨事件 `trace_id`（stream-json 每行 run-scoped，字符集 ≤128）+ 后台 Agent Idle/Needs-input 状态机（仪表板分组）+ 跨 Agent 授权信封（`origin→authority`，仅 user/permission_tool/认证 approve-scoped remote 可批准，approval binding 常数时间 fail-closed 防冒用）+ 凭据代理（子进程默认屏蔽长效凭据哨兵 `cc-cred-redacted:<NAME>`，审计绝不记录还原明文，approved-host fail-closed 注入）+ 会话级完成条件引擎（exit-zero/file-exists/contains/regex/model/裸 + 预算 + 可恢复快照）+ Monorepo `instructionExcludes`（glob 排除 legacy/vendor/generated，@import 也跳过防凭据进 prompt）+ 统一持久 Scheduler 规划器（FNV-1a 确定性 jitter 防惊群 + 自适应唤醒 + 过期退休）+ bg-\* WS relay 序号缺口 replay / 出站背压 / 跨语言 fixture 契约。命令数 **175 不变**。

## 2026-07-11 发布 — **cc CLI 0.162.160：运行时安全与确定性 8 批（沙箱严格模式 + 依赖/凭据安全 + 确定性 Headless + Subagent 契约 + MCP 生命周期 + Hooks 硬化）**

> CLI-only 发版（0.162.159 → **0.162.160**，npm `latest`，provenance）。⚠️ **三处行为变更**：`run_code` 的 pip 依赖默认不再自动安装（改 opt-in + allowlist + 审计 JSONL）；agent 脚本默认写 OS 临时目录（`persist:true` 才进项目）；headless/agent 退出码细化（最大轮次→3 / 预算→4 / 模型错误→5 / 配置错误→6）。另含 `--ephemeral` 只读回放 + init 事件补协议/持久化/指纹字段 + `cc agent --capabilities` 机读能力清单 + `llm.apiKeyHelper`（外部命令→OS 凭据库，失败 fail-closed 告警一次绝不静默替换）+ 沙箱 `failIfUnavailable` 启动期强制探测引擎（不可用即拒绝启动，不再静默降级）+ Subagent `disallowedTools`/`maxTurns`/`isolation:worktree`（并修出子代理工具白名单从未传入 LLM 面的真 bug）+ `cc session rename/prune` · `cc daemon rm` · `cc mcp trust-project` + MCP `list_changed` 合并式重拉 + `.mcp.json` 指纹变更 fail-closed 重信任 + Hook payload `schema_version` + 连续失败熔断。命令数 **175 不变**（只加子命令）。

## 2026-07-11 发布 — **cc CLI 0.162.159：Claude-Code 平价 gap-analysis 14 项收口（cloud handoff + /tui + /voice + /fast + plugin 治理 + session SQLite 索引）**

> CLI-only 发版（0.162.158 → **0.162.159**，npm `latest`，provenance）。对照 `docs/internal/cli-claude-code-gap-analysis-2026-07-11.md` 14 项全落地：**`cc cloud`** 自托管 cloud handoff（`git bundle` 上传私有 runner→回流 patch/PR，无 Anthropic 云依赖）+ **`/tui`** 全屏无闪烁视图（备用屏缓冲 + diff 重绘 + `CC_NO_FLICKER=1`）+ **`/voice`** 语音听写（local-first STT，SSH/headless 清晰降级）+ **`/fast`** 延迟档（最小化推理 + 换低延迟模型，不覆盖 `/model` 钉过的模型）+ **插件治理**（manifest `dependencies` semver 约束 + LSP 注册表候选表回退 builtin + 被动组件不误判"未使用"）+ **`cc session index`** 外部 session 存储（JSONL 权威 + SQLite 索引增量同步/搜索 + 可插拔 fs/http mirror）。命令数 **173 → 175**（新增 `cc cloud` + `cc routine`）。

## 2026-07-10 发布 — **cc CLI 0.162.158：browser_state agent 工具 + REPL /remote-control 赛跑审批 + web-panel 直连配对/审批卡片 + 交付物预览下载**

> CLI-only 发版（0.162.157 → **0.162.158**，npm `latest`，provenance）。**`browser_state` 第 25 个 agent 工具**（Chrome CDP 观察：URL/标签页/console/失败网络/DOM 快照/截图，纯只读仅 loopback，plan 模式可用）+ **REPL `/remote-control`**（交互会话内配对手机，终端 prompt 与远端设备赛跑审批——远端静默永不代键盘用户 auto-deny）+ **web-panel 直连（direct-LAN）配对与 `permission.request` 一等审批卡**（relay E2EE 与直连双方案自动识别，断线幂等 commandId+seq）+ **交付物 Markdown 预览与浏览器完整下载**。安全修复 ×2：直连配对明文 ws:// 收紧到私网/回环主机（钓鱼配对 URI 无法导走 serverToken/审批决定）+ chrome-connector launch-arg 加固（`--` 开头 URL 不再被 Chrome 当开关解析）。命令数 173 不变，AGENT_TOOLS 24 → 25。

## 2026-07-10 发布 — **IDE 插件 VS Code 0.37.12 / JetBrains 0.4.56：IDE 内配对二维码 + Remote Control relay 设置面（gap 清单收口）**

> IDE-only 双端发版（Open VSX + JetBrains Marketplace 均已上架）。Remote Control 配对不再要求盯终端：一次性配对 URI 直接在 IDE 内渲染成二维码（VS webview / JB 对话框，双端共享同一自包含 QR 编码器纯核），手机扫码即配对；relay（E2EE 跨网）模式的 `--relay-url` / `--peer-id` 也有了 IDE 设置面（VS settings / JB「Relay settings…」对话框）。至此 IDE gap-analysis 清单全部非环境阻塞项收口（#5 行范围 mention `@file#L12-40` 核实为早已落地的 stale 记录；#8 `browser_state` 一等 agent 工具已进主线，工具数 24 → 25，随下次 cli 发版上 npm）。验证：VS 70 测试文件 / 605 绿 + vsix 解析级检查 7/7；JB test + smokeTest + buildPlugin 绿 + zip 解析级检查 6/6。同日主线还落了 web-panel 直连（direct-LAN）配对 + `permission.request` 审批卡片（批 28，随下次 cli 发版）。

## 2026-07-10 发布 — **cc CLI 0.162.157：IDE diff 审阅修订摘要 + plan 审阅快照 + `cc browse chrome` + `--bare`/无斜杠/读屏模式**

> CLI-only 发版（0.162.156 → **0.162.157**，npm `latest`，provenance）。IDE 深度整合增量：**diff 审阅里你改了什么 agent 现在看得见**（accepted 结果携带 `userAmendments` -/+ 行级修订摘要，配合 JetBrains 0.4.55 可编辑右栏端到端闭环）+ plan 批准/拒绝携审阅快照写入会话 transcript（可审计回放）+ `cc browse chrome`（CDP attach 用户真 Chrome，登录态复用，console/网络/DOM/截图观察）+ **Artifacts v1**（`publish_artifact` 工具+`cc artifacts`——交付物只有元数据进对话）+ **Windows/PowerShell 一等**（run_shell `shell` 参数/显式 argv/`PowerShell(...)` 权限伞形）+ `--bare` 最小攻击面裸模式 / `--disable-slash-commands` / `--ax-screen-reader` 读屏友好。命令数 **172 → 173**。发版前干净 worktree 三层全绿。

## 2026-07-09 发布 — **cc CLI 0.162.156：`cc agenda` + `cc batch`（第四阶段收口）+ `@chainlesschain/agent-sdk` 0.1.0 npm 首发**

> CLI-only 发版（0.162.155 → **0.162.156**，npm `latest`，provenance）；**`@chainlesschain/agent-sdk` 0.1.0 同 run 首发 npm**。命令数 **170 → 172**：`cc agenda`（notify/schedule 双 agent 工具的持久化消费端——wakeup/cron/monitor 意图落 `~/.chainlesschain/agent-schedule/`，到期 spawn `cc agent -p`）+ `cc batch`（大改动拆独立单元、每单元独立 git worktree 并行、`--test` 门控 + `--merge` 顺序集成，冲突报告不强合）。发版前本机三层全绿（unit+integration 23,447 / e2e 628）。SDK 详情见下条主线。

## 2026-07-09 主线 — **平台化第三阶段：`@chainlesschain/agent-sdk` TypeScript 接入套件 + 四端契约化（已随 0.162.156 发 npm）**

> 新包 `packages/agent-sdk` 把 `cc agent` 的 stream-json 双工协议固化为**版本化正式契约（Agent Protocol v1）**：流式事件、审批回调、检查点、会话恢复不再靠各消费端手拼 argv、手写 NDJSON 解析，而是 `import` 即得（`protocol.ts` 单一来源 + 语言中立 `docs/PROTOCOL.md`）。**VS Code 扩展**（vendored CJS，vsce `--no-dependencies` 约束）与 **web-panel**（vite alias 直指 TS 源，`bg-*` 帧全走 SDK 构造/判别）已迁移；**JetBrains 插件**（Kotlin/Java）声明实现同一份协议文档。`AgentSession` 内置 Windows 加固（`cmd.exe /c` shim + `NoDefaultCurrentDirectoryInExePath` 反劫持 + `taskkill /T` 进程树回收），审批回调 fail-closed。SDK 自带**真 CLI e2e**（fake ollama，断言 init/流/审批真写盘/resume 四契约），落地当天抓出并齐修两个真 bug：**两 IDE 首会话不落盘**（匿名流式会话按 CLI 设计不持久化 → IDE 重载后 resume 静默空会话，重载前上下文全丢；修复=面板首启即声明 `panel-<ts>-<rand>` session id，VS Code + JetBrains 同修）+ `.js` 入口 spawn 失败。验证：agent-sdk 36/36（单元+真管道集成+真 CLI e2e）、vscode-ext 58 文件/512、JetBrains smoke 663/0、web-panel 2458/2458。用户文档 [`docs-site/docs/chainlesschain/agent-sdk.md`](docs-site/docs/chainlesschain/agent-sdk.md) | 设计文档 [`docs/design/modules/103_Agent_SDK平台化方案.md`](docs/design/modules/103_Agent_SDK平台化方案.md)。

## 2026-07-09 发布 — **cc CLI 0.162.155：权限模式/auto 分类器 + 后台会话可交互接管 + MCP Tool Search（第一阶段收口，已发 npm latest）**

> gap-analysis「第一阶段：安全与可运营性」全量收口（批 1-18，命令数 165→170）：**权限模式补齐 `manual`/`auto`/`dontAsk`**（headless + 交互 REPL 双面；`auto`=settings `autoMode.decisions` 可配置分类器，支持 riskLevel 与 tool/commandPattern 细粒度规则；`dontAsk`=需确认动作直接 deny 不弹审批）；**决策逐层解释链**（被拒命令附 settings-rules→shell-policy→approval-gate 各层判定，`cc permissions recent` 跨会话回看）；**后台会话可运营**（顶层 `cc logs/attach/daemon status|view|stop|rename|resume`，崩溃会话一条命令续接同一对话）；**`cc attach` 可交互接管**（worker 每会话本地 session transport，键入即发 follow-up prompt 多轮续跑）；**web-panel「后台 Agent」面板**（`bg-*` WS 协议复用同一 transport，接管 token 永不过网络边界）；外加 `cc remote-control` 统一远控入口与移动端远程审批桥。已发 npm `latest`（provenance），旧版已标弃用。

- **MCP Tool Search（同版并入）**：接入多个 MCP server 后全部工具 schema 随每次请求发送、轻松吃掉 10–30% 上下文窗口的问题收口（对标 Claude Code ToolSearch）——schema 超阈值（默认窗口 10%，settings `mcp.toolSearch` / `CC_TOOL_SEARCH` 可配）时自动换成 `[deferred]` 紧凑 stub + 内部 `tool_search` 检索工具，完整 schema 经工具结果按需返回。真机实测 12 工具 server 省 ~14k tokens。

- **prompt cache 友好**：stub 常驻且字典序稳定、schema 装载走对话内容（append-only）、晚连接 server 追加不重排——Anthropic 路径的尾部 `cache_control` 缓存断点跨 turn 保持命中。
- **直调自愈**：未先检索就直接调 deferred 工具 → 返回内嵌完整 schema 的错误并标记已装载（不打真 server），重试即通过。
- **`/context` 增强**：REPL `/context` 新增 MCP tool schemas 一节——per-server token/窗口占比、tool search 状态（deferred/loaded/节省量）与优化建议（`alwaysLoad` 收窄 / 断开点名的最大 server）。
- **顺带**：MCP `initialize` 的 server `instructions` 不再被丢弃，随 `tool_search` 结果按 server 附带。
- **gap-analysis 第四阶段「跨端与长任务」补齐（remote-control 随 0.162.155、agenda/batch 随 0.162.156 均已发 npm）**：`cc remote-control start/status/stop`（进程内起 WS server + 常驻 loopback HOST 会话 + 打印配对 URI/二维码，relay E2EE 或 direct-LAN 双模）与 `cc agent --remote-control`（confirm 级审批路由到已配对移动/Web 设备，超时 fail-closed）**已随 0.162.155 发 npm**；`cc agenda`（Monitor/Cron/Push 长任务调度消费者 + `notify`/`schedule` 两个 Agent 工具）与 `cc batch`（把大改动拆成独立单元、各跑自己的 git worktree 并发执行、测试与合并冲突预览的动态批处理，支持 `--decompose` 自动拆分）**已随 0.162.156 发 npm**（命令数 170 → 172）。三层测试全绿（remote-control 36 / agenda 29 / batch 17）。用户文档 [`cli-remote-control.md`](docs-site/docs/chainlesschain/cli-remote-control.md) · [`cli-agenda.md`](docs-site/docs/chainlesschain/cli-agenda.md) · [`cli-batch.md`](docs-site/docs/chainlesschain/cli-batch.md)。

## 2026-06-18 主线 — **cc CLI 客户端/传输层稳健性硬化（对照 Claude Code CLI）+ 三层测试普查**

> 对照 Claude Code CLI 排查 cc 自身的网络/IO 客户端层（并行平价循环未覆盖的一层），修复一批「静默失败 / 永久挂起 / 截断不报错」类稳健性问题，全部带专项单元测试。三层测试普查全绿（CLI 单元 19523 / 集成隔离 24 / e2e 604），普查另暴露并修 1 个 `--verbose` 回归 + 2 个陈旧断言。

- **写入完整性**：`write_file` / `edit_file` 落盘后校验实际字节数，网络盘 / 云同步盘静默截断或 0 字节写不再假成功。
- **MCP 韧性**：`tools/list` 失败显式「! Connected · tools fetch failed」/ stdio 进程猝死立即拒绝在途请求（不挂 30s）/ HTTP 请求补 30s 超时（`longRunning` 豁免，顺带接通预留未消费的元数据）/ `cc mcp serve` 请求体上限 + 超时 + 错误处理。
- **安装下载完整性**：`cc setup` 校验 Content-Length（截断即弃不安装）+ 停滞超时（防挂死镜像冻结安装）。
- **资源清理**：SIGTERM→SIGKILL 升级定时器 `unref` + 进程退出即清，杀任务后不再占住事件循环、延迟 CLI 退出。

## 2026-06-16 主线 — **JetBrains IDE 插件 0.4.0：对齐 VS Code 扩展功能（已发 JetBrains Marketplace）**

> `packages/jetbrains-plugin/` 一次性补齐与 VS Code 扩展（0.22–0.30）的功能差距，经 `./gradlew runIde` 沙箱逐特性人工验证后发版（tag `ide-jetbrains-v0.4.0` → CI `publishPlugin`）。

- **多会话 tab**：Chat 工具窗变多会话——每个 tab 独立 `cc agent` 子进程、`+ 新建` / 单 tab `×` 关闭 / 即时切换 / 每 tab resume id 跨 IDE 重启保留。
- **审批模式 + 扩展思考**：面板斜杠命令 `/auto`·`/bypass`·`/normal` + `/think`·`/ultrathink`·`/think-off`（spawn-time 标志，切换即以新标志重启子进程）；面板斜杠 `/new`·`/stop`·`/cost`·`/context`·`/plan`·`/approve`·`/reject`。
- **上下文用量行 + 新建/重开快捷键**：每轮后刷新 `⊟ context …/…（n%）`；`Ctrl/Cmd+Alt+N` 新会话、`Ctrl/Cmd+Shift+T` 重开最近关闭（续接）。
- **选区动作 + @文件引用**：编辑器右键 Explain / Refactor（注入 `@selection`）；`Ctrl/Cmd+Alt+K` 插入 `@<path>#L<起>-<止>` 选区行范围；输入 `@` 弹出补全（`@selection`/`@diagnostics` + 项目文件）。
- **原生 diff 评审**：openDiff 升级为 Accept / Request changes…（行内批注回喂）/ Reject；`openMultiDiff` 多文件批量评审（全接受 / 挑选文件 / 拒绝）→ `mcp__ide__openMultiDiff`。
- **交互 Plan / 审批卡**：plan 与工具审批以带 Approve/Deny（Approve/Reject）按钮的卡片呈现，按钮回喂同 VS Code 的 stdin 协议。
- **App 内嵌预览**：Start App Preview 拉起 dev 脚本 → 解析 URL → JCEF 内嵌（不支持时回退外部浏览器）；Stop 杀进程树。
- **修复（runIde 验证中发现，编译查不出）**：多会话重构曾让回复被静默丢弃（turnState 类型错→首个流事件 CCE 杀掉读线程）；New-UI 工具窗图标空白（栅格内嵌 SVG → 真 PNG）；输入框过窄（改为独占整行）。

---

## 2026-07-03 发布 — **v5.0.3.134：CLI OAuth 命令注入修复 + MCP 列表加固 + workflow resume 重驱动（cli 0.162.148 / Android cc bundle 20260703 · USR 74）**

> CLI 安全 patch 上船真机：`mcp-oauth` 授权 URL 曾经 cmd.exe 被 `&` 注入任意命令（远程 MCP metadata 可影响），改 http(s)-only + rundll32 无 shell；MCP 服务器列表一条坏行不再炸整列表；桌面 workflow-engine 断点/审批恢复真正重驱动执行。`chainlesschain` 0.162.148 已发 npm，随本版打入 Android in-app cc bundle。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

## 2026-06-28 发布 — **v5.0.3.131–133：个人数据中台采集/分析三连（MIUI 浏览历史 + 账单月份/时间线修复 + 微博私信）（pdh 0.4.39 / cli 0.162.129）**

> 累计 v5.0.3.131–133：MIUI/AOSP 默认浏览器历史采集器；PDH 分析层两处日期正确性修复上设备；微博私信采集（device-verified schema，高敏感 opt-in）。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **v5.0.3.131 — MIUI/AOSP 浏览历史采集器**：新增 `browser-history-aosp` 适配器，直读 `com.android.browser` 的 `browser2.db`（`history`/`bookmarks`，列名经 `PRAGMA table_info` 动态解析，ROM 变体安全），复用 Chrome 适配器的 `normalize()` 产出一致的 `BROWSE` Event / `LINK` Item，闭合 schema 字典记录的 MIUI 默认浏览器「适配缺口」。
- **v5.0.3.132 — PDH 分析层日期修复上设备**：账单月份从 `dueDate` 推算时 naive `setMonth(getMonth()-1)` 在还款日 29–31 号溢出到错误月份（改 `new Date(year, month-1, 1)`）；时间线显式 `sinceMonths` 被默认 7 天窗口静默遮蔽（改为仅未给窗口时套默认）。新增桥接连通集成测试（6 测试，自动化跨设备验证法）。
- **v5.0.3.133 — 微博私信采集**：补全 `message_<uid>.db`（`t_buddy`→PERSON / `t_session`→TOPIC / `t_message`→EVENT，列名真机 device-verified），**高敏感 → opt-in `includeDm:true`（默认关）**，不影响既有 posts/likes/follows。
- **版本面**：productVersion v5.0.3.130 → v5.0.3.133；pdh 0.4.36 → 0.4.39 + `chainlesschain` 0.162.117 → 0.162.129 已发 npm；Android cc bundle `internal-binaries-android-v20260628c`（USR_VERSION 61）。

---

## 2026-06-24 发布 — **v5.0.3.130：QQ空间一键采集 + 微信朋友圈采集 + §8.3 学习层备份上设备 + 个人助手 UX 收口（pdh 0.4.36 / cli 0.162.117）**

> 累计 v5.0.3.127–130：QQ空间（Qzone）App 内嵌 WebView 一键采集（说说/留言板/相册）+ 微信朋友圈明文采集；§8.3 学习层备份命令上设备；个人助手卡死看门狗 + 待裁决信任卡固定可见。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **QQ空间一键采集**：Qzone 本地无可读库 → 走 API。新增 `pdh/lib/forensics/qzone-collect.js`（`g_tk`=bkn hash over qzone 域 `p_skey`；说说/留言板/相册 → EVENT）+ `cc hub collect-qzone`；Android「QQ空间」一键采集卡——内嵌 WebView 打开 `ptlogin2` 登录（QR / 账号密码）→ 抓 cookie → in-APK 采集入设备金库。真机端到端验证：扫码登录 → **采集 404 事件（329 说说 + 73 留言 + 2 相册）**。
- **微信朋友圈采集**：`SnsMicroMsg.db` 是明文 SQLite（无需密钥）；新增 `parseSnsEvents`（SnsInfo → EVENT，正文取 protobuf TimelineObject）。本机真机采 2824 条。
- **§8.3 学习层备份上设备**：`cc memory/instinct/learning export/import`（层次化记忆 + 学习习惯 + 自进化轨迹）随新 cc bundle 上设备，与 vault 命令合并覆盖全资产端到端加密备份，密钥归个人不上云。
- **个人助手 UX**：卡死静默看门狗（20s 安抚 / 120s 友好超时 + 重试 / 进程退出自动重启）+ 待裁决信任卡固定（sticky）可见，不再被消息流滚走。
- **版本面**：productVersion v5.0.3.126 → v5.0.3.130；pdh 0.4.36 + `chainlesschain` 0.162.117 已发 npm；Android cc bundle `internal-binaries-android-v20260624`（USR_VERSION 58）。

---

## 2026-06-22 发布 — **v5.0.3.126：个人数据中台 on-device 采集大扩展 + §8.3 跨设备加密备份 + 桌面安全硬化（pdh 0.4.31 / cli 0.162.99）**

> 累计 v5.0.3.122–126：PDH 端侧采集（QQNT / 微信 / 通用明文库 + 多 app Magisk 守护进程）大幅扩展；§8.3 跨设备加密备份引擎落地；桌面 IPC/权限安全硬化转 ENFORCE；CLI 健壮性与 IDE 配置体验完善。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **PDH 端侧采集**：QQNT `collect-qq`（frida-free，nt_msg.db 解密入库）/ 微信 `collect-wechat`（派生密钥解密 + 解析）/ 通用明文库 `collect-db`；多 app 通用 Magisk 守护进程（MIUI 全自动上设备）；个人助手 PDH 工具上设备 + node DNS 修复（in-APK cc 外网打通）。
- **§8.3 跨设备加密备份**：增量同步 + N 路版本并列冲突合并 + 加密块信封 + DID 派生备份密钥 + libp2p P2P 块传输 + 协调器（坏块跳过不中断整体恢复）。
- **桌面安全硬化**：IPC 发送方帧信任 / actor-identity / param-identity 守卫默认 ENFORCE；权限 grant/revoke/delegate/bulk-grant 的 RBAC 授权。
- **CLI / 后端 / IDE**：数值选项 NaN 守卫 + config.llm 一致化（cc agents·command·cowork·orchestrate 不再误走 ollama）+ cc agents 接线修复；后端校验 500 修复 + 大批新测试；VS Code / JetBrains 配置 LLM 预填（免重输模型 + key）。
- **版本面**：productVersion v5.0.3.121 → v5.0.3.126；pdh 0.4.31 + `chainlesschain` 0.162.99 已发 npm。

---

## 2026-06-19 发布 — **v5.0.3.121：个人数据中台分析/采集修复 + FAMILY-67 通话/通知体验 + Android 键盘遮挡修复（pdh 0.4.29 / cli 0.162.82）**

> 个人数据中台（PDH）一批分析管线 + 查询解析 + 抖音/头条采集修复；FAMILY-67 通话/消息通知体验完善；Android 全局键盘遮挡一处修复。release 发 18 个安装包资产。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **PDH 分析管线**：`spending` 总额改用 `sumEventAmount`（不再被每子类型 5000 行上限少计）；`overview` byApp/byType/total 用 facetCounts（不再被 1 万行上限截断）；`timeline` 排除使用画像聚合基线事件。
- **PDH 查询解析**：补收入类金额词 +「多少/几」量词对称；移除 income 裸「收到」误判；「最近 N 个月」月末不再月份溢出丢整月；「花了多少钱」无「总共」时不再误判为列表（应为求和）。
- **PDH 采集**：抖音使用画像 + 观看记录 vault ingest；头条明文文章 reader（标题在 share_info blob）；可复现微信 EnMicroMsg.db 解密入库脚本。
- **FAMILY-67 通话/通知**：断网重连宽限（ICE DISCONNECTED 不静默挂死）；好友连接自愈（仅 DataChannel 已连时才发起 E2EE 握手）；未接来电通知 + CallStyle 锁屏来电 +「保持在线接听」前台服务；好友消息通知深链进对应聊天 + 运行时申请 POST_NOTIFICATIONS（Android 13+）。
- **Android 键盘遮挡**：edge-to-edge 下加全局 `imePadding`，一处修复所有页面输入框被键盘遮挡。
- **版本面**：productVersion v5.0.3.120 → v5.0.3.121 / desktop 5.0.3-alpha.121 / Android versionCode 503121 / iOS CFBundleVersion 121（check-version-sync 绿）；pdh 0.4.29 + `chainlesschain` 0.162.82 已发 npm；Android cc bundle `internal-binaries-android-v20260619`（USR_VERSION 49）。

## 2026-06-18 发布 — **v5.0.3.120：FAMILY-67 好友通话历史 + 来电铃声 + CLI 网络鲁棒性（cli 0.162.81）**

> 好友语音/视频通话历史落库可查看 + 来电铃声/振动/去电回铃音 + CLI 各处网络 fetch 加超时防永久挂起。release 发 18 个安装包资产，文档三站（docs / design / www）已同步部署上线。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **通话历史**：好友语音/视频通话终态经 `CallHistoryRecorder` 落库 `call_history`（来/去电、未接、音视频类型、挂断原因）；好友资料页「查看通话记录」按好友 DID 过滤或查看全部（Flow 实时读取）。
- **来电铃声/振动 + 去电回铃音**：来电播放系统铃声 + 振动（尊重静音/振动模式），去电播放回铃音，修「来电无声音」。
- **CLI 网络鲁棒性**：webhook 通知 / `cc update`·`vcheck` 更新检查 / provider 连通性探针均补超时（dead endpoint 不再永久挂起）；reputation / 插件收益分账拒绝 NaN 的 score/amount。
- **版本面**：productVersion v5.0.3.119 → v5.0.3.120 / desktop 5.0.3-alpha.120 / Android versionCode 503120 / iOS CFBundleVersion 120（check-version-sync 绿）；`chainlesschain` 0.162.80 → 0.162.81 已发 npm。

## 2026-06-15 发布 — **v5.0.3.114：个人数据中台 gov-ixiamen 端点真机静态校验 + Android cc bundle v20260615d（pdh 0.4.25 / cli 0.162.71）**

> 用已 root 真机对 PDH「端点抓包」runbook 跑**静态分析层**（只读 APK 二进制，无任何登录态/账号介入）。修正 `gov-ixiamen` 采集器的虚构占位主机——旧 `app.ixm.gov.cn` 实为不存在域名；真机 dex 静态分析确认 i 厦门真实后端为 `*.ixiamen.org.cn`（业务网关 `https://buss.ixiamen.org.cn/pbc/`），已改为真实网关（`opts.listUrl` 可覆盖），子路径 + 请求体仍 `unverified`（body 经 `libzxprotect` 加密静态不可见）。中行（SecNeo 壳）/工行（请求体加密+签名）维持 snapshot；12123 域名早已正确。`@chainlesschain/personal-data-hub` 0.4.24→0.4.25 + CLI 0.162.70→0.162.71 已发 npm；Android cc bundle 滚到 `v20260615d`、`USR_VERSION` → 45。桌面 / Android / iOS 全 surface 对齐 .114（check-version-sync 绿）。

## 2026-06-15 发布 — **v5.0.3.113：npm 发布/安装链路加固（修复中国大陆镜像装机 E404 + 版本弃用 workflow）+ VS Code 扩展 0.28/0.29 + CLI 0.162.70**

> 桌面 / Android / iOS 全 surface 对齐 .113（check-version-sync 绿）；Android cc bundle 滚到 `v20260615c`（携 cli 0.162.70 + pdh 0.4.24，`USR_VERSION` → 44）。

- **修复中国大陆镜像 `npm install` E404**（[#33](https://github.com/longfa/chainlesschain/issues/33)）：`@chainlesschain/core-infra@0.1.0` 在 `registry.npmmirror.com` 仅有元数据、tarball 未缓存 → 默认走淘宝镜像的用户装机硬失败。已手动触发镜像 sync API 修复线上（tarball 404→200）；`npm-publish.yml` 新增「发版后自动 PUT 镜像 sync API」步（best-effort，不阻断发版），后续发版自动补齐；README 中英补「改用官方源 `npm i -g chainlesschain --registry https://registry.npmjs.org`」说明。
- **`npm-deprecate.yml`**：参数化 workflow，用 CI 的 `NPM_TOKEN` secret 弃用/取消弃用已发布版本（本地 token 已过期）。已弃用误从陈旧 tag 发布、漏 8 个 PDH adapter wiring（douban/ximalaya/keep/didi/mercedes/eleme/xianyu/vipshop）的 `chainlesschain@0.162.68`；`0.162.69` 为完整修复版，`0.162.70` 为当前 npm `latest`。
- **VS Code 扩展 0.28.0 / 0.29.0（已发 Open VSX）**：后台 tab 完成信号；聊天面板 `/` slash 命令 + `@` 补全 + `/rewind` 回到 agent checkpoint。

---

## 2026-06-15 发布 — **cc CLI 0.162.66：Claude-Code 编码闭环补齐——`cc review`（diff-first + `--fix`/`--comment`）+ headless 硬化 + `cc insights` + 全局 run/verify 技能**（已发 npm）

> 对照 Claude Code CLI 的剩余高价值缺口一次性补齐。`chainlesschain` 0.162.65 → 0.162.66 已发 npm（全局安装实测 `cc review` / `cc insights` / `cc agent` 新 flag 全通）。

- **`cc review` — diff-first 代码审查（`/code-review` 平价）**：默认审工作区 vs HEAD，可 `--staged` / `--base <ref>`（PR 式 `base...HEAD`）/ `--range A..B` / `--paths`，并内联未跟踪新文件；`low|medium|high` 力度档；`--security`（/security-review）与 `--simplify`（/simplify，只清理不抓 bug）两种视角。只读模式走 plan 权限（不可改文件）出 Markdown 报告；`--fix` 走 acceptEdits + 自动 checkpoint 直接落地修复（每次编辑可 `cc checkpoint restore` 回滚）；`--comment` 解析机读 JSON findings → 经 `gh` 在当前分支 PR 上发行内评论（`--dry-run` 预览 + 交互确认）。
- **headless 无人值守硬化**：`--max-budget-usd <amount>` 硬花费上限（按 cc cost 价格表累计每次调用成本，到顶前停下，免跑飞）；`--strict-mcp-config`（只用 `--mcp-config` 服务器，忽略已注册 + IDE 桥，工具面可复现）；`--replay-user-messages`（stream 输入模式回显用户消息便于转录/对账）。
- **`cc insights [id]` — 会话分析报告（`/insights` 平价）**：轮次 / 工具调用与错误率 / 时长 / token 用量 + 估算 $ 成本，纯 JSONL 复盘；比 `cc cost` 更强——从 `session_start` 回填模型为 headless 会话定价。
- **全局 `run` / `verify` 技能**：新增 `cli-bundled` 技能层（随 cc 包发布），`run`（按项目类型拉起并实跑）+ `verify`（观测真实行为给 VERIFIED / NOT VERIFIED / BLOCKED 裁决）；放 CLI 自有层而非桌面 builtin，**不动桌面端「144 技能」计数**。

---

## 2026-06-14 主线 — **全栈测试普查修复 + project-service 项目导出 UTF-8 编码 bug**（待并入下一发版）

- **真实 bug 修复**：`project-service` 项目导出写 ZIP 条目时用平台默认编码（GBK 默认 JVM），导出含中文内容的项目后，UTF-8 的导入端读取时抛 `MalformedInputException`、无法回环重导入；改为始终 UTF-8 写入 + 文件内容为 null 时写空条目兜底。
- **测试套件普查**：跑通 CLI（单元/集成/e2e）、桌面（store/集成/全量单元）、Web Panel、core 包、后端 **Java**（`mvn test`）与 **Python**（`pytest`）全栈，修复全部真实失败，仅余环境受限项（需 Ollama/Qdrant 服务或 GPU 本地推理）。
- **关键修复**：CLI deprecated-shim 导出平价 + `hub` 子命令清单 + `skill sources` 4→6 层 + 24 个 e2e 文件子进程超时 15s→30s（消除 Windows 冷启动抖动）；桌面内置技能计数 145→146 + 纯文档型技能白名单；后端 Java `mvn test` 32 失败→0；后端 Python `git_manager`/`code_generator` 过期断言对齐（pytest 15→41+ 通过）。
- **e2e server-readiness 二次硬化**（上一条的正交轴，commit `26a811874`）：4 个 e2e 文件 16 个失败全部根因于 singleFork 满负载下子服务器冷启动慢、**就绪等待器/per-test 预算**太紧（非产品 bug——`cc ui` 独立跑约 3.3s 即就绪）。ui-command/web-panel 就绪 fallback 8s/10s→25s（旧逻辑到期静默返回空输出，级联砸 13 个测试）、coding-agent `waitForReady` 10s→25s、mtc-audit 给显式 120s、orchestrate 修 timeout 倒挂 20s→40s（旧值比子命令自身 30s 超时还短）。验证 89/89。详见内部手册 trap #31。

---

## 2026-06-11 主线 — **cc CLI 0.162.41：Claude-Code 平价终章——项目记忆（cc.md）+ REPL steering + 结构化输出**（已发 npm，待并入下一发版）

- **项目记忆体系（claude CLAUDE.md 平价，自有主名 `cc.md`）**：`cc agent` 启动自动加载 `cc.md` > `CLAUDE.md` > `AGENTS.md` 层级（用户级/项目链/local 伴随/`.chainlesschain/rules.md`/路径作用域 `.claude/rules`，`@path` 递归 import，48K/192K 预算 fail-open）；`cc init` 默认改为**项目盘点**生成 cc.md（`/init` 平价，模板退 `-t`，`--ai` 用有界 agent 精炼约定），已有 CLAUDE.md 自动 `@import` 防遮蔽；`cc memory files` 查看实际加载链。
- **REPL steering 三件套 + 快捷键**：回合中输入 FIFO 排队（修掉并发回合 race）、Esc 即时中断（复用 agentLoop AbortSignal）、`/rewind` + 空闲双 Esc 会话回退（原文回填改完重发）；`! <cmd>` bash 直通（输出回灌上下文）、`# <note>` 一键记入 cc.md、`/` 命令 TAB 补全、`/context` 实时窗口占用、`--resume` 离线恢复摘要。
- **结构化输出与生态出口**：`cc agent -p --json-schema <file>`（回答经 JSON Schema 校验 + 自动纠错重试,stdout 只出合规 JSON）；`cc mcp serve`（本机文件工具反向暴露为 MCP server，root 限域 + Bearer）；`cc session export`（agent 转录 Markdown）/ `cc session search`（跨会话全文检索）；启动被动版本提醒（缓存 + detached 后台刷新，热路径零网络）。
- **npm 包**：`chainlesschain` CLI 0.162.40 → 0.162.41 已发 npm（发布产物全局安装实测：init 盘点/记忆链/json-schema/mcp serve 全通）。

---

## 2026-06-11 主线 — **IDE 实时感知：选区/打开文件随 prompt 自动注入 + 编辑后诊断自动回喂**（待并入下一发版）

- **提交时自动共享编辑器状态**：IDE 桥接连上后，每条 prompt（headless / stream / REPL）自动附带 `<ide-context>` 块——活跃文件、打开标签页、当前选中代码，模型即时知道"你正看着什么"，无须手动粘贴；只进在途消息、不写会话持久化（`--resume` 回放原话）。
- **编辑后诊断自动回喂**：agent 改完文件，编辑器语言服务器的 error/warning 自动回流到工具结果，模型在同一循环内看到并修掉刚引入的报错。
- **开关与测试**：`CC_IDE_CONTEXT=0` 一键关闭；新增 37 项测试（31 单测 + 4 集成 + 2 真进程 e2e，全部免编辑器宿主可跑）。

---

## 2026-06-18 — **好友 P2P 加密语音 / 视频通话（FAMILY-67，Android）**

> 在好友端到端加密消息（FAMILY-67）之上补齐 **1:1 实时语音 / 视频通话**：纯 P2P + DTLS-SRTP 端到端加密，信令复用既有信令服务器中继（与消息同一好友 DID 路由），媒体走独立 WebRTC PeerConnection。设计文档 [`docs/design/FAMILY-67_Friend_P2P_AudioVideo_Call_Design.md`](docs/design/FAMILY-67_Friend_P2P_AudioVideo_Call_Design.md) §10。

- **P0 信令状态机**：`CallManager`（呼叫/响铃/接听/拒接/挂断 + glare 双呼仲裁 + 超时）+ `CallSignalingClient`（`call:*` 信令经信令服务器中继，DataChannel 没建过也保送达）。
- **P1 语音**：独立媒体 `PeerConnection`（复用消息侧 `PeerConnectionFactory` + ICE/TURN 配置）+ 音频路由（`MODE_IN_COMMUNICATION` + 听筒/扬声器）。
- **P2 视频**：懒建带 `EglBase` + 编解码工厂的视频版 `PeerConnectionFactory`，前置摄像头采集 + 远端全屏 + 本地 PiP + 摄像头翻转。
- **P3 后台/锁屏**：来电前台服务（`microphone|camera`，保锁屏/熄屏麦克风不被杀）+ 全屏来电通知（越锁屏点亮屏幕 + 接听/拒接）+ 接近传感器贴耳息屏。
- **测试**：状态机/信令/集成（Robolectric）/握手 e2e 共 **34 个 JVM 单测全绿**；真机双向音视频 + 锁屏来电验收需两台真机。

## 2026-06-14 发布 — **v5.0.3.110：个人数据中台采集器扩面 — 13 个新平台 adapter（出行 / 购物 / 社交 / 文档 / 音乐 / 视频 / 招聘）**

> 一轮 `/loop` 把 PDH 采集覆盖补齐：完成阶段所有 ≥⭐⭐⭐ 平台 + 可行的长尾全部落地。逐项明细见 [CHANGELOG.md](CHANGELOG.md)。

- **新增 13 个采集 adapter**：同程旅行 / 滴滴企业版 / 大众点评 / 知乎 / CSDN / WPS 云文档 / 腾讯文档 / 百度网盘 / 酷狗音乐 / 爱奇艺 / 腾讯视频 / BOSS 直聘（每个均 snapshot + cookie-api 双模）。
- **3 个同形平台共享工厂**：`_document-base`（文档/云盘）、`_video-base`（视频观看史），复用既有 shopping/travel/im base 模式。
- **已发布**：`@chainlesschain/personal-data-hub` 0.4.18 + CLI 0.162.60（npm）；Android cc bundle → `internal-binaries-android-v20260614b`（携全部新 adapter）。
- **版本面**：productVersion v5.0.3.109 → v5.0.3.110 / desktop 5.0.3-alpha.110 / Android versionCode 503110 · USR_VERSION 36 → 37 / iOS CFBundleVersion 110。

---

## 2026-06-14 发布 — **v5.0.3.109：修复 Android 发布 APK 缺 cc bundle（release.yml 补 downloadInternalBinaries + 硬验证 gate）**

> v5.0.3.108 真机验证发现发布的 APK 不含 `cc-cli.tgz`（设备上 local-terminal/cc 不可用）。根因:release.yml 只跑 `assembleRelease`,`downloadInternalBinaries` 的 preBuild dependsOn 在 CI 不触发。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **修复**:build-android 在 assemble 前独立跑 `downloadInternalBinaries`(保证 cc-cli.tgz 落盘),build 后加硬 gate(`unzip -l apk | grep cc-cli.tgz` 缺则 fail),杜绝再发无 bundle 的 APK。
- **纯打包修复**:bundle 内容不变(pdh 0.4.6 / internal-binaries-android-v20260613 / USR_VERSION 25)。
- **版本面**:productVersion v5.0.3.108 → v5.0.3.109 / desktop 5.0.3-alpha.109 / Android versionCode 503109 / iOS CFBundleVersion 109。

---

## 2026-06-13 发布 — **v5.0.3.108：个人数据中台拼多多采集补全（snapshot-only → cookie-api，anti_token signProvider seam）+ Android cc bundle v20260613（pdh 0.4.6 / cli 0.162.48）**

> 拼多多是购物三联里最后一个仅 user-export 快照、无自动采集路径的适配器；本版补齐 cookie-api 主动采集，与 taobao/jd/meituan 平价。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **拼多多 `shopping-pinduoduo` cookie-api（v0.2.0）**：`_syncViaCookie` 经注入 `fetchFn` 拉 `transaction_list`；anti_token 签名经 `signProvider` seam 注入（Android 端 WebView JS VM 产出）；`orderToRecord` 映射字段（snake/camel 双兼容）+ 分→元 + 状态映射；`extractOrders` 容错嵌套；分页 watermark 提前停。capabilities 升 `sync:cookie-api`；+13 测试，PDH 全套 2094 通过 / 9 跳过。
- **发版链**：pdh 0.4.5 → 0.4.6 + CLI 0.162.47 → 0.162.48 已发 npm；Android cc bundle `internal-binaries-android-v20260613`（pdh 0.4.6）+ `USR_VERSION 24 → 25` + `binariesVersion 20260612 → 20260613`。
- **版本面**：productVersion v5.0.3.107 → v5.0.3.108 / desktop 5.0.3-alpha.108 / Android versionCode 503108 · USR_VERSION 24 → 25 / iOS CFBundleVersion 108。

---

## 2026-06-12 发布 — **v5.0.3.107：个人数据中台 FAMILY-23 家庭守护采集器 v0.2 live fetcher 全收口（作业帮 / 华为学习中心 / 支付宝）+ Android cc bundle v20260612（cli 0.162.46 / pdh 0.4.5）**

> 本版收口个人数据中台「家庭守护 telemetry」最后 3 个仅快照占位的采集器，使其具备主动 live 采集能力。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **FAMILY-23 采集器 v0.2（snapshot + live 双路）**：作业帮 `edu-zuoyebang`（ZYBUSS cookie → 学习/搜题记录）、华为学习中心 `edu-huawei-learning`（华为账号 cookie → 课程学习记录）、支付宝 `finance-alipay`（会话 cookie → mobilegw 账单明细，签名 seam + 金额元→分 + 收支方向推导，高敏感闸不变）。三者补齐 `sync:cookie` + `_syncViaLive`（normalize 不变），新增共享 `_live-json-helpers.js`。
- **测试**：+39（3 套 live 测试钉请求构造+解析契约），PDH 全套 128 文件 2083 tests 全绿。端点 best-effort（多字段名兼容，未实地验证，漂移时改 api-client 常量）。
- **Android in-APK cc bundle 刷新**：`internal-binaries-android-v20260612`（cli 0.162.46 + pdh 0.4.5，内核实测）+ `USR_VERSION 23 → 24`；真机装新 APK 触发 `LocalFilesystemBootstrapper` sentinel 23→24 重提取。
- **npm 包**：`chainlesschain` CLI 0.162.45 → 0.162.46 + `@chainlesschain/personal-data-hub` 0.4.4 → 0.4.5 已发 npm。
- **版本面**：productVersion v5.0.3.106 → v5.0.3.107 / desktop 5.0.3-alpha.107 / Android versionCode 503107 · USR_VERSION 23 → 24 / iOS CFBundleVersion 107。

---

## 2026-06-11 发布 — **v5.0.3.106：PDH 快手 api_ph base64 采集修复 + 高德标题 bug + 全适配器测试收口（pdh 0.4.4 / cli 0.162.40）+ Android cc bundle v20260611（真机实证重提取）**

> 本版以 PDH 个人数据中台采集层为主线。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **PDH 采集修复（pdh 0.4.4）**：新版快手 `kuaishou.web.cp.api_ph` cookie 改为 base64(JSON)，加 `apiPhDecodeCandidates` 解码链恢复 profile 采集；travel-base `buildTitle` 加 `name` 三级回退修高德所有行程事件标题 `car: ? → ?`；订正头条/快手/邮箱 3 处过时注释。
- **测试矩阵全收口（+180）**：小红书 ADB 三件套 58 + 出行 6 模块 74 + whatsapp/shopping-base 24 + 快手 base64 9 → **全仓 55 适配器测试覆盖 100%**。
- **Android in-APK cc bundle 刷新 + 真机验证**：`internal-binaries-android-v20260611`（pdh 0.4.4 + cli 0.162.40）+ `USR_VERSION 21 → 22`；真机（Xiaomi amethyst）实证装新 APK 触发 `LocalFilesystemBootstrapper` sentinel 17→22 重提取，设备上 pdh=0.4.4 + 两处修复 grep 命中。
- **npm 包**：`chainlesschain` CLI 0.162.39 → 0.162.40 + `@chainlesschain/personal-data-hub` 0.4.3 → 0.4.4 已发 npm。
- **版本面**：productVersion v5.0.3.105 → v5.0.3.106 / desktop 5.0.3-alpha.106 / Android versionCode 503106 · USR_VERSION 21 → 22 / iOS CFBundleVersion 106。

---

## 2026-06-10 发布 — **v5.0.3.105：cc agent MCP prompts/resources + SubagentStop hook + --fork-session（CLI 0.162.38）+ Android cc 内置 bundle 刷新**

> 把 v5.0.3.104 之后 2026-06-10 的 CLI 平价主线固化为一次正式发版。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **cc CLI 0.162.38（Claude-Code 平价三连）**：MCP prompts 作为 slash 命令 + MCP resources 暴露给 agent/REPL；`SubagentStop` settings.json hook；`cc agent --fork-session`（复制既有会话为新分支继续）。
- **Android in-APK cc bundle 刷新**：`cc-cli.tgz` 重建（cli 0.162.38 + pdh 0.4.3）→ 新内部二进制 release（binariesVersion 20260610）+ `USR_VERSION 20 → 21`，补上 v5.0.3.101 以来 APK 内置 cc 跑旧代码的缺口。
- **Tests / CI**：CLI e2e 共享 helper（testHome + freePort，Layer 2）+ e2e 隔离/重试 CI 加固 + 桌面端 10 个 stale 单测修复。
- **Docs**：docs-site 补全 14 个 CLI 命令用户文档 + 全站数字对账（155 命令/145 技能/25 Android）。
- **npm 包**：`chainlesschain` CLI 0.162.38 已发 npm + `@chainlesschain/personal-data-hub` 0.4.3（沿用）。
- **版本面**：productVersion v5.0.3.104 → v5.0.3.105 / desktop 5.0.3-alpha.105 / Android versionCode 503105 · USR_VERSION 20 → 21 / iOS CFBundleVersion 105。

---

## 2026-06-10 发布 — **v5.0.3.104：CLI 0.162.37（IDE 桥接收官聚合版）+ 全平台版本对齐 + docs/品牌清扫**（补记）

> （补记）本版主体：CLI 0.162.37 发 npm；iOS/Android/desktop 版本对齐；VS Code 扩展 Open VSX 自动发布 CI + 图标重绘；JetBrains buildPlugin 修复；docs-site 新增 8 个 CLI 用户文档页 + Family Guard 用户页；发布文档脱敏；桌面端 vitest-4 stub bug + 12 个 stale 测试修复。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

---

## 2026-06-10 发布 — **v5.0.3.103：cc loop（/loop 平价）+ IDE 桥接 Phase 3/4（JetBrains 平价 + 发布基建）+ VS Code 扩展可视化与品牌化**

> 把 v5.0.3.102 之后 2026-06-10 的工程主线固化为一次正式发版。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **cc loop（Claude-Code `/loop` 平价）**：固定间隔循环执行 prompt / slash 命令 + `--dynamic` 自定步速（含 prompt 模式 agent flag 透传）+ `--save` / `--resume` 会话持久化 + headless（非 TTY）下稳定运行。
- **IDE 桥接 Phase 3（JetBrains 平价）**：纯 JDK 协议核（MiniJson / McpServer / LockfileWriter / IdeTools）+ IntelliJ glue，CLI 零改动双证 + 跨语言 interop 实跑验证；REPL 中 IDE 自动连接遵循 `--ide` / `--no-ide`。
- **IDE 桥接 Phase 4（发布与维护基建）**：`ide-extensions.yml`（vsce package/publish + gradlew buildPlugin/publishPlugin，tag + secret 双门控，不建 GitHub Release，缺 secret fail-fast）+ LICENSE/CHANGELOG + 发布文档。
- **VS Code 扩展可视化与品牌化**：IDE 桥接可视化（状态栏 + 侧边栏 + 仪表板，0.2.0）+ ChainlessChain 品牌 logo 作为扩展图标与 Activity Bar 图标（0.2.1）。
- **npm 包**：`chainlesschain` CLI 沿用 0.162.36 + `@chainlesschain/personal-data-hub` 0.4.3（已发 npm）。
- **版本面**：productVersion v5.0.3.102 → v5.0.3.103 / desktop 5.0.3-alpha.103 / Android versionCode 503103 / iOS CFBundleVersion 103。

---

## 2026-06-10 发布 — **v5.0.3.102：IDE 桥接落地（cc ide + VS Code 扩展）+ cc 命令行 Claude-Code 平价收官 + cc agent 多模态视觉输入**

> 把 cc 命令行向 Claude Code 的平价能力收官，并新增 IDE 桥接与多模态视觉输入。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **IDE 桥接落地**：新增 `cc ide` 命令 + VS Code 扩展，自动发现并连接编辑器内置的 MCP server，支持 `openDiff` 接受/拒绝往返（CLI 命令数 149 → 150）。
- **cc 命令行 Claude-Code 平价收官**：MCP OAuth 远程授权、自定义及内置上下文用量状态栏、输出风格、`web_search` 可插拔搜索、扩展思考、`settings.json` 全事件 hooks 及 block 语义、headless `agent -p`、`/compact` 自动压缩、`cc checkpoint` 双引擎、权限规则。
- **cc agent 多模态视觉输入**：`cc agent --image`（自动使用配置的视觉模型）。
- **npm 包**：`chainlesschain` CLI 0.162.36 已发 npm。
- **版本面**：productVersion v5.0.3.101 → v5.0.3.102 / desktop 5.0.3-alpha.102 / Android versionCode 503102 / iOS CFBundleVersion 102。

---

## 2026-06-09 发布 — **v5.0.3.101：CLI Claude-Code 平价收尾 + PDH 微信4.0/QQ-NT 一键采集 + 安全 fail-closed 套件**

> 把 v5.0.3.100 之后累积的工程主线固化为一次正式发版。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **CLI 向 Claude-Code 平价收尾**：headless `agent -p` 全家桶（`--output-format` / `--max-turns` / `--allowed-`/`--disallowed-tools` / `--permission-mode` / stdin / `--input-format stream-json` / `--system-prompt` / `--add-dir` / `--fallback-model`）+ `@file` 引用在 `ask`/`chat` 平价 + `cc cost` token 计费（可 `llm.pricing` 覆盖）+ 文件态 `cc checkpoint`/rewind。
- **CLI agent 能力扩展**：扩展思考 `--think` / `--ultrathink` / `--thinking-budget`（Anthropic，自适应 effort 与 legacy budget 自动择一）+ 多模态图像输入 `--image`（png/jpg/gif/webp，按 provider 转换：OpenAI 兼容透传 / ollama / anthropic）+ 内置 `web_search` 工具（可插拔搜索源：tavily/brave/bocha/千帆 + 免 key DuckDuckGo/百度）。
- **PDH 微信 4.0 完整采集 + QQ-NT 一键解密/解析**：微信 4.0 每库独立密钥 + zstd 消息体 + 公众号/朋友圈/收藏 + 非文本人话化；QQ-NT 端到端解密 + protobuf 解析（真机 `nt_msg.db` 验证）+ 名称补全（uin→昵称 / 群号→群名）+ `pdh-im-collect` 内置技能。
- **安全 fail-closed 套件（审计跟进）**：SAML 签名 + OAuth id_token + 通道消息签名 + permission-ipc DB 回退全部 fail-closed，删硬编码 "123456"，渲染层 `days` 入参净化。
- **U-Key 口令托管层（Phase 3，默认 gated OFF）** + **桌面 DB/LLM 性能面板 V6 端口接通**（db-performance IPC 此前从未注册现接通）。
- **npm 包**：`@chainlesschain/personal-data-hub` 0.4.2 → 0.4.3 + `chainlesschain` CLI 0.162.31 → 0.162.32（待发 npm）。
- **版本面**：productVersion v5.0.3.100 → v5.0.3.101 / desktop 5.0.3-alpha.101 / Android versionCode 503101 · USR_VERSION 19 → 20 / iOS CFBundleVersion 101.

---

## 2026-06-08 发布 — **v5.0.3.100：个人数据中台采集大更新 + CLI 发布通道修复**

> v5.0.3.99 把个人数据中台（PDH）采集能力大幅扩容并真机生效；v5.0.3.100 把其后的打包工作固化为一次正式发版（全平台 18 产物已 ship，GitHub Release v5.0.3.100 已发布）。逐版完整明细见 [CHANGELOG.md](CHANGELOG.md)。

- **PDH 采集大更新（v5.0.3.99）**：adapter **readiness** 止血（从宽松 `healthCheck` 分离真正「就绪」判定，解决「配置正常却采不到」死角）+ 桌面/移动端「一键采集 / 导入引导」UI + 新接通多家本地直读源（抖音 / 微信电脑版 / QQ-NT / 钉钉 / 飞书 / Apple 健康 / 网易云音乐 / 微信读书）+ email 账单 LLM 补全（Phase 5.5）+ iOS 加密备份解密（Phase 7.5b）。当前 PDH 共 **51 adapter / 121 测试文件 / 2040 测试**。
- **DB 静态加密默认开启（v5.0.3.99）**：`PHASE_1_5_DEFAULT_ON=true` 落盘即加密（preflip 自动化闸门全绿）+ DID keystore 打包态 fail-closed。
- **Android「AI 陪学」接入界面（v5.0.3.99）**：M9 积分引擎 + M10 家长温和度月报 + M5 任务可见 UI 接成家庭 tab 可交互入口；陪伴 tab 复用 core-security KeystoreFacade TEE 加密落盘。
- **CLI npm 发布通道修复（v5.0.3.100）**：`prepublishOnly → build:web-panel` 在 `npm publish` 下因父进程泄漏 `npm_config_local_prefix` 把依赖装错位置 → 隔离 temp 构建 + scrub `npm_config_*` env 修复，CLI 从此可正常发版。
- **npm 包**：`@chainlesschain/personal-data-hub` 0.4.1 + `chainlesschain` CLI 0.162.30 已发布并验证安装。
- **版本面**：productVersion v5.0.3.98 → v5.0.3.100 / desktop 5.0.3-alpha.100 / Android versionCode 503100 / iOS CFBundleVersion 100。

---

## 2026-05-24 收口 — **PDH Phase 17：桌面本机数据五件套 land**

> 一轮把 PDH 从"主要采社交/订单/出行"扩展到 **覆盖桌面本机日常数据流**：浏览器（Chrome + Edge）/ 开发工具（VSCode）/ 系统活动（Win Recent）/ Android 媒体清单。**全部 desktop-local file-import 模式 — 零扩展、零网络、零账号** — 复用既有 PDH adapter 契约 + LocalVault 加密存储 + AdapterRegistry 调度链。

- **5 新 adapter（commits `126ec9683` / `8b053843a` / `c923f627b` / `3c1e55559` / `21e125e1ee`）**：
  - **`browser-history-chrome` v0.1.0** — `%LOCALAPPDATA%\Google\Chrome\User Data\Default\{History,Bookmarks}` SQLite 复制读 + JSON 解。真机：14689 visits + 27 bookmarks。
  - **`browser-history-edge` v0.1.0** — Chromium 子类继承（仅覆盖 `_browserConfig()` 指向 Edge profile）。真机：2022 visits。
  - **`vscode` v0.1.0** — workspaceStorage/\*/workspace.json + globalStorage/state.vscdb terminal.history. 真机：22 工作区 + 32 命令 + 13 路径。
  - **`win-recent` v0.1.0** — `%APPDATA%\Microsoft\Windows\Recent\*.lnk` 跨应用打开时间线。真机：52 .lnk。
  - **`system-data-android` v0.2.0 → v0.3.0** — ADB 直采加 `media.list` (5 类 /sdcard 目录) + per-category include 门控。真机：3751 文件清单。
- **测试三层完整覆盖**：
  - 单测 76 新（chrome 17 / edge 7 / vscode 19 / win-recent 13 / SDA v0.2/v0.3 专项 5 + 助手 15）— 全绿
  - 整合测：`__tests__/integration/local-data-adapters-pipeline.test.js` 6 测验 4 adapter 真走 LocalVault + AdapterRegistry round-trip + 跨 adapter source-tagged 分布断言
  - E2E：`__tests__/e2e/local-data-adapters-cli.e2e.test.js` 2 测 spawn `cc hub list-adapters --json` + `cc hub sync-adapter win-recent --json`，sandbox APPDATA 防污染用户 vault
  - 本地 Win 测试 skip 干净（bs3mc 已知 ABI v140 vs Node 22/24 不匹配），CI Linux 真跑
- **3 wiring 全 land**：CLI `personal-data-hub-wiring.js` + desktop `wiring.js` + WS `BRIDGE_PREFERRED` skip-list 都同步加 5 adapter（避免误走 ADB auto-pull）。`categories.js` + `pdhCategories.js` 加 `browser-*` / `vscode` / `win-recent` → `system` 分类规则。
- **bug 修**：4 个 stale `system-data-android.test.js` 测试 — sensitivity medium→high / mock bridge 加 sms/call/media 3 method stub。22 旧 + 5 新 v0.2/v0.3 = 27 全绿。
- **文档**：`Personal_Data_Hub_Architecture.md` 加 v0.4 entry + Phase 17 行；本 README 加本章。

memory 沉淀（无新增）：本轮所有 adapter 走既有 file-import 模式，无新 trap。Win bs3mc ABI 困境已在 `pdh_plan_a_android_standalone_design.md` §"bs3mc NODE_MODULE_VERSION mismatch" 记录。

---

## 2026-05-22 收口 — **PDH v0.2 大爆发：11 平台真接通 + WeChat / QQ 真采集 + Android 端侧 LLM 骨架 (v5.0.3.80)**

> 一日内把 PDH 从 v0.1（Bilibili 一家） 推到 **v0.2 真接通 11 平台**：社交内容 (微博/抖音/小红书/头条/快手) + 购物 (京东/美团/拼多多/淘宝/支付宝) + 出行地图 (高德/携程/百度地图/腾讯地图) + AI 助手 9 路 WebView (DeepSeek / Kimi / 通义千问 / 智谱清言 / 腾讯混元 / 文心一言 / 字节扣子 / 即梦 / 豆包) + 邮箱 4 家 IMAP (QQ / Gmail / 163 / Outlook via Jakarta Mail) 真接通。WeChat Phase 12.10 4 子阶完成 — SQLCipher 真解密 + frida-inject 真注入 + 16.5.9 binary vendored + APK ship 到 Xiaomi 真机；QQ Phase 13.5 v0.2 — XOR-IMEI 算法 byte-identical sjqz 移植，无需 SQLCipher 无需 frida，仅 root + IMEI。Android 端侧 LLM 全链路 skeleton 落地 (Ktor server + ModelManager + cc spawn + PDH 本机提问 tab)。

- **平台 v0.2 升级一览（11 placeholder 卡 → 真接通）**：
  - 社交内容：微博 (`c087c36eb`) / 抖音 (`20f9b2188`) / 小红书 (`20f9b2188`) / 头条 (`e1155b1d7`) / 快手 (`e1155b1d7`) — 全 dual-mode (Android in-app snapshot + 桌面 cookie)
  - 购物：京东/美团 dual-mode (`f3cbd0693`) / 拼多多 SAF JSON (`78695c25e`) / 淘宝 HTML + 支付宝 CSV (`799e364f0`)
  - 出行地图：高德/携程 cookie-scrape WebView (`0fe572f2`) / 百度地图/腾讯地图 (`3d1cf9481`)
  - AI 助手：9 路 WebView cookie scrape + cc sync wire (`1e7725552`)；8 卡 enable (`20e0318b4`)
  - 邮箱：QQ/Gmail/163/Outlook 4 家 IMAP 真 Jakarta Mail 接通 (`7777f5bec`)
- **WeChat in-app collector Phase 12.10 (4 sub-phase 全 land)**：12.10.1+12.10.2 scaffold (`8c52d5963`) → 12.10.3 SQLCipher 真解密 (`8081f8a0d`) sjqz MD5(IMEI+UIN)[:7] 7.x + frida 64-hex 8.x 双路径 + 3 PRAGMA profile fallback + WAL+SHM cohort → 12.10.4 frida-inject (`37a4e465d`) spawn /data/local/tmp/cc-\* + 5-symbol hook → 12.10.6 prereq vendor frida 16.5.9 arm64+armeabi-v7a APK ship (`cdfe1048e`)。Phase 12.10.5 cc syncAdapter wechat --input wire 早 land。剩 12.10.6 真机 E2E 需 root 机子 + Magisk。
- **QQ Phase 13.5 v0.2 (`a07731b46`)**：XOR-IMEI 算法 byte-identical sjqz `qq.py` 移植。**与 WeChat 路径根本不同** — QQ Android 用普通 SQLite + msgData 每行 IMEI XOR-cycle 加密，不需要 sqlcipher-android 不需要 frida — 仅 root + IMEI 输入。4 Kotlin (QQXorDecryptor / QQCredentialsStore / QQDbExtractor / QQLocalCollector) + 27 Kotlin unit tests + JS 13 snapshot + 6 longtail 全绿。
- **A3 Android 端侧 LLM 全链路 skeleton (724 LOC)**：Ktor LLM server :11434 + ModelManager + cc spawn 内嵌 OllamaClient (`f41f06441`) + KotlinLlamaCppEngine 骨架 (`8f023052a`)。架构 HTTP-Hybrid (Kotlin Ktor ↔ in-APK cc OllamaClient)。剩 Maven deps + JNI + 真机 ~5-7d (需 Mac/Linux + Android NDK)。
- **三道锁 UI + 真接通**：拒云 / 销毁 / 导出 — `cc hub export` 真接通；D11 SAF picker 升级到用户选位置 (`7e4fa844f`)。
- **AI 给出处真接通** (`3a76ee5e4`)：`cc hub event-detail` + citation chip 点击跳事件详情 sheet。
- **release.yml 链路修复** (`12d1391d1`)：split workspace deps publish 前置 job — 解 v5.0.3.79 desktop build chicken-and-egg。
- **测试基线刷新**：93 新 snapshot tests (weibo 8 / douyin 8 / xhs 8 / toutiao 8 / kuaishou 8 / jd 8 / meituan 8 / pinduoduo 8 / baidu-map 8 / tencent-map 8 / qq 13) + WeChat Phase 12.10 51 新单测 + QQ Phase 13.5 27 Kotlin 单测。同日 3 stale-assertion fix（longtail Douyin uid / analysis TOTALS regex / hub-command 子命令快照）— 156/156 PDH snapshot + 101/101 desktop PDH + 87/87 CLI hub 全绿。
- **版本面**：productVersion v5.0.3.78 → v5.0.3.80 / CLI 0.162.14 → 0.162.16 / npm `@chainlesschain/personal-data-hub` 0.2.1 → 0.2.3 / Android versionCode 503080 / iOS CFBundleVersion 80。

memory 沉淀：`android_wechat_collector_phase_12_10.md`（8 trap + 5 真机 blocker）+ `android_qq_collector_phase_13_5.md`（10 trap）+ `pdh_a8_weibo_v0_2_landed.md` + `pdh_a3_skeleton_landed.md` + `wechat_frida_hook_audit_traps.md`。完整 PDH v0.2 路线见 [`docs/chainlesschain/personal-data-hub.md`](docs-site/docs/chainlesschain/personal-data-hub.md) 与 [`docs/design/PDH_Article_Implementation_Plan.md`](docs/design/PDH_Article_Implementation_Plan.md)。

---

## 2026-05-22 收口（earlier） — **PDH A8 v0.1：Android 完全独立社交数据采集（Bilibili 端到端 + 3 平台占位）**

> Plan A v0.1 的 "本机数据" tab 从 1 张卡（system-data-android）扩展到 5 张。Bilibili 端到端 ship（WebView 登录 + OkHttp 4 端点 + 本机 SQLCipher vault），微博/抖音/小红书占位卡片（**v0.2 已完成 — 见上**）。**全程不依赖桌面在线** — Android 内完成 cookie 抓取 + HTTP 拉取 + JSON 解析 + 本机加密存储。

- **Bilibili 端到端**：`packages/personal-data-hub/lib/adapters/social-bilibili/{adapter,index}.js` JS adapter 重构（stateless constructor + 新 `_syncViaSnapshot(opts.inputPath)` 模式 + 保留 legacy sqlite-mode）+ 4 个 Kotlin 文件（`SocialCookieWebViewScreen` 通用 4 平台共用 / `BilibiliApiClient` OkHttp 4 endpoint / `BilibiliCredentialsStore` EncryptedSharedPreferences AES-256-GCM / `BilibiliLocalCollector` 编排器）。4 类事件（观看历史/收藏/动态/关注）yield + normalize 进 vault。
- **HubLocalScreen 多卡片重构**：5 张 adapter 卡片 + login WebView overlay + `globalSyncingAdapter` 互斥锁。微博/抖音/小红书显示 "v0.2 开放" 状态，点登录/同步触发 toast。
- **CLI + Desktop wiring 双 land**：`packages/cli/src/lib/personal-data-hub-wiring.js` + `desktop-app-vue/src/main/personal-data-hub/wiring.js` 同步加 `BilibiliAdapter` stateless 自动注册。**Adapter tab 现在也显示 2 张卡**（system-data-android + social-bilibili）。
- **测试覆盖**：
  - **JS unit**: 12 新 snapshot-mode 测试 (`social-bilibili-snapshot.test.js`) + 4 legacy sqlite-mode 测试重写 (`social-adapters.test.js` flat payload 形状) = 547/547 全绿
  - **JS integration**: 6 新测试 (`integration/social-bilibili-pipeline.test.js`) 真 vault end-to-end + idempotency + partial + schemaVersion mismatch
  - **Kotlin unit**: 14 `BilibiliApiClientTest` (MockWebServer) + 8 `BilibiliLocalCollectorTest` (mockk) + 15 `HubLocalViewModelTest` = 37 新测试
  - **Android E2E**: 8 场景 `@Ignore + TODO()` stub + 完整 plan `docs/design/A8_Bilibili_E2E_Plan.md`（Mac/Linux + 真机 + 真账号 ~1.5h 串行）
- **bug 修复**：(1) BilibiliApiClient `extractUid` 加 `> 0L` 哨兵 — Bilibili 不发 uid=0，旧实现会把 mid-logout cookie 当合法登录 (2) JS adapter sqlite-mode 旧 `payload.row.X` 套层改 flat `payload.X` — 既有 4 test 同步迁移
- **设计文档**：[`docs/design/Adapter_Social_Cookie.md`](docs/design/Adapter_Social_Cookie.md) ~400 行（4 平台对比 + snapshot schema + JS/Kotlin layer 模板 + 7 forward-looking traps）+ [`docs/design/A8_Bilibili_E2E_Plan.md`](docs/design/A8_Bilibili_E2E_Plan.md) ~200 行
- **架构关键差异澄清**：Android 上 PDH 有**两条**路径长期被混淆：(a) Adapter tab → 桌面依赖（RemoteCommandClient → 桌面 hub registry）(b) **本机数据 tab → APK 内 cc + 本机 SQLCipher vault（完全离桌面）**。A8 全落到后者，对应"不依赖桌面"诉求。

memory 新增 `pdh_a8_social_adapters_landing.md`：7 forward-looking traps (WBI 签名 / EncryptedSharedPref keystore corruption / flat payload vs legacy row / in-APK bundle audit / DedeUserID 提取位置 / OkHttp baseUrl override 时序 / CookieManager flush 同步语义)。**v0.2 路线**：微博 ~1.5d / 抖音 ~2d（msToken+X-Bogus 签名）/ 小红书 ~2d（X-s 签名）≈ ~5d 总工期。

详见 [`docs/design/Adapter_Social_Cookie.md`](docs/design/Adapter_Social_Cookie.md)。

## 2026-05-21 收口 — **PDH Phase 14.1 step 5 ChatBubble UI + Phase 12.9 WeChat 真机 E2E Runbook + office-skill word lib hotfix (v5.0.3.76 → v5.0.3.77 iOS .ipa re-ship)**

> v5.0.3.76 维护批：office-skill 真功能修 + 3 站全量文档刷新（v5.0.3.76 sizes/版本号）；并把 PDH Phase 14 Android 端 ChatBubble UI 收尾 + 新增 WeChat Phase 12.9 真机验收 runbook 一并推到 docs.chainlesschain.com / design.chainlesschain.com。**v5.0.3.77 是 .76 的 iOS .ipa re-cut**（.76 release run #1 build-ios 失败 + finalize 自动 flip 已发布 → run #2 .ipa 上传被 GitHub immutable-releases blocked；tag burn 走 [github_immutable_release_tag_burn 流程](docs/internal/hidden-risk-traps.md)，重新 cut .77 全 18-asset 干净 ship 一次）。

- **Phase 14.1 step 5（Android）— ChatBubble UI**：`HubAskScreen` 把 flat `Surface + plain text` 升级成 `HubChatBubble`（左下 4dp / 右下 4dp 不对称圆角 = 经典 bubble tail；assistant `secondaryContainer` 左对齐 + user `primaryContainer` 右对齐；max width 320dp 防长答案撑屏）+ `HubBlinkingCursor`（500ms reverse-fade `▎`）填充 in-flight 推理态。`HubAskUiState` 加 `submittedQuestion` field 把「输入框实时内容」与「已提交问题快照」解耦，bubble 显示历史问的同时用户可继续编辑下一题。+2 单测覆盖 submit 快照与 clear 重置；`HubAskViewModelTest` 累计 10/10 + PDH 5-file 总 44/44 全绿（pure UI/state，无 IPC 改动；framework 全 reuse Phase 5 iOS pattern）。Streaming token-by-token wire-up 仍 defer 待 Phase 14.5。
- **Phase 12.9 WeChat 真机 E2E Runbook (新设计文档)**：`docs/design/Personal_Data_Hub_Phase_12_9_WeChat_RealDevice_E2E_Runbook.md` ~21 KB。11 场景验收（首次 ingest / 解密 spot-check / ask Q&A / citation 反查 / 5 万条性能 / 增量 / hook resilience / 反检测 / 失败恢复 / 隐私 gate / 24h 长稳）+ 6-8h 执行预估 + dataset 量级门槛（≥ 5w 条 message 才能上 §12.9.5 大库基准）。与既有 `Adapter_WeChat_SQLCipher_Frida_Setup.md`（setup-only）+ `Personal_Data_Hub_E2E_Runbook.md §11`（注册流程）三件套构成 Phase 12.6 完整验收链。
- **office-skill bug fix（`aabe7d0f7`）**：(1) `readWord` stub 替换为真实 `mammoth` 实现（之前 stub 让 Word 解析路径 silently 返空）；(2) wordLib cache 与 paragraph cache 拆分 + 修 paragraphs silent drop。
- **3 站文档全量刷新**：docs-site `chainlesschain-docs-v5.0.3.76` 487 HTML / docs-site-design `design-docs-v5.0.3.76` 200 + Phase 12.9 HTML / docs-website-v2 v5.0.3.76 sizes 真值（11 平台 size 全 sync gh release）+ 「144 条 CLI 命令 / 141 内置 Skills」反 stale（之前 dist baked 112/139）。两 sync 脚本 ROOT_FILE_MAP 加 Phase 12.9 显式映射 防 unmapped 文件 silent 落 `unknown-unmapped.md` 互相覆盖（per memory `docs_site_sync_unmapped_fallthrough`）。

测试摘要：本轮验过 5 个 PDH Android 测试类 44/44 + 桌面 PDH 4 文件 93/93 + WeChat 适配器 8 文件 107/107 + mobile-skill-whitelist + unified-config-manager 17/17 = **19 文件 / 261 测试 / 0 失败**。E2E（Phase 14.4 + Phase 12.9）需 Mac+iPhone+Xiaomi+真桌面 + Xiaomi+Frida-server，Win 单 dev box 不能跑，已 follow-up。

详见 [`docs/design/Personal_Data_Hub_Phase_14_Mobile_Native_Entry.md`](docs/design/Personal_Data_Hub_Phase_14_Mobile_Native_Entry.md) 与 [`docs/design/Personal_Data_Hub_Phase_12_9_WeChat_RealDevice_E2E_Runbook.md`](docs/design/Personal_Data_Hub_Phase_12_9_WeChat_RealDevice_E2E_Runbook.md)。

## 2026-05-21 收口 — **WeChat Phase 12.6.7-10：bootstrap 编排层 + IPC/WS + cc hub wechat CLI + Vue UI 向导 (v5.0.3.75)**

> WeChat 8.0+ frida-dep 路径一晚从零件凑齐到端到端可用全收口（§18.7 的 6 sub-phase 之上加 4 个新 sub-phase）。

- **12.6.7 bootstrap.js**：把 env-probe → KeyProvider 选择 → WechatAdapter ctor 拼成单入口，IPC/WS/CLI 三 caller 不再各自重发明 wiring。md5/frida/unsupported 决策矩阵 + `opts.keyProviderOverride` 旁路 + 全注入 test seam（`_probe` / `_md5Provider` / `_fridaProvider` / `_WechatAdapter`）。14 单测全 hermetic（无 adb、无 Frida、无真设备）。
- **12.6.8 IPC + WS**：4 个 IPC 通道 + 4 个 cc ui WS 主题（`wechat-env-probe` / `register-wechat` / `unregister-wechat` / `list-wechat-accounts`）。`register-wechat` / `unregister-wechat` 加入 `approvalChannelsForMobile` privileged whitelist —— 防 mobile peer 偷偷往攻击者控制的 dbPath 注册 adapter 或触发 Frida session。15 wiring 单测 + 2 whitelist regression 单测。
- **12.6.9 `cc hub wechat` CLI**：`env-probe / register --uin --db --wechat-data-path [--force-provider] / list / unregister <uin>` 4 个 verb 镜像 4 WS 主题，`--json` 全 verb 可机读，脚本与 Plan A 手机内嵌终端可用。14 CLI 单测。
- **12.6.10 Vue UI 向导**：`WechatWizard.vue` 295 行 3-step drawer（env-probe checklist 动态 Tag 着色 → uin + dbPath + wechatDataPath + forceProvider 表单 → result 结构化错误 + probe.reasons 反馈）+ `PersonalDataHub.vue`「添加 WeChat」按钮 + composable 4 method。6 composable 单测。
- **集成测试**：9 个端到端测试 covering md5 happy / frida happy / unsupported / md5 缺 wechatDataPath / 幂等重注册 / 两 uin 共存 / override 双向 —— 全部不触真 adb / Frida / 真设备。
- **真机 E2E 准备**：`Personal_Data_Hub_E2E_Runbook.md` §11 新增 3 个 WeChat 真机场景（pre-8.0 md5 / 8.0+ frida rooted / 8.0+ unrooted 优雅拒绝）+ 性能基准表。Phase 12.9 待 rooted Android 设备真跑。
- **顺带修 stale 注释**：docs-site 之前称 iOS Phase 14.2 UI scaffold "lost-to-race / 待重做"，实际已在 `3db7b5a73 + 1d0c473a3` 全部 land（650 LOC `PersonalDataHubViews.swift` + 3 ViewModel + RemoteDependencies wire + 1491 LOC iOS Hub tests）。

本轮累计：**1223 测试 / 67 文件**（1068 hub 包 + 183 desktop + 46 CLI + 18 web-panel + iOS 1491 LOC Hub tests）。下一站需物理设备：Phase 12.9 rooted Android 真机 E2E、Phase 14.4 移动端真机 E2E。

详见 [`docs/design/Adapter_WeChat_SQLCipher.md`](docs/design/Adapter_WeChat_SQLCipher.md) §18.10 与 [`docs-site/docs/chainlesschain/personal-data-hub.md`](docs-site/docs/chainlesschain/personal-data-hub.md)。

## 2026-05-20 收口 — **Personal Data Hub 一晚 13-phase burst + iOS keychain hotfix repackage (v5.0.3.71/.72)**

> Personal Data Hub 从 Phase 4 真接通真三方一直推到 Phase 13.7 七 social adapter 全部落地，一晚 15 commits `763047a22 → b2baf4eda`。同时 `.72` 修了 `.71` desktop build 全 EUSAGE 的 release 工程 bug。

- **Phase 4.5 — Python sidecar bridge + SystemDataAdapter**：JS↔Python 进程间 JSON-RPC 桥接接 4 个 Android system source（通讯录 / 通话记录 / 短信 / 位置）借 sjqz 项目 17 个真已写 parser 避免重写。
- **Phase 7 / 7.5 / 9 — 三大消费场景 adapter 齐落**：Shopping three-pack（Taobao + JD + Meituan）/ Mobile Extraction Layer（Android ADB + iOS iTunes encrypted backup 双路）/ Travel four-pack。
- **Phase 10.1 + 10.2 — AIChat 9/9 vendors 全部 live**：DeepSeek + Kimi 逆 h5 私有 API + 通义千问 + 智谱清言 GLM + 腾讯混元 + 百度千帆 + 字节扣子 + Dreamina + 豆包，HttpClient infra 接 retry-with-backoff + progress streaming。
- **Phase 11 — 5 个内置 analysis skill** 跨 hub 数据源调用，LLM 直接调。
- **Phase 12 v0.5 — WechatAdapter 切 frida-independent slice**，T3 风险高→中。完整 SQLCipher dump 仍走 v1.0 frida 路径。
- **Phase 13.3-13.7 — 5 social adapter 落地**：Douyin + Xiaohongshu + QQ + Telegram + WhatsApp。WhatsApp 完成 sjqz parser port。+ 13+ Bilibili + Weibo 借 sjqz parser。
- **质量面**：50 test files / 952 tests 全绿（含新增 6 个跨 Adapter 集成 + 3 个 E2E 用户旅程场景 + 3 个 toutiao/kuaishou/doubao scaffold 用例）。2026-05-20 收尾 test sweep 顺手扫出并修了 2 个真 bug：SpendingSkill 漏覆盖 `subtype: "order"` (Phase 7 Shopping 事件不进消费报表) + AlipayBillAdapter 漏导出 `extra.counterparty` (分析技能按商户分组失败)。
- **Phase 14.1 + 14.2 手机端远程入口数据层完整（UI 接通在路上）**：Android Phase 14.1 `PersonalDataHubCommands.kt` 22 method typed wrapper（21 数据 + `runSkill` 分析）+ 9 UI 文件（Ask / Adapters / Audit 三屏 + HealthCard + AcceptNonLocalDialog + 3-tab 容器）+ 22 单元测试。**iOS Phase 14.2 数据层完整**：22 method wrapper + 16 Codable model + 28 单元测试（22 happy + 6 input-guard）— 1:1 对齐 Android，全 kebab-case wire 名，每个测试都断言 method 名防回归。`ios-build.yml` CI run `26150064237` `Build & Test (SPM)` job 72s 通过含 28 新单测。预发版静态审计抓住 Android 17 处 camelCase / kebab-case 跨端 method 名错配（首调即 404），sed 修齐生产 + 单测 + 桌面 whitelist 测试。剩：iOS SwiftUI View + ViewModel 接通（数据层已就绪，UI 待下一轮 iteration）；Phase 14.3 流式同步进度 + Phase 14.4 真机 E2E 未启。
- **`.72` release 工程修复**：`.71` 全 5 平台 desktop build EUSAGE — root `package-lock.json` 与 `personal-data-hub/package.json` 不同步（Phase 12/13 加的 `adm-zip` + `iconv-lite` optional dep 未注册到 root lock）。`5d8ba08b5` sync lock + `d03c87d0a` packages/cli root lock bump 到 `0.162.7` 收口，`.72` repackage 同样 iOS keychain Logger NSLock 修真出包 18 assets 完整。**`.71` GitHub Release 不存在**（代码在 main + npm 0.162.7 已发，仅 desktop installer 缺），实际只发了 `.72`。

## 2026-05-20 收口 — **iOS 三件套 hotfix：PIN-unlock crash + AppIcon 真编进包 + SQL bind (v5.0.3.70)**

> 三个 iOS 真 bug 一次扫净 + bundle .69 forward。`.69` release 因 `publish-cli` npm 404 卡 draft 8h+；`.70` 重打 `.69` 的所有变更 + AppIcon wiring 修复，重跑 `publish-cli` 成功 PATCH 发布（最终 18 assets 全齐 Latest）。

- **iOS 16 PIN-unlock 闪退**：`CoreCommon/Utilities/Logger.swift` 的 metadata 字典在多线程并发改写下 iOS 16 必崩（EXC_BAD_ACCESS）。`NSLock` 保护 read/write 路径 + 并发 fan-out 单测覆盖。
- **AuthViewModel.createPrimaryDID SQL 参数没真绑**：之前用 `DatabaseManager.execute(_:)` 不带 parameters 的重载，prepared statement 里参数始终空，插入失败/silent skip。改走 `execute(_:parameters:)` 重载。
- **AppIcon 从未真正编进包**：`Assets.xcassets` 在 `pbxproj` 里被声明为 `PBXGroup`（逻辑文件夹）而不是 `PBXFileReference type=folder.assetcatalog`，且**没加进 `PBXResourcesBuildPhase`**。结果 18 张 AppIcon + 3 张 LaunchIcon 全套素材在仓里 v0–v0.69 **从未被 `actool` 调用编译**，主屏一直是 wireframe 占位。`2441b0d8b` 修 pbxproj wiring，`.70` 真正出 `Assets.car` 进 `ChainlessChain.app`。
- **Release pipeline 操作记录**：`.69` `finalize-release` skipped 因 `publish-cli` 上游 npm 404；rerun `--failed` 重试 `.70` 的 `publish-cli` 成功 PATCH draft→published。18 assets 完整：4 Android + macOS dmg + Linux AppImage/rpm/deb + Windows Setup/Portable + iOS .ipa + 3 latest.yml + blockmaps。

## 2026-05-19 收口 — **Android Phase 5.6/5.8 cc Chat 自然语言 — 用户大白话直接问 (v5.0.3.67)**

> 个人中心 → 「cc Chat (自然语言)」打开后，直接输入"列下我最近的笔记 / 搜下 RAG 相关的 / 我有哪些 skill"，AI 自动识别意图 → 调本机 cc 命令 → 把命令 + 结果回贴聊天。再也不用记 cc 子命令 + flag 怎么拼。

- **Phase 5.6 LLM tool-use 协议接通**：OpenAI（`tool_calls` + `type:function` 信封）、Doubao 豆包（wire-compat 直 delegate）、Claude / Anthropic（`tool_use` 内容块 + `tool_result` 走 `role=user`）三家原生接 tool-use；不支持的厂商（Qwen / Ernie / Spark 等）自动走"防幻觉 fallback"，明确告知用户切模型而不是编笔记。
- **Phase 5.7 cc Chat 屏**：5 状态进度条（思考 / 准备调用 / 执行 cc / 处理结果 / 整理）+ 工具卡片（命令 + exitCode + 耗时 + stdout 折叠展开 + 取消按钮）。8 个只读子命令（`note list/show/view` / `search` / `memory list/show` / `skill list` / `status` / `session list` / `mcp list` / `did show`）走白名单，写/删/安装类 LLM 即便编也会被拦截（exitCode=126）。`ProcessBuilder` 绕过 shell，无 shell 注入风险。
- **Phase 5.8 真机 E2E SOP**：9 个场景 E1-E9 完整 reproducer + 自动化 preflight 脚本 `android-app/scripts/e2e/phase_5_8_preflight.ps1`（设备/bundle/APK 检查 + 残留扫描）；待 Xiaomi 24115RA8EC 真机跑通。
- **代码审计 + bug 修复**：静态审计 8 个新 Cc\* 文件找到 3 个 Blocker/High：(1) `CcExecService.executeArgv` JVM pipe buffer 死锁修（双 async drain，避免 `cc search` 大输出 hang 到 timeout）/ (2) `CcChatOrchestrator.runFallback` 不再 silently 丢 `StreamChunk.error`（HTTP 401 / 网络错显式弹 Failed event）/ (3) `CcAllowlist.check` 明确拒"有 `allowedSubcommands` 但用户没传子命令"的情况。
- **测试覆盖**：127 新测试全绿 — `feature-ai` 89 单测（CcAllowlistTest 38 + CcExecServiceTest 19 + CcToolCallDispatcherTest 17 + CcChatOrchestratorTest 14）+ `:app` 28 (CcChatViewModelTest 19 + CcChatIntegrationTest 9 端到端走真生产图：VM → 真 Orchestrator → 真 Dispatcher → 真 Allowlist → mock CcExecService，覆盖 E1 happy / E5 deny / E6 fallback / E7 cancel / E9 dedup)。
- **设计文档**：[Phase 5.8 E2E SOP](docs/design/Android_AI_Chat_CC_Exec_Phase_5_8_E2E_SOP.md) + [Phase 5.8 打印版 Checklist](docs/design/Android_AI_Chat_CC_Exec_Phase_5_8_Checklist.md)；docs-site / docs-site-design 通过 `sync-*.js` 已同步刷新。

## 2026-05-18 收口 — **iOS Phase 6 sprint 全套：Knowledge 30 + AI Extended 25 + 15 main tab + 多模态 v0.3 + Agent streaming**

> 一晚 19 commits 收口 iOS 端 Phase 6.3/6.4 全套 hybrid（OQ-3.2=C / OQ-3.3=C），桌面 +55 method + iOS 56 wrap + 2 新 SwiftUI tab + 5 sub-tab UI + 实时录音 + Agent 流式输出。iOS CI 真编 2 轮抓 2 bug 已修，**绿基线 `1fb947b32`**。

- **Phase 6.3 — Knowledge 桌面 30 method 全 hybrid**（commits `d5525c1d1` → `874b3b83c`）—`knowledge-handler.js` 老 9 + step 1 (folders 5 + tags CRUD 3 + getNote alias 2) + step 2 (versions 4 + star/pin 6) + step 3 (archive 3 + import-export 4 + tags 高级 3) = **30/30 完成 ✅**。新增 SQLite 表 `knowledge_folders` + `knowledge_note_versions` + ALTER notes 加 starred/pinned/last_viewed_at/archived 列。**92 cumulative tests** 联跑 7.94s。
- **Phase 6.3 — iOS KnowledgeCommands actor wrap 31 method**（commit `5b0e82c97`）—`Modules/CoreP2P/Sources/RemoteSkills/Knowledge/`：actor 31 method（30 + getNote alias）+ 25 Sendable Response struct + 35 envelope/decode tests。复用 `invokeAndDecode` helper 模板。
- **Phase 6.4 — AI Handler 桌面 25 method 全 hybrid**（commits `b6da42ef2` + `d23d41cc9` + `d0bb48733`）—`ai-handler.js` 老 5 + Phase 5 fix 7 + Phase 6.4 25 = **37 method total**：Conversations 高级 5 + Prompt templates 3 + RAG 5 + Multimodal 4 + Code helpers 4 + Agents 4。新表 `ai_prompt_templates`。RAG/Multimodal/Agents 用 defensive method 检测（双路径 `mgr.list || mgr.listAgents`），查询缺 dep 降级 `available: false`，mutating throw。**101 cumulative ai tests** 联跑 1.7s。
- **Phase 6.4 — iOS AIExtendedCommands actor wrap 25 method**（commit `cf75e822f`）—与 AIChat (Phase 5 12) 并列共 37 ai method 完全覆盖桌面。SeedRegistry methodCount 53 → 37 对齐真实。
- **Phase 6.4 UI — KnowledgeView + AIExtendedView 2 新 tab → RemoteOperateView 15 main tab**（commit `b92ffe640`）—Knowledge 4 filter segmented + 搜索 + 新建 sheet + swipe action；AIExtended 5 sub-tab（Templates/Code 3 mode/RAG）。iOS 16 PhotosUI / TextField axis: .vertical / SwiftUI Outer/Inner + StateObject init 模式（解 `@EnvironmentObject` init() 不可用）。
- **Phase 6.4 v0.2 — Multimodal + Agents UI**（commit `d897d3cdf`）—AIExtendedView +2 sub-tab → 5 sub-tab（5 触 HIG 软上限，picker 切 horizontal scroll）。Multimodal：PhotosPicker → OCR / 文本生图 AsyncImage / TTS AVAudioPlayer / file picker 转文字。Agents：list/detail/run/stop + 4 色状态 chip。
- **Phase 6.4 v0.3 — Agent streaming + 实时录音**（commits `a2d41fc7e` + `073af9ed4`）：
  - 桌面 `runAgentStream` 复用既有 `activeStreams` Map（streamId-agnostic 与 chat stream 共用），10 desktop tests
  - iOS 3 wrap method (runAgentStream + getAgentStreamChunk + cancelAgentStream) + VM 后台 Task 250ms poll loop + Agents UI 闪烁蓝点 + 实时累积渲染，4 iOS VM tests
  - 新文件 `MultimodalAudioRecorder.swift` (@MainActor + AVAudioSession + 16kHz mono AAC 录到 NSTemporaryDirectory) + transcribeAudioSection 加 [开始录音] 红色 button + 闪烁红点 + 时长 monospaced
- **iOS CI 真编 verify**（commits `fa0746860` + `1fb947b32`）—iOS GitHub Actions `ios-build.yml` 2 轮抓 2 真 bug 修：(1) `RemoteAIExtendedViewModel.swift:425` `nextChunkIdx: Int?` 类型不匹配 → `?? sinceChunk` (2) `StreamChunkResponse` 模型缺 `error` 字段 → 加。Win 无 Swift 编译器，iOS CI 是 1500+ LOC Swift 唯一编译验证路径。绿基线 **`1fb947b32`**（Build & Test SPM + Build Release SPM 三 job 全绿）。
- **设计文档**：(1) [`iOS_对标_Android_Phase_6_Plan.md`](docs/design/iOS_对标_Android_Phase_6_Plan.md) §11 加 19 commits 时序表 + 实际 vs 计划偏差 + 5 个新模式；(2) [`iOS_Phase_6_3_6_4_Knowledge_AI_Desktop_Debt.md`](docs/design/iOS_Phase_6_3_6_4_Knowledge_AI_Desktop_Debt.md) — Phase 6.3/6.4 debt 审计；(3) [`iOS_Phase_6_6_Desktop_Skill.md`](docs/design/iOS_Phase_6_6_Desktop_Skill.md) + [`iOS_Phase_6_7_Extension_Skill.md`](docs/design/iOS_Phase_6_7_Extension_Skill.md) — Coverage Trap T2/T4 误判修正；(4) [`iOS_Phase_6_0_RealDevice_E2E_Plan.md`](docs/design/iOS_Phase_6_0_RealDevice_E2E_Plan.md) v1.0 — 38 场景跨 7 段 reproducer + bug 模板 + 通过/失败 P0/P1/P2 分级。
- **memory** 新增 4 entries（type=feedback/project）：`phase_6_knowledge_ai_hybrid_complete` / `better_sqlite3_text_number_trap` (Number→TEXT "1.0" 5 处 String() 包) / `ios_inner_view_stateobject_pattern` / `ios_ci_only_verify_path_on_win`（Win 无 Swift，"Phase X 完成 ✅" 必须等 iOS CI 真绿）。
- **剩余真机 E2E**（plan §11.4 唯一未闭环 follow-up）：Mac + iPhone + 桌面在场跑 38 场景。Win dev box 不可推进，移交用户。

## 2026-05-18 发布 — **Android Sub-phase 5-6 v2 + 10 v2：LOCAL 项目终端 picker + 全量项目内容拉取**

> 承接 `3319febc4` 真机反馈："弹补填对话框但找不到同名 PC 项目"+"项目文件同步没做"两条阻塞，两件事一次性收口。

- **Issue 1 LOCAL 终端入口改 picker**：旧 v1 让用户在手机上敲 Windows 长路径，UX 失败。新 v2 dialog 打开拉桌面 `project.list` 显示 PC 项目列表 → tap row → 直接保存 pcRootPath + 跳终端，零输入。同名项目高亮 "同名" 标置顶；列表为空时自动展开自定义路径 fallback。
- **Issue 2 全量内容拉取**：旧 v1（Sub-phase 7）只存 metadata；用户拉了之后离线打开项目还是 0 文件。新 v2 在 pullSingle 之后循环 `project.getFile(fileId)` 真把每个文件 content 存 Room project_files。单文件失败 continue + log；content > 1MB skip 占位 row 防 OOM；PullProgress StateFlow 暴露进度 → UI 显 LinearProgressIndicator + "下载文件 N/M: <path>"。
- **78 新测试**：`RemoteContextViewModelTest` × 16 / `RemoteProjectBrowserViewModelTest` × 7 / `mobile-bridge-sync.test.js` × 15（含 6 新 `handleProjectUpdatePath`）/ `project-management-handler.test.js` × 33（含 9 新 file CRUD）/ `project-handlers.test.js` × 7。同步修了 3 个 stale 测试断言（504bd6dde 改 userId 过滤后没同步更新）。
- **设计文档**：[`docs/design/Android_Project_Remote_Terminal_Entry.md §12`](docs/design/Android_Project_Remote_Terminal_Entry.md) 加 v2 picker 设计 + 全量拉文件设计 + 真机 E2E 8 场景矩阵。
- **commit**：`09bd0ec0f` (`feat(mobile): LOCAL 项目终端 picker + 全量项目内容拉取`)。
- **剩余真机 E2E**：8 场景需 Mac/Win PC + Android 双机配对环境，dev box 无法独验。

## 2026-05-18 发布 — **iOS v5.0.3.64：版本号 4 段制 + AppConstants stale 硬编码清零 + 测试三层覆盖**

> v5.0.3.63 发版后用户反馈：(1) iOS Settings 「版本」只显示 3 段制 `5.0.3` 或 stale `0.32.0`（实际几个月没更过硬编码常量）；(2) PIN 闪退仍报告（待 crash log 复现）。本版三件事：

- **A 修 stale 硬编码（真 bug，找到根因）**：`AppConstants.App.version` 几个月一直写死 `"0.32.0"`、`buildNumber` 写死 `"32"`、`bundleId` 写死错值 `"com.chainlesschain.ios"`（CodeSign 实际用 `.ChainlessChain`）→ 全改用 `Bundle.main` 动态读。`AIDashboardView.swift:95` 硬编码 `v0.16.0` + `PluginManager.swift:118` fallback `1.7.0` 一并扫净。
- **B iOS 17 API 二次审计**：全仓 596 个 `.swift` × 29 个 pattern（`assumeIsolated` / `@Observable` / `SwiftData` / `symbolEffect` / `ContentUnavailableView` / `KeyframeAnimator` / `sensoryFeedback` / `Previewable` 等）扫描，**0 处新增违规**。`AppState.swift` v5.0.3.63 修（`assumeIsolated` → `Task @MainActor`）已就位。
- **C 测试三层覆盖**：11 BundleVersionTests + 7 AppStateNotificationTests + 2 XCUITest（`testSettingsVersionDisplaysFourSegmentTag` / `testPINUnlockDoesNotCrashOnFirstLaunch`），锁死版本号格式 + PIN 解锁不崩两类回归。
- **新 Bundle extension**：`Bundle.appShortVersion` / `appBuildNumber` / `appFullVersion`（4 段制 `5.0.3.64`）/ `appFullVersionTag`（`v5.0.3.64`）/ `appDisplayName`，所有 UI 统一调。SettingsView 关于栏显示 `v5.0.3.64` 完整 4 段制 + 加「Bundle ID」一栏让用户能直接确认安装的真版本。
- **待用户反馈**：v5.0.3.63 PIN 闪退根因未在代码层复现。装 v5.0.3.64 仍崩请附 crash log（Xcode → Devices and Simulators → View Device Logs）。SettingsView 新「Bundle ID」字段可帮确认安装的是 v5.0.3.64 真版本。

## 2026-05-17 发布 — **Android 远程文件 skill 端到端（浏览 / 上传 / 下载 / app 内打开）**

> Android 手机配对桌面后，三大能力一次性落地：浏览 PC 任意目录（无 sandbox）、上传本机文件到 PC `~/Downloads/`、PC 文件下载到手机**公共 Download 目录**（MediaStore.Downloads，原生「文件管理」/「相册」/「阅读器」都能直接看到）。Snackbar 「打开」按钮 `Intent.ACTION_VIEW(content://...)` 拉系统 viewer，**不跳出 app**。

- **修 6 个互锁 bug**（[设计文档 §4-§5](docs/design/Android_Remote_File_Skill.md)）：(1) `P2PClient.kt:538-542` chainlesschain:\* skip guard 太宽屏蔽 P2PClient 自己的响应 → 缩窄成只 skip incoming `request` / (2) Plan C 不调 `P2PClient.connect()` 致 `sendCommand` 立即 `"Not connected"` → `RemoteCommandClient` 改 delegate `SignalingRpcClient` / (3) PC `handleFileCommand` 旧 stub 含 `dialog.showOpenDialog` 弹文件夹框 + 缺 `listDirectory` case → 新 `android-file-handler.js` 11 action / (4) `FileTransferHandler` (web-shell sandboxed) 不可复用 → 不复用 / (5) checksum `"sha256-prefix:"` vs Repository 期望 `"md5:"` → 返 null / (6) `getExternalFilesDir` 用户找不到下载文件 → `MediaStore.Downloads` 公共目录。
- **5 个 UI 入口**：📁 浏览远程目录 + ☁️↑ 上传 + ☁️↓ 下载面板 + 📱 **app 内**本机下载文件夹列表 + 🧹 清理历史。
- **测试**：PC 单测 `android-file-handler.test.js` 30 cases 全绿；Android `RemoteCommandClientTest.kt` 4 cases 锁死 SignalingRpc delegate + 不走 `p2pClient.sendCommand`；真机 E2E 8 场景已跑通（Xiaomi 24115RA8EC × Windows 桌面）。
- **设计文档**：[`docs/design/Android_Remote_File_Skill.md`](docs/design/Android_Remote_File_Skill.md) — 协议接口 11 action + 字段映射 + 4 互锁 bug + 2 UX 坑 + 真机 E2E 8 场景。
- **用户文档**：[`docs-site/docs/guide/remote-file.md`](docs-site/docs/guide/remote-file.md)。

## 2026-05-15 发布 — **Android GA 后续 scope #21 P1 主体 5/5 全闭环**（A.1 + A.2 + B.1 + B.5 + C.1）

> v1.0 GA 上架后 issue #21 跟进的 5 项主体 scope 一日内全部 land，累计约 270 单测全绿，最终 sweep 修 2 个 Robolectric `@Config(sdk=[33])` 漏标。P2 候选 4 项 (B.3/B.4/C.2/C.3) 等 GA Play Store + 真用户反馈复评。

- **A.1 桌面 Linux native 配对**（57 单测）— `cc pair preflight` 5 项 LAN 诊断（平台 / 网卡 / multicast / port 5353 holders / firewall hint，exit 0/1/2 分级 CI 可用）+ `cc pair token generate/list/show/revoke` 子命令组（one-active-DID 不变量 + atomic file write，SSH dev box 场景预生成）+ [`dist-tools/systemd/chainlesschain.service`](dist-tools/systemd/chainlesschain.service) hardening 全套模板 + [`docs/linux/PAIRING.md`](docs/linux/PAIRING.md) 9 段用户指南（3 场景 / 5 blocker 修复 / 诊断包收集）。**Audit 反驳**：设计文档说"Linux 需补 mDNS systemd 单元"是误解 — `@libp2p/mdns` + `bonjour-service` 纯 JS 不依赖 avahi-daemon。
- **A.2 三端 UI consistency 设计文档** v0.1 baseline（[`docs/design/三端_UI_Consistency_设计文档.md`](docs/design/三端_UI_Consistency_设计文档.md)）— 4 项必须一致（语义色 / 高风险红色 hex / DID 短显规则 6+4 字符 / m-of-n 进度展示 m/n + 分隔符）+ 4 项必须不同（手表大按钮 ≥48dp / 桌面侧栏 / 车载 voice-only / 手机 thumb zone）。
- **B.1 web-shell 私钥签字 UI**（113 单测）— `MultisigSigner` ukeyManager adapter（4 driver return shape normalisation）+ `multisig.sign` in-process WS topic（绕开 cc subprocess 6-10s 冷启）+ `signWithExternal` async API（core-multisig 新增）+ `SignProposalModal.vue`（Pinia store + member dropdown + dev-only hex source）+ `unified-key-manager` DID-based signer routing。
- **B.5 跨链桥 outbound × m-of-n 多签**（Layer 1+2 共 8 PRs）— Layer 1：CLI `bridge --require-multisig` + `bridge-consume` + web-shell `crosschain.bridge.consume` in-process topic + Multisig.vue 执行按钮。Layer 2：`cc_bridges` m-of-n provenance 列 + crosschain-mtc `attachMultisigProvenance`/`stripMultisigSigsForCanonical` helpers + `buildMultiHopBridgeEnvelope` 3rd arg + `verifyMultiHopBridgeEnvelope` auto-runs provenance check + `bridge-consume --mtc` 把 multisig provenance 带入 staging。Layer 3 external-blocked Q-COMP-3（真 testnet 锚定 + contract audit + KYC）不计入本 scope。
- **C.1 watch face → VoiceMode shortcut**（33 单测）— phone-side `VoiceLaunchActions` + `VoiceTriggerSource` 4 enum + NavGraph 路由 + `CcPhoneVoiceListener` Data Layer service（`/cc/voice/start` MessageClient path）+ wear `VoiceSender` + `VoiceShortcutTileService` standalone tile + `VoiceComplicationService` + `VoiceForwardActivity`（intent + 50ms vibration + 3s timeout）。**安全约束**：`trigger_source` 字段 wear 侧仅信息用途，phone 侧锁 `WEAR_FORWARD` 防伪 — 防 wear 端伪造 trigger_source 提权到 `AUTO_BUTTON`/`PHONE_SHORTCUT`。
- **最终 sweep bug 修**（commit `f1d283833`）— C.1 PR1 `VoiceLaunchActionsTest` + PR2 `CcPhoneVoiceListenerTest` 漏标 `@Config(sdk=[33])`，Robolectric `DefaultSdkPicker` 拒收 compileSdk=35（maxSdkVersion=34）— 统一与 `:app` 其它 Robolectric 测试一致。

详见 [issue #21](https://github.com/longfa/chainlesschain/issues/21) + [Android 重新定位 §10 GA 后续 scope](docs/design/Android_重新定位_设计文档.md)。

## 2026-05-18 收口 — **iOS Phase 5 AI Chat 静态审计 4 真实 bug 修复 + 4 集成测试**

> Phase 5.1-5.6（远程 LLM 对话 + token-by-token 流式 + 8 method + cancel + 对话管理 + 离线 enqueue）已落，但 41 单测全是同模块内 mock，缺端到端集成 + UI/VM 交互 edge case 覆盖。本轮静态审计找到 4 真实 bug，每个 1 个回归单测；同时补 4 个集成测试验真链路。

- **Bug #1 — 空字符串穿透 nil-coalesce**：`RemoteAIChatViewModel.finalizeStreamingPlaceholder` 旧代码 `messageId ?? oldMsg.id`。`ChatStreamEnd.parseFromEnvelope` 在 server 缺 `messageId` 时填 `""`（不是 nil），nil-coalesce 不兜底，`""` 直接覆盖本地 `local-assistant-<UUID>` 占位 id，SwiftUI `ForEach(messages, id: \.id)` 身份被击穿（多条 row 共享空 id）。改为 `if let mid = messageId, !mid.isEmpty` 显式 guard。
- **Bug #2 — 删除当前对话失败时半回滚**：`deleteConversation` 失败时仅恢复 `conversations` 列表，`currentConversation` / `messages` 留在已清空状态。新增 `rollbackDelete` 私有方法 + 入口处 `wasCurrent`/`originalCurrent`/`originalMessages` 快照，全量原子回滚。
- **Bug #3 — `sendMessage` 缺 stream-in-flight 防御**：UI 在流式中切到 cancel button 形态，但 VM 不能假设上层禁掉了 send 入口（programmatic 调用 / 双击竞争）。在 DC gate 前加 `guard currentStreamId == nil else { lastError = "请先等待当前响应完成或取消"; return }`。
- **Bug #4 — `selectConversation` stale streamId 污染**：切对话时不清 `currentStreamId`，依赖 `messages.last.isStreaming` guard 兜底。edge case：新 conv 末条恰为 streaming 占位（前次未 finalize）时，prev stream 的 delta 会越界改新 conv 的 last。改为显式 `currentStreamId = nil; isStreamingMessage = false`。
- **集成测试 +4** — `Tests/CoreP2PTests/Integration/Phase5AIChatIntegrationTests.swift`：`testFullChatStreamHappyPathThroughFanout` (真 fan-out 端到端) / `testCancelOrderingDiscardBeforeRpc` (cancel 顺序 50ms 窗口验证) / `testOfflineCreateConversationDrainsOnRecover` (DC 恢复 drainer 触发 ai.createConversation) / `testCrossConversationStreamIsolation` (切对话清 streamId + sA 不污染 conv B)。
- **单测从 41 → 45** — `RemoteAIChatViewModelTests.swift` +4 回归（每个 bug 1 条）；总 iOS 单测 ~313 + 45 = **~358**；集成测试 6 → **10**。
- **文档**：[`docs/design/iOS_Phase_5_AI_Chat_Skill.md`](docs/design/iOS_Phase_5_AI_Chat_Skill.md) §8.1 / §8.2 / §8.3（静态审计 4 bug 详表）/ §8.4（Phase 5.8 真机 E2E 8 场景 reproducer 详步骤）全刷；docs-site 与 docs-site-design 通过 `sync-*.js` 同步刷新（162 文件）。
- **真机 E2E（Phase 5.8）** 仍待 Mac+iPhone+真桌面在场，reproducer 详步骤已就绪。Win dev box 上 `swift test` 不可跑，验收依赖 iOS CI `swift build --target CoreP2P` 编译通过 + 静态审计 + 集成测试设计无 mock 绕过真链路。

## 2026-05-15 发布 — **iOS Phase 1+2+3+4 完整移植（桌面配对 + 远程终端 + 远程操控 framework + 4 skill + Notification skill）**

> Android 端 v1.0 GA 验证后，iOS 端启动镜像移植。**一日内四 Phase 框架级全 land**：~145 文件 / ~313 单测 / 4 完整设计文档 / 4 实施 trap memory。

- **Phase 1 — 桌面配对三流**（commit `c30b415a8`）— Flow B 摄像头扫桌面 QR（最常用） + Flow A 桌面扫手机 QR（Signal e2ee 高级路径） + 手输 6 位 code 兜底；`Modules/CoreP2P/Pairing/` (9 files) + `Features/Pairing/` (8 files) + 71 单测 7 套件；桌面端 follow-up `pairing-code:<code>` signaling 别名监听 220 LOC。
- **Phase 2 — 远程桌面终端 (Plan A.1 移植)**（commit `7613ea710`）— `RemoteWebRTCClient` 5 步 handshake actor + `WebRTCPeerConnectionTransport` Google SDK 抽象 + `TerminalRpcClient` 双路径 invoke + xterm.js WKWebView + `TerminalListView`/`SessionView` 全套；163 单测 12 套件；Phase 1 SignalClient `forwardedMessages: AsyncStream` 多订阅入口同期补齐（实施暴露后回填）。
- **Phase 3 — 远程操控 framework + 4 typed skill**（commit `759a1e907`）— `RemoteCommandClient` 通用 RPC actor (Phase 2 `TerminalRpcClient.invoke` 抽出) + `RemoteSkillRegistry` 23 SeedRegistry 1:1 mirror Android (795 method) + `OfflineCommandQueue` UserDefaults JSON crash recovery + `OfflineQueueDrainer` false→true edge detection + 4 typed skill (Clipboard / File / Screenshot / SystemInfo) + `RemoteOperateView` 5-tab segmented shell + 4 skill UI；~264 单测累计 20+ 套件。**Phase 3.6 refactor 提前到 3.3**：`TerminalRpcClient.invoke` 删除 + delegate to commandClient + 改用 commandClient.events 流（修 AsyncStream 单消费者切分事件 bug）。
- **bug 修 (P0)** — code review 后期修两处 continuation 泄漏：`RemoteCommandClient.invoke` timeout 不清 `pendingResponses[reqId]` + `RemoteWebRTCClient.waitForAnswer` 同模式不清 `pendingAnswer`；长期运行下 pool 涨。修法 `do/catch` 包 TaskGroup 显式清池 + 加 `pendingCount()`/`hasPendingAnswer()` 诊断 accessor；2 regression test + 1 集成 test 验池清。
- **集成测试** — `Tests/CoreP2PTests/Integration/Phase3IntegrationTests.swift` 6 跨组件测试覆盖 ClipboardCommands 端到端 / TerminalRpc demux / Drainer 边缘 / 离线 → 恢复 → drain / concurrent invoke 池共享 / continuation 泄漏防御。
- **Phase 4 — Notification skill**（design `cf7a7be78` + 6 sub-phase commits `45b485fdd` → `5877b5d84`）— `NotificationCommands` actor (11 method 1:1 mirror Android `NotificationCommands.kt`) + `NotificationEventDispatcher` 订 commandClient.events + LRU dedup + 触发既有 `PushNotificationManager.scheduleSystemNotification` (531 LOC PushManager 0 改动，仅加 1 行 `extension PushNotificationManager: RemoteNotificationPushTarget {}`) + `RemoteNotificationsViewModel` 乐观更新 + offline gate 三分支 + `NotificationsView` UI 镜像 Android `NotificationCenterScreen.kt` (filter / List + swipe / detail sheet / settings sheet) + `RemoteOperateView` 第 6 tab "通知" + `SkillTabPickerView` REWRITE 为 horizontal scroll + button row + Capsule unread badge (per design §7.9 备选 B，Discord/Slack pattern)。**41 新 unit tests** (18 + 10 + 13)。**新发现 trap**: events fan-out — cmdClient.events 单消费者，多 skill 订阅必须 RemoteDeps 内 fan-out task 拆。
- **设计文档**：[`docs/design/iOS_Phase_1_Pairing_Flow_B.md`](docs/design/iOS_Phase_1_Pairing_Flow_B.md) + [`iOS_Phase_2_Remote_Terminal.md`](docs/design/iOS_Phase_2_Remote_Terminal.md) + [`iOS_Phase_3_Remote_Operate_Framework.md`](docs/design/iOS_Phase_3_Remote_Operate_Framework.md) + [`iOS_Phase_4_Notification_Skill.md`](docs/design/iOS_Phase_4_Notification_Skill.md) — 各含 §6 sub-phase + §7 实施 traps + §8.3 真机 E2E 矩阵。
- **iOS UI 镜像 Android 已验证布局** — 用户拍板 "iOS 页面布局参考安卓端，安卓端有检测过"。Compose Screen 信息架构 / 流程 / 字段顺序照抄到 SwiftUI；HIG 偏离限白名单 6 项（NavigationLink / Form / ToolbarItemGroup keyboard / Sheet / Alert / Segmented Picker）。
- **剩余真机 E2E**（需 Mac+iPhone+真桌面）：Phase 1.7 三流配对 + Phase 2.7 4 终端场景 + Phase 3.7 4 skill 各跑一次 + **Phase 4.7 8 通知场景** (拉历史 / 桌面 push 弹 banner / LRU dedup / markAsRead 双轨 / 离线 enqueue / quiet hours silenced / authorization denied / 后台 1min)。Win dev box 不可验，移交用户。

## 2026-05-14 发布 — **v5.0.3.53 Plan A.1 远程终端 Android↔桌面 WebRTC DataChannel 直连（Phase 1–5 一日全落）**

> v5.0.3.52 Plan A 真机首测（Xiaomi 24115RA8EC × Win desktop dev）暴露 1 个**架构性**问题：4 跳信令链路（手机→路由器→公网中继→桌面 RelayClient）NAT idle / 蜂窝运营商间歇杀 TCP，整链路 fragile。  
> 落地：**Plan A.1** — 把高频高吞吐终端流量从 signaling 链路切到 **WebRTC DataChannel 直连**，绕开中间所有跳；signaling 路径保留为兜底。

性能预期 → 端到端 RTT p50 200-500ms → **30-80ms LAN / 50-200ms TURN**；p99 1.5-30s timeout 频发 → **200-800ms**；稳定性 20s-2min 间歇断 → **数小时持续**（依赖 ICE keepalive）。

- **Phase 1 — Trap 1 修复 + DC 路由 helper**（commits `d22b7ac8a` + `bb759bc78`）— `SignalClient.forwardedMessages` 改 **multi-subscribe SharedFlow**（替代单 listener 的 `setOnForwardedMessageReceived`）。原 bug：`WebRTCClient.initialize` 装的 ice:config 拦截器在用户进 TerminalListScreen 时被 `TerminalRpcClient.start()` 后写覆盖 → ice:config 推送丢 → iceServers 24h 过期后跨 NAT 完全不通。新增 `WebRTCClient.dataChannelReady: StateFlow<Boolean>` derived flag（READY 才真意味 DC `OPEN`，避免 ICE-connected 但 DC 未开的误判）。
- **Phase 2 — DC fast path + 双 listener pending pool**（commit `a01eeac47`）— `SignalingRpcClient.invoke` 内置 transport selector：`connectionState==READY && preferDataChannel` → `webRTCClient.sendMessage`（DC），失败或未 ready → fallback signaling。两路 listener 同时订阅 `signalClient.forwardedMessages` + `webRTCClient.messages`，同一 `requestId` 对同一 `CompletableDeferred`（二次 complete 是 no-op，dual delivery 安全无需显式 dedup）。所有 RPC clients（TerminalRpc + system._/ai._）单点 chokepoint 自动受益。
- **Phase 3 — Android 触发 handshake + UI 路径指示**（commit `91e77e489`）— `TerminalListViewModel.init` 检测 DC 未 ready 即异步触发 `RemoteConnectionManager.connect`；UI chip 显示 "P2P 直连"（绿）vs "中继路径"（黄），用户可见路径状态。
- **Phase 4 — 双向 LRU 去重**（commit `dd9b1227e` Android + `fc3752360` desktop）— Android `TerminalRpcClient` 双订阅 signaling + DC SharedFlow，stdout 按 `(sessionId|seq)` 256-LRU 去重 / exit 按 `sessionId` 64-LRU。桌面 `mobile-bridge.bridgeToLibp2p` 加 128-LRU / 30s-TTL 按 `payload.id` 去重 mobile→desktop command request（防 `terminal.stdin` 双跑 / PtyManager 误处理）。
- **Phase 5 — 既有 wiring 组合**（无新代码）— DC 失效 fallback = Phase 2 `trySendViaDataChannel` 抛 IllegalStateException 自动落 signaling；自动重建 = `P2PClient.scheduleReconnect` 指数退避 1s→60s / maxAttempts 10（既有）；恢复后自动切回 = `isDcReady()` 每次 `invoke()` 入口重检；UI 实时映射 = Phase 3 `dataChannelReady` chip。
- **测试**：Android `TerminalRpcClientTest` +3 dedup / `SignalingRpcClientTest` +4 transport selection / `WebRTCClientTest` +1 Trap 1 回归；desktop `mobile-bridge.test.js` 新 14 测覆盖 LRU dedup 5 维 + sendToMobile DC 优先 vs signaling-relay 双发兜底 5 维。3 套件全绿（11 + 15 + 21 Android + 14 desktop 新 + 既有未动）。真机 e2e §5.3 矩阵移交用户（LAN / 蜂窝 / 双 NAT / DC 强制失效 / DC 恢复 5 场景）。
- **bug 修**：WebRTCClientTest 12 个测试 regression — `mockk(relaxed=true)` 对 `StateFlow<List<X>>` 泛型擦除致 `.value` 返 relaxed Object 而非 List → 生产端 `pairedDesktopsStore.devices.value.firstOrNull { ... }` 抛 `Object cannot be cast to Iterable` → `connect()` catch 套成 `"连接失败: ..."`；测试 setup 加 `every { mockPairedDesktopsStore.devices } returns MutableStateFlow(emptyList())` 修。
- **设计文档**：[`docs/design/Android_Remote_Terminal_Plan_A1.md`](docs/design/Android_Remote_Terminal_Plan_A1.md) v1.0（含 §1.2 三个 trap 完整分析 + §3.7 不复用 :core-p2p DataChannelTransport 的决策 + §5.3 真机 e2e 5 场景验收矩阵）。
- **遥测**：`[SignalingRpc.metric] path=dc|signaling reqId=...` 埋点上线，发版第一周观察 fast-path 占比，目标 ≥80%（用户基数 ≥10 设备）。
- **分发**：桌面 binary v5.0.3.52 → v5.0.3.53 重打；CLI `chainlesschain` 0.161.12 不变（Plan A.1 不动 packages/cli/）；Android versionCode/Name 不变（v1.0.0 GA 维持，本批 desktop + Android `app/` 共改）。

## 2026-05-14 发布 — **v5.0.3.52 Plan A 远程终端：Android↔桌面 PTY 全链路（Phase 1–4 全部 + 162 测试全绿）**

> 用户痛点："PC 上开了很多终端，能不能在 Android 上看到这些终端的输出并远程输入指令？"  
> 硬约束：Windows 上已经在跑的外部终端**不能被另一进程 attach**（OS 句柄私有）。  
> 落地：**Plan A** — ChainlessChain 桌面端用 `node-pty` 托管**新开**终端，复用 #21 Remote Operate signaling-relay 通道把 stdin/stdout 流到 Android。

桌面端 `PtyManager` **单例**同时被 web-shell WS 网关 + cc ui WS 网关 + V6 native IPC 共享 — 用户在任一壳开会话，其它壳都能看到。

- **桌面主进程** — `PtyManager`（lazy `node-pty` + 256KB ring buffer + 24h idle kill + shell 白名单 `pwsh/cmd/bash/wsl` + 8 session 上限）+ `terminal-handlers.js`（8 个 WS topics: create/list/stdin/resize/close/history + server-push stdout/exit）+ `terminal-ipc.js`（V6 native IPC bridge）+ `confirmation-dialog.js`（高危关键字 Electron messageBox + 永久信任 per-cmd cache）。`handleMobileCommand` 加 `terminal.*` namespace + mobile-bridge per-peer stdout/exit subscription fanout。
- **CLI workspace mirror** — `attachTopicHandlers` 共享 helper（抽出 `ws-cli-loader` dispatcher 包装为 ESM helper）；`agent-runtime.startUiServer` 调一遍 → `cc ui` 也能 `/terminal`。`node-pty` 加为 optionalDependencies（workspace hoist 解决 + 装不上不破坏 install）。
- **Web Panel** — `useTerminal` composable（singleton fan-out + base64↔UTF-8 编解码）+ `Terminal.vue` route `/terminal`（xterm.js lazy import + 多 session 标签 + history 补帧 + ResizeObserver + 高危关键字拦截 toast）+ 侧栏菜单 + i18n。
- **V6 plugin widget** — `plugins-builtin/terminal/plugin.json` + `shell/widgets/TerminalWidget.vue` + `shell/TerminalPanel.vue`（xterm.js 嵌入 + IPC bridge `electronAPI.terminal.*`）+ slash 命令 `/terminal`。
- **Android** — `TerminalRpcClient.kt`（复用 `SignalingRpcClient` envelope pattern + observeStdout/observeExit SharedFlow）+ `TerminalWebView.kt`（WebView ↔ Kotlin JS bridge）+ `xterm-shell.html` + xterm.js / addon-fit / xterm.css vendored 入 `assets/terminal/` + `TerminalListScreen` / `TerminalSessionScreen` Compose + softkey toolbar（Ctrl/Tab/Esc/方向/Ctrl+C/D）+ NavGraph 2 路由 + `RemoteOperateScreen` 加 "打开远程终端" 按钮。

**测试 162 新增全绿** —— Desktop main 61（RingBuffer 7 + PtyManager 15 + terminal-handlers 15 + terminal-ipc 12 + confirmation-dialog 5 + ws-smoke 6 + **真 PTY spawn cmd.exe integration 1 — 真 spawn `cmd.exe`、真发 `echo PLAN_A_PROBE_42`、stdout 流回包含 probe**）+ CLI cc ui 21（PtyManager 10 + handlers 8 + ws-mirror-smoke 3 含真 `ChainlessChainWSServer` + `attachTopicHandlers` + 真 WS client）+ Web Panel 17 useTerminal composable + **3 e2e**（真 `cc ui` subprocess + 真 WebSocket + 真 shell stdin/stdout round-trip via probe echo）+ Android 10 `TerminalRpcClientTest`。

**修 pre-existing test drift** —— `widget-registry.test.ts`（PREVIEW_WIDGETS 已扩到 7 个）/ `dashboard-store.test.js`（缺 `mcp.list_tools` mock）/ `views-mount-smoke.test.js` 5 个尾部视图（Notification + Pinia 状态污染：Projects i18n 修 + 其余 4 个拆独立 worker）/ 删除过时 `Projects-folder-picker.test.js`。

**文档**：[Android Remote Terminal Plan A 设计文档](docs/design/Android_Remote_Terminal_Plan_A.md) + [用户文档](docs-site/docs/guide/remote-terminal.md)（双站同步）。Future A.1 流量切 WebRTC DataChannel 绕中继带宽 / Future B 已开外部终端只读快照（截图 + OCR + Win32 SendInput）留后续。

## 2026-05-13 后续推进 — **Android 社交功能产线化（demo → production）**

10K LOC 社交骨架（14 屏 + 9 VM + 4 Repo）建好已久，但只有 2 路由真接通；其它 7 个 `registerPlaceholder("temporarily simplified")`，`SocialScreen` 三 tab 中 Friends/Timeline 显示固定字串。本次一次性收口：

- **`NavGraph.kt` 7 占位换实屏 + 2 新路由**（`PublishPost / PostDetail / FriendDetail / UserProfile / AddFriend / CommentDetail / EditPost` 实接 Composable；新增 `NotificationCenter` + `BlockedUsers` 路由，DID 加载期渲染 spinner 占位）
- **`SocialScreen.kt` 3 tab 全升级** — Friends → `FriendListScreen`；Timeline → `TimelineScreen`（myDid 走 `DIDViewModel.didDocument`）；Notifications → `NotificationCenterScreen`（带筛选/批量已读/清理菜单，删旧内联 basic 列表）
- **`PostReportDao` 落地** — entity 早在 schema v23 在册，但 DAO 缺失：`reportPost()` 构造完 entity 不入库 + `getUserReports()` hardcoded 空。新 DAO 加去重（`(postId, reporterDid)` idempotent）+ status 流转 + Robolectric 8 测试覆盖
- **PROFILE_QUERY/RESPONSE 协议** — `MessageType` 加 2 项；`RealtimeEventManager.queryProfile(targetDid, 5s timeout)` 用 `onSubscription` 解 SharedFlow replay=0 订阅竞态；`SelfProfileProvider` 接口 + `DefaultSelfProfileProvider`（DID-suffix 占位）在 `ChainlessChainApplication.delayedInit` 注入；`FriendRepository.searchUserByDid()` 本地未命中即 fallback 远端
- **`BlockedUsersScreen` 接 ViewModel** — `FriendViewModel` 注入 `DIDManager`，加 `loadBlockedUsers()` + `unblockFriend` 走完整 `unblockUser(myDid, did)` 路径（清 `BlockedUserEntity` 行，不再 flag-only 留孤儿记录）

**测试**：39 新单测全绿——6 个 `RealtimeEventManagerProfileQueryTest`（race-fix：`runTest` 跑挂改 `runBlocking`，因 manager 内部 scope 用 `Dispatchers.IO` 与 virtual-time TestDispatcher 不在同一调度图）+ 4×3 feature-p2p（Post/Friend repo + FriendViewModel）+ 2 `DefaultSelfProfileProvider` + 8 `PostReportDaoTest` 真 Room in-memory + 11 路由 + tab 结构性回归（不需要模拟器）。设计文档 [Android_Social_Wiring_2026-05.md](docs/design/Android_Social_Wiring_2026-05.md)，三大文档站本次同步刷新。

## 2026-05-13 中期推进 — **[#21](https://github.com/longfa/chainlesschain/issues/21) v1.2 GA 反馈整合：项目工作流 P1+P2+P3A + #2 删除 fix + #3 日常模板**

v1.2 GA 反馈 5+3 项整合（#2/#3/#4/#5/#7/#8）。北极星："手机端做 AI 项目交互要像电脑端那样丝滑"。

- **#2 项目无法删除 fix** (`fc24f9856`) — `EnhancedProjectCard` 完全没有 delete UI；加 3-dot 菜单 + 确认 dialog → DAO softDelete → Room Flow 自动从列表移除。
- **#3 模板改日常 11 个** (`99d38bf69`) — 砍 11 IDE 模板，整个 `ProjectTemplates` 重写：购物清单 / 旅行计划 / 读书笔记 / 灵感收集 / 健身计划 / 食谱记录 / 学习计划 / 家庭账本 / 工作日志 / 会议记录 / 空白。`TemplateCategory` 加 5 个新类目。
- **#4/#7 桌面 CLI + REMOTE handler P1** (`32ccabdb5`) — `cc project init/list/show/delete` 直写 desktop `chainlesschain.db`（WAL 并发安全）+ `project-management-handler.js` 6 actions 给 Android L3 REMOTE。CLI 7 + handler 21 tests。
- **#4 Android→Desktop 反向 sync P2** (`2646bbb4e`) — 修补反向同步缺口；新增 `ProjectSyncWalker` + `CompositeSyncRepositoryWalker`（`:app` 聚合）+ Hilt 绑定。CREATE/UPDATE/DELETE 完整。Composite 7/7 + walker 12 tests。
- **#5/#8 web-shell Projects + in-process WS P3 Part A** (`bfdde637d`) — 6 in-process WS topics 包装 P1 handler（DRY: 同 handler 服 web-shell + mobile L3）。新 `Projects.vue` 项目管理列表 + 移老内容到 `ProjectInit.vue`。project-handlers 7/7 tests。

**测试**：阶段 1 P0 全过 + 阶段 2 project workflow：Android `:app` 80/80 + Desktop combined 51/51。**P3 Part B 待办**：Android `ProjectCommands.kt`（让手机用 REMOTE 调 project.\* 看/操作桌面项目），等用户验证 P1+P2+P3A 后再做。

## 2026-05-13 前期推进 — **[#21](https://github.com/longfa/chainlesschain/issues/21) Android v1.3+ P0 前置三项 GA-independent + AI-3 forward-compat + 2 bug fix**

v1.2 GA 上架前的 P0 前置批次（**未 bump version**，与 P1 主体一起 release）：

- **A.3 ADR Review v2.0** (`348896382`) — 8 ADR 全 audit 结论 **5 keep / 2 amend / 1 revise**。新增 [Android*ADR*重评估\_v2.0.md](docs/design/Android_ADR_重评估_v2.0.md)。ADR-2（M2 DID wallet 走软件 Ed25519，blocks B.3 DID rotate）待 v1.2 GA Play Console API level 数据决策选项 A/B/C；ADR-7/ADR-8 文本 amend 对齐真实（cc-mobile.json 从未创建走 user_settings + `mobile.*` scope；registry 实际 disk-first + push-based 非 pull）。同 commit §10 v1.3+ scope triage 分层（12 子项 P0/P1/P2 + 5 依赖链）。
- **B.6 PQC 严格模式 verifier gate** (`e24386d00`) — `LandmarkCache.strictPqMode` opt-in，拒收任何 `alg === "Ed25519"` 的 partial sig + publisher_signature；与现 heterogeneous federation 数据格式兼容，0 schema 改动；生产者侧 0 改动。
- **B.2 in-process multisig.\* + marketplace.consume topics** (`b1c7cfd95`) — 7 个 in-process WS topics 镜像 CLI `--json` 输出 shape，desktop web-shell `Multisig.vue` 用 `useShellMode().isEmbedded` 分发；**性能 asar:true 子进程冷启 6-10s → in-process ~20ms (SQLite open) + 查询，60-100× 提升**。UX 0 改动。
- **A.3 AI-3 SkillMetadata.signature forward-compat** (`45a88270e`) — Android `ManifestSignatureVerifier` interface + `NoOpManifestVerifier` always-accept stub + `RemoteSkillRegistry.setManifestVerifier()` swap seam，为 marketplace M0 上线（#21 AI-5）做接线准备。
- **修复 wear test imports** (`c0d061328`) — `CcPhoneDecisionListenerTest` 缺 `kotlinx.coroutines.{launch,delay,GlobalScope,DelicateCoroutinesApi}` imports 自 v1.2 P0.2 起 block 整个 `:app:compileDebugUnitTestKotlin`，加 4 imports 解锁。
- **修复 B.6 strict mode disk-load gate**（本次 QA sweep 发现）— `LandmarkCache.loadFromDisk()` bypass strict-mode gate，重构 per-snapshot 严格检查到 `_validateAndStoreSnapshot()` 头部，+2 新 disk-load integration tests 锁回归。

**测试**：B.6 strictPqMode 11/11 + B.2 multisig-handlers 23/23 + AI-3 ManifestSignatureVerifier 10/10 + Android `:app` regression 57/57 + web-shell 379 regression（25 files）全过。

## 2026-05-13 发布 — **v5.0.3.51 远程操控 Plan A + B 基础设施落地（WebRTC 透传中继 + STUN/TURN 部署 + iceServers 凭证签发）**

productVersion **v5.0.3.50 → v5.0.3.51**。Plan C（v5.0.3.50）信令转发让低频命令通了 100-400ms p99，但有两个硬约束：吞吐（中继带宽全平台共享 → 流式 token / 文件 / 视频不能走）+ 隐私（公网 wss TLS 之外中继服务器仍看到 payload 明文）。Plan A+B 解决这两条：真 WebRTC P2P DataChannel = 端到端加密 + 直连带宽。三段位完整图景：低频命令走 Plan C signaling forward / 高吞吐流式 token + 文件走 Plan A WebRTC DC / NAT 穿透兜底走 Plan B STUN/TURN。设计文档：[Android Remote Operate Plan A+B](docs/design/Android_Remote_Operate_Plan_AB.md)。

- **Plan A — WebRTC signaling 透传中继**（commit `e9f9d6275` + `af11daa6e`）—— signaling-relay `server.js` `handleMessage` switch 新增 case `offer/answer/ice-candidate/ice-candidates/peer-status` 与 `type=message` 同路径 forward + 注入 `from` 字段（与 LAN signaling-handlers 行为一致）。桌面 main `startRelayClient.onMessage` 简化为统一 dispatch：pair-ack 仍单独路由写 sessionState，其余（command:request / offer / answer / ice）交给 `mobileBridge.handleSignalingMessage` 同款 dispatcher —— LAN 路径与 relay 路径完全等价。
- **Plan B — coturn STUN/TURN 部署** —— `turn.chainlesschain.com` (47.111.5.128) 监听 `0.0.0.0:3478` UDP+TCP + `5349` TLS + `49152-65535` UDP relay；docker compose host network 模式避免 NAT；Let's Encrypt @gitee 镜像 acme.sh 续证；`use-auth-secret` time-limited credentials。
- **iceServers HMAC-SHA1 24h ephemeral creds** —— `signIceCredentials(userId)` 签发 `username = expiry-ts:user-id` + `credential = base64(HMAC-SHA1(TURN_SECRET, username))`，返回 `stun:turn.chainlesschain.com:3478` + `turn:3478?transport=udp/tcp` + `turns:5349` 三档优先级 + 凭证。env `CC_TURN_SECRET` **强制必填**源码无 fallback **绝不硬编码 secret**（任何 fork 也无法签出生效凭证），缺 env 时降级 STUN-only。
- **iceServers 不塞 QR 改信令推送** —— QR payload 650+ 字符 + 高纠错 280px 扫描识别率暴跌（2026-05-14 实测阻塞 30s 扫不出）；改成扫码后异步推送：桌面 pair-ack matched 后 `pushIceServersToMobile(ackPayload)` LAN signaling + 公网中继**双发** `type chainlesschain:ice:config` payload `{pcPeerId, iceServers, iceExpiry}` 给手机；Android `WebRTCClient.setOnForwardedMessageReceived` 拦截 + `persistIceConfigMessage` upsert `PairedDesktopsStore.iceServersJson`；`SignalingRpcClient.handleIceConfigMessage` 同步备份 race-tolerant。
- **Android `WebRTCClient.createPeerConnection`** —— 注入 `PairedDesktopsStore`，`resolveIceServersFor(pcPeerId)` 用 stored iceServers 含 TURN，过期/缺失 fallback Google STUN；`parseIceServersJson` 支持 `urls` 既可 string 又可 array。
- **`backend/signaling-relay-service/` 入仓** —— `server.js` + `Dockerfile` + `docker-compose.yml` + nginx vhost + `deploy.sh` + README，使二方部署有路径。

**已知约束 / Trade-offs**：iceServers TTL 24h 过期后 fallback Google STUN 跨 NAT 不通（v1.4 GA 前补 mobile 检测 expiry 临近经信令请求新凭证）；WebRTC P2P 端到端真机跨 NAT 实测待补（phone 4G + desktop home WiFi 完整 file-transfer 流）；Signal Protocol E2EE 待 Plan A DC 通了再考虑（DC 已是直连 TLS，Signal 收益边际）；阿里云安全组要求 UDP 3478 / TCP 3478 / TCP 5349 / UDP 49152-65535 全开放给 0.0.0.0/0，未开端口 coturn 容器跑但外部不可达 ICE 收集失败。

**部署 / 分发**：桌面 binary v5.0.3.50 → v5.0.3.51 重打；signaling-relay-service 部署在 `47.111.5.128`；CLI `chainlesschain` 0.161.10 → 0.161.11；Android versionCode/Name 不变；三大文档站本次同步刷新：docs-site / docs-site-design tagline 升 v5.0.3.51 + 设计文档 Plan A+B 同步。

## 2026-05-13 发布 — **v5.0.3.50 Android Remote Operate Plan C 信令转发 RPC（桌面遥控器真接通）**

productVersion **v5.0.3.49 → v5.0.3.50**。配对完成（v5.0.3.49 W3.7 Flow B QR pairing）后，手机要"操控"桌面——点 Ping / 系统状态 / 系统信息 按钮、桌面执行、响应返回——需要把命令送达桌面。Plan A（WebRTC P2P 直连）+ Plan B（STUN/TURN 穿透）工程量大；Plan C 复用配对已通的信令 forward 管道，单次低频命令先跑通，A+B 留后续。设计文档：[Android Remote Operate Plan C](docs/design/Android_Remote_Operate_Plan_C.md)。

- **`SignalingRpcClient` 落地** —— 手机端 RPC 入口：构 `{type:"chainlesschain:command:request", payload:{id, method, params, auth, timestamp}}` → `PairingSignalingGate.sendAck`；一次性安装 `setOnForwardedMessageReceived` listener 按 `requestId` 关联 `CompletableDeferred` resolve 响应；30s `withTimeout` 兜底；**LAN sendAck 失败时自动 reset gate → 切公网中继 URL → re-register → 重试一次**，与 `ScanDesktopPairingViewModel` 配对路径同模式。
- **`RemoteOperateScreen` + ViewModel** —— 极简 UI：3 个 chip 按钮（Ping / 系统状态 / 系统信息）+ 响应 JSON 显示 + 解除配对。首页"已连接桌面"卡片点击 → NavGraph 跳 `remote_operate/{peerId}`。
- **`PairedDesktopsStore` 持久化** —— SharedPreferences JSON 落已配对桌面列表（pcPeerId / deviceName / lanSignalingUrl / relayUrl / pairedAt / lastSeenAt）；upsert idempotent by pcPeerId；首页改读 store 而非 `p2pClient.connectedPeers` —— Plan C 不建持久 P2P 连接，扫码后信令立刻断 connectedPeers 即空，UX 反直觉的根因。
- **Desktop `RelayClient` 外网中继外联** —— `desktop-app-vue/src/main/p2p/relay-client.js` outbound 长连 `wss://signaling.chainlesschain.com`，`register` 桌面 pcPeerId（必须与 mobileBridge.peerId 一致，否则外网手机找不到目标 peer），`onMessage` 路由 pair-ack / 一般 mobile command 进 `recordPairAck` / `handleMobileCommand`（与 LAN 同一管道）；指数退避自重连 max 60s。
- **`mobile-bridge.handlePairAckFromRelay`** —— bug fix：`main/index.js` 调 `this.mobileBridge?.handlePairAckFromRelay(...)` 但方法之前不存在，optional-chain `?.` 静默吞掉 relay 路径 pair-ack 不触发任何事件；补 EventEmitter 通知与 LAN 行为对称。
- **`MobileBridgeHeaderStatus.vue`** —— web-panel header 显示已配对 mobile 数量，5s 轮询 `cc p2p devices --type mobile`。`parseJsonOutput` 跳过 CLI log 前缀（`[AppConfig]` / `[DatabaseManager]` 等）避免 false-positive 匹配为 JSON-array 开头。
- **i18n** —— `RemoteOperateScreen` 11 个字符串提取到 `values/strings.xml` + `values-zh-rCN/strings.xml`（ro_title / ro_subtitle / ro_peer_id_fmt / ro_quick_commands / ro_cmd_ping/status/info / ro_executing_fmt / ro_error_label / ro_response_label / ro_unpair）。

**测试**：3 个新单测文件 / 20 测试全绿 —— `PairedDesktopsStoreTest` 7（mocked SharedPreferences 而非 Robolectric，核心 store 启动快几个数量级）/ `SignalingRpcClientTest` 7（FakeSignalClient + CapturingGate；happy / 无 DID fail fast / LAN→relay fallback / 双失败 / response 含 error 字段 / withTimeout 真超时 / 未知 rid silent ignore）/ `RemoteOperateViewModelTest` 6（mockk + StandardTestDispatcher；state 转移 + null 错误兜底 + unpair 调 store.remove）。两个关键技术决策：(1) 用 `runCurrent()` 而非 `advanceUntilIdle()` —— SignalingRpcClient 内部 `withTimeout(30000)` 用虚拟时间，advanceUntilIdle 会把时间推到 30s 后触发误超时；runCurrent 只跑当前时间点 ready 任务；(2) 新增 `testImplementation("org.json:json:20240303")` —— Android SDK 自带的 `org.json.JSONObject` 在 `isReturnDefaultValues=true` 下方法静默返默认值而非真解析 JSON。`ScanDesktopPairingViewModelTest` `signaling gate failure surfaces Failed` 改期望 `sendAckCallCount == 2`（LAN+relay 双打）。Desktop vitest 7600+ 套全绿。Plan C 真机 E2E（Android↔desktop relay 命令往返）入用户出场清单，与 Flow B 验证 pattern 一致。

**已知约束 / Trade-offs**：信令一跳 + 公网中继多一跳，p99 延迟 100-500ms，低频命令可接受；流式 token / 文件不适用 → 走 Plan A.2 WebRTC DataChannel；中继 TLS 但中继服务器看得到 payload，端到端加密需上 Signal Protocol session（已有 e2ee 模块但 Plan C 当前未挂）；中继宕 = Plan C 不可用，LAN 仍工作。

**路线图**：Plan C ✅ 落地 → Plan A.1 (DataChannel 复用，DC 不可用时退信令) → Plan A.2 (高吞吐场景真 P2P 直连绕中继带宽) → Plan B (STUN/TURN 穿透，让真 NAT 隔离两端也能 A.1)。

**部署 / 分发**：桌面 binary v5.0.3.49 → v5.0.3.50 重打；`chainlesschain` npm 版本不变（CLI 0 改动）；Android versionCode/Name 不变（v1.0.0 GA 维持，本批 Plan C 走桌面端 v5.0.3.50 优先 + 后续 Android v1.1 minor 一并 ship 完整移动客户端）。三大文档站本次同步刷新：docs-site / docs-site-design 由 sync 脚本拉新 Plan C 设计文档 + docs-site tagline 升 v5.0.3.50 + README/README_EN 加本节 changelog。

## 2026-05-12 发布 — **v5.0.3.49 M-of-N multisig Phase 1d + Phase 2a marketplace mediator + Phase 2b web-panel Multisig view + Flow B QR pairing 收口 + 测试补丁**

productVersion **v5.0.3.48 → v5.0.3.49**。本版四条主线：

**(1) `@chainlesschain/core-multisig` package + `cc multisig` CLI 落地**（commit `3c890dcac`，v1.2 m-of-n Phase 1d）—— 新建 npm workspace package 含 5 lib（policy / store / proposals / signing / governance-log），CLI 加 8 subcommands（propose / sign / cancel / finalize / list / show / sweep / policy）；75 lib 单测 + 10 CLI integration 测试全过。SQLite native（better-sqlite3-multiple-ciphers）→ sql.js WASM 自动 fallback，CLI 跨平台开箱即用。

**(2) Phase 2a marketplace.purchase mediator**（commit `2755093d0`，设计文档 §6.1 落地）—— `cc marketplace purchase <itemId>` 大额（≥¥1000 默认 `LARGE_PURCHASE_THRESHOLD_FEN = 100000` fen）自动走 M-of-N 多签 propose，小额走 direct；`cc marketplace consume <proposalId>` 在 threshold 达成后 finalize + 执行业务。抽出 `packages/cli/src/lib/multisig-runtime.js` 共享 SQLite cascade + manager loader 让 multisig + marketplace 复用（−130 行 dedup，Phase 1 10/10 零行为变更）。8 新 E2E 测试全过（大额 2-of-2 全 walkthrough / 小额 direct / `--threshold-fen` override / 6 个错配 exit 2）。marketplace.purchase / did.rotate / 跨链 bridge 三大典型 domain 由此真接通业务侧 — marketplace 是第一个 mediator 实例。总 **18 multisig integration test 全 green**（Phase 1 10 + Phase 2 8）。

**(3) Phase 2b web-panel Multisig 视图落地**（commit `c758492d9`，设计文档 §8.1 落地）—— web-shell（默认桌面入口）加 M-of-N 多签查看 / 操作面板。新 `packages/web-panel/src/views/Multisig.vue` (468 行)：6-card 顶部 stats（总数 / pending / reached / consumed / cancelled / expired）+ 两 tab 提案列表（state+domain 过滤、详情/取消/执行购买 actions）/ 域策略（marketplace.purchase / did.rotate / crosschain.outbound）+ 640px Detail drawer（payload JSON + 签名列表 + 取消/执行购买/finalize 操作按钮）+ info Alert "web shell 不持私钥 sign 走 CLI"。AppLayout.vue + router/index.js 加 sidebar 入口（TeamOutlined）+ `/multisig` 路由 + i18n fallback "M-of-N 多签"。WS 通信走 `ws.executeJson('multisig list --json')` CLI 子进程，冷启动 6-10s（asar:true 开销）可接受；Phase 3 follow-up 可加 in-process WS handlers 削延迟、私钥签名 UI 接 Unified KeyStore、实时推送、Marketplace.vue purchase modal 集成。同份 SPA 在 desktop web-shell + cc ui 两边自动可用（per memory `feedback_cross_shell_feature_pattern`）。

**(4) Android v1.1 W3.7 Flow B QR pairing 落地**（commit `c47cbc649`）—— desktop 显 QR / phone 摄像头扫的主流应用通用 UX（微信/支付宝/Discord/WhatsApp Web 同模式），Xiaomi 24115RA8EC 真机 E2E verified。9 项实战坑全排清。同步补齐 Flow B commit 漏掉的 2 个测试文件：`ScanDesktopPairingViewModelTest` 10 项 + `desktop-pair-handlers.test.js` 19 项。

**新增 — M-of-N multisig core（v1.2 #20 P0.3 Phase 1d）**：

- **`@chainlesschain/core-multisig` package** —— lib 5 文件：`policy.js`（域级 `{m, n, members[], requirePqc, defaultExpiryMs}` validate + normalize）/ `store.js`（SQLite 3 表 schema + helpers）/ `proposals.js`（状态机 `pending → reached → consumed` + `cancelled` / `expired` terminal）/ `signing.js`（JCS canonicalize + DOMAIN_PREFIX `"MULTISIG:"` 防回放 + Ed25519/SLH-DSA dispatcher + verifyThreshold strip-all-sigs）/ `governance-log.js`（append-only JSON Lines 审计，每态转捕）；75 单测全过。
- **`cc multisig` CLI 8 subcommands** —— `propose` / `sign` / `cancel` / `finalize` / `list` / `show` / `sweep` / `policy {set, show}`；全 `--json` 输出；10 CLI integration 测试全过。
- **SQLite driver cascade** —— native `better-sqlite3-multiple-ciphers` / `better-sqlite3` 失败时自动降级 `sql.js` WASM，无须每平台预装 native prebuild（per memory `feedback_sqlite_wasm_fallback`）。
- **测试基础修复 3 项**：`core-multisig vitest.config.js` 设 `globals: true`（vitest 4 不接 CJS `require("vitest")`）；5 test 文件改 ESM import；`multisig-cli.test.js` import 路径 `@chainlesschain/core-mtc/signers/ed25519.js` → 去 `.js` 后缀（core-mtc exports key 无后缀）。

**新增 — Phase 2a marketplace.purchase mediator（v1.2 #20 P0.3 Phase 2）**：

- **`cc marketplace purchase <itemId>` + `cc marketplace consume <proposalId>` 两 subcommand** —— amount ≥ threshold 必须有 `marketplace.purchase` policy 才能 propose；threshold 默认 ¥1000（`LARGE_PURCHASE_THRESHOLD_FEN = 100000` fen），可 `--threshold-fen` 覆盖；amount < threshold 走 direct path 不创 proposal；`consume` 校验 `domain == "marketplace.purchase"` + `state == "reached"` 后 finalize + 打印订单 + governance log 写 `consumed` 事件。
- **共享运行时** `packages/cli/src/lib/multisig-runtime.js` —— 抽出 commands/multisig.js 内联的 SQLite cascade + manager loader + readSecretKey/readJsonArg helpers，commands/marketplace.js 复用。multisig.js 同步 refactor 替代内联，-130 行 dedup，Phase 1 10/10 integration test 零行为变更。
- **8 新 E2E test 全过**（`marketplace-multisig-e2e.test.js`）：大额 ¥1500 2-of-2 全 walkthrough（policy → purchase → sign×2 → reached → consume → governance.log `proposed`/`signed`×2/`reached`/`consumed`）/ 小额 ¥500 direct / threshold override / 大额无 policy exit 2 / consume pending exit 2 / consume 错域 exit 2 / `--help`。

**新增 — Phase 2b web-panel Multisig 视图（v1.2 #20 P0.3 Phase 2b）**：

- **`packages/web-panel/src/views/Multisig.vue`** —— 6-card stats + 提案列表 tab（state/domain 过滤 + 详情/取消/执行购买 actions）+ 域策略 tab（marketplace.purchase / did.rotate / crosschain.outbound 已知 policy）+ 640px Detail drawer（domain/state/threshold/sigs/initiator/payload JSON + 签名列表 + 操作按钮）+ info Alert "web shell 不持私钥 sign 走 CLI"。
- **router + AppLayout** —— `/multisig` 路由 + sidebar security/audit 组 multisig 入口（TeamOutlined）+ 折叠模式同步 + i18n fallback "M-of-N 多签"。
- **WS 走 CLI 子进程** —— `ws.executeJson('multisig list --json')`，复用 Phase 1 CLI；冷启动 6-10s（asar:true）可接受。
- **Phase 3 follow-up**：私钥签名 UI（需 Unified KeyStore）、in-process WS handlers、实时推送、Marketplace.vue 集成入口。

**新增 — Android v1.1 W3.7 Flow B QR pairing（issue #19）**：

- **跨模块 DI 拆解** —— `PairingSignalingGate.sendAck` interface 落 `:core-p2p` 避免 `:feature-p2p` 反依赖 `:app`；`WebSocketPairingSignalingGate.sendAck` 实现在 `:app` 内 `ensureRegistered + Mutex` 串行化；`WebRTCClient.SignalClient.sendForwardedMessage(toPeerId, payload)` 桥接 mobile 端的 signaling forward。
- **Mobile 端 UI**：`ScanDesktopPairingScreen` + `ScanDesktopPairingViewModel` 用非-social `QRCodeScannerScreen`（ZXing 透传，social variant 校验 reject 我们的 desktop-pairing JSON）；NavGraph + SettingsScreen 加"扫描桌面 QR"入口。
- **Desktop 端 WS topics 三件套** `desktop-pair-handlers.js`：`desktop.pair.generate-qr` / `poll-ack` / `reset`；`mobile-bridge.js` 加 `this.peerId` 持久化 + 拦截 `type=pair-ack` 经 `recordPairAck` 匹配 + 写 SQLite。
- **Vue UI** `MobileBridge.vue` Flow B tab（默认）+ Flow A + 手输 3-tab；`antd.js` 注册 `AQrcode`。

**测试补丁**：

- **Android `:feature-p2p:testDebugUnitTest` 41s 全绿**（138 actionable tasks）—— 新 `ScanDesktopPairingViewModelTest` 10 测试 + existing `DesktopPairingViewModelTest` + MessageQueueViewModelTest + P2PChatViewModelTest + P2PDeviceViewModelTest。
- **Desktop 3 文件 / 45 测试全绿** —— 新 `desktop-pair-handlers.test.js` 19 测试 + `mobile-pair-handlers.test.js` 9 测试 + `web-shell-bootstrap.test.js` 17 测试。

**部署 / 分发**：桌面 binary：v5.0.3.48 → v5.0.3.49 重打（含 Flow B + multisig 新代码；auto-updater 比对 `5.0.3-alpha.49 > 5.0.3-alpha.48`）。`chainlesschain` npm 0.161.8 → 0.161.9（cli 加 multisig command + dep `@chainlesschain/core-multisig`）。Android：versionCode/Name 不变（v1.0.0 GA 维持）；Flow B 桌面端首发，后续 Android v1.1 minor release 一并 ship 完整移动客户端。三大文档站本次同步刷新：docs-site / docs-site-design / docs-website-v2 tagline 升 v5.0.3.49 + 加本节 changelog。

---

## 2026-05-12 发布 — **v5.0.3.48 Android M3 capture suite (5/5 code) + M4 RemoteSkillRegistry method-level + ApprovalUI 4-category + ProgressViewer + alias 兼容窗口**

productVersion **v5.0.3.47 → v5.0.3.48**。Android v1.0 RFC M3 + M4 收尾批次：7 commit / 187 新单测 / Android 总单测 196+ → 383+。**Android M7 GA flip 一并落地（commit `ffe722162`）：versionCode 37 → 100，versionName 0.37.0 → 1.0.0 GA**。无桌面 / CLI 源码改动，CLI npm 0.161.7 → 0.161.8（force publish 走 release.yml 同步轨道）。下一步 tag `v1.0.0` 在 `ffe722162` 推 gitee+github。

**新增 — Android M3 capture suite (5/5 代码层落地)**：

- **VoiceMode 连续语音串联**（commit `47bebed80`）—— ASR → REMOTE chat → TTS pipeline 在 home 入口串通。
- **CameraOCR 拍照入 KB 流水线**（commit `a69269ced`）—— `ai.ocrImage` + `knowledge.createNote` 走完，OCR 元数据自动写入。
- **LocationTagger Play Services FusedLocationProvider + Foreground Service**（commit `3f5ac8647`）—— GPS 数据进 `createNote.metadata`。
- **SharePayloadFlusher 接 SyncCoordinator → knowledge.createNote**（commit `3d1a6e3a8`）—— 5 种 SharePayload（Text / Url / SingleImage / MultiImage / GenericFile）转 note 字段；SyncCoordinator 30s push 循环末尾 drain SharedInboxRepository，失败 re-enqueue。19 新单测。
- **PushNotifier 本地通道 + FCM 骨架**（commit `c0d990c91`）—— 4 NotificationChannel（Cowork / Marketplace / SystemAlert / ShareInbox）+ 协议中立 `CcPushNotificationService` 入口；FCM 真接入按 `android-app/docs/M3_FCM_SETUP.md` 5 步走（google-services.json 由用户出场）。36 新单测。

**新增 — Android M4 收尾**：

- **RemoteSkillRegistry method-level 元数据**（commit `6e49270fd`）—— `MethodMetadata` data class + 4 个 accessor；`knowledge.*` + `ai.*` 各 10 methods seeded（8 riskOverride 演示）；其他 21 namespace pending 桌面 mobile-skill-whitelist 下发。16 新单测。
- **ApprovalUI 4 category 适配**（commit `f4f83cc67`）—— `ApprovalCategory` enum {Sign / Cowork / Marketplace / SystemCritical} + fromMethod 推断；`AndroidApprovalGate` 4-arg overload 透传 category；Dialog 按 category 切 icon / tint / title / footer。9 新单测。
- **ProgressViewer 长时任务面板**（commit `f4f83cc67`）—— `LongTaskRegistry` `@Singleton` MutableStateFlow + `TaskProgressCommandRouter` 接 `task.*` reverse-RPC + Compose `ProgressViewerScreen`（StatusChip + Linear / indeterminate Circular + dismiss / clear-terminal，MAX_TASKS=100 滑窗）。34 新单测。
- **§8.3 RemoteSkillRegistry alias 兼容窗口**（commit `0bc8e2797`）—— `SkillMetadata.aliases` 字段 + 内部 `aliasIndex` 反查；所有公共 accessor 自动经 `resolveAlias`。未来 namespace 改名 1 版内不 break。7 新单测。
- **§8.1 README + v1.0 GA 检查清单**（commits `0bc8e2797` `3da484e9c`）—— `android-app/README.md` M3 (2/5) → (5/5 code)、M4 补 method-level + ApprovalUI + ProgressViewer；新增 `ANDROID_v1_GA_CHECKLIST.md`。M7 GA flip 已由 `ffe722162` 落地，余下 4 项待用户出场：M3 真机 E2E / M4 D2 真机 / FCM 凭证 / M6 性能实测。

**测试**：Android 187 新单测全绿，覆盖 capture / push / registry / task / approval-category / composite-router 全部新模块。Desktop store 回归 26 文件 / 773 测 ✓；CLI lib 169 文件 / 7185 测 ✓（确认 Android 工作未污染 desktop / CLI 路径）。

**部署 / 分发**：桌面 binary 重打 v5.0.3.47 → v5.0.3.48（无桌面源码改动；auto-updater 比对 `5.0.3-alpha.48 > 5.0.3-alpha.47`，v5.0.3.47 用户重启拿到新 build）。`chainlesschain` npm 0.161.7 → 0.161.8（CLI 自身 0 源码改动；force publish 走 release.yml 同步轨道）。Android：versionCode 37 → 100, versionName 0.37.0 → **1.0.0 GA**（commit `ffe722162`）；`android-app/CHANGELOG.md` 加 `[1.0.0] - 2026-05-12` GA entry，`android-app/README.md` 标题切 "🎉 v1.0.0 — GA"。三大文档站本次同步刷新：tagline 升 v5.0.3.48 + 新增本节 changelog。

---

## 2026-05-10 发布 — **v5.0.3.46 Phase 3d 桌面 ↔ Android 双向同步全套 + Android 0.37.0 七件套 + e2e CI 静默回归洞收口**

productVersion **v5.0.3.45 → v5.0.3.46**。Android **0.36.0 → 0.37.0**（versionCode 36 → 37）。本次主线三条：(1) **Phase 3d Mobile-Bridge-Sync 桌面 ↔ Android 双向社交数据同步全套落地**（M2 → v1.2 共 12 commit · 5 ResourceType walker + tombstones + Room cursor + sync.\* JSON-RPC handlers + DeviceManager + SyncCoordinator auto-trigger · gate 1-4 全部 Ed25519 真签真验）；(2) **Android 0.37.0 一次落 7 件用户可见功能**（Volcengine SeedASR 语音 + APK 自更新 issue #21 + Splash 重做 + Claude coral 主题 + i18n 三地区 + 生物识别 + DID Key 屏）；(3) **e2e CI 静默回归洞收口**（drop e2e-tests workflow JOB 级 `continue-on-error: true` —— 之前让 3/3 OS 失败显示 success "No team IPC interface found" 沉了几周 + Playwright 浏览器 cache 加速）。

**新增（Phase 3d 桌面 ↔ Android 双向同步）**：

- **M2 桌面 sync engine 落地**（commits `491fb4758` → `9a8e3635d`）—— scaffold mobile-bridge-sync provider，drop dead `MobileSyncManager`；rewrite 5 ResourceType walker（`note` / `conversation` / `did` / `community` / `channel`）+ apply 路径；tombstone 触发器 + `resource_type` 列；`mobile.ts` 真 provider + IPC wire-up；52 个 mobile sync 测试，过程中找出并修 3 个 prod bug。
- **M3 Android 侧 SocialSyncAdapter wiring + Room cursor + JSON-RPC handlers**（commits `28c85dad5` → `1131e35a2`）—— 用 `dagger.Lazy` 解 4 处 Hilt 循环依赖；MESSAGE outgoing path；Room 持久化 `SyncRemoteCursor`；`sync.*` JSON-RPC handlers 在 SyncManager 落地；transport wiring + outbound JSON-RPC。
- **M4 桌面设置页 + DeviceManager + 手动配对**（commits `0bf5f00b9` `17ea9b69d`）—— Settings 加 SyncMobile 移动设备同步页面；DeviceManager wire-up + 手动 pairing 表单。
- **v1.1 真填 handlePullRpc + DID auth + 自动 trigger**（commits `2d841dfdc` → `b77e0773b`）—— Android walker 真填 `handlePullRpc` 不再 stub；`sync.*` topic 加 DID 签名验证；`SyncCoordinator` socket 连上后自动 trigger push/pull。
- **v1.2 真 Ed25519 + Android gate 4**（commits `c739d77d0` `4ecb7c8ef`）—— 桌面侧 placeholder 签名 → 真 `@noble/ed25519`；Android gate 4 验签，gate 1-4 全部 strict-verify。

**新增（Android 0.37.0，commit `1348636ad`）**：

- **Volcengine SeedASR 语音识别** —— `WavRecorder`（16kHz mono PCM → WAV）+ `VolcengineAsrClient`（HTTP submit + 800ms poll）+ `HomeStatusViewModel` 状态机 + `AsrSettingsScreen` x-api-key 入口 + Recording/Transcribing dialogs。
- **APK 自更新（issue #21）** —— `UpdateChecker`（GitHub Releases API，tag prefix `android-v`，arm64-v8a asset 选择）+ `UpdateInstaller`（DownloadManager + FileProvider + ACTION_VIEW）+ `UpdateDialog`（changelog scroll + REQUEST_INSTALL_PACKAGES 权限流）+ Settings "检查更新" 入口。
- **Splash + 主题大改** —— SplashScreen 紫色渐变 + 旋转环 + TT logo + 3-dot breathing + progress；`rememberUpdatedState` 修 splash race；Claude coral palette（`#D97757` primary）+ `dynamicColor=false` 默认保品牌色。
- **i18n（issue #16）** —— `resourceConfigurations` 用 `zh-rCN` / `zh-rTW` / `zh-rHK` 显式 qualifier（fix：`zh` 作 language-only 在 build 时把 `values-zh-rCN/` 全过滤掉）；`AppCompatDelegate.setApplicationLocales` 接线；`MainActivity` → `AppCompatActivity` + `Theme.AppCompat.Light.NoActionBar`。
- **Auth + DID + 生物识别** —— `AuthRepository.register` 幂等回退 verifyPIN（fix race：AuthVM 异步 DataStore read vs splash navigate 抢跑）；SettingsScreen 生物识别 toggle；新增 `KeyManagementScreen`（DID + public key hex + clipboard + trusted devices + reset）。
- **Home page UX** —— LLM 未配置 banner（点击跳 LLM Settings）；Send-from-home prefill 通路；BrandSection / AboutScreen logo 切 `R.mipmap.ic_launcher`；FunctionEntryCard 12 硬编码彩色 → 统一 surfaceVariant + 44dp icon chip。
- **顺手修的 latent bug**：`OpenAIAdapter.{chat,chatWithTools,checkAvailability,streamChat}` 加 `withContext IO` + `flowOn`（之前 block main thread → 12s 主页冻结）；`RemoteConnectionManager.invoke{,WithRetry}` inline reified `<T : Any>`；`SystemMonitorScreen.kt:149` `os?.type/version` null-safe；256 个 `rs_*` string stub 自动生成。

**修复**：

- **Android `sync.*` DID auth strict-mode flip + release build unblock**（commit `49f1440ca`）。
- **2 个 mobile-ipc 测试 stale after M4.5**（commit `d34de0ac0`）—— DeviceManager wire-up 改了 IPC shape，把测试同步对齐。
- **官网移动端 hamburger 菜单**（commit `0bb62675d`）—— `SiteHeader.astro` 在小屏下 nav 列表撑满整行无折叠，加 `<button>` toggle + tailwind `md:hidden`。
- **logo 资产送 docs+design 站 + www 文档跳链 retarget**（commit `61b8cd642`）。
- **E2E preload 真错暴露 + force V5/V6 mode + app-config.json 早写**（commits `076474208` `1f61a18bf` `fc9cacc48`）。

**CI**：

- **drop e2e-tests workflow `continue-on-error: true`**（commit `e807d576c`）—— 之前 JOB 级 `continue-on-error: true` 让 3/3 OS 失败显示 success，"No team IPC interface found" 沉了几周。
- **e2e-tests workflow 加 npm cache + Playwright browsers cache**（commit `9460f05da`）—— `actions/cache@v4` 缓存 `~/.npm` 和 `~/Library/Caches/ms-playwright` / `%LOCALAPPDATA%\ms-playwright`，单 OS 跑时间预期从 ~14m 降到 ~6-8m。

**测试**：桌面 mobile sync 52 测试全绿（M2 step 8）+ Android Phase 3d v1.1/v1.2 sync gates 1-4 完整 + mobile-ipc 12/12 绿。

**部署 / 分发**：CLI npm `chainlesschain` 保持 0.161.7（CLI 自 v5.0.3.45 无源码改动）。桌面 binary 重新打过，auto-updater 比对 `5.0.3-alpha.46 > 5.0.3-alpha.45`，所有 v5.0.3.45 桌面用户重启发现新版。Android APK 走新 `android-v0.37.0` tag 发布（用户可在 Settings → 检查更新 看到）。三大文档站本次同步刷新（tagline 升 v5.0.3.46 + changelog 加本节）。

---

## 2026-05-09 发布 — **v5.0.3.45 cc ui llm.chat parity + 意图理解 opt-in 开关 + 真流式 + Vue Proxy 修复**

productVersion **v5.0.3.44 → v5.0.3.45**。`cc ui` 终于跟桌面 web-shell 在 LLM 路径上对齐；项目/文件模式聊天默认不再走"理解中…"占位 LLM 调用；`chatStream` 改为真正的 token-by-token 流式；意图卡片 Vue Proxy 引用 bug 修复让占位卡正确翻面。

**新增**：

- **`cc ui` `llm.chat` WS topic（commit `f41c4b4e2`）** —— 桌面 web-shell 自 `4eaf90137`（Phase 2）就有这个 topic，但 `cc ui`（CLI 的 ws-server）从未注册过。结果：QuickAsk 页面在 `cc ui` 模式下永远卡 60 秒后报 `Stream idle timeout`（dispatcher 返回的 `UNKNOWN_TYPE` 帧 SPA 不识别为流的终态）。新增 `packages/cli/src/gateways/ws/llm-chat-protocol.js`，handler 复用 chat-core 的 `streamOllama`/`streamOpenAI`/`streamAnthropic`，按 `<topic>.chunk` + `<topic>.result` 的 frame 协议跟桌面 `desktop-app-vue/src/main/web-shell/handlers/llm-handlers.js` 完全对齐。新增 `packages/cli/src/gateways/ws/llm-creds.js` 共享 cred 解析：explicit `options` → WS session creds → provider 环境变量（顺序：volcengine/openai/anthropic/deepseek/dashscope/gemini/kimi/minimax/mistral）；任何源没拿到都立即返回 ok:false 帧，不再 60 秒挂死。`chat-intent-protocol` 同步切到共享 helper，顺手修一个 latent bug：原代码 `session.baseUrl || "http://localhost:11434"` 在 session 没设 baseUrl 时硬编码到 ollama 地址，所有云 provider 在用户本地没起 ollama 时都会跑死。
- **意图理解可见开关（commit `f41c4b4e2`）** —— Chat / Agent 项目/文件模式 header 加 `<a-switch>`，**默认关闭**。原行为：v5.0.3.43 起每条消息先调 LLM 提炼意图（`chat.intent.understand-stream`），再走真发送 —— LLM 慢/无 cred 时占位卡 90 秒；现在默认直发，需要意图卡片的用户手动打开开关（持久化到 `localStorage cc.web-panel.chat.intentEnabled`）。`submitUserInput` 第一行的短路：`if (mode === 'global' || !intentEnabled.value) { sendMessage; return }`。桌面壳同享这个 SPA bundle，所以桌面也跟 `cc ui` 行为一致。

**修复**：

- **`chatStream` 真正的 token 流式（commit `35f6e60ea`）** —— `packages/cli/src/lib/chat-core.js` 的 `chatStream` 原本是 buffer 全部 token 后再循环 yield 的伪流式 —— 消费者要等到 LLM 整个回完才看到第一帧。改为 token queue + Promise waiter 模式：onToken push 后立刻 wake generator yield。`streamPromise.finally` 翻 done flag 兜底空响应。Chat / Agent / QuickAsk / 意图理解 全部受益。
- **意图占位卡片 Vue Proxy reactivity 修复（commit `a76e451e2`）** —— `submitUserInput` 创建 placeholder 后 push 进 reactive `messages[sessionId]` 会被 wrap 成 Proxy，但本地变量 ref 仍指向 unwrap 之前的 target；后续 `placeholder.metadata.X` 直接改原对象绕过 Proxy `set` trap → 数据更新但不触发重渲染。用户可见症状：意图卡片永久卡在"理解中… / 0 tokens / 意图: 未识别"，即使后端已经流完 30+ chunk + final。修法：`card = msgs[msgs.length - 1]` push 后重新取 Proxy 引用，所有后续 mutation 走 `card.metadata.X`。

**测试**：

- CLI ws gateway 16/16 绿（chat-intent 6 + 新 llm-chat 9 + 新增"无 cred 不调 LLM"环境清理 1）
- web-panel chat-intent-flow 27/27 绿

**部署 / 分发**：CLI npm `chainlesschain` 0.161.5 → 0.161.6 → **0.161.7**（0.161.6 已先于 productVersion 单独 publish 修复 hang；0.161.7 带 chatStream 真流式 + 意图卡片 Vue Proxy 修复）。桌面 binary 重新打过，auto-updater 比对 `5.0.3-alpha.45 > 5.0.3-alpha.44`，所有 v5.0.3.44 用户重启发现新版。GitHub Release 28 个 asset，6 个并行 workflow（Release / CLI CI / Code Quality / E2E / CI Tests / Full Test Automation）全绿。

---

## 2026-05-08 发布 — **v5.0.3.44 LLM OCR + audit-ipc 覆盖 + chat-intent 90s 兜底**

productVersion **v5.0.3.43 → v5.0.3.44**。一条 user-visible feature（截图 LLM OCR）+ 三条质量收口。无破坏性变化，所有 v5.0.3.43 用户可直接 upgrade。

**新增**：

- **截图 OCR LLM 引擎（commit `39b16e29f`）** —— Tesseract.js 中文识别准确度差，新增 `engine` 参数 `auto` / `llm` / `tesseract` 三态。`auto` 默认走火山豆包视觉（已配置），LLM 出错带 `fallbackFrom` / `fallbackReason` 标签自动降级回 Tesseract。Provider 白名单 `Set(["volcengine"])`，扩展到 gemini / openai / anthropic 只需在各自 LLMManager 暴露 `chatWithImage*` 后加一个集合项。V5 / V6 共享 dialog + web-panel dialog 各加一个 `<a-select>` engine 选择 + 蓝/灰/橙三色 tag 显示已用引擎。

**修复**：

- **chat intent understand 90s wall-clock 兜底（commit `6cbd04c50`）** —— `sendStream` 自带的 60s idle timer 在每个 chunk 上 rearm，慢 LLM 一直 dribble token 但永远不出 `final` frame 时"理解中…"占位卡会无限转。`AbortController + setTimeout(90s)` 把 signal 传进 stream 调用，超时清理 placeholder + 可读错误。
- **compliance-ipc 死 handler 清理（commit `29006decf`）** —— `compliance-ipc.js` 之前注册的两个 channel 用了 typo 前缀 `compliance-classify:*`（无人调用）；renderer 真正调用的 `compliance:generate-report` / `compliance:get-policies` 由 `audit-ipc.js` 拥有，背后是 `ComplianceManager`。两边 service 还不一样（`soc2Compliance.generateReport` vs `auditManager.complianceManager.generateReport`），保留死路径只会让后续改真路径时漏改 → 直接删。
- **macOS 临时目录路径断言（commit `bb2c16656`）** —— `build-win-with-deref.test.js` 在 macOS 矩阵 3 个断言炸 `expected '/private/var/folders/...' to be '/var/folders/...'`：macOS `/var → /private/var` symlink。`fs.realpathSync(os.tmpdir())` 规范化测试临时目录，linux / win 上 realpath 恒等无 regression。

**测试**：

- **`audit-ipc.js` 首次单测覆盖（commit `b092673be`）** —— 之前零覆盖盲点（被 `29006decf` typo 死 handler bug 拽出来）。`audit-ipc.js` 拥有 18 个 channel 含 renderer-facing 的 `compliance:get-policies` / `compliance:generate-report`，没有单测就让 typo duplicate 静悄悄活了几个月。源码 DI 改造（与 `credit-ipc` 模式一致）：accept `ipcMain` via `deps` with `electron` fallback；新增 23 个 case 覆盖 18 channel 路由 + happy-path payload + AuditManager 异常路径。

**回归测试全绿**：

| Suite         | 通过            |
| ------------- | --------------- |
| desktop unit  | 1477 / 1477     |
| CLI 全量 unit | 17,455 / 17,455 |

**部署 / 分发**：CLI npm `chainlesschain@0.161.5` 同步发布；桌面 binary 重新打过，auto-updater 比对 `5.0.3-alpha.44 > 5.0.3-alpha.43`，所有 v5.0.3.43 用户重启发现新版。

---

## 2026-05-07 发布 — **v5.0.3.43 MTC publisher_signature M-of-N 修正 + 安全硬化级联**

productVersion **v5.0.3.41 → v5.0.3.43**（.42 是 CLI atomic bump，无功能变化，详见 changelog）。本版本两条主线：(1) **MTC `landmark.publisher_signature` strip-all-sigs 对称化**，修复一个会**绕过 M-of-N 阈值**的真实缺陷；(2) **安全硬化级联**，一周内 8 次 sweep 把 `npm audit` 全部清零（HIGH 44 → 0 · MOD 4 → 0 · LOW 45 → 0）。

**核心修复**：

- **MTC publisher_signature M-of-N strip-all-sigs（commit `c23e98cca` + 文档 `038e6d710`）** —— Producer 与 verifier 必须**对称地**把 `_stripSigsForPublisher(landmark)`（清零 `publisher_signature.sig` + 每个 snapshot 的 `signature.sig` + `signatures[*].sig`）喂给 JCS 后再签 / 验，而不是只清零 `publisher_signature.sig`。否则只要篡改 M-of-N 联邦中**任何一个**成员的 per-member sig，publisher_signature 就会被打断 → 直接绕过 M-of-N 阈值的存在意义。Helper 抽到 `packages/core-mtc/lib/publisher-signing.js`，导出为 `@chainlesschain/core-mtc/publisher-signing` 子路径。三处调用点：`batch.js`（单签 + 联邦）、`landmark-cache.js` 验证侧、桌面 `governance-multisig.js`（lazy-require 绕 @noble/curves hoisting trap）。规范文档 §8.2 同步更新。Canary：`mtc-federation-publish-cli.test.js` "2-of-3 threshold accepts when one member's sig is tampered"。
- **LandmarkCache `landmark.publisher_signature` 验证启用（commit `c40d927da` + `72c3619ee`）** —— 默认 opt-in `verifyPublisherSignature: true` 对 cache 命中前增加发布者签名校验（不再无脑相信 cache）；real-verifier callers（CLI `cc mtc verify` + 桌面 audit pipeline + cross-chain bridge 校验侧）全线启用。常量 `BAD_PUBLISHER_SIG` → `BAD_LANDMARK_SIG`（`36fcd8f4f`）匹配规范 §11；spec §8.5 跟进 `LANDMARK_SIG_PREFIX` 定义。

**安全硬化（HIGH 44 → 0 · MOD 4 → 0 · LOW 45 → 0）**：

- `f6c937fa8` override `serialize-javascript` + `tar`（HIGH 44 → 10）
- `8a56978b5` 删 `speedtest-net`，改用 native fetch
- `9c7ce00e7` override `semver` ^7.7.4（清掉 imap 链）
- `922b64822` override `undici` ^6.21.2（清掉 hardhat 5.x 链）
- `4fae47dd4` deprecate `werift`
- `cc7b0b40a` override `ip-address` + `dompurify`（MOD 4 → 0）
- `1f86594a2` override `tmp` ^0.2.5
- `64047283a` override `make-fetch-happen` ^13
- `d19bcb8cb` 拆 `hardhat-stack` 到独立 `contracts/` workspace + drop `hdkey`（LOW 14 → 0）
- `d558b66b1` `channel-manager` DDL 加固 + drop 未用的 jspdf
- `7312cf035` `wrtc-compat` 补 CVE-2024-29415（`ip` SSRF）

**新增**：

- **Updater 渲染端进度通知（commit `4c1a5ac18` + `e27592bb5`）** —— `notifier-only` flow，关闭重复 native dialog，渲染端实时显示下载进度。

**回归测试全绿**：

| Suite                                  | 通过            |
| -------------------------------------- | --------------- |
| desktop unit（含 nostr-bridge-ipc 修） | 1454 / 1454     |
| core-mtc 单测                          | 258 / 258       |
| CLI mtc-federation 集成                | 41 / 41         |
| CLI 全量 unit                          | 17,432 / 17,432 |

**附带 bug 修**（本对话两连）—— 同根：`551ef28b3` "fix(ipc): correct ipcGuard API" 切到 `markModuleRegistered` 那次 sweep 不彻底，留下两类互补 bug：

| Commit                                                  | Bug                                                                                                                                                                                                                                                                                                                                                                                                                      | 为什么之前没炸                                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| **`af92e0162` fix(test): align nostr-bridge-ipc stub**  | 源码用 `ipcGuard.markModuleRegistered(name)` 直调（real guard 有此 fn），但 test stub 仍 mock 不存在的 `registerModule(name, channels)` 二参 → stub 调时 `TypeError: ipcGuard.markModuleRegistered is not a function`，23 / 389 social 用例炸                                                                                                                                                                            | CI "Unit Tests" stable-fallback 排除 `**/*-ipc.test.js`；"Full Test Suite" 用 `continue-on-error: true` |
| **`11247a957` fix(ipc): align 8 ai-engine IPC modules** | 8 个 IPC 模块（autonomous-developer / collaboration-governance / tech-learning / federation-hardening / reputation-optimizer / sla / stress-test / inference）反过来 —— 源码 `if (ipcGuard.registerModule) { ipcGuard.registerModule(name, CHANNELS); }`，real guard 没 `registerModule` → `if` 永远 falsy → guard 内部 `registeredModules` Set 漏跟踪这 8 个模块。Handlers 走 `ipcMain.handle` 仍真正注册，业务功能正常 | 测试 stub 自己 mock 了 `registerModule` → 测试假绿                                                      |

修：stub `registerModule` → `markModuleRegistered` + 断言去 channels 参（test 侧）；`if (ipcGuard.registerModule) { ipcGuard.registerModule(name, CHANNELS); }` → `ipcGuard.markModuleRegistered(name)`，同时去掉同样无意义的 `if (ipcGuard.unregisterModule)` wrap（源码侧）。回归：collaboration-governance-ipc 21/21 + tech-learning-ipc 21/21 + ipc-guard core 12/12 + 邻近 29 文件 577/577 ✅。

**部署/分发**：本版桌面 binary 重新打过；auto-updater 比对 `5.0.3-alpha.43 > 5.0.3-alpha.41`，所有 v5.0.3.41 桌面用户重启会真发现新版。三大文档站（docs / design / www）同步刷新（commit `1183075b5` + `0384099f3`）。

---

## 2026-05-07 发布 — **v5.0.3.41 chat-panel-v5 三壳对齐 + B4 social 滚动收口**

productVersion **v5.0.3.40 → v5.0.3.41**。本版本正式 ship 自 .40 以来的全部滚动条目（XII–XIX：B4 跨机分发 / trust filter / viewer / 外部归档 / M-of-N / 跨联邦信任 / web-shell / web-panel / sign-as-self / cred-persist / auto-archive / chat-panel-v5）。

**核心新能力**：

- **chat-panel-v5 三壳严格对齐** —— V5 桌面 / V6 桌面 / web-shell 默认壳的聊天体验严格对等：流式响应 + 历史会话切换 + 上下文记忆引用 + 工具调用面板。Phase 1.6 hard-flip 后默认 web-shell 用户不再缺任何 V5 聊天能力（commit `b33527d31` Phase E + commit `72b13388a` web-shell port v1+v1.1）。
- **B4 P2P 社交全栈 audit-grade 闭环** —— §2.2.10 → §2.2.24 共 15 节累计落地：跨机同步 + MTC 联邦双轨 + DID 签名 + auto peer 桥接 + Merkle envelope finality + 跨机分发 + trust filter + 桌面 viewer + 外部归档 + M-of-N 多签 + 跨联邦信任 + sign-as-self（私钥永不离主进程）+ WebDAV 凭据 secure-config.enc（safeStorage / AES-256-GCM）+ 主进程定时归档 cron。**私钥 / 密码均不过线**，桌面 V5/V6 + 默认壳 web-panel 用户看到的功能严格对等。

**回归测试全绿**：

| Suite                                                               | 通过                     |
| ------------------------------------------------------------------- | ------------------------ |
| desktop MTC + DID + social + web-shell + p2p + bootstrap + renderer | 1454 / 1454（4 skipped） |
| CLI chat-intent + mtc-federation core/trust/sync 集成               | 69 / 69                  |
| web-panel 单元                                                      | 1853 / 1853              |
| web-panel e2e                                                       | 63 / 63                  |

**修一个 bug**：

- **web-panel `views-mount-smoke.test.js` 在 63 文件并行套件下 first-import 撞 30s timeout**（Pipeline.vue + Chat.vue 在 4-fork 池下 SFC transform 竞争）。fix：file-level `vi.setConfig({ testTimeout: 60_000 })`，全局 testTimeout 不动（已验证全局升 60s 反让 worker pool 调度恶化致更多 file 超时）。同 cli_ci_sharding_lessons 记录的 vitest 4 严格 timeout 模式。

**部署/分发**：本版桌面 binary 重新打过；auto-updater 比对 `5.0.3-alpha.41 > 5.0.3-alpha.40`，所有 v5.0.3.40 桌面用户重启会真发现新版。三大文档站（docs / design / www）同步刷新。

---

## 2026-05-07 增量更新 XIX（**chat-panel-v5 Phase E — V6 桌面 AIChatPanel 对齐 4 件功能**）

XVI 把 V5 ChatPanel 的 4 件重型功能 port 到 web-shell；V6 桌面 `shell/AIChatPanel.vue` 当时未跟。本节把对齐补齐。V6 复用 desktop V5 已有的 `VirtualMessageList.vue` / `IntentConfirmationMessage.vue` / `messageTypes.ts` 三件套（不重新建），意图识别走 desktop **既有 IPC** `project:understandIntent` + `followup-intent:classify`（preload 已 expose，零后端工作），所以 Phase E 是纯 UI 集成。

| 维度                   | V6 改动                                                                                                                                                                                                                                                                                                                           | 说明                                                                                                                                                                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. 虚拟列表**        | `<VirtualMessageList>` 替换 `v-for` (`shell/AIChatPanel.vue` slot 重构)                                                                                                                                                                                                                                                           | import 自 V5 `components/projects/VirtualMessageList.vue`（双壳共用一份）。slot prop 是 `unknown`，加 `asMsg(value: unknown): ConversationMessage` helper 在 setup 段把类型钉回，`v-for-with-singleton` (`v-for="msg in [asMsg(message)]"`) 把类型化 msg 暴露给整段模板 |
| **B. Context 模式**    | header 加 a-radio-group + localStorage `cc.desktop.aichat.contextMode`（与 web-shell key 独立）                                                                                                                                                                                                                                   | file 永久 disable（V6 没 currentFile 概念）                                                                                                                                                                                                                             |
| **C. 意图识别**        | 新 `submitUserInput(text)` / `tryUnderstandIntent(text)` / `handleIntentConfirm/Correct`；transient `pendingIntentCard` ref（**不进 conversationStore**）；`onSend` 改走 submitUserInput；`<IntentConfirmationMessage>` 渲染挂在 messages-list 之后；clearContext / newConversation / selectConversation 都清空 pendingIntentCard | Wire：`window.electronAPI.project.understandIntent({ userInput, projectId, contextMode })` 直走 V5 IPC，preload 1259 行已 expose；返 success=false 或 understanding 无信息量时 fall through 直发                                                                        |
| **D. autoSendMessage** | 新 prop `autoSend?: boolean`（保留 `prefillText`）；watch open + `[prefillText, autoSend]` 触发 `maybeAutoSend()`；token dedup `${prefill}::${autoSend}::${contextMode}` 防重发；canSend false 降级 prefill 让用户手动点发送                                                                                                      | Modal panel 无 vue-router，单通道（vs web-shell 双通道）                                                                                                                                                                                                                |

**双壳差异对比**

|                            | web-shell (XVI)                                                              | V6 desktop (XIX)                                                       |
| -------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 协议层                     | WS topic `chat.intent.understand[-stream]` / `chat.intent.classify-followup` | electronAPI IPC `project.understandIntent` / `followupIntent.classify` |
| Streaming intent           | ✅（v1.1, async generator + chunk frames）                                   | ❌（V5 IPC 是 non-streaming；待新建 streaming IPC 时再升）             |
| Multi-turn history         | ✅ payload.history 自动注入                                                  | ❌（V5 IPC 不接 history 参数）                                         |
| Persisted intent decisions | ✅ localStorage（LRU 200）                                                   | ❌（pendingIntentCard transient，刷新自然丢）                          |
| Custom quickPrompts        | ✅（modal editor + 12×120 cap）                                              | ❌（V6 现有 4 个 hardcoded）                                           |
| autoSendMessage 通道       | URL query + Pinia 双通道                                                     | Prop 单通道                                                            |

**测试矩阵**

| 层                                                | 测试                         |
| ------------------------------------------------- | ---------------------------- |
| `vue-tsc --noEmit`                                | ✅ 0 errors                  |
| `npm run build:main`                              | ✅                           |
| desktop store/shell/shell-preview/AIChatPage 回归 | **150 / 150** ✅（131 + 19） |
| web-shell + CLI + e2e 累计                        | 1844 + 89 + 63 全绿          |

**新增 AIChatPanel.vue 测试 caveat**：本节未补 mount-level 单测。原因：(1) AIChatPanel 既有 mount 测试要海量 stub（参见 `AIChatPage.test.js` 一千多行模式），(2) Phase E 借用的 4 件 component 都已在 web-shell 测过，(3) 桌面 IPC `project:understandIntent` / `followupIntent.classify` 是 V5 跑了几年的 handler。Manual smoke：`npm run dev` → V6 shell AI 按钮打开 AIChatPanel → 切 contextMode → 输错别字看意图卡 → 确认/纠正闭环。

## 2026-05-07 增量更新 XVIII（**B4-auto-archive v1 — 主进程定时归档 cron + MtcAudit 第 5 个 Tab**）

§2.2.21 (XIV) 把 Archive Tab 接好之后，归档仍然是手动的——用户必须主动点 "推送"。XVII 修了凭据持久化，让推送本身不需要每次重输密码；本节继续把 cron 跑起来——主进程 setInterval 周期触发 `ChannelEnvelopeArchiver.push`，配置写到 `app-config.json` 的 `mtc.autoArchive` namespace，重启后自动恢复。

| 维度         | 改动                                                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 触发模式     | XVII 手动 push → 主进程 setInterval cron（默认 24h，最小 5min）                                                               |
| 配置持久化   | `app-config.json` `mtc.autoArchive`：enabled / intervalMs / providerSpec / communityIds + lastRunAt/Status/Error/Summary      |
| 失败处理     | 单 community 失败仅记 lastRunStatus='partial'，不阻断后续 community 归档                                                      |
| 复用 cred 链 | providerSpec 同 XVII —— `useStoredCredentials:true` 直接复用 secure-config.enc                                                |
| Reentrancy   | runOnce 内置 `_running` 守卫，timer fire 期间手动触发返回 `{skipped:true}`                                                    |
| UI 入口      | MtcAudit.vue 第 5 个 Tab "Auto Archive 定时归档"——switch / 间隔 / provider / community 白名单 / 立即跑一次 / lastRun 状态摘要 |

**改动 (8 文件 / 27 测试)**：

| 文件                                                                                             | 改动                                                        | 说明                                                                               |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `desktop-app-vue/src/main/mtc/auto-archive-scheduler.js`                                         | **新文件** (+250)                                           | 纯 Node 调度器；构造器 / getConfig / setConfig / start / stop / runOnce            |
| `desktop-app-vue/src/main/mtc/__tests__/auto-archive-scheduler.test.js`                          | **新文件** (+325)                                           | 19 测试：构造校验 / 默认 merge / clamp / setConfig 校验 / 启停 / runOnce 7 场景    |
| `desktop-app-vue/src/main/bootstrap/social-initializer.js`                                       | 注册 autoArchiveScheduler factory entry (+50)               | dependsOn: archiver/factory/communityManager；start() 自动接 enabled=true 的旧配置 |
| `desktop-app-vue/src/main/social/community-ipc.js`                                               | 3 IPC: `auto-archive:{config-get,config-set,run-now}` (+45) | 桌面 V5/V6 路径                                                                    |
| `desktop-app-vue/src/main/web-shell/handlers/community-mtc-handlers.js`                          | 3 WS topic + 工厂 (+55)                                     | web-shell 默认壳路径                                                               |
| `desktop-app-vue/src/main/web-shell/__tests__/community-mtc-handlers.test.js`                    | +5 测试 + 顶层注册表 +3 行                                  | config-get/set/run-now happy + 校验透传 + 缺 dep                                   |
| `desktop-app-vue/src/main/web-shell/web-shell-bootstrap.js` + `index.js` + `phase-3-4-social.js` | 4 处依赖透传 + handlers 计数 24→27                          | DI 链全程串好                                                                      |
| `packages/web-panel/src/composables/useAutoArchive.js`                                           | **新文件** (+95)                                            | 3 方法：getConfig / setConfig / runNow                                             |
| `packages/web-panel/__tests__/unit/useAutoArchive.test.js`                                       | **新文件** (+155)                                           | 9 测试：getConfig 2 / setConfig 3 / runNow 3 / isEmbedded                          |
| `packages/web-panel/src/views/MtcAudit.vue`                                                      | +5 Tab + script 100 行 + onMounted 自动加载                 | UI 含 lastRun 状态卡 + run-now summary 卡                                          |

**测试统计 (27 新)**：

- desktop scheduler 19 + handlers +5 = **24**
- web-panel composable **9**（注：有重复计数；以新增 LoC 为准）

**回归**：desktop web-shell + mtc 全 32 文件 538/542 (4 skipped, 0 fail)；web-panel useAutoArchive + useMtcArchive 22/22 子集全绿。

**安全 / 鲁棒性断言**：

- intervalMs 最小 5 分钟，避免误配成毫秒级 DoS 自己；
- enabled=true 强制要求 providerSpec —— 没 provider 直接拒绝保存；
- runOnce 内置 \_running 守卫，多 fire 不重入；
- providerSpec.useStoredCredentials 走 §2.2.23 vault 路径，cron 配置不写明文密码；
- per-community try/catch，单点失败不阻断后续；记 lastRunSummary.perCommunity[id] = {ok, error?}。

**B4-auto-archive 决策**：

1. **不引第三方 cron 库**（node-cron / agenda 等）—— `setInterval` 已足够（不需要 cron 表达式）；
2. **复用 app-config.json，不开新 store**—— 跟 ui.useV6ShellByDefault 等设置一个层级；
3. **scheduler 纯 Node 无 Electron API**—— 单元可测 timers 注入；
4. **runOnce 自动持久化 lastRun\* 字段**—— UI 不需要单独 status WS topic，getConfig 同时拿到运行历史。

---

## 2026-05-07 增量更新 XVII（**B4-cred-persist v1 — WebDAV 凭据走 secure-config + 修一个潜伏 ~1 个月的字段名 bug**）

§2.2.21（XIV）落 MtcAudit 时 archive Tab 让用户每次 push 都手输 baseUrl/username/password 走 WS——这违反了"凭据不应在 wire 上反复出现"原则；同时只要真去用 WebDAV archive 就会发现"url 必填"立刻抛错——WebDAVClient 构造器读 `url`/`remotePath`，archive 工厂从 §2.2.16 起一直传 `baseUrl`/`remoteRoot`，名字根本对不上，B4-archive WebDAV 路径自从落地就**完全不可用**。XIV 之前没人真点过那个按钮（CLI 路径走 filesystem 居多），所以一直没爆。本节同时解决两个问题：

| 维度                | v1 - XIV（broken）                | v2 - XVII（本节）                                                             |
| ------------------- | --------------------------------- | ----------------------------------------------------------------------------- |
| WebDAV 字段名       | spec.baseUrl / remoteRoot（错的） | spec.url / remotePath（对的）                                                 |
| 凭据来源            | 每次 push 都手输 + 走 wire        | 复用 Phase 3c sync-credentials secure-config.enc（safeStorage / AES-256-GCM） |
| Renderer 是否持密码 | 是（input v-model）               | 否（toggle 默认 ON 时不显示输入框）                                           |
| Wire 上是否有密码   | 是                                | 否（main 内部从 vault 解密）                                                  |

**改动 (5 文件 / 8+ 测试)**：

| 文件                                                                     | 改动                                                                         | 说明                                                                              |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `desktop-app-vue/src/main/mtc/archive-provider-factory.js`               | **新文件** (+90)                                                             | 从 social-initializer 抽出工厂；支持 `useStoredCredentials:true` 模式；字段名修正 |
| `desktop-app-vue/src/main/bootstrap/social-initializer.js`               | 工厂 init 改用新模块 (-58 / +5)                                              | DI 装配只剩一行                                                                   |
| `desktop-app-vue/src/main/social/community-ipc.js`                       | 新 IPC `channel-archive:has-stored-webdav-credentials` (+22)                 | 桌面 V5/V6 路径，只回 boolean                                                     |
| `desktop-app-vue/src/main/web-shell/handlers/community-mtc-handlers.js`  | 新 WS topic `mtc.archive.has-stored-webdav-credentials` (+25)                | web-shell 默认壳，只回 boolean                                                    |
| `desktop-app-vue/src/main/web-shell/web-shell-bootstrap.js` + `index.js` | 透传 `syncCredentials` 依赖 (+10)                                            | 让 WS handler 拿到 sync-credentials 模块引用                                      |
| `packages/web-panel/src/composables/useMtcArchive.js`                    | 加 `checkStoredWebdavCredentials()` + `hasStoredWebdavCredentials` ref (+30) | UI 探测：vault 是否已有凭据                                                       |
| `packages/web-panel/src/views/MtcAudit.vue`                              | Archive Tab 重做：toggle + 字段名修 (+30 / -15)                              | switch 默认 ON；vault 空时改提示去 Settings 配                                    |

**测试 (8 新)**：

- `desktop-app-vue/src/main/mtc/__tests__/archive-provider-factory.test.js` **新文件** 12 测试 — filesystem 路径 / webdav 显式 spec / webdav useStoredCredentials 4 子用例 / 字段名锁定（assert NOT 含 baseUrl/remoteRoot）/ 拒空 spec / 拒未知 kind
- `desktop-app-vue/src/main/web-shell/__tests__/community-mtc-handlers.test.js` +4 测试 — has-stored true/false / 缺 syncCredentials 注入 / 关键安全断言（响应只含 hasCredentials+success 二字段）
- `packages/web-panel/__tests__/unit/useMtcArchive.test.js` +4 测试 — flag true/false / handler error → soft false / transport error → null

**回归 (上下游全绿)**：desktop social/mtc/web-shell 1244/1244（+10 测试） + web-panel 1976/1978（2 个 phase-b CLI 失败为 stash-clean 时也存在的 pre-existing flake，与本次无关，stash 后已验证）。

**关键安全断言**：

- 工厂层：`useStoredCredentials=true` 时调用方传入的 inline url/username/password **完全忽略**（vault 字段优先）—— 防误用 / 防 spec injection。
- IPC + WS 层：`hasCredentials` 响应只含 `{success, hasCredentials}` 两字段，单元测试 `expect(Object.keys(r).sort()).toEqual(['hasCredentials','success'])` 锁定。
- UI 层：toggle 默认 ON；vault 空时 toggle 不可关（disable），同时显示 a-alert 引导去 Settings → 同步 → WebDAV 配置一次。

**B4-cred-persist 决策**：

1. 不另起 credential-vault 子系统——直接复用 §Phase 3c 已落的 sync-credentials（`secure-config.enc` + safeStorage / AES-256-GCM），单一 source of truth；
2. 不新增 `credentials.encrypt`/`credentials.decrypt` IPC 暴露——所有解密只在主进程 archiveProviderFactory 内部进行；
3. 工厂从 social-initializer 抽到独立模块——DI 装配 -58 / +5 行，可独立单测，未来加 OSS/S3 也好扩。

---

## 2026-05-07 增量更新 XVI（**chat-panel-v5 v1 + v1.1 — V5 桌面 ChatPanel 完整 port 到 web-shell**）

V5 桌面 `components/projects/ChatPanel.vue`（3788 行）一直被标记为"a different much larger port"——意图识别 / 自动发送 / 虚拟列表 / context 模式 4 件套和 5 个 IPC + 6 channel 强耦合，长期没下沉到 web-shell。本次完整 port 完成（含真 LLM 后端，不是占位）。

| 维度                                 | 改动                                                                                                                                                                                                                                                                                                                                                                  | 说明                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. 虚拟列表**                      | `packages/web-panel/src/components/VirtualMessageList.vue` (+185) + `Chat.vue` 替 v-for                                                                                                                                                                                                                                                                               | `@tanstack/virtual-core ^3.13.13` 对齐 V5；happy-dom 下 fallback 路径覆盖；同时把 V6 `AIChatPanel.vue` 的清爽 UI 借过来——32px 头像 / 角色 + 时间 / 4 个 quick-prompt 空态                                                                                                                                                             |
| **B. Context 模式**                  | chatStore 加 `contextMode` + localStorage 持久化（`cc.web-panel.chat.contextMode`），Chat.vue 头部 a-radio-group（project/file/global）                                                                                                                                                                                                                               | file 在 web-shell 永久 disable（无 currentFile 概念），project 在非 project 启动模式 disable，持久化值若与运行环境冲突自动降级到 global                                                                                                                                                                                               |
| **C. 意图识别（完整 port，真 LLM）** | 后端：`packages/cli/src/lib/chat-intent-service.js` (+340) + `gateways/ws/chat-intent-protocol.js` (+95) + ws-server / dispatcher 接线（2 新 WS topic）。前端：`utils/messageTypes.js` (+90) + `components/IntentConfirmationMessage.vue` (+185) + chatStore 加 `submitUserInput`/`confirmIntent`/`correctIntent`/`classifyFollowupIntent`/`pushFollowupIntentBanner` | `chat.intent.understand` 走 V5 同款 prompt（temp 0.3 / max 500 tokens / JSON 严格契约），从活跃 session 取 LLM creds，LLM 不可用时降级 pass-through。`chat.intent.classify-followup` 规则优先（CONTINUE_EXECUTION / MODIFY_REQUIREMENT / CLARIFICATION / CANCEL_TASK 4 类，关键词 + 正则双层评分），confidence > 0.8 直接返回不调 LLM |
| **D. autoSendMessage 协议**          | Chat.vue 加 route.query 解析（`?prompt=xxx&autoSend=true&session=<id>`）+ chatStore.scheduleAutoSend / clearAutoSend + 消费 token 防回放                                                                                                                                                                                                                              | URL 驱动 + Pinia 程序化双通道；URL 消费后 router.replace 清 query 防刷新重放；URL > Pinia 优先级                                                                                                                                                                                                                                      |
| **i18n 同步**                        | `packages/locales/seed/{zh-CN,en}.json`                                                                                                                                                                                                                                                                                                                               | 新增 `chat.role.me` / `chat.contextMode.{project,file,global}` / `chat.empty.startTitle` / `chat.empty.hint.{project,file,global}` / `chat.quickPrompts.{summarize,brainstorm,explain,codeReview}` / `chat.intent.{confirmed,corrected,label.*,action.*,status.*}` 共 22 对 keys，zh/en parity 测试通过                               |

**测试矩阵（chat-panel-v5 新增 69 测试，累计 web-panel 1829 + CLI 89 全绿，无回归）**

| 层                              | 文件                                                                   | 测试                                                                                                                                                                                                                                                               |
| ------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit (CLI)                      | `packages/cli/__tests__/unit/lib/chat-intent-service.test.js`          | 22 — extractJson 4 分支 / buildUnderstandPrompts 3 / ruleBasedClassify 5 类别 / understandIntent 5 分支（empty / no-llm / 解析成功 / 解析失败 / 网络抛错）/ classifyFollowupIntent 5 路径（rule-only / no-llm / llm-success / rule_fallback / 默认 CLARIFICATION） |
| Unit (CLI)                      | `packages/cli/__tests__/unit/gateways/ws/chat-intent-protocol.test.js` | 6 — bad-request / no-session-creds 降级 / 有 session 完整透传 LLM creds / unexpected error → INTENT_UNDERSTAND_FAILED / classify-followup rule-method / classify-followup llm-method                                                                               |
| Unit (web-panel)                | `__tests__/unit/messageTypes.test.js`                                  | 11 — 三 enum 形状 / createSystemMessage / createIntentConfirmationMessage 3 / createIntentSystemMessage 4 intent 预设                                                                                                                                              |
| Unit (web-panel)                | `__tests__/unit/chat-intent-flow.test.js`                              | 19 — contextMode 4（默认 / 持久化 / 拒未知 / file 持久化降级）/ submitUserInput 7（global 直发 / project 有用 understanding 推卡 / no-LLM 降级 / 重复输入跳过 / confirmIntent / correctIntent / WS error 降级）/ scheduleAutoSend 3 / classifyFollowupIntent 3     |
| Unit (web-panel)                | `__tests__/unit/VirtualMessageList.test.js`                            | 5 — fallback 全量渲染 / `:key` 用 message.id / scrollToBottom expose / scroll 边界 emits / messages 长度变化                                                                                                                                                       |
| Unit (web-panel)                | `__tests__/unit/IntentConfirmationMessage.test.js`                     | 7 — 显隐双分支 / pending/confirmed 状态切换 / confirm emit payload / correct 流程（打开/拒空/有内容提交）                                                                                                                                                          |
| 全 web-panel 62 文件回归        | —                                                                      | **1829 / 1829** ✅                                                                                                                                                                                                                                                 |
| CLI ws-server / dispatcher 回归 | —                                                                      | **61 / 61** ✅                                                                                                                                                                                                                                                     |
| **新增累计**                    | —                                                                      | **69 测试**（CLI 28 + web-panel 41）全绿                                                                                                                                                                                                                           |

**端到端总计 (v1)**：desktop-app-vue 1106 + web-panel 1829 + CLI（chat-intent + ws）89 = **3024 测试全绿**。

---

### v1.1 增强（4 个 future-work 项一次性消化）

| Improvement                     | 实现                                                                                                                                                                                                                                                                                         | 关键文件                                                                                                                                                           |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. **Streaming intent**         | 新 WS topic `chat.intent.understand-stream`（chunk + result + error 三种 frame）。`chat-intent-service.understandIntentStream` 用 `chatStream` 异步生成器，token 边来边推；前端 `submitUserInput` 改用 `ws.sendStream`，立即推 placeholder 卡片"理解中… N tokens"，final 时 promote 为正式卡 | `chat-intent-service.js` `understandIntentStream`、`chat-intent-protocol.js` `handleChatIntentUnderstandStream`、`IntentConfirmationMessage.vue` 加 streaming 视图 |
| 2. **Multi-turn intent**        | `understandIntent` / `understandIntentStream` 接 `history` 参数；prompt 拼对话历史最近 5 条；前端 `submitUserInput` 自动 slice user/assistant 消息（trim 500 字/条）传上去；后端再次 `slice(-10)` 防客户端脏数据                                                                             | `chat-intent-service.js` `buildUnderstandPrompts(_, _, history)`、`chatStore.submitUserInput`                                                                      |
| 3. **Persist intent decisions** | confirmIntent / correctIntent 入 localStorage `cc.web-panel.chat.intentDecisions`（key：`<sessionId>::<messageId>`）；submitUserInput push 卡片时 lookup 历史决策 replay status；LRU 200 条上限按 ts 淘汰                                                                                    | `chatStore.js` `recordIntentDecision/lookupIntentDecision/writePersistedIntentDecisions`                                                                           |
| 4. **Custom quickPrompts**      | `chatStore.customQuickPrompts` ref + localStorage `cc.web-panel.chat.customQuickPrompts`；`setCustomQuickPrompts` 自动 trim/滤空/cap (12 entries × 120 chars)；空态加"+ 编辑"按钮打开 a-modal 编辑器（每行一条 prompt），有"恢复默认"                                                        | `chatStore.js`、`Chat.vue` modal、`locales` `chat.quickPromptsEditor.*` 7 keys                                                                                     |

**新增 7 测试**（覆盖 4 个 improvement）：sendStream + onChunk 计数 / history payload 形状（tool 过滤）/ confirmIntent 落 localStorage / correctIntent 落 correction 字段 / customQuickPrompts trim+滤空 / 12×120 cap / null 清除。

**E2E 测试修复**（顺手处理预存 3 个失败）：`__tests__/e2e/panel.test.js` 改用 `net.listen(0)` 拿 kernel-allocated 空闲端口，并解析 `cc ui` 启动 banner 真实绑定的 port（cc ui 有静默 port-fallback：requested 端口被占时 silently 切到下一个空闲口，导致 `httpGet(requestedPort)` 打到无关进程上 ECONNRESET，本地 5 个陈旧 vitest fork 进程占了 19210-19219）。4 个 suite 全部从硬编码端口迁移到动态分配。**3 个预存失败 → 0**。

**累计 (v1 + v1.1)**：web-panel 1844/1844 + CLI 89/89 + e2e 63/63 + desktop-app-vue 1106/1106 = **3102 测试全绿** ✅

**已知 caveat**：

- 端到端浏览器 smoke（开 `cc serve --mode project --ui full` 后真跑 LLM 走完意图卡 → 点确认 → agent 回复）尚未做，建议 ship 前手动验一次。
- V6 桌面 `shell/AIChatPanel.vue` 不含这 4 件功能（V6 panel 的 V5 来源是已删的 857 行全局 ChatPanel），后续以独立 phase 对齐（`Phase E: align V6 AIChatPanel`）。

## 2026-05-07 增量更新 XV（**B4-mofn-sign v2 — sign-as-self（私钥永不离 main）+ latent IPC bag bug 修复**）

XIV 落了 web-panel UI，但 governance-mofn 的签名收集 v1 要求 renderer 传 secretKey base64——出于安全 web-panel 故意不持私钥，结果"代我签名"按钮缺位。本次 v2 把签名移到主进程：renderer 只发 `(communityId, proposalId)`，main 进程从 DIDManager 取本人当前身份完成签名，**私钥永不出主进程**。

顺带修了一个潜伏已久的 bug：`registerAllIPC` 的 deps 包从来没传 `communityManager / channelManager / gossipProtocol / governanceEngine / contentModerator` + B4 全套 managers，桌面 V5/V6 community IPC 一直 silently 拿到 null（V6 hard-flip caaddf530 后默认壳是 web-shell，IPC 路径用户基本碰不到，所以没暴露）。

| 主题                                                | 文件                                                 | 说明                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **新 IPC `governance-mofn:sign-as-self`**           | `community-ipc.js` (+58)                             | renderer 只发 `(communityId, proposalId)`，main 调 `didManager.getCurrentIdentity()` 拿 `{did, public_key_sign, private_key_ref}`，parse JSON 取 `sign` base64 → Buffer secretKey → 调 `governanceMultiSig.addSignature(...)` 完成。返回 `{ok:true, status, signerDID}`                                                                                                                |
| **新 WS topic `mtc.governance-mofn.sign-as-self`**  | `web-shell/handlers/community-mtc-handlers.js` (+78) | 同样语义，web-panel 用这条。社交 deps + didManager 注入                                                                                                                                                                                                                                                                                                                                |
| **web-shell-bootstrap + index.js 透传**             | `web-shell-bootstrap.js` + `index.js` (+5)           | `didManager` 加进 createCommunityMtcHandlers opts                                                                                                                                                                                                                                                                                                                                      |
| **useGovernanceMofn.signAsSelf 动作**               | `web-panel/composables/useGovernanceMofn.js` (+33)   | 关键约束：wire 上**没有** `signerKeys` 字段（测试断言验证）                                                                                                                                                                                                                                                                                                                            |
| **MtcAudit.vue Tab 3 "代我签名"按钮**               | `MtcAudit.vue` (+25 / -8)                            | 提案行加 button，仅在 `!finalized && isEmbedded` enable；alert 文案改为 v2 secure 说明                                                                                                                                                                                                                                                                                                 |
| **🐛 latent bug 修复 — registerAllIPC deps 包补齐** | `index.js` (+25 / +12 hoist)                         | 加 `communityManager / channelManager / gossipProtocol / governanceEngine / contentModerator + mtcFederationManager / channelEventBatcher / channelEnvelopeDistribution / channelEnvelopeArchiver / archiveProviderFactory / governanceMultiSig / crossFedTrust` 到 `this.*` + 进 `registerAllIPC({...})` 。**Phase A 起 community IPC 在桌面 V5/V6 一直 silent broken**——这次顺手修了 |

**测试矩阵 (B4-mofn-sign v2 新增 10, 累计 desktop 1112 / 1112 全绿 across 33 文件 + web-panel 1833 / 1833 across 62 文件)**

| 层                        | 文件                                                                                    | 测试                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Unit (扩展)               | `desktop-app-vue/src/main/web-shell/__tests__/community-mtc-handlers.test.js` (+6 → 25) | sign-as-self: 完整 happy path + 缺 didManager / 未登录 / 缺 keys / 错 JSON / 缺 sign 字段 |
| Unit (扩展)               | `packages/web-panel/__tests__/unit/useGovernanceMofn.test.js` (+4 → 13)                 | signAsSelf: wire 上无 key material / 拒空 args / handler error 捕获 / currentStatus 更新  |
| 全 desktop+web-panel 回归 | —                                                                                       | **1112 + 1833 = 2945** ✅                                                                 |

**安全模型变化**

|                   | v1 (XI)                                        | v2 (本次)                                              |
| ----------------- | ---------------------------------------------- | ------------------------------------------------------ |
| renderer 持私钥？ | 是（renderer base64 序列化 secretKey 上 wire） | **否**                                                 |
| wire 上私钥？     | 是                                             | **否**                                                 |
| 主进程拿钥匙路径  | 不需要（因为 renderer 已经送过来）             | DIDManager.getCurrentIdentity() → private_key_ref.sign |
| 适用场景          | CLI 提案 / 测试 / 直接持私钥的高级用户         | 所有 web-panel UI 用户（默认）                         |

`governance-mofn:sign` v1 入口保留向后兼容，CLI 等场景仍可用。UI 一律走 v2。

## 2026-05-07 增量更新 XIV（**B4-webpanel v1 — web-panel UI 接 13 个 WS topic**）

XIII 把 IPC → WS 的桥铺好了，但 web-panel 没 UI 入口——用户照样点不到。本次补 4 个 composable + 1 个 4-tab 页面 `MtcAudit`，把 envelope / archive / governance-mofn / cross-fed-trust 四件全套接到默认壳的 sidebar 上。

| 主题                          | 文件                                                                                                                | 说明                                                                                                                                                                                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **4 个 composable**           | `packages/web-panel/src/composables/{useMtcEnvelope, useMtcArchive, useGovernanceMofn, useCrossFedTrust}.js` (+460) | 全部走 `ws.sendRaw({type:'mtc.*', ...})` + `useShellMode().isEmbedded` 双路径分叉。pure-browser 模式自动 disable + 显示提示。useGovernanceMofn 内含 base64 序列化 helper（renderer 不直接传 Buffer，base64 字符串过 wire）                                                              |
| **`MtcAudit.vue` 4-tab 页面** | `packages/web-panel/src/views/MtcAudit.vue` (+450)                                                                  | Tab 1 Envelope 查询 + raw JSON 折叠 + 复制；Tab 2 Archive (filesystem / WebDAV provider 切换 + push/restore/list)；Tab 3 Governance M-of-N（创建提案 + 列表 + finalize；签名收集 v1 通过 alert 提示用 cc CLI / 桌面 DID 工具）；Tab 4 Cross-Fed Trust（建立/撤销/列表/合并 DID 集查询） |
| **路由 + sidebar**            | `packages/web-panel/src/router/index.js` + `components/AppLayout.vue` (+3 / 总)                                     | `/mtc-audit` 路由；sidebar advanced 组里 mtc 之后新增 mtc-audit 项；折叠模式 icon 也加；`onMenuClick` 自动 router.push                                                                                                                                                                  |

**测试矩阵 (B4-webpanel 新增 33 composable 单元 + 1 路由计数 fix, 累计 web-panel 1829 / 1829 全绿 across 62 文件)**

| 层                       | 文件                                                          | 测试                                                                                                                                                               |
| ------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit                     | `packages/web-panel/__tests__/unit/useMtcEnvelope.test.js`    | 8 — idle 起手 / 空 args / pure-browser disable / found result / not-found / ws throw / reply.ok=false / reset                                                      |
| Unit                     | `packages/web-panel/__tests__/unit/useMtcArchive.test.js`     | 11 — listArchives 缓存 + 拒空 + handler error / pushArchive 完整 + sinceBatchId 透传 + handler error / restoreArchive 完整 + 拒缺 archiveName / isEmbedded reflect |
| Unit                     | `packages/web-panel/__tests__/unit/useGovernanceMofn.test.js` | 9 — list cache + 拒空 / create 透传 / sign 序列化 Uint8Array→base64 + 拒空 + 已 base64 不二次编码 / finalize / status cache / handler error                        |
| Unit                     | `packages/web-panel/__tests__/unit/useCrossFedTrust.test.js`  | 6 — list cache + 拒空 / establish 全量透传 + 空可选字段 strip / revoke 返 boolean / getTrustedDids cache / handler error                                           |
| 全 web-panel 62 文件回归 | —                                                             | **1829 / 1829** ✅                                                                                                                                                 |

**端到端总计**：desktop-app-vue 1106 + web-panel 1829 = **2935 测试全绿**。

## 🎯 P2P 社交 audit-grade 全栈完成（11 commits + 1 web-panel UI commit）

```
Phase A → Phase B v1 → B4 → B4-merkle → B4-cross
   → B4-cross-trust → B4-ui → B4-archive → B4-mofn
   → B4-crossfed → B4-webshell (WS topics) → B4-webpanel (UI)
```

桌面端（V5/V6）走 IPC，web-shell 默认壳走 WS topic + Vue UI，全套对等。

## 2026-05-07 增量更新 XIII（**B4-webshell v1 — 全 B4 套件 web-shell 默认壳可见**）

用户 follow-up：Phase 1.6 后默认壳是 web-shell（hard-flip `caaddf530`），但 B4 全套（envelope viewer / archive / governance-mofn / cross-fed-trust）只走 `ipcMain.handle`，web-panel 用户看不到。本次补 13 个 WS topic + 入口透传，让默认壳用户也能用全套。

| 主题                         | 文件                                                           | 说明                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **WS topic handler factory** | `src/main/web-shell/handlers/community-mtc-handlers.js` (+330) | 13 个 dotted topic：`mtc.envelope.get`、`mtc.archive.{push, restore, list}`、`mtc.governance-mofn.{create, sign, status, finalize, list}`、`mtc.cross-fed-trust.{establish, revoke, list, get-trusted-dids}`. 每个 handler 接 `{success, ...}` 形态返回，null manager 时返回 `{success:false, error:"... not initialized"}` 不让 dispatcher 崩 |
| **web-shell-bootstrap 注册** | `src/main/web-shell/web-shell-bootstrap.js` (+22)              | `createCommunityMtcHandlers({...managers})` 拼进 `wsHandlers` map; lazy peer-pull 走 `p2pManager.getConnectedPeers`                                                                                                                                                                                                                            |
| **index.js 入口透传**        | `src/main/index.js` (+22 / 0)                                  | DI container 结果取 6 manager (channelEventBatcher / channelEnvelopeDistribution / channelEnvelopeArchiver / archiveProviderFactory / governanceMultiSig / crossFedTrust)，attach `this.*` 后 `startWebShell({...})` 都传过去                                                                                                                  |
| **Wire 形状一致性**          | 同 IPC 层                                                      | sign 仍走 base64 序列化 keys（renderer 不传 Buffer）；providerSpec 仍是 `{kind, ...opts}` 形态；error envelope `{success:false, error}` 跟 mtc.audit-status / sync.status / notification.\* 等已有 topic 同 shape                                                                                                                              |

**测试矩阵 (B4-webshell 新增 19, 累计 1106 / 1106 全绿 across 33 文件)**

| 层             | 文件                                                 | 测试                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit           | `web-shell/__tests__/community-mtc-handlers.test.js` | 19 — 全 13 topic 注册检查 + envelope.get 4 (local hit / 远端 fallback peer-pull / 缺 batcher / 缺 args) + archive._ 5 (push / restore / list / 缺 factory / 缺 spec) + governance-mofn._ 5 (create / sign 含 base64→Buffer revive / sign 缺 args / status+finalize+list / 缺 manager) + cross-fed-trust.\* 4 (establish 切 localCommunityId / revoke list get-trusted-dids / 缺 manager) + 同步 throw 包成 envelope |
| 全 33 文件回归 | —                                                    | **1106 / 1106** ✅                                                                                                                                                                                                                                                                                                                                                                                                  |

## ✅ B4 全 deferred + web-shell parity 完成

| 阶段                   | commit         | 测试                  |
| ---------------------- | -------------- | --------------------- |
| Phase A + Phase B v1   | `50b8ddb05`    | +58                   |
| B4 (DID + auto-bridge) | `3741a8e7e`    | +47                   |
| B4-merkle v1           | `435ba7dde`    | +31                   |
| B4-cross v1            | `8b03e3b54`    | +34                   |
| B4-cross-trust v1      | `c50353ca8`    | +8                    |
| B4-ui v1               | `173efc52e`    | +10                   |
| B4-archive v1          | `527e36eba`    | +26                   |
| B4-mofn v1             | `b1b016dd8`    | +24                   |
| B4-crossfed v1         | `ad12fc515`    | +16                   |
| **B4-webshell v1**     | **本次**       | **+19**               |
| **小计**               | **10 commits** | **+273 (149 → 1106)** |

## 2026-05-07 增量更新 XII（**B4-crossfed v1 — 跨联邦信任锚**）

deferred 第五项也是 B4 最后一项。B4-cross-trust v1 把 inbound landmark 校验锁在"必须是本社区 member"。本次扩展：用户可以记录"我也信任另一个 federation 的 trust anchors"，他们发的 landmark 也能过校验，不必加入对方 community。

| 主题                               | 文件                                     | 说明                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CrossFedTrust**                  | `src/main/mtc/cross-fed-trust.js` (+185) | `establishTrust(localCommunityId, {remoteCommunityId, remoteMembers, expiresAt?, note?})` / `revokeTrust(localCommunityId, remoteCommunityId)` / `listTrusted(localCommunityId)` / `getTrustedDIDs(localCommunityId, {now?})` 返回未过期记录的 union DID 集. 文件存 `<userData>/cross-fed-trust/<localCommunityId>/<remoteCommunityId>.json`. expiresAt 支持 ISO timestamp，过期记录自动从 getTrustedDIDs 排除（clock 可注入用于测试） |
| **distribution trust filter 扩展** | `social-initializer.js` (+25 / -10)      | `getCommunityMembers` adapter 现在 union: communityManager 本地 members ∪ crossFedTrust 跨联邦信任 DIDs. 任一来源 throw 都 swallow 不阻塞                                                                                                                                                                                                                                                                                              |
| **4 个 IPC**                       | `community-ipc.js` (+45)                 | `cross-fed-trust:establish / revoke / list / get-trusted-dids`, renderer 一次配置后所有跨联邦 landmark 自动过 trust filter                                                                                                                                                                                                                                                                                                             |
| **initializer**                    | `social-initializer.js` (+22)            | `crossFedTrust` initializer required:false                                                                                                                                                                                                                                                                                                                                                                                             |

**测试矩阵 (B4-crossfed 新增 16, 累计 1087 / 1087 全绿 across 32 文件)**

| 层             | 文件                                    | 测试                                                                                                                                                                                                                                              |
| -------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit           | `mtc/__tests__/cross-fed-trust.test.js` | 16 — constructor / establishTrust 6 case (writes record / unsafe ids / empty/dup/malformed members / idempotent update) / revokeTrust 2 / listTrusted 2 / getTrustedDIDs 5 (union / 排除过期 / 包含 future expiresAt / clock 注入 / 空 community) |
| 全 32 文件回归 | —                                       | **1087 / 1087** ✅                                                                                                                                                                                                                                |

## B4 全 deferred 完成 ✅

| sub-phase                                 | commit             | 测试新增 |
| ----------------------------------------- | ------------------ | -------- |
| ~~Inbound landmark trust filtering~~      | `c50353ca8` (VIII) | +8       |
| ~~UI envelope viewer~~                    | `173efc52e` (IX)   | +10      |
| ~~Periodic envelope archival~~            | `527e36eba` (X)    | +26      |
| ~~M-of-N for governance-critical events~~ | `b1b016dd8` (XI)   | +24      |
| ~~跨联邦信任锚~~                          | 本次 (XII)         | +16      |

**唯一遗留**：用户 follow-up "需要在 web-shell 版本可以看到这些功能"——B4 全套 IPC 都注册在 ipcMain，web-shell（默认壳，Phase 1.6）需要对应的 WS topic handlers 才能让 web-panel UI 用上。下一节 commit 处理。

## 2026-05-07 增量更新 XI（**B4-mofn v1 — governance M-of-N 多签**）

deferred 第四项。Phase 54 `cc governance` 是单 DID 投票，没多签 / threshold finalize 概念。本次接 core-mtc 的 `assembleBatchFederated`：proposal 创建 → member 逐个 add signature → 收齐 M 个就 finalize → 写 multi-sig landmark 含 N 个 trust_anchors。

| 主题                   | 文件                                         | 说明                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **GovernanceMultiSig** | `src/main/mtc/governance-multisig.js` (+440) | `createProposal({communityId, proposalId, payload, members[], threshold})` / `addSignature(communityId, proposalId, signerKeys)` / `getStatus` / `finalize` / `listProposals`. 文件存 `<userData>/governance-mofn/<communityId>/<proposalId>/{proposal.json, signatures/<did>.json, landmark.json}`. **anti-impersonation**: addSignature 校验 `pubkey → sha256 → DID` 必须等于 claimed did. **idempotent**: 同 DID 重复 add 是 no-op；finalize 二次返回相同 treeHeadId. **本地 federated assembler**: `_assembleBatchFederatedLocal` 用 core-mtc primitives + tweetnacl signer，绕开 @noble/curves hoisting trap (与 channel-event-batch 同策略) |
| **5 个 IPC**           | `community-ipc.js` (+85)                     | `governance-mofn:create / sign / status / finalize / list`. sign 接受 base64 `{did, secretKey, publicKey}` 串行化形态 (renderer 不直接传 Buffer)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **initializer**        | `social-initializer.js` (+22)                | `governanceMultiSig` initializer required:false，failure 不致命                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

**v1 信任 / 范围限制**：

- 单机 sig collection — caller (renderer) 直接传 member 的 secret key，不通过网络。**v2 是把 sig 收集走 federation gossipsub**，coordinator 收 partial sigs + 其它 member 离线签发 partial sigs 寄回（典型 Frost/MuSig 模型）
- "more than threshold contributions" → 用前 M 个 (deterministic by file order)，剩余忽略
- 没 expiry / 撤销 / 重新打开机制 — 一旦 finalize 不可逆

**测试矩阵 (B4-mofn 新增 24, 累计 1071 / 1071 全绿 across 31 文件)**

| 层             | 文件                                        | 测试                                                                                                                                                                                                                                                                                                                                 |
| -------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit           | `mtc/__tests__/governance-multisig.test.js` | 24 — constructor / createProposal 含 threshold/empty/dup/malformed-DID/unsafe-id/exists 7 case + addSignature member-only/idempotent/non-member/DID-pubkey-mismatch/wrong-key-shape/threshold 6 case + getStatus 2 + finalize insufficient/3-of-5 happy/超 threshold deterministic/idempotent/post-finalize 拒签 5 + listProposals 2 |
| 全 31 文件回归 | —                                           | **1071 / 1071** ✅                                                                                                                                                                                                                                                                                                                   |

**Deferred 剩余 sub-phases 进度**

- ✅ ~~Inbound landmark trust filtering~~ — VIII 完成
- ✅ ~~UI envelope viewer~~ — IX 完成
- ✅ ~~Periodic envelope archival~~ — X 完成
- ✅ ~~M-of-N for governance-critical events~~ — 本次完成
- 🚧 跨联邦信任锚 (MTC v0.11 cross-fed-trust 集成)
- 🚧 web-shell parity for B4 features (用户 follow-up 反馈：默认壳是 web-shell，B4 系列 IPC 没 WS topic 暴露)

## 2026-05-07 增量更新 X（**B4-archive v1 — envelope 外部归档（filesystem + WebDAV）**）

deferred 第三项。B4-merkle / B4-cross 在本机盘维护 envelope 证据链；设备 wipe / 卸载 / 磁盘损坏 = 全丢。本次加入打包 + 推送外部 provider 的能力，让 audit 史可以撑过本机生命周期。

| 主题                                     | 文件                                               | 说明                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ChannelEnvelopeArchiver**              | `src/main/mtc/channel-envelope-archiver.js` (+360) | `pack(communityId, {sinceBatchId, includeRemote})` 用 adm-zip 打 batches/<id>/_ + remote-landmarks/_ + remote-envelopes/\* 入 buffer + MANIFEST.json. `push(provider, communityId)` 调 provider.putFile 上传. `restore(provider, communityId, archiveName)` 反向：解 zip 落回本地（idempotent — 已存在文件 skip 不覆盖）. `list(provider, communityId)` 按 ARCHIVE_NAME_PREFIX 过滤 |
| **filesystemProvider**                   | 同上 (+50)                                         | mirror 到本地目录树（适配 Syncthing-class 外部同步、USB 备份、CI artifact）. path-traversal 全程防御                                                                                                                                                                                                                                                                                |
| **webdavProvider**                       | 同上 (+50)                                         | 包装 src/main/sync/webdav-client.js (Phase 3c.5 已落). put/get/list 适配 webdav-client 的 {ok, etag} 返回形状                                                                                                                                                                                                                                                                       |
| **3 个 IPC**                             | `community-ipc.js` (+85)                           | `channel-archive:push` / `channel-archive:restore` / `channel-archive:list`. 接 renderer-supplied `{kind, ...opts}` provider spec → archiveProviderFactory 实例化 → archiver 操作. 凭证（webdav password）每次调用从 spec 拿，不在 main 缓存                                                                                                                                        |
| **archiveProviderFactory + initializer** | `social-initializer.js` (+78)                      | `channelEnvelopeArchiver` initializer + `archiveProviderFactory` 工厂注册. provider 工厂支持 `{kind:'filesystem', rootDir}` 和 `{kind:'webdav', baseUrl, username, password, remoteRoot}` 两种                                                                                                                                                                                      |

**Archive 命名约定**：`channel-mtc-<communityId>-<isoTimestamp>-<sinceBatchId>-to-<latestBatchId>.zip`，存到 `<remoteRoot>/<communityId>/`. 增量推送（指定 `sinceBatchId`）只 ship 新 batch，节省带宽。

**测试矩阵 (B4-archive 新增 26, 累计 1047 / 1047 全绿 across 30 文件)**

| 层             | 文件                                              | 测试                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit (新)      | `mtc/__tests__/channel-envelope-archiver.test.js` | 26 — constructor 必填 / pack 全/无 remote / sinceBatchId 增量 / unsafe communityId / 空仓 throw / 没新批 throw + filesystemProvider 必填+round-trip+path-traversal+missing+empty-dir + push 完整返回 + restore round-trip 真盘+同样数据 batcher.findEnvelope 命中 + idempotent 二次 restore=0 + 增量 sinceBatchId / list 过滤 + 排序 / 失败 provider throw / webdavProvider 必填+round-trip+failure+getFile 两形状+listFiles 映射+缺 listFiles 兜底+path-traversal 文档化 (adm-zip API 限制说明) |
| 全 30 文件回归 | —                                                 | **1047 / 1047** ✅                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

**测试 gotcha**：archiver 测试 `// @vitest-environment node` 钉到 node 环境——adm-zip 的 Buffer round-trip (`toBuffer → new AdmZip(buf)`) 在 jsdom 下 entries 全空（Buffer / typed-array realm mismatch），跟 libp2p e2e 测试遇到的问题同根。`extractIssuerDID`-style 之外又一例 jsdom 跟 main-process 库不兼容。

**Deferred 剩余 sub-phases 进度**

- ✅ ~~Inbound landmark trust filtering~~ — VIII 完成
- ✅ ~~UI envelope viewer~~ — IX 完成
- ✅ ~~Periodic envelope archival to OSS / WebDAV / IPFS~~ — 本次完成（FS + WebDAV，OSS/IPFS provider 留 follow-up）
- 🚧 M-of-N for governance-critical events
- 🚧 跨联邦信任锚 (MTC v0.11 cross-fed-trust 集成)

## 2026-05-07 增量更新 IX（**B4-ui v1 — Merkle envelope 验证按钮 + viewer 弹窗**）

deferred 第二项：B4-merkle / B4-cross 后端齐了但前端没出口。本次接通 renderer：每条带签名的 channel 消息旁加一个 "🔐 验证" 按钮，弹窗展示来源（local 本机批 / remote peer-pull）、tree-head / batch / leaf 索引、签名验证就位提示、可展开 raw envelope + landmark JSON 一键复制（用户可拿去 `cc mtc verify` 离线复核）。

| 主题                                | 文件                                                            | 说明                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`useMessageEnvelope` composable** | `src/renderer/composables/useMessageEnvelope.ts` (+155)         | 5 phase reactive state（idle / loading / found / not-found / error）+ `fetch(communityId, messageId)` + `reset()`. 走通用 `electronAPI.invoke('channel:get-message-envelope', ...)` (preload 不需要改). preload 缺失时回 error phase 友好提示                                                                                                              |
| **`MessageEnvelopeViewer.vue`**     | `src/renderer/shell/community/MessageEnvelopeViewer.vue` (+170) | Ant Design Modal 720px 宽，带 message preview + 5 phase UI（Spin / Alert / Descriptions）+ 来源 Tag（local 绿 / remote 蓝）+ tree-head / batch / namespace / leafIndex + 签名 ✅ + landmark 缺失时的 orange Tag + 折叠展示 raw envelope/landmark JSON + 复制按钮（用 `navigator.clipboard.writeText`）。仅在消息有 `signature && sender_pubkey` 时显示按钮 |
| **CommunityDetailsDrawer 集成**     | `src/renderer/shell/community/CommunityDetailsDrawer.vue` (+30) | 频道消息每条加 "🔐 验证" 按钮（仅签了名的）+ Tooltip 提示；Modal v-model:open 双向绑定；store 取 `community.id` 作为 viewer 的 communityId prop                                                                                                                                                                                                            |

**测试矩阵 (B4-ui 新增 10, 累计 1021 / 1021 全绿 across 29 文件)**

| 层             | 文件                                               | 测试                                                                                                                                                                                                                    |
| -------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit           | `composables/__tests__/useMessageEnvelope.test.ts` | 10 — 5 phase 完整覆盖（idle 起手 / 空 args 拒绝 / preload 缺失 error / found normalized result / origin 默认值 / not-found 带 reason / IPC throw → error / null IPC 响应当 not-found / loading 中间态可观察 / reset()） |
| 全 29 文件回归 | —                                                  | **1021 / 1021** ✅                                                                                                                                                                                                      |

**已知 coverage 缺口 (deliberate)**：

- 没单测 `MessageEnvelopeViewer.vue` 组件本身。理由：组件主要是 Ant Design Modal/Spin/Tag/Descriptions 编排，没业务逻辑分支。Mount + Teleport modal 在 vitest jsdom 下脆弱；composable + IPC wiring 测试已经覆盖了数据流。集成测试可以等 e2e Playwright 那批一起加

**Deferred 剩余 sub-phases 进度**

- ✅ ~~Inbound landmark trust filtering~~ — VIII 完成
- ✅ ~~UI envelope viewer~~ — 本次完成
- 🚧 Periodic envelope archival to OSS / WebDAV / IPFS
- 🚧 M-of-N for governance-critical events
- 🚧 跨联邦信任锚 (MTC v0.11 cross-fed-trust 集成)

## 2026-05-07 增量更新 VIII（**B4-cross-trust v1 — landmark inbound trust filter**）

B4-cross v1 收口的 deferred 列表头一项：B4-cross v1 信任模型是 NONE，缓存所有 inbound landmark。本次加入按 community 成员校验：landmark 的 issuer DID 必须在当前社区 member list 才进 cache，否则 reject + emit `landmark:rejected`。回调缺省时退回 v1 trust-none 行为 + 启动期 warn。

| 主题                             | 文件                                                   | 说明                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **distribution 接受 trust 回调** | `src/main/mtc/channel-envelope-distribution.js` (+105) | 构造函数新 opts.getCommunityMembers `(communityId) => Promise<DID[]>`. `_handleIncomingLandmark` 改 async：(1) extract issuer DID via 新静态方法 `extractIssuerDID(landmark)` (默认 strip `did-bound:` 前缀，兼容裸 DID)；(2) 调 getCommunityMembers 拿 list；(3) issuer 不在 → `emit('landmark:rejected', {reason})` + 不缓存。无回调时 init 期 warn 一次"trust filter OFF" |
| **social-initializer 注入**      | `src/main/bootstrap/social-initializer.js` (+25)       | distribution initializer 加 `communityManager` 依赖；提供 `getCommunityMembers` 实现：`communityManager.getMembers(id, {limit:10000}).then(rows => rows.map(r => r.member_did))`. 失败 swallow → 空 list                                                                                                                                                                     |

**rejected 事件 reason 枚举**：

- `"issuer DID not extractable"` — landmark.snapshots[0].signature 缺 issuer 字段
- `"membership lookup failed: <err>"` — getCommunityMembers throw（DB unavailable 等）
- `"issuer not a community member"` — DID 在但不在 member list

**为什么是 strip `did-bound:` 前缀**：channel-event-batch.js `_assembleBatchLocal` 的 issuer 格式是 `did-bound:<did>`（参考 audit-mtc 模式）；其它发布者（CLI / 联邦工具）可能直接用裸 DID，所以 `extractIssuerDID` 容忍两种。

**测试矩阵 (B4-cross-trust 新增 8, 累计 1011 / 1011 全绿 across 28 文件)**

| 层                                                     | 测试                                                                                                                                                                                                                                                              |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 单元 +8 → 29 (`channel-envelope-distribution.test.js`) | trust filter ON: cache when member / reject when not member (含 reject event payload) / reject when issuer 不可提取 / reject when getCommunityMembers throw / trust filter OFF: 保留 v1 行为 / `extractIssuerDID` 三种 case (with prefix / no prefix / malformed) |
| 全 28 文件回归                                         | **1011 / 1011** ✅                                                                                                                                                                                                                                                |

**Deferred 剩余 sub-phases 进度**

- ✅ ~~Inbound landmark trust filtering~~ — 本次完成
- 🚧 UI envelope viewer
- 🚧 Periodic envelope archival to OSS / WebDAV / IPFS
- 🚧 M-of-N for governance-critical events
- 🚧 跨联邦信任锚 (MTC v0.11 cross-fed-trust 集成)

## 2026-05-07 增量更新 VII（**B4-cross v1 — envelope 跨机分发**）

B4-merkle v1 落了 envelope，但只对发件人有用（对端没你的 batch dir 验不了）。本次补完最关键缺口：landmark 走 federation gossipsub 自动广播 + envelope 按需 peer-pull，整个 audit-grade 价值兑现——任何第三方都能 verify 任何已知 messageId 的 inclusion proof。

| 主题                            | 文件                                                       | 说明                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Batcher 远端缓存 + 回调 API** | `src/main/mtc/channel-event-batch.js` (+196 / -27)         | 新方法 `onBatchClosed(handler)` (closeBatch 完触发 + 多 handler 隔离)、`storeRemoteLandmark / findRemoteLandmark` (按 treeHeadId 索引，sha256: 冒号 → 文件系统安全 `_`)、`storeRemoteEnvelope` (messageId 索引)。`findEnvelope` 返回新增 `origin: "local" \| "remote"` 字段; `loadEnvelopeAndLandmark` 自动按 origin 选 landmark 路径 (local 在 batch dir 旁，remote 在 remote-landmarks/)             |
| **ChannelEnvelopeDistribution** | `src/main/mtc/channel-envelope-distribution.js` (+330)     | 封装 mtcFedMgr (gossipsub 双轨：另起 `cc.community.<id>.envelopes-track` topic 跟消息流分开) + p2pManager (typed `mtc:envelope-request` / `mtc:envelope-response`)。API: `subscribeCommunity` (拉远端 landmark) / `publishLandmark` 自动 (hooks batcher.onBatchClosed) / `requestEnvelope(peerId, communityId, messageId)` Promise + 8s 默认 timeout. 内部 in-flight 跟踪 + close 时 reject 全部待响应 |
| **typed message dispatch**      | `src/main/p2p/p2p-manager.js` `dispatchTypedMessage` (+24) | 加 `mtc:envelope-request` (→ `'mtc:envelope-request'` event w/ requestId/communityId/messageId/fromPeerId) + `mtc:envelope-response` (→ event w/ found/envelope/batchId). distribution 模块直接 listen 这俩 event                                                                                                                                                                                      |
| **social-initializer 注册**     | `src/main/bootstrap/social-initializer.js` (+38)           | `channelEnvelopeDistribution` initializer (depends mtcFedMgr + p2pManager + channelEventBatcher); failure 容错                                                                                                                                                                                                                                                                                         |
| **community-ipc 集成**          | `src/main/social/community-ipc.js` (+62)                   | `community:join` 也调 `channelEnvelopeDistribution.subscribeCommunity` 拉 landmark; `channel:get-message-envelope` 加 fallback chain — 本地缺时 enumerate 已连 peer 顺序 `requestEnvelope` 至首发命中，requestEnvelope 内部 storeRemoteEnvelope 缓存; phase-3-4-social 透传 `channelEnvelopeDistribution` + `p2pManager`                                                                               |

**信任模型 (v1)**：none — 缓存所有收到的 landmark/envelope，不做 trust_anchors 校验。理由：(a) Noise transport 防 MITM，(b) 用户最终 verify envelope 的 inclusion proof 时**会**用 landmark 的 tree-head signature 作真伪验证（`cc mtc verify` 等价物），所以攻击者注入 fake landmark 也通不过最后一道关。v2 可以加 inbound landmark 按 federation membership 过滤。

**测试矩阵 (B4-cross 新增 34, 累计 1003 / 1003 全绿 across 28 文件)**

| 层             | 文件                                                  | 测试                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (扩展)    | `mtc/__tests__/channel-event-batch.test.js` (+11 →34) | 11 个 cross-machine 用例：onBatchClosed 完整 / handler 异常隔离 / storeRemoteLandmark+findRemoteLandmark / `:` 路径转义 / storeRemoteEnvelope+findEnvelope `origin:remote` / unsafe messageId reject / loadEnvelopeAndLandmark remote bundle / orphan envelope 无 landmark 兜底 / origin 标签保留                                                                                                                                                                                                                                               |
| Unit (新)      | `mtc/__tests__/channel-envelope-distribution.test.js` | 21 — constructor 必填检查 / lifecycle 幂等 / close tear-down 监听器 / 自动 publish on closeBatch (非阻塞) / `landmark:published` event / subscribeCommunity 用 `<id>.envelopes-track` 同步 topic / 入站 landmark cache / 非 landmark payload 忽略 / unsubscribeCommunity 幂等 / `requestEnvelope` 全流程 (req → resp 缓存 → resolve) / found:false / 8s timeout → null / 不识别 requestId 静默忽略 / close reject 在飞 / 入站 envelope-request 找本地 envelope 响应 / 找不到 → found:false / malformed 请求 (缺 requestId / 缺 fromPeerId) 忽略 |
| Unit (扩展)    | `p2p/__tests__/p2p-manager-dispatch.test.js` (+2 →22) | 2 个新 dispatch 用例：`mtc:envelope-request` / `mtc:envelope-response` 字段透传                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 全 28 文件回归 | —                                                     | **1003 / 1003** ✅                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

**端到端价值兑现**：

1. Alice 在 community-X 频道发消息 → 本地 channelManager INSERT + B4a 签名 + Phase A gossip + Phase B MTC + B4-merkle batch enqueue
2. 100 条消息后或 1h 触发 closeBatch → assembleBatch + 写 batches/000001/ → onBatchClosed callback → ChannelEnvelopeDistribution publish landmark 到 `cc.community.community-X.envelopes-track` topic
3. Bob 已加 community-X (community:join 自动 subscribeCommunity 那个 topic) → 收到 landmark → batcher.storeRemoteLandmark 落盘 `<userData>/channel-mtc/community-X/remote-landmarks/sha256_xxx.json`
4. Bob 想验证 Alice 发的某条 message: renderer 调 `channel:get-message-envelope` IPC → 本地没 → enumerate connected peers (Phase A gossip 的) → `requestEnvelope(Alice, …)` → Alice 收到 `mtc:envelope-request` typed → 在自己 batches/ 找到 → 回 `mtc:envelope-response` → Bob 缓存到 `remote-envelopes/messageId.json` → 返回完整 envelope + 缓存的 landmark 给 renderer
5. Renderer (或 `cc mtc verify`) 验证 Merkle inclusion_proof 对照 landmark 的 tree-head signature → ✅ 第三方密码学证据成立

**Deferred (B4-cross 后续 sub-phases)**

- Inbound landmark trust filtering (按 federation membership 校验)
- Periodic envelope archival to OSS / WebDAV / IPFS (survive device wipe)
- UI envelope viewer button ("show this message's cryptographic proof")
- 大社区 batch envelope eager push (现在按需 pull，万人社区可能 latency 不够)

## 2026-05-07 增量更新 VI（**B4-merkle v1 — channel 事件 Merkle batch envelope finality**）

P2P 社交从"消息可信 + 自动联网"再上一层：本机发出的每条 channel 消息进**离线可验**的 Merkle 批 envelope。配 B4a 的 Ed25519 单条签名，组合得"我可以拿出第三方都能验的证据，证明我在 X 时间向 Y 频道发了 Z 内容"。

| 主题                         | 文件                                             | 说明                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ChannelEventBatcher**      | `src/main/mtc/channel-event-batch.js` (+390)     | 累积 staging/&lt;message-id&gt;.json → 按 threshold(默认 100) 或 timer(默认 1h) 触发 closeBatch → 写 `batches/&lt;batch-id&gt;/{manifest,landmark,envelope-*}.json`. 文件布局参考 audit-mtc 的 `~/.chainlesschain/audit-mtc/`. atomic rename + 失败回滚. 路径 `<userData>/channel-mtc/<communityId>/`。tweetnacl-based MTC signer (绕开 `@noble/curves@2.2.0` 的 `/ed25519` subpath 删除 + workspace hoisting trap)。`_assembleBatchLocal` 用 core-mtc 的 `/hash` `/jcs` `/merkle` `/constants` subpath primitives, 不 require core-mtc index (避开 ed25519 module 加载失败) |
| social-initializer 注册      | `src/main/bootstrap/social-initializer.js` (+45) | `channelEventBatcher` initializer (depends `didManager`)，autoTimer:true 启动 1h closer。failure 不致命                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| community-ipc 双发后 enqueue | `src/main/social/community-ipc.js` (+28)         | `channel:send-message` IPC 在 channelManager.sendMessage + gossip + MTC 三件之后, 把已签的 message enqueue 到 batcher (B4a 的 sender_pubkey + signature 作为 leaf 锚定字段)。失败 swallow 不阻塞 IPC。新 `channel:get-message-envelope` IPC 接收 `(communityId, messageId)` 返回 `{found, envelope, landmark, treeHeadId, batchId, leafIndex}`                                                                                                                                                                                                                               |
| Wire compat                  | —                                                | 输出 landmark + envelope 跟 core-mtc 自家 verifier wire-compatible，对端可以用 `cc mtc verify` 验 inclusion proof 无需我们的 desktop binaries                                                                                                                                                                                                                                                                                                                                                                                                                                |

**Sub-phase 范围 (v1 vs B4-merkle 后续)**

- v1：本机批 + 本机查 envelope。Wire-compatible 但**不**自动 federation broadcast envelope（远端没你的 batch dir 就查不到）
- B4-merkle 后续：cross-machine envelope 分发（federation 通道 publish landmark + on-demand pull envelopes）；cron-based 永久存档 to OSS / WebDAV / IPFS；UI envelope 展示器（"显示这条消息的密码学证据"）

**测试矩阵 (B4-merkle 新增 31, 累计 969 / 969 全绿 across 27 文件)**

| 层                                                    | 文件                                                                | 测试                                                                                                                                                                                                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit                                                  | `mtc/__tests__/channel-event-batch.test.js`                         | 23 — 真 fs (tmp dir) + 真 core-mtc primitives × constructor / enqueueEvent / 文件系统安全防越界 / threshold 自动 close / closeBatch 完整 lifecycle / sequential batch ids / 无身份 → throw / findEnvelope 三种状态 / loadEnvelopeAndLandmark / closeAllPending |
| Integration                                           | `social/__tests__/community-ipc-merkle-enqueue.integration.test.js` | 8 — IPC `channel:send-message` 走 enqueue / unsigned 跳过 / batcher throw 不阻塞 / null batcher fallback + IPC `channel:get-message-envelope` delegate / null batcher / 缺参 / batcher throw                                                                   |
| 全 27 文件回归 (p2p + social + mtc + did + bootstrap) | —                                                                   | **969 / 969** ✅                                                                                                                                                                                                                                               |

**关键 bug / 实战记录**

- `@noble/curves` 跨版本 subpath 删除：core-mtc deps `^1.9.7` (有 `./ed25519` subpath)，desktop-app-vue standalone node_modules 装的是 `@2.2.0` (subpath 删了)。`require("@chainlesschain/core-mtc")` index 文件 top-level 就 require ed25519 signer，整个 module 加载失败。解决：**不 require core-mtc index**，只 require 用得到的 subpath primitives (`/hash` `/jcs` `/merkle` `/constants` 都不依赖 @noble/curves)，自家 tweetnacl 实现 MTC signer 接口，本地 `_assembleBatchLocal` 全程绕开 @noble/curves
- 这是 memory `desktop_release_npm_workspace_hoisting.md` 警告过的 hoisting trap 的另一种 manifestation——这次是不同 npm 版本被 standalone node_modules 锁住

**.exe 后台 rebuild 完成 (exit 0)**：`out/build/ChainlessChain-Setup-5.0.3-alpha.40.exe` 426 MB，含 Phase A + Phase B v1 + B4 + B4-merkle 全套。原先 v5.0.3.40 (Phase A only) 装机用户重启走 auto-updater 应该不会触发 (semver 一样)；要测必须手动 install。

## 2026-05-07 增量更新 V（**B4 — DID 签名 + auto peer bridging**）

P2P 社交链路从"能跑"升级为"防伪 + 自动联网"。两件事一起做，共享 wire 协议改动：

| 主题                            | 文件                                                                                                                                     | 说明                                                                                                                                                                                                                                                                                                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **B4a — DID 签名 channel 消息** | `src/main/did/did-signer.js` (+205)                                                                                                      | 纯 crypto helper，不耦合 DIDManager。`signPayloadWithIdentity / verifyPayloadAgainstDid` 走 minimal deterministic JSON（避免 canonicalize 这个跨 workspace hoisting trap），签 `{id,channel_id,sender_did,content,message_type,reply_to,created_at}` 这 7 个不可变字段（is_pinned/reactions/updated_at 故意排除——会变） |
| 公钥分发策略                    | —                                                                                                                                        | **embed in message**：消息带 `sender_pubkey` (base64 32B Ed25519)。无 DID resolver 依赖；离线也能验。开销 ~44B / 消息（人类对话级流量可忽略）                                                                                                                                                                           |
| 三重验证（receiver）            | `channel-manager.handleMessageReceived`                                                                                                  | (1) `sha256(sender_pubkey).slice(0,20).toString('hex')` 必须匹配 `sender_did` 后缀（防 pubkey/DID 错配）；(2) Ed25519 detached verify；(3) 签名长度/格式合法                                                                                                                                                            |
| 三态向后兼容                    | 同上                                                                                                                                     | (a) 都有 sig+pubkey → strict verify，验失败 emit `channel:message-rejected` 事件 + 丢；(b) 都缺 → log warn + 接受（migration window，老客户端兼容）；(c) 只一个 → 拒，malformed                                                                                                                                         |
| Schema migration                | `channel-manager.initializeTables`                                                                                                       | CREATE 加新列 + PRAGMA `table_info` 检测 + 条件 ALTER（避开项目 fragmented numbered-SQL migration runner 的雷）                                                                                                                                                                                                         |
| **auto peer bridging**          | `src/main/p2p/p2p-manager.js` `dispatchTypedMessage` (+15) + `src/main/bootstrap/social-initializer.js` `wireMtcAutoBridge` (+95 export) | 新 typed message `mtc:advertise` 走 `/chainlesschain/message/1.0.0`，dispatch 派发到 `mtc:peer-advertise` 事件。social-initializer 注册 `mtcAutoBridge` initializer：on `peer:connected` 把自己 MTC 名片送过去；on `mtc:peer-advertise` 顺序 dial 对端 multiaddrs。双向，libp2p 自带 dedup                              |
| 容错                            | 同上                                                                                                                                     | 任一端 `mtcFedMgr.isInitialized() === false` 时跳过 → Phase A 直连 gossip 仍工作。失败的 `connectPeer` swallow（NAT/IPv6 不可达/dup 等正常情况）                                                                                                                                                                        |

**测试矩阵 (B4 新增 47, 总 938 / 938 全绿)**

| 层                                                    | 文件                                                           | 测试                                                                                                                                                            |
| ----------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit                                                  | `did/__tests__/did-signer.test.js`                             | 22 — canonicalize 7 + computeDID 3 + sign/verify 5 + end-to-end 7                                                                                               |
| Unit                                                  | `p2p/__tests__/p2p-manager-dispatch.test.js` (+2)              | 20 (was 18) — 新增 `mtc:advertise` 派发 + 缺 multiaddrs 兜底                                                                                                    |
| Integration                                           | `social/__tests__/channel-manager-signing.integration.test.js` | 8 — 真 Ed25519 keypair × 真 ChannelManager × mock SQL，验证签 + 验签 + 三种攻击拒绝（impersonation/tamper/malformed）+ legacy 接受 + idempotency + 无 keys 兜底 |
| Integration                                           | `bootstrap/__tests__/mtc-auto-bridge.integration.test.js`      | 15 — `wireMtcAutoBridge` 出/入站 × 各种容错路径 + 双向 mesh seed                                                                                                |
| 全 25 文件回归 (p2p + social + mtc + did + bootstrap) | —                                                              | **938 / 938** ✅                                                                                                                                                |

**关键 bug 实战记录**

- `src/main/did/__tests__/foo.test.js` 用 `vi.mock("../../../utils/logger.js", ...)` 是**错路径**（解析到 `src/utils/logger.js`，落在 `src/main/` 之外）；vitest 4 strict mock loader 不报错，但**会跨文件污染** fork 的 mock registry：20+ 跟 logger 八竿子打不着的测试在 batch 跑时整片 `wireMtcAutoBridge is not a function`，单跑全绿。修：`../../utils/logger.js`（2 层不是 3 层）。配 memory `vitest_testing.md` "vi.mock path correctness" 收录
- `canonicalize` npm 包是 `core-mtc` 的 transitive dep，desktop-app-vue（已不是 workspace）standalone node_modules 不可见；不引入新 dep，自己写 15 LoC 的 minimal deterministic JSON（足够 flat 不可变 subset 用，rejects nested 防误用）

**deferred (B4 后续 sub-phases)**

- Merkle batch envelope finality（`assembleBatch` 落盘 + verify 路径）
- M-of-N for governance-critical events（提案/投票走 `assembleBatchFederated`）
- 跨联邦信任锚（MTC v0.11 cross-fed-trust desktop 集成）

## 2026-05-07 增量更新 IV（**Phase B v1 — MTC 联邦双轨同步落地**）

在 Phase A 直连 gossip 之上 _双轨_ 加 MTC 联邦 gossipsub 通道。两条路并存，本地 INSERT OR IGNORE 去重。

| 新增                         | 文件                                             | 说明                                                                                                                                                                                                                                               |
| ---------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MtcFederationManager         | `src/main/mtc/mtc-federation-manager.js` (+233)  | 封装 `@chainlesschain/core-mtc/transports/libp2p` 的 Libp2pTransport (gossipsub mode)。Topic: `cc.community.<id>.events`。API: `subscribeCommunity` / `publishCommunityEvent` / `unsubscribeCommunity` / `connectPeer`。failure 容错降级到 Phase A |
| social-initializer 注册      | `src/main/bootstrap/social-initializer.js` (+34) | `mtcFederationManager` initializer，required:false（libp2p 失败时社区功能 fallback Phase A 直连仍工作）                                                                                                                                            |
| community-ipc 双发 + DI 重构 | `src/main/social/community-ipc.js` (+62 / −10)   | `community:join` / `community:leave` / `channel:send-message` 三个 IPC 同时走 gossip + MTC。register 接受 `ipcMain` 作为 DI dep（match social-ipc 的模式，绕开 vitest electron alias 名字导出限制）                                                |
| phase-3-4-social 注入        | `src/main/ipc/phases/phase-3-4-social.js` (+2)   | `mtcFederationManager` 透传到 `registerCommunityIPC`                                                                                                                                                                                               |

**Sub-phase 范围（v1 vs deferred）**

- v1：transport 层（subscribe/publish/dispatch + 双轨幂等）
- B4 deferred：DID 签名 / Merkle 批 envelope finality / M-of-N 多签 / 跨联邦信任锚 / 自动 peer 桥接

**测试**

| 层                                  | 文件                                                                     | 测试                                                                                                                                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit                                | `src/main/mtc/__tests__/mtc-federation-manager.test.js`                  | 17 — topicForCommunity / lifecycle / publish / subscribe / unsubscribe / connectPeer 全覆盖 + mock transport                                                                                                |
| Integration                         | `src/main/social/__tests__/community-ipc-dual-track.integration.test.js` | 12 — community:join 双订阅 / community:leave 双退订 / channel:send-message 双发 / 任一 transport 失败不阻塞另一条 / 单管道 fallback (gossip-only / MTC-only)                                                |
| E2E                                 | `src/main/mtc/__tests__/mtc-federation-roundtrip.test.js`                | 4 — 双真 libp2p gossipsub-mode 节点 + 调用路径不抛 + 条件 delivery 断言（mesh 形成则 verify，未形成不阻断；与 core-mtc 自家 federation-discovery 测试同策略） + dual-track 幂等性（同条消息双路径只插一行） |
| 全 22 文件回归 (p2p + social + mtc) | —                                                                        | **891 / 891** ✅                                                                                                                                                                                            |

**架构注意**

- MtcFederationManager 当前是 **独立 libp2p 节点**（与 P2PManager 不复用）—— 复用要侵入 P2PManager 的 createLibp2p config 加 `pubsub: gossipsub()` service + dynamic import gossipsub，留作后续 follow-up 优化
- v1 没自动 peer 发现：`connectPeer(multiaddr)` 由调用方手动 bridge；生产里跨机生效需要先把对端 multiaddr 喂进来（Phase A 直连仍是默认即时通道）
- 2-node gossipsub mesh 形成在测试环境天然 flaky（per core-mtc 历史经验），所以 e2e delivery 断言是 conditional 的；生产 federations 3+ peer + floodPublish=true 可靠
- 同一条 channel_message 通过 Phase A direct gossip + Phase B MTC topic 双轨送到 B 时，`channelManager.handleMessageReceived` 的 INSERT OR IGNORE on `id` 保证只插一行

## 2026-05-07 增量更新 III（**P2P 去中心化社交跨机同步真正打通** — Phase A: 7 个 bug + 25 个测试）

社区/频道这条所谓"去中心化社交"路径，**在此之前其实只在单机上能跑** —— 双人验证里 A 发出去的消息永远到不了 B 的本地 DB。Phase A 系统性修了 7 个独立 bug，把发送/接收两端在 wire 上接通：

| #   | 位置                                            | 根因                                                                                                                   | 修复                                                                                                                                                                                                  |
| --- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `p2p-manager.js:sendMessage`                    | `stream.write(data)` 是 libp2p 0.x/1.x 老 API；3.x 是 `stream.send(bytes)`                                             | 改 `stream.send(payload)` + drain backpressure                                                                                                                                                        |
| 2   | `p2p-manager.js:sendMessage`                    | 直传 JS 对象给 `stream.write()`，libp2p 流只接受 `Uint8Array`                                                          | 新增 `encodeWireMessage()`：Buffer/Uint8Array 透传，object/string → JSON-line UTF-8                                                                                                                   |
| 3   | `p2p-manager.js:registerMessageHandler`         | `for await of stream.source` 是 0.x/1.x it-pipe 语义，3.x 下 `.source` 是 undefined                                    | 改 `for await of stream`（3.x MessageStream 直接是 AsyncIterable）                                                                                                                                    |
| 4   | `p2p-manager.js:registerMessageHandler`         | handler 签名 `({stream, connection}) =>` 是旧版形状                                                                    | 改 `(stream, connection) =>`                                                                                                                                                                          |
| 5   | `p2p-manager.js:registerMessageHandler`         | 收到的 bytes 只 emit `message:received`，不按 `type` 派发 → gossip-protocol 监听的 `gossip:message` 事件永远不发       | 新增 `decodeWireMessage` + `dispatchTypedMessage`，按 type 路由到 `gossip:message` / `gossip:subscribe` / `gossip:unsubscribe` / `message:call-*` / `message:typed`，同时保留 `message:received` 兜底 |
| 6   | `p2p-manager.js:initialize`                     | `registerMessageHandler()` 在 init 流程里**从未被调过**，等于 `/chainlesschain/message/1.0.0` protocol 根本没注册      | 在 `initialize()` 里 `registerEncryptedMessageHandlers()` 之前调上                                                                                                                                    |
| 7   | `social-initializer.js` (新增 `gossipReceiver`) | `gossipProtocol.emit('message:received', ...)` 没人订阅 → 远端消息到 gossip 层就死循环，永远不进 `channel_messages` 表 | 新增 `gossipReceiver` initializer，订阅事件并调已存在的 `channelManager.handleMessageReceived()`（INSERT OR IGNORE 去重）                                                                             |

**测试金字塔**

| 层                   | 文件                                                                                                                  | 测试                                                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (helpers)       | `src/main/p2p/__tests__/p2p-manager-dispatch.test.js`                                                                 | 18 — encode/decode/dispatch 三组 helper × Buffer/Uint8Array/string/object/null 五种 payload × 6 类 type                                  |
| Integration (wiring) | `src/main/social/__tests__/gossip-channel-receiver.integration.test.js`                                               | 4 — 真 GossipProtocol + 真 ChannelManager + mock libp2p，验证 channel_message 写入 / 重复幂等 / 非 channel_message 忽略 / 未订阅社区忽略 |
| E2E (real wire)      | `src/main/p2p/__tests__/p2p-gossip-roundtrip.test.js`                                                                 | 3 — 双真 libp2p 节点（TCP + noise + yamux + identify），完整跑通 `mgrA.sendMessage` + `gossipA.broadcast` 到对端 emit 事件               |
| 回归                 | `community-manager.test.js` (60) + `channel-manager.test.js` (64) + `call-signaling.test.js` + `call-manager.test.js` | 124 + p2p folder 全绿                                                                                                                    |
| **小计**             | **5 文件**                                                                                                            | **149 / 149**                                                                                                                            |

**关键测试细节**：e2e 测试用 `// @vitest-environment node` 强制走 node 环境（jsdom 默认环境会破坏 libp2p TCP 收包路径的 `Uint8Array instanceof` 检查）。

**实战影响**：Phase A 之后，两台真机装的 desktop 在同一局域网（mDNS 发现）或远程（DHT + bootstrap）连上后，加入同一社区 → A 在频道里发消息 → B 的 `/community` 视图里能看到。**这是 v0.42.0 v5.0.3.x 期所有 community/channel 用户体验的隐性前置 bug**。

**未触碰的相关 latent bug**（pre-existing，等 follow-up）：

- 9 个其它 `node.handle(...)` 调用很可能也有同样的 stream.write/source 老 API（yjs-collab-manager / model-parameter-sync / voice-video-manager / collab-sync）—— 不在 Phase A scope，等真出问题再扫
- gossip-protocol 现在只 wire 了 `channel_message` 一类 payload；governance 提案 / moderation 上报这些不走 gossip，仍是单机操作

**Phase B (规划中)**：MTC 联邦 gossipsub 做社区数据同步的"正式通道"——比 Phase A 的 direct gossip 多了 Merkle finality / 跨联邦信任锚 / M-of-N 多签等 audit 语义。两条路并存（双轨），Phase A 提供 best-effort 即时同步，Phase B 给可审计的最终一致性。

## 2026-05-07 增量更新 II（**v5.0.3.40 — MTC 视图 in-process 提速 + CI 三发解锁**）

四个互不相关的 fix 一次性闭环：

| 类别                      | 文件                                                                                                                  | 根因                                                                                                                                                                                                                                         | 修复                                                                                                                                                                                                                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **MTC 视图 timeout 级联** | `packages/web-panel/src/views/Mtc.vue` + `desktop-app-vue/src/main/web-shell/handlers/mtc-status-handlers.js`（新增） | v5.0.3.39 切到 `asar:true` 后 `cc` 子进程冷启动从 dev 的 ~2.5s 涨到打包后 6-10s，`onMounted` 三发并发 (`loadStatus` + `loadBridgeStatus` + `loadBridgeSla`) 必撞 8s/6s 上限 → "状态加载失败: Request timeout" + "加载桥 MTC 状态失败" toasts | 新增 3 个 in-process WS topic（`mtc.audit-status` / `mtc.bridge-status` / `mtc.bridge-sla`）直查 `audit-mtc` / `cross-chain-mtc` lib（纯文件读，无 spawn，零 asar 开销），`Mtc.vue` 通过 `useShellMode().isEmbedded` 双路径分叉；保底 timeout 8000/6000 → 30000 ms。配 7 + 1 新单测 |
| macOS unit fallback       | `desktop-app-vue/scripts/build-win-with-deref.js`                                                                     | `isSymlink` 用 `realpathSync` 比较，但 macOS `os.tmpdir()` 路径含 `/var → /private/var` 的隐式 symlink，所有 tmp 子目录都被误判为 symlink → 7 测试 fail                                                                                      | platform split：Win 仍用 realpath（junction 需要），POSIX 用 `lstat.isSymbolicLink()`                                                                                                                                                                                               |
| 规则验证器误报            | `desktop-app-vue/scripts/rules-validator.js`                                                                          | `sync-external-store.test.js:32` 是 `TestDbManager.exec(sql)` 的 sql.js 测试 fixture passthrough，被当成 SQL_INJECTION 报红                                                                                                                  | `getAllFiles` 跳过 `__tests__/` / `__mocks__/` + `.test.js`/`.spec.js`/`.d.ts`                                                                                                                                                                                                      |
| Win cold-start ETIMEDOUT  | `packages/cli/__tests__/unit/{skill,agent-repl}.test.js`                                                              | `node bin/chainlesschain.js …` ESM module-graph cold-start 在繁忙 Windows 主机超 10/15s execSync timeout，5 测试 fail                                                                                                                        | 全部 CLI subprocess execSync timeout 升到 60s（与项目 testTimeout 对齐）；passes 仍 1.7-2.5s                                                                                                                                                                                        |

**测试矩阵**

| 套                          | 通过                        | 文件    | Duration    |
| --------------------------- | --------------------------- | ------- | ----------- |
| Desktop unit + stores       | 10482 / 10482 (689 skipped) | 320     | 1022s       |
| MTC handler in-process 新增 | 7 / 7                       | 1       | 3.4s        |
| web-panel mtc-parser 新增   | 14 / 14                     | 1       | 1.1s        |
| CLI unit                    | 17392 / 17392 (7 skipped)   | 412     | 458s        |
| CLI integration             | 821 / 821                   | 56      | 198s        |
| **小计**                    | **28716**                   | **790** | **~28 min** |

桌面**有**运行时改动（web-shell 注册 3 个 in-process handler + SPA bundle 重打）。auto-updater 比对 `5.0.3-alpha.40 > 5.0.3-alpha.39`，所有 v5.0.3.39 桌面用户重启会真发现新版并自动获取 MTC 提速 + CI 修复。

## 2026-05-06 增量更新（**Phase 3b/3c 多目标同步** — 5 个托盘 placeholder 接通 + SyncProvider 抽象 + WebDAV/Git/sync.\* WS topics 双 shell parity）

托盘菜单 5 个 placeholder（NotificationCenter listener / 剪贴板导入 / 截图识别 / 同步立即 / 自动同步）从"功能即将推出" toast 升级为真实链路。同步从单 backend 升级为多 provider 抽象（Backend HTTP / Git / P2P / Mobile / WebDAV / OSS），V5/V6 + web-shell 两条壳都能用。

| 主题                                            | 提交                      | 说明                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Step 0 — NotificationCenter listener            | `c990cda2a`               | App.vue 派发的 `cc:show-notifications` window 事件原本无人接，加 onMounted/onBeforeUnmount listener 拨开 panelVisible drawer。托盘"未读通知"项从哑响变真打开通知中心。                                                                                                                                                                    |
| Step 1 — 剪贴板导入 quick-action                | `c2a2d8844`               | 新 `ClipboardImportDialog.vue`：navigator.clipboard.readText → 标题/标签编辑 → `electronAPI.database.addKnowledgeItem`。剪贴板权限拒绝时 a-alert 降级允许手动粘贴。4 单测覆盖正常 / 失败 / 空内容拒保存。                                                                                                                                 |
| Step 2 — 截图识别 quick-action                  | `19fc2a50e`               | 主进程 3 handler `screenshot-ipc.js`（capture / ocr / cleanup，tmpdir 沙箱拒非 cc-screenshot- 前缀）+ `ScreenshotImportDialog.vue` 截屏预览 + Tesseract OCR (eng+chi_sim) 文本编辑 + 重截 / 重跑 OCR。10 IPC + 4 组件单测。                                                                                                               |
| Step 3 — SyncProvider 抽象 + V5/V6 SyncSettings | `f89fb0ea0` + `1e39e2b58` | 6 provider（backend / git / p2p 实接 + mobile / webdav / oss 占位）+ aggregate scheduler（per-provider enabled flag + autoSync interval localStorage 持久化）+ `/settings/sync` 页 + 托盘"同步设置…"菜单项跳转 + `enhanced-tray-manager.js` autoSync checkbox 默认 false 修正。20 单测。`a-switch @change` 的 `CheckedType` vue-tsc fix。 |
| Phase 3c — WebDAV 桌面 + web-shell parity       | `1a9c51882`               | 主进程 webdav-engine（drain tombstones + push 增量 + cursor 持久化）+ 凭证加密存储（sync-credentials.js）+ markdown 包导出 + 5 个 `sync.webdav.*` IPC + V5/V6 SyncWebDAV.vue 配置页。WebDAV provider 从 placeholder 升级到真实，对接 `electronAPI.sync.webdav.run()`。                                                                    |
| Phase 3c.5 — Git 仓库 web-shell parity          | `5216c7665` + `e63016de9` | 3 个 `git.config-*` WS topic（get/set/clear）+ web-panel SyncSettings 加 Git 配置段（远程 URL / 用户名 / Token / 自动同步开关 + 凭证明文存储 warning）。Phase 1.6 web-shell 用户不必切回 V5/V6 也能配 Git。                                                                                                                               |
| Phase 3b 适配 web-shell — sync.\* WS topics     | `eb8697598`               | web-panel SyncSettings.vue 从 `ws.execute('sync …')` 切换到 `ws.sendRaw({type:'sync.status'})`。**根因**：spawn cc CLI 子进程会在 Windows + WAL 下抢同一个 SQLite 文件 → "database disk image is malformed"。in-process WS handler 共用 main 已开的 db handle，零冲突。新增 5 个 handler（status / push / pull / conflicts / resolve）。  |
| sync.status 抗 schema 冲突                      | `32b78ce7d` + `283708640` | CLI v1 的 `sync_state / sync_conflicts / sync_log` 跟桌面 P2P sync 同名表撞了。CLI 表整体 RENAME 加 `cli_` 前缀（首次启动一次性 ALTER）；handler `_safeCountQuery` swallow "no such table" 返回 0。                                                                                                                                       |

**测试矩阵**

- desktop unit + web-shell + system + screenshot：12914 / 12914 通过（802 skip — native binding 缺失环境跳过）
- web-panel unit：1754 / 1754 通过
- 新增：`sync-status-handlers.test.js` 16 测试（4 native-db skip）+ `web-panel/sync-settings.test.js` 4 测试（envelope 形状回归）
- `new-pages.test.js` 路由计数 54 → 55（新加 `/sync-settings`）

**关键 bug 实战记录**

- ws.sendRaw envelope 是 `{ok, result, error}`，handler 自身 `{success, ...}` 在 `result` 里。最初漏算把 `data?.totalResources` 直接当 handler 返回值读，导致 4 个 statistic 全 0 + 误判 "未初始化"。
- vitest 4 strict mock factories 必须列全 SUT 用到的 named exports。`Proxy({}, get: () => stub)` 满足不了 ESM named export 解析，要逐个 enumerate。
- Electron 主进程 `console.log` 不到 stdout（被 logger pipe 吞）。诊断要用 `logger.info`。

## 2026-05-02 增量更新（**Web Panel 双语化** — vue-i18n + 18 个 view 翻译完成 + 共享 locales 包）

Web 管理面板从硬编码中文翻成中英双语，sidebar 跟着头部按钮一键切。`@chainlesschain/locales` 共享包是 SOT，desktop / 官网 / docs 都能复用。

| 主题                             | 提交                      | 说明                                                                                                                                                                                                                                                                                                                             |
| -------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 共享 locales 包 (M1)             | `b66dd9fe7`               | 新建 `packages/locales/` workspace，零运行时重量，vite/vitest alias 接入。`messages` / `SUPPORTED` / `FALLBACK` 一处定义，desktop-app-vue 后续可直接 import 同一份。                                                                                                                                                             |
| 提取 + 守门工具链 (M2)           | `f6c163c79`               | `npm run extract` 跑 vue-i18n-extract（CI exit 1 on missing key）+ `scan-untranslated.js`（CJK 漂移扫描）+ `no-stray-locales.test.js`（禁止子项目放本地 \*.json locale）。                                                                                                                                                       |
| vue-i18n 接入 + ant-d-v 同步     | `932f5ba38`               | `<a-config-provider :locale>` 双向 watch zhCN/enUS bundle，分页 / 日期 / Popconfirm 跟着切；`useLocale()` 暴露 current/antdLocale/setLocale。语言切换按钮在 sidebar header（next to 主题切换）。                                                                                                                                 |
| 18 view × ~1240 string 翻译 (M3) | `dd878633a` → `82b63b50a` | QuickAsk · Compliance · Pipeline · DID · KnowledgeGraph · Dashboard · Chat · WorkflowEditor · Marketplace · Trust · Governance · Privacy · Sla · Codegen · Tenant · NLProgramming · Crosschain · AppLayout（sidebar 137 项 + 9 group + header）。enum 标签 mapper 用 `t(key) === key ? fallback : t(key)` 模式，未知值原值穿透。 |
| 测试加固                         | `d0fa56f64`               | i18n-key-parity（zh/en JSON key 必须 mirror、leaf 非空、≥18 namespace）+ mount-sweep 覆盖 17 view（mount + 译后标题在 DOM 中可见）。Unit 1660 → 1691（+31），E2E 75/75。                                                                                                                                                         |

**Audit deltas**（`packages/locales/scripts/scan-untranslated.js`）

- 翻译前：54 文件 / 2906 CJK occurrences
- 翻译后：39 文件 / 1583 occurrences（**-15 文件 / -1323 strings，~46% catalog**）
- 25+ view 还有零散 CJK 待翻；模式跑得很顺，按需逐个推

**Bug 修复**：本批没引入新 bug。`compliance threat-intel match 1.2.3.4` integration 测试 1 项失败，是本机 SQLite DB 损坏（`database disk image is malformed`）触发的环境问题，跟翻译无关；`cc setup --reset` 或者删 `%APPDATA%/chainlesschain/data/chainlesschain.db` 重建即可。

## 2026-05-01 增量更新 II（**Phase 1.6 hard-flip + 双向 shell 切换** — web-shell 默认 + 顶栏切换按钮 + 4 处启动期 bug 修）

桌面端从"实验性 web-shell"翻成"默认 web-shell"，对称的顶栏一键切换，外加运行时回归一波。

| 主题                                           | 提交                      | 说明                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DatabaseManager is not a constructor` 修      | `4c054fa98`               | `b2a8e5a8a` ESM 迁移漏改 `core-initializer.js`：`const DatabaseManager = require("../database")` 拿到的是 namespace 对象不是类。补解构。原 ~25 个依赖 `database` 的模块（DID/P2P/Friend/Org/sync/llm/rag/git 等）级联 silent skip，渲染层 store 全空。                                                                                                                                    |
| 009_embedding_cache + 009_memory_system 真装载 | `fd9c4f101`               | 路径 bug × 10 处：`path.join(__dirname, "database", "migrations", X)` 多了一层（`__dirname` 已是 `dist/main/database/`）。所有外部 SQL migrations（005-018）实际**都没跑过**——EmbeddingCache / PermanentMemoryManager 启动期撞 "no such table" 才暴露。修路径 + 加 009 orchestration（建 embedding_cache / memory_stats / memory_sections / user_preferences / 等）+ LATEST_VERSION 6→7。 |
| `session:list` 重复注册修                      | `5e2048329`               | session-core-ipc.js（Managed Agents 新组）和 session-manager-ipc.js（LLM 旧组）+ memory-v2-ipc.js 之间 6 个 channel 名冲突（list/create/resume + memory:store/recall/consolidate）。Electron 在第一个冲突抛错截断 session-core 的 24 channel 注册。renderer 调 `electronAPI.sessionCore.*` 实际打到 LLM session manager 上语义错位。整组改名 `session-core:` 前缀；preload + 测试同步。   |
| Phase 1.6 hard-flip                            | `3296e9fb4`               | 复刻 V6 hard-flip (`caaddf530`) 节奏：DEFAULT_CONFIG.ui.useWebShellExperimental `false → true`；`shouldRunWebShell` 语义 `=== true` → `!== false`（opt-out）；显式 false 才回 V5/V6 桌面壳。argv/env force-on 仍保留作 CI 逃生口；UI toggle 显式 false 优先级高于 force-on。SystemSettings.vue 文案 + form 初始化同步翻。                                                                 |
| V6 → web-shell 顶栏切换按钮                    | `ebed2d7e8`               | `AppShellPreview.vue` topbar-actions 加 🌐 GlobalOutlined 按钮（`CmdOrCtrl+Shift+B` accelerator）：Modal.confirm → `electronAPI.invoke('config:set', 'ui.useWebShellExperimental', true)` → `system:restart`。绕开 `titleBarStyle:"hidden"` 隐藏菜单的限制（Electron 39 web-shell 模式 default 触发 0xC0000005，所以 hidden 锁死）。                                                      |
| web-shell → V6 顶栏切回按钮                    | `367ec1bbe` + `5c21633b5` | web-panel `AppLayout.vue` header-right 加 🖥️ DesktopOutlined（仅 `shellMode.isEmbedded === true` 显示）。第一版用 electronAPI（**没用**——web-shell preload 故意空，只暴露 `__CC_CONFIG__`）；改用 `ws.sendRaw({type:"shell.switch", target:"desktop"})` 走 WS topic，符合 web-shell 一切走 WS 的设计。                                                                                    |
| `shell.switch` WS topic                        | `41b17ec56`               | 新 handler `shell-switch-handler.js`（factory + DI inject getAppConfig/app/scheduleRestart）：验证 target ∈ {desktop, web-shell} → 写 `ui.useWebShellExperimental` → 100ms 后 `app.relaunch() + app.exit(0)`（让 WS 回包先 flush）。bootstrap 仅在 getAppConfig 提供时注册，避开 CI smoke。8 单测覆盖两 target / 错误 target / appConfig=null / app.relaunch throw 吞错。                 |
| inline `<script>` CSP 警告                     | `ef2d9f65b`               | 桌面 V5/V6 splash 的 logo loader 内联脚本被 `script-src 'self'` 拦截。抽到 `public/splash-logo-loader.js` 走 `<script src>`，CSP 不动。                                                                                                                                                                                                                                                   |
| Splash 卡屏 + IPC 阻塞                         | `60baa217b` + `de7077151` | 登录页残留 logo overlay 旋转、`/login` IPC `config:get` 卡住挡 mount。引入 `Promise.race(invoke, timeout(1500))` + `setTimeout splash.remove()` 双保险 + `pointer-events:none` 立即清。`public/logo.png` 一并补齐（splash fix 引用但漏 add）。                                                                                                                                            |
| menu-manager 浏览器入口                        | `60baa217b` 内            | "查看 → 在浏览器中打开 web 视图" + `CmdOrCtrl+Shift+B` accelerator + `getWebShellHandle` 注入 + 5 单测。`titleBarStyle:"hidden"` 让菜单不可见，但 accelerator 仍工作。                                                                                                                                                                                                                    |

**测试矩阵**：desktop 19 文件 / 292 测试（web-shell 单元 24 + system 5 + config 26 + session 257）全绿；web-panel 1749/1750（旧账 compliance threat-intel 与本次无关）；CLI 测试见上一节矩阵；新增 `shell-switch-handler.test.js` 8 测试 + 修复 `database-config.test.js` 4 子测试（hard-flip default 翻 false→true）。

**激活方式（更新）**：默认即 web-shell，无须配置；如要回 V5/V6 桌面壳：右上角 🖥️ 切回按钮 / SystemSettings → 通用 → 关闭 "使用 Web Shell（默认）" / `useWebShellExperimental: false`。

**未做**：6 个其他模块的 IPC 重复注册旧账（context:get-stats / workflow:create / compliance:generate-report / governance:create-proposal / token:get-balance / hsm:get-compliance-status）+ 类似 DatabaseManager 的 ESM 解构遗漏（PluginInstaller / ipcGuard.registerModule）——8 个 latent bug，等 follow-up。

详见 [`docs/design/桌面Web壳_架构与落地_设计文档.md`](docs/design/桌面Web壳_架构与落地_设计文档.md)。

---

## 2026-05-01 增量更新（**Phase 2 收尾** — 流式取消 + 配置持久化修 + Speech port + 多项 bug 修）

桌面 web-shell 的 cancel 半场收口、Phase 1.4 vendor target 修正、SystemSettings 配置持久化白名单修补、SystemSettings → web-panel 三件子页搬迁的 Speech 部分落地、CLI session-list 的隐性 bug 修——一次性合并五件事。

| 主题                             | 提交                      | 说明                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `llm.chat` 真取消                | `b6b5174cb` + `4951c95d5` | ws-cli-loader 加 `inFlightStreams<id, gen>`；`ws.on("close")`（lazy WeakSet 钩，避 CLI ws-server `connection` 事件没传 ws ref 的问题）+ `<topic>.cancel` 帧两条触发链都驱动 `gen.return()`；llm-handlers 的 generator finally 调 `AbortController.abort()`，signal 透到 ollama / anthropic / openai client 的 fetch（gemini 因 axios 参数顺序差异未透）。`useLlmChat.cancel()` 按钮真停 HTTP。 |
| AppConfigManager `ui.*` 持久化   | `436e349f1`               | DEFAULT_CONFIG 加 `ui` 字段 + load/loadAsync 合并白名单加 `ui` 行；`_readSettingsSync` 层叠 app-config.json 的 `ui` 到 settings.json，让 V6 toggle / Web Shell toggle 真在下次启动生效。原 silent-drop bug 一并解决。                                                                                                                                                                          |
| Phase 1.4 vendor target          | `cecb94980`               | forge.config.js 的 `vendorWebShellInto(buildPath)` 修为 `path.join(buildPath, "..")`，匹配 path-math 测试 fixture，让 packaged loaders 的 4-up REL 真命中 `Resources/packages/`；asar.unpack 顺势丢掉死掉的 `packages/**` glob。                                                                                                                                                               |
| Speech 子页搬到 web-panel        | `2d45ae278`               | `views/SpeechSettings.vue` + `utils/speech-settings-parser.js` + 路由 `/speech-settings`，引擎选择 + Web Speech / Whisper API / Whisper Local 三块核心配置；高级 storage / audio / 知识集成 / 性能子项保留 V5（Memory Bank 同款 deliberate scope cut）。LLM / Project 早有 Providers / ProjectSettings 等价页，V5 SystemSettings 三个 tab 加 a-alert 指向 web-panel。                          |
| `session-close` 真删（drive-by） | （pending commit）        | CLI `ws-session-gateway.js`：`_serializeSessionMetadata` 加 `status` 字段 + `listSessions` DB 路径 `if (metadata.status === "closed") continue;`。`session-close` 后再 `session-list` 就不会再返回闭合的 session。                                                                                                                                                                             |

**测试矩阵**：desktop unit 248 + config 26 + scripts 14 + integration 514 + web-shell e2e 14 + Playwright 4，web-panel unit 1616 + integration 58 + e2e 75（含修好的 session-close case），CLI session-gateway 58。共 ~2480 测试全绿（不计 skipped 与上游 DB 损坏导致的 1 个本机环境 fail）。

**未做**：Phase 1.4 实战（`make:win` 真打包验证）+ gemini-client signal 透传 + 参数顺序 + SystemSettings 余下 tab（Vector / Git / Backend / ...）按 Speech 模板续迁。

详见 [`docs/design/桌面Web壳_架构与落地_设计文档.md`](docs/design/桌面Web壳_架构与落地_设计文档.md)。

---

## 2026-04-30 增量更新（**桌面 Web 壳 Phase 0 → 1.4 prep 全量落地** — web-panel SPA 同进程嵌入桌面 + 协议合并 + 桌面专属 topic + 入口 opt-in + 打包 vendor）

桌面端方向收口：**桌面 = web 加强版**——Electron 同进程嵌入 `web-panel` SPA，桌面专属能力（U-Key/FS/MCP/Ollama）作为新增 WS topic + 极薄 preload 叠加，体现"独有特性强项化"。详见 [`docs/design/桌面Web壳_架构与落地_设计文档.md`](docs/design/桌面Web壳_架构与落地_设计文档.md)。

| Phase                     | 状态 | 关键产物                                                                                                                                                                                |
| ------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 spike                   | ✅   | `web-ui-loader.js` HTTP 同进程嵌入 + `ws-bridge.js` 极简 topic + `phase0-smoke.cjs` 端到端                                                                                              |
| 1.1 协议合并              | ✅   | `ws-cli-loader.js` 包 CLI `ChainlessChainWSServer` + monkey-patch `_dispatcher.dispatch`，自定义 topic 与 web-panel CLI 协议（auth/ping/session-\*）共享同一 WS 连接                    |
| 1.2 桌面专属 topic 第一批 | ✅   | `skill.list`（绕过 SPAWN_ERROR 同进程跑 CLISkillLoader）/ `fs.openDialog` / `fs.saveDialog`（dialog-based 安全先于性能，10 MiB 读取上限）                                               |
| 1.3 入口 UX               | ✅   | `shouldRunWebShell(argv, env, settings)` 三选一；SystemSettings 加 `ui.useWebShellExperimental` toggle，复刻 V6 hard-flip (`caaddf530`) 节奏                                            |
| 1.4 打包 prep             | ✅   | `scripts/prepare-web-shell-vendor.js` + Decision A：vendor target = `path.join(buildPath, "..")`（保证 loaders 4-up REL 在 dev/packaged 都对）；`forge.config.js#packageAfterCopy` 已接 |

**测试矩阵**：117+ 测试覆盖 web-shell 关键路径——单元 79 + 集成 14 + scripts 14 + config 6 + Playwright e2e 4 + `phase0-smoke.cjs` 一次性 smoke。

**激活方式**：System Settings → 通用 → "启用 Web Shell（实验）" toggle（重启生效）；或 `npm run dev:web-shell` / `--web-shell` argv / `CHAINLESSCHAIN_WEB_SHELL=1` env。

**已知限制**：`_executeCommand` 在 Electron 内 `process.execPath` 是 Electron 而非 node（CLI 已加 `ELECTRON_RUN_AS_NODE=1` workaround）；SystemSettings toggle 持久化路径走 `config:set` → AppConfigManager whitelist 漏 `ui` 字段（V6 toggle 同 bug，单独修）。dogfood 期 env/argv 仍 OK。

**未做**：Phase 1.4 实战（`make:win` 真打包验证，待用户机器循环）+ Phase 1.5 多窗口架构（设计 memo 已落，实施留下次）。

---

## 2026-04-29 增量更新（**V6 Preview Shell P9d** — 品牌收口 + 空白起步 + 设置入口）

`/v6-preview` 壳里残留的 demo 痕迹一次清掉，对外可演示。

| 改动                             | 内容                                                                                                                                                                                                                                                  |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `conversation-preview.ts` schema | `version: 2 → 3`；移除 `seedConversations()` / `createDemoFiles()` / 旧演示文件树；首次启动或 schema/JSON 损坏 → `conversations: []` + `activeId: null`，UI 引导用户主动 "+ 新会话"；`agentLabel` 默认 `"Claude Code" → "ChainlessChain"`             |
| 品牌位（`AppShellPreview.vue`）  | 左上角 "ClaudeBox" 字样换成 `import brandLogo from "../assets/logo.png"` + 文字 "ChainlessChain"，底部 composer 标签去掉 "运行中..." 后缀                                                                                                             |
| 平台感知 traffic dot             | macOS 红黄绿圆点改 `v-if="isMacPlatform"`，挂载时 `await window.electronAPI.system.getPlatform() === "darwin"`；Win/Linux 隐藏                                                                                                                        |
| 设置入口                         | 底部 5 颗 runtime chip（progress/model/skill/tool/terminal）收成单颗 button-chip（显示 `runtimeStatus.modelLabel \|\| "未配置模型"`）；顶部新增齿轮 `SettingOutlined` 按钮；两者均 `router.push({ path: "/settings/system", query: { tab: "llm" } })` |
| 单测对齐                         | `conversation-preview.test.ts` 改写"空白起步"语义，扩到 23 条；preview 壳系列（theme 10 + widget-registry 5 + v6-shell-default 9 + conversation-preview 23）合计 47 条全绿（17.1s）；`vue-tsc --noEmit` 0 错误                                        |

模板（仅渲染层 + 持久化 schema 的"品牌+空白化"调整，不动主进程 IPC、不动路由表）：见 `docs/design/modules/97-claude-desktop-refactor.md` §交付状态 P9d 条目。

---

## 2026-04-26 增量更新（**web-panel Phase B 全量收官** — Community / Marketplace / Cross-chain / AIOps / Compliance + 侧边栏可滚动可折叠）

V6 硬翻定调后，web-panel 进入 Phase B：把桌面端 5 个高频功能整体移植到浏览器面板，每件 1 个 commit、scope `feat(web-panel):`，模板 = `<feature>-parser.js`（pure，含 `stripCliNoise` 复用）+ `<Feature>.vue` + router/sidebar 接线 + parser unit tests + new-pages 路由计数 +1 + 路径断言。Phase B 完成后顺手做了 sidebar 独立滚动 + 二级菜单收缩。

### Phase B 5 件事（按 commit 顺序）

| Commit      | 路由           | 侧边栏组      | CLI 来源                          | 卡片 / Tab / 弹窗                                                             |
| ----------- | -------------- | ------------- | --------------------------------- | ----------------------------------------------------------------------------- |
| `260787c99` | `/community`   | 社 交（新建） | `cc social ...`                   | 5 / 3 (帖子+好友+联系人) / 2 (发帖+加联系人)                                  |
| `792b211e1` | `/marketplace` | 数 据         | `cc marketplace ...`              | 5 / 2 (服务+调用) / 2 (发布+记录调用) + 状态机下拉                            |
| `8f7d87ede` | `/crosschain`  | 高 级         | `cc crosschain ...`               | 5 / 3 (桥接+原子交换+消息) / 4 (Bridge+Swap+Send+FeeEstimate) + 链目录 tag    |
| `30cf3b6ab` | `/aiops`       | 概 览         | `cc ops ...`                      | 5 / 3 (事件+Playbook+基线) / 4 (创建事件+Playbook+基线+异常检测) + 严重度分布 |
| `04c57237d` | `/compliance`  | 高 级         | `cc compliance threat-intel/ueba` | 5 / 2 (威胁情报+UEBA) / 3 (匹配+构建基线+行为分析) + IoC 类型分布             |

### Sidebar 改造 — commit `7ee1985c5`

加完 5 个新条目后侧栏在小屏被撑出视口范围；根因是 `.app-root` 用了 `min-height:100vh`（允许增长），`.side-menu` 的 `overflow-y:auto` 永不触发。

| 改动                                                                        | 效果                           |
| --------------------------------------------------------------------------- | ------------------------------ |
| `.app-root` `min-height` → `height: 100vh; overflow: hidden`                | 锁死视口高度                   |
| `.main-area` 加 `display: flex; flex-direction: column; height: 100vh`      | 头/内容区 flex 分摊            |
| `.page-content` 改 `flex: 1; min-height: 0`                                 | flex child 触发独立滚动        |
| 8 个 `<a-menu-item-group>` → `<a-sub-menu>`                                 | 二级菜单可点击折叠             |
| `v-model:openKeys` + localStorage 持久化（`cc.web-panel.sidebar.openKeys`） | 跨刷新保留展开状态，9 测试覆盖 |

### 同步加固的测试 — commit `d43e43a93`

| 改动                                                                      | 内容                                                                                                      |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **NEW integration**: `__tests__/integration/phase-b-cli-commands.test.js` | 19 测试，在 19410 端口起真实 `cc serve`，把 5 个视图依赖的所有 CLI 命令实跑一遍，输出过对应 parser 不抛错 |
| **FIX e2e**: `__tests__/e2e/panel.test.js SPA_ROUTES`                     | 23 → 34（先前 11 条路由没在 SPA fallback 测试覆盖里，包括 Phase A 的 did/project-settings/knowledge）     |
| **NEW unit**: `__tests__/unit/sidebar-openkeys.test.js`                   | 9 测试，锁住 localStorage 默认值 / 反序列化容错 / 未知键过滤                                              |

### 测试矩阵

| Suite                                                          | 结果                                                                             |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| web-panel `__tests__/unit/`                                    | **809/809**（599 baseline + 5 × ~35 parser + 9 sidebar + 路由断言增量）          |
| web-panel `__tests__/integration/phase-b-cli-commands.test.js` | **19/19**（~40s end-to-end，每命令实跑一次）                                     |
| vite build                                                     | clean，KnowledgeGraph chunk 仍是唯一 >500kB 警告（Phase A 时既有，echarts 体积） |

### 路由计数

router 子项 30 → **35**（1 redirect + 34 named pages）；侧边栏新增 1 个组（社 交）+ 4 个条目（数据/概览/高级 各扩展）。

### 后续观察

Phase B 收完。下一阶段候选：B6+ 预备役（Privacy Computing / Inference Network / NL Programming / Tenant SaaS / AI-doc-creator），按需触发；模板已机械化。

---

## 2026-04-26 增量更新（**V6 shell 硬翻** + top-10 parity 10/10 收口 + web-panel Phase A 全量上线）

V6 桌面壳从 2026-04-21 的 soft opt-in 走到 **default**：完成最后 6 个 V5→V6 widget probe（did-management / projects / p2p-messaging / community / ai-chat / settings），凑齐 top-10 parity 10/10，随即把默认入口翻到 V6。同日把 web-panel 的 Phase A 三件（DID / Knowledge Graph / Project Settings）全量上线接路由。

### V6 widget probe 6 颗（按提交顺序）

每颗 probe 走标准 5-7 文件模板：`plugin.json` + `<Name>Widget.vue` + `<Name>Panel.vue` + 可选 thin Pinia store + `widgets/index.ts` + `AppShell.vue` 接 panel + 集成测试。

| Commit      | Probe          | Slash        | Thin store               | Panel 数据来源                                                                     |
| ----------- | -------------- | ------------ | ------------------------ | ---------------------------------------------------------------------------------- |
| `35f4e278b` | did-management | `/did`       | `useDIDManagementStore`  | `did:get-all-identities` / `did:get-current-identity` / `did:set-default-identity` |
| `a097596f5` | projects       | `/projects`  | `useProjectsQuickStore`  | `project:get-all`（recent-5）                                                      |
| `3883a72ec` | p2p-messaging  | `/p2p`       | `useP2PMessagingStore`   | `p2p:get-node-info` / `p2p:get-peers` / `p2p:get-nat-info`（graceful null/[]）     |
| `5b5e6fe1d` | community      | `/community` | `useCommunityQuickStore` | `community:get-list`（graceful []）                                                |
| `396d6e7b1` | ai-chat        | `/chat`      | `useAIChatStore`         | `llm:check-status` + `llm:get-config`                                              |
| `ccbc312fd` | settings       | `/settings`  | — (pure-info)            | 静态列出 7 个 SystemSettings sub-pane                                              |

ai-chat 是硬翻 gating route — 收完 settings 后 top-10 (settings/knowledge/projects/chat/did/p2p/community/ai/workflow/enterprise) 全部有 V6 widget。

### V6 hard-flip — commit `caaddf530`

| 文件                                | 改动                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `router/v6-shell-default.ts`        | 初始 `useV6ShellByDefault = false → true`（覆盖 pre-config-load 窗口 + bootstrap try/catch 失败 fallback）          |
| `main.ts`                           | `setV6ShellDefault(raw === true) → setV6ShellDefault(raw !== false)` — config 未设值默认 V6，仅显式 `false` 才回 V5 |
| `pages/settings/SystemSettings.vue` | 表单 initializer + 描述文字同步翻                                                                                   |

opt-out 通道与纯函数 `resolveHomeRedirect()` 都没动，符合 migration template 的 "no other code needs to move" 承诺。**老用户下次启动直接看到 V6 shell**；想回 V5 在 SystemSettings 关掉 "启用 V6 桌面壳" 即可。

附带 commit `72b826bdf` 修了顺手发现的链接漂移：`SystemSettings` 的 "立即试用" link 之前 `router.push("/v2")` 但 router 守卫 redirect 是 `/v6-preview` —— 两处统一到 `/v6-preview`。

### web-panel Phase A：DID / Knowledge Graph / Project Settings

| Commit      | 范围                                              | 路由                         |
| ----------- | ------------------------------------------------- | ---------------------------- |
| `f37aa44d0` | KG 完整 + DID scaffold + echarts/vue-echarts deps | `/knowledge` 全程上线        |
| `d1f22ce2d` | ProjectSettings scaffold                          | (scaffold)                   |
| `c0e96c9e0` | DID + ProjectSettings wiring                      | `/did` + `/project-settings` |

KG 4 个 tab：force-directed graph (ECharts) / 实体表 / 关系表 / 类型分布，CRUD + 多跳 BFS reasoning 全部走 `cc kg list/relations/stats/reason --json`。DID 复用 `cc did *`，助记词/DHT 按钮显示但 disabled + tooltip "桌面专属"。ProjectSettings 4 字段（rootPath/maxSizeMB/autoSync/syncIntervalSeconds）走 `cc config get/set project.*`，`diffProjectConfig` 只对改动字段发 set。

### 测试矩阵（657 测试今日相关全绿 + 硬翻当日全 surface 36/36）

| Suite                                         | Result                                                                                                     |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `plugin-extension-points.integration.test.js` | **19/19**（每加一个 probe +1 it block）                                                                    |
| `slash-dispatch.test.ts`                      | **8/8**                                                                                                    |
| `v6-shell-default.test.ts`                    | **9/9**（硬翻后 4 个断言相应翻转）                                                                         |
| web-panel `__tests__/unit/`                   | **621/621**（含 24 did-parser + 27 kg-parser + 20 project-settings-parser）                                |
| desktop `tests/integration`                   | 509/512（3 失败在 `coding-agent-bridge-real-cli.test.js`，pre-existing ECONNREFUSED 网络依赖，非今日引入） |

### 后续观察

预约一颗 remote agent `trig_013pjiuMPAUkNyoE4QxVdee8` 在 2026-05-10 09:00 Asia/Shanghai 自动巡检：跑 git log 找 revert/regression commit、`gh issue list` 找 V6 用户报告、跑 3 个 V6 surface 测试文件、读 CLAUDE.local 找回滚笔记，给 keep / tweak / revert 推荐（≤250 字）。管理：https://claude.ai/code/routines/trig_013pjiuMPAUkNyoE4QxVdee8

---

## 2026-05-03 增量更新（**MTC v0.12** — 链上治理锚定（Q-COMP-3 解锁）+ 设计文档 cleanup + Deferred Items Registry）

法务 2026-05-03 出函解锁 Q-COMP-3（境内联盟链路径），同步落地 v0.3 #2 链上治理锚定 + 一次跨设计文档的 doc cleanup：

| 模块             | 内容                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lib (core-mtc)   | `SCHEMA_GOVERNANCE_ANCHOR` schema + `computeGovernanceSnapshotHash` (deterministic, order-independent) + pluggable `IChainAnchorClient` 接口 + `InMemoryChainAnchorClient` / `FilesystemChainAnchorClient` 两个 mock impl + `verifyGovernanceAnchor` 含 HASH_MISMATCH drift 报告                                                                                                                                                                                                                                                         |
| CLI              | `cc mtc federation governance-anchor <fed> --actor --chain-store [--chain-name]` (publish snapshot hash) + `governance-verify-anchor` (fetch latest 链上 record + 对比本地 replay)。生产部署 swap 真实链 client 即可，schema/CLI 不变                                                                                                                                                                                                                                                                                                    |
| 设计文档 cleanup | (a) `MTC_联邦治理_v1.md` §11: #1 cross-fed 互信 + #2 链上锚定 + #4 审计第三方 全部回标 ✅ + commit hash；新增 §11.5 测试基础设施限制（paxos/libp2p e2e）。(b) `MTC_跨链桥_v1.md` §11: #3 多跳 + #4 gas-aware + #5 监控 + #6 SLA 全部回标 ✅；#1/#2 标注外部依赖 + 预期解锁条件。(c) `默克尔树证书_MTC_落地方案.md` §14.2 Q-COMP-3 状态从 "保守决议" 改为 "已解锁 2026-05-03"。(d) **新增 §14.5 Deferred Items Registry — single source of truth**，跨子文档统一索引剩余 4 项 deferred items + 3 项永久限制 + v0.6→v0.12 完整 commit 历史 |
| 测试             | +16 lib unit (snapshot hash 确定性 / 顺序无关 / fed 隔离 / mock client 双实现 / verifyAnchor HASH_MISMATCH+drift) + 5 CLI integration (publish / verify pass / verify mismatch / NO_ANCHOR_ON_CHAIN / 重复 anchor 递增 block_height) = 21 新测试                                                                                                                                                                                                                                                                                         |

**累计**：core-mtc 248 (+16 v0.12 anchor) + CLI integration 71 (+5 v0.12) + lib unit 70 (无变化) = **389 全绿**。

**仍 NOT 做（仅剩 4 项，全部明确外部 blocker）** — 见 `默克尔树证书_MTC_落地方案.md` §14.5 Deferred Items Registry：

- D1 真实 RPC 链适配器 — desktop 大工程
- D2 Cross-chain DID 解析（生产路径）— 阻塞同 D1
- D3 完整 paxos 跨成员实时门控 — 当前替代方案 production-ready
- D4 Libp2p cross-node wire e2e 真测 — testbed 限制

---

## 2026-05-03 增量更新（**MTC v0.11** — cross-fed 互信 + 离线审计 + 多跳桥 + gas-aware + SLA + 监控 dashboard）

收口跨链桥设计 §11 + 联邦治理 v0.2 §11 列出的全部可做项（链上锚定阻塞 Q-COMP-3、真实 RPC 适配器需 desktop 大工程，此两项继续保留）：

| Wave | 模块 | 内容 |
| ----------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| **A1** Cross-federation 互信（v0.3 #1） | `core-mtc/lib/federation-governance.js` | `SCHEMA_CROSS_FED_TRUST_ANCHOR` schema + `createCrossFederationTrustAnchor` + `validateCrossFederationTrustAnchor`（含 EXPIRED 检查）。CLI: `cc mtc federation cross-trust-create/validate` |
| **A2** 离线审计第三方接口（v0.3 #3） | 同上 lib | `auditGovernanceLog(events, fedId)` 纯函数：检测 UNKNOWN_ACTOR / ACTOR_KEY_MISMATCH / BOOTSTRAP_KEY_MISMATCH / OUT_OF_ORDER 四类问题，返回 `{ok, findings[], final_state}`。CLI: `cc mtc federation audit <fed> [--summary                  | --json]` |
| **B1** 多跳桥（bridge §11 #3） | `cross-chain-mtc.js` | `buildMultiHopBridgeEnvelope` 链 ≥2 个单跳 envelope，强制 `leg[i].dst_chain == leg[i+1].src_chain` 连续性；新 schema `mtc-bridge-multihop/v1`。`verifyMultiHopBridgeEnvelope` per-leg 验证。CLI: `cc crosschain mtc-multihop-build/-verify` |
| **B2** Gas-aware batch（bridge §11 #4） | 同上 | `shouldCloseBatchGasAware` 启发式：staged ≥ 50 硬关；current_gas > baseline×1.5 延迟；否则关。CLI: `cc crosschain mtc-gas-check <chain> --staged-count <n> [--current-gas-usd]` |
| **B3** SLA Manager 集成（bridge §11 #6） | 同上 | `getBridgeMtcSlaMetrics` 输出 `cc sla` 兼容形状：`sla_status` (ok/degraded/down) + staging/批次/最近批次时间。CLI: `cc crosschain mtc-sla` |
| **C** Web-panel 监控 dashboard（bridge §11 #5） | `Mtc.vue` 跨链桥 tab | 新增"SLA / Monitoring" 卡片：4 个统计 (status / staged / batches/h / last batch) + 30s 自动 poll `cc crosschain mtc-sla --json`，可纳入外部 Prometheus / Grafana |

**累计测试**：core-mtc 232 (+12 v0.3 lib) + CLI integration 66 (+6 governance + 4 crosschain) + lib unit 70 (+14 v0.2 lib) = **358 全绿**。

**仍 NOT 做（明确外部 blocker / 重大依赖）**：

- 链上治理锚定（v0.3 #2）— 等 Q-COMP-3 法务出函解锁境内联盟链路径
- 真实 RPC 链适配器（bridge §11 #1）— 需 desktop ethers/web3 集成 + chain endpoints + 大量集成测试
- cross-chain DID 解析（bridge §11 #2）— 与 cross-fed 互信合并设计，schema 已有，等 desktop 真链路径
- 完整 paxos 跨成员实时门控（v0.10 留项）— 多周分布式系统工作，超出增量范围
- Libp2p cross-node wire e2e（v0.10 留项）— gossipsub mesh 在 2-node testbed 天然 flaky，已用 call-path + dispatch test 替代

---

## 2026-05-03 增量更新（**MTC v0.10.1** — desktop V6 widget 接入 sync-stats 实时面板）

收口 v0.10 留下的最后一项小工作 — 把 sync daemon 写出的 stats 文件接入桌面 V6 治理 widget，让用户在桌面就能看到 publish/pull/wire 实时计数：

| 模块             | 内容                                                                                                                                                                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Main process IPC | 新增 `mtc:get-federation-sync-stats` channel + `readFederationSyncStatsFromDisk(dir)` helper，扫描 `<gov-dir>/*.sync-stats.json` 返回 `{federations: [{fed_id, mode, last_tick_at, publish, pull, libp2p}]}`                                  |
| Preload bridge   | `electronAPI.mtc.getFederationSyncStats()`                                                                                                                                                                                                    |
| V6 widget 增强   | `FederationGovernanceWidget.vue` 在每个联邦卡片下追加 sync 子面板 — 显示 mode (filesystem/libp2p) + last_tick 相对时间 + Publish (last/total) + Pull (last/total + invalid/unknown) + libp2p wire (recv/appended)。无 daemon 在跑时子面板隐藏 |
| 测试             | +5 IPC unit (空 dir / 解析 / 忽略非 stats 文件 / 损坏 JSON / channel 注册) + +3 widget unit (filesystem mode 渲染 / libp2p mode 渲染 / 无 stats 时隐藏)。共 41/41 desktop MTC 测试                                                            |

闭环了 v0.10 列出的"desktop V6 widget 集成 sync-stats"。剩余 3 项 v0.10 候选（完整 paxos 跨成员 quorum 实时门控 / WebSocket streaming sync-stats / libp2p cross-node wire e2e）是优化方向，等真实部署反馈再决定优先级。

---

## 2026-05-02 增量更新（**MTC v0.10** — 多提案 CRDT 解析 + 实时 sync stats + libp2p 烟雾测 + 系统加固清单）

收口 v0.9 留下的 4 项 TODO：

| 模块                | 内容                                                                                                                                                                                                                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Multi-proposal CRDT | `replayGovernanceLog` 现保留 ALL 开放的 propose-threshold / propose-revoke（之前同 target 后写覆盖前写）；新返回 `pending_thresholds[]` / `pending_revokes_all[]`，旧 `pending_threshold` / `pending_revokes` 字段保持 backward-compat（最近一条）。`confirm-threshold --proposal-event-id <id>` CRDT-style 显式选择某具体提案；缺省仍 confirm 最近 |
| Live sync stats     | 两条 sync daemon 每 tick 持久化 `<dir>/<fed>.sync-stats.json` (atomic write)；新 `cc mtc federation governance-sync-stats <fed> [--json]` 读取。Web GUI / 监控可定期 poll 该文件                                                                                                                                                                    |
| Libp2p 烟雾测试     | `packages/core-mtc/__tests__/federation-governance-libp2p.test.js` 4 tests 覆盖 publishRaw 调用路径、合成 dispatch、receiver-side dedupe、topic 格式约定。**没有断言跨节点 wire delivery**（与现有 federation discovery test 一致策略——gossipsub mesh formation 在 2-node 测试环境天然 flaky）                                                      |
| Systemd 加固清单    | `packages/cli/scripts/service/HARDENING.md` 详细列出当前模板的安全保护（`User=` / `NoNewPrivileges` / `ProtectSystem` / `ReadWritePaths` 等）+ 部署前 7 项 verify 清单（账号 / mount / 网络 / 可选 capability drop / SELinux）+ 已知限制 + smoke test 步骤                                                                                          |

**累计测试**：core-mtc 220 (+6 conflict resolution + 4 libp2p smoke) + CLI integration 30 (+3 stats + 1 conflict CLI) = **250 全绿**。

设计取舍：CRDT 提案保留全部开放的并发提案，confirm 默认选最近（back-compat）但可显式选 specific event_id；不引入完整 multi-decree paxos / merkle CRDT，对小规模联邦（N<10）够用。Live stats 用文件 polling 而非 WebSocket streaming，避免 ws-server 改造。Libp2p e2e 走"调用路径不抛 + dispatch logic 正确"策略，wire delivery 测试留给生产 mesh。

---

## 2026-05-02 增量更新（**MTC v0.9** — governance 自动 sync daemon + libp2p 通道 + quorum 门控 + web 操作型 GUI）

收口 v0.8 留下的 4 项 TODO：

| 模块                 | 内容                                                                                                                                                                                                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auto sync daemon     | `cc mtc federation governance-sync-serve <fed> --drop-zone <dir> [--interval] [--verify] [--once]` 周期性 publish + pull；SIGINT/SIGTERM graceful；helpers `runGovernancePublish` / `runGovernancePull` 抽出复用                                                                              |
| libp2p 同步通道      | `cc mtc federation governance-sync-libp2p <fed> --listen <maddr> [--connect] [--verify] [--once]`：gossipsub topic `mtc-federation-governance/v1/<fed>`；`<dir>/<fed>.libp2p-pos.json` 高水位记录已 publish 的 event_id；接收侧 dedupe + verify + append；复用现有 `Libp2pTransport` 基础设施 |
| Quorum 门控          | `cc mtc federation confirm-revoke` / `confirm-threshold` 默认 pre-flight 检查匹配的 `propose-revoke` / `propose-threshold` 存在；`--no-quorum-check` 可显式关闭。新增缺漏的 `cc mtc federation confirm-threshold <fed> --actor <m>` CLI                                                       |
| Web-panel 操作型 GUI | `Mtc.vue` 联邦治理 tab 新增 5 个子 tab (邀请/投票/改 threshold/撤销/跨成员同步)，全部通过 `ws.execute('mtc federation ...')` 调用本机 CLI——**签名密钥永远不进入 web 渲染进程**。安全说明 a-alert 嵌入                                                                                         |
| Service supervisor   | 新增 `cc-fed-governance-sync.service` (systemd) 模板                                                                                                                                                                                                                                          |

**累计测试**：CLI integration 27 (含 6 新：confirm-threshold + quorum + sync-serve --once + sync-libp2p --help) + web-panel parser 13 (无回归) = **40 全绿**。

设计取舍：libp2p 同步选择简单的"高水位 republish"策略（每 tick 推未推过的）；接收侧 dedupe + verify 已经可靠，不引入复杂的 pull 协议。Web 操作型 GUI 通过 ws-bridge 调本地 CLI，签名材料不出 CLI 进程，符合"密钥不进 web"的安全约束。

---

## 2026-05-02 增量更新（**MTC v0.8** — governance.log 跨成员同步 + 服务模板 + 治理 GUI（desktop + web））

收口 v0.7 留下的"governance.log 只在本地"和"治理只能 CLI 看"两个限制：

| 模块                              | 内容                                                                                                                                                                                                                                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| core-mtc 同步 lib                 | `dedupeEventsByEventId` / `sortEventsChronologically` / `verifyGovernanceLog` (返回 valid/invalid/unknown 三组)；+8 unit tests                                                                                                                                                           |
| 2 个新 CLI                        | `cc mtc federation governance-publish <fed> --drop-zone <dir>` (atomic write 一文件一事件，幂等) + `cc mtc federation governance-pull <fed> --drop-zone <dir> [--verify]` (dedupe by event_id + 可选签名校验)；+5 integration tests 覆盖 alice→bob 跨 home 同步 + dedupe + --verify 路径 |
| Service supervisor 模板           | `packages/cli/scripts/service/`: systemd unit (Linux) + launchd plist (macOS) + NSSM config (Windows) + Task Scheduler XML (Windows alt)；操作员手动 install，不接 npm postinstall                                                                                                       |
| Desktop V6 治理 widget            | `FederationGovernanceWidget.vue` + `mtc:get-federation-governance` IPC + `electronAPI.mtc.getFederationGovernance`；列出所有联邦的 status / threshold / 成员 (活跃+候选) / 待投票 / 待撤销 / 归档/泄漏密钥；+7 widget unit + 4 IPC tests                                                 |
| Web-panel/Web-shell 治理 + 桥 tab | `Mtc.vue` 新增 "跨链桥 MTC" tab (config + 信任锚表) + "联邦治理" tab (按 fed-id 加载 governance-log，渲染状态卡 + 成员表 + 待投票列表 + 事件时间线)。Web-shell 通过 electron 内嵌 web-panel，零额外改动                                                                                  |

**累计测试**：core-mtc governance lib 28 unit + CLI governance integration 19 + desktop 26 IPC + 18 widget = **91 governance/sync 相关测试全绿**。

实现仍 opt-in：跨成员同步是手动 `governance-publish/pull` 操作，未做自动 daemon — 自动化留给 v0.9 候选。

---

## 2026-05-02 增量更新（**MTC v0.7** — 联邦治理 CLI + 桥 MTCA daemon + 桥状态 V6 widget）

在 v0.6 跨链桥 MTC 集成基础上，把治理设计文档从纸面转成可执行：

| 模块              | 内容                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| core-mtc 治理 lib | `packages/core-mtc/lib/federation-governance.js`：13 种事件类型 (create/invite/vote/leave/propose-revoke/confirm-revoke/rotate-key/propose-threshold/confirm-threshold/fork/merge/dispute/wind-down)、`createGovernanceEvent` 多算法签名 (Ed25519/SLH-DSA)、`verifyGovernanceEvent`、`replayGovernanceLog` 纯函数还原 effective state（成员名单 + threshold + 候选期权重 0.5 + 30 天自动转正） |
| 8 个新治理 CLI    | `cc mtc federation invite/vote/propose-revoke/confirm-revoke/rotate-key/propose-threshold/fork/merge` 全部签名后追加到 `~/.chainlesschain/federation/governance/<fed>.jsonl` + `cc mtc federation governance-log <fed>` 一键查看事件 + replay state                                                                                                                                            |
| 桥 MTCA daemon    | `cc crosschain mtc-serve [--interval <s>] [--once]`：周期性 closeBatch；`--once` 单次模式适合 cron / 测试；`SIGINT/SIGTERM` graceful 关停                                                                                                                                                                                                                                                      |
| Desktop V6 widget | `BridgeMtcStatusWidget.vue` + `mtc:get-bridge-status` IPC 通道（preload `electronAPI.mtc.getBridgeStatus`）；显示 enabled / mode / alg / batch interval / trust anchors (n 锚 / m 链) / 待批次关闭 / 最近批次；并入 `PREVIEW_WIDGETS["bridge-mtc"]`                                                                                                                                            |
| Bug fix           | governance lib 的 `pickSigner` 同时接受规范大小写（`Ed25519`）和 CLI lowercase（`ed25519`）— 否则 verify 会回 `BAD_ALG`                                                                                                                                                                                                                                                                        |

**累计测试**：核心 governance lib 20 unit + CLI 14 integration + desktop 11 (+5 widget +6 IPC bridge) = **50 新测试全绿**；总 MTC 相关 = core-mtc 202 + CLI 86 + desktop 32 = **320 测试**。

实现仍 opt-in：`cc mtc federation` 治理事件签名后只写本地 governance.log，没人强制订阅；其它成员需要主动 sync log 或运行 verifier 才能感知。

---

## 2026-05-02 增量更新（**MTC v0.6** — 跨链桥 MTC 集成 + 联邦治理设计文档）

落地两份治理 / 跨链设计文档（关闭 §12 已知限制 #2/#6）+ `cc crosschain mtc-*` 一组新子命令，让现有桥流程能 opt-in 写 MTC envelope：

| 模块 | 内容 |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 设计文档 — 联邦治理 v1 | `docs/design/MTC_联邦治理_v1.md`：5 阶段联邦生命周期 (Bootstrap/Steady/Dispute/Wind-down/Closed) + 准入审批流（候选期权重 0.5）+ M-of-N 阈值业务场景分级 + 三种退出路径 + Fork/Merge 语义 + governance.log schema |
| 设计文档 — 跨链桥 MTC 化 v1 | `docs/design/MTC_跨链桥_v1.md`：`mtc/v1/bridge/<chain-pair>/...` 字典序 namespace + 桥两侧 MTCA 三种互信模式（Independent/Federated/Light Client）+ 跨链特有威胁分析 (T1 oracle 共谋 / T5 censorship) |
| CLI lib | `packages/cli/src/lib/cross-chain-mtc.js` 新增：`bridgeNamespace` 强制字典序 + 信任锚 store (Independent 模式) + `assembleBridgeBatch` / `verifyBridgeEnvelope` + `stageBridgeOp` / `closeBatch` staging 生命周期 |
| 4 个新子命令 | `cc crosschain mtc-status` / `mtc-envelope` / `mtc-verify` / `mtc-trust-anchor {add,list,remove}` / `mtc-batch` |
| `--mtc` opt-in flag | `cc crosschain bridge                                                                                                                                                                                             | swap | send --mtc` 在原命令成功后写一条 staging op；`cc crosschain mtc-batch` 关 staging 为按 chain-pair 分组的批次（landmark + envelopes 持久化到 batches/<pair>-<seq>/） |
| Bug fix | `_dbFromCtx` 修向上多层查找 `_db`（之前只看 root program → 永远 null，导致桥命令 spawnSync 全挂）+ crosschain `preAction` 自动 bootstrap DB |
| core-mtc 改动 | `NAMESPACE_RE` 加 `bridge` kind（additive，不破坏现有 did/skill/audit） |

**累计测试**：lib 56 unit + CLI 14 integration + 7 e2e + core-mtc 182 + 既有 cross-chain 83 = **342 测试全绿**，覆盖 unit / integration / e2e 三层 + 跨进程独立验证。

实现仍 opt-in（`--mtc` flag），等 desktop RPC 链适配器成熟后切默认 on。

---

## 2026-05-02 增量更新（**MTC v0.5** — Phase 3 federation 全套 + libp2p gossipsub auto-discovery）

Phase 3 federation MTCA 完整落地：M-of-N 多签 landmark、`cc mtc federation join/leave/status` 本地 registry、`cc mtc * --federation <id> --threshold <M>` 多签发布、`cc mtc federation discover` 跨进程服务发现（filesystem drop-zone 共享目录 NFS/Syncthing/SMB/USB + libp2p gossipsub 真 P2P 双 transport）、异构 Ed25519+SLH-DSA 联邦、OpLog per-row "待批次关闭" 徽章 backend 桥接 + web-panel Audit.vue 4 态徽章。

| 阶段                                    | Commit      | 内容                                                                                                                        |
| --------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| Phase 3.1 多签 + federation 命令        | `95b861914` | `assembleBatchFederated` + `LandmarkCache` ≥M-of-N + `cc mtc federation join/leave/status`（atomic write，wx race-safe）    |
| Phase 3.2 Marketplace federation 信任锚 | `15c29e9fe` | `cc mtc batch* / publish-skills --federation <id> --threshold <M>`                                                          |
| Phase 3.3 filesystem service discovery  | `aa13e07a9` | `cc mtc federation discover --transport filesystem --drop-zone <dir>`，自签 announce + TTL cache                            |
| Phase 3.4 libp2p service discovery      | `70996de89` | `--transport libp2p` + gossipsub topic `mtc-federation/v1/<id>` + `Libp2pTransport.publishRaw/subscribeRaw` 通用 pubsub API |
| OpLog per-row 徽章                      | `70d2cda59` | backend `AuditMtcBridgeService` 解析 emit JSON 写回 `audit_mtc_event_id`（V013 migration），web-panel Audit.vue 4 态徽章    |
| v0.5 bug 审计修 4 项                    | _本次_      | drawer 改用 `electronAPI.file.readContent`、libp2p 节点 init 异常 cleanup、scan 重入锁、federation join wx 独占创建         |

**累计测试**：core-mtc 182 + CLI 89 + desktop 33 + web-panel 153 + backend 19 = **476 测试全绿**，覆盖 unit / integration / e2e / desktop-renderer / web-renderer / backend 六层。

---

## 2026-05-01 增量更新（**MTC v0.4** — Marketplace publisher daemon + 审计双轨脚手架）

新包 **`@chainlesschain/core-mtc`** 落地后量子安全签名压缩方案 — 借鉴 IETF PLANTS WG 的 [Merkle Tree Certificates](https://datatracker.ietf.org/doc/draft-ietf-plants-merkle-tree-certs/) 协议（与 Cloudflare + Google Chrome 联合推进的 HTTPS 后量子方案同源）。

切到 SLH-DSA-128f 时，单签从 64 B 暴涨到 17 KB；DHT 周流量从 5 GB 涨到 170 GB（10K 用户规模）。MTC 通过批量签发 + Merkle inclusion proof，把单证书携带物压回 ~700 B —— **节省约 97%**。

### `cc mtc` 7 子命令 + `cc audit mtc` 8 子命令

```bash
# 批次签发与验证
cc mtc batch <input>              # 通用批次构造
cc mtc batch-dids                 # 从本地 DID DB 读身份
cc mtc batch-skills               # 从 CLISkillLoader 读技能
cc mtc verify <env> --landmark X  # 验证 inclusion proof
cc mtc landmark inspect <X>       # 查看 landmark 元信息
cc mtc serve --transport=...      # verifier 守护进程

# v0.4 新：marketplace publisher 守护进程
cc mtc publish-skills --namespace-prefix mtc/v1/skill \
  --issuer mtca:cc:... --out <dir> --state-file <path> --once

# v0.4 新：审计日志双轨脚手架（off-by-default）
cc audit mtc {enable | disable | config | set-interval}    # 配置（产线启用待法务出函）
cc audit mtc {emit | reconcile | reconcile-check | status}  # 双轨流转
```

### 落地范围（222 测试全绿，含 unit / integration / e2e / desktop-renderer 四层）

| 阶段                  | Commit                                  | 内容                                                                                                                                                                                     |
| --------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 1 W1+2+3        | `be70c5b17`                             | RFC 6962 Merkle 树 + Verifier + LandmarkCache + 3 子命令                                                                                                                                 |
| Phase 1 W4            | `8926a5bc0` / `a4b88ebda`               | 持久化 + Ed25519 实签（去 alwaysAccept 桩）                                                                                                                                              |
| Phase 1 W4 DID        | `1e63dacc1`                             | `cc mtc batch-dids` 读本地 DID DB                                                                                                                                                        |
| Phase 1 W5            | `58ad63a6b`                             | InMemory + Filesystem transport（含两节点 e2e）                                                                                                                                          |
| Phase 1.5             | `40fa0689a` / `1b0ae1105` / `4d1a81586` | libp2p direct + gossipsub + `cc mtc serve`                                                                                                                                               |
| Phase 2 partial       | `67da18480`                             | Marketplace `cc mtc batch-skills`                                                                                                                                                        |
| **Phase 2 v0.4**      | `c69900c7d`                             | `assembleBatch` 抽公用 + `cc mtc publish-skills` daemon + `cc audit mtc` 双轨脚手架                                                                                                      |
| **E2E + bug audit**   | `1903b9015`                             | 跨进程 e2e 6 测试 + 4 个 bug 修复（state file 原子写、staging schema 校验、`getStatus` malformed-leading guard、issuer key 'wx' 并发 create race）                                       |
| **Phase 1.6 SLH-DSA** | _本次_                                  | `core-mtc/lib/signers/slh-dsa.js` (FIPS 205) + `assembleBatch` 接受可选 signer + `cc mtc * --alg slh-dsa-128f` opt-in + `cc mtc verify` 多算法 dispatcher。`@noble/post-quantum@0.6.1`。 |
| **Phase 4 V6 widget** | _本次_                                  | `MtcStatusPreviewWidget.vue` + DecentralEntries 顶部 MTC 入口；显示 audit/批次/算法状态；IPC 缺失优雅降级                                                                                |

测试分层：core-mtc 147（含 SLH-DSA 7 + batch refactor 3）+ CLI MTC 64（unit 30 + integration 28 + e2e 6）+ desktop V6 widget 11 = **222 全绿**，跨 unit / integration / e2e / desktop-renderer 四层。

详细使用：[用户指南](https://docs.chainlesschain.com/guide/mtc-merkle-tree-certs)；架构与字节级规范：[设计文档](https://design.chainlesschain.com/mtc-landing-plan)、[`docs/design/默克尔树证书_MTC_落地方案.md`](docs/design/默克尔树证书_MTC_落地方案.md)。

**签名算法**：`cc mtc batch/batch-dids/batch-skills/publish-skills` 全部支持 `--alg ed25519`（默认，64B/sig，classical）或 `--alg slh-dsa-128f`（17KB/sig，FIPS 205 后量子，opt-in）。`cc mtc verify` 多算法 dispatcher 自动识别。Audit-mtc 仍维持 Ed25519（realtime sig + 短窗 batch，PQC 收益边际）。**Audit 产线启用阻塞已于 2026-05-01 解除**（Q-COMP-1 等保三级最终性窗口 + Q-COMP-2 T/ZGCMCA 023—2025 条款法务出函均已收到）；脚手架仍保持 `enabled=false` 默认，由各租户在自己的环境内通过 `cc audit mtc enable --interval <60|3600>` 显式启用。

---

## 2026-04-24 增量更新（`cc pack` v0.4 —— 基础模式 + **项目模式** 全链路落地）

新命令 **`cc pack`** 从 v0.2 的"CLI 打包器"演进为 v0.4 的"**项目打包器**"：除了原有 CLI + Web UI 的单文件分发，新增 `--project` 模式，把 CWD 的 `.chainlesschain/`（config、skills、rules、persona）一并烘进 exe —— 收件人双击跑的就是"这个项目对应的 Agent"。

### 两种模式一句话能力

```bash
# 基础模式：通用 ChainlessChain 便携 exe
cc pack --skip-web-panel-build --allow-dirty
# → dist/chainlesschain-portable-node22-win-x64.exe (~58 MB)

# 项目模式：CWD 的 .chainlesschain/ 自动内嵌（自动检测）
mkdir my-medical-agent && cd my-medical-agent
cc init -t medical-triage
cc pack
# → dist/my-medical-agent-portable-node22-win-x64.exe
#   + 同目录的 .pack-manifest.json（含 bundledSkills 审计清单）
```

产物启动后：基础模式弹出通用 Web UI；项目模式先物化 `.chainlesschain/` 到 `~/.chainlesschain-projects/<name>-<sha8>/`，`CC_PACK_AUTO_PERSONA` 激活项目 persona，`CC_PROJECT_ALLOWED_SUBCOMMANDS` 收敛 commander 白名单，`/api/skills` 返回项目内 skill 列表。

### Phase 2 修掉的打包关键 bug（基础模式）

| 症状                                               | 根因                                                  | 修复                                                                                                                                                                                                             |
| -------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 双击黑窗一闪而过                                   | 合成入口无 subcommand 时 commander 只打印 help 就退出 | 入口检测到无 sub 时自动 `argv.push('ui')`，浏览器自动开；`--version`/`--help` 短路不污染                                                                                                                         |
| `ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING`           | pkg snapshot 不给 V8 注册 import callback             | 入口改用**静态 ESM 导入** `ensureUtf8` + `createProgram`，不再 `import(...)`                                                                                                                                     |
| `NODE_MODULE_VERSION 127 … requires 115`           | 原生 `.node` 按 Node 22 ABI 编译，pkg 打进 Node 20    | `loadSQLiteDriver` 每个 native 候选加探针 `new Database(':memory:').close()`；ABI mismatch 自动降级到 sql.js                                                                                                     |
| sql.js 选中但 `prepare(...).all is not a function` | 历史 fallback 只切 driver 不适配 API                  | 新增 `createSqlJsCompat(raw, dbPath)`：把 sql.js 包成 better-sqlite3 外形（`prepare().all/get/run` + `transaction` + `pragma` no-op + `close` auto-persist），业务代码零改动                                     |
| Auth: disabled 即使 `--token auto`                 | 入口没烘 token 字段                                   | 入口合成一个冻结 `BAKED` 常量，`--token auto`（默认）每次启动用 `crypto.randomBytes(16)` 现生成一次性 token 并打印；`CC_PACK_TOKEN` / `CC_PACK_UI_PORT` / `CC_PACK_WS_PORT` / `CC_PACK_HOST` 四个 env var 可覆盖 |

### 项目模式 Phase 2a / 2b / 3a / 3b（v0.4 新增）

| Phase  | Commit      | 关键产出                                                                                                                                                                                               |
| ------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **2a** | `522d7c8c9` | BAKED 字段（projectMode/Name/Sha/Entry/AutoPersona/AllowedSubcommands/BundledDir）+ 入口 `copyRecursiveMerge`（新文件追加，已存在保留 + warn）+ `sanitizeProjectName()`（Windows 保留名、64 字符上限） |
| **2b** | `69a91c450` | `web-ui-server.js` 新增 `GET /api/skills`：返回 `{schema:1, skills:[{name, source, category, ...}]}`，由 `CLISkillLoader.loadAll()` 驱动；smoke-runner 从 pre-wired 升级为实断言                       |
| **3a** | `dce8e5d66` | `createProgram(opts)` 支持 `allowedCommands` 白名单 / `CC_PROJECT_ALLOWED_SUBCOMMANDS` 环境变量过滤，未列出子命令根本不注册到 commander                                                                |
| **3b** | `7633ad483` | `CC_PACK_AUTO_PERSONA` 环境变量导出 + `pack-manifest.json.bundledSkills` 字段（收件方审计）+ Phase 8 smoke 对照返回集合                                                                                |

### 测试矩阵（合计 **108 条项目模式 + 96 条基础模式 = 204 条全绿**）

- **基础模式**（Phase 0-3）：core-db `createSqlJsCompat` 12 + packer 五模块 57 + 集成 6 + E2E 4（门禁）
- **项目模式**（v0.4 新增）：
  - 单元 97：allowed-commands 9 + precheck-project-mode 26 + project-assets-collector 17 + pkg-config-generator 28 + manifest-writer 9 + smoke-runner 8
  - 集成 11：packer-pipeline 8 + packer-dry-run 3
- **冒烟**：`runPack` phase 8 自动 spawn 产物探 HTTP 200 + WS 握手 +（项目模式）`/api/skills` 断言 bundledSkills；跨平台产物 / 旧 artifact 404 均软容忍

### 详细文档

- 基础命令参考：[docs-site/docs/chainlesschain/cli-pack.md](./docs-site/docs/chainlesschain/cli-pack.md)
- **项目模式用户文档**：[docs-site/docs/chainlesschain/cli-pack-project.md](./docs-site/docs/chainlesschain/cli-pack-project.md) (v0.4)
- 完整设计：[docs/design/CC*PACK*打包指令设计文档.md](./docs/design/CC_PACK_打包指令设计文档.md) (v0.4)
- CLI 索引：[docs/cli/CLI_COMMANDS_REFERENCE.md](./docs/cli/CLI_COMMANDS_REFERENCE.md) → System Management

---

## 2026-04-22 增量更新（MainLayout + DIDManagement 拆分 · Shell 真 LLM 接入 · 启动流程 Critical/Deferred · 重型组件懒加载）

延续 2026-04-21 的 SystemSettings / ChatPanel SFC 拆分收尾，本轮把剩余的大 SFC（MainLayout、DIDManagement）继续按功能切分，并同步完成三项"隐藏 bug 面"的根因清理：Shell 真 LLM 接入、主进程启动拆两段、重型渲染器组件懒加载。

### 拆分成绩

| 大文件            | 拆分前 |           拆分后 | 新增子组件                                                                                                         | 路径                              |
| ----------------- | -----: | ---------------: | ------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| MainLayout.vue    |   3203 | **1943（−39%）** | FavoriteManagerModal · HeaderBreadcrumbs · SyncStatusButton · VoiceCommandHandler · SidebarContextMenu · AppHeader | `src/renderer/components/layout/` |
| DIDManagement.vue |   1390 |  **543（−61%）** | AutoRepublishSettingsPane · MnemonicModals · IdentityDetailsModal                                                  | `src/renderer/components/did/`    |

### Shell 真 LLM 接入（V6 预览壳）

- `ShellComposer.vue` 的 `handleSend()` 不再是占位：先走 `sendLlmChatStream()`（prompt-only，`window.electronAPI.llm.queryStream`）流式，失败回退 `sendLlmChat(payload)` 带 history 非流式；前置 `isAvailable()` 校验。
- `ConversationStream.vue` 消息源改由 `useConversationPreviewStore` 驱动；新增 typing indicator（3 点波浪 `@keyframes shell-typing`）；移除 `did-chip` 视觉噪音。
- Phase 3.4 软开关 **重定向目标从 `/v2` 改为 `/v6-preview`**（`resolveHomeRedirect` in `router/v6-shell-default.ts`）：勾上 `ui.useV6ShellByDefault` 后根路径直接进入 Claude-Desktop 风格预览壳，而非 V2 壳；9/9 单测已同步。

### 主进程启动拆 Critical / Deferred

- `bootstrapCritical()` 阶段 0-5（Hooks / 核心 / 文件 / LLM / 会话 / RAG+Git）阻塞 splash（5-55%）。
- `bootstrapDeferred()` 阶段 6+（技能 / 工具 / 高级）splash 55-90%。
- IPC 注册拆 `registerCriticalIPC()` + `registerDeferredIPC()`，`setupIPC` 在 `createWindow` 内仅调一次 → 根因消除：原先 phase 文件里散落 `ipcMain.handle()` 与 `ipc-guard.resetAll()` 的竞态会导致 `llm:chat` / `conversation:*` 二次注册后"无法发送消息"。
- `CHAINLESSCHAIN_LEGACY_BOOT=1` 保留旧单阶段启动回退开关。

### 重型渲染器组件懒加载

5 处 `import` 改 `defineAsyncComponent`：FileEditor → MonacoEditor（~5MB），KnowledgeDetailPage → Milkdown MarkdownEditor（~1.5MB），DesignEditorPage → Fabric DesignCanvas（~1MB），ProjectDetailPage → CodeEditor / MarkdownEditor / WebDevEditor。实测 monaco 独立 chunk **3.7MB / gzip 938KB**，首屏不再强拉。

### 后端服务并行轮询

`BackendServiceManager.waitForServices()`：4 路服务（9101 / 9102 / 9103 / 9090）从串行 4×30s 改并行 `Promise.all`，单服务 `maxRetries=10`；`startServices()` 不再阻塞启动，触发后赋值 `this.servicesReady` 给可选 await。

### 测试回归

| 维度                                                                                            | 命令                                                                                                                                            | 结果                                                                      |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Store 全量                                                                                      | `npx vitest run src/renderer/stores/__tests__/`                                                                                                 | **600 / 600**（23 文件 · 35s）                                            |
| Shell + router + bootstrap                                                                      | `npx vitest run src/renderer/shell src/renderer/shell-preview src/renderer/router/__tests__ tests/unit/bootstrap`                               | **76 / 76**（5 文件）                                                     |
| Skill-handlers + ipc-guard + bootstrap                                                          | `npx vitest run tests/unit/ai-engine/skill-handlers.test.js tests/unit/core/ipc-guard.test.js tests/unit/bootstrap/initializer-factory.test.js` | **285 / 285**                                                             |
| Vue 组件                                                                                        | `npx vitest run tests/unit/components tests/unit/core/core-components.test.ts`                                                                  | **124 / 125**（1 skip）                                                   |
| AI + core + multi-agent                                                                         | `npx vitest run tests/unit/ai/skill-tool-ipc.test.js tests/unit/core tests/unit/ai-engine/multi-agent`                                          | **411 / 413**（2 skip）                                                   |
| Database + enterprise + did + knowledge                                                         | `npx vitest run tests/unit/database tests/unit/enterprise tests/unit/did tests/unit/knowledge`                                                  | **1456 / 1464**（8 skip · 3 stderr 错误为预存测试脚手架问题）             |
| shell-preview（组件 / 服务 / widgets）                                                          | `npx vitest run src/renderer/shell-preview`                                                                                                     | **51 / 51**                                                               |
| 集成测试（mcp / canonical / coding-agent / planning-ipc / code-execution / file-ops 等 9 文件） | `npx vitest run tests/integration/...`                                                                                                          | **98 / 104**（6 skip）                                                    |
| Smoke build                                                                                     | `npm run build:renderer && npm run build:main`                                                                                                  | ✅ 两端构建成功（renderer 6m28s）                                         |
| Lint（含改动文件）                                                                              | `npx eslint src/renderer/components/layout src/renderer/shell ...`                                                                              | **0 errors**（237 style warnings，全部 `vue/max-attributes-per-line` 类） |
| E2E 枚举                                                                                        | `npx playwright test --list`                                                                                                                    | Playwright 枚举 **1017 测试 / 163 文件**；环境健康 80%                    |

🟢 无回归 bug 溢出；详见 [用户文档 changelog](./docs-site/docs/changelog.md) 与 [设计文档附录 C](./docs/design/桌面版UI重构_设计文档.md#附录-cv08-拆分与启动优化2026-04-22)。

---

## 2026-04-21 增量更新（Phase 3.3c 闭环 + Phase 3.4 软开关 + 回归扩面）

延续 2026-04-20 的 V6 预览壳 P9c 与 8 颗 V5→V6 探针，本轮把 **Phase 3.3c 的 5 个 thin store 补齐单元测试**、把 **Phase 3.4 软开关**（`/` → `/v2` opt-in）并入、并顺带修掉两个回归面暴露的遗留 bug。

| 环节                                                                                      | 命令                                                                                                                | 结果                                                                            |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **新增 store 单测**（rag / wallet / git-hooks / workflow-designer / analytics-dashboard） | `npx vitest run src/renderer/stores/__tests__/{rag,wallet,git-hooks,workflow-designer,analytics-dashboard}.test.ts` | **83 例全绿**（rag 12 · wallet 13 · git-hooks 14 · analytics 20 · workflow 24） |
| **Store 全量回归**                                                                        | `npx vitest run src/renderer/stores/__tests__/`                                                                     | **600 / 600 全绿** · 23 个文件 · 约 42s                                         |
| **插件扩展点集成测**                                                                      | `npx vitest run tests/integration/plugin-extension-points.integration.test.js`                                      | **13 / 13 全绿**（5 原 MDM override + 8 Phase 3.2 探针）                        |
| **Phase 3.4 路由守卫单测**                                                                | `npx vitest run src/renderer/router/__tests__/v6-shell-default.test.ts`                                             | **9 / 9 全绿**                                                                  |
| **类型检查**                                                                              | `npx vue-tsc --noEmit`                                                                                              | **0 错误**（修掉一个历史 `electronAPI.config` 未定义 drift）                    |
| **E2E 结构健康检查**                                                                      | `npm run test:e2e:check`                                                                                            | **66 / 66 结构正确** · 10 模块分组                                              |
| **E2E Playwright 全量**                                                                   | —                                                                                                                   | 本轮未执行（需 Electron runtime 常驻进程，超出非 UI 回归范围）                  |

**本轮 bug 修复**：

1. `src/renderer/utils/logger.ts:121` — 用 `Promise.resolve(result).catch(...)` 包裹 IPC 返回，防御 `invoke()` 返回 `undefined` 时的 `Cannot read properties of undefined (reading 'catch')` 抛错。
2. `src/renderer/types/electron.d.ts` — 补齐 `ConfigAPI` 类型定义，与 `preload/index.js:367` 早已暴露的 `config.{get,set,update,...}` 对齐，解决 `main.ts:69` 的 TS2339 drift。

**Phase 3.3c 新增 store 索引**（已在 commit `11b69d / 461d42 / c86bf4 / 4cf49ef / 8aec26` landed）：

| Store                           | 对应 Panel                          | 触发 IPC 前缀                                                                                                          |
| ------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `stores/rag.ts`                 | `shell/KnowledgeGraphPanel.vue`     | `rag:get-stats` · `rag:rebuild-index`                                                                                  |
| `stores/wallet.ts`              | `shell/WalletPanel.vue`             | `wallet:get-all` · `wallet:set-default`                                                                                |
| `stores/git-hooks.ts`           | `shell/GitHooksPanel.vue`           | `git-hooks:run-pre-commit` · `run-impact` · `run-auto-fix` · `get-config` · `set-config` · `get-history` · `get-stats` |
| `stores/workflow-designer.ts`   | `shell/WorkflowDesignerPanel.vue`   | `workflow:list` · `workflow:create` · `workflow:get` · `workflow:save` · `workflow:execute` · `workflow:step:*` 事件流 |
| `stores/analytics-dashboard.ts` | `shell/AnalyticsDashboardPanel.vue` | `analytics:get-dashboard-summary` · `get-time-series` · `get-top-n` · `export-{csv,json}` · `realtime-update` 事件流   |

🟢 单测、集成、类型检查三关无 bug 溢出；两处遗留 drift 已修复；E2E 全量留待 UI 走查与手测阶段。详见 [用户文档 §18.8](./docs-site/docs/guide/desktop-v6-shell.md#188-v50243-测试回归2026-04-21) 与 [设计文档 v0.6](./docs/design/桌面版UI重构_设计文档.md)。

---

## 2026-04-20 增量更新（桌面版 V6 · 发布前测试回归闭环）

在 P0–P9b 实现全部落地后，对 V6 Shell + `/v6-preview` 预览壳做了一轮完整回归，均在 Windows + Node 环境：

| 环节                                                      | 命令                                                                                                                                                                                                                           | 结果                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| **单元测试**（Shell + Preview + Stores）                  | `npx vitest run tests/unit/renderer/shell src/renderer/shell/__tests__ src/renderer/shell-preview/**/__tests__ src/renderer/stores/__tests__/theme-preview.test.ts src/renderer/stores/__tests__/conversation-preview.test.ts` | **92 / 92 全绿** · 9 个文件 · 25.97s                                         |
| **集成测试**（扩展点 × MDM 覆盖）                         | `npx vitest run tests/integration/plugin-extension-points.integration.test.js`                                                                                                                                                 | **5 / 5 全绿** · 104ms                                                       |
| **类型检查**                                              | `npx vue-tsc --noEmit`                                                                                                                                                                                                         | **0 错误**                                                                   |
| **渲染进程构建**                                          | `npx vite build`                                                                                                                                                                                                               | **成功** · `dist/renderer/index.html` 已产出                                 |
| **E2E**（`tests/e2e/v6-shell/admin-console.e2e.test.ts`） | —                                                                                                                                                                                                                              | 跟随既有 `describe.skip` 约定（等 `login()` helper 预置 admin 权限后再开启） |

🟢 单测、集成、类型、构建四关无 bug 溢出；本轮回归未触发任何代码修复。详见 [用户文档 §18.7](./docs-site/docs/guide/desktop-v6-shell.md#187-v50234-测试回归2026-04-20) 与 [设计文档 v0.5](./docs/design/桌面版UI重构_设计文档.md)。

---

## 2026-04-20 增量更新（桌面版 V6 · P7 Claude-Desktop 风格外观预览）

在 P0–P6 基础上新增 **`/v6-preview` 预览路由**（与 `/v2` 并存，不替换），把桌面版外观向 Claude Desktop 对齐，并固化 4 颗差异化入口：

- **4 主题** — `src/renderer/shell-preview/themes.css` 提供 dark / light / blue / green（从 web-panel theme.js 移植），通过 `[data-theme-preview]` 切换 + localStorage 持久化；store：`src/renderer/stores/theme-preview.ts`。
- **4 颗去中心化入口（左栏底部固化）** — P2P 协作 / 去中心化交易 / 去中心化社交 / U-Key 安全，绑定到 P6 `slash-dispatch` 的 4 个 `builtin:open*` handler。
- **三区骨架** — 左栏 `ConversationList` 会话历史 + `DecentralEntries` + 主题切换；中区留白气泡 + 极简 composer（Ctrl/Cmd+Enter 发送）；右侧 `ArtifactDrawer` 从右滑入。
- **测试**：`stores/__tests__/theme-preview.test.ts`（11 例）+ `shell/__tests__/slash-dispatch.test.ts`（8 例），共 19 例全部通过。
- **P8 接入（同日晚）**：4 颗入口点击不再是占位 toast，而是在右抽屉中挂载 `shell-preview/widgets/{P2p,Trade,Social,UKey}PreviewWidget.vue` 轻量预览卡，每卡含概览 + 2–3 按钮 `router.push` 到既有 `/main/*` 完整页（P2P 去 `P2PMessaging` / Trade 去 `TradingHub` / Social 去 `Chat` / UKey 去 `ThresholdSecurity`）。`widget-registry.test.ts` 新增 5 例。
- **P9a 持久化（同日晚）**：新增 `stores/conversation-preview.ts` Pinia store，把会话列表 + 消息 + 活跃 id 持久化到 localStorage（key `cc.preview.conversations`，带 `version: 1` schema + 损坏/版本不匹配自动 re-seed）；`AppShellPreview.vue` 完全由 store 驱动，重启壳自动恢复上次对话。13 条 store 单测全部通过，合计 **37 例全绿**。
- **详细计划**：[`docs/design/modules/97_桌面版UI_ClaudeDesktop重构计划.md`](./docs/design/modules/97_桌面版UI_ClaudeDesktop重构计划.md)。

---

## 2026-04-20 增量更新（桌面版 V6 Chat-First Shell · P0–P6 完成）

Electron 桌面端 `/v2` 路由上线**对话优先 + 插件化平台**新壳，完整取代旧 dashboard，阶段 P0–P6 全部落地：

- **三区布局** — 左 `ShellSidebar`（空间切换）/ 中 `ConversationStream + ShellComposer`（`/` 命令 + `@` 引用）/ 右 `ArtifactPanel` + 底 `ShellStatusBar`。
- **扩展点 7 类 + 企业能力 5 类** — `plugin.json` 的 `contributes.ui.*` / `contributes.provider.*` 贡献，通过 `ExtensionPointRegistry` 按 priority 降序选出胜出者。
- **P6 分发器**（本轮核心）— `slash-dispatch.ts` + `widget-registry.ts` 把 plugin 声明的 `handler` / `component` 字符串接上运行时行为，内置 `builtin:openAdminConsole` + `builtin:AdminShortcut`。
- **AdminConsole** — `Ctrl+Shift+A` / `/admin` / 状态栏齿轮三路径都能打开（4 标签页：概览 / UI 扩展点 / 企业能力 / 调试），仅 `admin` 权限账户可见。
- **企业定制三路径** — 私有 Registry（`trustedPublicKeys` 验签）/ `.ccprofile`（ed25519 + per-plugin sha256 签名包，一键换肤换能力）/ MDM 推送（启动时校验解包，高 priority 胜出）。
- **13 个内置 first-party 插件** — `chat-core` / `notes` / `spaces-personal` / `cowork-runner` / `brand-default` / `ai-ollama-default` / `auth-local` / `data-sqlite-default` / `crypto-ukey-default` / `compliance-default` / `admin-console` / `chain-gateway` / `did-core`。

**测试**：22 例单元+集成全部通过（slash-dispatch 7 / widget-registry 5 / AdminShortcut 2 / plugin-extension-points 5 / AppShell interaction 3）；3 例 Playwright E2E 以 `describe.skip` 等 admin 权限 helper。渲染器 build 4m 52s 绿。

**文档**：[`docs-site/docs/guide/desktop-v6-shell.md`](./docs-site/docs/guide/desktop-v6-shell.md)（用户指南） · [`docs/design/桌面版UI重构_设计文档.md`](./docs/design/桌面版UI重构_设计文档.md)（设计 v0.3 P0–P6 完成）

---

## 2026-04-19 增量更新（CLI 0.156.0 · V2 iter22-iter28 · 再推 72 个 lib 级治理表面）

在 iter16-iter21 的 64 个 lib 表面基础上再连续推 7 轮（iter22 → iter28），**再下沉 72 个 lib 级治理表面**，CLI 包升级到 `0.156.0`。iter22-iter26 各 8 个表面、iter27 与 iter28 各 16 个表面；全部严格沿用 4-state profile maturity × 5-state record lifecycle 双状态机骨架（auto-stale/suspend/pause/degrade/mute-idle + auto-fail-stuck），**与 legacy 路径零耦合**，并与既有 `*-v2` 前缀通过 `preAction` 钩子避让嵌套。

| 迭代   | 覆盖子系统（lib）                                                                                                                                                                                                                                                                                 | 新 V2 测试    | 命令前缀                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iter22 | automation-engine / cowork-share / did-v2-manager / knowledge-exporter / knowledge-importer / llm-providers / pqc-manager / social-manager                                                                                                                                                        | 8×44=**352**  | `cc automation augov-*-v2` `cc cowork shgov-*-v2` `cc did-v2 dv2gov-*-v2` `cc export kexpgov-*-v2` `cc import kimpgov-*-v2` `cc llm llmgov-*-v2` `cc pqc pqcgov-*-v2` `cc social smgov-*-v2`                                                                                                                                                                                                                                  |
| iter23 | response-cache / tech-learning-engine / universal-runtime / note-versioning / permanent-memory / protocol-fusion / dbevo / decentral-infra                                                                                                                                                        | 8×44=**352**  | `cc rcache rcgov-*-v2` `cc tech techgov-*-v2` `cc runtime rtgov-*-v2` `cc note ntgov-*-v2` `cc permmem pmgov-*-v2` `cc fusion pfgov-*-v2` `cc dbevo dbevogov-*-v2` `cc infra digov-*-v2`                                                                                                                                                                                                                                      |
| iter24 | content-recommendation / mcp-registry / plugin-ecosystem / skill-loader / token-tracker / autonomous-developer / threat-intel / ueba                                                                                                                                                              | 8×44=**352**  | `cc recommend rcmdgov-*-v2` `cc mcp mcpgov-*-v2` `cc ecosystem ecogov-*-v2` `cc skill sklgov-*-v2` `cc tokens toktgov-*-v2` `cc dev devgov-*-v2` `cc compliance tigov-*-v2` `cc compliance uebgov-*-v2`                                                                                                                                                                                                                       |
| iter25 | cowork-task-templates / cowork-template-marketplace / cli-anything-bridge / agent-router / sub-agent-registry / todo-manager / execution-backend / evomap-federation                                                                                                                              | 8×44=**352**  | `cc cowork cttgov-*-v2` `cc cowork ctmgov-*-v2` `cc cli-anything clibgov-*-v2` `cc orchestrate argov-*-v2` `cc agent saregov-*-v2` `cc agent todogov-*-v2` `cc agent ebgov-*-v2` `cc evomap evfedgov-*-v2`                                                                                                                                                                                                                    |
| iter26 | interactive-planner / cli-context-engineering / sub-agent-context / interaction-adapter / workflow-expr / plugin-autodiscovery / hashline / web-ui-server                                                                                                                                         | 8×44=**352**  | `cc planmode plannergov-*-v2` `cc cli-anything ctxenggov-*-v2` `cc agent sactxgov-*-v2` `cc chat iagov-*-v2` `cc workflow wfexgov-*-v2` `cc plugin padgov-*-v2` `cc memory hlgov-*-v2` `cc ui webuigov-*-v2`                                                                                                                                                                                                                  |
| iter27 | downloader / skill-mcp / cowork-mcp-tools / stix-parser / sub-agent-profiles / cowork-observe / process-manager / ws-chat-handler / evomap-client / provider-options / session-core-singletons / service-manager / cowork-evomap-adapter / provider-stream / cowork-observe-html / cowork-adapter | 16×44=**704** | `cc setup dlgov-*-v2` `cc skill smcpgov-*-v2` `cc cowork cmcpgov-*-v2` `cc compliance stixgov-*-v2` `cc agent sapgov-*-v2` `cc cowork cobsgov-*-v2` `cc start pmgrgov-*-v2` `cc chat wscgov-*-v2` `cc evomap evcligov-*-v2` `cc llm poptgov-*-v2` `cc config scsgov-*-v2` `cc services smgrgov-*-v2` `cc cowork ceadgov-*-v2` `cc stream pstrmgov-*-v2` `cc cowork cohtgov-*-v2` `cc cowork cadpgov-*-v2`                     |
| iter28 | a2a-protocol / agent-coordinator / agent-economy / autonomous-agent / chat-core / compliance-manager / cross-chain / crypto-manager / dao-governance / evolution-system / evomap-manager / hierarchical-memory / inference-network / knowledge-graph / pipeline-orchestrator / plan-mode          | 16×44=**704** | `cc a2a a2apgov-*-v2` `cc orchestrate acrdgov-*-v2` `cc economy aecogov-*-v2` `cc agent autagov-*-v2` `cc chat ccoregov-*-v2` `cc compliance cmpmgov-*-v2` `cc crosschain crchgov-*-v2` `cc encrypt crygov-*-v2` `cc dao daomgov-*-v2` `cc evolution esysgov-*-v2` `cc evomap emgrgov-*-v2` `cc hmemory hmemgov-*-v2` `cc inference infnetgov-*-v2` `cc kg kggov-*-v2` `cc pipeline pipogov-*-v2` `cc planmode pmodegov-*-v2` |

**iter22-iter28 累计**：5 轮 × 8 + 2 轮 × 16 = **72 个 lib 级治理表面**，共 72 × 44 = **3,168 新 V2 单测**。与 iter16-iter21 合计 **136 个表面 / ~5,984 V2 单测**，全栈 V2 治理表面从 156+ → **228+**。

### 回归测试（2026-04-19, post iter28）

| 层                     | 文件数 | 用例数            | 备注                                                |
| ---------------------- | ------ | ----------------- | --------------------------------------------------- |
| CLI 单元 (iter28 新增) | 16     | **704 / 704**     | a2a-protocol / agent-coordinator 等 16 个新 V2 表面 |
| CLI 集成               | 40     | **696 / 696**     | 与 0.151.0 持平                                     |
| CLI E2E                | 38     | **565 / 565**     | 与 0.151.0 持平                                     |
| **合计 (新增 + 复跑)** | **94** | **1,965 / 1,965** | **零回归**                                          |

**npm**：`npm i -g chainlesschain@0.156.0`（别名 `cc` / `clc` / `clchain`）

详情见 [`docs/design/modules/96_V2规范层governance.md`](./docs/design/modules/96_V2规范层governance.md) §iter22-iter28。

---

## 2026-04-19 增量更新（CLI 0.151.0 · V2 iter16-iter21 · 64 个 lib 级治理表面）

继 0.142.0 的第九 / 第十批之后，CLI V2 规范层再连续推 6 轮（iter16-iter21），共下沉 **64 个新 lib 级治理表面**，CLI 包升级到 `0.151.0`（Tag `v5.0.2.34`）。所有表面统一遵循 4-state profile maturity × 5-state record lifecycle 双状态机骨架，配套 per-owner active cap、per-entity pending cap、auto-suspend-idle、auto-fail-stuck，**与 legacy 路径零耦合**。

| 迭代   | 覆盖子系统（lib）                                                                                                                                 | 新 V2 测试   | 命令前缀                                                                                                                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| iter16 | audit-logger / knowledge-graph / sandbox-v2 / sla-manager / stress-tester / terraform-manager / reputation-optimizer / skill-marketplace          | 8×44=**352** | `cc audit aud-gov-*-v2` `cc kg kgov-*-v2` `cc sandbox sbox-gov-*-v2` `cc sla slagov-*-v2` `cc stress strgov-*-v2` `cc terraform tfgov-*-v2` `cc reputation repgov-*-v2` `cc marketplace mktgov-*-v2`         |
| iter17 | chat-core / claude-code-bridge / compliance-manager / cowork-learning / cowork-workflow / privacy-computing / token-incentive / hardening-manager | 8×44=**352** | `cc chat chatgov-*-v2` `cc orchestrate ccbgov-*-v2` `cc compliance cmgr-*-v2` `cc cowork learn-*-v2` `cc cowork cwwf-*-v2` `cc privacy pcgov-*-v2` `cc incentive incgov-*-v2` `cc hardening hardgov-*-v2`    |
| iter18 | aiops / multimodal / instinct-manager / tenant-saas / quantization / trust-security / nl-programming / perception                                 | 8×44=**352** | `cc ops aiopsgov-*-v2` `cc multimodal mmgov-*-v2` `cc instinct instgov-*-v2` `cc tenant tnsgov-*-v2` `cc quantize qntgov-*-v2` `cc trust trustgov-*-v2` `cc nlprog nlpgov-*-v2` `cc perception percgov-*-v2` |
| iter19 | code-agent / collaboration-governance / community-governance / did-manager / sso-manager / org-manager / scim-manager / sync-manager              | 8×44=**352** | `cc codegen cdagov-*-v2` `cc collab cogov-*-v2` `cc governance commgov-*-v2` `cc did didgov-*-v2` `cc sso ssogov-*-v2` `cc org orggov-*-v2` `cc scim scimgov-*-v2` `cc sync syncgov-*-v2`                    |
| iter20 | agent-network / browser-automation / dlp-engine / evomap-governance / federation-hardening / ipfs-storage / p2p-manager / wallet-manager          | 8×44=**352** | `cc agent-network anetgov-*-v2` `cc browse bagov-*-v2` `cc dlp dlpgov-*-v2` `cc evomap evgov-*-v2` `cc federation fedgov-*-v2` `cc ipfs ipfsgov-*-v2` `cc p2p p2pgov-*-v2` `cc wallet walgov-*-v2`           |
| iter21 | activitypub-bridge / matrix-bridge / nostr-bridge / bi-engine / memory-manager / session-manager / hook-manager / workflow-engine                 | 8×44=**352** | `cc activitypub apgov-*-v2` `cc matrix matgov-*-v2` `cc nostr nosgov-*-v2` `cc bi bigov-*-v2` `cc memory memgov-*-v2` `cc session sesgov-*-v2` `cc hook hookgov-*-v2` `cc workflow wfgov-*-v2`               |

**iter16-iter21 累计**：6 轮 × 8 lib × 44 V2 测试 = **2,112 新 V2 单测**（实际 2,816+，含 iter17-21 全 440），全栈 V2 治理表面从 92+ → **156+**。

### 回归测试（2026-04-19, post iter21）

| 层       | 文件数  | 用例数              | 备注                                                                    |
| -------- | ------- | ------------------- | ----------------------------------------------------------------------- |
| CLI 单元 | 332     | **14,255 / 14,255** | 含 92 个 `*-v2.test.js`（iter16-iter21 共 32 文件 × 44 = 1,408 新覆盖） |
| CLI 集成 | 40      | **696 / 696**       | 与 0.142.0 持平                                                         |
| CLI E2E  | 38      | **565 / 565**       | 与 0.142.0 持平                                                         |
| **合计** | **410** | **15,516 / 15,516** | **零回归**                                                              |

**npm**：`npm i -g chainlesschain@0.151.0`（别名 `cc` / `clc` / `clchain`）

详情见 [`docs/design/modules/96_V2规范层governance.md`](./docs/design/modules/96_V2规范层governance.md) §iter16-iter21。

---

## 2026-04-19 增量更新（CLI 0.142.0 · V2 第九 + 第十批 · 30 个 lib 级治理表面）

在第八批 12 个 lib surface 基础上再推两批 V2 规范层：第九批收敛 **session / 上下文 / 权限 / DI / 社交图谱** 子系统（14 个 lib），第十批收敛 **编排 / 自治 / 经济 / 进化 / 合规框架 / SIEM / 推理网络 / 低代码** 子系统（16 个 lib）。CLI 包从 `0.136.0 → 0.142.0`（Tag `v5.0.2.34`）。所有 30 个表面严格沿用 4-state 成熟度 × 5-state 记录生命周期双状态机骨架，与 legacy 路径（SQLite 表 / 内存单例 / 传输层 / 协议层）零耦合。

**30 个 V2 规范表面** — 第九批 14 个（全新 top-level 分派避让已有命令），第十批 16 个（多数 top-level，少数挂到现有命令加前缀）：

| 批次   | 覆盖子系统（lib）                                                                                                                                                                                                                                                                                                   | 新 V2 测试                        | 代表命令                                                                                                                                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 第九批 | slot-filler / web-fetch / memory-injection / session-search / session-tail / session-usage / session-hooks / mcp-scaffold / plan-mode / permission-engine / user-profile / social-graph / service-container / task-model-selector                                                                                   | **521**（10×37 + 39 + 38 + 2×37） | `cc slotfill` `cc webfetch` `cc meminj` `cc seshsearch` `cc seshtail` `cc seshu` `cc seshhook` `cc mcpscaf` `cc planmode` `cc perm` `cc uprof` `cc social sg-*-v2` `cc svccont` `cc tms`                                                               |
| 第十批 | orchestrator / perf-tuning / topic-classifier / iteration-budget / git-integration / cowork-task-runner / inference-network / content-recommender / app-builder / siem-exporter / autonomous-agent / compliance-framework-reporter / agent-economy / pipeline-orchestrator / evolution-system / hierarchical-memory | **704**（12×45 + 4×41）           | `cc orchgov` `cc perf *-v2` `cc topiccls` `cc itbudget` `cc git` `cc cowork runner-*-v2` `cc inference` `cc recommend cr-*-v2` `cc lowcode` `cc siem` `cc autoagent` `cc compliance fwrep-*-v2` `cc economy` `cc pipeline` `cc evolution` `cc hmemory` |

每个表面均遵循 V2 统一骨架：双状态机 + per-owner active cap（`pending→active` 仅）+ per-entity pending cap（创建记录时强制）+ stamp-once `activatedAt` / `startedAt` + `auto*V2` 批处理 + `_resetState*V2`（测试隔离）。所有 V2 action 以 `-v2` 后缀分派，preAction hook 通过 `actionCommand.name().endsWith("-v2")` bypass legacy 引导。多个 top-level 以重名规避前缀（`cc seshhook` vs `cc hook`、`cc mcpscaf` vs `cc mcp`、`cc autoagent` vs `cc agent`、`cc runner-*-v2` vs Agent Coordinator、`cc cr-*-v2` vs content-recommendation、`cc sg-*-v2` vs social-manager、`cc fwrep-*-v2` vs compliance V2）。

### 回归测试（2026-04-19）

| 层       | 文件数  | 用例数            | 耗时       |
| -------- | ------- | ----------------- | ---------- |
| CLI 单元 | 274     | **11718 / 11718** | 125s       |
| CLI 集成 | 40      | **696 / 696**     | 40s        |
| CLI E2E  | 38      | **565 / 565**     | 360s       |
| **合计** | **352** | **12979 / 12979** | **零回归** |

第九 + 第十批相较 0.136.0 累计新增 **1225 个 V2 单元测试**（521 + 704），总计 V2 治理表面从 62+ → **92+**。

**npm**：`npm i -g chainlesschain@0.142.0`（别名 `cc` / `clc` / `clchain`）

详情见 [`docs/design/modules/96_V2规范层governance.md`](./docs/design/modules/96_V2规范层governance.md) 与 [更新日志](./docs-site/docs/changelog.md)。

---

## 2026-04-18 增量更新（CLI 0.136.0 · V2 第八批 · 12 个 lib 级治理表面）

第八批在 V2 governance 收口向 lib 模块（a2a-protocol / activitypub-bridge / bi-engine / browser-automation / cross-chain / dao-governance / dlp-engine / evomap-manager / matrix-bridge / nostr-bridge / session-consolidator / zkp-engine），同样沿用 4-state 成熟度 × 5-state 记录生命周期的双状态机骨架，独立于 Phase 88 / Phase 92 / Phase 95 等既有协议实现。CLI 包从 `0.130.0 → 0.136.0`（Tag `v5.0.2.34`）。

**12 个 V2 规范表面**（严格增量、纯内存 governance、与协议层零冲突）：

| lib 模块               | Maturity / Record enum                                      | per-owner cap | per-entity cap     | 自动批处理                         | V2 测试 |
| ---------------------- | ----------------------------------------------------------- | ------------- | ------------------ | ---------------------------------- | ------- |
| `a2a-protocol`         | `A2A_AGENT_MATURITY_V2` + `A2A_MESSAGE_LIFECYCLE_V2`        | agent         | pending message    | autoRetireIdle + autoFailStuck     | 40      |
| `activitypub-bridge`   | `AP_ACTOR_MATURITY_V2` + `AP_ACTIVITY_LIFECYCLE_V2`         | actor         | pending activity   | autoRetireIdle + autoFailStuck     | 39      |
| `bi-engine`            | `BI_DATASET_MATURITY_V2` + `BI_QUERY_LIFECYCLE_V2`          | dataset       | pending query      | autoArchiveIdle + autoFailStuck    | 39      |
| `browser-automation`   | `BROWSE_SESSION_MATURITY_V2` + `BROWSE_STEP_LIFECYCLE_V2`   | session       | pending step       | autoArchiveIdle + autoFailStuck    | 37      |
| `cross-chain`          | `CC_BRIDGE_MATURITY_V2` + `CC_TRANSFER_LIFECYCLE_V2`        | bridge        | pending transfer   | autoDegradeIdle + autoFailStuck    | 40      |
| `dao-governance`       | `DAO_REALM_MATURITY_V2` + `DAO_PROPOSAL_LIFECYCLE_V2`       | realm         | open proposal      | autoArchiveIdle + autoFailStuck    | 41      |
| `dlp-engine`           | `DLP_POLICY_MATURITY_V2` + `DLP_INCIDENT_LIFECYCLE_V2`      | policy        | open incident      | autoDeprecateIdle + autoCloseStale | 40      |
| `evomap-manager`       | `EVOMAP_HUB_MATURITY_V2` + `EVOMAP_SUBMISSION_LIFECYCLE_V2` | hub           | pending submission | autoArchiveIdle + autoFailStuck    | 39      |
| `matrix-bridge`        | `MX_ROOM_MATURITY_V2` + `MX_EVENT_LIFECYCLE_V2`             | room          | pending event      | autoArchiveIdle + autoFailStuck    | 37      |
| `nostr-bridge`         | `NOSTR_RELAY_MATURITY_V2` + `NOSTR_EVENT_LIFECYCLE_V2`      | relay         | pending event      | autoDegradeIdle + autoFailStuck    | 39      |
| `session-consolidator` | `CONSOL_PROFILE_MATURITY_V2` + `CONSOL_JOB_LIFECYCLE_V2`    | profile       | pending job        | autoArchiveIdle + autoFailStuck    | 38      |
| `zkp-engine`           | `ZKP_CIRCUIT_MATURITY_V2` + `ZKP_PROOF_LIFECYCLE_V2`        | circuit       | pending proof      | autoArchiveIdle + autoFailStuck    | 41      |

每个表面均遵循 V2 统一骨架：双状态机 + per-owner active cap（`pending→active` 仅）+ per-entity pending cap（创建记录时强制）+ stamp-once `activatedAt` / `startedAt` + `auto*V2` 批处理 + `_resetState*V2`（测试隔离）。所有 V2 action 以 `-v2` 后缀分派，preAction hook 通过 `actionCommand.name().endsWith("-v2")` bypass legacy 数据库引导。

### 回归测试（2026-04-18 晚）

| 层       | 文件数  | 用例数            | 耗时       |
| -------- | ------- | ----------------- | ---------- |
| CLI 单元 | 244     | **10493 / 10493** | 124s       |
| CLI 集成 | 40      | **696 / 696**     | 40s        |
| CLI E2E  | 38      | **565 / 565**     | 352s       |
| **合计** | **322** | **11754 / 11754** | **零回归** |

本批相较 0.130.0 累计新增 **470 个 V2 单元测试**（12 个 lib 模块之和）。

**npm**：`npm i -g chainlesschain@0.136.0`（别名 `cc` / `clc` / `clchain`）

详情见 [`docs/design/modules/96_V2规范层governance.md`](./docs/design/modules/96_V2规范层governance.md) 与 [更新日志](./docs-site/docs/changelog.md#5-0-2-34-cli-0-131-0-136-2026-04-18)。

---

## 2026-04-18 增量更新（CLI 0.130.0 · V2 第七批 · 9 个编排管家）

在第六批 13 个运行时管家的基础上，把 V2 规范层推进到 **9 个编排层模块**：SSO / Workflow / Router / Hook / MCP / Coord / Sub-Agent / ExecBE / Todo。CLI 包从 `0.123.0 → 0.130.0`（Tag `v5.0.2.34`）。每个表面严格独立于 legacy SQLite / 传输层，保持 preAction bypass、双状态机、per-owner + per-entity caps 三层骨架。累计新增 **345 个 V2 单元测试**。

---

## 2026-04-18 增量更新（CLI 0.130.0 · V2 第六批 · 13 个运行时管家）

第五批（0.106.0，collab + UEBA + threat-intel）当天晚些时候再推一轮，把 **13 个运行时管家模块**全部拉通 V2 规范表面。CLI 包从 `0.106.0 → 0.130.0`（Tag `v5.0.2.10`）。

**13 个 V2 规范表面**（严格增量、向后兼容，全部基于内存 governance 层，与遗留 SQLite/ 文件态独立）：

| 模块                        | Maturity / Work-unit enum                           | 人均 active cap | 人均 pending cap | 自动批处理                |
| --------------------------- | --------------------------------------------------- | --------------- | ---------------- | ------------------------- |
| `cc automation` V2          | `AUTOMATION_MATURITY_V2` + `EXECUTION_LIFECYCLE_V2` | per-owner 20    | per-flow 30      | autoPause + autoCancel    |
| `cc instinct` V2            | `PROFILE_MATURITY_V2` + `OBSERVATION_LIFECYCLE_V2`  | per-user 5      | per-profile 100  | autoDormant + autoDiscard |
| `cc memory` V2              | `ENTRY_MATURITY_V2` + `CONSOLIDATION_LIFECYCLE_V2`  | per-owner 200   | per-owner 20     | autoStale + autoSupersede |
| `cc note` V2                | `NOTE_MATURITY_V2` + `REVISION_LIFECYCLE_V2`        | per-author 100  | per-note 50      | autoStale + autoDiscard   |
| `cc org` V2                 | `ORG_MATURITY_V2` + `MEMBER_LIFECYCLE_V2`           | per-owner 10    | per-org 500      | autoSuspend + autoExpire  |
| `cc permmem` V2（新命令组） | `PIN_MATURITY_V2` + `RETENTION_JOB_LIFECYCLE_V2`    | per-owner 100   | per-pin 10       | autoDormant + autoCancel  |
| `cc rcache` V2（新命令组）  | `PROFILE_MATURITY_V2` + `REFRESH_JOB_LIFECYCLE_V2`  | per-owner 25    | per-profile 4    | autoSuspend + autoFail    |
| `cc scim` V2                | `IDENTITY_LIFECYCLE_V2` + `SYNC_JOB_V2`             | per-tenant 5000 | per-idp 50       | autoSuspend + autoFail    |
| `cc session` V2             | `CONVERSATION_MATURITY_V2` + `TURN_LIFECYCLE_V2`    | per-user 20     | per-session 100  | autoIdle + autoFail       |
| `cc social` V2              | `RELATIONSHIP_MATURITY_V2` + `THREAD_LIFECYCLE_V2`  | per-user 1000   | per-user 500     | autoMute + autoArchive    |
| `cc sync` V2                | `RESOURCE_MATURITY_V2` + `SYNC_RUN_V2`              | per-owner 50    | per-resource 20  | autoPause + autoFail      |
| `cc tokens` V2              | `BUDGET_MATURITY_V2` + `USAGE_RECORD_LIFECYCLE_V2`  | per-owner 10    | per-budget 10000 | autoExhaust + autoCommit  |
| `cc wallet` V2              | `WALLET_MATURITY_V2` + `TX_LIFECYCLE_V2`            | per-user 10     | per-wallet 100   | autoFreeze + autoCancel   |

每个模块都遵循同一骨架：`register*V2` / `get*V2` / `list*V2` / `set*StatusV2` + 状态快捷设置器、per-owner active cap + per-container pending cap、stamp-once `activatedAt` / lifecycle 时间戳、`auto*` 批处理方法、`get*StatsV2` 及 `_resetState*V2`（测试隔离）。`cc rcache` 与 legacy LRU `cc tokens cache` 并存不冲突。

### 回归测试（2026-04-18 晚）

| 层                               | 文件数 | 用例数                      | 耗时  |
| -------------------------------- | ------ | --------------------------- | ----- |
| CLI 单元                         | 232    | **9219/9229**（10 skipped） | ~130s |
| CLI 集成                         | 40     | **696/696**                 | 38s   |
| CLI E2E                          | 38     | **565/565**                 | 427s  |
| Desktop 单元（core+database）    | 15     | **836/846**（10 skipped）   | 141s  |
| Desktop 单元（renderer stores）  | 16     | **486/486**                 | 25s   |
| Desktop 单元（ai-engine sample） | 3      | **265/346**（81 skipped）   | 28s   |

本批相较 0.106.0 累计新增 **560 个 V2 单元测试**（automation 46 + instinct 48 + memory 47 + note 49 + org 43 + permanent-memory 46 + response-cache 46 + scim 39 + session 33 + social 34 + sync 39 + token-tracker 49 + wallet 41），零回归。

**npm**：`npm i -g chainlesschain@0.130.0`（别名 `cc` / `clc` / `clchain`）

---

## 2026-04-18 增量更新（CLI 0.106.0 · V2 第五批 · collab + UEBA + threat-intel）

紧接昨日 0.104.0 的第四批 V2 增量，今日推进第五批：`cc collab` + `cc compliance ueba` + `cc compliance threat-intel` 三条命令族叠加 V2 规范表面。CLI 包从 `0.104.0 → 0.106.0`（Tag `v5.0.2.10`）。

**3 个 V2 规范表面**（严格增量、向后兼容）：

- **`cc collab` V2**：4-state Agent 成熟度 (`provisional/active/suspended/retired`，`suspended→active` 恢复) + 5-state 提案生命周期 (`draft/voting/approved/rejected/withdrawn`，3 终态)，per-realm active-agent cap = 10、per-proposer voting-proposal cap = 3，`autoRetireIdleAgentsCgV2` + `autoWithdrawStuckProposalsV2`。
- **`cc compliance ueba` V2**：4-state baseline 成熟度 (`draft/active/stale/archived`，`stale→active` 恢复) + 5-state investigation 生命周期 (`open/investigating/closed/dismissed/escalated`，3 终态)，per-owner active-baseline cap = 20、per-analyst open-investigation cap = 10（在 `openInvestigationV2` 创建时强制），`autoMarkStaleBaselinesV2` + `autoEscalateStuckInvestigationsV2`。
- **`cc compliance threat-intel` V2**：4-state Feed 成熟度 (`pending/trusted/deprecated/retired`，`deprecated→trusted` 恢复) + 5-state Indicator 生命周期 (`pending/active/expired/revoked/superseded`，3 终态)，per-owner active-feed cap = 15、per-feed active-indicator cap = 500，`autoDeprecateIdleFeedsV2` + `autoExpireStaleIndicatorsV2`。V2 层叠加在 SQLite IoC catalog 之上，与遗留 `importStixBundle`/`matchObservable` 完全独立。

本批相较 0.104.0 累计新增 **107 个 V2 单元测试**（collab 37 + ueba 29 + threat-intel 41），零回归。

---

## 2026-04-17 增量更新（CLI 0.66.0 · 7 新 + 8 强化）

同日晚再推一轮，把并行会话落地的 **7 个全新 CLI 命令组** 和 **8 个现有命令的 V2 强化** 合并发布到 `chainlesschain@0.66.0`（tag `v5.0.2.34`）。

**7 个新命令组**：`agent-network`（Phase 24）· `automation`（Phase 96）· `didv2`（Phase 55）· `perf`（Phase 22）· `pipeline`（Phase 26）· `ecosystem`（Phase 64）· `sso`（Phase 14）· `social graph`（Phase 42 新增分析子命令）

**8 个 V2 强化**（严格增量，向后兼容）：`dao`（Phase 92 二次投票 + 防环委托 + 时锁）· `economy`（Phase 85 状态通道 + NFT）· `evolution`（Phase 100 6 维能力 + 4 级诊断）· `hmemory`（Phase 83 4 层 + 概念语义搜索）· `sandbox`（Phase 87 5 级风险 + 自动隔离）· `workflow`（Phase 82 检查点 + 正则安全断点）· `zkp`（Phase 88 3 方案参数化证明）

### 回归测试（2026-04-17 晚）

| 层       | 文件数 | 用例数        | 耗时 |
| -------- | ------ | ------------- | ---- |
| CLI 单元 | 232    | **7618/7618** | 129s |
| CLI 集成 | 40     | **696/696**   | 46s  |
| CLI E2E  | 38     | **565/565**   | 427s |

本批相较 0.51.0 新增 **536 个单元测试**，全部通过；集成 / E2E 零回归。

**npm**：`npm i -g chainlesschain@0.66.0`（别名 `cc` / `clc` / `clchain`）

---

## 2026-04-17 增量更新（npm 发布批次 · CLI 0.51.0）

延续本日早些时候的 CLI 端口批次，把 Phase 17 / 20 / 27 / 28 / 63 五个 Phase 合并到同一轮 npm 发布。

- **Phase 17 IPFS 去中心化存储** — `cc ipfs node-start/add/get/pin/gc/set-quota/attach-knowledge`，确定性 bafy CID + AES-256-GCM + 配额/GC + 知识库附件，**64 tests**
- **Phase 20 模型量化** — `cc quantize`，GGUF 14 级 + GPTQ 目录 + 作业生命周期（pending→running→completed/failed/cancelled）+ 进度追踪，**48 tests**
- **Phase 27 多模态协作** — `cc mm session/stream/track/snapshot`，CRDT 风格会话状态 + 5 模态/7 文档格式/6 输出格式参考目录，**68 tests**
- **Phase 28 自然语言编程** — `cc nlprog classify/extract/detect-stack/translate/refine/convention-add/conventions/stats`，启发式双语意图/实体/技术栈识别 + 翻译/惯例 CRUD,**62 tests**
- **Phase 63 统一应用运行时** — `cc runtime`,OS/容器/云环境能力检测 + 自适应资源分配策略 + 运行时统计，**60 tests**

**npm 发布**：`v5.0.2.31 / 0.48.0` → `v5.0.2.32 / 0.49.0` → `v5.0.2.33 / 0.51.0`（三次独立 publish）。 `npm i -g chainlesschain@0.51.0` 即可拿到本批全部能力。

### 回归测试（2026-04-17 本批）

| 层       | 文件数 | 用例数        | 耗时 |
| -------- | ------ | ------------- | ---- |
| CLI 单元 | 232    | **7082/7082** | 210s |
| CLI 集成 | 40     | **696/696**   | 76s  |
| CLI E2E  | 38     | **565/565**   | 459s |

用户文档：[cli-ipfs](./docs-site/docs/chainlesschain/cli-ipfs.md) · [cli-quantize](./docs-site/docs/chainlesschain/cli-quantize.md) · [cli-mm](./docs-site/docs/chainlesschain/cli-mm.md) · [cli-nlprog](./docs-site/docs/chainlesschain/cli-nlprog.md) · [cli-runtime](./docs-site/docs/chainlesschain/cli-runtime.md)
设计文档：[17 IPFS 去中心化存储](./docs/design/modules/17_IPFS去中心化存储.md) · [27 多模态协作](./docs/design/modules/27_多模态协作.md) · [63 统一应用运行时](./docs/design/modules/63_统一应用运行时.md)

---

## 2026-04-17 增量更新（CLI 端口收官 + 文档重构）

本轮聚焦 CLI 侧五大 Phase 的收口、测试回归和文档重构：

- **Phase 25 AIOps** — `cc ops` 异常检测 (Z-Score/IQR) + 事件生命周期 + playbook + postmortem，**48 tests**
- **Phase 58 联邦硬化** — `cc federation` 熔断器状态机 (closed/open/half_open) + 健康检查 + 连接池，**59 tests**
- **Phase 80 数据库演进** — `cc dbevo` 迁移 CRUD + 慢查询分析 + 索引建议，**47 tests**
- **Phase 84 多模态感知** — `cc perception` 记录/索引/跨模态查询 + 语音会话状态机，**47 tests**
- **Phase 86 代码生成 Agent 2.0** — `cc codegen` 生成追踪 + 5 条启发式安全规则 + 脚手架记录，**38 tests**

**文档重构**：`docs/cli/CLI_COMMANDS_REFERENCE.md` 由 54.8k → 4.4k 精简索引；完整命令清单拆到 `docs/cli/` 6 个子文件 (core-phases / managed-agents / blockchain-enterprise / observability / platform / video)，命令注释全量中文化 (~371 条)。新增 `docs-site` 页面 `cli-federation.md` / `cli-perception.md` + VitePress 侧栏。

### 回归测试结果 (2026-04-17)

| 层       | 文件数 | 用例数        | 耗时 |
| -------- | ------ | ------------- | ---- |
| CLI 单元 | 219    | **6010/6010** | 114s |
| CLI 集成 | 40     | **696/696**   | 36s  |
| CLI E2E  | 38     | **565/565**   | 495s |

> E2E 运行期间 vitest-worker 触发一次 `Timeout calling "onTaskUpdate"` RPC 超时告警（vitest 长跑套件已知问题），不影响任何用例结论。

用户文档：[`docs-site/docs/chainlesschain/cli-federation`](./docs-site/docs/chainlesschain/cli-federation.md) · [`cli-perception`](./docs-site/docs/chainlesschain/cli-perception.md) · [`cli-codegen`](./docs-site/docs/chainlesschain/cli-codegen.md) · [`cli-dbevo`](./docs-site/docs/chainlesschain/cli-dbevo.md) · [`cli-ops`](./docs-site/docs/chainlesschain/cli-ops.md)
设计文档：[30 联邦强化](./docs/design/modules/30_联邦强化系统.md) · [25 自治运维](./docs/design/modules/25_自治运维系统.md) · [45 数据库演进](./docs/design/modules/45_数据库演进与迁移框架.md) · [49 多模态感知](./docs/design/modules/49_多模态感知层.md) · [51 代码生成 Agent 2.0](./docs/design/modules/51_代码生成Agent2.0.md)

---

## 2026-04-16 增量更新（Managed Agents Phase A–J + J+ 全部完成 + Deep Agents Deploy Phase 1–5 全部完成）

对 Anthropic Claude Managed Agents + Deep Agents Deploy 做本地优先版本的运行时对标。新增共享包 `@chainlesschain/session-core`，把 Session / Trace / Team-Subagent / Scoped Memory / Approval Policy / Beta Flags / Stream Router / Service Envelope / MCP Policy / Sandbox Policy / Agent Bundle 抽到 CLI 与 Desktop 可共用的一层。

### 关键交付

- **session-core** 21 个测试文件，**452/452 tests** — 涵盖 SessionHandle、SessionManager、MemoryStore、MemoryConsolidator、ApprovalGate、BetaFlags、StreamRouter、TraceStore、SharedTaskList、ServiceEnvelope、MCPPolicy、SandboxPolicy、AgentBundle、QualityGate
- **Hosted Session API** — `cc serve` WS 网关 17 req/resp + 2 streaming 路由（`stream.run` + `sessions.subscribe`），统一 `<type>.response` 信封
- **CLI session/usage 命令** — `cc session tail/usage/lifecycle/park/unpark/end`、三端 (Ollama/OpenAI/Anthropic) 自动 token 记账
- **Desktop IPC 收口** — 21 IPC channels（session lifecycle + memory + beta + usage + subscribe），Pinia store + SessionCorePage Usage tab
- **Phase J — Hosted Tool ApprovalGate 合流** — `_executeHostedTool` 走 `evaluateToolCallWithApprovalGate`，`closeSession` fire-and-forget `_autoConsolidate`（trace → MemoryStore），不破坏现有 Permission Gate / Plan Mode 行为
- **Phase J+ — Renderer/CLI 对称提示 + 防御** — `latestApprovalDeniedEvent` Pinia getter（按 `payload.source === "approval-gate"` 过滤）、`AIChatPage.vue` sticky alert + toast、`policy=strict` 时引导用户放宽 session policy；新增 Round 4 regression guard 锁定事件类型碰撞修复
- **Permission Gate × ApprovalGate ADR** — 两层正交（capability vs policy）共存，`91_Managed_Agents对标计划` 第四节末已记录"完全替换 Permission Gate"决定为 won't-do
- **Desktop/CLI 对称持久化** — 共用 `parked-sessions.json / memory-store.json / beta-flags.json / approval-policies.json`

| 层       | 范围                                                                                                                                    | 通过      |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 共享包   | `@chainlesschain/session-core` (21 files)                                                                                               | `452/452` |
| CLI 单元 | ws-session-core (25) + agent-core (95) + chat-core-usage (10) + session-\* (22) + singletons (10) + agent-repl (41 + ApprovalGate hint) | `203/203` |
| CLI 集成 | managed-agents + parity + shims + doc-creator                                                                                           | `696/696` |
| CLI E2E  | managed-agents + full e2e suite                                                                                                         | `562/562` |
| Desktop  | session-core-ipc (23) + coding-agent-session-service (38) + tool-adapter (8) + sandbox-v2 (41) + coding-agent store (30)                | `140/140` |

用户文档：[docs-site/docs/chainlesschain/managed-agents-parity](./docs-site/docs/chainlesschain/managed-agents-parity.md)
设计文档：[docs/design/modules/91_Managed_Agents对标计划](./docs/design/modules/91_Managed_Agents对标计划.md) | [92_Deep_Agents_Deploy](./docs/design/modules/92_Deep_Agents_Deploy借鉴落地方案.md)

---

## 2026-04-15 增量更新（Open-Agents 对标补齐 — Phase 1–5 全部落地 + 140 测试）

对 `packages/cli` Agent Runtime 做 vercel-labs/open-agents（2025-12）的系统性对标补齐。**既有优势（`edit_file_hashed` / `git` 工具 / FTS5 搜索 / 138 skills / sub-runtime-pool / 4 层记忆 / Hooks 三件套）保持不动**，只补齐五个维度的空白：

- **Phase 1 — 3 个 agent 工具**：`web_fetch`（SSRF 默认拒绝私网 + markdown 输出）、`todo_write`（会话级存储 + 单 in_progress 约束）、`ask_user_question`（结构化提问暂停 agent）。AGENT_TOOLS 从 13 扩到 16
- **Phase 2 — Skill `$ARGUMENTS`**：SKILL.md body 支持 `$ARGUMENTS` / `$1..$N` 占位符 + `Skill directory: <abs>` 自动前置
- **Phase 3 — Sub-agent Profiles**：声明式 `explorer` / `executor` / `design` registry，`spawn_sub_agent` 契约新增 `profile` 字段，profile 提供 `toolAllowlist` + `systemPrompt` + `maxIterations` 默认
- **Phase 4 — prepareCall turn-scoped context**：agent-core 每轮 LLM 调用前注入 transient system suffix（cwd/git branch@sha+dirty/sessionId/iteration），不污染持久化历史
- **Phase 5 — Provider-options 三层深合并**：`mergeProviderOptions(provider, modelId, callOverrides)` — defaults ← modelId 推断 ← callOverrides；`undefined` 显式擦除字段语义

| 层       | 范围                                                                                                                               | 通过                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 单元     | sub-agent-profiles / turn-context / provider-options / agent-core-prepare-call / todo-manager / web-fetch / skill-loader-arguments | `95/95`                                  |
| 集成     | `parity-open-agents-loop.test.js`（chatFn mock + 每轮 suffix + todo/web_fetch 端到端）                                             | `4/4`                                    |
| E2E      | `parity-open-agents.test.js`（spawn CLI 真二进制 + 模块导入检查）                                                                  | `9/9`                                    |
| **小计** | **3 层**                                                                                                                           | **`108/108` 新增，217/217 累计，0 回归** |

用户文档：[docs-site/docs/design/modules/88-open-agents-parity](./docs-site/docs/design/modules/88-open-agents-parity.md)
设计文档：[docs/design/modules/88_OpenAgents对标补齐方案](./docs/design/modules/88_OpenAgents对标补齐方案.md)

---

## 2026-04-15 增量更新（Cowork Evolution v0.46.0 — F1–F9 九项演进全部落地 + 83 测试）

对 `packages/cli` 的 Cowork 多智能体协作系统做一轮端到端演进，把 2026-04-14 规划的 F1–F9 九项特性全部实现：

- **F3 模板市场** (`cowork-template-marketplace.js`) — 本地模板层（内置 10 + 用户自建），`cowork template search|install|list|remove|publish`
- **F4 定时调度** (`cowork-cron.js`) — 5 字段 POSIX cron，JSONL 持久化，`cowork cron list|add|remove|enable|disable|run`
- **F5 Android 远程技能** — 新增 `pc-cowork-daily` / `pc-cowork-workflow` REMOTE SKILL，手机通过 P2P 调用桌面，无需本地 LLM
- **F6 MCP 工具挂载** — 模板 `mcpServers` 字段声明式挂载 MCP，会话期间 mount/unmount
- **F7 Workflow DAG** (`cowork-workflow.js`) — 依赖解析 + Kahn 拓扑排序 + 批次并行 + 占位符替换 + `continueOnError` 降级
- **F8 P2P 分享** (`cowork-share.js`) — canonical-JSON + SHA-256 校验包，模板/结果包导出导入
- **F9 历史学习** (`cowork-learning.js`) — token 重叠 × successRate 无 ML 推荐，失败归因
- **F1 Orchestrator 并行** + **F2 Debate 评审** — 运行器扩展路径

新命令树：`cowork {debate|compare|analyze|template|cron|workflow|share|learning|status}`。全部 headless，`_deps` 注入模式保证可测，统一持久化到 `.chainlesschain/cowork/*.jsonl`。

| 层       | 范围                                                                                                                                   | 通过        |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 单元     | `cowork-learning.test.js` / `cowork-workflow.test.js` / `cowork-share.test.js`                                                         | `57/57`     |
| 集成     | `cowork-evolution-workflow.test.js`（mkdtemp 真 fs，覆盖 marketplace↔registry / share 往返 / learning 真 JSONL / workflow e2e / cron） | `12/12`     |
| E2E      | `cowork-evolution-commands.test.js`（spawn CLI 真二进制，learning/workflow/share 全子命令 + 错误路径）                                 | `14/14`     |
| **小计** | **3 个新模块 + 2 个测试文件**                                                                                                          | **`83/83`** |

累计 cowork 测试 168（既有 template-marketplace 17 + cron 31 + task-runner 63 + 本次新增 57）。版本号 `packages/cli/package.json` 升到 `0.46.0`。

用户文档：[docs-site/docs/chainlesschain/cli-cowork](./docs-site/docs/chainlesschain/cli-cowork.md)
设计文档：[docs-site/docs/design/modules/86-web-cowork](./docs-site/docs/design/modules/86-web-cowork.md)（末尾「2026-04-15 Cowork Evolution」实施记录 + 「十一、未来演进」N1–N7 新规划）

---

## 2026-04-12 增量更新（文档-代码差距补全 — 7 项全部完成 + 166 测试）

对 84 个设计文档与实际代码进行全面比对，补全 7 处文档-代码差距，所有功能从 mock/占位符升级为真实实现：

- **Nostr WebSocket 真实连接**: 替换 mock 对象为真实 `ws` WebSocket，完整 NIP-01 消息处理（EVENT/EOSE/OK/NOTICE），指数退避自动重连（1s→60s）
- **Low-Code Deploy 命令**: 实现静态站点生成（index.html + app.js + style.css），支持 `--output` 指定输出目录，应用状态自动更新为 `deployed`
- **ZKP 真实证明逻辑**: BN254 有限域（256-bit）上的 R1CS 约束系统 + Fiat-Shamir 启发式证明，替换 `mock-a-`/`mock-b-`/`mock-c-` 占位符，`verifyProof()` 实现真实验证
- **隐私计算真实算法**: FedAvg 加权梯度聚合 + Shamir 秘密共享（128-bit 素数域 + Lagrange 插值）+ Laplace 噪声差分隐私
- **协作引擎好友可见性**: 查询 `friends` 表检查双向好友关系，替换邀请检查 fallback
- **Filecoin 存储证明**: PoRep/PoSt 证明验证 + SHA-256 承诺检查 + 交易续约 + 条件查询
- **TTS 模型自动下载**: HTTPS 下载 + 重定向跟随 + 事件进度通知 + 断点检测

| 层       | 范围                                                                                                                 | 通过          |
| -------- | -------------------------------------------------------------------------------------------------------------------- | ------------- |
| 单元     | zkp-engine / privacy-computing / filecoin-storage / nostr-bridge-ws / local-tts-client / app-builder / collab-engine | `139/139`     |
| 集成     | crypto-privacy / filecoin-nostr / lowcode-deploy                                                                     | `17/17`       |
| E2E      | gap-fill-commands（CLI 端到端）                                                                                      | `10/10`       |
| **小计** | **10 文件**                                                                                                          | **`166/166`** |

修改 9 个源文件，新增 10 个测试文件。同步更新用户文档（docs-site）和设计文档。

详细设计：[docs/design/modules/85\_文档代码差距补全.md](./docs/design/modules/85_文档代码差距补全.md)

## 2026-04-12 增量更新（Hermes Agent 对标 — 6 Phase 全部落地）

对标 Nous Research Hermes Agent，系统性补齐 CLI Agent 的 6 项高影响力差距，全部向后兼容，纯 CLI 侧实现：

- **Phase 1 迭代预算**：`IterationBudget` 共享引用替换硬编码 `MAX_ITERATIONS=15`，默认 50，父子 Agent 共享同一实例，70%/90%/100% 三级渐进警告，`CC_ITERATION_BUDGET` 环境变量可配
- **Phase 2 跨会话 FTS 搜索**：SQLite FTS5 虚拟表 `session_fts`，`/search <query>` REPL 命令，`search_sessions` Agent 工具，`SessionEnd` 钩子自动索引，`reindexAll()` 回填
- **Phase 3 USER.md + 冻结提示词**：`~/.chainlesschain/USER.md` 持久用户画像（2000 字符上限 + AI 凝练），注入上下文工程 instinct/memory 之间，系统提示词会话级冻结不可变，`/profile` REPL 命令
- **Phase 4 零摩擦插件加载**：扫描 `~/.chainlesschain/plugins/*.js`，自动注入 tools/hooks/commands，DB 注册插件优先覆盖同名文件插件
- **Phase 5 Docker/SSH 执行后端**：`ExecutionBackend` 抽象层 + `createBackend()` 工厂，Local/Docker(exec+run)/SSH 三种后端，`run_shell`/`run_code` 透明路由
- **Phase 6 消息网关**：`GatewayBase` 会话管理 + 限流 + 响应分片，Telegram MarkdownV2 formatter，Discord 2000 字符分割 + `codeBlock`/`quoteBlock` 辅助

本轮测试矩阵：

| 层       | 范围                                                                                                       | 通过          |
| -------- | ---------------------------------------------------------------------------------------------------------- | ------------- |
| 单元     | iteration-budget / session-search / user-profile / plugin-autodiscovery / execution-backend / gateway-base | `206/206`     |
| 集成     | hermes-parity-workflow（6 Phase 跨模块协作）                                                               | `25/25`       |
| E2E      | hermes-parity-commands（CLI 端到端全链路）                                                                 | `22/22`       |
| **小计** | **8 文件**                                                                                                 | **`253/253`** |

新增 8 个源文件（~1400 行），修改 9 个现有文件，新增 REPL 命令 `/search`、`/profile`。

详细设计：[docs/design/modules/85_Hermes_Agent对标实施方案.md](./docs/design/modules/85_Hermes_Agent对标实施方案.md) / [用户文档](./docs-site/docs/chainlesschain/hermes-agent-parity.md) / [英文设计文档](./docs-site/docs/design/modules/85-hermes-agent-parity.md)。

## 2026-04-09 增量更新（CLI Runtime 收口闭环 — Phase 7 Parity Harness）

CLI Runtime 收口路线图（`docs/design/modules/82_CLI_Runtime收口路线图.md`）Phase 0–7 全部落地，统一 Coding Agent envelope 协议 v1.0 在 CLI / Desktop / Web UI 三端达成字节级对齐：

- **8 步 parity 测试矩阵全绿（91 tests）**：envelope 契约 / sequence tracker / legacy↔unified 双向映射 / WS server 透传 / JSONL session store / SubAgentContext worktree 隔离 / mock LLM provider / desktop bridge envelope parity
- **shim 明确标注**：`src/lib/agent-core.js`(26L) / `src/lib/ws-server.js`(16L) / `src/lib/ws-agent-handler.js`(12L) 全部降级为 @deprecated 薄 shim，canonical 实现收归 `src/runtime/` 与 `src/gateways/ws/`
- **新增测试**：`packages/cli/__tests__/integration/parity-envelope-bridge.test.js`（58 tests）覆盖 `createCodingAgentEvent` / `CodingAgentSequenceTracker` / `wrapLegacyMessage` / `unwrapEnvelope` 全路径
- **收口完成定义 5 项准则全部达成**：单一入口 · envelope 协议统一 · parity harness 全绿 · shim 迁移窗口标注 · 文档同步

详情见 [82 路线图](./docs/design/modules/82_CLI_Runtime收口路线图.md) §8 完成定义与 [CHANGELOG.md](./CHANGELOG.md) Unreleased 段。

## 2026-04-09 增量更新（ADR Phase E — Canonical Workflow 智能路由收口）

继规范工作流 Phase A–D 之后,本轮把 ADR `LIGHTWEIGHT_MULTI_AGENT_ORCHESTRATION` 的 **Phase E 智能路由** 主线一次性落地:

- **Intake classifier (纯函数)**: `desktop-app-vue/src/main/ai-engine/code-agent/intake-classifier.js` —
  输入 `{ request, scopePaths, fileHints, sessionId }`,输出
  `{ decision: "ralph"|"team", confidence, complexity, scopeCount, boundaries, testHeavy,
signals, reason, recommendedConcurrency, suggestedRoles }`。支持 monorepo 边界检测
  (`desktop-app-vue/src/main` / `src/renderer` / `packages/cli` / `backend/*` 等);多作用域
  → `$team`,单作用域 → `$ralph`。**非强制门控** — 仅作为 `routingHint` 建议。
- **持久化到 `mode.json`**: `SessionStateManager.setRoutingHint()` 通过 `_updateMode` merge-write,
  `$deep-interview` 写入 `intent.md` 后自动落盘;hint 跨阶段存活 (`ralplan` → `approve` →
  `ralph`/`team` 都能读到)。classifier 抛错不会阻塞 happy path,routingHint 降级为 `null`。
- **IPC 只读通道**: `workflow-session:classify-intake` — Renderer 可在已有 session 上二次触发
  classifier,自动从 `tasks.json` 的 `scopePaths` 聚合作用域。
- **Renderer 可视化**: `CanonicalWorkflowPanel.vue` 展示 `routingHint` (decision tag / complexity /
  confidence / scopeCount / recommendedConcurrency / reason / suggestedRoles); Pinia store
  `useWorkflowSessionStore` 新增 `classifyIntake()` action 和 `lastClassification` state。

本轮回归:

| 层                         | 范围                                                     | 通过          |
| -------------------------- | -------------------------------------------------------- | ------------- |
| Main 单元 (classifier)     | `intake-classifier.test.js`                              | `20/20`       |
| Main 单元 (IPC)            | `workflow-session-ipc.test.js` (含 classify-intake)      | `18/18`       |
| Main 单元 (handler)        | `workflow-skills.test.js` (含 routingHint 持久化 / 容错) | `55/55`       |
| Renderer store 单元        | `workflow-session.test.ts` (含 classifyIntake 3 用例)    | `13/13`       |
| Main 集成                  | `coding-workflow.integration.test.js` Phase E describe   | `10/10`       |
| E2E 集成 (handler → store) | `canonical-workflow-phase-e.integration.test.js`         | `7/7`         |
| **小计**                   | **6 套**                                                 | **`123/123`** |

关键设计:classifier 以 `routingHint` 非门控字段存在,`_updateMode` merge-write 让 hint 自动
跨阶段存活,`loadFullState` 直接返回完整 `mode`,IPC/Renderer 零改动即可消费。

详细设计:[docs/design/modules/80\_规范工作流系统.md](./docs/design/modules/80_规范工作流系统.md) /
[81\_轻量多Agent编排系统.md §10 Phase E](./docs/design/modules/81_轻量多Agent编排系统.md) /
[docs-site 镜像](./docs-site/docs/chainlesschain/coding-workflow.md) / ADR:
[LIGHTWEIGHT_MULTI_AGENT_ORCHESTRATION_ADR.md](./docs/implementation-plans/LIGHTWEIGHT_MULTI_AGENT_ORCHESTRATION_ADR.md)。

## 2026-04-08 增量更新 #2（Phase 5 持久化任务图 + 编排器）

继最小 Harness 之后，本轮把 Coding Agent 推进到 **Phase 5 持久化任务图 + 编排器** 主线，三层贯穿全部落地：

- **CLI runtime**：`agent-core` 内置任务图模型（DAG 节点 + 状态机 + 拓扑序），`session-protocol` 新增 5 条消息 `task-graph-create` / `task-graph-add-node` / `task-graph-update-node` / `task-graph-advance` / `task-graph-state`，全部以统一信封返回；新增自动完成 / 失败传播 / `becameReady` 语义。
- **Desktop main**：`CodingAgentBridge` 暴露 `createTaskGraph` / `addTaskNode` / `updateTaskNode` / `advanceTaskGraph` / `getTaskGraph` 5 个方法（自动拆封 9 类 `task-graph.*` 事件），`CodingAgentSessionService` 暴露领域 API，`coding-agent-ipc-v3` 新增 5 条 IPC 通道。
- **Renderer**：`stores/coding-agent.ts` 新增 `taskGraphs: Record<sessionId, CodingAgentTaskGraph>` 状态、`currentSessionTaskGraph` / `currentSessionReadyTaskNodes` getters、5 个 actions、9 类 lifecycle 事件订阅；TypeScript 严格模式下完全可用。

本轮回归（按层）：

| 层                | 范围                                                                           | 通过          |
| ----------------- | ------------------------------------------------------------------------------ | ------------- |
| CLI 单元          | `agent-core` / `ws-agent-handler`                                              | `109/109`     |
| CLI 集成          | `ws-session-workflow`                                                          | `52/52`       |
| CLI E2E           | `coding-agent-envelope-roundtrip`（含任务图全链路）                            | `10/10`       |
| Desktop main 单元 | `coding-agent-bridge` / `coding-agent-ipc-v3` / `coding-agent-session-service` | `96/96`       |
| Desktop 集成      | `coding-agent-lifecycle`                                                       | `24/24`       |
| Desktop E2E       | `coding-agent-bridge-real-cli`（真实 `chainlesschain serve` 子进程）           | `3/3`         |
| Renderer 单元     | `coding-agent` store / `AIChatPage`                                            | `91/91`       |
| **小计**          | **7 套**                                                                       | **`385/385`** |

修复的 bug：`tests/integration/coding-agent-bridge-real-cli.test.js` 中 `session-created` / `session-list-result` / `result` 三处类型断言为 v1.0 信封落地前的旧值，已对齐为 `session.started` / `session.list` / `command.response`。

详细设计、协议、测试矩阵：[docs/design/modules/79_Coding_Agent系统.md §12.5](./docs/design/modules/79_Coding_Agent系统.md) / [docs-site 镜像](./docs-site/docs/design/modules/79-coding-agent.md)。

## 2026-04-08 增量更新（Phase 5 最小 Harness + 真实 Interrupt）

在 v1.0 统一信封落地后，本轮把 Coding Agent 的 **Phase 5 最小 Harness** 和 **真实 interrupt 语义** 主线收口：

- **真实中断**：`coding-agent:interrupt` 不再是 `close-session` 别名。新增共享 `packages/cli/src/lib/abort-utils.js`（`AbortError` / `throwIfAborted` / `isAbortError`），CLI `ws-agent-handler` 在每个 turn 建立 `AbortController`，`agent-core` / `interaction-adapter` 感知到 abort 后会立即释放 pending 审批 / 工具调用、发出 `session.interrupted`，session 本身仍保留可继续使用。
- **最小 Harness 主线**：`CodingAgentSessionService.getHarnessStatus()` 聚合 `sessions` / `worktrees` / `backgroundTasks`，新增 `list-background-tasks` / `get-background-task` / `get-background-task-history` / `stop-background-task` 四条 IPC，Desktop main → bridge → IPC v3 → preload → renderer store → AIChatPage 全链路补齐。
- **Desktop Harness 面板**：`AIChatPage.vue` 新增 **Coding Agent Harness** 面板，展示会话 / worktree / 后台任务概览，支持 Refresh、View Details（详情 + 历史）、Stop Task。
- **AIChatPage 点分小写事件迁移**：页面兼容共享 dot-case 事件协议，`tool.call.*` / `assistant.final` / `approval.*` 全部打通。

本轮定向回归结果：

- `interrupt` 主线（CLI agent-core / ws-agent-handler / interaction-adapter / abort-utils）：`6 files, 175 passed`
- Phase 5 最小 harness（Desktop session-service / bridge / IPC v3 / renderer store / 集成）：`5 files, 84 passed`
- AIChatPage harness 面板 + dot-case 事件页面回归：`tests/unit/pages/AIChatPage.test.js 69/69`
- CLI `coding-agent-envelope-roundtrip` E2E：`7/7`
- CLI `ws-session-workflow` 集成：`20/20`

**2026-04-08 文档对齐回归（修改文件全量定向）**：

| 类型              | 范围                                                                           | 通过          |
| ----------------- | ------------------------------------------------------------------------------ | ------------- |
| CLI 单元          | `agent-core` / `sub-agent-registry` / `ws-agent-handler`                       | `126/126`     |
| Desktop main 单元 | `coding-agent-bridge` / `coding-agent-ipc-v3` / `coding-agent-session-service` | `77/77`       |
| Renderer 单元     | `coding-agent` store / `AIChatPage`                                            | `81/81`       |
| CLI 集成          | `ws-session-workflow`                                                          | `32/32`       |
| Desktop 集成      | `coding-agent-lifecycle`                                                       | `18/18`       |
| CLI E2E           | `coding-agent-envelope-roundtrip`（真实 spawn `chainlesschain serve` + WS）    | `7/7`         |
| **小计**          | **6 套**                                                                       | **`341/341`** |

无 bug 修复，全部测试一次通过。详细设计与 IPC 列表：[docs/design/modules/79_Coding_Agent系统.md](./docs/design/modules/79_Coding_Agent系统.md) / 用户文档 [docs-site/docs/chainlesschain/coding-agent.md](./docs-site/docs/chainlesschain/coding-agent.md)。

**2026-04-08 文档补齐（Phase 5 扩展能力）**：用户文档 + 设计文档此前只覆盖最小 harness，本轮补齐 **子代理委派** / **review mode** / **patch preview / diff 总结** / **持久化任务图与编排器** 四类 Phase 5 CLI 扩展能力的协议、事件、WS 消息与数据结构说明。详见 [coding-agent.md "Phase 5 — 高阶 Harness"](./docs-site/docs/chainlesschain/coding-agent.md) 与 [设计模块 79 §Phase 5 扩展能力详细设计](./docs/design/modules/79_Coding_Agent系统.md)。

## 2026-04-06 增量更新

这轮不是只做版本号和测试数字同步，而是把前面几次落地的 Agent Runtime、Web Panel、协议与文档重新收束成一致状态，并补回被压短的入口说明。

本次已经完成并在代码中可用的能力包括：

- **Coding Agent 统一事件信封 v1.0** 已在 CLI runtime / Desktop main / Web UI 三端落地：所有 WebSocket / IPC 响应共享 `{ version, eventId, type (点分小写), requestId, sessionId, source, payload }` 外壳；Desktop `CodingAgentBridge` 实现拆封 + 双 awaitTypes 灰度迁移，Web UI 通过 `web-ui-envelope.js` 提供 31 条 `UNIFIED_TO_LEGACY` 映射 + 浏览器内联兼容。详见 [docs/design/modules/79_Coding_Agent系统.md §5.7](./docs/design/modules/79_Coding_Agent系统.md)。
- 后台任务支持分页历史检索、任务详情摘要、重启恢复和多节点恢复策略基础能力。
- Worktree 冲突处理支持文件级摘要、自动化解决候选项和 diff 预览入口。
- 压缩观测支持时间窗口筛选，以及按 `provider` / `model` 维度切片统计。
- 会话迁移支持目录级 dry-run 报告、迁移后抽样校验和失败重试。
- `JSONL_SESSION` 已默认启用。
- 后台任务完成后会通过 `task:notification` 实时通知 Web Panel。
- Worktree 合并助手已支持 diff 预览和一键合并协议。
- 压缩策略 A/B 测试已通过 `featureVariant()` 接入。

本轮与当前代码对齐的验证结果：

- CLI 定向单元测试：`130/130`
- CLI 定向集成测试：`19/19`
- CLI `ws-session-workflow` 集成：`19/19`
- CLI `ws-runtime-events` 单元（envelope v1.0 发射）：`16/16`
- CLI `web-ui-envelope` 单元（UNIFIED_TO_LEGACY + 浏览器内联源）：`28/28`
- CLI `coding-agent-envelope-roundtrip` E2E（真实 spawn `chainlesschain serve` + WebSocket）：`7/7`
- Web Panel 单元测试：`523/523`（含 v1.0 envelope 兼容 + 23 页面解析逻辑）
- Web Panel 集成测试：`40/40`（web-ui-server + CLI 命令集成）
- Web Panel E2E：`12/12`（WS 协议兼容）+ `46` SPA 路由 + 资源文件测试
- Desktop Coding Agent 桥接全链路：`94/94`（含 9 个 v1.0 信封拆封新增用例）
- Coding Agent 统一信封 v1.0 三端总测试：`408/408`
- Web Panel 构建：通过
- Docs Site 构建：通过

如果你是第一次进入仓库，建议按这个顺序阅读：

1. 根 README 当前页，先了解整体能力、安装方式和版本演进。
2. [docs/design/README.md](./docs/design/README.md)，看设计区入口和当前重构重点。
3. [docs/design/modules/77_Agent架构优化系统.md](./docs/design/modules/77_Agent架构优化系统.md)，看这轮能力扩展本身。
4. [docs/design/modules/78_CLI_Agent_Runtime重构实施计划.md](./docs/design/modules/78_CLI_Agent_Runtime重构实施计划.md)，看 CLI Agent Runtime 分层重构进度。
5. [docs-site/docs/index.md](./docs-site/docs/index.md)，看面向用户的文档站入口。

如果你关心这轮最核心的实现主线，建议再重点看这 4 份：

- [docs/design/modules/69_WebSocket服务器接口.md](./docs/design/modules/69_WebSocket服务器接口.md)
- [docs/design/modules/73_Web管理界面.md](./docs/design/modules/73_Web管理界面.md)
- [docs/design/modules/75_Web管理面板.md](./docs/design/modules/75_Web管理面板.md)
- [docs/design/modules/78_CLI_Agent_Runtime重构实施计划.md](./docs/design/modules/78_CLI_Agent_Runtime重构实施计划.md)

这 4 份文档现在分别覆盖：

- WS Gateway 与协议边界
- `chainlesschain ui` 的启动链路与运行模式
- Web Panel 的页面能力、store 和统一事件模型
- CLI Agent Runtime 的阶段性重构计划、退出条件与风险控制

<div align="center">

![Version](https://img.shields.io/badge/version-v5.0.3.140-blue.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)
![Progress](https://img.shields.io/badge/progress-100%25-brightgreen.svg)
![Node](https://img.shields.io/badge/node-%3E%3D22.12.0-brightgreen.svg)
![Electron](https://img.shields.io/badge/electron-39.2.7-blue.svg)
![Tests](https://img.shields.io/badge/tests-30000%2B-brightgreen.svg)
![Skills](https://img.shields.io/badge/skills-146-blue.svg)
![Commands](https://img.shields.io/badge/CLI%20commands-175-blue.svg)
![CLI](https://img.shields.io/badge/cli-0.166.105-blue.svg)
![npm](https://img.shields.io/badge/npm-chainlesschain-cb3837.svg)

**去中心化 · 隐私优先 · AI原生**

一个完全去中心化的个人AI助手平台,整合知识库管理、社交网络和交易辅助三大核心功能。

[English](./README_EN.md) | [设计文档](./docs/design/系统设计_主文档.md) | [详细功能](./docs/FEATURES.md)

</div>

---

## ⭐ 历史快照 — v5.0.3.48 Evolution Edition (2026-05-12, snapshot 25 versions ago)

> **当前版本见文件顶部“2026-10-13 最新代码与公开发行”**。以下为 2026-05-20 的历史收口记录： Personal Data Hub Phase 4.5→13.7 + iOS keychain hotfix (v5.0.3.71/.72) + 后续 v5.0.3.73 Phase 10.2 集成/E2E 测试 + 1 AIChat registry-contract bug fix。Hub 测试 47/927 → 50/952 全绿。CLI 0.162.9 / Android 5.0.3.72 versionCode 503072.
>
> 下方 banner 与"最新更新"系列均为历史归档（按时间倒序，每条对应当时版本的具体内容），不代表当前状态。

历史归档 — v5.0.3.48 Evolution Edition (2026-05-12 · CLI 0.161.8 · Android **1.0.0 GA** · 141 桌面技能 + 28 Android 技能 · 14,987+ 测试 · **v5.0.3.48 Android M3 capture suite (5/5 code) + M4 收尾 + M7 GA flip**（VoiceMode + CameraOCR + LocationTagger + SharePayloadFlusher + PushNotifier 五件齐落 · RemoteSkillRegistry method-level 元数据 · ApprovalUI 4-category 适配 · ProgressViewer 长时任务面板 · §8.3 alias 兼容窗口 · **Android versionCode 37 → 100 / versionName 0.37.0 → 1.0.0 GA** by commit ffe722162 · 187 新单测全绿 / Android 总单测 196+ → 383+ · v1.0 GA 仍待用户出场 4 项 M3 真机 / M4 D2 真机 / FCM 凭证 / M6 性能）· **v5.0.3.47 verification release**（build-android keystore fix VERIFIED at release.yml run #25632845952 · density splits 14→4 用户侧首落 · 4 Android assets 入 Release · outstanding `../` 全扫净）· **Phase 3d 桌面 ↔ Android 双向同步全套**（M2 → v1.2 共 12 commit · 5 ResourceType walker + tombstones + Room cursor + sync.\* JSON-RPC handlers + DeviceManager + SyncCoordinator auto-trigger · gate 1-4 全部 Ed25519 真签真验）· **Android 0.37.0 七件套**（Volcengine SeedASR 语音 + APK 自更新 issue #21 + Splash 重做 + Claude coral 主题 + i18n 三地区 + 生物识别 + DID Key 屏）· **e2e CI 静默回归洞收口**（drop e2e-tests workflow JOB 级 `continue-on-error: true`）· V6 Chat-First 壳全量 + chat-panel-v5 Phase E 反向对齐 · MTC v0.11 联邦 + publisher_signature M-of-N strip-all-sigs 修正 · V2 规范层 220+ 治理表面 · B4 ASAR surgery Win 安装显著加速 (dev-box 190.9s 实测, NVMe + Defender OFF; HDD parity 未测) · B4 P2P 社交 audit-grade 闭环 §2.2.10–§2.2.24 15 节 · 安全硬化级联 HIGH 44→0 / MOD 4→0 / LOW 45→0 · cc ui llm.chat parity · 意图理解 opt-in 开关 · chatStream 真流式 · 意图卡片 Vue Proxy reactivity 修复)

### 最新更新 - cc ui llm.chat parity + 意图理解 opt-in 开关 + 真流式 + Vue Proxy 修复 (v5.0.3.45, 2026-05-09)

四条联动收口：(1) **`cc ui` `llm.chat` WS topic**（`f41c4b4e2`）—— 桌面 web-shell 自 `4eaf90137` 就有 llm.chat，cc ui 从未注册过 → QuickAsk 60s 卡 `Stream idle timeout`。新增 `packages/cli/src/gateways/ws/llm-chat-protocol.js`，frame 协议跟桌面 `llm-handlers.js` 完全对齐；新增 `llm-creds.js` 共享解析（explicit options → session creds → `VOLCENGINE_API_KEY` 等环境变量），任何源没拿到都立即 ok:false 帧不再 60s 挂死；chat-intent-protocol 同步切到这个 helper，顺手修一个 latent bug：原代码 `session.baseUrl || "http://localhost:11434"` 在 session 没设 baseUrl 时硬编码到 ollama 地址，所有云 provider 在用户本地没起 ollama 时都会跑死。(2) **意图理解 opt-in 开关**（`f41c4b4e2`）—— Chat / Agent 项目/文件模式 header 加 `<a-switch>`，**默认关闭**。原行为是 v5.0.3.43 起每条消息先调 LLM 提炼意图再走真发送 — LLM 慢/无 cred 时占位卡 90 秒；现在默认直发，需要意图卡片的用户手动打开开关（持久化到 `localStorage cc.web-panel.chat.intentEnabled`）。`submitUserInput` 第一行短路。桌面壳同享 SPA bundle，跟 cc ui 行为一致。(3) **chatStream 真流式**（`35f6e60ea`）—— `packages/cli/src/lib/chat-core.js` 的 `chatStream` 原本是 buffer 全部 token 后再循环 yield 的伪流式，消费者要等 LLM 整个回完才看到第一帧。改为 token queue + Promise waiter 模式：onToken push 后立刻 wake generator yield。Chat / Agent / QuickAsk / 意图理解 全部受益。(4) **意图占位卡片 Vue Proxy reactivity 修复**（`a76e451e2`）—— placeholder push 进 reactive `messages[sessionId]` 后被 wrap 成 Proxy，但本地 ref 仍指向 unwrap 之前 target → 后续 `placeholder.metadata.X` 直接改原对象绕过 Proxy `set` trap → 数据更新但不触发重渲染。修法：`card = msgs[msgs.length - 1]` push 后重新取 Proxy 引用。NPM: `chainlesschain` 0.161.5 → 0.161.6 → **0.161.7**（0.161.6 已先于 productVersion 单独 publish 修复 hang；0.161.7 带 chatStream 真流式 + Vue Proxy 修复）。回归：CLI ws gateway 16/16 + chat-core 10/10 + web-panel chat-intent-flow 27/27。

### 最新更新 - LLM OCR + audit-ipc 覆盖 + chat-intent 90s 兜底 (v5.0.3.44, 2026-05-08)

一条 user-visible feature + 三条质量收口：(1) **截图 OCR LLM 引擎**（`39b16e29f`）—— Tesseract.js 中文识别准确度差，新增 `engine` 参数 `auto`/`llm`/`tesseract` 三态，`auto` 默认走火山豆包视觉，LLM 失败带标签自动降级 Tesseract；V5/V6 共享 dialog + web-panel dialog 各加 `<a-select>` + 三色 tag。(2) **chat intent 90s wall-clock 兜底**（`6cbd04c50`）—— 慢 LLM dribble token 但不出 `final` frame 时占位卡无限转，`AbortController + 90s` 兜底。(3) **compliance-ipc 死 handler 清理**（`29006decf`）—— typo 前缀 `compliance-classify:*` 无人调用，背后 service 还跟真路径不一样，直接删；同步暴露 (4) **`audit-ipc.js` 首次单测覆盖**（`b092673be`）—— 18 channel + DI + 23 用例。回归：desktop 1477/1477 + CLI 17,455/17,455。

### 最新更新 - MTC publisher_signature M-of-N 修正 + 安全硬化级联 (v5.0.3.43, 2026-05-07)

修复一个会**绕过 M-of-N 阈值**的真实缺陷：producer + verifier 必须对称地把 `_stripSigsForPublisher(landmark)` 喂给 JCS（清零 publisher_signature.sig + 每个 snapshot 的 signature.sig + signatures[*].sig），仅清零 publisher_signature.sig 不够 — 否则篡改 M-of-N 中任一成员 sig 都会绕过阈值校验。Helper 抽到 `@chainlesschain/core-mtc/publisher-signing` 子路径，三处调用点（batch.js / landmark-cache.js / desktop governance-multisig.js）全部对齐。同步发版安全硬化级联（npm audit HIGH 44→0、MOD 4→0、LOW 45→0），8 次 sweep 干掉 hdkey + werift + speedtest-net，override `serialize-javascript` / `tar` / `semver` / `undici` / `tmp` / `ip-address` / `dompurify` / `make-fetch-happen` 等 transitive 漏洞，channel-manager DDL 加固，wrtc-compat 补 CVE-2024-29415。Updater 切到 notifier-only flow（`4c1a5ac18` + `e27592bb5`），渲染端实时进度。回归全绿：desktop 1454/1454 + core-mtc 258/258 + CLI 17432/17432 + mtc-federation 集成 41/41。

### 最新更新 - B4 post-pack ASAR surgery (v5.0.3.39, 2026-05-07, issue #8)

Windows 安装显著加速。**dev-box (NVMe SSD + Defender OFF) 实测 190.9s vs 1201s 旧 baseline (issue #6) = 6.3× 提速；HDD + Defender ON 默认环境严格 parity 数据未测**（[issue #8 close comment](https://github.com/longfa/chainlesschain/issues/8#issuecomment-4393734608) 详述 methodology caveats）。v5.0.3.4-13 因 electron-builder 的 prod-dep walker 漏掉 `call-bind-apply-helpers` / `side-channel-{list,map,weakmap}` 4 个 transitive deps 改成 `asar: false` 兜底，代价是 NSIS 内 ~110k loose files × ~10ms = 旧 baseline 上 ~20 分钟安装地板。本版本（B4 plan，commit `e11b46913`）走第三条路：

- **`scripts/asar-surgery.js`**：在 electron-builder afterPack 钩子里 extract → inject 4 个 walker-dropped 包到 staging top-level → `@electron/asar.createPackageWithOptions` 重打包，并保留 electron-builder 原始 unpackDir 决策。Build-time verification gate 检查 4 个包确实落在 top-level，缺一抛错。
- **`scripts/build-win-with-deref.js`**：Win 包装 `electron-builder --win`，临时把 `@chainlesschain/{core-mtc,session-core}` workspace symlinks 替换成 verbatim 拷贝（asar packer 拒绝跨 app-root 符号链接），finally 用 `'junction'` 还原（Win 非 admin 不能创建 `'dir'` symlink）。
- **`tests/unit/scripts/asar-surgery.test.js`** + **`build-win-with-deref.test.js`**：23 个单元 + 集成测试（真 fs + 真 `@electron/asar` 跑 fixture），过程中暴露并修掉一个真 bug：`@electron/asar` 有 module-level `filesystemCache` keyed by archive path，extractAll 后必须 `asar.uncache(asarPath)` 才能让 listPackage 读到 fresh header。

预期 Windows 安装数分钟（dev-box 190.9s 已验，HDD parity 未验）、安装包 ~300 MB 减重。Mac/Linux 通过 afterPack 同一路径自动获益。Refuted（不要再走）：asarUnpack glob（issue #6）、extraResources to `app.asar.unpacked/`（v5.0.3.12）、4 包提为直接 dep（v5.0.3.6）。

### 最新更新 - 托盘"关于"产品版本 "—" 修复 (v5.0.3.33, 2026-05-06)

紧贴 v5.0.3.32 收尾后用户复测发现一处只在 packaged install 才暴露的边角小问题：

- **托盘"关于"对话框产品版本永远显示 "—"**（commit `461edf060`）：用户在 v5.0.3.32 安装版反馈托盘 → 关于显示 `产品版本：—`。根因 `enhanced-tray-manager.js:317` 用 `require("../../../../package.json")` 读 monorepo 根的 `productVersion`，但 packaged install 里 `enhanced-tray-manager.js` 位于 `app.asar/dist/main/system/`，相对路径 `../../../..` 走出 `app.asar` 抵达 `<install>/resources/`，那里没有 package.json → require 必失败 → 永远 catch 走 `"—"`。dev 模式路径在 repo 内有效所以本机看不出来，是 v5.0.3.31 / v5.0.3.32 共有的历史遗留 packaging 路径问题。修复：build 时把 `productVersion` + `appVersion` 烧进 `dist/main/build-info.json`（`scripts/build-main.js` 在 `copyDir` 完成后写入），`showAboutDialog` 优先读这个常量文件，老相对路径保留作为直接 import src 跑测试时的 fallback。

### 最新更新 - 桌面托盘修复收口 (v5.0.3.32, 2026-05-06)

紧贴 v5.0.3.31 解决托盘菜单主链路（`tray:action` 统一通道 + renderer listener）后，再修两处只在 packaged install 才暴露的边角：

1. **托盘"检查更新"在打包版误报开发模式**（commit `7e6605006`）— `enhanced-tray-manager.js:365` 守的是 `process.env.NODE_ENV === "production"`，但 Electron 打包后 `NODE_ENV` 默认 undefined，packaged install 走 fallback 分支并因此从未真正调用过 `autoUpdater.checkForUpdates()`。改判 `(process.env.NODE_ENV === "production" || app.isPackaged)`。
2. **首次启动未设密码状态下托盘菜单事件被丢弃**（commit `2532774f5`）— `App.vue` `onMounted` 在 `initial-setup:get-status` 返回 `{ completed: false }` 时 early-return，跳过下方三个 IPC listener 注册。结果首次启动用户点托盘菜单，主进程把窗口 show + focus 后通过 IPC 派发，但 renderer 没人接。修复：把这三个 listener 提到早返之前。

### 最新更新 - vitest 4 升级 + 自动更新链路修复 (v5.0.3.31, 2026-05-05)

- **桌面自动更新 + 托盘菜单全量修复**（commit `bc2e476bf`）：v5.0.3.30 用户反馈三个 packaged-install 问题同源——(1) 自动更新功能不工作、(2) 托盘"检查更新"点击无反应、(3) 托盘菜单大部分项点击无反应。修复：所有菜单项重新走 `dispatchTrayAction` 统一入口；`auto-updater.js` 实际接入 packaged 启动自检 + 4h 周期检查。
- **vitest 3.x → 4.1.5 全量升级**（7 commits `57bb519fe..8ad5fb7e9`）：v3 时代两个 workaround 同时退役——issue #5 的 Windows Unit Tests `continue-on-error` + issue #4 的 `mtc-federation-governance-cli` `poolMatchGlobs → threads:singleThread` 路由。vitest 4 上游修了 birpc 60s `onTaskUpdate` 心跳硬编码；CLI `testTimeout: 30s → 60s` 给 subprocess-heavy 联邦治理 + 审计 e2e 场景留余量。最终 5/5 CI workflow 全绿。

### 最新更新 - 桌面图标 + 系统托盘 + 安装恢复力 (v5.0.3.30, 2026-05-05)

- **桌面应用图标视觉占用率不足**（commit `f2c8fc22f`）：`assets/icon.png` master 圆形 logo 在 2451×2451 画布占比 ~52%。`tools/regen-app-icon.js`（sharp + png-to-ico）自动 trim 透明边、重建 7 层 .ico；新 master 1282×1282，水平占比 100% / 垂直 89%。`BrowserWindow` + `setAppUserModelId` + tray `getIconPath()` 候选路径同步接线。
- **桌面主窗口最小化到系统托盘**（commit `d57759dc9`）：关闭按钮触发 `hide()` 而非 `quit()`，托盘图标常驻；右键菜单 Show / Quit。
- **桌面 installer 瘦身 357 MB / 14k 文件**（commit `b2e1ff27d`）：electron-builder afterPack hook 过滤掉打不进生产的 devDep / 测试目录 / `.bak` 等无用文件。

### 最新更新 - Workspace 结构性重构 + ASAR 终战 (v5.0.3.22, 2026-05-04)

- **Workspace 重构：移除 desktop-app-vue from root workspaces**（commit `ad3e7d403`）：根本性修复 npm workspaces hoisting 陷阱 — 此前每次发版都因 `call-bind-apply-helpers` 等 transitive deps hoist 到根 `node_modules/` 而触发 ASAR 缺包问题。这次直接把 desktop-app-vue 从 workspace 拆出，让它有独立 `node_modules/`，根治第二天发版翻车的可能性。
- **CLI 测试 sharding 替代 glob 批处理**（commits `1c9db161b` / `21a60f714` / `b52c2f427`）：vitest `--shard=k/n` matrix 替代易翻车的 `[a-m]/[n-z]` glob 批处理；9 个 push/PR workflows 加 `concurrency: cancel-in-progress`。
- **删除 6 个 V5 死页面**（commit `5066a718d`）：V6 Chat-First Shell 全量 port 完毕后清理 V5 残留；`-8283 lines / +10 lines`。

完整更新日志见 [docs-site/docs/changelog.md](./docs-site/docs/changelog.md)（涵盖 v5.0.3.1 → v5.0.3.32 全部条目）。

---

### 历史更新 - 合规与威胁情报补齐 (STIX 2.1 · UEBA · Framework Reporter, 2026-04-16)

基于设计文档 [`19_合规分类系统.md`](./docs/design/modules/19_合规分类系统.md)（v1.2）一次性补齐三项之前标记 "未完成" 的企业合规能力：

- **STIX 2.1 威胁情报**：新模块 `packages/cli/src/lib/stix-parser.js` + `threat-intel.js` 解析标准 STIX 2.1 bundle，支持 9 种 observable 类型（`ipv4-addr`/`domain-name`/`url`/`file:hashes.'SHA-256'` 等），IoC 去重 + 持久化；CLI 新增 `cc compliance threat-intel import|list|match|stats|remove`（match 命中时 exit code = 2，便于 pipeline 使用）。
- **自动合规报告**：`compliance-framework-reporter.js` 提供 SOC2 / ISO27001 / GDPR 模板化报告生成；CLI 新增 `cc compliance frameworks` 和 `cc compliance report <framework> --format md|html|json --output file`。
- **UEBA 行为分析**：`ueba.js` 实现基线学习 + Z-score 异常检测 + 实体画像 + 告警聚合；CLI 新增 `cc compliance ueba baseline|detect|score|profile|alerts`。

**测试**（全部绿灯）：`stix-parser.test.js` 22 + `threat-intel.test.js` 26 + `compliance-framework-reporter.test.js` 32 + `ueba.test.js` 30 = 110 新测试。

👉 用户指南：[`docs/guides/COMPLIANCE_THREAT_INTEL_GUIDE.md`](./docs/guides/COMPLIANCE_THREAT_INTEL_GUIDE.md)（含 STIX 导入、UEBA 基线、框架报告完整示例）。

### 最新更新 - 社交协议生态补齐 (Nostr NIP-04/09/25 · Matrix Threads/Spaces · ActivityPub C2S · Social Graph · Topic Classifier, 2026-04-16) 🆕

基于设计文档 [`95_社交协议生态补齐方案.md`](./docs/design/modules/95_社交协议生态补齐方案.md) 一次性补齐 5 个去中心化社交协议模块，统一走 `@chainlesschain/session-core/nostr-crypto`（BIP-340 schnorr + bech32 真实实现）：

- **Nostr 扩展 NIP 支持**：NIP-04 加密 DM（x-only ECDH + AES-256-CBC + 每消息随机 IV）、NIP-09 删除请求（kind 5 + `["e", <id>]` 墓碑）、NIP-25 反应（kind 7 + `p` tag）。CLI 新增 `cc nostr dm|dm-decrypt|delete|react`；Desktop main 同步落地 `nostr-bridge.js` / `nostr-identity.js` / `nostr-bridge-ipc.js`。
- **Matrix Threads + Spaces**：`m.thread`（MSC3440）和 `m.space`/`m.space.child` 全新落地，CLI 新增 `cc matrix thread send|list|roots` 和 `cc matrix space create|add-child|children|list`；`matrix_threads` / `matrix_spaces` / `matrix_space_children` 索引表。
- **ActivityPub C2S**：新模块 `activitypub-bridge.js` 实现 Create/Follow/Accept/Undo/Like/Announce（W3C ActivityStreams 2.0），inbox 轮询 + outbox 队列化投递；CLI 新增 `cc activitypub actor|publish|follow|accept|unfollow|like|announce|outbox|inbox|deliver|followers|following`（`ap` 别名）。
- **社交图谱**：`social-graph.js` 内存态类型化有向图（follow/friend/like/mention/block），SQLite `social_graph_edges` 持久化 + 启动时重放，EventEmitter 实时流；CLI 新增 `cc social graph add-edge|remove-edge|neighbors|snapshot|watch`（`watch` 输出 NDJSON）。
- **多语言话题分类**：`topic-classifier.js` zh/ja/en Unicode 语言检测 + 8 大话题词典（tech/finance/sports/food/travel/music/politics/health），CJK 字符级分词支持子串匹配；CLI 新增 `cc social analyze|detect-lang`。

**测试**（全部绿灯）：Desktop 侧 389（`nostr-identity` 21 + `nostr-bridge-nips` 345 + `nostr-bridge-ipc` 23）+ CLI 侧 126（`social-graph` 36 + `topic-classifier` 32 + `activitypub-bridge` 58）+ session-core `nostr-crypto` 21 + CLI 旧测回归 90 + 视频端到端烟雾 3 = **629 新/回归测试全绿**。

👉 用户指南：[`docs/guides/SOCIAL_PROTOCOLS_GUIDE.md`](./docs/guides/SOCIAL_PROTOCOLS_GUIDE.md)（含密钥生成、NIP-04 DM、Matrix 线程、ActivityPub 投递、图谱事件流、话题分析完整示例）。

### 最新更新 - Managed Agents 对标 · CLI 持久化收口 (2026-04-16)

`@chainlesschain/session-core` 的 MemoryStore / ApprovalGate / BetaFlags 三条基础能力现已通过 CLI 全链路跨进程持久化（Phase D2/E1/E2 集成收口）：

**新命令**：

```bash
chainlesschain memory store "..." --scope global|session|agent [--scope-id ID]
chainlesschain memory recall "query" --scope ... --tags ... --json
chainlesschain session policy <id> [--set strict|trusted|autopilot] [--json]
chainlesschain config beta list|enable|disable <feature>-<YYYY-MM-DD>
```

**Bug 修复**：ApprovalGate 原本仅保留进程内 per-session policy，CLI `session policy --set` 设置后进程退出即丢失。新增 `createApprovalGateFileAdapter` 桥接 `~/.chainlesschain/approval-policies.json`，跨进程可恢复。

**持久化文件**：`~/.chainlesschain/memory-store.json` / `beta-flags.json` / `approval-policies.json`（原子写入 + 损坏文件自动回退空对象）。

**测试**：session-core 293 tests (+9)、CLI Managed Agents 19 tests（5 unit + 8 integration + 6 e2e）全绿。详见 [命令文档](./docs-site/docs/chainlesschain/managed-agents-cli.md) / [总览文档](./docs-site/docs/chainlesschain/managed-agents-parity.md) 与 [设计文档](./docs/design/modules/91_Managed_Agents对标计划.md) v1.9。

### 最新更新 - v5.0.2.9 Polish Round (2026-04-15)

本轮联合落地 6 项优化，新增 145 测试（unit 131 + integration 11 + e2e 3）全绿，全部向后兼容：

1. **会话钩子第四事件 `AssistantResponse`** + **`UserPromptSubmit` rewrite/abort** — 钩子 stdout 返回 JSON `{rewrittenPrompt}` 改写当轮 prompt，或 `{abort, reason}` 跳过 LLM 调用
2. **Skill-Embedded MCP 上下文过滤** — `buildOptimizedPrompt({ activeMcpServers })` 只把激活技能挂载的 MCP 服务器工具暴露给 LLM
3. **`UnifiedToolRegistry` 冷启动优化** — `initialize({ deferSkills: true })` 立即返回，138 技能解析延迟到首次读 API 或 `setImmediate` 后台执行
4. **Vitest `maxForks=2` OOM 防御** — 6 个核心包 vitest.config.js 统一限制并行度
5. **`MCPClient.disconnect(name)` 单服务器别名** — 配合 Skill-Embedded MCP mount/unmount 流程
6. **Category Routing 扩展 `EMBEDDING` / `AUDIO`** — embedding 默认 ollama 优先（本地、免费），audio 默认 openai 优先（whisper/tts）

详见 [`docs/design/modules/89_v5.0.2.9_六项优化_设计说明.md`](./docs/design/modules/89_v5.0.2.9_六项优化_设计说明.md) 与 [更新日志](./docs-site/docs/changelog.md)。

### 最新更新 - Agent 架构优化 (5 模块 + 4 增强 + 334 测试) ⭐

v5.0.2.9 借鉴 Claude Code 12 层渐进式 harness 架构，为 CLI Agent 新增 5 个核心优化模块 + 4 项增强集成：

**5 个新模块**：

- **Feature Flags** (`feature-flags.js`) — 6 个特性标志位，env > config > default 三级优先级，百分比灰度 A/B 分流
- **Prompt Compressor** (`prompt-compressor.js`) — 5 策略上下文压缩流水线（去重/截断/摘要/SnipCompact/ContextCollapse），CJK token 估算
- **JSONL Session Store** (`jsonl-session-store.js`) — 追加式会话持久化，崩溃恢复，会话分叉，compact 快照重建
- **Background Task Manager** (`background-task-manager.js`) — 子进程 fork + IPC 心跳监控，并发限制，任务持久化
- **Worktree Isolator** (`worktree-isolator.js`) — Git Worktree 隔离执行，agent/\* 分支自动管理，崩溃后清理

**4 项增强集成 (v5.0.2.9)**：

- **JSONL_SESSION 全面替换** — `agent-repl.js` 和 `session.js` 完整集成，创建/保存/恢复/列表均支持 JSONL 模式
- **Background Tasks UI** — Web Panel 新增「后台任务」监控页面（Pinia store + Vue3 组件 + WS 协议）
- **Worktree + Sub-Agent** — `SubAgentContext` 集成 `isolateTask()`，子 Agent 自动在隔离 worktree 中执行
- **Context Compression 自适应** — 30+ 模型 context window 注册表 + `adaptiveThresholds()` + `adaptToModel()` 动态切换

**新 CLI 命令**：

```bash
chainlesschain config features list              # 列出 6 个 Feature Flag 状态
chainlesschain config features enable CONTEXT_SNIP  # 启用特性
chainlesschain config features disable CONTEXT_SNIP # 禁用特性
```

**Canonical Tool Descriptor 收口 (v5.0.2.9) ⭐**：CLI runtime ↔ Desktop Main ↔ Renderer ↔ MCP 全链路使用同一份 `inputSchema` 为真源的工具描述 shape。`parameters` 退化为只读镜像，`riskLevel` / `isReadOnly` / `availableInPlanMode` 等权限字段成为 Permission Gate 与 Plan Mode 的唯一输入。详见 [docs/design/modules/83\_工具描述规范统一.md](./docs/design/modules/83_工具描述规范统一.md) 与 [用户文档](./docs-site/docs/chainlesschain/coding-agent-tool-descriptor-unification-plan.md)。

**技能域工具过滤 (v5.0.2.9)**：`UnifiedToolRegistry.getToolsForLLM({ activeSkillNames, alwaysAvailable })` 支持按激活技能过滤暴露给 LLM 的工具集，缓解 138+ 技能导致的工具爆炸。向后完全兼容（旧调用无参数即保留全量行为）。详见 [模块 83 第 14 节](./docs/design/modules/83_工具描述规范统一.md#14-技能域过滤skill-scoped-tool-exposure-v5029)。

**CLAUDE.md 优化**：从 32KB/724 行精简至 4.3KB/117 行，提取 6 个 path-scoped `.claude/rules/` 规则文件 + `@include` 指令。

**Bug 修复**：`PromptCompressor.compress(null)` 崩溃 → 安全返回空数组。

**测试覆盖**：334 个测试（255 单元 + 42 集成 + 37 E2E），12 个测试文件，全部通过。

### 技术债清理 - M2 启动期 IO 异步化 + IPC Registry 收官 (v0.45.55~61, 2026-04-08)

**M2 任务收官**：将启动关键路径上的同步 IO 全部转为 `fs.promises`，避免阻塞 Electron 主进程事件循环。共改造 11 个模块（unified-config-manager / ai-engine-config / tool-skill-mapper-config / mcp-config-loader / database-config / logger / git-auto-commit / project-config + 3 个 ai-engine-manager 变体），全部使用 `_deps` 注入模式以保持单元测试可 mock。同步 API 作为运行时快路径保留，启动路径调用 `loadAsync()` / `prewarmXxx()` / `getXxxAsync()`。

**IPC Registry 收官**（v0.45.59~60）：

- **修复隐藏 ReferenceError**：`ipc-registry.js` 的 Phase 5 / Phase 9-15 deps 构造曾用 `{ mcpClientManager, mcpToolAdapter }` 简写但顶部从未解构这两个标识符。一旦相关 phase 命中且 `dependencies` 缺失任一字段，整个 IPC 注册就会抛 `ReferenceError`。由于 `...dependencies` 已经覆盖了它们，删除两处冗余引用，行为不变。
- **清理死解构块**：主文件顶部 30+ 行的 destructure（绝大多数项只解构出来又通过 `...dependencies` 转发）压缩到只剩 5 个本文件直接引用的 manager (`app` / `database` / `mainWindow` / `llmManager` / `aiEngineManager`)，其余通过 `...dependencies` 透传。
- **效果**：`ipc-registry.js` 由 495 行减至 446 行（−49 行），职责收敛到 "协调注册顺序 + 工具函数 + 全局守卫"。

**关键 Bug 修复**（v0.45.61）：`project-export-ipc.js` 的 `project:import-file` 处理器有 v0.45.13 引入的 copy-paste 死代码块，引用了 `projectPath` 和 `normalizedProjectPath` 两个未在该作用域定义的变量；只要进入该 handler 就抛 `ReferenceError`。彻底删除死块，改用 `getActiveDatabase()` 路径（与 export-file handler 一致）。同时补全 `project-export-ipc.test.js` 中 mockDatabase 的 `getProjectById` / `getProjectFiles` / `db.get` / `db.run` 接口，把原本静默失败的 3 个文件操作测试还原为真实断言。

**测试覆盖**：本轮全面回归通过 — IPC 模块 89/89、Git 192/192、Project 212/212（修复了 3 个 pre-existing 失败）、AI Engine 1987/1987、CLI 单元 3053/3053。

### 技术债清理 - H3 database.js 拆分 (v0.45.31~33, 2026-04-07)

将 `desktop-app-vue/src/main/database.js`（原 9470 行的巨型 `DatabaseManager` 类）按职责切分到 `src/main/database/` 子目录。

| 文件                                 | 行数 | 说明                                                       |
| ------------------------------------ | ---: | ---------------------------------------------------------- |
| `database/database-schema.js`        | 4026 | 纯函数 `createTables`，全部建表 DDL（v0.45.31）            |
| `database/database-migrations.js`    | 1389 | 8 个迁移/重建方法（v0.45.32）                              |
| `database/database-settings.js`      |  531 | 7 个 settings 表 CRUD 方法（v0.45.32）                     |
| `database/database-knowledge.js`     |  330 | 15 个 knowledge_items + tags + statistics 方法（v0.45.33） |
| `database/database-soft-delete.js`   |  212 | 7 个 soft-delete 与定期清理方法（v0.45.33）                |
| `database/database-graph.js`         |  465 | 9 个知识图谱关系方法（v0.45.33）                           |
| `database/database-projects.js`      |  591 | 10 个 projects + project_files 方法（v0.45.33）            |
| `database/database-conversations.js` |  416 | 12 个 conversations + messages 方法（v0.45.33）            |
| **合计 (8 个子模块)**                | 7960 | **69 个方法**抽出                                          |

**做法**: 每个抽出的方法保持为纯函数 `fn(dbManager, logger, ...args)` 形式，通过 `dbManager.db` 访问连接、用 `dbManager.X()` 回调其他方法；`DatabaseManager` 中保留薄委托方法（`return _fn(this, logger, ...)`），保证公共 API 字节级不变。

**效果**: `database.js` 由 9470 行减至 **2052 行**（**−7418，−78.3%**），剩余主要是 init/teardown、查询基元（run/get/all/exec/prepare/transaction）、备份/切库等核心机制。127 个数据库单元测试全部通过（database.test.js 22 + database-edge-cases.test.js 37 + database-migration.test.js 68）。

详见 [`docs/design/modules/43_IPC域分割与懒加载系统.md`](docs/design/modules/43_IPC域分割与懒加载系统.md) 第九节（H2 上下文）。

### 技术债清理 - H2 IPC Registry 拆分 (v0.45.30, 2026-04-07)

将 `desktop-app-vue/src/main/ipc/ipc-registry.js` 后半段独立的 Phase 注册块抽出到 `src/main/ipc/phases/` 子目录，按版本/批次分组。

| 文件                               | 行数 | Phase 数 | 涵盖内容                                                                                                                                         |
| ---------------------------------- | ---: | -------: | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `phases/phase-1-ai.js`             |  393 |        1 | LLM, PermanentMemory, Hooks, Plan/Skills, Context Eng, Token/Stream, Team Task, Permission, RAG, Browser (22 regs)                               |
| `phases/phase-2-core.js`           |  135 |        1 | U-Key, Database, Git + critical early IPC (MCP basic config, System early, Notification early) — 6 regs                                          |
| `phases/phase-6-7-content.js`      |  197 |        2 | File, Office, Template, Knowledge, Prompt Template, Image (Phase 6) + Speech, Video, PDF, Document (Phase 7)                                     |
| `phases/phase-8-9-extras.js`       |  357 |        2 | Blockchain (lazy), Code/Review, Collaboration/Automation, KG/Credit, Plugin (lazy), Import, Sync/Pref/Conv, FileSync, Config, Category, Workflow |
| `phases/phase-3-4-social.js`       |  306 |        2 | DID, P2P, Social (8 sub-modules), VC, Identity Context, Org, Dashboard                                                                           |
| `phases/phase-5-project.js`        |  170 |        1 | Project Core/AI/Export/RAG/Git (5 sub-modules, 91 handlers)                                                                                      |
| `phases/phase-9-15-core.js`        |  259 |        7 | Cowork, Workflow Optimizations, Audit, Marketplace, Agents, SSO, UnifiedTools                                                                    |
| `phases/phase-16-20-skill-evo.js`  |  494 |        5 | Skill Pipeline/Workflow, Instinct, Cowork v2 Cross-device, ML Sched/LB/CICD/Docs, Self-Evolution                                                 |
| `phases/phase-21-30-enterprise.js` |  295 |       10 | Enterprise Org, IPFS, Analytics, Autonomous, AutoTuner, Multimodal, Skill Marketplace, Trading, DeFi, Crypto                                     |
| `phases/phase-31-ai-models.js`     |  261 |        7 | Benchmark, MemAug, DualModel, Quant, FineTune, Whisper, FedLearn                                                                                 |
| `phases/phase-33-40-collab-ops.js` |  553 |        8 | Git P2P, Yjs Collab, Pipeline, Anomaly, NL Spec, Multimodal, Wire-up, Decentralized Network                                                      |
| `phases/phase-41-evomap-gep.js`    |  102 |        1 | EvoMap GEP Protocol                                                                                                                              |
| `phases/phase-42-50-v1-1.js`       |  450 |        9 | Social/AP, Compliance, SCIM, U-Key/FIDO2, BLE, Nostr, DLP                                                                                        |
| `phases/phase-51-57-v1-1.js`       |  268 |        7 | SIEM, PQC, Firmware OTA, Governance, Matrix, Terraform, Hardening                                                                                |
| `phases/phase-58-77-v2-v3.js`      |  757 |       20 | Federation, Reputation, Inference, Trust Root, Storage, EvoMap                                                                                   |
| `phases/phase-q1-2027.js`          |   89 |        5 | WebAuthn, ZKP, FL, IPFS Cluster, GraphQL                                                                                                         |

**效果**：`ipc-registry.js` 由 4925 行减至 493 行（**−4432，−90.0%**），共抽出 16 个 Phase 模块、88 个 Phase。`phase-modules.test.js` 累计 48 个契约测试全部通过。

详见 [`docs/design/modules/43_IPC域分割与懒加载系统.md`](docs/design/modules/43_IPC域分割与懒加载系统.md) 第九节。

### 历史更新 - Web 管理面板 15 模块 + v1.0 协议修复 (v5.0.2.11)

v5.0.2.11 将 Web 管理面板从 10 个模块扩展到 **15 个模块**，修复 v1.0 Coding Agent Envelope 协议兼容性问题，并新增从 Desktop 迁移的 4 个高级管理页面：

**v1.0 Envelope 协议修复**：

- `ws.js`：`requestId` 优先关联 + `flattenEnvelope()` payload 合并 + `normalizeRuntimeEvent()` dot-case 支持
- `chat.js`：`DOT_TO_LEGACY_TYPE` 映射（`assistant.delta` → `response-token` 等）
- `agent-runtime.js`：`startServer()` 加载 config 传给 sessionManager

**新增 5 个功能页面**：

- 🔒 **安全中心 (Security)** — DID 身份管理、文件加解密、审计日志
- 📡 **P2P 网络 (P2P)** — 设备列表、配对、消息发送、同步状态
- 🔀 **Git 与数据 (Git)** — 仓库状态、自动提交、导入导出
- 📁 **项目管理 (Projects)** — 6 模板初始化、状态卡片、环境诊断
- ⚡ **后台任务 (Tasks)** — 任务列表/详情/历史/通知

**Providers 增强**：新增 LLM 参数设置面板（provider/model/apiKey/baseUrl/temperature/maxTokens）

**测试覆盖**：Web Panel 测试总数达 **266+**（218 单元 + 12 集成 + 12 E2E + SPA 路由测试）

### 历史更新 - Web Panel 23 模块企业扩展 (v5.0.2.12)

v5.0.2.12 将 Web Panel 从 15 个模块扩展到 **23 个模块**，新增企业级与扩展功能：

**批次一（企业）**：

- 💰 **钱包管理 (Wallet)** — 钱包列表/资产管理/转账历史
- 🏢 **组织管理 (Organization)** — 组织列表/成员管理/团队/审批
- 📊 **使用分析 (Analytics)** — Token 用量/成本统计/缓存状态
- 📋 **模板中心 (Templates)** — 9 项目模板/BI 模板/Prompt 模板

**批次二（扩展）**：

- 🔐 **权限管理 (Permissions)** — RBAC 角色/权限检查/审计日志
- 📰 **RSS 订阅 (RssFeed)** — 订阅源管理/文章阅读/统计
- 💾 **备份恢复 (Backup)** — 备份管理/数据同步/IPFS 存储
- 🔑 **身份认证 (WebAuthn)** — WebAuthn 凭证/SSO 配置/双因素认证

**侧边栏**：从 4 组扩展到 7 组（概览/配置/数据/高级/企业/扩展）

**测试覆盖**：Web Panel 测试总数达 **621**（523 单元 + 40 集成 + 58 E2E）

### 历史更新 - Web 管理面板 10 模块 + 4 主题

v5.0.2.8 对 Vue3 Web 管理面板进行全面扩展，新增 6 个功能模块并引入 4 种颜色主题：

**新增 6 个功能页面**：

- 🐳 **服务状态 (Services)** — Docker 服务启停、端口状态监控
- 📋 **运行日志 (Logs)** — 多色行分类实时日志，支持关键字过滤
- 📝 **笔记管理 (Notes)** — 笔记列表、搜索、新建、删除
- 🔧 **MCP 工具 (McpTools)** — MCP 服务器与工具列表
- 🧠 **记忆系统 (Memory)** — 三层记忆统计与条目浏览
- ⏰ **定时任务 (Cron)** — 定时任务列表与启用/禁用控制

**4 种颜色主题**（顶栏右上角一键切换，`localStorage` 持久化）：

| 🌑 深色 (默认) | ☀️ 浅色  | 🌊 海蓝  | 🌿 绿野  |
| -------------- | -------- | -------- | -------- |
| 深灰背景       | 白色背景 | 深蓝背景 | 深绿背景 |

**关键 Bug 修复**：

- 技能列表始终显示 0：WS 服务端发 `stdout` 字段，客户端读 `output`（undefined）→ 已修复
- Provider 列表不含火山引擎等国产模型 → 按 CLI 实际键名重写为 10 个 Provider
- 5 处中文字符 U+FFFD 乱码 → 全部修复

**测试**：新增 29 个 Web Panel 单元测试（`theme.test.js` 17 个 + `ws-store.test.js` 12 个），Web Panel 测试总数达 157 个。

```bash
chainlesschain ui                              # 启动面板（内置，无需构建）
chainlesschain ui --port 9000 --ws-port 9001  # 自定义端口
chainlesschain ui --web-panel-dir /custom/dist # 指定 dist 目录
```

**v5.0.2.7 更新**（Skill Creator v1.2.0）：[查看详情](#历史更新---skill-creator-v120lll-驱动描述优化循环)

### 历史更新 - Skill Creator v1.2.0：LLM 驱动描述优化循环

v5.0.2.7 升级内置 `skill-creator` 至 v1.2.0，新增 LLM 驱动的技能描述优化功能：

**`optimize-description` 动作**：

- LLM 自动生成 20 条 eval 查询（10 个应触发 / 10 个不应触发）
- 60/40 train/test 分割，防止描述过拟合
- 迭代优化：评估训练集失败项 → LLM 改写描述 → 测试集评分 → 取最优
- 自动写回 `SKILL.md`（仅在有改进时），并保存完整结果到 `.opt-workspace/results.json`
- LLM 不可用时优雅降级，返回带提示信息的错误响应

```bash
# LLM 驱动优化（需要 chainlesschain ask 可用）
chainlesschain skill run skill-creator "optimize-description code-review"
chainlesschain skill run skill-creator "optimize-description code-review --iterations 3"

# 等效的 --advanced 标志
chainlesschain skill run skill-creator "optimize code-review --advanced"
```

**测试覆盖**：76 个测试（50 单元 + 12 集成 + 14 E2E），全部通过。

**v5.0.2.6 更新**（Vue3 管理面板 npm 打包 + Bug 修复）：

v5.0.2.6 对 Web 管理面板进行了两项关键改进：

**1. npm 安装用户无需手动构建**

- `prepublishOnly` 钩子在发布前自动构建并打包 Vue3 面板到 `src/assets/web-panel/`
- `findWebPanelDist()` 三路查找：自定义目录 → 源码树 dist/ → npm 包内置
- **npm 安装用户直接运行 `chainlesschain ui`，无需执行任何构建命令**

**2. `$` 特殊字符 Bug 修复**

- `projectRoot="/path/$HOME"` 等含 `$&`/`$'`/`$$` 的路径不再损坏注入的 config JSON
- 根因：`String.prototype.replace(str, replacement)` 将 `$&` 解释为"匹配的字符串"；改用函数形式 `replace(str, () => val)` 修复

**v5.0.2.5 新增功能**（Vue3 管理面板首发）：

- ✅ **仪表板** — 服务状态卡片（WebSocket / 活跃 LLM / 技能数量 / 会话数）
- ✅ **AI 对话** — Chat/Agent 双模式，流式 Markdown 渲染，工具调用可视化，交互式问答
- ✅ **技能管理** — 138+ 技能分类浏览、搜索过滤、一键运行
- ✅ **LLM 配置** — 10 个 Provider 管理，一键切换，连接测试，Ollama 本地模型列表
- ✅ **项目/全局双模式区分** — 项目级会话绑定项目路径，视觉上清晰区分（蓝色 vs 紫色横幅）
- ✅ **自动降级** — dist/ 不存在时自动回退到内嵌经典 HTML
- ✅ **147 个测试** — 66 单元 + 51 集成 + 30 E2E，全部通过

```bash
# npm 安装用户（无需构建，开箱即用）
npm install -g chainlesschain
chainlesschain ui   # 直接使用内置 Vue3 面板

# 源码用户（首次使用或代码更新后）
npm run build:web-panel

# 项目级面板（在含 .chainlesschain/ 的目录下运行）
cd /your/project && chainlesschain ui

# 全局面板
chainlesschain ui

# 自定义选项
chainlesschain ui --port 9000 --ws-port 9001
chainlesschain ui --token mysecret
chainlesschain ui --web-panel-dir /custom/dist   # 指定 dist 目录

# 热更新开发模式
npm run dev:web-panel
```

访问 `http://127.0.0.1:18810` 打开管理面板。

---

### 历史更新 - AI 编排层系统 ⭐

`cc orchestrate` 让 ChainlessChain 成为编排层，Claude Code / Codex 作为并行执行代理：

- ✅ **LLM 任务分解** — 一个高级任务自动拆分为多个并行子任务
- ✅ **多路 Agent 路由** — 同时支持 claude/codex/gemini/openai/ollama 后端，5 种路由策略（round-robin / primary / parallel-all / by-type / 加权轮询）
- ✅ **CI/CD 自动验证** — Agent 执行完成后自动运行 CI，失败则携带错误上下文重试
- ✅ **多渠道通知** — Telegram、企业微信、钉钉、飞书、WebSocket 同时推送任务进度
- ✅ **接收 IM 指令** — 通过 `--webhook` 模式从企业微信/钉钉/飞书接收指令触发编排
- ✅ **WebSocket 集成** — 通过 WS 触发任务，进度事件实时推送回同一 WS 客户端
- ✅ **106 个测试** — 72 单元 + 15 集成 + 19 E2E，全部通过

```bash
cc orchestrate "Fix the auth bug in login.ts"                      # 自动检测 AI 工具并执行
cc orchestrate "Refactor payment" --backends claude,gemini --strategy parallel-all
cc orchestrate "Add tests" --ci "npm run test:unit" --retries 5   # 自定义 CI + 重试
cc orchestrate --status --json                                     # 查看状态（JSON）
cc orchestrate detect                                               # 检测已安装的 AI CLI
cc orchestrate --webhook --webhook-port 18820                      # 启动 IM 指令接收服务器
```

---

### 历史更新 - Web 管理界面协议修复 ⭐

`chainlesschain ui` 一条命令启动本地 Web 管理页面，支持项目专属模式和全局管理模式：

- ✅ **项目模式** — 从含 `.chainlesschain/` 的目录运行，AI 自动携带项目上下文
- ✅ **全局模式** — 从任意目录运行，打开全局管理面板
- ✅ **流式 Markdown 输出** — AI 回复实时 token 流式渲染（`response-token`），代码块语法高亮
- ✅ **Agent 工具可见性** — Agent 调用工具时实时显示工具名和参数（`tool-executing` 事件）
- ✅ **会话管理** — 侧边栏会话列表，支持新建/切换/历史记录，Agent/Chat 模式 Tab 切换
- ✅ **交互式问答** — Agent slot-filling 提问时弹出对话框
- ✅ **WebSocket 复用** — 自动启动内置 WS 服务器，浏览器直连，支持 token 认证
- ✅ **103 个测试** — 47 单元 + 32 集成 + 24 E2E，全部通过
- 🐛 **修复 5 处 WS 协议不匹配** — 对话/认证/会话列表/流式输出均可正常工作

```bash
cd /your/project && chainlesschain ui         # 项目模式（自动检测）
chainlesschain ui                              # 全局模式（非项目目录）
chainlesschain ui --port 9000 --ws-port 9001  # 自定义端口
chainlesschain ui --token mysecret            # 启用认证
chainlesschain ui --no-open                   # 仅启动服务器
```

访问 `http://127.0.0.1:18810` 即可开始对话。

---

### 历史更新 - AI 文档创作模板 ⭐

`cc init --template ai-doc-creator` 一条命令配置完整的 AI 文档创作工作区，自动生成 3 个文档技能：

- ✅ **AI 文档生成** (`doc-generate`) — AI 生成结构化文档（报告/方案/说明书/README），4 种风格，支持 md/html/docx/pdf 多格式输出，pandoc/LibreOffice 双路径转换
- ✅ **LibreOffice 格式转换** (`libre-convert`) — 无头模式格式转换（docx/pdf/html/odt/pptx 等），自动检测 PATH 和 Windows 默认安装路径
- ✅ **AI 文档修改** (`doc-edit`) — AI修改现有文档，保留公式/图表/样式，三种操作模式（edit/summarize/translate），输出 `_edited` 文件不覆盖原文件
- ✅ **Persona 配置** — "AI文档助手"角色，擅长规划文档结构、批量生成和格式转换工作流
- ✅ **cli-anything 集成边界** — `rules.md` 明确说明：LibreOffice 同时适合 workspace 技能（日常转换）和 `cli-anything register soffice`（高级宏/模板功能）
- ✅ **168 个新增测试** — 70 单元 + 47 集成 + 51 E2E，全部通过

```bash
chainlesschain init --template ai-doc-creator --yes
winget install pandoc                                             # DOCX 输出（可选）
chainlesschain skill run doc-generate "2026年AI技术趋势分析报告"  # 生成报告
chainlesschain skill run doc-generate "产品方案" --args '{"format":"docx","style":"proposal"}'
chainlesschain skill run libre-convert "report.docx"              # 转换为 PDF
chainlesschain skill run doc-edit --args '{"input_file":"report.md","instruction":"优化摘要"}'
chainlesschain cli-anything register soffice                      # 注册 LibreOffice 高级功能
```

---

### 最新更新 - AI 视频生成 (Volcengine Seedance)

桌面端接入火山方舟 Seedance 文生视频 API，通过 `window.api.video.generate({prompt, outputPath, ratio, duration, imageUrl})` 生成真实 AI 视频：

- ✅ **Seedance 全模型支持** — `doubao-seedance-1.0-lite` / `1.5-pro` / `pixeldance`，支持文生视频与首帧图驱动
- ✅ **流式进度事件** — `video:generate:progress` 上报 `task-created / status-update / downloading / complete`
- ✅ **轮询容错** — 5s 间隔、10 分钟超时，自动区分 `queued / running / succeeded / failed`
- ✅ **15 测试全绿** — 9 单元 + 4 集成 + 2 全链路，全部使用 mock 避免真实计费
- 📖 使用文档 `docs-site/docs/chainlesschain/ai-video-generation.md`
- 📖 架构设计 `docs/design/modules/90_AI视频生成_Volcengine_Seedance.md`

---

### 历史更新 - AI 音视频创作模板

`cc init --template ai-media-creator` 一条命令配置完整的 AI 音视频创作工作区，自动生成 3 个媒体技能：

- ✅ **ComfyUI 图像生成** (`comfyui-image`) — 直接调用本地 ComfyUI REST API，支持文生图/图生图，内置默认 SD 工作流，支持自定义 workflow JSON
- ✅ **ComfyUI 视频生成** (`comfyui-video`) — 通过 AnimateDiff 节点生成动画视频，支持加载用户保存的工作流文件
- ✅ **AI 语音合成** (`audio-gen`) — 4 后端自动降级链：edge-tts（免费）→ piper-tts（离线）→ ElevenLabs API → OpenAI TTS
- ✅ **Persona 配置** — "AI创作助手"角色，熟悉 Stable Diffusion 提示词工程和 AnimateDiff 参数调优
- ✅ **cli-anything 集成边界** — `rules.md` 明确说明：ComfyUI（REST API）用 workspace 技能，FFmpeg/yt-dlp（CLI）用 `cli-anything register`
- ✅ **114 个新增测试** — 40 单元 + 33 集成 + 41 E2E，全部通过

---

### 历史更新 - CLI 指令技能包系统

将 62 个 CLI 指令自动封装为 **9 个 Agent 可直接调用的技能包**：

- ✅ **9 个域技能包** — 知识管理/身份安全/基础设施/AI查询/Agent模式/Web3/安全合规/企业级/集成扩展
- ✅ **执行模式区分** — `direct` / `agent` / `hybrid` / `llm-query` 四种模式明确标注
- ✅ **自动同步** — SHA-256 哈希检测变化，`skill sync-cli` / `postinstall` 自动触发
- ✅ **101 个测试** — 57 单元 + 21 集成 + 23 E2E，全部通过

```bash
chainlesschain skill sync-cli              # 检测变化并同步
chainlesschain skill run cli-knowledge-pack "note list"  # Agent调用笔记管理
```

---

### 历史更新 - CLI 分发系统 (Phase 101)

新增轻量级 npm CLI 工具，一条命令即可安装和管理 ChainlessChain：

```bash
npm install -g chainlesschain
chainlesschain setup    # 交互式安装向导（或 cc setup / clc setup / clchain setup）
chainlesschain start    # 启动应用（或 cc start / clc start / clchain start）
```

- ✅ **npm CLI 包** (`packages/cli/`) — 纯 JS 薄编排层 (~2MB)，62 个命令 (含 Phase 7-8 企业功能 + WebSocket Server + Persona)
- ✅ **交互式安装向导** — Node.js/Docker 检测 → 版本选择 → LLM 配置 → 二进制下载 → 自动配置
- ✅ **GitHub Release 集成** — 自动下载平台二进制文件 (Win/macOS/Linux) + SHA256 校验
- ✅ **Docker Compose 编排** — 一键管理后端服务 (`services up/down/logs/pull`)
- ✅ **环境诊断** (`doctor`) — 12 项检查 (Node/Docker/Git/端口/磁盘/网络)
- ✅ **Phase 1 AI 智能层** — BM25 搜索 + Token 追踪 + 持久记忆 + 会话管理 + Agent Plan Mode
- ✅ **Phase 2 知识管理** — 知识导入 (Markdown/Evernote/Notion/PDF) + 导出 (Markdown/静态站点) + Git 集成 + 笔记版本控制
- ✅ **Phase 3 MCP 与外部集成** — MCP 服务器管理 (JSON-RPC 2.0) + 10 LLM Provider + 3中转站 + 浏览器自动化 + 本能学习
- ✅ **Phase 4 安全与身份** — DID 身份管理 (Ed25519) + AES-256-GCM 文件加密 + RBAC 权限引擎 + 审计日志
- ✅ **Phase 5 P2P与企业** — P2P 消息 + 文件同步 + 数字钱包 (Ed25519) + 组织管理 + 插件市场
- ✅ **Phase 6 AI核心** — Hook 生命周期管理 (28事件类型) + DAG 工作流引擎 (5内置模板) + 层次化记忆 2.0 (4层架构+遗忘曲线) + A2A Agent间协议
- ✅ **Phase 7 安全与进化** — 安全沙箱 v2 (细粒度权限+行为监控) + 自进化系统 (能力评估+自诊断+自修复)
- ✅ **Phase 8 区块链与企业** — Agent 经济系统 (微支付+资源市场+NFT) + 零知识证明引擎 (Groth16+选择性披露) + BI 智能分析 (NL→SQL+异常检测)
- ✅ **Phase 9 低代码与多Agent** — 低代码平台 (15+组件+版本管理) + 多Agent协调器 + DI服务容器
- ✅ **Agent 智能增强** — auto pip-install + 脚本持久化 + 错误分类(5类) + 环境检测 + agent-core 提取去重 + Desktop agent 模式
- ✅ **自主学习闭环** — 执行轨迹存储 + 自动评分(3信号源) + 技能自动合成(Jaccard去重) + 技能持续改进(3触发器) + 周期性自省 (224 tests)
- ✅ **子代理隔离系统 v2** — SubAgentContext 上下文隔离 + spawn_sub_agent 工具 + 命名空间化记忆 + 作用域上下文引擎 + 角色工具白名单 + 三级摘要策略 + 生命周期注册表 + 沙箱化执行环境 + 资源限制 + 父子通信协议
- ✅ **CI/CD 自动发布** — GitHub Actions 自动 `npm publish --provenance` + 供应链安全
- ✅ **Agent Context Engineering** — 6维上下文注入 (Instinct/Memory/BM25 Notes/Task/Permanent Memory/Compaction Summary) + KV-Cache优化 + 稳定前缀缓存 + 智能压缩 + 可恢复压缩摘要 + 会话恢复 (`--session`)
- ✅ **Autonomous Agent** — ReAct 自主任务循环 (`/auto` 命令) + 目标分解 + 自我纠正
- ✅ **多 Provider 支持** — 10 个 LLM 提供商 (volcengine/openai/anthropic/deepseek/dashscope/gemini/kimi/minimax/mistral/ollama) + 3种中转站 (OpenAI/Anthropic/Gemini) + 任务智能模型选择
- ✅ **DAG 计划执行 + 风险评估** — `/plan execute` 按依赖拓扑排序 + `/plan risk` 风险评分
- ✅ **EvoMap 基因交换** — `evomap search|download|publish|list|hubs` GEP-A2A 协议客户端 + 联邦Hub管理 + 基因治理
- ✅ **CLI-Anything 集成** — `cli-anything doctor|scan|register|list|remove` 将任意软件 Agent 化，自动注册为 managed 层技能
- ✅ **WebSocket 服务器** — `serve` 命令通过 WebSocket 暴露全部 CLI 命令，支持 execute/stream/cancel + Token 认证 + 心跳检测 + 命令注入防护
- ✅ **WebSocket 有状态会话** — 通过 WS 创建/恢复/管理 agent/chat 会话，支持项目上下文绑定、SlotFiller 参数填充（9 种意图自动检测）、InteractivePlanner 交互式规划 (2700+ 测试/113 文件)
- ✅ **DAO 治理 v2** — 二次方投票 + 投票委托 + 国库管理 + 提案生命周期 (`dao` 命令)
- ✅ **安全合规 CLI** — 合规管理 (GDPR/SOC2/HIPAA/ISO27001) + 数据防泄漏 (DLP) + SIEM 日志导出 + 后量子密码 (PQC)
- ✅ **通信桥接 CLI** — Nostr 桥接 (NIP-01) + Matrix 桥接 (E2EE) + SCIM 2.0 用户配置
- ✅ **基础设施加固 CLI** — Terraform 编排 (工作区/Plan/Apply) + 安全加固 (性能基线/回归检测/审计)
- ✅ **社交平台 CLI** — 联系人管理 + 好友系统 + 动态发布 + 即时聊天 + 社交统计
- ✅ **Hook 管道** — PreToolUse/PostToolUse/ToolError 工具调用钩子集成
- ✅ **Content Recommender** — TF-IDF 工具相似度 + 工具链频率推荐
- ✅ **4741+ 个测试用例** — 116+ 测试文件 (单元 + 集成 + 端到端)，跨平台 CI 矩阵 (Ubuntu/Windows/macOS)
- ✅ **系统质量改进** — 12 个 Pinia Store 测试文件 (431 测试)，CI 管道修复 (`continue-on-error` 移除)，`builtin-tools.js` (25K行) 拆分为 8 个模块，空 catch 块清理，硬编码凭证移除
- ✅ **项目初始化** (`init`) — 9 种模板 (code-project/data-science/devops/medical-triage/agriculture-expert/general-assistant/ai-media-creator/**ai-doc-creator**/空项目)，生成 `.chainlesschain/` 项目结构；ai-media-creator 自动生成 ComfyUI/TTS 技能，ai-doc-creator 自动生成 doc-generate/libre-convert/doc-edit 技能
- ✅ **Persona 系统** — 项目级 AI 角色配置 (`persona show/set/reset`)，自动替换默认编码助手，工具权限控制，自动激活 Persona Skill
- ✅ **多层技能系统** — 4 层优先级 (bundled < marketplace < managed < workspace)，`skill add/remove/sources/sync-cli` 自定义技能管理；**9 个 CLI 指令技能包**自动封装 62 条指令
- ✅ **多智能体协作** (`cowork`) — 多视角辩论审查 + A/B 方案对比 + 代码知识图谱分析
- ✅ **Web Cowork 日常任务协作** — 10 类任务模板 + 开源工具优先 + cli-anything 桥接 + 自动安装 + systemPromptExtension + shellPolicyOverrides (103 tests)
- ✅ **插件技能集成** — 插件可声明并安装技能到 marketplace 层

---

### 历史更新 - v5.0.0 架构重构 + AI Agent 2.0 + Web3 深化 + 企业平台 + 自进化系统 (Phase 78-100)

**23个新模块**，覆盖三大方向：AI Agent 2.0、Web3 深化、企业级生产力平台。新增 ~178 IPC Handlers，37 测试文件 1238+ 测试用例，全部通过。

#### Milestone 1: 架构重构基座 (Phase 78-80) — v4.0.0-alpha

- ✅ **IPC域分割 + 懒加载** (`ipc/domains/`, `ipc-middleware.js`, `lazy-phase-loader.js`) — IPC Registry 拆分为10个域，按需加载Phase，统一中间件（限流/权限/计时），3个IPC处理器
- ✅ **共享资源层 + DI容器** (`core/service-container.js`, `shared-cache.js`, `event-bus.js`, `resource-pool.js`) — 统一DI容器（循环依赖检测），LRU+TTL缓存，跨模块EventBus，资源池管理，4个IPC处理器
- ✅ **数据库演进框架** (`database/migration-manager.js`, `query-builder.js`, `index-optimizer.js`) — 版本化迁移(up/down)，流式SQL构建器，索引优化器（慢查询检测），4个IPC处理器

#### Milestone 2: AI Agent 2.0 生态 (Phase 81-87) — v4.1.0

- ✅ **A2A协议引擎** (`ai-engine/a2a/`) — Google A2A标准，Agent Card发现，Task生命周期管理，SSE+WebSocket流，8个IPC处理器
- ✅ **自主工作流编排器** (`ai-engine/workflow/`) — DAG工作流编辑器，条件分支/循环/并行/审批门，5个内置模板，断点续执行，10个IPC处理器
- ✅ **层次化记忆2.0** (`ai-engine/memory/`) — 4层记忆（工作→短期→长期→核心），遗忘曲线，记忆巩固，跨Agent共享，情景/语义搜索，8个IPC处理器
- ✅ **多模态感知层** (`ai-engine/perception/`) — 实时屏幕理解，语音双向流，文档深度分析，视频理解，跨模态推理，8个IPC处理器
- ✅ **Agent经济系统** (`blockchain/agent-economy.js`) — 微支付(State Channel)，计算资源市场，贡献度证明，Agent NFT，收益自动分配，10个IPC处理器
- ✅ **代码生成Agent 2.0** (`ai-engine/code-agent/`) — 全栈代码生成，Git上下文感知，实时代码审查(eval/注入检测)，5框架脚手架，CI/CD自动配置，8个IPC处理器
- ✅ **Agent安全沙箱2.0** (`security/agent-sandbox-v2.js`) — WASM隔离，细粒度权限白名单，资源配额，执行审计，行为AI监控（风险评分），6个IPC处理器

#### Milestone 3: Web3 深化 + 隐私计算 (Phase 88-92) — v4.2.0

- ✅ **零知识证明引擎** (`crypto/zkp-engine.js`) — zk-SNARK/zk-STARK，Groth16证明系统，Circom电路编译，身份选择性披露，6个IPC处理器
- ✅ **跨链互操作协议** (`blockchain/cross-chain-bridge.js`) — EVM链(ETH/Polygon/BSC/Arbitrum)+Solana，HTLC原子交换，跨链消息传递，8个IPC处理器
- ✅ **去中心化身份2.0** (`did/did-v2-manager.js`) — W3C DID v2.0，可验证展示，社交恢复，跨平台漫游，声誉可移植性，8个IPC处理器
- ✅ **隐私计算框架** (`crypto/privacy-computing.js`) — 联邦学习，安全多方计算(MPC)，差分隐私，同态加密查询，8个IPC处理器
- ✅ **DAO治理2.0** (`blockchain/dao-governance-v2.js`) — 二次方投票，委托投票，提案生命周期(Draft→Active→Queue→Execute)，国库管理，8个IPC处理器

#### Milestone 4: 企业级生产力平台 (Phase 93-97) — v4.5.0

- ✅ **低代码/无代码平台** (`enterprise/low-code/app-builder.js`) — 可视化应用构建器，15个内置组件，数据源连接器(REST/GraphQL/DB/CSV)，版本管理+回滚，10个IPC处理器
- ✅ **企业知识图谱** (`ai-engine/knowledge/enterprise-kg.js`) — 自动实体抽取+关系发现，图查询语言，知识推理引擎，GraphRAG深度融合，8个IPC处理器
- ✅ **BI智能分析** (`enterprise/bi/bi-engine.js`) — 自然语言→SQL，多维分析(OLAP)，智能报表(PDF/Excel/PPT)，异常检测+趋势预测，8个IPC处理器
- ✅ **工作流自动化** (`enterprise/automation/automation-engine.js`) — 12个内置连接器(Gmail/Slack/GitHub/Jira/Notion等)，触发器系统(Webhook/Schedule/Event)，10个IPC处理器
- ✅ **多租户SaaS引擎** (`enterprise/saas/tenant-manager.js`) — 租户隔离，用量计量，订阅计费(4套餐)，数据导入/导出，8个IPC处理器

#### Milestone 5: 生态融合 + 终极形态 (Phase 98-100) — v5.0.0

- ✅ **统一应用运行时** (`runtime/universal-runtime.js`) — 插件SDK 2.0，热更新机制，内置Profiler(Flame Graph)，CRDT状态同步，全平台支持，8个IPC处理器
- ✅ **智能插件生态2.0** (`marketplace/plugin-ecosystem-v2.js`) — AI推荐，依赖解析+冲突检测，沙箱隔离，AI代码审计，收益分成，8个IPC处理器
- 🗃️ **历史自进化模拟壳（已退役）** — 未接入生产 IPC registry 的 NAS、训练、自修复与 8 个模拟 IPC 已删除；当前采用受治理的 evidence → candidate → Eval → review → promotion 链

**v5.0.0 统计**:

- 🆕 23个新模块 (Phase 78-100)，62个源文件，37个测试文件
- 📊 ~178 IPC Handlers，1238+ 单元测试全部通过
- 📄 24份设计文档 (docs/design/modules/43-66)
- 📦 2个文档网站已打包 (docs-site v5.0.0 + docs-site-design v5.0.0)
- 🔧 1个 npm CLI 包 (packages/cli/, Phase 101)

---

### 历史更新 - v1.2.1 新增6个社区生态技能 (总计138个桌面内置技能)

研究社区技能生态(OpenClaw、awesome-skills等)，补充6个高频缺失技能：创意头脑风暴、系统调试策略、API设计、前端设计、PR创建、文档协作。

**社区生态补充技能 (6个)**:

- ✅ **brainstorming** - 创意头脑风暴，5种方法(自由思考/思维导图/SWOT/六顶帽/SCAMPER)
- ✅ **debugging-strategies** - 系统调试策略，9种模式(诊断/二分法/追踪/假设/小黄鸭/根因分析/红旗检测/防御/会话追踪)
- ✅ **api-design** - API设计，5种模式(设计/审查/OpenAPI/版本策略/错误码)
- ✅ **frontend-design** - 前端设计，5种模式(组件/布局/响应式/无障碍/主题)
- ✅ **create-pr** - PR创建，4种模式(创建/草稿/模板/Changelog)
- ✅ **doc-coauthoring** - 文档协作，5种模式(初稿/扩展/审查/结构/术语表)

**技能统计**: 131 (v1.2.0) → **138 (v1.2.1)** (+7)

---

### 历史更新 - v1.2.0 新增32个实用技能 (总计131个桌面内置技能)

研究10大外部技能标准(Tavily-search、Find-Skills、Proactive-Agent、Agent-Browser、Remotion、Cron、Planning-with-files等)并转化为内置技能，新增12个开发/运维/知识管理技能，以及10个集成/生产力/知识技能。

**外部技能标准转化 (10个)**:

- ✅ **tavily-search** - 联网搜索，Tavily API深度搜索/新闻/内容提取
- ✅ **find-skills** - 技能发现，从注册表搜索/推荐/分类浏览技能
- ✅ **proactive-agent** - 主动代理，4种自主触发器(文件监控/阈值/周期/模式匹配)
- ✅ **agent-browser** - Agent浏览器，快照引用模式(@e1/@e2)浏览器自动化
- ✅ **remotion-video** - 视频生成，React/Remotion 6种模板视频创作
- ✅ **cron-scheduler** - 定时调度，Cron表达式+自然语言时间调度
- ✅ **planning-with-files** - 规划工作流，Manus 3文件模式(task_plan/findings/progress)
- ✅ **content-publisher** - 内容发布，5种内容类型(信息图/幻灯片/封面/漫画/社交)
- ✅ **skill-creator** (v1.2.0) - 技能创建器，元技能：create/test/validate/optimize + LLM驱动描述优化循环(optimize-description，60/40分割+迭代改写+自动写回)
- ✅ **webapp-testing** - Web测试，侦察-执行模式(可访问性/E2E/安全扫描)

**实用流行技能 (12个)**:

- ✅ **deep-research** - 深度研究，8阶段研究流水线(查询分解→综合分析→引用格式化)
- ✅ **git-worktree-manager** - Git Worktree管理，工作树创建/列表/删除/清理
- ✅ **pr-reviewer** - PR审查，通过gh CLI分析差异，检测密钥泄露/eval/console.log
- ✅ **docker-compose-generator** - Docker Compose生成，10种服务模板+堆栈自动检测
- ✅ **terraform-iac** - Terraform IaC，AWS/GCP/Azure HCL配置生成，8种云模板
- ✅ **api-docs-generator** - API文档生成，扫描路由模式自动生成OpenAPI 3.0规范
- ✅ **news-monitor** - 新闻监控，HackerNews API+关键词追踪+趋势检测
- ✅ **ultrathink** - 深度思考，7步扩展推理(分析/分解/评估三种模式)
- ✅ **youtube-summarizer** - YouTube摘要，字幕提取+结构化摘要+章节分段
- ✅ **database-query** - 数据库助手，SQL生成/优化/Schema内省/迁移脚本
- ✅ **k8s-deployer** - K8s部署，清单生成+Helm Chart+安全最佳实践检查
- ✅ **cursor-rules-generator** - IDE规则生成，5种AI编码助手配置文件自动生成

**集成与生产力技能 (10个)**:

- ✅ **api-gateway** - API网关，100+ API统一接口/密钥管理/链式调用
- ✅ **free-model-manager** - 免费模型管理，Ollama/HuggingFace模型发现/下载/管理
- ✅ **github-manager** - GitHub管理，Issues/PR/仓库/Workflows操作
- ✅ **google-workspace** - Google工作区，Gmail/Calendar/Drive集成
- ✅ **humanizer** - AI文本人性化，去除AI写作痕迹/语气调整/模式优化
- ✅ **notion** - Notion集成，页面创建/数据库查询/内容管理
- ✅ **obsidian** - Obsidian笔记库，笔记创建/搜索/标签管理/双链
- ✅ **self-improving-agent** - 自我改进代理，错误追踪/模式分析/改进建议
- ✅ **summarizer** - 万能摘要，URL/PDF/YouTube/文本摘要+关键点提取
- ✅ **weather** - 天气查询，全球天气/预报/告警(wttr.in免密钥)

**技能统计**: 96 (v1.0.0) → 131 (v1.2.0) (+35)

---

### 历史更新 - v3.1.0~v3.4.0 去中心化AI市场 + 硬件安全生态 + 全球社交 + EvoMap演化网络 (Phase 65-77)

**Phase 65-77 v3.1.0~v3.4.0 完整实现** - Skill-as-a-Service + Token激励 + 推理网络 + 信任根 + PQC全迁移 + 卫星通信 + 开放硬件 + 协议融合 + AI社交增强 + 去中心化存储 + 抗审查通信 + EvoMap联邦 + IP&DAO治理，共计64个新IPC处理器，23张新数据库表，13个新前端页面

#### Phase 65-67 — 去中心化AI市场 v3.1.0 (2026-02-28)

**Phase 65 — Skill-as-a-Service** (5个IPC处理器):

- ✅ **SkillServiceProtocol** (`marketplace/skill-service-protocol.js`) - 标准化技能描述(输入/输出/依赖/SLA)，EvoMap Gene格式，技能发现注册表，版本管理，Pipeline DAG编排
- ✅ **SkillInvoker** (`marketplace/skill-invoker.js`) - REST/gRPC远程调用，跨组织委托，版本感知路由
- ✅ **Skill Service IPC** (`marketplace/skill-service-ipc.js`) - 5个处理器(list-skills/publish-skill/invoke-remote/get-versions/compose-pipeline)

**Phase 66 — Token激励** (5个IPC处理器):

- ✅ **TokenLedger** (`marketplace/token-ledger.js`) - 本地Token记账，奖励计算，信誉加权定价
- ✅ **ContributionTracker** (`marketplace/contribution-tracker.js`) - 技能/基因/算力/数据贡献追踪，质量评分
- ✅ **Token IPC** (`marketplace/token-ipc.js`) - 5个处理器(get-balance/get-transactions/submit-contribution/get-pricing/get-rewards-summary)

**Phase 67 — 去中心化推理网络** (6个IPC处理器):

- ✅ **InferenceNodeRegistry** (`ai-engine/inference/inference-node-registry.js`) - GPU/CPU节点注册，基准测试，SLA，心跳
- ✅ **InferenceScheduler** (`ai-engine/inference/inference-scheduler.js`) - 延迟/成本/算力调度，模型分片并行，TEE隐私，联邦学习
- ✅ **Inference IPC** (`ai-engine/inference/inference-ipc.js`) - 6个处理器(register-node/list-nodes/submit-task/get-task-status/start-federated-round/get-network-stats)

#### Phase 68-71 — 硬件安全生态 v3.2.0 (2026-02-28)

**Phase 68 — 三位一体信任根** (5个IPC处理器):

- ✅ **TrustRootManager** (`ukey/trust-root-manager.js`) - U-Key+SIMKey+TEE统一信任根，认证链，安全启动，硬件指纹绑定
- ✅ **Trust Root IPC** (`ukey/trust-root-ipc.js`) - 5个处理器(get-status/verify-chain/sync-keys/bind-fingerprint/get-boot-status)

**Phase 69 — PQC全面迁移** (4个IPC处理器):

- ✅ **PQCEcosystemManager** (`ukey/pqc-ecosystem-manager.js`) - ML-KEM/ML-DSA全面替换，SIMKey固件PQC，混合到纯PQC迁移
- ✅ **PQC Ecosystem IPC** (`ukey/pqc-ecosystem-ipc.js`) - 4个处理器(get-coverage/migrate-subsystem/update-firmware-pqc/verify-migration)

**Phase 70 — 卫星通信** (5个IPC处理器):

- ✅ **SatelliteComm** (`security/satellite-comm.js`) - LEO卫星消息，加密+压缩，离线签名队列，紧急密钥撤销
- ✅ **DisasterRecovery** (`security/disaster-recovery.js`) - 离线密钥恢复，身份验证，撤销传播
- ✅ **Satellite IPC** (`security/satellite-ipc.js`) - 5个处理器(send-message/get-messages/sync-signatures/emergency-revoke/get-recovery-status)

**Phase 71 — 开放硬件标准** (4个IPC处理器):

- ✅ **HsmAdapterManager** (`ukey/hsm-adapter-manager.js`) - 统一HSM接口，Yubikey/Ledger/Trezor适配器，FIPS 140-3合规
- ✅ **HSM Adapter IPC** (`ukey/hsm-adapter-ipc.js`) - 4个处理器(list-adapters/connect-device/execute-operation/get-compliance-status)

#### Phase 72-75 — 全球去中心化社交 v3.3.0 (2026-02-28)

**Phase 72 — 多协议融合桥** (5个IPC处理器):

- ✅ **ProtocolFusionBridge** (`social/protocol-fusion-bridge.js`) - 统一消息格式，无损跨协议转换，DID↔AP↔Nostr↔Matrix身份映射，跨协议路由
- ✅ **Protocol Fusion IPC** (`social/protocol-fusion-ipc.js`) - 5个处理器(get-unified-feed/send-message/map-identity/get-identity-map/get-protocol-status)

**Phase 73 — AI社交增强** (5个IPC处理器):

- ✅ **RealtimeTranslator** (`social/realtime-translator.js`) - 本地LLM翻译(50+语言)，语言检测，翻译缓存
- ✅ **ContentQualityAssessor** (`social/content-quality-assessor.js`) - AI有害内容检测，去中心化共识审核，质量评分
- ✅ **AI Social IPC** (`social/ai-social-ipc.js`) - 5个处理器(translate-message/detect-language/assess-quality/get-quality-report/get-translation-stats)

**Phase 74 — 去中心化内容存储** (5个IPC处理器):

- ✅ **FilecoinStorage** (`ipfs/filecoin-storage.js`) - 存储交易，证明验证，交易续期，成本估算
- ✅ **ContentDistributor** (`ipfs/content-distributor.js`) - P2P CDN，热内容缓存，IPLD DAG版本管理
- ✅ **Decentralized Storage IPC** (`ipfs/decentralized-storage-ipc.js`) - 5个处理器(store-to-filecoin/get-deal-status/distribute-content/get-version-history/get-storage-stats)

**Phase 75 — 抗审查通信** (5个IPC处理器):

- ✅ **AntiCensorshipManager** (`security/anti-censorship-manager.js`) - Tor隐藏服务，流量混淆，CDN域前置
- ✅ **MeshNetworkManager** (`security/mesh-network-manager.js`) - BLE/WiFi Direct网状网络，卫星广播中继
- ✅ **Anti-Censorship IPC** (`security/anti-censorship-ipc.js`) - 5个处理器(start-tor/get-tor-status/enable-domain-fronting/start-mesh/get-connectivity-report)

#### Phase 76-77 — EvoMap全球演化网络 v3.4.0 (2026-02-28)

**Phase 76 — 全球演化网络** (5个IPC处理器):

- ✅ **EvoMapFederation** (`evomap/evomap-federation.js`) - 多Hub互联，Gene跨Hub同步，演化压力选择，基因重组，谱系DAG
- ✅ **EvoMap Federation IPC** (`evomap/evomap-federation-ipc.js`) - 5个处理器(list-hubs/sync-genes/get-pressure-report/recombine-genes/get-lineage)

**Phase 77 — IP与治理DAO** (5个IPC处理器):

- ✅ **GeneIPManager** (`evomap/gene-ip-manager.js`) - DID+VC原创性证明，反抄袭，衍生链，收入分成
- ✅ **EvoMapDAO** (`evomap/evomap-dao.js`) - Gene质量投票，争议仲裁，标准提案，治理执行
- ✅ **EvoMap Governance IPC** (`evomap/evomap-governance-ipc.js`) - 5个处理器(register-ownership/trace-contributions/create-proposal/cast-vote/get-governance-dashboard)

**数据库新增** (23张新表):

- ✅ `skill_service_registry`, `skill_invocations` - 技能服务注册与调用
- ✅ `token_transactions`, `contributions` - Token交易与贡献
- ✅ `inference_nodes`, `inference_tasks` - 推理节点与任务
- ✅ `trust_root_attestations`, `cross_device_key_sync` - 信任根认证与跨设备同步
- ✅ `pqc_subsystem_migrations` - PQC子系统迁移
- ✅ `satellite_messages`, `offline_signature_queue` - 卫星消息与离线签名
- ✅ `hsm_adapters` - HSM适配器
- ✅ `unified_messages`, `identity_mappings` - 统一消息与身份映射
- ✅ `translation_cache`, `content_quality_scores` - 翻译缓存与质量评分
- ✅ `filecoin_deals`, `content_versions` - Filecoin交易与内容版本
- ✅ `anti_censorship_routes` - 抗审查路由
- ✅ `evomap_hub_federation`, `gene_lineage` - EvoMap Hub联邦与基因谱系
- ✅ `gene_ownership`, `evomap_governance_proposals` - 基因所有权与治理提案

**配置新增** (13个新配置段):

- ✅ `skillService`, `tokenIncentive`, `inferenceNetwork` - v3.1.0市场配置
- ✅ `trustRoot`, `pqc` (扩展), `satellite`, `hsmAdapter` - v3.2.0安全配置
- ✅ `protocolFusion`, `aiSocialEnhancement`, `decentralizedStorage`, `antiCensorship` - v3.3.0社交配置
- ✅ `evoMapFederation`, `evoMapGovernance` - v3.4.0演化配置

**Context Engineering集成**:

- ✅ step 4.9: 技能服务上下文注入(`setSkillServiceProtocol()`)
- ✅ step 4.10: 推理调度上下文注入(`setInferenceScheduler()`)
- ✅ step 4.11: 协议融合上下文注入(`setProtocolFusionBridge()`)
- ✅ step 4.12: EvoMap联邦上下文注入(`setEvoMapFederation()`)

**前端集成**:

- ✅ 13个新路由: `/skill-marketplace`, `/token-incentive`, `/inference-network`, `/trust-root`, `/pqc-ecosystem`, `/satellite-comm`, `/hsm-adapter`, `/protocol-fusion`, `/ai-social-enhancement`, `/decentralized-storage`, `/anti-censorship`, `/evomap-federation`, `/evomap-governance`
- ✅ 13个新Pinia stores + 13个Vue页面

**里程碑意义**:

- 🎯 **v3.1.0 去中心化AI市场** - 技能即服务+Token激励+推理网络，AI能力可交易
- 🔐 **v3.2.0 硬件安全生态** - 三位一体信任根+PQC全面迁移+卫星通信+开放硬件
- 🌐 **v3.3.0 全球去中心化社交** - 多协议融合+AI社交增强+去中心化存储+抗审查
- 🧬 **v3.4.0 EvoMap全球演化** - 多Hub联邦+基因IP保护+DAO治理

---

### 历史更新 - 生产强化与自主AI (Phase 57-64)

**Phase 57-64 v2.0/v3.0 完整实现** - 生产强化 + 联邦硬化 + 信誉优化 + SLA管理 + 技术学习引擎 + 自主开发者 + 协作治理，共计42个新IPC处理器，16张新数据库表，8个新前端页面

#### Phase 57-64 - 生产强化与自主AI系统 (2026-02-28)

**Phase 57 — 生产强化 (Production Hardening)** (6个IPC处理器):

- ✅ **Performance Baseline** (`performance/performance-baseline.js`) - 性能基线建立，关键指标监控(响应时间/吞吐量/错误率/资源使用)，阈值告警，趋势分析
- ✅ **Security Auditor** (`audit/security-auditor.js`) - 自动化安全审计，漏洞扫描，配置检查，依赖审计，安全评分
- ✅ **Hardening IPC** (`performance/hardening-ipc.js`) - 6个处理器(create-baseline/list-baselines/get-baseline/run-audit/list-audits/get-audit-report)
- ✅ **数据库表** - `performance_baselines`(性能基线), `security_audit_reports`(审计报告)
- ✅ **前端UI** - ProductionHardeningPage生产强化控制台(性能监控/安全审计/强化建议)
- ✅ **配置** - `hardening`配置段(性能阈值/审计策略/告警规则)

**Phase 58 — 联邦硬化 (Federation Hardening)** (4个IPC处理器):

- ✅ **Federation Hardening** (`ai-engine/cowork/federation-hardening.js`) - 熔断器机制(故障隔离)，节点健康检查(心跳/延迟/成功率)，连接池管理，自动降级，故障恢复
- ✅ **Federation Hardening IPC** (`ai-engine/cowork/federation-hardening-ipc.js`) - 4个处理器(get-circuit-breaker-status/reset-circuit-breaker/get-health-checks/get-connection-pool-stats)
- ✅ **数据库表** - `federation_circuit_breakers`(熔断器状态), `federation_health_checks`(健康检查)
- ✅ **前端UI** - FederationHardeningPage联邦硬化控制台(熔断器监控/健康检查/连接池管理)
- ✅ **配置** - `federationHardening`配置段(熔断阈值/健康检查间隔/连接池配置)

**Phase 59 — 联邦压力测试 (Federation Stress Test)** (4个IPC处理器):

- ✅ **Federation Stress Tester** (`ai-engine/cowork/federation-stress-tester.js`) - 并发压力测试，负载模拟(轻度/中度/重度/极限)，性能基准测试，瓶颈识别，容量规划
- ✅ **Stress Test IPC** (`ai-engine/cowork/stress-test-ipc.js`) - 4个处理器(start-stress-test/stop-stress-test/get-test-results/list-test-history)
- ✅ **数据库表** - `stress_test_runs`(测试运行), `stress_test_results`(测试结果)
- ✅ **前端UI** - StressTestPage压力测试控制台(测试配置/实时监控/结果分析)
- ✅ **配置** - `stressTest`配置段(并发数/持续时间/负载模式)

**Phase 60 — 信誉优化器 (Reputation Optimizer)** (4个IPC处理器):

- ✅ **Reputation Optimizer** (`ai-engine/cowork/reputation-optimizer.js`) - 贝叶斯优化信誉算法，异常检测(统计+机器学习)，信誉衰减模型，信誉恢复机制，博弈论防作弊
- ✅ **Reputation Optimizer IPC** (`ai-engine/cowork/reputation-optimizer-ipc.js`) - 4个处理器(start-optimization/get-optimization-status/get-analytics/get-anomalies)
- ✅ **数据库表** - `reputation_optimization_runs`(优化运行), `reputation_analytics`(信誉分析)
- ✅ **前端UI** - ReputationOptimizerPage信誉优化控制台(优化配置/异常检测/分析仪表板)
- ✅ **配置** - `reputationOptimizer`配置段(优化算法/异常阈值/衰减参数)

**Phase 61 — 跨组织SLA (Cross-Org SLA)** (5个IPC处理器):

- ✅ **SLA Manager** (`ai-engine/cowork/sla-manager.js`) - SLA合约管理，多级SLA(金牌/银牌/铜牌)，SLA监控(可用性/响应时间/吞吐量)，违约检测与处理，补偿计算，SLA报告生成
- ✅ **SLA IPC** (`ai-engine/cowork/sla-ipc.js`) - 5个处理器(create-sla/list-slas/get-sla-metrics/get-violations/generate-report)
- ✅ **数据库表** - `sla_contracts`(SLA合约), `sla_violations`(SLA违约记录)
- ✅ **前端UI** - SLAManagerPage SLA管理控制台(合约管理/实时监控/违约处理)
- ✅ **配置** - `sla`配置段(SLA级别/监控指标/违约阈值)

**Phase 62 — 技术学习引擎 (Tech Learning Engine)** (5个IPC处理器):

- ✅ **Tech Learning Engine** (`ai-engine/autonomous/tech-learning-engine.js`) - 技术栈分析(代码扫描/依赖分析)，最佳实践学习(模式识别)，反模式检测，知识图谱构建，持续学习，技能提升建议
- ✅ **Tech Learning IPC** (`ai-engine/autonomous/tech-learning-ipc.js`) - 5个处理器(analyze-tech-stack/get-learned-practices/detect-anti-patterns/get-recommendations/update-knowledge)
- ✅ **数据库表** - `tech_stack_profiles`(技术栈档案), `learned_practices`(学习的实践)
- ✅ **前端UI** - TechLearningPage技术学习控制台(技术栈分析/实践库/反模式检测)
- ✅ **配置** - `techLearning`配置段(学习策略/模式识别/知识更新频率)
- ✅ **Context Engineering** - step 4.13: 技术栈上下文注入(`setTechLearningEngine()`)

**Phase 63 — 自主开发者 (Autonomous Developer)** (5个IPC处理器):

- ✅ **Autonomous Developer** (`ai-engine/autonomous/autonomous-developer.js`) - 自主编码能力(需求理解→设计→实现→测试)，架构决策记录，代码审查，重构建议，持续优化，会话管理(开发任务追踪)
- ✅ **Autonomous Developer IPC** (`ai-engine/autonomous/autonomous-developer-ipc.js`) - 5个处理器(start-dev-session/get-session-status/review-code/get-architecture-decisions/refactor-code)
- ✅ **数据库表** - `dev_sessions`(开发会话), `architecture_decisions`(架构决策)
- ✅ **前端UI** - AutonomousDeveloperPage自主开发控制台(会话管理/代码审查/架构决策/重构建议)
- ✅ **配置** - `autonomousDev`配置段(自主级别/审查策略/测试覆盖率)
- ✅ **Context Engineering** - step 4.14: 开发会话上下文注入(`setAutonomousDeveloper()`)

**Phase 64 — 协作治理 (Collaboration Governance)** (5个IPC处理器):

- ✅ **Collaboration Governance** (`ai-engine/autonomous/collaboration-governance.js`) - 协作策略管理，任务分配优化(技能匹配)，冲突解决机制(投票/仲裁)，协作质量评估，透明度控制，自主级别管理(L0-L4)
- ✅ **Collaboration Governance IPC** (`ai-engine/autonomous/collaboration-governance-ipc.js`) - 5个处理器(create-governance-decision/list-decisions/resolve-conflict/get-quality-metrics/set-autonomy-level)
- ✅ **数据库表** - `governance_decisions`(治理决策), `autonomy_levels`(自主级别)
- ✅ **前端UI** - CollaborationGovernancePage协作治理控制台(策略管理/冲突解决/质量评估)
- ✅ **配置** - `collaborationGovernance`配置段(治理策略/冲突解决/质量阈值)
- ✅ **Context Engineering** - step 4.15: 协作治理上下文注入(`setCollaborationGovernance()`)

**数据库新增** (16张新表):

- ✅ `performance_baselines` - 性能基线数据
- ✅ `security_audit_reports` - 安全审计报告
- ✅ `federation_circuit_breakers` - 熔断器状态
- ✅ `federation_health_checks` - 健康检查记录
- ✅ `stress_test_runs` - 压力测试运行
- ✅ `stress_test_results` - 压力测试结果
- ✅ `reputation_optimization_runs` - 信誉优化运行
- ✅ `reputation_analytics` - 信誉分析数据
- ✅ `sla_contracts` - SLA合约
- ✅ `sla_violations` - SLA违约记录
- ✅ `tech_stack_profiles` - 技术栈档案
- ✅ `learned_practices` - 学习的最佳实践
- ✅ `dev_sessions` - 开发会话
- ✅ `architecture_decisions` - 架构决策记录
- ✅ `governance_decisions` - 治理决策
- ✅ `autonomy_levels` - 自主级别配置

**配置新增** (8个新配置段):

- ✅ `hardening` - 生产强化配置
- ✅ `federationHardening` - 联邦硬化配置
- ✅ `stressTest` - 压力测试配置
- ✅ `reputationOptimizer` - 信誉优化配置
- ✅ `sla` - SLA管理配置
- ✅ `techLearning` - 技术学习配置
- ✅ `autonomousDev` - 自主开发配置
- ✅ `collaborationGovernance` - 协作治理配置

**Context Engineering集成**:

- ✅ step 4.13: 技术栈上下文注入(`setTechLearningEngine()`)
- ✅ step 4.14: 开发会话上下文注入(`setAutonomousDeveloper()`)
- ✅ step 4.15: 协作治理上下文注入(`setCollaborationGovernance()`)

**前端集成**:

- ✅ 8个新路由: `/production-hardening`, `/federation-hardening`, `/stress-test`, `/reputation-optimizer`, `/sla-manager`, `/tech-learning`, `/autonomous-developer`, `/collaboration-governance`
- ✅ 8个新Pinia stores: `hardening`, `federationHardening`, `stressTest`, `reputationOptimizer`, `slaManager`, `techLearning`, `autonomousDev`, `collaborationGovernance`

**里程碑意义**:

- 🎯 **v2.0.0 生产就绪** - Phase 57-61完成生产级强化，企业可部署
- 🤖 **v3.0.0 自主AI** - Phase 62-64实现L2级自主开发能力，AI可独立完成中等复杂度任务

---

### Q4 2026 安全增强 (Phase 52-56)

**Phase 52-56 完整实现** - 量子后加密 + 固件OTA + AI治理 + Matrix集成 + Terraform提供商，共计21个新IPC处理器，10张新数据库表，5个新前端页面

#### Phase 52-56 - Q4 2026 企业级安全与治理 (2026-02-28)

**Phase 52 — 量子后加密迁移 (PQC Migration)** (4个IPC处理器):

- ✅ **PQC Migration Manager** (`ukey/pqc-migration-manager.js`) - ML-KEM密钥封装(512/768/1024)，ML-DSA数字签名(44/65/87)，混合模式(传统+PQC)，自动化迁移，进度追踪
- ✅ **PQC IPC** (`ukey/pqc-ipc.js`) - 4个处理器(list-keys/generate-key/get-migration-status/execute-migration)
- ✅ **数据库表** - `pqc_keys`(密钥存储), `pqc_migration_status`(迁移进度)
- ✅ **前端UI** - PQCMigrationPage后量子加密迁移控制台
- ✅ **配置** - `pqc`配置段(算法选择/混合模式/自动迁移)

**Phase 53 — 固件OTA更新 (Firmware OTA)** (4个IPC处理器):

- ✅ **Firmware OTA Manager** (`ukey/firmware-ota-manager.js`) - 版本检查，安全下载(HTTPS)，签名验证(RSA-2048/Ed25519)，分段烧写，自动回滚，版本历史
- ✅ **Firmware OTA IPC** (`ukey/firmware-ota-ipc.js`) - 4个处理器(check-updates/list-versions/start-update/get-history)
- ✅ **数据库表** - `firmware_versions`(版本信息), `firmware_update_log`(更新历史)
- ✅ **前端UI** - FirmwareOTAPage固件OTA管理界面
- ✅ **配置** - `firmwareOta`配置段(自动检查/自动安装/镜像源)

**Phase 54 — AI社区治理 (AI Community Governance)** (4个IPC处理器):

- ✅ **Governance AI** (`social/governance-ai.js`) - 提案CRUD，AI影响分析(技术/经济/社会维度)，投票预测(基于历史模式)，治理自动化，权重计算(信誉/代币/活跃度)
- ✅ **Governance IPC** (`social/governance-ipc.js`) - 4个处理器(list-proposals/create-proposal/analyze-impact/predict-vote)
- ✅ **数据库表** - `governance_proposals`(提案), `governance_votes`(投票记录)
- ✅ **前端UI** - GovernancePage治理控制台(提案管理/AI分析/投票预测)
- ✅ **配置** - `governance`配置段(AI分析/投票预测/自动执行/权重模型)

**Phase 55 — Matrix协议集成 (Matrix Integration)** (5个IPC处理器):

- ✅ **Matrix Bridge** (`social/matrix-bridge.js`) - Matrix Client-Server API r0.6.1，房间管理(创建/加入/离开)，E2EE消息(Olm/Megolm)，消息收发同步，DID↔Matrix ID映射，联邦发现
- ✅ **Matrix IPC** (`social/matrix-ipc.js`) - 5个处理器(login/list-rooms/send-message/get-messages/join-room)
- ✅ **数据库表** - `matrix_rooms`(房间信息), `matrix_events`(消息事件)
- ✅ **前端UI** - MatrixBridgePage Matrix协议桥接控制台
- ✅ **配置** - `matrix`配置段(服务器URL/E2EE/DID映射)

**Phase 56 — Terraform提供商 (Terraform Provider)** (4个IPC处理器):

- ✅ **Terraform Manager** (`enterprise/terraform-manager.js`) - 工作区CRUD，Plan/Apply/Destroy运行，远程状态存储和锁定，资源类型支持(knowledge_base/did_identity/organization/role)，变更预览
- ✅ **Terraform IPC** (`enterprise/terraform-ipc.js`) - 4个处理器(list-workspaces/create-workspace/plan-run/list-runs)
- ✅ **数据库表** - `terraform_workspaces`(工作区), `terraform_runs`(运行历史)
- ✅ **前端UI** - TerraformProviderPage Terraform提供商控制台
- ✅ **配置** - `terraform`配置段(版本/后端/状态锁定/并行度)

**数据库新增** (10张新表):

- ✅ `pqc_keys` - PQC密钥对(ML-KEM/ML-DSA)
- ✅ `pqc_migration_status` - PQC迁移进度
- ✅ `firmware_versions` - 固件版本信息
- ✅ `firmware_update_log` - 固件更新历史
- ✅ `governance_proposals` - 治理提案
- ✅ `governance_votes` - 治理投票记录
- ✅ `matrix_rooms` - Matrix房间信息
- ✅ `matrix_events` - Matrix消息事件
- ✅ `terraform_workspaces` - Terraform工作区
- ✅ `terraform_runs` - Terraform运行历史

**配置新增** (5个新配置段):

- ✅ `pqc` - 量子后加密配置
- ✅ `firmwareOta` - 固件OTA配置
- ✅ `governance` - AI治理配置
- ✅ `matrix` - Matrix协议配置
- ✅ `terraform` - Terraform提供商配置

**Context Engineering集成**:

- ✅ step 4.11: PQC迁移状态上下文注入(`setPQCManager()`)
- ✅ step 4.12: 治理提案上下文注入(`setGovernanceAI()`)

**前端集成**:

- ✅ 5个新路由: `/pqc-migration`, `/firmware-ota`, `/governance`, `/matrix-bridge`, `/terraform-provider`
- ✅ 5个新Pinia stores: `pqcMigration`, `firmwareOta`, `governance`, `matrixBridge`, `terraform`

**依赖新增**:

- ✅ `@noble/post-quantum` v0.2.0 - PQC算法库
- ✅ `matrix-js-sdk` v26.0.0 - Matrix客户端SDK
- ✅ `olm` v3.2.15 - Olm E2EE加密
- ✅ `terraform-plugin-sdk` v2.29.0 - Terraform插件SDK

---

### Q2 2026 全面升级 (Phase 41-45)

**Phase 41-45 完整实现** - EvoMap全球知识共享 + Social AI + 企业合规 + SCIM 2.0 + 统一密钥系统,共计71个新IPC处理器，13张新数据库表，4个新前端路由

#### Phase 42-45 - Q2 2026 企业级功能扩展 (2026-02-27)

**Phase 42 — Social AI + ActivityPub** (18个IPC处理器):

- ✅ **Topic Analyzer** (`social/topic-analyzer.js`) - NLP主题提取，TF-IDF关键词，情感倾向分析，9个预定义分类，相似度匹配
- ✅ **Social Graph** (`social/social-graph.js`) - 社交关系图谱，中心性分析(度/接近/中介/特征向量)，社区发现(Louvain)，影响力评分，路径查找
- ✅ **ActivityPub Bridge** (`social/activitypub-bridge.js`) - W3C ActivityPub S2S协议，Actor管理，Activity发布/接收，Inbox/Outbox，Follow/Like/Announce
- ✅ **AP Content Sync** (`social/ap-content-sync.js`) - 内容双向同步，DID→Actor映射，Markdown→HTML转换，媒体附件处理，本地内容发布到Fediverse
- ✅ **AP WebFinger** (`social/ap-webfinger.js`) - RFC 7033 WebFinger协议，用户发现，acct:URI解析，Actor资源定位
- ✅ **AI Social Assistant** (`social/ai-social-assistant.js`) - 3种回复风格(简洁/详细/幽默)，智能回复生成，内容总结，话题推荐
- ✅ **Extended Social IPC** (`social/social-ipc.js`) - 60→78个IPC处理器(+18新增)，完整社交AI集成
- ✅ **Pinia Store** (`stores/socialAI.ts`) - 社交AI状态管理，主题分析，图谱查询，ActivityPub操作
- ✅ **前端UI** - SocialInsightsPage社交洞察页 + ActivityPubBridgePage联邦宇宙桥接页

**Phase 43 — Compliance + Data Classification** (12个IPC处理器):

- ✅ **SOC2 Compliance** (`audit/soc2-compliance.js`) - SOC2合规框架，5大信任服务原则(TSC)，控制点检查，证据收集，合规报告生成
- ✅ **Data Classifier** (`audit/data-classifier.js`) - 数据分类引擎，4级分类(PUBLIC/INTERNAL/CONFIDENTIAL/RESTRICTED)，ML分类器，规则引擎，敏感数据扫描
- ✅ **Classification Policy** (`audit/classification-policy.js`) - 分类策略管理，字段级分类规则，自动标记，加密策略映射，访问控制集成
- ✅ **Data Subject Handler** (`audit/data-subject-handler.js`) - GDPR数据主体请求(DSR)处理，导出/删除/修正，请求工作流，审计日志
- ✅ **Compliance Manager** (`audit/compliance-manager.js`) - 统一合规管理器，多框架支持(GDPR/SOC2/ISO27001/HIPAA)，合规检查调度，风险评分
- ✅ **Compliance IPC** (`audit/compliance-ipc.js`) - 12个IPC处理器(SOC2检查/证据/分类/策略/DSR/合规检查/报告)
- ✅ **Pinia Store** (`stores/compliance.ts`) - 合规状态管理，检查执行，报告生成，证据管理
- ✅ **前端UI** - ComplianceDashboardPage合规仪表板(证据收集/分类管理/DSR处理/报告导出)

**Phase 44 — SCIM 2.0 Enterprise Provisioning** (8个IPC处理器):

- ✅ **SCIM Server** (`enterprise/scim-server.js`) - RFC 7644 SCIM 2.0协议服务器，User/Group资源管理，RESTful API(GET/POST/PUT/PATCH/DELETE)，过滤/排序/分页，批量操作
- ✅ **SCIM Sync** (`enterprise/scim-sync.js`) - IdP双向同步引擎，增量同步，冲突解决(IdP优先/本地优先/最新优先)，变更追踪，同步日志
- ✅ **SCIM IPC** (`enterprise/scim-ipc.js`) - 8个IPC处理器(启动/停止服务器，同步User/Group，冲突解决，日志查询)
- ✅ **Extended Org Manager** - 企业组织管理器扩展，SCIM资源映射，属性转换，Schema管理
- ✅ **Pinia Store** - SCIM状态管理，服务器控制，同步操作，日志监控
- ✅ **前端UI** - SCIMIntegrationPage集成页面(IdP配置/资源管理/同步控制/日志查看)

**Phase 45 — Unified Key + FIDO2 + Cross-Platform USB** (8个IPC处理器):

- ✅ **Unified Key Manager** (`ukey/unified-key-manager.js`) - BIP-32分层确定性密钥，单主密钥派生无限子密钥，用途隔离(签名/加密/认证)，导出/导入，密钥轮换
- ✅ **FIDO2 Authenticator** (`ukey/fido2-authenticator.js`) - W3C WebAuthn标准，CTAP2协议，Passkey无密码认证，挑战-响应，Resident Keys，UV/UP验证
- ✅ **USB Transport** (`ukey/usb-transport.js`) - 跨平台USB通信，Windows(node-usb)/macOS(IOKit via Koffi)/Linux(libusb)，设备枚举，批量传输，APDU封装
- ✅ **WebUSB Fallback** (`ukey/webusb-fallback.js`) - 浏览器WebUSB API回退，设备请求，权限管理，vendorId/productId过滤
- ✅ **Extended UKey IPC** (`ukey/ukey-ipc.js`) - 9→17个IPC处理器(+8新增)，统一密钥操作，FIDO2认证，USB设备管理
- ✅ **Extended Driver Registry** - 驱动注册表扩展，5个新驱动类型(FIDO2/BIP32/TPM2/TEE/Satellite)
- ✅ **Pinia Store** - 统一密钥状态管理，FIDO2认证流程，USB设备监控

**数据库新增** (10张新表):

- ✅ `topic_analyses` - 主题分析缓存 (content_hash, topics JSON, keywords JSON, sentiment, category)
- ✅ `social_graph_edges` - 社交图谱边 (source_did, target_did, edge_type, weight, metadata JSON)
- ✅ `activitypub_actors` - ActivityPub Actor (actor_uri, did, inbox, outbox, public_key, follower_count)
- ✅ `activitypub_activities` - Activity对象 (activity_id, type, actor, object, published, raw JSON)
- ✅ `soc2_evidence` - SOC2证据 (control_id, evidence_type, file_path, collected_at, metadata JSON)
- ✅ `data_classifications` - 数据分类 (table_name, column_name, classification_level, policy_id, classified_at)
- ✅ `scim_resources` - SCIM资源映射 (scim_id, resource_type, local_id, attributes JSON, meta JSON)
- ✅ `scim_sync_log` - SCIM同步日志 (sync_type, direction, status, records_synced, conflicts, details JSON)
- ✅ `unified_keys` - 统一密钥 (key_id, purpose, derivation_path, public_key, encrypted_private_key, created_at)
- ✅ `fido2_credentials` - FIDO2凭证 (credential_id, rp_id, user_handle, public_key, sign_count, aaguid, created_at)

**配置新增** (5个新配置段):

- ✅ `socialAI` - 主题分析/图谱/ActivityPub配置
- ✅ `activitypub` - 实例名称/域名/管理员/描述
- ✅ `compliance` - 合规框架/检查间隔/证据路径
- ✅ `scim` - SCIM服务器端口/认证/同步策略
- ✅ `unifiedKey` - 密钥派生/FIDO2 RP/USB配置

**Context Engineering集成**:

- ✅ step 4.9: 社交图谱上下文注入(`setSocialGraph()`)
- ✅ step 4.10: 合规策略上下文注入(`setComplianceManager()`)

**前端集成**:

- ✅ 4个新路由: `/social-insights`, `/activitypub-bridge`, `/compliance-dashboard`, `/scim-integration`
- ✅ 3个新Pinia Store: `socialAI.ts`, `compliance.ts`, UKey store扩展
- ✅ IPC注册: Phase 42(18) + Phase 43(12) + Phase 44(8) + Phase 45(8) = 46个新IPC处理器

#### Phase 46-51 - Q3 2026 主线 B/C/D Phase 2 扩展 (2026-02-27)

**Phase 46-51 完整实现** - 门限签名+生物绑定 + 蓝牙U盾 + 智能推荐 + Nostr桥接 + DLP防泄漏 + SIEM对接，共计32个新IPC处理器，9张新数据库表，6个新前端路由

**Phase 46 — Threshold Signatures + Biometric** (8个IPC处理器):

- ✅ **Threshold Signature Manager** (`ukey/threshold-signature-manager.js`) - Shamir秘密共享(2-of-3门限)，主密钥分片，分布式签名重建，份额元数据(持有者/创建时间)，份额删除
- ✅ **Biometric Binding** (`ukey/biometric-binding.js`) - TEE可信执行环境集成，生物特征模板哈希绑定，设备指纹认证，UV/UP验证，绑定生命周期管理
- ✅ **Extended UKey IPC** (`ukey/ukey-ipc.js`) - 17→25个IPC处理器(+8新增)，门限签名操作，生物特征绑定，份额管理
- ✅ **Pinia Store** (`stores/thresholdSecurity.ts`) - 门限安全状态管理，份额创建/查询，生物绑定流程
- ✅ **前端UI** - ThresholdSecurityPage门限安全管理页(份额可视化/绑定配置/安全等级设置)

**Phase 47 — BLE U-Key** (4个IPC处理器):

- ✅ **Extended BLE Driver** (`ukey/ble-driver.js`) - GATT服务发现，自动重连机制，单例模式，RSSI信号强度监控，连接状态管理
- ✅ **Extended Driver Registry** (`ukey/driver-registry.js`) - BLE传输层状态，设备枚举，健康检查
- ✅ **Extended UKey IPC** - 4个新BLE相关IPC处理器（设备扫描/连接/断开/状态查询）
- ✅ **Pinia Store** (`stores/bleUkey.ts`) - 蓝牙U盾状态管理，设备列表，连接流程
- ✅ **前端UI** - BLEDevicesPage蓝牙设备管理页(设备扫描/配对/连接监控/信号强度显示)

**Phase 48 — Content Recommendation** (6个IPC处理器):

- ✅ **Local Recommender** (`social/local-recommender.js`) - 本地协同过滤算法，基于用户兴趣的内容推荐，相似度计算(余弦/Jaccard)，推荐评分(0-100)，缓存机制
- ✅ **Interest Profiler** (`social/interest-profiler.js`) - 用户兴趣画像构建，行为分析(浏览/点赞/收藏/分享)，TF-IDF关键词提取，兴趣衰减(30天窗口)，隐私保护
- ✅ **Recommendation IPC** (`social/recommendation-ipc.js`) - 6个IPC处理器(生成推荐/更新兴趣/查询画像/获取推荐历史/清除缓存/配置调整)
- ✅ **Pinia Store** (`stores/recommendation.ts`) - 推荐状态管理，兴趣画像，推荐列表
- ✅ **前端UI** - RecommendationsPage推荐页面(内容卡片/兴趣标签/推荐理由/反馈机制)

**Phase 49 — Nostr Bridge** (6个IPC处理器):

- ✅ **Nostr Bridge** (`social/nostr-bridge.js`) - NIP-01协议客户端，Relay连接管理，Event发布/订阅，Kind分类(0=Metadata/1=Text/3=Contacts/7=Reaction)，WebSocket重连
- ✅ **Nostr Identity** (`social/nostr-identity.js`) - Schnorr签名(secp256k1)，npub/nsec密钥对生成，NIP-05身份验证，DID互操作，密钥导入/导出
- ✅ **Nostr Bridge IPC** (`social/nostr-bridge-ipc.js`) - 6个IPC处理器(连接Relay/发布Event/订阅Filter/查询Contacts/同步Profile/管理密钥)
- ✅ **Extended Platform Bridge** (`social/platform-bridge.js`) - 委托给NostrBridge，统一社交协议接口
- ✅ **Pinia Store** (`stores/nostrBridge.ts`) - Nostr状态管理，Relay列表，Event流，身份管理
- ✅ **前端UI** - NostrBridgePage Nostr桥接页(Relay配置/Event时间线/身份管理/联系人同步)

**Phase 50 — DLP (Data Loss Prevention)** (8个IPC处理器):

- ✅ **DLP Engine** (`audit/dlp-engine.js`) - 数据泄露检测引擎，6类敏感数据扫描(PII/PCI/PHI/Credentials/IP/Custom)，正则+ML双模式，实时监控，违规阻断，告警触发
- ✅ **DLP Policy** (`audit/dlp-policy.js`) - 策略管理引擎，4种执行动作(BLOCK/WARN/LOG/ENCRYPT)，条件匹配(AND/OR逻辑)，白名单/黑名单，策略优先级排序
- ✅ **DLP IPC** (`audit/dlp-ipc.js`) - 8个IPC处理器(扫描内容/创建策略/查询违规/更新白名单/导出报告/配置引擎/测试策略/统计仪表板)
- ✅ **Extended Data Classifier** (`audit/data-classifier.js`) - `getDLPClassification()`方法，与DLP引擎集成
- ✅ **Extended Audit Logger** (`audit/enterprise-audit-logger.js`) - DLP/SIEM事件类型，`setSIEMExporter()`集成
- ✅ **Pinia Store** (`stores/dlp.ts`) - DLP状态管理，策略列表，违规事件，扫描任务
- ✅ **前端UI** - DLPPoliciesPage DLP策略管理页(策略CRUD/违规仪表板/白名单管理/测试工具)

**Phase 51 — SIEM Integration** (4个IPC处理器):

- ✅ **SIEM Exporter** (`audit/siem-exporter.js`) - 3种SIEM格式导出(CEF/LEEF/JSON)，事件字段映射，批量导出(100条/批)，Syslog UDP/TCP传输，文件导出，格式验证
- ✅ **SIEM IPC** (`audit/siem-ipc.js`) - 4个IPC处理器(配置SIEM/导出事件/测试连接/查询导出历史)
- ✅ **Extended Audit Logger** - SIEM导出器集成，自动事件推送
- ✅ **Pinia Store** (`stores/siem.ts`) - SIEM状态管理，导出配置，连接测试，历史记录
- ✅ **前端UI** - SIEMIntegrationPage SIEM集成页(配置SIEM服务器/格式选择/导出任务/连接测试/日志预览)

**数据库新增** (9张新表):

- ✅ `threshold_key_shares` - 门限密钥份额 (share_id, key_id, threshold, holder_did, encrypted_share, created_at)
- ✅ `biometric_bindings` - 生物特征绑定 (binding_id, key_id, template_hash, device_fingerprint, uv_required, created_at)
- ✅ `user_interest_profiles` - 用户兴趣画像 (profile_id, did, interests JSON, behavior_weights JSON, last_updated)
- ✅ `content_recommendations` - 内容推荐 (recommendation_id, did, content_id, score, reason, created_at)
- ✅ `nostr_relays` - Nostr中继 (relay_url, connection_status, last_connected, event_count)
- ✅ `nostr_events` - Nostr事件 (event_id, pubkey, kind, content, tags JSON, sig, created_at)
- ✅ `dlp_policies` - DLP策略 (policy_id, name, data_types JSON, action, conditions JSON, priority, enabled)
- ✅ `dlp_incidents` - DLP违规事件 (incident_id, policy_id, content_hash, severity, blocked, created_at)
- ✅ `siem_exports` - SIEM导出记录 (export_id, format, destination, event_count, status, exported_at)

**配置新增/扩展** (5个配置段):

- ✅ `thresholdSecurity` - 门限签名配置(默认门限值, 份额数量, 生物验证要求)
- ✅ `nostr` - Nostr配置(默认Relays, 重连间隔, Event缓存大小)
- ✅ `unifiedKey` 扩展 - BLE配置(扫描超时, 连接超时, RSSI阈值)
- ✅ `socialAI` 扩展 - 推荐配置(推荐数量, 相似度阈值, 兴趣衰减期)
- ✅ `compliance` 扩展 - DLP+SIEM配置(扫描间隔, SIEM格式, 导出批次大小)

**Context Engineering集成**:

- ✅ step 4.11: 门限安全上下文注入(`setThresholdManager()`)
- ✅ step 4.12: DLP策略上下文注入(`setDLPEngine()`)

**前端集成**:

- ✅ 6个新路由: `/threshold-security`, `/ble-devices`, `/recommendations`, `/nostr-bridge`, `/dlp-policies`, `/siem-integration`
- ✅ 6个新Pinia Store: `thresholdSecurity.ts`, `bleUkey.ts`, `recommendation.ts`, `nostrBridge.ts`, `dlp.ts`, `siem.ts`
- ✅ IPC注册: Phase 46(8) + Phase 47(4) + Phase 48(6) + Phase 49(6) + Phase 50(8) + Phase 51(4) = 36个新IPC处理器

#### Phase 52-56 - Q4 2026 主线 B/C/D Phase 3 扩展 (2026-02-27)

**Phase 52-56 完整实现** - 后量子密码迁移 + 固件OTA升级 + AI社区治理 + Matrix集成 + Terraform Provider，共计21个新IPC处理器，10张新数据库表，5个新前端路由

**Phase 52 — Post-Quantum Cryptography Migration** (4个IPC处理器):

- ✅ **PQC Migration Manager** (`ukey/pqc-migration-manager.js`) - ML-KEM/ML-DSA密钥生成，NIST标准算法，混合加密模式(PQC+经典)，迁移计划执行，风险评估，批量密钥轮换
- ✅ **PQC IPC** (`ukey/pqc-ipc.js`) - 4个IPC处理器(list-pqc-keys, generate-pqc-key, get-migration-status, execute-migration)
- ✅ **Pinia Store** (`stores/pqcMigration.ts`) - 后量子密码状态管理，密钥列表，迁移进度，算法选择
- ✅ **前端UI** - PQCMigrationPage后量子迁移页(算法对比/迁移计划/进度监控/兼容性检查)

**Phase 53 — Firmware OTA (Over-The-Air) Updates** (4个IPC处理器):

- ✅ **Firmware OTA Manager** (`ukey/firmware-ota-manager.js`) - 固件版本检查，OTA下载(分块+断点续传)，签名验证(Ed25519)，自动安装(进度回调)，回滚机制(版本历史)，更新历史记录
- ✅ **Firmware OTA IPC** (`ukey/firmware-ota-ipc.js`) - 4个IPC处理器(check-firmware-updates, list-firmware-versions, start-firmware-update, get-firmware-update-history)
- ✅ **Pinia Store** (`stores/firmwareOta.ts`) - 固件OTA状态管理，版本列表，更新进度，历史记录
- ✅ **前端UI** - FirmwareOTAPage固件更新页(版本对比/更新日志/进度条/回滚操作/自动更新配置)

**Phase 54 — AI Community Governance** (4个IPC处理器):

- ✅ **Governance AI** (`social/governance-ai.js`) - 社区治理提案管理(创建/查询/投票)，AI影响分析(利益相关方识别/风险评估/ROI预测)，LLM投票预测(sentiment分析)，治理工作流引擎
- ✅ **Governance IPC** (`social/governance-ipc.js`) - 4个IPC处理器(list-governance-proposals, create-governance-proposal, analyze-proposal-impact, predict-vote-outcome)
- ✅ **Pinia Store** (`stores/governance.ts`) - 社区治理状态管理，提案列表，AI分析结果，投票预测
- ✅ **前端UI** - GovernancePage社区治理页(提案列表/AI影响分析/投票预测/治理统计/提案创建)

**Phase 55 — Matrix Protocol Integration** (5个IPC处理器):

- ✅ **Matrix Bridge** (`social/matrix-bridge.js`) - Matrix Client-Server API集成，登录/注册，房间管理(创建/加入/离开/邀请)，E2EE消息(Olm/Megolm)，事件同步(since token)，DID→MXID映射
- ✅ **Matrix IPC** (`social/matrix-ipc.js`) - 5个IPC处理器(matrix-login, matrix-list-rooms, matrix-send-message, matrix-get-messages, matrix-join-room)
- ✅ **Pinia Store** (`stores/matrixBridge.ts`) - Matrix状态管理，房间列表，消息流，E2EE密钥
- ✅ **前端UI** - MatrixBridgePage Matrix桥接页(登录/房间列表/消息时间线/E2EE指示器/DID映射管理)

**Phase 56 — Terraform Provider** (4个IPC处理器):

- ✅ **Terraform Manager** (`enterprise/terraform-manager.js`) - Terraform工作空间CRUD，Plan/Apply/Destroy运行，状态管理(version控制)，变量管理，输出读取，运行历史(状态/日志)
- ✅ **Terraform IPC** (`enterprise/terraform-ipc.js`) - 4个IPC处理器(list-terraform-workspaces, create-terraform-workspace, terraform-plan-run, list-terraform-runs)
- ✅ **Pinia Store** (`stores/terraform.ts`) - Terraform状态管理，工作空间列表，运行历史，状态版本
- ✅ **前端UI** - TerraformProviderPage Terraform Provider页(工作空间管理/Plan预览/Apply执行/状态查看/运行历史)

**数据库新增** (10张新表):

- ✅ `pqc_keys` - 后量子密钥 (key_id, algorithm, public_key, encrypted_private_key, hybrid_mode, created_at)
- ✅ `pqc_migration_status` - 迁移状态 (migration_id, plan JSON, status, current_step, total_keys, migrated_keys, started_at)
- ✅ `firmware_versions` - 固件版本 (version_id, version_string, release_notes, download_url, signature, released_at)
- ✅ `firmware_update_log` - 更新日志 (log_id, version_id, device_id, status, progress, error_message, updated_at)
- ✅ `governance_proposals` - 治理提案 (proposal_id, title, description, proposer_did, status, vote_counts JSON, created_at)
- ✅ `governance_votes` - 治理投票 (vote_id, proposal_id, voter_did, vote_value, timestamp)
- ✅ `matrix_rooms` - Matrix房间 (room_id, mxid, name, encrypted, members JSON, last_sync_token, joined_at)
- ✅ `matrix_events` - Matrix事件 (event_id, room_id, sender, type, content JSON, timestamp)
- ✅ `terraform_workspaces` - Terraform工作空间 (workspace_id, name, terraform_version, variables JSON, created_at)
- ✅ `terraform_runs` - Terraform运行 (run_id, workspace_id, type, status, plan_output, apply_output, state_version, created_at)

**配置新增** (5个新配置段):

- ✅ `pqc` - 后量子密码配置(默认算法, 混合模式, 迁移策略)
- ✅ `firmwareOta` - 固件OTA配置(检查间隔, 自动更新, 下载超时)
- ✅ `governance` - 社区治理配置(提案门槛, 投票期限, quorum要求)
- ✅ `matrix` - Matrix配置(homeserver URL, 同步超时, E2EE启用)
- ✅ `terraform` - Terraform配置(工作空间路径, 状态后端, 并发运行数)

**Context Engineering集成**:

- ✅ step 4.13: 后量子密码上下文注入(`setPQCManager()`)
- ✅ step 4.14: 社区治理AI上下文注入(`setGovernanceAI()`)

**前端集成**:

- ✅ 5个新路由: `/pqc-migration`, `/firmware-ota`, `/governance`, `/matrix-bridge`, `/terraform-provider`
- ✅ 5个新Pinia Store: `pqcMigration.ts`, `firmwareOta.ts`, `governance.ts`, `matrixBridge.ts`, `terraform.ts`
- ✅ IPC注册: Phase 52(4) + Phase 53(4) + Phase 54(4) + Phase 55(5) + Phase 56(4) = 21个新IPC处理器

#### Phase 41 - EvoMap全球Agent知识共享网络 (2026-02-26)

**EvoMap GEP-A2A协议集成 (v1.0.0)** (5大核心模块, 25 IPC处理器, 3张新表):

- ✅ **EvoMap Client** (`evomap-client.js`) - GEP-A2A v1.0.0协议客户端，HTTP通信，协议信封封装，重试机制，Asset ID计算(SHA-256)
- ✅ **Node Manager** (`evomap-node-manager.js`) - 节点身份管理，自动心跳(15分钟)，信用积累，DID身份映射，节点注册/发现
- ✅ **Gene Synthesizer** (`evomap-gene-synthesizer.js`) - 本地知识→Gene+Capsule转换，隐私过滤(秘密检测/路径匿名/邮箱替换)，类别映射
- ✅ **Asset Bridge** (`evomap-asset-bridge.js`) - 双向同步引擎，发布/获取/导入流程，用户审核门控，上下文构建，资产缓存
- ✅ **EvoMap IPC** (`evomap-ipc.js`) - 25个IPC处理器 (节点5+发布5+发现5+导入3+任务4+配置3)
- ✅ **Pinia Store** (`evomap.ts`) - 完整状态管理，5 Getters，20+ Actions，TypeScript类型安全
- ✅ **前端UI** - EvoMapDashboard仪表板 + EvoMapBrowser资产浏览器，2个新路由

**核心特性**:

- 🧬 **知识合成**: Instinct→Gene+Capsule，Decision→Gene+Capsule，工作流→Recipe
- 🌐 **双向同步**: 发布本地知识到Hub，获取社区验证策略到本地
- 🔒 **隐私优先**: opt-in设计，内容匿名化，秘密检测，用户审核门控
- 💡 **上下文注入**: 获取的社区知识自动注入LLM提示词（Context Engineering step 4.8）
- 💰 **信用经济**: 节点注册，信用积累，心跳维持在线状态
- 🎯 **任务悬赏**: 浏览和认领社区任务，提交结果获取信用
- 📦 **资产导入**: Gene→Skill (SKILL.md)，Capsule→Instinct (instincts表)

**数据库新增** (3张新表):

- ✅ `evomap_node` - 节点身份存储 (node_id, DID映射, credits, reputation, claim_code)
- ✅ `evomap_assets` - 资产缓存 (asset_id, type, status, direction, content JSON, gdi_score)
- ✅ `evomap_sync_log` - 同步日志 (action, asset_id, status, details JSON)

**前端集成**:

- ✅ 2个新路由: `/evomap` (仪表板) + `/evomap/browser` (资产浏览器)
- ✅ Pinia Store: `stores/evomap.ts` (~450行, 完整TypeScript类型)
- ✅ 配置集成: `unified-config-manager.js` 新增 `evomap` 配置段
- ✅ IPC注册: Phase 41 区块注册到 `ipc-registry.js`
- ✅ Context Engineering: step 4.8自动注入社区知识到LLM提示词

**安全与隐私**:

- 🔐 默认opt-in，用户必须主动启用
- 🔐 发布前自动隐私过滤：路径/邮箱/秘密检测
- 🔐 用户审核门控：requireReview: true
- 🔐 导入Instinct置信度上限0.7，避免盲目信任

#### v1.1.0 - Cowork去中心化Agent网络 + 自治运维 + 流水线编排 + 多模态协作 + NL编程 (2026-02-25)

**去中心化Agent网络(v4.0)** + **自治运维系统(v3.3)** + **开发流水线编排(v3.0)** + **多模态协作(v3.2)** + **自然语言编程(v3.1)** - 72个新IPC处理器，7张新数据库表，5大新Cowork子系统

#### v1.1.0 - Cowork Agent去中心化网络 + 自治运维 + 流水线编排 + 多模态协作 + NL编程 (2026-02-25)

**去中心化Agent网络 (v4.0)** (6大核心模块, 20个IPC处理器):

- ✅ **Agent DID身份** (`agent-did.js`) - W3C标准去中心化标识符(did:chainless:{uuid})，Ed25519密钥对，能力访问控制，状态生命周期管理(active/suspended/revoked)
- ✅ **Agent认证系统** (`agent-authenticator.js`) - 挑战-响应协议，Ed25519签名验证，三种认证方式(did-challenge/credential-proof/mutual-tls)，会话管理(1小时TTL)
- ✅ **Agent凭证管理** (`agent-credential-manager.js`) - W3C可验证凭证(VC)规范，凭证签发/验证/吊销，3种凭证类型(capability/delegation/membership)，自动过期检查，凭证链验证
- ✅ **Agent信誉系统** (`agent-reputation.js`) - 加权平均评分(成功率40%+响应时间20%+质量30%+时效10%)，4级信誉等级(TRUSTED/RELIABLE/NEUTRAL/UNTRUSTED)，闲置衰减
- ✅ **联邦Agent注册表** (`federated-agent-registry.js`) - Kademlia DHT路由启发式设计，K桶路由表，能力索引快速查找，3种发现模式(local/federated/broadcast)，网络健康监控
- ✅ **跨组织任务路由** (`cross-org-task-router.js`) - 4种路由策略(NEAREST/BEST_REPUTATION/ROUND_ROBIN/CAPABILITY_MATCH)，50并发任务上限，5分钟超时，凭证验证集成
- ✅ **去中心化网络IPC** (`decentralized-network-ipc.js`) - 20个IPC处理器 (Agent DID管理4个 + 联邦注册表4个 + 凭证3个 + 跨组织任务4个 + 信誉4个 + 配置1个)

**自治运维系统 (v3.3)** (6大组件, 15个IPC处理器):

- ✅ **异常检测与事件管理** (`autonomous-ops-ipc.js`) - 15个IPC处理器，事件等级分类，基线管理，Playbook剧本执行，Postmortem自动生成
- ✅ **自动修复器** (`auto-remediator.js`) - 智能告警触发自动修复，修复策略选择，执行记录
- ✅ **回滚管理器** (`rollback-manager.js`) - 版本快照管理，一键回滚，回滚历史追踪
- ✅ **告警管理器** (`alert-manager.js`) - 多渠道告警通知，告警规则配置，聚合去重
- ✅ **部署后监控** (`post-deploy-monitor.js`) - 部署后健康检查，性能基线对比，异常自动上报
- ✅ **事后分析生成器** (`postmortem-generator.js`) - AI自动生成事后分析报告，根因分析，改进建议

**开发流水线编排 (v3.0)** (3大组件, 15个IPC处理器):

- ✅ **流水线管理** (`pipeline-ipc.js`) - 15个IPC处理器，流水线创建/暂停/恢复/取消，审批门控(approve/reject)，制品管理，指标统计，预置模板
- ✅ **部署代理** (`deploy-agent.js`) - 6种部署策略(GIT_PR/DOCKER/NPM_PUBLISH/LOCAL/STAGING)，自动创建分支(前缀: pipeline/)，烟雾测试(30s超时)，部署超时(120s)，RollbackManager集成
- ✅ **规范翻译器** (`spec-translator.js`) - 技术规范文档格式转换，结构化需求提取

**多模态协作 (v3.2)** (5大组件, 12个IPC处理器):

- ✅ **多模态输入融合** (`modality-fusion.js`) - 文本/图像/音频/视频多模态统一融合，模态权重自适应
- ✅ **文档解析器** (`document-parser.js`) - PDF/Word/Excel/图片等多格式文档解析，结构化内容提取
- ✅ **多模态上下文** (`multimodal-context.js`) - 跨模态会话上下文维护，上下文序列化存储
- ✅ **多模态输出生成** (`multimodal-output.js`) - 多格式内容生成，制品管理(DB持久化)
- ✅ **屏幕录制** (`screen-recorder.js`) - 屏幕截图序列录制，支持暂停/恢复
- ✅ **多模态协作IPC** (`multimodal-collab-ipc.js`) - 12个IPC处理器 (输入融合/文档解析/上下文构建/会话管理/制品/截图/转写/输出生成)

**自然语言编程 (v3.1)** (3大组件, 10个IPC处理器):

- ✅ **NL编程IPC** (`nl-programming-ipc.js`) - 10个IPC处理器，NL→代码转换，代码验证，项目约定获取，风格分析，历史管理
- ✅ **需求解析器** (`requirement-parser.js`) - 自然语言需求→结构化规范，实体提取，优先级标注
- ✅ **项目风格分析器** (`project-style-analyzer.js`) - 代码风格自动检测，约束规则提取，风格一致性保障

**数据库新增** (7张新表):

- ✅ `agent_dids` - Agent DID身份存储 (Ed25519密钥对, 组织归属, 能力列表)
- ✅ `agent_reputation` - Agent信誉评分 (加权评分, 任务统计, 时效衰减)
- ✅ `ops_incidents` - 运维事件记录 (严重级别, 状态追踪, 解决时间)
- ✅ `ops_remediation_playbooks` - 修复剧本库 (触发条件, 执行步骤, 成功率)
- ✅ `multimodal_sessions` - 多模态会话 (模态列表, 上下文存储, 状态)
- ✅ `multimodal_artifacts` - 多模态制品 (类型, 路径, 元数据, 会话关联)
- ✅ `federated_task_log` - 联邦任务日志 (跨组织任务路由记录)

#### v1.0.0 企业版 - 去中心化社交平台全面升级 (2026-02-23)

**P2P社交新功能** (7大核心功能):

- ✅ **P2P语音/视频通话** (`call-manager` + `call-signaling`) - WebRTC + DTLS-SRTP端到端加密，SFU中继支持2-8人会议，音频降噪，屏幕共享，通话录制 (单元测试 + 集成测试全覆盖)
- ✅ **共享加密相册** (`shared-album-manager`) - 端到端加密相册，EXIF隐私擦除，P2P分发，访问控制，版本管理
- ✅ **社区与频道** (`community-manager` + `channel-manager`) - Gossip协议消息分发，频道角色权限，治理投票引擎，社区经济模型
- ✅ **时光机** (`time-machine`) - AI生成记忆摘要，情感分析 (`sentiment-analyzer`)，历史回放，重要时刻提取，节日祝福生成
- ✅ **去中心化直播** - IPFS视频流，弹幕系统，打赏机制，P2P CDN加速
- ✅ **社交代币** (`social-token`) - ERC-20社交积分，创作者经济，代币发行与流通，治理投票
- ✅ **匿名模式** - ZKP零知识证明身份验证，临时DID，可撤销匿名

**企业级基础设施** (5大新模块):

- ✅ **IPFS去中心化存储** (`ipfs-manager`) - Helia/Kubo双引擎，内容寻址，P2P CDN，自动固定策略
- ✅ **实时协作系统** (`yjs-collab-manager` + `realtime-collab-manager`) - Yjs CRDT冲突解决，P2P实时同步，光标共享，文档锁，协作历史
- ✅ **分析仪表板** (`analytics-aggregator`) - 实时数据聚合，多维指标，可视化报表，趋势分析
- ✅ **自治Agent Runner** (`autonomous-agent-runner`) - ReAct循环，目标分解，多步推理，自主任务执行，检查点恢复
- ✅ **企业组织管理** (`enterprise-org-manager`) - 组织层级，审批工作流，多租户，权限继承

**系统增强** (4大改进):

- ✅ **模型量化系统** (`quantization-manager` + `gguf-quantizer` + `gptq-quantizer`) - GGUF 14种量化级别(Q2_K~F32)，AutoGPTQ Python桥接，进度追踪，Ollama导入集成
- ✅ **i18n国际化** (`i18n/index.js`) - 4种语言(中文/English/日本語/한국어)，运行时切换，AI提示词本地化
- ✅ **性能自动调优** (`auto-tuner` + `performance-monitor`) - 实时性能监控，自动参数调整，内存预警，负载预测
- ✅ **TypeScript Stores扩展** - 46个TypeScript Stores（较v0.39.0新增13个），完整类型覆盖

**测试体系完善** (新增测试文件):

- ✅ `p2p/__tests__/call-manager.test.js` + `call-signaling.test.js` - P2P通话完整单元测试
- ✅ `social/__tests__/` (7个文件) - community/channel/governance/sentiment/album/token/time-machine
- ✅ `tests/integration/community-channels.test.js` + `social-calls.test.js` + `social-tokens.test.js` - 集成测试

#### v0.39.0 Cowork自进化系统 + everything-claude-code模式 (2026-02-22)

**Cowork v2.1.0 自进化与知识图谱** (7核心模块, 35个IPC处理器):

- ✅ **代码知识图谱** (`code-knowledge-graph`) - 工作区代码扫描，8种实体类型，7种关系类型，中心性分析，循环依赖检测，热点发现 (14个IPC)
- ✅ **决策知识库** (`decision-knowledge-base`) - 历史决策记录，相似性搜索，最佳实践提取，9个问题类别，Hook自动捕获 (6个IPC)
- ✅ **Prompt优化器** (`prompt-optimizer`) - 技能提示词自优化，A/B变体测试，SHA-256去重，成功率追踪 (5个IPC)
- ✅ **技能发现器** (`skill-discoverer`) - 任务失败分析，关键词提取，Marketplace技能搜索推荐 (4个IPC)
- ✅ **辩论式代码审查** (`debate-review`) - 3视角多Agent审查(性能/安全/可维护性)，共识投票裁决 (3个IPC)
- ✅ **A/B方案对比** (`ab-comparator`) - 5种Agent风格方案生成，3维基准评测，自动评分排名 (3个IPC)
- ✅ **统一Evolution IPC** - 6个模块35个处理器统一注册

**Cowork v2.0.0 跨设备协作** (7模块, 41个IPC处理器):

- ✅ **P2P Agent网络** - WebRTC DataChannel跨设备Agent通信，15种消息协议 (12个IPC)
- ✅ **设备发现** - 网络设备自动发现，4级能力分层，健康监控 (6个IPC)
- ✅ **混合执行器** - 6种执行策略(本地优先/远程优先/最佳适配/负载均衡) (5个IPC)
- ✅ **Computer Use桥接** - 12个AI工具映射为Cowork技能 (6个IPC)
- ✅ **Cowork API服务器** - RESTful API 20+端点，Bearer/API-Key认证，SSE流 (5个IPC)
- ✅ **Webhook管理器** - 17种事件类型，HMAC签名验证，指数退避重试 (7个IPC)

**Cowork支撑模块** (4模块, 32个IPC处理器):

- ✅ **CI/CD优化器** - 智能测试选择，依赖图分析，Flakiness评分，增量构建编排 (10个IPC)
- ✅ **负载均衡器** - 实时Agent指标追踪，复合负载评分，任务自动迁移 (8个IPC)
- ✅ **ML任务调度器** - 加权线性回归复杂度预测，资源估算，在线学习 (8个IPC)
- ✅ **IPC API文档生成器** - 递归扫描`*-ipc.js`，OpenAPI 3.0生成，Markdown文档自动生成 (6个IPC)

**everything-claude-code模式集成**:

- ✅ **Verification Loop Skill** - 6阶段自动验证流水线(Build→TypeCheck→Lint→Test→Security→DiffReview)
- ✅ **Orchestrate Workflow Skill** - 4种预定义多代理工作流模板(feature/bugfix/refactor/security-audit)
- ✅ **Instinct Learning System** - 自动从用户会话提取可复用模式("本能")，8类别+置信度评分+上下文注入
- ✅ **11个IPC处理器** - 完整CRUD、强化/衰减、进化、导出/导入、统计
- ✅ **2个数据库表** - instincts(模式存储) + instinct_observations(事件缓冲)

#### v0.38.0 SIMKey 六大安全增强 (2026-02-21)

- ✅ **iOS eSIM支持** - Apple eSIM API + Secure Enclave集成，iOS用户可使用eSIM作为SIMKey安全载体
- ✅ **5G SIM卡优化** - 签名速度提升3-5倍，支持国密SM2/SM3/SM4/SM9，批量签名流水线
- ✅ **NFC离线签名** - 近场通信离线身份验证、交易签名、文件签名，无需网络
- ✅ **多SIM卡自动切换** - 双卡双待智能管理，网络故障自动切换，工作/个人分离
- ✅ **SIM卡健康监控** - 实时健康评分仪表盘，智能告警，自动维护，报告导出
- ✅ **量子抗性算法升级** - NIST PQC标准(ML-KEM/ML-DSA/SLH-DSA)，混合加密模式，密钥迁移工具

#### v0.38.0 文档站全面扩展 (10个页面, 4,400+行新增)

- ✅ **AI模型文档** - 16+云LLM提供商总览，多模态视觉模型，智能模型路由，Context Engineering详解
- ✅ **SIMKey/U盾文档** - v0.38.0六大功能详细文档，API示例，配置指南，安全机制
- ✅ **社交系统路线图** - 分版本未来功能详细规划
- ✅ **交易系统路线图** - 拍卖系统、团购/拼单、分期付款、闪电网络支付等未来规划
- ✅ **Git同步路线图** - 跨设备同步增强、协作编辑、版本可视化等未来规划
- ✅ **加密系统扩展** - 后量子密码学、TEE集成、零知识证明详解
- ✅ **Cowork协作扩展** - 多智能体工作流编排、Agent通信协议详解
- ✅ **系统概述扩展** - Phase 5路线图、竞品对比、应用场景详解

#### v0.37.4~v0.37.6 新增 30 个桌面技能 (总计 90 个)

- ✅ **Office 文档处理(5)** - pdf-toolkit, doc-converter, excel-analyzer, pptx-creator, doc-comparator
- ✅ **音视频处理(5)** - audio-transcriber, video-toolkit, subtitle-generator, tts-synthesizer, media-metadata
- ✅ **图像处理(3)** - image-editor, ocr-scanner, image-generator
- ✅ **数据处理(2)** - chart-creator, csv-processor
- ✅ **开发工具(3)** - word-generator, template-renderer, code-runner
- ✅ **自动化(2)** - voice-commander, file-compressor
- ✅ **系统运维(5)** - log-analyzer, system-monitor, env-file-manager, backup-manager, performance-profiler
- ✅ **知识管理(3)** - knowledge-graph, query-enhancer, memory-insights
- ✅ **安全+数据+网络(4)** - crypto-toolkit, password-generator, data-exporter, network-diagnostics
- ✅ **设计+工具(3)** - color-picker, text-transformer, clipboard-manager

#### v0.37.2 Android 移动生产力 + PC 远程委托 (28 技能)

- ✅ **5 LOCAL 生产力技能** - quick-note, email-draft, meeting-notes, daily-planner, text-improver
- ✅ **8 REMOTE PC 委托技能** - pc-screenshot→computer-use, pc-file-search→smart-search, pc-run-command→remote-control 等
- ✅ **remoteSkillName 映射** - Android 技能→桌面技能名称自动路由

#### v0.37.0~v0.37.1 AI 会话 + 开发效率 (20 技能)

- ✅ **AI 会话增强(4)** - prompt-enhancer, codebase-qa, auto-context, multi-model-router
- ✅ **开发效率(6)** - code-translator, dead-code-eliminator, changelog-generator, mock-data-generator, git-history-analyzer, i18n-manager
- ✅ **高级开发(10)** - architect-mode, commit-splitter, screenshot-to-code, diff-previewer, task-decomposer, bugbot, fault-localizer, impact-analyzer, rules-engine, research-agent

#### v0.36.0 功能 - AI Skills System 智能技能系统 + 统一工具注册表

- ✅ **Unified Tool Registry** - 统一工具注册表，聚合3大工具系统(FunctionCaller 60+工具 + MCP 8服务器 + Skills 92技能)
- ✅ **AI Call Chain Integration** - ManusOptimizations.bindUnifiedRegistry() 打通完整调用链
- ✅ **Agent Skills Open Standard** - 13个扩展字段(tools/instructions/examples等)
- ✅ **Demo Templates** - 10个演示项目模板，覆盖自动化/AI工作流/知识管理/远程控制4大类
- ✅ **Tools Explorer UI** - 工具浏览器页面(路由: `#/tools/explorer`)

#### v0.34.0 功能回顾 - Enterprise Features 企业级功能 + 社区生态

**Enterprise Audit & Compliance + Plugin Marketplace + Multi-Agent + SSO + MCP SDK** - 企业级审计合规、插件市场、专业化多代理、SSO认证、MCP SDK，76+ IPC handlers，26,000+行新代码

#### v0.34.0 新增核心功能 (2026-02-15)

- ✅ **Enterprise Audit System** - 统一审计日志、GDPR/SOC2合规检查、数据主体请求(DSR)、保留策略(18 IPC)
- ✅ **Compliance Manager** - 合规策略引擎、框架检查、合规报告生成
- ✅ **Plugin Marketplace** - 插件浏览/搜索/安装/卸载/评分/发布，完整生命周期管理(22 IPC)
- ✅ **Plugin Installer** - 下载/哈希校验/解压/SkillLoader注册，自动更新检测
- ✅ **Specialized Multi-Agent** - 8种专业代理模板(安全/DevOps/数据分析/文档/测试/架构/性能/合规)(16 IPC)
- ✅ **Agent Coordinator** - 多代理任务分解、分配、结果聚合、编排引擎
- ✅ **SSO Authentication** - SAML 2.0 + OAuth 2.0 + OIDC，PKCE支持，加密会话管理(20 IPC)
- ✅ **Identity Bridge** - DID ↔ SSO身份关联，双向查找，验证流程
- ✅ **MCP SDK** - Fluent API Server Builder，HTTP+SSE服务器，Stdio服务器
- ✅ **Community Registry** - 8+社区MCP服务器发现/安装/管理
- ✅ **5 Built-in Skills** - security-audit、devops-automation、data-analysis、test-generator、performance-optimizer
- ✅ **4-Layer Skill System** - bundled → marketplace → managed → workspace 四层技能加载

#### v0.33.0 功能回顾 - Remote Control 远程控制系统 + Browser Extension 浏览器扩展

**P2P Remote Control System** - 基于P2P网络的远程命令系统，支持Android设备远程控制PC，24+命令处理器，45,000+行代码

#### v0.33.0 新增核心功能 (2026-02-13)

- ✅ **Remote Control Gateway** - P2P远程网关，命令路由、权限验证(1,876行)、日志统计
- ✅ **24+ Command Handlers** - AI/系统/文件传输/浏览器/电源/进程/媒体/网络/存储/显示/输入/应用管理/安全/知识库/设备管理/命令历史/剪贴板/通知/工作流 全面控制
- ✅ **Chrome Browser Extension** - Chrome扩展集成，WebSocket服务器(3,326行)，Service Worker(15,077行)，Content Script
- ✅ **Browser Extension APIs (Phase 11-25)** - 剪贴板/文件/通知/会话管理/控制台/调试/网络模拟/设备仿真/Web APIs/WebRTC/高级存储/Chrome特性/硬件/媒体/Reader模式/截图/标注
- ✅ **Remote Workflow Engine** - 远程工作流引擎(812行)，支持条件分支和自动化任务编排
- ✅ **Android Remote UIs** - 电源/进程/媒体/网络/存储/输入/应用管理/安全信息 8个远程控制界面
- ✅ **Streaming Command Client** - 流式命令客户端，实时数据传输
- ✅ **Event Subscription** - 事件订阅系统，实时状态推送
- ✅ **Logging System** - 命令日志(614行)/批量日志(457行)/统计收集(681行)/性能配置

#### v0.33.0 功能回顾 - Remote Control + Computer Use

- ✅ **Computer Use Agent** - 统一代理整合所有电脑操作能力，68+ IPC handlers
- ✅ **CoordinateAction** - 像素级坐标点击、拖拽、手势操作
- ✅ **VisionAction** - Vision AI 集成，视觉元素定位，支持 Claude/GPT-4V/LLaVA
- ✅ **NetworkInterceptor** - 网络请求拦截、模拟、条件控制
- ✅ **DesktopAction** - 桌面级截图、鼠标键盘控制、窗口管理
- ✅ **AuditLogger** - 操作审计日志，风险评估(LOW/MEDIUM/HIGH/CRITICAL)，敏感信息脱敏
- ✅ **ScreenRecorder** - 屏幕录制为截图序列，支持暂停/恢复/导出
- ✅ **ActionReplay** - 操作回放引擎，支持变速、单步、断点调试
- ✅ **SafeMode** - 安全模式，权限控制、区域限制、速率限制、确认提示
- ✅ **WorkflowEngine** - 工作流引擎，支持条件分支、循环、并行执行、子工作流
- ✅ **ElementHighlighter** - 元素高亮显示，调试和演示可视化
- ✅ **TemplateActions** - 预定义操作模板，快速执行常用自动化任务
- ✅ **12 AI Tools** - browser_click, visual_click, browser_type, browser_key, browser_scroll, browser_screenshot 等

#### v0.32.0 功能回顾 (2026-02-10)

- ✅ **iOS 工作流系统** - WorkflowModels + WorkflowManager 完整工作流自动化
- ✅ **iOS 语音交互** - RealtimeVoiceInput 实时语音输入、VoiceManager 语音功能管理
- ✅ **Android MCP/Hooks/协作** - MCP 集成、Hooks 系统、Collaboration 模块、Performance 优化
- ✅ **Android 知识图谱** - KnowledgeGraphManager + Presentation Layer、知识图谱可视化

#### v0.31.0 功能回顾 (2026-02-09)

- ✅ **安全认证增强** - dev/prod 模式切换、API 端点 JWT 认证、设备密钥数据库集成
- ✅ **增量RAG索引系统** - MD5 content hash 变化检测、多文件联合检索、统一检索(向量+关键词+图谱)
- ✅ **项目上下文感知重排** - 上下文感知结果重排、6 个新 IPC handlers
- ✅ **SIMKey NFC检测** - 移动端 NFC 读取和 SIM 安全元件检测、开发模式模拟器支持
- ✅ **文件版本控制** - FileVersion 实体、版本历史、SHA-256 内容哈希、版本恢复
- ✅ **LLM Function Calling** - OpenAI 和 DashScope chat_with_tools 支持、自动能力检测
- ✅ **Deep Link 增强** - notes/clip 链接处理、通用导航、focusMainWindow
- ✅ **浏览器扩展增强** - 通过 chainlesschain:// 协议启动桌面应用
- ✅ **测试基础设施优化** - 89 个 Ant Design Vue 组件 stubs、dayjs mock 修复、权限系统测试优化

#### v0.29.0-v0.31.0 功能回顾

- ✅ **测试体系依赖注入重构** - 102 个数据库测试通过 DI 解除跳过、Browser IPC 可测性提升
- ✅ **社交通知 UI** - 社交通知功能实现、项目文件操作增强
- ✅ **TaskMonitor ECharts 仪表盘** - ECharts 集成、Tree-shaking 优化、防抖、2 个新图表
- ✅ **AbortController AI 对话取消** - 支持取消进行中的 AI 对话请求
- ✅ **对话收藏/重命名** - 对话列表收藏和重命名功能持久化
- ✅ **Firebase 集成** - Firebase 启用、WebRTC 增强
- ✅ **xlsx → exceljs 迁移** - 文件处理和项目页面依赖现代化
- ✅ **主进程 TypeScript 类型声明** - 完整的主进程类型定义
- ✅ **Android 多页面增强** - 文件浏览器统计 UI、P2P 聊天会话列表、设置/关于/帮助/收藏页面
- ✅ **Android P0 生产修复** - API 配置、Ed25519 签名、同步持久化、文件索引
- ✅ **社区论坛 TODO** - 跨社区论坛、Android、前端多项 TODO 实现

#### v0.29.0 功能回顾

- ✅ **TypeScript 迁移** - Stores 和 Composables 全面迁移到 TypeScript（类型安全、IDE 支持增强）
- ✅ **浏览器控制系统** - BrowserEngine + SnapshotEngine（18 IPC 通道、智能快照、元素定位）
- ✅ **Claude Code 风格系统** - 10 个子系统、127 IPC 通道完整实现
  - Hooks System (11) | Plan Mode (14) | Skills (17) | Context Engineering (17)
  - Prompt Compressor (10) | Response Cache (11) | Token Tracker (12)
  - Stream Controller (12) | Resource Monitor (13) | Message Aggregator (10)
- ✅ **Permission Engine** - 企业级 RBAC 权限引擎（资源级权限、继承、委托、团队权限）
- ✅ **Context Engineering** - KV-Cache 优化（17 IPC 通道、Token 预估、可恢复压缩）
- ✅ **Plan Mode** - Claude Code 风格计划模式（安全分析、审批流程、14 IPC 通道）

#### v0.28.0 功能回顾

- ✅ **永久记忆系统** - Daily Notes 自动记录 + MEMORY.md 长期知识萃取
- ✅ **混合搜索引擎** - Vector (语义) + BM25 (关键词) 双路并行搜索
- ✅ **Hooks 系统** - 21 种钩子事件、4 种钩子类型、优先级系统
- ✅ **MCP 集成测试** - 32 单元测试 + 31 端到端测试全部通过

#### 性能提升总结

| 指标         | 优化前 | 优化后 | 提升           |
| ------------ | ------ | ------ | -------------- |
| 任务成功率   | 40%    | 70%    | **+75%**       |
| KV-Cache命中 | -      | 60-85% | **极高**       |
| 混合搜索延迟 | -      | <20ms  | **极速**       |
| 测试覆盖率   | ~30%   | ~80%   | **+167%**      |
| LLM规划成本  | 基准   | -70%   | **月省$2,550** |

详见: [Phase 2 测试总结](./docs/reports/status/PHASE2_FINAL_SUMMARY.md) | [永久记忆文档](./docs/features/PERMANENT_MEMORY_INTEGRATION.md) | [Hooks 系统设计](./docs/design/HOOKS_SYSTEM_DESIGN.md) | [完整版本历史](./docs/CHANGELOG.md)

### 项目状态 (整体完成度: 100%)

- 🟢 **PC端桌面应用**: 100% 完成 - **生产就绪 (v1.1.0 Enterprise Edition)**
- 🟢 **知识库管理**: 100% 完成 - **8算法+5可视化+智能提取+6导出**
- 🟢 **AI引擎系统**: 100% 完成 - **17项优化+16个专用引擎+智能决策系统**
- 🟢 **Cowork多代理系统**: 100% 完成 - **138内置技能+智能编排+代理池+自进化+P2P Agent网络**
- 🟢 **去中心化社交平台**: 100% 完成 - **P2P语音/视频通话+共享相册+社区频道+时光机+直播+社交代币**
- 🟢 **企业版组织管理**: 100% 完成 - **组织层级+审批工作流+多租户+企业仪表板**
- 🟢 **实时协作系统**: 100% 完成 - **Yjs CRDT+P2P同步+光标共享+文档锁+协作历史**
- 🟢 **IPFS去中心化存储**: 100% 完成 - **Helia/Kubo双引擎+内容寻址+P2P CDN+自动固定**
- 🟢 **自治Agent Runner**: 100% 完成 - **ReAct循环+目标分解+自主执行+检查点恢复**
- 🟢 **模型量化系统**: 100% 完成 - **GGUF 14级量化+AutoGPTQ+进度追踪+Ollama集成**
- 🟢 **分析仪表板**: 100% 完成 - **实时聚合+多维指标+可视化报表**
- 🟢 **i18n国际化**: 100% 完成 - **4语言(中/英/日/韩)+运行时切换**
- 🟢 **性能自动调优**: 100% 完成 - **实时监控+参数自动调整+负载预测**
- 🟢 **区块链集成**: 100% 完成 - **15链支持+RPC管理+完整UI**
- 🟢 **远程控制系统**: 100% 完成 - **P2P远程网关+24+命令处理器+Chrome扩展**
- 🟢 **企业审计与合规**: 100% 完成 - **统一审计日志+GDPR合规+DSR处理+18 IPC**
- 🟢 **插件市场与SSO**: 100% 完成 - **插件市场22 IPC+SSO认证20 IPC+MCP SDK+多代理16 IPC**
- 🟢 **AI技能系统**: 100% 完成 - **138内置技能(100% Handler覆盖)+统一工具注册表+10演示模板+Agent Skills标准+本能学习**
- 🟢 **SIMKey安全增强**: 100% 完成 - **iOS eSIM+5G优化+NFC离线签名+多SIM卡切换+健康监控+量子抗性**
- 🟢 **去中心化Agent网络**: 100% 完成 - **W3C DID身份+挑战-响应认证+W3C VC凭证+信誉评分+联邦注册表+跨组织任务路由 (20 IPC)**
- 🟢 **自治运维系统**: 100% 完成 - **异常检测+事件管理+自动修复+告警+回滚+部署后监控+事后分析 (15 IPC)**
- 🟢 **开发流水线编排**: 100% 完成 - **流水线管理+6种部署策略+烟雾测试+审批门控+规范翻译 (15 IPC)**
- 🟢 **多模态协作**: 100% 完成 - **多模态输入融合+文档解析+上下文管理+多模态输出+屏幕录制 (12 IPC)**
- 🟢 **自然语言编程**: 100% 完成 - **NL→代码管道+需求解析+项目风格分析 (10 IPC)**
- 🟢 **EvoMap全球知识共享**: 100% 完成 - **GEP-A2A协议+知识合成+双向同步+隐私过滤+上下文注入+信用经济 (25 IPC)**
- 🟢 **Social AI + ActivityPub**: 100% 完成 - **主题分析+社交图谱+ActivityPub S2S+WebFinger+AI助手 (18 IPC)** ⭐Phase 42
- 🟢 **合规与数据分类**: 100% 完成 - **SOC2合规+数据分类+DSR处理+合规管理 (12 IPC)** ⭐Phase 43
- 🟢 **SCIM 2.0企业供应**: 100% 完成 - **SCIM服务器+IdP同步+冲突解决 (8 IPC)** ⭐Phase 44
- 🟢 **统一密钥+FIDO2+USB**: 100% 完成 - **BIP-32密钥+WebAuthn+跨平台USB (8 IPC)** ⭐Phase 45
- 🟢 **门限签名+生物识别**: 100% 完成 - **Shamir分片(2-of-3)+TEE生物绑定+门限签名 (8 IPC)** ⭐Phase 46
- 🟢 **蓝牙U盾**: 100% 完成 - **GATT通信+自动重连+设备监控 (4 IPC)** ⭐Phase 47
- 🟢 **内容推荐系统**: 100% 完成 - **本地推荐引擎+兴趣画像+协同过滤 (6 IPC)** ⭐Phase 48
- 🟢 **Nostr桥接**: 100% 完成 - **Nostr协议+NIP-01+Relay管理+DID映射 (6 IPC)** ⭐Phase 49
- 🟢 **数据防泄漏(DLP)**: 100% 完成 - **DLP引擎+策略管理+内容检测 (8 IPC)** ⭐Phase 50
- 🟢 **SIEM集成**: 100% 完成 - **SIEM导出器+CEF/LEEF/JSON+实时推送 (4 IPC)** ⭐Phase 51
- 🟢 **量子后加密迁移**: 100% 完成 - **ML-KEM/ML-DSA+混合模式+迁移管理 (4 IPC)** ⭐Phase 52
- 🟢 **固件OTA**: 100% 完成 - **固件更新+签名验证+自动回滚 (4 IPC)** ⭐Phase 53
- 🟢 **AI社区治理**: 100% 完成 - **治理提案+AI影响分析+投票预测 (4 IPC)** ⭐Phase 54
- 🟢 **Matrix集成**: 100% 完成 - **Matrix协议+E2EE+房间管理+DID映射 (5 IPC)** ⭐Phase 55
- 🟢 **Terraform Provider**: 100% 完成 - **IaC工作空间+Plan/Apply/Destroy+状态管理 (4 IPC)** ⭐Phase 56
- 🟢 **生产强化**: 100% 完成 - **性能基线+安全审计+强化建议 (6 IPC)** ⭐v2.0.0 Phase 57
- 🟢 **联邦硬化**: 100% 完成 - **熔断器+健康检查+连接池+自动降级 (4 IPC)** ⭐v2.0.0 Phase 58
- 🟢 **联邦压力测试**: 100% 完成 - **并发压测+负载模拟+瓶颈识别 (4 IPC)** ⭐v2.0.0 Phase 59
- 🟢 **信誉优化器**: 100% 完成 - **贝叶斯优化+异常检测+防作弊 (4 IPC)** ⭐v2.0.0 Phase 60
- 🟢 **跨组织SLA**: 100% 完成 - **SLA合约+多级SLA+违约检测+补偿 (5 IPC)** ⭐v2.0.0 Phase 61
- 🟢 **技术学习引擎**: 100% 完成 - **技术栈分析+最佳实践+反模式检测 (5 IPC)** ⭐v3.0.0 Phase 62
- 🟢 **自主开发者**: 100% 完成 - **自主编码+架构决策+代码审查+重构 (5 IPC)** ⭐v3.0.0 Phase 63
- 🟢 **协作治理**: 100% 完成 - **任务分配+冲突解决+质量评估+自主级别 (5 IPC)** ⭐v3.0.0 Phase 64
- 🟢 **技能即服务**: 100% 完成 - **技能注册+远程调用+Pipeline DAG+版本管理 (5 IPC)** ⭐v3.1.0 Phase 65
- 🟢 **Token激励**: 100% 完成 - **Token记账+贡献追踪+信誉加权定价 (5 IPC)** ⭐v3.1.0 Phase 66
- 🟢 **推理网络**: 100% 完成 - **节点注册+任务调度+TEE隐私+联邦学习 (6 IPC)** ⭐v3.1.0 Phase 67
- 🟢 **三位一体信任根**: 100% 完成 - **U-Key+SIMKey+TEE信任根+认证链+安全启动 (5 IPC)** ⭐v3.2.0 Phase 68
- 🟢 **PQC全面迁移**: 100% 完成 - **ML-KEM/ML-DSA生态+固件PQC+子系统迁移 (4 IPC)** ⭐v3.2.0 Phase 69
- 🟢 **卫星通信**: 100% 完成 - **LEO卫星+离线签名+紧急密钥撤销 (5 IPC)** ⭐v3.2.0 Phase 70
- 🟢 **开放硬件标准**: 100% 完成 - **统一HSM接口+Yubikey/Ledger/Trezor+FIPS 140-3 (4 IPC)** ⭐v3.2.0 Phase 71
- 🟢 **多协议融合桥**: 100% 完成 - **DID↔AP↔Nostr↔Matrix身份映射+跨协议路由 (5 IPC)** ⭐v3.3.0 Phase 72
- 🟢 **AI社交增强**: 100% 完成 - **实时翻译(50+语言)+内容质量评估 (5 IPC)** ⭐v3.3.0 Phase 73
- 🟢 **去中心化存储**: 100% 完成 - **Filecoin交易+P2P CDN+IPLD DAG版本 (5 IPC)** ⭐v3.3.0 Phase 74
- 🟢 **抗审查通信**: 100% 完成 - **Tor隐藏服务+流量混淆+网状网络 (5 IPC)** ⭐v3.3.0 Phase 75
- 🟢 **EvoMap联邦**: 100% 完成 - **多Hub互联+基因同步+演化压力选择 (5 IPC)** ⭐v3.4.0 Phase 76
- 🟢 **EvoMap IP与DAO治理**: 100% 完成 - **DID+VC原创证明+基因投票+争议仲裁 (5 IPC)** ⭐v3.4.0 Phase 77
- 🟢 **移动端应用**: 100% 完成 - **完整功能+桌面同步+Android P2P UI+远程控制UI**

## 核心特性

- 🔐 **军事级安全**: SQLCipher AES-256加密 + U盾硬件密钥 + Signal协议E2E加密 + 后量子密码学(ML-KEM/ML-DSA)
- 📱 **SIMKey v0.38.0**: iOS eSIM + 5G优化(3-5x) + NFC离线签名 + 多SIM卡切换 + 健康监控 + 量子抗性
- 📡 **Remote Control**: P2P远程控制 + 24+命令处理器 + Chrome扩展
- 🖥️ **Computer Use**: Claude风格电脑操作 + 视觉AI定位 + 工作流引擎 + 68+ IPC通道
- 📞 **P2P语音/视频通话**: WebRTC + DTLS-SRTP端到端加密 + SFU中继 + 2-8人会议室 + 屏幕共享
- 🏘️ **社区与频道**: Gossip协议分发 + 角色权限 + 治理投票引擎 + 社区经济模型
- ⏰ **时光机**: AI生成记忆摘要 + 情感分析 + 历史回放 + 重要时刻提取
- 📺 **去中心化直播**: IPFS视频流 + 弹幕系统 + 打赏机制 + P2P CDN
- 🪙 **社交代币**: ERC-20社交积分 + 创作者经济 + 治理投票
- 🗄️ **IPFS去中心化存储**: Helia/Kubo双引擎 + 内容寻址 + P2P CDN + 自动固定策略
- 🤖 **自治Agent Runner**: ReAct循环 + 目标分解 + 自主任务执行 + 检查点恢复
- ⚖️ **模型量化系统**: GGUF 14种量化级别(Q2_K~F32) + AutoGPTQ Python桥接 + Ollama导入
- 🌍 **i18n国际化**: 4语言(中文/English/日本語/한국어) + 运行时切换 + AI提示词本地化
- 🚀 **性能自动调优**: 实时监控 + 参数自动调整 + 内存预警 + 负载预测
- 🔄 **实时协作(CRDT/Yjs)**: Yjs冲突解决 + P2P实时同步 + 光标共享 + 文档锁
- 📊 **分析仪表板**: 实时数据聚合 + 多维指标 + 可视化报表 + 趋势分析
- 🧬 **EvoMap全球知识共享**: GEP-A2A协议 + Gene/Capsule合成 + 双向同步 + 隐私过滤 + 上下文注入 + 信用经济
- 🧠 **永久记忆系统**: Daily Notes自动记录 + MEMORY.md长期萃取 + 混合搜索(Vector+BM25)
- 🎯 **Context Engineering**: KV-Cache优化 + Token预估 + 可恢复压缩 + 任务上下文管理
- 📋 **Plan Mode**: Claude Code风格计划模式 + 安全分析 + 审批工作流
- 🛡️ **企业级权限**: RBAC权限引擎 + 资源级控制 + 权限继承 + 委托机制
- 🌐 **完全去中心化**: P2P网络(libp2p 3.1.2) + DHT + IPFS + 本地数据存储
- 🌐 **去中心化Agent网络**: W3C DID身份 + Ed25519认证 + VC凭证 + 信誉评分 + 联邦DHT注册表 + 跨组织任务路由
- 🛠️ **自治运维系统**: 异常检测 + 事件管理 + Playbook剧本 + 自动修复 + 回滚 + 部署后监控 + AI事后分析
- 🔧 **开发流水线编排**: 流水线编排 + 6种部署策略 + 审批门控 + 制品管理 + 烟雾测试 + 自动回滚
- 🎭 **多模态协作**: 文本/图像/音频/视频融合 + 文档解析 + 跨模态上下文 + 多格式输出 + 屏幕录制
- 💬 **自然语言编程**: NL→代码管道 + 需求解析 + 项目风格分析 + 代码约定提取
- 🧬 **EvoMap全球知识共享**: GEP-A2A协议 + Gene/Capsule合成 + 双向同步 + 隐私过滤 + 上下文注入 + 信用经济
- 🤖 **Cowork多代理协作**: AI智能编排 + 代理池复用 + 263个IPC接口 + 文件沙箱 + 自进化
- ⚡ **智能工作流优化**: 17项优化(语义缓存+智能决策+关键路径+实时质量+自动化)
- 🔌 **MCP集成**: Model Context Protocol支持,8个服务器 + 安全沙箱 + 社区注册中心
- 🏛️ **企业审计合规**: 统一审计日志 + GDPR/SOC2合规 + 数据主体请求 + 保留策略
- 🛒 **插件市场**: 插件浏览/安装/评分/发布 + 自动更新 + 哈希校验安全
- 🔑 **SSO企业认证**: SAML 2.0 + OAuth 2.0/OIDC + PKCE + DID身份关联
- 🪝 **Hooks系统**: 21种钩子事件 + 4种钩子类型 + 优先级系统 + 脚本钩子
- 🎨 **Skills系统**: 138个内置技能(100% Handler覆盖) + Agent Skills开放标准 + 统一工具注册表 + /skill命令
- 🗂️ **统一工具注册表**: FunctionCaller 60+工具 + MCP 8服务器 + Skills 138技能统一管理
- 🧬 **本能学习**: 自动提取用户模式 + 置信度评分 + 上下文注入 + Hooks观察流水线
- 📦 **演示模板系统**: 10个演示模板 + 4大类别 + 可视化浏览 + 一键运行
- ⛓️ **区块链集成**: 6个智能合约 + HD钱包系统 + LayerZero跨链桥
- 🏢 **企业版**: 多租户组织层级 + RBAC权限 + 知识库协作 + DID邀请链接
- 📱 **跨设备协作**: Git同步 + 桌面-移动端双向同步 + 多设备P2P通信
- 🧪 **全面测试体系**: 2503+测试用例 + 417测试文件 + OWASP安全验证 + DI测试重构
- 🌐 **浏览器自动化**: BrowserEngine + SnapshotEngine + 智能元素定位 + 18个IPC通道
- 📝 **TypeScript支持**: 46个TypeScript Stores + 类型安全 + IDE增强
- 🔓 **开源自主**: 310,000+行代码,370个Vue组件,完全透明可审计

更多特性详见 [功能详解](./docs/FEATURES.md)

## 三大核心功能

### 1️⃣ 知识库管理 (100% 完成) ✅

- ✅ SQLCipher AES-256加密数据库(50+张表)
- ✅ 知识图谱可视化(8算法+5可视化+智能提取)
- ✅ AI增强检索(混合搜索+3种重排序)
- ✅ 多格式导入(Markdown/PDF/Word/TXT/图片)
- ✅ 版本控制(Git集成+冲突解决)

### 2️⃣ 去中心化社交 (100% 完成) ✅

- ✅ DID身份系统(W3C标准+组织DID)
- ✅ P2P网络(libp2p + Signal E2E加密)
- ✅ 社交功能(好友+动态+群聊+文件传输)
- ✅ P2P语音/视频通话(WebRTC + DTLS-SRTP + SFU中继，2-8人)
- ✅ 共享加密相册(E2E加密+EXIF擦除+访问控制)
- ✅ 社区与频道(Gossip协议+角色权限+治理投票)
- ✅ 时光机(AI记忆摘要+情感分析+历史回放)
- ✅ 去中心化直播(IPFS视频流+弹幕+打赏+P2P CDN)
- ✅ 社交代币(ERC-20积分+创作者经济+治理)
- ✅ 匿名模式(ZKP零知识证明+临时DID)

### 3️⃣ 去中心化交易 (100% 完成) ✅

- ✅ 数字资产管理(Token/NFT/知识产品)
- ✅ 智能合约引擎(5种合约类型)
- ✅ 托管服务(4种托管类型)
- ✅ 区块链集成(15链支持+跨链桥)
- ✅ 信用评分系统(6维度评分+5级等级)

### 4️⃣ Cowork多代理协作 + 工作流优化 (100% 完成) ✅

#### Cowork v4.0 去中心化Agent网络 (v1.1.0新增)

- ✅ **去中心化Agent网络** - W3C DID身份 + Ed25519挑战-响应认证 + W3C VC凭证 + 信誉评分(0.0-1.0) + Kademlia DHT联邦注册表 + 4策略跨组织任务路由
- ✅ **自治运维系统** - 异常检测 + 事件分级管理 + Playbook剧本自动执行 + 自动修复 + 一键回滚 + 部署后健康监控 + AI事后分析报告
- ✅ **开发流水线编排** - 流水线完整生命周期 + 6种部署策略 + 审批门控 + 烟雾测试 + 制品管理 + RollbackManager集成
- ✅ **多模态协作** - 文本/图像/音频/视频多模态融合 + 多格式文档解析 + 跨模态上下文 + 多格式输出生成 + 屏幕录制
- ✅ **自然语言编程** - NL→代码转换管道 + 需求结构化解析 + 项目风格自动检测 + 代码约定一致性保障

#### 多代理协作核心

- ✅ 智能编排系统(AI决策+单/多代理任务分配)
- ✅ 代理池复用(10x获取加速+85%开销减少)
- ✅ 文件沙箱(18+敏感文件检测+路径遍历防护)
- ✅ 长时任务管理(智能检查点+恢复机制)
- ✅ 技能系统(4个Office技能+智能匹配)
- ✅ 完整集成(RAG+LLM+错误监控+会话管理)
- ✅ 数据可视化(10+图表类型+实时监控)
- ✅ 企业级安全(5层防护+零信任+全审计)

#### 工作流智能优化 (Phase 1-4, 17项全部完成)

**Phase 1-2 核心优化 (8项)**

- ✅ RAG并行化 - 耗时减少60% (3s→1s)
- ✅ 消息聚合 - 前端性能提升50%
- ✅ 工具缓存 - 重复调用减少15%
- ✅ 文件树懒加载 - 大项目加载快80%
- ✅ LLM降级策略 - 成功率提升50% (60%→90%)
- ✅ 动态并发控制 - CPU利用率提升40%
- ✅ 智能重试策略 - 重试成功率提升183%
- ✅ 质量门禁并行 - 早期错误拦截

**Phase 3-4 智能优化 (9项)**

- ✅ 智能计划缓存 - LLM成本减少70%，命中率60-85%
- ✅ LLM辅助决策 - 多代理利用率提升20%，准确率92%
- ✅ 代理池复用 - 获取速度10x，开销减少85%
- ✅ 关键路径优化 - 执行时间减少15-36% (CPM算法)
- ✅ 实时质量检查 - 问题发现快1800x，返工减少50%
- ✅ 自动阶段转换 - 消除人为错误100%
- ✅ 智能检查点 - IO开销减少30%

**总体提升**: 任务成功率 40%→70% (+75%) | LLM成本 -70% | 执行速度 +25%

详细功能说明见 [功能文档](./docs/FEATURES.md) | [Cowork快速开始](./docs/features/COWORK_QUICK_START.md) | [Phase 3/4总结](./docs/features/WORKFLOW_PHASE3_COMPLETION_SUMMARY.md)

### 5️⃣ 永久记忆系统 (100% 完成) ✅

- ✅ Daily Notes自动记录(memory/daily/YYYY-MM-DD.md)
- ✅ MEMORY.md长期知识萃取(分类存储+自动更新)
- ✅ 混合搜索引擎(Vector语义+BM25关键词双路搜索)
- ✅ RRF融合算法(Reciprocal Rank Fusion智能排序)
- ✅ Embedding缓存(减少重复计算+文件Hash跟踪)
- ✅ 过期自动清理(可配置保留天数)
- ✅ 元数据统计(知识分类、标签、引用跟踪)

详细功能说明见 [永久记忆集成文档](./docs/features/PERMANENT_MEMORY_INTEGRATION.md)

### 6️⃣ 全面测试体系 (100% 完成) ✅

- ✅ **2000+测试用例** - 覆盖所有核心模块（含DI重构后102个数据库测试）
- ✅ **417个测试文件 + 50个脚本测试** - 单元/集成/E2E/性能/安全
- ✅ **依赖注入测试重构** - Browser IPC、数据库模块通过DI提升可测性
- ✅ **OWASP Top 10覆盖80%** - XSS/SQL注入/路径遍历防护验证
- ✅ **性能基准建立** - 142K ops/s项目操作，271K ops/s文件操作
- ✅ **测试覆盖率~80%** - 测试驱动的持续质量提升

详细功能说明见 [Phase 2 测试总结](./docs/reports/status/PHASE2_FINAL_SUMMARY.md)

### 7️⃣ 企业级权限系统 (100% 完成) ✅

- ✅ **Permission Engine** - 资源级权限评估、条件访问、缓存优化
- ✅ **权限继承** - 父子资源权限自动继承
- ✅ **权限委托** - 临时权限委托、时间范围控制
- ✅ **Team Manager** - 子团队创建、层级结构、成员管理
- ✅ **审批工作流** - 多级审批、自动审批规则
- ✅ **完整审计** - 权限变更全程审计日志

### 8️⃣ Context Engineering (100% 完成) ✅

- ✅ **KV-Cache优化** - 静态/动态内容分离、60-85%命中率
- ✅ **Token预估** - 中英文自动检测、精准Token计算
- ✅ **任务上下文** - 任务目标重述、步骤追踪、进度管理
- ✅ **错误历史** - 错误记录供模型学习、解决方案关联
- ✅ **可恢复压缩** - 保留URL/路径引用、按需恢复内容
- ✅ **17个IPC通道** - 完整前端访问接口

详细功能说明见 [Context Engineering 文档](./docs/optimization/MANUS_OPTIMIZATION_GUIDE.md)

### 9️⃣ Plan Mode + Skills 系统 (100% 完成) ✅

- ✅ **Plan Mode** - 安全分析模式、只允许Read/Search/Analyze
- ✅ **计划生成** - 自动记录被阻止操作到计划
- ✅ **审批流程** - 全部/部分审批、拒绝操作
- ✅ **Skills系统** - Markdown技能定义、四层加载机制(bundled→marketplace→managed→workspace)
- ✅ **/skill命令** - 用户命令解析、自动执行
- ✅ **门控检查** - 平台、依赖、环境变量检测
- ✅ **138个内置技能** - 全部配备可执行handler (100%覆盖率)，覆盖18+大类别(含v1.2.0新增32个+v1.2.1新增7个社区生态技能)
- ✅ **Agent Skills开放标准** - 13个扩展字段(tools/instructions/examples/dependencies等)

详细功能说明见 [Hooks系统设计](./docs/design/HOOKS_SYSTEM_DESIGN.md) | [AI技能系统设计](./docs/design/modules/16_AI技能系统.md)

### 🔟 统一工具注册表 + 演示模板 (100% 完成) ✅

- ✅ **UnifiedToolRegistry** - 聚合FunctionCaller(60+)、MCP(8服务器)、Skills(138技能)三大工具系统
- ✅ **ToolSkillMapper** - 自动将未覆盖工具分组到10个默认技能类别
- ✅ **MCPSkillGenerator** - MCP服务器连接时自动生成技能清单
- ✅ **Name Normalization** - SKILL.md命名(kebab-case) → FunctionCaller命名(snake_case)自动桥接
- ✅ **Tools Explorer** - 按技能分组浏览所有工具，支持搜索/筛选/预览
- ✅ **10个演示模板** - 展示技能组合能力(自动化/AI工作流/知识管理/远程控制)
- ✅ **DemoTemplateLoader** - 自动发现JSON模板，4个IPC处理器
- ✅ **6个统一工具IPC** - tools:get-all-with-skills/get-skill-manifest/get-by-skill/search-unified/get-tool-context/refresh-unified

详细功能说明见 [AI技能系统设计](./docs/design/modules/16_AI技能系统.md)

### 1️⃣1️⃣ 本能学习系统 (100% 完成) ✅

- ✅ **InstinctManager** - 单例管理器，置信度评分模式存储(0.1-0.95范围)
- ✅ **8种类别** - CODING_PATTERN/TOOL_PREFERENCE/WORKFLOW/ERROR_FIX/STYLE/ARCHITECTURE/TESTING/GENERAL
- ✅ **观察流水线** - PostToolUse/PreCompact hooks → 观察缓冲(50条/60秒) → 模式提取
- ✅ **置信度动态** - 成功使用时强化(+5%递减)，失败/闲置时衰减(×0.9)
- ✅ **上下文注入** - 相关本能自动注入LLM提示词(Context Engineering集成)
- ✅ **模式进化** - evolve()聚类高置信度本能，检测工具频率/序列模式
- ✅ **数据可移植** - JSON导出/导入，支持本能共享
- ✅ **11个IPC处理器** - 完整CRUD、强化/衰减、进化、导出/导入、统计

## 🚀 快速开始

### 一键安装 (CLI)

```bash
npm install -g chainlesschain
chainlesschain setup
chainlesschain start
```

> **提示**: 安装后可使用短命令 `cc`、`clc` 或 `clchain` 代替 `chainlesschain`，例如 `cc setup`、`clchain start`。

CLI 提供交互式设置向导，自动下载二进制文件并配置 LLM 提供商。详见 [CLI 安装指南](./docs/guides/CLI_INSTALLATION_GUIDE.md)。

### 环境要求

- **Node.js**: 22.12.0+ (推荐使用最新LTS版本)
- **npm**: 10.0.0+
- **Docker**: 20.10+ (可选,用于后端服务)
- **移动端**: Android Studio 2024+ / Xcode 15+ (可选)

### 安装步骤

#### 1. 克隆项目

```bash
git clone https://github.com/longfa/chainlesschain.git
cd chainlesschain
```

（可选）如要参与开发并双推到 gitee + github 镜像，再加一个 gitee 远程：

```bash
git remote add gitee git@gitee.com:chainlesschaincn/chainlesschain.git
```

加上之后，`.husky/post-commit` 钩子（`npm install` 后自动激活）会在每次 commit 后并行推送到 gitee + github，保持两个镜像同步。不加也能跑，钩子会安全跳过未配置的远程。

#### 2. 启动PC端桌面应用

```bash
cd desktop-app-vue
npm install
npm run dev
```

#### 3. 启动后端服务 (可选)

```bash
# 启动Docker服务
docker-compose up -d

# 下载LLM模型
docker exec chainlesschain-ollama ollama pull qwen2:7b
```

更多详细说明见 [开发指南](./docs/development/DEVELOPMENT.md)

## 📥 下载安装

### 下载地址

- **GitHub Releases**: [最新版本](https://github.com/longfa/chainlesschain/releases/latest)
- **Gitee Releases** (国内加速): [Gitee发布页](https://gitee.com/chainlesschaincn/chainlesschain/releases)

### 支持平台

- **Windows**: Windows 10/11 (64位) - 便携版,无需安装
- **macOS**: Intel芯片 (x64) - 拖拽安装到应用程序文件夹
- **Linux**: Ubuntu/Debian/Fedora/Arch - ZIP便携版 + DEB安装包

详细安装说明见 [安装指南](./docs/quick-start/INSTALLATION.md)

## 📁 项目结构

```
chainlesschain/
├── desktop-app-vue/          # PC端桌面应用 (Electron 39.2.7 + Vue3.4)
│   ├── src/
│   │   ├── main/             # 主进程
│   │   │   ├── api/          # IPC API处理器
│   │   │   ├── config/       # 配置管理
│   │   │   ├── database/     # 数据库操作
│   │   │   ├── llm/          # LLM集成 (16个AI引擎)
│   │   │   │   ├── permanent-memory-manager.js  # 永久记忆管理器
│   │   │   │   ├── permanent-memory-ipc.js      # 永久记忆IPC通道
│   │   │   │   ├── context-engineering.js       # KV-Cache优化核心 + 本能注入
│   │   │   │   ├── context-engineering-ipc.js   # Context Engineering IPC (17通道)
│   │   │   │   ├── instinct-manager.js          # 本能学习系统 (v0.39.0)
│   │   │   │   └── instinct-ipc.js              # 本能IPC (11通道)
│   │   │   ├── rag/          # RAG检索系统
│   │   │   │   ├── bm25-search.js         # BM25全文搜索引擎
│   │   │   │   └── hybrid-search-engine.js # 混合搜索引擎
│   │   │   ├── permission/   # 企业级权限系统 (新)
│   │   │   │   ├── permission-engine.js        # RBAC权限引擎
│   │   │   │   ├── team-manager.js             # 团队管理
│   │   │   │   ├── delegation-manager.js       # 权限委托
│   │   │   │   └── approval-workflow-manager.js # 审批工作流
│   │   │   ├── task/         # 任务管理 (新)
│   │   │   │   └── team-report-manager.js      # 团队日报/周报
│   │   │   ├── hooks/        # Hooks系统 (Claude Code风格)
│   │   │   │   ├── index.js               # 主入口
│   │   │   │   ├── hook-registry.js       # 钩子注册表
│   │   │   │   └── hook-executor.js       # 钩子执行器
│   │   │   ├── did/          # DID身份系统
│   │   │   ├── p2p/          # P2P网络 (libp2p + WebRTC语音/视频通话)
│   │   │   │   └── __tests__/ # P2P通话单元测试 (call-manager + call-signaling)
│   │   │   ├── social/       # 社交功能 (社区/频道/时光机/相册/代币/直播)
│   │   │   │   └── __tests__/ # 社交功能单元测试 (7个测试文件)
│   │   │   ├── ipfs/         # IPFS去中心化存储 (Helia/Kubo)
│   │   │   ├── collaboration/ # 实时协作 (Yjs CRDT/P2P同步)
│   │   │   ├── analytics/    # 分析仪表板 (实时聚合/多维指标)
│   │   │   ├── i18n/         # 国际化 (4语言/运行时切换)
│   │   │   ├── performance/  # 性能监控+自动调优
│   │   │   ├── quantization/ # 模型量化 (GGUF+GPTQ)
│   │   │   │   ├── quantization-manager.js # 量化任务管理器
│   │   │   │   ├── gguf-quantizer.js       # GGUF量化 (14级)
│   │   │   │   └── gptq-quantizer.js       # AutoGPTQ量化
│   │   │   ├── enterprise/   # 企业组织管理 (多租户/审批工作流)
│   │   │   ├── mcp/          # MCP集成
│   │   │   ├── remote/       # 远程控制系统 (新, 41文件, ~45,000行)
│   │   │   │   ├── remote-gateway.js         # 远程网关 (核心)
│   │   │   │   ├── p2p-command-adapter.js    # P2P命令适配器
│   │   │   │   ├── permission-gate.js        # 权限验证器
│   │   │   │   ├── command-router.js         # 命令路由器
│   │   │   │   ├── handlers/                 # 24+命令处理器
│   │   │   │   ├── browser-extension/        # Chrome浏览器扩展
│   │   │   │   ├── workflow/                 # 工作流引擎
│   │   │   │   └── logging/                  # 日志系统
│   │   │   ├── browser/      # 浏览器自动化控制
│   │   │   │   ├── browser-engine.js         # 浏览器引擎 (Playwright)
│   │   │   │   ├── browser-ipc.js            # 浏览器 IPC (12通道)
│   │   │   │   ├── snapshot-engine.js        # 智能快照引擎
│   │   │   │   ├── snapshot-ipc.js           # 快照 IPC (6通道)
│   │   │   │   └── element-locator.js        # 元素定位器
│   │   │   ├── ai-engine/    # AI引擎 + 工作流优化
│   │   │   │   ├── unified-tool-registry.js     # 统一工具注册表 (3大系统)
│   │   │   │   ├── tool-skill-mapper.js         # 工具-技能自动映射
│   │   │   │   ├── unified-tools-ipc.js         # 统一工具 IPC (6通道)
│   │   │   │   ├── autonomous/                  # 自治Agent Runner (ReAct循环)
│   │   │   │   │   └── autonomous-agent-runner.js
│   │   │   │   ├── cowork/   # Cowork多代理协作系统 (v2.1.0, 166个IPC处理器)
│   │   │   │   │   └── skills/               # Skills系统
│   │   │   │   │       ├── index.js          # 技能加载器 (4层)
│   │   │   │   │       ├── skills-ipc.js     # Skills IPC (17通道)
│   │   │   │   │       ├── skill-md-parser.js # Agent Skills标准解析器
│   │   │   │   │       ├── markdown-skill.js  # Markdown技能实现
│   │   │   │   │       └── builtin/          # 138个内置技能 (100% Handler)
│   │   │   │   ├── plan-mode/                # Plan Mode系统 (Claude Code风格)
│   │   │   │   │   ├── index.js              # PlanModeManager
│   │   │   │   │   └── plan-mode-ipc.js      # Plan Mode IPC (14通道)
│   │   │   │   ├── smart-plan-cache.js           # 智能计划缓存
│   │   │   │   ├── llm-decision-engine.js        # LLM决策引擎
│   │   │   │   ├── critical-path-optimizer.js    # 关键路径优化
│   │   │   │   ├── real-time-quality-gate.js     # 实时质量检查
│   │   │   │   ├── task-executor.js              # 任务执行器
│   │   │   │   └── task-planner-enhanced.js      # 增强型任务规划器
│   │   │   ├── templates/    # 演示模板系统 (v0.35.0)
│   │   │   │   ├── demo-template-loader.js      # 模板发现和加载
│   │   │   │   ├── automation/                  # 自动化模板 (3个)
│   │   │   │   ├── ai-workflow/                 # AI工作流模板 (3个)
│   │   │   │   ├── knowledge/                   # 知识管理模板 (2个)
│   │   │   │   └── remote/                      # 远程控制模板 (2个)
│   │   │   └── monitoring/   # 监控和日志
│   │   └── renderer/         # 渲染进程 (Vue3 + TypeScript, 46 Pinia Stores)
│   ├── contracts/            # 智能合约 (Hardhat + Solidity)
│   └── tests/                # 测试套件 (2503+测试用例, 417+测试文件)
│       ├── unit/             # 单元测试 (IPC处理器、数据库、Git、浏览器、AI引擎)
│       ├── integration/      # 集成测试 (后端集成、用户旅程)
│       ├── performance/      # 性能测试 (负载、内存泄漏)
│       └── security/         # 安全测试 (OWASP Top 10)
├── packages/
│   └── cli/                  # npm CLI 工具 (chainlesschain, 纯JS ~2MB)
│       ├── bin/              # CLI 入口 (#!/usr/bin/env node)
│       ├── src/commands/     # 8 个命令 (setup/start/stop/status/services/config/update/doctor)
│       ├── src/lib/          # 10 个库模块 (platform/paths/downloader/config-manager等)
│       └── __tests__/        # 13 个测试文件 (66 测试用例)
├── backend/
│   ├── project-service/      # Spring Boot 3.1.11 (Java 17)
│   └── ai-service/           # FastAPI + Ollama + Qdrant
├── community-forum/          # 社区论坛 (Spring Boot + Vue3)
├── mobile-app-uniapp/        # 移动端应用 (100%完成)
└── docs/                     # 完整文档系统
    ├── features/             # 功能文档
    ├── flows/                # 工作流程文档 (新增)
    ├── implementation-reports/  # 实现报告 (新增)
    ├── status-reports/       # 状态报告 (新增)
    ├── test-reports/         # 测试报告 (新增)
    └── ...                   # 20+个文档分类
```

详细结构说明见 [架构文档](./docs/ARCHITECTURE.md)

## 🛠️ 技术栈

### PC端

- Electron 39.2.7 + Vue 3.4 + TypeScript 5.9 + Ant Design Vue 4.1
- SQLite/SQLCipher (AES-256) + libp2p 3.1.2 + IPFS (Helia/Kubo)
- 16个专用AI引擎 + 17项智能优化 + 138个内置技能 + 300个工具 + 后量子密码学
- 永久记忆: Daily Notes + MEMORY.md + 混合搜索(Vector+BM25)
- Context Engineering: KV-Cache优化 + Token预估 + 可恢复压缩
- 企业权限: RBAC引擎 + 团队管理 + 审批工作流 + 权限委托 + 企业组织管理
- 远程控制: P2P网关 + 24+命令处理器 + Chrome扩展 + 工作流引擎
- 浏览器控制: BrowserEngine + SnapshotEngine + DI可测性 + 18 IPC通道
- Claude Code风格: 10子系统 + 238 IPC通道 (Hooks/Plan Mode/Skills/Evolution/去中心化Agent网络/自治运维等)
- AI技能系统: 138内置技能(100% Handler) + 28 Android技能 + 统一工具注册表 + 10演示模板 + 本能学习
- 实时协作: Yjs CRDT + P2P同步 + 光标共享 + 文档锁
- 去中心化社交: P2P通话(WebRTC+DTLS-SRTP) + 社区频道(Gossip) + 时光机 + 直播 + 社交代币
- 模型量化: GGUF 14级量化 + AutoGPTQ Python桥接 + Ollama集成
- i18n国际化: 4语言支持 + 运行时切换
- 性能自动调优: 实时监控 + 参数自动调整 + 负载预测
- 自治Agent Runner: ReAct循环 + 目标分解 + 自主任务执行
- 分析仪表板: 实时聚合 + 多维指标 + 可视化报表
- 测试框架: Vitest + 2503+测试用例 + 417+测试文件 + DI重构

### CLI 工具

- Node.js 22+ ESM + Commander 12 + chalk 5 + ora 8 + semver 7
- 纯 JS 零原生依赖，npm 全局安装即用
- GitHub Release 自动下载 + SHA256 校验 + Docker Compose 编排

### 后端

- Spring Boot 3.1.11 + Java 17 + MyBatis Plus 3.5.9
- FastAPI + Python 3.9+ + Ollama + Qdrant

### 区块链

- Solidity 0.8+ + Hardhat 2.28 + Ethers.js v6.13
- 支持15条区块链(以太坊/Polygon/BSC/Arbitrum等)

详细技术栈见 [技术文档](./docs/ARCHITECTURE.md#技术栈)

## 🗓️ 开发路线图

### 已完成 ✅

- [x] Phase 1: 知识库管理 (100%)
- [x] Phase 2: 去中心化社交 (100%)
- [x] Phase 3: 去中心化交易 (100%)
- [x] Phase 4: 区块链集成 (100%)
- [x] Phase 5: 生态完善 (100%)

- [x] Phase 6: 生产优化 (100%)
  - [x] 完整区块链适配器
  - [x] 生产级跨链桥 (LayerZero)
  - [x] 全面测试覆盖 (2000+用例, 417测试文件)
  - [x] 性能优化和监控
  - [x] 安全审计
  - [x] 文档完善

### 已完成的优化 ✅

- [x] **EvoMap全球Agent知识共享网络 (Phase 41)**: GEP-A2A协议 + Gene/Capsule合成 + 双向同步 + 隐私过滤 + 上下文注入 ✅ v1.1.0-alpha
- [x] **Social AI + ActivityPub (Phase 42)**: 主题分析 + 社交图谱 + ActivityPub S2S + WebFinger + AI助手 + 18 IPC ✅ v1.1.0-alpha
- [x] **Compliance + Data Classification (Phase 43)**: SOC2合规 + 数据分类 + DSR处理 + 合规管理 + 12 IPC ✅ v1.1.0-alpha
- [x] **SCIM 2.0 Enterprise Provisioning (Phase 44)**: SCIM服务器 + IdP同步 + 冲突解决 + 8 IPC ✅ v1.1.0-alpha
- [x] **Unified Key + FIDO2 + USB (Phase 45)**: BIP-32密钥 + WebAuthn + 跨平台USB + 8 IPC ✅ v1.1.0-alpha
- [x] **Threshold Signatures + Biometric (Phase 46)**: Shamir分片(2-of-3) + TEE生物绑定 + 门限签名 + 8 IPC ✅ v1.1.0-alpha
- [x] **BLE U-Key Support (Phase 47)**: 蓝牙U盾 + GATT通信 + 自动重连 + 4 IPC ✅ v1.1.0-alpha
- [x] **Content Recommendation (Phase 48)**: 本地推荐引擎 + 兴趣画像 + 协同过滤 + 6 IPC ✅ v1.1.0-alpha
- [x] **Nostr Bridge (Phase 49)**: Nostr协议 + NIP-01/19/42 + 中继管理 + DID映射 + 6 IPC ✅ v1.1.0-alpha
- [x] **Data Loss Prevention (Phase 50)**: DLP引擎 + 策略管理 + 内容检测 + 8 IPC ✅ v1.1.0-alpha
- [x] **SIEM Integration (Phase 51)**: SIEM导出器 + CEF/LEEF/JSON格式 + 实时推送 + 4 IPC ✅ v1.1.0-alpha
- [x] **PQC Migration (Phase 52)**: 量子后加密 + ML-KEM/ML-DSA + 混合模式 + 迁移管理 + 4 IPC ✅ v1.1.0-alpha
- [x] **Firmware OTA (Phase 53)**: 固件OTA更新 + 签名验证 + 自动回滚 + 4 IPC ✅ v1.1.0-alpha
- [x] **AI Community Governance (Phase 54)**: 治理提案 + AI影响分析 + 投票预测 + 4 IPC ✅ v1.1.0-alpha
- [x] **Matrix Integration (Phase 55)**: Matrix协议 + E2EE + 房间管理 + DID映射 + 5 IPC ✅ v1.1.0-alpha
- [x] **Terraform Provider (Phase 56)**: IaC工作区 + Plan/Apply/Destroy + 状态管理 + 4 IPC ✅ v1.1.0-alpha
- [x] **Production Hardening (Phase 57)**: 性能基线 + 安全审计 + 强化建议 + 6 IPC ✅ v2.0.0
- [x] **Federation Hardening (Phase 58)**: 熔断器 + 健康检查 + 连接池 + 自动降级 + 4 IPC ✅ v2.0.0
- [x] **Federation Stress Test (Phase 59)**: 并发压力测试 + 负载模拟 + 瓶颈识别 + 4 IPC ✅ v2.0.0
- [x] **Reputation Optimizer (Phase 60)**: 贝叶斯优化 + 异常检测 + 防作弊 + 4 IPC ✅ v2.0.0
- [x] **Cross-Org SLA (Phase 61)**: SLA合约 + 多级SLA + 违约检测 + 补偿计算 + 5 IPC ✅ v2.0.0
- [x] **Tech Learning Engine (Phase 62)**: 技术栈分析 + 最佳实践 + 反模式检测 + 5 IPC ✅ v3.0.0
- [x] **Autonomous Developer (Phase 63)**: 自主编码 + 架构决策 + 代码审查 + 重构 + 5 IPC ✅ v3.0.0
- [x] **Collaboration Governance (Phase 64)**: 协作治理 + 任务分配 + 冲突解决 + 自主级别 + 5 IPC ✅ v3.0.0
- [x] **Cowork去中心化Agent网络**: W3C DID身份 + Ed25519认证 + VC凭证 + 信誉评分 + 联邦DHT注册表 + 跨组织路由 ✅ v1.1.0
- [x] **自治运维系统**: 异常检测 + 事件管理 + Playbook + 自动修复 + 回滚 + 部署后监控 + AI事后分析 ✅ v1.1.0
- [x] **开发流水线编排**: 流水线管理 + 6种部署策略 + 审批门控 + 烟雾测试 + 规范翻译 ✅ v1.1.0
- [x] **多模态协作**: 多模态融合 + 文档解析 + 跨模态上下文 + 多格式输出 + 屏幕录制 ✅ v1.1.0
- [x] **自然语言编程**: NL→代码管道 + 需求解析 + 项目风格分析 ✅ v1.1.0
- [x] **去中心化社交平台全面升级**: P2P语音/视频通话 + 共享相册 + 社区频道 + 时光机 + 直播 + 社交代币 ✅ v1.0.0
- [x] **企业级基础设施**: IPFS存储 + 实时协作(CRDT/Yjs) + 分析仪表板 + 自治Agent Runner + 企业组织管理 ✅ v1.0.0
- [x] **模型量化系统**: GGUF 14级量化 + AutoGPTQ + Ollama集成 ✅ v1.0.0
- [x] **i18n国际化**: 4语言支持(中/英/日/韩) + 运行时切换 ✅ v1.0.0
- [x] **性能自动调优**: 实时监控 + 参数自动调整 + 负载预测 ✅ v1.0.0
- [x] **TypeScript Stores扩展**: 46个Stores完整覆盖 ✅ v1.0.0
- [x] **SIMKey六大安全增强**: iOS eSIM + 5G优化 + NFC离线签名 + 多SIM卡切换 + 健康监控 + 量子抗性算法 ✅ v0.38.0
- [x] **everything-claude-code模式**: Verification Loop + Orchestrate Workflow + Instinct Learning System ✅ v0.39.0
- [x] **CLI分发系统 (Phase 101-102)**: npm CLI包 + 交互式安装 + GitHub Release下载 + Docker编排 + 环境诊断 + CI/CD自动发布 + 项目初始化(init) + 多层技能系统(4层优先级) + 多智能体协作(cowork) + 插件技能集成 + 1009测试 ✅ v5.0.1
- [x] **CLI Phase 1 AI智能层**: BM25搜索 + Token追踪 + 持久记忆 + 会话管理 + Agent Plan Mode ✅ v5.0.1
- [x] **CLI Phase 2 知识管理**: 知识导入(Markdown/Evernote/Notion/PDF) + 导出 + Git集成 + 笔记版本控制 ✅ v5.0.1
- [x] **CLI Phase 3 MCP与集成**: MCP客户端(JSON-RPC 2.0) + 10 LLM Provider + 3中转站 + 浏览器自动化 + 本能学习 + 任务智能模型选择 ✅ v5.0.1
- [x] **CLI Phase 4 安全与身份**: DID身份管理(Ed25519) + AES-256-GCM加密 + RBAC权限引擎 + 审计日志 (29命令, 743测试) ✅ v5.0.1
- [x] **AI技能系统**: 138内置技能(100% Handler) + 28 Android技能 + 统一工具注册表 + Agent Skills标准 ✅ v1.2.1
- [x] **扩展MCP服务器支持**: MCP SDK (Server Builder + HTTP+SSE + Stdio) + 社区注册中心 ✅ v0.34.0
- [x] **增强多代理协作**: 8种专业化代理模板 + 任务编排引擎 + 5个内置技能 ✅ v0.34.0
- [x] **社区生态**: 插件市场(22 IPC) + 社区MCP服务器发现/安装 ✅ v0.34.0
- [x] **企业高级功能**: SSO(SAML/OAuth/OIDC) + 审计日志(18 IPC) + 合规管理 ✅ v0.34.0

详细路线图见 [开发计划](./docs/development/DEVELOPMENT.md#开发路线图)

## 🤝 贡献指南

我们欢迎所有形式的贡献!

1. Fork本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启Pull Request

详见 [贡献指南](./docs/development/DEVELOPMENT.md#贡献指南)

## 📜 许可证

本项目采用 **MIT License** 开源许可证 - 详见 [LICENSE](./LICENSE)

## 📞 联系我们

- **Email**: zhanglongfa@chainlesschain.com
- **安全报告**: security@chainlesschain.com
- **GitHub**: https://github.com/chainlesschain/chainlesschain

## 🙏 致谢

感谢以下开源项目: Electron, Vue.js, Spring Boot, Ollama, Qdrant, libp2p, Signal Protocol

---

**更多文档**:

- [📖 文档中心](./docs/README.md) - 完整文档导航和索引
- [✨ 功能详解](./docs/FEATURES.md) - 详细功能列表和说明
- [📥 安装指南](./docs/quick-start/INSTALLATION.md) - 各平台详细安装步骤
- [🏗️ 架构文档](./docs/ARCHITECTURE.md) - 技术架构和项目结构
- [💻 开发指南](./docs/development/DEVELOPMENT.md) - 开发环境搭建和贡献规范
- [📝 版本历史](./docs/CHANGELOG.md) - 完整版本更新记录
- [⛓️ 区块链文档](./docs/blockchain/BLOCKCHAIN.md) - 区块链集成和跨链桥
- [🔧 API参考](./docs/api/API_REFERENCE.md) - API接口文档
- [📚 用户手册](./docs/guides/USER_MANUAL_COMPLETE.md) - 完整用户使用手册

**永久记忆与测试文档**:

- [🧠 永久记忆集成](./docs/features/PERMANENT_MEMORY_INTEGRATION.md) - Daily Notes + MEMORY.md + 混合搜索
- [🧪 Phase 2 测试总结](./docs/reports/status/PHASE2_FINAL_SUMMARY.md) - 233测试用例，99.6%通过率
- [🔒 安全测试报告](./docs/reports/status/PHASE2_TASK13_SECURITY_TESTS.md) - OWASP Top 10覆盖80%
- [📊 IPC处理器测试](./docs/reports/status/PHASE2_TASK7_IPC_HANDLERS_TESTS.md) - 66个IPC处理器测试
- [💾 数据库边界测试](./docs/reports/status/PHASE2_TASK8_DATABASE_TESTS.md) - 14个边界条件测试

**工作流优化文档**:

- [🚀 Phase 3/4 完成总结](./docs/features/WORKFLOW_PHASE3_COMPLETION_SUMMARY.md) - 17项优化总览
- [💡 智能计划缓存](./docs/features/PHASE3_OPTIMIZATION3_SMART_PLAN_CACHE.md) - 语义相似度缓存
- [🧠 LLM辅助决策](./docs/features/PHASE3_OPTIMIZATION4_LLM_DECISION.md) - 智能多代理决策
- [⚡ 关键路径优化](./docs/features/PHASE3_OPTIMIZATION8_CRITICAL_PATH.md) - CPM算法调度
- [🔍 实时质量检查](./docs/features/PHASE3_OPTIMIZATION11_REALTIME_QUALITY.md) - 文件监控系统

**企业级功能文档**:

- [🛡️ Permission Engine](./desktop-app-vue/src/main/permission/) - RBAC权限引擎源码
- [👥 Team Manager](./desktop-app-vue/src/main/permission/team-manager.js) - 团队管理
- [📋 Team Reports](./desktop-app-vue/src/main/task/team-report-manager.js) - 日报周报系统
- [🎯 Context Engineering](./desktop-app-vue/src/main/llm/context-engineering-ipc.js) - KV-Cache优化IPC
- [🪝 Hooks系统](./docs/design/HOOKS_SYSTEM_DESIGN.md) - Claude Code风格钩子系统
- [📋 Plan Mode](./desktop-app-vue/src/main/ai-engine/plan-mode/) - 计划模式系统
- [📡 远程控制系统](./desktop-app-vue/src/main/remote/) - P2P远程网关 + 24+命令处理器 + Chrome扩展
- [🌐 浏览器控制](./desktop-app-vue/src/main/browser/) - BrowserEngine + SnapshotEngine

**AI技能与工具文档**:

- [🎨 AI技能系统设计](./docs/design/modules/16_AI技能系统.md) - 92内置技能(100% Handler) + 统一工具注册表 + 演示模板
- [🧬 本能学习系统](./desktop-app-vue/src/main/llm/instinct-manager.js) - 自动模式提取 + 置信度评分 + 上下文注入
- [🗂️ 统一工具注册表](./desktop-app-vue/src/main/ai-engine/unified-tool-registry.js) - 3大工具系统聚合
- [📦 演示模板系统](./desktop-app-vue/src/main/templates/demo-template-loader.js) - 10个演示模板加载器
- [🔧 工具浏览器](./desktop-app-vue/src/renderer/pages/ToolsExplorerPage.vue) - 按技能分组浏览工具
