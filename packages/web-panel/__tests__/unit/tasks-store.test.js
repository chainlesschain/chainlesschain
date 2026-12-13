import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const onMessageHandlers = new Set();
const onRuntimeEventHandlers = new Set();
const sendRaw = vi.fn();

vi.mock("../../src/stores/ws.js", () => ({
  useWsStore: () => ({
    sendRaw,
    onMessage: (handler) => {
      onMessageHandlers.add(handler);
      return () => onMessageHandlers.delete(handler);
    },
    onRuntimeEvent: (handler) => {
      onRuntimeEventHandlers.add(handler);
      return () => onRuntimeEventHandlers.delete(handler);
    },
  }),
}));

import { useTasksStore } from "../../src/stores/tasks.js";

describe("tasks store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    sendRaw.mockReset();
    onMessageHandlers.clear();
    onRuntimeEventHandlers.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fetchTasks uses tasks-list websocket protocol", async () => {
    sendRaw.mockResolvedValueOnce({
      type: "tasks-list",
      tasks: [{ id: "task-1", status: "running" }],
    });

    const store = useTasksStore();
    await store.fetchTasks();

    expect(sendRaw).toHaveBeenCalledWith({ type: "tasks-list" });
    expect(store.tasks).toEqual([{ id: "task-1", status: "running" }]);
  });

  it("keeps the last complete snapshot when the task source is unavailable", async () => {
    const store = useTasksStore();
    sendRaw
      .mockResolvedValueOnce({
        type: "tasks-list",
        tasks: [{ id: "saved", status: "running" }],
      })
      .mockResolvedValueOnce({
        type: "tasks-list",
        status: "unavailable",
        error: { code: "CC_TASK_LIST_UNAVAILABLE" },
      })
      .mockResolvedValueOnce({ type: "tasks-list", tasks: [] });
    await store.fetchTasks();
    const lastSuccessfulAt = store.lastSuccessfulAt;
    await store.fetchTasks();
    expect(store.listStatus).toBe("unavailable");
    expect(store.lastSuccessfulAt).toBe(lastSuccessfulAt);
    expect(store.tasks.map((task) => task.id)).toEqual(["saved"]);
    await store.fetchTasks();
    expect(store.listStatus).toBe("complete");
    expect(store.tasks).toEqual([]);
  });

  it("ignores a stale refresh after a newer partial result", async () => {
    const store = useTasksStore();
    sendRaw.mockResolvedValueOnce({
      tasks: [{ id: "saved", status: "running" }],
    });
    await store.fetchTasks();
    let resolveStale;
    sendRaw
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveStale = resolve;
          }),
      )
      .mockResolvedValueOnce({
        status: "partial",
        tasks: [
          { id: "saved", status: "failed" },
          { id: "new", status: "running" },
        ],
      });
    const stale = store.fetchTasks();
    await store.fetchTasks();
    resolveStale({ tasks: [] });
    await stale;
    expect(store.listStatus).toBe("partial");
    expect(store.tasks).toEqual([
      { id: "saved", status: "failed" },
      { id: "new", status: "running" },
    ]);
  });

  it("stopTask sends tasks-stop and refreshes tasks", async () => {
    sendRaw
      .mockResolvedValueOnce({ type: "tasks-stopped", taskId: "task-1" })
      .mockResolvedValueOnce({
        type: "tasks-list",
        tasks: [{ id: "task-1", status: "failed", error: "Stopped by user" }],
      });

    const store = useTasksStore();
    await store.stopTask("task-1");

    expect(sendRaw).toHaveBeenNthCalledWith(1, {
      type: "tasks-stop",
      taskId: "task-1",
    });
    expect(sendRaw).toHaveBeenNthCalledWith(2, { type: "tasks-list" });
    expect(store.tasks[0].status).toBe("failed");
  });

  it("subscribes to notifications once and clears subscription on stopPolling", async () => {
    sendRaw.mockResolvedValue({ type: "tasks-list", tasks: [] });

    const store = useTasksStore();
    store.startPolling(5000);

    expect(onRuntimeEventHandlers.size).toBe(1);

    store.startPolling(5000);
    expect(onRuntimeEventHandlers.size).toBe(1);

    store.stopPolling();
    expect(onRuntimeEventHandlers.size).toBe(0);
  });

  it("notification updates lastNotification and triggers refresh", async () => {
    sendRaw
      .mockResolvedValueOnce({ type: "tasks-list", tasks: [] })
      .mockResolvedValueOnce({
        type: "tasks-list",
        tasks: [{ id: "task-2", status: "completed", result: "ok" }],
      });

    const store = useTasksStore();
    store.startPolling(5000);

    const [handler] = [...onRuntimeEventHandlers];
    handler({
      type: "task:notification",
      payload: {
        task: { id: "task-2", status: "completed", result: "ok" },
      },
    });
    await Promise.resolve();

    expect(store.lastNotification).toEqual({
      id: "task-2",
      status: "completed",
      result: "ok",
    });
    expect(sendRaw).toHaveBeenLastCalledWith({ type: "tasks-list" });

    vi.advanceTimersByTime(8000);
    expect(store.lastNotification).toBeNull();
  });

  it("a later notification is not cleared early by an earlier timer", async () => {
    sendRaw.mockResolvedValue({ type: "tasks-list", tasks: [] });

    const store = useTasksStore();
    store.startPolling(5000);
    const [handler] = [...onRuntimeEventHandlers];

    // Notification A at t=0
    handler({ type: "task:notification", payload: { task: { id: "a" } } });
    await Promise.resolve();
    expect(store.lastNotification).toEqual({ id: "a" });

    // Notification B at t=5000 (A's 8s timer would fire at t=8000)
    vi.advanceTimersByTime(5000);
    handler({ type: "task:notification", payload: { task: { id: "b" } } });
    await Promise.resolve();
    expect(store.lastNotification).toEqual({ id: "b" });

    // At t=8000, A's old timer must NOT clear B (only 3s into B's display)
    vi.advanceTimersByTime(3000);
    expect(store.lastNotification).toEqual({ id: "b" });

    // B clears 8s after it appeared (t=13000)
    vi.advanceTimersByTime(5000);
    expect(store.lastNotification).toBeNull();
  });

  it("stopPolling cancels the pending auto-clear timer", async () => {
    sendRaw.mockResolvedValue({ type: "tasks-list", tasks: [] });

    const store = useTasksStore();
    store.startPolling(5000);
    const [handler] = [...onRuntimeEventHandlers];

    handler({ type: "task:notification", payload: { task: { id: "a" } } });
    await Promise.resolve();
    expect(store.lastNotification).toEqual({ id: "a" });

    // Stopping polling tears down the timer; advancing time must not throw or
    // mutate state via a dangling timer.
    store.stopPolling();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(8000);
    expect(store.lastNotification).toEqual({ id: "a" });
  });
});
