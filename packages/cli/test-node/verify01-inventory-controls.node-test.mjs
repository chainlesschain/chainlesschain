import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  writeFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  applyReviewMutation,
  runReviewMutation,
} from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_15,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";

const spec = reviewSpecsForTaskEdition(
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_15,
).find(({ taskId }) => taskId === "verify-10");
const owner = new URL(
  "../src/lib/background-agent-supervisor.js",
  import.meta.url,
);
const moduleUrl = (source) =>
  "data:text/javascript;base64," + Buffer.from(source).toString("base64");

test("the operator restores the right module after a pass, syntax error or test failure", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "cc-review-owners-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const before = "export const count = 1;\r\n";
  const after = before.replace("1", "2");
  const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
  const primary = join(dir, "primary.js"),
    secondary = join(dir, "secondary.js");
  writeFileSync(primary, before);
  writeFileSync(secondary, before);
  const review = { sourcePath: "primary.js", expectedFiles: ["test.js"] };
  const mutation = {
    name: "other-owner",
    sourcePath: "secondary.js",
    find: "1",
    replace: "2",
  };
  for (const mode of ["ok", "syntax", "fail"]) {
    const receipt = { name: mutation.name };
    const run = () =>
      runReviewMutation(
        dir,
        review,
        mutation,
        {
          run(command) {
            assert.deepEqual(command, [
              "node",
              "--check",
              "/workspace/secondary.js",
            ]);
            assert.equal(readFileSync(primary, "utf8"), before);
            assert.equal(readFileSync(secondary, "utf8"), after);
            return { status: mode === "syntax" ? 1 : 0 };
          },
          tests(files, changed) {
            assert.equal(changed, true);
            assert.deepEqual(files, review.expectedFiles);
            if (mode === "fail") throw new Error("fixture failed");
            return "ok";
          },
        },
        receipt,
      );
    if (mode === "ok") assert.equal(run(), "ok");
    else
      assert.throws(
        run,
        mode === "syntax" ? /invalid syntax/u : /fixture failed/u,
      );
    assert.deepEqual(receipt, {
      name: mutation.name,
      sourcePath: mutation.sourcePath,
      originalSha256: digest(before),
      sourceSha256: digest(after),
    });
    for (const file of [primary, secondary])
      assert.equal(readFileSync(file, "utf8"), before);
  }
  assert.throws(
    () =>
      runReviewMutation(
        dir,
        review,
        { ...mutation, sourcePath: "../outside" },
        {},
        {},
      ),
    /exact relative file/u,
  );
});

// Load one registered change in memory, keeping the other module intact.
async function reader(name) {
  if (!name) return import(owner.href);
  const mutation = spec.mutants.find((item) => item.name === name);
  assert.ok(mutation, name);
  const target = new URL(
    "../../../" + (mutation.sourcePath ?? spec.sourcePath),
    import.meta.url,
  );
  const changed = applyReviewMutation(
    readFileSync(target, "utf8").replaceAll("\r\n", "\n"),
    mutation,
  );
  const page =
    target.href === owner.href ? changed : readFileSync(owner, "utf8");
  const source = page.replace(/from "(\.[^"]+)"/gu, (_, path) => {
    const url = new URL(path, owner);
    return `from "${url.href === target.href ? moduleUrl(changed) : url.href}"`;
  });
  return import(moduleUrl(source));
}

function isolatedReader(t) {
  const prior = process.env.CC_BACKGROUND_AGENTS_DIR;
  const dir = mkdtempSync(join(tmpdir(), "cc-inventory-control-"));
  t.after(() => {
    if (prior === undefined) delete process.env.CC_BACKGROUND_AGENTS_DIR;
    else process.env.CC_BACKGROUND_AGENTS_DIR = prior;
    rmSync(dir, { recursive: true, force: true });
  });
  return (name) => {
    process.env.CC_BACKGROUND_AGENTS_DIR = mkdtempSync(join(dir, "state-"));
    return reader(name);
  };
}

test("an equal-size update must invalidate the index before the first page rereads authority", async (t) => {
  const load = isolatedReader(t);
  for (const [name, sameSize, expectedSource] of [
    [null, true, "rebuilt"],
    ["reuse-index-after-state-update", true, "index"],
    ["reuse-inventory-by-name-and-size-alone", true, "index"],
    ["reuse-inventory-by-name-and-size-alone", false, "rebuilt"],
  ]) {
    const api = await load(name);
    const now = 1_700_000_000_000;
    const state = {
      id: "bg-update",
      startedAt: now,
      status: "running",
      heartbeatAt: now,
      launchFinalizationUncertain: true,
      turnLaunchAttempt: 0,
      turnLaunchIntent: null,
    };
    api.writeBackgroundAgentState(state, { createIfMissing: true });
    const path = api.statePath(state.id);
    utimesSync(path, 1_600_000_000, 1_600_000_000);
    const size = statSync(path).size;
    const observed = [];
    const page = () =>
      api.listBackgroundAgentsPage({
        all: true,
        now,
        persist: false,
        indexObserver: (entry) => observed.push(entry),
      });
    assert.equal(page().sessions[0].status, "running");
    assert.equal(page().sessions[0].status, "running");
    const status = sameSize ? "stopped" : "completed";
    api.writeBackgroundAgentState({ ...state, status });
    assert.equal(statSync(path).size === size, sameSize);
    assert.equal(api.readBackgroundAgentState(state.id).status, status);

    // Both stale indexes still show the current status after authority reread.
    assert.equal(page().sessions[0].status, status);
    assert.deepEqual(observed, [
      { source: "rebuilt", entryCount: 1 },
      { source: "index", entryCount: 1 },
      { source: expectedSource, entryCount: 1 },
    ]);
  }
});

test("continuation distinguishes an incomplete index from a dropped partial page entry", async (t) => {
  const load = isolatedReader(t);
  for (const [name, count, tail] of [
    [null, 3, ["bg-c"]],
    ["drop-last-cached-entry", 2, []],
    ["drop-last-partial-page-entry", 3, []],
  ]) {
    const api = await load(name);
    for (const [id, startedAt] of [
      ["bg-b", 2],
      ["bg-c", 1],
      ["bg-a", 3],
    ]) {
      api.writeBackgroundAgentState(
        { id, startedAt, status: "completed" },
        { createIfMissing: true },
      );
    }
    const observed = [];
    const options = {
      all: true,
      limit: 2,
      indexObserver: (entry) => observed.push(entry),
    };
    const first = api.listBackgroundAgentsPage(options);
    assert.deepEqual(
      first.sessions.map(({ id }) => id),
      ["bg-a", "bg-b"],
    );
    assert.ok(first.nextCursor);
    const last = api.listBackgroundAgentsPage({
      ...options,
      cursor: first.nextCursor,
    });
    assert.deepEqual(observed, [
      { source: "rebuilt", entryCount: 3 },
      { source: "index", entryCount: count },
    ]);
    assert.deepEqual(
      last.sessions.map(({ id }) => id),
      tail,
    );
    assert.equal(last.nextCursor, null);
  }
});
