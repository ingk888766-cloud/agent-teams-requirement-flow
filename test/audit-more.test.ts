import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { auditRequirement } from "../src/audit.ts";
import { exportTeamFragment, reconcileTeam } from "../src/team-adapter.ts";
import { initWorkspace, loadGate, loadState } from "../src/store.ts";
import { approveSpec, bindRequirement, draftSpec, planRequirement } from "../src/workflow.ts";
import { readyWorkspace } from "./helpers.ts";

function draftWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-audit-"));
  initWorkspace(dir, "audit");
  const prd = join(dir, "prd.md");
  writeFileSync(prd, "# PRD\n\n验收标准：x\n", "utf8");
  bindRequirement(dir, { title: "t", prdFile: prd, id: "REQ-001" });
  return dir;
}

test("audit on a freshly bound requirement: no spec hash / no gate yet (8 checks)", () => {
  const dir = draftWorkspace();
  const a = auditRequirement(dir, "REQ-001");
  assert.equal(a.checks.length, 8);
  assert.equal(a.checks.some((c) => c.name === "gate-state"), false);
  assert.equal(a.checks.some((c) => c.name === "task-files"), false);
  assert.match(a.checks.find((c) => c.name === "spec-hash")!.detail, /not approved yet/);
  assert.match(a.checks.find((c) => c.name === "gate-dag")!.detail, /no gate yet/);
  assert.equal(a.checks.find((c) => c.name === "spec-hash")!.ok, true);
});

test("audit detects a tampered SPEC after approval (spec-hash fails)", () => {
  const { dir, id } = readyWorkspace();
  assert.equal(auditRequirement(dir, id).ok, true);
  const specFile = join(dir, loadState(dir, id).spec.file);
  writeFileSync(specFile, "tampered\n", "utf8");
  const a = auditRequirement(dir, id);
  assert.equal(a.ok, false);
  const sh = a.checks.find((c) => c.name === "spec-hash")!;
  assert.equal(sh.ok, false);
  assert.match(sh.detail, /SPEC changed after approval/);
});

test("audit reports unreadable gate and missing task files", () => {
  const { dir, id } = readyWorkspace();
  rmSync(join(dir, loadState(dir, id).gate!.file));
  const a = auditRequirement(dir, id);
  assert.equal(a.checks.find((c) => c.name === "gate-dag")!.ok, false);
  const { dir: dir2, id: id2 } = readyWorkspace();
  const t1 = loadGate(dir2, loadState(dir2, id2)).nodes[0].taskFile;
  rmSync(join(dir2, t1));
  const a2 = auditRequirement(dir2, id2);
  const tf = a2.checks.find((c) => c.name === "task-files")!;
  assert.equal(tf.ok, false);
  assert.match(tf.detail, /missing:/);
});

test("export before plan throws; reconcile reports in-progress as skipped and missing as unresolved", () => {
  const dir = draftWorkspace();
  assert.throws(() => exportTeamFragment(dir, "REQ-001"), /no planned tasks yet/);
  const { dir: dir2, id: id2 } = readyWorkspace();
  const r = reconcileTeam(dir2, id2, { tasks: [{ id: "T1", status: "in_progress" }] }, false);
  assert.deepEqual(r.completed, []);
  assert.equal(r.matched, 1);
  assert.equal(r.skipped.length, 1);
  assert.match(r.skipped[0].reason, /status is in_progress/);
  assert.deepEqual(r.unresolved.sort(), ["T2", "T3"]);
});

test("plan rejects a task override that does not match the approved SPEC task block", () => {
  const dir = draftWorkspace();
  draftSpec(dir, "REQ-001");
  approveSpec(dir, "REQ-001", "alice");
  assert.throws(
    () => planRequirement(dir, "REQ-001", { taskInputs: [{ id: "X1", title: "injected", goal: "g", acceptance: ["a"], dependsOn: [] }] }),
    /must equal the approved SPEC task block/,
  );
  const state = loadState(dir, "REQ-001");
  assert.equal(state.phase, "SPEC_APPROVED");
  assert.equal(state.gate, null);
});
