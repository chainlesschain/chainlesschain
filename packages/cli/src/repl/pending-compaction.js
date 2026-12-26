export function planPendingCompaction(messages, pending, compressor) {
  if (!pending || pending.role !== "user") return "none";
  if (compressor.shouldAutoCompact([pending])) return "split";
  if (
    messages.length <= 3 ||
    !compressor.shouldAutoCompact([...messages, pending])
  )
    return "none";
  return "compact";
}
