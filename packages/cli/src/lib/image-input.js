/**
 * image-input — multimodal (vision) input for `cc agent`.
 *
 * cc's internal message format is OpenAI-shaped, so the internal multimodal
 * representation is OpenAI's: a user message whose `content` is an array of
 * `{type:"text"}` / `{type:"image_url", image_url:{url:"data:<media>;base64,..."}}`
 * parts. The OpenAI-compatible providers (openai/volcengine/deepseek/…) accept
 * that verbatim, so their branch needs no conversion. ollama and anthropic use
 * different shapes — `toOllamaMessages` and `imageUrlBlockToAnthropic` convert.
 *
 * All functions are pure (except `resolveImages`, which reads files via the
 * injectable `_deps.fs`).
 */

import fs from "fs";
import path from "path";
import os from "os";
import {
  MAX_INPUT_IMAGES,
  MAX_INPUT_IMAGE_BYTES,
  readBoundedImage,
} from "./image-file-boundary.js";

/**
 * Candidate on-disk forms for a path token typed in a prompt, so a path copied
 * from a Git-Bash / MSYS shell still resolves on Windows. Order = most-literal
 * first: the raw token, then the MSYS drive form (`/c/Users/…` → `C:/Users/…`),
 * then `~`/`~/…` home expansion. The caller attaches the first that exists.
 */
function localPathCandidates(raw) {
  const cands = [raw];
  const msys = /^\/([a-zA-Z])\/(.*)$/.exec(raw); // /c/Users/x → C:/Users/x
  if (msys) cands.push(`${msys[1].toUpperCase()}:/${msys[2]}`);
  if (raw === "~" || raw.startsWith("~/") || raw.startsWith("~\\")) {
    cands.push(path.join(os.homedir(), raw.slice(1)));
  }
  return cands;
}

/**
 * Convert a local `file://` URI to a filesystem path so a dragged/pasted image
 * (IDEs often hand back `file:///C:/Users/…/a.png`) is recognized like a bare
 * path. Strips the scheme, percent-decodes, and drops the leading slash before
 * a Windows drive (`/C:/…` → `C:/…`). Returns null for non-file URIs.
 */
