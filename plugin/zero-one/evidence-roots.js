/**
 * t129：证据根解析（可多根）。
 *
 * 背景：`createCompanyService({ evidenceRoots: [actualWorkspace] })` 只把**当前工作区**列为证据根。
 * workspace 迁到 D 之后，C 盘 `WS2\_work\…` 里的项目证据就落在根外，看板会缺证据卡。
 * 这里把「工作区 + 配置里显式追加的根」合并去重，保持旧行为（只给工作区）为默认。
 *
 * 纯函数、无依赖，便于单测。
 *
 * @param actualWorkspace - 已 realpath 的工作区绝对路径。
 * @param config - 插件配置；可选 `evidenceRoots: string[]` 追加证据根。
 * @returns 去重后的绝对路径数组，第一个元素始终是工作区本身。
 */
import path from 'node:path';

const norm = (value) => value.replace(/[\\/]+$/, '').toLowerCase();

export function resolveEvidenceRoots(actualWorkspace, config) {
  const roots = [actualWorkspace];
  const extra = Array.isArray(config?.evidenceRoots) ? config.evidenceRoots : [];
  for (const entry of extra) {
    if (typeof entry !== 'string' || entry.trim() === '') continue;
    const resolved = path.resolve(entry.trim());
    const seen = roots.some((root) => norm(root) === norm(resolved));
    if (!seen) roots.push(resolved);
  }
  return roots;
}
