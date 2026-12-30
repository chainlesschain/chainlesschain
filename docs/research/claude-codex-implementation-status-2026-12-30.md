# ChainlessChain 任务记录与恢复实施记录

2026-12-30 · [原方案与触发输入](./claude-codex-chainlesschain-gap-review-2026-12-30.md) · 基线 `main 3ef53f5e0d` · Windows，Node.js 22.20.0

以下为初始源码阶段记录，后续发布见文末。没有修改已发布版本号、历史审批结论、原始回执或独立验收记录。采用当前 CLI 会话日志作为 CLI 和 IDE 的读取来源，桌面端沿用本机收到的结构化会话事件，SDK 任务库由宿主选择启用。三者的事件序号各自独立。

## 如何核对一次任务

1. 在原工作区运行 `cc context <sessionId> --task-page 1 --json`。检查 `highWatermark`、`items` 和 `nextPage`，每页最多 20 条。查询验证完整会话链和工作区归属，按正序保留指定页。跳过未支持的事件，所以行号可以不连续。没有工作区绑定的旧会话不能用该入口查询。
2. VS Code 和 JetBrains 在当前会话输入 `/task-history 1`。检查最近一次工具结果、审批来源和回合结束标识。CLI 不可用时，读取失败提示包括当前对话上一次成功查询的时间，未查询过显示未知。桌面端打开 AI 对话中的“任务历史”，按会话过滤并翻页。桌面显示的是本地缓存范围，未收到的事件无法从界面推断。
3. 遇到重复提交先检查 `cc session show <sessionId> --json --input-receipt <clientMessageId>`。按原事件引用回查历史。只收到接收确认时，不自动重发。IDE 和桌面将重复、未知与明确拒绝分开提示。
4. 用 `/mcp-tasks` 或 `cc mcp tasks list --session <sessionId> --summary` 查看本地任务状态、更新时间及下一步。远端结束、本地保存、交付和取消确认分别核对。单个 runtime 阻止同一任务重复 watch，结束或中断后释放。跨宿主仍依赖原会话租约。查询不创建新远端调用，未增加接管或取消按钮。
5. 用 `cc context <sessionId> --sources --json` 区分会话起始模型、最近一次主模型用量记录、记录窗口和目录估计。切换估算模型时保留原始记录。输出预留是上下文规划值。用 `--request-page 1` 核对每次请求和缓存读写，缺失字段为未知。当前目录预览不能证明请求实际包含相同内容。未记录的提供方硬限制、请求字段或费用不能据估算补齐。

## 逐项回放

| 项目 | 原触发与验证                                                      | 修复后观察                                                                                                                                                                 |
| ---- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1   | 本地发送同意，CLI 超时拒绝，随后重放冲突裁决                      | 先记录 `approval.sent`，最终只有一条拒绝且来源为 `timeout`。没有最终回执时保留待核对。不同会话回执不能结算当前请求                                                         |
| A2   | 两次启动分别使用 `tu-1`，每次重复回放相同调用                     | 原探针得到两次请求和两次完成，分别是 read_file、list_dir。同一运行按调用编号去重，旧 CLI 缺追踪标识时使用宿主运行标识。缺调用编号不按名称合并                              |
| A3   | 同一会话回放 `input-receipt.ndjson`，再模拟接收状态未知           | 原任务仍为 completed。输入发送、接收、未重跑、未知、拒绝分别记录。重放本身不运行模型或工具。实际输入去重和内容冲突检查仍由 CLI 负责                                        |
| A4   | 两轮 3/5、7/11，后一轮缺缓存计数                                  | 原探针末次用量为 7/11，缓存字段缺失。旧流口径未知不累计。同一流明确标为 delta 后，累计输入和输出为 10/16。同一运行同一序号不重复计数。主循环用量与子任务、压缩请求分开核算 |
| A5   | 读取游标 999，切换代次，或破坏连续序号                            | 原探针高水位 19，保留 nextCursor 999 并返回 ahead。代次变化、缺页或损坏时应停止替换旧导出，保留最后成功游标                                                                |
| B1   | A 写入后 B 使用缓存旧版本写入，再模拟租约过期、进程退出和竞争写入 | 旧版本被拒绝，只读宿主刷新可见最新提交。两个竞争写入最多一个成功。损坏快照明确报错，写入失败不更新内存缓存                                                                 |
| B2   | 实际临时目录，固定 100、1,000 和 10,000 条事件                    | 保留带版本保护的全量 JSON，降低已加载记录的切片和复制开销。具体数据见下表                                                                                                  |

