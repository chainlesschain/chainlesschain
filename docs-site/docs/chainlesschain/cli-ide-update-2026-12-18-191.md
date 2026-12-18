# CLI 0.166.191 与 IDE 升级指南

CLI **0.166.191** 已在 npm 公开。Open VSX **0.37.227** 已可下载，配套 JetBrains **0.4.241** 的发布正在执行。 [npm 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50210625422) · [下载 VSIX](https://open-vsx.org/api/chainlesschain/chainlesschain-ide/0.37.227/file/chainlesschain.chainlesschain-ide-0.37.227.vsix) · [Open VSX 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50213775909) · [JetBrains 发布](https://github.com/chainlesschain/chainlesschain/actions/runs/50213776127)

## 安装

```sh
npm i -g chainlesschain@0.166.191 --registry https://registry.npmjs.org
cc --version
cc doctor
```

确认版本为 `0.166.191`。如果系统将 `cc` 解析为 C 编译器，运行 `chainlesschain --version`。安装插件更新后重启编辑器。 [CLI 安装配置](./cli-setup) · [IDE 安装配置](./ide-plugin)

## 运行时变化

- Windows 上的安全写入遇到文件短暂被占用时会进行有界重试。文件身份变化或取消操作时会停止写入。
- 保持已经授权的读取范围，保存后会报告可验证的相对导入问题。支持通过工具返回的游标继续读取和搜索。
- 已启用签名预检的验证会话可看到规范化条目摘要错误和数字比较的更多细节。两款 IDE 会显示由 CLI 提供的对应诊断。

## 验证和限制

CLI CI 和 CLI Strict Sandbox 的 Linux、Windows、macOS 检查全部通过。npm 发布校验了签名溯源、归档字节和公开依赖安装。 [CLI CI](https://github.com/chainlesschain/chainlesschain/actions/runs/50188452004) · [Strict Sandbox](https://github.com/chainlesschain/chainlesschain/actions/runs/50188451910)

该系列候选的独立 VERIFY01 首轮为 35/45，两次纠正后为 44/45，其中独立首装 9/9。自动晋升状态为 **NOT_PAID_READY / NOT_ADMITTED / HOLD**。 [独立评分](https://github.com/longfa/chainlesschain/actions/runs/50117061035/artifacts/17159488870) · [运行时设计](https://design.chainlesschain.com/release-runtime-update-2026-12-18-191.html)
