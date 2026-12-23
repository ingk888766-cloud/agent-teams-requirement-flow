import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FlowError, initWorkspace, loadState, readEvents } from "../src/store.ts";
import {
  answerQuestion,
  approveSpec,
  bindRequirement,
  blockTask,
  clarify,
  completeTask,
  draftSpec,
  failTask,
  planRequirement,
  reviseSpec,
  startTask,
} from "../src/workflow.ts";
import { PRD, evidenceFile, readyWorkspace } from "./helpers.ts";

function fresh(): string {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-test-"));
  initWorkspace(dir, "test");
  return dir;
}

test("phase walk: DRAFT → CLARIFYING → SPEC_READY → SPEC_APPROVED → TASKS_READY", () => {
  const dir = fresh();
  const prd = join(dir, "prd.md");
  writeFileSync(prd, PRD, "utf8");
  assert.equal(bindRequirement(dir, { title: "登录接口", prdFile: prd, id: "REQ-001" }).phase, "DRAFT");
  clarify(dir, "REQ-001");
  assert.equal(loadState(dir, "REQ-001").phase, "CLARIFYING");
  answerQuestion(dir, "REQ-001", "Q1", "200 + token");
  draftSpec(dir, "REQ-001");
  assert.equal(loadState(dir, "REQ-001").phase, "SPEC_READY");
  approveSpec(dir, "REQ-001", "tester");
  assert.equal(loadState(dir, "REQ-001").phase, "SPEC_APPROVED");
  const s = planRequirement(dir, "REQ-001");
  assert.equal(s.phase, "TASKS_READY");
  assert.deepEqual(s.taskOrder, ["T1", "T2", "T3"]);
});

test("plan is refused before SPEC approval", () => {
  const dir = fresh();
  const prd = join(dir, "prd.md");
  writeFileSync(prd, PRD, "utf8");
  bindRequirement(dir, { title: "x", prdFile: prd, id: "REQ-001" });
  draftSpec(dir, "REQ-001");
  assert.throws(() => planRequirement(dir, "REQ-001"), /SPEC_APPROVED/);
});

test("agent identities cannot approve a SPEC", () => {
  const dir = fresh();
  const prd = join(dir, "prd.md");
  writeFileSync(prd, PRD, "utf8");
  bindRequirement(dir, { title: "x", prdFile: prd, id: "REQ-001" });
  draftSpec(dir, "REQ-001");
  assert.throws(() => approveSpec(dir, "REQ-001", "agent:bot"), /human/);
  assert.throws(() => approveSpec(dir, "REQ-001", ""), /--by/);
  assert.equal(approveSpec(dir, "REQ-001", "tester").spec.approvedBy, "tester");
});

test("gate: a task cannot start until all dependencies are DONE", () => {
  const { dir, id } = readyWorkspace();
  assert.throws(
    () => startTask(dir, id, "T2", { assignee: "agent:member" }),
    (e: unknown) => e instanceof FlowError && e.code === 2,
  );
  const denied = readEvents(dir, id).filter((e) => e.action === "gate_denied");
  assert.equal(denied.length, 1);
  assert.match(String((denied[0].detail as { blockers?: string[] }).blockers), /T1/);
  const s = startTask(dir, id, "T1", { assignee: "agent:member" });
  assert.equal(s.tasks.T1.status, "RUNNING");
  assert.equal(s.tasks.T1.attempts, 1);
});

test("gate: completing requires a RUNNING task, a summary and an existing evidence file", () => {
  const { dir, id } = readyWorkspace();
  assert.throws(() => completeTask(dir, id, "T1", { summary: "x", evidence: ["missing.log"] }), /RUNNING/);
  startTask(dir, id, "T1", { assignee: "agent:member" });
  assert.throws(() => completeTask(dir, id, "T1", { summary: "", evidence: ["nope"] }), /summary/);
  assert.throws(() => completeTask(dir, id, "T1", { summary: "ok", evidence: ["does-not-exist.log"] }), /does not exist/);
  const rel = evidenceFile(dir, "runs/REQ-001/T1/out.log");
  const s = completeTask(dir, id, "T1", { summary: "done", evidence: [rel], actor: "agent:member" });
  assert.equal(s.tasks.T1.status, "DONE");
  assert.equal(s.tasks.T1.evidence.length, 1);
});

test("completing every task in order moves the requirement to DONE", () => {
  const { dir, id } = readyWorkspace();
  startTask(dir, id, "T1");
  completeTask(dir, id, "T1", { summary: "t1", evidence: [evidenceFile(dir, "runs/x/t1.log")] });
  assert.throws(() => startTask(dir, id, "T3"), (e: unknown) => e instanceof FlowError && e.code === 2);
  startTask(dir, id, "T2");
  completeTask(dir, id, "T2", { summary: "t2", evidence: [evidenceFile(dir, "runs/x/t2.log")] });
  startTask(dir, id, "T3");
  const s = completeTask(dir, id, "T3", { summary: "t3", evidence: [evidenceFile(dir, "runs/x/t3.log")] });
  assert.equal(s.phase, "DONE");
  const ev = readEvents(dir, id).map((e) => e.action);
  assert.deepEqual(ev.slice(-2), ["task_completed", "requirement_done"]);
});

test("fail then retry increments attempts; block records the reason", () => {
  const { dir, id } = readyWorkspace();
  startTask(dir, id, "T1");
  const s1 = failTask(dir, id, "T1", "flaky test");
  assert.equal(s1.phase, "FAILED");
  assert.equal(s1.tasks.T1.status, "FAILED");
  const s2 = startTask(dir, id, "T1");
  assert.equal(s2.tasks.T1.attempts, 2);
  assert.equal(s2.phase, "RUNNING");
  const s3 = blockTask(dir, id, "T1", "missing credentials");
  assert.equal(s3.phase, "BLOCKED");
  assert.equal(s3.tasks.T1.blockedReason, "missing credentials");
});

test("editing the SPEC after approval invalidates the approval (hash mismatch); revise bumps gen", () => {
  const dir = fresh();
  const prd = join(dir, "prd.md");
  writeFileSync(prd, PRD, "utf8");
  bindRequirement(dir, { title: "x", prdFile: prd, id: "REQ-001" });
  draftSpec(dir, "REQ-001");
  approveSpec(dir, "REQ-001", "tester");
  const specFile = join(dir, loadState(dir, "REQ-001").spec.file);
  writeFileSync(specFile, readFileSync(specFile, "utf8") + "\n<!-- edited after approval -->\n", "utf8");
  assert.throws(() => planRequirement(dir, "REQ-001"), /changed after approval/);
  const revised = reviseSpec(dir, "REQ-001", "tester");
  assert.equal(revised.gen, 2);
  assert.equal(revised.phase, "SPEC_READY");
  approveSpec(dir, "REQ-001", "tester");
  assert.equal(planRequirement(dir, "REQ-001").phase, "TASKS_READY");
});
