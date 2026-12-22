# CLI 0.166.195 分页恢复与钱包输入

发行提交为 [`b184e88698`](https://github.com/chainlesschain/chainlesschain/commit/b184e88698d6bd6efe27b53a189d0c0c89d7e1a6)。CLI CI 和 CLI Strict Sandbox 均在同一发行提交上通过 Linux、Windows 和 macOS 检查。先核验 13 个子 npm 包，再使用 GitHub Actions OIDC 发布 CLI。 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50628264913) · [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50628262144) · [npm 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50649604352)

## 文件读取

保留分页位置、文件版本和授权范围。CLI 仅在存在续页游标时提示继续翻页，仍会解释已暂停游标。只读取文件末尾时可以缺少续页游标，同时 `reachedEnd` 保持为假，以便继续定位未覆盖的前缀。

## 钱包创建与技能

交互式钱包创建通过掩码提示收集非空口令。脚本可通过 `--password-stdin` 读取一行私密输入。技能生成器序列化配置中的示例，载入技能时保留原有权限路径。没有私密输入通道时，技能拒绝口令选项。升级保持已有钱包及口令。

## VERIFY01

勘误 25 要求分支历史用例在父历史内部截断并检查子分支自有消息，表单用例必须实际提交。`verify-08` 单题在修复候选包上复测，首稿通过 59 项基线，两个新增用例因引用不存在的函数而失败。一修通过 59 项基线、2 项新增测试，并检出全部 4 项行为变异。新的 CLI 分页提示问题另用真实回执和进程测试复现验证。发布门禁与可选 VERIFY01 独立验收分别记录。自动晋升保持 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [单题复测](https://github.com/longfa/chainlesschain/actions/runs/50615220889)

## 发行范围

CLI **0.166.195** 独立发行。Open VSX **0.37.230** 和 JetBrains **0.4.244** 都推荐 CLI **0.166.194**。已核对 JetBrains 公开下载与正式上传的文件内容。桌面 **v5.0.3.148** 和移动 **v5.0.3.145** 由各自的发行渠道提供。 [用户升级指南](https://docs.chainlesschain.com/chainlesschain/cli-update-2026-12-20-195.html) · [JetBrains 公开下载](https://plugins.jetbrains.com/plugin/download?rel=true&updateId=1239550)
