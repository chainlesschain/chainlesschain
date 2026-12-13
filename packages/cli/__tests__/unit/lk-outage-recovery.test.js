import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  _retryStreamingChat,
  agentLoop,
  chatWithTools,
} from "../helpers/test-model-egress.js";
import { STREAM_STALL_MS, chatWithStreaming } from "../../src/lib/chat-core.js";
import { createProviderResponseError } from "../../src/lib/provider-http-error.js";
import { streamRetryObservation } from "../../src/lib/stream-retry.js";
import { projectRuntimeUsageBoundary } from "../../src/lib/runtime-usage-ledger.js";

const messages = [{ role: "user", content: "List the files and summarize." }];
const primary = "https://api.vv666.ai/v1/chat/completions";
const backup = "https://api.lk666.ai/v1/chat/completions";
const options = {
  provider: "custom",
  baseUrl: "https://api.vv666.ai/v1",
  model: "gpt-6.1-sol",
  apiKey: "test-key",
  contextMemorySkipPlanning: true,
  runnableProviderFallback: false,
  autoCompact: false,
  exactToolNames: true,
};

function completion(message, finishReason = "stop") {
  return Response.json({
    choices: [
      {
        message: { role: "assistant", ...message },
        finish_reason: finishReason,
      },
    ],
    usage: { prompt_tokens: 5, completion_tokens: 3 },
  });
}

