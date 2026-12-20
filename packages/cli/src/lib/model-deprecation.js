/**
 * Deprecated-model warning — Claude-Code 2.1.183 parity:
 * "a warning when the requested model is deprecated or automatically updated
 *  to a newer model".
 *
 * The "automatically updated to a newer model" half is already covered by the
 * fallback-model machinery (a model-not-found error switches to the next model
 * in the chain and surfaces an onFallback notice — see fallback-model.js +
 * agent.js / agent-repl.js). This module covers the PROACTIVE half: warn once,
 * up front, when the user's *configured / requested* model id is on a small,
 * high-confidence list of provider-retired model snapshots — before the run
 * fails with an opaque "model not found".
 *
 * The Anthropic entries below are kept in sync with the authoritative model
 * deprecation table (platform.claude.com/docs/en/about-claude/model-deprecations,
 * Claude 4 reviewed 2026-12-20). `state` distinguishes "retired" from
 * "deprecated" (still works, not recommended, has a retirement date).
 *
 * Design constraints (this project hates model-id churn noise):
 *  - Only ids the provider has officially retired or deprecated. A false warning
 *    on a live model is worse than a missing one.
 *  - CRITICAL: the Claude 4 family has BOTH active and retired members that
 *    differ only by date suffix (claude-opus-4-8 active vs claude-opus-4-20250514
 *    retired), so those entries use EXACT dated ids and must never be turned into
 *    bare prefixes. Older families (1 / 2 / 3 / 3.5 / 3.7) are fully retired, so a
 *    family prefix is safe there.
 *  - Pure + fail-open: a lookup never throws and is trivially unit-testable.
 *  - The notice goes to stderr (keeps stdout clean for JSON/headless output),
 *    fires at most once per model per process, and is silenced with
 *    CC_MODEL_NOTICE=0.
 */

import chalk from "chalk";
import { isOfficialModelBaseUrl } from "./model-capabilities.js";

// Claude Code 2.1.353 lists separate dates for the two partner APIs.
// https://github.com/anthropics/claude-code/releases/tag/v2.1.353
const OPUS_41 = "claude-opus-4-1-20250805";
const bedrockIds = new Set([
  "anthropic.claude-opus-4-1-20250805-v1:0",
  "us.anthropic.claude-opus-4-1-20250805-v1:0",
]);
const vertexId = "claude-opus-4-1@20250805";

function anthropicRoute(provider, baseUrl) {
  if (provider === "anthropic" && isOfficialModelBaseUrl(provider, baseUrl))
    return "Claude API";
  if (!baseUrl && provider === "bedrock") return "Amazon Bedrock";
  if (!baseUrl && provider === "vertex") return "Vertex AI";
  if (typeof baseUrl !== "string") return null;
  try {
    const url = new URL(baseUrl);
    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return null;
    if (/^bedrock-runtime\.[a-z0-9-]+\.amazonaws\.com$/u.test(url.hostname))
      return "Amazon Bedrock";
    if (/^(?:[a-z0-9-]+-)?aiplatform\.googleapis\.com$/u.test(url.hostname))
      return "Vertex AI";
  } catch {
    // An unknown destination cannot inherit an official retirement date.
  }
  return null;
}

/**
 * Retired / deprecated model snapshots, most-specific first. `id` is matched
 * case-insensitively as an exact id OR a prefix (so `claude-2` covers
 * `claude-2.0` / `claude-2.1`, and `claude-3-5-sonnet` covers both 3.5 Sonnet
 * snapshots). Prefixes are only used for fully-retired families — never for the
 * Claude 4 family, whose active and retired members share a prefix.
 *
 * @type {Array<{id: string, state: "retired"|"deprecated", reason: string, replacement: string}>}
 */
