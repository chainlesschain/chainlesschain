import {
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign,
  verify,
} from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const NATIVE_REQUEST_BUDGET_ENV = "CC_VERIFY01_REQUEST_BUDGET";

// The operator launches exactly one broker per sample. Its private mailbox is
// outside the workspace. Only the public verification key crosses into the IDE.
function message({ taskId, maximum }, started) {
  return Buffer.from(JSON.stringify([taskId, maximum, started]));
}

export function createNativeRequestPublisher(root, taskId, maximum) {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const binding = {
    file: path.join(root, "request-budget-" + randomBytes(16).toString("hex")),
    publicKey: publicKey
      .export({ format: "der", type: "spki" })
      .toString("base64"),
    taskId,
    maximum,
  };
  function publish(started) {
    const snapshot = {
      taskId,
      maximum,
      started,
      signature: sign(null, message(binding, started), privateKey).toString(
        "base64",
      ),
    };
    const pending = binding.file + ".tmp";
    fs.writeFileSync(pending, JSON.stringify(snapshot), {
      mode: 0o600,
      flag: "wx",
    });
    fs.renameSync(pending, binding.file);
  }
  return { binding, publish };
}

/** A missing or invalid receipt is unknown. A confirmed zero is terminal. */
export function nativeRequestReader(cwd, environment) {
  let binding;
  let publicKey;
  try {
    binding = JSON.parse(environment[NATIVE_REQUEST_BUDGET_ENV]);
    if (
      !path.isAbsolute(binding.file) ||
      typeof binding.publicKey !== "string" ||
      binding.publicKey.length > 128 ||
      !Number.isSafeInteger(binding.maximum) ||
      binding.maximum < 1 ||
      typeof binding.taskId !== "string" ||
      !binding.taskId
    )
      return null;
    publicKey = createPublicKey({
      key: Buffer.from(binding.publicKey, "base64"),
      format: "der",
      type: "spki",
    });
    if (publicKey.asymmetricKeyType !== "ed25519") return null;
    const relative = path.relative(
      fs.realpathSync(cwd),
      fs.realpathSync(path.dirname(binding.file)),
    );
    if (
      !relative.startsWith(".." + path.sep) &&
      relative !== ".." &&
      !path.isAbsolute(relative)
    )
      return null;
  } catch {
    return null;
  }
  let previous = -1;
  return function read() {
    const { file, maximum, taskId } = binding;
    if (previous !== maximum) {
      try {
        const stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > 1024) return null;
        const state = JSON.parse(fs.readFileSync(file, "utf8"));
        if (
          state.taskId !== taskId ||
          state.maximum !== maximum ||
          !Number.isSafeInteger(state.started) ||
          state.started < 0 ||
          state.started < previous ||
          state.started > maximum ||
          typeof state.signature !== "string" ||
          !verify(
            null,
            message(binding, state.started),
            publicKey,
            Buffer.from(state.signature, "base64"),
          )
        )
          return null;
        previous = state.started;
      } catch {
        return null;
      }
    }
    return {
      taskId,
      physicalRequestsStarted: previous,
      // Every dispatch, including a replay, is already subtracted. The next
      // request is included in the remaining allowance until it is dispatched.
      remainingPhysicalRequests: maximum - previous,
    };
  };
}
