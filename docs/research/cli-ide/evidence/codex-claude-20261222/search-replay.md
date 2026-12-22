# 原生入口目录搜索缺项回放

[主运行](https://github.com/longfa/chainlesschain/actions/runs/50940293400)和 [Linux JetBrains 补跑](https://github.com/longfa/chainlesschain/actions/runs/50951355955)的前 36 份交付中，17 份工件涉及 16 个样本，共 40 次 `search_files` 返回 `ERR_SEARCH_INCOMPLETE`。这是一组工程回放，样本成绩仍取独立验收。

## 触发与定位

| 入口            | 触发样本                  | 工件号      | 搜索目录               | 模式                         | 报不可解码的文件数 |
| --------------- | ------------------------- | ----------- | ---------------------- | ---------------------------- | -----------------: |
| Windows CLI     | `verify-01`               | 17499332097 | `packages/cli/src/lib` | `gpt-4o`                     |                  2 |
| macOS VS Code   | `first-run-darwin-vscode` | 17505175275 | `packages/cli/src`     | `withTranscriptForkMessages` |                  2 |
| Linux VS Code   | `verify-32`               | 17500114329 | `packages`             | `chat-html.js`               |                  4 |
| Linux JetBrains | `verify-06` 一修          | 17505481449 | `packages/cli/src`     | `callWrapper`                |                  2 |

三个入口均通过 CLI 的 `agent-core.js` 调用 `text-file-search.js` 和 `directory-content-search-worker.js`。原始的 0x00 字节会触发 `text-file-encoding.js` 的 UTF-8 二进制保护。两个 CLI 源文件将原始空字节用作哈希或连接分隔符，两个 Personal Data Hub 测试用它构造 SQLite 头。用 JS 转义 `\x00` 表达同一个字符，保留解码器的保护。逐文件对比 Acorn 语法树，去除源码区间和字面量原文后完全一致。

## 回放范围

使用冻结项目 `880aa659c923a313bf682a87a854adaa36b76866` 的 6,617 个 packages 文件，依照交付前清单排除 161 个文件，校验其余 6,456 个文件的摘要。固定候选 CLI 0.166.196、VS Code 0.37.232、JetBrains 0.4.246 和原调用参数。第二份副本仅将四处原始空字节换成 JS 转义。工作树的小红书测试还经 Prettier 换行，单独验证了排版后的语法树。

| Windows x64 本地环回回放                     | 原错误与归档吻合 | 换成转义后完整 | 原查询的命中列表变化 |
| -------------------------------------------- | ---------------: | -------------: | -------------------: |
| CLI `agent -p`                               |              1/1 |            1/1 |                    0 |
| VS Code 1.145.2 真实扩展宿主                 |            25/25 |          25/25 |                    0 |
| JDK 21 的 `AgentChatSession` 和 `ChatEvents` |            14/14 |          14/14 |                    0 |

[逐条记录](./search-replay.json)含工件号、相对路径、搜索参数、分页状态和命中摘要。每个入口另做 5 次定向检索，原先漏掉的文件均能被搜到。例如 `packages/cli/src/lib` 中的 `overall.update` 从 0 处恢复为 1 处。相关 CLI 测试 71 项、Personal Data Hub 测试 32 项通过。复查时先在仓库根目录安装依赖，再在对应包运行下列命令。

```powershell
npm exec --workspace=packages/cli -- vitest run text-file-search session-branch packer-project-assets-collector
npm exec --workspace=packages/personal-data-hub -- vitest run social-xiaohongshu-adb-cookies-extension social-douyin-im-direct-read
```

回放使用本地确定性响应，JetBrains 未启动完整 IDE。没有向服务商重发请求，没有修改冻结项目、独立检查器或原始工件。原查询命中没有变化，无法据此推断候选断言失败由搜索引起。

## 用量账本

`verify-15` 第 34 次请求和 macOS VS Code 首装第 62 次请求返回 `DIAGNOSTIC_LK_INCOMPLETE_STREAM`，各自在下一请求重试。重试和未知用量单列。Maven 429 发生在 `verify-06` 启动之前，没有请求或交付。离线脚本将无交付中断与按稿用量分开，校验 CSV 摘要、行数、重试引用和未知用量序号，分别保留独立验收和后续归因。历史主档和三组子集均可复算，附加推理用量计入供应商总数，未结算的请求保留空值。