可复用的断言见 [SDK 事件回放](../../packages/agent-sdk/__tests__/agent-session.test.ts)、[存储回放](../../packages/agent-sdk/__tests__/task-runtime.test.ts)、[CLI 跨工作区端到端](../../packages/cli/__tests__/e2e/task-history.test.js)、[CLI 状态和 Windows 模拟](../../packages/cli/__tests__/unit/task-history.test.js)、[MCP 观察](../../packages/cli/__tests__/unit/mcp-task-runtime.test.js) 和 [桌面桥接](../../desktop-app-vue/tests/integration/coding-agent-tool-events.test.js)。

## 存储基准和决定

执行 `npm --prefix packages/agent-sdk run build` 后运行 `node packages/agent-sdk/scripts/benchmark-task-runtime.mjs`。基线取 npm 0.2.20 的构建产物。每个长度预热 3 次，计时 30 次，表内单位为毫秒，每格按 P50 / P95 排列。加载使用新 store，未清除操作系统文件缓存。页读取发生在已加载记录上，独立只读实例会重新读盘。追加测试只覆盖 `recordEvent`。结果反映这台 Windows 主机的单次实验。

| 事件数 | 版本 | 加载            | 末 100 条       | 单次追加        | 追加后文件字节 |
| ------ | ---- | --------------- | --------------- | --------------- | -------------- |
| 100    | 基线 | 0.397 / 0.494   | 0.216 / 0.281   | 0.950 / 3.134   | 19,126         |
| 100    | 改后 | 0.683 / 0.877   | 0.206 / 0.252   | 3.775 / 4.383   | 19,126         |
| 1,000  | 基线 | 2.963 / 4.059   | 1.394 / 1.546   | 4.033 / 5.180   | 188,330        |
| 1,000  | 改后 | 2.739 / 4.845   | 0.132 / 0.253   | 3.537 / 5.083   | 188,330        |
| 10,000 | 基线 | 26.438 / 27.149 | 12.711 / 13.198 | 29.253 / 35.564 | 1,889,334      |
| 10,000 | 改后 | 25.944 / 28.208 | 0.149 / 0.233   | 12.965 / 15.620 | 1,889,334      |

进程峰值 RSS 从 188,868 KiB 变为 145,236 KiB。长历史加载 P95 增加约 4%，最近 100 条的缓存读取 P95 降低约 98%，追加 P95 降低约 56%。100 条时追加 P95 增加约 40%，超过原方案 110% 的建议上限，实际文件字节没有减少。中间构建曾测得短历史追加 P95 为 2.396 毫秒，最终构建重测采用表中数值。机器在测试期间还有其他磁盘负载，需在空闲机器复测才能判断短历史波动中有多少来自锁和校验开销。

**决定保留 JSON。** 对 10,000 条同样负载的粗略模拟，全量重写累计约 9.44 GB，逐事件追加并每 500 条保存快照约 21.7 MB。后者只计算序列化体积，未实现或测量日志适配器的刷盘、索引、崩溃恢复和尾部损坏处理。不能据此宣称已达到写入量降低 80% 的推广条件。若另行实施数据库迁移，按单人初估 5–8 人日安排适配与导入 2–3 天、双读比对和故障恢复 2–3 天、跨平台基准与回退演练 1–2 天。

## 额外复现的租约问题

在 [MCP 测试](../../packages/cli/__tests__/unit/mcp-task-runtime.test.js) 用本机 HTTP 服务模拟一次导出。远端报告 completed，返回结果后立即释放宿主租约，随后尝试保存。修复前测试意外成功并写出 result_saved。原因是 [会话租约](../../packages/cli/src/lib/session-host-lease.js) 检查当前会话时，旧句柄可以拿到无租约写入模式或同一进程的后继租约。

修复后在锁内核对原句柄是否已释放、租约标识、递增的写入凭证、进程和撤销代次。原样回放只有一次 tools/call 和一次 tasks/result，记录保留 completed，结果为空且没有交付记录。另用[接管测试](../../packages/cli/__tests__/unit/session-host-lease.test.js)验证释放前后及新宿主接管的边界，旧句柄不能再提交，新宿主正常。这两组共 37 项通过。

## 验证范围

