# CLI 0.166.182 运行时更新

CLI **0.166.182**、Open VSX **0.37.218** 和 JetBrains **0.4.232** 均已公开并完成下载核验。两个插件都推荐 CLI **0.166.182**。 [发行证据](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release182-public/publication.json)

## LK 请求重试与任务进度

连接未建立，或 LK 明确返回 HTTP 503、529 时，请求层以 60 秒为默认间隔重新发起当前模型请求。`CC_LK_RETRY_SECONDS=20` 改为 20 秒。更长的服务端 `Retry-After` 优先。取消信号同时停止等待和重试。进入重试时保存当前任务进度和已确认的工具结果，服务恢复后继续当前模型步骤。已发送但中途断开的流式请求保留失败阶段和可核实用量，由后续恢复判断已落盘结果。 [LK 配置与事件](https://github.com/longfa/chainlesschain/blob/main/docs/configuration/lk-api-channel.md) · [运行时提交](https://github.com/longfa/chainlesschain/commit/27fe76cf72)

## 读取停滞和上下文压缩

读取内容未进入模型上下文时，运行时基于文件版本请求更短的片段。停止判定基于连续多轮没有任务进展，单个文件的交付失败不会终止仍在推进的任务。自动压缩保留有效替换并跳过不会改变上下文的情况。四个项目的 66 份实际会话账本中，1,402 条压缩记录有 205 条产出与输入相同，累计约 26.4 MiB。Windows 会跳过继承 PATH 中不可用的根目录，保留显式命令目录校验。 [运行时修复](https://github.com/longfa/chainlesschain/commit/27fe76cf72) · [压缩及恢复回归](https://github.com/longfa/chainlesschain/commit/1ca0bf1604)

## SSH 部署目标

部署任务分别从现有脚本、SSH 别名或运行清单解析服务器账号、端口和应用，以及用户要求的公开域名。SSH 校验已知服务器主机身份并以批处理模式执行。部署后通过指定域名检查应用或版本；服务器执行失败和域名验证失败分别记录。 [SSH 提交及回归](https://github.com/longfa/chainlesschain/commit/077aa2c364)

## 主线任务资料恢复与检索

主线 `2370a82ce3` 在既有 `.chainlesschain/sessions/<id>/` 会话目录保留经校验的任务检查点，通过 `WORKLOG.md` 查看任务证据。恢复或交接时优先返回命中当前任务的文件证据，将路径、行范围和版本作为引用，必要时再读取原文件。恢复资料只进入首次需要它的模型请求。主线仍按 `.182` 标记软件版本，公开 npm 包对应 `1ca0bf1604`，本节行为从 `2370a82ce3` 开始。

四个项目共有 76 份工作记录，127 次已知文件路径回放从按近期记录选取的 78 次命中提高到 127 次。证据投影中位耗时 1.21 毫秒。另在 66 份会话账本中发现 13 次把恢复上下文重复写入用户历史，涉及 125,195 字节。回放覆盖已知路径查询，与语义检索和模型端总耗时的评估范围不同。 [任务记录提交](https://github.com/longfa/chainlesschain/commit/2370a82ce3)

## 验证与发布

精确发布提交的 CLI CI 和 Strict Sandbox 通过 Linux、Windows。npm 凭证记录因运行器容量延后的 macOS 检查。两个 IDE 的三平台宿主测试通过。上一轮 VERIFY01 为 30/45，本次复查失败样本并修复可复现问题，保留 LK 请求和 Gradle 限流的失效阶段。本次未重跑付费 45 项全量评测。发行状态为 `NOT_PAID_READY`、`NOT_ADMITTED`、`HOLD`。 [用户升级说明](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-09-182.html) · [VERIFY01 证据](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-candidate181-20261207)
