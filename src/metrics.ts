/**
 * Metrics: computed only from the state + the append-only event log.
 * (No self-reported numbers; see docs/DESIGN-NOTES.md §metrics.)
 */
import { readEvents, statusCounts, writeText, nowIso } from "./store.ts";
import { gitStats } from "./vcs.ts";
import { junitFromFile } from "./junit.ts";
import type { MetricsReport, PipelineEvent, ReqState } from "./types.ts";

export function computeMetrics(state: ReqState, events: PipelineEvent[]): MetricsReport {
  const counts = statusCounts(state);
  const total = state.taskOrder.length;
  let evidenceCount = 0;
  let cycleMs = 0;
  let cycleCount = 0;
  for (const t of Object.values(state.tasks)) {
    evidenceCount += t.evidence.length;
    if (t.startedAt && t.finishedAt) {
      cycleMs += Math.max(0, Date.parse(t.finishedAt) - Date.parse(t.startedAt));
      cycleCount += 1;
    }
  }
  const created = Date.parse(state.createdAt);
  const doneEvent = events.find((e) => e.action === "requirement_done");
  const humanInterventions = events.filter((e) => typeof e.actor === "string" && e.actor.startsWith("human:")).length;
  const agentActions = events.filter((e) => typeof e.actor === "string" && e.actor.startsWith("agent")).length;
  const gateDenials = events.filter((e) => e.action === "gate_denied").length;
  return {
    requirementId: state.requirementId,
    title: state.title,
    phase: state.phase,
    completion: total === 0 ? 0 : Number((counts.DONE / total).toFixed(4)),
    tasks: { total, ...counts },
    evidenceCount,
    humanInterventions,
    agentActions,
    gateDenials,
    leadTimeMs: doneEvent ? Math.max(0, Date.parse(doneEvent.at) - created) : null,
    cycleTimeMs: cycleCount === 0 ? null : Math.round(cycleMs / cycleCount),
    generatedAt: nowIso(),
  };
}

/**
 * Compute, persist to metrics/<ID>.json and return the report.
 * With `git: true` it adds VCS stats for the workspace (git log --numstat since
 * the requirement was created, or `since` when given).
 */
export function generateMetrics(
  dir: string,
  state: ReqState,
  opts: { git?: boolean; since?: string; junit?: string } = {},
): MetricsReport {
  const report = computeMetrics(state, readEvents(dir, state.requirementId));
  if (opts.git) report.vcs = gitStats(dir, opts.since ?? state.createdAt);
  if (opts.junit) report.tests = junitFromFile(opts.junit);
  writeText(dir, `metrics/${state.requirementId}.json`, JSON.stringify(report, null, 2) + "\n");
  return report;
}
