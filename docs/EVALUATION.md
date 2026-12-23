# 评测与验证（EVALUATION）

本文件只记录**可复验的读数**和**明确的未知**。所有命令都可以在仓库根目录重跑。

环境：Windows 11，Node v24.18.0（原生 TypeScript 类型剥离），git 2.55，Python 3.15（只用于生成 README 的 pipeline 图）。

## 1. 读数

| 项 | 命令 / 位置 | 读数 |
| --- | --- | --- |
| 测试 | `node --test "test/*.test.ts"` | **tests 69 / pass 69 / fail 0**（约 4–6 s） |
| 演示 | `node bin/reqflow.js demo examples/demo` | `phase: DONE`, `tasks: 3`, `evidence: 3`, `auditOk: true` |
| 演示审计 | `node bin/reqflow.js audit REQ-001 --workspace examples/demo` | `ok: true`（10/10 检查） |
| 覆盖率 | `node --test --experimental-test-coverage "test/*.test.ts"` | lines **96.08%** · branches 75.70% · functions 94.27%（bin + plugin + src，2026-12-23 22:44 运行） |
| 运行界面 | `node bin/reqflow.js serve --workspace examples/demo --port 4185` | http://127.0.0.1:4185/ 200（HTML 9.9 KB），`/api/state` 200（REQ-001 · DONE · audit ok）；截图 `docs/assets/dashboard.png` |
| 性能烟测 | `node scripts/bench.mjs 120` | 120 任务链：plan 246 ms · 120×(start+complete) 3402 ms（28.35 ms/任务）· audit 20 ms · export 3 ms · report 18 ms · auditOk true（本机 20:33） |
| 演示事件 | `examples/demo/context/REQ-001/events.jsonl` | 16 条：bound 1 · clarified 1 · answered 3 · spec_drafted 1 · spec_approved 1 · plan_created 1 · task_started 3 · task_completed 3 · requirement_done 1 · team_exported 1 |
| 演示度量 | `examples/demo/metrics/REQ-001.json` | `completion: 1`, `humanInterventions: 5`, `agentActions: 10`, `gateDenials: 0` |
| Zero One 同步演示 | `node scripts/demo-zero-one-sync.mjs` | `reconciled.completed: ["T1"]`, `skipped: T2(in_progress), T3(pending)`, `phase: DONE`, `auditOk: true` |
| CI（GitHub Actions） | workflow `test`（`.github/workflows/test.yml`），Node 22.18 & 24 | push `a14e98f`、`5aaea99`：**success**；README badge 显示同一结果 |
| 发布 | GitHub Releases | `v0.1.0`、`v0.2.0` |
| DSH 插件（mock） | `test/plugin.test.ts` | 2 个用例：注册 + 审批流 + 门禁拒绝 + 证据必需 + 完成审计 |
| DSH 插件（真实 headless profile） | `dsh plugin --profile headless add link:<repo>` → `dsh --profile headless --json …` | `requirement_flow {action:"status", workspace:"…/examples/demo"}` → tool_result `REQ-001 · DONE · 导出需求状态看板`（session-1f882441…） |
| 代码量 | `src/*.ts`（15 个文件）+ `plugin/index.js` | 约 2,200 行 src + 约 220 行 plugin（无运行时依赖） |

## 2. 测试覆盖（69 个用例）

