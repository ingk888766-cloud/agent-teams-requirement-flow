/**
 * Adapter to DeepSeek Harness AgentTeams (github.com/NanmiCoder/dsh-agent-teams, MIT).
 *
 * Two directions, both explicit:
 *   export  — turn the requirement gate into AgentTeams-shaped task records (team-team task JSON fragments).
 *   reconcile — read an AgentTeams team.json (TeamState) and, with --apply, mark matching
 *               requirement tasks DONE when they are `completed` there (with the member output
 *               written as an evidence file). Gate order still applies.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FlowError, appendEvent, loadState, nowIso, toWorkspaceRelative, writeText } from "./store.ts";
import { blockingDependencies } from "./gate.ts";
import { completeTask, startTask } from "./workflow.ts";
import type { ReqState, TaskStatus } from "./types.ts";

/** AgentTeams TeamTask.status (lib/types/types.d.ts). */
export type AgentTeamsTaskStatus = "pending" | "claimed" | "in_progress" | "completed" | "failed" | "cancelled";

export interface AgentTeamsTask {
  id: string;
  subject: string;
  description: string;
  status: AgentTeamsTaskStatus;
  dependencies: string[];
  assignee?: string;
  output?: string;
}

const TO_TEAM: Record<TaskStatus, AgentTeamsTaskStatus> = {
  TODO: "pending",
  RUNNING: "in_progress",
  BLOCKED: "pending",
  FAILED: "failed",
  DONE: "completed",
};

export function toAgentTeamsTasks(state: ReqState): AgentTeamsTask[] {
  return state.taskOrder.map((id) => {
    const t = state.tasks[id];
    const out: AgentTeamsTask = {
      id: t.id,
      subject: t.title,
      description: `Requirement ${state.requirementId} — see tasks/${state.requirementId}/${t.id}.md and SPEC ${state.spec.file}. Dependencies must be DONE before this task can run (gate enforced by reqflow).`,
      status: TO_TEAM[t.status],
      dependencies: [...t.dependsOn],
    };
    if (t.status === "DONE" && t.summary) out.output = t.summary;
    if (t.status === "DONE" && t.assignee) out.assignee = t.assignee;
    return out;
  });
}

export interface TeamExport {
  requirementId: string;
  title: string;
  generatedAt: string;
  spec: string;
  gate: string | null;
  /** Create these with agent_teams_create_task (captain), in this order. */
  tasks: AgentTeamsTask[];
}

export function exportTeamFragment(dir: string, id: string): TeamExport {
  const state = loadState(dir, id);
  if (state.taskOrder.length === 0) {
    throw new FlowError(`requirement ${id} has no planned tasks yet (run "plan" after SPEC approval)`, 1);
  }
  const fragment: TeamExport = {
    requirementId: id,
    title: state.title,
    generatedAt: nowIso(),
    spec: state.spec.file,
    gate: state.gate?.file ?? null,
    tasks: toAgentTeamsTasks(state),
  };
  writeText(dir, `context/${id}/agent-teams-export.json`, JSON.stringify(fragment, null, 2) + "\n");
  appendEvent(dir, id, "team_exported", "agent:reqflow", { tasks: fragment.tasks.length, to: `context/${id}/agent-teams-export.json` });
  return fragment;
}

export interface TeamTaskLike {
  id: string;
  status?: string;
  output?: string;
  subject?: string;
  dependencies?: string[];
}

export interface ReconcileResult {
  requirementId: string;
  matched: number;
  completed: string[];
  skipped: { id: string; reason: string }[];
  unresolved: string[];
  applied: boolean;
}

/** Accept a bare team.json (TeamState) or a wrapper { tasks: [...] }. */
export function normalizeTeamFile(raw: unknown): TeamTaskLike[] {
  const obj = raw as { tasks?: unknown; team?: { tasks?: unknown } };
  const tasks = obj?.tasks ?? obj?.team?.tasks;
  if (!Array.isArray(tasks)) throw new FlowError("team file has no tasks[] array", 1);
  return tasks as TeamTaskLike[];
}

export function reconcileTeam(
  dir: string,
  id: string,
  raw: unknown,
  apply = false,
  actor = "agent:agent-teams",
): ReconcileResult {
  const state = loadState(dir, id);
  const teamTasks = normalizeTeamFile(raw);
  const result: ReconcileResult = { requirementId: id, matched: 0, completed: [], skipped: [], unresolved: [], applied: apply };
  const byId = new Map(teamTasks.map((t) => [t.id, t]));
  for (const tid of state.taskOrder) {
    const tt = byId.get(tid);
    const ours = state.tasks[tid];
    if (!tt) {
      if (ours.status !== "DONE") result.unresolved.push(tid);
      continue;
    }
    result.matched += 1;
    if (ours.status === "DONE") continue;
    if (tt.status !== "completed") {
      result.skipped.push({ id: tid, reason: `agent-teams status is ${tt.status ?? "unknown"}` });
      continue;
    }
    const blockers = blockingDependencies(loadState(dir, id), tid);
    if (blockers.length > 0) {
      result.skipped.push({ id: tid, reason: `reqflow gate: dependencies not DONE (${blockers.join(", ")})` });
      continue;
    }
    if (!apply) {
      result.completed.push(tid);
      continue;
    }
    const output = String(tt.output ?? "(no output recorded by agent-teams)");
    const evidencePath = `runs/${id}/${tid}/agent-teams-output.md`;
    writeText(dir, evidencePath, `# ${tid} · agent-teams output\n\nCaptured at ${nowIso()} from team.json.\n\n${output}\n`);
    const st = loadState(dir, id);
    // go through the normal gate path: start (requires dependencies DONE) then complete
    if (st.tasks[tid].status !== "RUNNING") {
      startTask(dir, id, tid, { assignee: actor, actor });
    }
    completeTask(dir, id, tid, {
      summary: `agent-teams task ${tid} completed: ${output.slice(0, 200)}`,
      evidence: [toWorkspaceRelative(dir, join(dir, evidencePath))],
      actor,
      kind: "notes",
    });
    result.completed.push(tid);
  }
  if (apply) {
    appendEvent(dir, id, "team_reconciled", actor, { matched: result.matched, completed: result.completed, skipped: result.skipped.length });
  }
  return result;
}
