# 快速开始

> CLI **0.166.185** 已公开并完成下载核验。配套的 Open VSX **0.37.221** 和 JetBrains **0.4.235** 的商店状态见升级指南。 [IDE 配对与安装](../chainlesschain/cli-ide-update-2026-12-12-185)

> 2026-10-16 历史公开版本：CLI **0.166.103**、Open VSX **0.37.148**、JetBrains **0.4.165**；两个 IDE 均推荐 CLI `.103`。Session Core **0.3.19**、Kernel **0.1.10**、PDH **0.4.65**，原生产品 **v5.0.3.140** 独立发行。正式预算 **NOT_PAID_READY**，36+9 **NOT_RUN（0/36、0/9）**。 见[升级与故障排查](../chainlesschain/cli-ide-update-2026-10-16)。以下带日期的早期记录保留历史范围。

> 2026-10-13 历史核对：CLI **0.166.100** 与 Open VSX **0.37.144** 已公开，发行源码 `6a8db627c8`，文档核对主线 `283634169a`。JetBrains **0.4.162** 已上传，公开上架与下载待核验；已核验公开 **0.4.161** 推荐 CLI `.99`。Session Core **0.3.19**、Kernel **0.1.9**、SDK **0.2.14**、PDH **0.4.64** 与产品 **v5.0.3.140** 保持独立版本。 参见[升级与诊断](../chainlesschain/cli-ide-update-2026-10-13)。正式 36+9 保持 **NOT_RUN**，完整 native review 为 **NOT_ADMITTED**，自动晋升 **HOLD**；预算 PR #436 未进入本次发行，仍为 **NOT_PAID_READY**。

建议先运行 CLI 与本机浏览器工作台；需要开发桌面或移动端时，再使用下方源码流程。

## 安装 CLI 与 Web 面板（推荐）

安装固定公开版本，配置自己的模型连接，然后启动本机 Web 面板：

```bash
npm i -g chainlesschain@0.166.185 --registry https://registry.npmjs.org
cc setup --skip-download --skip-services
cc ui
```

这里使用 `cc setup` 的显式跳过选项，不依赖桌面下载或 Docker 后端。按向导填写实际可访问的模型、端点和凭证，`cc ui` 地址以终端输出为准；可运行 `cc --version` 和 `cc doctor` 核对版本与环境。CLI 不等于桌面安装包，当前也不能依赖向导下载旧客户端。详见 [安装与诊断](/chainlesschain/installation) 和 [CLI 命令行工具](/chainlesschain/cli)。

## 前置要求

在开始之前，请确保您的系统已安装以下软件：

### ChainlessChain 个人AI系统

- **Node.js**: 22.12.0+ (推荐使用LTS版本)
- **Docker Desktop**: 用于运行后端服务 (PostgreSQL, Redis, Ollama等)（可选）
- **npm**: 10.0.0+ (Node.js 包管理器)

### U盾/SIMKey厂家管理系统

- **Docker Desktop**: Windows/Mac用户
- **Docker + Docker Compose**: Linux用户

## 从源码开发 ChainlessChain 个人AI系统

以下流程面向当前仓库开发构建。当前发行版本与安装方式见 [升级指南](../chainlesschain/cli-ide-update-2026-12-12-185)。

### 1. 克隆项目

```bash
# 克隆主仓库
git clone https://github.com/longfa/chainlesschain.git
cd chainlesschain
```

### 2. 安装依赖

```bash
# 安装所有依赖
npm ci --legacy-peer-deps
```

### 3. 启动后端服务

仅在需要相关服务时，从仓库根目录启动 PostgreSQL、Redis、Ollama 和 Qdrant：

```bash
docker compose -f docker-compose.yml up -d postgres redis ollama qdrant
```

用 `docker compose -f docker-compose.yml ps` 检查实际就绪状态，启动时间取决于本地环境。

### 4. 启动PC端应用

```bash
# 在项目根目录启动 desktop-app-vue 开发应用
npm run dev
```

