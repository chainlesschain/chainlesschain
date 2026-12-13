import {
  hasFormalBudgetProviderScope,
  providerFetch,
} from "./formal-budget-provider-scope.js";
/**
 * Chat Core — transport-independent streaming chat logic
 *
 * Extracted from chat-repl.js so that both the terminal REPL and the
 * WebSocket chat handler can consume the same streaming API.
 *
 * Key exports:
 *  - chatStream — async generator yielding response-token / response-complete events
 *  - streamOllama / streamOpenAI — low-level streaming helpers
 */

import {
  BUILT_IN_PROVIDERS,
  resolveProviderDefinition,
} from "./llm-providers.js";
import { normalizeOllamaBaseUrl } from "./ollama-base-url.js";
import { resolveLkBackupConnection } from "./llm-channel-presets.js";
import {
  providerEnvironmentKey,
  assertCustomProviderConnection,
  geminiGenerateContentUrl,
  geminiRequestBody,
  geminiUsage,
  normalizeProviderBaseUrl,
} from "./provider-protocol.js";
import { appendTokenUsage } from "../harness/jsonl-session-store.js";
import {
  CHAT_COMPLETIONS_STREAM_FAILED,
  cancelProviderStreamReader,
  chatCompletionsFrameError,
  chatCompletionsFrameHasResponseEvidence,
  createChatCompletionsStreamError,
  createModelResponseTimeout,
  isLkUnsettledResponseFailure,
  isRetryableStreamError,
  resolveLkOutageRetryDelay,
  resolveLkOutageRetryInterval,
  resolveLkOutageRetryLimit,
  STREAM_RETRY_BASE_MS,
  resolveStreamRetryMax,
  captureStreamRetryMetadata,
  attachStreamRetryMetadata,
  resolveStreamRetryDelay,
  waitForStreamRetry,
} from "./stream-retry.js";
import {
  markProviderConnectFailure,
  providerRequestWasNotSent,
} from "./transport-error-details.js";
import { throwIfAborted } from "./abort-utils.js";
import { isFormalBudgetError } from "./formal-budget-errors.js";

// A streaming chat call must not hang forever if the API accepts the connection
// but then goes silent (TCP up, no bytes). Abort the request if no data arrives
// for STREAM_STALL_MS — reset on every chunk, so it's a stall detector, not a
// total-time cap (long but healthy responses are unaffected). The default is
// generous (and env-overridable) so a slow local model's first token isn't cut
// off; raise CC_CHAT_STALL_MS if you run very large local models.
export const STREAM_STALL_MS = Number(process.env.CC_CHAT_STALL_MS) || 180000;
// Before the hard abort above, surface a "waiting for API response" hint once
// per silent gap (cc agent parity — agent-core STREAM_STALL_MS). Purely
// informational; never aborts. Env-overridable; disabled if it would exceed the
// abort threshold.
export const STREAM_STALL_HINT_MS =
  Number(process.env.CC_CHAT_STALL_HINT_MS) || 20000;

function chatTimeout(message, lkRetryEnabled) {
  return lkRetryEnabled
    ? createModelResponseTimeout(message)
    : new Error(message);
}

function makeStallGuard(
  stallMs = STREAM_STALL_MS,
  { onHint, hintMs = STREAM_STALL_HINT_MS } = {},
) {
  const controller = new AbortController();
  let timer = null;
  let hintTimer = null;
  const hintArmed =
    typeof onHint === "function" && hintMs > 0 && hintMs < stallMs;
  const bump = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), stallMs);
    if (timer && typeof timer.unref === "function") timer.unref();
    if (hintArmed) {
      if (hintTimer) clearTimeout(hintTimer);
      hintTimer = setTimeout(() => {
        try {
          // 2nd arg = the hard abort deadline (stallMs) so the hint can tell
          // the user when the silent request will time out. Note the chat path
          // surfaces a stall error rather than auto-retrying (see the dispatch
          // loop in chatStream), so callers should word it "will time out",
          // not "will retry".
          onHint(hintMs, stallMs);
        } catch {
          /* hint is best-effort — never affect the stream */
        }
      }, hintMs);
      if (hintTimer && typeof hintTimer.unref === "function") hintTimer.unref();
    }
  };
  const stop = () => {
    if (timer) clearTimeout(timer);
    if (hintTimer) clearTimeout(hintTimer);
    timer = null;
    hintTimer = null;
  };
  return {
    signal: controller.signal,
    bump,
    stop,
    stalled: () => controller.signal.aborted,
  };
}

// OpenAI-compatible cached-prompt-token count (mirrors agent-core's
// _openaiCachedTokens). OpenAI/volcengine report it as
// usage.prompt_tokens_details.cached_tokens; DeepSeek as
// usage.prompt_cache_hit_tokens. prompt_tokens INCLUDES the cached count, so
// callers subtract it to recover uncached input (avoids over-pricing in
// `cc cost` for cc chat sessions).
function _cachedPromptTokens(usage) {
  if (!usage || typeof usage !== "object") return 0;
  const detailed = Number(usage.prompt_tokens_details?.cached_tokens);
  if (Number.isFinite(detailed) && detailed > 0) return detailed;
  const deepseek = Number(usage.prompt_cache_hit_tokens);
  if (Number.isFinite(deepseek) && deepseek > 0) return deepseek;
  return 0;
}

async function _deliverToken(onToken, token, guard, options = {}) {
  if (typeof onToken !== "function") return;
  // Terminal backpressure is not provider silence. Suspend the network stall
  // timer while the UI sink drains, then re-arm it before reading more bytes.
  guard.stop();
  try {
    await onToken(token);
  } catch (error) {
    if (
      options.requireCompletion ||
      error?.isOutputBackpressureFailure === true
    )
      throw error;
    // Generic UI callbacks retain their historical best-effort semantics.
  } finally {
    guard.bump();
  }
}

/**
 * Stream a response from Ollama.
 * If `onUsage` is provided, it's called with `{inputTokens, outputTokens}`
 * derived from Ollama's terminal `prompt_eval_count` / `eval_count` fields.
 */
