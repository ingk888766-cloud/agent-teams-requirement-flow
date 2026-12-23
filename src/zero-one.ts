/**
 * Zero One company adapter.
 *
 * The Zero One collective-intelligence plugin (zero-one-company-evolution) organises
 * work around a fixed roster of owner positions (零壹 / 衡策 / 构实 / 知序 / 守衡 / 明鉴 /
 * 知衡 / 慎行 / 衡账 / 衡图 / 衡验). This module maps requirement tasks onto those
 * owners and writes a dispatch fragment for the company task board; the reverse
 * direction reads the company's team.json tasks[] back into requirement state
 * (the gate is still enforced: completed + dependencies DONE).
 */
import { copyFileSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FlowError, appendEvent, loadState, nowIso, toWorkspaceRelative, writeText } from "./store.ts";
import { blockingDependencies } from "./gate.ts";
import { completeTask, startTask } from "./workflow.ts";
import type { TaskInput, TaskStatus } from "./types.ts";

export interface ZeroOneOwner {
  id: string;
  displayName: string;
  role: string;
  scenes: string[];
  owns: string[];
}

/** Built-in snapshot of the Zero One roster (owners.json, team zero-one-company-ws2). */
export const ZERO_ONE_OWNERS: ZeroOneOwner[] = [
  { id: "zero-one", displayName: "零壹", role: "全栈物联网工程助教与同伴（宿主 persona）", scenes: ["dispatch:coordination", "neuron:memory-owner"], owns: ["派工与改派", "组织层判据一致性"] },
  { id: "hengce", displayName: "衡策", role: "工程与架构", scenes: ["dispatch:architecture", "review:performance"], owns: ["契约冻结与 DAG 设计", "接口取舍", "性能复核"] },
  { id: "goushi", displayName: "构实", role: "工程与运行（平台后端与接口）", scenes: ["dispatch:backend", "dispatch:data", "neuron:tool-runtime"], owns: ["后端接口与数据契约", "工具运行接线"] },
  { id: "zhixu", displayName: "知序", role: "工程与成长（知识记忆与文档）", scenes: ["dispatch:memory", "dispatch:docs", "neuron:growth"], owns: ["成员私有/共享记忆与来源校验", "文档与教程交付"] },
  { id: "shouheng", displayName: "守衡", role: "工程与运行（可靠性与恢复）", scenes: ["dispatch:runtime", "neuron:recovery"], owns: ["有界执行与停止恢复", "运行故障处置"] },
  { id: "mingjian", displayName: "明鉴", role: "独立质量", scenes: ["dispatch:quality-review", "review:acceptance"], owns: ["复核他人实现并给 verdict", "模拟甲方验收执行"] },
  { id: "zhiheng", displayName: "知衡", role: "客户与产品（需求与 UX）", scenes: ["dispatch:product", "dispatch:ux"], owns: ["需求确认与范围边界", "UX 场景与验收场景"] },
  { id: "shenxing", displayName: "慎行", role: "独立安全", scenes: ["dispatch:security", "review:admission"], owns: ["权限边界与准入核查", "隐私/IP 风险提示"] },
  { id: "hengzhang", displayName: "衡账", role: "客户与经营（成本与商务）", scenes: ["dispatch:cost", "dispatch:business"], owns: ["成本与人时测算", "商务输入"] },
  { id: "hengtu", displayName: "衡图", role: "客户与体验（界面与可视化）", scenes: ["dispatch:ui", "dispatch:visual-evidence"], owns: ["界面/可视化实现", "界面可用性自测与证据"] },
  { id: "hengyan", displayName: "衡验", role: "工程与交付（发布与验收）", scenes: ["dispatch:release", "review:activation"], owns: ["发布清单与版本", "激活回读与回滚步骤"] },
];

/** Load a roster from an owners.json ({owners:[...]}) file; falls back to the built-in snapshot. */
export function loadZeroOneOwners(ownersFile?: string): ZeroOneOwner[] {
  if (!ownersFile) return ZERO_ONE_OWNERS;
  const raw = JSON.parse(readFileSync(ownersFile, "utf8")) as { owners?: Record<string, unknown>[] };
  if (!Array.isArray(raw.owners) || raw.owners.length === 0) throw new FlowError(`owners file has no owners[] array: ${ownersFile}`, 1);
  return raw.owners.map((o) => {
    const routing = (o.routing ?? {}) as { owns?: string[] };
    return {
      id: String(o.id),
      displayName: String(o.displayName ?? o.id),
      role: String(o.role ?? ""),
      scenes: Array.isArray(o.scenes) ? (o.scenes as string[]) : [],
      owns: Array.isArray(routing.owns) ? routing.owns : [],
    };
  });
}

