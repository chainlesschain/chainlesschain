// Run from the repository root with Node. An optional first argument selects
// an isolated copy of the Electron executable matching the npm dependency.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import vue from "@vitejs/plugin-vue";
import { build } from "vite";

const require = createRequire(import.meta.url);
const executable = process.argv[2]
  ? path.resolve(process.argv[2])
  : require("electron");
const version = require("electron/package.json").version;
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "cc-tool-ipc-"));
const profile = path.join(directory, "profile");
const entry = path.join(import.meta.dirname, "renderer.mjs");

try {
  fs.mkdirSync(profile);
  await build({
    configFile: false,
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    logLevel: "error",
    plugins: [vue()],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "../../../src/renderer"),
      },
    },
    build: {
      outDir: directory,
      emptyOutDir: false,
      minify: false,
      lib: {
        entry,
        formats: ["iife"],
        name: "ToolEvents",
        fileName: () => "renderer.js",
      },
    },
  });
  fs.writeFileSync(
    path.join(directory, "index.html"),
    '<!doctype html><meta charset="utf-8"><div id="root"></div><script src="./renderer.js"></script>',
  );
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawnSync(
    executable,
    [path.join(import.meta.dirname, "main.cjs"), "--user-data-dir=" + profile],
    {
      cwd: directory,
      env,
      windowsHide: true,
      timeout: 60000,
      encoding: "utf8",
    },
  );
  if (child.error) throw child.error;
  const resultPath = path.join(directory, "result.json");
  if (child.status !== 0 || !fs.existsSync(resultPath))
    throw Error(
      `Electron exited ${child.status} ${child.signal || ""}\n${child.stdout}\n${child.stderr}`,
    );
  const report = JSON.parse(fs.readFileSync(resultPath, "utf8"));
  assert.equal(report.electron, version);
  assert.equal(report.passed, true);
  console.log(JSON.stringify(report, null, 2));
} finally {
  fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
}
