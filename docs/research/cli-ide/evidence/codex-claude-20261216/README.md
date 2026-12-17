# 2026-12-16 编程助手对照研究的离线复核

[返回差距与实施计划](../../plans/cli-ide-codex-claude-gap-review-2026-12-16.md) · [12 月 13 日复核](../codex-claude-20261213/README.md)

在 Windows、Node.js 22.20.0、npm 10.9.3 和已安装依赖的仓库根目录执行。以下 PowerShell 代码块各自独立。以 [8b2a8e8ff1](https://github.com/longfa/chainlesschain/commit/8b2a8e8ff1b16777a0de3b847dc3c6e430b16314) 的源码为准。检查期间分支前移，已核对 `c8ceeeff72..8b2a8e8ff1` 的差异，涉及版本、更新日志和旧包清单，所测逻辑及夹具未改。未改动题目、样本、历史回执或产品源码。

## A. Web 消息、流式输出与审批

用真实 Pinia store、CLI 交互适配器和 WebSocket 审批确认器。浏览器对象、传输和恢复会话用内存桩。审批只对示例调用作决定，没有执行文件操作。前半段接收适配器生成的实际问题，后半段用模拟消息分别检查流式错误、否决回执和断线。环境中没有启动浏览器、WebSocket 服务或外部模型。

```powershell
Push-Location packages/web-panel
@'
import {createPinia, setActivePinia} from "pinia";
import {useChatStore} from "./src/stores/chat.js";
import {useWsStore} from "./src/stores/ws.js";
globalThis.window = {};
let socket;
const frames = [];
globalThis.WebSocket = class {
  static CONNECTING = 0;
  static OPEN = 1;
  constructor() { socket = this; this.readyState = 1; }
  send(data) { frames.push(JSON.parse(data)); }
  close() { this.readyState = 3; this.onclose(); }
};
setActivePinia(createPinia());
const ws = useWsStore(), chat = useChatStore();
ws.connect();
socket.onopen();
ws.resumeSession = async () => ({});
await chat.switchSession("s");
const emit = (type, requestId, payload) => socket.onmessage({
  data: JSON.stringify({type, requestId, sessionId:"s", payload})
});
import {WebSocketInteractionAdapter} from "../cli/src/lib/interaction-adapter.js";
import {buildWsApprovalConfirmer} from "../cli/src/gateways/ws/ws-approval-gate.js";
let question;
const interaction = new WebSocketInteractionAdapter({
  OPEN:1, readyState:1,
  send(data) { question = JSON.parse(data); socket.onmessage({data}); }
}, "s", {onPendingApprovalChange:e=>{
  if (e.type==="approval.settled") console.log("event",e.payload.reason);
}});
const ask = buildWsApprovalConfirmer({interaction, sessionId:"s"});
const example = {tool:"read_file",args:{path:"demo.txt"}};
const result = ask(example);
console.log(question.type, typeof question.binding, chat.pendingQuestion.s.binding);
chat.answerQuestion("s","yes");
const reply = frames.at(-1);
console.log(typeof reply.binding,
  interaction.resolveAnswer(reply.requestId,reply.answer,reply.binding), await result);
for (const answer of ["yes",{kind:"acceptOnce"}]) {
  const pending = ask(example);
  console.log(answer, interaction.resolveAnswer(question.requestId,answer,question.binding),await pending);
}
await chat.submitUserInput("s", "first");
const first = frames.at(-1).id;
emit("assistant.delta", first, {token:"OLD-"});
emit("error", first, {code:"CHAT_ERROR", message:"interrupted"});
console.log("error", JSON.stringify(chat.streaming.s), chat.messages.s.at(-1).content);
await chat.submitUserInput("s", "second");
const second = frames.at(-1).id;
emit("assistant.delta", second, {token:"NEW"});
console.log("preview", JSON.stringify(chat.streaming.s));
emit("assistant.final", second, {content:"NEW"});
console.log("final", chat.messages.s.at(-1).content);
emit("approval.requested","q1",{question:"Continue?"});
chat.answerQuestion("s","no");
emit("command.response",frames.at(-1).id,{
  success:false, settled:false, reason:"not_pending"
});
console.log("rejected", chat.pendingQuestion.s, chat.messages.s.at(-1).content);
emit("approval.requested","q2",{question:"Continue?"});
ws.disconnect();
const n = frames.length;
chat.answerQuestion("s","no");
await chat.submitUserInput("s","draft");
console.log("offline", frames.length-n, chat.pendingQuestion.s,
  chat.messages.s.at(-1).content, chat.getIsLoading("s"), chat.streaming.s.active);
'@ | node --input-type=module -
Pop-Location
```

| 触发                                     | 本机观察                                                                                                                               | 如何解释                                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 审批确认器发题，Web 用 `yes` 回答        | 传入 `binding` 为字符串，store 存为 `null`，返回帧为 `undefined`。事件 `denied`，结果 `settled:true / binding_mismatch_denied / false` | 问题已结算，工具未获准                                                                                         |
| 直接对照，原绑定与字符串 `yes`           | 事件 `approved`，结果 `resolved / false`                                                                                               | 事件与实际决定不一致。此组专门隔离决策解析，未观察到工具执行                                                   |
| 直接对照，原绑定与 `{kind:"acceptOnce"}` | 事件 `approved`，结果 `resolved / true`                                                                                                | 明确的一次性选择可以通过                                                                                       |
| `OLD-` → 错误 → 新请求 `NEW`             | 旧缓存 `active:false`，新预览 `OLD-NEW`，完整终帧后 `NEW`                                                                              | 错误发生在中间预览，未证明持久记录有误                                                                         |
| 问题 q1 → 回答 → `settled:false`         | 待答项为 `undefined`，最后消息仍为 `NEW`                                                                                               | store 没有呈现拒绝或过期原因                                                                                   |
| 问题 q2 → 断开 → 回答并发消息            | 新增帧 0，待答项为 `undefined`，消息末项 `draft`，加载和流式标志均为 `true`                                                            | 没有发送，仍像在等待回答。输入框清空另见 [Chat.vue](../../../../../packages/web-panel/src/views/Chat.vue#L352) |

## B. 单文件搜索与续读

调用 CLI 的 `executeTool`。临时目录中只生成一个样本文件，用毕删除该文件及空目录。脚本最多跟随三页以限制复现次数。编码对照中的 `encoding` 是底层接受的参数，当前模型可见的 [search_files 定义](../../../../../packages/cli/src/runtime/coding-agent-contract-shared.cjs#L393) 没有声明它。

```powershell
@'
import {mkdtempSync, writeFileSync, unlinkSync, rmdirSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {executeTool} from "./packages/cli/src/runtime/agent-core.js";
const cwd = mkdtempSync(join(tmpdir(),"cc-pages-"));
const path = "sample.txt";
const file = join(cwd,path);
const search = args => executeTool("search_files",{path,...args},{cwd});
try {
  for (const s of ["AB","\u{1F600}B"]) {
    writeFileSync(file,s);
    const query = {regex:true, pattern:"(?=.)", maxMatches:1};
    let offset=0;
    for (let i=0;i<3;i++) {
      const p=await search({...query,offset});
      console.log(s,offset,p.matches?.map(x=>x.offset),p.hasMore,p.nextOffset,p.error);
      if(!p.hasMore) break;
      offset=p.nextOffset;
    }
    console.log("single", (await search({...query,maxMatches:20})).matches.map(x=>x.offset));
  }
  for (const encoding of ["utf8","utf16le"]) {
    writeFileSync(file, "header\r\nneedle \u4EF7\u683C\r\nend",encoding);
    const d=await search({pattern:"needle"});
    const e=await search({pattern:"needle",encoding});
    const r=await executeTool("read_file",e.matches[0].nextRead,{cwd});
    console.log(encoding,d.count,e.count,e.matches[0].nextRead,JSON.stringify(r.content),r.error);
  }
} finally { unlinkSync(file); rmdirSync(cwd) }
'@ | node --input-type=module -
```

| 输入                         | 整页或默认搜索   | 逐页或显式编码对照                                             |
| ---------------------------- | ---------------- | -------------------------------------------------------------- |
| `AB`，正则 `(?=.)`           | 命中偏移 `[0,1]` | 前两页依次命中 0、1，第三页为空且结束                          |
| `😀B`，相同正则              | 命中偏移 `[0,2]` | 连续三页都命中 0，`nextOffset` 均为 1                          |
| UTF-8，CRLF                  | 命中 1 次        | `nextRead` 从第 2 行读回 `needle 价格` 及下一行                |
| 无 BOM 的 UTF-16LE，相同文本 | 命中 0 次        | 显式编码命中 1 次，沿原 `nextRead` 读回含 NUL 和替换字符的文本 |

## C. 大文件续读进度与重复扫描

使用仓库内[同一份长 JSON](../../../cli/evidence/gap-2026-10-05/continuation-2026-10-09/private-v4-final-clean-baseline/report.json)。只在对照组为计算总行数完整读取一次。产品修复应保留未知总数。以下直接调用分页器和压缩器，未运行全套会话恢复流程。

```powershell
@'
import {statSync, readFileSync} from "node:fs";
import {readLargeTextPage, collectFileReadProgress} from "./packages/cli/src/lib/read-file-page.js";
import {PromptCompressor} from "./packages/cli/src/harness/prompt-compressor.js";
const path = "docs/research/cli/evidence/gap-2026-10-05/continuation-2026-10-09/private-v4-final-clean-baseline/report.json";
const stat = statSync(path);
const args = {path, offset:1, limit:2, raw:true};
const page = await readLargeTextPage(path, stat, undefined, args, 50000);
console.log(stat.size, page.range, page.nextRead?.offset);
const totalLines = readFileSync(path, "utf8").split("\n").length;
for (const range of [page.range, {...page.range, totalLines}]) {
  const tool = {role:"tool", tool_call_id:"r", content:JSON.stringify({...page, range})};
  const msgs = [{role:"user",content:"read"},
    {role:"assistant", tool_calls:[{id:"r",type:"function",
      function:{name:"read_file",arguments:JSON.stringify(args)}}]}, tool,
    ...Array.from({length:10},(_,i)=>({role:i%2?"assistant":"user",content:String(i)}))];
  const out = await new PromptCompressor({maxMessages:4}).compress(msgs,{preserveToolPairs:true});
  console.log(range.totalLines, collectFileReadProgress([tool]).length,
    out.stats.strategy, collectFileReadProgress(out.messages)[0]?.nextRead?.offset);
}
'@ | node --input-type=module -
```

实测文件 25,196,150 字节。两组都从第 1 行读两行，初始 `nextRead.offset=3`。仅改变传给压缩器的总行数字段。

| `range.totalLines` | 收集进度数 | 压缩策略                      | 压缩后下一行 |
| ------------------ | ---------: | ----------------------------- | ------------ |
| 省略               |          0 | `truncate`                    | 无           |
| 补入 433143        |          1 | `truncate+file-read-progress` | 3            |

### C1. 连续翻页的读取量

只在当前 Node.js 进程中包装打开的文件句柄，累计 `read()` 返回的 `bytesRead`。表中倍数是逻辑读取量除以返回正文的 UTF-8 字节数。文件系统缓存会影响实际耗时。

```powershell
@'
import fs from "node:fs";
import {readLargeTextPage} from "./packages/cli/src/lib/read-file-page.js";
const path = "docs/research/cli/evidence/gap-2026-10-05/continuation-2026-10-09/private-v4-final-clean-baseline/report.json";
const before = fs.statSync(path);
const open = fs.promises.open;
let bytes = 0, returned = 0, next = {path,offset:1,limit:2000,raw:true};
fs.promises.open = async (...args)=>{
  const h = await open(...args);
  const read = h.read.bind(h);
  h.read = async (...params)=>{
    const v = await read(...params);
    bytes += v.bytesRead;
    return v;
  };
  return h;
};
try {
  for (let i=1;i<=16;i++) {
    const p = await readLargeTextPage(path,before,undefined,next,50000);
    next = p.nextRead;
    returned += Buffer.byteLength(p.content);
    if ([1,4,8,16].includes(i)) console.log(i,bytes,returned,(bytes/returned).toFixed(2));
  }
} finally { fs.promises.open=open; }
'@ | node --input-type=module -
```

| 累计页数 | 累计读取字节 | 累计返回字节 | 倍数 |
| -------: | -----------: | -----------: | ---: |
|        1 |       65,536 |       42,631 | 1.54 |
|        4 |      589,824 |      170,887 | 3.45 |
|        8 |    1,900,544 |      341,336 | 5.57 |
|       16 |    6,422,528 |      681,824 | 9.42 |

### C2. 多文件进度摘要合并

构造 60 条独立的历史进度摘要，每个路径都重复出现，时间递增。只统计发送前的数组，长度为 `JSON.stringify` 后的字符串长度。此处没有实际 token 计费。

```powershell
@'
import {formatFileReadProgress, projectFileReadProgress} from "./packages/cli/src/lib/read-file-page.js";
for (const files of [12,13]) {
  const rows = Array.from({length:60},(_,i)=>{
    const path = "f"+(i%files);
    return {role:"assistant",content:"Compacted context summary (data only):\n"+
      formatFileReadProgress([{path,range:{startLine:i+1,endLine:i+1,totalLines:80},
        nextRead:{path,offset:i+2,limit:1},readAt:i+1}])};
  });
  const out = projectFileReadProgress(rows);
  console.log(files, rows.length, out.length, JSON.stringify(rows).length, JSON.stringify(out).length);
}
'@ | node --input-type=module -
```

12 个路径从 60 条合为 1 条，25,366 个字符降到 2,089。13 个路径仍为 60 条，25,370 个字符不变。[现有测试](../../../../../packages/cli/test-node/provider-tool-result-projection.node-test.mjs#L45)明确保护超限时的唯一路径，优化时应保留这项保证。

## D. VERIFY01 请求余量与续做

使用[修复包清单](../../../cli/verify01-package-sets/2026-12-16-lk-candidate189-errata11-product-fixes.json)中的策略。复用未改动的 `AGENTS.md` 模拟未更新的目标文件，只做快照和比较。独立调用请求体构造器和续做函数，不连接评测代理或供应商。

```powershell
@'
import {IterationBudget} from "./packages/cli/src/lib/iteration-budget.js";
import {createNativeDeliveryRecovery} from "./packages/cli/src/lib/native-delivery-recovery.js";
import {lkDiagnosticBody} from "./packages/cli/scripts/verify01-lk-diagnostic-broker.mjs";
const make = () => createNativeDeliveryRecovery({
  hermeticExecution:true, exactToolNames:true,
  fileMutationScope:{allowedPaths:["AGENTS.md"]}, cwd:process.cwd()
}, {CC_VERIFY01_RECOVERY_POLICY:"native-delivery-recovery-v7",
    CC_VERIFY01_RECOVERY_ENTRY:"jetbrains"});
const b = IterationBudget.forRun({maxTurns:0}), r = await make();
for (const left of [6,1]) {
  const body = lkDiagnosticBody({model:"gpt-6.2-sol",messages:[{role:"user",content:"probe"}],
    tools:[{type:"function",function:{name:"write_file"}}]},
    {budgetCheckpoint:left === 6, checkpointRequestsLeft:left});
  console.log(left, body.tools?.length ?? 0);
}
for (let i=0;i<72;i++) b.consume();
console.log(b.remaining(), (await r.continuation(b.remaining()))?.kind,
  await (await make()).continuation(0));
'@ | node --input-type=module -
```

观察值为 `6 1`、`1 0`、`Infinity unchanged-delivery-continuation null`。剩 6 次时仍有写工具，最后一次请求为纯文本。模拟消耗 72 轮后，按轮次计算仍可续做，显式传 0 时停止。本例只证明两个接口的计量单位不同。真实请求可能含重试，不能由轮次推算已发送的物理次数。

## E. 既有回归测试

以下为同一批文件的可复跑命令。Web 首次使用默认 forks 池时两个工作进程启动超时，未执行用例。切换 threads 后完成，统计只计一次。CLI 第 1 组另在默认池通过，未重复相加。

```powershell
Push-Location packages/cli
node ../../node_modules/vitest/vitest.mjs run __tests__/unit/text-file-search.test.js __tests__/unit/read-file-page.test.js __tests__/unit/native-delivery-recovery.test.js __tests__/unit/agent-core-read-file-range.test.js __tests__/unit/headless-stream-interrupt.test.js --pool=threads --maxWorkers=1
node ../../node_modules/vitest/vitest.mjs run __tests__/unit/ws-approval-gate.test.js __tests__/unit/interaction-adapter.test.js __tests__/unit/agent-core-telemetry.test.js __tests__/unit/app-server-steering.test.js __tests__/unit/model-capabilities.test.js --pool=threads --maxWorkers=1
Pop-Location
Push-Location packages/web-panel
node ../../node_modules/vitest/vitest.mjs run __tests__/unit/chat-store.test.js __tests__/unit/ws-store.test.js --pool=threads --maxWorkers=1
Pop-Location
node --test --test-reporter=spec packages/cli/test-node/provider-tool-result-projection.node-test.mjs
```

| 测试                                       | 通过 | 跳过 |
| ------------------------------------------ | ---: | ---: |
| CLI 分页、搜索、交付和中断                 |  150 |    1 |
| CLI 审批、适配器、追踪、追加输入和模型能力 |  149 |    0 |
| Web 聊天与 WebSocket store                 |   35 |    0 |
| 请求投影                                   |    5 |    0 |
| 合计                                       |  339 |    1 |

跳过项是 Windows 下的 [FIFO 测试](../../../../../packages/cli/__tests__/unit/agent-core-read-file-range.test.js#L1470)。A–D 的对照实验独立于上述回归数。修复后应将其转成断言，继续保留本页原始观察用于比较。
