/**
 * reqflow CLI. Zero dependencies; every command prints JSON so it can be piped.
 * Exit codes: 0 ok · 1 usage/state error · 2 gate denied.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  FlowError,
  acquireWorkspaceLock,
  initWorkspace,
  isInitialized,
  listRequirementIds,
  loadState,
  readText,
  readEvents,
  workspaceDir,
} from "./store.ts";
import {
  answerQuestion,
  approveSpec,
  bindRequirement,
  blockTask,
  clarify,
  completeTask,
  draftSpec,
  failTask,
  listQuestions,
  planRequirement,
  reviseSpec,
  startTask,
  statusView,
} from "./workflow.ts";
import { generateMetrics } from "./metrics.ts";
import { auditRequirement } from "./audit.ts";
import { renderReport } from "./report.ts";
import { renderBoard } from "./board.ts";
import { createDashboardServer } from "./server.ts";
import { exportZeroOne, pushZeroOneBoard, reconcileZeroOne } from "./zero-one.ts";
import { runDemo } from "./demo.ts";
import type { Evidence, TaskInput } from "./types.ts";

type FlagValue = string | boolean | string[];

interface Parsed {
  pos: string[];
  flags: Record<string, FlagValue>;
}

function parse(argv: string[]): Parsed {
  const pos: string[] = [];
  const flags: Record<string, FlagValue> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--") && a.length > 2) {
      const eq = a.indexOf("=");
      const key = eq >= 0 ? a.slice(2, eq) : a.slice(2);
      let value: FlagValue;
      if (eq >= 0) value = a.slice(eq + 1);
      else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) value = argv[++i];
      else value = true;
      const prev = flags[key];
      if (prev === undefined) flags[key] = value;
      else if (Array.isArray(prev)) prev.push(value);
      else flags[key] = [prev, value];
    } else {
      pos.push(a);
    }
  }
  return { pos, flags };
}

function one(flags: Record<string, FlagValue>, key: string): string | undefined {
  const v = flags[key];
  if (v === undefined || v === true) return undefined;
  return Array.isArray(v) ? v[v.length - 1] : v;
}

function many(flags: Record<string, FlagValue>, key: string): string[] {
  const v = flags[key];
  if (v === undefined || v === true) return [];
  return Array.isArray(v) ? v : [v];
}

function has(flags: Record<string, FlagValue>, key: string): boolean {
  return flags[key] === true || typeof flags[key] === "string";
}

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };

const USAGE = `reqflow ${pkg.version} — SPEC-gated, DAG-ordered requirement delivery for agent teams

Usage: reqflow <command> [arguments] [--workspace <dir>] [--actor <id>] [--json]

  init [dir] [--name <name>]                         create a materials workspace
  prd --file <prd.md> --title <t> [--id REQ-001]     bind a PRD to a requirement id  (DRAFT)
  clarify <ID>                                       ask heuristic clarifying questions
  answer <ID> --question Q1 --text "..."             record a human answer
  qa <ID>                                            list questions and answers
  spec draft <ID> [--force]                          render the SPEC from PRD + Q&A
  spec approve <ID> --by <human name>                the only human approval gate
  spec revise <ID> --by <human name>                 contract change: gen+1, re-approve
  spec show <ID>                                     print the SPEC
  plan <ID> [--tasks <tasks.json>]                   gate DAG + task files (needs SPEC_APPROVED; --tasks must match the SPEC task block)
  status [<ID>]                                      state, ready tasks, blockers
  next <ID>                                          list ready tasks
  start <ID> --task <T> [--assignee agent:name]      start a task (dependencies must be DONE)
  complete <ID> --task <T> --summary "..." --evidence <file> [--evidence <file>] [--kind log]
  block <ID> --task <T> --reason "..."               mark a task BLOCKED
  fail <ID> --task <T> --reason "..."                mark a task FAILED (can be restarted)
  metrics <ID> [--git] [--since <ISO>] [--junit <file>]   write metrics/<ID>.json (--git adds git log stats, --junit adds test counts)
  audit <ID>                                         verify invariants; exit 1 if any check fails
  report <ID> [--out <file.md>] [--git] [--junit <file>]   read-only markdown summary (state, tasks, evidence, metrics, audit)
  board                                              read-only markdown table of all requirements (phase, done, ready, blocked)
  serve [--port 4180]                                local read-only web dashboard (http://127.0.0.1:4180/)
  zero-one-export <ID> [--owners <file>]             Zero One owner dispatch fragment (owner per task)
  zero-one-push <ID> --team <team.json> [--apply]    create the reqflow tasks on the Zero One task board (dry by default)
  zero-one-reconcile <ID> --file <board.json> [--apply]   read a Zero One task board file, align completed tasks
  demo [dir]                                         run the full demo into a fresh directory
  --version, -V                                      print the version
  help                                               this text

Every command writes an audit event to context/<ID>/events.jsonl.
`;

function print(v: unknown): void {
  console.log(JSON.stringify(v, null, 2));
}

const WRITE_COMMANDS = new Set(["prd", "clarify", "answer", "spec", "plan", "start", "complete", "block", "fail", "zero-one-reconcile", "zero-one-push"]);

export function runCli(argv: string[]): number {
  if (argv[0] === "--version" || argv[0] === "-V") {
    process.stdout.write(pkg.version + "\n");
    return 0;
  }
  const { pos, flags } = parse(argv);
  const cmd = pos[0];
  const wd = flags.workspace ? workspaceDir(String(flags.workspace)) : workspaceDir();
  let release: (() => void) | null = null;
  try {
    if (WRITE_COMMANDS.has(String(cmd)) && isInitialized(wd)) release = acquireWorkspaceLock(wd);
    switch (cmd) {
      case undefined:
      case "help":
      case "--help":
      case "-h": {
        process.stdout.write(USAGE);
        return 0;
      }
      case "init": {
        const dir = pos[1] ? resolve(pos[1]) : wd;
        const cfg = initWorkspace(dir, one(flags, "name"));
        print(cfg);
        return 0;
      }
      case "prd": {
        const file = one(flags, "file");
        if (!file) throw new FlowError("prd requires --file <prd.md>", 1);
        const state = bindRequirement(wd, {
          title: one(flags, "title") ?? "",
          prdFile: resolve(file),
          id: one(flags, "id"),
          actor: one(flags, "actor"),
        });
        print({ requirementId: state.requirementId, phase: state.phase, prd: state.prd });
        return 0;
      }
      case "clarify": {
        const id = pos[1];
        if (!id) throw new FlowError("usage: reqflow clarify <ID>", 1);
        const r = clarify(wd, id, one(flags, "actor"));
        print({ added: r.added, questions: r.questions.map((q) => ({ id: q.id, question: q.question })) });
        return 0;
      }
      case "answer": {
        const id = pos[1];
        const q = one(flags, "question");
        const text = one(flags, "text");
        if (!id || !q || !text) throw new FlowError("usage: reqflow answer <ID> --question Q1 --text \"...\"", 1);
        const item = answerQuestion(wd, id, q, text, one(flags, "actor") ?? "human:owner");
        print(item);
        return 0;
      }
      case "qa": {
        const id = pos[1];
        if (!id) throw new FlowError("usage: reqflow qa <ID>", 1);
        print(listQuestions(wd, id));
        return 0;
      }
      case "spec": {
        const sub = pos[1];
        const id = pos[2];
        if (!sub || !id) throw new FlowError("usage: reqflow spec <draft|approve|revise|show> <ID>", 1);
        if (sub === "draft") {
          const st = draftSpec(wd, id, { force: has(flags, "force"), actor: one(flags, "actor") });
          print({ requirementId: id, phase: st.phase, spec: st.spec.file, draftHash: st.spec.draftHash });
        } else if (sub === "approve") {
          const st = approveSpec(wd, id, one(flags, "by") ?? "");
          print({ requirementId: id, phase: st.phase, approvedBy: st.spec.approvedBy, approvedHash: st.spec.approvedHash });
        } else if (sub === "revise") {
          const st = reviseSpec(wd, id, one(flags, "by") ?? "");
          print({ requirementId: id, phase: st.phase, gen: st.gen });
        } else if (sub === "show") {
          process.stdout.write(readText(wd, loadState(wd, id).spec.file));
        } else {
          throw new FlowError(`unknown spec subcommand: ${sub}`, 1);
        }
        return 0;
      }
      case "plan": {
        const id = pos[1];
        if (!id) throw new FlowError("usage: reqflow plan <ID>", 1);
        const tf = one(flags, "tasks");
        let taskInputs: TaskInput[] | null = null;
        if (tf) taskInputs = JSON.parse(readFileSync(resolve(tf), "utf8")) as TaskInput[];
        const st = planRequirement(wd, id, { taskInputs, actor: one(flags, "actor") });
        print({ requirementId: id, phase: st.phase, gate: st.gate, taskOrder: st.taskOrder });
        return 0;
      }
      case "status": {
        const id = pos[1];
        if (id) {
          const v = statusView(wd, id);
          print({
            requirementId: id,
            title: v.state.title,
            phase: v.state.phase,
            gen: v.state.gen,
            ready: v.ready,
            tasks: v.state.taskOrder.map((k) => ({
              id: k,
              title: v.state.tasks[k].title,
              status: v.state.tasks[k].status,
              dependsOn: v.state.tasks[k].dependsOn,
              blockers: v.blockedBy[k] ?? [],
              attempts: v.state.tasks[k].attempts,
              evidence: v.state.tasks[k].evidence.length,
            })),
            events: v.events,
          });
        } else {
          print(
            listRequirementIds(wd).map((rid) => {
              const s = loadState(wd, rid);
              const done = s.taskOrder.filter((k) => s.tasks[k].status === "DONE").length;
              return { requirementId: rid, title: s.title, phase: s.phase, done, total: s.taskOrder.length };
            }),
          );
        }
        return 0;
      }
      case "next": {
        const id = pos[1];
        if (!id) throw new FlowError("usage: reqflow next <ID>", 1);
        print({ requirementId: id, ready: statusView(wd, id).ready });
        return 0;
      }
      case "start": {
        const id = pos[1];
        const t = one(flags, "task");
        if (!id || !t) throw new FlowError("usage: reqflow start <ID> --task <T>", 1);
        const st = startTask(wd, id, t, { assignee: one(flags, "assignee"), actor: one(flags, "actor") });
        print({ requirementId: id, phase: st.phase, task: st.tasks[t], ready: statusView(wd, id).ready });
        return 0;
      }
      case "complete": {
        const id = pos[1];
        const t = one(flags, "task");
        if (!id || !t) throw new FlowError("usage: reqflow complete <ID> --task <T> --summary \"...\" --evidence <file>", 1);
        const st = completeTask(wd, id, t, {
          summary: one(flags, "summary") ?? "",
          evidence: many(flags, "evidence"),
          kind: (one(flags, "kind") as Evidence["kind"] | undefined) ?? "log",
          actor: one(flags, "actor"),
        });
        print({ requirementId: id, phase: st.phase, task: st.tasks[t].status, ready: st.phase === "DONE" ? [] : statusView(wd, id).ready });
        return 0;
      }
      case "block": {
        const id = pos[1];
        const t = one(flags, "task");
        if (!id || !t) throw new FlowError("usage: reqflow block <ID> --task <T> --reason \"...\"", 1);
        const st = blockTask(wd, id, t, one(flags, "reason") ?? "", one(flags, "actor"));
        print({ requirementId: id, phase: st.phase, task: st.tasks[t].status });
        return 0;
      }
      case "fail": {
        const id = pos[1];
        const t = one(flags, "task");
        if (!id || !t) throw new FlowError("usage: reqflow fail <ID> --task <T> --reason \"...\"", 1);
        const st = failTask(wd, id, t, one(flags, "reason") ?? "", one(flags, "actor"));
        print({ requirementId: id, phase: st.phase, task: st.tasks[t].status });
        return 0;
      }
      case "metrics": {
        const id = pos[1];
        if (!id) throw new FlowError("usage: reqflow metrics <ID> [--git] [--since <ISO time>]", 1);
        print(generateMetrics(wd, loadState(wd, id), { git: has(flags, "git"), since: one(flags, "since"), junit: one(flags, "junit") }));
        return 0;
      }
      case "audit": {
        const id = pos[1];
        if (!id) throw new FlowError("usage: reqflow audit <ID>", 1);
        const report = auditRequirement(wd, id);
        print(report);
        return report.ok ? 0 : 1;
      }
      case "board": {
        process.stdout.write(renderBoard(wd));
        return 0;
      }
      case "serve": {
        const port = Number(one(flags, "port") ?? 4180);
        if (!isInitialized(wd)) throw new FlowError(`not a reqflow workspace: ${wd} — run "reqflow init" first`, 1);
        const server = createDashboardServer(wd);
        server.on("error", (e: Error) => {
          process.stderr.write(`reqflow: ${e.message}\n`);
          process.exitCode = 1;
        });
        server.listen(port, "127.0.0.1", () => {
          process.stdout.write(`reqflow dashboard: http://127.0.0.1:${port}/  (workspace: ${wd})\n`);
        });
        return 0;
      }
      case "report": {
        const id = pos[1];
        if (!id) throw new FlowError("usage: reqflow report <ID> [--out <file.md>] [--git] [--junit <file>]", 1);
        const md = renderReport(wd, id, { git: has(flags, "git"), since: one(flags, "since"), junit: one(flags, "junit") });
        const out = one(flags, "out");
        if (out) {
          const abs = resolve(out);
          writeFileSync(abs, md, "utf8");
          process.stdout.write(`wrote ${abs}\n`);
        } else {
          process.stdout.write(md);
        }
        return 0;
      }
      case "zero-one-export": {
        const id = pos[1];
        if (!id) throw new FlowError("usage: reqflow zero-one-export <ID> [--owners <owners.json>]", 1);
        print(exportZeroOne(wd, id, { ownersFile: one(flags, "owners") }));
        return 0;
      }
      case "zero-one-push": {
        const id = pos[1];
        const team = one(flags, "team") || one(flags, "file");
        if (!id || !team) throw new FlowError("usage: reqflow zero-one-push <ID> --team <team.json> [--apply] [--owners <owners.json>]", 1);
        print(pushZeroOneBoard(wd, id, resolve(team), has(flags, "apply"), { ownersFile: one(flags, "owners") }));
        return 0;
      }
      case "zero-one-reconcile": {
        const id = pos[1];
        const file = one(flags, "file");
        if (!id || !file) throw new FlowError("usage: reqflow zero-one-reconcile <ID> --file <board.json> [--apply]", 1);
        const raw = JSON.parse(readFileSync(resolve(file), "utf8")) as unknown;
        print(reconcileZeroOne(wd, id, raw, has(flags, "apply"), one(flags, "actor")));
        return 0;
      }
      case "demo": {
        const dir = resolve(pos[1] ?? "examples/demo");
        print(runDemo(dir));
        return 0;
      }
      default:
        throw new FlowError(`unknown command: ${cmd} (run "reqflow help")`, 1);
    }
  } catch (e) {
    if (e instanceof FlowError) {
      process.stderr.write(`reqflow: ${e.code === 2 ? "GATE DENIED: " : ""}${e.message}\n`);
      return e.code;
    }
    process.stderr.write(`reqflow: ${(e as Error).stack ?? String(e)}\n`);
    return 1;
  } finally {
    if (release) release();
  }
}

const invoked = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === invoked) {
  process.exitCode = runCli(process.argv.slice(2));
}