function fileUriToPath(uri) {
  if (!/^file:\/\//i.test(uri)) return null;
  let p = uri.replace(/^file:\/\//i, "");
  try {
    p = decodeURIComponent(p);
  } catch {
    /* leave as-is if it isn't valid percent-encoding */
  }
  if (/^\/[a-zA-Z]:/.test(p)) p = p.slice(1); // /C:/Users/x → C:/Users/x
  return p;
}

const EXT_MEDIA = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

/** Project only bounded, already resolved image metadata to prompt hooks. */
export function imageHookMetadata(images) {
  if (!Array.isArray(images) || !images.length) return {};
  const attachments = [];
  for (const image of images.slice(0, MAX_INPUT_IMAGES)) {
    if (
      !Object.values(EXT_MEDIA).includes(image?.mediaType) ||
      typeof image.data !== "string"
    )
      continue;
    const sizeBytes = Buffer.byteLength(image.data, "base64");
    if (sizeBytes > 0 && sizeBytes <= MAX_INPUT_IMAGE_BYTES) {
      attachments.push({ mediaType: image.mediaType, sizeBytes });
    }
  }
  return attachments.length ? { attachments } : {};
}

/**
 * Read `--image <path>` values into `[{ mediaType, data(base64) }]`.
 * Throws on an unsupported extension so a typo fails loudly instead of sending
 * a broken request.
 */
export function resolveImages(paths, deps = {}) {
  const _fs = deps.fs || fs;
  if (!Array.isArray(paths) || paths.length === 0) return [];
  if (paths.length > MAX_INPUT_IMAGES)
    throw new Error(`Attach at most ${MAX_INPUT_IMAGES} images per message`);
  let remainingBytes = MAX_INPUT_IMAGE_BYTES;
  return paths.map((p, index) => {
    const ext = path.extname(String(p)).toLowerCase();
    const mediaType = EXT_MEDIA[ext];
    if (!mediaType) {
      throw new Error(
        `Unsupported image type "${ext || p}" — use png/jpg/jpeg/gif/webp.`,
      );
    }
    try {
      const data = readBoundedImage(p, mediaType, remainingBytes, _fs);
      remainingBytes -= data.length;
      return { mediaType, data: data.toString("base64") };
    } catch (error) {
      throw new Error(`Image ${index + 1}: ${error.message}`, { cause: error });
    }
  });
}

/**
 * Claude-Code-style auto-detection: find local image-file paths mentioned in a
 * prompt so the turn can attach them as vision input. A token is treated as an
 * image only when (a) its extension is one we support and (b) the file actually
 * exists on disk — so prose like "I edited a.png" attaches only when a.png is
 * really there, and a typo'd/remote path stays as plain text. Matched path
 * tokens are stripped from the returned text ("describe ./a.png" → "describe" +
 * an attachment); an all-path message leaves empty text, which the caller turns
 * into an image-only turn. URLs / data: URIs are never auto-attached (local
 * files only). Pure except for the existence check (inject `deps.existsSync`).
 *
 * @param {string} text
 * @param {object} deps  { existsSync }
 * @returns {{ images: string[], text: string }}
 */
export function detectImagePaths(text, deps = {}) {
  const existsSync = deps.existsSync || fs.existsSync;
  if (typeof text !== "string" || !text.trim()) {
    return { images: [], text: typeof text === "string" ? text : "" };
  }
  const exts = Object.keys(EXT_MEDIA)
    .map((e) => e.slice(1))
    .join("|"); // png|jpg|jpeg|gif|webp
  // Quoted ("…"/'…') paths first (may contain spaces), then bare
  // whitespace-delimited tokens ending in a supported image extension.
  const re = new RegExp(
    `"([^"]+?\\.(?:${exts}))"|'([^']+?\\.(?:${exts}))'|(\\S+?\\.(?:${exts}))(?=$|[\\s)\\]'",])`,
    "gi",
  );
  const images = [];
  const seen = new Set();
  const ranges = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    const raw = m[1] || m[2] || m[3];
    if (!raw) continue;
    // A local `file://` URI (common from drag/drop in IDEs) → a path token;
    // any other scheme (http/https/ftp/data…) is never auto-attached.
    let token = raw;
    if (/^file:\/\//i.test(raw)) {
      token = fileUriToPath(raw) || raw;
    } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || /^data:/i.test(raw)) {
      continue;
    }
    // Resolve to the first on-disk form (handles Git-Bash `/c/…` + `~`). The
    // RESOLVED path is what gets attached/read; the RAW token is stripped from
    // the text.
    let resolved = null;
    for (const cand of localPathCandidates(token)) {
      try {
        if (existsSync(cand)) {
          resolved = cand;
          break;
        }
      } catch {
        /* unreadable candidate — try the next form */
      }
    }
    if (!resolved) continue;
    if (!seen.has(resolved)) {
      seen.add(resolved);
      images.push(resolved);
    }
    ranges.push([m.index, m.index + m[0].length]);
  }
  if (!images.length) return { images: [], text };
  let out = text;
  for (let i = ranges.length - 1; i >= 0; i--) {
    out = out.slice(0, ranges[i][0]) + out.slice(ranges[i][1]);
  }
  out = out.replace(/ {2,}/g, " ").trim();
  return { images, text: out };
}

/**
 * Compose a REPL/interactive turn from raw typed text: auto-detect local image
 * paths, build the user-message content, and (on an image turn) the per-turn
 * vision-LLM override. Pure orchestration over detectImagePaths/resolveImages/
 * buildUserContent/resolveVisionLlm so the interactive wiring is unit-testable
 * (the REPL itself forces a terminal and can't be driven headlessly).
 *
 * @param {string} text     the user's typed message
 * @param {object} llm      { provider, model, baseUrl, apiKey, visionModel } current LLM
 * @param {object} deps     { existsSync, fs } injected for tests
 * @param {object} flags    explicit per-run model overrides
 * @returns {{ content, images: string[], visionLlm: object|null, text: string }}
 *   content is a plain string when no image is detected, else a multimodal
 *   array; visionLlm is the per-turn provider/model/baseUrl/apiKey override
 *   (null when there are no images); text is the path-stripped prompt.
 */
