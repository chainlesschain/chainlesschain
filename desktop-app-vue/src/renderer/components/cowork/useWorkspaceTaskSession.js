import { onScopeDispose, ref } from "vue";

export function useWorkspaceTaskSession(readPage) {
  const sessionId = ref(null);
  const messages = ref([]);
  const nextCursor = ref(null);
  const error = ref(null);
  const loading = ref(false);
  let generation = null;
  let request = 0;

  function close() {
    ++request;
    sessionId.value = null;
    messages.value = [];
    error.value = null;
    nextCursor.value = null;
    loading.value = false;
    generation = null;
  }
  onScopeDispose(close);

  async function load(cursor) {
    const selected = sessionId.value;
    if (!selected || loading.value) {
      return;
    }
    const current = ++request;
    error.value = null;
    loading.value = true;
    try {
      const result = await readPage(selected, cursor);
      if (request !== current) {
        return;
      }
      const page = result?.page;
      if (
        result?.status !== "complete" ||
        page?.schema !== "chainlesschain.session-transcript-page/v1" ||
        page.contextOnly !== true ||
        page.sessionId !== selected ||
        !Array.isArray(page.messages)
      ) {
        error.value =
          result?.error?.code === "SESSION_TRANSCRIPT_CURSOR_STALE"
            ? "历史已更新，请刷新会话。"
            : "暂时无法读取原会话。";
        return;
      }
      if (cursor !== undefined && generation !== page.generation) {
        error.value = "历史已更新，请刷新会话。";
        return;
      }
      const rows = new Map();
      for (const row of cursor === undefined
        ? page.messages
        : [...page.messages, ...messages.value]) {
        if (
          typeof row?.id === "string" &&
          ["user", "assistant"].includes(row.role) &&
          typeof row.text === "string" &&
          Number.isSafeInteger(row.ordinal)
        ) {
          rows.set(row.id, row);
        }
      }
      messages.value = [...rows.values()].sort(
        (left, right) => left.ordinal - right.ordinal,
      );
      generation = page.generation;
      nextCursor.value = page.nextCursor;
    } catch {
      if (request === current) {
        error.value = "暂时无法读取原会话。";
      }
    } finally {
      if (request === current) {
        loading.value = false;
      }
    }
  }

  function open(id) {
    close();
    sessionId.value = id;
    return load();
  }

  return { sessionId, messages, nextCursor, error, loading, open, close, load };
}
