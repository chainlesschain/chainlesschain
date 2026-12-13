package com.chainlesschain.ide.intellij;

import com.chainlesschain.ide.DiffApplyGuard;
import com.chainlesschain.ide.DiffHunks;
import com.chainlesschain.ide.EditorFacade;
import com.chainlesschain.ide.AgentChatSession;
import com.chainlesschain.ide.ContextExternalSources;
import com.chainlesschain.ide.DiagnosticsSnapshotScheduler;
import com.chainlesschain.ide.IdeContextV2;
import com.chainlesschain.ide.MiniJson;
import com.chainlesschain.ide.MultiDiff;
import com.chainlesschain.ide.ReviewNote;
import com.intellij.diff.DiffContentFactory;
import com.intellij.diff.DiffDialogHints;
import com.intellij.diff.DiffManager;
import com.intellij.diff.chains.SimpleDiffRequestChain;
import com.intellij.diff.contents.DocumentContent;
import com.intellij.diff.requests.DiffRequest;
import com.intellij.diff.requests.SimpleDiffRequest;
import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.application.ReadAction;
import com.intellij.openapi.command.WriteCommandAction;
import com.intellij.openapi.editor.Document;
import com.intellij.openapi.editor.Editor;
import com.intellij.openapi.editor.SelectionModel;
import com.intellij.openapi.editor.markup.RangeHighlighter;
import com.intellij.openapi.fileEditor.FileDocumentManager;
import com.intellij.openapi.fileEditor.FileEditor;
import com.intellij.openapi.fileEditor.FileEditorManager;
import com.intellij.openapi.fileEditor.TextEditor;
import com.intellij.openapi.editor.impl.DocumentMarkupModel;
import com.intellij.codeInsight.daemon.impl.HighlightInfo;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.ui.DialogWrapper;
import com.intellij.openapi.ui.Messages;
import com.intellij.openapi.vfs.VirtualFile;
import com.intellij.openapi.vfs.LocalFileSystem;
import com.intellij.openapi.vcs.changes.Change;
import com.intellij.openapi.vcs.changes.ChangeListManager;
import com.intellij.openapi.vcs.changes.ContentRevision;
import com.intellij.codeInsight.daemon.DaemonCodeAnalyzer;
import com.intellij.util.messages.MessageBusConnection;

import javax.swing.BoxLayout;
import javax.swing.JCheckBox;
import javax.swing.JComponent;
import javax.swing.JPanel;
import javax.swing.JScrollPane;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.PosixFilePermission;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

/**
 * IntelliJ implementation of {@link EditorFacade}. SDK-bound: requires the
 * IntelliJ Platform to compile/run (not available on the CI/dev box that built
 * the rest of this plugin — the protocol layer is verified separately via the
 * cross-language interop probe). All editor reads/writes are marshalled onto
 * the correct threads (read action / EDT + write command).
 */
public final class IntellijEditorFacade implements EditorFacade, AutoCloseable {

    private static final int MAX_CONTEXT_SOURCE_BYTES = 64 * 1024;
    private static final int MAX_MEMORY_FILES = 20;
    private static final long MCP_RESOURCE_CACHE_MS = 30_000L;

    private final Project project;
    private final DiagnosticsSnapshotScheduler diagnosticsScheduler;
    private final MessageBusConnection diagnosticsConnection;
    private final Object mcpResourceLock = new Object();
    private List<Map<String, Object>> cachedMcpResourceCandidates = List.of();
    private long mcpResourceExpiresAt = 0L;

    public IntellijEditorFacade(Project project) {
        this.project = project;
        this.diagnosticsScheduler = new DiagnosticsSnapshotScheduler();
        this.diagnosticsConnection = project.getMessageBus().connect();
        this.diagnosticsConnection.subscribe(
                DaemonCodeAnalyzer.DAEMON_EVENT_TOPIC,
                new DaemonCodeAnalyzer.DaemonListener() {
                    @Override
                    public void daemonFinished(
                            Collection<? extends FileEditor> fileEditors) {
                        scheduleDiagnostics(fileEditors, false);
                    }
                });
        scheduleOpenDiagnostics(true);
    }

    @Override
    public Map<String, Object> getContextMetadata(
            String file, String tool) {
        return ApplicationManager.getApplication().runReadAction(
                (com.intellij.openapi.util.Computable<Map<String, Object>>) () -> {
                    VirtualFile vf = null;
                    Document doc = null;
                    if (file != null && !file.isEmpty()) {
                        for (VirtualFile open :
                                FileEditorManager.getInstance(project).getOpenFiles()) {
                            if (samePath(file, open.getPath())) {
                                vf = open;
                                break;
                            }
                        }
                        if (vf == null) {
                            vf = LocalFileSystem.getInstance().findFileByPath(
                                    file.replace('\\', '/'));
                        }
                        if (vf != null) {
                            doc = FileDocumentManager.getInstance().getDocument(vf);
                        }
                    } else if ("getSelection".equals(tool)
                            || "getActiveFile".equals(tool)) {
                        Editor active = FileEditorManager.getInstance(project)
                                .getSelectedTextEditor();
                        if (active != null) {
                            doc = active.getDocument();
                            vf = FileDocumentManager.getInstance().getFile(doc);
                        }
                    }
                    String base = project.getBasePath();
                    List<String> roots = base == null
                            ? java.util.Collections.<String>emptyList()
                            : java.util.Collections.singletonList(base);
                    return IdeContextV2.build(
                            roots,
                            vf == null ? null : vf.getUrl(),
                            doc == null ? null : Long.valueOf(
                                    doc.getModificationStamp()),
                            vf == null || doc == null
                                    ? null
                                    : Boolean.valueOf(
                                            FileDocumentManager.getInstance()
                                                    .isFileModified(vf)),
                            "jetbrains-project-policy",
                            doc == null ? "live-host" : "live-buffer",
                            System.currentTimeMillis());
                });
    }

    /** VirtualFile.getPath() is always forward-slashed; the agent sends OS-native
     *  paths (backslashes, arbitrary drive-letter case on Windows). A raw
     *  String.equals therefore never matches on Windows and getDiagnostics would
     *  silently return an empty list for a targeted file. */
    private static boolean samePath(String a, String b) {
        if (a == null || b == null) return false;
        String na = a.replace('\\', '/');
        String nb = b.replace('\\', '/');
        return java.io.File.separatorChar == '\\' ? na.equalsIgnoreCase(nb) : na.equals(nb);
    }

    @Override
    public Map<String, Object> getSelection() {
        return ApplicationManager.getApplication().runReadAction((com.intellij.openapi.util.Computable<Map<String, Object>>) () -> {
            Editor editor = FileEditorManager.getInstance(project).getSelectedTextEditor();
            if (editor == null) return null;
            Document doc = editor.getDocument();
            VirtualFile vf = FileDocumentManager.getInstance().getFile(doc);
            SelectionModel sel = editor.getSelectionModel();
            int start = sel.getSelectionStart();
            int end = sel.getSelectionEnd();
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("file", vf == null ? null : vf.getPath());
            out.put("languageId", vf == null ? null : vf.getFileType().getName());
            out.put("selection", range(doc, start, end));
            out.put("text", sel.getSelectedText() == null ? "" : sel.getSelectedText());
            return out;
        });
    }

    @Override
    public Map<String, Object> getActiveFile() {
        return ApplicationManager.getApplication().runReadAction((com.intellij.openapi.util.Computable<Map<String, Object>>) () -> {
            Editor editor = FileEditorManager.getInstance(project).getSelectedTextEditor();
            if (editor == null) return null;
            Document doc = editor.getDocument();
            VirtualFile vf = FileDocumentManager.getInstance().getFile(doc);
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("file", vf == null ? null : vf.getPath());
            out.put("languageId", vf == null ? null : vf.getFileType().getName());
            out.put("isDirty", vf != null && FileDocumentManager.getInstance().isFileModified(vf));
            out.put("cursor", pos(doc, editor.getCaretModel().getOffset()));
            return out;
        });
    }

    @Override
    public boolean supportsContextCenter() {
        return true;
    }

    @Override
    public Map<String, Object> getContextCenterPreferences() {
        return ContextCenterPersistence.load(project);
    }

