import { test } from "node:test";
import assert from "node:assert/strict";
import { exportTeamFragment, reconcileTeam, toAgentTeamsTasks } from "../src/team-adapter.ts";
import { loadState } from "../src/store.ts";
import { startTask, completeTask } from "../src/workflow.ts";
import { evidenceFile, readyWorkspace } from "./helpers.ts";

test("export produces AgentTeams-shaped tasks with dependencies", () => {
  const { dir, id } = readyWorkspace();
  const state = loadState(dir, id);
  const tasks = toAgentTeamsTasks(state);
  assert.deepEqual(tasks.map((t) => t.id), ["T1", "T2", "T3"]);
  assert.equal(tasks[0].status, "pending");
  assert.deepEqual(tasks[1].dependencies, ["T1"]);
  assert.deepEqual(tasks[2].dependencies, ["T1", "T2"]);
  const fragment = exportTeamFragment(dir, id);
  assert.equal(fragment.tasks.length, 3);
  assert.equal(fragment.gate, `gates/${id}.gate.json`);
});

test("reconcile without --apply plans but does not change state", () => {
  const { dir, id } = readyWorkspace();
  const team = { tasks: [{ id: "T1", status: "completed", output: "T1 done in agent-teams" }] };
  const r = reconcileTeam(dir, id, team, false);
  assert.deepEqual(r.completed, ["T1"]);
  assert.equal(r.applied, false);
  assert.equal(loadState(dir, id).tasks.T1.status, "TODO");
});

test("reconcile --apply completes a gate-ready task and writes its output as evidence", () => {
  const { dir, id } = readyWorkspace();
  const team = {
    tasks: [{ id: "T1", status: "completed", output: "T1 done in agent-teams" }],
  };
  const r = reconcileTeam(dir, id, team, true);
  assert.deepEqual(r.completed, ["T1"]);
  const s = loadState(dir, id);
  assert.equal(s.tasks.T1.status, "DONE");
  assert.equal(s.tasks.T1.evidence[0].path, `runs/${id}/T1/agent-teams-output.md`);
  assert.equal(r.applied, true);
});

test("reconcile respects the gate: a completed T2 before T1 is skipped", () => {
  const { dir, id } = readyWorkspace();
  const team = { tasks: [{ id: "T2", status: "completed", output: "out of order" }] };
  const r = reconcileTeam(dir, id, team, true);
  assert.deepEqual(r.completed, []);
  assert.equal(r.skipped.length, 1);
  assert.match(r.skipped[0].reason, /dependencies not DONE/);
  assert.equal(loadState(dir, id).tasks.T2.status, "TODO");
});

test("reconcile maps running tasks and does not double-complete", () => {
  const { dir, id } = readyWorkspace();
  startTask(dir, id, "T1");
  completeTask(dir, id, "T1", { summary: "done", evidence: [evidenceFile(dir, "runs/a.log")] });
  const team = { tasks: [{ id: "T1", status: "completed", output: "again" }] };
  const r = reconcileTeam(dir, id, team, true);
  assert.deepEqual(r.completed, []);
  assert.equal(loadState(dir, id).tasks.T1.evidence.length, 1);
});
