# 走查（WALKTHROUGH）—— 真实命令与输出

以下输出是 2026-12-23 在这台 Windows 机器（Node v24.18.0、git 2.55）上实际跑出来的，未手工改动。
所有命令都在仓库根目录执行。

## 0. 版本

```console
$ node bin/reqflow.js --version
0.5.0
```

## 1. 一条需求从 PRD 到 DONE

```console
$ node bin/reqflow.js demo examples/demo
{
  "dir": "…/agent-teams-requirement-flow/examples/demo",
  "requirementId": "REQ-001",
  "phase": "DONE",
  "tasks": 3,
  "evidence": 3,
  "auditOk": true,
  "metrics": { "completion": 1, "tasks": { "total": 3, "DONE": 3, … }, "evidenceCount": 3, … }
}
```

`examples/demo` 里留下了这次运行的完整物料仓：`requirements/REQ-001/`（PRD + Q&A）、
`specs/REQ-001.spec.md`、`gates/REQ-001.gate.json`、`tasks/REQ-001/T1..T3.md`、
`runs/REQ-001/T*/evidence.md`、`context/REQ-001/{state.json,events.jsonl,agent-teams-export.json}`、
`metrics/REQ-001.json`。

## 2. 审计：10 项检查逐条通过

```console
$ node bin/reqflow.js audit REQ-001 --workspace examples/demo
{
  "requirementId": "REQ-001",
  "ok": true,
  "checks": [
    { "name": "spec-hash", "ok": true, "detail": "approved hash fadefb0d2e37… matches specs/REQ-001.spec.md" },
    { "name": "gate-dag", "ok": true, "detail": "3 nodes, acyclic" },
    { "name": "gate-state", "ok": true, "detail": "gate nodes == state tasks" },
    { "name": "task-files", "ok": true, "detail": "all task files exist" },
    { "name": "evidence", "ok": true, "detail": "every DONE task has evidence files on disk" },
    { "name": "approval-before-execution", "ok": true, "detail": "no task start before spec approval" },
    { "name": "gate-order", "ok": true, "detail": "starts only after dependencies completed" },
    { "name": "phase-done", "ok": true, "detail": "phase=DONE, allDone=true" },
    { "name": "event-ids", "ok": true, "detail": "16 events, 0 with a foreign requirement id" },
    { "name": "event-seq", "ok": true, "detail": "seq 1..16 contiguous" }
  ]
}
```

## 3. 门禁拒绝（exit 2）

在一个走到 `TASKS_READY` 的工作区里，跳过 T1 直接 start T2：

```console
$ node bin/reqflow.js start REQ-001 --task T2 --workspace <ws>
reqflow: GATE DENIED: gate denied: T2 is blocked by T1
$ echo $LASTEXITCODE
2
```

同时 `context/REQ-001/events.jsonl` 会多一条 `gate_denied` 事件（blockers: ["T1"]），`audit` 的门禁顺序重放以它为准。
没有 `--force` 之类的开关。

## 4. 度量

```console
$ node bin/reqflow.js metrics REQ-001 --workspace examples/demo
{
  "requirementId": "REQ-001",
  "title": "导出需求状态看板",
  "phase": "DONE",
  "completion": 1,
  "tasks": { "total": 3, "TODO": 0, "RUNNING": 0, "BLOCKED": 0, "DONE": 3, "FAILED": 0 },
  "evidenceCount": 3,
  "humanInterventions": 5,
  "agentActions": 11,
  "gateDenials": 0,
  "leadTimeMs": 206,
  "cycleTimeMs": 14,
  "generatedAt": "2026-12-23T11:05:47.996Z"
}
```

`--git`（可选）会多一个 `vcs` 块，来自 `git log --numstat`：

```jsonc
"vcs": { "repo": "…", "since": "…", "commits": 9, "insertions": 4478, "deletions": 86, "filesChanged": 94, "generatedAt": "…" }
```

（上面数字是在本仓库 `examples/demo` 上某次运行的真实读数，随提交数变化。）

## 5. 导出给 AgentTeams

```console
$ node bin/reqflow.js export-team REQ-001 --workspace <ws>
{
  "requirementId": "REQ-001",
  "title": "登录接口",
  "spec": "specs/REQ-001.spec.md",
  "gate": "gates/REQ-001.gate.json",
  "tasks": [
    { "id": "T1", "subject": "确认接口与数据模型", "status": "pending", "dependencies": [] },
    { "id": "T2", "subject": "实现需求", "status": "pending", "dependencies": ["T1"] },
    { "id": "T3", "subject": "补齐测试与回归", "status": "pending", "dependencies": ["T1", "T2"] }
  ]
}
```

`reconcile-team <ID> --file team.json --apply` 会读 AgentTeams 的 `TeamState.tasks[]`：只有 `completed` 且依赖全 DONE 的
任务才回填（output 写成 `runs/<ID>/<T>/agent-teams-output.md` 证据）。完整演示：

```console
$ node scripts/demo-team-sync.mjs
{
  "exportedTasks": ["T1:pending", "T2:pending", "T3:pending"],
  "reconciled": { "completed": ["T1"], "skipped": [ { "id": "T2", "reason": "agent-teams status is in_progress" }, … ], "unresolved": [] },
  "phase": "DONE",
  "auditOk": true
}
```

## 6. DSH 插件（可选）

在 DSH headless profile 里安装并调用（`dsh --profile headless --json "…"` 的真实事件）：

```json
{"type":"tool_call","tool":"requirement_flow","input":{"action":"status","workspace":"…\\examples\\demo"}}
{"type":"tool_result","status":"completed","result":"REQ-001 · DONE · 导出需求状态看板"}
```

## 7. 工作区互斥锁

```console
$ # 另一个进程持有 <ws>/.reqflow.lock 时
$ REQFLOW_LOCK_TIMEOUT_MS=150 node bin/reqflow.js clarify REQ-001 --workspace <ws>
reqflow: workspace is busy: another reqflow process holds <ws>\.reqflow.lock
$ echo $LASTEXITCODE
1
```

同进程内 workflow 的嵌套调用可重入（`reconcileTeam → startTask → completeTask`），不会自锁。

## 8. 运行界面

```console
$ node bin/reqflow.js serve --workspace examples/demo --port 4185
reqflow dashboard: http://127.0.0.1:4185/  (workspace: …/examples/demo)
$ curl -s http://127.0.0.1:4185/api/state | head -c 120
{"workspace":"…","generatedAt":"…","requirements":[{"id":"REQ-001","title":"导出需求状态看板","phase":"DONE",…
```

浏览器打开即见：左侧需求列表、右侧任务表 / 10 项审计 / 度量 / 最近事件（每 3 秒刷新）。截图：`docs/assets/dashboard.png`。
DSH 插件装上并重启 `dsh web` 后，同一个页面挂在宿主的 `/requirement-flow/`。
