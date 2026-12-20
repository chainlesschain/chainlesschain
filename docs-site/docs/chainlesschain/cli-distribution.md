# CLI 分发系统

<!-- current-public-release -->

> v5.0.1 新增

## 概述

通过 npm 安装 CLI 后，可用命令行或 Web 面板，也可按需下载桌面应用。请使用 Node.js 22.12.0 或更高版本及 npm 10 或更高版本。

## 核心特性

- 📦 **安装 CLI**：运行 `npm install -g chainlesschain@latest`，再用 `cc --version` 确认实际版本。
- 🔽 **按需下载二进制**: 从 GitHub Releases 按平台自动下载 Electron 预构建包
- ⚙️ **配置兼容**: `~/.chainlesschain/config.json` 与桌面应用 `unified-config-manager.js` 完全兼容
- 🔒 **安全机制**: 下载停滞超时和长度检查 + HTTPS 传输 + PID 文件防重复启动
- 🚀 **CI/CD 自动发布**: 正式发行标签触发 GitHub Actions 发布检查

## 系统架构

```
┌──────────────────────────────────────────────┐
│           CLI 分发系统                         │
│                                              │
│  npm registry (chainlesschain     )          │
│       │                                      │
│       ▼                                      │
│  ┌──────────────────────────────────────┐    │
│  │  CLI npm 包                          │    │
│  │  commander | inquirer | chalk | ora  │    │
│  └──────────────────┬───────────────────┘    │
│       ┌─────────────┼─────────────┐          │
│       ▼             ▼             ▼          │
│  ┌─────────┐  ┌──────────┐  ┌─────────┐    │
│  │ setup   │  │ start/   │  │ config  │    │
│  │ 向导    │  │ stop     │  │ doctor  │    │
│  └────┬────┘  └──────────┘  └─────────┘    │
│       │                                      │
│       ▼                                      │
│  GitHub Releases (平台二进制 100MB+)         │
│  Win(.zip) | Mac(.zip) | Linux(.zip)        │
└──────────────────────────────────────────────┘
```

## 架构概览

```
npm registry (chainlesschain)
       │
       ▼
  CLI 包
       │
       ├── setup 向导
       │     └── 下载平台二进制 ← GitHub Releases
       │
       ├── 进程管理 (start/stop/status)
       ├── Docker 服务编排 (services)
       ├── 配置管理 (config)
       └── 环境诊断 (doctor)
```

## 核心设计

### 运行依赖 {#纯-js-无原生依赖}

CLI 通过 Commander 解析命令，使用 `@inquirer/prompts` 提供交互式提示。依赖包括 `koffi` 和可选的 `better-sqlite3`、`node-pty`。如果安装原生模块失败，请先核对平台架构、Node.js 版本和安装日志。可运行 `npm view chainlesschain@latest dependencies optionalDependencies` 查询当前清单。

### 按需下载二进制

只用 CLI 与 Web 面板时，运行 `cc setup --skip-download --skip-services` 跳过桌面应用下载及服务启动。需要桌面应用时，下载器按下列平台和架构查找 GitHub Releases 中的 ZIP 文件。若没有匹配项，可查看[安装指南](./installation)中的独立安装包。

| 平台    | 文件名包含的平台和架构     |
| ------- | -------------------------- |
| Windows | `win32`、`x64`             |
| macOS   | `darwin`、`x64` 或 `arm64` |
| Linux   | `linux`、`x64`             |

### 配置兼容

CLI 的配置保存在 `~/.chainlesschain/config.json`，与桌面应用的 `unified-config-manager.js` 完全兼容。桌面应用启动时会读取 CLI 写入的配置。

## 包结构

```
packages/cli/
├── bin/
│   └── chainlesschain.js      # npm bin 入口
├── src/
│   ├── index.js                # Commander 注册
│   ├── commands/               # 桌面管理命令示例
│   │   ├── setup.js
│   │   ├── start.js
│   │   ├── stop.js
│   │   ├── status.js
│   │   ├── services.js
│   │   ├── config.js
│   │   ├── update.js
│   │   └── doctor.js
│   └── lib/                    # 共享库
│       ├── platform.js         # 平台检测
│       ├── paths.js            # 路径管理
│       ├── downloader.js       # 下载与解压
│       ├── process-manager.js  # PID 进程管理
│       ├── service-manager.js  # Docker 编排
│       ├── config-manager.js   # 配置读写
│       ├── version-checker.js  # 版本检查
│       ├── logger.js           # 日志
│       ├── prompts.js          # 交互提示
│       └── checksum.js         # 完整性校验
├── package.json
└── __tests__/
    ├── unit/
    ├── integration/
    └── e2e/
```

