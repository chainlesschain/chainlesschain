/**
 * Cross-process advisory lock around a state file.
 *
 * Multiple `cc` processes (and, for some dirs, the desktop app) can do
 * read-modify-write on the same JSON state file. An atomic temp+rename makes
 * each write crash-safe but does NOT prevent a lost update: A reads, B reads, A
 * writes, B writes → A's change is gone. This serializes the whole
 * read-mutate-write across processes using a lock DIRECTORY — `mkdir` is
 * atomic-exclusive on POSIX and Windows, so exactly one process holds it.
 *
 * By default this remains best-effort: if the lock cannot be acquired within
 * `timeoutMs`, it proceeds unlocked. Callers that set `failIfUnavailable` get a
 * strict lock: every owner has a PID + unguessable token, a live owner is never
 * reclaimed merely because the directory is old, and corrupt ownership fails
 * closed. The default filesystem publishes a fully populated, uniquely staged
 * directory in one rename so a process killed during acquisition cannot expose
 * an ownerless lock. Confirmed-dead owners are reclaimed with an exact-token,
 * process-owned claim inside the lock directory so a delayed contender cannot
 * delete a replacement lock and another contender can take over if the first
 * reclaimer is killed. Strict callers may use bounded jittered retries and an
 * after-release yield to avoid Windows sharing transients and fixed-interval
 * lock convoys.
 *
 * @param {string} targetPath  the file being guarded (lock is `${targetPath}.lock`)
 * @param {(ctx:{locked:boolean,waitMs:number,attempts:number,assertOwnership:()=>true,publishReleaseAfterPathRemoved:(pendingPath:string)=>boolean})=>T} fn
 *   critical section; `publishReleaseAfterPathRemoved` lets a transaction
 *   publish an exact, contender-completable handoff before its final atomic
 *   rename removes a uniquely named staging path
 * @returns {T} whatever `fn` returns
 */
export function withFileLock(targetPath, fn, opts = {}) {
  const operation = runLocked(targetPath, fn, opts, false);
  const sleep = opts._sleep ?? sleepSync;
  let step = operation.next();
  while (!step.done) {
    try {
      sleep(step.value.waitMs);
    } catch (error) {
      step = operation.throw(error);
      continue;
    }
    step = operation.next();
  }
  return step.value;
}

/**
 * Hold the same lock through asynchronous callback settlement and cleanup.
 * Early publishReleaseAfterPathRemoved handoffs are unavailable (return false)
 * because no contender may enter while the asynchronous body is still active.
 */
export async function withFileLockAsync(targetPath, fn, opts = {}) {
  const operation = runLocked(targetPath, fn, opts, true);
  const sleep = opts._sleep ?? sleepAsync;
  let step = operation.next();
  while (!step.done) {
    let value;
    try {
      value = Object.hasOwn(step.value, "callbackResult")
        ? await step.value.callbackResult
        : await sleep(step.value.waitMs);
    } catch (error) {
      step = operation.throw(error);
      continue;
    }
    step = operation.next(value);
  }
  return step.value;
}

