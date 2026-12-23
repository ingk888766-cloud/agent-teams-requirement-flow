import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

function run(args: string[], cwd?: string, env: Record<string, string> = {}): Run {
  try {
    const out = execFileSync(process.execPath, [CLI, ...args], { encoding: "utf8", cwd, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    return { code: 0, out, err: "" };
  } catch (e) {
    const err = e as { status?: number; stdout?: string; stderr?: string };
    return { code: err.status ?? 1, out: String(err.stdout ?? ""), err: String(err.stderr ?? "") };
  }
}

const PRD = `# PRD：登录接口

支持邮箱和密码登录，返回 token。

验收标准：成功返回 200 与 token，密码错误返回 401。
不做：不改注册流程。
`;

test("cli: demo runs the whole pipeline into a fresh directory", () => {
  const dir = join(mkdtempSync(join(tmpdir(), "reqflow-cli-")), "demo");
  const r = run(["demo", dir]);
  assert.equal(r.code, 0, r.err);
  const summary = JSON.parse(r.out) as { phase: string; auditOk: boolean; tasks: number };
  assert.equal(summary.phase, "DONE");
  assert.equal(summary.auditOk, true);
  assert.equal(summary.tasks, 3);
  assert.ok(existsSync(join(dir, "context", "REQ-001", "events.jsonl")));
  assert.ok(existsSync(join(dir, "metrics", "REQ-001.json")));
  assert.ok(existsSync(join(dir, "context", "REQ-001", "agent-teams-export.json")));
});

test("cli: --version prints the package version", () => {
  const r = run(["--version"]);
  assert.equal(r.code, 0);
  assert.match(r.out.trim(), /^\d+\.\d+\.\d+$/);
});

test("cli: a held workspace lock makes a write command fail fast with busy", () => {
  const ws = mkdtempSync(join(tmpdir(), "reqflow-lock-"));
  assert.equal(run(["init"], ws).code, 0);
  writeFileSync(join(ws, ".reqflow.lock"), "someone-else\n", "utf8");
  const blocked = run(["clarify", "REQ-001"], ws, { REQFLOW_LOCK_TIMEOUT_MS: "150" });
  assert.equal(blocked.code, 1);
  assert.match(blocked.err, /busy/);
  rmSync(join(ws, ".reqflow.lock"));
  // after the lock is gone the command proceeds (REQ-001 does not exist yet)
  const after = run(["clarify", "REQ-001"], ws);
  assert.equal(after.code, 1);
  assert.match(after.err, /unknown requirement/);
});

test("cli: gate denial exits 2, full walk exits 0 and audit passes", () => {
  const ws = mkdtempSync(join(tmpdir(), "reqflow-cli-ws-"));
  const prd = join(ws, "prd.md");
  writeFileSync(prd, PRD, "utf8");
  assert.equal(run(["init", "--name", "cli-test"], ws).code, 0);
  assert.equal(run(["prd", "--file", prd, "--title", "登录接口", "--id", "REQ-001"], ws).code, 0);
  const clarify = run(["clarify", "REQ-001"], ws);
  assert.equal(clarify.code, 0, clarify.err);
  const qs = JSON.parse(clarify.out) as { questions: { id: string }[] };
  assert.ok(qs.questions.length >= 1);
  assert.equal(run(["answer", "REQ-001", "--question", "Q1", "--text", "返回 200 + token"], ws).code, 0);
  assert.equal(run(["spec", "draft", "REQ-001"], ws).code, 0);
  const approve = run(["spec", "approve", "REQ-001", "--by", "alice"], ws);
  assert.equal(approve.code, 0, approve.err);
  const plan = run(["plan", "REQ-001"], ws);
  assert.equal(plan.code, 0, plan.err);
  assert.deepEqual((JSON.parse(plan.out) as { taskOrder: string[] }).taskOrder, ["T1", "T2", "T3"]);

  const denied = run(["start", "REQ-001", "--task", "T2"], ws);
  assert.equal(denied.code, 2);
  assert.match(denied.err, /GATE DENIED/);

  // complete without evidence is refused
  assert.equal(run(["start", "REQ-001", "--task", "T1"], ws).code, 0);
  const noEvidence = run(["complete", "REQ-001", "--task", "T1", "--summary", "x"], ws);
  assert.notEqual(noEvidence.code, 0);
  for (const t of ["T1", "T2", "T3"]) {
    if (t !== "T1") assert.equal(run(["start", "REQ-001", "--task", t], ws).code, 0);
    const ev = join(ws, "runs", `${t}.log`);
    writeFileSync(ev, `${t} ok\n`, "utf8");
    const done = run(["complete", "REQ-001", "--task", t, "--summary", `${t} done`, "--evidence", `runs/${t}.log`], ws);
    assert.equal(done.code, 0, done.err);
  }
  const status = run(["status", "REQ-001"], ws);
  assert.equal(status.code, 0);
  assert.equal((JSON.parse(status.out) as { phase: string }).phase, "DONE");
  const audit = run(["audit", "REQ-001"], ws);
  assert.equal(audit.code, 0, audit.out + audit.err);
  assert.equal((JSON.parse(audit.out) as { ok: boolean }).ok, true);
  const metrics = run(["metrics", "REQ-001"], ws);
  assert.equal(metrics.code, 0);
  assert.equal((JSON.parse(metrics.out) as { completion: number }).completion, 1);
});
