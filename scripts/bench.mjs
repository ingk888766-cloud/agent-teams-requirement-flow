// Quick performance smoke: a chain of N tasks through plan → N×(start+complete) → audit → export → report → board.
// Usage: node scripts/bench.mjs [N]   (default 120)
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initWorkspace, loadState } from "../src/store.ts";
import { approveSpec, bindRequirement, completeTask, draftSpec, planRequirement, startTask } from "../src/workflow.ts";
import { auditRequirement } from "../src/audit.ts";
import { exportTeamFragment } from "../src/team-adapter.ts";
import { renderReport } from "../src/report.ts";
import { renderBoard } from "../src/board.ts";

const N = Number(process.argv[2] ?? 120);
if (!Number.isInteger(N) || N < 1 || N > 2000) {
  console.error("N must be an integer 1..2000");
  process.exit(1);
}
const dir = mkdtempSync(join(tmpdir(), "reqflow-bench-"));
initWorkspace(dir, "bench");
const prd = join(dir, "prd.md");
writeFileSync(prd, "# PRD：bench\n\n验收标准：x\n", "utf8");
bindRequirement(dir, { title: `bench-${N}`, prdFile: prd, id: "REQ-001" });
draftSpec(dir, "REQ-001");
const specPath = join(dir, "specs", "REQ-001.spec.md");
const spec = readFileSync(specPath, "utf8");
const m = /```json\s*\n([\s\S]*?)\n```/.exec(spec);
if (!m) throw new Error("no json block in drafted SPEC");
const tasks = Array.from({ length: N }, (_, i) => ({
  id: `T${i + 1}`,
  title: `task ${i + 1}`,
  goal: "g",
  acceptance: ["a"],
  dependsOn: i === 0 ? [] : [`T${i}`],
}));
writeFileSync(specPath, spec.replace(m[0], "```json\n" + JSON.stringify({ tasks }) + "\n```"), "utf8");
approveSpec(dir, "REQ-001", "bench");

let t0 = performance.now();
planRequirement(dir, "REQ-001");
const planMs = performance.now() - t0;

mkdirSync(join(dir, "runs"), { recursive: true });
t0 = performance.now();
for (let i = 1; i <= N; i++) {
  startTask(dir, "REQ-001", `T${i}`);
  writeFileSync(join(dir, "runs", `T${i}.log`), "ok\n", "utf8");
  completeTask(dir, "REQ-001", `T${i}`, { summary: "ok", evidence: [`runs/T${i}.log`] });
}
const runMs = performance.now() - t0;

t0 = performance.now();
const audit = auditRequirement(dir, "REQ-001");
const auditMs = performance.now() - t0;
t0 = performance.now();
const exported = exportTeamFragment(dir, "REQ-001");
const exportMs = performance.now() - t0;
t0 = performance.now();
const report = renderReport(dir, "REQ-001");
const reportMs = performance.now() - t0;
const board = renderBoard(dir);
const state = loadState(dir, "REQ-001");

console.log(JSON.stringify({
  N,
  phase: state.phase,
  planMs: Math.round(planMs),
  runMs: Math.round(runMs),
  perTaskMs: Number((runMs / N).toFixed(2)),
  auditMs: Math.round(auditMs),
  exportMs: Math.round(exportMs),
  reportMs: Math.round(reportMs),
  auditOk: audit.ok,
  auditChecks: audit.checks.length,
  exportedTasks: exported.tasks.length,
  reportChars: report.length,
  boardHasRow: board.includes("| REQ-001 |"),
}, null, 2));
if (!audit.ok || state.phase !== "DONE" || exported.tasks.length !== N) process.exit(1);
