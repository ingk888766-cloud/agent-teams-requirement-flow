import { test } from "node:test";
import assert from "node:assert/strict";
import { rmSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { auditRequirement } from "../src/audit.ts";
import { startTask, completeTask } from "../src/workflow.ts";
import { loadState } from "../src/store.ts";
import { evidenceFile, readyWorkspace } from "./helpers.ts";

test("audit passes on a healthy workspace at TASKS_READY", () => {
  const { dir, id } = readyWorkspace();
  const r = auditRequirement(dir, id);
  assert.equal(r.ok, true, JSON.stringify(r.checks.filter((c) => !c.ok)));
});

test("audit passes after a full run and fails when SPEC or evidence is tampered with", () => {
  const { dir, id } = readyWorkspace();
  for (const t of ["T1", "T2", "T3"]) {
    startTask(dir, id, t);
    const rel = evidenceFile(dir, `runs/${t}.log`);
    completeTask(dir, id, t, { summary: "ok", evidence: [rel] });
  }
  assert.equal(auditRequirement(dir, id).ok, true);

  // tamper: edit the approved SPEC
  const state = loadState(dir, id);
  const specFile = join(dir, state.spec.file);
  const original = readFileSync(specFile, "utf8");
  writeFileSync(specFile, original + "\n<!-- silent edit -->\n", "utf8");
  const badSpec = auditRequirement(dir, id);
  assert.equal(badSpec.ok, false);
  assert.equal(badSpec.checks.find((c) => c.name === "spec-hash")?.ok, false);
  writeFileSync(specFile, original, "utf8");

  // tamper: delete an evidence file
  rmSync(join(dir, "runs/T2.log"));
  const badEvidence = auditRequirement(dir, id);
  assert.equal(badEvidence.ok, false);
  assert.equal(badEvidence.checks.find((c) => c.name === "evidence")?.ok, false);
});