// One acquire/reclaim/release state machine; only waiting differs by API.
function* runLocked(targetPath, fn, opts, asynchronous) {
  const {
    timeoutMs = 2000,
    staleMs = 30000,
    retryMs = 25,
    maxRetryMs = Math.max(retryMs, 100),
    retryJitterMs = retryMs,
    yieldAfterReleaseMs = 0,
    _fs = defaultFs,
    _now = () => Date.now(),
    _random = Math.random,
    _isProcessAlive = isProcessAlive,
    _ownerToken = () => randomUUID(),
    failIfUnavailable = false,
  } = opts;
  const isOwnerAlive =
    typeof opts._isOwnerAlive === "function"
      ? opts._isOwnerAlive
      : (candidate) => _isProcessAlive(candidate.pid);

  const lockDir = `${targetPath}.lock`;
  const ownerPath = path.join(lockDir, "owner.json");
  const owner = {
    pid: process.pid,
    startedAt: _now(),
    token: _ownerToken(),
  };
  let held = false;
  let acquisitionError = null;
  let lastOwnerObservation = null;
  let retryAttempt = 0;
  let releasePublished = false;
  let bodyActive = false;
  let ownershipLost = false;
  let directoryIdentity = null;
  const deadline = _now() + timeoutMs;

  for (;;) {
    try {
      acquireOwnedDirectory(_fs, lockDir, owner);
      held = true;
      break;
    } catch (error) {
      if (!error || error.code !== "EEXIST") {
        acquisitionError = error;
        if (
          failIfUnavailable &&
          isTransientLockError(error) &&
          (yield* waitForRetry({
            _now,
            _random,
            deadline,
            retryAttempt: retryAttempt++,
            retryMs,
            maxRetryMs,
            retryJitterMs,
          }))
        ) {
          continue;
        }
        break;
      }

      const ownerRead = readOwnerResult(_fs, ownerPath);
      const incumbent = ownerRead.owner;
      acquisitionError = ownerRead.error;
      if (incumbent) {
        // The owner writes this exact-token marker only after its critical
        // section has finished. A Windows sharing violation can then prevent
        // the final recursive removal while the owner process remains alive,
        // which would otherwise strand every later strict caller behind a
        // lock that no longer protects any work. Complete only the release
        // explicitly published by the still-current owner; a missing,
        // corrupt or mismatched marker remains fail-closed.
        // Try the handoff before a potentially slow process-identity probe.
        const publishedRelease = completePublishedRelease(
          _fs,
          lockDir,
          incumbent,
          owner,
          isOwnerAlive,
        );
        if (publishedRelease.completed) continue;
        let incumbentAlive = true;
        try {
          incumbentAlive = isOwnerAlive(incumbent);
        } catch {
          // An unavailable identity probe must retain the lock.
        }
        lastOwnerObservation = {
          pid: incumbent.pid,
          startedAt: incumbent.startedAt,
          alive: incumbentAlive,
          releasePublished: publishedRelease.published,
        };
        if (!incumbentAlive) {
          // A published handoff can still retain its unique staging path when
          // the owner is killed between marker publication and the atomic
          // replacement. No process can commit that staging file after the
          // exact owner is proven dead, so the lock directory is reclaimable
          // whether the transaction committed or not. Leave the private
          // staging file untouched; it cannot affect the guarded target.
          if (
            reclaimOwnedDirectory(_fs, lockDir, incumbent, owner, isOwnerAlive)
          )
            continue;
        }
      } else if (!failIfUnavailable) {
        // Compatibility for legacy best-effort locks that predate owner.json.
        // Strict locks never infer death from mtime alone.
        try {
          const stat = _fs.statSync(lockDir);
          const age = _now() - stat.mtimeMs;
          if (age > staleMs) {
            if (reclaimLegacyDirectory(_fs, lockDir, stat)) continue;
          }
        } catch {
          /* stat lost a race with the holder releasing — retry/wait below */
        }
      }
      if (
        !(yield* waitForRetry({
          _now,
          _random,
          deadline,
          retryAttempt: retryAttempt++,
          retryMs,
          maxRetryMs,
          retryJitterMs,
        }))
      ) {
        // A synchronous identity probe can spend the remaining wait on an
        // owner that has already released. Make one non-waiting exclusive
        // attempt, without probing or reclaiming a replacement owner.
        if (
          failIfUnavailable &&
          timeoutMs > 0 &&
          incumbent &&
          pathStatus(_fs, lockDir) === "absent"
        ) {
          try {
            acquireOwnedDirectory(_fs, lockDir, owner);
            held = true;
          } catch (lastError) {
            acquisitionError = lastError;
          }
        }
        break;
      }
    }
  }

  if (!held && failIfUnavailable) {
    const ownerDetails = lastOwnerObservation
      ? `; owner pid=${lastOwnerObservation.pid}, ageMs=${Math.max(
          0,
          _now() - lastOwnerObservation.startedAt,
        )}, alive=${lastOwnerObservation.alive}, releasePublished=${Boolean(lastOwnerObservation.releasePublished)}`
      : "";
    const error = new Error(
      `Could not acquire state lock: ${targetPath}${ownerDetails}`,
      acquisitionError ? { cause: acquisitionError } : undefined,
    );
    error.code = "STATE_LOCK_UNAVAILABLE";
    error.attempts = retryAttempt + 1;
    error.lockOwner = lastOwnerObservation
      ? Object.freeze({ ...lastOwnerObservation })
      : null;
    throw error;
  }

  let bodyError = null;
  let bodyThrew = false;
  let result;
  try {
    if (held) directoryIdentity = readLockDirectoryIdentity(_fs, lockDir);
    bodyActive = true;
    result = fn({
      locked: held,
      waitMs: Math.max(0, _now() - owner.startedAt),
      attempts: retryAttempt + 1,
      assertOwnership() {
        let cause = null;
        try {
          if (
            held &&
            bodyActive &&
            !ownershipLost &&
            !releasePublished &&
            sameLockDirectoryIdentity(
              directoryIdentity,
              readLockDirectoryIdentity(_fs, lockDir),
            ) &&
            sameOwner(readOwner(_fs, ownerPath), owner) &&
            pathStatus(_fs, path.join(lockDir, `.release-${owner.token}`)) ===
              "absent"
          )
            return true;
        } catch (error) {
          cause = error;
        }
        ownershipLost = true;
        const error = new Error(
          `State lock ownership is no longer current: ${targetPath}`,
          cause ? { cause } : undefined,
        );
        error.code = "STATE_LOCK_OWNERSHIP_LOST";
        throw error;
      },
      publishReleaseAfterPathRemoved(pendingPath) {
        if (
          asynchronous ||
          !bodyActive ||
          !held ||
          typeof pendingPath !== "string" ||
          !pendingPath
        ) {
          return false;
        }
        const current = readOwner(_fs, ownerPath);
        if (!sameOwner(current, owner)) return false;
        const markerPath = path.join(lockDir, `.release-${owner.token}`);
        const marker = { ...owner, releaseAfterPathRemoved: pendingPath };
        try {
          writeOwnerMarker(_fs, markerPath, marker);
        } catch (error) {
          if (error?.code !== "EEXIST") throw error;
          const existing = readOwner(_fs, markerPath);
          if (
            !sameOwner(existing, owner) ||
            existing?.releaseAfterPathRemoved !== pendingPath
          ) {
            return false;
          }
        }
        releasePublished = true;
        return true;
      },
    });
    if (asynchronous) result = yield { callbackResult: result };
  } catch (error) {
    bodyThrew = true;
    bodyError = error;
  }
  bodyActive = false;
  let released = !held;
  let releaseError = null;
  if (held) {
    try {
      let releaseRetryAttempt = 0;
      for (;;) {
        // An unpublished release may see a sharing error followed by a
        // transient ENOENT creating its marker (including on WSL1). Retry
        // only the same directory and owner, before the original deadline.
        // Recheck after waiting: an intervening replacement must stay intact.
        if (
          releaseRetryAttempt > 0 &&
          (_now() >= deadline ||
            !sameUnpublishedLockOwner(_fs, lockDir, directoryIdentity, owner))
        ) {
          released = false;
          break;
        }
        const releaseResult =
          ownershipLost &&
          !releasePublished &&
          !sameLockDirectoryIdentity(
            directoryIdentity,
            readLockDirectoryIdentity(_fs, lockDir),
          )
            ? false
            : releaseOwnedDirectory(
                _fs,
                lockDir,
                owner,
                isOwnerAlive,
                releasePublished,
              );
        if (releaseResult !== RETRY_UNPUBLISHED_RELEASE) {
          released = releaseResult;
          break;
        }
        released = false;
        if (
          ownershipLost ||
          releasePublished ||
          releaseRetryAttempt >= 3 ||
          !sameUnpublishedLockOwner(_fs, lockDir, directoryIdentity, owner) ||
          !(yield* waitForRetry({
            _now,
            _random,
            deadline,
            retryAttempt: releaseRetryAttempt++,
            retryMs,
            maxRetryMs,
            retryJitterMs,
          }))
        ) {
          break;
        }
      }
    } catch (error) {
      releaseError = error;
    }
  }
  if (bodyThrew) throw bodyError;
  if (failIfUnavailable && !released) {
    const error =
      releaseError ||
      new Error(`Lost state lock ownership before release: ${targetPath}`);
    if (!error.code) error.code = "STATE_LOCK_OWNERSHIP_LOST";
    throw error;
  }
  if (held && released && yieldAfterReleaseMs > 0) {
    // The lock is gone or its exact release marker has transferred cleanup to
    // contenders. Let an existing waiter run before a process performing many
    // tiny transactions can immediately reacquire it.
    yield { waitMs: yieldAfterReleaseMs };
  }
  return result;
}

