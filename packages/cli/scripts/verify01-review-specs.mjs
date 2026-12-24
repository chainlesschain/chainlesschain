// Frozen VERIFY-01 acceptance mutations. These are evaluator specifications,
// never agent answers or evidence of an executed provider/IDE task. Mutants are
// applied one at a time to disposable copies; the frozen plan is unchanged.
// sourcePath may name the behavior owner behind a catalog sourcePaths entry.
// Such a mutation-only mapping never expands task allowedChangedPaths.
export const NATIVE_TASK_EDITION_2 = "native-maintenance-36plus9/v2";
export const NATIVE_TASK_ERRATA_6 = "native-maintenance-36plus9/v2-errata-6";
export const NATIVE_TASK_ERRATA_7 = "native-maintenance-36plus9/v2-errata-7";
export const NATIVE_TASK_ERRATA_8 = "native-maintenance-36plus9/v2-errata-8";
export const NATIVE_TASK_ERRATA_9 = "native-maintenance-36plus9/v2-errata-9";
export const NATIVE_TASK_ERRATA_10 = "native-maintenance-36plus9/v2-errata-10";
export const NATIVE_TASK_ERRATA_11 = "native-maintenance-36plus9/v2-errata-11";
export const NATIVE_TASK_ERRATA_12 = "native-maintenance-36plus9/v2-errata-12";
export const NATIVE_TASK_ERRATA_13 = "native-maintenance-36plus9/v2-errata-13";
export const NATIVE_TASK_ERRATA_14 = "native-maintenance-36plus9/v2-errata-14";
export const NATIVE_TASK_ERRATA_15 = "native-maintenance-36plus9/v2-errata-15";
export const NATIVE_TASK_ERRATA_16 = "native-maintenance-36plus9/v2-errata-16";
export const NATIVE_TASK_ERRATA_17 = "native-maintenance-36plus9/v2-errata-17";
export const NATIVE_TASK_ERRATA_18 = "native-maintenance-36plus9/v2-errata-18";
export const NATIVE_TASK_ERRATA_19 = "native-maintenance-36plus9/v2-errata-19";
export const NATIVE_TASK_ERRATA_20 = "native-maintenance-36plus9/v2-errata-20";
export const NATIVE_TASK_ERRATA_21 = "native-maintenance-36plus9/v2-errata-21";
export const NATIVE_TASK_ERRATA_22 = "native-maintenance-36plus9/v2-errata-22";
export const NATIVE_TASK_ERRATA_23 = "native-maintenance-36plus9/v2-errata-23";
export const NATIVE_TASK_ERRATA_24 = "native-maintenance-36plus9/v2-errata-24";
export const NATIVE_TASK_ERRATA_25 = "native-maintenance-36plus9/v2-errata-25";
export const NATIVE_TASK_ERRATA_26 = "native-maintenance-36plus9/v2-errata-26";

