/**
 * Headless auto-compaction in `agentLoop` (Claude-Code `--print` parity).
 *
 * When a run's message history grows past the compressor's threshold, the loop
 * compacts it in place at the top of an iteration (a clean tool-pair boundary),
 * emits a `compaction` event, and calls `options.onCompaction`. It is default-on
 * but opt-out via `autoCompact: false` (the interactive REPL opts out). The LLM
 * is mocked; no real provider or network is involved.
 */
import { describe, it, expect, vi } from "vitest";
import { agentLoop } from "../helpers/test-model-egress.js";

/** A chatFn that immediately returns a final (tool-free) assistant message. */
function finalReplyChatFn() {
  return async () => ({
    message: { role: "assistant", content: "final answer" },
    usage: { input_tokens: 1, output_tokens: 1 },
  });
}

/** Seed > threshold messages (default maxMessages = 20 when no model given). */
function seedLargeHistory() {
  const msgs = [{ role: "system", content: "system prompt" }];
  for (let i = 0; i < 18; i++) {
    msgs.push({
      role: "user",
      content: `question ${i} with filler words here`,
    });
    msgs.push({
      role: "assistant",
      content: `answer ${i} with filler words here`,
    });
  }
  msgs.push({ role: "user", content: "the final question" });
  return msgs;
}

async function drain(iterable) {
  const out = [];
  for await (const event of iterable) out.push(event);
  return out;
}

