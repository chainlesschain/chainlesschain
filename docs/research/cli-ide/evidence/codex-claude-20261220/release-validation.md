# 0.166.194 候选包与发布前复核

[实施进展](../../implementation/cli-ide-codex-claude-progress-2026-12-20.md) · [工程重放](./README.md) · [候选包清单](../../../cli/verify01-package-sets/2026-12-20-lk-candidate194-errata23-v8-three-corrections.json) · [第 23 次题版勘误](../../../cli/verify01-project-revisions/2026-12-19-lk-task-edition-2-errata-23.json)

## 验证对象

[构包任务 50563460923](https://github.com/longfa/chainlesschain/actions/runs/50563460923) 使用 [7c7ede68db](https://github.com/longfa/chainlesschain/commit/7c7ede68db2a5985dbb82d2c7a1a81b56119d407)。下载工件 17341415501 后，先核对 GitHub 记录的压缩包 SHA-256 `e63aa32be15d35622e0e21a4515bf5ea774dc4413cfb6d0694805ff0ca9e6bd6`，再核对三份归档的长度与摘要。CLI 内 29 份关键源码与提交内容逐一匹配。以下为验证用预发布包，公开渠道另行核验。

| 组件              |    字节数 | SHA-256                                                            |
| ----------------- | --------: | ------------------------------------------------------------------ |
| CLI 0.166.194     | 9,820,980 | `81f144f0bd4e72129263379e3dd4e7cf355909c5faaa52fa6c8244ff75da3f84` |
| VS Code 0.37.230  |   804,301 | `40547401f1f2ae5c2633d5728798b407585fa424fa8393dd2d178790d644dde7` |
| JetBrains 0.4.244 | 1,650,683 | `441190ae275965ef58fa6d14e5ca44dd71e76f27efbc711766bea30567a808ca` |

## 发布前 36+9 验证

本次授权对应[手动执行 50565777962](https://github.com/longfa/chainlesschain/actions/runs/50565777962)。执行提交 [5a02f7c7ee](https://github.com/longfa/chainlesschain/commit/5a02f7c7ee2608d48d3ee9a5c9e43f280f483b27) 仅新增候选包清单。固定维护对象为 `880aa659c923a313bf682a87a854adaa36b76866`，计划摘要为 `sha256:f11f6b88ea079dbe29ca855fc8b525d9eba98983567027d859bf9857dcaab101`。在 GitHub Actions 中手动选择 `confirm_live=true`、`provider=lk`、`package_set=prerelease`、全部平台和入口，指定上述清单与题版。保留供应商上下文窗口，模型为 `gpt-6.2-sol`。

首轮包含 36 个维护任务和 9 个独立首次安装任务。只有上一稿经独立判定为可归责失败时，才向同一原生入口返回该稿及绑定的检查反馈。最多三轮修正，样本通过即止。中断只计入尝试记录，按原轮次重试。累计成绩取每个槽位最近一次可归责判定，后续中断不会抹去已有结果。候选预检、单元测试和工程重放均单列。

## CLI 入口与发布检查

13 个依赖子包的源码与 `v-npm-0-166-193` 一致，实际下载的 13 份 npm 归档均通过 SHA-512 校验。核对了子包版本和下游依赖约束。

[首轮 CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50564024606) 在 Linux、Windows 和 macOS 的 E2E 第 2 分片均命中相同问题。[测试](../../../../../packages/cli/__tests__/e2e/agent-enhancements.test.js)仍只允许 `maybeWarnDeprecatedModel({ model: next })`，新实现同时传递 `provider` 与 `baseUrl`，以区分官方服务和自定义网关。[修正提交 f0292b5a37](https://github.com/chainlesschain/chainlesschain/commit/f0292b5a37d2219aacd153c94f6a618f965815bb) 要求两个模型切换入口都经过携带完整上下文的检查。本地按 E2E 配置重跑 24/24，退役策略单测 21/21。首次本地重跑的子进程 PATH 缺少 Git Bash，补齐后通过。与构包提交相比仅增加清单并更改测试。原提交的[严格沙箱检查](https://github.com/chainlesschain/chainlesschain/actions/runs/50564033388)全部通过。

## Windows 桌面回归

首轮 1,689 个文件中 18 个失败。复查时保留失败输入和配置差异，未调整产品超时，也未降低性能阈值。

- Windows 测试环境原有绝对路径 `/tmp` 使安全存储用例相互影响。改为各自创建和清理临时目录，打乱顺序复测 109/109。
- 还原锁定版本的加密 SQLite 原生绑定、ffprobe 以及 ASAR 依赖。SQLite 相关 10 个文件 237/237，打包、原生模块、网络和 Web Shell 等另 6 个文件 57/57。Playwright 需要完整 Chromium 149.0.7827.55，安装后原生下载拦截和弹窗关闭场景通过。
- Excel 与随机端口服务隔离复跑分别为 43/43、22/22。热点分析的旧测试在整个工作仓库执行，Git 子进程触发超时。改用有两次真实提交的临时仓库后，核对两个文件的修改次数为 2、1。另用真实子进程复现 `error.error === error`，修复日志递归后保留 `ETIMEDOUT` 和循环标记，回归 5/5。
- 第二轮只剩性能模拟器的稳定性检查失败。模拟器删除项目时遗留文件，25,000 次创建和删除后仍多出 25,000 个文件。补上按项目清理和保留其他项目文件的断言。用两个 5 秒窗口累加耗时，避免采样列表随吞吐量增长。保留 10 秒负载、15 秒超时、后半段平均耗时低于前半段的 1.5 倍。独立复跑两次均为 16/16。

[桌面修正 cd6954454d](https://github.com/longfa/chainlesschain/commit/cd6954454dc38e575ae3c328b3eb2f1a14d60d47) 对应的第三轮在隔离应用目录中运行。工作目录为 `desktop-app-vue`，Node 22.20.0，Vitest 4.1.10，Electron 39.8.10。命令为 `node ../node_modules/vitest/vitest.mjs run --maxWorkers=4 --reporter=default --silent=passed-only`，另写 JUnit 报告。用时 506.99 秒，1,673 个文件通过、16 个文件跳过，32,856 项测试通过、597 项跳过，0 项失败。各次独立复跑不计入这一总数。
