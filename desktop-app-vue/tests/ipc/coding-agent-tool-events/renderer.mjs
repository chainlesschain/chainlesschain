/* global window */
import { createPinia, setActivePinia } from "pinia";
import { createApp, h, nextTick, ref, watch } from "vue";
import { Button } from "ant-design-vue";
import { useCodingAgentStore } from "@/stores/coding-agent";
import { useCodingAgentEvents } from "@/pages/useCodingAgentEvents.js";
import { restoreConversationMessages } from "@/pages/coding-agent-history.js";
import StepDisplay from "@/components/projects/StepDisplay.vue";

setActivePinia(createPinia());
const store = useCodingAgentStore();
const session = ref(null);
const conversation = ref(null);
const messages = ref([]);
const { handleCodingAgentEvent } = useCodingAgentEvents({
  codingAgentStore: store,
  currentCodingAgentSessionId: session,
  messages,
  activeConversationId: conversation,
  agentMessageByRequestId: ref({}),
  processedCodingAgentEventIds: new Set(),
  isThinking: ref(true),
});
const received = [];
watch(
  () => store.events.at(-1),
  (event) => {
    received.push(handleCodingAgentEvent(event));
  },
  { flush: "sync" },
);
store.initEventListeners();
createApp({
  render: () =>
    h(
      "div",
      messages.value
        .filter((message) => message.sessionId === session.value)
        .flatMap((message) =>
          message.steps.map((step) =>
            h(StepDisplay, {
              step,
              key: message.id + step.id,
              defaultExpanded: true,
              showActions: false,
            }),
          ),
        ),
    ),
})
  .component("a-button", Button)
  .mount("#root");

// The main process only selects a view and reads its DOM. All tool events
// reach the store via the production preload's coding-agent:event listener.
export async function select(id, persist = false) {
  session.value = id;
  conversation.value = persist ? id : null;
  if (!persist) return;
  const created = await window.electronAPI.conversation.create({
    id,
    title: id,
    context_type: "global",
  });
  if (!created.success) throw Error(created.error);
}

export async function reopen() {
  const api = window.electronAPI.conversation;
  const { conversations } = await api.getRecent({ globalOnly: true });
  if (!conversations.some((row) => row.id === conversation.value))
    throw Error("Conversation missing");
  messages.value = [];
  const response = await api.getMessages(conversation.value);
  const rows = restoreConversationMessages(response);
  if (rows.length !== 1) throw Error("Expected a single saved response");
  messages.value = rows;
  await nextTick();
  return rows[0].revision;
}

export async function staleUpdate() {
  const message = messages.value[0];
  return window.electronAPI.conversation.updateMessage({
    id: message.id,
    conversationId: conversation.value,
    expectedAgentRevision: 1,
    metadata: {
      codingAgent: {
        revision: 2,
        steps: [],
        requestId: message.requestId,
        sessionId: message.sessionId,
      },
    },
  });
}

export async function snapshot(expected) {
  const deadline = Date.now() + 10000;
  while (received.length < expected && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  await Promise.all(received);
  await nextTick();
  return {
    received: received.length,
    connected: store.status.connected,
    rows: [
      ...globalThis.document.querySelectorAll(".step-display-wrapper"),
    ].map((el) => {
      const text = (selector) =>
        el.querySelector(selector)?.textContent.trim() ?? "";
      return [
        text(".param-value"),
        el.querySelector(".step-header").className.split("status-")[1],
        text(".result-text"),
        text(".error-message"),
      ];
    }),
  };
}
