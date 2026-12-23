# -*- coding: utf-8 -*-
"""Generate docs/assets/pipeline.svg (1600x900) for the project README."""
from pathlib import Path
from html import escape

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "docs" / "assets"
OUT.mkdir(parents=True, exist_ok=True)

BG = "#F3EFE6"
INK = "#15262A"
MUTED = "#5A6A6A"
LINE = "#CFC8B8"
WHITE = "#FFFDF8"
DEEP = "#123C3A"
TEAL = "#0F6B66"
BLUE = "#24509A"
ORANGE = "#B4532A"
PURPLE = "#5B3BA6"
RED = "#B23A3A"
FONT = "Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif"


def rect(x, y, w, h, fill, stroke="none", r=12, sw=1.4):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'


def text(x, y, s, size=13, color=INK, weight=400, anchor="start"):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" font-weight="{weight}" text-anchor="{anchor}">{escape(s)}</text>'


def arrow(x1, y, x2, color=MUTED, sw=1.8):
    d = 1 if x2 > x1 else -1
    return (
        f'<path d="M{x1} {y}H{x2 - 8 * d}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linecap="round"/>'
        f'<path d="M{x2 - 10 * d} {y - 4.2}L{x2} {y}L{x2 - 10 * d} {y + 4.2}Z" fill="{color}"/>'
    )


def arrow_v(x, y1, y2, color=MUTED, sw=1.8):
    return (
        f'<path d="M{x} {y1}V{y2 - 8}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linecap="round"/>'
        f'<path d="M{x - 4.2} {y2 - 10}L{x} {y2}L{x + 4.2} {y2 - 10}Z" fill="{color}"/>'
    )


def card(x, y, w, h, title, lines, color, badge="", fill=WHITE):
    s = rect(x, y, w, h, fill, LINE, 10, 1.3)
    s += text(x + 14, y + 25, title, 14.2, color, 700)
    if badge:
        s += text(x + w - 12, y + 24, badge, 10.6, MUTED, 500, "end")
    for i, ln in enumerate(lines):
        s += text(x + 14, y + 47 + i * 17, ln, 10.6, INK, 400)
    return s


W = 256
XS = [48, 344, 640, 936, 1232]

g = [rect(0, 0, 1600, 900, BG, r=0)]
g.append(text(48, 40, "agent-teams-requirement-flow / pipeline", 15, TEAL, 700))
g.append(text(48, 86, "一条需求的主线：SPEC 审批 → 门禁 DAG → Task → 证据 → 度量", 34, INK, 700))
g.append(text(48, 118, "零依赖 TypeScript CLI + 库 · 与 Zero One 公司团队（owner 岗位 / 任务板）互通（zero-one-export / zero-one-push / zero-one-reconcile）· 人类只做两件事：回答澄清、审批 SPEC", 13.6, MUTED, 400))
g.append(text(1552, 40, "pipeline.svg · v0.1.0", 12, MUTED, 400, "end"))
g.append('<path d="M48 136H1552" stroke="#CFC8B8" stroke-width="1.6"/>')

# Row 1 (left -> right)
row1 = [
    (XS[0], "1 · PRD", "requirements/<ID>/prd.md", ["bind：原文入库，一字不改", "记 sha256 + 事件", "状态 DRAFT"], ORANGE, "human"),
    (XS[1], "2 · 澄清 Q&A", "requirements/<ID>/qa.json", ["clarify：启发式问题清单", "answer：人类逐条回答", "状态 CLARIFYING"], BLUE, "human"),
    (XS[2], "3 · SPEC 草稿", "specs/<ID>.spec.md", ["PRD + Q&A + 验收标准", "```json 任务块（机器可读）", "状态 SPEC_READY"], TEAL, "agent"),
    (XS[3], "4 · 人工审批 ✅", "spec approve --by <human>", ["唯一人工审批点", "记 sha256；agent 身份被拒", "改一个字节 → 审批失效"], PURPLE, "human"),
    (XS[4], "5 · 门禁 DAG + Task", "gates/<ID>.gate.json", ["plan 校验：唯一 / 依赖 / 无环", "tasks/<ID>/T*.md 生成", "状态 TASKS_READY"], TEAL, "agent"),
]
for x, tag, path, lines, col, who in row1:
    y = 166
    g.append(rect(x, y, W, 132, WHITE, LINE, 10, 1.3))
    g.append(text(x + 14, y + 24, tag, 14.2, col, 700))
    g.append(text(x + W - 12, y + 24, who, 10.4, MUTED, 500, "end"))
    g.append(text(x + 14, y + 45, path, 10.6, MUTED, 600))
    for i, ln in enumerate(lines):
        g.append(text(x + 14, y + 68 + i * 18, ln, 10.8, INK, 400))
for x in XS[:-1]:
    g.append(arrow(x + W + 2, 232, x + W + 38))

# Step 5 -> step 6 (down, right side)
g.append(arrow_v(1360, 298, 352))