import path from "node:path";
import fs from "node:fs";
import { randomUUID } from "node:crypto";

const RETRY_UNPUBLISHED_RELEASE = Symbol("retry-unpublished-release");

const defaultFs = {
  mkdirSync: (p) => fs.mkdirSync(p),
  lstatSync: (p) => fs.lstatSync(p, { bigint: true }),
  statSync: (p) => fs.statSync(p),
  readFileSync: (p, o) => fs.readFileSync(p, o),
  writeFileSync: (p, value, o) => fs.writeFileSync(p, value, o),
  renameSync: (from, to) => fs.renameSync(from, to),
  rmSync: (p, o) => fs.rmSync(p, o),
};

function readLockDirectoryIdentity(io, lockDir) {
  const value = io.lstatSync ? io.lstatSync(lockDir) : io.statSync(lockDir);
  if (value.isSymbolicLink?.() || value.isDirectory?.() === false)
    throw new Error("State lock is not a regular directory");
  return { dev: value.dev, ino: value.ino };
}

function sameLockDirectoryIdentity(left, right) {
  return !!left && left.dev === right.dev && left.ino === right.ino;
}

function sameUnpublishedLockOwner(io, lockDir, identity, owner) {
  // Legacy injected filesystems without inode identity cannot establish this
  // stronger retry precondition. Missing/unreadable identity also fails closed.
  if (identity?.dev == null || identity?.ino == null) return false;
  try {
    return (
      sameLockDirectoryIdentity(
        identity,
        readLockDirectoryIdentity(io, lockDir),
      ) &&
      sameOwner(readOwner(io, path.join(lockDir, "owner.json")), owner) &&
      pathStatus(io, path.join(lockDir, `.release-${owner.token}`)) === "absent"
    );
  } catch {
    return false;
  }
}

