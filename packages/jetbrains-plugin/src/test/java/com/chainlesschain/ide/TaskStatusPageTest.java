package com.chainlesschain.ide;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

final class TaskStatusPageTest {
    @Test
    void readsScopedWaitingTasksAndPaginationWithoutInterpretingAnAction() {
        TaskStatusPage page = TaskStatusPage.parse("""
                {"scope":"workspace","status":"partial","nextSessionCursor":"next-1",
                 "failedSessionReads":1,"tasks":[{"taskId":"one","source":"agent",
                 "state":"waiting","waitingOn":"approval","sessionId":"session-1",
                 "stopPath":"unused command"}]}
                """);
        assertEquals("partial", page.status());
        assertEquals(1, page.failedSessionReads());
        assertEquals("approval", page.rows().getFirst().waitingOn());
        assertEquals("session-1", page.rows().getFirst().sessionId());
        assertEquals(List.of("tasks", "--json", "--workspace-only", "--after-session", "next-1"),
                TaskStatusPage.arguments(page.nextCursor()));
    }

    @Test
    void rejectsUnscopedAndUnavailableResponses() {
        assertThrows(IllegalArgumentException.class, () ->
                TaskStatusPage.parse("{\"scope\":\"local\",\"status\":\"complete\",\"tasks\":[]}"));
        assertThrows(IllegalArgumentException.class, () ->
                TaskStatusPage.parse("{\"status\":\"unavailable\"}"));
    }
}
