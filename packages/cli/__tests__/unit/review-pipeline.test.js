/**
 * Multi-agent review pipeline (P2) — normalize, dedup+merge, verifier verdicts,
 * confidence filter, rank, and structured report. Pure module.
 */
import { describe, it, expect } from "vitest";
import {
  REVIEW_DIMENSIONS,
  normalizeSeverity,
  severityRank,
  clampConfidence,
  findingKey,
  dedupeFindings,
  applyVerdicts,
  filterByConfidence,
  rankFindings,
  buildReviewReport,
} from "../../src/lib/review-pipeline.js";

describe("severity + confidence helpers", () => {
  it("normalizes and ranks severities", () => {
    expect(normalizeSeverity("critical")).toBe("Critical");
    expect(normalizeSeverity("bogus")).toBe("Note");
    expect(severityRank("High")).toBeGreaterThan(severityRank("Low"));
  });
  it("clamps confidence to [0,1]", () => {
    expect(clampConfidence(1.5)).toBe(1);
    expect(clampConfidence(-1)).toBe(0);
    expect(clampConfidence("x", 0.3)).toBe(0.3);
  });
  it("exposes the four finder dimensions", () => {
    expect(REVIEW_DIMENSIONS).toEqual([
      "correctness",
      "security",
      "performance",
      "tests",
    ]);
  });
});

describe("dedupeFindings", () => {
  it("is shape-preserving for a plain finding with no duplicates", () => {
    const input = [
      { path: "a.js", line: 3, severity: "High", title: "bug", body: "fix" },
    ];
    expect(dedupeFindings(input)).toEqual(input); // unchanged (parseFindings relies on this)
  });

  it("merges same path:line:title, keeping the highest severity", () => {
    const out = dedupeFindings([
      {
        path: "a.js",
        line: 3,
        severity: "Low",
        title: "SQL injection",
        body: "x",
      },
      {
        path: "a.js",
        line: 3,
        severity: "Critical",
        title: "sql injection",
        body: "y",
      },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].severity).toBe("Critical");
    expect(out[0].mergedCount).toBe(2);
  });

  it("unions categories/dimensions across finders (cross-dimension merge)", () => {
    const out = dedupeFindings([
      {
        path: "a.js",
        line: 3,
        severity: "High",
        title: "leak",
        category: "security",
        dimension: "security",
      },
      {
        path: "a.js",
        line: 3,
        severity: "High",
        title: "leak",
        category: "correctness",
        dimension: "correctness",
      },
    ]);
    expect(out[0].categories.sort()).toEqual(["correctness", "security"]);
    expect(out[0].dimensions.sort()).toEqual(["correctness", "security"]);
  });

  it("keeps distinct issues at the same location separate", () => {
    const out = dedupeFindings([
      { path: "a.js", line: 3, severity: "High", title: "off-by-one" },
      { path: "a.js", line: 3, severity: "Low", title: "unused var" },
    ]);
    expect(out).toHaveLength(2);
  });
});

describe("findingKey", () => {
  it("is location + issue based and case/space-insensitive on the title", () => {
    expect(findingKey({ path: "a", line: 1, title: "Foo  Bar" })).toBe(
      findingKey({ path: "a", line: 1, title: "foo bar" }),
    );
  });
});

describe("applyVerdicts (verifier reproduction)", () => {
  const findings = [
    {
      path: "a.js",
      line: 1,
      severity: "High",
      title: "real bug",
      confidence: 0.5,
    },
    {
      path: "b.js",
      line: 2,
      severity: "High",
      title: "false positive",
      confidence: 0.5,
    },
  ];
  it("drops refuted findings and boosts reproduced ones", () => {
    const verdicts = {
      [findingKey(findings[0])]: {
        verified: true,
        confidence: 0.95,
        note: "reproduced",
      },
      [findingKey(findings[1])]: { verified: false },
    };
    const out = applyVerdicts(findings, verdicts);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      verified: true,
      confidence: 0.95,
      verifierNote: "reproduced",
    });
  });
  it("passes through findings with no verdict (unverified)", () => {
    expect(applyVerdicts(findings, {})).toHaveLength(2);
  });
});

describe("filterByConfidence + rankFindings", () => {
  it("filters below the threshold", () => {
    const out = filterByConfidence([{ confidence: 0.9 }, { confidence: 0.2 }], {
      minConfidence: 0.5,
    });
    expect(out).toHaveLength(1);
  });
  it("ranks by severity then confidence", () => {
    const out = rankFindings([
      { path: "a", line: 1, severity: "Low", confidence: 0.9 },
      { path: "b", line: 2, severity: "Critical", confidence: 0.3 },
      { path: "c", line: 3, severity: "Critical", confidence: 0.9 },
    ]);
    expect(out.map((f) => f.path)).toEqual(["c", "b", "a"]);
  });
});