## CI/CD 自动发布

GitHub Actions 在正式发行时核对 CLI CI 和 CLI Strict Sandbox 的记录。验证通过后，使用 npm 可信发布（OIDC）上传制品。

发布后用户只需 `npm install -g chainlesschain` 即可获取最新版本。

## 安全机制

- **下载完整性**：响应含有效的 `Content-Length` 时，下载器核对实际字节数。
- **HTTPS 传输**: 所有下载通过 HTTPS 进行
- **代理支持**: 支持 `HTTPS_PROXY` 环境变量
- **PID 文件**: 进程管理使用 PID 文件防止重复启动

## 配置参考

```bash
npm install -g chainlesschain
chainlesschain setup
chainlesschain start
chainlesschain stop
chainlesschain status
chainlesschain update
HTTPS_PROXY=<proxy-url> chainlesschain setup
```

## 性能指标

安装耗时受平台、网络和原生依赖影响。通过 `npm view chainlesschain@latest dist.unpackedSize` 可查询当前 CLI 包解压后的字节数，另需预留依赖和桌面安装包的空间。

## 测试覆盖率

下载器和校验工具的测试分别见 `packages/cli/__tests__/unit/downloader.test.js` 和 `packages/cli/__tests__/unit/checksum.test.js`。

## 使用流程

```bash
# 1. 安装
npm install -g chainlesschain

# 2. 首次设置（交互式）
chainlesschain setup

# 3. 启动
chainlesschain start

# 4. 检查状态
chainlesschain status

# 5. 更新
chainlesschain update
```

详细命令参考请查看 [CLI 命令行工具](/chainlesschain/cli)。

## 关键文件

- `packages/cli/bin/chainlesschain.js` — npm bin 入口
- `packages/cli/src/index.js` — Commander 命令注册
- `packages/cli/src/lib/downloader.js` — 平台二进制下载与解压
- `packages/cli/src/lib/checksum.js` — SHA-256 完整性校验
- `.github/workflows/npm-publish.yml` — CI/CD 发布流水线

## 使用示例

### 场景 1：全新安装 CLI

```bash
npm install -g chainlesschain
chainlesschain --version
chainlesschain doctor
```

全局安装 CLI 后检查版本，运行环境诊断确认 Node.js、npm 等依赖是否满足要求。

### 场景 2：首次设置桌面应用

```bash
chainlesschain setup
chainlesschain start
chainlesschain status
```

运行交互式设置向导下载平台二进制文件，启动桌面应用并检查运行状态。

### 场景 3：检查更新与代理下载

```bash
chainlesschain update
HTTPS_PROXY=http://proxy:8080 chainlesschain setup
```

检查 CLI 和桌面应用是否有新版本。在公司网络环境下通过代理下载二进制文件。

## 故障排查

| 问题                      | 解决方案                                                       |
| ------------------------- | -------------------------------------------------------------- |
| `npm install -g` 权限不足 | 使用 Node.js 版本管理器安装到用户可写目录                      |
| 安装后命令找不到          | 确认 `npm config get prefix` 路径在 PATH 中                    |
| 下载二进制文件失败        | 使用代理：`HTTPS_PROXY=http://proxy:port chainlesschain setup` |
| 校验和验证失败            | 网络传输可能损坏，删除缓存重新下载                             |

## 安全考虑

### 二进制校验

下载长时间无进度或收到的字节数与声明不符时，下载器会报错。此路径不自动比对 SHA-256。若发行页提供校验值，手动下载安装包后请在运行前核对，出现不一致时停止安装。

### 供应链安全

使用官方 npm registry，核对包名、版本和来源证明。源码构建时使用仓库锁文件安装依赖。

### npm Provenance

- **CI/CD 来源证明**: 发布流水线（`.github/workflows/npm-publish.yml`）在 GitHub Actions 中执行，支持 npm provenance 签名，用户可验证包确实从官方仓库构建发布
- **发布触发条件**：正式流程由推送 `v-npm-*` 标签触发，手动运行仅作演练。
- **PID 文件防冲突**: 进程管理使用 PID 文件防止重复启动，避免多实例运行导致的安全隐患

## 相关文档

- [CLI 命令行工具](./cli) — 完整命令参考
- [配置说明](./configuration) — 配置文件格式
