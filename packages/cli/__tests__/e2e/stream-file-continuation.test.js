import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { CLI_BIN, testHome } from "./_helpers/cli-e2e.js";
import {
  createBoundedRereadFixture,
  createDirectorySearchFixture,
  createFileContinuationFixture,
  createOverlapReadFixture,
  createReadProgressFixture,
  createSearchCompactionFixture,
  createSearchRecoveryFixture,
  createSingleReadFixture,
  createWriteVisibilityFixture,
} from "./_helpers/stream-file-continuation.js";

it.each([
  ["compacted line 101 and search coverage", true, createReadProgressFixture],
  [
    "file-only tool guidance and current read versions",
    true,
    createWriteVisibilityFixture,
  ],
  ["directory search phrases and pages", true, createDirectorySearchFixture],
  ["Unicode and large-file cursors", false, createFileContinuationFixture],
  ["Unicode and large-file cursors", true, createFileContinuationFixture],
  ["newest complete search batches", true, createSearchCompactionFixture],
  ["single large read continuations", true, createSingleReadFixture],
  ["overlapping read continuations", true, createOverlapReadFixture],
  [
    "bounded rereads in a smaller batch budget",
    true,
    createBoundedRereadFixture,
  ],
  [
    "the narrower search cursor during recovery",
    true,
    createSearchRecoveryFixture,
  ],
])(
  "delivers %s through the real stream-JSON provider (persistent %s)",
  async (_scenario, persistent, createFixture) => {
    const t = testHome("stream-file-pages");
    let fixture;
    try {
      fixture = await createFixture(t.workspace);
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
          fixture.provider,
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
          ...fixture.flags,
          "--max-turns",
          "34",
        ],
        {
          cwd: t.workspace,
          env: t.env({
            APPDATA: t.configHome,
            XDG_CONFIG_HOME: t.configHome,
            CC_TASK_WORKLOG: persistent ? "1" : "0",
            ...fixture.env,
            CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
          }),
          timeout: 120000,
          maxBuffer: 16000000,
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
        events.filter(
          (event) =>
            event.type === "compaction" && event.stats.strategy === "canonical",
        ).length,
      ).toBeGreaterThanOrEqual(fixture.minCompactions ?? 2);
      expect(events.find((event) => event.type === "result")).toMatchObject({
        subtype: "success",
        result: fixture.terminal,
      });
    } finally {
      await fixture?.close();
      t.cleanup();
    }
  },
  130000,
);
