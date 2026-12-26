package com.chainlesschain.ide.intellij;

import com.chainlesschain.ide.SnapshotReview;
import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.progress.ProgressIndicator;
import com.intellij.openapi.progress.Task;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.ui.DialogBuilder;
import com.intellij.openapi.ui.DialogWrapper;
import com.intellij.openapi.ui.Messages;
import org.jetbrains.annotations.NotNull;

import javax.swing.JComboBox;
import javax.swing.JLabel;
import javax.swing.JPanel;
import javax.swing.JScrollPane;
import javax.swing.JTextArea;
import javax.swing.JTextField;
import java.awt.Dimension;
import java.awt.GridLayout;
import java.io.File;
import java.io.IOException;

public final class SnapshotReviewAction extends AnAction {
    private static final String TITLE = "ChainlessChain · Review Git Snapshot";
    private static final String[] SCOPES = {"working", "staged", "base", "range"};

    @Override
    public void actionPerformed(@NotNull AnActionEvent event) {
        Project project = event.getProject();
        if (project == null || project.getBasePath() == null) return;
        if (!ChatMentionPopups.isProjectTrusted(project)) {
            Messages.showInfoMessage(project, "Open a trusted project to review Git changes.", TITLE);
            return;
        }

        JComboBox<String> scope = new JComboBox<>(new String[]{
                "Working tree including new files", "Staged changes", "Compare with base", "Revision range"});
        JTextField revision = new JTextField();
        JTextField path = new JTextField();
        revision.setEnabled(false);
        revision.setName("snapshot-review-revision");
        path.setName("snapshot-review-path");
        scope.addActionListener(e -> revision.setEnabled(scope.getSelectedIndex() >= 2));

        JPanel fields = new JPanel(new GridLayout(0, 1, 2, 4));
        fields.add(new JLabel("Read-only review through your CLI model. Unsaved edits are excluded."));
        fields.add(scope);
        fields.add(new JLabel("Base branch or revision range (A..B)"));
        fields.add(revision);
        fields.add(new JLabel("Optional literal path relative to the project. Leave empty for all changed files."));
        fields.add(path);

        DialogBuilder dialog = new DialogBuilder(project);
        dialog.setTitle(TITLE);
        dialog.setCenterPanel(fields);
        dialog.addOkAction().setText("Review");
        dialog.addCancelAction();
        if (dialog.show() != DialogWrapper.OK_EXIT_CODE || project.isDisposed()
                || !ChatMentionPopups.isProjectTrusted(project)) return;
        String selected = SCOPES[scope.getSelectedIndex()];
        String ref = revision.getText();
        String literal = path.getText();
        try {
            SnapshotReview.arguments(selected, ref, literal);
        } catch (IllegalArgumentException invalid) {
            Messages.showErrorDialog(project, invalid.getMessage(), TITLE);
            return;
        }
        run(project, new File(project.getBasePath()), selected, ref, literal);
    }

