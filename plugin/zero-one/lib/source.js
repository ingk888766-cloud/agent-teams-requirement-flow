import { readFile, stat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
export const hash = value => createHash('sha256').update(value).digest('hex');
export const fault = (code, message, status = 400) => Object.assign(new Error(message), { code, status });
export async function readBounded(file, maxBytes = 8 * 1024 * 1024) {
  const info = await stat(file);
  if (!info.isFile() || info.size > maxBytes) throw fault('SOURCE_LIMIT', 'Source is not a bounded regular file');
  const bytes = await readFile(file);
  if (bytes.length > maxBytes) throw fault('SOURCE_LIMIT', 'Source grew beyond limit');
  return { bytes, info, sha256: hash(bytes) };
}
export function contains(base, file) {
  const relative = path.relative(base, file);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}
export async function checkedSource(file, bases) {
  const resolved = await realpath(file);
  const allowed = await Promise.all(bases.map(base => realpath(base)));
  if (!allowed.some(base => contains(base, resolved))) throw fault('SOURCE_SCOPE', 'Evidence source outside authorized workspace', 403);
  if (resolved.split(/[\\/]/).some(part => ['.agent-teams', '.dsh-memory', 'data', '.git'].includes(part))) throw fault('SOURCE_PRIVATE', 'Private state cannot be used as exported evidence', 403);
  if (/^(?:\.env(?:\..*)?|.*(?:credential|secret|token|password|private[-_]?key).*|id_(?:rsa|ed25519))$/i.test(path.basename(resolved)) || /\.(?:pem|pfx|p12|key)$/i.test(resolved)) throw fault('SOURCE_SENSITIVE', 'Credential-like evidence source is not allowed', 403);
  return resolved;
}
export async function readCompany(teamFile, expectedTeamId, clock = () => new Date().toISOString()) {
  const { bytes, info, sha256 } = await readBounded(teamFile);
  const team = JSON.parse(bytes.toString('utf8'));
  if (team.id !== expectedTeamId || !Array.isArray(team.members) || !Array.isArray(team.tasks)) throw fault('COMPANY_SCHEMA', 'Company source identity/schema mismatch', 503);
  const members = team.members.filter(member => member.status !== 'removed').map(member => ({ id: member.id, name: member.name, role: member.role, status: member.status, provider: member.provider ?? '', model: member.model ?? '', activity: 'unknown' }));
  const tasks = team.tasks.map(task => ({ id: task.id, subject: task.subject, status: task.status, assignee: task.assignee ?? '', dependencies: task.dependencies ?? [], kind: task.kind ?? 'work', verdict: task.verdict ?? null, updatedAt: task.updatedAt ?? null,
    // C-15/D4 派工台账：只要「是否真被领过」这一个布尔，不把 attemptId（会话级 uuid）带进对外投影。
    // 口径与 evolution/acceptance/run.mjs --check dispatch-ledger 一致：attemptId 非空且 attempt ≥ 1。
    claimed: typeof task.attemptId === 'string' && task.attemptId.length > 0 && Number(task.attempt ?? 0) >= 1 }));
  return { teamId: team.id, captainSessionId: team.captainSessionId, phase: team.phase ?? 'running', halted: team.halted === true, members, tasks,
    source: { kind: 'controlled-readonly-company-projection', sourceRef: `company:${team.id}/team.json`, sha256, modifiedAt: info.mtime.toISOString(), observedAt: clock(), liveActivity: false },
    limitations: ['Durable team state only; runtime activity and delivery quality gate are not inferred.'] };
}
export function resolveActor(agent, company, registry, supportBindings = []) {
  if (!agent?.id) return null;
  const active = company.members.find(member => member.id === agent.id);
  const ownerId = company.captainSessionId === agent.id ? 'zero-one' : active?.name;
  if (ownerId && registry.byId.has(ownerId)) return { actorId: ownerId, sessionId: agent.id, kind: 'persistent-company-member', source: company.source };
  const binding = supportBindings.find(item => item.sessionId === agent.id);
  if (binding && registry.byId.has(binding.label) && typeof binding.taskSource === 'string' && binding.taskSource.trim()) return { actorId: binding.label, roleOwner: binding.roleOwner, sessionId: agent.id, kind: binding.label === 'zero-one' ? 'explicit-canonical-lead' : 'temporary-support', executionLabel: binding.label, source: { kind: 'explicit-support-binding', taskSource: binding.taskSource, delegatedRole: binding.roleOwner, privateAccess: 'own-support-only' } };
  return null;
}
