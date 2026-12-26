import {
  projectToolRoundMessages,
  assertCompleteToolRounds,
  TOOL_ROUND_SCHEMA,
} from "./session-tool-round.js";
/**
 * Agent-session Markdown export — Claude-Code `/export` parity for the JSONL
 * headless/agent session store (`~/.../sessions/<id>.jsonl`, the `--resume`
 * sessions). `cc session export` keeps serving chat-DB sessions and falls
 * back to this renderer when the id only exists in the JSONL store.
 *
 * Pure function over the event list (see jsonl-session-store.js appendEvent):
 *   { type, timestamp, data }
 *   types: session_start{title,provider,model} · user_message · assistant_message
 *          · ws_turn{requestId,user,assistant,outcome}
 *          · system · tool_call{tool,args} · tool_result{tool,result}
 *          · compact(stats) · token_usage{...}
 */

export const TOOL_BLOCK_CAP = 4000;
import { projectSessionInputMessages } from "./session-input-lifecycle.js";

function asText(content) {
  if (content == null) return "";
  if (typeof content === "string") return content;
  try {
    return JSON.stringify(content, null, 2);
  } catch {
    return String(content);
  }
}

import { createMarkdownExport } from "./markdown-export.js";
import {
  projectMcpTaskDeliveryMessage,
  isExternalMcpReference,
} from "./mcp-task-delivery-contract.js";

