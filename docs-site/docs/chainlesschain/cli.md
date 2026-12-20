# CLI 命令行工具

<!-- current-public-release -->

[安装 CLI](./installation#安装-cli-与-web-面板) · [命令与权限](./cli-agent) · [IDE 配对](./ide-plugin)

## 概述

ChainlessChain CLI 支持 AI 对话、笔记管理、DID 身份、加密解密和多智能体协作。请使用 Node.js 22.12.0 或更高版本及 npm 10 或更高版本安装。

## 核心特性

- 📦 **npm 安装**: 使用官方 registry 安装 CLI；native 制品与桌面安装包保持独立发行
- 🤖 **命令体系**: AI 对话、笔记管理、DID 身份、加密解密、项目初始化、多智能体协作、IDE 桥接（cc ide）、EvoMap基因交换、DAO治理、安全合规、通信桥接、社交平台、CLI-Anything集成、WebSocket Server、Web管理界面等
- 🧠 **Agent 模式**: Claude Code 风格代理会话，工具调用、Skill、Plan Mode 与 /cowork
- 🎯 **多层技能系统**: 4 层优先级（bundled < marketplace < managed < workspace），自定义技能管理
- 🤝 **多智能体协作**: 多视角辩论审查 + A/B 方案对比 + 代码知识图谱分析
- 📨 **TeamMailbox v3**: 真实 `cc team --agent` 子进程可使用私有 `team_send|receive|ack|followup`，支持至少一次投递、幂等、稳定 consumer 和 dead-letter
- 🧩 **产品集成协议**: `cc serve --app-server` 提供耐久 Thread/Turn/Item、结构化审批、背压与断线恢复
- 🌐 **有界网页读取**: 大网页只下载一次并保存进程私有快照，使用 `snapshotId` / `nextOffset` 分块续读；长文本关键词检索返回位置、上下文和续读游标
- 📈 **Graph 观测门禁**: `cc team graph inspect|diff|eval` 提供只读时间旅行、根因分析和 CI 阈值门；Task Graph、动态 Agent Tree 与 Artifact/Trace 投影保持不同语义
- 🔧 **完整系统管理**: setup/start/stop/status/services/config/update/doctor 全链路
- 🧪 **准确提交的发布门**: Linux/Windows/macOS CLI CI、Strict Sandbox、IDE 门与公开制品回读，结果绑定各自提交

## 系统架构

```
┌──────────────────────────────────────────────┐
│            CLI 命令行工具架构                   │
│                                              │
│  ┌──────────────────────────────────────┐    │
│  │  bin/chainlesschain.js (入口)        │    │
│  └──────────────────┬───────────────────┘    │
│                     ▼                        │
│  ┌──────────────────────────────────────┐    │
│  │  src/index.js (Commander 注册)       │    │
│  └──────────────────┬───────────────────┘    │
│       ┌─────────────┼─────────────┐          │
│       ▼             ▼             ▼          │
│  ┌─────────┐  ┌──────────┐  ┌─────────┐    │
│  │系统管理 │  │Headless  │  │ REPL    │    │
│  │setup    │  │db/note   │  │chat/    │    │
│  │start    │  │did/auth  │  │agent    │    │
│  │services │  │encrypt   │  │(138技能)│    │
│  └─────────┘  └────┬─────┘  └─────────┘    │
│                     ▼                        │
│  ┌──────────────────────────────────────┐    │
│  │  5 个核心包 (@chainlesschain/core-*) │    │
│  │  core-env | shared-logger | core-db │    │
│  │  core-infra | core-config           │    │
│  └──────────────────────────────────────┘    │
└──────────────────────────────────────────────┘
```

## 配置参考

CLI 主配置文件位于 `~/.chainlesschain/config.json`，支持通过 `chainlesschain config set <key> <value>` 修改。

```json
{
  "setupCompleted": true,
  "edition": "personal",
  "llm": {
    "provider": "ollama",
    "model": "qwen2:7b",
    "apiKey": null,
    "baseUrl": "http://localhost:11434",
    "timeout": 30000,
    "streaming": true
  },
  "agent": {
    "planMode": false,
    "maxTools": 8,
    "recallLimit": 5,
    "parkOnExit": true,
    "noStream": false
  },
  "services": {
    "autoStart": false,
    "dockerComposePath": null
  },
  "update": {
    "channel": "stable",
    "autoCheck": true
  },
  "logging": {
    "level": "info",
    "file": "~/.chainlesschain/logs/cli.log",
    "maxSize": "10m",
    "maxFiles": 5
  }
}
```

| 配置项              | 类型    | 默认值       | 说明                                                                  |
| ------------------- | ------- | ------------ | --------------------------------------------------------------------- |
| `edition`           | string  | `"personal"` | 版本：`personal` / `enterprise`                                       |
| `llm.provider`      | string  | `"ollama"`   | LLM 提供商：`ollama` / `openai` / `dashscope` / `deepseek` / `custom` |
| `llm.streaming`     | boolean | `true`       | 是否启用流式输出                                                      |
| `agent.planMode`    | boolean | `false`      | 默认是否启用 Plan Mode                                                |
| `agent.recallLimit` | number  | `5`          | 启动时注入的历史记忆条数上限                                          |
| `agent.parkOnExit`  | boolean | `true`       | 退出 Agent 时自动 Park 会话                                           |
| `update.channel`    | string  | `"stable"`   | 更新通道：`stable` / `beta` / `dev`                                   |
| `logging.level`     | string  | `"info"`     | 日志级别：`debug` / `info` / `warn` / `error`                         |

## 性能指标

| 操作                        | 目标   | 实际   | 状态 |
| --------------------------- | ------ | ------ | ---- |
| CLI 冷启动时间              | <300ms | ~200ms | ✅   |
| `cc doctor` 全项检查        | <2s    | ~1.5s  | ✅   |
| `cc note search` BM25 查询  | <100ms | ~60ms  | ✅   |
| `cc agent` 首次响应（流式） | <3s    | ~2.2s  | ✅   |
| `cc skill list` 四层加载    | <500ms | ~350ms | ✅   |
| `cc serve` WebSocket 启动   | <1s    | ~700ms | ✅   |
| 全部 2063 测试执行时间      | <120s  | ~95s   | ✅   |

## 相关文档

- [代理模式 (agent)](/chainlesschain/cli-agent) — Claude Code 风格 headless / REPL 代理（含 `--output-style`）
- [输出风格 (Output Styles)](/chainlesschain/output-styles) — 命名人格叠加系统提示，保留编码能力改行为/语气
- [CLI 分发系统](/chainlesschain/cli-distribution) — 分发架构与 CI/CD
- [项目初始化 (init)](/chainlesschain/cli-init) — 项目结构初始化与模板
- [多智能体协作 (cowork)](/chainlesschain/cli-cowork) — 多视角辩论、A/B 对比、代码分析
- [DID 身份 (CLI)](/chainlesschain/cli-did) — Ed25519 签名/验证
- [文件加密 (CLI)](/chainlesschain/cli-encrypt) — AES-256-GCM 加密/解密
- [RBAC 权限 (CLI)](/chainlesschain/cli-auth) — 角色与权限管理
- [DAO 治理 (CLI)](/chainlesschain/cli-dao) — 二次方投票与国库管理
- [合规管理 (CLI)](/chainlesschain/cli-compliance) — GDPR/SOC2/HIPAA/ISO27001
- [数据防泄漏 (CLI)](/chainlesschain/cli-dlp) — DLP 扫描与策略管理
- [SIEM 集成 (CLI)](/chainlesschain/cli-siem) — Splunk/ES/Azure 日志导出
- [后量子密码 (CLI)](/chainlesschain/cli-pqc) — ML-KEM/ML-DSA 密钥管理
- [Nostr 桥接 (CLI)](/chainlesschain/cli-nostr) — NIP-01 事件/密钥生成
- [Matrix 桥接 (CLI)](/chainlesschain/cli-matrix) — E2EE 消息/房间管理
- [SCIM 配置 (CLI)](/chainlesschain/cli-scim) — SCIM 2.0 用户配置
- [Terraform (CLI)](/chainlesschain/cli-terraform) — 基础设施编排
- [安全加固 (CLI)](/chainlesschain/cli-hardening) — 性能基线与审计
- [社交平台 (CLI)](/chainlesschain/cli-social) — 联系人/好友/动态/聊天
- [WebSocket 服务器 (CLI)](/chainlesschain/cli-serve) — WebSocket 远程调用全部 CLI 命令
- [CC App Server](/chainlesschain/cli-app-server) — stdio JSON-RPC 产品集成、耐久线程与审批
- [GraphRun 观测与评估](/chainlesschain/cli-team-graph) — Graph Kernel 投影、diff 和 eval gate
- [Agent SDK](/chainlesschain/agent-sdk) — TypeScript/Python 智能体接入套件

## 快速开始

使用 CLI 和浏览器面板时，在终端运行以下命令。需要桌面客户端时，另见[各平台安装](./installation)。

```bash
npm install -g chainlesschain@latest --registry https://registry.npmjs.org
cc --version
cc setup --skip-download --skip-services
cc ui
```

> **短命令别名**: 安装后可使用 `cc`、`clc` 或 `clchain` 代替 `chainlesschain`，例如 `cc setup`、`clchain start`。四个命令完全等价。

## 系统要求

- **Node.js** >= 22.12.0
- **Docker** (可选，用于后端服务)

## 安装

### 全局安装

```bash
npm install -g chainlesschain@latest --registry https://registry.npmjs.org
```

安装后提供 4 个等价命令：

| 命令             | 说明                                     |
| ---------------- | ---------------------------------------- |
| `chainlesschain` | 完整名称                                 |
| `cc`             | 最短别名，日常使用推荐                   |
| `clc`            | ChainLessChain 缩写，避免与 C 编译器冲突 |
| `clchain`        | chainlesschain 缩写，较易辨识            |

### 验证安装

```bash
chainlesschain --version   # 或 cc --version / clc --version / clchain --version
chainlesschain doctor      # 或 cc doctor
```

## 命令参考

### setup — 交互式设置向导

首次使用的交互式引导流程。

```bash
chainlesschain setup
chainlesschain setup --skip-download    # 跳过二进制下载
chainlesschain setup --skip-services    # 跳过Docker设置
```

**设置流程：**

1. 检查 Node.js 版本 (>= 22.12.0)
2. 检查 Docker 可用性（可选）
3. 选择版本：个人版 / 企业版
4. 选择 LLM 提供商：Ollama / OpenAI / DashScope / DeepSeek / 自定义
5. 配置 API Key（云端提供商）
6. 下载平台二进制文件
7. 保存配置
8. 可选启动 Docker 后端服务

### start — 启动应用

```bash
chainlesschain start                # 启动桌面应用
chainlesschain start --headless     # 仅启动后端服务（无GUI）
chainlesschain start --services     # 同时启动Docker服务
```

### stop — 停止应用

```bash
chainlesschain stop                 # 停止桌面应用
chainlesschain stop --services      # 仅停止Docker服务
chainlesschain stop --all           # 停止所有（应用 + 服务）
```

### status — 查看状态

显示桌面应用、Docker 服务和端口可用性状态。

```bash
chainlesschain status
```

**输出示例：**

```
  App Status

  ● Desktop app running (PID: 12345)
  ● Setup completed (2026-03-11T00:00:00.000Z)
    Edition: personal
    LLM: ollama (qwen2:7b)

  Docker Services

  ● ollama: running
  ● qdrant: running
  ● postgres: running

  Ports

  ● vite: 5173
  ○ signaling: 9001
  ● ollama: 11434
```

### services — Docker 服务管理

```bash
chainlesschain services up              # 启动所有服务
chainlesschain services up ollama redis  # 启动指定服务
chainlesschain services down            # 停止所有服务
chainlesschain services logs            # 查看日志
chainlesschain services logs -f         # 跟踪日志
chainlesschain services pull            # 拉取最新镜像
```

### config — 配置管理

```bash
chainlesschain config list              # 查看所有配置
chainlesschain config get llm.provider  # 获取指定值
chainlesschain config set llm.provider openai  # 设置值
chainlesschain config set llm.apiKey sk-xxx
chainlesschain config edit              # 用编辑器打开
chainlesschain config reset             # 重置为默认值
```

### update — 更新管理

```bash
chainlesschain update                   # 检查并安装更新
chainlesschain update --check           # 仅检查（不下载）
chainlesschain update --channel beta    # 使用beta通道
chainlesschain update --channel dev     # 使用dev通道
chainlesschain update --force           # 强制重新下载
```

### doctor — 环境诊断

全面检查运行环境，识别潜在问题。

```bash
chainlesschain doctor
```

**检查项：**

| 检查项         | 说明                    |
| -------------- | ----------------------- |
| Node.js        | 版本 >= 22.12.0         |
| npm            | 已安装                  |
| Docker         | 已安装（可选）          |
| Docker Compose | 已安装（可选）          |
| Git            | 已安装                  |
| 配置目录       | ~/.chainlesschain/ 存在 |
| 配置文件       | config.json 存在        |
| 桌面二进制     | 已下载                  |
| Setup 状态     | 已完成初始设置          |
| 端口状态       | 各服务端口可用性        |
| 磁盘空间       | 剩余空间充足            |

## 全局选项

```bash
chainlesschain --version    # 显示版本号
chainlesschain --help       # 显示帮助
chainlesschain --verbose    # 启用详细输出
chainlesschain --quiet      # 静默模式
```

## 配置

### 配置文件位置

```
~/.chainlesschain/config.json
```

### 配置结构

```json
{
  "setupCompleted": true,
  "completedAt": "2026-03-11T00:00:00.000Z",
  "edition": "personal",
  "llm": {
    "provider": "ollama",
    "apiKey": null,
    "baseUrl": "http://localhost:11434",
    "model": "qwen2:7b"
  },
  "enterprise": {
    "serverUrl": null,
    "apiKey": null,
    "tenantId": null
  },
  "services": {
    "autoStart": false,
    "dockerComposePath": null
  },
  "update": {
    "channel": "stable",
    "autoCheck": true
  }
}
```

### 支持的 LLM 提供商

| 提供商           | 默认模型      | 需要API Key |
| ---------------- | ------------- | ----------- |
| Ollama (本地)    | qwen2:7b      | 否          |
| OpenAI           | gpt-4o        | 是          |
| DashScope (阿里) | qwen-max      | 是          |
| DeepSeek         | deepseek-chat | 是          |
| 自定义           | —             | 是          |

## 文件结构

```
~/.chainlesschain/
├── config.json        # 配置文件
├── bin/               # 下载的二进制文件
├── state/             # 运行状态（PID文件）
├── services/          # 服务配置
├── logs/              # CLI日志
└── cache/             # 下载缓存
```

---

## Headless 模式命令

以下命令不依赖桌面 GUI，直接使用核心包运行。适用于服务器、CI/CD、容器化等无桌面环境。

| 命令                | 说明                                                                                                                                                         | 详情                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| `db`                | 数据库初始化、信息、备份、恢复                                                                                                                               | [数据库管理](./cli-db)         |
| `note`              | 笔记增删改查、版本控制、全文搜索                                                                                                                             | [笔记/知识库管理](./cli-note)  |
| `chat` / `ask`      | 交互式 AI 对话 / 单次问答                                                                                                                                    | [AI 对话](./cli-chat)          |
| `llm`               | 模型列表、7 Provider 管理、连通性测试                                                                                                                        | [LLM 管理](./cli-llm)          |
| `agent` (别名 `a`)  | Claude Code 风格代理会话，8 工具 + 146 技能 + Plan Mode；headless `-p` + `--mcp-config`/`--permission-prompt-tool`/`--include-partial-messages`/`--settings` | [代理模式](./cli-agent)        |
| `agents`            | 命名子代理（`.chainlesschain`/`.claude/agents/*.md`）— list/show/run/new                                                                                     | [代理模式](./cli-agent)        |
| `context`           | 上下文窗口占用拆分（`/context` 对标）                                                                                                                        | [代理模式](./cli-agent)        |
| `skill`             | 技能列表、搜索、运行                                                                                                                                         | [技能系统](./cli-skill)        |
| `search`            | BM25 混合搜索                                                                                                                                                | [混合搜索](./cli-search)       |
| `tokens`            | Token 用量追踪、成本分析                                                                                                                                     | [Token追踪](./cli-tokens)      |
| `memory`            | 持久记忆管理、每日笔记                                                                                                                                       | [持久记忆](./cli-memory)       |
| `session`           | 会话持久化、恢复、导出                                                                                                                                       | [会话管理](./cli-session)      |
| `import`            | 知识导入 (Markdown/Evernote/Notion/PDF)                                                                                                                      | Phase 2                        |
| `export`            | 知识导出 (Markdown/静态HTML站点)                                                                                                                             | Phase 2                        |
| `git`               | Git 集成（状态/初始化/自动提交/历史分析）                                                                                                                    | Phase 2                        |
| `mcp`               | MCP 服务器管理 (JSON-RPC 2.0 over stdio)；`add --auto-connect` 的 server 自动喂给 `cc agent`                                                                 | Phase 3                        |
| `browse`            | 浏览器自动化（页面抓取/CSS选择器/截图）                                                                                                                      | Phase 3                        |
| `instinct`          | 本能学习（偏好追踪/衰减/系统提示生成）                                                                                                                       | Phase 3                        |
| `did`               | DID 身份管理 (Ed25519 签名/验证)                                                                                                                             | [DID身份](./cli-did)           |
| `encrypt`/`decrypt` | AES-256-GCM 文件加密/解密                                                                                                                                    | [文件加密](./cli-encrypt)      |
| `auth`              | RBAC 权限引擎 (4角色/26权限范围)                                                                                                                             | [RBAC权限](./cli-auth)         |
| `audit`             | 审计日志 (8事件类型/4风险级别)                                                                                                                               | [审计日志](./cli-audit)        |
| `dao`               | DAO 治理 v2 (二次方投票/委托/国库)                                                                                                                           | [DAO治理](./cli-dao)           |
| `compliance`        | 合规管理 (GDPR/SOC2/HIPAA/ISO27001)                                                                                                                          | [合规管理](./cli-compliance)   |
| `dlp`               | 数据防泄漏 (正则扫描/策略管理)                                                                                                                               | [数据防泄漏](./cli-dlp)        |
| `siem`              | SIEM 日志导出 (Splunk/ES/Azure)                                                                                                                              | [SIEM集成](./cli-siem)         |
| `pqc`               | 后量子密码 (ML-KEM/ML-DSA/混合模式)                                                                                                                          | [后量子密码](./cli-pqc)        |
| `nostr`             | Nostr 桥接 (NIP-01/密钥生成/DID映射)                                                                                                                         | [Nostr桥接](./cli-nostr)       |
| `matrix`            | Matrix 桥接 (E2EE/房间管理)                                                                                                                                  | [Matrix桥接](./cli-matrix)     |
| `scim`              | SCIM 2.0 用户配置/连接器管理                                                                                                                                 | [SCIM配置](./cli-scim)         |
| `terraform`         | 基础设施编排 (工作区/Plan/Apply)                                                                                                                             | [Terraform](./cli-terraform)   |
| `hardening`         | 安全加固 (性能基线/回归检测/审计)                                                                                                                            | [安全加固](./cli-hardening)    |
| `social`            | 社交平台 (联系人/好友/动态/即时聊天)                                                                                                                         | [社交平台](./cli-social)       |
| `serve`             | WebSocket 服务器 (远程CLI调用/流式/认证)                                                                                                                     | [WebSocket服务器](./cli-serve) |
| `ui`                | Web 管理界面 (浏览器端/项目&全局模式)                                                                                                                        | [Web管理界面](./cli-ui)        |

> `0.166.2` 的不可变 tag `v-npm-0-166-2` 精确指向提交 [`f868e14206`](https://github.com/longfa/chainlesschain/commit/f868e142068c33d203601cddd7643fd8ad9c4ffb)。同一提交已完成 Linux、Windows、macOS CLI CI、Strict Sandbox、npm Trusted Publishing 与独立 registry 回读；TypeScript/Python Agent SDK `0.2.1` 与 Agent Protocol `0.1.1` 也已公开。真实 Agent 的消息能力通过宿主私有工具暴露，不是顶层 `cc team send` 子命令。该证据不自动覆盖 `f868e14206` 之后的 SessionMessageFabric 候选、Desktop/iOS 或签名 native。

---

## 核心包架构

Headless 命令依赖 5 个独立核心包（118 个核心包测试 + 1945 个 CLI 测试 = 2063 个测试全部通过）：

| 包名                            | 说明                 | 模块类型 | 测试数 |
| ------------------------------- | -------------------- | -------- | ------ |
| `@chainlesschain/core-env`      | 平台抽象、路径解析   | ESM      | 17     |
| `@chainlesschain/shared-logger` | 共享日志（文件轮转） | ESM      | 11     |
| `@chainlesschain/core-infra`    | DI容器、事件总线     | CJS      | 26     |
| `@chainlesschain/core-config`   | 配置管理             | CJS      | 16     |
| `@chainlesschain/core-db`       | 数据库管理           | CJS      | 48     |

---

## 与桌面应用的关系

CLI 是一个纯 JS 的轻量编排工具（约2MB），不包含原生模块。它的职责是：

- **下载管理**：从 GitHub Releases 下载平台对应的预构建二进制文件
- **配置管理**：管理 `~/.chainlesschain/config.json`，与桌面应用的配置系统兼容
- **进程管理**：通过 PID 文件管理桌面应用的启动和停止
- **服务编排**：封装 Docker Compose 命令管理后端服务

桌面应用启动后使用自己的 Electron userData 目录，CLI 的配置会被桌面应用的首次设置向导读取。

## 常见问题

### 安装后命令找不到

确保 npm 全局目录在 PATH 中：

```bash
npm config get prefix
# 将输出路径/bin 添加到 PATH
```

### 下载二进制失败

使用代理或手动下载：

```bash
# 使用代理
HTTPS_PROXY=http://proxy:port chainlesschain setup

# 手动下载后放到 ~/.chainlesschain/bin/
```

### Docker 服务启动失败

```bash
# 检查环境
chainlesschain doctor

# 查看日志
chainlesschain services logs
```

## 测试覆盖率

CLI 包包含 2009 个测试（118 核心包测试 + 1842 CLI 测试），全部通过：

| 测试类型 | 文件数 | 测试数 | 说明           |
| -------- | ------ | ------ | -------------- |
| 单元测试 | 55+    | 1500+  | 各模块功能测试 |
| 集成测试 | 5+     | 80+    | 模块间协作测试 |
| E2E 测试 | 14     | 200+   | 端到端命令测试 |

```bash
cd packages/cli
npm test                   # 运行全部 2063 测试
npm run test:unit          # 仅单元测试
npm run test:integration   # 仅集成测试
npm run test:e2e           # 仅端到端测试
```

## 使用示例

### 全新安装与首次配置

```bash
# 安装 CLI 工具
npm install -g chainlesschain

# 运行交互式设置向导（选择版本、LLM 提供商、下载二进制）
chainlesschain setup

# 启动桌面应用
chainlesschain start

# 检查所有服务状态
chainlesschain status
```

### 日常系统诊断

```bash
# 全面环境检查（Node.js、Docker、端口、磁盘等）
chainlesschain doctor

# 查看服务日志排查问题
chainlesschain services logs -f

# 更新到最新版本
chainlesschain update
```

### Headless 模式（无 GUI 服务器场景）

```bash
# 初始化数据库
chainlesschain db init

# 添加笔记并搜索
chainlesschain note add "会议纪要" -c "讨论内容..." -t "工作,会议"
chainlesschain note search "会议"

# AI 对话
chainlesschain chat --agent
```

---

## 故障排查

### 安装后命令找不到

确保 npm 全局 bin 目录在系统 PATH 中：

```bash
npm config get prefix
# 将输出路径下的 bin/ 目录添加到 PATH 环境变量
# Windows: 添加到系统环境变量 Path
# Linux/macOS: export PATH="$(npm config get prefix)/bin:$PATH"
```

### 命令执行权限不足

```bash
# Linux/macOS 权限问题
sudo chown -R $(whoami) $(npm config get prefix)/{lib/node_modules,bin,share}

# Windows 以管理员身份运行终端
```

### 下载二进制文件失败

```bash
# 使用代理下载
HTTPS_PROXY=http://proxy:port chainlesschain setup

# 或手动下载后放到配置目录
# 从 GitHub Releases 下载对应平台的二进制文件
# 放到 ~/.chainlesschain/bin/ 目录下
```

### Docker 服务无法启动

```bash
# 检查 Docker 是否运行
docker info

# 检查端口占用
chainlesschain doctor

# 查看容器日志定位错误
chainlesschain services logs
```

---

## 安全考虑

- API Key 存储在本地 `~/.chainlesschain/config.json`，建议设置文件权限 600
- 数据库支持 SQLCipher AES-256 加密（`chainlesschain encrypt db`）
- 所有操作记录审计日志，支持敏感数据自动脱敏
- 二进制下载通过 HTTPS + SHA-256 校验和验证
- 使用 Ollama 本地模型时数据完全离线

## 关键文件

- `packages/cli/bin/chainlesschain.js` — npm bin 入口（`chainlesschain`、`cc`、`clc`、`clchain` 四个命令共享此入口）
- `packages/cli/src/index.js` — Commander 命令注册（主入口）
- `packages/cli/src/commands/` — 所有命令实现（165 个命令文件，175 个 user-facing 命令）
- `packages/cli/src/lib/` — 共享库（70+ 个模块）
- `packages/cli/src/lib/cowork/` — 多智能体协作模块（5 个）
- `packages/cli/src/repl/` — 交互式 REPL（chat/agent + /cowork）
- `packages/cli/src/runtime/bootstrap.js` — 7 阶段 Headless 初始化

## 卸载

```bash
npm uninstall -g chainlesschain   # 同时移除 cc、clc、clchain 别名
rm -rf ~/.chainlesschain
```

## CLI 0.166.154 历史候选（2026-11-16）

Candidate 0.166.154 fixes the bounded recovery guard so repeated large stdout/stderr from check_shell cannot bypass the six-batch no-progress backstop. Publication requires exact-source CLI CI and Strict Sandbox matrices, Actions OIDC and public readback. The paired IDE candidates are VS Code 0.37.191 and JetBrains 0.4.206. [Release scope and status](./cli-ide-update-2026-11-16-154).

## 历史发行核对（2026-11-15）

CLI **0.166.150** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/43642085522)，准确源码的完整 CLI CI / Strict Sandbox、公开包字节及签名来源均已核验。Open VSX **0.37.189** 已公开且与正式 VSIX 一致；JetBrains **0.4.204** 已公开核验。两款插件推荐 CLI **0.166.150**。

安装 `npm i -g chainlesschain@0.166.150 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`、`cc doctor`。在 `cc setup`、`cc ui` 或 IDE「配置大模型」选择 LK 渠道；已保存渠道（含火山）的 Key 会在切回时恢复，LK 主备和协议共用 Key。账户入口可刷新动态价格、余额、Key 额度和实际 API 账单，金额单位为“算力”，与本地 Token 估算分开展示。

[本轮安装、渠道状态与使用限制](./cli-ide-update-2026-11-14-150)。桌面源码已支持加密连接历史和账户查询，PC/mobile 公开安装包仍为 **v5.0.3.145**。Microsoft Marketplace 未由本批标签发布；既有生产权限和自动晋升边界保持。

## 历史发行核对（2026-11-14）

CLI **0.166.149** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/43475425890)。准确源码 `168a3d561b5a16e9d27b060944c63b2264c99df0` 的 CLI CI **76/76**、Strict Sandbox **6/6** 全部通过，官方来源与归档验证成功，独立公开下载与正式制品逐字节一致。

