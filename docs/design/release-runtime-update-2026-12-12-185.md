# CLI 0.166.185 运行时与 IDE 更新

CLI **0.166.185**、Open VSX **0.37.221** 和 JetBrains **0.4.235** 已公开，均绑定发布提交 `3faa8ef57a9d953c1b8bf12d98aaf4bfca1fdb70`。两个 IDE 插件均推荐 CLI `0.166.185`。 [安装与升级](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-12-185.html) · [发行回读](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release185-public/publication.json)

## 命令执行和 IDE 投影

`check_shell` 将非零退出或信号终止报告为工具失败，同时返回已保留的输出页。调用方可根据 `has_more_output` 继续读取。前台命令的启动错误保留系统错误码，审批重新验证和沙箱拦截保留拒绝来源。VS Code 与 JetBrains 可根据 `check_shell` 的失败状态兼容旧 CLI 的事件，聊天面板显示退出码及有长度上限的输出。 [CLI 实现](https://github.com/longfa/chainlesschain/blob/3faa8ef57a9d953c1b8bf12d98aaf4bfca1fdb70/packages/cli/src/runtime/agent-core.js)

## VERIFY01 候选修正

启用新配置后，隔离的 Linux 验收器执行首轮候选。可归因于候选的失败会把绑定样本、宿主入口、源码和候选摘要的原稿交回原入口修正一次。公开源码上的失败可返回有限的断言诊断，行为对照返回失败类别。修订稿再次独立验收，报告同时给出首轮和修正后结果。启用保存草稿检查的 Linux CLI 可在剩余模型轮次内提前收到结果。

最近一次全量运行使用 CLI `0.166.184`，严格通过 28/45，其中维护任务 25/36、首次安装 3/9。原 17 项失败已复验，14 项候选在原实现上执行失败，3 项漏检了来源摘要或审批取消行为。CLI `0.166.185` 全量结果待测。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [全量记录](https://github.com/longfa/chainlesschain/blob/39a4dacc43ca9bd9886961b4678e199f3760df58/docs/research/cli/verify01-lk-public184-20261211/README.md) · [失败复验](https://github.com/longfa/chainlesschain/blob/138a698812/docs/research/cli/verify01-lk-public184-20261211/repair-20261212.md)

## 发布验证

CLI CI 和 Strict Sandbox 通过发布提交的 Linux、Windows 检查，npm 门禁记录 macOS 容量延后。VS Code 和 JetBrains 各自通过三平台宿主测试。JetBrains 的 macOS 2024.2 和 2025.2 使用同一提交、同一 2,000 毫秒 P95 门限复跑，分别测得 1,568 和 1,512 毫秒。Marketplace 下载与 GitHub 制品中的插件文件内容一致。 [npm 门禁](https://github.com/longfa/chainlesschain/actions/runs/48873483765/artifacts/16577926199) · [JetBrains 复跑](https://github.com/longfa/chainlesschain/actions/runs/48895170069/attempts/2)
