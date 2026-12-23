# Changelog

## 0.26.3 — 2026-12-23

### Added

- Panel 任务交互证据: snapshot gains `taskInteractions` (last 40 team.json tasks: assignee/owner, status, acceptance results with evidence, commands run, output excerpt); Growth Neurons panel renders a collapsible list.

### Fixed

- README screenshot replaced with a sidebar-free crop (no workspaces / user name); old screenshot purged from git history (force-pushed).

## 0.26.0 — 2026-12-23

### Fixed — panel now loads in a real DSH web profile

- Client module id in `plugin/zero-one/client.js` changed from the old local module id to `agent-teams-requirement-flow` (mismatch caused duplicate factory registration).
- cordis patch row name is now the bare package specifier `agent-teams-requirement-flow`, and package `exports["."]` points at `plugin/index.js` (DSH only treats a bare package row as a client-plugin bundle; `./pipeline` keeps the library entry).
- Verified on a throwaway profile (`web3`, port 4191, isolated data copy): snapshot 200 with `requirements` (REQ-001 · 登录接口 · TASKS_READY · 0/3), `/requirement-flow/` 200, sidebar `公司成长图谱` opens the panel with the 需求流水线 ribbon.

## 0.25.0 — 2026-12-23

### Changed

- Restructure: the Zero One company plugin now lives under `plugin/zero-one/` (one plugin tree: `plugin/index.js` = requirement flow + company host + dashboard; `plugin/zero-one/` = company host/client/lib).
- Exports updated: `./zero-one` → `./plugin/zero-one/index.js`, `./client` → `./plugin/zero-one/client.js`.

### Fixed

- package.json `exports` keys normalized to `./zero-one` and `./client` (a bare `zero-one`/`client` key made the whole package un-importable: ERR_INVALID_PACKAGE_CONFIG).
- `plugin/index.js`: zeroOne config can also be read from `ZERO_ONE_CONFIG_FILE` (path to a JSON file).

## 0.24.0 — 2026-12-23

### Changed

- Company plugin snapshot now carries the requirement pipeline summary (`snapshot.requirements`): requirementId, title, phase, gen and per-task status/assignee/assigneeName, read from `zeroOne.reqflowWorkspace`.
- Growth Neurons panel: new 「需求流水线」 ribbon under the header (chips link to `/requirement-flow/`).
- `plugin/index.js`: `zeroOne` config can also come from env `ZERO_ONE_CONFIG` (JSON).

## 0.23.0 — 2026-12-23

### Changed — 公司插件与需求流水线合成一个包

- `plugin/index.js`: when `config.zeroOne` is set, also mounts the Zero One company plugin host (`zero_one_company` tool + `/api/plugins/zero-one-company/*`).
- `package.json`: exports `./zero-one` and `./client` (→ `plugin/zero-one/client.js`), and `dsh.client` (layout/sidebar/locale) so the Growth Neurons panel ships with the same package.
- `plugin/zero-one/client.js`: panel header gets a 「需求流水线 ↗」 link to `/requirement-flow/`.
- `plugin/cordis.patch.yml`: `zeroOne:` config block documented (commented placeholder).

## 0.22.0 — 2026-12-23

### Added

- **`plugin/zero-one/` — the Zero One company-evolution plugin itself** (the Collective Intelligence / Growth Neurons panel):
  11-owner roster, evidence-backed knowledge, private experience with review gates, Growth Neurons client
  (`client.js` + `styles.css`), host tool `zero_one_company` (`index.js`), locale, icon. Local absolute paths were
  replaced with placeholders; `cordis.patch.yml` is a template (workspace / evidenceRoots / teamId / dataRoot).

## 0.21.0 — 2026-12-23

### Added

