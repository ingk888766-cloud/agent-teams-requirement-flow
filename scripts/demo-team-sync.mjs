// End-to-end AgentTeams sync demo:
//   reqflow plan -> export-team -> (simulated agent-teams team.json with T1 completed)
//   -> reconcile-team --apply (only gate-ready tasks are applied)
//   -> complete the remaining tasks with evidence -> DONE + audit ok.
//
// Usage: node scripts/demo-team-sync.mjs [target-dir]
// With no argument a fresh temp directory is used.
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { initWorkspace, loadState } from "../src/store.ts";
import {
  answerQuestion,
  approveSpec,
  bindRequirement,
  clarify,
  completeTask,
  draftSpec,
  planRequirement,
  startTask,
} from "../src/workflow.ts";
import { exportTeamFragment, reconcileTeam } from "../src/team-adapter.ts";
import { auditRequirement } from "../src/audit.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(tmpdir(), "reqflow-team-sync-"));
if (existsSync(join(dir, "reqflow.json"))) {
  console.error(`refusing to overwrite an existing workspace: ${dir}`);
  process.exit(1);
}

initWorkspace(dir, "team-sync-demo");
const prd = join(dir, "prd.md");
writeFileSync(
  prd,
  "# PRD：登录接口\n\n支持邮箱和密码登录，返回 token。\n\n验收标准：成功返回 200 与 token，密码错误返回 401。\n范围：不改注册流程。\n",
  "utf8",
);
bindRequirement(dir, { title: "登录接口", prdFile: prd, id: "REQ-001", actor: "human:demo-owner" });
clarify(dir, "REQ-001");
answerQuestion(dir, "REQ-001", "Q1", "成功返回 200 + token，失败返回 401", "human:demo-owner");
draftSpec(dir, "REQ-001");
approveSpec(dir, "REQ-001", "demo-owner");
planRequirement(dir, "REQ-001");
const exported = exportTeamFragment(dir, "REQ-001");

// What the AgentTeams captain would create with the exported fragment, and what
// the task board looks like after member T1 finishes (only T1 is completed).
const team = {
  id: "team-demo",
  tasks: [
    { id: "T1", subject: exported.tasks[0].subject, status: "completed", dependencies: [], output: "接口与数据模型定稿：POST /login {email,password} -> {token}" },
    { id: "T2", subject: exported.tasks[1].subject, status: "in_progress", dependencies: ["T1"] },
    { id: "T3", subject: exported.tasks[2].subject, status: "pending", dependencies: ["T1", "T2"] },
  ],
};
writeFileSync(join(dir, "team.json"), JSON.stringify(team, null, 2) + "\n", "utf8");

// Apply only what the gate allows: T1 becomes DONE (T2/T3 are not completed in team.json anyway).
const reconciled = reconcileTeam(dir, "REQ-001", team, true, "agent:agent-teams");

// The agent finishes T2 and T3 in gate order, each with a real evidence file.
for (const taskId of ["T2", "T3"]) {
  startTask(dir, "REQ-001", taskId, { assignee: "agent:member" });
  const rel = `runs/REQ-001/${taskId}/evidence.md`;
  mkdirSync(join(dir, rel, ".."), { recursive: true });
  writeFileSync(join(dir, rel), `# ${taskId} evidence\n\ncompleted by agent:member in the demo\n`, "utf8");
  completeTask(dir, "REQ-001", taskId, { summary: `${taskId} done`, evidence: [rel], actor: "agent:member" });
}

const audit = auditRequirement(dir, "REQ-001");
console.log(JSON.stringify({
  dir,
  exportedTasks: exported.tasks.map((t) => `${t.id}:${t.status}`),
  reconciled: { completed: reconciled.completed, skipped: reconciled.skipped, unresolved: reconciled.unresolved },
  phase: loadState(dir, "REQ-001").phase,
  auditOk: audit.ok,
}, null, 2));
if (!audit.ok) process.exit(1);
