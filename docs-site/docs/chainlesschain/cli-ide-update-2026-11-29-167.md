# CLI 0.166.167：会话恢复、读取超时与 IDE 配对

## 概述

2026-11-29 按主线 `e4d59aea1483b9cfb6fa203e15014288e886af5a` 和公开制品核对。CLI **0.166.167** 与 Open VSX **0.37.203** 已公开，后者推荐 CLI **0.166.167**。JetBrains **0.4.216** 已审核上架，推荐 CLI **0.166.166**；源码 **0.4.217** 推荐 CLI **0.166.167**，仍是未发布候选。请按渠道选择配套版本。

本轮重点是恢复会话时核对执行范围、让读取操作可超时/取消，以及保留历史工具错误信息。原有全屏终端、`/model` 和 Esc 操作继续可用。

## 核心特性

- 保存会话绑定宿主、工作区及文件身份、额外根目录、沙箱与网络范围。恢复时重新核对，扩大范围或削弱隔离需要显式确认。
- 文件读取的路径授权与 I/O 共用 10 秒期限，支持调用者取消；普通文件读取最多 8 MiB，同时最多保留两个读取任务。
- CLI 将交互问题交回终端；配套 Open VSX 改善保存历史、待回答问题和未完成 MCP 调用的恢复与错误展示。
- JetBrains 历史加载错误详情的进一步修复属于 **0.4.217 源码候选**，不能当作已公开 0.4.216 的能力。

## 系统架构

恢复流程是“读取保存状态 → 比较执行范围 → 拒绝、限制或显式确认 → 继续会话”。读取流程是“同一截止时间 → 路径授权 → 文件身份检查 → 有界读取 → 返回或超时”。超时后的底层系统调用可能稍后结束；读取名额会保留到实际结束，迟到的文件描述符会关闭，不把部分结果写入缓存。

## 使用示例

```bash
npm i -g chainlesschain@0.166.167 --registry https://registry.npmjs.org
cc --version
cc doctor
cc agent
cc session list
cc agent --help
```

安装后应显示 `0.166.167`。升级 IDE 后重启宿主并运行 Doctor，核对实际 CLI 路径。在全屏终端中用 `/model` 选择下一轮模型；Esc 关闭模型选择器或中断当前轮次。

## 配置参考

优先从原工作区恢复。若出现 `CC_SESSION_EXECUTION_SCOPE_CHANGED`，先检查当前宿主、目录和权限；确认确实需要改用当前工作区后，再按 `cc agent --help` 使用 `--resume-in-current-workspace`。不要为消除提示而盲目扩大授权。

LK 主地址为 `https://api.vv666.ai`，手动备用地址为 `https://api.lk666.ai`，OpenAI 兼容连接使用 `/v1`。默认模型仍为 `gpt-6.1-sol`。离线目录共 **205** 项，其中对话 **89** 项、图像 26、视频 83、音频 7；目录收录不等于账户可用。VERIFY01 活动改用 `gpt-6.2-sol` 是测试配置变更，不代表全局默认模型变更。

## 性能指标

普通文件上限 8 MiB、授权与读取共享 10 秒、最多两个未结束读取任务是保护阈值，不是吞吐或延迟基准。本轮没有新增模型速度、费用或 36+9 任务验收结果。

## 测试覆盖

CLI 发布源 `d50c557204cd0a390037f81129ef99beccd0a67c` 的 [CLI CI](https://github.com/longfa/chainlesschain/actions/runs/46212661724) 全部 75 项和 [CLI Strict Sandbox](https://github.com/longfa/chainlesschain/actions/runs/46212661646) 全部 6 项通过，覆盖 Linux、Windows、macOS。macOS `/var` 与 `/private/var` 真实路径差异导致的测试夹具问题已修复并重跑。

[OIDC 发布](https://github.com/longfa/chainlesschain/actions/runs/46220283123) 与 [独立公开回读](https://github.com/longfa/chainlesschain/actions/runs/46222395221) 均成功。首次上传后 npm 元数据与 tarball 的传播不同步；等待公开文件可取后重试 Actions 发布验证，没有切换到本地或 token 发布。

## 安全考虑

恢复记录不自动授予旧会话权限。超时与取消不保证底层系统调用立即停止，也不撤销已经完成的工具副作用。恢复前核对实际文件、日志和工具结果。

**NOT_PAID_READY / NOT_ADMITTED / HOLD** 保持；生产权限仍关闭，本轮没有原生客户端新发行。最后已核验的客户端历史版本为 **v5.0.3.145**，旧下载源暂不可用；源码版本 **v5.0.3.146** 不等于可下载安装包。Sol 原冻结项目 41/45、跨版本累计 45/45、独立四项复验 2/4 分属不同证据范围。

## 故障排查

| 现象                                 | 处理                                                                       |
| ------------------------------------ | -------------------------------------------------------------------------- |
| `CC_READ_FILE_TIMEOUT`               | 缩小读取范围，检查磁盘或网络文件系统；确认授权耗时也包含在 10 秒预算内。   |
| `CC_SESSION_EXECUTION_SCOPE_CHANGED` | 回到原工作区，或审阅范围变化后显式确认当前工作区。                         |
| 运行的仍是旧 CLI                     | 运行 `chainlesschain --version` 和 Doctor，检查 npm 全局路径，重启 IDE。   |
| 历史中有未完成工具                   | 核对真实结果，处理终端待回答问题；不要仅凭历史文本重复执行有副作用的操作。 |
| JetBrains 找不到 0.4.217             | 当前公开版是 0.4.216，候选尚未发布；使用对应 CLI 0.166.166。               |

## 关键文件

- `packages/cli/src/lib/session-execution-scope.js`：恢复范围比较。
- `packages/cli/src/lib/read-file-page.js`：读取大小、期限、取消与文件身份检查。
- `packages/cli/src/lib/mcp-client.js`：历史错误信息保留。
- `packages/vscode-extension/`、`packages/jetbrains-plugin/`：各自的宿主恢复行为与发布版本。

## 相关文档

- [安装指南](./installation) · [Agent 输入与恢复](./agent-input-and-recovery) · [IDE 插件](./ide-plugin)
- [运行时设计与 Git 证据](https://design.chainlesschain.com/release-runtime-update-2026-11-29-167.html)
- [公开发行回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release167-public/publication.json)
- [JetBrains 0.4.216 下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1229477) · [其正式构建](https://github.com/longfa/chainlesschain/actions/runs/46054329426)