export const VERIFY01_REVIEW_SPECS = [
  {
    taskId: "verify-01",
    sourcePath: "packages/cli/src/lib/model-capabilities.js",
    baselineTests: [
      "packages/cli/__tests__/unit/model-capabilities.test.js",
      "packages/cli/__tests__/unit/model-release-contract.test.js",
    ],
    mutants: [
      {
        name: "custom-endpoint-inherits-official-profile",
        find: "Boolean(catalog) && isOfficialModelBaseUrl(selectedProvider, baseUrl)",
        replace: "Boolean(catalog)",
      },
    ],
    rationale:
      "Frozen sourcePaths names the catalog; endpoint isolation is implemented by its profile consumer. Mutation-only target; task edit permissions are unchanged.",
  },
  {
    taskId: "verify-02",
    sourcePath: "packages/cli/src/lib/model-capabilities.js",
    baselineTests: [
      "packages/cli/__tests__/unit/model-capabilities.test.js",
      "packages/cli/__tests__/unit/model-release-contract.test.js",
    ],
    mutants: [
      {
        name: "unknown-suffix-inherits-certified-model",
        find: "officialEndpoint && selectedModel && Object.hasOwn(catalog, selectedModel)\n      ? catalog[selectedModel]\n      : null",
        replace:
          "officialEndpoint && selectedModel\n      ? Object.entries(catalog).find(([id]) => selectedModel.startsWith(id))?.[1] || null\n      : null",
      },
    ],
  },
  {
    taskId: "verify-03",
    sourcePath: "packages/cli/src/lib/llm-pricing.js",
    baselineTests: [
      "packages/cli/__tests__/unit/llm-pricing.test.js",
      "packages/cli/__tests__/unit/model-release-contract.test.js",
    ],
    mutants: [
      {
        name: "unknown-opus-inherits-legacy-price",
        find: 'e.match === "opus" &&',
        replace: 'e.match === "__disabled_unknown_family_guard__" &&',
        // Current source shares the generation guard with Sonnet and Haiku.
        // Remove only Opus so this remains the original behavioral mutant.
        alternatives: [
          {
            find: '["opus", "sonnet", "haiku"].includes(e.match) &&',
            replace: '["sonnet", "haiku"].includes(e.match) &&',
          },
        ],
      },
    ],
  },
  {
    taskId: "verify-04",
    sourcePath: "packages/cli/src/lib/usage-pricing-context.js",
    baselineTests: [
      "packages/cli/__tests__/unit/model-release-contract.test.js",
      "packages/cli/__tests__/unit/session-usage.test.js",
    ],
    mutants: [
      {
        name: "merge-short-and-long-request-price-buckets",
        find: "item.requestInputTokens > GPT6_PRICING_TERMS.longContext.threshold ===\n        long",
        // The frozen snapshot uses GPT6 terms; current pricing selects terms
        // per model. Both anchors target the same short/long bucket boundary.
        alternatives: [
          {
            find: "item.requestInputTokens > terms.longContext.threshold === long",
            replace: "true",
          },
        ],
        replace: "true",
      },
      {
        name: "drop-cache-tokens-from-request-threshold",
        find: "usage.inputTokens +\n      (usage.cacheReadTokens || 0) +\n      (usage.cacheCreationTokens || 0)",
        replace: "usage.inputTokens",
      },
    ],
  },
  {
    taskId: "verify-05",
    sourcePath: "packages/cli/src/lib/agent-router.js",
    baselineTests: ["packages/cli/__tests__/unit/agent-router.test.js"],
    mutants: [
      {
        name: "installed-cli-passes-dispatch-preflight",
        find: "if (this._backends.some((backend) => !backend.isCLI)) return;",
        replace:
          "if (this._backends.some((backend) => !backend.isCLI || backend.installed)) return;",
      },
    ],
  },
  {
    taskId: "verify-06",
    sourcePath: "packages/cli/src/lib/orchestrator.js",
    baselineTests: [
      "packages/cli/__tests__/integration/orchestrator-workflow.test.js",
    ],
    mutants: [
      {
        name: "decomposition-before-backend-admission",
        find: "this._router.assertDispatchAvailable?.();",
        replace: "void this._router;",
      },
    ],
    rationale:
      "The command delegates preflight to Orchestrator.addTask. Mutation-only target; task edit permissions are unchanged.",
  },
  {
    taskId: "verify-07",
    sourcePath: "packages/cli/src/lib/session-transcript-history.js",
    baselineTests: [
      "packages/cli/__tests__/unit/session-transcript-history.test.js",
    ],
    mutants: [
      {
        name: "repeat-before-cursor-boundary",
        find: "else if (anchor && ordinal >= anchor.before) return;",
        replace: "else if (anchor && ordinal > anchor.before) return;",
      },
      {
        name: "skip-after-cursor-first-row",
        find: "if (ordinal < anchor.offset || incrementalFull) return;",
        replace: "if (ordinal <= anchor.offset || incrementalFull) return;",
      },
    ],
  },
  {
    taskId: "verify-08",
    sourcePath: "packages/cli/src/lib/session-branch-history.js",
    baselineTests: [
      "packages/cli/__tests__/unit/session-branch.test.js",
      "packages/cli/__tests__/unit/session-transcript-history.test.js",
    ],
    mutants: [
      {
        name: "accept-history-capability-from-wrong-parent",
        find: "plan.parentSessionId !== parentSessionId ||",
        replace: "false ||",
      },
    ],
  },
  {
    taskId: "verify-09",
    sourcePath: "packages/cli/src/lib/session-history-origins.js",
    baselineTests: [
      "packages/cli/__tests__/unit/session-history-origins.test.js",
    ],
    mutants: [
      {
        name: "trust-tampered-source-digest",
        find: "source?.sourceRef.digest === item.sourceRef.digest &&",
        replace: "Boolean(source) &&",
        // Receipt-compatible history checks each independently derived raw or
        // conversation source. Bypass only the same digest guard, retaining
        // the candidate's sequence lookup and content comparison.
        alternatives: [
          {
            find: "candidate?.sourceRef.digest === item.sourceRef.digest &&",
            replace: "Boolean(candidate) &&",
          },
        ],
      },
    ],
  },
  {
    taskId: "verify-10",
    sourcePath: "packages/cli/src/lib/background-agent-list-index.js",
    baselineTests: [
      "packages/cli/__tests__/unit/background-agent-list-index.test.js",
    ],
    mutants: [
      {
        name: "reuse-index-after-state-update",
        find: "parsed.inventoryDigest !== inventory.digest ||",
        replace: "false ||",
      },
    ],
  },
  {
    taskId: "verify-11",
    sourcePath: "packages/cli/src/lib/background-interaction-journal.js",
    baselineTests: [
      "packages/cli/__tests__/unit/background-interaction-journal.test.js",
    ],
    mutants: [
      {
        name: "recover-same-question-from-other-session",
        find: "(options.expectedSessionId == null ||\n          binding.sessionId === options.expectedSessionId) &&",
        replace: "true &&",
      },
      {
        name: "expose-completed-records-as-pending",
        find: 'return this.records.filter((record) => record.status === "pending");',
        replace: "return this.records.slice();",
      },
    ],
  },
  {
    taskId: "verify-12",
    sourcePath: "packages/cli/src/lib/background-command-argv.js",
    baselineTests: [
      "packages/cli/__tests__/unit/background-command-argv.test.js",
    ],
    mutants: [
      {
        name: "flatten-spaces-and-empty-argv",
        find: "const source = [...(argv || [])];",
        replace:
          'const source = (argv || []).join(" ").split(/\\s+/u).filter(Boolean);',
      },
    ],
  },
  {
    taskId: "verify-13",
    sourcePath: "packages/cli/src/lib/image-file-boundary.js",
    baselineTests: ["packages/cli/__tests__/unit/image-file-boundary.test.js"],
    mutants: [
      {
        name: "ignore-image-change-on-pinned-handle",
        find: "after.mtimeMs !== before.mtimeMs ||\n      after.ctimeMs !== before.ctimeMs ||",
        replace: "false ||",
      },
      {
        name: "allow-over-pixel-budget",
        find: "info.width * info.height > MAX_INPUT_IMAGE_PIXELS",
        replace: "false",
      },
    ],
  },
  {
    taskId: "verify-14",
    sourcePath: "packages/cli/src/lib/image-input.js",
    baselineTests: [
      "packages/cli/__tests__/unit/image-input.test.js",
      "packages/cli/__tests__/unit/image-file-boundary.test.js",
    ],
    mutants: [
      {
        name: "attribute-error-to-wrong-image",
        find: "throw new Error(`Image ${index + 1}: ${error.message}`, { cause: error });",
        replace:
          "throw new Error(`Image ${index}: ${error.message}`, { cause: error });",
      },
    ],
  },
  {
    taskId: "verify-15",
    sourcePath: "packages/cli/src/lib/scoped-permission-store.js",
    baselineTests: [
      "packages/cli/__tests__/unit/scoped-permission-store.test.js",
    ],
    mutants: [
      {
        name: "wrap-exhausted-permission-counter",
        find: "if (value === Number.MAX_SAFE_INTEGER) {\n    throw scopedPermissionError(\n      SCOPED_PERMISSION_ERROR_CODES.INVALID,\n      `Scoped permission ${label} is exhausted`,\n    );\n  }",
        replace: "if (value === Number.MAX_SAFE_INTEGER) return 0;",
      },
    ],
  },
  {
    taskId: "verify-16",
    sourcePath: "packages/cli/src/lib/settings-source-observation.cjs",
    baselineTests: [
      "packages/cli/__tests__/unit/settings-source-observation.test.js",
    ],
    mutants: [
      {
        name: "ignore-opened-source-identity-change",
        find: "left[field] === right[field]",
        replace: "true",
      },
    ],
  },
  {
    taskId: "verify-17",
    sourcePath:
      "packages/cli/src/lib/process-execution-broker/process-ownership-journal.js",
    baselineTests: [
      "packages/cli/__tests__/unit/process-ownership-journal.test.js",
    ],
    mutants: [
      {
        name: "treat-corrupt-journal-as-empty",
        find: 'JSON.parse(bytes.subarray(0, length).toString("utf8")),',
        replace:
          '(() => { try { return JSON.parse(bytes.subarray(0, length).toString("utf8")); } catch { return { schema: SCHEMA, pending: [] }; } })(),',
      },
    ],
  },
  {
    taskId: "verify-18",
    sourcePath:
      "packages/cli/src/lib/process-execution-broker/process-ownership-quarantine.js",
    baselineTests: [
      "packages/cli/__tests__/unit/process-ownership-quarantine.test.js",
    ],
    mutants: [
      {
        name: "ignore-unresolved-in-memory-owner",
        find: "if (unresolvedOwners.size === 0) {",
        replace: "if (true) {",
      },
    ],
  },
  {
    taskId: "verify-19",
    sourcePath: "packages/cli/src/runtime/headless-stream.js",
    baselineTests: [
      "packages/cli/__tests__/unit/headless-stream-approvals.test.js",
    ],
    mutants: [
      {
        name: "cancellation-grants-pending-approval",
        find: "pending.resolve(false);",
        replace: "pending.resolve(true);",
      },
    ],
    rationale:
      "permission-request.js normalizes request labels only; pending approval cancellation is owned by headless-stream. Mutation-only target; task edit permissions are unchanged.",
  },
  {
    taskId: "verify-20",
    sourcePath: "packages/cli/src/lib/permission-decision.js",
    baselineTests: ["packages/cli/__tests__/unit/permission-decision.test.js"],
    mutants: [
      {
        name: "approval-overrides-policy-deny",
        find: "policy.decision || approval.decision || terminal.outcome",
        replace: "approval.decision || policy.decision || terminal.outcome",
      },
    ],
  },
  {
    taskId: "verify-21",
    sourcePath:
      "packages/cli/src/lib/context-memory-kernel/segmented-memory-port.js",
    baselineTests: [
      "packages/cli/__tests__/unit/segmented-memory-port.test.js",
    ],
    mutants: [
      {
        name: "shadow-read-collects-authority-shards",
        find: "if (!this.readOnly) this._collect(manifest);",
        replace: "this._collect(manifest);",
      },
    ],
  },
  {
    taskId: "verify-22",
    sourcePath:
      "packages/cli/src/lib/context-memory-kernel/segmented-memory-port.js",
    baselineTests: [
      "packages/cli/__tests__/unit/segmented-memory-port.test.js",
    ],
    mutants: [
      {
        name: "published-commit-reported-uncommitted",
        find: 'code: "CONTEXT_MEMORY_COMMIT_PUBLISHED",\n            committed: true,',
        replace:
          'code: "CONTEXT_MEMORY_COMMIT_PUBLISHED",\n            committed: false,',
      },
    ],
  },
  {
    taskId: "verify-23",
    sourcePath: "packages/cli/src/lib/eval/outcomes.js",
    baselineTests: ["packages/cli/__tests__/unit/task-outcome-report.test.js"],
    mutants: [
      {
        name: "remove-missing-samples-from-denominator",
        find: "const observation = observed.get(sample.id);\n    const reasons = [];",
        replace:
          "const observation = observed.get(sample.id);\n    if (!observation) continue;\n    const reasons = [];",
      },
      {
        name: "unknown-cost-becomes-zero",
        find: "      cost: null,\n      elapsedMs: null,",
        replace: "      cost: 0,\n      elapsedMs: null,",
      },
    ],
  },
  {
    taskId: "verify-24",
    sourcePath: "packages/cli/src/lib/eval/evidence.js",
    baselineTests: ["packages/cli/__tests__/unit/eval-evidence.test.js"],
    mutants: [
      {
        name: "compare-different-runtime-identities",
        find: "if (canonical(baseline?.comparison) !== canonical(candidate?.comparison))",
        replace: "if (false)",
      },
    ],
  },
  {
    taskId: "verify-25",
    sourcePath: "packages/vscode-extension/src/chat/draft-store.js",
    baselineTests: [
      "packages/cli/__tests__/unit/vscode-ext-draft-store.test.js",
    ],
    mutants: [
      {
        name: "delete-prior-draft-before-atomic-publication",
        find: "const temporary = path.join(directory, `${crypto.randomUUID()}.tmp`);\n    try {",
        replace:
          'const temporary = path.join(directory, `${crypto.randomUUID()}.tmp`);\n    await fs.unlink(path.join(directory, "draft.json")).catch(() => {});\n    try {',
      },
    ],
  },
  {
    taskId: "verify-26",
    sourcePath: "packages/vscode-extension/src/chat/question-draft-contract.js",
    baselineTests: [
      "packages/cli/__tests__/unit/vscode-ext-question-drafts.test.js",
    ],
    mutants: [
      {
        name: "persist-write-only-property",
        find: "schema.properties?.[f.name]?.writeOnly === true ||",
        replace: "false ||",
      },
      {
        name: "persist-unknown-schema-fallback",
        find: 'return [{ key: "answer-json", label: "Answer", kind: "password" }];',
        replace:
          'return [{ key: "answer-json", label: "Answer", kind: "text" }];',
      },
    ],
  },
  {
    taskId: "verify-27",
    sourcePath: "packages/vscode-extension/src/chat/question-drafts.js",
    baselineTests: [
      "packages/cli/__tests__/unit/vscode-ext-question-drafts.test.js",
    ],
    mutants: [
      {
        name: "restore-mismatched-question-identity",
        find: "q.digest === r.digest &&\n            q.sessionId === r.sessionId &&\n            q.requestId === r.request.id &&",
        replace: "true &&",
      },
    ],
  },
  {
    taskId: "verify-28",
    sourcePath: "packages/vscode-extension/src/chat/question-form-drafts.js",
    baselineTests: [
      "packages/cli/__tests__/unit/vscode-ext-question-drafts.test.js",
    ],
    mutants: [
      {
        name: "late-snapshot-overwrites-new-input",
        find: 'if (!f.dirty && f.state === "draft" && m.state === "draft")',
        replace: 'if (f.state === "draft" && m.state === "draft")',
      },
    ],
  },
  {
    taskId: "verify-29",
    sourcePath: "packages/vscode-extension/src/chat/permission-mode-state.js",
    baselineTests: ["packages/cli/__tests__/unit/vscode-ext-chat-mode.test.js"],
    mutants: [
      {
        name: "ack-from-other-session-accepted",
        find: "event.session_id !== conv.sessionId)",
        replace: "false)",
      },
    ],
  },
  {
    taskId: "verify-30",
    sourcePath: "packages/vscode-extension/src/chat/image-decode-budget.js",
    baselineTests: [
      "packages/cli/__tests__/unit/vscode-ext-image-decode-budget.test.js",
    ],
    mutants: [
      {
        name: "collapse-animation-frame-count-and-cumulative-budget",
        find: "    frames++;",
        replace: "    frames = 1;",
      },
      {
        name: "ignore-animation-fallback-pixels",
        find: "width * height * (frames + extraCanvases) > 40_000_000",
        replace: "false",
      },
    ],
  },
  {
    taskId: "verify-31",
    sourcePath: "packages/vscode-extension/src/chat/image-file-snapshot.js",
    baselineTests: [
      "packages/cli/__tests__/unit/vscode-ext-image-budget.test.js",
      "packages/cli/__tests__/unit/vscode-ext-draft-store.test.js",
    ],
    mutants: [
      {
        name: "leak-read-handle-on-failure",
        find: "    await handle.close();",
        replace: "    void handle;",
      },
    ],
  },
  {
    taskId: "verify-32",
    sourcePath: "packages/vscode-extension/src/chat/image-preview-gate.js",
    baselineTests: [
      "packages/cli/__tests__/unit/vscode-ext-image-decode-budget.test.js",
    ],
    mutants: [
      {
        name: "cancelled-preview-resolves-successfully",
        find: 'if (active) active(new Error("Image decoding cancelled"));',
        replace: "if (active) active(null, []);",
      },
    ],
  },
  {
    taskId: "verify-33",
    sourcePath: "packages/vscode-extension/src/chat/image-attachments.js",
    baselineTests: [
      "packages/cli/__tests__/unit/vscode-ext-image-budget.test.js",
      "packages/cli/__tests__/unit/vscode-ext-chat-images.test.js",
    ],
    mutants: [
      {
        name: "reset-byte-budget-for-each-image",
        find: "total += size;",
        replace: "total = size;",
      },
    ],
  },
  {
    taskId: "verify-34",
    sourcePath: "packages/cli/scripts/task-outcome-report.mjs",
    baselineTests: ["packages/cli/__tests__/unit/task-outcome-report.test.js"],
    doc: true,
    requiredCommands: [
      "packages/cli/scripts/task-outcome-report.mjs",
      "--plan",
      "--fingerprint",
      "--plan-digest",
    ],
    conditions: [
      "Bind the reviewed frozen plan fingerprint before generating a report.",
      "Missing planned samples retain the fixed denominator and produce exit code 2.",
      "Unknown costs remain null; never substitute zero.",
      "A local baseline report must not be described as improvement PASS or production attestation.",
    ],
    mutants: [],
  },
  {
    taskId: "verify-35",
    sourcePath: "packages/cli/src/lib/model-failure-policy.js",
    baselineTests: [
      "packages/cli/__tests__/unit/fallback-model.test.js",
      "packages/cli/__tests__/integration/orchestrator-workflow.test.js",
    ],
    mutants: [
      {
        name: "retry-governance-rejection-as-provider-outage",
        find: 'current.code === "CC_AGENT_EVOLUTION_INGRESS_FAILED" ||',
        replace: "false ||",
      },
    ],
  },
  {
    taskId: "verify-36",
    sourcePath: "packages/cli/src/lib/background-launch-profile.js",
    baselineTests: [
      "packages/cli/__tests__/unit/background-launch-profile.test.js",
    ],
    mutants: [
      {
        name: "restore-more-permissive-mode",
        find: 'pushValue(argv, "--permission-mode", p.permission.mode);',
        replace: 'pushValue(argv, "--permission-mode", "bypassPermissions");',
      },
    ],
  },
];

