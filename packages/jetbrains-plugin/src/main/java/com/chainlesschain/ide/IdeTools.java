package com.chainlesschain.ide;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The IDE tools (getSelection / getActiveFile / getDiagnostics /
 * getOpenEditors / openDiff), identical in name + contract to the VS Code extension so the CLI
 * sees the same `mcp__ide__*` surface regardless of editor. Each tool delegates
 * to the injected {@link EditorFacade}.
 */
public final class IdeTools {
    private IdeTools() {}

    public static List<Tool> build(EditorFacade editor) {
        return build(editor, null);
    }

    public static List<Tool> build(EditorFacade editor, SemanticTools.SemanticFacade semantics) {
        return build(editor, semantics, null);
    }

    /**
     * Build the tool set; when a {@link SemanticTools.SemanticFacade} is
     * provided (IntelliJ glue with PSI available), the semantic tools
     * (getHover / goToDefinition / findReferences / renamePreview /
     * getCallHierarchy / getSymbolInfo / getProjectModel) are exposed too —
     * same conditional-registration pattern as getTerminalOutput below.
     *
     * <p>When {@code workspaceRoots} is non-null, the path-taking tools
     * (openDiff / openMultiDiff / getDiagnostics) enforce the
     * {@link IdePathGuard} workspace boundary — agent-supplied paths outside
     * every root (traversal, UNC, other directories) are refused with the
     * tools' existing error shape (an exception the MCP server surfaces as an
     * isError result, never a transport crash). A null roots list preserves
     * the historical unguarded behavior for pure-logic test hosts.
     */
    public static List<Tool> build(EditorFacade editor, SemanticTools.SemanticFacade semantics,
                                   List<String> workspaceRoots) {
        List<Tool> tools = new ArrayList<>();

        tools.add(new BaseTool(
                "getSelection",
                "Return the active editor's current selection: file path, language, "
                        + "the selected range, and the selected text (empty selection returns "
                        + "the cursor position with no text). Returns null when no editor is active.",
                emptyObjectSchema()) {
            @Override public Object call(Map<String, Object> args) {
                Map<String, Object> sel = editor.getSelection();
                return sel == null ? null : withContext(
                        editor, sel, stringValue(sel.get("file")),
                        "getSelection");
            }
        });

        tools.add(new BaseTool(
                "getActiveFile",
                "Return the active editor's file path, language, dirty state, and "
                        + "cursor position without including selected text.",
                emptyObjectSchema()) {
            @Override public Object call(Map<String, Object> args) {
                Map<String, Object> active = editor.getActiveFile();
                return active == null ? null : withContext(
                        editor, active, stringValue(active.get("file")),
                        "getActiveFile");
            }
        });

        tools.add(new BaseTool(
                "getDiagnostics",
                "Return current diagnostics (errors/warnings from linters, type checkers, "
                        + "etc.). Optionally scope to a single file via `path`.",
                schemaWithOptionalPath()) {
            @Override public Object call(Map<String, Object> args) {
                String path = args == null ? null : (String) args.get("path");
                if (path != null && !path.isEmpty() && workspaceRoots != null) {
                    IdePathGuard.Result g = IdePathGuard.validate(path, workspaceRoots);
                    if (!g.ok) {
                        throw new IllegalArgumentException(
                                "getDiagnostics: unsafe read path rejected: " + g.reason);
                    }
                    path = g.resolved;
                }
                List<Map<String, Object>> diags = editor.getDiagnostics(path);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("diagnostics", diags == null ? new ArrayList<>() : diags);
                return withContext(
                        editor, out, path, "getDiagnostics");
            }
        });

        tools.add(new BaseTool(
                "getOpenEditors",
                "List the files currently open in editor tabs, flagging the active one.",
                emptyObjectSchema()) {
            @Override public Object call(Map<String, Object> args) {
                List<Map<String, Object>> eds = editor.getOpenEditors();
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("editors", eds == null ? new ArrayList<>() : eds);
                return withContext(
                        editor, out, null, "getOpenEditors");
            }
        });

        tools.add(new BaseTool(
                "openDiff",
                "Open a native side-by-side diff in the editor for the user to review a "
                        + "proposed change, then BLOCK until they accept or reject it. `path` is "
                        + "the target file; `modifiedText` is the proposed new content; "
                        + "`originalText` defaults to the file's current content; `operation` "
                        + "explicitly marks modify/create/delete/rename and rename requires "
                        + "`targetPath`. On accept the "
                        + "(possibly user-edited) text is written to the file. Returns "
                        + "{ outcome: 'accepted'|'rejected', path, finalText? } — this call can "
                        + "take a while, that is expected.",
                openDiffSchema()) {
            @Override public Object call(Map<String, Object> args) {
                if (args == null) args = new LinkedHashMap<>();
                Object path = args.get("path");
                Object modified = args.get("modifiedText");
                if (!(path instanceof String) || !(modified instanceof String)) {
                    throw new IllegalArgumentException("openDiff requires `path` and `modifiedText`");
                }
                String operation = args.get("operation") instanceof String
                        ? (String) args.get("operation") : "modify";
                if (!List.of("modify", "create", "delete", "rename").contains(operation)) {
                    throw new IllegalArgumentException(
                            "openDiff received unsupported operation: " + operation);
                }
                if ("rename".equals(operation)
                        && !(args.get("targetPath") instanceof String)) {
                    throw new IllegalArgumentException(
                            "openDiff operation=rename requires `targetPath`");
                }
                // Write-capable tool: the target must live inside the workspace.
                String safePath = (String) path;
                String safeTargetPath = "rename".equals(operation)
                        ? (String) args.get("targetPath") : null;
                if (workspaceRoots != null) {
                    IdePathGuard.Result g = IdePathGuard.validate(safePath, workspaceRoots);
                    if (!g.ok) {
                        throw new IllegalArgumentException(
                                "openDiff: unsafe write target rejected: " + g.reason);
                    }
                    safePath = g.resolved;
                    if (safeTargetPath != null) {
                        IdePathGuard.Result target =
                                IdePathGuard.validate(safeTargetPath, workspaceRoots);
                        if (!target.ok) {
                            throw new IllegalArgumentException(
                                    "openDiff targetPath: unsafe write target rejected: "
                                            + target.reason);
                        }
                        safeTargetPath = target.resolved;
                    }
                }
                Map<?, ?> reviewContext = args.get("reviewContext") instanceof Map
                        ? (Map<?, ?>) args.get("reviewContext") : Map.of();
                boolean requireFreshBaseline = List.of("sessionId", "turnId", "toolUseId")
                        .stream().map(reviewContext::get)
                        .anyMatch(value -> value instanceof String && !((String) value).isBlank());
                Map<String, Object> res = editor.openDiff(
                        safePath,
                        (String) modified,
                        (String) args.get("originalText"),
                        (String) args.get("title"),
                        operation,
                        safeTargetPath,
                        requireFreshBaseline);
                Map<String, Object> output = res != null
                        ? new LinkedHashMap<String, Object>(res)
                        : new LinkedHashMap<String, Object>();
                if (res == null) {
                    output.put("outcome", "rejected");
                    output.put("path", safePath);
                }
                output.put("operation", operation);
                if (safeTargetPath != null) output.put("targetPath", safeTargetPath);
                Object internalBaseline = output.remove("_auditBaselineText");
                String auditBaseline = args.get("originalText") instanceof String
                        ? (String) args.get("originalText")
                        : internalBaseline instanceof String ? (String) internalBaseline : null;
                output.put("audit", DiffReviewAudit.build(
                        safePath,
                        auditBaseline,
                        (String) modified,
                        output,
                        reviewContext,
                        "jetbrains",
                        "local-user",
                        Instant.now()));
                Map<String, Object> contextual =
                        withContext(editor, output, safePath, "openDiff");
                if (safeTargetPath == null) return contextual;
                Map<String, Object> targetContext =
                        contextMetadata(editor, safeTargetPath, "openDiff");
                if (targetContext == null) return contextual;
                Map<String, Object> withTarget =
                        new LinkedHashMap<String, Object>(contextual);
                withTarget.put("targetContext", targetContext);
                return withTarget;
            }
        });

        tools.add(new BaseTool(
                "openMultiDiff",
                "Open a native multi-file diff for a whole changeset and BLOCK until the "
                        + "user accepts all, picks a subset, or rejects. `files` is a list of "
                        + "{ path, modifiedText, originalText?, operation?, targetPath?, "
                        + "oldMode?, newMode? }; lifecycle operations are applied explicitly "
                        + "and never downgraded to text overwrites. "
                        + "Returns { outcome:'accepted'|'partial'|'rejected', written:[path…], "
                        + "count } — this call can take a while, that is expected.",
                openMultiDiffSchema()) {
            @Override public Object call(Map<String, Object> args) {
                if (args == null) args = new LinkedHashMap<>();
                Object filesObj = args.get("files");
                List<MultiDiff.FileChange> changes = new ArrayList<>();
                if (filesObj instanceof List) {
                    for (Object o : (List<?>) filesObj) {
                        if (!(o instanceof Map)) continue;
                        Map<?, ?> m = (Map<?, ?>) o;
                        Object p = m.get("path");
                        Object mod = m.get("modifiedText");
                        if (!(p instanceof String) || !(mod instanceof String)) continue;
                        String operation = m.get("operation") instanceof String
                                ? (String) m.get("operation") : "modify";
                        if (!List.of(
                                "modify", "create", "delete", "rename", "mode-change")
                                .contains(operation)) {
                            throw new IllegalArgumentException(
                                    "openMultiDiff received unsupported operation: "
                                            + operation);
                        }
                        String targetPath = "rename".equals(operation)
                                && m.get("targetPath") instanceof String
                                        ? (String) m.get("targetPath") : null;
                        if ("rename".equals(operation) && targetPath == null) {
                            throw new IllegalArgumentException(
                                    "openMultiDiff operation=rename requires `targetPath`");
                        }
                        // Write-capable tool: EVERY target must live inside the
                        // workspace — one bad path rejects the whole batch.
                        String safePath = (String) p;
                        if (workspaceRoots != null) {
                            IdePathGuard.Result g = IdePathGuard.validate(safePath, workspaceRoots);
                            if (!g.ok) {
                                throw new IllegalArgumentException(
                                        "openMultiDiff: unsafe write target rejected ("
                                                + safePath + "): " + g.reason);
                            }
                            safePath = g.resolved;
                            if (targetPath != null) {
                                IdePathGuard.Result target =
                                        IdePathGuard.validate(targetPath, workspaceRoots);
                                if (!target.ok) {
                                    throw new IllegalArgumentException(
                                            "openMultiDiff targetPath: unsafe write target rejected ("
                                                    + targetPath + "): " + target.reason);
                                }
                                targetPath = target.resolved;
                            }
                        }
                        Object orig = m.get("originalText");
                        changes.add(new MultiDiff.FileChange(
                                safePath,
                                (String) mod,
                                orig instanceof String ? (String) orig : null,
                                operation,
                                targetPath,
                                m.get("oldMode"),
                                m.get("newMode")));
                    }
                }
                if (changes.isEmpty()) {
                    throw new IllegalArgumentException(
                            "openMultiDiff requires a non-empty `files` array of { path, modifiedText }");
                }
                Map<String, Object> res = editor.openMultiDiff(changes, (String) args.get("title"));
                Map<String, Object> output = res;
                if (output == null) {
                    output = new LinkedHashMap<>();
                    output.put("outcome", "rejected");
                }
                return withMultiFileContexts(
                        editor, output, changes, "openMultiDiff");
            }
        });

        // Deterministic, fixed-budget Context Center. The host is re-read on
        // every call; pin/remove/refresh lists are request-local user intent.
        if (editor.supportsContextCenter()) {
            tools.add(new BaseTool(
                    "getContextCenter",
                    "Return cc-context-center/v1 chips for the live IDE context. "
                            + "Each chip explains source, freshness, range, token "
                            + "allocation and why it was included, trimmed, removed, "
                            + "or excluded. pinnedIds/removedIds/refreshedIds reproduce "
                            + "an explicit selection under one fixed token budget.",
                    contextCenterSchema()) {
                @Override public Object call(Map<String, Object> args) {
                    Map<String, Object> preferences = ContextCenter.normalizePreferences(
                            editor.getContextCenterPreferences());
                    boolean hasBudget = args != null
                            && args.containsKey("budgetTokens");
                    int budget = ((Number) preferences.get("tokenBudget")).intValue();
                    Object raw = hasBudget ? args.get("budgetTokens") : null;
                    if (raw instanceof Number) {
                        double value = ((Number) raw).doubleValue();
                        if (Double.isFinite(value) && Math.rint(value) == value
                                && value >= Integer.MIN_VALUE
                                && value <= Integer.MAX_VALUE) {
                            budget = (int) value;
                        }
                    }
                    List<Map<String, Object>> candidates =
                            editor.getContextCandidates();
                    if (candidates == null) {
                        throw new IllegalStateException(
                                "getContextCenter: host returned an invalid candidate set");
                    }
                    Map<String, Object> metadata = contextMetadata(
                            editor, null, "getContextCenter");
                    String workspaceId = metadata == null
                            ? null : stringValue(metadata.get("workspaceId"));
                    return ContextCenter.build(
                            workspaceId, candidates, budget,
                            args != null && args.containsKey("pinnedIds")
                                    ? stringListArg(args, "pinnedIds")
                                    : stringListArg(preferences, "pinnedIds"),
                            args != null && args.containsKey("removedIds")
                                    ? stringListArg(args, "removedIds")
                                    : stringListArg(preferences, "removedIds"),
                            stringListArg(args, "refreshedIds"));
                }
            });
        }

        // Conditional: recent terminal output. Only exposed when the facade
        // supports it (terminal plugin present) — VS Code twin gates the same
        // way on shell integration.
        if (editor.supportsTerminalOutput()) {
            tools.add(new BaseTool(
                    "getTerminalOutput",
                    "Return recent output from the editor's integrated terminal tabs — "
                            + "so you can see what the user just ran and how it failed, "
                            + "without asking them to paste it. Each entry is one terminal "
                            + "tab's buffer tail. `limit` caps how many terminals to return "
                            + "(default 3). Empty if no terminal is open.",
                    schemaWithOptionalLimit()) {
                @Override public Object call(Map<String, Object> args) {
                    int limit = 3;
                    Object raw = args == null ? null : args.get("limit");
                    if (raw instanceof Number && ((Number) raw).intValue() > 0) {
                        limit = ((Number) raw).intValue();
                    }
                    Map<String, Object> res = editor.getTerminalOutput(limit);
                    if (res != null && res.get("terminals") instanceof List) return res;
                    Map<String, Object> empty = new LinkedHashMap<>();
                    empty.put("terminals", new ArrayList<>());
                    return empty;
                }
            });
        }

        // Conditional: App Preview dev-server state (VS Code twin gates the
        // same way on facade support).
        if (editor.supportsPreviewState()) {
            tools.add(new BaseTool(
                    "getPreviewState",
                    "Return the App Preview dev server's state: whether it is running, "
                            + "its served URL, the npm script, the last exit code and the "
                            + "recent server output (build/runtime errors included) — so you "
                            + "can diagnose the preview without asking the user to paste the "
                            + "terminal. Fetch the URL yourself if you need the page content.",
                    emptyObjectSchema()) {
                @Override public Object call(Map<String, Object> args) {
                    Map<String, Object> res = editor.getPreviewState();
                    if (res != null) return res;
                    Map<String, Object> empty = new LinkedHashMap<>();
                    empty.put("running", Boolean.FALSE);
                    empty.put("url", null);
                    empty.put("script", null);
                    empty.put("exitCode", null);
                    empty.put("output", "");
                    return empty;
                }
            });
        }

        // Conditional IDE-native quality context. The facade owns host API
        // adaptation and bounding; this layer owns capability gating, workspace
        // path protection, and the Context v2 freshness envelope.
        if (editor.supportsTestResults()) {
            tools.add(new BaseTool(
                    "getTestResults",
                    "Return a bounded snapshot of recent IDE test runs and their final "
                            + "states using cc-ide-quality/v1. Source locations are included "
                            + "when the host test framework provides them.",
                    qualityLimitSchema()) {
                @Override public Object call(Map<String, Object> args) {
                    int limit = 5;
                    Object raw = args == null ? null : args.get("limit");
                    if (raw instanceof Number) {
                        limit = Math.max(1, Math.min(
                                20, ((Number) raw).intValue()));
                    }
                    Map<String, Object> res = editor.getTestResults(limit);
                    if (res == null) {
                        res = new LinkedHashMap<String, Object>();
                        res.put("schema", "cc-ide-quality/v1");
                        res.put("kind", "test-results");
                        res.put("available", Boolean.FALSE);
                        res.put("runs", new ArrayList<Map<String, Object>>());
                    }
                    return withContext(
                            editor, res, null, "getTestResults");
                }
            });
        }

        if (editor.supportsCoverage()) {
            tools.add(new BaseTool(
                    "getCoverage",
                    "Return the latest IDE coverage snapshot using cc-ide-quality/v1. "
                            + "Optionally scope to one workspace file.",
                    schemaWithOptionalPath()) {
                @Override public Object call(Map<String, Object> args) {
                    String path = args == null
                            ? null : stringValue(args.get("path"));
                    if (path != null && !path.isEmpty()
                            && workspaceRoots != null) {
                        IdePathGuard.Result guard =
                                IdePathGuard.validate(path, workspaceRoots);
                        if (!guard.ok) {
                            throw new IllegalArgumentException(
                                    "getCoverage: unsafe read path rejected: "
                                            + guard.reason);
                        }
                        path = guard.resolved;
                    }
                    Map<String, Object> res = editor.getCoverage(path);
                    if (res == null) {
                        res = new LinkedHashMap<String, Object>();
                        res.put("schema", "cc-ide-quality/v1");
                        res.put("kind", "coverage");
                        res.put("available", Boolean.FALSE);
                        res.put("files", new ArrayList<Map<String, Object>>());
                    }
                    return withContext(
                            editor, res, path, "getCoverage");
                }
            });
        }

        if (editor.supportsDebugState()) {
            tools.add(new BaseTool(
                    "getDebugState",
                    "Return the current IDE debugger session, selected frame, and bounded "
                            + "breakpoint locations. Launch arguments, environment variables, "
                            + "expressions, and credential-bearing fields are omitted.",
                    emptyObjectSchema()) {
                @Override public Object call(Map<String, Object> args) {
                    Map<String, Object> res = editor.getDebugState();
                    if (res == null) {
                        res = new LinkedHashMap<String, Object>();
                        res.put("schema", "cc-ide-quality/v1");
                        res.put("kind", "debug-state");
                        res.put("available", Boolean.FALSE);
                        res.put("session", null);
                        res.put("breakpoints",
                                new ArrayList<Map<String, Object>>());
                    }
                    return withContext(
                            editor, res, null, "getDebugState");
                }
            });
        }

        // Conditional: PSI-backed semantic tools (hover / definition / references /
        // rename preview / call hierarchy / symbol info / project model). Only
        // exposed when the IntelliJ glue supplies a SemanticFacade — the pure
        // interop tests and non-PSI hosts simply don't advertise them.
        if (semantics != null) {
            tools.addAll(SemanticTools.build(semantics, editor));
        }

        return tools;
    }

