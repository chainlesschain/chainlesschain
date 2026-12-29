# CLI 0.166.201 与 IDE 的任务关联和事件续读

当同一个 IDE 对话启动多个 CLI 进程时，每个进程都会生成自己的运行记录。VS Code 0.37.237 和 JetBrains 0.4.251 将对话标识传给 CLI，让宿主能把这些记录归入同一个任务。要在重启后续读事件，Node 宿主还需显式接入 Agent SDK 0.2.20 的持久化存储。

## 如何选择标识

| 需要解决的问题             | 使用的字段                           | 生命周期和限制                                                                                           |
| -------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| 哪些请求来自同一对话       | `CC_AGENT_TASK_ID` → `agent_task_id` | 宿主提供。CLI 接受 1 至 160 个英文字母、数字或 `._:-` 字符。缺失、格式无效或关闭 `trace_id` 协商时省略。 |
| 某次运行里工具和审批的顺序 | `trace_id`、`seq`                    | 在同一运行内排序。进程重启后序号可能重置。                                                               |
| 如何继续原聊天             | `sessionId`、`resume`                | 首次运行显式指定会话 ID，保存初始化事件返回的实际 ID，重启时传给 `resume`。                              |
| 上次读到了哪条事件         | `taskId`、`nextCursor`               | SDK 为每个任务维护事件序号。处理成功后保存游标，后续从该位置之后读取。                                   |

桌面源码在事件元数据中保留任务标识。该改动不代表现有桌面安装包已包含它。不同入口不会自动同步文件、对话或审批权限。

## 复现一次中断后的续读

在空目录执行 `npm install @chainlesschain/agent-sdk@0.2.20`，将下列代码保存为 `replay.mjs` 并运行 `node replay.mjs`。示例只写入本地临时目录，无需模型凭据。

```js
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  JsonFileTaskPersistence,
  TaskRuntimeStore,
} from "@chainlesschain/agent-sdk";

const directory = await mkdtemp(join(tmpdir(), "cc-task-"));
const open = () =>
  new TaskRuntimeStore({ persistence: new JsonFileTaskPersistence(directory) });
const taskId = "review-01";
const writer = open();
await writer.createTask({ entry: "example" }, { taskId });
await writer.transition(taskId, "planning");
const first = await writer.readSince(taskId, 0, 1);
console.log(first.nextCursor, first.hasMore);

// 用新实例从文件加载，模拟原进程退出后恢复。
const reader = open();
const second = await reader.readSince(taskId, first.nextCursor, 1);
console.log(second.nextCursor, second.hasMore);
```

预期依次输出 `1 true` 和 `2 false`。第一页只取创建事件，第二页读到规划事件。实际消费时在处理完一页后再保存 `nextCursor`，若 `hasMore` 为真则继续请求。默认每页 100 条，上限 1,000 条。

## 接入真实会话

1. 给 `AgentSession` 传入 `runtime` 和稳定的 `taskId`。文件适配器要求标识只包含英文字母、数字和 `._-`，长度不超过 160。跨入口使用时可选用 UUID。
2. 监听 `runtime_error`。收到会话结果后等待 `session.flushRuntime()`。如果写入失败，保留上一次成功处理的位置，先检查目录权限和剩余空间。
3. 需要续聊时，使用相同的任务存储、任务标识和已保存的会话 ID。仅查看历史事件时，直接调用 `readSince` 即可。

同一个存储实例会按任务串行写入。文件适配器先写临时文件再重命名，适用于单写入者。不要让多个进程同时改写同一任务。事件幂等键只能去重记录，重试外部操作前仍需核查实际结果。敏感字段过滤无法覆盖自由文本中的全部机密，避免把令牌和原始请求放进摘要。

## 代码和发行依据

[实现提交 03e7d6eb2f](https://github.com/longfa/chainlesschain/commit/03e7d6eb2f) 引入任务存储及多端标识传递。[发行提交 53ad73904e](https://github.com/chainlesschain/chainlesschain/commit/53ad73904effdf4f989f48fc2136257e78080a34) 修正证据保存和版本配套。可对照 [任务存储](https://github.com/chainlesschain/chainlesschain/blob/53ad73904effdf4f989f48fc2136257e78080a34/packages/agent-sdk/src/task-runtime.ts) 与 [CLI 流输出](https://github.com/chainlesschain/chainlesschain/blob/53ad73904effdf4f989f48fc2136257e78080a34/packages/cli/src/runtime/headless-stream.js)。

[npm 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/52449782636) 先核验子包，再发布 CLI。CLI CI 和 Strict Sandbox 通过 Linux 与 Windows 检查，macOS 容量延期已记入门禁回执。[Open VSX](https://github.com/chainlesschain/chainlesschain/actions/runs/52454474426) 与 [JetBrains](https://github.com/chainlesschain/chainlesschain/actions/runs/52454482670) 均已发布，[JetBrains 商店更新 1243445](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1243445) 已可下载。Microsoft Marketplace 暂缓发布。

本次未新增 VERIFY01 36+9 验收。自动晋级状态保持 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。

[安装与故障排查](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-29-201.html) · [上一版的计价和恢复设计](./release-runtime-update-2026-12-27-200)
