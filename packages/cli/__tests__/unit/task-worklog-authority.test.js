import { describe, it, expect, afterAll, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const { verifyCalls } = vi.hoisted(() => ({ verifyCalls: vi.fn() }));
vi.mock("@chainlesschain/context-memory-kernel", async (original) => {
  const kernel = await original();
  return {
    ...kernel,
    verifyTaskCheckpoint(checkpoint, sessionId) {
      verifyCalls(checkpoint.revision);
      return kernel.verifyTaskCheckpoint(checkpoint, sessionId);
    },
  };
});
const testDir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-worklog-authority-"));
const securityDir = fs.mkdtempSync(
  path.join(os.tmpdir(), "cc-worklog-witness-"),
);
vi.mock("../../src/lib/paths.js", () => ({
  getHomeDir: () => testDir,
  getSessionStoreDir: () => path.join(testDir, "sessions"),
  getClaudeProjectStorageDir: () => null,
  getStatePath: () => path.join(testDir, "state"),
  getMachineSecurityAnchorDir: () => securityDir,
}));
const {
  startSession,
  appendEvent,
  appendUserMessage,
  rebuildMessages,
  deleteJsonlSession,
} = await import("../../src/harness/jsonl-session-store.js");
const { TaskWorklog, readTaskWorklog } =
  await import("../../src/lib/context-memory-kernel/task-worklog-port.js");
const { JsonlSessionContextPort } =
  await import("../../src/lib/context-memory-kernel/jsonl-session-context-port.js");
afterAll(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
  fs.rmSync(securityDir, { recursive: true, force: true });
});

describe("Kernel task checkpoints backed by the real verified JSONL authority", () => {
  it("verifies new checkpoints without re-hashing each prior checkpoint on every save", () => {
    const id = "worklog-checkpoint-scaling";
    startSession(id, {});
    const env = {
      CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
    };
    const log = new TaskWorklog({ cwd: testDir, sessionId: id, env });
    verifyCalls.mockClear();
    for (let i = 0; i < 16; i++) {
      if (i === 7) appendUserMessage(id, "An independent transcript writer");
      log.record({ type: "plan_update", plan: `Update ${i}` });
    }
    expect(log.revision).toBe(16);
    expect(verifyCalls.mock.calls.length).toBe(31);
    const stale = new TaskWorklog({ cwd: testDir, sessionId: id, env });
    log.record({
      type: "tool_use",
      tool: "read_file",
      id: "one",
      args: { path: "a" },
    });
    expect(() => stale.user("Race with a newer checkpoint")).toThrow();
    const restored = new TaskWorklog({ cwd: testDir, sessionId: id, env });
    expect(restored.revision).toBe(17);
    expect(restored.state.events.at(-1).status).toContain(
      "outcome not yet known",
    );
  });
  it("revalidates a replaced history, including invalid checkpoints before a valid latest one", () => {
    const id = "worklog-replaced-history";
    startSession(id, { title: "original" });
    const env = {
      CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
    };
    const log = new TaskWorklog({ cwd: testDir, sessionId: id, env });
    log.user("Original request");
    log.record({ type: "plan_update", plan: "Original plan" });
    const port = new JsonlSessionContextPort({ sessionId: id });
    const original = port.readTaskCheckpoint().checkpoint;
    original.state.nextStep = "Changed by a reader";
    expect(port.readTaskCheckpoint().checkpoint.state.nextStep).toBe(
      "Original plan",
    );

    deleteJsonlSession(id);
    startSession(id, { title: "replacement" });
    const replacement = new TaskWorklog({ cwd: testDir, sessionId: id, env });
    replacement.user("Replacement request");
    const fresh = new JsonlSessionContextPort({
      sessionId: id,
    }).readTaskCheckpoint().checkpoint;
    appendEvent(id, "context_memory_task_checkpoint", {
      ...fresh,
      digest: "invalid",
    });
    appendEvent(id, "context_memory_task_checkpoint", fresh);
    expect(() => port.readTaskCheckpoint()).toThrow(/digest mismatch/);
  });
  it("replays a revisioned checkpoint, rebuilds Markdown and preserves canonical conversation messages", () => {
    const env = {
      CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
    };
    startSession("worklog-authority-source", { title: "source" });
    appendUserMessage("worklog-authority-source", "Fix parser");
    const source = new TaskWorklog({
      cwd: testDir,
      sessionId: "worklog-authority-source",
      env,
    });
    source.user("Fix parser");
    source.record({ type: "result", result: "Next: reproduce empty input" });
    const checkpoint = new JsonlSessionContextPort({
      sessionId: source.sessionId,
    }).readTaskCheckpoint().checkpoint;
    expect(checkpoint.revision).toBe(2);
    expect(checkpoint.state.lastAssistant).toContain("empty input");
    expect(rebuildMessages(source.sessionId)).toEqual([
      { role: "user", content: "Fix parser" },
    ]);
    fs.unlinkSync(source.file);
    startSession("worklog-authority-target", { title: "target" });
    const target = new TaskWorklog({
      cwd: testDir,
      sessionId: "worklog-authority-target",
      env,
    });
    target.inherit(source.sessionId);
    expect(readTaskWorklog(testDir, source.sessionId).state.objective).toBe(
      "Fix parser",
    );
    expect(target.state.lastAssistant).toContain("empty input");
    const restored = new TaskWorklog({
      cwd: testDir,
      sessionId: target.sessionId,
      env,
    });
    expect(restored.state.parentSessionId).toBe(source.sessionId);
    deleteJsonlSession(source.sessionId);
    expect(() => target.readHistory(source.sessionId)).toThrow();
  });
});