    private static String stringValue(Object value) {
        return value instanceof String ? (String) value : null;
    }

    private static Map<String, Object> withContext(
            EditorFacade editor,
            Map<String, Object> payload,
            String file,
            String tool) {
        Map<String, Object> context =
                contextMetadata(editor, file, tool);
        if (context == null) return payload;
        Map<String, Object> out =
                new LinkedHashMap<String, Object>(payload);
        out.put("context", context);
        return out;
    }

    private static Map<String, Object> contextMetadata(
            EditorFacade editor,
            String file,
            String tool) {
        try {
            return editor.getContextMetadata(file, tool);
        } catch (RuntimeException unavailable) {
            return null;
        }
    }

    private static Map<String, Object> withMultiFileContexts(
            EditorFacade editor,
            Map<String, Object> payload,
            List<MultiDiff.FileChange> files,
            String tool) {
        Map<String, Object> result =
                withContext(editor, payload, null, tool);
        List<Map<String, Object>> documents = new ArrayList<>();
        for (MultiDiff.FileChange file : files) {
            Map<String, Object> context =
                    contextMetadata(editor, file.path, tool);
            Map<String, Object> targetContext =
                    file.targetPath == null
                            ? null
                            : contextMetadata(
                                    editor, file.targetPath, tool);
            if (context == null && targetContext == null) continue;
            Map<String, Object> record = new LinkedHashMap<>();
            record.put("path", file.path);
            record.put("operation", file.operation);
            if (context != null) record.put("context", context);
            if (file.targetPath != null) {
                record.put("targetPath", file.targetPath);
            }
            if (targetContext != null) {
                record.put("targetContext", targetContext);
            }
            documents.add(record);
        }
        if (documents.isEmpty()) return result;
        Map<String, Object> out =
                new LinkedHashMap<String, Object>(result);
        out.put("documentContexts", documents);
        return out;
    }