interface OwnerRule {
  re: RegExp;
  ownerId: string;
  scene: string;
  why: string;
}

const OWNER_RULES: OwnerRule[] = [
  { re: /界面|可视化|\bUI\b|交互/i, ownerId: "hengtu", scene: "dispatch:ui", why: "界面 / 可视化归衡图" },
  { re: /安全|权限|准入|隐私|风险/i, ownerId: "shenxing", scene: "dispatch:security", why: "安全归慎行" },
  { re: /成本|商务|人时|预算/i, ownerId: "hengzhang", scene: "dispatch:cost", why: "成本归衡账" },
  { re: /文档|知识|记忆|教程/i, ownerId: "zhixu", scene: "dispatch:docs", why: "文档 / 知识归知序" },
  { re: /测试|回归|验收|发布|激活/i, ownerId: "hengyan", scene: "dispatch:release", why: "验收 / 发布归衡验" },
  { re: /质量|复核|review/i, ownerId: "mingjian", scene: "dispatch:quality-review", why: "独立质量归明鉴" },
  { re: /可靠|恢复|故障|运维/i, ownerId: "shouheng", scene: "dispatch:runtime", why: "可靠性与恢复归守衡" },
  { re: /SPEC|契约|架构|接口|DAG|规划|门禁/i, ownerId: "hengce", scene: "dispatch:architecture", why: "架构与契约归衡策" },
  { re: /实现|编码|开发|后端|数据模型|修复|bug/i, ownerId: "goushi", scene: "dispatch:backend", why: "实现与接线归构实" },
  { re: /需求|范围|澄清|用户|UX/i, ownerId: "zhiheng", scene: "dispatch:product", why: "需求与范围归知衡" },
];

export interface OwnerSuggestion {
  ownerId: string;
  displayName: string;
  scene: string;
  why: string;
}

/** Pick the Zero One owner a task belongs to (by title keywords, deterministic, falls back to 零壹). */
export function suggestOwner(task: Pick<TaskInput, "title">, owners: ZeroOneOwner[] = ZERO_ONE_OWNERS): OwnerSuggestion {
  const byId = new Map(owners.map((o) => [o.id, o]));
  for (const rule of OWNER_RULES) {
    if (rule.re.test(task.title) && byId.has(rule.ownerId)) {
      return { ownerId: rule.ownerId, displayName: byId.get(rule.ownerId)!.displayName, scene: rule.scene, why: rule.why };
    }
  }
  const fallback = byId.get("zero-one") ?? owners[0];
  return { ownerId: fallback ? fallback.id : "zero-one", displayName: fallback ? fallback.displayName : "零壹", scene: "dispatch:coordination", why: "未命中专业场景，默认归零壹协调" };
}

export function ownerDisplay(assignee: string | null | undefined, owners: ZeroOneOwner[] = ZERO_ONE_OWNERS): string {
  if (!assignee) return "";
  const o = owners.find((x) => x.id === assignee);
  return o ? `${o.displayName}（${o.id}）` : assignee;
}

const TO_BOARD: Record<TaskStatus, string> = {
  TODO: "pending",
  RUNNING: "in_progress",
  BLOCKED: "pending",
  FAILED: "failed",
  DONE: "completed",
};

export interface ZeroOneTask {
  id: string;
  subject: string;
  description: string;
  status: string;
  dependencies: string[];
  assignee: string;
  ref: string;
}

export interface ZeroOneAssignment {
  taskId: string;
  ownerId: string;
  displayName: string;
  scene: string;
  why: string;
}

export interface ZeroOneDispatch {
  requirementId: string;
  title: string;
  generatedAt: string;
  spec: string;
  gate: string | null;
  owners: ZeroOneOwner[];
  assignments: ZeroOneAssignment[];
  tasks: ZeroOneTask[];
}