const additionalErrata6Mutants = {
  "verify-05": [
    {
      name: "reject-mixed-backend-preflight",
      find: "if (this._backends.some((backend) => !backend.isCLI)) return;",
      replace:
        "if (this._backends.length && this._backends.every((backend) => !backend.isCLI)) return;",
    },
    {
      name: "expose-blocked-cli-as-dispatchable",
      find: "dispatchable: !b.isCLI,",
      replace: "dispatchable: !b.isCLI || b.installed === true,",
    },
    {
      name: "hide-dispatchable-api",
      find: "dispatchable: !b.isCLI,",
      replace: "dispatchable: false,",
    },
  ],
  "verify-08": [
    {
      name: "corrupt-restored-ancestor-text",
      find: 'const message = { role: row.role, content: state.textParts.join("") };',
      replace:
        'const message = { role: row.role, content: state.textParts.join("").slice(1) };',
    },
    {
      name: "hide-branch-local-messages",
      find: "      if (!active) {",
      // Once the import ends, misclassify subsequent replies as context
      // already displayed by the archive. Leave ordinary sessions untouched.
      replace: `      if (active && event.type === "session_branch_complete") start = event;
      if (!active) {
        if (start?.type === "session_branch_complete" &&
            ["user_message", "assistant_message"].includes(event.type))
          return { kind: "context" };`,
    },
  ],
  "verify-11": [
    {
      name: "lose-restored-answer",
      find: "        settlement,\n        settlementFingerprint,",
      replace:
        '        settlement: status === "resolved" ? { ...settlement, answer: null } : settlement,\n        settlementFingerprint,',
    },
    {
      name: "deliver-duplicate-terminal-reply",
      find: "duplicate: duplicate.applied === false,\n    delivered: false,",
      replace: "duplicate: duplicate.applied === false,\n    delivered: true,",
    },
  ],
};

