import { it, expect } from "vitest";
import { planPendingCompaction } from "../../src/repl/pending-compaction.js";
it("counts a pending prompt once without modifying the history", () => {
  const m = Object.freeze(Array.from({ length: 4 }, () => ({ content: "x" })));
  const c = {
    shouldAutoCompact: (rows) =>
      rows.reduce((n, r) => n + r.content.length, 0) >= 10,
  };
  const plan = (n) =>
    planPendingCompaction(m, { role: "user", content: "x".repeat(n) }, c);
  expect(plan(5)).toBe("none");
  expect(plan(6)).toBe("compact");
  expect(plan(10)).toBe("split");
  expect(m).toHaveLength(4);
});
