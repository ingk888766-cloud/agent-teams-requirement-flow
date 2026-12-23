import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bindRequirement } from "../src/workflow.ts";
import { initWorkspace } from "../src/store.ts";
import { renderBoard } from "../src/board.ts";
import { readyWorkspace } from "./helpers.ts";

test("renderBoard lists every requirement with phase, done, ready and blocked", () => {
  const { dir } = readyWorkspace();
  bindRequirement(dir, { title: "第二个需求", prdFile: join(dir, "incoming-prd.md"), id: "REQ-002" });
  const md = renderBoard(dir);
  assert.match(md, /# 需求看板/);
  assert.match(md, /\| REQ-001 \| 登录接口 \| TASKS_READY \| 0\/3 \| T1 \| T2, T3 \|/);
  assert.match(md, /\| REQ-002 \| 第二个需求 \| DRAFT \| 0\/0 \| — \| — \|/);
});

test("renderBoard on an empty workspace says so", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-board-"));
  initWorkspace(dir, "board");
  assert.match(renderBoard(dir), /空工作区/);
});
