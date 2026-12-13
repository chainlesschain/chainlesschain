package com.chainlesschain.ide.intellij;

import com.chainlesschain.ide.AgentChatSession;
import com.chainlesschain.ide.TaskStatusPage;
import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.ui.Messages;
import org.jetbrains.annotations.NotNull;

import java.io.File;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class TaskStatusAction extends AnAction {
    private static final String TITLE = "ChainlessChain Task Status";

    @Override
    public void actionPerformed(@NotNull AnActionEvent event) {
        Project project = event.getProject();
        if (project == null || project.getBasePath() == null) return;
        if (!ChatMentionPopups.isProjectTrusted(project)) {
            Messages.showInfoMessage(project, "Open a trusted project to view its tasks.", TITLE);
            return;
        }
        new TaskList(project, new File(project.getBasePath())).load(null);
    }

    private static final class TaskList {
        private final Project project;
        private final File root;
        private final Map<List<String>, TaskStatusPage.Row> rows = new LinkedHashMap<>();
        private String nextCursor;
        private String lastRead;
        private boolean incomplete;

        private TaskList(Project project, File root) {
            this.project = project;
            this.root = root;
        }

        private void load(String cursor) {
            ApplicationManager.getApplication().executeOnPooledThread(() -> {
                TaskStatusPage page = null;
                try {
                    page = TaskStatusPage.parse(AgentChatSession.runCapture(
                            TaskStatusPage.arguments(cursor), root, 30_000));
                } catch (RuntimeException ignored) {
                    // Retain the last snapshot when the CLI is unavailable.
                }
                TaskStatusPage result = page;
                ApplicationManager.getApplication().invokeLater(() -> show(cursor, result));
            });
        }

        private void show(String cursor, TaskStatusPage page) {
            if (project.isDisposed()) return;
            if (page != null) {
                boolean failed = page.failedSessionReads() > 0 || page.sourceUnavailable();
                if (cursor == null) {
                    incomplete = failed;
                    if (!failed) rows.clear();
                } else {
                    incomplete |= failed;
                }
                for (TaskStatusPage.Row row : page.rows()) {
                    rows.put(List.of(row.source(), row.taskId()), row);
                }
                nextCursor = page.nextCursor();
                lastRead = LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm:ss"));
            }
            String status = page == null
                    ? "Tasks unavailable" + (lastRead == null ? "" : " · Last successful read " + lastRead)
                    : nextCursor != null || incomplete || "partial".equals(page.status())
                    ? "Partial task list" : rows.isEmpty() ? "No tasks in this workspace" : "Select a task to open its session";
            List<String> options = new ArrayList<>();
            options.add("Refresh tasks");
            if (nextCursor != null) options.add("Load next session page");
            int offset = options.size();
            List<TaskStatusPage.Row> snapshot = new ArrayList<>(rows.values());
            for (TaskStatusPage.Row row : snapshot) options.add(row.taskId() + "  ·  " + row.display());
            String picked = ChoiceDialog.choose(project, TITLE, status, options, options.get(0));
            int selection = options.indexOf(picked);
            if (selection == 0) load(null);
            else if (selection == 1 && offset == 2) load(nextCursor);
            else if (selection >= offset && selection - offset < snapshot.size()) {
                String sessionId = snapshot.get(selection - offset).sessionId();
                if (sessionId != null)
                    ChatToolWindowFactory.onPanel(project, panel -> panel.resumeSession(sessionId));
                else Messages.showInfoMessage(project, "This task has no session in the current workspace.", TITLE);
            }
        }
    }
}
