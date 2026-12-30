# ChainlessChain 对照 Claude Code 与 Codex 的差距复核与实施方案

2026-12-30 · 基线 [main 3ef53f5e0d](https://github.com/longfa/chainlesschain/commit/3ef53f5e0dc5df2586c47db825d1179574609dd2) · Windows / Node.js 22.20.0

> 下文记录实施前的基线和原始探针。[实施记录与验收结果](./claude-codex-implementation-status-2026-12-30.md)列出了修复后回放、性能数据和验证边界。

## 建议先做什么

**第一批只改任务记录的准确性。** CLI 已经能判断重复输入、回传审批裁决、关联工具请求。SDK 在转成任务历史时丢掉了部分语义。现在扩大接入面，可能让更多用户看到“任务失败”或“已批准”的错误提示。优先修这三处，再让 IDE 和桌面端依赖统一历史。

1. **先修三条记录链路**。把“已经接收”“实际执行”“验证通过”分开。审批以 CLI 回执为准，跨进程工具调用分开去重。新建回归先保留今天复现的失败。
2. **再让长任务可信地续读**。补用量口径、游标校验和单写入保护。先做只读历史和进度，再开放跨端恢复、取消等写操作。
3. **按实际收益决定是否扩建**。先复用 CLI 的租约、回执、MCP 日志和上下文账本。等本地恢复和写入开销有数据，再决定是否引入新的数据库或后端编排层。

承接 [12 月 29 日方案](./claude-codex-chainlesschain-optimization-2026-12-29.md) 和 [实施记录](./claude-codex-implementation-status-2026-12-29.md)。当前产品基线为 CLI 0.166.201、Agent SDK 0.2.20、Open VSX 0.37.237、JetBrains 0.4.251。发行提交 [53ad73904e](https://github.com/chainlesschain/chainlesschain/commit/53ad73904effdf4f989f48fc2136257e78080a34) 之后的提交集中在文档、网站和布局。此前已完成的任务标识、文件适配器、基础去重和分页保留。本轮是评估和复现，以下修复均待实施。

## 官方能力对照

截至核查日，GitHub 稳定发行与 npm 的 latest 一致。对照范围为开发代理、CLI、SDK 和 IDE 的行为。没有用同一批真实模型任务测评两家产品，不能据此排名。

| 可核实的变化                                                                                                                                                                                            | 本项目现状                                                                                                                                                                                                     | 对应决策                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [Claude Code 2.1.358，12 月 24 日](https://github.com/anthropics/claude-code/releases/tag/v2.1.358) 改进 Windows Git Bash 下涉及工作目录和通配符的目标判断                                              | CLI 有 [权限引擎](../../packages/cli/src/lib/permission-engine.js)，Windows 还涉及 PowerShell、Git Bash 和 IDE 宿主                                                                                            | 同一授权策略用三种入口做路径解析回归。只检查模拟目标，无法确定范围时展示实际目录并请求具体权限         |
| [Claude Code 2.1.354，12 月 21 日](https://github.com/anthropics/claude-code/releases/tag/v2.1.354) 针对多终端同时恢复会话、记忆加载上限和按路径询问增加明确反馈                                        | 文件快照已有单写入约束，第二个读取实例可能看不到新数据。CLI 有 [上下文来源账本](../../packages/cli/src/lib/context-source-ledger.js)                                                                           | 把当前写入者、快照版本、实际送入模型的内容范围放在用户能查到的位置                                     |
| [Codex CLI 0.180.0，12 月 23 日](https://github.com/openai/codex/releases/tag/rust-v0.180.0) 改进长时 MCP 调用跟踪。[实现记录](https://github.com/openai/codex/pull/68972) 按原线程、轮次和调用更新进度 | [MCP 运行时](../../packages/cli/src/lib/mcp-task-runtime.js) 已有 watch、onUpdate 和结果交付，双 IDE 能读保存的任务摘要                                                                                        | 复用既有轮询和交付逻辑，在原工具卡片更新状态，避免启动第二个轮询器或模型轮次                           |
| [Codex 云端线程恢复](https://github.com/openai/codex/pull/68767) 核对消息回执与所在轮次，[导出修复](https://github.com/openai/codex/pull/68976) 在历史不完整时保护已有文件                              | CLI 有持久输入回执。SDK 会把重复接收记为失败。游标超前时可能获得空页                                                                                                                                           | 先核对输入是否被接收，再查询执行结果。导出前验证历史连续性，缺页时保留原文件                           |
| [Codex 模型指南](https://developers.openai.com/codex/models/) 区分日常任务和复杂任务，[Claude 更新日志](https://code.claude.com/docs/en/changelog) 记录了 Opus / Sonnet 5.6 和各渠道差异                | [模型目录](../../packages/cli/src/lib/model-context-catalog.js) 已有 GPT-6.2 Sol、GPT-6.3 Astra 和 Claude 5.6。[LK 预设](../../packages/cli/src/lib/llm-channel-presets.js) 的默认值仍为 GPT-6.1 Sol、Opus 5.5 | 目录、端点可用性和用户选择分开显示。先核对账户权限、上下文、费率和工具支持，保留显式配置，避免静默换模 |

核查入口还包括 [OpenAI 更新日志](https://learn.chatgpt.com/docs/changelog)、[Claude Code npm](https://www.npmjs.com/package/@anthropic-ai/claude-code/v/2.1.358) 和 [Codex npm](https://www.npmjs.com/package/@openai/codex/v/0.180.0)。上表的产品变化按各自版本归属，未将全部能力归入最近一次补丁。

## 本地验证发现

已有回归共 **177 项通过**，其中 SDK 两个文件 35 项、CLI 五个文件 142 项。下面的额外探针覆盖了现有断言未能阻止的行为。附录 A 用模拟子进程向真实 AgentSession 输送事件，复用了仓库输入回执样本。附录 B 使用临时文件和计数适配器。另用上次从 npm 下载的 0.2.20 归档重放了等价输入，结果一致。

### P0 先保证记录与实际执行一致

| 编号              | 触发与观察                                                                                                                                                     | 原因和修改位置                                                                                                                                                                                                                                                       | 修复后的验收                                                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| A1 审批结果相反   | 本地写入同意后，模拟 CLI 返回超时拒绝。历史仅有一条同意记录                                                                                                    | [AgentSession.write](../../packages/agent-sdk/src/agent-session.ts) 在 stdin 排队时写入 `approval.resolved`。CLI 的 [最终裁决](../../packages/cli/src/runtime/headless-stream.js) 还可能拒绝。发送动作与裁决需分开，dispatch 接收 `approval_resolved` 后再落最终结果 | 同意、拒绝、超时、断管、迟到回复和重复回执逐项测。超时只展示拒绝及来源，断管未核实显示待核对。记录一次最终裁决                 |
| A2 恢复后漏记工具 | 同一任务的两个进程分别用 `tu-1` 完成 read_file 和 list_dir。请求两条，完成仅一条                                                                               | CLI 的工具计数器在进程内递增。SDK 的 runtimeRecordTool 只用 event.id，在 [recordTool](../../packages/agent-sdk/src/task-runtime.ts) 中对整个任务去重                                                                                                                 | 两次不同运行保留两条结果。同一运行重放相同回执仍只保留一条。缺少追踪字段时不能把不同运行合并                                   |
| A3 已接收误记失败 | 回放 [input-receipt.ndjson](../../packages/agent-sdk/__fixtures__/protocol/input-receipt.ndjson) 的重复输入回执，CLI 明示没有再次执行，SDK 任务终态却为 failed | [协议文档](../../packages/agent-sdk/docs/PROTOCOL.md) 已定义，SDK [ResultSubtype](../../packages/agent-sdk/src/protocol.ts) 未覆盖这个分支。dispatch 把除 success 和 interrupted 外的结果归入失败                                                                    | 首次接收、已接收未重跑、接收状态未知、原执行失败分别展示。重复请求不增加模型和工具调用。原结果不可查时明确待核对，不覆盖原终态 |

**影响范围**。A1 证明了记录可能与裁决相反，实际授权仍由 CLI 负责，未观察到越权执行。A2 证明结果被去重，不能由此推断工具没执行。A3 证明投影错误，不能据此自动重试。探针直接针对显式启用 runtime 的 SDK 调用方，未在原生 IDE 复现同样的界面错误。

### P1 用量、读取和持久化

| 编号        | 重放结果                                                                                                           | 处理办法                                                                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A4 用量字段 | 两次输入和输出分别为 3/5、7/11。历史保留两条 model.usage，摘要为 7/11，第二次缺失的缓存字段变成字符串 `[REDACTED]` | 按已知且有限的数值构建可选字段，缺失表示未知。分别提供本轮用量和任务累计。给每条用量声明增量、累计或未知口径，按请求去重。只有确认是独立增量时，本例合计才是 10/16 |
| A5 游标超前 | 读短历史时传 999，返回空页、nextCursor 999、hasMore false                                                          | 当前行为未违反既定分页约定，但调用方无法区分“已读完”和“拿错游标”。新增可协商的高水位、历史代次和游标失效提示。旧接口保持兼容。导出发现缺页时保留旧文件             |
| B1 多实例   | A 创建，B 缓存 queued，A 推进至 planning，B 仍读到 queued。B 再写 paused 后，新实例只读到创建和暂停                | 第二次写入超出文件适配器单写入者约定，属于已知边界。先让第二个宿主只读并支持刷新，接管时校验租约和版本。旧写入者失去资格后拒绝保存                                 |
| B2 全量快照 | 同一任务追加 500 个小事件，最后一次序列化 92,317 字节，累计序列化 23,209,490 字节                                  | readSince 虽然返回分页，底层仍加载完整记录。先测真实目录延迟与内存，再比较追加事件和周期快照。现有 JSON 作为可回退格式保留                                         |

B2 的计数包含创建事件，负载是固定的 `{ size: 16 }`。50、100、250、500 次追加对应累计 254,407、965,890、5,857,240、23,209,490 字节。数字是调用 save 时的 JSON 字节和，不代表物理磁盘写入、用户时延或生产吞吐量。

## 实施顺序与验收

以下为单名熟悉仓库的开发者的初估，按有效开发人日计算，不含商店审核、托管资源排队和独立实机验收时间。A1 至 A3 的修复不依赖数据库改造。第一批完成后即可独立评审。

| 顺序与估算 | 负责模块                      | 具体交付和完成条件                                                                                                                                                                                                                                          |
| ---------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 · 1 天   | SDK、协议                     | 在 [AgentSession 测试](../../packages/agent-sdk/__tests__/agent-session.test.ts) 和 [存储测试](../../packages/agent-sdk/__tests__/task-runtime.test.ts) 中固定 A1 至 A5。先提交能暴露差异的断言和原始流，补充旧版本缺字段样本。CLI 的重复输入测试保留原判定 |
| 2 · 2–3 天 | SDK、CLI 协议维护者           | 修正 A1 至 A3。扩充结果类型、回执关联和工具键。通过协议生成一致性、两种模块构建、同一输入流重放。同步两个 SDK 副本并核对哈希。对旧记录只追加更正和依据，不改写历史裁决                                                                                      |
| 3 · 2–3 天 | SDK、CLI 存储                 | 修正 A4、A5，增加 B1 的只读刷新、陈旧写入拒绝与接管验证。测试进程退出、锁过期、损坏快照、空间不足、重复消费。每次中断后都能读到最后成功提交的版本或明确的恢复错误                                                                                           |
| 4 · 3–5 天 | CLI、VS Code、JetBrains、桌面 | 先以只读方式展示任务历史，接入原有 MCP 状态。对同一批事件核对每个入口的时间线、工具结果、审批来源、恢复建议及重复提示。CLI 不可用时显示最后同步时间。接管和取消另设开关                                                                                     |
| 5 · 2–3 天 | CLI、模型适配、测试           | 增加上下文来源、实际模型、缓存命中和用量口径说明。完成 Windows 路径授权模拟回归。对 B2 进行基准测试并给出保留或迁移存储的决定，数据库迁移单独估算                                                                                                           |

首批约 3–4 人日，五批合计约 10–15 人日。第 4 批依赖第 2、3 批的稳定协议，第 5 批中的模型展示和路径测试可以独立推进。

### 关键接口和兼容性

- **任务和运行**。保留 taskId 作为宿主关联键、session_id 作为会话恢复键。工具结果按任务、运行和调用 ID 组合去重。优先用 trace_id，缺失时由宿主在每次启动生成运行 ID 并在接收层持久化，重放复用该 ID。事件本身缺少调用 ID 时，使用已保存的事件身份或标记为不可确定，禁止靠名称、文本相似度猜测。
- **输入和审批**。按会话与 client_message_id 查询输入回执，核对原事件引用。同一 ID 的内容冲突必须显式拒绝。传输排队、服务端接收、实际执行和验证结果分别记录。审批关联运行、请求 ID 和已有的作用域绑定。旧 CLI 缺最终回执时保留待核对，不能据此放行或扩大权限。
- **持久化**。参考 [EventRuntimeStore](../../packages/cli/src/lib/event-runtime-store.js) 已有的租约和递增写入凭证，保留 [JsonFileTaskPersistence](../../packages/agent-sdk/src/task-runtime-file.ts) 的原子替换。检查版本和写入必须在同一临界区完成。写失败后由宿主处理 runtime_error 并等待 flushRuntime，避免把“模型已回答”显示为“证据已保存”。SDK 不直接依赖 CLI 的私有模块。
- **跨端**。[VS Code](../../packages/vscode-extension/src/chat/agent-session.js) 与 [JetBrains](../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/AgentChatSession.java) 已传递任务 ID，[桌面端](../../desktop-app-vue/src/main/ai-engine/code-agent/coding-agent-session-service.js) 已接收元数据。检索实际入口未发现它们统一实例化 TaskRuntimeStore 的证据。优先由运行宿主提供只读查询，IDE 按游标订阅。不同工作区的相同 taskId 必须隔离，授权检查独立执行。
- **MCP**。由一个 watch 跟踪同一任务，状态区分远端运行、远端结束、结果已保存和交付失败。界面显示最后更新、下一步和取消是否已确认。断线重连先读日志和已有回执。远端效果不明时只查状态，禁止直接重新提交。
- **上下文与费用**。将配置上限、提供方实际限制、已使用量、预留输出和被截断的来源分别列出。按真实提供方窗口运行。模型目录只作能力参考，价格缺失显示未知。先用固定输入比较压缩前后保留的工具请求与结果、审批、未完成项目和缓存使用，避免只看 token 降幅。

### 上线条件和回退

1. **可重复验收**。用 A1–A5、B1–B2 建立固定输入。另测同一运行重复回执、无 trace_id、取消后迟到结果、输入确认前后掉线、MCP 远端完成而本地保存失败。每条记录输入、模型实际收到的内容、工具实际执行次数和最终界面。模拟实验不声称模型已运行。
2. **正确性先行**。固定样本中误报批准、重复触发外部动作、遗漏独立工具结果、重复输入误报执行失败均要求为 0。运行结果未知必须单列。四个入口分别回放，保留原生验收与工程回放两类结果。未验证的入口单独列出。
3. **性能再决策**。用 100、1,000、10,000 条事件测冷启动、单次追加和读最近 100 条的 P50/P95、峰值内存、落盘字节数。每组固定设备、负载、预热和至少 30 次重复。建议相同负载下追加 P95 不高于基线 110%，长历史写入量至少减少 80% 才推广新适配器。阈值为建议，尚无生产基线。
4. **灰度**。先在测试工作区旁路记录并比较新旧结果，随后逐个开启只读界面。发生错误裁决、越权读取、漏记或重复动作立即关闭新投影及写入口，保留原始日志、旧快照和最后成功游标。关闭展示不能恢复旧版错误的审批结论，回到 CLI 权威记录核对。存储迁移需先验证从备份恢复和新旧事件序号对齐。
5. **发布边界**。若后续决定发布，按子 npm 包、CLI、IDE、移动和桌面顺序核验。沿用 GitHub Actions OIDC 与仓库规定的精确提交门禁。本报告不触发发版、生产部署、真实付费模型或 VERIFY01 36+9 活动，已有独立验收成绩不变。

## 复现附录

在仓库根目录、已安装开发依赖的环境执行。测试命令为本轮实际运行范围。若 SDK 没有本地 dist，先执行 `npm --prefix packages/agent-sdk run build`。下列探针使用 CommonJS，分别保存为仓库根目录下的临时 `.cjs` 文件并用 Node 运行即可。探针 A 使用内存中的假子进程，B 在系统临时目录写测试快照。两者均无需模型密钥。

```sh
npm --prefix packages/agent-sdk run test -- __tests__/task-runtime.test.ts __tests__/agent-session.test.ts
npm --prefix packages/cli run test -- __tests__/unit/headless-stream.test.js __tests__/unit/headless-stream-coalesce.test.js __tests__/unit/mcp-task-runtime.test.js __tests__/unit/event-runtime-store.test.js __tests__/unit/context-source-ledger.test.js
```

### A · 三次启动和一条重复输入

第一个进程演示迟到的审批与独立的只读工具记录。第二个进程复用工具编号，第三个进程重放仓库的重复输入确认。观察输出中的请求数、完成数、裁决、用量字段、任务状态和游标。

```js
const { EventEmitter } = require("node:events");
const { AgentSession, TaskRuntimeStore } = require("./packages/agent-sdk");

async function run() {
  const receipt = require("node:fs")
    .readFileSync(
      "packages/agent-sdk/__fixtures__/protocol/input-receipt.ndjson",
      "utf8",
    )
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
  const sid = receipt[0].session_id;
  const runtime = new TaskRuntimeStore();
  const taskId = "review";
  for (const trace_id of ["a", "b", "c"]) {
    const child = Object.assign(new EventEmitter(), {
      stdin: Object.assign(new EventEmitter(), { write: () => true }),
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
    });
    const session = new AgentSession({
      runtime,
      taskId,
      spawn: () => child,
      ...(trace_id !== "a" ? { resume: sid } : { sessionId: sid }),
    });
    session.start();
    const push = (event) =>
      child.stdout.emit(
        "data",
        Buffer.from(
          JSON.stringify({ trace_id, session_id: sid, ...event }) + "\n",
        ),
      );
    push({ type: "system", subtype: "init", model: "m" });
    const clientMessageId = trace_id === "a" ? "m1" : "client-1";
    session.send("test", { clientMessageId });
    if (trace_id === "c") {
      push(receipt[1]);
      push(receipt[2]);
      await session.flushRuntime();
      child.emit("exit", 0);
      break;
    }
    if (trace_id === "a") {
      push({ type: "approval_request", id: "p", tool: "example", args: {} });
      session.write({ type: "approval", id: "p", approve: true });
      push({
        type: "approval_resolved",
        id: "p",
        approved: false,
        via: "timeout",
      });
    }
    const tool = trace_id === "a" ? "read_file" : "list_dir";
    push({ type: "tool_use", tool, id: "tu-1" });
    push({ type: "tool_result", tool, id: "tu-1", is_error: false });
    const usage =
      trace_id === "a"
        ? { input_tokens: 3, output_tokens: 5, cache_read_input_tokens: 2 }
        : { input_tokens: 7, output_tokens: 11 };
    push({
      type: "result",
      subtype: "success",
      is_error: false,
      result: "ok",
      usage,
    });
    await session.flushRuntime();
    child.emit("exit", 0);
  }
  const { state, events, evidence } = await runtime.getTask(taskId);
  for (const type of [
    "tool.requested",
    "tool.completed",
    "approval.resolved",
    "model.usage",
  ])
    console.log(
      type,
      events.filter((e) => e.type === type).map((e) => e.payload),
    );
  console.log("state", state);
  console.log("usage", evidence.usage);
  console.log("cursor", await runtime.readSince(taskId, 999, 1));
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
```

### B · 多实例与序列化开销

第二个写入者只用于暴露适配器边界。禁止拿真实任务目录执行覆盖实验。

```js
const {
  TaskRuntimeStore,
  JsonFileTaskPersistence,
} = require("./packages/agent-sdk");
const { mkdtemp } = require("node:fs/promises");
const { join } = require("node:path");
const { tmpdir } = require("node:os");

async function run() {
  const dir = await mkdtemp(join(tmpdir(), "cc-research-"));
  const open = () =>
    new TaskRuntimeStore({ persistence: new JsonFileTaskPersistence(dir) });
  const a = open(),
    b = open();
  await a.createTask({}, { taskId: "x" });
  await b.getTask("x");
  await a.transition("x", "planning");
  console.log(
    "cached/fresh",
    (await b.getTask("x")).state,
    (await open().getTask("x")).state,
  );
  await b.transition("x", "paused");
  console.log(
    "events",
    (await open().getTask("x")).events.map((e) => e.type),
  );

  let total = 0,
    last;
  const s = new TaskRuntimeStore({
    persistence: {
      load: async () => null,
      save: async (record) => {
        last = Buffer.byteLength(JSON.stringify(record));
        total += last;
      },
    },
  });
  await s.createTask({}, { taskId: "t" });
  for (let i = 1; i <= 500; i++) {
    await s.recordEvent("t", "message.delta", { size: 16 });
    if ([50, 100, 250, 500].includes(i)) console.log(i, last, total);
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
```