安装：`npm i -g chainlesschain@0.166.149 --registry https://registry.npmjs.org`，重启宿主后运行 `cc --version`、`cc doctor`。新版本加强保留历史的原始 catalog/head 目录边界重验，持久化格式和签名保持兼容。自动晋升仍 **HOLD**，生产权限与运行时证据仍未具备，本轮没有新增模型任务验收。

Open VSX **0.37.188** 已公开并通过完整宿主门禁和公开字节回读，推荐 CLI **0.166.149**。JetBrains **0.4.203** 推荐同一 CLI，已通过完整正式门禁并上传，待商店审核及公开下载核验；当前已核验公开 JetBrains **0.4.202** 推荐 CLI **0.166.148**。Protocol **0.1.13**、Agent SDK **0.2.18**、Memory Kernel **0.1.12**、Session Core **0.3.27** 保持原版本。Microsoft Marketplace 本轮仍不发布，PC/mobile 公开版仍为 **v5.0.3.145**。见[当前安装与升级指南](./cli-ide-update-2026-11-13-149)。

## 历史公开发行（2026-11-10）

CLI **0.166.146**、Protocol **0.1.13**、Agent SDK **0.2.18** 和 Memory Kernel **0.1.12** 已通过 [GitHub Actions OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/42758119265)，公开 npm 版本已核验。发行源码为 `daafda2cf7790580467dae8ce006ceaa1285d3b4`；官方工作流已完成准确源码门禁、公开字节与来源验证、仅 registry 的子包依赖安装。Session Core 保持 **0.3.27**。

