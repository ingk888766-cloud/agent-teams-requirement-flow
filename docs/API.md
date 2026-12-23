# 库 API 参考（`import … from "agent-teams-requirement-flow"`）

入口：`src/index.ts` 重导出全部模块（`src/*.ts` 可直接 import；Node ≥ 22.18 原生类型剥离）。
所有写操作（`bindRequirement` … `failTask`）内部持 workspace 锁（可重入）。

## 存储（`src/store.ts`）

| 导出 | 说明 |
| --- | --- |
| `initWorkspace(dir, name?)` | 建目录结构与 `reqflow.json`（schema 1） |
| `loadConfig(dir)` / `isInitialized(dir)` | 读配置 / 是否已初始化 |
| `loadState(dir, id)` / `saveState(dir, state)` | 读状态 / 原子写（刷新 `updatedAt`） |
| `loadGate(dir, state)` | 读 `gates/<ID>.gate.json` |
| `appendEvent(dir, id, action, actor, detail?, taskId?)` | 追加一条事件（seq 递增） |
| `readEvents(dir, id)` | 读事件数组 |
| `allocateRequirementId(dir, prefix?)` | 生成下一个 ID（`REQ-001`） |
| `acquireWorkspaceLock(dir)` | 可重入 workspace 锁 → 返回 release 函数；超时抛 `FlowError("workspace is busy")` |
| `FlowError` | `code: 1` 用法/状态错误，`code: 2` 门禁拒绝 |

## 门禁 DAG（`src/gate.ts`）

| 导出 | 说明 |
| --- | --- |
| `validateDag(nodes)` / `validateGate(gate)` / `validateTaskInputs(tasks)` | `{ ok, errors }`：唯一 id / 依赖存在 / 无自依赖 / 无环 |
| `topologicalOrder(nodes)` | Kahn 拓扑序 |
| `blockingDependencies(state, taskId)` | 未 DONE 的依赖列表 |
| `readyTaskIds(state)` | 依赖全 DONE 且状态 TODO 的任务 |
| `allDone(state)` | 是否全部 DONE |

## 状态机（`src/workflow.ts`）

| 导出 | 前置条件 | 结果 |
| --- | --- | --- |
| `bindRequirement(dir, {title, prdFile, id?, actor?})` | PRD 可读 | 写 `requirements/<ID>/prd.md`（原文）→ `DRAFT` |
| `clarify(dir, id, actor?)` | `DRAFT/CLARIFYING` | 启发式问题（验收/范围/非功能/用户/成功判据）→ `CLARIFYING` |
| `answerQuestion(dir, id, qid, text, actor?)` | 同上 | 记 Q&A |
| `draftSpec(dir, id, {force?, taskInputs?, actor?})` | `DRAFT/CLARIFYING/SPEC_READY` | 渲染 SPEC（含 ```` ```json ```` 任务块）→ `SPEC_READY` |
| `approveSpec(dir, id, by)` | `SPEC_READY`；`by` 必须是人类 | 记 `approvedHash = sha256(SPEC)` → `SPEC_APPROVED` |
| `reviseSpec(dir, id, by)` | `SPEC_APPROVED` | `gen+1`，清审批 → `SPEC_READY` |
| `planRequirement(dir, id, {taskInputs?, actor?})` | `SPEC_APPROVED` 且 `sha256(SPEC)==approvedHash`；`taskInputs` 若给必须与 SPEC 任务块一致 | 写 gate + task 文件 → `TASKS_READY` |
| `startTask(dir, id, taskId, {assignee?, actor?})` | 依赖全 DONE | `RUNNING`（attempt+1）；否则 `gate_denied` 事件 + `FlowError(code 2)` |
| `completeTask(dir, id, taskId, {summary, evidence[], kind?, actor?})` | 任务 `RUNNING`、summary 非空、证据文件存在 | `DONE`；全 DONE → 需求 `DONE` |
| `blockTask` / `failTask(dir, id, taskId, reason, actor?)` | `TODO/RUNNING` / `RUNNING` | `BLOCKED` / `FAILED`（可重 start） |
| `statusView(dir, id)` | — | `{state, ready, blockedBy, events}` |
| `listQuestions(dir, id)` | — | Q&A 数组 |

## 规格与任务文件（`src/spec.ts`）

`clarificationQuestions(prd)`、`defaultTasks(state, qa)`、`renderSpec(input)`、`parseSpecTasks(specText)`、`renderTaskFile(opts)`。

## 度量 / 报告 / 审计

| 导出 | 说明 |
| --- | --- |
| `computeMetrics(state, events)`（`metrics.ts`） | 纯函数：completion、任务分布、证据数、人工/Agent 动作、gateDenials、lead/cycle time |
| `generateMetrics(dir, state, {git?, since?, junit?})`（`metrics.ts`） | 现算 + 写 `metrics/<ID>.json`；`git` 加 `vcs`，`junit` 加 `tests` |
| `gitStats(dir, since?)` / `isGitRepo(dir)`（`vcs.ts`） | `git log --numstat` 汇总 |
| `parseJunit(xml)` / `junitFromFile(file)`（`junit.ts`） | 汇总 `<testsuite>` 属性 |
| `auditRequirement(dir, id)`（`audit.ts`） | 10 项检查 `{ ok, checks: [{name, ok, detail}] }` |
| `renderReport(dir, id)`（`report.ts`） | 只读 Markdown 报告 |
| `renderBoard(dir)`（`board.ts`） | 只读多需求看板 |

## AgentTeams 适配（`src/team-adapter.ts`）

| 导出 | 说明 |
| --- | --- |
| `toAgentTeamsTasks(state)` | 转成 AgentTeams `TeamTask` 形状（`status: pending/in_progress/failed/completed`） |
| `exportTeamFragment(dir, id)` | 写 `context/<ID>/agent-teams-export.json`（并记 `team_exported` 事件） |
| `reconcileTeam(dir, id, rawTeamJson, apply?, actor?)` | 读 `TeamState.tasks[]`；`completed` 且依赖 DONE 才回填（`--apply`），`output` 落成证据文件；返回 `{matched, completed, skipped, unresolved}` |

## 演示

`runDemo(dir)`（`demo.ts`）：在空目录跑完整 demo 并返回摘要。
