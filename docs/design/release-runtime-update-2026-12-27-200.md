# CLI 0.166.200 与双 IDE 的计价、读取和交付恢复设计

## 运行时职责

| 环节         | 实现与边界                                                                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 请求计价     | 自定义阈值按完整提示长度匹配，计入缓存读取。聚合时传入费率表保留分界；先聚合再计价时最多保留每组 64 种输入长度小计，缺少明细且无法确定档位时报告未定价。 |
| 文件读取     | 恢复读取可在授权范围内返回 80 行及后续游标，继续执行固定版本、授权和暂停检查。                                                                           |
| 草稿检查     | 占位提醒与实际保存预检通过独立事件计数；长时间审阅后保存新稿时复检，结束前核对最新保存版本。                                                             |
| 工具与上下文 | 每轮工具提示来自实际选用工具；后续轮次压缩保留紧邻前一工具轮次的请求与响应。                                                                             |
| 审批与提问   | 输入流关闭后，新注册的审批立即拒绝、阻塞提问返回 `USER_TIMEOUT`，记录 `stdin-closed`；迟到许可不跨轮转移。                                               |
| IDE 与图片   | VS Code 合并延迟快照时保留用户编辑，通过字段身份恢复选项；图像回读检测同尺寸字节变更。                                                                   |

## 触发与回放

自定义费率阈值为 100 时，两条请求的未缓存输入为 39、41，缓存读取均为 60，输出均为 10。修复前正序为 0.000332 美元、倒序为 0.000824 美元；修复后两种顺序均为 0.000580 美元。原始输入通过隔离真实 JSONL 会话复放，两个会话合计 0.001160 美元。

Windows CLI 输入关闭后注册的交互原来会等待定时器；修复后即刻完成。JetBrains 原流中模型已执行文件工具却报告没有工具，修复后通过原入口复测。VS Code 长审阅的占位提醒曾与实际预检混计，修复后独立记录两种事件，保留原验收收据。

## VERIFY01 与发行边界

冻结 `d0492cec29` 候选原始 36+9 首稿 27/44，一修 37/44，二修 40/44，三修 41/44（93.18%），1 项待定。首次修正的外部中断不消耗修正次数。四个问题样本随后由不同候选提供独立通过收据，工程回放与原轮独立判定分别记录。

CLI **0.166.200** 与 Open VSX **0.37.236** 已公开发布，精确发行来源为 `c9f4da25fe3840b3b25bc7e12b297961b13dad28`。CLI CI 与 Strict Sandbox Linux、Windows 门禁通过，macOS 容量延后。JetBrains **0.4.250** 的六个原生宿主测试通过，构建发布 smoke test 失败，Marketplace 公开版仍为 **0.4.248**。Microsoft Marketplace 暂缓。自动晋级状态保持 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。

[计价、恢复与原始任务复测](https://github.com/longfa/chainlesschain/blob/c9f4da25fe/docs/research/cli-ide/implementation/verify01-targeted-replay-2026-12-27.md) · [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/52111472141) · [Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/52111477326) · [npm 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/52122802965) · [Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/52126234986) · [JetBrains 发布作业](https://github.com/chainlesschain/chainlesschain/actions/runs/52126235165)

[安装与使用](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-27-200.html)
