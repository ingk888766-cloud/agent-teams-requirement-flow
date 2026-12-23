import { test } from "node:test";
import assert from "node:assert/strict";
import { topologicalOrder, validateDag, validateTaskInputs } from "../src/gate.ts";
import type { GateNode, TaskInput } from "../src/types.ts";

const task = (id: string, dependsOn: string[] = []): TaskInput => ({
  id,
  title: `task ${id}`,
  goal: "g",
  acceptance: ["a"],
  dependsOn,
});

test("validateDag accepts a valid DAG", () => {
  const r = validateDag([
    { id: "T1", dependsOn: [] },
    { id: "T2", dependsOn: ["T1"] },
    { id: "T3", dependsOn: ["T1", "T2"] },
  ]);
  assert.equal(r.ok, true, r.errors.join("; "));
});

test("validateDag rejects duplicate ids, unknown deps, self-deps and cycles", () => {
  assert.equal(validateDag([{ id: "T1", dependsOn: [] }, { id: "T1", dependsOn: [] }]).ok, false);
  assert.equal(validateDag([{ id: "T1", dependsOn: ["T9"] }]).ok, false);
  assert.equal(validateDag([{ id: "T1", dependsOn: ["T1"] }]).ok, false);
  const cyc = validateDag([
    { id: "T1", dependsOn: ["T3"] },
    { id: "T2", dependsOn: ["T1"] },
    { id: "T3", dependsOn: ["T2"] },
  ]);
  assert.equal(cyc.ok, false);
  assert.match(cyc.errors.join(" "), /cycle detected/);
});

test("topologicalOrder puts dependencies first", () => {
  const nodes: GateNode[] = [
    { id: "T3", title: "c", taskFile: "t3", dependsOn: ["T2"] },
    { id: "T1", title: "a", taskFile: "t1", dependsOn: [] },
    { id: "T2", title: "b", taskFile: "t2", dependsOn: ["T1"] },
  ];
  assert.deepEqual(topologicalOrder(nodes), ["T1", "T2", "T3"]);
});

test("validateTaskInputs requires acceptance criteria", () => {
  assert.equal(validateTaskInputs([task("T1")]).ok, true);
  assert.equal(validateTaskInputs([{ ...task("T1"), acceptance: [] }]).ok, false);
  assert.equal(validateTaskInputs([task("T1", ["T2"]), task("T2", ["T1"])]).ok, false);
});
