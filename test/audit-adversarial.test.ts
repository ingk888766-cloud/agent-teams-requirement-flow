import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { auditRequirement } from "../src/audit.ts";
import { appendEvent, readEvents } from "../src/store.ts";
import { startTask } from "../src/workflow.ts";
import { readyWorkspace } from "./helpers.ts";

const eventsFile = (dir: string, id: string) => join(dir, "context", id, "events.jsonl");
const check = (a: ReturnType<typeof auditRequirement>, name: string) => a.checks.find((c) => c.name === name)!;

test("adversarial: fabricated task_started without DONE dependency -> gate-order fails", () => {
  const { dir, id } = readyWorkspace();
  appendEvent(dir, id, "task_started", "agent:test", { assignee: "t" }, "T2");
  const a = auditRequirement(dir, id);
  const c = check(a, "gate-order");
  assert.equal(c.ok, false);
  assert.match(c.detail, /T2@\d+ needs T1/);
  assert.equal(a.ok, false);
});

test("adversarial: spec_approved moved after a task_started -> approval-before-execution fails", () => {
  const { dir, id } = readyWorkspace();
  startTask(dir, id, "T1");
  const events = readEvents(dir, id);
  const i = events.findIndex((e) => e.action === "spec_approved");
  const [approved] = events.splice(i, 1);
  events.push(approved);
  events.forEach((e, k) => {
    e.seq = k + 1;
  });
  writeFileSync(eventsFile(dir, id), events.map((e) => JSON.stringify(e)).join("\n") + "\n", "utf8");
  const a = auditRequirement(dir, id);
  assert.equal(check(a, "approval-before-execution").ok, false);
  assert.equal(check(a, "event-seq").ok, true);
});

test("adversarial: a removed event line -> event-seq fails", () => {
  const { dir, id } = readyWorkspace();
  const lines = readFileSync(eventsFile(dir, id), "utf8").split(/\r?\n/).filter(Boolean);
  lines.splice(1, 1);
  writeFileSync(eventsFile(dir, id), lines.join("\n") + "\n", "utf8");
  const a = auditRequirement(dir, id);
  assert.equal(check(a, "event-seq").ok, false);
});

test("adversarial: phase flipped to DONE with a TODO task -> phase-done fails", () => {
  const { dir, id } = readyWorkspace();
  const f = join(dir, "context", id, "state.json");
  const state = JSON.parse(readFileSync(f, "utf8")) as { phase: string };
  state.phase = "DONE";
  writeFileSync(f, JSON.stringify(state, null, 2) + "\n", "utf8");
  const a = auditRequirement(dir, id);
  assert.equal(check(a, "phase-done").ok, false);
});

test("adversarial: event with a foreign requirement id -> event-ids fails", () => {
  const { dir, id } = readyWorkspace();
  const events = readEvents(dir, id);
  const next = (events[events.length - 1]?.seq ?? 0) + 1;
  const foreign = { seq: next, at: new Date().toISOString(), requirementId: "REQ-999", action: "x", actor: "t" };
  writeFileSync(eventsFile(dir, id), [...events.map((e) => JSON.stringify(e)), JSON.stringify(foreign)].join("\n") + "\n", "utf8");
  const a = auditRequirement(dir, id);
  assert.equal(check(a, "event-ids").ok, false);
});
