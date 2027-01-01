# CLI 0.166.203 运行时能力清单与配置解析

[CLI 0.166.203](https://www.npmjs.com/package/chainlesschain/v/0.166.203) 已发布。[Open VSX 0.37.238](https://open-vsx.org/extension/chainlesschain/chainlesschain-ide/0.37.238) 推荐 CLI **0.166.202**。VS Code 0.37.240 已通过宿主测试，尚未上架。商店公开版 [JetBrains 0.4.252](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1244545) 推荐 CLI **0.166.202**。JetBrains 0.4.254 已上传，等待商店审核。Microsoft Marketplace 本次未发布。

## 协议与执行边界

Agent Protocol 0.1.16 提供 `chainlesschain.runtime-capabilities/v1` 的 JSON Schema 和归一化接口。Agent SDK 0.2.22 提供对应类型。CLI 通过 `cc agent --capabilities` 和无界面会话的初始化消息返回同一结构。可比较 `manifest_digest` 检测清单变更。客户端应忽略未知字段，缺少清单时保留旧版本行为。

能力清单描述可识别的特性。当前模型、工作区读写授权、网络访问和工具审批需要在执行时另行判断。不得根据清单推断用户已授权。

子 Agent 配置按用户目录、项目目录顺序加载。同名角色以后读入的文件为准。显式请求不存在的角色会返回错误。配置解析与父会话授权检查分开进行，角色提示词不能授予额外权限。

## 发布证据

- CLI 源码 `fb5a2bd9a63af0880c465fc4a4217c7323d5afe6`，不可变标签 `v-npm-0-166-203-r2`。[CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/53093984738) 和 [Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/53093989229) 已通过 Linux 和 Windows 检查。npm 门禁记录了 macOS 容量延后。
- [OIDC 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/53103290146) 先核对协议包与 SDK，再发布 CLI。[独立核验](https://github.com/chainlesschain/chainlesschain/actions/runs/53108281360) 检查了签名来源与公开归档。
- IDE 源码 `e41a912409d5662937fcc3565eb1b175437ee2f0`。VS Code 0.37.239 在内置 SDK 源摘要检查时停止。重新同步摘要后，0.37.240 通过宿主检查。Open VSX 要求发布者确认协议，上传被拒绝。JetBrains 0.4.253 在上传前取消，0.4.254 通过六组宿主检查。两款新版均推荐 CLI 0.166.203。
- [VSIX 候选归档](https://github.com/chainlesschain/chainlesschain/actions/runs/53107472354/artifacts/18387918653) 已核对发布者、版本、源码提交、运行编号和文件摘要。VSIX 的 SHA-256 为 `7c4f6fc1eb3e2fe179e333df383fc4d751b20bd4eb161b4c0fd8adc7f558660e`。
- [JetBrains 构建归档](https://github.com/chainlesschain/chainlesschain/actions/runs/53107472458/artifacts/18390906509) 内的插件 ID 为 `com.chainlesschain.ide`，版本为 0.4.254。已检查 ZIP 完整性，SHA-256 为 `b2d6b10c0f96abcaa7c69521d1d6ec8418391fade8b380e7efbfc554ee6d8913`。

[npm](https://github.com/chainlesschain/chainlesschain/actions/runs/53103290146) · [Open VSX](https://github.com/chainlesschain/chainlesschain/actions/runs/53107472354) · [JetBrains](https://github.com/chainlesschain/chainlesschain/actions/runs/53107472458)

本次未运行新一轮 VERIFY01 36+9、真实付费模型或独立桌面安装包验收。保留 NOT_PAID_READY、NOT_ADMITTED 和 HOLD。

[安装和角色配置示例](https://docs.chainlesschain.com/chainlesschain/cli-update-2027-01-01-203.html) · [上一版任务历史设计](./release-runtime-update-2026-12-31-202)
