---
name: incident-replay
description: Reconstruct ChainlessChain task incidents involving retries, interrupted approvals, stale state or duplicate effects.
---

Group by task ID, then split runs by trace and protocol generation. Compare sequence numbers within each run. Page the durable store from the last confirmed cursor. Inspect approval binding, tool ID, execution receipt and rendered result before retrying an operation.

Use `npm run runtime:event-recovery -w packages/cli` for an isolated lease replay. Confirm the stale owner cannot repeat the effect. Keep provider interruptions and local persistence failures distinct. Redact raw prompts and credentials from shared evidence.
