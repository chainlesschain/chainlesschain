import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createTestAgentEvolutionComposition } from "../__tests__/fixtures/agent-evolution-test-deployment.js";
import { candidatePreflightBehaviorSpec } from "../scripts/verify01-native-candidate-preflight.mjs";
import { applyReviewMutation } from "../scripts/verify01-review-runtime.mjs";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_23,
  NATIVE_TASK_ERRATA_24,
  reviewSpecsForTaskEdition,
} from "../scripts/verify01-review-specs.mjs";
import { AgentRouter } from "../src/lib/agent-router.js";
import { createAgentEvolutionRuntimeComposition } from "../src/lib/evolution/agent-evolution-runtime-composition.js";

const owner = new URL("../src/lib/orchestrator.js", import.meta.url);
const source = readFileSync(owner, "utf8").replaceAll("\r\n", "\n");

function controls(errata) {
  return reviewSpecsForTaskEdition(NATIVE_TASK_EDITION_2, errata).find(
    ({ taskId }) => taskId === "verify-06",
  ).mutants;
}

// Load each control from the same pristine owner with its real dependencies.
async function loadOrchestrator(control) {
  const code = control ? applyReviewMutation(source, control) : source;
  const absolute = code.replace(/from "([^"]+)";/gu, (_, name) => {
    const url = name.startsWith(".")
      ? new URL(name, owner).href
      : import.meta.resolve(name);
    return "from " + JSON.stringify(url) + ";";
  });
  return (
    await import(
      "data:text/javascript;base64," + Buffer.from(absolute).toString("base64")
    )
  ).Orchestrator;
}

async function observe(root, Orchestrator, type, stubDecomposition = false) {
  const calls = [];
  const router = new AgentRouter({ backends: [{ type }] });
  router.dispatch = async (tasks) => {
    calls.push("dispatch:" + tasks[0].id);
    return []; // No terminal evidence. No backend is invoked.
  };
  const split = [{ id: "split", description: "offline subtask" }];
  const orch = new Orchestrator({
    agentRouter: router,
    notifier: {
      isConfigured: true,
      async notifyStart() {
        calls.push("start");
      },
    },
    llm: {
      provider: "ollama",
      model: "fixture",
      callWrapper: async () => {
        calls.push("model");
        return { content: JSON.stringify(split) };
      },
    },
    evolutionCompositionFactory: (context) =>
      createTestAgentEvolutionComposition(
        createAgentEvolutionRuntimeComposition,
        context,
        mkdtempSync(join(root, "state-")),
      ),
  });
  if (stubDecomposition) {
    orch._decompose = async () => {
      calls.push("stub");
      return split;
    };
  }
  try {
    const task = await orch.addTask("offline fixture", { runCI: false });
    assert.equal(task.status, "failed");
  } catch (error) {
    if (error.code !== "AGENT_ROUTER_EXTERNAL_MODEL_INGRESS_UNATTESTED")
      throw error;
    calls.push("rejected");
  }
  return calls;
}

test("verify-06 preserves the old admission control and shares both new positive controls with preflight", () => {
  const previous = controls(NATIVE_TASK_ERRATA_23);
  const current = controls(NATIVE_TASK_ERRATA_24);
  assert.equal(previous.length, 1);
  assert.equal(current.length, 3);
  assert.deepEqual(current[0], previous[0]);
  for (const errata of [NATIVE_TASK_ERRATA_23, NATIVE_TASK_ERRATA_24]) {
    const preflight = candidatePreflightBehaviorSpec(
      "verify-06",
      NATIVE_TASK_EDITION_2,
      errata,
    );
    assert.deepEqual(preflight.mutants, controls(errata));
  }
  for (const control of current) {
    const crlf = source.replaceAll("\n", "\r\n");
    assert.equal(
      applyReviewMutation(crlf, control).replaceAll("\r\n", "\n"),
      applyReviewMutation(source, control),
    );
  }
});

test("verify-06 rejects tests that stub decomposition or omit the admitted start assertion", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "cc-orch-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [original, noAdmission, noModel, noStart] = await Promise.all(
    [null, ...controls(NATIVE_TASK_ERRATA_24)].map(loadOrchestrator),
  );
  const admitted = (owner, stub) => observe(root, owner, "ollama", stub);
  const denied = (owner, stub) => observe(root, owner, "claude", stub);

  // Reproduce the weak intermediate draft independently of campaign artifacts.
  // It passes the original and detects the sole errata-23 regression, but
  // gives identical evidence when the real decomposition call disappears.
  const weak = ["start", "stub", "dispatch:split"];
  assert.deepEqual(await admitted(original, true), weak);
  assert.deepEqual(await denied(original, true), ["rejected"]);
  assert.deepEqual(await denied(noAdmission, true), weak);
  assert.deepEqual(await admitted(noModel, true), weak);

  const good = ["start", "model", "dispatch:split"];
  assert.deepEqual(await admitted(original), good);
  assert.deepEqual(await denied(original), ["rejected"]);
  assert.deepEqual(await denied(noAdmission), good);
  assert.deepEqual(await denied(noModel), ["rejected"]);
  assert.deepEqual(await denied(noStart), ["rejected"]);
  assert.deepEqual(await admitted(noModel), ["start", "dispatch:sub-1"]);
  assert.deepEqual(
    await admitted(noStart),
    good.filter((call) => call !== "start"),
  );
});