- **`zero-one-push <ID> --team <team.json> [--apply]`** — write the reqflow tasks into a Zero One task board:
  DAG-ordered append of `t<taskSeq+1>` tasks (status pending, assignee = ownerId, dependencies = board ids,
  description keeps `[reqflow:ID:T]`), taskSeq updated; dry-run by default; `--apply` backs up
  `team.json.bak-reqflow-<ts>` and writes atomically; idempotent by ref. DSH tool action `zero-one-push`.

### Tests

- 69 `node:test` cases: pushZeroOneBoard (dry / apply / backup / ids / dependency mapping / idempotent).

## 0.20.0 — 2026-12-23

### Changed (rewrite)

- **The team adapter now targets the Zero One company (owner roster) instead of dsh-agent-teams.**
  - `export-team` / `reconcile-team` removed; `team-adapter.ts` deleted.
  - `zero-one-export <ID> [--owners owners.json]` → `context/<ID>/zero-one-dispatch.json` with the 11-owner roster
    (零壹 / 衡策 / 构实 / 知序 / 守衡 / 明鉴 / 知衡 / 慎行 / 衡账 / 衡图 / 衡验), keyword-based `suggestOwner`
    (衡策 架构·SPEC·接口 / 构实 实现·后端·数据模型 / 衡验 测试·验收·发布 / 明鉴 质量 / 知序 文档·知识 /
    衡图 界面 / 慎行 安全 / 守衡 恢复 / 衡账 成本 / 知衡 需求 / 零壹 兜底), board-shaped `tasks[]` with `assignee` and
    `ref: [reqflow:ID:T]`.
  - `zero-one-reconcile <ID> --file <board.json> [--apply]` reads task-board `tasks[]` (or `{team:{tasks}}`),
    matches by id / `ID:T` / `ref` / description marker; applies only `completed` tasks whose dependencies are DONE;
    board `output` becomes `runs/<ID>/<T>/zero-one-output.md` evidence.
  - DSH tool actions renamed to `zero-one-export` / `zero-one-reconcile`; demo assigns owner ids per task;
    dashboard shows the owner (assigneeName); pipeline diagram/README/INTEGRATION rewritten; `scripts/demo-zero-one-sync.mjs`.

### Tests

- 68 `node:test` cases: Zero One adapter tests replace the agent-teams adapter tests (roster / suggestOwner / export / reconcile / owners.json).

## 0.19.0 — 2026-12-23

### Added

- **Web dashboard** — `reqflow serve [--port 4180] [--workspace <dir>]` (zero-dependency node:http server + one HTML page `web/index.html`):
  requirement list, task table, 10-item audit, metrics and recent events, refreshed every 3 s (read-only).
- DSH plugin: when the host exposes `webServer`, registers the same page at `/requirement-flow/` (`dashboardRoute`).

### Tests

- 68 `node:test` cases (was 64): dashboardState summary, dashboardRoute (HTML / 302 / JSON / 404), HTTP server, plugin webServer registration.
- Documentation: README (dashboard section + screenshot `docs/assets/dashboard.png`), README.en, WALKTHROUGH §8, EVALUATION row.

## 0.18.0 — 2026-12-23

### Tests

- 64 `node:test` cases (was 59): adversarial audit tests — fabricated `task_started` (gate-order), spec_approved moved after a task_started (approval-before-execution), removed event line (event-seq), phase=DONE with TODO task (phase-done), foreign requirement id (event-ids).
- Coverage: lines 96.98% · branches 76.65% · functions 95.73%.

## 0.17.0 — 2026-12-23

### Fixed

- `toWorkspaceRelative` no longer rejects a valid file whose name starts with `..` (e.g. `..notes.txt`);
  only `..` itself and `..` + separator are treated as escaping the workspace. Found in a second self-review pass.

### Tests

- 59 `node:test` cases (was 58): `..notes.txt` accepted as workspace-relative.

## 0.16.0 — 2026-12-23

### Fixed

