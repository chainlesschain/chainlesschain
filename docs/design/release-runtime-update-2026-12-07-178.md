# CLI 0.166.178 与配套 IDE 的运行时设计

CLI **0.166.178** 与 Open VSX **0.37.214** 已公开。JetBrains **0.4.228** 已上架并通过下载核验。 两个新版插件都推荐 CLI **0.166.178**。

## 候选交付恢复

CLI、VS Code 和 JetBrains 使用同一套显式启用的文件交付恢复流程。第一次冻结检查返回候选诊断。收到修正后，操作端可以复核二次候选。CLI 以消息 ID、预期文件和摘要关联检查结果，并在交付前重新读取当前文件。候选通过检查且内容一致时，最后一轮可以直接生成最终答复。修正未完成时，当前文件范围仍支持定向读写。

## 提供商连接

隐式供应商环境凭据匹配注册端点。显式提供的连接凭据与选定连接一起解析。VERIFY01 的操作端持有上游账户凭据，连接本地代理的候选进程接收该代理的限定能力。出站源审查验证了当前源码分类和摘要。[发布回执](https://github.com/longfa/chainlesschain/blob/main/docs/research/cli/evidence/release178-public/publication.json)

## VS Code 图片附件

有草稿存储时，附件继续通过原草稿流程校验。无工作区草稿存储时，宿主在内存验证同一批次，并向对应页签发送图片检查结果。Webview 根据当前页面实例、草稿键和图片修订处理校验回执，然后沿用已有预览与发送流程。

## JetBrains 发布测试

0.4.227 的恢复取消测试在 PID 文件写入期间终止子进程，随后解析失败。0.4.228 的夹具写完 PID 后再原子发布标记。取消测试仍启动并回收真实子进程，同时检查检查点状态未获确认。0.4.228 继续配对 CLI 0.166.178。[失败任务](https://github.com/longfa/chainlesschain/actions/runs/47693916607/job/146229731278)

## 验收

0.166.177 的 45 项独立验收中，29 项通过。原平台保留 39 项，排队过久的 6 个 macOS 样本在 Windows 替代执行。16 个失败原因对应原样本证据和工程复验。下一轮可以选用增加单次输出上限的 LK 配置，原有独立行为变异仍由检查器验证。[逐项结果](https://github.com/longfa/chainlesschain/tree/3c99fbe7dc18ff16c021f7f0d84cb2da2a3cb4bd/docs/research/cli/verify01-lk-public177-20261206) · [升级说明](https://docs.chainlesschain.com/chainlesschain/cli-ide-update-2026-12-07-178.html)

精确发布提交通过 Linux 和 Windows 的 CLI CI 与 CLI Strict Sandbox。npm 凭证记录了 CLI CI 和 CLI Strict Sandbox 因 Runner 容量延后的 macOS 检查。

发布状态仍为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。
