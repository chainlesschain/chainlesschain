import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DraftStore } from "../../../vscode-extension/src/chat/draft-store.js";
import { ChatViewProvider } from "../../../vscode-extension/src/chat/chat-view.js";
import { buildChatHtml } from "../../../vscode-extension/src/chat/chat-html.js";
import { Window } from "happy-dom";

const roots = [];
const providers = [];
afterEach(async () => {
  for (const p of providers.splice(0)) p.dispose();
  for (const root of roots.splice(0))
    await fs.rm(root, { recursive: true, force: true });
});
async function storage() {
  const root = await fs.mkdtemp(path.join(tmpdir(), "cc-draft-"));
  roots.push(root);
  return root;
}
async function onWindows(action) {
  const descriptor = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { value: "win32" });
  try {
    return await action();
  } finally {
    Object.defineProperty(process, "platform", descriptor);
  }
}
const image = {
  data: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
};
function receipt(sessionId, clientMessageId) {
  return {
    sessionId,
    clientMessageId,
    inputDigest: "a".repeat(64),
    eventHash: "b".repeat(64),
  };
}

async function seedDrafts(root, count, overrides = {}) {
  const keys = [];
  for (let i = 0; i < count; i++) {
    const key = randomUUID();
    const directory = path.join(root, key);
    await fs.mkdir(directory);
    await fs.writeFile(
      path.join(directory, "draft.json"),
      JSON.stringify({
        version: 1,
        key,
        composer: { text: "", images: [] },
        pending: [
          {
            id: "old-input",
            sessionId: "session",
            text: "already sent",
            images: [],
            status: "accepted",
            receipt: receipt("session", "old-input"),
          },
        ],
        questions: [],
        ...overrides,
      }),
    );
    keys.push(key);
  }
  return keys;
}

