# CLI 0.166.167：恢复范围与可中断读取设计

## 代码与发行基线

2026-11-29 核对主线 `e4d59aea1483b9cfb6fa203e15014288e886af5a`。文档检查点、CLI 发布提交与 IDE 发布提交分别记录，避免把后续文档合并当作制品来源。

| 渠道              | 状态与配对                                                                        | 制品来源                                   |
| ----------------- | --------------------------------------------------------------------------------- | ------------------------------------------ |
| CLI 0.166.167     | npm 已公开，OIDC 发布及独立回读成功                                               | `d50c557204cd0a390037f81129ef99beccd0a67c` |
| Open VSX 0.37.203 | 已公开，推荐 CLI 0.166.167                                                        | `c1748d7362235e04e0117ea325a4f3f8af67dc11` |
| JetBrains 0.4.216 | 已审核公开，推荐 CLI 0.166.166                                                    | `b5b5a6aac952fb0f976728863b35e0aa4c247380` |
| JetBrains 0.4.217 | 源码候选，推荐 CLI 0.166.167，尚未发布                                            | `c1748d7362235e04e0117ea325a4f3f8af67dc11` |
| 原生客户端        | v5.0.3.145 为最后已核验历史版本，旧下载源不可用；源码 v5.0.3.146 不代表公开安装包 | 不新增客户端发行                           |

全屏终端、`/model`、Esc 和原有授权约定继续适用。

## Git 变更到行为的映射

| 提交                       | 变更及作用范围                                                           |
| -------------------------- | ------------------------------------------------------------------------ |
| `19a0f9185d`               | 持久化执行范围并在恢复时比较，CLI 0.166.167 已包含。                     |
| `61776e57e1`               | 将 Agent 的交互问题交回终端，避免挂起的问题丢失。                        |
| `8312cabd01`、`564ed3c3b4` | 有界、可取消读取；路径授权纳入同一个读取期限。                           |
| `e44bfe7215`               | 保留历史 MCP 错误详情。                                                  |
| `fd26347c6f`               | JetBrains 历史加载错误详情，属于未发布 0.4.217。                         |
| `d50c557204`               | 修正 macOS 测试夹具真实路径，三平台发布门禁复跑成功。                    |
| `863e5a4405`               | VERIFY01 活动选择 LK gpt-6.2-sol，不新增任务验收，也不修改全局默认模型。 |

## 会话执行范围

`packages/cli/src/lib/session-execution-scope.js` 记录宿主、规范工作区路径及设备/inode、额外根目录、隔离级别和网络范围。恢复前重新采集并比较：宿主/工作区变化、额外根目录扩大或隔离削弱时拒绝自动续跑；更严格的范围按限制继续。

用户看到 `CC_SESSION_EXECUTION_SCOPE_CHANGED` 后，应回原工作区，或检查差异后使用 `--resume-in-current-workspace` 显式确认。保存状态与聊天投影不授予执行权限，不自动恢复执行中的副作用。

## 授权与读取共用期限

`packages/cli/src/lib/read-file-page.js` 将路径授权与 I/O 纳入同一 10 秒期限，接受调用者 AbortSignal。普通文件上限 8 MiB，最多两个未结束读取任务；检查文件身份以及读取前后状态，避免替换或修改后返回混杂内容。

超时返回 `CC_READ_FILE_TIMEOUT`。底层 I/O 未必立即结束：名额仍被占用，直到真实任务结束；迟到的文件描述符被关闭，部分读取结果不缓存。该策略限制后台积压，不能等同于操作系统级强制中止。阈值是资源保护策略，不是性能基准。

## 终端、历史与 IDE 恢复

CLI 交互问题回到当前终端，保存的错误保留细节。Open VSX 0.37.203 包含保存历史、待回答问题、未完成 MCP 调用的恢复和错误阶段展示。JetBrains 0.4.216 按自己的发布提交描述；0.4.217 的新增历史错误修复只作为候选说明。

恢复时先核对工具真实结果，再决定重试。不得从历史显示文本推导工具已成功，也不得自动重放具有副作用的未完成调用。

## 门禁与公开制品证据

CLI 精确发布提交的 [CLI CI 75/75](https://github.com/longfa/chainlesschain/actions/runs/46212661724) 与 [Strict Sandbox 6/6](https://github.com/longfa/chainlesschain/actions/runs/46212661646) 覆盖三种操作系统。[OIDC 发布](https://github.com/longfa/chainlesschain/actions/runs/46220283123) 在首次上传后的 npm 传播延迟消退后重试通过；[独立回读](https://github.com/longfa/chainlesschain/actions/runs/46222395221) 核对公开包、来源与字节。

[Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/46210595677) 的公开 VSIX SHA-256 为 `d7ba0c191528c9078bbed5b33fedaf132bd766b3d6a94acfadafdcb57514466a`，与正式构建字节一致。

[JetBrains 0.4.216 正式构建](https://github.com/longfa/chainlesschain/actions/runs/46054329426) 与公开 updateId **1229477** 已回读：634 个包内条目（递归检查 JAR）内容一致。Marketplace ZIP 容器字节不同，不能宣称原始 ZIP 字节相同。

## 模型目录与验收边界

LK 主地址 `https://api.vv666.ai`，备用 `https://api.lk666.ai`；OpenAI 兼容默认模型仍为 `gpt-6.1-sol`。离线目录共 205 项，对话 89、图像 26、视频 83、音频 7；目录与账户权限、真实生成验收分开。

本轮没有新增 36+9 模型任务结果。Sol 原冻结项目 41/45、跨版本累计 45/45、独立四项复验 2/4 分开保留。**NOT_PAID_READY / NOT_ADMITTED / HOLD** 不变，生产权限关闭；没有新增原生安装包、付费就绪或业务效果证明。

## 文档与部署

本文源文件位于 `docs/design/`，同步到用户文档与设计站，避免手改生成副本。三站同一已提交快照构建，部署通过 SHA-256、页面标记、源提交清单与原子切换校验，保留上一个站点备份。先验证线上部署，再合并文档 PR。

[用户升级与故障排查](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-11-29-167.html) · [公开回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release167-public/publication.json) · [当前运行时总览](./cli-runtime-current)
