/** Embedded verbatim in the Webview; no Node or VS Code host dependencies. */
function createQuestionForms({ document, vscode }) {
  const forms = new Map();
  const backup = vscode.getState?.()?.questionDrafts || [];

  function identity(m) {
    return {
      convId: m.convId,
      draftKey: m.draftKey,
      id: m.id,
      questionInstance: m.questionInstance,
      questionKey: m.questionKey,
    };
  }
  function remember() {
    const saved = [...forms.values()]
      .filter((f) => f.dirty && f.m.draftStorage)
      .slice(-16)
      .map((f) => ({ ...identity(f.m), fields: f.fields }));
    while (JSON.stringify(saved).length > 65536) saved.shift();
    vscode.setState?.({ ...vscode.getState?.(), questionDrafts: saved });
  }
  function state(f, value, text) {
    f.state = value;
    for (const control of f.card.querySelectorAll(
      "input,select,textarea,button",
    ))
      control.disabled = value !== "draft";
    f.card.className = value === "archived" ? "approval done" : "approval";
    f.note.textContent =
      text ||
      {
        draft: f.draftHint,
        saving: "Saving answer…",
        pending: "Submitted; waiting for agent confirmation",
        unknown: "Delivery is unknown; no automatic retry.",
        archived: "Question closed; saved text remains editable",
      }[value] ||
      "";
  }
  function restore(f, fields) {
    const values = new Map(fields.map((v) => [v.key, v.value]));
    for (const [index, d] of (f.m.draftFields || []).entries()) {
      if (!d || d.kind === "password" || !values.has(d.key)) continue;
      const controls = controlsForDescriptor(f, d, index);
      if (!controls.length) continue;
      const value = values.get(d.key);
      if (controls.every((control) => control.type === "checkbox")) {
        if (Array.isArray(value)) {
          const selected = new Set(value.map(String));
          for (const control of controls)
            control.checked = selected.has(String(control.value));
        } else if (typeof value === "boolean") {
          controls[0].checked = value;
        }
      } else if (typeof value === "string") {
        controls[0].value = value;
      }
    }
  }
  function capture(f) {
    return (f.m.draftFields || []).flatMap((d, index) => {
      if (!d || d.kind === "password") return [];
      const controls = controlsForDescriptor(f, d, index);
      if (!controls.length) return [];
      const value = controls.every((control) => control.type === "checkbox")
        ? controls.length > 1 || Array.isArray(d.value)
          ? controls
              .filter((control) => control.checked)
              .map((control) => control.value)
          : controls[0].checked
        : controls[0].value;
      return [{ key: d.key, value }];
    });
  }

  function controlsForDescriptor(f, descriptor, index) {
    const exact = f.controls.filter(
      (control) => control.dataset.questionDraftKey === descriptor.key,
    );
    if (exact.length) return exact;
    // Follow-up samples and older webviews used elicitation:<name> keys. Keep
    // those snapshots readable while the canonical host key remains the JSON
    // descriptor key from question-draft-contract.
    const prefix = "elicitation:";
    if (
      typeof descriptor.key === "string" &&
      descriptor.key.startsWith(prefix)
    ) {
      const name = descriptor.key.slice(prefix.length);
      const byName = f.controls.filter(
        (control) => control.dataset.questionDraftName === name,
      );
      if (byName.length) return byName;
    }
    const fallback = f.controls[index];
    return fallback ? [fallback] : [];
  }
  function update(f) {
    f.fields = capture(f);
    f.revision++;
    f.dirty = true;
    remember();
    if (f.m.draftStorage)
      vscode.postMessage({
        type: "questionDraftUpdate",
        ...identity(f.m),
        fields: f.fields,
        revision: f.revision,
      });
  }
  function attach(card, m) {
    const prior = forms.get(m.questionInstance);
    const fields = m.draftFields || [];
    const f = {
      m,
      card,
      controls: [...card.querySelectorAll("input,select,textarea")],
      fields: [],
      revision: 0,
      dirty: false,
      draftHint: fields.some(
        (field) => field.key === "answer-json" && field.kind === "password",
      )
        ? "This form uses a protected JSON input. Its contents are not saved in the draft."
        : fields.some((field) => field.kind === "password")
          ? "Only ordinary fields are saved. Password and write-only fields are excluded."
          : "",
    };
    f.note = document.createElement("div");
    f.note.className = "info";
    f.note.setAttribute("aria-live", "polite");
    card.appendChild(f.note);
    forms.set(m.questionInstance, f);
    if (forms.size > 128) {
      for (const [key, form] of forms) {
        if (!form.card.isConnected && key !== m.questionInstance)
          forms.delete(key);
        if (forms.size <= 128) break;
      }
    }
    const local = prior?.dirty
      ? prior
      : backup.find(
          (b) =>
            b.questionInstance === m.questionInstance &&
            b.questionKey === m.questionKey &&
            b.draftKey === m.draftKey &&
            b.convId === m.convId,
        );
    if (local && m.questionState === "draft") {
      restore(f, local.fields);
      update(f);
    }
    state(
      f,
      m.questionState || "draft",
      m.recoveryError
        ? "Question draft recovery unavailable: " + m.recoveryError
        : "",
    );
    for (const control of f.controls) {
      control.addEventListener("input", () => {
        if (f.state === "draft") update(f);
      });
      control.addEventListener("change", () => {
        if (f.state === "draft") update(f);
      });
    }
    if (m.draftStorage)
      vscode.postMessage({ type: "questionDraftLoad", ...identity(m) });
    return f;
  }
  function submit(card, m, type, answer) {
    const f = forms.get(m.questionInstance);
    if (!f || f.card !== card || f.state !== "draft") return;
    const fields = capture(f);
    state(f, "saving");
    vscode.postMessage({
      type,
      ...identity(m),
      answer,
      fields,
      revision: ++f.revision,
    });
  }
  function receive(m) {
    if (
      ![
        "questionDraftSnapshot",
        "questionDraftError",
        "questionState",
      ].includes(m.kind)
    )
      return false;
    const f = forms.get(m.questionInstance);
    if (
      !f ||
      f.m.questionKey !== m.questionKey ||
      f.m.draftKey !== m.draftKey ||
      f.m.convId !== m.convId
    )
      return true;
    if (m.kind === "questionDraftSnapshot") {
      if (!f.dirty && f.state === "draft" && m.state === "draft")
        restore(f, m.fields || []);
      // A reload must preserve the host's pending/unknown response reservation.
      if (m.state !== "draft") state(f, m.state);
    } else if (m.kind === "questionState") state(f, m.state, m.text);
    else f.note.textContent = "Draft could not be saved: " + m.text;
    return true;
  }
  return { attach, submit, receive };
}
module.exports = { createQuestionForms };