describe("agentLoop headless auto-compaction", () => {
  it.each(["committed", "degraded"])(
    "hands off input received during %s compaction before dispatch",
    async (status) => {
      const messages = seedLargeHistory();
      let queued = false;
      const chatFn = vi.fn(finalReplyChatFn());
      const events = await drain(
        agentLoop(messages, {
          chatFn,
          autoMicroCompact: false,
          shouldYieldToUser: () => queued,
          _autoCompactor: {
            shouldAutoCompact: () => true,
            compress: async () => {
              queued = true;
              return {
                messages: [messages[0], messages.at(-1)],
                stats: {
                  saved: 0,
                  canonicalAlreadySettled: true,
                  canonicalReceipt: { status },
                },
              };
            },
          },
        }),
      );
      expect(events.some(({ type }) => type === "compaction")).toBe(true);
      expect(events.at(-1)).toMatchObject({
        type: "run-ended",
        reason: "user-input-pending",
      });
      expect(events.some(({ type }) => type === "model-usage-started")).toBe(
        false,
      );
      expect(chatFn).not.toHaveBeenCalled();
    },
  );

  it.each(["committed", "degraded"])(
    "applies a %s canonical replacement with zero estimated savings before the next model call",
    async (status) => {
      const messages = seedLargeHistory();
      const retained = [
        messages[0],
        { role: "assistant", content: "durable summary" },
        messages.at(-1),
      ];
      const providerInputs = [];
      const onCompaction = vi.fn();
      const events = await drain(
        agentLoop(messages, {
          chatFn: async (input) => {
            providerInputs.push(structuredClone(input));
            return finalReplyChatFn()();
          },
          autoMicroCompact: false,
          onCompaction,
          _autoCompactor: {
            shouldAutoCompact: () => true,
            compress: async () => ({
              messages: retained,
              stats: {
                saved: 0,
                canonicalAlreadySettled: true,
                canonicalReceipt: { status },
              },
            }),
          },
        }),
      );
      expect(providerInputs).toHaveLength(1);
      expect(providerInputs[0]).toContainEqual(retained[1]);
      expect(messages).toContainEqual(retained[1]);
      expect(messages).not.toContainEqual({
        role: "user",
        content: "question 0 with filler words here",
      });
      expect(
        events.find(({ type }) => type === "compaction")?.stats.saved,
      ).toBe(0);
      expect(onCompaction).not.toHaveBeenCalled();
    },
  );
  it("propagates a budget refusal before trying the main model or replacing history", async () => {
    const messages = seedLargeHistory();
    const original = structuredClone(messages);
    const failure = Object.assign(new Error("unresolved model liability"), {
      code: "CC_BUDGET_TRANSPORT_UNKNOWN",
    });
    const chatFn = vi.fn(finalReplyChatFn());
    await expect(
      drain(
        agentLoop(messages, {
          chatFn,
          _autoCompactor: {
            shouldAutoCompact: () => true,
            compress: async () => {
              throw failure;
            },
          },
        }),
      ),
    ).rejects.toBe(failure);
    expect(chatFn).not.toHaveBeenCalled();
    expect(messages).toEqual(original);
  });

  const structuredSummary = () =>
    JSON.stringify({
      objective: "finish the requested change",
      constraints: ["do not widen permissions"],
      keyDecisions: ["use a session-scoped state model"],
      changedFiles: ["src/a.js"],
      tests: ["unit tests passed"],
      unresolvedSideEffects: [],
      checkpoints: ["checkpoint-1"],
      blockers: [],
      nextSteps: ["run integration tests"],
    });

  it("compacts a large history and emits a compaction event + onCompaction", async () => {
    const messages = seedLargeHistory();
    const original = messages.length;
    let compactionStats = null;

    const events = await drain(
      agentLoop(messages, {
        chatFn: finalReplyChatFn(),
        onCompaction: (stats) => {
          compactionStats = stats;
        },
      }),
    );

    const compaction = events.find((e) => e.type === "compaction");
    expect(compaction).toBeTruthy();
    expect(compaction.stats.saved).toBeGreaterThan(0);
    // The shared array was mutated in place — the caller sees the shrink.
    expect(messages.length).toBeLessThan(original);
    // onCompaction received the same stats.
    expect(compactionStats).toBeTruthy();
    expect(compactionStats.compressedMessages).toBeLessThan(
      compactionStats.originalMessages,
    );
  });

  it("does NOT compact when autoCompact is false", async () => {
    const messages = seedLargeHistory();
    const original = messages.length;

    const events = await drain(
      agentLoop(messages, {
        chatFn: finalReplyChatFn(),
        autoCompact: false,
      }),
    );

    expect(events.find((e) => e.type === "compaction")).toBeUndefined();
    expect(messages.length).toBe(original);
  });

  it("does NOT compact a short history", async () => {
    const messages = [
      { role: "system", content: "s" },
      { role: "user", content: "hi" },
    ];

    const events = await drain(
      agentLoop(messages, { chatFn: finalReplyChatFn() }),
    );

    expect(events.find((e) => e.type === "compaction")).toBeUndefined();
  });

  it("uses the injected structured provider query before count truncation", async () => {
    const messages = seedLargeHistory();
    const compactionLlmQuery = vi.fn(async () => ({
      summary: structuredSummary(),
      usage: { input_tokens: 123, output_tokens: 45 },
      provider: "mock-summary",
      model: "summary-1",
    }));

    const events = await drain(
      agentLoop(messages, {
        chatFn: finalReplyChatFn(),
        compactionLlmQuery,
      }),
    );

    const compaction = events.find((event) => event.type === "compaction");
    expect(compactionLlmQuery).toHaveBeenCalledOnce();
    expect(compaction.stats).toMatchObject({
      summaryMode: "llm-structured",
      degraded: false,
      summaryProvider: "mock-summary",
      summaryModel: "summary-1",
      summaryUsage: {
        inputTokens: 123,
        outputTokens: 45,
        cacheReadTokens: 0,
        cacheCreationTokens: 0,
      },
    });
    expect(
      events.filter(
        (event) =>
          event.type === "token-usage" &&
          event.source === "semantic-compaction",
      ),
    ).toEqual([
      expect.objectContaining({
        provider: "mock-summary",
        model: "summary-1",
        usage: {
          input_tokens: 123,
          output_tokens: 45,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      }),
    ]);
    expect(
      messages.some((message) =>
        String(message.content).includes("finish the requested change"),
      ),
    ).toBe(true);
  });

  it("emits an explicit degraded event when semantic output is invalid", async () => {
    const events = await drain(
      agentLoop(seedLargeHistory(), {
        chatFn: finalReplyChatFn(),
        compactionLlmQuery: async () => "not-json",
      }),
    );

    const degraded = events.find(
      (event) => event.type === "compaction-degraded",
    );
    expect(degraded).toMatchObject({
      summaryMode: "extractive-fallback",
    });
    expect(degraded.reason).toMatch(/^invalid_llm_summary:/);
  });

  it("commits degraded compaction before a budget consumer stops on usage", async () => {
    const messages = seedLargeHistory();
    const original = messages.length;
    const onCompaction = vi.fn();
    const events = [];

    for await (const event of agentLoop(messages, {
      chatFn: finalReplyChatFn(),
      onCompaction,
      compactionLlmQuery: async () => ({
        summary: "not-json",
        usage: { input_tokens: 1_000_000, output_tokens: 10 },
        provider: "mock-summary",
        model: "summary-budget-cutoff",
      }),
    })) {
      events.push(event);
      if (
        event.type === "token-usage" &&
        event.source === "semantic-compaction"
      ) {
        break;
      }
    }

    expect(messages.length).toBeLessThan(original);
    expect(onCompaction).toHaveBeenCalledOnce();
    expect(events.map((event) => event.type)).toEqual(
      expect.arrayContaining([
        "compaction-degraded",
        "compaction",
        "token-usage",
      ]),
    );
    expect(
      events.findIndex((event) => event.type === "compaction-degraded"),
    ).toBeLessThan(
      events.findIndex(
        (event) =>
          event.type === "token-usage" &&
          event.source === "semantic-compaction",
      ),
    );
    expect(events.some((event) => event.type === "response-complete")).toBe(
      false,
    );
  });

  it("settles against the pre-provider snapshot before replacing live messages", async () => {
    const messages = seedLargeHistory();
    const original = [...messages];
    const onCompaction = vi.fn((_stats, _candidate, settlement) => {
      expect(messages).toEqual(original);
      expect(settlement.expectedMessages).toEqual(original);
      return { hash: "compact-head" };
    });

    const events = await drain(
      agentLoop(messages, {
        chatFn: finalReplyChatFn(),
        compactionLlmQuery: async () => ({
          summary: structuredSummary(),
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
        onCompaction,
        autoMicroCompact: false,
      }),
    );

    expect(onCompaction).toHaveBeenCalledOnce();
    expect(events.some((event) => event.type === "compaction")).toBe(true);
    expect(messages.length).toBeLessThan(original.length);
  });

  it("does not apply or retry a paid candidate after stale CAS", async () => {
    const messages = seedLargeHistory();
    const original = [...messages];
    const stale = Object.assign(new Error("external turn committed"), {
      code: "SESSION_REVISION_STALE",
    });
    const compactionLlmQuery = vi.fn(async () => ({
      summary: structuredSummary(),
      usage: { input_tokens: 10, output_tokens: 5 },
      provider: "mock-summary",
      model: "summary-stale",
    }));

    const events = await drain(
      agentLoop(messages, {
        chatFn: finalReplyChatFn(),
        compactionLlmQuery,
        onCompaction: () => {
          throw stale;
        },
        autoMicroCompact: false,
      }),
    );

    expect(compactionLlmQuery).toHaveBeenCalledOnce();
    expect(messages).toEqual(original);
    expect(events.some((event) => event.type === "compaction")).toBe(false);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "compaction-degraded",
        reason: "session_messages_changed_during_compaction",
        code: "SESSION_REVISION_STALE",
      }),
    );
    expect(
      events.filter(
        (event) =>
          event.type === "token-usage" &&
          event.source === "semantic-compaction",
      ),
    ).toHaveLength(1);
    expect(events.some((event) => event.type === "response-complete")).toBe(
      false,
    );
  });

  it("fails closed when provider transport usage is outcome-unknown", async () => {
    const messages = seedLargeHistory();
    const original = [...messages];
    const onCompaction = vi.fn();

    const events = await drain(
      agentLoop(messages, {
        chatFn: finalReplyChatFn(),
        compactionLlmQuery: async () => {
          throw new Error("connection reset after upload");
        },
        onCompaction,
        autoMicroCompact: false,
      }),
    );

    expect(onCompaction).not.toHaveBeenCalled();
    expect(messages).toEqual(original);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "compaction-usage-unknown",
        reason: "provider_transport_outcome_unknown",
      }),
    );
    expect(events.some((event) => event.type === "response-complete")).toBe(
      false,
    );
  });
});

