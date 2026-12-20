# 数字钱包 (wallet)

> Headless 命令 — 不依赖桌面 GUI，直接使用核心包运行。适用于服务器、CI/CD、容器化等无桌面环境。

## 核心特性

- 💰 **Ed25519 钱包**: 基于 Ed25519 密钥对的数字钱包
- 🏦 **资产管理**: 创建和管理多种数字资产
- 🔄 **资产转移**：在本地钱包之间转移资产并记录交易
- 🔐 **私钥加密**: AES-256-GCM + PBKDF2 保护私钥
- 📊 **交易历史**: 完整的交易流水记录

## 系统架构

```
wallet 命令 → wallet.js (Commander) → wallet-manager.js
                                           │
                  ┌────────────────────────┼────────────────────────┐
                  ▼                        ▼                        ▼
            钱包管理                  资产管理                  交易管理
        create/list/delete        asset/assets             transfer/history
                  │                        │                        │
                  ▼                        ▼                        ▼
          wallets 表              digital_assets 表         transactions 表
       (Ed25519 密钥对)          (类型/名称/状态)        (from/to/amount)
```

## 概述

`cc wallet` 在本地数据库管理钱包、资产与交易。以下示例用于了解命令格式和查询本地状态。钱包、资产和交易记录只反映当前数据库中的操作。

## 命令概览

先查询钱包、资产和历史记录。查看帮助可了解参数，避免直接创建、转移或删除数据。

```bash
chainlesschain wallet list
chainlesschain wallet assets
chainlesschain wallet history --limit 10
chainlesschain wallet summary
chainlesschain wallet transfer --help
```

写操作请在独立测试环境中验证。以下参数格式中，尖括号表示待替换的值，方括号表示选填项。

| 操作         | 参数格式                                                | 影响                                                    |
| ------------ | ------------------------------------------------------- | ------------------------------------------------------- |
| 创建钱包     | `wallet create --name <name> --password <password>`     | 创建新密钥并保存钱包。先阅读下文的安全考虑。            |
| 修改默认钱包 | `wallet set-default <address>`                          | 改变未指定钱包时使用的地址。                            |
| 创建资产     | `wallet asset <name> --address <address> --type <type>` | 在指定钱包写入新资产。省略 `--address` 时使用默认钱包。 |
| 转移资产     | `wallet transfer <asset-id> <to-address>`               | 将整项资产转移到已存在的本地钱包。                      |
| 删除钱包     | `wallet delete <address>`                               | 删除本地钱包及其加密私钥，操作前请先备份。              |

## 功能说明

### 钱包管理

- **密钥生成**: Ed25519 (`crypto.generateKeyPairSync`)
- **地址格式**: `0x` + SHA-256(publicKey) 前 40 位
- **私钥保护**: AES-256-GCM 加密存储，PBKDF2 密钥派生（100K 迭代）
- 首个钱包自动设为默认

### 数字资产

- `createAsset` — 创建资产（类型、名称、描述、元数据）
- `getAssets` — 查询指定钱包的资产
- `getAllAssets` — 查询所有资产

### 转账交易

- `transferAsset` — 转移资产到目标地址
- 自动创建交易记录（from, to, asset_id, amount, status）
- `getTransactions` — 查询交易历史（支持按地址过滤）

## 数据库表

| 表名             | 说明                                   |
| ---------------- | -------------------------------------- |
| `wallets`        | 钱包信息（地址、公钥、加密私钥、余额） |
| `digital_assets` | 数字资产（类型、名称、所有者、状态）   |
| `transactions`   | 交易记录（from、to、金额、类型、状态） |

## 安全设计

| 参数     | 值          | 说明               |
| -------- | ----------- | ------------------ |
| 密钥算法 | Ed25519     | Node.js 内置       |
| 加密算法 | AES-256-GCM | 认证加密           |
| 密钥派生 | PBKDF2      | SHA-256, 100K 迭代 |
| 盐值     | 16 bytes    | 每钱包随机         |

## 配置参考