配套 Open VSX **0.37.185** 与 JetBrains **0.4.199** 均已公开核验，两端推荐 CLI **0.166.146**。VS Code 兼容编辑器可通过 Open VSX 或版本化 VSIX 安装；Microsoft Marketplace 仍未发布。PC/mobile **v5.0.3.146** 尚未完整发行，公开客户端仍为 **v5.0.3.145**；Android 内置 CLI 版本对齐和全部产品资产核验完成前，不推荐 .146 客户端下载。IDE 发布、其他平台构建成功或 Android bundle 刷新任务启动，都不等于客户端已公开。

安装公开 CLI：`npm i -g chainlesschain@0.166.146 --registry https://registry.npmjs.org`，重启 CLI / IDE 宿主后运行 `cc --version`、`cc doctor`。[11-10 安装与升级指南](./cli-ide-update-2026-11-10-146)列出渠道、准确源码和客户端限制。本次发行不扩大多语质量、完整生命周期或付费准入结论；**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留。

## 历史公开组合与主线核对（2026-11-09）

公开组合 **CLI 0.166.145 / Session Core 0.3.27 / Open VSX 0.37.181 / JetBrains 0.4.198**，两款 IDE 推荐 CLI .145。Open VSX 下载突破 **7 万+**（项目方确认）。PC/mobile 仍为 **v5.0.3.145**；源码产品 .146 与 VS Code .182 不作为已发布下载推荐。

