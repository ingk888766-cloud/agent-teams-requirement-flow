# 设计约定与边界（DESIGN NOTES）

这个项目把两样东西接在一起：

1. **DeepSeek Harness AgentTeams**（`github.com/NanmiCoder/dsh-agent-teams`，MIT）——多智能体协作层：
   队长建队、可续聊成员、带依赖的任务、成员直达消息、自动续领、实时活动面板、质量门禁。
2. **需求交付主线（本项目的设计）**——把人机在需求实现里的分工固化下来：统一入口、物料仓、ID 贯穿、
   SPEC 单点人工审批、DAG 门禁、Task 文件、上下文沉淀、度量。

本文件写清两件事：设计的约定与取舍，以及没做/边界。

## 1. 设计约定（8 条不变量）

- **统一入口**：产品、设计、研发、测试都在同一条流水线上走（CLI / 库 / DSH 插件 `requirement_flow`）；绕过入口就会缺上下文。
- **物料仓**：PRD、SPEC、门禁文件、Task 文件、证据都落在同一个需求目录里（物料仓，不是代码仓）。
- **需求 ID 贯穿**：PRD → SPEC → 门禁 → Task → 证据 → 度量。
- **SPEC 是过程中唯一需要人过目的文件**：审批之后才进入下一阶段。
- **门禁文件是 DAG**：前置 Task 未完成，后面的 Task 不能做；**人也不能扭转该状态**。
- **Task 文件是供 AI 执行的拆解结果**，由 SPEC 里的任务块生成。
- **所有流程动作自动留痕**（状态 + 事件流），因此可度量、可重放审计。
- **人只做两件事**：回答澄清、审批 SPEC；其余由 AI 按门禁执行。

## 2. 设计取舍

| 选择 | 为什么 |
| --- | --- |
| CLI + 零依赖 TypeScript 库（Node ≥ 22.18，原生类型剥离） | 可审计、可测试、无供应链负担；任何 Agent 都能调用 |
| 物料仓用 Markdown + JSON（门禁/任务用 JSON 而非 YAML） | 零依赖即可解析，diff 友好；YAML 属于另一个依赖 |
| 状态机 7+2 个阶段：`DRAFT → CLARIFYING → SPEC_READY → SPEC_APPROVED → TASKS_READY → RUNNING → (BLOCKED｜FAILED) → DONE` | 把流程固化成可检查的状态；只有 `SPEC_APPROVED` 才能 `plan`，只有依赖全 `DONE` 才能 `start` |
| SPEC 审批记 sha256，改一个字节审批即失效 | 「审批的是这一版 SPEC」，合同不能静默漂移；改口走 `spec revise`（gen+1）|
| 一次 `complete` 必须带 ≥1 个真实存在的证据文件 | 「上下文」「度量」都需要原始凭据；证据路径绑定任务与时间 |
| 审计（`audit`）从事件流重放门禁顺序 | 「人不能扭转门禁状态」需要可验证：重放 `task_started` 与依赖的 `task_completed` 序号 |
| 度量只从 state + events 计算 | 不自报数字；输出 `metrics/<ID>.json` |
| `export-team` / `reconcile-team` 适配 AgentTeams | 团队协作交给 dsh-agent-teams：导出的任务字段对齐它的 `TeamTask`（id / subject / description / status / dependencies / assignee / output），回填仍走门禁 |
| 不实现模型调用、不实现 Web UI | 执行由已有 Agent / AgentTeams 负责；本仓库只做「需求交付主线」 |
| 澄清问题用启发式模板（验收/范围/非功能/用户/成功判据） | 在没有模型的情况下也能先问对人；问题可被 `answer` 逐条回答并写入 SPEC |

## 3. 没做的 / 边界

- **代码量 / Bug / 人工介入 / 活跃时间的自动采集**：需要接 VCS、CI、测试框架，本项目只记录任务粒度的事件
  （`humanInterventions`、`agentActions`、`gateDenials`、证据数、完成度、lead/cycle time）；`--git` / `--junit` 可附入代码行与测试统计。
- **Jira / GitLab / 日志系统的 MCP 打通**：本项目用本地物料仓 + AgentTeams 适配器替代。
- **自动 code review**：AgentTeams 自带质量门禁；本项目不重复造。
- **审批的密码学身份**：审批只要求 `--by <human>` 且拒绝 `agent:*` 身份，没有签名/SSO 级身份校验。

## 4. 参考

- 上游插件（MIT）：<https://github.com/NanmiCoder/dsh-agent-teams>（本地 fork 版本 `@local/xiaoshe-agent-teams 0.1.29-local.1` 仅用于验证任务字段对齐）
