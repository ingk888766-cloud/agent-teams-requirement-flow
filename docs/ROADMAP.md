# Roadmap

已完成（见 CHANGELOG）：

- 0.1.0 — 核心：SPEC 审批（sha256）、门禁 DAG、Task 文件、证据、度量、审计、AgentTeams 适配
- 0.2.0 — 可选 DSH 插件（`requirement_flow` 工具）+ CI + badges
- 0.3.0 — CLI 级 workspace 锁、`audit` 的 `event-seq` 检查、`--version`、EVALUATION、AgentTeams 同步 demo
- 0.4.0 — 库级可重入锁（workflow 写函数）
- 0.5.0 — 可选 VCS 度量（`metrics --git`，git log --numstat）

## 下一批（按价值排序）

### 0.6 · `reqflow report <ID>`（只读报告生成）
把 state / gate / task 状态 / evidence / metrics / 最近事件合成一份 `runs/<ID>/report.md`（或 stdout）。
不写状态（除可选 `--out`），便于贴进站会/工单。测试：输出包含每个 task 状态与证据路径。

### 0.7 · CI 指标接入（补口述里的 Bug / 人工介入）
- 解析 JUnit XML（`--junit <path>`）→ `testsTotal/testsFailed/testsSkipped` 写入 metrics；
- 可选：`github` 适配（读取 Actions run / PR 数）与 `gitlab` 适配（MR 数）——均为"给了才调"的外部命令行，不进主链。
- 反作弊口径：只从原始记录算，不接受自报数字。

### 0.8 · 多需求看板（只读）
`reqflow board [--json]`：列出所有需求的 phase / ready / blocked / 最新事件；
可在 DSH 侧栏或静态 HTML 里渲染（只读，不改账本）。

### 0.9 · SPEC 任务块 YAML（可选）
在零依赖前提下：若给 `--yaml` 且装了可选解析器，接受 YAML 任务块；默认仍是 ```` ```json ````。

### 1.0 · 稳定性与边界
- 并发压力：多进程同时 start/complete 同一需求（已有锁，缺压力测试用例）
- schema 迁移：workspace `schema: 1` → 2 的迁移脚本（现在遇到不认识的 schema 会显式报错）
- DSH web profile 安装路径的文档与实测（目前只在 headless profile 实测）
- 发布到 npm（`agent-teams-requirement-flow`）——目前用 `link:` / `npm i -g .`
