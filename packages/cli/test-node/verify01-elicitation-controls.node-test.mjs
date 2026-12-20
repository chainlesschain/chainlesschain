import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { Window } from "happy-dom";
import { candidatePreflightBehaviorSpec } from "../scripts/verify01-native-candidate-preflight.mjs";
import { applyReviewMutation } from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_24,
  NATIVE_TASK_ERRATA_25,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";

const require = createRequire(import.meta.url);
const {
  questionFields,
} = require("../../vscode-extension/src/chat/question-draft-contract.js");
const schema = {
  type: "object",
  properties: {
    color: { type: "string", enum: ["blue", "green"] },
    visible: { type: "boolean" },
  },
};
const spec = (errata) =>
  reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, errata).find(
    (s) => s.taskId === "verify-28",
  );
const current = spec(NATIVE_TASK_ERRATA_25);

// Use disposable copies of both production owners. No candidate code is loaded.
function owners(dir, mutant) {
  const renderer = "packages/vscode-extension/src/chat/elicitation-form.js";
  writeFileSync(join(dir, "package.json"), '{"type":"commonjs"}');
  function copy(file) {
    const source = readFileSync(
      new URL("../../../" + file, import.meta.url),
      "utf8",
    );
    const path = join(dir, file);
    mkdirSync(dirname(path), { recursive: true });
    const selected =
      mutant && (mutant.sourcePath ?? current.sourcePath) === file;
    writeFileSync(
      path,
      selected ? applyReviewMutation(source, mutant) : source,
    );
    return path;
  }
  copy("packages/vscode-extension/src/vendor/elicitation-schema/index.js");
  return { ...require(copy(current.sourcePath)), ...require(copy(renderer)) };
}

function observe(api, selected, manual = false) {
  const window = new Window();
  try {
    const { document } = window;
    const card = document.createElement("section");
    const actions = document.createElement("div");
    const message = {
      questionInstance: "fixture",
      questionState: "draft",
      elicitation: true,
      requestedSchema: schema,
    };
    message.draftFields = questionFields(message);
    const posted = [];
    const forms = api.createQuestionForms({
      document,
      vscode: { postMessage: (m) => posted.push(m) },
    });
    const submit = (answer) => forms.submit(card, message, "answer", answer);
    const view = api.renderElicitationForm({
      document,
      container: card,
      actions,
      schema,
      onSubmit: submit,
    });
    assert(view.rendered);
    card.appendChild(actions);
    forms.attach(card, message);
    const select = card.querySelector("select");
    const toggle = card.querySelector("input");
    toggle.checked = true;
    if (selected) select.value = "green";
    select.dispatchEvent(new window.Event("change"));
    forms.receive({
      ...message,
      kind: "questionDraftSnapshot",
      state: "draft",
      fields: [{ key: message.draftFields[0].key, value: "blue" }],
    });
    if (manual)
      submit(selected ? { color: "green", visible: true } : { visible: true });
    else view.submit.click();
    assert.equal(posted.length, 1);
    return { draft: posted[0].fields[0].value, answer: posted[0].answer };
  } finally {
    window.close();
  }
}

test("verify-28 covers production submission independently of draft capture and delayed restoration", (t) => {
  const previous = spec(NATIVE_TASK_ERRATA_24);
  assert.equal(previous.mutants.length, 1);
  assert.equal(current.mutants.length, 3);
  assert.deepEqual(current.mutants[0], previous.mutants[0]);
  for (const errata of [NATIVE_TASK_ERRATA_24, NATIVE_TASK_ERRATA_25])
    assert.deepEqual(
      candidatePreflightBehaviorSpec("verify-28", NATIVE_TASK_EDITION_2, errata)
        .mutants,
      spec(errata).mutants,
    );
  const root = mkdtempSync(join(tmpdir(), "cc-form-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [original, late, retain, drop] = [null, ...current.mutants].map(
    (control) => owners(mkdtempSync(join(root, "case-")), control),
  );
  const empty = { draft: "", answer: { visible: true } };
  const chosen = { draft: "green", answer: { color: "green", visible: true } };
  assert.deepEqual(observe(original, false), empty);
  assert.deepEqual(observe(original, true), chosen);
  assert.equal(observe(late, true).draft, "blue");
  assert.deepEqual(observe(retain, true), chosen);
  assert.deepEqual(observe(drop, false), empty);
  assert.deepEqual(observe(retain, false), {
    draft: "",
    answer: { color: "", visible: true },
  });
  assert.deepEqual(observe(drop, true), {
    draft: "green",
    answer: { visible: true },
  });
  // A prebuilt answer detects only the original late-snapshot control.
  assert.equal(observe(late, true, true).draft, "blue");
  for (const api of [original, retain, drop]) {
    assert.deepEqual(observe(api, false, true), empty);
    assert.deepEqual(observe(api, true, true), chosen);
  }
});
