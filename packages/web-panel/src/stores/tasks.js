import { defineStore } from "pinia";
import { ref, computed } from "vue";
import { useWsStore } from "./ws";

export const useTasksStore = defineStore("tasks", () => {
  const tasks = ref([]);
  const loading = ref(false);
  const listStatus = ref("idle");
  const lastSuccessfulAt = ref(null);
  let latestRequest = 0;
  let pollTimer = null;
  let unsubscribeNotifications = null;
  let notificationTimer = null;

  const running = computed(() =>
    tasks.value.filter((t) => t.status === "running"),
  );
  const pending = computed(() =>
    tasks.value.filter((t) => t.status === "pending"),
  );
  const completed = computed(() =>
    tasks.value.filter(
      (t) =>
        t.status === "completed" ||
        t.status === "failed" ||
        t.status === "timeout",
    ),
  );

  async function fetchTasks() {
    const ws = useWsStore();
    const request = ++latestRequest;
    loading.value = true;
    try {
      const result = await ws.sendRaw({ type: "tasks-list" });
      if (request !== latestRequest) return;
      if (
        !Array.isArray(result?.tasks) ||
        result.error ||
        result.status === "unavailable"
      ) {
        listStatus.value = "unavailable";
        return;
      }
      const records = new Map(
        result.taskRecords?.map((record) => [record.taskId, record]),
      );
      const projected = result.tasks.map((task) => {
        const record = records.get(task.id);
        return record
          ? { ...task, source: record.source, waitingOn: record.waitingOn }
          : task;
      });
      if (result.status === "partial") {
        const known = new Map(tasks.value.map((task) => [task.id, task]));
        for (const task of projected) known.set(task.id, task);
        tasks.value = [...known.values()];
        listStatus.value = "partial";
        return;
      }
      tasks.value = projected;
      lastSuccessfulAt.value = Date.now();
      listStatus.value = "complete";
    } catch {
      if (request === latestRequest) listStatus.value = "unavailable";
    } finally {
      if (request === latestRequest) loading.value = false;
    }
  }

  async function stopTask(taskId) {
    const ws = useWsStore();
    try {
      await ws.sendRaw({ type: "tasks-stop", taskId });
    } catch {
      // Non-critical
    } finally {
      await fetchTasks();
    }
  }

  /** Latest notification from server (cleared after display) */
  const lastNotification = ref(null);

  function startPolling(intervalMs = 5000) {
    stopPolling();
    fetchTasks();
    pollTimer = setInterval(fetchTasks, intervalMs);
    // Subscribe to real-time task notifications
    _subscribeNotifications();
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (unsubscribeNotifications) {
      unsubscribeNotifications();
      unsubscribeNotifications = null;
    }
    if (notificationTimer) {
      clearTimeout(notificationTimer);
      notificationTimer = null;
    }
  }

  function _subscribeNotifications() {
    const ws = useWsStore();
    if (unsubscribeNotifications) return;
    const handler = (event) => {
      if (event.type === "task:notification" && event.payload?.task) {
        lastNotification.value = event.payload.task;
        // Refresh task list immediately
        fetchTasks();
        // Auto-clear notification after 8 seconds. Reset any in-flight timer
        // first so a stale timer from an earlier notification cannot wipe this
        // fresh one prematurely (overlapping notifications within 8s).
        if (notificationTimer) clearTimeout(notificationTimer);
        notificationTimer = setTimeout(() => {
          lastNotification.value = null;
          notificationTimer = null;
        }, 8000);
      }
    };
    unsubscribeNotifications = ws.onRuntimeEvent(handler);
  }

  function formatDuration(ms) {
    if (!ms || ms < 0) return "-";
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}m`;
  }

  function getStatusColor(status) {
    switch (status) {
      case "running":
        return "processing";
      case "pending":
        return "default";
      case "completed":
        return "success";
      case "failed":
        return "error";
      case "timeout":
        return "warning";
      default:
        return "default";
    }
  }

  return {
    tasks,
    loading,
    listStatus,
    lastSuccessfulAt,
    running,
    pending,
    completed,
    lastNotification,
    fetchTasks,
    stopTask,
    startPolling,
    stopPolling,
    formatDuration,
    getStatusColor,
  };
});
