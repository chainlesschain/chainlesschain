# CLI 0.166.190 草稿校验与文件诊断

CLI **0.166.190**、Open VSX **0.37.226** 和 JetBrains **0.4.240** 来自同一发布提交。[发布源码 `bdba779cf3`](https://github.com/chainlesschain/chainlesschain/commit/bdba779cf3644753250d4c46a2368df1488cf6f9) · [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-17-190.html)

## 文件读取与导入

读取守卫保留显式行范围、下一页游标和交付所需的搜索证据。对支持的 JS 相对命名导入，写入后的诊断会复用目标模块较早的完整授权读取，按当前文件状态确认导出证据。部分读取、文件变更或无法静态判断的语法会留下未核对记录。写入拒绝由对应工具调用的结果报告。[读取守卫](https://github.com/chainlesschain/chainlesschain/blob/bdba779cf3644753250d4c46a2368df1488cf6f9/packages/cli/src/lib/read-file-loop-guard.js) · [导入诊断实现](https://github.com/chainlesschain/chainlesschain/blob/bdba779cf3644753250d4c46a2368df1488cf6f9/packages/cli/src/lib/file-import-diagnostics.js)

## 草稿预检

在启用签名预检的 VERIFY01 任务中，检查结果绑定到对应的文件内容。草稿修改后，交付前会重新核对，给模型的反馈使用当前版本的检查状态。标量相等断言的诊断保留带符号的零和非有限数，便于定位计价计算偏差。独立验收检查最终交付。[草稿恢复实现](https://github.com/chainlesschain/chainlesschain/blob/bdba779cf3644753250d4c46a2368df1488cf6f9/packages/cli/src/lib/native-delivery-recovery.js) · [预检诊断实现](https://github.com/chainlesschain/chainlesschain/blob/bdba779cf3644753250d4c46a2368df1488cf6f9/packages/cli/src/lib/native-candidate-execution-preflight.js)

## 发布与验收

Linux 和 Windows 上的 CLI CI 与 CLI Strict Sandbox 均通过，npm 发布凭据记录了 macOS 延期。IDE 发布执行了完整平台检查，JetBrains 验证覆盖 Windows、Linux 和 macOS 上的 2024.2 与 2025.2 六个宿主。[发布门禁](https://github.com/chainlesschain/chainlesschain/actions/runs/49998879009/artifacts/17089884149) · [三渠道下载核验](https://github.com/longfa/chainlesschain/blob/3f5491ef090b20759470b64c3cb09fbadc5bb453/docs/research/cli/evidence/release190-public/publication.json)

原 VERIFY01 候选共通过 40/45。五项后续任务分两组构建通过独立验收，修复收入本版。[逐项回执](https://github.com/longfa/chainlesschain/blob/3f5491ef090b20759470b64c3cb09fbadc5bb453/docs/research/cli-ide/implementation/cli-ide-codex-claude-progress-2026-12-16.md#五项独立复测和共用运行时修复)

自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。[上一版运行时设计](./release-runtime-update-2026-12-17-189)
