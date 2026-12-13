# CLI 0.166.184 与 IDE 配套更新

## 概述

CLI **0.166.184** 已在 npm 公开。注册表下载与 GitHub 的发布制品字节一致，独立回读核验了签名溯源和依赖版本。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.184) · [OIDC 发布](https://github.com/longfa/chainlesschain/actions/runs/48595130896) · [独立回读](https://github.com/longfa/chainlesschain/actions/runs/48621284916)

| 渠道                  | 配套版本   | 当前状态                                                                                                   |
| --------------------- | ---------- | ---------------------------------------------------------------------------------------------------------- |
| Open VSX              | `0.37.220` | [已公开并完成下载核验](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.220)          |
| JetBrains Marketplace | `0.4.234`  | [已上传，等待公开上架](https://github.com/longfa/chainlesschain/actions/runs/48621593942/job/149480464760) |

两款配套插件都推荐 CLI `0.166.184`。Open VSX 的公开 VSIX 与发布制品字节一致。JetBrains 插件已上传，商店公开列表暂未显示 `0.4.234`。上一版公开 JetBrains 插件的下载地址见 [0.166.183 升级指南](./cli-ide-update-2026-12-10-183)。 [Open VSX 下载核验](https://github.com/longfa/chainlesschain/actions/runs/48621594559/job/149443126645) · [JetBrains 商店回读](https://github.com/longfa/chainlesschain/actions/runs/48621593942/job/149484139329)

## 使用示例

```sh
npm i -g chainlesschain@0.166.184 --registry https://registry.npmjs.org
chainlesschain --version
chainlesschain doctor
```

安装后重启正在调用 CLI 的编辑器或终端。`chainlesschain doctor` 可核对实际使用的 CLI 路径和版本。

## 核心特性

用户未配置候补模型时，CLI Agent 会优先尝试同系列、同档位且协议兼容的近邻版本。例如，`gpt-6.2-sol` 不可用时优先尝试 `gpt-6.1-sol`。切换仅作用于当前任务，宿主会显示所尝试的模型。

## 系统架构

CLI Agent 依据内置 LK 目录排列候补。同一任务的下一次模型请求使用选中的候补，并以独立记录保存请求和实际用量，供 CLI 与 IDE 查看。

## 配置参考

通过 `--fallback-model` 或 `llm.fallbackModels` 指定候补模型顺序。自动选择沿用当前 LK 地址、协议和凭据。若要启用独立的备用地址重试，在宿主进程配置 `CC_LK_BACKUP_API_KEY`。 [LK 配置](https://github.com/longfa/chainlesschain/blob/main/docs/configuration/lk-api-channel.md)

## 性能指标

12 月 10 日的 VERIFY01 原批次 45 项中有 16 项通过独立验收。定向复跑按样本去重后累计通过 36 项，部分 macOS 计划样本使用了 Windows 或 Linux 替代宿主。 [VERIFY01 记录](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/verify01-lk-candidate184-20261210/README.md)

## 测试覆盖

CLI 和 IDE 标签绑定提交 `f50dda1a2b4ac543755a0fe43dc0ffd621a0005d`。Linux 和 Windows 的 CLI CI 和 Strict Sandbox 均通过。npm 门禁回执记录因运行器容量延后的 macOS 作业。发布状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/48592981522) · [Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/48592992196) · [npm 门禁回执](https://github.com/longfa/chainlesschain/actions/runs/48595130896/artifacts/16439558333)

## 安全考虑

请求一旦收到部分输出、工具调用片段或用量，客户端会提示手动选择候补，避免重放已经开始交付的请求。失败尝试的未知用量会保留在记录中。

## 故障排查

如果宿主仍显示旧版本，重启编辑器后使用 `chainlesschain doctor` 核对可执行文件路径。如果 LK 拒绝鉴权或提示额度不足，按供应商错误核对当前账户的凭据和额度。

## 关键文件

[CLI 模型请求循环](https://github.com/longfa/chainlesschain/blob/f50dda1a2b4ac543755a0fe43dc0ffd621a0005d/packages/cli/src/runtime/agent-core.js) · [LK 候补选择](https://github.com/longfa/chainlesschain/blob/f50dda1a2b4ac543755a0fe43dc0ffd621a0005d/packages/cli/src/lib/llm-channel-presets.js)

## 相关文档

[安装指南](./installation) · [配置 CLI](./cli-setup) · [IDE 插件](./ide-plugin)
