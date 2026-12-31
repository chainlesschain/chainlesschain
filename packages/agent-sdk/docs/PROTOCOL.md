# ChainlessChain Agent Protocol — v1

The language-neutral wire contract behind `@chainlesschain/agent-sdk` and
`chainlesschain-agent-sdk` (Python). TypeScript consumers (VS Code extension,
web-panel) get these shapes from `@chainlesschain/agent-sdk/protocol`; Python
consumers get frozen dataclasses and a lossless unknown-event wrapper from
`packages/agent-sdk-python`; the JetBrains plugin's
`ChatEvents.java` / `AgentChatSession.java` implements this document directly.
**The protocol — not any SDK — is the contract.**

Source of truth in the CLI:

| Surface                 | CLI module                                                  |
| ----------------------- | ----------------------------------------------------------- |
| stream-json duplex      | `packages/cli/src/runtime/headless-stream.js`               |
| background-session pipe | `packages/cli/src/lib/background-session-transport.js`      |
| bg-\* WS relay          | `packages/cli/src/gateways/ws/background-agent-protocol.js` |

Versioning: this file describes **protocol v1**. Any BREAKING field/type
change in the CLI modules above must bump `PROTOCOL_VERSION` in
`src/protocol.ts` and be reflected here in the same commit. Additive
OPTIONAL fields stay on the current version — consumers MUST tolerate
their absence and MUST ignore unknown fields.

