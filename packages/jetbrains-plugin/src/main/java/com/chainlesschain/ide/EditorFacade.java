package com.chainlesschain.ide;

import java.util.List;
import java.util.Map;

/**
 * The small editor surface the IDE tools need. Implemented for IntelliJ by
 * {@code com.chainlesschain.ide.intellij.IntellijEditorFacade} (SDK-bound) and
 * by fakes in tests. Keeping the tools against this interface lets the protocol
 * layer compile + run without the IntelliJ SDK.
 */
public interface EditorFacade {

    /**
     * Optional additive {@code cc-ide-context/v2} metadata for a read result.
     * Legacy/fake facades return null and preserve their historical payload.
     */
    default Map<String, Object> getContextMetadata(
            String file, String tool) {
        return null;
    }

    /** { file, languageId, selection:{start,end}, text } or null when no editor. */
    Map<String, Object> getSelection();

    /** { file, languageId, isDirty, cursor:{line,character} } or null when no editor. */
    default Map<String, Object> getActiveFile() {
        Map<String, Object> sel = getSelection();
        if (sel == null) return null;
        Map<String, Object> out = new java.util.LinkedHashMap<String, Object>();
        out.put("file", sel.get("file"));
        out.put("languageId", sel.get("languageId"));
        Object range = sel.get("selection");
        Object cursor = null;
        if (range instanceof Map) cursor = ((Map<?, ?>) range).get("start");
        out.put("cursor", cursor);
        return out;
    }

    /** Whether the host can gather a unified Context Center projection. */
    default boolean supportsContextCenter() {
        return false;
    }

    /**
     * Live host candidates consumed by {@code cc-context-center/v1}. Content
     * bounding and deterministic token allocation are owned by
     * {@link ContextCenter}, not by callers of this facade.
     */
    default List<Map<String, Object>> getContextCandidates() {
        return new java.util.ArrayList<Map<String, Object>>();
    }

    /** Workspace-scoped pin/remove/budget intent persisted by the IDE host. */
    default Map<String, Object> getContextCenterPreferences() {
        return new java.util.LinkedHashMap<String, Object>();
    }

    /** [{ file, severity, message, line, character, source? }], optionally scoped. */
    List<Map<String, Object>> getDiagnostics(String path);

    /** [{ file, active, languageId? }]. */
    List<Map<String, Object>> getOpenEditors();

    /**
     * Open a native diff for review and BLOCK until the user accepts/rejects.
     * @return { outcome:"accepted"|"rejected", path, finalText? }
     */
    Map<String, Object> openDiff(String path, String modifiedText, String originalText, String title);

    /**
     * Lifecycle-aware Diff Review. Legacy facades keep source compatibility;
     * modify/create delegate to the original method while delete/rename fail
     * closed until the real host explicitly implements them.
     */
    default Map<String, Object> openDiff(
            String path,
            String modifiedText,
            String originalText,
            String title,
            String operation,
            String targetPath) {
        if ("delete".equals(operation) || "rename".equals(operation)) {
            Map<String, Object> r = new java.util.LinkedHashMap<String, Object>();
            r.put("outcome", "rejected");
            r.put("path", path);
            r.put("operation", operation);
            r.put("targetPath", targetPath);
            r.put("reason", "editor facade does not support lifecycle diff operations");
            return r;
        }
        return openDiff(path, modifiedText, originalText, title);
    }

    default Map<String, Object> openDiff(
            String path,
            String modifiedText,
            String originalText,
            String title,
            String operation,
            String targetPath,
            boolean requireFreshBaseline) {
        return openDiff(path, modifiedText, originalText, title, operation, targetPath);
    }

    /**
     * §4: open a native multi-file diff for a changeset and BLOCK until the user
     * decides — accept all, pick a subset, or reject. Chosen files are written.
     * Default impl rejects (so non-IntelliJ fakes need not implement it).
     * @return { outcome:"accepted"|"partial"|"rejected", written:[path…], count }
     */
    default Map<String, Object> openMultiDiff(List<MultiDiff.FileChange> files, String title) {
        Map<String, Object> r = new java.util.LinkedHashMap<String, Object>();
        r.put("outcome", "rejected");
        r.put("written", new java.util.ArrayList<String>());
        r.put("count", 0);
        return r;
    }

    /** Whether {@link #getTerminalOutput(int)} is wired — gates the tool's exposure. */
    default boolean supportsTerminalOutput() {
        return false;
    }

    /** Whether {@link #getPreviewState()} is wired — gates the tool's exposure. */
    default boolean supportsPreviewState() {
        return false;
    }

    /** Whether recent IDE-native test results are available. */
    default boolean supportsTestResults() {
        return false;
    }

    /** Bounded {@code cc-ide-quality/v1} test-result snapshot. */
    default Map<String, Object> getTestResults(int limit) {
        Map<String, Object> out = new java.util.LinkedHashMap<String, Object>();
        out.put("schema", "cc-ide-quality/v1");
        out.put("kind", "test-results");
        out.put("available", Boolean.FALSE);
        out.put("runs", new java.util.ArrayList<Map<String, Object>>());
        return out;
    }

    /** Whether the host can inspect its latest coverage suite. */
    default boolean supportsCoverage() {
        return false;
    }

    /** Bounded {@code cc-ide-quality/v1} coverage snapshot. */
    default Map<String, Object> getCoverage(String path) {
        Map<String, Object> out = new java.util.LinkedHashMap<String, Object>();
        out.put("schema", "cc-ide-quality/v1");
        out.put("kind", "coverage");
        out.put("available", Boolean.FALSE);
        out.put("files", new java.util.ArrayList<Map<String, Object>>());
        return out;
    }

    /** Whether the host can inspect debugger state. */
    default boolean supportsDebugState() {
        return false;
    }

    /** Secret-free {@code cc-ide-quality/v1} debugger snapshot. */
    default Map<String, Object> getDebugState() {
        Map<String, Object> out = new java.util.LinkedHashMap<String, Object>();
        out.put("schema", "cc-ide-quality/v1");
        out.put("kind", "debug-state");
        out.put("available", Boolean.FALSE);
        out.put("session", null);
        out.put("breakpoints", new java.util.ArrayList<Map<String, Object>>());
        return out;
    }

    /**
     * App Preview dev-server state: running flag, detected URL, npm script,
     * last exit code, and the recent server output tail. Page-side state
     * (DOM/console/network/screenshot) needs a real browser connector and is
     * intentionally not part of this contract.
     * @return { running, url, script, exitCode, output }
     */
    default Map<String, Object> getPreviewState() {
        Map<String, Object> out = new java.util.LinkedHashMap<String, Object>();
        out.put("running", Boolean.FALSE);
        out.put("url", null);
        out.put("script", null);
        out.put("exitCode", null);
        out.put("output", "");
        return out;
    }

    /**
     * Recent integrated-terminal context: the buffer tail of up to {@code limit}
     * terminal tabs. Same field names as the VS Code twin's per-command records
     * ({ terminal, command, exitCode, output }) — here command/exitCode stay
     * null and `output` is the buffer tail (the JetBrains terminal has no
     * per-command shell integration API). Empty list when no terminal is open.
     * @return { terminals: [{ terminal, command, exitCode, output }] }
     */
    default Map<String, Object> getTerminalOutput(int limit) {
        Map<String, Object> out = new java.util.LinkedHashMap<String, Object>();
        out.put("terminals", new java.util.ArrayList<Map<String, Object>>());
        return out;
    }
}
