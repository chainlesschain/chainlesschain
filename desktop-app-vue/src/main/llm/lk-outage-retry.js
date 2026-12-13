const timers = require("node:timers/promises");

const CONNECT_FAILURES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
]);

function isLkEndpoint(baseURL) {
  return /^https:\/\/api\.(?:vv666|lk666)\.ai(?:\/v1|\/v1beta)?$/.test(
    String(baseURL ?? "")
      .trim()
      .replace(/\/+$/, ""),
  );
}

function retryDelay(error, intervalMs) {
  if (!error.response) {
    return CONNECT_FAILURES.has(error.code) ? intervalMs : null;
  }
  if (![503, 529].includes(error.response.status)) {
    return null;
  }

  const headers = error.response.headers;
  const value = headers?.get?.("retry-after") ?? headers?.["retry-after"];
  if (typeof value !== "string") {
    return intervalMs;
  }
  const trimmed = value.trim();
  const delay = /^\d+$/.test(trimmed)
    ? Number(trimmed) * 1000
    : /^[A-Za-z]{3}, /.test(trimmed)
      ? Date.parse(trimmed) - Date.now()
      : NaN;
  if (Number.isNaN(delay)) {
    return intervalMs;
  }
  return delay <= 2_147_483_647 ? Math.max(intervalMs, delay) : null;
}

async function postDesktopChat(client, path, body, operation, options) {
  const { maxRetries = client.lkMaxRetries ?? Infinity, ...config } = options;
  if (!isLkEndpoint(client.baseURL)) {
    return client.client.post(path, body, config);
  }

  const intervalMs =
    String(process.env.CC_LK_RETRY_SECONDS ?? "").trim() === "20"
      ? 20_000
      : 60_000;
  const signal = config.signal;
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await client.client.post(path, body, {
        ...config,
        maxRedirects: 0,
      });
    } catch (error) {
      signal?.throwIfAborted();
      const delay = attempt < maxRetries ? retryDelay(error, intervalMs) : null;
      error.response?.data?.destroy?.();
      if (delay === null) {
        throw error;
      }
      client.providerLog.retry(operation, attempt + 1);
      await timers.setTimeout(delay, undefined, { signal });
    }
  }
}

module.exports = { isLkEndpoint, postDesktopChat };
