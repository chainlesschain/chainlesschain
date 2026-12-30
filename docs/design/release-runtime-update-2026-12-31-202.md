# CLI 0.166.202 任务历史与恢复设计

2026-12-31 · [发行提交 41b2776b40](https://github.com/chainlesschain/chainlesschain/commit/41b2776b4053d32442d70c2a7b6106e4d40a11f0) · [安装与排查](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-31-202.html)

[CLI 0.166.202](https://www.npmjs.com/package/chainlesschain/v/0.166.202) 和 [Open VSX 0.37.238](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.238) 已发布。JetBrains 0.4.252 已上传，待审核。商店公开版 [JetBrains 0.4.251](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1243445) 推荐 CLI **0.166.201**。Microsoft Marketplace 暂缓发布。

## 任务记录的读取边界

CLI 在原工作区执行 `cc context <sessionId> --task-page 1 --json` 时，校验会话链和工作区归属，按事件顺序选出指定页。每页最多 20 条观察记录，未支持的事件会留下序号间隔。读取者应使用 `nextPage` 和 `highWatermark`，不能从条数推断下一序号。完整日志核验仍有随长度增长的读取成本。

VS Code 和 JetBrains 的 `/task-history 1` 通过 CLI 读取同一来源。切换会话后到达的旧查询不应覆盖新会话。查询失败时保留上次成功读取时间。桌面端源码中的任务历史使用本地收到的事件，SDK 宿主可选用持久化任务库。三者使用各自的序号，不能直接合并游标。本次未发布桌面或移动安装包。

## 恢复时的判断顺序

| 问题               | 依据                                  | 处理                                                                   |
| ------------------ | ------------------------------------- | ---------------------------------------------------------------------- |
| 输入是否被接收     | 原会话和 `clientMessageId` 的输入回执 | 接收、拒绝、重复和未知分别展示。回放不重跑工具或模型。                 |
| 写入是否得到批准   | CLI 的最终审批结果和裁决来源          | `approval.sent` 仅记录本地发送，超时拒绝仍是拒绝。缺终态时保持待核对。 |
| 工具是否真正执行   | 运行标识与调用编号                    | 两轮复用相同编号时分开记录。同一轮重复事件去重。                       |
| 远端任务是否已交付 | `/mcp-tasks` 返回的本地快照           | 区分远端结束、本地持久化、交付和取消确认。旧会话租约失效后拒绝保存。   |
| 请求消耗了多少     | 请求用量记录及其计数方式              | 只有明确的增量才累加。最近一次用量与累计值分开，缺失缓存字段保留未知。 |

Agent Protocol 0.1.15 和 Agent SDK 0.2.21 支持上述事件语义。SDK 仍采用带版本校验的 JSON 快照。并发写入发现旧版本时拒绝提交，保存失败时保留上次成功的磁盘与内存状态。游标超前、代次变化或记录损坏时，保留最后可验证的导出并重新核对。读取任务历史不会自动取得另一宿主的写权限。

## 发布与复验

- [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/52795803439) 和 [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/52795811505) 在发行提交上通过 Linux 和 Windows 门禁。因托管运行器容量不足，npm 门禁记录了延期的 macOS 测试、三平台恢复汇总和 macOS 原生能力检查。
- [npm OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/52811866737) 先发布 Protocol，再发布 SDK，核验公开依赖后发布 CLI。下载三个归档核对 SHA-512、版本和来源提交。CLI 帮助可见 `--task-page`。
- [Open VSX](https://github.com/chainlesschain/chainlesschain/actions/runs/52817295976) 三平台通过。公开 VSIX 内的推荐 CLI 为 0.166.202。
- [JetBrains](https://github.com/chainlesschain/chainlesschain/actions/runs/52817301904/attempts/3) 在 Linux、Windows、macOS 上各验证 2024.2 和 2025.2。macOS 2024.2 的等待输入提示每轮测量 100 次，P95 首轮 [2,238 ms](https://github.com/chainlesschain/chainlesschain/actions/runs/52817301904/job/163494235301)，第二轮 [2,066 ms](https://github.com/chainlesschain/chainlesschain/actions/runs/52817301904/job/163516211362)，第三轮 [1,161 ms](https://github.com/chainlesschain/chainlesschain/actions/runs/52817301904/job/163530440671)。三轮使用同一提交与 2,000 ms 门槛，前两次超限仍需持续观察。

本版未开展新一轮 VERIFY01 36+9 或真实付费模型验收。历史得分只适用于原候选。自动晋级状态保持 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。
