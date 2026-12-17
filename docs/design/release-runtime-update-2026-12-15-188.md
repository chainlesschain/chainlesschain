# CLI 0.166.188 长任务运行时与 IDE 发布

> 这是 0.166.188 的历史记录。[查看 0.166.189 的更新与验证范围](./release-runtime-update-2026-12-17-189)

CLI **0.166.188**、Open VSX **0.37.224** 和 JetBrains **0.4.238** 已公开。三项发行均绑定源码 `7295c0ee2e06f180a0553d1942dd476cf0a45c59`，两个 IDE 扩展均推荐 CLI `0.166.188`。本页核对的官方主线为 `333cfbd1d3799cbbdc14c8e2b7bebf59a78bb17e`。 [源码](https://github.com/chainlesschain/chainlesschain/commit/7295c0ee2e06f180a0553d1942dd476cf0a45c59) · [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-15-188.html)

## 普通任务的推进与终止

REPL、`cc agent -p` 和流式入口的普通任务默认不限模型轮次。指令要求 Agent 在已授权的操作范围内自行判断并执行下一步。有未完成的检查清单时，即使模型返回结束语，运行时也会根据工具结果和清单状态决定是否续跑。连续缺少可观察进展时，运行时保留未完成项并报告阻塞。显式的轮次、费用、会话预算和权限配置继续生效，用户可中止运行。 [运行时修改](https://github.com/chainlesschain/chainlesschain/commit/a5e8f1cc35)

上下文压缩保留当前工具调用和结果。执行引导经缩短后为当前工具组释放了压缩预算。真实 duplex 启动检查覆盖无默认模型轮次限制的入口。 [压缩修复](https://github.com/chainlesschain/chainlesschain/commit/2974701709) · [duplex 回归测试](https://github.com/chainlesschain/chainlesschain/commit/7295c0ee2e)

本版承接后台命令失败诊断、大文件读取游标恢复和重复搜索计数修复。IDE 可向运行中的轮次发送引导消息、分页查看工作区任务，过时的差异审批会保留期间的编辑。 [0.166.185 命令诊断](./release-runtime-update-2026-12-12-185) · [0.166.187 升级记录](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-14-187.html)

## VERIFY01 36+9

`v2-errata-8` 更新了 36 道普通任务和 9 道首次安装任务，按实际执行和最终交付验收。CLI 和 IDE 入口使用服务商上下文限制。诊断配置独立记录请求次数、时限、用量和服务商错误。独立验收确认本次交付存在可归因的失败后，才交回原入口修正并再次独立验收。每项任务最多修正两次。

本版记录题目和运行时的工程验证。CLI **0.166.188** 的新题全量模型验收待测，付费就绪、原生准入和自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。历史 CLI **0.166.186** 的第七版题目在两轮修正后取得 **38/44（86.4%）**，另有 1 项受 Maven 限流影响。 [题目注册与入口改动](https://github.com/chainlesschain/chainlesschain/commit/2f4bd13ea0) · [0.166.186 历史结果](https://github.com/chainlesschain/chainlesschain/blob/333cfbd1d3799cbbdc14c8e2b7bebf59a78bb17e/docs/research/cli/evidence/release186-public/verify01-disposition.md)

## 发行验证

- CLI 的 Linux 和 Windows 发布门禁均通过。GitHub 托管 macOS runner 容量不足，CLI npm 门禁记录了 macOS 检查延期。npm 下载字节和 OIDC 来源签名均已回读。Agent Protocol `0.1.14` 和 Agent SDK `0.2.19` 沿用已验证的公开制品。 [门禁记录](https://github.com/chainlesschain/chainlesschain/actions/runs/49312126592/artifacts/16788419736) · [npm 回读](https://github.com/chainlesschain/chainlesschain/actions/runs/49312126592/artifacts/16791659469)
- Open VSX 与 JetBrains 发布通过三平台检查。Open VSX 下载包与工作流制品一致，JetBrains Marketplace 已批准 `0.4.238`，下载归档内的插件文件与工作流制品一致。 [Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/49356656822) · [JetBrains 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/49356656869)
