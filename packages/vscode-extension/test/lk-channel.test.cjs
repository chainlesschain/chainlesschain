const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const catalog = require("../src/vendor/lk-channel-presets.json");
const { PROVIDER_PRESETS } = require("../src/llm-config");
const { validateAnswers } = require("../src/ui/llm-config-panel");

function page() {
  const elements = new Map();
  const messages = [];
  let receive;
  const element = (id) => {
    if (!elements.has(id))
      elements.set(id, {
        value: "",
        options: [],
        checked: false,
        addEventListener() {},
        append(option) {
          this.options.push(option);
        },
        replaceChildren() {
          this.options = [];
        },
      });
    return elements.get(id);
  };
  element("protocol").options = ["openai", "anthropic", "gemini", "ollama"].map(
    (value) => ({ value }),
  );
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../media/llm-config.js"), "utf8"),
    {
      URL,
      document: { getElementById: element, createElement: () => ({}) },
      acquireVsCodeApi: () => ({
        postMessage: (value) => messages.push(value),
      }),
      window: {
        addEventListener: (_, callback) => {
          receive = callback;
        },
      },
    },
  );
  const load = (current) =>
    receive({
      data: {
        type: "config",
        current,
        presets: PROVIDER_PRESETS,
        lkCatalog: catalog,
      },
    });
  const idle = () => receive({ data: { type: "busy", value: false } });
  return { element, load, messages, idle };
}

test("LK preset chooses exact alias and isolates every protocol's models", () => {
  const { element: e, load, messages, idle } = page();
  load({
    provider: "openai",
    model: "old",
    baseUrl: "https://api.openai.com/v1",
    hasKey: true,
  });
  e("apiKey").value = "old-key";
  e("preset").value = "lk";
  e("preset").onchange();
  assert.equal(e("model").value, "gpt-6.1-sol");
  assert.equal(e("apiKey").value, "");
  assert.equal(e("baseUrl").value, "https://api.vv666.ai/v1");
  assert.doesNotMatch(e("key-hint").textContent, /可留空/);
  for (const [protocol, model, provider] of [
    ["openai", "gpt-6.1-sol", "custom"],
    ["anthropic", "claude-opus-5-5", "anthropic"],
    ["gemini", "gemini-4-carbon", "gemini"],
  ]) {
    e("protocol").value = protocol;
    e("protocol").onchange();
    assert.equal(e("model").value, model);
    assert.equal(
      e("lk-model").options.length,
      catalog.models.filter((m) => m.type === "chat" && m.protocol === protocol)
        .length,
    );
    e("lk-address").value = "backup";
    e("lk-address").onchange();
    assert.ok(e("baseUrl").value.startsWith("https://api.lk666.ai/"));
    e("form").onsubmit({ preventDefault() {} });
    assert.equal(messages.at(-1).answers.provider, provider);
    assert.equal(e("fields").disabled, true);
    idle();
  }
});

test("LK refresh waits for pending webview operations before the host signals busy", () => {
  const { element: e, load, messages, idle } = page();
  load({
    provider: "custom",
    model: "gpt-6-luna",
    baseUrl: "https://api.lk666.ai/v1",
    hasKey: true,
  });
  for (const id of ["lk-model-refresh", "reload", "test"]) {
    const before = messages.length;
    e(id).onclick();
    assert.equal(e("account").disabled, true);
    e("account").onclick();
    assert.equal(messages.length, before + 1);
    idle();
    assert.equal(e("account").disabled, false);
  }
});

test("LK saved alias survives reread and never reveals its stored key", () => {
  const { element: e, load } = page();
  load({
    provider: "custom",
    model: "team/future",
    baseUrl: "https://api.lk666.ai/v1",
    hasKey: true,
  });
  assert.equal(e("preset").value, "lk");
  assert.equal(e("lk-address").value, "backup");
  assert.equal(e("model").value, "team/future");
  assert.equal(e("apiKey").value, "");
});

test("LK rejects incompatible media/chat protocols and foreign credential reuse", () => {
  const draft = {
    provider: "custom",
    model: "gpt-6.1-sol",
    baseUrl: "https://api.vv666.ai/v1",
    apiKey: "",
    visionModel: "",
  };
  assert.throws(
    () =>
      validateAnswers(draft, {
        provider: "openai",
        baseUrl: "https://api.openai.com/v1",
        hasKey: true,
      }),
    /API Key/,
  );
  assert.throws(
    () =>
      validateAnswers({ ...draft, apiKey: "key", model: "claude-opus-5-5" }),
    /协议/,
  );
  assert.equal(validateAnswers({ ...draft, apiKey: "key" }).provider, "custom");
});