应用会自动打开。首次启动时会进行初始化配置。

### 5. 启动移动端（可选）

#### Android

在 Android Studio 中打开 `android-app/`，按项目要求配置 SDK、Gradle 与设备后运行。详见 [Android 指南](/guide/mobile-android-usage)；这不会下载或恢复当前不可用的历史 APK。

#### iOS

在 macOS / Xcode 中打开 `ios-app/ChainlessChain.xcodeproj`，按项目要求设置签名及目标设备。详见 [iOS 指南](/guide/mobile-ios-usage)；源码构建不代表已有 App Store、TestFlight 或全设备可安装的公开 IPA。

### 6. 初始配置

首次启动时，您需要：

1. **创建或导入U盾/SIMKey**
   - 选择设备类型（U盾或SIMKey）
   - 输入激活码（如果有）
   - 设置PIN码

2. **配置AI模型**
   - 选择AI模型（Ollama、LLaMA、Qwen等）
   - 配置模型参数
   - 测试AI连接

3. **设置同步方式**
   - Git仓库URL（可选）
   - 同步频率
   - 冲突解决策略

## 安装 U盾/SIMKey厂家管理系统

### 一键启动（推荐）

#### Windows

```cmd
cd manufacturer-system
start.bat
```

#### Linux/Mac

```bash
cd manufacturer-system
chmod +x start.sh
./start.sh
```

### 访问系统

等待30秒后，访问以下地址：

- **前端管理界面**: http://localhost
- **API文档**: http://localhost:8080/api/swagger-ui.html
- **默认账号**: admin
- **默认密码**: admin123456

### 手动部署（可选）

如果您需要自定义配置，可以手动部署：

```bash
# 启动所有服务
docker-compose up -d

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f
```

## 验证安装

### ChainlessChain 系统

1. **检查后端服务**

```bash
# 从仓库根目录检查 PostgreSQL
docker compose -f docker-compose.yml exec postgres pg_isready

# 检查Redis
docker compose -f docker-compose.yml exec redis redis-cli ping

# 检查Ollama
curl http://localhost:11434/api/tags
```

2. **测试PC端功能**
   - 创建一个测试笔记
   - 使用AI问答功能
   - 测试搜索功能

3. **测试同步功能**
   - 创建Git仓库或使用现有仓库
   - 执行首次同步
   - 检查文件是否正确同步

### 厂家管理系统

1. **登录系统**
   - 访问 http://localhost
   - 使用默认账号登录
   - 查看Dashboard数据

2. **测试设备注册**
   - 进入"注册设备"页面
   - 注册一个测试设备
   - 在"设备管理"中查看

3. **测试APP上传**
   - 进入"上传APP版本"页面
   - 上传一个测试文件
   - 检查版本列表

## 常见问题

### ChainlessChain 系统

#### Q: Docker服务启动失败

**A**: 检查端口占用情况

```bash
# Windows
netstat -ano | findstr "3306"
netstat -ano | findstr "6379"
netstat -ano | findstr "11434"

# Linux/Mac
lsof -i :3306
lsof -i :6379
lsof -i :11434
```

如果端口被占用，可以在`docker-compose.yml`中修改端口映射。

#### Q: Ollama模型下载失败

**A**: 手动下载模型

```bash
# 进入Ollama容器
docker-compose exec ollama bash

# 下载模型
ollama pull llama3
ollama pull qwen
```

#### Q: PC端启动白屏

**A**: 清除缓存并重启

```bash
# 清除node_modules
rm -rf node_modules
rm -rf desktop/node_modules

# 重新安装
npm install

# 重新启动
npm run dev:desktop
```

### 厂家管理系统

#### Q: 无法访问前端页面

**A**: 检查容器状态

```bash
# 查看所有容器
docker-compose ps

# 重启前端容器
docker-compose restart frontend

# 查看日志
docker-compose logs frontend
```

