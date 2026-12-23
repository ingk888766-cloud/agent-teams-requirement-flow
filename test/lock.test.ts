import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { evidenceFile, readyWorkspace } from "./helpers.ts";
import { acquireWorkspaceLock, loadState } from "../src/store.ts";
import { completeTask, startTask } from "../src/workflow.ts";

const pexec = promisify(execFile);
const CLI = join(resolve(fileURLToPath(new URL("..", import.meta.url))), "bin", "reqflow.js");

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

test("two concurrent CLI starts on the same task: exactly one wins", async () => {
  const { dir, id } = readyWorkspace();
  const run = () =>
    pexec(process.execPath, [CLI, "start", id, "--task", "T1", "--workspace", dir]).then(
      () => 0,
      (e: { code?: number }) => (typeof e.code === "number" ? e.code : 1),
    );
  const codes = (await Promise.all([run(), run()])).sort();
  assert.deepEqual(codes, [0, 1]);
  const s = loadState(dir, id);
  assert.equal(s.tasks.T1.status, "RUNNING");
  assert.equal(s.tasks.T1.attempts, 1);
});
