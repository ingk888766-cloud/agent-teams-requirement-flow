# agent-teams-requirement-flow

**Turn one natural-language requirement into an approved SPEC, an unbypassable gate DAG, tasks a multi-agent team can execute, and evidence + metrics for the whole run.**

[中文](./README.md) · [Architecture](./docs/ARCHITECTURE.md) · [Design notes (中文)](./docs/DESIGN-NOTES.md) · [Zero One team integration (中文)](./docs/INTEGRATION.md) · [Evaluation (中文)](./docs/EVALUATION.md) · [Walkthrough (中文)](./docs/WALKTHROUGH.md) · [Roadmap (中文)](./docs/ROADMAP.md) · [Related work (中文)](./docs/RELATED.md) · [API (中文)](./docs/API.md)

![pipeline](docs/assets/pipeline.png)

[![test](https://github.com/ingk888766-cloud/agent-teams-requirement-flow/actions/workflows/test.yml/badge.svg)](https://github.com/ingk888766-cloud/agent-teams-requirement-flow/actions/workflows/test.yml)
![release](https://img.shields.io/github/v/release/ingk888766-cloud/agent-teams-requirement-flow)
![license](https://img.shields.io/badge/license-MIT-0B7285)

`node ≥ 22.18` · zero runtime dependencies · TypeScript (native type stripping) · MIT · 69 tests passing

## Why

A multi-agent company team — Zero One's owner roster (零壹 / 衡策 / 构实 / 知序 / 守衡 / 明鉴 / 知衡 / 慎行 / 衡账 / 衡图 / 衡验) — answers **who owns what**:
captain, resumable members, task board with dependencies, direct messages, auto-claim, live panel, quality gates.

It does not answer the **delivery** questions:

| Question | Answer in this repo |
| --- | --- |
| Who defines "done"? | **SPEC** — the only file a human must review |
| Who guarantees task order? | **Gate DAG** — a task cannot start until every dependency is DONE; no bypass switch |
| Where is the proof? | **Evidence** — completion requires an existing file bound to task / time / actor |
| How is the run measured? | **Metrics** — computed from state + event log, never self-reported |
| Where is the human / AI boundary? | Humans answer clarification questions and approve the SPEC; AI does the rest in gate order |

The invariants are our own design contract; facts vs. inference vs. design choices are separated in [docs/DESIGN-NOTES.md](./docs/DESIGN-NOTES.md).
The adapter dispatches tasks to the Zero One owners (`zero-one-export`), writes them to their task board (`zero-one-push --apply`) and reads results back (`zero-one-reconcile --apply`).

**Not included**: no LLM calls and no agent runtime of its own. A zero-dependency dashboard and a DSH panel are included; execution is left to your agent (the owner positions, or anything that can read a task file).

## Hard gates

1. **Gate first** — `start` refuses a task whose dependencies are not all `DONE` (exit 2, `gate_denied` event);
   `audit` replays the event log to verify the order.
2. **SPEC is the only human approval point** — `spec approve <ID> --by <human>`; `agent:*` identities are rejected;
   `plan` checks `sha256(SPEC) == approvedHash`; a change is `spec revise` (gen+1) and needs a new approval.
3. **Evidence required** — `complete` requires a `RUNNING` task, `--summary`, and at least one existing `--evidence` file.

## Quick start

```bash
node bin/reqflow.js demo examples/demo        # PRD → DONE: evidence, metrics, audit, Zero One dispatch
node --test "test/*.test.ts"                  # 69 tests: DAG, state machine, gates, audit failure paths, plan-override guard, adapter, plugin, lock, vcs, junit, report, board, spec, store, CLI
node scripts/demo-zero-one-sync.mjs           # Zero One sync demo: export -> board tasks -> reconcile -> audit
npm install -g . && reqflow help              # optional CLI install
```

```bash
reqflow init my-ws && cd my-ws
reqflow prd --file ../prd.md --title "Login API" --id REQ-001
reqflow clarify REQ-001
reqflow answer REQ-001 --question Q1 --text "200 + token on success, 401 on bad credentials"
reqflow spec draft REQ-001
reqflow spec approve REQ-001 --by "alice"     # the only human approval gate
reqflow plan REQ-001                          # SPEC hash → gate DAG + task files
reqflow start REQ-001 --task T2               # exit 2: GATE DENIED (depends on T1)
reqflow start REQ-001 --task T1 --assignee agent:member
reqflow complete REQ-001 --task T1 --summary "contract frozen" --evidence runs/REQ-001/T1/api.md
reqflow metrics REQ-001
reqflow audit REQ-001
reqflow report REQ-001                        # read-only markdown report
reqflow zero-one-export REQ-001
```

Every command prints JSON. Exit codes: `0` ok · `1` usage/state error · `2` gate denied.

## Pipeline

```
DRAFT → CLARIFYING → SPEC_READY → SPEC_APPROVED → TASKS_READY → RUNNING → DONE
                                       ▲                      │  ▲
                                       └─ spec revise (gen+1)─┘  │
                                                     BLOCKED / FAILED
```

Material workspace (one requirement = one tree):
`requirements/<ID>/prd.md`, `qa.json`, `specs/<ID>.spec.md`, `gates/<ID>.gate.json`,
`tasks/<ID>/T*.md`, `runs/<ID>/<task>/evidence.md`, `context/<ID>/state.json`,
`context/<ID>/events.jsonl`, `metrics/<ID>.json`.

## Web dashboard

Zero-dependency dashboard: `reqflow serve [--port 4180] [--workspace <dir>]` -> http://127.0.0.1:4180/

![dashboard](docs/assets/dashboard.png)

Requirement list on the left; tasks (status / owner / dependencies / attempts / evidence) / 10-item audit / metrics / recent events on the right; refreshes every 3 s.
The DSH plugin registers the same page at `/requirement-flow/` on the host web server.

## Zero One team plugin (`plugin/zero-one/`)

The Zero One Collective Intelligence / Growth Neurons panel itself is in `plugin/zero-one/` (the `zero-one-company-evolution` company plugin):
11-owner roster, evidence-backed knowledge (`lib/vendor/knowledge.json`), private experience + review gates (`lib/experience.js`, `lib/service.js`),
the Growth Neurons client (`client.js` + `styles.css`) and the host tool `zero_one_company` (`index.js`).
Local absolute paths are replaced by `<local>/` / `<home>/`; `cordis.patch.yml` is a template (fill workspace / evidenceRoots / teamId / dataRoot).

## Zero One team adapter

- `zero-one-export <ID> [--owners owners.json]` → `context/<ID>/zero-one-dispatch.json`: each task mapped to a Zero One owner
  (衡策 架构 / 构实 实现 / 衡验 验收 / 明鉴 质量 / 知序 文档 / 衡图 界面 / 慎行 安全 / 守衡 恢复 / 衡账 成本 / 知衡 需求 / 零壹 兜底),
  task-board-shaped `tasks[]` with `assignee` + `ref: [reqflow:ID:T]`.
- `zero-one-push <ID> --team team.json [--apply]` → appends reqflow tasks to the Zero One task board (t<N> ids, assignee=owner, dependencies=board ids, ref marker; dry-run by default, backs up and writes atomically).
- `zero-one-reconcile <ID> --file <board.json> [--apply]` → reads `{tasks:[...]}` (or `{team:{tasks:[...]}}`), matches by id / ref /
  marker in description; a `completed` task is applied only when its dependencies are `DONE`, and its `output` becomes
  `runs/<ID>/<T>/zero-one-output.md` evidence.

See [docs/INTEGRATION.md](./docs/INTEGRATION.md).

The panel adds two blocks: a 「需求流水线」 ribbon (`REQ-001 · phase · done/total`, from `config.zeroOne.reqflowWorkspace`) and a collapsible 「任务交互证据」 list (last 40 `team.json` tasks with owner, status, acceptance results, commands and output excerpt). The sidebar entry uses order 12, right below 「自动化任务」.


## Use from DeepSeek Harness (optional DSH plugin)

`plugin/` wraps the pipeline as one DSH tool, `requirement_flow` (actions: `bind / clarify / answer / spec-draft /
spec-approve / spec-revise / plan / start / complete / block / fail / status / metrics / audit / zero-one-export /
zero-one-push / zero-one-reconcile`). It is a thin adapter over `src/`; `package.json`'s `dsh.bundle.patch` points at
`plugin/cordis.patch.yml`.

- Install it into a profile (e.g. `dsh plugin --profile web add link:<this repo>`), restart `dsh web`, and a captain
  session can call `requirement_flow` — same order and gates as the CLI.
- Status: covered by `test/plugin.test.ts` (mock ctx) and **verified in real DSH profiles**:
  - headless profile: `requirement_flow {action:"status", workspace:"examples/demo"}` → `REQ-001 · DONE` (session-1f882441…).
  - clean `web3` profile (default web template + this package + `ZERO_ONE_CONFIG_FILE`): sidebar shows 「公司成长图谱」,
    `/api/plugins/zero-one-company/snapshot` → 200 (`requirements` + 40 `taskInteractions`), `/requirement-flow/` → 200,
    and the panel renders the 「需求流水线」 ribbon and 「任务交互证据」 list (after the snapshot load, ~10 s).
  - the live `web` profile's Zero One plugin got the same two patches; snapshot 200 and panel render verified at 3083.

## Verify

```
$ node --test "test/*.test.ts"
ℹ tests 69
ℹ pass 69
ℹ fail 0
```

`examples/demo` audit: `ok: true` (10/10 checks).

## Roadmap

- YAML task blocks (optional parser); write-capable dashboard (currently read-only).
- CI hooks for bug and human-intervention metrics (git line stats are available via `metrics --git`).

## License

MIT © 2026 ingk888766-cloud ([github.com/ingk888766-cloud](https://github.com/ingk888766-cloud))
