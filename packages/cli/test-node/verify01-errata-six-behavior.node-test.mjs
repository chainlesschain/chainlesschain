// Operator-side controls. The native archive excludes test-node/verify01-*.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyReviewMutation } from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_6,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";

const load = (file) => import(pathToFileURL(path.resolve("src", file)));

async function routing() {
  const { AgentRouter } = await load("lib/agent-router.js");
  const cli = { type: "claude", installed: true, enabled: true };
  const blocked = new AgentRouter({ backends: [cli] });
  const mixed = new AgentRouter({ backends: [cli, { type: "ollama" }] });
  const [external, api] = mixed.summary();
  assert.equal(external.installed, true);
  assert.equal(external.governanceAdmitted, false);
  return {
    "installed-cli-passes-dispatch-preflight": () =>
      assert.throws(() => blocked.assertDispatchAvailable(), {
        code: "AGENT_ROUTER_EXTERNAL_MODEL_INGRESS_UNATTESTED",
        message: /cc agent/,
      }),
    "reject-mixed-backend-preflight": () =>
      assert.doesNotThrow(() => mixed.assertDispatchAvailable()),
    "expose-blocked-cli-as-dispatchable": () =>
      assert.equal(external.dispatchable, false),
    "hide-dispatchable-api": () => assert.equal(api.dispatchable, true),
  };
}

