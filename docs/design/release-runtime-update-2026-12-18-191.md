# CLI 0.166.191 Windows 写入恢复与草稿诊断

配套版本为 Open VSX **0.37.227** 和 JetBrains **0.4.241**。 [发布源码](https://github.com/chainlesschain/chainlesschain/commit/0ad3cbaa61e3212a8160daf178c73042b2cdbbd0) · [升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-18-191.html)

## 文件写入

Windows 并发使用文件时可能短暂拒绝原子替换。写入重试复核目标路径与已确认的文件身份，取消或目标变化会中止，并清理临时文件。相对导入检查使用写入结果和该次运行已获授权的读取证据。 [CLI 实现](https://github.com/chainlesschain/chainlesschain/blob/0ad3cbaa61e3212a8160daf178c73042b2cdbbd0/packages/cli/src/runtime/agent-core.js)

## 草稿预检

已启用签名预检的 VERIFY01 任务按草稿摘要绑定结果。判定会保留已识别的规范化条目摘要错误及有界的数字比较，供 CLI 和 IDE 反馈。独立验收执行最终交付和行为对照，按实际结果计分。 [预检实现](https://github.com/chainlesschain/chainlesschain/blob/0ad3cbaa61e3212a8160daf178c73042b2cdbbd0/packages/cli/src/lib/native-candidate-execution-preflight.js) · [独立验收](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17159488870)

## 发布证据

CLI CI 和 CLI Strict Sandbox 的 Linux、Windows、macOS 均已通过。npm 使用 GitHub Actions OIDC 发布并验证公开归档、来源签名和依赖安装。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [npm 发布凭据](https://github.com/chainlesschain/chainlesschain/actions/runs/50210625422)

IDE 门禁覆盖三个操作系统。JetBrains 对 IntelliJ 2024.2 和 2025.2 分别执行真实会话、恢复和停止测试。公开安装包已核对。 [Open VSX](https://github.com/chainlesschain/chainlesschain/actions/runs/50213775909) · [JetBrains](https://github.com/chainlesschain/chainlesschain/actions/runs/50213776127)

## 后续候选

后续提交 `0785ec6a58` 将 Vitest 的导入不可调用和来源摘要格式错误映射为 CLI 与 IDE 可识别的诊断，并保留金额近似比较和真假断言的差异。`99f0493269` 保存了冻结源码回放与费率单位说明，下一轮独立验收用于测量首轮表现。 [后续代码](https://github.com/longfa/chainlesschain/commit/0785ec6a5809377de1795e1e3e1bdbf331dc1faa) · [新一轮 36+9](https://github.com/longfa/chainlesschain/actions/runs/50214438289)
