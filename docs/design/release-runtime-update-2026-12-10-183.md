# CLI 0.166.183 运行时更新

CLI **0.166.183**、Open VSX **0.37.219** 和 JetBrains **0.4.233** 均已公开并完成下载核验。两个插件都推荐 CLI **0.166.183**。 [用户升级说明](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-10-183.html)

## LK 响应超时

CLI 的模型请求层记录响应头与正文两种超时。当前请求尚未交付可见内容或完整响应时，CLI 最多重放一次请求。默认间隔为 60 秒，`CC_LK_RETRY_SECONDS=20` 可改为 20 秒。超时尝试保留 `request_transport` 和 `ETIMEDOUT`，用量未知时记为 `unknown`。重试继续使用当前模型步骤、配置和权限，既有工具结果继续保留。 [LK 配置与事件](https://github.com/longfa/chainlesschain/blob/main/docs/configuration/lk-api-channel.md) · [运行时实现](https://github.com/longfa/chainlesschain/commit/d23466a178931d9ffca84520ff7bfdc84ff6f7e5)

## 文件交付与工作日志

文件交付持续获得相同证据时，运行时暂停重复的读取和搜索，让模型使用现有证据写入、验证或说明阻塞。新证据或落盘变更会恢复读取和搜索。相同 Git 错误从多条输出路径进入工作日志时合并记录，保留不同的错误和证据。 [实用工作日志与复现记录](https://github.com/longfa/chainlesschain/blob/06ea303477d5137af69ef0e220107214ffd95812/docs/research/cli/verify01-lk-public182-20261209/failure-summary.md)

## VERIFY01 与发布检查

`0.166.182` 合并替代宿主后通过 **27/45**，正式任务 **24/36**，独立首次运行 **3/9**。新增验收指引要求使用已知有效的夹具和可区分的断言。下一轮 LK 配置可选 60 模型轮次和 72 次实际请求，并保留逐请求的用量和供应商错误。`0.166.183` 的全量实际任务通过率待测。付费准入、原生准入和自动晋升维持 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [失败小结与后续配置](https://github.com/longfa/chainlesschain/blob/06ea303477d5137af69ef0e220107214ffd95812/docs/research/cli/verify01-lk-public182-20261209/failure-summary.md)

发布提交 `b8922b06be1f1aedc864b2da8bba55b0a74f3164` 的 CLI CI 与 CLI Strict Sandbox 通过 Linux 和 Windows。因运行器容量延后的 macOS 检查已写入 npm 门禁回执。 [CLI 发布回执](https://github.com/longfa/chainlesschain/actions/runs/48456916545/artifacts/16360075517) · [IDE 宿主验证](https://github.com/longfa/chainlesschain/actions/runs/48459446712) · [发布核验](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release183-public/publication.json)
