import { agentLoop as runRealAgentLoop } from "../helpers/test-model-egress.js";
/**
 * Stream-mode turn interrupt (chat-panel Stop / Claude-Code Esc parity) —
 * stdin is pumped CONCURRENTLY with turn execution, so
 * {"type":"interrupt"} aborts the IN-FLIGHT turn (result
 * subtype:"interrupted", is_error:false) while the conversation keeps going;
 * no assistant message is recorded for the aborted turn.
 */
import { describe, it, expect } from "vitest";
import {
  runAgentHeadlessStream,
  parseInputEvent,
} from "../../src/runtime/headless-stream.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe("queued user steering", () => {
  it.each([true, false])(
    "keeps explicit queue input separate from steering (interactive: %s)",
    async (interactive) => {
      let startInput;
      const started = new Promise((resolve) => {
        startInput = resolve;
      });
      let finishQueue;
      const queueReceived = new Promise((resolve) => {
        finishQueue = resolve;
      });
      let allowSteer;
      const readyToSteer = new Promise((resolve) => {
        allowSteer = resolve;
      });
      let finishSteer;
      const steerReceived = new Promise((resolve) => {
        finishSteer = resolve;
      });
      const prompts = [];
      const events = [];
      async function* input() {
        yield '{"type":"user","text":"original"}\n';
        await started;
        yield '{"type":"user","text":"later","delivery":"queue"}\n';
        finishQueue();
        await readyToSteer;
        yield '{"type":"user","text":"adjust now","delivery":"steer"}\n';
        finishSteer();
      }
      const agentLoop = async function* (messages, opts) {
        const prompt = messages.at(-1).content;
        prompts.push(prompt);
        if (prompt === "original") {
          startInput();
          await queueReceived;
          const queueYields = opts.shouldYieldToUser();
          allowSteer();
          await steerReceived;
          expect(queueYields).toBe(false);
          expect(opts.shouldYieldToUser()).toBe(interactive);
          expect(opts.signal.aborted).toBe(false);
          if (interactive) {
            yield { type: "run-ended", reason: "user-input-pending" };
            return;
          }
        }
        if (prompt === "adjust now") {
          expect(
            messages.filter(({ content }) => content === prompt),
          ).toHaveLength(1);
        }
        yield { type: "response-complete", content: `done: ${prompt}` };
        yield { type: "run-ended", reason: "complete" };
      };
      const result = await runAgentHeadlessStream(
        { expandFileRefs: false, interactiveApprovals: interactive },
        {
          bootstrap: async () => ({ db: null }),
          getApprovalGate: async () => null,
          writeOut: (line) => events.push(JSON.parse(line)),
          writeErr: () => {},
          agentLoop,
          input: input(),
        },
      );
      expect(result.exitCode).toBe(0);
      expect(events[0].user_delivery).toEqual({ version: 1 });
      expect(prompts).toEqual(
        interactive
          ? ["original", "adjust now", "later"]
          : ["original", "later", "adjust now"],
      );
      expect(
        events
          .filter(({ type }) => type === "result")
          .map(({ subtype }) => subtype),
      ).toEqual([
        interactive ? "interrupted" : "success",
        "success",
        "success",
      ]);
    },
  );

  it("sends text queued during compaction on the very next request", async () => {
    let announceCompaction;
    const compactionStarted = new Promise((resolve) => {
      announceCompaction = resolve;
    });
    const lines = [];
    const modelInputs = [];
    async function* input() {
      yield JSON.stringify({ type: "user", text: "Prepare release" }) + "\n";
      await compactionStarted;
      yield JSON.stringify({
        type: "user",
        text: "Inspect only. Do not write.",
      }) + "\n";
    }
    const agentLoop = (messages, opts) => {
      if (
        !modelInputs.length &&
        !messages.some(
          ({ content }) => content === "Inspect only. Do not write.",
        )
      ) {
        messages.splice(
          -1,
          0,
          { role: "user", content: "earlier question" },
          { role: "assistant", content: "earlier answer" },
          { role: "user", content: "another question" },
          { role: "assistant", content: "another answer" },
        );
      }
      return runRealAgentLoop(messages, {
        ...opts,
        autoCompact: true,
        autoMicroCompact: false,
        _autoCompactor: {
          shouldAutoCompact: (rows) =>
            rows.some(({ content }) => content === "earlier question"),
          compress: async (rows) => {
            announceCompaction();
            for (
              let attempt = 0;
              attempt < 100 && !opts.shouldYieldToUser();
              attempt++
            ) {
              await sleep(5);
            }
            expect(opts.shouldYieldToUser()).toBe(true);
            return {
              messages: [
                rows[0],
                { role: "assistant", content: "summary" },
                rows.at(-1),
              ],
              stats: {
                saved: 0,
                canonicalAlreadySettled: true,
                canonicalReceipt: { status: "committed" },
              },
            };
          },
        },
        chatFn: async (request) => {
          modelInputs.push(request.map(({ content }) => content));
          return {
            message: { role: "assistant", content: "Inspected." },
            usage: { prompt_tokens: 1, completion_tokens: 1 },
          };
        },
      });
    };
    await runAgentHeadlessStream(
      { expandFileRefs: false, interactiveApprovals: true },
      {
        bootstrap: async () => ({ db: null }),
        getApprovalGate: async () => null,
        writeOut: (line) => lines.push(line),
        writeErr: () => {},
        agentLoop,
        input: input(),
      },
    );
    expect(modelInputs).toHaveLength(1);
    expect(
      modelInputs[0].filter((text) => text === "Inspect only. Do not write."),
    ).toHaveLength(1);
    const results = lines
      .join("")
      .trim()
      .split("\n")
      .map(JSON.parse)
      .filter(({ type }) => type === "result");
    expect(results.map(({ subtype }) => subtype)).toEqual([
      "interrupted",
      "success",
    ]);
  }, 20000);

  it("hands off at a tool boundary without aborting the running tool or losing context", async () => {
    const lines = [];
    let announceStarted;
    const started = new Promise((resolve) => {
      announceStarted = resolve;
    });
    let secondHistory;
    async function* input() {
      yield JSON.stringify({ type: "user", text: "Prepare release" }) + "\n";
      await started;
      yield JSON.stringify({
        type: "user",
        text: "Delete the merged feature branch first",
      }) + "\n";
    }
    const agentLoop = async function* (messages, opts) {
      const users = messages.filter((m) => m.role === "user");
      if (users.length === 1) {
        announceStarted();
        for (let i = 0; i < 100 && !opts.shouldYieldToUser(); i++)
          await sleep(5);
        expect(opts.shouldYieldToUser()).toBe(true);
        expect(opts.signal.aborted).toBe(false);
        messages.push({
          role: "assistant",
          content: "Release preparation is pending.",
        });
        yield { type: "run-ended", reason: "user-input-pending" };
      } else {
        secondHistory = messages.map((m) => ({ ...m }));
        yield {
          type: "response-complete",
          content: "Handled the new instruction",
        };
        yield { type: "run-ended", reason: "complete" };
      }
    };
    const outcome = await runAgentHeadlessStream(
      { expandFileRefs: false, interactiveApprovals: true },
      {
        bootstrap: async () => ({ db: null }),
        getApprovalGate: async () => null,
        writeOut: (s) => lines.push(s),
        writeErr: () => {},
        agentLoop,
        input: input(),
      },
    );
    const results = lines
      .join("")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
      .filter((event) => event.type === "result");
    expect(results[0]).toMatchObject({
      subtype: "interrupted",
      reason: "user-input-pending",
      is_error: false,
    });
    expect(results[1].subtype).toBe("success");
    expect(secondHistory.some((m) => m.content === "Prepare release")).toBe(
      true,
    );
    expect(secondHistory.at(-1).content).toContain(
      "Delete the merged feature branch first",
    );
    expect(outcome.exitCode).toBe(0);
  }, 20000);
});