- **Plan override guard**: `plan --tasks <file>` / `planRequirement(..., { taskInputs })` no longer lets a caller inject
  tasks that differ from the approved SPEC task block; a differing override is rejected (edit the SPEC and re-approve).
  Found in a self code review: the override could have bypassed the single-human-approval invariant.

### Tests

- 58 `node:test` cases (was 57): differing override rejected, phase stays SPEC_APPROVED, no gate written.
- Coverage: lines 96.98% · branches 75.76% · functions 95.73%.

## 0.15.0 — 2026-12-23

### Tests

- 57 `node:test` cases (was 53): audit failure paths — fresh DRAFT (8 checks, no spec-hash/gate), tampered SPEC
  (spec-hash fails), deleted gate file / task file, export before plan, reconcile in-progress skipped.
- Coverage: lines 96.96% · branches 75.59% · functions 95.68%.

## 0.14.0 — 2026-12-23

### Added

- **Performance smoke** `scripts/bench.mjs [N]`: builds a chain of N tasks (default 120, up to 2000), plans it,
  starts+completes each task with an evidence file, then times audit / team export / report / board.
  N=120 on the dev box: plan 246 ms, 120 steps 3402 ms (28.35 ms/task), audit 20 ms, export 3 ms, report 18 ms.

## 0.13.0 — 2026-12-23

### Tests

- 53 `node:test` cases (was 50): relative `--workspace` + `board`; `metrics --git` only adds `vcs` in a git repo when asked;
  `spec approve` rejects an invalid task block.
- Coverage: lines 96.47% · branches 73.90% · functions 95.06%.

## 0.12.0 — 2026-12-23

### Tests

- 50 `node:test` cases (was 48): CLI error paths (unknown command, missing flags, unknown id, approve without `--by`,
  start unknown task, complete without evidence -> exit 1).
- Coverage: lines 96.24% · branches 73.63% · functions 95.06%.

## 0.11.0 — 2026-12-23

### Tests

- 48 `node:test` cases (was 43): store errors (duplicate init, uninitialised workspace), id allocation/validation,
  unknown id, workspace-relative path / outside-workspace refusal, stale lock (>60 s) replacement.
- Coverage: lines 96.19% · branches 72.96% · functions 95.06%.

## 0.10.0 — 2026-12-23

### Tests

- 43 `node:test` cases (was 39): spec heuristics (clarificationQuestions only for missing sections),
  parseSpecTasks null / invalid JSON, approveSpec refuses a SPEC without a task block, renderTaskFile.
- Coverage: lines 95.47% · branches 71.93% · functions 94.44%.

## 0.9.0 — 2026-12-23

### Changed

- `renderReport(dir, id, opts)` accepts `{ git, since, junit }`; `report <ID> [--out file.md] [--git] [--junit <file>]`
  and the plugin action `report` expose the same (VCS block and tests line in the Markdown report).

### Tests

- 39 `node:test` cases (was 36): CLI extras (qa / spec show / spec revise / status list / next; export-team;
  reconcile-team dry + --apply; block / fail / complete) and `renderReport --junit` tests line.
- Coverage (node --test --experimental-test-coverage): lines 95.29% · branches 70.98% · functions 94.44%.

## 0.8.0 — 2026-12-23

### Added

- **Read-only multi-requirement board**: `reqflow board` renders one Markdown table row per requirement
  (phase, done/total, ready tasks, blocked tasks); `renderBoard(dir)` in `src/board.ts`; plugin action `board`.

### Tests

- 36 `node:test` cases (was 33): board rows (multi-requirement, empty workspace); lock concurrency test
  (two CLI `start` processes on the same task -> exactly one succeeds, attempts stays 1).

## 0.7.0 — 2026-12-23

### Added

- **JUnit test summary in metrics**: `reqflow metrics <ID> --junit <file.xml>` parses `<testsuite>` attributes
  (suites, tests, failures, errors, skipped) into a `tests` block of `metrics/<ID>.json`. Zero-dependency parser (`src/junit.ts`).
  `generateMetrics(..., { junit })` and the plugin's `requirement_flow {action:"metrics", junit:"..."}` expose the same.
