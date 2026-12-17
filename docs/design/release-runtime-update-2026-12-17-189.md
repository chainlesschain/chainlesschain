# CLI 0.166.189 大文件续读与 IDE 状态恢复

CLI **0.166.189** 配套 Open VSX **0.37.225** 和 JetBrains **0.4.239**。两个插件均已公开，可直接下载。CLI 发布源码为 [`b0216bfcc0`](https://github.com/chainlesschain/chainlesschain/commit/b0216bfcc0ffd8c64280f40137a6dd7a63ba6132)，配套插件源码为 [`4333b054b8`](https://github.com/chainlesschain/chainlesschain/commit/4333b054b84c31123c3d822ab3e522c304bb66d8)。 [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-17-189.html)

## 读取与搜索

多个读取或搜索请求共享本批输出预算。超出单页范围时，工具保留下一页游标。上下文压缩优先保留最近一批工具调用及结果，后续读取仍受文件版本、编码和原授权范围约束。UTF-16LE 文件只支持读取，编辑前需要另存为 UTF-8。

## 会话恢复

Web 聊天和 Cowork 用请求标识核对断线前的提交。宿主确认接收后，界面仍要等待本轮回答完成。未确认送达时保留草稿，由用户核对后重发。

VS Code 查询 LK 账户时核对保存的连接与模型，避免显示旧请求的结果。JetBrains 将服务商失败诊断与回答分开显示。会话列表成功读取后会推迟下一次定时刷新，手动刷新和操作前的权限校验照常执行。

## 发布与验收

CLI CI 和 CLI Strict Sandbox 的 Linux 与 Windows 检查全部通过，macOS 检查因托管容量不足延后，延期项已记入 npm 发布凭据。 [门禁记录](https://github.com/chainlesschain/chainlesschain/actions/runs/49934269356/artifacts/17060918833) · [npm 回读](https://github.com/chainlesschain/chainlesschain/actions/runs/49934269356/artifacts/17062388026)

此前的 VERIFY01 候选包经修正和补测后累计通过 40/45 项，包括 31 项维护任务和全部 9 项首次安装任务。该成绩保留在原候选包上。后续测试中，4 项在同一组新包上通过，第 5 项在另一组新包上通过。相关修复留到下一版，不能合并为同一版本的 45/45。 [此前候选包的验收记录](https://github.com/longfa/chainlesschain/blob/a760aa77d02e5ecb3e62a5a7c2fca36781cdc277/docs/research/cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-16.md)

付费就绪、原生准入和自动晋升状态保持 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。

[上一版运行时设计](./release-runtime-update-2026-12-15-188) · [商店状态](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-17-189.html)
