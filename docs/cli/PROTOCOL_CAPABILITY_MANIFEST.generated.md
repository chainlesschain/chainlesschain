# Agent Protocol Capability Manifest (generated)

Protocol version **1** (negotiates down to **1**).

## Negotiable wire features

| Feature               | Min version | Line field                                    | Description                                                                             |
| --------------------- | ----------- | --------------------------------------------- | --------------------------------------------------------------------------------------- |
| `event_seq`           | 1           | `seq`                                         | every stream-json stdout line carries a monotonic per-run `seq`                         |
| `tool_use_id`         | 1           | `tool_use_id`                                 | tool_use / tool_result lines carry a pairing `id` ("tu-<n>")                            |
| `permission_decision` | 1           | `permission_decision, permission_decision_id` | gated tool_result lines may carry a redacted permission decision and its correlation id |
| `trace_id`            | 1           | `trace_id`                                    | each line carries a run-scoped, caller-injectable `trace_id` for IDE ↔ CLI correlation  |

## Permission modes

`default`, `manual`, `auto`, `dontAsk`, `plan`, `acceptEdits`, `bypassPermissions`

## Runtime capability advertisement

`system/init` and `cc agent --capabilities` expose a read-only `chainlesschain.runtime-capabilities/v1` manifest. It describes the binary surface and does not grant execution authority. The effective permission mode, loaded sources, tool list and sandbox posture remain authoritative for each run.

Manifest digest: `141197b4b2958899`. Runtime flags: `bare`, `safe_mode`, `ephemeral`, `background`, `worktree`, `checkpoint`, `json_schema_output`, `partial_messages`, `interactive_approvals`, `permission_prompt_tool`, `remote_control`.
