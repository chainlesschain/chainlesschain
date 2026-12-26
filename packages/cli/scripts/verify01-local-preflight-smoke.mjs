/** Offline only. Supply an independently trusted image ID, never a tag. */
import {
  localPreflightDocker,
  reviewEnvironment,
  smokeLocalPreflight,
} from "./verify01-review-runtime.mjs";
import { inspectCandidatePreflight } from "./verify01-native-candidate-preflight.mjs";

const started = Date.now();
const deadline = started + 10 * 60_000;
const probeOnly = process.argv[2] === "--probe";
const args = process.argv.slice(probeOnly ? 3 : 2);
const imageId = args.length === 1 ? args[0] : undefined;
const capability = inspectCandidatePreflight({
  files: ["probe.test.cjs"],
  imageId,
  deadline,
});
const receipt = {
  scope: probeOnly ? "offline-preflight-capability" : "offline-preflight-smoke",
  arch: process.arch,
  ...(capability.status === "ready"
    ? {
        engineVersion:
          localPreflightDocker(
            "docker",
            ["version", "--format", "{{.Server.Version}}"],
            {
              env: reviewEnvironment(),
              timeout: 5000,
              windowsHide: true,
              encoding: "utf8",
            },
          )
            .stdout?.trim()
            .match(/^[0-9]+\.[0-9]+\.[0-9]+$/u)?.[0] ?? "unknown",
      }
    : {}),
  node: process.version,
  imagePinned: /^sha256:[a-f0-9]{64}$/u.test(imageId || ""),
  platform: process.platform,
  deliveryStatus: "unchecked",
  ...capability,
};
if (!probeOnly && capability.status === "ready") {
  try {
    Object.assign(receipt, smokeLocalPreflight(imageId, deadline));
    receipt.status = "passed";
  } catch (error) {
    receipt.status = "failed";
    receipt.reason = error.message;
  }
}
console.log(JSON.stringify({ ...receipt, elapsedMs: Date.now() - started }));
if (receipt.status !== (probeOnly ? "ready" : "passed")) process.exitCode = 1;
