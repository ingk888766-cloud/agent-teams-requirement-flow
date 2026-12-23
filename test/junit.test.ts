import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { junitFromFile, parseJunit } from "../src/junit.ts";
import { initWorkspace, loadState } from "../src/store.ts";
import { approveSpec, bindRequirement, draftSpec, planRequirement } from "../src/workflow.ts";
import { generateMetrics } from "../src/metrics.ts";

const XML = `<?xml version="1.0"?>
<testsuites>
  <testsuite name="a" tests="3" failures="1" errors="0" skipped="0"></testsuite>
  <testsuite name="b" tests="2" failures="0" errors="1" skipped="1"></testsuite>
</testsuites>`;

test("parseJunit sums testsuite attributes", () => {
  const s = parseJunit(XML);
  assert.equal(s.suites, 2);
  assert.equal(s.tests, 5);
  assert.equal(s.failures, 1);
  assert.equal(s.errors, 1);
  assert.equal(s.skipped, 1);
});

test("generateMetrics --junit attaches the test summary", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-junit-"));
  initWorkspace(dir, "junit");
  const prd = join(dir, "prd.md");
  writeFileSync(prd, "# PRD\n\n验收标准：x\n", "utf8");
  bindRequirement(dir, { title: "t", prdFile: prd, id: "REQ-001" });
  draftSpec(dir, "REQ-001");
  approveSpec(dir, "REQ-001", "alice");
  planRequirement(dir, "REQ-001");
  const junit = join(dir, "junit.xml");
  writeFileSync(junit, XML, "utf8");
  const m = generateMetrics(dir, loadState(dir, "REQ-001"), { junit });
  assert.ok(m.tests);
  assert.equal(m.tests!.tests, 5);
  assert.equal(m.tests!.failures, 1);
  assert.equal(m.tests!.source, junit);
  const plain = generateMetrics(dir, loadState(dir, "REQ-001"));
  assert.equal(plain.tests, undefined);
  assert.ok(junitFromFile(junit).tests === 5);
});