| 验证       | 结果                                                                                                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 协议及分发 | 协议包 21 项通过，生成一致性检查通过。SDK 的 ESM、CommonJS 构建和两个内置副本哈希检查通过                                                                                          |
| SDK        | 10 个测试文件，124 项通过。覆盖真实 CLI 子进程、本地模拟模型、审批后写入临时文件、恢复会话及存储故障                                                                               |
| CLI        | 20 个定向测试文件，352 项通过，包含上面两组 37 项。另用 `vitest.e2e.config.js` 运行任务历史和请求分页，2 项通过。真实 CLI 子进程验证跨工作区拒绝、敏感字段过滤、翻页及最近用量记录 |
| VS Code    | 382 项单元测试通过，覆盖斜杠命令路由和回执映射                                                                                                                                     |
| JetBrains  | JDK 21 构建成功，冒烟测试 1,478 项通过。JUnit 共 1,089 项，通过 1,086 项，跳过 3 项，失败和错误均为 0                                                                              |
| 桌面       | 4 个测试文件共 106 项通过，包括主进程服务、渲染状态、桥接回放、历史面板分页和跨会话隔离                                                                                            |

磁盘不足采用故障注入，先写部分临时文件再抛出 ENOSPC。断言原文件逐字节不变、重开后仍为上次提交状态、锁和临时文件清理完成且后续保存成功。Windows 路径检查覆盖中文和空格、同名前缀目录、相对上跳、跨盘和读写权限。危险删除字符串只送给策略分类器。

早期运行中出现过 Vitest 工作进程启动、CLI 工作日志、MCP 交付和 SDK 恢复用例超时。保留原测试断言和时限，预加载依赖、降低并发后复跑。该阶段限 Windows 本地工程回放。未在真实编辑器或打包的 Electron 应用中进行独立界面验收，未运行真实付费模型、VERIFY01 36+9、发布或部署。

## 灰度与回退

在隔离工作区先比对 CLI 原始事件、工具调用和客户端展示。文件存储限本机同一进程命名空间，每个工作区使用独立目录。观察者用 `readOnly: true`，写入者可按需配置 `leaseMs`。陈旧写入失败后显式 `refresh` 并核对历史再决定是否接管。宿主监听 `runtime_error` 并等待 `flushRuntime()`，模型已输出时仍可能尚未持久化。

发现越权、误判或缺页时停用相关客户端历史入口和新增写入，保存原日志、快照及最后有效游标。不得混用会绕过锁的旧写入者。回退展示时继续用 CLI 最终回执核对审批。没有可核验依据的旧裁决不自动重写。

## 2026-12-31 发布跟进

[CLI 0.166.202](https://www.npmjs.com/package/chainlesschain/v/0.166.202) 和 [Open VSX 0.37.238](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.238) 已发布。JetBrains 0.4.252 已上传，待审核。商店公开版 [JetBrains 0.4.251](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1243445) 推荐 CLI **0.166.201**。Microsoft Marketplace 暂缓发布。

初次候选补齐会话租约保护后，[Linux 分片](https://github.com/chainlesschain/chainlesschain/actions/runs/52788904203/job/163403198987) 检出 context 帮助索引缺少 `--task-page`。重新生成索引后，本地 lazy-dispatch 25 项通过，最终提交 `41b2776b4053d32442d70c2a7b6106e4d40a11f0` 的该分片和此前受 node-gyp 安装失败影响的端到端分片均通过。

- [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/52795803439) 和 [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/52795811505) 在发行提交上通过 Linux 和 Windows 门禁。因托管运行器容量不足，npm 门禁记录了延期的 macOS 测试、三平台恢复汇总和 macOS 原生能力检查。
- [npm OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/52811866737) 先发布 Protocol，再发布 SDK，核验公开依赖后发布 CLI。下载三个归档核对 SHA-512、版本和来源提交。CLI 帮助可见 `--task-page`。
- [Open VSX](https://github.com/chainlesschain/chainlesschain/actions/runs/52817295976) 三平台通过。公开 VSIX 内的推荐 CLI 为 0.166.202。
- [JetBrains](https://github.com/chainlesschain/chainlesschain/actions/runs/52817301904/attempts/3) 在 Linux、Windows、macOS 上各验证 2024.2 和 2025.2。macOS 2024.2 的等待输入提示每轮测量 100 次，P95 首轮 [2,238 ms](https://github.com/chainlesschain/chainlesschain/actions/runs/52817301904/job/163494235301)，第二轮 [2,066 ms](https://github.com/chainlesschain/chainlesschain/actions/runs/52817301904/job/163516211362)，第三轮 [1,161 ms](https://github.com/chainlesschain/chainlesschain/actions/runs/52817301904/job/163530440671)。三轮使用同一提交与 2,000 ms 门槛，前两次超限仍需持续观察。

本版未开展新一轮 VERIFY01 36+9 或真实付费模型验收。历史得分只适用于原候选。自动晋级状态保持 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。
