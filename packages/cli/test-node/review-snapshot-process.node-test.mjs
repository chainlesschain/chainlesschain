import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, execFile } from "node:child_process";
import http from "node:http";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import test from "node:test";
test(
  "snapshot CLI uses one frozen revision throughout provider and read_file dispatch",
  { timeout: 60000 },
  async () => {
    const root = fs.realpathSync(os.tmpdir()),
      base = fs.mkdtempSync(path.join(root, "cc-cli-probe-")),
      cwd = path.join(base, "test");
    fs.mkdirSync(cwd);
    const put = (file, str) => fs.writeFileSync(path.join(cwd, file), str);
    const git = (...args) =>
      execFileSync("git", args, {
        cwd,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    const cli = fileURLToPath(
      new URL("../bin/chainlesschain.js", import.meta.url),
    );
    let calls = 0,
      page;
    const requests = [];
    const server = http.createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      const obj = JSON.parse(body);
      const txt = JSON.stringify(obj.messages);
      requests.push({ tools: obj.tools?.map((t) => t.function?.name), txt });
      calls++;
      const tool = obj.messages.some((m) => m.role === "tool");
      if (tool)
        page = JSON.parse(obj.messages.find((m) => m.role === "tool").content);
      const check = txt.includes("SKEPTICAL");
      const content = JSON.stringify(
        check
          ? { reproduced: true, confidence: 0.99, reason: "fixture" }
          : [
              {
                path: "a.js",
                line: 1,
                title: "one",
                body: "Issue",
                severity: "High",
              },
            ],
      );
      const message =
        check && !tool
          ? {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  id: "read-test",
                  type: "function",
                  function: { name: "read_file", arguments: '{"path":"a.js"}' },
                },
              ],
            }
          : { role: "assistant", content };
      const reply = {
        id: "reply" + calls,
        object: "chat.completion",
        model: "sample",
        choices: [
          {
            index: 0,
            finish_reason: message.tool_calls ? "tool_calls" : "stop",
            message,
          },
        ],
        usage: { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110 },
      };
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(reply));
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    try {
      git("init", "-q");
      put("a.js", "const n = 1;\n");
      git("add", "a.js");
      git(
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-qm",
        "base",
      );
      put("a.js", "const n = 2;\n");
      git("add", "a.js");
      put("a.js", "const n = 3;\n");
      const env = {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        TEMP: os.tmpdir(),
        TMP: os.tmpdir(),
        HOME: base,
        USERPROFILE: base,
        CHAINLESSCHAIN_HOME: path.join(base, ".chainlesschain"),
        OPENAI_API_KEY: "fixture",
        CC_HOME: path.join(base, ".chainlesschain"),
      };
      const args = [
        cli,
        "review",
        "--snapshot-json",
        "--staged",
        "--paths=a.js",
        "--provider=openai",
        "--model=sample",
        "--base-url=http://127.0.0.1:" + server.address().port + "/v1",
        "--api-key=fixture",
        "--max-turns=3",
      ];
      const result = await promisify(execFile)(process.execPath, args, {
        cwd,
        env,
        timeout: 45000,
      });
      const report = JSON.parse(result.stdout);
      assert.equal(report.complete, true);
      assert.equal(report.snapshot.right, "index");
      assert.equal(report.findings[0].anchor.anchorLine, "const n = 2;");
      assert.equal(report.findings[0].verified, true);
      assert.equal(calls, 6);
      for (const { tools, txt } of requests) {
        assert.deepEqual(tools, ["read_file"]);
        assert.ok(txt.includes("const n = 2;"));
        assert.ok(!txt.includes("const n = 3;"));
      }
      assert.equal(page.content.trim(), "const n = 2;");
      assert.equal(page.fileVersion, report.snapshot.id);
      assert.equal(
        fs.readFileSync(path.join(cwd, "a.js"), "utf8"),
        "const n = 3;\n",
      );
    } finally {
      server.close();
      if (
        path.dirname(base) === root &&
        path.basename(base).startsWith("cc-cli-probe-")
      )
        fs.rmSync(base, { recursive: true, force: true });
    }
  },
);
