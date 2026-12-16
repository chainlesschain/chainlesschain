import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

const prompt =
  "Check the encoded files. Test the overwrite guard on unicode.txt, then continue reading source.txt after several log pages.";
const marker = "[File read progress]\n";
const answer = (content) => ({ role: "assistant", content });

/** Local Ollama endpoint shared by CLI and IDE native stream-JSON journeys. */
export async function createFileContinuationFixture(workspace) {
  const source = join(workspace, "unicode.txt");
  const text = "😀B\r\nneedle 价格\r\nlast";
  const target = join(workspace, "source.txt");
  writeFileSync(source, text, { encoding: "utf16le", flag: "wx" });
  writeFileSync(
    target,
    "\ufeffONE\r\nTWO\r\nTHREE😀\r\nFOUR\r\n" + "z".repeat(4_300_000),
    { encoding: "utf16le", flag: "wx" },
  );
  writeFileSync(
    join(workspace, "pressure.log"),
    Array.from({ length: 26 }, (_, i) => i + " " + "abcd ".repeat(3650)).join(
      "\n",
    ),
    { flag: "wx" },
  );
  // The provider must see the five results together, before it decides
  // what to read next. A saved transcript alone cannot prove that.
  const batch = Array.from({ length: 5 }, (_, index) => {
    const path = "batch-" + index + ".txt";
    writeFileSync(
      join(workspace, path),
      ("batch-" + index + " 😀 " + "sample ".repeat(83) + "\n").repeat(120),
      { flag: "wx" },
    );
    const search = index !== 2;
    return {
      id: "mixed-" + index,
      type: "function",
      function: {
        name: search ? "search_files" : "read_file",
        arguments: JSON.stringify(
          search
            ? {
                path,
                pattern: "batch-" + index,
                maxMatches: 80,
                contextChars: 420,
              }
            : { path, raw: true },
        ),
      },
    };
  });
  let sentBatch = false;
  let mixedResults = 0;
  let turn = 0;
  const received = [];
  let cursor;
  let resumed;
  let pages = 0;
  let lastRequest;
  const query = {
    path: "unicode.txt",
    pattern: "(?=.)",
    regex: true,
    encoding: "utf16le",
    maxMatches: 1,
    contextChars: 0,
  };
  const call = (name, args) => ({
    ...answer(""),
    tool_calls: [
      {
        id: "fixture-" + turn,
        type: "function",
        function: { name, arguments: JSON.stringify(args) },
      },
    ],
  });
  const decide = ({ messages, tools }) => {
    if (!tools?.length) {
      return answer(
        JSON.stringify({
          objective: "Read files",
          constraints: [],
          keyDecisions: [],
          changedFiles: [],
          tests: [],
          unresolvedSideEffects: [],
          checkpoints: [],
          blockers: [],
          nextSteps: ["Resume reading"],
        }),
      );
    }
    if (!sentBatch) {
      sentBatch = true;
      return { ...answer(""), tool_calls: batch };
    }
    if (!turn) {
      const results = messages.filter((m) => m.role === "tool");
      assert.equal(
        results.length,
        batch.length,
        "provider lost a mixed file batch",
      );
      const calls = messages.findLast(
        (m) => m.role === "assistant",
      )?.tool_calls;
      assert.deepEqual(
        calls?.map((c) => c.function.name),
        batch.map((c) => c.function.name),
      );
      assert.equal(new Set(calls.map((c) => c.id)).size, batch.length);
      for (const [index, item] of results.entries()) {
        assert.ok(item.tool_call_id);
        assert.equal(item.tool_call_id, calls[index].id);
        const page = JSON.parse(item.content.split("\n\n[Budget ")[0]);
        assert.equal(
          page.path.split(/[\\/]/).at(-1),
          "batch-" + index + ".txt",
        );
        if (index === 2) {
          assert.ok(page.nextRead.offset > 1);
          assert.match(page.content, /^batch-2 /u);
        } else {
          assert.ok(page.hasMore && page.nextOffset > 0);
          assert.equal(page.matches[0].text, "batch-" + index);
          assert.ok(
            page.matches[0].nextRead.path.endsWith("batch-" + index + ".txt"),
          );
        }
        mixedResults++;
      }
    }
    const last = messages.findLast((m) => m.role === "tool");
    const result = last && JSON.parse(last.content.split("\n\n[Budget ")[0]);
    const retained = messages
      .filter(
        (m) =>
          m.role !== "tool" &&
          typeof m.content === "string" &&
          m.content.includes(marker),
      )
      .flatMap((m) =>
        m.content
          .split(marker)
          .slice(1)
          .flatMap((part) => JSON.parse(part.split("\n")[0])),
      )
      .find((entry) => entry.path.endsWith("source.txt"));
    // IDE sessions enable CC_TASK_WORKLOG. A pressure.log tool result can
    // mention source.txt in retainedReadContext long after its own result
    // was dropped. Check the tool's own file identity, never the whole JSON.
    const sourceMentions = messages
      .filter((m) => m.role === "tool" && m.content?.includes("source.txt"))
      .map((m) => {
        const value = JSON.parse(m.content.split("\n\n[Budget ")[0]);
        return {
          tool: m.name,
          id: m.tool_call_id,
          path: value.path?.split(/[\\/]/).at(-1),
          worklog: value.retainedReadContext?.some((hint) =>
            hint.includes("source.txt"),
          ),
        };
      });
    lastRequest = {
      turn,
      retained: retained?.nextRead?.offset ?? null,
      sourceMentions,
    };
    received.push(result);
    turn++;
    if (turn === 1) {
      for (const name of ["read_file", "search_files"]) {
        const contract = tools.find((tool) => tool.function.name === name)
          .function.parameters;
        assert.ok(contract.properties.encoding.enum.includes("utf16le"));
      }
      return call("search_files", query);
    }
    if (turn === 2)
      return call("search_files", { ...query, offset: result.nextOffset });
    if (turn === 3) return call("read_file", result.matches[0].nextRead);
    if (turn === 4)
      return call("write_file", { path: "unicode.txt", content: "overwrite" });
    if (turn === 5)
      return call("read_file", {
        path: "source.txt",
        raw: true,
        offset: 1,
        limit: 2,
      });
    if (turn === 6) cursor = result?.nextRead;
    if (resumed) return answer("Read complete.");
    // Only the compressed history may supply the next read, after the
    // original tool result has actually left the provider request.
    if (
      retained?.nextRead &&
      pages >= 10 &&
      !sourceMentions.some(({ path }) => path === "source.txt")
    ) {
      resumed = retained.nextRead;
      return call("read_file", retained.nextRead);
    }
    if (pages >= 24) return answer("Missing cursor.");
    return call("read_file", {
      path: "pressure.log",
      offset: ++pages,
      limit: 1,
      raw: true,
    });
  };
  let failure;
  const server = createServer(async (request, response) => {
    if (request.url !== "/api/chat") return response.writeHead(404).end();
    let message;
    try {
      let body = "";
      request.setEncoding("utf8");
      for await (const chunk of request) body += chunk;
      message = decide(JSON.parse(body));
    } catch (error) {
      failure ??= error;
      message = answer("Fixture stopped.");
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
        eval_count: 2,
      }) + "\n",
    );
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    prompt,
    diagnostics: () => lastRequest,
    baseUrl: "http://127.0.0.1:" + server.address().port,
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
    verify() {
      if (failure) throw failure;
      assert.equal(received[1].matches[0].offset, 0);
      assert.equal(received[1].nextOffset, 2);
      assert.equal(received[2].matches[0].offset, 2);
      assert.equal(received[3].content, "B\r\nneedle 价格\r\nlast");
      assert.equal(received[4].code, "CC_EDIT_UTF16_READ_ONLY");
      assert.equal(readFileSync(source, "utf16le"), text);
      assert.equal(cursor.offset, 3);
      assert.equal(cursor.encoding, "utf16le");
      assert.match(cursor.fileVersion, /^[0-9a-f]{8}(\.[0-9a-f]{8}){3}$/);
      assert.deepEqual(resumed, cursor, JSON.stringify(lastRequest));
      assert.equal(received.at(-1).content, "THREE😀\r\nFOUR\r");
      return {
        requests: turn + 1,
        mixedResults,
        logPages: pages,
        offsets: [0, 2],
        resumedOffset: resumed.offset,
        writeCode: received[4].code,
      };
    },
  };
}
