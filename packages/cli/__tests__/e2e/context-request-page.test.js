import { expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { testHome, CLI_BIN } from "./_helpers/cli-e2e.js";

it("pages recorded usage through the CLI without exposing provider details", () => {
  const t = testHome("context-requests");
  try {
    const dir = path.join(t.home, "sessions");
    fs.mkdirSync(dir, { recursive: true });
    const events = Array.from({ length: 11 }, (_, i) => ({
      type: "model_usage_unknown",
      timestamp: Date.now(),
      data: { callId: "internal-id-" + i, error: "private-provider-message" },
    }));
    fs.writeFileSync(
      path.join(dir, "page-test.jsonl"),
      events.map((e) => JSON.stringify(e)).join("\n") + "\n",
    );
    const result = spawnSync(
      process.execPath,
      [CLI_BIN, "context", "page-test", "--request-page", "2", "--json"],
      { cwd: t.workspace, env: t.env(), encoding: "utf8", timeout: 30000 },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).not.toMatch(/private-provider-message|internal-id-/);
    expect(JSON.parse(result.stdout)).toMatchObject({
      page: 2,
      total: 11,
      nextPage: null,
      items: [{ ordinal: 11 }],
    });
  } finally {
    t.cleanup();
  }
}, 60000);
