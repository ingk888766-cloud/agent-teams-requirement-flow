/**
 * Scripted end-to-end demo: one requirement from PRD to DONE, including
 * evidence, metrics, audit and the Zero One dispatch fragment.
 * Writes everything into the target directory (it must not be initialized yet).
 */
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { FlowError, initWorkspace, loadState, nowIso } from "./store.ts";
import {
  answerQuestion,
  approveSpec,
  bindRequirement,
  clarify,
  completeTask,
  draftSpec,
  planRequirement,
  startTask,
} from "./workflow.ts";
import { generateMetrics } from "./metrics.ts";
import { auditRequirement } from "./audit.ts";
import { exportZeroOne, suggestOwner } from "./zero-one.ts";

const DEMO_TITLE = "导出需求状态看板";
const DEMO_ID = "REQ-001";
const DEMO_PRD = `# PRD：导出需求状态看板

我们想让项目负责人随时看到每个需求走到哪一步了。
需求：在命令行里能一键导出某个需求的状态看板（Markdown），包含阶段、任务清单、每个任务的状态与证据。
使用场景：每天站会前，负责人跑一条命令，把导出的文件丢进群里。
现在的问题：状态散落在多个文件里，没人知道哪个任务卡住了。
`;

export interface DemoSummary {
  dir: string;
  requirementId: string;
  phase: string;
  tasks: number;
  evidence: number;
  auditOk: boolean;
  metrics: Record<string, unknown>;
}

export function runDemo(dir: string): DemoSummary {
  if (existsSync(join(dir, "reqflow.json"))) {
    throw new FlowError(`demo target is already a reqflow workspace: ${dir}`, 1);
  }
  mkdirSync(dir, { recursive: true });
  initWorkspace(dir, "reqflow-demo");
  const prdFile = join(dir, "prd-source.md");
  writeFileSync(prdFile, DEMO_PRD, "utf8");

  // 1. bind the PRD to a requirement id
  bindRequirement(dir, { title: DEMO_TITLE, prdFile, id: DEMO_ID, actor: "human:demo-owner" });
  // 2. clarify: answer the questions the pipeline asks
  clarify(dir, DEMO_ID);
  answerQuestion(dir, DEMO_ID, "Q1", "运行 reqflow metrics 输出 JSON，且每条删除/新增任务都有证据文件；看板 Markdown 能生成。", "human:demo-owner");
  answerQuestion(dir, DEMO_ID, "Q2", "本次只做导出，不改任务调度、不改门禁规则。", "human:demo-owner");
  answerQuestion(dir, DEMO_ID, "Q3", "单需求 100 任务以内应在 1 秒内导出；不引入任何运行时依赖。", "human:demo-owner");
  // 3. draft the SPEC, then the human approves it (the only manual gate)
  draftSpec(dir, DEMO_ID);
  approveSpec(dir, DEMO_ID, "demo-owner");
  // 4. plan: SPEC task block -> gate DAG + task files
  planRequirement(dir, DEMO_ID);
  // 5. execute in DAG order, each completion needs a real evidence file
  for (const taskId of loadState(dir, DEMO_ID).taskOrder) {
    const owner = suggestOwner({ title: loadState(dir, DEMO_ID).tasks[taskId].title });
    startTask(dir, DEMO_ID, taskId, { assignee: owner.ownerId });
    const rel = `runs/${DEMO_ID}/${taskId}/evidence.md`;
    const abs = join(dir, rel);
    mkdirSync(join(abs, ".."), { recursive: true });
    writeFileSync(
      abs,
      `# ${taskId} · 证据\n\n- 时间：${nowIso()}\n- 说明：demo 运行产生的证据文件（真实文件，audit 会核对它存在）。\n- 验收对照：见 tasks/${DEMO_ID}/${taskId}.md\n`,
      "utf8",
    );
    completeTask(dir, DEMO_ID, taskId, {
      summary: `${taskId} 完成：按任务文件的验收标准交付，并附上证据文件。`,
      evidence: [rel],
      actor: "agent:member",
    });
  }
  // 6. metrics, audit, and the Zero One dispatch fragment
  const metrics = generateMetrics(dir, loadState(dir, DEMO_ID));
  const audit = auditRequirement(dir, DEMO_ID);
  exportZeroOne(dir, DEMO_ID);
  const state = loadState(dir, DEMO_ID);
  return {
    dir,
    requirementId: DEMO_ID,
    phase: state.phase,
    tasks: state.taskOrder.length,
    evidence: Object.values(state.tasks).reduce((n, t) => n + t.evidence.length, 0),
    auditOk: audit.ok,
    metrics: metrics as unknown as Record<string, unknown>,
  };
}