describe("durable composer storage", () => {
  it.each(["text", "image", "submission"])(
    "reclaims accepted-only legacy records at the conversation limit for a new %s",
    async (kind) => {
      const root = await storage();
      await seedDrafts(root, 128);
      const store = new DraftStore(root);
      const key = randomUUID();
      if (kind === "submission") {
        await store.prepare(key, "session", "new-input", {
          text: "new input",
          images: [],
        });
        expect((await store.view(key)).pending[0].status).toBe("prepared");
      } else {
        await store.save(key, {
          text: "new input",
          ...(kind === "image" ? { images: [image] } : {}),
        });
        const saved = await new DraftStore(root).view(key);
        expect(saved.composer.text).toBe("new input");
        expect(saved.composer.images).toHaveLength(kind === "image" ? 1 : 0);
      }
      expect((await fs.readdir(root)).length).toBeLessThanOrEqual(128);
    },
  );

  it("preserves editable, unconfirmed, rejected, question and unreadable drafts during reclamation", async () => {
    const root = await storage();
    const [textKey] = await seedDrafts(root, 1, {
      composer: { text: "unsent 中文", images: [] },
    });
    const store = new DraftStore(root);
    const imageKey = randomUUID();
    await store.save(imageKey, { text: "", images: [image] });
    const pendingKeys = [];
    for (const status of ["prepared", "unknown", "rejected"]) {
      const key = randomUUID();
      await store.prepare(key, "session", status, {
        text: status,
        images: [image],
      });
      if (status !== "prepared") await store.settle(key, status, status);
      pendingKeys.push(key);
    }
    const questionKey = randomUUID();
    await store.saveQuestion(questionKey, {
      id: randomUUID(),
      digest: "a".repeat(64),
      sessionId: "session",
      requestId: "question",
      title: "Saved answer",
      text: "keep answer",
      fields: [],
      status: "archived",
    });
    const [invalidKey] = await seedDrafts(root, 1);
    await fs.writeFile(path.join(root, invalidKey, "draft.json"), "broken");
    const protectedKeys = [
      textKey,
      imageKey,
      ...pendingKeys,
      questionKey,
      invalidKey,
    ];
    const before = await Promise.all(
      protectedKeys.map((key) =>
        fs.readFile(path.join(root, key, "draft.json")),
      ),
    );
    await seedDrafts(root, 128 - protectedKeys.length);
    await store.save(randomUUID(), { text: "new draft" });
    expect(
      await Promise.all(
        protectedKeys.map((key) =>
          fs.readFile(path.join(root, key, "draft.json")),
        ),
      ),
    ).toEqual(before);
    expect((await store.view(imageKey)).composer.images[0].data).toBe(
      image.data,
    );
    for (const key of pendingKeys)
      expect(
        (await store.recover(key, (await store.view(key)).pending[0].id))
          .images[0].data,
      ).toBe(image.data);
  });

  it("keeps the current accepted record while preparing its next submission at capacity", async () => {
    const root = await storage();
    const [key] = await seedDrafts(root, 128);
    const store = new DraftStore(root);
    await store.prepare(key, "session", "next-input", {
      text: "next input",
      images: [image],
    });
    expect((await store.recover(key, "next-input")).images[0].data).toBe(
      image.data,
    );
  });

  it("reclaims empty directories and owned orphan images without deleting unrelated files", async () => {
    const root = await storage();
    const keys = await seedDrafts(root, 127, { pending: [] });
    await fs.unlink(path.join(root, keys[0], "draft.json"));
    const orphan = path.join(root, keys[0], `cc-chat-img-${randomUUID()}.png`);
    await fs.writeFile(orphan, "orphan");
    const unrelatedKey = randomUUID();
    await fs.mkdir(path.join(root, unrelatedKey));
    const unrelated = path.join(root, unrelatedKey, "keep.txt");
    await fs.writeFile(unrelated, "keep");
    const store = new DraftStore(root);
    await store.save(randomUUID(), { text: "new draft" });
    await expect(fs.stat(orphan)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await fs.readFile(unrelated, "utf8")).toBe("keep");
  });

  it("does not consume a conversation slot when clearing an unsaved composer at capacity", async () => {
    const root = await storage();
    await seedDrafts(root, 128, {
      composer: { text: "keep", images: [] },
      pending: [],
    });
    const store = new DraftStore(root);
    await store.save(randomUUID(), { text: "", images: [] });
    expect(await fs.readdir(root)).toHaveLength(128);
    await expect(store.save(randomUUID(), { text: "new" })).rejects.toThrow(
      "Recover saved drafts",
    );
  });

  it("allows updating and discarding existing records when legacy storage is over capacity", async () => {
    const root = await storage();
    const [key] = await seedDrafts(root, 129, {
      composer: { text: "keep", images: [] },
      pending: [],
    });
    const store = new DraftStore(root);
    await store.prepare(key, "session", "input-1", { text: "saved input" });
    await store.prepare(key, "session", "input-2", { text: "second input" });
    await store.discard(key, "input-1");
    expect((await store.view(key)).pending.map((p) => p.id)).toEqual([
      "input-2",
    ]);
    expect((await store.recover(key, "input-2")).text).toBe("second input");
  });

  it("commits an empty manifest before image cleanup and completes cleanup after page replacement", async () => {
    const root = await storage();
    const key = randomUUID();
    const store = new DraftStore(root);
    await store.save(key, { text: "image draft", images: [image] });
    let current = true;
    let cleanedImage = false;
    const unlink = fs.unlink.bind(fs);
    const spy = vi.spyOn(fs, "unlink").mockImplementation(async (file) => {
      if (String(file).endsWith(".png")) {
        await expect(
          fs.stat(path.join(root, key, "draft.json")),
        ).rejects.toMatchObject({ code: "ENOENT" });
        current = false;
        cleanedImage = true;
      }
      return unlink(file);
    });
    try {
      await store.save(
        key,
        { text: "", images: [] },
        {
          assertCurrent: () => {
            if (!current) throw new Error("inactive page");
          },
        },
      );
      expect(cleanedImage).toBe(true);
      expect(await store.list()).toEqual([]);
      await expect(fs.stat(path.join(root, key))).rejects.toMatchObject({
        code: "ENOENT",
      });
    } finally {
      spy.mockRestore();
    }
  });
  it("rechecks page lifetime before rename and removes an abandoned temporary manifest", async () => {
    const root = await storage();
    const store = new DraftStore(root);
    const key = randomUUID();
    await store.save(key, { text: "original" });
    const before = await fs.readFile(path.join(root, key, "draft.json"));
    let release;
    let paused = false;
    let current = true;
    const gate = new Promise((done) => {
      release = done;
    });
    const quota = store._quota.bind(store);
    const spy = vi
      .spyOn(store, "_quota")
      .mockImplementation(async (...args) => {
        await quota(...args);
        paused = true;
        await gate;
      });
    const saving = store.save(
      key,
      { text: "obsolete" },
      {
        assertCurrent: () => {
          if (!current) throw new Error("inactive page");
        },
      },
    );
    const rejection = expect(saving).rejects.toThrow("inactive page");
    try {
      await until(() => paused);
      current = false;
      release();
      await rejection;
      expect(await fs.readFile(path.join(root, key, "draft.json"))).toEqual(
        before,
      );
      expect(await fs.readdir(path.join(root, key))).toEqual(["draft.json"]);
    } finally {
      release();
      spy.mockRestore();
      await saving.catch(() => {});
    }
  });
  it("recovers text and image snapshots in a fresh store, with no image data in metadata", async () => {
    const root = await storage();
    const key = randomUUID();
    const store = new DraftStore(root);
    await store.save(key, { text: "draft 中文", images: [image] });
    await store.save(key, { text: "edited 中文" });
    const restored = await new DraftStore(root).view(key);
    expect(restored.composer.text).toBe("edited 中文");
    expect(restored.composer.images[0].data).toBe(image.data);
    const metadata = await fs.readFile(
      path.join(root, key, "draft.json"),
      "utf8",
    );
    expect(metadata).not.toContain("base64");
  });
  it("saves a submitted snapshot before clearing the composer, and retains unknown sends", async () => {
    const root = await storage();
    const key = randomUUID();
    const store = new DraftStore(root);
    await store.save(key, { text: "old", images: [image] });
    const prepared = await store.prepare(key, "session-1", "input-1", {
      text: "submitted",
      images: [image],
    });
    expect((await store.view(key)).composer.text).toBe("");
    await store.settle(key, "input-1", "unknown");
    expect(
      (await new DraftStore(root).recover(key, "input-1")).images[0].data,
    ).toBe(image.data);
    await expect(
      store.settle(key, "input-1", "accepted", receipt("other", "input-1")),
    ).rejects.toThrow("match");
    await store.settle(
      key,
      "input-1",
      "accepted",
      receipt("session-1", "input-1"),
    );
    await expect(store.recover(key, "input-1")).rejects.toThrow("Accepted");
    await expect(fs.stat(prepared.paths[0])).rejects.toMatchObject({
      code: "ENOENT",
    });
  });
  it.each([false, true])(
    "preserves saved input when a discard becomes stale before manifest publication (composer: %s)",
    async (withComposer) => {
      const root = await storage();
      const key = randomUUID();
      const store = new DraftStore(root);
      await store.prepare(key, "session-1", "input-1", {
        text: "keep this input",
        images: [image],
      });
      await store.settle(key, "input-1", "unknown");
      if (withComposer)
        await store.save(key, { text: "next draft", images: [image] });
      const directory = path.join(root, key);
      const before = await fs.readFile(path.join(directory, "draft.json"));
      const files = (await fs.readdir(directory)).sort();
      const readdir = fs.readdir.bind(fs);
      let current = true;
      let paused = false;
      let release;
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      const spy = vi
        .spyOn(fs, "readdir")
        .mockImplementation(async (...args) => {
          const entries = await readdir(...args);
          if (args[0] === directory && !paused) {
            paused = true;
            await gate;
          }
          return entries;
        });
      const discarding = store.discard(key, "input-1", {
        assertCurrent: () => {
          if (!current) throw new Error("Inactive editor page");
        },
      });
      const rejection = expect(discarding).rejects.toThrow(
        "Inactive editor page",
      );
      try {
        await until(() => paused);
        current = false;
        release();
        await rejection;
        expect(await fs.readFile(path.join(directory, "draft.json"))).toEqual(
          before,
        );
        expect((await fs.readdir(directory)).sort()).toEqual(files);
        expect(
          (await new DraftStore(root).recover(key, "input-1")).images,
        ).toEqual([expect.objectContaining(image)]);
      } finally {
        release();
        spy.mockRestore();
        await discarding.catch(() => {});
      }
    },
  );
  it("does not silently omit missing attachments or accept a tampered snapshot", async () => {
    const root = await storage();
    const key = randomUUID();
    const store = new DraftStore(root);
    await store.save(key, { text: "keep text", images: [image] });
    const record = JSON.parse(
      await fs.readFile(path.join(root, key, "draft.json"), "utf8"),
    );
    await fs.unlink(path.join(root, key, record.composer.images[0].file));
    expect((await store.view(key)).composer).toMatchObject({
      text: "keep text",
      missingImages: true,
    });
    record.composer.images[0].file = "../../secret.png";
    await fs.writeFile(
      path.join(root, key, "draft.json"),
      JSON.stringify(record),
    );
    await expect(store.view(key)).rejects.toThrow("Invalid draft");
  });
  it("retains the old draft and cleans new attachments when publishing fails", async () => {
    const root = await storage();
    const key = randomUUID();
    const store = new DraftStore(root);
    await store.save(key, { text: "original", images: [image] });
    const before = (await fs.readdir(path.join(root, key))).sort();
    const rename = vi
      .spyOn(fs, "rename")
      .mockRejectedValueOnce(new Error("ENOSPC"));
    try {
      await expect(
        store.save(key, { text: "new", images: [image] }),
      ).rejects.toThrow("ENOSPC");
    } finally {
      rename.mockRestore();
    }
    expect((await store.view(key)).composer.text).toBe("original");
    expect((await fs.readdir(path.join(root, key))).sort()).toEqual(before);
  });
  it.each(["EPERM", "EACCES", "EBUSY"])(
    "preserves the old manifest while recovering from a transient Windows %s rename",
    async (code) => {
      const root = await storage();
      const key = randomUUID();
      const store = new DraftStore(root);
      await store.save(key, { text: "original", images: [image] });
      const file = path.join(root, key, "draft.json");
      const before = await fs.readFile(file);
      const rename = fs.rename.bind(fs);
      let failures = 0;
      const spy = vi
        .spyOn(fs, "rename")
        .mockImplementation(async (source, target) => {
          if (failures++ < 2) {
            expect(await fs.readFile(file)).toEqual(before);
            throw Object.assign(new Error("temporary sharing lock"), { code });
          }
          return rename(source, target);
        });
      try {
        await onWindows(() => store.save(key, { text: "latest 中文🙂" }));
        const restored = await new DraftStore(root).view(key);
        expect(restored.composer.text).toBe("latest 中文🙂");
        expect(restored.composer.images[0].data).toBe(image.data);
        expect(
          (await fs.readdir(path.dirname(file))).some((name) =>
            name.endsWith(".tmp"),
          ),
        ).toBe(false);
      } finally {
        spy.mockRestore();
      }
    },
  );

  it("bounds Windows rename retries and retains the prior draft on permanent refusal", async () => {
    const root = await storage();
    const key = randomUUID();
    const store = new DraftStore(root);
    await store.save(key, { text: "original", images: [image] });
    const file = path.join(root, key, "draft.json");
    const before = await fs.readFile(file);
    const names = (await fs.readdir(path.dirname(file))).sort();
    const failure = Object.assign(new Error("permanent refusal"), {
      code: "EPERM",
    });
    const spy = vi.spyOn(fs, "rename").mockRejectedValue(failure);
    try {
      await onWindows(() =>
        expect(store.save(key, { text: "unsaved" })).rejects.toBe(failure),
      );
      expect(spy.mock.calls.length).toBeGreaterThan(1);
      expect(spy.mock.calls.length).toBeLessThanOrEqual(8);
      expect(await fs.readFile(file)).toEqual(before);
      expect((await fs.readdir(path.dirname(file))).sort()).toEqual(names);
    } finally {
      spy.mockRestore();
    }
  });

  it("rechecks page identity after a Windows rename retry wait", async () => {
    const root = await storage();
    const key = randomUUID();
    const store = new DraftStore(root);
    await store.save(key, { text: "original" });
    const file = path.join(root, key, "draft.json");
    const before = await fs.readFile(file);
    let current = true;
    const spy = vi.spyOn(fs, "rename").mockImplementation(async () => {
      current = false;
      throw Object.assign(new Error("temporary sharing lock"), {
        code: "EPERM",
      });
    });
    try {
      await onWindows(() =>
        expect(
          store.save(
            key,
            { text: "obsolete" },
            {
              assertCurrent: () => {
                if (!current) throw new Error("inactive page");
              },
            },
          ),
        ).rejects.toThrow("inactive page"),
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(await fs.readFile(file)).toEqual(before);
      expect(await fs.readdir(path.dirname(file))).toEqual(["draft.json"]);
    } finally {
      spy.mockRestore();
    }
  });
  it("bounds pending records and does not evict unknown inputs", async () => {
    const store = new DraftStore(await storage());
    const key = randomUUID();
    for (let i = 0; i < 8; i++)
      await store.prepare(key, "session", `input-${i}`, {
        text: `${i}`,
        images: [],
      });
    await expect(
      store.prepare(key, "session", "input-9", { text: "9" }),
    ).rejects.toThrow("eight");
    expect((await store.view(key)).pending).toHaveLength(8);
    await expect(store.save(key, { text: "a".repeat(100001) })).rejects.toThrow(
      "100,000",
    );
  });

  it("serializes rapid edits without rewriting attachment snapshots", async () => {
    const root = await storage();
    const key = randomUUID();
    const store = new DraftStore(root);
    await store.save(key, { text: "first", images: [image] });
    const before = (await fs.readdir(path.join(root, key))).filter((n) =>
      n.endsWith(".png"),
    );
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        store.save(key, { text: `edit-${i}` }),
      ),
    );
    expect((await store.view(key)).composer.text).toBe("edit-19");
    expect(
      (await fs.readdir(path.join(root, key))).filter((n) =>
        n.endsWith(".png"),
      ),
    ).toEqual(before);
    await store.save(key, { text: "", images: [] });
    expect(await store.list()).toEqual([]);
  });
});