function acquireOwnedDirectory(_fs, lockDir, owner) {
  // Avoid creating, writing and deleting a candidate on every poll of a live
  // lock. On Windows that metadata churn competes with the owner's durable
  // write and release. This observation grants no ownership: an absent path
  // still requires the atomic publication below, and a disappearing incumbent
  // merely sends the contender through the normal bounded retry/reclaim path.
  if (directoryExists(_fs, lockDir)) {
    const error = new Error("State lock already exists");
    error.code = "EEXIST";
    throw error;
  }
  const serializedOwner = JSON.stringify(owner);
  // Injected legacy filesystems used by a few consumers may not implement
  // rename. Keep their old acquire path, while the real Node filesystem always
  // uses the crash-safe staged publication below.
  if (typeof _fs.renameSync !== "function") {
    _fs.mkdirSync(lockDir);
    try {
      _fs.writeFileSync(path.join(lockDir, "owner.json"), serializedOwner, {
        encoding: "utf8",
        mode: 0o600,
        flag: "wx",
      });
      return;
    } catch (error) {
      _fs.rmSync(lockDir, { recursive: true, force: true });
      throw error;
    }
  }

  const candidateDir = `${lockDir}.acquire-${owner.token}`;
  try {
    _fs.mkdirSync(candidateDir);
    _fs.writeFileSync(path.join(candidateDir, "owner.json"), serializedOwner, {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx",
    });
    _fs.renameSync(candidateDir, lockDir);
  } catch (error) {
    try {
      _fs.rmSync(candidateDir, { recursive: true, force: true });
    } catch {
      /* uniquely-tokened acquisition debris cannot block the lock path */
    }
    if (directoryExists(_fs, lockDir)) {
      const contention = new Error("State lock already exists", {
        cause: error,
      });
      contention.code = "EEXIST";
      throw contention;
    }
    throw error;
  }
}

