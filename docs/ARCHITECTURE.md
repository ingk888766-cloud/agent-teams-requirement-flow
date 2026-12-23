# 架构（ARCHITECTURE）

![pipeline](assets/pipeline.png)

## 1. 一条主链

```
PRD ──bind──▶ requirements/<ID>/prd.md（原文，不改一字）
  │
  ├──clarify──▶ qa.json（启发式问题：验收 / 范围 / 非功能 / 用户 / 成功判据）
  ├──answer───▶ qa.json（人类回答；每次回答记事件）
  ├──spec draft─▶ specs/<ID>.spec.md（PRD 摘要 + Q&A + 验收 + ```json 任务块）
  ├──spec approve --by <human> ─▶ 审批：记 sha256（唯一人工审批点；agent 身份被拒）
  ├──plan──────▶ gates/<ID>.gate.json + tasks/<ID>/T*.md（仅当 SPEC hash == 审批 hash）
  ├──start─────▶ 只有依赖全部 DONE 的 Task 能 start（否则 exit 2 + gate_denied 事件）
  ├──complete──▶ 必须 RUNNING + summary + ≥1 个存在的证据文件 → DONE
  ├──metrics───▶ metrics/<ID>.json（只从 state + events 计算）
  ├──audit─────▶ 不变量逐条核对（10 项，任一失败 exit 1）
  └──zero-one-export / zero-one-push / zero-one-reconcile ─▶ 与 Zero One 团队的任务板互通
```

## 2. 状态机

```
DRAFT ─▶ CLARIFYING ─▶ SPEC_READY ─▶ SPEC_APPROVED ─▶ TASKS_READY ─▶ RUNNING ─▶ DONE
                                                ▲                      │  ▲
                                                └─ spec revise (gen+1)─┘  │
                                                              BLOCKED / FAILED
