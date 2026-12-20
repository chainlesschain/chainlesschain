# Agent 经济系统 (economy)

> Headless 命令 — 不依赖桌面 GUI，直接使用核心包运行。适用于服务器、CI/CD、容器化等无桌面环境。

## 核心特性

- 查询 Agent 余额、锁定金额和可用资源。
- 记录本地支付、开启或关闭通道、上架或购买资源。
- 保存贡献与 NFT 记录，按指定 Agent 列表分配收入。

## 概述

`cc economy` 通过本地数据库管理 Agent 的余额、资源和记录。下面的命令针对基础子命令。写入会改变本地数据，不能据此认定已完成链上交易或取得外部凭证。

先用 `cc economy --help` 查阅当前版本的命令列表。下面用尖括号表示需要替换的参数，方括号表示选填项。写操作以命令格式展示，请勿将占位符直接粘贴到终端。

## 命令参考

### economy price — 设置服务价格

`chainlesschain economy price <service-id> <price>` 设置进程内服务价格。此价格表不写入数据库，结束该进程后不会保留。

### economy pay — 支付

`chainlesschain economy pay <from> <to> <amount> [--description <text>]` 从发送方本地余额扣款并给接收方记账。金额须大于零。写入前核对双方 ID 和金额。

### economy balance — 查询余额

```bash
chainlesschain economy balance agent-001 --json
```

将 `agent-001` 替换为要查询的 Agent ID。

### economy channel open — 开启状态通道

`chainlesschain economy channel open <party-a> <party-b> [--deposit <amount>]` 创建通道。初始保证金默认是 0，指定正数时只锁定 A 方余额。保存返回的通道 ID。

### economy channel close — 关闭状态通道

`chainlesschain economy channel close <channel-id>` 关闭通道并结算本地余额。关闭前确认 ID，避免操作其他通道。

### economy market list — 上架资源

`chainlesschain economy market list <type> <provider> <price> <amount>` 按顺序接收资源类型、提供方、单价和可用数量。执行后会新增市场记录。若只需查看市场，使用下一节的 `browse`。

### economy market browse — 浏览市场

```bash
chainlesschain economy market browse
chainlesschain economy market browse --type storage --json
```

浏览可用资源。需要完整的上架记录 ID 时用 `--json` 查看。

### economy trade — 交易资源

`chainlesschain economy trade <listing-id> <buyer> <quantity>` 购买已上架的资源，会更新双方余额和可用数量。这里需要上架记录 ID，不能使用通道 ID。

### economy nft mint — 铸造 NFT

`chainlesschain economy nft mint <owner> <type> [--metadata <json>]` 写入本地 NFT 记录。可选元数据必须是合法 JSON。请勿写入密钥或个人信息。

### economy revenue — 收入分配

`chainlesschain economy revenue <pool> <agent-ids>` 把正数金额按逗号分隔的 Agent 列表等分并增加余额。此命令会写账，请预先检查空项和重复 ID，不要把它当作报表查询。

### economy contribute — 记录贡献

`chainlesschain economy contribute <agent-id> <type> <value>` 写入贡献记录。上面的基础 `revenue` 命令按传入名单等分，不读取贡献值作为权重。

## 数据库表

| 表名                    | 说明                                           |
| ----------------------- | ---------------------------------------------- |
| `economy_balances`      | Agent 余额账本（Agent ID、余额、最后更新时间） |
| `economy_transactions`  | 交易记录（发送方、接收方、金额、类型、描述）   |
| `economy_channels`      | 状态通道（双方 ID、保证金、状态、交易计数）    |
| `economy_market`        | 资源市场（类型、提供方、价格、数量、状态）     |
| `economy_nfts`          | NFT 记录（ID、类型、所有者、元数据）           |
| `economy_contributions` | 贡献记录（Agent ID、贡献类型、贡献值）         |

## 系统架构

```
用户命令 → economy.js (Commander) → agent-economy.js
                                          │
                ┌────────────────────────┼────────────────────────┐
                ▼                        ▼                        ▼
         支付引擎                  状态通道管理器              资源市场
      (余额+交易)              (本地锁定结算)           (上架/浏览/交易)
                ▼                        ▼                        ▼
     economy_balances          economy_channels           economy_market
     economy_transactions                                 economy_nfts
```

## 配置参考

基础命令中，`balance` 与 `market browse` 支持 `--json`。写操作使用各自的参数，示例中的 `--help` 只显示帮助。

```bash
chainlesschain economy channel open --help
chainlesschain economy market list --help
chainlesschain economy trade --help
chainlesschain economy nft mint --help
chainlesschain economy revenue --help
```

## 性能指标

查询耗时受本地数据库规模、读盘速度和输出量影响。评估时应分别测量余额查询、市场浏览和写入操作。写入性能测试请使用独立测试库。

## 测试覆盖率

在 `packages/cli/__tests__/unit/` 中，`agent-economy.test.js` 覆盖基础行为，`agent-economy-pay-atomicity.test.js` 检查支付原子性，`agent-economy-channel-persist.test.js` 与 `agent-economy-trade-persist.test.js` 检查通道和交易持久化。

## 关键文件

- `packages/cli/src/commands/economy.js` 定义命令参数和输出。
- `packages/cli/src/lib/agent-economy.js` 处理余额、通道、市场与本地数据库读写。

## 使用示例

### 场景 1：Agent 间支付

先查看支付方可用余额，再核对支付命令参数。下列命令不会转账。

```bash
chainlesschain economy balance agent-alice --json
chainlesschain economy pay --help
```

### 场景 2：状态通道（链下高频交易）

要检查通道保证金与结算参数，分别查看开启和关闭命令的帮助。`trade` 只用于资源买卖。

```bash
chainlesschain economy channel open --help
chainlesschain economy channel close --help
```

### 场景 3：NFT 铸造与资源市场

查看贡献登记和 NFT 参数，再按资源类型浏览市场。此处不会创建记录。

```bash
chainlesschain economy contribute --help
chainlesschain economy nft mint --help
chainlesschain economy market browse --type compute --json
```

## 故障排查

### 支付与通道问题

| 提示或现象               | 核对方法                                                 |
| ------------------------ | -------------------------------------------------------- |
| `Insufficient balance`   | 用 `economy balance <agent-id>` 检查可用余额和锁定金额。 |
| `Channel not found`      | 核对开启通道时返回的完整 ID 和当前使用的数据库。         |
| `Channel already closed` | 通道已关闭，先核对结算后的余额。                         |

### 常见错误

| 提示或现象         | 核对方法                                                            |
| ------------------ | ------------------------------------------------------------------- |
| 市场没有结果       | 省略 `--type` 再次浏览，检查是否有可用资源。                        |
| NFT 元数据解析失败 | 检查 `--metadata` 后的 JSON 是否完整，确认 shell 引号未被提前截断。 |

## 安全考虑

- 查询也可能初始化数据库表。只需了解参数时，使用 `--help`。
- 本地 ID 用于标识记录。操作前核对数据库、对象和金额，不要把示例里的 Agent ID 用于真实支付。
- 写入中断时，先核实本地余额、记录和剩余数量，避免重复记账。

## 相关文档

- [A2A 协议](./cli-a2a) — 智能体间任务协作
- [ZKP 引擎](./cli-zkp) — 零知识证明（隐私交易）
- [钱包管理](./cli-wallet) — 数字资产钱包
