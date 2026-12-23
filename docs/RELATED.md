# 相关工作与定位（Related work）

一句话：**别人多在解决「怎么写 spec / 怎么让 agent 写代码」，这个仓库补的是「交付主线怎么被强制、被证明、被度量」**。

| 方向 | 代表（只列名字与链接） | 与本仓库的关系 |
| --- | --- | --- |
| 多智能体团队执行 | [dsh-agent-teams](https://github.com/NanmiCoder/dsh-agent-teams)（DeepSeek Harness AgentTeams，MIT） | 上层/下游：负责人、任务板、消息、自动续领；本仓库给它做 `TeamTask` 导出与 `team.json` 回填适配，不替代它 |
| 规范驱动开发工具包 | [github/spec-kit](https://github.com/github/spec-kit)、[Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec) | 同题不同层：它们帮人/agent 写 spec、计划与任务；本仓库在 spec 之上加**硬门禁**（审批 hash、依赖未 DONE 不能 start、完成必须有证据、事件可重放审计）并面向「需求 ID 贯穿 + 度量」 |
| 工作流引擎 | Temporal、Airflow 等 | 强项是持久化执行、重试、定时；本仓库的「状态 = 文件即真相」，零依赖、可 diff，适合需求粒度；规模上来后可把状态模型搬到引擎，不冲突 |
| Agent 编排框架 | LangGraph、AutoGen、CrewAI 等 | 管 agent 图与消息；本仓库不管模型/调度，只管需求交付的账：SPEC、门禁、证据、度量 |

## 本仓库刻意不做的

- 不调模型、不做 LLM 提示词框架（任务文件是给任意 agent 读的纯 Markdown）。
- 不做 UI/看板（`report` / `status` 是只读文本；Web 看板在路线图）。
- 不复制上游 AgentTeams 代码：只依据其公开 `TeamTask` / `TeamState` 字段做互操作。
- 不把「度量」做成自报数字：所有指标来自状态与事件流（`--git` 来自 `git log`）。

> 链接为 2026-12-23 检索时的 GitHub 项目页。此表只作定位参考，不比较具体功能细节与版本。