#### Q: API请求401错误

**A**: 清除浏览器缓存

1. 打开浏览器开发者工具（F12）
2. Application -> Storage -> Clear site data
3. 刷新页面并重新登录

#### Q: 文件上传失败

**A**: 检查上传目录权限

```bash
# 创建上传目录
mkdir -p data/uploads

# 设置权限（Linux/Mac）
chmod 777 data/uploads

# Windows不需要设置权限
```

## 开发环境配置

### IDE推荐

- **VS Code**: 推荐安装以下插件
  - Vue Language Features (Volar)
  - ESLint
  - Prettier
  - Docker

- **IntelliJ IDEA**: 适合Java后端开发
  - Spring Boot插件
  - MyBatis插件

### 调试配置

#### VS Code调试配置 (.vscode/launch.json)

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Desktop App",
      "type": "node",
      "request": "launch",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev:desktop"],
      "console": "integratedTerminal"
    },
    {
      "name": "Attach to Chrome",
      "type": "chrome",
      "request": "attach",
      "port": 9222,
      "webRoot": "${workspaceFolder}"
    }
  ]
}
```

## 下一步

现在您已经成功安装了ChainlessChain系统，接下来可以：

- [了解系统架构](/guide/architecture) - 深入了解技术实现
- [ChainlessChain配置](/chainlesschain/configuration) - 自定义系统配置
- [厂家系统功能](/manufacturer/overview) - 学习设备管理
- [API参考](/api/introduction) - 集成开发

## 获取帮助

如果遇到问题，可以通过以下方式获取帮助：

- 📖 [查看完整文档](/)
- 🐛 [报告问题](https://github.com/longfa/chainlesschain/issues)
- 💬 [加入社区讨论](https://community.chainlesschain.com)
- 📧 **邮箱**: zhanglongfa@chainlesschain.com
- 📞 **电话**: 400-1068-687

---

**祝您使用愉快！**

## 历史附录：规范章节补全（v5.0.2.34）

以下保留旧版本命令、性能与架构记录，不能作为当前安装推荐或本轮验收成绩；请以本页顶部 CLI / Web 流程和当前安装指南为准。

> 为对齐项目用户文档标准结构，下列章节补齐若干未在正文中单独列出的视角。已在正文覆盖的章节在此段仅作简述并标注 `见上文` 指引。

### 1. 概述

本附录以快速上手视角补齐所有标准章节：从安装路径、环境变量、常用命令，到测试、故障排除、性能指标等维度做一站式摘要。主体安装步骤见上文。

### 2. 核心特性

- 三端独立安装路径（Desktop / CLI / Android）
- Docker Compose 一键起依赖（Ollama / Qdrant / Postgres / Redis）
- `.chainlesschain/config.json` 统一配置目录
- `cc doctor` 自检命令快速定位环境问题

### 3. 系统架构

见 [系统架构](/guide/architecture)。快速上手时只需关心：前端（desktop / cli）+ 后端（docker compose 服务）+ AI（Ollama / Qdrant）三组件均可本地启动。

### 4. 系统定位

面向"**最快 15 分钟上手**"：新用户先跑通 CLI 的 `cc chat` 或桌面端 `npm run dev`，再按需启用后端 / AI / P2P。

### 5. 核心功能

| 路径     | 命令                                               |
| -------- | -------------------------------------------------- |
| 全局 CLI | `npm i -g chainlesschain`                          |
| 桌面版   | `cd desktop-app-vue && npm install && npm run dev` |
| 后端依赖 | `docker-compose up -d`                             |
| CLI 测试 | `cd packages/cli && npm test`                      |
| 自检     | `cc doctor`                                        |

### 6. 技术架构

见 [技术栈](/guide/tech-stack)。首次安装关键依赖：Node ≥ 22.12.0、Docker（Desktop / Engine）、可选 Java 17 + Python 3.10+（自建后端）。

### 7. 系统特点

- **零配置优先**：不填环境变量也能跑基础对话（本地 Ollama + SQLite）
- **环境变量覆盖**：所有默认都可被 `.env` / `config.json` 覆盖
- **Docker 可选**：最小可用仅需 Node + 本地 Ollama
- **跨平台**：Windows / macOS / Linux 都走相同命令（U-Key 仅 Windows 原生）

### 8. 应用场景

- 新用户试用：CLI `cc chat` 一条命令
- 开发者：`npm run dev` + DevTools
- 运维：`docker-compose up -d` + 观察 `docker logs`
- 企业员工：拿到 `.ccprofile` 后自动切换 LLM / 品牌

### 9. 竞品对比

| 维度           | ChainlessChain         | Ollama 裸用 | Open WebUI |
| -------------- | ---------------------- | ----------- | ---------- |
| 全栈一键起     | ✅ `docker-compose up` | ⚠️ 仅推理   | ⚠️ 仅 UI   |
| CLI + 桌面双端 | ✅                     | ❌          | ❌         |
| 环境自检       | ✅ `cc doctor`         | ❌          | ❌         |
| 企业下发配置   | ✅ Profile / MDM       | ❌          | ❌         |

### 10. 配置参考

```bash
# 关键环境变量（.env 或 shell）
OLLAMA_HOST=http://localhost:11434
QDRANT_HOST=http://localhost:6333
DB_HOST=localhost:5432
REDIS_HOST=localhost:6379
```

主配置文件位置：

```
# Windows
%APPDATA%/chainlesschain-desktop-vue/.chainlesschain/config.json