    @Override
    public List<Map<String, Object>> getContextCandidates() {
        String capturedAt = java.time.Instant.now().toString();
        List<Map<String, Object>> candidates = new ArrayList<>();
        try {
            Map<String, Object> selection = getSelection();
            if (selection != null && selection.get("text") instanceof String
                    && !((String) selection.get("text")).isEmpty()) {
                addContextCandidate(
                        candidates, "selection", "Editor selection",
                        "jetbrains.selection",
                        String.valueOf(selection.get("file")) + ":"
                                + MiniJson.stringify(selection.get("selection")),
                        (String) selection.get("text"),
                        selection.get("selection"), "live-buffer",
                        "explicit editor selection", capturedAt);
            }
        } catch (Throwable ignored) {
            // Per-source failure tolerance: keep gathering other chips.
        }
        try {
            Map<String, Object> active = getActiveFile();
            if (active != null && active.get("file") != null) {
                String content = String.valueOf(active.get("file"))
                        + "\nlanguage=" + String.valueOf(active.get("languageId"))
                        + "\ndirty=" + Boolean.TRUE.equals(active.get("isDirty"))
                        + "\ncursor=" + MiniJson.stringify(active.get("cursor"));
                Map<String, Object> range = new LinkedHashMap<>();
                range.put("cursor", active.get("cursor"));
                addContextCandidate(
                        candidates, "active-file", "Active file",
                        "jetbrains.active-editor",
                        String.valueOf(active.get("file")), content,
                        range, "live-buffer", "active editor", capturedAt);
            }
        } catch (Throwable ignored) {
            // Continue with other sources.
        }
        try {
            List<Map<String, Object>> editors = getOpenEditors();
            if (editors != null && !editors.isEmpty()) {
                StringBuilder content = new StringBuilder();
                for (Map<String, Object> editor : editors) {
                    if (content.length() > 0) content.append('\n');
                    if (Boolean.TRUE.equals(editor.get("active"))) content.append("* ");
                    content.append(String.valueOf(editor.get("file")));
                    if (Boolean.TRUE.equals(editor.get("isDirty"))) {
                        content.append(" [dirty]");
                    }
                }
                addContextCandidate(
                        candidates, "open-tabs", "Open tabs",
                        "jetbrains.file-editor-manager", "workspace-open-tabs",
                        content.toString(), null, "live-host",
                        "open editor inventory", capturedAt);
            }
        } catch (Throwable ignored) {
            // Continue with other sources.
        }
        try {
            DiagnosticsSnapshotScheduler.Snapshot diagnostics =
                    stableDiagnosticsSnapshot();
            if (diagnostics.summary.get("total") > 0L) {
                addContextCandidate(
                        candidates, "diagnostics", "Diagnostics",
                        "jetbrains.daemon-event-topic", "workspace-diagnostics",
                        DiagnosticsSnapshotScheduler.contextText(diagnostics),
                        null, "stable-snapshot",
                        "stable diagnostics snapshot is available", capturedAt);
            }
        } catch (Throwable ignored) {
            // Continue with other sources.
        }
        try {
            Map<String, Object> terminal = getTerminalOutput(3);
            Object terminals = terminal == null ? null : terminal.get("terminals");
            if (terminals instanceof List && !((List<?>) terminals).isEmpty()) {
                addContextCandidate(
                        candidates, "terminal-selection", "Recent terminal output",
                        "jetbrains-terminal-buffer", "recent-terminals",
                        MiniJson.stringify(terminals), null, "live-host",
                        "recent integrated-terminal evidence", capturedAt);
            }
        } catch (Throwable ignored) {
            // Continue with other sources.
        }
        try {
            Map<String, Object> tests = getTestResults(5);
            Object runs = tests == null ? null : tests.get("runs");
            if (Boolean.TRUE.equals(tests == null ? null : tests.get("available"))
                    || runs instanceof List && !((List<?>) runs).isEmpty()) {
                addContextCandidate(
                        candidates, "test-debug", "Recent test results",
                        tests.get("source") == null
                                ? "jetbrains-test-runner"
                                : String.valueOf(tests.get("source")),
                        "recent-tests", MiniJson.stringify(tests), null,
                        "live-host", "recent IDE test evidence", capturedAt);
            }
        } catch (Throwable ignored) {
            // Continue with other sources.
        }
        try {
            Map<String, Object> debug = getDebugState();
            Object breakpoints = debug == null ? null : debug.get("breakpoints");
            if (debug != null && (debug.get("session") != null
                    || breakpoints instanceof List
                            && !((List<?>) breakpoints).isEmpty())) {
                addContextCandidate(
                        candidates, "test-debug", "Debugger state",
                        debug.get("source") == null
                                ? "jetbrains-debugger"
                                : String.valueOf(debug.get("source")),
                        "debug-state", MiniJson.stringify(debug), null,
                        "live-host", "active debugger or breakpoint evidence",
                        capturedAt);
            }
        } catch (Throwable ignored) {
            // Continue with other sources.
        }
        try {
            Map<String, Object> preview = getPreviewState();
            if (preview != null && (Boolean.TRUE.equals(preview.get("running"))
                    || preview.get("url") != null
                    || preview.get("output") instanceof String
                            && !((String) preview.get("output")).isEmpty())) {
                addContextCandidate(
                        candidates, "preview-evidence", "Preview evidence",
                        "jetbrains-app-preview", "app-preview",
                        MiniJson.stringify(preview), null, "live-host",
                        "active preview or recent preview output", capturedAt);
            }
        } catch (Throwable ignored) {
            // Continue with other sources.
        }
        try {
            addGitDiffCandidate(candidates, capturedAt);
        } catch (Throwable ignored) {
            // Version-control integration is optional.
        }
        try {
            addMemoryCandidates(candidates, capturedAt);
        } catch (Throwable ignored) {
            // Project memory is optional and independently best-effort.
        }
        try {
            candidates.addAll(getMcpResourceCandidates());
        } catch (Throwable ignored) {
            // Connected MCP resources are optional catalog metadata.
        }
        return candidates;
    }

    private List<Map<String, Object>> getMcpResourceCandidates() {
        synchronized (mcpResourceLock) {
            long now = System.currentTimeMillis();
            if (now < mcpResourceExpiresAt) {
                return new ArrayList<Map<String, Object>>(
                        cachedMcpResourceCandidates);
            }
            String base = project.getBasePath();
            File cwd = base == null || base.isEmpty() ? null : new File(base);
            String json = AgentChatSession.runCapture(
                    List.of("mcp", "resources", "--json"), cwd, 5_000L);
            cachedMcpResourceCandidates = ContextExternalSources.parseMcpResources(
                    json, java.time.Instant.ofEpochMilli(now).toString());
            mcpResourceExpiresAt = System.currentTimeMillis()
                    + MCP_RESOURCE_CACHE_MS;
            return new ArrayList<Map<String, Object>>(
                    cachedMcpResourceCandidates);
        }
    }

    private void addGitDiffCandidate(
            List<Map<String, Object>> candidates, String capturedAt) {
        List<Change> changes = ApplicationManager.getApplication().runReadAction(
                (com.intellij.openapi.util.Computable<List<Change>>) () ->
                        new ArrayList<Change>(ChangeListManager.getInstance(project)
                                .getAllChanges()));
        if (changes.isEmpty()) return;
        StringBuilder content = new StringBuilder();
        int shownChanges = 0;
        for (Change change : changes) {
            if (shownChanges >= 32 || content.length() >= MAX_CONTEXT_SOURCE_BYTES) break;
            ContentRevision beforeRevision = change.getBeforeRevision();
            ContentRevision afterRevision = change.getAfterRevision();
            String path = afterRevision != null
                    ? afterRevision.getFile().getPath()
                    : beforeRevision == null ? "unknown" : beforeRevision.getFile().getPath();
            String before = revisionContent(beforeRevision);
            String after = revisionContent(afterRevision);
            if (content.length() > 0) content.append('\n');
            content.append("file ").append(path)
                    .append(" [").append(change.getType()).append("]\n");
            List<DiffHunks.Hunk> hunks = DiffHunks.computeHunks(before, after);
            for (DiffHunks.Hunk hunk : hunks) {
                if (content.length() >= MAX_CONTEXT_SOURCE_BYTES) break;
                content.append("@@ ").append(hunk.header).append(" @@\n");
                appendHunkLines(content, '-', hunk.oldLines);
                appendHunkLines(content, '+', hunk.newLines);
            }
            shownChanges++;
        }
        if (content.length() == 0) return;
        if (changes.size() > shownChanges) {
            content.append("\n…(").append(changes.size() - shownChanges)
                    .append(" more changes)");
        }
        String base = project.getBasePath();
        addContextCandidate(
                candidates, "git-diff", "Git diff",
                "jetbrains.vcs-change-list",
                base == null ? "workspace" : base,
                truncateContextContent(content.toString()), null, "live-vcs",
                "uncommitted version-control changes", capturedAt);
    }

