import { effectScope } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useWorkspaceTaskSession } from "@renderer/components/cowork/useWorkspaceTaskSession";

const row = (ordinal, text) => ({
  id: `test:${ordinal}`,
  ordinal,
  role: "user",
  text,
  truncated: false,
});
const page = (
  sessionId,
  messages,
  nextCursor = null,
  generation = "original",
) => ({
  status: "complete",
  page: {
    schema: "chainlesschain.session-transcript-page/v1",
    contextOnly: true,
    sessionId,
    messages,
    nextCursor,
    generation,
  },
});

describe("workspace task session panel", () => {
  it("loads older messages and preserves the visible history when the cursor becomes stale", async () => {
    const lifetime = effectScope();
    const readPage = vi
      .fn()
      .mockResolvedValueOnce(page("owned", [row(1, "new")], "oldCursor"))
      .mockResolvedValueOnce(
        page("owned", [row(0, "old"), row(1, "new")], "nextCursor"),
      )
      .mockResolvedValueOnce({
        status: "unavailable",
        error: { code: "SESSION_TRANSCRIPT_CURSOR_STALE" },
      });
    try {
      const model = lifetime.run(() => useWorkspaceTaskSession(readPage));
      await model.open("owned");
      await model.load(model.nextCursor.value);
      expect(readPage.mock.calls).toEqual([
        ["owned", undefined],
        ["owned", "oldCursor"],
      ]);
      expect(model.messages.value.map(({ text }) => text)).toEqual([
        "old",
        "new",
      ]);
      await model.load(model.nextCursor.value);
      expect(model.error.value).toContain("历史已更新");
      expect(model.messages.value).toHaveLength(2);
    } finally {
      lifetime.stop();
    }
  });

  it("ignores a previous session's late response and rejects an incorrectly bound page", async () => {
    const lifetime = effectScope();
    let resolveFirst;
    const readPage = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(page("wrong", [row(0, "crossed")]));
    try {
      const model = lifetime.run(() => useWorkspaceTaskSession(readPage));
      const first = model.open("first");
      await model.open("second");
      resolveFirst(page("first", [row(0, "late")]));
      await first;
      expect(model.sessionId.value).toBe("second");
      expect(model.messages.value).toEqual([]);
      expect(model.error.value).toContain("无法读取");
    } finally {
      lifetime.stop();
    }
  });
});