    private static void run(Project project, File root, String scope, String ref, String literal) {
        new Task.Backgroundable(project, TITLE, true) {
            private String report;
            private final java.util.Map<Integer, SnapshotReview.Draft> drafts = new java.util.HashMap<>();

            @Override
            public void run(@NotNull ProgressIndicator indicator) {
                try {
                    report = SnapshotReview.run(root, scope, ref, literal,
                            () -> indicator.isCanceled() || project.isDisposed(), drafts);
                } catch (InterruptedException stop) {
                    Thread.currentThread().interrupt();
                } catch (IOException | RuntimeException ignored) {
                    // Never include untrusted CLI output or secrets in the dialog.
                }
            }

            @Override
            public void onSuccess() {
                if (project.isDisposed()) return;
                if (report == null) {
                    Messages.showErrorDialog(project, "Could not verify the snapshot review. "
                            + "Check the Git scope and CLI configuration or try a narrower path.", TITLE);
                    return;
                }
                JTextArea text = new JTextArea(report);
                text.setName("snapshot-review-report");
                text.setEditable(false);
                text.setLineWrap(true);
                text.setWrapStyleWord(true);
                text.setCaretPosition(0);
                JScrollPane pane = new JScrollPane(text);
                pane.setPreferredSize(new Dimension(780, 480));
                DialogBuilder result = new DialogBuilder(project);
                result.setTitle(TITLE);
                JPanel view = new JPanel(new java.awt.BorderLayout());
                view.add(pane, java.awt.BorderLayout.CENTER);
                JComboBox<String> entries = new JComboBox<>();
                entries.addItem("Full snapshot report");
                java.util.List<Integer> offsets = new java.util.ArrayList<>();
                offsets.add(0);
                for (int i = report.indexOf("\n["); i >= 0; i = report.indexOf("\n[", i + 1)) {
                    entries.addItem("Finding " + offsets.size());
                    offsets.add(i + 1);
                }
                if (offsets.size() > 1) {
                    entries.addActionListener(e -> text.setCaretPosition(offsets.get(entries.getSelectedIndex())));
                    view.add(entries, java.awt.BorderLayout.NORTH);
                    if (!drafts.isEmpty()) {
                        javax.swing.JButton preview = new javax.swing.JButton("Preview fix");
                        preview.setEnabled(false);
                        entries.addActionListener(e -> preview.setEnabled(drafts.containsKey(entries.getSelectedIndex())));
                        preview.addActionListener(e -> {
                            SnapshotReview.Draft draft = drafts.get(entries.getSelectedIndex());
                            if (draft != null) previewDraft(project, root, draft);
                        });
                        view.add(preview, java.awt.BorderLayout.SOUTH);
                    }
                }
                result.setCenterPanel(view);
                result.addOkAction().setText("Close");
                result.show();
            }
        }.queue();
    }

    private static void previewDraft(Project project, File root, SnapshotReview.Draft draft) {
        String unavailable = "Draft unavailable. Check trust, path and file version, then review again.";
        if (project.isDisposed() || !ChatMentionPopups.isProjectTrusted(project)) return;
        if (!draft.matches(root)) {
            Messages.showWarningDialog(project, unavailable, TITLE);
            return;
        }
        var file = com.intellij.openapi.vfs.LocalFileSystem.getInstance()
                .refreshAndFindFileByIoFile(new File(root, draft.path()));
        var manager = com.intellij.openapi.fileEditor.FileDocumentManager.getInstance();
        var doc = file == null ? null : manager.getDocument(file);
        int i = draft.line() - 1;
        if (doc == null || !doc.isWritable() || manager.isDocumentUnsaved(doc) || i >= doc.getLineCount()) {
            Messages.showWarningDialog(project, unavailable, TITLE);
            return;
        }
        long stamp = doc.getModificationStamp();
        int start = doc.getLineStartOffset(i), end = doc.getLineEndOffset(i);
        if (!draft.before().equals(doc.getText(new com.intellij.openapi.util.TextRange(start, end)))) {
            Messages.showWarningDialog(project, unavailable, TITLE);
            return;
        }
        JTextArea diff = new JTextArea(draft.path() + ":" + draft.line() +
                "\n− " + draft.before() + "\n+ " + draft.after());
        diff.setEditable(false);
        DialogBuilder dialog = new DialogBuilder(project);
        dialog.setTitle("Review proposed fix");
        JScrollPane scroll = new JScrollPane(diff);
        scroll.setPreferredSize(new Dimension(680, 180));
        dialog.setCenterPanel(scroll);
        dialog.addOkAction().setText("Apply to editor");
        dialog.addCancelAction();
        if (dialog.show() != DialogWrapper.OK_EXIT_CODE || project.isDisposed()
                || !ChatMentionPopups.isProjectTrusted(project)) return;
        boolean[] applied = {false};
        com.intellij.openapi.command.WriteCommandAction.runWriteCommandAction(project, () -> {
            if (!file.isValid() || !file.isWritable() || !doc.isWritable() || doc.getModificationStamp() != stamp
                    || manager.isDocumentUnsaved(doc) || !draft.matches(root)
                    || !new File(file.getPath()).equals(new File(root, draft.path()))) return;
            doc.replaceString(start, end, draft.after());
            applied[0] = true;
        });
        if (!applied[0]) Messages.showWarningDialog(project, unavailable, TITLE);
        else com.intellij.openapi.fileEditor.FileEditorManager.getInstance(project).openFile(file, true);
    }
}
