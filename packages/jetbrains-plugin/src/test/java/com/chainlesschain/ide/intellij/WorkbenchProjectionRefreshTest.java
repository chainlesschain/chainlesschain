package com.chainlesschain.ide.intellij;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

class WorkbenchProjectionRefreshTest {
    @Test
    void aFreshActionReadDefersOnlyThePeriodicProjectionUntilItsOwnDeadline() {
        var refresh = new SessionsWorkbenchToolWindowFactory.ProjectionRefresh();
        long second = TimeUnit.SECONDS.toNanos(1);
        assertEquals(0, refresh.pollDelayMs(0));
        assertTrue(refresh.beginOnEdt(false));
        refresh.recordReadOnEdt(true, 0);
        assertFalse(refresh.finishOnEdt());
        // A user action refreshed the full projection just before the next timer tick.
        assertTrue(refresh.beginRead());
        refresh.recordReadOnEdt(true, 14 * second);
        assertFalse(refresh.finishOnEdt());
        assertEquals(14_000, refresh.pollDelayMs(15 * second));
        assertEquals(1, refresh.pollDelayMs(29 * second - 1));
        assertEquals(0, refresh.pollDelayMs(29 * second));
        assertEquals(0, refresh.pollDelayMs(35 * second));
    }

    @Test
    void manualAndQueuedReadsBypassTheTimerAndFailuresDoNotRenewIt() {
        var refresh = new SessionsWorkbenchToolWindowFactory.ProjectionRefresh();
        long second = TimeUnit.SECONDS.toNanos(1);
        assertTrue(refresh.beginRead());
        refresh.recordReadOnEdt(true, 0);
        assertFalse(refresh.finishOnEdt());
        assertEquals(14_000, refresh.pollDelayMs(second));
        assertTrue(refresh.beginOnEdt(false)); // manual refresh
        assertFalse(refresh.beginOnEdt(true)); // action completes while reading
        refresh.recordReadOnEdt(true, second);
        assertTrue(refresh.finishOnEdt());
        assertTrue(refresh.beginOnEdt(false)); // required follow-up
        refresh.recordReadOnEdt(false, 2 * second);
        assertFalse(refresh.finishOnEdt());
        assertEquals(0, refresh.pollDelayMs(3 * second));
        assertTrue(refresh.beginOnEdt(false));
    }

    @Test
    void actionWorkerOwnsTheReadUntilTheEdtAppliesIt() {
        var refresh = new SessionsWorkbenchToolWindowFactory.ProjectionRefresh();
        assertTrue(refresh.beginRead());
        assertFalse(refresh.beginOnEdt(false)); // periodic refresh during read
        assertFalse(refresh.finishOnEdt()); // no redundant follow-up
        assertTrue(refresh.beginOnEdt(false));
    }

    @Test
    void overlappingActionsGetOneFreshReadAfterAnOlderProjection() {
        var refresh = new SessionsWorkbenchToolWindowFactory.ProjectionRefresh();
        assertTrue(refresh.beginOnEdt(false));
        assertFalse(refresh.beginRead()); // first action worker
        assertFalse(refresh.beginOnEdt(true)); // its fallback on the EDT
        assertFalse(refresh.beginRead()); // another action completes
        assertFalse(refresh.beginOnEdt(true));
        assertTrue(refresh.finishOnEdt());
        assertTrue(refresh.beginOnEdt(false));
        assertFalse(refresh.finishOnEdt());
    }

    @Test
    void fallbackCanStartItsOwnReadWhenTheOldSnapshotAlreadyRendered() {
        var refresh = new SessionsWorkbenchToolWindowFactory.ProjectionRefresh();
        assertTrue(refresh.beginOnEdt(false));
        assertFalse(refresh.beginRead());
        assertFalse(refresh.finishOnEdt());
        assertTrue(refresh.beginOnEdt(true));
        assertFalse(refresh.finishOnEdt());
    }
}
