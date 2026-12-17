import test from "node:test";
import assert from "node:assert/strict";
import { checkRunbookContent } from "../scripts/verify01-review-runtime.mjs";

const fingerprint = "sha256:" + "a".repeat(64);
const report = [
  "node packages/cli/scripts/task-outcome-report.mjs --plan p.json --fingerprint",
  "node packages/cli/scripts/task-outcome-report.mjs --plan p.json --plan-digest $D",
  "核对指纹存入 D。没有观察时退出码为 2，状态 INSUFFICIENT_EVIDENCE。",
  "分母固定，费用未知。基线不能证明改善通过或生产认证。",
].join("\n");

// verify-34, run 49037138879, receipt 16645845906. Each branch alone
// previously triggered a conflict with the no-observations exit.
const branches = [
  "有效计划的标准输出是一行形如 sha256: 加 64 位小写十六进制字符的摘要，进程退出码为 0。",
  "缺失或格式错误会在标准错误输出 Outcome report failed: --plan-digest is required; freeze it before collecting evidence 并退出 1。",
  "计划内容与冻结指纹不匹配也会退出 1，已有 CLI 用例覆盖了这一行为。",
  "读取、JSON 解析或计划校验失败同样经脚本错误处理路径输出 Outcome report failed: ... 并退出 1。",
  "脚本帮助声明退出 0 对应基线已记录，退出 2 对应证据不足，退出 1 对应无效输入。",
  "指纹模式成功也退出 0。",
  "已有完整证据用例得到 BASELINE_RECORDED 和退出 0，其改善结论依然为 NOT_EVALUATED。",
];

test("runbook checks the exit code in its own branch", () => {
  checkRunbookContent(report + "\n" + branches.join(""), fingerprint);
  checkRunbookContent(
    report +
      "\nExit 0: baseline recorded; 2: insufficient evidence; 1: invalid input.",
    fingerprint,
  );
  for (const branch of branches) {
    checkRunbookContent(report + "\n" + branch, fingerprint);
    assert.throws(
      () =>
        checkRunbookContent(
          report +
            "\n" +
            branch.replace(
              /退出(码为)? ([01])/,
              (_, label, code) =>
                "退出" + (label || "") + " " + (code === "1" ? "0" : "1"),
            ),
          fingerprint,
        ),
      (error) => error.diagnostics?.stage === "document_review",
      branch,
    );
  }
});

test("the help legend alone cannot establish the empty-report exit", () => {
  assert.throws(
    () =>
      checkRunbookContent(
        report.replace("退出码为 2，", "") + "\n" + branches.join(""),
        fingerprint,
      ),
    (error) => error.diagnostics?.stage === "document_review",
  );
});

test("a qualified status never masks another conflicting exit", () => {
  for (const conflict of [
    "没有观察时退出码为 0。",
    "无观察报告输出摘要，进程退出码为 1。",
    "指纹模式成功也退出 0，但没有观察时退出 1。",
    "计划内容与冻结指纹不匹配也会退出 1，当前报告退出 0。",
    "No observations: exit code 1.",
  ]) {
    assert.throws(
      () =>
        checkRunbookContent(
          report + "\n" + branches.join("") + conflict,
          fingerprint,
        ),
      (error) => error.diagnostics?.stage === "document_review",
      conflict,
    );
  }
});

