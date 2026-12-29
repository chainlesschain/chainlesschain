/**
 * True e2e: AgentSession driving the REAL cc CLI (sibling packages/cli
 * checkout) against a fake non-streaming ollama, exercising every SDK
 * contract end-to-end:
 *   1. stream-event contract  — init (session_id), text, result
 *   2. approval-callback contract — settings `ask` on Write blocks the tool
 *      until onApproval answers; approve → the file is REALLY written
 *   3. session-resume contract — a second AgentSession with resume:<id>
 *      reports resumed_messages > 0
 *
 * Same isolation pattern as packages/cli/__tests__/e2e (CHAINLESSCHAIN_HOME
 * temp dir + per-run free port).
 */
import http from "node:http";
import { createServer } from "node:net";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TaskRuntimeStore } from "../src/task-runtime.js";
import { AgentSession } from "../src/agent-session.js";
import type { ResultEvent, SystemInitEvent } from "../src/protocol.js";
import { createSignedAgentEvolutionDeployment } from "../../cli/__tests__/fixtures/agent-evolution-test-deployment.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_BIN = join(__dirname, "..", "..", "cli", "bin", "chainlesschain.js");

const sandboxRoot = mkdtempSync(join(tmpdir(), "cc-sdk-e2e-"));
const evolutionDeployment = createSignedAgentEvolutionDeployment(sandboxRoot);
const home = join(sandboxRoot, "home");
const userHome = join(sandboxRoot, "user-home");
const securityAnchorHome = join(sandboxRoot, "security-anchor");
const workspace = join(sandboxRoot, "workspace");
let llmServer: http.Server;
let llmPort: number;

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, "127.0.0.1", () => {
      const address = srv.address();
      const port = typeof address === "object" && address ? address.port : 0;
      srv.close(() => resolve(port));
    });
    srv.once("error", reject);
  });
}

beforeAll(async () => {
  // CHAINLESSCHAIN_HOME is owner-private control state and must never contain
  // the active workspace or the rollback-resistant security anchor. Keep all
  // these paths as siblings so the real CLI E2E exercises the same fail-closed
  // layout required in production. CHAINLESSCHAIN_HOME must also remain
  // distinct from the redirected OS home: the CLI correctly refuses to apply
  // owner-only permission repairs to a broad user-home directory.
  mkdirSync(home, { recursive: true });
  mkdirSync(userHome, { recursive: true });
  mkdirSync(securityAnchorHome, { recursive: true });
  mkdirSync(workspace, { recursive: true });
  // settings `ask` on Write → write_file hits the approval CONFIRM tier.
  const dotClaude = join(userHome, ".claude");
  mkdirSync(dotClaude, { recursive: true });
  writeFileSync(
    join(dotClaude, "settings.json"),
    JSON.stringify({ permissions: { ask: ["Write"] } }),
    "utf-8",
  );

  llmPort = await freePort();
  // Fake non-streaming ollama: "TARGET:<path>" in the last user message and
  // no tool result yet → one write_file tool call; anything else → text.
  llmServer = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      let parsed: { messages?: Array<{ role: string; content?: unknown }> } =
        {};
      try {
        parsed = JSON.parse(body);
      } catch {
        /* ignore */
      }
      const msgs = parsed.messages || [];
      const lastUser = [...msgs].reverse().find((m) => m.role === "user");
      const target = /TARGET:(\S+)/.exec(String(lastUser?.content || ""))?.[1];
      const sawToolResult = msgs.some((m) => m.role === "tool");
      res.writeHead(200, { "Content-Type": "application/json" });
      if (target && !sawToolResult) {
        res.end(
          JSON.stringify({
            message: {
              role: "assistant",
              content: "",
              tool_calls: [
                {
                  id: "c1",
                  type: "function",
                  function: {
                    name: "write_file",
                    arguments: JSON.stringify({
                      path: target,
                      content: "sdk e2e content",
                    }),
                  },
                },
              ],
            },
          }),
        );
      } else {
        res.end(
          JSON.stringify({
            message: { role: "assistant", content: "all done from fake llm" },
          }),
        );
      }
    });
  });
  await new Promise<void>((r) => llmServer.listen(llmPort, "127.0.0.1", r));
}, 30_000);

