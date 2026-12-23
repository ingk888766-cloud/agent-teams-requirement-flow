# agent-teams-requirement-flow

**把一条自然语言需求，变成一份可审批的 SPEC、一张不可绕过的门禁 DAG、一组可交给多智能体团队执行的 Task，以及全过程的证据与度量。**

[English](./README.en.md) · [架构](./docs/ARCHITECTURE.md) · [设计来源与边界](./docs/DESIGN-NOTES.md) · [Zero One 集成](./docs/INTEGRATION.md) · [评测与验证](./docs/EVALUATION.md) · [走查](./docs/WALKTHROUGH.md) · [路线图](./docs/ROADMAP.md) · [相关工作](./docs/RELATED.md) · [API](./docs/API.md)

![pipeline](docs/assets/pipeline.png)

[![test](https://github.com/ingk888766-cloud/agent-teams-requirement-flow/actions/workflows/test.yml/badge.svg)](https://github.com/ingk888766-cloud/agent-teams-requirement-flow/actions/workflows/test.yml)
![release](https://img.shields.io/github/v/release/ingk888766-cloud/agent-teams-requirement-flow)
![license](https://img.shields.io/badge/license-MIT-0B7285)
![node](https://img.shields.io/badge/node-%E2%89%A522.18-5B4CF0)

`node ≥ 22.18` · 零运行时依赖 · TypeScript（原生类型剥离）· MIT · 69 tests passing

---

## 为什么做这个

Zero One 公司团队（owner 岗位：零壹 / 衡策 / 构实 / 知序 / 守衡 / 明鉴 / 知衡 / 慎行 / 衡账 / 衡图 / 衡验）解决了 **谁负责什么**：
队长建队、可续聊成员、带依赖的任务板、成员直达消息、自动续领、实时活动面板、质量门禁。

但团队协作仍缺一条 **需求交付主线**：

| 问题 | 谁来回答 |
| --- | --- |
| 谁定义「做完」的标准？ | **SPEC** —— 研发（人）唯一需要过目的文件 |
| 任务顺序由谁保证不可绕过？ | **门禁 DAG** —— 前置任务没 DONE，后面的任务不能开始，没有开关 |
| 交付物的证据在哪里？ | **证据** —— 完成必须附真实存在的文件，绑定任务 / 时间 / 执行者 |
| 整个过程怎么度量？ | **度量** —— 只从状态 + 事件流现算，不自报数字 |
| 人和 AI 的分界在哪里？ | 人只做两件事：**回答澄清问题、审批 SPEC**；其余由 AI 按门禁执行 |

`agent-teams-requirement-flow` 补的就是这条主线：它把上面 8 条不变量逐条写成硬约束
（设计约定、取舍与边界见 [DESIGN-NOTES](./docs/DESIGN-NOTES.md)），
并按 owner 岗位做 `zero-one-export` / `zero-one-push` / `zero-one-reconcile` 派工、入板与回填。

**它不是什么**：不是另一个 Agent 框架，不调用任何模型 API、不内置 LLM。它决定「做什么、按什么顺序做、做完拿什么证明」，
执行交给已有的 Agent / owner 岗位（或任何能读 Task 文件的执行者）。

---

## 核心不变量（8 条）→ 实现落点

| # | 不变量 | 在这个仓库里怎么强制 |
| --- | --- | --- |
| 1 | **单一入口** | 只有 CLI / 库能改 `state.json`（原子写 + CLI 级 workspace 互斥锁）；每个动作追加一行 `context/<ID>/events.jsonl` |
| 2 | **ID 贯穿** | `REQ-001` 贯穿 `requirements/` `specs/` `gates/` `tasks/` `runs/` `context/` `metrics/` |
| 3 | **SPEC 是人工审批点** | `spec approve <ID> --by <human>`；`agent:*` 身份被拒绝；审批记 `sha256`，改一个字节审批失效 |
| 4 | **门禁优先于执行** | `start` 检查 `dependsOn` 全部 `DONE`；越序 `exit 2` 并写 `gate_denied` 事件；没有 `--force` |
| 5 | **上下文自动沉淀** | 每步产物流落盘；`state.json` + `events.jsonl` + 任务文件三件套 |
| 6 | **全过程度量** | `metrics/<ID>.json`：完成度、任务分布、证据数、人工/Agent 动作数、门禁拒绝次数、lead/cycle time；`--git` 附代码行统计（commits/insertions/deletions），`--junit` 附测试统计 |
| 7 | **AI 执行剩余流程** | 执行者只需读 Task 文件；或 `zero-one-export` 派给 Zero One 的 owner 岗位 |
| 8 | **人不能回退门禁状态** | 没有 `reopen` / `undo`；`DONE` 不可回退；改口只能 `spec revise`（`gen+1`）后重新审批 |

---

## 快速开始

要求 **Node ≥ 22.18**（本仓库使用 Node 原生的 TypeScript 类型剥离，不需要构建步骤），零 `npm install` 依赖。

```bash
# 1. 跑一遍完整演示（PRD → DONE，含证据 / 度量 / 审计 / Zero One 派工）
node bin/reqflow.js demo examples/demo

# 2. 跑测试（69 个用例：DAG、状态机、审批、门禁拒绝、证据、审计、适配器、运行台、CLI 端到端）
node --test "test/*.test.ts"

# 3.（可选）安装成命令
npm install -g .
reqflow help
```

`demo` 会在目标目录生成一整套真实物料：一个需求从 `bind` 到 `DONE` 的全部文件（见 [`examples/demo`](./examples/demo)）。

```bash
# 3. Zero One 同步演示：派工 → 模拟任务板结果（T1 completed）→ 门禁回填 → 完成 → 审计
node scripts/demo-zero-one-sync.mjs
```

全部可复验读数（测试、CI、release、DSH headless 实测）见 [docs/EVALUATION.md](./docs/EVALUATION.md)。

### 60 秒走一遍（CLI）

```bash
reqflow init my-ws && cd my-ws
reqflow prd --file ../prd.md --title "登录接口" --id REQ-001 

reqflow clarify REQ-001
reqflow answer REQ-001 --question Q1 --text "登录成功返回 200 + token，失败返回 401"

reqflow spec draft REQ-001          # 生成 specs/REQ-001.spec.md（含 ```json 任务块）
reqflow spec approve REQ-001 --by "alice"   # 唯一人工审批点（agent 身份会被拒）
reqflow plan REQ-001                # 校验 SPEC hash → 生成 gates/<ID>.gate.json + tasks/<ID>/T*.md

reqflow start REQ-001 --task T2     # ✗ exit 2: GATE DENIED (T2 依赖 T1 未完成)，并记 gate_denied 事件
reqflow start REQ-001 --task T1 --assignee agent:member
reqflow complete REQ-001 --task T1 --summary "接口与数据模型已定稿" --evidence runs/REQ-001/T1/api.md

reqflow status REQ-001              # 阶段 / 就绪任务 / 阻塞原因
reqflow metrics REQ-001             # metrics/REQ-001.json
reqflow metrics REQ-001 --git       # 附加 git log 统计（commits / insertions / deletions / filesChanged）
reqflow metrics REQ-001 --junit junit.xml   # 附加测试统计（suites / tests / failures / errors / skipped）
reqflow audit REQ-001               # 10 项检查逐条核对；失败 exit 1
reqflow report REQ-001              # 只读 Markdown 需求报告（stdout；--out 写文件；--git/--junit 附统计）
reqflow board                       # 只读看板：所有需求一行一个（阶段 / 完成 / 就绪 / 阻塞）

reqflow zero-one-export REQ-001     # 按 owner 岗位派工 → context/REQ-001/zero-one-dispatch.json
```

每条命令都输出 JSON（可直接管道给 `jq`），默认退出码：`0` 成功 · `1` 用法 / 状态错误 · `2` 门禁拒绝。

---

## 流水线

```
DRAFT ─▶ CLARIFYING ─▶ SPEC_READY ─▶ SPEC_APPROVED ─▶ TASKS_READY ─▶ RUNNING ─▶ DONE
                                                ▲                      │  ▲
                                                └─ spec revise (gen+1)─┘  │
                                                              BLOCKED / FAILED
```

| 阶段 | 命令 | 产物 |
| --- | --- | --- |
| 绑定 PRD | `prd` | `requirements/<ID>/prd.md`（原文，不改一字）+ `state.json` |
| 澄清 | `clarify` / `answer` | `requirements/<ID>/qa.json`（启发式问题：验收 / 范围 / 非功能 / 用户 / 成功判据） |
| SPEC 草稿 | `spec draft` | `specs/<ID>.spec.md`（PRD 摘要 + Q&A + 验收标准 + 机器可读任务块） |
| **人工审批** | `spec approve --by <human>` | 记 `approvedHash`；`agent:*` 被拒；改口走 `spec revise` |
| 拆分 + 门禁 | `plan` | `gates/<ID>.gate.json`（DAG 校验：唯一 / 依赖 / 无环）+ `tasks/<ID>/T*.md` |
| 执行 | `start` / `complete` / `block` / `fail` | 门禁检查 → 任务状态 → 证据 → `events.jsonl` |
| 度量 / 审计 | `metrics` / `audit` | `metrics/<ID>.json`（`--git` 附 git 统计，`--junit` 附测试统计）+ 10 项检查逐条核对（事件重放） |
| 报告 | `report` / `board` | 只读 Markdown（单需求详情；多需求一行一个：阶段/完成/就绪/阻塞） |
| 团队适配 | `zero-one-export` / `zero-one-push` / `zero-one-reconcile` | `zero-one-dispatch.json`（owner 岗位 + 任务板形状）；入板（`--apply`，备份 + 原子写）；读任务板回填（`--apply`，仍走门禁） |

### 三条硬门禁

1. **门禁优先于执行**：`start` 只认 `dependsOn` 全部 `DONE` 的任务；越序 `exit 2` 并写 `gate_denied` 事件；`audit` 从事件流重放校验。
2. **SPEC 是唯一人工审批点**：`approve` 必须 `--by <human>`，拒绝 `agent:` 身份；`plan` 前核对 `sha256(SPEC) == approvedHash`；改口 `gen+1` 后重新审批。
3. **证据必需 + 可审计**：`complete` 要求任务处于 `RUNNING`、提供 `--summary`、至少一个**存在**的 `--evidence` 文件；证据绑定任务 / 时间 / 执行者。

---

## 物料仓（一次需求 = 一个目录）

```
reqflow.json                       workspace 配置（schema 1）
requirements/REQ-001/prd.md        PRD 原文
requirements/REQ-001/qa.json       Q&A（结构化）+ qa.md（可读）
specs/REQ-001.spec.md              SPEC（唯一人工审批文件）
gates/REQ-001.gate.json            门禁 DAG
tasks/REQ-001/tasks.json           结构化任务输入
tasks/REQ-001/T1.md ...            交给 Agent 的 Task 文件
runs/REQ-001/T1/evidence.md        证据（真实文件，审计核对存在性）
context/REQ-001/state.json         状态（单写者，原子写）
context/REQ-001/events.jsonl       审计事件流（seq 严格递增）
metrics/REQ-001.json               度量（从 state + events 现算）
```

`examples/demo` 里有一套完整跑出来的真实物料（3 个任务、3 份证据、16 条事件），可以直接打开看。

---


## 运行界面（`reqflow serve`）

零依赖的自带运行台：

```bash
node bin/reqflow.js serve --workspace examples/demo --port 4185
# → http://127.0.0.1:4185/   （只读；每 3 秒自动刷新）
```

![运行台](docs/assets/dashboard.png)

左边是需求列表（阶段 / 完成度 / 就绪任务）；右边是所选需求的：任务表（状态 / 负责人 / 依赖 / 尝试 / 证据）、10 项审计、度量、最近事件。

同一张页面也由 DSH 插件注册在宿主路由 `/requirement-flow/` 上（插件 `config.workspace` 或 cwd 决定看哪个物料仓）。

## Zero One 团队插件（`plugin/zero-one/`）

![公司成长图谱面板（含需求流水线）](docs/assets/zero-one-team.png)

图片里那个 **Zero One Collective Intelligence / Growth Neurons** 面板的本体就在仓库里：`plugin/zero-one/`（`zero-one-company-evolution` 插件本体，随仓库发布）。

- **owner 名册（11 岗位）**：零壹 / 衡策 / 构实 / 知序 / 守衡 / 明鉴 / 知衡 / 慎行 / 衡账 / 衡图 / 衡验（role、scenes、capabilities、boundaries、routing）
- **证据支撑的知识**：`lib/vendor/knowledge.json`（知识卡 → 来源 + 引文 + sha256），`lib/source.js` 校验来源
- **成员经验**：私有经验 → `request-review` → 独立复核 → `publish`（`lib/experience.js`、`lib/service.js`）
- **Growth Neurons 图**：`client.js` + `styles.css`（DSH web 客户端面板：owners / 知识网络 / sources & revisions / growth history / autonomy ledger）
- **宿主插件**：`index.js`（工具 `zero_one_company`：snapshot / read / context / remember / revise / review / request-review / publish / rebuild）
- **DSH 接入**：`package.json` 的 `dsh.bundle.patch` → `cordis.patch.yml`（模板：填 `workspace / evidenceRoots / teamId / dataRoot` 即可用）

隐私清洗：本地绝对路径统一替换为 `<local>/`、`<home>/`，cordis 配置是模板占位符（原路径 / sessionId 不随仓库发布）。

需求流水线怎么接它（[docs/INTEGRATION.md](./docs/INTEGRATION.md)）：`zero-one-export` 派工 → `zero-one-push` 写进 Zero One 的 `team.json` 任务板 → owner 完成后 `zero-one-reconcile` 回填（completed 且依赖全 DONE），证据落 `runs/<ID>/<T>/zero-one-output.md`。

**两个插件合成一个包**：`plugin/index.js` 在 `config.zeroOne` 配置存在时同时挂上公司插件 host（工具 `zero_one_company` + `/api/plugins/zero-one-company/*`）；`package.json` 的 `dsh.client` + `exports["./client"]` 指向 `plugin/zero-one/client.js`，装这一个包就有 Growth Neurons 面板。

面板里新增两块：头部「需求流水线 ↗」链接与「需求流水线」条（`REQ-001 · 阶段 · 完成/总任务`，来自 `config.zeroOne.reqflowWorkspace`），以及「任务交互证据 · N 条」折叠区（读 `team.json` 的 tasks：负责人 / 状态 / 验收结果 / 命令 / output 摘要）。侧栏入口 order 12，排在「自动化任务」下面、「灵枢」上面。

## 与 Zero One 公司团队结合（owner 岗位）

Zero One Collective Intelligence（`zero-one-company-evolution`）的 owner 名册（11）：
**零壹**（协调）· **衡策**（工程与架构）· **构实**（工程与运行/后端与接口）· **知序**（知识、文档）·
**守衡**（可靠性与恢复）· **明鉴**（独立质量）· **知衡**（需求与范围/UX）· **慎行**（独立安全）·
**衡账**（成本与商务）· **衡图**（界面与可视化）· **衡验**（发布与验收）。

- **派工**：`reqflow zero-one-export REQ-001` 按任务标题把每个 Task 归到 owner 岗位，写
  `context/REQ-001/zero-one-dispatch.json`（owner 名册 + assignments + 任务板形状的 tasks，带 `ref: [reqflow:REQ-001:T1]`）。
  内置名册来自 `owners.json` 的 `id / displayName / role / scenes / routing.owns`；`--owners <file>` 可换外部名册。
- **回填**：`reqflow zero-one-reconcile REQ-001 --file <board.json> [--apply]` 读任务板 `tasks[]`（或 `{team:{tasks}}`），
  按 `id` / `REQ-001:T1` / `ref` / description 里的 `[reqflow:REQ-001:T1]` 匹配；只有 `status=completed` **且** 依赖全 `DONE`
  的任务才回填；`output` 写成 `runs/<ID>/<T>/zero-one-output.md` 证据；`--apply` 才落状态。
- **入板**：`reqflow zero-one-push REQ-001 --team <team.json> [--apply]` 把 REQ-001 的任务按 DAG 顺序写进 Zero One 任务板（新 id `t<N>`，assignee = ownerId，dependencies = 板上的 id，description 保留 `[reqflow:REQ-001:T1]`）；默认 dry-run，`--apply` 才写（先备份 `team.json.bak-reqflow-<ts>`，原子写）；按 ref 幂等，已有任务跳过。
- 详见 [docs/INTEGRATION.md](./docs/INTEGRATION.md)。


## 设计有据

- **不变量**：8 条不变量是本项目自己定的设计约定，逐条落到代码与测试 —— 见 [DESIGN-NOTES](./docs/DESIGN-NOTES.md) §1。
- **设计取舍**：CLI + 零依赖、JSON 而非 YAML、SPEC 审批 hash、证据必需、事件重放审计、Zero One owner 适配 —— 见 §2。
- **边界**：代码行数 / Bug / 人工介入的自动采集（需接 VCS/CI）、Jira/GitLab 的 MCP 打通、自动 code review 没做，
  见 §3。

---

## 测试与验证

```
$ node --test "test/*.test.ts"
ℹ tests 69
ℹ pass 69
ℹ fail 0
```

- `test/gate.test.ts` — DAG 校验（重复 / 未知 / 自依赖 / 环）、拓扑序、任务输入校验
- `test/workflow.test.ts` — 阶段推进、审批规则（agent 被拒）、门禁拒绝（`exit 2`）、证据必需、失败重试、SPEC 篡改检测、改口 `gen+1`
- `test/audit.test.ts` — 健康 workspace 审计通过；篡改 SPEC / 删除证据后审计失败
- `test/zero-one.test.ts` — 11 岗位名册 + `suggestOwner`（衡策/构实/衡验/衡图/零壹兜底）；`exportZeroOne` 派工与 ref 标记；`reconcileZeroOne` dry/apply 级联 + ref 匹配 + 外部 owners.json；`pushZeroOneBoard`（dry/apply、备份、t 编号、依赖映射、幂等）
- `test/cli.test.ts` — 子进程端到端：demo、完整 walk、`GATE DENIED` → exit 2、`audit` 退出码、`metrics` 完成度、`--version`、workspace 互斥锁（busy → exit 1）
- `test/plugin.test.ts` — DSH 插件（mock ctx）：注册 `requirement_flow`、审批流程、门禁拒绝、证据必需、完成 + 审计；webServer 存在时注册 `/requirement-flow/` 路由
- `test/server.test.ts` — 运行台：`dashboardState` 汇总 / `dashboardRoute`（HTML、重定向、JSON、404）/ `createDashboardServer` HTTP
- `test/lock.test.ts` — 锁：外部持有 → busy；同进程可重入（嵌套调用不阻塞）；调用结束释放；两个并发 CLI start 同一任务 → 恰好一个成功
- `test/vcs.test.ts` — gitStats（commits / insertions / deletions / filesChanged / `--since`）；`generateMetrics --git` 才注入 `vcs` 字段
- `test/report.test.ts` — 只读 Markdown 报告（TASKS_READY → DONE，含证据/审计 ok 10/10）；CLI `report` 与 `--out`；`--junit` 加 tests 行
- `test/junit.test.ts` — parseJunit 汇总 testsuite 属性；`generateMetrics --junit` 才注入 `tests` 字段
- `test/board.test.ts` — 看板：多需求行（REQ-001 0/3 · T1 · 阻塞 T2,T3；REQ-002 DRAFT）；空工作区提示
- `test/cli-more.test.ts` — CLI 补充：qa / spec show / spec revise / status 列表 / next；zero-one-export、zero-one-reconcile（dry + --apply）、block / fail / complete 走查
- `test/spec.test.ts` — 澄清启发式（缺什么问什么）；parseSpecTasks 空/非法 JSON；approveSpec 拒无任务块的 SPEC；renderTaskFile
- `test/store.test.ts` — init 重复/未初始化；ID 分配与校验；unknown id；workspace 相对路径与越界；过期锁（>60 s）被替换
- `test/cli-errors.test.ts` — CLI 错误路径：未知命令 / 缺参数 / 未知 ID；approve 缺 --by；start 未知任务；complete 缺 --evidence（exit 1）
- `test/cli-extra.test.ts` — `--workspace` 相对路径 + `board`；`metrics --git` 只在 git 仓库且给了才出 `vcs`；approve 拒非法任务块
- `test/audit-more.test.ts` — DRAFT 审计（8 项、无 spec hash、无 gate）；篡改 SPEC 后 spec-hash fail；删 gate / 任务文件 fail；export 前未 plan 报错；reconcile 跳过 in_progress；`plan --tasks` 覆盖≠SPEC 任务块 → 拒绝
- `test/audit-adversarial.test.ts` — 对抗性：伪造 task_started 触发 gate-order fail；把 spec_approved 挪到执行之后触发 approval-before-execution fail；删一行事件 → event-seq fail；phase 改成 DONE 但有 TODO → phase-done fail；外域 requirementId → event-ids fail
- **门禁细节**：`plan --tasks <tasks.json>` 的覆盖必须与已审批 SPEC 里的任务块逐项一致（否则拒绝：要改任务就改 SPEC 并重新审批）。

`examples/demo` 的审计结果：`ok: true`（10/10 项检查通过）。

---

## 在 DeepSeek Harness 里用（可选 DSH 插件）

`plugin/` 目录把流水线包装成一个 DSH 工具 `requirement_flow`（action 驱动：`bind / clarify / answer / spec-draft /
spec-approve / spec-revise / plan / start / complete / block / fail / status / metrics / audit / zero-one-export /
zero-one-reconcile`）。它只是一层薄适配，逻辑全在 `src/`；`package.json` 的 `dsh.bundle.patch` 指向
`plugin/cordis.patch.yml`（`insert` 一个 id 为 `requirement-flow` 的插件，可选 `workspace` 配置给出默认物料仓）。
装上并重启 `dsh web` 后，宿主路由 **`/requirement-flow/`** 会挂上同一个运行台（`dashboardRoute`）。

- 安装：把本包作为 DSH 插件装进所用 profile（例如 `dsh plugin --profile web add link:<本仓库路径>`），重启 `dsh web` 后，
  会话里会出现 `requirement_flow` 工具；队长的使用顺序与人用 CLI 完全一致。
- 状态：插件逻辑有 `test/plugin.test.ts`（mock ctx）覆盖；**真实 DSH profile 已实测**：
  - headless profile：`dsh plugin --profile headless add link:<repo>` → `--dump-config` 出现 `requirement-flow` →
    `dsh --profile headless --json` 调用 `requirement_flow {action:"status", workspace:"examples/demo"}`
    返回 `REQ-001 · DONE · 导出需求状态看板`（session-1f882441…）。
  - 干净的 `web3` profile（`dsh --profile web3 --from-default-profile web` + 本包 + `ZERO_ONE_CONFIG_FILE`）：
    侧栏出现「公司成长图谱」，`/api/plugins/zero-one-company/snapshot` → 200（`requirements` + `taskInteractions` 40 条），
    `/requirement-flow/` → 200，面板里渲染出「需求流水线」条与「任务交互证据」（等快照加载完，约 10 秒）。
  - 现役 `web` profile 的 Zero One 公司插件也打了同样的两处补丁（`requirements` / `taskInteractions` + 面板两块），3083 实测 snapshot 200、面板渲染成功。

## 项目结构

```
bin/reqflow.js             CLI 入口（薄封装，跑 src/cli.ts）
plugin/                    DSH 插件：cordis.patch.yml + requirement_flow 工具注册
plugin/zero-one/           Zero One 公司插件本体：宿主 index.js、Growth Neurons client.js / styles.css、lib/、locale/、owners.json 名册
src/
  cli.ts                   命令路由 + 参数解析 + 输出 JSON
  workflow.ts              状态机：bind / clarify / answer / spec / plan / start / complete / block / fail
  gate.ts                  门禁 DAG 校验、拓扑序、就绪任务、阻塞依赖
  spec.ts                  澄清启发式、SPEC 渲染、任务块解析、Task 文件渲染
  store.ts                 workspace 布局、state 原子写、events.jsonl 追加、CLI workspace 互斥锁
  metrics.ts               度量（只从 state + events 计算）
  audit.ts                 10 项检查（含事件重放与 event-seq）
  report.ts                只读 Markdown 需求报告
  board.ts                 只读多需求看板
  zero-one.ts              Zero One owner 派工 / 任务板回填
  demo.ts                  端到端演示脚本
test/                      node:test 测试（19 个文件，69 个用例）
docs/                      ARCHITECTURE.md / DESIGN-NOTES.md / INTEGRATION.md / EVALUATION.md / WALKTHROUGH.md / ROADMAP.md / RELATED.md / API.md / assets/（pipeline.svg/png、dashboard.png、zero-one-team.png）
examples/demo/             跑完的真实物料仓
scripts/                   pipeline 图生成 + 渲染脚本 + bench.mjs（性能烟测）
```

---

## 局限与路线图（v0.2）

- SPEC 的任务块是 ```` ```json ```` 代码块（零依赖选择；YAML 需要额外的 parser）。
- 度量目前是任务粒度（完成度、证据数、人工/Agent 动作、门禁拒绝、lead/cycle time）；代码行数、Bug、人工介入的自动采集需要接 VCS / CI。
- DSH 插件里 Zero One 公司插件那部分（`zero_one_company` 工具 + 面板）需要 `config.zeroOne`（或 env `ZERO_ONE_CONFIG_FILE`）配置；不配时只有 `requirement_flow` 工具与 `/requirement-flow/`。
- 看板（`reqflow board` / 运行台）是只读的，写入走 CLI 或 `requirement_flow` 工具。

## License

MIT © 2026 ingk888766-cloud（[github.com/ingk888766-cloud](https://github.com/ingk888766-cloud)）
