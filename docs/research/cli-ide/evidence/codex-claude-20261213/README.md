# 2026-12-13 对照研究的离线复核

[返回差距报告](../../plans/cli-ide-codex-claude-gap-review-2026-12-13.md)

基线为 `8a66137a3ecf250f56febade2d4dd341600033a1`。环境为 Windows、Node.js 22.20.0、Vitest 4.1.10。以下脚本只读取仓库、构造本地输入或调用模拟函数。没有访问模型服务、用户会话或真实 WebSocket。结果只描述这个提交。

## 1. 从交付回执复算

在仓库根目录用 `node --input-type=module` 从标准输入执行下面的 JavaScript。读取[原批次](../../../cli/evidence/verify01-release186-campaign-20261212.json)的最终判定，只借用[勘误四审计](../../../cli/evidence/verify01-task-edition-2-errata-4-20261212/audit.json)中指向同一旧计划的样本映射。

```js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) =>
  JSON.parse(readFileSync("docs/research/cli/evidence/" + file, "utf8"));
const a = read("verify01-release186-campaign-20261212.json");
const b = read("verify01-task-edition-2-errata-4-20261212/audit.json");
assert.equal(a.campaign.planDigest, b.previousPlanDigest);
const samples = new Map(a.samples.map((s) => [s.sampleId, s]));
assert.equal(samples.size, 45);
const deliveries = new Map();
for (const s of samples.values()) {
  for (const c of s.checks.flat()) {
    const row = [c.sample, c.round, c.requests, c.deliveryArchiveDigest];
    if (deliveries.has(c.delivery))
      assert.deepEqual(deliveries.get(c.delivery), row);
    deliveries.set(c.delivery, row);
  }
}
function show(name, list) {
  const ids = new Set(list.map((s) => s.sampleId));
  const wins = [0, 1, 2].map(
    (r) => list.filter((s) => s.passedRound === r).length,
  );
  const requests = [...deliveries.values()]
    .filter(([id]) => ids.has(id))
    .reduce((n, [, , k]) => n + k, 0);
  console.log(
    name,
    list.length,
    wins,
    list.filter((s) => s.passed).length,
    requests,
  );
}
show("all", a.samples);
for (const r of [0, 1, 2]) {
  const rows = [...deliveries.values()].filter(([, round]) => round === r);
  console.log(
    "round",
    r,
    rows.length,
    rows.reduce((n, [, , k]) => n + k, 0),
  );
}
for (const entry of ["cli", "vscode", "jetbrains"]) {
  show(
    entry,
    a.samples.filter((s) => s.checks[0][0].group.endsWith("-" + entry)),
  );
}
const paired = b.samples.filter((s) => s.mode === "first-run");
show(
  "first",
  paired.map((s) => samples.get(s.sampleId)),
);
show(
  "matched",
  paired.map((s) => samples.get(s.taskId)),
);
show(
  "ordinary",
  a.samples.filter((s) => s.sampleId.startsWith("verify-")),
);
show(
  "failed",
  a.samples.filter((s) => !s.passed),
);
console.log(
  "failed twice",
  paired
    .filter(
      (s) => !samples.get(s.taskId).passed && !samples.get(s.sampleId).passed,
    )
    .map((s) => s.taskId),
);
```

分组行依次输出样本数、首轮与两轮修正各自新增的通过数、最终通过数、去重后的请求数。轮次行输出轮次、交付数、请求数。

```text
all 45 [ 30, 2, 2 ] 34 2902
round 0 45 1678
round 1 15 655
round 2 13 569
cli 15 [ 11, 1, 0 ] 12 993
vscode 15 [ 10, 1, 1 ] 12 1006
jetbrains 15 [ 9, 0, 1 ] 10 903
first 9 [ 4, 0, 1 ] 5 721
matched 9 [ 3, 0, 1 ] 4 1064
ordinary 36 [ 26, 2, 1 ] 29 2181
failed 11 [ 0, 0, 0 ] 0 1495
failed twice [ 'verify-03', 'verify-04', 'verify-09' ]
```

`matched` 是 `ordinary` 的子集。样本按 `sampleId` 计分，轮次按 `passedRound` 归属。请求按交付编号去重并核对归档摘要。`verify-34` 的两张验收回执指向同一份交付 `16615844508`，直接加总会重复计入 5 次请求。去重后与 `usage.requests` 一致。原批次的替代宿主与外部中断可查 `campaign.macosSubstitutions` 和 `interruptions`。

## 2. 模型配置与 Web 任务列表

同样从仓库根目录运行。模型只检查内置配置，未设置显式窗口或自定义价格。Web 探针直接调用消息处理函数，用空列表和初始化异常作对照。

```js
import { resolveModelCapabilityProfile } from "./packages/cli/src/lib/model-capabilities.js";
import { lookupRate } from "./packages/cli/src/lib/llm-pricing.js";
for (const model of ["gpt-6.1-sol", "gpt-6.2-sol", "gpt-6.3-astra"]) {
  const p = resolveModelCapabilityProfile({
    provider: "openai",
    baseUrl: "https://api.openai.com/v1",
    model,
  });
  console.log(
    model,
    p.windowSource,
    p.windowAssumed,
    p.contextWindowTokens,
    p.runtimeProtocol,
    lookupRate("openai", model)?.pattern ?? null,
  );
}

import { ChainlessChainWSServer } from "./packages/cli/src/gateways/ws/ws-server.js";
for (const fail of [false, true]) {
  const fake = {
    _ensureTaskManager: async () => {
      if (fail) throw new Error("fixture unavailable");
    },
    _taskManager: { list: () => [] },
    _send: (_, message) => console.log({ fail, message }),
  };
  await ChainlessChainWSServer.prototype._handleTasksList.call(fake, "x", {});
}
```

