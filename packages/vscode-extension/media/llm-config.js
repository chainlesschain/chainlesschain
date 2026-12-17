"use strict";
/* global acquireVsCodeApi, document, window */
const vscode = acquireVsCodeApi();
const $ = (id) => document.getElementById(id);
let current = null,
  lkCatalog = null,
  savedConnections = [],
  presets = [],
  busy = false,
  dirty = false;
const protocols = ["openai", "anthropic", "gemini", "ollama"];
const normalized = (url) => String(url || "").replace(/\/+$/, "");
function provider() {
  if ($("preset").value === "lk")
    return $("protocol").value === "openai" ? "custom" : $("protocol").value;
  return $("preset").value === "relay"
    ? $("protocol").value
    : $("preset").value;
}
function update() {
  const lk = $("preset").value === "lk";
  $("protocol-field").hidden = !lk && $("preset").value !== "relay";
  $("lk-address-field").hidden = !lk;
  $("lk-model-field").hidden = !lk;
  for (const option of $("protocol").options || [])
    option.disabled = lk && option.value === "ollama";
  const p = provider();
  $("key-field").hidden = p === "ollama";
  const same =
    p === current?.provider &&
    normalized($("baseUrl").value.trim()) === normalized(current?.baseUrl);
  const savedKey =
    (same && current?.hasKey) ||
    savedConnections.some(
      (row) =>
        row.hasKey &&
        ((lk && row.channel === "lk") ||
          (row.provider === p &&
            normalized(row.baseUrl) === normalized($("baseUrl").value.trim()))),
    );
  $("apiKey").placeholder = savedKey
    ? "此渠道密钥已保存 · 留空自动恢复"
    : "输入此服务的 API Key";
  $("key-hint").textContent = savedKey
    ? "此渠道凭证已保存，留空会自动恢复；密钥不会回传到页面。"
    : p === "custom" && !lk
      ? "本地算力平台的密钥按平台要求填写，可留空；更换地址不会复用原服务的密钥。"
      : "新服务或新中转地址需填写对应密钥，原服务的密钥不会被复用。";
  $("url-hint").textContent =
    p === "ollama"
      ? "例如 http://localhost:11434；不要填写 /api/generate。"
      : p === "gemini"
        ? "填写 Gemini 兼容接口基础地址，通常以 /v1beta 结尾。"
        : p === "anthropic"
          ? "填写 Anthropic 兼容接口基础地址，通常以 /v1 结尾；不要填写 /messages。"
          : lk
            ? "LK 基础地址由协议和主备选择生成；保存前填写渠道密钥。"
            : p === "custom"
              ? "力数等本地平台：例如 http://192.168.1.100:8889/v1；模型 ID 以平台 API 为准。"
              : "例如 https://your-relay.example/v1；不要填写 /chat/completions。";
  try {
    const url = new URL($("baseUrl").value);
    $("http-field").hidden =
      url.protocol !== "http:" ||
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    $("http-field").hidden = true;
  }
  $("fields").disabled = busy;
  $("save").disabled = busy || !dirty;
  $("test").disabled = busy || dirty || !current?.model;
  $("reload").disabled = busy;
  $("account-card").hidden = !lk;
  $("account").disabled =
    busy || Boolean(querying) || dirty || !current?.hasKey || !lk;
  $("account-refresh").disabled = $("account").disabled;
  if (dirty) clearAccount();
  $("account-note").textContent = dirty
    ? "保存连接后可查询账户。"
    : !current?.hasKey
      ? "请先保存 LK 连接和密钥。"
      : "查询当前 Key 的模型价格和近 1 天实扣。";
  $("dirty").textContent = dirty
    ? "有未保存的修改 · 保存后再测试"
    : "配置已同步";
}
function fill(c) {
  clearAccount();
  const lk =
    lkCatalog &&
    Object.values(lkCatalog.channel.addresses).some((origin) =>
      [origin + "/v1", origin + "/v1beta"].includes(normalized(c.baseUrl)),
    ) &&
    ["custom", "openai", "anthropic", "gemini"].includes(c.provider);
  const preset = presets.find(
    (p) =>
      p.id === c.provider &&
      // Provider-specific IDs carry credential and pricing identity. Keep
      // those IDs when their saved endpoint uses a relay.
      (!protocols.includes(c.provider) ||
        normalized(p.baseUrl) === normalized(c.baseUrl)),
  );
  $("preset").value = lk ? "lk" : preset ? preset.id : "relay";
  $("protocol").value = protocols.includes(c.provider) ? c.provider : "openai";
  if (lk) {
    $("lk-address").value = normalized(c.baseUrl).startsWith(
      lkCatalog.channel.addresses.backup + "/",
    )
      ? "backup"
      : "primary";
    fillLkModels(c.model);
  }
  for (const key of ["model", "baseUrl", "visionModel"])
    $(key).value = c[key] || "";
  $("apiKey").value = "";
  $("allowHttp").checked = false;
  $("saved-provider").textContent = lk
    ? "LK · " +
      ($("protocol").selectedOptions?.[0]?.textContent || $("protocol").value)
    : presets.find((p) => p.id === c.provider)?.label || c.provider;
  $("saved-model").textContent = c.model || "未配置";
  $("saved-url").textContent = c.baseUrl || "未配置";
  $("saved-key").textContent = c.hasKey
    ? "已安全保存"
    : c.provider === "ollama"
      ? "本地服务无需密钥"
      : c.provider === "custom"
        ? "未配置密钥 · 由本地平台决定是否需要"
        : "未配置";
  $("connection-status").textContent = c.model ? "已读取配置" : "等待配置";
  dirty = false;
  update();
}
$("preset").onchange = () => {
  const saved = savedConnections.find((row) =>
    $("preset").value === "lk"
      ? row.channel === "lk"
      : row.provider === $("preset").value && row.channel !== "lk",
  );
  if (saved) {
    fill(saved);
    dirty = true;
    update();
    return;
  }
  if ($("preset").value === "lk") {
    $("protocol").value = "openai";
    $("lk-address").value = "primary";
    applyLk();
    return;
  }
  const p = presets.find((p) => p.id === $("preset").value);
  if (p) {
    $("baseUrl").value = p.baseUrl;
    $("model").value = p.defaultModel;
    $("visionModel").value = p.visionModel || "";
  }
  $("apiKey").value = "";
  dirty = true;
  update();
};
$("protocol").onchange = () => {
  if ($("preset").value === "lk") {
    applyLk();
    return;
  }
  $("apiKey").value = "";
  dirty = true;
  update();
};
function fillLkModels(selected) {
  const protocol = $("protocol").value;
  const options = $("lk-model");
  const models = lkCatalog.models.filter(
    (m) => m.type === "chat" && m.compatibleProtocols.includes(protocol),
  );
  options.replaceChildren();
  for (const model of models) {
    const option = document.createElement("option");
    option.value = model.id;
    option.textContent = model.label + " (" + model.id + ")";
    options.append(option);
  }
  const model = selected || lkCatalog.channel.protocols[protocol].defaultModel;
  options.value = models.some(({ id }) => id === model)
    ? model
    : selected
      ? ""
      : models[0]?.id || "";
}
function applyLk() {
  const protocol = $("protocol").value;
  fillLkModels();
  $("baseUrl").value =
    lkCatalog.channel.addresses[$("lk-address").value] +
    lkCatalog.channel.protocols[protocol].basePath;
  $("model").value =
    $("lk-model").value || lkCatalog.channel.protocols[protocol].defaultModel;
  $("visionModel").value = "";
  $("apiKey").value = "";
  dirty = true;
  update();
}
$("lk-address").onchange = () => {
  const model = $("model").value;
  applyLk();
  $("model").value = model;
  $("lk-model").value = model;
};
$("lk-model").onchange = () => {
  $("model").value = $("lk-model").value;
  dirty = true;
  update();
};
for (const key of ["model", "baseUrl", "visionModel", "apiKey", "allowHttp"])
  $(key).addEventListener("input", () => {
    dirty = true;
    update();
  });
