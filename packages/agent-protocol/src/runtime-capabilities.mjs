import { readFileSync } from "node:fs";

const schema = JSON.parse(
  readFileSync(
    new URL("../schema/runtime-capability-manifest.schema.json", import.meta.url),
    "utf8",
  ),
);

export const RUNTIME_CAPABILITY_SCHEMA = Object.freeze(schema);
export const RUNTIME_CAPABILITY_SCHEMA_ID = schema.$id;

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function normalizeRuntimeCapabilityManifest(value) {
  if (!isObject(value)) return null;
  if (value.schema !== "chainlesschain.runtime-capabilities/v1") return null;
  if (value.schema_version !== 1) return null;
  if (typeof value.manifest_digest !== "string") return null;
  if (!Array.isArray(value.features)) return null;
  const features = [...new Set(value.features.filter((item) => typeof item === "string" && item))].sort();
  return {
    ...value,
    features,
    ...(Array.isArray(value.sandbox_engines)
      ? { sandbox_engines: [...new Set(value.sandbox_engines.filter((item) => typeof item === "string" && item))].sort() }
      : {}),
  };
}

export function runtimeCapabilityNames(value) {
  const normalized = normalizeRuntimeCapabilityManifest(value);
  return normalized ? [...normalized.features] : [];
}
