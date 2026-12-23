import { test } from "node:test";
import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { evidenceFile, readyWorkspace } from "./helpers.ts";
import { acquireWorkspaceLock } from "../src/store.ts";
import { completeTask, startTask } from "../src/workflow.ts";

test("workflow functions take the workspace lock: a foreign lock makes start fail fast", () => {
  const { dir, id } = readyWorkspace();
  writeFileSync(join(dir, ".reqflow.lock"), "other-process\n", "utf8");
  process.env.REQFLOW_LOCK_TIMEOUT_MS = "120";
  try {
    assert.throws(() => startTask(dir, id, "T1"), (e: unknown) => /busy/.test(String(e)));
  } finally {
    delete process.env.REQFLOW_LOCK_TIMEOUT_MS;
    rmSync(join(dir, ".reqflow.lock"));
  }
  const s = startTask(dir, id, "T1");
  assert.equal(s.tasks.T1.status, "RUNNING");
});

test("the lock is re-entrant inside one process and released after the call", () => {
  const { dir, id } = readyWorkspace();
  const release = acquireWorkspaceLock(dir);
  try {
    const s = startTask(dir, id, "T1");
    assert.equal(s.tasks.T1.status, "RUNNING");
    completeTask(dir, id, "T1", { summary: "ok", evidence: [evidenceFile(dir, "runs/t1.log")] });
  } finally {
    release();
  }
  const s2 = startTask(dir, id, "T2");
  assert.equal(s2.tasks.T2.status, "RUNNING");
});
