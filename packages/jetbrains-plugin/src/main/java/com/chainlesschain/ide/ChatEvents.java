package com.chainlesschain.ide;

import static java.util.Map.entry;

import com.chainlesschain.agent.protocol.generated.AgentStreamEventType;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Map the CLI's stream-json NDJSON events onto the small message vocabulary
 * the chat tool window renders — the Java twin of the VS Code extension's
 * {@code chat/chat-events.js} (same kinds, same delta-dedup rule, so the two
 * IDE panels stay behaviorally identical).
 *
 * <p>Wire contract: this class implements Agent Protocol v1 as documented in
 * {@code packages/agent-sdk/docs/PROTOCOL.md} (the language-neutral contract
 * behind @chainlesschain/agent-sdk — TypeScript consumers get the same shapes
 * as types; this plugin consumes the protocol directly). Any event added or
 * changed there must be reflected here in the same change.
 *
 * UI message kinds: init / delta / tool / tool_done / info / turn_end /
 * approval / approval_done / plan / error. Pure JDK, headless-testable.
 */
public final class ChatEvents {
    private static final Map<String, String> PREFLIGHT_PROMISE_REASONS = Map.of(
            "unexpected-resolution", "The promise resolved when rejection was expected.",
            "unexpected-rejection", "The promise rejected when resolution was expected.");
    private static final Map<String, String> PREFLIGHT_FIXTURE_REASONS = Map.ofEntries(
            entry("journal-session-start-count", "The session journal requires exactly one session_start event. Check how the fixture initializes the session before updating it."),
            entry("numeric-assertion-missing", "The numeric assertion received null or undefined. Check the returned fields and whether the fixture supports this operation."),
            entry("property-receiver-missing", "The test read a property of a null or undefined value. Check the lookup or fixture."),
            entry("import-not-callable", "The test called an import that is not callable. Check the target module's exports."),
            entry("spy-required", "The spy assertion received an ordinary function."),
            entry("spy-target-missing", "The object has no property matching the spy target."),
            entry("read-only-property", "The fixture assigned to a getter-only property."),
            entry("context-item-digest-mismatch", "The context item's digest does not match its canonical content."),
            entry("context-source-digest-invalid", "The source reference needs a well-formed sha256: digest."),
            entry("method-not-callable", "Check that the fixture implements the methods called by the source."),
            entry("candidate-method-not-callable", "Check the receiver's actual API or fixture object at the indicated test call."),
            entry("authenticated-dispatch-required", "The dispatch requires an authenticated composition."),
            entry("lk-account-response-argument", "Pass the LK response object as the second argument to normalizeLkAccountPart(kind, data)."),
            entry("lk-pricing-response-shape", "The LK pricing response needs a channel_groups array."));
    private static final Set<String> PERSISTENCE_CODES = Set.of(
            "CC_SESSION_PERSISTENCE_FAILED", "CC_SESSION_TOOL_ROUND_PERSISTENCE_FAILED",
            "SESSION_REVISION_STALE", "CC_COMPACTION_REVISION_STALE", "CC_COMPACTION_SETTLEMENT_FAILED");
    private static final Set<String> PERSISTENCE_PHASES = Set.of("before-model", "after-model", "unspecified");
    private ChatEvents() {}

    /** Per-conversation state: did text stream via deltas this turn? */
    public static final class TurnState {
        public boolean sawDelta;
        private long mcpSequence;
        private String mcpSession = "";
        private final java.util.LinkedHashMap<Long, Long> mcpCalls = new java.util.LinkedHashMap<>();
    }

    /**
     * Live per-turn token tally: {@code token_usage} fires once per LLM call
     * while the agent works; the panel accumulates them into a status line
     * ("thinking… · 12.3k→456 tokens (900 cached)"). The turn's {@code result}
     * envelope still carries the authoritative total ({@link #readyLine}).
     * Pure JDK — mirrors the VS Code webview's turnTokens accumulator.
     */
    public static final class TokenTally {
        public long input;
        public long output;
        public long cached;
        public String serviceTier;
        public boolean priceUnconfirmed;

        /** Fold one token_usage payload in (missing/non-numeric fields = 0). */
        public void add(Map<String, Object> usage) {
            if (usage == null) return;
            String tier = str(usage, "service_tier", "");
            serviceTier = List.of("standard", "default", "fast", "priority", "flex", "ultrafast").contains(tier) ? tier : null;
            priceUnconfirmed |= isTrue(usage.get("pricingContextInvalid")) || "unknown".equals(tier);
            input += num(usage.get("input_tokens"));
            output += num(usage.get("output_tokens"));
            cached += num(usage.get("cache_read_input_tokens"));
        }

        /** The mid-turn status line, e.g. "thinking… · 12.3k→456 tokens (900 cached)". */
        public String statusLine() {
            return "thinking… · " + formatTokens(input) + "→" + formatTokens(output)
                    + " tokens"
                    + (cached > 0 ? " (" + formatTokens(cached) + " cached)" : "")
                    + (serviceTier == null ? "" : " · " + serviceTier)
                    + (priceUnconfirmed ? " · price unconfirmed" : "");
        }
    }

    /** Compact token count, VS Code tokfmt twin: 456 → "456", 12345 → "12.3k",
     *  123456 → "123k" (≥10k drops the decimal). */
    public static String formatTokens(long n) {
        if (n < 1000) return String.valueOf(n);
        double k = n / 1000.0;
        return (n >= 10_000
                ? String.valueOf(Math.round(k))
                : String.format(java.util.Locale.ROOT, "%.1f", k)) + "k";
    }

    /** The end-of-turn status line from the result envelope's usage, e.g.
     *  "ready · 12.3k→456 tokens" — or plain "ready" without usage. */
    public static String readyLine(Map<String, Object> usage) {
        if (usage == null) return "ready";
        return "ready · " + formatTokens(num(usage.get("input_tokens")))
                + "→" + formatTokens(num(usage.get("output_tokens"))) + " tokens";
    }

