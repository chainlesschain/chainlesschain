// Operator-only behavior controls. Never import or execute a candidate test.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { candidatePreflightBehaviorSpec } from "../scripts/verify01-native-candidate-preflight.mjs";
import { applyReviewMutation } from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_24,
  NATIVE_TASK_ERRATA_25,
  NATIVE_TASK_ERRATA_26,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";

const spec = (errata) =>
  reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, errata).find(
    (s) => s.taskId === "verify-08",
  );

const questions = ["question one", "reply one", "question two", "reply two"];
const load = (file) => import(pathToFileURL(path.resolve("src", file)));

async function observe() {
  const store = await load("harness/jsonl-session-store.js");
  const {
    createSessionTranscriptBranchProjection,
    readSessionTranscriptHistory,
  } = await load("lib/session-transcript-history.js");
  const { resolveSessionBranchHistory } = await load(
    "lib/session-branch-history.js",
  );
  const parent = "original",
    other = "alternative";
  for (const id of [parent, other]) {
    store.startSession(id, {});
    for (let n = 0; n < questions.length; n += 2) {
      store.appendUserMessage(id, questions[n]);
      store.appendAssistantMessage(id, questions[n + 1]);
    }
  }

  const snapshot = store.readVerifiedMessages(parent);
  const head = store.findLatestEvent(parent, null).hash;
  // The archived first-install draft retained a user message and dropped
  // its assistant reply. That boundary returns no history capability, even
  // though createBranchSession can successfully copy the same messages.
  const invalidPrefix = snapshot.slice(0, 3);
  assert.equal(snapshot[invalidPrefix.length].role, "assistant");
  const copied = store.withSessionAuthorityTransaction(parent, head, (tx) =>
    tx.readProjection(() =>
      createSessionTranscriptBranchProjection(
        parent,
        invalidPrefix,
        (history) => {
          assert.equal(history, null);
          return store.createBranchSession({
            parentSessionId: parent,
            branchSessionId: "invalid-cutoff-copy",
            parentTurnId: "selected",
            messages: invalidPrefix,
            history,
          });
        },
      ),
    ),
  );
  assert.equal(copied.created, true);
  assert.deepEqual(
    readSessionTranscriptHistory("invalid-cutoff-copy").messages.map(
      (row) => row.text,
    ),
    questions.slice(0, 3),
  );
  const children = ["left", "right", "shorter"];
  const rejected = [];
  for (const child of children) {
    const messages = snapshot.slice(0, child === "shorter" ? 2 : 4);
    const created = store.withSessionAuthorityTransaction(parent, head, (tx) =>
      tx.readProjection(() =>
        createSessionTranscriptBranchProjection(parent, messages, (history) => {
          assert.ok(resolveSessionBranchHistory(history, parent, messages));
          try {
            resolveSessionBranchHistory(history, other, messages);
            rejected.push(false);
          } catch (error) {
            assert.match(error.message, /does not match the branch/);
            rejected.push(true);
          }
          return store.createBranchSession({
            parentSessionId: parent,
            branchSessionId: child,
            parentTurnId: "selected",
            messages,
            history,
          });
        }),
      ),
    );
    assert.equal(created.created, true);
    store.appendUserMessage(child, child);
  }
  const read = (id) =>
    readSessionTranscriptHistory(id).messages.map((row) => row.text);
  assert.deepEqual(read(parent), questions);
  return { rejected, bodies: children.map(read) };
}

if (process.argv[2] === "--probe-branch") {
  process.stdout.write(JSON.stringify(await observe()));
} else {
  test("verify-08 distinguishes a strict cutoff from two complete parent histories", async (t) => {
    const previous = spec(NATIVE_TASK_ERRATA_24);
    const current = spec(NATIVE_TASK_ERRATA_25);
    assert.equal(previous.mutants.length, 3);
    assert.equal(current.mutants.length, 4);
    assert.deepEqual(current.mutants.slice(0, 3), previous.mutants);
    assert.deepEqual(spec(NATIVE_TASK_ERRATA_26), current);
    for (const errata of [
      NATIVE_TASK_ERRATA_24,
      NATIVE_TASK_ERRATA_25,
      NATIVE_TASK_ERRATA_26,
    ])
      assert.deepEqual(
        candidatePreflightBehaviorSpec(
          "verify-08",
          NATIVE_TASK_EDITION_2,
          errata,
        ).mutants,
        spec(errata).mutants,
      );

    const cli = fileURLToPath(new URL("../", import.meta.url));
    const copy = fs.mkdtempSync(path.join(cli, ".review-branch-"));
    const state = fs.mkdtempSync(path.join(tmpdir(), "cc-review-branch-"));
    t.after(() => {
      for (const folder of [state, copy])
        fs.rmSync(folder, { recursive: true, force: true });
    });
    fs.copyFileSync(
      path.join(cli, "package.json"),
      path.join(copy, "package.json"),
    );
    fs.cpSync(path.join(cli, "src"), path.join(copy, "src"), {
      recursive: true,
    });

    const complete = [
      [...questions, "left"],
      [...questions, "right"],
    ];
    const shorter = [...questions.slice(0, 2), "shorter"];
    const cutoff = "include-parent-history-beyond-cutoff";
    for (const [index, variant] of [null, ...current.mutants].entries()) {
      await t.test(variant?.name ?? "unmodified", () => {
        const file = variant?.sourcePath ?? current.sourcePath;
        assert.match(file, /^packages\/cli\/src\/lib\/[a-z-]+\.js$/u);
        const target = path.join(copy, "src", "lib", path.basename(file));
        const original = fs.readFileSync(target, "utf8");
        const envRoot = path.join(state, String(index));
        let child;
        try {
          if (variant)
            fs.writeFileSync(
              target,
              applyReviewMutation(original.replaceAll("\r\n", "\n"), variant),
            );
          child = spawnSync(
            process.execPath,
            [fileURLToPath(import.meta.url), "--probe-branch"],
            {
              cwd: copy,
              encoding: "utf8",
              timeout: 30000,
              env: {
                ...process.env,
                CHAINLESSCHAIN_HOME: path.join(envRoot, "data"),
                CHAINLESSCHAIN_SECURITY_ANCHOR_HOME: path.join(
                  envRoot,
                  "anchor",
                ),
              },
            },
          );
        } finally {
          if (variant) fs.writeFileSync(target, original);
        }
        assert.equal(child.status, 0, child.error?.message || child.stderr);
        const { rejected, bodies } = JSON.parse(child.stdout);
        // Full-parent controls reject all three prior mutations but miss a leaked suffix.
        const fullPass =
          rejected[0] &&
          rejected[1] &&
          isDeepStrictEqual(bodies.slice(0, 2), complete);
        assert.equal(fullPass, !variant || variant.name === cutoff);
        const strictPass =
          rejected[1] &&
          rejected[2] &&
          isDeepStrictEqual(bodies.slice(1), [complete[1], shorter]);
        assert.equal(strictPass, !variant);
        if (variant?.name === cutoff)
          assert.deepEqual(bodies[2], [...questions, "shorter"]);
      });
    }
  });
}
