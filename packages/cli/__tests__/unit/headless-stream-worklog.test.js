import "../helpers/test-model-egress.js";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  runAgentHeadlessStream,
  parseInputEvent,
} from "../../src/runtime/headless-stream.js";
import { readTaskWorklog } from "../../src/lib/context-memory-kernel/task-worklog-port.js";
import { readVerifiedMessages } from "../../src/harness/jsonl-session-store.js";
import { createTaskWorklogHarness } from "../helpers/task-worklog-harness.js";

let cwd;
let root;
let harness;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-stream-worklog-"));
  cwd = path.join(root, "workspace");
  fs.mkdirSync(cwd);
  vi.stubEnv("CHAINLESSCHAIN_HOME", path.join(root, "state"));
  vi.stubEnv("CHAINLESSCHAIN_SECURITY_ANCHOR_HOME", path.join(root, "anchors"));
  harness = createTaskWorklogHarness();
});
afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});
async function run(input, agentLoop, { sessionId, resume, chatFn } = {}) {
  const lines = [];
  const outcome = await runAgentHeadlessStream(
    {
      cwd,
      sessionId,
      resume,
      taskWorklog: true,
      expandFileRefs: false,
      interactiveApprovals: true,
      useRegisteredMcp: false,
      provider: "ollama",
      model: "qwen2.5:7b",
    },
    {
      bootstrap: async () => ({ db: null }),
      getApprovalGate: async () => null,
      createTaskWorklog: harness.create,
      writeOut: (s) => lines.push(s),
      writeErr: () => {},
      agentLoop,
      chatFn,
      input: (async function* () {
        for (const event of input) yield JSON.stringify(event) + "\n";
      })(),
    },
  );
  return { outcome, events: lines.join("").trim().split("\n").map(JSON.parse) };
}

