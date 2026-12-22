# 工具事件乱序与桌面历史恢复（2026-12-22）

[对照方案 D](../../plans/cli-ide-codex-claude-gap-review-2026-12-22.md) · [共享样例](../../../../../packages/web-panel/__tests__/fixtures/parallel-tool-events.mjs) · [配对实现](../../../../../packages/web-panel/src/shared/tool-event-pairing.mjs)

在 Windows、Node.js 22.20.0 下复查 `f5541671d8` 的行为，随后在同一工作树验证修复。所有结果为受控的工程重放。没有启动 VERIFY01、调用模型或连接用户会话。

## 触发输入与结果

S 为 `read_file` 的开始事件，参数 `path=a`。E 是同一次调用的完成事件，结果 `A`。F 是最终文本。每组使用同一会话、请求、轮次和工具调用标识。重复事件可以带新的帧 ID。

| 收到的顺序 | 原行为                                   | 修复后 Chromium 与 Electron | SQLite 关闭重开后的版本 |
| ---------- | ---------------------------------------- | --------------------------- | ----------------------: |
| SEF        | 正常                                     | 单行 a，完成，A             |                       1 |
| ESF        | 无路径，有 A，仍待确认                   | 单行 a，完成，A             |                       1 |
| ESEF       | 第二次完成仍未关联路径                   | 单行 a，完成，A             |                       1 |
| SFE        | Web 待确认，桌面内存完成，首次保存时无 A | 单行 a，完成，A             |                       2 |
| SEFS       | 正常，最后的开始事件重复                 | 单行 a，完成，A             |                       1 |
| EFS        | 补充对照，先有结果再结束文本，最后补路径 | 单行 a，完成，A             |                       2 |

[协议第 5 节](../../../../design/modules/79_Coding_Agent系统.md)规定同一请求的序号单调增加，`assistant.final` 表示最终文本。正常顺序里 S、E 先于 F。测试主动打乱到达顺序，覆盖消费者对延迟、重连与重放的处理，不代表在生产网络观测到了同等频率的错序。

- 共享函数记录开始和结果帧 ID、可用序号及缺少的一侧。序号缺失时保存空值。两帧序号不连续还可能是中间有文本或其他工具，不能据此判定丢包。完整调用身份只允许一个结果。收到 F 后，后续工具帧只能补齐同一条已有记录。没有足够标识的迟到帧无法消除待确认状态，展开记录可以查看原因。
- [Web 消费者](../../../../../packages/web-panel/src/stores/chat.js)处理旧请求的迟到帧时绕过新提交的确认逻辑。当前轮次的加载状态、提问和审批保持不变。重连时用会话快照中的最近请求 ID 核对仍保留在本标签页的工具记录。未将工具内容复制到浏览器持久存储。关闭标签页后的新会话仍依赖服务端返回的历史。
- [桌面消费](../../../../../desktop-app-vue/src/renderer/pages/useCodingAgentEvents.js)和[保存逻辑](../../../../../desktop-app-vue/src/renderer/pages/coding-agent-history.js)使用稳定消息 ID，将工具步骤写入本地消息 `metadata.codingAgent`。原来发送的顶层 `steps` 会在 IPC 扁平化时丢失。现在同一消息的写入串行，创建未确认时不重复插入，更新失败显示“当前结果尚未同步”。[主进程](../../../../../desktop-app-vue/src/main/conversation/conversation-ipc.js)校验对话、消息角色、会话、请求和前一版本，并在更新时比较原 metadata。旧记录仍可读取，已丢失的历史步骤无法补造。
- [AIChatPage](../../../../../desktop-app-vue/src/renderer/pages/AIChatPage.vue)兼容旧数组和当前 IPC 返回对象。实际 preload 的最近对话入口是 `getRecent`，页面用 `globalOnly` 限定全局、无项目的对话。新建对话提供 IPC 所需 ID。

## 可重复验证

从仓库根目录运行以下三组测试。对应 6 个文件 140 项、2 个文件 84 项、2 个文件 92 项，全部通过。覆盖拒绝、跳过、失败、0、false、并行同名、旧协议歧义、跨会话重用标识、旧请求迟到、写入中到达结果、保存失败和历史再加载。

```powershell
npm.cmd --prefix packages/web-panel run test -- __tests__/unit/chat-store.test.js __tests__/unit/chat-delivery.test.js __tests__/unit/ws-store.test.js __tests__/unit/ws-stream.test.js __tests__/unit/chat-intent-flow.test.js __tests__/unit/ChatBubbleRenderer.test.js --pool=threads --maxWorkers=1 --reporter=dot
npm.cmd --prefix desktop-app-vue run test -- tests/unit/pages/AIChatPage.test.js tests/integration/coding-agent-tool-events.test.js --maxWorkers=1 --reporter=dot
npm.cmd --prefix packages/cli run test -- __tests__/unit/ws-agent-handler.test.js src/runtime/__tests__/coding-agent-events.test.js --pool=threads --maxWorkers=1
```

### Web 真实浏览器

[浏览器脚本](../../../../../packages/web-panel/scripts/test-chat-tool-events.mjs)使用真实 Chromium、Vite 构建与预览、本地 WebSocket 及 CLI 的 WebSocketInteractionAdapter。测试服务器模拟会话与模型事件。使用独立输出目录，不替换已发布的 CLI 静态资产。

```powershell
$panel = Join-Path $env:TEMP ("cc-replay-web-" + [guid]::NewGuid().ToString("N"))
Push-Location packages/web-panel
try {
  npm.cmd run build:no-sync -- --outDir $panel --logLevel error
  if ($LASTEXITCODE -ne 0) { throw "Web build failed" }
  node scripts/test-chat-tool-events.mjs $panel
} finally {
  Pop-Location
}
```

Chromium 149.0.7827.55 运行 10 个会话，共 10 次提交。正序和逆序各完成 7 个调用，旧协议 4 行待确认。运行中和最终文本后的两次断线均恢复，同一标签页没有额外业务请求。

### 桌面原生 IPC 与磁盘重开

[Electron 脚本](../../../../../desktop-app-vue/tests/ipc/coding-agent-tool-events/run.mjs)通过真实 preload、隔离渲染进程、Pinia、Vue StepDisplay、会话主进程和消息数据库函数运行。使用本地事件源和独立 SQLite 文件。每组测试都关闭并重新打开数据库，清空渲染列表，再通过 IPC 读回原消息并核对组件内容。两组版本 2 的结果均另行拒绝版本 1 的过期更新，拒绝后再次读取仍为版本 2。

```powershell
node desktop-app-vue/tests/ipc/coding-agent-tool-events/run.mjs
```

本机 npm 的 Electron 目录缺少可执行文件，使用脚本支持的首个路径参数指向独立解压的 Electron 39.8.10。Windows x64 安装包 SHA-256 为 `4478410a35a8399b7745085096695a37877f176755182a71e27eddc245cd98d5`，与本地 npm 校验清单一致。116 帧全部到达。对照中的运行中断可恢复到 `completed/A`。测试使用 Electron 内置 SQLite 和最小表结构，未覆盖完整桌面进程重启、SQLCipher 密钥或用户数据库迁移。