function directoryExists(_fs, target) {
  try {
    _fs.statSync(target);
    return true;
  } catch {
    return false;
  }
}

function pathStatus(_fs, target) {
  try {
    _fs.statSync(target);
    return "present";
  } catch (error) {
    return error?.code === "ENOENT" ? "absent" : "unknown";
  }
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

const TRANSIENT_LOCK_ERROR_CODES = new Set([
  "EACCES",
  "EBUSY",
  "EMFILE",
  "ENFILE",
  "ENOENT",
  "ENOTEMPTY",
  "EPERM",
]);

function isTransientLockError(error) {
  return !!error && TRANSIENT_LOCK_ERROR_CODES.has(error.code);
}

function* waitForRetry({
  _now,
  _random,
  deadline,
  retryAttempt,
  retryMs,
  maxRetryMs,
  retryJitterMs,
}) {
  const remaining = deadline - _now();
  if (remaining <= 0) return false;

  const base = Math.max(1, Number(retryMs) || 1);
  const maximum = Math.max(base, Number(maxRetryMs) || base);
  const exponent = Math.min(Math.max(0, retryAttempt), 8);
  const exponential = Math.min(maximum, base * 2 ** exponent);
  const jitterLimit = Math.max(0, Number(retryJitterMs) || 0);
  const sample = Number(_random());
  const jitter =
    jitterLimit > 0 && Number.isFinite(sample)
      ? Math.floor(Math.min(1, Math.max(0, sample)) * jitterLimit)
      : 0;
  yield { waitMs: Math.min(remaining, exponential + jitter) };
  return true;
}

function readOwner(_fs, ownerPath) {
  return readOwnerResult(_fs, ownerPath).owner;
}

function readOwnerResult(_fs, ownerPath) {
  let owner;
  try {
    owner = JSON.parse(_fs.readFileSync(ownerPath, "utf8"));
  } catch (cause) {
    if (cause?.code) return { owner: null, error: cause };
    const error = new Error("State lock owner metadata is corrupt", { cause });
    error.code = "STATE_LOCK_OWNER_CORRUPT";
    return { owner: null, error };
  }
  if (
    !owner ||
    typeof owner !== "object" ||
    Array.isArray(owner) ||
    !Number.isSafeInteger(owner.pid) ||
    owner.pid <= 0 ||
    !Number.isFinite(owner.startedAt) ||
    typeof owner.token !== "string" ||
    !/^[a-zA-Z0-9-]{16,128}$/.test(owner.token)
  ) {
    const error = new Error("State lock owner metadata is corrupt");
    error.code = "STATE_LOCK_OWNER_CORRUPT";
    return { owner: null, error };
  }
  return { owner, error: null };
}

function sameOwner(left, right) {
  return !!(
    left &&
    right &&
    left.pid === right.pid &&
    left.startedAt === right.startedAt &&
    left.token === right.token
  );
}

function removeOwnMarker(_fs, markerPath, owner) {
  const marker = readOwner(_fs, markerPath);
  if (!sameOwner(marker, owner)) return false;
  try {
    _fs.rmSync(markerPath, { force: true });
    return true;
  } catch {
    return false;
  }
}

function writeOwnerMarker(_fs, markerPath, owner) {
  _fs.writeFileSync(markerPath, JSON.stringify(owner), {
    encoding: "utf8",
    mode: 0o600,
    flag: "wx",
  });
}

function reclaimOwnedDirectory(_fs, lockDir, incumbent, claimant, ownerAlive) {
  const claimPath = path.join(lockDir, `.reclaim-${incumbent.token}`);
  for (;;) {
    const existingClaim = readOwner(_fs, claimPath);
    if (existingClaim) {
      if (sameOwner(existingClaim, claimant)) break;
      if (!ownerAlive(existingClaim)) {
        if (removeOwnMarker(_fs, claimPath, existingClaim)) continue;
      }
      return false;
    }
    try {
      // The claim belongs to the contender, not the dead incumbent. If this
      // contender is killed before detaching the directory, another process
      // can prove that exact claimant dead and safely take over.
      writeOwnerMarker(_fs, claimPath, claimant);
      break;
    } catch (error) {
      if (error?.code === "ENOENT") {
        return !directoryExists(_fs, lockDir);
      }
      if (error?.code === "EEXIST" || isTransientLockError(error)) {
        return false;
      }
      throw error;
    }
  }

  const current = readOwner(_fs, path.join(lockDir, "owner.json"));
  if (!sameOwner(current, incumbent) || ownerAlive(incumbent)) {
    removeOwnMarker(_fs, claimPath, claimant);
    return false;
  }

  if (typeof _fs.renameSync !== "function") {
    _fs.rmSync(lockDir, { recursive: true, force: true });
    return true;
  }

  const cleanupDir = `${lockDir}.reclaimed-${incumbent.token}-${claimant.token}`;
  try {
    // Free the acquisition path atomically before recursive cleanup. A killed
    // reclaimer can therefore leave only uniquely named debris, never a
    // claimant marker that permanently fences the shared lock path.
    _fs.renameSync(lockDir, cleanupDir);
    try {
      _fs.rmSync(cleanupDir, { recursive: true, force: true });
    } catch {
      /* private reclaim debris is harmless after the lock path is detached */
    }
    return true;
  } catch (error) {
    removeOwnMarker(_fs, claimPath, claimant);
    if (error?.code === "ENOENT") {
      return !directoryExists(_fs, lockDir);
    }
    if (isTransientLockError(error)) return false;
    throw error;
  }
}

function reclaimLegacyDirectory(_fs, lockDir, stat) {
  const identity = {
    pid: 1,
    startedAt: Number(stat.mtimeMs) || 0,
    token: `legacy-${Math.trunc(Number(stat.mtimeMs) || 0)}-state-lock`,
  };
  const markerPath = path.join(lockDir, `.reclaim-${identity.token}`);
  try {
    writeOwnerMarker(_fs, markerPath, identity);
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "EEXIST") return false;
    throw error;
  }
  if (readOwner(_fs, path.join(lockDir, "owner.json"))) {
    removeOwnMarker(_fs, markerPath, identity);
    return false;
  }
  _fs.rmSync(lockDir, { recursive: true, force: true });
  return true;
}

