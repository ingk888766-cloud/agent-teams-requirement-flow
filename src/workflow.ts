/**
 * The requirement pipeline state machine.
 *
 *   DRAFT → CLARIFYING → SPEC_READY → SPEC_APPROVED → TASKS_READY → RUNNING
 *         → (BLOCKED | FAILED) → RUNNING → DONE
 *
 * Hard gates (no bypass switch):
 *   - plan      requires SPEC_APPROVED and the SPEC hash must equal the approved hash.
 *   - start     requires every dependency of the task to be DONE.
 *   - complete  requires the task to be RUNNING and at least one existing evidence file.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  FlowError,
  acquireWorkspaceLock,
  allocateRequirementId,
  appendEvent,
  assertRequirementId,
  loadConfig,
  loadState,
  nowIso,
  readEvents,
  saveState,
  sha256,
  toWorkspaceRelative,
  writeText,
} from "./store.ts";
import { allDone, blockingDependencies, readyTaskIds, topologicalOrder, validateTaskInputs } from "./gate.ts";
import {
  clarificationQuestions,
  defaultTasks,
  parseSpecTasks,
  renderSpec,
  renderTaskFile,
  type QaItem,
} from "./spec.ts";
import type { Evidence, Gate, Phase, ReqState, TaskInput, TaskState } from "./types.ts";

const DEFAULT_ACTOR = "agent:reqflow";

function requirePhase(state: ReqState, allowed: Phase[], action: string): void {
  if (!allowed.includes(state.phase)) {
    throw new FlowError(
      `cannot ${action}: requirement ${state.requirementId} is in phase ${state.phase} (needs ${allowed.join(" | ")})`,
      1,
    );
  }
}

function writeQa(dir: string, id: string, qa: QaItem[]): void {
  writeText(dir, `requirements/${id}/qa.json`, JSON.stringify(qa, null, 2) + "\n");
  const lines = [`# ${id} · 需求澄清（Q&A）`, ""];
  for (const q of qa) {
    lines.push(`## ${q.id}：${q.question}`);
    lines.push(q.answer ? `**答（${q.answeredBy}，${q.answeredAt}）：** ${q.answer}` : "**答：**（未回答）");
    lines.push("");
  }
  writeText(dir, `requirements/${id}/qa.md`, lines.join("\n"));
}

function readQa(dir: string, id: string): QaItem[] {
  const f = join(dir, "requirements", id, "qa.json");
  if (!existsSync(f)) return [];
  return JSON.parse(readFileSync(f, "utf8")) as QaItem[];
}

/** Step 1 — bind a PRD to a requirement ID. The PRD is stored verbatim. */
function bindRequirementImpl(
  dir: string,
  opts: { title: string; prdFile: string; id?: string; actor?: string },
): ReqState {
  loadConfig(dir);
  if (!opts.title?.trim()) throw new FlowError("--title is required", 1);
  const prdText = readFileSync(opts.prdFile, "utf8");
  const id = opts.id ?? allocateRequirementId(dir);
  assertRequirementId(id);
  if (existsSync(join(dir, "context", id, "state.json"))) {
    throw new FlowError(`requirement already exists: ${id}`, 1);
  }
  const actor = opts.actor ?? DEFAULT_ACTOR;
  writeText(dir, `requirements/${id}/prd.md`, prdText);
  writeQa(dir, id, []);
  const now = nowIso();
  const state: ReqState = {
    requirementId: id,
    title: opts.title.trim(),
    phase: "DRAFT",
    gen: 1,
    createdAt: now,
    updatedAt: now,
    prd: `requirements/${id}/prd.md`,
    qa: `requirements/${id}/qa.json`,
    spec: { file: `specs/${id}.spec.md`, approvedBy: null, approvedAt: null, approvedHash: null, draftHash: null },
    gate: null,
    tasks: {},
    taskOrder: [],
  };
  saveState(dir, state);
  appendEvent(dir, id, "requirement_bound", actor, { title: state.title, prdSha256: sha256(prdText) });
  return state;
}

