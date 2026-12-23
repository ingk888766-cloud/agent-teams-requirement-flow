import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { initWorkspace } from "../src/store.ts";
import { bindRequirement, clarify, answerQuestion, draftSpec, approveSpec, planRequirement } from "../src/workflow.ts";

export const PRD = `# PRD：示例需求

做一个登录接口，支持邮箱和密码，返回 token。

验收标准：登录成功返回 200 和 token；密码错误返回 401。
范围：不修改注册流程。
性能：单次登录 300ms 内返回。
`;

/** Fresh workspace + one requirement taken to TASKS_READY. */
export function readyWorkspace(): { dir: string; id: string; prdFile: string } {
  const dir = mkdtempSync(join(tmpdir(), "reqflow-test-"));
  initWorkspace(dir, "test-ws");
  const prdFile = join(dir, "incoming-prd.md");
  writeFileSync(prdFile, PRD, "utf8");
  const state = bindRequirement(dir, { title: "登录接口", prdFile, id: "REQ-001" });
  clarify(dir, state.requirementId);
  answerQuestion(dir, state.requirementId, "Q1", "登录成功返回 200 + token，失败返回 401", "human:tester");
  draftSpec(dir, state.requirementId);
  approveSpec(dir, state.requirementId, "tester");
  planRequirement(dir, state.requirementId);
  return { dir, id: "REQ-001", prdFile };
}

/** Write an evidence file inside the workspace and return its relative path. */
export function evidenceFile(dir: string, rel: string): string {
  const abs = join(dir, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, `evidence ${rel}\n`, "utf8");
  return rel;
}