/** Render a JSONL agent session as a readable Markdown transcript. */
export function renderAgentSessionMarkdown(sessionId, events, opts = {}) {
  const output = createMarkdownExport(opts);
  const fence = (body, lang) => output.fence(asText(body), lang);
  let omitted = 0;
  // Snapshot replacement can represent a rewind. The archived prefix is not
  // evidence that the user still wants those messages in an export.
  const reset = events.findLastIndex(
    (event) =>
      ["compact", "checkpoint_timeline_commit"].includes(event?.type) &&
      Array.isArray(event.data?.messages),
  );
  if (reset >= 0) {
    const visible = [];
    const messages = events[reset].data.messages;
    omitted = reset + 1;
    for (let index = 0; index < messages.length; index++) {
      const message = messages[index];
      if (isExternalMcpReference(message)) {
        visible.push({ type: "assistant_message", data: message });
        continue;
      }
      if (!["user", "assistant"].includes(message?.role)) {
        omitted++;
        continue;
      }
      if (typeof message.content === "string" && message.content)
        visible.push({
          type: message.role + "_message",
          data: { content: message.content },
        });
      if (
        message.role === "assistant" &&
        Array.isArray(message.tool_calls) &&
        message.tool_calls.length
      ) {
        // Include only complete exchanges contained entirely within the active
        // snapshot. A missing result must never be filled from the prior log.
        const start = index;
        while (messages[index + 1]?.role === "tool") index++;
        const round = messages.slice(start, index + 1);
        try {
          assertCompleteToolRounds(round);
          visible.push({
            type: "tool_round",
            data: { schema: TOOL_ROUND_SCHEMA, messages: round },
          });
        } catch {
          omitted += round.length;
        }
      }
    }
    events = [...visible, ...events.slice(reset + 1)];
  }
  const L = [];
  const start = events.find((e) => e?.type === "session_start");
  const firstTs = events.find((e) => Number.isFinite(e?.timestamp))?.timestamp;

  L.push(`# Agent Session ${sessionId}`);
  if (reset >= 0)
    L.push(
      "",
      "> Active snapshot and later events only. Earlier history omitted.",
    );
  L.push("");
  const metaBits = [];
  if (start?.data?.title && start.data.title !== "Untitled")
    metaBits.push(`title: ${start.data.title}`);
  if (start?.data?.provider) metaBits.push(`provider: ${start.data.provider}`);
  if (start?.data?.model) metaBits.push(`model: ${start.data.model}`);
  if (firstTs) metaBits.push(`started: ${new Date(firstTs).toISOString()}`);
  if (opts.exportedAt) metaBits.push(`exported: ${opts.exportedAt}`);
  if (metaBits.length) {
    L.push(`> ${metaBits.join(" · ")}`);
    L.push("");
  }

  let users = 0;
  let assistants = 0;
  let tokensIn = 0;
  let tokensOut = 0;

  for (const ev of events) {
    if (!ev || typeof ev !== "object") continue;
    switch (ev.type) {
      case "tool_round":
        for (const message of projectToolRoundMessages(ev)) {
          L.push(
            message.role === "assistant"
              ? "## Assistant tool calls"
              : `### Tool result ${message.tool_call_id}`,
          );
          L.push(
            "",
            fence(
              message.role === "assistant"
                ? message.tool_calls
                : message.content,
              "json",
            ),
            "",
          );
        }
        break;
      case "user_message":
        users += 1;
        L.push("## 👤 User");
        L.push("");
        L.push(asText(ev.data?.content));
        L.push("");
        break;
      case "assistant_message":
        if (isExternalMcpReference({ ...ev.data, role: "assistant" })) {
          L.push(
            "> MCP task result delivered (external reference, body omitted).",
            "",
          );
          omitted++;
          break;
        }
        assistants += 1;
        L.push("## 🤖 Assistant");
        L.push("");
        L.push(asText(ev.data?.content));
        L.push("");
        break;
      case "ws_turn":
        if (
          ev.data?.schemaVersion === 1 &&
          ev.data?.outcome === "completed" &&
          ev.data?.user?.role === "user" &&
          ev.data?.assistant?.role === "assistant"
        ) {
          users += 1;
          assistants += 1;
          L.push("## 👤 User");
          L.push("");
          L.push(asText(ev.data.user.content));
          L.push("");
          L.push("## 🤖 Assistant");
          L.push("");
          L.push(asText(ev.data.assistant.content));
          L.push("");
        }
        break;
      case "session_input_settled": {
        const pair = projectSessionInputMessages(ev);
        if (pair) {
          users += 1;
          assistants += 1;
          L.push(
            "## 👤 User",
            "",
            asText(pair[0].content),
            "",
            "## 🤖 Assistant",
            "",
            asText(pair[1].content),
            "",
          );
        }
        break;
      }
      case "system":
        L.push("## ⚙ System");
        L.push("");
        L.push(asText(ev.data?.content));
        L.push("");
        break;
      case "tool_call":
        L.push(`**🔧 tool_call — \`${ev.data?.tool || "?"}\`**`);
        L.push("");
        L.push(fence(ev.data?.args, "json"));
        L.push("");
        break;
      case "tool_result":
        L.push(`**↩ tool_result — \`${ev.data?.tool || "?"}\`**`);
        L.push("");
        L.push(fence(ev.data?.result));
        L.push("");
        break;
      case "compact": {
        const s = ev.data || {};
        const saved = s.savedTokens ?? s.saved ?? null;
        L.push(
          `> ⊟ context compacted${saved != null ? ` — saved ~${saved} tokens` : ""}`,
        );
        L.push("");
        break;
      }
      case "token_usage": {
        const d = ev.data || {};
        tokensIn += Number(d.inputTokens ?? d.input_tokens ?? 0) || 0;
        tokensOut += Number(d.outputTokens ?? d.output_tokens ?? 0) || 0;
        break;
      }
      case "mcp_task_delivery":
        projectMcpTaskDeliveryMessage(ev);
        L.push(
          "> MCP task result delivered (external reference, body omitted).",
          "",
        );
        omitted++;
        break;
      case "session_start":
        break;
      default:
        omitted++;
        break;
    }
  }

  L.push("---");
  const totals = [`${users} user / ${assistants} assistant turns`];
  if (tokensIn || tokensOut)
    totals.push(`tokens in/out: ${tokensIn}/${tokensOut}`);
  L.push(`_${totals.join(" · ")}_`);
  L.push("");
  return output.finish(L.join("\n"), opts.scope || "saved session", omitted);
}
