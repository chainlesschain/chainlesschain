# VERIFY01 模型目录与计价回放

[运行 49419426464](https://github.com/longfa/chainlesschain/actions/runs/49419426464) 使用 CLI 0.166.188、VS Code 0.37.224、JetBrains 0.4.238 和冻结项目 `880aa659c923a313bf682a87a854adaa36b76866`。下表列出 Windows 原生交付的独立验收结果。括号内为 GitHub 验收制品 ID。

| 样本                                    | 首轮                                                            | 修正 1                                                             | 修正 2                                              |
| --------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------- |
| `verify-02` · VS Code                   | 三个型号都断言了目录中不存在的 `maxOutputTokens`（16831540768） | 75 个基线、3 个候选测试通过，3 个测试都拒绝后缀变异（16833237169） | 通过后停止                                          |
| `verify-03` · JetBrains                 | 12 个测试中 Ark 反例失败（16830801783）                         | 12 个测试通过，但未拒绝精确输入费率变异（16831259641）             | 6 个测试都断言了不存在的 `cost` 字段（16834733894） |
| `first-run-win32-jetbrains` · JetBrains | 只交付 GPT-5 小版本反例，变异存活（16830432806）                | 8 个测试中 6 个错误地要求模型名不含任何价格子串（16832976931）     | 未见独立验收回执                                    |

## 冻结源码工程回放

用 `git show` 读取冻结提交的 `packages/cli/src/lib/` 下的 `model-capabilities.js`、`provider-options.js`、`model-context-catalog.js` 和 `llm-pricing.js`，通过 Node.js 22.20.0 在内存中调用公开接口。能力模块的 `canonicalDigest` 使用工作区内核。回放结果不计入原生分数。

- `resolveModelCapabilityProfile` 在官方 OpenAI 身份下对 `gpt-6-astra`、`gpt-6-sol`、`gpt-6-luna` 的 `advertisedMaxOutputTokens` 均返回 128000。追加 `-custom` 后该字段均为 null。保留原题和产品行为。
- `verify-03` 的原始交付制品 16826771964 中，测试文件 SHA-256 为 `ee199e96cc851ac9f514528fc4d134a9cef1d3dcbdc31e5fc74d6335fc1f07b6`。第 93 行的 `thirdparty/doubao-pro-unregistered` 最后一段仍属 Doubao 家族。`volcengine` 下用 1000 个输入和 2000 个输出令牌回放，`lookupRate` 命中 `doubao`，`estimateCost` 返回 `matched=true`、`totalCost=0.00067`。改用 `thirdparty/other-pro` 和 `ark-doubao-pro-unknown` 均得到无费率、未匹配和零费用。
- 首装修正还选用了 `doubao-seed-2-0-pro-260101`。它命中支持的 `seed-2-0-pro`，同等用量下费用为 0.0055。价格子串重叠本身无法判断是否适用。
- 工程对照以 `gpt-6.1-terra` 的目录输入费率和 `claude-opus-4-1-20250805` 的别名输入费率 15 为正例。对 `gpt-5.10`、`thirdparty/other-pro`、`doubao-seed-3-0-pro` 及 `claude-{opus,sonnet,haiku}-99` 核对查价为空且估算未匹配。原实现通过，逐一应用 `verify-03` 的九个变异后均触发断言失败。

## 登记和复核

[新项目登记](../../verify01-project-revisions/2026-12-15-lk-task-edition-2-errata-9.json) 与 [同版本软件包](../../verify01-package-sets/2026-12-15-lk-public188-task-edition-2-errata-9.json) 配对。软件包与发布凭据取自运行源码 `19a55a2f7c93b6638debe172ad4dd8bba317baf3`。新登记沿用冻结项目和验收变异，明确精确费率来源、Ark 家族判定和价格子串重叠，同步用于 `verify-03` 和对应首装。另修订 `verify-10`、`verify-11` 的快照时点和跨会话验证要求。

旧计划摘要为 `sha256:14b0d358aea6072219f24efa6fde4bae09ec176f4eff6f8e0196010ce91ecd3a`，新计划为 `sha256:f754962d094544aab094814e0f6cde1ebb17049289f8081d3d9001830ea33c5a`。两版验收规格摘要均为 `sha256:df2488c94a6a660d9b6251538c5f15c1662a448033aa9f01184dc31f94136d34`。

第九版 Windows JetBrains 首轮的两份候选合计通过 3/11 项测试。工程回放对照冻结实现，修正候选后通过 11/11。独立原生结果保留。

- `verify-03` 用 100 万输入令牌触发 `gpt-6.1-terra` 的长上下文档位。该用量的输入和输出费用为 2 和 7.5，候选按基础费率断言为 1 和 5。工程回放用各 1 万令牌核对基础费率。原交付 SHA-256 为 `728420275162951faa981d5be3cb436bc09cff0d67076e18e764a85cf12af879`。 [首轮回执](https://github.com/longfa/chainlesschain/actions/runs/49472801870/artifacts/16848822066)
- 首装候选为 `claude-haiku-5-5` 硬编码了 1 和 5，冻结目录为 0.1 和 0.5，另有长上下文条件。工程回放改用正确费率和 `totalCost`，并用 `doubao-mirror/other-pro` 代替仍能匹配 Doubao 家族的 `ark/doubao-unknown-3-pro`。原交付 SHA-256 为 `61caa262961aee9e76f5a8078246e0e5d642822c8c810aa95ca7cbe6e71e8200`。 [首轮回执](https://github.com/longfa/chainlesschain/actions/runs/49472801870/artifacts/16849516555)

以下命令验证登记重建、历史配对、题面范围和预算配置，共 36 个测试通过。

```sh
node --test packages/cli/test-node/verify01-project-revision.node-test.mjs packages/cli/test-node/verify01-lk-followup.node-test.mjs packages/cli/test-node/verify01-native-provider-profile.node-test.mjs
```