- `docs/RELATED.md`: related work and positioning.

### Tests

- 33 `node:test` cases (was 31): parseJunit sums testsuite attributes; `generateMetrics --junit` attaches `tests` only when requested.

## 0.6.0 — 2026-12-23

### Added

- **Read-only requirement report**: `reqflow report <ID> [--out <file.md>]` renders one Markdown page from state, gate, task statuses, evidence, metrics and the latest events (no mutation). `renderReport(dir, id)` in `src/report.ts`; plugin action `report`.

### Docs

- `docs/WALKTHROUGH.md` (real CLI outputs) and `docs/ROADMAP.md`; linked from both READMEs.

### Tests

- 31 `node:test` cases (was 29): renderReport lifecycle and CLI report / --out.

## 0.5.0 — 2026-12-23

### Added

- **Optional VCS metrics**: `reqflow metrics <ID> --git [--since <ISO>]` adds a `vcs` block
  (commits, insertions, deletions, filesChanged, since) computed from `git log --numstat`.
  `generateMetrics(..., { git: true })` and the plugin's `requirement_flow {action:"metrics", git:true}` expose the same.
  Git is only invoked when asked and the workspace is a git repository.
- `src/vcs.ts`: `isGitRepo`, `gitStats`; `VcsStats` type in `src/types.ts`.

### Tests

- 29 `node:test` cases (was 27): gitStats counting and `--since` filter; `generateMetrics --git` injects `vcs` only when requested.

## 0.4.0 — 2026-12-23

### Added

- **Library-level locking**: every workflow write function (bind / clarify / answer / spec draft / approve / revise / plan / start / complete / block / fail) takes the workspace lock for its whole read-modify-write cycle. Re-entrant within one process (nested calls such as reconcileTeam -> startTask/completeTask are cheap); across processes it waits up to `REQFLOW_LOCK_TIMEOUT_MS` and then reports `workspace is busy`.

### Tests

- 27 `node:test` cases (was 25): foreign lock -> busy; re-entrant lock survives nested calls and is released.

## 0.3.0 — 2026-12-23

### Added

- **CLI workspace lock** (`<workspace>/.reqflow.lock`): every write command holds it for its whole read-modify-write cycle.
  Stale lock (60 s) is removed; waiting is bounded by `REQFLOW_LOCK_TIMEOUT_MS` (default 3000 ms) → `workspace is busy` (exit 1).
- **`audit` new check `event-seq`** (10 checks in total): event sequence numbers must be contiguous (1..n); catches lost or rewritten audit lines.
- **`reqflow --version` / `-V`**.

### Tests

- 25 `node:test` cases (was 23): `--version`, workspace-lock busy path.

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
- **Audit**: invariant checks including event-log replay of gate order; exit 1 on any failure (9 checks in 0.1.0; `event-seq` added in 0.3.0 -> 10).
- **AgentTeams adapter**: export AgentTeams-shaped tasks (`id`, `subject`, `description`, `status`,
  `dependencies`, `assignee`, `output`) and reconcile a `team.json` (`TeamState.tasks[]`) back into the
  requirement — only when the gate allows it, with the member `output` stored as evidence.
- **Docs**: bilingual README (中文 / English), `docs/ARCHITECTURE.md`, `docs/DESIGN-NOTES.md` (facts vs.
  inference vs. design choices), `docs/INTEGRATION.md` (AgentTeams), pipeline diagram (`docs/assets/pipeline.svg|png`).
- **Tests**: 21 `node:test` cases (DAG, state machine, approval rules, gate denial, evidence, fail/retry,
  SPEC tamper detection, audit, adapter, CLI end-to-end) and a demo workspace under `examples/demo`.
- **CI**: GitHub Actions on Node 22.18 and 24 (tests + demo + audit).