function stalledResponse(prefix, signal) {
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(prefix));
        signal?.addEventListener(
          "abort",
          () => controller.error(signal.reason),
          { once: true },
        );
      },
    }),
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("LK outage recovery", () => {
  beforeEach(() => {
    vi.stubEnv("CC_LK_BACKUP_API_KEY", "backup-test-key");
  });

  it("waits 20s on each outage and resumes the same agent turn after a completed tool", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.stubEnv("CC_LK_RETRY_SECONDS", "20");
    vi.stubEnv("CC_MAX_RETRIES", undefined);
    vi.stubEnv("CLAUDE_CODE_MAX_RETRIES", undefined);
    const cwd = mkdtempSync(join(tmpdir(), "cc-lk-recovery-"));
    const controller = new AbortController();
    const error = new TypeError("fetch failed", {
      cause: Object.assign(new Error("connection refused"), {
        code: "ECONNREFUSED",
      }),
    });
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        completion(
          {
            content: null,
            tool_calls: [
              {
                id: "call_list",
                type: "function",
                function: { name: "list_dir", arguments: '{"path":"."}' },
              },
            ],
          },
          "tool_calls",
        ),
      )
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(new Response("Unavailable", { status: 503 }))
      .mockResolvedValueOnce(completion({ content: "Listing complete." }));
    vi.stubGlobal("fetch", fetch);
    const firstWait = Promise.withResolvers();
    const secondWait = Promise.withResolvers();
    const onStreamRetry = vi.fn((attempt) =>
      (attempt === 1 ? firstWait : secondWait).resolve(),
    );
    const events = [];
    const run = (async () => {
      for await (const event of agentLoop(messages, {
        ...options,
        cwd,
        enabledToolNames: ["list_dir"],
        onStreamRetry,
        signal: controller.signal,
      }))
        events.push(event);
    })();
    try {
      await Promise.race([firstWait.promise, run]);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(onStreamRetry).toHaveBeenCalledWith(
        1,
        error,
        expect.objectContaining({ retryDelayMs: 20_000 }),
      );
      await vi.advanceTimersByTimeAsync(19_999);
      expect(fetch).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(1);
      await Promise.race([secondWait.promise, run]);
      expect(fetch).toHaveBeenCalledTimes(3);
      await vi.advanceTimersByTimeAsync(20_000);
      await run;
      expect(fetch).toHaveBeenCalledTimes(4);
      expect(fetch.mock.calls.map(([url]) => url)).toEqual([
        primary,
        primary,
        backup,
        primary,
      ]);
      expect(
        events.filter((event) => event.type === "tool-result"),
      ).toHaveLength(1);
      expect(events).toContainEqual({
        type: "response-complete",
        content: "Listing complete.",
      });
      const payloads = fetch.mock.calls
        .slice(1)
        .map(([, init]) => JSON.parse(init.body));
      expect(payloads[0].messages).toContainEqual(
        expect.objectContaining({ role: "tool", tool_call_id: "call_list" }),
      );
      expect(payloads).toEqual([payloads[0], payloads[0], payloads[0]]);
      expect(
        fetch.mock.calls.map(([, init]) => init.headers.Authorization),
      ).toEqual([
        "Bearer test-key",
        "Bearer test-key",
        "Bearer backup-test-key",
        "Bearer test-key",
      ]);
    } finally {
      controller.abort();
      await run.catch(() => {});
      await rm(cwd, { recursive: true, force: true });
    }
  }, 20_000);

  it.each([false, true])(
    "defaults to a 60s same-host retry (backup manually selected %s)",
    async (useBackup) => {
      vi.useFakeTimers();
      if (!useBackup) vi.stubEnv("CC_LK_BACKUP_API_KEY", undefined);
      vi.stubEnv("CC_LK_RETRY_SECONDS", undefined);
      vi.stubEnv("CC_MAX_RETRIES", undefined);
      vi.stubEnv("CLAUDE_CODE_MAX_RETRIES", undefined);
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(new Response("Overloaded", { status: 529 }))
        .mockResolvedValueOnce(
          new Response(
            'data: {"choices":[{"delta":{"content":"Recovered"}}]}\ndata: [DONE]\n',
          ),
        );
      vi.stubGlobal("fetch", fetch);
      const onEvent = vi.fn();
      const answer = chatWithStreaming(
        messages,
        {
          ...options,
          baseUrl: useBackup ? "https://api.lk666.ai/v1" : options.baseUrl,
        },
        onEvent,
      );
      await vi.advanceTimersByTimeAsync(59_999);
      expect(fetch).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await expect(answer).resolves.toBe("Recovered");
      const expected = useBackup ? backup : primary;
      expect(fetch.mock.calls.map(([url]) => url)).toEqual([
        expected,
        expected,
      ]);
      expect(fetch.mock.calls[1][1].headers.Authorization).toEqual(
        "Bearer test-key",
      );
      expect(onEvent.mock.calls.map(([event]) => event.type)).toEqual([
        "response-token",
        "response-complete",
      ]);
    },
  );

  it("cancels a streaming agent retry while it is waiting", async () => {
    vi.stubEnv("CC_MAX_RETRIES", undefined);
    vi.stubEnv("CLAUDE_CODE_MAX_RETRIES", undefined);
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    const stopped = new DOMException("Task stopped", "AbortError");
    await expect(
      chatWithTools(messages, {
        ...options,
        signal: controller.signal,
        onToken: vi.fn(),
        onStreamRetry: () => controller.abort(stopped),
      }),
    ).rejects.toBe(stopped);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    "retries an HTTP 200 body stall before output (streaming %s)",
    async (streaming) => {
      vi.useFakeTimers();
      vi.stubEnv("CC_LK_RETRY_SECONDS", "20");
      vi.stubEnv("CC_MAX_RETRIES", "2");
      const fetch = vi
        .fn()
        .mockImplementationOnce((_url, { signal }) =>
          stalledResponse(streaming ? "data: {" : "{", signal),
        )
        .mockResolvedValueOnce(
          streaming
            ? new Response(
                'data: {"choices":[{"delta":{"content":"Recovered"},"finish_reason":"stop"}],"usage":{"prompt_tokens":5,"completion_tokens":3}}\n\ndata: [DONE]\n',
              )
            : completion({ content: "Recovered" }),
        );
      vi.stubGlobal("fetch", fetch);
      const onStreamRetry = vi.fn();
      const onToken = streaming ? vi.fn() : undefined;
      const run = chatWithTools(messages, {
        ...options,
        streamStallTimeoutMs: 100,
        onStreamRetry,
        onToken,
      });
      const result = expect(run).resolves.toMatchObject({
        message: { content: "Recovered" },
        usage: { input_tokens: 5, output_tokens: 3 },
      });
      await vi.advanceTimersByTimeAsync(100);
      expect(fetch).toHaveBeenCalledOnce();
      expect(onStreamRetry).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ code: "ETIMEDOUT" }),
        expect.objectContaining({ retryDelayMs: 20_000 }),
      );
      await vi.advanceTimersByTimeAsync(20_000);
      await result;
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(fetch.mock.calls.map(([url]) => url)).toEqual([primary, backup]);
      expect(fetch.mock.calls[0][1].body).toEqual(fetch.mock.calls[1][1].body);
      if (onToken) expect(onToken.mock.calls).toEqual([["Recovered"]]);
    },
  );

  it("bounds LK response timeout retries even with a larger outage budget", async () => {
    vi.useFakeTimers();
    vi.stubEnv("CC_LK_RETRY_SECONDS", "20");
    vi.stubEnv("CC_MAX_RETRIES", "9");
    // The provider never even supplies headers.
    const fetch = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetch);
    const onStreamRetry = vi.fn();
    const run = chatWithTools(messages, {
      ...options,
      onToken: vi.fn(),
      streamStallTimeoutMs: 100,
      onStreamRetry,
    });
    const result = expect(run).rejects.toMatchObject({ code: "ETIMEDOUT" });
    await vi.advanceTimersByTimeAsync(20_200);
    await result;
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(onStreamRetry).toHaveBeenCalledOnce();
  });

  it.each([
    { error: { type: "upstream_error" } },
    { type: "proxy.upstream_error", req_id: "fixture", message: "private" },
    { error: { type: "new_api_error", code: "upstream_unavailable" } },
  ])(
    "retries an early LK upstream error with the same prompt and delivers one answer",
    async (providerError) => {
      vi.useFakeTimers();
      vi.stubEnv("CC_LK_RETRY_SECONDS", "20");
      vi.stubEnv("CC_MAX_RETRIES", "4");
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(`data: ${JSON.stringify(providerError)}\n\n`),
        )
        .mockResolvedValueOnce(
          new Response(
            'data: {"choices":[{"delta":{"content":"Recovered"},"finish_reason":"stop"}],"usage":{"prompt_tokens":5,"completion_tokens":3}}\n\ndata: [DONE]\n',
          ),
        );
      vi.stubGlobal("fetch", fetch);
      const onToken = vi.fn();
      const onStreamRetry = vi.fn();
      const run = chatWithTools(messages, {
        ...options,
        onToken,
        onStreamRetry,
      });
      const result = expect(run).resolves.toMatchObject({
        message: { content: "Recovered" },
        usage: { input_tokens: 5, output_tokens: 3 },
      });
      await vi.advanceTimersByTimeAsync(20_000);
      await result;
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(fetch.mock.calls.map(([url]) => url)).toEqual([primary, backup]);
      expect(fetch.mock.calls[1][1]).toMatchObject({
        headers: { Authorization: "Bearer backup-test-key" },
        redirect: "error",
      });
      expect(fetch.mock.calls[0][1].body).toEqual(fetch.mock.calls[1][1].body);
      expect(onStreamRetry).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ code: "CC_CHAT_COMPLETIONS_STREAM_FAILED" }),
        expect.objectContaining({ retryDelayMs: 20_000, lkBackup: true }),
      );
      const [attempt, error, telemetry] = onStreamRetry.mock.calls[0];
      expect(
        streamRetryObservation(attempt, error, telemetry, options),
      ).toMatchObject({
        reason: "service_unavailable",
        retryTarget: "lk_backup",
      });
      expect(onToken.mock.calls).toEqual([["Recovered"]]);
    },
  );

  it("uses the nearest working LK model with separately attributed usage", async () => {
    vi.stubEnv("CC_MAX_RETRIES", "1");
    const unavailable = {
      error: { type: "new_api_error", code: "upstream_unavailable" },
    };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(`data: ${JSON.stringify(unavailable)}\n\n`),
      )
      .mockResolvedValueOnce(
        Response.json({ error: { code: "model_not_found" } }, { status: 404 }),
      )
      .mockResolvedValueOnce(
        new Response(
          'data: {"choices":[{"delta":{"content":"Recovered"},"finish_reason":"stop"}],"usage":{"prompt_tokens":5,"completion_tokens":3}}\n\ndata: [DONE]\n',
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const events = [];
    const onProviderFallback = vi.fn();
    for await (const event of agentLoop(messages, {
      ...options,
      model: "gpt-6.2-sol",
      enabledToolNames: [],
      strictUsageTelemetry: true,
      onProviderFallback,
      onToken: vi.fn(),
    }))
      events.push(event);

    const attempts = fetch.mock.calls.map(([url, init]) => ({
      url,
      key: init.headers.Authorization,
      model: JSON.parse(init.body).model,
    }));
    const tried = ["gpt-6.2-sol", "gpt-6.1-sol", "gpt-6-sol"];
    expect(attempts).toEqual(
      tried.map((model) => ({ url: primary, key: "Bearer test-key", model })),
    );
    expect(onProviderFallback.mock.calls.map(([info]) => info.toModel)).toEqual(
      tried.slice(1),
    );
    const started = events.filter(
      (event) => event.type === "model-usage-started",
    );
    const settled = events.filter((event) =>
      ["model-usage-unknown", "token-usage"].includes(event.type),
    );
    expect(started.map((event) => event.model)).toEqual(tried);
    expect(new Set(started.map((event) => event.callId)).size).toBe(3);
    expect(
      settled.map((event) => [event.type, event.model, event.callId]),
    ).toEqual([
      ["model-usage-unknown", tried[0], started[0].callId],
      ["model-usage-unknown", tried[1], started[1].callId],
      ["token-usage", tried[2], started[2].callId],
    ]);
    expect(events).toContainEqual({
      type: "response-complete",
      content: "Recovered",
    });
  });

  it("suggests the next model after a tool delta without sending another request", async () => {
    vi.stubEnv("CC_MAX_RETRIES", "1");
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"tool"}]}}]}\n\n' +
            'data: {"error":{"type":"new_api_error","code":"upstream_unavailable"}}\n\n',
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const onProviderFallback = vi.fn();
    const run = async () => {
      for await (const _event of agentLoop(messages, {
        ...options,
        model: "gpt-6.2-sol",
        enabledToolNames: [],
        onProviderFallback,
        onToken: vi.fn(),
      })) {
        /* drain */
      }
    };
    await expect(run()).rejects.toMatchObject({
      code: "CC_CHAT_COMPLETIONS_STREAM_FAILED",
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(onProviderFallback).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: "lk-model-suggestion",
        toModel: "gpt-6.1-sol",
      }),
    );
  });

  it("leaves an authentication failure on the original model", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { error: { code: "model_unavailable" } },
          { status: 401 },
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const onProviderFallback = vi.fn();
    const run = async () => {
      for await (const _event of agentLoop(messages, {
        ...options,
        model: "gpt-6.2-sol",
        enabledToolNames: [],
        onProviderFallback,
      })) {
        /* drain */
      }
    };
    await expect(run()).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledOnce();
    expect(onProviderFallback).not.toHaveBeenCalled();
  });

  it("honors the server delay before deferring an HTTP model outage to the candidate", async () => {
    vi.useFakeTimers();
    const error = await createProviderResponseError(
      "custom",
      Response.json(
        { error: { type: "new_api_error", code: "upstream_unavailable" } },
        { status: 503, headers: { "Retry-After": "2" } },
      ),
    );
    const attempt = vi.fn().mockRejectedValue(error);
    const sleep = vi.fn().mockResolvedValue(undefined);
    await expect(
      _retryStreamingChat(attempt, {
        deferLkModelRetry: true,
        lkOutageIntervalMs: 20_000,
        retries: 1,
        sleep,
      }),
    ).rejects.toBe(error);
    expect(sleep).toHaveBeenCalledWith(2_000);
    expect(attempt).toHaveBeenCalledOnce();
  });

  it.each([
    [
      "visible output",
      'data: {"choices":[{"delta":{"content":"Partial"}}]}\n\n',
    ],
    [
      "a tool delta",
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"tool"}]}}]}\n\n',
    ],
    [
      "usage",
      'data: {"choices":[],"usage":{"prompt_tokens":5,"completion_tokens":3}}\n\n',
    ],
  ])("keeps an LK stream error final after %s", async (_kind, prefix) => {
    vi.stubEnv("CC_MAX_RETRIES", "4");
    const fetch = vi.fn(
      () =>
        new Response(
          prefix +
            'data: {"error":{"type":"new_api_error","code":"upstream_unavailable"}}\n\n',
        ),
    );
    vi.stubGlobal("fetch", fetch);
    const onStreamRetry = vi.fn();
    await expect(
      chatWithTools(messages, { ...options, onToken: vi.fn(), onStreamRetry }),
    ).rejects.toMatchObject({
      code: "CC_CHAT_COMPLETIONS_STREAM_FAILED",
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(onStreamRetry).not.toHaveBeenCalled();
  });

  it("shares the same CLI chat replay allowance across a stall and an early upstream error", async () => {
    vi.useFakeTimers();
    vi.stubEnv("CC_LK_RETRY_SECONDS", "20");
    vi.stubEnv("CC_MAX_RETRIES", "5");
    const fetch = vi
      .fn()
      .mockImplementationOnce((_url, { signal }) =>
        stalledResponse("data: {", signal),
      )
      .mockResolvedValueOnce(
        new Response('data: {"error":{"type":"upstream_error"}}\n\n'),
      );
    vi.stubGlobal("fetch", fetch);
    const answer = chatWithStreaming(messages, options, vi.fn());
    const result = expect(answer).rejects.toMatchObject({
      code: "CC_CHAT_COMPLETIONS_STREAM_FAILED",
    });
    await vi.advanceTimersByTimeAsync(STREAM_STALL_MS + 20_000);
    await result;
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([false, true])(
    "preserves a final error with usage on the same SSE frame (chat %s)",
    async (chat) => {
      vi.stubEnv("CC_MAX_RETRIES", "3");
      const fetch = vi.fn(
        () =>
          new Response(
            'data: {"error":{"type":"upstream_error"},"usage":{"prompt_tokens":5,"completion_tokens":1}}\n\n',
          ),
      );
      vi.stubGlobal("fetch", fetch);
      await expect(
        chat
          ? chatWithStreaming(messages, options, vi.fn())
          : chatWithTools(messages, { ...options, onToken: vi.fn() }),
      ).rejects.toMatchObject({ code: "CC_CHAT_COMPLETIONS_STREAM_FAILED" });
      expect(fetch).toHaveBeenCalledOnce();
    },
  );

  it("keeps an already-visible partial completion on timeout", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockImplementation(() =>
        stalledResponse(
          'data: {"choices":[{"delta":{"content":"Partial"}}]}\n\n',
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const onStreamRetry = vi.fn();
    const onToken = vi.fn();
    const run = chatWithTools(messages, {
      ...options,
      onToken,
      streamStallTimeoutMs: 100,
      onStreamRetry,
    });
    await vi.advanceTimersByTimeAsync(100);
    await expect(run).resolves.toMatchObject({
      message: { content: "Partial", _truncated: true },
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(onToken.mock.calls).toEqual([["Partial"]]);
    expect(onStreamRetry).not.toHaveBeenCalled();
  });

  it("retries a stalled LK body in CLI chat with one answer and one retry notice", async () => {
    vi.useFakeTimers();
    vi.stubEnv("CC_LK_RETRY_SECONDS", "20");
    const fetch = vi
      .fn()
      .mockImplementationOnce((_url, { signal }) =>
        stalledResponse("data: {", signal),
      )
      .mockResolvedValueOnce(
        new Response(
          'data: {"choices":[{"delta":{"content":"Recovered"}}]}\ndata: [DONE]\n',
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const onStreamRetry = vi.fn();
    const onEvent = vi.fn();
    const answer = chatWithStreaming(
      messages,
      { ...options, onStreamRetry },
      onEvent,
    );
    const result = expect(answer).resolves.toBe("Recovered");
    await vi.advanceTimersByTimeAsync(STREAM_STALL_MS + 20_000);
    await result;
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([primary, backup]);
    expect(onStreamRetry).toHaveBeenCalledOnce();
    expect(onEvent.mock.calls.map(([event]) => event.type)).toEqual([
      "response-token",
      "response-complete",
    ]);
  });

  it("records a failed LK attempt's safe transport evidence on the usage ledger row", async () => {
    const error = new TypeError("fetch failed", {
      cause: Object.assign(new Error("private transport details"), {
        code: "ECONNRESET",
      }),
    });
    const fetch = vi.fn().mockRejectedValue(error);
    vi.stubGlobal("fetch", fetch);
    const events = [];
    await expect(
      (async () => {
        for await (const event of agentLoop(messages, {
          ...options,
          enabledToolNames: [],
          onToken: vi.fn(),
        }))
          events.push(event);
      })(),
    ).rejects.toBe(error);
    const started = events.find(
      (event) => event.type === "model-usage-started",
    );
    const unknown = events.find(
      (event) => event.type === "model-usage-unknown",
    );
    const stored = projectRuntimeUsageBoundary(unknown, "unknown");
    expect(stored.callId).toBe(started.callId);
    expect(stored.failure).toEqual({
      stage: "request_transport",
      request_state: "unknown",
      transport_code: "ECONNRESET",
    });
    expect(JSON.stringify(stored)).not.toContain("private transport details");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each([401, 403, 429, 502, 504])(
    "surfaces HTTP %i without another model request",
    async (status) => {
      const fetch = vi.fn().mockResolvedValue(new Response(null, { status }));
      vi.stubGlobal("fetch", fetch);
      await expect(chatWithTools(messages, options)).rejects.toMatchObject({
        status,
      });
      expect(fetch).toHaveBeenCalledTimes(1);
    },
  );
});