export async function streamOllama(
  messages,
  model,
  baseUrl,
  onToken,
  onUsage,
  onStall,
  options = {},
) {
  const guard = makeStallGuard(STREAM_STALL_MS, { onHint: onStall });
  guard.bump();
  let response;
  try {
    response = await providerFetch(
      `${normalizeOllamaBaseUrl(baseUrl)}/api/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages,
          stream: true,
        }),
        signal: options.signal
          ? AbortSignal.any([guard.signal, options.signal])
          : guard.signal,
      },
    );
  } catch (e) {
    guard.stop();
    throw guard.stalled() && !isFormalBudgetError(e)
      ? new Error(
          `Ollama request stalled (no response in ${STREAM_STALL_MS / 1000}s)`,
        )
      : e;
  }

  if (!response.ok) {
    guard.stop();
    throw attachStreamRetryMetadata(
      new Error(`Ollama error: ${response.status} ${response.statusText}`),
      captureStreamRetryMetadata(response),
    );
  }

  const retryMetadata = captureStreamRetryMetadata(response);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullResponse = "";
  let completed = false;
  // Buffer incomplete lines across reads: an NDJSON line can be split across two
  // stream chunks (TCP doesn't align to '\n'), so parsing each chunk in
  // isolation would drop the split line entirely (both halves fail JSON.parse).
  // Keep the trailing partial for the next read — same pattern as streamAnthropic.
  let buf = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      guard.bump();

      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";

      for (const line of lines) {
        if (!line) continue;
        try {
          const json = JSON.parse(line);
          if (options.requireCompletion && json.error)
            throw new Error("Ollama stream returned an error");
          if (json.done === true) completed = true;
          if (json.message?.content) {
            fullResponse += json.message.content;
            await _deliverToken(onToken, json.message.content, guard, options);
          }
          if (json.done && onUsage) {
            const inputTokens = Number(json.prompt_eval_count) || 0;
            const outputTokens = Number(json.eval_count) || 0;
            if (inputTokens || outputTokens) {
              onUsage({ inputTokens, outputTokens });
            }
          }
        } catch (error) {
          if (
            options.requireCompletion ||
            error?.isOutputBackpressureFailure === true
          )
            throw error;
          // Partial JSON, skip
        }
      }
    }
  } catch (e) {
    throw attachStreamRetryMetadata(
      guard.stalled() && !isFormalBudgetError(e)
        ? new Error(
            `Ollama stream stalled (no data in ${STREAM_STALL_MS / 1000}s)`,
          )
        : e,
      retryMetadata,
    );
  } finally {
    guard.stop();
  }

  options.signal?.throwIfAborted();
  if (options.requireCompletion && !completed)
    throw new Error("Model stream ended before its completion marker");
  return fullResponse;
}

/**
 * Stream a response from OpenAI-compatible API
 */
export async function streamOpenAI(
  messages,
  model,
  baseUrl,
  apiKey,
  onToken,
  onUsage,
  onStall,
  options = {},
) {
  const guard = makeStallGuard(STREAM_STALL_MS, { onHint: onStall });
  guard.bump();
  let response;
  try {
    response = await providerFetch(
      `${normalizeProviderBaseUrl(baseUrl)}/chat/completions`,
      {
        method: "POST",
        ...(options.requirePreDispatch || options.lkOutageIntervalMs
          ? { redirect: "error" }
          : {}),
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model,
          messages,
          stream: true,
          // Opt-in token usage in the terminal chunk (OpenAI-compatible).
          // Servers that don't understand it simply ignore it.
          stream_options: { include_usage: true },
        }),
        signal: options.signal
          ? AbortSignal.any([guard.signal, options.signal])
          : guard.signal,
      },
    );
  } catch (e) {
    guard.stop();
    throw guard.stalled() && !isFormalBudgetError(e)
      ? chatTimeout(
          `API request stalled (no response in ${STREAM_STALL_MS / 1000}s)`,
          options.lkOutageIntervalMs,
        )
      : options.requirePreDispatch || options.lkOutageIntervalMs
        ? markProviderConnectFailure(e)
        : e;
  }

  if (!response.ok) {
    guard.stop();
    if (options.lkOutageIntervalMs) cancelProviderStreamReader(response.body);
    throw attachStreamRetryMetadata(
      new Error(`API error: ${response.status} ${response.statusText}`),
      captureStreamRetryMetadata(response),
    );
  }

  const retryMetadata = captureStreamRetryMetadata(response);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullResponse = "";
  let completed = false;
  let replayBoundaryReached = false;
  // Buffer incomplete lines across reads: an SSE `data:` line can be split
  // across two stream chunks, so parsing each chunk in isolation would drop the
  // split line (both halves fail JSON.parse) — losing content and usage. Keep
  // the trailing partial for the next read — same pattern as streamAnthropic.
  let buf = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (!done) guard.bump();
      buf += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      if (!done) buf = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data:")) {
          const data = line.slice(5).trim();
          if (data === "[DONE]") {
            completed = true;
            continue;
          }
          try {
            const json = JSON.parse(data);
            replayBoundaryReached ||=
              chatCompletionsFrameHasResponseEvidence(json);
            const providerError = chatCompletionsFrameError(json);
            if (providerError)
              throw createChatCompletionsStreamError(
                providerError,
                Boolean(fullResponse),
                !completed && !replayBoundaryReached,
              );
            const content = json.choices?.[0]?.delta?.content;
            if (content) {
              fullResponse += content;
              await _deliverToken(onToken, content, guard, options);
            }
            if (json.usage && onUsage) {
              // Split cached prompt tokens out of prompt_tokens so cc cost
              // prices the cached prefix correctly (matches agent-core).
              const cacheReadTokens = _cachedPromptTokens(json.usage);
              const prompt = Number(json.usage.prompt_tokens) || 0;
              const inputTokens = Math.max(0, prompt - cacheReadTokens);
              const outputTokens = Number(json.usage.completion_tokens) || 0;
              if (inputTokens || outputTokens || cacheReadTokens) {
                onUsage({ inputTokens, outputTokens, cacheReadTokens });
              }
            }
          } catch (error) {
            if (
              options.requireCompletion ||
              error?.code === CHAT_COMPLETIONS_STREAM_FAILED ||
              error?.isOutputBackpressureFailure === true
            )
              throw error;
            // Partial data
          }
        }
      }
      if (done) break;
    }
  } catch (e) {
    if (e?.code === CHAT_COMPLETIONS_STREAM_FAILED)
      cancelProviderStreamReader(reader);
    throw attachStreamRetryMetadata(
      guard.stalled() &&
        !isFormalBudgetError(e) &&
        e?.code !== CHAT_COMPLETIONS_STREAM_FAILED
        ? chatTimeout(
            `API stream stalled (no data in ${STREAM_STALL_MS / 1000}s)`,
            options.lkOutageIntervalMs && !completed && !replayBoundaryReached,
          )
        : e,
      retryMetadata,
    );
  } finally {
    guard.stop();
  }

  options.signal?.throwIfAborted();
  if (options.requireCompletion && !completed)
    throw new Error("Model stream ended before its completion marker");
  return fullResponse;
}

/**
 * Stream a response from Anthropic's /v1/messages API.
 * SSE chunks carry `message_start` (usage.input_tokens) and `message_delta`
 * (usage.output_tokens). Content comes from `content_block_delta` events.
 */
export async function streamAnthropic(
  messages,
  model,
  baseUrl,
  apiKey,
  onToken,
  onUsage,
  onStall,
  options = {},
) {
  // Split out a leading system prompt (Anthropic requires it as top-level
  // `system`, not an OpenAI-style role=system message).
  let system;
  const convo = [];
  for (const m of messages) {
    if (m.role === "system" && system === undefined) {
      system = m.content;
    } else {
      convo.push(m);
    }
  }

  const guard = makeStallGuard(STREAM_STALL_MS, { onHint: onStall });
  guard.bump();
  let response;
  try {
    response = await providerFetch(
      `${normalizeProviderBaseUrl(baseUrl)}/messages`,
      {
        method: "POST",
        ...(options.lkOutageIntervalMs ? { redirect: "error" } : {}),
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          stream: true,
          ...(system ? { system } : {}),
          messages: convo,
        }),
        signal: options.signal
          ? AbortSignal.any([guard.signal, options.signal])
          : guard.signal,
      },
    );
  } catch (e) {
    guard.stop();
    throw guard.stalled() && !isFormalBudgetError(e)
      ? chatTimeout(
          `Anthropic request stalled (no response in ${STREAM_STALL_MS / 1000}s)`,
          options.lkOutageIntervalMs,
        )
      : options.lkOutageIntervalMs
        ? markProviderConnectFailure(e)
        : e;
  }

  if (!response.ok) {
    guard.stop();
    if (options.lkOutageIntervalMs) cancelProviderStreamReader(response.body);
    throw attachStreamRetryMetadata(
      new Error(`Anthropic error: ${response.status} ${response.statusText}`),
      captureStreamRetryMetadata(response),
    );
  }

  const retryMetadata = captureStreamRetryMetadata(response);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullResponse = "";
  let completed = false;
  let buf = "";
  let inputTokens = 0;
  let outputTokens = 0;
  let cacheReadTokens = 0;
  let cacheCreationTokens = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      guard.bump();
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";
      for (const raw of lines) {
        const line = raw.trim();
        if (!line || !line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        try {
          const obj = JSON.parse(payload);
          if (options.requireCompletion && (obj.error || obj.type === "error"))
            throw new Error("Anthropic stream returned an error");
          if (obj.type === "message_stop") completed = true;
          if (obj.type === "content_block_delta") {
            const delta = obj.delta?.text;
            if (delta) {
              fullResponse += delta;
              await _deliverToken(onToken, delta, guard, options);
            }
          } else if (obj.type === "message_start") {
            const u = obj.message?.usage || {};
            inputTokens = Number(u.input_tokens) || inputTokens;
            outputTokens = Number(u.output_tokens) || outputTokens;
            cacheReadTokens =
              Number(u.cache_read_input_tokens) || cacheReadTokens;
            cacheCreationTokens =
              Number(u.cache_creation_input_tokens) || cacheCreationTokens;
          } else if (obj.type === "message_delta") {
            outputTokens = Number(obj.usage?.output_tokens) || outputTokens;
          }
        } catch (error) {
          if (
            options.requireCompletion ||
            error?.isOutputBackpressureFailure === true
          )
            throw error;
          /* skip malformed */
        }
      }
    }
  } catch (e) {
    throw attachStreamRetryMetadata(
      guard.stalled() && !isFormalBudgetError(e)
        ? chatTimeout(
            `Anthropic stream stalled (no data in ${STREAM_STALL_MS / 1000}s)`,
            options.lkOutageIntervalMs && !completed,
          )
        : e,
      retryMetadata,
    );
  } finally {
    guard.stop();
  }

  if (
    onUsage &&
    (inputTokens || outputTokens || cacheReadTokens || cacheCreationTokens)
  ) {
    onUsage({
      inputTokens,
      outputTokens,
      cacheReadTokens,
      cacheCreationTokens,
    });
  }

  options.signal?.throwIfAborted();
  if (options.requireCompletion && !completed)
    throw new Error("Model stream ended before its completion marker");
  return fullResponse;
}

/** Stream Google's native Gemini generateContent SSE API. */
export async function streamGemini(
  messages,
  model,
  baseUrl,
  apiKey,
  onToken,
  onUsage,
  onStall,
  options = {},
) {
  const guard = makeStallGuard(STREAM_STALL_MS, { onHint: onStall });
  guard.bump();
  let response;
  try {
    response = await providerFetch(
      geminiGenerateContentUrl(baseUrl, model, { stream: true }),
      {
        method: "POST",
        ...(options.lkOutageIntervalMs ? { redirect: "error" } : {}),
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(geminiRequestBody(messages)),
        signal: options.signal
          ? AbortSignal.any([guard.signal, options.signal])
          : guard.signal,
      },
    );
  } catch (error) {
    guard.stop();
    throw guard.stalled() && !isFormalBudgetError(error)
      ? chatTimeout(
          `Gemini request stalled (no response in ${STREAM_STALL_MS / 1000}s)`,
          options.lkOutageIntervalMs,
        )
      : options.lkOutageIntervalMs
        ? markProviderConnectFailure(error)
        : error;
  }

  if (!response.ok || !response.body) {
    guard.stop();
    if (options.lkOutageIntervalMs) cancelProviderStreamReader(response.body);
    throw attachStreamRetryMetadata(
      new Error(`Gemini error: ${response.status} ${response.statusText}`),
      captureStreamRetryMetadata(response),
    );
  }

  const retryMetadata = captureStreamRetryMetadata(response);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullResponse = "";
  let completed = false;
  let latestUsage = null;

  const consumeLine = async (raw) => {
    const line = raw.trim();
    if (!line.startsWith("data:")) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    const data = JSON.parse(payload);
    if (data.error) {
      throw new Error(
        typeof data.error.message === "string"
          ? data.error.message
          : "Gemini stream returned an error",
      );
    }
    const candidate = data.candidates?.[0];
    if (candidate?.finishReason || data.promptFeedback?.blockReason)
      completed = true;
    const usage = geminiUsage(data);
    if (usage) latestUsage = usage;
    for (const part of candidate?.content?.parts || []) {
      if (part?.thought === true || typeof part?.text !== "string") continue;
      fullResponse += part.text;
      await _deliverToken(onToken, part.text, guard, options);
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      guard.bump();
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        try {
          await consumeLine(line);
        } catch (error) {
          if (
            options.requireCompletion ||
            error?.isOutputBackpressureFailure === true
          )
            throw error;
          // Non-governed streaming keeps its historical best-effort parsing.
        }
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) await consumeLine(buffer);
  } catch (error) {
    throw attachStreamRetryMetadata(
      guard.stalled() && !isFormalBudgetError(error)
        ? chatTimeout(
            `Gemini stream stalled (no data in ${STREAM_STALL_MS / 1000}s)`,
            options.lkOutageIntervalMs && !completed && !latestUsage,
          )
        : error,
      retryMetadata,
    );
  } finally {
    guard.stop();
  }

  if (latestUsage && onUsage) onUsage(latestUsage);
  options.signal?.throwIfAborted();
  if (options.requireCompletion && !completed)
    throw new Error("Model stream ended before its completion marker");
  return fullResponse;
}

/**
 * Async generator that streams a chat response.
 *
 * Yields events:
 *   { type: "response-token", token }
 *   { type: "response-complete", content }
 *
 * @param {Array} messages
 * @param {object} options - provider, model, baseUrl, apiKey
 */
export async function* chatStream(messages, options) {
  assertCustomProviderConnection(options.provider, options);
  const { provider, model, baseUrl, apiKey, sessionId } = options;
  const lkOutageIntervalMs =
    provider === "ollama" || hasFormalBudgetProviderScope()
      ? null
      : resolveLkOutageRetryInterval(baseUrl);
  const lkBackup = lkOutageIntervalMs
    ? resolveLkBackupConnection(baseUrl)
    : null;
  const requestOptions = { ...options, lkOutageIntervalMs };

  // Token queue + waiter promise. onToken (called synchronously by each
  // streamX impl per delta) pushes onto the queue and wakes the generator
  // loop, which yields immediately. Pre-v5.0.3.46 this was a buffering
  // tokens[] array drained only after `await streamX(...)` resolved — so
  // the "stream" surfaced no progress until the LLM call finished, which
  // showed up as the chat.intent placeholder card spinning at "意图: 未识别"
  // for the full LLM duration.
  const queue = [];
  let waiter = null;
  let done = false;
  let capturedUsage = null;

  const wake = () => {
    if (!waiter) return;
    const w = waiter;
    waiter = null;
    w();
  };
  // Count of tokens the provider has actually emitted this turn. A connection
  // drop is only safe to retry while this is 0 — once any token has been
  // streamed, re-issuing would duplicate visible output.
  let tokensEmitted = 0;
  const onToken = (token) => {
    tokensEmitted++;
    queue.push(token);
    wake();
  };
  const onUsage = (u) => {
    capturedUsage = u;
  };

  // Validate creds + assemble URL synchronously so missing-key errors
  // surface immediately to the consumer instead of being deferred until
  // the first queue drain tick.
  let providerCall;
  if (provider === "ollama") {
    providerCall = () =>
      streamOllama(
        messages,
        model,
        baseUrl,
        onToken,
        onUsage,
        options.onStall,
        options,
      );
  } else if (provider === "anthropic") {
    const providerDef = BUILT_IN_PROVIDERS.anthropic;
    const url = normalizeProviderBaseUrl(
      baseUrl || providerDef?.baseUrl || "https://api.anthropic.com/v1",
    );
    const key = apiKey || providerEnvironmentKey(providerDef, url);
    if (!key) {
      throw new Error(
        `API key required for anthropic (set ${providerDef?.apiKeyEnv || "ANTHROPIC_API_KEY"})`,
      );
    }
    providerCall = (backup) =>
      streamAnthropic(
        messages,
        model,
        backup?.baseUrl || url,
        backup?.apiKey || key,
        onToken,
        onUsage,
        options.onStall,
        requestOptions,
      );
  } else if (provider === "gemini") {
    const providerDef = BUILT_IN_PROVIDERS.gemini;
    const url = normalizeProviderBaseUrl(
      baseUrl ||
        providerDef?.baseUrl ||
        "https://generativelanguage.googleapis.com/v1beta",
    );
    const key = apiKey || providerEnvironmentKey(providerDef, url);
    if (!key) {
      throw new Error(
        `API key required for gemini (set ${providerDef?.apiKeyEnv || "GEMINI_API_KEY"})`,
      );
    }
    providerCall = (backup) =>
      streamGemini(
        messages,
        model,
        backup?.baseUrl || url,
        backup?.apiKey || key,
        onToken,
        onUsage,
        options.onStall,
        requestOptions,
      );
  } else {
    const providerDef = resolveProviderDefinition(provider);
    const url = normalizeProviderBaseUrl(
      baseUrl || providerDef?.baseUrl || "https://api.openai.com/v1",
    );
    const key = apiKey || providerEnvironmentKey(providerDef, url);
    if (!key && provider !== "custom") {
      throw new Error(
        `API key required for ${provider} (set ${providerDef?.apiKeyEnv || "API key"})`,
      );
    }
    providerCall = (backup) =>
      streamOpenAI(
        messages,
        model,
        backup?.baseUrl || url,
        backup?.apiKey || key,
        onToken,
        onUsage,
        options.onStall,
        { ...requestOptions, requirePreDispatch: provider === "custom" },
      );
  }

  // Run the provider stream concurrently with the queue-drain loop. finally
  // flips `done` and wakes the waiter so a stream that ends without emitting
  // any token still terminates the generator cleanly.
  const streamPromise = (async () => {
    try {
      // Budget honors CC_MAX_RETRIES / CLAUDE_CODE_MAX_RETRIES (capped 15),
      // same as the agent path.
      const maxRetries = lkOutageIntervalMs
        ? resolveLkOutageRetryLimit()
        : resolveStreamRetryMax();
      let attempt = 0;
      let unsettledResponseRetried = false;
      for (;;) {
        throwIfAborted(options.signal);
        try {
          return await providerCall(attempt % 2 === 1 ? lkBackup : null);
        } catch (err) {
          // Reissuing a request after any visible token duplicates output.
          // LK extends recovery to explicit service-unavailable responses.
          if (attempt >= maxRetries || tokensEmitted > 0) throw err;
          let delayMs;
          if (lkOutageIntervalMs) {
            delayMs = resolveLkOutageRetryDelay(
              err,
              lkOutageIntervalMs,
              options.signal,
              undefined,
              unsettledResponseRetried,
            );
          } else if (
            (provider !== "custom" || providerRequestWasNotSent(err)) &&
            isRetryableStreamError(err, options.signal)
          ) {
            delayMs = resolveStreamRetryDelay(err, attempt + 1, {
              baseDelayMs: STREAM_RETRY_BASE_MS,
            });
          }
          if (delayMs == null) throw err;
          unsettledResponseRetried ||= isLkUnsettledResponseFailure(err);
          attempt++;
          if (typeof options.onStreamRetry === "function") {
            try {
              options.onStreamRetry(attempt, err);
            } catch {
              /* retry notice is best-effort */
            }
          }
          await waitForStreamRetry(delayMs, options.signal);
        }
      }
    } finally {
      done = true;
      wake();
    }
  })();
  // Swallow-only handler so an early rejection isn't logged as unhandled
  // before the consumer reaches `await streamPromise` below. The eventual
  // await still rethrows.
  streamPromise.catch(() => {});

  while (true) {
    if (queue.length > 0) {
      yield { type: "response-token", token: queue.shift() };
      continue;
    }
    if (done) break;
    await new Promise((resolve) => {
      waiter = resolve;
    });
  }

  // Rethrows if providerCall rejected.
  const fullResponse = await streamPromise;

  // Phase J — auto-record token usage to JSONL session store so
  // `cc session usage` and the `usage.*` WS routes see real data.
  if (sessionId && capturedUsage) {
    try {
      appendTokenUsage(sessionId, {
        provider,
        model,
        usage: {
          input_tokens: capturedUsage.inputTokens,
          output_tokens: capturedUsage.outputTokens,
          cache_read_input_tokens: capturedUsage.cacheReadTokens || 0,
          cache_creation_input_tokens: capturedUsage.cacheCreationTokens || 0,
        },
      });
    } catch {
      // Best-effort — never break the stream because accounting failed.
    }
  }

  yield { type: "response-complete", content: fullResponse };
}

/**
 * Non-streaming version: chatStream but collects tokens and returns full response.
 * Yields events incrementally via the onEvent callback.
 *
 * @param {Array} messages
 * @param {object} options - provider, model, baseUrl, apiKey
 * @param {function} [onEvent] - called with each event { type, token?, content? }
 * @returns {Promise<string>} full response
 */
export async function chatWithStreaming(messages, options, onEvent) {
  let fullContent = "";
  for await (const event of chatStream(messages, options)) {
    if (onEvent) onEvent(event);
    if (event.type === "response-complete") {
      fullContent = event.content;
    }
  }
  return fullContent;
}

// =====================================================================
// chat-core V2 governance overlay (iter17)
// =====================================================================
export const CHATGOV_PROFILE_MATURITY_V2 = Object.freeze({
  PENDING: "pending",
  ACTIVE: "active",
  STALE: "stale",
  ARCHIVED: "archived",
});
export const CHATGOV_MESSAGE_LIFECYCLE_V2 = Object.freeze({
  QUEUED: "queued",
  SENDING: "sending",
  SENT: "sent",
  FAILED: "failed",
  CANCELLED: "cancelled",
});
const _chatgovPTrans = new Map([
  [
    CHATGOV_PROFILE_MATURITY_V2.PENDING,
    new Set([
      CHATGOV_PROFILE_MATURITY_V2.ACTIVE,
      CHATGOV_PROFILE_MATURITY_V2.ARCHIVED,
    ]),
  ],
  [
    CHATGOV_PROFILE_MATURITY_V2.ACTIVE,
    new Set([
      CHATGOV_PROFILE_MATURITY_V2.STALE,
      CHATGOV_PROFILE_MATURITY_V2.ARCHIVED,
    ]),
  ],
  [
    CHATGOV_PROFILE_MATURITY_V2.STALE,
    new Set([
      CHATGOV_PROFILE_MATURITY_V2.ACTIVE,
      CHATGOV_PROFILE_MATURITY_V2.ARCHIVED,
    ]),
  ],
  [CHATGOV_PROFILE_MATURITY_V2.ARCHIVED, new Set()],
]);
const _chatgovPTerminal = new Set([CHATGOV_PROFILE_MATURITY_V2.ARCHIVED]);
const _chatgovJTrans = new Map([
  [
    CHATGOV_MESSAGE_LIFECYCLE_V2.QUEUED,
    new Set([
      CHATGOV_MESSAGE_LIFECYCLE_V2.SENDING,
      CHATGOV_MESSAGE_LIFECYCLE_V2.CANCELLED,
    ]),
  ],
  [
    CHATGOV_MESSAGE_LIFECYCLE_V2.SENDING,
    new Set([
      CHATGOV_MESSAGE_LIFECYCLE_V2.SENT,
      CHATGOV_MESSAGE_LIFECYCLE_V2.FAILED,
      CHATGOV_MESSAGE_LIFECYCLE_V2.CANCELLED,
    ]),
  ],
  [CHATGOV_MESSAGE_LIFECYCLE_V2.SENT, new Set()],
  [CHATGOV_MESSAGE_LIFECYCLE_V2.FAILED, new Set()],
  [CHATGOV_MESSAGE_LIFECYCLE_V2.CANCELLED, new Set()],
]);
const _chatgovPsV2 = new Map();
const _chatgovJsV2 = new Map();
let _chatgovMaxActive = 8,
  _chatgovMaxPending = 30,
  _chatgovIdleMs = 30 * 24 * 60 * 60 * 1000,
  _chatgovStuckMs = 60 * 1000;
function _chatgovPos(n, label) {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v) || v <= 0)
    throw new Error(`${label} must be positive integer`);
  return v;
}
function _chatgovCheckP(from, to) {
  const a = _chatgovPTrans.get(from);
  if (!a || !a.has(to))
    throw new Error(`invalid chatgov profile transition ${from} → ${to}`);
}
function _chatgovCheckJ(from, to) {
  const a = _chatgovJTrans.get(from);
  if (!a || !a.has(to))
    throw new Error(`invalid chatgov message transition ${from} → ${to}`);
}
function _chatgovCountActive(owner) {
  let c = 0;
  for (const p of _chatgovPsV2.values())
    if (p.owner === owner && p.status === CHATGOV_PROFILE_MATURITY_V2.ACTIVE)
      c++;
  return c;
}
function _chatgovCountPending(profileId) {
  let c = 0;
  for (const j of _chatgovJsV2.values())
    if (
      j.profileId === profileId &&
      (j.status === CHATGOV_MESSAGE_LIFECYCLE_V2.QUEUED ||
        j.status === CHATGOV_MESSAGE_LIFECYCLE_V2.SENDING)
    )
      c++;
  return c;
}
export function setMaxActiveChatgovProfilesPerOwnerV2(n) {
  _chatgovMaxActive = _chatgovPos(n, "maxActiveChatgovProfilesPerOwner");
}
export function getMaxActiveChatgovProfilesPerOwnerV2() {
  return _chatgovMaxActive;
}
export function setMaxPendingChatgovMessagesPerProfileV2(n) {
  _chatgovMaxPending = _chatgovPos(n, "maxPendingChatgovMessagesPerProfile");
}
export function getMaxPendingChatgovMessagesPerProfileV2() {
  return _chatgovMaxPending;
}
export function setChatgovProfileIdleMsV2(n) {
  _chatgovIdleMs = _chatgovPos(n, "chatgovProfileIdleMs");
}
export function getChatgovProfileIdleMsV2() {
  return _chatgovIdleMs;
}
export function setChatgovMessageStuckMsV2(n) {
  _chatgovStuckMs = _chatgovPos(n, "chatgovMessageStuckMs");
}
export function getChatgovMessageStuckMsV2() {
  return _chatgovStuckMs;
}
export function _resetStateChatCoreV2() {
  _chatgovPsV2.clear();
  _chatgovJsV2.clear();
  _chatgovMaxActive = 8;
  _chatgovMaxPending = 30;
  _chatgovIdleMs = 30 * 24 * 60 * 60 * 1000;
  _chatgovStuckMs = 60 * 1000;
}
export function registerChatgovProfileV2({ id, owner, mode, metadata } = {}) {
  if (!id || !owner) throw new Error("id and owner required");
  if (_chatgovPsV2.has(id))
    throw new Error(`chatgov profile ${id} already exists`);
  const now = Date.now();
  const p = {
    id,
    owner,
    mode: mode || "interactive",
    status: CHATGOV_PROFILE_MATURITY_V2.PENDING,
    createdAt: now,
    updatedAt: now,
    lastTouchedAt: now,
    activatedAt: null,
    archivedAt: null,
    metadata: { ...(metadata || {}) },
  };
  _chatgovPsV2.set(id, p);
  return { ...p, metadata: { ...p.metadata } };
}
export function activateChatgovProfileV2(id) {
  const p = _chatgovPsV2.get(id);
  if (!p) throw new Error(`chatgov profile ${id} not found`);
  const isInitial = p.status === CHATGOV_PROFILE_MATURITY_V2.PENDING;
  _chatgovCheckP(p.status, CHATGOV_PROFILE_MATURITY_V2.ACTIVE);
  if (isInitial && _chatgovCountActive(p.owner) >= _chatgovMaxActive)
    throw new Error(`max active chatgov profiles for owner ${p.owner} reached`);
  const now = Date.now();
  p.status = CHATGOV_PROFILE_MATURITY_V2.ACTIVE;
  p.updatedAt = now;
  p.lastTouchedAt = now;
  if (!p.activatedAt) p.activatedAt = now;
  return { ...p, metadata: { ...p.metadata } };
}
export function staleChatgovProfileV2(id) {
  const p = _chatgovPsV2.get(id);
  if (!p) throw new Error(`chatgov profile ${id} not found`);
  _chatgovCheckP(p.status, CHATGOV_PROFILE_MATURITY_V2.STALE);
  p.status = CHATGOV_PROFILE_MATURITY_V2.STALE;
  p.updatedAt = Date.now();
  return { ...p, metadata: { ...p.metadata } };
}
export function archiveChatgovProfileV2(id) {
  const p = _chatgovPsV2.get(id);
  if (!p) throw new Error(`chatgov profile ${id} not found`);
  _chatgovCheckP(p.status, CHATGOV_PROFILE_MATURITY_V2.ARCHIVED);
  const now = Date.now();
  p.status = CHATGOV_PROFILE_MATURITY_V2.ARCHIVED;
  p.updatedAt = now;
  if (!p.archivedAt) p.archivedAt = now;
  return { ...p, metadata: { ...p.metadata } };
}
export function touchChatgovProfileV2(id) {
  const p = _chatgovPsV2.get(id);
  if (!p) throw new Error(`chatgov profile ${id} not found`);
  if (_chatgovPTerminal.has(p.status))
    throw new Error(`cannot touch terminal chatgov profile ${id}`);
  const now = Date.now();
  p.lastTouchedAt = now;
  p.updatedAt = now;
  return { ...p, metadata: { ...p.metadata } };
}
export function getChatgovProfileV2(id) {
  const p = _chatgovPsV2.get(id);
  if (!p) return null;
  return { ...p, metadata: { ...p.metadata } };
}
export function listChatgovProfilesV2() {
  return [..._chatgovPsV2.values()].map((p) => ({
    ...p,
    metadata: { ...p.metadata },
  }));
}
export function createChatgovMessageV2({ id, profileId, role, metadata } = {}) {
  if (!id || !profileId) throw new Error("id and profileId required");
  if (_chatgovJsV2.has(id))
    throw new Error(`chatgov message ${id} already exists`);
  if (!_chatgovPsV2.has(profileId))
    throw new Error(`chatgov profile ${profileId} not found`);
  if (_chatgovCountPending(profileId) >= _chatgovMaxPending)
    throw new Error(
      `max pending chatgov messages for profile ${profileId} reached`,
    );
  const now = Date.now();
  const j = {
    id,
    profileId,
    role: role || "",
    status: CHATGOV_MESSAGE_LIFECYCLE_V2.QUEUED,
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    settledAt: null,
    metadata: { ...(metadata || {}) },
  };
  _chatgovJsV2.set(id, j);
  return { ...j, metadata: { ...j.metadata } };
}
export function sendingChatgovMessageV2(id) {
  const j = _chatgovJsV2.get(id);
  if (!j) throw new Error(`chatgov message ${id} not found`);
  _chatgovCheckJ(j.status, CHATGOV_MESSAGE_LIFECYCLE_V2.SENDING);
  const now = Date.now();
  j.status = CHATGOV_MESSAGE_LIFECYCLE_V2.SENDING;
  j.updatedAt = now;
  if (!j.startedAt) j.startedAt = now;
  return { ...j, metadata: { ...j.metadata } };
}
export function completeMessageChatgovV2(id) {
  const j = _chatgovJsV2.get(id);
  if (!j) throw new Error(`chatgov message ${id} not found`);
  _chatgovCheckJ(j.status, CHATGOV_MESSAGE_LIFECYCLE_V2.SENT);
  const now = Date.now();
  j.status = CHATGOV_MESSAGE_LIFECYCLE_V2.SENT;
  j.updatedAt = now;
  if (!j.settledAt) j.settledAt = now;
  return { ...j, metadata: { ...j.metadata } };
}
export function failChatgovMessageV2(id, reason) {
  const j = _chatgovJsV2.get(id);
  if (!j) throw new Error(`chatgov message ${id} not found`);
  _chatgovCheckJ(j.status, CHATGOV_MESSAGE_LIFECYCLE_V2.FAILED);
  const now = Date.now();
  j.status = CHATGOV_MESSAGE_LIFECYCLE_V2.FAILED;
  j.updatedAt = now;
  if (!j.settledAt) j.settledAt = now;
  if (reason) j.metadata.failReason = String(reason);
  return { ...j, metadata: { ...j.metadata } };
}
export function cancelChatgovMessageV2(id, reason) {
  const j = _chatgovJsV2.get(id);
  if (!j) throw new Error(`chatgov message ${id} not found`);
  _chatgovCheckJ(j.status, CHATGOV_MESSAGE_LIFECYCLE_V2.CANCELLED);
  const now = Date.now();
  j.status = CHATGOV_MESSAGE_LIFECYCLE_V2.CANCELLED;
  j.updatedAt = now;
  if (!j.settledAt) j.settledAt = now;
  if (reason) j.metadata.cancelReason = String(reason);
  return { ...j, metadata: { ...j.metadata } };
}
export function getChatgovMessageV2(id) {
  const j = _chatgovJsV2.get(id);
  if (!j) return null;
  return { ...j, metadata: { ...j.metadata } };
}
export function listChatgovMessagesV2() {
  return [..._chatgovJsV2.values()].map((j) => ({
    ...j,
    metadata: { ...j.metadata },
  }));
}
export function autoStaleIdleChatgovProfilesV2({ now } = {}) {
  const t = now ?? Date.now();
  const flipped = [];
  for (const p of _chatgovPsV2.values())
    if (
      p.status === CHATGOV_PROFILE_MATURITY_V2.ACTIVE &&
      t - p.lastTouchedAt >= _chatgovIdleMs
    ) {
      p.status = CHATGOV_PROFILE_MATURITY_V2.STALE;
      p.updatedAt = t;
      flipped.push(p.id);
    }
  return { flipped, count: flipped.length };
}
export function autoFailStuckChatgovMessagesV2({ now } = {}) {
  const t = now ?? Date.now();
  const flipped = [];
  for (const j of _chatgovJsV2.values())
    if (
      j.status === CHATGOV_MESSAGE_LIFECYCLE_V2.SENDING &&
      j.startedAt != null &&
      t - j.startedAt >= _chatgovStuckMs
    ) {
      j.status = CHATGOV_MESSAGE_LIFECYCLE_V2.FAILED;
      j.updatedAt = t;
      if (!j.settledAt) j.settledAt = t;
      j.metadata.failReason = "auto-fail-stuck";
      flipped.push(j.id);
    }
  return { flipped, count: flipped.length };
}
export function getChatCoreGovStatsV2() {
  const profilesByStatus = {};
  for (const v of Object.values(CHATGOV_PROFILE_MATURITY_V2))
    profilesByStatus[v] = 0;
  for (const p of _chatgovPsV2.values()) profilesByStatus[p.status]++;
  const messagesByStatus = {};
  for (const v of Object.values(CHATGOV_MESSAGE_LIFECYCLE_V2))
    messagesByStatus[v] = 0;
  for (const j of _chatgovJsV2.values()) messagesByStatus[j.status]++;
  return {
    totalChatgovProfilesV2: _chatgovPsV2.size,
    totalChatgovMessagesV2: _chatgovJsV2.size,
    maxActiveChatgovProfilesPerOwner: _chatgovMaxActive,
    maxPendingChatgovMessagesPerProfile: _chatgovMaxPending,
    chatgovProfileIdleMs: _chatgovIdleMs,
    chatgovMessageStuckMs: _chatgovStuckMs,
    profilesByStatus,
    messagesByStatus,
  };
}

// === Iter28 V2 governance overlay: Ccoregov ===
export const CCOREGOV_PROFILE_MATURITY_V2 = Object.freeze({
  PENDING: "pending",
  ACTIVE: "active",
  IDLE: "idle",
  ARCHIVED: "archived",
});
export const CCOREGOV_MSG_LIFECYCLE_V2 = Object.freeze({
  QUEUED: "queued",
  SENDING: "sending",
  SENT: "sent",
  FAILED: "failed",
  CANCELLED: "cancelled",
});
const _ccoregovPTrans = new Map([
  [
    CCOREGOV_PROFILE_MATURITY_V2.PENDING,
    new Set([
      CCOREGOV_PROFILE_MATURITY_V2.ACTIVE,
      CCOREGOV_PROFILE_MATURITY_V2.ARCHIVED,
    ]),
  ],
  [
    CCOREGOV_PROFILE_MATURITY_V2.ACTIVE,
    new Set([
      CCOREGOV_PROFILE_MATURITY_V2.IDLE,
      CCOREGOV_PROFILE_MATURITY_V2.ARCHIVED,
    ]),
  ],
  [
    CCOREGOV_PROFILE_MATURITY_V2.IDLE,
    new Set([
      CCOREGOV_PROFILE_MATURITY_V2.ACTIVE,
      CCOREGOV_PROFILE_MATURITY_V2.ARCHIVED,
    ]),
  ],
  [CCOREGOV_PROFILE_MATURITY_V2.ARCHIVED, new Set()],
]);
const _ccoregovPTerminal = new Set([CCOREGOV_PROFILE_MATURITY_V2.ARCHIVED]);
const _ccoregovJTrans = new Map([
  [
    CCOREGOV_MSG_LIFECYCLE_V2.QUEUED,
    new Set([
      CCOREGOV_MSG_LIFECYCLE_V2.SENDING,
      CCOREGOV_MSG_LIFECYCLE_V2.CANCELLED,
    ]),
  ],
  [
    CCOREGOV_MSG_LIFECYCLE_V2.SENDING,
    new Set([
      CCOREGOV_MSG_LIFECYCLE_V2.SENT,
      CCOREGOV_MSG_LIFECYCLE_V2.FAILED,
      CCOREGOV_MSG_LIFECYCLE_V2.CANCELLED,
    ]),
  ],
  [CCOREGOV_MSG_LIFECYCLE_V2.SENT, new Set()],
  [CCOREGOV_MSG_LIFECYCLE_V2.FAILED, new Set()],
  [CCOREGOV_MSG_LIFECYCLE_V2.CANCELLED, new Set()],
]);
const _ccoregovPsV2 = new Map();
const _ccoregovJsV2 = new Map();
let _ccoregovMaxActive = 10,
  _ccoregovMaxPending = 25,
  _ccoregovIdleMs = 2592000000,
  _ccoregovStuckMs = 60 * 1000;
function _ccoregovPos(n, label) {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v) || v <= 0)
    throw new Error(`${label} must be positive integer`);
  return v;
}
function _ccoregovCheckP(from, to) {
  const a = _ccoregovPTrans.get(from);
  if (!a || !a.has(to))
    throw new Error(`invalid ccoregov profile transition ${from} → ${to}`);
}
function _ccoregovCheckJ(from, to) {
  const a = _ccoregovJTrans.get(from);
  if (!a || !a.has(to))
    throw new Error(`invalid ccoregov msg transition ${from} → ${to}`);
}
function _ccoregovCountActive(owner) {
  let c = 0;
  for (const p of _ccoregovPsV2.values())
    if (p.owner === owner && p.status === CCOREGOV_PROFILE_MATURITY_V2.ACTIVE)
      c++;
  return c;
}
function _ccoregovCountPending(profileId) {
  let c = 0;
  for (const j of _ccoregovJsV2.values())
    if (
      j.profileId === profileId &&
      (j.status === CCOREGOV_MSG_LIFECYCLE_V2.QUEUED ||
        j.status === CCOREGOV_MSG_LIFECYCLE_V2.SENDING)
    )
      c++;
  return c;
}
export function setMaxActiveCcoreProfilesPerOwnerV2(n) {
  _ccoregovMaxActive = _ccoregovPos(n, "maxActiveCcoreProfilesPerOwner");
}
export function getMaxActiveCcoreProfilesPerOwnerV2() {
  return _ccoregovMaxActive;
}
export function setMaxPendingCcoreMsgsPerProfileV2(n) {
  _ccoregovMaxPending = _ccoregovPos(n, "maxPendingCcoreMsgsPerProfile");
}
export function getMaxPendingCcoreMsgsPerProfileV2() {
  return _ccoregovMaxPending;
}
export function setCcoreProfileIdleMsV2(n) {
  _ccoregovIdleMs = _ccoregovPos(n, "ccoregovProfileIdleMs");
}
export function getCcoreProfileIdleMsV2() {
  return _ccoregovIdleMs;
}
export function setCcoreMsgStuckMsV2(n) {
  _ccoregovStuckMs = _ccoregovPos(n, "ccoregovMsgStuckMs");
}
export function getCcoreMsgStuckMsV2() {
  return _ccoregovStuckMs;
}
export function _resetStateCcoregovV2() {
  _ccoregovPsV2.clear();
  _ccoregovJsV2.clear();
  _ccoregovMaxActive = 10;
  _ccoregovMaxPending = 25;
  _ccoregovIdleMs = 2592000000;
  _ccoregovStuckMs = 60 * 1000;
}
export function registerCcoreProfileV2({ id, owner, channel, metadata } = {}) {
  if (!id || !owner) throw new Error("id and owner required");
  if (_ccoregovPsV2.has(id))
    throw new Error(`ccoregov profile ${id} already exists`);
  const now = Date.now();
  const p = {
    id,
    owner,
    channel: channel || "default",
    status: CCOREGOV_PROFILE_MATURITY_V2.PENDING,
    createdAt: now,
    updatedAt: now,
    lastTouchedAt: now,
    activatedAt: null,
    archivedAt: null,
    metadata: { ...(metadata || {}) },
  };
  _ccoregovPsV2.set(id, p);
  return { ...p, metadata: { ...p.metadata } };
}
export function activateCcoreProfileV2(id) {
  const p = _ccoregovPsV2.get(id);
  if (!p) throw new Error(`ccoregov profile ${id} not found`);
  const isInitial = p.status === CCOREGOV_PROFILE_MATURITY_V2.PENDING;
  _ccoregovCheckP(p.status, CCOREGOV_PROFILE_MATURITY_V2.ACTIVE);
  if (isInitial && _ccoregovCountActive(p.owner) >= _ccoregovMaxActive)
    throw new Error(
      `max active ccoregov profiles for owner ${p.owner} reached`,
    );
  const now = Date.now();
  p.status = CCOREGOV_PROFILE_MATURITY_V2.ACTIVE;
  p.updatedAt = now;
  p.lastTouchedAt = now;
  if (!p.activatedAt) p.activatedAt = now;
  return { ...p, metadata: { ...p.metadata } };
}
export function idleCcoreProfileV2(id) {
  const p = _ccoregovPsV2.get(id);
  if (!p) throw new Error(`ccoregov profile ${id} not found`);
  _ccoregovCheckP(p.status, CCOREGOV_PROFILE_MATURITY_V2.IDLE);
  p.status = CCOREGOV_PROFILE_MATURITY_V2.IDLE;
  p.updatedAt = Date.now();
  return { ...p, metadata: { ...p.metadata } };
}
export function archiveCcoreProfileV2(id) {
  const p = _ccoregovPsV2.get(id);
  if (!p) throw new Error(`ccoregov profile ${id} not found`);
  _ccoregovCheckP(p.status, CCOREGOV_PROFILE_MATURITY_V2.ARCHIVED);
  const now = Date.now();
  p.status = CCOREGOV_PROFILE_MATURITY_V2.ARCHIVED;
  p.updatedAt = now;
  if (!p.archivedAt) p.archivedAt = now;
  return { ...p, metadata: { ...p.metadata } };
}
export function touchCcoreProfileV2(id) {
  const p = _ccoregovPsV2.get(id);
  if (!p) throw new Error(`ccoregov profile ${id} not found`);
  if (_ccoregovPTerminal.has(p.status))
    throw new Error(`cannot touch terminal ccoregov profile ${id}`);
  const now = Date.now();
  p.lastTouchedAt = now;
  p.updatedAt = now;
  return { ...p, metadata: { ...p.metadata } };
}
export function getCcoreProfileV2(id) {
  const p = _ccoregovPsV2.get(id);
  if (!p) return null;
  return { ...p, metadata: { ...p.metadata } };
}
export function listCcoreProfilesV2() {
  return [..._ccoregovPsV2.values()].map((p) => ({
    ...p,
    metadata: { ...p.metadata },
  }));
}
export function createCcoreMsgV2({ id, profileId, messageId, metadata } = {}) {
  if (!id || !profileId) throw new Error("id and profileId required");
  if (_ccoregovJsV2.has(id))
    throw new Error(`ccoregov msg ${id} already exists`);
  if (!_ccoregovPsV2.has(profileId))
    throw new Error(`ccoregov profile ${profileId} not found`);
  if (_ccoregovCountPending(profileId) >= _ccoregovMaxPending)
    throw new Error(
      `max pending ccoregov msgs for profile ${profileId} reached`,
    );
  const now = Date.now();
  const j = {
    id,
    profileId,
    messageId: messageId || "",
    status: CCOREGOV_MSG_LIFECYCLE_V2.QUEUED,
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    settledAt: null,
    metadata: { ...(metadata || {}) },
  };
  _ccoregovJsV2.set(id, j);
  return { ...j, metadata: { ...j.metadata } };
}
export function sendingCcoreMsgV2(id) {
  const j = _ccoregovJsV2.get(id);
  if (!j) throw new Error(`ccoregov msg ${id} not found`);
  _ccoregovCheckJ(j.status, CCOREGOV_MSG_LIFECYCLE_V2.SENDING);
  const now = Date.now();
  j.status = CCOREGOV_MSG_LIFECYCLE_V2.SENDING;
  j.updatedAt = now;
  if (!j.startedAt) j.startedAt = now;
  return { ...j, metadata: { ...j.metadata } };
}
export function completeMsgCcoreV2(id) {
  const j = _ccoregovJsV2.get(id);
  if (!j) throw new Error(`ccoregov msg ${id} not found`);
  _ccoregovCheckJ(j.status, CCOREGOV_MSG_LIFECYCLE_V2.SENT);
  const now = Date.now();
  j.status = CCOREGOV_MSG_LIFECYCLE_V2.SENT;
  j.updatedAt = now;
  if (!j.settledAt) j.settledAt = now;
  return { ...j, metadata: { ...j.metadata } };
}
export function failCcoreMsgV2(id, reason) {
  const j = _ccoregovJsV2.get(id);
  if (!j) throw new Error(`ccoregov msg ${id} not found`);
  _ccoregovCheckJ(j.status, CCOREGOV_MSG_LIFECYCLE_V2.FAILED);
  const now = Date.now();
  j.status = CCOREGOV_MSG_LIFECYCLE_V2.FAILED;
  j.updatedAt = now;
  if (!j.settledAt) j.settledAt = now;
  if (reason) j.metadata.failReason = String(reason);
  return { ...j, metadata: { ...j.metadata } };
}
export function cancelCcoreMsgV2(id, reason) {
  const j = _ccoregovJsV2.get(id);
  if (!j) throw new Error(`ccoregov msg ${id} not found`);
  _ccoregovCheckJ(j.status, CCOREGOV_MSG_LIFECYCLE_V2.CANCELLED);
  const now = Date.now();
  j.status = CCOREGOV_MSG_LIFECYCLE_V2.CANCELLED;
  j.updatedAt = now;
  if (!j.settledAt) j.settledAt = now;
  if (reason) j.metadata.cancelReason = String(reason);
  return { ...j, metadata: { ...j.metadata } };
}
export function getCcoreMsgV2(id) {
  const j = _ccoregovJsV2.get(id);
  if (!j) return null;
  return { ...j, metadata: { ...j.metadata } };
}
export function listCcoreMsgsV2() {
  return [..._ccoregovJsV2.values()].map((j) => ({
    ...j,
    metadata: { ...j.metadata },
  }));
}
export function autoIdleIdleCcoreProfilesV2({ now } = {}) {
  const t = now ?? Date.now();
  const flipped = [];
  for (const p of _ccoregovPsV2.values())
    if (
      p.status === CCOREGOV_PROFILE_MATURITY_V2.ACTIVE &&
      t - p.lastTouchedAt >= _ccoregovIdleMs
    ) {
      p.status = CCOREGOV_PROFILE_MATURITY_V2.IDLE;
      p.updatedAt = t;
      flipped.push(p.id);
    }
  return { flipped, count: flipped.length };
}
export function autoFailStuckCcoreMsgsV2({ now } = {}) {
  const t = now ?? Date.now();
  const flipped = [];
  for (const j of _ccoregovJsV2.values())
    if (
      j.status === CCOREGOV_MSG_LIFECYCLE_V2.SENDING &&
      j.startedAt != null &&
      t - j.startedAt >= _ccoregovStuckMs
    ) {
      j.status = CCOREGOV_MSG_LIFECYCLE_V2.FAILED;
      j.updatedAt = t;
      if (!j.settledAt) j.settledAt = t;
      j.metadata.failReason = "auto-fail-stuck";
      flipped.push(j.id);
    }
  return { flipped, count: flipped.length };
}
export function getCcoregovStatsV2() {
  const profilesByStatus = {};
  for (const v of Object.values(CCOREGOV_PROFILE_MATURITY_V2))
    profilesByStatus[v] = 0;
  for (const p of _ccoregovPsV2.values()) profilesByStatus[p.status]++;
  const msgsByStatus = {};
  for (const v of Object.values(CCOREGOV_MSG_LIFECYCLE_V2)) msgsByStatus[v] = 0;
  for (const j of _ccoregovJsV2.values()) msgsByStatus[j.status]++;
  return {
    totalCcoreProfilesV2: _ccoregovPsV2.size,
    totalCcoreMsgsV2: _ccoregovJsV2.size,
    maxActiveCcoreProfilesPerOwner: _ccoregovMaxActive,
    maxPendingCcoreMsgsPerProfile: _ccoregovMaxPending,
    ccoregovProfileIdleMs: _ccoregovIdleMs,
    ccoregovMsgStuckMs: _ccoregovStuckMs,
    profilesByStatus,
    msgsByStatus,
  };
}
