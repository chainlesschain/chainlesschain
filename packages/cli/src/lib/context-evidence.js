import { createHash } from "node:crypto";
const roles = ["system", "developer", "user", "assistant", "tool", "other"];
// Aggregate by role to keep long sessions bounded. No content, paths or IDs.
export function contextEvidence(messages) {
  const groups = new Map();
  try {
    for (const msg of messages) {
      const role = roles.includes(msg?.role) ? msg.role : "other";
      if (!groups.has(role))
        groups.set(role, { hash: createHash("sha256"), size: 0, count: 0 });
      const group = groups.get(role),
        bytes = JSON.stringify(msg);
      group.hash.update(bytes).update("\n");
      group.size += bytes.length;
      group.count++;
    }
    return {
      schema: "context.evidence.v1",
      stage: "adapter-input",
      sources: [...groups].map(([sourceType, g]) => ({
        sourceType,
        sourceId: sourceType,
        sourceRevision: g.hash.digest("hex"),
        included: g.count,
        excluded: null,
        tokenEstimate: Math.ceil(g.size / 4),
        truncation: null,
        reason: "present-at-adapter-boundary",
      })),
    };
  } catch {
    return null;
  }
}

export function safeContextEvidence(value) {
  if (
    value?.schema !== "context.evidence.v1" ||
    value.stage !== "adapter-input" ||
    !Array.isArray(value.sources) ||
    value.sources.length > roles.length
  )
    return null;
  const sources = [];
  for (const s of value.sources) {
    if (
      !roles.includes(s?.sourceType) ||
      typeof s.sourceRevision !== "string" ||
      !/^[a-f0-9]{64}$/.test(s.sourceRevision) ||
      !Number.isSafeInteger(s.included) ||
      s.included <= 0 ||
      !Number.isSafeInteger(s.tokenEstimate) ||
      s.tokenEstimate < 0
    )
      return null;
    sources.push({
      sourceId: s.sourceType,
      sourceType: s.sourceType,
      sourceRevision: s.sourceRevision,
      included: s.included,
      excluded: null,
      tokenEstimate: s.tokenEstimate,
      truncation: null,
      reason: "present-at-adapter-boundary",
    });
  }
  return { schema: value.schema, stage: value.stage, sources };
}
