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

test("cli errors: unknown command, missing flags, unknown id", () => {
  const r1 = run(["nope"]);
  assert.equal(r1.code, 1);
  assert.match(r1.err, /unknown command/);
  const ws = mkdtempSync(join(tmpdir(), "reqflow-err-"));
  assert.equal(run(["init"], ws).code, 0);
  const r2 = run(["prd"], ws);
  assert.equal(r2.code, 1);
  assert.match(r2.err, /--file/);
  const r3 = run(["clarify", "REQ-404"], ws);
  assert.equal(r3.code, 1);
  assert.match(r3.err, /unknown requirement/);
  const r4 = run(["audit", "REQ-404"], ws);
  assert.equal(r4.code, 1);
});

test("cli errors: spec approve without --by, start unknown task, complete without evidence", () => {
  const ws = mkdtempSync(join(tmpdir(), "reqflow-err2-"));
  const prd = join(ws, "prd.md");
  writeFileSync(prd, "# PRD\n\n验收标准：x\n", "utf8");
  assert.equal(run(["init"], ws).code, 0);
  assert.equal(run(["prd", "--file", prd, "--title", "t", "--id", "REQ-001"], ws).code, 0);
  assert.equal(run(["spec", "draft", "REQ-001"], ws).code, 0);
  const noBy = run(["spec", "approve", "REQ-001"], ws);
  assert.equal(noBy.code, 1);
  assert.match(noBy.err, /--by/);
  assert.equal(run(["spec", "approve", "REQ-001", "--by", "alice"], ws).code, 0);
  assert.equal(run(["plan", "REQ-001"], ws).code, 0);
  const noTask = run(["start", "REQ-001"], ws);
  assert.equal(noTask.code, 1);
  assert.match(noTask.err, /--task/);
  const badTask = run(["start", "REQ-001", "--task", "T9"], ws);
  assert.equal(badTask.code, 1);
  assert.match(badTask.err, /unknown task/);
  assert.equal(run(["start", "REQ-001", "--task", "T1"], ws).code, 0);
  const noEv = run(["complete", "REQ-001", "--task", "T1", "--summary", "x"], ws);
  assert.equal(noEv.code, 1);
  assert.match(noEv.err, /--evidence/);
});
