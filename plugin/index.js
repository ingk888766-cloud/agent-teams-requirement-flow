/**
 * DeepSeek Harness (DSH) plugin wrapper: exposes the requirement pipeline as
 * the `requirement_flow` tool so a captain session can drive it in-conversation.
 *
 * The tool is a thin adapter over src/*.ts (Node >= 22.18 type stripping); it
 * does not duplicate any pipeline logic. Zero One owner tasks created from
 * `zero-one-export` stay in sync with the gate: zero-one-reconcile only applies a
 * completed board task when reqflow's dependencies are all DONE.
 */
import { readFileSync } from "node:fs";
import { listRequirementIds, loadState, workspaceDir } from "../src/store.ts";
import {
  answerQuestion,
  approveSpec,
  bindRequirement,
  blockTask,
  clarify,
  completeTask,
  draftSpec,
  failTask,
  planRequirement,
  reviseSpec,
  startTask,
  statusView,
} from "../src/workflow.ts";
import { generateMetrics } from "../src/metrics.ts";
import { auditRequirement } from "../src/audit.ts";
import { renderReport } from "../src/report.ts";
import { renderBoard } from "../src/board.ts";
import { dashboardRoute } from "../src/server.ts";
import { exportZeroOne, pushZeroOneBoard, reconcileZeroOne } from "../src/zero-one.ts";

export const name = "requirement-flow";
export const inject = ["tools"];

const TEXT = (v) => [{ type: "text", text: String(v) }];
const str = (v) => (v === undefined || v === null ? "" : String(v));

function mkTool(o) {
  return {
    name: o.name,
    description: o.description,
    parameters: {
      type: "object",
      properties: o.properties || {},
      ...(o.required && o.required.length ? { required: o.required } : {}),
    },
    output: {
      schema: {
        type: "object",
        properties: { ok: { type: "boolean" }, text: { type: "string" } },
        required: ["ok", "text"],
      },
      render: (_args, v) => TEXT((v.ok ? "" : "✖ ") + (v.text || "")),
    },
    isConcurrencySafe: () => false,
    execute: async (args, exec) => {
      try {
        const r = await o.run(args || {}, exec || {});
        return { ok: true, text: String(r == null ? "" : r) };
      } catch (e) {
        return { ok: false, text: e && e.message ? e.message : String(e) };
      }
    },
  };
}

function oneLine(v) {
  return JSON.stringify(v);
}

function sessionActor(exec) {
  try {
    const sid = exec && exec.agent && exec.agent.session && (exec.agent.session.id || exec.agent.session.sessionId);
    return sid ? `agent:${String(sid).slice(-8)}` : "agent:dsh";
  } catch {
    return "agent:dsh";
  }
}

