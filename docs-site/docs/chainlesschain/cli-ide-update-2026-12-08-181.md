# CLI 0.166.181 与 IDE 插件升级

## 概述

CLI **0.166.181**、Open VSX **0.37.217** 和 JetBrains **0.4.231** 均已公开并完成下载核验。两个插件都推荐 CLI **0.166.181**。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.181) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.217) · [JetBrains](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1233689)

## 使用示例

```bash
npm i -g chainlesschain@0.166.181 --registry https://registry.npmjs.org
cc --version
cc doctor
```

重启 IDE，再核对插件启动的 CLI 版本。

## 核心特性

- CLI 按已知 GPT-5 小版本匹配费率，未知小版本显示为未定价。
- VS Code 状态栏区分请求的审批模式与 CLI 已确认的生效模式，并分别显示自动审批、计划模式和免提示模式。
- JetBrains 状态栏悬停时会解释 CLI 已确认的审批模式及其规则。

## 系统架构

CLI 根据有效策略处理工具审批。两款插件使用 CLI 返回的审批状态更新界面。启用本轮 VERIFY01 恢复策略时，Linux 上的测试候选可以提前执行预检。最后一轮的无工具总结要求候选通过本地预检，并核对候选文件摘要。[运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-08-181.html)

## 配置参考

可通过 `llm.pricing` 配置模型费率覆盖。VERIFY01 使用服务商的上下文限制，本轮每项最多 40 个模型轮次和 48 次物理请求，每次最多输出 10,240 token。

## 性能指标

上轮耗尽 40 轮的 `verify-06` 和 `verify-33`，本轮均在第 39 次物理请求完成交付。`verify-06` 通过独立验收。`verify-33` 的用例遗漏了多附件累计上限，未通过独立验收。[逐项结果](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-candidate181-20261207)

## 测试覆盖

使用相同产品代码的候选包在 VERIFY01 通过 30/45，普通任务 27/36，独立首次运行 3/9。计划在 macOS 上执行的 15 项改在 Linux 和 Windows 上运行。CLI 的精确发布提交通过 Linux 和 Windows 门禁，npm 发布凭证记录了因 runner 容量延后的 macOS 检查。两款插件分别通过了各自的 Linux、Windows 和 macOS 发布检查。[验收报告](https://github.com/longfa/chainlesschain/tree/main/docs/research/cli/verify01-lk-candidate181-20261207) · [发布凭证](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release181-public/publication.json)

## 安全考虑

计划模式阻止写工具。免提示模式会直接拒绝需要审批的请求。发行状态为 `NOT_PAID_READY`、`NOT_ADMITTED`，自动晋升状态为 `HOLD`。

## 故障排查

如果 `cc --version` 显示了其他程序，请运行 `chainlesschain --version` 并核对 npm 全局可执行目录。重启 IDE 后，使用 `cc doctor` 确认插件找到的 CLI 路径和版本。

## 关键文件

- `packages/cli/src/lib/llm-pricing.js` 匹配模型费率。
- `packages/cli/src/lib/native-delivery-recovery.js` 定义候选交付恢复策略。
- VS Code 的 `status-bar.js` 和 JetBrains 的 `StatusBarText.java` 生成各自的审批状态提示。

## 相关文档

- [CLI 安装与初始化](./cli-setup)
- [IDE 插件使用说明](./ide-plugin)
- [发布凭证](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release181-public/publication.json)
