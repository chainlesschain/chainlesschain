# CLI 0.166.190 草稿校验与文件诊断

CLI **0.166.190** 配套 Open VSX **0.37.226** 和 JetBrains **0.4.240**。两个插件均已公开，可直接下载。 源码为 [`bdba779cf3`](https://github.com/chainlesschain/chainlesschain/commit/bdba779cf3644753250d4c46a2368df1488cf6f9)。[用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-17-190.html)

## 文件读取与导入

读取范围跨上下文压缩保留。完整读取可用于判断模块是否导出所请求的名称。交付阶段保留搜索证据，并将写入拒绝与发起该操作的调用对应。

## 草稿预检

保存后的草稿变更需要重新预检。检查结果绑定到草稿版本。标量失败诊断保留带符号的零和非有限数，帮助定位计价计算的偏差。

## 发布与验收

Linux 和 Windows 上的 CLI CI 与 CLI Strict Sandbox 均通过。npm 发布凭据记录了 macOS 宿主延期。 [发布门禁](https://github.com/chainlesschain/chainlesschain/actions/runs/49998879009/artifacts/17089884149) · [npm 回读](https://github.com/chainlesschain/chainlesschain/actions/runs/49998879009/artifacts/17091112592)

五项后续任务均已通过独立验收。本版包含对应修复。原 VERIFY01 候选包保留 40/45，后续通过回执对应两组构建。 [验收记录](https://github.com/longfa/chainlesschain/blob/0817ef3a6de56a5eac102d4efb180570f252b511/docs/research/cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-16.md)

自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。[上一版运行时设计](./release-runtime-update-2026-12-17-189)