afterAll(async () => {
  (
    llmServer as http.Server & { closeAllConnections?: () => void }
  ).closeAllConnections?.();
  await new Promise((r) => llmServer.close(r));
  // A just-killed cc child can hold its better_sqlite3 file lock for a
  // moment (known Windows gotcha) — retry, then leave the temp dir to the
  // OS rather than failing the suite over cleanup.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      rmSync(sandboxRoot, { recursive: true, force: true });
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}, 30_000);

function newSession(
  options: Partial<ConstructorParameters<typeof AgentSession>[0]> = {},
) {
  return new AgentSession({
    cliPath: CLI_BIN,
    cwd: workspace,
    env: {
      CHAINLESSCHAIN_HOME: home,
      CHAINLESSCHAIN_SECURITY_ANCHOR_HOME: securityAnchorHome,
      HOME: userHome,
      USERPROFILE: userHome,
      CC_DEBUG: "1",
      ...evolutionDeployment,
    },
    extraArgs: [
      "--no-ide",
      "--no-mcp",
      // This suite validates the SDK stream/approval/resume contract, not the
      // host sandbox backend. Hosted macOS runners do not provide Docker, so
      // opt out explicitly instead of weakening the CLI's fail-closed default.
      "--sandbox-mode",
      "off",
      "--provider",
      "ollama",
      "--model",
      "fake-model",
      "--base-url",
      `http://127.0.0.1:${llmPort}`,
    ],
    ...options,
  });
}

