# 与 DeepSeek Harness AgentTeams 集成

适用对象：`dsh-agent-teams`（`github.com/NanmiCoder/dsh-agent-teams`，MIT；本地 fork 版本
`@local/xiaoshe-agent-teams 0.1.29-local.1`）。字段对齐依据其 `lib/types/types.d.ts` 的 `TeamTask`
与 `TeamState`。

## 0. 分工

| 层 | 负责 | 不负责 |
| --- | --- | --- |
| `agent-teams-requirement-flow`（本仓库） | 需求 ID、SPEC 审批、门禁 DAG、Task 文件、证据、度量、审计 | 不调用模型、不调度成员、不管消息 |
| `dsh-agent-teams`（上游插件） | 队长 / 成员、任务板（带依赖）、直达消息、自动续领、Web 面板、质量门禁 | 不定义 SPEC 审批，不管需求 ID 的贯穿 |

## 1. 从 reqflow 到 AgentTeams（export）

```bash
reqflow export-team REQ-001
# → context/REQ-001/agent-teams-export.json
```

输出（真实 demo 片段）：

```json
{
  "requirementId": "REQ-001",
  "title": "导出需求状态看板",
  "spec": "specs/REQ-001.spec.md",
  "gate": "gates/REQ-001.gate.json",
  "tasks": [
    {
      "id": "T1",
      "subject": "确认接口与数据模型",
      "description": "Requirement REQ-001 — see tasks/REQ-001/T1.md and SPEC specs/REQ-001.spec.md. ...",
      "status": "pending",
      "dependencies": []
    },
    {
      "id": "T2",
      "subject": "实现需求",
      "description": "...",
      "status": "pending",
      "dependencies": ["T1"]
    }
  ]
}
```

在 DSH 会话里（队长）：

1. 队长读 `agent-teams-export.json` 与 `tasks/<ID>/T*.md`，对每个 task 调用
   `agent_teams_create_task`：`id`/`subject`/`description` 按导出填，`dependencies` 填同样的依赖列表。
2. 成员按 AgentTeams 的自动续领执行；依赖由任务板的 `dependencies` 约束（与 reqflow 的门禁一致）。
3. 成员产出写进 `runs/<ID>/<T>/...`，并在完成时带上总结（队长的 `agent_teams_update_task` → `completed`，`output`）。

## 2. 从 AgentTeams 回到 reqflow（reconcile）

AgentTeams 的 `TeamState` 存在 `<workspace>/.agent-teams/<teamId>/team.json`
（插件配置项 `stateDir` 默认 `.agent-teams`）。`team.json` 形如：

```json
{
  "id": "team-...",
  "tasks": [
    { "id": "T1", "status": "completed", "output": "接口与数据模型已定稿", "dependencies": [] },
    { "id": "T2", "status": "in_progress", "dependencies": ["T1"] }
  ]
}
```

回填：

```bash
# 只报告（不改状态）
reqflow reconcile-team REQ-001 --file "D:/.../workspace/.agent-teams/<teamId>/team.json"

# 真正落状态
reqflow reconcile-team REQ-001 --file "D:/.../workspace/.agent-teams/<teamId>/team.json" --apply
```

规则（代码里只有这一条路径）：

- 只处理 `team.json` 里 `status === "completed"` 且 reqflow 里还不是 `DONE` 的任务；
- 回填前再查一次依赖：`dependsOn` 未全部 `DONE` → 跳过并给出原因（`reqflow gate: dependencies not DONE (...)`）；
- 落状态走正常路径 `startTask → completeTask`，`output` 写入
  `runs/<ID>/<T>/agent-teams-output.md` 作为证据（kind=notes），因此照常被 `audit` 核对；
- 没有 `--apply` 时只返回 `completed` / `skipped` / `unresolved` 列表。

## 3. 推荐的一轮

```bash
# 人：给 PRD、回答问题、审批 SPEC
reqflow prd --file prd.md --title "..." --id REQ-001
reqflow clarify REQ-001 && reqflow answer REQ-001 --question Q1 --text "..."
reqflow spec draft REQ-001
reqflow spec approve REQ-001 --by "<human>"

# AI：拆门禁、建团队任务
reqflow plan REQ-001
reqflow export-team REQ-001
#   → 队长 agent_teams_create_task × N（依赖照抄）

# 执行：AgentTeams 成员按任务板干活
#   → 产出写进 runs/REQ-001/<T>/ ，任务 completed + output

# AI：回填 + 度量 + 审计
reqflow reconcile-team REQ-001 --file .agent-teams/<teamId>/team.json --apply
reqflow metrics REQ-001
reqflow audit REQ-001
```

## 4. 在 DSH 会话里用 `requirement_flow` 工具（可选）

装好插件（见 README「在 DeepSeek Harness 里用」）后，队长在会话里调的是同一个流水线（同一份 `src/`）：

```text
requirement_flow action=bind          file=<prd.md> title="..." id="REQ-001"
requirement_flow action=clarify       id="REQ-001"
requirement_flow action=answer        id="REQ-001" question="Q1" text="..."
requirement_flow action=spec-draft    id="REQ-001"
# ↓ 人看 SPEC（唯一人工审批点，by 不能是 agent:*）
requirement_flow action=spec-approve  id="REQ-001" by="<human name>"
requirement_flow action=plan          id="REQ-001"
requirement_flow action=export-team   id="REQ-001"
# 队长按导出建 agent_teams_create_task；成员完成后：
requirement_flow action=reconcile-team id="REQ-001" teamFile="<ws>/.agent-teams/<teamId>/team.json" apply=true
requirement_flow action=metrics       id="REQ-001"
requirement_flow action=audit         id="REQ-001"
```

- `start` 在依赖未 DONE 时返回 `{ ok:false, text:"gate denied: T2 is blocked by T1" }`（与 CLI 的 exit 2 同源）。
- 工具每次调用都会按会话 id 记 `agent:<后8位>` 到 `events.jsonl`，所以审计里仍然能重放门禁顺序。

## 5. 常见问题

- **AgentTeams 的任务 id 不是 T1/T2 怎么办？**
  `reconcile` 按 `id` 精确匹配（`T1`…）。建任务时请沿用导出里的 `id`；如果你用了别的 id，回填时会出现在 `unresolved`。
- **`team.json` 在别的目录？**
  AgentTeams 配置 `stateDir`（默认 `.agent-teams`）；用 `--file` 指向任意实际路径即可。
- **需要装 AgentTeams 才能用 reqflow 吗？**
  不需要。reqflow 是独立 CLI；适配器只读一个 JSON 文件。
- **许可证**：AgentTeams 为 MIT（Copyright © 2026 程序员阿江(Relakkes)）；本仓库不复制其代码。
