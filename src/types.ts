/** Shared data model for the requirement pipeline. */

export type Phase =
  | "DRAFT"
  | "CLARIFYING"
  | "SPEC_READY"
  | "SPEC_APPROVED"
  | "TASKS_READY"
  | "RUNNING"
  | "BLOCKED"
  | "FAILED"
  | "DONE";

export type TaskStatus = "TODO" | "RUNNING" | "BLOCKED" | "DONE" | "FAILED";

export interface Evidence {
  /** Workspace-relative artifact path (must exist on disk when recorded). */
  path: string;
  kind: "log" | "test" | "diff" | "screenshot" | "reading" | "notes";
  at: string;
  by: string;
  note?: string;
}

export interface TaskState {
  id: string;
  title: string;
  dependsOn: string[];
  status: TaskStatus;
  assignee: string | null;
  attempts: number;
  startedAt: string | null;
  finishedAt: string | null;
  evidence: Evidence[];
  summary: string | null;
  blockedReason: string | null;
}

export interface SpecMeta {
  file: string;
  approvedBy: string | null;
  approvedAt: string | null;
  /** sha256 of the SPEC text that was approved. Any later edit is a contract change. */
  approvedHash: string | null;
  draftHash: string | null;
}

export interface GateNode {
  id: string;
  title: string;
  taskFile: string;
  dependsOn: string[];
}

export interface Gate {
  requirementId: string;
  spec: string;
  nodes: GateNode[];
}

export interface ReqState {
  requirementId: string;
  title: string;
  phase: Phase;
  /** Bumped whenever the approved SPEC is revised after approval. Old approvals do not carry over. */
  gen: number;
  createdAt: string;
  updatedAt: string;
  prd: string;
  qa: string;
  spec: SpecMeta;
  gate: { file: string } | null;
  tasks: Record<string, TaskState>;
  taskOrder: string[];
}

export interface WorkspaceConfig {
  name: string;
  schema: 1;
  createdAt: string;
}

export type Actor = string;

export interface PipelineEvent {
  seq: number;
  at: string;
  requirementId: string;
  action: string;
  actor: Actor;
  taskId?: string;
  detail?: Record<string, unknown>;
}

export interface TaskInput {
  id: string;
  title: string;
  goal: string;
  inputs?: string[];
  deliverables?: string[];
  acceptance: string[];
  tests?: string[];
  tools?: string[];
  dependsOn: string[];
}

export interface NeedInput {
  title: string;
  prd: string;
  requirementId?: string;
}

export interface AuditCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface AuditReport {
  requirementId: string;
  ok: boolean;
  checks: AuditCheck[];
}

export interface VcsStats {
  repo: string;
  since: string | null;
  commits: number;
  insertions: number;
  deletions: number;
  filesChanged: number;
  generatedAt: string;
}

export interface TestSummary {
  source: string;
  suites: number;
  tests: number;
  failures: number;
  errors: number;
  skipped: number;
}

export interface MetricsReport {
  requirementId: string;
  title: string;
  phase: Phase;
  completion: number;
  tasks: { total: number; TODO: number; RUNNING: number; BLOCKED: number; DONE: number; FAILED: number };
  evidenceCount: number;
  humanInterventions: number;
  agentActions: number;
  gateDenials: number;
  leadTimeMs: number | null;
  cycleTimeMs: number | null;
  /** Present only when `metrics --git` was requested. */
  vcs?: VcsStats;
  /** Present only when `metrics --junit <file>` was requested. */
  tests?: TestSummary;
  generatedAt: string;
}
