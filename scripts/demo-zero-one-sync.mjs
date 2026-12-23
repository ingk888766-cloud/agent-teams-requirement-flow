// Zero One sync demo: build a small requirement, export its owner dispatch,
// feed a Zero One task board result back, and show the gate still refuses skips.
// Usage: node scripts/demo-zero-one-sync.mjs
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initWorkspace, loadState } from "../src/store.ts";
import { answerQuestion, approveSpec, bindRequirement, clarify, draftSpec, planRequirement } from "../src/workflow.ts";
import { exportZeroOne, reconcileZeroOne } from "../src/zero-one.ts";
import { auditRequirement } from "../src/audit.ts";
import { statusView } from "../src/workflow.ts";

const dir = mkdtempSync(join(tmpdir(), "reqflow-zero-one-"));
initWorkspace(dir, "zero-one-sync-demo");
const prd = join(dir, "prd.md");
writeFileSync(prd, "# PRD：登录接口\n\n验收标准：成功返回 200。\n范围：不改注册流程。\n", "utf8");
bindRequirement(dir, { title: "登录接口", prdFile: prd, id: "REQ-001", actor: "human:demo-owner" });
clarify(dir, "REQ-001");
answerQuestion(dir, "REQ-001", "Q1", "返回 200", "human:demo-owner");
draftSpec(dir, "REQ-001");
approveSpec(dir, "REQ-001", "demo-owner");
planRequirement(dir, "REQ-001");

const dispatch = exportZeroOne(dir, "REQ-001");
console.log("dispatch:", JSON.stringify({ assignments: dispatch.assignments.map((a) => `${a.taskId}→${a.ownerId}`), to: "context/REQ-001/zero-one-dispatch.json" }));

// A Zero One board file where T1 is done, T2 is still in progress, T3 missing.
const board = {
  tasks: [
    { id: "T1", assignee: "hengce", status: "completed", output: "接口与数据模型定稿" },
    { id: "T2", assignee: "goushi", status: "in_progress" },
  ],
};
console.log("dry run:", JSON.stringify(reconcileZeroOne(dir, "REQ-001", board, false)));
// T2 is still in progress -> skipped; apply T1 only
const applied = reconcileZeroOne(dir, "REQ-001", board, true);
console.log("applied:", JSON.stringify(applied));
// Complete the rest directly with evidence so the demo ends DONE.
mkdirSync(join(dir, "runs"), { recursive: true });
for (const t of ["T2", "T3"]) {
  const { startTask, completeTask } = await import("../src/workflow.ts");
  startTask(dir, "REQ-001", t, { assignee: t === "T2" ? "goushi" : "hengyan" });
  writeFileSync(join(dir, "runs", `${t}.log`), "ok\n", "utf8");
  completeTask(dir, "REQ-001", t, { summary: "done", evidence: [`runs/${t}.log`] });
}
const st = loadState(dir, "REQ-001");
const audit = auditRequirement(dir, "REQ-001");
console.log("final:", JSON.stringify({ phase: st.phase, auditOk: audit.ok, ready: statusView(dir, "REQ-001").ready }));