function completePublishedRelease(
  _fs,
  lockDir,
  owner,
  claimant,
  ownerAlive,
  ownerBodyFinished = false,
) {
  const finishedPath = path.join(
    lockDir,
    `.release-body-finished-${owner.token}`,
  );
  if (ownerBodyFinished) {
    // Publication is already known by the owner. Persist its ended-body proof
    // before reading the release marker: a sharing error on that read must not
    // strand an abandoned staging path behind a still-live owner.
    const ownerPath = path.join(lockDir, "owner.json");
    const current = readOwnerResult(_fs, ownerPath);
    if (
      current.error?.code === "ENOENT" ||
      (current.owner && !sameOwner(current.owner, owner))
    ) {
      return { published: true, completed: true };
    }
    if (current.error) throw current.error;
    try {
      writeOwnerMarker(_fs, finishedPath, owner);
    } catch (error) {
      if (error?.code === "ENOENT") {
        const latest = readOwnerResult(_fs, ownerPath);
        if (
          latest.error?.code === "ENOENT" ||
          (latest.owner && !sameOwner(latest.owner, owner))
        ) {
          return { published: true, completed: true };
        }
      }
      if (error?.code !== "EEXIST") throw error;
      const existing = readOwnerResult(_fs, finishedPath);
      if (existing.error) throw existing.error;
      if (!sameOwner(existing.owner, owner)) {
        throw new Error("Mismatched ended-body release proof");
      }
    }
    // A contender can finish the handoff after the first owner read. Remove
    // only our own proof if its write raced with a replacement directory.
    const latest = readOwnerResult(_fs, ownerPath);
    if (
      latest.error?.code === "ENOENT" ||
      (latest.owner && !sameOwner(latest.owner, owner))
    ) {
      removeOwnMarker(_fs, finishedPath, owner);
      return { published: true, completed: true };
    }
    if (latest.error) throw latest.error;
  }
  const markerPath = path.join(lockDir, `.release-${owner.token}`);
  const marker = readOwner(_fs, markerPath);
  if (!sameOwner(marker, owner)) {
    return { published: false, completed: false };
  }
  // A state transaction can stage its exact replacement, publish this marker,
  // and only then atomically rename the staging file over the guarded target.
  // Contenders may complete the release only after that unique staging path is
  // gone. This closes the otherwise unbounded scheduler-preemption window
  // between a committed rename and the owner's first release syscall without
  // ever exposing an in-progress write to a competing critical section.
  if (
    typeof marker.releaseAfterPathRemoved === "string" &&
    marker.releaseAfterPathRemoved &&
    pathStatus(_fs, marker.releaseAfterPathRemoved) !== "absent"
  ) {
    if (!sameOwner(readOwner(_fs, finishedPath), owner)) {
      return { published: true, completed: false };
    }
  }
  const claimPath = path.join(lockDir, `.release-claim-${owner.token}`);
  for (;;) {
    const existingClaim = readOwner(_fs, claimPath);
    if (existingClaim) {
      if (sameOwner(existingClaim, claimant)) break;
      if (!ownerAlive(existingClaim)) {
        if (removeOwnMarker(_fs, claimPath, existingClaim)) continue;
      }
      return { published: true, completed: false };
    }
    try {
      writeOwnerMarker(_fs, claimPath, claimant);
      break;
    } catch (error) {
      if (error?.code === "ENOENT") {
        return { published: true, completed: !directoryExists(_fs, lockDir) };
      }
      if (error?.code === "EEXIST" || isTransientLockError(error)) {
        return { published: true, completed: false };
      }
      throw error;
    }
  }
  if (!sameOwner(readOwner(_fs, path.join(lockDir, "owner.json")), owner)) {
    removeOwnMarker(_fs, claimPath, claimant);
    return { published: true, completed: false };
  }
  const cleanupDir = `${lockDir}.released-${owner.token}-${claimant.token}`;
  try {
    // Detach the exact released directory from the acquisition path before
    // cleaning it. Recursive removal may span several Windows filesystem
    // operations; deleting `lockDir` in place lets a new atomic acquirer
    // install a replacement between those operations and risks deleting that
    // replacement. The claimant token makes delayed cleanup private to this
    // handoff, just like the owner's normal rename-first release path.
    _fs.renameSync(lockDir, cleanupDir);
    try {
      _fs.rmSync(cleanupDir, { recursive: true, force: true });
    } catch {
      // The acquisition path is already free. A uniquely named released
      // directory is harmless bounded debris if Windows still holds a handle.
    }
    return { published: true, completed: true };
  } catch (error) {
    removeOwnMarker(_fs, claimPath, claimant);
    if (error?.code === "ENOENT") {
      return { published: true, completed: !directoryExists(_fs, lockDir) };
    }
    // A Windows sharing transient leaves the exact release marker in place so
    // this or another contender can retry within its normal deadline.
    if (isTransientLockError(error)) {
      return { published: true, completed: false };
    }
    throw error;
  }
}

