/** Offline only. Supply an independently trusted image ID, never a tag. */
import { inspectCandidatePreflight } from "./verify01-native-candidate-preflight.mjs";
import { smokeLocalPreflight } from "./verify01-review-runtime.mjs";

const started = Date.now();
const deadline = started + 10 * 60_000;
const imageId = process.argv.length === 3 ? process.argv[2] : undefined;
const capability = inspectCandidatePreflight({
  files: ["probe.test.cjs"],
  imageId,
  deadline,
});
const receipt = {
  scope: "offline-preflight-smoke",
  platform: process.platform,
  deliveryStatus: "unchecked",
  ...capability,
};
if (capability.status === "ready") {
  try {
    Object.assign(receipt, smokeLocalPreflight(imageId, deadline));
    receipt.status = "passed";
  } catch (error) {
    receipt.status = "failed";
    receipt.reason = error.message;
  }
}
console.log(JSON.stringify({ ...receipt, elapsedMs: Date.now() - started }));
if (receipt.status !== "passed") process.exitCode = 1;
