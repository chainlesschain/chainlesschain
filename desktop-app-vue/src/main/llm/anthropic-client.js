/**
 * Anthropic Claude API client.
 * Supports chat and streaming via the Messages API.
 */

const { createProviderLogger } = require("./provider-log-privacy");
const { postDesktopChat } = require("./lk-outage-retry");
const axios = require("axios");
const EventEmitter = require("events");

/**
 * Claude models that reject sampling params (temperature / top_p / top_k) with a
 * 400 per the Anthropic Messages API: Opus 4.7 and 4.8, plus Fable 5 / Mythos 5.
 * Sonnet 4.6, Opus 4.6, Haiku 4.5, and Claude 3.x still accept them. Exported
 * for tests.
 */
function modelRejectsSamplingParams(model) {
  return /(opus-4-7|opus-4-8|fable-5|mythos-5)/.test(
    String(model || "").toLowerCase(),
  );
}

function toAnthropicVisionBlock(block) {
  if (block?.type !== "image_url") {
    return block;
  }
  const match =
    /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/]*={0,2})$/u.exec(
      block.image_url?.url || "",
    );
  if (!match || match[2].length % 4 !== 0) {
    throw new TypeError(
      "Anthropic vision input requires a supported base64 data URL",
    );
  }
  const decoded = Buffer.from(match[2], "base64");
  if (!decoded.length || decoded.toString("base64") !== match[2]) {
    throw new TypeError("Anthropic vision input contains invalid base64");
  }
  return {
    type: "image",
    source: {
      type: "base64",
      media_type: match[1],
      data: match[2],
    },
  };
}

function toAnthropicWirePayload(payload) {
  return {
    ...payload,
    messages: payload.messages.map((message) => ({
      ...message,
      ...(Array.isArray(message.content)
        ? { content: message.content.map(toAnthropicVisionBlock) }
        : {}),
    })),
  };
}

