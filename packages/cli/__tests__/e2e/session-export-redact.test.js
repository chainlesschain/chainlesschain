/**
 * E2E (§8.1 export gate): `cc session export` redacts secrets from the exported
 * transcript by default — a transcript leaving the machine must fail toward
 * "no leak". `--no-redact` keeps raw values for the user's own trusted backup.
 *
 * Seeds a JSONL agent session (the `cc agent --resume` store) whose user turn
 * carries a provider token, then runs the REAL cc bin against an isolated HOME.
 */
import { describe, it, expect, afterAll } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { testHome, CLI_BIN } from "./_helpers/cli-e2e.js";

const t = testHome("session-export-redact");
afterAll(() => t.cleanup());

// A realistic OpenAI-style token (sk- + 40 chars) — matches the provider_token
// pattern and MUST NOT survive a default export.
const SECRET = "sk-abcdef0123456789abcdef0123456789abcdef01";

function seed(id) {
  // testHome sets CHAINLESSCHAIN_HOME=t.home, so JSONL sessions live directly
  // below that override instead of under a second .chainlesschain directory.
  const dir = path.join(t.home, "sessions");
  fs.mkdirSync(dir, { recursive: true });
  const lines = [
    {
      type: "session_start",
      timestamp: Date.now(),
      data: { title: "seed", provider: "ollama", model: "test" },
    },
    {
      type: "user_message",
      timestamp: Date.now(),
      data: { role: "user", content: `set OPENAI_API_KEY=${SECRET} and run` },
    },
    {
      type: "assistant_message",
      timestamp: Date.now(),
      data: { role: "assistant", content: "done" },
    },
  ];
  fs.writeFileSync(
    path.join(dir, `${id}.jsonl`),
    lines.map((l) => JSON.stringify(l)).join("\n") + "\n",
    "utf-8",
  );
}

function runExport(args) {
  return spawnSync(process.execPath, [CLI_BIN, "session", "export", ...args], {
    env: t.env(),
    // Owner-only storage deliberately rejects CHAINLESSCHAIN_HOME when it is
    // the cwd (or an ancestor): chmod-ing it could mutate a whole workspace.
    // Use the isolated workspace sibling, never the configured data root or
    // one of its ancestors, so this E2E follows the production safety contract.
    cwd: t.workspace,
    encoding: "utf-8",
  });
}

describe("cc session export secret redaction (§8.1)", () => {
  it("redacts secrets from the exported transcript by default", () => {
    seed("sid-redact");
    const r = runExport(["sid-redact"]);
    expect(r.status, `stderr: ${r.stderr}`).toBe(0);
    expect(r.stdout).not.toContain(SECRET);
    expect(r.stdout).toContain("[REDACTED]");
    // The redaction count notice goes to stderr, not into the exported file.
    expect(r.stderr).toMatch(/[Rr]edacted \d+ secret/);
  }, 60_000);

  it("keeps raw values with --no-redact", () => {
    seed("sid-raw");
    const r = runExport(["sid-raw", "--no-redact"]);
    expect(r.status, `stderr: ${r.stderr}`).toBe(0);
    expect(r.stdout).toContain(SECRET);
    expect(r.stdout).not.toContain("[REDACTED]");
  }, 60_000);
});

it("leaves an existing file intact when a saved transcript is incomplete", () => {
  seed("sid-gap");
  fs.appendFileSync(path.join(t.home, "sessions", "sid-gap.jsonl"), '{"type":');
  const target = path.join(t.workspace, "old.md");
  fs.writeFileSync(target, "original");
  const r = runExport(["sid-gap", "-o", target]);
  expect(r.status).not.toBe(0);
  expect(fs.readFileSync(target, "utf8")).toBe("original");
}, 60000);

it("explicitly exports a redacted legacy prefix only for a torn final record", () => {
  seed("sid-prefix");
  const log = path.join(t.home, "sessions", "sid-prefix.jsonl");
  fs.appendFileSync(log, '{"type":"private-tail');
  const r = runExport(["sid-prefix", "--partial"]);
  expect(r.status, r.stderr).toBe(0);
  expect(r.stdout).toContain("PARTIAL");
  expect(r.stdout).toContain("[REDACTED]");
  expect(r.stdout).not.toContain(SECRET);
  expect(r.stdout).not.toContain("private-tail");
  fs.appendFileSync(
    log,
    '\n{"type":"user_message","data":{"content":"other"}}\n',
  );
  expect(runExport(["sid-prefix", "--partial"]).status).not.toBe(0);
}, 60000);
