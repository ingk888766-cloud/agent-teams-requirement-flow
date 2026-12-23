import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createDashboardServer, dashboardRoute, dashboardState } from "../src/server.ts";
import { readyWorkspace } from "./helpers.ts";

test("dashboardState summarises a requirement for the UI", () => {
  const { dir } = readyWorkspace();
  const s = dashboardState(dir);
  assert.equal(s.requirements.length, 1);
  const r = s.requirements[0];
  assert.equal(r.id, "REQ-001");
  assert.equal(r.phase, "TASKS_READY");
  assert.equal(r.tasks.length, 3);
  assert.deepEqual(r.ready, ["T1"]);
  assert.equal(r.audit.checks.length, 10);
  assert.equal(r.metrics.completion, 0);
});

test("dashboardRoute serves HTML, redirect and JSON for /requirement-flow/", async () => {
  const { dir } = readyWorkspace();
  const html = await dashboardRoute(dir, { url: "http://x/requirement-flow/" });
  assert.equal(html.status, 200);
  assert.match(await html.text(), /reqflow/);
  const redir = await dashboardRoute(dir, { url: "http://x/requirement-flow" });
  assert.equal(redir.status, 302);
  const json = await dashboardRoute(dir, { url: "http://x/requirement-flow/api/state" });
  const data = (await json.json()) as { requirements: { id: string }[] };
  assert.equal(data.requirements[0].id, "REQ-001");
  const nf = await dashboardRoute(dir, { url: "http://x/requirement-flow/nope" });
  assert.equal(nf.status, 404);
});

test("createDashboardServer serves / and /api/state over HTTP", async () => {
  const { dir } = readyWorkspace();
  const server = createDashboardServer(dir);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const port = (server.address() as AddressInfo).port;
  try {
    const home = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /<title>reqflow/);
    const api = await fetch(`http://127.0.0.1:${port}/api/state`);
    const data = (await api.json()) as { requirements: { phase: string }[] };
    assert.equal(data.requirements[0].phase, "TASKS_READY");
  } finally {
    server.close();
  }
});