function releaseOwnedDirectory(
  _fs,
  lockDir,
  owner,
  ownerAlive,
  releaseWasPublished = false,
) {
  let retryableRenameError = false;
  if (releaseWasPublished) {
    // A contender can already detach this directory. Never use the direct
    // read-owner -> rename path after publication: it could rename a new
    // owner's lock if a contender completes the handoff between those calls.
    // The exclusive cleanup claim serializes all published-release helpers.
    // The owner's body has ended even when its final commit threw and left
    // the staging path behind. Only this owner may bypass that guard; other
    // contenders must continue waiting until commit or claimed cleanup.
    completePublishedRelease(_fs, lockDir, owner, owner, ownerAlive, true);
    return true;
  }
  if (!sameOwner(readOwner(_fs, path.join(lockDir, "owner.json")), owner)) {
    // Without a published handoff, missing or replaced ownership fails closed.
    return false;
  }
  // Atomically move the exact owned directory out of the acquisition path,
  // then remove that uniquely-tokened directory. A replacement owner may
  // create `lockDir` immediately after the rename and can never be deleted by
  // this delayed releaser. Injected filesystems without rename support retain
  // the conservative marker protocol below.
  if (typeof _fs.renameSync === "function") {
    const releasedDir = `${lockDir}.release-${owner.token}`;
    try {
      _fs.renameSync(lockDir, releasedDir);
      try {
        _fs.rmSync(releasedDir, { recursive: true, force: true });
      } catch {
        // The acquisition path is already free. This uniquely named release
        // directory is harmless cache debris if cleanup is interrupted.
      }
      return true;
    } catch (error) {
      if (error?.code === "ENOENT") return false;
      retryableRenameError = isTransientLockError(error);
      // Windows sharing transients fall back to the marker-based release.
    }
  }
  const markerPath = path.join(lockDir, `.release-${owner.token}`);
  try {
    writeOwnerMarker(_fs, markerPath, owner);
  } catch (error) {
    if (error?.code === "ENOENT")
      return retryableRenameError ? RETRY_UNPUBLISHED_RELEASE : false;
    if (error?.code === "EEXIST") {
      const existing = readOwner(_fs, markerPath);
      if (!sameOwner(existing, owner)) return false;
      completePublishedRelease(_fs, lockDir, owner, owner, ownerAlive);
      return true;
    }
    throw error;
  }
  if (!sameOwner(readOwner(_fs, path.join(lockDir, "owner.json")), owner)) {
    // The successful marker write above already handed release to contenders.
    // A replacement owner is therefore a completed handoff, not lock loss.
    return true;
  }
  if (typeof _fs.renameSync === "function") {
    // After publishing the marker, use the same exclusive claim protocol as a
    // later contender. The releasing process must not perform an unclaimed,
    // delayed delete: another process could complete the release and install a
    // replacement lock before that delete resumes.
    // Publishing the exact release marker is the logical handoff point. A
    // contender may win the cleanup claim before this owner does; that is a
    // successful release, not lost ownership, because every acquirer must
    // complete or wait behind the published marker before entering its body.
    completePublishedRelease(_fs, lockDir, owner, owner, ownerAlive);
    return true;
  }
  _fs.rmSync(lockDir, { recursive: true, force: true });
  return true;
}

/** Synchronous sleep that doesn't busy-spin the CPU when possible. */
function sleepAsync(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const end = Date.now() + ms; // SharedArrayBuffer unavailable — bounded spin
    while (Date.now() < end) {
      /* spin */
    }
  }
}
