import { readMcpToolCatalog } from "../lib/mcp-tool-catalog-authority.js";

// Only the host that constructed the bundle can restart discovery. Neither
// catalog projections nor serialized sessions carry these callbacks.
const pending = new WeakMap();
const MAX_RETRIES = 3;

// Policy and credential providers may not support AbortSignal. Bound the
// caller's wait too. The owner checks its signal again before connecting.
async function waitForAttempt(running, signal) {
  if (signal.aborted) return;
  let finish;
  const cancelled = new Promise((resolve) => {
    finish = resolve;
    signal.addEventListener("abort", finish, { once: true });
  });
  try {
    await Promise.race([running, cancelled]);
  } finally {
    signal.removeEventListener("abort", finish);
  }
}

function liveAttempt(client, name) {
  // A subagent lease can keep the transport alive after host shutdown.
  if (client._sharedTransport?.shutdown) return null;
  const snapshot = client.lifecycleSnapshot?.(name);
  return snapshot && ["ready", "failed"].includes(snapshot.phase)
    ? snapshot.attemptId
    : null;
}

export function deferMcpStartup(bundle, name, failure, callbacks) {
  if (!failure) return;
  const client = bundle.mcpClient;
  const entry = client.servers.get(name);
  if (failure.method === "tools/list" ? !entry?.toolsError : entry) return;
  let attempt;
  try {
    attempt = liveAttempt(client, name);
  } catch {
    return;
  }
  if (!attempt) return;
  let queue = pending.get(bundle);
  if (!queue) pending.set(bundle, (queue = new Map()));
  queue.set(name, {
    ...callbacks,
    attempt,
    entry,
    retries: 0,
    after: failure.retryAt,
  });
}

// One discovery request sequence per eligible server per user turn. No
// tool arguments or application RPCs enter this code path.
export async function retryMcpStartup(
  bundle,
  { signal, timeoutMs = 3000 } = {},
) {
  const queue = pending.get(bundle);
  if (
    !queue?.size ||
    signal?.aborted ||
    timeoutMs <= 0 ||
    process.env.CC_MCP_STARTUP_RETRY === "0"
  )
    return;
  const client = bundle.mcpClient;
  const deadline = AbortSignal.timeout(Math.min(3000, Math.ceil(timeoutMs)));
  const stop = signal ? AbortSignal.any([signal, deadline]) : deadline;
  for (const [name, item] of [...queue]) {
    if (stop.aborted) break;
    if (item.after > Date.now() || item.entry?._listRefresh?.toolsRunning)
      continue;
    if (item.running) {
      await waitForAttempt(item.running, stop);
      continue;
    }
    const current = () =>
      !stop.aborted &&
      client.servers.get(name) === item.entry &&
      item.attempt === liveAttempt(client, name);
    const run = async () => {
      let failure;
      try {
        if (!current()) return;
        if (
          item.entry &&
          (!item.entry.toolsError || !item.entry._toolDiscoveryFailure)
        )
          return;
        const allowed = await item.allowed();
        if (!current()) return;
        if (!allowed) {
          item.warn("source or policy changed; restart the session");
          return;
        }
        if (item.entry) {
          await client.refreshTools(name, { signal: stop });
          if (!current()) return;
          failure = item.entry._toolDiscoveryFailure;
          readMcpToolCatalog(bundle.mcpToolCatalog);
        } else {
          failure = await item.initialize(stop, current);
          if (stop.aborted) return;
          if (failure) {
            item.attempt = liveAttempt(client, name);
            item.entry = client.servers.get(name);
          }
        }
        if (failure && item.attempt && ++item.retries < MAX_RETRIES) {
          item.after = Math.max(
            failure.retryAt,
            Date.now() + 1000 * 2 ** (item.retries - 1),
          );
          return;
        }
        if (failure) item.warn("discovery retry limit reached");
      } catch {
        if (!stop.aborted) item.warn("discovery could not be revalidated");
      } finally {
        if (
          !failure ||
          stop.aborted ||
          !item.attempt ||
          item.retries >= MAX_RETRIES
        )
          queue.delete(name);
        item.running = null;
      }
    };
    item.running = Promise.resolve().then(run);
    await waitForAttempt(item.running, stop);
  }
}
