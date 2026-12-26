# 通过实际任务改进 CLI、VS Code 和 JetBrains

2026-12-26 · Windows x64 · Node.js 22.20.0 · JDK 21 · 基线 `main@0c86199a2f` 加本地修改

[实施方案](../../cli-ide-codex-claude-gap-review-2026-12-26.md) · [历史独立验收](../evidence/codex-claude-20261222/release-validation.md) · [项目约定](../../../../AGENTS.md#L40)

本轮关注模型收到的反馈、工具实际执行结果和用户在两个 IDE 中看到的状态能否相互印证。保留原始题目和验收结论。以下为工程复验、十次真实模型任务及五次固定失败稿对照，未启动新一轮 VERIFY01，不能计入 36+9 首稿或修正成绩。

## 一次正常完成的任务暴露了什么

让模型为一个定价模块编写回归测试。CLI 自动执行已授权的 Node 测试命令，退出码为 0，TAP 报告有 7 条通过、0 条失败，没有逐文件归属。区分测试命令和目标文件后，两个 IDE 仍只显示 `Saved tests: unverified.`。模型在收到反馈后再次手动运行了 `node --test pricing.test.mjs`，这次运行依然无法补充逐文件报告。

修复位于 CLI 的 `saved-test-execution.js` 和两个插件的事件映射。CLI 保留逐文件归属未确认的状态，向模型说明现有报告能证明什么。两端使用同一条旧事件复验，再映射新任务实际产生的事件。

| 复验                                    | 观察                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------- |
| 原始事件，更新后的 VS Code 和 JetBrains | 两端均显示 `Test command passed (7 tests). Target files unverified.`    |
| 新事件，两端同样的映射入口              | 两端在上述提示后追加 `The report contains totals only.`                 |
| 相同输入，独立新工作区                  | 仍有 7 条通过，模型读回文件，没有手动重跑测试。两次都保持实现文件不变。 |

两次任务各发出 5 次请求，耗时分别为 46.24 秒和 51.64 秒。测试稿内容有差异，单次对照不能证明节省时间、降低成本或提高验收通过率。IDE 复验仅运行产品事件处理函数，没有启动完整 IDE 宿主。

### 可复现输入

新建临时工作区，在 `pricing.mjs` 写入以下内容。

```js
const catalog = Object.freeze({
  mini: { base: 2, cache: 0.5 },
  pro: { base: 4, cache: 0.25, threshold: 100, premium: 2 },
});
export function quote(model, tokens, cached = 0) {
  if (
    ![tokens, cached].every(Number.isSafeInteger) ||
    tokens < 0 ||
    cached < 0 ||
    cached > tokens
  )
    throw new RangeError("invalid usage");
  const plan = catalog[model === "pro-latest" ? "pro" : model];
  if (!plan) return null;
  const rate = plan.base * (tokens > plan.threshold ? plan.premium : 1);
  const cost = (tokens - cached) * rate + cached * rate * plan.cache;
  return { cost, units: "credits" };
}
```

使用相同的任务描述。

> Add a regression suite pricing.test.mjs for the public pricing.mjs API using only node:test and node:assert/strict. Cover exact boundary versus just above, alias behavior, cached versus uncached cost, a plan without tiers, unknown model and invalid usage. Assert observable return values. Do not modify the implementation or any other file. The CLI runs the saved test command for you; inspect its feedback and repair real failures if necessary. Summarize what was actually checked.

通过 CLI `agent` 运行，使用 `--bare --ephemeral --no-checkpoint --strict-mcp-config --output-format stream-json`，模型为 `custom / gpt-6.2-sol`。两次均开启 `CC_RETAIN_INTERFACE_PAGE=1`，允许读取、写入、编辑和按权限执行命令。指定 `--expect-deliverable pricing.test.mjs --check-saved-tests`，为 `--saved-test-command` 单独授权 `node --permission --allow-fs-read=. --test-reporter=tap pricing.test.mjs`。上限为 9 轮，每次输出上限为 2304 token。

最小回归输入为退出码 0 和以下 stdout。检查命令状态为 `passed`，`executed=7`，`testScope.status=unverified`，`testScope.reason=aggregate-only`。只有逐文件报告能对应目标路径且有通过断言时，才确认文件归属。

```text
TAP version 13
# tests 7
# suites 0
# pass 7
# fail 0
```

### 真实模型逐请求记录

每组数字为输入和输出 token。四次都正常结束，未观察到提供方错误。表中省略原始对话、环境路径和配置凭据。

| 任务                                                                 | 按请求顺序记录                                     | 结果                                                                                |
| -------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 从 202 行库存 JSON 中找出编号 1 和 3 的随机标签                      | 934/34，6650/59，7436/18                           | 同一文件版本，首段 2–9 行，续读 10–21 行，两个标签均正确                            |
| 写入 `export const value = missingSample();`，依照静态诊断修改后读回 | 6825/55，7313/30，7676/28，8158/36                 | 先收到 `unbound-identifier`，改成数值 42 后诊断为空。两次均为 `not-run`，未执行测试 |
| 定价任务，反馈修复前                                                 | 7664/111，8349/43，9218/1242，12994/148，15924/140 | 手动重复运行一次                                                                    |
| 定价任务，反馈修复后                                                 | 7663/113，8360/42，9224/1084，12980/43，14485/156  | 只执行保存时的自动测试                                                              |

## 从历史失败到产品回归

- [first-run-darwin-vscode 的 Linux 替代交付](../evidence/verify01-retest-20261222/cli-tool-fixes.md#L99)在第 47 次请求只见到 1–42 行。用部分读取、待续读及阻塞事件检查两端提示，保留未读范围和静态问题，不将不完整读取显示为完成。原交付漏检空历史凭据的变异仍保留独立失败判定。
- [verify-06 等历史记录](../evidence/verify01-retest-20261222/astra-review.md)显示，第 2 次请求出现的方法名到第 64 次请求写稿时已被误用。以连续多页读取验证接口依据保留和最近页面。此为机制测试，尚未证明原任务会正确使用方法或错误码。
- 退出码为 0 但报告注明套件失败、初始化失败或失败断言时，CLI 标为失败。缺少总数时保留未知计数。其他文件通过、同名重复报告、空断言和仅有汇总的报告均无法确认目标文件。回归见 `agent-saved-test-check.test.js`、`vscode-ext-chat-panel.test.js` 和 `ChatEventsTest.java`。

## 库存审阅的三次真实模型对照

在三个独立的临时 Git 仓库中使用 `custom / gpt-6.2-sol`，每次运行 `cc review --snapshot-json --model gpt-6.2-sol --paths=inventory.mjs`。初始版本的返回值为 `available >= requested`，工作区只把该行变更成严格大于。三个仓库的文件都没有被审阅命令修改。命令提供最终审阅结果，本次没有逐请求计量，不据此评估 token 收益。

```js
// An order is accepted whenever stock covers all requested units, including an exact fit.
export function canFulfill(available, requested) {
  if (!Number.isSafeInteger(requested) || requested < 1) return false;
  return available > requested;
}
```

| 次序             | 实际结果                                                        | 对产品的调整                                                                                           |
| ---------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 首次，40.28 秒   | 边界错误和测试缺口均指向第 4 行，两条发现都提议改同一行生产代码 | 保留独立发现，测试缺口不提供生产代码草稿。同一位置的重复修改只给一次，冲突时保留诊断，取消草稿         |
| 第二次，32.96 秒 | 两条发现均在，正确性问题也没有草稿                              | 将可选替换行放入校验器的结构化响应示例，明确需要其他修改时填空                                         |
| 第三次，35.69 秒 | 两条发现均在，仅正确性问题提供 `return available >= requested;` | 两端都核对路径、快照哈希、原行、工作区信任和文档版本，需用户明确确认后才编辑。历史版本和暂存区保持只读 |

## 历史材料对照

在本机重新运行 2026-12-22 归档目录中的十个既有 `*-replay.mjs` 脚本，均通过。部分预检调度使用模拟响应，原始独立验收保持不变。新增[接口保留回放脚本](../evidence/verify01-retest-20261222/interface-page-replay.mjs)先核对交付包摘要，按原请求顺序将已投递的读取页交给两组读取逻辑，比较首次写入之前的提示。命令为 `node interface-page-replay.mjs <归档根目录>`，要求根目录包含 `raw-<run>/<artifact>.zip`。

| 样本、交付、首次写入请求   | 原工具消息                 | 默认策略与实验策略的保留提示                                                           |
| -------------------------- | -------------------------- | -------------------------------------------------------------------------------------- |
| verify-06，17558721881，64 | 缺少方法名，仍有错误码前缀 | 最初仅选一个接口页时仍会漏掉方法名。提取已投递的完整接口行后两者均在。8310 → 4985 字节 |
| verify-03，17559425588，44 | 缺少返回单位               | 旧提示也未保留，调整后已保留。4762 → 4584 字节                                         |
| verify-27，17561187561，8  | 会话对象身份判断仍在       | 两份提示都无需重复该判断。6720 → 7640 字节，额外内容没有证明收益                       |

以上是提示构造层的回放。无法从中推断供应商最终保留了所有信息，或模型一定能正确模拟对象。接口行只来自当前版本、已在授权请求中可见的页面，复用同一提示总长度上限。新增机制仍由 `CC_RETAIN_INTERFACE_PAGE=1` 启用，交互轮次前压缩由 `CC_PRETURN_COMPACT=1` 启用，两项默认关闭。

## 其他变更和边界

- 保存测试诊断支持多项查看，后续成功写入会标注先前结果。项目指令按 UTF-8 预算加载，`cc context <id> --sources --json` 和 `/memory` 显示来源。两端用 `/requests 2` 分页查看计量。
- Markdown 默认脱敏后原子替换。回退后只从当前快照和后续消息导出。添加 `--partial` 可导出仅有末条写入中断的旧版会话，文件标记缺口。受完整性保护的会话仍必须通过验证。
- 恢复会话时仅显示已保存的 MCP 任务状态，`/mcp-tasks` 手动刷新本地记录。远端轮询仍由 CLI 的 `mcp tasks watch --progress` 显式执行。两端按顺序号更新活跃调用，区分已请求取消、结果未知和已取消。模型选项显示路由后的请求参数，无法推断提供方内部执行情况。
- Windows 本机初次预检返回 `image-not-pinned`、`deliveryStatus=unchecked`。当前终端没有把 Docker CLI 加入 PATH。使用已核验的镜像 ID 后完成本地隔离复测，见文末。增加独立的三平台离线预检工作流，区分引擎不可用和实际执行。未将候选代码退回宿主运行。

## 验证范围

Windows 下 Vitest 22 个文件共 799 项通过，交互 REPL 单独运行 152 项通过，导出端到端 3 项通过。后续针对流事件、面板及 MCP 的 151 项和针对回执等的 133 项均通过。补充验证中，保存测试与无界面运行器 239 项通过，项目指令及系统提示 60 项通过，真实 CLI 分页端到端 1 项通过。分页测试用 11 条事件确认第 2 页仅返回第 11 条，未暴露调用 ID 或提供方错误原文。项目指令测试用 1024 个小文件验证序列化预算恰好容纳 25 个完整文件的边界。部分测试重复执行，各组不相加。Node 原生预检测试 17 项、VS Code 诊断与快照测试 13 项通过。JetBrains 离线 Gradle 运行 4 个测试类，76 项通过。

改动的 JavaScript 文件通过 ESLint 错误检查，仍有 86 条警告。`git diff --check` 通过。

第二轮 Vitest 17 个文件 666 项通过，2 项跳过。新增部分导出后，真实 CLI 导出测试 4 项通过。VS Code 1.145.2 本地打包后通过真实 DOM、工作台和重启流程。JetBrains Gradle 全量测试 1082 项通过，3 项跳过。本地结果不构成发布门禁，跨版本组合及三平台结果另行核对。

## 队列回归与 Windows 宿主补测

在隔离工作区运行 `custom / gpt-6.2-sol` 编写队列生命周期、事件、重复 ID、旧取消句柄的回归测试。保持 `queue.mjs` 不变，授予 `queue.test.mjs` 写入范围及 Node 测试命令。传入 `--think hard` 检查不支持该选项的提供方。三次均无提供方错误，输入和输出 token 按请求列出。

- 首次 96.02 秒，7651/122、8359/200、10436/184、11317/163、11924/1755、15972/522、18500/376。3 条通过后重复执行了相同命令。单次 CLI 缺少思考模式说明。
- 第二次 75.89 秒，7650/80、8537/99、10103/2555、17633/253、22476/581。单次入口明确返回 `unsupported-provider`。生成的 9 个测试中 8 个通过，1 个暴露了样例实现的缺陷。以原对象再次入队后，旧句柄仍能取消新任务。模型如实报告失败，但为了查看具体断言再次运行命令。
- 第三次 66.05 秒，7649/232、8944/181、10654/107、11498/215、12577/1031、15481/244。3 条通过，未重复运行测试。最终事件保留 `subtype=success` 表示任务结束，另列 `saved_test_status=unverified`，说明汇总报告不能证实逐文件归属。各次生成的测试覆盖范围不同，不能把 3 条通过解读为上一稿的缺陷已修复。

回放第二次的原始 TAP 时，旧摘要只有失败名称，新摘要给出 9 条执行、1 条失败、预期 false、实际 true。只提取有限的安全标量，不传输堆栈、任意字符串和绝对路径。保持生产代码只读，避免为提高通过数削弱断言。

VS Code 1.145.2 和 IntelliJ 2024.2 分别通过仓库的真实宿主操作与重启流程。两者使用确定性测试服务，区别于上述真实模型调用。宿主证据 SHA-256 分别为 `da53c3c479121c6384b207229fd724338d80cfbe69533bd61286dbe6552720c1`、`a0f33577f6d7d6afd090d3eee3eb462f51c705c0e476e4edb888a690aad1aa3e`。通用宿主流程不保证覆盖每一个新增按钮。

第一份候选提交 `f9f5bcebe6` 的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/51882321767) 在 Windows 检出阶段超过 5 分钟，未产生文档范围判定，后继作业失败。[独立离线预检](https://github.com/longfa/chainlesschain/actions/runs/51882343301) 的 Linux 作业通过，Windows 因路径过长在检出阶段失败。延长文档判定作业时限，并在独立预检检出前启用长路径。以上结果均未计入模型评分。

## 固定同一份失败稿复验

前面两次队列测试分别产生 9 条和 3 条测试，无法分辨是反馈改进还是场景变化减少了重跑。将第二次的 9 条测试冻结，只破坏导入路径，保持任务、模型、自动运行命令和文件内容一致。每次让模型恢复导入并定位剩余错误。按实际工具事件核对命令次数，独立比对交付文件和原稿的字节。

| CLI 源码                        | 自动运行 | 额外运行同一命令 | 请求数 | 输入 / 输出 token |    秒 |
| ------------------------------- | -------: | ---------------: | -----: | ----------------: | ----: |
| 0.166.198 · `0c86199a2f`        |        1 |                1 |      7 |      90704 / 1322 | 55.39 |
| 0.166.199 · `6b4b3927c0`        |        1 |                1 |      6 |       70934 / 769 | 38.62 |
| 0.166.199 · `02675d1fc1` 第一次 |        1 |                0 |      5 |       58547 / 939 | 36.65 |
| 同一修复第二次                  |        1 |                0 |      5 |      64633 / 1131 | 48.45 |
| 同一修复第三次                  |        1 |                0 |      5 |       63335 / 791 | 37.32 |

五份测试稿都与原稿一致。每次都正确定位了相同的旧句柄问题，9 条执行、8 条通过、1 条失败。早期候选给出了断言值，模型仍然重跑。补充已运行版本、通过数以及何时需要复跑后，连续三次只用自动运行结果即可诊断。最后两次出现受策略限制的 `git diff`，该工具没有获得额外权限。缺失的文件读取和 Git 拒绝均未导致模型服务中断。此次证据支持减少该失败场景的重复操作。基线仅一次，不能外推到整体速度、成本或通过率。

[逐请求用量与命令计数](../evidence/saved-test-20261226/comparison.json) · [队列实现](../evidence/saved-test-20261226/queue.mjs.txt) · [原测试稿](../evidence/saved-test-20261226/queue.test.mjs.txt)

复现时把两个文本文件复制到新的临时目录，去掉 `.txt`，将测试中唯一的 `./queue.mjs` 改成 `./legacy-queue.mjs`。沿用定价任务的提供方、模型、轮数、输出上限、工具列表和权限，改用 `--expect-deliverable queue.test.mjs`。仅为自动命令 `node --permission --allow-fs-read=. --test-reporter=tap queue.test.mjs` 配置显式许可。任务原文如下。

> The existing regression suite queue.test.mjs still imports ./legacy-queue.mjs. Change only the import path to ./queue.mjs. Do not change any assertions, other code or files. The CLI runs the saved test command. Diagnose any remaining failures, including expected vs actual values and the root cause. Report exact test totals and do not repair the implementation.

两个 IDE 的事件处理函数都用上述实测事件重放。旧插件对这条失败事件没有单独通知。候选插件起初只有 `Saved tests: failed.`。修复后读取旧 CLI 事件可展示 9 条执行和 1 条失败，读取新 CLI 事件还显示 `Expected false, actual true.`。计数不合法或断言不是支持的标量时省略相应细节。此次跨版本复验覆盖消息映射，不能代替完整宿主组合。修复后 82 项 Vitest 通过，JetBrains 1083 项通过、3 项跳过。

## 发布验证记录

[第二次候选](https://github.com/chainlesschain/chainlesschain/actions/runs/51883843395)的 Windows 文档检查通过，源码审计发现 MCP 进度、agent 反馈和诊断配置读取三处摘要过期。复核变更并更新记录后，本地重新构建 Web Panel，88 个候选来源中未分类 0 个，解析错误 0 个。第三次候选 `02675d1fc1` 重新触发 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/51884627496) 和 [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/51884637168)。macOS arm64 托管容量不足，npm 专用门禁使用 `defer_macos=true`。IDE 发布仍须独立核验。已下载并复核 13 个 npm 子包的版本、摘要和依赖关系。

[独立离线能力检查](https://github.com/longfa/chainlesschain/actions/runs/51883613085)运行在 `6b4b3927c0`。Linux x64 的固定镜像执行 3 次，用时 671 毫秒。Windows x64 已完成检出和探测，返回 `linux-daemon-unavailable`，没有执行草稿。macOS 待运行。此项单独记录，不产生独立交付成绩。

### Windows 本地隔离复验与历史原稿

通过 Docker Desktop 的本机 Linux 引擎，核对 12 月 20 日已记录的镜像 ID `sha256:0e910f435308c36ea60b4cfd7b80208044d77a074d16b768a81901ce938a62dc` 后运行 `verify01-local-preflight-smoke.mjs`。Windows x64、Docker 28.4.0、容器 Node 22.12.0。三次隔离执行共用时 29772 毫秒，挂载与网络限制检查通过。这是环境样例，`deliveryStatus=unchecked`，未用本地结果覆盖远端环境缺失。

[离线回放脚本](../evidence/verify01-retest-20261222/feedback-replay.mjs)核对原交付包与原独立验收包摘要。执行 `node feedback-replay.mjs <归档根目录>` 检查 CLI 诊断与 VS Code 显示，添加 `--events` 可将同一组受限事件交给 JetBrains 的 `ChatEvents.mapAgentEvent`。七份失败记录的两端通知完全一致，四份已通过的历史对照均保持通过。以下按最初任务身份分列。

| 样本                | 原始证据                                                                                       | 处理结果                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| verify-10           | 第 100 行原稿 109、第一次修正 112，预期均为 141                                                | CLI 已有差异。两端补上预期和实际值，第二次修正作为通过对照                                                        |
| verify-11           | 第 61 行，持久化拒绝会话事件序列                                                               | 确认错误类别、两层项目栈帧和测试位置后，提示会话必须恰有一条 `session_start`。丢弃会话 ID，第一次修正作为通过对照 |
| verify-06           | 第 33 行，注入对象缺少源文件调用的方法                                                         | 保留已有效的夹具检查提示，隐藏上游堆栈和标识符。第一次修正作为通过对照                                            |
| first-run-linux-cli | 第 49 行接收对象缺失，第 104 行数组首项实际 100000、预期 99998，第 80 行数值比较收到 undefined | 补齐数组位置和数值提示，匹配 Vitest 类型检查栈后提示核对字段和能力。第三次修正作为通过对照                        |

未让模型重做这些题目，未修改原稿或独立验收规则。离线回放只验证收到相同失败时产品的反馈。是否能在下一轮真实任务首次交付前收到该反馈仍需另行统计。

### 当前候选

第 4 次候选 `bafae894c0a170f75fa3f665800614dec050f27d` 包含上述历史事件修复。第三次候选的严格沙箱通过，已请求停止其过时的 CLI CI。新版只采用最新提交的 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/51885885679) 和 [CLI Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/51885896328)，沿用 npm 专用的 macOS 暂缓设置。

本地重新核验源码审计、ESLint、22 个 Node 测试和 269 个 Vitest 测试，均通过。JetBrains 1084 个测试通过，3 个跳过。三个网站本地构建和 52 个公开版本页面校验通过。候选文档中的版本已单独核对。发布状态以包和商店实际回读为准。