```text
gpt-6.1-sol official-model-docs false 1050000 openai-responses gpt-6.1-sol
gpt-6.2-sol provider-default true 128000 chat-completions null
gpt-6.3-astra provider-default true 128000 chat-completions null
{ fail: false, message: { id: 'x', type: 'tasks-list', tasks: [] } }
{ fail: true, message: { id: 'x', type: 'tasks-list', tasks: [] } }
```

## 3. Agent 循环的两个边界条件

使用项目现有的[测试适配器](../../../../../packages/cli/__tests__/helpers/test-model-egress.js)与真实 `agentLoop`。下面代码的相对路径以 `packages/cli/__tests__/unit/` 为准。复核时在该目录临时保存为 `research-gap-20261213-temporary.test.js`，从 `packages/cli` 执行 `npm test -- __tests__/unit/research-gap-20261213-temporary.test.js --disableConsoleIntercept --silent=false`。探针断言确保进入目标分支，业务判断取自日志。修复后应按主报告的验收条件更新预期。

```js
import { it, expect } from "vitest";
import { agentLoop } from "../helpers/test-model-egress.js";
import { TelemetryRecorder } from "../../src/lib/telemetry/span-recorder.js";

it("compares three local model outcomes", async () => {
  for (const mode of ["ok", "throw", "partial"]) {
    const recorder = new TelemetryRecorder();
    const failure = new Error("fixture stream incomplete");
    const events = [];
    let thrown;
    const chatFn = async () => {
      if (mode === "throw") throw failure;
      const message = { role: "assistant", content: "example" };
      if (mode === "partial") return { message, streamFailure: failure };
      return { message, usage: { prompt_tokens: 2, completion_tokens: 1 } };
    };
    try {
      for await (const event of agentLoop([{ role: "user", content: "test" }], {
        provider: "custom",
        model: "fixture",
        baseUrl: "http://127.0.0.1:1/v1",
        chatFn,
        recorder,
        runnableProviderFallback: false,
        maxIterations: 1,
      }))
        events.push(event.type);
    } catch (e) {
      thrown = e.message;
    }
    const spans = recorder.spans().filter((s) => s.name === "agent.model");
    console.log(
      JSON.stringify({
        mode,
        thrown,
        events,
        status: spans.map((s) => s.status),
      }),
    );
    expect(spans).toHaveLength(1);
    if (mode === "partial") expect(thrown).toBe(failure.message);
  }
});

it("observes the pending input boundary", async () => {
  for (const timing of ["before", "during"]) {
    const events = [];
    let pending = timing === "before";
    const messages = [
      { role: "system", content: "system" },
      { role: "user", content: "old" },
      { role: "assistant", content: "old answer" },
      { role: "user", content: "earlier" },
      { role: "assistant", content: "earlier answer" },
      { role: "user", content: "original request" },
    ];
    const opts = {
      shouldYieldToUser: () => {
        events.push("check=" + pending);
        return pending;
      },
      autoMicroCompact: false,
      _autoCompactor: {
        shouldAutoCompact: () => true,
        compress: async () => {
          pending = true;
          events.push("input pending");
          return {
            messages: [
              messages[0],
              { role: "assistant", content: "summary" },
              messages.at(-1),
            ],
            stats: {
              saved: 0,
              canonicalAlreadySettled: true,
              canonicalReceipt: { status: "committed" },
            },
          };
        },
      },
      chatFn: async (input) => {
        events.push(
          "model sees " + input.filter((m) => m.role === "user").at(-1).content,
        );
        return {
          message: { role: "assistant", content: "done" },
          usage: { input_tokens: 1, output_tokens: 1 },
        };
      },
    };
    for await (const e of agentLoop(messages, opts))
      events.push(e.type + (e.reason ? " " + e.reason : ""));
    console.log(JSON.stringify({ timing, events }));
    expect(events).toContain(
      timing === "before" ? "run-ended user-input-pending" : "compaction",
    );
  }
});
```

| 输入                               | 观察到的顺序或结果                                                                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 完整响应                           | `token-usage` → `response-complete` → `run-ended`，模型 span 为 `ok`                                                                                                |
| 直接抛错                           | `model-usage-unknown` → 向调用方抛错，模型 span 为 `error`                                                                                                          |
| 返回部分内容并携带 `streamFailure` | `model-usage-unknown` → 向调用方抛出同一个错误，模型 span 为 `ok`                                                                                                   |
| 进入循环前已有输入                 | `check=true` → `run-ended user-input-pending`，模型调用 0 次                                                                                                        |
| 压缩期间新增输入                   | `check=false` → `input pending` → `compaction` → `model-usage-started` → `model sees original request` → `token-usage` → `response-complete` → `run-ended complete` |

第二个探针只切换“有输入等待”的标志，用来验证循环是否再次询问宿主。它没有模拟 IDE 文本传输，也不能判断下一轮是否永久丢失输入。

## 4. 已有测试覆盖

本次另跑了 `packages/cli/__tests__/unit/` 下 8 个既有测试文件，共 230 项，最终全部通过。第一批 6 个文件共 179 项，第二批 2 个文件共 51 项。第一次受限环境下有 5 项在设置目录的 `realpath` 处遇到 `EPERM`，获准在沙箱外重跑后全部通过。以上计数排除了临时探针，未运行全仓测试、跨平台安装和真实 IDE 验收。

- 第一批包括 `agent-core-telemetry`、`native-delivery-recovery`、`model-capabilities`、`worktree-cleanup-safety`、`headless-stream-interrupt`、`mcp-client-list-changed`。
- 第二批包括 `agent-core-autocompact`、`model-catalog-review`。文件后缀均为 `.test.js`。
