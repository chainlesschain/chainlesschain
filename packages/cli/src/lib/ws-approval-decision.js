/** Typed tool approvals do not interpret arbitrary chat text as consent. */
export function wsApprovalDecision(value) {
  const candidate =
    value?.decision && typeof value.decision === "object"
      ? value.decision
      : value;
  if (value === true) return { kind: "acceptOnce" };
  if (
    candidate &&
    typeof candidate === "object" &&
    !Array.isArray(candidate) &&
    [
      "acceptOnce",
      "acceptForTurn",
      "acceptForSession",
      "decline",
      "cancel",
    ].includes(candidate.kind)
  )
    return candidate;
  return { kind: "decline" };
}

export function isWsApprovalGranted(decision) {
  return ["acceptOnce", "acceptForTurn", "acceptForSession"].includes(
    decision?.kind,
  );
}
