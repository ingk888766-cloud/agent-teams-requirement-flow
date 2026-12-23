import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { apply } from "../plugin/index.js";
import { initWorkspace } from "../src/store.ts";

interface ToolResult { ok: boolean; text: string }
interface Tool { name: string; execute: (args: Record<string, unknown>, exec?: unknown) => Promise<ToolResult> }

function setup(): { dir: string; prd: string; tool: Tool } {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-plugin-"));
  initWorkspace(dir, "plugin-test");
  const prd = join(dir, "prd.md");
  writeFileSync(prd, "# PRD\n\n验收标准：x 可用。\n", "utf8");
  const tools: Tool[] = [];
  apply({ tools: { register: (t: Tool) => tools.push(t) } }, { workspace: "" });
  const tool = tools.find((t) => t.name === "requirement_flow");
  assert.ok(tool, "requirement_flow tool registered");
  return { dir, prd, tool };
}

test("plugin registers requirement_flow and walks the approval pipeline", async () => {
  const { dir, prd, tool } = setup();
  const call = (a: Record<string, unknown>) => tool.execute(a, { agent: { session: { id: "session-test-12345678" } } });
  assert.equal((await call({ action: "bind", workspace: dir, file: prd, title: "登录接口", id: "REQ-001" })).ok, true);
  assert.equal((await call({ action: "clarify", workspace: dir, id: "REQ-001" })).ok, true);
  assert.equal((await call({ action: "answer", workspace: dir, id: "REQ-001", question: "Q1", text: "返回 200 + token" })).ok, true);
  assert.equal((await call({ action: "spec-draft", workspace: dir, id: "REQ-001" })).ok, true);
  const bad = await call({ action: "spec-approve", workspace: dir, id: "REQ-001", by: "agent:bot" });
  assert.equal(bad.ok, false);
  assert.match(bad.text, /human/);
  const approved = await call({ action: "spec-approve", workspace: dir, id: "REQ-001", by: "alice" });
  assert.equal(approved.ok, true, approved.text);
  const plan = await call({ action: "plan", workspace: dir, id: "REQ-001" });
  assert.equal(plan.ok, true, plan.text);
  assert.match(plan.text, /T1 → T2 → T3/);
});

test("plugin enforces gate order and evidence, then completes and audits", async () => {
  const { dir, prd, tool } = setup();
  const call = (a: Record<string, unknown>) => tool.execute(a, {});
  await call({ action: "bind", workspace: dir, file: prd, title: "x", id: "REQ-001" });
  await call({ action: "spec-draft", workspace: dir, id: "REQ-001" });
  await call({ action: "spec-approve", workspace: dir, id: "REQ-001", by: "alice" });
  await call({ action: "plan", workspace: dir, id: "REQ-001" });
  const denied = await call({ action: "start", workspace: dir, id: "REQ-001", task: "T2" });
  assert.equal(denied.ok, false);
  assert.match(denied.text, /gate denied/);

  for (const t of ["T1", "T2", "T3"]) {
    const st = await call({ action: "start", workspace: dir, id: "REQ-001", task: t });
    assert.equal(st.ok, true, st.text);
    const rel = `runs/${t}.log`;
    writeFileSync(join(dir, rel), "ok\n", "utf8");
    const noEvidence = await call({ action: "complete", workspace: dir, id: "REQ-001", task: t, summary: "done" });
    assert.equal(noEvidence.ok, false);
    const done = await call({ action: "complete", workspace: dir, id: "REQ-001", task: t, summary: "done", evidence: rel });
    assert.equal(done.ok, true, done.text);
  }
  const status = await call({ action: "status", workspace: dir, id: "REQ-001" });
  assert.match(status.text, /DONE/);
  const audit = await call({ action: "audit", workspace: dir, id: "REQ-001" });
  assert.equal(audit.ok, true, audit.text);
  assert.match(audit.text, /audit ok/);
  const metrics = await call({ action: "metrics", workspace: dir, id: "REQ-001" });
  assert.equal(metrics.ok, true);
  assert.equal((JSON.parse(metrics.text) as { completion: number }).completion, 1);
  const exp = await call({ action: "zero-one-export", workspace: dir, id: "REQ-001" });
  assert.equal(exp.ok, true, exp.text);
  assert.match(exp.text, /T1 → /);
  assert.match(exp.text, /zero-one-dispatch\.json/);
});

test("plugin registers the /requirement-flow/ dashboard route when webServer exists", async () => {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-plugin-web-"));
  initWorkspace(dir, "plugin-web");
  const tools: Tool[] = [];
  let resource: ((req: { url?: string }) => Promise<Response>) | null = null;
  const ctx = {
    tools: { register: (t: Tool) => tools.push(t) },
    inject: (_deps: string[], cb: (inner: unknown) => void) => {
      const webServer = {
        register: (route: { resource: (req: { url?: string }) => Promise<Response> }) => {
          resource = route.resource;
          return () => {};
        },
      };
      cb({ webServer, effect: () => {} });
    },
  };
  apply(ctx, { workspace: dir });
  assert.ok(resource, "web route registered");
  const state = await resource!({ url: "http://x/requirement-flow/api/state" });
  assert.equal(state.status, 200);
  const data = (await state.json()) as { workspace: string; requirements: unknown[] };
  assert.equal(data.workspace, dir);
  assert.equal(Array.isArray(data.requirements), true);
  const html = await resource!({ url: "http://x/requirement-flow/" });
  assert.equal(html.status, 200);
  assert.match(await html.text(), /reqflow/);
});
