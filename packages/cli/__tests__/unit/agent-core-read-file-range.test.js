/**
 * read_file offset/limit line-range paging (Claude-Code Read parity) — lets the
 * agent page a large file past the size cap instead of being stuck at its head.
 * Exercises executeTool against real temp files.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  MAX_READ_FILE_BYTES,
  READ_FILE_TIMEOUT_MS,
} from "../../src/lib/read-file-page.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { ReadFileLoopGuard } from "../../src/lib/read-file-loop-guard.js";
import { hashLine } from "../../src/lib/hashline.js";
import { snapshotDelivery } from "../../src/lib/workspace-delivery-receipt.js";

function retainedContext(messages, prefix) {
  for (const message of messages) {
    if (message.content?.startsWith(prefix)) return message;
    if (message.role !== "tool") continue;
    try {
      const content = JSON.parse(message.content).retainedReadContext?.find(
        (value) => value.startsWith(prefix),
      );
      if (content) return { ...message, content };
    } catch {
      /* A budget warning may follow a serialized tool result. */
    }
  }
  return null;
}

function retainLatestToolBatch(messages) {
  const index = messages.findLastIndex((message) => message.tool_calls?.length);
  return index > 0 ? [messages[0], ...messages.slice(index)] : [messages[0]];
}

function visibleSourceProgress(source) {
  let through = 0;
  return (messages) => {
    let latest;
    for (const message of messages) {
      if (message.role !== "tool") continue;
      let page;
      try {
        page = JSON.parse(message.content.split("\n\n[Budget ")[0]);
      } catch {
        continue;
      }
      if (
        !page.readSpan ||
        page.contentOmitted ||
        typeof page.content !== "string"
      )
        continue;
      expect(page.content).toBe(
        source.slice(
          page.readSpan.start,
          page.readSpan.start + page.content.length,
        ),
      );
      expect(page.readSpan.start).toBeLessThanOrEqual(through);
      through = Math.max(through, page.readSpan.end);
      latest = page;
    }
    return { through, latest };
  };
}

vi.mock("../../src/lib/plan-mode.js", () => {
  const planModeManager = {
    isActive: () => false,
    isToolAllowed: () => true,
    addPlanItem: vi.fn(),
  };
  return { getPlanModeManager: vi.fn(() => planModeManager) };
});
vi.mock("../../src/lib/skill-loader.js", () => ({
  CLISkillLoader: vi.fn(function () {
    return { getResolvedSkills: vi.fn(() => []) };
  }),
}));
vi.mock("../../src/lib/project-detector.js", () => ({
  findProjectRoot: vi.fn(() => null),
  loadProjectConfig: vi.fn(() => null),
  isInsideProject: vi.fn(() => false),
}));
vi.mock("../../src/lib/hook-manager.js", () => ({
  executeHooks: vi.fn().mockResolvedValue(undefined),
  HookEvents: {
    PreToolUse: "PreToolUse",
    PostToolUse: "PostToolUse",
    ToolError: "ToolError",
  },
}));
vi.mock("../../src/lib/todo-manager.js", () => ({
  writeTodos: vi.fn(() => ({
    success: true,
    count: 1,
    summary: "plan recorded",
    revision: 1,
  })),
}));

const {
  executeTool,
  capToolResultString,
  toolResultForModel,
  agentLoop,
  _toAnthropicMessages,
  _agentToolProcessDeps,
  _gitProcessDeps,
} = await import("../helpers/test-model-egress.js");