export function apply(ctx, config = {}) {
  const pickWs = (args) => workspaceDir(args.workspace || config.workspace || process.cwd());

  ctx.tools.register(mkTool({
    name: "requirement_flow",
    description:
      "需求流水线（SPEC 审批 + 门禁 DAG + Task + 证据 + 度量 + 审计）。按 action 调用：" +
      "bind（绑定 PRD 到需求 ID）→ clarify（生成澄清问题）→ answer（人回答）→ spec-draft（生成 SPEC）→ " +
      "spec-approve（必须 --by 人类，唯一人工审批点）→ plan（按 SPEC 生成门禁 DAG 与 Task 文件）→ " +
      "start（依赖未全 DONE 会被拒）→ complete（必带 summary 与存在的证据文件）→ metrics / audit / report / zero-one-export / zero-one-reconcile / zero-one-push / status。" +
      "状态机：DRAFT → CLARIFYING → SPEC_READY → SPEC_APPROVED → TASKS_READY → RUNNING → (BLOCKED|FAILED) → DONE。",
    properties: {
      action: { type: "string", description: "bind | clarify | answer | spec-draft | spec-approve | spec-revise | plan | start | complete | block | fail | status | metrics | audit | report | board | zero-one-export | zero-one-reconcile | zero-one-push" },
      workspace: { type: "string", description: "reqflow 物料仓目录（缺省用插件配置 workspace 或当前 cwd）" },
      id: { type: "string", description: "需求 ID，如 REQ-001" },
      title: { type: "string", description: "bind：需求标题" },
      file: { type: "string", description: "bind：PRD 文件路径" },
      question: { type: "string", description: "answer：问题编号，如 Q1" },
      text: { type: "string", description: "answer：回答内容" },
      by: { type: "string", description: "spec-approve / spec-revise：审批人（必须是人，不能是 agent:*）" },
      task: { type: "string", description: "start / complete / block / fail：任务 ID，如 T1" },
      assignee: { type: "string", description: "start：执行者标识，默认 agent:member" },
      summary: { type: "string", description: "complete：完成说明" },
      evidence: { type: "string", description: "complete：证据文件路径（工作区相对），多个用换行或逗号分隔" },
      reason: { type: "string", description: "block / fail：原因" },
      apply: { type: "boolean", description: "zero-one-reconcile：true 才落状态" },
      git: { type: "boolean", description: "metrics：附加 git log 统计（workspace 需是 git 仓库）" },
      junit: { type: "string", description: "metrics：JUnit XML 路径，附加测试统计（tests/failures/errors/skipped）" },
      file: { type: "string", description: "zero-one-reconcile：Zero One 的 board/team.json 路径" },
      owners: { type: "string", description: "zero-one-export：owners.json 路径（默认用内置名册）" },
      teamFile: { type: "string", description: "zero-one-reconcile 的旧参数名（等同 file）" },
      actor: { type: "string", description: "可选：事件里记的 actor" },
    },
    required: ["action"],
    run(args, exec) {
      const action = str(args.action).toLowerCase();
      const ws = pickWs(args);
      const id = str(args.id);
      const actor = str(args.actor) || sessionActor(exec);
      switch (action) {
        case "bind": {
          const st = bindRequirement(ws, { title: str(args.title), prdFile: str(args.file), id: id || undefined, actor });
          return `已绑定 ${st.requirementId}（${st.phase}）。下一步：clarify ${st.requirementId}`;
        }
        case "clarify": {
          const r = clarify(ws, id, actor);
          return r.questions.map((q) => `${q.id}: ${q.question}${q.answer ? `\n  答：${q.answer}` : ""}`).join("\n");
        }
        case "answer": {
          const q = answerQuestion(ws, id, str(args.question), str(args.text), "human:owner");
          return `${q.id} 已记录回答。`;
        }
        case "spec-draft": {
          const st = draftSpec(ws, id, { force: false, actor });
          return `SPEC 草稿：${st.spec.file}（${st.phase}）。请人审阅后 spec-approve --by <human>。`;
        }
        case "spec-approve": {
          const st = approveSpec(ws, id, str(args.by));
          return `SPEC 已审批（by ${st.spec.approvedBy}，hash ${String(st.spec.approvedHash).slice(0, 12)}…）。下一步：plan ${id}`;
        }
        case "spec-revise": {
          const st = reviseSpec(ws, id, str(args.by));
          return `SPEC 已改口：第 ${st.gen} 代，回到 ${st.phase}（需重新审批）。`;
        }
        case "plan": {
          const st = planRequirement(ws, id, { actor });
          return `门禁 DAG 已生成：${st.gate.file}；任务顺序 ${st.taskOrder.join(" → ")}（${st.phase}）。`;
        }
        case "start": {
          const st = startTask(ws, id, str(args.task), { assignee: str(args.assignee) || undefined, actor });
          const v = statusView(ws, id);
          return `${str(args.task)} 开始（${st.tasks[str(args.task)].status}，attempt ${st.tasks[str(args.task)].attempts}）；就绪：${v.ready.join(", ") || "（无）"}`;
        }
        case "complete": {
          const evidence = str(args.evidence).split(/[\n,;]/).map((s) => s.trim()).filter(Boolean);
          const st = completeTask(ws, id, str(args.task), { summary: str(args.summary), evidence, actor });
          const v = statusView(ws, id);
          return `${str(args.task)} 完成（${st.tasks[str(args.task)].status}）；phase=${st.phase}；就绪：${v.ready.join(", ") || "（无）"}`;
        }
        case "block": {
          const st = blockTask(ws, id, str(args.task), str(args.reason), actor);
          return `${str(args.task)} 已标记 BLOCKED（phase=${st.phase}）。`;
        }
        case "fail": {
          const st = failTask(ws, id, str(args.task), str(args.reason), actor);
          return `${str(args.task)} 已标记 FAILED（phase=${st.phase}）；可重新 start 重试。`;
        }
        case "status": {
          if (id) {
            const v = statusView(ws, id);
            const lines = v.state.taskOrder.map((k) => {
              const t = v.state.tasks[k];
              return `${k} [${t.status}] ${t.title}${v.blockedBy[k] && v.blockedBy[k].length ? `（依赖未完成：${v.blockedBy[k].join(",")}）` : ""}`;
            });
            return `${id} ${v.state.phase}（gen ${v.state.gen}）\n${lines.join("\n")}\n就绪：${v.ready.join(", ") || "（无）"}`;
          }
          const ids = listRequirementIds(ws);
          if (!ids.length) return "（这个 workspace 里还没有需求）";
          return ids.map((rid) => {
            const s = loadState(ws, rid);
            return `${rid} · ${s.phase} · ${s.title}`;
          }).join("\n");
        }
        case "metrics": {
          return oneLine(generateMetrics(ws, loadState(ws, id), { git: args.git === true, junit: args.junit ? String(args.junit) : undefined }));
        }
        case "report": {
          return renderReport(ws, id, { git: args.git === true, junit: args.junit ? String(args.junit) : undefined });
        }
        case "board": {
          return renderBoard(ws);
        }
        case "audit": {
          const rep = auditRequirement(ws, id);
          const lines = rep.checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.name}: ${c.detail}`);
          if (!rep.ok) throw new Error(`audit failed\n${lines.join("\n")}`);
          return `audit ok（${rep.checks.length}/${rep.checks.length}）\n${lines.join("\n")}`;
        }
        case "zero-one-export": {
          const f = exportZeroOne(ws, id, { ownersFile: args.owners ? String(args.owners) : undefined });
          return `已导出 Zero One 派工：${f.tasks.length} 个任务 → context/${id}/zero-one-dispatch.json\n` +
            f.assignments.map((a) => `${a.taskId} → ${a.displayName}（${a.ownerId}，${a.scene}）`).join("\n");
        }
        case "zero-one-push": {
          const tf = str(args.teamFile) || str(args.file);
          if (!tf) throw new Error("zero-one-push 需要 teamFile（Zero One team.json 路径）");
          return oneLine(pushZeroOneBoard(ws, id, tf, args.apply === true, { ownersFile: args.owners ? String(args.owners) : undefined }));
        }
        case "zero-one-reconcile": {
          const f = str(args.file) || str(args.teamFile);
          if (!f) throw new Error("zero-one-reconcile 需要 file（Zero One board/team.json 路径）");
          const raw = JSON.parse(readFileSync(f, "utf8"));
          return oneLine(reconcileZeroOne(ws, id, raw, args.apply === true, actor));
        }
        default:
          throw new Error(`未知 action：${action}`);
      }
    },
  }));

  // Web route: the dashboard at /requirement-flow/ (only when the host exposes a webServer).
  try {
    ctx.inject(["webServer"], (inner) => {
      const web = inner && inner.webServer;
      if (!web || typeof web.register !== "function") return;
      let dispose;
      try {
        dispose = web.register({
          kind: "prefix",
          path: "/requirement-flow",
          resource: async (request) => dashboardRoute(pickWs({}), request),
        });
      } catch (e) {
        console.error("[requirement-flow] web route register failed: " + (e && e.message ? e.message : String(e)));
      }
      if (typeof inner.effect === "function") inner.effect(() => () => { try { if (typeof dispose === "function") dispose(); } catch {} });
    });
  } catch {}

  // Combined: also mount the Zero One company plugin (owners / knowledge / Growth Neurons host + tool)
  // when the caller passes config.zeroOne. The company plugin registers zero_one_company and its
  // /api/plugins/zero-one-company/* routes; its client (zero-one/client.js) ships as this package's ./client.
  const zeroOneConfig = config.zeroOne || (() => {
    try {
      if (process.env.ZERO_ONE_CONFIG) return JSON.parse(process.env.ZERO_ONE_CONFIG);
      if (process.env.ZERO_ONE_CONFIG_FILE) return JSON.parse(readFileSync(process.env.ZERO_ONE_CONFIG_FILE, "utf8"));
      return null;
    } catch { return null; }
  })();
  if (zeroOneConfig && typeof ctx.inject === "function") {
    try {
      ctx.inject(["connection", "agents"], (inner) => {
        import("./zero-one/index.js")
          .then(({ apply: applyZeroOne }) => applyZeroOne(inner, zeroOneConfig))
          .catch((e) => console.error("[requirement-flow] zero-one attach failed: " + (e && e.message ? e.message : String(e))));
      });
    } catch (e) {
      console.error("[requirement-flow] zero-one attach failed: " + (e && e.message ? e.message : String(e)));
    }
  }
}
