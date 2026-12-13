package com.chainlesschain.ide.intellij;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class WorkbenchProjectionRefreshTest {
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
