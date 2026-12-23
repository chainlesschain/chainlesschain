# CLI 0.166.196 的 Git 快照审阅与请求用量

发行提交为 [`5c1a0eb7c5`](https://github.com/chainlesschain/chainlesschain/commit/5c1a0eb7c55fa3ae30cf58a88fed27fe97d84303)。GitHub Actions 使用 OIDC 发布 npm 包。CLI CI 和 CLI Strict Sandbox 均通过 Linux、Windows 和 macOS 检查。两项检查使用同一发行提交。 [npm 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50989435116) · [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50962892100) · [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50987569348)

## 固定审阅范围

`cc review --snapshot-json` 启用多维审阅和核验。工作区和暂存区以 HEAD 为左端，右端分别为 `worktree` 和 `index`。新仓库没有首个提交时使用空树。`--base` 从共同祖先比较到 HEAD，`A..B` 直接比较两个提交，`A...B` 从共同祖先比较到 B。相对路径按字面传入 Git。

`chainlesschain.review/v1` 报告用 `snapshot.id` 标识输入。核验读取同一份快照，位置按差异右侧校验，同一行的不同问题分别保留。快照发生变化时，旧位置失效。上报审阅结果的流程另外检查目标 PR 的提交。只读快照命令拒绝修复和发布评论选项。

## 覆盖与核验

`snapshot.files` 是纳入审阅的路径，`snapshot.skipped` 记录被跳过的路径和原因。失败项按阶段写入 `failures`。不完整报告返回退出码 1。范围为空且无输入错误时返回空结果和退出码 0。问题的 `verified` 独立表示核验结果，`complete` 只描述本次审阅是否完成。

## 会话与预检

Web 面板按工具调用标识恢复乱序的结果。`cc context --sources --json` 从会话事件重建 `requestUsage`，以请求次序关联重试和压缩位置。提供方没有返回的输入、输出或缓存用量保留为空值。重复文件页折叠需主动启用。

对支持的 JavaScript 测试，预检静态检查具名导入，不运行被导入模块。配套的 IDE 新版可根据诊断显示缺失的名称和模块路径。静态检查不能替代实际运行测试。

## 可用版本

[Open VSX **0.37.232**](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.232) 推荐 CLI **0.166.196**。[JetBrains **0.4.245**](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1240159) 推荐 CLI **0.166.195**。JetBrains 0.4.246 已上传，等待 Marketplace 审核或上架。该版配套 CLI 0.166.196。 [上传记录](https://github.com/chainlesschain/chainlesschain/actions/runs/50997252836/attempts/2)

[用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-22-196.html) · [Open VSX 工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/50997251925) · [JetBrains 工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/50997252836/attempts/2)

VERIFY01 [本轮 36+9 复盘](https://github.com/longfa/chainlesschain/blob/1ce40473d7505f5063af6ad19dc39264d7e1061c/docs/research/cli-ide/evidence/codex-claude-20261222/release-validation.md)中，候选包首稿通过 23/45，最多三次修正后通过 43/45。与上轮相同的 39 个可比样本首稿由 32 项通过降至 21 项。正式发行提交另有源码搜索修正，未对发行包另跑一轮。自动晋级仍为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。
