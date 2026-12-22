# 双 IDE 只读快照审阅与保存保护复核

[返回实施方案 E](../../plans/cli-ide-codex-claude-gap-review-2026-12-22.md) · [VS Code 入口](../../../../../packages/vscode-extension/src/ui/snapshot-review.js) · [JetBrains 入口](../../../../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/intellij/SnapshotReviewAction.java) · [CLI 入口](../../../../../packages/cli/src/commands/review.js)

基于 `f5541671d8` 加本次工作区变更。2026-12-22 在 Windows 上验证。数据来自本地工程测试，未调用真实供应商，未触发 VERIFY01 或发布流程。

## 操作与兼容性

在可信工作区的 VS Code 命令面板或 JetBrains 的 Tools 菜单选择 **ChainlessChain: Review Git Snapshot (Read-Only)**。命令 ID 分别为 `chainlesschain.review.snapshot` 和 `chainlesschain.review.Snapshot`。选工作区、暂存区、基线分支或 `A..B` 区间，可选填一个相对目录或文件。读取已保存的内容。在实际使用中，这个操作会通过 CLI 的配置调用模型，可能产生费用。

两端均发起 `review --snapshot-json`，范围和字面路径作为独立参数传递。路径示例为 `--paths=--fix`。CLI 回执为 `chainlesschain.review/v1`。两端以纯文本显示范围、左右版本、快照 ID、文件、跳过项及原因、失败阶段、行定位、评论 ID 和核验状态。不可信的行号降为文件级，完整性与退出码矛盾时拒绝显示为成功。未提供保存、套用或发布操作。处理超时为 10 分钟，标准输出限制为 2 MiB。

旧版不认识该选项时明确提示升级或使用聊天 `/review`。聊天继续按提示审阅工作区，明确告诉用户有单独的快照命令。没有自动退回或重新发送模型请求。

## 工程重放

1. 临时 Git 仓库 `中文 dir.txt` 提交 1，暂存 2，工作区 3，另建未跟踪文件 `new-file.txt`。用真实 `runReview({cwd,snapshotJson:true,...})` 和固定的查找及核验答复，先检查暂存区与工作区，只提交暂存区后再查 `HEAD~1` 和 `HEAD~1..HEAD`。同一份 CLI JSON 分别传给 JS 的 `renderReview` 和 JDK 21 编译的 [SnapshotReview.render](../../../../../packages/jetbrains-plugin/src/main/java/com/chainlesschain/ide/SnapshotReview.java)，对比完整文本。
2. 源码 CLI 在同一仓库执行 `review --snapshot-json --staged --paths=--fix`，再用本机全局安装的 0.166.194 重放相同参数。
3. 两个真实宿主使用[模拟 CLI](../../../../../tests/fixtures/ide-roadmap/fake-stream-json-agent.mjs)，依次提交 `src/中文 dir/a & b.txt`、`--fix`、`legacy`。前两次回传部分结果和退出码 1，第三次返回旧版错误。检查真实进程 argv、界面结果和保存状态。

| 检查                                       | 观察                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 真实 CLI 实现与两个报告渲染器              | 四个范围的两端输出逐字符相同。工作区列两份文件，其余各一份，均能看到第 1 行、评论 ID 和 verified。基线和区间取相同的两个提交，快照摘要相同                                                                                                                                                                                             |
| 字面路径与旧版                             | 本地 CLI 的空范围退出 0，文件数 0，左右为 HEAD 提交与 index。0.166.194 退出 1，stderr 为 `error: unknown option '--snapshot-json'`                                                                                                                                                                                                     |
| VS Code 1.145.2 扩展宿主                   | [快照驱动](../../../../../packages/vscode-extension/test/extension-host/driver/snapshot-review.cjs)自动选择暂存区和路径，真实启动夹具并写入输出通道。两条部分结果显示 `fixture-head → index`、跳过 binary.bin、各自第 4 行及核验标记。旧版提示一次。首次执行发现夹具把 legacy 路径误当成第三个参数，改为读取最后一个参数后全程重跑通过 |
| VS Code 1.145.2 版本漂移                   | [保存驱动](../../../../../packages/vscode-extension/test/extension-host/driver/multi-diff-save.cjs)接受两份、重开后逐份核对。单文件确认中追加未保存文字后，过期提案被拒绝，结果为 `disk-drifted`，内存用户改动和原磁盘内容均保留。宿主清理时有 DiffEditorWidget 模型释放顺序日志，断言与输出工件均完成                                 |
| IntelliJ IDEA Community 2024.2、JBR 21.0.3 | [ReviewNativeJourneyTest](../../../../../packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/ReviewNativeJourneyTest.java) 4/4。通过 Remote Robot 调用已注册 action 并读回弹窗，两条部分结果及旧版提示均匹配。普通聊天保留范围原文。保存被否决时单文件拒绝、批量只计实际保存的 1/2                                 |
| 同一 IntelliJ 测试工作台                   | [BoundDiffNativeJourneyTest](../../../../../packages/jetbrains-plugin/src/uiTest/java/com/chainlesschain/ide/uitest/BoundDiffNativeJourneyTest.java) 2/2，覆盖未保存编辑与终端确认期间的变化。两轮测试通过后停止隔离宿主，常驻 `runIdeForUiTests` 进程因此退出 -1                                                                      |

宿主使用各自隔离项目和用户目录。VS Code 直接调用命令实现并替代选择框与消息提示。JetBrains 使用构建的插件及菜单动作。两者均使用模拟 CLI，真实差异读取和 JSON 一致性另行验证。未覆盖 macOS、Linux、真实模型响应或商店安装包。

## 回归命令

```powershell
npm.cmd --prefix packages/vscode-extension run test:unit
node --test packages/jetbrains-plugin/scripts/run-ui-host-journey.test.mjs
node --test packages/vscode-extension/test/marketplace-overview.test.cjs packages/jetbrains-plugin/scripts/verify-release-metadata.test.mjs
Push-Location packages/jetbrains-plugin
.\gradlew.bat --offline --no-configuration-cache test --tests 'com.chainlesschain.ide.SnapshotReviewTest' buildPlugin installUiJourneyPlugin -PuiJourneyRunId=review-snapshot-20261222
Pop-Location
```

VS Code 单元 378/378，其中新增快照测试 4 项。JetBrains 驱动 34/34、快照 JUnit 3/3。两端市场元数据另查 25/25，与前述测试有重合。Gradle 使用本地缓存和 JDK 21。

重放真实宿主时，使用 [createFakeCliEnvironment](../../../../../packages/jetbrains-plugin/scripts/run-ui-host-journey.mjs) 生成隔离进程环境。VS Code 的 `--extensionDevelopmentPath` 指向 `packages/vscode-extension/test/extension-host/driver`，分别以该目录下的 `snapshot-review.cjs` 和 `multi-diff-save.cjs` 作为 `--extensionTestsPath`，分别创建空目录。JetBrains 在上述环境启动相同运行 ID 的 `runIdeForUiTests`，Remote Robot 就绪后用另一进程运行 `uiSmokeTest`，按类选择上表的测试，设置 `-Dui.diff.enabled=true`、`-Dui.robot.url=http://127.0.0.1:8082` 以及与 IDE 进程 `CC_UI_FIXTURE_TRACE` 一致的 `-Dui.steering.trace`。
