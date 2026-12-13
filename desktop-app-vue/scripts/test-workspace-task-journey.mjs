import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { parseArgs } from "node:util";
import { _electron as electron } from "playwright";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(import.meta.url);
const { values } = parseArgs({ options: { executable: { type: "string" } } });
const packagedExecutable = values.executable
  ? realpathSync(values.executable)
  : null;
const ownedWorkspace = packagedExecutable
  ? join(dirname(packagedExecutable), "resources")
  : repo;
if (packagedExecutable) {
  assert.ok(
    statSync(
      join(ownedWorkspace, "packages/cli/bin/chainlesschain.js"),
    ).isFile(),
    "The packaged executable must have its bundled CLI in resources",
  );
}
const fixture = mkdtempSync(join(tmpdir(), "cc-desktop-task-journey-"));
const profile = join(fixture, "profile");
const unrelatedWorkspace = join(fixture, "foreign");
const launchDirectory = join(fixture, "launch");
const bootLog = join(fixture, "desktop-boot.log");
mkdirSync(profile);
mkdirSync(unrelatedWorkspace);
mkdirSync(launchDirectory);

process.env.CHAINLESSCHAIN_HOME = join(fixture, "cli-home");
process.env.CHAINLESSCHAIN_SECURITY_ANCHOR_HOME = join(fixture, "anchors");
writeFileSync(
  join(profile, "initial-setup-config.json"),
  JSON.stringify({
    setupCompleted: true,
    completedAt: new Date().toISOString(),
    edition: "personal",
  }),
);
writeFileSync(
  join(profile, "app-config.json"),
  JSON.stringify({ ui: { useWebShellExperimental: false } }),
);

const { startSession, appendUserMessage, appendAssistantMessage } =
  await import("../../packages/cli/src/harness/jsonl-session-store.js");
const { captureSessionExecutionScope } =
  await import("../../packages/cli/src/lib/session-execution-scope.js");
const { createMcpCallLedger } =
  await import("../../packages/cli/src/lib/mcp-call-ledger.js");
const { createSessionMcpLedgerSink } =
  await import("../../packages/cli/src/lib/mcp-call-ledger-store.js");
const { appendMcpTaskJournalEvent } =
  await import("../../packages/cli/src/lib/mcp-task-journal.js");
const { acquireSessionHostLease } =
  await import("../../packages/cli/src/lib/session-host-lease.js");

async function seedTask(cwd, sessionId, toolName) {
  startSession(sessionId, {
    provider: "fixture",
    model: "fixture",
    sessionExecutionScope: captureSessionExecutionScope({ cwd }),
  });
  appendUserMessage(sessionId, "Oldest fixture prompt");
  for (let message = 2; message <= 21; message++)
    appendAssistantMessage(sessionId, `Fixture reply ${message}`);
  const lease = acquireSessionHostLease(sessionId, {
    hostKind: "desktop-test",
  });
  try {
    const serverName = "fixture-mcp";
    const ledger = createMcpCallLedger({
      sink: createSessionMcpLedgerSink(sessionId),
    });
    const ticket = await ledger.begin({
      sessionId,
      toolName,
      serverName,
      input: { job: "fixture-job" },
      effectContract: { effect: "write" },
    });
    const localId = randomUUID();
    const at = new Date().toISOString();
    const common = { schemaVersion: 1, sessionId, localId, at };
    appendMcpTaskJournalEvent(sessionId, {
      ...common,
      phase: "prepared",
      revision: 0,
      serverName,
      toolName,
      ledgerId: ticket.ledgerId,
      inputDigest: ticket.record.inputDigest,
      identityDigest: "hmac-sha256:" + "a".repeat(64),
      secretRef: `mcp-task/${localId}`,
    });
    appendMcpTaskJournalEvent(sessionId, {
      ...common,
      phase: "accepted",
      revision: 1,
      task: {
        taskId: `fixture:${localId}`,
        status: "working",
        createdAt: at,
        lastUpdatedAt: at,
        ttl: null,
      },
    });
  } finally {
    lease.release();
  }
}

