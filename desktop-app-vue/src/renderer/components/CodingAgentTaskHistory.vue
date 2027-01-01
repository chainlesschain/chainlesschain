<template>
  <details v-if="rows.length" class="task-history">
    <summary>
      Agent Center · 任务历史 · 本地只读 · 最近事件 {{ rows.at(-1).time }}
    </summary>
    <p v-if="session && session.sessionId === sessionId">
      会话 {{ session.status || "未知" }} · 模型
      {{ session.provider || "未知" }} / {{ session.model || "未知" }} · 子
      Agent {{ activeAgents ?? "未知" }} · 工作树隔离
      {{
        session.worktreeIsolation === true
          ? "开启"
          : session.worktreeIsolation === false
            ? "关闭"
            : "未知"
      }}
    </p>
    <ol :start="offset + 1">
      <li v-for="row in rows.slice(offset, offset + size)" :key="row.key">
        <time>{{ row.time }}</time> {{ row.label }}
        <code v-if="row.sequence !== null">#{{ row.sequence }}</code>
        <small v-if="row.id">{{ row.id }}</small>
      </li>
    </ol>
    <button type="button" :disabled="!offset" @click="offset -= size">
      上一页
    </button>
    {{ offset / size + 1 }} / {{ Math.ceil(rows.length / size) }}
    <button
      type="button"
      :disabled="offset + size >= rows.length"
      @click="offset += size"
    >
      下一页
    </button>
    <p>
      仅显示本机会话中已收到的事件。接收回执不能证明执行成功。断线或状态未知时，请先核对原会话和
      MCP 任务状态。
    </p>
  </details>
</template>

<script setup>
import { computed, ref, watch } from "vue";
const props = defineProps({
  events: { type: Array, required: true },
  sessionId: String,
  session: Object,
  activeAgents: Number,
});
const size = 20;
const offset = ref(0);
const labels = new Map(
  Object.entries({
    "tool.call.started": "工具已开始",
    "tool.call.completed": "工具已完成",
    "tool.call.failed": "工具失败",
    "tool.call.unknown": "工具结果未知，请先核对原会话",
    "tool.call.skipped": "工具已跳过",
    "approval.requested": "等待审批",
    "approval.granted": "已批准",
    "approval.denied": "已拒绝",
    "approval.expired": "审批已过期",
    "runtime.server.stopped": "运行服务已断开",
    "request.accepted": "输入已接收",
    "request.rejected": "输入已拒绝",
  }),
);
const rows = computed(() => {
  const list = [],
    ids = new Set(),
    progress = new Map();
  for (const event of props.events) {
    if (!props.sessionId || event.sessionId !== props.sessionId) {
      continue;
    }
    if (event.eventId && ids.has(event.eventId)) {
      continue;
    }
    if (event.eventId) {
      ids.add(event.eventId);
    }
    const data = event.payload || {};
    let label = labels.get(event.type);
    if (
      event.type === "tool.call.progress" &&
      event.meta?.agentStreamType === "mcp_tool_progress"
    ) {
      const key = JSON.stringify([event.meta.traceId, data.call]);
      const last = progress.get(key);
      if (last && (last.done || data.sequence <= last.sequence)) {
        continue;
      }
      if (
        !Number.isSafeInteger(data.call) ||
        !Number.isInteger(data.percent) ||
        data.percent < 0 ||
        data.percent > 100
      ) {
        continue;
      }
      label =
        "MCP #" +
        data.call +
        (data.done ? " 进度已结束" : " · " + data.percent + "%");
      progress.set(key, { sequence: data.sequence, done: data.done });
      if (last) {
        last.row.hidden = true;
      }
    }
    if (!label) {
      continue;
    }
    if (
      event.type === "request.accepted" &&
      data.receiptStatus === "not-reexecuted"
    ) {
      label = "重复输入，未再次执行";
    }
    if (event.type === "request.rejected" && data.receiptStatus === "unknown") {
      label = "输入接收状态未知";
    }
    if (
      event.type.startsWith("approval.") &&
      [
        "user",
        "user-approve",
        "user-deny",
        "turn-interrupted",
        "timeout",
        "stdin-closed",
        "cancelled",
      ].includes(data.via)
    ) {
      label += " · " + data.via;
    }
    const date = new Date(event.timestamp);
    const row = {
      key: event.eventId || list.length,
      sequence:
        Number.isSafeInteger(event.sequence) && event.sequence >= 0
          ? event.sequence
          : null,
      id:
        typeof event.eventId === "string" &&
        /^[A-Za-z0-9._:-]{1,96}$/.test(event.eventId)
          ? event.eventId
          : null,
      time: Number.isFinite(date.valueOf())
        ? date.toLocaleString()
        : "时间未知",
      label,
    };
    list.push(row);
    if (event.type === "tool.call.progress") {
      progress.get(JSON.stringify([event.meta.traceId, data.call])).row = row;
    }
  }
  return list.filter((r) => !r.hidden);
});
watch(
  () => props.sessionId,
  () => {
    offset.value = 0;
  },
);
watch(
  () => rows.value.length,
  (n) => {
    if (offset.value >= n) {
      offset.value = Math.max(0, Math.floor((n - 1) / size) * size);
    }
  },
);
</script>

<style scoped>
.task-history {
  margin-block: 12px;
  font-size: 13px;
}
.task-history summary {
  cursor: pointer;
}
.task-history time {
  opacity: 0.75;
  margin-inline-end: 8px;
}
.task-history button {
  margin-inline: 6px;
}
</style>
