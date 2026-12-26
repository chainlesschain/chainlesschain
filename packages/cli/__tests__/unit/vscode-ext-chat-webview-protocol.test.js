import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Window } from "happy-dom";
import { randomUUID } from "node:crypto";

import {
  buildChatHtml,
  CHAT_UI_PROTOCOL_VERSION,
} from "../../../vscode-extension/src/chat/chat-html.js";
import { renderElicitationForm } from "../../../vscode-extension/src/chat/elicitation-form.js";
import { createQuestionForms } from "../../../vscode-extension/src/chat/question-form-drafts.js";
import { ChatViewProvider } from "../../../vscode-extension/src/chat/chat-view.js";

function makeHarness() {
  const htmlWrites = [];
  const posted = [];
  let html = "";
  let receiveMessage = null;
  let disposeView = null;
  const webview = {
    cspSource: "vscode-webview:",
    options: {},
    get html() {
      return html;
    },
    set html(value) {
      html = value;
      htmlWrites.push(value);
    },
    postMessage: vi.fn((message) => {
      posted.push(message);
      return Promise.resolve(true);
    }),
    onDidReceiveMessage: vi.fn((listener) => {
      receiveMessage = listener;
      return { dispose: vi.fn() };
    }),
  };
  const view = {
    webview,
    onDidDispose: vi.fn((listener) => {
      disposeView = listener;
      return { dispose: vi.fn() };
    }),
  };
  const vscode = {
    l10n: { t: (text) => text },
    commands: { executeCommand: vi.fn(() => Promise.resolve()) },
    env: { openExternal: vi.fn(() => Promise.resolve(true)) },
    Uri: { parse: vi.fn((value) => ({ value })) },
    window: {},
    workspace: {
      workspaceFolders: [{ uri: { fsPath: "C:\\workspace" } }],
      getConfiguration: () => ({
        get: (key) => (key === "path" ? "mock-cc" : undefined),
      }),
    },
  };
  const provider = new ChatViewProvider(vscode, {
    deps: { getConfiguredProvider: async () => "configured" },
  });

  return {
    provider,
    vscode,
    view,
    htmlWrites,
    posted,
    receive(message) {
      if (!receiveMessage) throw new Error("message listener not registered");
      receiveMessage({
        webviewNonce: provider._draftWebviewNonce,
        webviewInstance: provider._draftWebviewInstance || randomUUID(),
        ...message,
      });
    },
    disposeView() {
      disposeView?.();
    },
  };
}

