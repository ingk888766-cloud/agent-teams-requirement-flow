import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitStats, isGitRepo } from "../src/vcs.ts";
import { initWorkspace, loadState } from "../src/store.ts";
import { approveSpec, bindRequirement, draftSpec, planRequirement } from "../src/workflow.ts";
import { generateMetrics } from "../src/metrics.ts";

function git(dir: string, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], {
    encoding: "utf8",
  });
}

test("gitStats counts commits and added/deleted lines", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-vcs-"));
  git(dir, "init", "-q");
  writeFileSync(join(dir, "a.txt"), "line1\nline2\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "c1");
  let s = gitStats(dir);
  assert.equal(s.commits, 1);
  assert.equal(s.insertions, 2);
  assert.equal(s.deletions, 0);
  assert.equal(s.filesChanged, 1);

  writeFileSync(join(dir, "a.txt"), "line1\nline2 changed\nline3\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "c2");
  s = gitStats(dir);
  assert.equal(s.commits, 2);
  assert.equal(s.insertions, 4);
  assert.equal(s.deletions, 1);

  const future = gitStats(dir, new Date(Date.now() + 24 * 3600 * 1000).toISOString());
  assert.equal(future.commits, 0);
});

test("isGitRepo plus generateMetrics --git adds VCS stats", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-vcs-ws-"));
  initWorkspace(dir, "vcs");
  const prd = join(dir, "prd.md");
  writeFileSync(prd, "# PRD\n\n验收标准：x\n", "utf8");
  git(dir, "init", "-q");
  bindRequirement(dir, { title: "t", prdFile: prd, id: "REQ-001" });
  draftSpec(dir, "REQ-001");
  approveSpec(dir, "REQ-001", "alice");
  planRequirement(dir, "REQ-001");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "init workspace");
  assert.equal(isGitRepo(dir), true);
  const m = generateMetrics(dir, loadState(dir, "REQ-001"), { git: true, since: "2000-01-01T00:00:00Z" });
  assert.ok(m.vcs);
  assert.ok(m.vcs!.commits >= 1);
  assert.ok(m.vcs!.insertions > 0);
  const plain = generateMetrics(dir, loadState(dir, "REQ-001"));
  assert.equal(plain.vcs, undefined);
});