export function buildZeroOneDispatch(dir: string, id: string, ownersFile?: string): ZeroOneDispatch {
  const state = loadState(dir, id);
  const owners = loadZeroOneOwners(ownersFile);
  const assignments: ZeroOneAssignment[] = state.taskOrder.map((tid) => {
    const t = state.tasks[tid];
    const s = suggestOwner({ title: t.title }, owners);
    return { taskId: tid, ownerId: s.ownerId, displayName: s.displayName, scene: s.scene, why: s.why };
  });
  const byTask = new Map(assignments.map((a) => [a.taskId, a]));
  return {
    requirementId: id,
    title: state.title,
    generatedAt: nowIso(),
    spec: state.spec.file,
    gate: state.gate?.file ?? null,
    owners,
    assignments,
    tasks: state.taskOrder.map((tid) => {
      const t = state.tasks[tid];
      const a = byTask.get(tid)!;
      return {
        id: tid,
        subject: t.title,
        description: `reqflow ${id} ${tid} → ${a.displayName}（${a.ownerId}，${a.scene}）. See tasks/${id}/${tid}.md and ${state.spec.file}. Dependencies must be DONE before this task can run (gate enforced by reqflow). [reqflow:${id}:${tid}]`,
        status: TO_BOARD[t.status],
        dependencies: [...t.dependsOn],
        assignee: a.ownerId,
        ref: `[reqflow:${id}:${tid}]`,
      };
    }),
  };
}

/** Write context/<ID>/zero-one-dispatch.json (a dispatch fragment for the Zero One task board). */
export function exportZeroOne(dir: string, id: string, opts: { ownersFile?: string } = {}): ZeroOneDispatch {
  const state = loadState(dir, id);
  if (state.taskOrder.length === 0) {
    throw new FlowError(`requirement ${id} has no planned tasks yet (run "plan" after SPEC approval)`, 1);
  }
  const fragment = buildZeroOneDispatch(dir, id, opts.ownersFile);
  writeText(dir, `context/${id}/zero-one-dispatch.json`, JSON.stringify(fragment, null, 2) + "\n");
  appendEvent(dir, id, "zero_one_exported", "agent:reqflow", { tasks: fragment.tasks.length, to: `context/${id}/zero-one-dispatch.json` });
  return fragment;
}

export interface ZeroOneTaskLike {
  id?: string;
  ref?: string;
  status?: string;
  output?: string;
  subject?: string;
  dependencies?: string[];
  assignee?: string;
  description?: string;
}

export interface ZeroOneReconcileResult {
  requirementId: string;
  matched: number;
  completed: string[];
  skipped: { id: string; reason: string }[];
  unresolved: string[];
  applied: boolean;
}

/** Accept a team.json ({tasks:[...]}), a company wrapper ({team:{tasks:[...]}}) or an export ({tasks:[...]}). */
export function normalizeBoardFile(raw: unknown): ZeroOneTaskLike[] {
  const obj = raw as { tasks?: unknown; team?: { tasks?: unknown } };
  const tasks = obj?.tasks ?? obj?.team?.tasks;
  if (!Array.isArray(tasks)) throw new FlowError("board file has no tasks[] array", 1);
  return tasks as ZeroOneTaskLike[];
}

function findBoardTask(tasks: ZeroOneTaskLike[], id: string, tid: string): ZeroOneTaskLike | undefined {
  const ref = `[reqflow:${id}:${tid}]`;
  return tasks.find((t) => t.id === tid || t.id === `${id}:${tid}` || t.ref === ref || (typeof t.description === "string" && t.description.includes(ref)));
}

/**
 * Backfill the requirement from a Zero One task board file (team.json / dispatch with results).
 * Only a `completed` board task whose requirement dependencies are DONE is applied; the
 * board output becomes an evidence file. `apply=false` is a dry run.
 */
