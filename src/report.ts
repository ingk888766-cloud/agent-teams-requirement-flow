/**
 * Read-only requirement report: one Markdown page from state, gate, tasks,
 * evidence, metrics and the latest events. Never mutates the workspace.
 */
import { loadState, readEvents } from "./store.ts";
import { computeMetrics } from "./metrics.ts";
import { auditRequirement } from "./audit.ts";
import { gitStats } from "./vcs.ts";
import { junitFromFile } from "./junit.ts";

export function renderReport(
  dir: string,
  id: string,
  opts: { git?: boolean; since?: string; junit?: string } = {},
): string {
  const state = loadState(dir, id);
  const events = readEvents(dir, id);
  const m = computeMetrics(state, events);
  if (opts.git) m.vcs = gitStats(dir, opts.since ?? state.createdAt);
  if (opts.junit) m.tests = junitFromFile(opts.junit);
  const audit = auditRequirement(dir, id);
  const L: string[] = [];
  L.push(`# 需求报告 · ${id} · ${state.title}`);
  L.push("");
  L.push(`- 阶段：**${state.phase}** ｜ 代次：${state.gen} ｜ 创建：${state.createdAt} ｜ 更新：${state.updatedAt}`);
  L.push(`- PRD：${state.prd} ｜ SPEC：${state.spec.file} ｜ 门禁：${state.gate?.file ?? "（未生成）"}`);
  L.push(`- 审批：${state.spec.approvedBy ?? "（未审批）"}${state.spec.approvedAt ? ` @ ${state.spec.approvedAt}` : ""} ｜ 审批 hash：${state.spec.approvedHash ? state.spec.approvedHash.slice(0, 16) + "…" : "—"}`);
  L.push("");
  L.push("## 任务");
  L.push("");
  L.push("| 任务 | 标题 | 状态 | 依赖 | 尝试 | 证据 |");
  L.push("| --- | --- | --- | --- | --- | --- |");
  for (const tid of state.taskOrder) {
    const t = state.tasks[tid];
    L.push(`| ${tid} | ${t.title} | ${t.status} | ${t.dependsOn.join(", ") || "—"} | ${t.attempts} | ${t.evidence.length} |`);
  }
  L.push("");
  if (state.taskOrder.length === 0) L.push("（尚未 plan）");
  const evidenced = state.taskOrder.filter((k) => state.tasks[k].evidence.length > 0);
  if (evidenced.length) {
    L.push("### 证据");
    L.push("");
    for (const tid of evidenced) {
      for (const ev of state.tasks[tid].evidence) L.push(`- ${tid} · \`${ev.path}\`（${ev.kind}，${ev.at}，${ev.by}）`);
    }
    L.push("");
  }
  L.push("## 度量");
  L.push("");
  L.push(`- 完成度：${m.completion}（DONE ${m.tasks.DONE}/${m.tasks.total}）`);
  L.push(`- 证据 ${m.evidenceCount} ｜ 人工动作 ${m.humanInterventions} ｜ Agent 动作 ${m.agentActions} ｜ 门禁拒绝 ${m.gateDenials}`);
  L.push(`- lead time：${m.leadTimeMs ?? "—"} ms ｜ cycle time：${m.cycleTimeMs ?? "—"} ms`);
  if (m.vcs) L.push(`- VCS：commits ${m.vcs.commits} ｜ +${m.vcs.insertions} / -${m.vcs.deletions} ｜ files ${m.vcs.filesChanged}`);
  if (m.tests) L.push(`- 测试：tests ${m.tests.tests} ｜ failures ${m.tests.failures} ｜ errors ${m.tests.errors} ｜ skipped ${m.tests.skipped}（${m.tests.source}）`);
  L.push("");
  L.push("## 审计");
  L.push("");
  L.push(`- 结果：**${audit.ok ? "ok" : "FAILED"}**（${audit.checks.filter((c) => c.ok).length}/${audit.checks.length}）`);
  for (const c of audit.checks) if (!c.ok) L.push(`- ✗ ${c.name}：${c.detail}`);
  L.push("");
  L.push("## 最近事件");
  L.push("");
  for (const e of events.slice(-12)) L.push(`- #${e.seq} ${e.at} · ${e.action} · ${e.actor}${e.taskId ? ` · ${e.taskId}` : ""}`);
  L.push("");
  return L.join("\n");
}