- **DAG（4）**：合法 DAG；重复 id / 未知依赖 / 自依赖 / 环；拓扑序；任务验收标准必填。
- **状态机（8）**：阶段推进；未审批不能 plan；agent 身份不能审批；门禁拒绝（exit 2 + `gate_denied`）；完成需要 RUNNING + summary + 存在证据；全任务按序完成 → DONE；fail/retry 与 block；审批后改 SPEC 使审批失效 + `spec revise` 升 gen。
- **审计（2）**：健康 workspace 通过；篡改 SPEC 或删证据后失败。
- **Zero One 适配（6）**：11 岗位名册 + suggestOwner（衡策/构实/衡验/衡图/零壹兜底）；exportZeroOne 派工与 ref 标记；dry 预演；apply 级联 + 证据落盘；ref 标记匹配；外部 owners.json；`pushZeroOneBoard`（dry/apply、备份、t 编号、依赖映射、幂等）。
- **CLI 端到端（4）**：`demo` 全链路（含产物文件存在性）；`init → … → audit` 全链路，`GATE DENIED` 退出码 2，无证据 complete 被拒；`--version`；workspace 锁被占 → busy（exit 1）。
- **DSH 插件（2）**：mock ctx 注册 + 审批流；门禁拒绝 + 证据必需 + 完成 + audit + metrics + zero-one-export。
- **锁（3）**：外部持有 `.reqflow.lock` → workflow 调用 fast-fail busy；同进程可重入（嵌套 start/complete 成功）且调用后释放；两个并发 CLI `start` 同一任务 → 恰好一个成功（attempts=1）。
- **VCS 统计（2）**：gitStats（commits / insertions / deletions / filesChanged / `--since` 过滤）；isGitRepo + `generateMetrics --git` 注入 `vcs`，不带 `--git` 时无 `vcs`。
- **报告（3）**：renderReport 只读 Markdown（TASKS_READY→DONE，含证据路径与审计 ok 10/10）；CLI `report` 与 `--out`；`--junit` 加 tests 行。
- **CLI 补充（2）**：qa / spec show / spec revise / status 列表 / next；zero-one-export、zero-one-reconcile（dry + --apply）、block / fail / complete。
- **spec（4）**：澄清启发式（缺什么问什么）；parseSpecTasks 空/非法 JSON；approveSpec 拒无任务块的 SPEC；renderTaskFile。
- **store（6）**：init 重复/未初始化错误；ID 分配与校验；unknown id / 空事件；workspace 相对路径与越界；过期锁（>60 s）被替换；`..notes.txt` 这类文件名不被误判为越界。
- **CLI 错误路径（2）**：未知命令 / 缺参数 / 未知 ID；approve 缺 --by；start 未知任务；complete 缺 --evidence（均 exit 1）。
- **运行台（4）**：`dashboardState` 汇总；`dashboardRoute`（HTML / 302 / JSON / 404）；`createDashboardServer` HTTP；插件 webServer 路由注册。
- **CLI 额外（3）**：`--workspace` 相对路径 + `board`；`metrics --git` 仅 git 仓且给了才出 `vcs`；approve 拒非法任务块。
- **审计失败分支（4）**：DRAFT 8 项（无 spec hash、无 gate）；篡改 SPEC → spec-hash fail；删 gate / 任务文件 → fail；export 未 plan 报错、reconcile 跳过 in_progress。
- **plan 覆盖守卫（1）**：`plan --tasks` 覆盖 ≠ 已审批 SPEC 的任务块 → 抛错，phase 仍 SPEC_APPROVED、gate 仍未生成。
- **审计对抗（5）**：伪造 task_started（依赖未 DONE）→ gate-order fail；spec_approved 挪到 task_started 之后 → approval-before-execution fail；删一行事件 → event-seq fail；phase=DONE 但有 TODO → phase-done fail；外域 requirementId → event-ids fail。
- **JUnit（2）**：parseJunit 汇总 testsuite 属性；`generateMetrics --junit` 注入 `tests`，不带时无 `tests`。
- **看板（2）**：renderBoard 多需求行（含 ready / blocked）；空工作区提示。

## 3. 与「AI 全自动需求实现流水线」8 条不变的对照

| 不变量 | 本仓库落点 | 状态 |
| --- | --- | --- |
| 单一入口 | 所有状态变更只经 CLI/库；每动作写 `events.jsonl` | ✅ |
| ID 贯穿 | `REQ-001` 贯穿 requirements/specs/gates/tasks/runs/context/metrics | ✅ |
| SPEC 是人工审批点 | `spec approve --by <human>`；agent 被拒；sha256 绑定 | ✅ |
| 门禁优先于执行 | `start` 检查依赖全 DONE；无绕过开关；审计重放 | ✅ |
| 上下文自动沉淀 | 任务文件 + state + events + evidence 落盘 | ✅ |
| 全过程度量 | `metrics/<ID>.json` 从 state + events 现算；`--git` 附代码行统计；`--junit` 附测试统计 | ✅（任务粒度 + 可选 git / junit 统计；未接 CI 平台） |
| AI 执行剩余流程 | 执行者读 Task 文件；`zero-one-export` 派给 owner 岗位 | ✅ |
| 人不能回退门禁状态 | 无 reopen/undo；DONE 不可回退；改口走 `spec revise` | ✅ |

## 4. 明确的未知与边界

- **Bug 数 / 人工介入率的自动采集**：未接 CI 平台；测试失败数可经 `metrics --junit <file>` 附入（tests/failures/errors/skipped）；人工介入率仍=事件里 human 动作占比。
- **Jira / GitLab / 日志系统的 MCP 打通**：没有做；由外部 MCP 负责。
- **DSH web profile 里安装插件**：已测（干净的 `web3` profile：侧栏「公司成长图谱」、snapshot 200 带 `requirements` + `taskInteractions`、`/requirement-flow/` 200、面板渲染「需求流水线」+「任务交互证据」；现役 3083 同样验过）。
- **Windows 之外的运行**：CI 在 ubuntu-latest 上跑过测试、demo、audit（Node 22.18 与 24），通过；未在 macOS 上跑。
- **并发写**：CLI 级与库级（workflow 写函数）都持可重入的 workspace 互斥锁（`.reqflow.lock`，60 s 过期，`REQFLOW_LOCK_TIMEOUT_MS` 默认 3000 ms，超时 → busy）。已有「外部持锁 → busy」「同进程重入」「两个并发 CLI start 恰好一个成功」用例；更大规模压测未跑。
