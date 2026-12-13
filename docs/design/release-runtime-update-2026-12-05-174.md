# CLI 0.166.174 冷启动与 IDE 输入回执

CLI 0.166.174、Open VSX 0.37.210 和 JetBrains 0.4.222 已公开，两个 IDE 插件均推荐该 CLI。 [npm](https://www.npmjs.com/package/chainlesschain/v/0.166.174) · [Open VSX](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.210) · [JetBrains 下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1232330)

CLI 启动时只读取当前模型的密钥。VS Code 能恢复审批模式切换，并区分输入排队、已接收和待确认。

CLI 复用同一启动配置来处理模型默认值、视觉模型、备用模型和定价。Windows 隔离实验中，模拟密钥存储延迟时，Agent 就绪前的读取次数从 16 次降为 1 次。

旧 Agent 确认退出后，VS Code 解除审批模式切换阻塞。缺少输入回执时，插件在 30 秒后查询那条输入的持久记录。核验期间保留草稿，确认接收后显示正在等待响应。JetBrains 的 Gradle 构建对 Maven Central HTTP 429 使用有界退避。

CLI 发布时校验已签名的 Agent SDK 0.2.18，重新构建的压缩包与 npm 下载完全一致。两个 IDE 使用对应的公开 CLI。使用 /model 可为下一轮选择模型。 两套 npm 门禁的 Linux、Windows 作业通过，发布凭证记录了因托管容量暂缓的 macOS 作业。

公开 CLI 0.166.174 的 VERIFY01 严格通过 **35/45**，其中常规任务 **30/36**，独立首次运行 **5/9**。与 0.166.171 相比，实际系统、架构和入口均一致的 35 项中，通过数由 **20/35** 增至 **29/35**。未通过的 10 项中，8 项涉及候选测试，1 项发生在 Windows 宿主清理阶段，1 项因供应商响应流中断。 [逐项结果与宿主对照](https://github.com/longfa/chainlesschain/blob/0e1c7df0ae023d5b739754643a26a89ad4343679/docs/research/cli/verify01-lk-public174-20261205/README.md)

测评执行源码为 `90968d7e62317ecbca80bb59202530967866fcb6`，冻结项目为 `a4ad6c7274bcb2e52260e0808785e1ea71c616af`。 付费就绪状态为 NOT_PAID_READY，原生准入为 NOT_ADMITTED，自动晋升为 HOLD。

CLI **0.166.175**、VS Code **0.37.211** 和 JetBrains **0.4.223** 是提交 `c0883f9ee59a9176b72e297e6b5316810f7d7bb1` 的源码候选。候选改动涵盖交付前测试检查、宿主清理和用量未确认时的错误提示。 [候选变更与验证范围](https://github.com/longfa/chainlesschain/blob/c0883f9ee59a9176b72e297e6b5316810f7d7bb1/docs/research/cli/verify01-lk-public174-20261205/next-release.md) · [候选打包工作流](https://github.com/longfa/chainlesschain/actions/runs/47460933488)

0.166.172 在 SDK 源码身份核验时停止。下一轮打发布标签前，先核对拟复用 npm 包与已签名来源的包目录 Git 树，再核对新包的发布仓库和版本。 [失败步骤](https://github.com/longfa/chainlesschain/actions/runs/47261989807/job/144820371537)

0.166.173 在发布 SDK 0.2.19 时收到 npm `ENEEDAUTH`。对比发现两个 SDK 归档的运行文件一致。0.166.174 将 SDK 源码目录恢复到 0.2.18 的签名提交，并验证重建包与 npm 下载逐字节一致。CLI CI 首轮的 Windows Git 检查点用例超过了测试时限。针对性本地复测和同一发布提交的 GitHub 重跑均通过。 [SDK 发布日志](https://github.com/longfa/chainlesschain/actions/runs/47341258661) · [CLI CI 重跑](https://github.com/longfa/chainlesschain/actions/runs/47357411916/attempts/2)

[npm OIDC 发布](https://github.com/longfa/chainlesschain/actions/runs/47381593989) · [npm 独立回读](https://github.com/longfa/chainlesschain/actions/runs/47388437284) · [Open VSX 发布](https://github.com/longfa/chainlesschain/actions/runs/47389000658) · [JetBrains 发布](https://github.com/longfa/chainlesschain/actions/runs/47389255253) · [发布凭证](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release174-public/publication.json)
