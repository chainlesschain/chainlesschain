# CLI 0.166.176 候选测试预检

CLI **0.166.176**、Open VSX **0.37.212** 和 JetBrains **0.4.224** 已公开。两个插件都推荐 CLI 0.166.176。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.176) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.212) · [JetBrains 下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233021)

显式启用 VERIFY01 时，CLI 先从声明的交付文件识别 CommonJS Vitest 加载错误。配置隔离环境的 Linux 宿主先用锁文件准备冻结项目，再复制摘要已核对的候选测试。候选步骤用固定镜像、断网容器和只读工作区执行。

回执只携带诊断代码、声明的相对路径、可用的行号和受限的字面值差异。CLI 与两款 IDE 共用一次补交机会，原有写入范围、模型回合和供应商请求上限继续适用。独立验收仍用冻结实现和行为对照给出严格结果。

0.166.175 的 36+9 首次严格通过 **28/45**，独立首次运行通过 **7/9**。0.166.176 的付费预发布评测严格通过 **28/45**，其中独立首次运行通过 **3/9**。离线预检识别 10 个回退样本中的 9 个。 [触发样本及离线回放](https://github.com/longfa/chainlesschain/blob/e8d73d54d98e7d77b46ba70e6332f370d7657f33/docs/research/cli/verify01-lk-public175-20261205/next-release.md)

两套 CLI 发布门禁均在相同提交上通过 Linux 和 Windows 检查。npm 发布凭证记录了 CLI CI、CLI Strict Sandbox 因 runner 容量延后的 macOS 检查。 [npm 发布](https://github.com/longfa/chainlesschain/actions/runs/47615983497) · [npm 独立读回](https://github.com/longfa/chainlesschain/actions/runs/47617510558) · [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/47617724935) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/47617823564)

发行限制为 `NOT_PAID_READY`、`NOT_ADMITTED` 和自动晋升 `HOLD`。 [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-06-176.html)

## 下一版依赖维护

CLI 0.166.176 的公开 npm 依赖树仍包含四个已弃用的包。下一版可评估以下依赖迁移。

- `prebuild-install@7.1.3` 由普通和加密 SQLite 原生模块引入。评估维护中的构建方式，并验证 Linux、Windows 和 macOS 的安装与数据库重开。
- `node-domexception@1.0.0` 经 `webdav → node-fetch → fetch-blob` 引入。评估 WebDAV 依赖升级，并验证认证、上传、下载和中断场景。
- `@chainsafe/libp2p-yamux@8.0.1` 和 `@chainsafe/libp2p-gossipsub@14.1.2` 由 `core-mtc` 引入。评估迁移到对应的 `@libp2p` 包，并验证新旧节点互通、流多路复用和消息传递。