describe("chat Webview UI protocol self-heal", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("accepts cached-HTML page replacement without allowing retired handshakes to reload it", () => {
    const harness = makeHarness();
    harness.provider.resolveWebviewView(harness.view);
    harness.receive({
      type: "ready",
      uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION,
    });
    const previous = harness.provider._draftWebviewInstance;
    const next = randomUUID();
    harness.receive({
      type: "ready",
      uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION,
      webviewInstance: next,
    });
    for (const type of ["ready", "protocol"]) {
      harness.receive({
        type,
        uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION,
        webviewInstance: previous,
      });
      expect(harness.provider._draftWebviewInstance).toBe(next);
      expect(harness.provider._webviewProtocolConfirmed).toBe(true);
      expect(harness.htmlWrites).toHaveLength(1);
    }
    harness.disposeView();
  });

  it("rebuilds a retained legacy DOM whose ready message has no version", () => {
    const harness = makeHarness();
    harness.provider.resolveWebviewView(harness.view);

    expect(harness.htmlWrites).toHaveLength(1);
    expect(harness.posted[0]).toEqual({
      kind: "protocolProbe",
      uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION,
    });

    harness.receive({ type: "ready" });

    expect(harness.htmlWrites).toHaveLength(2);
    expect(harness.htmlWrites[1]).not.toBe(harness.htmlWrites[0]);
    expect(harness.provider._webviewReady).toBe(false);

    harness.receive({
      type: "ready",
      uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION,
    });

    expect(harness.provider._webviewProtocolConfirmed).toBe(true);
    expect(harness.provider._webviewReady).toBe(true);
    expect(harness.htmlWrites).toHaveLength(2);
    harness.disposeView();
  });

  it("rebuilds an unresponsive retained DOM once without entering a loop", () => {
    const harness = makeHarness();
    harness.provider.resolveWebviewView(harness.view);

    vi.advanceTimersByTime(4_999);
    expect(harness.htmlWrites).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(harness.htmlWrites).toHaveLength(2);

    vi.advanceTimersByTime(5_000);
    expect(harness.htmlWrites).toHaveLength(2);
    harness.disposeView();
  });

  it("rebuilds a retained DOM that reports an older protocol", () => {
    const harness = makeHarness();
    harness.provider.resolveWebviewView(harness.view);

    harness.receive({
      type: "ready",
      uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION - 1,
    });

    expect(harness.htmlWrites).toHaveLength(2);
    expect(harness.provider._webviewProtocolConfirmed).toBe(false);
    harness.disposeView();
  });

  it("treats a matching probe response as ready after an EH restart", () => {
    const harness = makeHarness();
    harness.provider.resolveWebviewView(harness.view);

    harness.receive({
      type: "protocol",
      uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION,
    });

    expect(harness.provider._webviewProtocolConfirmed).toBe(true);
    expect(harness.provider._webviewReady).toBe(true);
    expect(harness.htmlWrites).toHaveLength(1);
    expect(harness.posted.some((message) => message.kind === "tabs")).toBe(
      true,
    );

    const tabPosts = harness.posted.filter(
      (message) => message.kind === "tabs",
    ).length;
    harness.receive({
      type: "protocol",
      uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION,
    });
    expect(
      harness.posted.filter((message) => message.kind === "tabs"),
    ).toHaveLength(tabPosts);
    harness.disposeView();
  });

  it("embeds the protocol in ready and answers Host probes", () => {
    const html = buildChatHtml({
      cspSource: "vscode-webview:",
      nonce: "test-nonce",
    });

    expect(html).toContain(
      `const CC_CHAT_UI_PROTOCOL_VERSION = ${CHAT_UI_PROTOCOL_VERSION};`,
    );
    expect(html).toContain('if (m.kind === "protocolProbe")');
    expect(html).toContain('type: "protocol"');
    expect(html).toContain("uiProtocolVersion: CC_CHAT_UI_PROTOCOL_VERSION");
    expect(html).toContain("CcElicitationSchema");
    expect(html).toContain("CcElicitationForm");
    expect(html).toContain(
      'questionForms.submit(card, m, "openElicitationUrl")',
    );
    expect(html).toContain("Open secure page");
  });

  it("opens a reviewed HTTPS elicitation URL and returns no form content", async () => {
    const harness = makeHarness();
    harness.provider.resolveWebviewView(harness.view);
    harness.receive({
      type: "ready",
      uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION,
    });
    const session = { running: true, sendEvent: vi.fn(() => true) };
    harness.provider.session = session;
    const binding = {
      backgroundAgentId: null,
      sessionId: "session-1",
      turnId: "turn-1",
      toolUseId: "tool-1",
      sequence: 1,
    };

    const conv = harness.provider._activeConv();
    const request = harness.provider._questions.register(conv, {
      id: "question-url-1",
      url: "https://accounts.example.test/authorize",
      elicitation: true,
      mode: "url",
      binding,
    });
    await harness.provider._handleMessage({
      ...request,
      type: "openElicitationUrl",
      id: "question-url-1",
      url: "https://accounts.example.test/authorize",
      binding,
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(harness.vscode.Uri.parse).toHaveBeenCalledWith(
      "https://accounts.example.test/authorize",
    );
    expect(harness.vscode.env.openExternal).toHaveBeenCalledOnce();
    expect(session.sendEvent).toHaveBeenCalledWith({
      type: "answer",
      id: "question-url-1",
      answer: {},
      binding,
    });
    harness.disposeView();
  });

  it("rejects credential-bearing elicitation URLs without opening them", async () => {
    const harness = makeHarness();
    harness.provider.resolveWebviewView(harness.view);
    harness.receive({
      type: "ready",
      uiProtocolVersion: CHAT_UI_PROTOCOL_VERSION,
    });
    const session = { running: true, sendEvent: vi.fn(() => true) };
    harness.provider.session = session;

    const conv = harness.provider._activeConv();
    const request = harness.provider._questions.register(conv, {
      id: "question-url-unsafe",
      url: "https://user:secret@accounts.example.test/authorize",
      elicitation: true,
      mode: "url",
    });
    await harness.provider._handleMessage({
      ...request,
      type: "openElicitationUrl",
      id: "question-url-unsafe",
      url: "https://user:secret@accounts.example.test/authorize",
    });

    expect(harness.vscode.env.openExternal).not.toHaveBeenCalled();
    expect(session.sendEvent).toHaveBeenCalledWith({
      type: "answer",
      id: "question-url-unsafe",
      answer: null,
    });
    harness.disposeView();
  });
});

describe("VS Code MCP elicitation form", () => {
  it("renders and validates the shared restricted schema before replying", () => {
    const window = new Window();
    const document = window.document;
    const card = document.createElement("section");
    const actions = document.createElement("div");
    const onSubmit = vi.fn();

    const rendered = renderElicitationForm({
      document,
      container: card,
      actions,
      schema: {
        type: "object",
        properties: {
          email: {
            type: "string",
            title: "Contact email",
            description: "Used for release notices",
            format: "email",
          },
          channel: {
            type: "string",
            title: "Release channel",
            oneOf: [
              { const: "stable", title: "Stable" },
              { const: "preview", title: "Preview" },
            ],
          },
          rating: {
            type: "integer",
            title: "Rating",
            minimum: 1,
            maximum: 5,
          },
          scopes: {
            type: "array",
            title: "Scopes",
            items: {
              anyOf: [
                { const: "read", title: "Read only" },
                { const: "write", title: "Read and write" },
              ],
            },
            minItems: 1,
            maxItems: 1,
          },
        },
        required: ["email", "channel", "rating", "scopes"],
      },
      onSubmit,
    });

    expect(rendered.rendered).toBe(true);
    expect(card.textContent).toContain("Contact email *");
    expect(card.textContent).toContain("Used for release notices");
    expect(card.textContent).toContain("Preview");
    expect(card.textContent).toContain("Read and write");

    const rows = [...card.querySelectorAll(".elicitation-field")];
    const row = (title) =>
      rows.find((candidate) =>
        candidate.querySelector("label")?.textContent?.startsWith(title),
      );
    row("Contact email").querySelector("input").value = "invalid";
    row("Release channel").querySelector("select").value = "preview";
    row("Rating").querySelector("input").value = "8";
    row("Scopes").querySelector('input[value="read"]').checked = true;
    rendered.submit.click();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(card.textContent).toContain("must be a valid email");
    expect(card.textContent).toContain("must be at most 5");

    row("Contact email").querySelector("input").value = "dev@example.com";
    row("Rating").querySelector("input").value = "5";
    rendered.submit.click();

    expect(onSubmit).toHaveBeenCalledWith({
      email: "dev@example.com",
      channel: "preview",
      rating: 5,
      scopes: ["read"],
    });
  });

  it("restores delayed elicitation snapshots by field identity without overwriting edits", () => {
    const window = new Window();
    const document = window.document;
    const card = document.createElement("section");
    const actions = document.createElement("div");
    const schema = {
      type: "object",
      properties: {
        mode: { type: "string", title: "Mode", enum: ["first", "second"] },
        tags: {
          type: "array",
          title: "Tags",
          items: { type: "string", enum: ["red", "blue"] },
        },
        enabled: { type: "boolean", title: "Enabled" },
        optionalMode: {
          type: "string",
          title: "Optional mode",
          enum: ["quiet", "loud"],
        },
      },
      required: ["mode", "tags", "enabled"],
    };
    renderElicitationForm({
      document,
      container: card,
      actions,
      schema,
      onSubmit: vi.fn(),
    });
    const question = {
      questionInstance: "instance-1",
      questionKey: "question-1",
      draftKey: "draft-1",
      convId: "conversation-1",
      questionState: "draft",
      draftFields: [
        { key: "elicitation:mode" },
        { key: "elicitation:tags" },
        { key: "elicitation:enabled" },
        { key: "elicitation:optionalMode" },
      ],
      draftStorage: false,
    };
    const forms = createQuestionForms({
      document,
      vscode: { postMessage: vi.fn() },
    });
    forms.attach(card, question);
    const mode = card.querySelector("select");
    mode.value = "first";
    mode.dispatchEvent(new window.Event("change"));
    forms.receive({
      kind: "questionDraftSnapshot",
      ...question,
      state: "draft",
      fields: [
        { key: "elicitation:mode", value: "second" },
        { key: "elicitation:tags", value: ["blue"] },
        { key: "elicitation:enabled", value: true },
        { key: "elicitation:optionalMode", value: "loud" },
      ],
    });
    expect(mode.value).toBe("first");

    const cleanWindow = new Window();
    const cleanCard = cleanWindow.document.createElement("section");
    const cleanActions = cleanWindow.document.createElement("div");
    renderElicitationForm({
      document: cleanWindow.document,
      container: cleanCard,
      actions: cleanActions,
      schema,
      onSubmit: vi.fn(),
    });
    const cleanForms = createQuestionForms({
      document: cleanWindow.document,
      vscode: { postMessage: vi.fn() },
    });
    cleanForms.attach(cleanCard, question);
    cleanForms.receive({
      kind: "questionDraftSnapshot",
      ...question,
      state: "draft",
      fields: [
        { key: "elicitation:mode", value: "second" },
        { key: "elicitation:tags", value: ["blue"] },
        { key: "elicitation:enabled", value: true },
        { key: "elicitation:optionalMode", value: "loud" },
      ],
    });
    expect(cleanCard.querySelector("select").value).toBe("second");
    expect(
      [...cleanCard.querySelectorAll('input[type="checkbox"]')].map(
        (control) => control.checked,
      ),
    ).toEqual([false, true, true]);
    expect(cleanCard.querySelectorAll("select")[1].value).toBe("loud");
  });
});
