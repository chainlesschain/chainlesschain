import { createPinia, setActivePinia } from "pinia";
import { createApp, h, nextTick, ref, watch } from "vue";
import { Button } from "ant-design-vue";
import { useCodingAgentStore } from "@/stores/coding-agent";
import { useCodingAgentEvents } from "@/pages/useCodingAgentEvents.js";
import StepDisplay from "@/components/projects/StepDisplay.vue";

setActivePinia(createPinia());
const store = useCodingAgentStore();
const session = ref(null);
const messages = ref([]);
const { handleCodingAgentEvent } = useCodingAgentEvents({
  codingAgentStore: store,
  currentCodingAgentSessionId: session,
  messages,
  activeConversationId: ref(null),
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
export function select(id) {
  session.value = id;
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