    private static long num(Object v) {
        return v instanceof Number ? ((Number) v).longValue() : 0L;
    }

    /** JS-style rendering of a finite number ("2", not "2.0"); null otherwise —
     *  keeps the info-line wording byte-identical to the VS Code mapper. */
    private static String numText(Object v) {
        if (!(v instanceof Number)) return null;
        double d = ((Number) v).doubleValue();
        if (Double.isNaN(d) || Double.isInfinite(d)) return null;
        if (d == Math.floor(d) && Math.abs(d) < 9.007199254740992E15) {
            return Long.toString((long) d);
        }
        return Double.toString(d);
    }

    /** "$1.00"-style dollars from a finite number; null otherwise. */
    private static String usd(Object v) {
        if (!(v instanceof Number)) return null;
        double d = ((Number) v).doubleValue();
        if (Double.isNaN(d) || Double.isInfinite(d)) return null;
        return "$" + String.format(java.util.Locale.ROOT, "%.2f", d);
    }

    /** One-line argument summary for the tool trace (mirrors the CLI). */
    public static String summarizeToolArgs(Object args) {
        if (!(args instanceof Map)) return "";
        Map<?, ?> m = (Map<?, ?>) args;
        Object s = first(m, "path", "command", "pattern", "query", "url", "code");
        if (s == null) return "";
        String str = String.valueOf(s);
        return str.length() > 80 ? str.substring(0, 80) + "…" : str;
    }

    private static Object first(Map<?, ?> m, String... keys) {
        for (String k : keys) {
            Object v = m.get(k);
            if (v != null && !"".equals(v)) return v;
        }
        return null;
    }

    private static String str(Map<String, Object> m, String key, String dflt) {
        Object v = m.get(key);
        return v == null ? dflt : String.valueOf(v);
    }

    private static String limitedStr(
            Map<String, Object> m, String key, int max) {
        String value = str(m, key, "");
        return value.length() > max ? value.substring(0, max) : value;
    }

    private static String errorMessage(Object error) {
        if (error instanceof String) return (String) error;
        Map<String, Object> detail = asMap(error);
        return detail != null && detail.get("message") instanceof String ? (String) detail.get("message") : "";
    }

    private static boolean isTrue(Object v) {
        return Boolean.TRUE.equals(v);
    }

    private static String persistenceFailure(Map<String, Object> event, String subtype) {
        String code = str(event, "code", "");
        if (!("error_persistence".equals(subtype) || "error_session_persistence".equals(subtype)
                || PERSISTENCE_CODES.contains(code))) return null;
        Map<String, Object> persistence = asMap(event.get("persistence"));
        String phase = persistence == null ? "unspecified" : str(persistence, "phase", "unspecified");
        if (!PERSISTENCE_PHASES.contains(phase)) phase = "unspecified";
        String identifier = code.matches("[A-Z][A-Z0-9_]{0,119}") ? " [" + code + "]" : "";
        return "Session persistence failed" + identifier + " (phase: " + phase + "). Inspect the saved session before continuing.";
    }

    private static boolean isWorkspaceFile(String name) {
        return name.length() <= 1024 && name.indexOf(':') < 0
                && name.indexOf('\\') < 0 && name.chars().noneMatch(Character::isISOControl)
                && java.util.Arrays.stream(name.split("/", -1)).noneMatch(
                    part -> part.isEmpty() || ".".equals(part) || "..".equals(part));
    }

    private static Map<String, Object> candidateCheckNotice(Map<String, Object> event) {
        boolean saved = "saved_test_check".equals(event.get("type"));
        String kind = saved ? "candidate-static-preflight-checkpoint" : str(event, "kind", "");
        if (!Set.of("candidate-execution-preflight-continuation", "candidate-static-preflight-checkpoint",
                "candidate-static-preflight-continuation", "candidate-correction-failed",
                "candidate-unresolved-at-completion").contains(kind)) return null;
        List<?> issues = event.get("issues") instanceof List<?> list ? list
                : saved && event.get("firstIssue") != null ? List.of(event.get("firstIssue")) : List.of();
        Set<String> lines = new java.util.LinkedHashSet<>();
        Map<String, Set<String>> symbols = new LinkedHashMap<>();
        for (Object raw : issues.subList(0, Math.min(issues.size(), 64))) {
            if (lines.size() == 8) break;
            String notice = issueNotice(raw, saved);
            if (notice == null) continue;
            if (raw instanceof Map<?, ?> issue && "unbound-identifier".equals(issue.get("code"))
                    && issue.get("name") instanceof String name && name.matches("[a-zA-Z_$][a-zA-Z0-9_$]{0,63}")) {
                var seen = symbols.computeIfAbsent(notice, unused -> new java.util.HashSet<>());
                if (!seen.add(name)) continue;
                lines.add(seen.size() == 1 ? notice : notice + " Identifier " + seen.size() + ".");
            } else lines.add(notice);
        }
        if (saved && event.get("testExecution") instanceof String status &&
                Set.of("passed", "failed", "unverified", "denied", "workspace-changed",
                        "outcome-unknown", "unavailable", "not-run").contains(status)) {
            if ("passed".equals(status) && !(event.get("execution") instanceof Map<?,?> execution
                    && execution.get("testScope") instanceof Map<?,?> scope
                    && "passed".equals(scope.get("status")))) status = "unverified";
            if ("unverified".equals(status) && event.get("execution") instanceof Map<?, ?> run
                    && "passed".equals(run.get("status")) && run.get("executed") instanceof Number count
                    && isCount(count) && count.longValue() > 0) {
                boolean totals = run.get("testScope") instanceof Map<?, ?> scope
                        && "aggregate-only".equals(scope.get("reason"));
                lines.add("Test command passed (" + count.longValue() + " tests). Target files unverified."
                        + (totals ? " The report contains totals only." : ""));
            } else if ("failed".equals(status) && event.get("execution") instanceof Map<?, ?> run
                    && "failed".equals(run.get("status")) && run.get("executed") instanceof Number count
                    && run.get("failed") instanceof Number failed && isCount(count) && isCount(failed)
                    && failed.longValue() <= count.longValue()) {
                long cancelled = run.get("cancelled") instanceof Number value && isCount(value)
                        ? value.longValue() : 0;
                String detail = "";
                if (run.get("assertion") instanceof Map<?, ?> pair
                        && isAssertionScalar(pair.get("expected")) && isAssertionScalar(pair.get("actual"))) {
                    detail = " Expected " + pair.get("expected") + ", actual " + pair.get("actual") + ".";
                }
                lines.add("Saved tests: failed." + (failed.longValue() > 0
                        ? " " + count.longValue() + " executed, " + failed.longValue() + " failed." + detail : "")
                        + (cancelled > 0 ? " " + cancelled + " cancelled." : ""));
            } else lines.add("Saved tests: " + status + ".");
        }
        return lines.isEmpty() ? null : Map.of("kind", "info", "text", String.join("\n", lines));
    }