    private static Map<String, Object> schemaWithOptionalLimit() {
        Map<String, Object> limit = new LinkedHashMap<>();
        limit.put("type", "number");
        limit.put("description", "How many recent terminals to return (default 3).");
        Map<String, Object> props = new LinkedHashMap<>();
        props.put("limit", limit);
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("type", "object");
        s.put("properties", props);
        return s;
    }

    private static Map<String, Object> contextCenterSchema() {
        Map<String, Object> props = new LinkedHashMap<>();
        props.put("budgetTokens", Map.of(
                "type", "number",
                "description", "Fixed content budget (default 4096, maximum 32768)."));
        Map<String, Object> ids = new LinkedHashMap<>();
        ids.put("type", "array");
        ids.put("items", Map.of("type", "string"));
        props.put("pinnedIds", ids);
        props.put("removedIds", new LinkedHashMap<String, Object>(ids));
        props.put("refreshedIds", new LinkedHashMap<String, Object>(ids));
        Map<String, Object> schema = new LinkedHashMap<>();
        schema.put("type", "object");
        schema.put("properties", props);
        return schema;
    }

    private static List<String> stringListArg(
            Map<String, Object> args, String key) {
        List<String> out = new ArrayList<String>();
        Object value = args == null ? null : args.get(key);
        if (!(value instanceof List)) return out;
        for (Object item : (List<?>) value) {
            if (item instanceof String) out.add((String) item);
            if (out.size() >= 64) break;
        }
        return out;
    }