describe("buildReviewReport (structured output)", () => {
  it("produces path/line/category/severity/failure_scenario/evidence + rollups", () => {
    const raw = [
      {
        path: "a.js",
        line: 10,
        severity: "Critical",
        title: "sqli",
        category: "security",
        failureScenario: "user input → query",
        evidence: "line 10",
        confidence: 0.9,
      },
      {
        path: "a.js",
        line: 10,
        severity: "High",
        title: "sqli",
        category: "correctness",
        confidence: 0.7,
      }, // dup → merges
      {
        path: "b.js",
        line: 4,
        severity: "Low",
        title: "nit",
        category: "performance",
        confidence: 0.6,
      },
    ];
    const report = buildReviewReport(raw, { minConfidence: 0.5 });
    expect(report.summary.total).toBe(2);
    expect(report.summary.bySeverity.Critical).toBe(1);
    const top = report.findings[0];
    expect(top).toMatchObject({
      path: "a.js",
      line: 10,
      severity: "Critical",
      failure_scenario: "user input → query",
      evidence: "line 10",
    });
    expect(top.confidence).toBe(0.9);
  });

  it("drops findings the verifier refuted before ranking", () => {
    const raw = [
      { path: "x", line: 1, severity: "High", title: "maybe", confidence: 0.8 },
    ];
    const verdicts = { [findingKey(raw[0])]: { verified: false } };
    expect(buildReviewReport(raw, { verdicts }).summary.total).toBe(0);
  });
});

describe("buildReviewReport comment anchoring (P1-1)", () => {
  const raw = [
    {
      path: "a.js",
      line: 2,
      severity: "High",
      title: "bug",
      category: "correctness",
      failureScenario: "off-by-one",
      confidence: 0.9,
    },
  ];

  it("emits no anchor when fileContents is omitted (byte-identical output)", () => {
    const report = buildReviewReport(raw);
    expect(report.findings[0].anchor).toBeUndefined();
  });

  it("attaches a re-anchorable anchor when the file content is supplied", () => {
    const content = "const a = 1;\nconst b = a - 1;\nreturn b;\n";
    const report = buildReviewReport(raw, {
      fileContents: { "a.js": content },
    });
    const anchor = report.findings[0].anchor;
    expect(anchor).toBeDefined();
    expect(anchor.file).toBe("a.js");
    expect(anchor.line).toBe(2);
    expect(anchor.anchorLine).toBe("const b = a - 1;");
    expect(anchor.comment).toBe("off-by-one");
    expect(typeof anchor.baseHash).toBe("string");
  });

  it("accepts a Map for fileContents too", () => {
    const report = buildReviewReport(raw, {
      fileContents: new Map([["a.js", "x\nconst b = a - 1;\ny\n"]]),
    });
    expect(report.findings[0].anchor.anchorLine).toBe("const b = a - 1;");
  });

  it("skips the anchor for files not present in fileContents", () => {
    const report = buildReviewReport(raw, {
      fileContents: { "other.js": "..." },
    });
    expect(report.findings[0].anchor).toBeUndefined();
  });

  it("skips the anchor when the finding has no line", () => {
    const report = buildReviewReport([{ ...raw[0], line: null }], {
      fileContents: { "a.js": "one\ntwo\n" },
    });
    expect(report.findings[0].anchor).toBeUndefined();
  });
});

it("binds a one-line proposal to the exact verified finding before output projection", () => {
  const f = {
    path: "a.js",
    line: 1,
    title: "wrong boundary",
    severity: "High",
    evidence: "wrong result",
  };
  const options = {
    snapshotId: "a".repeat(64),
    fileContents: new Map([["a.js", "old"]]),
    verdicts: { [findingKey(f)]: { verified: true, replacement: "new" } },
  };
  expect(
    buildReviewReport([f], options).findings[0].replacement,
  ).toBeUndefined();
  expect(
    buildReviewReport([f], { ...options, includeDrafts: true }).findings[0]
      .replacement,
  ).toBe("new");
});

it("keeps evidence for missing coverage without offering a production edit as a test", () => {
  const pair = ["correctness", "tests"].map((category) => ({
    path: "a.js",
    line: 1,
    title: category,
    category,
    severity: "High",
  }));
  const options = {
    includeDrafts: true,
    snapshotId: "a".repeat(64),
    fileContents: new Map([["a.js", "old"]]),
    verdicts: Object.fromEntries(
      pair.map((f) => [findingKey(f), { verified: true, replacement: "new" }]),
    ),
  };
  const report = buildReviewReport(pair, options);
  expect(report.findings).toHaveLength(2);
  expect(
    report.findings.filter((f) => f.replacement).map((f) => f.category),
  ).toEqual(["correctness"]);
  pair[1].category = "performance";
  expect(
    buildReviewReport(pair, options).findings.filter((f) => f.replacement),
  ).toHaveLength(1);
  options.verdicts[findingKey(pair[1])].replacement = "different";
  expect(
    buildReviewReport(pair, options).findings.some((f) => f.replacement),
  ).toBe(false);
});
