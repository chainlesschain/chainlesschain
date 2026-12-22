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

            @Override
            public void run(@NotNull ProgressIndicator indicator) {
                try {
                    report = SnapshotReview.run(root, scope, ref, literal,
                            () -> indicator.isCanceled() || project.isDisposed());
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
                result.setCenterPanel(pane);
                result.addOkAction().setText("Close");
                result.show();
            }
        }.queue();
    }
}
