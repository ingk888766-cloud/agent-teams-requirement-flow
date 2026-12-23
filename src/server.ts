/**
 * Local dashboard for a reqflow workspace (zero-dependency: node:http + one
 * static HTML page in web/index.html).
 *
 * Two entry points share the same data:
 *   - `reqflow serve [--port 4180]` -> localhost dashboard
 *   - the DSH plugin registers the route /requirement-flow/ on the host's
 *     webServer and delegates to dashboardRoute()
 */
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { listRequirementIds, loadState, readEvents } from "./store.ts";
import { auditRequirement } from "./audit.ts";
import { computeMetrics } from "./metrics.ts";
import { blockingDependencies, readyTaskIds } from "./gate.ts";
import { ownerDisplay } from "./zero-one.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB_DIR = join(HERE, "..", "web");

export interface DashboardTask {
  id: string;
  title: string;
  status: string;
  dependsOn: string[];
  attempts: number;
  evidence: number;
  assignee: string | null;
  assigneeName: string;
}

export interface DashboardRequirement {
  id: string;
  title: string;
  phase: string;
  gen: number;
  approvedBy: string | null;
  approvedAt: string | null;
  tasks: DashboardTask[];
  ready: string[];
  blocked: Record<string, string[]>;
  metrics: {
    completion: number;
    evidenceCount: number;
    humanInterventions: number;
    agentActions: number;
    gateDenials: number;
    leadTimeMs: number | null;
    cycleTimeMs: number | null;
  };
  audit: { ok: boolean; checks: { name: string; ok: boolean; detail: string }[] };
  events: { seq: number; at: string; action: string; actor: string; taskId?: string }[];
}

export interface DashboardState {
  workspace: string;
  generatedAt: string;
  requirements: DashboardRequirement[];
}

function buildRequirement(dir: string, id: string): DashboardRequirement {
  const s = loadState(dir, id);
  const events = readEvents(dir, id);
  const m = computeMetrics(s, events);
  const audit = auditRequirement(dir, id);
  const blocked: Record<string, string[]> = {};
  for (const tid of s.taskOrder) {
    if (s.tasks[tid].status !== "DONE") blocked[tid] = blockingDependencies(s, tid);
  }
  return {
    id,
    title: s.title,
    phase: s.phase,
    gen: s.gen,
    approvedBy: s.spec.approvedBy,
    approvedAt: s.spec.approvedAt,
    tasks: s.taskOrder.map((tid) => {
      const t = s.tasks[tid];
      return { id: tid, title: t.title, status: t.status, dependsOn: [...t.dependsOn], attempts: t.attempts, evidence: t.evidence.length, assignee: t.assignee, assigneeName: ownerDisplay(t.assignee) };
    }),
    ready: readyTaskIds(s),
    blocked,
    metrics: {
      completion: m.completion,
      evidenceCount: m.evidenceCount,
      humanInterventions: m.humanInterventions,
      agentActions: m.agentActions,
      gateDenials: m.gateDenials,
      leadTimeMs: m.leadTimeMs,
      cycleTimeMs: m.cycleTimeMs,
    },
    audit: { ok: audit.ok, checks: audit.checks },
    events: events.slice(-15).map((e) => ({ seq: e.seq, at: e.at, action: e.action, actor: e.actor, ...(e.taskId ? { taskId: e.taskId } : {}) })),
  };
}

export function dashboardState(dir: string): DashboardState {
  return {
    workspace: dir,
    generatedAt: new Date().toISOString(),
    requirements: listRequirementIds(dir).map((id) => buildRequirement(dir, id)),
  };
}

export function dashboardHtml(): string {
  return readFileSync(join(WEB_DIR, "index.html"), "utf8");
}

const HTML_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store, must-revalidate" };
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

/** DSH plugin route handler (Fetch-style): /requirement-flow/ and /requirement-flow/api/state. */
export async function dashboardRoute(dir: string, request: { url?: string }): Promise<Response> {
  const url = new URL(String(request?.url ?? "/"), "http://localhost");
  let p = decodeURIComponent(url.pathname || "");
  const base = "/requirement-flow";
  if (p === base) return new Response(null, { status: 302, headers: { location: base + "/" } });
  if (p.startsWith(base)) p = p.slice(base.length) || "/";
  try {
    if (p === "/" || p === "/index.html") return new Response(dashboardHtml(), { status: 200, headers: HTML_HEADERS });
    if (p === "/api/state") return new Response(JSON.stringify(dashboardState(dir)), { status: 200, headers: JSON_HEADERS });
    return new Response("not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  } catch (e) {
    return new Response("reqflow dashboard error: " + ((e as Error).message ?? String(e)), {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}

/** Start a localhost dashboard server (`reqflow serve`). */
export function createDashboardServer(dir: string): Server {
  return createServer((req, res) => {
    const url = new URL(String(req.url ?? "/"), "http://localhost");
    const p = url.pathname;
    const send = (status: number, headers: Record<string, string>, body: string) => {
      res.writeHead(status, headers);
      res.end(body);
    };
    try {
      if (p === "/" || p === "/index.html") return send(200, HTML_HEADERS, dashboardHtml());
      if (p === "/api/state") return send(200, JSON_HEADERS, JSON.stringify(dashboardState(dir)));
      return send(404, { "content-type": "text/plain; charset=utf-8" }, "not found");
    } catch (e) {
      return send(500, { "content-type": "text/plain; charset=utf-8" }, "reqflow dashboard error: " + ((e as Error).message ?? String(e)));
    }
  });
}

export function serveDashboard(dir: string, port = 4180, host = "127.0.0.1"): Promise<Server> {
  const server = createDashboardServer(dir);
  return new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => resolvePromise(server));
  });
}
