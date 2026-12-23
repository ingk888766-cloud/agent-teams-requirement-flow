/**
 * Gate DAG: validation, readiness and topological order.
 * Invariants: ids unique, dependencies exist, no cycles, and a task may only
 * run when every dependency is DONE.
 */
import type { Gate, GateNode, ReqState, TaskInput } from "./types.ts";

export interface DagCheck {
  ok: boolean;
  errors: string[];
}

/** Validate uniqueness, referential integrity and acyclicity. */
export function validateDag(nodes: { id: string; dependsOn: string[] }[]): DagCheck {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const n of nodes) {
    if (!n.id) errors.push("empty node id");
    else if (seen.has(n.id)) errors.push(`duplicate node id: ${n.id}`);
    seen.add(n.id);
  }
  for (const n of nodes) {
    if (n.dependsOn.includes(n.id)) errors.push(`${n.id} depends on itself`);
    for (const dep of n.dependsOn) {
      if (!seen.has(dep)) errors.push(`${n.id} depends on unknown node ${dep}`);
    }
  }
  const color = new Map<string, 0 | 1 | 2>();
  const visit = (id: string, stack: string[]): void => {
    const c = color.get(id) ?? 0;
    if (c === 1) {
      errors.push(`cycle detected: ${[...stack, id].join(" -> ")}`);
      return;
    }
    if (c === 2) return;
    color.set(id, 1);
    for (const dep of nodes.find((n) => n.id === id)?.dependsOn ?? []) visit(dep, [...stack, id]);
    color.set(id, 2);
  };
  for (const n of nodes) visit(n.id, []);
  return { ok: errors.length === 0, errors };
}

export function validateGate(gate: Gate): DagCheck {
  return validateDag(gate.nodes);
}

/** Validate task inputs before they become a gate. */
export function validateTaskInputs(tasks: TaskInput[]): DagCheck {
  const errors: string[] = [];
  const nodes: { id: string; dependsOn: string[] }[] = [];
  for (const t of tasks) {
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(t.id)) errors.push(`bad task id: ${t.id}`);
    if (!t.title?.trim()) errors.push(`${t.id}: title is required`);
    if (!t.goal?.trim()) errors.push(`${t.id}: goal is required`);
    if (!Array.isArray(t.acceptance) || t.acceptance.length === 0) {
      errors.push(`${t.id}: at least one acceptance criterion is required`);
    }
    nodes.push({ id: t.id, dependsOn: t.dependsOn ?? [] });
  }
  const dag = validateDag(nodes);
  errors.push(...dag.errors);
  return { ok: errors.length === 0, errors };
}

/** Kahn topological order; the graph must already be valid. */
export function topologicalOrder(nodes: GateNode[]): string[] {
  const indeg = new Map<string, number>();
  const children = new Map<string, string[]>();
  for (const n of nodes) {
    indeg.set(n.id, 0);
    children.set(n.id, []);
  }
  for (const n of nodes) {
    for (const dep of n.dependsOn) {
      children.get(dep)?.push(n.id);
      indeg.set(n.id, (indeg.get(n.id) ?? 0) + 1);
    }
  }
  const queue = nodes.filter((n) => (indeg.get(n.id) ?? 0) === 0).map((n) => n.id);
  const out: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    out.push(id);
    for (const child of children.get(id) ?? []) {
      const left = (indeg.get(child) ?? 1) - 1;
      indeg.set(child, left);
      if (left === 0) queue.push(child);
    }
  }
  if (out.length !== nodes.length) throw new Error("gate contains a cycle");
  return out;
}

/** Dependency IDs that are not DONE yet (gate blockers for this task). */
export function blockingDependencies(state: ReqState, taskId: string): string[] {
  const task = state.tasks[taskId];
  if (!task) return [];
  return task.dependsOn.filter((dep) => state.tasks[dep]?.status !== "DONE");
}

/** Tasks whose dependencies are all DONE and that are still TODO. */
export function readyTaskIds(state: ReqState): string[] {
  return state.taskOrder.filter(
    (id) => state.tasks[id].status === "TODO" && blockingDependencies(state, id).length === 0,
  );
}

/** True when every task is DONE. */
export function allDone(state: ReqState): boolean {
  return state.taskOrder.length > 0 && state.taskOrder.every((id) => state.tasks[id].status === "DONE");
}
