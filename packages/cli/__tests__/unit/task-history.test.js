import { describe, it, expect } from "vitest";
import {
  createTaskHistoryPage,
  taskNotice,
  formatTaskHistory,
} from "../../src/lib/task-history.js";
import { captureSessionExecutionScope } from "../../src/lib/session-execution-scope.js";
import { taskStatusDetails } from "../../src/lib/mcp-task-summary.js";
import { evaluatePathAccess } from "../../src/lib/sandbox-fs-policy.js";
import shell from "../../src/runtime/coding-agent-shell-policy.cjs";

import {
  createAgentCenterPage,
  formatAgentCenter,
} from "../../src/lib/agent-center.js";
describe("read-only recovery", () => {
  it("verifies scope before joining hook results and preserves unknown outcomes", () => {
    let called = 0;
    const page = createAgentCenterPage("s", 1, () => {
      called++;
      throw new Error("tampered");
    });
    expect(() => page.finish()).toThrow();
    expect(called).toBe(0);
    page.accept({
      type: "session_start",
      data: {
        sessionExecutionScope: captureSessionExecutionScope({
          cwd: process.cwd(),
        }),
        model: "local",
        profile: "private path/secret",
      },
    });
    page.accept({
      type: "tool_call",
      hash: "b".repeat(64),
      data: { content: "secret" },
    });
    const result = page.finish();
    expect(called).toBe(1);
    expect(result.tasks.items[0]).toMatchObject({
      sequence: 2,
      eventId: "b".repeat(64),
      detail: "tool.unknown",
    });
    expect(formatAgentCenter(result)).toContain("Recorded hooks: unknown");
    expect(JSON.stringify(result)).not.toContain("secret");
  });
  it("reports actual outcomes separately from receipt-only responses", () => {
    const result = (subtype, is_error) =>
      taskNotice({ type: "result", subtype, is_error });
    expect(result("input_already_accepted", false)).toBeNull();
    expect(result("error_input_receipt", true)).toBeNull();
    expect(result("success", false)).toBe("turn.completed");
    expect(result("error", true)).toBe("turn.failed");
    expect(result("interrupted", true)).toBe("turn.interrupted");
  });
  it("retains only safe status, counters and event positions", () => {
    const page = createTaskHistoryPage(1);
    page.accept({
      type: "session_start",
      data: {
        sessionExecutionScope: captureSessionExecutionScope({
          cwd: process.cwd(),
        }),
      },
    });
    for (const approved of [false, true])
      page.accept({
        type: "task_notice",
        data: {
          notice: taskNotice({
            type: "approval_resolved",
            approved,
            via: approved ? "user" : "timeout",
          }),
        },
      });
    page.accept({
      type: "token_usage",
      data: {
        usage: { input_tokens: 4, cache_read_input_tokens: 1 },
        provider: "secret",
      },
    });
    page.accept({
      type: "mcp_task_ledger",
      data: {
        phase: "result_saved",
        task: { status: "completed", statusMessage: "secret" },
      },
    });
    page.accept({
      type: "user_message",
      data: { clientMessageId: "secret", content: "secret" },
    });
    const result = formatTaskHistory(page.finish());
    expect(result).not.toContain("secret");
    for (const s of [
      "approval.granted",
      "approval.timeout",
      "in/out 4/? cache read/write 1/?",
      "mcp.result_saved completed",
      "input.accepted",
    ])
      expect(result).toContain(s);
  });
  it("keeps remote cancellation unknown and does not expose arbitrary task data", () => {
    const record = {
      localId: "12345678-1234-1234-1234-123456789012",
      cancelUnknown: true,
      updatedAt: "2026-12-29T12:00:00Z",
      statusMessage: "private",
    };
    expect(taskStatusDetails([record]).join()).toContain(
      "Cancellation unconfirmed",
    );
    expect(taskStatusDetails([record]).join()).not.toContain("private");
  });
  it.runIf(process.platform === "win32")(
    "keeps Windows drive, sibling, parent and read/write boundaries",
    () => {
      const cwd = "C:\\work\\测试 项目";
      const allowed = (file, mode = "read") =>
        evaluatePathAccess(file, { cwd, mode, policy: { read: [cwd] } })
          .allowed;
      expect(allowed("src\\file.txt")).toBe(true);
      expect(allowed("src/file.txt", "write")).toBe(false);
      for (const input of [
        "..\\outside",
        "..\\测试 项目-2\\src",
        "D:\\work\\测试 项目\\src",
      ])
        expect(allowed(input)).toBe(false);
    },
  );
  it.each([
    "cd out && rm -rf *",
    "Set-Location out; Remove-Item -Recurse -Force *",
    "cd out && del /s *",
  ])(
    "classifies simulated Windows shell input without invoking a shell: %s",
    (command) => {
      expect(shell.evaluateShellCommandPolicy(command)).toMatchObject({
        allowed: false,
        decision: shell.SHELL_POLICY_DECISIONS.DENY,
        ruleId: "dangerous-delete",
      });
    },
  );
});
