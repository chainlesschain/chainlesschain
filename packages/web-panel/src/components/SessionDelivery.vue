<template>
  <div
    v-if="question || receipt || notice || unavailable"
    class="session-delivery"
    aria-live="polite"
  >
    <div v-if="unavailable" data-session="unavailable">
      {{ t("unavailable") }}
    </div>
    <div v-if="notice" class="delivery-state" :data-delivery="entry.status">
      {{ t(notice) }}
      <template v-if="entry.status === 'unknown' || entry.status === 'unsent'">
        <details v-if="draft !== entry.content">
          <summary>{{ t("original") }}</summary>
          <pre>{{ entry.content }}</pre>
        </details>
        <a-button
          v-if="!draft && editable"
          size="small"
          :disabled="refreshing"
          @click="chat.reviewDelivery(sessionId, true)"
          >{{ t("restore") }}</a-button
        >
        <a-button
          v-if="entry.status === 'unknown'"
          size="small"
          :disabled="refreshing"
          @click="chat.reviewDelivery(sessionId)"
          >{{ t("reviewed") }}</a-button
        >
      </template>
    </div>
    <div v-if="receipt" :data-answer="receipt">{{ t(receipt) }}</div>
    <div v-if="question" :key="question.requestId" class="question-card">
      <strong>{{ question.question }}</strong>
      <template v-if="question.approval">
        <p>{{ t("tool") }} · {{ question.approval.tool }}</p>
        <pre v-for="(permission, i) in permissions" :key="i"
          >{{ permission.capability }} · {{ permission.scope }}</pre>
        <a-button
          type="primary"
          :disabled="locked"
          @click="answer({ kind: 'acceptOnce' })"
        >
          {{ t("once") }}
        </a-button>
        <a-button :disabled="locked" @click="answer({ kind: 'decline' })">{{
          t("decline")
        }}</a-button>
      </template>
      <template v-else-if="question.choices?.length">
        <a-button
          v-for="(choice, i) in question.choices"
          :key="i"
          :disabled="locked"
          @click="answer(choice.value ?? choice.label ?? choice)"
          >{{ choice.label ?? choice }}</a-button
        >
      </template>
      <a-input-search
        v-else
        v-model:value="question.draft"
        :disabled="locked"
        :placeholder="t('reply')"
        :enter-button="t('send')"
        @search="answer"
      />
      <p v-if="question.status !== 'ready'">{{ t(question.status) }}</p>
      <a-button
        v-if="locked && question.status !== 'sending'"
        size="small"
        :disabled="refreshing"
        @click="chat.reviewQuestion(sessionId, question.requestId)"
        >{{ t("dismiss") }}</a-button
      >
    </div>
    <a-button
      v-if="canRefresh"
      size="small"
      :loading="refreshing"
      @click="chat.refreshSession(sessionId)"
      >{{ t("refresh") }}</a-button
    >
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useChatStore } from "../stores/chat.js";

const props = defineProps({
  sessionId: { type: String, required: true },
  editable: Boolean,
});
const chat = useChatStore();
const entry = computed(() => chat.delivery[props.sessionId]);
const draft = computed(() => chat.drafts[props.sessionId]?.text);
const receipt = computed(() => chat.answerStatus[props.sessionId]);
const question = computed(() => chat.pendingQuestion[props.sessionId]);
const permissions = computed(() =>
  question.value?.status === "invalid"
    ? []
    : question.value?.approval?.requestedPermissions,
);
const refreshing = computed(() => chat.refreshing[props.sessionId]);
const unavailable = computed(() => chat.unavailable[props.sessionId]);
const locked = computed(
  () =>
    unavailable.value ||
    refreshing.value ||
    !["ready", "unsent"].includes(question.value?.status),
);
const notice = computed(() =>
  entry.value?.status === "delivered" ? null : entry.value?.status,
);
const canRefresh = computed(
  () =>
    unavailable.value ||
    ["unknown", "interrupted"].includes(notice.value) ||
    ["unknown", "unverified"].includes(receipt.value) ||
    ["unknown", "rejected", "expired", "invalid"].includes(
      question.value?.status,
    ),
);
function answer(value) {
  if (!locked.value)
    chat.answerQuestion(props.sessionId, value, question.value.requestId);
}

const { t } = useI18n({
  useScope: "local",
  messages: {
    "zh-CN": {
      unsent: "未发送，已保留输入。",
      pending: "送达待确认",
      unknown: "送达待确认，请核对会话历史，系统不会自动重发。",
      interrupted: "回答已中断，请核对会话历史。",
      unavailable: "暂时无法读取会话，请重新连接后刷新。",
      original: "查看原输入",
      restore: "恢复到草稿",
      reviewed: "已核对，继续编辑",
      refresh: "刷新会话",
      tool: "工具",
      once: "仅本次允许",
      decline: "拒绝",
      reply: "输入回答",
      send: "发送",
      approved: "操作已获准。",
      denied: "操作已拒绝。",
      answered: "答复已处理。",
      sending: "等待答复回执…",
      dismiss: "已核对，关闭问题",
      unverified: "答复已处理，授权结果待核对。",
      rejected: "服务端未接受答复，请核对会话。",
      expired: "问题已过期，请核对会话。",
      invalid: "审批信息不完整，无法授权。",
    },
    en: {
      unsent: "Not sent. Your input was saved.",
      pending: "Awaiting delivery confirmation",
      unknown:
        "Delivery unknown. Review the session history. Nothing will be resent automatically.",
      interrupted: "Response interrupted. Review the session history.",
      unavailable: "Session unavailable. Reconnect and refresh.",
      original: "Show original input",
      restore: "Restore draft",
      reviewed: "Reviewed, continue editing",
      refresh: "Refresh session",
      tool: "Tool",
      once: "Allow once",
      decline: "Decline",
      reply: "Enter an answer",
      send: "Send",
      approved: "Operation approved.",
      denied: "Operation denied.",
      answered: "Answer received.",
      sending: "Awaiting receipt…",
      dismiss: "Reviewed, dismiss question",
      unverified: "Answer received. Verify the approval outcome.",
      rejected: "Answer not accepted. Review the session.",
      expired: "Question expired. Review the session.",
      invalid: "Approval details are incomplete.",
    },
  },
});
</script>

<style scoped>
.session-delivery {
  padding: 10px 14px;
  border-top: 1px solid var(--border-color);
  font-size: 13px;
  max-height: 38vh;
  overflow-y: auto;
  overflow-wrap: anywhere;
}
.session-delivery pre {
  white-space: pre-wrap;
  margin: 4px 0;
}
.session-delivery button,
.session-delivery p {
  margin: 6px 8px 0 0;
}
.session-delivery summary {
  cursor: pointer;
}
.question-card {
  padding-top: 8px;
}
</style>
