import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { normalizeContextItem } from "@chainlesschain/context-memory-kernel";
import {
  messagesToContextItems,
  contextItemsToMessages,
} from "../src/lib/context-memory-kernel/message-adapter.js";
import { applyReviewMutation } from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_15,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";

const spec = reviewSpecsForTaskEdition(
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_15,
).find((s) => s.taskId === "verify-09");
const owner = new URL("../src/lib/session-history-origins.js", import.meta.url);
const source = readFileSync(owner, "utf8").replaceAll("\r\n", "\n");

async function loadOwner(text) {
  const resolved = text.replace(
    /from "([^"]+)"/gu,
    (_, s) =>
      "from " +
      JSON.stringify(
        s.startsWith(".") ? new URL(s, owner).href : import.meta.resolve(s),
      ),
  );
  return import(
    "data:text/javascript;base64," + Buffer.from(resolved).toString("base64")
  );
}

const messages = [
  { role: "user", content: "first" },
  { role: "assistant", content: "reply" },
  { role: "user", content: "next" },
  { role: "assistant", content: "last" },
];
const options = { sessionId: "origin-control" };
const items = messagesToContextItems(messages, options);
const { digest, ...first } = items[0];
const changed = normalizeContextItem({
  ...first,
  sourceRef: { ...first.sourceRef, digest: items[1].sourceRef.digest },
});
const mismatched = [changed, ...items.slice(1)];

function replay(owner, outputItems, length = 2) {
  // A strict prefix rewinds the origin store. Recreate both sides from the
  // same authoritative messages before changing the one provenance digest.
  const api = owner.createSessionHistoryOrigins();
  const projected = contextItemsToMessages(outputItems, options);
  assert.deepEqual(projected, messages);
  api.snapshot(messages);
  api.compact({ messages: projected, canonical: { ...options, outputItems } });
  return api.branchPrefix(
    messages.slice(0, length),
    "a".repeat(64),
    messages.length,
  );
}

test("a strict prefix tests the cutoff, retained origins and rejection of a single source mismatch", async () => {
  const original = await loadOwner(source);
  const expected = {
    cutoff: 2,
    entries: [
      { message: messages[0], origin: { first: 0, last: 0 } },
      { message: messages[1], origin: { first: 1, last: 1 } },
    ],
  };
  assert.notEqual(changed.digest, digest);
  assert.deepEqual(replay(original, items), expected);
  assert.equal(replay(original, mismatched), null);
  assert.equal(spec.mutants.length, 4);
  for (const mutant of spec.mutants) {
    const text = applyReviewMutation(source, mutant);
    assert.equal(
      applyReviewMutation(source.replaceAll("\n", "\r\n"), mutant),
      text.replaceAll("\n", "\r\n"),
    );
    const mutated = await loadOwner(text);
    if (mutant.name === "trust-tampered-source-digest") {
      assert.deepEqual(replay(mutated, items), expected);
      assert.deepEqual(replay(mutated, mismatched), expected);
    } else {
      assert.deepEqual(replay(mutated, items, 4), replay(original, items, 4));
      assert.notDeepEqual(replay(mutated, items), expected, mutant.name);
      assert.equal(replay(mutated, mismatched), null);
    }
  }
});

test("multi-site review changes require disjoint unique anchors in the original source", () => {
  const apply = (additionalReplacements) =>
    applyReviewMutation("a bcd ef g g", {
      name: "combined",
      find: "bcd",
      replace: "later",
      additionalReplacements,
    });
  assert.equal(
    apply([
      { find: "ef", replace: "f" },
      { find: "a", replace: "expanded" },
    ]),
    "expanded later f g g",
  );
  for (const invalid of [
    [],
    null,
    [null],
    [{ find: "", replace: "ok" }],
    [{ find: "b", replace: "short" }],
    [{ find: "a b", replace: "overlap" }],
    [{ find: "g", replace: "duplicate" }],
    [{ find: "later", replace: "future" }],
    [{ find: "ef", replace: "ef" }],
    [{ find: "ef", replace: "f", extra: true }],
  ]) {
    assert.throws(
      () => apply(invalid),
      /invalid behavioral mutation|overlapping behavioral mutation|no longer has one exact match/u,
    );
  }
});