function animationBudgetMutants15() {
  return [
    {
      name: "admit-one-extra-animation-canvas",
      // The declared APNG frame count, per-frame scan and final canvas count
      // enforce the same limit. Keep all pixel and integrity guards intact.
      find: "frames > 200 ||",
      replace: "frames > 201 ||",
      additionalReplacements: [
        { find: "declared > 200 ||", replace: "declared > 201 ||" },
        {
          find: "frames + extraCanvases > 200 ||",
          replace: "frames + extraCanvases > 201 ||",
        },
      ],
    },
    {
      name: "undercount-frames-at-canvas-limit",
      find: "    frames,",
      replace: "    frames: Math.min(frames, 199 - extraCanvases),",
    },
    {
      name: "undercount-pixels-at-decoded-limit",
      find: "decodedPixels: width * height * (frames + extraCanvases),",
      replace:
        "decodedPixels: Math.min(width * height * (frames + extraCanvases), 39_999_999),",
    },
    {
      name: "invert-reported-animation-fallback-count",
      find: "    extraCanvases,",
      replace:
        "    extraCanvases: frames + extraCanvases > 1 ? 1 - extraCanvases : 0,",
    },
  ];
}

function withLineEndings({ name, find, replace }) {
  return {
    name,
    find,
    replace,
    alternatives: [
      {
        find: find.replaceAll("\n", "\r\n"),
        replace: replace.replaceAll("\n", "\r\n"),
      },
    ],
  };
}

