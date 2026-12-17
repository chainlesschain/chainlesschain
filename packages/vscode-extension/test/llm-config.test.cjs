"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { setResolvedCli } = require("../src/cli-binary");
const {
  applyLlmConfig,
  buildConfigSetArgs,
  readLlmConfigFromFile,
  getLlmConfigurationState,
  queryLkAccount,
} = require("../src/llm-config");

test("LK account queries use only the saved CLI configuration and hide failed subprocess output", async () => {
  const calls = [];
  const execFile = (command, args, options, callback) => {
    calls.push(args);
    callback(null, "账户余额：0 算力", "");
    return { stdin: { on() {}, end() {} } };
  };
  const result = await queryLkAccount({ command: "cc", deps: { execFile } });
  assert.equal(result.ok, true);
  assert.equal(result.detail, "账户余额：0 算力");
  assert.deepEqual(calls, [["llm", "account"]]);
  const failed = await queryLkAccount({
    command: "cc",
    deps: {
      execFile: (_c, _a, _o, cb) => {
        cb(new Error("private"), "private", "private");
        return { stdin: { on() {}, end() {} } };
      },
    },
  });
  assert.equal(failed.ok, false);
  assert.ok(!failed.detail.includes("private"));
});

function accountFixture() {
  const counts = {
    cost: 0,
    count: 1,
    success_count: 0,
    failed_count: 1,
    refunded_count: 1,
    refunded_cost: 1.25,
  };
  return {
    channel: "lk",
    origin: "https://api.lk666.ai",
    model: "gpt-6-luna",
    fetchedAt: "2026-12-16T03:04:05.000Z",
    days: 1,
    scope: "key",
    unit: "算力",
    partial: false,
    errors: {},
    balance: {
      balance: 0,
      unit: "算力",
      quota: { used: 0, limit: 0, unlimited: true, remaining: null },
    },
    usage: {
      from: null,
      to: "2026-12-16",
      unit: "算力",
      scope: "key",
      total: counts,
      models: [{ model: "gpt-6-luna", type: "chat", ...counts }],
    },
    pricing: {
      model: "gpt-6-luna",
      available: null,
      unit: "算力",
      tokenDivisor: 1000000,
      groups: [
        {
          name: "测试组",
          active: true,
          allowed: false,
          billingMethod: "按token",
          basePrice: null,
          inputPerMillion: 0,
          outputPerMillion: 0.85,
          discount: null,
        },
      ],
    },
    records: {
      total: 1,
      limit: 20,
      offset: 0,
      rows: [
        {
          taskId: "1234",
          model: "gpt-6-luna",
          group: null,
          state: "failed",
          cost: 0,
          refunded: true,
          refundedAmount: 1.25,
          createdAt: "2026-12-16T03:00:00Z",
          completedAt: null,
        },
      ],
    },
  };
}

