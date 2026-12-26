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

it("includes selected tools, output reserve and the protected exchange in pressure", () => {
  const rows = Object.freeze(
    ["system", "user", "assistant", "user", "assistant"].map((role) => ({
      role,
      content: "abcd",
    })),
  );
  const c = { maxTokens: 20, shouldAutoCompact: () => false };
  const plan = (options, history = rows) =>
    planPendingCompaction(
      history,
      { role: "user", content: "abcd" },
      c,
      options,
    );
  expect(plan({})).toBe("none");
  expect(plan({ contextWindow: 25, maxOutputTokens: 20 })).toBe("compact");
  expect(plan({ contextWindow: 25, maxOutputTokens: 22 })).toBe("split");
  expect(plan({ contextWindow: 25, maxOutputTokens: 5 })).toBe("none");
  expect(plan({ tools: [{ name: "x".repeat(45) }] })).toBe("compact");
  expect(plan({ tools: [{ name: "x".repeat(90) }] })).toBe("split");
  expect(
    plan({ contextWindow: 25, maxOutputTokens: 20 }, [
      ...rows,
      { role: "tool", content: "x".repeat(40) },
    ]),
  ).toBe("split");
  expect(plan({ contextWindow: 25, maxOutputTokens: 24 }, [])).toBe("none");
  expect(rows).toHaveLength(5);
});
