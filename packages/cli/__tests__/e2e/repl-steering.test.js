import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { expect, it, vi } from "vitest";
import { CLI_BIN, testHome } from "./_helpers/cli-e2e.js";

it("lets steering follow a completed tool and keeps queued terminal input", async () => {
  const fixture = testHome("repl-steering");
  const marker = join(fixture.workspace, "tool-completed.txt");
  const requests = [];
  let releaseToolResponse;
  const toolResponse = new Promise((resolve) => {
    releaseToolResponse = resolve;
  });
  const server = createServer(async (request, response) => {
    if (request.url !== "/api/chat") return response.writeHead(404).end();
    let body = "";
    for await (const chunk of request) body += chunk;
    const payload = JSON.parse(body);
    const user = payload.messages.findLast(({ role }) => role === "user");
    requests.push({ prompt: user?.content, messages: payload.messages });
    let message;
    if (requests.length === 1) {
      await toolResponse;
      message = {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            function: {
              name: "write_file",
              arguments: { path: marker, content: "tool finished" },
            },
          },
        ],
      };
    } else {
      message = { role: "assistant", content: `handled ${user?.content}` };
    }
    response.writeHead(200, {
      "Content-Type": "application/json",
      Connection: "close",
    });
    response.end(
      JSON.stringify({
        message,
        done: true,
        prompt_eval_count: 10,
        eval_count: 5,
      }),
    );
  });
  let child;
  let finished;
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const terminal =
      "Object.defineProperty(process.stdin,'isTTY',{value:true});process.stdin.setRawMode=()=>{};";
    child = spawn(
      process.execPath,
      [
        "--import",
        `data:text/javascript,${encodeURIComponent(terminal)}`,
        CLI_BIN,
        "agent",
        "--provider",
        "ollama",
        "--model",
        "fixture",
        "--base-url",
        `http://127.0.0.1:${server.address().port}`,
        "--no-stream",
        "--no-mcp",
        "--no-ide",
        "--no-pdh",
        "--no-jetbrains",
        "--no-checkpoint",
        "--no-recall-memory",
        "--sandbox-mode",
        "off",
        "--permission-mode",
        "acceptEdits",
        "--session",
        "repl-steering",
      ],
      {
        cwd: fixture.workspace,
        env: fixture.env({ NO_COLOR: "1" }),
        windowsHide: true,
      },
    );
    finished = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", resolve);
    });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding("utf8").on("data", (text) => {
        output += text;
      });
    }
    child.stdin.on("error", () => {});
    const expectOutput = (text) =>
      vi.waitFor(() => expect(output).toContain(text), { timeout: 25_000 });
    await expectOutput("> ");
    expect(output).not.toContain("MCP ledger recovery failed closed");
    child.stdin.write("original task\n");
    await vi.waitFor(() => expect(requests).toHaveLength(1), {
      timeout: 25_000,
    });
    child.stdin.write("later task\n/steer revised task\n");
    await expectOutput("runs after the current turn");
    await expectOutput("Steering input will apply at the next safe boundary.");
    releaseToolResponse();
    await expectOutput("handled later task");
    expect(await readFile(marker, "utf8")).toBe("tool finished");
    expect(requests.map(({ prompt }) => prompt)).toEqual([
      "original task",
      "revised task",
      "later task",
    ]);
    const revised = requests[1].messages;
    expect(
      revised
        .filter(({ role }) => role === "tool")
        .map(({ content }) => JSON.parse(content)),
    ).toEqual([expect.objectContaining({ success: true, path: marker })]);
    expect(
      revised.filter(({ content }) => content === "revised task"),
    ).toHaveLength(1);

    child.stdin.write("/exit\n");
    const code = await Promise.race([finished, delay(10_000).then(() => null)]);
    expect(code).toBe(0);
  } finally {
    releaseToolResponse();
    if (child && child.exitCode === null) child.kill();
    await finished?.catch(() => {});
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    fixture.cleanup();
  }
}, 100_000);
