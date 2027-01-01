package com.chainlesschain.ide;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.chainlesschain.agent.protocol.generated.AgentStreamEventType;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Real JUnit 5 coverage for the pure {@link ChatEvents} layer. */
class ChatEventsTest {
    @Test
    void taskHistoryAndReceiptOutcomes() {
        assertEquals(SlashCommands.Route.LOCAL, SlashCommands.find("/agent-center").route);
        assertEquals(SlashCommands.Route.LOCAL, SlashCommands.find("/task-history").route);
        var state = new ChatEvents.TurnState();
        var init = ChatEvents.mapAgentEvent(Map.of("type","system","subtype","init","runtime_capabilities", Map.of("schema","chainlesschain.runtime-capabilities/v1","schema_version",1,"disabled_features",java.util.List.of("mcp:disabled-by-configuration","private path"))), state);
        assertEquals("Disabled: mcp:disabled-by-configuration", init.get("runtimeStatus"));
        var uncertain = ChatEvents.mapAgentEvent(Map.of("type","tool_result","tool","write_file","event_id","evt-77","seq",77,"is_error",false,"result",Map.of("status","unknown")), state);
        assertEquals(true, uncertain.get("outcomeUnknown"));
        assertEquals("evt-77", uncertain.get("eventId"));
        assertEquals(77L, uncertain.get("sequence"));
        var duplicate = ChatEvents.mapAgentEvent(Map.of("type","result","subtype","input_already_accepted","is_error",false), state);
        assertEquals(false, duplicate.get("isError"));
        assertTrue(duplicate.get("text").toString().contains("Nothing ran again"));
        var unknown = ChatEvents.mapAgentEvent(Map.of("type","result","subtype","error_input_receipt","acceptance","unknown","is_error",true), state);
        assertTrue(unknown.get("text").toString().contains("before retrying"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void sharedSavedDiagnosticsKeepDistinctLocationsAndSymbols() throws Exception {
        var fixture = java.nio.file.Path.of("../../tests/fixtures/cli-ide/saved-diagnostics.json");
        var samples = (List<?>) MiniJson.parse(java.nio.file.Files.readString(fixture));
        var pattern = java.util.regex.Pattern.compile("tests/x\\.test\\.js:([0-9:]+)\\.");
        for (Object sample : samples) {
            var row = (Map<?, ?>) sample;
            var event = (Map<String, Object>) row.get("event");
            var notice = ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState());
            String text = notice == null ? "" : notice.get("text").toString();
            if (row.containsKey("expectedText")) assertEquals(row.get("expectedText"), text);
            assertEquals(row.get("locations"), pattern.matcher(text).results().map(m -> m.group(1)).toList());
            assertFalse(text.contains("fake") || text.contains("second") || text.contains("hidden"));
        }
    }

    @Test
    void showsOnlyBoundedSavedTestFailureDetails() {
        var run = new LinkedHashMap<String, Object>(Map.of("status", "failed", "executed", 9,
                "failed", 1, "firstError", "private"));
        var event = Map.<String, Object>of("type", "saved_test_check", "testExecution", "failed", "execution", run);
        String summary = "Saved tests: failed. 9 executed, 1 failed.";
        assertEquals(summary, ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState()).get("text"));
        run.put("assertion", Map.of("expected", "false", "actual", "true"));
        assertEquals(summary + " Expected false, actual true.",
                ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState()).get("text"));
        for (Object actual : List.of("1234567890", "private", "true\n", List.of("false"))) {
            run.put("assertion", Map.of("expected", "false", "actual", actual));
            assertEquals(summary, ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState()).get("text"));
        }
        for (Object failed : List.of(0, 10, 0.5, "1")) {
            run.put("failed", failed);
            assertEquals("Saved tests: failed.", ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState()).get("text"));
        }
    }

    @Test
    void keepsCommandAndFileCoverageDistinct() {
        var result = ChatEvents.mapAgentEvent(Map.of("type", "saved_test_check", "testExecution", "unverified",
                "execution", Map.of("status", "passed", "executed", 7, "testScope", Map.of("reason", "aggregate-only"),
                        "command", "private")), new ChatEvents.TurnState());
        assertEquals("Test command passed (7 tests). Target files unverified. The report contains totals only.",
                result.get("text"));
    }

    @Test
    void restoreAndRejectOutOfOrderProgress() {
        var state = new ChatEvents.TurnState();
        var restored = ChatEvents.mapAgentEvent(Map.of("type","system","subtype","init","session_id","sid",
                "saved_mcp_tasks", List.of("private", "12345678-1234-1234-1234-123456789012 cancellation_requested")), state);
        assertTrue(restored.get("savedTasks").toString().contains("cancellation_requested"));
        assertFalse(restored.get("savedTasks").toString().contains("private"));
        var event = new LinkedHashMap<String, Object>(Map.of("type","mcp_tool_progress","version",1,
                "call",1,"percent",25,"done",false,"sequence",2,"session_id","sid"));
        assertNotNull(ChatEvents.mapAgentEvent(event, state));
        assertNull(ChatEvents.mapAgentEvent(event, state));
        event.put("sequence",3);
        event.put("done",true);
        assertNotNull(ChatEvents.mapAgentEvent(event, state));
        event.put("sequence",4);
        event.put("done",false);
        event.put("percent",99);
        assertNull(ChatEvents.mapAgentEvent(event, state));
        var thinking = ChatEvents.mapAgentEvent(Map.of("type","thinking_selection","version",1,
                "mode","adaptive","effort","high"), state);
        assertEquals("Thinking request · adaptive · effort high", thinking.get("text"));
    }

    @Test
    void projectsOnlyNumericProgress() {
        var event = Map.<String, Object>of("type", "mcp_tool_progress", "version", 1,
                "call", 3, "percent", 25, "done", false, "message", "private");
        assertEquals(Map.of("kind", "mcp_progress", "call", 3L, "percent", 25L, "done", false),
                ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState()));
        var invalid = new LinkedHashMap<>(event);
        invalid.put("percent", 101);
        assertNull(ChatEvents.mapAgentEvent(invalid, new ChatEvents.TurnState()));
    }

    @Test
    void retainsValidIssuesAndPausedRange() {
        var issue = Map.of("path", "tests/x.test.js", "code", "unbound-identifier", "line", 2);
        var event = ChatEvents.mapAgentEvent(Map.of("type", "native_delivery_recovery",
                "kind", "candidate-static-preflight-checkpoint", "issues", List.of(Map.of(), issue, issue,
                Map.of("path", "tests/x.test.js", "code", "unbound-identifier", "line", 4))), new ChatEvents.TurnState());
        String text = (String) event.get("text");
        assertEquals(2, text.lines().count());
        assertTrue(text.contains(":4"));
        var read = ChatEvents.mapAgentEvent(Map.of("type", "tool_result", "tool", "read_file",
                "result", Map.of("readProgress", Map.of("nextReadPaused", true), "hint", "private",
                "recoveryBlockedRange", Map.of("startLine", 43, "endLine", 65))), new ChatEvents.TurnState());
        assertEquals("Lines 43-65 not returned. Continuation paused. Search for a specific symbol.", read.get("note"));
    }

    @Test
    void interruptedApprovalEndsTheTurnWithoutReportingSuccess() {
        var terminal = ChatEvents.mapAgentEvent(Map.of(
                "type", "result", "subtype", "interrupted", "interrupted", true,
                "is_error", false, "turn", 1), new ChatEvents.TurnState());
        assertEquals("turn_end", terminal.get("kind"));
        assertEquals(false, terminal.get("isError"));
        assertEquals(true, terminal.get("interrupted"));
        assertTrue(terminal.get("text").toString().contains("interrupted"));
    }

    @Test
    void partialDirectorySearchShowsCountsWithoutDisclosingPaths() {
        Map<String, Object> result = new LinkedHashMap<>(Map.of(
                "code", "ERR_SEARCH_INCOMPLETE", "truncated", true, "error", "Partial results",
                "hint", "Narrow the search.", "matches", List.of("private/path.js", "other.js"),
                "undecodableFiles", 2, "hasMore", true, "nextOffset", 11));
        Map<String, Object> event = Map.of("type", "tool_result", "tool", "search_files", "result", result);
        var notice = ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState());
        assertEquals(true, notice.get("isError"));
        assertEquals("Partial results Matches on this page: 2. Undecodable files: 2. Next offset: 11.", notice.get("error"));
        assertEquals(result.get("hint"), notice.get("hint"));
        assertFalse(notice.toString().contains("private"));
        result.put("undecodableFiles", "secret");
        result.put("nextOffset", 1.2);
        assertEquals("Partial results Matches on this page: 2.",
                ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState()).get("error"));
        result.put("matches", List.of());
        result.put("hasMore", false);
        result.put("nextOffset", 11);
        result.put("undecodableFiles", -1);
        assertEquals("Partial results Matches on this page: 0.",
                ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState()).get("error"));
        result.remove("code");
        assertEquals(false, ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState()).get("isError"));
    }

    @Test
    void preflightExplainsOnlyPublicReasonsForTheMatchingFailureType() {
        String[][] cases = {
                {"CANDIDATE_ASSERTION_FAILED", "unexpected-resolution", "The promise resolved when rejection was expected."},
                {"CANDIDATE_EXECUTION_FAILED", "unexpected-rejection", "The promise rejected when resolution was expected."},
                {"CANDIDATE_EXECUTION_FAILED", "spy-required", "The spy assertion received an ordinary function."},
                {"CANDIDATE_EXECUTION_FAILED", "spy-target-missing", "The object has no property matching the spy target."},
                {"CANDIDATE_EXECUTION_FAILED", "read-only-property", "The fixture assigned to a getter-only property."},
                {"CANDIDATE_EXECUTION_FAILED", "context-item-digest-mismatch", "The context item's digest does not match its canonical content."},
                {"CANDIDATE_EXECUTION_FAILED", "import-not-callable", "The test called an import that is not callable. Check the target module's exports."},
                {"CANDIDATE_EXECUTION_FAILED", "context-source-digest-invalid", "The source reference needs a well-formed sha256: digest."},
                {"CANDIDATE_EXECUTION_FAILED", "method-not-callable", "Check that the fixture implements the methods called by the source."},
                {"CANDIDATE_EXECUTION_FAILED", "candidate-method-not-callable", "Check the receiver's actual API or fixture object at the indicated test call."},
                {"CANDIDATE_EXECUTION_FAILED", "authenticated-dispatch-required", "The dispatch requires an authenticated composition."},
                {"CANDIDATE_ASSERTION_FAILED", "spy-required", ""},
                {"CANDIDATE_ASSERTION_FAILED", "context-item-digest-mismatch", ""},
                {"CANDIDATE_ASSERTION_FAILED", "length-property-missing", "The value has no length property. Check the return shape and intended collection or count."},
                {"CANDIDATE_EXECUTION_FAILED", "length-property-missing", ""},
                {"CANDIDATE_ASSERTION_FAILED", "expected-error-not-thrown", "The function returned without throwing. Check that the fixture reaches the intended rejection path."},
                {"CANDIDATE_EXECUTION_FAILED", "expected-error-not-thrown", ""},
                {"CANDIDATE_EXECUTION_FAILED", "journal-session-start-count", "The session journal requires exactly one session_start event. Check how the fixture initializes the session before updating it."},
                {"CANDIDATE_EXECUTION_FAILED", "numeric-assertion-missing", "The numeric assertion received null or undefined. Check the returned fields and whether the fixture supports this operation."},
                {"CANDIDATE_EXECUTION_FAILED", "property-receiver-missing", "The test read a property of a null or undefined value. Check the lookup or fixture."},
                {"CANDIDATE_ASSERTION_FAILED", "property-receiver-missing", ""},
                {"CANDIDATE_EXECUTION_FAILED", "lk-account-response-argument", "Pass the LK response object as the second argument to normalizeLkAccountPart(kind, data)."},
                {"CANDIDATE_EXECUTION_FAILED", "lk-pricing-response-shape", "The LK pricing response needs a channel_groups array."},
                {"TEST_LOAD_FAILED", "unexpected-resolution", ""},
                {"CANDIDATE_BEHAVIOR_NOT_DETECTED", "private runner text", "Verify that the positive fixture reaches the intended behavior, then check the corresponding negative control for a distinct observable result."},
                {"CANDIDATE_EXECUTION_FAILED", "private runner text", ""}
        };
        for (String[] sample : cases) {
            var issue = Map.of("code", sample[0], "reason", sample[1], "path", "tests/admission.js", "line", 45,
                    "stdout", "private output");
            var notice = ChatEvents.mapAgentEvent(Map.of("type", "native_delivery_recovery", "kind",
                    "candidate-correction-failed", "issues", List.of(issue)), new ChatEvents.TurnState());
            String label = switch (sample[0]) {
                case "CANDIDATE_EXECUTION_FAILED" -> "Test execution failed";
                case "CANDIDATE_ASSERTION_FAILED" -> "Assertion failed";
                case "CANDIDATE_BEHAVIOR_NOT_DETECTED" -> "Tests missed a behavior change";
                default -> "Test load failed";
            };
            assertEquals("Candidate preflight: " + label + " at tests/admission.js:45. "
                    + (sample[2].isEmpty() ? "" : sample[2] + " ") + "Independent acceptance is pending.", notice.get("text"));
        }
    }

    @Test
    void preflightReportsActualAndExpectedInDisplayOrder() {
        for (String[] pair : new String[][] {
                {"expected 109 to be 141", "Expected 141, got 109. "},
                {"array index 0, expected 100000 to equal 99998", "Array index 0. Expected 99998, got 100000. "},
                {"expected 109 to be 141 private", ""},
                {"expected 1234567890 to be 1", ""}
        }) {
            var issue = Map.of("path", "tests/order.js", "line", 100, "code", "CANDIDATE_ASSERTION_FAILED",
                    "difference", pair[0]);
            var notice = ChatEvents.mapAgentEvent(Map.of("type", "native_delivery_recovery", "kind",
                    "candidate-execution-preflight-continuation", "issues", List.of(issue)), new ChatEvents.TurnState());
            assertEquals("Candidate preflight: Assertion failed at tests/order.js:100. " + pair[1]
                    + "Independent acceptance is pending.", notice.get("text"));
        }
    }

    @Test
    void preflightReportsTheCandidateLocationWithoutForwardingRunnerOutput() {
        var issue = Map.of("path", "tests/example.js", "line", 44, "code", "CANDIDATE_ASSERTION_FAILED", "stdout", "private",
                "lengths", Map.of("expected", 2, "actual", 1));
        assertEquals(Map.of("kind", "info", "text",
                "Candidate preflight: Assertion failed at tests/example.js:44. Expected length 2, got 1. Independent acceptance is pending."),
                ChatEvents.mapAgentEvent(Map.of("type", "native_delivery_recovery", "kind", "candidate-correction-failed",
                        "issues", List.of(issue)), new ChatEvents.TurnState()));
        assertNull(ChatEvents.mapAgentEvent(Map.of("type", "native_delivery_recovery", "kind", "candidate-correction-failed",
                "issues", List.of(Map.of("path", "../outside", "code", "TEST_LOAD_FAILED"))), new ChatEvents.TurnState()));
    }

    @Test
    void earlyStaticPreflightReportsTheCandidateLocationWithoutFixtureText() {
        var issue = Map.of("code", "unbound-identifier", "name", "dirname", "path", "tests/shadow.test.js", "line", 53,
                "stdout", "private output");
        var notice = ChatEvents.mapAgentEvent(Map.of("type", "native_delivery_recovery", "kind",
                "candidate-static-preflight-checkpoint", "issues", List.of(issue)), new ChatEvents.TurnState());
        assertEquals("Candidate preflight: Missing declaration or import at tests/shadow.test.js:53. Independent acceptance is pending.",
                notice.get("text"));
    }

    @Test
    void preflightShowsOnlyValidatedImportFacts() {
        for (String kind : List.of("candidate-static-preflight-checkpoint", "candidate-static-preflight-continuation")) {
            for (String dependency : List.of("src/store.mjs", "../outside.js")) {
                var issue = Map.of("code", "missing-named-export", "name", "createSession", "path", "tests/a.test.js",
                        "line", 2, "dependency", dependency, "stdout", "private");
                var notice = ChatEvents.mapAgentEvent(Map.of("type", "native_delivery_recovery", "kind",
                        kind, "issues", List.of(issue)), new ChatEvents.TurnState());
                assertEquals("Candidate preflight: Missing named export at tests/a.test.js:2. "
                        + (dependency.startsWith(".") ? "" : "Check the import of createSession from src/store.mjs. ")
                        + "Independent acceptance is pending.", notice.get("text"));
            }
        }
    }

    @Test
    void failedBackgroundTestsAndToolDenialsCarryTheirDiagnostics() {
        var failed = ChatEvents.mapAgentEvent(Map.of("type", "tool_result", "tool", "check_shell", "is_error", false,
                "result", Map.of("status", "failed", "exitCode", 3, "stdout", "x".repeat(800) + " failed assertion", "stderr", "test error")), new ChatEvents.TurnState());
        assertEquals(true, failed.get("isError"));
        assertEquals("Background command exited with code 3", failed.get("error"));
        assertTrue(((String) failed.get("commandOutput")).endsWith("failed assertion\ntest error"));
        assertTrue(((String) failed.get("commandOutput")).length() <= 1201);
        var denied = ChatEvents.mapAgentEvent(Map.of("type", "tool_result", "tool", "run_shell", "is_error", true,
                "result", Map.of("error", Map.of("message", "approval required"), "code", "DENIED", "hint", "Request approval")), new ChatEvents.TurnState());
        assertEquals("approval required", denied.get("error"));
        assertEquals("DENIED", denied.get("errorCode"));
        assertEquals("Request approval", denied.get("hint"));
    }


    @Test
    void backgroundResumeFailureUsesOnlyBoundedCliReasonCodes() {
        String json = MiniJson.stringify(Map.of("error", Map.of(
                "code", "BACKGROUND_LAUNCH_PROFILE_INCOMPATIBLE",
                "reasons", List.of("permission-mode-changed", "invalid-profile-override: private configuration"))));
        assertEquals("Saved launch profile is incompatible (permission-mode-changed). Review the saved profile with cc daemon view before continuing.",
                AgentChatSession.backgroundResumeFailure(json));
        assertEquals("", AgentChatSession.backgroundResumeFailure("{\"error\":{\"code\":\"OTHER\"}}"));
    }

    @Test
    void budgetStopListsOnlyWorkspaceDeliverablesAndKeepsErrorState() {
        Map<String, Object> result = ChatEvents.mapAgentEvent(Map.of(
                "type", "result", "is_error", true, "subtype", "error_max_turns",
                "budget_recovery", Map.of("reason", "turn_budget_exhausted", "can_resume", true,
                        "saved_files", List.of(Map.of("path", "tests/saved.java"), Map.of("path", "../outside")))),
                new ChatEvents.TurnState());
        assertEquals("turn_end", result.get("kind"));
        assertEquals(true, result.get("isError"));
        assertEquals(List.of("tests/saved.java"), result.get("savedDeliverables"));
        assertEquals(true, result.get("canPrepareContinuation"));
    }

    @Test
    void providerStreamFailureKeepsUsageUnconfirmedWithoutRepeatingTheRequest() {
        String code = "CC_CHAT_COMPLETIONS_STREAM_FAILED";
        ChatEvents.TurnState state = new ChatEvents.TurnState();
        Map<String, Object> delta = ChatEvents.mapAgentEvent(Map.of(
                "type", "stream_event", "event", Map.of("delta", Map.of("type", "text_delta", "text", "partial"))), state);
        assertEquals("partial", delta.get("text"));
        assertTrue(state.sawDelta);
        Map<String, Object> result = ChatEvents.mapAgentEvent(Map.of(
                "type", "result", "is_error", true, "code", code, "error", "private provider response",
                "error_details", Map.of("kind", "provider_stream", "code", code,
                        "category", "upstream_failure", "usageSettlement", "unconfirmed", "noReplay", true)), state);
        String diagnostic = String.valueOf(result.get("terminalDiagnostic"));
        assertTrue(diagnostic.contains("upstream failure"));
        assertTrue(diagnostic.contains("Usage could not be confirmed"));
        assertTrue(diagnostic.contains("request was not retried"));
        assertFalse(diagnostic.contains("private provider"));
        assertNull(result.get("text"));
        assertNull(result.get("usage"));
    }

    @Test
    void persistenceFailureUsesTheReportedPhaseAndFixedRetryGuidance() {
        Map<String, Object> result = ChatEvents.mapAgentEvent(Map.of(
                "type", "result", "is_error", true, "subtype", "error_persistence",
                "code", "CC_SESSION_PERSISTENCE_FAILED", "error", "private path",
                "persistence", Map.of("phase", "after-model")), new ChatEvents.TurnState());
        assertEquals("Session persistence failed [CC_SESSION_PERSISTENCE_FAILED] (phase: after-model). Inspect the saved session before continuing.", result.get("text"));
    }

    @Test
    void goalChecksAndExhaustionDoNotClaimCompletion() {
        ChatEvents.TurnState state = new ChatEvents.TurnState();
        Map<String, Object> pending = ChatEvents.mapAgentEvent(Map.of("type", "goal_evaluated", "met", false, "reason", "tests failing"), state);
        assertEquals("checking", pending.get("goalStatus"));
        assertEquals(false, pending.get("verificationPassed"));
        Map<String, Object> stopped = ChatEvents.mapAgentEvent(Map.of("type", "goal_exhausted"), state);
        assertEquals("incomplete", stopped.get("goalStatus"));
        assertEquals(false, stopped.get("verificationPassed"));
        assertEquals("completed", ChatEvents.mapAgentEvent(Map.of("type", "goal_completed"), state).get("goalStatus"));
    }

    @Test
    void liveUsageShowsActualTierAndUnconfirmedPrice() {
        ChatEvents.TokenTally tally = new ChatEvents.TokenTally();
        tally.add(null);
        tally.add(Map.of("input_tokens", 100L, "output_tokens", 10L, "service_tier", "ultrafast", "pricingContextInvalid", true));
        assertTrue(tally.statusLine().contains("ultrafast"));
        assertTrue(tally.statusLine().contains("price unconfirmed"));
        tally.add(Map.of("input_tokens", 1L, "output_tokens", 1L, "service_tier", "default"));
        assertTrue(tally.statusLine().contains("price unconfirmed"));
    }

    private static Map<String, Object> usage(long input, long output, long cached) {
        Map<String, Object> u = new LinkedHashMap<>();
        u.put("input_tokens", input);
        u.put("output_tokens", output);
        u.put("cache_read_input_tokens", cached);
        return u;
    }

    // ── formatTokens ────────────────────────────────────────────────────────

    @Test
    void formatTokensUnderOneThousandIsVerbatim() {
        assertEquals("456", ChatEvents.formatTokens(456));
    }

    @Test
    void formatTokensUnderTenThousandKeepsOneDecimal() {
        assertEquals("2.3k", ChatEvents.formatTokens(2345));
    }

    @Test
    void formatTokensAtOrAboveTenThousandDropsTheDecimal() {
        assertEquals("12k", ChatEvents.formatTokens(12345));
        assertEquals("123k", ChatEvents.formatTokens(123456));
    }

    @Test
    void formatTokensExactlyOneThousandIsOneDecimalK() {
        assertEquals("1.0k", ChatEvents.formatTokens(1000));
    }

    // ── TokenTally ──────────────────────────────────────────────────────────

    @Test
    void tokenTallyAccumulatesAndShowsCached() {
        ChatEvents.TokenTally t = new ChatEvents.TokenTally();
        t.add(usage(12000L, 300L, 900L));
        t.add(usage(345L, 156L, 0L));
        assertEquals("thinking… · 12k→456 tokens (900 cached)", t.statusLine());
    }

    @Test
    void tokenTallyOmitsCachedWhenZero() {
        ChatEvents.TokenTally noCache = new ChatEvents.TokenTally();
        noCache.add(usage(345L, 156L, 0L));
        assertEquals("thinking… · 345→156 tokens", noCache.statusLine());
    }

    @Test
    void tokenTallyIgnoresNullPayload() {
        ChatEvents.TokenTally t = new ChatEvents.TokenTally();
        t.add(usage(12000L, 300L, 900L));
        t.add(usage(345L, 156L, 0L));
        t.add(null);
        assertEquals("thinking… · 12k→456 tokens (900 cached)", t.statusLine());
    }

    // ── readyLine ───────────────────────────────────────────────────────────

    @Test
    void readyLineFromUsage() {
        assertEquals("ready · 12k→300 tokens", ChatEvents.readyLine(usage(12000L, 300L, 900L)));
    }

    @Test
    void readyLineWithoutUsageIsPlainReady() {
        assertEquals("ready", ChatEvents.readyLine(null));
    }

    // ── mapAgentEvent ───────────────────────────────────────────────────────

    @Test
    void approvalRequestPreservesBindingAndOnlyBoundedExactPermissions() {
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", "approval_request");
        evt.put("id", "approval-1");
        evt.put("tool", "run_shell");
        evt.put("binding", "sha256:exact-call");
        evt.put("requested_permissions", List.of(
                Map.of("capability", "tool:run_shell", "scope", "npm test"),
                Map.of("capability", "", "scope", "must be dropped"),
                Map.of("capability", "tool:expired", "scope", "x",
                        "expiresAt", "not-a-date")));

        Map<String, Object> ui =
                ChatEvents.mapAgentEvent(evt, new ChatEvents.TurnState());
        assertEquals("approval", ui.get("kind"));
        assertEquals("sha256:exact-call", ui.get("binding"));
        assertEquals(List.of(Map.of(
                "capability", "tool:run_shell", "scope", "npm test")),
                ui.get("permissions"));
    }

    @Test
    void tokenUsageEventMapsToUsageKindCarryingTheSameUsageMap() {
        ChatEvents.TurnState st = new ChatEvents.TurnState();
        Map<String, Object> u = usage(12000L, 300L, 900L);
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", AgentStreamEventType.TOKEN_USAGE.getWireValue());
        evt.put("usage", u);
        Map<String, Object> mapped = ChatEvents.mapAgentEvent(evt, st);
        assertEquals("usage", mapped.get("kind"));
        assertSame(u, mapped.get("usage"));
    }

    @Test
    void unknownFutureEventRemainsUiSilent() {
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", "future_event_v2");
        evt.put("payload", Map.of("preserve", true));
        assertNull(ChatEvents.mapAgentEvent(evt, new ChatEvents.TurnState()));
    }

    @Test
    void tokenUsageEventWithoutUsageIsUiSilent() {
        ChatEvents.TurnState st = new ChatEvents.TurnState();
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", "token_usage");
        assertNull(ChatEvents.mapAgentEvent(evt, st));
    }

    @Test
    void toolResultCarriesRuntimePermissionDecisionToTheUi() {
        Map<String, Object> decision = new LinkedHashMap<>();
        decision.put("id", "tu-1:perm:managed");
        decision.put("decision", "deny");
        decision.put("via", "managed");
        decision.put("rule", "Bash(publish:*)");
        decision.put("reason", "publishing is disabled");
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", "tool_result");
        evt.put("tool", "run_shell");
        evt.put("is_error", true);
        evt.put("permission_decision", decision);

        Map<String, Object> ui =
                ChatEvents.mapAgentEvent(evt, new ChatEvents.TurnState());
        assertEquals("tool_done", ui.get("kind"));
        Map<?, ?> mapped = (Map<?, ?>) ui.get("permissionDecision");
        assertEquals("deny", mapped.get("decision"));
        assertEquals("managed", mapped.get("via"));
        assertEquals("publishing is disabled", mapped.get("reason"));
    }

    @Test
    void iterationWarningMapsToWarningInfoLine() {
        ChatEvents.TurnState st = new ChatEvents.TurnState();
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", "iteration_warning");
        evt.put("message", "iteration 20/25");
        Map<String, Object> warn = ChatEvents.mapAgentEvent(evt, st);
        assertEquals("info", warn.get("kind"));
        assertEquals("⚠ iteration 20/25", warn.get("text"));
    }

    @Test
    void iterationWarningWithoutMessageUsesDefaultText() {
        ChatEvents.TurnState st = new ChatEvents.TurnState();
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", "iteration_warning");
        Map<String, Object> warn = ChatEvents.mapAgentEvent(evt, st);
        assertTrue(String.valueOf(warn.get("text")).startsWith("⚠ approaching"),
                String.valueOf(warn.get("text")));
    }

    @Test
    void nullEventMapsToNull() {
        assertNull(ChatEvents.mapAgentEvent(null, new ChatEvents.TurnState()));
    }

    @Test
    void urlElicitationCarriesSafeOpenMetadataAndBindingToTheUi() {
        Map<String, Object> binding = new LinkedHashMap<>();
        binding.put("session_id", "session-1");
        binding.put("request_id", "request-1");
        Map<String, Object> metadata = new LinkedHashMap<>();
        metadata.put("kind", "mcp_elicitation");
        metadata.put("server", "payments");
        metadata.put("mode", "url");
        metadata.put("elicitationId", "elicit-1");
        metadata.put("url", "https://accounts.example.test/authorize");
        metadata.put("urlHost", "accounts.example.test");
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("type", "question_request");
        event.put("id", "question-1");
        event.put("question", "Authorize the payment provider");
        event.put("binding", binding);
        event.put("metadata", metadata);

        Map<String, Object> ui =
                ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState());

        assertEquals("question", ui.get("kind"));
        assertEquals(Boolean.TRUE, ui.get("elicitation"));
        assertEquals("url", ui.get("mode"));
        assertEquals("elicit-1", ui.get("elicitationId"));
        assertEquals(
                "https://accounts.example.test/authorize", ui.get("url"));
        assertEquals("accounts.example.test", ui.get("urlHost"));
        assertSame(binding, ui.get("binding"));
    }

    @Test
    void successfulSessionSlashResultMapsToPreformattedOutput() {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("type", "slash_command_result");
        event.put("request_id", "slash-1");
        event.put("command", "status");
        event.put("ok", true);
        event.put("text", "session: ready\nmodel: doubao");

        Map<String, Object> ui =
                ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState());
        assertEquals("pre", ui.get("kind"));
        assertEquals("session: ready\nmodel: doubao", ui.get("text"));
    }

    @Test
    void failedSessionSlashResultMapsStructuredMessageToVisibleError() {
        Map<String, Object> error = new LinkedHashMap<>();
        error.put("code", "UNSUPPORTED_ARGUMENTS");
        error.put("message", "/permissions is read-only over stream-json");
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("type", "slash_command_result");
        event.put("request_id", "slash-2");
        event.put("command", "permissions");
        event.put("ok", false);
        event.put("error", error);

        Map<String, Object> ui =
                ChatEvents.mapAgentEvent(event, new ChatEvents.TurnState());
        assertEquals("error", ui.get("kind"));
        assertEquals("/permissions is read-only over stream-json", ui.get("text"));
    }

    // ── stream_retry + budget events (byte-identical to the VS mapper) ──────

    @Test
    void streamRetryMapsToInfoWithAttempt() {
        ChatEvents.TurnState st = new ChatEvents.TurnState();
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", "stream_retry");
        evt.put("attempt", 2L);
        evt.put("message", "API connection dropped - retrying");
        Map<String, Object> ui = ChatEvents.mapAgentEvent(evt, st);
        assertEquals("info", ui.get("kind"));
        assertEquals("⚠ API connection dropped - retrying (attempt 2)", ui.get("text"));
    }

    @Test
    void streamRetryWithoutFieldsUsesDefaultWording() {
        ChatEvents.TurnState st = new ChatEvents.TurnState();
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", "stream_retry");
        Map<String, Object> ui = ChatEvents.mapAgentEvent(evt, st);
        assertEquals("⚠ API connection dropped — retrying", ui.get("text"));
    }

    @Test
    void iterationBudgetExhaustedMapsToInfo() {
        ChatEvents.TurnState st = new ChatEvents.TurnState();
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", "iteration_budget_exhausted");
        evt.put("budget", 50L);
        assertEquals("⏹ turn budget exhausted (50 turns)",
                ChatEvents.mapAgentEvent(evt, st).get("text"));
        evt.remove("budget");
        assertEquals("⏹ turn budget exhausted",
                ChatEvents.mapAgentEvent(evt, st).get("text"));
    }

    @Test
    void costBudgetExhaustedMapsToInfoWithTwoDecimalDollars() {
        ChatEvents.TurnState st = new ChatEvents.TurnState();
        Map<String, Object> evt = new LinkedHashMap<>();
        evt.put("type", "cost_budget_exhausted");
        evt.put("spent_usd", 0.52);
        evt.put("limit_usd", 1L); // integer limit still renders "$1.00"
        assertEquals("⏹ cost budget exhausted ($0.52 of $1.00)",
                ChatEvents.mapAgentEvent(evt, st).get("text"));
        evt.remove("limit_usd"); // one figure missing → no parenthetical
        assertEquals("⏹ cost budget exhausted",
                ChatEvents.mapAgentEvent(evt, st).get("text"));
    }

    @Test
    void budgetResultAfterStreamedTextShowsOnlyTheStopReason() {
        // The error_max_* result carries the FULL final text in evt.result —
        // repainting it would duplicate everything that already streamed.
        ChatEvents.TurnState st = new ChatEvents.TurnState();
        Map<String, Object> delta = new LinkedHashMap<>();
        delta.put("type", "text_delta");
        delta.put("text", "streamed body");
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("delta", delta);
        Map<String, Object> stream = new LinkedHashMap<>();
        stream.put("type", "stream_event");
        stream.put("event", event);
        ChatEvents.mapAgentEvent(stream, st); // sets sawDelta

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("type", "result");
        result.put("subtype", "error_max_turns");
        result.put("is_error", true);
        result.put("result", "streamed body");
        Map<String, Object> ui = ChatEvents.mapAgentEvent(result, st);
        assertEquals("turn_end", ui.get("kind"));
        assertEquals(Boolean.TRUE, ui.get("isError"));
        assertNull(ui.get("text"));
        assertEquals("⏹ stopped: turn budget exhausted", ui.get("terminalDiagnostic"));
        assertEquals("turn budget exhausted", ui.get("budgetStatus"));
    }

    @Test
    void deliveryResultKeepsAssistantTextAndStatesWhatWasChecked() {
        Map<String, Object> result = Map.of(
                "type", "result", "subtype", "success", "result", "Updated the source.",
                "delivery", Map.of("status", "verified", "checks", "not_verified"));
        Map<String, Object> ui = ChatEvents.mapAgentEvent(result, new ChatEvents.TurnState());
        assertEquals("Updated the source.", ui.get("text"));
        assertEquals("Delivery files verified. Checks are unverified.", ui.get("terminalDiagnostic"));

        Map<String, Object> rejected = Map.of(
                "type", "result", "subtype", "error_deliverable_unverified", "is_error", true,
                "error", "Delivery unverified.", "result", "I changed the file.");
        assertEquals("Delivery unverified.", ChatEvents.mapAgentEvent(rejected, new ChatEvents.TurnState()).get("text"));
    }

    @Test
    void unverifiedDeliveryKeepsTheReplyAndReportsSafeUnfinishedFiles() {
        Map<String, Object> result = Map.of(
                "type", "result", "is_error", true, "code", "CC_DELIVERABLE_UNVERIFIED",
                "result", "I left a partial reply.", "delivery", Map.of(
                    "status", "unverified", "files", List.of(
                            Map.of("path", "tests/candidate.js", "status", "unchanged"),
                            Map.of("path", "notes.md", "status", "missing"),
                            Map.of("path", "../outside", "status", "missing"),
                            Map.of("path", "changed.js", "status", "changed"))));
        Map<String, Object> ui = ChatEvents.mapAgentEvent(result, new ChatEvents.TurnState());
        assertEquals(Boolean.TRUE, ui.get("isError"));
        assertEquals("I left a partial reply.", ui.get("text"));
        assertEquals("delivery unverified", ui.get("deliveryStatus"));
        assertEquals("Expected deliverables still need verification.\nExpected files: tests/candidate.js (unchanged), notes.md (missing)",
                ui.get("terminalDiagnostic"));
    }

    @Test
    void budgetResultWithoutStreamedTextKeepsTheResponseAndDiagnostic() {
        ChatEvents.TurnState st = new ChatEvents.TurnState();
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("type", "result");
        result.put("subtype", "error_max_budget");
        result.put("is_error", true);
        result.put("result", "partial answer");
        Map<String, Object> ui = ChatEvents.mapAgentEvent(result, st);
        assertEquals("partial answer", ui.get("text"));
        assertEquals("⏹ stopped: cost budget exhausted", ui.get("terminalDiagnostic"));
        assertEquals("cost budget exhausted", ui.get("budgetStatus"));

        Map<String, Object> empty = new LinkedHashMap<>();
        empty.put("type", "result");
        empty.put("subtype", "error_max_budget");
        empty.put("is_error", true);
        empty.put("result", "");
        Map<String, Object> emptyUi = ChatEvents.mapAgentEvent(empty, new ChatEvents.TurnState());
        assertNull(emptyUi.get("text"));
        assertEquals("⏹ stopped: cost budget exhausted", emptyUi.get("terminalDiagnostic"));
    }

    @Test
    void requestFailureAfterStreamedAnswerStaysOutsideAssistantMarkdown() {
        for (String body : List.of("The file has not been written.", "Partial answer\n```js\nconst value =")) {
            var state = new ChatEvents.TurnState();
            var delta = ChatEvents.mapAgentEvent(Map.of("type", "stream_event", "event", Map.of(
                    "type", "content_block_delta", "delta", Map.of("type", "text_delta", "text", body))), state);
            assertEquals(body, delta.get("text"));
            ChatEvents.mapAgentEvent(Map.of("type", "model_response_summary", "finishReason", "stop"), state);
            ChatEvents.mapAgentEvent(Map.of("type", "native_delivery_recovery", "kind", "unchanged-delivery-continuation"), state);
            String error = "custom API error: HTTP 403 — DIAGNOSTIC_REQUEST_ALLOWANCE_EXHAUSTED.";
            var terminal = ChatEvents.mapAgentEvent(Map.of("type", "result", "subtype", "error",
                    "is_error", true, "error", error,
                    "failure", Map.of("stage", "provider_request", "request_state", "response_received")), state);
            assertEquals("turn_end", terminal.get("kind"));
            assertEquals(true, terminal.get("isError"));
            assertNull(terminal.get("text"));
            assertEquals(error, terminal.get("terminalDiagnostic"));
            assertEquals("Provider responded with an error. Review the provider details before retrying.",
                    terminal.get("failureNotice"));
            assertFalse(state.sawDelta);
        }
    }

    @Test
    void repeatedReadStopIsATerminalDiagnostic() {
        Map<String, Object> result = Map.of(
                "type", "result", "subtype", "error", "is_error", true,
                "code", "CC_AGENT_REPEATED_FILE_READ", "error", "Repeated file reads made no progress.");
        Map<String, Object> ui = ChatEvents.mapAgentEvent(result, new ChatEvents.TurnState());
        assertEquals(true, ui.get("isError"));
        assertNull(ui.get("text"));
        assertEquals("⚠ Repeated file reads made no progress. [CC_AGENT_REPEATED_FILE_READ]", ui.get("terminalDiagnostic"));
        assertNull(ui.get("failureNotice"));
    }

    // ── buildSessionArgs (unambiguous from source) ──────────────────────────

    @Test
    void buildSessionArgsEmitsProviderModelResumeTrimmed() {
        assertEquals(
                List.of("--provider", "openai", "--model", "gpt", "--resume", "sess-1"),
                ChatEvents.buildSessionArgs("  openai ", " gpt", "sess-1"));
    }

    @Test
    void buildSessionArgsSkipsBlankAndNullValues() {
        assertTrue(ChatEvents.buildSessionArgs(null, "   ", "").isEmpty());
    }

    // ── summarizeToolArgs (unambiguous from source) ─────────────────────────

    @Test
    void summarizeToolArgsPicksFirstPresentKeyByPriority() {
        Map<String, Object> args = new LinkedHashMap<>();
        args.put("command", "ls");
        args.put("path", "/a/b");
        // "path" has priority over "command".
        assertEquals("/a/b", ChatEvents.summarizeToolArgs(args));
    }

    @Test
    void summarizeToolArgsTruncatesBeyondEightyChars() {
        Map<String, Object> args = new LinkedHashMap<>();
        args.put("path", "x".repeat(200));
        String s = ChatEvents.summarizeToolArgs(args);
        assertEquals(81, s.length()); // 80 chars + "…"
        assertTrue(s.endsWith("…"));
    }

    @Test
    void summarizeToolArgsForNonMapIsEmpty() {
        assertEquals("", ChatEvents.summarizeToolArgs("not a map"));
    }
}