describe("IDE task worklog stream integration", () => {
  it("retains an explicit history reference on an image-only user turn", () => {
    expect(
      parseInputEvent(
        JSON.stringify({
          type: "user",
          images: ["example.png"],
          worklog_session_id: "source",
        }),
      ),
    ).toMatchObject({ worklogSessionId: "source", images: ["example.png"] });
  });

  it("saves tools before compaction and acknowledges the durable worklog without a model call", async () => {
    let calls = 0;
    const { events } = await run(
      [
        { type: "user", text: "Fix the parser" },
        { type: "worklog", request_id: "handoff" },
      ],
      async function* (_messages, opts) {
        calls++;
        yield {
          type: "tool-executing",
          tool: "read_file",
          args: { path: "parser.js" },
          tool_use_id: "r1",
        };
        yield {
          type: "tool-result",
          tool: "read_file",
          tool_use_id: "r1",
          result: { content: "parse fails on null" },
        };
        opts.onBeforeCompaction();
        expect(opts.getTaskWorklogContext()).toContain("parse fails on null");
        yield { type: "compaction", stats: { saved: 100 } };
        yield {
          type: "response-complete",
          content: "Next: reproduce null input",
        };
        yield { type: "run-ended", reason: "complete" };
      },
    );
    expect(calls).toBe(1);
    const ack = events.find((e) => e.type === "worklog_saved");
    expect(ack).toMatchObject({ ok: true, request_id: "handoff" });
    const saved = readTaskWorklog(cwd, ack.session_id);
    expect(saved.markdown).toContain("before-compaction");
    expect(saved.markdown).toContain("reproduce null input");
    expect(saved.state.files[0].result).toContain("parse fails on null");
  }, 15000);

  it.each(["handoff", "resume"])(
    "recovers verified worklog evidence for the provider on %s and persists the current request once",
    async (route) => {
      const sourceId = "worklog-source";
      const evidence = "The failing case is null input";
      const currentRequest = "Only diagnose; do not edit";
      fs.writeFileSync(path.join(cwd, "parser.txt"), "Current parser evidence");
      await run(
        [{ type: "user", text: "Fix issue 42" }],
        async function* () {
          yield { type: "response-complete", content: "Starting diagnosis" };
          yield { type: "run-ended", reason: "complete" };
        },
        { sessionId: sourceId },
      );
      harness.create({ cwd, sessionId: sourceId }).record({
        type: "result",
        result: evidence,
      });
      const handoff = route === "handoff";
      const sessionId = handoff ? "worklog-target" : sourceId;
      const input = {
        type: "user",
        text: currentRequest,
        ...(handoff
          ? { worklog_session_id: sourceId, client_message_id: "handoff-once" }
          : {}),
      };
      const requests = [];
      const options = {
        sessionId,
        resume: handoff ? undefined : sessionId,
        chatFn: async (messages) => {
          requests.push(structuredClone(messages));
          return {
            message:
              requests.length === 1
                ? {
                    role: "assistant",
                    content: "Read the parser evidence",
                    tool_calls: [
                      {
                        id: "read-parser",
                        type: "function",
                        function: {
                          name: "read_file",
                          arguments: JSON.stringify({ path: "parser.txt" }),
                        },
                      },
                    ],
                  }
                : { role: "assistant", content: "Diagnosis" },
            usage: { input_tokens: 10, output_tokens: 1 },
          };
        },
      };
      const { events, outcome } = await run([input], undefined, options);
      expect(outcome.exitCode).toBe(0);
      expect(requests).toHaveLength(2);
      const messages = requests[0];
      expect(
        messages.filter((message) => message.role === "user").at(-1)?.content,
      ).toBe(currentRequest);
      expect(
        messages.some(
          (message) =>
            message.role === "assistant" && message.content?.includes(evidence),
        ),
      ).toBe(true);
      expect(
        messages.some(
          (message) =>
            message.role === "system" && message.content?.includes(evidence),
        ),
      ).toBe(false);
      const tool = requests[1].find((message) => message.role === "tool");
      expect(tool?.content).toContain("Current parser evidence");
      expect(tool?.content).toContain("[Task worklog ");
      expect(tool?.content).not.toContain("[Task worklog history");
      if (handoff) {
        expect(events).toContainEqual(
          expect.objectContaining({
            type: "worklog_loaded",
            source_session_id: sourceId,
            session_id: sessionId,
          }),
        );
        const duplicate = await run([input], undefined, {
          ...options,
          resume: sessionId,
        });
        expect(duplicate.events).toContainEqual(
          expect.objectContaining({ subtype: "input_already_accepted" }),
        );
        expect(requests).toHaveLength(2);
      }
      const durable = readVerifiedMessages(sessionId);
      expect(
        durable
          .filter((message) => message.role === "user")
          .map((message) => message.content),
      ).toEqual(handoff ? [currentRequest] : ["Fix issue 42", currentRequest]);
      expect(JSON.stringify(durable)).not.toContain(evidence);
    },
  );

  it("hands off legacy truncated excerpts through a model-safe copy", async () => {
    const source = harness.create({ cwd, sessionId: "legacy" });
    source.user("Continue the original repair");
    const broken = '```json\n{"events":[{"result":"unfinished … [truncated]';
    source.state.files = [
      { tool: "read_file", args: '{"path":"WORKLOG.md"}', result: broken },
    ];
    source.state.events.push({ type: "tool_result", result: broken });
    source.save();
    const original = fs.readFileSync(source.file, "utf8");
    let seen;
    const { events, outcome } = await run(
      [{ type: "user", text: "Resume", worklog_session_id: "legacy" }],
      async function* (messages, options) {
        expect(messages.at(-1).content).toBe("Resume");
        seen = options.getTaskWorklogContext();
        yield { type: "response-complete", content: "Resumed" };
        yield { type: "run-ended", reason: "complete" };
      },
    );
    expect(outcome.exitCode).toBe(0);
    expect(seen).toContain("Continue the original repair");
    expect(seen).toContain("Excerpt omitted");
    expect(seen).not.toContain("unfinished");
    expect(events.some((event) => event.type === "worklog_loaded")).toBe(true);
    expect(fs.readFileSync(source.file, "utf8")).toBe(original);
    expect(harness.checkpoints.get("legacy").state.files[0].result).toBe(
      broken,
    );
  });

  it("refuses missing handoff data before calling the model", async () => {
    let calls = 0;
    const { events } = await run(
      [{ type: "user", text: "Continue", worklog_session_id: "missing" }],
      async function* () {
        calls++;
        yield { type: "run-ended", reason: "unexpected-model-call" };
      },
    );
    expect(calls).toBe(0);
    expect(events.some((e) => e.subtype === "error_worklog")).toBe(true);
    expect(parseInputEvent('{"type":"worklog","request_id":"a"}')).toEqual({
      worklog: true,
      requestId: "a",
    });
  });
});