    private static Map<String, Object> qualityLimitSchema() {
        Map<String, Object> limit = new LinkedHashMap<>();
        limit.put("type", "number");
        limit.put("description",
                "Maximum recent runs to return (default 5, maximum 20).");
        Map<String, Object> props = new LinkedHashMap<>();
        props.put("limit", limit);
        Map<String, Object> schema = new LinkedHashMap<>();
        schema.put("type", "object");
        schema.put("properties", props);
        return schema;
    }

    private static Map<String, Object> openMultiDiffSchema() {
        Map<String, Object> fileProps = new LinkedHashMap<>();
        fileProps.put("path", strProp("Absolute path of the file."));
        fileProps.put("modifiedText", strProp("Proposed new content for this file."));
        fileProps.put("originalText", strProp("Original content; defaults to the file on disk."));
        Map<String, Object> operation = strProp("Filesystem intent; defaults to modify.");
        operation.put("enum", new ArrayList<>(Arrays.asList(
                "modify", "create", "delete", "rename", "mode-change")));
        fileProps.put("operation", operation);
        fileProps.put("targetPath", strProp("Destination for operation=rename."));
        fileProps.put("oldMode", strOrNumberProp(
                "Previous POSIX mode for operation=mode-change."));
        fileProps.put("newMode", strOrNumberProp(
                "New POSIX mode for operation=mode-change."));
        Map<String, Object> fileItem = new LinkedHashMap<>();
        fileItem.put("type", "object");
        fileItem.put("properties", fileProps);
        fileItem.put("required", new ArrayList<>(Arrays.asList("path", "modifiedText")));

        Map<String, Object> filesProp = new LinkedHashMap<>();
        filesProp.put("type", "array");
        filesProp.put("items", fileItem);
        filesProp.put("description", "The changeset: one entry per file.");

        Map<String, Object> props = new LinkedHashMap<>();
        props.put("files", filesProp);
        props.put("title", strProp("Review dialog title (optional)."));
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("type", "object");
        s.put("properties", props);
        s.put("required", new ArrayList<>(Arrays.asList("files")));
        return s;
    }