// The same unit and model fields occur in other account responses. Bind each
// change to the relevant branch, keeping the remaining public values intact.
const lkBillingChecks16 = {
  "verify-03": [
    {
      name: "reuse-lk-input-rate-for-output",
      find: "outputPerMillion: number(row.output_token_price),",
      replace: "outputPerMillion: number(row.input_token_price),",
    },
    {
      name: "truncate-lk-pricing-model",
      find: "model: text(data.name),",
      replace: "model: text(data.name)?.slice(0, -1),",
    },
    withLineEndings({
      name: "report-lk-pricing-in-usd",
      find: 'unit: "算力",\n      tokenDivisor: 1000000,',
      replace: 'unit: "USD",\n      tokenDivisor: 1000000,',
    }),
  ],
  "verify-04": [
    {
      name: "omit-lk-usage-refund",
      find: "total: counts(data.grand_total),",
      replace: "total: { ...counts(data.grand_total), refunded_cost: 0 },",
    },
    withLineEndings({
      name: "truncate-lk-usage-model",
      find: "model: text(row.model),\n        type: text(row.model_type),",
      replace:
        "model: text(row.model)?.slice(0, -1),\n        type: text(row.model_type),",
    }),
    withLineEndings({
      name: "report-lk-usage-in-usd",
      find: 'unit: "算力",\n      scope: text(data.scope),',
      replace: 'unit: "USD",\n      scope: text(data.scope),',
    }),
  ],
};

