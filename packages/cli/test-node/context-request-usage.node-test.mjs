import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

import { draftUsage } from "../scripts/report-draft-usage.mjs";
import { requestUsage } from "../src/lib/context-request-usage.js";
import { buildReadFilePage } from "../src/lib/read-file-page.js";
import {
  createReadTelemetryProjection,
  projectProviderToolResults,
  foldSelectedReadPages,
} from "../src/lib/provider-tool-result-projection.js";
import {
  prepareCanonicalProviderContext,
  getCanonicalProviderSourceMapping,
  estimateLogicalInputTokens,
} from "../src/lib/context-memory-kernel/provider-context.js";

test("request timeline separates cache, missing counters, retries, first write and compactions", () => {
  const events = [
    ["model_usage_started", { callId: "private", source: "model" }],
    [
      "model_usage_unknown",
      { callId: "private", code: "provider_call_failed", failure: "private" },
    ],
    ["llm_retry", { call_id: "private", attempt: 1, reason: "private" }],
    ["model_usage_started", { callId: "c2", source: "model" }],
    [
      "token_usage",
      {
        callId: "c2",
        usage: {
          input_tokens: 100,
          output_tokens: 10,
          cache_read_input_tokens: 50,
        },
      },
    ],
    ["tool_call", { tool: "write_file", is_error: true }],
    ["compact", { messages: ["private"] }],
    [
      "token_usage",
      {
        usage: { input_tokens: 7, output_tokens: 0 },
        source: "semantic-compaction",
      },
    ],
    ["tool_call", { tool: "write_file", is_error: false, path: "private" }],
    ["model_usage_started", { callId: "c3" }],
  ].map(([type, data]) => ({ type, data }));
  const report = requestUsage(events);
  assert.equal(report.unknown, 2);
  assert.equal(report.firstWriteAfter, 3);
  assert.deepEqual(report.compactionsAfter, [2]);
  assert.equal(report.requests[1].cacheReadTokens, 50);
  assert.equal(report.requests[1].cacheWriteTokens, null);
  assert.equal(report.requests[3].inputTokens, null);
  assert.equal(report.retries[0].request, 1);
  assert.doesNotMatch(JSON.stringify(report), /private/);
});