- `wallet assets --address <address>` 和 `wallet history --address <address>` 用 `--address` 筛选钱包。省略此选项时会查询所有钱包。
- `wallet balance <address>` 需要一个位置参数。
- `wallet asset <name>` 创建资产，`wallet assets` 查询资产。创建时可指定 `--type token`、`--type nft` 或 `--type document`。
- `wallet create` 的口令选项为 `--password`。请勿依赖 `CHAINLESSCHAIN_WALLET_PASSWORD` 自动传入口令，该命令没有读取此变量。

## 性能指标

| 操作               | 目标    | 实际      | 状态 |
| ------------------ | ------- | --------- | ---- |
| Ed25519 密钥生成   | < 50ms  | 5–20ms    | ✅   |
| PBKDF2 派生 (100K) | < 500ms | 150–400ms | ✅   |
| AES-256-GCM 加密   | < 10ms  | 1–5ms     | ✅   |
| 创建资产           | < 100ms | 20–80ms   | ✅   |
| 转移资产           | < 200ms | 50–150ms  | ✅   |
| 交易历史查询       | < 100ms | 20–80ms   | ✅   |

## 测试覆盖率

基础行为见 `packages/cli/__tests__/unit/wallet-manager.test.js`。同目录的 `wallet-transfer-asset-atomicity.test.js`、`wallet-setdefault-atomicity.test.js` 和 `wallet-delete-default-invariant.test.js` 分别覆盖资产转移、设置默认钱包和删除默认钱包的行为。

## 安全考虑

- CLI `0.166.194` 使用 PBKDF2 派生密钥，并用 AES-256-GCM 加密私钥。该版创建钱包时如果省略口令，会使用固定的回退值。命令行参数可能出现在进程列表、终端历史或日志里。请勿用该版的无口令示例保管真实资产，也不要把口令写进技能输入。
- 发布后的主分支已要求新建钱包提供非空口令，交互式终端会要求两次掩码输入，非交互调用可通过 `--password-stdin` 从受保护的管道读取一行。运行 `chainlesschain wallet create --help` 确认本机支持该选项。这项修复不会改写已有钱包，也不会自动更换旧口令。
- 执行 `delete` 前确认地址、资产和备份。删除钱包会移除本地保存的加密私钥。
- `transfer` 会修改资产的归属。`--amount` 影响记录中的金额，不会将资产拆分，请勿将其当作部分转移。
- 查询也可能初始化本地数据表。避免在日志和截图中公开地址、持仓或交易信息。

## 使用示例

### 场景 1：创建钱包和数字资产

先查看两个写入命令的参数。帮助命令不会创建钱包或资产。

```bash
chainlesschain wallet create --help
chainlesschain wallet asset --help
```

### 场景 2：查看余额和交易历史

```bash
chainlesschain wallet list
chainlesschain wallet history --limit 10
chainlesschain wallet summary
```

按钱包筛选时，使用 `chainlesschain wallet history --address <address>`。先在本机核对完整地址，再替换占位符。

### 场景 3：转移数字资产

操作前查询资产和目标钱包，再核对转移参数。下列命令不会转移资产。

```bash
chainlesschain wallet assets --json
chainlesschain wallet list --json
chainlesschain wallet transfer --help
```

## 故障排查

| 问题                           | 解决方案                                                       |
| ------------------------------ | -------------------------------------------------------------- |
| `No wallets found`             | 检查当前数据库是否有默认钱包，创建资产时显式指定 `--address`。 |
| `Destination wallet not found` | 目标地址必须对应本地已存在的钱包。                             |
| `Asset not found`              | 从 `wallet assets --json` 查询资产 ID，避免使用钱包地址代替。  |
| `balance` 显示 0               | 核对使用的钱包地址，再用 `wallet assets` 查看其持有的资产。    |

## 关键文件

- `packages/cli/src/commands/wallet.js` — 命令实现
- `packages/cli/src/lib/wallet-manager.js` — 钱包管理库

## 相关文档

- [DID 身份](./cli-did) — Ed25519 身份管理
- [文件加密](./cli-encrypt) — AES-256-GCM 加密
- [交易辅助](./trading) — 桌面端交易功能
- [Agent 经济](./agent-economy) — 代理代币化

## 依赖

- 密钥生成与加密使用 Node.js 内置的 `crypto` 模块，钱包和交易记录依赖本地数据库。
