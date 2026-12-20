# CLI 0.166.194、IDE 配对和桌面发行设计

CLI **0.166.194**、Open VSX **0.37.230** 和 JetBrains **0.4.244** 的源码为 [`f303342f7a`](https://github.com/chainlesschain/chainlesschain/commit/f303342f7ad0e421e8334459bfd29cdb337fd2c1)。Linux、Windows 和 macOS 的 CLI CI 与严格沙箱检查通过。npm 由 GitHub Actions 使用 OIDC 发布。JetBrains 0.4.244 已上传，公开核验完成前推荐使用 0.4.243 及对应的 CLI 0.166.193。13 个 CLI 子包沿用已发布版本，逐一核对了公开归档的长度和 SHA-512。 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50586538864) · [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50586542810) · [npm 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50594801631)

## 审阅范围和编辑器保存

CLI 在读取未跟踪文件前应用 Git 路径筛选。限定 `src/` 且只有根目录新增文件时，模型调用从 1 次降至 0 次。在 `src/` 内新增文件后，四路复核只收到范围内差异。四份有效空结果返回 `complete: true` 和退出码 0，四份截断响应返回 4 个错误和退出码 1。测试使用真实 Git 与模拟模型。两款 IDE 的 `/review` 通过聊天提示传递范围，底层工具权限保持不变。

批量接受分别记录选中文件和已核实保存的文件。Windows 上的 VS Code 1.145.2 实测保存并重开两份文件，保存失败由模拟宿主覆盖。IntelliJ IDEA 2024.2 工作台使用模拟 CLI 和真实保存否决器，拒绝其中一次保存时，返回 `partial` 和 `1/2`。 [工程复现](https://github.com/longfa/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-20.md)

## 并行工具和中断恢复

Web 和桌面端按会话、请求、轮次和调用标识匹配工具结果。缺少标识时仅匹配唯一待完成项。Chromium 通过本地 WebSocket 验证正序、逆序、重复投递和重连。Windows 上 Electron 39.8.10 的原生 IPC 测试使用本地事件源，96 帧全部到达真实渲染组件，未调用外部模型。MCP 对部分暂时性 HTTP 故障在后续用户输入时重试工具发现。每个服务最多追加 3 次尝试，已发出的工具操作不会自动重放。

## VERIFY01 独立验收与后续修复

获授权的 36+9 使用 [`7c7ede68db` 构包](https://github.com/longfa/chainlesschain/actions/runs/50563460923)。[主轮](https://github.com/longfa/chainlesschain/actions/runs/50565777962)原汇总为 `INSUFFICIENT_EVIDENCE`。一次宿主超时和两次供应商输出超限涉及两个任务，单独重试且不消耗修正次数。合并两个补跑结果后，首稿通过 **32/44**，首次修正通过 **8/12**，第二次通过 **4/4**，累计 **44/44**。Linux CLI 首装耗尽 72 次请求仍未交稿，另列 1 项待定。

后续 CLI 修复为反复读取旧证据增加保存提醒，补齐占位稿续写后的首次预检，并为供应商超限保留可核对的请求和用量证据。原始输入的工程重放保留上述独立判定，[Linux CLI 首装单题复测](https://github.com/longfa/chainlesschain/actions/runs/50587270351)使用修复包 4adc1048b5。第 6 次请求写入，首稿未能通过，一修后基线 22/22 和候选测试 3/3 通过，检出全部 6 个变异。原轮判定与单题复测分开记录。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [合并口径、回执与重放](https://github.com/longfa/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/cli-ide/evidence/codex-claude-20261220/release-validation.md)

[原 12 个修正样本的单独复测](https://github.com/longfa/chainlesschain/blob/7b84280c747f5a661d3e383cc583dec000fc5c7f/docs/research/cli-ide/evidence/codex-claude-20261220/subset-review.md)首稿通过 7/12，一修后 9/12，二修和三修后均为 11/12。macOS VS Code 的 `verify-08` 测试交付仍未通过。另一题 `verify-27` 因 macOS 没有分配 runner，改用 Linux JetBrains。Windows JetBrains 首装因 SQLite 安装中断，重试时验收了同一份交付。

复测后，主分支修正了恢复期间仍推荐已读页面的问题，保留原来的访问范围和重复读取限制。第 25 版题目新增父历史截止位置及真实表单提交检查。这两项后续变动不包含在 `0.166.194` 发布提交中，旧题和得分仍可按原题版复核。

## 草稿检查与验收

在启用保存稿预检的任务里，剩余 3 至 5 次请求时，已通过的草稿被改写会提前复查一次。回放同一份 Linux JetBrains 稿件时，原来在第 71 次请求才收到的错误提前至第 68 次，收到反馈后仍有 4 次编辑机会。Windows JetBrains 的另一次回放确认，上下文压缩后仍能在原授权和同一文件版本下恢复一段已保存内容。

第 24 版独立验收为编排测试增加两个行为对照，分别检查真实分解和启动通知。旧版成绩按原始判定保留。 [12 项首稿复盘](https://github.com/chainlesschain/chainlesschain/blob/f303342f7ad0e421e8334459bfd29cdb337fd2c1/docs/research/cli-ide/evidence/codex-claude-20261220/first-pass-review.md)

## 桌面安装包

桌面发布使用[官方插件上传回执](https://github.com/chainlesschain/chainlesschain/actions/runs/50596977875/job/156130641418)核对 JetBrains 版本、提交和上传步骤。商店审核独立进行。此授权仅适用于 v5.0.3.148、CLI 0.166.194 和 JetBrains 0.4.244 的组合。桌面构建与 CLI 标签相比只改动发布策略和对应测试，保留全部 npm 包源码。

桌面 **v5.0.3.148** 的构建提交为 [`e5f5a57a0e`](https://github.com/chainlesschain/chainlesschain/commit/e5f5a57a0e33d7452b7b1b625efdefd590239232)。对照发布工作流清单，核验了 17 项公开资产的名称、长度和摘要。移动端下载沿用 **v5.0.3.145**。 [桌面发布工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/50607013983) · [桌面发行](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.148) · [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-20-194.html)