async function branching() {
  const store = await load("harness/jsonl-session-store.js");
  const {
    createSessionTranscriptBranchProjection,
    readSessionTranscriptHistory,
  } = await load("lib/session-transcript-history.js");
  const { resolveSessionBranchHistory } = await load(
    "lib/session-branch-history.js",
  );
  const parents = ["parent-one", "parent-two"];
  const ancestor = ["opening question", "original answer"];
  const bodies = [];
  const rejected = [];
  for (const id of parents) {
    store.startSession(id, {});
    store.appendUserMessage(id, ancestor[0]);
    store.appendAssistantMessage(id, ancestor[1]);
    store.appendUserMessage(id, "outside the retained prefix");
  }
  for (const [index, child] of ["left", "right"].entries()) {
    const parent = parents[0];
    const messages = store.readVerifiedMessages(parent).slice(0, 2);
    const head = store.findLatestEvent(parent, null).hash;
    store.withSessionAuthorityTransaction(parent, head, (tx) =>
      tx.readProjection(() =>
        createSessionTranscriptBranchProjection(parent, messages, (history) => {
          assert.ok(resolveSessionBranchHistory(history, parent, messages));
          try {
            resolveSessionBranchHistory(history, parents[1], messages);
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
    store.appendUserMessage(child, "continuation " + index);
    store.appendAssistantMessage(child, "reply " + index);
    bodies.push(
      readSessionTranscriptHistory(child).messages.map((row) => row.text),
    );
  }
  return {
    "accept-history-capability-from-wrong-parent": () =>
      assert.deepEqual(rejected, [true, true]),
    "corrupt-restored-ancestor-text": () =>
      assert.deepEqual(
        bodies.map((body) => body.slice(0, 2)),
        [ancestor, ancestor],
      ),
    "hide-branch-local-messages": () =>
      assert.deepEqual(
        bodies.map((body) => body.slice(2)),
        [
          ["continuation 0", "reply 0"],
          ["continuation 1", "reply 1"],
        ],
      ),
  };
}

async function interactions() {
  const { startSession } = await load("harness/jsonl-session-store.js");
  const {
    BackgroundInteractionJournal,
    updateBackgroundInteractionJournal,
    loadBackgroundInteractionJournal,
    classifyLateBackgroundInteractionSettlement,
  } = await load("lib/background-interaction-journal.js");
  const requestId = "question",
    backgroundAgentId = "background";
  const sessions = ["session-a", "session-b"];
  const answers = ["accept", "decline"];
  const restored = [];
  const duplicates = [];
  for (const [index, sessionId] of sessions.entries()) {
    startSession(sessionId, {});
    const binding = {
      backgroundAgentId,
      sessionId,
      turnId: "turn",
      toolUseId: "tool",
      sequence: 1,
    };
    const outcome = { status: "resolved", answer: answers[index] };
    const journal = new BackgroundInteractionJournal({
      backgroundAgentId,
      sessionId,
    });
    const pending = updateBackgroundInteractionJournal(
      sessionId,
      journal,
      (draft) =>
        draft.recordPending({
          requestId,
          binding,
          payload: { kind: "question", question: "Proceed?" },
        }),
    );
    assert.equal(pending.journal.pending().length, 1);
    const settled = updateBackgroundInteractionJournal(
      sessionId,
      pending.journal,
      (draft) => draft.settle(requestId, binding, outcome),
    );
    restored.push({ binding, outcome, snapshot: settled.journal.toJSON() });
  }
  for (const row of restored) {
    row.journal = loadBackgroundInteractionJournal(
      row.binding.sessionId,
      backgroundAgentId,
    );
    assert.equal(row.journal.get(requestId).status, "resolved");
    duplicates.push(
      classifyLateBackgroundInteractionSettlement(
        row.journal,
        requestId,
        row.binding,
        row.outcome,
      ),
    );
  }
  return {
    "recover-same-question-from-other-session": () =>
      assert.throws(
        () =>
          BackgroundInteractionJournal.fromJSON(restored[0].snapshot, {
            expectedSessionId: sessions[1],
          }),
        { code: "INTERACTION_JOURNAL_CORRUPT" },
      ),
    "expose-completed-records-as-pending": () =>
      assert.deepEqual(
        restored.map(({ journal }) => journal.pending()),
        [[], []],
      ),
    "lose-restored-answer": () =>
      assert.deepEqual(
        restored.map(({ journal }) => journal.get(requestId).settlement.answer),
        answers,
      ),
    "deliver-duplicate-terminal-reply": () => {
      for (const result of duplicates)
        assert.deepEqual(result, {
          accepted: true,
          duplicate: true,
          delivered: false,
        });
    },
  };
}

const probes = {
  "verify-05": routing,
  "verify-08": branching,
  "verify-11": interactions,
};
if (process.argv[2] === "--probe") {
  const controls = await probes[process.argv[3]]();
  const failed = [];
  for (const [name, check] of Object.entries(controls)) {
    try {
      check();
    } catch (error) {
      if (!(error instanceof assert.AssertionError)) throw error;
      failed.push(name);
    }
  }
  process.stdout.write(JSON.stringify(failed));
} else {
  test("errata six detects each regression independently through public operations", async (t) => {
    const cli = fileURLToPath(new URL("../", import.meta.url));
    const root = fs.mkdtempSync(path.join(cli, ".review-six-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.copyFileSync(
      path.join(cli, "package.json"),
      path.join(root, "package.json"),
    );
    fs.cpSync(path.join(cli, "src"), path.join(root, "src"), {
      recursive: true,
    });
    const specs = reviewSpecsForTaskEdition(
      NATIVE_TASK_EDITION_2,
      NATIVE_TASK_ERRATA_6,
    );
    const legacy = reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2);
    for (const [id, count] of Object.entries({
      "verify-05": 4,
      "verify-08": 3,
      "verify-11": 4,
    })) {
      const spec = specs.find((s) => s.taskId === id);
      const previous = legacy.find((s) => s.taskId === id);
      assert.deepEqual(
        spec.mutants.slice(0, previous.mutants.length),
        previous.mutants,
      );
      assert.equal(spec.mutants.length, count);
      assert.match(spec.sourcePath, /^packages\/cli\/src\/lib\/[a-z-]+\.js$/);
      const target = path.join(
        root,
        "src",
        "lib",
        path.basename(spec.sourcePath),
      );
      const source = fs.readFileSync(target, "utf8").replaceAll("\r\n", "\n");
      for (const variant of [null, ...spec.mutants]) {
        await t.test(id + " " + (variant?.name ?? "clean"), () => {
          fs.writeFileSync(
            target,
            variant ? applyReviewMutation(source, variant) : source,
          );
          const home = fs.mkdtempSync(path.join(tmpdir(), "cc-six-session-"));
          t.after(() => fs.rmSync(home, { recursive: true, force: true }));
          const child = spawnSync(
            process.execPath,
            [fileURLToPath(import.meta.url), "--probe", id],
            {
              cwd: root,
              encoding: "utf8",
              timeout: 30000,
              env: {
                ...process.env,
                CHAINLESSCHAIN_HOME: path.join(home, "data"),
                CHAINLESSCHAIN_SECURITY_ANCHOR_HOME: path.join(home, "anchor"),
              },
            },
          );
          assert.equal(child.status, 0, child.error?.message || child.stderr);
          // Any unrelated assertion, setup or import failure invalidates the probe.
          // A new regression must leave every historical observation intact.
          assert.deepEqual(
            JSON.parse(child.stdout),
            variant ? [variant.name] : [],
          );
        });
      }
      fs.writeFileSync(target, source);
    }
  });
}