export function reconcileZeroOne(
  dir: string,
  id: string,
  raw: unknown,
  apply = false,
  actor = "agent:zero-one",
): ZeroOneReconcileResult {
  const state = loadState(dir, id);
  const board = normalizeBoardFile(raw);
  const result: ZeroOneReconcileResult = { requirementId: id, matched: 0, completed: [], skipped: [], unresolved: [], applied: apply };
  for (const tid of state.taskOrder) {
    const bt = findBoardTask(board, id, tid);
    const ours = state.tasks[tid];
    if (!bt) {
      if (ours.status !== "DONE") result.unresolved.push(tid);
      continue;
    }
    result.matched += 1;
    if (ours.status === "DONE") continue;
    if (bt.status !== "completed") {
      result.skipped.push({ id: tid, reason: `zero-one board status is ${bt.status ?? "unknown"}` });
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
    const output = String(bt.output ?? "(no output recorded on the zero-one board)");
    const evidencePath = `runs/${id}/${tid}/zero-one-output.md`;
    writeText(dir, evidencePath, `# ${tid} · zero-one output\n\nCaptured at ${nowIso()} from the Zero One task board.\n\n${output}\n`);
    const st = loadState(dir, id);
    if (st.tasks[tid].status !== "RUNNING") {
      startTask(dir, id, tid, { assignee: st.tasks[tid].assignee ?? actor, actor });
    }
    completeTask(dir, id, tid, {
      summary: `zero-one task ${tid} completed: ${output.slice(0, 200)}`,
      evidence: [toWorkspaceRelative(dir, join(dir, evidencePath))],
      actor,
      kind: "notes",
    });
    result.completed.push(tid);
  }
  if (apply) {
    appendEvent(dir, id, "zero_one_reconciled", actor, { matched: result.matched, completed: result.completed, skipped: result.skipped.length });
  }
  return result;
}


export interface ZeroOnePushResult {
  teamFile: string;
  dryRun: boolean;
  added: { taskId: string; boardId: string; assignee: string; dependsOn: string[] }[];
  existing: { taskId: string; boardId: string }[];
  taskSeq: number;
  backup?: string;
}

/**
 * Push the requirement's dispatch into a Zero One task board (team.json): append one
 * pending task per reqflow task (assignee = owner id, dependencies = board ids in DAG
 * order, description keeps the [reqflow:ID:T] ref). Dry run by default; `apply` writes
 * atomically after a .bak-reqflow-<ts> backup. Existing tasks matched by ref are skipped
 * (idempotent). Never modifies anything but the given team file (and our event log).
 */
export function pushZeroOneBoard(
  dir: string,
  id: string,
  teamFile: string,
  apply = false,
  opts: { ownersFile?: string } = {},
): ZeroOnePushResult {
  const dispatch = buildZeroOneDispatch(dir, id, opts.ownersFile);
  if (dispatch.tasks.length === 0) throw new FlowError(`requirement ${id} has no planned tasks yet (run "plan" after SPEC approval)`, 1);
  const raw = JSON.parse(readFileSync(teamFile, "utf8")) as { tasks?: unknown; taskSeq?: number; [k: string]: unknown };
  if (!Array.isArray(raw.tasks)) throw new FlowError("team file has no tasks[] array", 1);
  const board = raw.tasks as (ZeroOneTaskLike & { id: string; subject?: string; description?: string; status?: string; assignee?: string; dependencies?: string[] })[];
  const byTask = new Map<string, string>();
  const existing: { taskId: string; boardId: string }[] = [];
  for (const t of dispatch.tasks) {
    const hit = board.find((b) => b.id === t.id || b.id === `${id}:${t.id}` || b.ref === t.ref || (typeof b.description === "string" && b.description.includes(t.ref)));
    if (hit) {
      byTask.set(t.id, hit.id);
      existing.push({ taskId: t.id, boardId: hit.id });
    }
  }
  let seq = Number(raw.taskSeq ?? 0) || 0;
  for (const b of board) {
    const m = /^t(\d+)$/.exec(String(b.id));
    if (m) seq = Math.max(seq, Number(m[1]));
  }
  const now = Date.now();
  const added: ZeroOnePushResult["added"] = [];
  for (const t of dispatch.tasks) {
    if (byTask.has(t.id)) continue;
    const depIds = t.dependencies.map((dep) => {
      const bid = byTask.get(dep);
      if (!bid) throw new FlowError(`cannot push ${id} ${t.id}: dependency ${dep} is not on the board yet (push in DAG order)`, 1);
      return bid;
    });
    seq += 1;
    const boardId = `t${seq}`;
    byTask.set(t.id, boardId);
    added.push({ taskId: t.id, boardId, assignee: t.assignee, dependsOn: depIds });
    if (apply) {
      board.push({
        id: boardId,
        subject: t.subject,
        description: t.description,
        status: "pending",
        assignee: t.assignee,
        dependencies: depIds,
        attempt: 0,
        createdAt: now,
        updatedAt: now,
        kind: "work",
      });
    }
  }
  let backup: string | undefined;
  if (apply && added.length > 0) {
    raw.tasks = board;
    raw.taskSeq = seq;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    backup = `${teamFile}.bak-reqflow-${stamp}`;
    copyFileSync(teamFile, backup);
    const tmp = `${teamFile}.tmp-${process.pid}`;
    writeFileSync(tmp, JSON.stringify(raw, null, 2) + "\n", "utf8");
    renameSync(tmp, teamFile);
    appendEvent(dir, id, "zero_one_pushed", "agent:reqflow", { added: added.length, taskSeq: seq });
  }
  return { teamFile, dryRun: !apply, added, existing, taskSeq: seq, ...(backup ? { backup } : {}) };
}
