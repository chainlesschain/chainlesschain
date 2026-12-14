import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { IterationBudget } from "../../src/lib/iteration-budget.js";
import { agentLoop } from "../helpers/test-model-egress.js";

function reply(content, name, args) {
  return {
    message: {
      role: "assistant",
      content,
      ...(name
        ? {
            tool_calls: [
              {
                id: randomUUID(),
                type: "function",
                function: { name, arguments: JSON.stringify(args) },
              },
            ],
          }
        : {}),
    },
    usage: { input_tokens: 1, output_tokens: 1 },
  };
}

const checklist = (status) =>
  reply("", "todo_write", {
    todos: [{ id: "result", content: "Save verified result", status }],
  });

describe("ordinary agent checklist continuation", () => {
  let cwd;
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), "cc-checklist-"));
    vi.stubEnv("CC_ITERATION_BUDGET", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(cwd, { recursive: true, force: true });
  });

  async function run(replies, maxTurns) {
    const chatFn = vi.fn(async (messages, options) => {
      const next = replies.shift();
      if (!next) throw new Error("Unexpected extra model request");
      options.onToken?.(next.message.content);
      return next;
    });
    const messages = [{ role: "user", content: "Save verified result." }];
    const onToken = vi.fn();
    const events = [];
    for await (const event of agentLoop(messages, {
      cwd,
      chatFn,
      onToken,
      sessionId: randomUUID(),
      permissionMode: "acceptEdits",
      contextMemorySkipPlanning: true,
      iterationBudget: IterationBudget.forRun({ continuous: true, maxTurns }),
    })) {
      events.push(event);
    }
    return { events, chatFn, onToken };
  }

  it("finishes and reads back the work after a premature answer", async () => {
    const { events, chatFn, onToken } = await run([
      checklist("pending"),
      reply("Pick option 1 or 2."),
      reply("", "write_file", { path: "result.txt", content: "verified" }),
      reply("I can read it back later."),
      reply("", "read_file", { path: "result.txt" }),
      checklist("completed"),
      reply("Saved and read back result.txt."),
    ]);

    expect(chatFn.mock.calls[2][0].at(-1).content).toContain(
      "Carry out the next authorized step",
    );
    expect(chatFn.mock.calls[4][0].at(-1).content).toContain(
      "Carry out the next authorized step",
    );
    expect(readFileSync(join(cwd, "result.txt"), "utf8")).toBe("verified");
    expect(onToken).not.toHaveBeenCalledWith("Pick option 1 or 2.");
    expect(
      events.filter((event) => event.type === "response-complete"),
    ).toEqual([
      expect.objectContaining({ content: "Saved and read back result.txt." }),
    ]);
    expect(events.at(-1)).toMatchObject({
      type: "run-ended",
      reason: "complete",
    });
  });

  it("reports an incomplete task after a retry with no progress", async () => {
    const { events, chatFn } = await run([
      checklist("in_progress"),
      reply("I can do this later."),
      reply("No work has been done."),
    ]);
    expect(chatFn).toHaveBeenCalledTimes(3);
    expect(events.at(-1)).toMatchObject({
      reason: "task-checklist-unresolved",
    });
  });

  it("reports a blocked checklist when the required user answer is unavailable", async () => {
    const { events, chatFn } = await run([
      checklist("in_progress"),
      reply("", "ask_user_question", {
        question: "Which account owns the file?",
      }),
      reply("The account owner is required."),
    ]);
    expect(chatFn).toHaveBeenCalledTimes(3);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "tool-result",
        result: expect.objectContaining({ error: "user_not_reachable" }),
      }),
    );
    expect(events.at(-1)).toMatchObject({
      reason: "task-checklist-unresolved",
    });
  });

  it("honors an explicit cap when the task is unfinished", async () => {
    const { events, chatFn } = await run(
      [checklist("in_progress"), reply("More work remains.")],
      2,
    );
    expect(chatFn).toHaveBeenCalledTimes(2);
    expect(events.at(-1)).toMatchObject({ reason: "budget-exhausted" });
  });
});
