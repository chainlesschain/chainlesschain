const assert = require("node:assert/strict");
const test = require("node:test");
const { errorDiagnostic } = require("../src/chat/agent-diagnostics");
const { mapAgentEvent, createTurnState } = require("../src/chat/chat-events");

test("an interrupted approval ends the turn without reporting success", () => {
  const terminal = mapAgentEvent(
    {
      type: "result",
      subtype: "interrupted",
      interrupted: true,
      is_error: false,
      turn: 1,
    },
    createTurnState(),
  );
  assert.equal(terminal.kind, "turn_end");
  assert.equal(terminal.isError, false);
  assert.equal(terminal.terminalNotice, true);
  assert.match(terminal.text, /interrupted/u);
});

test("partial directory search retains usable counts without printing paths", () => {
  const result = {
    code: "ERR_SEARCH_INCOMPLETE",
    truncated: true,
    error: "Partial results",
    hint: "Narrow the search.",
    matches: ["private/path.js", "other.js"],
    undecodableFiles: 2,
    hasMore: true,
    nextOffset: 11,
  };
  const map = (patch) =>
    mapAgentEvent(
      {
        type: "tool_result",
        tool: "search_files",
        result: { ...result, ...patch },
      },
      createTurnState(),
    );
  const notice = map({});
  assert.equal(notice.isError, true);
  assert.equal(
    notice.error,
    "Partial results Matches on this page: 2. Undecodable files: 2. Next offset: 11.",
  );
  assert.equal(notice.hint, result.hint);
  assert.doesNotMatch(JSON.stringify(notice), /private|other\.js/);
  const last = map({
    matches: [],
    hasMore: false,
    nextOffset: 11,
    undecodableFiles: -1,
  });
  assert.equal(last.error, "Partial results Matches on this page: 0.");
  assert.equal(
    map({ undecodableFiles: "secret", nextOffset: 1.2 }).error,
    "Partial results Matches on this page: 2.",
  );
  assert.equal(map({ code: undefined }).isError, false);
});

test("the chat panel shows public preflight reasons for the matching failure type", () => {
  const cases = [
    [
      "CANDIDATE_ASSERTION_FAILED",
      "unexpected-resolution",
      "The promise resolved when rejection was expected.",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "unexpected-rejection",
      "The promise rejected when resolution was expected.",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "spy-required",
      "The spy assertion received an ordinary function.",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "spy-target-missing",
      "The object has no property matching the spy target.",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "read-only-property",
      "The fixture assigned to a getter-only property.",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "context-item-digest-mismatch",
      "The context item's digest does not match its canonical content.",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "import-not-callable",
      "The test called an import that is not callable. Check the target module's exports.",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "context-source-digest-invalid",
      "The source reference needs a well-formed sha256: digest.",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "method-not-callable",
      "Check that the fixture implements the methods called by the source.",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "candidate-method-not-callable",
      "Check the receiver's actual API or fixture object at the indicated test call.",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "authenticated-dispatch-required",
      "The dispatch requires an authenticated composition.",
    ],
    ["CANDIDATE_ASSERTION_FAILED", "spy-required", ""],
    ["CANDIDATE_ASSERTION_FAILED", "context-item-digest-mismatch", ""],
    [
      "CANDIDATE_ASSERTION_FAILED",
      "length-property-missing",
      "The value has no length property. Check the return shape and intended collection or count.",
    ],
    ["CANDIDATE_EXECUTION_FAILED", "length-property-missing", ""],
    [
      "CANDIDATE_ASSERTION_FAILED",
      "expected-error-not-thrown",
      "The function returned without throwing. Check that the fixture reaches the intended rejection path.",
    ],
    ["CANDIDATE_EXECUTION_FAILED", "expected-error-not-thrown", ""],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "property-receiver-missing",
      "The test read a property of a null or undefined value. Check the lookup or fixture.",
    ],
    ["CANDIDATE_ASSERTION_FAILED", "property-receiver-missing", ""],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "lk-account-response-argument",
      "Pass the LK response object as the second argument to normalizeLkAccountPart(kind, data).",
    ],
    [
      "CANDIDATE_EXECUTION_FAILED",
      "lk-pricing-response-shape",
      "The LK pricing response needs a channel_groups array.",
    ],
    ["TEST_LOAD_FAILED", "unexpected-resolution", ""],
    [
      "CANDIDATE_BEHAVIOR_NOT_DETECTED",
      "private runner text",
      "Verify that the positive fixture reaches the intended behavior, then check the corresponding negative control for a distinct observable result.",
    ],
    ["CANDIDATE_EXECUTION_FAILED", "private runner text", ""],
  ];
  for (const [code, reason, explanation] of cases) {
    const result = mapAgentEvent(
      {
        type: "native_delivery_recovery",
        kind: "candidate-correction-failed",
        issues: [
          {
            code,
            reason,
            path: "tests/admission.js",
            line: 45,
            stdout: "private output",
          },
        ],
      },
      createTurnState(),
    );
    const message = result.text.split("tests/admission.js:45. ")[1];
    assert.equal(
      message,
      (explanation && explanation + " ") + "Independent acceptance is pending.",
    );
  }
});

