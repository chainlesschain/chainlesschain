import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { crc32, deflateSync } from "node:zlib";
import { inspectImageBudget } from "../../vscode-extension/src/chat/image-decode-budget.js";
import {
  applyReviewMutation,
  parseReviewTests,
} from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_14,
  NATIVE_TASK_ERRATA_15,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";

const owner = new URL(
  "../../vscode-extension/src/chat/image-decode-budget.js",
  import.meta.url,
);
const source = readFileSync(owner, "utf8").replaceAll("\r\n", "\n");

// Only the repository's dependency-free container inspector runs in memory.
function changedInspector(name, errata = NATIVE_TASK_ERRATA_15) {
  const spec = reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, errata).find(
    ({ taskId }) => taskId === "verify-30",
  );
  const mutant = spec.mutants.find((item) => item.name === name);
  assert.ok(mutant, name);
  const module = { exports: {} };
  runInNewContext(applyReviewMutation(source, mutant), {
    module,
    Uint8Array,
    DataView,
  });
  return (bytes) => ({ ...module.exports.inspectImageBudget(bytes) });
}

function chunk(type, data) {
  const bytes = Buffer.alloc(12 + data.length);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4, 4, "ascii");
  data.copy(bytes, 8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
  return bytes;
}

function apng(width, height, frames, extraCanvases) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8-bit grayscale, one filter byte per scanline.
  const animation = Buffer.alloc(8);
  animation.writeUInt32BE(frames);
  const parts = [
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("acTL", animation),
  ];
  const pixels = [0, 255].map((shade) => {
    const rows = Buffer.alloc((width + 1) * height, shade);
    for (let i = 0; i < rows.length; i += width + 1) rows[i] = 0;
    return deflateSync(rows);
  });
  // IDAT before the first fcTL is the standalone fallback. Otherwise it
  // supplies the first animation frame. Only fcTL and fdAT use sequence IDs.
  if (extraCanvases) parts.push(chunk("IDAT", pixels[1]));
  let sequence = 0;
  for (let i = 0; i < frames; i++) {
    const control = Buffer.alloc(26);
    control.writeUInt32BE(sequence++);
    control.writeUInt32BE(width, 4);
    control.writeUInt32BE(height, 8);
    control.writeUInt16BE(1, 20);
    control.writeUInt16BE(10, 22);
    parts.push(chunk("fcTL", control));
    if (i === 0 && !extraCanvases) {
      parts.push(chunk("IDAT", pixels[0]));
    } else {
      const data = Buffer.alloc(4 + pixels[i % 2].length);
      data.writeUInt32BE(sequence++);
      pixels[i % 2].copy(data, 4);
      parts.push(chunk("fdAT", data));
    }
  }
  parts.push(chunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(parts);
}

// Feed the error from the actual assertion through the reviewer's strict
// distinction between a behavioral failure and an unexpected program error.
function reviewFailure(check) {
  let failure;
  try {
    check();
  } catch (error) {
    failure = error;
  }
  assert.ok(failure);
  const result = { status: "failed", failureMessages: [failure.stack] };
  return parseReviewTests(
    {
      status: 1,
      stdout: JSON.stringify({
        success: false,
        numTotalTests: 1,
        numFailedTests: 1,
        numPendingTests: 0,
        numPassedTests: 0,
        testResults: [{ assertionResults: [result] }],
      }),
    },
    { mutant: true },
  );
}

test("a direct APNG metadata assertion reaches the v15 frame-count fault", () => {
  const image = apng(3, 2, 3, 1);
  const expected = {
    format: "png",
    width: 3,
    height: 2,
    frames: 3,
    extraCanvases: 1,
    decodedPixels: 24,
  };
  const check = (inspect) => assert.deepEqual(inspect(image), expected);
  check(inspectImageBudget);
  const old = changedInspector(
    "collapse-animation-frame-count-and-cumulative-budget",
    NATIVE_TASK_ERRATA_14,
  );
  assert.throws(() => check(old), {
    name: "Error",
    message: "Incomplete PNG image or animation",
  });
  assert.throws(
    () => reviewFailure(() => check(old)),
    /must include an assertion/,
  );
  const changed = changedInspector("collapse-reported-animation-frame-count");
  assert.deepEqual(changed(image), { ...expected, frames: 1 });
  assert.equal(reviewFailure(() => check(changed)).failed, 1);
});