async function accountReply(payload, error = null) {
  const calls = [];
  const result = await queryLkAccount({
    command: "cc",
    structured: true,
    deps: {
      execFile(command, args, options, callback) {
        calls.push({ command, args, options });
        callback(
          error,
          typeof payload === "string" ? payload : JSON.stringify(payload),
          "private stderr",
        );
      },
    },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, "cc");
  assert.deepEqual(calls[0].args, ["llm", "account", "--json"]);
  assert.equal(calls[0].options.maxBuffer, 4 * 1024 * 1024);
  return result;
}

test("structured LK account keeps zero, unlimited quota and nullable fields but only forwards public fields", async () => {
  const input = accountFixture();
  for (const object of [
    input,
    input.balance,
    input.balance.quota,
    input.usage,
    input.usage.total,
    input.usage.models[0],
    input.pricing,
    input.pricing.groups[0],
    input.records,
    input.records.rows[0],
    input.errors,
  ]) {
    object.apiKey = "private api key";
    object.extra = { token: "private token" };
  }
  assert.deepEqual(await accountReply(input), {
    ok: true,
    account: accountFixture(),
  });
  const quota = { used: 2, remaining: 0, limit: 2, unlimited: false };
  const finite = accountFixture();
  finite.origin = "https://api.vv666.ai";
  finite.balance.quota = quota;
  finite.usage.total.cost = null;
  finite.records.total = null;
  assert.deepEqual(await accountReply(finite), { ok: true, account: finite });
});

test("partial LK pricing failure preserves available data and replaces arbitrary diagnostics", async () => {
  const payload = accountFixture();
  payload.partial = true;
  payload.pricing = null;
  payload.errors = { pricing: "private gateway detail", metadata: "private" };
  const result = await accountReply(payload);
  assert.equal(result.ok, true);
  assert.equal(result.account.partial, true);
  assert.equal(result.account.pricing, null);
  assert.deepEqual(result.account.balance, payload.balance);
  assert.deepEqual(result.account.usage, payload.usage);
  assert.deepEqual(result.account.records, payload.records);
  assert.deepEqual(Object.keys(result.account.errors), ["pricing"]);
  assert.ok(result.account.errors.pricing);
  assert.doesNotMatch(JSON.stringify(result), /private/);
  for (const section of ["balance", "usage", "records"]) {
    payload[section] = null;
    payload.errors[section] = "private";
    if (section !== "records") {
      const partial = await accountReply(payload);
      assert.equal(partial.ok, true);
      assert.deepEqual(partial.account.records, payload.records);
      assert.doesNotMatch(JSON.stringify(partial), /private/);
    }
  }
  for (const error of [null, new Error("private failure")]) {
    const failed = await accountReply(payload, error);
    assert.equal(failed.ok, false);
    assert.doesNotMatch(JSON.stringify(failed), /private/);
  }
});

test("structured LK account fails closed on malformed, oversized or old CLI replies", async () => {
  const failure = await accountReply(
    "private legacy CLI text",
    new Error("private"),
  );
  assert.equal(failure.ok, false);
  assert.deepEqual(Object.keys(failure).sort(), ["detail", "ok"]);
  assert.doesNotMatch(failure.detail, /private/);
  for (const payload of [
    null,
    [],
    {},
    "not JSON: private",
    "账户余额：100 算力",
  ]) {
    assert.deepEqual(await accountReply(payload), failure);
  }
  assert.deepEqual(
    await accountReply(accountFixture(), new Error("private")),
    failure,
  );
  assert.deepEqual(
    await queryLkAccount({
      command: "cc",
      structured: true,
      deps: {
        execFile() {
          throw new Error("private launch error");
        },
      },
    }),
    failure,
  );

  const source = accountFixture();
  for (const [field, value] of [
    ["balance", undefined],
    ["errors", undefined],
    ["usage.total.count", undefined],
    ["records.rows.0.model", undefined],
    ["channel", "other"],
    ["origin", "https://api.lk666.ai.private.example"],
    ["fetchedAt", "private"],
    ["model", ""],
    ["unit", "USD"],
    ["days", 0],
    ["scope", "foreign"],
    ["partial", true],
    ["errors.pricing", "private"],
    ["pricing", null],
    ["balance.quota.remaining", 0],
    ["balance.balance", "0"],
    ["usage.total.cost", -1],
    ["usage.models", Array(1001).fill(source.usage.models[0])],
    ["pricing.model", "other"],
    ["pricing.tokenDivisor", 1000],
    ["pricing.groups", Array(201).fill(source.pricing.groups[0])],
    ["pricing.groups.0.name", "x".repeat(257)],
    ["pricing.groups.0.name", "Bearer private"],
    ["pricing.groups.0.name", "sk-private-fixture"],
    ["pricing.groups.0.active", 1],
    ["records.rows.0.refunded", "true"],
    ["records.rows", Array(201).fill(source.records.rows[0])],
    ["unknown", "量".repeat(2 * 1024 * 1024)],
  ]) {
    const input = accountFixture();
    const path = field.split(".");
    const key = path.pop();
    const row = path.reduce((parent, name) => parent[name], input);
    row[key] = value;
    assert.deepEqual(await accountReply(input), failure, field);
  }
});

test("LLM setup keeps the API key out of argv and uses the resolved CLI", async () => {
  setResolvedCli("chainlesschain");
  const calls = [];
  const execFile = (command, args, options, callback) => {
    const call = { command, args: [...args], options, stdin: null };
    calls.push(call);
    const child = {
      stdin: {
        on() {},
        end(value) {
          call.stdin = String(value);
          callback(null, "Set llm.apiKey", "");
        },
      },
      kill() {},
    };
    if (args[1] !== "set-secret") callback(null, "ok", "");
    return child;
  };

  const result = await applyLlmConfig({
    answers: {
      provider: "dashscope",
      model: "qwen-plus",
      baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      apiKey: "sk-user-secret",
    },
    deps: { execFile },
  });

  assert.deepEqual(result, { ok: true });
  assert.ok(calls.every((call) => call.command === "chainlesschain"));
  assert.deepEqual(calls.at(-1).args, ["config", "set-secret", "llm.apiKey"]);
  assert.equal(calls.at(-1).stdin, "sk-user-secret");
  assert.ok(calls.every((call) => !call.args.includes("sk-user-secret")));
});

test("ordinary config writes never include the API key", () => {
  const args = buildConfigSetArgs({
    provider: "dashscope",
    model: "qwen-plus",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    apiKey: "sk-user-secret",
  });
  assert.equal(args.length, 3);
  assert.ok(args.every((entry) => !entry.includes("llm.apiKey")));
  assert.ok(args.every((entry) => !entry.includes("sk-user-secret")));
});

test("overridden config roots never read credentials from the default user profile", () => {
  assert.equal(
    readLlmConfigFromFile({
      env: { CHAINLESSCHAIN_HOME: "C:/isolated" },
      readFileSync: () => {
        throw new Error("must not read default config");
      },
    }),
    null,
  );
  assert.equal(
    readLlmConfigFromFile({ env: { CLAUDE_CONFIG_DIR: "C:/isolated" } }),
    null,
  );
});

function configurationDeps({ document, error, env = {}, cli } = {}) {
  return {
    env,
    homedir: () => "C:/fixture-profile",
    readFileSync: () => {
      if (error) throw error;
      return document;
    },
    execFile: (_command, args, options, callback) => {
      assert.deepEqual(args, ["llm", "capabilities", "--json"]);
      assert.equal(options.timeout, 12000);
      if (!cli)
        throw new Error("CLI must not be called for an authoritative file");
      return cli(callback, options);
    },
  };
}

test("onboarding reads an existing provider even while the CLI is unavailable, without exposing the key", async () => {
  const result = await getLlmConfigurationState({
    deps: configurationDeps({
      document: '{"llm":{"provider":"custom-relay","apiKey":"private-key"}}',
    }),
  });
  assert.deepEqual(result, {
    status: "configured",
    provider: "custom-relay",
    source: "file",
  });
  assert.ok(!JSON.stringify(result).includes("private-key"));
});

test("only an authoritative unset provider is classified as unconfigured", async () => {
  for (const provider of [undefined, null, "", "  ", "undefined"]) {
    const result = await getLlmConfigurationState({
      deps: configurationDeps({
        document: JSON.stringify({ llm: { provider } }),
      }),
    });
    assert.deepEqual(result, {
      status: "unconfigured",
      provider: null,
      source: "file",
    });
  }
});

test("onboarding does not call a repairing CLI fallback for corrupt or unreadable files", async () => {
  for (const fixture of [
    { document: '{"apiKey":"private-key",broken' },
    { document: "[]" },
    { document: '{"llm":[]}' },
    { document: '{"llm":{"provider":{"apiKey":"private-key"}}}' },
    {
      error: Object.assign(new Error("private-key /secret/config.json"), {
        code: "EACCES",
      }),
    },
    { error: Object.assign(new Error("private-key"), { code: "EIO" }) },
  ]) {
    const result = await getLlmConfigurationState({
      deps: configurationDeps(fixture),
    });
    assert.equal(result.status, "unavailable");
    assert.ok(!JSON.stringify(result).includes("private-key"));
  }
});

test("overridden roots use the CLI's read-only capability diagnostic and preserve the override", async () => {
  const deps = configurationDeps({
    env: { CHAINLESSCHAIN_HOME: "C:/isolated", PATH: process.env.PATH },
    error: new Error("default profile must not be read"),
    cli: (callback, options) => {
      assert.equal(options.env.CHAINLESSCHAIN_HOME, "C:/isolated");
      callback(
        null,
        JSON.stringify({
          schema: "chainlesschain.model-capability-profile/v1",
          provider: "openai",
          model: "relay-alias",
        }),
        "private diagnostic",
      );
      return {};
    },
  });
  assert.deepEqual(await getLlmConfigurationState({ command: "cc", deps }), {
    status: "configured",
    provider: "openai",
    source: "cli",
  });
});

test("a missing file may use a valid CLI diagnostic without a model request", async () => {
  const result = await getLlmConfigurationState({
    command: "cc",
    deps: configurationDeps({
      error: Object.assign(new Error("missing"), { code: "ENOENT" }),
      cli: (callback) => {
        callback(
          null,
          JSON.stringify({
            schema: "chainlesschain.model-capability-profile/v1",
            provider: "ollama",
          }),
          "",
        );
        return {};
      },
    }),
  });
  assert.equal(result.status, "configured");
});

test("failed, unsupported and malformed CLI diagnostics never mean unconfigured", async () => {
  for (const response of [
    [new Error("private-key"), "", "private-key"],
    [null, "private-key invalid json", ""],
    [null, JSON.stringify({ provider: "openai" }), ""],
    [
      null,
      JSON.stringify({
        schema: "chainlesschain.model-capability-profile/v1",
        provider: null,
      }),
      "",
    ],
  ]) {
    const result = await getLlmConfigurationState({
      command: "cc",
      deps: configurationDeps({
        env: { CLAUDE_CONFIG_DIR: "C:/relocated" },
        cli: (callback) => {
          callback(...response);
          return {};
        },
      }),
    });
    assert.equal(result.status, "unavailable");
    assert.ok(!JSON.stringify(result).includes("private-key"));
  }
});