export function prepareVisionTurn(text, llm = {}, deps = {}, flags = {}) {
  const detected = detectImagePaths(text, deps);
  if (!detected.images.length) {
    return { content: text, images: [], visionLlm: null, text };
  }
  const finalText = detected.text || "Please look at the attached image(s).";
  const resolved = resolveImages(detected.images, deps); // throws on bad ext
  return {
    content: buildUserContent(finalText, resolved),
    images: detected.images,
    visionLlm: resolveVisionLlm({ hasImage: true, flags, llm }),
    text: finalText,
  };
}

/**
 * Build a user-message `content`: the plain string when there are no images,
 * else an OpenAI-style multimodal array (the internal representation).
 */
export function buildUserContent(text, images) {
  if (!Array.isArray(images) || images.length === 0) return text;
  const parts = [];
  if (text) parts.push({ type: "text", text });
  for (const img of images) {
    parts.push({
      type: "image_url",
      image_url: { url: `data:${img.mediaType};base64,${img.data}` },
    });
  }
  return parts;
}

/** Parse a `data:<media>;base64,<data>` URL into `{ mediaType, data }` or null. */
export function parseDataUrl(url) {
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(String(url || ""));
  return m ? { mediaType: m[1], data: m[2] } : null;
}

/** True when a message carries any image_url part (i.e. needs provider conversion). */
export function hasImageContent(messages) {
  return (messages || []).some(
    (m) =>
      Array.isArray(m?.content) &&
      m.content.some((p) => p?.type === "image_url"),
  );
}

/**
 * Convert OpenAI-shaped multimodal messages for the ollama `/api/chat` body:
 * ollama wants `{ content: "<text>", images: ["<base64>", …] }` (bare base64,
 * no `data:` prefix). Non-multimodal messages pass through untouched.
 */
export function toOllamaMessages(messages) {
  return (messages || []).map((m) => {
    if (!m || !Array.isArray(m.content)) return m;
    let text = "";
    const images = [];
    for (const part of m.content) {
      if (part?.type === "text") {
        text += (text ? "\n" : "") + (part.text || "");
      } else if (part?.type === "image_url") {
        const parsed = parseDataUrl(part.image_url?.url);
        if (parsed) images.push(parsed.data);
        else if (part.image_url?.url) images.push(part.image_url.url);
      }
    }
    const out = { ...m, content: text };
    if (images.length) out.images = images;
    return out;
  });
}

/**
 * Convert one OpenAI `image_url` content block into an Anthropic `image` block,
 * or null when it isn't an image_url block / has no usable data URL.
 */
export function imageUrlBlockToAnthropic(block) {
  if (!block || block.type !== "image_url") return null;
  const parsed = parseDataUrl(block.image_url?.url);
  if (!parsed) return null;
  return {
    type: "image",
    source: { type: "base64", media_type: parsed.mediaType, data: parsed.data },
  };
}

/**
 * Default vision model when none is configured — Volcengine Ark
 * Doubao-Seed-2.0-lite (id `doubao-seed-2-0-lite-260215`, dated YYMMDD =
 * 2026-02-15), a natively multimodal model (text/image/video; 2.0 has no
 * separate "-vision-" SKU). Override via --vision-model or config.llm.visionModel
 * to pin a different snapshot.
 */
export const DEFAULT_VISION_MODEL = "doubao-seed-2-0-lite-260215";
const DEFAULT_VISION_MODELS = Object.freeze({
  ollama: "qwen2.5vl:7b",
  openai: "gpt-4o-mini",
  anthropic: "claude-sonnet-4-6",
  gemini: "gemini-2.5-flash",
  volcengine: DEFAULT_VISION_MODEL,
  dashscope: "qwen-vl-plus",
  kimi: "kimi-k2.5",
  minimax: "MiniMax-VL-01",
  mistral: "pixtral-12b-2409",
});