describe("parseInputEvent — interrupt", () => {
  it("accepts explicit delivery for typed user input and rejects unknown modes", () => {
    expect(
      parseInputEvent('{"type":"user","text":"hello","delivery":"queue"}'),
    ).toEqual({ text: "hello", delivery: "queue" });
    expect(
      parseInputEvent('{"type":"user","text":"hello","delivery":"invalid"}'),
    ).toHaveProperty("error");
    expect(parseInputEvent('{"prompt":"hello"}')).toEqual({ text: "hello" });
  });

  it("parses the interrupt control", () => {
    expect(parseInputEvent('{"type":"interrupt"}')).toEqual({
      interrupt: true,
    });
  });
});

describe("stream turn interrupt", () => {
  it("aborts the in-flight turn, then the next turn works normally", async () => {
    const lines = [];
    const seenTurns = [];
    // Fake loop: a "HANG" task waits until the per-turn signal aborts;
    // anything else replies immediately.
    const agentLoop = async function* (messages, opts) {
      const lastUser = [...messages].reverse().find((m) => m.role === "user");
      seenTurns.push(lastUser.content);
      if (/HANG/.test(lastUser.content)) {
        await new Promise((_res, rej) => {
          const fail = () =>
            rej(
              Object.assign(new Error("This operation was aborted"), {
                name: "AbortError",
              }),
            );
          if (opts.signal?.aborted) return fail();
          opts.signal?.addEventListener("abort", fail, { once: true });
        });
      }
      yield { type: "response-complete", content: "done:" + lastUser.content };
      yield { type: "run-ended", reason: "complete" };
    };
    // Timed stdin: user(HANG) → (50ms) interrupt → (20ms) user(next) → EOF.
    async function* input() {
      yield JSON.stringify({ type: "user", text: "HANG forever" }) + "\n";
      await sleep(50);
      yield JSON.stringify({ type: "interrupt" }) + "\n";
      await sleep(20);
      yield JSON.stringify({ type: "user", text: "second question" }) + "\n";
    }
    const outcome = await runAgentHeadlessStream(
      { expandFileRefs: false, interactiveApprovals: true },
      {
        bootstrap: async () => ({ db: null }),
        getApprovalGate: async () => null,
        writeOut: (s) => lines.push(s),
        writeErr: () => {},
        agentLoop,
        input: input(),
      },
    );
    const events = lines
      .join("")
      .trimEnd()
      .split("\n")
      .map((l) => JSON.parse(l));
    const results = events.filter((e) => e.type === "result");
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      subtype: "interrupted",
      is_error: false,
      interrupted: true,
    });
    expect(results[1]).toMatchObject({
      subtype: "success",
      result: "done:second question",
    });
    // interrupted turn recorded NO assistant message → turn 2's history has
    // the dangling user msg but no fabricated reply
    expect(seenTurns).toEqual(["HANG forever", "second question"]);
    expect(outcome.exitCode).toBe(0); // an interrupt is not an error
  }, 20000);

  it("sanitizes dangling tool_calls when interrupted mid-tool-loop", async () => {
    // Without repair, the next turn would send an assistant tool_calls whose
    // result never arrived → strict providers (Anthropic) 400 and the session
    // wedges. The interrupt path must drop the dangling pair.
    const lines = [];
    let secondTurnMessages = null;
    const agentLoop = async function* (messages, opts) {
      const lastUser = [...messages].reverse().find((m) => m.role === "user");
      if (/HANG/.test(lastUser.content)) {
        // Simulate agentLoop mid-tool-loop: assistant with TWO tool_calls but
        // only ONE result pushed, then hang until the interrupt aborts us.
        messages.push({
          role: "assistant",
          content: "",
          tool_calls: [
            { id: "call_A", function: { name: "read_file", arguments: "{}" } },
            { id: "call_B", function: { name: "list_dir", arguments: "{}" } },
          ],
        });
        messages.push({
          role: "tool",
          tool_call_id: "call_A",
          content: "resultA",
        });
        await new Promise((_res, rej) => {
          const fail = () =>
            rej(
              Object.assign(new Error("This operation was aborted"), {
                name: "AbortError",
              }),
            );
          if (opts.signal?.aborted) return fail();
          opts.signal?.addEventListener("abort", fail, { once: true });
        });
      }
      // Second turn: snapshot what we were handed (post-sanitize).
      secondTurnMessages = messages.map((m) => ({
        role: m.role,
        tool_calls: m.tool_calls,
        tool_call_id: m.tool_call_id,
      }));
      yield { type: "response-complete", content: "done" };
      yield { type: "run-ended", reason: "complete" };
    };
    async function* input() {
      yield JSON.stringify({ type: "user", text: "HANG with tools" }) + "\n";
      await sleep(50);
      yield JSON.stringify({ type: "interrupt" }) + "\n";
      await sleep(20);
      yield JSON.stringify({ type: "user", text: "next" }) + "\n";
    }
    const outcome = await runAgentHeadlessStream(
      { expandFileRefs: false },
      {
        bootstrap: async () => ({ db: null }),
        getApprovalGate: async () => null,
        writeOut: (s) => lines.push(s),
        writeErr: () => {},
        agentLoop,
        input: input(),
      },
    );
    expect(secondTurnMessages).not.toBeNull();
    const resultIds = new Set(
      secondTurnMessages
        .filter((m) => m.role === "tool")
        .map((m) => m.tool_call_id),
    );
    const callIds = secondTurnMessages
      .filter((m) => m.role === "assistant" && Array.isArray(m.tool_calls))
      .flatMap((m) => m.tool_calls.map((tc) => tc.id));
    // The unanswered call_B must be gone; the answered call_A pair survives.
    expect(callIds.filter((id) => !resultIds.has(id))).toEqual([]);
    expect(callIds).toContain("call_A");
    expect(callIds).not.toContain("call_B");
    expect(outcome.exitCode).toBe(0);
  }, 20000);

  it("an interrupt with no in-flight turn is a harmless no-op", async () => {
    const lines = [];
    async function* input() {
      yield JSON.stringify({ type: "interrupt" }) + "\n";
      yield JSON.stringify({ type: "user", text: "hi" }) + "\n";
    }
    const outcome = await runAgentHeadlessStream(
      { expandFileRefs: false },
      {
        bootstrap: async () => ({ db: null }),
        getApprovalGate: async () => null,
        writeOut: (s) => lines.push(s),
        writeErr: () => {},
        agentLoop: async function* () {
          yield { type: "response-complete", content: "ok" };
          yield { type: "run-ended", reason: "complete" };
        },
        input: input(),
      },
    );
    const events = lines
      .join("")
      .trimEnd()
      .split("\n")
      .map((l) => JSON.parse(l));
    expect(
      events.filter((e) => e.type === "result" && e.subtype === "success"),
    ).toHaveLength(1);
    expect(outcome.exitCode).toBe(0);
  }, 20000);
});