test("context --sources reads persisted call events without disclosing payloads", () => {
  const root = fs.realpathSync(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(root, "cc-usage-session-"));
  const home = path.join(dir, ".chainlesschain");
  const cwd = path.join(dir, "project");
  fs.mkdirSync(cwd);
  const env = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    TEMP: os.tmpdir(),
    TMP: os.tmpdir(),
    HOME: dir,
    USERPROFILE: dir,
    CHAINLESSCHAIN_HOME: home,
    CC_HOME: home,
  };
  const run = (...args) =>
    execFileSync(process.execPath, args, {
      env,
      cwd,
      encoding: "utf8",
      timeout: 30000,
    });
  const store = new URL(
    "../src/harness/jsonl-session-store.js",
    import.meta.url,
  );
  const cli = fileURLToPath(
    new URL("../bin/chainlesschain.js", import.meta.url),
  );
  try {
    run(
      "--input-type=module",
      "-e",
      `
      import * as store from ${JSON.stringify(store.href)};
      const id="usage-sample";
      store.startSession(id,{model:"example",provider:"openai"});
      store.appendUserMessage(id,"private fixture text");
      store.appendEvent(id,"model_usage_started",{callId:"private-id",source:"model"});
      store.appendTokenUsage(id,{callId:"private-id",usage:{input_tokens:400,output_tokens:8,cache_read_input_tokens:200}});
      store.appendToolCallCompact(id,{tool:"write_file",isError:false});
      store.appendEvent(id,"model_usage_started",{callId:"other-private-id",source:"model"});
      store.appendEvent(id,"model_usage_unknown",{callId:"other-private-id",code:"provider_call_failed"});
    `,
    );
    const report = JSON.parse(
      run(cli, "context", "usage-sample", "--sources", "--json"),
    );
    assert.equal(report.requestUsage.firstWriteAfter, 1);
    assert.equal(report.requestUsage.requests[0].cacheReadTokens, 200);
    assert.equal(report.requestUsage.requests[1].state, "provider_call_failed");
    assert.equal(report.requestUsage.unknown, 1);
    assert.doesNotMatch(JSON.stringify(report.requestUsage), /private/u);
    assert.equal(
      JSON.parse(run(cli, "context", "usage-sample", "--json")).requestUsage,
      undefined,
    );
  } finally {
    if (
      path.dirname(dir) === root &&
      path.basename(dir).startsWith("cc-usage-session-")
    )
      fs.rmSync(dir, { recursive: true, force: true });
  }
});
test("saved draft receipts bind the right independent verdict without exposing raw diagnostics", () => {
  const hash = "sha256:" + "1".repeat(64);
  const record = {
    id: "verify-02",
    run: "1",
    round: 0,
    delivery: { summaryDigest: hash, requestsBeforeWrite: 1 },
    acceptance: {
      deliverySummary: hash,
      summaryDigest: hash,
      independentOutcome: "failed",
    },
    usage: { physical: 2, verifiedKnownTokens: 12 },
  };
  const v = { planDigest: hash, packageSetDigest: hash, attempts: [record] };
  const csv =
    "run,sample,round,request,retryOf,mode,http,error,elapsedMs,inputTokens,completionTokens,totalTokens\n1,verify-02,0,1,,sse,503,private,25,,,\n1,verify-02,0,2,1,sse,200,,10,10,2,12\n";
  const report = draftUsage(v, csv);
  assert.deepEqual(report.rounds[0], {
    drafts: 1,
    requests: 2,
    unknown: 1,
    knownTokens: 12,
  });
  assert.equal(report.drafts[0].requests[1].retryOf, 1);
  assert.equal(report.drafts[0].binding, "delivery-summary");
  assert.doesNotMatch(JSON.stringify(report), /private/);
  assert.throws(() => draftUsage(v, csv.replace("0,2,1", "0,2,2")), /retry/);
  record.acceptance.deliverySummary = "other";
  assert.throws(() => draftUsage(v, csv), /mismatched/);
  delete record.acceptance.deliverySummary;
  assert.equal(draftUsage(v, csv).drafts[0].binding, "legacy-attempt-only");
  record.acceptance.checkedFiles = [hash];
  assert.throws(() => draftUsage(v, csv), /mismatched/);
});

const usageHeader =
  "run,sample,round,request,retryOf,mode,http,error,elapsedMs,inputTokens,completionTokens,totalTokens\n";
function archivedUsage() {
  const hash = "sha256:" + "2".repeat(64);
  const record = {
    run: "2",
    id: "verify-06",
    round: 0,
    delivery: { summaryDigest: hash },
    acceptance: {
      summaryDigest: hash,
      deliverySummary: hash,
      independentOutcome: "passed",
    },
    usage: {
      physical: 2,
      verifiedUsage: 1,
      verifiedKnownTokens: 22268,
      unknownUsageIds: [1],
    },
  };
  const interruption = {
    run: "1",
    id: record.id,
    round: 0,
    missingDelivery: true,
    stage: "Bootstrap exact Gradle",
    code: "HTTP_429",
    retryRun: record.run,
    detail: "private",
  };
  // The retry settles independently. LK may report extra reasoning tokens
  // in total_tokens (see verify01-lk-diagnostic-broker.node-test.mjs).
  const csv =
    usageHeader +
    "2,verify-06,0,1,,sse,200,DIAGNOSTIC_LK_INCOMPLETE_STREAM,25,,,\n" +
    "2,verify-06,0,2,1,sse,200,,10,21933,310,22268\n";
  const verdicts = {
    planDigest: hash,
    packageSetDigest: hash,
    attempts: [record],
    interrupted: [interruption],
  };
  return { csv, verdicts, record, interruption };
}

