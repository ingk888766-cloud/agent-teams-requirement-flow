/**
 * SPEC helpers: heuristic clarification questions, SPEC rendering, and parsing
 * the machine-readable task block out of a SPEC.
 */
import type { GateNode, ReqState, TaskInput } from "./types.ts";

export interface QaItem {
  id: string;
  question: string;
  answer: string | null;
  askedAt: string;
  answeredAt: string | null;
  answeredBy: string | null;
}

/** Heuristic clarification checklist, derived only from the PRD text. */
export function clarificationQuestions(prd: string): string[] {
  const t = prd.toLowerCase();
  const has = (re: RegExp) => re.test(t) || re.test(prd);
  const qs: string[] = [];
  if (!has(/验收|acceptance|成功标准|完成标准|definition of done|done when/)) {
    qs.push("验收标准是什么：用什么可观察的结果判断这个需求完成了？");
  }
  if (!has(/不做|非目标|范围|out of scope|non-goal|不包含/)) {
    qs.push("范围边界：这次明确不做什么？哪些改动不允许碰？");
  }
  if (!has(/性能|延迟|吞吐|安全|权限|兼容|latency|security|performance|compat/)) {
    qs.push("非功能约束：性能、安全、兼容性方面有没有硬指标或硬限制？");
  }
  if (!has(/用户|角色|场景|who|persona|使用/)) {
    qs.push("谁在用：目标用户和使用场景是什么？");
  }
  qs.push("这个需求唯一的成功判据，用一句话怎么说？");
  return qs;
}

function sectionAfter(prd: string, limit = 900): string {
  const text = prd.replace(/\r\n/g, "\n").trim();
  return text.length <= limit ? text : text.slice(0, limit) + "\n…（截断，全文见 PRD 文件）";
}

/** Default task breakdown proposed in a fresh SPEC draft. */
export function defaultTasks(state: ReqState, qa: QaItem[]): TaskInput[] {
  const acceptance = qa
    .filter((q) => q.answer)
    .map((q) => q.answer as string)
    .slice(0, 5);
  const base = acceptance.length ? acceptance : [`交付满足 PRD 描述的功能（${state.title}）`];
  return [
    {
      id: "T1",
      title: "确认接口与数据模型",
      goal: "根据 SPEC 固化接口、数据模型与边界条件，产出可执行的技术约定。",
      deliverables: ["接口与数据模型约定"],
      acceptance: ["接口与数据模型写入 SPEC/文档，且与验收标准一致"],
      dependsOn: [],
    },
    {
      id: "T2",
      title: "实现需求",
      goal: `按 SPEC 实现：${state.title}`,
      inputs: ["SPEC", "T1 产出的接口与数据模型"],
      deliverables: ["代码改动", "运行证据"],
      acceptance: base,
      tests: ["新增或更新自动化测试并通过"],
      dependsOn: ["T1"],
    },
    {
      id: "T3",
      title: "补齐测试与回归",
      goal: "补齐自动化测试与回归验证，对照 SPEC 的验收标准逐条给出证据。",
      deliverables: ["测试结果", "证据清单"],
      acceptance: ["每条验收标准都有对应的测试或证据", "全量回归通过"],
      dependsOn: ["T1", "T2"],
    },
  ];
}

export interface RenderSpecInput {
  state: ReqState;
  prdText: string;
  qa: QaItem[];
  tasks: TaskInput[];
  generatedAt: string;
}

const FENCE = "```";

