import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ZERO_ONE_OWNERS,
  exportZeroOne,
  loadZeroOneOwners,
  pushZeroOneBoard,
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

test("pushZeroOneBoard appends owner tasks to team.json, dry then apply, idempotent", () => {
  const { dir, id } = readyWorkspace();
  const tmp = mkdtempSync(join(tmpdir(), "z-one-board-"));
  const teamFile = join(tmp, "team.json");
  writeFileSync(
    teamFile,
    JSON.stringify({ id: "team-x", taskSeq: 7, tasks: [{ id: "t7", subject: "old", status: "completed", assignee: "goushi", dependencies: [] }] }),
    "utf8",
  );
  const dry = pushZeroOneBoard(dir, id, teamFile, false);
  assert.deepEqual(dry.added.map((a) => a.boardId), ["t8", "t9", "t10"]);
  assert.equal(JSON.parse(readFileSync(teamFile, "utf8")).tasks.length, 1);
  const r = pushZeroOneBoard(dir, id, teamFile, true);
  assert.ok(r.backup && existsSync(r.backup));
  const j = JSON.parse(readFileSync(teamFile, "utf8")) as { tasks: { id: string; subject: string; description: string; status: string; assignee: string; dependencies: string[] }[]; taskSeq: number };
  assert.equal(j.tasks.length, 4);
  assert.equal(j.taskSeq, 10);
  const t8 = j.tasks.find((x) => x.id === "t8")!;
  assert.equal(t8.assignee, "hengce");
  assert.equal(t8.status, "pending");
  assert.match(t8.description, /\[reqflow:REQ-001:T1\]/);
  assert.deepEqual(j.tasks.find((x) => x.id === "t10")!.dependencies, ["t8", "t9"]);
  const again = pushZeroOneBoard(dir, id, teamFile, true);
  assert.equal(again.added.length, 0);
  assert.equal(again.existing.length, 3);
});