export const DEPRECATED_MODELS = [
  // Claude 4 snapshots require exact dated IDs.
  {
    id: "claude-opus-4-5-20251101",
    state: "deprecated",
    deprecatedAt: "2026-11-23",
    retiredAt: "2027-01-22",
    reason: "Claude Opus 4.5",
    replacement: "claude-opus-5-5",
  },
  {
    id: "claude-sonnet-4-5-20250929",
    state: "retired",
    deprecatedAt: "2026-09-30",
    retiredAt: "2026-11-30",
    reason: "Claude Sonnet 4.5",
    replacement: "claude-sonnet-5-5",
  },
  {
    id: OPUS_41,
    state: "retired",
    deprecatedAt: "2026-06-05",
    retiredAt: "2026-08-05",
    reason: "Claude Opus 4.1",
    replacement: "claude-opus-4-8",
  },
  {
    id: "claude-opus-4-20250514",
    deprecatedAt: "2026-04-14",
    retiredAt: "2026-06-15",
    state: "retired",
    reason: "Anthropic retired the original Claude Opus 4 snapshot",
    replacement: "claude-opus-4-8",
  },
  {
    id: "claude-sonnet-4-20250514",
    deprecatedAt: "2026-04-14",
    retiredAt: "2026-06-15",
    state: "retired",
    reason: "Anthropic retired the original Claude Sonnet 4 snapshot",
    replacement: "claude-sonnet-4-6",
  },
  // ── Anthropic — fully-retired older families (family prefix is safe) ───────
  {
    id: "claude-3-7-sonnet",
    state: "retired",
    reason: "Anthropic retired Claude Sonnet 3.7",
    replacement: "claude-sonnet-4-6",
  },
  {
    id: "claude-3-5-sonnet",
    state: "retired",
    reason: "Anthropic retired the Claude 3.5 Sonnet snapshots",
    replacement: "claude-sonnet-4-6",
  },
  {
    id: "claude-3-5-haiku",
    state: "retired",
    reason: "Anthropic retired Claude Haiku 3.5",
    replacement: "claude-haiku-4-5",
  },
  {
    id: "claude-3-opus-20240229",
    state: "retired",
    reason: "Anthropic retired Claude 3 Opus",
    replacement: "claude-opus-4-8",
  },
  {
    id: "claude-3-sonnet-20240229",
    state: "retired",
    reason: "Anthropic retired Claude 3 Sonnet",
    replacement: "claude-sonnet-4-6",
  },
  {
    id: "claude-3-haiku-20240307",
    state: "retired",
    reason: "Anthropic retired Claude 3 Haiku",
    replacement: "claude-haiku-4-5",
  },
  {
    id: "claude-2",
    state: "retired",
    reason: "Anthropic retired the Claude 2 family",
    replacement: "claude-sonnet-4-6 or claude-opus-4-8",
  },
  {
    id: "claude-instant",
    state: "retired",
    reason: "Anthropic retired Claude Instant",
    replacement: "claude-haiku-4-5",
  },
  {
    id: "claude-1",
    state: "retired",
    reason: "Anthropic retired the Claude 1 family",
    replacement: "claude-sonnet-4-6 or claude-opus-4-8",
  },
  // ── OpenAI (retired snapshots) ────────────────────────────────────────────
  {
    id: "gpt-4-vision-preview",
    state: "retired",
    reason: "OpenAI retired the gpt-4 vision preview",
    replacement: "gpt-5 (natively multimodal)",
  },
  {
    id: "gpt-4-1106-vision-preview",
    state: "retired",
    reason: "OpenAI retired the gpt-4 vision preview",
    replacement: "gpt-5 (natively multimodal)",
  },
  {
    id: "gpt-4-32k",
    state: "retired",
    reason: "OpenAI retired the gpt-4-32k snapshots",
    replacement: "gpt-5 or gpt-4o",
  },
  {
    id: "gpt-4-0314",
    state: "retired",
    reason: "OpenAI retired this gpt-4 snapshot",
    replacement: "gpt-5 or gpt-4o",
  },
  {
    id: "gpt-4-0613",
    state: "retired",
    reason: "OpenAI retired this gpt-4 snapshot",
    replacement: "gpt-5 or gpt-4o",
  },
  {
    id: "gpt-3.5-turbo-0301",
    state: "retired",
    reason: "OpenAI retired this gpt-3.5-turbo snapshot",
    replacement: "gpt-4o-mini or gpt-5-mini",
  },
  {
    id: "gpt-3.5-turbo-0613",
    state: "retired",
    reason: "OpenAI retired this gpt-3.5-turbo snapshot",
    replacement: "gpt-4o-mini or gpt-5-mini",
  },
  {
    id: "text-davinci-002",
    state: "retired",
    reason: "OpenAI retired the text-davinci completion models",
    replacement: "gpt-4o-mini or gpt-5-mini",
  },
  {
    id: "text-davinci-003",
    state: "retired",
    reason: "OpenAI retired the text-davinci completion models",
    replacement: "gpt-4o-mini or gpt-5-mini",
  },
];

