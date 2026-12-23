/**
 * Read-only multi-requirement board: one Markdown table for every requirement
 * in the workspace (phase, done/total, ready tasks, blocked tasks).
 */
import { listRequirementIds, loadState } from "./store.ts";
import { blockingDependencies, readyTaskIds } from "./gate.ts";

export function renderBoard(dir: string): string {
  const ids = listRequirementIds(dir);
  const lines: string[] = ["# 需求看板", ""];
  if (ids.length === 0) {
    lines.push("（空工作区：还没有需求）");
    return lines.join("\n") + "\n";
  }
  lines.push("| 需求 | 标题 | 阶段 | 完成 | 就绪 | 阻塞中 |");
  lines.push("| --- | --- | --- | --- | --- | --- |");
  for (const id of ids) {
    const s = loadState(dir, id);
    const done = s.taskOrder.filter((k) => s.tasks[k].status === "DONE").length;
    const blocked = s.taskOrder.filter((k) => s.tasks[k].status !== "DONE" && blockingDependencies(s, k).length > 0);
    const ready = readyTaskIds(s);
    lines.push(`| ${id} | ${s.title} | ${s.phase} | ${done}/${s.taskOrder.length} | ${ready.join(", ") || "—"} | ${blocked.join(", ") || "—"} |`);
  }
  return lines.join("\n") + "\n";
}
