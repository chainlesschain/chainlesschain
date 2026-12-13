import path from "node:path";

export const DELIVERY_UNVERIFIED = "CC_DELIVERABLE_UNVERIFIED";
export const DELIVERY_UNVERIFIED_MESSAGE =
  "Delivery unverified. At least one expected file has no verified content change.";

export function deliveryPaths(values) {
  if (values == null) return [];
  if (!Array.isArray(values) || values.length > 16) {
    throw new TypeError("Specify at most 16 workspace deliverable paths.");
  }
  return [
    ...new Set(
      values.map((value) => {
        if (
          typeof value !== "string" ||
          value.length > 1024 ||
          /[:\\]/.test(value) ||
          Array.from(value).some((character) => character.charCodeAt(0) < 32)
        ) {
          throw new TypeError(
            "Expected deliverables must use workspace-relative paths with forward slashes.",
          );
        }
        const file = path.posix.normalize(value);
        if (
          !value ||
          file === "." ||
          file === ".." ||
          file.startsWith("../") ||
          file.startsWith("/") ||
          file.endsWith("/")
        ) {
          throw new TypeError(
            "Expected deliverables must name files within the workspace.",
          );
        }
        return file;
      }),
    ),
  ];
}

export async function snapshotDelivery(cwd, paths, signal) {
  const files = deliveryPaths(paths);
  if (!files.length) return null;
  const { captureGoalWorkspace } = await import("./goal-workspace-evidence.js");
  const snapshots = await Promise.all(
    files.map((file) =>
      captureGoalWorkspace(
        cwd,
        { tool: "read_file", args: { path: file } },
        {
          signal,
          allowMissingArtifact: true,
          limits: { maxFileBytes: 4 * 1024 * 1024, maxMs: 2000 },
        },
      ),
    ),
  );
  return files.map((path, index) => ({ path, ...snapshots[index] }));
}

export async function verifyDelivery(
  cwd,
  before,
  { sessionId, turnId, signal },
) {
  if (!before) return null;
  const after = await snapshotDelivery(
    cwd,
    before.map(({ path }) => path),
    signal,
  );
  const files = after.map((current, index) => {
    const previous = before[index];
    const digest = current.artifacts?.[0]?.digest;
    const status =
      !previous.verified ||
      !current.verified ||
      previous.workspaceId !== current.workspaceId
        ? "unavailable"
        : !digest
          ? "missing"
          : previous.artifacts[0]?.digest === digest
            ? "unchanged"
            : "changed";
    return { path: current.path, status, ...(digest ? { digest } : {}) };
  });
  return {
    session_id: sessionId,
    turn_id: turnId,
    status: files.every(({ status }) => status === "changed")
      ? "verified"
      : "unverified",
    files,
    checks: "not_verified",
  };
}

/** A stopped turn can report changed files without claiming completed delivery. */
export async function captureBudgetRecovery(
  cwd,
  before,
  { sessionId, signal },
) {
  const receipt = before
    ? await verifyDelivery(cwd, before, { sessionId, signal }).catch(() => null)
    : null;
  return {
    reason: "turn_budget_exhausted",
    can_resume: Boolean(sessionId),
    saved_files: (receipt?.files || [])
      .filter((file) => file.status === "changed")
      .map(({ path, digest }) => ({ path, digest })),
  };
}

const WORKSPACE_WRITE_TOOLS = new Set([
  "write_file",
  "edit_file",
  "edit_file_hashed",
]);

/** Observe a bounded set of workspace-relative built-in writes. */
export function trackWorkspaceWrites(cwd, signal) {
  const candidates = new Map();
  const pending = new Map();
  return {
    async observe(event) {
      if (!WORKSPACE_WRITE_TOOLS.has(event.tool) || !event.tool_use_id) return;
      const key = `${event.turn_id || ""}:${event.tool_use_id}`;
      if (event.type === "tool-result") {
        const candidate = pending.get(key);
        if (
          candidate &&
          !event.error &&
          !event.result?.error &&
          event.result?.success === true
        )
          candidate.saved = true;
        pending.delete(key);
        return;
      }
      if (event.type !== "tool-executing") return;
      try {
        const requested = event.args?.path;
        if (typeof requested !== "string") return;
        const [file] = deliveryPaths([
          path
            .relative(cwd, path.resolve(cwd, requested))
            .split(path.sep)
            .join("/"),
        ]);
        if (!candidates.has(file)) {
          if (candidates.size >= 16) return;
          const [before] = await snapshotDelivery(cwd, [file], signal);
          candidates.set(file, { before, saved: false });
        }
        pending.set(key, candidates.get(file));
      } catch {
        // A recovery probe cannot prevent a tool call from proceeding.
      }
    },
    before(expected) {
      const files = new Map((expected || []).map((file) => [file.path, file]));
      for (const [file, candidate] of candidates) {
        if (files.size === 16) break;
        if (candidate.saved && !files.has(file))
          files.set(file, candidate.before);
      }
      return files.size ? [...files.values()] : null;
    },
  };
}