主线 `c34a664f42` 完善模型实际输入诊断、REPL 恢复、MCP Tasks、Memory、宿主故障定位和持久计费窗口。它们按各自源码及证据范围判断，不全部归入公开 .145。CLI .145 已含 `goal transfer-to-project`；原生导入需匹配新桌面并显式确认。发行源 CLI CI **75 成功、1 跳过** / Strict Sandbox **6 成功**；文档更新不新增模型任务验收。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保留，历史 **2/4** 等成绩不合并为当前版本成绩。

[当前升级指南](./cli-ide-update-2026-11-09-145)。以下日期与版本段落保留历史范围。

> 当前核对（2026-11-06）：CLI **0.166.143**、Session Core **0.3.26** 已公开，准确提交三平台门禁、OIDC 发布及独立字节/签名来源回读均通过。Open VSX **0.37.179** 已公开且制品一致；JetBrains **0.4.196** 已获批且可下载，627 个原始 payload 文件与官方构建一致。两端均推荐 CLI `.143`；渠道状态见[升级指南](./cli-ide-update-2026-11-06-143)。本次不发布 PC/移动端。后文带日期段落保留历史范围，Microsoft Marketplace 仍未发布。

> 2026-10-18 实时核对：npm CLI **0.166.106**、Open VSX **0.37.151** 已公开，Open VSX 推荐 CLI `.106`，发行提交 `dca47fd91a`。JetBrains 当前已核验公开 **0.4.167**，仍推荐 CLI `.105`；`.168` 的公开上架与下载待核验。公开 `.105/.150/.167` 任务补测已收齐生成与独立验收各 **20/20**，新增 **6** 项候选及全流程通过；跨版本累计候选合格交付 **31/45**（普通 **26/36**、首次 **5/9**），剩余 **14** 项。`.106/.151/.168` 新轮模型补测尚未运行，累计覆盖不等于新版单轮成功率。Microsoft Marketplace 未发布。