// Recognize image-input families, including dated snapshots and local tags.
// Unknown models keep using the configured vision fallback. Do not infer
// vision from the provider alone or from text-only siblings (e.g. o1-mini,
// DeepSeek V3/V4, MiniMax-Text, Qwen Coder, or GPT audio/transcription SKUs).
const VISION_MODEL_PATTERNS = [
  /^deepseek-v4[.-]1-(?:flash|pro)(?:-\d{6})?$/i,
  /^gpt-(?:4o(?:-mini)?|4\.1(?:-mini|-nano)?|[56](?:\.\d+)?(?:-(?:sol|astra|luna|mini|nano|pro|chat|codex)(?:-(?:mini|max))?)*)(?:-(?:\d{4}-\d{2}-\d{2}|latest))?$/i,
  /^gpt-4-(?:turbo(?:-\d{4}-\d{2}-\d{2})?|vision-preview)$/i,
  /^(?:o1|o3(?:-pro)?|o4-mini)(?:-\d{4}-\d{2}-\d{2})?$/i,
  /^claude-(?:3(?:[.-][57])?-(?:opus|sonnet|haiku)|(?:opus|sonnet|haiku)-[345](?:[.-]\d+)?)(?:-\d{8}|-latest)?$/i,
  /^gemini-(?:(?:1\.5|[23](?:\.\d+)?)-(?:pro|flash)(?!.*(?:tts|audio))[\w.-]*|pro-vision)$/i,
  /^doubao-(?:seed-(?:1[.-][68]|2[.-][01])(?:-(?:pro|lite|flash|thinking))?(?:-\d{6})?|(?:1[.-]5-)?vision[\w.-]*)$/i,
  /^(?:qwen-vl-(?:max|plus)|qwen(?:2(?:[.-]5)?|3)[.-]?vl|qwen[23](?:[.-]5)?-omni|qvq)(?:[-:.][\w.-]+)?$/i,
  /^qwen3[.-]5(?:[-:.][\w.-]+)?$/i,
  /^glm-4(?:[.-]\d+)?v(?:-[\w.-]+)?$/i,
  /^(?:kimi-k2[.-]5|moonshot-v1-(?:8k|32k|128k)-vision)(?:-[\w.-]+)?$/i,
  /^(?:pixtral-(?:12b|large)|mistral-small-(?:3[.-][12]|250[36])|minimax-vl-01)(?:[-:.][\w.-]+)?$/i,
  /^(?:llava|bakllava|llama3\.2-vision|minicpm-v|moondream)(?:[-:.][\w.-]+)?$/i,
  /^gemma3(?::(?:4b|12b|27b)(?:-[\w.-]+)?)?$/i,
];

export function supportsVisionModel(model) {
  if (typeof model !== "string") return false;
  const id = model.trim().split("/").at(-1);
  return VISION_MODEL_PATTERNS.some((pattern) => pattern.test(id));
}

/**
 * Resolve image input using the main model when it supports vision. Only
 * text-only/unknown main models use llm.visionModel or DEFAULT_VISION_MODEL.
 * Explicit --model/--vision-model choices take precedence over saved settings.
 * Without an image, no override is applied.
 *
 * @param {object} p
 * @param {boolean} p.hasImage  true when the run carries an attached image
 * @param {object}  p.flags     { provider, model, baseUrl, apiKey, visionModel }
 * @param {object}  p.llm       config.llm ({ provider, model, baseUrl, apiKey, visionModel })
 * @returns {{provider, model, baseUrl, apiKey}}
 */
export function resolveVisionLlm({ hasImage, flags = {}, llm = {} } = {}) {
  // No image → no vision override; the caller falls back to its normal LLM
  // config (`visionLlm.x || options.x`).
  if (!hasImage) {
    return {
      provider: undefined,
      model: undefined,
      baseUrl: undefined,
      apiKey: undefined,
    };
  }
  const provider = flags.provider || llm.provider;
  const sameProvider =
    !flags.provider || !llm.provider || flags.provider === llm.provider;
  const mainModel = sameProvider ? llm.model : undefined;
  const visionModel = supportsVisionModel(mainModel)
    ? mainModel
    : (sameProvider ? llm.visionModel : null) ||
      DEFAULT_VISION_MODELS[provider] ||
      mainModel ||
      DEFAULT_VISION_MODEL;
  return {
    provider,
    model: flags.model || flags.visionModel || visionModel,
    baseUrl: flags.baseUrl || llm.baseUrl,
    apiKey: flags.apiKey || llm.apiKey,
  };
}
