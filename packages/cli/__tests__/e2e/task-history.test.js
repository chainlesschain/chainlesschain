import { expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { testHome, CLI_BIN } from "./_helpers/cli-e2e.js";

it("reads verified pages without granting access to another workspace", () => {
  const t = testHome("history");
  const store = new URL(
    "../../src/harness/jsonl-session-store.js",
    import.meta.url,
  );
  const scope = new URL(
    "../../src/lib/session-execution-scope.js",
    import.meta.url,
  );
  try {
    const call = (args, cwd = t.workspace) =>
      spawnSync(process.execPath, args, {
        cwd,
        env: t.env(),
        encoding: "utf8",
        timeout: 30000,
      });
    const seed = call([
      "--input-type=module",
      "-e",
      `
      import {startSession,appendEvent} from "${store.href}";
      import {captureSessionExecutionScope} from "${scope.href}";
      const id=startSession("task-sample",{model:"test-model",provider:"ollama",sessionExecutionScope:captureSessionExecutionScope({cwd:process.cwd()})});
      for(let i=0;i<20;i++)appendEvent(id,"tool_call",{is_error:false,tool:"private-tool",args:["sensitive"]});
      appendEvent(id,"task_notice",{notice:"approval.timeout",via:"timeout"});
      appendEvent(id,"token_usage",{model:"actual",provider:"ollama",contextWindow:32768,usage:{input_tokens:3,output_tokens:4,cache_read_input_tokens:2}});
    `,
    ]);
    expect(seed.status, seed.stderr).toBe(0);
    const query = [
      CLI_BIN,
      "context",
      "task-sample",
      "--task-page",
      "2",
      "--json",
    ];
    const page = call(query);
    expect(page.status, page.stderr).toBe(0);
    expect(JSON.parse(page.stdout)).toMatchObject({
      total: 22,
      nextPage: null,
      items: [
        { detail: "approval.timeout via timeout" },
        { detail: "model.usage in/out 3/4 cache read/write 2/?" },
      ],
    });
    const first = call([...query.slice(0, -2), "1", "--json"]);
    expect(JSON.parse(first.stdout)).toMatchObject({ total: 22, nextPage: 2 });
    expect(first.stdout).not.toMatch(/sensitive|private-tool/);
    const sources = call([
      CLI_BIN,
      "context",
      "task-sample",
      "--sources",
      "--json",
    ]);
    expect(sources.status, sources.stderr).toBe(0);
    expect(JSON.parse(sources.stdout)).toMatchObject({
      sessionModel: "test-model",
      recordedModel: "actual",
      lastRequestModel: "actual",
      recordedWindow: 32768,
      contextWindow: 32768,
      recordedProvider: "ollama",
      usageScope: "per-request",
      windowSource: "recorded",
      reservedOutputTokens: expect.any(Number),
    });
    const foreign = call(query, t.userHome);
    expect(foreign.status).toBe(1);
    expect(foreign.stdout).not.toContain("approval.timeout");
  } finally {
    t.cleanup();
  }
}, 120000);