/**
 * Look up a model id against the retired list.
 *
 * @param {string} modelId
 * @returns {{id: string, state: string, reason: string, replacement: string}|null}
 *          the matched entry (with `id` = the configured model), or null.
 */
export function checkModelDeprecation(
  modelId,
  { provider, baseUrl, now = Date.now() } = {},
) {
  if (!modelId || typeof modelId !== "string") return null;
  const norm = modelId.trim().toLowerCase();
  if (!norm) return null;
  for (const entry of DEPRECATED_MODELS) {
    const pat = entry.id.toLowerCase();
    if (entry.retiredAt) {
      const bedrock = entry.id === OPUS_41 && bedrockIds.has(modelId);
      const vertex = entry.id === OPUS_41 && modelId === vertexId;
      if (entry.id !== modelId && !bedrock && !vertex) continue;
      const service = anthropicRoute(provider ?? "anthropic", baseUrl);
      const partner =
        entry.id === OPUS_41 &&
        ((service === "Amazon Bedrock" && !vertex) ||
          (service === "Vertex AI" && !bedrock));
      if (!partner && (service !== "Claude API" || bedrock || vertex)) {
        return {
          id: modelId,
          state: "unverified",
          reason: "Check availability with the configured endpoint",
        };
      }
      const retiredAt = partner
        ? service === "Amazon Bedrock"
          ? "2027-01-08"
          : "2026-09-14"
        : entry.retiredAt;
      const instant = new Date(now).getTime();
      const noticeFrom = partner
        ? service === "Amazon Bedrock"
          ? "2026-12-18"
          : retiredAt
        : entry.deprecatedAt;
      if (!Number.isFinite(instant) || instant < Date.parse(noticeFrom))
        return null;
      const retired = instant >= Date.parse(retiredAt);
      return {
        id: modelId,
        service,
        state: retired ? "retired" : "deprecated",
        retiredAt,
        reason: `${service} ${retired ? "retired this snapshot on" : "will retire this snapshot on"} ${retiredAt}`,
        replacement: partner
          ? "a supported model on this platform"
          : entry.replacement,
      };
    }
    if (norm === pat || norm.startsWith(pat)) {
      return { ...entry, id: modelId };
    }
  }
  return null;
}

/**
 * Human-readable one-line warning for a matched deprecation.
 *
 * @param {{id: string, state?: string, reason: string, replacement: string}} info
 * @returns {string}
 */
export function formatModelDeprecationWarning(info) {
  if (info.state === "unverified")
    return `Warning: model "${info.id}" has a provider-specific retirement date. ${info.reason}. (CC_MODEL_NOTICE=0 to hide)`;
  const verb = info.state === "retired" ? "has been retired" : "is deprecated";
  return (
    `Warning: model "${info.id}" ${verb} — ${info.reason}. ` +
    `Switch to ${info.replacement}. (CC_MODEL_NOTICE=0 to hide)`
  );
}

/** Models already warned about in this process — one notice per id. */
export const _warned = new Set();

/**
 * Entry-point hook: warn once on stderr if `model` is a retired snapshot.
 * Cheap, fail-open, never throws.
 *
 * @param {object} opts
 * @param {string}  opts.model            the resolved model id
 * @param {object} [opts.env]             defaults to process.env
 * @param {(line:string)=>void} [opts.print]  defaults to a yellow stderr writer
 * @param {Set}    [opts.seen]            dedup set (defaults to module `_warned`)
 * @returns {{ warned: boolean, info: object|null }}
 */
export function maybeWarnDeprecatedModel(opts = {}) {
  const env = opts.env || process.env;
  const seen = opts.seen || _warned;
  const print =
    opts.print || ((line) => process.stderr.write(chalk.yellow(line) + "\n"));
  const out = { warned: false, info: null };
  try {
    if (env.CC_MODEL_NOTICE === "0") return out;
    const info = checkModelDeprecation(opts.model, opts);
    if (!info) return out;
    const key = [
      String(opts.model).toLowerCase(),
      info.service,
      info.state,
    ].join("|");
    if (seen.has(key)) {
      out.info = info;
      return out;
    }
    seen.add(key);
    print(formatModelDeprecationWarning(info));
    out.warned = true;
    out.info = info;
  } catch {
    /* fail-open: a deprecation notice must never affect the run */
  }
  return out;
}
