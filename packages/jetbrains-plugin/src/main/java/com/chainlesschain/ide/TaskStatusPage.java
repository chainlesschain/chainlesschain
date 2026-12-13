package com.chainlesschain.ide;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

public record TaskStatusPage(String status, String nextCursor, int failedSessionReads,
                             boolean sourceUnavailable, List<Row> rows) {
    private static final Pattern ID = Pattern.compile("[A-Za-z0-9_.:-]{1,200}");

    public record Row(String source, String taskId, String label, String state, String waitingOn, String sessionId) {
        public String display() {
            return label + "  ·  " + source + " / " + state
                    + (waitingOn == null ? "" : "  ·  " + waitingOn)
                    + (sessionId == null ? "" : "  ·  " + sessionId);
        }
    }

    public static List<String> arguments(String cursor) {
        if (cursor == null) return List.of("tasks", "--json", "--workspace-only");
        if (!ID.matcher(cursor).matches()) throw new IllegalArgumentException("Invalid task cursor");
        return List.of("tasks", "--json", "--workspace-only", "--after-session", cursor);
    }

    public static TaskStatusPage parse(String raw) {
        Map<String, Object> doc = MiniJson.parseObject(raw);
        if (doc == null || !"workspace".equals(doc.get("scope"))
                || !(doc.get("status") instanceof String status)
                || (!"complete".equals(status) && !"partial".equals(status))
                || !(doc.get("tasks") instanceof List<?> items))
            throw new IllegalArgumentException("Workspace task status is unavailable");
        List<Row> rows = new ArrayList<>();
        for (Object item : items) {
            if (!(item instanceof Map<?, ?> task)) continue;
            String id = text(task.get("taskId"));
            String source = text(task.get("source"));
            String state = text(task.get("state"));
            if (id == null || source == null || state == null) continue;
            String label = text(task.get("label"));
            rows.add(new Row(source, id, label == null ? id : label, state,
                    text(task.get("waitingOn")), identity(task.get("sessionId"))));
        }
        int failures = doc.get("failedSessionReads") instanceof Number count ? count.intValue() : 0;
        boolean unavailable = doc.get("failedSources") instanceof List<?> sources && !sources.isEmpty();
        return new TaskStatusPage(status, identity(doc.get("nextSessionCursor")), failures, unavailable, List.copyOf(rows));
    }

    private static String text(Object value) {
        return value instanceof String str && !str.isBlank() ? str : null;
    }

    private static String identity(Object value) {
        return value instanceof String str && ID.matcher(str).matches() ? str : null;
    }
}
