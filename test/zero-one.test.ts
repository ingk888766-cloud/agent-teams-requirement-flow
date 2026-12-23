import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ZERO_ONE_OWNERS,
  exportZeroOne,
  loadZeroOneOwners,
  ownerDisplay,
  reconcileZeroOne,
  suggestOwner,
} from "../src/zero-one.ts";
import { loadState } from "../src/store.ts";
import { readyWorkspace } from "./helpers.ts";

test("Zero One roster: 11 owners; suggestOwner maps by discipline", () => {
  assert.equal(ZERO_ONE_OWNERS.length, 11);
  assert.equal(suggestOwner({ title: "确认接口与数据模型" }).ownerId, "hengce");
  assert.equal(suggestOwner({ title: "实现需求" }).ownerId, "goushi");
  assert.equal(suggestOwner({ title: "补齐测试与回归" }).ownerId, "hengyan");
  assert.equal(suggestOwner({ title: "重做界面" }).ownerId, "hengtu");
  assert.equal(suggestOwner({ title: "随便一件事" }).ownerId, "zero-one");
  assert.equal(ownerDisplay("hengyan"), "衡验（hengyan）");
});

test("exportZeroOne writes the Zero One dispatch with an owner per task", () => {
  const { dir, id } = readyWorkspace();
  const f = exportZeroOne(dir, id);
  assert.equal(f.tasks.length, 3);
  assert.deepEqual(f.tasks.map((t) => t.assignee), ["hengce", "goushi", "hengyan"]);
  assert.deepEqual(f.assignments.map((a) => a.displayName), ["衡策", "构实", "衡验"]);
  assert.ok(existsSync(join(dir, "context", id, "zero-one-dispatch.json")));
  assert.equal(f.tasks[0].ref, "[reqflow:REQ-001:T1]");
  assert.match(f.tasks[0].description, /\[reqflow:REQ-001:T1\]/);
});

test("reconcileZeroOne: dry run lists completed; apply cascades in DAG order with evidence", () => {
  const { dir, id } = readyWorkspace();
  const board = {
    tasks: [
      { id: "T1", status: "completed", output: "接口定稿" },
      { id: "T2", status: "completed", output: "实现完成" },
    ],
  };
  const dry = reconcileZeroOne(dir, id, board, false);
  assert.deepEqual(dry.completed, ["T1"]);
  assert.equal(dry.skipped.some((s) => s.id === "T2"), true);
  const r = reconcileZeroOne(dir, id, board, true);
  assert.deepEqual(r.completed, ["T1", "T2"]);
  assert.deepEqual(r.unresolved, ["T3"]);
  const s = loadState(dir, id);
  assert.equal(s.tasks.T1.status, "DONE");
  assert.equal(s.tasks.T2.status, "DONE");
  assert.equal(s.tasks.T1.evidence[0].path, `runs/${id}/T1/zero-one-output.md`);
});

test("reconcileZeroOne matches a board task by its reqflow ref marker", () => {
  const { dir, id } = readyWorkspace();
  const r = reconcileZeroOne(
    dir,
    id,
    { tasks: [{ id: "t9001", description: "… [reqflow:REQ-001:T1] …", status: "completed", output: "ok" }] },
    true,
  );
  assert.deepEqual(r.completed, ["T1"]);
  assert.equal(loadState(dir, id).tasks.T1.status, "DONE");
});

test("loadZeroOneOwners reads an external owners.json", () => {
  const dir = mkdtempSync(join(tmpdir(), "z-one-owners-"));
  const file = join(dir, "owners.json");
  writeFileSync(
    file,
    JSON.stringify({ owners: [{ id: "hengce", displayName: "衡策", role: "工程与架构", scenes: ["dispatch:architecture"], routing: { owns: ["契约冻结与 DAG 设计"] } }] }),
    "utf8",
  );
  const owners = loadZeroOneOwners(file);
  assert.equal(owners.length, 1);
  assert.equal(owners[0].displayName, "衡策");
  assert.deepEqual(owners[0].owns, ["契约冻结与 DAG 设计"]);
});
