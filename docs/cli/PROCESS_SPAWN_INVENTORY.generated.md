# Process Spawn Inventory

> Generated from child process call-site scan. Do not edit by hand.
> Regenerate with `npm run docs:spawn-inventory --workspace=packages/cli`.

Total matches: 870 (runtime: 314, tooling: 518, test: 38).
Runtime audit: brokered: 218, audited-exemption: 47, non-executable: 49, unreviewed: 0.

## Policy

- `runtime` entries must migrate to `ProcessExecutionBroker` or carry an explicit audited exemption.
- `non-executable` entries are lexical scan noise (imports, declarations, comments, types, or security regexes).
- `unreviewed` must remain zero; `docs:spawn-inventory:check` fails closed otherwise.
- `tooling` entries are allowed for repository maintenance scripts but must not be used as runtime proof.
- `test` entries are inventory noise unless they launch real runtime processes; keep them visible for drift review.

## runtime

| File | Line | Disposition | Evidence | Match |
| --- | ---: | --- | --- | --- |
| `desktop-app-vue/src/main/ai-engine/code-agent/artifact-workbench-client.js` | 52 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `this.spawn = options.spawn \|\| _deps.spawn;` |
| `desktop-app-vue/src/main/ai-engine/code-agent/artifact-workbench-client.js` | 60 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `child = this.spawn(process.execPath, [this.cliEntry, ...args], {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/coding-agent-bridge.js` | 111 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `this.serverProcess = _deps.spawn(process.execPath, args, {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/sub-runtime-pool.js` | 389 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const raw = _deps.spawn(process.execPath, [_deps.entryFile], {` |
| `desktop-app-vue/src/main/ipc/advanced-features-ipc.js` | 158 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _deps.spawn(process.execPath, [scriptPath, ...args], {` |
| `packages/agent-sdk/src/agent-session.ts` | 26 | `non-executable` | declaration/comment/type/regex lexical match | `import { spawn as nodeSpawn, spawnSync } from "node:child_process";` |
| `packages/agent-sdk/src/agent-session.ts` | 27 | `non-executable` | declaration/comment/type/regex lexical match | `import type { ChildProcess, SpawnOptions } from "node:child_process";` |
| `packages/agent-sdk/src/agent-session.ts` | 584 | `audited-exemption` | agent-sdk-client-host: The SDK is an external client host that launches the CLI itself; it is outside the child CLI broker trust boundary and uses argv APIs without a shell. | `spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"]);` |
| `packages/agent-sdk/src/app-server-client.ts` | 3 | `non-executable` | declaration/comment/type/regex lexical match | `import { spawn as nodeSpawn } from "node:child_process";` |
| `packages/agent-sdk/src/app-server-client.ts` | 4 | `non-executable` | declaration/comment/type/regex lexical match | `import type { ChildProcess, SpawnOptions } from "node:child_process";` |
| `packages/agent-sdk/src/cli-json.ts` | 8 | `non-executable` | declaration/comment/type/regex lexical match | `import { execFile } from "node:child_process";` |
| `packages/cli/src/auth/npm-auth.js` | 14 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/auth/npm-auth.js` | 22 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _deps.execFileSync(` |
| `packages/cli/src/commands/agenda.js` | 42 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/commands/agenda.js` | 43 | `brokered` | call targets ProcessExecutionBroker | `execSync: (...args) => executionBroker.execSync(...args),` |
| `packages/cli/src/commands/agenda.js` | 44 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/commands/agenda.js` | 767 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _processDeps.spawn(` |
| `packages/cli/src/commands/agenda.js` | 841 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _processDeps.execFileSync(invocation.file, invocation.args, {` |
| `packages/cli/src/commands/agenda.js` | 852 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _processDeps.execSync(command, {` |
| `packages/cli/src/commands/background-session.js` | 913 | `brokered` | call targets ProcessExecutionBroker | `const child = executionBroker.spawn(` |
| `packages/cli/src/commands/batch.js` | 347 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _processDeps.spawn(command, args, {` |
| `packages/cli/src/commands/batch.js` | 356 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _processDeps.execFileSync("git", args, {` |
| `packages/cli/src/commands/checkpoint-managed.js` | 338 | `brokered` | call targets ProcessExecutionBroker | `proc = broker.spawn(command, args, {` |
| `packages/cli/src/commands/config.js` | 40 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/commands/config.js` | 99 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return deps.spawnSync(file, [...editorArgs, configPath], {` |
| `packages/cli/src/commands/eval.js` | 69 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `_deps.spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {` |
| `packages/cli/src/commands/eval.js` | 196 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _deps.spawn(process.execPath, args, {` |
| `packages/cli/src/commands/loop.js` | 87 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _deps.spawn(cmd, args, {` |
| `packages/cli/src/commands/mcp.js` | 1078 | `brokered` | call targets ProcessExecutionBroker | `executionBroker.spawnSync(command, args, {` |
| `packages/cli/src/commands/memory.js` | 59 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/commands/memory.js` | 65 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return deps.execFileSync(file, [...editorArgs, filePath], {` |
| `packages/cli/src/commands/review.js` | 45 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/commands/review.js` | 155 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const res = _deps.spawnSync("git", args, {` |
| `packages/cli/src/commands/review.js` | 562 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const res = _deps.spawnSync("gh", args, {` |
| `packages/cli/src/commands/routine.js` | 28 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/commands/routine.js` | 29 | `brokered` | call targets ProcessExecutionBroker | `execFile: (...args) => executionBroker.execFile(...args),` |
| `packages/cli/src/commands/routine.js` | 44 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _deps.spawn(` |
| `packages/cli/src/commands/routine.js` | 95 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `_deps.execFile(` |
| `packages/cli/src/commands/session.js` | 78 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/commands/session.js` | 198 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const out = _deps.execFileSync("gh", args, {` |
| `packages/cli/src/commands/team-distributed.js` | 916 | `brokered` | call targets ProcessExecutionBroker | `const output = executionBroker.execFileSync(` |
| `packages/cli/src/commands/team-distributed.js` | 1341 | `brokered` | call targets ProcessExecutionBroker | `executionBroker.execFileSync("git", args, {` |
| `packages/cli/src/commands/team.js` | 86 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/commands/team.js` | 1037 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _deps.spawn(command, [], {` |
| `packages/cli/src/commands/team.js` | 1176 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `child = _deps.spawn(process.execPath, args, {` |
| `packages/cli/src/commands/update.js` | 19 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/commands/update.js` | 40 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const result = _deps.spawnSync(command, args, {` |
| `packages/cli/src/gateways/ws/ws-server.js` | 130 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/gateways/ws/ws-server.js` | 367 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `this._spawnProcess = options.spawn \|\| _deps.spawn;` |
| `packages/cli/src/harness/background-task-command-runner.js` | 9 | `brokered` | call targets ProcessExecutionBroker | `execFile: (...args) => executionBroker.execFile(...args),` |
| `packages/cli/src/harness/background-task-command-runner.js` | 225 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `_backgroundTaskCommandDeps.execFile(` |
| `packages/cli/src/harness/background-task-manager.js` | 31 | `brokered` | call targets ProcessExecutionBroker | `const result = executionBroker.spawnSync(` |
| `packages/cli/src/harness/background-task-manager.js` | 398 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `child = _deps.spawn(` |
| `packages/cli/src/harness/mcp-client.js` | 3185 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const proc = _deps.spawn(config.command, config.args \|\| [], {` |
| `packages/cli/src/lazy-dispatch.js` | 830 | `non-executable` | declaration/comment/type/regex lexical match | `// The broker must patch child_process before a command graph can cache a` |
| `packages/cli/src/lib/agent-ipc-bus.js` | 316 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _deps.spawn(command, args, {` |
| `packages/cli/src/lib/agent-sandbox.js` | 21 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/agent-sandbox.js` | 896 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const result = _deps.spawnSync("docker", args, {` |
| `packages/cli/src/lib/agent-sandbox.js` | 978 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const result = _deps.spawnSync("bwrap", args, {` |
| `packages/cli/src/lib/agent-sandbox.js` | 1052 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const result = deps.spawnSync(probeArgs[0], probeArgs[1], {` |
| `packages/cli/src/lib/agent-team/team-merge-review-transaction.js` | 167 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _deps.execFileSync(executable, hardenedArgs, {` |
| `packages/cli/src/lib/agent-team/team-worktree.js` | 167 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `child = _processDeps.spawn(command, [], {` |
| `packages/cli/src/lib/agent-team/team-worktree.js` | 279 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _processDeps.execFileSync("git", args, {` |
| `packages/cli/src/lib/agent-team/team-worktree.js` | 290 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const value = _processDeps.execFileSync(` |
| `packages/cli/src/lib/agent-team/team-worktree.js` | 312 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const value = _processDeps.execFileSync(` |
| `packages/cli/src/lib/agent-team/team-worktree.js` | 338 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `_processDeps.execFileSync(` |
| `packages/cli/src/lib/agent-team/team-worktree.js` | 365 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const value = _processDeps.execFileSync("git", args, {` |
| `packages/cli/src/lib/agent-worktree.js` | 27 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const run = deps.execFileSync \|\| _deps.execFileSync;` |
| `packages/cli/src/lib/api-key-helper.js` | 37 | `brokered` | call targets ProcessExecutionBroker | `executionBroker.execSync(command, {` |
| `packages/cli/src/lib/app-server/rollout-store.js` | 650 | `non-executable` | declaration/comment/type/regex lexical match | `fork(sourceThreadId, options = {}) {` |
| `packages/cli/src/lib/app-server/rollout-store.js` | 840 | `non-executable` | declaration/comment/type/regex lexical match | `fork(sourceThreadId, options = {}) {` |
| `packages/cli/src/lib/app-server/sqlite-rollout-store.js` | 283 | `non-executable` | declaration/comment/type/regex lexical match | `fork(sourceThreadId, options = {}) {` |
| `packages/cli/src/lib/background-agent-supervisor.js` | 282 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _deps.spawnSync(file, args, {` |
| `packages/cli/src/lib/background-agent-supervisor.js` | 3080 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `child = _deps.spawn(process.execPath, [worker, jobFile], {` |
| `packages/cli/src/lib/background-agent-supervisor.js` | 3094 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `keeperChild = _deps.spawn(process.execPath, [keeper, keeperJobFile], {` |
| `packages/cli/src/lib/background-interaction-resolver.js` | 288 | `non-executable` | declaration/comment/type/regex lexical match | `* @param {import("node:child_process").ChildProcess\|object} child` |
| `packages/cli/src/lib/checkpoint-store.js` | 33 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/checkpoint-store.js` | 185 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const res = _deps.spawnSync("git", args, {` |
| `packages/cli/src/lib/chrome-connector.js` | 383 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = deps.spawn(executable, args, {` |
| `packages/cli/src/lib/claude-code-bridge.js` | 88 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `.execSync(`${command} --version`, {` |
| `packages/cli/src/lib/claude-code-bridge.js` | 377 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `proc = _deps.spawn(this.adapter.command, args, {` |
| `packages/cli/src/lib/cli-anything-bridge.js` | 24 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _deps.execFileSync(file, args, {` |
| `packages/cli/src/lib/cloud/bundle.js` | 17 | `brokered` | call targets ProcessExecutionBroker | `return executionBroker.execFileSync(file, args, {` |
| `packages/cli/src/lib/cloud/bundle.js` | 30 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `.execFileSync("git", args, {` |
| `packages/cli/src/lib/code-agent.js` | 227 | `non-executable` | declaration/comment/type/regex lexical match | `/child_process.*exec\s*\(\s*[`"'].*\$\{/,` |
| `packages/cli/src/lib/code-review.js` | 11 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/code-review.js` | 29 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _deps.execFileSync("git", buildGitDiffArgs(target, options), {` |
| `packages/cli/src/lib/command-lifecycle-report.js` | 249 | `brokered` | call targets ProcessExecutionBroker | `return executionBroker.spawnSync("git", args, {` |
| `packages/cli/src/lib/computer-use/control-backend.js` | 13 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/computer-use/control-backend.js` | 19 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const res = deps.spawnSync(` |
| `packages/cli/src/lib/computer-use/control-backend.js` | 150 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const res = deps.spawnSync(app, args, {` |
| `packages/cli/src/lib/context-memory-kernel/local-semantic-source.js` | 160 | `brokered` | call targets ProcessExecutionBroker | `const child = executionBroker.spawn(` |
| `packages/cli/src/lib/delivery-production-adapter.js` | 83 | `brokered` | call targets ProcessExecutionBroker | `return executionBroker.spawnSync(file, args, options);` |
| `packages/cli/src/lib/doctor-checkup.js` | 68 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/doctor-checkup.js` | 69 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/doctor-checkup.js` | 170 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `spawnSync: deps.spawnSync,` |
| `packages/cli/src/lib/doctor-checkup.js` | 808 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `deps.execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {` |
| `packages/cli/src/lib/doctor-checkup.js` | 833 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `deps.execFileSync("git", ["worktree", "prune", "--dry-run", "-v"], {` |
| `packages/cli/src/lib/doctor-checkup.js` | 1106 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `spawnSync: deps.spawnSync,` |
| `packages/cli/src/lib/doctor-checkup.js` | 1437 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `deps.execFileSync("git", ["worktree", "prune"], {` |
| `packages/cli/src/lib/downloader.js` | 18 | `brokered` | call targets ProcessExecutionBroker | `return executionBroker.execFileSync(file, args, options);` |
| `packages/cli/src/lib/ensure-utf8.js` | 15 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/ensure-utf8.js` | 39 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `_deps.execFileSync("cmd.exe", ["/d", "/s", "/c", "chcp 65001"], {` |
| `packages/cli/src/lib/eval/tasks.js` | 18 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/eval/tasks.js` | 22 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _deps.execFileSync(process.execPath, [script], {` |
| `packages/cli/src/lib/eval/verify01-execution.js` | 118 | `brokered` | call targets ProcessExecutionBroker | `return executionBroker.execFileSync("git", ["-C", directory, ...args], {` |
| `packages/cli/src/lib/eval/verify01-execution.js` | 156 | `brokered` | call targets ProcessExecutionBroker | `const child = executionBroker.spawn(` |
| `packages/cli/src/lib/eval/verify01-execution.js` | 264 | `brokered` | call targets ProcessExecutionBroker | `const result = executionBroker.spawnSync(` |
| `packages/cli/src/lib/evolution/evolution-eval-process-supervisor.js` | 509 | `brokered` | call targets ProcessExecutionBroker | `spawnProcess = (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/lib/evolution/governed-skill-synthesis-process-attestor.js` | 244 | `brokered` | call targets ProcessExecutionBroker | `const child = executionBroker.spawn(` |
| `packages/cli/src/lib/evolution/governed-skill-synthesis-process-grader.js` | 232 | `brokered` | call targets ProcessExecutionBroker | `const child = executionBroker.spawn(` |
| `packages/cli/src/lib/evolution/governed-skill-synthesis-windows-secure-pipe-host.js` | 1 | `non-executable` | declaration/comment/type/regex lexical match | `import { spawn } from "node:child_process";` |
| `packages/cli/src/lib/evolution/governed-skill-synthesis-windows-secure-pipe-host.js` | 91 | `audited-exemption` | windows-secure-pipe-broker-host-boundary: The attestor host must launch its fixed Windows PowerShell secure-pipe broker below the ordinary ProcessExecutionBroker boundary; the executable and script are resolved from trusted installation roots, profiles and interactivity are disabled, the validated pipe name and bounded frame size are passed as literal argv, shell execution is disabled, and the hidden child is lifecycle-owned by the host. | `const child = spawn(` |
| `packages/cli/src/lib/evolution/skill-writer-inventory-manifest.js` | 147 | `brokered` | call targets ProcessExecutionBroker | `"broker.spawn(args.command, [], brokerOpts)",` |
| `packages/cli/src/lib/evolution/skill-writer-inventory-manifest.js` | 148 | `brokered` | call targets ProcessExecutionBroker | `"broker.execSync(args.command, brokerExecOpts)",` |
| `packages/cli/src/lib/evolution/skill-writer-inventory-manifest.js` | 606 | `audited-exemption` | skill-writer-inventory-static-broker-evidence: This exact data-only evidence literal identifies the reviewed desktop bundled-skill process broker function; it is not executable CLI runtime code or a native process boundary. | `"function execFileSync(file, args, options = {})",` |
| `packages/cli/src/lib/execution-backend.js` | 18 | `brokered` | call targets ProcessExecutionBroker | `execSync: (...args) => executionBroker.execSync(...args),` |
| `packages/cli/src/lib/execution-backend.js` | 19 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/execution-backend.js` | 23 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const result = _deps.spawnSync(command, args, options);` |
| `packages/cli/src/lib/execution-backend.js` | 82 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const stdout = _deps.execSync(command, {` |
| `packages/cli/src/lib/execution-location-local-supervisor.mjs` | 4 | `non-executable` | declaration/comment/type/regex lexical match | `import { spawn } from "node:child_process";` |
| `packages/cli/src/lib/execution-location-local-supervisor.mjs` | 135 | `audited-exemption` | execution-location-target-supervisor-boundary: The supervisor is the target-side resource boundary reached through the brokered execution-location launcher or its fixed remote wrapper; it launches only process.execPath with a validated entry, cwd, resource limits, and literal argv, so routing recursively through the source broker would cross the attested target boundary. | `child = spawn(` |
| `packages/cli/src/lib/execution-location-result-apply.js` | 29 | `brokered` | call targets ProcessExecutionBroker | `const result = broker.spawnSync("git", args, {` |
| `packages/cli/src/lib/execution-location-target.js` | 856 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `(deps.spawnSync ? null : prepareLocalTargetState);` |
| `packages/cli/src/lib/execution-location-target.js` | 1053 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `deps.spawnSync \|\|` |
| `packages/cli/src/lib/execution-location-target.js` | 1055 | `brokered` | call targets ProcessExecutionBroker | `executionBroker.spawnSync(file, args, spawnOptions));` |
| `packages/cli/src/lib/execution-location-target.js` | 1080 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const result = spawnSync(invocation.file, invocation.args, {` |
| `packages/cli/src/lib/execution-location-target.js` | 1272 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `deps.spawnSync \|\|` |
| `packages/cli/src/lib/execution-location-target.js` | 1274 | `brokered` | call targets ProcessExecutionBroker | `executionBroker.spawnSync(file, args, spawnOptions));` |
| `packages/cli/src/lib/execution-location-target.js` | 1277 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `result = spawnSync(invocation.file, invocation.args, {` |
| `packages/cli/src/lib/git-integration.js` | 10 | `brokered` | call targets ProcessExecutionBroker | `execSync: (...args) => executionBroker.execSync(...args),` |
| `packages/cli/src/lib/git-integration.js` | 11 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/git-integration.js` | 88 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const res = _deps.spawnSync("git", args, {` |
| `packages/cli/src/lib/git-integration.js` | 114 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _deps.execSync(`git ${args}`, {` |
| `packages/cli/src/lib/git-integration.js` | 153 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const output = _deps.execSync("git status --porcelain", {` |
| `packages/cli/src/lib/goal-condition-engine.js` | 198 | `non-executable` | declaration/comment/type/regex lexical match | `const spawnSync = deps.spawnSync;` |
| `packages/cli/src/lib/goal-condition-engine.js` | 206 | `brokered` | goal-check-injected-runner: exit-zero evaluation has no ambient process fallback and fails closed unless its caller injects the broker-backed runner. | `const res = spawnSync(condition.command, {` |
| `packages/cli/src/lib/goal-verification-command.js` | 173 | `brokered` | call targets ProcessExecutionBroker | `child = executionBroker.spawn(` |
| `packages/cli/src/lib/goal-workspace-evidence.js` | 59 | `brokered` | call targets ProcessExecutionBroker | `const result = executionBroker.spawnSync(` |
| `packages/cli/src/lib/hook-manager.js` | 254 | `brokered` | call targets ProcessExecutionBroker | `const output = broker.execSync(cmd, {` |
| `packages/cli/src/lib/hooks-v2-runtime.js` | 1098 | `non-executable` | declaration/comment/type/regex lexical match | `// `spawn()` returns a ChildProcess synchronously. Do not await it: an` |
| `packages/cli/src/lib/hooks-v2-runtime.js` | 1102 | `brokered` | call targets ProcessExecutionBroker | `const child = this.executionBroker.spawn(` |
| `packages/cli/src/lib/host-adb-bridge.js` | 37 | `brokered` | call targets ProcessExecutionBroker | `execFile: (...args) => executionBroker.execFile(...args),` |
| `packages/cli/src/lib/host-adb-bridge.js` | 42 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `_deps.execFile(file, args, options, (error, stdout, stderr) => {` |
| `packages/cli/src/lib/lan-pairing-preflight.js` | 28 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/lan-pairing-preflight.js` | 320 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `_deps.execFileSync(probe, [cmd], {` |
| `packages/cli/src/lib/lsp/benchmark.js` | 21 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/lsp/benchmark.js` | 174 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `{ execFileSync = _deps.execFileSync, platform = process.platform } = {},` |
| `packages/cli/src/lib/lsp/benchmark.js` | 179 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const csv = execFileSync(` |
| `packages/cli/src/lib/lsp/benchmark.js` | 201 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const out = execFileSync("ps", ["-o", "pid=,ppid=,rss="], {` |
| `packages/cli/src/lib/lsp/lsp-client.js` | 11 | `non-executable` | declaration/comment/type/regex lexical match | `* Testability: all process spawning goes through `_deps.spawn` so tests inject a` |
| `packages/cli/src/lib/lsp/lsp-client.js` | 12 | `non-executable` | declaration/comment/type/regex lexical match | `* fake stdio pair (see cli-dev.md `_deps` pattern — `vi.mock("child_process")`` |
| `packages/cli/src/lib/lsp/lsp-client.js` | 25 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/lib/lsp/lsp-client.js` | 85 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `: _deps.spawn;` |
| `packages/cli/src/lib/mcp-headers-helper.js` | 436 | `brokered` | call targets ProcessExecutionBroker | `deps.spawnSync \|\| executionBroker.spawnSync.bind(executionBroker);` |
| `packages/cli/src/lib/mcp-headers-helper.js` | 454 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const result = spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], {` |
| `packages/cli/src/lib/mcp-headers-helper.js` | 515 | `brokered` | call targets ProcessExecutionBroker | `const spawn = deps.spawn \|\| executionBroker.spawn.bind(executionBroker);` |
| `packages/cli/src/lib/mcp-headers-helper.js` | 590 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `child = spawn(invocation.file, invocation.argv, {` |
| `packages/cli/src/lib/mcp-oauth.js` | 39 | `brokered` | call targets ProcessExecutionBroker | `executionBroker.spawn(command, args, {` |
| `packages/cli/src/lib/mcp-oauth.js` | 825 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _deps.spawn(cmd, args, { stdio: "ignore", detached: true });` |
| `packages/cli/src/lib/mcp-stdio-package-materialization.js` | 81 | `audited-exemption` | mcp-static-execution-context-builtin: This exact marked line is a static builtin-policy name inside CAPSULE_EXECUTION_CONTEXT_BUILTINS, not a module load or process call; execution-context capsules remain bound to the mandatory Process Broker OS sandbox contract. | `"child_process", // spawn-inventory-audit: static-execution-context-builtin` |
| `packages/cli/src/lib/orchestrator.js` | 51 | `brokered` | call targets ProcessExecutionBroker | `execSync: (...args) => executionBroker.execSync(...args),` |
| `packages/cli/src/lib/orchestrator.js` | 510 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const output = _deps.execSync(this.ciCommand, {` |
| `packages/cli/src/lib/packer/native-prebuild-collector.js` | 257 | `non-executable` | declaration/comment/type/regex lexical match | `// Generic fallback — a native fork (e.g. better-sqlite3-multiple-ciphers)` |
| `packages/cli/src/lib/packer/native-update-state.js` | 5 | `non-executable` | declaration/comment/type/regex lexical match | `import { spawn } from "node:child_process";` |
| `packages/cli/src/lib/packer/pack-update-applier.js` | 19 | `non-executable` | declaration/comment/type/regex lexical match | `import { spawn as nativeSpawn } from "node:child_process";` |
| `packages/cli/src/lib/packer/pack-update-applier.js` | 45 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/packer/pack-update-applier.js` | 65 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `spawnImpl = _deps.spawn,` |
| `packages/cli/src/lib/packer/pack-update-applier.js` | 67 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `verifyImpl = _deps.spawnSync,` |
| `packages/cli/src/lib/packer/pack-update-applier.js` | 1889 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `spawnImpl = _deps.spawn,` |
| `packages/cli/src/lib/packer/pack-update-applier.js` | 1890 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `verifyImpl = _deps.spawnSync,` |
| `packages/cli/src/lib/packer/pkg-runner.js` | 25 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/packer/pkg-runner.js` | 58 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const res = _deps.spawnSync(pkgBin.runtime, args, {` |
| `packages/cli/src/lib/packer/precheck.js` | 13 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/packer/precheck.js` | 157 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `.execFileSync(` |
| `packages/cli/src/lib/packer/precheck.js` | 164 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `.execFileSync(` |
| `packages/cli/src/lib/packer/precheck.js` | 170 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const status = _deps.execFileSync(` |
| `packages/cli/src/lib/packer/smoke-runner.js` | 29 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/lib/packer/smoke-runner.js` | 87 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _deps.spawn(exePath, ["ui", "--no-open"], {` |
| `packages/cli/src/lib/packer/smoke-runner.js` | 127 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `.spawn("taskkill", ["/F", "/T", "/PID", String(child.pid)], {` |
| `packages/cli/src/lib/packer/web-panel-builder.js` | 21 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/packer/web-panel-builder.js` | 64 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const res = _deps.spawnSync(npmCmd, ["run", "build:web-panel"], {` |
| `packages/cli/src/lib/plugin-ecosystem.js` | 114 | `non-executable` | declaration/comment/type/regex lexical match | `/require\(\s*['"]child_process['"]\s*\)\|from\s+['"]child_process['"]/g,` |
| `packages/cli/src/lib/plugin-ecosystem.js` | 116 | `non-executable` | declaration/comment/type/regex lexical match | `message: "child_process import — review command usage",` |
| `packages/cli/src/lib/plugin-monitor-supervisor.js` | 31 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/lib/plugin-monitor-supervisor.js` | 44 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `this._spawn = opts.spawn \|\| _deps.spawn;` |
| `packages/cli/src/lib/plugin-runtime/install.js` | 120 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/plugin-runtime/install.js` | 2013 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `lastProcess = _deps.spawnSync(executable, hardenedArgs, {` |
| `packages/cli/src/lib/plugin-runtime/marketplace-command-source.js` | 281 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `child = spawn(executable, [...plan.args], spawnOptions);` |
| `packages/cli/src/lib/pr-create.js` | 11 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/pr-create.js` | 15 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _deps.execFileSync("git", args, {` |
| `packages/cli/src/lib/pr-link-ledger.js` | 30 | `brokered` | call targets ProcessExecutionBroker | `execFile: (...args) => executionBroker.execFile(...args),` |
| `packages/cli/src/lib/pr-link-ledger.js` | 134 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `_deps.execFile(` |
| `packages/cli/src/lib/process-execution-broker/credential-transport-worker.js` | 5 | `non-executable` | declaration/comment/type/regex lexical match | `* answer a child while the broker's main thread is blocked in spawnSync().` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 15 | `non-executable` | declaration/comment/type/regex lexical match | `// 直接导入原生child_process，避免递归` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 24 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `} from "node:child_process";` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 4696 | `non-executable` | declaration/comment/type/regex lexical match | `spawn(command, args, options = {}) {` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5061 | `non-executable` | declaration/comment/type/regex lexical match | `// child_process.spawn() has synchronously duplicated every stdio entry` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5162 | `non-executable` | declaration/comment/type/regex lexical match | `spawnSync(command, args, options = {}) {` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5406 | `non-executable` | declaration/comment/type/regex lexical match | `* boundary as child_process execution. Policy-free sessions retain native` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5408 | `non-executable` | declaration/comment/type/regex lexical match | `* allocate a dedicated terminal; child_process then duplicates its slave` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5540 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const proc = ptyModule.spawn(command, filteredArgs, spawnOptions);` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5759 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `return this.execFile(` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5770 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `return this.execFile(` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5782 | `non-executable` | declaration/comment/type/regex lexical match | `execSync(command, options = {}) {` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5788 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const result = this.spawnSync(invocation.command, invocation.args, {` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5810 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const result = this.spawnSync(command, [], spawnOpts);` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5824 | `non-executable` | declaration/comment/type/regex lexical match | `execFile(file, args, options, callback) {` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5840 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const proc = this.spawn(file, args, options);` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5918 | `non-executable` | declaration/comment/type/regex lexical match | `execFileSync(file, args, options = {}) {` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5924 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const result = this.spawnSync(file, args, options);` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5939 | `non-executable` | declaration/comment/type/regex lexical match | `fork(modulePath, args, options = {}) {` |
| `packages/cli/src/lib/process-execution-broker/index.js` | 5941 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `return this.spawn(process.execPath, [modulePath, ...(args \|\| [])], {` |
| `packages/cli/src/lib/process-execution-broker/linux-cgroup-v2.js` | 168 | `non-executable` | declaration/comment/type/regex lexical match | `* separate synchronous post-spawn step, because only child_process.spawn()` |
| `packages/cli/src/lib/process-execution-broker/linux-generic-bwrap-runtime.js` | 13 | `non-executable` | declaration/comment/type/regex lexical match | `import { spawnSync as nativeSpawnSync } from "node:child_process";` |
| `packages/cli/src/lib/process-execution-broker/linux-generic-bwrap-runtime.js` | 674 | `non-executable` | declaration/comment/type/regex lexical match | `// Continue PATH resolution exactly as child_process would.` |
| `packages/cli/src/lib/process-execution-broker/linux-generic-bwrap-runtime.js` | 891 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `return runtime.spawnSync(launch.command, launch.args, {` |
| `packages/cli/src/lib/process-execution-broker/linux-generic-bwrap-runtime.js` | 1465 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const result = runtime.spawnSync(` |
| `packages/cli/src/lib/process-execution-broker/linux-subreaper-helper.js` | 256 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const built = spawnSync(` |
| `packages/cli/src/lib/process-execution-broker/linux-subreaper-process.js` | 116 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `child = native.spawn(helper ? "/proc/self/fd/4" : options.helperPath, [], {` |
| `packages/cli/src/lib/process-execution-broker/owned-posix-process-group-worker.mjs` | 3 | `non-executable` | declaration/comment/type/regex lexical match | `import { spawn } from "node:child_process";` |
| `packages/cli/src/lib/process-execution-broker/owned-posix-process-group-worker.mjs` | 92 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `target = spawn(message.command, message.args, {` |
| `packages/cli/src/lib/process-execution-broker/owned-posix-process-group.js` | 46 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const result = spawnSync("/bin/ps", ["-axo", "pgid=,stat="], {` |
| `packages/cli/src/lib/process-execution-broker/owned-posix-process-group.js` | 134 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const child = native.spawn(process.execPath, [WORKER], {` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 2 | `non-executable` | declaration/comment/type/regex lexical match | `* Monkey-patch node:child_process to route ALL spawn/exec calls through ExecutionBroker (M1)` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 10 | `non-executable` | declaration/comment/type/regex lexical match | `// Get the REAL native child_process module (unpatched, from Node.js internals)` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 11 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const nativeCp = require("node:child_process");` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 16 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `return executionBroker.spawn(command, args, options);` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 20 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `return executionBroker.spawnSync(command, args, options);` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 28 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `return executionBroker.execSync(command, options);` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 32 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `return executionBroker.execFile(file, args, options, callback);` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 36 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `return executionBroker.execFileSync(file, args, options);` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 40 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `return executionBroker.fork(modulePath, args, options);` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 43 | `non-executable` | declaration/comment/type/regex lexical match | `// Also patch child_process for CommonJS require` |
| `packages/cli/src/lib/process-execution-broker/patch-child-process.js` | 44 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const cpModule = require.cache[require.resolve("node:child_process")];` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 30 | `non-executable` | declaration/comment/type/regex lexical match | `import { spawnSync as nativeSpawnSync } from "node:child_process";` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 805 | `non-executable` | declaration/comment/type/regex lexical match | `* A native `spawn(..., { shell: true })` asks Node to execute one command` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 901 | `non-executable` | declaration/comment/type/regex lexical match | `* synchronous. ProcessExecutionBroker.spawn() is synchronous, so strict mode` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 1140 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const result = runtime.spawnSync(command, args, {` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 3392 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `probeResult = runtime.spawnSync(` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 3536 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `result = runtime.spawnSync(invocation.command, invocation.args, {` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 3873 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const result = adapter.spawnSync(helperArgs, {` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 4600 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `probeResult = adapter.spawnSync(` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 4628 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `readinessResult = adapter.spawnSync(readinessArgs, {` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 7944 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `result = runtime.spawnSync(invocation.command, invocation.args, {` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 8066 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `result = runtime.spawnSync(LINUX_LDD_PATH, ["/proc/self/fd/3"], {` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 8663 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `'const { spawnSync } = require("node:child_process");',` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 8689 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `` const child = spawnSync("/opt/chainless/runtime/node", ["-e", ${JSON.stringify(` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 8746 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `result = runtime.spawnSync(invocation.command, invocation.args, {` |
| `packages/cli/src/lib/process-execution-broker/platform-sandbox.js` | 8861 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `result = runtime.spawnSync(invocation.command, invocation.args, {` |
| `packages/cli/src/lib/process-execution-broker/windows-native-evaluator-capabilities.js` | 66 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const crypto=require('node:crypto'),cp=require('node:child_process');` |
| `packages/cli/src/lib/process-execution-broker/windows-native-evaluator-capabilities.js` | 120 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const result=cp.spawnSync(process.execPath,['--preserve-symlinks','--preserve-symlinks-main',path.join(workspace,'child-probe.cjs'),proof],{stdio:'inherit',windowsHide:true,timeout});` |
| `packages/cli/src/lib/process-execution-broker/windows-native-evaluator-capabilities.js` | 126 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `try{result=cp.spawnSync(process.execPath,['--preserve-symlinks','--preserve-symlinks-main',path.join(workspace,'child-probe.cjs')],{stdio:['ignore',out,err],windowsHide:true,timeout});}finally{fs.closeSync(out);fs.closeSync(err);}` |
| `packages/cli/src/lib/process-execution-broker/windows-native-evaluator-capabilities.js` | 130 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const result=cp.spawnSync(process.execPath,['--preserve-symlinks','--preserve-symlinks-main',path.join(workspace,'child-probe.cjs')],{windowsHide:true,encoding:'utf8',timeout,maxBuffer:65536});` |
| `packages/cli/src/lib/process-execution-broker/windows-native-evaluator-capabilities.js` | 133 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `await observe('child-fork-ipc',()=>asyncProbe(()=>cp.fork(path.join(workspace,'fork-probe.cjs'),[],{execArgv:['--preserve-symlinks','--preserve-symlinks-main'],windowsHide:true,stdio:['inherit','inherit','inherit','ipc']}),value=>value?.marker==='native-fork-ok'&&Number.isSafeInteger(value.pid)&&value.pid!==process.pid));` |
| `packages/cli/src/lib/process-execution-broker/windows-native-evaluator.js` | 428 | `audited-exemption` | broker-native-boundary: The broker core is the sole trusted native child_process boundary; recursive self-routing is impossible. | `const result = executionBroker.spawnSync(` |
| `packages/cli/src/lib/process-manager.js` | 15 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/lib/process-manager.js` | 16 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/process-manager.js` | 52 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _deps.spawn(appPath, args, {` |
| `packages/cli/src/lib/process-manager.js` | 102 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `_deps.execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], {` |
| `packages/cli/src/lib/process-tree-termination.js` | 75 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const result = spawnSync("taskkill", args, {` |
| `packages/cli/src/lib/publish-workspace.js` | 13 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/publish-workspace.js` | 71 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `_deps.execFileSync("npm", args, {` |
| `packages/cli/src/lib/repl-bang-memorize.js` | 36 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/lib/repl-bang-memorize.js` | 115 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const spawnSync = opts.deps?.spawnSync \|\| _deps.spawnSync;` |
| `packages/cli/src/lib/repl-bang-memorize.js` | 132 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `? spawnSync(` |
| `packages/cli/src/lib/repl-bang-memorize.js` | 147 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `: spawnSync("/bin/sh", ["-c", cmd], {` |
| `packages/cli/src/lib/repl-goal.js` | 130 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `spawnSync: deps.spawnSync \|\| runReplGoalCommand,` |
| `packages/cli/src/lib/sandbox-docker-egress.js` | 90 | `brokered` | call targets ProcessExecutionBroker | `broker.execFile(` |
| `packages/cli/src/lib/search-command.js` | 5 | `non-executable` | declaration/comment/type/regex lexical match | `* The pattern flows into execSync (a real shell), so a raw interpolation` |
| `packages/cli/src/lib/secret-store.js` | 50 | `brokered` | call targets ProcessExecutionBroker | `const result = executionBroker.spawnSync(file, args, {` |
| `packages/cli/src/lib/service-manager.js` | 10 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/service-manager.js` | 11 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/lib/service-manager.js` | 15 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _deps.execFileSync(command, args, {` |
| `packages/cli/src/lib/service-manager.js` | 112 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = _deps.spawn(` |
| `packages/cli/src/lib/skill-vector-process-authority.js` | 31 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/lib/skill-vector-process-authority.js` | 249 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = PROCESS_DEPS.spawn(` |
| `packages/cli/src/lib/slash-commands.js` | 32 | `brokered` | call targets ProcessExecutionBroker | `execSync: (...args) => executionBroker.execSync(...args),` |
| `packages/cli/src/lib/slash-commands.js` | 204 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const out = execSync(cmd, {` |
| `packages/cli/src/lib/slash-commands.js` | 239 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const execSync = opts.deps?.execSync \|\| _deps.execSync;` |
| `packages/cli/src/lib/spellcheck.js` | 22 | `non-executable` | declaration/comment/type/regex lexical match | `spawnSync(command, args, options) {` |
| `packages/cli/src/lib/spellcheck.js` | 23 | `brokered` | call targets ProcessExecutionBroker | `return executionBroker.spawnSync(command, args, {` |
| `packages/cli/src/lib/spellcheck.js` | 125 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const probe = deps.spawnSync(` |
| `packages/cli/src/lib/spellcheck.js` | 190 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const result = deps.spawnSync(` |
| `packages/cli/src/lib/turn-context.js` | 18 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/lib/turn-context.js` | 30 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `.execFileSync("git", args, {` |
| `packages/cli/src/lib/update-notice.js` | 22 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/lib/update-notice.js` | 94 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const child = deps.spawn(process.execPath, [refresher, cachePath(deps)], {` |
| `packages/cli/src/repl/clipboard-copy.js` | 82 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/repl/clipboard-copy.js` | 91 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const spawn = spawnSync \|\| _deps.spawnSync;` |
| `packages/cli/src/repl/clipboard-copy.js` | 97 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `res = spawn(cmd, args, {` |
| `packages/cli/src/repl/clipboard-image.js` | 256 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/repl/clipboard-image.js` | 482 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return deps.spawnSync(candidate.cmd, candidate.args, {` |
| `packages/cli/src/repl/clipboard-image.js` | 579 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `const readResult = deps.spawnSync(` |
| `packages/cli/src/repl/pr-comments.js` | 15 | `brokered` | call targets ProcessExecutionBroker | `execFile: (...args) => executionBroker.execFile(...args),` |
| `packages/cli/src/repl/pr-comments.js` | 21 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `deps.execFile(` |
| `packages/cli/src/repl/prompt-editor.js` | 104 | `brokered` | call targets ProcessExecutionBroker | `spawnSync: (...args) => executionBroker.spawnSync(...args),` |
| `packages/cli/src/repl/prompt-editor.js` | 151 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `result = deps.spawnSync(executable, [...editorArgs, filePath], {` |
| `packages/cli/src/runtime/agent-core.js` | 618 | `brokered` | call targets ProcessExecutionBroker | `broker.execFile(file, args, options, (error, stdout, stderr) => {` |
| `packages/cli/src/runtime/agent-core.js` | 7364 | `non-executable` | declaration/comment/type/regex lexical match | `// is the historical spawn(command, {shell:true}) byte-for-byte.` |
| `packages/cli/src/runtime/agent-core.js` | 7386 | `brokered` | call targets ProcessExecutionBroker | `child = broker.spawn(` |
| `packages/cli/src/runtime/agent-core.js` | 7402 | `brokered` | call targets ProcessExecutionBroker | `? broker.spawn(args.command, [], brokerOpts)` |
| `packages/cli/src/runtime/agent-core.js` | 7403 | `brokered` | call targets ProcessExecutionBroker | `: broker.spawn(shellInv.file, shellInv.argv, brokerOpts);` |
| `packages/cli/src/runtime/agent-core.js` | 7889 | `brokered` | call targets ProcessExecutionBroker | `const res = broker.spawnSync(` |
| `packages/cli/src/runtime/agent-core.js` | 7922 | `brokered` | call targets ProcessExecutionBroker | `output = broker.execSync(args.command, brokerExecOpts);` |
| `packages/cli/src/runtime/agent-core.js` | 7938 | `brokered` | call targets ProcessExecutionBroker | `const res = broker.spawnSync(shellInv.file, shellInv.argv, {` |
| `packages/cli/src/runtime/agent-core.js` | 8097 | `non-executable` | declaration/comment/type/regex lexical match | `// cannot inject a second command. Previously execSync(`git ${cmd}`) ran` |
| `packages/cli/src/runtime/agent-core.js` | 11788 | `non-executable` | declaration/comment/type/regex lexical match | `// fully-defaulted spawn (→ "default") touches neither tools nor confirmer nor gate.` |
| `packages/cli/src/runtime/agent-core.js` | 11863 | `non-executable` | declaration/comment/type/regex lexical match | `// sub-agent runs, so a policy hook can VETO the spawn (`block`) or INJECT` |
| `packages/cli/src/runtime/diagnostics.js` | 84 | `brokered` | call targets ProcessExecutionBroker | `execFileSync: (...args) => executionBroker.execFileSync(...args),` |
| `packages/cli/src/runtime/diagnostics.js` | 90 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `deps.execFileSync(file, args, {` |
| `packages/cli/src/skills/video-editing/media-process.js` | 4 | `brokered` | call targets ProcessExecutionBroker | `spawn: (...args) => executionBroker.spawn(...args),` |
| `packages/cli/src/skills/video-editing/media-process.js` | 13 | `brokered` | file default process seam is wired to ProcessExecutionBroker | `return _deps.spawn(file, args, {` |
| `packages/cli/src/workers/background-agent-worker.js` | 1117 | `brokered` | call targets ProcessExecutionBroker | `executionBroker.spawn(` |

## tooling

| File | Line | Match |
| --- | ---: | --- |
| `desktop-app-vue/scripts/aggressive-lint-fix.js` | 14 | `const { execSync } = require("child_process");` |
| `desktop-app-vue/scripts/aggressive-lint-fix.js` | 195 | `execSync("npm run lint", {` |
| `desktop-app-vue/scripts/benchmark-mcp.js` | 22 | `const { spawn } = require("child_process");` |
| `desktop-app-vue/scripts/build-main.js` | 3 | `const { spawnSync } = require("child_process");` |
| `desktop-app-vue/scripts/build-main.js` | 123 | `spawnSync("git", ["rev-parse", "HEAD"], {` |
| `desktop-app-vue/scripts/build-win-with-deref.js` | 48 | `const { spawnSync } = require("child_process");` |
| `desktop-app-vue/scripts/build-win-with-deref.js` | 278 | `const result = spawnSync(process.execPath, [ebCli, ...ebArgs], {` |
| `desktop-app-vue/scripts/ci-performance-monitor.js` | 15 | `const { execSync } = require("child_process");` |
| `desktop-app-vue/scripts/ci-performance-monitor.js` | 31 | `const output = execSync(command, {` |
| `desktop-app-vue/scripts/conservative-lint-fix.js` | 15 | `const { execSync } = require("child_process");` |
| `desktop-app-vue/scripts/conservative-lint-fix.js` | 185 | `const result = execSync("npm run lint 2>&1", {` |
| `desktop-app-vue/scripts/cowork-ci-test-selector.js` | 4 | `const { spawnSync } = require("child_process");` |
| `desktop-app-vue/scripts/cowork-ci-test-selector.js` | 768 | `const result = spawn(` |
| `desktop-app-vue/scripts/cowork-ci-test-selector.js` | 1419 | `const result = spawn(command.executable, command.args, {` |
| `desktop-app-vue/scripts/cowork-doc-generator.js` | 16 | `const { execSync } = require("child_process");` |
| `desktop-app-vue/scripts/cowork-doc-generator.js` | 251 | `const output = execSync(command, { encoding: "utf-8", cwd: process.cwd() });` |
| `desktop-app-vue/scripts/cowork-doc-generator.js` | 273 | `const tag = execSync(` |
| `desktop-app-vue/scripts/cowork-pre-commit.js` | 14 | `const { execSync } = require("child_process");` |
| `desktop-app-vue/scripts/cowork-pre-commit.js` | 36 | `const output = execSync(` |
| `desktop-app-vue/scripts/cowork-test-selector.js` | 14 | `const { execSync } = require("child_process");` |
| `desktop-app-vue/scripts/cowork-test-selector.js` | 45 | `const output = execSync(command, {` |
| `desktop-app-vue/scripts/cowork-test-selector.js` | 339 | `execSync("npx vitest run", { stdio: "inherit" });` |
| `desktop-app-vue/scripts/cowork-test-selector.js` | 370 | `execSync(command, { stdio: "inherit", cwd: process.cwd() });` |
| `desktop-app-vue/scripts/cowork-test-selector.js` | 392 | `execSync("npx vitest run", { stdio: "inherit" });` |
| `desktop-app-vue/scripts/generate-icon.js` | 3 | `const { execSync } = require('child_process');` |
| `desktop-app-vue/scripts/generate-icon.js` | 36 | `execSync(`powershell -ExecutionPolicy Bypass -File "${tempScript}"`, {` |
| `desktop-app-vue/scripts/graph-packaged-electron-journey.mjs` | 7 | `import { spawn, spawnSync } from "node:child_process";` |
| `desktop-app-vue/scripts/graph-packaged-electron-journey.mjs` | 295 | `const updated = spawnSync(` |
| `desktop-app-vue/scripts/graph-packaged-electron-journey.mjs` | 341 | `const signed = spawnSync(` |
| `desktop-app-vue/scripts/graph-packaged-electron-journey.mjs` | 357 | `const verified = spawnSync(` |
| `desktop-app-vue/scripts/graph-packaged-electron-journey.mjs` | 378 | `const child = spawn(` |
| `desktop-app-vue/scripts/graph-packaged-electron-journey.mjs` | 522 | `const result = spawnSync("git", ["rev-parse", "HEAD"], {` |
| `desktop-app-vue/scripts/install-electron.cjs` | 3 | `const { spawnSync } = require("node:child_process");` |
| `desktop-app-vue/scripts/install-electron.cjs` | 15 | `const result = spawnSync(process.execPath, [installer], { stdio: "inherit" });` |
| `desktop-app-vue/scripts/install-native-messaging.js` | 10 | `const { exec } = require('child_process');` |
| `desktop-app-vue/scripts/lib/project-goal-native-dialog.cjs` | 6 | `const { execFile } = require("node:child_process");` |
| `desktop-app-vue/scripts/lib/project-goal-native-dialog.cjs` | 117 | `execFile(` |
| `desktop-app-vue/scripts/lib/project-goal-transfer-native.cjs` | 8 | `const { execFile } = require("node:child_process");` |
| `desktop-app-vue/scripts/lib/project-goal-transfer-native.cjs` | 118 | `execFile(` |
| `desktop-app-vue/scripts/pre-release-check.js` | 10 | `const { execSync } = require("child_process");` |
| `desktop-app-vue/scripts/pre-release-check.js` | 33 | `return execSync(command, {` |
| `desktop-app-vue/scripts/project-goal-encrypted-electron-probe.mjs` | 7 | `import { spawn } from "node:child_process";` |
| `desktop-app-vue/scripts/project-goal-encrypted-electron-probe.mjs` | 36 | `const child = spawn(executable, [fixture], {` |
| `desktop-app-vue/scripts/project-goal-native-journey.mjs` | 12 | `import { execFileSync } from "node:child_process";` |
| `desktop-app-vue/scripts/project-goal-native-journey.mjs` | 51 | `sourceSha: execFileSync("git", ["rev-parse", "HEAD"], {` |
| `desktop-app-vue/scripts/project-goal-native-journey.mjs` | 55 | `sourceStatus: execFileSync("git", ["status", "--short"], {` |
| `desktop-app-vue/scripts/project-goal-transfer-native-journey.mjs` | 11 | `import { execFileSync, spawnSync } from "node:child_process";` |
| `desktop-app-vue/scripts/project-goal-transfer-native-journey.mjs` | 41 | `sourceSha: execFileSync("git", ["rev-parse", "HEAD"], {` |
| `desktop-app-vue/scripts/project-goal-transfer-native-journey.mjs` | 45 | `sourceStatus: execFileSync("git", ["status", "--short"], {` |
| `desktop-app-vue/scripts/project-goal-transfer-native-journey.mjs` | 87 | `const result = spawnSync(` |
| `desktop-app-vue/scripts/release.js` | 30 | `const { execSync } = require("child_process");` |
| `desktop-app-vue/scripts/release.js` | 76 | `return execSync(command, {` |
| `desktop-app-vue/scripts/rules-validator.js` | 22 | `const { execSync } = require("child_process");` |
| `desktop-app-vue/scripts/rules-validator.js` | 590 | `pattern: /child_process\.exec\s*\(/,` |
| `desktop-app-vue/scripts/rules-validator.js` | 911 | `const auditResult = execSync("npm audit --json", {` |
| `desktop-app-vue/scripts/stage-macos-sqlite.js` | 4 | `const { execFileSync } = require("node:child_process");` |
| `desktop-app-vue/scripts/stage-macos-sqlite.js` | 14 | `execFileSync("lipo", [file, "-verify_arch", "x86_64", "arm64"]),` |
| `desktop-app-vue/scripts/sync-bundled-skill-capabilities.mjs` | 280 | `case "child_process":` |
| `desktop-app-vue/scripts/test-remote-e2e.js` | 7 | `const { spawn } = require('child_process');` |
| `desktop-app-vue/scripts/test-remote-e2e.js` | 34 | `const vitest = spawn('npx', ['vitest', 'run', testFile], {` |
| `desktop-app-vue/scripts/test-runner.js` | 6 | `const { spawn } = require('child_process');` |
| `desktop-app-vue/scripts/test-runner.js` | 48 | `const proc = this.spawn(command, args, {` |
| `desktop-app-vue/scripts/test-workflow-e2e.js` | 12 | `const { spawn } = require("child_process");` |
| `desktop-app-vue/scripts/test-workflow-e2e.js` | 50 | `const testProcess = spawn(` |
| `desktop-app-vue/scripts/verify-coding-agent-parity.js` | 1 | `const { spawnSync } = require("child_process");` |
| `desktop-app-vue/scripts/verify-coding-agent-parity.js` | 247 | `const result = spawnSync(step.command, step.args, {` |
| `desktop-app-vue/scripts/verify-macos-sqlite.js` | 5 | `const { execFileSync } = require("node:child_process");` |
| `desktop-app-vue/scripts/verify-macos-sqlite.js` | 22 | `return execFileSync("lipo", [path.join(binDir, binaries[0].name), "-archs"], {` |
| `desktop-app-vue/scripts/verify-macos-sqlite.js` | 44 | `execFileSync("lipo", [file, "-verify_arch", ...expected]);` |
| `packages/cli/scripts/app-server-overload-soak.mjs` | 1 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/app-server-overload-soak.mjs` | 39 | `return execFileSync("git", args, {` |
| `packages/cli/scripts/ax-transcript-audit-fragment.mjs` | 5 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/ax-transcript-audit-fragment.mjs` | 131 | `return execFileSync(` |
| `packages/cli/scripts/ax-transcript-audit-fragment.mjs` | 151 | `execFileSync(` |
| `packages/cli/scripts/background-agent-keeper-soak.mjs` | 14 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/background-agent-keeper-soak.mjs` | 309 | `const result = spawnSync("git", args, {` |
| `packages/cli/scripts/background-agent-keeper-soak.mjs` | 355 | `'import { spawn } from "node:child_process";',` |
| `packages/cli/scripts/background-agent-keeper-soak.mjs` | 367 | `'const descendant = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {',` |
| `packages/cli/scripts/build-linux-subreaper.mjs` | 6 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/build-linux-subreaper.mjs` | 44 | `const build = spawnSync(` |
| `packages/cli/scripts/build-web-panel.mjs` | 15 | `import { execFileSync, execSync } from "node:child_process";` |
| `packages/cli/scripts/build-web-panel.mjs` | 207 | `execSync("npm ci --include=dev --include=optional --legacy-peer-deps", {` |
| `packages/cli/scripts/build-web-panel.mjs` | 218 | `execFileSync(` |
| `packages/cli/scripts/build-web-panel.mjs` | 234 | `execSync("npm run build:no-sync", {` |
| `packages/cli/scripts/build-windows-node-null-v3.mjs` | 5 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/build-windows-node-null-v3.mjs` | 66 | `const result = spawnSync(executable, args, {` |
| `packages/cli/scripts/build-windows-node-runtime-adapter.mjs` | 5 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/build-windows-node-runtime-adapter.mjs` | 71 | `const result = spawnSync(executable, args, {` |
| `packages/cli/scripts/check-cli-startup.mjs` | 3 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/check-cli-startup.mjs` | 64 | `const result = spawnSync(process.execPath, [bin, ...entry.args], {` |
| `packages/cli/scripts/claude-code-increment-audit.mjs` | 4 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/claude-code-increment-audit.mjs` | 519 | `return execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/cli-mcp-security-soak.mjs` | 4 | `import { execFileSync, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/cli-mcp-security-soak.mjs` | 200 | `execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/cli-mcp-security-soak.mjs` | 208 | `return execFileSync(` |
| `packages/cli/scripts/cli-mcp-security-soak.mjs` | 847 | `const result = spawnSync(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 13 | `import { spawn, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 282 | `const result = spawnSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 292 | `const result = spawnSync(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 581 | `spawn(process.execPath, args, {` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 636 | `const probe = spawnSync(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 1325 | `const killer = spawn(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 2312 | `const terminal = pty.spawn(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 2413 | `const terminal = pty.spawn(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 2453 | `const screenReaderTerminal = pty.spawn(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 2576 | `const probe = pty.spawn(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 2687 | `? spawnSync(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 2700 | `: spawnSync("pbpaste", [], {` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 2745 | `const probe = spawnSync(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 2772 | `spawn(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 2823 | `spawn(` |
| `packages/cli/scripts/cli-reliability-soak.mjs` | 2866 | `spawnSync(` |
| `packages/cli/scripts/clipboard-image-host-smoke.mjs` | 313 | `const result = executionBroker.spawnSync(command, args, {` |
| `packages/cli/scripts/clipboard-image-host-smoke.mjs` | 486 | `spawn = (...args) => executionBroker.spawn(...args),` |
| `packages/cli/scripts/clipboard-image-host-smoke.mjs` | 490 | `const child = spawn("xclip", linuxClipboardOwnerArgs(filePath), {` |
| `packages/cli/scripts/clipboard-image-host-smoke.mjs` | 556 | `executionBroker.execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/codex-app-server-archived-replay.mjs` | 4 | `import { spawn, execFileSync } from "node:child_process";` |
| `packages/cli/scripts/codex-app-server-archived-replay.mjs` | 172 | `const reported = execFileSync(upstream.binary, ["--version"], {` |
| `packages/cli/scripts/codex-app-server-archived-replay.mjs` | 180 | `const child = spawn(` |
| `packages/cli/scripts/codex-app-server-compatibility.mjs` | 4 | `import { execFile, execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/codex-app-server-compatibility.mjs` | 99 | `return execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/codex-app-server-compatibility.mjs` | 109 | `const status = execFileSync(` |
| `packages/cli/scripts/codex-app-server-compatibility.mjs` | 137 | `execFile(` |
| `packages/cli/scripts/codex-app-server-compatibility.mjs` | 230 | `const child = spawn(` |
| `packages/cli/scripts/codex-app-server-history-probe.mjs` | 4 | `import { execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/codex-app-server-history-probe.mjs` | 502 | `const reported = execFileSync(upstream.binary, ["--version"], {` |
| `packages/cli/scripts/codex-app-server-history-probe.mjs` | 537 | `const child = spawn(` |
| `packages/cli/scripts/codex-app-server-turn-probe.mjs` | 5 | `import { execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/codex-app-server-turn-probe.mjs` | 585 | `execFileSync("git", args, {` |
| `packages/cli/scripts/codex-app-server-turn-probe.mjs` | 623 | `const reported = execFileSync(upstream.binary, ["--version"], {` |
| `packages/cli/scripts/codex-app-server-turn-probe.mjs` | 660 | `const child = spawn(` |
| `packages/cli/scripts/context-token-volcengine-live-probe.mjs` | 9 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/context-token-volcengine-live-probe.mjs` | 163 | `execFileSync("git", ["-C", repository, ...args], {` |
| `packages/cli/scripts/diagnostics/windows-node-null-v3-fixtures.mjs` | 3 | `const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');` |
| `packages/cli/scripts/diagnostics/windows-node-null-v3-fixtures.mjs` | 14 | `const result=cp.spawnSync(process.execPath,['--preserve-symlinks','--preserve-symlinks-main',__filename,scratch,'grandchild'],{stdio:'ignore',windowsHide:true,cwd:scratch,env:{...process.env,...contract.environment},timeout:3000});` |
| `packages/cli/scripts/diagnostics/windows-node-null-v3-fixtures.mjs` | 22 | `const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');` |
| `packages/cli/scripts/diagnostics/windows-node-null-v3-fixtures.mjs` | 33 | `const sync=cp.spawnSync(process.execPath,['--preserve-symlinks','--preserve-symlinks-main',child,scratch,'nested'],{stdio:'ignore',windowsHide:true,cwd:scratch,env,timeout:6000});` |
| `packages/cli/scripts/diagnostics/windows-node-null-v3-fixtures.mjs` | 37 | `const c=cp.spawn(process.execPath,['--preserve-symlinks','--preserve-symlinks-main',child,scratch,'concurrent-'+index],{stdio:'ignore',windowsHide:true,cwd:scratch,env});` |
| `packages/cli/scripts/diagnostics/windows-node-null-v3-fixtures.mjs` | 43 | `const detached=cp.spawnSync(process.execPath,[child,scratch,'unexpected-detached'],{stdio:'ignore',windowsHide:true,cwd:scratch,env,detached:true,timeout:1000});` |
| `packages/cli/scripts/diagnostics/windows-node-null-v3-fixtures.mjs` | 45 | `const missing=cp.spawnSync(process.execPath,[child,scratch,'unexpected-no-preload'],{stdio:'ignore',windowsHide:true,cwd:scratch,env:{...env,NODE_OPTIONS:''},timeout:1000});` |
| `packages/cli/scripts/diagnostics/windows-node-null-v3-preload.cjs` | 112 | `// No environment-controlled addon path and no global child_process patch.` |
| `packages/cli/scripts/diagnostics/windows-node-pipe-preload.cjs` | 112 | `// No environment-controlled addon path and no global child_process patch.` |
| `packages/cli/scripts/diagnostics/windows-node-runtime-preload.cjs` | 112 | `// No environment-controlled addon path and no global child_process patch.` |
| `packages/cli/scripts/event-runtime-recovery-drill.mjs` | 132 | `child = executionBroker.fork(scriptPath, ["--child", mode, dir], {` |
| `packages/cli/scripts/gen-process-spawn-inventory.mjs` | 3 | `* Generate (or byte-diff-check) an inventory of direct child_process usage.` |
| `packages/cli/scripts/gen-process-spawn-inventory.mjs` | 36 | `/(?:child_process\|node:child_process\|\b(?:cpDefault\|childProcess\|_deps\|deps)\.(?:spawn\|spawnSync\|exec\|execFile\|execSync\|execFileSync\|fork)\b\|\b(?:spawn\|spawnSync\|execFile\|execSync\|execFileSync\|fork)\s*\()/;` |
| `packages/cli/scripts/gen-process-spawn-inventory.mjs` | 105 | `/(?:child_process\|node:child_process)/.test(trimmed)` |
| `packages/cli/scripts/gen-process-spawn-inventory.mjs` | 118 | `/^message:\s*["'`].*child_process/.test(trimmed)` |
| `packages/cli/scripts/generate-transcript-sync-fixture.mjs` | 3 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/generate-transcript-sync-fixture.mjs` | 22 | `execFileSync(` |
| `packages/cli/scripts/governed-learning-volcengine-pilot.mjs` | 9 | `import { spawn, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/governed-learning-volcengine-pilot.mjs` | 43 | `const result = spawnSync(process.execPath, [bin, ...args], {` |
| `packages/cli/scripts/governed-learning-volcengine-pilot.mjs` | 99 | `const child = spawn(process.execPath, [servicePath], {` |
| `packages/cli/scripts/governed-learning-volcengine-pilot.mjs` | 131 | `const child = spawn(process.execPath, [servicePath], {` |
| `packages/cli/scripts/governed-learning-volcengine-pilot.mjs` | 163 | `const child = spawn(process.execPath, [servicePath], {` |
| `packages/cli/scripts/graph-agent-real-journey.mjs` | 2 | `import { execFileSync, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/graph-agent-real-journey.mjs` | 133 | `const head = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/graph-agent-real-journey.mjs` | 146 | `execFileSync("git", ["init"], { cwd: workspace, stdio: "ignore" });` |
| `packages/cli/scripts/graph-agent-real-journey.mjs` | 147 | `execFileSync(` |
| `packages/cli/scripts/graph-agent-real-journey.mjs` | 154 | `execFileSync("git", ["config", "user.name", "Graph Journey"], {` |
| `packages/cli/scripts/graph-agent-real-journey.mjs` | 158 | `execFileSync("git", ["add", "README.md"], { cwd: workspace });` |
| `packages/cli/scripts/graph-agent-real-journey.mjs` | 159 | `execFileSync("git", ["commit", "-m", "test: seed journey"], {` |
| `packages/cli/scripts/graph-agent-real-journey.mjs` | 164 | `const result = spawnSync(` |
| `packages/cli/scripts/graph-cli-store-cutover-journey.mjs` | 13 | `import { execFileSync, spawn, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/graph-cli-store-cutover-journey.mjs` | 56 | `const relaunched = spawnSync(` |
| `packages/cli/scripts/graph-cli-store-cutover-journey.mjs` | 660 | `const child = spawn(` |
| `packages/cli/scripts/graph-cli-store-cutover-journey.mjs` | 732 | `const actual = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/graph-collaboration-quality-eval.mjs` | 3 | `import { spawnSync, execFileSync } from "node:child_process";` |
| `packages/cli/scripts/graph-collaboration-quality-eval.mjs` | 623 | `const output = execFileSync("git", args, {` |
| `packages/cli/scripts/graph-collaboration-quality-eval.mjs` | 801 | `const result = spawnSync(process.execPath, [CLI_BIN, ...args], {` |
| `packages/cli/scripts/graph-collaboration-quality-eval.mjs` | 818 | `const result = spawnSync(process.execPath, [RUNTIME_PREFLIGHT_BIN], {` |
| `packages/cli/scripts/ide-input-performance-profile.mjs` | 7 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/ide-input-performance-profile.mjs` | 319 | `const actual = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/ide-input-performance-profile.mjs` | 325 | `execFileSync("git", ["ls-files", "--error-unmatch", "--", sourcePath], {` |
| `packages/cli/scripts/ide-input-performance-profile.mjs` | 330 | `execFileSync("git", ["diff", "--quiet", "HEAD", "--", ...SOURCE_PATHS], {` |
| `packages/cli/scripts/ide-roadmap-accessibility-performance.mjs` | 8 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/ide-roadmap-accessibility-performance.mjs` | 302 | `return execFileSync("git", args, {` |
| `packages/cli/scripts/ide-roadmap-accessibility-performance.mjs` | 312 | `execFileSync("git", args, {` |
| `packages/cli/scripts/ide-roadmap-accessibility-performance.mjs` | 339 | `return execFileSync("git", ["show", `${commit}:${filePath}`], {` |
| `packages/cli/scripts/ide-roadmap-accessibility-performance.mjs` | 574 | `const output = execFileSync("lsof", ["-p", String(process.pid)], {` |
| `packages/cli/scripts/ide-roadmap-accessibility-performance.mjs` | 581 | `const output = execFileSync(` |
| `packages/cli/scripts/ide-roadmap-accessibility-performance.mjs` | 726 | `const output = execFileSync(` |
| `packages/cli/scripts/ide-roadmap-accessibility-performance.mjs` | 750 | `const output = execFileSync(` |
| `packages/cli/scripts/ide-roadmap-browser-evidence.mjs` | 10 | `import { execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/ide-roadmap-browser-evidence.mjs` | 144 | `return execFileSync("git", args, {` |
| `packages/cli/scripts/ide-roadmap-browser-evidence.mjs` | 508 | `return spawn(executable, args, {` |
| `packages/cli/scripts/ide-roadmap-context-permission-matrix.mjs` | 4 | `import { execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/ide-roadmap-context-permission-matrix.mjs` | 255 | `const head = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/ide-roadmap-context-permission-matrix.mjs` | 259 | `const status = execFileSync(` |
| `packages/cli/scripts/ide-roadmap-context-permission-matrix.mjs` | 359 | `const child = spawn(process.execPath, args, {` |
| `packages/cli/scripts/ide-roadmap-context-permission-matrix.mjs` | 576 | `const sleeperChild = spawn(` |
| `packages/cli/scripts/ide-roadmap-execution-location-matrix.mjs` | 4 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/ide-roadmap-execution-location-matrix.mjs` | 203 | `const head = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/ide-roadmap-execution-location-matrix.mjs` | 208 | `const status = execFileSync(` |
| `packages/cli/scripts/ide-roadmap-live-provider-trajectory.mjs` | 1 | `import { execFileSync, fork } from "node:child_process";` |
| `packages/cli/scripts/ide-roadmap-live-provider-trajectory.mjs` | 650 | `head = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/ide-roadmap-live-provider-trajectory.mjs` | 736 | `const child = fork(LOOPBACK_CHILD, [fixtureFile], {` |
| `packages/cli/scripts/ide-roadmap-marketplace-supply-chain.mjs` | 4 | `import { execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/ide-roadmap-marketplace-supply-chain.mjs` | 203 | `const head = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/ide-roadmap-marketplace-supply-chain.mjs` | 208 | `const status = execFileSync(` |
| `packages/cli/scripts/ide-roadmap-marketplace-supply-chain.mjs` | 220 | `execFileSync(` |
| `packages/cli/scripts/ide-roadmap-marketplace-supply-chain.mjs` | 631 | `const child = spawn(process.execPath, args, {` |
| `packages/cli/scripts/ide-roadmap-mcp-security-gate.mjs` | 3 | `import { execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/ide-roadmap-mcp-security-gate.mjs` | 121 | `const child = spawn(plan.command, plan.args, plan.options);` |
| `packages/cli/scripts/ide-roadmap-mcp-security-gate.mjs` | 428 | `execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/ide-roadmap-safety-gate.mjs` | 182 | `const result = executionBroker.spawnSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/ide-roadmap-safety-gate.mjs` | 451 | `child = executionBroker.fork(scriptPath, ["--worker", ...workerArgs], {` |
| `packages/cli/scripts/implementation-plan-budget-egress.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/implementation-plan-budget-egress.mjs` | 159 | `sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/implementation-plan-evidence.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/implementation-plan-evidence.mjs` | 17 | `execFileSync("git", args, {` |
| `packages/cli/scripts/implementation-plan-status.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/implementation-plan-status.mjs` | 143 | `execFileSync("git", args, {` |
| `packages/cli/scripts/implementation-plan-volcengine-live.mjs` | 9 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/implementation-plan-volcengine-live.mjs` | 80 | `report.sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/linux-subreaper-package-smoke.mjs` | 7 | `import { spawn } from "node:child_process";` |
| `packages/cli/scripts/linux-subreaper-package-smoke.mjs` | 52 | `spawnSync() {` |
| `packages/cli/scripts/linux-subreaper-package-smoke.mjs` | 64 | `const {spawn}=require('node:child_process');` |
| `packages/cli/scripts/linux-subreaper-package-smoke.mjs` | 68 | `const leaf=spawn(process.execPath,[__filename,'leaf'],{detached:true,stdio:['ignore','ignore','ignore','ipc']});` |
| `packages/cli/scripts/macos-latest-sandbox-capability.mjs` | 6 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/macos-latest-sandbox-capability.mjs` | 40 | `const control = spawnSync(command, args, {` |
| `packages/cli/scripts/macos-latest-sandbox-capability.mjs` | 59 | `result = executionBroker.spawnSync(command, args, {` |
| `packages/cli/scripts/macos-mcp-launcher-build.mjs` | 7 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/macos-mcp-launcher-build.mjs` | 72 | `const result = spawnSync(command, args, {` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 8 | `import { spawn, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 232 | `child = spawn(plan.command, plan.args, plan.options);` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 343 | `const result = spawnSync(` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 423 | `const result = spawnSync(` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 467 | `const invalid = spawnSync(protocol.helperInstallPath, ["--invalid"], {` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 476 | `const gidZero = spawnSync(` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 629 | `const watcher = spawn(` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 774 | `child = executionBroker.spawn(prepared.command, prepared.args, {` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 888 | `const upgrade = spawnSync(` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 925 | `'const {spawn}=require("node:child_process");',` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 929 | `'try{const child=spawn("/bin/sh",["-c","echo $$ > \\"$1\\"; sleep 60","cc-live",marker],{detached:true,stdio:"ignore"});',` |
| `packages/cli/scripts/macos-mcp-launcher-live-test.mjs` | 1042 | `const parent = spawn(` |
| `packages/cli/scripts/mcp-lifecycle-profile.mjs` | 2 | `import { execFile } from "node:child_process";` |
| `packages/cli/scripts/mcp-lifecycle-profile.mjs` | 253 | `execFile(` |
| `packages/cli/scripts/mcp-reference-interop.mjs` | 3 | `import { execFileSync, fork, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/mcp-reference-interop.mjs` | 37 | `const child = fork(` |
| `packages/cli/scripts/mcp-reference-interop.mjs` | 107 | `const child = fork(` |
| `packages/cli/scripts/mcp-reference-interop.mjs` | 516 | `commit: execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/mcp-reference-interop.mjs` | 521 | `clean: !execFileSync(` |
| `packages/cli/scripts/memory-compound-query-benchmark.mjs` | 7 | `import { spawnSync, execFileSync } from "node:child_process";` |
| `packages/cli/scripts/memory-compound-query-benchmark.mjs` | 229 | `execFileSync("git", args, {` |
| `packages/cli/scripts/memory-compound-query-benchmark.mjs` | 750 | `child = spawnSync(` |
| `packages/cli/scripts/memory-mixed-concurrency-benchmark.mjs` | 7 | `import { fork } from "node:child_process";` |
| `packages/cli/scripts/memory-mixed-concurrency-benchmark.mjs` | 90 | `const child = fork(script, ["--worker"], {` |
| `packages/cli/scripts/memory-query-index-benchmark.mjs` | 3 | `import { spawnSync, execFileSync } from "node:child_process";` |
| `packages/cli/scripts/memory-query-index-benchmark.mjs` | 201 | `sourceHead: execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/memory-query-index-benchmark.mjs` | 204 | `workingTree: execFileSync(` |
| `packages/cli/scripts/memory-query-index-benchmark.mjs` | 273 | `const child = spawnSync(` |
| `packages/cli/scripts/memory-query-index-benchmark.node-test.mjs` | 5 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/memory-query-index-benchmark.node-test.mjs` | 41 | `const child = spawnSync(` |
| `packages/cli/scripts/native-signed-install-gate.mjs` | 18 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/native-signed-install-gate.mjs` | 227 | `const result = spawnSync(command, args, {` |
| `packages/cli/scripts/persistent-capacity-benchmark.mjs` | 12 | `import { execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/persistent-capacity-benchmark.mjs` | 419 | `const child = spawn(process.execPath, args, {` |
| `packages/cli/scripts/persistent-capacity-benchmark.mjs` | 767 | `const head = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/persistent-capacity-benchmark.mjs` | 779 | `const dirtyLines = execFileSync(` |
| `packages/cli/scripts/probe-mcp-task-durable.mjs` | 2 | `import { spawn } from "node:child_process";` |
| `packages/cli/scripts/probe-mcp-task-durable.mjs` | 105 | `const child = spawn(process.execPath, [worker], {` |
| `packages/cli/scripts/probe-mcp-task-durable.mjs` | 170 | `const child = spawn(process.execPath, [join(cliRoot, "bin/chainlesschain.js"), ...args], {` |
| `packages/cli/scripts/probe-mcp-task-model-continuation.mjs` | 2 | `import { spawn } from "node:child_process";` |
| `packages/cli/scripts/probe-mcp-task-model-continuation.mjs` | 88 | `const child = spawn(process.execPath, args, {` |
| `packages/cli/scripts/probe-mcp-task-reference.mjs` | 4 | `import { spawn } from "node:child_process";` |
| `packages/cli/scripts/probe-mcp-task-reference.mjs` | 69 | `const p = spawn(process.execPath, args, {` |
| `packages/cli/scripts/record-replay-ui-journey.mjs` | 4 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/record-replay-ui-journey.mjs` | 77 | `return execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/review-model-catalog.mjs` | 5 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/review-model-catalog.mjs` | 53 | `execFileSync("git", ["-C", repository, ...args], {` |
| `packages/cli/scripts/run-claude-security-map-tests.mjs` | 4 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/run-claude-security-map-tests.mjs` | 94 | `const result = spawnSync(invocation.executable, invocation.args, {` |
| `packages/cli/scripts/run-parent-diagnostic.mjs` | 3 | `import { spawn, execFileSync } from "node:child_process";` |
| `packages/cli/scripts/run-parent-diagnostic.mjs` | 14 | `execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();` |
| `packages/cli/scripts/run-parent-diagnostic.mjs` | 56 | `driverSha: execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/run-parent-diagnostic.mjs` | 67 | `const child = spawn(process.execPath, args, {` |
| `packages/cli/scripts/run-vitest-with-worker-retry.mjs` | 3 | `import { spawn } from "node:child_process";` |
| `packages/cli/scripts/scheduler-kernel-soak.mjs` | 4 | `import { execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/scheduler-kernel-soak.mjs` | 360 | `const headSha = execFileSync("git", ["rev-parse", "HEAD"], options)` |
| `packages/cli/scripts/scheduler-kernel-soak.mjs` | 363 | `const changes = execFileSync(` |
| `packages/cli/scripts/scheduler-kernel-soak.mjs` | 1126 | `const child = spawn(process.execPath, argumentsList, {` |
| `packages/cli/scripts/scheduler-kernel-soak.mjs` | 1401 | `// child_process "close" is authoritative for the spawned process. A` |
| `packages/cli/scripts/scheduler-kernel-soak.mjs` | 1447 | `const output = execFileSync(` |
| `packages/cli/scripts/scheduler-reliability-soak.mjs` | 4 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/scheduler-reliability-soak.mjs` | 125 | `execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/scheduler-reliability-soak.mjs` | 133 | `return execFileSync(` |
| `packages/cli/scripts/session-host-consistency-gate.mjs` | 22 | `import { execFileSync, fork, spawn } from "node:child_process";` |
| `packages/cli/scripts/session-host-consistency-gate.mjs` | 191 | `return execFileSync("git", args, {` |
| `packages/cli/scripts/session-host-consistency-gate.mjs` | 201 | `execFileSync("git", args, {` |
| `packages/cli/scripts/session-host-consistency-gate.mjs` | 248 | `const child = spawn(process.execPath, [WS_CLAIM_RACE_WORKER, ...args], {` |
| `packages/cli/scripts/session-host-consistency-gate.mjs` | 1752 | `const child = fork(SESSION_HOST_LEASE_CHILD, [stateRoot, sessionId], {` |
| `packages/cli/scripts/session-message-reliability-soak.mjs` | 4 | `import { execFileSync, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/session-message-reliability-soak.mjs` | 99 | `execFileSync("git", args, {` |
| `packages/cli/scripts/session-message-reliability-soak.mjs` | 346 | `return spawnSync(` |
| `packages/cli/scripts/session-scale-gate.mjs` | 17 | `import { spawn, execFileSync } from "node:child_process";` |
| `packages/cli/scripts/session-scale-gate.mjs` | 268 | `return execFileSync("git", args, {` |
| `packages/cli/scripts/session-scale-gate.mjs` | 278 | `execFileSync("git", args, {` |
| `packages/cli/scripts/session-scale-gate.mjs` | 311 | `const child = spawn(command, args, {` |
| `packages/cli/scripts/session-ux-audit-fragment.mjs` | 5 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/session-ux-audit-fragment.mjs` | 257 | `return execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/session-ux-audit-fragment.mjs` | 288 | `return execFileSync(` |
| `packages/cli/scripts/session-ux-audit-fragment.mjs` | 308 | `execFileSync(` |
| `packages/cli/scripts/soak-host-metrics.mjs` | 1 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 3 | `import { execFileSync, spawn, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 385 | `const result = spawnSync("git", safeGitArguments(root, args), {` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 1026 | `const result = spawnSync(` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 1041 | `const result = spawnSync(` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 1055 | `const result = spawnSync(` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 1087 | `const unstaged = spawnSync(` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 1097 | `const staged = spawnSync(` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 1132 | `const result = spawnSync(` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 1430 | `return execFileSync("git", safeGitArguments(repo, args), {` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 1618 | `const child = spawn(` |
| `packages/cli/scripts/team-distributed-soak.mjs` | 1872 | `executionBroker.execFileSync("git", ["status", "--porcelain"], {` |
| `packages/cli/scripts/team-fairness-soak.mjs` | 4 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/team-fairness-soak.mjs` | 106 | `execFileSync("git", args, {` |
| `packages/cli/scripts/test-coding-agent-parity.mjs` | 34 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/test-coding-agent-parity.mjs` | 103 | `const r = spawnSync(cmd, args, {` |
| `packages/cli/scripts/test-runtime-convergence.mjs` | 29 | `if (!broker \|\| typeof broker.spawn !== "function") throw new Error("missing spawn()");` |
| `packages/cli/scripts/test-runtime-e2e.cjs` | 59 | `broker.spawnSync(process.execPath, ["-e", "process.stdout.write('hello from e2e test')"], {` |
| `packages/cli/scripts/verify-claude-code-increment-source-runs.mjs` | 4 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify-claude-code-increment-source-runs.mjs` | 374 | `execFileSync("git", ["show", `${commit}:${producerPath}`], {` |
| `packages/cli/scripts/verify-claude-security-map.mjs` | 5 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify-claude-security-map.mjs` | 162 | `return execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify-claude-security-map.mjs` | 184 | `const bytes = execFileSync(` |
| `packages/cli/scripts/verify-ide-roadmap-browser-evidence.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify-ide-roadmap-browser-evidence.mjs` | 120 | `const bytes = execFileSync(` |
| `packages/cli/scripts/verify-ide-roadmap-browser-evidence.mjs` | 135 | `execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify-ide-roadmap-execution-location.mjs` | 4 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify-ide-roadmap-execution-location.mjs` | 412 | `const head = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify-ide-roadmap-execution-location.mjs` | 424 | `execFileSync("git", ["cat-file", "-t", objectName], {` |
| `packages/cli/scripts/verify-ide-roadmap-execution-location.mjs` | 432 | `const bytes = execFileSync("git", ["cat-file", "blob", objectName], {` |
| `packages/cli/scripts/verify-ide-roadmap-fixtures.mjs` | 2 | `import { execFileSync as nodeExecFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify-ide-roadmap-fixtures.mjs` | 957 | `execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify-ide-roadmap-fixtures.mjs` | 964 | `execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], {` |
| `packages/cli/scripts/verify-ide-roadmap-marketplace-supply-chain.mjs` | 4 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify-ide-roadmap-marketplace-supply-chain.mjs` | 115 | `return execFileSync("git", args, {` |
| `packages/cli/scripts/verify-mcp-lifecycle-increments.mjs` | 5 | `import { execFileSync, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/verify-mcp-lifecycle-increments.mjs` | 114 | `execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify-mcp-lifecycle-increments.mjs` | 145 | `const objectType = execFileSync("git", ["cat-file", "-t", objectName], {` |
| `packages/cli/scripts/verify-mcp-lifecycle-increments.mjs` | 155 | `return execFileSync("git", ["cat-file", "blob", objectName], {` |
| `packages/cli/scripts/verify-mcp-lifecycle-increments.mjs` | 194 | `const result = spawnSync(` |
| `packages/cli/scripts/verify-npm-reused-package-tree.mjs` | 3 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify-npm-reused-package-tree.mjs` | 26 | `return execFileSync("git", args, {` |
| `packages/cli/scripts/verify-parent-diagnostic.mjs` | 6 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/verify-parent-diagnostic.mjs` | 31 | `assert.equal(require('node:child_process').spawn.name, 'spawn');` |
| `packages/cli/scripts/verify-parent-diagnostic.mjs` | 43 | `const { fork } = require('node:child_process');` |
| `packages/cli/scripts/verify-parent-diagnostic.mjs` | 45 | `const child = fork(process.argv[2], [process.argv[3]], {stdio:'pipe'});` |
| `packages/cli/scripts/verify-parent-diagnostic.mjs` | 64 | `const result = spawnSync(` |
| `packages/cli/scripts/verify-parent-diagnostic.mjs` | 137 | `"worker child_process unchanged",` |
| `packages/cli/scripts/verify-rc-default-audit.mjs` | 4 | `import { execFileSync, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/verify-rc-default-audit.mjs` | 141 | `execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify-rc-default-audit.mjs` | 161 | `const committed = execFileSync(` |
| `packages/cli/scripts/verify-rc-default-audit.mjs` | 194 | `const result = spawnSync(` |
| `packages/cli/scripts/verify-rc-default-audit.mjs` | 242 | `const result = spawnSync(` |
| `packages/cli/scripts/verify-release-gates.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify-release-gates.mjs` | 138 | `execFileSync("git", args, { cwd, encoding: "utf8", timeout: 30000 });` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 8 | `import { execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 133 | `const committed = execFileSync(` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 206 | `const resolved = execFileSync(locator, [command], { encoding: "utf8" })` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 223 | `const child = spawn(process.execPath, [SCRIPT_PATH, ...args], {` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 299 | `const child = spawn(` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 644 | `const recoveredRaw = execFileSync(` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 746 | `execFileSync(` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 787 | `execFileSync(` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 883 | `execFileSync(javac, ["-encoding", "UTF-8", "-d", classes, ...javaSources], {` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 888 | `execFileSync(` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 906 | `const javaVersion = execFileSync(javac, ["-version"], {` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 926 | `const current = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify-session-message-fabric.mjs` | 1001 | `const current = execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify-session-runtime-retention.mjs` | 4 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify-session-runtime-retention.mjs` | 225 | `return execFileSync("git", args, {` |
| `packages/cli/scripts/verify-session-runtime-retention.mjs` | 249 | `return execFileSync("git", ["show", `${headSha}:${repoPath}`], {` |
| `packages/cli/scripts/verify-session-runtime-retention.mjs` | 359 | `execFileSync(` |
| `packages/cli/scripts/verify-session-runtime-retention.mjs` | 775 | `execFileSync(process.execPath, ["--expose-gc", SCRIPT_PATH], {` |
| `packages/cli/scripts/verify01-campaign-repair.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-campaign-repair.mjs` | 176 | `const tracked = execFileSync(` |
| `packages/cli/scripts/verify01-first-run-cli-diagnostic.mjs` | 6 | `import { spawn, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-first-run-cli-diagnostic.mjs` | 99 | `const child = spawn(command, args, {` |
| `packages/cli/scripts/verify01-first-run-cli-diagnostic.mjs` | 414 | `return spawnSync(command, args, options);` |
| `packages/cli/scripts/verify01-native-candidate-preflight.mjs` | 3 | `import { execFile } from "node:child_process";` |
| `packages/cli/scripts/verify01-native-capsule.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-native-capsule.mjs` | 130 | `: execFileSync(` |
| `packages/cli/scripts/verify01-native-plugin-artifact.mjs` | 7 | `import { execFile } from "node:child_process";` |
| `packages/cli/scripts/verify01-native-plugin-artifact.mjs` | 100 | `execFile("gh", args, options, (error, stdout) => {` |
| `packages/cli/scripts/verify01-native-preflight.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-native-preflight.mjs` | 169 | `execFileSync("git", ["-C", repository, "show", `${commit}:${file}`], {` |
| `packages/cli/scripts/verify01-native-review-admission.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-native-review-admission.mjs` | 159 | `execFileSync("git", ["-C", repository, "show", `${commit}:${file}`], {` |
| `packages/cli/scripts/verify01-native-task-campaign.mjs` | 10 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-native-task-campaign.mjs` | 298 | `execFileSync(` |
| `packages/cli/scripts/verify01-native-task-campaign.mjs` | 312 | `execFileSync(archiveExtractor(), ["-xf", archive, "-C", workspace], {` |
| `packages/cli/scripts/verify01-native-task-campaign.mjs` | 697 | `return `const {spawn}=require('node:child_process');const a=process.argv.slice(2);if(a[0]==='agent')a.push(...${JSON.stringify(flags)});const c=spawn(${JSON.stringify(process.execPath)},[${JSON.stringify(cliPath)},...a],{stdio:'inherit',env:{...process.env,CC_TASK_WORKLOG:'0'}});c.on('error',e=>{console.error(e.message);process.exitCode=1});c.on('exit',code=>{process.exitCode=code??1});`;` |
| `packages/cli/scripts/verify01-native-task-campaign.mjs` | 997 | `execFileSync("git", args, {` |
| `packages/cli/scripts/verify01-native-task-campaign.mjs` | 1078 | `const committed = execFileSync("git", ["show", `${sourceSha}:${file}`], {` |
| `packages/cli/scripts/verify01-native-task-checker.mjs` | 14 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-native-task-checker.mjs` | 520 | `execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify01-native-task-checker.mjs` | 602 | `execFileSync("docker", ["image", "inspect", imageId], { encoding: "utf8" }),` |
| `packages/cli/scripts/verify01-native-task-checker.mjs` | 624 | `execFileSync(` |
| `packages/cli/scripts/verify01-native-task-checker.mjs` | 776 | `execFileSync(` |
| `packages/cli/scripts/verify01-native-toolchain-prepare.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-native-toolchain-prepare.mjs` | 229 | `execFileSync("git", ["-C", repository, ...args], {` |
| `packages/cli/scripts/verify01-native-toolchain.mjs` | 7 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-native-toolchain.mjs` | 125 | `execFileSync("git", ["-C", repository, "show", `${commit}:${file}`], {` |
| `packages/cli/scripts/verify01-openai-transport-preload.mjs` | 58 | `return `const {spawn}=require('node:child_process');const args=process.argv.slice(2);${context}const prefix=args[0]==='agent'?['--import',${JSON.stringify(preload)}]:[];const child=spawn(process.execPath,[...prefix,${JSON.stringify(cliPath)},...args],{stdio:'inherit',env:process.env,windowsHide:true});child.on('error',e=>{console.error(e.message);process.exitCode=1});child.on('exit',code=>{process.exitCode=code??1});`;` |
| `packages/cli/scripts/verify01-prerelease-package-set.mjs` | 15 | `import { execFile } from "node:child_process";` |
| `packages/cli/scripts/verify01-public-install-diagnostic.mjs` | 11 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public-install-diagnostic.mjs` | 305 | `execFileSync("git", ["-C", REPOSITORY, ...args], {` |
| `packages/cli/scripts/verify01-public-vscode-matrix-diagnostic.mjs` | 39 | `return `const {spawn}=require('node:child_process');const args=process.argv.slice(2);if(args[0]==='agent')args.push(...${JSON.stringify(flags)});const child=spawn(${JSON.stringify(node)},[${JSON.stringify(cli)},...args],{stdio:'inherit',env:process.env});child.on('error',e=>{console.error(e.message);process.exitCode=1});child.on('exit',(code)=>{process.exitCode=code??1});`;` |
| `packages/cli/scripts/verify01-public138-collect.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public138-collect.mjs` | 28 | `execFileSync("gh", ["api", `repos/${repo}${route}`], {` |
| `packages/cli/scripts/verify01-public138-collect.mjs` | 106 | `execFileSync("python3", [` |
| `packages/cli/scripts/verify01-public138-dispatch.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public138-dispatch.mjs` | 85 | `execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();` |
| `packages/cli/scripts/verify01-public138-dispatch.mjs` | 152 | `const raw = execFileSync("gh", args, {` |
| `packages/cli/scripts/verify01-public138-package-snapshot.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public138-package-snapshot.mjs` | 25 | `execFileSync(file, args, {` |
| `packages/cli/scripts/verify01-public139-assisted-check.mjs` | 8 | `import { execFileSync, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public139-assisted-check.mjs` | 33 | `execFileSync("docker", ["image", "inspect", manifest.imageId]),` |
| `packages/cli/scripts/verify01-public139-assisted-check.mjs` | 47 | `execFileSync(` |
| `packages/cli/scripts/verify01-public139-assisted-check.mjs` | 61 | `execFileSync("tar", ["-xf", archive, "-C", workspace], { timeout: 120000 });` |
| `packages/cli/scripts/verify01-public139-assisted-check.mjs` | 78 | `executionSource: execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify01-public139-assisted-check.mjs` | 107 | `const execution = spawnSync(` |
| `packages/cli/scripts/verify01-public139-collect.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public139-collect.mjs` | 66 | `execFileSync("gh", ["api", `repos/${repo}${route}`], {` |
| `packages/cli/scripts/verify01-public139-collect.mjs` | 93 | `execFileSync("git", ["show", `${source}:${dispatch.packageSetPath}`]),` |
| `packages/cli/scripts/verify01-public139-collect.mjs` | 144 | `execFileSync("python3", [` |
| `packages/cli/scripts/verify01-public139-collect.mjs` | 250 | `collectorSource: execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify01-public139-dispatch.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public139-dispatch.mjs` | 123 | `execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();` |
| `packages/cli/scripts/verify01-public139-dispatch.mjs` | 185 | `const proof = execFileSync("git", [` |
| `packages/cli/scripts/verify01-public139-dispatch.mjs` | 221 | `const raw = execFileSync("gh", args, {` |
| `packages/cli/scripts/verify01-public139-package-snapshot.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public139-package-snapshot.mjs` | 26 | `execFileSync(file, args, {` |
| `packages/cli/scripts/verify01-public139-r2-package-snapshot.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public139-r2-package-snapshot.mjs` | 25 | `execFileSync(file, args, {` |
| `packages/cli/scripts/verify01-public140-collect.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public140-collect.mjs` | 21 | `execFileSync("gh", ["auth", "token"], {` |
| `packages/cli/scripts/verify01-public140-collect.mjs` | 53 | `return execFileSync("gh", ["api", `repos/${repo}${route}`], {` |
| `packages/cli/scripts/verify01-public140-collect.mjs` | 106 | `execFileSync("git", ["show", `${source}:${dispatch.packageSetPath}`]),` |
| `packages/cli/scripts/verify01-public140-collect.mjs` | 277 | `collectorSource: execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify01-public140-dispatch.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public140-dispatch.mjs` | 95 | `execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();` |
| `packages/cli/scripts/verify01-public140-dispatch.mjs` | 181 | `const raw = execFileSync("gh", args, {` |
| `packages/cli/scripts/verify01-public140-package-snapshot.mjs` | 12 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public140-package-snapshot.mjs` | 32 | `execFileSync(file, args, {` |
| `packages/cli/scripts/verify01-public140-package-snapshot.mjs` | 91 | `const zip = execFileSync(` |
| `packages/cli/scripts/verify01-public140-preflight.mjs` | 5 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-public140-preflight.mjs` | 66 | `execFileSync("gh", ["auth", "token"], {` |
| `packages/cli/scripts/verify01-public140-preflight.mjs` | 70 | `const official = execFileSync(` |
| `packages/cli/scripts/verify01-read-harness-audit.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-read-harness-audit.mjs` | 21 | `const bytes = execFileSync("git", ["show", `${frozenCommit}:${relative}`], {` |
| `packages/cli/scripts/verify01-release-candidate-replay.mjs` | 8 | `import { execFile } from "node:child_process";` |
| `packages/cli/scripts/verify01-review-pack-diagnostic.mjs` | 10 | `import { execFileSync, spawnSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-review-pack-diagnostic.mjs` | 27 | `execFileSync(name, args, {` |
| `packages/cli/scripts/verify01-review-pack-diagnostic.mjs` | 469 | `const result = spawnSync(` |
| `packages/cli/scripts/verify01-review-pack.mjs` | 9 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-review-pack.mjs` | 97 | `execFileSync(` |
| `packages/cli/scripts/verify01-review-pricing-diagnostic.mjs` | 11 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-review-pricing-diagnostic.mjs` | 93 | `const bytes = execFileSync(` |
| `packages/cli/scripts/verify01-review-pricing-diagnostic.mjs` | 147 | `execFileSync(name, args, {` |
| `packages/cli/scripts/verify01-review-runtime.mjs` | 7 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-review-runtime.mjs` | 167 | `return spawn(binary, ["--host", host, ...args], { ...options, env });` |
| `packages/cli/scripts/verify01-volcengine-fresh-collect.mjs` | 6 | `import { execFileSync } from "node:child_process";` |
| `packages/cli/scripts/verify01-volcengine-fresh-collect.mjs` | 48 | `execFileSync("gh", ["api", `repos/${repository}${route}`], {` |
| `packages/cli/scripts/verify01-volcengine-fresh-collect.mjs` | 70 | `hash(execFileSync("git", ["show", `${values.source}:${packageFile}`])),` |
| `packages/cli/scripts/verify01-volcengine-fresh-collect.mjs` | 271 | `collectionSource: execFileSync("git", ["rev-parse", "HEAD"], {` |
| `packages/cli/scripts/verify01-volcengine-task-diagnostic.mjs` | 11 | `import { execFileSync, spawn } from "node:child_process";` |
| `packages/cli/scripts/verify01-volcengine-task-diagnostic.mjs` | 80 | `execFileSync(name, args, {` |
| `packages/cli/scripts/verify01-volcengine-task-diagnostic.mjs` | 627 | `const child = spawn(executable, args, {` |
| `packages/cli/scripts/vitest-parent-diagnostic.cjs` | 12 | `const cp = require("node:child_process");` |
| `packages/cli/scripts/vitest-worker-diagnostic.cjs` | 6 | `const childProcess = require("node:child_process");` |
| `packages/cli/scripts/windows-acl-progress-probe.mjs` | 8 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/windows-acl-progress-probe.mjs` | 33 | `spawnSync(exe, commandArgs, options) {` |
| `packages/cli/scripts/windows-acl-progress-probe.mjs` | 35 | `const result = spawnSync(exe, commandArgs, options);` |
| `packages/cli/scripts/windows-acl-progress-probe.mjs` | 145 | `const result = spawnSync(` |
| `packages/cli/scripts/windows-all-file-stdio-diagnostic.mjs` | 24 | `const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');` |
| `packages/cli/scripts/windows-all-file-stdio-diagnostic.mjs` | 31 | `result=cp.spawnSync(process.execPath,['--preserve-symlinks','--preserve-symlinks-main',path.join(workspace,'child.cjs')],{stdio:descriptors,windowsHide:true,timeout:2000});` |
| `packages/cli/scripts/windows-appcontainer-pipe-diagnostic.mjs` | 7 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/windows-appcontainer-pipe-diagnostic.mjs` | 42 | `const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');` |
| `packages/cli/scripts/windows-appcontainer-pipe-diagnostic.mjs` | 47 | `const result=cp.spawnSync(path.join(workspace,'pipe-api-probe.exe'),[],{stdio:'inherit',windowsHide:true,timeout:5000});` |
| `packages/cli/scripts/windows-appcontainer-pipe-diagnostic.mjs` | 54 | `let value;try{value=cp.spawnSync(process.execPath,['--preserve-symlinks','--preserve-symlinks-main',child],{stdio:[mode==='ignore-stdin'?'ignore':mode==='inherit-stdin'?'inherit':input,out,err],windowsHide:true,timeout:1200});}` |
| `packages/cli/scripts/windows-appcontainer-pipe-diagnostic.mjs` | 222 | `const compiled = spawnSync(` |
| `packages/cli/scripts/windows-appcontainer-pipe-diagnostic.mjs` | 239 | `const host = spawnSync(binary, [], {` |
| `packages/cli/scripts/windows-esbuild-api-trace.mjs` | 6 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/windows-esbuild-api-trace.mjs` | 276 | `const run = spawnSync(compiler, args, {` |
| `packages/cli/scripts/windows-esbuild-private-map-service.mjs` | 6 | `import childProcess from "node:child_process";` |
| `packages/cli/scripts/windows-esbuild-private-map-service.mjs` | 327 | `const originalSpawn = childProcess.spawn;` |
| `packages/cli/scripts/windows-esbuild-private-map-service.mjs` | 366 | `childProcess.spawn = (command, args, options) => {` |
| `packages/cli/scripts/windows-esbuild-private-map-service.mjs` | 491 | `childProcess.spawn = originalSpawn;` |
| `packages/cli/scripts/windows-esbuild-private-map.mjs` | 6 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/windows-esbuild-private-map.mjs` | 370 | `const run = spawnSync(compiler, args, {` |
| `packages/cli/scripts/windows-esbuild-private-map.mjs` | 413 | `const run = spawnSync(` |
| `packages/cli/scripts/windows-job-custodian-crash-probe.mjs` | 6 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/windows-job-custodian-crash-probe.mjs` | 51 | `const result = spawnSync(command, args, {` |
| `packages/cli/scripts/windows-job-recovery-probe.mjs` | 6 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/windows-job-recovery-probe.mjs` | 59 | `const build = spawnSync(` |
| `packages/cli/scripts/windows-job-recovery-probe.mjs` | 94 | `const native = spawnSync(executable, ["probe", executionId], {` |
| `packages/cli/scripts/windows-job-recovery-probe.mjs` | 126 | `? spawnSync(executable, ["probe-unassigned", unassignedId], {` |
| `packages/cli/scripts/windows-node-pipe-diagnostic.mjs` | 23 | `const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');` |
| `packages/cli/scripts/windows-node-pipe-diagnostic.mjs` | 43 | `const sync=cp.spawnSync(contract.executable,[...execArgv,child,'sync'],{encoding:'utf8',windowsHide:true,timeout:3000,maxBuffer:65536,env,input});` |
| `packages/cli/scripts/windows-node-pipe-diagnostic.mjs` | 50 | `const processChild=cp.spawn(contract.executable,[...execArgv,child,'async'],{windowsHide:true,env,stdio:['pipe','pipe','pipe']});` |
| `packages/cli/scripts/windows-node-pipe-diagnostic.mjs` | 64 | `const processChild=cp.fork(child,['fork'],{execPath:contract.executable,execArgv,windowsHide:true,env,stdio:['pipe','pipe','pipe','ipc']});` |
| `packages/cli/scripts/windows-node-private-v4-diagnostic.mjs` | 6 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/windows-node-private-v4-diagnostic.mjs` | 327 | `const run = spawnSync(compiler, args, {` |
| `packages/cli/scripts/windows-node-private-v4-diagnostic.mjs` | 615 | `const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),{pathToFileURL}=require('node:url');` |
| `packages/cli/scripts/windows-node-private-v4-diagnostic.mjs` | 657 | `const run = spawnSync(` |
| `packages/cli/scripts/windows-node-runtime-diagnostic.mjs` | 29 | `const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');` |
| `packages/cli/scripts/windows-node-runtime-diagnostic.mjs` | 70 | `const sync=cp.spawnSync(contract.executable,[...execArgv,child,'sync'],{encoding:'utf8',windowsHide:true,timeout:3000,maxBuffer:65536,env,input});` |
| `packages/cli/scripts/windows-node-runtime-diagnostic.mjs` | 77 | `const processChild=cp.spawn(contract.executable,[...execArgv,child,'async'],{windowsHide:true,env,stdio:['pipe','pipe','pipe']});` |
| `packages/cli/scripts/windows-node-runtime-diagnostic.mjs` | 91 | `const processChild=cp.fork(child,['fork'],{execPath:contract.executable,execArgv,windowsHide:true,env,stdio:['pipe','pipe','pipe','ipc']});` |
| `packages/cli/scripts/windows-realpath-api-diagnostic.mjs` | 5 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/windows-realpath-api-diagnostic.mjs` | 131 | `const build = spawnSync(` |
| `packages/cli/scripts/windows-realpath-api-diagnostic.mjs` | 166 | `const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');` |
| `packages/cli/scripts/windows-realpath-api-diagnostic.mjs` | 168 | `const result=cp.spawnSync(path.join(workspace,'probe.exe'),[workspace,scratch],{stdio:'inherit',windowsHide:true,timeout:5000});` |
| `packages/cli/scripts/windows-rollup-gnu-forwarder.mjs` | 6 | `import { spawnSync } from "node:child_process";` |
| `packages/cli/scripts/windows-rollup-gnu-forwarder.mjs` | 288 | `const result = spawnSync(compiler, args, {` |

## test

| File | Line | Match |
| --- | ---: | --- |
| `desktop-app-vue/scripts/__tests__/install-electron.test.mjs` | 2 | `import { spawnSync } from "node:child_process";` |
| `desktop-app-vue/scripts/__tests__/install-electron.test.mjs` | 32 | `return spawnSync(process.execPath, [script], {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/app-server-pilot.test.js` | 570 | `FakePilotClient.options.spawn("node", ["cli.js"], {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/coding-agent-bridge.test.js` | 75 | `_deps.spawn = vi.fn(() => mockProcess);` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/coding-agent-bridge.test.js` | 99 | `expect(_deps.spawn).toHaveBeenCalledTimes(1);` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/coding-agent-bridge.test.js` | 100 | `expect(_deps.spawn.mock.calls[0][2]).toMatchObject({` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/coding-agent-bridge.test.js` | 125 | `expect(_deps.spawn.mock.calls[0][2].env).toMatchObject({` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/coding-agent-bridge.test.js` | 149 | `expect(_deps.spawn).toHaveBeenCalledTimes(1);` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/coding-agent-bridge.test.js` | 155 | `_deps.spawn.mockClear();` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/coding-agent-bridge.test.js` | 158 | `expect(_deps.spawn).not.toHaveBeenCalled();` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/desktop-graph-ipc-journey.test.js` | 4 | `import { spawn } from "node:child_process";` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/desktop-graph-ipc-journey.test.js` | 165 | `child = spawn(` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 112 | `originalSpawn = poolMod._deps.spawn;` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 117 | `poolMod._deps.spawn = originalSpawn;` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 123 | `poolMod._deps.spawn = (execPath, args, options) => {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 175 | `poolMod._deps.spawn = () => {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 198 | `poolMod._deps.spawn = () => {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 221 | `poolMod._deps.spawn = () => createFakeChild({}).child;` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 244 | `poolMod._deps.spawn = () => {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 259 | `poolMod._deps.spawn = () =>` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 449 | `originalSpawn = poolMod._deps.spawn;` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 454 | `poolMod._deps.spawn = originalSpawn;` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 460 | `poolMod._deps.spawn = (_execPath, _args, _options) => {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 516 | `poolMod._deps.spawn = () => {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 553 | `poolMod._deps.spawn = (_e, _a, _o) => {` |
| `desktop-app-vue/src/main/ai-engine/code-agent/__tests__/sub-runtime-pool.test.js` | 615 | `poolMod._deps.spawn = (_e, _a, _o) => {` |
| `desktop-app-vue/src/main/ipc/__tests__/advanced-features-ipc-sanitize.test.js` | 14 | `const originalSpawn = AdvancedFeaturesIPC._deps.spawn;` |
| `desktop-app-vue/src/main/ipc/__tests__/advanced-features-ipc-sanitize.test.js` | 17 | `AdvancedFeaturesIPC._deps.spawn = originalSpawn;` |
| `desktop-app-vue/src/main/ipc/__tests__/advanced-features-ipc-sanitize.test.js` | 81 | `AdvancedFeaturesIPC._deps.spawn = vi.fn(() => child);` |
| `desktop-app-vue/src/main/ipc/__tests__/advanced-features-ipc-sanitize.test.js` | 96 | `expect(AdvancedFeaturesIPC._deps.spawn).toHaveBeenCalledWith(` |
| `packages/cli/src/lib/lsp/__tests__/lsp-client.test.js` | 4 | `* is injected through `_deps.spawn`; no real language server is spawned.` |
| `packages/cli/src/lib/lsp/__tests__/lsp-client.test.js` | 60 | `origSpawn = _deps.spawn;` |
| `packages/cli/src/lib/lsp/__tests__/lsp-client.test.js` | 63 | `_deps.spawn = origSpawn;` |
| `packages/cli/src/lib/lsp/__tests__/lsp-client.test.js` | 68 | `_deps.spawn = vi.fn(() => child);` |
| `packages/cli/src/lib/lsp/__tests__/lsp-client.test.js` | 88 | `expect(_deps.spawn).toHaveBeenCalledWith(` |
| `packages/cli/src/lib/lsp/__tests__/lsp-client.test.js` | 98 | `expect(_deps.spawn.mock.calls[0][2]).not.toHaveProperty("sandboxPolicy");` |
| `packages/cli/src/lib/lsp/__tests__/lsp-client.test.js` | 143 | `expect(_deps.spawn).not.toHaveBeenCalled();` |
| `packages/cli/src/lib/lsp/__tests__/lsp-manager.test.js` | 336 | `// Same tick, backoff disabled → immediate fresh spawn (prior behaviour).` |
