# 2026-12-20 编程助手对照研究的离线复核

[返回实施方案](../../plans/cli-ide-codex-claude-gap-review-2026-12-20.md) · [研究索引](../../../README.md)

> 修复后的验证见[实施记录](../../implementation/cli-ide-codex-claude-progress-2026-12-20.md)和[本轮工程重放](#j-本轮工程重放)。复测 A 时捕获 `high --fix` 的预期异常再运行下一项。C 的无标识旧帧有歧义，应保留待核对状态，带标识用例见[并行事件样例](../../../../../packages/web-panel/__tests__/fixtures/parallel-tool-events.mjs)。D 可删去手动 `connect`。G 另附[同稿核对脚本](./same-draft.mjs)和[历史统计](./same-draft.json)。

基线为 GitHub main [7ccfa419c4](https://github.com/longfa/chainlesschain/commit/7ccfa419c4da63276bc314030dcbf3145225685b)。初查时为 `604febec7c`，其后两处差异仅涉及 VS Code README 和文档部署脚本。以下代码块从仓库根目录在 PowerShell 独立执行，实测 Windows、Node.js 22.20.0、npm 10.9.3、已安装仓库依赖。C 使用 Node 的同步模块钩子，建议复核时使用同版 Node。

A 至 H 记录修复前的复现条件和观察，I 记录基线定向测试。基线探针使用本地输入，G 只读取历史证据。修复后按[主文的验收条件](../../plans/cli-ide-codex-claude-gap-review-2026-12-20.md)判断。本轮 VERIFY01 36+9 已获用户授权，线上结果按独立回执另行记录，不计入本文的工程重放。

## A. CLI 审阅

本地空 Git 仓库内只放两个标记，先建范围外文件，再建范围内文件。使用真实 Git 和 `runReview`，模型用替身捕获传入的提示词。最后两个评论用例额外替换了 Git 差异与 PR 查询，只测返回值。

每行记录档位、参数、调用次数、首个调用的特征、特征组合数、退出码和内部失败数。五个特征依次为权限模式、范围外连续文本、范围内连续文本、范围内逐字符换行、范围外逐字符换行。特征组合数为 1 表示同一轮所有调用在这五项上一致。

| 输入                               | 观察                                                                 |
| ---------------------------------- | -------------------------------------------------------------------- |
| 只有 `note.txt`，限 `src/`，medium | 仍调用 1 次，包含范围外标记                                          |
| 再加入 `src/new.js`，medium        | 1 次，两个连续标记都在                                               |
| 同一目录，high                     | 4 次，两个标记均逐字符换行                                           |
| high，四路 `[]` 对照四路截断文本   | 输出 JSON 完全相同，total 均为 0。退出码分别为 0、1，内部失败数 0、4 |
| high 加 fix，对照再加 single       | 4 次 plan 对 1 次 acceptEdits，均退出 0。替身没有实际编辑            |
| 评论草拟，`[]` 与截断文本          | 都是 empty=false、isError=false、0 条发现                            |

```powershell
@'
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {execFileSync} from "node:child_process";
import {runReview,runReviewComment} from "./packages/cli/src/commands/review.js";

const base=fs.realpathSync(os.tmpdir());
const cwd=fs.mkdtempSync(path.join(base,"cc-review-"));
const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8"});
try {
  if (Object.keys(process.env).some(k=>/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR)$/.test(k)))
    throw new Error("Use a terminal without Git directory overrides");
  git("init","-q");
  git("-c","user.name=Fixture","-c","user.email=test@example.invalid",
      "-c","core.hooksPath="+path.join(cwd,"no-hooks"),"commit",
      "--no-gpg-sign","--allow-empty","-qm","test: empty fixture");
  fs.mkdirSync(path.join(cwd,"src"));
  const outside="OUTSIDE_MARKER",inside="INSIDE_MARKER";
  fs.writeFileSync(path.join(cwd,"note.txt"),outside);
  async function probe(effort,flags={},answer="[]") {
    const calls=[];
    let stdout="";
    const result=await runReview({cwd,paths:["src/"],effort,outputFormat:"json",...flags},{
      loadConfig:()=>({}),applyConfigLlmDefaults:()=>{},
      writeOut:s=>stdout+=s,writeErr:()=>{},
      runAgentHeadless:async o=>{
        const has=s=>o.prompt.includes(s);
        calls.push([o.permissionMode,has(outside),has(inside),has([...inside].join("\n")),has([...outside].join("\n"))]);
        return {result:answer,exitCode:0,isError:false};
      }
    });
    console.log(effort,flags,calls.length,JSON.stringify(calls[0]),new Set(calls.map(c=>JSON.stringify(c))).size,result.exitCode,result.failures?.length);
    return stdout;
  }
  await probe("medium");
  fs.writeFileSync(path.join(cwd,"src","new.js"),inside);
  await probe("medium");
  const ok=await probe("high");
  const bad=await probe("high",{},"truncated...");
  console.log("same JSON",ok===bad,JSON.parse(ok).summary.total);
  await probe("high",{fix:true});
  await probe("high",{fix:true,single:true});
  for (const answer of ["[]","truncated..."]) {
    const r=await runReviewComment({cwd},{
      resolvePr:()=>({baseRefName:"main"}),git:args=>args[0]==="rev-parse"?"true":"diff",
      loadConfig:()=>({}),applyConfigLlmDefaults:()=>{},
      runAgentHeadless:async()=>({result:answer,isError:false})
    });
    console.log("comment",answer,r.empty,r.isError,r.findings.length);
  }
} finally {
  if (path.dirname(fs.realpathSync(cwd))===base && path.basename(cwd).startsWith("cc-review-"))
    fs.rmSync(cwd,{recursive:true,force:true});
}
'@ | node --input-type=module
```

## B. VS Code 多文件保存

基线探针让真实的 `openMultiDiff` 调用模拟编辑器，`applyEdit` 都成功。两个文件均为修改操作，磁盘使用真实临时文件，保存失败时保留脏缓冲区。三组返回均为 `accepted`、`applied=2`、`total=2`。磁盘依次为 `[new,new]`、`[new,old]`、`[old,old]`，脏状态依次为 `[false,false]`、`[false,true]`、`[true,true]`。真实宿主的重放结果见 J。

```powershell
@'
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createVscodeEditorFacade} from "./packages/vscode-extension/src/vscode-facade.js";
const base=fs.realpathSync(os.tmpdir());
const cwd=fs.mkdtempSync(path.join(base,"cc-save-"));
try {
  for (const flags of [[true,true],[true,false],[false,false]]) {
    const docs=new Map();
    const files=["a.js","b.js"].map((name,i)=>{
      const p=path.join(cwd,name);
      fs.writeFileSync(p,"old");
      docs.set(p,{uri:{fsPath:p},text:"old",isDirty:false,
        positionAt:n=>n,getText(){return this.text},
        async save(){
          if(!flags[i]) return false;
          fs.writeFileSync(p,this.text);
          this.isDirty=false;
          return true;
        }});
      return {path:p,originalText:"old",modifiedText:"new"};
    });
    let id=0;
    const vscode={
      l10n:{t:m=>m},Uri:{file:p=>({fsPath:p,scheme:"file",toString:()=>p})},
      Range:class{},WorkspaceEdit:class {
        replace(uri,range,text){this.doc=docs.get(uri.fsPath);this.text=text}
      },
      commands:{executeCommand:async()=>{}},
      window:{showInformationMessage:async()=>"Accept all"},
      workspace:{
        openTextDocument:async uri=>docs.get(uri.fsPath)||
          {uri:{toString:()=>"untitled:"+(++id)},getText:()=>uri.content},
        applyEdit:async e=>{e.doc.text=e.text;e.doc.isDirty=true;return true}
      }
    };
    const r=await createVscodeEditorFacade(vscode).openMultiDiff({files});
    console.log(flags,r.outcome,r.applied,r.total,
      files.map(f=>fs.readFileSync(f.path,"utf8")),[...docs.values()].map(d=>d.isDirty));
  }
} finally {
  if (path.dirname(fs.realpathSync(cwd))===base && path.basename(cwd).startsWith("cc-save-"))
    fs.rmSync(cwd,{recursive:true,force:true});
}
'@ | node --input-type=module
```

## C. 并行工具结果

基线探针把当时 CLI 网关发送的字段交给真实 WebSocket 适配器。Web store 和桌面事件处理函数消费同一组前四帧。WebSocket、桌面消息提示和日志使用替身，桌面端直接接收帧。追加的失败事件和最终回答只送给 Web。真实浏览器及原生 IPC 的重放结果见 J。

- 先开始读取 a、b，再依次返回 A、B。桌面步骤为 `a → completed/B`、`b → completed/A`。
- Web 最终为 `a → running/undefined`、`b → done/B`。额外一次 c 读取带有错误，记录为 `done/null`，没有保留错误字段。
- 桌面模块可能出现 `MODULE_TYPELESS_PACKAGE_JSON` 警告，本次按 ESM 解析并成功运行。

```powershell
Push-Location packages/web-panel
@'
import {createPinia,setActivePinia} from "pinia";
import {useWsStore} from "./src/stores/ws.js";
import {useChatStore} from "./src/stores/chat.js";
import {WebSocketInteractionAdapter} from "../cli/src/lib/interaction-adapter.js";
globalThis.window={};
let socket;
globalThis.WebSocket=class {
  static CONNECTING=0;
  static OPEN=1;
  constructor(){socket=this;this.readyState=1}
  send(){}
  close(){this.readyState=3;this.onclose()}
};
setActivePinia(createPinia());
const ws=useWsStore(),chat=useChatStore();
ws.connect();
socket.onopen();
ws.resumeSession=async()=>({});
await chat.switchSession("s");
await chat.sendMessage("s","inspect");
const requestId=chat.getMessages("s")[0].requestId;
import {registerHooks} from "node:module";
const mocks=new Map([["ant-design-vue","export const message={}"],
  ["@/utils/logger","export const createLogger=()=>({})"]]);
const hooks=registerHooks({resolve(name,ctx,next){
  return mocks.has(name)?{url:"data:text/javascript,"+encodeURIComponent(mocks.get(name)),shortCircuit:true}:next(name,ctx)
}});
const {useCodingAgentEvents}=await import("../../desktop-app-vue/src/renderer/pages/useCodingAgentEvents.js");
hooks.deregister();
const messages={value:[]},frames=[];
const {handleCodingAgentEvent}=useCodingAgentEvents({
  messages,agentMessageByRequestId:{value:{}},currentCodingAgentSessionId:{value:"s"},
  processedCodingAgentEventIds:new Set()
});
const adapter=new WebSocketInteractionAdapter({
  OPEN:1,readyState:1,send:data=>{frames.push(JSON.parse(data));socket.onmessage({data})}
},"s");
const send=(name,data)=>adapter.emit(name,{requestId,tool:"read_file",...data});
const start=path=>send("tool-executing",{args:{path}});
const end=(result,error)=>send("tool-result",{result,error});
start("a");start("b");
end("A");end("B");
for(const event of frames) await handleCodingAgentEvent(event);
console.log(messages.value[0].steps.map(s=>[s.params.path,s.status,s.result]));
start("c");end(null,"read failed");
adapter.emit("response-complete",{requestId,content:"finished"});
console.log(chat.getMessages("s").filter(r=>r.role==="tool")
  .map(r=>[r.input?.path,r.status,r.result,r.error]));
ws.disconnect();
'@ | node --input-type=module
Pop-Location
```

## D. MCP 服务恢复

真实 `runAgentHeadlessStream`、MCP 客户端和工具目录运行三轮。替换网络、退避等待和模型循环，用配置函数创建唯一服务。第一轮取完目录后模拟服务恢复。第二轮读取目录后，若仍只有三次初始化，手动连接作阳性对照。

各轮的初始化累计次数、可见执行器和业务调用数分别为 `3 [] 0`、`3 [] 0`、`4 [mcp__demo__lookup] 0`。进程返回 0，处理 3 轮。未检验真实服务的限流时长、凭证更新或跨设备连接。首次受限运行在会话配置目录 realpath 阶段遇到 EPERM，允许读取目录后原样重跑成功。

```powershell
@'
import {setupMcpFromConfig} from "./packages/cli/src/runtime/mcp-config.js";
import {_deps} from "./packages/cli/src/harness/mcp-client.js";
import {readMcpToolCatalog} from "./packages/cli/src/lib/mcp-tool-catalog-authority.js";
const config={url:"https://fixture.invalid/mcp",headers:{Authorization:"fixture"}};
const {fetch,sleep}=_deps;
let ready=false,attempts=0,calls=0;
_deps.sleep=async()=>{};
_deps.fetch=async(url,options)=>{
  if(!options.body) return new Response(null,{status:204});
  const {id,method}=JSON.parse(options.body);
  if(method==="tools/call") calls++;
  if(method==="initialize"){
    attempts++;
    if(!ready) return new Response("busy",{status:503});
  }
  if(id==null) return new Response(null,{status:202});
  const result=method==="initialize"?
    {protocolVersion:"2025-11-25",serverInfo:{name:"fixture",version:"1"},capabilities:{tools:{}}}:
    {tools:[{name:"lookup",inputSchema:{type:"object"}}]};
  return Response.json({jsonrpc:"2.0",id,result});
};
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import {runAgentHeadlessStream} from "./packages/cli/src/runtime/headless-stream.js";
const base=fs.realpathSync(os.tmpdir());
const root=fs.mkdtempSync(path.join(base,"cc-mcp-"));
const cwd=path.join(root,"workspace");
fs.mkdirSync(cwd);
process.env.CHAINLESSCHAIN_HOME=path.join(root,"state");
process.env.CHAINLESSCHAIN_SECURITY_ANCHOR_HOME=path.join(root,"anchors");
let mcp;
try {
  const opts={cwd,ephemeral:true,projectMemory:false,useRegisteredMcp:false};
  const result=await runAgentHeadlessStream(opts,{
    bootstrap:async()=>({db:null}),getApprovalGate:async()=>null,
    resolveAgentMcp:async()=>mcp=await setupMcpFromConfig({demo:config},
      {writeErr:s=>console.log(s.trim())}),
    writeOut:()=>{},writeErr:()=>{},
    input:(async function*(){
      for(const content of ["one","two","three"])
        yield JSON.stringify({type:"user",content})+"\n";
    })(),
    agentLoop:async function*(_,options){
      const view=readMcpToolCatalog(options.mcpToolCatalog);
      console.log(attempts,Object.keys(view.externalToolExecutors),calls);
      if(ready&&attempts===3) await mcp.mcpClient.connect("demo",config);
      ready=true;
      yield {type:"response-complete",content:"done"};
      yield {type:"run-ended",reason:"complete"};
    }
  });
  console.log(result.exitCode,result.turns);
} finally {
  await mcp?.mcpClient.disconnectAll();
  Object.assign(_deps,{fetch,sleep});
  if (path.dirname(fs.realpathSync(root))===base && path.basename(root).startsWith("cc-mcp-"))
    fs.rmSync(root,{recursive:true,force:true});
}
'@ | node --input-type=module
```

## E. 搜索结果与分页

不启用正则时查找两个连续的短横线。每行前三组数组依次来自整串非重叠匹配、每页 20 条、每页 1 条拼接。前缀长 65534 和 65536 时全部一致，65535 时分别为 `[65535]`、`[65535,65536]`、`[65535]`。

编码对照使用同一份 ASCII 字符组成的文本。UTF-8 和带 BOM 的 UTF-16LE 均命中。无 BOM 的 UTF-16LE 在目录中返回 `No matches found` 和 `hasMore:false`，单文件自动解码返回 `CC_TEXT_FILE_ENCODING`，显式指定编码命中 1 次。

```powershell
@'
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {searchTextFile,searchDirectoryContents} from "./packages/cli/src/lib/text-file-search.js";
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"cc-scan-"));
const file=path.join(dir,"sample.txt");
try {
  for(const n of [65534,65535,65536]){
    const body="a".repeat(n)+"---"+"b".repeat(5000);
    fs.writeFileSync(file,body);
    const scan=async maxMatches=>{
      let offset=0;
      const hits=[];
      for(let i=0;i<5;i++){
        const r=await searchTextFile(file,{pattern:"--",maxMatches,offset,contextChars:0});
        if(r.error) throw new Error(r.error);
        hits.push(...r.matches.map(h=>h.offset));
        if(!r.hasMore) return hits;
        if(!(r.nextOffset>offset)) throw new Error("cursor stalled");
        offset=r.nextOffset;
      }
      throw new Error("too many pages");
    };
    console.log(n,[...body.matchAll(/--/g)].map(m=>m.index),await scan(20),await scan(1));
  }
  for(const [encoding,bom] of [["utf8",false],["utf16le",true],["utf16le",false]]){
    fs.writeFileSync(file,(bom?"\uFEFF":"")+"const needle = true;\n",encoding);
    const opts={pattern:"needle"};
    const dirHit=await searchDirectoryContents([dir],opts);
    const auto=await searchTextFile(file,opts);
    const forced=await searchTextFile(file,{...opts,encoding});
    console.log(encoding,bom,dirHit.matches?.length??dirHit,auto.code??auto.matches.length,forced.matches.length);
  }
} finally {
  fs.unlinkSync(file);
  fs.rmdirSync(dir);
}
'@ | node --input-type=module
```

## F. 压缩后的续读位置

旧文件各 126 行，读取前 100 行，随后读完一个短文件。`null` 表示该页没有下一页。使用真实分页器、压缩器和内存上下文，文件版本是测试值。下表的预算只用于迫使本地函数进入指定分支。

| 测试预算 | 旧文件数 | 触发压缩 | 回执      | 压缩前后可提取的下一行              |
| -------: | -------: | -------- | --------- | ----------------------------------- |
|     2048 |        1 | 是       | committed | [101, null] → [null]                |
|     4096 |        1 | 是       | committed | [101, null] → [null]                |
|     4096 |        2 | 是       | degraded  | [101, 101, null] → [101, 101, null] |
|     8192 |        1 | 否       | unchanged | [101, null] → [101, null]           |

基线探针设置 `persist:false`，只观察返回消息。另行尝试的工具调用在 PreToolUse 被拦截，持久会话启动在 Windows 报 `owner-only native ACL verification failed`。这两次基线尝试不足以判断重启后的进度。修复后 CLI 流式会话、VS Code 扩展宿主和 JetBrains Java 桥的第 101 行续读及文件变化重放见[实施记录](../../implementation/cli-ide-codex-claude-progress-2026-12-20.md)。

```powershell
@'
import {compactLiveMessagesCanonical} from "./packages/cli/src/lib/context-memory-kernel/live-compaction.js";
import {PromptCompressor} from "./packages/cli/src/harness/prompt-compressor.js";
import {buildReadFilePage,collectFileReadProgress} from "./packages/cli/src/lib/read-file-page.js";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"cc-compact-"));
const task={role:"user",content:"Continue reading source files."};
function pair(id,body){
  const args={path:id+".js",raw:true,encoding:"utf8",limit:100};
  const page=buildReadFilePage(body,args,{filePath:args.path,fileVersion:"a.b.c.d",maxChars:24000});
  return [{role:"assistant",content:"",tool_calls:[{id,type:"function",
    function:{name:"read_file",arguments:JSON.stringify(args)}}]},
    {role:"tool",tool_call_id:id,content:JSON.stringify(page)}];
}
const offsets=ms=>collectFileReadProgress(ms).map(p=>p.nextRead?.offset??null);
try {
  for(const [maxTokens,n] of [[2048,1],[4096,1],[4096,2],[8192,1]]){
    const messages=[task,...Array.from({length:n},(_,i)=>
      pair("old"+i,("x".repeat(180)+"\n").repeat(126))).flat(),...pair("new","ok")];
    const compressor=new PromptCompressor({maxTokens});
    const r=await compactLiveMessagesCanonical(messages,{
      compressor,env:{CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE:"canonical_default"},
      memoryFilePath:path.join(tmp,"memory.json"),persist:false,
      requiredUserBindings:[{original:task,message:{...task}}]});
    console.log(maxTokens,n,compressor.shouldAutoCompact(messages),
      r.receipt.status,offsets(messages),offsets(r.messages));
  }
} finally {
  fs.rmdirSync(tmp);
}
'@ | node --input-type=module
```

## G. 历史回执复算

比对包清单原始字节或还原 LF 后的摘要、题面摘要、每轮样本唯一性、上下轮集合、可计分数量与外部中断。输出 `0.166.191 / 0.37.227 / 0.4.241`，题版 21，`formalSample=false`。从原始判定独立计数，首轮 28/45、一修 9/17、二修 5/8，累计 42/45。剩余 `verify-09`、`verify-28`、`first-run-linux-cli`。原实现失败 14、加载失败 1、行为更改漏检 2。常规 24/36、首装 4/9、配对常规 4/9。只统计独立回执，未把 engineeringReplay 合入。

```powershell
@'
import fs from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const root="docs/research/cli/";
const v=JSON.parse(fs.readFileSync(root+"evidence/release192-public/verify01-verdicts.json"));
const file=fs.readFileSync(root+"verify01-package-sets/2026-12-18-lk-candidate191-errata21-v8.json");
const rawHash=b=>"sha256:"+createHash("sha256").update(b).digest("hex");
const set=JSON.parse(file);
const normalized=Buffer.from(file.toString().replace(/\r\n/g,"\n"));
assert([rawHash(file),rawHash(normalized)].includes(v.packageSetDigest));
assert.equal(v.specsDigest,set.cohort.taskReviewDigest);
console.log(set.versions,set.cohort.taskErrata,v.formalSample);
let pending,passed=0;
const wins=rows=>rows.filter(x=>x.outcome==="passed").length;
for(const key of ["firstPass","firstCorrection","secondCorrection"]){
  const {scoring:s,verdicts:rows}=v[key];
  const ids=new Set(rows.map(x=>x.sampleId));
  assert.equal(ids.size,rows.length);
  if(pending) assert.deepEqual(ids,pending);
  pending=new Set(rows.filter(x=>x.outcome==="failed").map(x=>x.sampleId));
  assert.equal(s.scored,wins(rows)+pending.size);
  assert.equal(s.scored,rows.length);
  assert.equal(s.external+s.pending,0);
  passed+=wins(rows);
  console.log(key,wins(rows),s.scored,passed);
}
console.log([...pending]);
const first=v.firstPass.verdicts;
console.log(Object.fromEntries(Object.entries(Object.groupBy(first.filter(x=>x.outcome==="failed"),
  x=>x.diagnosticCode)).map(([k,rows])=>[k,rows.length])));
const fresh=first.filter(x=>x.sampleId.startsWith("first-run-"));
const ordinary=first.filter(x=>!fresh.includes(x));
const pairs=fresh.map(x=>ordinary.find(o=>o.sampleId===x.taskId));
assert.equal(new Set(pairs).size,9);
console.log(wins(ordinary),wins(fresh),wins(pairs),pairs.filter((x,i)=>x.outcome!==fresh[i].outcome).map(x=>x.sampleId));
'@ | node --input-type=module
```

## H. 模型配置

使用纯函数，默认官方地址与 `fixture.invalid` 对照。输出依次为模型、入口、上下文窗口、来源、标称最大输出、运行时验证状态。

- 官方配置中 Fable 5.2 返回 `200000/provider-default/null`，Opus 和 Sonnet 5.5 均为 `1000000/official-model-docs/null`，Haiku 5.5 为 `1000000/official-model-docs/128000`，GPT-6.3 Astra 为 `1050000/official-model-docs/128000`。
- 自定义端点均使用供应商默认值，Anthropic 为 200000、OpenAI 为 128000。所有行均为 `runtimeVerified=false`。Opus 4.1 旧快照仍为 `deprecated`。

```powershell
@'
import {resolveModelCapabilityProfile as profile} from "./packages/cli/src/lib/model-capabilities.js";
import {checkModelDeprecation} from "./packages/cli/src/lib/model-deprecation.js";
for(const model of ["claude-fable-5-2","claude-opus-5-5","claude-sonnet-5-5","claude-haiku-5-5","gpt-6.3-astra"]){
  for(const baseUrl of [undefined,"https://fixture.invalid/v1"]){
    const p=profile({provider:model.startsWith("claude")?"anthropic":"openai",model,baseUrl});
    console.log(model,baseUrl?"custom":"official",p.contextWindowTokens,
      p.windowSource,p.advertisedMaxOutputTokens,p.runtimeVerified);
  }
}
console.log(checkModelDeprecation("claude-opus-4-1-20250805"));
'@ | node --input-type=module
```

## I. 定向回归

下列四组分别通过 140、124、47、14 项，按最终完成运行合计 **325 项通过**，无跳过。A 至 H 的探针不计入总数。第一组在沙箱内有两项 MCP 测试因用户目录 realpath 返回 EPERM 中断，在沙箱外原样复跑通过。第三组首次启动两个工作线程超时，未执行用例，在沙箱外限制为单工作线程后通过。均保留首次环境错误，复跑不重复计数。

```powershell
npm --prefix packages/cli run test -- __tests__/unit/review-command.test.js __tests__/unit/review-multi-finder.test.js __tests__/unit/vscode-ext-multi-diff-facade.test.js __tests__/unit/text-file-search.test.js __tests__/unit/mcp-client-discovery-retry.test.js __tests__/unit/mcp-host-catalog-wiring.test.js __tests__/unit/mcp-tool-catalog-authority.test.js --pool=threads

npm --prefix packages/cli run test -- __tests__/unit/model-capabilities.test.js src/lib/__tests__/model-deprecation.test.js __tests__/unit/prompt-compressor-structured-handoff.test.js __tests__/unit/prompt-compressor-toolpairs.test.js __tests__/unit/agent-core-search-directory.test.js --pool=threads

npm --prefix packages/web-panel run test -- __tests__/unit/chat-store.test.js __tests__/unit/chat-delivery.test.js --pool=threads --maxWorkers=1

node --test --experimental-test-isolation=none --test-name-pattern="^(new draft preflight|a preflight pass|behavior preflight|public candidate|Vitest|execution diagnostics|public diffs|public Vitest|scalar assertion|a long expected|all 19|strict parser|operator diagnostics)" packages/cli/test-node/verify01-cli-ide-improvements.node-test.mjs packages/cli/test-node/verify01-failure-diagnostics.node-test.mjs
```

## J. 本轮工程重放

修复提交为[候选 A `7c7ede68db2a5985dbb82d2c7a1a81b56119d407`](https://github.com/longfa/chainlesschain/commit/7c7ede68db2a5985dbb82d2c7a1a81b56119d407)，版本组合为 CLI `0.166.194`、VS Code 扩展 `0.37.230`、JetBrains 插件 `0.4.244`。以下按入口区分开发期重放和候选检查。[实施记录](../../implementation/cli-ide-codex-claude-progress-2026-12-20.md#4-如何复核)提供环境要求和完整命令。

### A、B 审阅和保存

| 入口                                                                                                                                                         | 输入及检查点                                                     | 结果                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VS Code 模拟保存                                                                                                                                             | 原样重放 B 的三组布尔值                                          | 依次为 `accepted 2/2`、`partial 1/2`、`rejected 0/2`。磁盘与脏状态和 B 一致，保存失败的缓冲区仍可找回。                                                   |
| VS Code 1.145.2 [扩展宿主](../../../../../packages/vscode-extension/test/extension-host/driver/multi-diff-save.cjs)                                          | 隔离配置、临时项目，自动选择接受全部，真实编辑、保存、关闭与重开 | 两份文件内容分别为 `new-a`、`new-b`，均无未保存改动。候选扩展单元测试另计 374/374。                                                                       |
| IntelliJ IDEA Community 2024.2 [工作台](../../../../../packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/ReviewNativeJourneyTest.java) | `#IC-242.20224.300`，JBR 21.0.3，模拟 CLI 和真实保存否决器       | 3/3。单文件返回 `rejected`，原文仍在磁盘。批量选中 2 份，写入 1 份，返回 `partial`。含中文和空格的路径及 `--fix` 原样作为范围数据，普通聊天提示要求只读。 |

### C 工具事件

CLI 网关、[Web 浏览器](../../../../../packages/web-panel/scripts/test-chat-tool-events.mjs)和[Electron 原生 IPC](../../../../../desktop-app-vue/tests/ipc/coding-agent-tool-events/run.mjs)复用[并行事件](../../../../../packages/web-panel/__tests__/fixtures/parallel-tool-events.mjs)。[配对函数](../../../../../packages/web-panel/src/shared/tool-event-pairing.mjs)在 Web 的 `src/` 下，[隔离构建](../../../../../packages/cli/scripts/build-web-panel.mjs)原有的源码复制和哈希计算已覆盖这个目录。

**Web 候选构建。** 在候选 A 的 Git 快照运行 `node packages/cli/scripts/build-web-panel.mjs --force`，再从 `packages/web-panel` 运行 `node scripts/test-chat-tool-events.mjs <CLI 面板产物目录>`。除 CLI 的 `.build-hash`，两份输出中的 257 个文件逐字节相同。此次产物的配对逻辑位于 `chat-CbPzjMUQ.js`。两份已跟踪的 `index.html` 生成时都会更新入口、vendor 和 icons 文件名，快照构建未修改主工作树。Web 全量测试另计 137 个文件、2,678/2,678。

| 本机入口                                             | 有标识的调用                                                                                                                                                                                                         | 缺少调用 ID、断线和恢复                                                                                                                |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Chromium 149.0.7827.55、本机 WebSocket 与 CLI 适配器 | 4 个会话共 4 次提交。正序、逆序均为 7 行。展开卡片核对 a、b、c 的参数和 A、B、`read failed`，同时核对 `false` 与 `0`。页面和 Vue 错误均为 0。                                                                        | 4 行歧义记录待确认，单个可配对的搜索返回 `single`。断线显示中断，重连后只有一行 `done/resumed`，没有重发请求。                         |
| Windows x64、Electron 39.8.10、临时配置和隐藏窗口    | 真实 `CodingAgentSessionService`、`webContents.send`、沙箱 preload、Pinia、`useCodingAgentEvents` 和 `StepDisplay`。96 帧全部到达，覆盖同帧与新帧 ID 重放。正序和逆序均为 7 行，错误、拒绝、取消及合法的零值均可见。 | 4 行歧义记录待确认。a 先显示 `interrupted`，恢复后同一行变为 `completed/A`。事件由本地 `EventEmitter` 注入，未连接实际模型或外部 CLI。 |

Electron 整包请求超时后，使用[官方 Windows x64 发布资产](https://github.com/electron/electron/releases/download/v39.8.10/electron-v39.8.10-win32-x64.zip)分段续传。合并后大小 136,641,055 字节，SHA-256 为 `4478410a35a8399b7745085096695a37877f176755182a71e27eddc245cd98d5`，与 npm 包和发布资产记录一致。运行 `node desktop-app-vue/tests/ipc/coding-agent-tool-events/run.mjs`，本次额外传入已核验的临时 `electron.exe` 绝对路径。脚本退出后清理测试配置。

### G 本机预检

Windows Docker Desktop 28.4.0 运行[隔离探针](../../../../../packages/cli/scripts/verify01-local-preflight-smoke.mjs)。首次人为缩短至 120 秒，冷启动超时。确认清理后，使用默认 10 分钟时限重放。

```powershell
node packages/cli/scripts/verify01-local-preflight-smoke.mjs sha256:0e910f435308c36ea60b4cfd7b80208044d77a074d16b768a81901ce938a62dc
```

耗时 73,469 毫秒。容器 UID/GID 均为 1000，网络仅有回环接口，`NoNewPrivs=1`，有效能力为空。`/`、`/workspace`、`/review` 只读，`/tmp` 可写。探针状态为 `passed`。没有候选稿，`deliveryStatus` 仍为 `unchecked`。macOS Docker Desktop 已适配，验证限于模拟。独立判定仍在 Linux 执行。预检、交付修正与评测配置的 10 个 Node 测试文件共 130/130，邮箱测试另计 3/3。
