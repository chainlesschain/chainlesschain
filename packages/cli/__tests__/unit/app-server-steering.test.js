import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { agentLoop } from "../helpers/test-model-egress.js";
import { CliAgentKernelAdapter } from "../../src/lib/app-server/cli-agent-kernel-adapter.js";
import { JSON_RPC_ERROR } from "../../src/lib/app-server/protocol.js";
import { MemoryRolloutStore } from "../../src/lib/app-server/rollout-store.js";
import { CcAppServer } from "../../src/lib/app-server/server.js";
import { _deps as sandboxDependencies } from "../../src/lib/agent-sandbox.js";

const threadId = "test-steering-thread";
const turnId = "test-steering-turn";
const original = "Prepare a release.";
const revised = "Inspect only. Do not write.";
const completed = "I inspected the files.";

it.each(["compacted", "degraded", "finishing", "interrupted"])(
  "handles App Server steering when the first request is %s",
  async (scenario) => {
    const tempRoot = path.resolve(os.tmpdir());
    const fixturePrefix = path.join(tempRoot, "cc-app-steering-");
    const profile = mkdtempSync(fixturePrefix);
    const cwd = path.join(profile, "workspace");
    mkdirSync(cwd);
    vi.stubEnv("CHAINLESSCHAIN_HOME", path.join(profile, "config"));
    vi.stubEnv(
      "CHAINLESSCHAIN_SECURITY_ANCHOR_HOME",
      path.join(profile, "anchors"),
    );
    // The fixture exercises only model dispatch via the in-process fake provider.
    const sandboxProbe = vi
      .spyOn(sandboxDependencies, "spawnSync")
      .mockReturnValue({ status: 0, stdout: "test" });
    const compactionStarted = Promise.withResolvers();
    const releaseCompaction = Promise.withResolvers();
    const modelRequests = [];
    const notifications = [];
    let compacted = false;
    const finishing = scenario === "finishing";
    const kernel = new CliAgentKernelAdapter({
      cwd,
      sandboxEngine: "docker",
      sessionOptions: { expandFileRefs: false },
      dependencies: {
        bootstrap: async () => ({ db: null }),
        getApprovalGate: async () => null,
        agentLoop: (messages, options) => {
          if (!finishing && !compacted) {
            messages.splice(
              -1,
              0,
              { role: "user", content: "old question one" },
              { role: "assistant", content: "old answer one" },
              { role: "user", content: "old question two" },
              { role: "assistant", content: "old answer two" },
            );
          }
          return agentLoop(messages, {
            ...options,
            autoCompact: true,
            autoMicroCompact: false,
            _autoCompactor: {
              shouldAutoCompact: () => !finishing && !compacted,
              compress: async (rows) => {
                compacted = true;
                compactionStarted.resolve();
                await releaseCompaction.promise;
                if (scenario === "degraded")
                  throw new Error("fixture compactor unavailable");
                return {
                  messages: [
                    rows[0],
                    { role: "assistant", content: "summary" },
                    rows.at(-1),
                  ],
                  stats: {
                    saved: 0,
                    canonicalAlreadySettled: true,
                    canonicalReceipt: { status: "committed" },
                  },
                };
              },
            },
            chatFn: async (rows) => {
              modelRequests.push(rows.map(({ content }) => content));
              if (finishing && modelRequests.length === 1) {
                compactionStarted.resolve();
                await releaseCompaction.promise;
              }
              return {
                message: { role: "assistant", content: completed },
                usage: { prompt_tokens: 1, completion_tokens: 1 },
              };
            },
          });
        },
      },
    });
    const store = new MemoryRolloutStore();
    const server = new CcAppServer({
      store,
      kernel,
      send: (event) => notifications.push(event),
    });
    let rpcId = 0;
    const rpc = (method, params) =>
      server.receive({ jsonrpc: "2.0", id: ++rpcId, method, params });
    try {
      const initialized = await rpc("initialize", {
        protocolVersion: 1,
        minimumProtocolVersion: 1,
        client: { name: "test", version: "1" },
        features: ["turn_steering"],
      });
      expect(initialized.result.features).toEqual(["turn_steering"]);
      await rpc("thread/start", { threadId });
      await rpc("turn/start", { threadId, turnId, input: original });
      // Surface startup failures rather than waiting for a compaction that will never run.
      await Promise.race([
        compactionStarted.promise,
        server.activeTurns.get(threadId).settled.then((turn) => {
          if (!compacted && !finishing)
            throw new Error(
              `Turn ended before compaction: ${JSON.stringify(turn)}`,
            );
        }),
      ]);

      const stale = await rpc("turn/steer", {
        threadId,
        turnId: "another-turn",
        input: revised,
      });
      expect(stale.error.code).toBe(JSON_RPC_ERROR.NOT_FOUND);
      const request = {
        threadId,
        turnId,
        input: revised,
        idempotencyKey: "steering-once",
      };
      const queued = await rpc("turn/steer", request);
      expect(queued.result).toMatchObject({ turnId, status: "queued" });
      expect((await rpc("turn/steer", request)).result).toEqual(queued.result);

      if (scenario === "interrupted") {
        for (let index = 1; index < 16; index++) {
          expect(
            (
              await rpc("turn/steer", {
                threadId,
                turnId,
                input: `Pending adjustment ${index}`,
              })
            ).result.status,
          ).toBe("queued");
        }
        expect(
          (
            await rpc("turn/steer", {
              threadId,
              turnId,
              input: "One adjustment too many",
            })
          ).error.code,
        ).toBe(JSON_RPC_ERROR.OVERLOADED);
      }

      const active = server.activeTurns.get(threadId);
      const stop =
        scenario === "interrupted"
          ? rpc("turn/interrupt", { threadId, turnId })
          : null;
      if (stop)
        await vi.waitFor(() =>
          expect(active.turn.interruptRequested).toBe(true),
        );
      releaseCompaction.resolve();
      if (stop) expect((await stop).result.physicallySettled).toBe(true);
      await expect(active.settled).resolves.toMatchObject({
        id: turnId,
        status: stop ? "interrupted" : "completed",
      });

      const steeringItems = notifications.filter(
        (message) =>
          message.method === "item/completed" &&
          message.params.item.id === queued.result.itemId,
      );
      const turnCompletions = notifications.filter(
        (message) => message.method === "turn/completed",
      );
      expect(turnCompletions).toHaveLength(1);
      expect(steeringItems).toHaveLength(stop ? 0 : 1);
      if (stop) {
        expect(modelRequests).toHaveLength(0);
        expect(
          store
            .read(threadId)
            .filter((event) => event.item_id?.startsWith("steering:")),
        ).toHaveLength(0);
        const next = await rpc("turn/start", {
          threadId,
          input: "Next independent request.",
        });
        expect(next.result.turn).toBeDefined();
        await vi.waitFor(() =>
          expect(
            notifications.filter(
              (message) => message.method === "turn/completed",
            ),
          ).toHaveLength(2),
        );
        expect(modelRequests).toHaveLength(1);
        expect(modelRequests[0]).not.toContain(revised);
      } else {
        expect(modelRequests).toHaveLength(finishing ? 2 : 1);
        expect(modelRequests.at(-1).at(-1)).toBe(revised);
        expect(
          modelRequests.at(-1).filter((content) => content === revised),
        ).toHaveLength(1);
        expect(steeringItems[0].params.item).toMatchObject({
          turnId,
          content: { text: revised },
        });
        expect(
          store
            .read(threadId)
            .filter((event) => event.item_id === queued.result.itemId),
        ).toHaveLength(1);
      }
    } finally {
      releaseCompaction.resolve();
      await server.close();
      sandboxProbe.mockRestore();
      vi.unstubAllEnvs();
      if (path.resolve(profile).startsWith(fixturePrefix))
        rmSync(profile, { recursive: true, force: true });
    }
  },
  15_000,
);
