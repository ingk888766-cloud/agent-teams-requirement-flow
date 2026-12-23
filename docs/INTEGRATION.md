# 与 Zero One 公司团队（owner 岗位）集成

Zero One Collective Intelligence（`zero-one-company-evolution` 插件）把工作分给一组固定的
owner 岗位（11 个）：零壹（协调）、衡策（工程与架构）、构实（工程与运行/后端与接口）、
知序（工程与成长/知识与文档）、守衡（可靠性与恢复）、明鉴（独立质量）、知衡（客户与产品/需求与 UX）、
慎行（独立安全）、衡账（成本与商务）、衡图（界面与可视化）、衡验（工程与交付/发布与验收）。

每个岗位在 `owners.json` 里有 `id` / `displayName` / `role` / `scenes` / `routing.owns`。插件本体（owners 名册、知识/经验、Growth Neurons 客户端、`zero_one_company` 工具）在仓库的 `plugin/zero-one/` 目录。
本仓库做两件事：**把需求任务派到 owner 岗位**，和**从 Zero One 任务板回填状态**。不改 Zero One 的任何数据。

## 0. 分工

| 层 | 负责 | 不负责 |
| --- | --- | --- |
| `agent-teams-requirement-flow`（本仓库） | 需求 ID、SPEC 审批、门禁 DAG、Task 文件、证据、度量、审计、owner 派工 | 不调用模型、不调度成员、不改 Zero One 账本 |
| Zero One company-evolution | owner 岗位名册、任务板（`team.json`）、知识/成长（Growth Neurons）、回执 | 不定义 SPEC 审批，不管需求 ID 的贯穿 |

## 1. 从 reqflow 到 Zero One（zero-one-export）

```bash
reqflow zero-one-export REQ-001 [--owners <owners.json>]
# → context/REQ-001/zero-one-dispatch.json
```

- 内置 11 岗位名册（`ZERO_ONE_OWNERS`）；`--owners` 可指自己的 `owners.json`（读 `owners[]` 的 id / displayName / role / scenes / routing.owns）。
- 每个任务按标题关键词归岗位（`suggestOwner`）：界面→衡图、安全→慎行、成本→衡账、文档/知识→知序、测试/回归/验收/发布→衡验、
  质量/复核→明鉴、可靠/恢复→守衡、需求/范围/澄清→知衡、SPEC/契约/架构/接口/DAG→衡策、实现/后端/数据模型/修复→构实、
  兜底→零壹。命中哪条规则写在 `assignments[].why`。
- 导出的 `tasks[]` 是任务板形状（id / subject / description / status / dependencies / assignee / ref），并带
  `ref: "[reqflow:REQ-001:T1]"` 标记，派进 Zero One 任务板后按 ref 或 id 都能回填。

输出（真实片段）：

```json
{
  "requirementId": "REQ-001",
  "title": "导出需求状态看板",
  "assignments": [
    { "taskId": "T1", "ownerId": "hengce", "displayName": "衡策", "scene": "dispatch:architecture", "why": "架构与契约归衡策" },
    { "taskId": "T2", "ownerId": "goushi", "displayName": "构实", "scene": "dispatch:backend", "why": "实现与接线归构实" },
    { "taskId": "T3", "ownerId": "hengyan", "displayName": "衡验", "scene": "dispatch:release", "why": "验收 / 发布归衡验" }
  ],
  "tasks": [
    { "id": "T1", "status": "pending", "dependencies": [], "assignee": "hengce", "ref": "[reqflow:REQ-001:T1]" }
  ]
}
```

## 1b. 写进 Zero One 任务板（zero-one-push）

```bash
# 先看（不改文件）
reqflow zero-one-push REQ-001 --team D:/.../.agent-teams/zero-one-company-ws2/team.json
# 真正写
reqflow zero-one-push REQ-001 --team D:/.../.agent-teams/zero-one-company-ws2/team.json --apply
```

- 在 `team.json` 的 `tasks[]` 里按 DAG 顺序为每个 reqflow 任务追加一条：新 id `t<taskSeq+1>`、`status: pending`、`assignee: <ownerId>`、`dependencies: [板上 id]`、`description` 带 `[reqflow:ID:T]`；同步更新 `taskSeq`。
- 默认 dry-run；`--apply` 时先备份 `team.json.bak-reqflow-<ts>`，再用临时文件原子替换。
- 幂等：板上已有对应 ref 的任务会跳过（返回 `existing`）。
- 依赖在板上找不到时拒绝写（提示 `push in DAG order`）。