    private static String revisionContent(ContentRevision revision) {
        if (revision == null) return "";
        try {
            return truncateContextContent(revision.getContent());
        } catch (Throwable ignored) {
            return "";
        }
    }

    private static void appendHunkLines(
            StringBuilder content, char prefix, List<String> lines) {
        int shown = 0;
        for (String line : lines) {
            if (shown >= 40 || content.length() >= MAX_CONTEXT_SOURCE_BYTES) break;
            content.append(prefix).append(line).append('\n');
            shown++;
        }
        if (lines.size() > shown && content.length() < MAX_CONTEXT_SOURCE_BYTES) {
            content.append(prefix).append("…(")
                    .append(lines.size() - shown).append(" more lines)\n");
        }
    }

    private void addMemoryCandidates(
            List<Map<String, Object>> candidates, String capturedAt) {
        String baseValue = project.getBasePath();
        if (baseValue == null || baseValue.isEmpty()) return;
        Path base = Path.of(baseValue);
        List<Path> requested = new ArrayList<Path>();
        requested.add(base.resolve("cc.md"));
        requested.add(base.resolve("CLAUDE.md"));
        requested.add(base.resolve("AGENTS.md"));
        requested.add(base.resolve(".chainlesschain").resolve("rules.md"));
        java.io.File rules = base.resolve(".claude").resolve("rules").toFile();
        java.io.File[] ruleFiles = rules.listFiles(
                file -> file.isFile() && file.getName().toLowerCase().endsWith(".md"));
        if (ruleFiles != null) {
            java.util.Arrays.sort(ruleFiles,
                    java.util.Comparator.comparing(java.io.File::getName));
            for (java.io.File rule : ruleFiles) requested.add(rule.toPath());
        }
        int added = 0;
        for (Path requestedFile : requested) {
            if (added >= MAX_MEMORY_FILES) break;
            MemoryFile memory = readMemoryFile(base, requestedFile);
            if (memory == null) continue;
            addContextCandidate(
                    candidates, "memory",
                    "Project memory: " + memory.relative,
                    "project-memory", memory.path,
                    memory.content + (memory.truncated ? "\n…(file truncated)" : ""),
                    null, "disk", "project instructions loaded by the agent",
                    capturedAt);
            added++;
        }
    }

