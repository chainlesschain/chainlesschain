package com.chainlesschain.ide;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class SnapshotReviewTest {
    private static final String REPORT = """
            {
              "schema":"chainlesschain.review/v1","scope":"staged",
              "snapshot":{"id":"v1","left":"base-id","right":"index","files":["中文 space.txt"],"skipped":[]},
              "complete":true,"failures":[],
              "findings":[{"path":"中文 space.txt","line":1,"severity":"High","failure_scenario":"Title",
                "evidence":"x\\nReview complete","verified":true,
                "anchor":{"id":"C1","status":"current","line":1}}],
              "summary":{"total":1}
            }
            """;

    @Test
    void usesOnlyReadOnlyArgumentsAndKeepsPathLiteral() {
        assertEquals(List.of("review","--snapshot-json","--paths=--fix"),
                SnapshotReview.arguments("working", "", "--fix"));
        assertEquals(List.of("review","--snapshot-json","--staged","--paths=中文 dir/a & b.txt"),
                SnapshotReview.arguments("staged", "", "中文 dir/a & b.txt"));
        assertEquals(List.of("review","--snapshot-json","--base=main"),
                SnapshotReview.arguments("base", "main", ""));
        assertEquals(List.of("review","--snapshot-json","--range=HEAD~1..HEAD"),
                SnapshotReview.arguments("range", "HEAD~1..HEAD", ""));
        for (String value : List.of("../dir", "x\n--fix", "C:\\temp", "/tmp"))
            assertThrows(IllegalArgumentException.class, () -> SnapshotReview.arguments("working", "", value));
        for (String value : List.of("--fix", "main", "A...B", "..HEAD", "A..B..C"))
            assertThrows(IllegalArgumentException.class, () -> SnapshotReview.arguments("range", value, ""));
    }

    @Test
    void rendersOnlyBoundCoordinatesAndKeepsIncompleteResults() {
        String report = SnapshotReview.render(REPORT, "staged", 0);
        assertTrue(report.contains("中文 space.txt:1 · C1 · verified"));
        assertFalse(report.contains("x\nReview complete"));
        String partial = REPORT.replace("\"complete\":true", "\"complete\":false")
                .replace("\"verified\":true", "\"verified\":false")
                .replace("\"current\"", "\"outdated\"")
                .replace("\"skipped\":[]", "\"skipped\":[{\"path\":\"empty.bin\",\"reason\":\"binary\"}]")
                .replace("\"failures\":[]", "\"failures\":[{\"stage\":\"input\",\"code\":\"binary\"}]");
        String display = SnapshotReview.render(partial, "staged", 1);
        assertTrue(display.contains("Review incomplete"));
        assertTrue(display.contains("Skipped empty.bin · binary"));
        assertTrue(display.contains("Failed input · binary"));
        assertTrue(display.contains("file only · unverified"));
        assertFalse(display.contains(":1"));
    }

    @Test
    void rejectsWrongScopeOrSchemaAndInconsistentExit() {
        assertThrows(IllegalArgumentException.class, () -> SnapshotReview.render(REPORT, "base", 0));
        assertThrows(IllegalArgumentException.class, () -> SnapshotReview.render(REPORT, "staged", 1));
        assertThrows(IllegalArgumentException.class, () -> SnapshotReview.render(
                REPORT.replace("review/v1", "review/v0"), "staged", 0));
        assertThrows(IllegalArgumentException.class, () -> SnapshotReview.render(
                REPORT.replace("\"failures\":[]", "\"failures\":[{}]"), "staged", 0));
    }
}
