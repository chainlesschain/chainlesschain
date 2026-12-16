import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_16,
  NATIVE_TASK_ERRATA_17,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";
import {
  applyReviewMutation,
  parseReviewTests,
} from "../scripts/verify01-review-runtime.mjs";

const require = createRequire(import.meta.url);
const spec = (errata) =>
  reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, errata).find(
    (item) => item.taskId === "verify-16",
  );
const current = spec(NATIVE_TASK_ERRATA_17);
const [identity, drop, reuse] = current.mutants;

function fixture(t, change) {
  const cwd = fs.mkdtempSync(join(tmpdir(), "verify01-settings-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  fs.mkdirSync(join(cwd, ".git"));
  for (const file of [
    "settings-source-observation.cjs",
    "settings-loader.cjs",
    "project-root.cjs",
  ]) {
    const source = fs.readFileSync(
      new URL("../src/lib/" + file, import.meta.url),
      "utf8",
    );
    const target = change && (change.sourcePath ?? current.sourcePath);
    fs.writeFileSync(
      join(cwd, file),
      target === "packages/cli/src/lib/" + file
        ? applyReviewMutation(source, change)
        : source,
    );
  }
  return {
    cwd,
    file: join(cwd, "user.json"),
    ...require(join(cwd, "settings-source-observation.cjs")),
    ...require(join(cwd, "settings-loader.cjs")),
  };
}

test("errata 17 keeps the opened-file identity control and requires an assertion", (t) => {
  assert.deepEqual(
    { ...current, mutants: [identity] },
    spec(NATIVE_TASK_ERRATA_16),
  );
  assert.equal(current.mutants.length, 3);
  for (const change of [null, identity]) {
    const { file, observeSettingsSource } = fixture(t, change);
    fs.writeFileSync(file, "{}");
    fs.writeFileSync(file + ".new", "{}");
    let swapped = false;
    const observe = () =>
      observeSettingsSource(file, {
        fs: {
          ...fs,
          readSync(...args) {
            const count = fs.readSync(...args);
            if (count && !swapped) {
              fs.renameSync(file, file + ".old");
              fs.renameSync(file + ".new", file);
              swapped = true;
            }
            return count;
          },
        },
      });
    const check = () =>
      assert.throws(observe, { code: "CC_SETTINGS_SOURCE_CHANGED" });
    if (!change) check();
    else {
      const result = (message) =>
        parseReviewTests(
          {
            status: 1,
            stdout: JSON.stringify({
              success: false,
              numTotalTests: 1,
              numFailedTests: 1,
              numPendingTests: 0,
              testResults: [
                {
                  assertionResults: [
                    { status: "failed", failureMessages: [message] },
                  ],
                },
              ],
            }),
          },
          { mutant: true },
        );
      assert.throws(check, (err) => {
        assert.equal(err.code, "ERR_ASSERTION");
        assert.equal(result(err.stack).failed, 1);
        return true;
      });
      assert.throws(
        () => result(new Error("expected source observation error").stack),
        (err) => err.diagnostics?.outcome === "non_assertion_failure",
      );
    }
    assert.equal(swapped, true);
  }
});

test("the two permission controls independently catch lost and stale allow rules", (t) => {
  for (const change of [null, drop, reuse]) {
    const { cwd, file, inspectSettingsSources, projectSettingsObservation } =
      fixture(t, change);
    const rule = "Read(notes)";
    const inspect = () =>
      inspectSettingsSources({
        cwd,
        userSettingsFile: file,
        managedSettingsFile: join(cwd, "managed.json"),
      });
    fs.writeFileSync(file, JSON.stringify({ permissions: { allow: [rule] } }));
    const before = inspect();
    const granted = projectSettingsObservation(before).rules.allow;
    assert.deepEqual(before.sources[0].settings.permissions.allow, [rule]);
    fs.unlinkSync(file);
    const after = inspect();
    assert.equal(after.sources[0].exists, false);
    const removed = projectSettingsObservation(after).rules.allow;
    const positive = () => assert.deepEqual(granted, [rule]);
    const negative = () => assert.deepEqual(removed, []);
    if (change === drop) assert.throws(positive, assert.AssertionError);
    else positive();
    if (change === reuse) assert.throws(negative, assert.AssertionError);
    else negative();
    fs.writeFileSync(file, "{");
    assert.throws(inspect, { code: "CC_SETTINGS_SOURCE_INVALID" });
  }
});
