# @chainlesschain/agent-sdk

TypeScript SDK for driving the ChainlessChain `cc` CLI agent — the typed
contract for **stream events, approval callbacks, checkpoints, and session
resume**, so consumers (VS Code extension, web-panel, custom hosts) stop
hand-assembling CLI argv and hand-parsing NDJSON.

Version **0.2.22** separates input and approval receipts from execution outcomes. It checks file revisions on write and supports read-only observers.

Version **0.2.20** adds an optional task event store for Node hosts.
CLI 0.166.201 echoes the host's `CC_AGENT_TASK_ID` as `agent_task_id` in
stream JSON. Use 1–160 ASCII letters, digits, dots, colons, underscores or
hyphens. File-backed IDs exclude colons. A trace still identifies one run.

```ts
import { AgentSession, listSessions } from "@chainlesschain/agent-sdk";

const session = new AgentSession({
  resume: previousSessionId, // session-resume contract
  permissionMode: "acceptEdits",
  onApproval: async (req) =>
    (await ui.confirm(req))
      ? { kind: "acceptOnce" }
      : { kind: "decline", reason: "User denied the operation" },
  onQuestion: async (req) => await ui.answer(req), // SDK echoes req.binding
  onElicitation: async (req) => await ui.answerMcp(req),
});
session.on("text", (delta) => render(delta)); // stream-event contract
const ready = new Promise<void>((resolve) =>
  session.on("init", (e) => {
    persist(e.session_id);
    resolve();
  }),
);
session.on("elicitation_deferred", (e) => queueForInteractiveHost(e));
session.on("elicitation_complete", (e) => settleExternalFlow(e));
session.start();
await ready; // system/init is the protocol readiness signal
const nextResult = session.nextResult();
session.send("run the tests and fix failures");
const result = await nextResult;
```

Pass `runtime` and `taskId` to the same `AgentSession` when a host needs the
stream to update the shared task state and evidence store. Runtime writes are
serialized so tool, approval and terminal events retain their causal order.

`send()` and `write()` return whether input was queued in the local pipe. Pipe
backpressure still returns `true`; durable acceptance requires the CLI's input
receipt. An asynchronous pipe failure emits `error` and blocks later writes.
Already queued input can remain unconfirmed, so check its receipt before
resending. Buffered stdout continues draining for the final receipt or result.

Hosts that need to distinguish the current canonical event inventory from an
unknown future event can import `isKnownAgentEvent` from
`@chainlesschain/agent-sdk/protocol`. The existing `isAgentEvent` remains the
lossless transport guard and intentionally accepts any object with a string
`type`.

For a known event that must satisfy its complete generated payload contract,
import `CanonicalAgentStreamEvent`, `AgentStreamEventPayload`, and
`validateCanonicalAgentStreamEvent` from `@chainlesschain/agent-sdk`. The
strict validator covers all 37 current discriminators; it is opt-in so an SDK
transport can continue delivering an additive future event without dropping
it before the host upgrades.

`KnownAgentStreamEvent` is an alias of the generated
`CanonicalAgentStreamEvent`; `AgentStreamEvent` adds only the lossless
`UnknownAgentEvent` fallback. The older named event interfaces remain
ergonomic refinements and no longer form a separately maintained wire union.

The shared causal conformance fixture runs equivalent parallel-tool
interleavings through the CLI stream parser, Desktop production envelope,
VS Code and JetBrains mappers, and Python lossless decoder. It compares causal
edges and terminal/approval projections instead of requiring an artificial
total order for concurrent events.

Approval callbacks may still return booleans for source compatibility. Direct
`respondApproval(id, boolean)` calls retain the legacy boolean wire; structured
decisions echo the request binding and can express scoped turn/session grants.

Product integrations can use `AppServerPilotClient` for the canonical stdio
App Server without exposing arbitrary JSON-RPC methods:

```ts
import { AppServerPilotClient } from "@chainlesschain/agent-sdk";

const pilot = new AppServerPilotClient({ cliPath: "cc" });
const { thread } = await pilot.threadStart({ title: "IDE pilot" });
await pilot.turnStart({ threadId: thread.id, input: "Run the focused tests" });
```

