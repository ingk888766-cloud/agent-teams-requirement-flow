/**
 * Audit: verify the pipeline invariants against state, files and events.
 * Every check reports what it looked at, so a failing audit points at the file.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadGate, loadState, readEvents, sha256 } from "./store.ts";
import { allDone, validateGate } from "./gate.ts";
import type { AuditCheck, AuditReport } from "./types.ts";

export function auditRequirement(dir: string, id: string): AuditReport {
  const state = loadState(dir, id);
  const events = readEvents(dir, id);
  const checks: AuditCheck[] = [];
  const add = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail });

  // 1. SPEC hash equals the approved hash (the contract cannot drift silently)
  if (state.spec.approvedHash) {
    const specPath = join(dir, state.spec.file);
    const ok = existsSync(specPath) && sha256(readFileSync(specPath, "utf8")) === state.spec.approvedHash;
    add("spec-hash", ok, ok ? `approved hash ${state.spec.approvedHash.slice(0, 12)}… matches ${state.spec.file}` : "SPEC changed after approval");
  } else {
    add("spec-hash", state.phase === "DRAFT" || state.phase === "CLARIFYING" || state.phase === "SPEC_READY", `not approved yet (phase ${state.phase})`);
  }

  // 2. Gate is a valid DAG and agrees with the task state
  if (state.gate) {
    try {
      const gate = loadGate(dir, state);
      const dag = validateGate(gate);
      add("gate-dag", dag.ok, dag.ok ? `${gate.nodes.length} nodes, acyclic` : dag.errors.join("; "));
      const mismatch = gate.nodes.filter((n) => {
        const t = state.tasks[n.id];
        return !t || JSON.stringify(t.dependsOn) !== JSON.stringify(n.dependsOn);
      });
      add("gate-state", mismatch.length === 0, mismatch.length === 0 ? "gate nodes == state tasks" : `mismatch: ${mismatch.map((n) => n.id).join(", ")}`);
      const missingFiles = gate.nodes.filter((n) => !existsSync(join(dir, n.taskFile)));
      add("task-files", missingFiles.length === 0, missingFiles.length === 0 ? "all task files exist" : `missing: ${missingFiles.map((n) => n.taskFile).join(", ")}`);
    } catch (e) {
      add("gate-dag", false, String(e));
    }
  } else {
    add("gate-dag", state.phase === "DRAFT" || state.phase === "CLARIFYING" || state.phase === "SPEC_READY" || state.phase === "SPEC_APPROVED", `no gate yet (phase ${state.phase})`);
  }

  // 3. Every DONE task has evidence and the evidence files exist
  const badDone: string[] = [];
  const missingEvidence: string[] = [];
  for (const t of Object.values(state.tasks)) {
    if (t.status === "DONE" && t.evidence.length === 0) badDone.push(t.id);
    for (const ev of t.evidence) if (!existsSync(join(dir, ev.path))) missingEvidence.push(`${t.id}:${ev.path}`);
  }
  add("evidence", badDone.length === 0 && missingEvidence.length === 0, badDone.length || missingEvidence.length ? `no evidence: ${badDone.join(",") || "-"}; missing files: ${missingEvidence.join(",") || "-"}` : "every DONE task has evidence files on disk");

  // 4. No task was started before the SPEC was approved
  const approveSeq = events.find((e) => e.action === "spec_approved")?.seq ?? Number.POSITIVE_INFINITY;
  const early = events.filter((e) => e.action === "task_started" && e.seq < approveSeq);
  add("approval-before-execution", early.length === 0, early.length === 0 ? "no task start before spec approval" : `${early.length} task start(s) before approval`);

  // 5. No gate-denied start was ever made effective (each task_started must have all deps DONE earlier)
  //    We replay: a task's start requires all dependencies to have completed before that seq.
  const completedSeq = new Map<string, number>();
  for (const e of events) if (e.action === "task_completed" && e.taskId) completedSeq.set(e.taskId, e.seq);
  const violations: string[] = [];
  for (const e of events) {
    if (e.action !== "task_started" || !e.taskId) continue;
    const t = state.tasks[e.taskId];
    for (const dep of t?.dependsOn ?? []) {
      const ds = completedSeq.get(dep);
      if (ds === undefined || ds > e.seq) violations.push(`${e.taskId}@${e.seq} needs ${dep}`);
    }
  }
  add("gate-order", violations.length === 0, violations.length === 0 ? "starts only after dependencies completed" : violations.join("; "));

  // 6. DONE phase ⇔ all tasks DONE
  const phaseDone = state.phase === "DONE";
  const allOk = allDone(state);
  add("phase-done", phaseDone === allOk, `phase=${state.phase}, allDone=${allOk}`);

  // 7. State and event log agree on the requirement id
  const wrongId = events.filter((e) => e.requirementId !== id).length;
  add("event-ids", wrongId === 0 && events.length > 0, `${events.length} events, ${wrongId} with a foreign requirement id`);

  // 8. Event seq is contiguous (1..n): no audit line was lost or rewritten
  const seqOk = events.length > 0 && events.every((e, i) => e.seq === i + 1);
  add("event-seq", seqOk, seqOk ? `seq 1..${events.length} contiguous` : "event seq is not contiguous");

  return { requirementId: id, ok: checks.every((c) => c.ok), checks };
}
