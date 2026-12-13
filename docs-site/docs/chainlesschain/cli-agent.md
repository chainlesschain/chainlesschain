# 代理模式 (agent)

> CLI **0.166.186** 配对 Open VSX **0.37.222** 和 JetBrains **0.4.236**。 [安装、任务恢复与商店状态](./cli-ide-update-2026-12-13-186)

## 全屏终端

运行 `cc agent` 打开全屏终端，显示 Ready 后即可输入。任务期间可编辑输入、排队发送消息，并用 `/model` 切换下一轮模型。输入 `/` 浏览命令，用 `/status` 查看状态，或用 `/interrupt` 中断当前轮次。新交互会话默认自动批准常规工具调用。用 `/permissions strict` 恢复逐项确认。 [终端操作与恢复](./cli-ide-update-2026-12-12-185#使用示例)

<!-- docs-code-git-sync-2026-10-30 -->

2026-11-03 按 `main@d62866538c` 核对：公开 CLI **0.166.140** 修复损坏工具参数拒绝后的续接及可信图片/推理摘要误判；Open VSX **0.37.176** 已公开，JetBrains **0.4.193** 已上传但公开可用性未核验，当前已核验商店版 **0.4.192** 仍推荐 CLI **0.166.139**。客户端 **v5.0.3.144** 独立公开。后续读取恢复提示与 Web Panel bundle 修复不在 CLI .140 的不可变发行源中。火山 .140 全量 36+9 最终成绩尚未核验；历史 .138 **2/4**、原冻结项目 **41/45** 和跨版本修复项目的 Sol **45/45** 分别保留。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 不变。 升级见[当前指南](./cli-ide-update-2026-11-03-140)。

安装与诊断见[当前升级指南](./cli-ide-update-2026-11-02-138)。本版增加实际源码交付确认、原始任务保留和已验证 JavaScript 源码投影。交付复查和实验性路由仍默认关闭；输出截断、过滤或不完整响应不会执行相关工具或误报完成。下方带版本的说明保留其历史范围。

## 0.166.131：显式独立 Goal 验证

需要由预先定义的检查程序判定交付物时，显式传入 `verify:`：

```bash
# 在候选工作区执行；先在相邻 acceptance 目录准备可信 manifest 和 checker
cc agent -p "按任务要求生成 result.json" --goal-condition "verify:../acceptance/goal.json" --max-outer-turns 3
```

`goal.json` 示例：

```json
{
  "schema": "chainlesschain.goal-verification/v1",
  "artifacts": ["result.json"],
  "checks": [
    {
      "id": "answer",
      "executable": "node",
      "args": ["../acceptance/check.cjs"],
      "checkerFiles": ["check.cjs"],
      "requirements": ["answer-is-five"],
      "timeoutMs": 5000
    }
  ]
}
```

`check.cjs` 必须执行实际断言，并在成功后输出本次调用绑定的完整回执。例如：

```javascript
const assert = require("node:assert/strict");
const fs = require("node:fs");
assert.equal(JSON.parse(fs.readFileSync("result.json", "utf8")).answer, 5);
console.log(
  "CC_GOAL_CHECK_RESULT " +
    JSON.stringify({
      schema: "chainlesschain.goal-check-result/v1",
      checkId: process.env.CC_GOAL_CHECK_ID,
      invocationId: process.env.CC_GOAL_CHECK_INVOCATION,
      requirements: [{ id: "answer-is-five", passed: true }],
    }),
);
```

manifest 与 checker 由操作者在任务开始前准备，宿主在首次作者模型调用前冻结其字节和文件身份。`checkerFiles` 相对 manifest 解析，命令参数相对候选工作区解析；所有检查代码、夹具与配置依赖都应列入 `checkerFiles`。命令使用独立 argv，不经 shell。所有检查和 requirement 都须通过；仅 exit 0、旧回执、缺失交付物或验证期间源码改变均不能完成 Goal。

检查沿用剩余时间和取消信号，输出有上限；清理状态不明或检查定义改变会停止自动重试。可信 checker 仍须自行保证断言有效、依赖完整并等待子进程退出：此功能不把任意检查代码变成沙箱，也不证明验证结束后的文件永不变化。[完整限制与持久恢复说明](https://github.com/longfa/chainlesschain/blob/main/docs/cli/managed-agents.md#published-cli-0166131-independent-goal-acceptance)。

默认的自然语言 / `model:` Goal 仍使用模型判断；`--review-changes` 仍是默认关闭的交付复查。两者不会自动获得 `verify:` 的独立检查。原生评测 driver 当前只有六个文件工具且没有 `--goal-condition` 参数，升级 `.131` 不会自动给 native generation 添加此验证流程或执行权限。

## 0.166.131：压缩、临时工作区与模型选择

压缩以实际目标工作区读取规则、`cc.md` 及其导入文件；在 `PreCompact` 后、摘要成功或回退后刷新宿主基础规则，摘要等待期间的修改或删除会在后续请求前重新读取。刷新失败时停止下一次模型请求。历史消息及来源绑定仍保留；这不代表清空结构化 Memory，也不证明语义摘要质量。

临时 worktree 内，前台调用会等待已归属任务结束后再释放 checkout；仅发送取消信号不算进程已经退出。不能归属其生命周期的后台 shell、后台子任务、延迟调度和隔离 Skill 子任务会在启动前被拒绝，提示 `CC_EPHEMERAL_WORKTREE_CONSUMER_UNOWNED`。需要持久后台工作的场景应使用持久工作区。

精确模型 ID `gpt-6.1-terra` 已加入官方 Responses 合同及用量估算处理；可在配置允许的 OpenAI provider 下显式选择 `--model gpt-6.1-terra`。升级不会迁移已有默认模型。目标账号权限、真实调用与账单仍需分别验证，自定义网关和未知后缀不继承精确合同；缓存写入费用依赖返回的 TTL 用量证据，未知费用不能当作免费。见[本次运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-10-29-131.html)。

## 0.166.128：交付复查与 Goal 完成条件

`--review-changes` 仅支持 headless 提示词与 stream-json 输入，默认关闭。成功写入或编辑文件内容后，Agent 在同一工具范围、剩余轮次与费用预算内获得至多一次复查机会；失败、拒绝或延迟的写入不会触发。一次复查机会可能包含多次读取、修复和模型请求，不等于固定增加一次请求。

`cc agent -p "实现当前模块并核对交付要求" --review-changes`

开启后保留工具进度事件，抑制临时文本和 thinking delta，仅发布被接受的最终文本。用量不完整、预算耗尽、取消或来源校验失败时继续执行原有终止约束。该选项不授予额外权限，也不代表独立验收通过。

`--goal-condition` 与 `cc goal` 的跨会话目标管理是不同入口：前者在当前 headless 会话中检查完成条件，后者管理长期目标及 OKR。自然语言 `model:` 条件使用本轮已完成、成功且未被后续潜在变更淘汰的工具证据，判定须引用有效证据 ID；最终答复本身不构成测试通过证明。确定性条件保持原语义。

持久化会话保存 Goal 检查点失败会返回 `CC_GOAL_CHECKPOINT_FAILED`。恢复中断的 `running` 检查点前，先核对实际副作用和已发生用量，再按原条件使用 `--resume` / `--continue` 与 `--goal-recovery-reviewed`。该标志不修复损坏状态，也不证明此前操作已回滚。

[输入、图片预算与会话恢复](./agent-input-and-recovery) · [当前升级步骤](./agent-platform-release)

> Headless 命令 — 不依赖桌面 GUI，直接使用核心包运行。适用于服务器、CI/CD、容器化等无桌面环境。

## 核心特性

- 🤖 **Claude Code 风格**: 代理式 AI 会话，自主完成任务
- 🔧 **受治理的工具集**: 读写/编辑文件、执行命令（含后台）、搜索代码库与会话、代码执行、联网搜索/抓取、Jupyter 编辑、子代理、技能调用、LSP 代码智能、通知/定时意图、交付物发布、浏览器状态观察等
- 🎯 **分层技能发现**: 集成全部内置技能
- 📋 **Plan Mode**: AI 制定计划，用户审批后执行
- 💾 **会话持久化**: 自动保存，支持 `--session` 断点恢复
- 🧠 **Context Engineering**: 6 维上下文注入（Instinct / Memory / BM25 Notes / Task / Permanent Memory / Compaction Summary）
- 🗜️ **智能压缩**: 基于重要性评分的对话压缩（替代硬编码截断）
- 🔗 **Hook 管道**: PreToolUse/PostToolUse/ToolError 钩子集成
- 🤖 **自主模式**: /auto 命令提交目标，AI 自动分解执行
- ⚠️ **DAG 执行 + 风险评估**: /plan execute 按依赖拓扑排序执行，/plan risk 显示风险评分
- 🎯 **SlotFiller 意图检测**: 自动检测用户消息中的缺失参数，交互式补全后再调用 LLM
- 🎭 **Persona 系统**: 项目级 AI 角色配置，自动替换默认编码助手，支持工具权限控制
- 🎨 **输出风格**: 命名人格叠加系统提示（`--output-style`），保留编码能力改行为/语气，详见 [输出风格](./output-styles)

## 系统架构

```
agent 命令 → agent.js (Commander) → agent-repl.js
                                         │
     ┌──────────┬──────────┬─────────────┼──────────────┬─────────────┬──────────┐
     ▼          ▼          ▼             ▼              ▼             ▼          ▼
  工具系统   Plan Mode  Hook管道   Context Engine    会话管理    Autonomous  Bootstrap
 (按运行模式) (plan-mode) (hook-     (cli-context-    (session-    Agent     (bootstrap.js)
                        manager)    engineering.js)  manager)   (ReAct)        │
     │          │          │             │              │          │      7-stage init
     ▼          ▼          ▼             ▼              ▼          ▼        (DB/Config)
 read/write  只读→计划→  PreToolUse   6维注入:        自动保存   /auto
 edit/shell  审批→执行   PostToolUse  Instinct        到SQLite   目标分解
 search/code DAG执行     ToolError    Memory          断点恢复   ReAct循环
 skill/list  风险评估                 BM25 Notes               自动纠错
                                      Task重述
                                      Permanent Memory
                                      Compaction Summary
                          Multi-Provider (10 LLM)
                          Task Model Selector
```

## 概述

启动 Claude Code 风格的代理式 AI 会话。AI 可在已授予的工具范围内读写文件、执行命令、搜索代码库、运行代码脚本和调用已加载技能；实际工具与技能清单随运行模式和配置变化。
模型入口按 provider 与协议配置调用模型，支持自主模式（/auto）。显式参数、共享配置和会话覆盖应分别核对；推荐目录不代表账户可用性或任务质量已验证。
通过 6 维 Context Engineering 自动注入用户偏好（Instinct）、相关记忆（Hierarchical Memory）、相关笔记（BM25 搜索）、任务目标提醒、跨会话持久记忆（Permanent Memory）和压缩摘要（Compaction Summary），使 AI 保持上下文聚焦。

**Persona 支持**: 当项目配置了 Persona（通过 `init --template medical-triage` 或 `persona set`），Agent 自动使用自定义角色替代默认编码助手，并按 `toolsDisabled` 过滤可用工具。详见 [Persona 命令](./cli-persona)。

## 命令参考

```bash
chainlesschain agent                    # 默认读 ~/.chainlesschain/config.json 的 llm 配置；无配置时 Ollama qwen2.5:7b
chainlesschain a --model llama3         # 短别名
chainlesschain agent --provider openai --api-key sk-...
chainlesschain agent --session <id>     # 恢复历史会话
```

> `agent` 命令的短别名为 `a`，两者完全等价。
>
> **配置默认（v0.162.43+）**：不带 `--provider/--model` 的裸 `cc agent` 会读取 `config.json` 的 `llm` 段作为默认（provider/model/apiKey/baseUrl），与 `cc chat`/桌面端一致；显式 flag 仍然优先。

### 命令选项

| 选项                    | 说明                                                                                                                 | 默认值                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `--model <model>`       | LLM 模型名称                                                                                                         | `qwen2.5:7b`             |
| `--provider <provider>` | LLM 提供商（ollama/anthropic/openai/deepseek/dashscope/mistral/gemini/volcengine）                                   | `ollama`                 |
| `--base-url <url>`      | API 基础 URL                                                                                                         | `http://localhost:11434` |
| `--api-key <key>`       | API 密钥                                                                                                             | —                        |
| `--session <id>`        | 恢复历史会话                                                                                                         | —                        |
| `--add-dir <dir>`       | 额外工作根（可重复）                                                                                                 | —                        |
| `--mcp-config <file>`   | 临时挂载 MCP server，工具 → `mcp__<server>__<tool>`                                                                  | —                        |
| `--no-mcp`              | 不自动连 `cc mcp add --auto-connect` 的服务                                                                          | （默认连）               |
| `--settings <file>`     | 一次性 `.claude/settings.json`：权限规则 + `model`/`env` 覆盖                                                        | —                        |
| `--output-style <name>` | 套用命名人格（内置 `explanatory`/`learning` 或 `.claude/output-styles/<name>.md`），详见 [输出风格](./output-styles) | —                        |

## Headless 模式 (`agent -p`) 与 Claude Code 平价旗标

`cc agent -p` 是**单轮非交互**执行（`claude -p` 对标），进 CI / 管道 / 脚本；prompt 来自
`-p` 值 / 位置参数 / stdin。完整旗标 + 输出格式 + 权限档表见
[CLI_COMMANDS_REFERENCE → managed-agents](https://github.com/longfa/chainlesschain/blob/main/docs/cli/managed-agents.md)。

```bash
chainlesschain agent -p "fix the bug in x.js"                     # 单轮执行后退出
chainlesschain agent -p "..." --output-format json|stream-json    # 机器可读 / 逐事件 NDJSON
chainlesschain agent -p "..." --max-turns 5                       # 限制循环迭代上限
chainlesschain agent -p "..." --allowed-tools / --disallowed-tools "read_file,git"
chainlesschain agent -p "..." --permission-mode bypassPermissions # default|plan|acceptEdits|bypassPermissions
chainlesschain agent -p "..." --resume <id> | --continue          # 会话恢复 + 自动压缩
chainlesschain agent -p "..." --resume <id> --fork-session        # 恢复时分叉到新会话 id，原会话不动（claude --fork-session 平价）
chainlesschain agent -p "..." --output-format stream-json --include-partial-messages  # 逐 token 增量
chainlesschain agent -p "..." --input-format stream-json          # 持续从 stdin 喂多轮 NDJSON 用户事件
chainlesschain agent -p "..." --mcp-config ./mcp.json             # 临时 MCP（{"mcpServers":{...}}）
chainlesschain agent -p "..." --mcp-config m.json --permission-prompt-tool mcp__auth__approve  # 审批交 MCP 工具
chainlesschain agent -p "..." --settings ./run.json               # 一次性 model/env + 权限覆盖
chainlesschain agent -p "..." --think | --ultrathink              # Anthropic 扩展思考（其它 provider 自动忽略）
chainlesschain agent -p "..." --think --thinking-budget 8000      # legacy Claude 的思考 token 预算
chainlesschain agent --image shot.png -p "图里是什么?"             # 多模态图像输入（可重复 --image）
chainlesschain agent -p "..." --json-schema schema.json           # 结构化输出：最终回答必须通过 JSON Schema 校验
chainlesschain agent -p --input-format stream-json --interactive-approvals  # 危险操作改结构化审批往返（见下）
chainlesschain agent -p "..." --safe-mode                         # 裸跑：禁项目记忆/settings hooks/记忆召回/IDE 上下文/状态行（权限规则仍生效）
chainlesschain agent -p "..." --bare                              # --safe-mode 之上再禁 skills/插件/MCP·IDE 自动连接——脚本化调用的最小最快面（显式 --mcp-config 仍加载）
chainlesschain agent --disable-slash-commands                     # 交互 REPL：'/' 开头输入原样给模型不当斜杠命令（/exit /quit 仍可用）
chainlesschain agent --ax-screen-reader                           # 读屏友好输出：无 ANSI 颜色、无原地状态行重绘（也可 CC_SCREEN_READER=1）
```

**交互式审批**（`--interactive-approvals`，v0.162.45+，仅 stream-json 双工模式）：confirm 级决策（危险 shell + settings/hook `ask`）从 headless 一律拒绝（fail-closed）变为**结构化往返** —— emit `approval_request`（id/tool/command/risk/rule/reason），阻塞该工具等 stdin 的 `{type:"approval",id,approve}`（裁决走中断同款并发泵，mid-turn 即时生效）；超时（`CC_APPROVAL_TIMEOUT_MS` 默认 120s）与 stdin 关闭一律 fail-closed 并 emit `approval_resolved`。不加 flag 的 CI/管道行为字节不变。VS Code Chat 面板基于此渲染内联 Approve/Deny 审批卡。

**逐回合 LLM 覆盖**（`--input-format stream-json`，v0.162.96+）：stream-json 的用户事件可携带可选 `llm` 字段，**只对这一回合**切换模型而无需重启会话：

```json
{
  "type": "user",
  "text": "...",
  "llm": {
    "provider": "ollama",
    "model": "qwen2:7b",
    "baseUrl": "...",
    "apiKey": "..."
  }
}
```

只覆盖给出的字段（`provider` / `model` 至少给一个，空白忽略），其余沿用会话默认——例如把某一回合从云端模型路由到你自己 PC 上的 Ollama 以提升隐私。图像回合的视觉模型切换优先级更高（图片必须用视觉模型）。IDE 聊天面板与 PDH 个人助手据此做逐回合模型路由。

**结构化输出**（`--json-schema <file>`）：最终回答必须是通过该 JSON Schema（子集:
type/properties/required/items/enum/const/additionalProperties）校验的 JSON——回复自动提取
（裸 / 围栏 / 嵌入三形态），校验失败带错误清单纠错重跑（共 3 次），stdout 只打印校验通过的
JSON，耗尽返回退出码 1。与 `--output-format stream-json` 互斥。脚本消费 agent 输出不再 parse 自由文本。

**会话写入失败**。自动化调用应检查进程退出码。会话落盘失败时，JSON 或 NDJSON 结果可包含 `subtype: "error_persistence"` 和 `is_error: true`。其中 `persistence.phase` 标识失败阶段，`persistence.fs_code` 记录文件系统错误。检查会话目录的可写性和剩余空间后，再根据持久化结果决定如何恢复。若 stdout 本身写入失败，应读取 stderr 和退出码。

**逐 token 增量**（`--include-partial-messages`，仅 `--output-format stream-json`）额外 emit
`stream_event`/`content_block_delta`；真增量覆盖 ollama + anthropic + OpenAI 兼容
（openai/deepseek/dashscope/mistral/gemini/volcengine），含流式 tool-call 重组。

**扩展思考**（`--think` / `--ultrathink` / `--thinking-budget`）：Anthropic extended thinking 的
opt-in 开关。`--think` 默认强度、`--think hard|ultra` 指定强度、`--ultrathink` = `--think ultra`。
自适应思考模型（Opus 4.6/4.7/4.8、Sonnet 4.6）走 `output_config.effort`;legacy 模型（Sonnet 4.5、
Opus 4.0–4.5）走 `enabled + budget_tokens`,由 `--thinking-budget` 设预算（自适应模型忽略它）。

**多模态 / 图像输入**（`--image <path>`,可重复,仅 headless）：附图给视觉模型。支持
png/jpg/jpeg/gif/webp（坏扩展名立刻报错）。内部统一成 OpenAI 形状的 `image_url`,再按 provider 转换——
OpenAI 兼容（volcengine/doubao 等）原样透传、ollama 转 `{content, images:[base64]}`、anthropic 转
`image` content block;纯文本运行请求形状不变。

**OpenTelemetry 遥测**（`--otlp <file>`，Phase 7）：把本次 agent 运行的真实 span 以 OTLP/JSON 落盘，供真 collector 摄入——**零新增依赖**（不引 `@opentelemetry/*`）。覆盖：每次模型调用 `agent.model` span（provider/model + input/output/**cache-read/cache-write** token + has_tool_calls）、每次工具调用 `agent.tool` span（tool.name + is_error）、provider fallback 记 `agent.model.fallback` counter（按 reason）。无 `--otlp` 时零成本（`_withSpan` 短路），写文件 best-effort 不改退出码。

```bash
chainlesschain agent -p "重构 auth 模块" --otlp run-spans.json
# → run-spans.json：resourceSpans（typed attr string/double/bool），可喂给 Jaeger/Tempo/collector
```

**失败自动重驱动**（`--auto-rewake` / `--max-rewakes <n>`，Phase 6）：当一个 `asyncRewake:true` 的异步 hook（如后台测试套件）在**回合结束时失败**，把结构化失败报告作为新一轮 user 输入追加，**自动重新驱动 agent 去修**。`--max-rewakes` 设每轮上限（默认 1，给出正值即隐含开启 `--auto-rewake`）。**opt-in**：默认关闭时一次性 `cc agent -p` 行为**逐字节不变**（CI/脚本不会被静默重跑）；重驱动共享迭代预算防失控。

```bash
# 后台测试失败即自动修一轮（最多重驱 2 次）
chainlesschain agent -p "实现 X 并让测试通过" --auto-rewake --max-rewakes 2
```

> 详见异步 Hooks（`async:true` / `asyncRewake:true`）与 SessionResume/SessionPause 事件：[Hooks 系统](./hooks.md)。

### MCP — 把工具喂给 agent 循环

两条路（**headless + 交互**都支持，合并进同一 client，同名 ad-hoc 优先）：`--mcp-config` 临时挂载，
或 `cc mcp add --auto-connect` 注册后每次自动连（`--no-mcp` 跳过）。工具名 `mcp__<server>__<tool>`。

### Subagents — `cc agents` 子代理

`.chainlesschain/agents/*.md`（原生优先）或 `.claude/agents/*.md`（Claude Code 可移植）定义命名子代理：
**正文 = system prompt**，frontmatter `tools`（白名单）/ `model`。

```bash
chainlesschain agents list | show <name> | run <name> "<task>" | new <name> [--tools ...] [--claude]
```

`cc agents run` 把子代理映射到 headless 运行；主 agent 经 `spawn_sub_agent({ agent: "review:security" })`
委派——加载该子代理的 system prompt + 工具白名单 + `model:`（继承父 provider/key，只覆盖 model）。

### Context — `cc context` 上下文窗口占用

```bash
chainlesschain context [<sessionId>] [--json] [--model <m>]   # 按角色拆 token + 占比 + 余量（/context 对标）
```

## IDE 桥接 — 自动连接编辑器 + 实时感知

在 VS Code / JetBrains 集成终端里跑 `cc agent` 会**自动连接**编辑器的桥接 MCP server（保留名 `ide`，`--ide` 强制 / `--no-ide` 禁用），并获得两个自动行为：

- **提交时共享选区/打开文件**：每条 prompt 自动附带 `<ide-context>` 块（活跃文件、打开 tab、选中代码），模型即时知道"你正看着什么"；只进在途消息，不写会话持久化。
- **编辑后诊断回喂**：agent 改完文件，编辑器的 error/warning 自动回流到工具结果，同一循环内自修。

`CC_IDE_CONTEXT=0` 关闭自动感知（4 个 `mcp__ide__*` 工具仍可显式调用）。完整安装/协议/排错见 [IDE 桥接](/chainlesschain/ide-bridge)。

## PDH 桥接 — 自动连接安卓 App 的设备数据采集

IDE 桥接的**姊妹能力**，把同样的"App-as-MCP-server"反转模式搬到**手机**：安卓 App 在本机跑一个"设备能力 MCP server"，`cc agent` 在 App 内置终端里**自动连接**（保留名 `pdh`，`--pdh` 强制 / `--no-pdh` 禁用），从而能**主动指挥设备采集自己的数据**：

- **6 个设备工具**（`mcp__pdh__*`）：`collect_system_data`（L2 联系人+应用，免 root/登录）、`collect_app_data`（L3，7 源：微博/B站/12306/抖音/小红书/头条/快手）、`salvage_app_data`（L4 root 内存打捞）、`collect_files`（L1 本地文件）、`list_collectors`、`pdh_ping`。
- **引导式协同**：采集前置缺失（未登录/cookie 未暖）时工具返回 `assist_required`，agent 引导你在对应 App 内完成一步再重试（server 标 `longRunning`，免单次调用超时）。

```bash
cc pdh list / status / doctor    # 检视 PDH 发现状态（token 脱敏）
```

完整安装/协议/排错见 [PDH Bridge 个人数据 IDE 桥接](/chainlesschain/pdh-bridge)。

## 长任务与大文件（CLI 0.166.24）

IDE 的交互式流式会话可以继续完成超过 50 次模型调用的任务；显式的轮次、费用、环境和会话预算仍会使任务停止。普通无人值守运行保留默认 50 次模型调用上限，按需用正整数明确提高上限：

```bash
cc agent -p "逐个检查模块并更新迁移说明" --max-turns 100
```

VS Code / VSCodium 扩展 `0.37.84` 在设置中增加 `chainlesschain.chat.maxTurns`。默认 `0` 跟随 CLI 交互默认；设为正整数可限制每条消息的模型轮次。设置改变后在下一个空闲回合重启聊天宿主并保留会话历史，不会打断正在执行的任务或待处理审批。它是 VS Code 设置，JetBrains `0.4.111` 没有同名设置。

大文件按字节和行游标读取，超长 Unicode 单行也可以续读。上下文压缩保留最近读取位置；已读且未变化的页可复用，文件修改后缓存失效。因此续读不会把尚未读取的范围标成已读。慢命令运行时会话心跳继续处理；撤销或接管会话后，原宿主不能继续写入。

若任务提前结束，检查实际停止原因、`--max-turns`、`CC_ITERATION_BUDGET`、费用/会话预算及审批状态。升级 CLI 后重启 IDE 聊天宿主，使新进程加载新版运行时。无默认轮次上限不表示无限上下文、无限费用或后台自动常驻。

## 内置工具

代理模式提供 25 个内置工具（cli ≥ 0.162.158）：

| 工具                | 说明                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read_file`         | 读取文件内容（支持 `hashed: true` 返回带哈希锚点的内容）                                                                                                                  |
| `write_file`        | 写入文件                                                                                                                                                                  |
| `edit_file`         | 编辑文件（查找替换）                                                                                                                                                      |
| `edit_file_hashed`  | 基于内容哈希锚点的行编辑（抗空白/行号漂移）                                                                                                                               |
| `run_shell`         | 执行 Shell 命令（超时 60s，输出截断 30KB；`run_in_background: true` 返回 task_id）                                                                                        |
| `check_shell`       | 轮询/终止后台 `run_shell` 任务（增量读取 + `kill`，详见[后台 Shell](./run-shell-background)）                                                                             |
| `git`               | Git 操作封装（status / diff / log / commit 等）                                                                                                                           |
| `search_files`      | 搜索文件内容                                                                                                                                                              |
| `search_sessions`   | 跨历史会话语义搜索                                                                                                                                                        |
| `list_dir`          | 列出目录内容                                                                                                                                                              |
| `run_skill`         | 运行内置技能                                                                                                                                                              |
| `list_skills`       | 列出可用技能                                                                                                                                                              |
| `run_code`          | 编写并执行代码（Python/Node.js/Bash），超时 1-300s，输出截断 50KB                                                                                                         |
| `spawn_sub_agent`   | 分派独立上下文的子代理（支持 `profile: explorer/executor/design`）                                                                                                        |
| `web_fetch`         | 抓取 URL 内容（默认拒绝私网 / SSRF 防护）                                                                                                                                 |
| `web_search`        | 联网搜索（7 个可插拔搜索源，`auto` 按密钥择优，详见[联网搜索](./web-search)）                                                                                             |
| `notebook_edit`     | 编辑 Jupyter `.ipynb` 单元格：按 `cell_id`（优先）或 `cell_index` 定位，`edit_mode` = replace（默认）/ insert / delete                                                    |
| `todo_write`        | 会话级待办清单（open-agents 对标）                                                                                                                                        |
| `ask_user_question` | 主动向用户提问并阻塞等待回答                                                                                                                                              |
| `code_intelligence` | LSP 语义代码智能：定义 / 引用 / 诊断 / 重命名（详见 [code-intel](./cli-code-intel)）                                                                                      |
| `slash_command`     | 在会话内执行 REPL 斜杠命令                                                                                                                                                |
| `notify`            | 落一条通知意图到 `~/.chainlesschain/agent-schedule/`，由 [cc agenda](./cli-agenda) 消费触发                                                                               |
| `schedule`          | 落一条定时任务意图（同上，agenda 调度执行）                                                                                                                               |
| `publish_artifact`  | 把完工交付物发布进个人交付物库，只回传元数据（详见 [Artifacts](./cli-artifacts)）                                                                                         |
| `browser_state`     | 观察用户 Chrome 当前状态（CDP，需先 `cc browse chrome launch`）：URL/标题/标签页 + 观察窗口 console/失败网络请求 + DOM 快照（40k cap）+ 可选截图；只读不操控，仅 loopback |

### run_code 工具详情

`run_code` 是 v0.40.3 新增的代码执行工具，让 AI 能主动编写脚本解决用户问题。

**参数**：

| 参数       | 类型   | 必填 | 说明                               |
| ---------- | ------ | ---- | ---------------------------------- |
| `language` | string | 是   | 编程语言：`python`、`node`、`bash` |
| `code`     | string | 是   | 要执行的代码                       |
| `timeout`  | number | 否   | 超时时间（秒），默认 60，最大 300  |

**执行流程**：

1. 代码写入临时文件（`os.tmpdir()` + 时间戳）
2. 根据语言选择解释器（`python3`/`python`、`node`、`bash`）
3. 执行并捕获输出（最大 50KB）
4. 返回 `{ success, output, language, duration }` 或错误信息
5. 清理临时文件

**语言选择建议**：

- **Python**: 数据处理、数学计算、Web 抓取、文件批量操作
- **Node.js**: JSON 处理、API 调用、npm 生态相关
- **Bash**: 系统管理、文件操作、管道命令

**使用示例**：

```
> 帮我统计当前目录下每种文件类型的数量

🤖 好的，我来写个脚本统计：
[run_code: node (156 chars)]
  .js: 42
  .json: 8
  .md: 15
  .test.js: 23
共 88 个文件
```

### notebook_edit 工具详情

`notebook_edit` 补齐了 cc 此前缺失的最后一个 Claude Code 代理工具（NotebookEdit），用于编辑 Jupyter `.ipynb` 笔记本的单元格。纯函数 `editNotebookCell()` 实现：解析 → 变更 → 以 nbformat 规范（1 空格缩进 + 末尾换行）重新序列化。

**参数**：

| 参数            | 类型   | 必填                | 说明                                   |
| --------------- | ------ | ------------------- | -------------------------------------- |
| `notebook_path` | string | 是                  | `.ipynb` 文件路径                      |
| `cell_id`       | string | 否\*                | 目标单元格 id（**优先**）              |
| `cell_index`    | number | 否\*                | 0 基单元格下标（无 `cell_id` 时用）    |
| `edit_mode`     | string | 否                  | `replace`（默认）/ `insert` / `delete` |
| `new_source`    | string | replace/insert 必填 | 新单元格源码                           |

> \*`replace` / `delete` 须给 `cell_id` 或 `cell_index` 之一定位目标。

**语义**：源码以行数组存储并保留末尾 `\n`；`replace` 一个代码单元会**清空其 outputs 与 execution_count**；`insert` 会**生成新的 cell id**（插在目标之后，或无定位时插到顶部）。完善的错误路径：坏 JSON / 无 `cells[]` / 缺定位符 / 目标不存在 / 缺参数。

## Issue/CI 调查恢复与失败证据（CLI 0.166.82）

Issue 查询、artifact 下载和保存日志解析共用调查预算；同一 Issue 的网页、CLI/API 读取按同一目标识别，关联 PR 和 workflow run 保持独立。失败断言、源码位置和 suite verdict 会在上下文压缩、重启和任务交接中保留。下载日志成功不会把失败测试改记为通过，无关命令错误也不会清空此前证据。

先升级 `npm i -g chainlesschain@0.166.84 --registry https://registry.npmjs.org`，检查 `cc --version`，再重启 IDE 聊天宿主。调查停滞时保留 Issue、关联 PR、run ID 和原始失败断言，围绕断言提出可证伪假设，运行定向复现与验证。重复读取仍受恢复预算限制；PR 合并或诊断命令重试成功不能替代原问题验收。

## Linux Docker 域名出站隔离（CLI 0.166.84）

普通 Docker/bubblewrap 的代理环境变量不能阻止忽略代理的程序直接联网，因此有域名限制时不能将它们视为强制隔离。需要受限域名出站时，显式选择 Linux x64/ARM64 的 `docker-egress`：主容器保持无网络，出站经私有 Unix socket、relay 和宿主策略代理；不满足能力时拒绝执行。

在当前配置作用域的 settings 中配置以下结构，将两个镜像占位值换成目标主机已核验的真实 SHA-256 镜像引用：

```json
{
  "sandbox": {
    "enabled": true,
    "engine": "docker-egress",
    "image": "your-target-image@sha256:REPLACE_WITH_VERIFIED_DIGEST",
    "relayImage": "your-relay-image@sha256:REPLACE_WITH_VERIFIED_DIGEST",
    "network": {
      "allowedDomains": ["registry.npmjs.org", "github.com"],
      "deniedDomains": ["evil.example.com"]
    }
  }
}
```

启动时显式开启网络：

```bash
cc agent --sandbox --sandbox-network -p "检查项目依赖"
```

占位镜像不能直接运行。不支持 strict、排除命令或细粒度额外文件规则；macOS/Windows 和其他网络协议不在该限定路径的保证内。CLI 先完成命令审批，再建立受限通道。Plan/ApprovalGate 已提交修订会撤销运行中的代理连接与目标容器；计划快照读取不改变修订。取消或结果未知时先检查实际副作用，不要自动重试。

公开 `0.166.84` 已包含 Auto Mode、WS 宿主策略、无人值守入口、冻结工具上限及官方 settings/scoped 写口同步撤销。同一进程/模块实例内添加 deny 或撤销 grant 会在落盘前使旧 Shell 许可失效，恢复原规则不能复活旧许可；落盘不确定时继续拒绝授权。独立终端、Worker、外部编辑与 legacy callback 的即时通知尚未闭合。结果未知时先检查副作用，再决定是否重试。完整配置与发行证据见[发布指南](./agent-platform-release)和[增量设计](/design/agent-runtime-update-2026-09-26)。

## Auto Pip-Install (自动安装 Python 包)

> v0.40.3+ 新增

当 `run_code` 工具执行 Python 代码遇到 `ModuleNotFoundError` 时，会自动尝试 `pip install` 安装缺失的包，然后重新执行脚本。

### 工作流程

1. 执行 Python 脚本 → 捕获 `ModuleNotFoundError: No module named 'pandas'`
2. 从错误消息中提取包名（取顶层名称：`foo.bar` → `foo`）
3. 通过 `isValidPackageName()` 验证包名安全性（拒绝 Shell 元字符）
4. 执行 `python3 -m pip install pandas`（超时 120s）
5. 重新执行脚本，返回结果

### 返回示例

```json
{
  "success": true,
  "output": "DataFrame shape: (100, 5)\n...",
  "language": "python",
  "duration": "1523ms",
  "autoInstalled": ["pandas"],
  "scriptPath": ".chainlesschain/agent-scripts/2026-03-15-10-30-45-python.py"
}
```

### 安全防护

`isValidPackageName()` 使用正则 `/^[a-zA-Z0-9_][a-zA-Z0-9._-]*$/` 验证包名：

- ✅ 合法：`pandas`, `scikit-learn`, `python_dotenv`, `Flask`
- ❌ 拒绝：`foo; rm -rf /`, `$(whoami)`, `foo|bar`, 空字符串, 超过 100 字符

## Script Persistence (脚本持久化)

> v0.40.3+ 新增

`run_code` 工具默认将脚本保存到项目目录下，方便后续查看和复用。

### 持久化模式（默认）

```
.chainlesschain/agent-scripts/
├── 2026-03-15-10-30-45-python.py
├── 2026-03-15-10-31-02-node.js
└── 2026-03-15-10-32-18-bash.sh
```

- 文件名格式：`YYYY-MM-DD-HH-MM-SS-{language}.{ext}`
- 自动创建 `.chainlesschain/agent-scripts/` 目录
- 返回结果中 `scriptPath` 字段指向保存路径

### 临时模式（`persist: false`）

- 脚本写入 `os.tmpdir()`
- 执行完毕后自动清理（`finally` 块中 `unlinkSync`）
- 返回结果中 `scriptPath` 为 `undefined`

## Error Classification (错误分类)

> v0.40.3+ 新增

`run_code` 执行失败时，`classifyError()` 函数将错误分为 5 种类型，每种附带 `hint` 字段提供可操作的修复建议。

| errorType          | 匹配模式                                | hint 示例                                                    |
| ------------------ | --------------------------------------- | ------------------------------------------------------------ |
| `import_error`     | `ModuleNotFoundError`, `ImportError`    | `Missing Python module "pandas". Will attempt auto-install.` |
| `syntax_error`     | `SyntaxError`, `IndentationError`       | `Syntax error on line 15. Check for typos.`                  |
| `timeout`          | `ETIMEDOUT`, `timed out`, exitCode=null | `Script timed out. Consider increasing timeout.`             |
| `permission_error` | `EACCES`, `Permission denied`           | `Permission denied. Try a different directory.`              |
| `runtime_error`    | 其他所有错误                            | `Runtime error near line 42. Check traceback.`               |

### 返回示例（错误）

```json
{
  "error": "ModuleNotFoundError: No module named 'pandas'",
  "stderr": "...",
  "exitCode": 1,
  "language": "python",
  "errorType": "import_error",
  "hint": "Missing Python module \"pandas\". Will attempt auto-install.",
  "scriptPath": ".chainlesschain/agent-scripts/2026-03-15-10-30-45-python.py"
}
```

## Environment Detection (环境检测)

> v0.40.3+ 新增

`getEnvironmentInfo()` 在进程启动时检测运行环境信息，缓存后注入到 System Prompt 中，帮助 LLM 感知宿主环境。

### 检测项

| 字段     | 说明          | 示例                         |
| -------- | ------------- | ---------------------------- |
| `os`     | 操作系统      | `win32`, `linux`, `darwin`   |
| `arch`   | 架构          | `x64`, `arm64`               |
| `python` | Python 解释器 | `python3 (3.11.0)` 或 `null` |
| `pip`    | pip 是否可用  | `true` / `false`             |
| `node`   | Node.js 版本  | `v22.12.0`                   |
| `git`    | Git 是否可用  | `true` / `false`             |

### System Prompt 注入

```
## Environment
OS: win32 (x64)
Python: python3 (3.11.0) + pip
Node.js: v22.12.0
Git: available
```

### 架构图

```
agent-core.js （中心模块）
    │
    ├── AGENT_TOOLS (19 工具定义)
    ├── getBaseSystemPrompt() ← getEnvironmentInfo()
    ├── executeTool() → executeToolInner() → _executeRunCode()
    │                                           ├── classifyError()
    │                                           ├── isValidPackageName()
    │                                           └── getCachedPython()
    ├── chatWithTools() → 10 LLM providers
    ├── agentLoop() → 异步生成器 (slot-filling + tool loop)
    └── formatToolArgs()
```

## Context Engineering

代理模式集成了轻量级 Context Engineering 适配器（`cli-context-engineering.js`），在每次 LLM 调用前自动构建优化的上下文消息。

### 6 维上下文注入

| 注入器                 | 数据源                        | 说明                                               |
| ---------------------- | ----------------------------- | -------------------------------------------------- |
| **Instinct**           | `instinct-manager.js`         | 从学习到的用户偏好生成提示（编码风格、工具偏好等） |
| **Memory**             | `hierarchical-memory.js`      | 召回与当前查询相关的四层记忆（working→core）       |
| **BM25 Notes**         | `bm25-search.js` + `notes` 表 | 搜索笔记库中的相关内容（topK: 3, threshold: 0.5）  |
| **Task Reminder**      | 内置                          | 重述当前任务目标和进度，保持 AI 聚焦               |
| **Permanent Memory**   | `permanent-memory.js`         | 跨会话持久记忆 + Daily Notes + MEMORY.md           |
| **Compaction Summary** | 内置                          | 被压缩消息的单行摘要，支持上下文恢复               |

### 稳定前缀缓存 (Stable Prefix Cache)

Context Engineering 按固定顺序排列注入内容（System Prompt → Instinct → Memory → Notes → Task → Permanent Memory），确保 LLM 的 KV-Cache 前缀尽量稳定。当上下文内容不变时，LLM 可复用已缓存的计算结果，显著降低推理延迟。

### System Prompt 优化

- 清理时间戳 → `[DATE]`、UUID → `[UUID]`、session ID → `[SESSION]`
- 提升 KV-Cache 命中率，减少重复计算

### 错误学习

- 自动记录最近 10 条错误及解决方案
- 注入到上下文中，避免 AI 重复犯错

### 智能压缩 (`/compact`)

基于重要性评分的对话压缩（替代简单的 "保留最后 4 条"）：

- 始终保留 System Prompt
- 评分维度：时间近、含 tool_calls、关联任务目标
- 默认保留得分最高的 6 对消息

### 优雅降级

- 无 DB 时自动跳过所有注入，使用静态 System Prompt
- 每个注入步骤独立 try/catch，单个失败不影响其他

## 斜杠命令

> **`@` 路径补全（v0.162.38+）**：交互 REPL 中输入 `@` 后按 TAB 补全文件/目录路径（目录带尾斜杠可继续下钻，自动排除 `node_modules`/`.git`，大小写不敏感）；IDE 桥接已连接时，编辑器打开的标签页混入候选并排最前（workspace 内转相对路径）。IDE 列表 5s TTL 后台刷新，补全本身同步零延迟。
>
> **输入排队（v0.162.40+）**：agent 回合进行中继续打字不再触发并发回合 —— 多余输入按 FIFO 排队（灰色 `queued (N)` 提示），当前回合结束后自动依次执行。
>
> **中断当前轮次**。CLI 0.166.165 全屏模式支持按 Esc 或使用 `/interrupt`。中断保留已输出的内容，队列按会话规则继续执行。
>
> **会话回退 `/rewind`（v0.162.40+，steering 三件套收口）**：`/rewind` 列出历史用户轮次（新→旧编号 + 预览），`/rewind <n>` 把对话截回该轮之前并把原文预填到输入行（改完重发）；空闲时**双击 Esc** 调出同一选择器。注意这只回退**对话**，文件状态回退用 `cc checkpoint restore`。
>
> **恢复摘要（v0.162.40+）**：`--resume` 重建对话后，REPL 自动打印一段**离线提取式**回顾（轮次统计 + 最后提问/回复预览，零 LLM 调用）—— 秒级回想"刚才聊到哪了"。
>
> **`!` bash 直通（v0.162.41+）**：`! <cmd>` 直接跑 shell（不经 LLM），输出回灌对话上下文（`<bash-input>/<bash-output>` 块），模型下一轮可见；Windows 走 `chcp 65001` 防乱码，120s 超时 / 30K 输出截断。
>
> **`#` 快捷记忆（v0.162.41+）**：`# <备注>` 一键追加到 git 根的 `cc.md`（`## Notes` 段、最新在上），本会话立即生效、之后的会话经[项目记忆](./cli-init#项目记忆)自动加载。
>
> **`/` 命令补全（v0.162.41+）**：行首输入 `/he<TAB>` 补全 REPL 命令（命令 token 输入期间生效，空格后不打扰参数）。

### 基础命令

| 命令                   | 说明                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `/exit`                | 退出代理                                                                                                |
| `/help`                | 显示所有命令帮助                                                                                        |
| `/model <name>`        | 切换/查看模型                                                                                           |
| `/provider <p>`        | 切换/查看提供商，支持 8 个提供商 (ollama/anthropic/openai/deepseek/dashscope/mistral/gemini/volcengine) |
| `/clear`               | 清空对话历史                                                                                            |
| `/compact`             | 智能压缩对话（基于重要性评分）                                                                          |
| `/rewind [n]`          | 列出/回退到历史用户轮次（文件回退用 `cc checkpoint`）                                                   |
| `! <cmd>`              | bash 直通：直接跑 shell，输出进对话上下文                                                               |
| `# <note>`             | 快捷记忆：追加到项目 `cc.md` 的 `## Notes`                                                              |
| `/output-style [name]` | 列出 / 切换 [输出风格](./output-styles) 人格；`none` 清除                                               |

### Context Engineering 命令

| 命令                   | 说明                         |
| ---------------------- | ---------------------------- |
| `/task <objective>`    | 设置当前任务目标             |
| `/task clear`          | 清除任务                     |
| `/session`             | 显示当前 Session ID 和消息数 |
| `/session resume <id>` | 加载历史会话消息             |
| `/reindex`             | 重新索引笔记到 BM25          |
| `/stats`               | 显示 Context Engine 统计信息 |

### Plan Mode 命令

| 命令            | 说明                    |
| --------------- | ----------------------- |
| `/plan`         | 进入规划模式            |
| `/plan show`    | 查看当前计划            |
| `/plan approve` | 批准计划并开始执行      |
| `/plan reject`  | 拒绝计划，重新规划      |
| `/plan exit`    | 退出规划模式            |
| `/plan execute` | 按 DAG 依赖顺序执行计划 |
| `/plan risk`    | 显示风险评估报告        |

### Cowork 命令

| 命令                       | 说明               |
| -------------------------- | ------------------ |
| `/cowork debate <file>`    | 多视角代码评审     |
| `/cowork compare <prompt>` | A/B 方案对比       |
| `/cowork graph`            | ASCII 代码知识图谱 |
| `/cowork decision`         | 决策追踪知识库     |

### 自主模式命令

| 命令           | 说明                      |
| -------------- | ------------------------- |
| `/auto <goal>` | 提交目标，AI 自主分解执行 |
| `/auto status` | 查看当前自主目标进度      |
| `/auto pause`  | 暂停自主执行              |
| `/auto resume` | 恢复自主执行              |
| `/auto cancel` | 取消当前目标              |
| `/auto list`   | 列出所有目标（含历史）    |

## Plan Mode

代理模式内置 Plan Mode（规划模式），让 AI 在执行复杂任务前先制定计划并获得用户审批。

### 规划模式工作流

1. 用户输入 `/plan` 或 AI 自动判断需要规划
2. AI 进入只读模式（仅允许 `read_file`、`search_files`、`list_dir`）
3. AI 生成结构化计划，包含步骤、依赖和风险评估
4. 用户审批（`/plan approve`）后 AI 开始执行
5. 用户可随时拒绝（`/plan reject`）要求重新规划

### 使用示例

```
> /plan

📋 已进入规划模式。请描述您的任务。

> 重构认证模块，从 session 迁移到 JWT

🤖 正在分析代码库...
[只读: read_file auth/session.js]
[只读: search_files "authentication"]

📋 计划:
1. 创建 JWT 工具模块
2. 修改登录接口返回 JWT token
3. 添加 JWT 验证中间件
4. 更新受保护路径
5. 移除 session 依赖
6. 添加单元测试

> /plan approve
✅ 开始执行计划...
```

## 自主模式 (Autonomous Agent)

代理模式内置自主模式，用户只需提交高层目标，AI 自动分解为子任务并循环执行，无需手动逐步指令。

### ReAct 循环

自主模式采用 ReAct（Reason → Act → Observe）循环：

1. **Reason**: AI 分析当前目标和已完成的子任务，决定下一步行动
2. **Act**: 调用工具（读写文件、执行命令、搜索等）执行子任务
3. **Observe**: 观察工具输出，评估结果是否符合预期
4. **重复**: 回到 Reason，直到目标完成或达到 Token 预算上限

### 核心特性

- **目标分解**: 自动将高层目标拆分为可执行的子任务序列
- **自我纠错**: 工具调用失败时自动分析原因并尝试替代方案
- **Token 预算**: 可配置的 Token 消耗上限，防止无限循环
- **进度追踪**: `/auto status` 实时查看已完成/剩余子任务
- **暂停/恢复**: `/auto pause` 和 `/auto resume` 控制执行节奏

### 使用示例

```
> /auto 为项目添加完整的 CI/CD 配置（GitHub Actions + Docker）

🤖 目标已接收，正在分解...
  子任务 1: 分析项目结构和依赖
  子任务 2: 创建 .github/workflows/ci.yml
  子任务 3: 创建 Dockerfile
  子任务 4: 创建 docker-compose.yml
  子任务 5: 添加测试和构建步骤
  子任务 6: 验证配置正确性

[Reason] 开始分析项目结构...
[Act] read_file: package.json
[Observe] Node.js 项目，使用 Vitest 测试...
[Reason] 需要创建 CI 工作流...
[Act] write_file: .github/workflows/ci.yml
...

✅ 目标完成！已创建 4 个文件，所有配置已验证。

> /auto status
目标: 为项目添加完整的 CI/CD 配置
状态: ✅ 已完成 (6/6 子任务)
Token 消耗: 12,450 / 50,000
```

## SlotFiller 意图检测

> v0.41.1 新增

Agent 模式集成了 SlotFiller 参数槽填充引擎，在调用 LLM 之前自动检测用户消息中的已知意图，补全缺失的必需参数。

### 支持的意图类型

| 意图类型      | 触发关键词                        | 必需参数       |
| ------------- | --------------------------------- | -------------- |
| `create_file` | create a file, new file, scaffold | fileType, path |
| `deploy`      | deploy, ship it, push to prod     | platform       |
| `refactor`    | refactor, restructure             | target         |
| `test`        | write tests, add test, unit test  | target         |
| `analyze`     | analyze, audit, review code       | —              |
| `search`      | search for, find all, grep        | query          |
| `install`     | install, add package              | package        |
| `generate`    | generate, create component        | —              |
| `edit_file`   | edit file, modify file            | target         |

### 工作流程

1. 用户输入消息（如 "deploy this"）
2. `CLISlotFiller.detectIntent()` 检测到 `deploy` 意图
3. 检查必需参数 `platform` 缺失
4. 通过 InteractionAdapter 向用户提问 "Which platform?"
5. 用户回答 "docker"
6. 补全结果注入到用户消息末尾：`[Context — user provided: platform: docker]`
7. 带有完整上下文的消息发送给 LLM

### 使用示例

```
> deploy this

? Which platform do you want to deploy to?
  > docker
  > vercel
  > aws
  > heroku

[SlotFiller] platform = "docker"

🤖 好的，我来帮你部署到 Docker...
[run_shell: docker build -t myapp .]
```

未识别的意图（如 "help me understand this code"）不会触发 SlotFiller，直接传给 LLM 处理。

## 任务状态与停止回执

```bash
cc tasks --json
cc tasks --json --active-only --cwd /path/to/project
cc tasks --json --session <session-id>
```

`tasks[].source` 区分后台 Shell、MCP、后台 Agent、计划任务和项目内 Cowork 工作流。用 `taskId` 对应任务，读取 `state`、`waitingOn` 和 `endsAt`。计划任务到期后显示 `expired`，`nextRunAt` 和 `expiresAction` 提供后续调度说明。

`--session` 将 MCP 记录限定到指定的可读会话。省略时会扫描最近 100 个会话的 MCP 记录。`--cwd` 指定 Cowork 工作流的项目目录。`--active-only` 过滤 `tasks` 数组中的终态任务。

需要停止时，按任务的 `stopPath` 使用对应入口。收到 `stop_requested` 表示已提出停止请求。通过 `stop_confirmed` 确认回收，遇到 `stop_timeout` 或 `orphanRisk: true` 时，通过 `cc doctor --json` 查看可用诊断。

交互 REPL 的状态栏可显示等待审批和待审数量。自定义状态栏命令接收 `task.state`、`task.approvals_pending` 和 `task.mcp_errors` 等事件上下文。可通过项目 `.claude/settings.json` 中的 `statusLine.contextUsageThreshold` 设置上下文占用显示阈值。

## 使用示例

### 基础使用

```
> 帮我重构 src/utils/helper.js，提取公共方法

🤖 我来分析这个文件...
[调用 read_file: src/utils/helper.js]
[调用 edit_file: 提取公共方法到 src/utils/common.js]
[调用 run_skill: code-review 检查重构质量]

已完成重构，提取了 3 个公共方法到 common.js。
```

### 使用火山引擎（豆包）Agent 模式

```bash
# 设置环境变量
export VOLCENGINE_API_KEY=ark-xxxxxxxxxxxx

# 启动 Agent（默认旗舰模型 doubao-seed-1-6-251015）
chainlesschain agent --provider volcengine

# 指定代码模型
chainlesschain agent --provider volcengine --model doubao-seed-1-6-251015
```

Agent 模式下会自动根据任务类型智能选择最佳模型：

```
you> 写一个 Python 快速排序函数
[auto] 代码任务 → doubao-seed-1-6-251015
ai>  def quicksort(arr): ...

you> 分析 TCP 三次握手的过程
[auto] 复杂推理 → doubao-seed-1-6-251015
ai>  TCP三次握手过程如下：...

you> 今天天气怎么样？
ai>  (使用默认模型，快速响应)
```

### 使用 OpenAI / DeepSeek Agent 模式

```bash
# OpenAI
export OPENAI_API_KEY=sk-xxxxxxxxxxxx
chainlesschain agent --provider openai --model gpt-4o

# DeepSeek
export DEEPSEEK_API_KEY=sk-xxxxxxxxxxxx
chainlesschain agent --provider deepseek --model deepseek-chat
```

### 通过中转站使用 Agent 模式（无需科学上网）

```bash
# 通过 API2D 中转站使用 GPT-4o
chainlesschain agent \
  --provider openai \
  --base-url https://oa.api2d.net/v1 \
  --api-key fk-xxxxxx \
  --model gpt-4o

# 通过 One-API 网关
chainlesschain agent \
  --provider openai \
  --base-url http://localhost:3000/v1 \
  --api-key sk-oneapi-xxxxxx \
  --model gpt-4o

# 火山引擎通过代理
chainlesschain agent \
  --provider volcengine \
  --base-url https://your-proxy.com/volcengine/v3 \
  --model doubao-seed-1-6-251015

# 企业 Nginx 反向代理
chainlesschain agent \
  --provider openai \
  --base-url https://ai-gateway.company.com/v1 \
  --model gpt-4o
```

> **提示**: `--base-url` 覆盖提供商默认地址，但保留 OpenAI 兼容的 API 格式。所有支持 `/chat/completions` 接口的中转站和代理均可使用。

### Context Engineering 使用

```
> /task 重构认证模块

✓ Task set: 重构认证模块

> 查看当前进度

🤖 当前任务: 重构认证模块
[Context Engine 自动注入任务提醒 + 相关记忆 + 用户偏好]
...

> /stats

DB connected: true
Notes indexed: 42
Error history: 0
Active task: true
```

### 会话恢复

```bash
# 第一次会话
chainlesschain agent
> 帮我写一个 API 服务
> /exit

# 恢复上次会话
chainlesschain agent --session session-17...
Resumed session session-17... (8 messages)
> 继续上次的工作
```

## 关键文件

- `packages/cli/src/commands/agent.js` — 命令入口（含 `--session` 选项）
- `packages/cli/src/repl/agent-repl.js` — 代理 REPL（9 工具 + 146 技能 + Plan Mode + Context Engineering）
- `packages/cli/src/lib/cli-context-engineering.js` — Context Engineering 适配器（6 维注入 + 智能压缩）
- `packages/cli/src/lib/plan-mode.js` — Plan Mode 实现
- `packages/cli/src/lib/instinct-manager.js` — Instinct 学习引擎
- `packages/cli/src/lib/hierarchical-memory.js` — 四层记忆系统
- `packages/cli/src/lib/bm25-search.js` — BM25 搜索引擎
- `packages/cli/src/lib/session-manager.js` — 会话持久化
- `packages/cli/src/lib/permanent-memory.js` — 跨会话持久记忆（Daily Notes + MEMORY.md + BM25 混合搜索）
- `packages/cli/src/lib/autonomous-agent.js` — ReAct 自主任务循环
- `packages/cli/src/lib/content-recommender.js` — TF-IDF 工具相似度 + 工具链推荐
- `packages/cli/src/lib/hook-manager.js` — Hook 管道（PreToolUse/PostToolUse/ToolError）
- `packages/cli/src/lib/slot-filler.js` — SlotFiller 参数槽填充（意图检测 + 交互式补全）
- `packages/cli/src/lib/agent-core.js` — Agent 核心业务逻辑（agentLoop 异步生成器）
- `packages/cli/src/runtime/bootstrap.js` — 7 阶段无头启动

## 安全考虑

- `run_shell` 工具可执行任意 Shell 命令，请在可信环境中使用
- `run_code` 工具可执行 Python/Node.js/Bash 脚本，代码在临时文件中执行并自动清理
- `write_file` / `edit_file` 可修改文件系统，建议在 Git 仓库中使用以便回滚
- Plan Mode 默认只读，需用户审批后才执行写操作
- API Key 仅存储在本地，不会通过工具调用泄露
- Context Engineering 注入的记忆/笔记仅在本地处理，不泄露到外部

## 配置参考

### Agent REPL 选项

```javascript
// packages/cli/src/repl/agent-repl.js
{
  provider: "ollama",              // ollama | anthropic | openai | deepseek |
                                   // dashscope | mistral | gemini | volcengine
  model: "qwen2.5:7b",            // 模型名称
  baseUrl: "http://localhost:11434", // API 基础 URL
  apiKey: null,                    // API 密钥（云端提供商必填）
  sessionId: null,                 // 恢复指定会话 ID
  noRecallMemory: false,           // 禁用启动时记忆召回
  recallLimit: 5,                  // 启动时注入的记忆条数上限
  noStream: false,                 // 禁用流式输出渲染
  noParkOnExit: false,             // 退出时关闭而非 park 会话
  agentId: null,                   // 限定记忆召回范围的 agent ID
}
```

### Context Engineering 选项

```javascript
// packages/cli/src/lib/cli-context-engineering.js
{
  enableInstinct: true,            // 注入用户偏好（Instinct）
  enableMemory: true,              // 注入层次化记忆（top-5 相关记忆）
  enableBm25Notes: true,           // 注入 BM25 笔记搜索结果
  bm25TopK: 3,                     // BM25 返回结果数
  bm25Threshold: 0.5,              // BM25 相关性阈值
  enableTaskReminder: true,        // 注入任务目标提醒
  enablePermanentMemory: true,     // 注入跨会话持久记忆
  enableCompactionSummary: true,   // 注入压缩摘要
  compactKeepCount: 6,             // 智能压缩保留的消息对数
}
```

### Hook 管道选项

```javascript
// packages/cli/src/lib/hook-manager.js
// 通过 chainlesschain hook add 注册
{
  event: "PreToolUse",             // PreToolUse | PostToolUse | ToolError |
                                   // SessionStart | UserPromptSubmit | SessionEnd
  command: "node my-hook.js",      // 钩子命令
  priority: 0,                     // 执行优先级（数值越小越先执行）
  timeout: 5000,                   // 超时时间（ms）
}
```

### Plan Mode 选项

```javascript
// packages/cli/src/lib/plan-mode.js
{
  autoEnter: false,                // 是否在复杂任务时自动进入规划模式
  readOnlyTools: [                 // 规划阶段允许使用的只读工具
    "read_file", "search_files", "list_dir"
  ],
  requireApproval: true,           // 执行前必须用户审批
  enableDagExecution: true,        // 按 DAG 依赖拓扑顺序执行步骤
  enableRiskAssessment: true,      // 执行前显示风险评估报告
}
```

### 自主模式选项

```javascript
// packages/cli/src/lib/autonomous-agent.js
{
  tokenBudget: 50000,              // 单目标最大 token 消耗
  maxSubtasks: 20,                 // 子任务数量上限
  autoRetry: true,                 // 工具失败时自动重试
  retryLimit: 3,                   // 单工具最大重试次数
}
```

## 性能指标

### 启动与初始化

| 指标                             | 数值   | 说明                                   |
| -------------------------------- | ------ | -------------------------------------- |
| 7 阶段无头启动（`bootstrap.js`） | ~200ms | DB 初始化 + 配置加载 + 技能注册        |
| Context Engineering 首次初始化   | ~50ms  | BM25 索引加载 + 记忆模型预热           |
| 环境检测（`getEnvironmentInfo`） | ~30ms  | 检测 Python/Node/Git，结果缓存         |
| 138 个技能元数据加载（stub）     | ~15ms  | 仅加载 YAML frontmatter，body 按需读取 |

### 工具执行性能

| 工具                          | 典型延迟   | 备注                    |
| ----------------------------- | ---------- | ----------------------- |
| `read_file`                   | < 5ms      | 本地文件读取            |
| `write_file` / `edit_file`    | < 10ms     | 含 fsync                |
| `edit_file_hashed`            | < 5ms      | 哈希锚定，无需全文扫描  |
| `search_files`                | 10–200ms   | 取决于代码库大小        |
| `run_shell`                   | 视命令而定 | 超时 60s，输出截断 30KB |
| `run_code` (Python/Node)      | 500ms–5s   | 含解释器启动开销        |
| `run_code` + auto pip-install | +5–15s     | 含 `pip install` 耗时   |
| `web_fetch`                   | 500ms–3s   | 含 DNS + TCP + 页面抓取 |
| `spawn_sub_agent`             | 200ms+     | 独立上下文初始化        |

### Context Engineering 注入开销

| 注入器               | 典型延迟    | 说明                         |
| -------------------- | ----------- | ---------------------------- |
| Instinct             | < 2ms       | 内存读取，已缓存             |
| Memory（层次化记忆） | 5–20ms      | BM25 + 向量相关性搜索        |
| BM25 Notes           | 10–30ms     | topK=3，threshold=0.5        |
| Task Reminder        | < 1ms       | 内存字段拼接                 |
| Permanent Memory     | 5–15ms      | MEMORY.md + Daily Notes 读取 |
| Compaction Summary   | < 1ms       | 内存字段拼接                 |
| **6 维合计**         | **20–70ms** | KV-Cache 稳定前缀可复用      |

### 智能压缩效果

| 指标                 | 数值        |
| -------------------- | ----------- |
| 压缩率               | 0.76–0.93   |
| 节省 token           | 7–24%       |
| 压缩触发阈值         | 消息数 ≥ 12 |
| 保留消息对数（默认） | 6 对        |

## 测试覆盖率

### 单元测试

```
✅ agent-core.test.js               - 66 测试  (agentLoop / executeTool / chatWithTools)
✅ hashline.test.js                  - 29 测试  (hashLine / annotateLines / findByHash / replaceByHash)
✅ agent-core-edit-hashed.test.js    - 12 测试  (edit_file_hashed handler)
✅ slot-filler.test.js               - 18 测试  (intent detection / slot filling / interaction)
✅ plan-mode.test.js                 - 22 测试  (DAG 执行 / 风险评估 / 审批流)
✅ autonomous-agent.test.js          - 20 测试  (ReAct 循环 / 目标分解 / 自动重试)
✅ context-engineering.test.js       - 24 测试  (6 维注入 / 智能压缩 / 优雅降级)
✅ session-hooks.test.js             - 15 测试  (SessionStart / UserPromptSubmit / SessionEnd)
✅ skill-mcp.test.js                 - 26 测试  (SKILL.md inline MCP / mount / unmount)
```

### 集成测试

```
✅ agent-repl-integration.test.js    - 18 测试  (完整 REPL 生命周期 + 会话恢复)
✅ run-code-integration.test.js      - 16 测试  (Python / Node / Bash 执行 + auto pip-install)
✅ context-engineering-e2e.test.js   - 12 测试  (6 维注入 × 有 DB / 无 DB 场景)
```

### 验证结果（v5.0.2.10）

| 验证项                  | 结果       |
| ----------------------- | ---------- |
| `agent-core` 定向单测   | ✅ 66/66   |
| `hashline` 单测         | ✅ 29/29   |
| `edit_file_hashed` 单测 | ✅ 12/12   |
| `slot-filler` 单测      | ✅ 18/18   |
| `plan-mode` 单测        | ✅ 22/22   |
| `session-hooks` 单测    | ✅ 15/15   |
| `skill-mcp` 单测        | ✅ 26/26   |
| Agent REPL 集成         | ✅ 18/18   |
| `run-code` 集成         | ✅ 16/16   |
| CLI 本轮定向合计        | ✅ 222/222 |

## 故障排查

| 问题                 | 解决方案                                              |
| -------------------- | ----------------------------------------------------- |
| 工具调用失败         | 检查当前目录的文件权限                                |
| Plan Mode 不生效     | 输入 `/plan` 手动进入规划模式                         |
| 代理响应过慢         | 切换到更快的模型（如 `qwen2.5:7b`）或使用云端 API     |
| `run_shell` 权限不足 | 检查当前用户的 Shell 执行权限                         |
| Context 注入无效果   | 检查 DB 是否初始化（`chainlesschain db init`）        |
| `--session` 恢复失败 | 确认 Session ID 存在（`chainlesschain session list`） |
| 记忆/笔记未注入      | 使用 `/stats` 检查 DB 连接和索引状态                  |
| `/auto` 无响应       | 检查 LLM 连接和 Token 预算                            |
| Hook 执行失败        | 使用 `chainlesschain hook stats` 检查钩子状态         |

## 相关文档

- [LLM 中转站与自定义接入](./cli-llm-proxy) — 中转站、代理、自建网关完整指南
- [技能系统](./cli-skill) — 146 个内置技能
- [Plan Mode](./plan-mode) — 桌面端 Plan Mode 详情
- [AI 对话](./cli-chat) — 基础对话功能
- [会话管理](./cli-session) — 代理会话持久化
- [层次化记忆](./cli-hmemory) — 四层记忆系统
- [Instinct 学习](./cli-instinct) — 用户偏好学习
- [IDE 桥接](./ide-bridge) — 自动连接编辑器的 MCP server（`--ide` / `mcp__ide__*`）
- [PDH Bridge 个人数据 IDE 桥接](./pdh-bridge) — 自动连接安卓 App 的设备采集（`--pdh` / `mcp__pdh__*`）
