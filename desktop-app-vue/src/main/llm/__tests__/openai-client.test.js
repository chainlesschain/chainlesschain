import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../utils/logger.js", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

const { isRetryableTransportError, OpenAIClient } = require("../openai-client");
const { postDesktopChat } = require("../lk-outage-retry");

describe("OpenAIClient status ingress", () => {
  const transport = { get: vi.fn(), post: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the control-plane model listing for Volcengine without invoking chat", async () => {
    transport.get.mockResolvedValue({
      data: { data: [{ id: "doubao-seed", created: 1, owned_by: "volc" }] },
    });
    const client = new OpenAIClient({
      baseURL: "https://ark.cn-beijing.volces.com/api/v3",
    });
    client.client = transport;

    await expect(client.checkStatus()).resolves.toEqual({
      available: true,
      models: [{ name: "doubao-seed", created: 1, owned_by: "volc" }],
    });
    expect(transport.get).toHaveBeenCalledWith("/models");
    expect(transport.post).not.toHaveBeenCalled();
  });

  it("classifies retries only from allowlisted transport identifiers", () => {
    expect(isRetryableTransportError({ code: "ETIMEDOUT" })).toBe(true);
    expect(isRetryableTransportError({ code: "ERR_NETWORK" })).toBe(true);
    expect(isRetryableTransportError({ name: "TimeoutError" })).toBe(true);
    expect(
      isRetryableTransportError({
        code: "PRIVATE_PROVIDER_FAILURE",
        message: "timeout with private provider payload",
      }),
    ).toBe(false);

    const hostile = new Proxy(new Error("private provider payload"), {
      get() {
        throw new Error("provider error inspection blocked");
      },
    });
    expect(isRetryableTransportError(hostile)).toBe(false);
  });
});

describe("Desktop LK model requests", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("waits for the server deadline and retries the same streaming request", async () => {
    vi.useFakeTimers();
    vi.stubEnv("CC_LK_RETRY_SECONDS", "20");
    vi.spyOn(require("node:timers/promises"), "setTimeout").mockImplementation(
      (delay) => new Promise((resolve) => setTimeout(resolve, delay)),
    );
    const destroy = vi.fn();
    const result = { data: { on: vi.fn() } };
    const post = vi
      .fn()
      .mockRejectedValueOnce({
        response: {
          status: 503,
          headers: { "retry-after": "25" },
          data: { destroy },
        },
      })
      .mockResolvedValueOnce(result);
    const client = {
      baseURL: "https://api.lk666.ai/v1",
      client: { post },
      providerLog: { retry: vi.fn() },
    };
    const body = { model: "example", stream: true };
    const pending = postDesktopChat(
      client,
      "/chat/completions",
      body,
      "chat-stream",
      {
        responseType: "stream",
      },
    );
    await vi.advanceTimersByTimeAsync(24_999);
    expect(post).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toBe(result);
    expect(post.mock.calls).toEqual([
      ["/chat/completions", body, { responseType: "stream", maxRedirects: 0 }],
      ["/chat/completions", body, { responseType: "stream", maxRedirects: 0 }],
    ]);
    expect(destroy).toHaveBeenCalledOnce();
  }, 3000);

  it("stops before the next request when cancelled during the wait", async () => {
    const controller = new AbortController();
    const retrying = Promise.withResolvers();
    const post = vi.fn().mockRejectedValue({ code: "ENOTFOUND" });
    const client = {
      baseURL: "https://api.vv666.ai",
      client: { post },
      providerLog: { retry: () => retrying.resolve() },
    };
    const pending = postDesktopChat(client, "/v1/messages", {}, "chat", {
      signal: controller.signal,
    });
    await retrying.promise;
    const cancelled = expect(pending).rejects.toMatchObject({
      name: "AbortError",
    });
    controller.abort();
    await cancelled;
    expect(post).toHaveBeenCalledOnce();
  });
});