test("the chat panel shows an early static diagnostic without fixture text", () => {
  const result = mapAgentEvent(
    {
      type: "native_delivery_recovery",
      kind: "candidate-static-preflight-checkpoint",
      issues: [
        {
          code: "unbound-identifier",
          name: "dirname",
          path: "tests/shadow.test.js",
          line: 53,
          stdout: "private output",
        },
      ],
    },
    createTurnState(),
  );
  assert.equal(
    result.text,
    "Candidate preflight: Missing declaration or import at tests/shadow.test.js:53. Independent acceptance is pending.",
  );
});

test("the candidate notice shows only validated import facts", () => {
  for (const kind of [
    "candidate-static-preflight-checkpoint",
    "candidate-static-preflight-continuation",
  ]) {
    const issue = {
      code: "missing-named-export",
      path: "tests/a.test.js",
      line: 2,
      name: "createSession",
      dependency: "src/store.mjs",
      stdout: "private",
    };
    const map = () =>
      mapAgentEvent(
        { type: "native_delivery_recovery", kind, issues: [issue] },
        createTurnState(),
      );
    assert.equal(
      map().text,
      "Candidate preflight: Missing named export at tests/a.test.js:2. Check the import of createSession from src/store.mjs. Independent acceptance is pending.",
    );
    issue.dependency = "../outside.js";
    assert.doesNotMatch(map().text, /outside|private/);
    issue.dependency = "src/store.mjs";
    issue.name = "private\ntext";
    assert.doesNotMatch(map().text, /private/);
  }
});

test("provider stream interruption explicitly preserves unknown usage and no replay", () => {
  const code = "CC_CHAT_COMPLETIONS_STREAM_FAILED";
  for (const [category, explanation] of [
    ["upstream_failure", /upstream failure/],
    ["quota_exhausted", /quota is exhausted/],
    ["rate_limited", /rate limit/],
    ["private provider field", /stopped the response stream/],
  ]) {
    const result = errorDiagnostic({
      type: "result",
      is_error: true,
      code,
      error: "private provider response",
      error_details: {
        kind: "provider_stream",
        code,
        category,
        usageSettlement: "unconfirmed",
        noReplay: true,
      },
    });
    assert.equal(result.code, code);
    assert.match(result.text, explanation);
    assert.match(result.text, /Usage could not be confirmed/);
    assert.match(result.text, /request was not retried/);
    assert.doesNotMatch(result.text, /private provider/);
  }
  const httpFailure = errorDiagnostic({
    type: "result",
    is_error: true,
    error: "HTTP 403",
    failure: { stage: "provider_request", request_state: "response_received" },
  });
  assert.match(httpFailure.text, /HTTP 403/);
  assert.doesNotMatch(httpFailure.text, /request was not retried/);
});

test("compaction diagnostics explain provider failures using fixed categories", () => {
  for (const [category, guidance] of [
    ["authentication", /API credentials/],
    ["access_denied", /model permissions/],
    ["rate_limit", /wait before resuming/],
    ["server_error", /service availability/],
    ["http_error", /model endpoint/],
    ["network", /network and proxy/],
    ["invalid_response", /API compatibility/],
  ]) {
    const diagnostic = errorDiagnostic({
      type: "result",
      is_error: true,
      code: "CC_COMPACTION_USAGE_UNKNOWN",
      usage_unknown_reason: "provider_transport_outcome_unknown",
      provider_error: { category, message: "secret response body" },
      error: "secret API key",
    });
    assert.match(diagnostic.text, guidance);
    assert.match(diagnostic.text, /without retrying/);
    assert.ok(!JSON.stringify(diagnostic).includes("secret"));
  }
});

test("unknown compaction fields cannot become diagnostic prose", () => {
  const diagnostic = errorDiagnostic({
    type: "result",
    subtype: "error_compaction_usage_unknown",
    is_error: true,
    usage_unknown_reason: "secret reason",
    provider_error: {
      category: "secret category",
      httpStatus: "secret status",
    },
    error: "secret error",
  });
  assert.match(diagnostic.text, /could not be confirmed/);
  assert.ok(!diagnostic.text.includes("secret"));
});

test("shared saved diagnostics keep eight unique locations and distinct symbols", () => {
  const fixtures = require("../../../tests/fixtures/cli-ide/saved-diagnostics.json");
  for (const { event, locations, expectedText } of fixtures) {
    const text = mapAgentEvent(event, createTurnState())?.text ?? "";
    assert.deepEqual(
      [...text.matchAll(/tests\/x\.test\.js:([\d:]+)\./gu)].map((m) => m[1]),
      locations,
    );
    if (expectedText) assert.equal(text, expectedText);
    assert.doesNotMatch(text, /fake|second|hidden/);
  }
});