/** Step 2 — generate heuristic clarification questions from the PRD. */
function clarifyImpl(dir: string, id: string, actor = DEFAULT_ACTOR): { questions: QaItem[]; added: number } {
  const state = loadState(dir, id);
  requirePhase(state, ["DRAFT", "CLARIFYING"], "clarify");
  const qa = readQa(dir, id);
  const prd = readFileSync(join(dir, state.prd), "utf8");
  const questions = clarificationQuestions(prd);
  let added = 0;
  for (const question of questions) {
    if (qa.some((q) => q.question === question)) continue;
    qa.push({
      id: `Q${qa.length + 1}`,
      question,
      answer: null,
      askedAt: nowIso(),
      answeredAt: null,
      answeredBy: null,
    });
    added++;
  }
  writeQa(dir, id, qa);
  if (state.phase === "DRAFT") state.phase = "CLARIFYING";
  saveState(dir, state);
  appendEvent(dir, id, "clarified", actor, { added, total: qa.length });
  return { questions: qa, added };
}

export function listQuestions(dir: string, id: string): QaItem[] {
  loadState(dir, id);
  return readQa(dir, id);
}

/** Step 3 — record a human answer to one clarification question. */
function answerQuestionImpl(
  dir: string,
  id: string,
  questionId: string,
  text: string,
  actor = "human:owner",
): QaItem {
  const state = loadState(dir, id);
  requirePhase(state, ["DRAFT", "CLARIFYING"], "answer");
  const qa = readQa(dir, id);
  const q = qa.find((x) => x.id === questionId);
  if (!q) throw new FlowError(`unknown question id: ${questionId}`, 1);
  if (!text?.trim()) throw new FlowError("answer text is empty", 1);
  q.answer = text.trim();
  q.answeredAt = nowIso();
  q.answeredBy = actor;
  writeQa(dir, id, qa);
  saveState(dir, state);
  appendEvent(dir, id, "question_answered", actor, { questionId, answerSha256: sha256(q.answer) });
  return q;
}

/** Step 4 — render a SPEC draft from PRD + Q&A + proposed tasks. */
function draftSpecImpl(
  dir: string,
  id: string,
  opts: { actor?: string; force?: boolean; taskInputs?: TaskInput[] } = {},
): ReqState {
  const state = loadState(dir, id);
  requirePhase(state, ["DRAFT", "CLARIFYING", "SPEC_READY"], "draft a SPEC");
  const specAbs = join(dir, state.spec.file);
  if (existsSync(specAbs) && !opts.force) {
    throw new FlowError(
      `SPEC already exists at ${state.spec.file} — edit it directly, or pass --force to regenerate`,
      1,
    );
  }
  const prdText = readFileSync(join(dir, state.prd), "utf8");
  const qa = readQa(dir, id);
  const tasks = opts.taskInputs ?? defaultTasks(state, qa);
  const text = renderSpec({ state, prdText, qa, tasks, generatedAt: nowIso() });
  writeText(dir, state.spec.file, text);
  state.spec.draftHash = sha256(text);
  state.phase = "SPEC_READY";
  saveState(dir, state);
  appendEvent(dir, id, "spec_drafted", opts.actor ?? DEFAULT_ACTOR, {
    specFile: state.spec.file,
    specSha256: state.spec.draftHash,
  });
  return state;
}

/**
 * Step 5 — the only human approval point.
 * `by` must be a human identity; agent identities (`agent:*`) are rejected.
 */
function approveSpecImpl(dir: string, id: string, by: string): ReqState {
  const state = loadState(dir, id);
  requirePhase(state, ["SPEC_READY"], "approve the SPEC");
  if (!by?.trim()) throw new FlowError("approve requires --by <human name>", 1);
  if (/^agent[:/]/i.test(by.trim()) || /^ai$/i.test(by.trim())) {
    throw new FlowError("SPEC approval must be given by a human, not an agent identity", 1);
  }
  const text = readFileSync(join(dir, state.spec.file), "utf8");
  const hash = sha256(text);
  const tasks = parseSpecTasks(text);
  if (!tasks) {
    throw new FlowError("SPEC must contain a ```json task block before it can be approved", 1);
  }
  const check = validateTaskInputs(tasks);
  if (!check.ok) {
    throw new FlowError("SPEC task block is invalid: " + check.errors.join("; "), 1);
  }
  state.spec.approvedBy = by.trim();
  state.spec.approvedAt = nowIso();
  state.spec.approvedHash = hash;
  state.spec.draftHash = hash;
  state.phase = "SPEC_APPROVED";
  saveState(dir, state);
  appendEvent(dir, id, "spec_approved", `human:${by.trim()}`, { sha256: hash, gen: state.gen });
  return state;
}