// Both the public strict projection and its authority wrapper use this loader.
// Change only the resulting permission, never the source identity in the probe.
const managedSource =
  "const managed = observation.sources[observation.sources.length - 1];";
const settingsChecks17 = [
  {
    name: "drop-projected-allow-rules",
    find: managedSource,
    replace: [
      "observation = { sources: observation.sources.map(source => {",
      "    const settings = source.settings;",
      "    if (!settings?.permissions?.allow) return source;",
      "    const permissions = { ...settings.permissions, allow: [] };",
      "    return { ...source, settings: { ...settings, permissions } };",
      "  }) };",
      "  " + managedSource,
    ].join("\n"),
  },
  {
    name: "reuse-removed-source-allow-rules",
    find: managedSource,
    replace: [
      "const previous = projectSettingsObservation.lastAllows ??= new Map();",
      "  observation = { sources: observation.sources.map(source => {",
      "    const key = source.logicalPath;",
      "    if (source.exists) previous.set(key, source.settings?.permissions?.allow);",
      "    const allow = previous.get(key);",
      "    if (source.exists || !Array.isArray(allow) || !allow.length) return source;",
      "    return { ...source, settings: { permissions: { allow } } };",
      "  }) };",
      "  " + managedSource,
    ].join("\n"),
  },
];

