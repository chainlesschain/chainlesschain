import { resolveModelCapabilityProfile } from "./model-capabilities.js";
import { lookupRate } from "./llm-pricing.js";
import { isDeepStrictEqual } from "node:util";

function githubReleaseVersion(source, name) {
  let release;
  try {
    release = JSON.parse(source);
  } catch {
    return undefined;
  }
  const [repo, prefix] =
    name === "codex"
      ? ["openai/codex", "rust-v"]
      : ["anthropics/claude-code", "v"];
  if (
    !release ||
    Array.isArray(release) ||
    typeof release.tag_name !== "string" ||
    !release.tag_name.startsWith(prefix) ||
    release.draft !== false ||
    release.prerelease !== false ||
    release.html_url !==
      "https://github.com/" + repo + "/releases/tag/" + release.tag_name
  )
    return undefined;
  const version = release.tag_name.slice(prefix.length);
  return /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u.test(version)
    ? version
    : undefined;
}

function claudeNotesVersion(source) {
  const visible = source
    .replace(/<!--[\s\S]*?-->/gu, "")
    .replace(/<(script|style|template|nav|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)[ \t]*$/gmu, "");
  // Take the first release heading, even when a document mixes formats.
  const match =
    /<Update\s+label="(\d+\.\d+\.\d+)"|^##[ \t]+(\d+\.\d+\.\d+)(?=[ \t]|$)|^\*\*(\d+\.\d+\.\d+)\*\*[ \t]*$/mu.exec(
      visible,
    );
  return match && (match[1] || match[2] || match[3]);
}

function codexReleaseVersion(source) {
  if (!source.trimStart().startsWith("<"))
    return githubReleaseVersion(source, "codex");
  // Retain explicit release-heading snapshots. Product navigation, mobile/app
  // versions and links in old release notes are not CLI release identities.
  const visible = source
    .replace(/<!--[\s\S]*?-->/gu, "")
    .replace(/<(script|style|template|nav|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  // This mixed product feed no longer supplies a CLI release-version contract.
  // Its tags classify feature notes too, not just versioned CLI releases.
  if (/\bdata-codex-topics\s*=/iu.test(visible)) return undefined;
  for (const heading of visible.matchAll(
    /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi,
  )) {
    const text = heading[2].replace(/<[^>]+>/gu, " ").trim();
    const match =
      /^Codex CLI\s+((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/u.exec(
        text,
      );
    if (match) return match[1];
  }
  return undefined;
}

/** Compare reviewed release facts with local behavior; never change a catalog. */
export function reviewModelCatalog(review, snapshots = {}) {
  if (
    review?.schema !== "chainlesschain.model-catalog-review/v1" ||
    !Array.isArray(review.models) ||
    !review.models.length
  ) {
    throw new TypeError("Invalid reviewed model catalog");
  }
  const mismatches = [];
  for (const expected of review.models) {
    const actual = resolveModelCapabilityProfile(expected);
    const rate = lookupRate(expected.provider, expected.model);
    for (const field of [
      "catalogVersion",
      "runtimeProtocol",
      "contextWindowTokens",
      "advertisedMaxOutputTokens",
      "requestMaxOutputTokens",
      "plannedOutputReserveTokens",
      "advertisedMaxInputTokens",
      "reviewedAt",
      "defaultReasoningEffort",
    ]) {
      if (
        Object.hasOwn(expected, field) &&
        !isDeepStrictEqual(actual[field], expected[field])
      )
        mismatches.push({
          model: expected.model,
          field,
          expected: expected[field],
          actual: actual[field],
        });
    }
    if (!actual.sources.length)
      mismatches.push({
        model: expected.model,
        field: "official-source",
        actual: null,
      });
    if (
      Object.hasOwn(expected, "supportedServiceTiers") &&
      !isDeepStrictEqual(
        actual.supportedServiceTiers,
        expected.supportedServiceTiers,
      )
    )
      mismatches.push({
        model: expected.model,
        field: "supportedServiceTiers",
        expected: expected.supportedServiceTiers,
        actual: actual.supportedServiceTiers,
      });
    for (const field of ["in", "out"]) {
      if (rate?.[field] !== expected.pricing[field])
        mismatches.push({
          model: expected.model,
          field,
          expected: expected.pricing[field],
          actual: rate?.[field] ?? null,
        });
    }
    for (const field of [
      "cacheReadMultiplier",
      "cacheWriteMultiplier",
      "cacheWrite1hMultiplier",
      "cacheWrite12hMultiplier",
      "longContext",
      "serviceMultipliers",
    ]) {
      if (
        Object.hasOwn(expected.pricing, field) &&
        !isDeepStrictEqual(
          rate?.terms?.[field] ?? null,
          expected.pricing[field],
        )
      ) {
        mismatches.push({
          model: expected.model,
          field,
          expected: expected.pricing[field],
          actual: rate?.terms?.[field] ?? null,
        });
      }
    }
    if (
      expected.reasoningEfforts &&
      JSON.stringify(actual.reasoningEfforts) !==
        JSON.stringify(expected.reasoningEfforts)
    )
      mismatches.push({
        model: expected.model,
        field: "reasoningEfforts",
        expected: expected.reasoningEfforts,
        actual: actual.reasoningEfforts ?? null,
      });
  }
  const upstream = [];
  for (const [name, source] of Object.entries(snapshots)) {
    if (
      !["codex", "claude", "claudeNotes"].includes(name) ||
      typeof source !== "string" ||
      source.length > 16 * 1024 * 1024
    )
      throw new TypeError("Invalid upstream release snapshot");
    if (name === "claudeNotes") continue;
    const version =
      name === "codex"
        ? codexReleaseVersion(source)
        : snapshots.claudeNotes !== undefined ||
            /^[{[]/u.test(source.trimStart())
          ? githubReleaseVersion(source, "claude")
          : claudeNotesVersion(source);
    if (!version)
      throw new Error(
        `Cannot identify the ${name} release in the official snapshot`,
      );
    upstream.push({
      name,
      reviewedVersion: review.upstream[name],
      observedVersion: version,
      reviewRequired: version !== review.upstream[name],
    });
  }
  if (snapshots.claudeNotes !== undefined) {
    const claude = upstream.find((row) => row.name === "claude");
    const notesVersion = claudeNotesVersion(snapshots.claudeNotes);
    if (!claude || !notesVersion)
      throw new Error(
        "Cannot identify the Claude release and notes in the official snapshots",
      );
    claude.notesVersion = notesVersion;
    claude.sourcesDisagree = notesVersion !== claude.observedVersion;
    claude.reviewRequired ||= claude.sourcesDisagree;
  }
  return {
    schema: "chainlesschain.model-catalog-review-result/v1",
    reviewedAt: review.reviewedAt,
    localContractPassed: mismatches.length === 0,
    mismatches,
    upstream,
    reviewRequired:
      mismatches.length > 0 || upstream.some((row) => row.reviewRequired),
    automaticEnablement: false,
  };
}
