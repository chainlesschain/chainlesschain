import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { CLI_BIN, testHome } from "./_helpers/cli-e2e.js";
import { createFileContinuationFixture } from "./_helpers/stream-file-continuation.js";

it.each([false, true])(
  "delivers versioned Unicode search and large-file cursors through the real stream-JSON provider (persistent %s)",
  async (persistent) => {
    const t = testHome("stream-file-pages");
    let fixture;
    try {
      fixture = await createFileContinuationFixture(t.workspace);
      const run = promisify(execFile)(
        process.execPath,
        [
          CLI_BIN,
          "agent",
          "--input-format",
          "stream-json",
          "--output-format",
          "stream-json",
          "--provider",
          "ollama",
          "--model",
          "local-pages",
          "--base-url",
          fixture.baseUrl,
          "--sandbox-mode",
          "off",
          "--permission-mode",
          "acceptEdits",
          "--allowed-tools",
          "read_file,write_file,search_files",
          ...(persistent
            ? ["--resume", "panel-file-continuation"]
            : ["--ephemeral"]),
          "--bare",
          "--no-mcp",
          "--context-window",
          "32768",
          "--max-turns",
          "34",
        ],
        {
          cwd: t.workspace,
          env: t.env({
            APPDATA: t.configHome,
            XDG_CONFIG_HOME: t.configHome,
            CC_TASK_WORKLOG: persistent ? "1" : "0",
            CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
          }),
          timeout: 90000,
          maxBuffer: 8000000,
          windowsHide: true,
        },
      );
      run.child.stdin.end(
        JSON.stringify({ type: "user", text: fixture.prompt }) + "\n",
      );
      const result = await run.catch((error) => error);
      expect(
        result.code,
        result.stdout?.slice(-900) || result.stderr?.slice(-500),
      ).toBeUndefined();
      fixture.verify();
      const events = result.stdout.trim().split(/\r?\n/).map(JSON.parse);
      expect(
        events.filter((event) => event.type === "compaction").length,
      ).toBeGreaterThanOrEqual(2);
      expect(events.find((event) => event.type === "result")).toMatchObject({
        subtype: "success",
        result: "Read complete.",
      });
    } finally {
      await fixture?.close();
      t.cleanup();
    }
  },
  100000,
);
