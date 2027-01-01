# ChainlessChain 设计文档网站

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

## 源码候选版本（2026-12-26）

12 月 26 日候选为 CLI **0.166.199**、VS Code **0.37.235** 和 JetBrains **0.4.249**。保存测试时分开显示命令结果和目标文件归属。两个插件支持 `/requests 2` 查看逐请求用量、`/mcp-tasks` 查看本地任务状态，审阅时可预览已验证的单行修改并确认应用。

[用户指南](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-26-199.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-26-199.html)

## 历史公开版本（2026-12-25）

CLI **0.166.198** 已在 npm 发布。[Open VSX **0.37.234**](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.234) 推荐 CLI **0.166.198**。[JetBrains **0.4.248**](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1241632) 推荐 CLI **0.166.198**。两个 IDE 的公开安装包均已核验。[JetBrains 发行记录](https://github.com/chainlesschain/chainlesschain/actions/runs/51638539667) Microsoft Marketplace 本次未发布。 CLI CI 和 CLI Strict Sandbox 均通过发行提交的 Linux 与 Windows 门禁，npm 门禁回执记录 macOS 容量延后检查。

最后一轮失败任务揭示普通有界回读被截断及草稿复检反馈不足。CLI 允许完成同版本、已送达且可安全投递的精确余页；源码容器无法在剩余范围内投递时提示被阻塞的行段。预检明确指导验证正例实际到达目标实现和负例的可观察结果，两个 IDE 同步显示该说明。 此前冻结 CLI 0.166.196 的 22 题复测为首稿 6/22、三修累计 21/22；本版工程修复采用原始工件回放和回归测试验证，尚未在新发行包上进行完整 36+9。

[升级指南](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-24-198.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-24-198.html) · [发行工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/51634811392) · [复测与产品修复](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli-ide/evidence/verify01-retest-20261222/cli-tool-fixes.md)

## 2026-12-10 网站与文档同步

CLI **0.166.183**、Open VSX **0.37.219** 和 JetBrains **0.4.233** 均已公开并完成下载核验。两个插件都推荐 CLI **0.166.183**。运行时设计覆盖 LK 超时重试、重复读取和搜索的恢复、工作日志去重，以及独立验收与轮次配置。正式发布提交为 `b8922b06be`。 [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-10-183.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-10-183.html) · [发布核验](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release183-public/publication.json)

## 2026-12-09 网站与文档同步

设计文档按主线 `2370a82ce3` 和正式发布提交 `1ca0bf1604` 核对，覆盖 LK 请求重试、读取停滞恢复、上下文压缩、SSH 部署和工作记录按需检索。CLI **0.166.182** 与 Open VSX **0.37.218** 已公开核验。JetBrains **0.4.232** 已公开并完成下载核验。 [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-09-182.html) · [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-09-182.html)

## 2026-11-29 网站与文档同步

CLI **0.166.167** 与 Open VSX **0.37.203** 已公开，插件推荐 CLI **0.166.167**。JetBrains **0.4.216** 已上架，推荐 CLI **0.166.166**；源码 **0.4.217** 推荐 CLI **0.166.167**，尚未发布。 本轮增加会话执行范围检查、路径授权与 I/O 共用 10 秒期限的可取消读取，以及历史错误详情保留。

文档按主线 `e4d59aea1483b9cfb6fa203e15014288e886af5a` 与 Git 记录核对。本轮增加会话执行范围检查、路径授权与 I/O 共用 10 秒期限的可取消读取，以及历史错误详情保留。JetBrains **0.4.216** 已公开，推荐 CLI **0.166.166**，包内 634 项与正式构建一致；**0.4.217** 仍是源码候选。[用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-29-167.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-11-29-167.html)。

三站从同一已提交快照构建，通过 `scripts/deploy-docs-snapshot.ps1` 原子部署；线上 `deployment-source.json` 记录实际部署提交。历史模型验收范围和 NOT_PAID_READY / NOT_ADMITTED / HOLD 不变。

## 2026-11-25 文档与网站同步

运行时说明按源码 `b06b3bfe0f1bf91d40617f3a0c83d918795d4fe6` 更新，记录了读取恢复、上下文压缩、流错误和审批隔离的修复与复测证据。 [运行时设计与发行来源](../docs/design/release-runtime-update-2026-11-25-163.md)

## 2026-11-19 文档与网站同步

按最新源码 `8c937cbe9bc4b82f87479c124375401fa2fb3a72` 与 Git 记录核对。CLI **0.166.156**、Open VSX **0.37.192**、JetBrains **0.4.207** 均已公开验证，两款 IDE 推荐 CLI .156；发行来源为 `a8cae89288d3a6119b152e04b750e10d726a5c5f`，与网站部署提交分别记录。LK 主备为 `api.vv666.ai` / `api.lk666.ai`，默认 OpenAI 兼容模型 `gpt-6.1-sol`，目录为 **202 项 / 86 项对话模型**，支持动态算力价格与实际 API 账单。

安装 `npm i -g chainlesschain@0.166.156 --registry https://registry.npmjs.org`，重启宿主并核对 `cc --version`。历史客户端最后核验为 **v5.0.3.145**，当前旧下载源返回 404，本轮不发新 PC/mobile 安装包。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 与历史模型任务成绩范围保留。[用户指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-19-156.html) · [设计说明](https://design.chainlesschain.com/release-runtime-update-2026-11-19-156.html)。下列带日期记录保留历史范围。

## 2026-11-13 设计文档状态

Module 112 now defines the CLI/IDE capability projection boundary: `sourceWiring` is separate from runtime `verified`, `automaticPromotion` remains `HOLD`, and production authority/runtime evidence remain disabled. The source of truth is `docs/design/`.

## 2026-11-09 当前发行与主线核对

公开组合 **CLI 0.166.145 / Session Core 0.3.27 / Open VSX 0.37.181 / JetBrains 0.4.198**，两款 IDE 推荐 CLI .145。Open VSX 下载突破 **7 万+**（项目方确认）。PC/mobile 仍为 **v5.0.3.145**；源码产品 .146 与 VS Code .182 不作为已发布下载推荐。

主线 `c34a664f42` 完善模型实际输入诊断、REPL 恢复、MCP Tasks、Memory、宿主故障定位和持久计费窗口。它们按各自源码及证据范围判断，不全部归入公开 .145。CLI .145 已含 `goal transfer-to-project`；原生导入需匹配新桌面并显式确认。发行源 CLI CI **75 成功、1 跳过** / Strict Sandbox **6 成功**；文档更新不新增模型任务验收。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留，历史 **2/4** 等成绩不合并为当前版本成绩。

[本轮用户指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-09-145.html) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-11-09.html)

以下带日期段落保留历史范围；构建和部署方式仍适用。

`design.chainlesschain.com` 的 VitePress 项目。设计权威源位于仓库根 `docs/design/`；本项目 `docs/` 下的对应页面由同步脚本生成，不单独手改副本。

## 当前设计核对（2026-11-06）

CLI **0.166.143**、Session Core **0.3.26**、Open VSX **0.37.179** 和 JetBrains **0.4.196** 已公开核验，两个 IDE 推荐 CLI .143；不可变发行源码为 `3fa3a4b258bbcb60b23b4298cec375661ad6f410`。本轮说明本地算力配置、端点凭据隔离、待审创建请求和逐次授权模型草稿的边界。客户端 **v5.0.3.145** 已独立公开，但较早产品源码不包含本批新增原生 v6 创建/模型起草。真实特性 GUI、力数推理、业务效果与灰度迁移回退仍待独立验收；本次文档部署不发起模型请求。

- [本轮设计源](../docs/design/release-runtime-update-2026-11-06-143.md)
- [发行证据](../docs/research/cli/evidence/release143-public/README.md)
- [用户升级指南](../docs-site/docs/chainlesschain/cli-ide-update-2026-11-06-143.md)

## 构建与部署

使用 Node.js **22.12.0+**、npm **10+**。`npm ci` 安装本项目锁定依赖，`npm run build` 同步设计源并完整构建 `docs/.vitepress/dist/`。
三个站点可通过 `.github/workflows/docs-snapshot-build.yml` 从同一已提交源码构建快照；核对归档 SHA-256、完整 HTML 数量和目标页面后，使用仓库根 `scripts/deploy-docs-snapshot.ps1` 部署。
部署保留旧站备份和失败回滚，公网 `/deployment-source.json` 的源码身份与不可变运行时发行身份分别记录。
