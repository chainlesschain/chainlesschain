# CLI 0.166.168：计价、任务诊断与 IDE 配对

## 概述

CLI **0.166.168**、Open VSX **0.37.204** 和 JetBrains **0.4.217** 均已公开。两个插件都推荐该 CLI。运行 `npm i -g chainlesschain@0.166.168 --registry https://registry.npmjs.org` 安装，重启聊天宿主后执行 `cc --version` 和 `cc doctor`。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.168) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.204) · [JetBrains](https://plugins.jetbrains.com/plugin/32208-chainlesschain-ide/versions)

CLI 发布提交为 `53c6bf14167284cf51ebbdd8cf69ae9701bfb914`。仓库核对了它与已测提交 `74a9ea88a71fe6b02fb65a3f762f0ac956d1e1db` 之间的差异，产品文件逐字节一致。复用的 Linux 和 Windows 测试分片以及三平台 Strict Sandbox 已通过。CLI CI 的 macOS 容量取消项和未执行的后置 CLI 验收记录在发布凭证中。公开归档和签名来源通过独立回读。 [npm 回读](https://github.com/longfa/chainlesschain/actions/runs/46706850424)

## 核心特性

- 未知的版本化 Seed 模型家族不再落入旧家族价格兜底；没有明确价格时保留未知状态，用户明确配置的价格继续有效。
- CLI 任务记录实际模型响应长度、工具调用和可区分的终态失败原因，保留可用的用量证据。
- 显式配置的原生验证会话可在文件未交付时有界续跑，并在 IDE 重启前保留候选文件证据；原有工具范围、文件范围、验收和请求额度继续生效。
- VS Code 保留现有交互流程，JetBrains 配对新 CLI。
- 交互终端先显示 Starting，输入与关闭处理器安装完成后才显示 Ready，防止就绪提示出现后的首条输入丢失。

## 系统架构

CLI 在实际模型响应边界记录尺寸摘要，在同一个任务循环中核对文件是否真正交付；显式启用恢复策略的验证会话最多续跑一次，并继续消耗原有轮次和请求额度。JetBrains 在重启之前保存候选文件证据；独立验收仍检查交付范围、终态及行为变异。发行顺序为上游子包、CLI、IDE 插件，每一步都要求公开包回读后才进入下游。

CLI 与 JetBrains 的显式验证会话在剩余模型轮次不多于两轮时请求一次收尾，接近物理请求上限时也保留有界收尾机制。模型仍须实际写入文件并返回合法终态；忽略收尾提示或耗尽原额度时继续失败，不把提示本身算作完成。

## 使用示例

安装已公开的 CLI 版本。

```bash
npm i -g chainlesschain@0.166.168 --registry https://registry.npmjs.org
cc --version
cc doctor
```

然后升级对应 IDE 插件并重启聊天宿主。在 Doctor 中核对实际 CLI 路径和版本。插件上传成功与商店审核、公开下载是不同阶段，安装前以公开渠道的版本及配对信息为准。

在聊天中用 `/model` 选择模型；需要常规工具确认时使用 `/normal`。这些已有操作继续适用，验证专用的交付恢复策略不改变普通会话的默认配置。

## 配置参考

一般用户无需开启验证专用恢复配置。验证活动通过已绑定软件包和源码的 package-set 显式声明 `nativeDeliveryRecovery`；该设置不改变普通会话默认行为，也不扩张工具或文件权限。升级 IDE 后使用 Doctor 核对其推荐 CLI 与实际运行版本。

## 性能指标

本轮没有新增吞吐、响应延迟或费用基准。模型输出摘要分别记录 Unicode 字符数、UTF-8 文本字节数、工具参数字节数与调用数量；这些指标不等同于 token 数或账单。一次有界续跑和接近预算时收尾均不增加既有执行额度。

## 测试覆盖

已完成的本地修复回归、候选验证及原生触发样本记录在 [改进与验收清单](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/verify01-cli-and-ide-plugin-improvements.md)。指定五项行为变异各有独立通过尝试，首装自检通过，JetBrains 的检查点与重启通过。同次模型生成的预览断言仍记为失败。两个 IDE 的正式发布工作流均通过，含 macOS 宿主检查。CLI 的测试范围及三个公开制品的回读结果见发布凭证。 [发布凭证](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release168-public/publication.json)

恢复源码的 92 项 Node 检查及 251 项 Vitest 检查通过；修复修订清单路径校验后，完整本地原生预检 181 项通过。已安装 Actions 候选包的受控接口测试覆盖首装自检、一次续跑后交付及持续未交付仍失败。当前 v3 CLI168 的实际 Windows 安装包另通过四项受控集成回归：一次续跑后交付、持续未交付仍失败、原三轮预算内收尾成功，以及忽略收尾仍严格耗尽失败。安装后的 18 项源码摘要及零模型请求的版本/帮助自检均通过。这些本地结果不能替代最终发行提交的 Actions 矩阵或真实模型样本。

后续 CLI 收尾修复的 12 项恢复测试及 181 项原生预检通过，包括在原三轮预算内实际完成的 headless 正例，以及忽略收尾仍在原上限失败的负例。原 verify19 的 v2 尝试虽通过候选及变异验收，生成阶段仍因轮数耗尽失败；重新构建并绑定新运行时后的独立尝试 46445024351 在 34 次完整记账请求后自然结束，通过 21 项基线、3 项候选测试与取消变异检查。该次没有触发临近预算提示，原 v2 失败继续保留。

交互启动竞态另经真实 ConPTY 受控复现：旧实现提前显示 Ready 后首轮输入丢失；修复后同一四步流程通过，原 120 秒上限不变。新增真实 PTY 回归和 194 项相关本地测试通过，准确修复提交为 `74a9ea88a71fe6b02fb65a3f762f0ac956d1e1db`；最终发行采用公开回读和已记录的测试证据。

## 安全考虑

发布限制仍为 **NOT_PAID_READY**、**NOT_ADMITTED** 和自动晋级 **HOLD**。候选快照拒绝越界、链接别名、超大文件与凭据内容；失败时明确记录原因。尺寸摘要不保存模型正文或工具参数内容。此轮不发布移动端或桌面客户端。

## 故障排查

| 现象                         | 检查方式                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------- |
| 升级后仍显示旧 CLI           | 用 `cc --version` 和 Doctor 核对实际可执行文件路径，重启聊天宿主。                  |
| 商店尚无目标插件版本         | 检查对应渠道的公开版本及配对信息，等待审核与下载验证完成。                          |
| 原生任务没有交付文件         | 核对交付清单、恢复事件、工具统计和独立验收收据；未变更文件仍判定失败。              |
| JetBrains 预算耗尽且无法重启 | 检查 `budget-exhausted-without-checkpoint` 与重启前候选快照，不将缺失终态视为成功。 |
| 终端协议失败                 | 查看区分后的噪声、缺少结果、多结果或错误结果失败码，并保留原始日志。                |

## 关键文件

- `packages/cli/src/lib/native-delivery-recovery.js`：同一循环内的交付核对与有界恢复。
- `packages/cli/src/lib/eval/stream-terminal.js`：终态验证与可区分诊断。
- `packages/cli/scripts/verify01-native-task-campaign.mjs`：首装自检与原生任务执行。
- `packages/jetbrains-plugin/scripts/verify01-native-task-adapter.mjs`：重启前候选快照和失败归因。
- `.github/workflows/npm-publish.yml`、`.github/workflows/ide-extensions.yml`：正式发行与下游前置核验。

## 相关文档

- [安装指南](./installation) · [IDE 插件](./ide-plugin)
- [上一轮公开发行说明](./cli-ide-update-2026-11-29-167)
- [改进与验收清单](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/verify01-cli-and-ide-plugin-improvements.md)
- [发行准备 PR](https://github.com/longfa/chainlesschain/pull/55)