test("no-delivery interruptions stay separate from retries, usage and the independent verdict", () => {
  const { csv, verdicts, interruption } = archivedUsage();
  const report = draftUsage(verdicts, csv);
  assert.deepEqual(report.interrupted, [
    {
      key: "1/verify-06/0",
      stage: "Bootstrap exact Gradle",
      code: "HTTP_429",
      retryKey: "2/verify-06/0",
    },
  ]);
  assert.deepEqual(report.rounds[0], {
    drafts: 1,
    requests: 2,
    unknown: 1,
    knownTokens: 22268,
  });
  const [draft] = report.drafts;
  assert.equal(draft.outcome, "passed");
  assert.equal(draft.requests[0].error, "DIAGNOSTIC_LK_INCOMPLETE_STREAM");
  assert.equal(draft.requests[0].totalTokens, null);
  assert.equal(draft.requests[1].retryOf, 1);
  assert.equal(draft.requests[1].outputTokens, 310);
  assert.equal(draft.requests[1].additionalTokens, 25);
  interruption.stage = interruption.code = "private";
  assert.doesNotMatch(JSON.stringify(draftUsage(verdicts, csv)), /private/u);
  assert.throws(
    () => draftUsage(verdicts, csv + "1,verify-06,0,1,,sse,200,,10,1,2,3\n"),
    /no-delivery/u,
  );
  verdicts.attempts.push(interruption);
  assert.throws(() => draftUsage(verdicts, csv), /Duplicate/u);
});

test("external, reclassified and pending attempts keep distinct independent outcomes", () => {
  const { verdicts, record } = archivedUsage();
  record.usage = {
    physical: null,
    verifiedKnownTokens: 0,
    verifiedUsage: 0,
    unknownUsageIds: [],
  };
  record.acceptance.independentOutcome = record.outcome = "external";
  const draft = () => draftUsage(verdicts, usageHeader).drafts[0];
  assert.equal(draft().outcome, "external");
  assert.equal(draft().expectedRequests, null);
  record.acceptance.independentOutcome = "unresolved";
  record.providerProof = { detail: "private" };
  assert.equal(draft().outcome, "unresolved");
  assert.equal(draft().recordedOutcome, "external");
  assert.doesNotMatch(JSON.stringify(draft()), /private/u);
  record.acceptance = null;
  assert.equal(draft().recordedOutcome, "external");
  record.outcome = "pending";
  assert.equal(draft().outcome, null);
  assert.equal(draft().binding, "no-acceptance");
  record.outcome = "passed";
  assert.throws(draft, /outcome/u);
});

test("CSV metadata binds normalized bytes and row count, including the trailing newline", () => {
  const { csv, verdicts } = archivedUsage();
  verdicts.requests = {
    rows: 2,
    lfDigest: "sha256:" + createHash("sha256").update(csv).digest("hex"),
  };
  assert.deepEqual(
    draftUsage(verdicts, "\uFEFF" + csv.replaceAll("\n", "\r\n")),
    draftUsage(verdicts, csv),
  );
  assert.throws(
    () => draftUsage(verdicts, csv.replace(",25,", ",26,")),
    /digest/u,
  );
  assert.throws(() => draftUsage(verdicts, csv.trimEnd()), /digest/u);
  verdicts.requests.rows++;
  assert.throws(() => draftUsage(verdicts, csv), /count/u);
});

test("a malformed verdict file cannot echo private diagnostics", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-verdict-"));
  const file = path.join(dir, "verify01-verdicts.json");
  t.after(() => {
    fs.rmSync(file, { force: true });
    fs.rmdirSync(dir);
  });
  fs.writeFileSync(file, "private-trace");
  const script = fileURLToPath(
    new URL("../scripts/report-draft-usage.mjs", import.meta.url),
  );
  assert.throws(
    () => execFileSync(process.execPath, [script, dir], { stdio: "pipe" }),
    (err) => {
      assert.match(err.stderr.toString(), /Cannot read archived verdicts/u);
      assert.doesNotMatch(err.stderr.toString(), /private-trace/u);
      return true;
    },
  );
});