## 2. 从 Zero One 任务板回到 reqflow（zero-one-reconcile）

任务板文件可以是 `{ "tasks": [...] }`，也可以包一层 `{ "team": { "tasks": [...] } }`（team.json 的形状）。
每个任务匹配方式：`id === "T1"`、`id === "REQ-001:T1"`、`ref === "[reqflow:REQ-001:T1]"`
或 `description` 里含 `[reqflow:REQ-001:T1]`。

```bash
# 只报告（不改状态）
reqflow zero-one-reconcile REQ-001 --file "D:/.../team.json"

# 真正落状态
reqflow zero-one-reconcile REQ-001 --file "D:/.../team.json" --apply
```

规则（代码只有这一条路径）：

- 只处理任务板里 `status === "completed"` 且 reqflow 里还不是 `DONE` 的任务；
- 回填前再查依赖：`dependsOn` 未全部 `DONE` → 跳过并给原因（`reqflow gate: dependencies not DONE (...)`）；
- 落状态走正常路径 `startTask → completeTask`，任务板的 `output` 写成
  `runs/<ID>/<T>/zero-one-output.md` 证据（kind=notes），照常被 `audit` 核对；
- 没有 `--apply` 时只返回 `completed` / `skipped` / `unresolved` 列表。

## 3. 推荐的一轮

```bash
# 人：给 PRD、回答问题、审批 SPEC
reqflow prd --file prd.md --title "..." --id REQ-001
reqflow clarify REQ-001 && reqflow answer REQ-001 --question Q1 --text "..."
reqflow spec draft REQ-001
reqflow spec approve REQ-001 --by "<human>"

# AI：拆门禁、派给 owner 岗位
reqflow plan REQ-001
reqflow zero-one-export REQ-001
#   → 任务板按 dispatch 建任务（assignee = ownerId，依赖照抄，description 保留 ref）

# 执行：owner（或其成员会话）按任务板干活
#   → 产出写进 runs/REQ-001/<T>/ ，任务 board status=completed + output

# AI：回填 + 度量 + 审计
reqflow zero-one-reconcile REQ-001 --file team.json --apply
reqflow metrics REQ-001
reqflow audit REQ-001
```

## 4. 在 DSH 会话里用 `requirement_flow` 工具（可选）

```text
requirement_flow action=bind              file=<prd.md> title="..." id="REQ-001"
requirement_flow action=clarify           id="REQ-001"
requirement_flow action=answer            id="REQ-001" question="Q1" text="..."
requirement_flow action=spec-draft        id="REQ-001"
# ↓ 人看 SPEC（唯一人工审批点，by 不能是 agent:*）
requirement_flow action=spec-approve      id="REQ-001" by="<human name>"
requirement_flow action=plan              id="REQ-001"
requirement_flow action=zero-one-export   id="REQ-001"
requirement_flow action=zero-one-reconcile id="REQ-001" file="<path>/team.json" apply=true
requirement_flow action=metrics           id="REQ-001"
requirement_flow action=audit             id="REQ-001"
```

- `start` 在依赖未 DONE 时返回 `{ ok:false, text:"gate denied: T2 is blocked by T1" }`（与 CLI exit 2 同源）。
- 每次调用按会话 id 记 `agent:<后8位>` 到 `events.jsonl`，审计里能重放门禁顺序。

## 5. 常见问题

- **任务板 id 不是 T1/T2 怎么办？** `zero-one-reconcile` 也认 `ref` / description 里的 `[reqflow:ID:T]` 标记；没有标记又 id 不同时，会出现在 `unresolved`。
- **需要装 Zero One 插件才能用 reqflow 吗？** 不需要。名册内置；`zero-one-reconcile` 只读一个 JSON 文件。
- **会改 Zero One 的数据吗？** 不会。本仓库只写自己的物料仓（`context/`、`runs/`）。
- **许可证**：本仓库 MIT；不包含任何 Zero One 或其它插件的代码。
