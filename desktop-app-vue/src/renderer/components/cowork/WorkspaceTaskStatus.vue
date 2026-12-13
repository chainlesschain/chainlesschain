<template>
  <a-card title="编码任务状态">
    <template #extra>
      <a-space>
        <a-button :loading="loading" @click="load()">刷新</a-button>
        <a-button v-if="cursor" :disabled="loading" @click="load(cursor)">
          继续读取会话
        </a-button>
      </a-space>
    </template>
    <a-alert
      v-if="notice"
      :message="notice"
      :type="status === 'complete' ? 'info' : 'warning'"
      show-icon
    />
    <a-list
      :data-source="rows"
      :loading="loading"
      :locale="{ emptyText }"
      size="small"
    >
      <template #renderItem="{ item }">
        <a-list-item>
          <a-list-item-meta :title="item.label || item.taskId">
            <template #description>
              {{ item.source }} · {{ item.state }}
              <template v-if="item.waitingOn"> · {{ item.waitingOn }}</template>
              <template v-if="item.sessionId"> · {{ item.sessionId }}</template>
            </template>
          </a-list-item-meta>
          <template v-if="item.sessionId" #actions>
            <a-button type="link" @click="openSession(item.sessionId)">
              查看原会话
            </a-button>
          </template>
        </a-list-item>
      </template>
    </a-list>
  </a-card>
  <a-drawer
    :open="Boolean(sessionId)"
    title="原会话历史"
    width="min(720px, 100vw)"
    @close="closeSession"
  >
    <p>{{ sessionId }}</p>
    <a-space>
      <a-button :disabled="sessionLoading" @click="loadSession()">
        刷新会话
      </a-button>
      <a-button
        v-if="sessionCursor"
        :disabled="sessionLoading"
        @click="loadSession(sessionCursor)"
      >
        读取更早消息
      </a-button>
    </a-space>
    <a-alert
      v-if="sessionError"
      :message="sessionError"
      type="warning"
      show-icon
    />
    <a-list
      :data-source="sessionMessages"
      :loading="sessionLoading"
      :locale="{
        emptyText: sessionError ? '暂无可显示的查询结果' : '暂无消息',
      }"
    >
      <template #renderItem="{ item }">
        <a-list-item>
          <div class="task-session-message">
            <strong>{{ item.role === "user" ? "用户" : "助理" }}</strong>
            <p>{{ item.text }}</p>
            <small v-if="item.truncated">消息显示已截断</small>
          </div>
        </a-list-item>
      </template>
    </a-list>
  </a-drawer>
</template>

<script setup>
import { computed, ref, onMounted } from "vue";
import { useWorkspaceTaskSession } from "./useWorkspaceTaskSession.js";

const {
  open: openSession,
  close: closeSession,
  load: loadSession,
  sessionId,
  messages: sessionMessages,
  error: sessionError,
  nextCursor: sessionCursor,
  loading: sessionLoading,
} = useWorkspaceTaskSession((id, cursor) =>
  window.electronAPI.codingAgent.readTaskSession(id, cursor),
);

const rows = ref([]);
const status = ref("idle");
const loading = ref(false);
const cursor = ref(null);
const lastRead = ref(null);
const failedSessions = ref(0);
const incomplete = ref(false);
const notice = computed(() => {
  const time = lastRead.value
    ? ` · 上次读回 ${new Date(lastRead.value).toLocaleTimeString()}`
    : "";
  if (status.value === "unavailable") {
    return `暂时无法查询编码任务${time}`;
  }
  if (status.value === "partial") {
    return `结果不完整${time}`;
  }
  return "";
});
const emptyText = computed(() =>
  status.value === "complete"
    ? "当前工作区暂无编码任务"
    : "暂无可显示的查询结果",
);

async function load(afterSession) {
  if (loading.value) {
    return;
  }
  loading.value = true;
  try {
    const page =
      await window.electronAPI.codingAgent.listTaskStatus(afterSession);
    if (
      page.scope !== "workspace" ||
      !["complete", "partial"].includes(page.status) ||
      !Array.isArray(page.tasks)
    ) {
      throw new Error("Task query unavailable");
    }
    if (!afterSession) {
      failedSessions.value = 0;
      incomplete.value = false;
    }
    failedSessions.value += page.failedSessionReads || 0;
    incomplete.value ||= page.failedSources?.length > 0;
    const failed =
      page.failedSessionReads > 0 || page.failedSources?.length > 0;
    const items = new Map(
      (afterSession || failed ? rows.value : []).map((item) => [
        JSON.stringify([item.source, item.taskId]),
        item,
      ]),
    );
    for (const item of page.tasks) {
      items.set(JSON.stringify([item.source, item.taskId]), item);
    }
    rows.value = [...items.values()];
    cursor.value = page.nextSessionCursor;
    status.value =
      page.status === "partial" || failedSessions.value || incomplete.value
        ? "partial"
        : "complete";
    lastRead.value = page.observedAt;
  } catch {
    status.value = "unavailable";
  } finally {
    loading.value = false;
  }
}

onMounted(() => load());
</script>

<style scoped>
.task-session-message p {
  margin-bottom: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