    private static String issueNotice(Object raw, boolean saved) {
        if (!(raw instanceof Map<?, ?> issue)
                || !(issue.get("path") instanceof String path) || !isWorkspaceFile(path)
                || !(issue.get("code") instanceof String code)) return null;
        String reason = switch (code) {
            case "javascript-syntax" -> "JavaScript syntax issue";
            case "unbound-identifier" -> "Missing declaration or import";
            case "missing-named-export" -> "Missing named export";
            case "vitest-commonjs-require" -> "Vitest requires an import";
            case "CANDIDATE_ASSERTION_FAILED" -> "Assertion failed";
            case "CANDIDATE_EXECUTION_FAILED" -> "Test execution failed";
            case "CANDIDATE_BEHAVIOR_NOT_DETECTED" -> "Tests missed a behavior change";
            case "TEST_LOAD_FAILED" -> "Test load failed";
            case "TEST_CASES_MISSING" -> "No tests ran";
            case "TEST_CASES_SKIPPED" -> "Some tests did not run";
            default -> null;
        };
        if (reason == null) return null;
        String line = issue.get("line") instanceof Number n && n.doubleValue() == n.intValue()
                && n.intValue() > 0 && n.intValue() <= 131072 ? ":" + n.intValue() : "";
        if (!line.isEmpty() && "unbound-identifier".equals(code) && issue.get("column") instanceof Number column
                && isCount(column) && column.intValue() > 0 && column.longValue() <= 131072)
            line += ":" + column.intValue();
        String detail = "";
        if ("missing-named-export".equals(code) && issue.get("name") instanceof String name
                && name.matches("[A-Za-z_$][A-Za-z0-9_$]{0,127}")
                && issue.get("dependency") instanceof String dependency && isWorkspaceFile(dependency)
                && (dependency.endsWith(".js") || dependency.endsWith(".mjs"))) {
            detail = " Check the import of " + name + " from " + dependency + ".";
        }
        if (issue.get("reason") instanceof String category
                && ("CANDIDATE_EXECUTION_FAILED".equals(code) || "CANDIDATE_ASSERTION_FAILED".equals(code))) {
            String explanation = PREFLIGHT_PROMISE_REASONS.get(category);
            if (explanation == null && "CANDIDATE_EXECUTION_FAILED".equals(code))
                explanation = PREFLIGHT_FIXTURE_REASONS.get(category);
            if ("CANDIDATE_ASSERTION_FAILED".equals(code) && "length-property-missing".equals(category))
                explanation = "The value has no length property. Check the return shape and intended collection or count.";
            if ("CANDIDATE_ASSERTION_FAILED".equals(code) && "expected-error-not-thrown".equals(category))
                explanation = "The function returned without throwing. Check that the fixture reaches the intended rejection path.";
            if (explanation != null) detail = " " + explanation;
        }
        if ("CANDIDATE_ASSERTION_FAILED".equals(code) && issue.get("lengths") instanceof Map<?, ?> lengths
                && lengths.get("expected") instanceof Number expected && lengths.get("actual") instanceof Number actual
                && isCount(expected) && isCount(actual)) {
            detail += " Expected length " + expected.longValue() + ", got " + actual.longValue() + ".";
        } else if ("CANDIDATE_ASSERTION_FAILED".equals(code) && issue.get("difference") instanceof String text
                && text.length() <= 96) {
            var pair = java.util.regex.Pattern.compile(
                    "(?:array index ([0-9]), )?expected (-?[0-9]{1,9}) to (?:be|equal) (-?[0-9]{1,9})").matcher(text);
            if (pair.matches()) {
                if (pair.group(1) != null) detail += " Array index " + pair.group(1) + ".";
                detail += " Expected " + pair.group(3) + ", got " + pair.group(2) + ".";
            }
        }
        if ("CANDIDATE_BEHAVIOR_NOT_DETECTED".equals(code))
            detail = " Verify that the positive fixture reaches the intended behavior, then check the corresponding negative control for a distinct observable result.";
        return (saved ? "Saved test check: " : "Candidate preflight: ") + reason + " at " + path + line
                + "." + detail + (saved ? "" : " Independent acceptance is pending.");
    }

    private static String readNote(Map<String, Object> result) {
        Map<String, Object> progress = asMap(result.get("readProgress"));
        boolean paused = progress != null && Boolean.TRUE.equals(progress.get("nextReadPaused"));
        Object raw = paused ? result.get("recoveryBlockedRange") : progress == null ? null : progress.get("unreadRange");
        String lines = "";
        if (raw instanceof Map<?, ?> r && r.get("startLine") instanceof Number start
                && r.get("endLine") instanceof Number end && isCount(start) && isCount(end)
                && start.longValue() > 0 && end.longValue() >= start.longValue())
            lines = "Lines " + start.longValue() + "-" + end.longValue() + " not returned. ";
        if (paused) return lines + "Continuation paused. Search for a specific symbol.";
        if (!lines.isEmpty()) return lines.trim();
        if (result.get("nextRead") instanceof Map<?, ?> next && next.get("offset") instanceof Number offset
                && isCount(offset) && offset.longValue() > 0)
            return "More available from line " + offset.longValue() + ".";
        return null;
    }