Hosts may select the physical rollout adapter without changing pilot calls:

```ts
const pilot = new AppServerPilotClient({
  cliPath: "cc",
  storageBackend: "sqlite",
  statePath: "/var/lib/cc/rollouts.sqlite",
});
```

`stateDirectory` and `statePath` are mutually exclusive. JSONL remains the
default; both adapters expose the same logical resume and migration contract.

## Task runtime state and evidence

The Node entry also exports `TaskRuntimeStore`, a provider-neutral state
machine for hosts that need one task identity across Desktop, CLI and IDE
surfaces. It provides guarded transitions, monotonic event sequence numbers,
idempotency keys, continuation cursors, redacted model/tool evidence and
verification snapshots.

```ts
import {
  JsonFileTaskPersistence,
  TaskRuntimeStore,
} from "@chainlesschain/agent-sdk";
import { homedir } from "node:os";
import { join } from "node:path";

const runtime = new TaskRuntimeStore({
  persistence: new JsonFileTaskPersistence(
    join(homedir(), ".chainlesschain/tasks"),
  ),
});
await runtime.createTask({ prompt: "run focused tests" }, { taskId: "task-1" });
await runtime.transition("task-1", "planning");
const page = await runtime.readSince("task-1", 0);
```

`JsonFileTaskPersistence` writes an atomic, mode-0600 JSON snapshot per task.
It is an adapter, so the Desktop or backend can provide a database-backed
implementation without changing task state or event semantics. Use one writer
per task. The snapshot contains the full event history. Limit payloads to
summaries. Key-based redaction covers credential fields. Free text can still
contain sensitive details and should be scrubbed by the caller.

In this source revision, a local reader can use
`new JsonFileTaskPersistence(directory, { readOnly: true })`. It reads the latest
committed snapshot on each query. A writer may set `leaseMs` to reserve a short
interval between writes. All writers check the prior revision under the same
local lock. Use `refresh(taskId)` to inspect the current state before deciding
whether to retry a stale update. Do not share a directory between untrusted
workspaces, different machines or different PID namespaces.

Keep `page.generation` with `page.nextCursor` and pass it as the fourth argument
of `readSince`. If `invalidCursor` is present, preserve the last good cursor and
check the history before restarting. Use `exportHistory(taskId, generation)`
before replacing an existing export. Use a fresh `runtimeRunId` for each process
without a trace ID and reuse that value only when replaying that same run.

When using `AgentSession`, let the session create the task. To resume, pass the
same `taskId`, `runtime` and the CLI session identifier as `resume`. Await
`session.flushRuntime()` after a result before reading evidence. A storage
failure emits `runtime_error` and rejects the flush while the transport keeps
running. Event deduplication applies to the log. Tools still need their own
idempotency checks before performing external actions.

The pilot surface contains only the generated `thread/*` and `turn/*`
capabilities, lazily negotiates the protocol, bounds pending requests, and
declines server approval requests unless the host supplies a reviewed handler.
Desktop and VS Code vendor the same compiled CJS client and verify byte parity.

Entries:

- `@chainlesschain/agent-sdk` — Node: `AgentSession` (stream-json spawn
  client), `attachBackgroundSession` (pipe attach), `listSessions` /
  `listCheckpoints` / `restoreCheckpoint` (checkpoint contract, one-shot
  `--json` wrappers).
- `@chainlesschain/agent-sdk/protocol` — pure types + guards, no runtime I/O.
- `@chainlesschain/agent-sdk/browser` — browser-safe: protocol types,
  NDJSON carry-buffer decoder, `bg-*` WS frame helpers for web-panel.

Non-TypeScript consumers (JetBrains plugin) implement the same wire contract
from [`docs/PROTOCOL.md`](docs/PROTOCOL.md) — the protocol, not the SDK, is
the compatibility surface.

Build: `npm run build` (tsc dual ESM + CJS). Test: `npm test` (vitest).
