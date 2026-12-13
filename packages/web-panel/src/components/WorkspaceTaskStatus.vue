<template>
  <a-card title="工作区任务" class="workspace-tasks">
    <template #extra>
      <a-space>
        <a-button :loading="loading" @click="read()">刷新</a-button>
        <a-button v-if="cursor" :disabled="loading" @click="read(cursor)"
          >继续读取会话</a-button
        >
      </a-space>
    </template>
    <a-alert
      v-if="status === 'partial' || status === 'unavailable'"
      type="warning"
      show-icon
      :message="
        status === 'partial' ? '工作区任务结果不完整' : '暂时无法查询工作区任务'
      "
      :description="
        lastRead
          ? '上次读回于 ' + new Date(lastRead).toLocaleTimeString()
          : undefined
      "
    />
    <a-list
      :data-source="rows"
      size="small"
      :loading="loading"
      :locale="{
        emptyText:
          status === 'complete' ? '工作区暂无任务' : '暂无可显示的查询结果',
      }"
    >
      <template #renderItem="{ item }">
        <a-list-item>
          <ListItemMeta :title="item.label || item.taskId">
            <template #description>
              {{ item.source }} · {{ item.state }}
              <template v-if="item.waitingOn"> · {{ item.waitingOn }}</template>
            </template>
          </ListItemMeta>
          <template v-if="item.sessionId" #actions>
            <a-button type="link" @click="openSession(item.sessionId)"
              >打开会话</a-button
            >
          </template>
        </a-list-item>
      </template>
    </a-list>
  </a-card>
</template>

<script setup>
import { onMounted, ref } from "vue";
import { ListItemMeta } from "ant-design-vue/es/list";
import { useRouter } from "vue-router";
import { useWsStore } from "../stores/ws";
import { useChatStore } from "../stores/chat";

const ws = useWsStore();
const router = useRouter();
const chat = useChatStore();
const rows = ref([]);
const cursor = ref(null);
const status = ref("idle");
const lastRead = ref(null);
const loading = ref(false);
let priorReadFailed = false;

async function read(afterSession) {
  if (loading.value) return;
  loading.value = true;
  try {
    const page = await ws.sendRaw(
      { type: "task-status-list", ...(afterSession ? { afterSession } : {}) },
      30000,
    );
    if (
      page.scope !== "workspace" ||
      !["complete", "partial"].includes(page.status) ||
      !Array.isArray(page.tasks)
    )
      throw new Error("Workspace tasks unavailable");
    if (!afterSession) priorReadFailed = false;
    const failed =
      page.failedSessionReads > 0 || page.failedSources?.length > 0;
    priorReadFailed ||= failed;
    const items = new Map(
      (afterSession || failed ? rows.value : []).map((item) => [
        JSON.stringify([item.source, item.taskId]),
        item,
      ]),
    );
    for (const item of page.tasks)
      items.set(JSON.stringify([item.source, item.taskId]), item);
    rows.value = [...items.values()];
    cursor.value = page.nextSessionCursor;
    lastRead.value = page.observedAt;
    status.value = priorReadFailed ? "partial" : page.status;
  } catch {
    status.value = "unavailable";
  } finally {
    loading.value = false;
  }
}

async function openSession(id) {
  await chat.switchSession(id);
  await router.push({ name: "Chat" });
}

onMounted(() => read());
</script>

<style scoped>
.workspace-tasks {
  margin-bottom: 16px;
}
</style>