# Row 2 (right -> left)
row2 = [
    (XS[4], "6 · 就绪 & 开始", "reqflow start <ID> --task T2", ["依赖未全 DONE → exit 2", "并写 gate_denied 事件", "没有绕过开关"], RED, "gate"),
    (XS[3], "7 · 证据", "runs/<ID>/<T>/evidence.md", ["complete 必带 ≥1 个证据文件", "文件必须真实存在", "绑定任务 / 时间 / 执行者"], BLUE, "agent"),
    (XS[2], "8 · DONE", "phase DONE", ["全部 Task 都 DONE", "才把需求置 DONE", "已 DONE 不可回退"], TEAL, "auto"),
    (XS[1], "9 · 度量", "metrics/<ID>.json", ["只从 state + events 现算", "完成度 · 证据数 · 人工/Agent 动作", "门禁拒绝次数 · lead/cycle time"], TEAL, "auto"),
    (XS[0], "10 · 审计", "reqflow audit <ID>", ["10 项检查逐条核对", "从事件流重放门禁顺序", "任一失败 → exit 1"], PURPLE, "auto"),
]
for x, tag, path, lines, col, who in row2:
    y = 352
    g.append(rect(x, y, W, 132, WHITE, LINE, 10, 1.3))
    g.append(text(x + 14, y + 24, tag, 14.2, col, 700))
    g.append(text(x + W - 12, y + 24, who, 10.4, MUTED, 500, "end"))
    g.append(text(x + 14, y + 45, path, 10.6, MUTED, 600))
    for i, ln in enumerate(lines):
        g.append(text(x + 14, y + 68 + i * 18, ln, 10.8, INK, 400))
for x in XS[1:]:
    g.append(arrow(x - 2, 418, x - 38))

# Hard gates band
g.append(text(48, 528, "三条硬门禁（代码强制，无开关）", 15, RED, 700))
gates = [
    ("G1 · 门禁优先于执行", ["start 检查 dependsOn 全部 DONE", "越序 → exit code 2 + gate_denied 事件", "audit 从事件流重放校验顺序"]),
    ("G2 · SPEC 是唯一人工审批点", ["approve 必须 --by <human>，拒绝 agent 身份", "plan 前核对 sha256(SPEC) == approvedHash", "改口走 spec revise：gen+1、重新审批"]),
    ("G3 · 证据必需 + 可审计", ["complete 要求 RUNNING、summary、证据文件", "证据文件必须存在并绑定任务/时间", "每次动作写 events.jsonl（seq 递增）"]),
]
for i, (t, ls) in enumerate(gates):
    x = 48 + i * 512
    g.append(rect(x, 540, 480, 100, "#FBF3F0", "#E6C9BE", 10, 1.3))
    g.append(text(x + 14, 564, t, 13.6, RED, 700))
    for j, ln in enumerate(ls):
        g.append(text(x + 14, 586 + j * 17, "· " + ln, 10.8, INK, 400))

# Zero One adapter band
g.append(rect(48, 654, 1504, 78, "#E9F1F7", "#C6D8E8", 10, 1.3))
g.append(text(64, 680, "Zero One 适配", 13.8, BLUE, 700))
g.append(text(64, 702, "zero-one-export / push：任务标题 → owner 岗位（衡策·架构 / 构实·实现 / 衡验·验收 / 明鉴·质量 / 知序·文档 …）→ dispatch.json；按 DAG 入板 team.json（t<N> / ownerId / deps / ref，--apply 备份+原子写）", 11.2, INK, 400))
g.append(text(64, 721, "zero-one-reconcile：读任务板 tasks[]（按 T-id 或 [reqflow:ID:T] 标记匹配）→ completed 且依赖全 DONE 才回填（--apply）→ output 落成证据 runs/<ID>/<T>/zero-one-output.md", 11.2, INK, 400))

# Invariants band
g.append(text(48, 764, "八条不变量", 14.6, INK, 700))
inv = "单一入口 · ID 贯穿 · SPEC 人工审批点 · 门禁优先于执行 · 上下文自动沉淀 · 全过程度量 · AI 执行剩余流程 · 人不能回退门禁状态"
g.append(text(140, 764, inv, 11.4, INK, 500))

g.append(rect(48, 786, 1504, 50, DEEP, r=11))
g.append(text(72, 816, "一句话", 14, "#9FD6CB", 700))
g.append(text(152, 816, "AI 按 SPEC 拆任务、按门禁执行；人只回答问题和审批 SPEC。每一步都有事件、证据与可重放的审计。", 13.2, "#FFFFFF", 500))

g.append(text(48, 872, "github.com/ingk888766-cloud/agent-teams-requirement-flow · MIT · 设计约定与边界见 docs/DESIGN-NOTES.md", 11.4, MUTED, 400))
g.append(text(1552, 872, "SPEC → gate DAG → task → evidence → metrics", 12, TEAL, 700, "end"))

doc = (
    '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" '
    f'font-family="{FONT}"><title>agent-teams-requirement-flow pipeline</title>'
    "<desc>Requirement delivery pipeline: PRD -> clarify -> SPEC -> human approval -> gate DAG -> tasks -> evidence -> metrics -> audit, with Zero One owner adapter.</desc>"
    + "".join(g) + "</svg>"
)
(OUT / "pipeline.svg").write_text(doc, encoding="utf-8")
print("wrote", OUT / "pipeline.svg", len(doc))