describe("read_file offset/limit line ranges", () => {
  let dir;
  const lines = Array.from({ length: 20 }, (_, i) => `line${i + 1}`);
  beforeEach(() => {
    // read_file opens canonical paths; macOS tmpdir may use the /var alias.
    // Keep filesystem fault injection bound to the path actually opened.
    dir = fs.realpathSync(mkdtempSync(join(tmpdir(), "cc-readrange-")));
    writeFileSync(join(dir, "f.txt"), lines.join("\n"), "utf8");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const read = (args) =>
    executeTool("read_file", { path: "f.txt", ...args }, { cwd: dir });

  it.each([
    ["write_file", { content: "replacement" }],
    ["edit_file", { old_string: "line20", new_string: "replacement" }],
    [
      "edit_file_hashed",
      { anchor_hash: hashLine("line20"), new_line: "replacement" },
    ],
  ])("drops stale read context immediately after %s", async (name, edit) => {
    const other = join(dir, "other.txt");
    writeFileSync(other, "still current\nsecond line");
    const requests = [];
    const target = join(dir, "f.txt");
    const call = (id, tool, args) => ({
      id,
      type: "function",
      function: { name: tool, arguments: JSON.stringify(args) },
    });
    const steps = [
      [
        call("before", "read_file", { path: "f.txt", offset: 1, limit: 100 }),
        call("other", "read_file", { path: "other.txt", offset: 1, limit: 1 }),
      ],
      [call("mutation", name, { path: "f.txt", ...edit })],
      [call("after", "read_file", { path: "f.txt" })],
    ];
    for await (const event of agentLoop(
      [{ role: "user", content: "Update f.txt and check the saved text." }],
      {
        cwd: dir,
        contextMemorySkipPlanning: true,
        autoCompact: false,
        enabledToolNames: ["read_file", name],
        exactToolNames: true,
        hermeticExecution: true,
        fileMutationScope: {
          exact: true,
          worktreeRoot: dir,
          allowedPaths: ["f.txt"],
        },
        chatFn: async (messages) => {
          const calls = steps[requests.length];
          requests.push(messages);
          return {
            message: calls
              ? { role: "assistant", tool_calls: calls }
              : { role: "assistant", content: "Saved and checked." },
          };
        },
      },
    )) {
      if (event.type === "tool-result")
        expect(event.result.error).toBeUndefined();
    }
    expect(requests).toHaveLength(4);
    const entries = (turn, prefix) => {
      const message = retainedContext(requests[turn], prefix);
      return JSON.parse(message.content.split("\n")[1]);
    };
    const progress = (turn) => entries(turn, "[Current run file read progress");
    const excerpts = (turn) =>
      entries(turn, "[File excerpts retained across compaction");
    for (const values of [progress, excerpts]) {
      const before = values(1);
      expect(before.some((entry) => entry.path === target)).toBe(true);
      const untouched = before.find((entry) => entry.path === other);
      expect(untouched).toBeDefined();
      expect(values(2).map((entry) => entry.path)).toEqual([other]);
    }
    expect(progress(2)[0].nextRead.offset).toBe(2);
    expect(excerpts(2)[0].excerpts[0].content).toContain("still current");
    // The provider copy deduplicates an excerpt already in this tool result.
    const after = JSON.parse(
      requests[3].find((m) => m.tool_call_id === "after").content,
    );
    expect(after.content).toBe(fs.readFileSync(target, "utf8"));
    expect(after.content).toContain("replacement");
    expect(after.readProgress.newContent).toBe(true);
    expect(excerpts(3).find((entry) => entry.path === target).fileVersion).toBe(
      after.fileVersion,
    );
  });

  it("keeps read context on denied, failed and unchanged edits, then retires every mode of the written path", async () => {
    const guard = new ReadFileLoopGuard();
    const context = { cwd: dir, readFileLoopGuard: guard };
    const target = join(dir, "f.txt");
    for (const mode of [{}, { raw: true }, { hashed: true }]) {
      const page = await executeTool(
        "read_file",
        { path: "f.txt", offset: 1, limit: 2, ...mode },
        context,
      );
      expect(page.nextRead).toBeDefined();
      guard.recordSearchRead(target, page.nextRead);
    }
    const retained = () => [
      guard.progressHint,
      guard.findingsHint,
      guard.searchRecoveryHint,
    ];
    const before = retained();
    expect(JSON.parse(before[0].split("\n")[1])).toHaveLength(3);
    const denied = await executeTool(
      "write_file",
      { path: "f.txt", content: "denied" },
      { ...context, effectiveAllowedToolNames: [] },
    );
    expect(denied.error).toBeTruthy();
    const edit = (old_string, new_string) =>
      executeTool(
        "edit_file",
        { path: "f.txt", old_string, new_string },
        context,
      );
    expect((await edit("absent", "also absent")).error).toBeTruthy();
    expect((await edit("line20", "line20")).changed).toBe(false);
    expect((await edit("absent", "line20")).alreadyApplied).toBe(true);
    expect(retained()).toEqual(before);
    expect((await edit("line20", "now different")).success).toBe(true);
    expect(guard.progressHint).toBeNull();
    expect(guard.findingsHint).toBeNull();
    expect(guard.searchRecoveryReads(target)).toEqual([]);
  });

  it("cannot revive a pre-write search cursor when its tool result arrives later", async () => {
    const guard = new ReadFileLoopGuard();
    const context = { cwd: dir, readFileLoopGuard: guard };
    writeFileSync(join(dir, "other.txt"), "line8");
    guard.observeVisibleMessages([]);
    guard.startBatch();
    const messages = [];
    for (const path of ["f.txt", "other.txt"]) {
      const args = { path, pattern: "line8" };
      const content = await executeTool("search_files", args, context);
      expect(content.matches).toHaveLength(1);
      guard.record("search_files", content, false, args, path);
      messages.push({ role: "tool", tool_call_id: path, content });
    }
    guard.finishBatch();
    expect(guard.hasSearchRecoveryReads).toBe(false);
    const saved = await executeTool(
      "write_file",
      { path: "f.txt", content: "different" },
      context,
    );
    expect(saved.success).toBe(true);
    guard.observeVisibleMessages(messages);
    expect(guard.searchRecoveryReads(join(dir, "f.txt"))).toEqual([]);
    expect(guard.searchRecoveryReads(join(dir, "other.txt"))).toHaveLength(1);
  });

  it("does not count a rejected model request as visible file evidence", async () => {
    const observation = vi.spyOn(
      ReadFileLoopGuard.prototype,
      "observeVisibleMessages",
    );
    try {
      const run = async () => {
        for await (const _event of agentLoop(
          [{ role: "user", content: "Inspect f.txt." }],
          {
            cwd: dir,
            contextMemorySkipPlanning: true,
            autoMicroCompact: false,
            chatFn: async () => {
              throw new Error("request rejected before dispatch");
            },
          },
        )) {
          /* Drain the failure boundary without invoking a provider. */
        }
      };
      await expect(run()).rejects.toThrow("request rejected before dispatch");
      expect(observation).not.toHaveBeenCalled();
    } finally {
      observation.mockRestore();
    }
  });

  it("waits for a visible search before pausing repeated delivery searches", async () => {
    const paused = [];
    for await (const _event of agentLoop(
      [{ role: "user", content: "Find line8 in f.txt for the edit." }],
      {
        cwd: dir,
        autoCompact: false,
        contextMemorySkipPlanning: true,
        enabledToolNames: ["search_files", "read_file", "write_file"],
        exactToolNames: true,
        hermeticExecution: true,
        fileMutationScope: {
          exact: true,
          worktreeRoot: dir,
          allowedPaths: ["f.txt"],
        },
        projectProviderMessages: (messages) =>
          messages.filter(
            (message) =>
              message.tool_call_id !== "search-1" &&
              message.tool_calls?.[0]?.id !== "search-1",
          ),
        chatFn: async (messages, options) => {
          paused.push(options.disabledTools?.includes("search_files") ?? false);
          if (paused.length === 3) {
            const retry = messages.find((m) => m.tool_call_id === "search-2");
            expect(JSON.parse(retry.content).matches[0].line).toBe(8);
          }
          if (paused.length === 5)
            return { message: { role: "assistant", content: "Found line8." } };
          return {
            message: {
              role: "assistant",
              tool_calls: [
                {
                  id: `search-${paused.length}`,
                  type: "function",
                  function: {
                    name: "search_files",
                    arguments: JSON.stringify({
                      path: "f.txt",
                      pattern: "line8",
                    }),
                  },
                },
              ],
            },
          };
        },
      },
    )) {
      // Exercise the real file tool and both model-request boundaries.
    }
    // First search omitted, second delivered, then two repeated batches.
    expect(paused).toEqual([false, false, false, false, true]);
  });

  it("restores only a bounded source range after the selected context loses a full read", async () => {
    const source = Array.from(
      { length: 160 },
      (_, i) => `const line${i} = "${"source".repeat(8)}";`,
    ).join("\n");
    writeFileSync(join(dir, "source.js"), source);
    let compacted = false;
    let calls = 0;
    const reads = [];
    for await (const event of agentLoop(
      [
        {
          role: "user",
          content: "Inspect source.js for the requested change.",
        },
      ],
      {
        cwd: dir,
        contextMemorySkipPlanning: true,
        autoMicroCompact: false,
        _autoCompactor: {
          shouldAutoCompact: (messages) =>
            !compacted && messages.some((message) => message.role === "tool"),
          compress: async (messages) => {
            compacted = true;
            return {
              messages: [messages[0]],
              stats: {
                originalMessages: messages.length,
                compressedMessages: 1,
                saved: 1,
              },
            };
          },
        },
        chatFn: async () => {
          calls++;
          if (calls > 3)
            return {
              message: {
                role: "assistant",
                content: "Source range recovered.",
              },
            };
          return {
            message: {
              role: "assistant",
              tool_calls: [
                {
                  id: `recover-${calls}`,
                  type: "function",
                  function: {
                    name: calls === 2 ? "list_dir" : "read_file",
                    arguments:
                      calls === 2 ? '{"path":"."}' : '{"path":"source.js"}',
                  },
                },
              ],
            },
          };
        },
      },
    )) {
      if (event.type === "tool-result" && event.tool === "read_file")
        reads.push(event.result);
    }
    expect(compacted).toBe(true);
    expect(reads).toHaveLength(2);
    expect(reads[0].content).toBe(source);
    expect(reads[1].readRecovery.action).toBe("context-restore");
    expect(reads[1].fileVersion).toBe(reads[0].fileVersion);
    expect(reads[1].range.endLine).toBeLessThanOrEqual(80);
    expect(reads[1].content.length).toBeLessThan(source.length);
    expect(calls).toBe(4);
  });

  it.each(["git", "script"])(
    "recovers from repeated %s inspection after compaction with usable source evidence",
    async (route) => {
      const source = 'export const python = "python";';
      writeFileSync(join(dir, "gate.mjs"), source);
      const git = vi.spyOn(_gitProcessDeps, "run").mockReturnValue({
        status: 0,
        stdout: "",
        stderr: "",
      });
      let scriptReads = 0;
      const runCode = vi
        .spyOn(_agentToolProcessDeps, "runCode")
        .mockImplementation(() => `CI metadata ${++scriptReads}`);
      let calls = 0;
      let wrote = false;
      let recovered = false;
      const tool = (name, args) => ({
        message: {
          role: "assistant",
          tool_calls: [
            {
              id: `git-recovery-${calls}`,
              type: "function",
              function: { name, arguments: JSON.stringify(args) },
            },
          ],
        },
      });
      try {
        for await (const event of agentLoop(
          [
            {
              role: "user",
              content: "Fix gate.mjs to use the configured Python path",
            },
          ],
          {
            cwd: dir,
            contextMemorySkipPlanning: true,
            autoMicroCompact: false,
            _autoCompactor: {
              shouldAutoCompact: (messages) => messages.length > 4,
              compress: async (messages) => ({
                messages: [messages[0]],
                stats: {
                  originalMessages: messages.length,
                  compressedMessages: 1,
                  saved: 1,
                },
              }),
            },
            chatFn: async (messages, options) => {
              expect(++calls).toBeLessThan(28);
              if (calls === 1) return tool("read_file", { path: "gate.mjs" });
              if (wrote)
                return {
                  message: { role: "assistant", content: "Change written" },
                };
              if (
                options.disabledTools?.includes("list_dir") ||
                messages.some(
                  (message) =>
                    message.role === "system" &&
                    message.content?.includes("Evidence inspection recovery"),
                )
              ) {
                recovered = true;
                const findings = retainedContext(
                  messages,
                  "[File excerpts retained across compaction",
                );
                expect(
                  JSON.parse(findings.content.split("\n")[1])[0].excerpts[0]
                    .content,
                ).toBe(source);
                const checkpoint = retainedContext(
                  messages,
                  "[Task execution checkpoint",
                );
                expect(checkpoint.content).toContain(
                  route === "git" ? "merge-base --is-ancestor" : "gh run view",
                );
                return tool("write_file", {
                  path: "gate.mjs",
                  content:
                    'export const python = process.env.PYTHON || "python";',
                });
              }
              if (route === "script")
                return tool("run_code", {
                  language: "node",
                  code: 'console.log(require("child_process").execSync("gh run view 36002210130 --json jobs").toString());',
                });
              return tool("git", {
                command: [
                  "merge-base --is-ancestor fix HEAD",
                  'grep -n "python" -- gate.mjs',
                  "remote -v",
                ][calls % 3],
              });
            },
          },
        )) {
          if (event.type === "tool-result" && event.tool === "write_file") {
            expect(event.result.error).toBeUndefined();
            wrote = true;
          }
        }
        expect(recovered).toBe(true);
        expect(wrote).toBe(true);
        if (route === "git") expect(calls).toBeLessThan(26);
        else expect(calls).toBe(26);
        expect(fs.readFileSync(join(dir, "gate.mjs"), "utf8")).toContain(
          "process.env.PYTHON",
        );
      } finally {
        git.mockRestore();
        runCode.mockRestore();
      }
    },
  );

  it("recovers broad investigation through compaction, retains the plan and lands a real change", async () => {
    for (let i = 0; i < 30; i++)
      writeFileSync(join(dir, `part-${i}.js`), `export const part = ${i};`);
    let calls = 0;
    let readIndex = 0;
    let recovery = false;
    let recoverySearches = 0;
    let wrote = false;
    let compactions = 0;
    const warnings = [];
    const tool = (name, args) => ({
      message: {
        role: "assistant",
        tool_calls: [
          {
            id: `call-${calls}`,
            type: "function",
            function: {
              name,
              arguments: JSON.stringify(args),
            },
          },
        ],
      },
    });
    for await (const event of agentLoop(
      [{ role: "user", content: "Implement the fix and write result.js" }],
      {
        cwd: dir,
        contextMemorySkipPlanning: true,
        autoMicroCompact: false,
        _autoCompactor: {
          shouldAutoCompact: (messages) => messages.length > 4,
          compress: async (messages) => ({
            messages: [messages[0]],
            stats: {
              originalMessages: messages.length,
              compressedMessages: 1,
              saved: 1,
            },
          }),
        },
        chatFn: async (messages, options) => {
          expect(++calls).toBeLessThan(30);
          if (calls === 1)
            return tool("todo_write", {
              todos: [
                {
                  content: "Fix the gate, then validate",
                  status: "in_progress",
                },
              ],
            });
          const checkpoint = retainedContext(
            messages,
            "[Task execution checkpoint",
          );
          expect(checkpoint?.content).toContain("Fix the gate");
          if (wrote) {
            expect(options.disabledTools || []).not.toContain("read_file");
            expect(checkpoint?.content).toContain("result.js");
            return {
              message: { role: "assistant", content: "Change written" },
            };
          }
          if (options.disabledTools?.includes("list_dir")) {
            recovery = true;
            expect(options.disabledTools).toEqual(
              expect.arrayContaining(["todo_write", "spawn_sub_agent"]),
            );
            expect(
              messages.some(
                (m) =>
                  m.role === "system" &&
                  m.content?.includes("smallest justified, authorized change"),
              ),
            ).toBe(true);
            // A focused search must not buy another broad-reading turn,
            // including when compaction discarded the preceding warning.
            if (recoverySearches++ < 3)
              return tool("search_files", { path: ".", pattern: "part" });
            return tool("write_file", {
              path: "result.js",
              content: "export const fixed = true;",
            });
          }
          return tool("read_file", { path: `part-${readIndex++}.js` });
        },
      },
    )) {
      if (event.type === "iteration-warning") warnings.push(event.message);
      if (event.type === "compaction") compactions++;
      if (event.type === "tool-result" && event.tool === "write_file") {
        expect(event.result.error).toBeUndefined();
        wrote = true;
      }
    }
    expect(recovery).toBe(true);
    expect(recoverySearches).toBe(4);
    expect(readIndex).toBe(23);
    expect(compactions).toBeGreaterThan(2);
    expect(warnings.filter((m) => m.startsWith("Task progress:"))).toHaveLength(
      2,
    );
    expect(fs.readFileSync(join(dir, "result.js"), "utf8")).toBe(
      "export const fixed = true;",
    );
  });

  it("pages oversized recovery reads, preserves pinned cursors and allows edit and readback", async () => {
    const draft = "draft.js";
    writeFileSync(
      join(dir, draft),
      "const value = 1;\n" + "// line\n".repeat(84) + "// end",
    );
    for (let i = 0; i < 24; i++)
      writeFileSync(join(dir, `source-${i}.js`), `export const value = ${i};`);
    const followup = [
      [
        "read_file",
        { path: draft, offset: 1, limit: 85, fileVersion: "stale" },
      ],
      ["read_file", { path: draft, offset: 1, limit: 85 }],
      ["read_file", {}],
      [
        "edit_file",
        { path: draft, old_string: "value = 1", new_string: "value = 2" },
      ],
      ["read_file", { path: draft, offset: 1, limit: 1 }],
    ];
    const results = [];
    let index = 0;
    for await (const event of agentLoop(
      [
        {
          role: "user",
          content: "Review sources, edit draft.js and read back the change",
        },
      ],
      {
        cwd: dir,
        autoCompact: false,
        contextMemorySkipPlanning: true,
        chatFn: async (messages, options) => {
          if (index === 24) expect(options.disabledTools).toContain("list_dir");
          if (index === 26) followup[2][1] = results[25].result.nextRead;
          if (index === 25) {
            const feedback = messages.find((m) => m.tool_call_id === "read-24");
            expect(feedback?.content).toContain("limit exceeds 80 lines");
            expect(feedback?.content).toContain("does not block edits");
            expect(feedback?.content).not.toContain(
              "Follow the last page cursor",
            );
          }
          const next =
            index < 24
              ? ["read_file", { path: `source-${index}.js` }]
              : followup[index - 24];
          if (!next)
            return {
              message: { role: "assistant", content: "Updated and checked" },
            };
          return {
            message: {
              role: "assistant",
              tool_calls: [
                {
                  id: `read-${index++}`,
                  type: "function",
                  function: {
                    name: next[0],
                    arguments: JSON.stringify(next[1]),
                  },
                },
              ],
            },
          };
        },
      },
    )) {
      if (event.type === "tool-result") results.push(event);
    }
    expect(results).toHaveLength(29);
    expect(results[24]).toMatchObject({
      execution_started: false,
      preExecutionDenied: true,
      result: { code: "CC_TOOL_RECOVERY_PAUSED" },
    });
    expect(results[25].result.content).toContain("value = 1");
    expect(results[25].result.range).toMatchObject({
      startLine: 1,
      endLine: 80,
    });
    expect(results[25].result.nextRead).toMatchObject({
      path: draft,
      offset: 81,
      limit: 80,
    });
    expect(results[26].result.content).toContain("// end");
    expect(results[27].result.success).toBe(true);
    expect(results[28].result.content).toContain("value = 2");
  });

  it("allows one bounded readback of an evicted, scoped write after three earlier reviews", async () => {
    const guard = new ReadFileLoopGuard();
    const target = join(dir, "f.txt");
    const context = {
      cwd: dir,
      hermeticExecution: true,
      readFileLoopGuard: guard,
      fileMutationScope: {
        exact: true,
        worktreeRoot: dir,
        allowedPaths: ["f.txt"],
      },
    };
    const content = Array.from(
      { length: 105 },
      (_, i) => `saved line ${i + 1}`,
    ).join("\n");
    guard.observeVisibleMessages([]);
    const write = await executeTool(
      "write_file",
      { path: "f.txt", content },
      context,
    );
    expect(write.success).toBe(true);
    const args = { path: "f.txt", offset: 1, limit: 80 };
    const read = (offset, limit) =>
      executeTool("read_file", { path: "f.txt", offset, limit }, context);
    const show = (page) =>
      guard.observeVisibleMessages([
        { role: "tool", content: JSON.stringify(page) },
      ]);
    show(await read(1, 64));
    show(await read(65, 80));
    for (const [offset, limit] of [
      [1, 40],
      [41, 80],
      [1, 80],
    ]) {
      guard.observeVisibleMessages([]);
      const page = await read(offset, limit);
      expect(page.readRecovery.action).toBe("context-restore");
      show(page);
    }
    expect(guard.canContinue(target, args)).toBe(false);
    guard.observeVisibleMessages([]);
    expect(guard.canContinue(target, { ...args, limit: 220 })).toBe(false);
    expect(guard.canContinue(target, args)).toBe(true);
    const denied = await executeTool("read_file", args, {
      ...context,
      effectiveAllowedToolNames: [],
    });
    expect(denied.error).toBeTruthy();
    expect(denied.content).toBeUndefined();
    const page = await read(1, 80);
    expect(page.readRecovery.action).toBe("context-restore");
    expect(page.readProgress.newContent).toBe(false);
    expect(page.content).toContain("saved line 48");
    expect(page.range.endLine).toBeLessThanOrEqual(80);
    expect(page.nextRead.offset).toBe(page.range.endLine + 1);
    expect(guard.canContinue(target, args)).toBe(false);
    show(page);
    guard.observeVisibleMessages([]);
    expect(guard.canContinue(target, args)).toBe(false);
    expect((await read(1, 80)).contentOmitted).toBe(true);
  });

  it("planning between repeated EOF reads cannot evade the incomplete-task stop", async () => {
    let calls = 0;
    await expect(
      (async () => {
        for await (const _event of agentLoop(
          [{ role: "user", content: "Implement the fix" }],
          {
            cwd: dir,
            autoCompact: false,
            contextMemorySkipPlanning: true,
            chatFn: async () => {
              expect(++calls).toBeLessThan(16);
              const planning = calls % 2 === 0;
              return {
                message: {
                  role: "assistant",
                  tool_calls: [
                    {
                      id: `loop-${calls}`,
                      type: "function",
                      function: {
                        name: planning ? "todo_write" : "read_file",
                        arguments: JSON.stringify(
                          planning
                            ? {
                                todos: [
                                  {
                                    content: "read before implementing",
                                    status: "in_progress",
                                  },
                                ],
                              }
                            : { path: "f.txt" },
                        ),
                      },
                    },
                  ],
                },
              };
            },
          },
        )) {
          /* consume the run */
        }
      })(),
    ).rejects.toMatchObject({ code: "CC_AGENT_REPEATED_FILE_READ" });
    expect(calls).toBe(13);
  });

  it.each(["saved", "unchanged", "unexpected tool"])(
    "settles a stalled delivery from verified files (%s)",
    async (scenario) => {
      const candidate = join(dir, "candidate.js");
      writeFileSync(candidate, "// placeholder\n");
      const before = await snapshotDelivery(dir, ["candidate.js"]);
      let calls = 0;
      let summaries = 0;
      const completed = [];
      const write = (content) => ({ path: "candidate.js", content });
      const tool = (name, args) => ({
        message: {
          role: "assistant",
          tool_calls: [
            {
              id: `delivery-${calls}`,
              type: "function",
              function: { name, arguments: JSON.stringify(args) },
            },
          ],
        },
      });
      const run = async () => {
        for await (const event of agentLoop(
          [{ role: "user", content: "Write the candidate test." }],
          {
            cwd: dir,
            autoCompact: false,
            contextMemorySkipPlanning: true,
            deliveryCheckpointSnapshot: before,
            chatFn: async (messages, options) => {
              expect(++calls).toBeLessThan(18);
              if (
                messages.some((message) =>
                  message.content?.includes("final delivery summary"),
                )
              ) {
                summaries++;
                expect(options.disabledTools).toEqual(
                  expect.arrayContaining([
                    "read_file",
                    "write_file",
                    "search_files",
                  ]),
                );
                if (scenario === "unexpected tool")
                  return tool("write_file", write("overwritten"));
                return {
                  message: {
                    role: "assistant",
                    content: "Saved the candidate. Tests remain unverified.",
                  },
                };
              }
              if (calls === 1 && scenario !== "unchanged") {
                return tool("write_file", write("// candidate\n"));
              }
              return tool("read_file", { path: "f.txt" });
            },
          },
        )) {
          if (event.type === "response-complete") completed.push(event.content);
        }
      };
      if (scenario === "saved") {
        await run();
        expect(completed).toEqual([
          "Saved the candidate. Tests remain unverified.",
        ]);
      } else {
        await expect(run()).rejects.toMatchObject({
          code: "CC_AGENT_REPEATED_FILE_READ",
        });
        expect(completed).toEqual([]);
      }
      expect(summaries).toBe(scenario === "unchanged" ? 0 : 1);
      expect(fs.readFileSync(candidate, "utf8")).toBe(
        scenario === "unchanged" ? "// placeholder\n" : "// candidate\n",
      );
    },
  );

  it("stops repeated full-file code dumps across compaction without skipping executions", async () => {
    const original = _agentToolProcessDeps.runCode;
    const source = '最新状态表\\"\n'.repeat(20000);
    const runCode = vi.fn(() => source);
    _agentToolProcessDeps.runCode = runCode;
    let calls = 0;
    const results = [];
    try {
      await expect(
        (async () => {
          for await (const event of agentLoop(
            [{ role: "user", content: "How many tasks remain?" }],
            {
              cwd: dir,
              contextMemorySkipPlanning: true,
              autoMicroCompact: false,
              _autoCompactor: {
                shouldAutoCompact: (messages) => messages.length > 4,
                compress: async (messages) => ({
                  messages: [messages[0]],
                  stats: {
                    originalMessages: messages.length,
                    compressedMessages: 1,
                    saved: 1,
                  },
                }),
              },
              chatFn: async () => {
                expect(++calls).toBeLessThan(10);
                return {
                  message: {
                    role: "assistant",
                    tool_calls: [
                      {
                        id: `dump-${calls}`,
                        type: "function",
                        function: {
                          name: "run_code",
                          arguments: JSON.stringify({
                            language: "node",
                            code: `console.log('dump ${calls}')`,
                          }),
                        },
                      },
                    ],
                  },
                };
              },
            },
          )) {
            if (event.type === "tool-result") results.push(event.result);
          }
        })(),
      ).rejects.toMatchObject({ code: "CC_AGENT_REPEATED_FILE_READ" });
      expect(calls).toBe(7);
      expect(runCode).toHaveBeenCalledTimes(7);
      expect(results).toHaveLength(7);
      for (const result of results) {
        const visible = JSON.parse(capToolResultString(JSON.stringify(result)));
        expect(visible.truncated).toBe(true);
        expect(visible.outputChars).toBe(source.length);
        expect(visible.hint).toContain("filter/count locally");
      }
    } finally {
      _agentToolProcessDeps.runCode = original;
    }
  });

  it("reads a large document to EOF using progress retained through repeated compaction", async () => {
    const documentLines = Array.from(
      { length: 4000 },
      (_, i) => `section ${i + 1}: ${"document content ".repeat(12)}`,
    );
    writeFileSync(join(dir, "f.txt"), documentLines.join("\n"), "utf8");
    const delivered = visibleSourceProgress(documentLines.join("\n"));
    const compactor = {
      shouldAutoCompact: (messages) => messages.length > 4,
      compress: async (messages) => ({
        messages: retainLatestToolBatch(messages),
        stats: {
          originalMessages: messages.length,
          compressedMessages: 1,
          saved: 1,
        },
      }),
    };
    let modelCalls = 0;
    let nextLine = 1;
    let compactions = 0;
    for await (const event of agentLoop(
      [{ role: "user", content: "Read the document and finish the task" }],
      {
        cwd: dir,
        contextMemorySkipPlanning: true,
        autoMicroCompact: false,
        _autoCompactor: compactor,
        chatFn: async (messages) => {
          modelCalls++;
          expect(modelCalls).toBeLessThan(30);
          const progress = retainedContext(
            messages,
            "[Current run file read progress",
          );
          const cursor = progress
            ? JSON.parse(progress.content.split("\n")[1])[0]
            : null;
          const visible = delivered(messages);
          return {
            message:
              visible.through === documentLines.join("\n").length
                ? { role: "assistant", content: "completed" }
                : {
                    role: "assistant",
                    tool_calls: [
                      {
                        id: `page-${modelCalls}`,
                        type: "function",
                        function: {
                          name: "read_file",
                          arguments: JSON.stringify(
                            visible.latest?.nextRead ||
                              cursor?.nextRead || { path: "f.txt" },
                          ),
                        },
                      },
                    ],
                  },
          };
        },
      },
    )) {
      if (event.type === "compaction") compactions++;
      if (event.type !== "tool-result") continue;
      const page = event.result;
      expect(page.error).toBeUndefined();
      expect(page.range.startLine).toBe(nextLine);
      expect(page.content.replace(/\n$/, "").split("\n")).toEqual(
        documentLines.slice(nextLine - 1, page.range.endLine),
      );
      nextLine = page.range.endLine + 1;
    }
    expect(nextLine).toBe(documentLines.length + 1);
    expect(compactions).toBeGreaterThan(2);
  });

  it("auto-continues a model that repeatedly omits nextRead, even with search batches", async () => {
    const documentLines = Array.from(
      { length: 4000 },
      (_, i) => `section ${i + 1}: ${"document content ".repeat(12)}`,
    );
    writeFileSync(join(dir, "f.txt"), documentLines.join("\n"), "utf8");
    const delivered = visibleSourceProgress(documentLines.join("\n"));
    let calls = 0;
    const pages = [];
    for await (const event of agentLoop(
      [{ role: "user", content: "Read the document and finish the task" }],
      {
        cwd: dir,
        autoCompact: false,
        contextMemorySkipPlanning: true,
        chatFn: async (messages) => {
          calls++;
          expect(calls).toBeLessThan(30);
          if (delivered(messages).through === documentLines.join("\n").length)
            return { message: { role: "assistant", content: "completed" } };
          return {
            message: {
              role: "assistant",
              tool_calls: [
                ...(calls % 2 === 0
                  ? [
                      {
                        id: `search-${calls}`,
                        type: "function",
                        function: {
                          name: "search_files",
                          arguments: JSON.stringify({ query: "TODO" }),
                        },
                      },
                    ]
                  : []),
                {
                  id: `read-${calls}`,
                  type: "function",
                  function: {
                    name: "read_file",
                    arguments: JSON.stringify({ path: "f.txt" }),
                  },
                },
              ],
            },
          };
        },
      },
    )) {
      if (event.type === "tool-result" && event.tool === "read_file")
        pages.push(event.result);
    }
    expect(pages.at(-1).nextRead).toBeUndefined();
    expect(pages.map((value) => value.range?.startLine || 1)).toEqual(
      [...pages.map((_, index) => index)].map((index) =>
        index === 0 ? 1 : pages[index - 1].range.endLine + 1,
      ),
    );
    expect(calls).toBe(pages.length + 1);
  });

  it("stops without claiming completion when provider selection keeps dropping new source", async () => {
    writeFileSync(join(dir, "f.txt"), "const ready = true;");
    let calls = 0;
    const results = [];
    const completed = [];
    await expect(
      (async () => {
        for await (const event of agentLoop(
          [{ role: "user", content: "Read f.txt and explain it." }],
          {
            cwd: dir,
            autoCompact: false,
            autoMicroCompact: false,
            contextMemorySkipPlanning: true,
            projectProviderMessages: (messages) =>
              messages.filter((message) => message.role === "user"),
            chatFn: async (messages) => {
              expect(messages.some((message) => message.role === "tool")).toBe(
                false,
              );
              expect(
                messages.some((message) =>
                  message.content?.includes("const ready = true;"),
                ),
              ).toBe(false);
              return {
                message: {
                  role: "assistant",
                  tool_calls: [
                    {
                      id: `lost-page-${++calls}`,
                      type: "function",
                      function: {
                        name: "read_file",
                        arguments: JSON.stringify({
                          path: "f.txt",
                          offset: 1,
                          limit: 1,
                        }),
                      },
                    },
                  ],
                },
              };
            },
          },
        )) {
          if (event.type === "tool-result") results.push(event.result);
          if (event.type === "response-complete") completed.push(event);
        }
      })(),
    ).rejects.toMatchObject({ code: "CC_AGENT_REPEATED_FILE_READ" });
    expect(calls).toBeLessThanOrEqual(16);
    expect(
      results.filter((result) => typeof result.content === "string"),
    ).toHaveLength(6);
    expect(results.at(-1)).toMatchObject({
      code: "CC_READ_SOURCE_NOT_DELIVERED",
      reachedEnd: false,
    });
    expect(
      results.filter(
        (result) => result.code === "CC_READ_SOURCE_NOT_DELIVERED",
      ),
    ).toHaveLength(6);
    expect(results.at(-1).alreadyRead).toBeUndefined();
    expect(completed).toEqual([]);
  });

  it("completes the requested edit when source delivery needs a smaller page", async () => {
    const source = Array.from({ length: 45 }, (_, index) =>
      index === 0 ? "const version = 1;" : `// line ${index + 1}`,
    ).join("\n");
    writeFileSync(join(dir, "f.txt"), source);
    let calls = 0;
    let writeCalls = 0;
    const events = [];
    for await (const event of agentLoop(
      [
        {
          role: "user",
          content: "Read f.txt and write the version to result.txt.",
        },
      ],
      {
        cwd: dir,
        autoCompact: false,
        contextMemorySkipPlanning: true,
        enabledToolNames: ["read_file", "write_file"],
        exactToolNames: true,
        projectProviderMessages: (messages) =>
          messages.filter((message) => {
            if (message.role === "user") return true;
            if (message.role !== "tool") return false;
            const result = JSON.parse(message.content);
            return (
              result.readRecovery?.action === "delivery-retry" ||
              (result.success === true && !result.range)
            );
          }),
        chatFn: async (messages) => {
          if (++calls > 10) throw new Error("source recovery did not complete");
          const visible = messages.filter((message) => message.role === "tool");
          if (
            writeCalls &&
            visible.some(
              (message) => JSON.parse(message.content).success === true,
            )
          ) {
            return {
              message: { role: "assistant", content: "Wrote version 1." },
            };
          }
          const focused = visible.find((message) =>
            message.content.includes("const version = 1;"),
          );
          const name = focused ? "write_file" : "read_file";
          if (focused) writeCalls++;
          return {
            message: {
              role: "assistant",
              tool_calls: [
                {
                  id: `delivery-${calls}`,
                  type: "function",
                  function: {
                    name,
                    arguments: JSON.stringify(
                      focused
                        ? { path: "result.txt", content: "1\n" }
                        : { path: "f.txt", offset: 1, limit: 45 },
                    ),
                  },
                },
              ],
            },
          };
        },
      },
    ))
      events.push(event);
    expect(events).toContainEqual({
      type: "response-complete",
      content: "Wrote version 1.",
    });
    expect(writeCalls).toBe(1);
    expect(fs.readFileSync(join(dir, "result.txt"), "utf8")).toBe("1\n");
  });

  it("recovers the reported real document through compaction and completes a follow-up file task", async () => {
    const source = fs.readFileSync(
      fileURLToPath(
        new URL(
          "../../../../docs/research/agents/AGENT_SELF_EVOLUTION_GAP_ANALYSIS_2026-09-01.md",
          import.meta.url,
        ),
      ),
      "utf8",
    );
    writeFileSync(join(dir, "report.md"), source);
    const delivered = visibleSourceProgress(source);
    let calls = 0;
    let compactions = 0;
    let covered = 0;
    let wrote = false;
    let completed = false;
    const compactor = {
      shouldAutoCompact: (messages) => messages.length > 4,
      compress: async (messages) => ({
        messages: retainLatestToolBatch(messages),
        stats: {
          originalMessages: messages.length,
          compressedMessages: 1,
          saved: 1,
        },
      }),
    };
    for await (const event of agentLoop(
      [
        {
          role: "user",
          content: "Read report.md, then write a heading index to result.txt",
        },
      ],
      {
        cwd: dir,
        contextMemorySkipPlanning: true,
        autoMicroCompact: false,
        _autoCompactor: compactor,
        chatFn: async (messages) => {
          expect(++calls).toBeLessThan(40);
          expect(
            _toAnthropicMessages(
              messages.filter((message) => message.role !== "system"),
            ).at(-1)?.role,
          ).toBe("user");
          if (wrote)
            return { message: { role: "assistant", content: "Index written" } };
          if (delivered(messages).through === source.length) {
            const findings = retainedContext(
              messages,
              "[File excerpts retained",
            );
            expect(["assistant", "tool"]).toContain(findings.role);
            const outline = JSON.parse(findings.content.split("\n")[1])[0]
              .outline;
            expect(outline.headings.length).toBeGreaterThan(0);
            return {
              message: {
                role: "assistant",
                tool_calls: [
                  {
                    id: "write-index",
                    type: "function",
                    function: {
                      name: "write_file",
                      arguments: JSON.stringify({
                        path: "result.txt",
                        content: outline.headings
                          .map(({ line, text }) => `${line}: ${text}`)
                          .join("\n"),
                      }),
                    },
                  },
                ],
              },
            };
          }
          // Deliberately ignore every nextRead, as in the user screenshots.
          return {
            message: {
              role: "assistant",
              tool_calls: [
                {
                  id: `read-${calls}`,
                  type: "function",
                  function: {
                    name: "read_file",
                    arguments: JSON.stringify({
                      path: "report.md",
                      offset: 1,
                      limit: 5000,
                    }),
                  },
                },
              ],
            },
          };
        },
      },
    )) {
      if (event.type === "compaction") compactions++;
      if (event.type === "tool-result" && event.tool === "read_file") {
        expect(event.result.readSpan.start).toBe(covered);
        expect(event.result.readSpan.end).toBeGreaterThan(covered);
        covered = event.result.readSpan.end;
        expect(JSON.stringify(event.result).length).toBeLessThan(50000);
      }
      if (event.type === "tool-result" && event.tool === "write_file") {
        expect(event.result.error).toBeUndefined();
        wrote = true;
      }
      if (event.type === "response-complete") completed = true;
    }
    expect(covered).toBe(source.length);
    expect(compactions).toBeGreaterThan(2);
    expect(fs.readFileSync(join(dir, "result.txt"), "utf8")).toContain("#");
    expect(completed).toBe(true);
  });

  it("does not consult read recovery when capability authorization denies the read", async () => {
    const guard = new ReadFileLoopGuard();
    const spy = vi.spyOn(guard, "read");
    const result = await executeTool(
      "read_file",
      { path: "f.txt" },
      {
        cwd: dir,
        readFileLoopGuard: guard,
        effectiveAllowedToolNames: [],
      },
    );
    expect(result.error).toBeTruthy();
    expect(spy).not.toHaveBeenCalled();
    expect(guard.progress.size).toBe(0);
  });

  it("skips the already-read prefix when a broad request advances by just one line", async () => {
    writeFileSync(
      join(dir, "f.txt"),
      Array.from(
        { length: 4000 },
        (_, index) => `${index}: ${"content ".repeat(40)}`,
      ).join("\n"),
    );
    const context = { cwd: dir, readFileLoopGuard: new ReadFileLoopGuard() };
    const first = await executeTool(
      "read_file",
      { path: "f.txt", offset: 1, limit: 5000 },
      context,
    );
    const overlap = await executeTool(
      "read_file",
      { path: "f.txt", offset: 2, limit: 5000 },
      context,
    );
    expect(overlap.readRecovery.action).toBe("continued");
    expect(overlap.readSpan.start).toBe(first.readSpan.end);
    expect(overlap.readSpan.end).toBeGreaterThan(first.readSpan.end);
  });

  it("offers an action turn after repeated EOF reads and restores targeted reading afterwards", async () => {
    let calls = 0;
    const events = [];
    const tool = (name, args) => ({
      role: "assistant",
      tool_calls: [
        {
          id: `call-${calls}`,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        },
      ],
    });
    for await (const event of agentLoop(
      [{ role: "user", content: "Extract line 8 to result.txt" }],
      {
        cwd: dir,
        autoCompact: false,
        contextMemorySkipPlanning: true,
        chatFn: async (_messages, options) => {
          calls++;
          if (calls <= 3)
            return { message: tool("read_file", { path: "f.txt" }) };
          if (calls === 4) {
            expect(options.disabledTools).toContain("read_file");
            return {
              message: tool("search_files", { pattern: "line8", path: "." }),
            };
          }
          if (calls === 5) {
            expect(options.disabledTools || []).not.toContain("read_file");
            return {
              message: tool("read_file", {
                path: "f.txt",
                offset: 8,
                limit: 1,
              }),
            };
          }
          if (calls === 6)
            return {
              message: tool("write_file", {
                path: "result.txt",
                content: "line8",
              }),
            };
          return { message: { role: "assistant", content: "extracted" } };
        },
      },
    ))
      events.push(event);
    expect(calls).toBe(7);
    expect(
      events.find((event) => event.type === "response-complete")?.content,
    ).toBe("extracted");
    expect(fs.readFileSync(join(dir, "result.txt"), "utf8")).toBe("line8");
  });

  it.each([false, true])(
    "bounds a model that ignores EOF recovery without claiming completion (parallel=%s)",
    async (parallel) => {
      const messages = [{ role: "user", content: "finish the task" }];
      const events = [];
      let recoverySeen = false;
      let calls = 0;
      const chatFn = async (context) => {
        calls++;
        recoverySeen ||= context.some((m) =>
          m.content?.includes(
            "Repeated file reads or identical large command outputs detected",
          ),
        );
        return {
          message: {
            role: "assistant",
            content: "Let me read the file again",
            tool_calls: Array.from({ length: parallel ? 2 : 1 }, (_, i) => ({
              id: `read-${calls}-${i}`,
              type: "function",
              function: {
                name: "read_file",
                arguments: JSON.stringify({
                  path: "f.txt",
                }),
              },
            })),
          },
        };
      };
      let failure;
      try {
        for await (const event of agentLoop(messages, {
          cwd: dir,
          chatFn,
          autoCompact: false,
          contextMemorySkipPlanning: true,
          prepareCall: async () => ({ systemSuffix: "Keep working" }),
        }))
          events.push(event);
      } catch (error) {
        failure = error;
      }
      expect(failure?.code).toBe("CC_AGENT_REPEATED_FILE_READ");
      // Paused calls do not advance the duplicate counter. The tool becomes
      // available on the following request, so only real repeated reads count
      // toward the six-batch backstop.
      expect(calls).toBe(11);
      expect(recoverySeen).toBe(true);
      const results = events.filter((e) => e.type === "tool-result");
      expect(results).toHaveLength(parallel ? 22 : 11);
      expect(results.filter((e) => e.result.content)).toHaveLength(1);
      expect(
        results.every(
          (e) => !e.result.error || e.result.code === "CC_TOOL_RECOVERY_PAUSED",
        ),
      ).toBe(true);
      expect(
        results.some((e) => e.result.code === "CC_TOOL_RECOVERY_PAUSED"),
      ).toBe(true);
      const toolMessages = messages.filter((m) => m.role === "tool");
      expect(toolMessages.map((m) => m.tool_call_id)).toEqual(
        results.map((e) => e.tool_use_id),
      );
      expect(events.some((e) => e.type === "response-complete")).toBe(false);
    },
  );

  it("continues when the model follows an explicit next page without range substitution", async () => {
    let calls = 0;
    const events = [];
    for await (const event of agentLoop(
      [{ role: "user", content: "read both sections" }],
      {
        cwd: dir,
        autoCompact: false,
        contextMemorySkipPlanning: true,
        chatFn: async () => {
          calls++;
          return {
            message:
              calls === 4
                ? { role: "assistant", content: "completed" }
                : {
                    role: "assistant",
                    tool_calls: [
                      {
                        id: `read-${calls}`,
                        type: "function",
                        function: {
                          name: "read_file",
                          arguments: JSON.stringify({
                            path: "f.txt",
                            offset: calls === 3 ? 6 : 1,
                            limit: 5,
                          }),
                        },
                      },
                    ],
                  },
          };
        },
      },
    ))
      events.push(event);
    expect(events.find((e) => e.type === "response-complete")?.content).toBe(
      "completed",
    );
    expect(
      events.filter((e) => e.type === "tool-result").at(-1).result.range
        .startLine,
    ).toBe(6);
  });

  it("reads the whole file with no range (unchanged behavior)", async () => {
    const r = await read({});
    expect(r.content).toBe(lines.join("\n"));
    expect(r.range).toBeUndefined();
  });

  it("offset+limit returns just that line window with a range descriptor", async () => {
    const r = await read({ offset: 5, limit: 3 });
    expect(r.content).toBe("line5\nline6\nline7");
    expect(r.range).toEqual({ startLine: 5, endLine: 7, totalLines: 20 });
  });

  it("offset alone reads to end", async () => {
    const r = await read({ offset: 18 });
    expect(r.content).toBe("line18\nline19\nline20");
    expect(r.range).toEqual({ startLine: 18, endLine: 20, totalLines: 20 });
  });

  it("limit alone reads from the top", async () => {
    const r = await read({ limit: 2 });
    expect(r.content).toBe("line1\nline2");
    expect(r.range).toEqual({ startLine: 1, endLine: 2, totalLines: 20 });
  });

  it("coerces numeric-string args ('5'/'3') the model may emit", async () => {
    const r = await read({ offset: "5", limit: "3" });
    expect(r.content).toBe("line5\nline6\nline7");
  });

  it("a limit past EOF clamps endLine to the file length", async () => {
    const r = await read({ offset: 19, limit: 100 });
    expect(r.content).toBe("line19\nline20");
    expect(r.range).toEqual({ startLine: 19, endLine: 20, totalLines: 20 });
  });

  it("an offset past EOF returns empty content, not an error", async () => {
    const r = await read({ offset: 99 });
    expect(r.content).toBe("");
    expect(r.error).toBeUndefined();
  });

  it("ignores zero / negative / non-numeric range args (full read)", async () => {
    expect((await read({ offset: 0 })).content).toBe(lines.join("\n"));
    expect((await read({ limit: -3 })).content).toBe(lines.join("\n"));
    expect((await read({ offset: "abc" })).content).toBe(lines.join("\n"));
  });

  it("works with hashed:true (each ranged line keeps its hash tag)", async () => {
    const r = await read({ offset: 2, limit: 2, hashed: true });
    const out = r.content.split("\n");
    expect(out).toHaveLength(2);
    // annotateLines prefixes a tag; the underlying content is still line2/line3
    expect(r.content).toMatch(/line2/);
    expect(r.content).toMatch(/line3/);
    expect(r.range).toEqual({ startLine: 2, endLine: 3, totalLines: 20 });
  });

  it("reports the actual page boundary and preserves its cursor after JSON serialization", async () => {
    const largeLines = Array.from(
      { length: 1500 },
      (_, i) => `${i + 1}: "quoted" \\ ${"内容".repeat(45)}`,
    );
    writeFileSync(join(dir, "f.txt"), largeLines.join("\n"), "utf8");
    const first = await read({ offset: 1, limit: 1500 });
    const visible = JSON.parse(capToolResultString(JSON.stringify(first)));
    expect(visible.truncated).toBe(true);
    expect(visible.range.endLine).toBeLessThan(1500);
    expect(visible.nextRead.offset).toBe(visible.range.endLine + 1);
    expect(visible.content.trimEnd().split("\n")).toEqual(
      largeLines.slice(0, visible.range.endLine),
    );
    const next = await read(visible.nextRead);
    expect(next.content.startsWith(largeLines[visible.range.endLine])).toBe(
      true,
    );
  });

  it("preserves the cursor warning when collapsing a duplicate page", async () => {
    const first = await read({ offset: 1, limit: 5 });
    const visible = toolResultForModel("read_file", first, []);
    const paused = {
      ...first,
      readProgress: { newContent: false, nextReadPaused: true },
      hint: "This cursor is paused during recovery.",
    };
    const duplicate = toolResultForModel("read_file", paused, [
      { role: "tool", tool_call_id: "read-1", content: visible },
    ]);
    expect(JSON.parse(duplicate)).toMatchObject({
      alreadyRead: true,
      nextRead: first.nextRead,
      hint: paused.hint,
      readProgress: paused.readProgress,
    });
  });

  it("suggests a focused search when a duplicate page has no next cursor", async () => {
    const page = await read({ offset: 19, limit: 5 });
    const visible = toolResultForModel("read_file", page, []);
    const duplicate = JSON.parse(
      toolResultForModel("read_file", page, [
        { role: "tool", tool_call_id: "read-tail", content: visible },
      ]),
    );

    expect(duplicate).toMatchObject({
      alreadyRead: true,
      previousToolCallId: "read-tail",
      range: { startLine: 19, endLine: 20, totalLines: 20 },
    });
    expect(duplicate.nextRead).toBeUndefined();
    expect(duplicate.hint).not.toContain("nextRead");
    expect(duplicate.hint).toContain("search_files");
  });

  it("does not reinject an unchanged page, but rereads after edits or compaction", async () => {
    const first = await read({ offset: 1, limit: 5 });
    const original = toolResultForModel("read_file", first, []);
    const messages = [
      { role: "tool", tool_call_id: "read-1", content: original },
    ];
    const duplicate = await read({ offset: 1, limit: 5 });
    const collapsed = JSON.parse(
      toolResultForModel("read_file", duplicate, messages),
    );
    expect(collapsed).toMatchObject({
      alreadyRead: true,
      previousToolCallId: "read-1",
      nextRead: { offset: 6 },
    });
    expect(collapsed.hint).toContain("nextRead");
    writeFileSync(join(dir, "f.txt"), "changed content", "utf8");
    const changed = await read({ offset: 1, limit: 5 });
    expect(
      JSON.parse(toolResultForModel("read_file", changed, messages)).content,
    ).toBe("changed content");
    messages[0].content = "[earlier file content compacted]";
    expect(
      JSON.parse(toolResultForModel("read_file", first, messages)).content,
    ).toBe(first.content);
  });

  it("rejects oversized files before opening the descriptor", async () => {
    const filePath = join(dir, "large.txt");
    writeFileSync(filePath, "");
    truncateSync(filePath, MAX_READ_FILE_BYTES + 1);
    const open = vi.spyOn(fs.promises, "open");
    try {
      expect(
        await executeTool(
          "read_file",
          { path: "large.txt", limit: 1 },
          { cwd: dir },
        ),
      ).toMatchObject({ code: "CC_READ_FILE_SIZE_LIMIT" });
      expect(open.mock.calls.some(([target]) => target === filePath)).toBe(
        false,
      );
    } finally {
      open.mockRestore();
    }
  });

  it.skipIf(process.platform === "win32")(
    "rejects an unread FIFO without opening it",
    async () => {
      const fifo = join(dir, "source.fifo");
      execFileSync("mkfifo", [fifo]);
      expect(
        await executeTool("read_file", { path: "source.fifo" }, { cwd: dir }),
      ).toMatchObject({ code: "CC_READ_FILE_NOT_REGULAR" });
    },
  );

  it("returns a stable timeout while file metadata is still pending", async () => {
    const filePath = join(dir, "f.txt");
    const fileStat = await fs.promises.stat(filePath);
    const started = Promise.withResolvers();
    const statResult = Promise.withResolvers();
    const stat = fs.promises.stat;
    const delayedStat = vi
      .spyOn(fs.promises, "stat")
      .mockImplementation((target, ...options) => {
        if (target !== filePath) return stat(target, ...options);
        started.resolve();
        return statResult.promise;
      });
    const cache = new Map();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const read = executeTool(
        "read_file",
        { path: "f.txt" },
        { cwd: dir, readFileCache: cache },
      );
      await started.promise;
      await vi.advanceTimersByTimeAsync(READ_FILE_TIMEOUT_MS);
      expect(await read).toMatchObject({ code: "CC_READ_FILE_TIMEOUT" });
      expect(cache.size).toBe(0);
    } finally {
      delayedStat.mockRestore();
      statResult.resolve(fileStat);
      vi.useRealTimers();
    }
  });

  it("interrupts a pending open, closes its late descriptor, and can read again", async () => {
    const filePath = join(dir, "f.txt");
    const descriptor = await fs.promises.open(filePath, "r");
    const close = descriptor.close.bind(descriptor);
    const closed = Promise.withResolvers();
    const closeSpy = vi
      .spyOn(descriptor, "close")
      .mockImplementation(async () => {
        await close();
        closed.resolve();
      });
    const started = Promise.withResolvers();
    const openResult = Promise.withResolvers();
    const open = fs.promises.open;
    const delayedOpen = vi
      .spyOn(fs.promises, "open")
      .mockImplementation((target, ...options) => {
        if (target !== filePath) return open(target, ...options);
        started.resolve();
        return openResult.promise;
      });
    const controller = new AbortController();
    const context = {
      cwd: dir,
      readFileCache: new Map(),
      readFileLoopGuard: new ReadFileLoopGuard(),
    };
    try {
      const read = executeTool(
        "read_file",
        { path: "f.txt", limit: 2 },
        { ...context, signal: controller.signal },
      );
      const interrupted = expect(read).rejects.toMatchObject({
        name: "AbortError",
      });
      await started.promise;
      controller.abort();
      await interrupted;
      expect(closeSpy).not.toHaveBeenCalled();
      expect(context.readFileCache.size).toBe(0);
    } finally {
      delayedOpen.mockRestore();
      openResult.resolve(descriptor);
    }
    await closed.promise;
    expect(closeSpy).toHaveBeenCalledTimes(1);
    closeSpy.mockRestore();
    const result = await executeTool(
      "read_file",
      { path: "f.txt", limit: 2 },
      context,
    );
    expect(result.range).toMatchObject({ startLine: 1, endLine: 2 });
    expect(result.content).toBeTruthy();
  });

  it("caches repeated reads within a run and invalidates the cache when the file changes", async () => {
    const filePath = join(dir, "f.txt");
    const readSpy = vi.spyOn(fs.promises, "open");
    const context = { cwd: dir, readFileCache: new Map() };
    try {
      const first = await executeTool(
        "read_file",
        { path: "f.txt", limit: 2 },
        context,
      );
      const second = await executeTool(
        "read_file",
        { path: "f.txt", limit: 2 },
        context,
      );
      expect(second.content).toBe(first.content);
      expect(readSpy.mock.calls.filter(([p]) => p === filePath)).toHaveLength(
        1,
      );
      writeFileSync(filePath, "modified file contents", "utf8");
      const changed = await executeTool(
        "read_file",
        { path: "f.txt", limit: 2 },
        context,
      );
      expect(changed.content).toBe("modified file contents");
      expect(readSpy.mock.calls.filter(([p]) => p === filePath)).toHaveLength(
        2,
      );
    } finally {
      readSpy.mockRestore();
    }
  });
});