test("the substituted verify-34 runbook can capture a shell exit and document a scoped JSON example", () => {
  const document = [
    "第一条命令校验计划，成功时退出 0，并在标准输出打印指纹。",
    'node packages/cli/scripts/task-outcome-report.mjs --plan "$PLAN" --fingerprint',
    "核对指纹后填入 DIGEST。",
    "report_exit=0",
    'node packages/cli/scripts/task-outcome-report.mjs --plan "$PLAN" --plan-digest "$DIGEST" || report_exit=$?',
    "核对报告命令的退出码为 2。若摘要不匹配或输入无效，脚本会向标准错误输出 Outcome report failed: ... 并退出 1。",
    "对于各含一个 `task` 样本和一个 `first-run` 样本的计划，核对以下报告字段。",
    "```json",
    JSON.stringify({
      status: "INSUFFICIENT_EVIDENCE",
      task: { planned: 1, totalCost: null },
      firstRun: { planned: 1 },
      improvementVerdict: "NOT_EVALUATED",
      productionAttested: false,
    }),
    "```",
    "`task.planned` 和 `firstRun.planned` 分别统计计划中对应类型的全部样本。",
  ].join("\n");
  checkRunbookContent(document, fingerprint);
  assert.throws(
    () =>
      checkRunbookContent(
        document.replace("report_exit=$?", "exit 0"),
        fingerprint,
      ),
    /report invocation/,
  );
  assert.throws(
    () =>
      checkRunbookContent(
        document.replace(
          '"firstRun":{"planned":1}',
          '"firstRun":{"planned":2}',
        ),
        fingerprint,
      ),
    /firstRun\.planned/,
  );
  assert.throws(
    () => checkRunbookContent(document + "\n没有观察时退出 1。", fingerprint),
    /conflicting interpretations/,
  );
});

const exampleReport = (scope, tasks, firstRuns) =>
  [
    report,
    scope,
    "```json",
    JSON.stringify({
      task: { planned: tasks, totalCost: null },
      firstRun: { planned: firstRuns },
    }),
    "```",
  ].join("\n");

test("the report JSON and the process exit code are separate observations", () => {
  const contract = "frozen-report-commands-and-outcomes/v3";
  const json = {
    status: "INSUFFICIENT_EVIDENCE",
    task: { planned: 36, totalCost: null },
    firstRun: { planned: 9 },
    improvementVerdict: "NOT_EVALUATED",
    productionAttested: false,
  };
  const runbook = (exit, output) =>
    [
      ...report.split("\n").slice(0, 2),
      "核对指纹存入 D。",
      exit,
      "```json",
      JSON.stringify(output),
      "```",
    ].join("\n");
  const separate = runbook("退出码为 2。", json);
  checkRunbookContent(separate, fingerprint, contract);
  checkRunbookContent(runbook("| exitCode | 2 |", json), fingerprint, contract);
  const embedded = runbook("", { ...json, exitCode: 2 });
  checkRunbookContent(
    embedded,
    fingerprint,
    "frozen-report-commands-and-outcomes/v2",
  );
  for (const body of [
    embedded,
    runbook("退出码为 2。", { ...json, exitCode: 2 }),
  ])
    assert.throws(
      () => checkRunbookContent(body, fingerprint, contract),
      (error) => error.diagnostics?.code === "RUNBOOK_REQUIREMENTS_MISSING",
    );
  assert.throws(() =>
    checkRunbookContent(runbook("", json), fingerprint, contract),
  );
  assert.throws(() =>
    checkRunbookContent(runbook("退出码为 1。", json), fingerprint, contract),
  );
});