test("reject invalid modes, partial or inconsistent counters, orphan rows and misbound usage", () => {
  const { csv, verdicts, record } = archivedUsage();
  for (const broken of [
    csv.replace("sse", "private"),
    csv.replace("25,,,", "25,10,,"),
    csv.replace("21933,310", "21959,310"),
    csv + "3,verify-01,0,1,,json,200,,10,1,2,3\n",
  ])
    assert.throws(() => draftUsage(verdicts, broken));
  record.usage.unknownUsageIds = [2];
  assert.throws(() => draftUsage(verdicts, csv), /ledger/u);
  record.usage.unknownUsageIds = [1];
  record.usage.verifiedUsage = 2;
  assert.throws(() => draftUsage(verdicts, csv), /ledger/u);
});

function batch(versions = ["v1", "v1"], size = 1500, page = null) {
  const tracker = createReadTelemetryProjection();
  const messages = [{ role: "user", content: "KEEP user constraints" }];
  const args = {
    path: "src/sample.js",
    offset: 1,
    limit: 40,
    encoding: "utf8",
  };
  for (const [i, fileVersion] of versions.entries()) {
    const call = {
      id: "c" + i,
      type: "function",
      function: { name: "read_file", arguments: JSON.stringify(args) },
    };
    const result = {
      path: args.path,
      range: { startLine: 1, endLine: 40 },
      fileVersion,
      content: "export const KEEP = 1;\n" + "x".repeat(size),
      nextRead: { path: args.path, offset: 41, fileVersion },
      ...page,
      toolTelemetryRecord: {
        kind: "tool-execution",
        source: "runtime",
        status: "completed",
        toolName: "read_file",
        meta: { args },
        metadata: { args },
      },
    };
    const content = JSON.stringify(result);
    tracker.record(call, content);
    messages.push(
      { role: "assistant", content: "", tool_calls: [call] },
      { role: "tool", tool_call_id: call.id, content },
    );
  }
  const proof = new Map();
  const projected = projectProviderToolResults(messages, tracker, proof);
  return { proof, projected };
}

test("requires exact selected host records; retains the latest page, notices and cursors", () => {
  const { proof, projected } = batch(["v1", "v1", "v1"]);
  const before = structuredClone(projected);
  const folded = foldSelectedReadPages(projected, proof);
  assert.deepEqual(projected, before);
  for (const i of [2, 4]) {
    const p = JSON.parse(folded[i].content);
    assert.equal(p.samePageToolCallId, "c2");
    assert.equal(p.nextRead.offset, 41);
    assert.equal(p.content, undefined);
  }
  assert.equal(folded[6], projected[6]);
  const one = projected.slice(-2);
  assert.equal(foldSelectedReadPages(one, proof), one);
  for (const boundary of [
    { role: "user", content: "new" },
    { role: "tool", tool_call_id: "bad", is_error: true, content: "error" },
  ]) {
    const two = [...projected.slice(0, 3), boundary, ...one];
    assert.equal(foldSelectedReadPages(two, proof), two);
  }
  for (const versions of [
    ["v1", "v2"],
    ["v1", "v2", "v1"],
  ]) {
    const input = batch(versions);
    assert.equal(
      foldSelectedReadPages(input.projected, input.proof),
      input.projected,
    );
  }
  const changed = structuredClone(projected.slice(0, 5));
  changed[2].content += " ";
  assert.equal(foldSelectedReadPages(changed, proof), changed);
  assert.equal(foldSelectedReadPages(projected, new Map()), projected);
});

