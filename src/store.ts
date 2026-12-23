/**
 * Workspace store: directory layout, state persistence, append-only event log.
 *
 * Layout (one workspace = one materials repo):
 *   reqflow.json                     workspace config
 *   requirements/<ID>/prd.md         the original PRD (verbatim)
 *   requirements/<ID>/qa.json        clarification questions and answers
 *   specs/<ID>.spec.md               the SPEC — the only file a human must review
 *   gates/<ID>.gate.json             the gate DAG
 *   tasks/<ID>/tasks.json            structured task inputs (the source of the gate)
 *   tasks/<ID>/<T>.md                task files handed to agents
 *   runs/<ID>/...                    evidence artifacts
 *   context/<ID>/state.json          pipeline state (single writer: this module)
 *   context/<ID>/events.jsonl        append-only audit trail (every action)
 *   metrics/<ID>.json                generated metrics report
 */
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { Gate, PipelineEvent, ReqState, TaskStatus, WorkspaceConfig } from "./types.ts";

export const SCHEMA = 1;
const DIRS = ["requirements", "specs", "gates", "tasks", "runs", "context", "metrics"] as const;

export class FlowError extends Error {
  code: number;
  constructor(message: string, code = 1) {
    super(message);
    this.name = "FlowError";
    this.code = code;
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Resolve a workspace directory. Defaults to the current working directory. */
export function workspaceDir(explicit?: string): string {
  return explicit ? resolve(explicit) : resolve(process.cwd());
}

export function isInitialized(dir: string): boolean {
  return existsSync(join(dir, "reqflow.json"));
}

export function initWorkspace(dir: string, name?: string): WorkspaceConfig {
  mkdirSync(dir, { recursive: true });
  if (isInitialized(dir)) {
    throw new FlowError(`workspace already initialized: ${dir}`, 1);
  }
  for (const d of DIRS) mkdirSync(join(dir, d), { recursive: true });
  const config: WorkspaceConfig = {
    name: name ?? dir.split(/[\\/]/).filter(Boolean).pop() ?? "reqflow-workspace",
    schema: SCHEMA,
    createdAt: nowIso(),
  };
  writeFileSync(join(dir, "reqflow.json"), JSON.stringify(config, null, 2) + "\n", "utf8");
  return config;
}

export function loadConfig(dir: string): WorkspaceConfig {
  const f = join(dir, "reqflow.json");
  if (!existsSync(f)) {
    throw new FlowError(`not a reqflow workspace (missing reqflow.json): ${dir} — run "reqflow init" first`, 1);
  }
  const cfg = JSON.parse(readFileSync(f, "utf8")) as WorkspaceConfig;
  if (cfg.schema !== SCHEMA) {
    throw new FlowError(`unsupported workspace schema ${cfg.schema} (this build reads schema ${SCHEMA})`, 1);
  }
  return cfg;
}

/** All requirement IDs present in the workspace (sorted). */
export function listRequirementIds(dir: string): string[] {
  const base = join(dir, "requirements");
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

export function statePath(dir: string, id: string): string {
  return join(dir, "context", id, "state.json");
}

export function eventsPath(dir: string, id: string): string {
  return join(dir, "context", id, "events.jsonl");
}

export function loadState(dir: string, id: string): ReqState {
  const f = statePath(dir, id);
  if (!existsSync(f)) throw new FlowError(`unknown requirement: ${id}`, 1);
  return JSON.parse(readFileSync(f, "utf8")) as ReqState;
}

/** Atomic write (tmp + rename) with refreshed updatedAt. */
export function saveState(dir: string, state: ReqState): void {
  state.updatedAt = nowIso();
  const f = statePath(dir, state.requirementId);
  mkdirSync(dirname(f), { recursive: true });
  const tmp = `${f}.tmp-${process.pid}`;
  writeFileSync(tmp, JSON.stringify(state, null, 2) + "\n", "utf8");
  renameSync(tmp, f);
}

export function writeText(dir: string, relPath: string, text: string): string {
  const f = join(dir, relPath);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, text, "utf8");
  return relPath;
}

export function readText(dir: string, relPath: string): string {
  return readFileSync(join(dir, relPath), "utf8");
}

export function exists(dir: string, relPath: string): boolean {
  return existsSync(join(dir, relPath));
}

/** Normalize an evidence path to a workspace-relative POSIX path. */
export function toWorkspaceRelative(dir: string, file: string): string {
  const abs = isAbsolute(file) ? file : resolve(dir, file);
  const rel = relative(dir, abs);
  if (rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) {
    throw new FlowError(`path is outside the workspace: ${file}`, 1);
  }
  return rel.split("\\").join("/");
}

export function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

export function readEvents(dir: string, id: string): PipelineEvent[] {
  const f = eventsPath(dir, id);
  if (!existsSync(f)) return [];
  const out: PipelineEvent[] = [];
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    if (line.trim()) out.push(JSON.parse(line) as PipelineEvent);
  }
  return out;
}

/** Append one audit event; seq is strictly increasing per requirement. */
export function appendEvent(
  dir: string,
  id: string,
  action: string,
  actor: string,
  detail?: Record<string, unknown>,
  taskId?: string,
): PipelineEvent {
  const events = readEvents(dir, id);
  const ev: PipelineEvent = {
    seq: (events[events.length - 1]?.seq ?? 0) + 1,
    at: nowIso(),
    requirementId: id,
    action,
    actor,
    ...(taskId ? { taskId } : {}),
    ...(detail ? { detail } : {}),
  };
  const f = eventsPath(dir, id);
  mkdirSync(dirname(f), { recursive: true });
  appendFileSync(f, JSON.stringify(ev) + "\n", "utf8");
  return ev;
}

/** Allocate the next requirement ID like REQ-001. */
export function allocateRequirementId(dir: string, prefix = "REQ"): string {
  const ids = listRequirementIds(dir);
  let max = 0;
  for (const id of ids) {
    const m = new RegExp(`^${prefix}-(\\d+)$`).exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

/**
 * Cross-process workspace lock, held by one CLI command for its whole
 * read-modify-write cycle. A stale lock (older than 60 s) is removed; waiting
 * is bounded by REQFLOW_LOCK_TIMEOUT_MS (default 3000 ms). The lock file lives
 * at <workspace>/.reqflow.lock.
 */
const heldLocks = new Map<string, number>();

export function acquireWorkspaceLock(dir: string): () => void {
  const key = resolve(dir);
  // Re-entrant within one process: the CLI takes the lock once per command and
  // the workflow functions take it again for their own read-modify-write cycle.
  const depth = heldLocks.get(key) ?? 0;
  if (depth > 0) {
    heldLocks.set(key, depth + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const left = (heldLocks.get(key) ?? 1) - 1;
      if (left <= 0) heldLocks.delete(key);
      else heldLocks.set(key, left);
    };
  }
  const lockFile = join(key, ".reqflow.lock");
  const timeoutMs = Number(process.env.REQFLOW_LOCK_TIMEOUT_MS ?? 3000);
  const started = Date.now();
  for (;;) {
    try {
      const fd = openSync(lockFile, "wx");
      writeFileSync(fd, `${process.pid} ${new Date().toISOString()}\n`);
      closeSync(fd);
      heldLocks.set(key, 1);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        heldLocks.delete(key);
        try {
          unlinkSync(lockFile);
        } catch {
          /* already gone */
        }
      };
    } catch (e) {
      if ((e as { code?: string }).code !== "EEXIST") throw e;
      try {
        if (Date.now() - statSync(lockFile).mtimeMs > 60_000) {
          unlinkSync(lockFile);
          continue;
        }
      } catch {
        /* raced with the holder */
      }
      if (Date.now() - started > timeoutMs) {
        throw new FlowError(`workspace is busy: another reqflow process holds ${lockFile}`, 1);
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
}

export const REQUIREMENT_ID_RE = /^[A-Z][A-Z0-9]*-\d+$/;

export function assertRequirementId(id: string): void {
  if (!REQUIREMENT_ID_RE.test(id)) {
    throw new FlowError(`invalid requirement id "${id}" (expected e.g. REQ-001 or PROJ-123)`, 1);
  }
}

export function loadGate(dir: string, state: ReqState): Gate {
  if (!state.gate) throw new FlowError(`requirement ${state.requirementId} has no gate yet (run "plan" after SPEC approval)`, 1);
  const f = join(dir, state.gate.file);
  if (!existsSync(f)) throw new FlowError(`gate file missing: ${state.gate.file}`, 1);
  return JSON.parse(readFileSync(f, "utf8")) as Gate;
}

export function statusCounts(state: ReqState): Record<TaskStatus, number> {
  const c: Record<TaskStatus, number> = { TODO: 0, RUNNING: 0, BLOCKED: 0, DONE: 0, FAILED: 0 };
  for (const t of Object.values(state.tasks)) c[t.status]++;
  return c;
}