当前安装：`npm i -g chainlesschain@0.166.143 --registry https://registry.npmjs.org`。升级后重启宿主，运行 Doctor 核对实际 CLI。详见[本轮升级指南](./cli-ide-update-2026-11-06-143)。

以下带日期的发布和验收记录为历史快照。

> 2026-10-16 当前公开版本：CLI **0.166.103**、Open VSX **0.37.148**、JetBrains **0.4.165**；两个 IDE 均推荐 CLI `.103`。Session Core **0.3.19**、Kernel **0.1.10**、PDH **0.4.65**，原生产品 **v5.0.3.140** 独立发行。正式预算 **NOT_PAID_READY**，36+9 **NOT_RUN（0/36、0/9）**。 见[升级与故障排查](./cli-ide-update-2026-10-16)。以下带日期的早期记录保留历史范围。

> 2026-10-13：CLI **0.166.100** 与 Open VSX **0.37.144** 已公开，发行源码 `6a8db627c8`，文档核对主线 `283634169a`。JetBrains **0.4.162** 已上传，公开上架与下载待核验；已核验公开 **0.4.161** 推荐 CLI `.99`。Session Core **0.3.19**、Kernel **0.1.9**、SDK **0.2.14**、PDH **0.4.64** 与产品 **v5.0.3.140** 保持独立版本。 参见[本轮升级与诊断](./cli-ide-update-2026-10-13)。正式 36+9 保持 **NOT_RUN**，完整 native review 为 **NOT_ADMITTED**，自动晋升 **HOLD**；预算 PR #436 未进入本次发行，仍为 **NOT_PAID_READY**。

> 2026-10-07 历史公开 CLI **0.166.91**（发行提交 `23afea300b`），Open VSX **0.37.136**、JetBrains **0.4.154**（IDE 发行提交 `5b78b8d828`），均推荐 CLI 0.166.91。Session Core **0.3.16**、PDH **0.4.64** 先行 OIDC 发布并下载核验。新增桌面目标/RRSI 按 `36ca503291` 主线源码范围理解，不在公开 CLI/IDE 或 v5.0.3.138 安装包内；详见[发布指南](./agent-platform-release)。