/**
 * Revise an approved SPEC (contract change): bumps gen, invalidates the old
 * approval and returns to SPEC_READY. Only valid before tasks were planned.
 */
function reviseSpecImpl(dir: string, id: string, by: string): ReqState {
  const state = loadState(dir, id);
  requirePhase(state, ["SPEC_APPROVED"], "revise the SPEC");
  if (!by?.trim()) throw new FlowError("revise requires --by <human name>", 1);
  state.gen += 1;
  state.spec.approvedBy = null;
  state.spec.approvedAt = null;
  state.spec.approvedHash = null;
  state.phase = "SPEC_READY";
  saveState(dir, state);
  appendEvent(dir, id, "spec_revised", `human:${by.trim()}`, { gen: state.gen });
  return state;
}

/** Step 6 — after approval, turn the SPEC's task block into a gate DAG + task files. */
function planRequirementImpl(
  dir: string,
  id: string,
  opts: { taskInputs?: TaskInput[] | null; actor?: string } = {},
): ReqState {
  const state = loadState(dir, id);
  requirePhase(state, ["SPEC_APPROVED"], "plan tasks");
  const specText = readFileSync(join(dir, state.spec.file), "utf8");
  const hash = sha256(specText);
  if (state.spec.approvedHash !== hash) {
    throw new FlowError(
      "SPEC changed after approval — re-approve the SPEC before planning (contract hash mismatch)",
      1,
    );
  }
  const specTasks = parseSpecTasks(specText);
  if (!specTasks) throw new FlowError("no task block found in the SPEC", 1);
  if (opts.taskInputs) {
    const norm = (ts: TaskInput[]) =>
      ts.map((t) => ({ id: t.id, title: t.title, goal: t.goal, acceptance: t.acceptance, dependsOn: t.dependsOn }));
    if (JSON.stringify(norm(opts.taskInputs)) !== JSON.stringify(norm(specTasks))) {
      throw new FlowError(
        "task override must equal the approved SPEC task block — edit the SPEC and re-approve instead",
        1,
      );
    }
  }
  const tasks = specTasks;
  const check = validateTaskInputs(tasks);
  if (!check.ok) throw new FlowError("invalid task block: " + check.errors.join("; "), 1);

  const gate: Gate = {
    requirementId: id,
    spec: state.spec.file,
    nodes: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      taskFile: `tasks/${id}/${t.id}.md`,
      dependsOn: t.dependsOn,
    })),
  };
  const order = topologicalOrder(gate.nodes);
  if (order.length !== tasks.length) throw new FlowError("invalid gate", 1);

  writeText(dir, `gates/${id}.gate.json`, JSON.stringify(gate, null, 2) + "\n");
  writeText(
    dir,
    `tasks/${id}/tasks.json`,
    JSON.stringify({ requirementId: id, spec: state.spec.file, gen: state.gen, tasks }, null, 2) + "\n",
  );
  for (const t of tasks) {
    writeText(dir, `tasks/${id}/${t.id}.md`, renderTaskFile({ requirementId: id, specFile: state.spec.file, task: t, node: gate.nodes.find((n) => n.id === t.id)! }));
  }
  const map: Record<string, TaskState> = {};
  for (const t of tasks) {
    map[t.id] = {
      id: t.id,
      title: t.title,
      dependsOn: [...t.dependsOn],
      status: "TODO",
      assignee: null,
      attempts: 0,
      startedAt: null,
      finishedAt: null,
      evidence: [],
      summary: null,
      blockedReason: null,
    };
  }
  state.gate = { file: `gates/${id}.gate.json` };
  state.tasks = Object.fromEntries(order.map((k) => [k, map[k]]));
  state.taskOrder = order;
  state.phase = "TASKS_READY";
  saveState(dir, state);
  appendEvent(dir, id, "plan_created", opts.actor ?? DEFAULT_ACTOR, {
    specSha256: hash,
    gen: state.gen,
    tasks: order,
  });
  return state;
}

export interface TaskOpOptions {
  assignee?: string;
  actor?: string;
}