    private static long eventNumber(Map<String, Object> event, String key) {
        return event.get(key) instanceof Number number && isCount(number) ? number.longValue() : -1;
    }

    private static boolean isAssertionScalar(Object value) {
        return value instanceof String text && text.matches("true|false|null|undefined|-?[0-9]{1,9}");
    }

    private static boolean isCount(Number value) {
        return value.doubleValue() == value.longValue() && value.longValue() >= 0
                && value.longValue() <= 9_007_199_254_740_991L;
    }

    private static String providerStreamDiagnostic(Map<String, Object> event, String code) {
        if (!"CC_CHAT_COMPLETIONS_STREAM_FAILED".equals(code)
                || !(event.get("error_details") instanceof Map<?, ?> details)
                || !"provider_stream".equals(details.get("kind"))
                || !code.equals(details.get("code"))
                || !"unconfirmed".equals(details.get("usageSettlement"))
                || !Boolean.TRUE.equals(details.get("noReplay"))) {
            return null;
        }
        String category = details.get("category") instanceof String value ? value : "";
        String reason = switch (category) {
            case "quota_exhausted" -> "The model provider reported that its quota is exhausted.";
            case "rate_limited" -> "The model provider reported a rate limit.";
            case "upstream_failure" -> "The model provider reported an upstream failure.";
            default -> "The model provider stopped the response stream.";
        };
        return reason + " [" + code + "] Usage could not be confirmed. This request was not retried. "
                + "Review the provider's usage before sending again.";
    }

    private static String unverifiedDelivery(Map<String, Object> event) {
        if (!"CC_DELIVERABLE_UNVERIFIED".equals(event.get("code"))
                || !(event.get("delivery") instanceof Map<?, ?> delivery)
                || !"unverified".equals(delivery.get("status"))) return null;
        List<String> details = new ArrayList<>();
        if (delivery.get("files") instanceof List<?> files) {
            for (Object file : files.subList(0, Math.min(16, files.size()))) {
                if (file instanceof Map<?, ?> entry && entry.get("path") instanceof String name
                        && isWorkspaceFile(name) && entry.get("status") instanceof String status
                        && List.of("missing", "unchanged", "unavailable").contains(status)) {
                    details.add(name + " (" + status + ")");
                }
            }
        }
        return "Expected deliverables still need verification."
                + (details.isEmpty() ? "" : "\nExpected files: " + String.join(", ", details));
    }

    private static Map<String, Object> ui(String kind) {
        Map<String, Object> m = MiniJson.obj();
        m.put("kind", kind);
        return m;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object v) {
        return v instanceof Map ? (Map<String, Object>) v : null;
    }

    private static List<Map<String, Object>> requestedApprovalPermissions(Object raw) {
        if (!(raw instanceof List)) return Collections.emptyList();
        List<?> values = (List<?>) raw;
        if (values.size() > 64) return Collections.emptyList();
        List<Map<String, Object>> permissions = new ArrayList<>();
        for (Object value : values) {
            Map<String, Object> candidate = asMap(value);
            if (candidate == null) continue;
            Object capabilityValue = candidate.get("capability");
            Object scopeValue = candidate.get("scope");
            if (!(capabilityValue instanceof String)
                    || ((String) capabilityValue).isEmpty()
                    || ((String) capabilityValue).length() > 128
                    || !(scopeValue instanceof String)
                    || ((String) scopeValue).isEmpty()
                    || ((String) scopeValue).length() > 1024) continue;
            Object expiryValue = candidate.get("expiresAt");
            if (expiryValue != null) {
                if (!(expiryValue instanceof String)
                        || ((String) expiryValue).length() > 64) continue;
                try {
                    Instant.parse((String) expiryValue);
                } catch (DateTimeParseException error) {
                    continue;
                }
            }
            Map<String, Object> permission = new LinkedHashMap<>();
            permission.put("capability", capabilityValue);
            permission.put("scope", scopeValue);
            if (expiryValue != null) permission.put("expiresAt", expiryValue);
            permissions.add(Collections.unmodifiableMap(permission));
        }
        return Collections.unmodifiableList(permissions);
    }