test("a folded page retains its bound cursor and the same executable first draft in a large module", () => {
  const lines = Array.from(
    { length: 50000 },
    (_, n) => "// source line " + (n + 1),
  );
  lines[0] = "export const readValue = () => 42;";
  lines[40] = "export const SECOND_PAGE = true;";
  const source = lines.join("\n");
  const metadata = {
    filePath: "src/sample.js",
    fileVersion: "large-v1",
    maxChars: 12000,
  };
  const page = buildReadFilePage(
    source,
    { path: metadata.filePath, offset: 1, limit: 40, encoding: "utf8" },
    metadata,
  );
  const { proof, projected } = batch(["large-v1", "large-v1"], 0, page);
  const folded = foldSelectedReadPages(projected, proof);
  const first = JSON.parse(folded[2].content);
  assert.equal(first.contentOmitted, true);
  assert.equal(first.nextRead.fileVersion, metadata.fileVersion);
  const next = buildReadFilePage(source, first.nextRead, metadata);
  assert.match(next.content, /^export const SECOND_PAGE/u);
  const root = fs.realpathSync(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(root, "cc-fold-draft-"));
  try {
    fs.writeFileSync(path.join(dir, "sample.mjs"), source);
    for (const messages of [projected, folded]) {
      const latest = JSON.parse(messages.at(-1).content);
      const name = /^export const (\w+) =/u.exec(latest.content)?.[1];
      assert.equal(name, "readValue");
      const draft = `import {${name},SECOND_PAGE} from './sample.mjs'; if(!SECOND_PAGE || ${name}()!==42) process.exit(1)`;
      execFileSync(process.execPath, ["--input-type=module", "-e", draft], {
        cwd: dir,
        timeout: 10000,
      });
    }
  } finally {
    if (
      path.dirname(dir) === root &&
      path.basename(dir).startsWith("cc-fold-draft-")
    )
      fs.rmSync(dir, { recursive: true, force: true });
  }
});
test("canonical paired benchmark measures selected request payloads with stable source bindings", async (t) => {
  const percentile = (values, q) =>
    [...values].sort((a, b) => a - b)[Math.ceil(values.length * q) - 1];
  for (const [window, baseUrl] of [
    [4096, undefined],
    [1000000, undefined],
    [32768, "https://fixture.invalid/v1"],
  ]) {
    const baseline = [],
      experiment = [];
    for (let i = 0; i < 20; i++) {
      const { proof, projected } = batch(["a", "a"], 1000 + i * 100);
      const fail = { role: "assistant", content: "KEEP last failure" };
      const input = [...projected, fail];
      const options = {
        contextMemoryEnv: {
          CHAINLESSCHAIN_CONTEXT_MEMORY_CLI_STAGE: "canonical_default",
        },
        contextMemoryRecall: false,
        sessionId: "cc-read-fold",
        provider: "anthropic",
        model: "claude-sonnet-5-5",
        contextMemoryModelWindowTokens: window,
        maxOutputTokens: 512,
        baseUrl,
      };
      const a = await prepareCanonicalProviderContext(input, options);
      const b = await prepareCanonicalProviderContext(input, {
        ...options,
        contextMemoryReadProof: proof,
      });
      // The overall plan includes creation time; compare the ordered sources.
      assert.deepEqual(
        a.plan.selected.map((s) => s.digest),
        b.plan.selected.map((s) => s.digest),
      );
      assert.equal(a.messages.length, b.messages.length);
      for (const key of [
        "KEEP user constraints",
        "KEEP last failure",
        "export const KEEP",
        "nextRead",
      ]) {
        assert.ok(JSON.stringify(b.messages).includes(key), key);
      }
      assert.ok(
        getCanonicalProviderSourceMapping(b.plan, {
          messages: b.messages,
          tools: [],
        }),
      );
      for (const [request, estimates] of [
        [a, baseline],
        [b, experiment],
      ]) {
        estimates.push(
          estimateLogicalInputTokens(request.messages, [], {
            sessionId: options.sessionId,
            sink: "provider.anthropic",
          }),
        );
      }
    }
    const stats = (values) => ({
      n: values.length,
      median: percentile(values, 0.5),
      p95: percentile(values, 0.95),
    });
    t.diagnostic(
      JSON.stringify({
        window,
        baseline: stats(baseline),
        experiment: stats(experiment),
      }),
    );
    assert.ok(stats(experiment).median <= stats(baseline).median * 0.9);
  }
});
