/** Track shutdown independently of how long a caller waits for it. */
function requestAgentProcessStop(
  child,
  {
    spawn,
    platform = process.platform,
    confirmWindowsExit = false,
    signal,
  } = {},
) {
  if (!child) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const mustStopTree = platform === "win32" && !!child.pid;
    let childStopped = false;
    let treeStopped = !mustStopTree;
    let settled = false;
    const finish = (error) => {
      if (settled || (!error && (!childStopped || !treeStopped))) return;
      settled = true;
      child.removeListener("close", onChildStopped);
      child.removeListener("exit", onChildStopped);
      signal?.removeEventListener("abort", onAbort);
      if (error) reject(error);
      else resolve();
    };
    const onChildStopped = () => {
      childStopped = true;
      finish();
    };
    const onAbort = () => finish(signal.reason);
    if (signal?.aborted) return onAbort();
    signal?.addEventListener("abort", onAbort, { once: true });
    child.once("close", onChildStopped);
    // On Windows, other handles can keep the wrapper's stdio open. Its exit
    // is sufficient for chat only after taskkill has confirmed the whole tree.
    if (mustStopTree && confirmWindowsExit) child.once("exit", onChildStopped);
    try {
      const alreadyExited = child.exitCode != null || child.signalCode != null;
      if (mustStopTree) {
        if (alreadyExited) {
          finish(
            new Error(
              "Agent exited before its process tree could be confirmed stopped",
            ),
          );
          return;
        }
        const killer = spawn(
          "taskkill",
          ["/pid", String(child.pid), "/T", "/F"],
          { windowsHide: true },
        );
        killer.once("error", (error) => finish(error));
        killer.once("close", (code) => {
          if (code !== 0) {
            finish(new Error(`Agent process-tree stop failed (${code})`));
            return;
          }
          treeStopped = true;
          finish();
        });
      } else if (!alreadyExited) {
        // The CLI owns and tears down its POSIX children on SIGTERM. This
        // proves direct-child closure only; OS tree probes remain separate.
        child.kill();
      }
    } catch (error) {
      finish(error);
    }
  });
}

function waitForAgentProcessStop(confirmation, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error("Agent termination was not confirmed before the deadline"),
      );
    }, timeoutMs);
    timer.unref?.();
    confirmation.then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function stopAgentProcess(child, options = {}) {
  const controller = new AbortController();
  const confirmation = requestAgentProcessStop(child, {
    ...options,
    signal: controller.signal,
  });
  return waitForAgentProcessStop(confirmation, options.timeoutMs).finally(() =>
    controller.abort(),
  );
}

module.exports = {
  requestAgentProcessStop,
  stopAgentProcess,
  waitForAgentProcessStop,
};