    /**
     * @return a UI message map (key {@code kind}), or null when the event is
     *         UI-silent (iteration_budget_exhausted, …).
     */
    public static Map<String, Object> mapAgentEvent(
            Map<String, Object> evt, TurnState state) {
        if (evt == null) return null;
        String wireType = str(evt, "type", "");
        if ("thinking_selection".equals(wireType) && eventNumber(evt, "version") == 1
                && evt.get("mode") instanceof String mode
                && Set.of("adaptive", "enabled", "unsupported-provider", "unsupported-model").contains(mode)) {
            String detail = "";
            if ("enabled".equals(mode) && eventNumber(evt, "budget") > 0)
                detail = " · budget " + eventNumber(evt, "budget");
            if ("adaptive".equals(mode) && evt.get("effort") instanceof String effort
                    && Set.of("low", "medium", "high", "max", "xhigh").contains(effort))
                detail = " · effort " + effort;
            return Map.of("kind", "info", "text", "Thinking request · " + mode + detail);
        }
        if ("mcp_tool_progress".equals(wireType)
                && eventNumber(evt, "version") == 1 && eventNumber(evt, "call") > 0
                && eventNumber(evt, "percent") >= 0 && eventNumber(evt, "percent") <= 100
                && evt.get("done") instanceof Boolean done) {
            if (state != null) {
                if (!state.mcpSession.isEmpty() && !state.mcpSession.equals(evt.get("session_id"))) return null;
                long seq = eventNumber(evt, "sequence");
                long call = eventNumber(evt, "call");
                if (evt.containsKey("sequence") && seq <= state.mcpSequence) return null;
                Long previous = state.mcpCalls.get(call);
                if (previous != null && (previous < 0 || (!done && previous >= eventNumber(evt, "percent")))) return null;
                if (seq > 0) state.mcpSequence = seq;
                state.mcpCalls.put(call, done ? -1L : eventNumber(evt, "percent"));
                if (state.mcpCalls.size() > 512) state.mcpCalls.remove(state.mcpCalls.keySet().iterator().next());
            }
            return Map.of("kind", "mcp_progress", "call", eventNumber(evt, "call"),
                    "percent", eventNumber(evt, "percent"), "done", done);
        }
        if ("native_delivery_recovery".equals(wireType) || "saved_test_check".equals(wireType)) return candidateCheckNotice(evt);
        if ("goal_started".equals(wireType) || "goal_evaluated".equals(wireType)
                || "goal_completed".equals(wireType) || "goal_exhausted".equals(wireType)) {
            boolean completed = "goal_completed".equals(wireType);
            boolean exhausted = "goal_exhausted".equals(wireType);
            boolean evaluated = "goal_evaluated".equals(wireType);
            String label = evaluated ? (isTrue(evt.get("met")) ? "Goal check passed" : "Goal check pending")
                    : completed ? "Goal completed" : exhausted ? "Goal incomplete: budget exhausted" : "Goal started";
            String reason = str(evt, "reason", "");
            if (reason.length() > 1000) reason = reason.substring(0, 1000);
            Map<String, Object> m = ui("info");
            m.put("text", reason.isEmpty() ? label : label + ": " + reason);
            m.put("goalStatus", completed ? "completed" : exhausted ? "incomplete" : evaluated ? "checking" : "running");
            m.put("verificationPassed", evaluated ? isTrue(evt.get("met")) : completed);
            return m;
        }
        AgentStreamEventType type = AgentStreamEventType.Companion.fromWireValue(
                str(evt, "type", ""));
        // Additive future events remain accepted by the NDJSON transport but
        // are UI-silent until this plugin version knows how to project them.
        if (type == null) return null;
        if (type == AgentStreamEventType.SYSTEM) {
            if ("init".equals(str(evt, "subtype", ""))) {
                Map<String, Object> m = ui("init");
                if (state != null) {
                    state.mcpSession = str(evt, "session_id", "");
                    state.mcpSequence = 0;
                    state.mcpCalls.clear();
                }
                if (evt.containsKey("saved_mcp_tasks") && evt.get("saved_mcp_tasks") == null)
                    m.put("savedTasks", "Saved MCP tasks unavailable. Retry /mcp-tasks.");
                if (evt.get("saved_mcp_tasks") instanceof java.util.List<?> rows) {
                    StringBuilder tasks = new StringBuilder();
                    for (Object row : rows.subList(Math.max(0, rows.size() - 25), rows.size())) {
                        if (row instanceof String line && line.matches("^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12} (working|input_required|completed|failed|cancelled|unknown|delivered|result_saved|cancellation_unknown|cancellation_requested)$"))
                            tasks.append("\n").append(line);
                    }
                    if (!tasks.isEmpty()) m.put("savedTasks", "Saved MCP tasks (last 25, local only)" + tasks);
                }
                if (evt.get("runtime_capabilities") instanceof Map<?, ?> manifest) {
                    if (!"chainlesschain.runtime-capabilities/v1".equals(manifest.get("schema"))
                            || !(manifest.get("schema_version") instanceof Number version) || version.doubleValue() != 1) {
                        m.put("runtimeStatus", "Runtime capabilities: unsupported manifest");
                    } else if (manifest.get("disabled_features") instanceof java.util.List<?> disabled) {
                        var reasons = new java.util.StringJoiner(", ");
                        for (Object item : disabled.subList(0, Math.min(disabled.size(), 20))) {
                            if (item instanceof String reason && reason.matches("[a-zA-Z0-9_.:-]{1,120}")) reasons.add(reason);
                        }
                        if (reasons.length() > 0) m.put("runtimeStatus", "Disabled: " + reasons);
                    }
                }
                if (evt.get("thinking_plan") instanceof Map<?, ?> plan
                        && plan.get("requested") instanceof String requested
                        && Set.of("on", "think", "hard", "ultra").contains(requested)
                        && plan.get("mode") instanceof String mode
                        && Set.of("unsupported-provider", "unsupported-model", "enabled", "adaptive",
                                "disabled", "unavailable").contains(mode)) {
                    m.put("thinkingPlan", "Thinking " + requested + " · plan: " + mode);
                }
                m.put("model", str(evt, "model", ""));
                m.put("provider", str(evt, "provider", ""));
                m.put("sessionId", str(evt, "session_id", ""));
                return m;
            }
            return null;
        }
        if (type == AgentStreamEventType.STREAM_EVENT) {
            Map<String, Object> event = asMap(evt.get("event"));
            Map<String, Object> delta = event == null ? null : asMap(event.get("delta"));
            if (delta != null
                    && "text_delta".equals(str(delta, "type", ""))
                    && delta.get("text") instanceof String) {
                state.sawDelta = true;
                Map<String, Object> m = ui("delta");
                m.put("text", delta.get("text"));
                return m;
            }
            // Extended-thinking reasoning delta (Anthropic; only when /think is on)
            // → a dimmed "thinking" line, like the VS Code panel.
            if (delta != null
                    && "thinking_delta".equals(str(delta, "type", ""))
                    && delta.get("thinking") instanceof String) {
                Map<String, Object> m = ui("thinking");
                m.put("text", delta.get("thinking"));
                return m;
            }
            return null;
        }
        if (type == AgentStreamEventType.TOOL_USE) {
            Map<String, Object> m = ui("tool");
            m.put("tool", str(evt, "tool", "?"));
            m.put("summary", summarizeToolArgs(evt.get("args")));
            return m;
        }
        if (type == AgentStreamEventType.TOOL_RESULT) {
            Map<String, Object> m = ui("tool_done");
            String tool = str(evt, "tool", "?");
            m.put("tool", tool);
            // ask_user_question degrades gracefully in the panel (no interactive
            // round-trip yet): {error:"user_not_reachable"|"user_timeout"} and the
            // model proceeds autonomously — that is NOT a tool FAILURE, so don't
            // paint a scary "✗ … failed"; surface a quiet note instead.
            Map<String, Object> result = asMap(evt.get("result"));
            if (result == null) result = Collections.emptyMap();
            String errText = errorMessage(evt.get("error"));
            if (errText.isEmpty()) errText = errorMessage(result.get("error"));
            boolean benign = "user_not_reachable".equals(errText) || "user_timeout".equals(errText);
            boolean pollFailed = "check_shell".equals(tool) && "failed".equals(result.get("status"));
            boolean partialSearch = "search_files".equals(tool)
                    && "ERR_SEARCH_INCOMPLETE".equals(result.get("code"))
                    && Boolean.TRUE.equals(result.get("truncated"));
            boolean isError = !benign && (isTrue(evt.get("is_error")) || pollFailed || partialSearch);
            if (!isError && !benign && (!Boolean.FALSE.equals(evt.get("is_error")) || "unknown".equals(result.get("status")) || Boolean.TRUE.equals(result.get("outcomeUnknown"))))
                m.put("outcomeUnknown", true);
            if (evt.get("event_id") instanceof String eid && eid.matches("[A-Za-z0-9._:-]{1,96}") && evt.get("seq") instanceof Number seq && isCount(seq) && seq.longValue() > 0) {
                m.put("eventId", eid);
                m.put("sequence", seq.longValue());
            }
            if (partialSearch) {
                if (errText.isEmpty()) errText = "Search incomplete.";
                if (result.get("matches") instanceof List<?> matches)
                    errText += " Matches on this page: " + matches.size() + ".";
                if (result.get("undecodableFiles") instanceof Number missed && isCount(missed) && missed.longValue() > 0)
                    errText += " Undecodable files: " + missed.longValue() + ".";
                if (Boolean.TRUE.equals(result.get("hasMore")) && result.get("nextOffset") instanceof Number next
                        && isCount(next) && next.longValue() > 0)
                    errText += " Next offset: " + next.longValue() + ".";
            }
            m.put("isError", isError);
            if (isError) {
                if (errText.isEmpty() && pollFailed && result.get("exitCode") instanceof Number)
                    errText = "Background command exited with code " + result.get("exitCode");
                if (!errText.isEmpty()) m.put("error", errText.substring(0, Math.min(1200, errText.length())));
                if (result.get("code") instanceof String) m.put("errorCode", limitedStr(result, "code", 120));
                if (result.get("hint") instanceof String) m.put("hint", limitedStr(result, "hint", 1200));
                if ("run_shell".equals(tool) || "check_shell".equals(tool)) {
                    List<String> output = new ArrayList<>();
                    for (String stream : new String[]{"stdout", "stderr"}) {
                        Object excerpt = result.get(stream + "_diagnostics");
                        if (!(excerpt instanceof String) || ((String) excerpt).isEmpty()) excerpt = result.get(stream);
                        if (excerpt instanceof String) {
                            String value = ((String) excerpt).trim();
                            if (!value.isEmpty()) output.add(value.substring(Math.max(0, value.length() - 600)));
                        }
                    }
                    if (!output.isEmpty()) m.put("commandOutput", String.join("\n", output));
                }
            }
            if (!isError && "read_file".equals(tool)) {
                String note = readNote(result);
                if (note != null) m.put("note", note);
            }
            if (benign) {
                // The panel DOES support interactive questions (question_request
                // round-trip); this benign path is only reached when the user
                // couldn't be reached this turn (unreachable/timeout). Wording
                // matches the VS chat-events.js twin.
                m.put("note", "ask_user_question".equals(tool)
                        ? "couldn't ask interactively in the panel — proceeding autonomously"
                        : "skipped — proceeding");
            }
            Map<String, Object> permissionDecision =
                    asMap(evt.get("permission_decision"));
            if (permissionDecision != null) {
                Map<String, Object> decision = new LinkedHashMap<>();
                decision.put("id", limitedStr(permissionDecision, "id", 320));
                decision.put("decision",
                        limitedStr(permissionDecision, "decision", 32));
                decision.put("via", limitedStr(permissionDecision, "via", 120));
                decision.put("rule", limitedStr(permissionDecision, "rule", 256));
                decision.put("reason",
                        limitedStr(permissionDecision, "reason", 512));
                m.put("permissionDecision", decision);
            }
            return m;
        }
        if (type == AgentStreamEventType.COMPACTION) {
            Map<String, Object> stats = asMap(evt.get("stats"));
            Object saved = stats == null ? null : stats.get("saved");
            Map<String, Object> m = ui("info");
            m.put("text", "compacted: saved " + (saved == null ? "?" : saved) + " tokens");
            return m;
        }
        if (type == AgentStreamEventType.SLASH_COMMAND_RESULT) {
            String command = str(evt, "command", "").replaceFirst("^/+", "");
            String fallback = command.isEmpty()
                    ? "session command" : "/" + command;
            if (isTrue(evt.get("ok"))) {
                Map<String, Object> m = ui("pre");
                String text = str(evt, "text", "");
                m.put("text", text.isEmpty()
                        ? fallback + ": (no output)" : text);
                return m;
            }
            Object errorValue = evt.get("error");
            String error;
            if (errorValue instanceof Map) {
                Object message = ((Map<?, ?>) errorValue).get("message");
                error = message == null ? "" : String.valueOf(message);
            } else {
                error = errorValue == null ? "" : String.valueOf(errorValue);
            }
            Map<String, Object> m = ui("error");
            String text = str(evt, "text", "");
            m.put("text", !error.isEmpty() ? error
                    : !text.isEmpty() ? text : fallback + " failed");
            return m;
        }
        if (type == AgentStreamEventType.RESULT) {
            boolean sawDelta = state.sawDelta;
            state.sawDelta = false; // reset for the next turn
            Map<String, Object> m = ui("turn_end");
            if ("interrupted".equals(str(evt, "subtype", ""))
                    || isTrue(evt.get("interrupted"))) {
                m.put("isError", false);
                m.put("interrupted", true);
                m.put("text", "⏹ interrupted");
                m.put("usage", null);
                return m;
            }
            String subtype = str(evt, "subtype", "");
            if ("input_already_accepted".equals(subtype) || "error_input_receipt".equals(subtype)) {
                boolean duplicate = "input_already_accepted".equals(subtype);
                m.put("isError", !duplicate);
                m.put("terminalNotice", true);
                m.put("text", duplicate ? "Already accepted. Nothing ran again. Check /task-history for the original outcome."
                        : "unknown".equals(evt.get("acceptance")) ? "Input acceptance unknown. Check /task-history before retrying."
                        : "Input rejected. Check the message identifier and session.");
                m.put("usage", null);
                return m;
            }
            if ("error_max_turns".equals(subtype) || "error_max_budget".equals(subtype)) {
                boolean turnBudget = "error_max_turns".equals(subtype);
                String budgetStatus = turnBudget ? "turn budget exhausted" : "cost budget exhausted";
                String result = evt.get("result") == null
                        ? "" : String.valueOf(evt.get("result"));
                m.put("isError", true);
                m.put("text", sawDelta || result.isEmpty() ? null : result);
                m.put("terminalDiagnostic", "⏹ stopped: " + budgetStatus);
                m.put("budgetStatus", budgetStatus);
                m.put("usage", evt.get("usage"));
                if (turnBudget
                        && evt.get("budget_recovery") instanceof Map<?, ?> recovery
                        && "turn_budget_exhausted".equals(recovery.get("reason"))) {
                    List<String> paths = new ArrayList<>();
                    if (recovery.get("saved_files") instanceof List<?> files) {
                        for (Object file : files.subList(0, Math.min(16, files.size()))) {
                            if (file instanceof Map<?, ?> entry && entry.get("path") instanceof String name
                                    && isWorkspaceFile(name)) {
                                paths.add(name);
                            }
                        }
                    }
                    m.put("savedDeliverables", List.copyOf(paths));
                    m.put("canPrepareContinuation", Boolean.TRUE.equals(recovery.get("can_resume")));
                }
                return m;
            }
            boolean isError = isTrue(evt.get("is_error"));
            m.put("isError", isError);
            Object text;
            if (isError) {
                String persistence = persistenceFailure(evt, subtype);
                text = persistence != null ? persistence : first(evt, "error", "result");
                if (text == null) text = "turn failed";
                String code = str(evt, "code", "");
                String streamDiagnostic = providerStreamDiagnostic(evt, code);
                String deliveryDiagnostic = unverifiedDelivery(evt);
                if (persistence == null && streamDiagnostic != null) {
                    m.put("terminalDiagnostic", streamDiagnostic);
                    text = null;
                } else if (persistence == null && deliveryDiagnostic != null) {
                    m.put("terminalDiagnostic", deliveryDiagnostic);
                    m.put("deliveryStatus", "delivery unverified");
                    text = !sawDelta && evt.get("result") instanceof String reply && !reply.isEmpty()
                            ? reply : null;
                } else if (persistence == null && "CC_AGENT_REPEATED_FILE_READ".equals(code)) {
                    m.put("terminalDiagnostic", "⚠ " + text + " [" + code + "]");
                    text = null;
                } else if (persistence == null && evt.get("failure") instanceof Map<?, ?> failure) {
                    Object stage = failure.get("stage");
                    Object request = failure.get("request_state");
                    if ("request_transport".equals(stage) && "not_sent".equals(request))
                        m.put("failureNotice", "The request did not reach the provider. Check the connection and retry.");
                    else if ("request_transport".equals(stage) && "unknown".equals(request))
                        m.put("failureNotice", "Request outcome is unknown. Review the saved session and provider usage before retrying.");
                    else if ("provider_request".equals(stage) && "response_received".equals(request))
                        m.put("failureNotice", "Provider responded with an error. Review the provider details before retrying.");
                    // Finalize streamed Markdown before rendering a subsequent request failure.
                    if (sawDelta && m.containsKey("failureNotice")
                            && evt.get("error") instanceof String error && !error.isBlank()) {
                        m.put("terminalDiagnostic", error);
                        text = null;
                    }
                }
            } else {
                // If text streamed via deltas, the final result repeats it — drop.
                text = sawDelta ? null : evt.get("result");
                if (evt.get("delivery") instanceof Map<?, ?> delivery
                        && "verified".equals(delivery.get("status"))
                        && "not_verified".equals(delivery.get("checks"))) {
                    m.put("terminalDiagnostic", "Delivery files verified. Checks are unverified.");
                }
            }
            m.put("text", text);
            m.put("usage", evt.get("usage"));
            return m;
        }
        if (type == AgentStreamEventType.APPROVAL_REQUEST) {
            Map<String, Object> m = ui("approval");
            m.put("id", evt.get("id"));
            m.put("tool", evt.get("tool"));
            m.put("command", evt.get("command"));
            m.put("risk", evt.get("risk"));
            m.put("rule", evt.get("rule"));
            m.put("reason", evt.get("reason"));
            // Preserve the exact-call digest so a structured approval can echo
            // it and the CLI can reject stale or cross-tool responses.
            m.put("binding", evt.get("binding") instanceof String
                    ? evt.get("binding") : null);
            // Reusable decisions may only echo this bounded host-side copy.
            // ConversationView never accepts capability/scope from a button.
            m.put("permissions", requestedApprovalPermissions(
                    evt.get("requested_permissions")));
            return m;
        }
        if (type == AgentStreamEventType.APPROVAL_RESOLVED) {
            Map<String, Object> m = ui("approval_done");
            m.put("id", evt.get("id"));
            m.put("approved", isTrue(evt.get("approved")));
            m.put("via", evt.get("via"));
            return m;
        }
        if (type == AgentStreamEventType.QUESTION_REQUEST) {
            // Preserve lifecycle fields for blocking/deferred native question forms.
            Map<String, Object> m = ui("question");
            m.put("id", evt.get("id"));
            m.put("sessionId", evt.get("session_id"));
            m.put("question", str(evt, "question", ""));
            m.put("options", evt.get("options") instanceof List ? evt.get("options") : null);
            m.put("multiSelect", isTrue(evt.get("multiSelect")));
            for (String key : List.of("mode", "blocking", "purpose", "contextRevision")) {
                if (evt.containsKey(key)) m.put(key, evt.get(key));
            }
            if (evt.get("binding") instanceof Map) {
                m.put("binding", evt.get("binding"));
            }
            Object metadata = evt.get("metadata");
            if (metadata instanceof Map) {
                Map<?, ?> meta = (Map<?, ?>) metadata;
                m.put("elicitation", "mcp_elicitation".equals(String.valueOf(meta.get("kind"))));
                m.put("server", meta.get("server"));
                m.put("requestedSchema", meta.get("requestedSchema"));
                if (Boolean.TRUE.equals(m.get("elicitation"))) m.put("mode", meta.get("mode") == null ? "form" : meta.get("mode"));
                m.put("elicitationId", meta.get("elicitationId"));
                m.put("url", meta.get("url"));
                m.put("urlHost", meta.get("urlHost"));
            }
            return m;
        }
        if (type == AgentStreamEventType.QUESTION_RESOLVED) {
            Map<String, Object> m = ui("info");
            m.put("text", "user-answer".equals(String.valueOf(evt.get("via")))
                    ? "✓ answered"
                    : "ask_user_question: no answer — proceeding");
            return m;
        }
        if (type == AgentStreamEventType.PLAN_UPDATE) {
            Map<String, Object> m = ui("plan");
            m.put("active", isTrue(evt.get("active")));
            m.put("state", evt.get("state"));
            m.put("plan_id", evt.get("plan_id"));
            m.put("plan_version", evt.get("plan_version"));
            m.put("previous_plan_id", evt.get("previous_plan_id"));
            m.put("items", evt.get("items") instanceof List ? evt.get("items") : new ArrayList<>());
            m.put("risk", evt.get("risk"));
            m.put("execution_lock", evt.get("execution_lock"));
            m.put("note", evt.get("note"));
            return m;
        }
        if (type == AgentStreamEventType.TOKEN_USAGE) {
            // Per-LLM-call usage mid-turn — the panel accumulates these into a
            // live token counter on the status line (turn_end still carries the
            // authoritative turn total). Same contract as the VS Code panel.
            Map<String, Object> usage = asMap(evt.get("usage"));
            if (usage == null) return null;
            Map<String, Object> m = ui("usage");
            m.put("usage", usage);
            if (evt.get("contextWindow") instanceof Number window)
                m.put("contextWindow", window);
            if (evt.get("windowSource") instanceof String source)
                m.put("windowSource", source);
            if (evt.get("source") instanceof String source)
                m.put("source", source);
            if (evt.get("attribution") != null)
                m.put("attribution", evt.get("attribution"));
            return m;
        }
        if (type == AgentStreamEventType.ITERATION_WARNING) {
            Map<String, Object> m = ui("info");
            Object msg = evt.get("message");
            m.put("text", "⚠ " + (msg instanceof String && !((String) msg).isEmpty()
                    ? msg : "approaching the iteration limit"));
            return m;
        }
        if (type == AgentStreamEventType.STREAM_RETRY) {
            // Transient API connection drop mid-stream — without this line the
            // reconnect loop is an unexplained "thinking…" stall.
            Map<String, Object> m = ui("info");
            Object msg = evt.get("message");
            String attempt = numText(evt.get("attempt"));
            m.put("text", "⚠ "
                    + (msg instanceof String && !((String) msg).isEmpty()
                            ? msg : "API connection dropped — retrying")
                    + (attempt != null ? " (attempt " + attempt + ")" : ""));
            return m;
        }
        if (type == AgentStreamEventType.ITERATION_BUDGET_EXHAUSTED) {
            Map<String, Object> m = ui("info");
            String budget = numText(evt.get("budget"));
            m.put("text", "⏹ turn budget exhausted"
                    + (budget != null ? " (" + budget + " turns)" : ""));
            return m;
        }
        if (type == AgentStreamEventType.COST_BUDGET_EXHAUSTED) {
            Map<String, Object> m = ui("info");
            String spent = usd(evt.get("spent_usd"));
            String limit = usd(evt.get("limit_usd"));
            m.put("text", "⏹ cost budget exhausted"
                    + (spent != null && limit != null
                            ? " (" + spent + " of " + limit + ")" : ""));
            return m;
        }
        if (type == AgentStreamEventType.SESSION_ERROR) {
            Map<String, Object> m = ui("error");
            Object err = evt.get("error");
            m.put("text", err == null ? "agent session error" : String.valueOf(err));
            return m;
        }
        if (type == AgentStreamEventType.RAW) {
            Map<String, Object> m = ui("info");
            m.put("text", str(evt, "text", ""));
            return m;
        }
        if (type == AgentStreamEventType.CHECKPOINT) {
            // Auto-snapshot before a mutating tool (git shadow-commit) — a terse
            // trace so /rewind has a visible anchor; VS chat-events.js twin.
            Map<String, Object> m = ui("info");
            String tool = str(evt, "tool", "");
            m.put("text", "📸 snapshot" + (tool.isEmpty() ? "" : " before " + tool));
            return m;
        }
        return null;
    }

    /**
     * Extra CLI args from settings + stored session. Empty values fall through
     * to the CLI's own config defaults; {@code resume} makes the CLI rebuild
     * that conversation so the panel survives IDE restarts with full context.
     */
    public static List<String> buildSessionArgs(
            String provider, String model, String resume) {
        List<String> args = new ArrayList<>();
        if (provider != null && !provider.trim().isEmpty()) {
            args.add("--provider");
            args.add(provider.trim());
        }
        if (model != null && !model.trim().isEmpty()) {
            args.add("--model");
            args.add(model.trim());
        }
        if (resume != null && !resume.trim().isEmpty()) {
            args.add("--resume");
            args.add(resume.trim());
        }
        return args;
    }
}