function host(root, state = new Map(), deps = {}) {
  const messages = [];
  const sessions = [];
  const provider = new ChatViewProvider(
    {
      workspace: {
        workspaceFolders: [],
        getConfiguration: () => ({ get: () => undefined }),
      },
      commands: { executeCommand() {} },
      window: {},
    },
    {
      storagePath: root,
      state: {
        get: (k) => state.get(k),
        update: async (k, v) => state.set(k, v),
      },
      deps: {
        resolveChatLlm: () => ({}),
        loadTranscriptPage: async () => {
          throw new Error("no transcript");
        },
        createSession: (cfg) => {
          const session = {
            cfg,
            running: true,
            sent: [],
            sendEvent: vi.fn((e) => {
              session.sent.push(e);
              return true;
            }),
            stop() {
              this.running = false;
            },
          };
          sessions.push(session);
          return session;
        },
        ...deps,
      },
    },
  );
  providers.push(provider);
  provider.view = {
    webview: {
      postMessage: (m) => {
        messages.push(m);
        return Promise.resolve(true);
      },
    },
  };
  provider._activeConv();
  provider._postTabs();
  return { provider, sessions, messages, state };
}
async function until(condition) {
  await vi.waitFor(() => expect(condition()).toBeTruthy(), {
    timeout: 4000,
    interval: 5,
  });
}
function init(h, version = 1) {
  const conv = h.provider._activeConv();
  h.sessions.at(-1).cfg.onEvent({
    type: "system",
    subtype: "init",
    session_id: conv.sessionId,
    input_receipts: { version },
  });
}

