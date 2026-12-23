import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const CLI = join(ROOT, "bin", "reqflow.js");

interface Run {
  code: number;
  out: string;
  err: string;
}

function run(args: string[], cwd?: string): Run {
  try {
    const out = execFileSync(process.execPath, [CLI, ...args], { encoding: "utf8", cwd, stdio: ["ignore", "pipe", "pipe"] });
    return { code: 0, out, err: "" };
  } catch (e) {
    const err = e as { status?: number; stdout?: string; stderr?: string };
    return { code: err.status ?? 1, out: String(err.stdout ?? ""), err: String(err.stderr ?? "") };
  }
}

function plannedWorkspace(): string {
  const ws = mkdtempSync(join(tmpdir(), "reqflow-cli-more-"));
  const prd = join(ws, "prd.md");
  writeFileSync(prd, "# PRD：登录接口\n\n验收标准：成功返回 200。\n范围：不改注册流程。\n", "utf8");
  assert.equal(run(["init"], ws).code, 0);
  assert.equal(run(["prd", "--file", prd, "--title", "登录接口", "--id", "REQ-001"], ws).code, 0);
  assert.equal(run(["clarify", "REQ-001"], ws).code, 0);
  assert.equal(run(["answer", "REQ-001", "--question", "Q1", "--text", "返回 200"], ws).code, 0);
  assert.equal(run(["spec", "draft", "REQ-001"], ws).code, 0);
  assert.equal(run(["spec", "approve", "REQ-001", "--by", "alice"], ws).code, 0);
  assert.equal(run(["plan", "REQ-001"], ws).code, 0);
  return ws;
}

test("cli: qa / spec show / spec revise / status list / next", () => {
  const ws = plannedWorkspace();
  assert.equal(run(["qa", "REQ-001"], ws).code, 0);
  const show = run(["spec", "show", "REQ-001"], ws);
  assert.equal(show.code, 0);
  assert.match(show.out, /# SPEC · REQ-001/);
  const next = run(["next", "REQ-001"], ws);
  assert.equal(next.code, 0);
  assert.match(next.out, /"T1"/);
  const list = run(["status"], ws);
  assert.equal(list.code, 0);
  assert.match(list.out, /REQ-001/);
});

test("cli: zero-one-export / zero-one-reconcile (dry then apply) / block / fail / complete", () => {
  const ws = plannedWorkspace();
  const exp = run(["zero-one-export", "REQ-001"], ws);
  assert.equal(exp.code, 0, exp.err);
  assert.match(exp.out, /"dependencies": \[\]/);

  const team = join(ws, "team.json");
  writeFileSync(team, JSON.stringify({ id: "t", tasks: [{ id: "T1", status: "completed", output: "接口定稿" }] }), "utf8");
  const dry = run(["zero-one-reconcile", "REQ-001", "--file", team], ws);
  assert.equal(dry.code, 0, dry.err);
  assert.match(dry.out, /"completed": \[\s*"T1"\s*\]/);
  const statusBefore = run(["status", "REQ-001"], ws);
  assert.match(statusBefore.out, /"status": "TODO"/);
  const applied = run(["zero-one-reconcile", "REQ-001", "--file", team, "--apply"], ws);
  assert.equal(applied.code, 0, applied.err);
  const statusAfter = run(["status", "REQ-001"], ws);
  assert.match(statusAfter.out, /"status": "DONE"/);

  assert.equal(run(["start", "REQ-001", "--task", "T2"], ws).code, 0);
  const failed = run(["fail", "REQ-001", "--task", "T2", "--reason", "flaky"], ws);
  assert.equal(failed.code, 0);
  assert.match(failed.out, /"FAILED"/);
  assert.equal(run(["start", "REQ-001", "--task", "T2"], ws).code, 0);
  const blocked = run(["block", "REQ-001", "--task", "T3", "--reason", "waiting"], ws);
  assert.equal(blocked.code, 0);
  assert.match(blocked.out, /"BLOCKED"/);
  writeFileSync(join(ws, "evidence.txt"), "ok\n", "utf8");
  const done = run(["complete", "REQ-001", "--task", "T2", "--summary", "done", "--evidence", "evidence.txt"], ws);
  assert.equal(done.code, 0, done.err);
});