    private static Map<String, Object> strOrNumberProp(String description) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("type", new ArrayList<>(Arrays.asList("string", "number")));
        p.put("description", description);
        return p;
    }

    private static Map<String, Object> emptyObjectSchema() {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("type", "object");
        s.put("properties", new LinkedHashMap<>());
        return s;
    }

    private static Map<String, Object> schemaWithOptionalPath() {
        Map<String, Object> props = new LinkedHashMap<>();
        props.put("path", strProp("Absolute file path to scope diagnostics to (optional)."));
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("type", "object");
        s.put("properties", props);
        return s;
    }

    private static Map<String, Object> openDiffSchema() {
        Map<String, Object> props = new LinkedHashMap<>();
        props.put("path", strProp("Absolute path of the file to diff."));
        props.put("modifiedText", strProp("Proposed new file content (right-hand side)."));
        props.put("originalText", strProp("Original content; defaults to the file on disk."));
        props.put("title", strProp("Diff tab title (optional)."));
        Map<String, Object> operation = strProp(
                "Filesystem intent; defaults to modify. rename requires targetPath.");
        operation.put("enum",
                new ArrayList<>(Arrays.asList("modify", "create", "delete", "rename")));
        props.put("operation", operation);
        props.put("targetPath", strProp("Destination path for operation=rename."));
        Map<String, Object> reviewContextProps = new LinkedHashMap<>();
        reviewContextProps.put("sessionId", strProp("CLI session id."));
        reviewContextProps.put("turnId", strProp("Agent turn id."));
        reviewContextProps.put("toolUseId", strProp("Provider tool-use id."));
        Map<String, Object> reviewContext = new LinkedHashMap<>();
        reviewContext.put("type", "object");
        reviewContext.put("properties", reviewContextProps);
        reviewContext.put("additionalProperties", false);
        props.put("reviewContext", reviewContext);
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("type", "object");
        s.put("properties", props);
        s.put("required", new ArrayList<>(Arrays.asList("path", "modifiedText")));
        return s;
    }

    private static Map<String, Object> strProp(String desc) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("type", "string");
        p.put("description", desc);
        return p;
    }

    /** A Tool with name/description/schema fixed; subclasses implement call(). */
    abstract static class BaseTool implements Tool {
        private final String name;
        private final String description;
        private final Map<String, Object> schema;

        BaseTool(String name, String description, Map<String, Object> schema) {
            this.name = name;
            this.description = description;
            this.schema = schema;
        }

        @Override public String name() { return name; }
        @Override public String description() { return description; }
        @Override public Map<String, Object> inputSchema() { return schema; }
    }
}