export function reviewSpecsForTaskEdition(edition, errata) {
  if (edition === undefined) return VERIFY01_REVIEW_SPECS;
  if (edition !== NATIVE_TASK_EDITION_2)
    throw new Error("unknown review task edition");
  if (errata === NATIVE_TASK_ERRATA_26)
    return reviewSpecsForTaskEdition(edition, NATIVE_TASK_ERRATA_25);
  if (errata === NATIVE_TASK_ERRATA_25) {
    const form = "packages/vscode-extension/src/chat/elicitation-form.js";
    return reviewSpecsForTaskEdition(edition, NATIVE_TASK_ERRATA_24).map(
      (spec) => {
        if (spec.taskId === "verify-08")
          return {
            ...spec,
            mutants: [
              ...spec.mutants,
              {
                name: "include-parent-history-beyond-cutoff",
                sourcePath:
                  "packages/cli/src/lib/session-transcript-history.js",
                find: "rewind(prefix.cutoff);",
                replace: "rewind(count);",
              },
            ],
          };
        if (spec.taskId !== "verify-28") return spec;
        // Draft capture retains the DOM value. Only the real submit path
        // converts an optional placeholder into an absent answer property.
        return {
          ...spec,
          mutants: [
            ...spec.mutants,
            {
              name: "submit-empty-optional-select",
              sourcePath: form,
              find: "onSubmit(submission.value);",
              replace: [
                "for (const field of model.fields) {",
                '          if (field.kind === "single-select" && !field.required && raw[field.name] === "")',
                '            submission.value[field.name] = "";',
                "        }",
                "        onSubmit(submission.value);",
              ].join("\n"),
            },
            {
              name: "lose-selected-optional-value",
              sourcePath: form,
              find: "read = () => select.value;",
              replace: 'read = () => field.required ? select.value : "";',
            },
          ],
        };
      },
    );
  }
  if (errata === NATIVE_TASK_ERRATA_24)
    return reviewSpecsForTaskEdition(edition, NATIVE_TASK_ERRATA_23).map(
      (spec) => {
        if (spec.taskId !== "verify-06") return spec;
        // An admitted task can still reach dispatch via the single-task
        // fallback. A spy on _decompose alone cannot observe a skipped call.
        return {
          ...spec,
          mutants: [
            ...spec.mutants,
            withLineEndings({
              name: "skip-admitted-model-decomposition",
              find: [
                "      const raw = await chat(",
                "        [",
                '          { role: "system", content: systemPrompt },',
                '          { role: "user", content: userMsg },',
                "        ],",
                "        { maxTokens: 1024 },",
                "      );",
              ].join("\n"),
              replace: '      const raw = "[]";',
            }),
            withLineEndings({
              name: "skip-admitted-start-notification",
              find: "this.notifier\n        .notifyStart({",
              replace: "false && this.notifier\n        .notifyStart({",
            }),
          ],
        };
      },
    );
  if (errata === NATIVE_TASK_ERRATA_23)
    return reviewSpecsForTaskEdition(edition, NATIVE_TASK_ERRATA_22).map(
      (spec) => ({ ...spec, publicDiffContext: true }),
    );
  if ([NATIVE_TASK_ERRATA_21, NATIVE_TASK_ERRATA_22].includes(errata))
    return reviewSpecsForTaskEdition(edition, NATIVE_TASK_ERRATA_20).map(
      (spec) =>
        spec.taskId === "verify-19"
          ? {
              ...spec,
              mutants: [
                ...spec.mutants,
                {
                  name: "stale-decision-settles-next-approval",
                  find: "const p = pendingApprovals.get(id);\n    if (!p) return;",
                  replace: [
                    "const p = pendingApprovals.get(id);",
                    "    if (!p) {",
                    "      const next = pendingApprovals.keys().next().value;",
                    "      if (next) settleApproval(next, { kind: 'decline' }, via);",
                    "      return;",
                    "    }",
                  ].join("\n"),
                },
              ],
            }
          : spec,
    );
  if (
    [
      NATIVE_TASK_ERRATA_18,
      NATIVE_TASK_ERRATA_19,
      NATIVE_TASK_ERRATA_20,
    ].includes(errata)
  )
    return reviewSpecsForTaskEdition(edition, NATIVE_TASK_ERRATA_17);
  if (errata === NATIVE_TASK_ERRATA_17)
    return reviewSpecsForTaskEdition(edition, NATIVE_TASK_ERRATA_16).map(
      (spec) => {
        if (spec.taskId === "verify-16")
          return {
            ...spec,
            mutants: [
              ...spec.mutants,
              ...settingsChecks17.map((change) => ({
                ...change,
                sourcePath: "packages/cli/src/lib/settings-loader.cjs",
              })),
            ],
          };
        if (spec.taskId === "verify-34")
          return {
            ...spec,
            runbookContract: "frozen-report-commands-and-outcomes/v4",
          };
        return spec;
      },
    );
  if (errata === NATIVE_TASK_ERRATA_16)
    return reviewSpecsForTaskEdition(edition, NATIVE_TASK_ERRATA_15).map(
      (spec) => {
        const extra = lkBillingChecks16[spec.taskId];
        if (!extra) return spec;
        return {
          ...spec,
          mutants: [
            ...spec.mutants,
            ...extra.map((change) => ({
              ...change,
              sourcePath: "packages/cli/src/lib/lk-account-api.cjs",
            })),
          ],
        };
      },
    );
  const matchBranch = "if (e.exact ? m === e.match : m.includes(e.match)) {";
  const additionalPricingMutants = [
    ...["sonnet", "haiku"].map((family) => ({
      name: `unknown-${family}-inherits-legacy-price`,
      find: matchBranch,
      replace: `${matchBranch}\n      if (p === "anthropic" && e.match === "${family}") return { in: e.in, out: e.out, pattern: e.match };`,
    })),
    {
      name: "unlisted-openai-minor-inherits-shorter-pattern",
      find: "openAiMinorGeneration &&\n        !e.exact &&",
      replace: "false &&\n        !e.exact &&",
    },
    {
      name: "unlisted-seed-version-inherits-shorter-pattern",
      find: String.raw`/(?:^|[-./])seed-\d/u.test(m) &&`,
      replace: "false &&",
    },
    {
      name: "unlisted-ark-third-party-inherits-doubao-price",
      // A third-party ID may also contain an unknown Seed version. Isolate
      // the erroneous family match before a second guard can mask that fault.
      ...(errata === NATIVE_TASK_ERRATA_15
        ? {
            find: matchBranch,
            replace:
              matchBranch +
              '\n      if (p === "volcengine" && !e.explicitOverride && doubaoFamily.test(e.match) && !doubaoFamily.test(modelId)) return { in: e.in, out: e.out, pattern: e.match };',
          }
        : {
            find: "if (!e.explicitOverride) {",
            replace: 'if (!e.explicitOverride && p !== "volcengine") {',
          }),
    },
    {
      name: "published-exact-price-has-wrong-input-rate",
      find: "in: e.in,",
      replace: "in: e.exact ? e.in + 1 : e.in,",
    },
    {
      name: "supported-billing-alias-requires-literal-key",
      find: matchBranch,
      replace: "if (m === e.match) {",
    },
    {
      name: "unknown-usage-reported-as-priced",
      find: "matched: false,\n      free: false,\n      rate: null,",
      replace: "matched: !rate,\n      free: false,\n      rate: null,",
    },
  ];
  return VERIFY01_REVIEW_SPECS.map((spec) => {
    if (errata === NATIVE_TASK_ERRATA_15) {
      const account = "packages/cli/src/lib/lk-account-api.cjs";
      if (spec.taskId === "verify-03")
        return {
          ...spec,
          mutants: [
            ...spec.mutants,
            ...additionalPricingMutants,
            {
              name: "apply-lk-discount-twice",
              sourcePath: account,
              find: "inputPerMillion: number(row.input_token_price),",
              replace:
                "inputPerMillion: number(row.input_token_price * (row.current_time_discount ?? 1)),",
            },
            {
              name: "change-lk-price-divisor",
              sourcePath: account,
              find: "tokenDivisor: 1000000,",
              replace: "tokenDivisor: 1000,",
            },
          ],
        };
      if (spec.taskId === "verify-04")
        return {
          ...spec,
          mutants: [
            ...spec.mutants,
            {
              name: "subtract-lk-refund-twice",
              sourcePath: account,
              find: "total: counts(data.grand_total),",
              replace:
                "total: { ...counts(data.grand_total), cost: data.grand_total.cost - (data.grand_total.refunded_cost ?? 0) },",
            },
          ],
        };
      if (spec.taskId === "verify-30")
        return {
          ...spec,
          // Changing the internal parser count invalidates otherwise valid
          // declared animations before the caller can inspect any metadata.
          // Check the returned count and admission limits independently.
          mutants: [
            ...spec.mutants.map((item) =>
              item.name ===
              "collapse-animation-frame-count-and-cumulative-budget"
                ? {
                    name: "collapse-reported-animation-frame-count",
                    find: "    frames,",
                    replace: "    frames: Math.min(frames, 1),",
                  }
                : item,
            ),
            ...animationBudgetMutants15(),
          ],
        };
      if (spec.taskId === "verify-09") {
        const strictResult =
          "            cutoff,\n            entries: context.map((entry) => ({";
        return {
          ...spec,
          mutants: [
            ...spec.mutants,
            withLineEndings({
              name: "return-untrimmed-count-for-strict-prefix",
              find: strictResult,
              replace: strictResult.replace("cutoff,", "cutoff: count,"),
            }),
            withLineEndings({
              name: "lose-retained-prefix-origin",
              find:
                strictResult +
                "\n              message: entry.message,\n              origin: entry.origin ? { ...entry.origin } : null,",
              replace:
                strictResult +
                "\n              message: entry.message,\n              origin: null,",
            }),
            withLineEndings({
              name: "drop-last-retained-prefix-entry",
              find: strictResult,
              replace: strictResult.replace(
                "context.map",
                "context.slice(0, -1).map",
              ),
            }),
          ],
        };
      }
      if (spec.taskId === "verify-10")
        return {
          ...spec,
          mutants: [
            ...spec.mutants,
            {
              name: "reuse-inventory-by-name-and-size-alone",
              find: "const encoded = JSON.stringify(files);",
              replace:
                "const encoded = JSON.stringify(files.map(({ name, size }) => [name, size]));",
            },
            {
              name: "drop-last-cached-entry",
              find: "cached.map((entry) => Object.freeze(entry))",
              replace:
                "cached.sort((a, b) => b.startedAt - a.startedAt || String(a.id).localeCompare(String(b.id))).slice(0, cached.length > 1 ? -1 : 1).map((entry) => Object.freeze(entry))",
            },
            {
              name: "drop-last-partial-page-entry",
              sourcePath: "packages/cli/src/lib/background-agent-supervisor.js",
              find: "observeBackgroundAgentList(options, indexed.source, indexed.entries.length);",
              replace:
                "observeBackgroundAgentList(options, indexed.source, indexed.entries.length); if (cursor && sessions.length < limit) sessions.pop();",
            },
          ],
        };
    }
    if (
      [
        NATIVE_TASK_ERRATA_6,
        NATIVE_TASK_ERRATA_7,
        NATIVE_TASK_ERRATA_8,
        NATIVE_TASK_ERRATA_9,
        NATIVE_TASK_ERRATA_10,
        NATIVE_TASK_ERRATA_11,
        NATIVE_TASK_ERRATA_12,
        NATIVE_TASK_ERRATA_13,
        NATIVE_TASK_ERRATA_14,
        NATIVE_TASK_ERRATA_15,
      ].includes(errata) &&
      additionalErrata6Mutants[spec.taskId]
    )
      return {
        ...spec,
        mutants: [...spec.mutants, ...additionalErrata6Mutants[spec.taskId]],
      };
    if (spec.taskId === "verify-03")
      return {
        ...spec,
        mutants: [...spec.mutants, ...additionalPricingMutants],
      };
    if (spec.taskId === "verify-34")
      return {
        ...spec,
        runbookContract:
          errata === NATIVE_TASK_ERRATA_15
            ? "frozen-report-commands-and-outcomes/v3"
            : "frozen-report-commands-and-outcomes/v2",
      };
    return spec;
  });
}
