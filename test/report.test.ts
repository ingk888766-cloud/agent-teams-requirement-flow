import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { evidenceFile, readyWorkspace } from "./helpers.ts";
import { renderReport } from "../src/report.ts";
import { completeTask, startTask } from "../src/workflow.ts";

const CLI = join(resolve(fileURLToPath(new URL("..", import.meta.url))), "bin", "reqflow.js");

test("renderReport is a read-only markdown summary", () => {
  const { dir, id } = readyWorkspace();
  const before = renderReport(dir, id);
  assert.match(before, /# 需求报告 · REQ-001/);
  assert.match(before, /TASKS_READY/);
  assert.match(before, /\| T1 \| 确认接口与数据模型 \| TODO/);
  assert.match(before, /审计/);
  for (const t of ["T1", "T2", "T3"]) {
    startTask(dir, id, t);
    completeTask(dir, id, t, { summary: "ok", evidence: [evidenceFile(dir, `runs/${t}.log`)] });
  }
  const after = renderReport(dir, id);
  assert.match(after, /\*\*DONE\*\*/);
  assert.match(after, /runs\/T1\.log/);
  assert.match(after, /ok\*\*（10\/10）/);
});

test("cli report prints markdown and --out writes the file", () => {
  const { dir, id } = readyWorkspace();
  const out = execFileSync(process.execPath, [CLI, "report", id, "--workspace", dir], { encoding: "utf8" });
  assert.match(out, /# 需求报告/);
  const file = join(dir, "report.md");
  execFileSync(process.execPath, [CLI, "report", id, "--workspace", dir, "--out", file], { encoding: "utf8" });
  assert.ok(existsSync(file));
});

test("renderReport --junit adds a tests line", () => {
  const { dir, id } = readyWorkspace();
  const jf = join(dir, "junit.xml");
  writeFileSync(jf, '<testsuite tests="4" failures="1" errors="0" skipped="1"></testsuite>', "utf8");
  const md = renderReport(dir, id, { junit: jf });
  assert.match(md, /测试：tests 4 ｜ failures 1 ｜ errors 0 ｜ skipped 1/);
});