/** Step 7 — start a task. Refuses (and records `gate_denied`) if any dependency is not DONE. */
function startTaskImpl(dir: string, id: string, taskId: string, opts: TaskOpOptions = {}): ReqState {
  const state = loadState(dir, id);
  requirePhase(state, ["TASKS_READY", "RUNNING", "BLOCKED", "FAILED"], "start a task");
  const task = state.tasks[taskId];
  if (!task) throw new FlowError(`unknown task: ${taskId}`, 1);
  if (task.status === "DONE") throw new FlowError(`${taskId} is already DONE`, 1);
  if (task.status === "RUNNING") throw new FlowError(`${taskId} is already RUNNING`, 1);
  const blockers = blockingDependencies(state, taskId);
  if (blockers.length > 0) {
    appendEvent(dir, id, "gate_denied", opts.actor ?? DEFAULT_ACTOR, {
      taskId,
      blockers,
      reason: "dependencies not DONE",
    }, taskId);
    throw new FlowError(`gate denied: ${taskId} is blocked by ${blockers.join(", ")}`, 2);
  }
  task.status = "RUNNING";
  task.assignee = opts.assignee ?? "agent:member";
  task.attempts += 1;
  task.startedAt = nowIso();
  task.finishedAt = null;
  task.blockedReason = null;
  state.phase = "RUNNING";
  saveState(dir, state);
  appendEvent(dir, id, "task_started", opts.actor ?? task.assignee, { assignee: task.assignee, attempt: task.attempts }, taskId);
  return state;
}

/** Step 8 — complete a RUNNING task with evidence; the whole requirement becomes DONE when all tasks are. */
function completeTaskImpl(
  dir: string,
  id: string,
  taskId: string,
  opts: { summary: string; evidence: string[]; actor?: string; kind?: Evidence["kind"] },
): ReqState {
  const state = loadState(dir, id);
  requirePhase(state, ["RUNNING", "BLOCKED", "FAILED"], "complete a task");
  const task = state.tasks[taskId];
  if (!task) throw new FlowError(`unknown task: ${taskId}`, 1);
  if (task.status !== "RUNNING") {
    throw new FlowError(`${taskId} is ${task.status} — only a RUNNING task can be completed`, 1);
  }
  if (!opts.summary?.trim()) throw new FlowError("complete requires --summary (what proves the task is done)", 1);
  if (!opts.evidence?.length) throw new FlowError("complete requires at least one --evidence file", 1);
  const actor = opts.actor ?? task.assignee ?? DEFAULT_ACTOR;
  const recorded: Evidence[] = [];
  for (const raw of opts.evidence) {
    const rel = toWorkspaceRelative(dir, raw);
    if (!existsSync(join(dir, rel))) throw new FlowError(`evidence file does not exist: ${rel}`, 1);
    const ev: Evidence = { path: rel, kind: opts.kind ?? "log", at: nowIso(), by: actor, note: opts.summary.trim() };
    task.evidence.push(ev);
    recorded.push(ev);
  }
  task.status = "DONE";
  task.finishedAt = nowIso();
  task.summary = opts.summary.trim();
  if (allDone(state)) {
    state.phase = "DONE";
    saveState(dir, state);
    appendEvent(dir, id, "task_completed", actor, { evidence: recorded.map((e) => e.path), attempts: task.attempts }, taskId);
    appendEvent(dir, id, "requirement_done", actor, { tasks: state.taskOrder.length });
  } else {
    state.phase = "RUNNING";
    saveState(dir, state);
    appendEvent(dir, id, "task_completed", actor, { evidence: recorded.map((e) => e.path), attempts: task.attempts }, taskId);
  }
  return state;
}

/** Mark a task BLOCKED (missing context, permissions, dependency failure...). */
function blockTaskImpl(dir: string, id: string, taskId: string, reason: string, actor?: string): ReqState {
  const state = loadState(dir, id);
  const task = state.tasks[taskId];
  if (!task) throw new FlowError(`unknown task: ${taskId}`, 1);
  if (task.status !== "TODO" && task.status !== "RUNNING") {
    throw new FlowError(`${taskId} is ${task.status} — only TODO or RUNNING tasks can be blocked`, 1);
  }
  if (!reason?.trim()) throw new FlowError("block requires --reason", 1);
  task.status = "BLOCKED";
  task.blockedReason = reason.trim();
  state.phase = "BLOCKED";
  saveState(dir, state);
  appendEvent(dir, id, "task_blocked", actor ?? task.assignee ?? DEFAULT_ACTOR, { reason: task.blockedReason }, taskId);
  return state;
}

