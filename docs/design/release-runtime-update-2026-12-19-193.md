# CLI 0.166.193、IDE 配对和桌面发行设计

CLI **0.166.193**、Open VSX **0.37.229** 和 JetBrains **0.4.243** 的发行源码为 `0b6134d0c07a497120f62da1dea2e02c5fe8766d`。CLI CI 和 CLI Strict Sandbox 在同一提交上通过 Linux、Windows 和 macOS 门禁。13 个 CLI 子包的公开版本与精确依赖一致，继续使用已发布归档。 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50428937162) · [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50428937141) · [npm 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50438030909)

## VERIFY01 验收反馈和修正规则

Vitest 的原始差异显示 `Toppings` 和 `Confirmed` 互换。旧格式化逻辑丢掉了中间的 `Confirmed`，回执只剩两行同名的 `Toppings`。CLI、VS Code 和 JetBrains 复用的检查器现在保留差异行附近的上下文。用旧交付回放时，报告显示位置互换，独立检查仍按原断言拒绝该交付。

题面同时明确 `rewind` 的截断位置与历史上界，以及结构化表单的模式、显示顺序和枚举控件。每个修订保留原题面与原验收回执，并同步到对应的首次安装样本。三个第 23 版定向样本首轮通过 **2/3**，首轮修正新增 **0/1**，第二轮修正新增 **1/1**，累计 **3/3**。两个 Windows 原生入口的隔离预检报告 `unsupported-host`。 [原生验收和工程回放](https://github.com/longfa/chainlesschain/blob/1cb770ce3ca8cd880875dc5db57c8530e066eeb1/docs/research/cli/evidence/verify01-errata22-preflight-review.md)

新 36+9 评估需要单独授权，默认关闭。评估沿用供应商上下文上限，保留每次调用的用量、错误和各轮回执。同一原生入口收到上一份已验草稿和对应反馈，最多修正三次，通过即停止。基础设施和供应商中断单独重试并排除计分。发布工作流未发起完整 36+9，自动晋升仍为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。

## JetBrains 宿主性能验收

发布首轮的 macOS IntelliJ 2025.2 检查测得 `needs_input` 可见耗时 P95 为 2,128 毫秒，门限为 2,000 毫秒。对照上版，预览、执行和执行后的观察阶段均变慢。同一提交在同一镜像的另一台宿主重跑，100 个样本的 P95 为 1,309 毫秒，完整实机检查通过。两次结果保留用于分析宿主间波动。主线已修复失败时缺少组合验收回执的问题，门限及失败判定照常执行。 [测量记录](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release193-public/jetbrains-workbench-sla-attempt1.json)

## 桌面安装包

桌面 **v5.0.3.147** 的来源为 `1fb18134dddf9b60b10ed955b9f266aaae547051`。桌面发布需先核验公开 npm 与两款插件，再构建 Windows、Linux 和 macOS，并核验正式发行文件和自动更新清单。移动下载继续使用 **v5.0.3.145**。网站分别解析桌面和移动的版本与下载地址。 [桌面发布工作流](https://github.com/chainlesschain/chainlesschain/actions/runs/50452267550) · [桌面发行](https://github.com/chainlesschain/chainlesschain/releases/tag/v5.0.3.147) · [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-19-193.html)

macOS 的 Intel 与 Apple Silicon 打包使用不同的映像卷名，避免并行处理时共享挂载路径。打包失败时记录磁盘可用空间和挂载状态，仍要求两套 DMG、ZIP 及更新文件通过校验。 [原始失败和修复证据](https://github.com/longfa/chainlesschain/blob/1fb18134dddf9b60b10ed955b9f266aaae547051/docs/research/cli/evidence/release193-public/desktop-macos-dmg-attempt1.json)