await seedTask(ownedWorkspace, "fixture-ui-owned", "owned-task");
await seedTask(unrelatedWorkspace, "fixture-ui-foreign", "foreign-task");

const env = {
  ...process.env,
  NODE_ENV: "test",
  CHAINLESSCHAIN_WEB_SHELL: "0",
  CC_RELAY_URL: "ws://127.0.0.1:1",
  CHAINLESSCHAIN_ENABLE_DB_ENCRYPTION: "0",
  CHAINLESSCHAIN_DISABLE_NATIVE_DB: "1",
  CHAINLESSCHAIN_DISABLE_DB_PERSISTENCE: "1",
  SKIP_SLOW_INIT: "true",
  MOCK_HARDWARE: "true",
  MOCK_LLM: packagedExecutable ? "false" : "true",
};
delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({
  executablePath: packagedExecutable || require("electron"),
  ...(packagedExecutable ? { cwd: launchDirectory } : {}),
  env,
  args: [
    ...(packagedExecutable
      ? []
      : [join(repo, "desktop-app-vue/dist/main/index.js")]),
    "--no-web-shell",
    "--disable-gpu",
    `--user-data-dir=${profile}`,
  ],
  timeout: 60_000,
});
for (const output of [app.process().stdout, app.process().stderr])
  output?.on("data", (chunk) => appendFileSync(bootLog, chunk));
try {
  if (packagedExecutable) {
    const runtime = await app.evaluate(({ app }) => ({
      isPackaged: app.isPackaged,
      resourcesPath: process.resourcesPath,
    }));
    assert.equal(runtime.isPackaged, true);
    assert.equal(
      realpathSync(runtime.resourcesPath),
      realpathSync(ownedWorkspace),
    );
  }
  let page;
  const deadline = Date.now() + 240_000;
  while (!page && Date.now() < deadline) {
    for (const candidate of app.windows()) {
      const ready = await candidate
        .evaluate(
          () =>
            typeof window.electronAPI?.codingAgent?.listTaskStatus ===
            "function",
        )
        .catch(() => false);
      if (ready) {
        page = candidate;
        break;
      }
    }
    if (!page) await setTimeout(250);
  }
  assert.ok(page, "Desktop window with production preload did not initialize");
  await page.evaluate(() => {
    window.location.hash = "/cowork/tasks?e2e=true";
  });
  await page
    .getByRole("button", { name: "编码任务", exact: true })
    .click({ timeout: 45_000 });
  await page
    .getByText("fixture-mcp/owned-task", { exact: true })
    .waitFor({ timeout: 70_000 });
  assert.equal(
    await page.getByText("fixture-mcp/foreign-task", { exact: true }).count(),
    0,
  );
  await page.getByRole("button", { name: "查看原会话", exact: true }).click();
  await page.getByText("原会话历史", { exact: true }).waitFor();
  const drawer = page.locator(".ant-drawer-content");
  await drawer.getByText("Fixture reply 21", { exact: true }).waitFor();
  assert.equal(
    await drawer.getByText("Oldest fixture prompt", { exact: true }).count(),
    0,
  );
  await drawer
    .getByRole("button", { name: "读取更早消息", exact: true })
    .click();
  await drawer.getByText("Oldest fixture prompt", { exact: true }).waitFor();
  assert.equal(await drawer.locator(".task-session-message").count(), 21);
  assert.equal(
    await drawer.getByText("Fixture reply 21", { exact: true }).count(),
    1,
  );
  console.log(
    JSON.stringify({
      route: "/cowork/tasks",
      messages: 21,
      foreignTaskVisible: false,
      packaged: Boolean(packagedExecutable),
    }),
  );
} catch (error) {
  console.error(`Desktop startup log: ${bootLog}`);
  throw error;
} finally {
  await app.close();
}