/** Mark a RUNNING task FAILED; it can be started again (attempts increments). */
function failTaskImpl(dir: string, id: string, taskId: string, reason: string, actor?: string): ReqState {
  const state = loadState(dir, id);
  const task = state.tasks[taskId];
  if (!task) throw new FlowError(`unknown task: ${taskId}`, 1);
  if (task.status !== "RUNNING") throw new FlowError(`${taskId} is ${task.status} — only a RUNNING task can fail`, 1);
  if (!reason?.trim()) throw new FlowError("fail requires --reason", 1);
  task.status = "FAILED";
  task.blockedReason = reason.trim();
  task.finishedAt = nowIso();
  state.phase = "FAILED";
  saveState(dir, state);
  appendEvent(dir, id, "task_failed", actor ?? task.assignee ?? DEFAULT_ACTOR, { reason: task.blockedReason }, taskId);
  return state;
}

export interface StatusView {
  state: ReqState;
  ready: string[];
  blockedBy: Record<string, string[]>;
  events: number;
}

export function statusView(dir: string, id: string): StatusView {
  const state = loadState(dir, id);
  const blockedBy: Record<string, string[]> = {};
  for (const tid of state.taskOrder) {
    if (state.tasks[tid].status !== "DONE") blockedBy[tid] = blockingDependencies(state, tid);
  }
  return { state, ready: readyTaskIds(state), blockedBy, events: readEvents(dir, id).length };
}

// ---------------------------------------------------------------------------
// Locked entry points: every write operation takes the workspace lock for its
// whole read-modify-write cycle (re-entrant inside one process, so nested calls
// such as reconcileTeam -> startTask/completeTask are cheap; another process
// waits up to REQFLOW_LOCK_TIMEOUT_MS before reporting "workspace is busy").
// ---------------------------------------------------------------------------
function withWorkspaceLock<T>(dir: string, fn: () => T): T {
  const release = acquireWorkspaceLock(dir);
  try {
    return fn();
  } finally {
    release();
  }
}

export function bindRequirement(...args: Parameters<typeof bindRequirementImpl>): ReturnType<typeof bindRequirementImpl> {
  return withWorkspaceLock(args[0], () => bindRequirementImpl(...args));
}
export function clarify(...args: Parameters<typeof clarifyImpl>): ReturnType<typeof clarifyImpl> {
  return withWorkspaceLock(args[0], () => clarifyImpl(...args));
}
export function answerQuestion(...args: Parameters<typeof answerQuestionImpl>): ReturnType<typeof answerQuestionImpl> {
  return withWorkspaceLock(args[0], () => answerQuestionImpl(...args));
}
export function draftSpec(...args: Parameters<typeof draftSpecImpl>): ReturnType<typeof draftSpecImpl> {
  return withWorkspaceLock(args[0], () => draftSpecImpl(...args));
}
export function approveSpec(...args: Parameters<typeof approveSpecImpl>): ReturnType<typeof approveSpecImpl> {
  return withWorkspaceLock(args[0], () => approveSpecImpl(...args));
}
export function reviseSpec(...args: Parameters<typeof reviseSpecImpl>): ReturnType<typeof reviseSpecImpl> {
  return withWorkspaceLock(args[0], () => reviseSpecImpl(...args));
}
export function planRequirement(...args: Parameters<typeof planRequirementImpl>): ReturnType<typeof planRequirementImpl> {
  return withWorkspaceLock(args[0], () => planRequirementImpl(...args));
}
export function startTask(...args: Parameters<typeof startTaskImpl>): ReturnType<typeof startTaskImpl> {
  return withWorkspaceLock(args[0], () => startTaskImpl(...args));
}
export function completeTask(...args: Parameters<typeof completeTaskImpl>): ReturnType<typeof completeTaskImpl> {
  return withWorkspaceLock(args[0], () => completeTaskImpl(...args));
}
export function blockTask(...args: Parameters<typeof blockTaskImpl>): ReturnType<typeof blockTaskImpl> {
  return withWorkspaceLock(args[0], () => blockTaskImpl(...args));
}
export function failTask(...args: Parameters<typeof failTaskImpl>): ReturnType<typeof failTaskImpl> {
  return withWorkspaceLock(args[0], () => failTaskImpl(...args));
}