// Disable competing operations synchronously, before the Extension Host
// round trip. Its final busy:false re-enables the form on success or failure.
function submitOperation(message) {
  if (busy) return;
  busy = true;
  update();
  vscode.postMessage(message);
}
$("form").onsubmit = (event) => {
  event.preventDefault();
  if (busy) return;
  const answers = {
    provider: provider(),
    model: $("model").value,
    baseUrl: $("baseUrl").value,
    visionModel: $("visionModel").value,
    apiKey: $("apiKey").value,
    allowHttp: $("allowHttp").checked,
  };
  submitOperation({ type: "save", answers });
};
$("reload").onclick = () => submitOperation({ type: "reload" });
$("lk-model-refresh").onclick = () => submitOperation({ type: "lk-models" });
$("saved-connection").onchange = () => {
  const index = $("saved-connection").value;
  if (index === "" || !savedConnections[index]) return;
  fill(savedConnections[index]);
  dirty = true;
  update();
};
$("test").onclick = () => submitOperation({ type: "test" });
// Account data only lives in this webview and is cleared when its saved
// connection changes. All server-provided text is inserted as plain text.
let accountSequence = 0;
let querying = null;
const dialog = $("account-dialog");
const accountViews = ["prices", "records"];
function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}
const secondary = (value) => node("span", value, "lk-secondary");
function amount(value) {
  if (!Number.isFinite(value)) return "—";
  if (value > 0 && value < 1e-8) return String(value);
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  });
}
function localTime(value, full = false) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  return new Date(value).toLocaleString("zh-CN", {
    ...(full ? { year: "numeric" } : {}),
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    ...(full ? { second: "2-digit" } : {}),
    hour12: false,
  });
}
function selectAccountView(view) {
  for (const name of accountViews) {
    const selected = name === view;
    const tab = $("account-" + name + "-tab");
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    $("account-" + name).hidden = !selected;
  }
}
for (const name of accountViews) {
  const tab = $("account-" + name + "-tab");
  tab.onclick = () => selectAccountView(name);
  tab.onkeydown = (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? "prices"
        : event.key === "End"
          ? "records"
          : accountViews.find((v) => v !== name);
    selectAccountView(next);
    $("account-" + next + "-tab").focus();
  };
}
function clearAccount() {
  if (dialog.open) dialog.close();
  querying = null;
  $("account-details").hidden = true;
  $("account-content").hidden = true;
  $("account-status").hidden = true;
  for (const id of ["result", "source", "updated", "status"]) {
    $("account-" + id).textContent = "";
  }
  clearAccountData();
}
function amountLabel(value) {
  const label = node("strong", amount(value));
  if (Number.isFinite(value)) label.append(secondary("算力"));
  return label;
}
function renderTotals({ balance, usage, days, scope }) {
  const quota = balance?.quota;
  const summary = $("account-result");
  const metrics = $("account-metrics");
  summary.replaceChildren();
  metrics.replaceChildren();
  const count = usage?.total?.count;
  for (const [label, value, note, isQuota] of [
    ["账户余额", balance?.balance, "LK 账户"],
    [
      "近 " + days + " 天实扣",
      usage?.total?.cost,
      (scope === "user" ? "全部 Key" : "当前 Key") +
        (count == null ? "" : " · " + count + " 次请求"),
    ],
    [
      "Key 剩余额度",
      quota?.remaining,
      "已用 " + amount(quota?.used) + (quota?.used == null ? "" : " 算力"),
      true,
    ],
  ]) {
    const metric = node("div");
    metric.append(
      secondary(label),
      isQuota && quota?.unlimited
        ? node("strong", "不限额")
        : amountLabel(value),
      secondary(note),
    );
    metrics.append(metric);
    if (!isQuota) {
      const line = node("div", null, "lk-line");
      line.append(secondary(label), amountLabel(value));
      summary.append(line);
    }
  }
}
function tableFor(panel, headings) {
  const table = node("table", null, "lk-table");
  const row = table.createTHead().insertRow();
  for (const text of headings) {
    const th = node("th", text);
    th.scope = "col";
    row.append(th);
  }
  const body = table.createTBody();
  panel.append(table);
  return (...values) => {
    const row = body.insertRow();
    values.forEach((value, i) => {
      const cell = row.insertCell();
      cell.dataset.label = headings[i];
      cell.append(value);
    });
  };
}
function linePair(main, small) {
  const label = node("div", main || "—", "lk-pair");
  if (small) label.append(secondary(small));
  return label;
}
function stateLabel(text, status = "") {
  return node("span", text, "lk-state " + status);
}
function renderPrices({ pricing, errors }) {
  const panel = $("account-prices");
  panel.replaceChildren();
  if (!pricing) {
    panel.append(secondary(errors?.pricing || "暂无价格信息"));
    return;
  }
  if (pricing.available === false)
    panel.append(
      node("p", "当前 Key 无此模型权限，以下价格仅供参考。", "lk-warning"),
    );
  if (!pricing.groups.length) {
    panel.append(secondary("该模型暂无渠道报价"));
    return;
  }
  const perToken = pricing.groups.filter((g) => g.billingMethod === "按token");
  const fixed = pricing.groups.filter((g) => g.billingMethod !== "按token");
  const status = (group) =>
    !group.active
      ? stateLabel("已停用")
      : group.allowed && pricing.available !== false
        ? stateLabel("可用", "ok")
        : stateLabel("无权限", "warn");
  if (perToken.length) {
    panel.append(
      node("p", "算力 / 百万 Token · 单价已含当前时段折扣", "lk-secondary"),
    );
    const add = tableFor(panel, ["渠道分组", "输入单价", "输出单价", "状态"]);
    for (const g of perToken)
      add(
        g.name || "—",
        amount(g.inputPerMillion),
        amount(g.outputPerMillion),
        status(g),
      );
  }
  if (fixed.length) {
    panel.append(node("p", "其他计费方式 · 单位为算力", "lk-secondary"));
    const add = tableFor(panel, ["渠道分组", "计费方式", "基础价", "状态"]);
    for (const g of fixed)
      add(
        g.name || "—",
        g.billingMethod || "—",
        amount(g.basePrice),
        status(g),
      );
  }
  panel.append(node("p", "实际使用的渠道分组以账单为准。", "lk-caption"));
}
function renderRecords({ records, errors, days, scope }) {
  const panel = $("account-records");
  panel.replaceChildren();
  if (!records?.rows.length) {
    panel.append(
      secondary(errors?.records || "近 " + days + " 天暂无账单记录"),
    );
    return;
  }
  const { rows, total, offset } = records;
  const start = offset ?? 0;
  panel.append(
    node(
      "p",
      (scope === "user" ? "全部 Key" : "当前 Key") +
        " · 第 " +
        (start + 1) +
        "–" +
        (start + rows.length) +
        " 条" +
        (total == null ? "" : "，共 " + total + " 条") +
        " · 单位为算力",
      "lk-secondary",
    ),
  );
  const add = tableFor(panel, [
    "模型 / 渠道",
    "时间 / 任务 ID",
    "状态",
    "实扣",
  ]);
  for (const r of rows) {
    const state = r.refunded
      ? stateLabel("已退款", "warn")
      : r.state === "success"
        ? stateLabel("成功", "ok")
        : r.state === "failed"
          ? stateLabel("失败", "error")
          : stateLabel(r.state === "running" ? "运行中" : r.state || "未知");
    add(
      linePair(r.model, r.group),
      linePair(localTime(r.createdAt || r.completedAt), r.taskId),
      state,
      linePair(
        amount(r.cost),
        r.refunded ? "已退 " + amount(r.refundedAmount) : "",
      ),
    );
  }
  panel.append(
    node(
      "p",
      "实扣已计入退款。运行中可能为预扣，显示 0 不代表免费。更多日期和翻页请用 cc llm account --help。",
      "lk-caption",
    ),
  );
}
function queryAccount() {
  if ($("account").disabled || querying) return;
  if (!dialog.open) {
    selectAccountView("prices");
    dialog.showModal();
  }
  querying = ++accountSequence;
  clearAccountData();
  $("account-content").hidden = true;
  $("account-details").hidden = true;
  $("account-status").hidden = false;
  $("account-status").className = "lk-loading";
  $("account-result").textContent = $("account-status").textContent =
    "正在查询价格与余额…";
  $("account-source").textContent = current.model;
  $("account-updated").textContent = "";
  $("account-body").scrollTop = 0;
  submitOperation({ type: "account", requestId: querying });
}
function showAccount({ requestId, account, error }) {
  if (!querying || requestId !== querying || dirty) return;
  querying = null;
  update();
  const status = $("account-status");
  status.className = "lk-warning";
  if (!account) {
    $("account-result").textContent = status.textContent =
      error || "查询失败，请重试。";
    return;
  }
  const warnings = Object.values(account.errors || {});
  status.hidden = !warnings.length;
  status.textContent = warnings.join(" ");
  $("account-source").textContent =
    account.model + " · " + account.origin.replace(/^https:\/\//, "");
  const time = localTime(account.fetchedAt, true);
  $("account-updated").textContent = time ? "更新于 " + time : "";
  renderTotals(account);
  renderPrices(account);
  renderRecords(account);
  if (warnings.length)
    $("account-result").append(node("p", "部分数据未能获取", "lk-warning"));
  $("account-content").hidden = false;
  $("account-details").hidden = false;
}
function clearAccountData() {
  for (const id of ["metrics", "prices", "records"])
    $("account-" + id).textContent = "";
}
$("account").onclick = $("account-refresh").onclick = queryAccount;
$("account-details").onclick = () => dialog.showModal();
$("account-close").onclick = () => dialog.close();
window.addEventListener("message", ({ data: m }) => {
  if (m.type === "lk-catalog" && lkCatalog) {
    lkCatalog = { ...lkCatalog, ...m.catalog };
    if ($("preset").value === "lk") fillLkModels($("model").value);
    $("lk-model-source").textContent =
      lkCatalog.source === "live" ? "平台最新目录" : "内置离线目录";
    return;
  }
  if (m.type === "config") {
    current = m.current;
    presets = m.presets;
    lkCatalog = m.lkCatalog;
    savedConnections = m.savedConnections || [];
    $("saved-connection").replaceChildren();
    for (const [index, row] of [
      { label: "选择已保存渠道" },
      ...savedConnections,
    ].entries()) {
      const option = document.createElement("option");
      option.value = index === 0 ? "" : String(index - 1);
      option.textContent =
        row.label || `${row.provider} · ${row.baseUrl} · ${row.model}`;
      $("saved-connection").append(option);
    }
    $("preset").replaceChildren();
    for (const p of [
      ...(lkCatalog ? [{ id: "lk", label: "LK API 聚合平台" }] : []),
      ...presets,
      { id: "relay", label: "自定义 / 中转站" },
    ]) {
      const option = document.createElement("option");
      option.value = p.id;
      option.textContent = p.label;
      $("preset").append(option);
    }
    fill(current);
  } else if (m.type === "busy") {
    busy = m.value;
    update();
  } else if (m.type === "notice") {
    $("notice").textContent = m.text;
    $("notice").className = "notice " + m.kind;
  } else if (m.type === "account") {
    showAccount(m);
  }
});
vscode.postMessage({ type: "ready" });
