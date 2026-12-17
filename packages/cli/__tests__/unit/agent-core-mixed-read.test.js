import { expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agentLoop } from "../helpers/test-model-egress.js";

it.each([true, false])(
  "keeps both source pages and a directory listing in the next provider request (parallel %s)",
  async (parallelReadOnlyTools) => {
    const cwd = mkdtempSync(join(tmpdir(), "cc-mixed-read-"));
    try {
      // The two files fit individually but overflow the canonical context as
      // one tool group unless both reads share the budget with the listing.
      const files = ["source.txt", "tests/suite.txt"];
      const sources = files.map((name, i) =>
        Array.from(
          { length: i ? 1150 : 528 },
          (_, j) => `${name} line ${j + 1} with local data`,
        ).join("\n"),
      );
      mkdirSync(join(cwd, "tests"));
      files.forEach((file, i) => writeFileSync(join(cwd, file), sources[i]));
      const call = (id, name, args) => ({
        id,
        type: "function",
        function: { name, arguments: JSON.stringify(args) },
      });
      const calls = [
        ...files.map((path, i) => call("inspect-" + i, "read_file", { path })),
        call("listing", "list_dir", { path: "tests" }),
      ];
      const results = (messages) => messages.filter((m) => m.role === "tool");
      const parse = (message) =>
        JSON.parse(message.content.split("\n\n[Budget ")[0]);
      const requests = [];
      for await (const event of agentLoop(
        [
          {
            role: "user",
            content:
              "Inspect the files and list the tests. " +
              "Retain the source order and check each example. ".repeat(174),
          },
        ],
        {
          cwd,
          parallelReadOnlyTools,
          provider: "ollama",
          model: "fixture",
          runnableProviderFallback: false,
          enabledToolNames: ["read_file", "list_dir"],
          exactToolNames: true,
          contextMemoryEnv: {
            CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
          },
          contextMemoryFilePath: join(cwd, "memory.json"),
          contextMemoryRecall: false,
          contextMemoryModelWindowTokens: 32768,
          maxOutputTokens: 10240,
          chatFn: async (messages) => {
            requests.push(structuredClone(messages));
            if (requests.length === 2) {
              const pages = results(messages).slice(0, 2).map(parse);
              if (pages.length === 2 && pages.every((p) => p.nextRead))
                return {
                  message: {
                    role: "assistant",
                    tool_calls: pages.map((p, i) =>
                      call("next-" + i, "read_file", p.nextRead),
                    ),
                  },
                };
            }
            return {
              message:
                requests.length === 1
                  ? { role: "assistant", tool_calls: calls }
                  : { role: "assistant", content: "Checked." },
            };
          },
        },
      )) {
        if (event.type === "tool-result")
          expect(event.result.error).toBeUndefined();
      }
      const batch = results(requests[1]);
      expect(batch.map((m) => m.tool_call_id)).toEqual(calls.map((c) => c.id));
      const pages = batch.map(parse);
      expect(pages[2].entries).toEqual([{ name: "suite.txt", type: "file" }]);
      expect(requests).toHaveLength(3);
      const continued = results(requests[2]).filter((m) =>
        m.tool_call_id.startsWith("next-"),
      );
      expect(continued.map((m) => m.tool_call_id)).toEqual([
        "next-0",
        "next-1",
      ]);
      for (const [i, source] of sources.entries()) {
        const page = pages[i];
        expect(page.truncated).toBe(true);
        expect(page.content.length).toBeGreaterThan(0);
        expect(page.content).toBe(source.slice(0, page.content.length));
        expect(page.fileVersion).toBeTruthy();
        expect(page.nextRead).toMatchObject({
          path: files[i],
          offset: page.range.endLine + 1,
          fileVersion: page.fileVersion,
        });
        const next = parse(continued[i]);
        expect(next.fileVersion).toBe(page.fileVersion);
        expect(next.range.startLine).toBe(page.nextRead.offset);
        expect(next.content.length).toBeGreaterThan(0);
        const combined = page.content + next.content;
        expect(combined).toBe(source.slice(0, combined.length));
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  },
);
