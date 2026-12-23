import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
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

function workspaceWithSpec(): string {
  const ws = mkdtempSync(join(tmpdir(), "reqflow-extra-"));
  const prd = join(ws, "prd.md");
  writeFileSync(prd, "# PRD：x\n\n验收标准：y\n范围：z\n", "utf8");
  assert.equal(run(["init"], ws).code, 0);
  assert.equal(run(["prd", "--file", prd, "--title", "t", "--id", "REQ-001"], ws).code, 0);
  assert.equal(run(["spec", "draft", "REQ-001"], ws).code, 0);
  return ws;
}

test("cli --workspace accepts a relative path and board renders", () => {
  const ws = workspaceWithSpec();
  const parent = dirname(ws);
  const r = run(["board", "--workspace", basename(ws)], parent);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /# 需求看板/);
  assert.match(r.out, /REQ-001/);
});

test("cli metrics --git reports vcs only in a git workspace when asked", () => {
  const ws = workspaceWithSpec();
  assert.equal(run(["spec", "approve", "REQ-001", "--by", "alice"], ws).code, 0);
  assert.equal(run(["plan", "REQ-001"], ws).code, 0);
  execFileSync("git", ["-C", ws, "init", "-q"]);
  execFileSync("git", ["-C", ws, "-c", "user.name=t", "-c", "user.email=t@example.com", "add", "-A"]);
  execFileSync("git", ["-C", ws, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-m", "init"]);
  const withGit = run(["metrics", "REQ-001", "--git"], ws);
  assert.equal(withGit.code, 0, withGit.err);
  assert.match(withGit.out, /"vcs"/);
  const plain = run(["metrics", "REQ-001"], ws);
  assert.equal(plain.code, 0);
  assert.doesNotMatch(plain.out, /"vcs"/);
});

test("cli spec approve rejects an invalid task block", () => {
  const ws = workspaceWithSpec();
  const specPath = join(ws, "specs", "REQ-001.spec.md");
  const spec = readFileSync(specPath, "utf8");
  const m = /```json\s*\n([\s\S]*?)\n```/.exec(spec);
  assert.ok(m);
  const obj = JSON.parse(m[1]) as { tasks: { acceptance: string[] }[] };
  obj.tasks[0].acceptance = [];
  writeFileSync(specPath, spec.replace(m[0], "```json\n" + JSON.stringify(obj) + "\n```"), "utf8");
  const r = run(["spec", "approve", "REQ-001", "--by", "alice"], ws);
  assert.equal(r.code, 1);
  assert.match(r.err, /invalid/);
});