describe("host durable input lifecycle", () => {
  it.each([true, false])(
    "retains saved attachments while a live agent may consume a pipe write (%s)",
    async (written) => {
      const h = host(await storage());
      const conv = h.provider._activeConv();
      const sending = h.provider._handleMessage({
        type: "send",
        text: "inspect this image",
        images: [image],
        clientMessageId: "pending-image",
      });
      await until(() => h.sessions.length === 1);
      h.sessions[0].sendEvent.mockReturnValue(written);
      init(h);
      await sending;
      const store = h.provider._draftStore;
      const request = {
        type: "draftDiscard",
        convId: conv.id,
        draftKey: conv.draftKey,
        clientMessageId: "pending-image",
        webviewInstance: randomUUID(),
      };
      h.provider._draftWebviewInstance = request.webviewInstance;
      await h.provider._handleMessage(request);
      expect((await store.view(conv.draftKey)).pending).toMatchObject([
        { id: "pending-image", status: "unknown", imageCount: 1 },
      ]);
      expect(
        (await store.recover(conv.draftKey, "pending-image")).images,
      ).toEqual([expect.objectContaining(image)]);
      expect(h.messages.at(-1)).toMatchObject({
        kind: "draftSaveError",
        text: expect.stringContaining("Stop the agent"),
      });
      expect(h.sessions[0].sendEvent).toHaveBeenCalledTimes(1);

      let finishStop;
      let failStop;
      h.sessions[0].stopAndWait = () => {
        h.sessions[0].running = false;
        return new Promise((resolve, reject) => {
          finishStop = resolve;
          failStop = reject;
        });
      };
      h.provider._stopSession(conv, { requireConfirmation: true });
      await h.provider._handleMessage(request);
      expect((await store.view(conv.draftKey)).pending).toHaveLength(1);
      expect(conv.stoppingSession).toBeTruthy();
      failStop(new Error("Child termination is unconfirmed"));
      await until(() => conv.stoppingSession?.status === "failed");
      await h.provider._handleMessage(request);
      expect((await store.view(conv.draftKey)).pending).toHaveLength(1);
      h.provider._stopSession(conv, { requireConfirmation: true });
      finishStop();
      await until(() => !conv.stoppingSession);
      await h.provider._handleMessage(request);
      expect((await store.view(conv.draftKey)).pending).toEqual([]);
      expect(await fs.readdir(store.root)).toEqual([]);
      expect(h.sessions[0].sendEvent).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["page", "conversation", "agent"])(
    "rechecks %s identity when a queued saved-input discard reaches storage",
    async (changed) => {
      const h = host(await storage());
      const conv = h.provider._activeConv();
      const key = conv.draftKey;
      const store = h.provider._draftStore;
      await store.prepare(key, "session-1", "pending-image", {
        text: "keep this input",
        images: [image],
      });
      await store.settle(key, "pending-image", "unknown");
      const page = randomUUID();
      h.provider._draftWebviewInstance = page;
      let release;
      const gate = store._serial(
        () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      );
      await until(() => release);
      const discarding = h.provider._handleMessage({
        type: "draftDiscard",
        convId: conv.id,
        draftKey: key,
        clientMessageId: "pending-image",
        webviewInstance: page,
      });
      try {
        await until(() => store.queued >= 2);
        if (changed === "page") h.provider._draftWebviewInstance = randomUUID();
        if (changed === "conversation") conv.draftKey = randomUUID();
        if (changed === "agent") conv.preparingSubmission = true;
        release();
        await discarding;
        expect((await store.view(key)).pending).toMatchObject([
          { id: "pending-image", status: "unknown", imageCount: 1 },
        ]);
        expect((await store.recover(key, "pending-image")).images).toEqual([
          expect.objectContaining(image),
        ]);
        expect(h.sessions).toEqual([]);
        expect(h.messages.at(-1).kind).toBe("draftSaveError");
      } finally {
        release();
        await Promise.all([gate, discarding]);
      }
    },
  );

  it("rejects a replaced page's saves and drops delayed image writes before publication", async () => {
    const h = host(await storage());
    h.provider.vscode.l10n = { t: (value) => value };
    h.provider._buildChatHtml(h.provider.view);
    h.provider._handleMessage({
      type: "ready",
      webviewNonce: h.provider._draftWebviewNonce,
      webviewInstance: randomUUID(),
    });
    const oldInstance = h.provider._draftWebviewInstance;
    const conv = h.provider._activeConv();
    const key = h.provider._draftKey(conv);
    const request = {
      type: "draftUpdate",
      convId: conv.id,
      draftKey: key,
      webviewInstance: oldInstance,
      revision: 5,
      text: "old page",
      images: [image],
    };
    const store = h.provider._draftStore;
    const original = store._images.bind(store);
    let release;
    let paused = false;
    const gate = new Promise((done) => {
      release = done;
    });
    const spy = vi
      .spyOn(store, "_images")
      .mockImplementation(async (...args) => {
        const metadata = await original(...args);
        paused = true;
        await gate;
        return metadata;
      });
    const oldSave = h.provider._handleMessage(request);
    try {
      await until(() => paused);
      // Reload Webviews executes the same cached HTML, retaining its nonce.
      h.provider._handleMessage({
        type: "ready",
        webviewNonce: h.provider._draftWebviewNonce,
        webviewInstance: randomUUID(),
      });
      const currentInstance = h.provider._draftWebviewInstance;
      expect(currentInstance).not.toBe(oldInstance);
      expect(
        h.provider._handleMessage({
          type: "protocol",
          webviewNonce: h.provider._draftWebviewNonce,
          webviewInstance: oldInstance,
        }),
      ).toBe(false);
      expect(h.provider._draftWebviewInstance).toBe(currentInstance);
      const currentSave = h.provider._handleMessage({
        ...request,
        webviewInstance: currentInstance,
        revision: 1,
        text: "new page",
        images: [],
      });
      release();
      await Promise.all([oldSave, currentSave]);
      await h.provider._handleMessage(request);
      expect((await store.view(key)).composer).toEqual({
        text: "new page",
        images: [],
      });
      expect(
        (await fs.readdir(path.join(store.root, key))).filter((name) =>
          name.endsWith(".png"),
        ),
      ).toEqual([]);
      expect(h.messages.filter((m) => m.kind === "draftSaved")).toEqual([
        expect.objectContaining({
          webviewInstance: currentInstance,
          revision: 1,
        }),
      ]);
      expect(
        h.messages
          .filter((m) => m.kind === "draftSaveError")
          .every((m) => m.webviewInstance === oldInstance),
      ).toBe(true);
    } finally {
      release();
      spy.mockRestore();
      await oldSave;
    }
  });
  it.each(["prepare", "init", "unknown", "session-stop"])(
    "cancels an undispatched saved input during %s without losing its recovery record",
    async (stage) => {
      const h = host(await storage());
      const conv = h.provider._activeConv();
      let release;
      let paused = false;
      const gate = new Promise((done) => {
        release = done;
      });
      const method = stage === "unknown" ? "settle" : "prepare";
      const original = h.provider._draftStore[method].bind(
        h.provider._draftStore,
      );
      const spy = vi
        .spyOn(h.provider._draftStore, method)
        .mockImplementation(async (...args) => {
          const result = await original(...args);
          if (
            stage !== "init" &&
            (method === "prepare" || args[2] === "unknown")
          ) {
            paused = true;
            await gate;
          }
          return result;
        });
      const sending = h.provider._handleMessage({
        type: "send",
        text: "cancelled question",
        clientMessageId: "cancelled-1",
      });
      try {
        if (stage === "init" || stage === "unknown") {
          await until(() => h.sessions.length === 1);
          if (stage === "unknown") init(h);
          else await until(() => conv.inputInitWaiters?.size === 1);
        }
        if (stage !== "init") await until(() => paused);
        if (stage === "session-stop") h.provider._stopSession(conv);
        else expect(h.provider._interruptConversation(conv)).toBe(true);
        release();
        expect(await sending).toBe(false);
        expect(
          h.sessions.flatMap((s) => s.sent).filter((e) => e.type === "user"),
        ).toEqual([]);
        expect(
          (await h.provider._draftStore.view(conv.draftKey)).pending[0],
        ).toMatchObject({
          id: "cancelled-1",
          status: "rejected",
          text: "cancelled question",
        });
        expect(
          h.messages.find((m) => m.kind === "submissionFailed").text,
        ).toContain("stopped");
      } finally {
        release();
        await sending;
        spy.mockRestore();
      }
    },
  );

  it("does not start the agent when the submission cannot be saved", async () => {
    const h = host(await storage());
    const conv = h.provider._activeConv();
    await h.provider._draftStore.save(conv.draftKey, {
      text: "retained draft",
    });
    const prepare = vi
      .spyOn(h.provider._draftStore, "prepare")
      .mockRejectedValueOnce(new Error("disk full"));
    await h.provider._handleMessage({
      type: "send",
      text: "retained draft",
      clientMessageId: "input-1",
    });
    expect(h.sessions).toEqual([]);
    expect(
      (await h.provider._draftStore.view(conv.draftKey)).composer.text,
    ).toBe("retained draft");
    expect(h.messages.find((m) => m.kind === "submissionFailed")).toMatchObject(
      { stored: false },
    );
    prepare.mockRestore();
  });
  it("waits for init, persists UNKNOWN before writing and settles only a correlated ACK", async () => {
    const h = host(await storage());
    const conv = h.provider._activeConv();
    const sending = h.provider._handleMessage({
      type: "send",
      text: "question",
      clientMessageId: "input-1",
    });
    await until(() => h.sessions.length === 1);
    expect(h.sessions[0].sent).toEqual([]);
    init(h);
    await sending;
    expect(h.sessions[0].sent[0]).toMatchObject({
      type: "user",
      client_message_id: "input-1",
      text: "question",
    });
    expect(
      (await h.provider._draftStore.view(conv.draftKey)).pending[0].status,
    ).toBe("unknown");
    expect(h.messages.some((m) => m.kind === "sendAccepted")).toBe(false);
    h.sessions[0].cfg.onEvent({
      type: "system",
      subtype: "input_accepted",
      session_id: "wrong",
      client_message_id: "input-1",
      receipt: receipt("wrong", "input-1"),
    });
    expect(
      (await h.provider._draftStore.view(conv.draftKey)).pending[0].status,
    ).toBe("unknown");
    h.sessions[0].cfg.onEvent({
      type: "system",
      subtype: "input_accepted",
      session_id: conv.sessionId,
      client_message_id: "input-1",
      receipt: receipt(conv.sessionId, "input-1"),
    });
    expect(
      (await h.provider._draftStore.view(conv.draftKey)).pending[0].status,
    ).toBe("accepted");
  });
  it("reloads a stable draft identity and reconciles read-only without starting a session", async () => {
    const root = await storage();
    const h = host(root);
    const conv = h.provider._activeConv();
    const sending = h.provider._handleMessage({
      type: "send",
      text: "lost ACK",
      clientMessageId: "input-1",
    });
    await until(() => h.sessions.length);
    init(h);
    await sending;
    await h.provider._draftStore.save(conv.draftKey, {
      text: "next draft",
      images: [image],
    });
    h.provider.dispose();
    let finishLookup;
    const lookup = vi.fn(
      (sid, id) =>
        new Promise((resolve) => {
          finishLookup = () =>
            resolve({ accepted: true, receipt: receipt(sid, id) });
        }),
    );
    const restored = host(root, h.state, { readInputReceipt: lookup });
    const next = restored.provider._activeConv();
    expect(next.draftKey).toBe(conv.draftKey);
    const recovering = restored.provider._restoreDraft(next, {
      reconcile: true,
    });
    await until(() => finishLookup);
    expect(restored.sessions).toEqual([]);
    expect(lookup).toHaveBeenCalledWith(conv.sessionId, "input-1");
    const snapshot = restored.messages.find((m) => m.kind === "draftSnapshot");
    expect(snapshot.composer.text).toBe("next draft");
    expect(snapshot.composer.images[0].data).toBe(image.data);
    expect(snapshot.pending[0].status).toBe("unknown");
    finishLookup();
    await recovering;
    expect(
      restored.messages.filter((m) => m.kind === "draftSnapshot").at(-1)
        .pending[0].status,
    ).toBe("accepted");
  });
  it("checks only the selected input and preserves an unconfirmed record", async () => {
    const lookup = vi.fn(async () => ({ accepted: false }));
    const h = host(await storage(), new Map(), { readInputReceipt: lookup });
    const conv = h.provider._activeConv();
    conv.sessionId = "receipt-session";
    h.provider._draftKey(conv);
    for (const id of ["earlier-input", "selected-input"]) {
      await h.provider._draftStore.prepare(conv.draftKey, conv.sessionId, id, {
        text: "saved text",
        images: [],
      });
      await h.provider._draftStore.settle(conv.draftKey, id, "unknown");
    }
    await h.provider._restoreDraft(conv, {
      composer: false,
      reconcile: true,
      clientMessageId: "selected-input",
    });
    expect(lookup.mock.calls).toEqual([[conv.sessionId, "selected-input"]]);
    expect(h.sessions).toHaveLength(0);
    expect(
      (await h.provider._draftStore.view(conv.draftKey)).pending.map(
        (item) => item.status,
      ),
    ).toEqual(["unknown", "unknown"]);
  });

  it("records a matching CLI rejection without replaying the input", async () => {
    const h = host(await storage());
    const conv = h.provider._activeConv();
    const sending = h.provider._handleMessage({
      type: "send",
      text: "saved text",
      clientMessageId: "rejected-input",
    });
    await until(() => h.sessions.length);
    init(h);
    await sending;
    h.sessions[0].cfg.onEvent({
      type: "result",
      subtype: "error_input_receipt",
      is_error: true,
      acceptance: "rejected",
      session_id: conv.sessionId,
      client_message_id: "rejected-input",
      error: "Input queue is full",
    });
    expect(
      (await h.provider._draftStore.view(conv.draftKey)).pending[0].status,
    ).toBe("rejected");
    expect(h.sessions[0].sendEvent).toHaveBeenCalledTimes(1);
  });

  it("keeps legacy CLI and failed pipe writes unknown and recoverable", async () => {
    const h = host(await storage());
    const conv = h.provider._activeConv();
    const sending = h.provider._handleMessage({
      type: "send",
      text: "retain me",
      clientMessageId: "input-1",
    });
    await until(() => h.sessions.length);
    h.sessions[0].sendEvent.mockReturnValue(false);
    init(h, 0);
    await sending;
    expect(
      (await h.provider._draftStore.view(conv.draftKey)).pending[0].status,
    ).toBe("unknown");
    expect(
      (await h.provider._draftStore.recover(conv.draftKey, "input-1")).text,
    ).toBe("retain me");
  });
  it("does not dispatch a saved input after its conversation is reset", async () => {
    const h = host(await storage());
    const conv = h.provider._activeConv();
    const sending = h.provider._handleMessage({
      type: "send",
      text: "old",
      clientMessageId: "input-1",
    });
    await until(() => h.sessions.length);
    const oldKey = conv.draftKey;
    h.provider._handleMessage({ type: "new" });
    await sending;
    expect(h.sessions[0].sent).toEqual([]);
    expect(conv.draftKey).not.toBe(oldKey);
    expect((await h.provider._draftStore.view(oldKey)).pending[0].status).toBe(
      "rejected",
    );
  });

  it("keeps closed drafts discoverable and reopens the same draft identity", async () => {
    const h = host(await storage());
    const conv = h.provider._activeConv();
    await h.provider._draftStore.save(conv.draftKey, { text: "closed draft" });
    h.provider._webviewReady = true;
    h.provider._handleMessage({ type: "closeTab", id: conv.id });
    expect((await h.provider._draftStore.list()).map((d) => d.label)).toContain(
      "closed draft",
    );
    h.provider.reopenClosedSession();
    expect(h.provider._activeConv().draftKey).toBe(conv.draftKey);
    expect(h.sessions).toEqual([]);
  });
});

function webview(backup, { withoutRandomUUID = false, html } = {}) {
  const window = new Window({
    settings: {
      enableJavaScriptEvaluation: true,
      disableCSSFileLoading: true,
      disableJavaScriptFileLoading: true,
    },
  });
  const posted = [];
  // This harness tests ACK/page routing; actual codecs run in the separate
  // Chromium journey. Keep completion explicit so ACK alone cannot show img.
  const decoders = [];
  window.HTMLCanvasElement.prototype.getContext = () => ({
    clearRect() {},
    drawImage() {},
  });
  window.Worker = class {
    constructor() {
      decoders.push(this);
    }
    postMessage(images) {
      this.images = images;
    }
    terminate() {
      this.terminated = true;
    }
  };
  if (withoutRandomUUID)
    Object.defineProperty(window, "crypto", {
      value: {
        getRandomValues: window.crypto.getRandomValues.bind(window.crypto),
      },
    });
  let state = backup || {};
  window.acquireVsCodeApi = () => ({
    postMessage: (m) => posted.push(m),
    getState: () => state,
    setState: (s) => {
      state = s;
    },
  });
  window.document.write(
    html ?? buildChatHtml({ nonce: "n", cspSource: "vscode-resource:" }),
  );
  const emit = (data) =>
    window.dispatchEvent(new window.MessageEvent("message", { data }));
  const keys = {
    a: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    b: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  };
  const tabs = (id) =>
    emit({
      kind: "tabs",
      activeId: id,
      tabs: Object.keys(keys).map((id) => ({
        id,
        title: id,
        draftKey: keys[id],
        draftStorage: true,
      })),
    });
  return {
    window,
    posted,
    decoders,
    emit,
    keys,
    tabs,
    input: window.document.getElementById("input"),
    state: () => state,
    page: posted.find((m) => m.type === "ready"),
  };
}
describe("composer recovery in the generated Webview", () => {
  it("validates and sends attachments without workspace draft storage", async () => {
    const h = host(undefined);
    h.provider.vscode.l10n = { t: (value) => value };
    const ui = webview(undefined, {
      html: h.provider._buildChatHtml(h.provider.view),
    });
    try {
      await h.provider._handleMessage(ui.page);
      const tabs = h.messages.find((m) => m.kind === "tabs");
      expect(tabs.tabs[0].draftStorage).toBe(false);
      ui.emit(tabs);
      ui.window.FileReader = class {
        readAsDataURL() {
          this.result = image.data;
          this.onload();
        }
      };
      const paste = new ui.window.Event("paste", { cancelable: true });
      Object.defineProperty(paste, "clipboardData", {
        value: {
          items: [
            {
              type: "image/png",
              getAsFile: () => ({ type: "image/png", size: 70 }),
            },
          ],
        },
      });
      ui.input.dispatchEvent(paste);
      await until(() => ui.posted.some((m) => m.type === "draftUpdate"));
      const request = ui.posted.find((m) => m.type === "draftUpdate");
      expect(ui.decoders).toHaveLength(0);
      await h.provider._handleMessage({
        ...request,
        images: [{ data: "data:image/png;base64,AAAA" }],
      });
      const rejected = h.messages.at(-1);
      expect(rejected).toMatchObject({ kind: "draftImagesChecked", ok: false });
      ui.emit(rejected);
      expect(ui.decoders).toHaveLength(0);
      await h.provider._handleMessage(request);
      const accepted = h.messages.at(-1);
      expect(accepted).toMatchObject({ kind: "draftImagesChecked", ok: true });
      ui.emit({ ...accepted, revision: accepted.revision - 1 });
      expect(ui.decoders).toHaveLength(0);
      ui.emit(accepted);
      expect(ui.decoders).toHaveLength(1);
      ui.decoders[0].onmessage({
        data: {
          results: [
            {
              decodedWidth: 1,
              decodedHeight: 1,
              thumbnails: [{ bitmap: { close() {} }, duration: 100 }],
            },
          ],
        },
      });
      await until(() => ui.window.document.querySelector("#attach canvas"));
      ui.window.document.getElementById("send").click();
      expect(ui.posted.filter((m) => m.type === "send")).toEqual([
        expect.objectContaining({ images: [expect.objectContaining(image)] }),
      ]);
      expect(h.messages.some((m) => m.kind === "draftSaved")).toBe(false);
    } finally {
      await ui.window.happyDOM.abort();
    }
  });

  it.each(["reset", "resume", "close-last", "close-to-unloaded"])(
    "allows text sends after %s changes the active draft",
    async (action) => {
      const h = host(await storage());
      const ui = webview();
      h.provider.view.webview.postMessage = (message) => {
        h.messages.push(message);
        ui.emit(message);
        return Promise.resolve(true);
      };
      vi.spyOn(h.provider, "_restoreTranscript").mockResolvedValue();
      try {
        h.provider._postTabs();
        await h.provider._restoreDraft(h.provider._activeConv());
        if (action === "close-to-unloaded")
          h.provider._convs.create({ activate: false });
        const previous = h.provider._activeConv();
        const previousKey = previous.draftKey;
        if (action === "reset") h.provider._handleMessage({ type: "new" });
        else if (action === "resume")
          h.provider.resumeSessionId("session-to-resume");
        else h.provider._handleMessage({ type: "closeTab", id: previous.id });
        await h.provider._draftStore.queue;
        const current = h.provider._activeConv();
        expect(current.draftKey).not.toBe(previousKey);
        ui.input.value = "ready to send";
        ui.input.dispatchEvent(new ui.window.Event("input"));
        ui.window.document.getElementById("send").click();
        expect(
          ui.posted.find((message) => message.type === "send"),
        ).toMatchObject({
          convId: current.id,
          draftKey: current.draftKey,
          text: "ready to send",
          images: [],
        });
        expect(h.sessions).toEqual([]);
      } finally {
        await ui.window.happyDOM.abort();
      }
    },
  );

  it("retries failed draft loading without losing local text or sending automatically", async () => {
    const h = host(await storage());
    const ui = webview();
    h.provider._draftWebviewInstance = ui.page.webviewInstance;
    h.provider.view.webview.postMessage = (message) => {
      h.messages.push(message);
      ui.emit(message);
      return Promise.resolve(true);
    };
    const conv = h.provider._activeConv();
    try {
      await h.provider._draftStore.save(conv.draftKey, { text: "older text" });
      h.provider._postTabs();
      ui.input.value = "new typing";
      ui.input.dispatchEvent(new ui.window.Event("input"));
      vi.spyOn(h.provider._draftStore, "view").mockRejectedValueOnce(
        new Error("Temporary read failure"),
      );
      await h.provider._restoreDraft(conv);
      expect(ui.window.document.body.textContent).toContain(
        "Temporary read failure",
      );
      ui.window.document.getElementById("send").click();
      expect(ui.posted.some((message) => message.type === "send")).toBe(false);
      const retry = [...ui.window.document.querySelectorAll("button")].find(
        (button) => button.textContent === "Retry loading saved draft",
      );
      expect(retry).toBeTruthy();
      retry.click();
      const request = ui.posted.find(
        (message) => message.type === "draftReload",
      );
      expect(request).toMatchObject({
        convId: conv.id,
        draftKey: conv.draftKey,
        webviewInstance: ui.page.webviewInstance,
      });
      await h.provider._handleMessage(request);
      expect(ui.input.value).toBe("new typing");
      expect(ui.window.document.body.textContent).not.toContain(
        "Temporary read failure",
      );
      expect(ui.posted.some((message) => message.type === "send")).toBe(false);
      ui.window.document.getElementById("send").click();
      expect(
        ui.posted.find((message) => message.type === "send"),
      ).toMatchObject({
        text: "new typing",
        images: [],
      });
      expect(h.sessions).toEqual([]);
    } finally {
      await ui.window.happyDOM.abort();
    }
  });

  it("initializes the page and draft handshake without the secure-context randomUUID API", async () => {
    const ui = webview(undefined, { withoutRandomUUID: true });
    try {
      expect(ui.page.webviewInstance).toMatch(
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
      );
      ui.emit({ kind: "thinking", text: "reasoning is visible" });
      expect(
        ui.window.document.querySelector("details.thinking").textContent,
      ).toContain("reasoning is visible");
    } finally {
      await ui.window.happyDOM.abort();
    }
  });
  it("binds recovery actions to the current page and keeps their errors visible", async () => {
    const ui = webview();
    try {
      ui.tabs("a");
      ui.emit({
        kind: "draftSnapshot",
        convId: "a",
        draftKey: ui.keys.a,
        pending: [{ id: "input-1", status: "unknown", text: "saved input" }],
      });
      for (const [label, type] of [
        ["Check acceptance", "draftReconcile"],
        ["Copy to composer", "draftRecover"],
        ["Discard saved input", "draftDiscard"],
      ]) {
        [...ui.window.document.querySelectorAll("button")]
          .find((button) => button.textContent === label)
          .click();
        const request = ui.posted.find((m) => m.type === type);
        expect(request).toMatchObject({
          webviewInstance: ui.page.webviewInstance,
          convId: "a",
          draftKey: ui.keys.a,
          clientMessageId: "input-1",
        });
        ui.emit({ ...request, kind: "draftSaveError", text: type + " failed" });
        expect(ui.window.document.body.textContent).toContain(type + " failed");
      }
    } finally {
      await ui.window.happyDOM.abort();
    }
  });
  it("ends the receipt wait, checks the exact input once, and displays a recovered acceptance", async () => {
    const ui = webview();
    const setTimeout = ui.window.setTimeout.bind(ui.window);
    const deadlines = [];
    ui.window.setTimeout = (callback, milliseconds, ...args) => {
      if (milliseconds === 30000) {
        deadlines.push(callback);
        return 170001;
      }
      return setTimeout(callback, milliseconds, ...args);
    };
    try {
      ui.tabs("a");
      const message = {
        convId: "a",
        draftKey: ui.keys.a,
        clientMessageId: "queued-input",
      };
      const status = ui.window.document.getElementById("status");
      ui.emit({
        ...message,
        kind: "submissionDispatched",
        receiptSupported: true,
        queuedBehindTurn: true,
      });
      expect(status.textContent).toBe("Input queued behind an earlier turn");
      expect(deadlines).toHaveLength(1);
      deadlines[0]();
      expect(status.textContent).toBe(
        "Input acceptance unconfirmed · see saved input",
      );
      expect(
        ui.posted.filter((event) => event.type === "draftReconcile"),
      ).toEqual([
        expect.objectContaining({
          ...message,
          webviewInstance: ui.page.webviewInstance,
        }),
      ]);
      expect(ui.posted.filter((event) => event.type === "send")).toHaveLength(
        0,
      );
      ui.emit({
        ...message,
        kind: "draftSnapshot",
        pending: [
          {
            id: message.clientMessageId,
            status: "accepted",
            text: "saved text",
          },
        ],
      });
      expect(status.textContent).toBe(
        "Input accepted · waiting for agent response",
      );
    } finally {
      await ui.window.happyDOM.abort();
    }
  });
  it("ignores previous-page image ACKs while accepting the current page's background ACK", async () => {
    const oldUi = webview();
    const ui = webview();
    try {
      expect(ui.page.webviewNonce).toBe(oldUi.page.webviewNonce);
      expect(ui.page.webviewInstance).not.toBe(oldUi.page.webviewInstance);
      ui.tabs("a");
      ui.window.FileReader = class {
        readAsDataURL() {
          this.result = image.data;
          this.onload();
        }
      };
      const paste = new ui.window.Event("paste", { cancelable: true });
      Object.defineProperty(paste, "clipboardData", {
        value: {
          items: [
            {
              type: "image/png",
              getAsFile: () => ({ type: "image/png", size: 70 }),
            },
          ],
        },
      });
      ui.input.dispatchEvent(paste);
      await until(() => ui.posted.some((m) => m.type === "draftUpdate"));
      const request = ui.posted.find((m) => m.type === "draftUpdate");
      expect(request.revision).toBe(1);
      expect(request.webviewInstance).toBe(ui.page.webviewInstance);
      const attachments = ui.window.document.getElementById("attach");
      const before = ui.window.document.body.textContent;
      ui.emit({
        ...request,
        kind: "draftSaved",
        webviewInstance: oldUi.page.webviewInstance,
        revision: 5,
        imagesChanged: true,
      });
      ui.emit({
        ...request,
        kind: "draftSaveError",
        webviewInstance: oldUi.page.webviewInstance,
        text: "old error",
      });
      expect(attachments.querySelectorAll("canvas")).toHaveLength(0);
      expect(ui.window.document.body.textContent).toBe(before);
      ui.tabs("b");
      ui.emit({ ...request, kind: "draftSaved", imagesChanged: true });
      ui.tabs("a");
      expect(attachments.querySelectorAll("canvas")).toHaveLength(0);
      expect(ui.decoders).toHaveLength(1);
      ui.decoders[0].onmessage({
        data: {
          results: [
            {
              decodedWidth: 1,
              decodedHeight: 1,
              frames: 1,
              thumbnails: [{ bitmap: { close() {} }, duration: 100 }],
            },
          ],
        },
      });
      await until(() => attachments.querySelectorAll("canvas").length === 1);
      expect(attachments.querySelectorAll("canvas")).toHaveLength(1);
      expect(attachments.querySelectorAll("img")).toHaveLength(0);
      expect(ui.window.document.body.textContent).toContain(
        "Draft saved on this device",
      );
      expect(ui.posted.some((m) => m.type === "send")).toBe(false);
    } finally {
      await ui.window.happyDOM.abort();
      await oldUi.window.happyDOM.abort();
    }
  });
  it("restores saved text and images, but never overwrites newer local edits", async () => {
    const ui = webview();
    try {
      ui.tabs("a");
      ui.emit({
        kind: "draftSnapshot",
        convId: "a",
        draftKey: ui.keys.a,
        composer: { text: "saved", images: [image] },
        pending: [],
      });
      expect(ui.input.value).toBe("saved");
      expect(
        ui.window.document.getElementById("attach").querySelectorAll(".chip"),
      ).toHaveLength(1);
      ui.input.value = "new typing";
      ui.input.dispatchEvent(new ui.window.Event("input"));
      ui.emit({
        kind: "draftSnapshot",
        convId: "a",
        draftKey: ui.keys.a,
        composer: { text: "stale", images: [] },
        pending: [],
      });
      expect(ui.input.value).toBe("new typing");
      expect(ui.state().draftTextBackup.text).toBe("new typing");
    } finally {
      await ui.window.happyDOM.abort();
    }
  });
  it("keeps input until a matching saved-submission ACK, including background ACKs", async () => {
    const ui = webview();
    try {
      ui.tabs("a");
      ui.input.value = "A question";
      ui.input.dispatchEvent(new ui.window.Event("input"));
      ui.emit({
        kind: "draftSnapshot",
        convId: "a",
        draftKey: ui.keys.a,
        composer: { text: "", images: [] },
        pending: [],
      });
      ui.window.document.getElementById("send").click();
      const send = ui.posted.find((m) => m.type === "send");
      expect(send.clientMessageId).toBeTruthy();
      expect(ui.input.value).toBe("A question");
      ui.tabs("b");
      ui.input.value = "B draft";
      ui.input.dispatchEvent(new ui.window.Event("input"));
      ui.emit({
        kind: "submissionStored",
        convId: "a",
        draftKey: ui.keys.a,
        clientMessageId: send.clientMessageId,
      });
      expect(ui.input.value).toBe("B draft");
      ui.tabs("a");
      expect(ui.input.value).toBe("");
    } finally {
      await ui.window.happyDOM.abort();
    }
  });
  it("restores the short text backup across Webview reload and blocks missing images", async () => {
    const key = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const ui = webview({
      draftTextBackup: { key, text: "last keystroke", pendingId: null },
    });
    try {
      ui.tabs("a");
      expect(ui.input.value).toBe("last keystroke");
      ui.window.document.getElementById("send").click();
      expect(ui.posted.filter((m) => m.type === "send")).toEqual([]);
      ui.emit({
        kind: "draftSnapshot",
        convId: "a",
        draftKey: ui.keys.a,
        composer: { text: "older text", images: [image] },
        pending: [],
      });
      expect(ui.input.value).toBe("last keystroke");
      expect(
        ui.window.document.getElementById("attach").querySelectorAll(".chip"),
      ).toHaveLength(1);
      ui.tabs("b");
      ui.emit({
        kind: "draftSnapshot",
        convId: "b",
        draftKey: ui.keys.b,
        composer: { text: "image draft", images: [], missingImages: true },
        pending: [],
      });
      ui.window.document.getElementById("send").click();
      expect(ui.posted.filter((m) => m.type === "send")).toEqual([]);
    } finally {
      await ui.window.happyDOM.abort();
    }
  });
});
