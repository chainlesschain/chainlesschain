import { it, expect } from "vitest";
import {
  requestPage,
  formatRequestPage,
} from "../../src/lib/context-request-usage.js";
it("pages request counts and never emits paths, IDs or provider errors", () => {
  const events = Array.from({ length: 11 }, (_, i) => ({
    type: "model_usage_unknown",
    data: { callId: "private" + i, error: "sensitive" },
  }));
  events.push(
    { type: "compact" },
    { type: "tool_call", data: { tool: "write_file", is_error: false } },
  );
  const p = requestPage(events, 1);
  expect(p.items.length).toBe(10);
  expect(p.nextPage).toBe(2);
  const last = requestPage(events, 2);
  expect(last.items).toHaveLength(1);
  expect(last.firstWriteAfter).toBe(11);
  expect(last.items[0].compactions).toBe(1);
  expect(last.nextPage).toBeNull();
  expect(formatRequestPage(last)).not.toMatch(/private|sensitive/);
  expect(() => requestPage(events, 0)).toThrow();
});