function waitForInit(session: AgentSession): Promise<SystemInitEvent> {
  return new Promise((resolve, reject) => {
    const onInit = (event: SystemInitEvent) => {
      cleanup();
      resolve(event);
    };
    const onExit = (code: number | null) => {
      cleanup();
      reject(new Error(`agent exited (code ${code}) before init`));
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const cleanup = () => {
      session.off("init", onInit);
      session.off("exit", onExit);
      session.off("error", onError);
    };
    session.on("init", onInit);
    session.on("exit", onExit);
    session.on("error", onError);
  });
}

async function withDiagnostics<T>(
  pending: Promise<T>,
  phase: string,
  stderrLines: string[],
  observedEvents: unknown[],
): Promise<T> {
  try {
    return await pending;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // SDK exit can precede pipe close. Report what was observed without
    // claiming that stderr has drained, retrying, or changing the deadline.
    throw new Error(
      `${message}\ncc phase: ${phase}\ncc stderr observed before failure:\n${stderrLines.join("").trim() || "<empty>"}\ncc events:\n${JSON.stringify(observedEvents, null, 2)}`,
      { cause: error },
    );
  }
}

describe("AgentSession ↔ real cc agent (e2e)", () => {
  it("streams init/text/result, answers approvals via callback (file really written), resumes", async () => {
    // ── Turn 1: plain text turn — stream-event + result contracts ──────
    // Explicit sessionId: anonymous stream sessions are persistence-free
    // by CLI design, so a resumable session must declare its id up front.
    const declaredId = `sdk-e2e-${process.pid}-${Date.now()}`;
    const approvals: string[] = [];
    const runtime = new TaskRuntimeStore();
    const taskId = "sdk-task";
    const first = newSession({
      runtime,
      taskId,
      sessionId: declaredId,
      onApproval: async (req) => {
        approvals.push(req.tool || "?");
        return true;
      },
    });
    const inits: SystemInitEvent[] = [];
    const results: ResultEvent[] = [];
    const observedEvents: unknown[] = [];
    let streamedText = "";
    first.on("event", (event) => observedEvents.push(event));
    first.on("init", (e) => inits.push(e));
    first.on("result", (e) => results.push(e));
    first.on("text", (t) => (streamedText += t));
    const stderrLines: string[] = [];
    first.on("stderr", (c) => stderrLines.push(c));
    const firstReady = waitForInit(first);
    first.start();
    await withDiagnostics(
      firstReady,
      "first init",
      stderrLines,
      observedEvents,
    );

    const firstResult = first.nextResult();
    expect(first.send("say hello")).toBe(true);
    const r1 = await withDiagnostics(
      firstResult,
      "first result",
      stderrLines,
      observedEvents,
    );
    expect(r1.is_error).toBe(false);
    expect(r1.agent_task_id).toBe(taskId);
    await first.flushRuntime();
    expect((await runtime.getTask(taskId))?.state).toBe("completed");
    expect(inits.length).toBe(1);
    const sessionId = first.sessionId;
    expect(sessionId).toBe(declaredId);
    // Deltas streamed and/or the result carries the final text.
    expect((streamedText + (r1.result || "")).length).toBeGreaterThan(0);

    // ── Turn 2: approval-callback contract — blocked Write really lands ─
    const targetFile = join(workspace, "sdk-e2e-approved.txt");
    const secondResult = first.nextResult();
    expect(first.send(`please write the file TARGET:${targetFile}`)).toBe(true);
    const r2 = await withDiagnostics(
      secondResult,
      "approval result",
      stderrLines,
      observedEvents,
    );
    expect(approvals).toContain("write_file");
    expect(r2.is_error).toBe(false);
    expect(
      existsSync(targetFile),
      JSON.stringify(
        {
          result: r2,
          approvals,
          policyEvents: observedEvents.filter((event) => {
            const type = String((event as { type?: unknown })?.type || "");
            return type.startsWith("hook_") || type === "tool_result";
          }),
          eventTypes: observedEvents.map(
            (event) => (event as { type?: unknown })?.type || null,
          ),
          stderr: stderrLines,
        },
        null,
        2,
      ),
    ).toBe(true);

    first.end();
    await new Promise<void>((resolve) => {
      first.on("exit", () => resolve());
      setTimeout(resolve, 10_000);
    });

    // ── Session-resume contract ─────────────────────────────────────────
    const second = newSession({ runtime, taskId, resume: sessionId as string });
    const resumedInits: SystemInitEvent[] = [];
    const resumedStderr: string[] = [];
    const resumedEvents: unknown[] = [];
    second.on("init", (e) => resumedInits.push(e));
    second.on("stderr", (chunk) => resumedStderr.push(chunk));
    second.on("event", (event) => resumedEvents.push(event));
    const secondReady = waitForInit(second);
    second.start();
    await withDiagnostics(
      secondReady,
      "resume init",
      resumedStderr,
      resumedEvents,
    );
    const resumedResult = second.nextResult();
    expect(second.send("and again")).toBe(true);
    const r3 = await withDiagnostics(
      resumedResult,
      "resume result",
      resumedStderr,
      resumedEvents,
    );
    expect(r3.is_error).toBe(false);
    await second.flushRuntime();
    expect(r3.agent_task_id).toBe(taskId);
    const task = await runtime.getTask(taskId);
    expect(
      task?.events.filter((event) => event.type === "task.completed"),
    ).toHaveLength(3);
    expect(
      task?.evidence.tools.filter(
        (tool) => tool.name === "write_file" && tool.ok,
      ),
    ).toHaveLength(1);
    expect(resumedInits.length).toBe(1);
    expect(resumedInits[0].session_id).toBe(sessionId);
    expect(resumedInits[0].resumed_messages ?? 0).toBeGreaterThan(0);
    second.end();
    const exited = new Promise<void>((resolve) => {
      second.on("exit", () => resolve());
      setTimeout(resolve, 10_000);
    });
    second.kill();
    await exited;
  }, 180_000);
});