class AnthropicClient extends EventEmitter {
  constructor(config = {}) {
    super();

    this.apiKey = config.apiKey;
    this.baseURL = config.baseURL || "https://api.anthropic.com";
    this.model = config.model || "claude-opus-4-8";
    this.timeout = config.timeout || 300000; // 5分钟
    // 4096 (matches the cc CLI default) instead of 2000 — current Claude models
    // support far more output and a 2000 cap truncates non-trivial responses
    // (code, long explanations). Cost only rises when a reply genuinely needs
    // the room. Callers can still override via config.maxTokens / options.max_tokens.
    this.maxTokens = config.maxTokens || 4096;
    this.anthropicVersion = config.anthropicVersion || "2023-06-01";
    this.providerLog = createProviderLogger("anthropic");

    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: this.timeout,
      headers: {
        "Content-Type": "application/json",
        ...(this.apiKey && { "x-api-key": this.apiKey }),
        "anthropic-version": this.anthropicVersion,
      },
    });
  }

  normalizeMessages(messages = [], options = {}) {
    let systemPrompt = "";
    let sawSystemMessage = false;
    const normalized = [];

    for (const message of messages) {
      if (!message || !message.role) {
        continue;
      }

      const content = Array.isArray(message.content)
        ? message.content
        : typeof message.content === "string"
          ? message.content
          : JSON.stringify(message.content ?? "");

      if (message.role === "system") {
        sawSystemMessage = true;
        systemPrompt = systemPrompt ? `${systemPrompt}\n${content}` : content;
      } else if (message.role === "user" || message.role === "assistant") {
        normalized.push({ role: message.role, content });
      }
    }

    if (!sawSystemMessage && options.systemPrompt) {
      systemPrompt = options.systemPrompt;
    }

    return {
      system: systemPrompt || undefined,
      messages: normalized,
    };
  }

  buildPayload(messages, options = {}, stream = false) {
    const { system, messages: normalized } = this.normalizeMessages(
      messages,
      options,
    );
    const maxTokens = options.max_tokens || options.maxTokens || this.maxTokens;

    const payload = {
      model: options.model || this.model,
      max_tokens: maxTokens,
      messages: normalized,
      stream,
    };

    if (system) {
      payload.system = system;
    }
    // Sampling params vs current Claude models (the desktop config defaults
    // temperature, top_p AND top_k, so this matters):
    //  - Opus 4.7/4.8 + Fable/Mythos 5 reject temperature/top_p/top_k entirely
    //    (400) — omit all.
    //  - Every other Claude 4.x (Sonnet 4.6, Opus 4.6, Haiku 4.5) accepts at
    //    most ONE of temperature / top_p (sending both 400s) — prefer
    //    temperature, drop top_p; top_k passes through.
    //  - Claude 3.x / non-Claude — pass through as before.
    const effModel = String(payload.model || "").toLowerCase();
    if (modelRejectsSamplingParams(effModel)) {
      // omit all sampling params
    } else if (/claude-(opus|sonnet|haiku)-4/.test(effModel)) {
      if (options.temperature !== undefined) {
        payload.temperature = options.temperature;
      } else if (options.top_p !== undefined) {
        payload.top_p = options.top_p;
      }
      if (options.top_k !== undefined) {
        payload.top_k = options.top_k;
      }
    } else {
      if (options.temperature !== undefined) {
        payload.temperature = options.temperature;
      }
      if (options.top_p !== undefined) {
        payload.top_p = options.top_p;
      }
      if (options.top_k !== undefined) {
        payload.top_k = options.top_k;
      }
    }
    if (
      Array.isArray(options.stop_sequences) &&
      options.stop_sequences.length > 0
    ) {
      payload.stop_sequences = options.stop_sequences;
    }

    return payload;
  }

  async checkStatus() {
    if (!this.apiKey) {
      return {
        available: false,
        error: "Anthropic API key is not configured",
        models: [],
      };
    }

    try {
      const response = await this.client.get("/v1/models");
      const models = response.data?.data || [];

      return {
        available: true,
        models: models.map((m) => ({
          name: m.id || m.name || m.model,
        })),
      };
    } catch {
      return {
        ...this.providerLog.unavailable("status"),
        models: [],
      };
    }
  }

  async chat(messages, options = {}) {
    try {
      const payload = this.buildPayload(messages, options, false);
      const {
        prepareDesktopModelRequest,
      } = require("../evolution/desktop-model-ingress");
      const governed = await prepareDesktopModelRequest(
        this,
        payload,
        "anthropic",
      );
      const response = await postDesktopChat(
        this,
        "/v1/messages",
        toAnthropicWirePayload(governed?.body ?? payload),
        "chat",
        {
          maxRetries: options.maxRetries,
          ...(options.signal && { signal: options.signal }),
        },
      );
      const blocks = response.data?.content || [];
      const text = blocks
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");

      const usage = response.data?.usage || {};
      if (governed) {
        if (
          !Array.isArray(response.data?.content) ||
          typeof response.data?.stop_reason !== "string" ||
          response.data?.error
        ) {
          const error = new Error("Anthropic response is not complete");
          error.code = "CC_AGENT_EVOLUTION_INGRESS_FAILED";
          throw error;
        }
      }

      const result = {
        message: { role: "assistant", content: text },
        text,
        model: response.data?.model || payload.model,
        usage,
        tokens: (usage.input_tokens || 0) + (usage.output_tokens || 0),
      };
      if (governed) {
        await governed.complete(blocks, result);
      }
      return result;
    } catch (error) {
      if (error.code === "CC_AGENT_EVOLUTION_INGRESS_FAILED") {
        throw error;
      }
      throw this.providerLog.failure("chat");
    }
  }

  async chatStream(messages, onChunk, options = {}) {
    let governed = null;
    try {
      const payload = this.buildPayload(messages, options, true);
      const {
        prepareDesktopModelRequest,
      } = require("../evolution/desktop-model-ingress");
      governed = await prepareDesktopModelRequest(this, payload, "anthropic");
      const response = await postDesktopChat(
        this,
        "/v1/messages",
        toAnthropicWirePayload(governed?.body ?? payload),
        "chat-stream",
        {
          maxRetries: options.maxRetries,
          responseType: "stream",
          ...(options.signal && { signal: options.signal }),
        },
      );

      const fullMessage = { role: "assistant", content: "" };
      let buffer = "";
      let settled = false;
      let sawTerminal = false;
      let ending = false;
      let lastFinishReason = "stop";
      const decoder = new (require("node:string_decoder").StringDecoder)(
        "utf8",
      );

      const maybeResolve = (finishReason = "stop", resolve) => {
        if (governed && !ending) {
          lastFinishReason = finishReason;
          return;
        }
        if (settled) {
          return;
        }
        settled = true;
        resolve({
          message: fullMessage,
          text: fullMessage.content,
          model: payload.model,
          finish_reason: finishReason,
        });
      };

      const handleEvent = (event, data, resolve) => {
        if (!data) {
          return;
        }
        if (governed && sawTerminal) {
          throw new Error("Anthropic sent data after message_stop");
        }
        if (data === "[DONE]") {
          sawTerminal = true;
          maybeResolve("stop", resolve);
          return;
        }

        let parsed;
        try {
          parsed = JSON.parse(data);
        } catch (e) {
          if (governed) {
            throw e;
          }
          return;
        }

        if (governed && (event === "error" || parsed.error)) {
          throw new Error("Anthropic stream returned an error");
        }
        if (event === "content_block_start") {
          const text = parsed.content_block?.text;
          if (text) {
            fullMessage.content += text;
            if (typeof onChunk === "function") {
              onChunk(text, fullMessage.content);
            }
          }
        } else if (event === "content_block_delta") {
          const text = parsed.delta?.text;
          if (text) {
            fullMessage.content += text;
            if (typeof onChunk === "function") {
              onChunk(text, fullMessage.content);
            }
          }
        } else if (event === "message_stop") {
          sawTerminal = true;
          maybeResolve(lastFinishReason, resolve);
        } else if (event === "message_delta" && parsed.delta?.stop_reason) {
          maybeResolve(parsed.delta.stop_reason, resolve);
        }
      };

      const result = await new Promise((resolve, reject) => {
        const processBuffer = () => {
          buffer = buffer.replace(/\r\n/g, "\n");
          let boundary = buffer.indexOf("\n\n");
          while (boundary !== -1) {
            const rawEvent = buffer.slice(0, boundary).trim();
            buffer = buffer.slice(boundary + 2);
            boundary = buffer.indexOf("\n\n");

            if (!rawEvent) {
              continue;
            }

            const lines = rawEvent.split("\n");
            let event = "";
            const dataLines = [];

            for (const line of lines) {
              if (line.startsWith("event:")) {
                event = line.slice("event:".length).trim();
              } else if (line.startsWith("data:")) {
                dataLines.push(line.slice("data:".length).trim());
              }
            }

            if (dataLines.length === 0) {
              continue;
            }
            const data = dataLines.join("\n");
            handleEvent(event, data, resolve);
          }
        };

        response.data.on("data", (chunk) => {
          try {
            buffer += decoder.write(chunk);
            processBuffer();
          } catch (error) {
            reject(error);
          }
        });

        response.data.on("error", (error) => {
          if (settled) {
            return;
          }
          settled = true;
          reject(error);
        });

        response.data.on("end", () => {
          try {
            buffer += decoder.end();
            if (buffer.trim()) {
              buffer += "\n\n";
              processBuffer();
            }
            if (governed && !sawTerminal) {
              throw new Error("Anthropic stream ended without message_stop");
            }
            ending = true;
            maybeResolve(lastFinishReason, resolve);
          } catch (error) {
            reject(error);
          }
        });
        if (governed) {
          response.data.on("close", () => {
            if (!response.data.readableEnded) {
              reject(new Error("Anthropic stream closed before completion"));
            }
          });
        }
      });
      if (governed) {
        await governed.complete(result.message);
      }
      return result;
    } catch (error) {
      if (error.code === "CC_AGENT_EVOLUTION_INGRESS_FAILED") {
        throw error;
      }
      if (governed) {
        const interrupted = new Error(
          "Governed Desktop Anthropic stream did not complete",
        );
        interrupted.code = "CC_AGENT_EVOLUTION_INGRESS_FAILED";
        throw interrupted;
      }
      throw this.providerLog.failure("chat-stream");
    }
  }

  async embeddings() {
    throw new Error("Anthropic does not support embeddings.");
  }
}

module.exports = {
  AnthropicClient,
  modelRejectsSamplingParams,
  toAnthropicWirePayload,
};