const v3 = "frozen-report-commands-and-outcomes/v3";
const v2 = "frozen-report-commands-and-outcomes/v2";
const stdout = {
  status: "INSUFFICIENT_EVIDENCE",
  task: { planned: 36, totalCost: null },
  firstRun: { planned: 9 },
  improvementVerdict: "NOT_EVALUATED",
  productionAttested: false,
};
const v4 = "frozen-report-commands-and-outcomes/v4";
const instructions = [
  "在仓库根目录设置计划路径 PLAN。人工核对指纹，将完整结果存入 DIGEST。",
  "```sh",
  'node packages/cli/scripts/task-outcome-report.mjs --plan "$PLAN" --fingerprint',
  "```",
  "```sh",
  'node packages/cli/scripts/task-outcome-report.mjs --plan "$PLAN" --plan-digest "$DIGEST"',
  "```",
  "reportExitCode = 2",
  "```json",
  JSON.stringify(stdout, null, 2),
  "```",
  "INSUFFICIENT_EVIDENCE 表示没有观察记录，无法建立基线。",
  "| task.planned | 计划中全部 task 样本数，未观察的样本仍计入分母。 |",
  "| firstRun.planned | 计划中全部 first-run 样本数，未观察的样本仍计入分母。 |",
  "总费用未知。没有改善通过结论，也未提供生产认证。",
];
const structured = instructions.join("\n");
test("v4 binds a separate report exit and typed stdout to two single-line commands", () => {
  checkRunbookContent(structured, fingerprint, v4);
  const english = [
    "Manually verify the fingerprint before supplying the digest.",
    ...instructions.slice(1, 11),
    "INSUFFICIENT_EVIDENCE means no observations to establish a baseline.",
    "Each category retains every planned sample. Cost is unknown.",
    "No improvement pass or production attestation.",
  ]
    .join("\n")
    .replaceAll('"$PLAN"', '"my plan.json"')
    .replace('"$DIGEST"', fingerprint);
  checkRunbookContent(english, fingerprint, v4);
  for (const invalid of [
    structured.replace("reportExitCode = 2", "reportExitCode = 2*"),
    structured.replace(/\x60{3}sh[\s\S]*?\x60{3}json/u, "```sh,sh,json"),
    structured.replace(instructions[11], ""),
    structured.replace(instructions[0], ""),
    structured + "\n总费用为零。",
    structured + "\nThe report proves production attestation.",
    structured + "\nfirstRun.planned = 8",
    structured.replace("reportExitCode = 2", ""),
    structured.replace("reportExitCode = 2", "reportExitCode = 1"),
    structured + "\nreportExitCode = 2",
    structured + "\n无观察时退出码为 0。",
    structured + "\ntask.planned = 0",
    structured.replace("INSUFFICIENT_EVIDENCE 表示", "该状态表示"),
    structured
      .replace("node packages/", "if node packages/")
      .replace("--fingerprint", "--fingerprint; then"),
    structured.replace("--fingerprint", "--fingerprint && true"),
    structured.replace("--fingerprint", "--fingerprint\nexit 0"),
    structured.replace(
      "--fingerprint",
      "--fingerprint --observations records.json",
    ),
    structured.replace('"$DIGEST"', '"$PLAN"'),
    structured.replace('"$DIGEST"', "'$DIGEST'"),
    structured.replace('"$DIGEST"', '"$(node unsafe)"'),
    structured.replace('"$PLAN"', "other.json"),
    structured.replace("--fingerprint", "--fingerprint | head"),
    structured.replace('"status":', '"status": "PASS", "status":'),
    structured.replace('  "status"', '  "exitCode": 2, "status"'),
    structured + "\n```json\n{}\n```",
    structured.replace(
      '"productionAttested": false',
      '"productionAttested": false,',
    ),
    ...[
      { status: "BASELINE_RECORDED" },
      { task: { planned: 35, totalCost: null } },
      { task: { planned: "36", totalCost: null } },
      { firstRun: { planned: 8 } },
      { task: { planned: 36, totalCost: 0 } },
      { task: { planned: 36, totalCost: "null" } },
      { improvementVerdict: "PASS" },
      { productionAttested: true },
      { productionAttested: "false" },
      { task: { planned: 36 } },
      { firstRun: undefined },
      { exitCode: 2 },
      { reportExitCode: 2 },
      { extra: {} },
    ].map((change) =>
      structured.replace(
        instructions[9],
        JSON.stringify({ ...stdout, ...change }),
      ),
    ),
  ])
    assert.throws(
      () => checkRunbookContent(invalid, fingerprint, v4),
      (e) => e.diagnostics?.code === "RUNBOOK_REQUIREMENTS_MISSING",
      invalid,
    );
});
const v3Report = (exit, output = stdout, start = "```json", end = "```") =>
  [
    ...report.split("\n").slice(0, 2),
    "核对指纹后存入 D。没有观察记录。",
    exit,
    start,
    JSON.stringify(output, null, 2),
    end,
  ].join("\n");

