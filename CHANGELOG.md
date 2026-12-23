# Changelog

## 0.2.0 — 2026-12-23

### Added

- **Optional DSH plugin** (`plugin/`): registers the `requirement_flow` tool (action-driven:
  `bind / clarify / answer / spec-draft / spec-approve / spec-revise / plan / start / complete / block / fail /
  status / metrics / audit / export-team / reconcile-team`) as a thin adapter over `src/`. Ships a
  `dsh.bundle.patch` (`plugin/cordis.patch.yml`). Covered by `test/plugin.test.ts` with a mock ctx and verified in a
  real DSH headless profile (link install; `requirement_flow {action:"status"}` → `REQ-001 · DONE · 导出需求状态看板`,
  session-1f882441…; the web profile was not touched).
- README badges (CI, release, license) and package metadata (`repository`, `homepage`, `bugs`, `author`).
- `.github/workflows/test.yml` runs the suite, the demo and the audit on Node 22.18 and 24.

### Tests

- 23 `node:test` cases (was 21).

## 0.1.0 — 2026-12-23

First public version.

### Added

- **CLI + library** (`reqflow`, zero runtime dependencies, Node ≥ 22.18 native TypeScript):
  `init`, `prd`, `clarify`, `answer`, `qa`, `spec draft|approve|revise|show`, `plan`, `status`, `next`,
  `start`, `complete`, `block`, `fail`, `metrics`, `audit`, `export-team`, `reconcile-team`, `demo`.
- **Pipeline state machine**: `DRAFT → CLARIFYING → SPEC_READY → SPEC_APPROVED → TASKS_READY → RUNNING → (BLOCKED | FAILED) → DONE`.
- **SPEC approval** as the only human gate: `--by <human>` required, `agent:*` identities rejected,
  approval records `sha256(SPEC)`; any later edit invalidates the approval; `spec revise` bumps `gen` and requires re-approval.
- **Gate DAG**: uniqueness / reference / acyclicity validation, topological order, readiness, and
  `start` refusal with exit code 2 + `gate_denied` event when a dependency is not `DONE`. No bypass switch.
- **Evidence**: `complete` requires a `RUNNING` task, a summary and at least one existing evidence file;
  evidence is bound to task, time and actor.
- **Metrics**: computed from state + append-only event log (`completion`, task status counts,
  `evidenceCount`, `humanInterventions`, `agentActions`, `gateDenials`, `leadTimeMs`, `cycleTimeMs`).
- **Audit**: 7 invariant checks including event-log replay of gate order; exit 1 on any failure.
- **AgentTeams adapter**: export AgentTeams-shaped tasks (`id`, `subject`, `description`, `status`,
  `dependencies`, `assignee`, `output`) and reconcile a `team.json` (`TeamState.tasks[]`) back into the
  requirement — only when the gate allows it, with the member `output` stored as evidence.
- **Docs**: bilingual README (中文 / English), `docs/ARCHITECTURE.md`, `docs/DESIGN-NOTES.md` (facts vs.
  inference vs. design choices), `docs/INTEGRATION.md` (AgentTeams), pipeline diagram (`docs/assets/pipeline.svg|png`).
- **Tests**: 21 `node:test` cases (DAG, state machine, approval rules, gate denial, evidence, fail/retry,
  SPEC tamper detection, audit, adapter, CLI end-to-end) and a demo workspace under `examples/demo`.
- **CI**: GitHub Actions on Node 22.18 and 24 (tests + demo + audit).