describe("agentLoop microcompact auto-trigger", () => {
  // A few messages but an OLD huge tool result → token-bloat, low count.
  function seedTokenBloat() {
    const msgs = [
      { role: "system", content: "sys" },
      { role: "user", content: "read the file" },
      {
        role: "assistant",
        content: "",
        tool_calls: [{ id: "t1", function: { name: "read_file" } }],
      },
      { role: "tool", tool_call_id: "t1", content: "X".repeat(2000) },
    ];
    for (let i = 0; i < 4; i++) {
      msgs.push({ role: "assistant", content: "a" + i });
      msgs.push({ role: "user", content: "q" + i });
    }
    return msgs; // 12 msgs; the 2000-char tool result is older than keepRecent=6
  }
  // Over threshold while total content is large; under once the tool result is trimmed.
  function fakeCompactor() {
    return {
      compress: vi.fn(async (msgs) => ({
        messages: [msgs[0], ...msgs.slice(-2)],
        stats: {
          saved: 1,
          originalMessages: msgs.length,
          compressedMessages: 3,
        },
      })),
      shouldAutoCompact: (msgs) =>
        msgs.reduce(
          (n, m) => n + (typeof m.content === "string" ? m.content.length : 0),
          0,
        ) > 1500,
    };
  }

  it("trims old tool results and SKIPS the full compaction when that suffices", async () => {
    const messages = seedTokenBloat();
    const original = [...messages];
    const comp = fakeCompactor();
    const onCompaction = vi.fn((stats, candidate, settlement) => {
      expect(messages).toEqual(original);
      expect(stats.strategy).toBe("microcompact");
      expect(candidate.find((m) => m.role === "tool").content).toHaveLength(
        400,
      );
      expect(settlement.expectedMessages).toEqual(original);
      return { hash: "microcompact-head" };
    });
    const events = await drain(
      agentLoop(messages, {
        chatFn: finalReplyChatFn(),
        _autoCompactor: comp,
        onCompaction,
      }),
    );
    expect(
      events.find((e) => e.type === "micro-compaction")?.stats.trimmed,
    ).toBe(1);
    expect(events.find((e) => e.type === "compaction")).toBeUndefined(); // full skipped
    expect(comp.compress).not.toHaveBeenCalled();
    expect(onCompaction).toHaveBeenCalledOnce();
    expect(messages.find((m) => m.role === "tool").content).toContain(
      "tool result trimmed",
    );
  });

  it("does not apply or continue after a stale microcompact settlement", async () => {
    const messages = seedTokenBloat();
    const original = [...messages];
    const chatFn = vi.fn(finalReplyChatFn());
    const stale = Object.assign(new Error("concurrent turn committed"), {
      code: "SESSION_REVISION_STALE",
    });

    const events = await drain(
      agentLoop(messages, {
        chatFn,
        _autoCompactor: fakeCompactor(),
        onCompaction: () => {
          throw stale;
        },
      }),
    );

    expect(messages).toEqual(original);
    expect(chatFn).not.toHaveBeenCalled();
    expect(events.some((event) => event.type === "micro-compaction")).toBe(
      false,
    );
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "compaction-degraded",
        reason: "session_messages_changed_during_compaction",
        code: "SESSION_REVISION_STALE",
      }),
    );
  });

  it("settles only the final candidate when microcompact still needs a summary", async () => {
    const messages = seedTokenBloat();
    const original = [...messages];
    const comp = fakeCompactor();
    comp.shouldAutoCompact = () => true;
    const onCompaction = vi.fn((_stats, candidate, settlement) => {
      expect(messages).toEqual(original);
      expect(candidate).toHaveLength(3);
      expect(settlement.expectedMessages).toEqual(original);
      return { hash: "semantic-head" };
    });

    const events = await drain(
      agentLoop(messages, {
        chatFn: finalReplyChatFn(),
        _autoCompactor: comp,
        onCompaction,
      }),
    );

    expect(comp.compress).toHaveBeenCalledOnce();
    expect(
      comp.compress.mock.calls[0][0].find((m) => m.role === "tool").content,
    ).toHaveLength(400);
    expect(onCompaction).toHaveBeenCalledOnce();
    expect(events.some((event) => event.type === "micro-compaction")).toBe(
      false,
    );
    expect(events.some((event) => event.type === "compaction")).toBe(true);
  });

  it("falls through to the full compaction when the trim is not enough", async () => {
    // count-based threshold (39 msgs > 20), no large tool results → microcompact no-ops.
    const messages = seedLargeHistory();
    const events = await drain(
      agentLoop(messages, { chatFn: finalReplyChatFn() }),
    );
    expect(events.find((e) => e.type === "micro-compaction")).toBeUndefined();
    expect(events.find((e) => e.type === "compaction")).toBeTruthy();
  });

  it("autoMicroCompact: false disables the pre-pass (full compaction runs)", async () => {
    const messages = seedTokenBloat();
    const comp = fakeCompactor();
    const events = await drain(
      agentLoop(messages, {
        chatFn: finalReplyChatFn(),
        _autoCompactor: comp,
        autoMicroCompact: false,
      }),
    );
    expect(events.find((e) => e.type === "micro-compaction")).toBeUndefined();
    expect(comp.compress).toHaveBeenCalled();
  });
});
