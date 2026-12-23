import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clarificationQuestions, parseSpecTasks, renderTaskFile } from "../src/spec.ts";
import { initWorkspace, loadState } from "../src/store.ts";
import { approveSpec, bindRequirement, draftSpec } from "../src/workflow.ts";

test("clarificationQuestions asks the heuristic checklist only for what the PRD misses", () => {
  const bare = clarificationQuestions("做一个功能。");
  const joined = bare.join(" ");
  assert.match(joined, /验收标准/);
  assert.match(joined, /范围边界/);
  assert.match(joined, /非功能约束/);
  assert.match(joined, /谁在用/);
  assert.match(joined, /成功判据/);
  const complete = clarificationQuestions(
    "验收标准：返回 200。不做：不改注册。性能：300ms。用户：登录页。安全：加密。",
  );
  assert.equal(complete.length, 1);
  assert.match(complete[0], /成功判据/);
});

test("parseSpecTasks returns null without a json task block or with invalid json", () => {
  assert.equal(parseSpecTasks("no block here"), null);
  assert.equal(parseSpecTasks("```json\n{not json}\n```"), null);
  const tasks = parseSpecTasks('```json\n{"tasks":[{"id":"T1","title":"t","goal":"g","acceptance":["a"],"dependsOn":[]}]}\n```');
  assert.deepEqual(tasks?.map((t) => t.id), ["T1"]);
});

test("approveSpec refuses a SPEC whose task block is missing", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-spec-"));
  initWorkspace(dir, "spec");
  const prd = join(dir, "prd.md");
  writeFileSync(prd, "# PRD\n\n验收标准：x\n", "utf8");
  bindRequirement(dir, { title: "t", prdFile: prd, id: "REQ-001" });
  draftSpec(dir, "REQ-001");
  const specFile = join(dir, loadState(dir, "REQ-001").spec.file);
  writeFileSync(specFile, readFileSync(specFile, "utf8").replace(/```json[\s\S]*?```/, "no task block"), "utf8");
  assert.throws(() => approveSpec(dir, "REQ-001", "alice"), /json task block/);
});

test("renderTaskFile lists requirement, spec, dependencies, acceptance", () => {
  const md = renderTaskFile({
    requirementId: "REQ-001",
    specFile: "specs/REQ-001.spec.md",
    task: { id: "T2", title: "实现", goal: "g", acceptance: ["a1"], dependsOn: ["T1"] },
    node: { id: "T2", title: "实现", taskFile: "tasks/REQ-001/T2.md", dependsOn: ["T1"] },
  });
  assert.match(md, /# T2：实现/);
  assert.match(md, /前置任务：T1/);
  assert.match(md, /- a1/);
});