Cross-language conformance: the fixtures under `__fixtures__/protocol/`
(NDJSON event samples + `expected.json` UI-mapping table) are asserted by
BOTH the TypeScript side (`__tests__/protocol-fixtures.test.ts`, which also
drives the VS Code extension's `chat-events.js`) and the JetBrains twin
(`packages/jetbrains-plugin/.../ProtocolFixturesTest.java` against
`ChatEvents.java`). A protocol change lands with a fixture update in the
same commit.

`causal-conformance.json` adds two legal interleavings of one turn. CLI,
Desktop, VS Code, JetBrains, and Python consume the same file and must retain
the same approval binding and terminal projection. Its declared parallel tool
classes are compared as a causal partial order; their wire arrival order is
intentionally not made authoritative.

---

## 1. stream-json duplex (interactive agent session)

Spawn:

```
cc agent --input-format stream-json --output-format stream-json \
         [--include-partial-messages] [--interactive-approvals] \
         [--resume <sessionId>] [--fork-session] \
         [--permission-mode plan|acceptEdits|bypassPermissions|auto] \
         [--model <m>] [--provider <p>]
```

- One JSON object per line, both directions. stdout = protocol events,
  stderr = human-readable trace (never parse it).
- On Windows run via `cmd.exe /c` (npm `.cmd` shim) and set env
  `NoDefaultCurrentDirectoryInExePath=1` (blocks repo-local `cc.bat`
  hijack). Kill with `taskkill /T /F` to reap the grandchild.
- Line framing MUST use a carry buffer — a chunk boundary can split a line.

### 1.1 Client → CLI (stdin events)

#### Effective approval mode (optional v1 addition)

IDE clients may set `CC_IDE_MODE_REQUEST_ID` (1–80 alphanumeric/hyphen characters)
and `CC_IDE_REQUESTED_MODE` (`default`, `acceptEdits`, `bypassPermissions`) in the
child environment. A supporting CLI adds `permission_mode_state` to `system/init`:
`{correlation_id, requested, effective, policy_revision}`. The effective mode and
policy digest come from the validated runtime configuration, not the environment
echo. Match the child generation, session ID, correlation ID and requested mode
before displaying it as effective. Missing/invalid acknowledgement is unconfirmed;
a requested mode is never proof of tightened execution. A replacement child must
wait for old-process termination confirmation, independently of this display ACK.

#### Interactive user delivery (optional v1 addition)

`system/init` advertises `user_delivery:{version:1}` when the CLI understands
`delivery` on `type:"user"`. In interactive streams, `"queue"` waits for the
active turn to finish. `"steer"` can move ahead of explicitly queued prompts and
hand off at a safe model or tool boundary. Earlier ordered controls and legacy
input keep their place. When idle, either mode starts a turn. Noninteractive
streams process both in arrival order. Omit `delivery` for legacy behavior.
The `type:"interrupt"` event still aborts only the current turn.

#### Durable input receipts (optional v1 addition)

An explicit canonical session advertises `input_receipts:{version:1}` on
`system/init`. Absent or zero means unsupported. A client may then add
`client_message_id` (1–80 ASCII letters, digits, `_`, `-`) to a user turn.
Keep this ID stable for that session and original submission; a new user
submission gets a new ID. A successful stdin write is **not** durable acceptance.

After the canonical user event and its integrity anchor are committed, before
model dispatch, the CLI emits:

```json
{
  "type": "system",
  "subtype": "input_accepted",
  "session_id": "session-1",
  "client_message_id": "client-1",
  "receipt": {
    "sessionId": "session-1",
    "clientMessageId": "client-1",
    "inputDigest": "<sha256>",
    "eventHash": "<sha256>",
    "duplicate": false
  }
}
```

`inputDigest` binds the original parsed text, image paths, LLM hint, worklog
session and explicit delivery mode, before file/command/image expansion. It is
an opaque value to clients.
`eventHash` identifies the committed user event. Neither proves that execution
started, finished, or succeeded. A crash between append and dispatch can leave
an accepted input without model output; clients MUST NOT automatically replay it.

For a previously accepted matching input the CLI emits the original receipt
with `duplicate:true`, then a terminal `result` with
`subtype:"input_already_accepted"`, `execution_status:"not-reexecuted"` and the
same `client_message_id`. It does not dispatch a second model turn. A conflicting
ID, failed verification or unclassified append failure produces
`error_input_receipt` with `acceptance:"unknown"`; unavailable persistence
produces `acceptance:"rejected"`. Classified disk failures retain
`error_persistence`. No failed append is acknowledged. Accepted submissions are
deduplicated under the canonical writer lock; this is not a claim of exactly-once
external side effects across concurrent CLI processes.

The Node runtime keeps `input.sent`, `input.accepted`, `input.duplicate`,
`input.unknown` and `input.rejected` separate from the execution outcome.
Likewise `approval.sent` records a queued response. Only the CLI's
`approval_resolved` settles the decision. An absent verdict remains unconfirmed.

A result may include `usage_scope` with `delta`, `cumulative` or `unknown`.
The interactive CLI labels main-loop turn counts as deltas. Reconcile individual
requests, compaction and child usage from the session ledger separately.
The SDK keeps the latest observation in `evidence.usage`, sums only explicit
deltas in `evidence.totalUsage`, and omits missing counters. A missing scope is
unknown. Replaying the same trace and sequence does not add another delta.

After a lost ACK or host reload, reconcile **read-only**:

```sh
cc session show <session-id> --json --input-receipt <client-message-id>
```

The response is `{schema:"chainlesschain.input-receipt/v1",sessionId,
clientMessageId,accepted,receipt}`. It verifies the complete canonical chain and
anchor, retains receipts across context compaction, and never runs the agent.
Missing/unreadable or unverified canonical storage is an error, not
`accepted:false`. A successful negative lookup is a point-in-time observation,
not permission to retry while an earlier sender may still be live. This lookup
currently scans history in O(N). Pagination and `--limit` cannot be combined.
This protocol does not itself persist UI drafts or restore approval/question
authority; hosts must preserve pending input separately and never replay stale
interactive decisions.

#### Terminal transcript references

A persisted stream-json turn may include optional `result.transcript_refs` with
schema `chainlesschain.session-transcript-references/v1`, `sessionId`, required
`assistantEventId` and optional `userEventId` / `clientMessageId`. Event IDs are
64-character lowercase hex hashes. The SDK forwards these fields unchanged.
Older CLIs and turns without a confirmed assistant append omit them; duplicate
input acknowledgements never claim a final-answer reference. An error result may
still reference a saved final answer.

These are display associations, not input acceptance or execution permissions.
Consumers must validate originating child/session/view ownership, match the
outer result's session ID and read verified history rows with the expected role
before merging. Equal text cannot identify rows, and one final-answer identity
does not apply to preceding tool cards or every partial stream segment. See the
[history update contract](../../cli/docs/SESSION_TRANSCRIPT_CHANGES.md) for row
identity, cursor, coverage and retention rules. VS Code consumes these references
with verified history updates; JetBrains still uses snapshot reads. Protocol
validation alone does not implement a host's live/durable merge.

#### Other stdin events

Local image admission uses at most eight paths per CLI turn (IDE
composers may impose a smaller limit), at most 20 MiB combined file bytes and
40 megapixels per declared image canvas. Excess input is rejected rather than
silently truncated. The CLI checks PNG/JPEG/GIF/WebP headers against the file
extension, scans at most 1 MiB for dimensions, and reads a bounded regular-file
descriptor. Concurrent file growth/truncation or observed metadata changes
reject the turn; the stream remains available for subsequent inputs. These
are header and byte admission limits, not full codec decoding, animation-frame
limits or a bound on filesystem latency.

| Event            | Shape                                                                                                                                         | Notes                                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| capability hello | `{"type":"hello","protocol_version":int?,"min_protocol_version":int?,"features":[str...]?}`                                                   | optional first line; negotiates a common level — see 1.2.2. CLI replies `system/negotiated`                                                                      |
| user turn        | `{"type":"user","text":str,"images":[path...]?,"llm":{provider,model,baseUrl?,apiKey?}?}`                                                     | ≤ 8 images honored; `llm` switches this turn's model only                                                                                                        |
| interrupt        | `{"type":"interrupt"}`                                                                                                                        | aborts in-flight turn, session survives                                                                                                                          |
| compact          | `{"type":"compact"}`                                                                                                                          | manual history compaction between turns                                                                                                                          |
| approval verdict | `{"type":"approval","id":str,"decision":ApprovalDecision,"approve":bool,"binding":str}`                                                       | answers an `approval_request`; `decision` is canonical, `binding` MUST echo the request for approval, and `approve` is an N-1 compatibility bit that must agree  |
| legacy approval  | `{"type":"approval","id":str,"approve":bool}`                                                                                                 | N-1 compatibility for direct boolean responders; grants only the current call and cannot create a reusable permission                                            |
| question answer  | `{"type":"answer","id":str,"answer":unknown\|null,"binding":InteractionBinding?}`                                                             | `null` cancels; when `question_request.binding` is present it MUST be echoed unchanged; object answers are used by MCP elicitation                               |
| plan control     | `{"type":"plan","action":"enter"\|"approve"\|"reject"\|"revise"\|"regenerate","review":{"snapshot":str,"comments":[],"executionLock":obj?}?}` | plan-mode UI; decisions/revisions may carry bounded Markdown, structured comments, and an audit-only requested lock; CLI derives the authoritative approval lock |
| feedback         | `{"type":"feedback","turn_id":str?,"kind":"positive"\|"negative"\|"correction","comment":str?}`                                               | PDH self-learning                                                                                                                                                |
| assist resume    | `{"type":"resume","token":str?,"action":"completed"\|"skip"}`                                                                                 | PDH guided collection                                                                                                                                            |
| session command  | `{"type":"slash_command","request_id":str,"command":str,"args":str}`                                                                          | read-only live-session query; one correlated `slash_command_result`, no model turn                                                                               |

### 1.2 CLI → client (stdout events)

| `type`                                                          | Key fields                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `system` (`subtype:"init"`)                                     | `session_id` (resume id — persist this), `model`, `provider`, `permission_mode`, `tools[]`, `resumed_messages`, `slash_commands[]`, `runtime_capabilities?` (read-only binary capability manifest)                                                                                                                                                                            |
| `system` (`subtype:"negotiated"`)                               | `protocol_version` (agreed, or null), `features[]`, `downgraded`, `disabled_features[]?`, `ok`, `reason?` — reply to a `hello`, see 1.2.2                                                                                                                                                                                                                                     |
| `system` (`subtype:"end"`)                                      | `turns`                                                                                                                                                                                                                                                                                                                                                                       |
| `stream_event`                                                  | `event.type:"content_block_delta"`, `event.delta` = `{type:"text_delta",text}` or `{type:"thinking_delta",thinking}`                                                                                                                                                                                                                                                          |
| `tool_use`                                                      | `tool`, `args`, `id?` (`tu-<n>`, additive — see 1.2.1)                                                                                                                                                                                                                                                                                                                        |
| `tool_result`                                                   | `tool`, `is_error`, `error?`, `result?`, `id?` (pairs with the same `tool_use`), `permission_decision_id?`, `permission_decision?` (bounded/redacted runtime verdict)                                                                                                                                                                                                         |
| `token_usage`                                                   | `usage:{input_tokens,output_tokens,cache_read_input_tokens,cache_creation_input_tokens}`                                                                                                                                                                                                                                                                                      |
| `approval_request`                                              | `id`, `session_id`, `tool`, `command`, `risk`, `rule`, `reason`, `binding` — tool is BLOCKED until answered; structured approval MUST echo `binding`; CLI fails closed after `CC_APPROVAL_TIMEOUT_MS` (default 120 s)                                                                                                                                                         |
| `approval_resolved`                                             | `id`, `approved`, `decision`, `via` — canonical decision and final fail-closed outcome used to settle UI cards                                                                                                                                                                                                                                                                |
| `question_request` / `question_resolved`                        | `id`, `question`, `options?`, `multiSelect?`, `mode:"blocking"\|"deferred"?`, `blocking?`, `purpose?`, `context_revision?`, `binding?:{backgroundAgentId,sessionId,turnId,toolUseId,sequence}` (needs env `CC_INTERACTIVE_QUESTIONS=1`); deferred is restricted to preference/information and never grants authority; a bound answer missing or changing any field is ignored |
| MCP elicitation (as `question_request`)                         | same fields plus `metadata.kind:"mcp_elicitation"`, `server`, `requestId`, `mode:"form"\|"url"`, `requestedSchema?`, `elicitationId?`, `url?`, `urlHost?`; URL mode requires explicit consent and an HTTPS URL with no credentials; the host answers with the same `id` and binding, and URL acceptance carries no form content                                               |
| `elicitation_deferred`                                          | bounded non-interactive fallback: `server`, `request_id`, `mode`, `message`, `requested_schema?`, `elicitation_id?`, `url?`, `url_host?`, `reason`, `wire_action:"decline"`                                                                                                                                                                                                   |
| `elicitation_complete`                                          | accepted URL flow completed out of band: `server`, `elicitation_id`; unknown or duplicate completion notifications are ignored by the MCP client                                                                                                                                                                                                                              |
| `plan_update`                                                   | `active`, `state`, `plan_id`, `plan_version`, `previous_plan_id?`, `items[]{id,title,tool,impact,status,turn?,tool_use_id?,started_at?,completed_at?,error?}`, `risk{level,totalScore}`, `execution_lock?{planId,permissionMode,approvedItemIds[],allowedTools[],createdAt}`                                                                                                  |
| `compaction`                                                    | history-trim stats                                                                                                                                                                                                                                                                                                                                                            |
| `compaction-degraded` / `compaction_usage_unknown`              | explicit degraded or unknown-accounting outcome; consumers must not infer successful semantic compaction                                                                                                                                                                                                                                                                      |
| `stream_retry`                                                  | provider retry notice                                                                                                                                                                                                                                                                                                                                                         |
| `iteration_warning` / `iteration_budget_exhausted`              | `message` / `budget`                                                                                                                                                                                                                                                                                                                                                          |
| `cost_budget_exhausted`                                         | session cost ceiling and accounted spend at the stopping boundary                                                                                                                                                                                                                                                                                                             |
| `checkpoint`                                                    | workspace checkpoint identity and related tool metadata                                                                                                                                                                                                                                                                                                                       |
| `hook_started` / `hook_progress` / `hook_response`              | redacted Hook v2 lifecycle projection when explicitly enabled                                                                                                                                                                                                                                                                                                                 |
| `subagent_started` / `subagent_progress` / `subagent_completed` | bounded child-agent lifecycle projection when Hook events are enabled                                                                                                                                                                                                                                                                                                         |
| `remote_control`                                                | remote-approval pairing or unavailable status                                                                                                                                                                                                                                                                                                                                 |
| `recovery_degraded`                                             | a durable recovery authority could not be fully restored; the companion terminal result remains authoritative                                                                                                                                                                                                                                                                 |
| `question_response_rejected`                                    | an answer failed its exact interaction binding                                                                                                                                                                                                                                                                                                                                |
| `structured_result`                                             | per-turn JSON Schema validation verdict and structured value/errors                                                                                                                                                                                                                                                                                                           |
| `session_error`                                                 | SDK-side process/session transport failure projected as an event                                                                                                                                                                                                                                                                                                              |
| `raw`                                                           | non-protocol stdout; `subtype:"provider_fallback"` / `"version_skew"`                                                                                                                                                                                                                                                                                                         |
| `user`                                                          | echo of accepted input (`--replay-user-messages`)                                                                                                                                                                                                                                                                                                                             |
| `feedback_ack` / `resume_ack`                                   | PDH round-trip acks                                                                                                                                                                                                                                                                                                                                                           |
| `slash_command_result`                                          | `request_id`, `command`, `ok`; success has `text`, failure has `error:{code,message}`; does not replace or terminate a turn                                                                                                                                                                                                                                                   |
| `result`                                                        | Turn outcome or input receipt. `subtype`, `is_error`, `result`, `session_id`, `num_turns`, `duration_ms`, `tool_calls`, `usage`, `usage_scope?`, `denials?`, `client_message_id?`, `acceptance?`, `execution_status?`                                                                                                                                                         |

Unknown `type`s MUST be ignored (forward compatibility), not treated as errors.
The canonical known discriminator inventory is
`$defs.AgentStreamEventType` in `@chainlesschain/agent-protocol/schema`; the
protocol and SDK packages expose generated constants/validators from that same
definition. `$defs.AgentStreamEventPayload` is the one-to-one payload union and
`$defs.CanonicalAgentStreamEvent` combines it with the common envelope.
TypeScript, Python, Kotlin, and Swift bindings are generated from those
definitions. Strict payload validation is opt-in: the transport envelope still
accepts and preserves unknown future `type` values until a consumer upgrades.

`runtime_capabilities`, when present on `system/init`, has the shape
`{schema:"chainlesschain.runtime-capabilities/v1", schema_version:1,
manifest_digest, features[], mcp{}, sandbox_engines[]}`. It describes the
runtime surface compiled into the CLI and is also returned by
`cc agent --capabilities`. It is informational only. The effective permission
mode, loaded sources, tool allow-list, and sandbox posture for this run remain
authoritative, so clients MUST NOT treat a listed capability as an execution
grant.

#### 1.2.1 Additive v1 fields (`seq`, `trace_id`, tool-call `id`, permission verdict)

Advertised in `cc agent --capabilities` → `features.event_seq` /
`features.trace_id` / `features.tool_use_id` /
`features.permission_decision`. All are **optional** — consumers MUST tolerate
their absence (older CLIs never send them) and MUST NOT change behavior solely
because they are missing.

- **`seq`** (every stdout line): 1-based, monotonically increasing emit
  sequence number, unique within one session process. Use it to order /
  de-duplicate relayed lines; do NOT require gap-free numbering across
  reconnects or transports that re-frame lines.
- **`trace_id`** (every stdout line): a run-scoped correlation id repeated
  unchanged on every line of the run. Callers MAY inject it via `--trace-id`
  or the `CC_TRACE_ID` env var to trace one run end-to-end across their own
  logs, the CLI, the transcript and diagnostic bundles; otherwise the CLI
  mints one per process. It is distinct from `session_id` (which a resume
  reuses across processes) — two runs resuming the same session get
  different `trace_id`s. An injected id is sanitized to a single safe token
  (`[A-Za-z0-9._:-]`, ≤128 chars).
- **`tool_use.id` / `tool_result.id`**: per-session tool-call correlation
  id (`tu-<n>`, 1-based). A `tool_result` carries the id of the
  `tool_use` it settles, so UIs can pair calls without relying on
  adjacency. Without ids, pairing stays adjacency-based (a `tool_result`
  follows its `tool_use`), exactly as before.
- **`tool_result.permission_decision`**: additive `v1` explanation when the
  runtime exposes a structured policy/approval verdict. It carries the stable
  `permission_decision_id`, tool, decision, deciding source (`via`), matched
  rule, reason, and a bounded consulted-layer chain. Negotiation preserves or
  strips the object and its `permission_decision_id` atomically under one
  `permission_decision` feature; it never negotiates the pair independently.
  The CLI is authoritative; clients render this object but MUST NOT use it to
  re-authorize a side effect. Text is secret-redacted before it reaches the
  wire. Absence does not prove that a call was ungated or allowed.

#### 1.2.2 Capability negotiation + N / N-1 downgrade

The manifest above is one-directional (the CLI states what it can do). A
client MAY instead **negotiate**: send a `hello` as its first stdin line
declaring the protocol range and the wire features (1.2.1) it understands,
and the CLI picks a common level, stepping DOWN when the two disagree, then
honors it for the rest of the run. This is what lets a v1-only client stay
correct once a v2 line shape ships. It is fully optional — a client that
never sends `hello` gets full current-version behavior, byte-for-byte
unchanged.

- **`protocol_version`** = highest the client can parse; **`min_protocol_version`**
  = lowest it will accept (defaults to `protocol_version`). The CLI advertises
  its own range as `protocol_version` / `min_protocol_version` in
  `cc agent --capabilities`.
- **Agreed version** = `min(client.max, server.max)`. If that is below
  `max(client.min, server.min)` the ranges don't overlap → the CLI replies
  `ok:false` and keeps its own baseline (it never emits a shape the client
  can't read).
- **`features`** narrows the additive fields: send the array to accept only a
  subset (e.g. `["trace_id"]` → the CLI stops stamping `seq`); omit it to
  accept whatever the agreed version offers. A field whose minimum version is
  above the agreed version is dropped (an N-only field on an N-1 session).
- The CLI echoes the outcome once as `system/negotiated`
  (`protocol_version`, `features[]`, `downgraded`, `disabled_features[]`,
  `ok`, `reason?`). `downgraded:true` means the agreed version or feature set
  is below the CLI's own maximum.

Source of truth: `packages/cli/src/lib/capability-negotiation.js`
(`negotiateProtocol`), mirrored by the JetBrains twin
`CapabilityNegotiation.java`; both are pinned to the shared fixture
`packages/cli/__tests__/fixtures/capability-negotiation-cases.json`.

### 1.3 SDK contracts built on this

#### App Server turn steering

An App Server that negotiates `turn_steering` accepts `turn/steer` with
`{ threadId, turnId, input, idempotencyKey? }`. `input` is non-command text of
at most 16 KiB. The turn must belong to the addressed thread and be active.

`{ turnId, itemId, status: "queued" }` acknowledges a pending instruction.
Retry the same payload with the same `idempotencyKey` to receive its existing
acknowledgement on that connection. The server retains at most 16 pending
instructions per active turn. When the runtime reaches a safe boundary, the
server records the instruction as a `user_message` item under the same turn
and continues from the saved context. Completed tool results are preserved.
`turn/interrupt` still stops the active turn and discards pending steering.
The terminal `turn/completed` notification describes the whole turn, including
any continuation. Check for the `user_message` item to verify delivery and
the terminal notification for the final turn status.

- **Approval callback**: supplying an approval handler implies
  `--interactive-approvals`; each `approval_request` is answered with a
  canonical `ApprovalDecision` plus the unchanged request `binding`. Boolean
  callback results remain source-compatible and normalize to `acceptOnce` or
  `decline`; invalid/throwing handlers produce a structured decline (fail
  closed, matching the CLI's own timeout behavior).
- **Question callback**: `AgentSession` automatically echoes the opaque
  `question_request.binding` on both successful and failed/cancelled callback
  answers. Custom clients MUST do the same; the runtime is the only binding
  resolver. `blocking` remains the default. A `deferred` question returns a
  pending receipt immediately, may only collect preference/information, and its
  later answer is user context rather than an approval or permission grant.
- **MCP elicitation callback**: `onElicitation` receives both form and URL
  requests. A URL request exposes `metadata.url` and `metadata.urlHost`; hosts
  must show the full HTTPS URL and obtain explicit consent before opening it.
  `AgentSession` also emits typed `elicitation_deferred` and
  `elicitation_complete` lifecycle events. URL-mode sensitive input remains
  out of band and is never returned as `content`.
- **Session resume**: persist `session_id` from `system/init`; pass it back
  as `--resume <id>` (optionally `--fork-session`). `resumed_messages > 0`
  confirms the transcript was restored.
- **Checkpoints**: workspace file snapshots via
  `cc checkpoint create|list|show|restore --json`.
- **Session listing**: `cc session list --json`, `cc session show <id> --json`.

## 2. Background-session pipe (attach to a running agent)

Endpoint: Windows named pipe `\\.\pipe\cc-bg-<id>` / POSIX socket
`~/.chainlesschain/background-agents/<id>.sock`. Token comes from the 0600
state file `~/.chainlesschain/background-agents/<id>.json` → `transport.token`.

- client → worker: `{"type":"hello","token"}` · `{"type":"prompt","text"}` ·
  `{"type":"interaction_response","requestId","binding","answer"}` ·
  `{"type":"status"}` · `{"type":"stop"}` · `{"type":"detach"}`
- worker → client: `{"type":"hello",...status}` · `{"type":"accepted","queued"}` ·
  `{"type":"interaction_request","requestId","binding","question",...}` ·
  `{"type":"status",...}` · `{"type":"stopping"}` · `{"type":"error","message"}` ·
  `{"type":"turn-started","turn","prompt"}` · `{"type":"turn-ended","turn","exitCode"}` ·
  `{"type":"idle","turn"}` · `{"type":"closing"}`

Handshake: send `hello` within 5 s of connecting or the worker drops the
socket. Wrong token → immediate destroy.

## 3. bg-\* WebSocket relay (web-panel)

Request/reply routes on the CLI's WS gateway: `bg-list` · `bg-view` ·
`bg-attach` · `bg-prompt {bgId,text}` · `bg-stop-turn` · `bg-detach` ·
`bg-answer {bgId,requestId,binding,answer}` · `bg-stop` · `bg-rename` ·
`bg-resume`.

Unsolicited pushes while attached, each stamped with a per-attachment
monotonic 1-based `seq` (additive — older clients ignore it):
`{"type":"bg-event","bgId","seq","event":<worker event>}` and
`{"type":"bg-log","bgId","seq","chunk"}`.

Gap replay (reconnect resilience): a client tracks the last `seq` it saw and,
on a re-attach after a WS blip, sends `bg-attach {bgId, sinceSeq}`. If the relay
is still live, it re-pushes the frames after `sinceSeq` (bounded buffer) and the
`bg-attach` reply carries `latestSeq`, `replayed` (count) and `replayTruncated`.
`replayTruncated:true` means the missed range was already evicted — the client
must full-resync from the log tail. Every `bg-attach` reply carries `latestSeq`;
a fresh (non-`reattached`) reply means a new relay whose `seq` restarts at 1, so
the client resets its gap tracker. Symmetric to the control-plane
`RemoteCommandLedger` (`replaySince(cursor)`); shared core in
`packages/cli/src/lib/event-seq-replay.js` (`EventReplayBuffer` producer +
`SeqGapTracker` consumer).

Backpressure: if the client drains too slowly (`ws.bufferedAmount` over a high
water), the relay sheds droppable frames (`bg-log`) while always delivering
critical ones (`bg-event`). Dropped frames are still recorded, so the seq gap on
the next delivered frame trips the `sinceSeq` replay above. The relay marks the
episode with `{"type":"bg-lag","bgId","lagging":true}` and its end with
`{"type":"bg-lag","bgId","lagging":false,"dropped","latestSeq"}` (no `seq` —
out-of-band control). A client SHOULD surface a "catching up" affordance on lag
and MAY eagerly `bg-attach {sinceSeq}` on recovery. Policy core:
`packages/cli/src/lib/backpressure-policy.js`.

Security: `transport.token` never crosses the WS boundary — the gateway
performs the pipe handshake itself and exposes only `interactive:true|false`.

## 4. Remote Control question answers

A paired remote device answers a mirrored question by publishing
`{"type":"question.answer","requestId","binding","answer"}` through
`remote-session-publish`. The server accepts this control only from an
authenticated device granted `prompt` (or stronger) scope. Observe-only
devices are rejected, a complete binding is mandatory, and the session
runtime still performs the authoritative exact-field comparison.