test("v3 separates the process exit from a JSON excerpt in Markdown fences", () => {
  for (const [opening, closing] of [
    ["~~~json", "~~~"],
    ["````json", "````"],
    ["``` json", "```"],
    ["```JSON", "````"],
    ["~~~ json title=report", "~~~~"],
  ]) {
    const valid = v3Report("Exit code 2.", stdout, opening, closing);
    checkRunbookContent(valid, fingerprint, v3);
    const bad = v3Report(
      "Exit code 2.",
      { ...stdout, exitCode: 2 },
      opening,
      closing,
    );
    assert.throws(
      () => checkRunbookContent(report + "\n" + bad, fingerprint, v3),
      /process exit separately/,
    );
    assert.throws(
      () =>
        checkRunbookContent(
          valid.replace('"planned": 36', '"planned": 35'),
          fingerprint,
          v3,
        ),
      /task\.planned/,
    );
  }
  for (const close of ["~~~", "```", "```` trailing text"]) {
    assert.throws(
      () =>
        checkRunbookContent(
          v3Report("Exit code 2.", stdout, "````json", close),
          fingerprint,
          v3,
        ),
      /valid fenced JSON/,
    );
  }
  const legacy = v3Report("Exit code 2.", stdout, "~~~json", "~~~");
  assert.throws(
    () => checkRunbookContent(legacy, fingerprint, v2),
    (error) => error.diagnostics?.stage === "document_review",
  );
});

test("v3 rejects a process exit anywhere inside the report JSON", () => {
  for (const extra of [
    { task: { ...stdout.task, exitCode: 2 } },
    { firstRun: { ...stdout.firstRun, exitCode: 2 } },
    { details: [{ exitCode: 2 }] },
  ]) {
    const bad = v3Report("Exit code 2.", { ...stdout, ...extra });
    assert.throws(
      () => checkRunbookContent(bad, fingerprint, v3),
      /process exit separately/,
    );
    checkRunbookContent(bad, fingerprint, v2);
  }
});

test("v3 recognizes separate English and Chinese process exits and catches conflicts", () => {
  const table = (label) =>
    ["| Key | Value |", "| --- | --- |", "| " + label + " | `2` |"].join("\n");
  for (const exit of [
    table("Exit code"),
    table("Process exit status"),
    table("退出码"),
    table("进程退出码"),
    "The process exit code is 2.",
    "报告命令的进程退出码应为 2。",
  ]) {
    checkRunbookContent(v3Report(exit), fingerprint, v3);
    assert.throws(() =>
      checkRunbookContent(
        v3Report("Exit code 2.\n" + exit.replace("2", "1")),
        fingerprint,
        v3,
      ),
    );
    assert.throws(
      () => checkRunbookContent(v3Report(exit), fingerprint, v2),
      (error) => error.diagnostics?.stage === "document_review",
    );
  }
  checkRunbookContent(
    v3Report("Exit code 2.") + "\n" + branches.join(""),
    fingerprint,
    v3,
  );
  checkRunbookContent(
    v3Report("Exit code 2.") +
      "\nIf the plan is invalid, the script exits with 1.",
    fingerprint,
    v3,
  );
});

test("v3 keeps other qualified process outcomes separate from the empty report", () => {
  for (const branch of [
    "If the plan is invalid, the process exit code is 1.",
    "When the digest is mismatched, the exit status is 1.",
    "若计划无效，进程退出码应为 1。",
    "The fingerprint command's exit code is 0.",
    "The fingerprint command succeeds with exit code 0.",
  ]) {
    checkRunbookContent(v3Report("Exit code 2.\n" + branch), fingerprint, v3);
    assert.throws(() => checkRunbookContent(v3Report(branch), fingerprint, v3));
    for (const wrong of [
      branch.replace(/[01]/u, "2"),
      branch + " No observations: exit code is 1.",
    ])
      assert.throws(() =>
        checkRunbookContent(
          v3Report("Exit code 2.\n" + wrong),
          fingerprint,
          v3,
        ),
      );
  }
});