```

- `SPEC_READY → SPEC_APPROVED` 只能由人类（`--by` 不以 `agent:` 开头）。
- `SPEC_APPROVED → TASKS_READY` 前必须核对 `sha256(SPEC) == approvedHash`。
- `BLOCKED / FAILED` 可以重新 `start`（attempts + 1），不会绕过依赖检查。
- 没有 reopen / undo：已 DONE 的 Task 不能回退（人不能扭转门禁状态）。

## 3. 物料仓布局

```
reqflow.json
requirements/<ID>/prd.md      requirements/<ID>/qa.json     requirements/<ID>/qa.md
specs/<ID>.spec.md
gates/<ID>.gate.json          tasks/<ID>/tasks.json         tasks/<ID>/<T>.md
runs/<ID>/<T>/evidence.md
context/<ID>/state.json       context/<ID>/events.jsonl      context/<ID>/zero-one-dispatch.json
metrics/<ID>.json
```

一个写入者原则：`state.json` 只由 `src/store.ts` 原子写；每个动作追加一行 `events.jsonl`（seq 严格递增）。workflow 的每个写函数持 `.reqflow.lock`（同进程可重入；跨进程等待上限 `REQFLOW_LOCK_TIMEOUT_MS`，默认 3000 ms，超时 → `workspace is busy`）。

## 4. 门禁 DAG（`gate.ts`）

- 校验：id 唯一、依赖存在、无自依赖、无环（DFS 三色）。
- `topologicalOrder`：Kahn 算法，生成 `taskOrder`。
- `readyTaskIds`：依赖全 DONE 且状态 TODO 的任务。
- `blockingDependencies`：`start` 时列出未完成的依赖并写入 `gate_denied` 事件。

## 5. 证据与审计

- 证据 = workspace 内的相对路径 + kind + at + by + note；文件必须真实存在（`existsSync`）才允许 `complete`。
- `audit` 的 10 项检查：spec-hash、gate-dag、gate-state、task-files、evidence、approval-before-execution、
  gate-order（事件重放）、phase-done、event-ids、event-seq（1..n 连续）。
- 审计失败会指出具体文件/任务，便于定位。

## 6. Zero One 适配（`zero-one.ts`）

| reqflow | Zero One owner 名册 / 任务板 |
| --- | --- |
| `task.id` | `id` |
| `task.title` | `subject` |
| 任务文件说明 + SPEC 指针 | `description` |
| `TODO / RUNNING / BLOCKED / FAILED / DONE` | `pending / in_progress / pending / failed / completed` |
| `dependsOn` | `dependencies` |
| `assignee` | `assignee` |
| `summary`（DONE） | `output` |

- `zero-one-export <ID>` 写 `context/<ID>/zero-one-dispatch.json`（`{requirementId, spec, gate, owners, assignments, tasks}`）；
  队长按顺序 `agent_teams_create_task` 建任务。
- `zero-one-push <ID> --team team.json [--apply]` 把 reqflow 任务按 DAG 顺序写进 Zero One 任务板（备份 + 原子写 + 按 ref 幂等）；
- `zero-one-reconcile <ID> --file board.json [--apply]` 读取任务板 `tasks[]`（按 id / ref / `[reqflow:ID:T]` 标记匹配）：
  id 对齐；`completed` 的任务在**门禁允许时**（依赖已 DONE）通过正常路径 start → complete，
  并把 `output` 写成 `runs/<ID>/<T>/zero-one-output.md` 作为证据；`--apply` 才落状态。
- 本仓库不包含任何 Zero One 插件代码；名册来自 `owners.json` 的公开字段（id / displayName / role / scenes / routing.owns），内置一份快照，`--owners` 可读外部文件。

## 7. 度量

`metrics/<ID>.json` 字段：`completion`（DONE/总数）、`tasks` 各状态计数、`evidenceCount`、
`humanInterventions`（actor 以 `human:` 开头的事件数）、`agentActions`、`gateDenials`、
`leadTimeMs`（创建 → requirement_done）、`cycleTimeMs`（各任务 start→finish 的平均）。
全部由 `computeMetrics(state, events)` 现算，不落任何自报数字。
可选 `metrics --git [--since ISO]`：从 `git log --numstat` 加 `vcs` 字段（commits / insertions / deletions / filesChanged / since），只在显式给 `--git` 且 workspace 是 git 仓库时调用 git（`src/vcs.ts`）。`metrics --junit <file>` 解析 JUnit XML 的 testsuite 属性（suites/tests/failures/errors/skipped）写入 `tests` 字段（`src/junit.ts`，零依赖）。

只读报告：`renderReport(dir, id)`（`src/report.ts`）把状态 / 任务 / 证据 / 度量 / 审计合成一份 Markdown；CLI `report <ID> [--out file.md] [--git] [--junit file]`；不写任何状态。

只读看板：`renderBoard(dir)`（`src/board.ts`）列出所有需求一行一个（阶段 / 完成 / 就绪 / 阻塞）；CLI `board`。

## 8. 测试

`node --test test/*.test.ts`：68 个测试覆盖 DAG 校验、状态机各阶段、审批规则、门禁拒绝（exit 2）、运行台（server.ts / web/index.html）、
证据必需、fail/retry、SPEC 篡改检测、审计、Zero One 派工/回填（含乱序拒绝）、CLI 端到端、DSH 插件（mock ctx）、workspace 锁（CLI 级 + workflow 级可重入）、--version、VCS 统计、JUnit 测试统计、只读报告与看板、CLI 补充用例、spec 启发式/解析用例、store 错误与过期锁用例、CLI 错误路径与额外用例、audit 失败分支、plan 覆盖守卫、路径前缀守卫、审计对抗用例。

## 9. DSH 插件封装（可选）

```
plugin/index.js          export const name = "requirement-flow"; export const inject = ["tools"];
                         export function apply(ctx) { ctx.tools.register(mkTool({ name: "requirement_flow", ... })) }
plugin/cordis.patch.yml  - insert: { id: requirement-flow, name: 'agent-teams-requirement-flow/plugin', config: { workspace: '' } }
package.json             "dsh": { "bundle": { "patch": "./plugin/cordis.patch.yml" } }
```

- 一个 action 驱动的工具 `requirement_flow`，参数 `workspace` 缺省取插件配置 / 当前 cwd；`actor` 缺省取执行会话
  id 的后 8 位（`agent:<8位>`），所以每次调用都进 `events.jsonl`。
- 工具只做「参数 → workflow 函数 → 文本」的翻译，不含业务逻辑；门禁、审批、证据规则与 CLI 完全同源（同一份 `src/`）。
- 错误处理：workflow 抛出的 `FlowError`（例如 `gate denied: T2 is blocked by T1`）被包装成 `{ ok:false, text }`，
  会话里的 agent 看得到被拒原因。
- 安装是否成功取决于宿主：需要宿主 Node ≥ 22.18（直接 import `src/*.ts`）。本机已用 mock ctx + 真实 DSH headless profile
  两路验证：`dsh plugin --profile headless add link:<repo>` → `--dump-config` 出现 `requirement-flow` →
  `dsh --profile headless --json` 调用 `requirement_flow {action:"status"}` 返回 `REQ-001 · DONE · 导出需求状态看板`。
