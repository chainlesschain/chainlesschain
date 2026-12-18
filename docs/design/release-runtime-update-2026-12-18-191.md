# CLI 0.166.191 Windows 写入恢复与草稿诊断

配套版本为 Open VSX **0.37.227** 和 JetBrains **0.4.241**。 [发布源码](https://github.com/chainlesschain/chainlesschain/commit/0ad3cbaa61e3212a8160daf178c73042b2cdbbd0) · [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-18-191.html)

## 文件写入

Windows 并发使用文件时可能短暂拒绝原子替换。写入重试复核目标路径与已确认的文件身份，取消或目标变化会中止，并清理临时文件。相对导入检查使用写入结果和该次运行已获授权的读取证据。 [CLI 实现](https://github.com/chainlesschain/chainlesschain/blob/0ad3cbaa61e3212a8160daf178c73042b2cdbbd0/packages/cli/src/runtime/agent-core.js)

## 草稿预检

已启用签名预检的 VERIFY01 任务按草稿摘要绑定结果。判定会保留已识别的规范化条目摘要错误及有界的数字比较，供 CLI 和 IDE 反馈。独立验收执行最终交付和行为对照，按实际结果计分。 [预检实现](https://github.com/chainlesschain/chainlesschain/blob/0ad3cbaa61e3212a8160daf178c73042b2cdbbd0/packages/cli/src/lib/native-candidate-execution-preflight.js) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17159488870)

## 发布证据

CLI CI 和 CLI Strict Sandbox 的 Linux、Windows、macOS 均已通过。npm 使用 GitHub Actions OIDC 发布并验证公开归档、来源签名和依赖安装。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [npm 发布凭据](https://github.com/chainlesschain/chainlesschain/actions/runs/50210625422)