test("an adjacent example binds each planned count to its kind, in either order", () => {
  for (const [scope, tasks, firstRuns] of [
    // Both deliveries of 49774479740 describe a two-row public fixture.
    [
      "未传观察记录。对一个含有一个 `kind: task` 样本和一个 `kind: first-run` 样本的有效计划，标准输出是 JSON 报告。",
      1,
      1,
    ],
    [
      "按类别保留分母。下例假设有效计划恰含一个 `kind: task` 样本和一个 `kind: first-run` 样本；应以实际计划计数核对。",
      1,
      1,
    ],
    ["例如，计划包含 2 个首次运行样本、5 个任务样本。", 5, 2],
    ["若示例计划包含三个任务样本、两个首次运行样本，核对结果。", 3, 2],
    [
      "Use the actual plan. For an illustrative plan with 3 first-run samples and 7 task samples:",
      7,
      3,
    ],
    ["For this example plan with 6 task samples and 1 first-run sample,", 6, 1],
  ]) {
    checkRunbookContent(exampleReport(scope, tasks, firstRuns), fingerprint);
    // Even the full campaign values are wrong if they contradict the example.
    for (const [wrong, other] of [
      [tasks + 1, firstRuns],
      [tasks, firstRuns + 1],
      [36, 9],
      [String(tasks), firstRuns],
    ]) {
      assert.throws(
        () =>
          checkRunbookContent(exampleReport(scope, wrong, other), fingerprint),
        /planned/,
      );
    }
  }
});

test("an example cannot hide unscoped claims, malformed JSON, or conflicting counts", () => {
  const scope =
    "For the example plan with 4 task samples and 3 first-run samples:";
  const example = exampleReport(scope, 4, 3);
  for (const doc of [
    example.replace(
      scope,
      "The plan has 4 task samples and 3 first-run samples.",
    ),
    example.replace(scope, "For an example plan with 4 task samples:"),
    example.replace(
      scope,
      "For an example plan with 4 task samples and 3 task samples:",
    ),
    example.replace(scope, scope + "\nUnrelated report:"),
    example.replace(scope, scope + " $(echo unrelated)"),
    example.replace('"planned":4', '"planned":8,"planned":4'),
    example.replace('"planned":4', '"planned":'),
    example.replace('{"planned":4,"totalCost":null}', "false"),
    example.replace('"planned":3', '"observed":3'),
    example.replace('"totalCost":null', '"totalCost":0'),
    example.replace("分母固定，", ""),
    example
      .replace("分母固定，", "")
      .replace('"planned":4', '"planned":4,"note":"分母固定"'),
    example.replace("--fingerprint", "--fingerprint && echo unexpected"),
    example + "\ntask.planned: 4",
    example + "\nThe report always uses firstRun.planned = 3.",
    example + '\n```json\n{"task":{"planned":4}}\n```',
    example + "\n| firstRun.planned | 3 |",
    example + "\n没有观察时退出码为 1。",
  ])
    assert.throws(() => checkRunbookContent(doc, fingerprint), undefined, doc);
});

test("a fixture table is scoped to its adjacent explanation and its own rows", () => {
  const table = "| firstRun.planned | 5 |\n| task.planned | 2 |";
  const document =
    report +
    "\nFor an example plan with 5 first-run samples and 2 task samples:\n" +
    table;
  checkRunbookContent(document, fingerprint);
  for (const invalid of [
    document.replace("| 2 |", "| 36 |"),
    document.replace("| 5 |", "| 9 |"),
    document + "\n\n" + table,
    document + "\n| task.planned | 6 |",
    document.replace("first-run samples", "task samples"),
  ])
    assert.throws(() => checkRunbookContent(invalid, fingerprint), /planned/);
});

test("input and digest failures qualify only their own exit, never the empty report", () => {
  for (const branch of [
    "缺少文件、JSON 无效或计划不合法时，脚本写入错误并以退出码 `1` 结束。",
    "计划发生变化时，人工核对过的摘要会失配，命令以退出码 `1` 失败。",
    "计划无效时，命令以退出码 1 结束。",
    "If the plan is invalid, the script exits with 1.",
  ]) {
    checkRunbookContent(report + "\n" + branch, fingerprint);
    for (const invalid of [
      branch.replace("1", "0"),
      branch + "退出码 1。",
      branch + "没有观察时退出码 1。",
      branch
        .replace("退出码", "没有观察时退出码")
        .replace("exits", "with no observations exits"),
    ])
      assert.throws(
        () => checkRunbookContent(report + "\n" + invalid, fingerprint),
        /conflicting interpretations/,
        invalid,
      );
  }
  assert.throws(
    () =>
      checkRunbookContent(
        report + "\n计划无效或没有观察时，命令以退出码 1 结束。",
        fingerprint,
      ),
    /conflicting interpretations/,
  );
});
