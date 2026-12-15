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
