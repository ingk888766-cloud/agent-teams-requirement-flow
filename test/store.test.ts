import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  FlowError,
  acquireWorkspaceLock,
  allocateRequirementId,
  assertRequirementId,
  initWorkspace,
  loadConfig,
  loadState,
  readEvents,
  toWorkspaceRelative,
} from "../src/store.ts";

test("initWorkspace + loadConfig: duplicate init and non-workspace errors", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-store-"));
  const cfg = initWorkspace(dir, "store-test");
  assert.equal(cfg.schema, 1);
  assert.equal(loadConfig(dir).name, "store-test");
  assert.throws(() => initWorkspace(dir), /already initialized/);
  const bare = mkdtempSync(join(tmpdir(), "reqflow-bare-"));
  assert.throws(() => loadConfig(bare), /not a reqflow workspace/);
});

test("requirement ids: allocate skips existing numbers, assert rejects bad ids", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-ids-"));
  initWorkspace(dir);
  assert.equal(allocateRequirementId(dir), "REQ-001");
  mkdirSync(join(dir, "requirements", "REQ-003"));
  mkdirSync(join(dir, "requirements", "REQ-007"));
  assert.equal(allocateRequirementId(dir), "REQ-008");
  assert.doesNotThrow(() => assertRequirementId("PROJ-123"));
  assert.throws(() => assertRequirementId("req-1"), FlowError);
  assert.throws(() => assertRequirementId("AB"),
    (e: unknown) => e instanceof FlowError && e.code === 1);
});

test("loadState on unknown id and readEvents on missing log", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-store2-"));
  initWorkspace(dir);
  assert.throws(() => loadState(dir, "REQ-999"), /unknown requirement/);
  assert.deepEqual(readEvents(dir, "REQ-999"), []);
});

test("toWorkspaceRelative normalises separators and refuses paths outside", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-rel-"));
  initWorkspace(dir);
  writeFileSync(join(dir, "a.txt"), "x", "utf8");
  assert.equal(toWorkspaceRelative(dir, join(dir, "a.txt")), "a.txt");
  assert.throws(() => toWorkspaceRelative(dir, join(dir, "..", "outside.txt")), /outside the workspace/);
});

test("toWorkspaceRelative accepts a file whose name starts with two dots", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-rel2-"));
  initWorkspace(dir);
  writeFileSync(join(dir, "..notes.txt"), "x", "utf8");
  assert.equal(toWorkspaceRelative(dir, join(dir, "..notes.txt")), "..notes.txt");
});

test("a stale lock (older than 60 s) is replaced", () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-stale-"));
  initWorkspace(dir);
  const lock = join(dir, ".reqflow.lock");
  writeFileSync(lock, "old\n", "utf8");
  const past = new Date(Date.now() - 120_000);
  utimesSync(lock, past, past);
  const release = acquireWorkspaceLock(dir);
  release();
  assert.equal(readEvents(dir, "REQ-404").length, 0); // no throw, lock path was usable
});
