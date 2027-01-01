import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import TaskHistory from "../CodingAgentTaskHistory.vue";

it("paginates only local observations and collapses repeated progress", async () => {
  const row = (type, payload = {}) => ({
    sessionId: "s",
    type,
    timestamp: 1,
    payload,
  });
  const events = Array.from({ length: 20 }, () =>
    row("tool.call.completed", { args: "sensitive" }),
  );
  events.push(
    row("approval.denied", { via: "timeout" }),
    row("request.rejected", { receiptStatus: "unknown" }),
  );
  for (const sequence of [1, 2, 3]) {
    events.push({
      ...row("tool.call.progress", {
        sequence,
        call: 1,
        percent: 40,
        done: sequence === 2,
      }),
      meta: { agentStreamType: "mcp_tool_progress", traceId: "t" },
    });
  }
  const view = mount(TaskHistory, { props: { sessionId: "s", events } });
  expect(view.findAll("li")).toHaveLength(20);
  expect(view.text()).not.toContain("sensitive");
  await view.findAll("button")[1].trigger("click");
  expect(view.findAll("li")).toHaveLength(3);
  expect(view.text()).toContain("timeout");
  expect(view.text()).toContain("进度已结束");
  expect(view.text()).toContain("状态未知");
  await view.setProps({ sessionId: "other" });
  expect(view.find("details").exists()).toBe(false);
});

it("shows a stable event identity and metadata only for the selected session", async () => {
  const view = mount(TaskHistory, {
    props: {
      sessionId: "s",
      session: { sessionId: "other", model: "secret" },
      events: [
        {
          type: "approval.requested",
          sessionId: "s",
          sequence: 9,
          eventId: "sha256:abc",
          payload: { prompt: "secret" },
        },
      ],
    },
  });
  expect(view.text()).not.toContain("secret");
  expect(view.text()).toContain("#9");
  expect(view.text()).toContain("sha256:abc");
  await view.setProps({ session: { sessionId: "s", model: "demo" } });
  expect(view.text()).toContain("demo");
  expect(view.text()).toContain("工作树隔离 未知");
});