/** Render the SPEC — the one file a human must review. */
export function renderSpec(input: RenderSpecInput): string {
  const { state, prdText, qa, tasks, generatedAt } = input;
  const id = state.requirementId;
  const lines: string[] = [];
  lines.push(`# SPEC · ${id} · ${state.title}`);
  lines.push("");
  lines.push(`> 状态：待审（需人工 approve 后才能拆 Task 并执行） ｜ 生成：${generatedAt}`);
  lines.push(`> 需求 ID：${id} ｜ PRD：requirements/${id}/prd.md ｜ 澄清：requirements/${id}/qa.json`);
  lines.push("");
  lines.push("## 1. 目标");
  lines.push("");
  lines.push(sectionAfter(prdText));
  lines.push("");
  lines.push("## 2. 澄清问答");
  lines.push("");
  if (qa.length === 0) {
    lines.push("（没有澄清记录）");
  } else {
    for (const q of qa) {
      lines.push(`### ${q.id}：${q.question}`);
      lines.push(q.answer ? `**答：** ${q.answer}` : "**答：**（未回答）");
      lines.push("");
    }
  }
  lines.push("## 3. 验收标准");
  lines.push("");
  const acc = new Set<string>();
  for (const q of qa) if (q.answer) acc.add(q.answer);
  for (const t of tasks) for (const a of t.acceptance) acc.add(a);
  for (const a of acc) lines.push(`- ${a}`);
  lines.push("");
  lines.push("## 4. 任务拆分（机器可读）：人类审批的是这一版；审批后由 plan 生成门禁 DAG 与 Task 文件");
  lines.push("");
  lines.push(`${FENCE}json`);
  lines.push(JSON.stringify({ tasks }, null, 2));
  lines.push(FENCE);
  lines.push("");
  lines.push("## 5. 不变量（流水线自动强制）");
  lines.push("");
  lines.push("- 单一入口：所有状态变更只经 reqflow 命令，事件全部写入 context/<ID>/events.jsonl。");
  lines.push("- 需求 ID 贯穿：PRD → SPEC → 门禁 → Task → 证据 → 度量。");
  lines.push("- SPEC 是唯一人工审批点：approve 之后才能 plan / start。");
  lines.push("- 门禁优先于执行：依赖未全部 DONE 的 Task 不能被 start，没有绕过开关。");
  lines.push("- 证据必需：complete 必须附带存在的证据文件，且绑定任务与时间。");
  return lines.join("\n") + "\n";
}

/** Extract the task list from the first ```json fenced block. */
export function parseSpecTasks(specText: string): TaskInput[] | null {
  const m = /```json\s*\n([\s\S]*?)\n```/.exec(specText);
  if (!m) return null;
  try {
    const parsed = JSON.parse(m[1]) as { tasks?: TaskInput[] } | TaskInput[];
    const tasks = Array.isArray(parsed) ? parsed : parsed.tasks;
    if (!Array.isArray(tasks)) return null;
    return tasks.map((t) => ({ ...t, dependsOn: Array.isArray(t.dependsOn) ? t.dependsOn : [] }));
  } catch {
    return null;
  }
}

export function renderTaskFile(opts: {
  requirementId: string;
  specFile: string;
  task: TaskInput;
  node: GateNode;
}): string {
  const { requirementId, specFile, task } = opts;
  const lines: string[] = [];
  lines.push(`# ${task.id}：${task.title}`);
  lines.push("");
  lines.push(`- 需求 ID：${requirementId}`);
  lines.push(`- SPEC：${specFile}`);
  lines.push(`- 前置任务：${task.dependsOn.length ? task.dependsOn.join(", ") : "（无）"}`);
  lines.push(`- 目标：${task.goal}`);
  lines.push(`- 输入：${(task.inputs ?? ["PRD", "SPEC"]).join("；")}`);
  lines.push(`- 交付物：${(task.deliverables ?? ["按目标交付"]).join("；")}`);
  lines.push("- 验收标准：");
  for (const a of task.acceptance) lines.push(`  - ${a}`);
  lines.push(`- 关联测试：${(task.tests ?? []).join("；") || "（按需）"}`);
  lines.push(`- 需要调用的工具：${(task.tools ?? []).join("；") || "（按需）"}`);
  lines.push(`- 执行证据/运行记录：见 context/${requirementId}/events.jsonl 与 state.json 的 evidence 列表`);
  lines.push("- 状态：TODO | RUNNING | BLOCKED | DONE | FAILED（以 state.json 为准）");
  lines.push("");
  lines.push("> 执行规则：开始前读 PRD → SPEC → 门禁文件 → 当前 Task，确认依赖均为 DONE；不得跳过门禁，不得绕过 SPEC 改需求。");
  return lines.join("\n") + "\n";
}
