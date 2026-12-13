# LK API 聚合渠道

平台文档已列出 [GPT-6.2 Sol](https://chainlesschain.net/apidoc#model/gpt-6.2-sol) 和 [GPT-6.2 Astra](https://chainlesschain.net/apidoc#model/gpt-6.2-astra)，两者支持 OpenAI Chat Completions 和 Responses。
主地址 `https://api.vv666.ai`，备用 `https://api.lk666.ai`，地址由用户选择。

CLI **0.166.184** 已在 npm 公开并完成下载核验。配套 IDE 为 Open VSX **0.37.220** 和 JetBrains **0.4.234**。 [更新说明与商店状态](../../docs-site/docs/chainlesschain/cli-ide-update-2026-12-11-184.md)

## 模型配置

CLI 执行 `cc setup`，Web 执行 `cc ui` 后进入 LLM 配置，IDE 打开 Configure LLM。选择 LK、协议、模型和主备地址，填写所选地址接受的 LK Key，保存后测试连接。不同地址可能接受不同的 Key。修改连接后先保存再查询账户。

CLI 和 Web 工作台会在打开模型配置时请求平台公开目录。配套的 VS Code、JetBrains 和桌面源码也支持刷新，「刷新模型」会重新查询并保留正在编辑的模型 ID。请求失败时使用安装包内置目录。JetBrains 的在线查询由配套 CLI 提供。

用 `cc llm models --provider lk --json` 查看目录，`source` 为 `live` 表示刚从平台取得，为 `bundled` 表示使用内置目录。2026-11-23 的内置快照包含 205 项，其中 89 个对话、26 个图片、83 个视频和 7 个音频模型。下拉框按协议筛选对话模型。账户可用性和推理结果需用自己的 LK Key 验证。

| 协议                    | 当前模型示例                   | CLI / IDE Base URL                           | 桌面 Base URL                 |
| ----------------------- | ------------------------------ | -------------------------------------------- | ----------------------------- |
| OpenAI Chat Completions | `gpt-6.2-sol`、`gpt-6.2-astra` | `https://api.vv666.ai/v1`，provider `custom` | `https://api.vv666.ai/v1`     |
| Anthropic Messages      | `claude-opus-5-5`              | `https://api.vv666.ai/v1`                    | `https://api.vv666.ai`        |
| Gemini                  | `gemini-4-carbon`              | `https://api.vv666.ai/v1beta`                | `https://api.vv666.ai/v1beta` |

保存的旧别名按相同模型系列迁移：`tt-6.1-sol` → `gpt-6.1-sol`，`tt-6-luna` → `gpt-6-luna`，`fb-5-2` → `claude-fable-5-2`，`gem-3.8-flash` → `gemini-3.8-flash`。未知自定义别名保留，不切换到其他系列。

## 接口故障时自动续跑

CLI 和桌面端的 LK 对话遇到连接未建立或 HTTP 503、529 时可重试。CLI 0.166.184 候选版从 LK 主地址发起的请求符合重试条件时，可以切到 LK 备用地址。启用切换前，用备用地址和对应的 Key 测试连接，并将该 Key 注入 CLI 或 IDE 启动进程的 `CC_LK_BACKUP_API_KEY` 环境变量。启用后，首次重试走备用地址，后续符合条件的重试在两个地址间轮换。没有设置备用 Key 时，CLI 在当前地址重试。直接配置备用地址时继续使用该地址。

默认重试间隔为 60 秒，启动客户端前设置环境变量 `CC_LK_RETRY_SECONDS=20` 可改为 20 秒。若 LK 返回更长的 `Retry-After`，按服务端的等待时间重试。早期 `upstream_unavailable` 和模型响应超时共用一次重试额度。切换地址保留模型和请求内容，并计入原有重试额度。收到工具调用片段、输出或用量后，CLI 保留原有的停止重放边界。

CLI Agent 和使用它的 IDE 在用户未配置候补模型时，会自动尝试 LK 同系列、兼容当前协议的候补模型。候补来自内置目录，同档位和邻近版本优先，最多尝试三项，由当前账户的实际请求确认是否可用。例如 `gpt-6.2-sol` 不可用时，优先尝试 `gpt-6.1-sol`。客户端会显示切换提示，每个模型请求分别记账，切换只作用于当前任务。用户可通过 `--fallback-model` 或 `llm.fallbackModels` 指定候补顺序。

如果响应已包含输出、工具调用片段或用量，客户端只提示可手动选择的候补模型。账户鉴权和额度错误仍按供应商原始结果处理。

接口恢复后，仍在运行的任务从等待中的模型请求继续执行，之前完成的工具步骤只执行一次。等待期间可以取消任务。密钥无效、额度不足、已收到部分输出或上游执行结果不明时，客户端会显示原有的错误提示或保留已收到的输出。重启后，已结束的 CLI 任务需要手动恢复原会话。

CLI 会话账本的 `llm_retry` 记录失败请求的耗时和下一次重试的等待时间。切到 LK 备用地址时额外记录 `retry_target: lk_backup`。模型用量未确认时，`model_usage_unknown` 会记录可确认的失败阶段、HTTP 状态或连接错误码。

CLI **0.166.183** 覆盖响应头未到或响应正文停滞的超时。在尚未交付可见输出或完整响应时，CLI 可在同一模型步骤按 LK 重试间隔再请求一次。重试记录保留失败尝试的超时原因和用量未确认状态。已有可见输出时，CLI 保留已接收的内容。 [0.166.183 升级说明](../../docs-site/docs/chainlesschain/cli-ide-update-2026-12-10-183.md)

## 动态价格与账单

```sh
cc llm account
cc llm account --days 7 --scope user --model gpt-6.1-sol --json
cc llm account --days 30 --limit 20 --offset 20
```

查询使用已保存 LK 连接自己的 Key，通过四个只读请求获取余额、用量汇总、分页账单和模型分组价格。`--scope key` 为当前 Key，`--scope user` 为全部 Key；天数 1–30、分页最多 200 条。Key 不进入命令参数或查询结果，不使用其他服务环境变量凭据。

余额和价格单位为算力；Key 限额 0 表示不限额。Token 价格为算力/百万 Token，包含当前时段折扣；实际路由及费用以账单为准。账单 `cost` 已计入退款，不重复扣减。运行中的任务可能仍显示预扣，刷新后查看结算。账单不含 Token 数，不能与本地单次请求自动对应，也不把算力折算为充值现金成本。局部查询失败会明确提示，旧余额不会继续显示为当前数据。

## 目录维护

安装包的离线快照可以从开发文档使用的公开目录重新生成。

```sh
node packages/cli/scripts/sync-lk-model-catalog.mjs --public
node packages/cli/scripts/sync-lk-ide-presets.mjs
node --test packages/cli/test-node/lk-channel.node-test.mjs
```

省略 `--public` 可继续用 Skills API 生成快照，通过进程环境提供 `LK_API_KEY`，或用 `--input path/to/skills-models.json` 读取已有响应。公开目录和生成快照仅使用模型标识、显示名称、类型与协议。

## 本轮验证

- 获授权的最小 `gpt-6.1-sol` Chat Completions 请求返回 HTTP 200 和文本。
- 使用真实接口运行账户适配器，余额、用量、价格、账单均成功；验证记录不保留 Key 或账户金额。
- CLI、Web、VS Code、JetBrains 共享生成目录；具体发布以当前提交的 Actions 门禁和公开渠道回读为准。
- GPT-6.2 Sol 和 Astra 的验证覆盖公开目录、协议和内置快照。实际推理与账户权限按 LK 连接核验。新客户端安装包状态见升级指南。