for (const extraCanvases of [0, 1]) {
  const layout = extraCanvases ? "with fallback" : "without fallback";
  const message = extraCanvases
    ? "Animation and fallback exceed 200 frames or 40 million decoded canvas pixels"
    : "Animation exceeds 200 frames or 40 million decoded canvas pixels";

  test("only the returned fallback count changes " + layout, () => {
    const changed = changedInspector(
      "invert-reported-animation-fallback-count",
    );
    const single = apng(2, 1, 1, 0);
    assert.deepEqual(changed(single), inspectImageBudget(single));
    for (const [width, height, count] of [
      [2, 1, 200],
      [1000, 1000, 40],
    ]) {
      const frames = count - extraCanvases;
      const at = apng(width, height, frames, extraCanvases);
      const over = apng(width, height, frames + 1, extraCanvases);
      const original = inspectImageBudget(at);
      assert.equal(original.extraCanvases, extraCanvases);
      assert.deepEqual(changed(at), {
        ...original,
        extraCanvases: 1 - extraCanvases,
      });
      assert.throws(() => changed(over), { message });
    }
  });

  test("APNG frame admission and reported count " + layout, () => {
    const relaxed = changedInspector("admit-one-extra-animation-canvas");
    const undercount = changedInspector("undercount-frames-at-canvas-limit");
    const make = (count) => apng(2, 1, count - extraCanvases, extraCanvases);
    const expected = (count) => ({
      format: "png",
      width: 2,
      height: 1,
      frames: count - extraCanvases,
      extraCanvases,
      decodedPixels: count * 2,
    });
    const below = make(199);
    const at = make(200);
    const over = make(201);
    assert.deepEqual(inspectImageBudget(below), expected(199));
    assert.deepEqual(inspectImageBudget(at), expected(200));
    assert.throws(() => inspectImageBudget(over), { message });
    assert.deepEqual(undercount(below), expected(199));
    assert.deepEqual(undercount(at), {
      ...expected(200),
      frames: 199 - extraCanvases,
    });
    assert.throws(() => undercount(over), { message });
    assert.deepEqual(relaxed(at), expected(200));
    assert.deepEqual(relaxed(over), expected(201));
    assert.throws(() => relaxed(make(202)), { message });
    assert.throws(
      () => changedInspector("ignore-animation-fallback-pixels")(over),
      { message },
    );
  });

  test("APNG cumulative pixel admission and reported count " + layout, () => {
    const ignoreFallback = changedInspector("ignore-animation-fallback-pixels");
    const undercount = changedInspector("undercount-pixels-at-decoded-limit");
    const make = (count) =>
      apng(1000, 1000, count - extraCanvases, extraCanvases);
    const expected = (count) => ({
      format: "png",
      width: 1000,
      height: 1000,
      frames: count - extraCanvases,
      extraCanvases,
      decodedPixels: count * 1_000_000,
    });
    const below = make(39);
    const at = make(40);
    const over = make(41);
    assert.deepEqual(inspectImageBudget(below), expected(39));
    assert.deepEqual(inspectImageBudget(at), expected(40));
    assert.throws(() => inspectImageBudget(over), { message });
    assert.deepEqual(undercount(below), expected(39));
    assert.deepEqual(undercount(at), {
      ...expected(40),
      decodedPixels: 39_999_999,
    });
    assert.throws(() => undercount(over), { message });
    assert.deepEqual(ignoreFallback(at), expected(40));
    if (extraCanvases) assert.deepEqual(ignoreFallback(over), expected(41));
    else assert.throws(() => ignoreFallback(over), { message });
    assert.throws(
      () => changedInspector("admit-one-extra-animation-canvas")(over),
      { message },
    );
  });
}
