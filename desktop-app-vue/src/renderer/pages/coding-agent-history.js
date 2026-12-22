// Keep the IPC envelope at the boundary. Older preload versions returned arrays.
export function restoreConversationMessages(response) {
  const rows = Array.isArray(response) ? response : response?.data;
  if (response?.success === false || !Array.isArray(rows)) {
    throw new Error("Cannot load conversation messages");
  }
  return rows.map((row) => {
    const saved = row.role === "assistant" && row.metadata?.codingAgent;
    const valid =
      saved &&
      Number.isSafeInteger(saved.revision) &&
      saved.revision > 0 &&
      Array.isArray(saved.steps);
    return {
      id: row.id,
      role: row.role,
      content: row.content,
      timestamp: row.timestamp ?? row.created_at,
      preview: row.preview || null,
      steps: valid ? saved.steps : row.steps || [],
      ...(valid
        ? {
            persisted: true,
            finalized: true,
            revision: saved.revision,
            requestId: saved.requestId,
            sessionId: saved.sessionId,
          }
        : {}),
    };
  });
}

// The renderer can receive the next frame while create-message is in flight.
// Serialize writes by message, never by the currently selected conversation.
export function createAssistantWriter(logger) {
  const writes = new Map();
  return async function persist(message, conversationId) {
    if (!conversationId || !message) {
      return;
    }
    const previous = writes.get(message.id);
    const write = (async () => {
      if (previous) {
        await previous;
      }
      // A failed insert may have reached disk. Do not blindly insert it again.
      if (message.syncFailed) {
        return;
      }
      try {
        const api = globalThis.window.electronAPI.conversation;
        const revision = (message.revision ?? 0) + 1;
        const metadata = {
          codingAgent: {
            revision,
            requestId: message.requestId,
            sessionId: message.sessionId,
            // Vue proxies cannot cross the isolated preload boundary.
            steps: JSON.parse(JSON.stringify(message.steps)),
          },
        };
        const result = message.persisted
          ? await api.updateMessage({
              id: message.id,
              conversationId,
              expectedAgentRevision: message.revision,
              metadata,
            })
          : await api.addMessage(conversationId, {
              id: message.id,
              role: "assistant",
              content: message.content,
              timestamp: message.timestamp,
              metadata,
            });
        if (result?.success !== true) {
          throw new Error("Message write not confirmed");
        }
        message.persisted = true;
        message.revision = revision;
      } catch (error) {
        message.syncFailed = true;
        logger.error("Failed to save coding agent message", error);
      }
    })();
    writes.set(message.id, write);
    await write;
    if (writes.get(message.id) === write) {
      writes.delete(message.id);
    }
  };
}