# macOS
~/Library/Application Support/chainlesschain-desktop-vue/.chainlesschain/config.json

# Linux
~/.config/chainlesschain-desktop-vue/.chainlesschain/config.json
```

### 11. 性能指标

- `npm install`（桌面端首次）：3–8min（视网络）
- 桌面冷启动：≈ 2.4s
- `cc --help`：< 300ms
- `docker-compose up -d`（已拉镜像）：< 10s

### 12. 测试覆盖

- 累计 **14,800+** 测试
- 首次安装后运行 `cc test` 或 `npx vitest run tests/unit/` 抽查
- CI：`.github/workflows/test.yml`

### 13. 安全考虑

- 首次运行会生成 DID 与本地密钥；请备份 `.chainlesschain/` 目录
- U-Key（Windows）可显著提升私钥安全；非 Windows 走 simulation 模式
- 不要把 `.env` 与生产密钥提交到 Git

### 14. 故障排除

- **`npm install` 卡 electron 下载**：设置 `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`
- **Docker 起不来**：`docker info` 检查 Docker Desktop 已启动
- **Ollama 无响应**：`curl http://localhost:11434/api/tags`
- **Qdrant 端口占用**：改 `docker-compose.yml` 的 6333 映射
- **`cc` 命令未找到**：`npm i -g chainlesschain` 后重开终端

### 15. 关键文件

```
.env.example                    # 环境变量样例
docker-compose.yml              # 基础设施编排
desktop-app-vue/package.json    # 桌面版入口
packages/cli/package.json       # CLI 入口
.chainlesschain/config.json     # 用户主配置
.chainlesschain/rules.md        # 项目规则（优先级 > CLAUDE.md）
```

### 16. 使用示例

```bash
# 一键基础栈
npm i -g chainlesschain
cc doctor         # 自检
cc chat "你好"     # 本地对话

# 完整桌面开发
git clone <repo>
cd chainlesschain
docker-compose up -d
cd desktop-app-vue && npm install && npm run dev
```

### 17. 相关文档

- [系统简介](/guide/introduction)
- [系统架构](/guide/architecture)
- [技术栈](/guide/tech-stack)
- [桌面版 V6 对话壳](/guide/desktop-v6-shell)
- [合规与威胁情报](/guide/compliance-threat-intel)
- [去中心化社交协议](/guide/social-protocols)
- [系统设计主文档](/design/)
