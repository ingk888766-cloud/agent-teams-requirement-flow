# 设计来源与边界（DESIGN NOTES）

这个项目把两样东西接在一起：

1. **DeepSeek Harness AgentTeams**（`github.com/NanmiCoder/dsh-agent-teams`，MIT）——多智能体协作层：
   队长建队、可续聊成员、带依赖的任务、成员直达消息、自动续领、实时活动面板、质量门禁。
2. **《AI 全自动需求实现流水线：架构与运行机制（Agent 参考）》**——一条 B 站视频口述的整理稿，
   描述某公司把产品/设计/研发/测试的需求实现统一收口到一个插件里的做法。

本文件把「哪些是视频口述的事实、哪些是本项目的设计选择」分开，避免把推断说成事实。

## 1. 口述里明确说过的（视频已述）

- 统一入口插件覆盖产品、设计、研发、测试；所有流程动作必须走插件，人工绕过会造成上下文缺失。
- Git 工程物料仓存 PRD、UI 稿、SPEC、门禁文件、Task 文件、测试用例；它是物料仓而不是代码仓。
- 需求 ID 贯穿：PRD → 插件建 Jira ID → 研发调 Skill 绑定 → 澄清 → SPEC → 门禁 + Task → 执行 → Bug/工单 → 度量。
- SPEC 是研发在整个过程中**唯一需要过目**的文件；方案确认后才进入下一阶段。
- 门禁文件是有向无环图（DAG）：前置 Task 未完成，后面的 Task 不能做；**人也不能扭转该状态**。
- Task 文件是「AI 帮 AI」按 SPEC 拆出来的、供 AI 执行的任务。
- 所有流程动作自动产生上下文；平台监控代码量、Bug、人工介入、插件活跃时间、完成度等。
- 视频作者是口述，没有公开公司名、系统名、模型、框架、调度器、部署方式。

来源：`BV1Rex26dEWF`《公司正式宣布开始AI自动化实现需求，可能真的要说拜拜啦》（皮皮虾说，2026-11-04）。

## 2. 本项目的设计选择（推断 / 建议，不是视频事实）

| 选择 | 为什么 |
| --- | --- |
| CLI + 零依赖 TypeScript 库（Node ≥ 22.18，原生类型剥离） | 可审计、可测试、无供应链负担；任何 Agent 都能调用 |
| 物料仓用 Markdown + JSON（门禁/任务用 JSON 而非 YAML） | 零依赖即可解析，diff 友好；YAML 属于另一个依赖 |
| 状态机 7+2 个阶段：`DRAFT → CLARIFYING → SPEC_READY → SPEC_APPROVED → TASKS_READY → RUNNING → (BLOCKED｜FAILED) → DONE` | 把口述的泳道固化成可检查的状态；只有 `SPEC_APPROVED` 才能 `plan`，只有依赖全 `DONE` 才能 `start` |
| SPEC 审批记 sha256，改一个字节审批即失效 | 「审批的是这一版 SPEC」，合同不能静默漂移；改口走 `spec revise`（gen+1）|
| 一次 `complete` 必须带 ≥1 个真实存在的证据文件 | 口述里的「上下文」「度量」都需要原始凭据；证据路径绑定任务与时间 |
| 审计（`audit`）从事件流重放门禁顺序 | 「人不能扭转门禁状态」需要可验证：重放 `task_started` 与依赖的 `task_completed` 序号 |
| 度量只从 state + events 计算 | 不自报数字；输出 `metrics/<ID>.json` |
| `export-team` / `reconcile-team` 适配 AgentTeams | 团队协作交给 dsh-agent-teams：导出的任务字段对齐它的 `TeamTask`（id / subject / description / status / dependencies / assignee / output），回填仍走门禁 |
| 不实现模型调用、不实现 Web UI | 执行由已有 Agent / AgentTeams 负责；本仓库只做「需求交付主线」 |
| 澄清问题用启发式模板（验收/范围/非功能/用户/成功判据） | 在没有模型的情况下也能先问对人；问题可被 `answer` 逐条回答并写入 SPEC |

## 3. 明确没做的（与口述的差距）

- **代码量 / Bug / 人工介入 / 活跃时间的自动采集**：需要接 VCS、CI、测试框架，本项目只记录任务粒度的事件
  （`humanInterventions`、`agentActions`、`gateDenials`、证据数、完成度、lead/cycle time）。
- **Jira / GitLab / 日志系统的 MCP 打通**：口述里这些是公司内部集成；本项目用本地物料仓 + AgentTeams 适配器替代。
- **审核代码的自动 review**：AgentTeams 自带质量门禁；本项目不重复造。
- **对原始口述的逐字逐句还原**：整理稿本身是二手的（视频口述转写），`docs` 里已把【已述】【推断】【建议】分开。

## 4. 参考

- 上游插件（MIT）：<https://github.com/NanmiCoder/dsh-agent-teams>（本地 fork 版本 `@local/xiaoshe-agent-teams 0.1.29-local.1` 仅用于验证任务字段对齐）
- 视频：<https://m.bilibili.com/video/BV1Rex26dEWF>
