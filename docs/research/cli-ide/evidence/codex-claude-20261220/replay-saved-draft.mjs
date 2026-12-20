// Replay saved bytes and request counters only. The mock operator never runs a draft.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const baseline = process.argv[4] === "--baseline";
const prior = baseline || process.argv[4] === "--prior";
for (const sample of ["first-run-linux-jetbrains", "verify-06"]) {
  const firstRun = sample.startsWith("first-run-");
  const artifact =
    "verify01-native-delivery-linux-jetbrains-" +
    sample +
    "-5a02f7c7ee2608d48d3ee9a5c9e43f280f483b27";
  const base =
    process.argv[2] ?? ".tmp/cc-finish-20261220/delivery-50565777962";
  const lib = pathToFileURL(
    path.resolve(process.argv[3] ?? "packages/cli", "src/lib") + path.sep,
  );
  const { createNativeDeliveryRecovery } = await import(
    new URL("native-delivery-recovery.js", lib)
  );
  const { createNativeRequestPublisher } = await import(
    new URL("native-request-budget.js", lib)
  );
  const raw = fs.readFileSync(
    path.join(base, artifact, sample, "model-stream.ndjson"),
  );
  const digest = (bytes) =>
    "sha256:" + createHash("sha256").update(bytes).digest("hex");
  assert.equal(
    digest(raw),
    firstRun
      ? "sha256:e31db106959034f6a17e2328a2202edc989bbe85e25e9f591e07a8cb6bf84a70"
      : "sha256:e7898719d4fb4b1eb5dc88a1bc1f260815fcdb7a5d2c30e6eb5203f1dd0f633c",
  );
  const events = raw
    .toString("utf8")
    .trim()
    .split(/\r?\n/u)
    .map((line) => JSON.parse(line));
  const file = "packages/cli/__tests__/verify-followup-06.test.js";
  const observations = new Map(
    events
      .filter((e) => e.type === "native_delivery_recovery" && e.files?.length)
      .map((e) => [e.physicalRequestsStarted, e.files[0].digest]),
  );
  const saves = new Map();
  let draft = "// Non-answer placeholder.\n";
  if (firstRun) assert.equal(digest(draft), observations.get(42));
  let turns = 0;
  for (const e of events) {
    if (e.type === "model_response_summary") turns++;
    if (e.type !== "tool_use" || !["write_file", "edit_file"].includes(e.tool))
      continue;
    assert.equal(e.args.path, file);
    draft =
      e.tool === "write_file"
        ? e.args.content
        : draft.replace(e.args.old_string, () => e.args.new_string);
    saves.set(turns, draft);
  }
  assert.equal(turns, 72);
  assert.deepEqual(
    [...saves.keys()],
    firstRun ? [43, 69, 71] : [22, 26, 29, 31, 41, 61, 67, 71],
  );
  for (const [turn, observed] of firstRun
    ? [
        [43, 43],
        [69, 70],
        [71, 71],
      ]
    : [
        [22, 22],
        [61, 66],
        [67, 70],
        [71, 71],
      ])
    assert.equal(digest(saves.get(turn)), observations.get(observed));

  for (const entry of ["cli", "vscode", "jetbrains"]) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-draft-replay-"));
    const cwd = path.join(root, "workspace");
    const box = path.join(root, "mailbox");
    const target = path.join(cwd, file);
    const checks = [];
    let timer;
    try {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, "// Non-answer placeholder.\n");
      const slots = ["", "final-1", "final-2"];
      for (const slot of slots) fs.mkdirSync(path.join(box, slot));
      const meter = createNativeRequestPublisher(root, sample, 72);
      const recovery = await createNativeDeliveryRecovery(
        {
          cwd,
          hermeticExecution: true,
          exactToolNames: true,
          fileMutationScope: { allowedPaths: [file] },
        },
        {
          CC_VERIFY01_RECOVERY_ENTRY: entry,
          CC_VERIFY01_RECOVERY_POLICY: "native-delivery-recovery-v8",
          CC_VERIFY01_CHECK_SAVED_DRAFT: "1",
          CC_VERIFY01_CANDIDATE_PREFLIGHT_DIR: box,
          CC_VERIFY01_REQUEST_BUDGET: JSON.stringify(meter.binding),
        },
      );
      let current = 42;
      timer = setInterval(() => {
        for (const slot of slots) {
          const request = path.join(box, slot, "request.json");
          const response = path.join(box, slot, "response.json");
          if (!fs.existsSync(request) || fs.existsSync(response)) continue;
          const { id, files } = JSON.parse(fs.readFileSync(request, "utf8"));
          checks.push([current, slot, files[0].digest]);
          const issue =
            !firstRun && slot
              ? events.find(
                  (e) =>
                    e.type === "native_delivery_recovery" &&
                    e.issues?.length &&
                    e.files?.[0]?.digest === files[0].digest,
                )?.issues[0]
              : null;
          if (!firstRun && slot) assert.ok(issue);
          fs.writeFileSync(
            response,
            JSON.stringify(
              issue
                ? { id, status: "candidate-failed", ...issue }
                : { id, status: "passed" },
            ),
            {
              flag: "wx",
            },
          );
        }
      }, 10);
      if (firstRun) {
        meter.publish(current);
        assert.equal(
          (await recovery.continuation(30)).kind,
          "unchanged-delivery-continuation",
        );
      }
      const feedback = [];
      for (current of [...new Set([...saves.keys(), 66, 70])].sort(
        (a, b) => a - b,
      )) {
        meter.publish(current);
        if (saves.has(current)) fs.writeFileSync(target, saves.get(current));
        const checkpoint = await recovery.checkpoint(
          72 - current,
          saves.has(current) ? 0 : 1,
          saves.has(current),
        );
        if (checkpoint?.issues)
          feedback.push([current + 1, checkpoint.issues[0].line]);
      }
      console.log(
        JSON.stringify({
          entry,
          sample,
          mockOperator: true,
          checkTurns: checks.map((c) => c[0]),
          feedback,
        }),
      );
      assert.deepEqual(
        checks,
        !firstRun
          ? [
              [22, "", observations.get(22)],
              [prior ? 70 : 67, "final-1", observations.get(70)],
              [71, "final-2", observations.get(71)],
            ]
          : baseline
            ? []
            : [
                [43, "", observations.get(43)],
                [prior ? 70 : 69, "final-1", observations.get(70)],
                [71, "final-2", observations.get(71)],
              ],
      );
      if (!firstRun)
        assert.deepEqual(feedback, [
          [prior ? 71 : 68, 46],
          [72, 65],
        ]);
    } finally {
      clearInterval(timer);
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
}
