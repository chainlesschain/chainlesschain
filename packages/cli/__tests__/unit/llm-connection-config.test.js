import { describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  config: {
    llm: {
      provider: "openai",
      baseUrl: "https://old.example/v1",
      apiKey: "old-key",
      model: "old-model",
    },
  },
  calls: [],
}));
vi.mock("../../src/lib/config-manager.js", () => ({
  loadConfig: () => structuredClone(state.config),
  updateConfigAtomically: (mutate) => {
    const next = structuredClone(state.config);
    mutate(next);
    state.calls.push(next);
  },
  setSecretConfigValue: (key, value, opts) => {
    const next = structuredClone(state.config);
    opts.configMutator(next);
    let target = next;
    const path = key.split(".");
    for (const part of path.slice(0, -1)) target = target[part] ||= {};
    target[path.at(-1)] = value;
    opts.storedValueMutator?.(next, value);
    state.calls.push(next);
  },
}));
import {
  normalizeLlmConnection,
  saveLlmConnection,
  readLlmConnectionInput,
  readLlmConnection,
} from "../../src/lib/llm-connection-config.js";
import { probeLlmConnection } from "../../src/lib/llm-connection-probe.js";
import { Readable } from "node:stream";
describe("LLM custom connection", () => {
  it("returns saved-model planning limits without the credential or URL", () => {
    const old = state.config.llm;
    try {
      state.config.llm = {
        provider: "anthropic",
        model: "claude-fable-5-2",
        apiKey: "sensitive",
      };
      expect(readLlmConnection().capabilities).toEqual({
        contextWindowTokens: 1000000,
        windowSource: "official-model-docs",
        advertisedMaxOutputTokens: 128000,
        runtimeVerified: false,
      });
      state.config.llm.baseUrl = "https://gateway.example/v1";
      state.config.llm.model = "claude-opus-4-1-20250805";
      const { capabilities } = readLlmConnection();
      expect(capabilities).toMatchObject({
        windowSource: "provider-default",
        retirement: { state: "unverified" },
      });
      expect(JSON.stringify(capabilities)).not.toMatch(/gateway|sensitive/);
    } finally {
      state.config.llm = old;
    }
  });
  it("returns non-secret UI configuration and rejects incompatible LK models", () => {
    expect(readLlmConnection()).toMatchObject({
      provider: "openai",
      hasKey: true,
    });
    expect(readLlmConnection()).not.toHaveProperty("apiKey");
    expect(() =>
      normalizeLlmConnection({
        provider: "custom",
        model: "claude-opus-5-5",
        baseUrl: "https://api.vv666.ai/v1",
      }),
    ).toThrow("protocol");
    expect(() =>
      normalizeLlmConnection({
        provider: "gemini",
        model: "gemini-4-carbon",
        baseUrl: "https://api.lk666.ai/v1",
      }),
    ).toThrow("protocol");
    state.calls.length = 0;
    expect(() =>
      saveLlmConnection({
        provider: "custom",
        model: "gpt-6.1-sol",
        baseUrl: "https://api.vv666.ai/v1",
      }),
    ).toThrow("own API key");
    expect(state.calls).toHaveLength(0);
    saveLlmConnection({
      provider: "custom",
      model: "gpt-6.1-sol",
      baseUrl: "https://api.vv666.ai/v1",
      apiKey: "fixture-channel-key",
    });
    expect(state.calls).toHaveLength(1);
    expect(state.calls[0].llm).toMatchObject({
      provider: "custom",
      baseUrl: "https://api.vv666.ai/v1",
      apiKey: "fixture-channel-key",
    });
  });
  const draft = {
    provider: "openai",
    model: "my/custom-model",
    baseUrl: "https://relay.example/proxy/v1",
    visionModel: "",
    apiKey: "new-key",
  };
  it("saves a keyless custom local platform without reusing a previous endpoint's secret", () => {
    state.calls.length = 0;
    const result = saveLlmConnection({
      ...draft,
      provider: "custom",
      baseUrl: "http://localhost:1234/v1",
      apiKey: "",
    });
    expect(result).toMatchObject({
      provider: "custom",
      model: draft.model,
      baseUrl: "http://localhost:1234/v1",
    });
    expect(state.calls).toHaveLength(1);
    expect(state.calls[0].llm).not.toHaveProperty("apiKey");
  });

  it("accepts an authenticated custom LAN platform with its explicit HTTP setting", () => {
    state.calls.length = 0;
    saveLlmConnection({
      ...draft,
      provider: "custom",
      baseUrl: "http://192.168.31.79:8889/v1",
      allowHttp: true,
    });
    expect(state.calls[0].llm).toMatchObject({
      provider: "custom",
      baseUrl: "http://192.168.31.79:8889/v1",
      apiKey: "new-key",
    });
  });
  it("updates endpoint and secret in one transaction while clearing the optional vision model", () => {
    state.calls.length = 0;
    const result = saveLlmConnection(draft);
    expect(state.calls).toHaveLength(1);
    expect(state.calls[0].llm).toMatchObject({
      provider: "openai",
      baseUrl: draft.baseUrl,
      apiKey: "new-key",
      visionModel: null,
    });
    expect(result).not.toHaveProperty("apiKey");
  });
  it("does not reuse the original key across destinations", () => {
    expect(() => saveLlmConnection({ ...draft, apiKey: "" })).toThrow(
      "own API key",
    );
    expect(() =>
      saveLlmConnection({
        ...draft,
        baseUrl: state.config.llm.baseUrl,
        apiKey: "",
      }),
    ).not.toThrow();
  });
  it("restores legacy credentials with a missing model and an equivalent URL", () => {
    const original = state.config;
    state.config = {
      llm: {
        provider: "volcengine",
        baseUrl: " https://ARK.CN-BEIJING.volces.com:443/api/v3/ ",
        apiKey: "legacy-volc-key",
      },
    };
    try {
      const metadata = readLlmConnection();
      expect(metadata.savedConnections).toContainEqual(
        expect.objectContaining({ provider: "volcengine", hasKey: true }),
      );
      expect(JSON.stringify(metadata)).not.toContain("legacy-volc-key");
      saveLlmConnection({
        provider: "custom",
        model: "local-model",
        baseUrl: "http://localhost:1234/v1",
      });
      state.config = state.calls.at(-1);
      expect(state.config.llm).not.toHaveProperty("apiKey");
      saveLlmConnection({
        provider: "volcengine",
        model: "configured-later",
        baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
      });
      expect(state.calls.at(-1).llm.apiKey).toBe("legacy-volc-key");
    } finally {
      state.config = original;
      state.calls.length = 0;
    }
  });
  it("rejects unsafe URL/protocol/fields before writing anything", () => {
    for (const baseUrl of [
      "file:///tmp/key",
      "https://user:key@relay.example",
      "https://relay.example/v1/chat/completions",
      "http://relay.example/v1",
    ])
      expect(() => normalizeLlmConnection({ ...draft, baseUrl })).toThrow();
    expect(
      normalizeLlmConnection({ ...draft, baseUrl: "http://localhost:1234/v1" })
        .baseUrl,
    ).toBe("http://localhost:1234/v1");
    expect(() => normalizeLlmConnection({ ...draft, other: true })).toThrow();
  });
  it("normalizes an Ollama OpenAI-compatible /v1 URL to its native API base", () => {
    expect(
      normalizeLlmConnection({
        ...draft,
        provider: "ollama",
        model: "deepseek-r1:7b",
        baseUrl: "http://localhost:11434/v1/",
        apiKey: "",
      }).baseUrl,
    ).toBe("http://localhost:11434");
  });
  it("bounds stdin and rejects malformed JSON without echoing it", async () => {
    await expect(
      readLlmConnectionInput(Readable.from([JSON.stringify(draft)])),
    ).resolves.toEqual(draft);
    await expect(
      readLlmConnectionInput(Readable.from(["s".repeat(33000)])),
    ).rejects.toThrow("too large");
    await expect(
      readLlmConnectionInput(Readable.from(["secret"])),
    ).rejects.toThrow("valid JSON");
    const utf8 = Buffer.from(JSON.stringify({ ...draft, model: "中文模型" }));
    await expect(
      readLlmConnectionInput(
        Readable.from([...utf8].map((byte) => Buffer.from([byte]))),
      ),
    ).resolves.toMatchObject({ model: "中文模型" });
  });
  it.each([
    [
      "openai",
      "/chat/completions",
      "Authorization",
      { choices: [{ message: { content: "Hi" } }] },
    ],
    [
      "anthropic",
      "/messages",
      "x-api-key",
      { content: [{ type: "text", text: "Hi" }] },
    ],
    [
      "gemini",
      "/models/custom:generateContent",
      "x-goog-api-key",
      { candidates: [{ content: { parts: [{ text: "Hi" }] } }] },
    ],
    ["ollama", "/api/generate", null, { response: "Hi" }],
  ])(
    "tests %s using its native wire protocol",
    async (provider, suffix, header, payload) => {
      const fetchImpl = vi.fn(async () => ({
        ok: true,
        json: async () => payload,
      }));
      await expect(
        probeLlmConnection(
          {
            provider,
            model: "custom",
            baseUrl:
              provider === "ollama"
                ? "http://localhost:11434/v1/"
                : "https://relay.example/v1/",
            apiKey: "secret",
          },
          { fetchImpl },
        ),
      ).resolves.toBe("Hi");
      const [url, options] = fetchImpl.mock.calls[0];
      expect(url).toBe(
        provider === "ollama"
          ? "http://localhost:11434" + suffix
          : "https://relay.example/v1" + suffix,
      );
      expect(url).not.toContain("secret");
      expect(options.redirect).toBe("error");
      if (header) expect(options.headers[header]).toContain("secret");
      else expect(options.headers).not.toHaveProperty("Authorization");
    },
  );
  it("does not call an empty JSON response a successful model connection", async () => {
    await expect(
      probeLlmConnection(draft, {
        fetchImpl: async () => ({ ok: true, json: async () => ({}) }),
      }),
    ).rejects.toThrow("no model text");
  });
});