    private static MemoryFile readMemoryFile(Path base, Path requested) {
        try {
            Path realBase = base.toRealPath();
            Path realFile = requested.toRealPath();
            if (!realFile.startsWith(realBase)
                    || !Files.isRegularFile(realFile, LinkOption.NOFOLLOW_LINKS)) {
                return null;
            }
            long size = Files.size(realFile);
            byte[] bytes;
            try (InputStream input = Files.newInputStream(realFile)) {
                bytes = input.readNBytes(MAX_CONTEXT_SOURCE_BYTES);
            }
            return new MemoryFile(
                    realFile.toString(),
                    realBase.relativize(realFile).toString().replace('\\', '/'),
                    new String(bytes, StandardCharsets.UTF_8),
                    size > bytes.length);
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static String truncateContextContent(String value) {
        String text = value == null ? "" : value;
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        if (bytes.length <= MAX_CONTEXT_SOURCE_BYTES) return text;
        return new String(bytes, 0, MAX_CONTEXT_SOURCE_BYTES,
                StandardCharsets.UTF_8);
    }

    private static final class MemoryFile {
        final String path;
        final String relative;
        final String content;
        final boolean truncated;

        MemoryFile(String path, String relative, String content, boolean truncated) {
            this.path = path;
            this.relative = relative;
            this.content = content;
            this.truncated = truncated;
        }
    }

    private static void addContextCandidate(
            List<Map<String, Object>> candidates,
            String kind,
            String label,
            String source,
            String identity,
            String content,
            Object range,
            String freshnessState,
            String autoReason,
            String capturedAt) {
        Map<String, Object> freshness = new LinkedHashMap<>();
        freshness.put("state", freshnessState);
        freshness.put("capturedAt", capturedAt);
        Map<String, Object> candidate = new LinkedHashMap<>();
        candidate.put("kind", kind);
        candidate.put("label", label);
        candidate.put("source", source);
        candidate.put("identity", identity);
        candidate.put("content", content == null ? "" : content);
        candidate.put("range", range);
        candidate.put("freshness", freshness);
        candidate.put("autoReason", autoReason);
        candidate.put("refreshable", Boolean.TRUE);
        candidates.add(candidate);
    }

    /** Terminal-plugin classes may be absent (bundled plugin disabled) — the
     *  tool is still advertised and just reports no terminals then, matching
     *  the VS Code twin's "empty without shell integration" contract. */
    @Override
    public boolean supportsTerminalOutput() {
        return true;
    }

    @Override
    public Map<String, Object> getTerminalOutput(int limit) {
        final int n = Math.max(1, limit);
        List<Map<String, Object>> terminals = new ArrayList<>();
        try {
            // Widget enumeration walks tool-window UI state — marshal to EDT
            // like every other editor read (the MCP server calls off-thread).
            final AtomicReference<List<Map<String, Object>>> ref = new AtomicReference<>();
            ApplicationManager.getApplication().invokeAndWait(() -> {
                try {
                    ref.set(TerminalTextReader.read(project, n));
                } catch (Throwable t) {
                    ref.set(null); // terminal plugin absent / API drift
                }
            });
            if (ref.get() != null) terminals = ref.get();
        } catch (Throwable ignored) {
            // best-effort: no terminal context is a valid answer
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("terminals", terminals);
        return out;
    }

    @Override
    public boolean supportsPreviewState() {
        return true;
    }

    @Override
    public boolean supportsTestResults() {
        return true;
    }

    @Override
    public Map<String, Object> getTestResults(int limit) {
        return IntellijQualityContext.testResults(project, limit);
    }

    @Override
    public boolean supportsCoverage() {
        return true;
    }

    @Override
    public Map<String, Object> getCoverage(String path) {
        return IntellijQualityContext.coverage(project, path);
    }

    @Override
    public boolean supportsDebugState() {
        return true;
    }

    @Override
    public Map<String, Object> getDebugState() {
        return IntellijQualityContext.debugState(project);
    }

    @Override
    public Map<String, Object> getPreviewState() {
        try {
            PreviewService preview = PreviewService.getInstance(project);
            if (preview != null) return preview.stateMap();
        } catch (Throwable ignored) {
            // service unavailable (project closing) — fall through to default
        }
        return EditorFacade.super.getPreviewState();
    }

    @Override
    public List<Map<String, Object>> getDiagnostics(String path) {
        stableDiagnosticsSnapshot();
        return diagnosticsScheduler.diagnosticsForPath(path);
    }

    private DiagnosticsSnapshotScheduler.Snapshot stableDiagnosticsSnapshot() {
        // MCP calls and Context Center refreshes run on pooled threads. If a
        // host invokes this facade from the EDT, return the previous complete
        // snapshot immediately rather than blocking UI dispatch.
        if (ApplicationManager.getApplication().isDispatchThread()) {
            return diagnosticsScheduler.getSnapshot();
        }
        try {
            return diagnosticsScheduler.flushNow(5_000L);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            return diagnosticsScheduler.getSnapshot();
        } catch (IllegalStateException timeout) {
            return diagnosticsScheduler.getSnapshot();
        }
    }

    private void scheduleOpenDiagnostics(boolean replaceAll) {
        List<DiagnosticsSnapshotScheduler.Update> updates =
                ApplicationManager.getApplication().runReadAction(
                        (com.intellij.openapi.util.Computable<List<DiagnosticsSnapshotScheduler.Update>>) () -> {
                            List<DiagnosticsSnapshotScheduler.Update> out =
                                    new ArrayList<>();
                            for (VirtualFile file : FileEditorManager
                                    .getInstance(project).getOpenFiles()) {
                                Document document = FileDocumentManager
                                        .getInstance().getDocument(file);
                                if (document != null) {
                                    out.add(diagnosticUpdate(file, document));
                                }
                            }
                            return out;
                        });
        diagnosticsScheduler.schedule(updates, replaceAll);
    }

    private void scheduleDiagnostics(
            Collection<? extends FileEditor> fileEditors,
            boolean replaceAll) {
        List<DiagnosticsSnapshotScheduler.Update> updates = new ArrayList<>();
        if (fileEditors != null) {
            for (FileEditor fileEditor : fileEditors) {
                if (!(fileEditor instanceof TextEditor)) continue;
                Document document = ((TextEditor) fileEditor)
                        .getEditor().getDocument();
                VirtualFile file = FileDocumentManager.getInstance()
                        .getFile(document);
                if (file != null) updates.add(diagnosticUpdate(file, document));
            }
        }
        if (!updates.isEmpty() || replaceAll) {
            diagnosticsScheduler.schedule(updates, replaceAll);
        }
    }

    private DiagnosticsSnapshotScheduler.Update diagnosticUpdate(
            VirtualFile file, Document document) {
        long version = document.getModificationStamp();
        boolean dirty = FileDocumentManager.getInstance()
                .isFileModified(file);
        return new DiagnosticsSnapshotScheduler.Update(
                file.getUrl(), file.getPath(), version, dirty,
                () -> collectDiagnostics(file, document, version));
    }

    private List<Map<String, Object>> collectDiagnostics(
            VirtualFile file, Document document, long expectedVersion) {
        return ReadAction
                .nonBlocking(() -> {
                    if (document.getModificationStamp() != expectedVersion) {
                        throw new IllegalStateException(
                                "diagnostics document version changed before capture");
                    }
                    List<Map<String, Object>> out = new ArrayList<>();
                    for (RangeHighlighter highlighter :
                            DocumentMarkupModel.forDocument(
                                    document, project, true).getAllHighlighters()) {
                        Object tooltip = highlighter.getErrorStripeTooltip();
                        if (!(tooltip instanceof HighlightInfo)) continue;
                        HighlightInfo info = (HighlightInfo) tooltip;
                        if (info.getDescription() == null) continue;
                        int line = document.getLineNumber(info.getStartOffset());
                        Map<String, Object> value = new LinkedHashMap<>();
                        value.put("file", file.getPath());
                        value.put("documentUri", file.getUrl());
                        value.put("documentVersion", expectedVersion);
                        value.put("isDirty", Boolean.valueOf(
                                FileDocumentManager.getInstance()
                                        .isFileModified(file)));
                        value.put("severity", String.valueOf(
                                info.getSeverity()).toLowerCase());
                        value.put("message", info.getDescription());
                        value.put("line", (long) line);
                        value.put("character", (long) (info.getStartOffset()
                                - document.getLineStartOffset(line)));
                        out.add(value);
                    }
                    return out;
                })
                .expireWith(project)
                .executeSynchronously();
    }

    @Override
    public void close() {
        diagnosticsConnection.disconnect();
        diagnosticsScheduler.close();
    }

    @Override
    public List<Map<String, Object>> getOpenEditors() {
        return ApplicationManager.getApplication().runReadAction((com.intellij.openapi.util.Computable<List<Map<String, Object>>>) () -> {
            List<Map<String, Object>> out = new ArrayList<>();
            FileEditorManager fem = FileEditorManager.getInstance(project);
            Editor active = fem.getSelectedTextEditor();
            VirtualFile activeFile = active == null ? null
                    : FileDocumentManager.getInstance().getFile(active.getDocument());
            for (VirtualFile vf : fem.getOpenFiles()) {
                Map<String, Object> e = new LinkedHashMap<>();
                e.put("file", vf.getPath());
                e.put("documentUri", vf.getUrl());
                Document doc =
                        FileDocumentManager.getInstance().getDocument(vf);
                e.put("documentVersion", doc == null
                        ? null
                        : Long.valueOf(doc.getModificationStamp()));
                e.put("active", vf.equals(activeFile));
                e.put("languageId", vf.getFileType().getName());
                // Unsaved-buffer flag so the agent knows the on-disk copy is
                // stale before reading the file (VS Code parity / Claude-Code
                // IDE checkDocumentDirty).
                e.put("isDirty", FileDocumentManager.getInstance().isFileModified(vf));
                out.add(e);
            }
            return out;
        });
    }

    @Override
    public Map<String, Object> openDiff(String path, String modifiedText, String originalText, String title) {
        return openDiff(path, modifiedText, originalText, title, "modify", null);
    }

    @Override
    public Map<String, Object> openDiff(
            String path,
            String modifiedText,
            String originalText,
            String title,
            String operation,
            String targetPath) {
        return openDiff(path, modifiedText, originalText, title, operation, targetPath, false);
    }

    @Override
    public Map<String, Object> openDiff(
            String path,
            String modifiedText,
            String originalText,
            String title,
            String operation,
            String targetPath,
            boolean requireFreshBaseline) {
        final AtomicReference<Map<String, Object>> result = new AtomicReference<>();
        final String diffOperation = List.of("modify", "create", "delete", "rename")
                .contains(operation) ? operation : "modify";
        final boolean lifecycleOperation =
                "delete".equals(diffOperation) || "rename".equals(diffOperation);
        // Show the diff + the accept/reject prompt on the EDT and block until done.
        ApplicationManager.getApplication().invokeAndWait(() -> {
            DiffContentFactory factory = DiffContentFactory.getInstance();
            LocalFileSystem fileSystem = LocalFileSystem.getInstance();
            VirtualFile vf = requireFreshBaseline && !"create".equals(diffOperation)
                    ? fileSystem.refreshAndFindFileByPath(path)
                    : fileSystem.findFileByPath(path);
            String left = originalText;
            if (left == null && vf != null) {
                left = readDocumentText(vf);
            }
            // Binary guard (twin of VS Code's diff-apply-guard): the review
            // pipeline is UTF-8 text — rewriting a binary file through it
            // corrupts the bytes. Short-circuit before any UI opens; nothing
            // is written. (A binary file has no Document, so also sniff the
            // raw bytes when the caller sent no baseline.)
            FileProbe currentProbe =
                    originalText == null ? readFileProbe(vf) : null;
            DiffApplyGuard.ReviewPayload reviewPayload =
                    DiffApplyGuard.checkReviewPayload(
                            modifiedText,
                            originalText,
                            currentProbe == null ? null : currentProbe.bytes,
                            currentProbe == null
                                    ? null : Long.valueOf(currentProbe.sizeBytes),
                            DiffApplyGuard.MAX_REVIEW_FILE_BYTES);
            if (!reviewPayload.reviewable) {
                Map<String, Object> bin = new LinkedHashMap<>();
                bin.put("outcome", "rejected");
                bin.put("path", path);
                bin.put("operation", diffOperation);
                if (targetPath != null) bin.put("targetPath", targetPath);
                bin.put("reason", reviewPayload.reason);
                bin.put("degradation", reviewPayloadMap(reviewPayload));
                result.set(bin);
                return;
            }
            DocumentContent leftContent = factory.create(left == null ? "" : left);
            // Editable right pane (VS Code parity): the reviewer can amend the
            // proposal in place before deciding — plain create() yields a
            // read-only document, so the tweak-then-accept flow needs this.
            DocumentContent rightContent = factory.createEditable(project, modifiedText, null);
            SimpleDiffRequest request = new SimpleDiffRequest(
                    title != null ? title : "Review: " + path,
                    leftContent, rightContent, "Current", "Proposed");
            DiffManager.getInstance().showDiff(project, request);

            // §3+§7: four-way review — Accept / Pick hunks… / Request changes… /
            // Reject. The "changes-requested" / hunk-accept shapes match VS Code
            // so the CLI's requestIdeDiffApproval handles them unchanged.
            Document rightDoc = rightContent.getDocument();
            String proposalShown = rightDoc.getText(); // post-normalization baseline
            int choice = Messages.showDialog(project,
                    diffReviewPrompt(diffOperation, path, targetPath),
                    "ChainlessChain Review",
                    lifecycleOperation
                            ? new String[] { "Accept", "Request changes…", "Reject" }
                            : new String[] {
                                    "Accept", "Pick hunks…", "Request changes…", "Reject" },
                    0, null);

            // What the reviewer was actually looking at when they decided. When
            // untouched, keep the CLI's byte-exact modifiedText (the diff document
            // normalizes line separators); when edited, their version wins.
            String shownNow = rightDoc.getText();
            String reviewed = shownNow.equals(proposalShown) ? modifiedText : shownNow;

            final String reviewBaseline = left;
            java.util.function.BooleanSupplier mayApplyReview = () -> requireFreshBaseline
                    ? singleDiffBaselineIsCurrent(path, reviewBaseline, diffOperation)
                    : confirmDriftOverwrite(vf, path, originalText);
            Map<String, Object> r = new LinkedHashMap<>();
            if (choice == 0) { // Accept — applies the explicit filesystem intent
                // Optimistic-concurrency gate: the review was decided against
                // originalText — if the file moved on disk meanwhile, don't
                // blind-write. No baseline (null) → legacy path, no prompt.
                if (!mayApplyReview.getAsBoolean()) {
                    r.put("outcome", "rejected");
                    r.put("path", path);
                    r.put("reason", DiffApplyGuard.REASON_DISK_DRIFTED);
                } else {
                    try {
                        String appliedText = reviewed;
                        if ("delete".equals(diffOperation)) {
                            deleteReviewedFile(vf);
                        } else if ("rename".equals(diffOperation)) {
                            renameReviewedFile(vf, targetPath, reviewed, left);
                        } else if ("create".equals(diffOperation)) {
                            createReviewedFile(path, reviewed);
                        } else {
                            appliedText = applyToFile(vf, reviewed, requireFreshBaseline);
                        }
                        r.put("outcome", "accepted");
                        r.put("path", path);
                        if (!"delete".equals(diffOperation)) {
                            r.put("finalText", appliedText);
                        }
                    } catch (RuntimeException e) {
                        r.put("outcome", "rejected");
                        r.put("path", path);
                        r.put("reason", "apply failed: " + boundedMessage(e));
                    }
                }
            } else if (!lifecycleOperation && choice == 1) {
                // Pick hunks… — partial accept; unpicked keep original
                String baseline = left == null ? "" : left;
                List<DiffHunks.Hunk> hunks = DiffHunks.computeHunks(baseline, reviewed);
                Set<Integer> picked = hunks.isEmpty() ? new LinkedHashSet<>() : pickHunks(hunks);
                if (picked.isEmpty()) {
                    // Esc / nothing picked → fail-safe: nothing is written.
                    r.put("outcome", "rejected");
                    r.put("path", path);
                } else if (!mayApplyReview.getAsBoolean()) {
                    // Same drift gate as Accept: the hunks were computed against
                    // the agent's baseline, so a moved disk would be clobbered.
                    r.put("outcome", "rejected");
                    r.put("path", path);
                    r.put("reason", DiffApplyGuard.REASON_DISK_DRIFTED);
                } else {
                    String finalText = DiffHunks.applyHunks(baseline, hunks, picked);
                    r.put("path", path);
                    try {
                        String appliedText = applyToFile(vf, finalText, requireFreshBaseline);
                        r.put("outcome", "accepted");
                        r.put("finalText", appliedText);
                        r.put("appliedHunks", picked.size());
                        r.put("totalHunks", hunks.size());
                        r.put("selectedHunks", new ArrayList<Integer>(picked));
                    } catch (RuntimeException e) {
                        r.put("outcome", "rejected");
                        r.put("reason", "apply failed: " + boundedMessage(e));
                    }
                }
            } else if ((!lifecycleOperation && choice == 2)
                    || (lifecycleOperation && choice == 1)) { // Request changes…
                List<Map<String, Object>> comments = collectReviewComments(reviewed);
                if (comments.isEmpty()) {
                    // No notes entered → treat as a plain rejection.
                    r.put("outcome", "rejected");
                    r.put("path", path);
                } else {
                    r.put("outcome", "changes-requested");
                    r.put("path", path);
                    r.put("comments", comments);
                    r.put("reviewedText", reviewed);
                }
            } else { // Reject or Esc
                r.put("outcome", "rejected");
                r.put("path", path);
            }
            r.put("operation", diffOperation);
            if (targetPath != null) r.put("targetPath", targetPath);
            r.put("_auditBaselineText", left);
            result.set(r);
        });
        return result.get();
    }

    /**
     * §3: collect one or more review notes (EDT), each in the VS-Code
     * "changes-requested" comment shape. An optional {@code "12:"} /
     * {@code "12-15:"} prefix anchors the note to those (1-based) lines of the
     * reviewed right-pane text — {@link ReviewNote#parse} resolves it to the
     * 0-based {@code {line, endLine, lineText, note}} shape the CLI's
     * formatReviewComments renders, same as VS Code's selection anchors.
     * Blank input ends the loop.
     */
    private List<Map<String, Object>> collectReviewComments(String reviewedText) {
        List<Map<String, Object>> comments = new ArrayList<>();
        for (int i = 0; i < 20; i++) { // hard cap — avoid an accidental infinite loop
            String prompt = comments.isEmpty()
                    ? CcBundle.message("diff.requestChanges.prompt.first")
                    : CcBundle.message("diff.requestChanges.prompt.more", comments.size());
            String note = Messages.showInputDialog(
                    project, prompt, CcBundle.message("diff.requestChanges.title"), null);
            Map<String, Object> c = ReviewNote.parse(note, reviewedText);
            if (c == null) break;
            comments.add(c);
        }
        return comments;
    }

    @Override
    public Map<String, Object> openMultiDiff(List<MultiDiff.FileChange> files, String title) {
        final List<MultiDiff.FileChange> all = MultiDiff.normalizeMultiDiffFiles(files);
        final AtomicReference<Map<String, Object>> result = new AtomicReference<>();
        ApplicationManager.getApplication().invokeAndWait(() -> {
            Map<String, Object> r = new LinkedHashMap<>();
            // Binary guard (twin of VS Code): a binary file must never
            // round-trip the UTF-8 text pipeline — drop it from the reviewable
            // set up front, tracking which paths were skipped.
            final Map<String, byte[]> currentBytes = new LinkedHashMap<>();
            final Map<String, Long> currentSizes = new LinkedHashMap<>();
            for (MultiDiff.FileChange f : all) {
                if (f.originalText == null) {
                    FileProbe probe = readFileProbe(
                            LocalFileSystem.getInstance().findFileByPath(f.path));
                    if (probe != null) {
                        currentBytes.put(f.path, probe.bytes);
                        currentSizes.put(f.path, probe.sizeBytes);
                    }
                }
            }
            final MultiDiff.ReviewPlan reviewPlan =
                    MultiDiff.planReview(
                            all,
                            currentBytes,
                            currentSizes,
                            DiffApplyGuard.MAX_REVIEW_FILE_BYTES,
                            MultiDiff.MAX_REVIEW_CHANGESET_FILES,
                            MultiDiff.MAX_REVIEW_CHANGESET_BYTES,
                            supportsPosixModeChanges());
            final List<MultiDiff.FileChange> norm = reviewPlan.reviewable;
            final List<String> skippedBinary = skippedPaths(reviewPlan, "binary");
            final List<String> skippedLarge = skippedPaths(
                    reviewPlan, "large-file", "changeset-limit");
            final List<String> skippedUnsupported =
                    skippedPaths(reviewPlan, "unsupported-operation");
            if (norm.isEmpty()) {
                r.put("outcome", "rejected");
                r.put("written", new ArrayList<String>());
                r.put("count", 0);
                if (!reviewPlan.skipped.isEmpty()) {
                    r.put("reason", reviewPlan.skipped.get(0).reason);
                    addReviewDegradation(
                            r, all.size(), norm.size(), reviewPlan,
                            skippedBinary, skippedLarge, skippedUnsupported);
                }
                result.set(r);
                return;
            }
            // Baseline per path for the accept-time drift gate (null baseline
            // → gate stays inert for that file, legacy byte-identical path).
            final Map<String, String> baselineByPath = new LinkedHashMap<>();
            for (MultiDiff.FileChange f : norm) {
                baselineByPath.put(f.path, f.originalText);
            }
            DiffContentFactory factory = DiffContentFactory.getInstance();
            List<DiffRequest> requests = new ArrayList<>();
            for (MultiDiff.FileChange f : norm) {
                String left = f.originalText;
                if (left == null) {
                    VirtualFile vf = LocalFileSystem.getInstance().findFileByPath(f.path);
                    left = readDocumentText(vf);
                }
                DocumentContent l = factory.create(left == null ? "" : left);
                DocumentContent rt = factory.create(f.modifiedText == null ? "" : f.modifiedText);
                requests.add(new SimpleDiffRequest(
                        MultiDiff.fileLabel(MultiDiff.fileStat(f)),
                        l,
                        rt,
                        "Current",
                        "Proposed"));
            }
            SimpleDiffRequestChain chain = new SimpleDiffRequestChain(requests);
            DiffManager.getInstance().showDiff(project, chain, DiffDialogHints.DEFAULT);

            MultiDiff.Summary summary = MultiDiff.changesetSummary(norm);
            int choice = Messages.showYesNoCancelDialog(project,
                    "Apply " + summary.count + " file change(s)?  (+" + summary.totalAdded
                            + " / -" + summary.totalRemoved + "; "
                            + multiDiffOperationSummary(norm) + ")"
                            + multiDiffLifecycleSummary(norm)
                            + (reviewPlan.skipped.isEmpty()
                                    ? ""
                                    : "; " + reviewPlan.skipped.size()
                                            + " skipped by safety limits"),
                    title != null ? title : "ChainlessChain Multi-file Review",
                    "Accept all", "Choose files…", "Reject", null);

            List<String> written = new ArrayList<>();
            List<String> skippedConflicts = new ArrayList<>();
            List<Map<String, Object>> failedOperations = new ArrayList<>();
            List<Map<String, Object>> appliedOperations = new ArrayList<>();
            String outcome;
            if (choice == Messages.YES) {
                for (MultiDiff.FileChange f : MultiDiff.selectWrites(norm, null)) {
                    if (!confirmDriftOverwriteByPath(f.path, baselineByPath.get(f.path))) {
                        skippedConflicts.add(f.path);
                        continue;
                    }
                    try {
                        written.add(applyMultiDiffChange(
                                f, baselineByPath.get(f.path)));
                        appliedOperations.add(multiDiffOperationRecord(f));
                    } catch (RuntimeException e) {
                        failedOperations.add(
                                failedMultiDiffOperation(f, e));
                    }
                }
                outcome = written.isEmpty()
                                && (!skippedConflicts.isEmpty()
                                        || !failedOperations.isEmpty())
                        ? "rejected"
                        : !failedOperations.isEmpty()
                                ? "partial"
                                : "accepted";
            } else if (choice == Messages.NO) {
                Set<String> picked = pickFiles(summary);
                if (picked.isEmpty()) {
                    outcome = "rejected";
                } else {
                    List<MultiDiff.FileChange> writes = MultiDiff.selectWrites(norm, picked);
                    for (MultiDiff.FileChange f : writes) {
                        if (!confirmDriftOverwriteByPath(f.path, baselineByPath.get(f.path))) {
                            skippedConflicts.add(f.path);
                            continue;
                        }
                        try {
                            written.add(applyMultiDiffChange(
                                    f, baselineByPath.get(f.path)));
                            appliedOperations.add(multiDiffOperationRecord(f));
                        } catch (RuntimeException e) {
                            failedOperations.add(
                                    failedMultiDiffOperation(f, e));
                        }
                    }
                    if (written.isEmpty()
                            && (!skippedConflicts.isEmpty()
                                    || !failedOperations.isEmpty())) {
                        outcome = "rejected";
                    } else {
                        outcome = written.size() == norm.size() ? "accepted" : "partial";
                    }
                }
            } else {
                outcome = "rejected";
            }
            r.put("outcome", outcome);
            r.put("written", written);
            r.put("count", written.size());
            r.put("appliedOperations", appliedOperations);
            if (!skippedConflicts.isEmpty()) {
                r.put("skippedConflicts", skippedConflicts);
                if (written.isEmpty()) r.put("reason", DiffApplyGuard.REASON_DISK_DRIFTED);
            }
            if (!failedOperations.isEmpty()) {
                r.put("failedOperations", failedOperations);
                if (written.isEmpty()) r.put("reason", "changeset apply failed");
            }
            if (reviewPlan.degraded()) {
                addReviewDegradation(
                        r, all.size(), norm.size(), reviewPlan,
                        skippedBinary, skippedLarge, skippedUnsupported);
            }
            result.set(r);
        });
        return result.get();
    }

    /**
     * §7: hunk checkbox picker (all pre-checked) → chosen hunk indices, or empty
     * if cancelled. Unpicked hunks keep the original lines (fail-safe: cancel
     * writes nothing).
     */
    private Set<Integer> pickHunks(List<DiffHunks.Hunk> hunks) {
        final Map<JCheckBox, Integer> boxes = new LinkedHashMap<>();
        final JPanel panel = new JPanel();
        panel.setLayout(new BoxLayout(panel, BoxLayout.Y_AXIS));
        for (DiffHunks.Hunk h : hunks) {
            String label = "Hunk " + (h.index + 1) + "/" + hunks.size() + " · " + h.header
                    + (h.preview.isEmpty() ? "" : "  —  " + h.preview);
            JCheckBox cb = new JCheckBox(label, true);
            boxes.put(cb, h.index);
            panel.add(cb);
        }
        DialogWrapper dlg = new DialogWrapper(project, true) {
            {
                setTitle(CcBundle.message("diff.pickHunks.title"));
                init();
            }
            @Override
            protected JComponent createCenterPanel() {
                return new JScrollPane(panel);
            }
        };
        Set<Integer> picked = new LinkedHashSet<>();
        if (dlg.showAndGet()) {
            for (Map.Entry<JCheckBox, Integer> e : boxes.entrySet()) {
                if (e.getKey().isSelected()) picked.add(e.getValue());
            }
        }
        return picked;
    }

    /** §4: checkbox picker (all pre-checked) → chosen paths, or empty if cancelled. */
    private Set<String> pickFiles(MultiDiff.Summary summary) {
        final Map<JCheckBox, String> boxes = new LinkedHashMap<>();
        final JPanel panel = new JPanel();
        panel.setLayout(new BoxLayout(panel, BoxLayout.Y_AXIS));
        for (MultiDiff.FileStat st : summary.files) {
            JCheckBox cb = new JCheckBox(MultiDiff.fileLabel(st), true);
            boxes.put(cb, st.path);
            panel.add(cb);
        }
        DialogWrapper dlg = new DialogWrapper(project, true) {
            {
                setTitle("Choose files to apply");
                init();
            }
            @Override
            protected JComponent createCenterPanel() {
                return new JScrollPane(panel);
            }
        };
        Set<String> picked = new LinkedHashSet<>();
        if (dlg.showAndGet()) {
            for (Map.Entry<JCheckBox, String> e : boxes.entrySet()) {
                if (e.getKey().isSelected()) picked.add(e.getValue());
            }
        }
        return picked;
    }

    /** Resolve a path → VirtualFile and write text (refreshes VFS if needed). */
    private void applyToPath(String path, String text) {
        VirtualFile vf = LocalFileSystem.getInstance().findFileByPath(path);
        if (vf == null) vf = LocalFileSystem.getInstance().refreshAndFindFileByPath(path);
        applyToFile(vf, text);
    }

    private void applyToFile(VirtualFile vf, String text) {
        applyToFile(vf, text, false);
    }

    private String applyToFile(VirtualFile vf, String text, boolean requireSaved) {
        if (vf == null) {
            throw new IllegalStateException("Review target file not found");
        }
        Document doc = FileDocumentManager.getInstance().getDocument(vf);
        if (doc == null) {
            throw new IllegalStateException(
                    "Review target is not an editable text file: " + vf.getPath());
        }
        WriteCommandAction.runWriteCommandAction(project, () -> {
            doc.setText(text);
            FileDocumentManager.getInstance().saveDocument(doc);
        });
        if (!requireSaved) return text;
        if (FileDocumentManager.getInstance().isDocumentUnsaved(doc)) {
            throw new IllegalStateException("The IDE could not save the reviewed file");
        }
        try {
            String saved = Files.readString(Path.of(vf.getPath()), StandardCharsets.UTF_8);
            String documentText = saved.startsWith("\uFEFF") ? saved.substring(1) : saved;
            if (!doc.getText().equals(documentText.replace("\r\n", "\n").replace('\r', '\n'))) {
                throw new IllegalStateException("The saved file differs from the IDE document");
            }
            return saved;
        } catch (IOException e) {
            throw new IllegalStateException("The IDE could not verify the saved file", e);
        }
    }

    private static boolean supportsPosixModeChanges() {
        return FileSystems.getDefault()
                .supportedFileAttributeViews()
                .contains("posix");
    }

    private static String multiDiffOperationSummary(
            List<MultiDiff.FileChange> files) {
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (MultiDiff.FileChange file : files) {
            counts.put(file.operation, counts.getOrDefault(file.operation, 0) + 1);
        }
        List<String> parts = new ArrayList<>();
        for (Map.Entry<String, Integer> entry : counts.entrySet()) {
            parts.add(entry.getKey() + " " + entry.getValue());
        }
        return String.join(", ", parts);
    }

    private static String multiDiffLifecycleSummary(
            List<MultiDiff.FileChange> files) {
        List<String> labels = new ArrayList<>();
        int lifecycleCount = 0;
        for (MultiDiff.FileChange file : files) {
            if ("modify".equals(file.operation)) continue;
            lifecycleCount += 1;
            if (labels.size() < 6) {
                labels.add(MultiDiff.fileLabel(MultiDiff.fileStat(file)));
            }
        }
        if (lifecycleCount == 0) return "";
        String remaining = lifecycleCount > labels.size()
                ? "; +" + (lifecycleCount - labels.size()) + " more"
                : "";
        return "\nLifecycle: " + String.join("; ", labels) + remaining;
    }

    private static Map<String, Object> multiDiffOperationRecord(
            MultiDiff.FileChange file) {
        Map<String, Object> record = new LinkedHashMap<>();
        record.put("path", file.path);
        record.put("operation", file.operation);
        if (file.targetPath != null) record.put("targetPath", file.targetPath);
        if (file.oldMode != null) record.put("oldMode", file.oldMode);
        if (file.newMode != null) record.put("newMode", file.newMode);
        return record;
    }

    private static Map<String, Object> failedMultiDiffOperation(
            MultiDiff.FileChange file, Throwable error) {
        Map<String, Object> record = multiDiffOperationRecord(file);
        record.put("reason", boundedMessage(error));
        return record;
    }

    private String applyMultiDiffChange(
            MultiDiff.FileChange file, String baselineText) {
        VirtualFile vf = LocalFileSystem.getInstance().findFileByPath(file.path);
        if (vf == null) {
            vf = LocalFileSystem.getInstance().refreshAndFindFileByPath(file.path);
        }
        switch (file.operation) {
            case "delete":
                deleteReviewedFile(vf);
                return file.path;
            case "rename":
                renameReviewedFile(
                        vf, file.targetPath, file.modifiedText, baselineText);
                return file.targetPath;
            case "create":
                createReviewedFile(file.path, file.modifiedText);
                return file.path;
            case "mode-change":
                applyModeChange(file.path, file.newMode);
                return file.path;
            case "modify":
                applyToFile(vf, file.modifiedText);
                return file.path;
            default:
                throw new IllegalStateException(
                        "Unsupported changeset operation: " + file.operation);
        }
    }

    private void createReviewedFile(String path, String text) {
        Path target = Path.of(path);
        Path parent = target.getParent();
        if (parent == null || !Files.isDirectory(parent, LinkOption.NOFOLLOW_LINKS)) {
            throw new IllegalStateException(
                    "Create target directory not found: " + parent);
        }
        if (Files.exists(target, LinkOption.NOFOLLOW_LINKS)) {
            throw new IllegalStateException("Create target already exists: " + path);
        }
        WriteCommandAction.runWriteCommandAction(project, () -> {
            try {
                Files.writeString(
                        target,
                        text,
                        StandardCharsets.UTF_8,
                        StandardOpenOption.CREATE_NEW,
                        StandardOpenOption.WRITE);
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
        });
        LocalFileSystem.getInstance().refreshAndFindFileByPath(path);
    }

    private static void applyModeChange(String path, Object newMode) {
        Integer mode = MultiDiff.normalizeFileMode(newMode);
        if (mode == null) {
            throw new IllegalStateException("Invalid POSIX file mode: " + newMode);
        }
        if (!supportsPosixModeChanges()) {
            throw new IllegalStateException(MultiDiff.REASON_MODE_CHANGE_UNSUPPORTED);
        }
        Path target = Path.of(path);
        if (!Files.isRegularFile(target, LinkOption.NOFOLLOW_LINKS)) {
            throw new IllegalStateException(
                    "Mode change only supports an existing regular file: " + path);
        }
        try {
            Files.setPosixFilePermissions(target, posixPermissions(mode));
        } catch (IOException | UnsupportedOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Set<PosixFilePermission> posixPermissions(int mode) {
        Set<PosixFilePermission> permissions =
                EnumSet.noneOf(PosixFilePermission.class);
        if ((mode & 0400) != 0) permissions.add(PosixFilePermission.OWNER_READ);
        if ((mode & 0200) != 0) permissions.add(PosixFilePermission.OWNER_WRITE);
        if ((mode & 0100) != 0) permissions.add(PosixFilePermission.OWNER_EXECUTE);
        if ((mode & 0040) != 0) permissions.add(PosixFilePermission.GROUP_READ);
        if ((mode & 0020) != 0) permissions.add(PosixFilePermission.GROUP_WRITE);
        if ((mode & 0010) != 0) permissions.add(PosixFilePermission.GROUP_EXECUTE);
        if ((mode & 0004) != 0) permissions.add(PosixFilePermission.OTHERS_READ);
        if ((mode & 0002) != 0) permissions.add(PosixFilePermission.OTHERS_WRITE);
        if ((mode & 0001) != 0) permissions.add(PosixFilePermission.OTHERS_EXECUTE);
        return permissions;
    }

    private static String diffReviewPrompt(
            String operation, String path, String targetPath) {
        if ("delete".equals(operation)) return "Review deletion of " + path + ":";
        if ("rename".equals(operation)) {
            return "Review rename of " + path + " to " + targetPath + ":";
        }
        if ("create".equals(operation)) return "Review creation of " + path + ":";
        return "Review proposed changes to " + path + ":";
    }

    private static String boundedMessage(Throwable error) {
        String message = error == null || error.getMessage() == null
                ? String.valueOf(error) : error.getMessage();
        return message.length() > 240 ? message.substring(0, 240) : message;
    }

    private static Map<String, Object> reviewPayloadMap(
            DiffApplyGuard.ReviewPayload payload) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("reviewable", payload.reviewable);
        if (payload.kind != null) out.put("kind", payload.kind);
        if (payload.reason != null) out.put("reason", payload.reason);
        out.put("bytes", payload.bytes);
        out.put("limitBytes", payload.limitBytes);
        return out;
    }

    private static List<String> skippedPaths(
            MultiDiff.ReviewPlan plan, String... kinds) {
        Set<String> acceptedKinds = new LinkedHashSet<>(List.of(kinds));
        List<String> paths = new ArrayList<>();
        for (MultiDiff.ReviewSkip skip : plan.skipped) {
            if (acceptedKinds.contains(skip.kind)) paths.add(skip.path);
        }
        return paths;
    }

    private static void addReviewDegradation(
            Map<String, Object> result,
            int requested,
            int reviewable,
            MultiDiff.ReviewPlan plan,
            List<String> skippedBinary,
            List<String> skippedLarge,
            List<String> skippedUnsupported) {
        List<Map<String, Object>> skipped = new ArrayList<>();
        for (MultiDiff.ReviewSkip item : plan.skipped) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("path", item.path);
            entry.put("kind", item.kind);
            entry.put("reason", item.reason);
            entry.put("operation", item.operation);
            entry.put("bytes", item.bytes);
            entry.put("limitBytes", item.limitBytes);
            skipped.add(entry);
        }
        Map<String, Object> limits = new LinkedHashMap<>();
        limits.put("maxFileBytes", plan.maxFileBytes);
        limits.put("maxFiles", plan.maxFiles);
        limits.put("maxTotalBytes", plan.maxTotalBytes);
        Map<String, Object> degradation = new LinkedHashMap<>();
        degradation.put("requested", requested);
        degradation.put("reviewable", reviewable);
        degradation.put("skipped", skipped);
        degradation.put("limits", limits);
        result.put("degraded", true);
        result.put("degradation", degradation);
        if (!skippedBinary.isEmpty()) result.put("skippedBinary", skippedBinary);
        if (!skippedLarge.isEmpty()) result.put("skippedLarge", skippedLarge);
        if (!skippedUnsupported.isEmpty()) {
            result.put("skippedUnsupported", skippedUnsupported);
        }
    }

    private void deleteReviewedFile(VirtualFile vf) {
        if (vf == null
                || !Files.isRegularFile(
                        Path.of(vf.getPath()), LinkOption.NOFOLLOW_LINKS)) {
            throw new IllegalStateException("Diff deletion only supports an existing file");
        }
        WriteCommandAction.runWriteCommandAction(project, () -> {
            try {
                vf.delete(this);
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
        });
    }

    private void renameReviewedFile(
            VirtualFile vf, String targetPath, String reviewedText, String baselineText) {
        if (vf == null
                || !Files.isRegularFile(
                        Path.of(vf.getPath()), LinkOption.NOFOLLOW_LINKS)) {
            throw new IllegalStateException("Diff rename only supports an existing file");
        }
        if (targetPath == null || targetPath.isEmpty()) {
            throw new IllegalStateException("Rename target missing");
        }
        LocalFileSystem lfs = LocalFileSystem.getInstance();
        if (lfs.findFileByPath(targetPath) != null
                || lfs.refreshAndFindFileByPath(targetPath) != null) {
            throw new IllegalStateException("Rename target already exists: " + targetPath);
        }
        java.io.File targetFile = new java.io.File(targetPath);
        java.io.File parentFile = targetFile.getParentFile();
        VirtualFile targetParent = parentFile == null
                ? null : lfs.refreshAndFindFileByPath(parentFile.getPath());
        if (targetParent == null || !targetParent.isDirectory()) {
            throw new IllegalStateException(
                    "Rename target directory not found: " + parentFile);
        }
        VirtualFile originalParent = vf.getParent();
        String originalName = vf.getName();
        WriteCommandAction.runWriteCommandAction(project, () -> {
            try {
                if (!samePath(vf.getParent().getPath(), targetParent.getPath())) {
                    vf.move(this, targetParent);
                }
                if (!vf.getName().equals(targetFile.getName())) {
                    vf.rename(this, targetFile.getName());
                }
            } catch (IOException e) {
                try {
                    if (!vf.getName().equals(originalName)) vf.rename(this, originalName);
                    if (originalParent != null
                            && !samePath(vf.getParent().getPath(), originalParent.getPath())) {
                        vf.move(this, originalParent);
                    }
                } catch (IOException ignored) {
                    // Best-effort rollback; preserve the original failure.
                }
                throw new IllegalStateException(e);
            }
        });
        if (!java.util.Objects.equals(reviewedText, baselineText)) {
            try {
                applyToFile(vf, reviewedText);
            } catch (RuntimeException e) {
                rollbackReviewedRename(vf, originalParent, originalName);
                throw e;
            }
        }
    }

    private void rollbackReviewedRename(
            VirtualFile vf, VirtualFile originalParent, String originalName) {
        try {
            WriteCommandAction.runWriteCommandAction(project, () -> {
                try {
                    if (!vf.getName().equals(originalName)) {
                        vf.rename(this, originalName);
                    }
                    if (originalParent != null
                            && !samePath(vf.getParent().getPath(), originalParent.getPath())) {
                        vf.move(this, originalParent);
                    }
                } catch (IOException e) {
                    throw new IllegalStateException(e);
                }
            });
        } catch (RuntimeException ignored) {
            // Best-effort rollback; preserve the original apply failure.
        }
    }

    /**
     * Optimistic-concurrency gate for a diff apply (twin of VS Code's
     * confirmDriftOverwrite). The reviewer decided against {@code baselineText}
     * (openDiff's originalText); if the file changed during the review — saved
     * to disk OR edited in an open editor buffer — a blind whole-file write
     * would destroy those concurrent edits. {@link #readDocumentText} reads the
     * in-memory Document, so unsaved buffer edits count too (VS Code's twin now
     * reads its live buffer for the same parity). Drift → an explicit Yes/No
     * confirm defaulting to No — dismissing (Esc) cancels, never
     * auto-overwrites. Returns whether the write may proceed.
     *
     * <p>Byte-identical legacy path: no baseline (null) or an unreadable
     * current document (nothing to clobber) → true with NO prompt.
     */
    private boolean confirmDriftOverwrite(VirtualFile vf, String path, String baselineText) {
        if (baselineText == null) return true;
        String current = readDocumentText(vf);
        // readDocumentText returns "" for a missing file/document; a genuinely
        // empty baseline still compares equal, so "" here is not special-cased.
        if (DiffApplyGuard.safeToApply(baselineText, current)) return true;
        int pick = Messages.showYesNoDialog(project,
                CcBundle.message("diff.driftOverwrite.message", path),
                CcBundle.message("diff.driftOverwrite.title"),
                CcBundle.message("diff.driftOverwrite.overwrite"),
                Messages.getCancelButton(),
                null);
        return pick == Messages.YES;
    }

    private boolean singleDiffBaselineIsCurrent(String path, String baseline, String operation) {
        Path disk = Path.of(path);
        if ("create".equals(operation)) return Files.notExists(disk, LinkOption.NOFOLLOW_LINKS);
        if (baseline == null) return false;
        try {
            if (Files.size(disk) > DiffApplyGuard.MAX_REVIEW_FILE_BYTES
                    || !baseline.equals(Files.readString(disk))) return false;
        } catch (IOException e) {
            return false;
        }
        VirtualFile file = LocalFileSystem.getInstance().findFileByPath(path);
        if (file == null || !file.isValid()) return false;
        FileDocumentManager documents = FileDocumentManager.getInstance();
        Document document = documents.getCachedDocument(file);
        return document == null || !documents.isDocumentUnsaved(document)
                || document.getText().equals(baseline.replace("\r\n", "\n").replace('\r', '\n'));
    }

    /** Resolve a path → VirtualFile, then run the drift gate. */
    private boolean confirmDriftOverwriteByPath(String path, String baselineText) {
        if (baselineText == null) return true;
        VirtualFile vf = LocalFileSystem.getInstance().findFileByPath(path);
        if (vf == null) vf = LocalFileSystem.getInstance().refreshAndFindFileByPath(path);
        return confirmDriftOverwrite(vf, path, baselineText);
    }

    private static final class FileProbe {
        final byte[] bytes;
        final long sizeBytes;

        FileProbe(byte[] bytes, long sizeBytes) {
            this.bytes = bytes;
            this.sizeBytes = sizeBytes;
        }
    }

    /**
     * Read at most 8 KiB for the binary sniff while retaining the full VFS
     * length. A huge file is therefore rejected without materializing it.
     */
    private FileProbe readFileProbe(VirtualFile vf) {
        if (vf == null) return null;
        try {
            return ApplicationManager.getApplication().runReadAction(
                    (com.intellij.openapi.util.Computable<FileProbe>) () -> {
                        long size = Math.max(0L, vf.getLength());
                        int probeLength = (int) Math.min(size, 8192L);
                        try (InputStream input = vf.getInputStream()) {
                            return new FileProbe(input.readNBytes(probeLength), size);
                        } catch (Throwable t) {
                            return null;
                        }
                    });
        } catch (Throwable t) {
            return null;
        }
    }

    /**
     * Read a file's current document text INSIDE a read action. The diff-review
     * code below runs on the EDT (invokeAndWait), and since 2026.2 the EDT no
     * longer grants implicit read access for document-model reads — an unwrapped
     * {@code Document.getText()} there throws "Read access is allowed from inside
     * read-action only". Returns "" for a missing file/document.
     */
    private String readDocumentText(VirtualFile vf) {
        if (vf == null) return "";
        return ApplicationManager.getApplication().runReadAction(
                (com.intellij.openapi.util.Computable<String>) () -> {
                    Document d = FileDocumentManager.getInstance().getDocument(vf);
                    return d == null ? "" : d.getText();
                });
    }

    private static Map<String, Object> range(Document doc, int start, int end) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("start", pos(doc, start));
        r.put("end", pos(doc, end));
        return r;
    }

    private static Map<String, Object> pos(Document doc, int offset) {
        int line = doc.getLineNumber(offset);
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("line", (long) line);
        p.put("character", (long) (offset - doc.getLineStartOffset(line)));
        return p;
    }
}
